#!/usr/bin/env python3
"""
Anti-Cheat Part-Accuracy, Anti-Overlap & Head-Proportion Auditor for RX-93 model.glb.

Verifies `public/kits/rx93-nu-verka/model.glb` directly from its binary glTF 2.0
JSON + BIN chunks against `src/kit_complete.json`:
  1. 1-to-1 Step & Part-Code Parity: Every physical step (90/90), especially Head
     (1-1 [6], 1-2 [4], 1-3 [3]) and Shoulders (3-12 [26], 3-13 [12], 3-14 [18]),
     must contain the exact number of discrete meshes matching every [runner, partId, qty].
  2. Anti-Overlap Check: No two meshes within the same step may share nearly
     coincident centroids (< 1.5 mm at 1/100 MG scale) with overlapping/matching
     bounding dimensions.
  3. Head Proportion Check: Bounding box of Head cluster (steps 1-1..1-3 excluding
     V-fin antenna G1(26)) must satisfy 0.95 <= height / width <= 1.20 — verified
     both for cranium-only (excluding neck stem G3(3)) and full head+neck assembly.

Exit code 0 = 100% PASS; non-zero = audit violation(s) detected.
"""

from __future__ import annotations

import argparse
import json
import math
import struct
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_GLB_PATH = REPO_ROOT / 'public' / 'kits' / 'rx93-nu-verka' / 'model.glb'
DEFAULT_KIT_PATH = REPO_ROOT / 'src' / 'kit_complete.json'

# 1/100 MG RX-93 Nu Gundam is ~220 mm head height over ~8.75 Three.js units -> 25.0 mm/unit
MM_PER_UNIT = 25.0
MIN_CENTROID_SEP_MM = 1.5
HEAD_STEPS = ('1-1', '1-2', '1-3')
SHOULDER_STEPS = ('3-12', '3-13', '3-14')
VFIN_PARTS = {('1-3', 'G1(26)')}
NECK_PARTS = {('1-2', 'G3(3)')}


# ---------------------------------------------------------------------------
# Minimal 4x4 Matrix Math (no external dependencies)
# ---------------------------------------------------------------------------

def mat4_identity() -> list[float]:
    return [
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        0.0, 0.0, 0.0, 1.0,
    ]


def mat4_mul(a: list[float], b: list[float]) -> list[float]:
    """Column-major 4x4 matrix multiplication (glTF convention)."""
    out = [0.0] * 16
    for col in range(4):
        for row in range(4):
            out[col * 4 + row] = (
                a[0 * 4 + row] * b[col * 4 + 0]
                + a[1 * 4 + row] * b[col * 4 + 1]
                + a[2 * 4 + row] * b[col * 4 + 2]
                + a[3 * 4 + row] * b[col * 4 + 3]
            )
    return out


