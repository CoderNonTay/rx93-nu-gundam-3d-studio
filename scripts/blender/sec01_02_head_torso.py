"""
Section 01 (Head Unit, Steps 1-1..1-3: 13 tuples / 13 pieces) &
Section 02 (Torso, Psycho-Frame Cockpit & Pull-Out Shoulder Sockets, Steps 2-1..2-10: 56 tuples / 60 pieces)
GK Hard-Surface Sculpt Builders in Seated Three.js Y-Up Coordinates.
"""

from __future__ import annotations

import math
import bmesh

from rx93_lib import (
    RX93BuildContext,
    bm_add_annular_ring,
    bm_add_cylinder,
    bm_add_ellipsoid_dome,
    bm_add_gundam_face_mask,
    bm_add_louver_vent,
    bm_add_oct_plate,
    bm_add_polygon_plate,
    bm_add_tapered_box,
    bm_add_u_arch,
    bm_new,
)


# ---------------------------------------------------------------------------
# SEC-01: Fortune Meow GK Head Unit (Steps 1-1 .. 1-3, 13 tuples / 13 pieces)
# Seated Head Center: ~[0.000, 8.340, 0.020]
# ---------------------------------------------------------------------------

def _build_sec01_head(ctx: RX93BuildContext) -> None:
    # --- STEP 1-1 (6 tuples / 6 pieces) ---
    # sub=1: G6(4) rear clear-pink occipital sensor bar
    def bm_1_1_g6_4() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.082, 0.056, 0.21, chamfer=0.012, front_bevel=0.006, center=(0.0, 0.0, 0.0))
        bm_add_oct_plate(bm, 0.098, 0.072, 0.054, chamfer=0.014, front_bevel=0.006, center=(0.0, 0.006, -0.115))
        return bm

    ctx.spawn_part(
        step='1-1', runner='G6', part_id='4', side=0,
        pivot_pos=(0.0, 8.370, -0.090),
        from_dir=(0.0, 0.06, -0.98),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.003,
        bm_fn=bm_1_1_g6_4,
        explicit_sub=1,
    )

    # sub=1: G5(6) twin-eye emerald optic block (DZ-01 #181 foil landing faces at [±0.086, 8.344, +0.272], normals [∓0.2182, 0, +0.9759])
    def bm_1_1_g5_6() -> bmesh.types.BMesh:
        bm = bm_new()
        # Central optical light-pipe manifold block
        bm_add_tapered_box(bm, 0.12, 0.10, 0.10, top_scale=(0.88, 0.92), center=(0.0, 0.005, -0.022))
        # Dark nasal bridge divider bar between twin eyes
        bm_add_tapered_box(bm, 0.030, 0.048, 0.052, center=(0.0, 0.012, 0.056))
        # Upper forehead light-pipe tab
        bm_add_oct_plate(bm, 0.078, 0.054, 0.090, chamfer=0.012, front_bevel=0.005, center=(0.0, 0.074, -0.016))
        # Fierce tapered Gundam twin-eye polygons matching DZ-01 #181 normal (ry = -s * 0.22)
        for s in (-1.0, 1.0):
            eye_pts = [
                (-0.048, -0.018),
                (0.048, -0.015),
                (0.054, 0.021),
                (-0.044, 0.016),
            ]
            bm_add_polygon_plate(
                bm, eye_pts, -0.024, 0.020,
                plane='XY', front_chamfer=0.0, front_scale=1.0,
                center=(s * 0.086, 0.014, 0.062),
                rot=(0.0, -s * 0.22, s * 0.12),
            )
        return bm

    ctx.spawn_part(
        step='1-1', runner='G5', part_id='6', side=0,
        pivot_pos=(0.0, 8.330, 0.190),
        from_dir=(0.0, 0.10, 0.56),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.0,  # preserve razor-flat twin-eye optical facets for DZ-01 #181 raycast
        bm_fn=bm_1_1_g5_6,
        explicit_sub=1,
    )

    # sub=2: A1(7) chiseled MG Ver.Ka face mask w/ 2 crisp horizontal mouth-vent slots & sharp chin (Y_max <= 8.308)
    def bm_1_1_a1_7() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_gundam_face_mask(bm, w=0.246, h=0.192, d=0.148)
        return bm

    ctx.spawn_part(
        step='1-1', runner='A1', part_id='7', side=0,
        pivot_pos=(0.0, 8.210, 0.252),
        from_dir=(0.0, -0.10, 1.18),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.003,
        bm_fn=bm_1_1_a1_7,
        explicit_sub=2,
    )

    # sub=3: A2(7) Right (-1) & A2(6) Left (+1) inner cranium shells w/ 60mm temple vulcan port & ear hub
    def bm_1_1_a2_skull_left() -> bmesh.types.BMesh:
        bm = bm_new()
        skull_pts = [
            (-0.18, -0.15),
            (0.14, -0.13),
            (0.17, 0.04),
            (0.10, 0.17),
            (-0.10, 0.18),
            (-0.20, 0.04),
        ]
        bm_add_polygon_plate(
            bm, skull_pts, -0.058, 0.062,
            plane='ZY', front_chamfer=0.018, front_scale=0.86,
            center=(0.0, 0.0, 0.0),
        )
        bm_add_cylinder(bm, 0.066, 0.058, 0.072, segs=16, axis='X', center=(0.054, -0.012, -0.012))
        bm_add_annular_ring(bm, 0.025, 0.012, 0.095, segs=12, axis='Z', center=(0.044, 0.112, 0.135))
        bm_add_tapered_box(bm, 0.12, 0.082, 0.15, center=(-0.055, -0.145, -0.010))
        return bm

    ctx.spawn_mirrored_pair(
        step='1-1', runner='A2',
        part_id_right='7', part_id_left='6',
        pivot_left=(0.145, 8.330, -0.030),
        from_dir_left=(0.98, 0.12, -0.25),
        is_outer_armor=False, is_curved=True,
        chiral=True,
        mesh_key='M_1_1_A2_SkullHalf',
        bm_left_fn=bm_1_1_a2_skull_left,
        explicit_sub_right=3, explicit_sub_left=3,
        order_sides=(-1, 1),
    )

    # sub=3: C3(8) U-shaped Midnight Navy brow shadow band (tucked cleanly under helmet brow V-scowl!)
    def bm_1_1_c3_8() -> bmesh.types.BMesh:
        bm = bm_new()
        u_pts = [
            (-0.21, 0.14),
            (-0.18, -0.20),
            (0.0, -0.245),
            (0.18, -0.20),
            (0.21, 0.14),
            (0.14, 0.14),
            (0.11, -0.15),
            (0.0, -0.180),
            (-0.11, -0.15),
            (-0.14, 0.14),
        ]
        bm_add_polygon_plate(bm, u_pts, -0.026, 0.028, plane='XZ')
        return bm

    ctx.spawn_part(
        step='1-1', runner='C3', part_id='8', side=0,
        pivot_pos=(0.0, 8.402, 0.025),
        from_dir=(0.0, 0.78, -0.55),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.004,
        bm_fn=bm_1_1_c3_8,
        explicit_sub=3,
    )

    # --- STEP 1-2 (4 tuples / 4 pieces; sub=1 and sub=3 ONLY!) ---
    # sub=1: G6(8) sagittal top main camera clear-pink optical bar
    def bm_1_2_g6_8() -> bmesh.types.BMesh:
        bm = bm_new()
        pts = [
            (-0.18, -0.032),
            (0.19, -0.026),
            (0.16, 0.038),
            (-0.15, 0.036),
        ]
        bm_add_polygon_plate(bm, pts, -0.044, 0.044, plane='ZY', front_chamfer=0.006, front_scale=0.92)
        return bm

    ctx.spawn_part(
        step='1-2', runner='G6', part_id='8', side=0,
        pivot_pos=(0.0, 8.645, 0.035),
        from_dir=(0.0, 1.12, 0.22),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.003,
        bm_fn=bm_1_2_g6_8,
        explicit_sub=1,
    )

    # sub=1 (Right A1(13)) & sub=3 (Left A1(14)): Low-slung, wide MG Ver.Ka layered clamshell helmet halves
    # Distinct front crown / rear occipital tier / flared lateral ear-pod & cheek guard (`X_world reaches ±0.354`, W=0.708!)
    def bm_1_2_a1_helmet_left() -> bmesh.types.BMesh:
        bm = bm_new()
        # Tier 1: Front-to-mid cranial helmet shell (`pivot_left.x = +0.162`, `w0 = -0.159` seals sagittal seam at X=+0.003)
        front_crown_pts = [
            (-0.25, -0.01),   # fierce front brow edge (Y_world = 8.382 above eyes!)
            (0.06, -0.08),    # mid temple seam
            (0.08, 0.23),     # mid crown ridge (lower sleek Ver.Ka profile!)
            (-0.08, 0.26),    # upper crown peak (Y_world ~ 8.64)
            (-0.27, 0.11),    # angled forehead slope
        ]
        bm_add_polygon_plate(
            bm, front_crown_pts, -0.159, 0.148,
            plane='ZY', front_chamfer=0.048, front_scale=0.78,
            center=(0.0, 0.022, -0.010),
        )
        # Tier 2: Stepped rear occipital helmet cowl (cleanly layered behind temple seam!)
        rear_cowl_pts = [
            (0.03, -0.23),    # rear jaw skirt (Y_world = 8.13)
            (0.28, -0.22),    # swept rear neck guard (Z_world = -0.29)
            (0.34, 0.02),     # rear helmet tail
            (0.22, 0.24),     # rear crown step
            (0.04, 0.22),     # step meeting front crown
        ]
        bm_add_polygon_plate(
            bm, rear_cowl_pts, -0.158, 0.164,
            plane='ZY', front_chamfer=0.044, front_scale=0.80,
            center=(0.0, 0.020, -0.010),
        )
        # Tier 3: Bold Katoki lateral ear-pod & flared side cheek armor (`X_world out to +0.354` -> heroic full-width head!)
        ear_pod_pts = [
            (-0.18, -0.22),
            (0.18, -0.18),
            (0.20, 0.05),
            (0.04, 0.15),
            (-0.15, 0.11),
        ]
        bm_add_polygon_plate(
            bm, ear_pod_pts, 0.095, 0.192,
            plane='ZY', front_chamfer=0.026, front_scale=0.78,
            center=(0.0, -0.018, -0.015),
        )
        # Tier 4: Fierce V-angled forehead brow visor hood (`Y_world >= 8.384`, leaving twin eyes 100% unobstructed!)
        brow_pts = [
            (-0.159, 0.026),
            (0.128, 0.046),
            (0.128, 0.138),
            (-0.159, 0.128),
        ]
        bm_add_polygon_plate(
            bm, brow_pts, 0.155, 0.285,
            plane='XY', front_chamfer=0.016, front_scale=0.88,
        )
        # Swept forward cheek guard & recessed intake duct flanking the 2-vent face mask
        cheek_pts = [
            (-0.275, -0.255),
            (-0.015, -0.220),
            (0.045, 0.005),
            (-0.195, 0.018),
        ]
        bm_add_polygon_plate(
            bm, cheek_pts, 0.022, 0.148,
            plane='ZY', front_chamfer=0.022, front_scale=0.82,
            rot=(0.0, -0.16, 0.0),
        )
        # Crisp lateral cheek intake louver ridge
        bm_add_tapered_box(
            bm, 0.036, 0.135, 0.090,
            center=(0.146, -0.125, 0.152),
            rot=(0.12, -0.20, -0.08),
        )
        return bm

    # Spawn A1(13) in sub=1, then G3(3) & A1(14) in sub=3 matching kit.json microSteps!
    ctx.spawn_part(
        step='1-2', runner='A1', part_id='13', side=-1,
        pivot_pos=(-0.162, 8.355, -0.010),
        from_dir=(-1.28, 0.15, 0.0),
        is_outer_armor=True, is_curved=False,
        mesh_key='M_1_2_A1_HelmetHalf',
        bm_fn=bm_1_2_a1_helmet_left,
        mirror_x=True,
        bevel_width=0.007,
        explicit_sub=1,
    )

    # sub=3: G3(3) compact articulated double-ball neck column (Y in [7.935, 8.235], meets raised 2-4 collar at Y=7.955!)
    def bm_1_2_g3_3() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_ellipsoid_dome(bm, 0.105, 0.088, 0.105, segs_u=16, segs_v=10, center=(0.0, -0.082, 0.012))
        bm_add_cylinder(bm, 0.112, 0.096, 0.185, segs=16, axis='Y', center=(0.0, 0.015, -0.004), rot=(0.12, 0.0, 0.0))
        bm_add_oct_plate(bm, 0.22, 0.135, 0.21, chamfer=0.036, front_bevel=0.010, center=(0.0, 0.005, -0.010))
        bm_add_ellipsoid_dome(bm, 0.092, 0.085, 0.092, segs_u=16, segs_v=10, center=(0.0, 0.135, -0.020))
        return bm

    ctx.spawn_part(
        step='1-2', runner='G3', part_id='3', side=0,
        pivot_pos=(0.0, 8.130, -0.015),
        from_dir=(0.0, -0.96, 0.0),
        is_outer_armor=False, is_curved=True,
        bm_fn=bm_1_2_g3_3,
        explicit_sub=3,
    )

    ctx.spawn_part(
        step='1-2', runner='A1', part_id='14', side=1,
        pivot_pos=(0.162, 8.355, -0.010),
        from_dir=(1.28, 0.15, 0.0),
        is_outer_armor=True, is_curved=False,
        mesh_key='M_1_2_A1_HelmetHalf',
        bm_fn=bm_1_2_a1_helmet_left,
        mirror_x=False,
        bevel_width=0.007,
        explicit_sub=3,
    )

    # --- STEP 1-3 (3 tuples / 3 pieces) ---
    # sub=1: G1(26) razor-tapered 4-blade Nu Gundam V-Fin
    def bm_1_3_g1_26() -> bmesh.types.BMesh:
        bm = bm_new()
        # Central V-yoke mounting block behind crimson crest
        yoke_pts = [
            (-0.075, -0.055),
            (0.0, -0.082),
            (0.075, -0.055),
            (0.095, 0.025),
            (0.0, -0.005),
            (-0.095, 0.025),
        ]
        bm_add_polygon_plate(bm, yoke_pts, -0.022, 0.016, plane='XY')
        for s in (-1.0, 1.0):
            # Long razor-tapered lower-outer blade (~36 deg, tip at X=±0.72, Y=8.88)
            outer_pts = [
                (0.032, -0.028),
                (0.380, 0.135),
                (0.715, 0.340),
                (0.692, 0.358),
                (0.350, 0.178),
                (0.036, 0.022),
            ]
            if s < 0:
                outer_pts = [(-x, y) for x, y in reversed(outer_pts)]
            bm_add_polygon_plate(
                bm, outer_pts, -0.013, 0.013,
                plane='XY', front_chamfer=0.004, front_scale=0.88,
                rot=(0.0, -s * 0.18, 0.0),
            )
            # Steeper razor-tapered upper-inner blade (~52 deg, tip at X=±0.48, Y=8.98)
            inner_pts = [
                (0.028, 0.016),
                (0.255, 0.228),
                (0.478, 0.448),
                (0.456, 0.462),
                (0.222, 0.262),
                (0.020, 0.058),
            ]
            if s < 0:
                inner_pts = [(-x, y) for x, y in reversed(inner_pts)]
            bm_add_polygon_plate(
                bm, inner_pts, -0.012, 0.012,
                plane='XY', front_chamfer=0.004, front_scale=0.88,
                rot=(0.0, -s * 0.12, 0.0),
            )
        return bm

    ctx.spawn_part(
        step='1-3', runner='G1', part_id='26', side=0,
        pivot_pos=(0.0, 8.520, 0.330),
        from_dir=(0.0, 0.35, 1.30),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.002,
        bm_fn=bm_1_3_g1_26,
        explicit_sub=1,
    )

    # sub=2: A2(5) Crimson (#c82333, accent override, rx93_runner="A2") pentagonal forehead crest jewel (Y_max <= 8.615)
    def bm_1_3_a2_5() -> bmesh.types.BMesh:
        bm = bm_new()
        crest_pts = [
            (-0.040, -0.072),
            (0.040, -0.072),
            (0.056, 0.022),
            (0.0, 0.092),
            (-0.056, 0.022),
        ]
        bm_add_polygon_plate(
            bm, crest_pts, -0.036, 0.026,
            plane='XY', front_chamfer=0.009, front_scale=0.80,
        )
        return bm

    ctx.spawn_part(
        step='1-3', runner='A2', part_id='5', side=0,
        pivot_pos=(0.0, 8.515, 0.372),
        from_dir=(0.0, 0.18, 1.55),
        is_outer_armor=True, is_curved=False,
        mat_override='CRIMSON',
        bevel_width=0.004,
        bm_fn=bm_1_3_a2_5,
        explicit_sub=2,
    )

    # sub=3: A1(9) sagittal mohawk camera hood w/ flat vertical +Z (Z=+0.338, #179) & -Z (Z=-0.378, #180) sensor windows!
    def bm_1_3_a1_9() -> bmesh.types.BMesh:
        bm = bm_new()
        # Swept dorsal mohawk arch (`pivot_pos = [0.0, 8.710, -0.020]`)
        # z_local = +0.358 -> Z_world = +0.338; z_local = -0.358 -> Z_world = -0.378
        bm_add_tapered_box(
            bm, 0.132, 0.115, 0.640,
            top_scale=(0.82, 0.92),
            center=(0.0, 0.018, 0.0),
        )
        # Flat vertical +Z front camera window boss (`X in [-0.054, +0.054], Y_world in [8.706, 8.778], Z_world = +0.338`)
        bm_add_polygon_plate(
            bm,
            [(-0.054, -0.004), (0.054, -0.004), (0.048, 0.068), (-0.048, 0.068)],
            0.290, 0.358,
            plane='XY', front_chamfer=0.0, front_scale=1.0,
        )
        # Flat vertical -Z rear camera window boss (`X in [-0.052, +0.052], Y_world in [8.704, 8.774], Z_world = -0.378`)
        bm_add_polygon_plate(
            bm,
            [(-0.052, -0.006), (0.052, -0.006), (0.046, 0.064), (-0.046, 0.064)],
            -0.358, -0.290,
            plane='XY', front_chamfer=0.0, front_scale=1.0,
        )
        return bm

    ctx.spawn_part(
        step='1-3', runner='A1', part_id='9', side=0,
        pivot_pos=(0.0, 8.710, -0.020),
        from_dir=(0.0, 1.22, 0.0),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.0,  # keep front/rear camera sensor windows razor-flat [0,0,±1] for DZ-01 #179/#180
        bm_fn=bm_1_3_a1_9,
        explicit_sub=3,
    )


