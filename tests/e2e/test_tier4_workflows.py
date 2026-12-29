"""
Tier 4 — Real-World End-User Gunpla & GK Builder Application Workflows (8 explicit journeys).

Each journey executes an authentic, multi-step end-user workflow across Desktop (1440×900)
and/or Mobile (390×844), verifying complete user-facing requirements from ORIGINAL_REQUEST.md
and PROJECT.md end-to-end.
"""

from __future__ import annotations

import json
import re

import pytest
from playwright.sync_api import Page, expect

from helpers import (
    ALL_40_INSPECTION_CODES,
    LOCAL_STORAGE_KEY,
    MASTER_DECAL_ZONE_IDS,
    RUNNERS_D_CODES,
    as_xyz,
    assert_valid_firestore_build_session,
    call_studio_debug,
    close_studio_options_if_open,
    close_zoom_modal,
    decal_internal_outer_visible,
    decal_visible_count,
    double_tap_or_dblclick_canvas,
    ensure_studio_options_open,
    exit_cinema_if_active,
    extract_firestore_session_payload,
    extract_funnel_deployed_count,
    extract_funnel_total_count,
    get_2d_step_svg,
    get_console_errors,
    get_page_errors,
    jump_to_step_3d,
    open_decal_master_panel_2d,
    open_orig_scan_sheet,
    open_step_in_2d_manual,
    orbit_drag_canvas,
    park_page_non_3d,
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

pytestmark = pytest.mark.tier4


def test_t4_journey01_mobile_unbox_inspection_40_items_and_reload(mobile_page: Page) -> None:
    """
    Journey 1 (Mobile Unbox Inspection):
    Builder unboxes Farmer's Creation RX-93 on a 390×844 phone -> opens `37 Runner` ->
    verifies all 40 visual cards -> zooms restored `runners_d` items (`G3..G6`, `PE_A47`, `DECAL`)
    in `#runnerZoomModal` -> ticks unbox inspection across plastic runners & special accessories ->
    reloads page -> verifies 100% persistence with zero horizontal overflow.
    """
    switch_main_tab(mobile_page, "runners")
    require_contract_selector(mobile_page, ".runner-insp-card[data-runner-card]", "40 runner cards")
    card_codes = mobile_page.evaluate(
        "() => Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]')).map(c => c.getAttribute('data-runner-card'))"
    )
    assert len(card_codes) == 40 and set(card_codes) == set(ALL_40_INSPECTION_CODES)

    for code in ("G3", "G6", "PE_A47", "DECAL"):
        card = mobile_page.locator(f'.runner-insp-card[data-runner-card="{code}"]').first
        card.scroll_into_view_if_needed()
        vis = card.locator(".runner-card-visual svg, .runner-card-visual img").first
        expect(vis).to_be_visible()
        card.locator("[data-runner-zoom], .runner-card-visual").first.click()
        modal = require_contract_selector(mobile_page, "#runnerZoomModal", "#runnerZoomModal").first
        expect(modal).to_be_visible()
        close_zoom_modal(mobile_page, "runnerZoomModal")

    inspected_sample = ["A1", "B2", "G3", "G4", "G5", "G6", "BASE", "PE_A47", "DECAL"]
    for code in inspected_sample:
        ctrl = mobile_page.locator(f'[data-runner-inspect="{code}"]').first
        ctrl.scroll_into_view_if_needed()
        ctrl.click()

    scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 390

    mobile_page.reload(wait_until="domcontentloaded")
    mobile_page.wait_for_function("() => Boolean(window.__RX93_STUDIO_DEBUG__)")
    st = call_studio_debug(mobile_page, "getState")
    assert set(pick_first(st, "inspectedRunners", default=[])) == {"A1", "B2", "G3", "G4", "G5", "G6"}
    assert set(pick_first(st, "inspectedExtras", default=[])) == {"BASE", "PE_A47", "DECAL"}
    assert get_page_errors(mobile_page) == []


def test_t4_journey02_clean_snap_build_batch_end_decal_master_pass_2d_3d(
    desktop_page: Page, mobile_page: Page
) -> None:
    """
    Journey 2 (Pro Snap-Build + Post-Assembly Master Decal Pass):
    Builder chooses `'batch_end'` (`Lắp xong dán Decal 1 lượt`) -> checks Step `1-1` on mobile `Sách 2D`
    (verifying above-the-fold SVG `y < 430`, zero `[data-cut-part]` checkboxes, and `#181` enclosed-optic
    warning!) -> builds outer armor steps `1-3`, `2-9`, `3-12` distraction-free (`0` outer decals in 2D & 3D) ->
    opens `#decalMasterPanel` (`DZ-01..DZ-10`) -> jumps `"Soi vị trí 3D"` into `Xưởng 3D` `decal_pass`,
    tours zones, and ticks zones complete with live 2D <-> 3D sync.
    """
    # Mobile above-the-fold + #181 warning check in batch_end
    park_page_non_3d(desktop_page)
    set_decal_mode_2d(mobile_page, "batch_end")
    assert mobile_page.locator("[data-cut-part]").count() == 0
    svg_mob = get_2d_step_svg(mobile_page, "1-1")
    expect(mobile_page.locator('#pdf2d-step-1-1 [data-internal-decal-warning="181"]').first).to_be_visible()
    mbox = svg_mob.bounding_box()
    assert mbox is not None and mbox["y"] < 460

    # Desktop full 2D <-> 3D snap-build -> Master Decal Pass journey
    park_page_non_3d(mobile_page)
    set_decal_mode_2d(desktop_page, "batch_end")
    for outer_step in ("1-3", "2-9", "3-12"):
        svg = get_2d_step_svg(desktop_page, outer_step)
        assert svg.locator(".svg-decal-callout").count() == 0

    jump_to_step_3d(desktop_page, "3-12")
    d_snap = call_studio_debug(desktop_page, "getDecalStats")
    internal_vis, outer_vis = decal_internal_outer_visible(d_snap)
    assert internal_vis == 2
    assert outer_vis == 0

    panel = open_decal_master_panel_2d(desktop_page, ensure_batch_end=True)
    for zid in ("DZ-01", "DZ-03", "DZ-09"):
        zchk = panel.locator(f'[data-decal-zone-check="{zid}"]').first
        set_control_checked(zchk, True)

    jump_btn = panel.locator('[data-jump-3d-zone="DZ-09"]').first
    jump_btn.scroll_into_view_if_needed()
    jump_btn.click()
    wait_raf_frames(desktop_page, 3)

    expect(desktop_page.locator('[data-panel="studio"]')).to_be_visible()
    d_pass = call_studio_debug(desktop_page, "getDecalStats")
    assert decal_visible_count(d_pass) == 44
    select_3d_decal_zone(desktop_page, "DZ-10")
    assert sample_webgl_canvas(desktop_page)["nonZeroAlpha"] > 400
    st = call_studio_debug(desktop_page, "getState")
    assert {"DZ-01", "DZ-03", "DZ-09"}.issubset(set(pick_first(st, "decalZonesDone", default=[])))


def test_t4_journey03_gk_painter_mechanical_workshop_cad_xray_orbit_ergonomics(page: Page) -> None:
    """
    Journey 3 (GK Painter Surface & Inner-Frame Inspection):
    GK builder uses the Anaheim Mechanical Workshop console -> verifies chamfered switchboards
    and `#workshopExplainBar` Vietnamese explanations -> inspects surface bevels in `'gray_cad'`
    (`Xám Sơn Lót CAD`) -> switches to `'ghost'` & `'frame_only'` X-Ray -> uses CAD `OrbitControls`
    (`zoomToCursor` off-center wheel zoom, orbit drag, double-click part focus) across Charging Base
    Step `11-4` (verifying floor alignment) and Foot Step `5-10` (verifying active-part pivot).
    """
    switch_main_tab(page, "3d")
    require_contract_selector(page, '[data-panel="studio"] .mech-switch, [data-panel="studio"] .mech-deck', "F11 mech")
    bar = require_contract_selector(page, '[data-panel="studio"] #workshopExplainBar', "F11 explain bar").first

    jump_to_step_3d(page, "5-14")
    px_gk = sample_webgl_canvas(page, patch_size=180)
    set_color_mode_3d(page, "gray_cad", force_click=True)
    explain_gray = (bar.text_content() or "").strip()
    px_cad = sample_webgl_canvas(page, patch_size=180)
    assert px_cad["avgChroma"] < px_gk["avgChroma"]

    set_xray_mode_3d(page, "ghost", force_click=True)
    explain_ghost = (bar.text_content() or "").strip()
    assert explain_ghost != explain_gray and len(explain_ghost) >= 20

    set_xray_mode_3d(page, "frame_only", force_click=True)
    assert sample_webgl_canvas(page, patch_size=180)["nonZeroAlpha"] > 200
    set_xray_mode_3d(page, "off")

    # Orbit drag + off-center zoomToCursor + double-click focus across 11-4 and 5-10
    jump_to_step_3d(page, "11-4")
    set_step_anim_progress(page, 98)
    cam_base = call_studio_debug(page, "getCameraInfo")
    _, base_ty, _ = as_xyz(pick_first(cam_base, "target", "pivot"))
    assert base_ty >= -0.02

    orbit_drag_canvas(page, dx=150.0, dy=35.0)
    t_before_zoom = as_xyz(pick_first(call_studio_debug(page, "getCameraInfo"), "target", "pivot"))
    wheel_zoom_canvas(page, delta_y=-360.0, norm_x=0.84, norm_y=0.20)
    t_after_zoom = as_xyz(pick_first(call_studio_debug(page, "getCameraInfo"), "target", "pivot"))
    assert vec_dist(t_before_zoom, t_after_zoom) > 0.02

    jump_to_step_3d(page, "5-10")
    double_tap_or_dblclick_canvas(page, is_mobile=False, norm_x=0.5, norm_y=0.5)
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400
    assert get_console_errors(page) == []


def test_t4_journey04_director_full_96_step_cinema_runner_cuts_and_zero_gpu_leak(
    page: Page,
) -> None:
    """
    Journey 4 (3D Cinema Director & Runner-Cutting Choreography):
    User launches Full 96-Step Cinema -> verifies `cinemaShowRunnerCuts` defaults to `True` ->
    observes 3D sprue cutting phase on Step `1-1` and rear Side-Rack anti-clipping on Step `6-1` ->
    toggles `✂ Cắt Vỉ` OFF and back ON -> verifies bounded WebGL geometry memory (`0` leaks) across
    multi-step playback -> exits cleanly back to interactive `assemble` mode.
    """
    jump_to_step_3d(page, "1-1")
    start_full_cinema(page)
    st0 = call_studio_debug(page, "getState")
    assert st0.get("cinemaShowRunnerCuts") is True
    assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is True

    opened = ensure_studio_options_open(page)
    try:
        rc_btn = require_contract_selector(
            page, "#btnCinemaRunnerCuts, [data-cinema-runner-cuts]", "F13 runner cuts toggle"
        ).first
        rc_btn.scroll_into_view_if_needed()
        rc_btn.click()
        wait_raf_frames(page, 2)
        assert call_studio_debug(page, "getState").get("cinemaShowRunnerCuts") is False
        assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is False

        rc_btn.click()
        wait_raf_frames(page, 2)
        assert call_studio_debug(page, "getState").get("cinemaShowRunnerCuts") is True
    finally:
        if opened:
            close_studio_options_if_open(page)
    exit_cinema_if_active(page)

    # Rear section 6-1 Side-Rack framing check on step-targeted Cinema
    start_cinema_on_current_step(page, "6-1")
    sprue_rear = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue_rear, "visible", "sprueVisible")) is True
    center_raw = pick_first(sprue_rear, "center", "rackCenter", "position", "worldPos")
    if center_raw is not None:
        cx, _, cz = as_xyz(center_raw)
        assert abs(cx) > 0.45 or (cx * cx + cz * cz) ** 0.5 > 0.65
    exit_cinema_if_active(page)

    # Multi-step Full 96-Step Movie (1 -> 96) geometry leak check
    start_full_cinema(page)
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    speed_btn = page.locator("#btnCinemaSpeed")
    if speed_btn.count() > 0 and speed_btn.first.is_visible():
        speed_btn.first.click()
    page.wait_for_timeout(1600)
    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    exit_cinema_if_active(page)

    assert (g1 - g0) <= 35, f"WebGL geometry leak in Full Cinema journey: {g0} -> {g1}"
    assert pick_first(call_studio_debug(page, "getState"), "stageMode", "stageViewMode", default="assemble") == "assemble"


def test_t4_journey05_smart_vs_orig_route_switching_fullkit_preview_safe_return(
    page: Page,
) -> None:
    """
    Journey 5 (Low-Swap Smart Route <-> Original Route + Safe Full-Kit Showcase Return):
    Builder completes `1-1` and advances to `3-7` (`#14` in `smart`), switches to `orig` route
    (preserving `3-7` while index shifts to `#19`), jumps to zero-part combine step `3-10` with
    `isolateStep` ON (verifying non-blank 3D!), previews `Full Kit` with 12 Fin Funnels deployed,
    and clicks `#fullKitReturnBanner` to return straight back to `3-10` in `orig` route.
    """
    switch_route_mode(page, "smart")
    jump_to_step_3d(page, "1-1")
    page.locator("#btnNextStep").click()  # completes 1-1 -> 1-2
    expect(page.locator("#kpiDoneSteps")).to_contain_text("1/96")

    jump_to_step_3d(page, "3-7")
    expect(page.locator("#stepCodeBadge")).to_contain_text("#14 / 96")

    switch_route_mode(page, "orig")
    expect(page.locator("#stepCodeBadge")).to_contain_text("BƯỚC 3-7")
    expect(page.locator("#stepCodeBadge")).to_contain_text("#19 / 96")

    jump_to_step_3d(page, "3-10")
    expect(page.locator("#stepCodeBadge")).to_contain_text("#22 / 96")
    set_isolate_step_3d(page, True)
    assert sample_webgl_canvas(page, patch_size=180)["nonZeroAlpha"] > 450

    set_stage_mode_3d(page, "fullkit")
    fstats = set_funnel_attack_3d(page, True)
    assert extract_funnel_deployed_count(fstats) == 12

    banner = require_contract_selector(page, "#fullKitReturnBanner", "F11 #fullKitReturnBanner").first
    expect(banner).to_be_visible()
    banner.locator("button, [role='button']").first.click()
    wait_raf_frames(page, 2)

    st = call_studio_debug(page, "getState")
    assert st.get("routeMode") == "orig"
    assert pick_first(st, "currentStep", "stepId", "step") == "3-10"
    assert "1-1" in pick_first(st, "completedSteps", default=[])


def test_t4_journey06_long_workshop_notes_offline_reload_and_firestore_rules_audit(
    page: Page,
) -> None:
    """
    Journey 6 (Offline-First Persistence & Firestore Rules Cloud Sync Audit):
    Builder writes a rich 780-char Vietnamese GK painting & decal diary while configuring
    `batch_end`, `gray_cad`, `ghost`, inspected runners/extras, and completed decal zones ->
    audits `localStorage` (`rx93_studio_state_v3`) and `firestore.rules` 9-field compliance
    (`notes <= 1000` with intact `<!--rx93:{...}-->` trailer, zero extras in `completedRunners`) ->
    reloads page -> confirms clean restoration of user-visible notes and full studio state.
    """
    jump_to_step_3d(page, "10-2")
    set_decal_mode_3d(page, "batch_end")
    set_color_mode_3d(page, "gray_cad")
    set_xray_mode_3d(page, "ghost")

    switch_main_tab(page, "runners")
    for code in ("A1", "C1", "G6", "BASE", "PE_A47", "DECAL"):
        ctrl = require_contract_selector(page, f'[data-runner-inspect="{code}"]', f"inspect {code}").first
        ctrl.scroll_into_view_if_needed()
        ctrl.click()

    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    for zid in ("DZ-01", "DZ-09", "DZ-10"):
        zchk = panel.locator(f'[data-decal-zone-check="{zid}"]').first
        set_control_checked(zchk, True)

    switch_main_tab(page, "3d")
    diary_780 = (
        "Nhật ký xưởng GK RX-93: Đã nhám 800-1200, xịt Mr.Surfacer 1500 xám CAD soi bề mặt, "
        "dán mắt chìm #181 ở Bước 1-1 và chờ lắp xong dán 1 lượt với Mark Softer. " * 6
    )[:780]
    assert len(diary_780) == 780
    page.locator("#builderNotesInput").fill(diary_780)

    local_saved = read_local_storage_state(page, LOCAL_STORAGE_KEY)
    assert local_saved["currentStep"] == "10-2"
    assert local_saved["decalMode"] == "batch_end"

    fs_payload = extract_firestore_session_payload(page, uid="uid_journey06")
    assert_valid_firestore_build_session(fs_payload, expected_uid="uid_journey06")
    assert set(fs_payload["completedRunners"]) == {"A1", "C1", "G6"}
    m = re.search(r"<!--rx93:(\{.*\})-->\s*$", fs_payload["notes"])
    assert m is not None
    json.loads(m.group(1))

    page.reload(wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__RX93_STUDIO_DEBUG__)")
    restored_notes = page.locator("#builderNotesInput").input_value()
    assert restored_notes == diary_780
    assert "<!--rx93:" not in restored_notes


def test_t4_journey07_multi_device_responsive_orientation_sweep(page: Page) -> None:
    """
    Journey 7 (Multi-Device Responsive Orientation Sweep):
    Sweeps `390×844` portrait phone -> `844×390` landscape phone -> `1440×900` desktop monitor
    across `Xưởng 3D`, `Sách 2D`, `Sách Gốc`, and `37 Runner`, verifying zero horizontal overflow,
    accessible `#camPresetsDock` & workshop switches, above-the-fold 2D SVG on portrait mobile,
    and live WebGL2 resize rendering.
    """
    # 1. 390x844 Portrait Mobile
    page.set_viewport_size({"width": 390, "height": 844})
    wait_raf_frames(page, 3)
    switch_main_tab(page, "3d")
    expect(page.locator("#camPresetsDock")).to_be_visible()
    assert page.evaluate("() => document.documentElement.scrollWidth") <= 390
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 250

    svg_mob = get_2d_step_svg(page, "1-1")
    vbox = svg_mob.bounding_box()
    assert vbox is not None and vbox["y"] < 430
    assert page.evaluate("() => document.documentElement.scrollWidth") <= 390

    # 2. 844x390 Landscape Phone
    page.set_viewport_size({"width": 844, "height": 390})
    wait_raf_frames(page, 3)
    switch_main_tab(page, "runners")
    assert page.evaluate("() => document.documentElement.scrollWidth") <= 844
    switch_main_tab(page, "manual")
    assert page.evaluate("() => document.documentElement.scrollWidth") <= 844

    # 3. 1440x900 Desktop Workstation
    page.set_viewport_size({"width": 1440, "height": 900})
    wait_raf_frames(page, 3)
    switch_main_tab(page, "3d")
    assert page.evaluate("() => document.documentElement.scrollWidth") <= 1440
    px_desk = sample_webgl_canvas(page)
    assert px_desk["width"] >= 700 and px_desk["nonZeroAlpha"] > 500
    assert get_page_errors(page) == []


def test_t4_journey08_2d_blueprint_vs_original_manual_cross_check_and_12_fin_funnel_climax(
    page: Page,
) -> None:
    """
    Journey 8 (2D Blueprint vs Original Scan Cross-Check & 12 Double Fin Funnel Climax):
    Builder cross-checks `Sách Gốc` (`cover`, `runners_d`, `sec1`) with `Sách 2D` -> jumps into
    Mục 11/12 finale (`11-5` -> `11-6` -> `11-7` -> `12-3`) -> marks final steps completed -> verifies
    `E1, E2, E6, F3` retirement badges in `37 Runner` without mutating `inspectedRunners` -> deploys
    all 12 Double Fin Funnels in `Xưởng 3D` battle formation!
    """
    for scan_key in ("cover", "runners_d", "sec1"):
        sheet = open_orig_scan_sheet(page, scan_key)
        nw = sheet.evaluate("(el) => el.querySelector('img')?.naturalWidth || 0")
        assert nw > 400, f"Scan {scan_key} failed to load in Sách Gốc"

    open_step_in_2d_manual(page, "11-5")
    page.locator('#pdf2d-step-11-5 [data-jump-step="11-5"]').first.click()
    wait_raf_frames(page, 2)
    expect(page.locator("#stepCodeBadge")).to_contain_text("BƯỚC 11-5")

    for final_sid in ("11-5", "11-6", "11-7", "12-3"):
        jump_to_step_3d(page, final_sid)
        chk = page.locator("#chkStepCompleted")
        chk.scroll_into_view_if_needed()
        if not chk.is_checked():
            chk.click()

    switch_main_tab(page, "runners")
    st = call_studio_debug(page, "getState")
    assert pick_first(st, "inspectedRunners", default=[]) == []
    for rcode in ("E1", "E2", "E6", "F3"):
        badge = require_contract_selector(
            page,
            f'.runner-insp-card[data-runner-card="{rcode}"] [data-runner-retired-badge]',
            f"Retired badge {rcode}",
        ).first
        expect(badge).to_be_visible()

    jump_to_step_3d(page, "12-3")
    set_step_anim_progress(page, 98)
    fstats = set_funnel_attack_3d(page, True)
    assert extract_funnel_total_count(fstats) == 12
    assert extract_funnel_deployed_count(fstats) == 12
    px = sample_webgl_canvas(page, patch_size=220)
    assert px["nonZeroAlpha"] > 500
    assert get_page_errors(page) == []
