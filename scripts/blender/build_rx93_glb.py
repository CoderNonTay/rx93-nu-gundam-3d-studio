#!/usr/bin/env python3
"""
Modular Round 7 Blender Hard-Surface GK Builder & Exporter for RX-93 ν Gundam Double Fin Funnel
(Farmer's Creation / Fortune Meow / Ver.CMM 1/100 GK).

Assembles all 12 sections (90 physical steps, 6 pure combine steps with 0 meshes,
508 part tuples, 1,037 discrete hard-surface pieces) from modular section scripts:
  - sec01_02_head_torso.py              (Sec 1-2: Head, Neck, Cockpit, Torso, Collar | 69 tuples, 73 pcs)
  - sec03_shoulders_arms.py             (Sec 3  : Arms, Hands, 28-pc GK Pauldrons, Collar Seal | 80 tuples, 140 pcs)
  - sec04_waist_skirts.py               (Sec 4  : Pelvis, Hip Axles, Asymmetric 6-Skirt Array | 56 tuples, 68 pcs)
  - sec05_legs_feet.py                  (Sec 5  : Knees, Thighs, Flared Calves, Grounded Boots | 76 tuples, 160 pcs)
  - sec06_10_backpack_weapons_shield.py (Sec 6-10: Backpack, Bazooka, Rifle, Saber, Shield | 184 tuples, 212 pcs)
  - sec11_12_base_funnels.py            (Sec 11-12: 12-Bay Dock, 12 Double Fin Funnels, Action Base | 43 tuples, 384 pcs)

Usage:
  blender --background --python /home/antigravity/scripts/blender/build_rx93_glb.py -- \
    --out /home/antigravity/public/kits/rx93-nu-verka/model.glb \
    [--render-dir /tmp/rx93_r7_qa] \
    [--audit-json /tmp/rx93_r7_audit.json]
"""

from __future__ import annotations

import argparse
import json
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from rx93_lib import (
    RX93BuildContext,
    bvh_surface_distance,
    compute_three_world_bounds,
    export_ctx_glb,
    render_qa_views,
    validate_kit_contract,
)
from sec01_02_head_torso import build_sec01_02_head_torso
from sec03_shoulders_arms import build_sec03_shoulders_arms
from sec04_waist_skirts import build_sec04_waist_skirts
from sec05_legs_feet import build_sec05_legs_feet
from sec06_10_backpack_weapons_shield import build_sec06_10_backpack_weapons_shield
from sec11_12_base_funnels import build_sec11_12_base_funnels


DEFAULT_GLB_OUT = '/home/antigravity/public/kits/rx93-nu-verka/model.glb'
MAX_GLB_BYTES = 2_800_000


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if '--' in argv:
        argv = argv[argv.index('--') + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser(description='Build part-accurate 1,037-pc RX-93 GLB in Blender')
    p.add_argument('--out', default=DEFAULT_GLB_OUT, help='Output .glb path')
    p.add_argument('--render-dir', default=None, help='Optional Cycles QA render output directory')
    p.add_argument('--audit-json', default=None, help='Optional JSON path to dump validation & BVH audit')
    p.add_argument('--samples', type=int, default=20, help='Cycles render samples for QA views')
    return p.parse_args(argv)


def audit_full_body_joints(ctx: RX93BuildContext) -> dict:
    """Measure surface-to-surface BVH distance across all primary mechanical joints."""
    def by(steps: set[str], side: int | None = None):
        return [
            o for o in ctx.objects
            if o.get('rx93_step') in steps and (side is None or o.get('rx93_side') == side)
        ]

    pairs = [
        ('head_to_neck', by({'1-1', '1-2', '1-3'}), by({'2-4'})),
        ('neck_to_torso', by({'2-4'}), by({'2-1', '2-7', '2-9'})),
        ('torso_to_collar_L', by({'2-1', '2-7', '2-9'}), by({'3-16'}, side=1)),
        ('torso_to_collar_R', by({'2-1', '2-7', '2-9'}), by({'3-16'}, side=-1)),
        ('collar_to_shoulder_L', by({'3-16'}, side=1), by({'3-12', '3-13', '3-14'}, side=1)),
        ('collar_to_shoulder_R', by({'3-16'}, side=-1), by({'3-12', '3-13', '3-14'}, side=-1)),
        ('shoulder_to_bicep_L', by({'3-12', '3-13', '3-14'}, side=1), by({'3-2'}, side=1)),
        ('bicep_to_forearm_L', by({'3-2', '3-3', '3-4'}, side=1), by({'3-5', '3-6', '3-8'}, side=1)),
        ('forearm_to_hand_L', by({'3-3', '3-6'}, side=1), by({'3-11'}, side=1)),
        ('torso_to_waist', by({'2-1', '2-3'}), by({'4-1', '4-2'})),
        ('waist_to_thigh_L', by({'4-1', '4-2'}), by({'5-2'}, side=1)),
        ('waist_to_thigh_R', by({'4-1', '4-2'}), by({'5-2'}, side=-1)),
        ('thigh_to_knee_L', by({'5-2'}, side=1), by({'5-1'}, side=1)),
        ('knee_to_shank_L', by({'5-1'}, side=1), by({'5-4', '5-5'}, side=1)),
        ('shank_to_ankle_L', by({'5-4', '5-5'}, side=1), by({'5-13'}, side=1)),
        ('ankle_to_boot_L', by({'5-13'}, side=1), by({'5-10'}, side=1)),
        ('torso_to_backpack', by({'2-7'}), by({'6-1'})),
        ('backpack_to_bazooka', by({'6-1', '6-12'}), by({'7-8'})),
        ('backpack_to_funnel_hanger_L', by({'6-10'}, side=1), by({'12-3'}, side=1)),
        ('hand_R_to_rifle', by({'3-11'}, side=-1), by({'8-1'})),
        ('hand_L_to_saber', by({'3-11'}, side=1), by({'9-1'})),
        ('forearm_L_to_shield_clamp', by({'3-6', '3-8'}, side=1), by({'10-7'})),
    ]

    distances: dict[str, float] = {}
    failures: list[str] = []
    for name, a, b in pairs:
        d = round(float(bvh_surface_distance(a, b)), 5)
        distances[name] = d
        if d > 0.04:
            failures.append(f'{name}: gap={d:.4f} > 0.04')

    boot_bounds = compute_three_world_bounds(by({'5-10', '5-11', '5-12'}))
    boot_min_y = round(float(boot_bounds[0][1]), 5)
    if abs(boot_min_y) > 0.01:
        failures.append(f'boot_min_y={boot_min_y:.4f} != 0.0')

    return {
        'distances': distances,
        'boot_min_y': boot_min_y,
        'failures': failures,
        'passed': len(failures) == 0,
    }


def main() -> int:
    args = parse_args()
    ctx = RX93BuildContext()

    build_sec01_02_head_torso(ctx)
    build_sec03_shoulders_arms(ctx)
    build_sec04_waist_skirts(ctx)
    build_sec05_legs_feet(ctx)
    build_sec06_10_backpack_weapons_shield(ctx)
    build_sec11_12_base_funnels(ctx)

    contract = validate_kit_contract(ctx)
    joints = audit_full_body_joints(ctx)
    glb_info = export_ctx_glb(ctx, args.out)
    size_bytes = os.path.getsize(args.out)

    summary = {
        'glb_path': args.out,
        'glb_bytes': size_bytes,
        'glb_under_budget': size_bytes < MAX_GLB_BYTES,
        'contract': contract,
        'joints': joints,
        'export': glb_info,
    }

    if args.render_dir:
        os.makedirs(args.render_dir, exist_ok=True)
        qa_views = [
            ('01_full_front.png', (0.0, 5.2, 13.5), (0.0, 4.9, 0.0), 42.0),
            ('02_full_3q.png', (8.5, 6.2, 11.2), (0.0, 5.0, -0.3), 42.0),
            ('03_full_back.png', (-6.5, 6.4, -12.5), (0.0, 5.4, -0.8), 42.0),
            ('04_legs_skirts.png', (3.2, 3.0, 6.2), (0.0, 2.7, 0.0), 46.0),
        ]
        rendered = render_qa_views(ctx, args.render_dir, qa_views, res=640, samples=args.samples)
        rendered += render_qa_views(
            ctx,
            args.render_dir,
            [('05_step_3_12_exploded.png', (4.4, 8.2, 3.0), (1.65, 7.55, 0.0), 50.0)],
            res=640,
            samples=args.samples,
            step_filter=['3-12', '3-13', '3-14'],
            explode_factor=0.65,
        )
        summary['renders'] = rendered

    if args.audit_json:
        os.makedirs(os.path.dirname(os.path.abspath(args.audit_json)), exist_ok=True)
        with open(args.audit_json, 'w', encoding='utf-8') as f:
            json.dump(summary, f, indent=2, default=str)

    print('=== RX-93 R7 FULL GLB BUILD SUMMARY ===')
    print(f"GLB: {args.out} ({size_bytes:,} bytes / {size_bytes/1024/1024:.2f} MB) under_budget={size_bytes < MAX_GLB_BYTES}")
    print(f"CONTRACT PASSED: {contract.get('passed')} | steps={contract.get('covered_physical_steps')}/{contract.get('expected_physical_steps')} | tuples={contract.get('covered_tuples')}/{contract.get('expected_tuples')} | pieces={contract.get('emitted_pieces')}/{contract.get('expected_pieces')} | combine_meshes={contract.get('combine_step_meshes')} | tris={contract.get('total_triangles')}")
    if contract.get('errors'):
        print('CONTRACT ERRORS:', contract['errors'][:10])
    print(f"JOINTS PASSED: {joints['passed']} | boot_min_y={joints['boot_min_y']} | failures={joints['failures']}")

    ok = bool(contract.get('passed')) and bool(joints.get('passed')) and (size_bytes < MAX_GLB_BYTES)
    return 0 if ok else 1


if __name__ == '__main__':
    raise SystemExit(main())
