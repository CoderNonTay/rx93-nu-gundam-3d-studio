"""
Tier 1 — Round 7 Part-Accurate 96-Step / 508-Tuple 3D & 2D Fidelity Functional Verification
(R7-REQ-1..R7-REQ-6, 30 explicit tests: 5 per requirement area, zero @pytest.mark.parametrize inflation).

Every test executes genuine opaque-box assertions over live HTTP (`/kits/rx93-nu-verka/kit.json`,
`/kits/rx93-nu-verka/model.glb`), real Chromium DOM/CSS/SVG, live SwiftShader WebGL 2.0 rAF
`gl.readPixels` framebuffers, and the read-only `window.__MECHA_STUDIO_DEBUG__` (`getModelInfo()`,
`getStepAudit(stepId)`) contract defined in PROJECT.md § Round 7 Binding Interface Contracts §1–§3.
"""

from __future__ import annotations

import json
import math
import re
import struct
import time
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

import pytest
from playwright.sync_api import Page, expect

from helpers import (
    DEFAULT_KIT_ID,
    EXPECTED_3D_DECAL_ZONE_COUNTS,
    FORBIDDEN_CLUTTER_SELECTORS,
    WORKSHOP_3D_HUD_SELECTORS,
    ZERO_PART_COMBINE_STEPS,
    as_xyz,
    assert_debug_hook_alias_parity,
    assert_no_glaring_white_in_dark_mode,
    assert_svg_has_no_hardcoded_white_bg,
    assert_zero_hud_overlaps,
    call_studio_debug,
    close_studio_options_if_open,
    compute_rect_overlap_area,
    decal_internal_outer_visible,
    decal_total_count,
    decal_visible_count,
    decal_zone_totals,
    decompress_body,
    ensure_steps_drawer_closed,
    ensure_studio_options_open,
    extract_funnel_deployed_count,
    extract_funnel_total_count,
    extract_funnel_unit_xyz,
    extract_funnel_units,
    get_2d_step_svg,
    get_console_errors,
    get_page_errors,
    http_fetch,
    is_control_checked,
    jump_to_step_3d,
    open_step_in_2d_manual,
    pick_first,
    sample_webgl_canvas,
    select_3d_decal_zone,
    set_color_mode_3d,
    set_decal_mode_3d,
    set_funnel_attack_3d,
    set_isolate_step_3d,
    set_stage_mode_3d,
    set_step_anim_progress,
    set_theme,
    set_xray_mode_3d,
    switch_main_tab,
    toggle_timeline_play,
    vec_dist,
    wait_raf_frames,
)

pytestmark = pytest.mark.tier1


# ===========================================================================
# Shared Round 7 Opaque-Box Helpers (Non-`test_` names; reusable across Tiers 1–4)
# ===========================================================================

_KIT_JSON_CACHE: Dict[str, Dict[str, Any]] = {}

VALID_R7_MAT_ROLES: Set[str] = {
    "armor",
    "navy",
    "frame",
    "gold",
    "accent",
    "metal",
    "clear_green",
    "clear_pink",
    "clear_cyan",
}

REQUIRED_GLTF_EXTRAS_KEYS: Tuple[str, ...] = (
    "rx93_step",
    "rx93_section",
    "rx93_sub",
    "rx93_side",
    "rx93_runner",
    "rx93_part_id",
    "rx93_part_code",
    "rx93_instance",
    "rx93_mat_role",
    "rx93_is_outer_armor",
    "rx93_is_curved",
    "rx93_pivot_pos",
    "rx93_from_dir",
    "rx93_funnel_slot",
    "rx93_funnel_part",
)

PART_CODE_TOKEN_RE = re.compile(r"(?<![A-Za-z0-9_-])([A-Z]{1,4}(?:-[A-Z0-9]+)?\d{0,2}\([A-Za-z0-9_]+\))")

FORBIDDEN_2D_HARDCODED_LIGHT_HEXES: Tuple[str, ...] = (
    "#ffffff",
    "#f8f7f4",
    "#f8fafc",
    "#fcfbf9",
    "#fff1f2",
    "#fffbeb",
    "#ecfdf5",
    "#f0f9ff",
    "#f1f5f9",
    "#fff7ed",
)


def fetch_rx93_kit_json(base_url: str) -> Dict[str, Any]:
    """Fetch `/kits/rx93-nu-verka/kit.json` via opaque-box HTTP and cache per `base_url`."""
    cached = _KIT_JSON_CACHE.get(base_url)
    if cached is not None:
        return cached
    st, hdrs, raw = http_fetch(base_url, "/kits/rx93-nu-verka/kit.json")
    assert st == 200, f"Expected HTTP 200 for /kits/rx93-nu-verka/kit.json, got {st}"
    body = decompress_body(hdrs, raw)
    data = json.loads(body.decode("utf-8"))
    assert isinstance(data, dict) and data.get("id") == DEFAULT_KIT_ID
    _KIT_JSON_CACHE[base_url] = data
    return data


def derive_rx93_kit_ground_truth(kit_data: Dict[str, Any]) -> Dict[str, Any]:
    """Derive exact 96-step, 90-physical-step, 6-combine-step, and 508-(step, part_code) maps from `kit.json`."""
    plastic_runners_set: Set[str] = set((kit_data.get("runners") or {}).keys())
    all_steps: List[str] = []
    step_map: Dict[str, Dict[str, Any]] = {}
    physical_steps: List[str] = []
    zero_part_combine_steps: List[str] = []
    kit_508_pairs: Set[Tuple[str, str]] = set()
    step_part_codes: Dict[str, List[str]] = {}
    step_plastic_runners: Dict[str, Set[str]] = {}
    step_all_orders: Dict[str, List[int]] = {}
    step_part_orders: Dict[str, List[int]] = {}
    step_part_allowed_orders: Dict[Tuple[str, str], Set[int]] = {}
    total_molded_pieces = 0
    total_micro_steps = 0

    for sec in kit_data.get("sections") or []:
        for st_obj in sec.get("steps") or []:
            sid = str(st_obj["step"])
            all_steps.append(sid)
            step_map[sid] = st_obj

            parts_list = st_obj.get("parts") or []
            codes_ordered: List[str] = []
            seen_codes: Set[str] = set()
            runners_here: Set[str] = set()
            for r_code, p_id, qty in parts_list:
                r_str = str(r_code)
                p_str = str(p_id)
                code = f"{r_str}({p_str})"
                total_molded_pieces += int(qty)
                kit_508_pairs.add((sid, code))
                if code not in seen_codes:
                    seen_codes.add(code)
                    codes_ordered.append(code)
                if r_str in plastic_runners_set:
                    runners_here.add(r_str)

            step_part_codes[sid] = codes_ordered
            step_plastic_runners[sid] = runners_here
            if len(parts_list) == 0:
                zero_part_combine_steps.append(sid)
            else:
                physical_steps.append(sid)

            ms_list = st_obj.get("microSteps") or []
            total_micro_steps += len(ms_list)
            all_ord: List[int] = []
            part_ord: List[int] = []
            for ms in ms_list:
                ord_num = int(ms["order"])
                all_ord.append(ord_num)
                ms_parts = ms.get("parts") or []
                if len(ms_parts) > 0:
                    part_ord.append(ord_num)
                for r_code, p_id, _qty in ms_parts:
                    code = f"{r_code}({p_id})"
                    step_part_allowed_orders.setdefault((sid, code), set()).add(ord_num)

            step_all_orders[sid] = sorted(all_ord)
            step_part_orders[sid] = sorted(part_ord)

    return {
        "plastic_runners_set": plastic_runners_set,
        "all_steps": all_steps,
        "step_map": step_map,
        "physical_steps": physical_steps,
        "physical_steps_set": set(physical_steps),
        "zero_part_combine_steps": zero_part_combine_steps,
        "zero_part_combine_set": set(zero_part_combine_steps),
        "kit_508_pairs": kit_508_pairs,
        "step_part_codes": step_part_codes,
        "step_plastic_runners": step_plastic_runners,
        "step_all_orders": step_all_orders,
        "step_part_orders": step_part_orders,
        "step_part_allowed_orders": step_part_allowed_orders,
        "total_molded_pieces": total_molded_pieces,
        "total_micro_steps": total_micro_steps,
    }


def _mat4_upper3x3_det(m: Sequence[float]) -> float:
    """Compute determinant of the upper-left 3x3 submatrix of a column-major glTF 4x4 matrix."""
    m00, m10, m20 = float(m[0]), float(m[1]), float(m[2])
    m01, m11, m21 = float(m[4]), float(m[5]), float(m[6])
    m02, m12, m22 = float(m[8]), float(m[9]), float(m[10])
    return (
        m00 * (m11 * m22 - m12 * m21)
        - m01 * (m10 * m22 - m12 * m20)
        + m02 * (m10 * m21 - m11 * m20)
    )


def fetch_and_parse_rx93_glb(base_url: str) -> Dict[str, Any]:
    """Fetch `/kits/rx93-nu-verka/model.glb` over HTTP and parse binary glTF 2.0 header & JSON chunk."""
    st, hdrs, raw = http_fetch(base_url, "/kits/rx93-nu-verka/model.glb", timeout=20.0)
    assert st == 200, f"Expected HTTP 200 for /kits/rx93-nu-verka/model.glb, got {st}"
    body = decompress_body(hdrs, raw)
    ctype = hdrs.get("content-type", "").lower()
    assert len(body) >= 28, f"model.glb too short ({len(body)} bytes)"
    magic, version, total_len = struct.unpack_from("<III", body, 0)
    assert magic == 0x46546C67, f"Invalid glTF magic 0x{magic:08x} (expected 0x46546C67 'glTF')"
    assert version == 2, f"Expected glTF version 2, got {version}"
    assert total_len == len(body), f"glTF header length {total_len} != HTTP body length {len(body)}"

    chunk0_len, chunk0_type = struct.unpack_from("<II", body, 12)
    assert chunk0_type == 0x4E4F534A, f"Expected chunk 0 JSON (0x4E4F534A), got 0x{chunk0_type:08x}"
    json_bytes = body[20 : 20 + chunk0_len]
    gltf = json.loads(json_bytes.decode("utf-8"))

    meshes = gltf.get("meshes") or []
    nodes = gltf.get("nodes") or []
    mesh_nodes: List[Dict[str, Any]] = []
    for idx, node in enumerate(nodes):
        if "mesh" not in node:
            continue
        mesh_idx = int(node["mesh"])
        assert 0 <= mesh_idx < len(meshes), f"Node {idx} references out-of-range mesh {mesh_idx}"
        mesh_obj = meshes[mesh_idx]
        merged_extras: Dict[str, Any] = {}
        if isinstance(mesh_obj.get("extras"), dict):
            merged_extras.update(mesh_obj["extras"])
        if isinstance(node.get("extras"), dict):
            merged_extras.update(node["extras"])
        mesh_nodes.append(
            {
                "nodeIndex": idx,
                "name": node.get("name", f"node_{idx}"),
                "meshIndex": mesh_idx,
                "node": node,
                "nodeExtras": node.get("extras"),
                "extras": merged_extras,
            }
        )

    return {
        "status": st,
        "contentType": ctype,
        "byteLength": len(body),
        "magic": magic,
        "version": version,
        "gltf": gltf,
        "nodes": nodes,
        "meshes": meshes,
        "meshNodes": mesh_nodes,
    }


