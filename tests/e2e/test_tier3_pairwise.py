"""
Tier 3 — Cross-Feature Pairwise Interaction Verification (35 explicit tests: p01..p35).

Verifies genuine multi-feature state synchronization, WebGL 2.0 rendering,
responsive Desktop & Mobile ergonomics, dual-theme synchronization, multi-kit switching
(strictly enforcing PROJECT.md Round 8 Binding Contract §3 for non-GLB 2D-Only kits),
zero-overlap HUD geometry, and persistence invariants across F1..F16 + R6-F1..R6-F12 + R7-REQ-1..R7-REQ-6.
"""

from __future__ import annotations

import json
import re

import pytest
from playwright.sync_api import Page, expect

from helpers import (
    DEFAULT_KIT_ID,
    FORBIDDEN_CLUTTER_SELECTORS,
    KIT2_ID,
    LOCAL_STORAGE_KEY,
    THEME_STORAGE_KEY,
    as_xyz,
    assert_no_glaring_white_in_dark_mode,
    assert_svg_has_no_hardcoded_white_bg,
    assert_valid_firestore_build_session,
    assert_zero_forbidden_clutter,
    assert_zero_hud_overlaps,
    assert_zero_text_over_image,
    call_studio_debug,
    camera_distance,
    close_orig_ref_modal,
    close_zoom_modal,
    cycle_timeline_speed,
    decal_internal_outer_visible,
    decal_visible_count,
    double_tap_or_dblclick_canvas,
    ensure_steps_drawer_closed,
    ensure_steps_drawer_open,
    enter_kit_from_hangar,
    exit_cinema_if_active,
    expect_any_zoom_modal_open_and_close,
    extract_firestore_session_payload,
    extract_funnel_deployed_count,
    get_2d_step_svg,
    get_console_errors,
    get_kit_info,
    get_page_errors,
    get_runner_quick_filter_keys,
    get_theme,
    http_fetch,
    is_steps_drawer_open,
    jump_to_step_3d,
    kit_storage_key,
    open_decal_master_panel_2d,
    open_hangar_catalog,
    open_kit_workshop,
    open_orig_ref_modal,
    open_step_in_2d_manual,
    pick_first,
    read_kit_local_storage,
    read_local_storage_state,
    require_contract_selector,
    sample_webgl_canvas,
    select_3d_decal_zone,
    set_color_mode_3d,
    set_control_checked,
    set_decal_mode_2d,
    set_decal_mode_3d,
    set_funnel_attack_3d,
    set_isolate_step_3d,
    set_runner_quick_filter,
    set_stage_mode_3d,
    set_step_anim_progress,
    set_theme,
    set_timeline_playback_scope,
    set_timeline_runner_cuts,
    set_xray_mode_3d,
    start_cinema_on_current_step,
    start_full_cinema,
    switch_kit_via_switcher,
    switch_main_tab,
    switch_route_mode,
    toggle_timeline_play,
    vec_dist,
    wait_hangar_ready,
    wait_raf_frames,
    wait_workshop_ready,
    wheel_zoom_canvas,
)
from test_tier1_r7_fidelity import (
    assert_r7_callout_and_hud_integrity,
    capture_webgl_grid_signature,
    compute_webgl_grid_delta,
    derive_rx93_kit_ground_truth,
    extract_covered_physical_steps_count,
    fetch_rx93_kit_json,
    get_r7_model_info,
    get_step_audit,
    inspect_2d_step_blueprint,
    pause_and_scrub_3d,
    set_part_labels_3d,
    wait_camera_settled,
    wait_for_glb_upgrade,
)

pytestmark = pytest.mark.tier3

_NON_GLB_2D_ONLY_TOKENS: dict[str, tuple[str, ...]] = {
    KIT2_ID: ("BANDAI 2D BLUEPRINT", "RX-78-2", "A1①", "A2①"),
    "mnq-xh05-aobing": ("MOTOR NUCLEAR 2D BLUEPRINT", "LONG TƯỚNG", "C1①", "H2①"),
    "snaa-yr04-lancelot": ("SNAA 2D BLUEPRINT", "HIỆP SĨ", "E①", "H①"),
}