def mat4_from_trs(
    t: list[float] | None,
    r: list[float] | None,
    s: list[float] | None,
) -> list[float]:
    tx, ty, tz = (float(t[0]), float(t[1]), float(t[2])) if t else (0.0, 0.0, 0.0)
    qx, qy, qz, qw = (float(r[0]), float(r[1]), float(r[2]), float(r[3])) if r else (0.0, 0.0, 0.0, 1.0)
    sx, sy, sz = (float(s[0]), float(s[1]), float(s[2])) if s else (1.0, 1.0, 1.0)

    x2, y2, z2 = qx + qx, qy + qy, qz + qz
    xx, xy, xz = qx * x2, qx * y2, qx * z2
    yy, yz, zz = qy * y2, qy * z2, qz * z2
    wx, wy, wz = qw * x2, qw * y2, qw * z2

    return [
        (1.0 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0.0,
        (xy - wz) * sy, (1.0 - (xx + zz)) * sy, (yz + wx) * sy, 0.0,
        (xz + wy) * sz, (yz - wx) * sz, (1.0 - (xx + yy)) * sz, 0.0,
        tx, ty, tz, 1.0,
    ]


def mat4_node_local(node: dict[str, Any]) -> list[float]:
    if 'matrix' in node and len(node['matrix']) == 16:
        return [float(x) for x in node['matrix']]
    return mat4_from_trs(node.get('translation'), node.get('rotation'), node.get('scale'))


def mat4_transform_point(m: list[float], x: float, y: float, z: float) -> tuple[float, float, float]:
    return (
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    )


# ---------------------------------------------------------------------------
# Binary GLB Reader
# ---------------------------------------------------------------------------

def parse_glb(glb_path: Path) -> tuple[dict[str, Any], bytes]:
    raw = glb_path.read_bytes()
    if len(raw) < 28:
        raise ValueError(f'GLB file too small ({len(raw)} bytes): {glb_path}')
    magic, version, total_len = struct.unpack_from('<III', raw, 0)
    if magic != 0x46546C67 or version != 2:
        raise ValueError(f'Invalid glTF 2.0 header in {glb_path}')
    if total_len != len(raw):
        raise ValueError(f'GLB header length {total_len} != file size {len(raw)}')

    offset = 12
    gltf_json: dict[str, Any] | None = None
    bin_blob = b''
    while offset + 8 <= len(raw):
        chunk_len, chunk_type = struct.unpack_from('<II', raw, offset)
        offset += 8
        chunk_data = raw[offset : offset + chunk_len]
        offset += chunk_len
        if chunk_type == 0x4E4F534A:
            gltf_json = json.loads(chunk_data.decode('utf-8'))
        elif chunk_type == 0x004E4942:
            bin_blob = chunk_data
    if gltf_json is None:
        raise ValueError(f'Missing JSON chunk in {glb_path}')
    return gltf_json, bin_blob


def read_vec3_positions(gltf: dict[str, Any], bin_blob: bytes, accessor_idx: int) -> list[tuple[float, float, float]]:
    acc = gltf['accessors'][accessor_idx]
    if acc.get('type') != 'VEC3' or acc.get('componentType') != 5126:
        raise ValueError(f'Unsupported POSITION accessor format: {acc}')
    bv = gltf['bufferViews'][acc['bufferView']]
    base_off = int(bv.get('byteOffset', 0)) + int(acc.get('byteOffset', 0))
    stride = int(bv.get('byteStride', 12))
    count = int(acc['count'])
    pts: list[tuple[float, float, float]] = []
    for i in range(count):
        off = base_off + i * stride
        pts.append(struct.unpack_from('<fff', bin_blob, off))
    return pts


def extract_world_meshes(gltf: dict[str, Any], bin_blob: bytes) -> list[dict[str, Any]]:
    nodes = gltf.get('nodes') or []
    meshes = gltf.get('meshes') or []

    # Build parent map to compute full world transforms
    parent_of: dict[int, int] = {}
    for idx, node in enumerate(nodes):
        for child_idx in node.get('children') or []:
            parent_of[int(child_idx)] = idx

    world_cache: dict[int, list[float]] = {}

    def get_world_mat(idx: int) -> list[float]:
        if idx in world_cache:
            return world_cache[idx]
        local = mat4_node_local(nodes[idx])
        if idx in parent_of:
            world = mat4_mul(get_world_mat(parent_of[idx]), local)
        else:
            world = local
        world_cache[idx] = world
        return world

    # Cache raw mesh local vertices so shared meshes aren't unpacked repeatedly
    mesh_verts_cache: dict[int, list[tuple[float, float, float]]] = {}

    def get_mesh_verts(mesh_idx: int) -> list[tuple[float, float, float]]:
        if mesh_idx in mesh_verts_cache:
            return mesh_verts_cache[mesh_idx]
        verts: list[tuple[float, float, float]] = []
        for prim in meshes[mesh_idx].get('primitives') or []:
            pos_acc = (prim.get('attributes') or {}).get('POSITION')
            if pos_acc is not None:
                verts.extend(read_vec3_positions(gltf, bin_blob, int(pos_acc)))
        mesh_verts_cache[mesh_idx] = verts
        return verts

    extracted: list[dict[str, Any]] = []
    for idx, node in enumerate(nodes):
        if 'mesh' not in node:
            continue
        mesh_idx = int(node['mesh'])
        extras = node.get('extras') or {}
        wmat = get_world_mat(idx)
        local_verts = get_mesh_verts(mesh_idx)
        if not local_verts:
            continue

        min_x = min_y = min_z = float('inf')
        max_x = max_y = max_z = float('-inf')
        sum_x = sum_y = sum_z = 0.0
        for vx, vy, vz in local_verts:
            wx, wy, wz = mat4_transform_point(wmat, vx, vy, vz)
            if wx < min_x: min_x = wx
            if wy < min_y: min_y = wy
            if wz < min_z: min_z = wz
            if wx > max_x: max_x = wx
            if wy > max_y: max_y = wy
            if wz > max_z: max_z = wz
            sum_x += wx
            sum_y += wy
            sum_z += wz

        n = float(len(local_verts))
        v_centroid = (sum_x / n, sum_y / n, sum_z / n)
        b_center = ((min_x + max_x) * 0.5, (min_y + max_y) * 0.5, (min_z + max_z) * 0.5)
        dims = (max_x - min_x, max_y - min_y, max_z - min_z)

        extracted.append({
            'node_idx': idx,
            'name': str(node.get('name') or f'node_{idx}'),
            'step': str(extras.get('rx93_step') or ''),
            'section': int(extras.get('rx93_section') or 0),
            'sub': int(extras.get('rx93_sub') or 0),
            'side': int(extras.get('rx93_side') or 0),
            'runner': str(extras.get('rx93_runner') or ''),
            'part_id': str(extras.get('rx93_part_id') or ''),
            'part_code': str(extras.get('rx93_part_code') or ''),
            'instance': int(extras.get('rx93_instance') or 0),
            'mat_role': str(extras.get('rx93_mat_role') or ''),
            'is_outer_armor': bool(extras.get('rx93_is_outer_armor')),
            'vertex_count': len(local_verts),
            'centroid': v_centroid,
            'bbox_center': b_center,
            'bbox_min': (min_x, min_y, min_z),
            'bbox_max': (max_x, max_y, max_z),
            'dims': dims,
        })
    return extracted


# ---------------------------------------------------------------------------
# Audit Checks
# ---------------------------------------------------------------------------

def aabb_iou(a_min: tuple[float, float, float], a_max: tuple[float, float, float],
             b_min: tuple[float, float, float], b_max: tuple[float, float, float]) -> float:
    ix = max(0.0, min(a_max[0], b_max[0]) - max(a_min[0], b_min[0]))
    iy = max(0.0, min(a_max[1], b_max[1]) - max(a_min[1], b_min[1]))
    iz = max(0.0, min(a_max[2], b_max[2]) - max(a_min[2], b_min[2]))
    inter = ix * iy * iz
    if inter <= 0.0:
        return 0.0
    va = max(1e-12, (a_max[0] - a_min[0]) * (a_max[1] - a_min[1]) * (a_max[2] - a_min[2]))
    vb = max(1e-12, (b_max[0] - b_min[0]) * (b_max[1] - b_min[1]) * (b_max[2] - b_min[2]))
    return inter / max(1e-12, va + vb - inter)


def dims_similar(da: tuple[float, float, float], db: tuple[float, float, float], rel_tol: float = 0.25) -> bool:
    for a, b in zip(da, db):
        m = max(abs(a), abs(b), 1e-6)
        if abs(a - b) / m > rel_tol:
            return False
    return True


def run_audit(glb_path: Path, kit_path: Path, mm_per_unit: float = MM_PER_UNIT, verbose: bool = True) -> dict[str, Any]:
    kit_data = json.loads(kit_path.read_text(encoding='utf-8'))
    gltf, bin_blob = parse_glb(glb_path)
    nodes = extract_world_meshes(gltf, bin_blob)

    # Build expected step -> Counter(part_code -> qty) from kit_complete.json
    expected_steps: dict[str, Counter[str]] = {}
    combine_steps: set[str] = set()
    total_expected_pieces = 0
    total_expected_tuples = 0

    for sec in kit_data.get('sections') or []:
        for st in sec.get('steps') or []:
            sid = str(st['step'])
            parts = st.get('parts') or []
            if not parts:
                combine_steps.add(sid)
                expected_steps[sid] = Counter()
                continue
            c: Counter[str] = Counter()
            for r_code, p_id, qty in parts:
                code = f'{r_code}({p_id})'
                c[code] += int(qty)
                total_expected_pieces += int(qty)
                total_expected_tuples += 1
            expected_steps[sid] = c

    # Group GLB meshes by step
    by_step: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for n in nodes:
        by_step[n['step']].append(n)

    failures: list[str] = []

    # 1. 1-to-1 Step & Part-Code Parity Audit
    parity_errors: list[str] = []
    for sid, exp_counter in expected_steps.items():
        actual_nodes = by_step.get(sid, [])
        if sid in combine_steps:
            if actual_nodes:
                parity_errors.append(f'Combine step {sid} has {len(actual_nodes)} phantom meshes (expected 0)')
            continue
        act_counter = Counter(n['part_code'] for n in actual_nodes)
        if act_counter != exp_counter:
            missing = dict(exp_counter - act_counter)
            extra = dict(act_counter - exp_counter)
            parity_errors.append(
                f'Step {sid} piece mismatch: got={sum(act_counter.values())} exp={sum(exp_counter.values())} '
                f'missing={missing} extra={extra}'
            )

    extra_steps = sorted(set(by_step.keys()) - set(expected_steps.keys()))
    if extra_steps:
        parity_errors.append(f'Unknown/phantom steps in GLB: {extra_steps}')

    if len(nodes) != total_expected_pieces:
        parity_errors.append(f'Total mesh count {len(nodes)} != expected {total_expected_pieces}')

    failures.extend(parity_errors)

    # 2. Anti-Overlap Check (same-step mesh pairs)
    overlap_violations: list[dict[str, Any]] = []
    near_pairs_info: list[dict[str, Any]] = []
    for sid, step_nodes in sorted(by_step.items()):
        m = len(step_nodes)
        for i in range(m):
            a = step_nodes[i]
            for j in range(i + 1, m):
                b = step_nodes[j]
                dist_u = math.dist(a['centroid'], b['centroid'])
                dist_mm = dist_u * mm_per_unit
                bdist_u = math.dist(a['bbox_center'], b['bbox_center'])
                bdist_mm = bdist_u * mm_per_unit
                eff_mm = min(dist_mm, bdist_mm)
                if eff_mm < MIN_CENTROID_SEP_MM:
                    sim_dims = dims_similar(a['dims'], b['dims'], rel_tol=0.25)
                    iou = aabb_iou(a['bbox_min'], a['bbox_max'], b['bbox_min'], b['bbox_max'])
                    rec = {
                        'step': sid,
                        'a': f"{a['part_code']}#{a['instance']}({a['name']})",
                        'b': f"{b['part_code']}#{b['instance']}({b['name']})",
                        'centroid_dist_mm': round(dist_mm, 3),
                        'bbox_center_dist_mm': round(bdist_mm, 3),
                        'dims_a_mm': [round(v * mm_per_unit, 2) for v in a['dims']],
                        'dims_b_mm': [round(v * mm_per_unit, 2) for v in b['dims']],
                        'similar_dims': sim_dims,
                        'aabb_iou': round(iou, 3),
                    }
                    near_pairs_info.append(rec)
                    # Fail if centroids < 1.5mm AND (matching/similar dims OR heavy volume overlap OR near-identical center < 0.5mm)
                    if sim_dims or iou > 0.55 or eff_mm < 0.5:
                        overlap_violations.append(rec)
                        failures.append(
                            f"[ANTI-OVERLAP] Step {sid}: {rec['a']} vs {rec['b']} "
                            f"dist={rec['centroid_dist_mm']}mm (bbox_dist={rec['bbox_center_dist_mm']}mm), "
                            f"similar_dims={sim_dims}, IoU={rec['aabb_iou']}"
                        )

    # 3. Head Proportion Check (steps 1-1..1-3 excluding V-fin G1(26))
    head_nodes_no_vfin = [
        n for sid in HEAD_STEPS for n in by_step.get(sid, [])
        if (n['step'], n['part_code']) not in VFIN_PARTS
    ]
    head_nodes_cranium = [
        n for n in head_nodes_no_vfin
        if (n['step'], n['part_code']) not in NECK_PARTS
    ]

    def calc_bbox_ratio(subset: list[dict[str, Any]]) -> dict[str, Any]:
        if not subset:
            return {'count': 0, 'width_u': 0.0, 'height_u': 0.0, 'depth_u': 0.0, 'ratio_hw': 0.0}
        mn_x = min(n['bbox_min'][0] for n in subset)
        mn_y = min(n['bbox_min'][1] for n in subset)
        mn_z = min(n['bbox_min'][2] for n in subset)
        mx_x = max(n['bbox_max'][0] for n in subset)
        mx_y = max(n['bbox_max'][1] for n in subset)
        mx_z = max(n['bbox_max'][2] for n in subset)
        w = mx_x - mn_x
        h = mx_y - mn_y
        d = mx_z - mn_z
        return {
            'count': len(subset),
            'min': [round(mn_x, 4), round(mn_y, 4), round(mn_z, 4)],
            'max': [round(mx_x, 4), round(mx_y, 4), round(mx_z, 4)],
            'width_u': round(w, 4),
            'height_u': round(h, 4),
            'depth_u': round(d, 4),
            'width_mm': round(w * mm_per_unit, 2),
            'height_mm': round(h * mm_per_unit, 2),
            'depth_mm': round(d * mm_per_unit, 2),
            'ratio_hw': round(h / max(1e-9, w), 4),
        }

    head_cranium_stats = calc_bbox_ratio(head_nodes_cranium)
    head_with_neck_stats = calc_bbox_ratio(head_nodes_no_vfin)

    if not (0.95 <= head_cranium_stats['ratio_hw'] <= 1.20):
        failures.append(
            f"[HEAD-PROPORTION] Head cranium (excl. V-fin & neck) H/W = {head_cranium_stats['ratio_hw']:.4f} "
            f"outside [0.95, 1.20] (W={head_cranium_stats['width_mm']}mm, H={head_cranium_stats['height_mm']}mm)"
        )
    if not (0.95 <= head_with_neck_stats['ratio_hw'] <= 1.20):
        failures.append(
            f"[HEAD-PROPORTION] Head full cluster (1-1..1-3 excl. V-fin) H/W = {head_with_neck_stats['ratio_hw']:.4f} "
            f"outside [0.95, 1.20] (W={head_with_neck_stats['width_mm']}mm, H={head_with_neck_stats['height_mm']}mm)"
        )

    # Focused summaries for Head & Shoulders
    focus_counts = {
        sid: {
            'actual': len(by_step.get(sid, [])),
            'expected': sum(expected_steps.get(sid, Counter()).values()),
            'unique_codes': len({n['part_code'] for n in by_step.get(sid, [])}),
        }
        for sid in (*HEAD_STEPS, *SHOULDER_STEPS)
    }

    report = {
        'passed': len(failures) == 0,
        'glb_path': str(glb_path),
        'glb_bytes': glb_path.stat().st_size,
        'kit_path': str(kit_path),
        'mm_per_unit': mm_per_unit,
        'total_meshes': len(nodes),
        'expected_pieces': total_expected_pieces,
        'physical_steps': len(expected_steps) - len(combine_steps),
        'combine_steps': len(combine_steps),
        'focus_steps': focus_counts,
        'head_cranium_excl_vfin_neck': head_cranium_stats,
        'head_cluster_excl_vfin': head_with_neck_stats,
        'overlap_violations_count': len(overlap_violations),
        'overlap_violations': overlap_violations,
        'close_pairs_under_1_5mm_total': len(near_pairs_info),
        'failures': failures,
    }

    if verbose:
        print('=== RX-93 ANTI-CHEAT GLB AUDIT REPORT ===')
        print(f"GLB: {glb_path} ({report['glb_bytes']:,} bytes / {report['glb_bytes'] / (1024*1024):.2f} MB)")
        print(f"Meshes: {report['total_meshes']}/{report['expected_pieces']} | "
              f"Physical steps: {report['physical_steps']} | Combine steps: {report['combine_steps']}")
        print('\n[Focus Steps Parity]')
        for sid in (*HEAD_STEPS, *SHOULDER_STEPS):
            fc = focus_counts[sid]
            ok = 'OK' if fc['actual'] == fc['expected'] else 'FAIL'
            print(f"  {sid:5s}: {fc['actual']:2d}/{fc['expected']:2d} meshes ({fc['unique_codes']:2d} unique codes) [{ok}]")

        print('\n[Head Proportion Check (Target H/W in 0.95 - 1.20)]')
        print(f"  Cranium (excl. V-fin & neck): W={head_cranium_stats['width_mm']}mm  H={head_cranium_stats['height_mm']}mm  "
              f"D={head_cranium_stats['depth_mm']}mm  => H/W = {head_cranium_stats['ratio_hw']:.4f}")
        print(f"  Full 1-1..1-3 (excl. V-fin) : W={head_with_neck_stats['width_mm']}mm  H={head_with_neck_stats['height_mm']}mm  "
              f"D={head_with_neck_stats['depth_mm']}mm  => H/W = {head_with_neck_stats['ratio_hw']:.4f}")

        print(f"\n[Anti-Overlap Check (< {MIN_CENTROID_SEP_MM:.1f} mm centroid separation)]")
        print(f"  Close pairs (<1.5mm): {len(near_pairs_info)} | Violations: {len(overlap_violations)}")
        for v in overlap_violations[:25]:
            print(f"    FAIL Step {v['step']}: {v['a']} <-> {v['b']} | "
                  f"dist={v['centroid_dist_mm']}mm bbox_dist={v['bbox_center_dist_mm']}mm "
                  f"sim={v['similar_dims']} iou={v['aabb_iou']}")

        print(f"\nOVERALL AUDIT PASSED: {report['passed']} (failures={len(failures)})")
        if failures:
            for f in failures[:30]:
                print(f'  - {f}')

    return report


def main() -> int:
    parser = argparse.ArgumentParser(description='Audit RX-93 model.glb against kit_complete.json')
    parser.add_argument('--glb', type=Path, default=DEFAULT_GLB_PATH)
    parser.add_argument('--kit', type=Path, default=DEFAULT_KIT_PATH)
    parser.add_argument('--mm-per-unit', type=float, default=MM_PER_UNIT)
    parser.add_argument('--json-out', type=Path, default=None)
    args = parser.parse_args()

    report = run_audit(args.glb, args.kit, mm_per_unit=args.mm_per_unit, verbose=True)
    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(report, indent=2), encoding='utf-8')
    return 0 if report['passed'] else 1


if __name__ == '__main__':
    sys.exit(main())
