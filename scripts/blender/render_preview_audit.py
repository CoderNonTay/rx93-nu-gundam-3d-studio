#!/usr/bin/env python3
"""
Render 4 Mandatory Visual Verification Images directly from Blender Cycles into `preview_audit/`:
  1. `head_ortho.png`         — Dual-panel Front Orthographic + 3/4 Perspective of assembled Head (1-1..1-3)
  2. `head_exploded.png`      — Exploded view of all 13 discrete Head pieces color-coded by runner
  3. `shoulder_assembled.png` — Dual-panel Front-3/4 + Side-Outer close-up of assembled GK Shoulder (3-12..3-14)
  4. `shoulder_exploded.png`  — Exploded view of all 28 discrete Left-Shoulder pieces (3-12 [13] + 3-13 [6] + 3-14 [9])
                                color-coded distinctly by runner so every individual part is visually countable.

Usage:
  blender --background --python /home/antigravity/scripts/blender/render_preview_audit.py -- \
    --out-dir /home/antigravity/preview_audit --samples 24
"""

from __future__ import annotations

import argparse
import math
import os
import sys
from pathlib import Path

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bpy
from mathutils import Vector

from rx93_lib import RX93BuildContext, to_bl
from sec01_02_head_torso import build_sec01_02_head_torso
from sec03_shoulders_arms import build_sec03_shoulders_arms


# High-contrast distinct studio colors per runner code for Exploded Audit Views
EXPLODED_RUNNER_COLORS: dict[str, tuple[float, float, float, str]] = {
    'A1': (0.90, 0.93, 0.97, 'A1 (Pearl White)'),
    'A2': (0.86, 0.16, 0.22, 'A2 (Crimson / Skull)'),
    'C3': (0.18, 0.32, 0.62, 'C3 (Midnight Navy)'),
    'G1': (0.96, 0.72, 0.08, 'G1 (Yellow Gold)'),
    'G3': (0.42, 0.48, 0.56, 'G3 (Frame Slate)'),
    'G5': (0.10, 0.82, 0.45, 'G5 (Clear Green Eye)'),
    'G6': (0.95, 0.24, 0.66, 'G6 (Clear Pink Cam)'),
    'A5': (0.36, 0.74, 0.96, 'A5 (Outer Armor Blue)'),
    'A6': (0.18, 0.28, 0.58, 'A6 (Sub-Armor Navy)'),
    'A8': (0.44, 0.48, 0.55, 'A8 (Gunmetal Frame)'),
    'E5': (0.96, 0.46, 0.08, 'E5 (Amber Thruster)'),
    'G2': (0.82, 0.88, 0.96, 'G2 (Chrome Vernier)'),
}


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if '--' in argv:
        argv = argv[argv.index('--') + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser()
    p.add_argument('--out-dir', default='/home/antigravity/preview_audit')
    p.add_argument('--samples', type=int, default=24)
    return p.parse_args(argv)


def setup_studio_lighting_and_cycles(samples: int = 24) -> None:
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.render.image_settings.file_format = 'PNG'
    try:
        scene.view_settings.view_transform = 'AgX'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = -0.35

    # Medium-dark technical slate backdrop so white armor & bevel edges pop with crisp contrast
    world = scene.world or bpy.data.worlds.new('AuditWorld')
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Color'].default_value = (0.16, 0.19, 0.24, 1.0)
    bg.inputs['Strength'].default_value = 0.85
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])

    # Clear old lights/cameras
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA'):
            bpy.data.objects.remove(o, do_unlink=True)

    # Balanced 3-point technical studio lighting (directional bevel shading, zero blowout)
    lights = [
        ('KeyLight', (4.5, 11.2, 5.2), (0.0, 8.0, 0.0), 260.0, 2.2, (1.0, 0.98, 0.95)),
        ('FillLight', (-5.2, 9.2, 4.2), (0.0, 8.0, 0.0), 115.0, 3.6, (0.86, 0.93, 1.0)),
        ('RimLight', (-0.8, 10.6, -5.2), (0.0, 8.0, 0.0), 220.0, 2.5, (0.96, 0.98, 1.0)),
    ]
    for name, pos_t, tgt_t, energy, size, col in lights:
        ld = bpy.data.lights.new(name=name, type='AREA')
        ld.energy = energy
        ld.size = size
        ld.color = col
        lo = bpy.data.objects.new(name=name, object_data=ld)
        bpy.context.collection.objects.link(lo)
        lo.location = to_bl(*pos_t)
        direction = to_bl(*tgt_t) - lo.location
        lo.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def set_visible_objects(target_objs: set[bpy.types.Object]) -> None:
    for obj in bpy.data.objects:
        if obj.type != 'MESH':
            continue
        vis = obj in target_objs
        obj.hide_render = not vis
        obj.hide_viewport = not vis


def make_runner_color_mat(runner: str) -> bpy.types.Material:
    mat_name = f'AuditExplode_{runner}'
    if mat_name in bpy.data.materials:
        return bpy.data.materials[mat_name]
    r, g, b, _ = EXPLODED_RUNNER_COLORS.get(runner, (0.55, 0.60, 0.68, runner))
    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (r, g, b, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.36
        bsdf.inputs['Metallic'].default_value = 0.25 if runner in ('G2', 'A8', 'G3') else 0.05
    return mat


def render_camera(
    out_path: str,
    cam_pos_three: tuple[float, float, float],
    target_three: tuple[float, float, float],
    res_x: int = 800,
    res_y: int = 800,
    ortho: bool = False,
    ortho_scale: float = 1.6,
    lens: float = 55.0,
) -> None:
    scene = bpy.context.scene
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100

    cam_data = bpy.data.cameras.new('AuditCam')
    if ortho:
        cam_data.type = 'ORTHO'
        cam_data.ortho_scale = ortho_scale
    else:
        cam_data.type = 'PERSP'
        cam_data.lens = lens
    cam_data.clip_start = 0.01
    cam_data.clip_end = 100.0

    cam_obj = bpy.data.objects.new('AuditCam', cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = to_bl(*cam_pos_three)
    direction = to_bl(*target_three) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

    scene.camera = cam_obj
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)


def stitch_and_annotate(
    panels: list[tuple[str, str]],
    out_path: str,
    title: str,
    subtitle: str,
    legend_runners: list[str] | None = None,
) -> None:
    import json
    import subprocess

    payload = {
        'panels': [[p, lbl] for p, lbl in panels],
        'out_path': out_path,
        'title': title,
        'subtitle': subtitle,
        'legend_runners': legend_runners or [],
        'runner_colors': {k: list(v) for k, v in EXPLODED_RUNNER_COLORS.items()},
    }
    stitch_code = r"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

cfg = json.loads(sys.stdin.read())
panels = cfg['panels']
out_path = cfg['out_path']
title = cfg['title']
subtitle = cfg['subtitle']
legend_runners = cfg['legend_runners']
runner_colors = cfg['runner_colors']

imgs = [Image.open(p).convert('RGB') for p, _ in panels]
panel_w = imgs[0].width
panel_h = imgs[0].height
header_h = 68
footer_h = 54 if legend_runners else 26
pad = 12
total_w = len(imgs) * panel_w + (len(imgs) + 1) * pad
total_h = header_h + panel_h + footer_h + pad

canvas = Image.new('RGB', (total_w, total_h), (242, 244, 248))
draw = ImageDraw.Draw(canvas)

try:
    font_title = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
    font_sub = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
    font_lbl = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 13)
except Exception:
    font_title = ImageFont.load_default()
    font_sub = font_title
    font_lbl = font_title

draw.rectangle([0, 0, total_w, header_h], fill=(20, 23, 28))
draw.text((16, 12), title, fill=(248, 250, 252), font=font_title)
draw.text((16, 40), subtitle, fill=(180, 190, 206), font=font_sub)

for idx, (im, (_, label)) in enumerate(zip(imgs, panels)):
    x0 = pad + idx * (panel_w + pad)
    y0 = header_h + pad // 2
    canvas.paste(im, (x0, y0))
    draw.rectangle([x0, y0, x0 + panel_w - 1, y0 + panel_h - 1], outline=(200, 206, 216), width=2)
    if label:
        draw.rectangle([x0 + 8, y0 + 8, x0 + 8 + len(label) * 8 + 18, y0 + 32], fill=(20, 23, 28))
        draw.text((x0 + 16, y0 + 13), label, fill=(255, 255, 255), font=font_lbl)

if legend_runners:
    ly = header_h + panel_h + 16
    lx = 16
    for rcode in legend_runners:
        r, g, b, label_txt = runner_colors.get(rcode, [0.5, 0.5, 0.5, rcode])
        rgb = (int(r * 255), int(g * 255), int(b * 255))
        draw.rectangle([lx, ly + 2, lx + 16, ly + 18], fill=rgb, outline=(30, 35, 42), width=1)
        draw.text((lx + 22, ly + 2), label_txt, fill=(24, 28, 36), font=font_sub)
        lx += max(155, len(label_txt) * 8 + 30)
        if lx > total_w - 160:
            lx = 16
            ly += 22

canvas.save(out_path, 'PNG')
"""
    clean_env = {k: v for k, v in os.environ.items() if not k.startswith('PYTHON')}
    for py_bin in ('/usr/bin/python3', '/opt/pyenv/shims/python3', 'python3'):
        if py_bin != 'python3' and not os.path.exists(py_bin):
            continue
        res = subprocess.run(
            [py_bin, '-c', stitch_code],
            input=json.dumps(payload),
            text=True,
            capture_output=True,
            env=clean_env,
        )
        if res.returncode == 0:
            return
    raise RuntimeError(f'PIL stitch failed: {res.stderr}')



def main() -> int:
    args = parse_args()
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir = out_dir / '_raw_panels'
    tmp_dir.mkdir(parents=True, exist_ok=True)

    ctx = RX93BuildContext()
    build_sec01_02_head_torso(ctx)
    build_sec03_shoulders_arms(ctx)
    setup_studio_lighting_and_cycles(samples=args.samples)

    head_objs = [o for o in ctx.objects if o.get('rx93_step') in {'1-1', '1-2', '1-3'}]
    sh_left_objs = [o for o in ctx.objects if o.get('rx93_step') in {'3-12', '3-13', '3-14'} and o.get('rx93_side') == 1]

    # Save original locations & materials
    orig_loc = {o: o.location.copy() for o in ctx.objects}
    orig_mats = {o: list(o.data.materials) for o in ctx.objects if o.type == 'MESH'}

    # ------------------------------------------------------------------
    # 1. head_ortho.png — Front Orthographic + 3/4 Perspective Assembled
    # ------------------------------------------------------------------
    set_visible_objects(set(head_objs))
    p_hf = str(tmp_dir / 'head_front.png')
    p_h3 = str(tmp_dir / 'head_3q.png')
    render_camera(p_hf, (0.0, 8.42, 4.0), (0.0, 8.42, 0.0), res_x=640, res_y=640, ortho=True, ortho_scale=1.75)
    render_camera(p_h3, (1.55, 8.65, 2.35), (0.0, 8.42, 0.02), res_x=640, res_y=640, ortho=False, lens=65.0)
    stitch_and_annotate(
        [(p_hf, 'FRONT ORTHO (1-1..1-3)'), (p_h3, '3/4 VIEW (MG Ver.Ka Head)')],
        str(out_dir / 'head_ortho.png'),
        'RX-93 Nu Gundam — Head Assembled Audit (13 Discrete Parts)',
        'Steps 1-1 [6] + 1-2 [4] + 1-3 [3] | MG Ver.Ka 2-vent mask, layered helmet, compact H/W proportion',
    )

    # ------------------------------------------------------------------
    # 2. head_exploded.png — Exploded 13 Head Parts Color-Coded by Runner
    # ------------------------------------------------------------------
    head_explode_scale = 0.62
    head_runners: list[str] = []
    for o in head_objs:
        fdir = o.get('rx93_from_dir') or [0.0, 0.0, 0.0]
        # Extra clean vertical separation for stackable sagittal parts so zero occlusion occurs
        code = str(o.get('rx93_part_code') or '')
        extra_three = [0.0, 0.0, 0.0]
        if code == 'A1(9)':
            extra_three = [0.0, 0.35, 0.0]
        elif code == 'G6(8)':
            extra_three = [0.0, 0.14, 0.0]
        elif code == 'G1(26)':
            extra_three = [0.0, 0.12, 0.30]
        elif code == 'A2(5)':
            extra_three = [0.0, 0.06, 0.68]
        elif code == 'A1(7)':
            extra_three = [0.0, -0.18, 0.42]
        elif code == 'G5(6)':
            extra_three = [0.0, 0.02, 0.16]
        elif code == 'C3(8)':
            extra_three = [0.0, 0.20, -0.18]
        elif code == 'G6(4)':
            extra_three = [0.0, 0.05, -0.35]
        elif code == 'G3(3)':
            extra_three = [0.0, -0.35, 0.0]
        off_t = (
            float(fdir[0]) * head_explode_scale + extra_three[0],
            float(fdir[1]) * head_explode_scale + extra_three[1],
            float(fdir[2]) * head_explode_scale + extra_three[2],
        )
        o.location = orig_loc[o] + to_bl(*off_t)
        runner = str(o.get('rx93_runner') or 'A1')
        if runner not in head_runners:
            head_runners.append(runner)
        # Swap material on mesh copy for clean distinct runner color
        o.data = o.data.copy()
        o.data.materials.clear()
        o.data.materials.append(make_runner_color_mat(runner))

    p_he = str(tmp_dir / 'head_exploded_raw.png')
    render_camera(p_he, (3.45, 9.45, 4.75), (0.0, 8.48, 0.14), res_x=1160, res_y=800, ortho=False, lens=44.0)
    stitch_and_annotate(
        [(p_he, 'EXPLODED 13/13 HEAD PARTS (Color-Coded by Runner)')],
        str(out_dir / 'head_exploded.png'),
        'RX-93 Nu Gundam — Head Exploded Part Audit (13 / 13 Pieces)',
        '1-1: G6(4), G5(6), A1(7), A2(7), A2(6), C3(8) | 1-2: G6(8), A1(13), G3(3), A1(14) | 1-3: G1(26), A2(5), A1(9)',
        legend_runners=sorted(head_runners),
    )

    # Restore head
    for o in head_objs:
        o.location = orig_loc[o]

    # ------------------------------------------------------------------
    # 3. shoulder_assembled.png — Assembled Left Shoulder (28 pcs: 3-12 + 3-13 + 3-14)
    # ------------------------------------------------------------------
    set_visible_objects(set(sh_left_objs))
    p_sf = str(tmp_dir / 'sh_front3q.png')
    p_ss = str(tmp_dir / 'sh_outer3q.png')
    render_camera(p_sf, (2.45, 8.15, 2.55), (1.60, 7.56, 0.0), res_x=640, res_y=640, ortho=False, lens=62.0)
    render_camera(p_ss, (3.85, 7.95, 1.35), (1.62, 7.56, 0.0), res_x=640, res_y=640, ortho=False, lens=62.0)
    stitch_and_annotate(
        [(p_sf, 'FRONT-3/4 ASSEMBLED (28 pcs)'), (p_ss, 'OUTER-LATERAL 3/4 (Verniers + Vents)')],
        str(out_dir / 'shoulder_assembled.png'),
        'RX-93 Nu Gundam — Left GK Shoulder Assembled (28 pcs/side = 56 pcs total)',
        '3-12 [13/side]: Front/Rear Armor + Roof + Arches | 3-13 [6/side]: Core + Twin Vernier Pod | 3-14 [9/side]: Suspension + Intake',
    )

    # ------------------------------------------------------------------
    # 4. shoulder_exploded.png — Full 28-Piece Exploded View (Color-Coded by Runner)
    # ------------------------------------------------------------------
    # Deterministic radial-layered explosion so ALL 28 pieces of Left Shoulder are clearly separated!
    explicit_sh_offsets: dict[tuple[str, str, int], tuple[float, float, float]] = {
        # 3-12 sub=1 Front Flap (pulled cleanly +Z frontward in staggered depth layers!)
        ('3-12', 'A6(11)', 0): (-0.05, 0.02, 0.52),
        ('3-12', 'G2(7)',  0): (0.48,  0.04, 0.84),
        ('3-12', 'A5(7)',  0): (-0.08, 0.04, 1.05),
        ('3-12', 'A5(10)', 0): (0.58,  0.08, 1.18),
        # 3-12 sub=2 Rear Flap (pulled cleanly -Z rearward in staggered depth layers!)
        ('3-12', 'A6(12)', 0): (-0.05, 0.02, -0.52),
        ('3-12', 'G2(7)',  1): (0.48,  0.04, -0.84),
        ('3-12', 'A5(9)',  0): (-0.08, 0.04, -1.05),
        ('3-12', 'A5(8)',  0): (0.58,  0.08, -1.18),
        # 3-12 sub=3 Roof & Yellow Thrusters (lifted cleanly +Y upward in distinct tiers!)
        ('3-12', 'A8(14)', 0): (0.00,  0.48, 0.00),
        ('3-12', 'E5(9)',  0): (-0.34, 0.92, 0.00),
        ('3-12', 'E5(3)',  0): (0.28,  0.98, 0.00),
        ('3-12', 'A5(11)', 0): (0.82,  0.92, 0.00),
        ('3-12', 'G1(12)', 0): (0.82,  0.52, 0.00),
        # 3-13 Inner Core + Lateral Twin-Vernier Pod (pulled +X outward!)
        ('3-13', 'A8(11)', 0): (-0.28, 0.24, 0.00),
        ('3-13', 'A8(15)', 0): (0.02, -0.04, 0.00),
        ('3-13', 'A5(2)',  0): (0.72,  0.08, 0.00),
        ('3-13', 'A5(3)',  0): (1.06,  0.08, 0.00),
        ('3-13', 'G2(1)',  0): (1.38,  0.08, 0.14),
        ('3-13', 'G2(1)',  1): (1.38,  0.08, -0.14),
        # 3-14 Inner Suspension Rings (pulled -X inward) + Lower Yellow Intake Pod (dropped -Y downward!)
        ('3-14', 'G3(16)', 0): (-1.12, 0.05, 0.00),
        ('3-14', 'A8(2)',  0): (-0.76, 0.05, 0.00),
        ('3-14', 'A8(1)',  0): (-0.64, 0.05, -0.34),
        ('3-14', 'A8(8)',  0): (-0.42, -0.38, 0.00),
        ('3-14', 'A8(6)',  0): (0.34,  0.14, 0.00),
        ('3-14', 'A8(3)',  0): (0.36, -0.52, 0.00),
        ('3-14', 'G1(20)', 0): (0.36, -0.54, 0.42),
        ('3-14', 'G1(19)', 0): (0.36, -0.54, -0.42),
        ('3-14', 'A5(1)',  0): (0.36, -0.92, 0.00),
    }

    seen_code_idx: dict[tuple[str, str], int] = {}
    sh_runners: list[str] = []
    for o in sh_left_objs:
        st = str(o.get('rx93_step') or '')
        code = str(o.get('rx93_part_code') or '')
        local_i = seen_code_idx.get((st, code), 0)
        seen_code_idx[(st, code)] = local_i + 1
        off_t = explicit_sh_offsets.get((st, code, local_i), (0.0, 0.0, 0.0))
        o.location = orig_loc[o] + to_bl(*off_t)
        runner = str(o.get('rx93_runner') or 'A5')
        if runner not in sh_runners:
            sh_runners.append(runner)
        o.data = o.data.copy()
        o.data.materials.clear()
        o.data.materials.append(make_runner_color_mat(runner))

    p_se1 = str(tmp_dir / 'sh_exploded_front.png')
    p_se2 = str(tmp_dir / 'sh_exploded_rear.png')
    render_camera(p_se1, (4.85, 9.75, 5.15), (1.76, 7.62, 0.0), res_x=760, res_y=680, ortho=False, lens=46.0)
    render_camera(p_se2, (4.70, 9.65, -5.05), (1.76, 7.62, 0.0), res_x=760, res_y=680, ortho=False, lens=46.0)
    stitch_and_annotate(
        [
            (p_se1, 'FRONT-3/4 EXPLODED (All 28 Left Shoulder Pieces)'),
            (p_se2, 'REAR-3/4 EXPLODED (All 28 Left Shoulder Pieces)'),
        ],
        str(out_dir / 'shoulder_exploded.png'),
        'RX-93 Nu Gundam — Shoulder Full Exploded Audit (28 pcs/side = 56 pcs L+R)',
        '3-12 [13/side]: A6(11,12) A5(7,8,9,10,11) G2(7)x2 E5(3,9) A8(14) G1(12) | 3-13 [6/side]: A8(11,15) A5(2,3) G2(1)x2 | 3-14 [9/side]: G1(19,20) A8(1,2,3,6,8) A5(1) G3(16)',
        legend_runners=sorted(sh_runners),
    )

    # Clean up temp panel directory
    import shutil
    shutil.rmtree(tmp_dir, ignore_errors=True)

    print(f'Rendered 4 audit previews to {out_dir}:')
    for fn in ('head_ortho.png', 'head_exploded.png', 'shoulder_assembled.png', 'shoulder_exploded.png'):
        fp = out_dir / fn
        print(f'  {fp} ({fp.stat().st_size:,} bytes)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
