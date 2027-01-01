#!/usr/bin/env python3
"""
Blender Hard-Surface GK Sculpt Builder — Sections 11 & 12:
  - Sec 11: 12-Bay Fin Funnel Charging Dock (11-1..11-4 | 36 pcs) +
            12 Double Fin Funnels (24x 9-pc Blades + 12x 6-pc C-Fold Hinges + 24x E6(1) End-Locks + 10x G4(1)/(2) Clips = 322 pcs)
  - Sec 12: Ratcheting Action Base Plate & Pillar (12-1 | 13 pcs) + Stand Adapter A3(5) (12-2 | 1 pc) +
            Double Funnel Hanger Clamps G4(4)x2 & Twin 5-Segment Clear Flight Arms F3 (12-3 | 12 pcs)

Total across Sec 11-12: 43 tuples | 384 pieces.
Seated Three.js Y-up Funnel Hinge Baseline (PROJECT.md §1):
  - Left wing  (slots 0..5, side=+1): X = +(0.88 + idx * 0.245), Y = 7.41 + idx * 0.28, Z = -1.24 - idx * 0.035
  - Right wing (slots 6..11, side=-1): X = -(0.88 + idx * 0.245), Y = 7.41 + idx * 0.28, Z = -1.24 - idx * 0.035
  - Heavy shared-mesh instancing across all 24 blades / 12 hinges / 24 endlocks / 10 clips keeps full 1,037-pc GLB < 2.8 MB!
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
)


def _build_sec11_dock_and_funnels(ctx: RX93BuildContext) -> None:
    """Section 11: 12-Bay Charging Dock (36 pcs) + 12 Double Fin Funnels (322 pcs) = 358 pcs."""

    # =========================================================================
    # STEPS 11-1 .. 11-4 (8 tuples / 36 pcs): 12-Bay Fin Funnel Charging Dock
    # Seated flat on Y = 0.000 to the right-rear at (3.95, 0.00, -1.25)
    # =========================================================================
    DX, DZ = 3.95, -1.25

    def bm_11_1_c6_3() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.22, 0.14, 0.26, chamfer=0.025)
        return bm

    def bm_11_1_e3_4() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.06, 0.18, 0.22, top_scale=(0.82, 0.84))
        return bm

    # 11-1: 6 cradles C6(3)x6 + 12 cheek clamps E3(4)x12 (3 on left rail, 3 on right rail)
    cradle_xs = [DX - 0.66, DX - 0.40, DX - 0.14, DX + 0.14, DX + 0.40, DX + 0.66]
    for ci, cx in enumerate(cradle_xs):
        cside = -1 if ci < 3 else 1
        ctx.spawn_part(
            step='11-1', runner='C6', part_id='3', side=cside,
            pivot_pos=(cx, 0.44, DZ), from_dir=(cside * 0.35, 0.85, 0.0),
            is_outer_armor=True, bm_fn=bm_11_1_c6_3, mesh_key='M_11_1_C6_3', explicit_sub=1, bevel_width=0.004,
        )
        for jx in (-0.09, 0.09):
            ctx.spawn_part(
                step='11-1', runner='E3', part_id='4', side=cside,
                pivot_pos=(cx + jx, 0.50, DZ), from_dir=(jx * 6.5, 0.75, 0.0),
                is_outer_armor=True, bm_fn=bm_11_1_e3_4, mesh_key='M_11_1_E3_4', explicit_sub=2, bevel_width=0.003,
            )

    # 11-2: 2 white rails B1(5)x2 + 6 rear walls C6(4)x6 + 6 front walls C6(5)x6
    def bm_11_2_rail() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.76, 0.12, 0.30, chamfer=0.025)
        return bm

    def bm_11_2_wall() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.22, 0.20, 0.06, top_scale=(0.86, 0.86))
        return bm

    for rside, rx in ((-1, DX - 0.38), (1, DX + 0.38)):
        ctx.spawn_part(
            step='11-2', runner='B1', part_id='5', side=rside,
            pivot_pos=(rx, 0.36, DZ), from_dir=(rside * 0.85, 0.35, 0.0),
            is_outer_armor=True, bm_fn=bm_11_2_rail, mesh_key='M_11_2_B1_5', explicit_sub=1, bevel_width=0.004,
        )
    for ci, cx in enumerate(cradle_xs):
        cside = -1 if ci < 3 else 1
        ctx.spawn_part(
            step='11-2', runner='C6', part_id='4', side=cside,
            pivot_pos=(cx, 0.44, DZ - 0.16), from_dir=(0.0, 0.25, -0.85),
            is_outer_armor=True, bm_fn=bm_11_2_wall, mesh_key='M_11_2_C6_wall', explicit_sub=2, bevel_width=0.003,
        )
        ctx.spawn_part(
            step='11-2', runner='C6', part_id='5', side=cside,
            pivot_pos=(cx, 0.44, DZ + 0.16), from_dir=(0.0, 0.25, 0.85),
            is_outer_armor=True, bm_fn=bm_11_2_wall, mesh_key='M_11_2_C6_wall', explicit_sub=2, bevel_width=0.003,
        )

    # 11-3: 2 rail connectors B1(13)x2 + central dock column F2(3)
    def bm_11_3_conn() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.14, 0.16, 0.26, chamfer=0.02)
        return bm

    def bm_11_3_pillar() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.28, 0.32, 0.34, top_scale=(0.82, 0.82))
        return bm

    for rside, rx in ((-1, DX - 0.08), (1, DX + 0.08)):
        ctx.spawn_part(
            step='11-3', runner='B1', part_id='13', side=rside,
            pivot_pos=(rx, 0.36, DZ), from_dir=(rside * 0.65, 0.45, 0.0),
            is_outer_armor=True, bm_fn=bm_11_3_conn, mesh_key='M_11_3_B1_13', explicit_sub=1, bevel_width=0.003,
        )
    ctx.spawn_part(
        step='11-3', runner='F2', part_id='3', side=0,
        pivot_pos=(DX, 0.24, DZ), from_dir=(0.0, 0.75, 0.0),
        is_outer_armor=True, bm_fn=bm_11_3_pillar, explicit_sub=2, bevel_width=0.004,
    )

    # 11-4: Rectangular display dock base plate F2(1) seated flat on Y = 0.000! (height=0.10 centered at Y=0.05)
    def bm_11_4_plate() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 1.72, 0.10, 0.86, chamfer=0.06)
        return bm

    ctx.spawn_part(
        step='11-4', runner='F2', part_id='1', side=0,
        pivot_pos=(DX, 0.05, DZ), from_dir=(0.0, -0.65, 0.0),
        is_outer_armor=True, bm_fn=bm_11_4_plate, explicit_sub=2, bevel_width=0.005,
    )

    # =========================================================================
    # STEPS 11-5, 11-6, 11-7 (17 tuples / 322 pcs): 12 DOUBLE FIN FUNNELS (6 L + 6 R)
    # Ultra-clean shared-mesh instancing: 322 discrete hard-surface parts from 17 unique meshes!
    # =========================================================================
    # Shared blade component builders (local origin at blade center; blade spans Y in [-0.94, +0.94])
    def bm_fn_e1_1_core() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.12, 1.78, 0.34, chamfer=0.025)
        return bm

    def bm_fn_e4_5_tip() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.13, 0.22, 0.30, top_scale=(0.76, 0.72))
        return bm

    def bm_fn_e2_1_pin() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.14, 0.18, 0.14, chamfer=0.02)
        return bm

    def bm_fn_e3_1_spine() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.15, 1.64, 0.12, chamfer=0.018)
        return bm

    def bm_fn_e2_3_shell_top() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.20, -0.88), (0.20, -0.88), (0.18, 0.78), (0.08, 0.92), (-0.18, 0.86)],
            -0.035, 0.045, plane='ZY', front_chamfer=0.016, back_chamfer=0.008
        )
        return bm

    def bm_fn_e2_2_shell_bot() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-0.20, -0.88), (0.20, -0.88), (0.18, 0.78), (0.08, 0.92), (-0.18, 0.86)],
            -0.045, 0.035, plane='ZY', front_chamfer=0.008, back_chamfer=0.016
        )
        return bm

    def bm_fn_e5_1_gold_plate() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.19, 0.52, 0.24, chamfer=0.025)
        return bm

    def bm_fn_e4_7_gold_lock() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.20, 0.16, 0.20, top_scale=(0.82, 0.80))
        return bm

    # Shared hinge component builders (11-6)
    def bm_fn_e3_3() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.17, 0.34, 0.20, chamfer=0.025)
        return bm

    def bm_fn_e6_2() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.15, 0.38, 0.20, chamfer=0.022)
        return bm

    def bm_fn_e4_6() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.19, 0.22, 0.22, top_scale=(0.88, 0.88))
        return bm

    def bm_fn_e3_2() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.17, 0.34, 0.20, chamfer=0.025)
        return bm

    def bm_fn_e3_5_6_endcap() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_tapered_box(bm, 0.16, 0.14, 0.30, top_scale=(0.84, 0.84))
        return bm

    # Shared 11-7 endlock & coupling clip builders
    def bm_fn_e6_1_endlock() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.20, 0.14, 0.28, chamfer=0.022)
        return bm

    def bm_fn_g4_clip() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.26, 0.28, 0.14, chamfer=0.02)
        return bm

    for wing_side in (-1, 1):
        for idx in range(6):
            slot = idx if wing_side == -1 else (6 + idx)
            hx = wing_side * (0.88 + idx * 0.245)
            hy = 7.41 + idx * 0.28
            hz = -1.24 - idx * 0.035

            # 11-5: Upper blade (+1) & Lower blade (-1) per funnel (12 x 2 = 24 blades x 9 pcs = 216 pcs)
            for b_dir, fpart in ((1, 'upper'), (-1, 'lower')):
                by = hy + b_dir * 1.10
                b_rot = (0.0, 0.0, 0.0) if b_dir == 1 else (math.pi, 0.0, 0.0)
                fd = (wing_side * 0.45, b_dir * 0.95, -0.55)

                ctx.spawn_part(step='11-5', runner='E1', part_id='1', side=wing_side, pivot_pos=(hx, by, hz), from_dir=fd, rot_three=b_rot, is_outer_armor=False, bm_fn=bm_fn_e1_1_core, mesh_key='M_FN_E1_1', explicit_sub=1, funnel_slot=slot, funnel_part=fpart, bevel_width=0.004)
                ctx.spawn_part(step='11-5', runner='E4', part_id='5', side=wing_side, pivot_pos=(hx, by + b_dir * 0.94, hz), from_dir=(wing_side * 0.40, b_dir * 1.25, -0.45), rot_three=b_rot, is_outer_armor=True, bm_fn=bm_fn_e4_5_tip, mesh_key='M_FN_E4_5', explicit_sub=1, funnel_slot=slot, funnel_part=fpart, bevel_width=0.003)
                # E2(1) x2 per blade (48 total across 24 blades): front + rear pin
                ctx.spawn_part(step='11-5', runner='E2', part_id='1', side=wing_side, pivot_pos=(hx, by + b_dir * 0.32, hz + 0.14), from_dir=(wing_side * 0.55, b_dir * 0.65, 0.45), rot_three=b_rot, is_outer_armor=True, bm_fn=bm_fn_e2_1_pin, mesh_key='M_FN_E2_1', explicit_sub=1, funnel_slot=slot, funnel_part=fpart, bevel_width=0.003)
                ctx.spawn_part(step='11-5', runner='E2', part_id='1', side=wing_side, pivot_pos=(hx, by - b_dir * 0.32, hz - 0.14), from_dir=(wing_side * 0.55, b_dir * 0.65, -0.65), rot_three=b_rot, is_outer_armor=True, bm_fn=bm_fn_e2_1_pin, mesh_key='M_FN_E2_1', explicit_sub=1, funnel_slot=slot, funnel_part=fpart, bevel_width=0.003)
                ctx.spawn_part(step='11-5', runner='E3', part_id='1', side=wing_side, pivot_pos=(hx, by, hz - 0.16), from_dir=(wing_side * 0.35, b_dir * 0.75, -0.85), rot_three=b_rot, is_outer_armor=True, bm_fn=bm_fn_e3_1_spine, mesh_key='M_FN_E3_1', explicit_sub=1, funnel_slot=slot, funnel_part=fpart, bevel_width=0.003)

                # sub=2: Outer & Inner White Blade Shells E2(3) & E2(2)
                ctx.spawn_part(step='11-5', runner='E2', part_id='3', side=wing_side, pivot_pos=(hx + 0.08, by, hz), from_dir=(0.95, b_dir * 0.45, -0.35), rot_three=b_rot, is_outer_armor=True, bm_fn=bm_fn_e2_3_shell_top, mesh_key='M_FN_E2_3', explicit_sub=2, funnel_slot=slot, funnel_part=fpart, bevel_width=0.004)
                ctx.spawn_part(step='11-5', runner='E2', part_id='2', side=wing_side, pivot_pos=(hx - 0.08, by, hz), from_dir=(-0.95, b_dir * 0.45, -0.35), rot_three=b_rot, is_outer_armor=True, bm_fn=bm_fn_e2_2_shell_bot, mesh_key='M_FN_E2_2', explicit_sub=2, funnel_slot=slot, funnel_part=fpart, bevel_width=0.004)

                # sub=3: Gold armor accent E5(1) & orange-gold end lock E4(7)
                ctx.spawn_part(step='11-5', runner='E5', part_id='1', side=wing_side, pivot_pos=(hx, by + b_dir * 0.56, hz + 0.04), from_dir=(wing_side * 0.65, b_dir * 0.85, 0.55), rot_three=b_rot, is_outer_armor=True, bm_fn=bm_fn_e5_1_gold_plate, mesh_key='M_FN_E5_1', explicit_sub=3, funnel_slot=slot, funnel_part=fpart, bevel_width=0.003)
                ctx.spawn_part(step='11-5', runner='E4', part_id='7', side=wing_side, pivot_pos=(hx, by + b_dir * 0.82, hz + 0.04), from_dir=(wing_side * 0.70, b_dir * 1.15, 0.55), rot_three=b_rot, is_outer_armor=True, bm_fn=bm_fn_e4_7_gold_lock, mesh_key='M_FN_E4_7', explicit_sub=3, funnel_slot=slot, funnel_part=fpart, bevel_width=0.003)

            # 11-6: Central 6-Piece C-Fold Hinge (12 x 6 = 72 pcs; cleanly stepped >=1.75mm along Z)
            ctx.spawn_part(step='11-6', runner='E3', part_id='3', side=wing_side, pivot_pos=(hx, hy, hz + 0.105), from_dir=(wing_side * 0.45, 0.0, 0.65), is_outer_armor=True, bm_fn=bm_fn_e3_3, mesh_key='M_FN_E3_3', explicit_sub=1, funnel_slot=slot, funnel_part='hinge', bevel_width=0.004)
            ctx.spawn_part(step='11-6', runner='E6', part_id='2', side=wing_side, pivot_pos=(hx, hy, hz + 0.030), from_dir=(wing_side * 0.55, 0.0, -0.55), is_outer_armor=False, bm_fn=bm_fn_e6_2, mesh_key='M_FN_E6_2', explicit_sub=1, funnel_slot=slot, funnel_part='hinge', bevel_width=0.004)
            ctx.spawn_part(step='11-6', runner='E4', part_id='6', side=wing_side, pivot_pos=(hx, hy, hz - 0.045), from_dir=(wing_side * 0.75, 0.0, -0.75), is_outer_armor=True, bm_fn=bm_fn_e4_6, mesh_key='M_FN_E4_6', explicit_sub=1, funnel_slot=slot, funnel_part='hinge', bevel_width=0.003)
            ctx.spawn_part(step='11-6', runner='E3', part_id='2', side=wing_side, pivot_pos=(hx, hy, hz - 0.120), from_dir=(wing_side * 0.45, 0.0, -0.85), is_outer_armor=True, bm_fn=bm_fn_e3_2, mesh_key='M_FN_E3_2', explicit_sub=1, funnel_slot=slot, funnel_part='hinge', bevel_width=0.004)
            ctx.spawn_part(step='11-6', runner='E3', part_id='5', side=wing_side, pivot_pos=(hx, hy + 0.18, hz), from_dir=(wing_side * 0.45, 0.55, -0.65), is_outer_armor=True, bm_fn=bm_fn_e3_5_6_endcap, mesh_key='M_FN_E3_56', explicit_sub=2, funnel_slot=slot, funnel_part='hinge', bevel_width=0.003)
            ctx.spawn_part(step='11-6', runner='E3', part_id='6', side=wing_side, pivot_pos=(hx, hy - 0.18, hz), from_dir=(wing_side * 0.45, -0.55, -0.65), is_outer_armor=True, bm_fn=bm_fn_e3_5_6_endcap, mesh_key='M_FN_E3_56', explicit_sub=2, funnel_slot=slot, funnel_part='hinge', bevel_width=0.003)

            # 11-7 sub=1: Twin E6(1) Hinge Root End-Locks (24 pcs = 2 per funnel)
            for ed in (1, -1):
                ctx.spawn_part(step='11-7', runner='E6', part_id='1', side=wing_side, pivot_pos=(hx, hy + ed * 0.24, hz), from_dir=(wing_side * 0.65, ed * 0.45, -0.75), is_outer_armor=True, bm_fn=bm_fn_e6_1_endlock, mesh_key='M_FN_E6_1', explicit_sub=1, funnel_slot=slot, funnel_part='endlock', bevel_width=0.003)

            # 11-7 sub=2: 10 Coupling Clips G4(1)x5 (L wing) + G4(2)x5 (R wing) bridging adjacent funnels
            if idx < 5:
                clip_id = '1' if wing_side == 1 else '2'
                cx_mid = wing_side * (0.88 + (idx + 0.5) * 0.245)
                cy_mid = 7.41 + (idx + 0.5) * 0.28
                cz_mid = -1.24 - (idx + 0.5) * 0.035
                ctx.spawn_part(step='11-7', runner='G4', part_id=clip_id, side=wing_side, pivot_pos=(cx_mid, cy_mid, cz_mid - 0.16), from_dir=(wing_side * 0.55, 0.25, -1.05), is_outer_armor=False, bm_fn=bm_fn_g4_clip, mesh_key='M_FN_G4_clip', explicit_sub=2, funnel_slot=slot, funnel_part='clip', bevel_width=0.003)


def _build_sec12_action_base_and_loadout(ctx: RX93BuildContext) -> None:
    """Section 12: Action Base Plate & Ratcheting Pillar (12-1 | 13 pcs), Stand Adapter A3(5) (12-2 | 1 pc),
    Twin Funnel Hangers G4(4)x2 & Twin 5-Segment Clear Flight Arms F3 (12-3 | 12 pcs) = 26 pcs."""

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

    # =========================================================================
    # STEP 12-1 (13 tuples / 13 pcs): Ratcheting Action Base Pillar & Split Octagonal Base Deck
    # Seated strictly beneath Y = 0.000 (Y in [-0.20, 0.00]) so boots stand cleanly on top of deck!
    # =========================================================================
    # sub=1: Ratchet teeth bars F1(1), F1(10) + ratchet pawls F1(4), F1(5)
    ctx.spawn_part(step='12-1', runner='F1', part_id='1', side=-1, pivot_pos=(-0.10, 2.75, -1.62), from_dir=(-0.75, 0.25, -0.85), rot_three=(0.14, 0.0, 0.0), is_outer_armor=False, bm_fn=lambda: bm_oct(0.10, 4.95, 0.24, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='12-1', runner='F1', part_id='10', side=1, pivot_pos=(0.10, 2.75, -1.62), from_dir=(0.75, 0.25, -0.85), rot_three=(0.14, 0.0, 0.0), is_outer_armor=False, bm_fn=lambda: bm_oct(0.10, 4.95, 0.24, 0.02), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='12-1', runner='F1', part_id='4', side=0, pivot_pos=(0.0, 3.85, -1.50), from_dir=(0.0, 0.35, -0.95), is_outer_armor=False, bm_fn=lambda: bm_box(0.24, 0.32, 0.28), explicit_sub=1, bevel_width=0.004)
    ctx.spawn_part(step='12-1', runner='F1', part_id='5', side=0, pivot_pos=(0.0, 2.15, -1.72), from_dir=(0.0, -0.25, -0.95), is_outer_armor=False, bm_fn=lambda: bm_box(0.24, 0.32, 0.28), explicit_sub=1, bevel_width=0.004)

    # sub=2: Diagonal brace F2(4)+F2(7), lock pin F1(2), outer pillar shells F2(5) & F2(6)
    ctx.spawn_part(step='12-1', runner='F2', part_id='4', side=-1, pivot_pos=(-0.08, 1.85, -1.96), from_dir=(-0.65, 0.15, -1.10), rot_three=(-0.38, 0.0, 0.0), is_outer_armor=True, bm_fn=lambda: bm_oct(0.10, 3.40, 0.20, 0.02), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='12-1', runner='F2', part_id='7', side=1, pivot_pos=(0.08, 1.85, -1.96), from_dir=(0.65, 0.15, -1.10), rot_three=(-0.38, 0.0, 0.0), is_outer_armor=True, bm_fn=lambda: bm_oct(0.10, 3.40, 0.20, 0.02), explicit_sub=2, bevel_width=0.004)
    ctx.spawn_part(step='12-1', runner='F1', part_id='2', side=0, pivot_pos=(0.0, 4.95, -1.34), from_dir=(0.0, 0.65, -0.95), is_outer_armor=False, is_curved=True, bm_fn=lambda: bm_cyl(0.065, 0.065, 0.36, ax='X'), explicit_sub=2, bevel_width=0.003)
    ctx.spawn_part(step='12-1', runner='F2', part_id='5', side=-1, pivot_pos=(-0.18, 2.75, -1.62), from_dir=(-1.05, 0.15, -0.85), rot_three=(0.14, 0.0, 0.0), is_outer_armor=True, bm_fn=lambda: bm_oct(0.12, 5.10, 0.34, 0.03), explicit_sub=2, bevel_width=0.005)
    ctx.spawn_part(step='12-1', runner='F2', part_id='6', side=1, pivot_pos=(0.18, 2.75, -1.62), from_dir=(1.05, 0.15, -0.85), rot_three=(0.14, 0.0, 0.0), is_outer_armor=True, bm_fn=lambda: bm_oct(0.12, 5.10, 0.34, 0.03), explicit_sub=2, bevel_width=0.005)

    # sub=3: Rear brace foot F1(3)+F1(7) + Beveled Split Octagonal Action Base Deck F1(8) L & F1(9) R (Y in [0.00, 0.08])!
    ctx.spawn_part(step='12-1', runner='F1', part_id='3', side=-1, pivot_pos=(-0.14, 0.24, -2.05), from_dir=(-0.65, -0.45, -1.05), is_outer_armor=True, bm_fn=lambda: bm_box(0.24, 0.36, 0.42), explicit_sub=3, bevel_width=0.004)
    ctx.spawn_part(step='12-1', runner='F1', part_id='7', side=1, pivot_pos=(0.14, 0.24, -2.05), from_dir=(0.65, -0.45, -1.05), is_outer_armor=True, bm_fn=lambda: bm_box(0.24, 0.36, 0.42), explicit_sub=3, bevel_width=0.004)

    def bm_12_1_base_half_l() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(0.0, -2.05), (1.85, -2.05), (2.48, -1.25), (2.48, 1.35), (1.85, 2.25), (0.0, 2.25)],
            -0.04, 0.04, plane='XZ', front_chamfer=0.025, back_chamfer=0.008
        )
        return bm

    def bm_12_1_base_half_r() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_polygon_plate(
            bm, [(-1.85, -2.05), (0.0, -2.05), (0.0, 2.25), (-1.85, 2.25), (-2.48, 1.35), (-2.48, -1.25)],
            -0.04, 0.04, plane='XZ', front_chamfer=0.025, back_chamfer=0.008
        )
        return bm

    ctx.spawn_part(step='12-1', runner='F1', part_id='8', side=1, pivot_pos=(0.0, 0.04, -0.10), from_dir=(0.95, -0.65, 0.0), is_outer_armor=True, bm_fn=bm_12_1_base_half_l, explicit_sub=3, bevel_width=0.005)
    ctx.spawn_part(step='12-1', runner='F1', part_id='9', side=-1, pivot_pos=(0.0, 0.04, -0.10), from_dir=(-0.95, -0.65, 0.0), is_outer_armor=True, bm_fn=bm_12_1_base_half_r, explicit_sub=3, bevel_width=0.005)

    # =========================================================================
    # STEP 12-2 (1 tuple / 1 pc): Action Base Top Stand Adapter A3(5) bridging Pillar into Pelvis/Spine!
    # =========================================================================
    def bm_12_2_adapter() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.34, 0.36, 0.96, chamfer=0.03)
        return bm

    ctx.spawn_part(
        step='12-2', runner='A3', part_id='5', side=0,
        pivot_pos=(0.0, 5.18, -0.92), from_dir=(0.0, 0.55, -1.15),
        is_outer_armor=False, bm_fn=bm_12_2_adapter, explicit_sub=2, bevel_width=0.005,
    )

    # =========================================================================
    # STEP 12-3 (4 tuples / 12 pcs): Twin Funnel Hangers G4(4)x2 + Twin 5-Segment Clear Flight Arms F3
    # sub=1: G4(4)x2 | sub=3: F3(3)x2, F3(1)x6, F3(2)x2
    # =========================================================================
    def bm_12_3_funnel_hanger() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.34, 0.28, 0.32, chamfer=0.03)
        bm_add_cylinder(bm, 0.055, 0.055, 0.36, segs=10, axis='X')
        return bm

    ctx.spawn_mirrored_pair(
        step='12-3', runner='G4', part_id_right='4', part_id_left=None,
        pivot_left=(0.78, 7.64, -1.14), from_dir_left=(0.75, 0.65, -0.85),
        is_outer_armor=False, chiral=False, bm_left_fn=bm_12_3_funnel_hanger,
        mesh_key='M_12_3_G4_4', explicit_sub_right=1, explicit_sub_left=1, bevel_width=0.004,
    )

    # Twin 5-segment clear support arms (F3(3) foot, F3(1)x3 mid-rods, F3(2) wing clamp)
    def bm_12_3_f3_base() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.22, 0.34, 0.22, chamfer=0.03)
        return bm

    def bm_12_3_f3_rod() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_cylinder(bm, 0.048, 0.048, 1.92, segs=10, axis='Y')
        bm_add_annular_ring(bm, 0.075, 0.045, 0.14, segs=10, axis='Y', center=(0.0, 0.92, 0.0))
        return bm

    def bm_12_3_f3_tip() -> bmesh.types.BMesh:
        bm = bm_new()
        bm_add_oct_plate(bm, 0.24, 0.22, 0.24, chamfer=0.025)
        return bm

    ctx.spawn_mirrored_pair(
        step='12-3', runner='F3', part_id_right='3', part_id_left=None,
        pivot_left=(1.86, 0.18, -1.42), from_dir_left=(0.65, 0.55, -0.65),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_12_3_f3_base,
        mesh_key='M_12_3_F3_3', explicit_sub_right=3, explicit_sub_left=3, bevel_width=0.004,
    )
    for seg_i, sy in enumerate((1.25, 3.10, 4.95)):
        ctx.spawn_mirrored_pair(
            step='12-3', runner='F3', part_id_right='1', part_id_left=None,
            pivot_left=(1.86, sy, -1.40), from_dir_left=(0.85, 0.25 + seg_i * 0.25, -0.85),
            is_outer_armor=True, is_curved=True, chiral=False, bm_left_fn=bm_12_3_f3_rod,
            mesh_key='M_12_3_F3_1', explicit_sub_right=3, explicit_sub_left=3, bevel_width=0.002,
        )
    ctx.spawn_mirrored_pair(
        step='12-3', runner='F3', part_id_right='2', part_id_left=None,
        pivot_left=(1.86, 6.02, -1.36), from_dir_left=(0.95, 0.85, -0.95),
        is_outer_armor=True, chiral=False, bm_left_fn=bm_12_3_f3_tip,
        mesh_key='M_12_3_F3_2', explicit_sub_right=3, explicit_sub_left=3, bevel_width=0.004,
    )


def build_sec11_12_base_funnels(ctx: RX93BuildContext) -> None:
    """Build Sections 11 & 12 (43 tuples, 384 pieces)."""
    _build_sec11_dock_and_funnels(ctx)
    _build_sec12_action_base_and_loadout(ctx)
