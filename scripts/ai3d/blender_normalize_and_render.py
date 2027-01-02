#!/usr/bin/env python3
"""
Headless Blender Post-Processor, Safe gltf-transform Optimizer & 4-Angle Studio QA Renderer.

Imports a raw AI-generated .glb (from Tripo3D / fal.ai / Rodin / Meshy / TRELLIS.2 / Hunyuan3D):
  1. Evaluates & bakes all world transforms (including nested empties, multi-user meshes,
     armatures, and negative-determinant mirrored scales) directly into single-user vertices.
  2. Applies 3-axis leveling (--pitch-deg, --roll-deg, --yaw-deg) directly into vertices.
  3. Computes exact vertex-level AABB, uniformly scales (--target-width > --target-height
     > --target-max-dim), and grounds bottom-center at Blender (0, 0, min_Z=0) -> glTF Y-up
     (X=0, Z=0, min_Y=0) with identity node transforms (scale == [1, 1, 1]).
  4. Exports --out-glb and verifies GLB v2 binary header + unit node scales.
  5. Optionally optimizes via global `gltf-transform optimize` (safe non-destructive flags:
     --compress false --flatten false --palette false --join false --simplify false
     --instance false --prune-solid-textures false --texture-compress webp --texture-size 2048)
     and verifies the optimized GLB's unit node scales.
  6. Re-imports the final GLB into a clean scene (3d-export verification), configures Cycles CPU
     with runtime-safe OpenImageDenoise detection (or adaptive sampling fallback when OIDN is
     absent in Ubuntu's Blender 4.0.2 build) and a high-separation calibrated neutral studio
     backdrop under AgX, renders 4 angles inside a TemporaryDirectory, and stitches a 2x2 QA PNG.
"""

from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
from typing import Any

import bpy
from mathutils import Euler, Matrix, Vector


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    if argv is None:
        raw = sys.argv
        argv = raw[raw.index("--") + 1 :] if "--" in raw else []
    p = argparse.ArgumentParser(
        description=(
            "Normalize AI-3D GLB (3-axis leveling, vertex-baked unit scale, bottom-center "
            "Y-up floor), optimize with gltf-transform, and render a 4-angle Cycles studio QA sheet."
        )
    )
    p.add_argument("--in-glb", required=True, help="Input raw GLB path")
    p.add_argument("--out-glb", required=True, help="Output normalized GLB path (baked transforms)")
    p.add_argument("--opt-glb", default="", help="Optional gltf-transform optimized GLB path")
    p.add_argument("--out-png", required=True, help="Output 2x2 4-angle QA PNG path")
    p.add_argument("--title", default="AI 3D Pilot Render")
    p.add_argument("--subtitle", default="")
    p.add_argument(
        "--target-width",
        type=float,
        default=0.0,
        help="Target X width in meters/units (precedence #1 if > 0)",
    )
    p.add_argument(
        "--target-height",
        type=float,
        default=0.0,
        help="Target height (Blender Z / glTF Y) in meters/units (precedence #2 if > 0)",
    )
    p.add_argument(
        "--target-max-dim",
        type=float,
        default=1.0,
        help="Fallback target max dimension if --target-width and --target-height are 0",
    )
    p.add_argument(
        "--yaw-deg",
        type=float,
        default=0.0,
        help="Yaw rotation around Blender +Z (deg) — spins front (-Y) left/right",
    )
    p.add_argument(
        "--pitch-deg",
        type=float,
        default=0.0,
        help="Pitch rotation around Blender +X (deg) — nods front up/down",
    )
    p.add_argument(
        "--roll-deg",
        type=float,
        default=0.0,
        help="Roll rotation around Blender +Y (deg) — levels side-to-side tilt",
    )
    p.add_argument(
        "--samples",
        type=int,
        default=48,
        help="Cycles CPU sample count (default: 48)",
    )
    p.add_argument(
        "--res",
        type=int,
        default=600,
        help="Per-panel square render resolution in px (default: 600)",
    )
    p.add_argument(
        "--skip-optimize",
        action="store_true",
        help="Skip gltf-transform optimization even if --opt-glb is specified",
    )
    p.add_argument("--stats-json", default="", help="Optional path to write JSON summary")
    return p.parse_args(argv)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def compute_mesh_stats(meshes: list[bpy.types.Object]) -> dict[str, int]:
    """Compute true triangle count via calc_loop_triangles() alongside polygon & vertex counts."""
    mesh_count = 0
    total_polys = 0
    total_tris = 0
    total_verts = 0
    for obj in meshes:
        if obj.type != "MESH" or obj.data is None:
            continue
        mesh_count += 1
        obj.data.calc_loop_triangles()
        total_tris += len(obj.data.loop_triangles)
        total_polys += len(obj.data.polygons)
        total_verts += len(obj.data.vertices)
    return {
        "meshes": mesh_count,
        "polygons": total_polys,
        "triangles": total_tris,
        "verts": total_verts,
    }


def get_exact_vertex_bounds(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    """Compute tight exact vertex-level world AABB across all mesh objects."""
    mins = Vector((1e18, 1e18, 1e18))
    maxs = Vector((-1e18, -1e18, -1e18))
    found_vert = False
    ident = Matrix.Identity(4)
    for obj in objs:
        if obj.type != "MESH" or obj.data is None:
            continue
        wm = obj.matrix_world
        is_ident = wm == ident
        for v in obj.data.vertices:
            co = v.co if is_ident else (wm @ v.co)
            found_vert = True
            if co.x < mins.x:
                mins.x = co.x
            if co.y < mins.y:
                mins.y = co.y
            if co.z < mins.z:
                mins.z = co.z
            if co.x > maxs.x:
                maxs.x = co.x
            if co.y > maxs.y:
                maxs.y = co.y
            if co.z > maxs.z:
                maxs.z = co.z
    if not found_vert:
        raise RuntimeError("No vertices found across mesh objects")
    return mins, maxs


def inspect_glb_nodes(glb_path: str | Path) -> dict[str, Any]:
    """
    Verify GLB v2 binary structure, assert zero non-unit node scales, zero non-zero
    translations, zero non-identity rotations, and zero non-identity node matrices,
    and read Y-up POSITION accessor bounds.
    """
    p = Path(glb_path)
    if not p.is_file():
        raise RuntimeError(f"Exported GLB missing: {p}")
    data = p.read_bytes()
    if len(data) < 20:
        raise RuntimeError(f"GLB too small ({len(data)} bytes): {p}")
    magic = data[:4]
    if magic != b"glTF":
        raise RuntimeError(f"Invalid GLB magic {magic!r} in {p}")
    version, declared_len = struct.unpack("<II", data[4:12])
    if version != 2 or declared_len != len(data):
        raise RuntimeError(
            f"Invalid GLB header in {p}: version={version}, declared={declared_len}, actual={len(data)}"
        )

    chunk0_len, chunk0_type = struct.unpack("<I4s", data[12:20])
    if chunk0_type != b"JSON" or 20 + chunk0_len > len(data):
        raise RuntimeError(f"Invalid GLB JSON chunk in {p}: type={chunk0_type!r}, len={chunk0_len}")
    gltf = json.loads(data[20 : 20 + chunk0_len].decode("utf-8"))

    nodes = gltf.get("nodes") or []
    non_unit_nodes: list[str] = []
    ident_mat = [
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        0.0, 0.0, 0.0, 1.0,
    ]
    for idx, node in enumerate(nodes):
        name = node.get("name", f"node_{idx}")
        if "scale" in node:
            sc = node["scale"]
            if len(sc) != 3 or any(abs(float(v) - 1.0) > 1e-5 for v in sc):
                non_unit_nodes.append(f"{name}:scale={sc}")
        if "translation" in node:
            tr = node["translation"]
            if len(tr) != 3 or any(abs(float(v)) > 1e-5 for v in tr):
                non_unit_nodes.append(f"{name}:translation={tr}")
        if "rotation" in node:
            rot = node["rotation"]
            if (
                len(rot) != 4
                or any(abs(float(v)) > 1e-5 for v in rot[:3])
                or abs(abs(float(rot[3])) - 1.0) > 1e-5
            ):
                non_unit_nodes.append(f"{name}:rotation={rot}")
        if "matrix" in node:
            mat = node["matrix"]
            if len(mat) != 16 or any(abs(float(a) - b) > 1e-5 for a, b in zip(mat, ident_mat)):
                non_unit_nodes.append(f"{name}:matrix={mat}")
    if non_unit_nodes:
        raise RuntimeError(
            f"GLB {p} contains unbaked non-identity transforms: {', '.join(non_unit_nodes)}"
        )

    accessors = gltf.get("accessors") or []
    mins = [1e18, 1e18, 1e18]
    maxs = [-1e18, -1e18, -1e18]
    has_bounds = False
    for mesh in gltf.get("meshes") or []:
        for prim in mesh.get("primitives") or []:
            pos_idx = (prim.get("attributes") or {}).get("POSITION")
            if pos_idx is None or pos_idx >= len(accessors):
                continue
            acc = accessors[pos_idx]
            amin = acc.get("min")
            amax = acc.get("max")
            if isinstance(amin, list) and len(amin) == 3 and isinstance(amax, list) and len(amax) == 3:
                has_bounds = True
                for i in range(3):
                    mins[i] = min(mins[i], float(amin[i]))
                    maxs[i] = max(maxs[i], float(amax[i]))

    materials = [m.get("name", "") for m in (gltf.get("materials") or [])]
    return {
        "bytes": len(data),
        "version": version,
        "node_count": len(nodes),
        "gltf_unit_scale_verified": True,
        "gltf_yup_bounds": {
            "min": [round(v, 5) for v in mins] if has_bounds else None,
            "max": [round(v, 5) for v in maxs] if has_bounds else None,
        },
        "materials": materials,
    }


def find_gltf_transform() -> str | None:
    found = shutil.which("gltf-transform")
    if found:
        return found
    for candidate in (
        "/opt/nvm/current/bin/gltf-transform",
        "/usr/local/bin/gltf-transform",
    ):
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    return None


def run_gltf_transform_optimize(in_glb: str, opt_glb: str) -> int:
    gt_bin = find_gltf_transform()
    if not gt_bin:
        raise RuntimeError(
            "gltf-transform CLI not found on PATH. Install globally via: npm install -g @gltf-transform/cli"
        )
    Path(opt_glb).parent.mkdir(parents=True, exist_ok=True)
    # Safe flags preserving unit node scales, material names, and Blender 4.0.2 / Three.js re-import compatibility
    cmd = [
        gt_bin,
        "optimize",
        in_glb,
        opt_glb,
        "--compress",
        "false",
        "--flatten",
        "false",
        "--palette",
        "false",
        "--join",
        "false",
        "--simplify",
        "false",
        "--instance",
        "false",
        "--prune-solid-textures",
        "false",
        "--texture-compress",
        "webp",
        "--texture-size",
        "2048",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if proc.returncode != 0:
        raise RuntimeError(
            f"gltf-transform optimize failed (rc={proc.returncode}):\n{proc.stderr or proc.stdout}"
        )
    if not os.path.isfile(opt_glb) or os.path.getsize(opt_glb) < 20:
        raise RuntimeError(f"gltf-transform produced missing or empty output: {opt_glb}")
    return os.path.getsize(opt_glb)


def detect_oidn_support(scene: bpy.types.Scene) -> bool:
    """Safely check whether this Blender build was compiled with OpenImageDenoise."""
    try:
        import _cycles
        has_flag = bool(getattr(_cycles, "with_openimagedenoise", False))
    except Exception:
        has_flag = False
    if not has_flag:
        return False
    try:
        enum_items = scene.cycles.bl_rna.properties["denoiser"].enum_items
        return "OPENIMAGEDENOISE" in [item.identifier for item in enum_items]
    except Exception:
        return False


def setup_studio(
    center: Vector,
    radius: float,
    norm_size: Vector,
    samples: int,
) -> dict[str, Any]:
    """Configure Cycles CPU, safe OIDN/adaptive sampling, AgX, mid-gray studio world & 3-point lights."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = max(1, int(samples))
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.sample_clamp_indirect = 8.0
    if hasattr(scene.cycles, "use_light_tree"):
        scene.cycles.use_light_tree = True

    oidn_available = detect_oidn_support(scene)
    if oidn_available:
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        if hasattr(scene.cycles, "denoising_prefilter"):
            scene.cycles.denoising_prefilter = "ACCURATE"
        oidn_enabled = True
        denoiser_mode = "OPENIMAGEDENOISE"
    else:
        scene.cycles.use_denoising = False
        oidn_enabled = False
        denoiser_mode = "ADAPTIVE_SAMPLING_NO_OIDN"

    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "AgX"
        view_transform = "AgX"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
        view_transform = "Filmic"

    try:
        scene.view_settings.look = "AgX - Base Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.10

    # Dual-path calibrated neutral mid-gray World shader (high separation for BOTH dark navy & white GK armor)
    world = bpy.data.worlds.new("PilotStudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    lp = nt.nodes.new("ShaderNodeLightPath")
    bg_cam = nt.nodes.new("ShaderNodeBackground")
    bg_cam.inputs["Color"].default_value = (0.19, 0.205, 0.225, 1.0)
    bg_cam.inputs["Strength"].default_value = 1.0

    bg_env = nt.nodes.new("ShaderNodeBackground")
    bg_env.inputs["Color"].default_value = (0.55, 0.57, 0.60, 1.0)
    bg_env.inputs["Strength"].default_value = 0.65

    mix = nt.nodes.new("ShaderNodeMixShader")
    out = nt.nodes.new("ShaderNodeOutputWorld")

    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(bg_env.outputs["Background"], mix.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])

    # Subtle matte grounding disc at Z = -0.0005 proving min_Z=0 contact
    disc_radius = max(0.5 * math.hypot(norm_size.x, norm_size.y), 0.15) * 1.15
    bpy.ops.mesh.primitive_circle_add(
        vertices=64,
        radius=disc_radius,
        fill_type="NGON",
        location=(0.0, 0.0, -0.0005),
    )
    disc_obj = bpy.context.active_object
    disc_obj.name = "PilotStudioFloorDisc"
    disc_mat = bpy.data.materials.new("PilotStudioFloorMat")
    disc_mat.use_nodes = True
    bsdf = disc_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = (0.16, 0.175, 0.195, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.90
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.15
    disc_obj.data.materials.append(disc_mat)

    # 3-point broad soft area lights with strong rim for dark navy silhouette separation
    r = max(radius, 0.25)
    lights = [
        ("KeyLight", center + Vector((2.4 * r, -2.7 * r, 2.3 * r)), 150.0 * r * r, 2.4 * r, (1.0, 0.985, 0.96)),
        ("FillLight", center + Vector((-2.9 * r, -2.0 * r, 1.1 * r)), 70.0 * r * r, 3.2 * r, (0.90, 0.95, 1.0)),
        ("RimLight", center + Vector((-0.5 * r, 3.0 * r, 2.1 * r)), 125.0 * r * r, 2.4 * r, (0.97, 0.99, 1.0)),
    ]
    for name, pos, energy, size, col in lights:
        ld = bpy.data.lights.new(name=name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = col
        lo = bpy.data.objects.new(name=name, object_data=ld)
        bpy.context.collection.objects.link(lo)
        lo.location = pos
        lo.rotation_euler = (center - pos).to_track_quat("-Z", "Y").to_euler()
        if hasattr(lo, "visible_camera"):
            lo.visible_camera = False

    return {
        "oidn_available": oidn_available,
        "oidn_enabled": oidn_enabled,
        "denoiser": denoiser_mode,
        "view_transform": view_transform,
    }


def compute_view_camera_distance(
    mins: Vector,
    maxs: Vector,
    center: Vector,
    view_dir: Vector,
    *,
    lens_mm: float = 58.0,
    sensor_mm: float = 36.0,
    fill_ratio: float = 0.78,
) -> float:
    """
    Analytically compute the exact camera distance along `view_dir` (from `center` toward camera)
    so all 8 corners of the normalized mesh AABB `[mins, maxs]` fit within `fill_ratio` of the
    square viewport, guaranteeing zero edge clipping on wide or extreme-aspect geometry.
    """
    v_dir = view_dir.normalized()
    forward = -v_dir
    world_up = Vector((0.0, 0.0, 1.0))
    if abs(forward.dot(world_up)) > 0.999:
        world_up = Vector((0.0, 1.0, 0.0))
    right = forward.cross(world_up).normalized()
    up = right.cross(forward).normalized()

    tan_half = (sensor_mm * 0.5) / lens_mm
    denom = max(fill_ratio * tan_half, 1e-6)

    corners = [
        Vector((x, y, z))
        for x in (mins.x, maxs.x)
        for y in (mins.y, maxs.y)
        for z in (mins.z, maxs.z)
    ]
    d_corners = []
    for corner in corners:
        rel = corner - center
        rx = abs(rel.dot(right))
        ry = abs(rel.dot(up))
        rz = rel.dot(v_dir)  # positive = closer to camera along camera +Z
        d_corners.append(rz + max(rx, ry) / denom)
    return float(max(0.25, max(d_corners)))


def render_view(out_path: str, cam_pos: Vector, target: Vector, res: int = 600, lens: float = 58.0) -> None:
    scene = bpy.context.scene
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100

    dist = max((cam_pos - target).length, 0.05)
    cd = bpy.data.cameras.new("PilotCam")
    cd.type = "PERSP"
    cd.lens = lens
    cd.sensor_width = 36.0
    cd.sensor_fit = "AUTO"
    cd.clip_start = max(0.001, dist * 0.01)
    cd.clip_end = max(100.0, dist * 10.0)
    co = bpy.data.objects.new("PilotCam", cd)
    bpy.context.collection.objects.link(co)
    co.location = cam_pos
    co.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = co
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co, do_unlink=True)
    bpy.data.cameras.remove(cd, do_unlink=True)


def stitch_2x2(panels: list[tuple[str, str]], out_path: str, title: str, subtitle: str) -> None:
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "panels": [[p, lbl] for p, lbl in panels],
        "out_path": out_path,
        "title": title,
        "subtitle": subtitle,
    }
    code = r"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

cfg = json.loads(sys.stdin.read())
imgs = [Image.open(p).convert('RGB') for p, _ in cfg['panels']]
pw, ph = imgs[0].width, imgs[0].height
header_h, pad = 70, 12
W = 2 * pw + 3 * pad
H = header_h + 2 * ph + 3 * pad
canvas = Image.new('RGB', (W, H), (236, 239, 244))
draw = ImageDraw.Draw(canvas)
font_bold = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
font_reg = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'

def load_fit_font(font_path, sizes, text, max_w):
    last_font = None
    for sz in sizes:
        try:
            f = ImageFont.truetype(font_path, sz)
        except Exception:
            return ImageFont.load_default()
        last_font = f
        bb = draw.textbbox((0, 0), text, font=f)
        if (bb[2] - bb[0]) <= max_w:
            return f
    return last_font or ImageFont.load_default()

max_header_w = max(120, W - 36)
ft = load_fit_font(font_bold, (20, 18, 16, 14, 12), cfg['title'], max_header_w)
fs = load_fit_font(font_reg, (15, 13, 11, 10, 9, 8), cfg['subtitle'], max_header_w)
try:
    fl = ImageFont.truetype(font_bold, 13 if pw >= 350 else 11)
except Exception:
    fl = ImageFont.load_default()

draw.rectangle([0, 0, W, header_h], fill=(18, 21, 27))
draw.text((16, 12), cfg['title'], fill=(248, 250, 252), font=ft)
draw.text((16, 43), cfg['subtitle'], fill=(176, 188, 206), font=fs)

coords = [
    (pad, header_h + pad),
    (2 * pad + pw, header_h + pad),
    (pad, header_h + 2 * pad + ph),
    (2 * pad + pw, header_h + 2 * pad + ph),
]
for (im, (_, lbl)), (x0, y0) in zip(zip(imgs, cfg['panels']), coords):
    canvas.paste(im, (x0, y0))
    draw.rectangle([x0, y0, x0 + pw - 1, y0 + ph - 1], outline=(196, 202, 212), width=2)
    bbox = draw.textbbox((0, 0), lbl, font=fl)
    tw = max(40, int(bbox[2] - bbox[0]))
    th = max(14, int(bbox[3] - bbox[1]))
    draw.rectangle([x0 + 8, y0 + 8, x0 + 8 + tw + 18, y0 + 8 + th + 10], fill=(18, 21, 27))
    draw.text((x0 + 17, y0 + 12), lbl, fill=(255, 255, 255), font=fl)

canvas.save(cfg['out_path'], 'PNG')
"""
    clean_env = {k: v for k, v in os.environ.items() if not k.startswith("PYTHON")}
    candidates = [
        "/opt/pyenv/shims/python3",
        shutil.which("python3") or "",
        "/usr/bin/python3",
    ]
    tried: list[str] = []
    last_err = "No Python interpreter with Pillow (PIL) found"
    for py_bin in candidates:
        if not py_bin or py_bin in tried or not os.path.isfile(py_bin):
            continue
        tried.append(py_bin)
        r = subprocess.run(
            [py_bin, "-c", code],
            input=json.dumps(payload),
            text=True,
            capture_output=True,
            env=clean_env,
        )
        if r.returncode == 0:
            return
        last_err = f"{py_bin} exited {r.returncode}: {r.stderr.strip() or r.stdout.strip()}"
    raise RuntimeError(f"PIL stitch failed ({last_err})")


def normalize_and_bake_scene(args: argparse.Namespace) -> tuple[list[bpy.types.Object], float]:
    """Import GLB, bake evaluated world transforms + 3-axis leveling + uniform scale + bottom-center."""
    if not Path(args.in_glb).is_file():
        raise RuntimeError(f"Input GLB file does not exist: {args.in_glb}")
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=args.in_glb)
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()

    orig_meshes = [
        o for o in list(bpy.data.objects)
        if o.type == "MESH" and o.data is not None and len(o.data.vertices) > 0
    ]
    if not orig_meshes:
        raise RuntimeError(f"No mesh objects with vertices found in {args.in_glb}")

    baked_entries: list[tuple[str, str, bpy.types.Mesh]] = []
    for src in orig_meshes:
        eval_obj = src.evaluated_get(depsgraph)
        world_mat = src.matrix_world.copy()
        new_mesh = bpy.data.meshes.new_from_object(
            eval_obj, preserve_all_data_layers=True, depsgraph=depsgraph
        )
        new_mesh.transform(world_mat)
        if world_mat.determinant() < 0.0:
            new_mesh.flip_normals()
        new_mesh.update()
        baked_entries.append((src.name, src.data.name, new_mesh))

    # Remove all imported objects (old meshes, empties, armatures, stray cameras/lights)
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)

    # Link clean unparented Identity-transform objects BEFORE purging orphan meshes!
    baked_objects: list[bpy.types.Object] = []
    mesh_names: list[tuple[bpy.types.Object, str]] = []
    for obj_name, mesh_name, new_mesh in baked_entries:
        new_obj = bpy.data.objects.new(obj_name, new_mesh)
        new_obj.matrix_world = Matrix.Identity(4)
        bpy.context.collection.objects.link(new_obj)
        baked_objects.append(new_obj)
        mesh_names.append((new_obj, mesh_name))

    for m in list(bpy.data.meshes):
        if m.users == 0:
            bpy.data.meshes.remove(m)
    for a in list(bpy.data.armatures):
        if a.users == 0:
            bpy.data.armatures.remove(a)
    for c in list(bpy.data.cameras):
        if c.users == 0:
            bpy.data.cameras.remove(c)
    for l in list(bpy.data.lights):
        if l.users == 0:
            bpy.data.lights.remove(l)

    for obj, mesh_name in mesh_names:
        obj.data.name = mesh_name

    # Apply 3-axis leveling Euler((pitch, roll, yaw), "XYZ") directly into vertex positions
    if abs(args.pitch_deg) > 1e-6 or abs(args.roll_deg) > 1e-6 or abs(args.yaw_deg) > 1e-6:
        rot_mat = (
            Euler(
                (
                    math.radians(args.pitch_deg),
                    math.radians(args.roll_deg),
                    math.radians(args.yaw_deg),
                ),
                "XYZ",
            )
            .to_matrix()
            .to_4x4()
        )
        for obj in baked_objects:
            obj.data.transform(rot_mat)
            obj.data.update()

    # Exact vertex-level AABB -> uniform scale (--target-width > --target-height > --target-max-dim)
    mins, maxs = get_exact_vertex_bounds(baked_objects)
    size = maxs - mins
    if args.target_width > 0.0 and size.x > 1e-6:
        scale_factor = args.target_width / size.x
    elif args.target_height > 0.0 and size.z > 1e-6:
        scale_factor = args.target_height / size.z
    else:
        scale_factor = args.target_max_dim / max(size.x, size.y, size.z, 1e-6)

    cx = 0.5 * (mins.x + maxs.x)
    cy = 0.5 * (mins.y + maxs.y)
    cz = mins.z
    norm_mat = Matrix.Scale(scale_factor, 4) @ Matrix.Translation(Vector((-cx, -cy, -cz)))
    for obj in baked_objects:
        obj.data.transform(norm_mat)
        obj.data.update()
        obj.matrix_world = Matrix.Identity(4)

    bpy.context.view_layer.update()
    return baked_objects, float(scale_factor)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    baked_objects, scale_factor = normalize_and_bake_scene(args)

    # Select ONLY baked mesh objects and export normalized GLB (Y-up, identity transforms)
    for obj in bpy.data.objects:
        obj.select_set(obj in baked_objects)
    bpy.context.view_layer.objects.active = baked_objects[0]

    Path(args.out_glb).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=args.out_glb,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
    )
    norm_inspect = inspect_glb_nodes(args.out_glb)
    norm_bytes = norm_inspect["bytes"]

    # Optional safe gltf-transform optimization
    opt_glb_path: str | None = None
    if args.opt_glb and not args.skip_optimize:
        opt_bytes = run_gltf_transform_optimize(args.out_glb, args.opt_glb)
        final_inspect = inspect_glb_nodes(args.opt_glb)
        opt_status = "optimized"
        render_source_glb = args.opt_glb
        opt_glb_path = args.opt_glb
    else:
        opt_bytes = 0
        final_inspect = norm_inspect
        opt_status = "skipped" if args.skip_optimize else "not_requested"
        render_source_glb = args.out_glb

    # Fresh scene re-import of the final GLB before rendering 4-angle studio QA sheet
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=render_source_glb)
    bpy.context.view_layer.update()
    final_meshes = [
        o for o in bpy.data.objects if o.type == "MESH" and o.data is not None and len(o.data.vertices) > 0
    ]
    if not final_meshes:
        raise RuntimeError(f"Re-imported GLB has no mesh geometry: {render_source_glb}")

    mesh_stats = compute_mesh_stats(final_meshes)
    mins, maxs = get_exact_vertex_bounds(final_meshes)
    norm_size = maxs - mins
    center = 0.5 * (mins + maxs)
    radius = 0.5 * norm_size.length

    studio_meta = setup_studio(center, radius, norm_size, samples=args.samples)
    panel_res = max(64, int(args.res))
    lens_mm = 58.0
    view_specs = [
        ("front", "1. FRONT", Vector((0.0, -1.0, 0.05))),
        ("three_quarter", "2. 3/4 FRONT", Vector((0.68, -0.72, 0.22))),
        ("side", "3. SIDE PROFILE", Vector((1.0, 0.0, 0.07))),
        ("back", "4. BACK 3/4", Vector((-0.58, 0.80, 0.20))),
    ]
    views = []
    for key, lbl, raw_dir in view_specs:
        v_dir = raw_dir.normalized()
        v_dist = compute_view_camera_distance(
            mins,
            maxs,
            center,
            v_dir,
            lens_mm=lens_mm,
            sensor_mm=36.0,
            fill_ratio=0.78,
        )
        views.append((key, lbl, center + v_dir * v_dist))

    hw = norm_size.z / max(norm_size.x, 1e-6)
    opt_tag = f" | Opt={opt_bytes / 1024:.1f} KB" if opt_status == "optimized" else ""
    denoiser_label = (
        "Adaptive"
        if studio_meta["denoiser"] == "ADAPTIVE_SAMPLING_NO_OIDN"
        else ("OIDN" if studio_meta["denoiser"] == "OPENIMAGEDENOISE" else studio_meta["denoiser"])
    )
    sub = args.subtitle or (
        f"Size (W x D x H): {norm_size.x:.3f} x {norm_size.y:.3f} x {norm_size.z:.3f} m "
        f"| H/W={hw:.2f} | Tris={mesh_stats['triangles']:,} | Polys={mesh_stats['polygons']:,} "
        f"| Verts={mesh_stats['verts']:,} | {args.samples}spp/{denoiser_label}{opt_tag}"
    )

    with tempfile.TemporaryDirectory(prefix="pilot_panels_") as tmp_dir:
        panel_list: list[tuple[str, str]] = []
        for key, lbl, pos in views:
            p_out = str(Path(tmp_dir) / f"{key}.png")
            render_view(p_out, pos, center, res=panel_res, lens=lens_mm)
            panel_list.append((p_out, lbl))
        stitch_2x2(panel_list, args.out_png, args.title, sub)

    euler_info = {
        "yaw": round(float(args.yaw_deg), 4),
        "pitch": round(float(args.pitch_deg), 4),
        "roll": round(float(args.roll_deg), 4),
    }
    stats = {
        "in_glb": args.in_glb,
        "out_glb": args.out_glb,
        "opt_glb": opt_glb_path,
        "rendered_glb": render_source_glb,
        "out_png": args.out_png,
        "meshes": mesh_stats["meshes"],
        "triangles": mesh_stats["triangles"],
        "polygons": mesh_stats["polygons"],
        "faces": mesh_stats["polygons"],
        "verts": mesh_stats["verts"],
        "dims_m": {
            "width": round(float(norm_size.x), 4),
            "depth": round(float(norm_size.y), 4),
            "height": round(float(norm_size.z), 4),
            "x": round(float(norm_size.x), 4),
            "y": round(float(norm_size.z), 4),
            "z": round(float(norm_size.y), 4),
        },
        "width": round(float(norm_size.x), 4),
        "depth": round(float(norm_size.y), 4),
        "height": round(float(norm_size.z), 4),
        "ratio_hw": round(float(hw), 4),
        "baked_scale": [1.0, 1.0, 1.0],
        "scale_factor_applied": round(float(scale_factor), 6),
        "euler_deg": euler_info,
        "rotation_deg": euler_info,
        "gltf_unit_scale_verified": bool(final_inspect["gltf_unit_scale_verified"]),
        "gltf_yup_bounds": final_inspect["gltf_yup_bounds"],
        "glb_bytes": norm_bytes,
        "norm_bytes": norm_bytes,
        "opt_bytes": opt_bytes,
        "opt_status": opt_status,
        "oidn_available": studio_meta["oidn_available"],
        "oidn_enabled": studio_meta["oidn_enabled"],
        "denoiser": studio_meta["denoiser"],
        "samples": int(args.samples),
        "res": panel_res,
        "view_transform": studio_meta["view_transform"],
    }
    stats_json_str = json.dumps(stats)
    print("PILOT_STATS:", stats_json_str)
    print(stats_json_str)
    if args.stats_json:
        Path(args.stats_json).parent.mkdir(parents=True, exist_ok=True)
        Path(args.stats_json).write_text(json.dumps(stats, indent=2))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