def _assert_non_glb_3d_notice(page: Page, expected_kit_id: str) -> None:
    """Verify honest `#webglStatusCard.is-2d-only` notice & zero procedural pixels on `[data-tab='3d']`."""
    switch_main_tab(page, "3d")
    wait_raf_frames(page, 2)
    expect(page.locator("#webglStatusOverlay")).to_be_visible()
    card = page.locator("#webglStatusCard")
    expect(card).to_be_visible()
    assert bool(card.evaluate("el => el.classList.contains('is-2d-only')")), (
        f"[Contract §3] #webglStatusCard missing .is-2d-only on {expected_kit_id}"
    )
    expect(page.locator("#webglStatusTitle")).to_contain_text(re.compile(r"2D\s*Only", re.I))
    expect(page.locator("#btnRetryWebGL")).to_be_hidden()
    expect(page.locator('[data-2d-only-actions] [data-action="open-2d-manual"]')).to_be_visible()
    expect(page.locator('[data-2d-only-actions] [data-action="open-rx93-3d"]')).to_be_visible()

    px_3d = sample_webgl_canvas(page, patch_size=400)
    assert px_3d["hasWebGL2"] is True and px_3d["nonZeroAlpha"] == 0, (
        f"[Contract §3 VIOLATION] Non-GLB kit {expected_kit_id!r} rendered procedural 3D pixels: {px_3d}"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


def _assert_non_glb_2d_only_contract(
    page: Page,
    expected_kit_id: str,
    expected_svg_tokens: tuple[str, ...] | None = None,
    *,
    expect_default_2d_tab: bool = True,
    verify_3d_notice: bool = True,
) -> None:
    """
    Strictly verify PROJECT.md Round 8 Binding Contract §3 (`Non-GLB Kit 2D-Only Policy`):
    - `getModelInfo()` reports `kitId`, `source == '2d-only'`, null/empty `modelUrl`/`glbUrl`,
      `upgradedFromGLB is False`, `glbLoaded is False`, `totalPartGroups == 0`, `glbMeshCount == 0`.
    - `getState().visiblePartCount == 0`, `getSprueStats().visible is False` & `runnerCount == 0`.
    - Immediate stale-framebuffer purge (BEFORE switching to 3D tab): `hasWebGL2 is True` & `nonZeroAlpha == 0`.
    - Default `#tab-2d` landing with theme-synced `--bp-*` SVG (no `#F8F7F4`/`#F8FAFC`, `primitives >= 10`,
      zero RX-93/FIN FUNNEL bleed, and kit-specific ground-truth `1-1` sheet tokens).
    - Optionally verifies honest `#webglStatusCard.is-2d-only` notice on `[data-tab="3d"]` (`nonZeroAlpha == 0`).
    """
    tokens = expected_svg_tokens if expected_svg_tokens is not None else _NON_GLB_2D_ONLY_TOKENS[expected_kit_id]
    info = get_kit_info(page)
    assert info.get("id") == expected_kit_id, f"Expected kit {expected_kit_id!r}, got {info}"

    minfo = get_r7_model_info(page)
    assert minfo.get("kitId") == expected_kit_id, minfo
    assert minfo.get("source") == "2d-only", f"[Contract §3] Expected source='2d-only', got {minfo}"
    assert minfo.get("modelUrl") in (None, "") and minfo.get("glbUrl") in (None, ""), minfo
    assert minfo.get("upgradedFromGLB") is False and minfo.get("glbLoaded") is False, minfo
    assert int(minfo.get("totalPartGroups", -1)) == 0 and int(minfo.get("glbMeshCount", -1)) == 0, minfo

    st = call_studio_debug(page, "getState")
    assert int(pick_first(st, "visiblePartCount", "visibleParts", default=-1)) == 0, st
    sprue = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is False, sprue
    assert int(pick_first(sprue, "runnerCount", default=0)) == 0, sprue

    # Immediate stale-framebuffer purge check (proves zero stale RX-93 pixels even before clicking 3D tab)
    px_immediate = sample_webgl_canvas(page, patch_size=400)
    assert px_immediate["hasWebGL2"] is True and px_immediate["nonZeroAlpha"] == 0, (
        f"[Contract §3 STALE BUFFER] Non-GLB kit {expected_kit_id!r} retained WebGL pixels: {px_immediate}"
    )

    if expect_default_2d_tab:
        expect(page.locator("#tab-2d")).to_be_visible()
    else:
        switch_main_tab(page, "2d")
        expect(page.locator("#tab-2d")).to_be_visible()

    svg = get_2d_step_svg(page, "1-1")
    svg_info = svg.evaluate(
        """(s) => ({
            html: s.outerHTML || '',
            primitives: s.querySelectorAll('path, rect, circle, ellipse, line, polygon, polyline').length,
            viewBox: s.getAttribute('viewBox') || ''
        })"""
    )
    assert svg_info["viewBox"] != "" and int(svg_info["primitives"]) >= 10, svg_info
    assert "var(--bp-" in svg_info["html"], f"[Contract §3] Missing --bp-* tokens on {expected_kit_id} 1-1 SVG"
    assert "#F8F7F4" not in svg_info["html"].upper() and "#F8FAFC" not in svg_info["html"].upper(), (
        f"[Contract §3] Hardcoded light paper slab hex found on {expected_kit_id} 1-1 SVG"
    )
    sheet_txt = (page.locator('article.pdf-sheet[data-step-id="1-1"]').first.text_content() or "").upper()
    assert "RX-93" not in sheet_txt and "FIN FUNNEL" not in sheet_txt, (
        f"[Contract §3 BLEED] RX-93 leaked into {expected_kit_id} Sách 2D: {sheet_txt[:220]!r}"
    )
    for tok in tokens:
        assert tok.upper() in sheet_txt, (
            f"[Contract §3] Expected {tok!r} in {expected_kit_id} Step 1-1 sheet, got {sheet_txt[:240]!r}"
        )

    if verify_3d_notice:
        _assert_non_glb_3d_notice(page, expected_kit_id)



def test_t3_p01_decal_mode_3way_sync_3d_to_2d_across_steps_3_12_and_1_1(page: Page) -> None:
    set_decal_mode_3d(page, "step")
    assert get_2d_step_svg(page, "3-12").locator(".svg-decal-callout").count() >= 1

    set_decal_mode_3d(page, "none")
    assert get_2d_step_svg(page, "3-12").locator(".svg-decal-callout").count() == 0
    assert get_2d_step_svg(page, "1-1").locator(".svg-decal-callout").count() == 0

    set_decal_mode_3d(page, "batch_end")
    assert get_2d_step_svg(page, "3-12").locator(".svg-decal-callout").count() == 0
    svg_1_1 = get_2d_step_svg(page, "1-1")
    assert svg_1_1.locator(".svg-decal-callout.is-internal-warning").count() >= 1
    expect(page.locator('#pdf2d-step-1-1 [data-internal-decal-warning="181"]').first).to_be_visible()


def test_t3_p02_decal_mode_3way_sync_2d_to_3d_stats_and_explain_bar(page: Page) -> None:
    jump_to_step_3d(page, "12-3")
    set_decal_mode_2d(page, "none")
    switch_main_tab(page, "3d")
    d_none = call_studio_debug(page, "getDecalStats")
    assert decal_visible_count(d_none) == 0
    txt_none = (page.locator("#workshopExplainBar").text_content() or "").strip()

    set_decal_mode_2d(page, "batch_end")
    switch_main_tab(page, "3d")
    d_batch = call_studio_debug(page, "getDecalStats")
    internal_vis, outer_vis = decal_internal_outer_visible(d_batch)
    assert internal_vis == 2
    assert outer_vis == 0
    txt_batch = (page.locator("#workshopExplainBar").text_content() or "").strip()
    assert len(txt_batch) >= 15 and txt_batch != txt_none


def test_t3_p03_2d_dz_09_jump_to_3d_decal_pass_plus_gray_cad_primer_color(page: Page) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    btn = require_contract_selector(
        page, '#decalMasterPanel [data-jump-3d-zone="DZ-09"]', "F14 jump 3D DZ-09"
    ).first
    btn.scroll_into_view_if_needed()
    btn.click()
    wait_raf_frames(page, 3)

    st_gray = set_color_mode_3d(page, "gray_cad")
    dstats = call_studio_debug(page, "getDecalStats")
    assert st_gray.get("colorMode") == "gray_cad"
    assert pick_first(st_gray, "stageMode", "stageViewMode") == "decal_pass"
    assert decal_visible_count(dstats) == 44
    assert (
        pick_first(dstats, "activeZoneId", "activeZone") == "DZ-09"
        or st_gray.get("activeDecalZone") == "DZ-09"
    )
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400


def test_t3_p04_retiring_steps_11_5_and_9_1_update_retired_badges_without_mutating_inspected(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    require_contract_selector(page, '[data-runner-inspect="A1"]', "F10 inspect A1").first.click()

    for sid in ("11-5", "9-1"):
        jump_to_step_3d(page, sid)
        chk = page.locator("#chkStepCompleted")
        chk.scroll_into_view_if_needed()
        if not chk.is_checked():
            chk.click()

    switch_main_tab(page, "runners")
    st = call_studio_debug(page, "getState")
    assert pick_first(st, "inspectedRunners", default=[]) == ["A1"], (
        f"Completing retiring steps 11-5/9-1 corrupted inspectedRunners: {st.get('inspectedRunners')}"
    )
    for retired_code in ("E1", "E2"):
        badge = require_contract_selector(
            page,
            f'.runner-insp-card[data-runner-card="{retired_code}"] [data-runner-retired-badge]',
            f"Retired badge {retired_code}",
        ).first
        expect(badge).to_be_visible()


def test_t3_p05_fullkit_preview_from_step_4_8_return_banner_preserves_step_scope_and_batch_end(
    page: Page,
) -> None:
    jump_to_step_3d(page, "4-8")
    set_decal_mode_3d(page, "batch_end")
    st_before = call_studio_debug(page, "getState")
    scope_before = st_before.get("subAssemblyOnly")

    set_stage_mode_3d(page, "fullkit")
    banner = require_contract_selector(page, "#fullKitReturnBanner", "F11 #fullKitReturnBanner").first
    expect(banner).to_be_visible()
    banner.locator("button, [role='button']").first.click()
    wait_raf_frames(page, 2)

    st_after = call_studio_debug(page, "getState")
    assert pick_first(st_after, "currentStep", "stepId", "step") == "4-8"
    assert st_after.get("decalMode") == "batch_end"
    assert st_after.get("subAssemblyOnly") == scope_before


def test_t3_p06_ghost_xray_plus_gray_cad_plus_12_fin_funnel_attack_simultaneously_in_fullkit(
    page: Page,
) -> None:
    set_stage_mode_3d(page, "fullkit")
    set_color_mode_3d(page, "gray_cad")
    set_xray_mode_3d(page, "ghost")
    fstats = set_funnel_attack_3d(page, True)

    st = call_studio_debug(page, "getState")
    assert st.get("colorMode") == "gray_cad"
    assert st.get("xrayMode") == "ghost"
    assert extract_funnel_deployed_count(fstats) == 12
    px = sample_webgl_canvas(page, patch_size=200)
    assert px["nonZeroAlpha"] > 400
    assert get_console_errors(page) == []


def test_t3_p07_page_reload_preserves_combined_cross_tab_state_orig_modes_extras_and_zones(
    page: Page,
) -> None:
    switch_route_mode(page, "orig")
    jump_to_step_3d(page, "10-2")
    set_decal_mode_3d(page, "batch_end")
    set_color_mode_3d(page, "gray_cad")
    set_xray_mode_3d(page, "ghost")

    switch_main_tab(page, "runners")
    for code in ("A1", "G6", "PE_A47", "DECAL"):
        ctrl = require_contract_selector(page, f'[data-runner-inspect="{code}"]', f"inspect {code}").first
        ctrl.scroll_into_view_if_needed()
        ctrl.click()

    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    for zid in ("DZ-01", "DZ-09"):
        zchk = panel.locator(f'[data-decal-zone-check="{zid}"]').first
        set_control_checked(zchk, True)

    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)

    st = call_studio_debug(page, "getState")
    assert st.get("routeMode") == "orig"
    assert pick_first(st, "currentStep", "stepId", "step") == "10-2"
    assert st.get("decalMode") == "batch_end"
    assert st.get("colorMode") == "gray_cad"
    assert st.get("xrayMode") == "ghost"
    assert set(pick_first(st, "inspectedRunners", default=[])) == {"A1", "G6"}
    assert set(pick_first(st, "inspectedExtras", default=[])) == {"PE_A47", "DECAL"}
    assert {"DZ-01", "DZ-09"}.issubset(set(pick_first(st, "decalZonesDone", default=[])))


def test_t3_p08_full_cinema_runner_cuts_toggle_plus_decal_mode_none_zero_leak(page: Page) -> None:
    assert page.locator("#btnCinemaMenu, #cinemaHudBar").count() == 0
    set_decal_mode_3d(page, "none")
    jump_to_step_3d(page, "1-1")
    start_full_cinema(page)

    dstats = call_studio_debug(page, "getDecalStats")
    assert decal_visible_count(dstats) == 0
    assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is True

    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    set_timeline_runner_cuts(page, False)
    assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is False
    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 10
    exit_cinema_if_active(page)


def test_t3_p09_smart_vs_orig_route_switch_at_zero_part_combine_3_10_with_isolate_step_on(
    page: Page,
) -> None:
    switch_route_mode(page, "smart")
    jump_to_step_3d(page, "3-10")
    seq_loc = page.locator("#timelineSeqCounter, #stepCodeBadge").first
    expect(seq_loc).to_contain_text(re.compile(r"(?:#|SEQ\s*)0?27\s*/\s*96", re.I))
    set_isolate_step_3d(page, True)
    px_smart = sample_webgl_canvas(page, patch_size=180)
    assert px_smart["nonZeroAlpha"] > 450

    switch_route_mode(page, "orig")
    expect(seq_loc).to_contain_text(re.compile(r"(?:#|SEQ\s*)0?22\s*/\s*96", re.I))
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "3-10"
    px_orig = sample_webgl_canvas(page, patch_size=180)
    assert px_orig["nonZeroAlpha"] > 450


def test_t3_p10_sach_2d_step_10_2_jump_to_3d_smart_active_pivot_and_zoom_to_cursor(
    page: Page,
) -> None:
    sheet = open_step_in_2d_manual(page, "10-2")
    assert sheet.locator("[data-jump-step]").count() == 0, (
        "[R6-F8] Deleted Sách 2D sub-header [data-jump-step] button must be absent"
    )
    assert sheet.locator("[data-video-step]").count() == 0, (
        "[R6-F8] Deleted Sách 2D [data-video-step] button must be absent"
    )

    switch_main_tab(page, "3d")
    jump_to_step_3d(page, "10-2")
    expect(page.locator(':is(#tab-3d, [data-panel="studio"])').first).to_be_visible()
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "10-2"

    cam0 = call_studio_debug(page, "getCameraInfo")
    dist0 = camera_distance(cam0)
    tgt0 = as_xyz(pick_first(cam0, "target", "pivot"))

    wheel_zoom_canvas(page, delta_y=-350.0, norm_x=0.82, norm_y=0.22)
    cam1 = call_studio_debug(page, "getCameraInfo")
    assert camera_distance(cam1) < dist0
    assert vec_dist(tgt0, as_xyz(pick_first(cam1, "target", "pivot"))) > 0.02


def test_t3_p11_runners_d_consistency_across_37_runner_zoom_master_decal_zoom_and_orig_ref_modal(
    page: Page,
) -> None:
    assert page.locator('[data-tab="manual"], #tab-manual').count() == 0
    # 1. Kho Vỉ zoom on G5 (runners_d)
    switch_main_tab(page, "runners")
    g5_card = require_contract_selector(page, '.runner-insp-card[data-runner-card="G5"]', "G5 card").first
    g5_card.scroll_into_view_if_needed()
    g5_card.locator("[data-runner-zoom], .runner-card-visual").first.click()
    modal = require_contract_selector(page, "#runnerZoomModal", "F10 #runnerZoomModal").first
    expect(modal).to_be_visible()
    close_zoom_modal(page, "runnerZoomModal")

    # 2. Master Decal Panel sheet zoom
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    zbtn = panel.locator(
        '[data-open-orig-ref="runners_d"], [data-open-orig-ref], '
        '[data-zoom-orig-key="runners_d"], [data-zoom-decal-sheet], '
        '[data-decal-sheet-zoom], [data-runner-zoom="DECAL"]'
    )
    if zbtn.count() == 0:
        zbtn = panel.locator("button").filter(has_text=re.compile(r"(Decal|runners_d|Phóng to|181|ảnh gốc)", re.I))
    zbtn.first.scroll_into_view_if_needed()
    zbtn.first.click()
    expect_any_zoom_modal_open_and_close(page)

    # 3. Round 6 #origRefModal -> runners_d scan image
    orig_modal = open_orig_ref_modal(page, page_key="runners_d")
    nw = orig_modal.evaluate("(el) => (el.querySelector('#origRefImg') || el.querySelector('img'))?.naturalWidth || 0")
    assert nw >= 450
    close_orig_ref_modal(page)


def test_t3_p12_sach_2d_step_12_1_done_tick_syncs_3d_kpi_f1_f2_retired_badges_and_firestore(
    page: Page,
) -> None:
    for sid in ("11-3", "11-4", "12-1"):
        sheet = open_step_in_2d_manual(page, sid)
        chk2d = sheet.locator(f'[data-book-step-done="{sid}"]').first
        set_control_checked(chk2d, True)
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"3\s*/\s*96"))

    jump_to_step_3d(page, "12-1")
    expect(page.locator("#chkStepCompleted")).to_be_checked()

    switch_main_tab(page, "runners")
    for rcode in ("F1", "F2"):
        badge = require_contract_selector(
            page,
            f'.runner-insp-card[data-runner-card="{rcode}"] [data-runner-retired-badge]',
            f"Retired badge {rcode}",
        ).first
        expect(badge).to_be_visible()

    payload = extract_firestore_session_payload(page, uid="uid_p12_sync")
    assert_valid_firestore_build_session(payload, expected_uid="uid_p12_sync")
    assert {"11-3", "11-4", "12-1"}.issubset(set(payload["completedSteps"]))


