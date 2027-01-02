"""
Tier 2 — Boundary, Negative & Corner-Case Verification (F1..F16, 80 explicit tests: 5 per feature).

Every test executes genuine opaque-box assertions against live HTTP, real Chromium DOM/CSS/SVG,
WebGL 2.0 rAF framebuffer pixels, `localStorage`, and `window.__MECHA_STUDIO_DEBUG__`
(with `window.__RX93_STUDIO_DEBUG__` legacy alias).
"""

from __future__ import annotations

import concurrent.futures
import json
import math
import re
import urllib.parse

import pytest
from playwright.sync_api import Page, expect

from helpers import (
    ALL_40_INSPECTION_CODES,
    DEFAULT_KIT_ID,
    EXPECTED_3D_DECAL_ZONE_COUNTS,
    KIT2_ID,
    LOCAL_STORAGE_KEY,
    MASTER_DECAL_ZONE_IDS,
    NON_DECAL_SAMPLE_STEPS,
    VALID_STEP_IDS,
    as_xyz,
    assert_valid_firestore_build_session,
    assert_valid_webp_bytes,
    call_studio_debug,
    close_studio_options_if_open,
    close_zoom_modal,
    cycle_timeline_speed,
    decal_internal_outer_visible,
    decal_visible_count,
    decal_zone_totals,
    double_tap_or_dblclick_canvas,
    ensure_studio_options_open,
    exit_cinema_if_active,
    extract_firestore_session_payload,
    extract_funnel_deployed_count,
    extract_funnel_total_count,
    extract_funnel_unit_xyz,
    extract_funnel_units,
    get_2d_step_svg,
    get_console_errors,
    get_kit_info,
    get_page_errors,
    get_runner_quick_filter_keys,
    http_fetch,
    is_control_checked,
    is_timeline_playing,
    jump_to_step_3d,
    kit_storage_key,
    open_decal_master_panel_2d,
    open_step_in_2d_manual,
    orbit_drag_canvas,
    park_page_non_3d,
    pick_first,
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
    set_timeline_playback_scope,
    set_xray_mode_3d,
    start_cinema_on_current_step,
    start_full_cinema,
    switch_main_tab,
    switch_route_mode,
    toggle_timeline_play,
    vec_dist,
    wait_hangar_ready,
    wait_raf_frames,
    wait_workshop_ready,
    wheel_zoom_canvas,
)

pytestmark = pytest.mark.tier2


# ===========================================================================
# F1 — Boundary & Corner Cases for `runners_d.webp` & 40 Runner Visual Crops
# ===========================================================================

def test_t2_f01_all_40_runner_and_accessory_cards_have_non_degenerate_viewboxes_and_boxes(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    require_contract_selector(page, ".runner-insp-card[data-runner-card]", "F1/F10 40 runner cards")
    audit = page.evaluate(
        """() => Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]')).map(card => {
            const code = card.getAttribute('data-runner-card');
            const svg = card.querySelector('.runner-card-visual svg');
            const img = card.querySelector('.runner-card-visual img');
            const target = svg || img;
            const rect = target ? target.getBoundingClientRect() : { width: 0, height: 0 };
            const vb = svg ? (svg.getAttribute('viewBox') || '') : '';
            return { code, hasGraphic: Boolean(target), vb, w: rect.width, h: rect.height };
        })"""
    )
    assert len(audit) == 40, f"Expected 40 cards, got {len(audit)}"
    for item in audit:
        assert item["hasGraphic"], f"Card {item['code']} has no .runner-card-visual svg/img"
        assert item["w"] > 60 and item["h"] > 60, f"Card {item['code']} visual size too small: {item}"
        if item["vb"]:
            parts = [float(x) for x in item["vb"].split()]
            assert len(parts) == 4 and parts[2] > 0 and parts[3] > 0, (
                f"Degenerate SVG viewBox on card {item['code']}: {item['vb']!r}"
            )


def test_t2_f01_f3_clear_rod_runner_card_renders_valid_crop_and_exact_10_pieces(page: Page) -> None:
    switch_main_tab(page, "runners")
    card = require_contract_selector(
        page, '.runner-insp-card[data-runner-card="F3"]', "F1/F10 F3 clear rod card"
    ).first
    card.scroll_into_view_if_needed()
    vis = card.locator(".runner-card-visual svg, .runner-card-visual img").first
    expect(vis).to_be_visible()
    box = vis.bounding_box()
    assert box is not None and box["width"] > 60 and box["height"] > 60
    assert re.search(r"\b10\b", card.text_content() or ""), (
        f"Expected piece count 10 on F3 card, got {card.text_content()!r}"
    )


def test_t2_f01_g6_last_plastic_runner_card_renders_valid_crop_and_exact_7_pieces(page: Page) -> None:
    switch_main_tab(page, "runners")
    card = require_contract_selector(
        page, '.runner-insp-card[data-runner-card="G6"]', "F1/F10 G6 card"
    ).first
    card.scroll_into_view_if_needed()
    vis = card.locator(".runner-card-visual svg, .runner-card-visual img").first
    expect(vis).to_be_visible()
    box = vis.bounding_box()
    assert box is not None and box["width"] > 60 and box["height"] > 60
    assert re.search(r"\b7\b", card.text_content() or ""), (
        f"Expected piece count 7 on G6 card, got {card.text_content()!r}"
    )


def test_t2_f01_pe_a47_and_decal_accessory_cards_contain_zero_nan_or_undefined_markup(page: Page) -> None:
    switch_main_tab(page, "runners")
    for code in ("BASE", "PE_A47", "DECAL"):
        card = require_contract_selector(
            page, f'.runner-insp-card[data-runner-card="{code}"]', f"F1 accessory card {code}"
        ).first
        markup = card.evaluate("(el) => el.querySelector('.runner-card-visual')?.innerHTML || ''")
        assert len(markup) > 40, f"Empty visual markup on {code}"
        for bad_token in ("NaN", "undefined", "[object "):
            assert bad_token not in markup, f"Corrupt token {bad_token!r} in {code} visual markup"


def test_t2_f01_all_four_runner_webp_sheets_pass_magic_bytes_and_reject_missing_sheet_spa_trap(
    base_url: str,
) -> None:
    for sheet_name in ("runners_a.webp", "runners_b.webp", "runners_c.webp", "runners_d.webp"):
        st, hdrs, body = http_fetch(base_url, f"/manuals/{sheet_name}")
        assert st == 200
        assert_valid_webp_bytes(body, hdrs.get("content-type", ""), sheet_name)

    miss_st, miss_hdrs, miss_body = http_fetch(base_url, "/manuals/runners_z_nonexistent_999.webp")
    assert miss_st == 404, (
        f"[R6-F3 STRICT 404] Expected HTTP 404 for missing manual scan, got HTTP {miss_st}"
    )
    assert "image/webp" not in miss_hdrs.get("content-type", "").lower() or miss_body[:4] != b"RIFF"


# ===========================================================================
# F2 — Boundary & Corner Cases for 2D SVG 3-Mode Decal Engine
# ===========================================================================

def test_t2_f02_all_remaining_decal_steps_render_callouts_in_step_and_zero_in_none_and_batch_end(
    page: Page,
) -> None:
    remaining_exact = ("1-3", "4-8", "4-9", "5-7", "5-9", "8-4")
    set_decal_mode_2d(page, "step")
    for sid in remaining_exact:
        svg = get_2d_step_svg(page, sid)
        assert svg.locator(".svg-decal-callout").count() >= 1, (
            f"Expected `.svg-decal-callout` on decal step {sid} in 'step' mode"
        )
    c74 = get_2d_step_svg(page, "7-4").locator(".svg-decal-callout").count()
    c75 = get_2d_step_svg(page, "7-5").locator(".svg-decal-callout").count()
    assert (c74 + c75) >= 1, "Expected Bazooka 2D decal callout on step 7-4 and/or 7-5 in 'step' mode"

    for hidden_mode in ("none", "batch_end"):
        set_decal_mode_2d(page, hidden_mode)
        for sid in (*remaining_exact, "7-4", "7-5"):
            svg = get_2d_step_svg(page, sid)
            assert svg.locator(".svg-decal-callout").count() == 0, (
                f"Expected 0 callouts on outer decal step {sid} in {hidden_mode!r} mode"
            )


def test_t2_f02_non_decal_steps_render_zero_callouts_even_in_step_mode(page: Page) -> None:
    set_decal_mode_2d(page, "step")
    for sid in NON_DECAL_SAMPLE_STEPS[:4]:
        svg = get_2d_step_svg(page, sid)
        assert svg.locator(".svg-decal-callout").count() == 0, (
            f"Non-decal step {sid} unexpectedly rendered a `.svg-decal-callout`"
        )


def test_t2_f02_rapid_decal_mode_cycling_produces_zero_duplicate_svg_defs_ids_or_stale_badges(
    page: Page,
) -> None:
    open_step_in_2d_manual(page, "1-1")
    for mode in ("step", "none", "batch_end", "none", "step"):
        set_decal_mode_2d(page, mode)

    svg = get_2d_step_svg(page, "1-1")
    assert svg.locator(".svg-decal-callout").count() >= 1
    dup_ids = svg.evaluate(
        """(s) => {
            const ids = Array.from(s.querySelectorAll('[id]')).map(n => n.id).filter(Boolean);
            const seen = new Set();
            const dups = [];
            for (const id of ids) {
                if (seen.has(id)) dups.push(id);
                seen.add(id);
            }
            return dups;
        }"""
    )
    assert dup_ids == [], f"Duplicate SVG element IDs after rapid decal mode cycling: {dup_ids}"


def test_t2_f02_svg_viewbox_0_0_680_270_remains_invariant_across_all_three_decal_modes(
    page: Page,
) -> None:
    for mode in ("step", "none", "batch_end"):
        set_decal_mode_2d(page, mode)
        for sid in ("1-1", "11-5"):
            svg = get_2d_step_svg(page, sid)
            info = svg.evaluate(
                "(s) => ({ vb: s.getAttribute('viewBox'), html: s.outerHTML })"
            )
            assert info["vb"] == "0 0 680 270", f"Unexpected viewBox {info['vb']!r} on {sid} ({mode})"
            assert "NaN" not in info["html"] and "undefined" not in info["html"]


def test_t2_f02_final_combine_step_12_3_has_zero_stray_181_internal_warning(page: Page) -> None:
    for mode in ("batch_end", "none"):
        set_decal_mode_2d(page, mode)
        svg = get_2d_step_svg(page, "12-3")
        assert svg.locator(".svg-decal-callout").count() == 0
        assert svg.locator(".is-internal-warning").count() == 0
        assert page.locator('#pdf2d-step-12-3 [data-internal-decal-warning="181"]').count() == 0


# ===========================================================================
# F3 — Boundary & Corner Cases for 2D Master Decal Blueprint Renderer
# ===========================================================================

def test_t2_f03_dz_08_zero_3d_mesh_weapons_backpack_zone_renders_complete_2d_blueprint(
    page: Page,
) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    card = panel.locator('[data-decal-zone-card="DZ-08"]').first
    card.scroll_into_view_if_needed()
    svg = card.locator("svg").first
    expect(svg).to_be_visible()
    box = svg.bounding_box()
    assert box is not None and box["width"] > 100 and box["height"] > 60
    txt = card.text_content() or ""
    assert any(tok in txt for tok in ("Backpack", "Rifle", "Bazooka", "A47", "160")), (
        f"DZ-08 card missing Backpack/Rifle/Bazooka/PE A47 guidance: {txt!r}"
    )


def test_t2_f03_checking_all_10_zones_reaches_10_of_10_and_unchecking_dz_05_drops_to_9_of_10(
    page: Page,
) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    for zid in MASTER_DECAL_ZONE_IDS:
        chk = panel.locator(f'[data-decal-zone-check="{zid}"]').first
        set_control_checked(chk, True)

    full_txt = panel.text_content() or ""
    assert re.search(r"(10\s*/\s*10|100\s*%)", full_txt), (
        f"Expected 10/10 (or 100%) readout when all 10 zones checked, got {full_txt[:240]!r}"
    )

    chk05 = panel.locator('[data-decal-zone-check="DZ-05"]').first
    set_control_checked(chk05, False)
    after_txt = panel.text_content() or ""
    assert re.search(r"(9\s*/\s*10|90\s*%)", after_txt), (
        f"Expected 9/10 (or 90%) after unchecking DZ-05, got {after_txt[:240]!r}"
    )


def test_t2_f03_mobile_390x844_master_decal_panel_renders_without_horizontal_overflow(
    mobile_page: Page,
) -> None:
    panel = open_decal_master_panel_2d(mobile_page, ensure_batch_end=True)
    for zid in ("DZ-01", "DZ-05", "DZ-10"):
        card = panel.locator(f'[data-decal-zone-card="{zid}"]').first
        card.scroll_into_view_if_needed()
        cbox = card.bounding_box()
        assert cbox is not None and cbox["width"] <= 390.5, f"Card {zid} overflows 390px mobile: {cbox}"
    scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 390, f"Mobile horizontal overflow on #decalMasterPanel: {scroll_w}px"


def test_t2_f03_sach_2d_toc_outline_contains_chapter_97_master_decal_jump(page: Page) -> None:
    switch_main_tab(page, "2d")
    set_decal_mode_2d(page, "batch_end")
    toc_drawer = page.locator("#pdf2dOutlineDrawer")
    open_toc_btn = page.locator("#btnOpen2DOutline")
    if (
        open_toc_btn.count() > 0
        and open_toc_btn.first.is_visible()
        and "is-drawer-open" not in (toc_drawer.get_attribute("class") or "")
        and "is-open" not in (toc_drawer.get_attribute("class") or "")
    ):
        open_toc_btn.first.click()
    toc = page.locator("#pdf2dOutlineList")
    jump = toc.locator(
        '[data-toc2d-target*="decal"], [data-toc2d-target*="97"], button'
    ).filter(has_text=re.compile(r"(97|Decal\s*1\s*Lượt|Phụ\s*Lục\s*Dán\s*Decal|Master\s*Decal)", re.I))
    assert jump.count() > 0, (
        "[CONTRACT MISSING — F3/F14] Missing Chapter #97 / Master Decal Pass jump entry in #pdf2dOutlineList"
    )
    jump.first.scroll_into_view_if_needed()
    jump.first.click()
    expect(page.locator("#decalMasterPanel")).to_be_visible()


def test_t2_f03_all_ten_master_decal_svgs_have_zero_nan_or_undefined_attributes(page: Page) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    bad_zones = panel.evaluate(
        """(el) => {
            const bad = [];
            for (const card of el.querySelectorAll('[data-decal-zone-card]')) {
                const zid = card.getAttribute('data-decal-zone-card');
                const svg = card.querySelector('svg');
                const html = svg ? svg.outerHTML : '';
                if (!svg || html.includes('NaN') || html.includes('undefined') || html.includes('[object ')) {
                    bad.push(zid);
                }
            }
            return bad;
        }"""
    )
    assert bad_zones == [], f"Corrupt/missing SVG markup detected in Master Decal zones: {bad_zones}"


# ===========================================================================
# F4 — Boundary & Corner Cases for `/api/health`
# ===========================================================================

def test_t2_f04_api_health_with_query_params_returns_200_json(base_url: str) -> None:
    st, hdrs, body = http_fetch(base_url, "/api/health?probe=cloudrun&ts=1735310000")
    assert st == 200
    assert "application/json" in hdrs.get("content-type", "").lower()
    data = json.loads(body.decode("utf-8"))
    assert data.get("ok") is True and data.get("service") == "rx93-3d-studio"


def test_t2_f04_api_health_with_accept_text_html_header_still_returns_json_not_spa(
    base_url: str,
) -> None:
    st, hdrs, body = http_fetch(
        base_url,
        "/api/health",
        headers={"Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"},
    )
    assert st == 200
    assert "application/json" in hdrs.get("content-type", "").lower(), (
        "GET /api/health with browser Accept: text/html must still return application/json, not SPA HTML"
    )
    assert json.loads(body.decode("utf-8")).get("ok") is True


def test_t2_f04_localhost_healthz_backward_compatibility_alongside_api_health(base_url: str) -> None:
    st_api, hdrs_api, body_api = http_fetch(base_url, "/api/health")
    assert st_api == 200 and "application/json" in hdrs_api.get("content-type", "").lower()
    assert json.loads(body_api.decode("utf-8")).get("ok") is True

    host = urllib.parse.urlsplit(base_url).hostname or ""
    if host in ("localhost", "127.0.0.1"):
        st_hz, hdrs_hz, body_hz = http_fetch(base_url, "/healthz")
        assert st_hz == 200 and "application/json" in hdrs_hz.get("content-type", "").lower()
        assert json.loads(body_hz.decode("utf-8")).get("ok") is True


def test_t2_f04_ten_rapid_sequential_api_health_requests_return_consistent_json(base_url: str) -> None:
    for i in range(10):
        st, hdrs, body = http_fetch(base_url, f"/api/health?seq={i}")
        assert st == 200
        assert "application/json" in hdrs.get("content-type", "").lower()
        payload = json.loads(body.decode("utf-8"))
        assert payload.get("ok") is True and payload.get("service") == "rx93-3d-studio"


def test_t2_f04_post_api_health_and_unknown_api_route_never_destabilize_server(base_url: str) -> None:
    st_post, _, _ = http_fetch(
        base_url,
        "/api/health",
        method="POST",
        headers={"Content-Type": "application/json"},
        data=b'{"ping":1}',
    )
    assert st_post in (200, 404, 405)

    st_unk, _, _ = http_fetch(base_url, "/api/nonexistent_endpoint_check")
    assert st_unk == 404, f"[R6-F3 STRICT 404] Expected 404 on unknown /api/* route, got {st_unk}"

    st_ok, hdrs_ok, body_ok = http_fetch(base_url, "/api/health")
    assert st_ok == 200 and "application/json" in hdrs_ok.get("content-type", "").lower()
    assert json.loads(body_ok.decode("utf-8")).get("ok") is True


# ===========================================================================
# F5 — Boundary & Corner Cases for Pooled 3D Sprue & Side-Rack Framing
# ===========================================================================

def test_t2_f05_zero_part_combine_steps_report_hidden_empty_sprue_without_errors(page: Page) -> None:
    for sid in ("3-10", "5-14", "8-6"):
        jump_to_step_3d(page, sid)
        set_step_anim_progress(page, 10)
        sprue = call_studio_debug(page, "getSprueStats")
        vis = bool(pick_first(sprue, "visible", "sprueVisible", default=False))
        rcount = int(pick_first(sprue, "runnerCount", "runners", "frameCount", default=0))
        assert not vis or rcount == 0, (
            f"Zero-part combine step {sid} should have 0 sprue runners / hidden sprue, got {sprue}"
        )
    assert get_page_errors(page) == []


def test_t2_f05_max_piece_step_11_5_216_pcs_builds_sprue_cleanly_without_geometry_explosion(
    page: Page,
) -> None:
    jump_to_step_3d(page, "11-5")
    set_step_anim_progress(page, 10)
    sprue = call_studio_debug(page, "getSprueStats")
    mem = call_studio_debug(page, "getMemoryStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is True
    assert int(pick_first(sprue, "runnerCount", "runners", "frameCount", default=0)) >= 1
    geos = int(pick_first(mem, "geometries", "geometryCount", default=0))
    assert 0 < geos < 2000, f"Unexpected geometry explosion on 216-piece step 11-5: {geos}"
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400


def test_t2_f05_single_piece_step_3_8_builds_minimal_sprue_rack_cleanly(page: Page) -> None:
    jump_to_step_3d(page, "3-8")
    set_step_anim_progress(page, 10)
    sprue = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is True
    assert int(pick_first(sprue, "runnerCount", "runners", "frameCount", default=0)) == 1
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400


def test_t2_f05_scrubbing_slider_nip_to_snap_to_nip_toggles_sprue_visibility_cleanly(
    page: Page,
) -> None:
    jump_to_step_3d(page, "1-1")
    set_step_anim_progress(page, 8)
    vis_nip1 = bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible"))

    set_step_anim_progress(page, 95)
    vis_snap = bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible"))

    set_step_anim_progress(page, 8)
    vis_nip2 = bool(pick_first(call_studio_debug(page, "getSprueStats"), "visible", "sprueVisible"))

    assert vis_nip1 is True and vis_snap is False and vis_nip2 is True, (
        f"Expected sprue visibility True -> False -> True across 8% -> 95% -> 8%, got {(vis_nip1, vis_snap, vis_nip2)}"
    )


def test_t2_f05_rapid_20_step_scrub_loop_maintains_flat_webgl_geometry_memory(page: Page) -> None:
    jump_to_step_3d(page, "2-1")
    set_step_anim_progress(page, 10)
    g_warm = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))

    loop_steps = [
        "1-1", "1-3", "2-2", "2-8", "3-7", "3-12", "4-4", "4-8", "5-10", "5-7",
        "7-1", "8-1", "6-1", "6-7", "10-2", "9-1", "11-1", "11-5", "12-1", "12-3",
    ]
    for sid in loop_steps:
        jump_to_step_3d(page, sid)
        set_step_anim_progress(page, 10)

    g_end = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g_end - g_warm) <= 35, f"Geometry leak across 20-step scrub loop: {g_warm} -> {g_end}"