# ---------------------------------------------------------------------------
# SEC-02: V-Taper Torso, Tiered Abdomen, Psycho-Ball Cockpit & Shoulder Sockets
# (Steps 2-1 .. 2-10, 56 tuples / 60 pieces)
# ---------------------------------------------------------------------------

def _build_sec02_torso(ctx: RX93BuildContext) -> None:
    # --- STEP 2-1 (7 tuples / 8 pieces) ---
    # sub=1: A3(24) horizontal locking pin + G3(7) double-ball waist post (Y_min ~ 5.38 ready for 4-1 pelvis socket)
    def bm_2_1_a3_24() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.054, 0.054, 0.34, segs=16, axis='X')
        bm_add_cylinder(bm, 0.078, 0.078, 0.06, segs=16, axis='X', center=(-0.15, 0.0, 0.0))
        return bm

    ctx.spawn_part(
        step='2-1', runner='A3', part_id='24', side=0,
        pivot_pos=(0.0, 5.960, 0.0),
        from_dir=(-0.95, 0.0, 0.0),
        is_outer_armor=False, is_curved=True,
        bm_fn=bm_2_1_a3_24,
        explicit_sub=1,
    )

    def bm_2_1_g3_7() -> bmesh.types.BMesh:
        bm = bm_new()
        # Lower pelvis ball (`Y_world = 5.565, r = 0.195 -> Y_min = 5.370`)
        bm_add_ellipsoid_dome(bm, 0.195, 0.195, 0.195, segs_u=20, segs_v=12, center=(0.0, -0.255, 0.0))
        # Load-bearing waist column & ribbed flange
        bm_add_cylinder(bm, 0.145, 0.165, 0.48, segs=20, axis='Y', center=(0.0, -0.020, 0.0))
        bm_add_annular_ring(bm, 0.275, 0.130, 0.085, segs=20, axis='Y', center=(0.0, 0.030, 0.0))
        # Upper abdomen ball
        bm_add_ellipsoid_dome(bm, 0.175, 0.175, 0.175, segs_u=20, segs_v=12, center=(0.0, 0.245, 0.0))
        return bm

    ctx.spawn_part(
        step='2-1', runner='G3', part_id='7', side=0,
        pivot_pos=(0.0, 5.820, 0.0),
        from_dir=(0.0, -1.12, 0.0),
        is_outer_armor=False, is_curved=True,
        bm_fn=bm_2_1_g3_7,
        explicit_sub=1,
    )

    # sub=2: A1(8) contoured Pearl White lower waist pedestal cuff + A3(23) upper retaining cap
    def bm_2_1_a1_8() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_xz = [
            (-0.34, 0.22),
            (-0.26, -0.24),
            (0.0, -0.29),
            (0.26, -0.24),
            (0.34, 0.22),
            (0.22, 0.26),
            (-0.22, 0.26),
        ]
        bm_add_polygon_plate(
            bm, pts_xz, -0.14, 0.14,
            plane='XZ', front_chamfer=0.035, front_scale=0.90,
        )
        return bm

    ctx.spawn_part(
        step='2-1', runner='A1', part_id='8', side=0,
        pivot_pos=(0.0, 5.930, 0.020),
        from_dir=(0.0, -0.65, 1.05),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.008,
        bm_fn=bm_2_1_a1_8,
        explicit_sub=2,
    )

    def bm_2_1_a3_23() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.42, 0.18, 0.36, chamfer=0.06, front_bevel=0.015)
        return bm

    ctx.spawn_part(
        step='2-1', runner='A3', part_id='23', side=0,
        pivot_pos=(0.0, 6.180, 0.0),
        from_dir=(0.0, 0.85, 0.0),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_1_a3_23,
        explicit_sub=2,
    )

    # sub=3: A3(16) ventral spine half + A3(8)x2 lateral tie-pins + A3(15) dorsal spine half
    def bm_2_1_a3_16() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.56, 0.54, 0.24, top_scale=(1.08, 1.04))
        for ry in (-0.16, 0.0, 0.16):
            bm_add_tapered_box(bm, 0.62, 0.055, 0.27, center=(0.0, ry, 0.01))
        return bm

    ctx.spawn_part(
        step='2-1', runner='A3', part_id='16', side=0,
        pivot_pos=(0.0, 6.460, 0.040),
        from_dir=(0.0, 0.55, 0.96),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_1_a3_16,
        explicit_sub=3,
    )

    def bm_2_1_a3_8_pin() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.044, 0.044, 0.26, segs=14, axis='Z')
        return bm

    ctx.spawn_mirrored_pair(
        step='2-1', runner='A3', part_id_right='8',
        pivot_left=(0.180, 6.460, -0.090),
        from_dir_left=(0.76, 0.25, 0.0),
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_2_1_A3_8_Pin',
        bm_left_fn=bm_2_1_a3_8_pin,
        explicit_sub_right=3, explicit_sub_left=3,
    )

    def bm_2_1_a3_15() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.54, 0.56, 0.24, top_scale=(1.08, 1.04))
        bm_add_tapered_box(bm, 0.22, 0.58, 0.30, center=(0.0, 0.0, -0.03))
        return bm

    ctx.spawn_part(
        step='2-1', runner='A3', part_id='15', side=0,
        pivot_pos=(0.0, 6.460, -0.200),
        from_dir=(0.0, 0.55, -1.05),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_1_a3_15,
        explicit_sub=3,
    )

    # --- STEP 2-2 (8 tuples / 8 pieces) ---
    # sub=1: A3(27) upper spine roof brace + A1(21) front internal abdomen bulkhead
    def bm_2_2_a3_27() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.68, 0.14, 0.48, chamfer=0.08, front_bevel=0.015)
        return bm

    ctx.spawn_part(
        step='2-2', runner='A3', part_id='27', side=0,
        pivot_pos=(0.0, 6.780, -0.040),
        from_dir=(0.0, 0.86, 0.84),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_2_a3_27,
        explicit_sub=1,
    )

    def bm_2_2_a1_21() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.44, 0.40, 0.12, chamfer=0.05, front_bevel=0.012)
        return bm

    ctx.spawn_part(
        step='2-2', runner='A1', part_id='21', side=0,
        pivot_pos=(0.0, 6.480, 0.210),
        from_dir=(0.0, 0.0, 1.15),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_2_a1_21,
        explicit_sub=1,
    )

    # sub=2: A3(2) Left (+1) & A3(1) Right (-1) upper thorax D-ring shoulder-frame anchor loops
    def bm_2_2_a3_dring_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_annular_ring(bm, 0.125, 0.068, 0.085, segs=18, axis='Z')
        bm_add_tapered_box(bm, 0.10, 0.14, 0.10, center=(-0.06, -0.08, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='2-2', runner='A3',
        part_id_right='1', part_id_left='2',
        pivot_left=(0.400, 7.000, -0.020),
        from_dir_left=(0.95, 0.80, 0.0),
        is_outer_armor=False, is_curved=True,
        chiral=True,
        mesh_key='M_2_2_A3_DRing',
        bm_left_fn=bm_2_2_a3_dring_left,
        explicit_sub_right=2, explicit_sub_left=2,
        order_sides=(1, -1),
    )

    # sub=3: A1(4)/A1(3) inner flank L-brackets & A2(1)/A2(2) inner flank navy latch blocks
    def bm_2_2_a1_rib_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.10, 0.34, 0.28, top_scale=(1.12, 1.05))
        return bm

    def bm_2_2_a2_latch_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.09, 0.24, 0.22, chamfer=0.02, front_bevel=0.01)
        return bm

    ctx.spawn_mirrored_pair(
        step='2-2', runner='A1',
        part_id_right='3', part_id_left='4',
        pivot_left=(0.330, 6.500, 0.030),
        from_dir_left=(1.08, 0.0, 0.35),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_2_2_A1_InnerRib',
        bm_left_fn=bm_2_2_a1_rib_left,
        explicit_sub_right=3, explicit_sub_left=3,
        order_sides=(1, -1),
    )
    ctx.spawn_mirrored_pair(
        step='2-2', runner='A2',
        part_id_right='2', part_id_left='1',
        pivot_left=(0.370, 6.500, 0.010),
        from_dir_left=(1.24, 0.05, 0.30),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_2_2_A2_InnerLatch',
        bm_left_fn=bm_2_2_a2_latch_left,
        explicit_sub_right=3, explicit_sub_left=3,
        order_sides=(1, -1),
    )

    # --- STEP 2-3 (9 tuples / 9 pieces — Tiered GK Abdomen & Side Ribs, NOT swapped w/ 2-4!) ---
    # sub=1: A1(25) (+1) & A1(24) (-1) lower-front tiered abdominal plates
    def bm_2_3_a1_low_abd_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts = [
            (-0.10, -0.15),
            (0.12, -0.13),
            (0.14, 0.14),
            (-0.09, 0.15),
        ]
        bm_add_polygon_plate(bm, pts, -0.06, 0.06, plane='XY', front_chamfer=0.016, front_scale=0.86)
        return bm

    ctx.spawn_mirrored_pair(
        step='2-3', runner='A1',
        part_id_right='24', part_id_left='25',
        pivot_left=(0.135, 6.130, 0.285),
        from_dir_left=(0.28, -0.30, 1.25),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_2_3_A1_LowAbd',
        bm_left_fn=bm_2_3_a1_low_abd_left,
        bevel_width=0.007,
        explicit_sub_right=1, explicit_sub_left=1,
        order_sides=(1, -1),
    )

    # sub=1: A6(8)/A6(10) dark-navy lateral waist trims + A3(4)/A3(3) gunmetal internal latch pins
    def bm_2_3_a6_waist_trim_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.18, -0.14),
            (0.18, -0.16),
            (0.20, 0.12),
            (-0.16, 0.15),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.045, 0.055, plane='ZY', front_chamfer=0.015, front_scale=0.86)
        return bm

    def bm_2_3_a3_waist_pin_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.08, 0.16, 0.20)
        return bm

    ctx.spawn_mirrored_pair(
        step='2-3', runner='A6',
        part_id_right='10', part_id_left='8',
        pivot_left=(0.415, 6.220, 0.040),
        from_dir_left=(1.16, -0.10, 0.25),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_2_3_A6_WaistTrim',
        bm_left_fn=bm_2_3_a6_waist_trim_left,
        bevel_width=0.006,
        explicit_sub_right=1, explicit_sub_left=1,
        order_sides=(1, -1),
    )
    ctx.spawn_mirrored_pair(
        step='2-3', runner='A3',
        part_id_right='3', part_id_left='4',
        pivot_left=(0.355, 6.220, 0.040),
        from_dir_left=(0.95, -0.10, 0.20),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_2_3_A3_WaistPin',
        bm_left_fn=bm_2_3_a3_waist_pin_left,
        bevel_width=0.005,
        explicit_sub_right=1, explicit_sub_left=1,
        order_sides=(1, -1),
    )

    # sub=2: A1(2) Left (+1) & A1(1) Right (-1) V-tapered Pearl White side-rib outer armor plates
    def bm_2_3_a1_side_rib_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.23, -0.22),
            (0.24, -0.20),
            (0.27, 0.24),
            (-0.21, 0.26),
        ]
        bm_add_polygon_plate(
            bm, pts_zy, -0.055, 0.065,
            plane='ZY', front_chamfer=0.020, front_scale=0.85,
            rot=(0.0, 0.0, -0.16),
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='2-3', runner='A1',
        part_id_right='1', part_id_left='2',
        pivot_left=(0.465, 6.460, 0.015),
        from_dir_left=(1.38, 0.05, 0.30),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_2_3_A1_SideRib',
        bm_left_fn=bm_2_3_a1_side_rib_left,
        bevel_width=0.008,
        explicit_sub_right=2, explicit_sub_left=2,
        order_sides=(1, -1),
    )

    # sub=3: A1(6) central sculpted GK front abdominal shield plate
    def bm_2_3_a1_6() -> bmesh.types.BMesh:
        bm = bm_new()
        pts = [
            (-0.14, -0.23),
            (0.14, -0.23),
            (0.17, 0.08),
            (0.13, 0.24),
            (-0.13, 0.24),
            (-0.17, 0.08),
        ]
        bm_add_polygon_plate(bm, pts, -0.075, 0.075, plane='XY', front_chamfer=0.022, front_scale=0.82)
        return bm

    ctx.spawn_part(
        step='2-3', runner='A1', part_id='6', side=0,
        pivot_pos=(0.0, 6.380, 0.345),
        from_dir=(0.0, -0.05, 1.45),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.008,
        bm_fn=bm_2_3_a1_6,
        explicit_sub=3,
    )

    # --- STEP 2-4 (8 tuples / 8 pieces — Green Psycho-Frame Cockpit Ball, Crimson Hatch & Collar Base!) ---
    # sub=1: G5(4) emerald Psycho-Frame spherical cockpit core
    def bm_2_4_g5_4() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_ellipsoid_dome(bm, 0.195, 0.195, 0.195, segs_u=20, segs_v=12)
        return bm

    ctx.spawn_part(
        step='2-4', runner='G5', part_id='4', side=0,
        pivot_pos=(0.0, 6.860, 0.330),
        from_dir=(0.0, 0.20, 1.55),
        is_outer_armor=False, is_curved=True,
        bm_fn=bm_2_4_g5_4,
        explicit_sub=1,
    )

    # sub=1: A2(10) Crimson (#c82333, accent override, rx93_runner="A2") angular GK cockpit hatch door
    def bm_2_4_a2_10() -> bmesh.types.BMesh:
        bm = bm_new()
        hatch_pts = [
            (-0.145, -0.20),
            (0.145, -0.20),
            (0.175, 0.06),
            (0.135, 0.20),
            (-0.135, 0.20),
            (-0.175, 0.06),
        ]
        bm_add_polygon_plate(
            bm, hatch_pts, -0.075, 0.075,
            plane='XY', front_chamfer=0.025, front_scale=0.80,
            rot=(0.14, 0.0, 0.0),
        )
        return bm

    ctx.spawn_part(
        step='2-4', runner='A2', part_id='10', side=0,
        pivot_pos=(0.0, 6.830, 0.485),
        from_dir=(0.0, 0.15, 1.42),
        is_outer_armor=True, is_curved=False,
        mat_override='CRIMSON',
        bevel_width=0.008,
        bm_fn=bm_2_4_a2_10,
        explicit_sub=1,
    )

    # sub=1: A3(6) upper latch, A3(9) mid bezel, A3(10) lower hinge
    def bm_2_4_a3_6() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.30, 0.10, 0.16, chamfer=0.03, front_bevel=0.01)
        return bm

    def bm_2_4_a3_9() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_u_arch(bm, span_z=0.38, arch_h=0.32, width_x=0.14, leg_t=0.05, crown_t=0.05, rot=(0.0, math.pi * 0.5, 0.0))
        return bm

    def bm_2_4_a3_10() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.28, 0.11, 0.18, chamfer=0.03, front_bevel=0.01)
        return bm

    ctx.spawn_part(
        step='2-4', runner='A3', part_id='6', side=0,
        pivot_pos=(0.0, 7.020, 0.395),
        from_dir=(0.0, 0.45, 1.20),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_2_4_a3_6,
        explicit_sub=1,
    )
    ctx.spawn_part(
        step='2-4', runner='A3', part_id='9', side=0,
        pivot_pos=(0.0, 6.840, 0.395),
        from_dir=(0.0, 0.15, 1.20),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_2_4_a3_9,
        explicit_sub=1,
    )
    ctx.spawn_part(
        step='2-4', runner='A3', part_id='10', side=0,
        pivot_pos=(0.0, 6.650, 0.380),
        from_dir=(0.0, -0.15, 1.20),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_2_4_a3_10,
        explicit_sub=1,
    )

    # sub=2: A1(23) internal white cockpit backing cradle
    def bm_2_4_a1_23() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.42, 0.44, 0.16, chamfer=0.05, front_bevel=0.012)
        return bm

    ctx.spawn_part(
        step='2-4', runner='A1', part_id='23', side=0,
        pivot_pos=(0.0, 6.840, 0.250),
        from_dir=(0.0, 0.15, 1.05),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_4_a1_23,
        explicit_sub=2,
    )

    # sub=3: A3(17) gunmetal neck collar pedestal + A1(16) Pearl White upper collar deck plate (meets 1-2 G3(3) at Y~7.77!)
    def bm_2_4_a3_17() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.50, 0.22, 0.44, chamfer=0.07, front_bevel=0.015)
        bm_add_annular_ring(bm, 0.155, 0.088, 0.14, segs=18, axis='Y', center=(0.0, 0.09, -0.01))
        return bm

    def bm_2_4_a1_16() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_xz = [
            (-0.23, 0.20),
            (-0.18, -0.22),
            (0.18, -0.22),
            (0.23, 0.20),
        ]
        bm_add_polygon_plate(bm, pts_xz, -0.06, 0.07, plane='XZ', front_chamfer=0.018, front_scale=0.88)
        bm_add_annular_ring(bm, 0.145, 0.092, 0.18, segs=18, axis='Y', center=(0.0, 0.115, -0.015))
        return bm

    ctx.spawn_part(
        step='2-4', runner='A3', part_id='17', side=0,
        pivot_pos=(0.0, 7.640, 0.0),
        from_dir=(0.0, 1.05, 0.15),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_4_a3_17,
        explicit_sub=3,
    )
    ctx.spawn_part(
        step='2-4', runner='A1', part_id='16', side=0,
        pivot_pos=(0.0, 7.775, 0.010),
        from_dir=(0.0, 1.25, 0.25),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.007,
        bm_fn=bm_2_4_a1_16,
        explicit_sub=3,
    )

    # --- STEP 2-5 (2 tuples / 2 pieces — Heavy Gunmetal Ribcage Inner C-Frames: sub=1 & sub=3!) ---
    def bm_2_5_a3_ribcage_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.42, 0.78, 0.48, top_scale=(1.18, 1.06))
        # Circular shoulder swing housing collar at lateral flank
        bm_add_annular_ring(bm, 0.21, 0.12, 0.16, segs=20, axis='X', center=(0.18, 0.18, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='2-5', runner='A3',
        part_id_right='13', part_id_left='14',
        pivot_left=(0.560, 7.180, 0.0),
        from_dir_left=(1.35, 0.25, 0.0),
        is_outer_armor=False, is_curved=False,
        chiral=True,
        mesh_key='M_2_5_A3_Ribcage',
        bm_left_fn=bm_2_5_a3_ribcage_left,
        bevel_width=0.007,
        explicit_sub_right=1,
        explicit_sub_left=3,
        order_sides=(-1, 1),
    )

    # --- STEP 2-6 (3 tuples / 6 pieces — Pull-Out Shoulder Swing Sockets centered at [±0.94, 7.36, 0.00]) ---
    def bm_2_6_g4_10() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.075, 0.075, 0.34, segs=18, axis='Y')
        bm_add_tapered_box(bm, 0.18, 0.14, 0.16)
        return bm

    def bm_2_6_g3_4() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.155, 0.155, 0.26, segs=20, axis='Y')
        return bm

    def bm_2_6_g4_7_left() -> bmesh.types.BMesh:
        bm = bm_new()
        # Mirrored 左/右 outward shoulder peg tucked cleanly inside 3-16 A6(2/3) & 3-14 G3(16)/A8(2) (`|X|_max = 1.18`)
        bm_add_tapered_box(bm, 0.12, 0.20, 0.20, center=(-0.08, 0.0, 0.0))
        bm_add_cylinder(bm, 0.086, 0.082, 0.28, segs=18, axis='X', center=(0.04, 0.0, 0.0))
        return bm

    ctx.spawn_mirrored_pair(
        step='2-6', runner='G4', part_id_right='10',
        pivot_left=(0.780, 7.360, -0.010),
        from_dir_left=(1.10, 0.65, 0.0),
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_2_6_G4_10',
        bm_left_fn=bm_2_6_g4_10,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='2-6', runner='G3', part_id_right='4',
        pivot_left=(0.890, 7.360, 0.0),
        from_dir_left=(1.25, 0.65, 0.0),
        is_outer_armor=False, is_curved=True,
        chiral=False,
        mesh_key='M_2_6_G3_4',
        bm_left_fn=bm_2_6_g3_4,
        explicit_sub_right=1, explicit_sub_left=1,
    )
    ctx.spawn_mirrored_pair(
        step='2-6', runner='G4', part_id_right='7',
        pivot_left=(1.010, 7.360, 0.0),
        from_dir_left=(1.38, 0.55, 0.0),
        is_outer_armor=False, is_curved=True,
        chiral=True,
        mesh_key='M_2_6_G4_7_Peg',
        bm_left_fn=bm_2_6_g4_7_left,
        explicit_sub_right=2, explicit_sub_left=2,
    )

    # --- STEP 2-7 (7 tuples / 7 pieces — Dorsal Navy Backplate & Yellow Hydraulic Collar Pistons) ---
    # sub=1: A2(11) dorsal Midnight Navy carapace w/ twin Backpack ports at [±0.30, 7.24, -0.56]
    def bm_2_7_a2_11() -> bmesh.types.BMesh:
        bm = bm_new()
        pts = [
            (-0.46, -0.44),
            (0.46, -0.44),
            (0.64, 0.14),
            (0.52, 0.46),
            (-0.52, 0.46),
            (-0.64, 0.14),
        ]
        bm_add_polygon_plate(bm, pts, -0.13, 0.09, plane='XY', back_chamfer=0.028, back_scale=0.88)
        # Twin Backpack docking port bezels at X = ±0.30, Y_world = 7.24
        for s in (-1.0, 1.0):
            bm_add_annular_ring(bm, 0.115, 0.068, 0.07, segs=12, axis='Z', center=(s * 0.300, 0.060, -0.115))
        return bm

    ctx.spawn_part(
        step='2-7', runner='A2', part_id='11', side=0,
        pivot_pos=(0.0, 7.180, -0.455),
        from_dir=(0.0, 0.25, -1.45),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.009,
        bm_fn=bm_2_7_a2_11,
        explicit_sub=1,
    )

    # sub=2: A3(12)/A3(11) hydraulic piston brackets + G1(16)/G1(15) yellow collar piston vents + A2(9) front truss
    def bm_2_7_a3_piston_brkt_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.20, 0.14, 0.18, chamfer=0.03, front_bevel=0.01, rot=(-0.28, 0.16, -0.22))
        return bm

    def bm_2_7_g1_piston_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.044, 0.040, 0.24, segs=16, axis='X', rot=(0.0, -0.24, 0.32))
        bm_add_annular_ring(bm, 0.058, 0.032, 0.06, segs=16, axis='X', center=(-0.05, -0.02, 0.01), rot=(0.0, -0.24, 0.32))
        return bm

    ctx.spawn_part(
        step='2-7', runner='A3', part_id='12', side=-1,
        pivot_pos=(-0.460, 7.600, 0.210),
        from_dir=(-0.75, 0.95, 0.65),
        is_outer_armor=False, is_curved=False,
        mesh_key='M_2_7_A3_PistonBrkt',
        bm_fn=bm_2_7_a3_piston_brkt_left,
        mirror_x=True,
        bevel_width=0.005,
        explicit_sub=2,
    )
    ctx.spawn_part(
        step='2-7', runner='G1', part_id='16', side=-1,
        pivot_pos=(-0.440, 7.645, 0.245),
        from_dir=(-0.80, 1.10, 0.75),
        is_outer_armor=True, is_curved=True,
        mesh_key='M_2_7_G1_Piston',
        bm_fn=bm_2_7_g1_piston_left,
        mirror_x=True,
        explicit_sub=2,
    )
    ctx.spawn_part(
        step='2-7', runner='G1', part_id='15', side=1,
        pivot_pos=(0.440, 7.645, 0.245),
        from_dir=(0.80, 1.10, 0.75),
        is_outer_armor=True, is_curved=True,
        mesh_key='M_2_7_G1_Piston',
        bm_fn=bm_2_7_g1_piston_left,
        mirror_x=False,
        explicit_sub=2,
    )
    ctx.spawn_part(
        step='2-7', runner='A3', part_id='11', side=1,
        pivot_pos=(0.460, 7.600, 0.210),
        from_dir=(0.75, 0.95, 0.65),
        is_outer_armor=False, is_curved=False,
        mesh_key='M_2_7_A3_PistonBrkt',
        bm_fn=bm_2_7_a3_piston_brkt_left,
        mirror_x=False,
        bevel_width=0.005,
        explicit_sub=2,
    )

    def bm_2_7_a2_9() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.64, 0.22, 0.16, chamfer=0.05, front_bevel=0.012)
        return bm

    def bm_2_7_a3_22() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.56, 0.10, 0.14, chamfer=0.03, front_bevel=0.008)
        return bm

    ctx.spawn_part(
        step='2-7', runner='A2', part_id='9', side=0,
        pivot_pos=(0.0, 7.460, 0.300),
        from_dir=(0.0, 0.75, 1.25),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_7_a2_9,
        explicit_sub=2,
    )
    ctx.spawn_part(
        step='2-7', runner='A3', part_id='22', side=0,
        pivot_pos=(0.0, 7.310, 0.320),
        from_dir=(0.0, -0.55, 1.15),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_2_7_a3_22,
        explicit_sub=3,
    )

    # --- STEP 2-8 (6 tuples / 6 pieces — sub=2 & sub=3 ONLY! 0 parts in sub=1!) ---
    # sub=2: Right (-1) collar stiffener A3(28) + Right navy collar rail A2(13)
    def bm_2_8_a3_28_right() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.11, 0.12, 0.38, top_scale=(0.86, 0.92))
        return bm

    def bm_2_8_a2_rail_left() -> bmesh.types.BMesh:
        bm = bm_new()
        pts_zy = [
            (-0.23, -0.07),
            (0.23, -0.08),
            (0.19, 0.14),
            (-0.17, 0.15),
        ]
        bm_add_polygon_plate(bm, pts_zy, -0.065, 0.065, plane='ZY', front_chamfer=0.016, front_scale=0.84)
        return bm

    ctx.spawn_part(
        step='2-8', runner='A3', part_id='28', side=-1,
        pivot_pos=(-0.250, 7.810, -0.030),
        from_dir=(-0.45, 1.10, -0.35),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_2_8_a3_28_right,
        explicit_sub=2,
    )
    ctx.spawn_part(
        step='2-8', runner='A2', part_id='13', side=-1,
        pivot_pos=(-0.275, 7.845, 0.020),
        from_dir=(-0.55, 1.20, 0.15),
        is_outer_armor=True, is_curved=False,
        mesh_key='M_2_8_A2_CollarRail',
        bm_fn=bm_2_8_a2_rail_left,
        mirror_x=True,
        bevel_width=0.007,
        explicit_sub=2,
    )

    # sub=3: Asymmetric LEFT (+1) Collarbone Optical Sensor Pod (G6(5) + A3(7) + A2(4) + A2(12))
    def bm_2_8_g6_5() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.10, 0.065, 0.075, chamfer=0.015, front_bevel=0.008)
        return bm

    def bm_2_8_a3_7() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.13, 0.10, 0.15, chamfer=0.02, front_bevel=0.01)
        return bm

    def bm_2_8_a2_4() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.15, 0.065, 0.18, top_scale=(0.82, 0.88))
        return bm

    ctx.spawn_part(
        step='2-8', runner='G6', part_id='5', side=1,
        pivot_pos=(0.330, 7.895, 0.235),
        from_dir=(0.55, 1.35, 0.85),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.003,
        bm_fn=bm_2_8_g6_5,
        explicit_sub=3,
    )
    ctx.spawn_part(
        step='2-8', runner='A3', part_id='7', side=1,
        pivot_pos=(0.320, 7.870, 0.165),
        from_dir=(0.50, 1.20, 0.65),
        is_outer_armor=False, is_curved=False,
        bevel_width=0.005,
        bm_fn=bm_2_8_a3_7,
        explicit_sub=3,
    )
    ctx.spawn_part(
        step='2-8', runner='A2', part_id='4', side=1,
        pivot_pos=(0.330, 7.945, 0.185),
        from_dir=(0.55, 1.45, 0.70),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_8_a2_4,
        explicit_sub=3,
    )
    ctx.spawn_part(
        step='2-8', runner='A2', part_id='12', side=1,
        pivot_pos=(0.275, 7.845, 0.030),
        from_dir=(0.55, 1.20, 0.20),
        is_outer_armor=True, is_curved=False,
        mesh_key='M_2_8_A2_CollarRail',
        bm_fn=bm_2_8_a2_rail_left,
        mirror_x=False,
        bevel_width=0.007,
        explicit_sub=3,
    )

    # --- STEP 2-9 (2 tuples / 2 pieces — Wrap-Around Midnight Navy GK Pectoral Cowls w/ DZ-02 Landing Facets!) ---
    # Pivot Left = (+0.650, 7.200, +0.120).
    # 1) Lateral flank reaches X_max = +1.080 (overlapping 3-16 A6(2) shroud at [0.98..1.28] & 3-12 at X_min ~ 1.01!)
    # 2) Unified full-width sloped upper-front pectoral hood with flat central plateau centered at world [+0.670, 7.390, +0.600]
    #    and exact world Euler (-0.58, +0.08, 0.0) -> outward normal [+0.0799, +0.5463, +0.8338] for DZ-02!
    def bm_2_9_a2_pectoral_left() -> bmesh.types.BMesh:
        bm = bm_new()
        # Main wrap-around pectoral hull (`x_local in [-0.42, +0.43]` -> X_world in [+0.23, +1.08])
        hull_pts = [
            (-0.42, -0.42),
            (0.34, -0.38),
            (0.43, -0.02),
            (0.42, 0.42),
            (0.06, 0.54),
            (-0.40, 0.48),
        ]
        bm_add_polygon_plate(
            bm, hull_pts, -0.44, 0.30,
            plane='XY', front_chamfer=0.055, front_scale=0.88,
        )
        # Full-width sleek sloped upper pectoral armor hood overhanging 2-10 G1(10)/(11) yellow louvers!
        # Flat plateau spans > [0.44 x 0.24] around (+0.020, +0.170, +0.430) at exact DZ-02 Euler (-0.58, 0.08, 0.0)
        dz02_pts = [
            (-0.37, -0.18),
            (0.34, -0.17),
            (0.36, 0.08),
            (0.28, 0.21),
            (-0.33, 0.21),
        ]
        bm_add_polygon_plate(
            bm, dz02_pts, -0.18, 0.055,
            plane='XY', front_chamfer=0.042, front_scale=0.84,
            center=(0.015, 0.165, 0.425),
            rot=(-0.58, 0.08, 0.0),
        )
        # Lower recessed pectoral intake skirt framing 2-10 G1(11) yellow louver
        bm_add_tapered_box(
            bm, 0.72, 0.22, 0.26,
            top_scale=(1.05, 1.10),
            center=(-0.02, -0.28, 0.28),
            rot=(0.10, 0.06, 0.0),
        )
        # Lateral C-arch armpit collar hugging 3-16 spherical shroud around world (+1.05, 7.36, 0.00)
        bm_add_u_arch(
            bm, span_z=0.52, arch_h=0.34, width_x=0.12,
            leg_t=0.09, crown_t=0.08,
            center=(0.37, 0.24, -0.12),
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='2-9', runner='A2',
        part_id_right='15', part_id_left='16',
        pivot_left=(0.650, 7.200, 0.120),
        from_dir_left=(1.45, 0.20, 0.55),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_2_9_A2_PectoralCowl',
        bm_left_fn=bm_2_9_a2_pectoral_left,
        bevel_width=0.006,
        explicit_sub_right=1, explicit_sub_left=1,
        order_sides=(-1, 1),
    )

    # --- STEP 2-10 (4 tuples / 4 pieces — G1(10) Right & G1(11) Left 4-Slat Yellow Louvers + C3(7) + A2(8)) ---
    # CRITICAL: kit.json uses G1("10") and G1("11"), Y_max <= 7.17 cleanly below DZ-02!
    def bm_2_10_g1_louver_left() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_louver_vent(
            bm, w=0.40, h=0.22, d=0.11,
            n_slats=4, slat_tilt_deg=26.0, frame_t=0.024, top_w_scale=0.92,
            rot=(0.12, 0.06, -0.05),
        )
        return bm

    ctx.spawn_mirrored_pair(
        step='2-10', runner='G1',
        part_id_right='10', part_id_left='11',
        pivot_left=(0.610, 7.030, 0.585),
        from_dir_left=(0.55, 0.0, 1.45),
        is_outer_armor=True, is_curved=False,
        chiral=True,
        mesh_key='M_2_10_G1_ChestLouver',
        bm_left_fn=bm_2_10_g1_louver_left,
        bevel_width=0.004,
        explicit_sub_right=1, explicit_sub_left=1,
        order_sides=(-1, 1),
    )

    def bm_2_10_c3_7() -> bmesh.types.BMesh:
        bm = bm_new()
        pts = [
            (-0.18, -0.065),
            (0.18, -0.065),
            (0.14, 0.075),
            (-0.14, 0.075),
        ]
        bm_add_polygon_plate(bm, pts, -0.09, 0.09, plane='XY', front_chamfer=0.016, front_scale=0.84, rot=(-0.22, 0.0, 0.0))
        return bm

    def bm_2_10_a2_8() -> bmesh.types.BMesh:
        bm = bm_new()
        pts = [
            (-0.20, -0.22),
            (0.20, -0.22),
            (0.22, 0.10),
            (0.16, 0.24),
            (-0.16, 0.24),
            (-0.22, 0.10),
        ]
        bm_add_polygon_plate(bm, pts, -0.12, 0.12, plane='XY', front_chamfer=0.028, front_scale=0.80, rot=(-0.16, 0.0, 0.0))
        return bm

    ctx.spawn_part(
        step='2-10', runner='C3', part_id='7', side=0,
        pivot_pos=(0.0, 7.500, 0.535),
        from_dir=(0.0, 0.55, 1.55),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.006,
        bm_fn=bm_2_10_c3_7,
        explicit_sub=1,
    )
    ctx.spawn_part(
        step='2-10', runner='A2', part_id='8', side=0,
        pivot_pos=(0.0, 7.230, 0.525),
        from_dir=(0.0, 0.15, 1.45),
        is_outer_armor=True, is_curved=False,
        bevel_width=0.008,
        bm_fn=bm_2_10_a2_8,
        explicit_sub=1,
    )


def build_sec01_02_head_torso(ctx: RX93BuildContext) -> None:
    """Populate SEC-01 (Head, 13 pcs) and SEC-02 (Torso, 60 pcs) into `ctx`."""
    _build_sec01_head(ctx)
    _build_sec02_torso(ctx)