def test_t3_p13_mobile_390x844_sach_2d_step_1_1_batch_end_shows_181_warning_above_the_fold(
    mobile_page: Page,
) -> None:
    set_decal_mode_2d(mobile_page, "batch_end")
    svg = get_2d_step_svg(mobile_page, "1-1")
    sheet = mobile_page.locator("#pdf2d-step-1-1")
    assert sheet.locator(".step2d-supply-strip").count() == 0
    assert sheet.locator(".step2d-part-tray").count() >= 1
    warn = sheet.locator('[data-internal-decal-warning="181"]').first
    expect(warn).to_be_visible()
    box = svg.bounding_box()
    assert box is not None and box["y"] < 460, (
        f"Step 1-1 SVG with #181 warning pushed too far down on 390x844 mobile: {box}"
    )


def test_t3_p14_mobile_390x844_cam_presets_dock_front_to_back_with_ghost_xray_on_rear_step_6_1(
    mobile_page: Page,
) -> None:
    jump_to_step_3d(mobile_page, "6-1")
    set_xray_mode_3d(mobile_page, "ghost")
    dock = mobile_page.locator("#camPresetsDock")
    expect(dock).to_be_visible()
    dock.locator('[data-cam-angle="front"]').first.click()
    mobile_page.wait_for_timeout(400)
    dock.locator('[data-cam-angle="back"]').first.click()
    mobile_page.wait_for_timeout(400)
    wait_raf_frames(mobile_page, 3)

    _, _, cz = as_xyz(pick_first(call_studio_debug(mobile_page, "getCameraInfo"), "position", "camPos"))
    assert cz < 0
    assert sample_webgl_canvas(mobile_page)["nonZeroAlpha"] > 250


def test_t3_p15_3d_decal_pass_dz_10_plus_12_funnel_deployment_and_zone_done_sync_to_2d(
    page: Page,
) -> None:
    set_decal_mode_3d(page, "batch_end")
    set_stage_mode_3d(page, "decal_pass")
    select_3d_decal_zone(page, "DZ-10")
    fstats = set_funnel_attack_3d(page, True)
    assert extract_funnel_deployed_count(fstats) == 12
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400

    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    zchk = panel.locator('[data-decal-zone-check="DZ-10"]').first
    set_control_checked(zchk, True)
    assert "DZ-10" in pick_first(call_studio_debug(page, "getState"), "decalZonesDone", default=[])


def test_t3_p16_frame_only_xray_plus_isolate_step_on_combine_step_11_7_non_blank_and_explained(
    page: Page,
) -> None:
    jump_to_step_3d(page, "11-7")
    set_isolate_step_3d(page, True)
    set_xray_mode_3d(page, "frame_only")

    px = sample_webgl_canvas(page, patch_size=180)
    assert px["nonZeroAlpha"] > 200, f"Combine step 11-7 with isolateStep + frame_only rendered blank: {px}"
    bar_txt = (page.locator("#workshopExplainBar").text_content() or "").strip()
    assert len(bar_txt) >= 20


def test_t3_p17_cinema_runner_cuts_false_persists_across_reload_and_packs_into_firestore_notes(
    page: Page,
) -> None:
    start_full_cinema(page)
    set_timeline_runner_cuts(page, False)
    assert call_studio_debug(page, "getState").get("cinemaShowRunnerCuts") is False
    exit_cinema_if_active(page)

    saved_v4 = read_kit_local_storage(page, DEFAULT_KIT_ID)
    assert saved_v4.get("cinemaShowRunnerCuts") is False
    saved_v3 = read_local_storage_state(page, LOCAL_STORAGE_KEY)
    assert saved_v3.get("cinemaShowRunnerCuts") is False

    payload = extract_firestore_session_payload(page, uid="uid_cinema_rc_audit")
    assert_valid_firestore_build_session(payload, expected_uid="uid_cinema_rc_audit")
    m = re.search(r"<!--rx93:(\{.*\})-->\s*$", payload["notes"])
    assert m is not None
    json.loads(m.group(1))

    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)
    assert call_studio_debug(page, "getState").get("cinemaShowRunnerCuts") is False


def test_t3_p18_charging_base_11_1_to_11_4_floor_alignment_with_dblclick_focus_and_gray_cad(
    page: Page,
) -> None:
    jump_to_step_3d(page, "11-3")
    set_step_anim_progress(page, 98)
    set_color_mode_3d(page, "gray_cad")
    double_tap_or_dblclick_canvas(page, is_mobile=False, norm_x=0.5, norm_y=0.55)

    cam = call_studio_debug(page, "getCameraInfo")
    _, ty, _ = as_xyz(pick_first(cam, "target", "pivot"))
    assert ty >= -0.03
    px = sample_webgl_canvas(page, patch_size=180)
    assert px["nonZeroAlpha"] > 350 and px["avgChroma"] < 20.0


def test_t3_p19_runner_search_filter_pe_and_decal_inspect_extras_and_firestore_exclusion(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    search = page.locator("#runnerSearchInput")

    search.fill("PE")
    pe_ctrl = require_contract_selector(page, '[data-runner-inspect="PE_A47"]', "inspect PE_A47").first
    pe_ctrl.scroll_into_view_if_needed()
    pe_ctrl.click()

    search.fill("DECAL")
    dec_ctrl = require_contract_selector(page, '[data-runner-inspect="DECAL"]', "inspect DECAL").first
    dec_ctrl.scroll_into_view_if_needed()
    dec_ctrl.click()

    search.fill("")
    payload = extract_firestore_session_payload(page, uid="uid_search_extras")
    assert_valid_firestore_build_session(payload, expected_uid="uid_search_extras")
    assert "PE_A47" not in payload["completedRunners"]
    assert "DECAL" not in payload["completedRunners"]


def test_t3_p20_sach_2d_orig_ref_modal_cross_check_on_step_1_1_across_step_and_none_decal_modes(
    page: Page,
) -> None:
    set_decal_mode_2d(page, "step")
    sheet = open_step_in_2d_manual(page, "1-1")
    modal = open_orig_ref_modal(page, step_id="1-1")
    assert page.locator("#origRefPageSelect").first.input_value() == "sec1"
    nw = modal.evaluate("(el) => (el.querySelector('#origRefImg') || el.querySelector('img'))?.naturalWidth || 0")
    assert nw > 400
    close_orig_ref_modal(page)

    set_decal_mode_2d(page, "none")
    svg = sheet.locator(".diagram-2d-box svg").first
    expect(svg).to_be_visible()
    assert svg.locator(".svg-decal-callout").count() == 0

    set_decal_mode_2d(page, "step")
    assert sheet.locator(".diagram-2d-box svg .svg-decal-callout").count() >= 1
    open_orig_ref_modal(page, step_id="1-1")
    close_orig_ref_modal(page)


def test_t3_p21_full_cinema_on_rear_step_6_1_with_runner_cuts_on_and_gray_cad_primer(
    page: Page,
) -> None:
    set_color_mode_3d(page, "gray_cad")
    start_cinema_on_current_step(page, "6-1")

    st = call_studio_debug(page, "getState")
    sprue = call_studio_debug(page, "getSprueStats")
    assert st.get("colorMode") == "gray_cad"
    assert st.get("cinemaShowRunnerCuts") is True
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is True
    px = sample_webgl_canvas(page)
    assert px["nonZeroAlpha"] > 350
    exit_cinema_if_active(page)


def test_t3_p22_btn_next_step_auto_completes_11_5_retiring_e1_e2_e5_while_keeping_inspected_empty(
    page: Page,
) -> None:
    jump_to_step_3d(page, "11-5")
    page.locator("#btnNextStep").click()
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "11-6"
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"1\s*/\s*96"))

    saved_v4 = read_kit_local_storage(page, DEFAULT_KIT_ID)
    assert "11-5" in saved_v4.get("completedSteps", [])
    assert saved_v4.get("inspectedRunners", []) == []
    saved_v3 = read_local_storage_state(page, LOCAL_STORAGE_KEY)
    assert "11-5" in saved_v3.get("completedSteps", [])

    switch_main_tab(page, "runners")
    for rcode in ("E1", "E2"):
        badge = require_contract_selector(
            page,
            f'.runner-insp-card[data-runner-card="{rcode}"] [data-runner-retired-badge]',
            f"Retired badge {rcode}",
        ).first
        expect(badge).to_be_visible()
    assert get_page_errors(page) == []


# ===========================================================================
# Round 6 Cross-Feature Pairwise Interactions (p23..p29)
# ===========================================================================

def test_t3_p23_theme_light_dark_sync_across_sach_2d_svg_and_kho_vi_zero_white_slabs(
    page: Page,
) -> None:
    assert get_theme(page) == "light"
    set_theme(page, "dark")
    assert page.evaluate("(k) => localStorage.getItem(k)", THEME_STORAGE_KEY) == "dark"

    open_step_in_2d_manual(page, "1-1")
    assert_no_glaring_white_in_dark_mode(
        page, selectors=("#tab-2d", ".pdf-sheet", ".diagram-2d-box"), max_luminance=0.25
    )
    assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-1-1 .diagram-2d-box svg", max_luminance=0.25)

    switch_main_tab(page, "runners")
    assert_no_glaring_white_in_dark_mode(
        page, selectors=("#tab-runners", ".runner-insp-card", ".runner-card-visual"), max_luminance=0.28
    )

    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)
    assert get_theme(page) == "dark"
    set_theme(page, "light")
    assert get_theme(page) == "light"


def test_t3_p24_kit_switcher_rx93_to_rx78_localstorage_isolation_and_3d_2d_runners_refresh(
    page: Page, base_url: str
) -> None:
    _, _, raw_idx = http_fetch(base_url, "/kits/index.json")
    kit_meta = {k["id"]: k for k in json.loads(raw_idx.decode("utf-8"))["kits"]}
    exp_rx78_steps = int(kit_meta[KIT2_ID]["totalSteps"])
    exp_rx78_cards = int(kit_meta[KIT2_ID]["totalRunners"]) + int(kit_meta[KIT2_ID].get("totalAccessories", 1))

    # Pre-switch RX-93 live 3D GLB baseline
    info0 = wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)
    assert info0.get("upgradedFromGLB") is True
    assert info0.get("coveredPartCodesCount") == 508
    assert info0.get("emptyPartGroups") == 0
    jump_to_step_3d(page, "2-9")
    page.locator("#chkStepCompleted").click()
    px0 = sample_webgl_canvas(page, patch_size=400)
    assert px0["hasWebGL2"] is True and px0["nonZeroAlpha"] > 350, px0
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert g0 > 0

    # Switch to non-GLB RX-78: strictly verify Contract §3 2D-Only, stale-buffer purge, 2D & Kho Vỉ refresh
    switch_kit_via_switcher(page, KIT2_ID)
    assert get_kit_info(page).get("id") == KIT2_ID
    assert re.search(rf"0\s*/\s*{exp_rx78_steps}", page.locator("#kpiDoneSteps").text_content() or "")
    assert "RX-93" not in (page.locator("#workshopTopBar").text_content() or "")
    _assert_non_glb_2d_only_contract(page, KIT2_ID, _NON_GLB_2D_ONLY_TOKENS[KIT2_ID])

    switch_main_tab(page, "2d")
    assert page.locator('[id^="pdf2d-step-"]').count() == exp_rx78_steps
    switch_main_tab(page, "runners")
    assert page.locator(".runner-insp-card[data-runner-card]").count() == exp_rx78_cards
    page.locator('[data-runner-inspect="SB-13"]').first.click()

    # Round-trip return to GLB-backed RX-93: full 3D GLB recovery, memory bound & localStorage isolation
    switch_kit_via_switcher(page, DEFAULT_KIT_ID)
    info1 = wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)
    assert info1.get("upgradedFromGLB") is True
    assert info1.get("coveredPartCodesCount") == 508
    assert info1.get("emptyPartGroups") == 0
    switch_main_tab(page, "3d")
    wait_raf_frames(page, 2)
    expect(page.locator("#webglStatusOverlay")).to_be_hidden()
    px_back = sample_webgl_canvas(page, patch_size=400)
    assert px_back["hasWebGL2"] is True and px_back["nonZeroAlpha"] > 350, (
        f"Expected live RX-93 3D WebGL2 render after RX-78 round-trip, got {px_back}"
    )

    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 45, f"WebGL geometries leaked +{g1 - g0} across RX-93 -> RX-78 -> RX-93 switcher round-trip"
    assert "2-9" in read_kit_local_storage(page, DEFAULT_KIT_ID).get("completedSteps", [])
    assert "SB-13" in read_kit_local_storage(page, KIT2_ID).get("inspectedRunners", [])
    assert "SB-13" not in read_kit_local_storage(page, DEFAULT_KIT_ID).get("inspectedRunners", [])
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


def test_t3_p25_collapsible_steps_drawer_plus_xuong_3d_hud_zero_overlap_at_1440x900(
    page: Page,
) -> None:
    assert is_steps_drawer_open(page) is False
    assert_zero_hud_overlaps(page, "p25 collapsed drawer")

    ensure_steps_drawer_open(page)
    dbox = page.locator("#stepsDrawer").first.bounding_box()
    assert dbox is not None and dbox["width"] >= 300
    assert_zero_hud_overlaps(page, "p25 expanded drawer")

    truncated = page.evaluate(
        """() => {
            const groups = Array.from(document.querySelectorAll('#stepsDrawer details.drawer-section-group'));
            const prevStates = groups.map(d => d.open);
            try {
                groups.forEach(d => { d.open = true; });
                return Array.from(document.querySelectorAll('#stepsDrawer .drawer-step-title'))
                    .filter(el => el.offsetWidth > 0 && el.scrollWidth > el.clientWidth + 2)
                    .map(el => el.textContent?.trim());
            } finally {
                groups.forEach((d, idx) => { d.open = prevStates[idx]; });
            }
        }"""
    )
    assert truncated == [], f"Truncated drawer step titles found: {truncated[:5]}"

    ensure_steps_drawer_closed(page)
    jump_to_step_3d(page, "6-1")
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "6-1"


def test_t3_p26_studio_timeline_bar_full_cinema_plus_dark_theme_and_runner_cuts(page: Page) -> None:
    set_theme(page, "dark")
    assert_zero_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))

    start_full_cinema(page)
    assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is True
    assert_zero_hud_overlaps(page, "p26 dark mode full cinema")

    cycle_timeline_speed(page)
    set_timeline_runner_cuts(page, False)
    assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is False
    set_timeline_runner_cuts(page, True)

    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 35
    exit_cinema_if_active(page)
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 350


def test_t3_p27_sach_2d_single_decal_control_plus_orig_ref_modal_scan_cross_check(
    page: Page,
) -> None:
    sheet = open_step_in_2d_manual(page, "1-1")
    assert sheet.locator(".step2d-part-tray").count() == 1
    assert sheet.locator(".step2d-supply-strip, [data-video-step]").count() == 0
    assert "+Hộp" not in (sheet.text_content() or "")

    for mode in ("step", "none", "batch_end"):
        set_decal_mode_2d(page, mode)

    open_orig_ref_modal(page, step_id="1-1")
    assert page.locator("#origRefPageSelect").first.input_value() == "sec1"
    page.locator("#btnOrigRefNext").first.click()
    page.locator("#btnOrigRefPrev").first.click()
    assert page.locator("#origRefPageSelect").first.input_value() == "sec1"
    zoom = page.locator("#origRefZoomRange").first
    zoom.fill(zoom.get_attribute("max") or "200")
    zoom.dispatch_event("input")
    close_orig_ref_modal(page)
    assert get_page_errors(page) == []


def test_t3_p28_kho_vi_multi_kit_search_sb13_facore_h1_plus_quick_filter_chips(
    page: Page, base_url: str
) -> None:
    for kit_id, runner_code in (
        (KIT2_ID, "SB-13"),
        ("koto-fa001-stylet-xf3", "FA-CORE"),
        ("mnq-xh05-aobing", "H1"),
    ):
        open_kit_workshop(page, base_url, kit_id)
        switch_main_tab(page, "runners")
        assert page.locator("#runnerPhaseFilter").count() == 0
        assert page.locator(".runner-crop-overlay").count() == 0

        keys = get_runner_quick_filter_keys(page)
        non_all = [k for k in keys if k != "all"]
        if non_all:
            set_runner_quick_filter(page, non_all[0])
            set_runner_quick_filter(page, "all")

        search = page.locator("#runnerSearchInput").first
        search.fill(runner_code)
        wait_raf_frames(page, 2)
        expect(page.locator(f'.runner-insp-card[data-runner-card="{runner_code}"]')).to_be_visible()
        search.fill("")
        assert_zero_text_over_image(page, ".runner-insp-card[data-runner-card]")


def test_t3_p29_hangar_search_brand_filter_plus_vao_xuong_deep_link_and_back_hangar(
    page: Page, base_url: str
) -> None:
    open_hangar_catalog(page, base_url)
    page.locator("#hangarSearchInput").first.fill("RX-78")
    bandai = page.locator(
        '#hangarBrandFilters [data-brand-filter="Bandai"], #hangarBrandFilters [data-brand-filter="bandai"]'
    ).first
    if bandai.count() > 0:
        bandai.click()

    rx78_card = page.locator(f'.hangar-kit-card[data-kit-id="{KIT2_ID}"]').first
    expect(rx78_card).to_be_visible()
    expect(rx78_card.locator(".hangar-mode-tag.is-2d-only")).to_be_visible()

    enter_kit_from_hangar(page, KIT2_ID)
    assert f"/kit/{KIT2_ID}" in page.url

    # Strict Contract §3 2D-Only entry, stale-buffer purge & default #tab-2d verification
    _assert_non_glb_2d_only_contract(
        page,
        KIT2_ID,
        _NON_GLB_2D_ONLY_TOKENS[KIT2_ID],
        expect_default_2d_tab=True,
        verify_3d_notice=False,
    )

    # Complete Step 1-1 directly inside Sách 2D and verify KPI + localStorage isolation
    chk_2d = page.locator('article.pdf-sheet[data-step-id="1-1"] [data-book-step-done="1-1"]').first
    chk_2d.scroll_into_view_if_needed()
    set_control_checked(chk_2d, True)
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"1\s*/\s*24"))
    assert "1-1" in read_kit_local_storage(page, KIT2_ID).get("completedSteps", [])
    rx93_raw = page.evaluate("(k) => localStorage.getItem(k)", kit_storage_key(DEFAULT_KIT_ID))
    if rx93_raw is not None:
        rx93_saved = json.loads(rx93_raw)
        assert rx93_saved.get("completedSteps", []) == [], f"RX-78 progress bled into RX-93: {rx93_saved}"

    # Verify honest 2D-Only banner on [data-tab="3d"] AND synced #chkStepCompleted inside #studioInspector
    _assert_non_glb_3d_notice(page, KIT2_ID)
    expect(page.locator("#chkStepCompleted")).to_be_checked()

    page.locator("#btnBackHangar").first.click()
    wait_hangar_ready(page)
    page.locator("#hangarSearchInput").first.fill("")
    all_brand = page.locator('#hangarBrandFilters [data-brand-filter="all"]').first
    if all_brand.count() > 0:
        all_brand.click()

    card_txt = page.locator(f'.hangar-kit-card[data-kit-id="{KIT2_ID}"]').first.text_content() or ""
    assert re.search(r"(1\s*/\s*24|4\s*%)", card_txt), (
        f"Expected RX-78 Hangar progress bar to reflect 1 / 24 after returning, got {card_txt!r}"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# Round 7 Cross-Feature Pairwise Interactions (`test_t3_p30_*` .. `test_t3_p35_*`)
# ===========================================================================



@pytest.mark.tier3
def test_t3_p30_r7_shoulder_3_12_three_substep_scrubber_times_callout_safe_area_and_ping_pills_at_1280_and_1440(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    expected_312 = set(gt["step_part_codes"]["3-12"])
    wait_for_glb_upgrade(page)
    set_part_labels_3d(page, True)
    jump_to_step_3d(page, "3-12")

    try:
        for vp in ({"width": 1280, "height": 720}, {"width": 1440, "height": 900}):
            page.set_viewport_size(vp)
            wait_raf_frames(page, 3)
            sigs = {}
            for pct in (42, 68, 90, 100):
                pause_and_scrub_3d(page, pct)
                sigs[pct] = capture_webgl_grid_signature(page, stride=3)
                assert_r7_callout_and_hud_integrity(
                    page,
                    context_label=f"p30 3-12 {vp['width']}x{vp['height']} pct={pct}",
                    expected_codes=expected_312,
                    max_area_px2=0.5,
                )
            assert compute_webgl_grid_delta(sigs[42], sigs[68])["changedPixels"] >= 10
            assert compute_webgl_grid_delta(sigs[68], sigs[90])["changedPixels"] >= 10
            assert compute_webgl_grid_delta(sigs[90], sigs[100])["changedPixels"] >= 10

            # Click a previously-dead right-panel part pill (`A5:8`) at seated t=100
            base_sig = capture_webgl_grid_signature(page, stride=3)
            pill = page.locator('#stepRunnersBreakdown [data-ping-part="A5:8"]').first
            pill.scroll_into_view_if_needed()
            pill.click()
            wait_raf_frames(page, 2)
            pulse_1 = capture_webgl_grid_signature(page, stride=3)
            page.wait_for_timeout(60)
            wait_raf_frames(page, 1)
            pulse_2 = capture_webgl_grid_signature(page, stride=3)
            assert max(
                compute_webgl_grid_delta(base_sig, pulse_1)["changedPixels"],
                compute_webgl_grid_delta(base_sig, pulse_2)["changedPixels"],
            ) > 0
            assert_r7_callout_and_hud_integrity(
                page,
                context_label=f"p30 3-12 {vp['width']}x{vp['height']} post-ping",
                expected_codes=expected_312,
                max_area_px2=0.5,
            )
    finally:
        page.set_viewport_size({"width": 1440, "height": 900})
        pause_and_scrub_3d(page, 100)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_p31_r7_sach2d_bp_callout_parity_and_3_15_zero_part_combine_times_light_dark_theme_and_zoom_modal(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    expected_312 = set(gt["step_part_codes"]["3-12"])

    try:
        for theme_name in ("light", "dark"):
            set_theme(page, theme_name)
            bp_312 = inspect_2d_step_blueprint(page, "3-12")
            assert set(bp_312["codes"]) == expected_312
            assert bp_312["labelOverlaps"] == []

            if theme_name == "dark":
                assert_no_glaring_white_in_dark_mode(
                    page, selectors=("#tab-2d", "#pdf2d-step-3-12", "#pdf2d-step-3-12 .diagram-2d-box"), max_luminance=0.25
                )
                assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-3-12 .diagram-2d-box svg", max_luminance=0.25)

            # Verify #svg2DZoomModal on 3-12 in both themes
            box_312 = require_contract_selector(page, "#pdf2d-step-3-12 .diagram-2d-box", "p31 3-12 box").first
            box_312.scroll_into_view_if_needed()
            box_312.click()
            wait_raf_frames(page, 2)
            expect(page.locator("#svg2DZoomModal").first).to_be_visible()
            zoom_codes = page.evaluate(
                """() => Array.from(document.querySelectorAll('#svg2DZoomModal svg g.bp-callout'))
                    .map(g => (g.getAttribute('data-part-code') || '').trim())"""
            )
            assert set(zoom_codes) == expected_312
            close_zoom_modal(page, "svg2DZoomModal")

            # Verify 0-part combine 3-15 has 0 phantom .bp-callout in both themes
            bp_315 = inspect_2d_step_blueprint(page, "3-15")
            assert bp_315["calloutCount"] == 0 and bp_315["codes"] == []
            assert bp_315["hasDockingCue"] is True
    finally:
        close_zoom_modal(page, "svg2DZoomModal")
        set_theme(page, "light")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_p32_r7_ghost_and_frame_only_xray_times_gray_cad_verified_on_restored_steps_4_5_6_2_11_1_isolated(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        for sid in ("4-5", "6-2", "11-1"):
            jump_to_step_3d(page, sid)
            set_isolate_step_3d(page, True)
            pause_and_scrub_3d(page, 100)
            audit = get_step_audit(page, sid)
            assert audit.get("missingPartCodes") == [] and audit.get("emptyGroupCount") == 0

            set_color_mode_3d(page, "verified")
            set_xray_mode_3d(page, "off")
            sig_ver_off = capture_webgl_grid_signature(page, stride=4)

            set_color_mode_3d(page, "gray_cad")
            set_xray_mode_3d(page, "ghost")
            sig_cad_ghost = capture_webgl_grid_signature(page, stride=4)

            set_xray_mode_3d(page, "frame_only")
            sig_cad_frame = capture_webgl_grid_signature(page, stride=4)

            assert sig_ver_off["nonZeroAlpha"] > 120
            assert sig_cad_ghost["nonZeroAlpha"] > 100
            assert sig_cad_frame["nonZeroAlpha"] > 80
            assert compute_webgl_grid_delta(sig_ver_off, sig_cad_ghost)["changedPixels"] >= 10
    finally:
        set_isolate_step_3d(page, False)
        set_xray_mode_3d(page, "off")
        set_color_mode_3d(page, "verified")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_p33_r7_twelve_fin_funnel_c_fold_attack_and_11_7_clip_hiding_times_ghost_xray_and_dz10_decal_pass(
    page: Page,
) -> None:
    wait_for_glb_upgrade(page)
    try:
        # First verify 11-7 storage clips hide on funnelAttack while ghost X-Ray is enabled
        jump_to_step_3d(page, "11-7")
        set_isolate_step_3d(page, True)
        set_xray_mode_3d(page, "ghost")
        set_funnel_attack_3d(page, False)
        pause_and_scrub_3d(page, 100)
        sig_clips_stowed = capture_webgl_grid_signature(page, stride=3)
        assert sig_clips_stowed["upperHalfNonZeroAlpha"] > 20

        f_attack = set_funnel_attack_3d(page, True)
        assert extract_funnel_deployed_count(f_attack) == 12
        sig_clips_hidden = capture_webgl_grid_signature(page, stride=3)
        assert compute_webgl_grid_delta(sig_clips_stowed, sig_clips_hidden)["changedPixels"] >= 12
        set_isolate_step_3d(page, False)

        # Enter decal_pass DZ-10 (24 Fin Funnel decals) with ghost X-Ray and verify 44/44 decals & 0 overlap
        set_funnel_attack_3d(page, False)
        set_decal_mode_3d(page, "batch_end")
        set_stage_mode_3d(page, "decal_pass")
        select_3d_decal_zone(page, "DZ-10")
        wait_camera_settled(page)

        dstats = call_studio_debug(page, "getDecalStats")
        assert decal_visible_count(dstats) == 44
        px = sample_webgl_canvas(page, patch_size=460)
        assert px["nonZeroAlpha"] > 300
        assert_zero_hud_overlaps(page, context_label="p33 DZ-10 ghost decal_pass")
    finally:
        set_funnel_attack_3d(page, False)
        set_isolate_step_3d(page, False)
        set_xray_mode_3d(page, "off")
        set_stage_mode_3d(page, "assemble")
        set_decal_mode_3d(page, "step")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_p34_r7_glb_508_tuple_model_and_memory_stats_times_four_kit_switcher_roundtrip_zero_leak_reupgrade(
    page: Page,
) -> None:
    info0 = wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)
    assert info0.get("upgradedFromGLB") is True
    assert info0.get("coveredPartCodesCount") == 508
    assert info0.get("emptyPartGroups") == 0
    px0 = sample_webgl_canvas(page, patch_size=400)
    assert px0["hasWebGL2"] is True and px0["nonZeroAlpha"] > 250, px0
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert g0 > 0, f"Expected positive initial WebGL geometries, got {g0}"

    try:
        for alt_kit in (KIT2_ID, "mnq-xh05-aobing", "snaa-yr04-lancelot"):
            switch_kit_via_switcher(page, alt_kit)
            _assert_non_glb_2d_only_contract(page, alt_kit, _NON_GLB_2D_ONLY_TOKENS[alt_kit])
    finally:
        switch_kit_via_switcher(page, DEFAULT_KIT_ID)

    info1 = wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)
    assert info1.get("upgradedFromGLB") is True
    assert info1.get("emptyPartGroups") == 0
    assert info1.get("coveredPartCodesCount") == 508
    assert extract_covered_physical_steps_count(info1) == 90
    assert info1.get("phantomSteps") == []
    audit_312 = get_step_audit(page, "3-12")
    assert audit_312.get("missingPartCodes") == [] and sorted(audit_312.get("subOrdersPresent") or []) == [1, 2, 3]

    switch_main_tab(page, "3d")
    wait_raf_frames(page, 2)
    expect(page.locator("#webglStatusOverlay")).to_be_hidden()
    px_back = sample_webgl_canvas(page, patch_size=400)
    assert px_back["hasWebGL2"] is True and px_back["nonZeroAlpha"] > 250, (
        f"Expected live RX-93 3D WebGL2 render after 4-kit switcher roundtrip, got {px_back}"
    )

    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 40, f"WebGL geometries leaked +{g1 - g0} across 4-kit switcher roundtrip"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_p35_r7_sprue_runner_100_percent_parity_on_3_12_and_6_7_times_timeline_runner_cuts_and_full_scope(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page)

    try:
        for sid in ("3-12", "6-7"):
            exp_runners = gt["step_plastic_runners"][sid]
            jump_to_step_3d(page, sid)
            set_timeline_runner_cuts(page, True)
            pause_and_scrub_3d(page, 10)

            sprue_on = call_studio_debug(page, "getSprueStats")
            assert bool(pick_first(sprue_on, "visible", "sprueVisible")) is True
            assert int(pick_first(sprue_on, "runnerCount", "runners", default=0)) == len(exp_runners)
            audit = get_step_audit(page, sid)
            assert set(audit.get("sprueRunnerCodes") or []) == exp_runners

            # Toggling #btnTimelineRunnerCuts OFF hides the 3D sprue rack during nip phase
            set_timeline_runner_cuts(page, False)
            wait_raf_frames(page, 2)
            sprue_off = call_studio_debug(page, "getSprueStats")
            assert bool(pick_first(sprue_off, "visible", "sprueVisible")) is False
            set_timeline_runner_cuts(page, True)

        # Activate full playback scope briefly on 3-12 with runner cuts ON and verify 0px² HUD overlap
        jump_to_step_3d(page, "3-12")
        set_timeline_playback_scope(page, "full")
        toggle_timeline_play(page, True)
        page.wait_for_timeout(180)
        assert_zero_hud_overlaps(page, context_label="p35 full scope runner cuts playing")
    finally:
        toggle_timeline_play(page, False)
        set_timeline_playback_scope(page, "step")
        set_timeline_runner_cuts(page, True)
        pause_and_scrub_3d(page, 100)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []
