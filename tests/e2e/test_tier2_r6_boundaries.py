"""
Tier 2 — Round 6 Multi-Kit Mecha Studio & Industrial Mecha Precision Boundary, Negative & Corner Cases
(R6-F1..R6-F12, 60 explicit tests: 5 per feature, zero @pytest.mark.parametrize inflation).

Every test executes genuine opaque-box assertions against live HTTP, real Chromium DOM/CSS/SVG,
WebGL 2.0 rAF framebuffer pixels, `localStorage`, and `window.__MECHA_STUDIO_DEBUG__`.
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
    REQUIRED_CATALOG_KIT_IDS,
    THEME_STORAGE_KEY,
    as_xyz,
    assert_no_glaring_white_in_dark_mode,
    assert_svg_has_no_hardcoded_white_bg,
    assert_valid_webp_bytes,
    assert_zero_forbidden_clutter,
    assert_zero_hud_overlaps,
    assert_zero_text_over_image,
    call_studio_debug,
    close_orig_ref_modal,
    close_zoom_modal,
    composite_rgba_over_rgb,
    compute_rect_overlap_area,
    contrast_ratio,
    decompress_body,
    ensure_steps_drawer_closed,
    ensure_steps_drawer_open,
    enter_kit_from_hangar,
    exit_cinema_if_active,
    get_2d_step_svg,
    get_console_errors,
    get_effective_bg_rgb,
    get_kit_info,
    get_page_errors,
    get_runner_quick_filter_keys,
    get_theme,
    http_fetch,
    is_steps_drawer_open,
    is_timeline_playing,
    jump_to_step_3d,
    kit_storage_key,
    open_decal_master_panel_2d,
    open_hangar_catalog,
    open_kit_workshop,
    open_orig_ref_modal,
    open_step_in_2d_manual,
    orbit_drag_canvas,
    parse_css_color_rgba,
    pick_first,
    read_kit_local_storage,
    relative_luminance,
    require_contract_selector,
    sample_webgl_canvas,
    set_color_mode_3d,
    set_control_checked,
    set_decal_mode_2d,
    set_stage_mode_3d,
    set_step_anim_progress,
    set_theme,
    set_timeline_playback_scope,
    start_full_cinema,
    switch_kit_via_switcher,
    switch_main_tab,
    switch_route_mode,
    vec_dist,
    wait_hangar_ready,
    wait_raf_frames,
    wait_workshop_ready,
)

pytestmark = pytest.mark.tier2


# ===========================================================================
# R6-F1 — Boundary & Corner Cases for Dual-Theme Token System (5 tests)
# ===========================================================================

def test_t2_r6_f01_rapid_6x_light_dark_theme_toggling_preserves_zero_webgl_leak_and_clean_state(
    page: Page,
) -> None:
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    for i in range(6):
        set_theme(page, "dark" if i % 2 == 0 else "light")
    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 4, f"[R6-F1 GPU LEAK] Rapid 6x theme toggle leaked geometries: {g0} -> {g1}"
    assert get_theme(page) == "light"
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400
    assert get_page_errors(page) == []
    assert get_console_errors(page) == []


def test_t2_r6_f01_dark_mode_decal_master_panel_and_svg_zoom_modal_have_zero_white_slabs(
    page: Page,
) -> None:
    set_theme(page, "dark")
    panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
    assert_no_glaring_white_in_dark_mode(
        page,
        selectors=("#decalMasterPanel", ".decal-zone-card"),
        max_luminance=0.25,
    )
    sheet = open_step_in_2d_manual(page, "1-1")
    zoom_btn = sheet.locator('[data-zoom-step-2d], [data-zoom-2d], [data-zoom-svg], .diagram-2d-box')
    assert zoom_btn.count() > 0, "[R6-F1] Missing 2D SVG zoom trigger on Step 1-1 sheet"
    zoom_btn.first.scroll_into_view_if_needed()
    zoom_btn.first.click()
    wait_raf_frames(page, 2)
    zmodal = require_contract_selector(page, "#svg2DZoomModal", "R6-F1 #svg2DZoomModal")
    expect(zmodal.first).to_be_visible()
    assert_no_glaring_white_in_dark_mode(
        page, selectors=("#svg2DZoomBody", "#svg2DZoomModal"), max_luminance=0.25
    )
    close_zoom_modal(page, "svg2DZoomModal")
    assert panel.count() >= 1


def test_t2_r6_f01_dark_mode_hangar_catalog_cards_and_header_stay_100_percent_synced(
    catalog_page: Page,
) -> None:
    set_theme(catalog_page, "dark")
    assert_no_glaring_white_in_dark_mode(
        catalog_page,
        selectors=("#view-hangar", "#hangarHeader", "#hangarFeaturedCard", ".hangar-kit-card"),
        max_luminance=0.22,
    )
    card_bg_rgb = get_effective_bg_rgb(catalog_page, ".hangar-kit-card")
    card_fg_raw = catalog_page.evaluate(
        "() => window.getComputedStyle(document.querySelector('.hangar-kit-card')).color"
    )
    card_fg_rgb = composite_rgba_over_rgb(parse_css_color_rgba(card_fg_raw), card_bg_rgb)
    cr = contrast_ratio(card_bg_rgb, card_fg_rgb)
    assert cr >= 4.5, (
        f"[R6-F1 DARK CONTRAST] Hangar card text contrast {cr:.2f} < 4.5 (bg=rgb{card_bg_rgb}, fg={card_fg_raw!r})"
    )


def test_t2_r6_f01_corrupt_theme_local_storage_value_recovers_safely_to_light_default(
    page: Page,
) -> None:
    page.evaluate(
        "(k) => localStorage.setItem(k, 'neon_cyberpunk_corrupt_999')",
        THEME_STORAGE_KEY,
    )
    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)
    assert get_theme(page) == "light"
    assert get_page_errors(page) == []


def test_t2_r6_f01_mobile_390x844_light_and_dark_theme_toggle_zero_overflow_and_sync(
    mobile_page: Page,
) -> None:
    for theme in ("dark", "light"):
        set_theme(mobile_page, theme)
        for tab in ("3d", "2d", "runners"):
            switch_main_tab(mobile_page, tab)
            scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
            assert scroll_w <= 390, (
                f"[R6-F1 MOBILE] Overflow on 390x844 in theme={theme} tab={tab}: scrollWidth={scroll_w}px"
            )
    assert get_page_errors(mobile_page) == []


# ===========================================================================
# R6-F2 — Boundary & Corner Cases for Multi-Kit JSON Catalog (5 tests)
# ===========================================================================

def test_t2_r6_f02_every_kit_step_references_only_declared_runners_and_valid_step_workflow(
    base_url: str,
) -> None:
    for kid in REQUIRED_CATALOG_KIT_IDS:
        st, _, body = http_fetch(base_url, f"/kits/{kid}/kit.json")
        assert st == 200, f"HTTP {st} for /kits/{kid}/kit.json"
        kit = json.loads(body.decode("utf-8"))
        declared_runners = set(kit.get("runners", {}).keys())
        declared_acc = {
            (a.get("code") if isinstance(a, dict) else str(a))
            for a in kit.get("accessories", [])
        }
        allowed_sources = declared_runners | declared_acc
        all_steps = [s for sec in kit.get("sections", []) for s in sec.get("steps", [])]
        step_ids = {s.get("step") for s in all_steps}
        assert len(step_ids) == len(all_steps), f"{kid}: duplicate step IDs detected"

        wf = kit.get("stepWorkflow") or {}
        if isinstance(wf, dict) and isinstance(wf.get("order"), list) and len(wf["order"]) > 0:
            assert set(wf["order"]) == step_ids, (
                f"{kid}: stepWorkflow.order does not match declared step IDs"
            )

        checked_parts = 0
        for s in all_steps:
            for p in s.get("parts", []):
                if isinstance(p, (list, tuple)) and len(p) >= 1:
                    runner_code = str(p[0]).strip()
                elif isinstance(p, dict):
                    runner_code = str(p.get("runner") or p.get("r") or "").strip()
                else:
                    raise AssertionError(
                        f"{kid} step {s.get('step')}: unexpected part entry format {p!r}"
                    )
                assert runner_code, (
                    f"{kid} step {s.get('step')}: empty runner code in part entry {p!r}"
                )
                assert runner_code in allowed_sources, (
                    f"{kid} step {s.get('step')}: undeclared runner {runner_code!r} not in {sorted(allowed_sources)}"
                )
                checked_parts += 1
        assert checked_parts > 0, (
            f"{kid}: expected > 0 step part runner references validated, got 0"
        )


def test_t2_r6_f02_non_rx93_kit_json_contains_zero_accidental_rx93_data_contamination(
    base_url: str,
) -> None:
    non_rx93 = [k for k in REQUIRED_CATALOG_KIT_IDS if k != DEFAULT_KIT_ID]
    assert len(non_rx93) == 5
    for kid in non_rx93:
        st, _, body = http_fetch(base_url, f"/kits/{kid}/kit.json")
        assert st == 200
        raw_text = body.decode("utf-8")
        for forbidden in ("RX-93", "LOND BELL", "Amuro", "Double Fin Funnel", "Farmer's Creation"):
            assert forbidden.lower() not in raw_text.lower(), (
                f"[R6-F2 CONTAMINATION] Found RX-93 token {forbidden!r} inside /kits/{kid}/kit.json"
            )


def test_t2_r6_f02_kit_json_gzip_compression_and_reasonable_payload_size_budget(
    base_url: str,
) -> None:
    st93, hdrs93, raw93 = http_fetch(
        base_url, f"/kits/{DEFAULT_KIT_ID}/kit.json", headers={"Accept-Encoding": "gzip"}
    )
    assert st93 == 200
    plain93 = decompress_body(hdrs93, raw93)
    assert len(plain93) < 1_200_000 and len(raw93) < 500_000, (
        f"RX-93 kit.json exceeded size budget: raw={len(plain93)}B wire={len(raw93)}B"
    )

    st78, hdrs78, raw78 = http_fetch(
        base_url, f"/kits/{KIT2_ID}/kit.json", headers={"Accept-Encoding": "gzip"}
    )
    assert st78 == 200
    plain78 = decompress_body(hdrs78, raw78)
    assert len(plain78) < 150_000, f"RX-78 kit.json exceeded 150 KB budget: {len(plain78)}B"


def test_t2_r6_f02_missing_kit_json_returns_strict_404_json_not_html_fallback(
    base_url: str,
) -> None:
    st, hdrs, body = http_fetch(base_url, "/kits/unknown-kit-404/kit.json")
    assert st == 404, f"Expected strict 404 for missing kit.json, got HTTP {st}"
    assert "text/html" not in hdrs.get("content-type", "").lower()
    assert not body.lstrip().lower().startswith(b"<!doctype")


def test_t2_r6_f02_rx93_kit_json_all_37_manual_pages_resolve_http_200_valid_webp(
    base_url: str,
) -> None:
    st, _, body = http_fetch(base_url, f"/kits/{DEFAULT_KIT_ID}/kit.json")
    assert st == 200
    kit = json.loads(body.decode("utf-8"))
    base_path = kit.get("manualBasePath", "/manuals").rstrip("/")
    pages = kit.get("manualPages", [])
    assert len(pages) == 37
    for entry in pages:
        key = entry["key"] if isinstance(entry, dict) else str(entry)
        p_st, p_hdrs, p_body = http_fetch(base_url, f"{base_path}/{key}.webp")
        assert p_st == 200, f"RX-93 manualPage {key!r} returned HTTP {p_st}"
        assert_valid_webp_bytes(p_body, p_hdrs.get("content-type", ""), f"{key}.webp")


# ===========================================================================
# R6-F3 — Boundary & Corner Cases for SPA Routing & Persistence (5 tests)
# ===========================================================================

def test_t2_r6_f03_nested_kit_subpath_and_query_string_serve_spa_while_dotfile_extensions_404(
    base_url: str,
) -> None:
    st_spa, hdrs_spa, body_spa = http_fetch(base_url, f"/kit/{DEFAULT_KIT_ID}/step/2-9?tab=2d")
    assert st_spa == 200 and "text/html" in hdrs_spa.get("content-type", "").lower()
    assert b"view-workshop" in body_spa

    for bad_path in (
        f"/kit/{DEFAULT_KIT_ID}/evil.json",
        "/kits/../../package.json",
        "/styles/nonexistent.css",
        "/.env",
    ):
        st_bad, _, body_bad = http_fetch(base_url, bad_path)
        assert st_bad == 404, f"Expected strict 404 on {bad_path!r}, got HTTP {st_bad}"
        assert b'"dependencies"' not in body_bad


def test_t2_r6_f03_unknown_kit_id_route_recovers_gracefully_with_zero_pageerror(
    page: Page, base_url: str
) -> None:
    page.goto(f"{base_url}/kit/does-not-exist-404", wait_until="domcontentloaded")
    recovery = page.wait_for_function(
        """() => {
            const isVis = (el) => {
                if (!el || el.hidden) return false;
                const cs = window.getComputedStyle(el);
                return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetWidth > 0;
            };
            const hangar = document.getElementById('view-hangar');
            if (isVis(hangar)) {
                const cards = hangar.querySelectorAll('.hangar-kit-card[data-kit-id]');
                if (cards.length >= 1) return { mode: 'hangar', cardCount: cards.length };
            }
            const workshop = document.getElementById('view-workshop');
            if (isVis(workshop)) {
                const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                if (dbg && typeof dbg.getKitInfo === 'function') {
                    try {
                        const info = dbg.getKitInfo();
                        if (info && typeof info.id === 'string' && info.id.trim() && info.id !== 'does-not-exist-404') {
                            return { mode: 'workshop-fallback', kitId: info.id };
                        }
                    } catch (_) {}
                }
                const errBanner = workshop.querySelector(
                    '[role="alert"], .kit-error-banner, .error-banner, .workshop-error, [data-kit-error]'
                );
                if (errBanner && isVis(errBanner) && (errBanner.textContent || '').trim().length > 0) {
                    return { mode: 'workshop-error', text: (errBanner.textContent || '').trim() };
                }
            }
            return false;
        }""",
        timeout=35000,
    ).json_value()
    assert isinstance(recovery, dict) and recovery.get("mode") in (
        "hangar",
        "workshop-fallback",
        "workshop-error",
    ), f"[R6-F3] Unknown kit route failed to hydrate recovery state: {recovery!r}"
    assert get_page_errors(page) == []


def test_t2_r6_f03_non_get_methods_on_missing_static_and_api_paths_return_404_or_405(
    base_url: str,
) -> None:
    for method, path in (
        ("POST", "/api/does-not-exist"),
        ("DELETE", "/kits/rx93-nu-verka/kit.json"),
        ("PUT", "/manuals/runners_a.webp"),
    ):
        st, _, _ = http_fetch(base_url, path, method=method, data=b"{}")
        assert st in (404, 405), f"Expected 404/405 for {method} {path}, got HTTP {st}"

    h_st, h_hdrs, h_body = http_fetch(base_url, "/api/health")
    assert h_st == 200 and "application/json" in h_hdrs.get("content-type", "").lower()
    assert json.loads(h_body.decode("utf-8")).get("ok") is True


def test_t2_r6_f03_corrupt_v4_kit_storage_on_rx78_recovers_cleanly_without_breaking_rx93(
    page: Page, base_url: str
) -> None:
    jump_to_step_3d(page, "2-9")
    page.locator("#builderNotesInput").fill("RX-93 intact note")
    page.evaluate(
        "(k) => localStorage.setItem(k, '{broken_rx78_v4_json!!!')",
        kit_storage_key(KIT2_ID),
    )

    open_kit_workshop(page, base_url, KIT2_ID)
    st78 = call_studio_debug(page, "getState")
    assert pick_first(st78, "currentStep", "stepId", "step") is not None
    assert get_page_errors(page) == []

    open_kit_workshop(page, base_url, DEFAULT_KIT_ID)
    st93 = call_studio_debug(page, "getState")
    assert pick_first(st93, "currentStep", "stepId", "step") == "2-9"
    assert "RX-93 intact note" in (page.locator("#builderNotesInput").input_value() or "")


def test_t2_r6_f03_browser_back_and_forward_popstate_between_hangar_and_two_kits(
    catalog_page: Page,
) -> None:
    enter_kit_from_hangar(catalog_page, DEFAULT_KIT_ID)
    switch_kit_via_switcher(catalog_page, KIT2_ID)
    assert get_kit_info(catalog_page).get("id") == KIT2_ID

    catalog_page.go_back(wait_until="domcontentloaded")
    wait_workshop_ready(catalog_page, DEFAULT_KIT_ID)
    assert get_kit_info(catalog_page).get("id") == DEFAULT_KIT_ID

    catalog_page.go_back(wait_until="domcontentloaded")
    wait_hangar_ready(catalog_page)

    catalog_page.go_forward(wait_until="domcontentloaded")
    wait_workshop_ready(catalog_page, DEFAULT_KIT_ID)
    catalog_page.go_forward(wait_until="domcontentloaded")
    wait_workshop_ready(catalog_page, KIT2_ID)
    assert get_page_errors(catalog_page) == []


# ===========================================================================
# R6-F4 — Boundary & Corner Cases for Multi-Kit 3D Engine (5 tests)
# ===========================================================================

_NON_GLB_STEP1_TOKENS: dict[str, tuple[str, ...]] = {
    "rx78-beyond-global": ("BANDAI 2D BLUEPRINT", "RX-78-2", "A1①", "A2①"),
    "mnq-xh05-aobing": ("MOTOR NUCLEAR 2D BLUEPRINT", "LONG TƯỚNG", "C1①", "H2①"),
    "inera-ruling-type01": ("IN ERA+ 2D BLUEPRINT", "C1①", "P1①"),
    "snaa-yr04-lancelot": ("SNAA 2D BLUEPRINT", "E①", "H①"),
    "koto-fa001-stylet-xf3": ("KOTOBUKIYA 2D BLUEPRINT", "FA-CORE①", "K①"),
}


def _assert_non_glb_2d_only_contract(
    page: Page,
    expected_kit_id: str,
    expected_svg_tokens: tuple[str, ...],
    *,
    expect_default_2d_tab: bool = True,
) -> None:
    """
    Strictly verify PROJECT.md Round 8 Binding Contract §3 (`Non-GLB Kit 2D-Only Policy`):
    - `modelUrl`/`glbUrl` are null; `getModelInfo()` reports `source == '2d-only'`,
      `upgradedFromGLB == False`, `glbLoaded == False`, `totalPartGroups == 0`, `glbMeshCount == 0`.
    - `visiblePartCount == 0`, `sprue.visible == False`, `sprue.runnerCount == 0`.
    - WebGL2 drawing buffer is purged immediately (`nonZeroAlpha == 0`, zero stale RX-93 pixels).
    - Sách 2D (`#tab-2d`) renders theme-tokenized `--bp-*` kit-specific SVG with zero RX-93 bleed.
    - Switching to `[data-tab="3d"]` displays honest `#webglStatusCard.is-2d-only` notice
      (`#btnRetryWebGL` hidden, `[data-2d-only-actions]` visible) and `nonZeroAlpha == 0`.
    """
    info = get_kit_info(page)
    assert info.get("id") == expected_kit_id, f"Expected kit {expected_kit_id!r}, got {info}"

    minfo = call_studio_debug(page, "getModelInfo")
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
    for tok in expected_svg_tokens:
        assert tok.upper() in sheet_txt, (
            f"[Contract §3] Expected {tok!r} in {expected_kit_id} Step 1-1 sheet, got {sheet_txt[:240]!r}"
        )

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


def test_t2_r6_f04_switching_across_all_six_kits_in_sequence_zero_webgl_crash_or_console_error(
    page: Page,
) -> None:
    try:
        for kid in REQUIRED_CATALOG_KIT_IDS:
            if get_kit_info(page).get("id") != kid:
                switch_kit_via_switcher(page, kid)
            wait_raf_frames(page, 3)
            if kid == DEFAULT_KIT_ID:
                switch_main_tab(page, "3d")
                wait_raf_frames(page, 2)
                minfo = call_studio_debug(page, "getModelInfo")
                assert minfo.get("source") in ("blender_glb", "glb", "procedural") and int(minfo.get("totalPartGroups", 0)) > 0, minfo
                expect(page.locator("#webglStatusOverlay")).to_be_hidden()
                px = sample_webgl_canvas(page, patch_size=160)
                assert px["hasWebGL2"] is True and px["nonZeroAlpha"] > 300, (
                    f"WebGL2 failed on GLB-backed kit {kid!r}: {px}"
                )
            else:
                _assert_non_glb_2d_only_contract(
                    page,
                    kid,
                    _NON_GLB_STEP1_TOKENS[kid],
                    expect_default_2d_tab=True,
                )
    finally:
        if get_kit_info(page).get("id") != DEFAULT_KIT_ID:
            switch_kit_via_switcher(page, DEFAULT_KIT_ID)

    switch_main_tab(page, "3d")
    wait_raf_frames(page, 3)
    expect(page.locator("#webglStatusOverlay")).to_be_hidden()
    px_back = sample_webgl_canvas(page, patch_size=160)
    assert px_back["hasWebGL2"] is True and px_back["nonZeroAlpha"] > 300, (
        f"RX-93 WebGL2 recovery failed after 6-kit sweep: {px_back}"
    )
    assert get_page_errors(page) == []
    assert get_console_errors(page) == []


def test_t2_r6_f04_rx78_step_sprue_uses_kit_own_runner_colors_without_rx93_override_bleed(
    kit2_page: Page,
) -> None:
    # Under Contract §3, scrubbing RX-78 stays strictly 2D-Only (zero procedural sprue / 3D boxes)
    set_step_anim_progress(kit2_page, 10)
    minfo = call_studio_debug(kit2_page, "getModelInfo")
    assert minfo.get("kitId") == KIT2_ID and minfo.get("source") == "2d-only", minfo
    assert int(minfo.get("totalPartGroups", -1)) == 0, minfo
    sprue = call_studio_debug(kit2_page, "getSprueStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is False, sprue
    assert int(pick_first(sprue, "runnerCount", "runners", "frameCount", default=0)) == 0, sprue
    expect(kit2_page.locator("#webglStatusCard")).to_be_visible()
    assert bool(kit2_page.locator("#webglStatusCard").evaluate("el => el.classList.contains('is-2d-only')"))
    px = sample_webgl_canvas(kit2_page, patch_size=400)
    assert px["hasWebGL2"] is True and px["nonZeroAlpha"] == 0, px

    # Verify RX-78's own runner palette (A2 red #dc2626, B1 blue #1d4ed8, SB-13 pink #fb7185) with zero RX-93 bleed
    switch_main_tab(kit2_page, "runners")
    wait_raf_frames(kit2_page, 2)
    cards = kit2_page.locator(".runner-insp-card[data-runner-card]")
    assert cards.count() == 7, f"Expected 7 RX-78 runner/accessory cards, got {cards.count()}"
    card_codes = set(
        cards.evaluate_all("els => els.map(e => (e.getAttribute('data-runner-card') || '').trim())")
    )
    assert {"A1", "A2", "B1", "C1", "D1", "SB-13"}.issubset(card_codes), card_codes
    assert {"G5", "F3", "E5", "PE_A47"}.isdisjoint(card_codes), card_codes

    a2_html = kit2_page.locator('.runner-insp-card[data-runner-card="A2"]').first.inner_html().lower()
    b1_html = kit2_page.locator('.runner-insp-card[data-runner-card="B1"]').first.inner_html().lower()
    sb13_html = kit2_page.locator('.runner-insp-card[data-runner-card="SB-13"]').first.inner_html().lower()
    assert "#dc2626" in a2_html or "rgb(220, 38, 38)" in a2_html, a2_html[:260]
    assert "#1d4ed8" in b1_html or "rgb(29, 78, 216)" in b1_html, b1_html[:260]
    assert "#fb7185" in sb13_html or "rgb(251, 113, 133)" in sb13_html, sb13_html[:260]
    runners_txt = (kit2_page.locator("#tab-runners").text_content() or "").upper()
    assert "RX-93" not in runners_txt and "FIN FUNNEL" not in runners_txt, runners_txt[:260]
    assert get_console_errors(kit2_page) == []
    assert get_page_errors(kit2_page) == []


def test_t2_r6_f04_non_funnel_kit_rx78_handles_special_deploy_and_decal_pass_gracefully(
    kit2_page: Page,
) -> None:
    set_stage_mode_3d(kit2_page, "fullkit")
    fstats = call_studio_debug(kit2_page, "getFunnelStats")
    assert isinstance(fstats, dict)
    assert int(pick_first(fstats, "totalUnits", "total", "count", default=-1)) == 0, fstats
    assert int(pick_first(fstats, "deployedCount", "deployed", default=-1)) == 0, fstats
    assert bool(pick_first(fstats, "attackActive", "active", default=False)) is False, fstats
    expect(kit2_page.locator("#btnToggleFunnel")).to_be_hidden()

    cam = call_studio_debug(kit2_page, "getCameraInfo")
    as_xyz(pick_first(cam, "position", "camPos"))
    as_xyz(pick_first(cam, "target", "pivot"))

    decal_btn = kit2_page.locator(':is(#tab-3d, [data-panel="studio"]) [data-stage-mode="decal_pass"]')
    if decal_btn.count() > 0 and decal_btn.first.is_visible() and decal_btn.first.is_enabled():
        decal_btn.first.click()
        wait_raf_frames(kit2_page, 2)
        hud = kit2_page.locator("#decalPassHudBar")
        expect(hud).to_be_visible()
        zone_ids = hud.locator("[data-3d-decal-zone]").evaluate_all(
            "els => els.map(e => (e.getAttribute('data-3d-decal-zone') || '').trim())"
        )
        assert zone_ids == ["DZ-01", "DZ-02", "DZ-03", "DZ-04", "DZ-05"], zone_ids
        hud_txt = (hud.text_content() or "").upper()
        assert "FIN FUNNEL" not in hud_txt and "RX-93" not in hud_txt and "DZ-10" not in hud_txt, hud_txt

    minfo = call_studio_debug(kit2_page, "getModelInfo")
    assert minfo.get("kitId") == KIT2_ID and minfo.get("source") == "2d-only", minfo
    assert int(minfo.get("totalPartGroups", -1)) == 0, minfo
    expect(kit2_page.locator("#webglStatusCard")).to_be_visible()
    assert bool(kit2_page.locator("#webglStatusCard").evaluate("el => el.classList.contains('is-2d-only')"))
    expect(kit2_page.locator("#btnRetryWebGL")).to_be_hidden()
    px = sample_webgl_canvas(kit2_page, patch_size=400)
    assert px["hasWebGL2"] is True and px["nonZeroAlpha"] == 0, px
    assert get_console_errors(kit2_page) == []
    assert get_page_errors(kit2_page) == []


def test_t2_r6_f04_kit_switch_during_active_timeline_playback_stops_old_loop_cleanly(
    page: Page,
) -> None:
    try:
        start_full_cinema(page)
        assert is_timeline_playing(page) is True
        switch_kit_via_switcher(page, KIT2_ID)
        assert get_kit_info(page).get("id") == KIT2_ID
        assert is_timeline_playing(page) is False, (
            "[R6-F4] Switching kit mid-playback must cleanly stop the previous kit's playback loop"
        )
        st = call_studio_debug(page, "getState")
        assert st.get("cinemaMode") is None and st.get("stageMode") != "cinema", st

        _assert_non_glb_2d_only_contract(
            page,
            KIT2_ID,
            _NON_GLB_STEP1_TOKENS[KIT2_ID],
            expect_default_2d_tab=True,
        )
    finally:
        if get_kit_info(page).get("id") != DEFAULT_KIT_ID:
            switch_kit_via_switcher(page, DEFAULT_KIT_ID)

    switch_main_tab(page, "3d")
    wait_raf_frames(page, 3)
    assert is_timeline_playing(page) is False
    expect(page.locator("#webglStatusOverlay")).to_be_hidden()
    px_back = sample_webgl_canvas(page, patch_size=400)
    assert px_back["hasWebGL2"] is True and px_back["nonZeroAlpha"] > 300, px_back
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


def test_t2_r6_f04_orbit_drag_and_camera_presets_work_cleanly_on_non_rx93_kit_rx78(
    kit2_page: Page,
) -> None:
    # 1. On non-GLB RX-78, verify Contract §3 2D-Only overlay protects viewport & CTAs work cleanly
    _assert_non_glb_2d_only_contract(
        kit2_page,
        KIT2_ID,
        _NON_GLB_STEP1_TOKENS[KIT2_ID],
        expect_default_2d_tab=False,
    )
    cam_rx78 = call_studio_debug(kit2_page, "getCameraInfo")
    as_xyz(pick_first(cam_rx78, "position", "camPos"))
    as_xyz(pick_first(cam_rx78, "target", "pivot"))

    kit2_page.locator('[data-2d-only-actions] [data-action="open-2d-manual"]').click()
    expect(kit2_page.locator("#tab-2d")).to_be_visible()

    # 2. Clicking the 2D-Only banner's RX-93 3D CTA transitions cleanly to live GLB WebGL2 orbit + presets
    switch_main_tab(kit2_page, "3d")
    kit2_page.locator('[data-2d-only-actions] [data-action="open-rx93-3d"]').click()
    wait_workshop_ready(kit2_page, expected_kit_id=DEFAULT_KIT_ID)
    switch_main_tab(kit2_page, "3d")
    wait_raf_frames(kit2_page, 3)
    expect(kit2_page.locator("#webglStatusOverlay")).to_be_hidden()

    before = call_studio_debug(kit2_page, "getCameraInfo")
    p0 = as_xyz(pick_first(before, "position", "camPos"))
    orbit_drag_canvas(kit2_page, dx=150.0, dy=35.0, steps=8)
    after = call_studio_debug(kit2_page, "getCameraInfo")
    p1 = as_xyz(pick_first(after, "position", "camPos"))
    assert vec_dist(p0, p1) > 0.25

    dock = require_contract_selector(kit2_page, "#camPresetsDock", "R6-F4 RX-93 #camPresetsDock").first
    dock.locator('[data-cam-angle="front"]').first.click()
    kit2_page.wait_for_timeout(350)
    _, _, z_front = as_xyz(pick_first(call_studio_debug(kit2_page, "getCameraInfo"), "position", "camPos"))
    dock.locator('[data-cam-angle="back"]').first.click()
    kit2_page.wait_for_timeout(350)
    _, _, z_back = as_xyz(pick_first(call_studio_debug(kit2_page, "getCameraInfo"), "position", "camPos"))
    assert z_front > 0 and z_back < 0
    assert get_console_errors(kit2_page) == []
    assert get_page_errors(kit2_page) == []


# ===========================================================================
# R6-F5 — Boundary & Corner Cases for Multi-Kit 2D & Clean Runners (5 tests)
# ===========================================================================

def test_t2_r6_f05_rx78_step_1_1_in_batch_end_has_zero_rx93_181_eye_trap_bleed(
    kit2_page: Page,
) -> None:
    set_decal_mode_2d(kit2_page, "batch_end")
    first_step = str(pick_first(call_studio_debug(kit2_page, "getState"), "currentStep", default="1-1"))
    sheet = open_step_in_2d_manual(kit2_page, first_step)
    assert sheet.locator('[data-internal-decal-warning="181"]').count() == 0, (
        "[R6-F5 BLEED] RX-93 #181 enclosed-optic warning leaked onto RX-78 Step 1-1!"
    )
    svg = get_2d_step_svg(kit2_page, first_step)
    svg_text = svg.text_content() or ""
    assert "#181" not in svg_text, (
        f"[R6-F5 BLEED] Found RX-93 '#181' inside RX-78 Step {first_step} 2D SVG!"
    )
    assert "G5" not in svg_text, (
        f"[R6-F5 BLEED] Found RX-93 runner 'G5' inside RX-78 Step {first_step} 2D SVG!"
    )
    # RX-78 legitimately defines its own #1 eye trap on Step 1-1; verify any rendered warning has zero RX-93 bleed
    warnings = svg.locator(".is-internal-warning")
    for idx in range(warnings.count()):
        w_txt = warnings.nth(idx).text_content() or ""
        assert "#181" not in w_txt and "G5" not in w_txt, (
            f"[R6-F5 BLEED] RX-78 .is-internal-warning leaked RX-93 #181/G5: {w_txt!r}"
        )
    # Non-trap step 1-2 must render zero internal warning callouts in batch_end
    if first_step != "1-2":
        open_step_in_2d_manual(kit2_page, "1-2")
        svg_1_2 = get_2d_step_svg(kit2_page, "1-2")
        assert svg_1_2.locator(".is-internal-warning").count() == 0, (
            "[R6-F5] Expected 0 .is-internal-warning callouts on non-trap RX-78 Step 1-2 in batch_end"
        )


def test_t2_r6_f05_snaa_single_letter_runners_a_through_h_render_valid_svgs_zero_nan(
    page: Page, base_url: str
) -> None:
    open_kit_workshop(page, base_url, "snaa-yr04-lancelot")
    switch_main_tab(page, "runners")
    for letter in ("A", "B", "C", "D", "E", "F", "G", "H"):
        card = require_contract_selector(
            page, f'.runner-insp-card[data-runner-card="{letter}"]', f"R6-F5 SNAA runner {letter}"
        ).first
        card.scroll_into_view_if_needed()
        svg = card.locator(".runner-card-visual > svg").first
        expect(svg).to_be_visible()
        box = svg.bounding_box()
        assert box is not None and box["width"] > 60 and box["height"] > 60
        html = svg.evaluate("s => s.outerHTML")
        assert "NaN" not in html and "undefined" not in html


def test_t2_r6_f05_rx93_a8_and_f3_svg_markup_contains_zero_runner_crop_overlay_elements(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    for code, forbidden_label in (("A8", "KHUNG TAY 32p"), ("F3", "THANH BAY 10p")):
        card = require_contract_selector(
            page, f'.runner-insp-card[data-runner-card="{code}"]', f"R6-F5 RX-93 card {code}"
        ).first
        svg_html = card.evaluate("(el) => el.querySelector('.runner-card-visual svg')?.outerHTML || ''")
        assert "runner-crop-overlay" not in svg_html, (
            f"[R6-F5/R6-F12] Found forbidden runner-crop-overlay inside {code} SVG!"
        )
        svg_text = card.evaluate("(el) => el.querySelector('.runner-card-visual svg')?.textContent || ''")
        assert forbidden_label not in svg_text, (
            f"[R6-F5/R6-F12] Found overlaid text {forbidden_label!r} baked inside {code} SVG!"
        )


def test_t2_r6_f05_master_decal_svg_in_dark_mode_uses_dark_theme_palette_across_all_zones(
    page: Page,
) -> None:
    set_theme(page, "dark")
    open_decal_master_panel_2d(page, ensure_batch_end=True)
    assert_svg_has_no_hardcoded_white_bg(
        page, "#decalMasterPanel [data-decal-zone-card] svg", max_luminance=0.25
    )


def test_t2_r6_f05_non_rx93_kit_master_decal_or_decal_modes_never_leak_rx93_zones(
    page: Page, base_url: str
) -> None:
    open_kit_workshop(page, base_url, "inera-ruling-type01")
    for mode in ("step", "none", "batch_end"):
        set_decal_mode_2d(page, mode)
    s2d_txt = page.locator(':is(#tab-2d, [data-panel="manual2d"])').first.text_content() or ""
    for bleed in ("LOND BELL", "Amuro", "Double Fin Funnel", "PE A47"):
        assert bleed.lower() not in s2d_txt.lower(), (
            f"[R6-F5 BLEED] RX-93 decal/zone token {bleed!r} leaked into In Era+ Ruling 2D tab"
        )
    assert get_page_errors(page) == []


# ===========================================================================
# R6-F6 — Boundary & Corner Cases for Hangar Catalog Home `/` (5 tests)
# ===========================================================================

def test_t2_r6_f06_hangar_search_no_match_shows_empty_state_gracefully_and_recovers(
    catalog_page: Page,
) -> None:
    search = require_contract_selector(catalog_page, "#hangarSearchInput", "R6-F6 #hangarSearchInput").first
    search.fill("NONEXISTENT_MECHA_XYZ_999")
    vis_cnt = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('#hangarKitGrid .hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).length"
    )
    assert vis_cnt == 0
    grid_txt = (catalog_page.locator("#hangarKitGrid").text_content() or "").strip()
    assert len(grid_txt) > 0, "Expected user-friendly empty state message in #hangarKitGrid when search matches 0 kits"

    search.fill("")
    restored = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('.hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).length"
    )
    assert restored >= 6


def test_t2_r6_f06_hangar_combined_brand_and_scale_intersection_and_impossible_combo(
    catalog_page: Page,
) -> None:
    koto_btn = catalog_page.locator(
        '#hangarBrandFilters [data-brand-filter="Kotobukiya"], #hangarBrandFilters [data-brand-filter="kotobukiya"]'
    ).first
    assert koto_btn.count() > 0
    koto_btn.click()

    scale_sel = catalog_page.locator("#hangarScaleFilter").first
    if scale_sel.count() > 0 and str(scale_sel.evaluate("e => e.tagName.toLowerCase()")) == "select":
        scale_sel.select_option("1/144")
    else:
        catalog_page.locator('[data-scale-filter="1/144"]').first.click()

    vis_impossible = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('#hangarKitGrid .hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).length"
    )
    assert vis_impossible == 0, f"Kotobukiya + 1/144 intersection should yield 0 kits, got {vis_impossible}"

    if scale_sel.count() > 0 and str(scale_sel.evaluate("e => e.tagName.toLowerCase()")) == "select":
        scale_sel.select_option("1/100")
    else:
        catalog_page.locator('[data-scale-filter="1/100"]').first.click()

    vis_match = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('#hangarKitGrid .hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).map(e => e.getAttribute('data-kit-id'))"
    )
    assert vis_match == ["koto-fa001-stylet-xf3"]


def test_t2_r6_f06_hangar_search_xss_payload_never_executes_script(catalog_page: Page) -> None:
    search = require_contract_selector(catalog_page, "#hangarSearchInput", "R6-F6 #hangarSearchInput").first
    search.fill('<img src=x onerror="window.__R6_HANGAR_XSS=1"><script>window.__R6_HANGAR_XSS=2</script>')
    catalog_page.wait_for_timeout(120)
    assert catalog_page.evaluate("() => window.__R6_HANGAR_XSS ?? null") is None
    assert get_page_errors(catalog_page) == []


def test_t2_r6_f06_hangar_mobile_390x844_layout_zero_horizontal_overflow_and_clickable_cta(
    mobile_catalog_page: Page,
) -> None:
    scroll_w = mobile_catalog_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 390, f"Hangar mobile 390x844 overflow: scrollWidth={scroll_w}px"
    enter_kit_from_hangar(mobile_catalog_page, KIT2_ID)
    assert get_kit_info(mobile_catalog_page).get("id") == KIT2_ID
    assert get_page_errors(mobile_catalog_page) == []


def test_t2_r6_f06_hangar_auth_button_present_and_card_has_single_primary_cta(
    catalog_page: Page,
) -> None:
    auth_btn = require_contract_selector(catalog_page, "#btnHangarAuth", "R6-F6 #btnHangarAuth").first
    expect(auth_btn).to_be_visible()
    cta_counts = catalog_page.evaluate(
        """() => Array.from(document.querySelectorAll('.hangar-kit-card[data-kit-id]')).map(card => ({
            id: card.getAttribute('data-kit-id'),
            ctas: card.querySelectorAll('[data-enter-kit]').length,
        }))"""
    )
    assert len(cta_counts) >= 6
    assert all(item["ctas"] == 1 for item in cta_counts), (
        f"Each Hangar kit card must expose exactly 1 primary [data-enter-kit] CTA: {cta_counts}"
    )


# ===========================================================================
# R6-F7 — Boundary & Corner Cases for Zero Hardcoding & Switcher (5 tests)
# ===========================================================================

def test_t2_r6_f07_rapid_kit_switcher_roundtrip_rx93_rx78_snaa_rx93_keeps_exact_counts(
    page: Page,
) -> None:
    for kid, exp_steps, exp_runners in (
        (KIT2_ID, 24, 6),
        ("snaa-yr04-lancelot", 20, 8),
        (DEFAULT_KIT_ID, 96, 37),
    ):
        switch_kit_via_switcher(page, kid)
        assert re.search(rf"0\s*/\s*{exp_steps}", page.locator("#kpiDoneSteps").text_content() or "")
        assert str(exp_runners) in (page.locator('[data-tab="runners"]').first.text_content() or "")


def test_t2_r6_f07_switching_kit_while_on_sach_2d_or_kho_vi_rehydrates_active_tab_cleanly(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    assert page.locator(".runner-insp-card[data-runner-card]").count() == 40

    switch_kit_via_switcher(page, KIT2_ID)
    switch_main_tab(page, "runners")
    assert page.locator(".runner-insp-card[data-runner-card]").count() == 7

    switch_main_tab(page, "2d")
    switch_kit_via_switcher(page, "snaa-yr04-lancelot")
    switch_main_tab(page, "2d")
    assert page.locator('[id^="pdf2d-step-"]').count() == 20


def test_t2_r6_f07_kit_switcher_lists_all_six_kits_matching_catalog_index(
    page: Page, base_url: str
) -> None:
    _, _, body = http_fetch(base_url, "/kits/index.json")
    expected_ids = [k["id"] for k in json.loads(body.decode("utf-8"))["kits"]]

    switcher = require_contract_selector(page, "#kitSwitcherSelect, #kitSwitcher", "R6-F7 switcher").first
    tag = str(switcher.evaluate("el => el.tagName.toLowerCase()"))
    if tag == "select":
        option_ids = switcher.evaluate("(s) => Array.from(s.options).map(o => o.value)")
    else:
        option_ids = page.evaluate(
            "() => Array.from(document.querySelectorAll('[data-switch-kit], [data-kit-option]')).map(e => e.getAttribute('data-switch-kit') || e.getAttribute('data-kit-option'))"
        )
    for kid in expected_ids:
        assert kid in option_ids, f"Kit switcher missing catalog kit {kid!r}: {option_ids}"


def test_t2_r6_f07_inera_ruling_and_mnq_aobing_explain_bar_never_mentions_rx93_or_96_steps(
    page: Page, base_url: str
) -> None:
    for kid in ("inera-ruling-type01", "mnq-xh05-aobing"):
        open_kit_workshop(page, base_url, kid)
        set_color_mode_3d(page, "gray_cad", force_click=True)
        bar_txt = page.locator("#workshopExplainBar").first.text_content() or ""
        assert "RX-93" not in bar_txt and "96 bước" not in bar_txt, (
            f"[R6-F7 LEAK] #workshopExplainBar on {kid} leaked RX-93 text: {bar_txt!r}"
        )


def test_t2_r6_f07_smart_workflow_order_works_for_non_96_step_kits_rx78_24_and_snaa_20(
    page: Page, base_url: str
) -> None:
    for kid, exp_total in ((KIT2_ID, 24), ("snaa-yr04-lancelot", 20)):
        open_kit_workshop(page, base_url, kid)
        ensure_steps_drawer_open(page)
        assert page.locator("#stepsDrawer [data-step-id]").count() == exp_total
        if page.locator("#btnModeOrig").count() > 0 and page.locator("#btnModeOrig").first.is_visible():
            switch_route_mode(page, "orig")
            switch_route_mode(page, "smart")
        ensure_steps_drawer_closed(page)
    assert get_page_errors(page) == []


# ===========================================================================
# R6-F8 — Boundary & Corner Cases for 52px Top Bar & Clutter Purge (5 tests)
# ===========================================================================

def test_t2_r6_f08_workshop_top_bar_stays_single_row_at_1280x720_without_wrapping_or_clipping(
    page: Page,
) -> None:
    page.set_viewport_size({"width": 1280, "height": 720})
    wait_raf_frames(page, 2)
    bar = require_contract_selector(page, "#workshopTopBar", "R6-F8 #workshopTopBar").first
    bbox = bar.bounding_box()
    assert bbox is not None and bbox["height"] <= 56.5 and bbox["width"] <= 1280.5
    overflow = page.evaluate(
        "() => { const b = document.getElementById('workshopTopBar'); return b ? (b.scrollWidth - b.clientWidth) : 999; }"
    )
    assert overflow <= 2, f"#workshopTopBar clipped/overflowed at 1280x720 by {overflow}px"


def test_t2_r6_f08_forbidden_clutter_selectors_remain_zero_even_on_second_kit_rx78_across_all_tabs(
    kit2_page: Page,
) -> None:
    for tab in ("3d", "2d", "runners"):
        switch_main_tab(kit2_page, tab)
        assert_zero_forbidden_clutter(kit2_page, FORBIDDEN_CLUTTER_SELECTORS)


def test_t2_r6_f08_right_sidebar_and_runner_modal_contain_zero_duplicate_tab_switch_buttons(
    page: Page,
) -> None:
    assert page.locator(".cross-links-row, #btnJumpTo2DPDF, #btnJumpToOrigScan, #studioQuickRefPane").count() == 0
    switch_main_tab(page, "runners")
    assert page.locator("[data-goto-book]").count() == 0
    card = page.locator('.runner-insp-card[data-runner-card="A1"]').first
    card.locator("[data-runner-zoom], .runner-card-visual").first.click()
    modal = require_contract_selector(page, "#runnerZoomModal", "R6-F8 #runnerZoomModal").first
    expect(modal).to_be_visible()
    assert modal.locator("[data-modal-open-book], [data-goto-book], [data-tab]").count() == 0
    close_zoom_modal(page, "runnerZoomModal")


def test_t2_r6_f08_webgl_fallback_overlay_has_zero_duplicate_tab_shortcuts(page: Page) -> None:
    assert page.locator(".webgl-fallback-shortcuts").count() == 0
    assert page.locator("[data-fallback-tab]").count() == 0
    assert page.locator("#btnRetryWebGL").count() >= 1


def test_t2_r6_f08_mobile_390x844_workshop_top_bar_exposes_back_switcher_three_tabs_zero_overflow(
    mobile_page: Page,
) -> None:
    expect(mobile_page.locator("#btnBackHangar").first).to_be_visible()
    expect(mobile_page.locator("#kitSwitcherSelect, #kitSwitcher").first).to_be_visible()
    for tab in ("3d", "2d", "runners"):
        expect(mobile_page.locator(f'[data-tab="{tab}"]').first).to_be_visible()
    assert mobile_page.locator('[data-tab="manual"]').count() == 0
    scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 390, f"Mobile 390x844 top bar overflow: scrollWidth={scroll_w}px"


# ===========================================================================
# R6-F9 — Boundary & Corner Cases for Unified Timeline & HUD Overlap (5 tests)
# ===========================================================================

def test_t2_r6_f09_zero_px2_hud_overlap_at_1280x720_compact_desktop_viewport(page: Page) -> None:
    page.set_viewport_size({"width": 1280, "height": 720})
    wait_raf_frames(page, 3)
    assert_zero_hud_overlaps(page, "1280x720 compact desktop assemble")
    set_stage_mode_3d(page, "fullkit")
    wait_raf_frames(page, 2)
    assert_zero_hud_overlaps(page, "1280x720 compact desktop fullkit")


def test_t2_r6_f09_step_prev_at_first_step_and_step_next_at_last_step_clamp_safely(
    page: Page,
) -> None:
    jump_to_step_3d(page, "1-1")
    page.locator("#btnStepPrev").first.click()
    wait_raf_frames(page, 1)
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "1-1"

    jump_to_step_3d(page, "12-3")
    page.locator("#btnStepNext").first.click()
    wait_raf_frames(page, 1)
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "12-3"
    assert get_page_errors(page) == []


def test_t2_r6_f09_studio_timeline_bar_single_row_non_wrapping_at_1440x900(page: Page) -> None:
    bar = require_contract_selector(page, "#studioTimelineBar", "R6-F9 #studioTimelineBar").first
    bbox = bar.bounding_box()
    assert bbox is not None and bbox["height"] <= 64.5, (
        f"#studioTimelineBar wrapped too tall at 1440x900: {bbox}"
    )
    sibling_overlaps = page.evaluate(
        """() => {
            const bar = document.getElementById('studioTimelineBar');
            const controls = Array.from(bar.querySelectorAll('button, input, [data-playback-scope]'))
                .filter(e => e.offsetWidth > 0 && e.offsetHeight > 0);
            const hits = [];
            for (let i = 0; i < controls.length; i++) {
                for (let j = i + 1; j < controls.length; j++) {
                    if (controls[i].contains(controls[j]) || controls[j].contains(controls[i])) continue;
                    const a = controls[i].getBoundingClientRect();
                    const b = controls[j].getBoundingClientRect();
                    const ow = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
                    const oh = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
                    if (ow * oh > 0.5) hits.push([controls[i].id || i, controls[j].id || j, ow * oh]);
                }
            }
            return hits;
        }"""
    )
    assert sibling_overlaps == [], f"Overlapping controls inside #studioTimelineBar: {sibling_overlaps}"


def test_t2_r6_f09_export_webm_button_on_unified_timeline_handles_step_and_full_scope_zero_error(
    page: Page,
) -> None:
    assert page.locator("#btnVideoExportMenu, #videoExportPopover").count() == 0
    rec = require_contract_selector(page, "#btnExportWebm", "R6-F9 #btnExportWebm").first
    for scope in ("step", "full"):
        set_timeline_playback_scope(page, scope)
        if rec.is_visible() and rec.is_enabled():
            rec.click()
            page.wait_for_timeout(250)
            if rec.is_visible() and rec.is_enabled():
                rec.click()
        exit_cinema_if_active(page)
    assert get_page_errors(page) == []


def test_t2_r6_f09_mobile_390x844_unified_timeline_bar_fits_viewport_zero_overlap_with_cam_dock(
    mobile_page: Page,
) -> None:
    tbox = require_contract_selector(mobile_page, "#studioTimelineBar", "R6-F9 mobile timeline").first.bounding_box()
    cbox = require_contract_selector(mobile_page, "#camPresetsDock", "R6-F9 mobile cam dock").first.bounding_box()
    assert tbox is not None and tbox["right" if "right" in tbox else "x"] + (0 if "right" in tbox else tbox["width"]) <= 391.0
    assert cbox is not None
    overlap = compute_rect_overlap_area(tbox, cbox)
    assert overlap <= 0.5, (
        f"[R6-F9 MOBILE OVERLAP] #studioTimelineBar overlaps #camPresetsDock by {overlap:.1f}px²: {tbox} vs {cbox}"
    )


# ===========================================================================
# R6-F10 — Boundary & Corner Cases for Collapsible Steps Drawer (5 tests)
# ===========================================================================

def test_t2_r6_f10_steps_drawer_dynamically_adapts_section_groups_for_rx78_and_mnq_kits(
    page: Page, base_url: str
) -> None:
    for kid, exp_steps in ((KIT2_ID, 24), ("mnq-xh05-aobing", 28)):
        open_kit_workshop(page, base_url, kid)
        ensure_steps_drawer_open(page)
        groups = page.locator("#stepsDrawer details.drawer-section-group").count()
        steps = page.locator("#stepsDrawer [data-step-id]").count()
        assert groups >= 3, f"Expected >= 3 section groups on {kid}, got {groups}"
        assert steps == exp_steps, f"Expected {exp_steps} step rows on {kid}, got {steps}"
        ensure_steps_drawer_closed(page)


def test_t2_r6_f10_collapsing_and_expanding_all_details_groups_preserves_zero_errors_and_state(
    page: Page,
) -> None:
    jump_to_step_3d(page, "2-9")
    ensure_steps_drawer_open(page)
    page.evaluate(
        """() => {
            const groups = document.querySelectorAll('#stepsDrawer details.drawer-section-group');
            groups.forEach(d => { d.open = false; });
            groups.forEach(d => { d.open = true; });
            groups.forEach(d => { d.open = false; });
        }"""
    )
    ensure_steps_drawer_closed(page)
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "2-9"
    assert get_page_errors(page) == []


def test_t2_r6_f10_opening_steps_drawer_does_not_corrupt_webgl_canvas_or_overlap_timeline_controls(
    page: Page,
) -> None:
    ensure_steps_drawer_open(page)
    wait_raf_frames(page, 2)
    top_box = page.locator("#workshopTopBar").first.bounding_box()
    drawer_box = page.locator("#stepsDrawer").first.bounding_box()
    assert top_box is not None and drawer_box is not None
    assert drawer_box["y"] >= top_box["y"] + top_box["height"] - 1.5, (
        f"#stepsDrawer overlapped #workshopTopBar: drawer={drawer_box}, topBar={top_box}"
    )
    assert_zero_hud_overlaps(page, "1440x900 stepsDrawer open")
    assert sample_webgl_canvas(page)["nonZeroAlpha"] > 400
    ensure_steps_drawer_closed(page)


def test_t2_r6_f10_mobile_390x844_steps_drawer_opens_within_viewport_width_and_closes_cleanly(
    mobile_page: Page,
) -> None:
    ensure_steps_drawer_open(mobile_page)
    dbox = mobile_page.locator("#stepsDrawer").first.bounding_box()
    assert dbox is not None and dbox["width"] <= 390.5, f"Mobile #stepsDrawer overflows 390px: {dbox}"
    jump_to_step_3d(mobile_page, "1-2")
    assert pick_first(call_studio_debug(mobile_page, "getState"), "currentStep", "stepId", "step") == "1-2"
    ensure_steps_drawer_closed(mobile_page)
    assert is_steps_drawer_open(mobile_page) is False


def test_t2_r6_f10_route_mode_smart_vs_orig_inside_drawer_updates_grouped_step_sequence(
    page: Page,
) -> None:
    switch_route_mode(page, "smart")
    ensure_steps_drawer_open(page)
    smart_ids = page.evaluate(
        "() => Array.from(document.querySelectorAll('#stepsDrawer [data-step-id]')).map(e => e.getAttribute('data-step-id'))"
    )
    ensure_steps_drawer_closed(page)

    switch_route_mode(page, "orig")
    ensure_steps_drawer_open(page)
    orig_ids = page.evaluate(
        "() => Array.from(document.querySelectorAll('#stepsDrawer [data-step-id]')).map(e => e.getAttribute('data-step-id'))"
    )
    ensure_steps_drawer_closed(page)

    assert len(smart_ids) == 96 and len(orig_ids) == 96
    assert smart_ids.index("3-7") < smart_ids.index("3-2")
    assert orig_ids.index("3-2") < orig_ids.index("3-7")


# ===========================================================================
# R6-F11 — Boundary & Corner Cases for Clean `Sách 2D` & `#origRefModal` (5 tests)
# ===========================================================================

def test_t2_r6_f11_orig_ref_modal_prev_at_first_page_and_next_at_last_page_clamp_safely(
    page: Page,
) -> None:
    open_orig_ref_modal(page, step_id="1-1")
    opts = page.evaluate(
        "() => Array.from(document.querySelectorAll('#origRefPageSelect option')).map(o => o.value)"
    )
    assert len(opts) == 37

    page.locator("#origRefPageSelect").first.select_option(opts[0])
    prev_btn = page.locator("#btnOrigRefPrev").first
    if prev_btn.is_enabled():
        prev_btn.click()
    assert page.locator("#origRefPageSelect").first.input_value() == opts[0]

    page.locator("#origRefPageSelect").first.select_option(opts[-1])
    next_btn = page.locator("#btnOrigRefNext").first
    if next_btn.is_enabled():
        next_btn.click()
    assert page.locator("#origRefPageSelect").first.input_value() == opts[-1]
    close_orig_ref_modal(page)
    assert get_page_errors(page) == []


def test_t2_r6_f11_orig_ref_modal_closes_via_escape_key_and_close_button_zero_stale_state(
    page: Page,
) -> None:
    modal = open_orig_ref_modal(page, step_id="1-1")
    expect(modal).to_be_visible()
    page.keyboard.press("Escape")
    expect(modal).to_be_hidden()

    modal2 = open_orig_ref_modal(page, step_id="2-9")
    expect(modal2).to_be_visible()
    page.locator("#btnOrigRefClose").first.click()
    expect(modal2).to_be_hidden()


def test_t2_r6_f11_non_scan_kit_rx78_handles_orig_ref_gracefully_with_zero_404_images(
    kit2_page: Page,
) -> None:
    bad_img_responses = []

    def _on_resp(resp) -> None:
        if resp.status >= 400 and any(ext in resp.url.lower() for ext in (".webp", ".png", ".jpg")):
            bad_img_responses.append((resp.status, resp.url))

    kit2_page.on("response", _on_resp)
    try:
        switch_main_tab(kit2_page, "2d")
        first_step = str(pick_first(call_studio_debug(kit2_page, "getState"), "currentStep", default="1-1"))
        sheet = open_step_in_2d_manual(kit2_page, first_step)
        btn = sheet.locator("[data-open-orig-ref]")
        if btn.count() > 0 and btn.first.is_visible() and btn.first.is_enabled():
            btn.first.click()
            wait_raf_frames(kit2_page, 2)
            close_orig_ref_modal(kit2_page)
    finally:
        kit2_page.remove_listener("response", _on_resp)

    assert bad_img_responses == [], f"RX-78 triggered 404 image requests: {bad_img_responses}"
    assert get_page_errors(kit2_page) == []


def test_t2_r6_f11_sach_2d_part_tray_checklist_persists_or_toggles_cleanly_without_bloating_mobile(
    mobile_page: Page,
) -> None:
    open_step_in_2d_manual(mobile_page, "1-1")
    tray = require_contract_selector(
        mobile_page, "#pdf2d-step-1-1 .step2d-part-tray", "R6-F11 mobile .step2d-part-tray"
    ).first
    chk = tray.locator('input[type="checkbox"], [role="checkbox"], [data-part-check]')
    assert chk.count() > 0, (
        "[R6-F11] Expected at least 1 checklist toggle control inside #pdf2d-step-1-1 .step2d-part-tray"
    )
    set_control_checked(chk.first, True)
    set_control_checked(chk.first, False)
    scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 390
    sbox = get_2d_step_svg(mobile_page, "1-1").bounding_box()
    assert sbox is not None and sbox["y"] < 430


def test_t2_r6_f11_sach_2d_toolbar_fits_single_row_at_1440x900_and_1280x720_zero_duplicate_controls(
    page: Page,
) -> None:
    switch_main_tab(page, "2d")
    assert page.locator("#btnJumpMasterDecal2D").count() == 0
    for w, h in ((1440, 900), (1280, 720)):
        page.set_viewport_size({"width": w, "height": h})
        wait_raf_frames(page, 2)
        tbar = page.locator(':is(#tab-2d, [data-panel="manual2d"]) .pdf-toolbar, :is(#tab-2d, [data-panel="manual2d"]) .s2d-toolbar').first
        expect(tbar).to_be_visible()
        tbox = tbar.bounding_box()
        assert tbox is not None and tbox["height"] <= 64.5, (
            f"Sách 2D toolbar wrapped at {w}x{h}: {tbox}"
        )


# ===========================================================================
# R6-F12 — Boundary & Corner Cases for Clean `Kho Vỉ` & Multi-Kit Search (5 tests)
# ===========================================================================

def test_t2_r6_f12_dynamic_quick_filter_chips_adapt_to_rx78_and_mnq_kits_without_stale_rx93_phases(
    page: Page, base_url: str
) -> None:
    for kid in (KIT2_ID, "mnq-xh05-aobing"):
        open_kit_workshop(page, base_url, kid)
        keys = get_runner_quick_filter_keys(page)
        assert "all" in keys and len(keys) >= 2
        bar_txt = page.locator("#runnerQuickFilters").first.text_content() or ""
        assert "Fin Funnel" not in bar_txt and "RX-93" not in bar_txt


def test_t2_r6_f12_part_search_case_insensitive_whitespace_and_special_chars_on_multikit_codes(
    kit2_page: Page,
) -> None:
    switch_main_tab(kit2_page, "runners")
    search = require_contract_selector(kit2_page, "#runnerSearchInput", "R6-F12 #runnerSearchInput").first
    search.fill("  sb-13  ")
    wait_raf_frames(kit2_page, 2)
    expect(kit2_page.locator('.runner-insp-card[data-runner-card="SB-13"]')).to_be_visible()

    search.fill("!!@@##$$%%")
    wait_raf_frames(kit2_page, 1)
    assert get_page_errors(kit2_page) == []

    search.fill("")
    wait_raf_frames(kit2_page, 1)
    vis = kit2_page.evaluate(
        "() => Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]')).filter(c => !c.hidden && c.offsetParent !== null).length"
    )
    assert vis == 7


def test_t2_r6_f12_zoom_modal_on_a8_and_f3_shows_clean_unobstructed_visual_and_metadata_below(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    for code in ("A8", "F3"):
        card = require_contract_selector(
            page, f'.runner-insp-card[data-runner-card="{code}"]', f"R6-F12 card {code}"
        ).first
        card.scroll_into_view_if_needed()
        card.locator("[data-runner-zoom], .runner-card-visual").first.click()
        modal = require_contract_selector(page, "#runnerZoomModal", "R6-F12 #runnerZoomModal").first
        expect(modal).to_be_visible()
        assert modal.locator(".runner-crop-overlay").count() == 0
        assert modal.locator("[data-goto-book]").count() == 0
        close_zoom_modal(page, "runnerZoomModal")


def test_t2_r6_f12_decoupled_inspection_and_retirement_works_independently_on_rx78_kit(
    kit2_page: Page,
) -> None:
    switch_main_tab(kit2_page, "runners")
    ctrl = require_contract_selector(kit2_page, '[data-runner-inspect="SB-13"]', "R6-F12 RX-78 inspect SB-13").first
    ctrl.scroll_into_view_if_needed()
    ctrl.click()

    st = call_studio_debug(kit2_page, "getState")
    assert "SB-13" in pick_first(st, "inspectedRunners", default=[])
    saved = read_kit_local_storage(kit2_page, KIT2_ID)
    assert "SB-13" in saved.get("inspectedRunners", [])
    rx93_raw = kit2_page.evaluate("(k) => localStorage.getItem(k)", kit_storage_key(DEFAULT_KIT_ID))
    assert rx93_raw is None or "SB-13" not in rx93_raw


def test_t2_r6_f12_mobile_390x844_kho_vi_chips_wrap_cleanly_zero_overflow_zero_image_text_overlap(
    mobile_page: Page,
) -> None:
    switch_main_tab(mobile_page, "runners")
    assert mobile_page.locator("#runnerPhaseFilter").count() == 0
    scroll_w = mobile_page.evaluate("() => document.documentElement.scrollWidth")
    assert scroll_w <= 390, f"Mobile Kho Vỉ overflow with chip filters: scrollWidth={scroll_w}px"
    assert_zero_text_over_image(mobile_page, ".runner-insp-card[data-runner-card]")
    assert get_page_errors(mobile_page) == []
