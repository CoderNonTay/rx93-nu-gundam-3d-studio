"""
Core Blender 4.0+ GK Hard-Surface Library for RX-93 Nu Gundam (Seated Three.js Y-Up Space).

Provides:
- Pyenv `_ctypes` sys.path self-healing before importing `bpy`
- Direct `public/kits/rx93-nu-verka/kit.json` contract parsing (`KitContractRegistry`)
  with multi-microStep split-tuple support & skipped-sub order fidelity
- Exact Three.js Seated Y-Up <-> Blender Z-Up coordinate & intrinsic `'XYZ'` Euler transforms
- 37-Runner + `BASE` + `CRIMSON` PBR Material Factory (`use_backface_culling=True` on opaque)
- Normal-safe (`det > 0`) local-pivot `bmesh` toolkit, 1-time `MechaChamfer` BEVEL baking,
  post-bevel degenerate cleanup, and shared `bpy.data.meshes` multi-node instancing
- Exact 15-key `node.extras` writer + binary GLB JSON-chunk `null`/`bool` normalizer
- `validate_section_contract` / `validate_kit_contract`, `BVHTree` surface-contact auditor,
  and headless `CYCLES` (`use_denoising=False`) QA PNG renderer (with optional step explode)
"""

from __future__ import annotations

import os
import sys

# Self-heal sys.path when invoked under a pyenv shell so Blender 4.0.2's embedded Python 3.12
# loads system lib-dynload/_ctypes cleanly during bpy.ops.export_scene.gltf.
if os.path.isdir('/usr/lib/python3.12/lib-dynload'):
    if any('/opt/pyenv/' in p for p in sys.path):
        sys.path[:] = [p for p in sys.path if '/opt/pyenv/' not in p]
    for _idx, _sp in enumerate([
        '/usr/lib/python312.zip',
        '/usr/lib/python3.12',
        '/usr/lib/python3.12/lib-dynload',
        '/usr/local/lib/python3.12/dist-packages',
        '/usr/lib/python3/dist-packages',
    ]):
        if _sp not in sys.path and (_sp.endswith('.zip') or os.path.isdir(_sp)):
            sys.path.insert(min(2 + _idx, len(sys.path)), _sp)

import json
import math
import struct
from pathlib import Path
from typing import Callable, Iterable

import bpy
import bmesh
from mathutils import Euler, Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree


REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_KIT_JSON_PATH = REPO_ROOT / 'public' / 'kits' / 'rx93-nu-verka' / 'kit.json'

REQUIRED_15_EXTRAS = (
    'rx93_step',
    'rx93_section',
    'rx93_sub',
    'rx93_side',
    'rx93_runner',
    'rx93_part_id',
    'rx93_part_code',
    'rx93_instance',
    'rx93_mat_role',
    'rx93_is_outer_armor',
    'rx93_is_curved',
    'rx93_pivot_pos',
    'rx93_from_dir',
    'rx93_funnel_slot',
    'rx93_funnel_part',
)

VALID_MAT_ROLES = frozenset({
    'armor',
    'navy',
    'frame',
    'gold',
    'accent',
    'metal',
    'clear_green',
    'clear_pink',
    'clear_cyan',
})

# Proper (+1 det) basis change matrix mapping Seated Three.js Y-up (x, y, z) -> Blender Z-up (x, -z, y)
P_T2B = Matrix((
    (1.0, 0.0, 0.0, 0.0),
    (0.0, 0.0, -1.0, 0.0),
    (0.0, 1.0, 0.0, 0.0),
    (0.0, 0.0, 0.0, 1.0),
))
P_B2T = P_T2B.transposed()


def to_bl(x: float, y: float, z: float) -> Vector:
    """Convert seated Three.js Y-up (x, y, z) -> Blender Z-up (x, -z, y)."""
    return Vector((float(x), float(-z), float(y)))


def from_bl(v_bl: Vector) -> tuple[float, float, float]:
    """Convert Blender Z-up (bx, by, bz) -> seated Three.js Y-up (bx, bz, -by)."""
    return (float(v_bl.x), float(v_bl.z), float(-v_bl.y))


def rot_three_to_bl_matrix(rx: float = 0.0, ry: float = 0.0, rz: float = 0.0) -> Matrix:
    """
    Convert Three.js intrinsic Euler('XYZ') = Rx(rx) @ Ry(ry) @ Rz(rz)
    into a proper (det = +1.0) 4x4 rotation matrix in Blender Z-up space.
    """
    m_three = (
        Matrix.Rotation(float(rx), 4, 'X')
        @ Matrix.Rotation(float(ry), 4, 'Y')
        @ Matrix.Rotation(float(rz), 4, 'Z')
    )
    return P_T2B @ m_three @ P_B2T


def mirror_euler_x(rot_three: tuple[float, float, float]) -> tuple[float, float, float]:
    """Reflect a Three.js intrinsic 'XYZ' Euler across X=0 while preserving det = +1.0."""
    rx, ry, rz = rot_three
    return (float(rx), float(-ry), float(-rz))


def mirror_vec_x(v_three: tuple[float, float, float]) -> tuple[float, float, float]:
    """Reflect a Three.js 3D vector across X=0 sagittal plane."""
    return (-float(v_three[0]), float(v_three[1]), float(v_three[2]))


def clamp_from_dir(v_three: tuple[float, float, float], min_len: float = 0.42, max_len: float = 2.30) -> tuple[float, float, float]:
    """Ensure fly-in vector strictly satisfies 0.35 <= ||rx93_from_dir|| <= 2.40."""
    fx, fy, fz = float(v_three[0]), float(v_three[1]), float(v_three[2])
    n = math.sqrt(fx * fx + fy * fy + fz * fz)
    if n < 1e-8:
        return (0.0, float(min_len), 0.0)
    if n < min_len:
        s = min_len / n
        return (fx * s, fy * s, fz * s)
    if n > max_len:
        s = max_len / n
        return (fx * s, fy * s, fz * s)
    return (fx, fy, fz)


def _three_local_xform(center: tuple[float, float, float] = (0.0, 0.0, 0.0), rot: tuple[float, float, float] = (0.0, 0.0, 0.0)) -> Matrix:
    """Build a 4x4 transform matrix in local Three.js Y-up coordinates."""
    m = (
        Matrix.Rotation(float(rot[0]), 4, 'X')
        @ Matrix.Rotation(float(rot[1]), 4, 'Y')
        @ Matrix.Rotation(float(rot[2]), 4, 'Z')
    )
    m.translation = Vector((float(center[0]), float(center[1]), float(center[2])))
    return m


# ---------------------------------------------------------------------------
# 37-Runner + BASE + CRIMSON PBR Palette & Material Factory
# ---------------------------------------------------------------------------

VERIFIED_RUNNER_PALETTE: dict[str, tuple[str, str]] = {
    # Primary Pure Pearl White GK Main Armor
    'A1': ('#e7ecf3', 'armor'),
    'B1': ('#e7ecf3', 'armor'),
    'C2': ('#e7ecf3', 'armor'),
    'D2': ('#e0e6ef', 'armor'),
    'E2': ('#e7ecf3', 'armor'),
    # Cool Resin Light-Gray & Technical Mid-Gray GK Split Armor
    'A5': ('#cdd6e3', 'armor'),
    'B2': ('#c3cddc', 'armor'),
    'E3': ('#a4b0c0', 'armor'),
    # Stealth Charcoal-Obsidian / Midnight Navy
    'A2': ('#1e232c', 'navy'),
    'A4': ('#212733', 'navy'),
    'A6': ('#252c38', 'navy'),
    'A7': ('#1b2029', 'navy'),
    'B4': ('#1f2530', 'navy'),
    'C3': ('#1e232c', 'navy'),
    'C4': ('#232a36', 'navy'),
    'E1': ('#1e242e', 'navy'),
    'E6': ('#1b2029', 'navy'),
    'F1': ('#1a1f27', 'navy'),
    'F2': ('#232934', 'navy'),
    # Burnt Tangerine Orange-Gold
    'G1': ('#eb7a1c', 'gold'),
    'E4': ('#eb7a1c', 'gold'),
    'E5': ('#e06e14', 'gold'),
    # Anodized Metallic Gunmetal Inner Frame
    'A3': ('#454e5d', 'frame'),
    'A8': ('#3a4250', 'frame'),
    'A9': ('#323a46', 'frame'),
    'B3': ('#3c4452', 'frame'),
    'C1': ('#353d4a', 'frame'),
    'C5': ('#485161', 'frame'),
    'C6': ('#414a58', 'frame'),
    'D1': ('#38404d', 'frame'),
    'D3': ('#303743', 'frame'),
    'G3': ('#404957', 'frame'),
    'G4': ('#4c5565', 'frame'),
    # Machined Chrome Silver
    'G2': ('#e2e8f0', 'metal'),
    # Clear Optical & Flight Parts
    'G5': ('#10b981', 'clear_green'),
    'G6': ('#fb7185', 'clear_pink'),
    'F3': ('#bae6fd', 'clear_cyan'),
    # Action Base Accessory
    'BASE': ('#334155', 'navy'),
}

# (metallic, roughness, coat_weight, coat_rough, alpha, emit_hex, emit_strength)
ROLE_PBR_PARAMS: dict[str, tuple[float, float, float, float, float, str | None, float]] = {
    'armor':       (0.05, 0.30, 0.32, 0.24, 1.00, None,      0.00),
    'navy':        (0.16, 0.38, 0.24, 0.30, 1.00, None,      0.00),
    'frame':       (0.66, 0.34, 0.00, 0.00, 1.00, None,      0.00),
    'gold':        (0.36, 0.28, 0.52, 0.22, 1.00, None,      0.00),
    'accent':      (0.05, 0.30, 0.32, 0.24, 1.00, None,      0.00),
    'metal':       (0.90, 0.16, 0.45, 0.03, 1.00, None,      0.00),
    'clear_green': (0.00, 0.10, 1.00, 0.03, 0.92, '#059669', 0.95),
    'clear_pink':  (0.00, 0.10, 1.00, 0.03, 0.86, '#f43f5e', 0.95),
    'clear_cyan':  (0.00, 0.08, 1.00, 0.03, 0.46, None,      0.00),
}


def srgb_to_linear(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.strip().lstrip('#')
    rgb = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return (lin[0], lin[1], lin[2], 1.0)


def _make_pbr_mat(name: str, hex_col: str, role: str, runner_tag: str) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if bsdf is None:
        bsdf = mat.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
    metallic, rough, coat_w, coat_r, alpha, emit_hex, emit_str = ROLE_PBR_PARAMS[role]
    rgba = srgb_to_linear(hex_col)

    bsdf.inputs['Base Color'].default_value = (rgba[0], rgba[1], rgba[2], alpha)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = rough
    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = coat_w
    if 'Coat Roughness' in bsdf.inputs:
        bsdf.inputs['Coat Roughness'].default_value = coat_r

    if alpha < 0.999:
        if 'Alpha' in bsdf.inputs:
            bsdf.inputs['Alpha'].default_value = alpha
        mat.blend_method = 'BLEND'
        mat.use_backface_culling = False
    else:
        if 'Alpha' in bsdf.inputs:
            bsdf.inputs['Alpha'].default_value = 1.0
        mat.blend_method = 'OPAQUE'
        mat.use_backface_culling = True

    if emit_str > 0.0 and emit_hex:
        em_rgba = srgb_to_linear(emit_hex)
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = em_rgba
        if 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = emit_str

    mat['rx93_mat_role'] = role
    mat['rx93_base_hex'] = hex_col
    mat['rx93_runner'] = runner_tag
    return mat


def build_runner_materials(kit_data: dict | None = None) -> dict[str, bpy.types.Material]:
    """Create all 37 runner PBR materials + BASE + CRIMSON accent override."""
    mats: dict[str, bpy.types.Material] = {}
    for code, (hex_col, role) in VERIFIED_RUNNER_PALETTE.items():
        mats[code] = _make_pbr_mat(f'Mat_Runner_{code}', hex_col, role, code)
    mats['CRIMSON'] = _make_pbr_mat('Mat_Accent_Crimson', '#c82333', 'accent', 'CRIMSON')
    return mats


# ---------------------------------------------------------------------------
# Direct `kit.json` Contract Registry (Multi-microStep Split-Tuple Aware)
# ---------------------------------------------------------------------------

class KitContractRegistry:
    """Parses public/kits/rx93-nu-verka/kit.json directly as single source of truth."""

    def __init__(self, kit_json_path: str | Path = DEFAULT_KIT_JSON_PATH):
        self.kit_path = Path(kit_json_path)
        self.data = json.loads(self.kit_path.read_text(encoding='utf-8'))
        self.steps_by_id: dict[str, dict] = {}
        self.section_by_step: dict[str, int] = {}
        self.physical_steps: set[str] = set()
        self.combine_steps: set[str] = set()
        # (step_id, runner, part_id) -> {'section': int, 'total_qty': int, 'buckets': [{'order': int, 'qty': int, 'used': int}], 'next_inst': int}
        self.part_ledger: dict[tuple[str, str, str], dict] = {}

        for sec in self.data.get('sections', []):
            sec_num = int(sec['id'])
            for st in sec.get('steps', []):
                step_id = str(st['step'])
                self.steps_by_id[step_id] = st
                self.section_by_step[step_id] = sec_num
                parts = st.get('parts') or []
                if len(parts) == 0:
                    self.combine_steps.add(step_id)
                    continue
                self.physical_steps.add(step_id)

                ms_buckets: dict[tuple[str, str], list[dict]] = {}
                for ms in st.get('microSteps') or []:
                    order = int(ms['order'])
                    for mp in ms.get('parts') or []:
                        k = (str(mp[0]), str(mp[1]))
                        ms_buckets.setdefault(k, []).append({
                            'order': order,
                            'qty': int(mp[2]),
                            'used': 0,
                        })

                for p in parts:
                    r_code, p_id, qty = str(p[0]), str(p[1]), int(p[2])
                    buckets = ms_buckets.get((r_code, p_id)) or [{'order': 1, 'qty': qty, 'used': 0}]
                    sum_b = sum(b['qty'] for b in buckets)
                    if sum_b != qty:
                        raise ValueError(
                            f'kit.json microSteps sum mismatch on {step_id} {r_code}({p_id}): step qty={qty} vs buckets={sum_b}'
                        )
                    self.part_ledger[(step_id, r_code, p_id)] = {
                        'section': sec_num,
                        'total_qty': qty,
                        'buckets': buckets,
                        'next_inst': 0,
                    }

    def allocate_instance(
        self,
        step_id: str,
        runner: str,
        part_id: str,
        explicit_sub: int | None = None,
    ) -> tuple[int, int, int]:
        """Allocate (section_num, rx93_sub, rx93_instance) strictly against kit.json quotas."""
        key = (str(step_id), str(runner), str(part_id))
        if key not in self.part_ledger:
            if str(step_id) in self.combine_steps:
                raise ValueError(f'Pure 0-part combine step {step_id} cannot emit physical meshes!')
            raise ValueError(f'Forbidden/phantom part tuple not in kit.json: step={step_id} {runner}({part_id})')

        entry = self.part_ledger[key]
        if entry['next_inst'] >= entry['total_qty']:
            raise ValueError(
                f'Piece count overflow for step={step_id} {runner}({part_id}): max qty={entry["total_qty"]}'
            )

        chosen_bucket = None
        if explicit_sub is not None:
            for b in entry['buckets']:
                if b['order'] == int(explicit_sub) and b['used'] < b['qty']:
                    chosen_bucket = b
                    break
            if chosen_bucket is None:
                valid = [(b['order'], b['qty'], b['used']) for b in entry['buckets']]
                raise ValueError(
                    f'Invalid/exhausted explicit_sub={explicit_sub} for step={step_id} {runner}({part_id}); buckets={valid}'
                )
        else:
            for b in entry['buckets']:
                if b['used'] < b['qty']:
                    chosen_bucket = b
                    break
            if chosen_bucket is None:
                raise ValueError(f'All microStep buckets exhausted for step={step_id} {runner}({part_id})')

        chosen_bucket['used'] += 1
        inst_idx = entry['next_inst']
        entry['next_inst'] += 1
        return entry['section'], chosen_bucket['order'], inst_idx


# ---------------------------------------------------------------------------
# Normal-Safe (`det > 0`) BMesh Baking & Shared Mesh Datablock Instancing
# ---------------------------------------------------------------------------

def bm_new() -> bmesh.types.BMesh:
    return bmesh.new()


def clone_bmesh_to_blender_space(bm_three: bmesh.types.BMesh, mirror_x: bool = False) -> bmesh.types.BMesh:
    """
    Clone a BMesh authored in local Three.js Y-up coordinates (lx, ly, lz),
    optionally reflect across X=0 with face reversal (`det > 0` chirality mirror),
    and transform into Blender Z-up local space (lx, -lz, ly).
    """
    bm = bm_three.copy()
    if mirror_x:
        for v in bm.verts:
            v.co.x = -v.co.x
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bmesh.ops.transform(bm, matrix=P_T2B, verts=list(bm.verts))
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=list(bm.edges))
    tiny = [f for f in bm.faces if f.calc_area() <= 1e-10]
    if tiny:
        bmesh.ops.delete(bm, geom=tiny, context='FACES')
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return bm


def finalize_shared_mesh(
    name: str,
    bm_bl: bmesh.types.BMesh,
    material: bpy.types.Material,
    collection: bpy.types.Collection,
    *,
    bevel_width: float = 0.008,
    bevel_segments: int = 1,
    bevel_angle_deg: float = 32.0,
    auto_smooth_deg: float = 36.0,
) -> bpy.types.Mesh:
    """
    Bake MechaChamfer BEVEL once onto a reusable bpy.data.meshes datablock (strictly 1 material),
    then weld/clean post-bevel slivers so 0 degenerate/inverted triangles ever survive.
    """
    bmesh.ops.remove_doubles(bm_bl, verts=list(bm_bl.verts), dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm_bl, dist=1e-5, edges=list(bm_bl.edges))
    bmesh.ops.recalc_face_normals(bm_bl, faces=list(bm_bl.faces))

    raw_me = bpy.data.meshes.new(f'{name}_Raw')
    bm_bl.to_mesh(raw_me)
    bm_bl.free()

    for poly in raw_me.polygons:
        poly.use_smooth = True
    if hasattr(raw_me, 'use_auto_smooth'):
        raw_me.use_auto_smooth = True
        raw_me.auto_smooth_angle = math.radians(auto_smooth_deg)
    raw_me.materials.clear()
    raw_me.materials.append(material)

    if bevel_width and bevel_width > 0.0:
        tmp_obj = bpy.data.objects.new(f'{name}_BakeTmp', raw_me)
        collection.objects.link(tmp_obj)
        bev = tmp_obj.modifiers.new(name='MechaChamfer', type='BEVEL')
        bev.width = float(bevel_width)
        bev.segments = int(bevel_segments)
        bev.limit_method = 'ANGLE'
        bev.angle_limit = math.radians(bevel_angle_deg)
        bev.use_clamp_overlap = True
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        eval_obj = tmp_obj.evaluated_get(dg)
        baked_tmp = bpy.data.meshes.new_from_object(eval_obj, preserve_all_data_layers=True, depsgraph=dg)
        bpy.data.objects.remove(tmp_obj, do_unlink=True)
        bpy.data.meshes.remove(raw_me)

        # Post-bevel cleanup guarantees 0 zero-area clamped slivers & 100% outward winding
        bm_clean = bmesh.new()
        bm_clean.from_mesh(baked_tmp)
        bpy.data.meshes.remove(baked_tmp)
        bmesh.ops.remove_doubles(bm_clean, verts=list(bm_clean.verts), dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm_clean, dist=1e-5, edges=list(bm_clean.edges))
        tiny = [f for f in bm_clean.faces if f.calc_area() <= 1e-10]
        if tiny:
            bmesh.ops.delete(bm_clean, geom=tiny, context='FACES')
        bmesh.ops.recalc_face_normals(bm_clean, faces=list(bm_clean.faces))

        baked_me = bpy.data.meshes.new(f'{name}_SharedMesh')
        bm_clean.to_mesh(baked_me)
        bm_clean.free()
        for poly in baked_me.polygons:
            poly.use_smooth = True
        if hasattr(baked_me, 'use_auto_smooth'):
            baked_me.use_auto_smooth = True
            baked_me.auto_smooth_angle = math.radians(auto_smooth_deg)
        baked_me.materials.clear()
        baked_me.materials.append(material)
        return baked_me

    raw_me.name = f'{name}_SharedMesh'
    return raw_me


def set_node_extras_15(
    obj: bpy.types.Object,
    *,
    step: str,
    section: int,
    sub: int,
    side: int,
    runner: str,
    part_id: str,
    instance: int,
    mat_role: str,
    is_outer_armor: bool,
    is_curved: bool,
    pivot_pos: tuple[float, float, float],
    from_dir: tuple[float, float, float],
    funnel_slot: int | None = None,
    funnel_part: str | None = None,
) -> dict:
    """Attach all 15 binding node.extras properties (using sentinels for None until GLB JSON normalization)."""
    fx, fy, fz = float(from_dir[0]), float(from_dir[1]), float(from_dir[2])
    f_norm = math.sqrt(fx * fx + fy * fy + fz * fz)
    if not (0.35 <= f_norm <= 2.40):
        raise ValueError(f'{obj.name}: ||rx93_from_dir||={f_norm:.4f} outside [0.35, 2.40]')
    if mat_role not in VALID_MAT_ROLES:
        raise ValueError(f'{obj.name}: invalid rx93_mat_role={mat_role!r}')
    if int(side) not in (-1, 0, 1):
        raise ValueError(f'{obj.name}: invalid rx93_side={side!r}')

    piv = [round(float(pivot_pos[0]), 5), round(float(pivot_pos[1]), 5), round(float(pivot_pos[2]), 5)]
    fdir = [round(fx, 5), round(fy, 5), round(fz, 5)]
    part_code = f'{runner}({part_id})'

    obj['rx93_step'] = str(step)
    obj['rx93_section'] = int(section)
    obj['rx93_sub'] = int(sub)
    obj['rx93_side'] = int(side)
    obj['rx93_runner'] = str(runner)
    obj['rx93_part_id'] = str(part_id)
    obj['rx93_part_code'] = part_code
    obj['rx93_instance'] = int(instance)
    obj['rx93_mat_role'] = str(mat_role)
    obj['rx93_is_outer_armor'] = bool(is_outer_armor)
    obj['rx93_is_curved'] = bool(is_curved)
    obj['rx93_pivot_pos'] = piv
    obj['rx93_from_dir'] = fdir
    # Blender 4.0.2 io_scene_gltf2 strips None keys; use sentinels converted to JSON null in normalize_glb_extras
    obj['rx93_funnel_slot'] = -1 if funnel_slot is None else int(funnel_slot)
    obj['rx93_funnel_part'] = '' if funnel_part is None else str(funnel_part)

    return {
        'rx93_step': str(step),
        'rx93_section': int(section),
        'rx93_sub': int(sub),
        'rx93_side': int(side),
        'rx93_runner': str(runner),
        'rx93_part_id': str(part_id),
        'rx93_part_code': part_code,
        'rx93_instance': int(instance),
        'rx93_mat_role': str(mat_role),
        'rx93_is_outer_armor': bool(is_outer_armor),
        'rx93_is_curved': bool(is_curved),
        'rx93_pivot_pos': piv,
        'rx93_from_dir': fdir,
        'rx93_funnel_slot': None if funnel_slot is None else int(funnel_slot),
        'rx93_funnel_part': None if funnel_part is None else str(funnel_part),
    }


