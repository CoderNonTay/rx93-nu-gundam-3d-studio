#!/usr/bin/env python3
"""
Blender Hard-Surface GK Sculpt Builder — Sections 6 to 10:
  - Sec 6 : Backpack, Twin Engine Pods, 4x 6-Layer Verniers & Double Funnel Hangers (6-1..6-12 | 53 tuples | 73 pcs)
  - Sec 7 : New Hyper Bazooka docked cleanly onto Backpack Center Spine (7-1..7-8 | 53 tuples | 57 pcs)
  - Sec 8 : Beam Rifle docked in Right Hand 3-11 (8-1..8-6 | 25 tuples | 26 pcs, 0 meshes on 8-6)
  - Sec 9 : Beam Saber + Clear Pink Translucent Blade in Left Hand (9-1 | 2 tuples | 2 pcs)
  - Sec 10: Wide GK Shield, Beam Cannon, 4 Emerald Missiles & Left Forearm Clamp (10-1..10-7 | 51 tuples | 54 pcs)

Total across Sec 6-10: 184 tuples | 212 pieces | 0 combine-step meshes.
All seated anchors match R7-M1 Sec 1-3 exact measured world bounds:
  - Backplate 2-7 Z_min = -0.605 -> Backpack 6-1 plugs directly at Z = -0.60..-1.12
  - Hand_R 3-11 center = (-1.53, 4.82, +0.34) -> Beam Rifle 8-1 grip locks right into (-1.53, 4.82, +0.34)
  - Hand_L 3-11 center = (+1.53, 4.82, +0.34) -> Beam Saber 9-1 hilt locks cleanly into (+1.53, 4.82, +0.34)
  - Forearm_L 3-6..3-8 X_max = +1.867 -> Shield 10-7 clamp grips (+1.84..+2.14, 5.56, +0.16)
"""

from __future__ import annotations

import math
import bmesh

from rx93_lib import (
    RX93BuildContext,
    bm_new,
    bm_add_tapered_box,
    bm_add_polygon_plate,
    bm_add_oct_plate,
    bm_add_louver_vent,
    bm_add_cylinder,
    bm_add_annular_ring,
    bm_add_hollow_vernier_bell,
    bm_add_ellipsoid_dome,
)


