"""
Tier 4 — Real-World End-User Multi-Kit Mecha Studio Workflows (10 explicit journeys: journey01..journey10).

Each journey executes an authentic, multi-step end-user workflow across Desktop (1440×900)
and/or Mobile (390×844), verifying complete user-facing requirements from ORIGINAL_REQUEST.md
and PROJECT.md (F1..F16 + R6-F1..R6-F12) end-to-end.
"""

from __future__ import annotations

import json
import re

import pytest
from playwright.sync_api import Page, expect

from helpers import (
    ALL_40_INSPECTION_CODES,
    DEFAULT_KIT_ID,
    FORBIDDEN_CLUTTER_SELECTORS,
    KIT2_ID,
    LOCAL_STORAGE_KEY,
    REQUIRED_CATALOG_KIT_IDS,
    as_xyz,
    assert_no_glaring_white_in_dark_mode,
    assert_svg_has_no_hardcoded_white_bg,
    assert_valid_firestore_build_session,
    assert_zero_forbidden_clutter,
    assert_zero_hud_overlaps,
    assert_zero_text_over_image,
    call_studio_debug,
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
    extract_firestore_session_payload,
    extract_funnel_deployed_count,
    extract_funnel_total_count,
    get_2d_step_svg,
    get_console_errors,
    get_kit_info,
    get_page_errors,
    get_theme,
    http_fetch,
    jump_to_step_3d,
    open_decal_master_panel_2d,
    open_hangar_catalog,
    open_orig_ref_modal,
    open_step_in_2d_manual,
    orbit_drag_canvas,
    park_page_non_3d,
    parse_css_color_rgb,
    pick_first,
    read_kit_local_storage,
    read_local_storage_state,
    relative_luminance,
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
    set_theme,
    set_timeline_runner_cuts,
    set_xray_mode_3d,
    start_cinema_on_current_step,
    start_full_cinema,
    switch_kit_via_switcher,
    switch_main_tab,
    switch_route_mode,
    vec_dist,
    wait_hangar_ready,
    wait_raf_frames,
    wait_workshop_ready,
    wheel_zoom_canvas,
)

pytestmark = pytest.mark.tier4


def test_t4_journey01_mobile_unbox_inspection_40_items_and_reload(mobile_page: Page) -> None:
    """
    Journey 1 (Mobile Unbox Inspection):
    Builder unboxes Farmer's Creation RX-93 on a 390×844 phone -> opens `Kho Vỉ` ->
    verifies all 40 visual cards (zero `.runner-crop-overlay`, zero `#runnerPhaseFilter`) ->
    zooms restored `runners_d` items (`G3..G6`, `PE_A47`, `DECAL`) in `#runnerZoomModal` ->
    ticks unbox inspection across plastic runners & special accessories -> reloads ->
    verifies 100% persistence with zero horizontal overflow.
    """
    switch_main_tab(mobile_page, "runners")
    assert mobile_page.locator("#runnerPhaseFilter").count() == 0
    assert mobile_page.locator(".runner-crop-overlay").count() == 0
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
    wait_workshop_ready(mobile_page, DEFAULT_KIT_ID)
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
    (verifying above-the-fold SVG, single `.step2d-part-tray`, zero `[data-cut-part]`/`.step2d-supply-strip`/`[data-video-step]`,
    and `#181` enclosed-optic warning!) -> builds outer armor steps `1-3`, `2-9`, `3-12` distraction-free ->
    opens `#decalMasterPanel` (`DZ-01..DZ-10`) -> jumps `"Soi vị trí 3D"` into `Xưởng 3D` `decal_pass`.
    """
    park_page_non_3d(desktop_page)
    set_decal_mode_2d(mobile_page, "batch_end")
    assert mobile_page.locator("[data-cut-part], .step2d-supply-strip, [data-video-step]").count() == 0
    svg_mob = get_2d_step_svg(mobile_page, "1-1")
    assert mobile_page.locator("#pdf2d-step-1-1 .step2d-part-tray").count() == 1
    expect(mobile_page.locator('#pdf2d-step-1-1 [data-internal-decal-warning="181"]').first).to_be_visible()
    mbox = svg_mob.bounding_box()
    assert mbox is not None and mbox["y"] < 460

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

    expect(desktop_page.locator(':is(#tab-3d, [data-panel="studio"])').first).to_be_visible()
    d_pass = call_studio_debug(desktop_page, "getDecalStats")
    assert decal_visible_count(d_pass) == 44
    select_3d_decal_zone(desktop_page, "DZ-10")
    assert sample_webgl_canvas(desktop_page)["nonZeroAlpha"] > 400
    st = call_studio_debug(desktop_page, "getState")
    assert {"DZ-01", "DZ-03", "DZ-09"}.issubset(set(pick_first(st, "decalZonesDone", default=[])))


def test_t4_journey03_gk_painter_mechanical_workshop_cad_xray_orbit_ergonomics(page: Page) -> None:
    """
    Journey 3 (GK Painter Surface & Inner-Frame Inspection):
    GK builder uses the Industrial Mecha Precision workshop console -> inspects surface bevels in
    `'gray_cad'` -> switches to `'ghost'` & `'frame_only'` X-Ray with live `#workshopExplainBar` ->
    uses CAD `OrbitControls` (`zoomToCursor`, orbit drag, double-click part focus) across Charging Base
    Step `11-4` (floor alignment) and Foot Step `5-10` (active-part pivot).
    """
    switch_main_tab(page, "3d")
    require_contract_selector(
        page,
        "#studioTimelineBar, #btnStudioOptions, .mech-switch, .mech-deck",
        "F11/R6-F9 mechanical workshop console",
    )
    bar = require_contract_selector(
        page, ':is(#tab-3d, [data-panel="studio"]) #workshopExplainBar', "F11 explain bar"
    ).first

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
    Journey 4 (3D Cinema Director & Runner-Cutting Choreography via Unified `#studioTimelineBar`):
    User launches Full 96-Step playback -> confirms legacy `#btnCinemaMenu`/`#cinemaHudBar` are deleted ->
    observes 3D sprue cutting phase on Step `1-1` and rear Side-Rack anti-clipping on Step `6-1` ->
    toggles `#btnTimelineRunnerCuts` OFF and back ON -> cycles `#btnTimelineSpeed` -> verifies
    bounded WebGL geometry memory (`<= 35` delta) across multi-step playback -> exits cleanly.
    """
    assert page.locator("#btnCinemaMenu, #cinemaHudBar").count() == 0
    jump_to_step_3d(page, "1-1")
    start_full_cinema(page)
    st0 = call_studio_debug(page, "getState")
    assert st0.get("cinemaShowRunnerCuts") is True
    assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is True

    set_timeline_runner_cuts(page, False)
    assert bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible")) is False
    set_timeline_runner_cuts(page, True)
    exit_cinema_if_active(page)

    start_cinema_on_current_step(page, "6-1")
    sprue_rear = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue_rear, "visible", "sprueVisible")) is True
    center_raw = pick_first(sprue_rear, "center", "rackCenter", "position", "worldPos")
    if center_raw is not None:
        cx, _, cz = as_xyz(center_raw)
        assert abs(cx) > 0.45 or (cx * cx + cz * cz) ** 0.5 > 0.65
    exit_cinema_if_active(page)

    start_full_cinema(page)
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    cycle_timeline_speed(page)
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
    Builder completes `1-1` and advances to `3-7` (`14/96` in `smart`), switches to `orig` route
    (preserving `3-7` while index shifts to `19/96`), jumps to zero-part combine step `3-10` (`22/96`)
    with `isolateStep` ON, previews `Full Kit` with 12 Fin Funnels deployed, and clicks
    `#fullKitReturnBanner` to return straight back to `3-10` in `orig` route.
    """
    switch_route_mode(page, "smart")
    jump_to_step_3d(page, "1-1")
    page.locator("#btnNextStep").click()  # completes 1-1 -> 1-2
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"1\s*/\s*96"))

    seq_loc = page.locator("#timelineSeqCounter, #stepCodeBadge").first
    jump_to_step_3d(page, "3-7")
    expect(seq_loc).to_contain_text(re.compile(r"(?:#|SEQ\s*)0?14\s*/\s*96", re.I))

    switch_route_mode(page, "orig")
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "3-7"
    expect(seq_loc).to_contain_text(re.compile(r"(?:#|SEQ\s*)0?19\s*/\s*96", re.I))

    jump_to_step_3d(page, "3-10")
    expect(seq_loc).to_contain_text(re.compile(r"(?:#|SEQ\s*)0?22\s*/\s*96", re.I))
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
    audits both `mecha_studio_state_v4:rx93-nu-verka` AND `rx93_studio_state_v3` mirror plus
    `firestore.rules` 9-field compliance -> reloads -> confirms clean restoration.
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

    v4_saved = read_kit_local_storage(page, DEFAULT_KIT_ID)
    assert v4_saved["currentStep"] == "10-2" and v4_saved["decalMode"] == "batch_end"
    v3_saved = read_local_storage_state(page, LOCAL_STORAGE_KEY)
    assert v3_saved["currentStep"] == "10-2" and v3_saved["decalMode"] == "batch_end"

    fs_payload = extract_firestore_session_payload(page, uid="uid_journey06")
    assert_valid_firestore_build_session(fs_payload, expected_uid="uid_journey06")
    assert set(fs_payload["completedRunners"]) == {"A1", "C1", "G6"}
    m = re.search(r"<!--rx93:(\{.*\})-->\s*$", fs_payload["notes"])
    assert m is not None
    json.loads(m.group(1))

    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)
    restored_notes = page.locator("#builderNotesInput").input_value()
    assert restored_notes == diary_780
    assert "<!--rx93:" not in restored_notes


def test_t4_journey07_multi_device_responsive_orientation_sweep(page: Page) -> None:
    """
    Journey 7 (Multi-Device Responsive Orientation Sweep):
    Sweeps `390×844` portrait phone -> `844×390` landscape phone -> `1440×900` desktop monitor
    across the exact 3 Round 6 tabs (`Xưởng 3D`, `Sách 2D` + `#origRefModal`, `Kho Vỉ`), verifying
    zero horizontal overflow, accessible `#camPresetsDock`, above-the-fold 2D SVG on portrait mobile,
    `0px²` HUD overlap on `1440×900`, and live WebGL2 resize rendering.
    """
    assert page.locator('[data-tab="manual"], #tab-manual').count() == 0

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
    open_orig_ref_modal(page, step_id="1-1")
    close_orig_ref_modal(page)
    assert page.evaluate("() => document.documentElement.scrollWidth") <= 844

    # 3. 1440x900 Desktop Workstation
    page.set_viewport_size({"width": 1440, "height": 900})
    wait_raf_frames(page, 3)
    switch_main_tab(page, "3d")
    assert page.evaluate("() => document.documentElement.scrollWidth") <= 1440
    assert_zero_hud_overlaps(page, "journey07 1440x900 desktop")
    px_desk = sample_webgl_canvas(page)
    assert px_desk["width"] >= 700 and px_desk["nonZeroAlpha"] > 500
    assert get_page_errors(page) == []


def test_t4_journey08_2d_blueprint_vs_original_manual_cross_check_and_12_fin_funnel_climax(
    page: Page,
) -> None:
    """
    Journey 8 (2D Blueprint vs Original Scan Modal Cross-Check & 12 Double Fin Funnel Climax):
    Builder cross-checks original scans (`cover`, `runners_d`, `sec1`) via `#origRefModal` inside
    `Sách 2D` -> navigates cleanly to Mục 11/12 finale (`11-5` -> `11-6` -> `11-7` -> `12-3`) via
    collapsible `#stepsDrawer` -> verifies `E1, E2, E6, F3` retirement badges in `Kho Vỉ` without
    mutating `inspectedRunners` -> deploys all 12 Double Fin Funnels in `Xưởng 3D` battle formation!
    """
    assert page.locator('[data-tab="manual"], #tab-manual').count() == 0
    for scan_key in ("cover", "runners_d", "sec1"):
        modal = open_orig_ref_modal(page, page_key=scan_key)
        nw = modal.evaluate("(el) => (el.querySelector('#origRefImg') || el.querySelector('img'))?.naturalWidth || 0")
        assert nw > 400, f"Scan {scan_key} failed to load in #origRefModal"
        close_orig_ref_modal(page)

    sheet_11_5 = open_step_in_2d_manual(page, "11-5")
    assert sheet_11_5.locator("[data-jump-step]").count() == 0
    jump_to_step_3d(page, "11-5")
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "11-5"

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


# ===========================================================================
# Round 6 End-to-End Multi-Kit & Dual-Theme Aesthetic Audit Journeys (9..10)
# ===========================================================================

def test_t4_journey09_multi_kit_hangar_rx93_switcher_rx78_motor_nuclear_progress_persistence(
    page: Page, base_url: str
) -> None:
    """
    Journey 9 (Multi-Kit Hangar -> RX-93 -> RX-78 Beyond Global -> Motor Nuclear Ao Bing -> Hangar Reload):
    Builder starts at `/` Hangar (6 brand kits) -> enters `rx93-nu-verka` (completes `1-1`, `1-2`,
    inspects `A1`, `G6`, checks WebGL2) -> uses Kit Switcher to `rx78-beyond-global` (verifies dynamic
    `0 / 24` zero RX-93 leak, completes first step, searches & inspects `SB-13`, checks 2D & 3D) ->
    switches to `mnq-xh05-aobing` (verifies dynamic `0 / 28`, searches & inspects `H1`, completes
    first step, checks 3D) -> returns via `#btnBackHangar` -> verifies distinct progress bars on the
    3 worked kits vs 0% on untouched kits -> reloads `/` -> confirms 100% isolated persistence!
    """
    _, _, raw_idx = http_fetch(base_url, "/kits/index.json")
    catalog_by_id = {k["id"]: k for k in json.loads(raw_idx.decode("utf-8"))["kits"]}

    open_hangar_catalog(page, base_url)
    for kid in REQUIRED_CATALOG_KIT_IDS:
        assert page.locator(f'.hangar-kit-card[data-kit-id="{kid}"]').count() >= 1

    # 1. Farmer's Creation RX-93
    enter_kit_from_hangar(page, DEFAULT_KIT_ID)
    for sid in ("1-1", "1-2"):
        jump_to_step_3d(page, sid)
        chk = page.locator("#chkStepCompleted")
        if not chk.is_checked():
            chk.click()
    switch_main_tab(page, "runners")
    for rcode in ("A1", "G6"):
        page.locator(f'[data-runner-inspect="{rcode}"]').first.click()
    switch_main_tab(page, "3d")
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400

    # 2. Bandai RX-78-2 Beyond Global
    switch_kit_via_switcher(page, KIT2_ID)
    rx78_steps = int(catalog_by_id[KIT2_ID]["totalSteps"])
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(rf"0\s*/\s*{rx78_steps}"))
    assert "RX-93" not in (page.locator("#workshopTopBar").text_content() or "")
    page.locator("#chkStepCompleted").click()
    switch_main_tab(page, "2d")
    assert page.locator('[id^="pdf2d-step-"]').count() == rx78_steps
    switch_main_tab(page, "runners")
    page.locator("#runnerSearchInput").first.fill("SB-13")
    page.locator('[data-runner-inspect="SB-13"]').first.click()
    page.locator("#runnerSearchInput").first.fill("")
    switch_main_tab(page, "3d")
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 300

    # 3. Motor Nuclear MNQ-XH05 Ao Bing
    switch_kit_via_switcher(page, "mnq-xh05-aobing")
    mnq_steps = int(catalog_by_id["mnq-xh05-aobing"]["totalSteps"])
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(rf"0\s*/\s*{mnq_steps}"))
    page.locator("#chkStepCompleted").click()
    switch_main_tab(page, "runners")
    page.locator("#runnerSearchInput").first.fill("H1")
    page.locator('[data-runner-inspect="H1"]').first.click()
    page.locator("#runnerSearchInput").first.fill("")
    switch_main_tab(page, "3d")
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 300

    # 4. Return to Hangar `/` and verify distinct per-kit progress bars before & after reload
    page.locator("#btnBackHangar").first.click()
    wait_hangar_ready(page)
    for _pass in ("before_reload", "after_reload"):
        rx93_txt = page.locator(f'.hangar-kit-card[data-kit-id="{DEFAULT_KIT_ID}"]').first.text_content() or ""
        rx78_txt = page.locator(f'.hangar-kit-card[data-kit-id="{KIT2_ID}"]').first.text_content() or ""
        mnq_txt = page.locator('.hangar-kit-card[data-kit-id="mnq-xh05-aobing"]').first.text_content() or ""
        snaa_txt = page.locator('.hangar-kit-card[data-kit-id="snaa-yr04-lancelot"]').first.text_content() or ""

        assert re.search(r"(2\s*/\s*96|2\s*%)", rx93_txt), f"[{_pass}] RX-93 Hangar progress missing: {rx93_txt!r}"
        assert re.search(rf"(1\s*/\s*{rx78_steps}|4\s*%)", rx78_txt), f"[{_pass}] RX-78 Hangar progress missing: {rx78_txt!r}"
        assert re.search(rf"(1\s*/\s*{mnq_steps}|3\s*%|4\s*%)", mnq_txt), f"[{_pass}] MNQ Hangar progress missing: {mnq_txt!r}"
        assert re.search(r"(0\s*/\s*20|0\s*%)", snaa_txt), f"[{_pass}] Untouched SNAA kit should show 0 progress: {snaa_txt!r}"

        if _pass == "before_reload":
            page.reload(wait_until="domcontentloaded")
            wait_hangar_ready(page)

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


def test_t4_journey10_dual_theme_light_dark_workshop_2d_orig_ref_kho_vi_zero_clutter_zero_overlap_audit(
    page: Page, base_url: str
) -> None:
    """
    Journey 10 (Full 1440×900 Titanium Matte Light -> Graphite Dark Aesthetic & Zero-Clutter Audit):
    End-to-end visual & structural quality gate across Hangar `/`, `Xưởng 3D`, `Sách 2D` (+ `#origRefModal`),
    and `Kho Vỉ` in BOTH Light and Dark themes: verifies 52px single-row top bar, exact 3 tabs,
    zero of 22 forbidden clutter selectors, 0px² HUD overlap (collapsed & with `#stepsDrawer` open & during
    Full Cinema), zero truncated drawer titles, zero text overlapping runner images (`A8`/`F3`), zero
    glaring white slabs in Dark Mode, theme reload persistence, and zero console/page errors.
    """
    # --- Part A: Titanium Matte Light (`#F2F3F5`) ---
    open_hangar_catalog(page, base_url)
    assert get_theme(page) == "light"
    assert_zero_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)

    enter_kit_from_hangar(page, DEFAULT_KIT_ID)
    assert get_kit_info(page).get("id") == DEFAULT_KIT_ID
    assert page.locator("#workshopTopBar").first.bounding_box()["height"] <= 56.5
    assert_zero_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)
    assert_zero_hud_overlaps(page, "journey10 light collapsed")

    ensure_steps_drawer_open(page)
    assert_zero_hud_overlaps(page, "journey10 light drawer open")
    ensure_steps_drawer_closed(page)

    sheet = open_step_in_2d_manual(page, "1-1")
    assert sheet.locator(".step2d-part-tray").count() == 1
    require_contract_selector(page, "#s2dDecalControl", "R6-F11 #s2dDecalControl")
    open_orig_ref_modal(page, step_id="1-1")
    close_orig_ref_modal(page)
    assert_zero_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)

    switch_main_tab(page, "runners")
    require_contract_selector(page, "#runnerQuickFilters", "R6-F12 #runnerQuickFilters")
    assert_zero_text_over_image(page, ".runner-insp-card[data-runner-card]")
    assert_zero_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)

    # --- Part B: Graphite Dark (`#111317`, 100% Synchronized) ---
    set_theme(page, "dark")
    assert_no_glaring_white_in_dark_mode(
        page, selectors=("#tab-runners", ".runner-insp-card", ".runner-card-visual"), max_luminance=0.28
    )

    open_step_in_2d_manual(page, "1-1")
    assert_no_glaring_white_in_dark_mode(
        page, selectors=("#tab-2d", ".pdf-sheet", ".diagram-2d-box"), max_luminance=0.25
    )
    assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-1-1 .diagram-2d-box svg", max_luminance=0.25)

    switch_main_tab(page, "3d")
    assert_zero_hud_overlaps(page, "journey10 dark 3d assemble")
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400
    start_full_cinema(page)
    assert_zero_hud_overlaps(page, "journey10 dark 3d full cinema")
    exit_cinema_if_active(page)

    # Back to Hangar `/` in Dark Mode + reload persistence + clean restore to Light
    page.locator("#btnBackHangar").first.click()
    wait_hangar_ready(page)
    dark_bg = page.evaluate("() => window.getComputedStyle(document.body).backgroundColor")
    assert relative_luminance(parse_css_color_rgb(dark_bg)) < 0.08
    assert_zero_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)

    page.reload(wait_until="domcontentloaded")
    wait_hangar_ready(page)
    assert get_theme(page) == "dark"
    set_theme(page, "light")
    assert get_theme(page) == "light"

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# Round 7 End-User Multi-Step Workflows (`test_t4_journey11_*` .. `test_t4_journey12_*`)
# ===========================================================================

from test_tier1_r7_fidelity import (
    assert_r7_callout_and_hud_integrity,
    capture_webgl_grid_signature,
    compute_webgl_grid_delta,
    derive_rx93_kit_ground_truth,
    extract_covered_physical_steps_count,
    fetch_rx93_kit_json,
    get_step_audit,
    inspect_2d_step_blueprint,
    pause_and_scrub_3d,
    set_part_labels_3d,
    wait_camera_settled,
    wait_for_glb_upgrade,
)


@pytest.mark.tier4
def test_t4_journey11_r7_multi_layer_gk_shoulder_and_upper_body_master_builder_audit_3_12_to_3_16(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    info = wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)
    assert info.get("coveredPartCodesCount") == 508
    assert extract_covered_physical_steps_count(info, expected_set=gt["physical_steps_set"]) == 90
    assert info.get("emptyPartGroups") == 0 and info.get("phantomSteps") == []

    # 1. Inspect 3-12 in Sách 2D (12 unique part callouts across ①, ②, ③) + #origRefModal sec3_12_15 scan
    expected_312 = set(gt["step_part_codes"]["3-12"])
    bp_312 = inspect_2d_step_blueprint(page, "3-12")
    assert set(bp_312["codes"]) == expected_312 and bp_312["labelOverlaps"] == []

    open_orig_ref_modal(page, step_id="3-12")
    try:
        sel_page = page.locator("#origRefPageSelect").input_value()
        assert sel_page == "sec3_12_15", f"Expected 3-12 scan modal page 'sec3_12_15', got {sel_page!r}"
        nw = int(page.evaluate("() => document.getElementById('origRefImg')?.naturalWidth || 0"))
        assert nw > 400, f"Expected loaded sec3_12_15 WebP scan image naturalWidth > 400, got {nw}"
    finally:
        close_orig_ref_modal(page)

    # 2. Switch to Xưởng 3D, audit 3-12 6-runner sprue bay, scrub ①→②→③→seated, and ping individual part pills
    set_part_labels_3d(page, True)
    jump_to_step_3d(page, "3-12")
    pause_and_scrub_3d(page, 10)
    audit_312 = get_step_audit(page, "3-12")
    assert set(audit_312.get("sprueRunnerCodes") or []) == {"A5", "A6", "A8", "E5", "G1", "G2"}
    assert sorted(audit_312.get("subOrdersPresent") or []) == [1, 2, 3]
    assert audit_312.get("missingPartCodes") == []

    sigs_312 = {}
    for pct in (10, 42, 68, 90, 100):
        pause_and_scrub_3d(page, pct)
        sigs_312[pct] = capture_webgl_grid_signature(page, stride=3)
    for a_pct, b_pct in ((10, 42), (42, 68), (68, 90), (90, 100)):
        assert compute_webgl_grid_delta(sigs_312[a_pct], sigs_312[b_pct])["changedPixels"] >= 10

    assert_r7_callout_and_hud_integrity(
        page, context_label="journey11 3-12 seated", expected_codes=expected_312, max_area_px2=0.5
    )

    for ping_key in ("A5:8", "A8:14", "E5:9"):
        pill = page.locator(f'#stepRunnersBreakdown [data-ping-part="{ping_key}"]').first
        pill.scroll_into_view_if_needed()
        pill.click()
        wait_raf_frames(page, 2)

    # 3. Step sequentially through 3-13 -> 3-14 -> 3-15 (0-part clamp) -> 3-16 (collar shroud joint seal) & complete
    shoulder_sequence = ("3-12", "3-13", "3-14", "3-15", "3-16")
    for sid in shoulder_sequence:
        jump_to_step_3d(page, sid)
        pause_and_scrub_3d(page, 100)
        aud = get_step_audit(page, sid)
        assert aud.get("missingPartCodes") == [] and aud.get("emptyGroupCount") == 0
        if sid == "3-15":
            assert aud.get("expectedPartCodes") == [] and aud.get("sprueRunnerCodes") == []
            assert_r7_callout_and_hud_integrity(page, context_label="journey11 3-15", expected_codes=set())
        else:
            assert set(aud.get("expectedPartCodes") or []) == set(gt["step_part_codes"][sid])
            assert_r7_callout_and_hud_integrity(
                page, context_label=f"journey11 {sid}", expected_codes=set(gt["step_part_codes"][sid])
            )

        chk = page.locator("#chkStepCompleted").first
        chk.scroll_into_view_if_needed()
        if not chk.is_checked():
            chk.click()
            wait_raf_frames(page, 1)

    bp_315 = inspect_2d_step_blueprint(page, "3-15")
    assert bp_315["calloutCount"] == 0

    # 4. Reload page, verify GLB re-upgrade, persisted completedSteps, and 9-key Firestore compliance
    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, expected_kit_id=DEFAULT_KIT_ID)
    info_reloaded = wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)
    assert info_reloaded.get("coveredPartCodesCount") == 508

    st_after = call_studio_debug(page, "getState")
    done_after = set(st_after.get("completedSteps") or [])
    assert set(shoulder_sequence).issubset(done_after), (
        f"Expected {shoulder_sequence} persisted in completedSteps across reload, got {sorted(done_after)}"
    )
    fs_payload = extract_firestore_session_payload(page, uid="r7_journey11_builder")
    assert_valid_firestore_build_session(fs_payload, expected_uid="r7_journey11_builder")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier4
def test_t4_journey12_r7_full_loadout_anatomical_xray_skeleton_12_funnel_attack_and_decal_pass_tour(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    wait_for_glb_upgrade(page, expected_kit_id=DEFAULT_KIT_ID)

    try:
        # 1. Enable batch_end Decal mode in Sách 2D: verify Step 1-1 #181 internal optic warning + 6 .bp-callouts
        switch_main_tab(page, "2d")
        set_decal_mode_2d(page, "batch_end")
        bp_11 = inspect_2d_step_blueprint(page, "1-1")
        assert set(bp_11["codes"]) == set(gt["step_part_codes"]["1-1"])
        assert (
            page.locator(
                '#pdf2d-step-1-1 [data-internal-decal-warning="181"], '
                '#pdf2d-step-1-1 .svg-decal-callout.is-internal-warning'
            ).count()
            >= 1
        )

        # 2. Switch to Xưởng 3D: inspect 1-1 & 1-2 optic/skull inner core in frame_only X-Ray
        switch_main_tab(page, "3d")
        jump_to_step_3d(page, "1-2")
        pause_and_scrub_3d(page, 100)
        set_xray_mode_3d(page, "frame_only")
        px_12_frame = sample_webgl_canvas(page, patch_size=440)
        assert px_12_frame["nonZeroAlpha"] > 150
        set_xray_mode_3d(page, "off")

        # 3. Audit restored physical steps across asymmetric waist, backpack engines, pink beam saber & floor dock
        for sid in ("4-5", "4-6", "6-2", "6-5", "9-1", "11-1", "11-4"):
            jump_to_step_3d(page, sid)
            pause_and_scrub_3d(page, 100)
            aud = get_step_audit(page, sid)
            assert aud.get("missingPartCodes") == [] and aud.get("emptyGroupCount") == 0
            assert int(aud.get("meshCount", 0)) >= len(gt["step_part_codes"][sid])

        # 4. Verify 11-7 clips hide during 12-Funnel C-fold aerial attack and fullkit renders cleanly
        jump_to_step_3d(page, "11-7")
        set_isolate_step_3d(page, True)
        set_funnel_attack_3d(page, False)
        pause_and_scrub_3d(page, 100)
        sig_11_7_stowed = capture_webgl_grid_signature(page, stride=3)
        f_on = set_funnel_attack_3d(page, True)
        assert extract_funnel_total_count(f_on) == 12 and extract_funnel_deployed_count(f_on) == 12
        sig_11_7_attack = capture_webgl_grid_signature(page, stride=3)
        assert compute_webgl_grid_delta(sig_11_7_stowed, sig_11_7_attack)["changedPixels"] >= 15
        set_isolate_step_3d(page, False)

        set_stage_mode_3d(page, "fullkit")
        wait_camera_settled(page)
        assert_zero_hud_overlaps(page, context_label="journey12 fullkit 12-funnel attack")
        set_funnel_attack_3d(page, False)

        # 5. Cross-tab jump from Sách 2D Master Decal DZ-03 into 3D decal_pass + DZ-10 + Graphite Dark check
        panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
        btn_dz03 = panel.locator('[data-jump-3d-zone="DZ-03"]').first
        btn_dz03.scroll_into_view_if_needed()
        btn_dz03.click()
        wait_raf_frames(page, 4)
        wait_camera_settled(page)
        assert call_studio_debug(page, "getState").get("stageMode") == "decal_pass"
        assert decal_visible_count(call_studio_debug(page, "getDecalStats")) == 44

        select_3d_decal_zone(page, "DZ-10")
        wait_camera_settled(page)
        assert decal_visible_count(call_studio_debug(page, "getDecalStats")) == 44

        set_theme(page, "dark")
        assert_zero_hud_overlaps(page, context_label="journey12 dark decal_pass DZ-10")
        open_step_in_2d_manual(page, "3-12")
        assert_no_glaring_white_in_dark_mode(
            page, selectors=("#tab-2d", "#pdf2d-step-3-12", "#pdf2d-step-3-12 .diagram-2d-box"), max_luminance=0.25
        )
        assert_zero_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)
    finally:
        set_theme(page, "light")
        switch_main_tab(page, "3d")
        set_funnel_attack_3d(page, False)
        set_isolate_step_3d(page, False)
        set_xray_mode_3d(page, "off")
        set_stage_mode_3d(page, "assemble")
        set_decal_mode_3d(page, "step")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []
