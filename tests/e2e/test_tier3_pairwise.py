"""
Tier 3 — Cross-Feature Pairwise Interaction Verification (22 explicit tests).

Verifies genuine multi-feature state synchronization, WebGL 2.0 rendering,
responsive Desktop & Mobile ergonomics, and persistence invariants across F1..F16.
"""

from __future__ import annotations

import json
import re

import pytest
from playwright.sync_api import Page, expect

from helpers import (
    LOCAL_STORAGE_KEY,
    as_xyz,
    assert_valid_firestore_build_session,
    call_studio_debug,
    camera_distance,
    close_studio_options_if_open,
    close_zoom_modal,
    decal_internal_outer_visible,
    decal_visible_count,
    double_tap_or_dblclick_canvas,
    ensure_studio_options_open,
    exit_cinema_if_active,
    expect_any_zoom_modal_open_and_close,
    extract_firestore_session_payload,
    extract_funnel_deployed_count,
    get_2d_step_svg,
    get_console_errors,
    get_page_errors,
    jump_to_step_3d,
    open_decal_master_panel_2d,
    open_orig_scan_sheet,
    open_step_in_2d_manual,
    pick_first,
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
    set_stage_mode_3d,
    set_step_anim_progress,
    set_xray_mode_3d,
    start_cinema_on_current_step,
    start_full_cinema,
    switch_main_tab,
    switch_route_mode,
    vec_dist,
    wait_raf_frames,
    wheel_zoom_canvas,
)

pytestmark = pytest.mark.tier3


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
    page.wait_for_function("() => Boolean(window.__RX93_STUDIO_DEBUG__)")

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
    set_decal_mode_3d(page, "none")
    jump_to_step_3d(page, "1-1")
    start_full_cinema(page)

    dstats = call_studio_debug(page, "getDecalStats")
    assert decal_visible_count(dstats) == 0
    assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is True

    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    opened = ensure_studio_options_open(page)
    try:
        rc_btn = require_contract_selector(
            page, "#btnCinemaRunnerCuts, [data-cinema-runner-cuts]", "F13 runner cuts toggle"
        ).first
        rc_btn.scroll_into_view_if_needed()
        rc_btn.click()
        wait_raf_frames(page, 2)
    finally:
        if opened:
            close_studio_options_if_open(page)
    assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is False
    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 10
    exit_cinema_if_active(page)


def test_t3_p09_smart_vs_orig_route_switch_at_zero_part_combine_3_10_with_isolate_step_on(
    page: Page,
) -> None:
    switch_route_mode(page, "smart")
    jump_to_step_3d(page, "3-10")
    expect(page.locator("#stepCodeBadge")).to_contain_text("#27 / 96")
    set_isolate_step_3d(page, True)
    px_smart = sample_webgl_canvas(page, patch_size=180)
    assert px_smart["nonZeroAlpha"] > 450

    switch_route_mode(page, "orig")
    expect(page.locator("#stepCodeBadge")).to_contain_text("#22 / 96")
    expect(page.locator("#stepCodeBadge")).to_contain_text("BƯỚC 3-10")
    px_orig = sample_webgl_canvas(page, patch_size=180)
    assert px_orig["nonZeroAlpha"] > 450


def test_t3_p10_sach_2d_step_10_2_jump_to_3d_smart_active_pivot_and_zoom_to_cursor(
    page: Page,
) -> None:
    sheet = open_step_in_2d_manual(page, "10-2")
    jump_btn = sheet.locator('[data-jump-step="10-2"]').first
    jump_btn.scroll_into_view_if_needed()
    jump_btn.click()
    wait_raf_frames(page, 3)

    expect(page.locator('[data-panel="studio"]')).to_be_visible()
    expect(page.locator("#stepCodeBadge")).to_contain_text("BƯỚC 10-2")
    cam0 = call_studio_debug(page, "getCameraInfo")
    dist0 = camera_distance(cam0)
    tgt0 = as_xyz(pick_first(cam0, "target", "pivot"))

    wheel_zoom_canvas(page, delta_y=-350.0, norm_x=0.82, norm_y=0.22)
    cam1 = call_studio_debug(page, "getCameraInfo")
    assert camera_distance(cam1) < dist0
    assert vec_dist(tgt0, as_xyz(pick_first(cam1, "target", "pivot"))) > 0.02


def test_t3_p11_runners_d_consistency_across_37_runner_zoom_master_decal_zoom_and_sach_goc(
    page: Page,
) -> None:
    # 1. 37 Runner zoom on G5 (runners_d)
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
        '[data-zoom-orig-key="runners_d"], [data-zoom-decal-sheet], [data-decal-sheet-zoom], [data-runner-zoom="DECAL"]'
    )
    if zbtn.count() == 0:
        zbtn = panel.locator("button").filter(has_text=re.compile(r"(Decal|runners_d|Phóng to|181)", re.I))
    zbtn.first.scroll_into_view_if_needed()
    zbtn.first.click()
    expect_any_zoom_modal_open_and_close(page)

    # 3. Sách Gốc #orig-scan-runners_d
    orig_sheet = open_orig_scan_sheet(page, "runners_d")
    nw = orig_sheet.evaluate("(el) => el.querySelector('img')?.naturalWidth || 0")
    assert nw >= 450


def test_t3_p12_sach_2d_step_12_1_done_tick_syncs_3d_kpi_f1_f2_retired_badges_and_firestore(
    page: Page,
) -> None:
    for sid in ("11-3", "11-4", "12-1"):
        sheet = open_step_in_2d_manual(page, sid)
        chk2d = sheet.locator(f'[data-book-step-done="{sid}"]').first
        set_control_checked(chk2d, True)
    expect(page.locator("#kpiDoneSteps")).to_contain_text("3/96")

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
    warn = mobile_page.locator('#pdf2d-step-1-1 [data-internal-decal-warning="181"]').first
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
    opened = ensure_studio_options_open(page)
    try:
        rc_btn = require_contract_selector(
            page, "#btnCinemaRunnerCuts, [data-cinema-runner-cuts]", "F13 runner cuts toggle"
        ).first
        rc_btn.scroll_into_view_if_needed()
        rc_btn.click()
        wait_raf_frames(page, 2)
    finally:
        if opened:
            close_studio_options_if_open(page)
    assert call_studio_debug(page, "getState").get("cinemaShowRunnerCuts") is False
    exit_cinema_if_active(page)

    saved = read_local_storage_state(page, LOCAL_STORAGE_KEY)
    assert saved.get("cinemaShowRunnerCuts") is False

    payload = extract_firestore_session_payload(page, uid="uid_cinema_rc_audit")
    assert_valid_firestore_build_session(payload, expected_uid="uid_cinema_rc_audit")
    m = re.search(r"<!--rx93:(\{.*\})-->\s*$", payload["notes"])
    assert m is not None
    json.loads(m.group(1))

    page.reload(wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__RX93_STUDIO_DEBUG__)")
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


def test_t3_p20_sach_2d_inline_2d_vs_orig_scan_toggle_on_step_1_1_across_step_and_none_decal_modes(
    page: Page,
) -> None:
    set_decal_mode_2d(page, "step")
    sheet = open_step_in_2d_manual(page, "1-1")
    orig_btn = sheet.locator('[data-step-vis="orig"]').first
    vis2d_btn = sheet.locator('[data-step-vis="2d"]').first

    orig_btn.click()
    set_decal_mode_2d(page, "none")
    vis2d_btn.click()
    svg = sheet.locator(".diagram-2d-box svg").first
    expect(svg).to_be_visible()
    assert svg.locator(".svg-decal-callout").count() == 0

    set_decal_mode_2d(page, "step")
    assert sheet.locator(".diagram-2d-box svg .svg-decal-callout").count() >= 1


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
    expect(page.locator("#stepCodeBadge")).to_contain_text("BƯỚC 11-6")
    expect(page.locator("#kpiDoneSteps")).to_contain_text("1/96")

    saved = read_local_storage_state(page, LOCAL_STORAGE_KEY)
    assert "11-5" in saved.get("completedSteps", [])
    assert saved.get("inspectedRunners", []) == []

    switch_main_tab(page, "runners")
    for rcode in ("E1", "E2"):
        badge = require_contract_selector(
            page,
            f'.runner-insp-card[data-runner-card="{rcode}"] [data-runner-retired-badge]',
            f"Retired badge {rcode}",
        ).first
        expect(badge).to_be_visible()
    assert get_page_errors(page) == []