def _build_sec06_backpack(ctx: RX93BuildContext) -> None:
    """Section 6: Backpack & Twin Funnel Hangers (6-1..6-12 | 53 tuples | 73 pcs)."""

    # =========================================================================
    # STEP 6-1 (7 tuples / 7 pcs): Central V-Spine & Torso Plug Block
    # sub=1: A7(10), A9(10), G1(3), G1(2) | sub=2: C4(25), C4(9), C4(10)
    # =========================================================================
    def bm_6_1_v_frame() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.46, -0.56), (0.46, -0.56), (0.64, 0.34), (0.44, 0.54), (-0.44, 0.54), (-0.64, 0.34)],
            -0.24, 0.24, plane='XY', front_chamfer=0.03, back_chamfer=0.03
        )
        # Forward twin torso plug rails reaching Z = -0.56 (into 2-7 backplate at -0.605)
        for sx in (-0.28, 0.28):
            bm_add_oct_plate(bm, 0.16, 0.42, 0.22, chamfer=0.02, center=(sx, 0.04, 0.24))
        return bm

    ctx.spawn_part(
        step='6-1', runner='A7', part_id='10', side=0,
        pivot_pos=(0.0, 7.22, -0.84), from_dir=(0.0, 0.15, -1.10),
        is_outer_armor=False, bm_fn=bm_6_1_v_frame, explicit_sub=1, bevel_width=0.006,
    )

    def bm_6_1_lock_frame() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.44, 0.58, 0.18, chamfer=0.03)
        return bm

    ctx.spawn_part(
        step='6-1', runner='A9', part_id='10', side=0,
        pivot_pos=(0.0, 7.24, -0.64), from_dir=(0.0, 0.20, 0.85),
        is_outer_armor=False, bm_fn=bm_6_1_lock_frame, explicit_sub=1, bevel_width=0.005,
    )

    def bm_6_1_gold_lug() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.14, 0.22, 0.12, top_scale=(0.82, 0.82))
        return bm

    ctx.spawn_part(
        step='6-1', runner='G1', part_id='3', side=-1,
        pivot_pos=(-0.38, 7.46, -0.96), from_dir=(-0.55, 0.45, -0.85),
        is_outer_armor=True, bm_fn=bm_6_1_gold_lug, mesh_key='M_6_1_G1_lug', explicit_sub=1, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='6-1', runner='G1', part_id='2', side=1,
        pivot_pos=(0.38, 7.46, -0.96), from_dir=(0.55, 0.45, -0.85),
        is_outer_armor=True, bm_fn=bm_6_1_gold_lug, mesh_key='M_6_1_G1_lug', explicit_sub=1, bevel_width=0.004,
    )

    def bm_6_1_back_plug() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.56, 0.64, 0.22, top_scale=(0.90, 0.88))
        return bm

    ctx.spawn_part(
        step='6-1', runner='C4', part_id='25', side=0,
        pivot_pos=(0.0, 7.18, -1.04), from_dir=(0.0, 0.0, -1.25),
        is_outer_armor=True, bm_fn=bm_6_1_back_plug, explicit_sub=2, bevel_width=0.006,
    )

    def bm_6_1_lower_liner() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.36, 0.20, 0.30, chamfer=0.03)
        return bm

    ctx.spawn_part(
        step='6-1', runner='C4', part_id='9', side=-1,
        pivot_pos=(-0.34, 6.66, -0.88), from_dir=(-0.45, -0.75, -0.65),
        is_outer_armor=False, bm_fn=bm_6_1_lower_liner, mesh_key='M_6_1_C4_liner', explicit_sub=2, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='6-1', runner='C4', part_id='10', side=1,
        pivot_pos=(0.34, 6.66, -0.88), from_dir=(0.45, -0.75, -0.65),
        is_outer_armor=False, bm_fn=bm_6_1_lower_liner, mesh_key='M_6_1_C4_liner', explicit_sub=2, bevel_width=0.005,
    )

    # =========================================================================
    # STEPS 6-2 (R, 5 pcs) & 6-3 (L, 5 pcs): Engine Thruster Pod Cores
    # 6-2: sub=1 C4(4), C4(6), C5(10) | sub=2 A7(3), G2(12)
    # 6-3: sub=1 C4(3), C4(5), C5(11) | sub=2 A7(4), G2(12)
    # =========================================================================
    def bm_6_pod_box() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.36, 0.86, 0.42, top_scale=(0.88, 0.86))
        return bm

    def bm_6_pod_inner() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.24, 0.62, 0.28, chamfer=0.03)
        return bm

    def bm_6_pod_latch() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.22, 0.34, 0.16, top_scale=(0.82, 0.80))
        return bm

    def bm_6_pod_cap() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.20, -0.24), (0.20, -0.24), (0.18, 0.24), (-0.18, 0.24)],
            -0.08, 0.08, plane='XZ', front_chamfer=0.02, back_chamfer=0.01
        )
        return bm

    def bm_6_pod_hook() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.18, 0.14, 0.12, n_slats=3)
        return bm

    for step_id, side_s, px, box_p, inn_p, lat_p, cap_p in (
        ('6-2', -1, -0.58, '4', '6', '10', '3'),
        ('6-3',  1,  0.58, '3', '5', '11', '4'),
    ):
        ctx.spawn_part(
            step=step_id, runner='C4', part_id=box_p, side=side_s,
            pivot_pos=(px, 7.22, -0.92), from_dir=(side_s * 0.85, 0.15, -0.75),
            is_outer_armor=False, bm_fn=bm_6_pod_box, mesh_key='M_6_pod_box', explicit_sub=1, bevel_width=0.005,
        )
        ctx.spawn_part(
            step=step_id, runner='C4', part_id=inn_p, side=side_s,
            pivot_pos=(px - side_s * 0.08, 7.24, -0.90), from_dir=(side_s * 0.65, 0.25, -0.85),
            is_outer_armor=False, bm_fn=bm_6_pod_inner, mesh_key='M_6_pod_inner', explicit_sub=1, bevel_width=0.005,
        )
        ctx.spawn_part(
            step=step_id, runner='C5', part_id=lat_p, side=side_s,
            pivot_pos=(px, 7.46, -1.04), from_dir=(side_s * 0.55, 0.45, -0.95),
            is_outer_armor=False, bm_fn=bm_6_pod_latch, mesh_key='M_6_pod_latch', explicit_sub=1, bevel_width=0.004,
        )
        ctx.spawn_part(
            step=step_id, runner='A7', part_id=cap_p, side=side_s,
            pivot_pos=(px, 7.66, -0.92), from_dir=(side_s * 0.45, 0.95, -0.45),
            is_outer_armor=True, bm_fn=bm_6_pod_cap, mesh_key='M_6_pod_cap', explicit_sub=2, bevel_width=0.005,
        )
        ctx.spawn_part(
            step=step_id, runner='G2', part_id='12', side=side_s,
            pivot_pos=(px, 7.56, -0.98), from_dir=(side_s * 0.35, 0.75, -0.65),
            is_outer_armor=False, bm_fn=bm_6_pod_hook, mesh_key='M_6_pod_hook', explicit_sub=2, bevel_width=0.004,
        )

    # =========================================================================
    # STEPS 6-4 (R, 3 pcs) & 6-5 (L, 3 pcs): Engine Pod Outer Navy Shells & Intake
    # 6-4: sub=1 C4(19), C4(20) | sub=2 G2(9)
    # 6-5: sub=1 C4(15), C4(16) | sub=2 G2(9)
    # =========================================================================
    def bm_6_pod_shell() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.24, -0.46), (0.24, -0.46), (0.28, 0.38), (0.14, 0.50), (-0.18, 0.48)],
            -0.08, 0.08, plane='ZY', front_chamfer=0.026, back_chamfer=0.014
        )
        return bm

    def bm_6_intake_trim() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.28, 0.18, 0.16, n_slats=3)
        return bm

    for step_id, side_s, px, p_out, p_in in (
        ('6-4', -1, -0.58, '19', '20'),
        ('6-5',  1,  0.58, '15', '16'),
    ):
        ctx.spawn_part(
            step=step_id, runner='C4', part_id=p_out, side=side_s,
            pivot_pos=(px + side_s * 0.18, 7.22, -0.92), from_dir=(side_s * 1.15, 0.0, -0.45),
            is_outer_armor=True, bm_fn=bm_6_pod_shell, mesh_key='M_6_pod_shell', explicit_sub=1, bevel_width=0.006,
        )
        ctx.spawn_part(
            step=step_id, runner='C4', part_id=p_in, side=side_s,
            pivot_pos=(px - side_s * 0.16, 7.22, -0.92), from_dir=(-side_s * 0.75, 0.0, -0.65),
            is_outer_armor=True, bm_fn=bm_6_pod_shell, mesh_key='M_6_pod_shell', explicit_sub=1, bevel_width=0.006,
        )
        ctx.spawn_part(
            step=step_id, runner='G2', part_id='9', side=side_s,
            pivot_pos=(px, 7.62, -1.10), from_dir=(side_s * 0.45, 0.75, -0.95),
            is_outer_armor=True, bm_fn=bm_6_intake_trim, mesh_key='M_6_G2_9', explicit_sub=2, bevel_width=0.004,
        )

    # =========================================================================
    # STEP 6-6 (2 pcs: R side plates) & STEP 6-7 (26 pcs: L side plates + 4x 6-layer Verniers)
    # 6-6 sub=2: A7(6), A7(7)
    # 6-7 sub=1: A7(9), A7(8) | sub=2: G2(6)x4, E4(1)x4 | sub=3: E4(4)x4, A5(4)x4, A5(5)x4, E4(8)x4
    # =========================================================================
    def bm_6_side_plate_upper() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.22, -0.22), (0.24, -0.20), (0.20, 0.24), (-0.18, 0.24)],
            -0.05, 0.06, plane='ZY', front_chamfer=0.018, back_chamfer=0.01
        )
        return bm

    def bm_6_side_plate_lower() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.24, -0.26), (0.22, -0.26), (0.24, 0.20), (-0.20, 0.22)],
            -0.05, 0.06, plane='ZY', front_chamfer=0.018, back_chamfer=0.01
        )
        return bm

    ctx.spawn_part(
        step='6-6', runner='A7', part_id='6', side=-1,
        pivot_pos=(-0.80, 7.42, -0.90), from_dir=(-1.15, 0.30, -0.45),
        is_outer_armor=True, bm_fn=bm_6_side_plate_upper, mesh_key='M_6_side_up', explicit_sub=2, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='6-6', runner='A7', part_id='7', side=-1,
        pivot_pos=(-0.80, 6.96, -0.90), from_dir=(-1.15, -0.25, -0.45),
        is_outer_armor=True, bm_fn=bm_6_side_plate_lower, mesh_key='M_6_side_lo', explicit_sub=2, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='6-7', runner='A7', part_id='9', side=1,
        pivot_pos=(0.80, 7.42, -0.90), from_dir=(1.15, 0.30, -0.45),
        is_outer_armor=True, bm_fn=bm_6_side_plate_upper, mesh_key='M_6_side_up', explicit_sub=1, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='6-7', runner='A7', part_id='8', side=1,
        pivot_pos=(0.80, 6.96, -0.90), from_dir=(1.15, -0.25, -0.45),
        is_outer_armor=True, bm_fn=bm_6_side_plate_lower, mesh_key='M_6_side_lo', explicit_sub=1, bevel_width=0.005,
    )

    # 4x 6-layer Vernier Thruster Bells under Backpack (2 outer + 2 inner)
    def bm_6_7_v_pin() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.028, 0.045, 0.16, segs=12, axis='Y')
        return bm

    def bm_6_7_v_gold_inner() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_hollow_vernier_bell(bm, r_base=0.065, r_mouth=0.115, length=0.18, wall_t=0.015, segs=12, axis='-Y', inner_pin=False)
        return bm

    def bm_6_7_v_gold_mid() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.135, 0.088, 0.10, segs=12, axis='Y')
        return bm

    def bm_6_7_v_outer_a5() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_hollow_vernier_bell(bm, r_base=0.095, r_mouth=0.165, length=0.22, wall_t=0.018, segs=12, axis='-Y', inner_pin=False)
        return bm

    def bm_6_7_v_outer_collar() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.155, 0.105, 0.09, segs=12, axis='Y')
        return bm

    def bm_6_7_v_gold_lip() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.172, 0.135, 0.055, segs=12, axis='Y')
        return bm

    vernier_slots = [
        (-0.56, 6.56, -0.96, -1),
        (-0.22, 6.52, -0.92, -1),
        ( 0.22, 6.52, -0.92,  1),
        ( 0.56, 6.56, -0.96,  1),
    ]
    for vx, vy, vz, vside in vernier_slots:
        rot_v = (0.34, 0.0, vside * 0.06)
        ctx.spawn_part(
            step='6-7', runner='G2', part_id='6', side=vside,
            pivot_pos=(vx, vy - 0.06, vz - 0.02), from_dir=(vside * 0.25, -0.95, -0.65),
            rot_three=rot_v, is_outer_armor=False, is_curved=True,
            bm_fn=bm_6_7_v_pin, mesh_key='M_6_7_G2_6', explicit_sub=2, bevel_width=0.002,
        )
        ctx.spawn_part(
            step='6-7', runner='E4', part_id='1', side=vside,
            pivot_pos=(vx, vy + 0.02, vz + 0.01), from_dir=(vside * 0.30, -1.05, -0.70),
            rot_three=rot_v, is_outer_armor=True, is_curved=True,
            bm_fn=bm_6_7_v_gold_inner, mesh_key='M_6_7_E4_1', explicit_sub=2, bevel_width=0.003,
        )
        ctx.spawn_part(
            step='6-7', runner='E4', part_id='4', side=vside,
            pivot_pos=(vx, vy + 0.09, vz + 0.04), from_dir=(vside * 0.35, -0.85, -0.55),
            rot_three=rot_v, is_outer_armor=True, is_curved=True,
            bm_fn=bm_6_7_v_gold_mid, mesh_key='M_6_7_E4_4', explicit_sub=3, bevel_width=0.003,
        )
        ctx.spawn_part(
            step='6-7', runner='A5', part_id='4', side=vside,
            pivot_pos=(vx, vy - 0.13, vz - 0.05), from_dir=(vside * 0.35, -1.15, -0.75),
            rot_three=rot_v, is_outer_armor=True, is_curved=True,
            bm_fn=bm_6_7_v_outer_a5, mesh_key='M_6_7_A5_4', explicit_sub=3, bevel_width=0.003,
        )
        ctx.spawn_part(
            step='6-7', runner='A5', part_id='5', side=vside,
            pivot_pos=(vx, vy + 0.16, vz + 0.07), from_dir=(vside * 0.30, -0.75, -0.55),
            rot_three=rot_v, is_outer_armor=True, is_curved=True,
            bm_fn=bm_6_7_v_outer_collar, mesh_key='M_6_7_A5_5', explicit_sub=3, bevel_width=0.003,
        )
        ctx.spawn_part(
            step='6-7', runner='E4', part_id='8', side=vside,
            pivot_pos=(vx, vy - 0.21, vz - 0.09), from_dir=(vside * 0.40, -1.30, -0.85),
            rot_three=rot_v, is_outer_armor=True, is_curved=True,
            bm_fn=bm_6_7_v_gold_lip, mesh_key='M_6_7_E4_8', explicit_sub=3, bevel_width=0.002,
        )

    # =========================================================================
    # STEP 6-8 (4 pcs): Side Aero Cowls L/R | sub=2: A7(18), C4(8), A7(17), C4(7)
    # =========================================================================
    def bm_6_8_cowl_base() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.18, -0.34), (0.20, -0.30), (0.16, 0.36), (-0.16, 0.30)],
            -0.05, 0.06, plane='ZY', front_chamfer=0.018, back_chamfer=0.01
        )
        return bm

    def bm_6_8_cowl_cap() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.12, 0.56, 0.24, top_scale=(0.80, 0.80))
        return bm

    for side_s, px, p_a7, p_c4 in ((1, 0.88, '18', '8'), (-1, -0.88, '17', '7')):
        ctx.spawn_part(
            step='6-8', runner='A7', part_id=p_a7, side=side_s,
            pivot_pos=(px, 7.18, -0.98), from_dir=(side_s * 1.10, 0.0, -0.60),
            is_outer_armor=True, bm_fn=bm_6_8_cowl_base, mesh_key='M_6_8_A7', explicit_sub=2, bevel_width=0.005,
        )
        ctx.spawn_part(
            step='6-8', runner='C4', part_id=p_c4, side=side_s,
            pivot_pos=(px + side_s * 0.07, 7.16, -1.04), from_dir=(side_s * 1.25, 0.0, -0.75),
            is_outer_armor=True, bm_fn=bm_6_8_cowl_cap, mesh_key='M_6_8_C4', explicit_sub=2, bevel_width=0.005,
        )

    # =========================================================================
    # STEP 6-9 (6 pcs): White Energy Conduits L/R
    # sub=1: C4(12), D2(4), G1(31) [L] | sub=2: C4(17), D2(5), G1(32) [R]
    # =========================================================================
    def bm_6_9_conduit_track() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.10, 0.68, 0.14, chamfer=0.02)
        return bm

    def bm_6_9_white_pipe() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.042, 0.042, 0.64, segs=10, axis='Y')
        return bm

    def bm_6_9_gold_clip() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.12, 0.14, 0.12, top_scale=(0.82, 0.82))
        return bm

    for sub_i, side_s, px, p_c4, p_d2, p_g1 in (
        (1,  1,  0.74, '12', '4', '31'),
        (2, -1, -0.74, '17', '5', '32'),
    ):
        ctx.spawn_part(
            step='6-9', runner='C4', part_id=p_c4, side=side_s,
            pivot_pos=(px, 7.20, -1.12), from_dir=(side_s * 0.90, 0.0, -0.90),
            is_outer_armor=False, bm_fn=bm_6_9_conduit_track, mesh_key='M_6_9_C4', explicit_sub=sub_i, bevel_width=0.004,
        )
        ctx.spawn_part(
            step='6-9', runner='D2', part_id=p_d2, side=side_s,
            pivot_pos=(px + side_s * 0.05, 7.20, -1.16), from_dir=(side_s * 1.05, 0.0, -1.05),
            is_outer_armor=True, is_curved=True, bm_fn=bm_6_9_white_pipe, mesh_key='M_6_9_D2', explicit_sub=sub_i, bevel_width=0.003,
        )
        ctx.spawn_part(
            step='6-9', runner='G1', part_id=p_g1, side=side_s,
            pivot_pos=(px + side_s * 0.06, 7.46, -1.18), from_dir=(side_s * 1.10, 0.35, -1.10),
            is_outer_armor=True, bm_fn=bm_6_9_gold_clip, mesh_key='M_6_9_G1', explicit_sub=sub_i, bevel_width=0.003,
        )

    # =========================================================================
    # STEP 6-10 (1 tuple / 2 pcs): Twin Top Double Fin Funnel Hanger Saddles
    # sub=2: A6(13)x2
    # =========================================================================
    def bm_6_10_funnel_saddle() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.18, -0.18), (0.20, -0.18), (0.26, 0.24), (-0.12, 0.26)],
            -0.14, 0.14, plane='XY', front_chamfer=0.022, back_chamfer=0.022
        )
        bm_add_cylinder(bm, 0.065, 0.065, 0.28, segs=10, axis='Z', center=(0.14, 0.16, -0.10))
        return bm

    ctx.spawn_mirrored_pair(
        step='6-10', runner='A6', part_id_right='13', part_id_left=None,
        pivot_left=(0.66, 7.78, -1.04), from_dir_left=(0.65, 0.95, -0.65),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_6_10_funnel_saddle,
        mesh_key='M_6_10_A6_13', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.005,
    )

    # =========================================================================
    # STEP 6-11 (6 tuples / 6 pcs): Rear Right Beam Saber Rack & Spare Hilt
    # sub=1: A7(2), C5(23), C4(2), C5(19) | sub=2: C5(21), C5(18)
    # =========================================================================
    def bm_6_11_rack_base() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.22, 0.44, 0.22, top_scale=(0.82, 0.82))
        return bm

    def bm_6_11_pin() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.045, 0.045, 0.24, segs=10, axis='X')
        return bm

    def bm_6_11_joint() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.16, 0.22, 0.18, chamfer=0.025)
        return bm

    def bm_6_11_saber_hilt() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.052, 0.042, 0.86, segs=12, axis='Y')
        bm_add_oct_plate(bm, 0.12, 0.14, 0.12, chamfer=0.02, center=(0.0, 0.36, 0.0))
        return bm

    ctx.spawn_part(
        step='6-11', runner='A7', part_id='2', side=-1,
        pivot_pos=(-0.44, 7.80, -0.96), from_dir=(-0.55, 0.95, -0.55),
        is_outer_armor=True, bm_fn=bm_6_11_rack_base, explicit_sub=1, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='6-11', runner='C5', part_id='23', side=-1,
        pivot_pos=(-0.44, 7.90, -0.96), from_dir=(-0.65, 0.95, -0.45),
        is_outer_armor=False, is_curved=True, bm_fn=bm_6_11_pin, explicit_sub=1, bevel_width=0.003,
    )
    ctx.spawn_part(
        step='6-11', runner='C4', part_id='2', side=-1,
        pivot_pos=(-0.44, 7.96, -1.00), from_dir=(-0.50, 1.05, -0.75),
        is_outer_armor=True, bm_fn=bm_6_11_joint, explicit_sub=1, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='6-11', runner='C5', part_id='19', side=-1,
        pivot_pos=(-0.44, 8.02, -0.98), from_dir=(-0.50, 1.15, -0.65),
        is_outer_armor=True, bm_fn=bm_6_11_joint, mesh_key='M_6_11_cap', explicit_sub=1, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='6-11', runner='C5', part_id='21', side=-1,
        pivot_pos=(-0.48, 8.28, -1.02), from_dir=(-0.55, 1.30, -0.65),
        rot_three=(-0.18, 0.0, 0.14), is_outer_armor=True, is_curved=True,
        bm_fn=bm_6_11_saber_hilt, explicit_sub=2, bevel_width=0.003,
    )
    ctx.spawn_part(
        step='6-11', runner='C5', part_id='18', side=-1,
        pivot_pos=(-0.46, 8.08, -1.00), from_dir=(-0.60, 1.15, -0.75),
        rot_three=(-0.18, 0.0, 0.14), is_outer_armor=True, bm_fn=bm_6_11_joint, mesh_key='M_6_11_clip',
        explicit_sub=2, bevel_width=0.004,
    )

    # =========================================================================
    # STEP 6-12 (3 tuples / 4 pcs): Top Locks & Rear Cover Frames
    # sub=1: C4(2), C4(1), C4(11)x2
    # =========================================================================
    def bm_6_12_top_lock() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.24, 0.18, 0.28, top_scale=(0.82, 0.80))
        return bm

    def bm_6_12_rear_hatch() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.22, -0.34), (0.22, -0.34), (0.18, 0.34), (-0.18, 0.34)],
            -0.05, 0.06, plane='XY', front_chamfer=0.015, back_chamfer=0.024
        )
        return bm

    ctx.spawn_part(
        step='6-12', runner='C4', part_id='2', side=-1,
        pivot_pos=(-0.22, 7.72, -0.94), from_dir=(-0.35, 0.95, -0.65),
        is_outer_armor=True, bm_fn=bm_6_12_top_lock, mesh_key='M_6_12_lock', explicit_sub=1, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='6-12', runner='C4', part_id='1', side=1,
        pivot_pos=(0.22, 7.72, -0.94), from_dir=(0.35, 0.95, -0.65),
        is_outer_armor=True, bm_fn=bm_6_12_top_lock, mesh_key='M_6_12_lock', explicit_sub=1, bevel_width=0.005,
    )
    ctx.spawn_mirrored_pair(
        step='6-12', runner='C4', part_id_right='11', part_id_left=None,
        pivot_left=(0.28, 7.16, -1.18), from_dir_left=(0.35, 0.0, -1.25),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_6_12_rear_hatch,
        mesh_key='M_6_12_C4_11', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )


def _build_sec07_bazooka(ctx: RX93BuildContext) -> None:
    """Section 7: New Hyper Bazooka docked cleanly onto Backpack Center Spine (7-1..7-8 | 53 tuples | 57 pcs).
    Axis runs vertically along Y (muzzle up at Y=+9.55, rear exhaust down at Y=+5.25), centered at X=0.0, Z=-1.46,
    with 7-8 Backpack hanger clamping directly into Backpack 6-12/6-1 at Z=-1.18."""

    BZ_Z = -1.46

    def bm_box(sx: float, sy: float, sz: float, ts: tuple[float, float] = (0.90, 0.90)) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, sx, sy, sz, top_scale=ts)
        return bm

    def bm_oct(sx: float, sy: float, sz: float, ch: float = 0.03) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, sx, sy, sz, chamfer=ch)
        return bm

    def bm_cyl(r0: float, r1: float, ln: float, ax: str = 'Y', segs: int = 12) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, r0, r1, ln, segs=segs, axis=ax)
        return bm

    def bm_ring(ro: float, ri: float, ln: float, ax: str = 'Y', segs: int = 12) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, ro, ri, ln, segs=segs, axis=ax)
        return bm

    # 7-1 (4 pcs): Inner white barrel halves D2(16), D2(15) + main box body halves D3(4), D3(3)
    ctx.spawn_part(step='7-1', runner='D2', part_id='16', side=-1, pivot_pos=(-0.05, 7.15, BZ_Z), from_dir=(-0.75, 0.0, -0.45), is_outer_armor=False, is_curved=True, bm_fn=lambda: bm_cyl(0.11, 0.11, 2.25), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-1', runner='D2', part_id='15', side=1, pivot_pos=(0.05, 7.15, BZ_Z), from_dir=(0.75, 0.0, -0.45), is_outer_armor=False, is_curved=True, bm_fn=lambda: bm_cyl(0.11, 0.11, 2.25), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-1', runner='D3', part_id='4', side=-1, pivot_pos=(-0.12, 6.72, BZ_Z), from_dir=(-0.95, 0.0, -0.55), is_outer_armor=True, bm_fn=lambda: bm_oct(0.16, 1.84, 0.34, 0.03), explicit_sub=2, bevel_width=0.005)
    ctx.spawn_part(step='7-1', runner='D3', part_id='3', side=1, pivot_pos=(0.12, 6.72, BZ_Z), from_dir=(0.95, 0.0, -0.55), is_outer_armor=True, bm_fn=lambda: bm_oct(0.16, 1.84, 0.34, 0.03), explicit_sub=2, bevel_width=0.005)

    # 7-2 (9 pcs): Sight D2(1), side pins D1(16,17), cap D2(19) | gold strips G1(22,23), dark shells D1(5,4) | bottom rail D2(7)
    ctx.spawn_part(step='7-2', runner='D2', part_id='1', side=0, pivot_pos=(0.0, 7.22, BZ_Z - 0.24), from_dir=(0.0, 0.25, -1.05), is_outer_armor=True, bm_fn=lambda: bm_box(0.14, 0.72, 0.14), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-2', runner='D1', part_id='16', side=-1, pivot_pos=(-0.22, 7.12, BZ_Z), from_dir=(-0.95, 0.15, -0.35), is_outer_armor=True, bm_fn=lambda: bm_oct(0.08, 0.34, 0.18, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-2', runner='D1', part_id='17', side=1, pivot_pos=(0.22, 7.12, BZ_Z), from_dir=(0.95, 0.15, -0.35), is_outer_armor=True, bm_fn=lambda: bm_oct(0.08, 0.34, 0.18, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-2', runner='D2', part_id='19', side=0, pivot_pos=(0.0, 7.66, BZ_Z - 0.18), from_dir=(0.0, 0.55, -0.95), is_outer_armor=True, bm_fn=lambda: bm_box(0.18, 0.18, 0.14), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-2', runner='G1', part_id='22', side=-1, pivot_pos=(-0.21, 6.72, BZ_Z - 0.06), from_dir=(-1.05, 0.0, -0.50), is_outer_armor=True, bm_fn=lambda: bm_box(0.06, 0.88, 0.08), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='7-2', runner='G1', part_id='23', side=1, pivot_pos=(0.21, 6.72, BZ_Z - 0.06), from_dir=(1.05, 0.0, -0.50), is_outer_armor=True, bm_fn=lambda: bm_box(0.06, 0.88, 0.08), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='7-2', runner='D1', part_id='5', side=-1, pivot_pos=(-0.24, 6.68, BZ_Z), from_dir=(-1.15, 0.0, -0.45), is_outer_armor=True, bm_fn=lambda: bm_oct(0.09, 1.54, 0.32, 0.03), explicit_sub=2, bevel_width=0.005)
    ctx.spawn_part(step='7-2', runner='D1', part_id='4', side=1, pivot_pos=(0.24, 6.68, BZ_Z), from_dir=(1.15, 0.0, -0.45), is_outer_armor=True, bm_fn=lambda: bm_oct(0.09, 1.54, 0.32, 0.03), explicit_sub=2, bevel_width=0.005)
    ctx.spawn_part(step='7-2', runner='D2', part_id='7', side=0, pivot_pos=(0.0, 6.72, BZ_Z + 0.20), from_dir=(0.0, 0.0, 0.85), is_outer_armor=True, bm_fn=lambda: bm_box(0.22, 1.48, 0.09), explicit_sub=3, bevel_width=0.004)

    # 7-3 (8 tuples / 9 pcs): Rear ammo magazine & twin gold cooling fins E4(11)x2
    ctx.spawn_part(step='7-3', runner='D3', part_id='6', side=0, pivot_pos=(0.0, 5.76, BZ_Z), from_dir=(0.0, -0.85, -0.35), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_ring(0.20, 0.12, 0.14), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-3', runner='D3', part_id='9', side=0, pivot_pos=(0.0, 5.66, BZ_Z), from_dir=(0.0, -0.95, -0.35), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_cyl(0.14, 0.12, 0.16), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-3', runner='D3', part_id='10', side=0, pivot_pos=(0.0, 6.18, BZ_Z - 0.26), from_dir=(0.0, -0.35, -1.05), is_outer_armor=True, bm_fn=lambda: bm_oct(0.26, 0.64, 0.24, 0.03), explicit_sub=1, bevel_width=0.005)
    ctx.spawn_part(step='7-3', runner='D3', part_id='8', side=-1, pivot_pos=(-0.14, 6.18, BZ_Z - 0.26), from_dir=(-0.75, -0.35, -0.95), is_outer_armor=True, bm_fn=lambda: bm_box(0.08, 0.58, 0.22), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-3', runner='D3', part_id='11', side=1, pivot_pos=(0.14, 6.18, BZ_Z - 0.26), from_dir=(0.75, -0.35, -0.95), is_outer_armor=True, bm_fn=lambda: bm_box(0.08, 0.58, 0.22), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-3', runner='D2', part_id='3', side=-1, pivot_pos=(-0.18, 6.18, BZ_Z - 0.26), from_dir=(-0.95, -0.25, -0.95), is_outer_armor=True, bm_fn=lambda: bm_box(0.06, 0.54, 0.14), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='7-3', runner='D2', part_id='2', side=1, pivot_pos=(0.18, 6.18, BZ_Z - 0.26), from_dir=(0.95, -0.25, -0.95), is_outer_armor=True, bm_fn=lambda: bm_box(0.06, 0.54, 0.14), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_mirrored_pair(step='7-3', runner='E4', part_id_right='11', part_id_left=None, pivot_left=(0.24, 6.18, BZ_Z - 0.26), from_dir_left=(1.15, -0.25, -0.95), is_outer_armor=True, chiral=False, bm_left_fn=lambda: bm_box(0.06, 0.42, 0.16), mesh_key='M_7_3_E4_11', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.003)

    # 7-4 (8 tuples / 9 pcs): Side white panels, silver bolts G2(2)x2 & folding grip D1(6,7,15)
    ctx.spawn_part(step='7-4', runner='G3', part_id='2', side=0, pivot_pos=(0.0, 6.46, BZ_Z + 0.12), from_dir=(0.0, 0.0, 0.75), is_outer_armor=False, is_curved=True, bm_fn=lambda: bm_cyl(0.05, 0.05, 0.24, ax='X'), explicit_sub=1, bevel_width=0.002)
    ctx.spawn_mirrored_pair(step='7-4', runner='G2', part_id_right='2', part_id_left=None, pivot_left=(0.29, 6.96, BZ_Z), from_dir_left=(1.15, 0.0, -0.35), is_outer_armor=True, is_curved=True, chiral=False, bm_left_fn=lambda: bm_cyl(0.055, 0.055, 0.06, ax='X'), mesh_key='M_7_4_G2_2', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.002)
    ctx.spawn_part(step='7-4', runner='D2', part_id='9', side=-1, pivot_pos=(-0.29, 6.52, BZ_Z), from_dir=(-1.20, 0.0, -0.40), is_outer_armor=True, bm_fn=lambda: bm_oct(0.07, 0.96, 0.24, 0.025), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-4', runner='D2', part_id='10', side=1, pivot_pos=(0.29, 6.52, BZ_Z), from_dir=(1.20, 0.0, -0.40), is_outer_armor=True, bm_fn=lambda: bm_oct(0.07, 0.96, 0.24, 0.025), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-4', runner='D3', part_id='7', side=0, pivot_pos=(0.0, 5.56, BZ_Z - 0.14), from_dir=(0.0, -0.85, -0.85), is_outer_armor=True, bm_fn=lambda: bm_box(0.24, 0.36, 0.16), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-4', runner='D1', part_id='6', side=0, pivot_pos=(0.0, 7.28, BZ_Z + 0.26), from_dir=(0.0, 0.20, 0.95), is_outer_armor=False, bm_fn=lambda: bm_oct(0.16, 0.24, 0.14, 0.02), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='7-4', runner='D1', part_id='7', side=0, pivot_pos=(0.0, 7.22, BZ_Z + 0.36), from_dir=(0.0, 0.10, 1.05), is_outer_armor=True, bm_fn=lambda: bm_box(0.14, 0.34, 0.14), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='7-4', runner='D1', part_id='15', side=0, pivot_pos=(0.0, 7.06, BZ_Z + 0.38), from_dir=(0.0, -0.25, 1.10), is_outer_armor=True, bm_fn=lambda: bm_box(0.10, 0.38, 0.12), explicit_sub=2, bevel_width=0.004)

    # 7-5 (8 tuples / 9 pcs): Rear exhaust bell & stacked barrel drum + twin gold side clamps E4(9)x2
    ctx.spawn_part(step='7-5', runner='G1', part_id='4', side=0, pivot_pos=(0.0, 5.42, BZ_Z), from_dir=(0.0, -1.10, -0.35), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_ring(0.21, 0.14, 0.10), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-5', runner='D3', part_id='1', side=0, pivot_pos=(0.0, 5.34, BZ_Z), from_dir=(0.0, -1.20, -0.35), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_cyl(0.18, 0.23, 0.20), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-5', runner='D1', part_id='2', side=0, pivot_pos=(0.0, 7.76, BZ_Z), from_dir=(0.0, 0.65, -0.35), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_ring(0.22, 0.14, 0.24), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-5', runner='D2', part_id='12', side=0, pivot_pos=(0.0, 7.98, BZ_Z), from_dir=(0.0, 0.80, -0.35), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_cyl(0.20, 0.20, 0.28), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-5', runner='D3', part_id='5', side=0, pivot_pos=(0.0, 8.18, BZ_Z), from_dir=(0.0, 0.90, -0.35), is_outer_armor=True, bm_fn=lambda: bm_oct(0.34, 0.36, 0.34, 0.05), explicit_sub=1, bevel_width=0.005)
    ctx.spawn_part(step='7-5', runner='D2', part_id='13', side=0, pivot_pos=(0.0, 8.42, BZ_Z), from_dir=(0.0, 1.00, -0.35), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_cyl(0.19, 0.18, 0.32), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-5', runner='D3', part_id='2', side=0, pivot_pos=(0.0, 8.62, BZ_Z), from_dir=(0.0, 1.10, -0.35), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_ring(0.22, 0.13, 0.18), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_mirrored_pair(step='7-5', runner='E4', part_id_right='9', part_id_left=None, pivot_left=(0.24, 8.18, BZ_Z), from_dir_left=(1.10, 0.35, -0.45), is_outer_armor=True, chiral=False, bm_left_fn=lambda: bm_box(0.08, 0.32, 0.18), mesh_key='M_7_5_E4_9', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.003)

    # 7-6 (6 tuples / 7 pcs): Twin chamber side-clamps D1(13,1,3,10) + D2(6)x2 + top white sight D2(8)
    ctx.spawn_part(step='7-6', runner='D1', part_id='13', side=1, pivot_pos=(0.26, 8.02, BZ_Z), from_dir=(1.15, 0.25, -0.35), is_outer_armor=True, bm_fn=lambda: bm_oct(0.09, 0.68, 0.26, 0.025), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-6', runner='D1', part_id='3', side=-1, pivot_pos=(-0.26, 8.02, BZ_Z), from_dir=(-1.15, 0.25, -0.35), is_outer_armor=True, bm_fn=lambda: bm_oct(0.09, 0.68, 0.26, 0.025), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_mirrored_pair(step='7-6', runner='D2', part_id_right='6', part_id_left=None, pivot_left=(0.31, 8.02, BZ_Z), from_dir_left=(1.25, 0.25, -0.35), is_outer_armor=True, chiral=False, bm_left_fn=lambda: bm_box(0.06, 0.56, 0.18), mesh_key='M_7_6_D2_6', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.003)
    ctx.spawn_part(step='7-6', runner='D1', part_id='1', side=1, pivot_pos=(0.24, 8.48, BZ_Z), from_dir=(1.05, 0.55, -0.35), is_outer_armor=True, bm_fn=lambda: bm_box(0.10, 0.34, 0.22), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-6', runner='D1', part_id='10', side=-1, pivot_pos=(-0.24, 8.48, BZ_Z), from_dir=(-1.05, 0.55, -0.35), is_outer_armor=True, bm_fn=lambda: bm_box(0.10, 0.34, 0.22), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-6', runner='D2', part_id='8', side=0, pivot_pos=(0.0, 8.32, BZ_Z - 0.24), from_dir=(0.0, 0.55, -1.15), is_outer_armor=True, bm_fn=lambda: bm_box(0.14, 0.62, 0.14), explicit_sub=2, bevel_width=0.004)

    # 7-7 (6 tuples / 6 pcs): Telescoping White Front Barrel + Folding Hinge
    ctx.spawn_part(step='7-7', runner='D2', part_id='11', side=0, pivot_pos=(0.0, 9.08, BZ_Z), from_dir=(0.0, 1.15, -0.20), is_outer_armor=False, is_curved=True, bm_fn=lambda: bm_cyl(0.11, 0.11, 0.96), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-7', runner='D2', part_id='14', side=-1, pivot_pos=(-0.08, 9.08, BZ_Z), from_dir=(-0.85, 1.15, -0.20), is_outer_armor=True, bm_fn=lambda: bm_oct(0.12, 0.92, 0.26, 0.03), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-7', runner='D2', part_id='17', side=1, pivot_pos=(0.08, 9.08, BZ_Z), from_dir=(0.85, 1.15, -0.20), is_outer_armor=True, bm_fn=lambda: bm_oct(0.12, 0.92, 0.26, 0.03), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-7', runner='D2', part_id='18', side=0, pivot_pos=(0.0, 9.58, BZ_Z), from_dir=(0.0, 1.45, -0.20), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_ring(0.19, 0.11, 0.18), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='7-7', runner='D1', part_id='9', side=-1, pivot_pos=(-0.14, 7.64, BZ_Z + 0.16), from_dir=(-0.65, 0.25, 0.75), is_outer_armor=False, bm_fn=lambda: bm_box(0.10, 0.26, 0.16), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='7-7', runner='D1', part_id='8', side=1, pivot_pos=(0.14, 7.64, BZ_Z + 0.16), from_dir=(0.65, 0.25, 0.75), is_outer_armor=False, bm_fn=lambda: bm_box(0.10, 0.26, 0.16), explicit_sub=2, bevel_width=0.004)

    # 7-8 (4 tuples / 4 pcs): Backpack Center Hanger Latch bridging BZ_Z=-1.46 directly into Backpack Z=-1.16!
    ctx.spawn_part(step='7-8', runner='D1', part_id='18', side=0, pivot_pos=(0.0, 7.22, BZ_Z + 0.18), from_dir=(0.0, 0.15, 0.95), is_outer_armor=False, bm_fn=lambda: bm_oct(0.24, 0.36, 0.22, 0.03), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-8', runner='G3', part_id='1', side=0, pivot_pos=(0.0, 7.22, BZ_Z + 0.26), from_dir=(0.55, 0.15, 0.85), is_outer_armor=False, is_curved=True, bm_fn=lambda: bm_cyl(0.055, 0.055, 0.28, ax='X'), explicit_sub=1, bevel_width=0.002)
    ctx.spawn_part(step='7-8', runner='D1', part_id='14', side=0, pivot_pos=(0.0, 7.22, BZ_Z + 0.34), from_dir=(0.0, 0.20, 1.05), is_outer_armor=True, bm_fn=lambda: bm_box(0.26, 0.32, 0.18), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='7-8', runner='D1', part_id='11', side=0, pivot_pos=(0.0, 7.36, BZ_Z + 0.34), from_dir=(0.0, 0.45, 1.15), is_outer_armor=True, bm_fn=lambda: bm_box(0.22, 0.24, 0.16), explicit_sub=1, bevel_width=0.004)


def _build_sec08_beam_rifle(ctx: RX93BuildContext) -> None:
    """Section 8: Beam Rifle docked cleanly in Right Hand (-1.53, 4.82, +0.34), aiming forward +Z.
    Steps 8-1..8-5 (25 tuples | 26 pcs, 0 meshes on 8-6 combine)."""

    RX, RY, RZ = -1.53, 4.96, 0.92  # Receiver center forward of Right Hand grip at (-1.53, 4.82, +0.34)

    def bm_box(sx: float, sy: float, sz: float, ts: tuple[float, float] = (0.90, 0.90)) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, sx, sy, sz, top_scale=ts)
        return bm

    def bm_oct(sx: float, sy: float, sz: float, ch: float = 0.025) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, sx, sy, sz, chamfer=ch)
        return bm

    def bm_cyl(r0: float, r1: float, ln: float, ax: str = 'Z', segs: int = 12) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, r0, r1, ln, segs=segs, axis=ax)
        return bm

    def bm_ring(ro: float, ri: float, ln: float, ax: str = 'Z', segs: int = 12) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, ro, ri, ln, segs=segs, axis=ax)
        return bm

    # 8-1 (8 pcs): Receiver halves C1(2) L, C1(3) R + grip reaching directly into Right Hand (-1.53, 4.82, +0.34)!
    def bm_8_1_half() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.78, -0.14), (0.86, -0.12), (0.94, 0.14), (-0.72, 0.18)],
            -0.055, 0.055, plane='ZY', front_chamfer=0.015, back_chamfer=0.015
        )
        # Pistol grip projecting down-back into Right Hand palm
        bm_add_tapered_box(bm, 0.09, 0.34, 0.18, top_scale=(0.88, 0.88), center=(0.0, -0.22, -0.56))
        return bm

    ctx.spawn_part(step='8-1', runner='C1', part_id='2', side=1, pivot_pos=(RX + 0.05, RY, RZ), from_dir=(0.75, 0.0, 0.25), is_outer_armor=True, bm_fn=bm_8_1_half, mesh_key='M_8_1_C1_half', explicit_sub=1, bevel_width=0.005)
    ctx.spawn_part(step='8-1', runner='G3', part_id='1', side=0, pivot_pos=(RX, RY - 0.02, RZ - 0.44), from_dir=(0.55, -0.25, 0.35), is_outer_armor=False, is_curved=True, bm_fn=lambda: bm_cyl(0.04, 0.04, 0.18, ax='X'), explicit_sub=1, bevel_width=0.002)
    ctx.spawn_part(step='8-1', runner='C5', part_id='13', side=1, pivot_pos=(RX + 0.04, RY - 0.04, RZ + 0.18), from_dir=(0.65, -0.15, 0.45), is_outer_armor=False, bm_fn=lambda: bm_box(0.08, 0.18, 0.42), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='8-1', runner='C1', part_id='3', side=-1, pivot_pos=(RX - 0.05, RY, RZ), from_dir=(-0.85, 0.0, 0.25), is_outer_armor=True, bm_fn=bm_8_1_half, mesh_key='M_8_1_C1_half', explicit_sub=2, bevel_width=0.005)
    ctx.spawn_part(step='8-1', runner='C5', part_id='6', side=-1, pivot_pos=(RX - 0.04, RY + 0.02, RZ + 0.36), from_dir=(-0.75, 0.15, 0.55), is_outer_armor=False, bm_fn=lambda: bm_box(0.08, 0.16, 0.34), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='8-1', runner='G1', part_id='1', side=0, pivot_pos=(RX, RY + 0.06, RZ + 0.56), from_dir=(0.0, 0.45, 0.85), is_outer_armor=True, bm_fn=lambda: bm_box(0.10, 0.10, 0.18), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='8-1', runner='G1', part_id='37', side=0, pivot_pos=(RX, RY - 0.08, RZ + 0.52), from_dir=(0.0, -0.45, 0.85), is_outer_armor=True, bm_fn=lambda: bm_box(0.10, 0.10, 0.16), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='8-1', runner='C5', part_id='12', side=-1, pivot_pos=(RX - 0.04, RY - 0.04, RZ - 0.16), from_dir=(-0.75, -0.15, -0.45), is_outer_armor=False, bm_fn=lambda: bm_box(0.08, 0.16, 0.36), explicit_sub=2, bevel_width=0.004)

    # 8-2 (2 pcs): Stock tail locks C5(3), C5(4)
    ctx.spawn_part(step='8-2', runner='C5', part_id='3', side=-1, pivot_pos=(RX - 0.06, RY + 0.02, RZ - 0.78), from_dir=(-0.65, 0.10, -0.95), is_outer_armor=True, bm_fn=lambda: bm_oct(0.08, 0.24, 0.20, 0.02), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='8-2', runner='C5', part_id='4', side=1, pivot_pos=(RX + 0.06, RY + 0.02, RZ - 0.78), from_dir=(0.65, 0.10, -0.95), is_outer_armor=True, bm_fn=lambda: bm_oct(0.08, 0.24, 0.20, 0.02), explicit_sub=2, bevel_width=0.004)

    # 8-3 (4 pcs): Navy top spine A2(18), carry handle A7(11), gold grenade ring G1(29), bottom rail C5(16)
    ctx.spawn_part(step='8-3', runner='A2', part_id='18', side=0, pivot_pos=(RX, RY + 0.17, RZ + 0.10), from_dir=(0.0, 0.95, 0.20), is_outer_armor=True, bm_fn=lambda: bm_oct(0.14, 0.10, 1.38, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='8-3', runner='A7', part_id='11', side=0, pivot_pos=(RX, RY + 0.25, RZ - 0.18), from_dir=(0.0, 1.15, -0.15), is_outer_armor=True, bm_fn=lambda: bm_oct(0.11, 0.10, 0.56, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='8-3', runner='G1', part_id='29', side=0, pivot_pos=(RX, RY - 0.14, RZ + 0.68), from_dir=(0.0, -0.65, 0.95), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_ring(0.085, 0.052, 0.14), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='8-3', runner='C5', part_id='16', side=0, pivot_pos=(RX, RY - 0.18, RZ + 0.14), from_dir=(0.0, -0.95, 0.25), is_outer_armor=True, bm_fn=lambda: bm_box(0.12, 0.10, 0.98), explicit_sub=2, bevel_width=0.004)

    # 8-4 (4 pcs): Top scope C1(1), pin cover C5(9), symmetric long side armor plates C5(1) L, C5(2) R
    ctx.spawn_part(step='8-4', runner='C1', part_id='1', side=0, pivot_pos=(RX, RY + 0.26, RZ + 0.44), from_dir=(0.0, 1.05, 0.45), is_outer_armor=True, bm_fn=lambda: bm_oct(0.12, 0.14, 0.44, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='8-4', runner='C5', part_id='9', side=0, pivot_pos=(RX, RY + 0.20, RZ - 0.56), from_dir=(0.0, 0.95, -0.45), is_outer_armor=True, bm_fn=lambda: bm_box(0.12, 0.09, 0.22), explicit_sub=1, bevel_width=0.004)
    def bm_8_4_side_gill() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.06, 0.22, 1.24, chamfer=0.018)
        bm_add_louver_vent(bm, 0.06, 0.12, 0.44, n_slats=5, center=(0.02, 0.0, 0.14))
        return bm
    ctx.spawn_part(step='8-4', runner='C5', part_id='1', side=1, pivot_pos=(RX + 0.12, RY + 0.02, RZ + 0.18), from_dir=(0.95, 0.15, 0.25), is_outer_armor=True, bm_fn=bm_8_4_side_gill, mesh_key='M_8_4_gill', explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='8-4', runner='C5', part_id='2', side=-1, pivot_pos=(RX - 0.12, RY + 0.02, RZ + 0.18), from_dir=(-1.05, 0.15, 0.25), is_outer_armor=True, bm_fn=bm_8_4_side_gill, mesh_key='M_8_4_gill', explicit_sub=2, bevel_width=0.004)

    # 8-5 (7 tuples / 8 pcs): Dual muzzle flash suppressor, lower barrel, tail cap & twin silver vents G2(3)x2
    ctx.spawn_part(step='8-5', runner='A2', part_id='17', side=0, pivot_pos=(RX, RY + 0.05, RZ + 1.18), from_dir=(0.0, 0.10, 1.35), is_outer_armor=True, bm_fn=lambda: bm_oct(0.11, 0.14, 0.62, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='8-5', runner='C1', part_id='4', side=0, pivot_pos=(RX, RY + 0.05, RZ + 1.54), from_dir=(0.0, 0.10, 1.55), is_outer_armor=True, bm_fn=lambda: bm_oct(0.12, 0.16, 0.26, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='8-5', runner='G1', part_id='36', side=0, pivot_pos=(RX, RY + 0.05, RZ + 1.66), from_dir=(0.0, 0.10, 1.65), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_ring(0.068, 0.04, 0.10), explicit_sub=1, bevel_width=0.002)
    ctx.spawn_part(step='8-5', runner='C5', part_id='7', side=0, pivot_pos=(RX, RY - 0.12, RZ + 1.04), from_dir=(0.0, -0.25, 1.25), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_cyl(0.055, 0.05, 0.48), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='8-5', runner='A9', part_id='9', side=0, pivot_pos=(RX, RY - 0.12, RZ + 1.32), from_dir=(0.0, -0.25, 1.45), is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_ring(0.062, 0.036, 0.12), explicit_sub=1, bevel_width=0.002)
    ctx.spawn_part(step='8-5', runner='C5', part_id='8', side=0, pivot_pos=(RX, RY - 0.02, RZ - 0.90), from_dir=(0.0, 0.0, -1.15), is_outer_armor=True, bm_fn=lambda: bm_box(0.12, 0.22, 0.14), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='8-5', runner='G2', part_id='3', side=-1, pivot_pos=(RX - 0.14, RY - 0.02, RZ - 0.52), from_dir=(-0.95, 0.0, -0.55), is_outer_armor=True, bm_fn=lambda: bm_box(0.05, 0.14, 0.26), mesh_key='M_8_5_G2_3', explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='8-5', runner='G2', part_id='3', side=1, pivot_pos=(RX + 0.14, RY - 0.02, RZ - 0.52), from_dir=(0.85, 0.0, -0.55), is_outer_armor=True, bm_fn=lambda: bm_box(0.05, 0.14, 0.26), mesh_key='M_8_5_G2_3', explicit_sub=2, bevel_width=0.003)


def _build_sec09_beam_saber(ctx: RX93BuildContext) -> None:
    """Section 9: Beam Saber Hilt C5(20) + Clear Pink Translucent Blade G6(1) (9-1 | 2 tuples | 2 pcs).
    Mounted cleanly in Left Hand (+1.53, 4.82, +0.34) angled forward-downward so it clears Shield & shines in Shot 12!"""

    def bm_9_1_hilt() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.055, 0.044, 0.84, segs=12, axis='Z')
        bm_add_oct_plate(bm, 0.12, 0.12, 0.14, chamfer=0.02, center=(0.0, 0.0, 0.36))
        bm_add_annular_ring(bm, 0.072, 0.042, 0.08, segs=12, axis='Z', center=(0.0, 0.0, -0.34))
        return bm

    def bm_9_1_blade() -> bmesh.types.BMesh:
        bm = bm_new()
        # Sleek curved-edge tapered Ver.Ka energy beam blade (Clear Pink G6)
        bm_add_cylinder(bm, 0.046, 0.036, 1.30, segs=10, axis='Z', center=(0.0, 0.0, 0.65))
        bm_add_cylinder(bm, 0.036, 0.008, 0.90, segs=10, axis='Z', center=(0.0, 0.0, 1.75))
        return bm

    ctx.spawn_part(
        step='9-1', runner='C5', part_id='20', side=1,
        pivot_pos=(1.53, 4.78, 0.44), from_dir=(0.75, -0.35, 0.85),
        rot_three=(0.24, 0.12, 0.0), is_outer_armor=True, is_curved=True,
        bm_fn=bm_9_1_hilt, explicit_sub=1, bevel_width=0.003,
    )
    ctx.spawn_part(
        step='9-1', runner='G6', part_id='1', side=1,
        pivot_pos=(1.60, 4.62, 0.86), from_dir=(0.85, -0.55, 1.65),
        rot_three=(0.24, 0.12, 0.0), is_outer_armor=True, is_curved=True,
        bm_fn=bm_9_1_blade, explicit_sub=2, bevel_width=0.002,
    )


def _build_sec10_shield(ctx: RX93BuildContext) -> None:
    """Section 10: Wide Split-Wing GK Shield, Beam Cannon, 4 Missiles & Left Forearm Clamp
    (10-1..10-7 | 51 tuples | 54 pcs). Mounted onto Left Forearm (X_max=+1.867, Y=5.56, Z=+0.16)
    with outer shield face pointing outward-forward (+X / +Z) for bold silhouette & DZ-09 decal clarity!"""

    # Shield frame basis: local X = shield width (maps to world Z), local Y = shield height (maps to world Y),
    # local Z = shield normal outward (maps to world +X, rotated slightly forward by -0.24 rad around Y!).
    # Using rot_three=(0.0, +1.32, 0.0): local +Z -> world (+0.969, 0, +0.248), local +X -> world (+0.248, 0, -0.969)
    SH_POS = (2.18, 5.44, 0.18)
    SH_ROT = (0.0, 1.32, 0.0)
    COS_R = math.cos(1.32)
    SIN_R = math.sin(1.32)

    def sh_pt(lx: float, ly: float, lz: float) -> tuple[float, float, float]:
        # Transform local shield offset (lx, ly, lz) by Y-rotation SH_ROT around SH_POS
        wx = SH_POS[0] + lx * COS_R + lz * SIN_R
        wy = SH_POS[1] + ly
        wz = SH_POS[2] - lx * SIN_R + lz * COS_R
        return (wx, wy, wz)

    def sh_dir(lx: float, ly: float, lz: float) -> tuple[float, float, float]:
        wx = lx * COS_R + lz * SIN_R
        wy = ly
        wz = -lx * SIN_R + lz * COS_R
        return (wx, wy, wz)

    def bm_box(sx: float, sy: float, sz: float, ts: tuple[float, float] = (0.90, 0.90)) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, sx, sy, sz, top_scale=ts)
        return bm

    def bm_oct(sx: float, sy: float, sz: float, ch: float = 0.03) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, sx, sy, sz, chamfer=ch)
        return bm

    def bm_cyl(r0: float, r1: float, ln: float, ax: str = 'Y', segs: int = 10) -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, r0, r1, ln, segs=segs, axis=ax)
        return bm

    # 10-1 (8 pcs): Core spine C2(3), peg C4(13), post C2(1), backplate A4(14), gold lugs G1(5,21), navy ribs C4(22,23)
    def bm_10_1_spine() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.46, -1.26), (0.46, -1.26), (0.64, 0.62), (0.34, 1.30), (-0.34, 1.30), (-0.64, 0.62)],
            -0.05, 0.05, plane='XY', front_chamfer=0.02, back_chamfer=0.015
        )
        return bm

    ctx.spawn_part(step='10-1', runner='C2', part_id='3', side=1, pivot_pos=sh_pt(0.0, 0.0, 0.0), from_dir=sh_dir(0.0, 0.0, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=bm_10_1_spine, explicit_sub=1, bevel_width=0.005)
    ctx.spawn_part(step='10-1', runner='C4', part_id='13', side=1, pivot_pos=sh_pt(0.0, 0.24, -0.06), from_dir=sh_dir(0.0, 0.15, -0.85), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_oct(0.26, 0.34, 0.10, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-1', runner='C2', part_id='1', side=1, pivot_pos=sh_pt(0.0, -0.32, -0.06), from_dir=sh_dir(0.0, -0.15, -0.85), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_oct(0.24, 0.42, 0.10, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-1', runner='A4', part_id='14', side=1, pivot_pos=sh_pt(0.0, 0.0, -0.10), from_dir=sh_dir(0.0, 0.0, -1.00), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_oct(0.74, 1.88, 0.08, 0.06), explicit_sub=1, bevel_width=0.005)
    ctx.spawn_part(step='10-1', runner='G1', part_id='5', side=1, pivot_pos=sh_pt(-0.34, 0.72, 0.06), from_dir=sh_dir(-0.55, 0.35, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.14, 0.22, 0.08), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='10-1', runner='G1', part_id='21', side=1, pivot_pos=sh_pt(0.34, 0.72, 0.06), from_dir=sh_dir(0.55, 0.35, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.14, 0.22, 0.08), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='10-1', runner='C4', part_id='22', side=1, pivot_pos=sh_pt(-0.46, 0.04, 0.05), from_dir=sh_dir(-0.85, 0.0, 0.75), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.14, 1.66, 0.09), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='10-1', runner='C4', part_id='23', side=1, pivot_pos=sh_pt(0.46, 0.04, 0.05), from_dir=sh_dir(0.85, 0.0, 0.75), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.14, 1.66, 0.09), explicit_sub=2, bevel_width=0.004)

    # 10-2 (8 pcs): Top peg C4(24), white edges C2(11,10), twin navy cheek wings C3(1,2) & C3(4,3), flat white DZ-09 face C2(16)!
    ctx.spawn_part(step='10-2', runner='C4', part_id='24', side=1, pivot_pos=sh_pt(0.0, 1.24, 0.05), from_dir=sh_dir(0.0, 0.95, 0.65), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.32, 0.22, 0.10), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-2', runner='C2', part_id='11', side=1, pivot_pos=sh_pt(-0.56, 0.14, 0.06), from_dir=sh_dir(-1.05, 0.10, 0.75), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_oct(0.18, 1.56, 0.09, 0.03), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-2', runner='C2', part_id='10', side=1, pivot_pos=sh_pt(0.56, 0.14, 0.06), from_dir=sh_dir(1.05, 0.10, 0.75), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_oct(0.18, 1.56, 0.09, 0.03), explicit_sub=1, bevel_width=0.004)

    def bm_10_2_navy_wing() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.26, -0.52), (0.26, -0.44), (0.24, 0.48), (-0.22, 0.54)],
            -0.04, 0.06, plane='XY', front_chamfer=0.022, back_chamfer=0.01
        )
        return bm

    ctx.spawn_part(step='10-2', runner='C3', part_id='1', side=1, pivot_pos=sh_pt(-0.34, 0.42, 0.10), from_dir=sh_dir(-0.75, 0.25, 1.05), rot_three=SH_ROT, is_outer_armor=True, bm_fn=bm_10_2_navy_wing, mesh_key='M_10_2_C3_wing', explicit_sub=2, bevel_width=0.005)
    ctx.spawn_part(step='10-2', runner='C3', part_id='2', side=1, pivot_pos=sh_pt(-0.30, -0.54, 0.10), from_dir=sh_dir(-0.75, -0.35, 1.05), rot_three=SH_ROT, is_outer_armor=True, bm_fn=bm_10_2_navy_wing, mesh_key='M_10_2_C3_wing', explicit_sub=2, bevel_width=0.005)
    ctx.spawn_part(step='10-2', runner='C3', part_id='4', side=1, pivot_pos=sh_pt(0.34, 0.42, 0.10), from_dir=sh_dir(0.75, 0.25, 1.05), rot_three=SH_ROT, is_outer_armor=True, bm_fn=bm_10_2_navy_wing, mesh_key='M_10_2_C3_wing', explicit_sub=3, bevel_width=0.005)
    ctx.spawn_part(step='10-2', runner='C3', part_id='3', side=1, pivot_pos=sh_pt(0.30, -0.54, 0.10), from_dir=sh_dir(0.75, -0.35, 1.05), rot_three=SH_ROT, is_outer_armor=True, bm_fn=bm_10_2_navy_wing, mesh_key='M_10_2_C3_wing', explicit_sub=3, bevel_width=0.005)

    def bm_10_2_c2_16_face() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.38, -0.68), (0.38, -0.68), (0.46, 0.24), (0.26, 0.72), (-0.26, 0.72), (-0.46, 0.24)],
            -0.04, 0.08, plane='XY', front_chamfer=0.028, back_chamfer=0.01
        )
        return bm

    ctx.spawn_part(step='10-2', runner='C2', part_id='16', side=1, pivot_pos=sh_pt(0.0, 0.24, 0.14), from_dir=sh_dir(0.0, 0.20, 1.25), rot_three=SH_ROT, is_outer_armor=True, bm_fn=bm_10_2_c2_16_face, explicit_sub=3, bevel_width=0.005)

    # 10-3 (7 pcs): Dual-tone outer wing rails C3(5)+C2(13), C3(6)+C2(12), white edge lips C2(17,18) & top crown C5(5)
    ctx.spawn_part(step='10-3', runner='C3', part_id='5', side=1, pivot_pos=sh_pt(-0.68, 0.44, 0.08), from_dir=sh_dir(-1.15, 0.35, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_oct(0.16, 0.96, 0.10, 0.03), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-3', runner='C2', part_id='13', side=1, pivot_pos=sh_pt(-0.74, 0.44, 0.12), from_dir=sh_dir(-1.25, 0.35, 0.95), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_oct(0.12, 0.88, 0.08, 0.025), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-3', runner='C3', part_id='6', side=1, pivot_pos=sh_pt(0.68, 0.44, 0.08), from_dir=sh_dir(1.15, 0.35, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_oct(0.16, 0.96, 0.10, 0.03), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-3', runner='C2', part_id='12', side=1, pivot_pos=sh_pt(0.74, 0.44, 0.12), from_dir=sh_dir(1.25, 0.35, 0.95), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_oct(0.12, 0.88, 0.08, 0.025), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-3', runner='C2', part_id='17', side=1, pivot_pos=sh_pt(-0.56, -0.78, 0.10), from_dir=sh_dir(-1.05, -0.55, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.18, 0.72, 0.09), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='10-3', runner='C2', part_id='18', side=1, pivot_pos=sh_pt(0.56, -0.78, 0.10), from_dir=sh_dir(1.05, -0.55, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.18, 0.72, 0.09), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='10-3', runner='C5', part_id='5', side=1, pivot_pos=sh_pt(0.0, 1.38, 0.10), from_dir=sh_dir(0.0, 1.15, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.42, 0.28, 0.12, (0.72, 0.72)), explicit_sub=3, bevel_width=0.005)

    # 10-4 (9 pcs): Shield Top Beam Cannon & Rear Spine Truss
    ctx.spawn_part(step='10-4', runner='C5', part_id='15', side=1, pivot_pos=sh_pt(0.0, 1.14, -0.02), from_dir=sh_dir(0.0, 0.95, 0.35), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_oct(0.24, 0.44, 0.14, 0.025), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-4', runner='C5', part_id='22', side=1, pivot_pos=sh_pt(0.0, 1.36, -0.02), from_dir=sh_dir(0.0, 1.15, 0.35), rot_three=SH_ROT, is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_cyl(0.068, 0.056, 0.42), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='10-4', runner='G1', part_id='30', side=1, pivot_pos=sh_pt(0.0, 1.54, 0.00), from_dir=sh_dir(0.0, 1.35, 0.45), rot_three=SH_ROT, is_outer_armor=True, is_curved=True, bm_fn=lambda: bm_cyl(0.072, 0.060, 0.14), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='10-4', runner='C2', part_id='4', side=1, pivot_pos=sh_pt(0.0, 1.24, 0.06), from_dir=sh_dir(0.0, 1.05, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.28, 0.32, 0.10), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-4', runner='C5', part_id='17', side=1, pivot_pos=sh_pt(0.0, 1.48, 0.06), from_dir=sh_dir(0.0, 1.25, 0.95), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.18, 0.24, 0.10), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='10-4', runner='G1', part_id='33', side=1, pivot_pos=sh_pt(0.0, 1.62, 0.06), from_dir=sh_dir(0.0, 1.45, 0.95), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.12, 0.14, 0.08), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='10-4', runner='G1', part_id='25', side=1, pivot_pos=sh_pt(0.0, -0.78, -0.14), from_dir=sh_dir(0.0, -0.55, -0.95), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.22, 0.16, 0.08), explicit_sub=3, bevel_width=0.003)
    ctx.spawn_part(step='10-4', runner='C2', part_id='14', side=1, pivot_pos=sh_pt(0.0, -0.16, -0.15), from_dir=sh_dir(0.0, -0.15, -1.05), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_box(0.22, 1.46, 0.09), explicit_sub=3, bevel_width=0.004)
    ctx.spawn_part(step='10-4', runner='C4', part_id='26', side=1, pivot_pos=sh_pt(0.0, -0.92, -0.12), from_dir=sh_dir(0.0, -0.75, -1.05), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_oct(0.48, 0.56, 0.10, 0.04), explicit_sub=3, bevel_width=0.004)

    # 10-5 (11 pcs): Rear truss, twin emerald sensors G5(2,3) & twin white lower fangs C2(9,8)
    ctx.spawn_part(step='10-5', runner='C5', part_id='24', side=1, pivot_pos=sh_pt(-0.26, 0.62, -0.14), from_dir=sh_dir(-0.55, 0.35, -0.95), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_box(0.14, 0.52, 0.08), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='10-5', runner='C5', part_id='25', side=1, pivot_pos=sh_pt(0.26, 0.62, -0.14), from_dir=sh_dir(0.55, 0.35, -0.95), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_box(0.14, 0.52, 0.08), explicit_sub=1, bevel_width=0.003)
    ctx.spawn_part(step='10-5', runner='C2', part_id='7', side=1, pivot_pos=sh_pt(-0.34, -0.86, 0.12), from_dir=sh_dir(-0.65, -0.65, 1.05), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_oct(0.28, 0.58, 0.09, 0.03), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-5', runner='C2', part_id='6', side=1, pivot_pos=sh_pt(0.34, -0.86, 0.12), from_dir=sh_dir(0.65, -0.65, 1.05), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_oct(0.28, 0.58, 0.09, 0.03), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-5', runner='C2', part_id='5', side=1, pivot_pos=sh_pt(0.0, -1.04, 0.12), from_dir=sh_dir(0.0, -0.85, 1.05), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.34, 0.38, 0.10), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='10-5', runner='C4', part_id='18', side=1, pivot_pos=sh_pt(-0.42, -0.34, -0.14), from_dir=sh_dir(-0.75, -0.20, -1.00), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_box(0.12, 0.92, 0.09), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='10-5', runner='C4', part_id='21', side=1, pivot_pos=sh_pt(0.42, -0.34, -0.14), from_dir=sh_dir(0.75, -0.20, -1.00), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_box(0.12, 0.92, 0.09), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='10-5', runner='G5', part_id='2', side=1, pivot_pos=sh_pt(-0.24, -1.16, 0.06), from_dir=sh_dir(-0.45, -0.95, 0.75), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.12, 0.24, 0.08), explicit_sub=3, bevel_width=0.003)
    ctx.spawn_part(step='10-5', runner='G5', part_id='3', side=1, pivot_pos=sh_pt(0.24, -1.16, 0.06), from_dir=sh_dir(0.45, -0.95, 0.75), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.12, 0.24, 0.08), explicit_sub=3, bevel_width=0.003)
    ctx.spawn_part(step='10-5', runner='C2', part_id='9', side=1, pivot_pos=sh_pt(-0.34, -1.36, 0.08), from_dir=sh_dir(-0.55, -1.25, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.22, 0.44, 0.10, (0.65, 0.72)), explicit_sub=3, bevel_width=0.004)
    ctx.spawn_part(step='10-5', runner='C2', part_id='8', side=1, pivot_pos=sh_pt(0.34, -1.36, 0.08), from_dir=sh_dir(0.55, -1.25, 0.85), rot_three=SH_ROT, is_outer_armor=True, bm_fn=lambda: bm_box(0.22, 0.44, 0.10, (0.65, 0.72)), explicit_sub=3, bevel_width=0.004)

    # 10-6 (3 tuples / 6 pcs): 4 Emerald Anti-Ship Missiles G5(9)x4 + Rack C2(2) + Tail Lock C2(15)
    ctx.spawn_part(step='10-6', runner='C2', part_id='2', side=1, pivot_pos=sh_pt(0.0, -0.78, -0.18), from_dir=sh_dir(0.0, -0.45, -1.15), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_oct(0.46, 0.44, 0.12, 0.03), explicit_sub=1, bevel_width=0.004)
    def bm_10_6_missile() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.048, 0.048, 0.42, segs=10, axis='Y')
        bm_add_cylinder(bm, 0.048, 0.012, 0.16, segs=10, axis='Y', center=(0.0, -0.28, 0.0))
        return bm
    for mx in (-0.18, -0.06, 0.06, 0.18):
        ctx.spawn_part(step='10-6', runner='G5', part_id='9', side=1, pivot_pos=sh_pt(mx, -0.82, -0.22), from_dir=sh_dir(mx * 2.0, -0.75, -1.25), rot_three=SH_ROT, is_outer_armor=True, is_curved=True, bm_fn=bm_10_6_missile, mesh_key='M_10_6_G5_9', explicit_sub=1, bevel_width=0.002)
    ctx.spawn_part(step='10-6', runner='C2', part_id='15', side=1, pivot_pos=sh_pt(0.0, -0.58, -0.22), from_dir=sh_dir(0.0, -0.25, -1.30), rot_three=SH_ROT, is_outer_armor=False, bm_fn=lambda: bm_box(0.44, 0.14, 0.10), explicit_sub=1, bevel_width=0.004)

    # 10-7 (5 pcs): Articulated Left Forearm Shield Clamp bridging SH_POS (2.18) directly into Forearm_L (X=1.84)!
    ctx.spawn_part(step='10-7', runner='G4', part_id='6', side=1, pivot_pos=(2.08, 5.52, 0.16), from_dir=(0.75, 0.0, 0.15), is_outer_armor=False, is_curved=True, bm_fn=lambda: bm_cyl(0.065, 0.065, 0.16, ax='X'), explicit_sub=1, bevel_width=0.002)
    ctx.spawn_part(step='10-7', runner='G3', part_id='12', side=1, pivot_pos=(2.02, 5.52, 0.16), from_dir=(0.65, 0.15, 0.15), is_outer_armor=False, bm_fn=lambda: bm_oct(0.16, 0.24, 0.18, 0.025), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-7', runner='G3', part_id='11', side=1, pivot_pos=(1.94, 5.52, 0.16), from_dir=(0.55, -0.15, 0.15), is_outer_armor=False, bm_fn=lambda: bm_oct(0.16, 0.24, 0.18, 0.025), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='10-7', runner='G4', part_id='8', side=1, pivot_pos=(1.88, 5.52, 0.16), from_dir=(0.45, 0.0, 0.25), is_outer_armor=False, is_curved=True, bm_fn=lambda: bm_cyl(0.055, 0.055, 0.16, ax='X'), explicit_sub=1, bevel_width=0.002)
    ctx.spawn_part(step='10-7', runner='G3', part_id='10', side=1, pivot_pos=(1.78, 5.52, 0.16), from_dir=(0.35, 0.0, 0.35), is_outer_armor=False, bm_fn=lambda: bm_oct(0.18, 0.34, 0.26, 0.03), explicit_sub=1, bevel_width=0.004)


def build_sec06_10_backpack_weapons_shield(ctx: RX93BuildContext) -> None:
    """Build Sections 6, 7, 8, 9, 10 (184 tuples, 212 pieces, 0 meshes on 8-6 combine)."""
    _build_sec06_backpack(ctx)
    _build_sec07_bazooka(ctx)
    _build_sec08_beam_rifle(ctx)
    _build_sec09_beam_saber(ctx)
    _build_sec10_shield(ctx)