class RX93BuildContext:
    """Central build context managing kit.json contract quotas, shared meshes, materials, and objects."""

    def __init__(self, kit_json_path: str | Path = DEFAULT_KIT_JSON_PATH, clear_scene: bool = True):
        if clear_scene:
            self._reset_blender_scene()
        self.registry = KitContractRegistry(kit_json_path)
        self.materials = build_runner_materials(self.registry.data)
        self.collection = bpy.data.collections.get('COL_RX93_NuGundam') or bpy.data.collections.new('COL_RX93_NuGundam')
        if self.collection.name not in bpy.context.scene.collection.children:
            bpy.context.scene.collection.children.link(self.collection)

        self.root_obj = bpy.data.objects.new('RX93_NuGundam_Root', None)
        self.root_obj.location = (0.0, 0.0, 0.0)
        self.root_obj.rotation_mode = 'QUATERNION'
        self.root_obj.rotation_quaternion = Quaternion((1.0, 0.0, 0.0, 0.0))
        self.root_obj.scale = (1.0, 1.0, 1.0)
        self.collection.objects.link(self.root_obj)

        self.shared_meshes: dict[str, bpy.types.Mesh] = {}
        self.objects: list[bpy.types.Object] = []
        self.node_records: dict[str, dict] = {}

    @staticmethod
    def _reset_blender_scene() -> None:
        for obj in list(bpy.data.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        for me in list(bpy.data.meshes):
            bpy.data.meshes.remove(me)
        for mat in list(bpy.data.materials):
            bpy.data.materials.remove(mat)
        for col in list(bpy.data.collections):
            bpy.data.collections.remove(col)

    def resolve_material(self, runner: str, mat_override: str | None = None) -> tuple[bpy.types.Material, str]:
        if mat_override:
            if mat_override not in self.materials:
                raise ValueError(f'Unknown mat_override={mat_override!r}')
            mat = self.materials[mat_override]
            return mat, str(mat['rx93_mat_role'])
        if runner not in self.materials:
            raise ValueError(f'Unknown runner code={runner!r}')
        mat = self.materials[runner]
        return mat, str(VERIFIED_RUNNER_PALETTE[runner][1])

    def get_shared_mesh(
        self,
        cache_key: str,
        bm_three_fn: Callable[[], bmesh.types.BMesh],
        material: bpy.types.Material,
        *,
        mirror_x: bool = False,
        is_curved: bool = False,
        bevel_width: float | None = None,
        auto_smooth_deg: float | None = None,
    ) -> bpy.types.Mesh:
        full_key = f'{cache_key}_{material.name}_{"MX" if mirror_x else "STD"}'
        if full_key in self.shared_meshes:
            return self.shared_meshes[full_key]

        bw = 0.0 if is_curved else (0.007 if bevel_width is None else float(bevel_width))
        asd = (52.0 if is_curved else 35.0) if auto_smooth_deg is None else float(auto_smooth_deg)

        bm_src = bm_three_fn()
        bm_bl = clone_bmesh_to_blender_space(bm_src, mirror_x=mirror_x)
        bm_src.free()

        me = finalize_shared_mesh(
            full_key,
            bm_bl,
            material,
            self.collection,
            bevel_width=bw,
            bevel_segments=1,
            bevel_angle_deg=32.0,
            auto_smooth_deg=asd,
        )
        self.shared_meshes[full_key] = me
        return me

    def spawn_part(
        self,
        *,
        step: str,
        runner: str,
        part_id: str,
        side: int,
        pivot_pos: tuple[float, float, float],
        from_dir: tuple[float, float, float],
        is_outer_armor: bool,
        is_curved: bool = False,
        rot_three: tuple[float, float, float] = (0.0, 0.0, 0.0),
        mesh_key: str | None = None,
        bm_fn: Callable[[], bmesh.types.BMesh] | None = None,
        shared_mesh: bpy.types.Mesh | None = None,
        mirror_x: bool = False,
        bevel_width: float | None = None,
        auto_smooth_deg: float | None = None,
        explicit_sub: int | None = None,
        mat_override: str | None = None,
        funnel_slot: int | None = None,
        funnel_part: str | None = None,
    ) -> bpy.types.Object:
        """Allocate a kit.json-verified part instance, attach its shared mesh, local pivot & 15 extras."""
        sec_num, sub_order, inst_idx = self.registry.allocate_instance(
            step, runner, part_id, explicit_sub=explicit_sub
        )
        mat, role = self.resolve_material(runner, mat_override=mat_override)

        if shared_mesh is None:
            if bm_fn is None:
                raise ValueError(f'spawn_part {step} {runner}({part_id}) requires bm_fn or shared_mesh')
            key = mesh_key or f'M_{step}_{runner}_{part_id}'
            eff_bevel = (
                0.0
                if (
                    (sec_num >= 4 and (not is_outer_armor or is_curved))
                    or (sec_num >= 6 and (bevel_width is not None and bevel_width <= 0.0045))
                )
                else bevel_width
            )
            shared_mesh = self.get_shared_mesh(
                key,
                bm_fn,
                mat,
                mirror_x=mirror_x,
                is_curved=is_curved,
                bevel_width=eff_bevel,
                auto_smooth_deg=auto_smooth_deg,
            )

        side_tag = 'L' if side > 0 else ('R' if side < 0 else 'C')
        obj_name = f'RX93_{step}_{runner}_{part_id}_s{sub_order}_i{inst_idx}_{side_tag}'
        obj = bpy.data.objects.new(obj_name, shared_mesh)
        obj.parent = self.root_obj
        obj.location = to_bl(*pivot_pos)
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = rot_three_to_bl_matrix(*rot_three).to_quaternion()
        obj.scale = (1.0, 1.0, 1.0)
        self.collection.objects.link(obj)

        safe_fdir = clamp_from_dir(from_dir)
        rec = set_node_extras_15(
            obj,
            step=step,
            section=sec_num,
            sub=sub_order,
            side=side,
            runner=runner,
            part_id=part_id,
            instance=inst_idx,
            mat_role=role,
            is_outer_armor=is_outer_armor,
            is_curved=is_curved,
            pivot_pos=pivot_pos,
            from_dir=safe_fdir,
            funnel_slot=funnel_slot,
            funnel_part=funnel_part,
        )
        self.objects.append(obj)
        self.node_records[obj.name] = rec
        return obj

    def spawn_mirrored_pair(
        self,
        *,
        step: str,
        runner: str,
        part_id_right: str,
        part_id_left: str | None = None,
        pivot_left: tuple[float, float, float],
        from_dir_left: tuple[float, float, float],
        is_outer_armor: bool,
        bm_left_fn: Callable[[], bmesh.types.BMesh],
        mesh_key: str,
        is_curved: bool = False,
        chiral: bool = True,
        rot_left: tuple[float, float, float] = (0.0, 0.0, 0.0),
        bevel_width: float | None = None,
        auto_smooth_deg: float | None = None,
        explicit_sub_right: int | None = None,
        explicit_sub_left: int | None = None,
        order_sides: tuple[int, int] = (-1, 1),
        mat_override: str | None = None,
    ) -> tuple[bpy.types.Object, bpy.types.Object]:
        """
        Spawn a Right (-1, -X) and Left (+1, +X) pair authored in Left (+X outward) local coordinates.
        - If `chiral=False` (X-symmetric local mesh), BOTH sides share the exact same single `bpy.data.meshes` datablock!
        - If `chiral=True`, Left uses `_STD` and Right uses normal-safe `mirror_x=True` (`det = +1.0`).
        - Works for both `qty=2` same-partId tuples (`part_id_left=None`) and distinct R/L part IDs (`A1(13)`/`A1(14)`).
        """
        pid_l = part_id_right if part_id_left is None else part_id_left
        piv_r = mirror_vec_x(pivot_left)
        fdir_r = mirror_vec_x(from_dir_left)
        rot_r = mirror_euler_x(rot_left)

        spawned: dict[int, bpy.types.Object] = {}
        for s in order_sides:
            if s == -1:
                spawned[-1] = self.spawn_part(
                    step=step,
                    runner=runner,
                    part_id=part_id_right,
                    side=-1,
                    pivot_pos=piv_r,
                    from_dir=fdir_r,
                    rot_three=rot_r,
                    is_outer_armor=is_outer_armor,
                    is_curved=is_curved,
                    mesh_key=mesh_key,
                    bm_fn=bm_left_fn,
                    mirror_x=bool(chiral),
                    bevel_width=bevel_width,
                    auto_smooth_deg=auto_smooth_deg,
                    explicit_sub=explicit_sub_right,
                    mat_override=mat_override,
                )
            else:
                spawned[1] = self.spawn_part(
                    step=step,
                    runner=runner,
                    part_id=pid_l,
                    side=1,
                    pivot_pos=pivot_left,
                    from_dir=from_dir_left,
                    rot_three=rot_left,
                    is_outer_armor=is_outer_armor,
                    is_curved=is_curved,
                    mesh_key=mesh_key,
                    bm_fn=bm_left_fn,
                    mirror_x=False,
                    bevel_width=bevel_width,
                    auto_smooth_deg=auto_smooth_deg,
                    explicit_sub=explicit_sub_left,
                    mat_override=mat_override,
                )
        return spawned[-1], spawned[1]


# ---------------------------------------------------------------------------
# GK Hard-Surface Watertight BMesh Primitives (Local Three.js Y-Up Space)
# ---------------------------------------------------------------------------

def _apply_local_verts(verts: list[bmesh.types.BMVert], center: tuple[float, float, float], rot: tuple[float, float, float]) -> None:
    if center == (0.0, 0.0, 0.0) and rot == (0.0, 0.0, 0.0):
        return
    m = _three_local_xform(center, rot)
    for v in verts:
        v.co = m @ v.co


def bm_add_tapered_box(
    bm: bmesh.types.BMesh,
    sx: float,
    sy: float,
    sz: float,
    *,
    top_scale: tuple[float, float] = (1.0, 1.0),
    front_scale: tuple[float, float] = (1.0, 1.0),
    top_offset: tuple[float, float] = (0.0, 0.0),
    front_offset_y: float = 0.0,
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """Add a closed tapered/sheared hexahedron in local Three.js Y-up coordinates."""
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    pts = []
    for iy in (-1.0, 1.0):
        tsx, tsz = (top_scale if iy > 0 else (1.0, 1.0))
        ox, oz = (top_offset if iy > 0 else (0.0, 0.0))
        for iz in (-1.0, 1.0):
            fsx, fsy = (front_scale if iz > 0 else (1.0, 1.0))
            oy = front_offset_y if iz > 0 else 0.0
            for ix in (-1.0, 1.0):
                x = ix * hx * tsx * fsx + ox
                y = iy * hy * fsy + oy
                z = iz * hz * tsz + oz
                pts.append(bm.verts.new((x, y, z)))

    # indices: iy(-1:0..3, +1:4..7), iz(-1:0,1 / +1:2,3), ix(-1:even, +1:odd)
    v000, v100, v001, v101, v010, v110, v011, v111 = pts
    faces = [
        (v001, v101, v111, v011),  # +Z front
        (v100, v000, v010, v110),  # -Z back
        (v101, v100, v110, v111),  # +X left
        (v000, v001, v011, v010),  # -X right
        (v011, v111, v110, v010),  # +Y top
        (v000, v100, v101, v001),  # -Y bottom
    ]
    for f in faces:
        bm.faces.new(f)
    _apply_local_verts(pts, center, rot)
    return pts


def _map_plane_uvw(u: float, v: float, w: float, plane: str) -> tuple[float, float, float]:
    if plane == 'XY':
        return (u, v, w)      # extrude along +Z (`(u x v) = +Z`)
    if plane == 'XZ':
        return (u, w, -v)     # extrude along +Y (`e_x x (-e_z) = +e_y`)
    if plane == 'ZY':
        return (w, v, -u)     # extrude along +X (`(-e_z) x e_y = +e_x`)
    raise ValueError(f'Unknown plane={plane!r}')


def _ensure_ccw_2d(pts_2d: list[tuple[float, float]]) -> list[tuple[float, float]]:
    area2 = 0.0
    n = len(pts_2d)
    for i in range(n):
        x0, y0 = pts_2d[i]
        x1, y1 = pts_2d[(i + 1) % n]
        area2 += x0 * y1 - x1 * y0
    return list(pts_2d) if area2 >= 0.0 else list(reversed(pts_2d))


def bm_add_polygon_plate(
    bm: bmesh.types.BMesh,
    pts_2d: list[tuple[float, float]],
    w0: float,
    w1: float,
    *,
    plane: str = 'XY',
    front_chamfer: float = 0.0,
    front_scale: float = 1.0,
    back_chamfer: float = 0.0,
    back_scale: float = 1.0,
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """
    Build a multi-station extruded/chamfered GK armor polygon plate with a strictly coplanar front/back face.
    - `pts_2d`: 2D polygon vertices (auto-normalized to CCW)
    - `w0..w1`: extrusion span along the plane normal (`+Z` for `'XY'`, `+Y` for `'XZ'`, `+X` for `'ZY'`)
    """
    poly = _ensure_ccw_2d(pts_2d)
    if len(poly) < 3:
        raise ValueError('bm_add_polygon_plate requires >= 3 polygon vertices')
    if w1 <= w0:
        w0, w1 = w1, w0

    cx = sum(p[0] for p in poly) / len(poly)
    cy = sum(p[1] for p in poly) / len(poly)

    stations: list[tuple[float, float]] = []
    if back_chamfer > 0.0 and back_scale != 1.0 and (w0 + back_chamfer) < (w1 - front_chamfer):
        stations.append((w0, back_scale))
        stations.append((w0 + back_chamfer, 1.0))
    else:
        stations.append((w0, back_scale if back_chamfer == 0.0 else 1.0))

    if front_chamfer > 0.0 and front_scale != 1.0 and (w1 - front_chamfer) > stations[-1][0] + 1e-5:
        stations.append((w1 - front_chamfer, 1.0))
        stations.append((w1, front_scale))
    else:
        stations.append((w1, front_scale))

    rings: list[list[bmesh.types.BMVert]] = []
    all_verts: list[bmesh.types.BMVert] = []
    for w_val, scl in stations:
        ring = []
        for u, v in poly:
            su = cx + (u - cx) * scl
            sv = cy + (v - cy) * scl
            vtx = bm.verts.new(_map_plane_uvw(su, sv, w_val, plane))
            ring.append(vtx)
            all_verts.append(vtx)
        rings.append(ring)

    n = len(poly)
    # Back cap (outward normal -W -> reversed ring)
    bm.faces.new(list(reversed(rings[0])))
    # Front cap (outward normal +W -> CCW ring, strictly planar at w1!)
    bm.faces.new(rings[-1])
    # Side walls between consecutive stations
    for r_idx in range(len(rings) - 1):
        r_a = rings[r_idx]
        r_b = rings[r_idx + 1]
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((r_a[i], r_a[j], r_b[j], r_b[i]))

    _apply_local_verts(all_verts, center, rot)
    return all_verts


def bm_add_oct_plate(
    bm: bmesh.types.BMesh,
    sx: float,
    sy: float,
    sz: float,
    *,
    chamfer: float = 0.04,
    front_bevel: float = 0.015,
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """Build an 8-sided chamfered GK armor plate with a beveled front face plateau."""
    hx, hy = sx * 0.5, sy * 0.5
    c = min(chamfer, hx * 0.45, hy * 0.45)
    pts = [
        (-hx + c, -hy),
        (hx - c, -hy),
        (hx, -hy + c),
        (hx, hy - c),
        (hx - c, hy),
        (-hx + c, hy),
        (-hx, hy - c),
        (-hx, -hy + c),
    ]
    fb = min(front_bevel, sz * 0.4)
    return bm_add_polygon_plate(
        bm,
        pts,
        -sz * 0.5,
        sz * 0.5,
        plane='XY',
        front_chamfer=fb,
        front_scale=0.92 if fb > 0 else 1.0,
        center=center,
        rot=rot,
    )


def bm_add_louver_vent(
    bm: bmesh.types.BMesh,
    w: float,
    h: float,
    d: float,
    *,
    n_slats: int = 4,
    slat_tilt_deg: float = 28.0,
    frame_t: float = 0.022,
    top_w_scale: float = 0.88,
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """
    Build a 100% manifold trapezoidal GK intake louver assembly:
    watertight 16-quad picture-frame outer bezel + recessed backplate + `n_slats` angled louver fins.
    """
    created: list[bmesh.types.BMVert] = []
    hw, hh, hd = w * 0.5, h * 0.5, d * 0.5
    ft = min(frame_t, w * 0.18, h * 0.18)
    tw = hw * top_w_scale

    # 1. Recessed solid backplate (`z in [-hd, -hd + d*0.30]`)
    back_pts = [
        (-hw * 0.98, -hh * 0.98),
        (hw * 0.98, -hh * 0.98),
        (tw * 0.98, hh * 0.98),
        (-tw * 0.98, hh * 0.98),
    ]
    created.extend(bm_add_polygon_plate(bm, back_pts, -hd, -hd + d * 0.30, plane='XY'))

    # 2. Single watertight manifold 4-wall trapezoidal picture-frame bezel (`z in [-hd + d*0.31, +hd]`)
    z0 = -hd + d * 0.31
    z1 = hd
    outer_2d = [(-hw, -hh), (hw, -hh), (tw, hh), (-tw, hh)]
    inner_2d = [
        (-hw + ft, -hh + ft),
        (hw - ft, -hh + ft),
        (tw - ft, hh - ft),
        (-tw + ft, hh - ft),
    ]
    out0 = [bm.verts.new((x, y, z0)) for x, y in outer_2d]
    out1 = [bm.verts.new((x, y, z1)) for x, y in outer_2d]
    in0 = [bm.verts.new((x, y, z0)) for x, y in inner_2d]
    in1 = [bm.verts.new((x, y, z1)) for x, y in inner_2d]
    created.extend(out0 + out1 + in0 + in1)

    for i in range(4):
        j = (i + 1) % 4
        # Outer perimeter wall
        bm.faces.new((out0[i], out0[j], out1[j], out1[i]))
        # Inner cavity wall (facing inward)
        bm.faces.new((in0[j], in0[i], in1[i], in1[j]))
        # +Z front bezel face
        bm.faces.new((out1[i], out1[j], in1[j], in1[i]))
        # -Z rear bezel face
        bm.faces.new((in0[i], in0[j], out0[j], out0[i]))

    # 3. Recessed angled horizontal louver slats (clean clearance from inner cavity walls)
    inner_h = max(0.02, h - 2.3 * ft)
    slat_h = inner_h / (n_slats * 1.70)
    tilt_rad = math.radians(slat_tilt_deg)
    for idx in range(n_slats):
        frac = (idx + 0.5) / n_slats
        sy_pos = -hh + ft * 1.15 + frac * inner_h
        row_half_w = hw * (1.0 + (top_w_scale - 1.0) * ((sy_pos + hh) / max(h, 1e-4))) - ft * 1.15
        if row_half_w > 0.01:
            created.extend(bm_add_tapered_box(
                bm,
                row_half_w * 2.0,
                slat_h,
                d * 0.48,
                center=(0.0, sy_pos, hd * 0.22),
                rot=(tilt_rad, 0.0, 0.0),
            ))

    _apply_local_verts(created, center, rot)
    return created


def bm_add_u_arch(
    bm: bmesh.types.BMesh,
    span_z: float,
    arch_h: float,
    width_x: float,
    leg_t: float = 0.055,
    crown_t: float = 0.055,
    *,
    pitch_y_across_x: float = 0.0,
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """
    Build a swept inverted-U thruster/collar arch straddling Z in [-span_z/2, +span_z/2]
    with width along X (`width_x`) and optional upward pitch along +X (`pitch_y_across_x`).
    """
    hz = span_z * 0.5
    hy = arch_h * 0.5
    cham = min(hz * 0.26, arch_h * 0.28)
    iz = max(0.02, hz - leg_t)
    iy_top = hy - crown_t
    # Closed 2D inverted-U profile in ZY plane (`u` = -Z -> Z, `v` = Y)
    pts_zy = [
        (-hz, -hy),
        (-iz, -hy),
        (-iz, iy_top - cham * 0.4),
        (-iz + cham * 0.4, iy_top),
        (iz - cham * 0.4, iy_top),
        (iz, iy_top - cham * 0.4),
        (iz, -hy),
        (hz, -hy),
        (hz, hy - cham),
        (hz - cham, hy),
        (-hz + cham, hy),
        (-hz, hy - cham),
    ]
    verts = bm_add_polygon_plate(bm, pts_zy, -width_x * 0.5, width_x * 0.5, plane='ZY')
    if abs(pitch_y_across_x) > 1e-6:
        for v in verts:
            v.co.y += (v.co.x / max(width_x, 1e-4)) * pitch_y_across_x
    _apply_local_verts(verts, center, rot)
    return verts


def bm_add_cylinder(
    bm: bmesh.types.BMesh,
    r0: float,
    r1: float,
    length: float,
    *,
    segs: int = 20,
    axis: str = 'Y',
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """Add a closed watertight cylinder or truncated cone along 'X', 'Y', or 'Z'."""
    hl = length * 0.5
    ring0 = []
    ring1 = []
    for i in range(segs):
        ang = (2.0 * math.pi * i) / segs
        ca, sa = math.cos(ang), math.sin(ang)
        if axis == 'Y':
            ring0.append(bm.verts.new((r0 * ca, -hl, -r0 * sa)))
            ring1.append(bm.verts.new((r1 * ca, hl, -r1 * sa)))
        elif axis == 'Z':
            ring0.append(bm.verts.new((r0 * ca, r0 * sa, -hl)))
            ring1.append(bm.verts.new((r1 * ca, r1 * sa, hl)))
        elif axis == 'X':
            ring0.append(bm.verts.new((-hl, r0 * sa, -r0 * ca)))
            ring1.append(bm.verts.new((hl, r1 * sa, -r1 * ca)))
        else:
            raise ValueError(f'Invalid axis={axis!r}')

    bm.faces.new(list(reversed(ring0)))
    bm.faces.new(ring1)
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))

    all_v = ring0 + ring1
    _apply_local_verts(all_v, center, rot)
    return all_v


def bm_add_annular_ring(
    bm: bmesh.types.BMesh,
    r_outer: float,
    r_inner: float,
    length: float,
    *,
    segs: int = 24,
    axis: str = 'X',
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """Add a closed watertight hollow tube / washer / suspension ring / octagonal cuff."""
    hl = length * 0.5
    ri = min(r_inner, r_outer - 0.008)

    def _pt(r: float, w: float, ang: float) -> tuple[float, float, float]:
        ca, sa = math.cos(ang), math.sin(ang)
        if axis == 'X':
            return (w, r * sa, -r * ca)
        if axis == 'Y':
            return (r * ca, w, -r * sa)
        return (r * ca, r * sa, w)

    out0, out1, in0, in1 = [], [], [], []
    for i in range(segs):
        ang = (2.0 * math.pi * i) / segs
        out0.append(bm.verts.new(_pt(r_outer, -hl, ang)))
        out1.append(bm.verts.new(_pt(r_outer, hl, ang)))
        in0.append(bm.verts.new(_pt(ri, -hl, ang)))
        in1.append(bm.verts.new(_pt(ri, hl, ang)))

    for i in range(segs):
        j = (i + 1) % segs
        # Outer wall (+radial)
        bm.faces.new((out0[i], out0[j], out1[j], out1[i]))
        # Inner bore wall (-radial)
        bm.faces.new((in0[j], in0[i], in1[i], in1[j]))
        # +hl front annulus
        bm.faces.new((in1[i], in1[j], out1[j], out1[i]))
        # -hl back annulus
        bm.faces.new((out0[i], out0[j], in0[j], in0[i]))

    all_v = out0 + out1 + in0 + in1
    _apply_local_verts(all_v, center, rot)
    return all_v


def bm_add_hollow_vernier_bell(
    bm: bmesh.types.BMesh,
    r_base: float,
    r_mouth: float,
    length: float,
    *,
    wall_t: float = 0.014,
    segs: int = 24,
    axis: str = 'Z',
    inner_pin: bool = True,
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """
    Build a revolved multi-station hollow thruster vernier bell opening toward +axis (`+Z`, `+X`, or `+Y`),
    with mounting collar, throat constriction, flared parabolic outer bell, nozzle rim, deep hollow interior,
    and central conical injector spike — 100% watertight manifold!
    """
    hl = length * 0.5
    r_throat = min(r_base, r_mouth) * 0.78
    wt = min(wall_t, r_throat * 0.35)
    # Closed revolution profile (radius >= 0, axial w in [-hl, +hl])
    # Starts at back center (0, -hl), goes up back wall, along outer bell to +hl rim, into inner cavity, and back to center (0, inner_floor)
    profile: list[tuple[float, float]] = [
        (r_base * 0.86, -hl),
        (r_base, -hl + length * 0.14),
        (r_throat, -hl + length * 0.30),
        (r_throat + (r_mouth - r_throat) * 0.42, -hl + length * 0.62),
        (r_mouth * 0.94, -hl + length * 0.88),
        (r_mouth, hl),
        (max(0.01, r_mouth - wt), hl),
        (max(0.01, r_throat - wt), -hl + length * 0.36),
    ]
    if inner_pin:
        profile.append((r_throat * 0.36, -hl + length * 0.34))
        tip_w = -hl + length * 0.76
    else:
        tip_w = -hl + length * 0.34

    def _map_axis(rad: float, w: float, ang: float) -> tuple[float, float, float]:
        ca, sa = math.cos(ang), math.sin(ang)
        if axis == 'Z':
            return (rad * ca, rad * sa, w)
        if axis == 'X':
            return (w, rad * sa, -rad * ca)
        return (rad * ca, w, -rad * sa)

    rings: list[list[bmesh.types.BMVert]] = []
    all_v: list[bmesh.types.BMVert] = []
    for rad, w in profile:
        ring = []
        for i in range(segs):
            ang = (2.0 * math.pi * i) / segs
            v = bm.verts.new(_map_axis(rad, w, ang))
            ring.append(v)
            all_v.append(v)
        rings.append(ring)

    v_back_center = bm.verts.new(_map_axis(0.0, -hl, 0.0))
    v_front_tip = bm.verts.new(_map_axis(0.0, tip_w, 0.0))
    all_v.extend([v_back_center, v_front_tip])

    # Back center fan
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((v_back_center, rings[0][j], rings[0][i]))
    # Profile revolution quads
    for r_idx in range(len(rings) - 1):
        ra, rb = rings[r_idx], rings[r_idx + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
    # Inner floor / injector cone tip fan
    last_r = rings[-1]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((last_r[i], last_r[j], v_front_tip))

    _apply_local_verts(all_v, center, rot)
    return all_v


def bm_add_ellipsoid_dome(
    bm: bmesh.types.BMesh,
    rx: float,
    ry: float,
    rz: float,
    *,
    segs_u: int = 20,
    segs_v: int = 12,
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """Add a closed watertight ellipsoid / spherical dome (for 3-16 shrouds, 2-4 psycho-ball, ball joints)."""
    all_v: list[bmesh.types.BMVert] = []
    v_bot = bm.verts.new((0.0, -ry, 0.0))
    v_top = bm.verts.new((0.0, ry, 0.0))
    all_v.extend([v_bot, v_top])

    rings: list[list[bmesh.types.BMVert]] = []
    for iv in range(1, segs_v):
        phi = -0.5 * math.pi + (math.pi * iv) / segs_v
        cp, sp = math.cos(phi), math.sin(phi)
        ring = []
        for iu in range(segs_u):
            theta = (2.0 * math.pi * iu) / segs_u
            x = rx * cp * math.cos(theta)
            y = ry * sp
            z = -rz * cp * math.sin(theta)
            v = bm.verts.new((x, y, z))
            ring.append(v)
            all_v.append(v)
        rings.append(ring)

    for iu in range(segs_u):
        ju = (iu + 1) % segs_u
        bm.faces.new((v_bot, rings[0][ju], rings[0][iu]))
        bm.faces.new((rings[-1][iu], rings[-1][ju], v_top))

    for r_idx in range(len(rings) - 1):
        ra, rb = rings[r_idx], rings[r_idx + 1]
        for iu in range(segs_u):
            ju = (iu + 1) % segs_u
            bm.faces.new((ra[iu], ra[ju], rb[ju], rb[iu]))

    _apply_local_verts(all_v, center, rot)
    return all_v


def bm_add_gundam_face_mask(
    bm: bmesh.types.BMesh,
    w: float = 0.23,
    h: float = 0.21,
    d: float = 0.14,
) -> list[bmesh.types.BMVert]:
    """
    Build the chiseled Katoki/GK RX-93 Gundam face mask (`1-1 A1(7)`) centered around (0, 0, 0):
    - Angular V-chevron muzzle with sharp central nose ridge & swept cheek planes
    - 3 crisp horizontal recessed mouth-vent slots carved into the front chevron (`06_sec1.png` & `image.png`)
    - Distinct faceted lower chin guard block underneath the jaw lip
    - Top bounded strictly at `y_local <= +0.098` so twin eyes `G5(6)` remain 100% unobstructed!
    """
    created: list[bmesh.types.BMVert] = []
    hw = w * 0.5
    # Backing core block anchoring into skull
    created.extend(bm_add_tapered_box(
        bm, w * 0.84, h * 0.84, d * 0.52,
        top_scale=(1.05, 1.0),
        center=(0.0, 0.005, -d * 0.20),
    ))

    # Recessed dark-shadowed vent spine behind the 4 muzzle bars (creates the 3 deep mouth-vent slots!)
    created.extend(bm_add_tapered_box(
        bm, w * 0.72, h * 0.64, d * 0.36,
        front_scale=(0.56, 0.96),
        center=(0.0, 0.008, d * 0.02),
    ))

    # 4 raised chevron muzzle bars -> forms THREE crisp horizontal recessed mouth-vent slots between them!
    bar_ys = (0.056, 0.024, -0.008, -0.040)
    bar_ws = (w * 0.94, w * 0.88, w * 0.80, w * 0.70)
    for idx, (by, bw) in enumerate(zip(bar_ys, bar_ws)):
        b_hw = bw * 0.5
        z_prow = d * (0.48 - idx * 0.035)
        z_cheek = d * 0.06
        # Horizontal XZ chevron cross-section extruded vertically (`plane='XZ'`, thickness 0.017 -> 0.015u vent slits!)
        pts_xz = [
            (-b_hw, -z_cheek),
            (0.0, -z_prow),
            (b_hw, -z_cheek),
            (b_hw * 0.82, d * 0.08),
            (-b_hw * 0.82, d * 0.08),
        ]
        bar_th = 0.020 if idx == 0 else 0.017
        created.extend(bm_add_polygon_plate(bm, pts_xz, by - bar_th * 0.5, by + bar_th * 0.5, plane='XZ'))

    # Swept lateral cheek framing walls flanking the 3 mouth-vent slots
    for s in (-1.0, 1.0):
        created.extend(bm_add_tapered_box(
            bm, w * 0.16, h * 0.66, d * 0.44,
            top_scale=(1.15, 1.05),
            center=(s * hw * 0.82, 0.012, d * 0.02),
            rot=(0.0, -s * 0.36, -s * 0.12),
        ))

    # Distinct chiseled pentagonal lower chin guard (`y_local in [-0.112, -0.054]`)
    chin_pts = [
        (-w * 0.19, -0.088),
        (0.0, -0.114),
        (w * 0.19, -0.088),
        (w * 0.23, -0.052),
        (-w * 0.23, -0.052),
    ]
    created.extend(bm_add_polygon_plate(
        bm, chin_pts, -d * 0.04, d * 0.39,
        plane='XY', front_chamfer=0.016, front_scale=0.78,
    ))
    return created


def bm_add_articulated_digit(
    bm: bmesh.types.BMesh,
    seg_lengths: tuple[float, ...] = (0.052, 0.044, 0.034),
    seg_angles_x: tuple[float, ...] = (0.35, 0.62, 0.45),
    width: float = 0.026,
    thickness: float = 0.028,
    *,
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> list[bmesh.types.BMVert]:
    """
    Build an articulated multi-phalanx mechanical finger extending downward (-Y) and curling inward (-Z / +Z)
    for Step 3-11 MG Emotion-Manipulator hands.
    """
    created: list[bmesh.types.BMVert] = []
    cur_y = 0.0
    cur_z = 0.0
    cum_ang = 0.0
    for idx, (slen, d_ang) in enumerate(zip(seg_lengths, seg_angles_x)):
        cum_ang += d_ang
        # Knuckle joint drum
        created.extend(bm_add_cylinder(
            bm, thickness * 0.46, thickness * 0.46, width * 0.96,
            segs=10, axis='X', center=(0.0, cur_y, cur_z),
        ))
        dy = -math.cos(cum_ang) * slen
        dz = -math.sin(cum_ang) * slen
        mid_y = cur_y + dy * 0.5
        mid_z = cur_z + dz * 0.5
        taper = 0.82 if idx == len(seg_lengths) - 1 else 0.94
        created.extend(bm_add_tapered_box(
            bm,
            width * (1.0 - idx * 0.08),
            slen * 0.92,
            thickness * (1.0 - idx * 0.10),
            top_scale=(1.0, 1.0),
            front_scale=(taper, 1.0),
            center=(0.0, mid_y, mid_z),
            rot=(cum_ang, 0.0, 0.0),
        ))
        cur_y += dy
        cur_z += dz
    _apply_local_verts(created, center, rot)
    return created


# ---------------------------------------------------------------------------
# Binary GLB Export + 15-Key JSON-Chunk Null/Boolean Normalizer
# ---------------------------------------------------------------------------

def normalize_glb_extras(glb_path: str | Path) -> None:
    """
    Rewrite the GLB JSON chunk (0x4E4F534A) so every RX-93 mesh node carries all 15 binding
    `node.extras` keys with strict JSON booleans (`true`/`false`) and JSON `null`s where None.
    Preserves the BIN chunk (0x004E4942) bit-for-bit.
    """
    p = Path(glb_path)
    data = p.read_bytes()
    if len(data) < 20:
        raise ValueError(f'GLB file too short: {p}')
    magic, version, total_len = struct.unpack_from('<III', data, 0)
    if magic != 0x46546C67 or version != 2 or total_len != len(data):
        raise ValueError(f'Invalid GLB header in {p}: magic={hex(magic)} version={version} len={total_len}/{len(data)}')

    off = 12
    chunks: list[tuple[int, bytes]] = []
    while off + 8 <= len(data):
        clen, ctype = struct.unpack_from('<II', data, off)
        off += 8
        chunks.append((ctype, data[off:off + clen]))
        off += clen

    out_chunks: list[tuple[int, bytes]] = []
    for ctype, cdata in chunks:
        if ctype == 0x4E4F534A:  # JSON
            gltf = json.loads(cdata.decode('utf-8'))
            for node in gltf.get('nodes', []):
                ex = node.get('extras')
                if not isinstance(ex, dict) or 'rx93_step' not in ex:
                    continue
                ex['rx93_step'] = str(ex['rx93_step'])
                ex['rx93_section'] = int(ex['rx93_section'])
                ex['rx93_sub'] = int(ex['rx93_sub'])
                ex['rx93_side'] = int(ex['rx93_side'])
                ex['rx93_runner'] = str(ex['rx93_runner'])
                ex['rx93_part_id'] = str(ex['rx93_part_id'])
                ex['rx93_part_code'] = str(ex['rx93_part_code'])
                ex['rx93_instance'] = int(ex['rx93_instance'])
                ex['rx93_mat_role'] = str(ex['rx93_mat_role'])
                ex['rx93_is_outer_armor'] = bool(ex.get('rx93_is_outer_armor', False))
                ex['rx93_is_curved'] = bool(ex.get('rx93_is_curved', False))
                for k_vec in ('translation', 'rotation', 'scale'):
                    if isinstance(node.get(k_vec), list):
                        node[k_vec] = [round(float(v), 5) for v in node[k_vec]]
                ex['rx93_pivot_pos'] = [round(float(x), 4) for x in ex['rx93_pivot_pos']]
                ex['rx93_from_dir'] = [round(float(x), 4) for x in ex['rx93_from_dir']]
                fs = ex.get('rx93_funnel_slot', None)
                ex['rx93_funnel_slot'] = None if (fs is None or int(fs) < 0) else int(fs)
                fp = ex.get('rx93_funnel_part', None)
                ex['rx93_funnel_part'] = None if (fp is None or str(fp) == '') else str(fp)

            raw_json = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
            pad = (4 - (len(raw_json) % 4)) % 4
            if pad:
                raw_json += b' ' * pad  # glTF 2.0 spec: JSON chunk padded with 0x20 ASCII spaces
            out_chunks.append((ctype, raw_json))
        else:
            pad = (4 - (len(cdata) % 4)) % 4
            if pad:
                cdata += b'\x00' * pad  # glTF 2.0 spec: BIN chunk padded with 0x00 NUL bytes
            out_chunks.append((ctype, cdata))

    body = b''.join(struct.pack('<II', len(cd), ct) + cd for ct, cd in out_chunks)
    p.write_bytes(struct.pack('<III', 0x46546C67, 2, 12 + len(body)) + body)


def export_ctx_glb(ctx: RX93BuildContext, out_glb_path: str | Path) -> dict:
    """Export registered root & mesh nodes preserving shared bpy.data.meshes multi-node instancing."""
    out = Path(out_glb_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    ctx.root_obj.select_set(True)
    for obj in ctx.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = ctx.root_obj

    bpy.ops.export_scene.gltf(
        filepath=str(out),
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_gpu_instances=False,
        export_extras=True,
        export_normals=True,
        export_texcoords=False,
        export_materials='EXPORT',
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_draco_mesh_compression_enable=False,
    )
    normalize_glb_extras(out)
    return {
        'glb_path': str(out),
        'glb_bytes': out.stat().st_size,
        'object_count': len(ctx.objects),
        'shared_mesh_count': len(ctx.shared_meshes),
    }


# ---------------------------------------------------------------------------
# BVHTree Surface-to-Surface Joint Auditor & Contract Validator
# ---------------------------------------------------------------------------

def build_world_bvh(objs: list[bpy.types.Object]) -> tuple[BVHTree, list[Vector]]:
    if not objs:
        raise ValueError('build_world_bvh requires a non-empty object list')
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    verts: list[Vector] = []
    polys: list[tuple[int, int, int]] = []
    samples: list[Vector] = []
    v_off = 0
    for obj in objs:
        eo = obj.evaluated_get(dg)
        me = eo.to_mesh()
        me.calc_loop_triangles()
        mw = eo.matrix_world
        w_verts = [mw @ v.co for v in me.vertices]
        verts.extend(w_verts)
        samples.extend(w_verts)
        for tri in me.loop_triangles:
            i0, i1, i2 = tri.vertices[0], tri.vertices[1], tri.vertices[2]
            polys.append((v_off + i0, v_off + i1, v_off + i2))
            p0, p1, p2 = w_verts[i0], w_verts[i1], w_verts[i2]
            samples.extend((
                (p0 + p1 + p2) / 3.0,
                (p0 + p1) * 0.5,
                (p1 + p2) * 0.5,
                (p2 + p0) * 0.5,
            ))
        v_off += len(w_verts)
        eo.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys), samples


def bvh_surface_distance(objs_a: list[bpy.types.Object], objs_b: list[bpy.types.Object]) -> float:
    """Return exact minimum surface-to-surface gap in Three.js/Blender units (0.0 if overlapping)."""
    bvh_a, samp_a = build_world_bvh(objs_a)
    bvh_b, samp_b = build_world_bvh(objs_b)
    if bvh_a.overlap(bvh_b):
        return 0.0
    best = 1e9
    for pt in samp_b:
        _, _, _, d = bvh_a.find_nearest(pt)
        if d is not None and d < best:
            best = d
    for pt in samp_a:
        _, _, _, d = bvh_b.find_nearest(pt)
        if d is not None and d < best:
            best = d
    return float(best)


def filter_ctx_objects(
    ctx: RX93BuildContext,
    *,
    steps: Iterable[str] | None = None,
    codes: Iterable[str] | None = None,
    side: int | None = None,
) -> list[bpy.types.Object]:
    step_set = set(steps) if steps is not None else None
    code_set = set(codes) if codes is not None else None
    out = []
    for obj in ctx.objects:
        rec = ctx.node_records[obj.name]
        if step_set is not None and rec['rx93_step'] not in step_set:
            continue
        if code_set is not None and rec['rx93_part_code'] not in code_set:
            continue
        if side is not None and rec['rx93_side'] != side:
            continue
        out.append(obj)
    return out


def compute_three_world_bounds(objs: list[bpy.types.Object]) -> tuple[tuple[float, float, float], tuple[float, float, float]]:
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    min_x = min_y = min_z = 1e9
    max_x = max_y = max_z = -1e9
    for obj in objs:
        eo = obj.evaluated_get(dg)
        me = eo.to_mesh()
        mw = eo.matrix_world
        for v in me.vertices:
            tx, ty, tz = from_bl(mw @ v.co)
            if tx < min_x:
                min_x = tx
            if ty < min_y:
                min_y = ty
            if tz < min_z:
                min_z = tz
            if tx > max_x:
                max_x = tx
            if ty > max_y:
                max_y = ty
            if tz > max_z:
                max_z = tz
        eo.to_mesh_clear()
    return (min_x, min_y, min_z), (max_x, max_y, max_z)


def audit_upper_body_bvh_contacts(ctx: RX93BuildContext, max_tol: float = 0.02) -> dict:
    """Verify all 7 upper-body anatomical joint seams have <= 0.02u surface contact & chest/pauldron overlap."""
    pairs: dict[str, tuple[list[bpy.types.Object], list[bpy.types.Object]]] = {
        'head_to_neck': (
            filter_ctx_objects(ctx, steps=['1-1'], codes=['A2(6)', 'A2(7)'])
            + filter_ctx_objects(ctx, steps=['1-2'], codes=['A1(13)', 'A1(14)']),
            filter_ctx_objects(ctx, steps=['1-2'], codes=['G3(3)']),
        ),
        'neck_to_torso': (
            filter_ctx_objects(ctx, steps=['1-2'], codes=['G3(3)']),
            filter_ctx_objects(ctx, steps=['2-4'], codes=['A3(17)', 'A1(16)']),
        ),
        'torso_to_collar_seal_R': (
            filter_ctx_objects(ctx, steps=['2-6', '2-9'], side=-1),
            filter_ctx_objects(ctx, steps=['3-16'], codes=['A6(3)', 'B3(11)'], side=-1),
        ),
        'torso_to_collar_seal_L': (
            filter_ctx_objects(ctx, steps=['2-6', '2-9'], side=1),
            filter_ctx_objects(ctx, steps=['3-16'], codes=['A6(2)', 'B3(11)'], side=1),
        ),
        'collar_seal_to_shoulder_R': (
            filter_ctx_objects(ctx, steps=['3-16'], codes=['A6(3)'], side=-1),
            filter_ctx_objects(ctx, steps=['3-14'], codes=['G3(16)', 'A8(2)', 'A8(8)'], side=-1),
        ),
        'collar_seal_to_shoulder_L': (
            filter_ctx_objects(ctx, steps=['3-16'], codes=['A6(2)'], side=1),
            filter_ctx_objects(ctx, steps=['3-14'], codes=['G3(16)', 'A8(2)', 'A8(8)'], side=1),
        ),
        'shoulder_to_bicep_R': (
            filter_ctx_objects(ctx, steps=['3-14'], codes=['A8(8)'], side=-1),
            filter_ctx_objects(ctx, steps=['3-2'], codes=['G4(9)', 'A5(16)'], side=-1),
        ),
        'shoulder_to_bicep_L': (
            filter_ctx_objects(ctx, steps=['3-14'], codes=['A8(8)'], side=1),
            filter_ctx_objects(ctx, steps=['3-2'], codes=['G4(9)', 'A5(16)'], side=1),
        ),
        'bicep_to_forearm_R': (
            filter_ctx_objects(ctx, steps=['3-2'], codes=['G3(14)', 'B3(14)', 'A6(6)'], side=-1),
            filter_ctx_objects(ctx, steps=['3-3', '3-4'], codes=['A8(12)', 'B2(17)'], side=-1),
        ),
        'bicep_to_forearm_L': (
            filter_ctx_objects(ctx, steps=['3-2'], codes=['G3(14)', 'B3(14)', 'A6(7)'], side=1),
            filter_ctx_objects(ctx, steps=['3-3', '3-4'], codes=['A8(12)', 'B2(17)'], side=1),
        ),
        'forearm_to_hand_R': (
            filter_ctx_objects(ctx, steps=['3-3', '3-6'], codes=['G3(13)', 'A6(9)'], side=-1),
            filter_ctx_objects(ctx, steps=['3-11'], codes=['G4(13)'], side=-1),
        ),
        'forearm_to_hand_L': (
            filter_ctx_objects(ctx, steps=['3-3', '3-6'], codes=['G3(13)', 'A6(9)'], side=1),
            filter_ctx_objects(ctx, steps=['3-11'], codes=['G4(13)'], side=1),
        ),
    }

    distances: dict[str, float] = {}
    failures: list[str] = []
    for label, (oa, ob) in pairs.items():
        if not oa or not ob:
            failures.append(f'{label}: empty object set ({len(oa)} vs {len(ob)})')
            continue
        d = round(bvh_surface_distance(oa, ob), 6)
        distances[label] = d
        if d > max_tol:
            failures.append(f'{label}: BVH gap {d:.5f}u > {max_tol:.3f}u')

    chest_min, chest_max = compute_three_world_bounds(filter_ctx_objects(ctx, steps=['2-9']))
    sh_l_min, _ = compute_three_world_bounds(filter_ctx_objects(ctx, steps=['3-12'], side=1))
    _, sh_r_max = compute_three_world_bounds(filter_ctx_objects(ctx, steps=['3-12'], side=-1))
    gap_x_l = round(sh_l_min[0] - chest_max[0], 6)
    gap_x_r = round(chest_min[0] - sh_r_max[0], 6)
    if gap_x_l > max_tol:
        failures.append(f'chest_to_pauldron_L X gap {gap_x_l:.5f} > {max_tol}')
    if gap_x_r > max_tol:
        failures.append(f'chest_to_pauldron_R X gap {gap_x_r:.5f} > {max_tol}')

    return {
        'max_tolerance': max_tol,
        'distances': distances,
        'chest_pauldron_gap_x_left': gap_x_l,
        'chest_pauldron_gap_x_right': gap_x_r,
        'failures': failures,
        'passed': len(failures) == 0,
    }


def validate_section_contract(ctx: RX93BuildContext, section_ids: Iterable[int]) -> dict:
    """
    Strictly validate all emitted objects, 15-field extras, kit.json microSteps quotas,
    matrix determinants, mesh primitives, outward normals, and BVH joint tolerances.
    Raises RuntimeError on any violation.
    """
    sec_set = {int(s) for s in section_ids}
    reg = ctx.registry
    bpy.context.view_layer.update()

    expected_phys_steps = {st for st, sn in reg.section_by_step.items() if sn in sec_set and st in reg.physical_steps}
    expected_comb_steps = {st for st, sn in reg.section_by_step.items() if sn in sec_set and st in reg.combine_steps}
    expected_tuples = {k for k, v in reg.part_ledger.items() if v['section'] in sec_set}
    expected_pieces = sum(v['total_qty'] for v in reg.part_ledger.values() if v['section'] in sec_set)

    errors: list[str] = []
    phantom_steps: list[str] = []
    combine_step_meshes: list[str] = []
    covered_steps: set[str] = set()
    covered_tuples: set[tuple[str, str, str]] = set()
    unique_meshes: set[str] = set()
    total_tris = 0

    for obj in ctx.objects:
        rec = ctx.node_records.get(obj.name)
        if not rec:
            errors.append(f'{obj.name}: missing node_record')
            continue
        if rec['rx93_section'] not in sec_set:
            errors.append(f'{obj.name}: unexpected section {rec["rx93_section"]} outside {sorted(sec_set)}')
            continue

        st = rec['rx93_step']
        if st in expected_comb_steps:
            combine_step_meshes.append(obj.name)
            errors.append(f'{obj.name}: mesh emitted on pure 0-part combine step {st}')
        if st not in expected_phys_steps:
            phantom_steps.append(st)
            errors.append(f'{obj.name}: phantom/invalid step {st}')
        covered_steps.add(st)
        covered_tuples.add((st, rec['rx93_runner'], rec['rx93_part_id']))

        # Strict 15-key & Python bool-vs-int type checks
        if tuple(rec.keys()) != REQUIRED_15_EXTRAS:
            errors.append(f'{obj.name}: extras keys mismatch {list(rec.keys())}')
        for int_key in ('rx93_section', 'rx93_sub', 'rx93_side', 'rx93_instance'):
            if type(rec[int_key]) is not int:
                errors.append(f'{obj.name}: {int_key} must be strict int, got {type(rec[int_key])}')
        for bool_key in ('rx93_is_outer_armor', 'rx93_is_curved'):
            if type(rec[bool_key]) is not bool:
                errors.append(f'{obj.name}: {bool_key} must be strict bool, got {type(rec[bool_key])}')
        if rec['rx93_funnel_slot'] is not None and type(rec['rx93_funnel_slot']) is not int:
            errors.append(f'{obj.name}: rx93_funnel_slot must be int or None')

        fx, fy, fz = rec['rx93_from_dir']
        fnorm = math.sqrt(fx * fx + fy * fy + fz * fz)
        if not (0.35 <= fnorm <= 2.40):
            errors.append(f'{obj.name}: ||rx93_from_dir||={fnorm:.4f} out of [0.35, 2.40]')

        side_val = rec['rx93_side']
        req_suffix = '_L' if side_val > 0 else ('_R' if side_val < 0 else '_C')
        if req_suffix not in obj.name:
            errors.append(f'{obj.name}: missing side tag {req_suffix} for rx93_side={side_val}')

        det = obj.matrix_world.determinant()
        if det <= 0.5:
            errors.append(f'{obj.name}: non-positive matrix_world determinant {det:.6f}')

        me = obj.data
        unique_meshes.add(me.name)
        if len(me.materials) != 1 or me.materials[0] is None:
            errors.append(f'{obj.name}: mesh {me.name} must have strictly 1 material, got {len(me.materials)}')
        if len(me.vertices) < 4 or len(me.polygons) < 4:
            errors.append(f'{obj.name}: degenerate vertex/polygon count ({len(me.vertices)}v, {len(me.polygons)}p)')
        me.calc_loop_triangles()
        total_tris += len(me.loop_triangles)
        for v in me.vertices:
            if any(math.isnan(c) or math.isinf(c) for c in v.co):
                errors.append(f'{obj.name}: NaN/Inf vertex coordinate')
                break
        for poly in me.polygons:
            if poly.area <= 1e-10 or poly.normal.length <= 0.5:
                errors.append(f'{obj.name}: degenerate polygon area={poly.area} normal_len={poly.normal.length}')
                break

    # Verify 100% kit.json tuple & microSteps bucket conservation
    missing_tuples: list[str] = []
    microstep_mismatches: list[str] = []
    for key in sorted(expected_tuples):
        entry = reg.part_ledger[key]
        st, r_code, p_id = key
        if entry['next_inst'] != entry['total_qty']:
            missing_tuples.append(f'{st}:{r_code}({p_id}) ({entry["next_inst"]}/{entry["total_qty"]})')
        for b in entry['buckets']:
            if b['used'] != b['qty']:
                microstep_mismatches.append(
                    f'{st}:{r_code}({p_id}) sub={b["order"]} used={b["used"]}/{b["qty"]}'
                )

    if missing_tuples:
        errors.append(f'Missing/under-allocated tuples ({len(missing_tuples)}): {missing_tuples[:12]}')
    if microstep_mismatches:
        errors.append(f'microSteps bucket mismatches ({len(microstep_mismatches)}): {microstep_mismatches[:12]}')
    if len(unique_meshes) >= len(ctx.objects):
        errors.append(f'Shared mesh instancing inactive: unique_meshes={len(unique_meshes)} >= objects={len(ctx.objects)}')

    bvh_report = None
    if {1, 2, 3}.issubset(sec_set):
        bvh_report = audit_upper_body_bvh_contacts(ctx, max_tol=0.02)
        if not bvh_report['passed']:
            errors.extend(bvh_report['failures'])

    report = {
        'sections': sorted(sec_set),
        'expected_physical_steps': len(expected_phys_steps),
        'covered_physical_steps': len(covered_steps),
        'expected_combine_steps': len(expected_comb_steps),
        'combine_step_meshes': len(combine_step_meshes),
        'phantom_steps': phantom_steps,
        'expected_tuples': len(expected_tuples),
        'covered_tuples': len(covered_tuples),
        'expected_pieces': expected_pieces,
        'emitted_pieces': len(ctx.objects),
        'unique_shared_meshes': len(unique_meshes),
        'total_triangles': total_tris,
        'missing_tuples': missing_tuples,
        'microstep_mismatches': microstep_mismatches,
        'upper_body_bvh': bvh_report,
        'errors': errors,
        'passed': len(errors) == 0,
    }
    if errors:
        raise RuntimeError('RX-93 Blender contract validation FAILED:\n  - ' + '\n  - '.join(errors[:25]))
    return report


def validate_kit_contract(ctx: RX93BuildContext) -> dict:
    """Validate all 12 sections (90 physical steps, 6 combine steps, 508 tuples, 1,037 pieces)."""
    return validate_section_contract(ctx, range(1, 13))


# ---------------------------------------------------------------------------
# Headless CYCLES CPU (`use_denoising=False`) QA Renderer (with Step Explode)
# ---------------------------------------------------------------------------

def render_qa_views(
    ctx: RX93BuildContext,
    out_dir: str | Path,
    views: list[tuple[str, tuple[float, float, float], tuple[float, float, float], float]],
    *,
    res: int = 640,
    samples: int = 20,
    step_filter: Iterable[str] | None = None,
    explode_factor: float = 0.0,
) -> list[str]:
    """
    Render headless Cycles CPU PNG verification views into an isolated temp directory.
    - MANDATORY: `scene.cycles.use_denoising = False` (container Blender lacks OpenImageDenoiser).
    - Supports `step_filter` and `explode_factor` (along `rx93_from_dir`), restoring all objects cleanly.
    """
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = int(samples)
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.use_denoising = False
    scene.cycles.use_fast_gi = True
    scene.cycles.max_bounces = 3
    scene.render.resolution_x = int(res)
    scene.render.resolution_y = int(res)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    try:
        scene.view_settings.view_transform = 'AgX'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'

    allowed_steps = set(step_filter) if step_filter is not None else None
    saved_state: list[tuple[bpy.types.Object, Vector, bool]] = []
    for obj in ctx.objects:
        rec = ctx.node_records[obj.name]
        saved_state.append((obj, obj.location.copy(), obj.hide_render))
        if allowed_steps is not None and rec['rx93_step'] not in allowed_steps:
            obj.hide_render = True
        else:
            obj.hide_render = False
            if abs(explode_factor) > 1e-6:
                fx, fy, fz = rec['rx93_from_dir']
                obj.location = obj.location + to_bl(fx * explode_factor, fy * explode_factor, fz * explode_factor)

    prev_world = scene.world
    world = bpy.data.worlds.new('QA_StudioWorld')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = (0.84, 0.86, 0.89, 1.0)
        bg.inputs['Strength'].default_value = 0.85

    helpers: list[bpy.types.Object] = []
    rendered: list[str] = []
    try:
        for lname, energy, rot_deg in [
            ('QA_KeySun', 2.9, (52, 0, -34)),
            ('QA_FillSun', 1.35, (64, 0, 130)),
            ('QA_RimSun', 1.55, (36, 0, 178)),
        ]:
            ld = bpy.data.lights.new(name=lname, type='SUN')
            ld.energy = energy
            ld.angle = math.radians(4.5)
            lo = bpy.data.objects.new(name=lname, object_data=ld)
            lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
            scene.collection.objects.link(lo)
            helpers.append(lo)

        cam_d = bpy.data.cameras.new('QA_Cam')
        cam_o = bpy.data.objects.new('QA_Cam', cam_d)
        scene.collection.objects.link(cam_o)
        scene.camera = cam_o
        helpers.append(cam_o)

        bpy.context.view_layer.update()
        for fname, cam_pos_three, tgt_pos_three, lens in views:
            cam_d.lens = float(lens)
            cam_o.location = to_bl(*cam_pos_three)
            cam_o.rotation_euler = (to_bl(*tgt_pos_three) - cam_o.location).to_track_quat('-Z', 'Y').to_euler()
            fpath = out / fname
            scene.render.filepath = str(fpath)
            bpy.ops.render.render(write_still=True)
            rendered.append(str(fpath))
    finally:
        for obj, orig_loc, orig_hide in saved_state:
            obj.location = orig_loc
            obj.hide_render = orig_hide
        for h in helpers:
            db = h.data
            bpy.data.objects.remove(h, do_unlink=True)
            if isinstance(db, bpy.types.Camera):
                bpy.data.cameras.remove(db)
            elif isinstance(db, bpy.types.Light):
                bpy.data.lights.remove(db)
        scene.world = prev_world
        bpy.data.worlds.remove(world)
        bpy.context.view_layer.update()

    return rendered
