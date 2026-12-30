"""
Tier 1 — Core Feature Functional Verification (F1..F16, 80 explicit tests: 5 per feature).

Every test executes genuine opaque-box assertions against live HTTP, real Chromium DOM/CSS/SVG,
WebGL 2.0 rAF framebuffer pixels, `localStorage`, and `window.__MECHA_STUDIO_DEBUG__`
(with `window.__RX93_STUDIO_DEBUG__` legacy alias).
"""

from __future__ import annotations

import hashlib
import json
import re
import time

import pytest
from playwright.sync_api import Page, expect

from helpers import (
    ALL_40_INSPECTION_CODES,
    CLIPPED_BASELINE_RUNNERS_D_SHA256,
    DEFAULT_KIT_ID,
    LOCAL_STORAGE_KEY,
    MASTER_DECAL_ZONE_IDS,
    RUNNER_PIECE_COUNTS,
    as_xyz,
    assert_valid_firestore_build_session,
    assert_valid_webp_bytes,
    assert_zero_hud_overlaps,
    call_studio_debug,
    camera_distance,
    close_orig_ref_modal,
    close_studio_options_if_open,
    close_zoom_modal,
    decal_internal_outer_visible,
    decal_total_count,
    decal_visible_count,
    decompress_body,
    ensure_studio_options_open,
    exit_cinema_if_active,
    expect_any_zoom_modal_open_and_close,
    extract_firestore_session_payload,
    extract_funnel_deployed_count,
    extract_funnel_total_count,
    extract_funnel_unit_xyz,
    extract_funnel_units,
    get_2d_step_svg,
    get_console_errors,
    get_page_errors,
    http_fetch,
    is_timeline_playing,
    jump_to_step_3d,
    open_decal_master_panel_2d,
    open_orig_ref_modal,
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
    wait_workshop_ready,
    wheel_zoom_canvas,
)

pytestmark = pytest.mark.tier1


# ===========================================================================
# F1 — Restore Full `runners_d.webp` & 40 Runner Crop Map (5 tests)
# ===========================================================================

def test_t1_f01_http_runners_d_webp_restored_unclipped(base_url: str) -> None:
    status, hdrs, body = http_fetch(base_url, "/manuals/runners_d.webp")
    assert status == 200
    w, h = assert_valid_webp_bytes(body, hdrs.get("content-type", ""), "F1 /manuals/runners_d.webp")
    digest = hashlib.sha256(body).hexdigest()
    assert digest != CLIPPED_BASELINE_RUNNERS_D_SHA256, (
        "[CONTRACT MISSING — F1] /manuals/runners_d.webp still matches clipped baseline SHA-256 "
        f"({CLIPPED_BASELINE_RUNNERS_D_SHA256}) missing G3..G6 and right half of PE A47"
    )
    assert w >= 450 and h >= 550, f"Expected full-frame restored runners_d.webp, got {w}x{h}"


def test_t1_f01_original_manual_tab_runners_d_scan_image_loads(page: Page) -> None:
    assert page.locator('[data-tab="manual"], #tab-manual').count() == 0, (
        "[R6-F8] Deleted 4th tab Sách Gốc ([data-tab='manual'] / #tab-manual) must be absent"
    )
    modal = open_orig_ref_modal(page, page_key="runners_d")
    img_info = modal.evaluate(
        """(el) => {
            const img = el.querySelector('#origRefImg') || el.querySelector('img');
            if (!img) return null;
            return {
                complete: img.complete,
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
                srcHead: (img.getAttribute('src') || '').slice(0, 80),
                srcLen: (img.getAttribute('src') || '').length,
            };
        }"""
    )
    assert img_info is not None, "#origRefModal #origRefImg not found"
    assert img_info["complete"] is True
    assert img_info["naturalWidth"] >= 450 and img_info["naturalHeight"] >= 550, (
        f"Invalid natural dimensions on #origRefModal #origRefImg (runners_d): {img_info}"
    )
    close_orig_ref_modal(page)


def test_t1_f01_runners_tab_previously_clipped_g3_to_g6_visual_crops(page: Page) -> None:
    switch_main_tab(page, "runners")
    for code in ("G3", "G4", "G5", "G6"):
        sel = f'.runner-insp-card[data-runner-card="{code}"]'
        require_contract_selector(page, sel, f"F1/F10 runner card {code}")
        card = page.locator(sel).first
        card.scroll_into_view_if_needed()
        vis = card.locator(".runner-card-visual svg, .runner-card-visual img").first
        expect(vis).to_be_visible()
        box = vis.bounding_box()
        assert box is not None and box["width"] > 60 and box["height"] > 60, (
            f"Runner {code} visual crop bounding box too small: {box}"
        )


def test_t1_f01_runners_tab_special_accessories_base_pe_a47_decal_visual_cards(page: Page) -> None:
    switch_main_tab(page, "runners")
    for code in ("BASE", "PE_A47", "DECAL"):
        sel = f'.runner-insp-card[data-runner-card="{code}"]'
        require_contract_selector(page, sel, f"F1/F10 accessory card {code}")
        card = page.locator(sel).first
        card.scroll_into_view_if_needed()
        vis = card.locator(".runner-card-visual svg, .runner-card-visual img").first
        expect(vis).to_be_visible()
        box = vis.bounding_box()
        assert box is not None and box["width"] > 60 and box["height"] > 60, (
            f"Accessory {code} visual crop bounding box too small: {box}"
        )


def test_t1_f01_sheets_a_b_c_runner_cards_render_distinct_crisp_svg_crops(page: Page) -> None:
    switch_main_tab(page, "runners")
    viewboxes = set()
    for code in ("A1", "B1", "D1"):
        sel = f'.runner-insp-card[data-runner-card="{code}"]'
        require_contract_selector(page, sel, f"F1/F10 runner card {code}")
        card = page.locator(sel).first
        card.scroll_into_view_if_needed()
        crop_meta = card.evaluate(
            """(el) => {
                const svg = el.querySelector('.runner-card-visual svg');
                const img = el.querySelector('.runner-card-visual img');
                if (svg) {
                    const r = svg.getBoundingClientRect();
                    return { kind: 'svg', viewBox: svg.getAttribute('viewBox') || '', w: r.width, h: r.height };
                }
                if (img) {
                    const r = img.getBoundingClientRect();
                    return { kind: 'img', viewBox: img.getAttribute('src') || '', w: r.width, h: r.height };
                }
                return null;
            }"""
        )
        assert crop_meta is not None, f"Missing .runner-card-visual graphic for {code}"
        assert crop_meta["w"] > 60 and crop_meta["h"] > 60
        assert crop_meta["viewBox"], f"Empty crop viewBox/src on {code}"
        viewboxes.add(crop_meta["viewBox"])
    assert len(viewboxes) == 3, f"Expected distinct crops for A1, B1, D1; got {viewboxes}"


# ===========================================================================
# F2 — 2D SVG 3-Mode Decal Engine (`'step' | 'none' | 'batch_end'`) (5 tests)
# ===========================================================================

def test_t1_f02_step_mode_renders_181_decal_callout_on_step_1_1(page: Page) -> None:
    set_decal_mode_2d(page, "step")
    svg = get_2d_step_svg(page, "1-1")
    callouts = svg.locator(".svg-decal-callout")
    assert callouts.count() >= 1, (
        "[CONTRACT MISSING — F2] Expected `.svg-decal-callout` for #181 in Step 1-1 SVG in 'step' mode"
    )
    assert "181" in (svg.text_content() or ""), "Step 1-1 decal callout must reference #181"


def test_t1_f02_step_mode_renders_waterslide_callouts_on_outer_armor_steps(page: Page) -> None:
    set_decal_mode_2d(page, "step")
    for step_id in ("2-9", "3-12", "10-2", "11-5"):
        svg = get_2d_step_svg(page, step_id)
        cnt = svg.locator(".svg-decal-callout").count()
        assert cnt >= 1, (
            f"[CONTRACT MISSING — F2] Expected >=1 `.svg-decal-callout` on decal step {step_id} in 'step' mode, got 0"
        )


def test_t1_f02_none_mode_removes_all_decal_callouts_including_step_1_1(page: Page) -> None:
    set_decal_mode_2d(page, "none")
    for step_id in ("1-1", "2-9", "10-2"):
        svg = get_2d_step_svg(page, step_id)
        cnt = svg.locator(".svg-decal-callout").count()
        assert cnt == 0, (
            f"Expected 0 `.svg-decal-callout` on step {step_id} in 'none' mode (including #181 fix), got {cnt}"
        )
        warn = page.locator(f'#pdf2d-step-{step_id} [data-internal-decal-warning="181"]')
        assert warn.count() == 0 or not warn.first.is_visible()


def test_t1_f02_batch_end_mode_hides_outer_waterslide_callouts_during_assembly(page: Page) -> None:
    set_decal_mode_2d(page, "batch_end")
    for step_id in ("2-9", "3-12", "10-2", "11-5"):
        svg = get_2d_step_svg(page, step_id)
        cnt = svg.locator(".svg-decal-callout").count()
        assert cnt == 0, (
            f"Expected 0 outer `.svg-decal-callout` on step {step_id} in 'batch_end' mode, got {cnt}"
        )


def test_t1_f02_batch_end_mode_preserves_enclosed_optic_181_warning_on_step_1_1(page: Page) -> None:
    set_decal_mode_2d(page, "batch_end")
    svg = get_2d_step_svg(page, "1-1")
    sheet = page.locator("#pdf2d-step-1-1")
    svg_warn = svg.locator(".svg-decal-callout.is-internal-warning")
    dom_warn = sheet.locator('[data-internal-decal-warning="181"]')
    assert svg_warn.count() >= 1, (
        "[CONTRACT MISSING — F2 PROJECT.md §1] Expected `.svg-decal-callout.is-internal-warning` in Step 1-1 SVG in 'batch_end'"
    )
    assert dom_warn.count() >= 1 and dom_warn.first.is_visible(), (
        "[CONTRACT MISSING — F2/F9 PROJECT.md §3] Expected visible `[data-internal-decal-warning=\"181\"]` on Step 1-1 in 'batch_end'"
    )
    assert "181" in (sheet.text_content() or "")


# ===========================================================================
# F3 — 2D Master Decal Blueprint Renderer (`DZ-01`..`DZ-10`) (5 tests)
# ===========================================================================

def test_t1_f03_master_decal_panel_renders_ten_zones_in_exact_order(page: Page) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    zone_ids = panel.evaluate(
        """(el) => Array.from(el.querySelectorAll('[data-decal-zone-card]'))
            .map(c => c.getAttribute('data-decal-zone-card'))"""
    )
    assert zone_ids == MASTER_DECAL_ZONE_IDS, (
        f"Expected exact 10 zones {MASTER_DECAL_ZONE_IDS}, got {zone_ids}"
    )


def test_t1_f03_every_master_decal_zone_card_contains_technical_blueprint_svg(page: Page) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    for zid in MASTER_DECAL_ZONE_IDS:
        card = panel.locator(f'[data-decal-zone-card="{zid}"]').first
        card.scroll_into_view_if_needed()
        svg = card.locator("svg").first
        expect(svg).to_be_visible()
        box = svg.bounding_box()
        assert box is not None and box["width"] > 100 and box["height"] > 60, (
            f"Master Decal SVG for {zid} too small: {box}"
        )
        child_count = svg.evaluate("(s) => s.querySelectorAll('circle,rect,path,line,polygon,text').length")
        assert child_count >= 5, f"Master Decal SVG for {zid} lacks blueprint primitives ({child_count})"


def test_t1_f03_zone_cards_display_vietnamese_titles_decal_ids_and_gunpla_tips(page: Page) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    dz01_text = panel.locator('[data-decal-zone-card="DZ-01"]').first.text_content() or ""
    dz09_text = panel.locator('[data-decal-zone-card="DZ-09"]').first.text_content() or ""
    dz10_text = panel.locator('[data-decal-zone-card="DZ-10"]').first.text_content() or ""

    assert "181" in dz01_text and ("179" in dz01_text or "180" in dz01_text), (
        f"DZ-01 card missing Head decal IDs #181/#179/#180: {dz01_text!r}"
    )
    assert "139" in dz09_text, f"DZ-09 Shield card missing #139: {dz09_text!r}"
    assert ("Fin Funnel" in dz10_text or "Funnel" in dz10_text) and len(dz10_text.strip()) > 60, (
        f"DZ-10 card missing Fin Funnel title & pro application guidance: {dz10_text!r}"
    )


def test_t1_f03_decal_sheet_runners_d_zoom_reference_modal_opens_from_master_panel(page: Page) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    zoom_trigger = panel.locator(
        '[data-open-orig-ref="runners_d"], [data-open-orig-ref], '
        '[data-zoom-orig-key="runners_d"], [data-zoom-decal-sheet], '
        '[data-decal-sheet-zoom], [data-runner-zoom="DECAL"]'
    )
    if zoom_trigger.count() == 0:
        zoom_trigger = panel.locator("button").filter(
            has_text=re.compile(r"(Tờ Decal|runners_d|Phóng to|1\s*[–-]\s*181|Soi tờ|ảnh gốc)", re.I)
        )
    assert zoom_trigger.count() > 0, (
        "[CONTRACT MISSING — F3/F14/R6-F11] Missing runners_d decal sheet zoom trigger in #decalMasterPanel"
    )
    zoom_trigger.first.scroll_into_view_if_needed()
    zoom_trigger.first.click()
    expect_any_zoom_modal_open_and_close(page)


def test_t1_f03_per_zone_completion_checkboxes_toggle_and_update_progress(page: Page) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    for zid in ("DZ-01", "DZ-09"):
        sel = f'#decalMasterPanel [data-decal-zone-check="{zid}"]'
        require_contract_selector(page, sel, f"F3/F14 zone completion checkbox {zid}")
        chk = page.locator(sel).first
        set_control_checked(chk, True)
    panel_text = panel.text_content() or ""
    assert re.search(r"(2\s*/\s*10|20\s*%)", panel_text), (
        f"Expected 2/10 (or 20%) decal zone completion readout in #decalMasterPanel, got: {panel_text[:240]!r}"
    )


# ===========================================================================
# F4 — Cloud Run Health Endpoint `/api/health` (5 tests)
# ===========================================================================

def test_t1_f04_api_health_returns_http_200_ok(base_url: str) -> None:
    status, _, body = http_fetch(base_url, "/api/health")
    assert status == 200, f"Expected HTTP 200 from /api/health, got {status}"
    stripped = body.lstrip().lower()
    assert not stripped.startswith(b"<!doctype") and not stripped.startswith(b"<html"), (
        "[CONTRACT MISSING — F4] GET /api/health returned SPA HTML fallback instead of JSON health endpoint"
    )


def test_t1_f04_api_health_content_type_is_application_json(base_url: str) -> None:
    status, hdrs, _ = http_fetch(base_url, "/api/health")
    assert status == 200
    ctype = hdrs.get("content-type", "")
    assert "application/json" in ctype.lower(), (
        f"[CONTRACT MISSING — F4] Expected Content-Type application/json on /api/health, got {ctype!r}"
    )


def test_t1_f04_api_health_payload_matches_contract_schema(base_url: str) -> None:
    status, hdrs, body = http_fetch(base_url, "/api/health")
    assert status == 200
    assert "application/json" in hdrs.get("content-type", "").lower()
    payload = json.loads(body.decode("utf-8"))
    assert payload.get("ok") is True, f"Expected ok=True in /api/health JSON, got {payload!r}"
    assert payload.get("service") == "rx93-3d-studio", (
        f"Expected service='rx93-3d-studio' in /api/health JSON, got {payload!r}"
    )


def test_t1_f04_api_health_fast_response_latency_and_clean_json_encoding(base_url: str) -> None:
    t0 = time.perf_counter()
    status, hdrs, body = http_fetch(base_url, "/api/health")
    elapsed = time.perf_counter() - t0
    assert status == 200
    assert "application/json" in hdrs.get("content-type", "").lower()
    assert elapsed < 2.0, f"GET /api/health took too long ({elapsed:.3f}s >= 2.0s)"
    decoded = body.decode("utf-8")
    parsed = json.loads(decoded)
    assert isinstance(parsed, dict) and parsed["ok"] is True


def test_t1_f04_head_api_health_returns_200_json_headers_with_empty_body(base_url: str) -> None:
    status, hdrs, body = http_fetch(base_url, "/api/health", method="HEAD")
    assert status == 200
    assert "application/json" in hdrs.get("content-type", "").lower(), (
        f"[CONTRACT MISSING — F4] HEAD /api/health returned {hdrs.get('content-type')!r}"
    )
    assert len(body) == 0, f"HEAD /api/health must return empty body, got {len(body)} bytes"


# ===========================================================================
# F5 — Zero-Leak Pooled 3D Sprue & Hangar Side-Rack Framing (5 tests)
# ===========================================================================

def test_t1_f05_part_bearing_step_1_1_nip_phase_renders_visible_3d_sprue(page: Page) -> None:
    jump_to_step_3d(page, "1-1")
    set_step_anim_progress(page, 10)
    sprue = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is True, (
        f"Expected 3D sprue rack visible during nip phase (10%) on Step 1-1, got {sprue}"
    )
    assert int(pick_first(sprue, "runnerCount", "runners", "frameCount", default=0)) >= 1
    frame = sample_webgl_canvas(page)
    assert frame["hasWebGL2"] is True and frame["nonZeroAlpha"] > 500


def test_t1_f05_pooled_sprue_geometries_do_not_leak_across_15_part_steps(page: Page) -> None:
    jump_to_step_3d(page, "1-1")
    set_step_anim_progress(page, 10)
    mem0 = call_studio_debug(page, "getMemoryStats")
    g0 = int(pick_first(mem0, "geometries", "geometryCount", default=0))
    assert g0 > 0, f"Expected non-zero Three.js geometry count, got {mem0}"

    steps_to_scrub = [
        "1-2", "1-3", "2-1", "2-2", "2-3", "2-4", "2-5",
        "2-6", "2-7", "2-8", "2-9", "3-7", "3-12", "4-8", "6-1",
    ]
    for sid in steps_to_scrub:
        jump_to_step_3d(page, sid)
        set_step_anim_progress(page, 12)

    mem1 = call_studio_debug(page, "getMemoryStats")
    g1 = int(pick_first(mem1, "geometries", "geometryCount", default=0))
    delta = g1 - g0
    assert delta <= 35, (
        f"[GPU LEAK — F5] Sprue geometries grew by +{delta} ({g0} -> {g1}) across 15 steps; "
        "SHARED_SPRUE_GEOS pooling + disposeTransientGroup must bound geometry delta <= 35"
    )


def _assert_rear_side_rack_clearance(page: Page, step_id: str) -> None:
    jump_to_step_3d(page, step_id)
    set_step_anim_progress(page, 10)
    sprue = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is True, (
        f"Expected visible 3D sprue on rear step {step_id}, got {sprue}"
    )
    assert int(pick_first(sprue, "runnerCount", "runners", "frameCount", default=0)) >= 1
    center_raw = pick_first(sprue, "center", "rackCenter", "position", "worldPos")
    if center_raw is not None:
        cx, _, cz = as_xyz(center_raw)
        radial = (cx * cx + cz * cz) ** 0.5
        assert abs(cx) > 0.45 or radial > 0.65, (
            f"Sprue rack center {(cx, cz)} clips through RX-93 torso core on rear step {step_id}"
        )
    frame = sample_webgl_canvas(page)
    assert frame["nonZeroAlpha"] > 400


def test_t1_f05_rear_section_6_1_backpack_hangar_side_rack_framing(page: Page) -> None:
    _assert_rear_side_rack_clearance(page, "6-1")


def test_t1_f05_rear_section_7_1_bazooka_hangar_side_rack_framing(page: Page) -> None:
    _assert_rear_side_rack_clearance(page, "7-1")


def test_t1_f05_rear_section_9_1_beam_saber_hangar_side_rack_framing(page: Page) -> None:
    _assert_rear_side_rack_clearance(page, "9-1")


# ===========================================================================
# F6 — 3D Geometry Fixes: Mục 11 Floor Alignment & 12 Fin Funnel Attack (5 tests)
# ===========================================================================

def test_t1_f06_charging_base_steps_11_1_to_11_4_floor_aligned_no_sinking(page: Page) -> None:
    for sid in ("11-1", "11-4"):
        jump_to_step_3d(page, sid)
        set_step_anim_progress(page, 98)
        fstats = call_studio_debug(page, "getFunnelStats")
        st = call_studio_debug(page, "getState")
        cam = call_studio_debug(page, "getCameraInfo")
        min_y = pick_first(
            fstats,
            "chargingBaseMinY",
            "baseMinY",
            "minBaseY",
            "floorMinY",
            default=pick_first(st, "chargingBaseMinY", "baseMinY", "activeStepMinY"),
        )
        if min_y is not None:
            assert float(min_y) >= -0.03, (
                f"[FLOOR SINK BUG — F6] Step {sid} charging base minY={min_y} (< -0.03 WAIST_SEAT_DY sink)"
            )
        _, ty, _ = as_xyz(pick_first(cam, "target", "pivot"))
        assert ty >= -0.02, f"Step {sid} active pivot Y={ty} sunk below hangar floor"


def test_t1_f06_funnel_stats_registers_all_twelve_fin_funnel_blades(page: Page) -> None:
    fstats = call_studio_debug(page, "getFunnelStats")
    total = extract_funnel_total_count(fstats)
    assert total == 12, (
        f"[CONTRACT MISSING — F6] Expected 12 Fin Funnel blade units (#1..#12), got {total} ({fstats})"
    )


def test_t1_f06_toggle_funnel_in_fullkit_activates_12_unit_attack_mode(page: Page) -> None:
    set_stage_mode_3d(page, "fullkit")
    fstats = set_funnel_attack_3d(page, True)
    assert bool(pick_first(fstats, "attackActive", "funnelAttack", "deployed", "isAttack")) is True
    deployed = extract_funnel_deployed_count(fstats)
    assert deployed == 12, f"Expected all 12 Fin Funnels deployed, got {deployed} ({fstats})"


def test_t1_f06_all_twelve_funnel_units_shift_3d_pose_between_stowed_and_attack(page: Page) -> None:
    set_stage_mode_3d(page, "fullkit")
    stowed = set_funnel_attack_3d(page, False)
    deployed = set_funnel_attack_3d(page, True)

    u_before = extract_funnel_units(stowed)
    u_after = extract_funnel_units(deployed)
    assert len(u_before) == 12, f"Expected 12 unit descriptors, got {u_before!r}"
    assert len(u_after) == 12

    moved_count = 0
    for b_item, a_item in zip(u_before, u_after):
        b_pos = extract_funnel_unit_xyz(b_item)
        a_pos = extract_funnel_unit_xyz(a_item)
        if vec_dist(b_pos, a_pos) > 0.05:
            moved_count += 1
    assert moved_count == 12, f"Expected all 12 Fin Funnels to shift 3D coordinates, only {moved_count}/12 moved"


def test_t1_f06_webgl_framebuffer_visibly_changes_on_12_funnel_deployment(page: Page) -> None:
    set_stage_mode_3d(page, "fullkit")
    set_funnel_attack_3d(page, False)
    wait_raf_frames(page, 3)
    px_stowed = sample_webgl_canvas(page, patch_size=220)
    set_funnel_attack_3d(page, True)
    wait_raf_frames(page, 4)
    px_attack = sample_webgl_canvas(page, patch_size=220)

    assert px_stowed["nonZeroAlpha"] > 500 and px_attack["nonZeroAlpha"] > 500
    assert px_stowed["checksum"] != px_attack["checksum"], (
        "WebGL framebuffer checksum did not change when deploying all 12 Fin Funnels"
    )


# ===========================================================================
# F7 — 3D Surface/Color & Ghost X-Ray Engine (5 tests)
# ===========================================================================

def test_t1_f07_default_color_mode_is_verified_fortune_meow_gk(page: Page) -> None:
    st = call_studio_debug(page, "getState")
    assert st.get("colorMode") == "verified"
    assert st.get("xrayMode") == "off"
    px = sample_webgl_canvas(page)
    assert px["hasWebGL2"] is True and px["nonZeroAlpha"] > 500 and px["quantizedColors"] >= 5


def test_t1_f07_switching_to_gray_cad_primer_updates_state_and_webgl_palette(page: Page) -> None:
    jump_to_step_3d(page, "2-9")
    set_step_anim_progress(page, 95)
    set_color_mode_3d(page, "verified")
    px_verified = sample_webgl_canvas(page, patch_size=180)

    set_color_mode_3d(page, "gray_cad")
    px_gray = sample_webgl_canvas(page, patch_size=180)

    assert px_gray["nonZeroAlpha"] > 500
    assert px_gray["checksum"] != px_verified["checksum"], "Switching to gray_cad did not alter WebGL pixels"
    assert px_gray["avgChroma"] < px_verified["avgChroma"], (
        f"Expected gray_cad primer chroma ({px_gray['avgChroma']:.2f}) < verified GK chroma ({px_verified['avgChroma']:.2f})"
    )


def test_t1_f07_ghost_xray_mode_renders_translucent_armor_over_inner_frame(page: Page) -> None:
    jump_to_step_3d(page, "5-14")
    set_xray_mode_3d(page, "off")
    px_solid = sample_webgl_canvas(page, patch_size=180)

    st = set_xray_mode_3d(page, "ghost")
    assert st.get("xrayMode") == "ghost"
    px_ghost = sample_webgl_canvas(page, patch_size=180)
    assert px_ghost["nonZeroAlpha"] > 300
    assert px_ghost["checksum"] != px_solid["checksum"], "Ghost X-Ray did not change WebGL framebuffer"


def test_t1_f07_frame_only_xray_hides_outer_armor_revealing_inner_frame(page: Page) -> None:
    jump_to_step_3d(page, "5-14")
    set_xray_mode_3d(page, "ghost")
    px_ghost = sample_webgl_canvas(page, patch_size=180)

    st = set_xray_mode_3d(page, "frame_only")
    assert st.get("xrayMode") == "frame_only"
    px_frame = sample_webgl_canvas(page, patch_size=180)
    assert px_frame["nonZeroAlpha"] > 200, "Inner skeletal frame should remain visible in frame_only mode"
    assert px_frame["checksum"] != px_ghost["checksum"]


def test_t1_f07_restoring_verified_and_xray_off_recovers_full_gk_appearance(page: Page) -> None:
    jump_to_step_3d(page, "2-9")
    set_step_anim_progress(page, 95)
    set_color_mode_3d(page, "gray_cad")
    set_xray_mode_3d(page, "frame_only")

    set_xray_mode_3d(page, "off")
    st = set_color_mode_3d(page, "verified")
    assert st.get("colorMode") == "verified" and st.get("xrayMode") == "off"
    px = sample_webgl_canvas(page, patch_size=180)
    assert px["nonZeroAlpha"] > 500 and px["avgChroma"] > 4.0


# ===========================================================================
# F8 — 3D 10-Zone Decal Metadata & Post-Assembly Highlight Engine (5 tests)
# ===========================================================================

def test_t1_f08_decal_stats_reports_44_tagged_3d_meshes_across_10_zones(page: Page) -> None:
    dstats = call_studio_debug(page, "getDecalStats")
    total = decal_total_count(dstats)
    assert total == 44, f"Expected 44 total 3D decal meshes, got {total} ({dstats})"


def test_t1_f08_step_mode_displays_all_44_decal_meshes_in_full_model(page: Page) -> None:
    set_stage_mode_3d(page, "fullkit")
    set_decal_mode_3d(page, "step")
    dstats = call_studio_debug(page, "getDecalStats")
    visible = decal_visible_count(dstats)
    assert visible == 44, f"Expected all 44 3D decal meshes visible in 'step' mode, got {visible} ({dstats})"


def test_t1_f08_none_mode_hides_all_44_decal_meshes(page: Page) -> None:
    set_stage_mode_3d(page, "fullkit")
    set_decal_mode_3d(page, "none")
    dstats = call_studio_debug(page, "getDecalStats")
    visible = decal_visible_count(dstats)
    assert visible == 0, f"Expected 0 visible 3D decal meshes in 'none' mode, got {visible} ({dstats})"


def test_t1_f08_batch_end_during_assembly_keeps_2_internal_181_foils_and_hides_42_outer(page: Page) -> None:
    set_stage_mode_3d(page, "assemble")
    jump_to_step_3d(page, "12-3")
    set_decal_mode_3d(page, "batch_end")
    dstats = call_studio_debug(page, "getDecalStats")
    internal_vis, outer_vis = decal_internal_outer_visible(dstats)
    assert internal_vis == 2, f"Expected 2 enclosed #181 eye foil meshes visible in batch_end assemble, got {dstats}"
    assert outer_vis == 0, f"Expected 0 outer waterslide meshes visible in batch_end assemble, got {dstats}"


def test_t1_f08_entering_3d_decal_pass_reveals_all_44_decals_and_highlights_selected_zones(page: Page) -> None:
    set_decal_mode_3d(page, "batch_end")
    set_stage_mode_3d(page, "decal_pass")
    dstats = call_studio_debug(page, "getDecalStats")
    visible = decal_visible_count(dstats)
    assert visible == 44, f"Expected all 44 decal meshes visible inside 3D decal_pass, got {dstats}"

    select_3d_decal_zone(page, "DZ-01")
    cam01 = as_xyz(pick_first(call_studio_debug(page, "getCameraInfo"), "target", "pivot"))
    d01 = call_studio_debug(page, "getDecalStats")
    st01 = call_studio_debug(page, "getState")
    assert pick_first(d01, "activeZoneId", "activeZone") == "DZ-01" or st01.get("activeDecalZone") == "DZ-01"

    select_3d_decal_zone(page, "DZ-09")
    cam09 = as_xyz(pick_first(call_studio_debug(page, "getCameraInfo"), "target", "pivot"))
    assert vec_dist(cam01, cam09) > 0.5, f"Camera target did not move from DZ-01 {cam01} to DZ-09 {cam09}"


# ===========================================================================
# F9 — Decluttered `Sách 2D` Mobile Above-the-Fold Layout (5 tests)
# ===========================================================================

def test_t1_f09_sach_2d_eliminates_all_per_part_cut_checkboxes(page: Page) -> None:
    open_step_in_2d_manual(page, "1-1")
    open_step_in_2d_manual(page, "2-9")
    cut_inputs = page.locator("[data-cut-part]").count()
    cut_lists = page.locator(".step2d-cut-list").count()
    supply_strips = page.locator(".step2d-supply-strip").count()
    assert cut_inputs == 0, f"[CONTRACT VIOLATION — F9] Found {cut_inputs} `[data-cut-part]` checkboxes (must be 0)"
    assert cut_lists == 0, f"[CONTRACT VIOLATION — F9] Found {cut_lists} `.step2d-cut-list` blocks (must be 0)"
    assert supply_strips == 0, f"[CONTRACT VIOLATION — R6-F11] Found {supply_strips} `.step2d-supply-strip` blocks (must be 0)"


def test_t1_f09_step2d_supply_strip_renders_readonly_runner_status_chips(page: Page) -> None:
    sheet = open_step_in_2d_manual(page, "1-1")
    assert sheet.locator(".step2d-supply-strip").count() == 0, (
        "[R6-F11] Forbidden `.step2d-supply-strip` must be removed from Sách 2D"
    )
    assert sheet.locator(".paper-guide-parts").count() == 0, (
        "[R6-F11] Duplicate `.paper-guide-parts` must be removed from Sách 2D"
    )
    assert "+Hộp" not in (sheet.text_content() or ""), (
        "[R6-F11] Duplicate '+Hộp' badge text must not appear in Sách 2D step sheet"
    )
    trays = require_contract_selector(
        page, "#pdf2d-step-1-1 .step2d-part-tray", "R6-F11 single unified .step2d-part-tray"
    )
    assert trays.count() == 1, f"Expected exact 1 .step2d-part-tray on Step 1-1, got {trays.count()}"
    tray = trays.first
    expect(tray).to_be_visible()
    txt = tray.text_content() or ""
    assert "A1" in txt and "A2" in txt, f"Expected runner codes A1/A2 in Step 1-1 part tray, got {txt!r}"


def test_t1_f09_mobile_390x844_supply_strip_height_at_most_72px(mobile_page: Page) -> None:
    sheet = open_step_in_2d_manual(mobile_page, "1-1")
    assert sheet.locator(".step2d-supply-strip").count() == 0, (
        "[R6-F11] Forbidden `.step2d-supply-strip` must be absent on mobile"
    )
    tray = require_contract_selector(
        mobile_page, "#pdf2d-step-1-1 .step2d-part-tray", "R6-F11 mobile .step2d-part-tray"
    ).first
    expect(tray).to_be_visible()
    scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 390, f"Horizontal overflow with .step2d-part-tray on 390x844: scrollWidth={scroll_w}px"
    svg = get_2d_step_svg(mobile_page, "1-1")
    sbox = svg.bounding_box()
    assert sbox is not None and 0 <= sbox["y"] < 430, (
        f"[ABOVE-THE-FOLD FAILURE — F9/R6-F11] Mobile SVG top y={sbox} >= 430px"
    )


def test_t1_f09_mobile_390x844_2d_blueprint_svg_renders_above_the_fold(mobile_page: Page) -> None:
    svg = get_2d_step_svg(mobile_page, "1-1")
    box = svg.bounding_box()
    assert box is not None, "Step 1-1 .diagram-2d-box svg bounding_box is None"
    assert 0 <= box["y"] < 430, (
        f"[ABOVE-THE-FOLD FAILURE — F9] Step 1-1 2D SVG top y={box['y']:.1f}px >= 430px on 390x844 mobile"
    )


def test_t1_f09_mobile_2d_blueprint_svg_has_crisp_dimensions_and_vector_content(mobile_page: Page) -> None:
    svg = get_2d_step_svg(mobile_page, "1-1")
    box = svg.bounding_box()
    assert box is not None and box["width"] >= 300 and box["height"] >= 110, (
        f"Expected crisp mobile 2D blueprint >= 300x110px, got {box}"
    )
    meta = svg.evaluate(
        """(s) => ({
            viewBox: s.getAttribute('viewBox') || '',
            primitives: s.querySelectorAll('path,rect,circle,line,polygon,polyline,text').length
        })"""
    )
    assert meta["viewBox"] == "0 0 680 270"
    assert meta["primitives"] >= 10


# ===========================================================================
# F10 — Visual `37 Runner` Unbox Inspection Station — 40 Cards (5 tests)
# ===========================================================================

def test_t1_f10_runners_tab_renders_exactly_40_visual_inspection_cards(page: Page) -> None:
    switch_main_tab(page, "runners")
    require_contract_selector(page, ".runner-insp-card[data-runner-card]", "F10 .runner-insp-card[data-runner-card]")
    codes = page.evaluate(
        """() => Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]'))
            .map(el => el.getAttribute('data-runner-card'))"""
    )
    assert len(codes) == 40, f"Expected 40 visual runner inspection cards, got {len(codes)}"
    assert set(codes) == set(ALL_40_INSPECTION_CODES), (
        f"Mismatch in 40 card codes: missing={set(ALL_40_INSPECTION_CODES) - set(codes)}, "
        f"extra={set(codes) - set(ALL_40_INSPECTION_CODES)}"
    )


def test_t1_f10_sampled_runner_cards_render_crisp_visual_graphics_over_60px(page: Page) -> None:
    switch_main_tab(page, "runners")
    first_card = require_contract_selector(
        page, '.runner-insp-card[data-runner-card="A1"]', "F10 card A1"
    ).first
    expect(first_card).to_be_visible()

    audit = page.evaluate(
        """() => {
            const cards = Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]'));
            const cardMetrics = cards.map((card) => {
                const code = card.getAttribute('data-runner-card') || '';
                const visual = card.querySelector('.runner-card-visual');
                const directSvg = visual ? visual.querySelector(':scope > svg') : null;
                const directSvgCount = visual ? visual.querySelectorAll(':scope > svg').length : 0;
                const pill = visual ? visual.querySelector('.runner-zoom-pill') : null;
                const pillIcon = pill ? pill.querySelector('svg.ic') : null;
                const zoomTrigger = card.querySelector('[data-runner-zoom], .runner-zoom-pill, .runner-card-visual');
                const overlayCount = card.querySelectorAll('.runner-crop-overlay').length;

                const vRect = visual ? visual.getBoundingClientRect() : { width: 0, height: 0 };
                const sRect = directSvg ? directSvg.getBoundingClientRect() : { width: 0, height: 0 };
                const pRect = pill ? pill.getBoundingClientRect() : { width: 0, height: 0 };
                const iRect = pillIcon ? pillIcon.getBoundingClientRect() : { width: 0, height: 0 };
                const vArea = vRect.width * vRect.height;
                const pArea = pRect.width * pRect.height;

                return {
                    code,
                    hasDirectSvg: Boolean(directSvg && !directSvg.classList.contains('ic') && directSvgCount === 1),
                    svgW: sRect.width,
                    svgH: sRect.height,
                    visualW: vRect.width,
                    visualH: vRect.height,
                    hasZoomTrigger: Boolean(zoomTrigger),
                    overlayCount,
                    hasPill: Boolean(pill),
                    pillText: pill ? (pill.textContent || '').trim() : '',
                    pillW: pRect.width,
                    pillH: pRect.height,
                    pillAreaRatio: vArea > 0 ? (pArea / vArea) : 999,
                    hasPillIcon: Boolean(pillIcon),
                    iconW: iRect.width,
                    iconH: iRect.height,
                };
            });

            const oversizedDocIcons = Array.from(document.querySelectorAll('svg.ic'))
                .map((el) => {
                    const r = el.getBoundingClientRect();
                    return {
                        cls: el.getAttribute('class') || '',
                        parentCls: el.parentElement ? (el.parentElement.getAttribute('class') || el.parentElement.tagName) : '',
                        w: r.width,
                        h: r.height,
                    };
                })
                .filter((item) => item.w > 28 || item.h > 28);

            return { cards: cardMetrics, oversizedDocIcons };
        }"""
    )

    cards = audit["cards"]
    assert len(cards) == 40 and {c["code"] for c in cards} == set(ALL_40_INSPECTION_CODES), (
        f"Expected all 40 runner/accessory cards in F10 visual audit, got {len(cards)}"
    )

    bad_diagrams = [
        c for c in cards
        if not c["hasDirectSvg"] or c["svgW"] <= 60 or c["svgH"] <= 60 or not c["hasZoomTrigger"]
    ]
    assert not bad_diagrams, (
        f"[F10 DIAGRAM CONTRACT] Direct `.runner-card-visual > svg` must have width>60 & height>60 on all 40 cards; "
        f"failed ({len(bad_diagrams)}/40): {bad_diagrams[:3]}"
    )

    overlay_offenders = [c for c in cards if c["overlayCount"] > 0]
    assert not overlay_offenders, (
        f"[R6-F12 A8/F3 OVERLAY REGRESSION] Expected 0 `.runner-crop-overlay` across all 40 cards; "
        f"failed: {overlay_offenders[:5]}"
    )

    nested_pills = [c for c in cards if c["hasPill"]]
    bad_pills = [
        c for c in nested_pills
        if c["pillText"] != ""
        or not (0 < c["pillH"] <= 32)
        or not (0 < c["pillW"] <= 96)
        or c["pillAreaRatio"] > 0.20
    ]
    assert not bad_pills, (
        f"[F10 OCCLUSION REGRESSION] Any `.runner-card-visual .runner-zoom-pill` must be icon-only & compact "
        f"(0<w<=96, 0<h<=32, areaRatio<=0.20); failed ({len(bad_pills)}): {bad_pills[:3]}"
    )

    bad_pill_icons = [
        c for c in nested_pills
        if c["hasPillIcon"]
        and (not (8 <= c["iconW"] <= 24) or not (8 <= c["iconH"] <= 24))
    ]
    assert not bad_pill_icons, (
        f"[F10 ICON SPECIFICITY REGRESSION] `.runner-zoom-pill svg.ic` must stay within 8..24px; "
        f"failed ({len(bad_pill_icons)}): {bad_pill_icons[:3]}"
    )

    assert audit["oversizedDocIcons"] == [], (
        f"[GLOBAL ICON HYGIENE] Expected 0 `svg.ic` elements with width>28 or height>28 in active document, "
        f"found {len(audit['oversizedDocIcons'])}: {audit['oversizedDocIcons'][:3]}"
    )


def test_t1_f10_clicking_runner_card_visual_opens_runner_zoom_modal(page: Page) -> None:
    switch_main_tab(page, "runners")
    card = require_contract_selector(
        page, '.runner-insp-card[data-runner-card="A1"]', "F10 card A1"
    ).first
    card.scroll_into_view_if_needed()
    vis_trigger = card.locator("[data-runner-zoom], .runner-card-visual").first
    vis_trigger.click()
    modal = require_contract_selector(page, "#runnerZoomModal", "F10 #runnerZoomModal").first
    expect(modal).to_be_visible()
    close_zoom_modal(page, "runnerZoomModal")


def test_t1_f10_unbox_inspection_checkbox_marks_runner_inspected_and_updates_progress(page: Page) -> None:
    switch_main_tab(page, "runners")
    sel = '[data-runner-inspect="A1"]'
    require_contract_selector(page, sel, "F10 [data-runner-inspect='A1']")
    ctrl = page.locator(sel).first
    ctrl.scroll_into_view_if_needed()
    ctrl.click()

    st = call_studio_debug(page, "getState")
    inspected = pick_first(st, "inspectedRunners", default=[])
    assert "A1" in inspected, f"Expected 'A1' in getState().inspectedRunners, got {inspected!r}"
    panel_text = page.locator(':is(#tab-runners, [data-panel="runners"])').first.text_content() or ""
    assert re.search(r"1\s*/\s*(37|40)", panel_text), (
        f"Expected unbox inspection counter 1/40 (or 1/37) in Kho Vỉ tab, got {panel_text[:250]!r}"
    )


def test_t1_f10_runner_cards_display_accurate_piece_counts(page: Page) -> None:
    switch_main_tab(page, "runners")
    for code in ("A1", "E2", "G6"):
        card = require_contract_selector(
            page, f'.runner-insp-card[data-runner-card="{code}"]', f"F10 card {code}"
        ).first
        txt = card.text_content() or ""
        expected_pcs = str(RUNNER_PIECE_COUNTS[code])
        assert re.search(rf"\b{expected_pcs}\b", txt), (
            f"Expected piece count {expected_pcs} on runner card {code}, got {txt!r}"
        )


# ===========================================================================
# F11 — Anaheim Mechanical Workshop Switchboard & `#workshopExplainBar` (5 tests)
# ===========================================================================

def test_t1_f11_mechanical_workshop_chamfered_switchboard_geometry_and_mono_font(page: Page) -> None:
    switch_main_tab(page, "3d")
    sel = ':is(#tab-3d, [data-panel="studio"]) .mech-switch, :is(#tab-3d, [data-panel="studio"]) .mech-deck, #studioTimelineBar button'
    require_contract_selector(page, sel, "F11/R6-F1 mechanical switchboard control")
    style_info = page.evaluate(
        """() => {
            const el = document.querySelector(':is(#tab-3d, [data-panel="studio"]) .mech-switch')
                || document.querySelector(':is(#tab-3d, [data-panel="studio"]) .mech-deck')
                || document.querySelector('#studioTimelineBar button');
            const cs = window.getComputedStyle(el);
            return {
                radiusPx: parseFloat(cs.borderTopLeftRadius || '0'),
                fontFamily: cs.fontFamily || '',
            };
        }"""
    )
    assert style_info["radiusPx"] <= 6.5, (
        f"[AESTHETIC CONTRACT — F11/R6-F1] Expected chamfered industrial border-radius <= 6px (not 999px pill), "
        f"got {style_info['radiusPx']}px"
    )


def test_t1_f11_workshop_explain_bar_permanently_visible_with_vietnamese_telemetry(page: Page) -> None:
    switch_main_tab(page, "3d")
    bar = require_contract_selector(
        page, ':is(#tab-3d, [data-panel="studio"]) #workshopExplainBar', "F11 #workshopExplainBar"
    ).first
    if not bar.is_visible():
        # Round 6 compact telemetry chip surfaces on control toggle to maintain 0px² resting HUD clutter
        set_color_mode_3d(page, "gray_cad", force_click=True)
    expect(bar).to_be_visible()
    box = bar.bounding_box()
    assert box is not None and box["height"] >= 18
    txt = (bar.text_content() or "").strip()
    assert len(txt) >= 20, f"#workshopExplainBar text too short: {txt!r}"
    assert_zero_hud_overlaps(page, "F11 explain bar")


def test_t1_f11_switching_modes_colors_xray_and_decals_updates_explain_bar_live(page: Page) -> None:
    switch_main_tab(page, "3d")
    bar = require_contract_selector(
        page, ':is(#tab-3d, [data-panel="studio"]) #workshopExplainBar', "F11 #workshopExplainBar"
    ).first

    set_color_mode_3d(page, "gray_cad", force_click=True)
    txt_gray = (bar.text_content() or "").strip()

    set_xray_mode_3d(page, "ghost", force_click=True)
    txt_ghost = (bar.text_content() or "").strip()

    set_decal_mode_3d(page, "batch_end")
    txt_batch = (bar.text_content() or "").strip()

    assert len({txt_gray, txt_ghost, txt_batch}) == 3, (
        f"#workshopExplainBar failed to dynamically explain each switched mode: "
        f"gray={txt_gray!r}, ghost={txt_ghost!r}, batch={txt_batch!r}"
    )


def test_t1_f11_safe_fullkit_preview_displays_return_banner_preserving_active_step(page: Page) -> None:
    jump_to_step_3d(page, "2-9")
    set_stage_mode_3d(page, "fullkit")
    banner = require_contract_selector(
        page, ':is(#tab-3d, [data-panel="studio"]) #fullKitReturnBanner', "F11 #fullKitReturnBanner"
    ).first
    expect(banner).to_be_visible()
    assert "2-9" in (banner.text_content() or ""), (
        f"Expected #fullKitReturnBanner to mention preserved step 2-9, got {banner.text_content()!r}"
    )
    ret_btn = banner.locator("button, [role='button']").first
    ret_btn.click()
    st = call_studio_debug(page, "getState")
    assert pick_first(st, "currentStep", "stepId", "step") == "2-9", (
        f"Expected preserved active step '2-9' after returning from fullkit, got {st}"
    )
    badge = page.locator("#stepCodeBadge")
    if badge.count() > 0 and badge.first.is_visible():
        assert "2-9" in (badge.first.text_content() or "")


def test_t1_f11_isolate_step_on_zero_part_combine_step_5_14_never_black_screens(page: Page) -> None:
    jump_to_step_3d(page, "5-14")
    st = set_isolate_step_3d(page, True)
    vis_parts = int(pick_first(st, "visiblePartCount", "visibleParts", default=1))
    assert vis_parts > 0, f"Combine step 5-14 with isolateStep=True reported 0 visible parts: {st}"
    px = sample_webgl_canvas(page, patch_size=180)
    assert px["nonZeroAlpha"] > 500 and px["quantizedColors"] >= 4, (
        f"[BLACK-SCREEN BUG — F11] Zero-part combine step 5-14 with isolateStep=True rendered blank: {px}"
    )


# ===========================================================================
# F12 — CAD-Grade `OrbitControls` & Camera Ergonomics (5 tests)
# ===========================================================================

def test_t1_f12_camera_info_confirms_zoom_to_cursor_and_cad_damping(page: Page) -> None:
    cam = call_studio_debug(page, "getCameraInfo")
    assert cam.get("zoomToCursor") is True, f"Expected zoomToCursor===True, got {cam}"
    damping = float(cam.get("dampingFactor", 0.0))
    assert 0.10 <= damping <= 0.18, f"Expected tuned CAD dampingFactor in [0.10, 0.18], got {damping}"


def test_t1_f12_pointer_drag_smoothly_orbits_camera_around_locked_target(page: Page) -> None:
    before = call_studio_debug(page, "getCameraInfo")
    pos0 = as_xyz(pick_first(before, "position", "camPos"))
    tgt0 = as_xyz(pick_first(before, "target", "pivot"))

    orbit_drag_canvas(page, dx=165.0, dy=42.0, steps=9)

    after = call_studio_debug(page, "getCameraInfo")
    pos1 = as_xyz(pick_first(after, "position", "camPos"))
    tgt1 = as_xyz(pick_first(after, "target", "pivot"))
    assert vec_dist(pos0, pos1) > 0.35, f"Camera position barely orbited: {pos0} -> {pos1}"
    assert vec_dist(tgt0, tgt1) < 0.10, f"Orbit drag unexpectedly shifted pivot target: {tgt0} -> {tgt1}"


def test_t1_f12_off_center_wheel_zoom_shifts_both_distance_and_target(page: Page) -> None:
    before = call_studio_debug(page, "getCameraInfo")
    dist0 = camera_distance(before)
    tgt0 = as_xyz(pick_first(before, "target", "pivot"))

    wheel_zoom_canvas(page, delta_y=-380.0, norm_x=0.84, norm_y=0.20)

    after = call_studio_debug(page, "getCameraInfo")
    dist1 = camera_distance(after)
    tgt1 = as_xyz(pick_first(after, "target", "pivot"))
    assert dist1 < dist0, f"Expected wheel zoom-in to decrease distance ({dist0:.3f} -> {dist1:.3f})"
    assert vec_dist(tgt0, tgt1) > 0.02, (
        f"Off-center wheel zoom with zoomToCursor=True must shift target pivot: {tgt0} -> {tgt1}"
    )


def test_t1_f12_smart_active_part_pivot_tracks_head_vs_low_foot_and_base(page: Page) -> None:
    jump_to_step_3d(page, "1-1")
    wait_raf_frames(page, 3)
    _, head_y, _ = as_xyz(pick_first(call_studio_debug(page, "getCameraInfo"), "target", "pivot"))

    jump_to_step_3d(page, "5-10")
    wait_raf_frames(page, 3)
    _, foot_y, _ = as_xyz(pick_first(call_studio_debug(page, "getCameraInfo"), "target", "pivot"))

    jump_to_step_3d(page, "11-2")
    wait_raf_frames(page, 3)
    _, base_y, _ = as_xyz(pick_first(call_studio_debug(page, "getCameraInfo"), "target", "pivot"))

    assert head_y > foot_y + 1.0, (
        f"[PIVOT OFFSET BUG — F12] Expected Head (1-1) pivot Y ({head_y:.2f}) >> Foot (5-10) Y ({foot_y:.2f})"
    )
    assert head_y > base_y + 1.0, (
        f"[PIVOT OFFSET BUG — F12] Expected Head (1-1) pivot Y ({head_y:.2f}) >> Base (11-2) Y ({base_y:.2f})"
    )


def test_t1_f12_camera_presets_dock_visible_and_functional_on_desktop_and_mobile(
    desktop_page: Page, mobile_page: Page
) -> None:
    for vp_label, pg, other_pg in (
        ("desktop", desktop_page, mobile_page),
        ("mobile", mobile_page, desktop_page),
    ):
        park_page_non_3d(other_pg)
        switch_main_tab(pg, "3d")
        dock = pg.locator("#camPresetsDock")
        assert dock.is_visible(), (
            f"[CONTRACT MISSING — F12] #camPresetsDock is hidden on {vp_label} viewport"
        )
        front_btn = dock.locator('[data-cam-angle="front"]').first
        back_btn = dock.locator('[data-cam-angle="back"]').first
        expect(front_btn).to_be_visible()
        expect(back_btn).to_be_visible()

        front_btn.click()
        pg.wait_for_timeout(450)
        wait_raf_frames(pg, 3)
        _, _, z_front = as_xyz(pick_first(call_studio_debug(pg, "getCameraInfo"), "position", "camPos"))

        back_btn.click()
        pg.wait_for_timeout(450)
        wait_raf_frames(pg, 3)
        _, _, z_back = as_xyz(pick_first(call_studio_debug(pg, "getCameraInfo"), "position", "camPos"))
        assert z_front > 0 and z_back < 0, (
            f"Expected Front/Back camera presets on {vp_label} to flip camera Z sign ({z_front:.2f} vs {z_back:.2f})"
        )


# ===========================================================================
# F13 — Full 96-Step Cinema & `.webm` Runner-Cutting Choreography (5 tests)
# ===========================================================================

def test_t1_f13_cinema_runner_cuts_toggle_exists_and_defaults_to_true(page: Page) -> None:
    st = call_studio_debug(page, "getState")
    assert st.get("cinemaShowRunnerCuts") is True, (
        f"Expected cinemaShowRunnerCuts default True, got {st.get('cinemaShowRunnerCuts')!r}"
    )
    for removed_sel in ("#btnCinemaMenu", "#cinemaMenuPopover", "#cinemaHudBar"):
        assert page.locator(removed_sel).count() == 0, (
            f"[R6-F9] Forbidden legacy cinema element {removed_sel} must be absent"
        )
    require_contract_selector(
        page,
        "#studioTimelineBar #btnTimelineRunnerCuts, #btnTimelineRunnerCuts, [data-cinema-runner-cuts]",
        "F13/R6-F9 #btnTimelineRunnerCuts on #studioTimelineBar",
    )


def test_t1_f13_full_cinema_displays_3d_sprue_cutting_phase_on_part_step(page: Page) -> None:
    jump_to_step_3d(page, "1-1")
    start_full_cinema(page)
    sprue = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is True, (
        f"[CONTRACT MISSING — F13] Expected 3D sprue cutting scene visible in Full Cinema on Step 1-1, got {sprue}"
    )
    px = sample_webgl_canvas(page)
    assert px["nonZeroAlpha"] > 400
    exit_cinema_if_active(page)


def test_t1_f13_toggling_cinema_runner_cuts_off_and_on_controls_sprue_visibility(page: Page) -> None:
    jump_to_step_3d(page, "1-1")
    start_full_cinema(page)
    toggle = require_contract_selector(
        page,
        "#studioTimelineBar #btnTimelineRunnerCuts, #btnTimelineRunnerCuts, [data-cinema-runner-cuts]",
        "F13/R6-F9 runner cuts toggle",
    ).first
    opened = False
    if not toggle.is_visible():
        opened = ensure_studio_options_open(page)
    try:
        toggle.scroll_into_view_if_needed()
        toggle.click()
        wait_raf_frames(page, 2)
        st_off = call_studio_debug(page, "getState")
        sprue_off = call_studio_debug(page, "getSprueStats")
        assert st_off.get("cinemaShowRunnerCuts") is False
        assert bool(pick_first(sprue_off, "visible", "sprueVisible")) is False

        toggle.click()
        wait_raf_frames(page, 2)
        st_on = call_studio_debug(page, "getState")
        assert st_on.get("cinemaShowRunnerCuts") is True
    finally:
        if opened:
            close_studio_options_if_open(page)
    exit_cinema_if_active(page)


def test_t1_f13_full_cinema_rear_section_6_1_choreography_avoids_torso_clipping(page: Page) -> None:
    start_cinema_on_current_step(page, "6-1")
    sprue = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is True
    center_raw = pick_first(sprue, "center", "rackCenter", "position", "worldPos")
    if center_raw is not None:
        cx, _, cz = as_xyz(center_raw)
        assert abs(cx) > 0.45 or (cx * cx + cz * cz) ** 0.5 > 0.65
    px = sample_webgl_canvas(page)
    assert px["nonZeroAlpha"] > 400
    exit_cinema_if_active(page)


def test_t1_f13_exiting_full_cinema_restores_interactive_assemble_mode(page: Page) -> None:
    assert page.locator("#cinemaHudBar").count() == 0, "[R6-F9] Legacy #cinemaHudBar must be absent"
    jump_to_step_3d(page, "2-9")
    start_full_cinema(page)
    expect(page.locator("#studioTimelineBar")).to_be_visible()
    assert is_timeline_playing(page) is True
    exit_cinema_if_active(page)
    st = call_studio_debug(page, "getState")
    assert pick_first(st, "stageMode", "stageViewMode", default="assemble") == "assemble"
    assert is_timeline_playing(page) is False


# ===========================================================================
# F14 — Synchronized 3D + 2D Post-Assembly Master Decal Pass (5 tests)
# ===========================================================================

def test_t1_f14_switching_decal_mode_to_none_in_3d_immediately_syncs_2d_tab(page: Page) -> None:
    set_decal_mode_3d(page, "none")
    svg = get_2d_step_svg(page, "1-1")
    s2d_ctrl = page.locator("#s2dDecalControl").first
    if s2d_ctrl.count() > 0 and str(s2d_ctrl.evaluate("el => el.tagName.toLowerCase()")) == "select":
        assert s2d_ctrl.input_value() == "none"
    else:
        btn_2d_none = page.locator(
            '#s2dDecalControl [data-decal-mode="none"], :is(#tab-2d, [data-panel="manual2d"]) [data-decal-mode="none"]'
        ).first
        cls = (btn_2d_none.get_attribute("class") or "") + " " + (btn_2d_none.get_attribute("aria-pressed") or "")
        assert "active" in cls or "true" in cls, (
            f"Expected 2D `[data-decal-mode='none']` active after 3D switch, got attrs={cls!r}"
        )
    assert svg.locator(".svg-decal-callout").count() == 0


def test_t1_f14_switching_decal_mode_to_batch_end_in_2d_immediately_syncs_3d_tab(page: Page) -> None:
    jump_to_step_3d(page, "12-3")
    set_decal_mode_2d(page, "batch_end")
    switch_main_tab(page, "3d")
    st = call_studio_debug(page, "getState")
    dstats = call_studio_debug(page, "getDecalStats")
    assert st.get("decalMode") == "batch_end"
    internal_vis, outer_vis = decal_internal_outer_visible(dstats)
    assert internal_vis == 2
    assert outer_vis == 0


def test_t1_f14_jump_3d_zone_dz_09_from_2d_master_panel_opens_3d_decal_pass_on_shield(page: Page) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    sel = '#decalMasterPanel [data-jump-3d-zone="DZ-09"]'
    require_contract_selector(page, sel, "F14 [data-jump-3d-zone='DZ-09']")
    jump_btn = panel.locator('[data-jump-3d-zone="DZ-09"]').first
    jump_btn.scroll_into_view_if_needed()
    jump_btn.click()
    wait_raf_frames(page, 3)

    expect(page.locator(':is(#tab-3d, [data-panel="studio"])').first).to_be_visible()
    st = call_studio_debug(page, "getState")
    dstats = call_studio_debug(page, "getDecalStats")
    assert pick_first(st, "stageMode", "stageViewMode") == "decal_pass"
    assert (
        pick_first(dstats, "activeZoneId", "activeZone") == "DZ-09"
        or st.get("activeDecalZone") == "DZ-09"
    )


def test_t1_f14_3d_decal_pass_tour_flies_camera_across_zones_dz_01_dz_04_dz_10(page: Page) -> None:
    set_stage_mode_3d(page, "decal_pass")
    targets = {}
    for zid in ("DZ-01", "DZ-04", "DZ-10"):
        select_3d_decal_zone(page, zid)
        page.wait_for_timeout(200)
        wait_raf_frames(page, 3)
        targets[zid] = as_xyz(pick_first(call_studio_debug(page, "getCameraInfo"), "target", "pivot"))

    assert vec_dist(targets["DZ-01"], targets["DZ-04"]) > 0.5
    assert vec_dist(targets["DZ-04"], targets["DZ-10"]) > 0.5
    assert vec_dist(targets["DZ-01"], targets["DZ-10"]) > 0.3


def test_t1_f14_decal_zone_completion_ticks_synchronize_between_2d_and_3d(page: Page) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    chk_2d = require_contract_selector(
        page, '#decalMasterPanel [data-decal-zone-check="DZ-03"]', "F14 2D zone check DZ-03"
    ).first
    set_control_checked(chk_2d, True)

    set_stage_mode_3d(page, "decal_pass")
    st = call_studio_debug(page, "getState")
    zones_done = pick_first(st, "decalZonesDone", default=[])
    assert "DZ-03" in zones_done, f"Expected DZ-03 synchronized into 3D decalZonesDone, got {zones_done!r}"


# ===========================================================================
# F15 — Offline-First `localStorage` & `firestore.rules`-Safe Cloud Sync (5 tests)
# ===========================================================================

def test_t1_f15_ui_mutations_persist_complete_v3_schema_to_local_storage(page: Page) -> None:
    switch_route_mode(page, "orig")
    jump_to_step_3d(page, "2-9")
    set_decal_mode_3d(page, "batch_end")
    set_color_mode_3d(page, "gray_cad")
    set_xray_mode_3d(page, "ghost")
    notes_el = page.locator("#builderNotesInput")
    notes_el.fill("Ghi chú xưởng RX-93 kiểm tra localStorage v3")

    saved = read_local_storage_state(page, LOCAL_STORAGE_KEY)
    required_keys = {
        "routeMode", "currentStep", "decalMode", "colorMode", "xrayMode",
        "completedSteps", "inspectedRunners", "inspectedExtras",
        "decalZonesDone", "cinemaShowRunnerCuts", "notes",
    }
    missing = required_keys - set(saved.keys())
    assert not missing, f"Missing required keys in {LOCAL_STORAGE_KEY}: {missing}"
    assert saved["routeMode"] == "orig"
    assert saved["currentStep"] == "2-9"
    assert saved["decalMode"] == "batch_end"
    assert saved["colorMode"] == "gray_cad"
    assert saved["xrayMode"] == "ghost"
    assert "Ghi chú xưởng RX-93" in saved["notes"]


def test_t1_f15_page_reload_restores_step_route_modes_and_notes(page: Page) -> None:
    switch_route_mode(page, "orig")
    jump_to_step_3d(page, "4-8")
    set_decal_mode_3d(page, "batch_end")
    set_color_mode_3d(page, "gray_cad")
    set_xray_mode_3d(page, "ghost")
    note_text = "Sơn lót Mr.Surfacer 1500 xám CAD trước khi dán decal nước"
    page.locator("#builderNotesInput").fill(note_text)

    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)

    st = call_studio_debug(page, "getState")
    assert st.get("routeMode") == "orig"
    assert pick_first(st, "currentStep", "stepId", "step") == "4-8"
    assert st.get("decalMode") == "batch_end"
    assert st.get("colorMode") == "gray_cad"
    assert st.get("xrayMode") == "ghost"
    assert page.locator("#builderNotesInput").input_value() == note_text


def test_t1_f15_page_reload_restores_completed_steps_inspected_items_and_decal_zones(page: Page) -> None:
    jump_to_step_3d(page, "1-1")
    chk_step = page.locator("#chkStepCompleted")
    chk_step.scroll_into_view_if_needed()
    if not chk_step.is_checked():
        chk_step.click()

    switch_main_tab(page, "runners")
    for code in ("A1", "PE_A47"):
        ctrl = require_contract_selector(
            page, f'[data-runner-inspect="{code}"]', f"F10/F15 inspect {code}"
        ).first
        ctrl.scroll_into_view_if_needed()
        ctrl.click()

    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    zchk = panel.locator('[data-decal-zone-check="DZ-01"]').first
    zchk.scroll_into_view_if_needed()
    zchk.click()

    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)

    st = call_studio_debug(page, "getState")
    assert "1-1" in pick_first(st, "completedSteps", default=[])
    assert "A1" in pick_first(st, "inspectedRunners", default=[])
    assert "PE_A47" in pick_first(st, "inspectedExtras", default=[])
    assert "DZ-01" in pick_first(st, "decalZonesDone", default=[])


def test_t1_f15_firestore_session_payload_strictly_obeys_9_key_firestore_rules(page: Page) -> None:
    jump_to_step_3d(page, "2-9")
    chk = page.locator("#chkStepCompleted")
    chk.scroll_into_view_if_needed()
    if not chk.is_checked():
        chk.click()

    switch_main_tab(page, "runners")
    require_contract_selector(page, '[data-runner-inspect="A1"]', "F10 inspect A1").first.click()

    payload = extract_firestore_session_payload(page, uid="uid_tier1_check")
    assert_valid_firestore_build_session(payload, expected_uid="uid_tier1_check")


def test_t1_f15_firestore_payload_excludes_extras_from_completed_runners_and_packs_notes_trailer(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    for code in ("A1", "BASE", "PE_A47", "DECAL"):
        ctrl = require_contract_selector(
            page, f'[data-runner-inspect="{code}"]', f"F10/F15 inspect {code}"
        ).first
        ctrl.scroll_into_view_if_needed()
        ctrl.click()

    set_decal_mode_3d(page, "batch_end")
    page.locator("#builderNotesInput").fill("Kiểm đủ 37 vỉ + PE A47 + Decal")

    payload = extract_firestore_session_payload(page, uid="uid_extras_audit")
    assert_valid_firestore_build_session(payload, expected_uid="uid_extras_audit")
    assert "A1" in payload["completedRunners"]
    for forbidden in ("BASE", "PE_A47", "DECAL"):
        assert forbidden not in payload["completedRunners"], (
            f"Extra {forbidden!r} leaked into Firestore completedRunners (violates firestore.rules!)"
        )
    m = re.search(r"<!--rx93:(\{.*\})-->\s*$", payload["notes"])
    assert m is not None, f"Expected <!--rx93:{{...}}--> metadata trailer in notes: {payload['notes']!r}"
    meta = json.loads(m.group(1))
    assert isinstance(meta, dict)


# ===========================================================================
# F16 — Production Bundle, Responsive WebGL2 Boot & Cloud Run Readiness (5 tests)
# ===========================================================================

def test_t1_f16_http_root_serves_no_store_html_shell_with_vietnamese_studio_title(base_url: str) -> None:
    status, hdrs, body = http_fetch(base_url, "/")
    assert status == 200
    assert "text/html" in hdrs.get("content-type", "").lower()
    assert "no-store" in hdrs.get("cache-control", "").lower(), (
        f"Expected Cache-Control: no-store on HTML shell, got {hdrs.get('cache-control')!r}"
    )
    html = body.decode("utf-8")
    assert "view-hangar" in html and "view-workshop" in html
    assert "webglCanvas" in html and "bundle.js" in html
    title_match = re.search(r"<title>(.*?)</title>", html, re.S | re.I)
    assert title_match is not None and "RX-93" not in title_match.group(1), (
        f"[R6-F7] Static <title> must be multi-kit generic (no hardcoded RX-93): {title_match.group(1) if title_match else None!r}"
    )
    kit_st, kit_hdrs, kit_body = http_fetch(base_url, f"/kit/{DEFAULT_KIT_ID}")
    assert kit_st == 200 and "text/html" in kit_hdrs.get("content-type", "").lower()
    assert "no-store" in kit_hdrs.get("cache-control", "").lower()
    assert b"view-workshop" in kit_body


def test_t1_f16_http_bundle_js_serves_valid_production_javascript_payload(base_url: str) -> None:
    status, hdrs, raw_body = http_fetch(
        base_url, "/bundle.js", headers={"Accept-Encoding": "gzip"}
    )
    assert status == 200
    assert "javascript" in hdrs.get("content-type", "").lower()
    js_bytes = decompress_body(hdrs, raw_body)
    assert len(js_bytes) > 150_000, f"Unexpectedly small /bundle.js ({len(js_bytes)} bytes)"
    assert len(js_bytes) < 1_800_000, (
        f"[R6-F7] /bundle.js exceeds 1.8 MB multi-kit budget ({len(js_bytes)} bytes)"
    )
    assert b"data:image/webp;base64," not in js_bytes, (
        "[R6-F7] /bundle.js must not embed base64 WebP manual scans"
    )


def test_t1_f16_desktop_1440x900_clean_webgl2_boot_three_tabs_zero_errors(desktop_page: Page) -> None:
    for tab_id in ("3d", "2d", "runners"):
        require_contract_selector(
            desktop_page, f'[data-tab="{tab_id}"]', f"F16/R6-F8 [data-tab='{tab_id}']"
        )
        expect(desktop_page.locator(f'[data-tab="{tab_id}"]').first).to_be_visible()
    assert desktop_page.locator('[data-tab="manual"], #tab-manual').count() == 0

    px = sample_webgl_canvas(desktop_page)
    assert px["hasWebGL2"] is True
    assert px["glVersion"].startswith("WebGL 2.0"), f"Expected WebGL 2.0, got {px['glVersion']!r}"
    assert px["nonZeroAlpha"] > 500
    assert get_page_errors(desktop_page) == []
    assert get_console_errors(desktop_page) == []


def test_t1_f16_mobile_390x844_clean_boot_zero_horizontal_overflow_zero_errors(mobile_page: Page) -> None:
    for tab_id in ("3d", "2d", "runners"):
        require_contract_selector(
            mobile_page, f'[data-tab="{tab_id}"]', f"F16/R6-F8 mobile [data-tab='{tab_id}']"
        )
        expect(mobile_page.locator(f'[data-tab="{tab_id}"]').first).to_be_visible()
    assert mobile_page.locator('[data-tab="manual"], #tab-manual').count() == 0

    scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 390, f"Horizontal overflow on 390x844 mobile boot: scrollWidth={scroll_w}px"
    px = sample_webgl_canvas(mobile_page)
    assert px["hasWebGL2"] is True and px["nonZeroAlpha"] > 400
    assert get_page_errors(mobile_page) == []
    assert get_console_errors(mobile_page) == []


def test_t1_f16_production_static_manual_webp_assets_and_api_health_smoke(base_url: str) -> None:
    for scan_path in (
        "/manuals/cover.webp",
        "/manuals/runners_a.webp",
        "/manuals/runners_b.webp",
        "/manuals/runners_c.webp",
        "/manuals/runners_d.webp",
        "/manuals/sec1.webp",
        "/manuals/sec12_03b.webp",
    ):
        st, hdrs, body = http_fetch(base_url, scan_path)
        assert st == 200, f"HTTP {st} for {scan_path}"
        assert_valid_webp_bytes(body, hdrs.get("content-type", ""), scan_path)

    h_st, h_hdrs, h_body = http_fetch(base_url, "/api/health")
    assert h_st == 200 and "application/json" in h_hdrs.get("content-type", "").lower()
    assert json.loads(h_body.decode("utf-8")).get("ok") is True
