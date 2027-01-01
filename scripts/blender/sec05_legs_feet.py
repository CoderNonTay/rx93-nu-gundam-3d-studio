#!/usr/bin/env python3
"""
Blender Hard-Surface GK Sculpt Builder — Section 5: Legs, Knees, Flared Calves & Boots
Steps 5-1 .. 5-14 | 13 Physical Steps + 1 Pure Combine Step (5-14) | 76 Tuples | 160 Pieces.

Seated Three.js Y-up anchor contract (matching R7-M1 Sec 1-3 & Sec 4):
  - 5-2 hip drum locks directly onto 4-2 G4(11) hip axle at (±0.64, +4.92, 0.00).
  - Heroic Ver.Ka / Fortune Meow A-stance:
      Hip   : (±0.74, +4.92,  0.00)
      Knee  : (±0.88, +3.12, +0.05)
      Ankle : (±1.04, +0.86, -0.02)
      Boot  : (±1.08,  0.00..0.76, +0.08) — toe & heel soles strictly seated flat on Y = 0.000!
  - Accurate GK palette: Off-white B1 / Cool-gray B2 / Inner gunmetal B3 / Deep navy-slate B4 /
    Golden yellow E5 & G1 / Metallic silver G2 / Emerald Psycho G5 / Rubber-dark G4. Zero red on boots.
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


def _build_knees_and_thighs(ctx: RX93BuildContext) -> None:
    """Steps 5-1 (8 pcs), 5-2 (20 pcs), 5-3 (18 pcs) = 46 pcs."""

    # =========================================================================
    # STEP 5-1 (4 tuples / 8 pcs): Heavy Double-Joint Knee Core (x2)
    # sub=1: B3(13)x2, B3(2)x2, B3(12)x2 | sub=2: B2(2)x2
    # =========================================================================
    def bm_5_1_cheek_inner() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.14, -0.28), (0.16, -0.24), (0.18, 0.24), (-0.12, 0.28)],
            -0.055, 0.055, plane='ZY', front_chamfer=0.014, back_chamfer=0.014
        )
        bm_add_cylinder(bm, 0.11, 0.11, 0.13, segs=12, axis='X', center=(0.0, 0.16, 0.0))
        bm_add_cylinder(bm, 0.11, 0.11, 0.13, segs=12, axis='X', center=(0.0, -0.16, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-1', runner='B3', part_id_right='13', part_id_left=None,
        pivot_left=(0.76, 3.12, 0.04), from_dir_left=(-0.65, 0.0, 0.25),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_1_cheek_inner,
        mesh_key='M_5_1_B3_13', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    def bm_5_1_link_bar() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.16, 0.44, 0.18, chamfer=0.025)
        bm_add_cylinder(bm, 0.075, 0.075, 0.24, segs=12, axis='X', center=(0.0, 0.16, 0.0))
        bm_add_cylinder(bm, 0.075, 0.075, 0.24, segs=12, axis='X', center=(0.0, -0.16, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-1', runner='B3', part_id_right='2', part_id_left=None,
        pivot_left=(0.88, 3.12, 0.04), from_dir_left=(0.0, 0.0, 0.75),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_1_link_bar,
        mesh_key='M_5_1_B3_2', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    def bm_5_1_cheek_outer() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.15, -0.28), (0.16, -0.24), (0.18, 0.24), (-0.13, 0.28)],
            -0.055, 0.055, plane='ZY', front_chamfer=0.014, back_chamfer=0.014
        )
        bm_add_cylinder(bm, 0.105, 0.105, 0.13, segs=12, axis='X', center=(0.0, 0.16, 0.0))
        bm_add_cylinder(bm, 0.105, 0.105, 0.13, segs=12, axis='X', center=(0.0, -0.16, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-1', runner='B3', part_id_right='12', part_id_left=None,
        pivot_left=(1.00, 3.12, 0.04), from_dir_left=(0.75, 0.0, 0.25),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_1_cheek_outer,
        mesh_key='M_5_1_B3_12', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    def bm_5_1_knee_lock_disc() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.13, 0.055, 0.06, segs=12, axis='X')
        bm_add_cylinder(bm, 0.07, 0.07, 0.08, segs=12, axis='X')
        return bm

    ctx.spawn_mirrored_pair(
        step='5-1', runner='B2', part_id_right='2', part_id_left=None,
        pivot_left=(1.07, 3.12, 0.04), from_dir_left=(0.95, 0.0, 0.0),
        is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_1_knee_lock_disc,
        mesh_key='M_5_1_B2_2', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.003,
    )

    # =========================================================================
    # STEP 5-2 (9 tuples / 20 pcs): Hip Drum & Psycho Piston Thigh Core (x2)
    # sub=1: B2(19)x4, B1(16)x2, B1(20)x2, B1(15)x2
    # sub=2: G5(7)x2, B2(3)x2
    # sub=3: B1(3)x2, G5(8)x2, B1(4)x2
    # =========================================================================
    def bm_5_2_drum_core() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.16, 0.16, 0.34, segs=12, axis='X')
        bm_add_oct_plate(bm, 0.24, 0.34, 0.26, chamfer=0.03, center=(0.06, -0.14, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-2', runner='B1', part_id_right='20', part_id_left=None,
        pivot_left=(0.74, 4.92, 0.00), from_dir_left=(0.0, 0.65, 0.45),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_2_drum_core,
        mesh_key='M_5_2_B1_20', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    def bm_5_2_drum_cheek() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.28, 0.34, 0.10, chamfer=0.035)
        bm_add_cylinder(bm, 0.12, 0.12, 0.12, segs=12, axis='Z')
        return bm

    ctx.spawn_mirrored_pair(
        step='5-2', runner='B1', part_id_right='16', part_id_left=None,
        pivot_left=(0.74, 4.92, 0.14), from_dir_left=(0.25, 0.35, 0.85),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_2_drum_cheek,
        mesh_key='M_5_2_B1_16', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )
    ctx.spawn_mirrored_pair(
        step='5-2', runner='B1', part_id_right='15', part_id_left=None,
        pivot_left=(0.74, 4.92, -0.14), from_dir_left=(0.25, 0.35, -0.85),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_2_drum_cheek,
        mesh_key='M_5_2_B1_15', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    # B2(19) qty=4 (2 rings per hip drum: inner + outer ends)
    def bm_5_2_hip_ring() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.14, 0.08, 0.07, segs=12, axis='X')
        return bm

    for dx, fx in ((-0.14, -0.65), (0.14, 0.75)):
        ctx.spawn_mirrored_pair(
            step='5-2', runner='B2', part_id_right='19', part_id_left=None,
            pivot_left=(0.74 + dx, 4.92, 0.00), from_dir_left=(fx, 0.25, 0.0),
            is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_2_hip_ring,
            mesh_key='M_5_2_B2_19', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.003,
        )

    # sub=2: G5(7) emerald piston sleeve + B2(3) slide rod
    def bm_5_2_psycho_piston() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.13, 0.72, 0.13, chamfer=0.022)
        bm_add_tapered_box(bm, 0.16, 0.18, 0.16, top_scale=(0.90, 0.90), center=(0.0, 0.24, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-2', runner='G5', part_id_right='7', part_id_left=None,
        pivot_left=(0.81, 4.18, 0.12), from_dir_left=(0.30, 0.25, 0.95),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_2_psycho_piston,
        mesh_key='M_5_2_G5_7', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.004,
    )

    def bm_5_2_slide_rod() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.042, 0.042, 0.78, segs=10, axis='Y')
        bm_add_oct_plate(bm, 0.10, 0.14, 0.10, chamfer=0.015, center=(0.0, -0.34, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-2', runner='B2', part_id_right='3', part_id_left=None,
        pivot_left=(0.83, 3.84, 0.12), from_dir_left=(0.25, -0.65, 0.65),
        is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_2_slide_rod,
        mesh_key='M_5_2_B2_3', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.003,
    )

    # sub=3: B1(3) inner thigh core shell, G5(8) rear psycho bar, B1(4) outer thigh core shell
    def bm_5_2_thigh_core_half() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.22, 1.56, 0.44, top_scale=(1.12, 1.14))
        bm_add_oct_plate(bm, 0.24, 0.34, 0.38, chamfer=0.04, center=(0.0, 0.68, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-2', runner='B1', part_id_right='3', part_id_left=None,
        pivot_left=(0.74, 4.06, 0.02), from_dir_left=(-0.75, 0.0, 0.20),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_2_thigh_core_half,
        mesh_key='M_5_2_B1_3', explicit_sub_right=3, explicit_sub_left=3,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.005,
    )

    def bm_5_2_psycho_bar() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.14, 1.18, 0.12, chamfer=0.02)
        return bm

    ctx.spawn_mirrored_pair(
        step='5-2', runner='G5', part_id_right='8', part_id_left=None,
        pivot_left=(0.82, 4.08, -0.14), from_dir_left=(0.20, 0.0, -0.95),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_2_psycho_bar,
        mesh_key='M_5_2_G5_8', explicit_sub_right=3, explicit_sub_left=3,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.004,
    )

    ctx.spawn_mirrored_pair(
        step='5-2', runner='B1', part_id_right='4', part_id_left=None,
        pivot_left=(0.92, 4.06, 0.02), from_dir_left=(0.85, 0.0, 0.20),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_2_thigh_core_half,
        mesh_key='M_5_2_B1_4', explicit_sub_right=3, explicit_sub_left=3,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.005,
    )

    # =========================================================================
    # STEP 5-3 (9 tuples / 18 pcs): 4-Face Thigh Armor & 5-Layer Knee Spire (x2)
    # sub=1: B2(11)x2 (front), B2(14)x2 (outer), B2(13)x2 (inner), B2(10)x2 (rear)
    # sub=2: G2(18)x2, B3(8)x2, B2(16)x2, B4(5)x2, B2(4)x2
    # =========================================================================
    def bm_5_3_thigh_front() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.22, -0.78), (0.22, -0.78), (0.26, 0.72), (0.12, 0.84), (-0.12, 0.84), (-0.26, 0.72)],
            -0.08, 0.11, plane='XY', front_chamfer=0.032, back_chamfer=0.015
        )
        # Sculpted Ver.Ka sliding upper-thigh step ridge
        bm_add_tapered_box(bm, 0.34, 0.54, 0.08, top_scale=(0.85, 0.70), center=(0.0, 0.34, 0.11))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-3', runner='B2', part_id_right='11', part_id_left=None,
        pivot_left=(0.82, 4.10, 0.30), from_dir_left=(0.15, 0.20, 1.05),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_3_thigh_front,
        mesh_key='M_5_3_B2_11', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.006,
    )

    def bm_5_3_thigh_side() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.25, -0.72), (0.24, -0.74), (0.28, 0.70), (-0.26, 0.74)],
            -0.08, 0.09, plane='ZY', front_chamfer=0.025, back_chamfer=0.014
        )
        bm_add_oct_plate(bm, 0.08, 0.62, 0.30, chamfer=0.02, center=(0.08, 0.06, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-3', runner='B2', part_id_right='14', part_id_left=None,
        pivot_left=(1.08, 4.08, 0.02), from_dir_left=(1.05, 0.15, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_3_thigh_side,
        mesh_key='M_5_3_B2_14', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.006,
    )
    ctx.spawn_mirrored_pair(
        step='5-3', runner='B2', part_id_right='13', part_id_left=None,
        pivot_left=(0.56, 4.08, 0.02), from_dir_left=(-0.95, 0.15, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_3_thigh_side,
        mesh_key='M_5_3_B2_13', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.006,
    )

    def bm_5_3_thigh_rear() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.22, -0.74), (0.22, -0.74), (0.26, 0.72), (-0.26, 0.72)],
            -0.09, 0.08, plane='XY', front_chamfer=0.022, back_chamfer=0.028
        )
        bm_add_louver_vent(bm, 0.24, 0.22, 0.07, n_slats=3, center=(0.0, -0.22, -0.09))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-3', runner='B2', part_id_right='10', part_id_left=None,
        pivot_left=(0.82, 4.08, -0.26), from_dir_left=(0.15, 0.15, -1.05),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_3_thigh_rear,
        mesh_key='M_5_3_B2_10', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.006,
    )

    # sub=2: 5-layer sliding GK knee spire (G2(18) vent, B3(8) frame, B2(16) outer hood, B4(5) navy trim, B2(4) apex cap)
    def bm_5_3_knee_vent() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.20, 0.18, 0.08, n_slats=3)
        return bm

    ctx.spawn_mirrored_pair(
        step='5-3', runner='G2', part_id_right='18', part_id_left=None,
        pivot_left=(0.88, 3.30, 0.28), from_dir_left=(0.0, 0.20, 0.85),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_3_knee_vent,
        mesh_key='M_5_3_G2_18', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.004,
    )

    def bm_5_3_knee_frame() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.34, 0.44, 0.18, top_scale=(0.86, 0.84))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-3', runner='B3', part_id_right='8', part_id_left=None,
        pivot_left=(0.88, 3.24, 0.24), from_dir_left=(0.0, 0.25, 0.95),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_3_knee_frame,
        mesh_key='M_5_3_B3_8', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.005,
    )

    def bm_5_3_knee_hood() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.20, -0.24), (0.20, -0.24), (0.16, 0.26), (0.0, 0.36), (-0.16, 0.26)],
            -0.08, 0.11, plane='XY', front_chamfer=0.032, back_chamfer=0.015
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-3', runner='B2', part_id_right='16', part_id_left=None,
        pivot_left=(0.88, 3.24, 0.36), from_dir_left=(0.0, 0.30, 1.15),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_3_knee_hood,
        mesh_key='M_5_3_B2_16', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.006,
    )

    def bm_5_3_knee_navy_trim() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.15, -0.18), (0.15, -0.18), (0.12, 0.20), (0.0, 0.28), (-0.12, 0.20)],
            -0.04, 0.06, plane='XY', front_chamfer=0.018, back_chamfer=0.01
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-3', runner='B4', part_id_right='5', part_id_left=None,
        pivot_left=(0.88, 3.30, 0.44), from_dir_left=(0.0, 0.40, 1.25),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_3_knee_navy_trim,
        mesh_key='M_5_3_B4_5', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.005,
    )

    def bm_5_3_knee_apex() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.16, 0.22, 0.09, top_scale=(0.60, 0.65))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-3', runner='B2', part_id_right='4', part_id_left=None,
        pivot_left=(0.88, 3.44, 0.46), from_dir_left=(0.0, 0.65, 1.20),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_3_knee_apex,
        mesh_key='M_5_3_B2_4', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.004,
    )


def _build_shanks_and_calves(ctx: RX93BuildContext) -> None:
    """Steps 5-4 (10 pcs), 5-5 (14 pcs), 5-6 (18 pcs), 5-7 (12 pcs), 5-8 (16 pcs), 5-9 (6 pcs) = 76 pcs."""

    # =========================================================================
    # STEP 5-4 (5 tuples / 10 pcs): Inner Shank Frame, Piston & Rear Knee Hatch (x2)
    # sub=1: B4(6)x2, G2(18)x2, B2(12)x2 | sub=2: B3(9)x2, G2(16)x2
    # =========================================================================
    def bm_5_4_rear_hatch_base() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.34, 0.42, 0.16, top_scale=(0.88, 0.85))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-4', runner='B4', part_id_right='6', part_id_left=None,
        pivot_left=(0.90, 2.98, -0.26), from_dir_left=(0.0, 0.15, -0.95),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_4_rear_hatch_base,
        mesh_key='M_5_4_B4_6', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    def bm_5_4_rear_vent() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.18, 0.16, 0.07, n_slats=3)
        return bm

    ctx.spawn_mirrored_pair(
        step='5-4', runner='G2', part_id_right='18', part_id_left=None,
        pivot_left=(0.90, 2.98, -0.35), from_dir_left=(0.0, 0.0, -1.05),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_4_rear_vent,
        mesh_key='M_5_4_G2_18', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.004,
    )

    def bm_5_4_rear_cap() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.30, 0.30, 0.09, chamfer=0.03)
        return bm

    ctx.spawn_mirrored_pair(
        step='5-4', runner='B2', part_id_right='12', part_id_left=None,
        pivot_left=(0.90, 2.94, -0.40), from_dir_left=(0.0, -0.15, -1.15),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_4_rear_cap,
        mesh_key='M_5_4_B2_12', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    def bm_5_4_shank_frame_half() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.22, 2.04, 0.48, top_scale=(0.94, 0.88))
        # Ankle clevis lug at bottom
        bm_add_oct_plate(bm, 0.24, 0.28, 0.36, chamfer=0.03, center=(0.0, -0.94, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-4', runner='B3', part_id_right='9', part_id_left=None,
        pivot_left=(0.86, 1.98, 0.00), from_dir_left=(-0.85, 0.0, 0.0),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_4_shank_frame_half,
        mesh_key='M_5_4_B3_9', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, 0.0, -0.06), bevel_width=0.005,
    )

    def bm_5_4_hydraulic_piston() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.055, 0.055, 0.64, segs=10, axis='Y', center=(0.0, 0.24, 0.0))
        bm_add_cylinder(bm, 0.035, 0.035, 0.72, segs=10, axis='Y', center=(0.0, -0.28, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-4', runner='G2', part_id_right='16', part_id_left=None,
        pivot_left=(0.96, 1.98, -0.22), from_dir_left=(0.25, 0.0, -0.90),
        is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_4_hydraulic_piston,
        mesh_key='M_5_4_G2_16', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, 0.0, -0.06), bevel_width=0.003,
    )

    # =========================================================================
    # STEP 5-5 (7 tuples / 14 pcs): Rear Calf Thruster Block & Outer Frame Closure (x2)
    # sub=1: B3(7)x2, G2(5)x2, G2(19)x2
    # sub=2: G2(15)x2, B4(2)x2, G2(17)x2, B3(10)x2
    # =========================================================================
    def bm_5_5_thruster_housing() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.36, 0.64, 0.28, top_scale=(0.86, 0.78))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-5', runner='B3', part_id_right='7', part_id_left=None,
        pivot_left=(0.97, 1.96, -0.34), from_dir_left=(0.0, 0.0, -1.00),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_5_thruster_housing,
        mesh_key='M_5_5_B3_7', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    def bm_5_5_vernier_nozzle() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_hollow_vernier_bell(bm, r_base=0.055, r_mouth=0.095, length=0.16, wall_t=0.016, segs=12, axis='-Y')
        return bm

    ctx.spawn_mirrored_pair(
        step='5-5', runner='G2', part_id_right='5', part_id_left=None,
        pivot_left=(0.97, 2.08, -0.46), from_dir_left=(0.0, -0.35, -1.15),
        is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_5_vernier_nozzle,
        mesh_key='M_5_5_G2_5', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.55, 0.0, 0.0), bevel_width=0.003,
    )
    ctx.spawn_mirrored_pair(
        step='5-5', runner='G2', part_id_right='19', part_id_left=None,
        pivot_left=(0.97, 1.80, -0.46), from_dir_left=(0.0, -0.45, -1.15),
        is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_5_vernier_nozzle,
        mesh_key='M_5_5_G2_19', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.55, 0.0, 0.0), bevel_width=0.003,
    )

    # sub=2: G2(15) + B4(2) front shin piston block, G2(17) front rod, B3(10) outer frame closure
    def bm_5_5_front_insert() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.22, 0.34, 0.12, chamfer=0.025)
        return bm

    ctx.spawn_mirrored_pair(
        step='5-5', runner='G2', part_id_right='15', part_id_left=None,
        pivot_left=(0.96, 2.34, 0.200), from_dir_left=(0.0, 0.15, 0.90),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_5_front_insert,
        mesh_key='M_5_5_G2_15', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.004,
    )

    def bm_5_5_b4_2_sleeve() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.26, 0.42, 0.14, top_scale=(0.90, 0.86))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-5', runner='B4', part_id_right='2', part_id_left=None,
        pivot_left=(0.96, 2.34, 0.275), from_dir_left=(0.0, 0.20, 1.00),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_5_b4_2_sleeve,
        mesh_key='M_5_5_B4_2', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.005,
    )

    def bm_5_5_front_rod() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.04, 0.04, 0.88, segs=10, axis='Y')
        return bm

    ctx.spawn_mirrored_pair(
        step='5-5', runner='G2', part_id_right='17', part_id_left=None,
        pivot_left=(0.97, 1.62, 0.22), from_dir_left=(0.0, -0.25, 0.95),
        is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_5_front_rod,
        mesh_key='M_5_5_G2_17', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, 0.0, -0.06), bevel_width=0.003,
    )

    ctx.spawn_mirrored_pair(
        step='5-5', runner='B3', part_id_right='10', part_id_left=None,
        pivot_left=(1.06, 1.98, 0.00), from_dir_left=(0.95, 0.0, 0.0),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_4_shank_frame_half,
        mesh_key='M_5_5_B3_10', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, 0.0, -0.06), bevel_width=0.005,
    )

    # =========================================================================
    # STEP 5-6 (7 tuples / 18 pcs): Navy Knee Cheek Cowls & Side Joint Discs (x2)
    # sub=1: B4(13)x2 (outer), B4(12)x2 (inner)
    # sub=2: A6(1)x4, B2(1)x4, G2(10)x2, G2(11)x2, B2(21)x2
    # =========================================================================
    def bm_5_6_knee_cheek_cowl() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.24, -0.34), (0.26, -0.26), (0.28, 0.30), (0.04, 0.42), (-0.22, 0.32)],
            -0.07, 0.09, plane='ZY', front_chamfer=0.028, back_chamfer=0.014
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-6', runner='B4', part_id_right='13', part_id_left=None,
        pivot_left=(1.19, 2.74, -0.02), from_dir_left=(1.05, 0.15, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_6_knee_cheek_cowl,
        mesh_key='M_5_6_B4_13', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.006,
    )
    ctx.spawn_mirrored_pair(
        step='5-6', runner='B4', part_id_right='12', part_id_left=None,
        pivot_left=(0.71, 2.74, -0.02), from_dir_left=(-0.95, 0.15, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_6_knee_cheek_cowl,
        mesh_key='M_5_6_B4_12', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.006,
    )

    # sub=2: A6(1)x4 & B2(1)x4 (2 side rotor discs per leg: outer + inner ankle/knee rotors)
    def bm_5_6_rotor_base() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.135, 0.135, 0.06, segs=12, axis='X')
        return bm

    def bm_5_6_rotor_cap() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.145, 0.065, 0.055, segs=12, axis='X')
        return bm

    for px, fx, y_pos in ((1.22, 1.05, 1.08), (0.76, -0.95, 1.08)):
        ctx.spawn_mirrored_pair(
            step='5-6', runner='A6', part_id_right='1', part_id_left=None,
            pivot_left=(px, y_pos, 0.02), from_dir_left=(fx, 0.0, 0.0),
            is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_6_rotor_base,
            mesh_key='M_5_6_A6_1', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.003,
        )
        ctx.spawn_mirrored_pair(
            step='5-6', runner='B2', part_id_right='1', part_id_left=None,
            pivot_left=(px + (0.075 if fx > 0 else -0.075), y_pos, 0.02), from_dir_left=(fx * 1.15, 0.0, 0.0),
            is_outer_armor=True, is_curved=True, chiral=False, bm_left_fn=bm_5_6_rotor_cap,
            mesh_key='M_5_6_B2_1', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.003,
        )

    # G2(10) & G2(11) silver side calf thrusters + B2(21) front knee collar ring
    def bm_5_6_side_vent() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.10, 0.24, 0.18, n_slats=3)
        return bm

    ctx.spawn_mirrored_pair(
        step='5-6', runner='G2', part_id_right='10', part_id_left=None,
        pivot_left=(1.22, 2.08, -0.08), from_dir_left=(1.10, 0.0, -0.20),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_6_side_vent,
        mesh_key='M_5_6_G2_10', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.004,
    )
    ctx.spawn_mirrored_pair(
        step='5-6', runner='G2', part_id_right='11', part_id_left=None,
        pivot_left=(0.72, 2.08, -0.08), from_dir_left=(-1.00, 0.0, -0.20),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_6_side_vent,
        mesh_key='M_5_6_G2_11', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.004,
    )

    def bm_5_6_front_collar() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.34, 0.20, 0.14, chamfer=0.03)
        return bm

    ctx.spawn_mirrored_pair(
        step='5-6', runner='B2', part_id_right='21', part_id_left=None,
        pivot_left=(0.94, 2.70, 0.28), from_dir_left=(0.0, 0.15, 1.05),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_6_front_collar,
        mesh_key='M_5_6_B2_21', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.005,
    )

    # =========================================================================
    # STEP 5-7 (6 tuples / 12 pcs): 4-Piece Flared Bell-Bottom White Calf Armor & Yellow Rear Vent (x2)
    # sub=1: B1(11)x2, B1(10)x2 (outer pair), B1(12)x2, B1(9)x2 (inner pair)
    # sub=2: E5(8)x2 (yellow rear thruster hood), B2(18)x2 (rear lower armor plate)
    # =========================================================================
    def bm_5_7_calf_front_side() -> bmesh.types.BMesh:
        bm = bm_new()
        # Iconic Ver.Ka flared lower calf shell
        bm_add_polygon_plate(
            bm, [(-0.24, -0.78), (0.34, -0.82), (0.28, 0.72), (-0.18, 0.68)],
            -0.08, 0.10, plane='ZY', front_chamfer=0.03, back_chamfer=0.015
        )
        bm_add_tapered_box(bm, 0.12, 0.56, 0.38, top_scale=(0.82, 0.80), center=(0.06, -0.36, 0.04))
        return bm

    def bm_5_7_calf_rear_side() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.36, -0.76), (0.22, -0.74), (0.20, 0.74), (-0.28, 0.68)],
            -0.08, 0.10, plane='ZY', front_chamfer=0.028, back_chamfer=0.015
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-7', runner='B1', part_id_right='11', part_id_left=None,
        pivot_left=(1.22, 1.84, 0.12), from_dir_left=(1.15, -0.10, 0.45),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_7_calf_front_side,
        mesh_key='M_5_7_B1_11', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.006,
    )
    ctx.spawn_mirrored_pair(
        step='5-7', runner='B1', part_id_right='10', part_id_left=None,
        pivot_left=(1.20, 1.88, -0.22), from_dir_left=(1.10, -0.10, -0.55),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_7_calf_rear_side,
        mesh_key='M_5_7_B1_10', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.006,
    )
    ctx.spawn_mirrored_pair(
        step='5-7', runner='B1', part_id_right='12', part_id_left=None,
        pivot_left=(0.72, 1.84, 0.12), from_dir_left=(-1.05, -0.10, 0.45),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_7_calf_front_side,
        mesh_key='M_5_7_B1_12', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.006,
    )
    ctx.spawn_mirrored_pair(
        step='5-7', runner='B1', part_id_right='9', part_id_left=None,
        pivot_left=(0.74, 1.88, -0.22), from_dir_left=(-1.00, -0.10, -0.55),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_7_calf_rear_side,
        mesh_key='M_5_7_B1_9', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, -0.07), bevel_width=0.006,
    )

    def bm_5_7_yellow_rear_vent() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.32, 0.34, 0.14, n_slats=4)
        bm_add_tapered_box(bm, 0.36, 0.14, 0.18, top_scale=(0.88, 0.80), center=(0.0, 0.16, -0.02))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-7', runner='E5', part_id_right='8', part_id_left=None,
        pivot_left=(0.98, 2.00, -0.44), from_dir_left=(0.0, 0.10, -1.20),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_7_yellow_rear_vent,
        mesh_key='M_5_7_E5_8', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.005,
    )

    def bm_5_7_rear_lower_plate() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.22, -0.44), (0.22, -0.44), (0.20, 0.42), (-0.20, 0.42)],
            -0.07, 0.09, plane='XY', front_chamfer=0.015, back_chamfer=0.028
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-7', runner='B2', part_id_right='18', part_id_left=None,
        pivot_left=(1.02, 1.38, -0.38), from_dir_left=(0.0, -0.20, -1.20),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_7_rear_lower_plate,
        mesh_key='M_5_7_B2_18', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.006,
    )

    # =========================================================================
    # STEP 5-8 (8 tuples / 16 pcs): Flared Ankle Cuffs & Front Shin Yellow Crest (x2)
    # sub=1: E5(5)x2, B4(11)x2, E5(4)x2, B4(10)x2
    # sub=2: B2(7)x2, B2(6)x2
    # sub=3: E5(7)x2, B4(9)x2
    # =========================================================================
    def bm_5_8_ankle_yellow_vent() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.12, 0.18, 0.24, n_slats=3)
        return bm

    def bm_5_8_ankle_navy_flap() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.24, -0.24), (0.26, -0.24), (0.22, 0.22), (-0.20, 0.22)],
            -0.06, 0.08, plane='ZY', front_chamfer=0.022, back_chamfer=0.012
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-8', runner='E5', part_id_right='5', part_id_left=None,
        pivot_left=(1.28, 1.00, 0.00), from_dir_left=(1.10, -0.25, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_8_ankle_yellow_vent,
        mesh_key='M_5_8_E5_5', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.004,
    )
    ctx.spawn_mirrored_pair(
        step='5-8', runner='B4', part_id_right='11', part_id_left=None,
        pivot_left=(1.32, 0.96, 0.00), from_dir_left=(1.20, -0.30, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_8_ankle_navy_flap,
        mesh_key='M_5_8_B4_11', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, 0.20), bevel_width=0.005,
    )
    ctx.spawn_mirrored_pair(
        step='5-8', runner='E5', part_id_right='4', part_id_left=None,
        pivot_left=(0.74, 1.00, 0.00), from_dir_left=(-1.00, -0.25, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_8_ankle_yellow_vent,
        mesh_key='M_5_8_E5_4', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.004,
    )
    ctx.spawn_mirrored_pair(
        step='5-8', runner='B4', part_id_right='10', part_id_left=None,
        pivot_left=(0.70, 0.96, 0.00), from_dir_left=(-1.10, -0.30, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_8_ankle_navy_flap,
        mesh_key='M_5_8_B4_10', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, 0.0, -0.20), bevel_width=0.005,
    )

    def bm_5_8_ankle_cuff_cap() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.26, -0.18), (0.28, -0.18), (0.22, 0.24), (-0.20, 0.22)],
            -0.06, 0.08, plane='ZY', front_chamfer=0.024, back_chamfer=0.012
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-8', runner='B2', part_id_right='7', part_id_left=None,
        pivot_left=(1.32, 1.24, 0.02), from_dir_left=(1.25, 0.15, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_8_ankle_cuff_cap,
        mesh_key='M_5_8_B2_7', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.005,
    )
    ctx.spawn_mirrored_pair(
        step='5-8', runner='B2', part_id_right='6', part_id_left=None,
        pivot_left=(0.72, 1.24, 0.02), from_dir_left=(-1.15, 0.15, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_8_ankle_cuff_cap,
        mesh_key='M_5_8_B2_6', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.005,
    )

    # sub=3: E5(7) yellow + B4(9) navy front ankle-crest
    def bm_5_8_front_crest_yellow() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.22, 0.24, 0.10, top_scale=(0.76, 0.72))
        return bm

    def bm_5_8_front_crest_navy() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.14, -0.18), (0.14, -0.18), (0.11, 0.18), (0.0, 0.26), (-0.11, 0.18)],
            -0.05, 0.08, plane='XY', front_chamfer=0.02, back_chamfer=0.01
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-8', runner='E5', part_id_right='7', part_id_left=None,
        pivot_left=(1.02, 1.16, 0.36), from_dir_left=(0.0, -0.15, 1.15),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_8_front_crest_yellow,
        mesh_key='M_5_8_E5_7', explicit_sub_right=3, explicit_sub_left=3, bevel_width=0.004,
    )
    ctx.spawn_mirrored_pair(
        step='5-8', runner='B4', part_id_right='9', part_id_left=None,
        pivot_left=(1.02, 1.16, 0.42), from_dir_left=(0.0, -0.15, 1.28),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_8_front_crest_navy,
        mesh_key='M_5_8_B4_9', explicit_sub_right=3, explicit_sub_left=3, bevel_width=0.005,
    )

    # =========================================================================
    # STEP 5-9 (3 tuples / 6 pcs): Front Shin Plate & Aero Side Calf Fins (x2)
    # sub=1: B2(15)x2 | sub=2: B2(8)x2, B2(9)x2
    # =========================================================================
    def bm_5_9_front_shin() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.22, -0.82), (0.22, -0.82), (0.27, 0.78), (0.13, 0.96), (-0.13, 0.96), (-0.27, 0.78)],
            -0.08, 0.11, plane='XY', front_chamfer=0.032, back_chamfer=0.014
        )
        bm_add_tapered_box(bm, 0.24, 1.06, 0.08, top_scale=(0.76, 0.72), center=(0.0, 0.08, 0.11))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-9', runner='B2', part_id_right='15', part_id_left=None,
        pivot_left=(0.98, 2.04, 0.34), from_dir_left=(0.0, 0.0, 1.20),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_9_front_shin,
        mesh_key='M_5_9_B2_15', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(-0.05, 0.0, -0.06), bevel_width=0.006,
    )

    def bm_5_9_aero_fin() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.18, -0.34), (0.22, -0.26), (0.16, 0.42), (-0.14, 0.30)],
            -0.04, 0.05, plane='ZY', front_chamfer=0.018, back_chamfer=0.01
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-9', runner='B2', part_id_right='8', part_id_left=None,
        pivot_left=(1.34, 1.88, -0.04), from_dir_left=(1.25, 0.10, -0.20),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_9_aero_fin,
        mesh_key='M_5_9_B2_8', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, 0.0, -0.10), bevel_width=0.005,
    )
    ctx.spawn_mirrored_pair(
        step='5-9', runner='B2', part_id_right='9', part_id_left=None,
        pivot_left=(0.64, 1.88, -0.04), from_dir_left=(-1.15, 0.10, -0.20),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_9_aero_fin,
        mesh_key='M_5_9_B2_9', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, 0.0, 0.08), bevel_width=0.005,
    )


def _build_boots_and_ankles(ctx: RX93BuildContext) -> None:
    """Steps 5-10 (10 pcs), 5-11 (8 pcs), 5-12 (12 pcs), 5-13 (8 pcs) = 38 pcs.
    Strictly seated flat on Y = 0.000! Zero red parts on RX-93 boots."""

    # =========================================================================
    # STEP 5-10 (5 tuples / 10 pcs): Foot Skeleton & Two-Piece Grounded Sole (x2)
    # sub=1: B3(6)x2, B4(7)x2, B4(8)x2 | sub=2: B4(3)x2 (toe sole), B3(3)x2 (heel sole)
    # =========================================================================
    def bm_5_10_foot_core() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.44, 0.24, 0.86, chamfer=0.04)
        bm_add_cylinder(bm, 0.11, 0.11, 0.22, segs=12, axis='Y', center=(0.0, 0.18, -0.08))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-10', runner='B3', part_id_right='6', part_id_left=None,
        pivot_left=(1.08, 0.30, 0.06), from_dir_left=(0.0, 0.65, 0.0),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_5_10_foot_core,
        mesh_key='M_5_10_B3_6', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, -0.10, 0.0), bevel_width=0.005,
    )

    def bm_5_10_toe_hinge() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.46, 0.22, 0.44, top_scale=(0.86, 0.84))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-10', runner='B4', part_id_right='7', part_id_left=None,
        pivot_left=(1.12, 0.24, 0.56), from_dir_left=(0.0, 0.20, 0.95),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_10_toe_hinge,
        mesh_key='M_5_10_B4_7', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, -0.10, 0.0), bevel_width=0.005,
    )

    def bm_5_10_heel_block() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.48, 0.26, 0.38, top_scale=(0.88, 0.86))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-10', runner='B4', part_id_right='8', part_id_left=None,
        pivot_left=(1.04, 0.26, -0.34), from_dir_left=(0.0, 0.20, -0.95),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_10_heel_block,
        mesh_key='M_5_10_B4_8', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, -0.10, 0.0), bevel_width=0.005,
    )

    # sub=2: Soles strictly seated flat on Y = 0.000! (height=0.14 centered at Y=0.07 => bottom = 0.000!)
    def bm_5_10_toe_sole() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.26, 0.34), (0.26, 0.34), (0.24, -0.28), (0.14, -0.44), (-0.14, -0.44), (-0.24, -0.28)],
            -0.07, 0.07, plane='XZ', front_chamfer=0.018, back_chamfer=0.004
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-10', runner='B4', part_id_right='3', part_id_left=None,
        pivot_left=(1.11, 0.07, 0.42), from_dir_left=(0.0, -0.85, 0.35),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_10_toe_sole,
        mesh_key='M_5_10_B4_3', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, -0.10, 0.0), bevel_width=0.004,
    )

    def bm_5_10_heel_sole() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.25, -0.30), (0.25, -0.30), (0.26, 0.26), (-0.26, 0.26)],
            -0.07, 0.07, plane='XZ', front_chamfer=0.018, back_chamfer=0.004
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-10', runner='B3', part_id_right='3', part_id_left=None,
        pivot_left=(1.04, 0.07, -0.24), from_dir_left=(0.0, -0.85, -0.35),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_10_heel_sole,
        mesh_key='M_5_10_B3_3', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, -0.10, 0.0), bevel_width=0.004,
    )

    # =========================================================================
    # STEP 5-11 (4 tuples / 8 pcs): White Instep with Yellow Crest & Sole Vernier (x2)
    # sub=1: G1(24)x2, B1(7)x2 | sub=2: B1(6)x2, G2(20)x2
    # =========================================================================
    def bm_5_11_yellow_instep_bar() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.26, 0.09, 0.22, top_scale=(0.80, 0.78))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-11', runner='G1', part_id_right='24', part_id_left=None,
        pivot_left=(1.10, 0.56, 0.34), from_dir_left=(0.0, 0.85, 0.55),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_11_yellow_instep_bar,
        mesh_key='M_5_11_G1_24', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.24, -0.10, 0.0), bevel_width=0.004,
    )

    def bm_5_11_white_instep() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.48, 0.24, 0.54, top_scale=(0.76, 0.72))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-11', runner='B1', part_id_right='7', part_id_left=None,
        pivot_left=(1.10, 0.46, 0.26), from_dir_left=(0.0, 0.95, 0.35),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_11_white_instep,
        mesh_key='M_5_11_B1_7', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.18, -0.10, 0.0), bevel_width=0.006,
    )

    def bm_5_11_sole_bell() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.11, 0.06, 0.08, segs=12, axis='Y')
        return bm

    def bm_5_11_sole_core() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.058, 0.04, 0.07, segs=12, axis='Y')
        return bm

    ctx.spawn_mirrored_pair(
        step='5-11', runner='B1', part_id_right='6', part_id_left=None,
        pivot_left=(1.08, 0.145, 0.08), from_dir_left=(0.0, -0.75, 0.0),
        is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_11_sole_bell,
        mesh_key='M_5_11_B1_6', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.003,
    )
    ctx.spawn_mirrored_pair(
        step='5-11', runner='G2', part_id_right='20', part_id_left=None,
        pivot_left=(1.08, 0.075, 0.08), from_dir_left=(0.0, -0.95, 0.0),
        is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_11_sole_core,
        mesh_key='M_5_11_G2_20', explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.002,
    )

    # =========================================================================
    # STEP 5-12 (6 tuples / 12 pcs): Toe Armor, Heel Guard & Side Boot Trims (x2)
    # sub=1: B1(19)x2, B1(18)x2, B1(2)x2, B1(1)x2
    # sub=2: B1(8)x2 (white toe shell), G1(28)x2 (yellow toe-tip jewel)
    # =========================================================================
    def bm_5_12_side_trim() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.34, -0.10), (0.34, -0.10), (0.28, 0.12), (-0.28, 0.12)],
            -0.04, 0.05, plane='ZY', front_chamfer=0.014, back_chamfer=0.008
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-12', runner='B1', part_id_right='19', part_id_left=None,
        pivot_left=(1.34, 0.24, 0.10), from_dir_left=(0.95, 0.10, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_12_side_trim,
        mesh_key='M_5_12_B1_19', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, -0.10, 0.0), bevel_width=0.004,
    )
    ctx.spawn_mirrored_pair(
        step='5-12', runner='B1', part_id_right='18', part_id_left=None,
        pivot_left=(0.82, 0.24, 0.10), from_dir_left=(-0.90, 0.10, 0.0),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_12_side_trim,
        mesh_key='M_5_12_B1_18', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.0, -0.10, 0.0), bevel_width=0.004,
    )

    def bm_5_12_toe_collar() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.44, 0.16, 0.26, top_scale=(0.84, 0.80))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-12', runner='B1', part_id_right='2', part_id_left=None,
        pivot_left=(1.11, 0.36, 0.56), from_dir_left=(0.0, 0.45, 0.95),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_12_toe_collar,
        mesh_key='M_5_12_B1_2', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(0.14, -0.10, 0.0), bevel_width=0.005,
    )

    def bm_5_12_heel_guard() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.48, 0.34, 0.24, top_scale=(0.84, 0.78))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-12', runner='B1', part_id_right='1', part_id_left=None,
        pivot_left=(1.03, 0.34, -0.44), from_dir_left=(0.0, 0.25, -1.05),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_12_heel_guard,
        mesh_key='M_5_12_B1_1', explicit_sub_right=1, explicit_sub_left=1,
        rot_left=(-0.10, -0.10, 0.0), bevel_width=0.006,
    )

    # sub=2: Iconic RX-93 angled white toe armor B1(8) + yellow toe accent G1(28)
    def bm_5_12_white_toe() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.24, 0.22), (0.24, 0.22), (0.20, -0.18), (0.12, -0.32), (-0.12, -0.32), (-0.20, -0.18)],
            -0.10, 0.12, plane='XZ', front_chamfer=0.032, back_chamfer=0.012
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-12', runner='B1', part_id_right='8', part_id_left=None,
        pivot_left=(1.13, 0.24, 0.68), from_dir_left=(0.0, 0.30, 1.15),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_12_white_toe,
        mesh_key='M_5_12_B1_8', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.12, -0.10, 0.0), bevel_width=0.006,
    )

    def bm_5_12_yellow_toe_tip() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.20, 0.12, 0.14, top_scale=(0.70, 0.72))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-12', runner='G1', part_id_right='28', part_id_left=None,
        pivot_left=(1.15, 0.20, 0.90), from_dir_left=(0.0, 0.15, 1.30),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_12_yellow_toe_tip,
        mesh_key='M_5_12_G1_28', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.0, -0.10, 0.0), bevel_width=0.004,
    )

    # =========================================================================
    # STEP 5-13 (3 tuples / 8 pcs): Heavy Ankle Ball-Joint & Ankle Guard Collar (x2)
    # sub=1: B3(1)x4, G4(5)x2 | sub=2: B2(20)x2
    # =========================================================================
    def bm_5_13_ankle_disc() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.16, 0.07, 0.09, segs=12, axis='X')
        bm_add_oct_plate(bm, 0.09, 0.34, 0.18, chamfer=0.02, center=(0.0, 0.10, 0.0))
        return bm

    for dx, fx in ((-0.10, -0.65), (0.10, 0.75)):
        ctx.spawn_mirrored_pair(
            step='5-13', runner='B3', part_id_right='1', part_id_left=None,
            pivot_left=(1.04 + dx, 0.68, -0.02), from_dir_left=(fx, 0.45, 0.0),
            is_outer_armor=False, chiral=False, bm_left_fn=bm_5_13_ankle_disc,
            mesh_key='M_5_13_B3_1', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.004,
        )

    def bm_5_13_ankle_ball() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_ellipsoid_dome(bm, 0.14, 0.14, 0.14, segs_u=12, segs_v=8, center=(0.0, -0.14, 0.0))
        bm_add_cylinder(bm, 0.09, 0.09, 0.44, segs=12, axis='Y', center=(0.0, 0.08, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='5-13', runner='G4', part_id_right='5', part_id_left=None,
        pivot_left=(1.04, 0.66, -0.02), from_dir_left=(0.0, 0.75, 0.0),
        is_outer_armor=False, is_curved=True, chiral=False, bm_left_fn=bm_5_13_ankle_ball,
        mesh_key='M_5_13_G4_5', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.003,
    )

    def bm_5_13_ankle_guard() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.24, -0.18), (0.24, -0.18), (0.28, 0.14), (0.16, 0.24), (-0.16, 0.24), (-0.28, 0.14)],
            -0.14, 0.18, plane='XY', front_chamfer=0.03, back_chamfer=0.015
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='5-13', runner='B2', part_id_right='20', part_id_left=None,
        pivot_left=(1.05, 0.68, 0.12), from_dir_left=(0.0, 0.55, 1.05),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_5_13_ankle_guard,
        mesh_key='M_5_13_B2_20', explicit_sub_right=2, explicit_sub_left=2,
        rot_left=(0.14, -0.08, 0.0), bevel_width=0.006,
    )


def build_sec05_legs_feet(ctx: RX93BuildContext) -> None:
    """Build all 13 physical steps (76 tuples, 160 pieces) of Section 5 (0 meshes on 5-14)."""
    _build_knees_and_thighs(ctx)
    _build_shanks_and_calves(ctx)
    _build_boots_and_ankles(ctx)