# ===========================================================================
# F6 — Boundary & Corner Cases for Floor Alignment & 12 Fin Funnels
# ===========================================================================

def test_t2_f06_individual_charging_base_substeps_11_1_11_2_11_3_11_4_all_above_floor(
    page: Page,
) -> None:
    for sid in ("11-1", "11-2", "11-3", "11-4"):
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
            assert float(min_y) >= -0.03, f"Base sub-step {sid} sunk below floor: minY={min_y}"
        _, ty, _ = as_xyz(pick_first(cam, "target", "pivot"))
        assert ty >= -0.02, f"Base sub-step {sid} camera pivot Y={ty} sunk below floor"
        assert sample_webgl_canvas(page)["nonZeroAlpha"] > 300


def test_t2_f06_funnel_toggle_on_off_on_restores_exact_stowed_coordinates_zero_drift(
    page: Page,
) -> None:
    set_stage_mode_3d(page, "fullkit")
    rest0 = set_funnel_attack_3d(page, False)
    set_funnel_attack_3d(page, True)
    rest1 = set_funnel_attack_3d(page, False)
    att2 = set_funnel_attack_3d(page, True)

    u0 = extract_funnel_units(rest0)
    u1 = extract_funnel_units(rest1)
    assert len(u0) == 12 and len(u1) == 12
    max_drift = max(
        vec_dist(extract_funnel_unit_xyz(a), extract_funnel_unit_xyz(b))
        for a, b in zip(u0, u1)
    )
    assert max_drift < 0.02, f"Cumulative Fin Funnel stowed position drift detected: {max_drift:.4f}"
    assert extract_funnel_deployed_count(att2) == 12


def test_t2_f06_twelve_funnels_have_balanced_6_left_and_6_right_wing_symmetry(page: Page) -> None:
    set_stage_mode_3d(page, "fullkit")
    fstats = set_funnel_attack_3d(page, False)
    units = extract_funnel_units(fstats)
    assert len(units) == 12, f"Expected 12 funnel units, got {units!r}"
    if isinstance(units[0], dict) and "side" in units[0]:
        left_cnt = sum(1 for u in units if u.get("side") == "L")
        right_cnt = sum(1 for u in units if u.get("side") == "R")
        assert left_cnt == 6 and right_cnt == 6, f"Expected 6L + 6R Fin Funnels, got L={left_cnt}, R={right_cnt}"
    else:
        xs = [extract_funnel_unit_xyz(u)[0] for u in units]
        assert max(xs) - min(xs) > 0.25, f"Expected double-wing lateral spread across 12 funnels, got xs={xs}"


def test_t2_f06_toggling_funnel_on_early_step_1_1_handles_gracefully_with_zero_errors(
    page: Page,
) -> None:
    jump_to_step_3d(page, "1-1")
    opened = ensure_studio_options_open(page)
    try:
        btn = require_contract_selector(
            page, ':is(#tab-3d, [data-panel="studio"]) #btnToggleFunnel', "F6 #btnToggleFunnel"
        ).first
        btn.scroll_into_view_if_needed()
        btn.click()
        wait_raf_frames(page, 2)
    finally:
        if opened:
            close_studio_options_if_open(page)
    bar = require_contract_selector(
        page, ':is(#tab-3d, [data-panel="studio"]) #workshopExplainBar', "F11 #workshopExplainBar"
    ).first
    assert len((bar.text_content() or "").strip()) >= 15
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 300
    assert get_page_errors(page) == []
    assert get_console_errors(page) == []


def test_t2_f06_step_11_7_combine_step_docks_all_twelve_funnels_cleanly(page: Page) -> None:
    jump_to_step_3d(page, "11-7")
    set_step_anim_progress(page, 98)
    fstats = call_studio_debug(page, "getFunnelStats")
    assert extract_funnel_total_count(fstats) == 12
    px = sample_webgl_canvas(page, patch_size=180)
    assert px["nonZeroAlpha"] > 500


# ===========================================================================
# F7 — Boundary & Corner Cases for Color & Ghost X-Ray Engine
# ===========================================================================

def test_t2_f07_combining_gray_cad_with_ghost_xray_renders_clean_contrast_zero_errors(
    page: Page,
) -> None:
    jump_to_step_3d(page, "5-14")
    set_color_mode_3d(page, "gray_cad")
    st = set_xray_mode_3d(page, "ghost")
    assert st.get("colorMode") == "gray_cad" and st.get("xrayMode") == "ghost"
    px = sample_webgl_canvas(page, patch_size=180)
    assert px["nonZeroAlpha"] > 300 and px["quantizedColors"] >= 3
    assert get_console_errors(page) == []


def test_t2_f07_gray_cad_plus_frame_only_then_back_to_verified_off_restores_opaque_armor(
    page: Page,
) -> None:
    jump_to_step_3d(page, "5-14")
    set_color_mode_3d(page, "gray_cad")
    set_xray_mode_3d(page, "frame_only")
    px_frame = sample_webgl_canvas(page, patch_size=180)

    set_xray_mode_3d(page, "off")
    set_color_mode_3d(page, "verified")
    px_full = sample_webgl_canvas(page, patch_size=180)

    assert px_full["nonZeroAlpha"] > px_frame["nonZeroAlpha"], (
        f"Outer armor failed to restore full coverage ({px_frame['nonZeroAlpha']} -> {px_full['nonZeroAlpha']})"
    )
    assert px_full["avgChroma"] > px_frame["avgChroma"]


def test_t2_f07_rapid_10x_color_and_xray_toggling_leaks_zero_geometries_or_errors(
    page: Page,
) -> None:
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    for i in range(10):
        set_color_mode_3d(page, "gray_cad" if i % 2 == 0 else "verified")
        set_xray_mode_3d(page, ("ghost", "frame_only", "off")[i % 3])
    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 5, f"Geometry leak during 10x Color/X-Ray toggling: {g0} -> {g1}"
    assert get_console_errors(page) == []


def test_t2_f07_decal_meshes_remain_intact_and_visible_when_switching_verified_to_gray_cad(
    page: Page,
) -> None:
    set_stage_mode_3d(page, "fullkit")
    set_decal_mode_3d(page, "step")
    set_color_mode_3d(page, "gray_cad")
    d_gray = call_studio_debug(page, "getDecalStats")
    assert decal_visible_count(d_gray) == 44

    set_color_mode_3d(page, "verified")
    d_ver = call_studio_debug(page, "getDecalStats")
    assert decal_visible_count(d_ver) == 44


def test_t2_f07_mobile_390x844_color_and_xray_switches_directly_reachable_in_toolbar(
    mobile_page: Page,
) -> None:
    set_color_mode_3d(mobile_page, "gray_cad")
    st = set_xray_mode_3d(mobile_page, "ghost")
    assert st.get("colorMode") == "gray_cad"
    assert st.get("xrayMode") == "ghost"
    assert sample_webgl_canvas(mobile_page)["nonZeroAlpha"] > 250


# ===========================================================================
# F8 — Boundary & Corner Cases for 3D 10-Zone Decal Engine
# ===========================================================================

def test_t2_f08_exact_per_zone_3d_decal_mesh_distribution_sums_to_44(page: Page) -> None:
    dstats = call_studio_debug(page, "getDecalStats")
    zone_map = decal_zone_totals(dstats)
    assert zone_map, f"Expected per-zone mesh counts in getDecalStats(), got {dstats}"
    assert zone_map == EXPECTED_3D_DECAL_ZONE_COUNTS, (
        f"3D decal zone count mismatch: expected {EXPECTED_3D_DECAL_ZONE_COUNTS}, got {zone_map}"
    )


def test_t2_f08_selecting_dz_08_zero_mesh_zone_in_decal_pass_focuses_camera_without_div_by_zero(
    page: Page,
) -> None:
    set_stage_mode_3d(page, "decal_pass")
    select_3d_decal_zone(page, "DZ-08")
    cam = call_studio_debug(page, "getCameraInfo")
    pos = as_xyz(pick_first(cam, "position", "camPos"))
    tgt = as_xyz(pick_first(cam, "target", "pivot"))
    assert vec_dist(pos, tgt) > 0.5
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 300
    assert get_page_errors(page) == []


def test_t2_f08_exiting_decal_pass_back_to_assemble_in_batch_end_rehides_42_outer_decals(
    page: Page,
) -> None:
    jump_to_step_3d(page, "12-3")
    set_decal_mode_3d(page, "batch_end")
    set_stage_mode_3d(page, "decal_pass")
    assert decal_visible_count(call_studio_debug(page, "getDecalStats")) == 44

    set_stage_mode_3d(page, "assemble")
    dstats = call_studio_debug(page, "getDecalStats")
    internal_vis, outer_vis = decal_internal_outer_visible(dstats)
    assert internal_vis == 2
    assert outer_vis == 0


def test_t2_f08_step_1_1_internal_foil_181_visibility_transitions_0_to_2_to_2(page: Page) -> None:
    jump_to_step_3d(page, "1-1")
    set_decal_mode_3d(page, "none")
    v_none, _ = decal_internal_outer_visible(call_studio_debug(page, "getDecalStats"))

    set_decal_mode_3d(page, "batch_end")
    v_batch, _ = decal_internal_outer_visible(call_studio_debug(page, "getDecalStats"))

    set_decal_mode_3d(page, "step")
    v_step, _ = decal_internal_outer_visible(call_studio_debug(page, "getDecalStats"))

    assert (v_none, v_batch, v_step) == (0, 2, 2), (
        f"Expected #181 internalFoilVisible (0, 2, 2) across none->batch_end->step, got {(v_none, v_batch, v_step)}"
    )


def test_t2_f08_all_ten_3d_decal_zones_produce_finite_non_blank_camera_views(page: Page) -> None:
    set_stage_mode_3d(page, "decal_pass")
    for zid in MASTER_DECAL_ZONE_IDS:
        select_3d_decal_zone(page, zid)
        cam = call_studio_debug(page, "getCameraInfo")
        pos = as_xyz(pick_first(cam, "position", "camPos"))
        tgt = as_xyz(pick_first(cam, "target", "pivot"))
        assert vec_dist(pos, tgt) > 0.3, f"Invalid camera focus distance on {zid}: {pos} vs {tgt}"
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 300


# ===========================================================================
# F9 — Boundary & Corner Cases for Decluttered `Sách 2D` Mobile Layout
# ===========================================================================

def test_t2_f09_mobile_390x844_max_piece_step_11_5_216_pcs_keeps_svg_above_the_fold(
    mobile_page: Page,
) -> None:
    svg = get_2d_step_svg(mobile_page, "11-5")
    sheet = mobile_page.locator("#pdf2d-step-11-5")
    assert sheet.locator(".step2d-supply-strip").count() == 0, (
        "[R6-F11] Forbidden `.step2d-supply-strip` must be absent on 216-piece Step 11-5"
    )
    tray = require_contract_selector(
        mobile_page, "#pdf2d-step-11-5 .step2d-part-tray", "R6-F11 mobile 11-5 .step2d-part-tray"
    ).first
    expect(tray).to_be_visible()
    scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 390, f"216-piece Step 11-5 overflows 390px mobile width: scrollWidth={scroll_w}px"
    vbox = svg.bounding_box()
    assert vbox is not None and vbox["y"] < 430, (
        f"216-piece Step 11-5 SVG pushed below fold on mobile: y={vbox['y'] if vbox else None}"
    )


def test_t2_f09_narrow_mobile_360x740_supply_strip_compact_zero_horizontal_overflow(
    mobile_page: Page,
) -> None:
    mobile_page.set_viewport_size({"width": 360, "height": 740})
    svg = get_2d_step_svg(mobile_page, "1-1")
    assert mobile_page.locator(".step2d-supply-strip").count() == 0
    scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 360, f"Horizontal overflow on narrow 360x740 mobile: scrollWidth={scroll_w}px"
    vbox = svg.bounding_box()
    assert vbox is not None and vbox["y"] < 430 and vbox["width"] >= 270


def test_t2_f09_zero_part_combine_step_5_14_renders_clean_2d_header_and_blueprint(
    page: Page,
) -> None:
    svg = get_2d_step_svg(page, "5-14")
    box = svg.bounding_box()
    assert box is not None and box["width"] >= 300 and box["height"] >= 110
    sheet = page.locator("#pdf2d-step-5-14")
    assert sheet.locator("input[data-cut-part]").count() == 0
    txt = sheet.text_content() or ""
    assert "NaN" not in txt and "undefined" not in txt


def test_t2_f09_retiring_step_11_5_and_9_1_show_readonly_retire_chips_without_checkboxes(
    page: Page,
) -> None:
    for sid, expected_runners in (("11-5", ("E1", "E2", "E5")), ("9-1", ("C5", "G6"))):
        sheet = open_step_in_2d_manual(page, sid)
        assert sheet.locator(".step2d-supply-strip").count() == 0
        assert sheet.locator(".paper-guide-parts").count() == 0
        assert "+Hộp" not in (sheet.text_content() or "")
        trays = require_contract_selector(
            page, f"#pdf2d-step-{sid} .step2d-part-tray", f"R6-F11 single .step2d-part-tray on {sid}"
        )
        assert trays.count() == 1, f"Expected exact 1 .step2d-part-tray on step {sid}, got {trays.count()}"
        txt = trays.first.text_content() or ""
        for rcode in expected_runners:
            assert rcode in txt, f"Expected runner {rcode} in step {sid} unified part tray, got {txt!r}"


def test_t2_f09_hydration_sweep_across_8_sections_confirms_zero_cut_part_inputs_anywhere(
    page: Page,
) -> None:
    for sid in ("1-1", "3-12", "4-8", "5-14", "6-1", "8-4", "10-2", "12-3"):
        open_step_in_2d_manual(page, sid)
    assert page.locator("[data-cut-part]").count() == 0
    assert page.locator(".step2d-cut-list").count() == 0


# ===========================================================================
# F10 — Boundary & Corner Cases for Visual `37 Runner` Unbox Station
# ===========================================================================

def test_t2_f10_completing_retiring_steps_updates_retired_badges_without_mutating_inspected_runners(
    page: Page,
) -> None:
    st_init = call_studio_debug(page, "getState")
    assert pick_first(st_init, "inspectedRunners", default=[]) == []

    for sid in ("11-5", "12-1"):
        jump_to_step_3d(page, sid)
        chk = page.locator("#chkStepCompleted")
        chk.scroll_into_view_if_needed()
        if not chk.is_checked():
            chk.click()

    switch_main_tab(page, "runners")
    st_after = call_studio_debug(page, "getState")
    assert pick_first(st_after, "inspectedRunners", default=[]) == [], (
        "[DECOUPLING VIOLATION — F10] Completing retiring steps mutated inspectedRunners!"
    )
    for rcode in ("E1", "E2", "F1"):
        badge = require_contract_selector(
            page,
            f'.runner-insp-card[data-runner-card="{rcode}"] [data-runner-retired-badge]',
            f"F10 retired badge on {rcode}",
        ).first
        expect(badge).to_be_visible()
        insp_ctrl = page.locator(f'[data-runner-inspect="{rcode}"]').first
        assert is_control_checked(insp_ctrl) is False


def test_t2_f10_runner_search_input_filters_matching_cards_and_handles_no_match_gracefully(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    require_contract_selector(page, ".runner-insp-card[data-runner-card]", "F10 40 cards")
    search = page.locator("#runnerSearchInput")
    search.fill("G6")
    expect(page.locator('.runner-insp-card[data-runner-card="G6"]')).to_be_visible()
    vis_g6 = page.evaluate(
        "() => Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]')).filter(c => !c.hidden && c.offsetParent !== null).length"
    )
    assert 1 <= vis_g6 < 10, f"Expected search 'G6' to narrow visible cards, got {vis_g6}"

    search.fill("ZZZ_NONEXISTENT_999")
    vis_none = page.evaluate(
        "() => Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]')).filter(c => !c.hidden && c.offsetParent !== null).length"
    )
    assert vis_none == 0, f"Expected 0 visible cards for nonexistent search, got {vis_none}"

    search.fill("")
    vis_all = page.evaluate(
        "() => Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]')).filter(c => !c.hidden && c.offsetParent !== null).length"
    )
    assert vis_all == 40, f"Clearing search must restore all 40 cards, got {vis_all}"


def test_t2_f10_runner_phase_category_filter_subsets_and_restores_all_40_cards(page: Page) -> None:
    switch_main_tab(page, "runners")
    require_contract_selector(page, ".runner-insp-card[data-runner-card]", "F10 40 cards")
    assert page.locator("#runnerPhaseFilter").count() == 0, (
        "[R6-F12] Forbidden duplicate dropdown #runnerPhaseFilter must be removed"
    )
    keys = get_runner_quick_filter_keys(page)
    non_all = [k for k in keys if k and k != "all"]
    assert len(non_all) >= 1, f"Expected quick filter chips inside #runnerQuickFilters, got {keys}"

    visible_cards_js = (
        "() => Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]'))"
        ".filter(c => !c.hidden && c.offsetParent !== null).length"
    )
    subset_counts = {}
    for chip_key in non_all:
        set_runner_quick_filter(page, chip_key)
        vis_sub = page.evaluate(visible_cards_js)
        assert 0 <= vis_sub <= 40, f"Invalid visible card count {vis_sub} for chip {chip_key!r}"
        subset_counts[chip_key] = vis_sub

    if not any(0 < cnt < 40 for cnt in subset_counts.values()):
        # Status-only chip bars (e.g. unchecked/checked/retired) need >=1 inspected runner to subset
        set_runner_quick_filter(page, "all")
        a1_ctrl = require_contract_selector(
            page, '[data-runner-inspect="A1"]', "F10 A1 inspect toggle"
        ).first
        set_control_checked(a1_ctrl, True)
        try:
            for chip_key in non_all:
                set_runner_quick_filter(page, chip_key)
                vis_sub = page.evaluate(visible_cards_js)
                assert 0 <= vis_sub <= 40, (
                    f"Invalid visible card count {vis_sub} for chip {chip_key!r} after inspect"
                )
                subset_counts[chip_key] = vis_sub
        finally:
            set_runner_quick_filter(page, "all")
            set_control_checked(a1_ctrl, False)

    assert any(0 < cnt < 40 for cnt in subset_counts.values()), (
        f"Expected at least one quick filter chip to subset 40 cards (0 < cnt < 40), got {subset_counts}"
    )

    set_runner_quick_filter(page, "all")
    vis_all = page.evaluate(visible_cards_js)
    assert vis_all == 40


def test_t2_f10_inspecting_special_accessories_base_pe_a47_decal_tracks_inspected_extras(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    for code in ("BASE", "PE_A47", "DECAL"):
        ctrl = require_contract_selector(
            page, f'[data-runner-inspect="{code}"]', f"F10 inspect {code}"
        ).first
        ctrl.scroll_into_view_if_needed()
        ctrl.click()
    # Uncheck BASE
    page.locator('[data-runner-inspect="BASE"]').first.click()

    st = call_studio_debug(page, "getState")
    extras = pick_first(st, "inspectedExtras", default=[])
    assert "PE_A47" in extras and "DECAL" in extras and "BASE" not in extras, (
        f"Expected inspectedExtras=['PE_A47','DECAL'], got {extras!r}"
    )


def test_t2_f10_mobile_390x844_40_card_grid_and_zoom_modal_fit_within_viewport(
    mobile_page: Page,
) -> None:
    switch_main_tab(mobile_page, "runners")
    card = require_contract_selector(
        mobile_page, '.runner-insp-card[data-runner-card="G6"]', "F10 mobile G6 card"
    ).first

    mob_audit = mobile_page.evaluate(
        """() => {
            const cards = Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]'));
            const metrics = cards.map((c) => {
                const code = c.getAttribute('data-runner-card') || '';
                const visual = c.querySelector('.runner-card-visual');
                const directSvg = visual ? visual.querySelector(':scope > svg') : null;
                const directSvgCount = visual ? visual.querySelectorAll(':scope > svg').length : 0;
                const pill = visual ? visual.querySelector('.runner-zoom-pill') : null;
                const pillIcon = pill ? pill.querySelector('svg.ic') : null;
                const zoomTrigger = c.querySelector('[data-runner-zoom], .runner-zoom-pill, .runner-card-visual');
                const overlayCount = c.querySelectorAll('.runner-crop-overlay').length;
                const vRect = visual ? visual.getBoundingClientRect() : { width: 0, height: 0 };
                const sRect = directSvg ? directSvg.getBoundingClientRect() : { width: 0, height: 0 };
                const pRect = pill ? pill.getBoundingClientRect() : { width: 0, height: 0 };
                const iRect = pillIcon ? pillIcon.getBoundingClientRect() : { width: 0, height: 0 };
                const vArea = vRect.width * vRect.height;
                return {
                    code,
                    hasDirectSvg: Boolean(directSvg && !directSvg.classList.contains('ic') && directSvgCount === 1),
                    svgW: sRect.width,
                    svgH: sRect.height,
                    hasZoomTrigger: Boolean(zoomTrigger),
                    overlayCount,
                    hasPill: Boolean(pill),
                    pillText: pill ? (pill.textContent || '').trim() : '',
                    pillW: pRect.width,
                    pillH: pRect.height,
                    pillAreaRatio: vArea > 0 ? ((pRect.width * pRect.height) / vArea) : 999,
                    hasPillIcon: Boolean(pillIcon),
                    iconW: iRect.width,
                    iconH: iRect.height,
                };
            });
            const oversizedIcons = Array.from(document.querySelectorAll('svg.ic'))
                .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 28 || r.height > 28; })
                .length;
            return {
                scrollW: document.documentElement.scrollWidth,
                cards: metrics,
                oversizedIcons,
            };
        }"""
    )
    assert mob_audit["scrollW"] <= 390, f"Mobile Kho Vỉ grid horizontal overflow: {mob_audit['scrollW']}px"
    assert len(mob_audit["cards"]) == 40
    overlay_bad = [c for c in mob_audit["cards"] if c["overlayCount"] > 0]
    assert not overlay_bad, (
        f"[R6-F12 MOBILE OVERLAY REGRESSION] Expected 0 .runner-crop-overlay on 390x844 mobile: {overlay_bad[:3]}"
    )
    bad_mob = [
        c for c in mob_audit["cards"]
        if not c["hasDirectSvg"] or c["svgW"] <= 60 or c["svgH"] <= 60 or not c["hasZoomTrigger"]
        or (
            c["hasPill"]
            and (
                c["pillText"] != ""
                or not (0 < c["pillW"] <= 96)
                or not (0 < c["pillH"] <= 32)
                or c["pillAreaRatio"] > 0.20
                or (c["hasPillIcon"] and (not (8 <= c["iconW"] <= 24) or not (8 <= c["iconH"] <= 24)))
            )
        )
    ]
    assert not bad_mob, (
        f"[F10 MOBILE 390x844 OCCLUSION REGRESSION] {len(bad_mob)}/40 cards failed bounds: {bad_mob[:3]}"
    )
    assert mob_audit["oversizedIcons"] == 0, (
        f"Expected 0 oversized svg.ic (>28px) on 390x844 mobile, got {mob_audit['oversizedIcons']}"
    )

    card.scroll_into_view_if_needed()
    card.locator("[data-runner-zoom], .runner-card-visual").first.click()
    modal = require_contract_selector(mobile_page, "#runnerZoomModal", "F10 mobile #runnerZoomModal").first
    expect(modal).to_be_visible()
    mbox = modal.bounding_box()
    assert mbox is not None and mbox["width"] <= 390.5, f"#runnerZoomModal overflows 390px mobile: {mbox}"
    close_zoom_modal(mobile_page, "runnerZoomModal")


# ===========================================================================
# F11 — Boundary & Corner Cases for Mechanical Workshop Switchboard
# ===========================================================================

def test_t2_f11_isolate_step_never_black_screens_across_zero_part_and_part_bearing_combine_steps(
    page: Page,
) -> None:
    set_isolate_step_3d(page, True)
    for sid in ("3-10", "4-10", "8-6", "11-7", "12-3"):
        jump_to_step_3d(page, sid)
        wait_raf_frames(page, 2)
        px = sample_webgl_canvas(page, patch_size=180)
        assert px["nonZeroAlpha"] > 400, (
            f"[BLACK-SCREEN BUG — F11] Combine step {sid} with isolateStep=True rendered blank: {px}"
        )


def test_t2_f11_fullkit_return_banner_preserves_orig_route_and_divergent_step_3_10(
    page: Page,
) -> None:
    switch_route_mode(page, "orig")
    jump_to_step_3d(page, "3-10")
    seq_loc = page.locator("#timelineSeqCounter, #stepCodeBadge").first
    expect(seq_loc).to_contain_text(re.compile(r"(?:SEQ\s*|#)0?22\s*/\s*96", re.I))

    set_stage_mode_3d(page, "fullkit")
    banner = require_contract_selector(
        page, ':is(#tab-3d, [data-panel="studio"]) #fullKitReturnBanner', "F11 #fullKitReturnBanner"
    ).first
    expect(banner).to_be_visible()
    banner.locator("button, [role='button']").first.click()

    st = call_studio_debug(page, "getState")
    assert st.get("routeMode") == "orig"
    assert pick_first(st, "currentStep", "stepId", "step") == "3-10"
    expect(seq_loc).to_contain_text(re.compile(r"(?:SEQ\s*|#)0?22\s*/\s*96", re.I))


def test_t2_f11_mobile_390x844_horizontal_workshop_toolbar_exposes_switches_directly(
    mobile_page: Page,
) -> None:
    switch_main_tab(mobile_page, "3d")
    studio = ':is(#tab-3d, [data-panel="studio"])'
    opened = ensure_studio_options_open(mobile_page)
    try:
        for sel, name in (
            (f"{studio} #btnWorkshopColor, {studio} [data-color-mode]", "Color"),
            (f"{studio} #btnWorkshopXray, {studio} [data-xray-mode]", "X-Ray"),
            (f'{studio} [data-decal-mode="batch_end"]', "Decal batch_end"),
            (f"{studio} #btnWorkshopIsolate", "Isolate"),
            (f"{studio} #btnToggleFunnel", "Funnel"),
        ):
            loc = require_contract_selector(mobile_page, sel, f"F11 mobile toolbar {name}").first
            loc.scroll_into_view_if_needed()
            expect(loc).to_be_visible()
    finally:
        if opened:
            close_studio_options_if_open(mobile_page)


def test_t2_f11_workshop_explain_bar_updates_distinctly_across_six_different_controls(
    page: Page,
) -> None:
    bar = require_contract_selector(
        page, ':is(#tab-3d, [data-panel="studio"]) #workshopExplainBar', "F11 #workshopExplainBar"
    ).first
    texts = []

    set_color_mode_3d(page, "gray_cad", force_click=True)
    texts.append((bar.text_content() or "").strip())

    set_xray_mode_3d(page, "ghost", force_click=True)
    texts.append((bar.text_content() or "").strip())

    set_xray_mode_3d(page, "frame_only", force_click=True)
    texts.append((bar.text_content() or "").strip())

    set_decal_mode_3d(page, "none")
    texts.append((bar.text_content() or "").strip())

    set_isolate_step_3d(page, True)
    texts.append((bar.text_content() or "").strip())

    set_stage_mode_3d(page, "fullkit")
    texts.append((bar.text_content() or "").strip())

    assert all(len(t) >= 15 for t in texts), f"Empty explanation detected in {texts!r}"
    assert len(set(texts)) >= 5, f"Expected distinct live explanations across 6 switches, got {texts!r}"


def test_t2_f11_switchboard_active_led_classes_reflect_live_state_accurately(page: Page) -> None:
    btn = require_contract_selector(
        page, ':is(#tab-3d, [data-panel="studio"]) #btnWorkshopIsolate', "F11 #btnWorkshopIsolate"
    ).first
    set_isolate_step_3d(page, True)
    active_sig = (btn.get_attribute("class") or "") + " " + (btn.get_attribute("aria-pressed") or "")
    assert "active" in active_sig or "true" in active_sig, (
        f"Expected active LED/aria-pressed on #btnWorkshopIsolate when ON, got {active_sig!r}"
    )

    set_isolate_step_3d(page, False)
    off_sig = (btn.get_attribute("class") or "") + " " + (btn.get_attribute("aria-pressed") or "")
    assert off_sig != active_sig, "Expected #btnWorkshopIsolate active indicator to clear when OFF"


# ===========================================================================
# F12 — Boundary & Corner Cases for CAD-Grade `OrbitControls` & Camera
# ===========================================================================

def test_t2_f12_spherical_front_to_back_transition_maintains_safe_radial_distance_no_torso_clip(
    page: Page,
) -> None:
    switch_main_tab(page, "3d")
    dock = page.locator("#camPresetsDock")
    dock.locator('[data-cam-angle="front"]').first.click()
    page.wait_for_timeout(420)
    wait_raf_frames(page, 2)

    dock.locator('[data-cam-angle="back"]').first.click()
    distances = []
    for _ in range(7):
        page.wait_for_timeout(55)
        cam = call_studio_debug(page, "getCameraInfo")
        pos = as_xyz(pick_first(cam, "position", "camPos"))
        tgt = as_xyz(pick_first(cam, "target", "pivot"))
        distances.append(vec_dist(pos, tgt))

    assert min(distances) > 1.0, (
        f"[TORSO CLIPPING BUG — F12] Camera cut linearly near pivot during Front->Back transition: {distances}"
    )


def test_t2_f12_pointer_drag_or_wheel_immediately_cancels_inflight_camera_preset_transition(
    page: Page,
) -> None:
    switch_main_tab(page, "3d")
    dock = page.locator("#camPresetsDock")
    dock.locator('[data-cam-angle="front"]').first.click()
    page.wait_for_timeout(350)

    dock.locator('[data-cam-angle="back"]').first.click()
    page.wait_for_timeout(40)
    orbit_drag_canvas(page, dx=-110.0, dy=25.0, steps=4)
    cam_mid = call_studio_debug(page, "getCameraInfo")
    pos_mid = as_xyz(pick_first(cam_mid, "position", "camPos"))
    page.wait_for_timeout(250)
    cam_settled = call_studio_debug(page, "getCameraInfo")
    pos_settled = as_xyz(pick_first(cam_settled, "position", "camPos"))
    # Once cancelled by user drag, camera must not keep flying all the way to the opposite preset
    assert vec_dist(pos_mid, pos_settled) < 1.2, (
        f"In-flight camera preset was not cancelled by user drag: mid={pos_mid}, settled={pos_settled}"
    )


def test_t2_f12_extreme_vertical_drag_respects_polar_angle_bounds_no_upside_down_flip(
    page: Page,
) -> None:
    orbit_drag_canvas(page, dx=0.0, dy=-480.0, steps=10)
    cam_low = call_studio_debug(page, "getCameraInfo")
    p_low = as_xyz(pick_first(cam_low, "position", "camPos"))
    t_low = as_xyz(pick_first(cam_low, "target", "pivot"))
    horiz_low = math.hypot(p_low[0] - t_low[0], p_low[2] - t_low[2])

    orbit_drag_canvas(page, dx=0.0, dy=760.0, steps=12)
    cam_high = call_studio_debug(page, "getCameraInfo")
    p_high = as_xyz(pick_first(cam_high, "position", "camPos"))
    t_high = as_xyz(pick_first(cam_high, "target", "pivot"))
    horiz_high = math.hypot(p_high[0] - t_high[0], p_high[2] - t_high[2])

    assert horiz_low > 0.05 and horiz_high > 0.05, (
        f"Camera hit gimbal lock / flipped over pole: horiz=({horiz_low}, {horiz_high})"
    )


def test_t2_f12_double_click_desktop_and_double_tap_mobile_raycast_focus_cleanly(
    desktop_page: Page, mobile_page: Page
) -> None:
    park_page_non_3d(mobile_page)
    jump_to_step_3d(desktop_page, "5-14")
    double_tap_or_dblclick_canvas(desktop_page, is_mobile=False, norm_x=0.5, norm_y=0.45)
    as_xyz(pick_first(call_studio_debug(desktop_page, "getCameraInfo"), "target", "pivot"))
    assert sample_webgl_canvas(desktop_page)["nonZeroAlpha"] > 400
    assert get_page_errors(desktop_page) == []

    park_page_non_3d(desktop_page)
    jump_to_step_3d(mobile_page, "5-14")
    double_tap_or_dblclick_canvas(mobile_page, is_mobile=True, norm_x=0.5, norm_y=0.45)
    as_xyz(pick_first(call_studio_debug(mobile_page, "getCameraInfo"), "target", "pivot"))
    assert sample_webgl_canvas(mobile_page)["nonZeroAlpha"] > 300
    assert get_page_errors(mobile_page) == []


def test_t2_f12_rear_orbit_on_step_1_1_nip_phase_handles_sprue_auto_fade_unobscured(
    page: Page,
) -> None:
    jump_to_step_3d(page, "1-1")
    set_step_anim_progress(page, 10)
    page.locator('#camPresetsDock [data-cam-angle="back"]').first.click()
    page.wait_for_timeout(420)
    wait_raf_frames(page, 3)
    cam = call_studio_debug(page, "getCameraInfo")
    _, _, cz = as_xyz(pick_first(cam, "position", "camPos"))
    assert cz < 0, f"Expected rear camera Z < 0, got {cz}"
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 300


# ===========================================================================
# F13 — Boundary & Corner Cases for Full 96-Step Cinema Choreography
# ===========================================================================

def test_t2_f13_full_cinema_multi_step_playback_leaks_zero_webgl_geometries(page: Page) -> None:
    jump_to_step_3d(page, "1-1")
    start_full_cinema(page)
    cycle_timeline_speed(page)
    page.wait_for_timeout(600)
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    page.wait_for_timeout(1800)
    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    exit_cinema_if_active(page)
    assert (g1 - g0) <= 35, f"WebGL geometry leak during Full Cinema playback: {g0} -> {g1}"


def test_t2_f13_full_cinema_on_zero_part_combine_step_5_14_skips_empty_sprue_cleanly(
    page: Page,
) -> None:
    start_cinema_on_current_step(page, "5-14")
    sprue = call_studio_debug(page, "getSprueStats")
    vis = bool(pick_first(sprue, "visible", "sprueVisible", default=False))
    rcount = int(pick_first(sprue, "runnerCount", "runners", "frameCount", default=0))
    assert not vis or rcount == 0
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400
    exit_cinema_if_active(page)


def test_t2_f13_cycling_cinema_speed_pause_and_autocam_with_runner_cuts_preserves_playback(
    page: Page,
) -> None:
    assert page.locator("#cinemaHudBar").count() == 0, "[R6-F9] Forbidden legacy #cinemaHudBar must be absent"
    jump_to_step_3d(page, "2-1")
    start_full_cinema(page)
    cycle_timeline_speed(page)
    toggle_timeline_play(page, False)
    assert is_timeline_playing(page) is False
    set_timeline_playback_scope(page, "step")
    set_timeline_playback_scope(page, "full")
    toggle_timeline_play(page, True)
    expect(page.locator("#studioTimelineBar")).to_be_visible()
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 350
    exit_cinema_if_active(page)


def test_t2_f13_starting_and_exiting_full_cinema_three_times_leaves_zero_stuck_hud(
    page: Page,
) -> None:
    for _ in range(3):
        assert page.locator("#cinemaHudBar, #cinemaMenuPopover").count() == 0
        start_full_cinema(page)
        expect(page.locator("#studioTimelineBar")).to_be_visible()
        assert is_timeline_playing(page) is True
        exit_cinema_if_active(page)
        assert is_timeline_playing(page) is False
    jump_to_step_3d(page, "1-3")
    st = call_studio_debug(page, "getState")
    assert pick_first(st, "currentStep", "stepId", "step") == "1-3"
    seq_loc = page.locator("#timelineSeqCounter, #stepCodeBadge").first
    expect(seq_loc).to_contain_text(re.compile(r"(?:SEQ\s*|#)0?3\s*/\s*96|1-3", re.I))


def test_t2_f13_cinema_webm_record_control_initializes_or_reports_cleanly_zero_pageerror(
    page: Page,
) -> None:
    assert page.locator("#btnVideoExportMenu, #videoExportPopover").count() == 0, (
        "[R6-F9] Legacy #btnVideoExportMenu / #videoExportPopover must be absent"
    )
    jump_to_step_3d(page, "1-1")
    rec_btn = require_contract_selector(
        page, "#studioTimelineBar #btnExportWebm, #btnExportWebm", "F13/R6-F9 #btnExportWebm"
    ).first
    expect(rec_btn).to_be_visible()
    if rec_btn.is_enabled():
        rec_btn.click()
        page.wait_for_timeout(350)
        if rec_btn.is_visible() and rec_btn.is_enabled():
            rec_btn.click()
    exit_cinema_if_active(page)
    assert get_page_errors(page) == []


# ===========================================================================
# F14 — Boundary & Corner Cases for Synchronized 3D + 2D Master Decal Pass
# ===========================================================================

def test_t2_f14_cross_tab_jump_3d_zone_works_on_extremes_dz_01_dz_08_and_dz_10(page: Page) -> None:
    for zid in ("DZ-01", "DZ-08", "DZ-10"):
        panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
        btn = require_contract_selector(
            page, f'#decalMasterPanel [data-jump-3d-zone="{zid}"]', f"F14 jump 3D {zid}"
        ).first
        btn.scroll_into_view_if_needed()
        btn.click()
        wait_raf_frames(page, 3)

        expect(page.locator(':is(#tab-3d, [data-panel="studio"])').first).to_be_visible()
        st = call_studio_debug(page, "getState")
        dstats = call_studio_debug(page, "getDecalStats")
        assert pick_first(st, "stageMode", "stageViewMode") == "decal_pass"
        assert (
            pick_first(dstats, "activeZoneId", "activeZone") == zid
            or st.get("activeDecalZone") == zid
        )
        assert sample_webgl_canvas(page)["nonZeroAlpha"] > 300


def test_t2_f14_returning_from_3d_decal_pass_to_sach_2d_preserves_batch_end_and_zone_checks(
    page: Page,
) -> None:
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    for zid in ("DZ-02", "DZ-09"):
        chk = panel.locator(f'[data-decal-zone-check="{zid}"]').first
        set_control_checked(chk, True)

    panel.locator('[data-jump-3d-zone="DZ-09"]').first.click()
    wait_raf_frames(page, 2)
    switch_main_tab(page, "2d")

    st = call_studio_debug(page, "getState")
    assert st.get("decalMode") == "batch_end"
    assert is_control_checked(page.locator('#decalMasterPanel [data-decal-zone-check="DZ-02"]').first) is True
    assert is_control_checked(page.locator('#decalMasterPanel [data-decal-zone-check="DZ-09"]').first) is True


def test_t2_f14_toggling_decal_mode_while_inside_3d_decal_pass_updates_meshes_and_explain_bar(
    page: Page,
) -> None:
    set_stage_mode_3d(page, "decal_pass")
    set_decal_mode_3d(page, "none")
    d_none = call_studio_debug(page, "getDecalStats")
    assert decal_visible_count(d_none) == 0

    set_decal_mode_3d(page, "step")
    d_step = call_studio_debug(page, "getDecalStats")
    assert decal_visible_count(d_step) == 44


def test_t2_f14_mobile_390x844_jump_3d_zone_dz_10_switches_tab_and_renders_canvas_cleanly(
    mobile_page: Page,
) -> None:
    panel = open_decal_master_panel_2d(mobile_page, ensure_batch_end=True)
    btn = require_contract_selector(
        mobile_page, '#decalMasterPanel [data-jump-3d-zone="DZ-10"]', "F14 mobile jump DZ-10"
    ).first
    btn.scroll_into_view_if_needed()
    btn.click()
    wait_raf_frames(mobile_page, 3)

    expect(mobile_page.locator(':is(#tab-3d, [data-panel="studio"])').first).to_be_visible()
    st = call_studio_debug(mobile_page, "getState")
    assert pick_first(st, "stageMode", "stageViewMode") == "decal_pass"
    assert sample_webgl_canvas(mobile_page)["nonZeroAlpha"] > 250


def test_t2_f14_rapid_cross_tab_3d_2d_decal_mode_switching_maintains_100_percent_parity(
    page: Page,
) -> None:
    set_decal_mode_3d(page, "none")
    set_decal_mode_2d(page, "batch_end")
    set_decal_mode_3d(page, "step")
    set_decal_mode_2d(page, "none")
    set_decal_mode_3d(page, "batch_end")

    st = call_studio_debug(page, "getState")
    assert st.get("decalMode") == "batch_end"
    switch_main_tab(page, "2d")
    s2d_ctrl = page.locator("#s2dDecalControl").first
    if s2d_ctrl.count() > 0 and str(s2d_ctrl.evaluate("el => el.tagName.toLowerCase()")) == "select":
        assert s2d_ctrl.input_value() == "batch_end"
    else:
        b2d = page.locator(
            '#s2dDecalControl [data-decal-mode="batch_end"], :is(#tab-2d, [data-panel="manual2d"]) [data-decal-mode="batch_end"]'
        ).first
        sig = (b2d.get_attribute("class") or "") + " " + (b2d.get_attribute("aria-pressed") or "")
        assert "active" in sig or "true" in sig


# ===========================================================================
# F15 — Boundary & Corner Cases for `localStorage` & `firestore.rules`
# ===========================================================================

def test_t2_f15_corrupt_local_storage_json_recovers_gracefully_on_reload_zero_pageerror(
    page: Page,
) -> None:
    page.evaluate(
        """([v4Key, v3Key]) => {
            localStorage.clear();
            localStorage.setItem(v4Key, '{corrupt_unterminated_json!!!');
            localStorage.setItem(v3Key, '{corrupt_unterminated_json!!!');
        }""",
        [kit_storage_key(DEFAULT_KIT_ID), LOCAL_STORAGE_KEY],
    )
    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)

    st = call_studio_debug(page, "getState")
    assert st.get("routeMode") == "smart"
    assert pick_first(st, "currentStep", "stepId", "step") == "1-1"
    assert st.get("decalMode") == "step"
    assert get_page_errors(page) == []


def test_t2_f15_poisoned_schema_types_and_nonexistent_step_3_1_sanitize_to_valid_defaults(
    page: Page,
) -> None:
    poisoned = json.dumps(
        {
            "routeMode": "hacked_mode",
            "currentStep": "3-1",  # '3-1' does NOT exist in dataset or firestore.rules!
            "decalMode": 9999,
            "colorMode": "neon_pink",
            "xrayMode": ["invalid"],
            "completedSteps": "not_an_array",
            "inspectedRunners": 12345,
            "inspectedExtras": {"bad": True},
            "decalZonesDone": None,
            "notes": 777,
        }
    )
    page.evaluate(
        """([v4Key, v3Key, val]) => {
            localStorage.clear();
            localStorage.setItem(v4Key, val);
            localStorage.setItem(v3Key, val);
        }""",
        [kit_storage_key(DEFAULT_KIT_ID), LOCAL_STORAGE_KEY, poisoned],
    )
    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)

    st = call_studio_debug(page, "getState")
    assert st.get("routeMode") in ("smart", "orig")
    assert pick_first(st, "currentStep", "stepId", "step") in VALID_STEP_IDS
    assert st.get("decalMode") in ("step", "none", "batch_end")
    payload = extract_firestore_session_payload(page, uid="uid_poison_audit")
    assert_valid_firestore_build_session(payload, expected_uid="uid_poison_audit")
    assert get_page_errors(page) == []


def test_t2_f15_800_char_vietnamese_notes_plus_full_metadata_fits_within_1000_char_firestore_limit(
    page: Page,
) -> None:
    set_decal_mode_3d(page, "batch_end")
    set_color_mode_3d(page, "gray_cad")
    set_xray_mode_3d(page, "ghost")

    switch_main_tab(page, "runners")
    for extra in ("BASE", "PE_A47", "DECAL"):
        ctrl = require_contract_selector(page, f'[data-runner-inspect="{extra}"]', f"F15 {extra}").first
        ctrl.scroll_into_view_if_needed()
        ctrl.click()

    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    for zid in MASTER_DECAL_ZONE_IDS:
        chk = panel.locator(f'[data-decal-zone-check="{zid}"]').first
        set_control_checked(chk, True)

    switch_main_tab(page, "3d")
    note_800 = ("Sơn lót xám Mr.Surfacer 1500 & kẻ lằn chìm Tamiya Panel Line Accent. " * 14)[:800]
    assert len(note_800) == 800
    page.locator("#builderNotesInput").fill(note_800)

    payload = extract_firestore_session_payload(page, uid="uid_800_budget")
    assert_valid_firestore_build_session(payload, expected_uid="uid_800_budget")
    assert len(payload["notes"]) <= 1000
    m = re.search(r"<!--rx93:(\{.*\})-->\s*$", payload["notes"])
    assert m is not None, f"Missing or broken <!--rx93:...--> trailer on 800-char note: {payload['notes'][-180:]!r}"
    json.loads(m.group(1))


def test_t2_f15_adversarial_1400_char_notes_truncates_user_body_while_preserving_valid_json_trailer(
    page: Page,
) -> None:
    set_decal_mode_3d(page, "batch_end")
    switch_main_tab(page, "runners")
    require_contract_selector(page, '[data-runner-inspect="PE_A47"]', "F15 PE_A47").first.click()

    switch_main_tab(page, "3d")
    note_1400 = "XƯỞNG_RX93_GHI_CHÚ_SIÊU_DÀI_" * 52  # > 1400 chars
    assert len(note_1400) > 1400
    page.locator("#builderNotesInput").fill(note_1400)

    payload = extract_firestore_session_payload(page, uid="uid_1400_overflow")
    assert_valid_firestore_build_session(payload, expected_uid="uid_1400_overflow")
    assert len(payload["notes"]) <= 1000
    m = re.search(r"<!--rx93:(\{.*\})-->\s*$", payload["notes"])
    assert m is not None, (
        "1400-char note overflow sliced off closing `-->` of <!--rx93:{...}--> trailer instead of truncating user body first!"
    )
    trailer = json.loads(m.group(1))
    assert isinstance(trailer, dict)


def test_t2_f15_firestore_payload_while_in_decal_pass_or_fullkit_keeps_current_step_in_valid_step_ids(
    page: Page,
) -> None:
    jump_to_step_3d(page, "4-8")
    set_stage_mode_3d(page, "decal_pass")
    select_3d_decal_zone(page, "DZ-09")
    p_decal = extract_firestore_session_payload(page, uid="uid_decal_pass_step")
    assert_valid_firestore_build_session(p_decal, expected_uid="uid_decal_pass_step")
    assert p_decal["currentStep"] in VALID_STEP_IDS

    set_stage_mode_3d(page, "fullkit")
    p_full = extract_firestore_session_payload(page, uid="uid_fullkit_step")
    assert_valid_firestore_build_session(p_full, expected_uid="uid_fullkit_step")
    assert p_full["currentStep"] in VALID_STEP_IDS


# ===========================================================================
# F16 — Boundary, Security & Resilience Cases for Production Delivery
# ===========================================================================

def test_t2_f16_sensitive_workspace_files_never_exposed_over_http(base_url: str) -> None:
    probes = [
        ("/server.js", "express.static", True),
        ("/package.json", '"dependencies"', True),
        ("/.gcloudignore", "node_modules", False),
        ("/firestore.rules", "rules_version", True),
        ("/src/client.js", "buildSculptedNuGundam", True),
        ("/.agents/teamwork/ORIGINAL_REQUEST.md", "Initial Request", True),
    ]
    for path, forbidden_snippet, require_404 in probes:
        st, _, body = http_fetch(base_url, path)
        text = body.decode("utf-8", errors="ignore")
        assert forbidden_snippet not in text, (
            f"[SECURITY LEAK — F16] HTTP GET {path} (status={st}) exposed sensitive content {forbidden_snippet!r}"
        )
        if require_404:
            assert st == 404, (
                f"[R6-F3 STRICT 404] Expected HTTP 404 for missing/private file extension probe {path}, got {st}"
            )


def test_t2_f16_spa_deep_link_and_query_hash_urls_boot_cleanly_zero_pageerror(
    page: Page, base_url: str
) -> None:
    # 1. Root catalog URL with query/hash boots Hangar Catalog cleanly
    page.goto(f"{base_url}/?brand=Bandai#catalog", wait_until="domcontentloaded")
    wait_hangar_ready(page)
    assert get_page_errors(page) == []

    # 2. GLB-backed RX-93 workshop deep link boots Workshop + live WebGL2 cleanly
    page.goto(f"{base_url}/kit/{DEFAULT_KIT_ID}?step=1-1#preview", wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)
    assert get_kit_info(page).get("id") == DEFAULT_KIT_ID
    expect(page.locator("#tab-3d")).to_be_visible()
    expect(page.locator("#webglStatusOverlay")).to_be_hidden()
    px_rx93 = sample_webgl_canvas(page)
    assert px_rx93["hasWebGL2"] is True and px_rx93["nonZeroAlpha"] > 350
    assert get_page_errors(page) == []

    # 3. Non-GLB Kit #2 deep link boots cleanly under Contract §3 (2D-Only policy)
    page.goto(f"{base_url}/kit/{KIT2_ID}", wait_until="domcontentloaded")
    wait_workshop_ready(page, KIT2_ID)
    assert get_kit_info(page).get("id") == KIT2_ID
    minfo = call_studio_debug(page, "getModelInfo")
    assert minfo.get("kitId") == KIT2_ID and minfo.get("source") == "2d-only", minfo
    assert minfo.get("modelUrl") in (None, "") and minfo.get("glbUrl") in (None, ""), minfo
    assert minfo.get("upgradedFromGLB") is False and minfo.get("glbLoaded") is False, minfo
    assert int(minfo.get("totalPartGroups", -1)) == 0 and int(minfo.get("glbMeshCount", -1)) == 0, minfo
    st = call_studio_debug(page, "getState")
    assert int(pick_first(st, "visiblePartCount", "visibleParts", default=-1)) == 0, st
    sprue = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is False, sprue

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
    assert "var(--bp-" in svg_info["html"]
    sheet_txt = (page.locator('article.pdf-sheet[data-step-id="1-1"]').first.text_content() or "").upper()
    assert "RX-93" not in sheet_txt and "FIN FUNNEL" not in sheet_txt
    assert "RX-78-2" in sheet_txt and "BANDAI 2D BLUEPRINT" in sheet_txt

    switch_main_tab(page, "3d")
    wait_raf_frames(page, 2)
    expect(page.locator("#webglStatusOverlay")).to_be_visible()
    card = page.locator("#webglStatusCard")
    expect(card).to_be_visible()
    assert bool(card.evaluate("el => el.classList.contains('is-2d-only')"))
    expect(page.locator("#webglStatusTitle")).to_contain_text(re.compile(r"2D\s*Only", re.I))
    expect(page.locator("#btnRetryWebGL")).to_be_hidden()
    expect(page.locator('[data-2d-only-actions] [data-action="open-2d-manual"]')).to_be_visible()
    expect(page.locator('[data-2d-only-actions] [data-action="open-rx93-3d"]')).to_be_visible()
    px_rx78 = sample_webgl_canvas(page, patch_size=400)
    assert px_rx78["hasWebGL2"] is True and px_rx78["nonZeroAlpha"] == 0, px_rx78
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


def test_t2_f16_responsive_orientation_resize_360x740_to_844x390_to_1440x900(page: Page) -> None:
    switch_main_tab(page, "3d")
    for w, h in ((360, 740), (844, 390), (1440, 900)):
        page.set_viewport_size({"width": w, "height": h})
        wait_raf_frames(page, 3)
        scroll_w = page.evaluate("() => document.documentElement.scrollWidth")
        assert scroll_w <= w, f"Horizontal overflow after resize to {w}x{h}: scrollWidth={scroll_w}px"
        px = sample_webgl_canvas(page)
        assert px["width"] > 200 and px["height"] > 150 and px["nonZeroAlpha"] > 250


def test_t2_f16_concurrent_16_request_http_burst_succeeds_with_zero_errors(base_url: str) -> None:
    targets = [
        ("/api/health", "application/json"),
        ("/", "text/html"),
        ("/manuals/runners_a.webp", "image/webp"),
        ("/manuals/runners_b.webp", "image/webp"),
        ("/manuals/runners_c.webp", "image/webp"),
        ("/manuals/runners_d.webp", "image/webp"),
        ("/manuals/cover.webp", "image/webp"),
        ("/manuals/sec1.webp", "image/webp"),
    ] * 2  # 16 concurrent requests

    def _probe(item: tuple[str, str]) -> tuple[str, int, str]:
        path, expected_ct = item
        st, hdrs, _ = http_fetch(base_url, path)
        return path, st, hdrs.get("content-type", "")

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(_probe, targets))

    for (path, expected_ct), (_, st, actual_ct) in zip(targets, results):
        assert st == 200, f"Concurrent burst failed on {path}: HTTP {st}"
        assert expected_ct in actual_ct.lower(), (
            f"Concurrent burst wrong Content-Type on {path}: expected {expected_ct!r}, got {actual_ct!r}"
        )


def test_t2_f16_xss_untrusted_payloads_in_runner_search_and_builder_notes_never_execute(
    page: Page,
) -> None:
    xss_payload = '<img src=x onerror="window.__RX93_XSS=1"><svg onload="window.__RX93_XSS=2">'
    page.locator("#builderNotesInput").fill(xss_payload)
    switch_main_tab(page, "runners")
    page.locator("#runnerSearchInput").fill(xss_payload)
    page.wait_for_timeout(120)
    xss_flag = page.evaluate("() => window.__RX93_XSS ?? null")
    assert xss_flag is None, f"[XSS VULNERABILITY — F16] Untrusted HTML executed script: {xss_flag}"
    assert get_page_errors(page) == []
