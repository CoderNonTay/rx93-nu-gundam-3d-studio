#!/usr/bin/env python3
"""
Blender Hard-Surface GK Sculpt Builder — Section 4: Pelvis & Asymmetric 6-Skirt Array
Steps 4-1 .. 4-10 | 8 Physical Steps + 2 Pure Combine Steps (4-3, 4-10) | 56 Tuples | 68 Pieces.

Seated Three.js Y-up anchor contract (matching R7-M1 Sec 1-3):
  - Waist socket cup grips 2-1 G3(7) (Y=+5.37..+6.24) & seals cleanly beneath 2-3 Abdomen (Y=+5.98).
  - Hip leg-axles G4(11) project laterally at (±0.64, +4.92, 0.00) into Sec 5 5-2 hip drums.
  - Asymmetric Ver.Ka / Fortune Meow GK Front Skirts (4-8: A1(11) R vs sculpted recessed A1(12) L),
    long multi-slot Rear Skirts (4-5 R, 4-6 L, 4-7 yellow thruster pods), and thruster-capped
    Side Skirts (4-9 x2) flare cleanly outward around the A-stance thighs.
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


def _build_pelvis_core(ctx: RX93BuildContext) -> None:
    """Steps 4-1 (10 pcs), 4-2 (7 pcs), 4-3 (combine), 4-4 (7 pcs) = 24 pcs."""

    # =========================================================================
    # STEP 4-1 (9 tuples / 10 pcs): Pelvis Base & Drop-Down Hip Swing Levers L/R
    # sub=1: A4(1), G3(6), G4(12), A4(18) [Right -1]
    # sub=2: A4(2), G3(9), G4(12), A4(17) [Left +1]
    # sub=3: A4(11), A4(8) [Center 0]
    # =========================================================================
    def bm_4_1_swing_arm_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.20, -0.14), (0.24, -0.12), (0.26, 0.14), (-0.18, 0.16)],
            -0.11, 0.11, plane='XY', front_chamfer=0.015, back_chamfer=0.015
        )
        bm_add_cylinder(bm, 0.08, 0.08, 0.28, segs=12, axis='Z', center=(0.14, 0.0, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='4-1', runner='A4', part_id_right='1', part_id_left='2',
        pivot_left=(0.30, 5.06, 0.0), from_dir_left=(0.85, -0.25, 0.0),
        is_outer_armor=False, bm_left_fn=bm_4_1_swing_arm_l, mesh_key='M_4_1_A4_1_2',
        explicit_sub_right=1, explicit_sub_left=2, bevel_width=0.006,
    )

    def bm_4_1_hip_drum_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.135, 0.065, 0.24, segs=14, axis='Z')
        bm_add_oct_plate(bm, 0.18, 0.22, 0.14, chamfer=0.03, center=(-0.08, 0.04, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='4-1', runner='G3', part_id_right='6', part_id_left='9',
        pivot_left=(0.36, 5.00, 0.0), from_dir_left=(0.95, 0.0, 0.15),
        is_outer_armor=False, bm_left_fn=bm_4_1_hip_drum_l, mesh_key='M_4_1_G3_6_9',
        explicit_sub_right=1, explicit_sub_left=2, bevel_width=0.005,
    )

    def bm_4_1_poly_bushing() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.095, 0.052, 0.18, segs=14, axis='X')
        bm_add_cylinder(bm, 0.075, 0.075, 0.24, segs=14, axis='X')
        return bm

    ctx.spawn_mirrored_pair(
        step='4-1', runner='G4', part_id_right='12', part_id_left=None,
        pivot_left=(0.44, 4.96, 0.0), from_dir_left=(1.05, 0.0, 0.0),
        is_outer_armor=False, is_curved=True, chiral=False,
        bm_left_fn=bm_4_1_poly_bushing, mesh_key='M_4_1_G4_12',
        explicit_sub_right=1, explicit_sub_left=2, bevel_width=0.003,
    )

    def bm_4_1_lever_cap_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.24, 0.20, 0.18, chamfer=0.03)
        bm_add_cylinder(bm, 0.05, 0.05, 0.22, segs=10, axis='Z', center=(0.06, -0.04, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='4-1', runner='A4', part_id_right='18', part_id_left='17',
        pivot_left=(0.30, 5.14, 0.0), from_dir_left=(0.65, 0.45, 0.0),
        is_outer_armor=False, bm_left_fn=bm_4_1_lever_cap_l, mesh_key='M_4_1_A4_17_18',
        explicit_sub_right=1, explicit_sub_left=2, bevel_width=0.005,
    )

    # sub=3: A4(11) upper waist cup deck (seals up into 2-1 G3(7) & 2-3 abdomen!) & A4(8) lower saddle
    def bm_4_1_a4_11() -> bmesh.types.BMesh:
        bm = bm_new()
        # Broad upper pelvis deck + deep waist ball-socket collar reaching Y=+5.99
        bm_add_oct_plate(bm, 1.06, 0.24, 0.72, chamfer=0.10, center=(0.0, 0.0, 0.0))
        bm_add_annular_ring(bm, 0.36, 0.20, 0.34, segs=16, axis='Y', center=(0.0, 0.22, 0.0))
        # 4 skirt hanger ball-studs (front & rear L/R)
        for sx in (-0.36, 0.36):
            for sz in (-0.36, 0.36):
                bm_add_ellipsoid_dome(bm, 0.062, 0.062, 0.062, segs_u=10, segs_v=6, center=(sx, -0.02, sz))
        return bm

    ctx.spawn_part(
        step='4-1', runner='A4', part_id='11', side=0,
        pivot_pos=(0.0, 5.58, 0.0), from_dir=(0.0, 0.95, 0.0),
        is_outer_armor=False, bm_fn=bm_4_1_a4_11, explicit_sub=3, bevel_width=0.007,
    )

    def bm_4_1_a4_8() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.94, 0.26, 0.68, top_scale=(1.06, 1.04))
        bm_add_oct_plate(bm, 0.44, 0.32, 0.74, chamfer=0.06, center=(0.0, -0.18, 0.0))
        return bm

    ctx.spawn_part(
        step='4-1', runner='A4', part_id='8', side=0,
        pivot_pos=(0.0, 5.14, 0.0), from_dir=(0.0, -0.90, 0.0),
        is_outer_armor=False, bm_fn=bm_4_1_a4_8, explicit_sub=3, bevel_width=0.007,
    )

    # =========================================================================
    # STEP 4-2 (6 tuples / 7 pcs): Pelvis Side Walls & Heavy Leg Axles
    # sub=1: A4(9) [L], G6(3) [C/L], G4(11) [L], A4(20) [L], A4(19) [L]
    # sub=2: G4(11) [R], A4(10) [R]
    # =========================================================================
    def bm_4_2_wall_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.36, -0.34), (0.36, -0.34), (0.40, 0.28), (0.20, 0.42), (-0.28, 0.42), (-0.40, 0.22)],
            -0.09, 0.09, plane='ZY', front_chamfer=0.014, back_chamfer=0.014
        )
        bm_add_annular_ring(bm, 0.16, 0.08, 0.22, segs=14, axis='X', center=(0.04, -0.14, 0.0))
        return bm

    ctx.spawn_part(
        step='4-2', runner='A4', part_id='9', side=1,
        pivot_pos=(0.46, 5.20, 0.0), from_dir=(1.05, 0.0, 0.0),
        is_outer_armor=False, bm_fn=bm_4_2_wall_l, mesh_key='M_4_2_A4_9_10',
        explicit_sub=1, bevel_width=0.006,
    )

    def bm_4_2_g6_3() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.12, 0.16, 0.26, chamfer=0.025)
        return bm

    ctx.spawn_part(
        step='4-2', runner='G6', part_id='3', side=0,
        pivot_pos=(0.0, 5.42, 0.34), from_dir=(0.0, 0.15, 0.95),
        is_outer_armor=False, bm_fn=bm_4_2_g6_3, explicit_sub=1, bevel_width=0.003,
    )

    def bm_4_2_leg_axle_l() -> bmesh.types.BMesh:
        bm = bm_new()
        # Heavy horizontal thigh shaft extending into Sec 5 5-2 hip drum at X=+-0.64, Y=4.92!
        bm_add_cylinder(bm, 0.115, 0.105, 0.44, segs=14, axis='X', center=(0.12, 0.0, 0.0))
        bm_add_oct_plate(bm, 0.14, 0.26, 0.26, chamfer=0.04, center=(-0.08, 0.0, 0.0))
        return bm

    ctx.spawn_part(
        step='4-2', runner='G4', part_id='11', side=1,
        pivot_pos=(0.54, 4.92, 0.0), from_dir=(1.15, -0.15, 0.0),
        is_outer_armor=False, is_curved=True, bm_fn=bm_4_2_leg_axle_l,
        mesh_key='M_4_2_G4_11', explicit_sub=1, bevel_width=0.004,
    )

    def bm_4_2_a4_20() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.28, 0.22, 0.26, top_scale=(0.86, 0.88))
        bm_add_oct_plate(bm, 0.34, 0.10, 0.30, chamfer=0.03, center=(0.0, 0.12, 0.0))
        return bm

    ctx.spawn_part(
        step='4-2', runner='A4', part_id='20', side=0,
        pivot_pos=(0.0, 5.68, -0.26), from_dir=(0.0, 0.45, -0.85),
        is_outer_armor=False, bm_fn=bm_4_2_a4_20, explicit_sub=1, bevel_width=0.005,
    )

    def bm_4_2_a4_19() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.32, 0.20, 0.24, top_scale=(0.90, 0.85))
        bm_add_cylinder(bm, 0.06, 0.06, 0.38, segs=12, axis='X')
        return bm

    ctx.spawn_part(
        step='4-2', runner='A4', part_id='19', side=0,
        pivot_pos=(0.0, 5.44, -0.24), from_dir=(0.0, 0.0, -0.95),
        is_outer_armor=False, bm_fn=bm_4_2_a4_19, explicit_sub=1, bevel_width=0.005,
    )

    # sub=2: Right leg axle G4(11) & Right pelvis wall A4(10)
    ctx.spawn_part(
        step='4-2', runner='G4', part_id='11', side=-1,
        pivot_pos=(-0.54, 4.92, 0.0), from_dir=(-1.15, -0.15, 0.0),
        is_outer_armor=False, is_curved=True, bm_fn=bm_4_2_leg_axle_l,
        mesh_key='M_4_2_G4_11', mirror_x=True, explicit_sub=2, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='4-2', runner='A4', part_id='10', side=-1,
        pivot_pos=(-0.46, 5.20, 0.0), from_dir=(-1.05, 0.0, 0.0),
        is_outer_armor=False, bm_fn=bm_4_2_wall_l, mesh_key='M_4_2_A4_9_10',
        mirror_x=True, explicit_sub=2, bevel_width=0.006,
    )

    # STEP 4-3 is a 0-part pure combine step!

    # =========================================================================
    # STEP 4-4 (7 tuples / 7 pcs): Central Crotch Pillar, Emerald Sensor & Buttock Armor
    # sub=1: A1(20), G5(5), A4(13)
    # sub=2: A4(7), G3(8)
    # sub=3: A1(10), A1(22)
    # =========================================================================
    def bm_4_4_a1_20() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.17, -0.16), (0.17, -0.16), (0.21, 0.14), (-0.21, 0.14)],
            -0.24, 0.24, plane='XY', front_chamfer=0.018, back_chamfer=0.016
        )
        return bm

    ctx.spawn_part(
        step='4-4', runner='A1', part_id='20', side=0,
        pivot_pos=(0.0, 4.46, 0.10), rot_three=(0.16, 0.0, 0.0),
        from_dir=(0.0, -0.95, 0.35), is_outer_armor=True,
        bm_fn=bm_4_4_a1_20, explicit_sub=1, bevel_width=0.006,
    )

    def bm_4_4_g5_5() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.18, 0.16, 0.14, chamfer=0.025)
        return bm

    ctx.spawn_part(
        step='4-4', runner='G5', part_id='5', side=0,
        pivot_pos=(0.0, 4.78, 0.42), from_dir=(0.0, 0.0, 0.95),
        is_outer_armor=False, bm_fn=bm_4_4_g5_5, explicit_sub=1, bevel_width=0.003,
    )

    def bm_4_4_a4_13() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.36, 0.16, 0.62, chamfer=0.05)
        bm_add_tapered_box(bm, 0.28, 0.12, 0.48, top_scale=(0.88, 0.88), center=(0.0, -0.10, 0.0))
        return bm

    ctx.spawn_part(
        step='4-4', runner='A4', part_id='13', side=0,
        pivot_pos=(0.0, 4.62, 0.0), from_dir=(0.0, -1.05, 0.0),
        is_outer_armor=False, bm_fn=bm_4_4_a4_13, explicit_sub=1, bevel_width=0.005,
    )

    # sub=2: A4(7) front dark waist/codpiece spine with V-crest housing + G3(8) rear U-bar
    def bm_4_4_a4_7() -> bmesh.types.BMesh:
        bm = bm_new()
        # Upper waist belt bridge sealing abdomen->pelvis (reaches Y=+6.03!) + front V-plaque housing
        bm_add_oct_plate(bm, 1.14, 0.42, 0.78, chamfer=0.08, center=(0.0, 0.40, -0.18))
        bm_add_polygon_plate(
            bm, [(-0.20, -0.22), (0.20, -0.22), (0.23, 0.24), (-0.23, 0.24)],
            -0.14, 0.17, plane='XY', front_chamfer=0.02, back_chamfer=0.015, center=(0.0, 0.12, 0.12)
        )
        # Raised V-chevron relief ridge on front face
        bm_add_polygon_plate(
            bm, [(-0.12, 0.12), (-0.07, 0.12), (0.0, -0.04), (0.07, 0.12), (0.12, 0.12), (0.0, -0.10)],
            0.15, 0.20, plane='XY', center=(0.0, 0.12, 0.02)
        )
        return bm

    ctx.spawn_part(
        step='4-4', runner='A4', part_id='7', side=0,
        pivot_pos=(0.0, 5.42, 0.34), from_dir=(0.0, 0.15, 1.10),
        is_outer_armor=True, bm_fn=bm_4_4_a4_7, explicit_sub=2, bevel_width=0.006,
    )

    def bm_4_4_g3_8() -> bmesh.types.BMesh:
        bm = bm_new()
        # Wide lateral side-skirt mounting yoke spanning ±0.88!
        bm_add_oct_plate(bm, 1.72, 0.16, 0.20, chamfer=0.04, center=(0.0, 0.0, -0.08))
        for sx in (-0.84, 0.84):
            bm_add_cylinder(bm, 0.075, 0.075, 0.22, segs=12, axis='X', center=(sx, 0.0, 0.06))
        return bm

    ctx.spawn_part(
        step='4-4', runner='G3', part_id='8', side=0,
        pivot_pos=(0.0, 5.34, -0.06), from_dir=(0.0, 0.10, -1.05),
        is_outer_armor=False, bm_fn=bm_4_4_g3_8, explicit_sub=2, bevel_width=0.005,
    )

    # sub=3: A1(10) sculpted angular front crotch armor & A1(22) rear buttock spine armor
    def bm_4_4_a1_10() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.22, -0.46), (0.22, -0.46), (0.27, 0.28), (0.19, 0.48), (-0.19, 0.48), (-0.27, 0.28)],
            -0.16, 0.20, plane='XY', front_chamfer=0.024, back_chamfer=0.015
        )
        bm_add_tapered_box(bm, 0.28, 0.28, 0.12, top_scale=(0.82, 0.80), center=(0.0, -0.18, 0.20))
        return bm

    ctx.spawn_part(
        step='4-4', runner='A1', part_id='10', side=0,
        pivot_pos=(0.0, 5.06, 0.36), rot_three=(0.08, 0.0, 0.0),
        from_dir=(0.0, -0.10, 1.15), is_outer_armor=True,
        bm_fn=bm_4_4_a1_10, explicit_sub=3, bevel_width=0.008,
    )

    def bm_4_4_a1_22() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.22, -0.42), (0.22, -0.42), (0.28, 0.30), (-0.28, 0.30)],
            -0.16, 0.16, plane='XY', front_chamfer=0.016, back_chamfer=0.022
        )
        bm_add_oct_plate(bm, 0.36, 0.24, 0.16, chamfer=0.04, center=(0.0, 0.18, -0.14))
        return bm

    ctx.spawn_part(
        step='4-4', runner='A1', part_id='22', side=0,
        pivot_pos=(0.0, 5.14, -0.42), rot_three=(-0.08, 0.0, 0.0),
        from_dir=(0.0, 0.0, -1.15), is_outer_armor=True,
        bm_fn=bm_4_4_a1_22, explicit_sub=3, bevel_width=0.008,
    )


def _build_rear_skirts(ctx: RX93BuildContext) -> None:
    """
    Steps 4-5 (Right Rear Skirt, 7 pcs), 4-6 (Left Rear Skirt, 7 pcs),
    and 4-7 (Yellow-Rimmed Rear Thruster Pods for both, 4 pcs) = 18 pcs.
    Long downward-tapering Fortune Meow GK rear skirt blades reaching mid-thigh/knee!
    """
    # Shared rear skirt pose: Left (+X) at (+0.58, 4.60, -0.56), flared gently backward (-0.20 rad X)
    rs_piv_l = (0.58, 4.60, -0.56)
    rs_rot_l = (-0.20, -0.12, 0.08)

    def bm_rear_upper_vent_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.30, 0.16, 0.09, n_slats=3, slat_tilt_deg=-26.0, frame_t=0.018)
        return bm

    def bm_rear_upper_back_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.34, 0.22, 0.08, chamfer=0.03)
        return bm

    def bm_rear_lower_frame_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.38, 0.26, 0.09, chamfer=0.035)
        bm_add_tapered_box(bm, 0.24, 0.16, 0.10, center=(0.0, -0.16, 0.0))
        return bm

    def bm_rear_lower_vent_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.28, 0.15, 0.09, n_slats=3, slat_tilt_deg=-24.0, frame_t=0.018)
        return bm

    def bm_rear_outer_shell_l() -> bmesh.types.BMesh:
        bm = bm_new()
        # Long sculpted multi-facet GK rear skirt blade (1.54u tall!)
        bm_add_polygon_plate(
            bm,
            [(-0.34, -0.84), (0.28, -0.72), (0.44, 0.18), (0.36, 0.64), (-0.30, 0.70), (-0.38, 0.24)],
            -0.06, 0.07, plane='XY', front_chamfer=0.014, back_chamfer=0.022
        )
        # Raised stepped outer bevel panel on the rear (-Z) face
        bm_add_polygon_plate(
            bm, [(-0.22, -0.58), (0.18, -0.50), (0.26, 0.14), (-0.20, 0.20)],
            -0.105, -0.055, plane='XY', back_chamfer=0.012
        )
        return bm

    def bm_rear_hanger_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.24, 0.20, 0.18, chamfer=0.04)
        bm_add_cylinder(bm, 0.068, 0.068, 0.22, segs=12, axis='Z', center=(0.0, 0.04, 0.10))
        return bm

    def bm_rear_inner_liner_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.30, -0.74), (0.24, -0.64), (0.38, 0.16), (0.30, 0.56), (-0.26, 0.60)],
            -0.04, 0.06, plane='XY', front_chamfer=0.012
        )
        # Molded inner truss ribs & underside thruster detail
        for ry in (-0.38, -0.06, 0.26):
            bm_add_tapered_box(bm, 0.44, 0.055, 0.06, center=(0.0, ry, 0.065))
        return bm

    # --- STEP 4-5: RIGHT REAR SKIRT (side = -1, 7 pcs) ---
    rs_piv_r = (-rs_piv_l[0], rs_piv_l[1], rs_piv_l[2])
    rs_rot_r = (rs_rot_l[0], -rs_rot_l[1], -rs_rot_l[2])

    ctx.spawn_part(
        step='4-5', runner='G1', part_id='17', side=-1,
        pivot_pos=(-0.56, 4.94, -0.600), rot_three=rs_rot_r, from_dir=(-0.35, 0.20, -1.05),
        is_outer_armor=True, bm_fn=bm_rear_upper_vent_l, mesh_key='M_4_56_G1_17_18',
        mirror_x=True, explicit_sub=1, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='4-5', runner='A4', part_id='4', side=-1,
        pivot_pos=(-0.56, 4.94, -0.525), rot_three=rs_rot_r, from_dir=(-0.30, 0.15, -0.85),
        is_outer_armor=False, bm_fn=bm_rear_upper_back_l, mesh_key='M_4_56_A4_3_4',
        mirror_x=True, explicit_sub=1, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='4-5', runner='A3', part_id='26', side=-1,
        pivot_pos=(-0.58, 4.26, -0.66), rot_three=rs_rot_r, from_dir=(-0.35, -0.25, -0.95),
        is_outer_armor=False, bm_fn=bm_rear_lower_frame_l, mesh_key='M_4_56_A3_25_26',
        mirror_x=True, explicit_sub=1, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='4-5', runner='G1', part_id='14', side=-1,
        pivot_pos=(-0.58, 4.24, -0.71), rot_three=rs_rot_r, from_dir=(-0.40, -0.30, -1.10),
        is_outer_armor=True, bm_fn=bm_rear_lower_vent_l, mesh_key='M_4_56_G1_13_14',
        mirror_x=True, explicit_sub=1, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='4-5', runner='A1', part_id='18', side=-1,
        pivot_pos=rs_piv_r, rot_three=rs_rot_r, from_dir=(-0.45, -0.15, -1.25),
        is_outer_armor=True, bm_fn=bm_rear_outer_shell_l, mesh_key='M_4_56_A1_17_18',
        mirror_x=True, explicit_sub=1, bevel_width=0.008,
    )
    ctx.spawn_part(
        step='4-5', runner='G3', part_id='15', side=-1,
        pivot_pos=(-0.46, 5.20, -0.44), rot_three=rs_rot_r, from_dir=(-0.25, 0.55, -0.75),
        is_outer_armor=False, bm_fn=bm_rear_hanger_l, mesh_key='M_4_56_G3_15',
        mirror_x=True, explicit_sub=2, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='4-5', runner='A4', part_id='15', side=-1,
        pivot_pos=(-0.57, 4.62, -0.49), rot_three=rs_rot_r, from_dir=(-0.30, -0.10, -0.80),
        is_outer_armor=False, bm_fn=bm_rear_inner_liner_l, mesh_key='M_4_56_A4_15_16',
        mirror_x=True, explicit_sub=2, bevel_width=0.006,
    )

    # --- STEP 4-6: LEFT REAR SKIRT (side = +1, 7 pcs) ---
    ctx.spawn_part(
        step='4-6', runner='A1', part_id='17', side=1,
        pivot_pos=rs_piv_l, rot_three=rs_rot_l, from_dir=(0.45, -0.15, -1.25),
        is_outer_armor=True, bm_fn=bm_rear_outer_shell_l, mesh_key='M_4_56_A1_17_18',
        explicit_sub=1, bevel_width=0.008,
    )
    ctx.spawn_part(
        step='4-6', runner='A4', part_id='3', side=1,
        pivot_pos=(0.56, 4.94, -0.525), rot_three=rs_rot_l, from_dir=(0.30, 0.15, -0.85),
        is_outer_armor=False, bm_fn=bm_rear_upper_back_l, mesh_key='M_4_56_A4_3_4',
        explicit_sub=1, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='4-6', runner='G1', part_id='18', side=1,
        pivot_pos=(0.56, 4.94, -0.600), rot_three=rs_rot_l, from_dir=(0.35, 0.20, -1.05),
        is_outer_armor=True, bm_fn=bm_rear_upper_vent_l, mesh_key='M_4_56_G1_17_18',
        explicit_sub=1, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='4-6', runner='G1', part_id='13', side=1,
        pivot_pos=(0.58, 4.24, -0.71), rot_three=rs_rot_l, from_dir=(0.40, -0.30, -1.10),
        is_outer_armor=True, bm_fn=bm_rear_lower_vent_l, mesh_key='M_4_56_G1_13_14',
        explicit_sub=1, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='4-6', runner='A3', part_id='25', side=1,
        pivot_pos=(0.58, 4.26, -0.66), rot_three=rs_rot_l, from_dir=(0.35, -0.25, -0.95),
        is_outer_armor=False, bm_fn=bm_rear_lower_frame_l, mesh_key='M_4_56_A3_25_26',
        explicit_sub=1, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='4-6', runner='G3', part_id='15', side=1,
        pivot_pos=(0.46, 5.20, -0.44), rot_three=rs_rot_l, from_dir=(0.25, 0.55, -0.75),
        is_outer_armor=False, bm_fn=bm_rear_hanger_l, mesh_key='M_4_56_G3_15',
        explicit_sub=2, bevel_width=0.005,
    )
    ctx.spawn_part(
        step='4-6', runner='A4', part_id='16', side=1,
        pivot_pos=(0.57, 4.62, -0.49), rot_three=rs_rot_l, from_dir=(0.30, -0.10, -0.80),
        is_outer_armor=False, bm_fn=bm_rear_inner_liner_l, mesh_key='M_4_56_A4_15_16',
        explicit_sub=2, bevel_width=0.006,
    )

    # --- STEP 4-7 (4 tuples / 4 pcs, sub=2): Yellow-Rimmed Mid-Skirt Rear Thruster Pods ---
    def bm_4_7_yellow_rim_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.34, 0.20, 0.11, n_slats=3, slat_tilt_deg=-25.0, frame_t=0.022)
        return bm

    def bm_4_7_dark_box_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.36, 0.24, 0.14, top_scale=(0.90, 0.90))
        return bm

    ctx.spawn_mirrored_pair(
        step='4-7', runner='G1', part_id_right='9', part_id_left='8',
        pivot_left=(0.60, 4.62, -0.68), rot_left=rs_rot_l, from_dir_left=(0.35, 0.0, -1.20),
        is_outer_armor=True, bm_left_fn=bm_4_7_yellow_rim_l, mesh_key='M_4_7_G1_8_9',
        explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.004,
    )
    ctx.spawn_mirrored_pair(
        step='4-7', runner='A4', part_id_right='21', part_id_left='22',
        pivot_left=(0.60, 4.62, -0.62), rot_left=rs_rot_l, from_dir_left=(0.30, 0.0, -0.98),
        is_outer_armor=True, bm_left_fn=bm_4_7_dark_box_l, mesh_key='M_4_7_A4_21_22',
        explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.005,
    )


def _build_front_and_side_skirts(ctx: RX93BuildContext) -> None:
    """
    Steps 4-8 (Asymmetric Front Skirts R/L, 8 pcs) & 4-9 (Thruster Side Skirts x2, 18 pcs) = 26 pcs.
    STEP 4-10 is a 0-part pure combine step.
    """
    # =========================================================================
    # STEP 4-8 (8 tuples / 8 pcs): ASYMMETRIC Ver.Ka / Fortune Meow GK Front Skirts
    # sub=1 (Right -1): G1(6), A4(6), A1(11), A3(20) -> clean EFSF marking plateau
    # sub=2 (Left +1):  G1(7), A4(5), A1(12), A3(19) -> asymmetric stepped sensor recess!
    # =========================================================================
    fs_piv_l = (0.58, 4.70, 0.56)
    fs_rot_l = (0.18, 0.14, 0.10)
    fs_piv_r = (-0.58, 4.70, 0.56)
    fs_rot_r = (0.18, -0.14, -0.10)

    def bm_4_8_yellow_louver() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.30, 0.13, 0.08, n_slats=3, slat_tilt_deg=22.0, frame_t=0.018)
        return bm

    def bm_4_8_dark_back() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.34, 0.18, 0.08, chamfer=0.03)
        return bm

    def bm_4_8_truss_liner_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.26, -0.64), (0.22, -0.52), (0.34, 0.18), (0.24, 0.50), (-0.24, 0.46)],
            -0.05, 0.04, plane='XY', back_chamfer=0.012
        )
        bm_add_cylinder(bm, 0.055, 0.055, 0.18, segs=10, axis='Z', center=(-0.12, 0.42, -0.09))
        return bm

    # RIGHT Front Skirt A1(11): Clean faceted panel w/ twin-fang lower notch (EFSF marking zone)
    def bm_4_8_a1_11_right() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm,
            [
                (-0.34, 0.54), (0.30, 0.50), (0.32, -0.74), (0.12, -0.64),
                (-0.08, -0.72), (-0.28, -0.58), (-0.42, 0.22),
            ],
            -0.055, 0.065, plane='XY', front_chamfer=0.018, back_chamfer=0.012
        )
        # Clean diagonal chamfered front panel face (flush DZ-04 decal landing plane!)
        bm_add_polygon_plate(
            bm, [(-0.24, -0.52), (0.22, -0.58), (0.24, 0.18), (-0.26, 0.22)],
            0.055, 0.090, plane='XY', front_chamfer=0.010
        )
        return bm

    # LEFT Front Skirt A1(12): DISTINCTLY ASYMMETRIC sculpted stepped sensor recess + Amuro A zone!
    def bm_4_8_a1_12_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm,
            [
                (-0.30, 0.50), (0.34, 0.54), (0.42, 0.22), (0.28, -0.58),
                (0.08, -0.72), (-0.12, -0.64), (-0.32, -0.74),
            ],
            -0.055, 0.065, plane='XY', front_chamfer=0.018, back_chamfer=0.012
        )
        # Stepped upper-inner sensor bezel (asymmetric feature unique to Left skirt A1(12)!)
        bm_add_oct_plate(bm, 0.24, 0.22, 0.055, chamfer=0.03, center=(-0.12, 0.16, 0.078))
        # Lower outer emblem plateau (flush DZ-04 Amuro 'A' decal landing plane!)
        bm_add_polygon_plate(
            bm, [(-0.22, -0.56), (0.24, -0.48), (0.26, 0.06), (-0.20, 0.06)],
            0.055, 0.092, plane='XY', front_chamfer=0.010
        )
        return bm

    # Right Front Skirt (sub=1, side=-1)
    ctx.spawn_part(
        step='4-8', runner='G1', part_id='6', side=-1,
        pivot_pos=(-0.58, 5.10, 0.650), rot_three=fs_rot_r, from_dir=(-0.30, 0.25, 1.10),
        is_outer_armor=True, bm_fn=bm_4_8_yellow_louver, mesh_key='M_4_8_G1_6_7',
        explicit_sub=1, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='4-8', runner='A4', part_id='6', side=-1,
        pivot_pos=(-0.58, 5.09, 0.575), rot_three=fs_rot_r, from_dir=(-0.25, 0.20, 0.90),
        is_outer_armor=False, bm_fn=bm_4_8_dark_back, mesh_key='M_4_8_A4_5_6',
        explicit_sub=1, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='4-8', runner='A1', part_id='11', side=-1,
        pivot_pos=fs_piv_r, rot_three=fs_rot_r, from_dir=(-0.45, -0.10, 1.25),
        is_outer_armor=True, bm_fn=bm_4_8_a1_11_right, mesh_key='M_4_8_A1_11_R',
        explicit_sub=1, bevel_width=0.007,
    )
    ctx.spawn_part(
        step='4-8', runner='A3', part_id='20', side=-1,
        pivot_pos=(-0.57, 4.72, 0.49), rot_three=fs_rot_r, from_dir=(-0.30, -0.08, 0.80),
        is_outer_armor=False, bm_fn=bm_4_8_truss_liner_l, mesh_key='M_4_8_A3_19_20',
        mirror_x=True, explicit_sub=1, bevel_width=0.005,
    )

    # Left Front Skirt (sub=2, side=+1)
    ctx.spawn_part(
        step='4-8', runner='G1', part_id='7', side=1,
        pivot_pos=(0.58, 5.10, 0.650), rot_three=fs_rot_l, from_dir=(0.30, 0.25, 1.10),
        is_outer_armor=True, bm_fn=bm_4_8_yellow_louver, mesh_key='M_4_8_G1_6_7',
        explicit_sub=2, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='4-8', runner='A4', part_id='5', side=1,
        pivot_pos=(0.58, 5.09, 0.575), rot_three=fs_rot_l, from_dir=(0.25, 0.20, 0.90),
        is_outer_armor=False, bm_fn=bm_4_8_dark_back, mesh_key='M_4_8_A4_5_6',
        explicit_sub=2, bevel_width=0.004,
    )
    ctx.spawn_part(
        step='4-8', runner='A1', part_id='12', side=1,
        pivot_pos=fs_piv_l, rot_three=fs_rot_l, from_dir=(0.45, -0.10, 1.25),
        is_outer_armor=True, bm_fn=bm_4_8_a1_12_left, mesh_key='M_4_8_A1_12_L',
        explicit_sub=2, bevel_width=0.007,
    )
    ctx.spawn_part(
        step='4-8', runner='A3', part_id='19', side=1,
        pivot_pos=(0.57, 4.72, 0.49), rot_three=fs_rot_l, from_dir=(0.30, -0.08, 0.80),
        is_outer_armor=False, bm_fn=bm_4_8_truss_liner_l, mesh_key='M_4_8_A3_19_20',
        explicit_sub=2, bevel_width=0.005,
    )

    # =========================================================================
    # STEP 4-9 (8 tuples / 18 pcs = 9 pcs per side): Thruster-Capped Side Skirts (×2)
    # sub=1: G1(34)x4 (2 per side), G3(15)x2, B3(5)x2, E5(2)x2, B4(1)x2
    # sub=2: A5(13)x2, G2(4)x2, G2(8)x2
    # =========================================================================
    ss_piv_l = (1.06, 4.82, 0.0)
    ss_rot_l = (0.0, 0.0, 0.22)

    def bm_4_9_g1_34() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, 0.20, 0.12, 0.08, n_slats=2, slat_tilt_deg=18.0, frame_t=0.016,
                           rot=(0.0, math.pi * 0.5, 0.0))
        return bm

    # 2 yellow vents per side (front +Z and rear -Z intake vents on each side skirt!)
    for vz in (0.24, -0.24):
        ctx.spawn_mirrored_pair(
            step='4-9', runner='G1', part_id_right='34', part_id_left=None,
            pivot_left=(1.14, 4.62, vz), rot_left=ss_rot_l, from_dir_left=(1.15, -0.10, vz * 0.6),
            is_outer_armor=True, chiral=False, bm_left_fn=bm_4_9_g1_34, mesh_key='M_4_9_G1_34',
            explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.003,
        )

    def bm_4_9_g3_15_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.18, 0.18, 0.24, chamfer=0.035)
        bm_add_cylinder(bm, 0.065, 0.065, 0.20, segs=12, axis='X', center=(-0.10, 0.04, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='4-9', runner='G3', part_id_right='15', part_id_left=None,
        pivot_left=(0.94, 5.26, 0.0), rot_left=ss_rot_l, from_dir_left=(0.85, 0.45, 0.0),
        is_outer_armor=False, bm_left_fn=bm_4_9_g3_15_l, mesh_key='M_4_9_G3_15',
        explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.004,
    )

    def bm_4_9_b3_5_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.34, -0.58), (0.34, -0.48), (0.36, 0.34), (-0.30, 0.42)],
            -0.05, 0.05, plane='ZY', front_chamfer=0.012
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='4-9', runner='B3', part_id_right='5', part_id_left=None,
        pivot_left=(1.00, 4.84, 0.0), rot_left=ss_rot_l, from_dir_left=(0.90, -0.05, 0.0),
        is_outer_armor=False, bm_left_fn=bm_4_9_b3_5_l, mesh_key='M_4_9_B3_5',
        explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    def bm_4_9_e5_2_l() -> bmesh.types.BMesh:
        bm = bm_new()
        # Main sleek tapered GK side skirt armor hull (DZ-05 decal landing face!)
        bm_add_polygon_plate(
            bm, [(-0.42, -0.68), (0.44, -0.56), (0.46, 0.32), (-0.36, 0.42)],
            -0.06, 0.08, plane='ZY', front_chamfer=0.020, back_chamfer=0.012
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='4-9', runner='E5', part_id_right='2', part_id_left=None,
        pivot_left=ss_piv_l, rot_left=ss_rot_l, from_dir_left=(1.20, -0.15, 0.0),
        is_outer_armor=True, bm_left_fn=bm_4_9_e5_2_l, mesh_key='M_4_9_E5_2',
        explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.008,
    )

    def bm_4_9_b4_1_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.34, -0.22), (0.36, -0.16), (0.32, 0.14), (-0.28, 0.16)],
            -0.06, 0.07, plane='ZY', front_chamfer=0.014
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='4-9', runner='B4', part_id_right='1', part_id_left=None,
        pivot_left=(1.12, 4.30, 0.0), rot_left=ss_rot_l, from_dir_left=(1.05, -0.65, 0.0),
        is_outer_armor=True, bm_left_fn=bm_4_9_b4_1_l, mesh_key='M_4_9_B4_1',
        explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.005,
    )

    # sub=2: Cool-gray upper hip thruster pod A5(13) + chrome cylinder G2(4) + ring G2(8)
    def bm_4_9_a5_13_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.30, -0.18), (0.34, -0.16), (0.30, 0.22), (-0.26, 0.24)],
            -0.12, 0.12, plane='ZY', front_chamfer=0.020, back_chamfer=0.014
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='4-9', runner='A5', part_id_right='13', part_id_left=None,
        pivot_left=(0.98, 5.42, 0.06), rot_left=(0.08, 0.12, 0.14), from_dir_left=(1.05, 0.55, 0.25),
        is_outer_armor=True, bm_left_fn=bm_4_9_a5_13_l, mesh_key='M_4_9_A5_13',
        explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.007,
    )

    def bm_4_9_g2_4() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_hollow_vernier_bell(bm, 0.065, 0.105, 0.22, wall_t=0.018, segs=14, axis='Y')
        return bm

    ctx.spawn_mirrored_pair(
        step='4-9', runner='G2', part_id_right='4', part_id_left=None,
        pivot_left=(1.02, 5.34, 0.18), rot_left=(0.24, 0.0, 0.16), from_dir_left=(1.10, -0.35, 0.45),
        is_outer_armor=True, is_curved=True, chiral=False,
        bm_left_fn=bm_4_9_g2_4, mesh_key='M_4_9_G2_4',
        explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.003,
    )

    def bm_4_9_g2_8() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.112, 0.072, 0.09, segs=14, axis='Y')
        return bm

    ctx.spawn_mirrored_pair(
        step='4-9', runner='G2', part_id_right='8', part_id_left=None,
        pivot_left=(1.02, 5.44, 0.20), rot_left=(0.24, 0.0, 0.16), from_dir_left=(1.15, 0.30, 0.45),
        is_outer_armor=True, is_curved=True, chiral=False,
        bm_left_fn=bm_4_9_g2_8, mesh_key='M_4_9_G2_8',
        explicit_sub_right=2, explicit_sub_left=2, bevel_width=0.003,
    )


def build_sec04_waist_skirts(ctx: RX93BuildContext) -> None:
    """Build all 56 tuples / 68 physical pieces of Section 4 (Pelvis & 6-Skirt Array)."""
    _build_pelvis_core(ctx)
    _build_rear_skirts(ctx)
    _build_front_and_side_skirts(ctx)