def wait_for_glb_upgrade(
    page: Page,
    expected_kit_id: str = DEFAULT_KIT_ID,
    timeout_ms: int = 18000,
) -> Dict[str, Any]:
    """
    Wait cleanly for async `loadKitGLBUpgrade` on `rx93-nu-verka` to report
    `getModelInfo().upgradedFromGLB === true`, failing fast with a descriptive
    AssertionError (zero unhandled JS TypeError, zero 35s hang) if R7-M4 contract is missing.
    """
    deadline = time.perf_counter() + (timeout_ms / 1000.0)
    last_snapshot: Dict[str, Any] = {}
    while time.perf_counter() < deadline:
        snap = page.evaluate(
            """() => {
                const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                if (!dbg) return { __err__: 'missing_debug_hook' };
                if (typeof dbg.getModelInfo !== 'function') {
                    return { __err__: 'missing_getModelInfo', keys: Object.keys(dbg) };
                }
                try {
                    const info = dbg.getModelInfo();
                    return { ok: true, info: (info && typeof info === 'object') ? info : { raw: info } };
                } catch (e) {
                    return { __err__: 'call_threw', message: String(e) };
                }
            }"""
        )
        assert snap.get("__err__") != "missing_debug_hook", (
            "[R7 CONTRACT MISSING] window.__MECHA_STUDIO_DEBUG__ is undefined"
        )
        assert snap.get("__err__") != "missing_getModelInfo", (
            f"[R7 CONTRACT MISSING] getModelInfo() missing on debug hook (keys={snap.get('keys')})"
        )
        assert snap.get("__err__") != "call_threw", (
            f"[R7 CONTRACT ERROR] getModelInfo() threw in JS: {snap.get('message')}"
        )
        info = snap.get("info") or {}
        last_snapshot = info
        if info.get("upgradedFromGLB") is True:
            if expected_kit_id:
                assert info.get("kitId") == expected_kit_id, (
                    f"[R7-REQ-1] Expected getModelInfo().kitId == {expected_kit_id!r}, got {info.get('kitId')!r}"
                )
            wait_raf_frames(page, 2)
            return info
        if info.get("glbLoaded") is True and "upgradedFromGLB" not in info:
            raise AssertionError(
                f"[R7-M4 CONTRACT MISSING] GLB loaded under legacy R6 schema without R7 "
                f"`upgradedFromGLB` / completeness fields: {info}"
            )
        page.wait_for_timeout(40)

    raise AssertionError(
        f"[R7-REQ-1] Timed out after {timeout_ms}ms waiting for "
        f"getModelInfo().upgradedFromGLB === true on {page.url}; last getModelInfo()={last_snapshot}"
    )


def get_r7_model_info(page: Page) -> Dict[str, Any]:
    """Read `window.__MECHA_STUDIO_DEBUG__.getModelInfo()` safely without JS TypeError."""
    res = page.evaluate(
        """() => {
            const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
            if (!dbg) return { __err__: 'missing_debug_hook' };
            if (typeof dbg.getModelInfo !== 'function') {
                return { __err__: 'missing_getModelInfo', keys: Object.keys(dbg) };
            }
            try {
                return { ok: true, aliasMatch: window.__MECHA_STUDIO_DEBUG__ === window.__RX93_STUDIO_DEBUG__, data: dbg.getModelInfo() };
            } catch (e) {
                return { __err__: 'call_threw', message: String(e) };
            }
        }"""
    )
    assert res.get("__err__") is None, f"[R7 CONTRACT ERROR] getModelInfo() failed: {res}"
    assert res.get("aliasMatch") is True, "window.__MECHA_STUDIO_DEBUG__ !== window.__RX93_STUDIO_DEBUG__"
    data = res.get("data")
    assert isinstance(data, dict), f"Expected getModelInfo() dict, got {type(data)}"
    return data


def get_step_audit(page: Page, step_id: Optional[str] = None) -> Dict[str, Any]:
    """Call `window.__MECHA_STUDIO_DEBUG__.getStepAudit(stepId)` with clean AssertionError guards."""
    res = page.evaluate(
        """(sid) => {
            const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
            if (!dbg) return { __err__: 'missing_debug_hook' };
            if (typeof dbg.getStepAudit !== 'function') {
                return { __err__: 'missing_getStepAudit', keys: Object.keys(dbg) };
            }
            try {
                const data = sid === null ? dbg.getStepAudit() : dbg.getStepAudit(sid);
                return { ok: true, data };
            } catch (e) {
                return { __err__: 'call_threw', message: String(e) };
            }
        }""",
        step_id,
    )
    assert res.get("__err__") != "missing_debug_hook", (
        "[R7 CONTRACT MISSING] window.__MECHA_STUDIO_DEBUG__ is undefined"
    )
    assert res.get("__err__") != "missing_getStepAudit", (
        f"[R7-M4 CONTRACT MISSING] window.__MECHA_STUDIO_DEBUG__.getStepAudit(stepId) is not a function "
        f"(available keys: {res.get('keys')})"
    )
    assert res.get("__err__") != "call_threw", (
        f"[R7 CONTRACT ERROR] getStepAudit({step_id!r}) threw in JS: {res.get('message')}"
    )
    data = res.get("data")
    assert isinstance(data, dict), f"getStepAudit({step_id!r}) must return a dict, got {type(data)}"
    return data


def extract_covered_physical_steps_count(info: Dict[str, Any], expected_set: Optional[Set[str]] = None) -> int:
    """Normalize `getModelInfo().coveredPhysicalSteps` (permitted as int `90` or 90-item sequence)."""
    raw = info.get("coveredPhysicalSteps")
    if isinstance(raw, int) and not isinstance(raw, bool):
        return raw
    if isinstance(raw, (list, tuple)):
        if expected_set is not None:
            assert set(str(x) for x in raw) == expected_set, (
                f"coveredPhysicalSteps list mismatch against kit.json physical steps: "
                f"missing={sorted(expected_set - set(str(x) for x in raw))}, "
                f"extra={sorted(set(str(x) for x in raw) - expected_set)}"
            )
        return len(raw)
    raise AssertionError(
        f"[R7-REQ-1] Expected getModelInfo().coveredPhysicalSteps as int 90 or list of 90 steps, got {raw!r}"
    )


def wait_camera_settled(page: Page, max_frames: int = 36, eps: float = 1e-4) -> Dict[str, Any]:
    """Wait until `getCameraInfo().position` and `target` stop damping across consecutive rAFs."""
    prev_pos: Optional[Tuple[float, float, float]] = None
    prev_tgt: Optional[Tuple[float, float, float]] = None
    stable_streak = 0
    last_cam: Dict[str, Any] = {}
    for _ in range(max_frames):
        wait_raf_frames(page, 1)
        last_cam = call_studio_debug(page, "getCameraInfo")
        pos = as_xyz(pick_first(last_cam, "position", "camPos", "cameraPos"))
        tgt = as_xyz(pick_first(last_cam, "target", "pivot", "lookAt"))
        if prev_pos is not None and prev_tgt is not None:
            if vec_dist(pos, prev_pos) <= eps and vec_dist(tgt, prev_tgt) <= eps:
                stable_streak += 1
                if stable_streak >= 2:
                    return last_cam
            else:
                stable_streak = 0
        prev_pos = pos
        prev_tgt = tgt
    return last_cam


def pause_and_scrub_3d(page: Page, pct: int) -> None:
    """Pause timeline playback, settle camera damping, and scrub `#animScrubber` to integer `pct` (0..100)."""
    toggle_timeline_play(page, False)
    wait_camera_settled(page)
    set_step_anim_progress(page, pct)
    wait_raf_frames(page, 2)


def capture_webgl_grid_signature(page: Page, stride: int = 4) -> Dict[str, Any]:
    """
    Sample the entire `#webglCanvas` WebGL2 framebuffer inside `requestAnimationFrame` on a
    deterministic `stride`-pixel grid so peripheral fly-in sub-steps (`①`, `②`, `③`), asymmetric
    L/R parts, and upper-body inner skeletons register crisp quantitative pixel deltas.
    """
    res = page.evaluate(
        """(stepStride) => new Promise((resolve) => {
            requestAnimationFrame(() => {
                const c = document.getElementById('webglCanvas');
                if (!c || c.width <= 0 || c.height <= 0) {
                    resolve({ hasWebGL2: false, width: 0, height: 0, totalSampled: 0, nonZeroAlpha: 0,
                              upperHalfNonZeroAlpha: 0, leftHalfNonZeroAlpha: 0, rightHalfNonZeroAlpha: 0,
                              quantizedColors: 0, avgChroma: 0, samples: [] });
                    return;
                }
                const gl = c.getContext('webgl2');
                if (!gl) {
                    resolve({ hasWebGL2: false, width: c.width, height: c.height, totalSampled: 0, nonZeroAlpha: 0,
                              upperHalfNonZeroAlpha: 0, leftHalfNonZeroAlpha: 0, rightHalfNonZeroAlpha: 0,
                              quantizedColors: 0, avgChroma: 0, samples: [] });
                    return;
                }
                const w = c.width;
                const h = c.height;
                const buf = new Uint8Array(w * h * 4);
                gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);

                const s = Math.max(2, Number(stepStride) || 4);
                const upperY = Math.floor(h * 0.48);
                const midX = Math.floor(w * 0.50);
                let totalSampled = 0;
                let nonZeroAlpha = 0;
                let upperHalfNonZeroAlpha = 0;
                let leftHalfNonZeroAlpha = 0;
                let rightHalfNonZeroAlpha = 0;
                let chromaSum = 0;
                const colorSet = new Set();
                const samples = [];

                for (let y = 0; y < h; y += s) {
                    for (let x = 0; x < w; x += s) {
                        const idx = (y * w + x) * 4;
                        const r = buf[idx];
                        const g = buf[idx + 1];
                        const b = buf[idx + 2];
                        const a = buf[idx + 3];
                        totalSampled++;
                        if (a > 10) {
                            nonZeroAlpha++;
                            if (y >= upperY) upperHalfNonZeroAlpha++;
                            if (x < midX) leftHalfNonZeroAlpha++;
                            else rightHalfNonZeroAlpha++;
                            const mx = Math.max(r, g, b);
                            const mn = Math.min(r, g, b);
                            chromaSum += (mx - mn);
                            colorSet.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
                        }
                        samples.push((r << 24) | (g << 16) | (b << 8) | a);
                    }
                }
                resolve({
                    hasWebGL2: true,
                    width: w,
                    height: h,
                    totalSampled,
                    nonZeroAlpha,
                    upperHalfNonZeroAlpha,
                    leftHalfNonZeroAlpha,
                    rightHalfNonZeroAlpha,
                    quantizedColors: colorSet.size,
                    avgChroma: nonZeroAlpha > 0 ? (chromaSum / nonZeroAlpha) : 0.0,
                    samples,
                });
            });
        })""",
        stride,
    )
    assert isinstance(res, dict) and res.get("hasWebGL2") is True, (
        f"Expected active WebGL2 framebuffer on #webglCanvas, got {res}"
    )
    return res


def compute_webgl_grid_delta(sig_a: Dict[str, Any], sig_b: Dict[str, Any], channel_tol: int = 16) -> Dict[str, Any]:
    """Compare two `capture_webgl_grid_signature` snapshots and return quantitative pixel change stats."""
    arr_a = sig_a.get("samples") or []
    arr_b = sig_b.get("samples") or []
    assert len(arr_a) == len(arr_b) and len(arr_a) > 0, (
        f"Grid signature dimension mismatch: {len(arr_a)} vs {len(arr_b)}"
    )
    changed = 0
    sum_l1 = 0
    for pa, pb in zip(arr_a, arr_b):
        ua = int(pa) & 0xFFFFFFFF
        ub = int(pb) & 0xFFFFFFFF
        if ua == ub:
            continue
        ra, ga, ba, aa = (ua >> 24) & 0xFF, (ua >> 16) & 0xFF, (ua >> 8) & 0xFF, ua & 0xFF
        rb, gb, bb, ab = (ub >> 24) & 0xFF, (ub >> 16) & 0xFF, (ub >> 8) & 0xFF, ub & 0xFF
        l1 = abs(ra - rb) + abs(ga - gb) + abs(ba - bb) + abs(aa - ab)
        sum_l1 += l1
        if l1 >= channel_tol:
            changed += 1
    total = len(arr_a)
    return {
        "totalSampled": total,
        "changedPixels": changed,
        "changedRatio": changed / float(total),
        "meanL1": sum_l1 / float(total),
    }


def set_part_labels_3d(page: Page, enabled: bool) -> bool:
    """Safely toggle `#btnToggleLabels` inside `#studioOptionsPopover` and close the popover."""
    ensure_studio_options_open(page)
    try:
        btn = page.locator("#studioOptionsPopover #btnToggleLabels").first
        assert btn.count() > 0, "[CONTRACT MISSING] #studioOptionsPopover #btnToggleLabels not found"
        cur = is_control_checked(btn)
        if cur != enabled:
            btn.click()
            wait_raf_frames(page, 2)
        final_state = is_control_checked(btn)
        assert final_state is enabled, f"Expected #btnToggleLabels checked={enabled}, got {final_state}"
        return final_state
    finally:
        close_studio_options_if_open(page)
        wait_raf_frames(page, 2)


def set_sub_assembly_scope_3d(page: Page, enabled: bool) -> bool:
    """Safely toggle `#btnWorkshopScope` inside `#studioOptionsPopover` and close the popover."""
    ensure_studio_options_open(page)
    try:
        btn = page.locator("#studioOptionsPopover #btnWorkshopScope").first
        assert btn.count() > 0, "[CONTRACT MISSING] #studioOptionsPopover #btnWorkshopScope not found"
        cur = is_control_checked(btn)
        if cur != enabled:
            btn.click()
            wait_raf_frames(page, 2)
        final_state = is_control_checked(btn)
        assert final_state is enabled, f"Expected #btnWorkshopScope checked={enabled}, got {final_state}"
        return final_state
    finally:
        close_studio_options_if_open(page)
        wait_raf_frames(page, 2)


def get_visible_callout_badges(page: Page) -> Dict[str, Any]:
    """
    Inspect pooled `#partLabelsLayer .part-callout-badge` elements (filtering strictly for
    computed-visible active badges) and `#calloutLeaderSvg` geometry for NaN/off-viewport defects.
    """
    return page.evaluate(
        """() => {
            const vp = document.getElementById('viewport3d');
            const vpRect = vp ? vp.getBoundingClientRect() : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight };
            const rawNodes = Array.from(document.querySelectorAll('#partLabelsLayer .part-callout-badge, .part-callout-badge'));
            const seen = new Set();
            const visibleBadges = [];
            for (const el of rawNodes) {
                if (seen.has(el)) continue;
                seen.add(el);
                if (el.hidden) continue;
                const cs = window.getComputedStyle(el);
                if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.05) {
                    continue;
                }
                const r = el.getBoundingClientRect();
                if (r.width <= 1 || r.height <= 1) continue;
                const txt = (el.textContent || '').trim();
                const tf = el.style.transform || cs.transform || '';
                const hasBadNumber = /NaN|Infinity/i.test(tf) || !Number.isFinite(r.left) || !Number.isFinite(r.top);
                const insideViewport = (
                    r.left >= vpRect.left - 1.5 &&
                    r.right <= vpRect.right + 1.5 &&
                    r.top >= vpRect.top - 1.5 &&
                    r.bottom <= vpRect.bottom + 1.5
                );
                visibleBadges.push({
                    text: txt,
                    partCodeAttr: el.dataset.partCode || '',
                    transform: tf,
                    hasBadNumber,
                    insideViewport,
                    rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
                });
            }

            const svg = document.getElementById('calloutLeaderSvg');
            let badLeaderAttrs = [];
            let visibleLeaderCount = 0;
            if (svg) {
                for (const node of svg.querySelectorAll('path, line, polyline, circle')) {
                    const cs = window.getComputedStyle(node);
                    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.05) continue;
                    visibleLeaderCount++;
                    for (const attr of ['d', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'points']) {
                        const val = node.getAttribute(attr);
                        if (val && /NaN|Infinity/i.test(val)) {
                            badLeaderAttrs.push(`${node.tagName}.${attr}=${val}`);
                        }
                    }
                }
            }
            return {
                totalPooledCount: seen.size,
                visibleCount: visibleBadges.length,
                visibleBadges,
                visibleLeaderCount,
                badLeaderAttrs,
                viewportRect: { left: vpRect.left, top: vpRect.top, right: vpRect.right, bottom: vpRect.bottom },
            };
        }"""
    )


def extract_badge_part_code(badge_entry: Dict[str, Any]) -> Optional[str]:
    """Extract canonical `RUNNER(PART)` token from a visible `.part-callout-badge`."""
    attr = (badge_entry.get("partCodeAttr") or "").strip()
    if attr and "(" in attr and attr.endswith(")"):
        return attr
    m = PART_CODE_TOKEN_RE.search(badge_entry.get("text") or "")
    return m.group(1) if m else None


def assert_r7_callout_and_hud_integrity(
    page: Page,
    context_label: str = "",
    expected_codes: Optional[Set[str]] = None,
    max_area_px2: float = 0.5,
) -> Dict[str, Any]:
    """
    Assert `<= 0.5 px²` pairwise overlap across all 3D HUD bars and visible `.part-callout-badge`
    elements, 100% `#viewport3d` containment, zero `NaN`/`Infinity` leaders, and valid step part codes.
    """
    wait_raf_frames(page, 2)
    hud_selectors = (*WORKSHOP_3D_HUD_SELECTORS, "#animPhaseHint", ".part-callout-badge")
    assert_zero_hud_overlaps(page, context_label=context_label, selectors=hud_selectors, max_area_px2=max_area_px2)

    snap = get_visible_callout_badges(page)
    assert snap["badLeaderAttrs"] == [], (
        f"[R7-REQ-3] NaN/Infinity in #calloutLeaderSvg ({context_label}): {snap['badLeaderAttrs']}"
    )
    for b in snap["visibleBadges"]:
        assert not b["hasBadNumber"], f"[R7-REQ-3] NaN/Infinity in badge transform ({context_label}): {b}"
        assert b["insideViewport"], (
            f"[R7-REQ-3] Callout badge overflows #viewport3d ({context_label}): "
            f"badge={b['rect']} viewport={snap['viewportRect']}"
        )
        if expected_codes is not None:
            code = extract_badge_part_code(b)
            assert code in expected_codes, (
                f"[R7-REQ-3] Orphan/phantom 3D callout badge {code!r} (text={b['text']!r}) on {context_label}; "
                f"expected subset of {sorted(expected_codes)}"
            )
    return snap


def hydrate_all_2d_sheets_fast(page: Page) -> int:
    """Hydrate all lazy `.pdf-sheet-skeleton` sheets in `Sách 2D` via real TOC clicks in `< 250ms`."""
    switch_main_tab(page, "2d")
    wait_raf_frames(page, 2)
    count = page.evaluate(
        """() => {
            const items = Array.from(
                document.querySelectorAll('#pdf2dOutlineList [data-toc2d-target^="pdf2d-step-"]')
            );
            for (const btn of items) {
                btn.click();
            }
            return document.querySelectorAll('article.pdf-sheet[data-step-id] .diagram-2d-box svg').length;
        }"""
    )
    wait_raf_frames(page, 2)
    return int(count)


def inspect_2d_step_blueprint(page: Page, step_id: str, auto_open: bool = True) -> Dict[str, Any]:
    """Open `step_id` in `Sách 2D` and inspect `<g class="bp-callout" data-part-code="...">` & SVG rules."""
    if auto_open:
        get_2d_step_svg(page, step_id)
    info = page.evaluate(
        """(sid) => {
            const svg = document.querySelector(`#pdf2d-step-${sid} .diagram-2d-box svg`);
            if (!svg) return { exists: false };
            const rawXml = svg.outerHTML || '';
            const callouts = Array.from(svg.querySelectorAll('g.bp-callout'));
            const codes = [];
            const missingAttrIndices = [];
            const labelRects = [];
            callouts.forEach((g, idx) => {
                const code = (g.getAttribute('data-part-code') || '').trim();
                if (!code) missingAttrIndices.push(idx);
                codes.push(code);
                const texts = Array.from(g.querySelectorAll('text')).filter(t => (t.textContent || '').trim().length > 0);
                if (texts.length > 0) {
                    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
                    for (const t of texts) {
                        const r = t.getBoundingClientRect();
                        if (r.width > 0.5 && r.height > 0.5) {
                            left = Math.min(left, r.left);
                            top = Math.min(top, r.top);
                            right = Math.max(right, r.right);
                            bottom = Math.max(bottom, r.bottom);
                        }
                    }
                    if (Number.isFinite(left) && right > left && bottom > top) {
                        labelRects.push({ idx, code, left, top, right, bottom, width: right - left, height: bottom - top });
                    }
                }
            });

            const maxRx = Array.from(svg.querySelectorAll('rect')).reduce((acc, el) => {
                const v = parseFloat(el.getAttribute('rx') || '0');
                return Number.isFinite(v) ? Math.max(acc, v) : acc;
            }, 0);

            const chromeRectFills = Array.from(svg.querySelectorAll('rect'))
                .filter(el => !el.closest('defs') && !el.closest('g.bp-callout'))
                .map(el => (el.getAttribute('fill') || '').trim().toLowerCase())
                .filter(Boolean);

            const fullText = (svg.textContent || '').trim();
            return {
                exists: true,
                rawXmlLower: rawXml.toLowerCase(),
                chromeRectFills,
                hasBpVars: rawXml.includes('var(--bp-'),
                calloutCount: callouts.length,
                codes,
                missingAttrIndices,
                labelRects,
                maxRx,
                fullText,
                decalCalloutCount: svg.querySelectorAll('.svg-decal-callout').length,
                hasDockingCue: /[◆①②③④]|COMBINE|GHÉP|KHỚP/i.test(fullText) || svg.querySelectorAll('path[marker-end], line[marker-end]').length > 0,
            };
        }""",
        step_id,
    )
    assert info.get("exists") is True, f"Missing 2D SVG diagram for step {step_id}"
    assert info["missingAttrIndices"] == [], (
        f"[R7-REQ-4] g.bp-callout elements missing data-part-code on step {step_id}: {info['missingAttrIndices']}"
    )

    # Compute pairwise label text bounding-box overlap across distinct g.bp-callout groups
    rects = info["labelRects"]
    overlaps: List[Dict[str, Any]] = []
    for i in range(len(rects)):
        for j in range(i + 1, len(rects)):
            area = compute_rect_overlap_area(rects[i], rects[j])
            if area > 1.5:
                overlaps.append(
                    {
                        "a": rects[i]["code"],
                        "b": rects[j]["code"],
                        "area_px2": round(area, 2),
                    }
                )
    info["labelOverlaps"] = overlaps
    return info


# ===========================================================================
# R7-REQ-1 — 96-Step / 508-Tuple 3D Part Completeness, glTF Binary Contract & Zero Phantom Steps (5 tests)
# ===========================================================================

@pytest.mark.tier1
def test_t1_r7_req01_glb_upgrade_model_info_completeness_and_debug_alias_parity(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    assert len(gt["all_steps"]) == 96
    assert len(gt["physical_steps"]) == 90
    assert len(gt["zero_part_combine_steps"]) == 6
    assert len(gt["kit_508_pairs"]) == 508

    info = wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)
    assert_debug_hook_alias_parity(page)

    alias_r7 = page.evaluate(
        """() => {
            const m = window.__MECHA_STUDIO_DEBUG__;
            const r = window.__RX93_STUDIO_DEBUG__;
            return Boolean(
                m && r && m === r &&
                typeof m.getModelInfo === 'function' &&
                typeof m.getStepAudit === 'function'
            );
        }"""
    )
    assert alias_r7 is True, (
        "[R7-REQ-1] Both window.__MECHA_STUDIO_DEBUG__ and window.__RX93_STUDIO_DEBUG__ must expose "
        "getModelInfo() and getStepAudit(stepId) on the identical object"
    )

    assert info.get("kitId") == DEFAULT_KIT_ID
    assert info.get("upgradedFromGLB") is True
    assert info.get("emptyPartGroups") == 0, f"Expected 0 emptyPartGroups post-GLB, got {info}"
    covered_steps = extract_covered_physical_steps_count(info, expected_set=gt["physical_steps_set"])
    assert covered_steps == 90, f"Expected 90 coveredPhysicalSteps, got {covered_steps} ({info})"

    phantom = info.get("phantomSteps")
    assert isinstance(phantom, list) and len(phantom) == 0, (
        f"Expected phantomSteps == [], got {phantom!r}"
    )
    assert info.get("coveredPartCodesCount") == 508, (
        f"Expected coveredPartCodesCount == 508, got {info.get('coveredPartCodesCount')!r}"
    )
    drift = float(info.get("maxHomeBoxDrift", 999.0))
    assert 0.0 <= drift < 0.15, f"Expected maxHomeBoxDrift in [0, 0.15), got {drift} ({info})"
    assert int(info.get("glbMeshCount", 0)) >= 508, f"Expected glbMeshCount >= 508, got {info}"
    assert int(info.get("glbTriangleCount", 0)) > 10000, f"Expected glbTriangleCount > 10000, got {info}"
    assert int(info.get("totalPartGroups", 0)) >= 329, f"Expected totalPartGroups >= 329, got {info}"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req01_http_model_glb_binary_header_size_budget_and_positive_winding(
    base_url: str,
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    assert "model/gltf-binary" in parsed["contentType"] or "application/octet-stream" in parsed["contentType"], (
        f"Unexpected Content-Type for model.glb: {parsed['contentType']!r}"
    )
    assert 100_000 < parsed["byteLength"] < 2_800_000, (
        f"[R7-REQ-1] model.glb size {parsed['byteLength']} B violates < 2,800,000 B budget"
    )
    assert len(parsed["meshNodes"]) >= 508, (
        f"[R7-REQ-1] Expected >= 508 mesh-bearing glTF nodes for 508 part tuples, got {len(parsed['meshNodes'])}"
    )

    negative_det_nodes: List[str] = []
    for idx, node in enumerate(parsed["nodes"]):
        if "scale" in node:
            sx, sy, sz = (float(node["scale"][0]), float(node["scale"][1]), float(node["scale"][2]))
            if (sx * sy * sz) <= 0.0:
                negative_det_nodes.append(f"node[{idx}]({node.get('name')}) scale={node['scale']}")
        if "matrix" in node:
            det = _mat4_upper3x3_det(node["matrix"])
            if det <= 0.0:
                negative_det_nodes.append(f"node[{idx}]({node.get('name')}) det={det:.5f}")
    assert negative_det_nodes == [], (
        f"[R7-REQ-1] Inside-out negative-determinant mirrored transforms found in model.glb: {negative_det_nodes[:10]}"
    )


@pytest.mark.tier1
def test_t1_r7_req01_gltf_node_extras_508_tuple_90_physical_step_and_zero_phantom_contract(
    base_url: str,
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    parsed = fetch_and_parse_rx93_glb(base_url)

    allowed_runners = gt["plastic_runners_set"] | {"BASE"}
    glb_steps: Set[str] = set()
    glb_pairs: Set[Tuple[str, str]] = set()
    schema_errors: List[str] = []

    for entry in parsed["meshNodes"]:
        ex = entry.get("nodeExtras") if isinstance(entry.get("nodeExtras"), dict) else {}
        nname = entry["name"]
        missing_keys = [k for k in REQUIRED_GLTF_EXTRAS_KEYS if k not in ex]
        if missing_keys:
            schema_errors.append(f"{nname}: missing node.extras keys {missing_keys}")
            continue

        sid = str(ex["rx93_step"])
        glb_steps.add(sid)
        if sid not in gt["physical_steps_set"]:
            schema_errors.append(f"{nname}: illegal/phantom rx93_step={sid!r}")
            continue

        expected_sec = int(sid.split("-")[0])
        if ex["rx93_section"] != expected_sec:
            schema_errors.append(f"{nname}: rx93_section={ex['rx93_section']!r} != {expected_sec}")

        runner = ex["rx93_runner"]
        part_id = ex["rx93_part_id"]
        part_code = ex["rx93_part_code"]
        if not isinstance(runner, str) or runner not in allowed_runners:
            schema_errors.append(f"{nname}: invalid rx93_runner={runner!r}")
        if runner == "BASE" and sid != "12-1":
            schema_errors.append(f"{nname}: BASE runner only permitted on 12-1, got {sid}")
        if not isinstance(part_id, str) or not part_id.strip():
            schema_errors.append(f"{nname}: invalid rx93_part_id={part_id!r}")
        if part_code != f"{runner}({part_id})":
            schema_errors.append(f"{nname}: rx93_part_code={part_code!r} != '{runner}({part_id})'")

        glb_pairs.add((sid, str(part_code)))

        sub = ex["rx93_sub"]
        if not isinstance(sub, int) or isinstance(sub, bool):
            schema_errors.append(f"{nname}: rx93_sub={sub!r} must be int")
        elif (sid, str(part_code)) in gt["step_part_allowed_orders"]:
            allowed_ords = gt["step_part_allowed_orders"][(sid, str(part_code))]
            if sub not in allowed_ords:
                schema_errors.append(
                    f"{nname}: ({sid}, {part_code}) rx93_sub={sub} not in kit.json microSteps orders {sorted(allowed_ords)}"
                )
        elif sid == "12-1" and part_code == "BASE(1)":
            if sub not in gt["step_all_orders"]["12-1"]:
                schema_errors.append(f"{nname}: 12-1 BASE(1) rx93_sub={sub} out of range")

        if ex["rx93_side"] not in (-1, 0, 1):
            schema_errors.append(f"{nname}: invalid rx93_side={ex['rx93_side']!r}")
        if not isinstance(ex["rx93_instance"], int) or isinstance(ex["rx93_instance"], bool) or ex["rx93_instance"] < 0:
            schema_errors.append(f"{nname}: invalid rx93_instance={ex['rx93_instance']!r}")
        if ex["rx93_mat_role"] not in VALID_R7_MAT_ROLES:
            schema_errors.append(f"{nname}: invalid rx93_mat_role={ex['rx93_mat_role']!r}")
        if not isinstance(ex["rx93_is_outer_armor"], bool):
            schema_errors.append(f"{nname}: rx93_is_outer_armor must be bool")
        if not isinstance(ex["rx93_is_curved"], bool):
            schema_errors.append(f"{nname}: rx93_is_curved must be bool")

        piv = ex["rx93_pivot_pos"]
        fdir = ex["rx93_from_dir"]
        if not (isinstance(piv, list) and len(piv) == 3 and all(math.isfinite(float(v)) for v in piv)):
            schema_errors.append(f"{nname}: invalid rx93_pivot_pos={piv!r}")
        if not (isinstance(fdir, list) and len(fdir) == 3 and all(math.isfinite(float(v)) for v in fdir)):
            schema_errors.append(f"{nname}: invalid rx93_from_dir={fdir!r}")
        else:
            norm = math.sqrt(sum(float(v) * float(v) for v in fdir))
            if not (0.35 - 1e-3 <= norm <= 2.40 + 1e-3):
                schema_errors.append(f"{nname}: ||rx93_from_dir||={norm:.4f} outside [0.35, 2.40]")

        fslot = ex["rx93_funnel_slot"]
        fpart = ex["rx93_funnel_part"]
        if sid in ("11-5", "11-6", "11-7"):
            if fslot not in range(12):
                schema_errors.append(f"{nname}: {sid} rx93_funnel_slot={fslot!r} not in 0..11")
            expected_fparts = (
                {"upper", "lower"} if sid == "11-5" else ({"hinge"} if sid == "11-6" else {"endlock", "clip"})
            )
            if fpart not in expected_fparts:
                schema_errors.append(f"{nname}: {sid} rx93_funnel_part={fpart!r} not in {sorted(expected_fparts)}")
        else:
            if fslot is not None or fpart is not None:
                schema_errors.append(f"{nname}: non-funnel step {sid} has funnel tags ({fslot!r}, {fpart!r})")

    assert schema_errors == [], (
        f"[R7-REQ-1] glTF node.extras contract violations ({len(schema_errors)} total): {schema_errors[:12]}"
    )

    missing_steps = sorted(gt["physical_steps_set"] - glb_steps)
    phantom_steps = sorted(glb_steps - gt["physical_steps_set"])
    assert missing_steps == [], f"[R7-REQ-1] Physical steps missing from model.glb: {missing_steps}"
    assert phantom_steps == [], f"[R7-REQ-1] Phantom/0-part steps present in model.glb: {phantom_steps}"

    missing_pairs = sorted(gt["kit_508_pairs"] - glb_pairs)
    extra_pairs = sorted(glb_pairs - gt["kit_508_pairs"])
    assert missing_pairs == [], (
        f"[R7-REQ-1] {len(missing_pairs)} kit.json (step, part_code) tuples missing from model.glb: {missing_pairs[:15]}"
    )
    assert set(extra_pairs).issubset({("12-1", "BASE(1)")}), (
        f"[R7-REQ-1] Unexpected phantom (step, part_code) tuples in model.glb: {extra_pairs}"
    )


@pytest.mark.tier1
def test_t1_r7_req01_restored_upper_and_mid_body_steps_4_5_4_6_6_2_to_6_5_9_1_audit_and_isolated_render(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    restored_steps = ("4-5", "4-6", "6-2", "6-3", "6-4", "6-5", "9-1")
    try:
        for sid in restored_steps:
            jump_to_step_3d(page, sid)
            set_isolate_step_3d(page, True)
            pause_and_scrub_3d(page, 100)

            audit = get_step_audit(page, sid)
            expected_codes = set(gt["step_part_codes"][sid])
            assert audit.get("step") == sid
            assert set(audit.get("expectedPartCodes") or []) == expected_codes
            assert audit.get("missingPartCodes") == [], f"Step {sid} missingPartCodes={audit.get('missingPartCodes')}"
            assert audit.get("emptyGroupCount") == 0, f"Step {sid} emptyGroupCount={audit.get('emptyGroupCount')}"
            assert int(audit.get("meshCount", 0)) >= len(expected_codes), (
                f"Step {sid} meshCount={audit.get('meshCount')} < {len(expected_codes)}"
            )
            st = call_studio_debug(page, "getState")
            assert int(st.get("visiblePartCount", 0)) >= 1, f"Step {sid} isolated visiblePartCount == 0"
            sig = capture_webgl_grid_signature(page, stride=4)
            assert sig["upperHalfNonZeroAlpha"] > 30 and sig["nonZeroAlpha"] > 120, (
                f"Step {sid} rendered blank in isolateStep mode: {sig['nonZeroAlpha']} / upper={sig['upperHalfNonZeroAlpha']}"
            )
    finally:
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req01_restored_section11_charging_dock_steps_11_1_to_11_4_and_11_7_audit_and_webgl_render(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    sec11_steps = ("11-1", "11-2", "11-3", "11-4", "11-7")
    try:
        for sid in sec11_steps:
            jump_to_step_3d(page, sid)
            set_isolate_step_3d(page, True)
            pause_and_scrub_3d(page, 100)

            audit = get_step_audit(page, sid)
            expected_codes = set(gt["step_part_codes"][sid])
            assert set(audit.get("expectedPartCodes") or []) == expected_codes
            assert audit.get("missingPartCodes") == [], f"Step {sid} missingPartCodes={audit.get('missingPartCodes')}"
            assert audit.get("emptyGroupCount") == 0, f"Step {sid} emptyGroupCount={audit.get('emptyGroupCount')}"
            assert int(audit.get("meshCount", 0)) >= len(expected_codes)

            fstats = call_studio_debug(page, "getFunnelStats")
            min_y = pick_first(fstats, "chargingBaseMinY", "baseMinY", "minBaseY")
            assert min_y is not None and float(min_y) >= -0.02, (
                f"Step {sid} chargingBaseMinY={min_y} sunk below floor (< -0.02)"
            )
            px = sample_webgl_canvas(page, patch_size=480)
            assert px["nonZeroAlpha"] > 250, f"Step {sid} isolated render too sparse: {px}"
    finally:
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R7-REQ-2 — Multi-Layer Shoulder (3-12..3-16) & Body Sub-Step (① → ② → ③) Progressive Fly-In (5 tests)
# ===========================================================================

@pytest.mark.tier1
def test_t1_r7_req02_shoulder_3_12_twelve_part_audit_and_progressive_three_substep_fly_in_deltas(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    jump_to_step_3d(page, "3-12")
    try:
        set_isolate_step_3d(page, True)
        audit = get_step_audit(page, "3-12")
        expected_12 = set(gt["step_part_codes"]["3-12"])
        assert len(expected_12) == 12
        assert set(audit.get("expectedPartCodes") or []) == expected_12
        assert expected_12.issubset(set(audit.get("mappedPartCodes") or []))
        assert audit.get("missingPartCodes") == []
        assert audit.get("emptyGroupCount") == 0
        assert sorted(audit.get("subOrdersPresent") or []) == [1, 2, 3], (
            f"Expected 3-12 subOrdersPresent == [1, 2, 3], got {audit.get('subOrdersPresent')}"
        )
        assert int(audit.get("meshCount", 0)) >= 12

        checkpoints = (10, 42, 68, 90, 100)
        sigs: Dict[int, Dict[str, Any]] = {}
        for pct in checkpoints:
            pause_and_scrub_3d(page, pct)
            sigs[pct] = capture_webgl_grid_signature(page, stride=3)
            assert sigs[pct]["nonZeroAlpha"] > 120, f"3-12 blank frame at pct={pct}: {sigs[pct]}"

        for a_pct, b_pct in ((10, 42), (42, 68), (68, 90), (90, 100)):
            delta = compute_webgl_grid_delta(sigs[a_pct], sigs[b_pct])
            assert delta["changedPixels"] >= 12, (
                f"[R7-REQ-2] 3-12 sub-step fly-in lacked progressive WebGL2 pixel change between "
                f"pct={a_pct} and pct={b_pct}: {delta} (all sub-steps snapped together instead of ①→②→③!)"
            )
    finally:
        pause_and_scrub_3d(page, 100)
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req02_shoulder_3_13_and_3_14_substep_orders_and_progressive_fly_in_separation(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    try:
        # 3-13: 5 tuples / 12 pcs across subOrders [1, 2]
        jump_to_step_3d(page, "3-13")
        set_isolate_step_3d(page, True)
        a_313 = get_step_audit(page, "3-13")
        assert set(a_313.get("expectedPartCodes") or []) == set(gt["step_part_codes"]["3-13"])
        assert a_313.get("missingPartCodes") == [] and a_313.get("emptyGroupCount") == 0
        assert sorted(a_313.get("subOrdersPresent") or []) == [1, 2]
        s313 = {}
        for pct in (10, 45, 82, 100):
            pause_and_scrub_3d(page, pct)
            s313[pct] = capture_webgl_grid_signature(page, stride=3)
        for a_pct, b_pct in ((10, 45), (45, 82), (82, 100)):
            d = compute_webgl_grid_delta(s313[a_pct], s313[b_pct])
            assert d["changedPixels"] >= 10, f"3-13 lacked pixel delta {a_pct}->{b_pct}: {d}"

        # 3-14: 9 tuples / 18 pcs across subOrders [1, 2, 3]
        jump_to_step_3d(page, "3-14")
        set_isolate_step_3d(page, True)
        a_314 = get_step_audit(page, "3-14")
        assert set(a_314.get("expectedPartCodes") or []) == set(gt["step_part_codes"]["3-14"])
        assert a_314.get("missingPartCodes") == [] and a_314.get("emptyGroupCount") == 0
        assert sorted(a_314.get("subOrdersPresent") or []) == [1, 2, 3]
        s314 = {}
        for pct in (10, 42, 68, 90, 100):
            pause_and_scrub_3d(page, pct)
            s314[pct] = capture_webgl_grid_signature(page, stride=3)
        for a_pct, b_pct in ((10, 42), (42, 68), (68, 90), (90, 100)):
            d = compute_webgl_grid_delta(s314[a_pct], s314[b_pct])
            assert d["changedPixels"] >= 10, f"3-14 lacked pixel delta {a_pct}->{b_pct}: {d}"
    finally:
        pause_and_scrub_3d(page, 100)
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req02_pauldron_clamp_3_15_combine_motion_and_3_16_collar_shroud_joint_seal(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    try:
        # 3-15: pure 0-part 3-way pauldron clamp combine animation
        jump_to_step_3d(page, "3-15")
        a_315 = get_step_audit(page, "3-15")
        assert a_315.get("expectedPartCodes") == []
        assert a_315.get("missingPartCodes") == []
        assert a_315.get("emptyGroupCount") == 0
        pause_and_scrub_3d(page, 35)
        sig_315_mid = capture_webgl_grid_signature(page, stride=3)
        pause_and_scrub_3d(page, 100)
        sig_315_end = capture_webgl_grid_signature(page, stride=3)
        d_315 = compute_webgl_grid_delta(sig_315_mid, sig_315_end)
        assert d_315["changedPixels"] >= 12, (
            f"[R7-REQ-2] 3-15 3-way pauldron clamp combine step produced static canvas across t=0.35->1.00: {d_315}"
        )

        # 3-16: 4 tuples / 5 spherical collar shroud pieces sealing shoulder-to-chest joint + combine
        jump_to_step_3d(page, "3-16")
        a_316 = get_step_audit(page, "3-16")
        expected_316 = set(gt["step_part_codes"]["3-16"])
        assert expected_316 == {"A6(3)", "A6(2)", "B3(11)", "C6(2)"}
        assert set(a_316.get("expectedPartCodes") or []) == expected_316
        assert a_316.get("missingPartCodes") == [] and a_316.get("emptyGroupCount") == 0
        assert int(a_316.get("meshCount", 0)) >= 4
        sub_316 = set(a_316.get("subOrdersPresent") or [])
        assert {1}.issubset(sub_316) and sub_316.issubset({1, 2, 3})

        pause_and_scrub_3d(page, 40)
        sig_316_fly = capture_webgl_grid_signature(page, stride=3)
        pause_and_scrub_3d(page, 100)
        sig_316_seated = capture_webgl_grid_signature(page, stride=3)
        d_316 = compute_webgl_grid_delta(sig_316_fly, sig_316_seated)
        assert d_316["changedPixels"] >= 12, f"3-16 collar shroud fly-in/combine lacked motion: {d_316}"
    finally:
        pause_and_scrub_3d(page, 100)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req02_head_1_1_to_1_3_and_torso_2_3_2_4_three_substep_progressive_fly_in(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    for sid in ("1-1", "1-3", "2-3", "2-4"):
        a = get_step_audit(page, sid)
        assert set(a.get("expectedPartCodes") or []) == set(gt["step_part_codes"][sid])
        assert a.get("missingPartCodes") == [] and a.get("emptyGroupCount") == 0
        assert sorted(a.get("subOrdersPresent") or []) == [1, 2, 3], (
            f"Step {sid} expected subOrdersPresent == [1, 2, 3], got {a.get('subOrdersPresent')}"
        )

    a_12 = get_step_audit(page, "1-2")
    assert a_12.get("missingPartCodes") == [] and a_12.get("emptyGroupCount") == 0
    assert {1, 3}.issubset(set(a_12.get("subOrdersPresent") or []))

    try:
        for sid in ("1-1", "2-4"):
            jump_to_step_3d(page, sid)
            set_isolate_step_3d(page, True)
            sigs = {}
            for pct in (42, 68, 90, 100):
                pause_and_scrub_3d(page, pct)
                sigs[pct] = capture_webgl_grid_signature(page, stride=3)
            for a_pct, b_pct in ((42, 68), (68, 90), (90, 100)):
                d = compute_webgl_grid_delta(sigs[a_pct], sigs[b_pct])
                assert d["changedPixels"] >= 8, (
                    f"Step {sid} lacked progressive ①→②→③ pixel delta {a_pct}->{b_pct}: {d}"
                )
    finally:
        pause_and_scrub_3d(page, 100)
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req02_asymmetric_front_skirts_4_8_and_bell_bottom_calves_5_7_two_substep_fly_in(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    try:
        for sid in ("4-8", "5-7"):
            jump_to_step_3d(page, sid)
            set_isolate_step_3d(page, True)
            audit = get_step_audit(page, sid)
            assert set(audit.get("expectedPartCodes") or []) == set(gt["step_part_codes"][sid])
            assert audit.get("missingPartCodes") == [] and audit.get("emptyGroupCount") == 0
            assert sorted(audit.get("subOrdersPresent") or []) == [1, 2]

            sigs = {}
            for pct in (45, 82, 100):
                pause_and_scrub_3d(page, pct)
                sigs[pct] = capture_webgl_grid_signature(page, stride=3)
            for a_pct, b_pct in ((45, 82), (82, 100)):
                d = compute_webgl_grid_delta(sigs[a_pct], sigs[b_pct])
                assert d["changedPixels"] >= 10, f"Step {sid} lacked ①→② fly-in delta {a_pct}->{b_pct}: {d}"
    finally:
        pause_and_scrub_3d(page, 100)
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R7-REQ-3 — 3D Callout Arrows, 0.0 px² Safe-Area Badges, 100% Pingable Part Pills & Sprue Parity (5 tests)
# ===========================================================================

@pytest.mark.tier1
def test_t1_r7_req03_callout_badges_map_only_to_valid_step_parts_with_zero_nan_or_homebox_drift(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    info = wait_for_glb_upgrade(page)
    assert info.get("emptyPartGroups") == 0
    assert float(info.get("maxHomeBoxDrift", 999.0)) < 0.15

    set_part_labels_3d(page, True)
    for sid in ("1-1", "2-4", "3-12", "6-7", "10-5"):
        jump_to_step_3d(page, sid)
        pause_and_scrub_3d(page, 100)
        expected_codes = set(gt["step_part_codes"][sid])
        snap = assert_r7_callout_and_hud_integrity(
            page, context_label=f"req03 step {sid}", expected_codes=expected_codes
        )
        assert snap["visibleCount"] >= 1, f"Expected >= 1 visible .part-callout-badge on step {sid}, got 0"
        audit = get_step_audit(page, sid)
        assert audit.get("emptyGroupCount") == 0

    jump_to_step_3d(page, "3-15")
    pause_and_scrub_3d(page, 100)
    snap_combine = assert_r7_callout_and_hud_integrity(
        page, context_label="req03 combine 3-15", expected_codes=set()
    )
    assert snap_combine["visibleCount"] == 0, (
        f"Expected 0 visible .part-callout-badge on 0-part combine step 3-15, got {snap_combine['visibleBadges']}"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req03_right_panel_ping_part_pills_100_percent_mapped_and_interactive_on_dense_steps(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    for sid in ("3-12", "2-4", "5-3", "6-7", "10-5", "11-5", "12-1"):
        jump_to_step_3d(page, sid)
        pause_and_scrub_3d(page, 100)
        expected_colon_keys = {
            f"{r}:{p}" for r, p, _q in (gt["step_map"][sid].get("parts") or [])
        }
        dom_pills = page.evaluate(
            """() => Array.from(
                document.querySelectorAll('#stepRunnersBreakdown button.part-pill[data-ping-part], #stepRunnersBreakdown [data-ping-part]')
            ).map(btn => ({
                key: btn.dataset.pingPart || '',
                disabled: Boolean(btn.disabled),
                visible: btn.offsetWidth > 0 && btn.offsetHeight > 0,
            }))"""
        )
        dom_keys = {p["key"] for p in dom_pills}
        assert expected_colon_keys.issubset(dom_keys), (
            f"Step {sid} missing [data-ping-part] pills: {sorted(expected_colon_keys - dom_keys)}"
        )
        assert all(not p["disabled"] and p["visible"] for p in dom_pills), (
            f"Step {sid} has hidden/disabled [data-ping-part] pills: {dom_pills}"
        )
        audit = get_step_audit(page, sid)
        assert audit.get("missingPartCodes") == [] and audit.get("emptyGroupCount") == 0

    # Click 3 distinct runner pills on 3-12 (including previously unmapped A5:8 and A8:14!) and verify live 3D pulse
    jump_to_step_3d(page, "3-12")
    pause_and_scrub_3d(page, 100)
    for ping_key in ("A5:8", "A8:14", "E5:9"):
        baseline_sig = capture_webgl_grid_signature(page, stride=3)
        pill = page.locator(f'#stepRunnersBreakdown [data-ping-part="{ping_key}"]').first
        pill.scroll_into_view_if_needed()
        pill.click()
        wait_raf_frames(page, 2)
        pulse_sig_1 = capture_webgl_grid_signature(page, stride=3)
        page.wait_for_timeout(65)
        wait_raf_frames(page, 1)
        pulse_sig_2 = capture_webgl_grid_signature(page, stride=3)
        d_pulse = compute_webgl_grid_delta(pulse_sig_1, pulse_sig_2)["changedPixels"]
        d1 = compute_webgl_grid_delta(baseline_sig, pulse_sig_1)["changedPixels"]
        d2 = compute_webgl_grid_delta(baseline_sig, pulse_sig_2)["changedPixels"]
        toast_visible = page.locator("#appToast.is-visible").count() > 0
        assert max(d_pulse, d1, d2) > 0 or toast_visible, (
            f"[R7-REQ-3] Clicking [data-ping-part={ping_key!r}] on 3-12 produced zero 3D pulse or feedback"
        )
        assert d_pulse > 0 or max(d1, d2) > 0, (
            f"[R7-REQ-3] Clicking [data-ping-part={ping_key!r}] on 3-12 produced 0 WebGL2 pixel change "
            "(part group is empty or unmapped in 3D scene!)"
        )

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req03_sprue_runner_codes_100_percent_plastic_runner_parity_on_multi_runner_steps(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    try:
        for sid in ("3-12", "2-4", "5-3", "6-7", "10-5"):
            expected_runners = gt["step_plastic_runners"][sid]
            jump_to_step_3d(page, sid)
            pause_and_scrub_3d(page, 10)
            sprue = call_studio_debug(page, "getSprueStats")
            assert bool(pick_first(sprue, "visible", "sprueVisible")) is True, (
                f"Expected visible sprue rack at pct=10 on {sid}, got {sprue}"
            )
            runner_cnt = int(pick_first(sprue, "runnerCount", "runners", "frameCount", default=0))
            assert runner_cnt == len(expected_runners), (
                f"[R7-REQ-3] Step {sid} sprue runnerCount={runner_cnt} != {len(expected_runners)} "
                f"({sorted(expected_runners)})"
            )
            audit = get_step_audit(page, sid)
            sprue_codes = set(audit.get("sprueRunnerCodes") or [])
            assert sprue_codes == expected_runners, (
                f"[R7-REQ-3] Step {sid} sprueRunnerCodes={sorted(sprue_codes)} != {sorted(expected_runners)}"
            )
    finally:
        pause_and_scrub_3d(page, 100)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req03_dense_steps_callout_and_hud_zero_overlap_at_1440x900_and_1280x720(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)
    set_part_labels_3d(page, True)

    dense_steps = ("3-12", "3-11", "12-1", "10-5")
    try:
        for vp in ({"width": 1440, "height": 900}, {"width": 1280, "height": 720}):
            page.set_viewport_size(vp)
            wait_raf_frames(page, 3)
            for sid in dense_steps:
                jump_to_step_3d(page, sid)
                pause_and_scrub_3d(page, 100)
                allowed_codes = set(gt["step_part_codes"][sid])
                if sid == "12-1":
                    allowed_codes = allowed_codes | {"BASE(1)"}
                snap = assert_r7_callout_and_hud_integrity(
                    page,
                    context_label=f"req03 {vp['width']}x{vp['height']} step {sid}",
                    expected_codes=allowed_codes,
                    max_area_px2=0.5,
                )
                assert snap["visibleCount"] >= 1, (
                    f"Expected >= 1 visible callout badge on {sid} at {vp['width']}x{vp['height']}"
                )
    finally:
        page.set_viewport_size({"width": 1440, "height": 900})
        wait_raf_frames(page, 2)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req03_mobile_390x844_dense_steps_callout_and_hud_zero_overlap(
    mobile_page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(mobile_page)
    set_part_labels_3d(mobile_page, True)

    for sid in ("3-12", "3-11", "10-5", "12-1"):
        jump_to_step_3d(mobile_page, sid)
        pause_and_scrub_3d(mobile_page, 100)
        allowed_codes = set(gt["step_part_codes"][sid]) | ({"BASE(1)"} if sid == "12-1" else set())
        assert_r7_callout_and_hud_integrity(
            mobile_page,
            context_label=f"mobile 390x844 step {sid}",
            expected_codes=allowed_codes,
            max_area_px2=0.5,
        )

    assert get_console_errors(mobile_page) == []
    assert get_page_errors(mobile_page) == []


# ===========================================================================
# R7-REQ-4 — 96-Step Sách 2D ↔ kit.json ↔ Xưởng 3D 100% Part-Code & microSteps Parity (5 tests)
# ===========================================================================

@pytest.mark.tier1
def test_t1_r7_req04_shoulder_and_torso_2d_blueprints_100_percent_bp_callout_and_3d_audit_parity(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    for sid in ("3-12", "3-13", "3-14", "3-16", "2-3", "2-4"):
        bp = inspect_2d_step_blueprint(page, sid)
        expected_codes = set(gt["step_part_codes"][sid])
        rendered_codes = set(bp["codes"])
        assert rendered_codes == expected_codes, (
            f"[R7-REQ-4] Sách 2D step {sid} bp-callout mismatch: "
            f"missing={sorted(expected_codes - rendered_codes)}, "
            f"phantom={sorted(rendered_codes - expected_codes)}"
        )
        audit = get_step_audit(page, sid)
        assert rendered_codes == set(audit.get("expectedPartCodes") or []), (
            f"[R7-REQ-4] Sách 2D vs Xưởng 3D expectedPartCodes mismatch on {sid}"
        )

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req04_weapons_shield_funnels_and_stand_2d_blueprints_exact_part_code_parity(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    sample_steps = (
        "7-1", "7-4", "7-8",
        "8-1", "8-3", "8-5",
        "9-1",
        "10-2", "10-5", "10-7",
        "11-1", "11-4", "11-5", "11-7",
        "12-1", "12-2", "12-3",
    )
    for sid in sample_steps:
        bp = inspect_2d_step_blueprint(page, sid)
        expected_codes = set(gt["step_part_codes"][sid])
        rendered_codes = set(bp["codes"])
        assert rendered_codes == expected_codes, (
            f"[R7-REQ-4] Sách 2D step {sid} bp-callout mismatch: "
            f"missing={sorted(expected_codes - rendered_codes)}, "
            f"phantom={sorted(rendered_codes - expected_codes)}"
        )
        audit = get_step_audit(page, sid)
        audit_expected = set(audit.get("expectedPartCodes") or [])
        if sid == "12-1":
            assert expected_codes.issubset(audit_expected) and (audit_expected - expected_codes).issubset({"BASE(1)"})
        else:
            assert rendered_codes == audit_expected

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req04_all_six_pure_zero_part_combine_steps_have_zero_phantom_bp_callouts_and_docking_vectors(
    page: Page,
) -> None:
    for sid in ZERO_PART_COMBINE_STEPS:
        bp = inspect_2d_step_blueprint(page, sid)
        assert bp["calloutCount"] == 0 and bp["codes"] == [], (
            f"[R7-REQ-4] Pure 0-part combine step {sid} emitted phantom .bp-callout elements: {bp['codes']}"
        )
        assert bp["hasDockingCue"] is True, (
            f"[R7-REQ-4] Pure 0-part combine step {sid} missing combine docking vector/cue in 2D SVG"
        )
        assert bp["hasBpVars"] is True

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req04_multi_microstep_2d_diagrams_grouping_docking_vectors_and_zero_label_overlap(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))

    for sid in ("3-12", "1-1", "2-4", "4-8", "5-2", "3-11"):
        bp = inspect_2d_step_blueprint(page, sid)
        assert set(bp["codes"]) == set(gt["step_part_codes"][sid])
        assert bp["labelOverlaps"] == [], (
            f"[R7-REQ-4] Overlapping .bp-callout labels inside Sách 2D SVG on step {sid}: {bp['labelOverlaps']}"
        )
        assert bp["maxRx"] <= 6.0, f"Step {sid} SVG rect rx={bp['maxRx']} exceeds 6px industrial chamfer cap"
        assert bp["hasBpVars"] is True, f"Step {sid} SVG missing --bp-* CSS variables"
        for bad_hex in FORBIDDEN_2D_HARDCODED_LIGHT_HEXES:
            assert bad_hex not in bp["chromeRectFills"], (
                f"Step {sid} SVG chrome <rect> contains forbidden hardcoded light hex {bad_hex}"
            )
        assert bp["hasDockingCue"] is True, f"Step {sid} SVG missing microSteps/docking markers"

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req04_dual_theme_light_and_graphite_dark_2d_bp_callout_parity_and_no_glare(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    try:
        set_theme(page, "light")
        bp_light = inspect_2d_step_blueprint(page, "3-12")
        assert set(bp_light["codes"]) == set(gt["step_part_codes"]["3-12"])

        set_theme(page, "dark")
        bp_dark = inspect_2d_step_blueprint(page, "3-12")
        assert set(bp_dark["codes"]) == set(gt["step_part_codes"]["3-12"])
        assert_no_glaring_white_in_dark_mode(
            page, selectors=("#tab-2d", "#pdf2d-step-3-12", "#pdf2d-step-3-12 .diagram-2d-box"), max_luminance=0.25
        )
        assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-3-12 .diagram-2d-box svg", max_luminance=0.25)
    finally:
        set_theme(page, "light")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R7-REQ-5 — X-Ray (ghost / frame_only) Inner Skeleton, Asymmetric L/R & 37-Runner Color Modes (5 tests)
# ===========================================================================

@pytest.mark.tier1
def test_t1_r7_req05_head_1_1_optic_core_and_1_2_helmet_xray_ghost_and_frame_only_visibility(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        # Step 1-1 at head elevation Y≈8.32: inner optic/skull core remains solid in frame_only
        jump_to_step_3d(page, "1-1")
        pause_and_scrub_3d(page, 100)
        set_xray_mode_3d(page, "frame_only")
        px_11_frame = sample_webgl_canvas(page, patch_size=440)
        assert px_11_frame["nonZeroAlpha"] > 150, (
            f"[R7-REQ-5] Step 1-1 inner optic/skull core vanished in frame_only X-Ray: {px_11_frame}"
        )

        # Step 1-2 adds outer A1 helmet shells over 1-1 core -> off != ghost != frame_only
        jump_to_step_3d(page, "1-2")
        pause_and_scrub_3d(page, 100)
        set_xray_mode_3d(page, "off")
        sig_off = capture_webgl_grid_signature(page, stride=3)
        set_xray_mode_3d(page, "ghost")
        sig_ghost = capture_webgl_grid_signature(page, stride=3)
        set_xray_mode_3d(page, "frame_only")
        sig_frame = capture_webgl_grid_signature(page, stride=3)

        assert sig_frame["nonZeroAlpha"] > 120, "1-2 inner 1-1 core vanished in frame_only X-Ray"
        assert compute_webgl_grid_delta(sig_off, sig_ghost)["changedPixels"] >= 15, "1-2 off == ghost X-Ray"
        assert compute_webgl_grid_delta(sig_ghost, sig_frame)["changedPixels"] >= 15, "1-2 ghost == frame_only X-Ray"
        assert compute_webgl_grid_delta(sig_off, sig_frame)["changedPixels"] >= 20, "1-2 off == frame_only X-Ray"
    finally:
        set_xray_mode_3d(page, "off")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req05_foot_frame_5_10_shoulder_3_12_and_fullkit_inner_skeleton_frame_only_integrity(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        # 5-10 foot inner frame remains genuinely visible in frame_only
        jump_to_step_3d(page, "5-10")
        pause_and_scrub_3d(page, 100)
        set_xray_mode_3d(page, "frame_only")
        px_510 = sample_webgl_canvas(page, patch_size=440)
        assert px_510["nonZeroAlpha"] > 200, f"5-10 foot frame vanished in frame_only: {px_510}"

        # 3-12 shoulder: outer A5 armor flaps ghost/hide over A8(14) inner frame
        jump_to_step_3d(page, "3-12")
        set_isolate_step_3d(page, True)
        pause_and_scrub_3d(page, 100)
        set_xray_mode_3d(page, "off")
        s_312_off = capture_webgl_grid_signature(page, stride=3)
        set_xray_mode_3d(page, "ghost")
        s_312_ghost = capture_webgl_grid_signature(page, stride=3)
        set_xray_mode_3d(page, "frame_only")
        s_312_frame = capture_webgl_grid_signature(page, stride=3)
        assert s_312_frame["upperHalfNonZeroAlpha"] > 25, "3-12 A8(14) inner shoulder frame missing in frame_only"
        assert compute_webgl_grid_delta(s_312_off, s_312_ghost)["changedPixels"] >= 15
        assert compute_webgl_grid_delta(s_312_ghost, s_312_frame)["changedPixels"] >= 10
        set_isolate_step_3d(page, False)

        # fullkit: unbroken upper-body inner skeleton above horizon (y >= 0.48*h has 0% floor disc!)
        set_stage_mode_3d(page, "fullkit")
        wait_camera_settled(page)
        set_xray_mode_3d(page, "off")
        fk_off = capture_webgl_grid_signature(page, stride=3)
        set_xray_mode_3d(page, "ghost")
        fk_ghost = capture_webgl_grid_signature(page, stride=3)
        set_xray_mode_3d(page, "frame_only")
        fk_frame = capture_webgl_grid_signature(page, stride=3)

        assert fk_frame["upperHalfNonZeroAlpha"] > 600, (
            f"[R7-REQ-5] fullkit frame_only upper-body inner skeleton too sparse/blank: {fk_frame}"
        )
        assert compute_webgl_grid_delta(fk_off, fk_ghost)["changedPixels"] >= 60
        assert compute_webgl_grid_delta(fk_ghost, fk_frame)["changedPixels"] >= 60
    finally:
        set_isolate_step_3d(page, False)
        set_xray_mode_3d(page, "off")
        set_stage_mode_3d(page, "assemble")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req05_verified_37_runner_pbr_colors_vs_neutral_5500k_gray_cad_in_light_and_dark(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        set_stage_mode_3d(page, "fullkit")
        wait_camera_settled(page)
        for theme_name in ("light", "dark"):
            set_theme(page, theme_name)
            set_color_mode_3d(page, "verified")
            sig_ver = capture_webgl_grid_signature(page, stride=3)
            px_ver = sample_webgl_canvas(page, patch_size=480)

            set_color_mode_3d(page, "gray_cad")
            sig_cad = capture_webgl_grid_signature(page, stride=3)
            px_cad = sample_webgl_canvas(page, patch_size=480)

            assert sig_ver["quantizedColors"] >= 6, f"Expected multi-tone GK colors in {theme_name}, got {sig_ver}"
            assert compute_webgl_grid_delta(sig_ver, sig_cad)["changedPixels"] >= 80
            assert px_cad["avgChroma"] < px_ver["avgChroma"], (
                f"Expected gray_cad chroma ({px_cad['avgChroma']:.2f}) < verified ({px_ver['avgChroma']:.2f}) in {theme_name}"
            )
            assert px_cad["avgChroma"] < 24.0, (
                f"Expected neutral 5500K low-chroma gray_cad primer in {theme_name}, got avgChroma={px_cad['avgChroma']:.2f}"
            )
    finally:
        set_color_mode_3d(page, "verified")
        set_theme(page, "light")
        set_stage_mode_3d(page, "assemble")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req05_asymmetric_left_3_7_3_8_saber_rack_vs_right_3_9_forearm_pod_hemisphere_fidelity(
    page: Page, base_url: str
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    by_step: Dict[str, List[Dict[str, Any]]] = {"3-7": [], "3-8": [], "3-9": []}
    for entry in parsed["meshNodes"]:
        sid = str(entry["extras"].get("rx93_step", ""))
        if sid in by_step:
            by_step[sid].append(entry["extras"])

    assert len(by_step["3-7"]) >= 5 and len(by_step["3-8"]) >= 1 and len(by_step["3-9"]) >= 5
    for sid in ("3-7", "3-8"):
        for ex in by_step[sid]:
            assert ex["rx93_side"] == 1 and float(ex["rx93_pivot_pos"][0]) > 0.25, (
                f"[R7-REQ-5] Left forearm step {sid} drifted out of +X hemisphere: {ex}"
            )
    for ex in by_step["3-9"]:
        assert ex["rx93_side"] == -1 and float(ex["rx93_pivot_pos"][0]) < -0.25, (
            f"[R7-REQ-5] Right forearm step 3-9 drifted out of -X hemisphere: {ex}"
        )

    wait_for_glb_upgrade(page)
    jump_to_step_3d(page, "3-7")
    cam_left = wait_camera_settled(page)
    tx_left, _, _ = as_xyz(pick_first(cam_left, "target", "pivot"))

    jump_to_step_3d(page, "3-9")
    cam_right = wait_camera_settled(page)
    tx_right, _, _ = as_xyz(pick_first(cam_right, "target", "pivot"))

    assert tx_left > 0.15 and tx_right < -0.15, (
        f"[R7-REQ-5] Live 3D active-part pivot failed opposite X hemispheres: 3-7 tx={tx_left:.3f}, 3-9 tx={tx_right:.3f}"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req05_asymmetric_rear_skirts_4_5_vs_4_6_and_front_skirts_4_8_hemisphere_fidelity(
    page: Page, base_url: str
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    n45 = [e["extras"] for e in parsed["meshNodes"] if e["extras"].get("rx93_step") == "4-5"]
    n46 = [e["extras"] for e in parsed["meshNodes"] if e["extras"].get("rx93_step") == "4-6"]
    n48 = [e["extras"] for e in parsed["meshNodes"] if e["extras"].get("rx93_step") == "4-8"]

    assert len(n45) >= 7 and len(n46) >= 7 and len(n48) >= 8
    assert all(ex["rx93_side"] == -1 and float(ex["rx93_pivot_pos"][0]) < -0.05 for ex in n45), (
        f"4-5 Right Rear Skirt must occupy -X hemisphere: {n45}"
    )
    assert all(ex["rx93_side"] == 1 and float(ex["rx93_pivot_pos"][0]) > 0.05 for ex in n46), (
        f"4-6 Left Rear Skirt must occupy +X hemisphere: {n46}"
    )

    n48_sub1 = [ex for ex in n48 if ex.get("rx93_sub") == 1]
    n48_sub2 = [ex for ex in n48 if ex.get("rx93_sub") == 2]
    assert {ex["rx93_part_code"] for ex in n48_sub1} == {"G1(6)", "A4(6)", "A1(11)", "A3(20)"}
    assert {ex["rx93_part_code"] for ex in n48_sub2} == {"G1(7)", "A4(5)", "A1(12)", "A3(19)"}
    assert all(ex["rx93_side"] == -1 and float(ex["rx93_pivot_pos"][0]) < -0.05 for ex in n48_sub1)
    assert all(ex["rx93_side"] == 1 and float(ex["rx93_pivot_pos"][0]) > 0.05 for ex in n48_sub2)

    wait_for_glb_upgrade(page)
    jump_to_step_3d(page, "4-5")
    tx_45, _, _ = as_xyz(pick_first(wait_camera_settled(page), "target", "pivot"))
    jump_to_step_3d(page, "4-6")
    tx_46, _, _ = as_xyz(pick_first(wait_camera_settled(page), "target", "pivot"))
    assert tx_45 < -0.05 and tx_46 > 0.05, f"Expected opposite X targets for 4-5 ({tx_45}) vs 4-6 ({tx_46})"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R7-REQ-6 — 12 Fin Funnel C-Fold Attack Alignment, 11-7 Clip Hiding & 44/44 Raycast-Flush Decals (5 tests)
# ===========================================================================

@pytest.mark.tier1
def test_t1_r7_req06_twelve_fin_funnel_attack_deployment_in_fullkit_and_assemble_11_7_with_floor_dock(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        set_stage_mode_3d(page, "fullkit")
        f_stowed = set_funnel_attack_3d(page, False)
        assert extract_funnel_total_count(f_stowed) == 12
        assert extract_funnel_deployed_count(f_stowed) == 0
        min_y = pick_first(f_stowed, "chargingBaseMinY", "baseMinY", "minBaseY")
        assert min_y is not None and float(min_y) >= -0.02, f"chargingBaseMinY={min_y} < -0.02"

        f_attack = set_funnel_attack_3d(page, True)
        assert bool(pick_first(f_attack, "attackActive", "funnelAttack", "deployed")) is True
        assert extract_funnel_deployed_count(f_attack) == 12
        set_funnel_attack_3d(page, False)

        # In assemble mode on step 11-7 (curRank >= readyRank), funnelAttack deploys in-place without leaving assemble!
        set_stage_mode_3d(page, "assemble")
        jump_to_step_3d(page, "11-7")
        f_asm = set_funnel_attack_3d(page, True)
        assert call_studio_debug(page, "getState").get("stageMode") == "assemble"
        assert extract_funnel_deployed_count(f_asm) == 12
    finally:
        set_funnel_attack_3d(page, False)
        set_stage_mode_3d(page, "assemble")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req06_twelve_funnel_c_fold_cohesion_upper_hinge_lower_alignment_and_distinct_attack_spread(
    page: Page, base_url: str
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    slots_parts: Dict[int, Set[str]] = {i: set() for i in range(12)}
    slots_pivots: Dict[int, List[Tuple[float, float, float]]] = {i: [] for i in range(12)}
    for entry in parsed["meshNodes"]:
        ex = entry["extras"]
        if ex.get("rx93_step") in ("11-5", "11-6"):
            slot = ex.get("rx93_funnel_slot")
            fpart = ex.get("rx93_funnel_part")
            assert slot in slots_parts, f"Invalid funnel slot {slot!r} on {entry['name']}"
            slots_parts[int(slot)].add(str(fpart))
            piv = ex["rx93_pivot_pos"]
            slots_pivots[int(slot)].append((float(piv[0]), float(piv[1]), float(piv[2])))
            if int(slot) <= 5:
                assert float(piv[0]) < 0.0, f"Right funnel slot {slot} must be in -X, got {piv}"
            else:
                assert float(piv[0]) > 0.0, f"Left funnel slot {slot} must be in +X, got {piv}"

    for slot in range(12):
        assert slots_parts[slot] == {"upper", "lower", "hinge"}, (
            f"[R7-REQ-6] Funnel slot {slot} missing C-fold components (expected upper+lower+hinge): {slots_parts[slot]}"
        )
        pts = slots_pivots[slot]
        xs, ys, zs = [p[0] for p in pts], [p[1] for p in pts], [p[2] for p in pts]
        span = math.sqrt((max(xs) - min(xs)) ** 2 + (max(ys) - min(ys)) ** 2 + (max(zs) - min(zs)) ** 2)
        assert 0.15 < span < 4.5, f"Funnel slot {slot} stowed C-fold pivot span={span:.3f} implausible"

    wait_for_glb_upgrade(page)
    try:
        set_stage_mode_3d(page, "fullkit")
        f_stowed = set_funnel_attack_3d(page, False)
        wait_camera_settled(page)
        sig_stowed = capture_webgl_grid_signature(page, stride=3)

        f_attack = set_funnel_attack_3d(page, True)
        wait_raf_frames(page, 4)
        sig_attack = capture_webgl_grid_signature(page, stride=3)

        u_stowed = extract_funnel_units(f_stowed)
        u_attack = extract_funnel_units(f_attack)
        assert len(u_stowed) == 12 and len(u_attack) == 12

        attack_positions: List[Tuple[float, float, float]] = []
        for us, ua in zip(u_stowed, u_attack):
            ps = extract_funnel_unit_xyz(us)
            pa = extract_funnel_unit_xyz(ua)
            assert vec_dist(ps, pa) > 0.20, f"Funnel unit failed to deploy from {ps} -> {pa}"
            if isinstance(ua, dict):
                if "cohesive" in ua:
                    assert ua["cohesive"] is True, f"Detached C-fold funnel unit: {ua}"
                if "maxSpan" in ua:
                    assert float(ua["maxSpan"]) < 5.0, f"Exploded/detached C-fold span on unit: {ua}"
            attack_positions.append(pa)

        # All 12 deployed units must occupy distinct aerial coordinates (zero stacked/collapsed blades)
        for i in range(12):
            for j in range(i + 1, 12):
                assert vec_dist(attack_positions[i], attack_positions[j]) > 0.15, (
                    f"Deployed funnel units {i} and {j} collapsed onto same coordinate {attack_positions[i]}"
                )

        assert compute_webgl_grid_delta(sig_stowed, sig_attack)["changedPixels"] >= 40
    finally:
        set_funnel_attack_3d(page, False)
        set_stage_mode_3d(page, "assemble")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req06_step_11_7_storage_h_clips_hide_during_funnel_attack_and_appear_when_stowed(
    page: Page, base_url: str
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    nodes_11_7 = [e["extras"] for e in parsed["meshNodes"] if e["extras"].get("rx93_step") == "11-7"]
    assert len(nodes_11_7) >= 3, f"Expected 11-7 nodes in model.glb, got {len(nodes_11_7)}"
    fparts_11_7 = {ex.get("rx93_funnel_part") for ex in nodes_11_7}
    assert fparts_11_7 == {"endlock", "clip"}, (
        f"[R7-REQ-6] 11-7 nodes must carry exact rx93_funnel_part in {{'endlock', 'clip'}} "
        f"(never mistagged 'hinge'!), got {fparts_11_7}"
    )

    wait_for_glb_upgrade(page)
    try:
        jump_to_step_3d(page, "11-7")
        set_funnel_attack_3d(page, False)
        set_isolate_step_3d(page, True)
        pause_and_scrub_3d(page, 100)

        audit = get_step_audit(page, "11-7")
        assert set(audit.get("expectedPartCodes") or []) == {"E6(1)", "G4(1)", "G4(2)"}
        assert audit.get("missingPartCodes") == [] and audit.get("emptyGroupCount") == 0

        sig_stowed_11_7 = capture_webgl_grid_signature(page, stride=3)
        assert sig_stowed_11_7["upperHalfNonZeroAlpha"] > 25, (
            f"[R7-REQ-6] 11-7 clips/end-locks failed to render when stowed (funnelAttack=False): {sig_stowed_11_7}"
        )

        # Toggle funnelAttack ON while isolated on 11-7: storage H-clips at the stowed rack MUST hide!
        f_on = set_funnel_attack_3d(page, True)
        wait_raf_frames(page, 3)
        if "storageClipsVisible" in f_on:
            assert f_on["storageClipsVisible"] in (False, 0)
        if "clipsHidden" in f_on:
            assert f_on["clipsHidden"] is True
        sig_attack_11_7 = capture_webgl_grid_signature(page, stride=3)
        delta_hide = compute_webgl_grid_delta(sig_stowed_11_7, sig_attack_11_7)
        assert delta_hide["changedPixels"] >= 15, (
            f"[R7-REQ-6] 11-7 storage H-clips remained statically floating in mid-air when funnelAttack=True: {delta_hide}"
        )

        # Toggle funnelAttack OFF: 11-7 clips reappear cleanly
        set_funnel_attack_3d(page, False)
        wait_raf_frames(page, 3)
        sig_restored = capture_webgl_grid_signature(page, stride=3)
        assert sig_restored["upperHalfNonZeroAlpha"] > 25
    finally:
        set_funnel_attack_3d(page, False)
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req06_forty_four_3d_decals_three_mode_visibility_counts_on_upgraded_glb(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        set_decal_mode_3d(page, "step")
        d_step = call_studio_debug(page, "getDecalStats")
        assert decal_total_count(d_step) == 44
        assert decal_visible_count(d_step) == 44
        assert decal_zone_totals(d_step) == EXPECTED_3D_DECAL_ZONE_COUNTS

        set_decal_mode_3d(page, "none")
        d_none = call_studio_debug(page, "getDecalStats")
        assert decal_total_count(d_none) == 44
        assert decal_visible_count(d_none) == 0

        set_decal_mode_3d(page, "batch_end")
        d_batch_asm = call_studio_debug(page, "getDecalStats")
        iv, ov = decal_internal_outer_visible(d_batch_asm)
        assert iv == 2 and ov == 0, f"Expected batch_end assemble (2 internal #181, 0 outer), got {(iv, ov)}"

        set_stage_mode_3d(page, "decal_pass")
        d_pass = call_studio_debug(page, "getDecalStats")
        assert decal_visible_count(d_pass) == 44
    finally:
        set_stage_mode_3d(page, "assemble")
        set_decal_mode_3d(page, "step")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r7_req06_decal_pass_camera_framing_and_flush_glb_render_on_dz01_dz03_dz04_dz10(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        set_decal_mode_3d(page, "batch_end")
        set_stage_mode_3d(page, "decal_pass")

        zone_targets: Dict[str, Tuple[float, float, float]] = {}
        for zid in ("DZ-01", "DZ-03", "DZ-04", "DZ-10"):
            select_3d_decal_zone(page, zid)
            cam = wait_camera_settled(page)
            tgt = as_xyz(pick_first(cam, "target", "pivot"))
            zone_targets[zid] = tgt

            dstats = call_studio_debug(page, "getDecalStats")
            assert decal_visible_count(dstats) == 44
            active_z = pick_first(dstats, "activeZoneId", "activeZone") or call_studio_debug(page, "getState").get(
                "activeDecalZone"
            )
            assert active_z == zid, f"Expected active decal zone {zid}, got {active_z!r}"

            px = sample_webgl_canvas(page, patch_size=440)
            assert px["nonZeroAlpha"] > 400 and px["quantizedColors"] >= 4, (
                f"Blank/broken decal_pass render on upgraded GLB zone {zid}: {px}"
            )
            assert_zero_hud_overlaps(page, context_label=f"decal_pass {zid}")

        # Verify camera physically retargeted to distinct anatomical elevations (head > shoulder > waist)
        assert zone_targets["DZ-01"][1] > zone_targets["DZ-03"][1] > zone_targets["DZ-04"][1], (
            f"Expected anatomical Y target hierarchy DZ-01 (head) > DZ-03 (3-12 shoulder) > DZ-04 (4-8 waist), "
            f"got {zone_targets}"
        )
        assert vec_dist(zone_targets["DZ-03"], zone_targets["DZ-10"]) > 0.35
    finally:
        set_stage_mode_3d(page, "assemble")
        set_decal_mode_3d(page, "step")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []
