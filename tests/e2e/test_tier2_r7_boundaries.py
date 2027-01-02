"""
Tier 2 — Round 7 Part-Accurate 96-Step / 508-Tuple 3D & 2D Boundary, Negative & Corner Cases
(R7-REQ-1..R7-REQ-6, 30 explicit tests: 5 per requirement area, zero @pytest.mark.parametrize inflation).

Every test executes genuine opaque-box boundary, stress, isolation, and negative assertions over
live HTTP (`/kits/rx93-nu-verka/kit.json`, `/kits/rx93-nu-verka/model.glb`, `/bundle.js`), real
Chromium DOM/CSS/SVG, live SwiftShader WebGL 2.0 `gl.readPixels` framebuffers, and
`window.__MECHA_STUDIO_DEBUG__` (`getModelInfo()`, `getStepAudit(stepId)`).
"""

from __future__ import annotations

import json
import math
import re
from typing import Any, Dict, List, Set, Tuple

import pytest
from playwright.sync_api import Page, expect

from helpers import (
    DEFAULT_KIT_ID,
    KIT2_ID,
    MASTER_DECAL_ZONE_IDS,
    ZERO_PART_COMBINE_STEPS,
    as_xyz,
    assert_zero_hud_overlaps,
    call_studio_debug,
    close_studio_options_if_open,
    close_zoom_modal,
    decal_visible_count,
    decompress_body,
    ensure_steps_drawer_closed,
    ensure_steps_drawer_open,
    extract_funnel_deployed_count,
    extract_funnel_total_count,
    get_2d_step_svg,
    get_console_errors,
    get_page_errors,
    http_fetch,
    jump_to_step_3d,
    open_decal_master_panel_2d,
    open_step_in_2d_manual,
    pick_first,
    require_contract_selector,
    sample_webgl_canvas,
    select_3d_decal_zone,
    set_color_mode_3d,
    set_decal_mode_2d,
    set_decal_mode_3d,
    set_funnel_attack_3d,
    set_isolate_step_3d,
    set_stage_mode_3d,
    set_theme,
    set_xray_mode_3d,
    switch_kit_via_switcher,
    switch_main_tab,
    wait_raf_frames,
    wait_workshop_ready,
)
from test_tier1_r7_fidelity import (
    assert_r7_callout_and_hud_integrity,
    capture_webgl_grid_signature,
    compute_webgl_grid_delta,
    derive_rx93_kit_ground_truth,
    extract_covered_physical_steps_count,
    fetch_and_parse_rx93_glb,
    fetch_rx93_kit_json,
    get_r7_model_info,
    get_step_audit,
    get_visible_callout_badges,
    hydrate_all_2d_sheets_fast,
    inspect_2d_step_blueprint,
    pause_and_scrub_3d,
    set_part_labels_3d,
    wait_camera_settled,
    wait_for_glb_upgrade,
)

pytestmark = pytest.mark.tier2


# ===========================================================================
# R7-REQ-1 Boundaries — Combine Steps Isolate Guard, Non-GLB Multi-Kit Isolation, Seated Floor & Bundle Budget (5 tests)
# ===========================================================================

@pytest.mark.tier2
def test_t2_r7_req01_all_six_pure_combine_steps_audit_empty_parts_and_non_blank_isolate_step_guard(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        for sid in ZERO_PART_COMBINE_STEPS:
            jump_to_step_3d(page, sid)
            audit = get_step_audit(page, sid)
            assert audit.get("step") == sid
            assert audit.get("expectedPartCodes") == [], f"Combine step {sid} expectedPartCodes != []: {audit}"
            assert audit.get("missingPartCodes") == [], f"Combine step {sid} missingPartCodes != []: {audit}"
            assert audit.get("emptyGroupCount") == 0, f"Combine step {sid} emptyGroupCount != 0: {audit}"
            assert audit.get("sprueRunnerCodes") == [], f"Combine step {sid} sprueRunnerCodes != []: {audit}"

            set_isolate_step_3d(page, True)
            pause_and_scrub_3d(page, 100)
            st = call_studio_debug(page, "getState")
            assert int(st.get("visiblePartCount", 0)) >= 1, (
                f"Pure combine step {sid} produced 0 visible parts in isolateStep mode"
            )
            px = sample_webgl_canvas(page, patch_size=460)
            assert px["nonZeroAlpha"] > 300, (
                f"Pure combine step {sid} rendered blank black screen in isolateStep mode: {px}"
            )
            set_isolate_step_3d(page, False)
    finally:
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req01_non_glb_procedural_kits_report_upgraded_false_and_kit_switch_roundtrip_reupgrades_without_leak(
    page: Page,
) -> None:
    info_initial = wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)
    assert info_initial.get("coveredPartCodesCount") == 508
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert g0 > 0

    try:
        non_glb_specs = (
            (KIT2_ID, ("BANDAI 2D BLUEPRINT", "RX-78-2", "A1①", "A2①")),
            ("mnq-xh05-aobing", ("MOTOR NUCLEAR 2D BLUEPRINT", "LONG TƯỚNG", "C1①", "H2①")),
        )
        for non_glb_kit, expected_tokens in non_glb_specs:
            switch_kit_via_switcher(page, non_glb_kit)
            info_other = get_r7_model_info(page)
            assert info_other.get("kitId") == non_glb_kit, info_other
            assert info_other.get("source") == "2d-only", (
                f"[Contract §3 — R7-REQ-1] Non-GLB kit {non_glb_kit} must report source='2d-only', got {info_other}"
            )
            assert info_other.get("modelUrl") in (None, "") and info_other.get("glbUrl") in (None, ""), info_other
            assert info_other.get("upgradedFromGLB") is False and info_other.get("glbLoaded") is False, (
                f"[Contract §3 — R7-REQ-1] Non-GLB kit {non_glb_kit} must report upgradedFromGLB === false, got {info_other}"
            )
            assert int(info_other.get("totalPartGroups", -1)) == 0 and int(info_other.get("glbMeshCount", -1)) == 0, (
                f"[Contract §3 — R7-REQ-1] Non-GLB kit {non_glb_kit} must have 0 3D groups/meshes, got {info_other}"
            )
            st_other = call_studio_debug(page, "getState")
            assert int(pick_first(st_other, "visiblePartCount", "visibleParts", default=-1)) == 0, st_other
            sprue_other = call_studio_debug(page, "getSprueStats")
            assert bool(pick_first(sprue_other, "visible", "sprueVisible")) is False, sprue_other
            assert int(pick_first(sprue_other, "runnerCount", default=0)) == 0, sprue_other

            # Immediate stale-framebuffer purge proof (zero stale RX-93 pixels even before clicking 3D tab!)
            px_immediate = sample_webgl_canvas(page, patch_size=400)
            assert px_immediate["hasWebGL2"] is True and px_immediate["nonZeroAlpha"] == 0, (
                f"[Contract §3 STALE BUFFER] Non-GLB kit {non_glb_kit} retained stale RX-93 pixels: {px_immediate}"
            )

            # Default landing on Sách 2D (#tab-2d) with theme-synced SVG and zero RX-93 bleed
            expect(page.locator("#tab-2d")).to_be_visible()
            svg_other = get_2d_step_svg(page, "1-1")
            svg_html = svg_other.evaluate("s => s.outerHTML || ''")
            assert "var(--bp-" in svg_html, f"[Contract §3] Missing --bp-* tokens on {non_glb_kit} 1-1 SVG"
            assert "#F8F7F4" not in svg_html.upper() and "#F8FAFC" not in svg_html.upper(), (
                f"[Contract §3] Hardcoded light paper slab hex found on {non_glb_kit} 1-1 SVG"
            )
            sheet_txt = (page.locator('article.pdf-sheet[data-step-id="1-1"]').first.text_content() or "").upper()
            assert "RX-93" not in sheet_txt and "FIN FUNNEL" not in sheet_txt, (
                f"[Contract §3 BLEED] RX-93 leaked into {non_glb_kit} 1-1 sheet: {sheet_txt[:220]!r}"
            )
            for tok in expected_tokens:
                assert tok.upper() in sheet_txt, (
                    f"[Contract §3] Expected {tok!r} in {non_glb_kit} 1-1 sheet, got {sheet_txt[:240]!r}"
                )

            # Switching to 3D tab shows honest 2D-Only banner with #btnRetryWebGL hidden & 0 procedural pixels
            switch_main_tab(page, "3d")
            wait_raf_frames(page, 2)
            expect(page.locator("#webglStatusOverlay")).to_be_visible()
            card = page.locator("#webglStatusCard")
            expect(card).to_be_visible()
            assert bool(card.evaluate("el => el.classList.contains('is-2d-only')")), (
                f"[Contract §3] #webglStatusCard missing .is-2d-only on {non_glb_kit}"
            )
            expect(page.locator("#webglStatusTitle")).to_contain_text(re.compile(r"2D\s*Only", re.I))
            expect(page.locator("#btnRetryWebGL")).to_be_hidden()
            expect(page.locator('[data-2d-only-actions] [data-action="open-2d-manual"]')).to_be_visible()
            expect(page.locator('[data-2d-only-actions] [data-action="open-rx93-3d"]')).to_be_visible()
            px_other = sample_webgl_canvas(page, patch_size=400)
            assert px_other["hasWebGL2"] is True and px_other["nonZeroAlpha"] == 0, (
                f"[Contract §3 VIOLATION] Non-GLB kit {non_glb_kit} rendered procedural 3D pixels: {px_other}"
            )
    finally:
        switch_kit_via_switcher(page, DEFAULT_KIT_ID)

    info_back = wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)
    assert info_back.get("upgradedFromGLB") is True
    assert info_back.get("emptyPartGroups") == 0
    assert info_back.get("coveredPartCodesCount") == 508
    assert extract_covered_physical_steps_count(info_back) == 90
    assert info_back.get("phantomSteps") == []

    switch_main_tab(page, "3d")
    wait_raf_frames(page, 2)
    expect(page.locator("#webglStatusOverlay")).to_be_hidden()
    px_back = sample_webgl_canvas(page, patch_size=400)
    assert px_back["hasWebGL2"] is True and px_back["nonZeroAlpha"] > 250, (
        f"[R7-REQ-1] RX-93 failed live WebGL2 render after round-trip: {px_back}"
    )

    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 40, (
        f"[GPU LEAK — R7-REQ-1] Geometry count leaked +{g1 - g0} ({g0} -> {g1}) across rx93->rx78->mnq->rx93 GLB round-trip"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req01_seated_y_up_floor_bounds_across_boots_5_12_dock_11_1_11_4_and_action_base_12_1(
    page: Page, base_url: str
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    floor_steps = {"5-10", "5-11", "5-12", "11-1", "11-2", "11-3", "11-4", "12-1"}
    by_step_y: Dict[str, List[float]] = {s: [] for s in floor_steps}
    for entry in parsed["meshNodes"]:
        ex = entry["extras"]
        sid = str(ex.get("rx93_step", ""))
        if sid in by_step_y and isinstance(ex.get("rx93_pivot_pos"), list) and len(ex["rx93_pivot_pos"]) == 3:
            by_step_y[sid].append(float(ex["rx93_pivot_pos"][1]))

    for sid in floor_steps:
        assert len(by_step_y[sid]) >= 1, f"Missing model.glb pivot positions for floor-seated step {sid}"
        min_piv_y = min(by_step_y[sid])
        assert min_piv_y >= -0.02, (
            f"[R7-REQ-1] Step {sid} rx93_pivot_pos Y={min_piv_y:.4f} sunk below Y=0.000 floor (WAIST_SEAT_DY defect)"
        )

    wait_for_glb_upgrade(page)
    for sid in ("5-12", "11-1", "11-4", "12-1"):
        jump_to_step_3d(page, sid)
        cam = wait_camera_settled(page)
        _, ty, _ = as_xyz(pick_first(cam, "target", "pivot"))
        assert ty >= -0.02, f"Live camera pivot Y={ty:.4f} sunk below floor on {sid}"

    fstats = call_studio_debug(page, "getFunnelStats")
    c_min_y = pick_first(fstats, "chargingBaseMinY", "baseMinY", "minBaseY")
    assert c_min_y is not None and float(c_min_y) >= -0.02, f"chargingBaseMinY={c_min_y} < -0.02"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req01_bundle_js_size_budget_under_1_8mb_and_zero_embedded_base64_data_images(
    base_url: str,
) -> None:
    st, hdrs, raw = http_fetch(base_url, "/bundle.js", timeout=15.0)
    assert st == 200, f"Expected HTTP 200 for /bundle.js, got {st}"
    body = decompress_body(hdrs, raw)
    assert 50_000 < len(body) < 1_800_000, (
        f"[R7-REQ-1] /bundle.js uncompressed size {len(body)} B exceeds 1,800,000 B budget"
    )
    text = body.decode("utf-8", errors="replace")
    assert "data:image/" not in text, (
        "[R7-REQ-1] /bundle.js contains forbidden embedded base64 data:image/ payload"
    )


@pytest.mark.tier2
def test_t2_r7_req01_get_step_audit_default_current_step_and_unknown_step_id_graceful_handling(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    jump_to_step_3d(page, "3-12")
    pause_and_scrub_3d(page, 100)

    audit_explicit = get_step_audit(page, "3-12")
    audit_default = get_step_audit(page, None)
    assert audit_default.get("step") == "3-12"
    assert audit_default.get("expectedPartCodes") == audit_explicit.get("expectedPartCodes")
    assert audit_default.get("missingPartCodes") == []

    # Probe nonexistent step ID ("99-99") — must never crash the page or poison subsequent valid audits
    probe = page.evaluate(
        """() => {
            const dbg = window.__MECHA_STUDIO_DEBUG__;
            if (!dbg || typeof dbg.getStepAudit !== 'function') return { missing: true };
            try {
                const out = dbg.getStepAudit('99-99');
                return { ok: true, out };
            } catch (err) {
                return { handledError: String(err) };
            }
        }"""
    )
    assert not probe.get("missing"), "[R7-M4 CONTRACT MISSING] getStepAudit is undefined"
    if probe.get("ok"):
        out = probe["out"]
        assert isinstance(out, dict)
        assert (out.get("expectedPartCodes") or []) == []

    audit_after = get_step_audit(page, "1-1")
    assert audit_after.get("step") == "1-1" and audit_after.get("missingPartCodes") == []
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R7-REQ-2 Boundaries — Reverse Scrubbing, 90-Step Audit Sweep, Sub-Order Edge Cases & Mid-Scrub Jumps (5 tests)
# ===========================================================================

@pytest.mark.tier2
def test_t2_r7_req02_reverse_scrubbing_3_12_from_100_down_to_0_and_back_to_100_restores_exact_seated_frame(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    jump_to_step_3d(page, "3-12")
    try:
        set_isolate_step_3d(page, True)
        pause_and_scrub_3d(page, 100)
        sig_initial_100 = capture_webgl_grid_signature(page, stride=3)

        rev_sigs: Dict[int, Dict[str, Any]] = {}
        for pct in (90, 68, 42, 10, 0):
            pause_and_scrub_3d(page, pct)
            rev_sigs[pct] = capture_webgl_grid_signature(page, stride=3)

        assert compute_webgl_grid_delta(sig_initial_100, rev_sigs[42])["changedPixels"] >= 15
        assert compute_webgl_grid_delta(rev_sigs[90], rev_sigs[42])["changedPixels"] >= 12
        assert compute_webgl_grid_delta(rev_sigs[42], rev_sigs[0])["changedPixels"] >= 10

        pause_and_scrub_3d(page, 100)
        sig_restored_100 = capture_webgl_grid_signature(page, stride=3)
        restore_delta = compute_webgl_grid_delta(sig_initial_100, sig_restored_100)
        assert restore_delta["changedRatio"] < 0.005, (
            f"[R7-REQ-2] Reverse scrubbing 3-12 failed to restore exact seated t=1.00 geometry: {restore_delta}"
        )
    finally:
        pause_and_scrub_3d(page, 100)
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req02_exhaustive_90_physical_step_audit_zero_missing_parts_and_sub_orders_match_kit_json(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    batch = page.evaluate(
        """(steps) => {
            const dbg = window.__MECHA_STUDIO_DEBUG__;
            if (!dbg || typeof dbg.getStepAudit !== 'function') {
                return { __err__: 'missing_getStepAudit' };
            }
            const out = {};
            for (const sid of steps) {
                out[sid] = dbg.getStepAudit(sid);
            }
            return { ok: true, audits: out };
        }""",
        gt["physical_steps"],
    )
    assert batch.get("__err__") is None, "[R7-M4 CONTRACT MISSING] getStepAudit(stepId) is undefined"
    audits: Dict[str, Dict[str, Any]] = batch["audits"]
    assert len(audits) == 90

    failures: List[str] = []
    for sid in gt["physical_steps"]:
        a = audits.get(sid) or {}
        exp_codes = set(gt["step_part_codes"][sid])
        got_exp = set(a.get("expectedPartCodes") or [])
        got_mapped = set(a.get("mappedPartCodes") or [])
        missing = a.get("missingPartCodes") or []
        empty_cnt = a.get("emptyGroupCount")
        mesh_cnt = int(a.get("meshCount", 0))
        sub_ords = set(int(x) for x in (a.get("subOrdersPresent") or []))
        part_ords = set(gt["step_part_orders"][sid])
        all_ords = set(gt["step_all_orders"][sid])

        if sid == "12-1":
            if not (exp_codes.issubset(got_exp) and (got_exp - exp_codes).issubset({"BASE(1)"})):
                failures.append(f"12-1 expectedPartCodes={sorted(got_exp)} vs {sorted(exp_codes)}")
        elif got_exp != exp_codes:
            failures.append(f"{sid} expectedPartCodes={sorted(got_exp)} != {sorted(exp_codes)}")

        if not exp_codes.issubset(got_mapped) or len(missing) > 0:
            failures.append(f"{sid} missing={missing} unmapped={sorted(exp_codes - got_mapped)}")
        if empty_cnt != 0:
            failures.append(f"{sid} emptyGroupCount={empty_cnt}")
        if mesh_cnt < len(exp_codes):
            failures.append(f"{sid} meshCount={mesh_cnt} < {len(exp_codes)}")
        if not (part_ords.issubset(sub_ords) and sub_ords.issubset(all_ords)):
            failures.append(
                f"{sid} subOrdersPresent={sorted(sub_ords)} outside [part={sorted(part_ords)}, all={sorted(all_ords)}]"
            )

    assert failures == [], (
        f"[R7-REQ-2] Exhaustive 90-physical-step audit found {len(failures)} violations: {failures[:15]}"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req02_single_part_microstep_2_9_vs_two_microstep_9_1_vs_three_microstep_5_2_scrub_boundaries(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        # 2-9: part_orders == [1] (all=[1, 2])
        jump_to_step_3d(page, "2-9")
        set_isolate_step_3d(page, True)
        a_29 = get_step_audit(page, "2-9")
        assert a_29.get("missingPartCodes") == [] and {1}.issubset(set(a_29.get("subOrdersPresent") or []))
        pause_and_scrub_3d(page, 0)
        s29_0 = capture_webgl_grid_signature(page, stride=4)
        pause_and_scrub_3d(page, 50)
        s29_50 = capture_webgl_grid_signature(page, stride=4)
        pause_and_scrub_3d(page, 100)
        s29_100 = capture_webgl_grid_signature(page, stride=4)
        assert compute_webgl_grid_delta(s29_0, s29_100)["changedPixels"] >= 8
        assert compute_webgl_grid_delta(s29_50, s29_100)["changedPixels"] >= 6

        # 9-1: part_orders == [1, 2] (hilt C5(20) + clear pink beam blade G6(1))
        jump_to_step_3d(page, "9-1")
        set_isolate_step_3d(page, True)
        a_91 = get_step_audit(page, "9-1")
        assert sorted(a_91.get("subOrdersPresent") or []) == [1, 2]
        pause_and_scrub_3d(page, 45)
        s91_45 = capture_webgl_grid_signature(page, stride=4)
        pause_and_scrub_3d(page, 85)
        s91_85 = capture_webgl_grid_signature(page, stride=4)
        pause_and_scrub_3d(page, 100)
        s91_100 = capture_webgl_grid_signature(page, stride=4)
        assert compute_webgl_grid_delta(s91_45, s91_85)["changedPixels"] >= 5
        assert compute_webgl_grid_delta(s91_85, s91_100)["changedPixels"] >= 5

        # 5-2: part_orders == [1, 2, 3] (9 tuples / 20 pcs thigh & psycho-frame)
        jump_to_step_3d(page, "5-2")
        set_isolate_step_3d(page, True)
        a_52 = get_step_audit(page, "5-2")
        assert sorted(a_52.get("subOrdersPresent") or []) == [1, 2, 3]
        pause_and_scrub_3d(page, 42)
        s52_42 = capture_webgl_grid_signature(page, stride=4)
        pause_and_scrub_3d(page, 68)
        s52_68 = capture_webgl_grid_signature(page, stride=4)
        pause_and_scrub_3d(page, 90)
        s52_90 = capture_webgl_grid_signature(page, stride=4)
        assert compute_webgl_grid_delta(s52_42, s52_68)["changedPixels"] >= 8
        assert compute_webgl_grid_delta(s52_68, s52_90)["changedPixels"] >= 8
    finally:
        pause_and_scrub_3d(page, 100)
        set_isolate_step_3d(page, False)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req02_rapid_mid_scrub_step_switching_3_12_at_42_to_3_15_to_3_16_to_3_12_leaves_zero_floating_parts(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    jump_to_step_3d(page, "3-12")
    pause_and_scrub_3d(page, 100)
    baseline_seated = capture_webgl_grid_signature(page, stride=3)

    # Leave 3-12 mid-flight at t=0.42 and rapidly switch steps
    pause_and_scrub_3d(page, 42)
    jump_to_step_3d(page, "3-15")
    pause_and_scrub_3d(page, 55)
    jump_to_step_3d(page, "3-16")
    pause_and_scrub_3d(page, 38)
    jump_to_step_3d(page, "3-12")
    wait_camera_settled(page)

    scrubber_val = int(page.locator("#animScrubber").input_value())
    assert scrubber_val == 100, f"Expected jumping back to 3-12 to reset #animScrubber=100, got {scrubber_val}"
    audit = get_step_audit(page, "3-12")
    assert audit.get("emptyGroupCount") == 0 and audit.get("missingPartCodes") == []

    after_seated = capture_webgl_grid_signature(page, stride=3)
    delta = compute_webgl_grid_delta(baseline_seated, after_seated)
    assert delta["changedRatio"] < 0.008, (
        f"[R7-REQ-2] Rapid mid-scrub step switching left unseated/floating shoulder parts on 3-12: {delta}"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req02_five_same_step_split_microstep_part_codes_cover_both_sub_orders(
    page: Page, base_url: str
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    split_specs: Tuple[Tuple[str, str], ...] = (
        ("3-11", "G4(13)"),
        ("3-11", "B2(5)"),
        ("3-12", "G2(7)"),
        ("4-1", "G4(12)"),
        ("4-2", "G4(11)"),
    )
    found_orders: Dict[Tuple[str, str], Set[int]] = {pair: set() for pair in split_specs}
    for entry in parsed["meshNodes"]:
        ex = entry["extras"]
        key = (str(ex.get("rx93_step", "")), str(ex.get("rx93_part_code", "")))
        if key in found_orders and isinstance(ex.get("rx93_sub"), int):
            found_orders[key].add(int(ex["rx93_sub"]))

    missing_sub_splits = {k: sorted(v) for k, v in found_orders.items() if v != {1, 2}}
    assert missing_sub_splits == {}, (
        f"[R7-REQ-2] Split microStep part codes must populate both rx93_sub=1 and rx93_sub=2 in model.glb, "
        f"got mismatches: {missing_sub_splits}"
    )

    wait_for_glb_upgrade(page)
    for sid in ("3-11", "3-12", "4-1", "4-2"):
        a = get_step_audit(page, sid)
        assert a.get("missingPartCodes") == [] and a.get("emptyGroupCount") == 0
        assert {1, 2}.issubset(set(a.get("subOrdersPresent") or []))

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R7-REQ-3 Boundaries — 12-1 BASE + F1/F2, 0-Part Combine Sprue/Badges, Camera Angles, Drawer+Explain & Label Toggle (5 tests)
# ===========================================================================

@pytest.mark.tier2
def test_t2_r7_req03_step_12_1_action_base_accessory_plus_f1_f2_runners_sprue_and_ping_without_crash(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    try:
        jump_to_step_3d(page, "12-1")
        pause_and_scrub_3d(page, 10)
        audit = get_step_audit(page, "12-1")
        sprue_runners = set(audit.get("sprueRunnerCodes") or [])
        assert {"F1", "F2"}.issubset(sprue_runners), (
            f"12-1 sprueRunnerCodes must cover F1 and F2, got {sorted(sprue_runners)}"
        )
        assert (sprue_runners - {"F1", "F2"}).issubset({"BASE"}), (
            f"Unexpected runner codes on 12-1 sprue: {sorted(sprue_runners)}"
        )

        pause_and_scrub_3d(page, 100)
        allowed_codes = set(gt["step_part_codes"]["12-1"]) | {"BASE(1)"}
        assert_r7_callout_and_hud_integrity(
            page, context_label="12-1 seated", expected_codes=allowed_codes, max_area_px2=0.5
        )
        for ping_key in ("F1:1", "F2:4"):
            pill = page.locator(f'#stepRunnersBreakdown [data-ping-part="{ping_key}"]').first
            assert pill.count() > 0, f"Missing [data-ping-part={ping_key!r}] on 12-1"
            pill.scroll_into_view_if_needed()
            pill.click()
            wait_raf_frames(page, 2)
    finally:
        pause_and_scrub_3d(page, 100)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req03_all_six_zero_part_combine_steps_have_empty_sprue_runners_zero_badges_and_zero_ping_pills(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    set_part_labels_3d(page, True)

    for sid in ZERO_PART_COMBINE_STEPS:
        jump_to_step_3d(page, sid)
        pause_and_scrub_3d(page, 100)
        audit = get_step_audit(page, sid)
        assert audit.get("sprueRunnerCodes") == [], f"Combine step {sid} has non-empty sprueRunnerCodes: {audit}"
        assert audit.get("calloutBadgeCount", 0) == 0, f"Combine step {sid} calloutBadgeCount != 0: {audit}"

        snap = assert_r7_callout_and_hud_integrity(
            page, context_label=f"combine {sid}", expected_codes=set(), max_area_px2=0.5
        )
        assert snap["visibleCount"] == 0, f"Combine step {sid} showed phantom callout badges: {snap['visibleBadges']}"
        assert page.locator("#stepRunnersBreakdown [data-ping-part]").count() == 0, (
            f"Combine step {sid} rendered unexpected [data-ping-part] pills"
        )

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req03_camera_preset_angles_front_hero_back_reset_reproject_badges_with_zero_overlap_on_3_12(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)
    set_part_labels_3d(page, True)
    jump_to_step_3d(page, "3-12")
    pause_and_scrub_3d(page, 100)

    expected_312 = set(gt["step_part_codes"]["3-12"])
    angle_centers: Dict[str, Tuple[float, float]] = {}
    try:
        for angle in ("front", "hero", "back", "reset"):
            btn = page.locator(f'#camPresetsDock [data-cam-angle="{angle}"]').first
            expect(btn).to_be_visible()
            btn.click()
            page.wait_for_timeout(320)
            wait_camera_settled(page)
            snap = assert_r7_callout_and_hud_integrity(
                page,
                context_label=f"3-12 cam preset {angle}",
                expected_codes=expected_312,
                max_area_px2=0.5,
            )
            assert snap["visibleCount"] >= 1
            first_r = snap["visibleBadges"][0]["rect"]
            angle_centers[angle] = (round(first_r["left"], 1), round(first_r["top"], 1))

        # Front vs Back camera viewpoints must re-project 3D callout anchors dynamically
        assert angle_centers["front"] != angle_centers["back"], (
            f"Expected dynamic 3D callout badge re-projection between front and back angles, got {angle_centers}"
        )

        # Also exercise #btnDockOrbit briefly and guarantee OFF in finally
        orbit_btn = page.locator("#btnDockOrbit").first
        if orbit_btn.count() > 0:
            orbit_btn.click()
            wait_raf_frames(page, 4)
            assert_r7_callout_and_hud_integrity(
                page, context_label="3-12 auto-orbit", expected_codes=expected_312, max_area_px2=0.5
            )
    finally:
        if page.locator("#btnDockOrbit.is-on").count() > 0:
            page.locator("#btnDockOrbit").first.click()
            wait_raf_frames(page, 2)
        reset_btn = page.locator('#camPresetsDock [data-cam-angle="reset"]').first
        if reset_btn.count() > 0:
            reset_btn.click()
            wait_camera_settled(page)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req03_open_steps_drawer_plus_explain_bar_simultaneously_with_labels_on_3_12_preserves_safe_area(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)
    set_part_labels_3d(page, True)
    jump_to_step_3d(page, "3-12")
    pause_and_scrub_3d(page, 100)

    try:
        # Trigger #workshopExplainBar by toggling colorMode and back, then open #stepsDrawer simultaneously
        set_color_mode_3d(page, "gray_cad", force_click=True)
        ensure_steps_drawer_open(page)
        wait_raf_frames(page, 3)

        assert_r7_callout_and_hud_integrity(
            page,
            context_label="3-12 open #stepsDrawer + #workshopExplainBar + labels",
            expected_codes=set(gt["step_part_codes"]["3-12"]),
            max_area_px2=0.5,
        )
    finally:
        ensure_steps_drawer_closed(page)
        set_color_mode_3d(page, "verified")
        close_explain = page.locator("#workshopExplainBar [data-close-explain]").first
        if close_explain.count() > 0 and close_explain.is_visible():
            close_explain.click()

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req03_toggling_part_labels_off_and_on_cleanly_clears_and_restores_pooled_badges_and_90_step_sprue_sweep(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)
    jump_to_step_3d(page, "3-12")
    pause_and_scrub_3d(page, 100)

    try:
        set_part_labels_3d(page, False)
        snap_off = get_visible_callout_badges(page)
        assert snap_off["visibleCount"] == 0, (
            f"Expected 0 visible .part-callout-badge when labels toggled OFF, got {snap_off['visibleBadges']}"
        )

        set_part_labels_3d(page, True)
        snap_on = assert_r7_callout_and_hud_integrity(
            page, context_label="3-12 labels restored ON", expected_codes=set(gt["step_part_codes"]["3-12"])
        )
        assert snap_on["visibleCount"] >= 1
    finally:
        set_part_labels_3d(page, True)

    # Sweep all 90 physical steps verifying sprueRunnerCodes covers 100% of step plastic runners
    sprue_map: Dict[str, List[str]] = page.evaluate(
        """(steps) => {
            const dbg = window.__MECHA_STUDIO_DEBUG__;
            const res = {};
            for (const sid of steps) {
                const a = dbg.getStepAudit(sid) || {};
                res[sid] = a.sprueRunnerCodes || [];
            }
            return res;
        }""",
        gt["physical_steps"],
    )
    bad_sprue: List[str] = []
    for sid in gt["physical_steps"]:
        exp_r = gt["step_plastic_runners"][sid]
        got_r = set(sprue_map.get(sid) or [])
        if sid == "12-1":
            if not (exp_r.issubset(got_r) and (got_r - exp_r).issubset({"BASE"})):
                bad_sprue.append(f"12-1: got={sorted(got_r)} exp={sorted(exp_r)}")
        elif got_r != exp_r:
            bad_sprue.append(f"{sid}: got={sorted(got_r)} exp={sorted(exp_r)}")

    assert bad_sprue == [], f"[R7-REQ-3] 90-step sprueRunnerCodes mismatches: {bad_sprue[:15]}"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R7-REQ-4 Boundaries — Exhaustive All-96-Step 508-Tuple Audit, 3-Mode Decals, Zoom Modal, Kit #2 & Mobile Fold (5 tests)
# ===========================================================================

@pytest.mark.tier2
def test_t2_r7_req04_exhaustive_all_96_steps_508_tuple_2d_bp_callout_exact_set_equality_and_zero_phantoms(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    hydrated_count = hydrate_all_2d_sheets_fast(page)
    assert hydrated_count == 96, f"Expected all 96 Sách 2D SVG sheets hydrated, got {hydrated_count}"

    sweep = page.evaluate(
        """(allSteps) => {
            const dbg = window.__MECHA_STUDIO_DEBUG__;
            const hasAudit = Boolean(dbg && typeof dbg.getStepAudit === 'function');
            const perStep2D = {};
            const perStep3D = {};
            const emptyAttrSteps = [];
            for (const sid of allSteps) {
                const svg = document.querySelector(`#pdf2d-step-${sid} .diagram-2d-box svg`);
                if (!svg) {
                    perStep2D[sid] = null;
                    continue;
                }
                const codes = [];
                for (const g of svg.querySelectorAll('g.bp-callout')) {
                    const c = (g.getAttribute('data-part-code') || '').trim();
                    if (!c) emptyAttrSteps.push(sid);
                    else codes.push(c);
                }
                perStep2D[sid] = codes;
                if (hasAudit) {
                    perStep3D[sid] = (dbg.getStepAudit(sid) || {}).expectedPartCodes || [];
                }
            }
            return { hasAudit, perStep2D, perStep3D, emptyAttrSteps };
        }""",
        gt["all_steps"],
    )
    assert sweep["emptyAttrSteps"] == [], f"g.bp-callout missing data-part-code on steps: {sweep['emptyAttrSteps']}"

    pairs_2d: Set[Tuple[str, str]] = set()
    step_mismatches: List[str] = []
    for sid in gt["all_steps"]:
        codes_list = sweep["perStep2D"].get(sid)
        assert codes_list is not None, f"Missing hydrated 2D SVG on step {sid}"
        rendered_set = set(codes_list)
        expected_set = set(gt["step_part_codes"][sid])
        for c in rendered_set:
            pairs_2d.add((sid, c))
        if rendered_set != expected_set:
            step_mismatches.append(
                f"{sid}: missing={sorted(expected_set - rendered_set)}, phantom={sorted(rendered_set - expected_set)}"
            )

    missing_508 = sorted(gt["kit_508_pairs"] - pairs_2d)
    phantom_508 = sorted(pairs_2d - gt["kit_508_pairs"])
    assert step_mismatches == [] and missing_508 == [] and phantom_508 == [] and len(pairs_2d) == 508, (
        f"[R7-REQ-4] Exhaustive 96-step Sách 2D 508-tuple parity failed: "
        f"total_2d_pairs={len(pairs_2d)}/508, missing={missing_508[:15]}, "
        f"phantom={phantom_508[:15]}, step_mismatches={step_mismatches[:10]}"
    )

    assert sweep["hasAudit"] is True, "[R7-M4 CONTRACT MISSING] window.__MECHA_STUDIO_DEBUG__.getStepAudit undefined"
    mismatch_3d: List[str] = []
    for sid in gt["all_steps"]:
        s2d = set(sweep["perStep2D"][sid])
        s3d = set(sweep["perStep3D"].get(sid) or [])
        if sid == "12-1":
            if not (s2d.issubset(s3d) and (s3d - s2d).issubset({"BASE(1)"})):
                mismatch_3d.append(f"12-1: 2D={sorted(s2d)} vs 3D={sorted(s3d)}")
        elif s2d != s3d:
            mismatch_3d.append(f"{sid}: 2D={sorted(s2d)} vs 3D={sorted(s3d)}")
    assert mismatch_3d == [], f"[R7-REQ-4] Sách 2D vs Xưởng 3D getStepAudit parity mismatches: {mismatch_3d[:10]}"

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req04_three_decal_modes_step_none_batch_end_and_181_warning_preserve_bp_callout_parity(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    switch_main_tab(page, "2d")

    try:
        for mode in ("step", "none", "batch_end"):
            set_decal_mode_2d(page, mode)
            for sid in ("1-1", "3-12", "4-8", "11-5"):
                bp = inspect_2d_step_blueprint(page, sid)
                assert set(bp["codes"]) == set(gt["step_part_codes"][sid]), (
                    f"Decal mode {mode!r} corrupted .bp-callout parity on step {sid}"
                )
                assert bp["labelOverlaps"] == [], (
                    f"Decal mode {mode!r} introduced label overlap on step {sid}: {bp['labelOverlaps']}"
                )
                if mode == "none":
                    assert bp["decalCalloutCount"] == 0, f"Expected 0 .svg-decal-callout in 'none' on {sid}"
                elif mode == "step":
                    assert bp["decalCalloutCount"] >= 1, f"Expected >= 1 .svg-decal-callout in 'step' on {sid}"
                elif mode == "batch_end":
                    if sid == "1-1":
                        warn_cnt = page.locator(
                            '#pdf2d-step-1-1 [data-internal-decal-warning="181"], '
                            '#pdf2d-step-1-1 .svg-decal-callout.is-internal-warning'
                        ).count()
                        assert warn_cnt >= 1, "Expected enclosed optic #181 warning on Step 1-1 in batch_end"
                    else:
                        assert bp["decalCalloutCount"] == 0, (
                            f"Expected 0 outer .svg-decal-callout in 'batch_end' on {sid}, got {bp['decalCalloutCount']}"
                        )
    finally:
        set_decal_mode_2d(page, "step")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req04_svg_2d_zoom_modal_renders_identical_bp_callout_fidelity_on_dense_3_12_and_zero_part_3_15(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))

    for sid, expected_codes in (("3-12", set(gt["step_part_codes"]["3-12"])), ("3-15", set())):
        open_step_in_2d_manual(page, sid)
        box = require_contract_selector(
            page, f"#pdf2d-step-{sid} .diagram-2d-box", f"diagram-2d-box on {sid}"
        ).first
        box.scroll_into_view_if_needed()
        try:
            box.click()
            wait_raf_frames(page, 2)
            modal = page.locator("#svg2DZoomModal").first
            expect(modal).to_be_visible()
            zoom_codes = page.evaluate(
                """() => Array.from(document.querySelectorAll('#svg2DZoomModal svg g.bp-callout'))
                    .map(g => (g.getAttribute('data-part-code') || '').trim())"""
            )
            assert set(zoom_codes) == expected_codes, (
                f"#svg2DZoomModal bp-callout mismatch on {sid}: got {sorted(set(zoom_codes))} vs {sorted(expected_codes)}"
            )
        finally:
            close_zoom_modal(page, "svg2DZoomModal")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req04_non_rx93_kit_rx78_beyond_global_2d_manual_has_zero_rx93_bp_callout_bleed(
    kit2_page: Page, base_url: str
) -> None:
    st, hdrs, raw = http_fetch(base_url, f"/kits/{KIT2_ID}/kit.json")
    assert st == 200
    k2_data = json.loads(decompress_body(hdrs, raw).decode("utf-8"))
    k2_steps = [
        str(step_obj["step"])
        for sec in (k2_data.get("sections") or [])
        for step_obj in (sec.get("steps") or [])
    ]
    assert len(k2_steps) >= 4

    rx93_only_tokens = ("A5(7)", "A6(11)", "E5(9)", "G1(26)", "Fortune Meow", "#181")
    for sid in k2_steps[:4]:
        svg = get_2d_step_svg(kit2_page, sid)
        raw_svg = svg.evaluate("el => el.outerHTML")
        for tok in rx93_only_tokens:
            assert tok not in raw_svg, f"RX-93 token {tok!r} bled into RX-78 Beyond Global 2D SVG step {sid}"

    assert get_console_errors(kit2_page) == []
    assert get_page_errors(kit2_page) == []


@pytest.mark.tier2
def test_t2_r7_req04_mobile_390x844_above_the_fold_diagram_top_y_preserved_on_dense_3_11_and_3_12(
    mobile_page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))

    for sid in ("3-11", "3-12"):
        svg = get_2d_step_svg(mobile_page, sid)
        scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
        assert scroll_w <= 390, f"Mobile 390x844 horizontal overflow on dense step {sid}: {scroll_w}px"
        vbox = svg.bounding_box()
        assert vbox is not None and vbox["y"] < 430, (
            f"[R7-REQ-4] Dense step {sid} 2D SVG pushed below mobile fold (y={vbox['y'] if vbox else None} >= 430px)"
        )
        bp = inspect_2d_step_blueprint(mobile_page, sid, auto_open=False)
        assert set(bp["codes"]) == set(gt["step_part_codes"][sid])

    assert get_console_errors(mobile_page) == []
    assert get_page_errors(mobile_page) == []


# ===========================================================================
# R7-REQ-5 Boundaries — Zero Red Boots, Curve-Safe Flags, frame_only+isolateStep, Zero-Leak Cycling & Repeated Parts (5 tests)
# ===========================================================================

@pytest.mark.tier2
def test_t2_r7_req05_boots_5_10_to_5_13_color_fidelity_zero_red_accent_role_in_glb_and_live_scene(
    page: Page, base_url: str
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    boot_steps = {"5-10", "5-11", "5-12", "5-13"}
    boot_nodes = [e for e in parsed["meshNodes"] if e["extras"].get("rx93_step") in boot_steps]
    assert len(boot_nodes) >= 15, f"Expected >= 15 mesh nodes across boot steps 5-10..5-13, got {len(boot_nodes)}"

    red_boot_violations = [
        f"{e['name']}({e['extras'].get('rx93_step')} {e['extras'].get('rx93_part_code')})"
        for e in boot_nodes
        if e["extras"].get("rx93_mat_role") == "accent"
    ]
    assert red_boot_violations == [], (
        f"[R7-REQ-5] RX-93 Fortune Meow GK boots (5-10..5-13) are white/navy/yellow with ZERO red armor, "
        f"found 'accent' role on: {red_boot_violations}"
    )

    roles_present = {str(e["extras"].get("rx93_mat_role")) for e in boot_nodes}
    assert {"armor", "navy", "gold"}.issubset(roles_present), (
        f"Expected white ('armor'), 'navy', and yellow ('gold') material roles on 5-10..5-13 boots, got {roles_present}"
    )

    wait_for_glb_upgrade(page)
    jump_to_step_3d(page, "5-12")
    pause_and_scrub_3d(page, 100)
    px = sample_webgl_canvas(page, patch_size=440)
    assert px["nonZeroAlpha"] > 300 and px["quantizedColors"] >= 4
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req05_curve_safe_rx93_is_curved_flag_on_verniers_barrels_beam_blade_and_flight_rods(
    base_url: str,
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)

    curved_targets: Set[Tuple[str, str]] = {
        ("6-7", "G2(6)"),
        ("7-4", "G2(2)"),
        ("9-1", "G6(1)"),
        ("12-3", "F3(1)"),
    }
    flat_targets: Set[Tuple[str, str]] = {
        ("3-12", "A5(7)"),
        ("3-12", "A6(11)"),
        ("4-8", "A1(11)"),
        ("4-8", "A1(12)"),
    }
    curved_flags: Dict[Tuple[str, str], List[bool]] = {k: [] for k in curved_targets}
    flat_flags: Dict[Tuple[str, str], List[bool]] = {k: [] for k in flat_targets}

    for entry in parsed["meshNodes"]:
        ex = entry["extras"]
        key = (str(ex.get("rx93_step", "")), str(ex.get("rx93_part_code", "")))
        if key in curved_flags and isinstance(ex.get("rx93_is_curved"), bool):
            curved_flags[key].append(ex["rx93_is_curved"])
        if key in flat_flags and isinstance(ex.get("rx93_is_curved"), bool):
            flat_flags[key].append(ex["rx93_is_curved"])

    for key, vals in curved_flags.items():
        assert len(vals) >= 1 and any(vals), (
            f"[R7-REQ-5] Expected cylindrical/curved part {key} to set rx93_is_curved=True in model.glb, got {vals}"
        )
    for key, vals in flat_flags.items():
        assert len(vals) >= 1 and all(v is False for v in vals), (
            f"[R7-REQ-5] Expected faceted GK armor plate {key} to set rx93_is_curved=False in model.glb, got {vals}"
        )


@pytest.mark.tier2
def test_t2_r7_req05_frame_only_xray_plus_isolate_step_fallback_guard_and_clean_off_restoration(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    jump_to_step_3d(page, "2-9")
    pause_and_scrub_3d(page, 100)
    baseline_29 = capture_webgl_grid_signature(page, stride=4)

    try:
        # Pure outer-armor chest step 2-9 isolated under frame_only must not crash or stay dead empty
        set_isolate_step_3d(page, True)
        set_xray_mode_3d(page, "frame_only")
        px_29_iso = sample_webgl_canvas(page, patch_size=480)
        assert px_29_iso["nonZeroAlpha"] > 80, (
            f"[R7-REQ-5] frame_only + isolateStep on outer-armor step 2-9 produced dead blank canvas: {px_29_iso}"
        )

        # Mixed inner+outer step 3-12 isolated under frame_only shows A8(14) inner frame cleanly
        jump_to_step_3d(page, "3-12")
        set_isolate_step_3d(page, True)
        set_xray_mode_3d(page, "frame_only")
        sig_312 = capture_webgl_grid_signature(page, stride=4)
        assert sig_312["upperHalfNonZeroAlpha"] > 15
    finally:
        set_isolate_step_3d(page, False)
        set_xray_mode_3d(page, "off")

    jump_to_step_3d(page, "2-9")
    pause_and_scrub_3d(page, 100)
    restored_29 = capture_webgl_grid_signature(page, stride=4)
    assert compute_webgl_grid_delta(baseline_29, restored_29)["changedRatio"] < 0.01
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req05_rapid_color_mode_times_xray_mode_cycling_in_light_and_dark_leaks_zero_webgl_memory(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    mem0 = call_studio_debug(page, "getMemoryStats")
    g0 = int(pick_first(mem0, "geometries", "geometryCount", default=0))
    assert g0 > 0

    try:
        for theme_name in ("light", "dark"):
            set_theme(page, theme_name)
            for cmode in ("verified", "gray_cad"):
                set_color_mode_3d(page, cmode)
                for xmode in ("off", "ghost", "frame_only"):
                    set_xray_mode_3d(page, xmode)
    finally:
        set_xray_mode_3d(page, "off")
        set_color_mode_3d(page, "verified")
        set_theme(page, "light")

    mem1 = call_studio_debug(page, "getMemoryStats")
    g1 = int(pick_first(mem1, "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 6, (
        f"[GPU LEAK — R7-REQ-5] Rapid color×xray×theme cycling leaked +{g1 - g0} geometries ({g0} -> {g1})"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req05_all_seven_cross_step_repeated_part_codes_present_on_every_declared_step_with_accurate_side(
    page: Page, base_url: str
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    repeated_expectations: Dict[str, Set[str]] = {
        "C5(20)": {"3-7", "9-1"},
        "G3(15)": {"4-5", "4-6", "4-9"},
        "G2(18)": {"5-3", "5-4"},
        "G2(12)": {"6-2", "6-3"},
        "G2(9)": {"6-4", "6-5"},
        "C4(2)": {"6-11", "6-12"},
        "G3(1)": {"7-8", "8-1"},
    }
    found_steps_for_code: Dict[str, Set[str]] = {c: set() for c in repeated_expectations}
    g3_15_sides: Dict[str, Set[int]] = {"4-5": set(), "4-6": set(), "4-9": set()}

    for entry in parsed["meshNodes"]:
        ex = entry["extras"]
        code = str(ex.get("rx93_part_code", ""))
        sid = str(ex.get("rx93_step", ""))
        if code in found_steps_for_code:
            found_steps_for_code[code].add(sid)
        if code == "G3(15)" and sid in g3_15_sides and isinstance(ex.get("rx93_side"), int):
            g3_15_sides[sid].add(int(ex["rx93_side"]))

    for code, exp_steps in repeated_expectations.items():
        assert found_steps_for_code[code] == exp_steps, (
            f"[R7-REQ-5] Cross-step repeated part {code} missing on steps: "
            f"got {sorted(found_steps_for_code[code])} vs expected {sorted(exp_steps)}"
        )

    assert g3_15_sides["4-5"] == {-1} and g3_15_sides["4-6"] == {1} and {-1, 1}.issubset(g3_15_sides["4-9"]), (
        f"G3(15) side hemisphere mismatch across 4-5/4-6/4-9: {g3_15_sides}"
    )

    wait_for_glb_upgrade(page)
    for code, exp_steps in repeated_expectations.items():
        for sid in exp_steps:
            a = get_step_audit(page, sid)
            assert code in set(a.get("mappedPartCodes") or []), f"{code} not mapped on live step {sid}"

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R7-REQ-6 Boundaries — Funnel/11-7 Edge Transitions, Full 10-Zone + 2D->3D Jump, Combo Modes & 12-2/12-3 Showcase (5 tests)
# ===========================================================================

@pytest.mark.tier2
def test_t2_r7_req06_funnel_attack_on_early_step_auto_fullkit_then_jump_11_7_toggle_off_on_edge_transitions(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        jump_to_step_3d(page, "1-1")
        f1 = set_funnel_attack_3d(page, True)
        st1 = call_studio_debug(page, "getState")
        assert st1.get("stageMode") == "fullkit", (
            f"Expected toggling funnelAttack on early step 1-1 to enter fullkit, got {st1.get('stageMode')}"
        )
        assert extract_funnel_deployed_count(f1) == 12

        # Jump directly to 11-7 while funnelAttack was active, then toggle OFF -> ON -> OFF
        jump_to_step_3d(page, "11-7")
        f_off = set_funnel_attack_3d(page, False)
        assert extract_funnel_deployed_count(f_off) == 0
        audit_11_7 = get_step_audit(page, "11-7")
        assert audit_11_7.get("missingPartCodes") == [] and audit_11_7.get("emptyGroupCount") == 0

        f_on = set_funnel_attack_3d(page, True)
        assert extract_funnel_deployed_count(f_on) == 12
        assert call_studio_debug(page, "getState").get("stageMode") == "assemble"

        f_off2 = set_funnel_attack_3d(page, False)
        assert extract_funnel_deployed_count(f_off2) == 0
    finally:
        set_funnel_attack_3d(page, False)
        set_stage_mode_3d(page, "assemble")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req06_complete_ten_zone_decal_pass_tour_and_cross_tab_jump_dz03_onto_upgraded_3_12_shoulder(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        set_decal_mode_3d(page, "batch_end")
        set_stage_mode_3d(page, "decal_pass")
        for zid in MASTER_DECAL_ZONE_IDS:
            select_3d_decal_zone(page, zid)
            dstats = call_studio_debug(page, "getDecalStats")
            assert decal_visible_count(dstats) == 44
            px = sample_webgl_canvas(page, patch_size=420)
            assert px["nonZeroAlpha"] > 350, f"Blank decal_pass frame on {zid}: {px}"

        # Cross-tab jump from Sách 2D Master Decal card DZ-03 directly onto upgraded 3-12 GK shoulder in 3D!
        panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
        jump_btn = panel.locator('[data-jump-3d-zone="DZ-03"]').first
        jump_btn.scroll_into_view_if_needed()
        expect(jump_btn).to_be_visible()
        jump_btn.click()
        wait_raf_frames(page, 4)
        cam = wait_camera_settled(page)

        st = call_studio_debug(page, "getState")
        assert st.get("stageMode") == "decal_pass"
        assert st.get("decalMode") == "batch_end"
        assert st.get("activeDecalZone") == "DZ-03"
        _, ty, _ = as_xyz(pick_first(cam, "target", "pivot"))
        assert 6.0 <= ty <= 8.8, f"Expected DZ-03 camera target at shoulder height Y∈[6.0, 8.8], got Y={ty:.3f}"
        assert_zero_hud_overlaps(page, context_label="cross-tab jump DZ-03")
    finally:
        set_stage_mode_3d(page, "assemble")
        set_decal_mode_3d(page, "step")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req06_combined_funnel_attack_plus_ghost_frame_only_xray_plus_decal_none_clean_restoration(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        set_stage_mode_3d(page, "fullkit")
        set_funnel_attack_3d(page, True)
        set_decal_mode_3d(page, "none")
        set_xray_mode_3d(page, "ghost")
        sig_ghost = capture_webgl_grid_signature(page, stride=4)
        assert sig_ghost["upperHalfNonZeroAlpha"] > 500

        set_xray_mode_3d(page, "frame_only")
        sig_frame = capture_webgl_grid_signature(page, stride=4)
        assert sig_frame["upperHalfNonZeroAlpha"] > 400
        assert compute_webgl_grid_delta(sig_ghost, sig_frame)["changedPixels"] >= 40
        assert decal_visible_count(call_studio_debug(page, "getDecalStats")) == 0
        assert extract_funnel_deployed_count(call_studio_debug(page, "getFunnelStats")) == 12
    finally:
        set_funnel_attack_3d(page, False)
        set_xray_mode_3d(page, "off")
        set_decal_mode_3d(page, "step")
        set_stage_mode_3d(page, "assemble")

    assert decal_visible_count(call_studio_debug(page, "getDecalStats")) == 44
    assert extract_funnel_deployed_count(call_studio_debug(page, "getFunnelStats")) == 0
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req06_step_12_3_clear_flight_rods_f3_and_11_1_to_11_4_floor_dock_geometry_and_clearance(
    page: Page, base_url: str
) -> None:
    parsed = fetch_and_parse_rx93_glb(base_url)
    nodes_12_3 = [e["extras"] for e in parsed["meshNodes"] if e["extras"].get("rx93_step") == "12-3"]
    codes_12_3 = {str(ex.get("rx93_part_code")) for ex in nodes_12_3}
    assert codes_12_3 == {"G4(4)", "F3(3)", "F3(1)", "F3(2)"}, f"12-3 part codes mismatch in model.glb: {codes_12_3}"
    f3_nodes = [ex for ex in nodes_12_3 if str(ex.get("rx93_runner")) == "F3"]
    assert len(f3_nodes) >= 3
    assert all(ex.get("rx93_mat_role") in ("clear_cyan", "armor", "metal") for ex in f3_nodes)
    assert any(ex.get("rx93_is_curved") is True for ex in f3_nodes)

    wait_for_glb_upgrade(page)
    jump_to_step_3d(page, "12-3")
    a_12_3 = get_step_audit(page, "12-3")
    assert a_12_3.get("missingPartCodes") == [] and a_12_3.get("emptyGroupCount") == 0
    assert {1, 3}.issubset(set(a_12_3.get("subOrdersPresent") or []))

    for sid in ("11-1", "11-2", "11-3", "11-4"):
        a_dock = get_step_audit(page, sid)
        assert a_dock.get("missingPartCodes") == [] and a_dock.get("emptyGroupCount") == 0

    fstats = call_studio_debug(page, "getFunnelStats")
    assert extract_funnel_total_count(fstats) == 12
    min_y = pick_first(fstats, "chargingBaseMinY", "baseMinY", "minBaseY")
    assert min_y is not None and float(min_y) >= -0.02
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r7_req06_step_12_2_and_12_3_hero_showcase_badge_auto_hide_at_t100_vs_visible_mid_scrub(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    set_part_labels_3d(page, True)

    try:
        for sid, expected_codes in (("12-2", {"A3(5)"}), ("12-3", {"G4(4)", "F3(3)", "F3(1)", "F3(2)"})):
            jump_to_step_3d(page, sid)
            pause_and_scrub_3d(page, 100)
            audit = get_step_audit(page, sid)
            assert set(audit.get("expectedPartCodes") or []) == expected_codes
            assert audit.get("missingPartCodes") == []

            # At t=1.00, hero showcase steps keep the completed RX-93 unobstructed with 0.0 px² HUD overlap
            snap_100 = assert_r7_callout_and_hud_integrity(
                page, context_label=f"hero {sid} t=100", expected_codes=expected_codes, max_area_px2=0.5
            )
            assert snap_100["visibleCount"] == 0, (
                f"Expected hero showcase step {sid} to auto-hide floating callout badges at t=1.00, "
                f"got {snap_100['visibleBadges']}"
            )

            # Mid-scrub at pct=84 renders active fly-in cleanly with 0.0 px² overlap
            pause_and_scrub_3d(page, 84)
            assert_r7_callout_and_hud_integrity(
                page, context_label=f"hero {sid} t=84", expected_codes=expected_codes, max_area_px2=0.5
            )
            px = sample_webgl_canvas(page, patch_size=460)
            assert px["nonZeroAlpha"] > 400
    finally:
        pause_and_scrub_3d(page, 100)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []
