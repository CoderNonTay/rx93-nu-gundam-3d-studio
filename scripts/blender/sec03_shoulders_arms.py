"""
Section 03 (Arms, Asymmetric Forearms, Articulated Non-Overlapping Hands,
28-Piece-Per-Shoulder Fortune Meow GK Pauldrons & 5-Piece Spherical Armpit Collar Seals,
Steps 3-2..3-16: 13 physical steps + 2 pure combine steps 3-10 & 3-15, 80 tuples / 140 pieces)
GK Hard-Surface Sculpt Builders in Seated Three.js Y-Up Coordinates.
"""

from __future__ import annotations

import math
import bmesh

from rx93_lib import (
    RX93BuildContext,
    bm_add_annular_ring,
    bm_add_articulated_digit,
    bm_add_cylinder,
    bm_add_ellipsoid_dome,
    bm_add_hollow_vernier_bell,
    bm_add_louver_vent,
    bm_add_oct_plate,
    bm_add_polygon_plate,
    bm_add_tapered_box,
    bm_add_u_arch,
    bm_new,
)


# ---------------------------------------------------------------------------
# Part 1: Symmetric Biceps/Forearms, Asymmetric L/R Gauntlets & Hands (3-2 .. 3-11)
# ---------------------------------------------------------------------------

def _build_arms_and_hands(ctx: RX93BuildContext) -> None:
    bicep_rot_l = (0.04, 0.0, 0.09)
    fore_rot_l = (-0.235, 0.0, 0.065)

    # --- STEP 3-2 (10 tuples / 18 pieces) ---
    # sub=1: G4(9)x2 upper bicep swivel collar (interlocks w/ 3-14 A8(8) at Y~7.18), A8(9)x2, A8(5)x2, A8(10)x2, G3(14)x2
    def bm_3_2_g4_9() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.145, 0.088, 0.22, segs=20, axis='Y')
        bm_add_annular_ring(bm, 0.168, 0.115, 0.07, segs=20, axis='Y', center=(0.0, 0.055, 0.0))
        return bm

    def bm_3_2_a8_9_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.14, 0.66, 0.24, top_scale=(1.08, 1.04))
        return bm

    def bm_3_2_a8_5() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.082, 0.078, 0.56, segs=16, axis='Y')
        bm_add_tapered_box(bm, 0.16, 0.20, 0.18, center=(0.0, 0.10, 0.0))
        return bm

    def bm_3_2_a8_10_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.14, 0.66, 0.24, top_scale=(1.08, 1.04))
        return bm

    def bm_3_2_g3_14() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.125, 0.125, 0.28, segs=18, axis='X')
        bm_add_tapered_box(bm, 0.18, 0.28, 0.18, center=(0.0, 0.06, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='3-2', runner='G4', part_id_right='9',
        pivot_left=(1.320, 7.160, -0.010),
        from_dir_left=(0.95, 0.85, 0.0),
        rot_left=bicep_rot_l,
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_2_G4_9',
        bm_left_fn=bm_3_2_g4_9,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-2', runner='A8', part_id_right='9',
        pivot_left=(1.400, 6.800, 0.025),
        from_dir_left=(1.15, 0.45, 0.35),
        rot_left=bicep_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_2_A8_9',
        bm_left_fn=bm_3_2_a8_9_left,
        bevel_width=0.005,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-2', runner='A8', part_id_right='5',
        pivot_left=(1.365, 6.810, -0.010),
        from_dir_left=(0.95, 0.55, 0.0),
        rot_left=bicep_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=False,
        mesh_key='M_3_2_A8_5',
        bm_left_fn=bm_3_2_a8_5,
        bevel_width=0.005,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-2', runner='A8', part_id_right='10',
        pivot_left=(1.330, 6.800, -0.045),
        from_dir_left=(0.85, 0.45, -0.35),
        rot_left=bicep_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_2_A8_10',
        bm_left_fn=bm_3_2_a8_10_left,
        bevel_width=0.005,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-2', runner='G3', part_id_right='14',
        pivot_left=(1.430, 6.290, -0.020),
        from_dir_left=(1.05, -0.25, -0.35),
        rot_left=bicep_rot_l,
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_2_G3_14',
        bm_left_fn=bm_3_2_g3_14,
        explicit_sub_right=1, explicit_sub_left=1,
    )

    # sub=2: A5(16)x2 cool-gray multi-facet GK bicep armor sleeve
    def bm_3_2_a5_16_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_xz = [
            (-0.18, 0.19),
            (-0.21, -0.11),
            (-0.12, -0.21),
            (0.14, -0.21),
            (0.22, -0.10),
            (0.22, 0.12),
            (0.14, 0.21),
            (-0.10, 0.21),
        ]
        bm_add_polygon_plate(
            bm, pts_xz, -0.29, 0.30,
            plane='XZ', front_chamfer=0.030, front_scale=0.92,
            back_chamfer=0.025, back_scale=0.92,
        )
        # Raised outer GK armor rib panel
        bm_add_oct_plate(bm, 0.08, 0.44, 0.24, chamfer=0.03, front_bevel=0.01, center=(0.195, 0.01, 0.0), rot=(0.0, math.pi * 0.5, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='3-2', runner='A5', part_id_right='16',
        pivot_left=(1.375, 6.800, -0.010),
        from_dir_left=(1.35, 0.55, 0.30),
        rot_left=bicep_rot_l,
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_2_A5_16',
        bm_left_fn=bm_3_2_a5_16_left,
        bevel_width=0.008,
        explicit_sub_right=2, explicit_sub_left=2,
    )

    # sub=3: A6(7) Left (+1) & A6(6) Right (-1) navy elbow cuffs + B3(14)x2 drums + C6(1)x2 outer joint discs
    def bm_3_2_a6_elbow_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_u_arch(bm, span_z=0.38, arch_h=0.30, width_x=0.28, leg_t=0.075, crown_t=0.070)
        return bm

    def bm_3_2_b3_14() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.145, 0.065, 0.24, segs=20, axis='X')
        return bm

    def bm_3_2_c6_1() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.115, 0.105, 0.055, segs=20, axis='X')
        return bm

    ctx.spawn_mirrored_pair(
        step='3-2', runner='A6',
        part_id_right='6', part_id_left='7',
        pivot_left=(1.420, 6.240, -0.015),
        from_dir_left=(1.25, 0.10, 0.25),
        rot_left=bicep_rot_l,
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_2_A6_ElbowCuff',
        bm_left_fn=bm_3_2_a6_elbow_left,
        bevel_width=0.007,
        explicit_sub_right=3, explicit_sub_left=3,
        order_sides=(1, -1),
    )
    ctx.spawn_mirrored_pair(
        step='3-2', runner='B3', part_id_right='14',
        pivot_left=(1.495, 6.240, -0.015),
        from_dir_left=(1.35, 0.10, 0.0),
        rot_left=bicep_rot_l,
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_2_B3_14',
        bm_left_fn=bm_3_2_b3_14,
        explicit_sub_right=3, explicit_sub_left=3,
    )
    ctx.spawn_mirrored_pair(
        step='3-2', runner='C6', part_id_right='1',
        pivot_left=(1.580, 6.240, -0.015),
        from_dir_left=(1.50, 0.10, 0.0),
        rot_left=bicep_rot_l,
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_2_C6_1',
        bm_left_fn=bm_3_2_c6_1,
        explicit_sub_right=3, explicit_sub_left=3,
    )

    # --- STEP 3-3 (5 tuples / 10 pieces — Forward-Angled Forearm Skeleton & Psycho-Frame Strip) ---
    # sub=1: A8(12)x2 forearm skeleton (reaches Y_max ~ 6.25 overlapping 3-2 elbow!), E5(6)x2, G3(13)x2 wrist cup
    def bm_3_3_a8_12_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.24, 0.96, 0.28, top_scale=(1.12, 1.08))
        # Upper elbow clevis tongue interlocking w/ 3-2 G3(14)/B3(14)
        bm_add_cylinder(bm, 0.125, 0.125, 0.22, segs=18, axis='X', center=(-0.02, 0.50, -0.02))
        return bm

    def bm_3_3_e5_6_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.10, 0.42, 0.09, chamfer=0.02, front_bevel=0.008)
        return bm

    def bm_3_3_g3_13() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.125, 0.068, 0.20, segs=18, axis='Y')
        return bm

    def bm_3_3_a8_4_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.16, 0.34, 0.07, chamfer=0.025, front_bevel=0.008)
        return bm

    def bm_3_3_g5_1() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.095, 0.24, 0.055, chamfer=0.015, front_bevel=0.006)
        return bm

    ctx.spawn_mirrored_pair(
        step='3-3', runner='A8', part_id_right='12',
        pivot_left=(1.480, 5.660, 0.110),
        from_dir_left=(1.10, -0.30, 0.0),
        rot_left=fore_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_3_A8_12',
        bm_left_fn=bm_3_3_a8_12_left,
        bevel_width=0.006,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-3', runner='E5', part_id_right='6',
        pivot_left=(1.480, 5.680, 0.060),
        from_dir_left=(0.95, -0.20, -0.35),
        rot_left=fore_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_3_E5_6',
        bm_left_fn=bm_3_3_e5_6_left,
        bevel_width=0.004,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-3', runner='G3', part_id_right='13',
        pivot_left=(1.520, 5.100, 0.245),
        from_dir_left=(1.00, -0.85, 0.25),
        rot_left=fore_rot_l,
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_3_G3_13',
        bm_left_fn=bm_3_3_g3_13,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-3', runner='A8', part_id_right='4',
        pivot_left=(1.480, 5.730, 0.220),
        from_dir_left=(1.15, 0.10, 0.85),
        rot_left=fore_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_3_A8_4',
        bm_left_fn=bm_3_3_a8_4_left,
        bevel_width=0.005,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-3', runner='G5', part_id_right='1',
        pivot_left=(1.480, 5.750, 0.265),
        from_dir_left=(1.20, 0.15, 1.05),
        rot_left=fore_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=False,
        mesh_key='M_3_3_G5_1',
        bm_left_fn=bm_3_3_g5_1,
        bevel_width=0.003,
        explicit_sub_right=2, explicit_sub_left=2,
    )

    # --- STEP 3-4 (7 tuples / 14 pieces — Elbow Shield, Outer/Inner Forearm Cheeks & Orange Fins) ---
    def bm_3_4_b2_17_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts = [
            (-0.14, -0.18),
            (0.14, -0.18),
            (0.16, 0.08),
            (0.11, 0.20),
            (-0.11, 0.20),
            (-0.16, 0.08),
        ]
        bm_add_polygon_plate(bm, pts, -0.075, 0.075, plane='XY', back_chamfer=0.022, back_scale=0.82)
        return bm

    def bm_3_4_e4_fin_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, w=0.09, h=0.20, d=0.08, n_slats=3, slat_tilt_deg=24.0, frame_t=0.015, rot=(0.0, math.pi * 0.5, 0.0))
        return bm

    def bm_3_4_a8_liner_left() -> bmesh.types.BMesh:
        # Cleanly trimmed liner (sacrificial ⊗ molding tabs removed!)
        bm = bm_new()
        pts_zy = [
            (-0.19, -0.38),
            (0.18, -0.34),
            (0.21, 0.28),
            (-0.17, 0.36),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.032, 0.032, plane='ZY')
        return bm

    def bm_3_4_a5_cheek_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.23, -0.44),
            (0.21, -0.38),
            (0.26, 0.28),
            (0.12, 0.46),
            (-0.21, 0.42),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.048, 0.052, plane='ZY', front_chamfer=0.018, front_scale=0.86)
        # Stepped GK secondary armor plate
        sub_pts = [
            (-0.14, -0.28),
            (0.14, -0.24),
            (0.16, 0.20),
            (-0.13, 0.24),
        ]
        bm_add_polygon_plate(bm, sub_pts, 0.040, 0.072, plane='ZY', front_chamfer=0.012, front_scale=0.88)
        return bm

    ctx.spawn_mirrored_pair(
        step='3-4', runner='B2', part_id_right='17',
        pivot_left=(1.440, 6.200, -0.205),
        from_dir_left=(1.05, 0.25, -1.15),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_4_B2_17',
        bm_left_fn=bm_3_4_b2_17_left,
        bevel_width=0.007,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    # sub=2: Outer forearm cheek (E4(2), A8(17), A5(14))
    ctx.spawn_mirrored_pair(
        step='3-4', runner='E4', part_id_right='2',
        pivot_left=(1.655, 5.790, 0.175),
        from_dir_left=(1.65, 0.20, 0.65),
        rot_left=fore_rot_l,
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_4_E4_2',
        bm_left_fn=bm_3_4_e4_fin_left,
        bevel_width=0.003,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-4', runner='A8', part_id_right='17',
        pivot_left=(1.595, 5.640, 0.115),
        from_dir_left=(1.45, 0.05, 0.30),
        rot_left=fore_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_4_A8_17',
        bm_left_fn=bm_3_4_a8_liner_left,
        bevel_width=0.005,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-4', runner='A5', part_id_right='14',
        pivot_left=(1.635, 5.620, 0.120),
        from_dir_left=(1.60, 0.0, 0.35),
        rot_left=fore_rot_l,
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_4_A5_14',
        bm_left_fn=bm_3_4_a5_cheek_left,
        bevel_width=0.007,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    # sub=3: Inner forearm cheek (E4(3), A8(16), A5(15))
    ctx.spawn_mirrored_pair(
        step='3-4', runner='E4', part_id_right='3',
        pivot_left=(1.310, 5.790, 0.175),
        from_dir_left=(0.65, 0.20, 0.75),
        rot_left=(fore_rot_l[0], math.pi, fore_rot_l[2]),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_4_E4_3',
        bm_left_fn=bm_3_4_e4_fin_left,
        bevel_width=0.003,
        explicit_sub_right=3, explicit_sub_left=3,
    )
    ctx.spawn_mirrored_pair(
        step='3-4', runner='A8', part_id_right='16',
        pivot_left=(1.360, 5.640, 0.115),
        from_dir_left=(0.75, 0.05, 0.30),
        rot_left=fore_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_4_A8_16',
        bm_left_fn=bm_3_4_a8_liner_left,
        bevel_width=0.005,
        explicit_sub_right=3, explicit_sub_left=3,
    )
    ctx.spawn_mirrored_pair(
        step='3-4', runner='A5', part_id_right='15',
        pivot_left=(1.325, 5.620, 0.120),
        from_dir_left=(0.70, 0.0, 0.45),
        rot_left=(fore_rot_l[0], math.pi, fore_rot_l[2]),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_4_A5_15',
        bm_left_fn=bm_3_4_a5_cheek_left,
        bevel_width=0.007,
        explicit_sub_right=3, explicit_sub_left=3,
    )

    # --- STEP 3-5 (2 tuples / 4 pieces — Rear/Ulnar Forearm Spine & Closing Plate) ---
    def bm_3_5_a8_13_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.16, 0.56, 0.11, top_scale=(1.10, 1.0))
        return bm

    def bm_3_5_a5_12_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.22, 0.78, 0.10, chamfer=0.04, front_bevel=0.014, rot=(math.pi, 0.0, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='3-5', runner='A8', part_id_right='13',
        pivot_left=(1.480, 5.740, -0.055),
        from_dir_left=(0.85, 0.15, -0.95),
        rot_left=fore_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_5_A8_13',
        bm_left_fn=bm_3_5_a8_13_left,
        bevel_width=0.005,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-5', runner='A5', part_id_right='12',
        pivot_left=(1.480, 5.580, -0.085),
        from_dir_left=(0.85, 0.0, -1.15),
        rot_left=fore_rot_l,
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_5_A5_12',
        bm_left_fn=bm_3_5_a5_12_left,
        bevel_width=0.007,
        explicit_sub_right=1, explicit_sub_left=1,
    )

    # --- STEP 3-6 (1 tuple / 2 pieces — Octagonal Midnight Navy Wrist Cuff, MUST BE rx93_sub = 2!) ---
    def bm_3_6_a6_9() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.205, 0.118, 0.20, segs=8, axis='Y')
        return bm

    ctx.spawn_mirrored_pair(
        step='3-6', runner='A6', part_id_right='9',
        pivot_left=(1.520, 5.060, 0.255),
        from_dir_left=(0.95, -0.95, 0.20),
        rot_left=fore_rot_l,
        is_outer_armor=True, is_curved=False,
        chiral=False,
        mesh_key='M_3_6_A6_9_OctCuff',
        bm_left_fn=bm_3_6_a6_9,
        bevel_width=0.006,
        explicit_sub_right=2, explicit_sub_left=2,
    )

    # --- STEP 3-7 (5 tuples / 5 pieces — STRICTLY LEFT `side = +1` ONLY Beam Saber Holster!) ---
    # sub=1: C5(20) stowed saber hilt + A3(18) sliding rack sleeve + A2(14) navy sheath w/ 10-7 Shield hardpoint recess
    def bm_3_7_c5_20() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.044, 0.042, 0.52, segs=18, axis='Y')
        bm_add_annular_ring(bm, 0.056, 0.036, 0.055, segs=18, axis='Y', center=(0.0, 0.22, 0.0))
        return bm

    def bm_3_7_a3_18() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.072, 0.048, 0.64, segs=14, axis='Y')
        return bm

    def bm_3_7_a2_14() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.18, -0.48),
            (0.16, -0.44),
            (0.19, 0.34),
            (0.08, 0.50),
            (-0.16, 0.48),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.085, 0.085, plane='ZY', front_chamfer=0.020, front_scale=0.84)
        # 10-7 Shield mounting socket frame on outer +X cheek
        bm_add_u_arch(bm, span_z=0.18, arch_h=0.22, width_x=0.055, leg_t=0.04, crown_t=0.04, center=(0.085, -0.04, 0.06))
        return bm

    def bm_3_7_g6_6() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.045, 0.24, 0.055, chamfer=0.01, front_bevel=0.005)
        return bm

    def bm_3_7_a3_21() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.11, 0.48, 0.09, chamfer=0.02, front_bevel=0.008)
        return bm

    ctx.spawn_part(
        step='3-7', runner='C5', part_id='20', side=1,
        pivot_pos=(1.735, 6.080, -0.045),
        from_dir=(1.35, 1.25, -0.50),
        rot_three=fore_rot_l,
        is_outer_armor=False, is_curved=True,
        bm_fn=bm_3_7_c5_20,
        explicit_sub=1,
    )
    ctx.spawn_part(
        step='3-7', runner='A3', part_id='18', side=1,
        pivot_pos=(1.705, 5.680, 0.060),
        from_dir=(1.25, 0.15, -0.55),
        rot_three=fore_rot_l,
        is_outer_armor=False, is_curved=True,
        bm_fn=bm_3_7_a3_18,
        explicit_sub=1,
    )
    ctx.spawn_part(
        step='3-7', runner='A2', part_id='14', side=1,
        pivot_pos=(1.745, 5.650, 0.080),
        from_dir=(1.55, 0.18, -0.70),
        rot_three=fore_rot_l,
        is_outer_armor=True, is_curved=False,
        bevel_width=0.007,
        bm_fn=bm_3_7_a2_14,
        explicit_sub=1,
    )
    ctx.spawn_part(
        step='3-7', runner='G6', part_id='6', side=1,
        pivot_pos=(1.780, 5.760, -0.045),
        from_dir=(1.65, 0.25, -0.85),
        rot_three=fore_rot_l,
        is_outer_armor=True, is_curved=False,
        bevel_width=0.003,
        bm_fn=bm_3_7_g6_6,
        explicit_sub=2,
    )
    ctx.spawn_part(
        step='3-7', runner='A3', part_id='21', side=1,
        pivot_pos=(1.725, 5.640, -0.075),
        from_dir=(1.45, 0.10, -0.95),
        rot_three=fore_rot_l,
        is_outer_armor=False, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_3_7_a3_21,
        explicit_sub=2,
    )

    # --- STEP 3-8 (1 tuple / 1 piece — STRICTLY LEFT `side = +1` ONLY, MUST BE rx93_sub = 2!) ---
    def bm_3_8_g1_35() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.12, -0.10),
            (0.12, -0.08),
            (0.14, 0.10),
            (-0.11, 0.10),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.065, 0.065, plane='ZY', front_chamfer=0.015, front_scale=0.84)
        return bm

    ctx.spawn_part(
        step='3-8', runner='G1', part_id='35', side=1,
        pivot_pos=(1.765, 5.195, 0.185),
        from_dir=(1.45, -0.80, 0.15),
        rot_three=fore_rot_l,
        is_outer_armor=True, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_3_8_g1_35,
        explicit_sub=2,
    )

    # --- STEP 3-9 (5 tuples / 5 pieces — STRICTLY RIGHT `side = -1` ONLY Pearl White Aux Gauntlet Pod!) ---
    fore_rot_r = (-0.235, 0.0, -0.065)

    def bm_3_9_g6_7() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.048, 0.18, 0.055, chamfer=0.01, front_bevel=0.005)
        return bm

    def bm_3_9_g1_27() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, w=0.09, h=0.24, d=0.075, n_slats=3, slat_tilt_deg=22.0, frame_t=0.015, rot=(0.0, -math.pi * 0.5, 0.0))
        return bm

    def bm_3_9_a9_19() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.09, 0.52, 0.22, top_scale=(0.90, 0.94))
        return bm

    def bm_3_9_a1_shell_front() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.08, -0.28),
            (0.16, -0.24),
            (0.18, 0.22),
            (-0.06, 0.28),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.065, 0.065, plane='ZY', back_chamfer=0.018, back_scale=0.84)
        return bm

    def bm_3_9_a1_shell_rear() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.18, -0.26),
            (0.06, -0.28),
            (0.08, 0.26),
            (-0.16, 0.24),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.065, 0.065, plane='ZY', back_chamfer=0.018, back_scale=0.84)
        return bm

    ctx.spawn_part(
        step='3-9', runner='G6', part_id='7', side=-1,
        pivot_pos=(-1.790, 5.650, 0.240),
        from_dir=(-1.65, 0.15, 0.95),
        rot_three=fore_rot_r,
        is_outer_armor=True, is_curved=False,
        bevel_width=0.003,
        bm_fn=bm_3_9_g6_7,
        explicit_sub=1,
    )
    ctx.spawn_part(
        step='3-9', runner='G1', part_id='27', side=-1,
        pivot_pos=(-1.775, 5.630, 0.215),
        from_dir=(-1.60, 0.15, 0.85),
        rot_three=fore_rot_r,
        is_outer_armor=True, is_curved=False,
        bevel_width=0.004,
        bm_fn=bm_3_9_g1_27,
        explicit_sub=1,
    )
    ctx.spawn_part(
        step='3-9', runner='A9', part_id='19', side=-1,
        pivot_pos=(-1.685, 5.630, 0.130),
        from_dir=(-1.35, 0.10, 0.55),
        rot_three=fore_rot_r,
        is_outer_armor=False, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_3_9_a9_19,
        explicit_sub=1,
    )
    ctx.spawn_part(
        step='3-9', runner='A1', part_id='19', side=-1,
        pivot_pos=(-1.740, 5.650, 0.185),
        from_dir=(-1.55, 0.20, 0.80),
        rot_three=fore_rot_r,
        is_outer_armor=True, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_3_9_a1_shell_front,
        explicit_sub=2,
    )
    ctx.spawn_part(
        step='3-9', runner='A1', part_id='15', side=-1,
        pivot_pos=(-1.740, 5.610, 0.065),
        from_dir=(-1.55, 0.15, -0.55),
        rot_three=fore_rot_r,
        is_outer_armor=True, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_3_9_a1_shell_rear,
        explicit_sub=2,
    )

    # NOTE: Step 3-10 is a pure 0-part combine step -> 0 meshes emitted!

    # --- STEP 3-11 (14 tuples / 20 pieces — 2x 10-Piece Spatially Separated 1/100 MG Articulated Hands!) ---
    # Split tuples in kit.json: G4(13)x4 (2 in sub=1, 2 in sub=2) and B2(5)x4 (2 in sub=1, 2 in sub=2).
    hand_rot_l = (-0.12, 0.0, 0.05)

    def bm_3_11_g4_13_upper() -> bmesh.types.BMesh:
        bm = bm_new()
        # Upper ball-stem plugging directly into 3-3 G3(13) / 3-6 A6(9) wrist socket (`Y_max ~ 5.06`)
        bm_add_ellipsoid_dome(bm, 0.074, 0.074, 0.074, segs_u=16, segs_v=10, center=(0.0, 0.036, -0.008))
        bm_add_cylinder(bm, 0.054, 0.060, 0.085, segs=14, axis='Y', center=(0.0, -0.015, 0.0))
        return bm

    def bm_3_11_g4_13_lower() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_u_arch(bm, span_z=0.145, arch_h=0.082, width_x=0.118, leg_t=0.034, crown_t=0.032)
        return bm

    def bm_3_11_b2_5_upper_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.112, -0.056),
            (0.112, -0.050),
            (0.102, 0.060),
            (-0.102, 0.058),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.026, 0.032, plane='ZY', front_chamfer=0.011, front_scale=0.84)
        return bm

    def bm_3_11_b2_5_lower_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.118, -0.050),
            (0.118, -0.048),
            (0.112, 0.046),
            (-0.112, 0.046),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.024, 0.028, plane='ZY', front_chamfer=0.010, front_scale=0.86)
        for kz in (-0.082, -0.027, 0.027, 0.082):
            bm_add_cylinder(bm, 0.020, 0.020, 0.052, segs=10, axis='X', center=(0.01, -0.044, kz))
        return bm

    def bm_3_11_palm_core_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.112, 0.132, 0.215, top_scale=(0.94, 0.96))
        return bm

    def bm_3_11_palm_grip_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.062, 0.110, 0.175)
        bm_add_tapered_box(bm, 0.040, 0.036, 0.085, center=(-0.038, -0.012, 0.012))
        return bm

    def bm_3_11_thumb_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_articulated_digit(
            bm,
            seg_lengths=(0.070, 0.058),
            seg_angles_x=(-0.30, -0.45),
            width=0.042,
            thickness=0.042,
            rot=(0.0, 0.45, -0.25),
        )
        return bm

    def bm_3_11_index_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_articulated_digit(
            bm,
            seg_lengths=(0.074, 0.062, 0.046),
            seg_angles_x=(0.24, 0.56, 0.48),
            width=0.038,
            thickness=0.038,
        )
        return bm

    def bm_3_11_mid_ring_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_articulated_digit(
            bm,
            seg_lengths=(0.078, 0.065, 0.048),
            seg_angles_x=(0.30, 0.62, 0.52),
            width=0.038,
            thickness=0.037,
            center=(0.0, 0.0, 0.028),
        )
        bm_add_articulated_digit(
            bm,
            seg_lengths=(0.074, 0.061, 0.045),
            seg_angles_x=(0.32, 0.64, 0.54),
            width=0.037,
            thickness=0.036,
            center=(0.0, 0.0, -0.028),
        )
        return bm

    def bm_3_11_pinky_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_articulated_digit(
            bm,
            seg_lengths=(0.064, 0.054, 0.040),
            seg_angles_x=(0.35, 0.66, 0.55),
            width=0.035,
            thickness=0.035,
        )
        return bm

    # sub=1 allocations (G4(13)x2, B2(5)x2, A9(15), A9(16), A9(1), A9(2), A9(5), A9(6))
    ctx.spawn_mirrored_pair(
        step='3-11', runner='G4', part_id_right='13',
        pivot_left=(1.520, 4.985, 0.272),
        from_dir_left=(0.75, -0.95, 0.20),
        rot_left=hand_rot_l,
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_11_G4_13_Upper',
        bm_left_fn=bm_3_11_g4_13_upper,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-11', runner='B2', part_id_right='5',
        pivot_left=(1.618, 4.855, 0.298),
        from_dir_left=(1.25, -1.05, 0.35),
        rot_left=hand_rot_l,
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_11_B2_5_Upper',
        bm_left_fn=bm_3_11_b2_5_upper_left,
        bevel_width=0.004,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-11', runner='A9',
        part_id_right='15', part_id_left='16',
        pivot_left=(1.540, 4.715, 0.210),
        from_dir_left=(0.95, -1.25, -0.15),
        rot_left=hand_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_11_A9_Pinky',
        bm_left_fn=bm_3_11_pinky_left,
        bevel_width=0.003,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-11', runner='A9',
        part_id_right='1', part_id_left='2',
        pivot_left=(1.540, 4.820, 0.305),
        from_dir_left=(0.85, -1.15, 0.25),
        rot_left=hand_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_11_A9_PalmCore',
        bm_left_fn=bm_3_11_palm_core_left,
        bevel_width=0.004,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-11', runner='A9',
        part_id_right='5', part_id_left='6',
        pivot_left=(1.425, 4.790, 0.420),
        from_dir_left=(0.55, -1.15, 0.55),
        rot_left=hand_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_11_A9_Thumb',
        bm_left_fn=bm_3_11_thumb_left,
        bevel_width=0.003,
        explicit_sub_right=1, explicit_sub_left=1,
    )

    # sub=2 allocations (G4(13)x2, B2(5)x2, A9(3), A9(4), A9(7), A9(8), A9(11), A9(12))
    ctx.spawn_mirrored_pair(
        step='3-11', runner='G4', part_id_right='13',
        pivot_left=(1.520, 4.895, 0.292),
        from_dir_left=(0.80, -1.05, 0.25),
        rot_left=hand_rot_l,
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_11_G4_13_Lower',
        bm_left_fn=bm_3_11_g4_13_lower,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-11', runner='B2', part_id_right='5',
        pivot_left=(1.626, 4.745, 0.315),
        from_dir_left=(1.35, -1.15, 0.40),
        rot_left=hand_rot_l,
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_11_B2_5_Lower',
        bm_left_fn=bm_3_11_b2_5_lower_left,
        bevel_width=0.004,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-11', runner='A9',
        part_id_right='3', part_id_left='4',
        pivot_left=(1.465, 4.790, 0.332),
        from_dir_left=(0.65, -1.20, 0.35),
        rot_left=hand_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_11_A9_PalmGrip',
        bm_left_fn=bm_3_11_palm_grip_left,
        bevel_width=0.004,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-11', runner='A9',
        part_id_right='7', part_id_left='8',
        pivot_left=(1.515, 4.720, 0.408),
        from_dir_left=(0.85, -1.30, 0.55),
        rot_left=hand_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_11_A9_Index',
        bm_left_fn=bm_3_11_index_left,
        bevel_width=0.003,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-11', runner='A9',
        part_id_right='11', part_id_left='12',
        pivot_left=(1.528, 4.715, 0.310),
        from_dir_left=(0.90, -1.30, 0.30),
        rot_left=hand_rot_l,
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_11_A9_MidRing',
        bm_left_fn=bm_3_11_mid_ring_left,
        bevel_width=0.003,
        explicit_sub_right=2, explicit_sub_left=2,
    )


# ---------------------------------------------------------------------------
# Part 2: 28-Piece-Per-Shoulder Fortune Meow GK Pauldron (3-12..3-14)
#         + 5-Piece Spherical Armpit Collar Seal (3-16)
# ---------------------------------------------------------------------------

def _build_shoulders_and_collar_seals(ctx: RX93BuildContext) -> None:
    # --- STEP 3-12 (12 tuples / 26 pieces = 13 discrete layered pieces on EACH shoulder!) ---
    # Keep world Z normals on A5(7) (+Z) and A5(9) (-Z) dead-flat [0, 0, ±1] for DZ-03 raycasts,
    # while sculpting the authentic upward-swept Fortune Meow Ver.CMM wing contours into XY!

    # sub=1: Front Flap (A6(11)x2, G2(7)x2 [inst 0,1], A5(7)x2, A5(10)x2)
    def bm_3_12_a6_11_left() -> bmesh.types.BMesh:
        # Upward-swept Dark-Slate Navy polygonal front backing bezel (`pivot_left = (1.520, 7.555, 0.345)`)
        bm = bm_new()
        pts = [
            (-0.50, -0.24),
            (0.08, -0.28),
            (0.49, -0.06),
            (0.54, 0.22),
            (0.32, 0.28),
            (-0.48, 0.19),
        ]
        bm_add_polygon_plate(bm, pts, -0.070, 0.060, plane='XY', front_chamfer=0.014, front_scale=0.96)
        return bm

    def bm_3_12_g2_7_shared() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_hollow_vernier_bell(bm, r_base=0.036, r_mouth=0.044, length=0.14, wall_t=0.010, segs=18, axis='Z', inner_pin=True)
        return bm

    def bm_3_12_a5_7_left() -> bmesh.types.BMesh:
        # Upward-swept multi-facet cool-gray front main armor shield (`pivot_left = (1.480, 7.550, 0.445)`)
        # 1) Medial lip reaches x_local = -0.47 -> X_world = +1.010 (overlaps 2-9 chest X_max = +1.080!)
        # 2) Medial stepped GK armor panel (`X_world in [1.01, 1.24]`) creates the inner vertical GK break seen in image.png!
        # 3) Main emblem shield (`X_world in [1.255, 1.765], Y_world in [7.30, 7.82]`) sweeps upward toward the wingtip
        #    while keeping `[1.28..1.74, 7.35..7.78]` 100% planar at Z_world = +0.492 (`normal = [0, 0, +1]`) for DZ-03!
        bm = bm_new()
        med_pts = [
            (-0.470, -0.225),
            (-0.240, -0.250),
            (-0.240, 0.205),
            (-0.455, 0.175),
        ]
        bm_add_polygon_plate(bm, med_pts, -0.048, 0.027, plane='XY', front_chamfer=0.008, front_scale=0.92)

        bm_add_tapered_box(bm, 0.06, 0.40, 0.045, center=(-0.232, -0.01, -0.022))
        main_pts = [
            (-0.224, -0.255),
            (0.145, -0.250),
            (0.285, -0.150),
            (0.285, 0.260),
            (0.120, 0.275),
            (-0.224, 0.215),
        ]
        bm_add_polygon_plate(bm, main_pts, -0.048, 0.047, plane='XY', front_chamfer=0.010, front_scale=0.95)
        return bm

    def bm_3_12_a5_10_left() -> bmesh.types.BMesh:
        # Upward-swept stepped outer cool-gray front wing plate (`pivot_left = (1.900, 7.590, 0.435)`)
        # Spans X_world in [1.782, 2.055], separated from A5(7) by crisp 0.017u panel seam exposing A6(11) & G2(7)!
        bm = bm_new()
        pts = [
            (-0.118, -0.180),
            (0.095, -0.045),
            (0.155, 0.155),
            (0.115, 0.245),
            (-0.118, 0.225),
            (-0.118, 0.020),
            (-0.072, -0.030),  # lateral vernier cutout revealing G2(7) chrome nozzle!
            (-0.118, -0.080),
        ]
        bm_add_polygon_plate(bm, pts, -0.042, 0.042, plane='XY', front_chamfer=0.010, front_scale=0.90)
        return bm

    ctx.spawn_mirrored_pair(
        step='3-12', runner='A6', part_id_right='11',
        pivot_left=(1.520, 7.555, 0.345),
        from_dir_left=(0.85, 0.20, 1.25),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_A6_11',
        bm_left_fn=bm_3_12_a6_11_left,
        bevel_width=0.006,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='G2', part_id_right='7',
        pivot_left=(1.885, 7.555, 0.375),
        from_dir_left=(1.15, 0.15, 1.35),
        rot_left=(0.0, math.pi * 0.5, 0.0),
        is_outer_armor=True, is_curved=True,
        chiral=False,
        mesh_key='M_3_12_G2_7_Shared',
        bm_left_fn=bm_3_12_g2_7_shared,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='A5', part_id_right='7',
        pivot_left=(1.480, 7.550, 0.445),
        from_dir_left=(0.75, 0.22, 1.48),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_A5_7',
        bm_left_fn=bm_3_12_a5_7_left,
        bevel_width=0.003,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='A5', part_id_right='10',
        pivot_left=(1.900, 7.590, 0.435),
        from_dir_left=(1.15, 0.15, 1.45),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_A5_10',
        bm_left_fn=bm_3_12_a5_10_left,
        bevel_width=0.004,
        explicit_sub_right=1, explicit_sub_left=1,
    )

    # sub=2: Rear Flap (A6(12)x2, G2(7)x2 [inst 2,3], A5(9)x2, A5(8)x2)
    def bm_3_12_a6_12_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts = [
            (-0.50, -0.24),
            (0.08, -0.28),
            (0.49, -0.06),
            (0.54, 0.22),
            (0.32, 0.28),
            (-0.48, 0.19),
        ]
        bm_add_polygon_plate(bm, pts, -0.060, 0.070, plane='XY', back_chamfer=0.014, back_scale=0.96)
        return bm

    def bm_3_12_a5_9_left() -> bmesh.types.BMesh:
        bm = bm_new()
        med_pts = [
            (-0.470, -0.225),
            (-0.240, -0.250),
            (-0.240, 0.205),
            (-0.455, 0.175),
        ]
        bm_add_polygon_plate(bm, med_pts, -0.027, 0.048, plane='XY', back_chamfer=0.008, back_scale=0.92)
        bm_add_tapered_box(bm, 0.06, 0.40, 0.045, center=(-0.232, -0.01, 0.022))
        main_pts = [
            (-0.224, -0.255),
            (0.145, -0.250),
            (0.285, -0.150),
            (0.285, 0.260),
            (0.120, 0.275),
            (-0.224, 0.215),
        ]
        bm_add_polygon_plate(bm, main_pts, -0.047, 0.048, plane='XY', back_chamfer=0.010, back_scale=0.95)
        return bm

    def bm_3_12_a5_8_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts = [
            (-0.118, -0.180),
            (0.095, -0.045),
            (0.155, 0.155),
            (0.115, 0.245),
            (-0.118, 0.225),
            (-0.118, 0.020),
            (-0.072, -0.030),
            (-0.118, -0.080),
        ]
        bm_add_polygon_plate(bm, pts, -0.042, 0.042, plane='XY', back_chamfer=0.010, back_scale=0.90)
        return bm

    ctx.spawn_mirrored_pair(
        step='3-12', runner='A6', part_id_right='12',
        pivot_left=(1.520, 7.555, -0.345),
        from_dir_left=(0.85, 0.20, -1.25),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_A6_12',
        bm_left_fn=bm_3_12_a6_12_left,
        bevel_width=0.006,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='G2', part_id_right='7',
        pivot_left=(1.885, 7.555, -0.375),
        from_dir_left=(1.15, 0.15, -1.35),
        rot_left=(0.0, math.pi * 0.5, 0.0),
        is_outer_armor=True, is_curved=True,
        chiral=False,
        mesh_key='M_3_12_G2_7_Shared',
        bm_left_fn=bm_3_12_g2_7_shared,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='A5', part_id_right='9',
        pivot_left=(1.480, 7.550, -0.445),
        from_dir_left=(0.75, 0.22, -1.48),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_A5_9',
        bm_left_fn=bm_3_12_a5_9_left,
        bevel_width=0.003,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='A5', part_id_right='8',
        pivot_left=(1.900, 7.590, -0.435),
        from_dir_left=(1.15, 0.15, -1.45),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_A5_8',
        bm_left_fn=bm_3_12_a5_8_left,
        bevel_width=0.004,
        explicit_sub_right=2, explicit_sub_left=2,
    )

    # sub=3: Pitched Roof & Sleek Low-Profile Twin U-Arches (E5(9)x2, E5(3)x2, A5(11)x2, A8(14)x2, G1(12)x2)
    def bm_3_12_e5_9_left() -> bmesh.types.BMesh:
        # Sleek low-profile medial burnt-orange/gold inverted-U collar arch (`|X| in [1.01, 1.27]`, Z in [-0.38, +0.38])
        bm = bm_new()
        bm_add_u_arch(bm, span_z=0.76, arch_h=0.145, width_x=0.25, leg_t=0.075, crown_t=0.048, pitch_y_across_x=0.04)
        return bm

    def bm_3_12_e5_3_left() -> bmesh.types.BMesh:
        # Sleek low-profile lateral swept burnt-orange/gold inverted-U thruster arch (`|X| in [1.62, 1.94]`, Z in [-0.37, +0.37])
        bm = bm_new()
        bm_add_u_arch(bm, span_z=0.74, arch_h=0.155, width_x=0.30, leg_t=0.075, crown_t=0.052, pitch_y_across_x=0.06)
        return bm

    def bm_3_12_a5_11_left() -> bmesh.types.BMesh:
        # Sharp tapered Fortune Meow outer winglet tip hood (`|X| in [1.96, 2.24]`)
        bm = bm_new()
        pts_xy = [
            (-0.14, -0.050),
            (0.14, 0.030),
            (0.08, 0.095),
            (-0.14, 0.065),
        ]
        bm_add_polygon_plate(bm, pts_xy, -0.22, 0.22, plane='XY', front_chamfer=0.040, front_scale=0.76, back_chamfer=0.040, back_scale=0.76)
        return bm

    def bm_3_12_a8_14_left() -> bmesh.types.BMesh:
        # Upward-swept (~18 deg) gunmetal U-channel dorsal roof beam (`is_outer_armor=False`)
        bm = bm_new()
        bm_add_u_arch(bm, span_z=0.64, arch_h=0.16, width_x=0.96, leg_t=0.062, crown_t=0.052, pitch_y_across_x=0.16)
        return bm

    def bm_3_12_g1_12_left() -> bmesh.types.BMesh:
        # Slotted yellow-orange crown/belly vent pin under A5(11) (`|X| in [1.98, 2.16]`)
        bm = bm_new()
        bm_add_louver_vent(bm, w=0.26, h=0.095, d=0.16, n_slats=3, slat_tilt_deg=20.0, frame_t=0.018, rot=(0.0, math.pi * 0.5, 0.14))
        return bm

    ctx.spawn_mirrored_pair(
        step='3-12', runner='E5', part_id_right='9',
        pivot_left=(1.145, 7.800, 0.0),
        from_dir_left=(0.65, 1.25, 0.0),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_E5_9',
        bm_left_fn=bm_3_12_e5_9_left,
        bevel_width=0.005,
        explicit_sub_right=3, explicit_sub_left=3,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='E5', part_id_right='3',
        pivot_left=(1.780, 7.885, 0.0),
        from_dir_left=(1.05, 1.35, 0.0),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_E5_3',
        bm_left_fn=bm_3_12_e5_3_left,
        bevel_width=0.005,
        explicit_sub_right=3, explicit_sub_left=3,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='A5', part_id_right='11',
        pivot_left=(2.100, 7.885, 0.0),
        from_dir_left=(1.35, 1.10, 0.0),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_A5_11',
        bm_left_fn=bm_3_12_a5_11_left,
        bevel_width=0.006,
        explicit_sub_right=3, explicit_sub_left=3,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='A8', part_id_right='14',
        pivot_left=(1.550, 7.800, 0.0),
        from_dir_left=(0.85, 1.05, 0.0),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_A8_14',
        bm_left_fn=bm_3_12_a8_14_left,
        bevel_width=0.006,
        explicit_sub_right=3, explicit_sub_left=3,
    )
    ctx.spawn_mirrored_pair(
        step='3-12', runner='G1', part_id_right='12',
        pivot_left=(2.065, 7.795, 0.0),
        from_dir_left=(1.25, 0.85, 0.0),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_12_G1_12',
        bm_left_fn=bm_3_12_g1_12_left,
        bevel_width=0.004,
        explicit_sub_right=3, explicit_sub_left=3,
    )

    # --- STEP 3-13 (5 tuples / 12 pieces = 6 pieces per shoulder) ---
    # sub=1: Inner shoulder chassis U-trough A8(15)x2 + top hinge lock A8(11)x2
    def bm_3_13_a8_11_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.22, 0.09, 0.34, chamfer=0.03, front_bevel=0.01)
        return bm

    def bm_3_13_a8_15_left() -> bmesh.types.BMesh:
        bm = bm_new()
        #Inverted U rotated 180 -> floor U-trough cradling shoulder core!
        bm_add_u_arch(bm, span_z=0.54, arch_h=0.20, width_x=0.56, leg_t=0.065, crown_t=0.055, rot=(math.pi, 0.0, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='3-13', runner='A8', part_id_right='11',
        pivot_left=(1.320, 7.640, 0.0),
        from_dir_left=(0.75, 0.80, -0.25),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_13_A8_11',
        bm_left_fn=bm_3_13_a8_11_left,
        bevel_width=0.005,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-13', runner='A8', part_id_right='15',
        pivot_left=(1.560, 7.510, 0.0),
        from_dir_left=(0.90, 0.55, -0.30),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_13_A8_15',
        bm_left_fn=bm_3_13_a8_15_left,
        bevel_width=0.006,
        explicit_sub_right=1, explicit_sub_left=1,
    )

    # sub=2: Protruding lateral twin-vernier pod (G2(1)x4 [2 per shoulder at Z=±0.11], A5(2)x2, A5(3)x2)
    def bm_3_13_g2_1_bell() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_hollow_vernier_bell(bm, r_base=0.052, r_mouth=0.074, length=0.145, wall_t=0.012, segs=24, axis='Z', inner_pin=True)
        return bm

    def bm_3_13_a5_2_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.36, 0.24, 0.11, chamfer=0.04, front_bevel=0.014, rot=(0.0, math.pi * 0.5, 0.0))
        return bm

    def bm_3_13_a5_3_left() -> bmesh.types.BMesh:
        bm = bm_new()
        # Twin-port outer fascia shroud framing the 2 chrome vernier bells at Z = ±0.11
        bm_add_annular_ring(bm, 0.095, 0.075, 0.085, segs=16, axis='X', center=(0.0, 0.0, 0.11))
        bm_add_annular_ring(bm, 0.095, 0.075, 0.085, segs=16, axis='X', center=(0.0, 0.0, -0.11))
        bm_add_tapered_box(bm, 0.075, 0.16, 0.07, center=(0.0, 0.0, 0.0))
        return bm

    # Spawn all 4 G2(1) chrome vernier bells sharing ONE single revolved mesh datablock!
    for s in (-1, 1):
        for z_off in (0.11, -0.11):
            ctx.spawn_part(
                step='3-13', runner='G2', part_id='1', side=s,
                pivot_pos=(s * 2.025, 7.600, z_off),
                from_dir=(s * 1.45, 0.35, 0.22 if z_off > 0 else -0.22),
                rot_three=(0.0, s * math.pi * 0.5, 0.0),
                is_outer_armor=False, is_curved=True,
                mesh_key='M_3_13_G2_1_VernierBell',
                bm_fn=bm_3_13_g2_1_bell,
                explicit_sub=2,
            )

    ctx.spawn_mirrored_pair(
        step='3-13', runner='A5', part_id_right='2',
        pivot_left=(1.915, 7.600, 0.0),
        from_dir_left=(1.30, 0.30, 0.0),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_13_A5_2',
        bm_left_fn=bm_3_13_a5_2_left,
        bevel_width=0.006,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-13', runner='A5', part_id_right='3',
        pivot_left=(2.005, 7.600, 0.0),
        from_dir_left=(1.55, 0.30, 0.0),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_13_A5_3',
        bm_left_fn=bm_3_13_a5_3_left,
        bevel_width=0.005,
        explicit_sub_right=2, explicit_sub_left=2,
    )

    # --- STEP 3-14 (9 tuples / 18 pieces = 9 pieces per shoulder) ---
    # sub=1: Prominent lower-outer yellow trapezoidal intake vent pod (G1(20)x2, G1(19)x2, A8(3)x2, A5(1)x2)
    def bm_3_14_g1_20_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, w=0.26, h=0.14, d=0.10, n_slats=3, slat_tilt_deg=24.0, frame_t=0.020, top_w_scale=0.86, rot=(0.12, 0.18, 0.08))
        return bm

    def bm_3_14_g1_19_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(bm, w=0.26, h=0.14, d=0.10, n_slats=3, slat_tilt_deg=24.0, frame_t=0.020, top_w_scale=0.86, rot=(math.pi - 0.12, -0.18, 0.08))
        return bm

    def bm_3_14_a8_3_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.24, 0.14, 0.28, top_scale=(1.08, 1.04))
        return bm

    def bm_3_14_a5_1_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_xz = [
            (-0.15, 0.18),
            (-0.13, -0.18),
            (0.15, -0.16),
            (0.15, 0.16),
        ]
        bm_add_polygon_plate(bm, pts_xz, -0.055, 0.045, plane='XZ', back_chamfer=0.016, back_scale=0.84)
        return bm

    ctx.spawn_mirrored_pair(
        step='3-14', runner='G1', part_id_right='20',
        pivot_left=(1.815, 7.285, 0.155),
        from_dir_left=(1.20, -0.65, 0.45),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_14_G1_20',
        bm_left_fn=bm_3_14_g1_20_left,
        bevel_width=0.004,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-14', runner='G1', part_id_right='19',
        pivot_left=(1.815, 7.285, -0.155),
        from_dir_left=(1.20, -0.65, -0.45),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_14_G1_19',
        bm_left_fn=bm_3_14_g1_19_left,
        bevel_width=0.004,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-14', runner='A8', part_id_right='3',
        pivot_left=(1.790, 7.310, 0.0),
        from_dir_left=(1.10, -0.55, 0.0),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_14_A8_3',
        bm_left_fn=bm_3_14_a8_3_left,
        bevel_width=0.005,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='3-14', runner='A5', part_id_right='1',
        pivot_left=(1.800, 7.215, 0.0),
        from_dir_left=(1.25, -0.80, 0.0),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_3_14_A5_1',
        bm_left_fn=bm_3_14_a5_1_left,
        bevel_width=0.006,
        explicit_sub_right=1, explicit_sub_left=1,
    )

    # sub=2: Circular shoulder suspension & socket ring (G3(16)x2, A8(2)x2, A8(1)x2, A8(8)x2 — all is_outer=False)
    def bm_3_14_g3_16() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.125, 0.078, 0.18, segs=20, axis='X')
        return bm

    def bm_3_14_a8_2() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.165, 0.118, 0.18, segs=20, axis='X')
        return bm

    def bm_3_14_a8_1_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.16, 0.22, 0.09, chamfer=0.03, front_bevel=0.01)
        return bm

    def bm_3_14_a8_8() -> bmesh.types.BMesh:
        bm = bm_new()
        # Large downward suspension ring overlapping 3-2 G4(9) bicep top (`Y_min ~ 7.07 <= 7.26`)!
        bm_add_annular_ring(bm, 0.195, 0.130, 0.16, segs=22, axis='X')
        bm_add_annular_ring(bm, 0.165, 0.110, 0.10, segs=20, axis='Y', center=(0.0, -0.14, 0.0))
        return bm

    def bm_3_14_a8_6_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.24, 0.16, 0.30, chamfer=0.04, front_bevel=0.012)
        return bm

    ctx.spawn_mirrored_pair(
        step='3-14', runner='G3', part_id_right='16',
        pivot_left=(1.195, 7.360, 0.0),
        from_dir_left=(0.75, 0.35, 0.0),
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_14_G3_16',
        bm_left_fn=bm_3_14_g3_16,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-14', runner='A8', part_id_right='2',
        pivot_left=(1.280, 7.360, 0.0),
        from_dir_left=(0.85, 0.35, 0.25),
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_14_A8_2',
        bm_left_fn=bm_3_14_a8_2,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-14', runner='A8', part_id_right='1',
        pivot_left=(1.285, 7.365, -0.145),
        from_dir_left=(0.85, 0.35, -0.45),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_14_A8_1',
        bm_left_fn=bm_3_14_a8_1_left,
        bevel_width=0.005,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-14', runner='A8', part_id_right='8',
        pivot_left=(1.350, 7.280, 0.0),
        from_dir_left=(0.90, -0.35, 0.0),
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_14_A8_8',
        bm_left_fn=bm_3_14_a8_8,
        explicit_sub_right=2, explicit_sub_left=2,
    )
    ctx.spawn_mirrored_pair(
        step='3-14', runner='A8', part_id_right='6',
        pivot_left=(1.655, 7.580, 0.0),
        from_dir_left=(1.05, 0.65, 0.0),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_3_14_A8_6',
        bm_left_fn=bm_3_14_a8_6_left,
        bevel_width=0.005,
        explicit_sub_right=3, explicit_sub_left=3,
    )

    # NOTE: Step 3-15 is a pure 0-part combine step -> 0 meshes emitted!

    # --- STEP 3-16 (4 tuples / 5 pieces — Spherical Midnight Navy Armpit Collar Shrouds & Coupling Seal!) ---
    # Completely encloses 2-6 shoulder swing peg between 2-9 chest cowl (|X|_max=1.08) and 3-14 ring (|X|_min=1.13)
    # with 0.000u <= 0.02u BVH contact and ZERO exposed peg from every camera angle!
    def bm_3_16_a6_shroud_left() -> bmesh.types.BMesh:
        bm = bm_new()
        # Armored spherical/domed shoulder socket shroud (`|X| in [0.96, 1.30] around pivot +1.13`)
        bm_add_ellipsoid_dome(bm, 0.175, 0.215, 0.215, segs_u=22, segs_v=14)
        # Sculpted equatorial GK collar flange ring
        bm_add_annular_ring(bm, 0.228, 0.145, 0.095, segs=22, axis='X', center=(-0.03, 0.0, 0.0))
        return bm

    def bm_3_16_b3_11() -> bmesh.types.BMesh:
        # Internal gunmetal annular washer (`⊗` sacrificial tab trimmed!)
        bm = bm_new()
        bm_add_annular_ring(bm, 0.155, 0.088, 0.065, segs=20, axis='X')
        return bm

    def bm_3_16_c6_2() -> bmesh.types.BMesh:
        # Central collar & cross-clavicle structural coupling ring (`side=0`, `X=0.000`)
        bm = bm_new()
        # Upper neck collar seal ring (`Y_world ~ 7.80` hugging 1-2 G3(3) & 2-4 A1(16))
        bm_add_annular_ring(bm, 0.165, 0.102, 0.085, segs=20, axis='Y', center=(0.0, 0.220, -0.005))
        # Internal cross-clavicle axle coupling bridge inside upper thorax (`X in [-1.02, +1.02] at Y_world = 7.36`)
        bm_add_tapered_box(bm, 2.04, 0.12, 0.16, center=(0.0, -0.220, 0.0))
        bm_add_tapered_box(bm, 0.24, 0.36, 0.16, center=(0.0, 0.0, -0.02))
        return bm

    ctx.spawn_mirrored_pair(
        step='3-16', runner='A6',
        part_id_right='3', part_id_left='2',
        pivot_left=(1.130, 7.360, 0.0),
        from_dir_left=(1.15, 0.35, 0.0),
        is_outer_armor=True, is_curved=True,
        chiral=True,
        mesh_key='M_3_16_A6_ArmpitShroud',
        bm_left_fn=bm_3_16_a6_shroud_left,
        explicit_sub_right=1, explicit_sub_left=1,
        order_sides=(-1, 1),
    )
    ctx.spawn_mirrored_pair(
        step='3-16', runner='B3', part_id_right='11',
        pivot_left=(1.030, 7.360, 0.0),
        from_dir_left=(0.95, 0.25, 0.35),
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_3_16_B3_11_Washer',
        bm_left_fn=bm_3_16_b3_11,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_part(
        step='3-16', runner='C6', part_id='2', side=0,
        pivot_pos=(0.0, 7.580, 0.0),
        from_dir=(0.0, 0.85, 0.0),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_3_16_c6_2,
        explicit_sub=1,
    )


def build_sec03_shoulders_arms(ctx: RX93BuildContext) -> None:
    """Populate SEC-03 (Arms, Hands, 28-pc/side Shoulders & Collar Seals: 80 tuples / 140 pcs) into `ctx`."""
    _build_arms_and_hands(ctx)
    _build_shoulders_and_collar_seals(ctx)
