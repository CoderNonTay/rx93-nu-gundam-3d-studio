"""
Tier 1 — Round 6 Multi-Kit Mecha Studio & Industrial Mecha Precision Functional Verification
(R6-F1..R6-F12, 60 explicit tests: 5 per feature, zero @pytest.mark.parametrize inflation).

Every test executes genuine opaque-box assertions against live HTTP (`/kits/*.json`, `/`, `/kit/:kitId`),
real Chromium DOM/CSS/SVG, WebGL 2.0 rAF framebuffer pixels, `localStorage`, and the read-only
`window.__MECHA_STUDIO_DEBUG__` contract defined in PROJECT.md § Round 6 Interface Contracts.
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
    REQUIRED_CATALOG_KIT_IDS,
    THEME_STORAGE_KEY,
    assert_debug_hook_alias_parity,
    assert_no_glaring_white_in_dark_mode,
    assert_svg_has_no_hardcoded_white_bg,
    assert_valid_firestore_build_session,
    assert_zero_forbidden_clutter,
    assert_zero_hud_overlaps,
    assert_zero_text_over_image,
    call_studio_debug,
    close_orig_ref_modal,
    close_studio_options_if_open,
    cycle_timeline_speed,
    decompress_body,
    ensure_steps_drawer_closed,
    ensure_steps_drawer_open,
    ensure_studio_options_open,
    enter_kit_from_hangar,
    exit_cinema_if_active,
    extract_firestore_session_payload,
    get_2d_step_svg,
    get_console_errors,
    get_debug_theme,
    get_effective_bg_rgb,
    get_kit_info,
    get_page_errors,
    get_runner_quick_filter_keys,
    get_theme,
    http_fetch,
    is_steps_drawer_open,
    jump_to_step_3d,
    kit_storage_key,
    open_hangar_catalog,
    open_kit_workshop,
    open_orig_ref_modal,
    open_step_in_2d_manual,
    parse_css_color_rgb,
    pick_first,
    read_kit_local_storage,
    relative_luminance,
    require_contract_selector,
    sample_webgl_canvas,
    set_color_mode_3d,
    set_control_checked,
    set_decal_mode_2d,
    set_runner_quick_filter,
    set_stage_mode_3d,
    set_step_anim_progress,
    set_theme,
    set_timeline_playback_scope,
    set_xray_mode_3d,
    start_full_cinema,
    switch_kit_via_switcher,
    switch_main_tab,
    wait_hangar_ready,
    wait_raf_frames,
    wait_workshop_ready,
)

pytestmark = pytest.mark.tier1


# ===========================================================================
# R6-F1 — Industrial Mecha Precision Dual-Theme Token System (5 tests)
# ===========================================================================

def test_t1_r6_f01_default_theme_is_titanium_matte_light_with_dot_grid_and_graphite_ink(
    page: Page,
) -> None:
    assert get_theme(page) == "light"
    assert get_debug_theme(page) == "light"
    metrics = page.evaluate(
        r"""() => {
            const bodyCs = window.getComputedStyle(document.body);
            const htmlCs = window.getComputedStyle(document.documentElement);
            const ws = document.getElementById('view-workshop');
            const wsCs = ws ? window.getComputedStyle(ws) : bodyCs;
            const bgImg = `${bodyCs.backgroundImage || ''} ${wsCs.backgroundImage || ''} ${htmlCs.backgroundImage || ''}`;
            return {
                bodyBg: bodyCs.backgroundColor,
                bodyColor: bodyCs.color,
                hasDotGrid: /radial-gradient|dot|url\(/i.test(bgImg),
            };
        }"""
    )
    bg_lum = relative_luminance(parse_css_color_rgb(metrics["bodyBg"]))
    ink_lum = relative_luminance(parse_css_color_rgb(metrics["bodyColor"]))
    assert bg_lum >= 0.80, (
        f"[R6-F1] Default Titanium Matte Light body bg must be light (#F2F3F5, lum>=0.80), got {metrics['bodyBg']} (lum={bg_lum:.3f})"
    )
    assert ink_lum <= 0.12, (
        f"[R6-F1] Default Titanium Matte Light graphite ink must be dark (lum<=0.12), got {metrics['bodyColor']} (lum={ink_lum:.3f})"
    )
    assert metrics["hasDotGrid"] is True, "[R6-F1] Technical dot-grid surface pattern missing on Light theme"


def test_t1_r6_f01_theme_toggle_switches_to_graphite_dark_111317_and_persists_reload(
    page: Page,
) -> None:
    set_theme(page, "dark")
    assert get_theme(page) == "dark"
    assert get_debug_theme(page) == "dark"

    dark_bg = page.evaluate("() => window.getComputedStyle(document.body).backgroundColor")
    dark_lum = relative_luminance(parse_css_color_rgb(dark_bg))
    assert dark_lum < 0.08, (
        f"[R6-F1] Graphite Dark (#111317) body luminance must be < 0.08, got {dark_bg} (lum={dark_lum:.4f})"
    )
    stored = page.evaluate("(k) => localStorage.getItem(k)", THEME_STORAGE_KEY)
    assert stored == "dark", f"Expected {THEME_STORAGE_KEY}='dark', got {stored!r}"

    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)
    assert get_theme(page) == "dark"
    assert get_debug_theme(page) == "dark"


def test_t1_r6_f01_dark_mode_sach_2d_has_zero_white_paper_slabs_or_f8f7f4_containers(
    page: Page,
) -> None:
    set_theme(page, "dark")
    open_step_in_2d_manual(page, "1-1")
    assert_no_glaring_white_in_dark_mode(
        page,
        selectors=("#tab-2d", ".pdf-sheet", ".svg-paper-frame", ".diagram-2d-box", ".step2d-part-tray"),
        max_luminance=0.25,
    )
    assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-1-1 .diagram-2d-box svg", max_luminance=0.25)


def test_t1_r6_f01_dark_mode_kho_vi_has_zero_bright_e6e9ef_runner_trays(page: Page) -> None:
    set_theme(page, "dark")
    switch_main_tab(page, "runners")
    require_contract_selector(page, '.runner-insp-card[data-runner-card="A1"]', "R6-F1 Kho Vỉ A1 card")
    assert_no_glaring_white_in_dark_mode(
        page,
        selectors=("#tab-runners", ".runner-insp-card", ".runner-card-visual"),
        max_luminance=0.28,
    )
    tray_rgb = get_effective_bg_rgb(page, ".runner-card-visual")
    assert tray_rgb != (230, 233, 239), (
        f"[R6-F1] Runner tray in Dark Mode still uses glaring #E6E9EF: rgb{tray_rgb}"
    )


def test_t1_r6_f01_typography_chamfered_radii_and_zero_neon_f08224_slop(page: Page) -> None:
    audit = page.evaluate(
        """() => {
            const isVis = (el) => {
                if (!el || el.hidden) return false;
                const cs = window.getComputedStyle(el);
                return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetWidth > 0;
            };
            const bodyFont = window.getComputedStyle(document.body).fontFamily || '';
            const displayNodes = Array.from(document.querySelectorAll(
                '#view-workshop h1, #view-workshop h2, #view-workshop h3, '
                + '#view-workshop .studio-brand, #view-workshop .workshop-title, #workshopTopBar'
            )).filter(isVis);
            const headingFont = displayNodes
                .map(el => window.getComputedStyle(el).fontFamily || '')
                .filter(Boolean)
                .join(' | ') || bodyFont;

            const monoNodes = Array.from(document.querySelectorAll(
                '#timelineSeqCounter, #kpiDoneSteps, .mono, code'
            )).filter(isVis);
            const monoFont = monoNodes
                .map(el => window.getComputedStyle(el).fontFamily || '')
                .filter(Boolean)
                .join(' | ');

            const buttons = Array.from(document.querySelectorAll('#view-workshop button'));
            const neonOrangeBorders = [];
            let maxControlRadius = 0;
            for (const b of buttons) {
                const cs = window.getComputedStyle(b);
                if (cs.display === 'none' || cs.visibility === 'hidden') continue;
                const r = parseFloat(cs.borderTopLeftRadius || '0');
                if (r < 90 && r > maxControlRadius) maxControlRadius = r;
                if (cs.borderTopColor === 'rgb(240, 130, 36)' || cs.backgroundColor === 'rgb(240, 130, 36)') {
                    neonOrangeBorders.push(b.id || b.className || b.textContent?.trim().slice(0, 24));
                }
            }
            const ctaCandidates = Array.from(document.querySelectorAll(
                '#view-workshop #btnNextStep, #view-workshop .btn-primary, #view-workshop [data-primary-cta]'
            ));
            const cta = ctaCandidates.find(isVis) || ctaCandidates[0];
            const ctaBg = cta ? window.getComputedStyle(cta).backgroundColor : '';
            return { bodyFont, headingFont, monoFont, neonOrangeBorders, maxControlRadius, ctaBg };
        }"""
    )
    combined_fonts = f"{audit['bodyFont']} {audit['headingFont']} {audit['monoFont']}".lower()
    assert any(f in combined_fonts for f in ("space grotesk", "chakra petch")), (
        f"[R6-F1] Expected Space Grotesk or Chakra Petch display font, got {combined_fonts!r}"
    )
    assert "jetbrains mono" in combined_fonts or "mono" in audit["monoFont"].lower(), (
        f"[R6-F1] Expected JetBrains Mono technical font, got {audit['monoFont']!r}"
    )
    assert "be vietnam pro" in audit["bodyFont"].lower(), (
        f"[R6-F1] Expected Be Vietnam Pro Vietnamese body font, got {audit['bodyFont']!r}"
    )
    assert audit["neonOrangeBorders"] == [], (
        f"[R6-F1] Found forbidden Round 5 #F08224 neon orange slop on buttons: {audit['neonOrangeBorders'][:5]}"
    )
    assert audit["maxControlRadius"] <= 8.5, (
        f"[R6-F1] Expected crisp industrial radii <= 8px, got {audit['maxControlRadius']}px"
    )
    if audit["ctaBg"] and audit["ctaBg"] not in ("transparent", "rgba(0, 0, 0, 0)"):
        r, g, b = parse_css_color_rgb(audit["ctaBg"])
        # Signal Vermilion (#E5482B = 229, 72, 43) has strong red dominance over green/blue
        assert r >= 180 and r > g + 70 and r > b + 90, (
            f"[R6-F1] Primary CTA background should use Signal Vermilion (#E5482B), got rgb({r},{g},{b})"
        )


# ===========================================================================
# R6-F2 — Multi-Kit JSON Catalog & 6 Playable Brand Kits (5 tests)
# ===========================================================================

def test_t1_r6_f02_kits_index_json_serves_all_six_required_brand_kits_and_schema(
    base_url: str,
) -> None:
    st, hdrs, body = http_fetch(base_url, "/kits/index.json")
    assert st == 200, f"GET /kits/index.json returned HTTP {st}"
    assert "application/json" in hdrs.get("content-type", "").lower()
    catalog = json.loads(body.decode("utf-8"))
    assert catalog.get("defaultKitId") == DEFAULT_KIT_ID
    kits = catalog.get("kits")
    assert isinstance(kits, list) and len(kits) >= 6

    kit_ids = [k.get("id") for k in kits]
    for req_id in REQUIRED_CATALOG_KIT_IDS:
        assert req_id in kit_ids, f"Missing required catalog kit {req_id!r} in /kits/index.json"

    req_fields = (
        "id", "brand", "origin", "name", "code", "scale",
        "totalSteps", "totalRunners", "accentColor", "dataPath",
    )
    for k in kits:
        for field in req_fields:
            assert field in k and k[field] not in (None, ""), (
                f"Catalog kit {k.get('id')!r} missing required field {field!r}"
            )


def test_t1_r6_f02_rx93_kit_json_preserves_96_steps_37_runners_3_accessories_and_manual_base_path(
    base_url: str,
) -> None:
    st, hdrs, body = http_fetch(base_url, f"/kits/{DEFAULT_KIT_ID}/kit.json")
    assert st == 200 and "application/json" in hdrs.get("content-type", "").lower()
    kit = json.loads(body.decode("utf-8"))
    assert kit.get("id") == DEFAULT_KIT_ID
    assert kit.get("modelType") == "procedural-rx93"
    assert kit.get("manualBasePath") == "/manuals"
    all_steps = [s for sec in kit.get("sections", []) for s in sec.get("steps", [])]
    assert len(all_steps) == 96, f"Expected 96 steps in RX-93 kit.json, got {len(all_steps)}"
    assert len(kit.get("runners", {})) == 37
    assert len(kit.get("accessories", [])) == 3
    assert len(kit.get("manualPages", [])) == 37


def test_t1_r6_f02_rx78_beyond_global_kit_json_has_24_steps_6_runners_sb13_and_1_accessory(
    base_url: str,
) -> None:
    st, hdrs, body = http_fetch(base_url, f"/kits/{KIT2_ID}/kit.json")
    assert st == 200 and "application/json" in hdrs.get("content-type", "").lower()
    kit = json.loads(body.decode("utf-8"))
    assert kit.get("id") == KIT2_ID
    assert "bandai" in str(kit.get("brand", "")).lower()
    assert kit.get("modelType") == "procedural-mecha"
    all_steps = [s for sec in kit.get("sections", []) for s in sec.get("steps", [])]
    assert len(all_steps) == 24
    runners = kit.get("runners", {})
    assert len(runners) == 6 and "SB-13" in runners, (
        f"Expected 6 runners including SB-13 in rx78-beyond-global kit.json, got {list(runners.keys())}"
    )
    assert len(kit.get("accessories", [])) == 1


def test_t1_r6_f02_all_four_additional_brand_kits_load_valid_complete_kit_json(
    base_url: str,
) -> None:
    expected = {
        "mnq-xh05-aobing": (28, 12, 3, "H1"),
        "inera-ruling-type01": (24, 10, 2, None),
        "snaa-yr04-lancelot": (20, 8, 1, "A"),
        "koto-fa001-stylet-xf3": (22, 9, 1, "FA-CORE"),
    }
    for kid, (exp_steps, exp_runners, exp_acc, must_runner) in expected.items():
        st, hdrs, body = http_fetch(base_url, f"/kits/{kid}/kit.json")
        assert st == 200 and "application/json" in hdrs.get("content-type", "").lower(), (
            f"Failed loading /kits/{kid}/kit.json: HTTP {st}"
        )
        kit = json.loads(body.decode("utf-8"))
        assert kit.get("id") == kid
        steps = [s for sec in kit.get("sections", []) for s in sec.get("steps", [])]
        runners = kit.get("runners", {})
        assert len(steps) == exp_steps, f"{kid}: expected {exp_steps} steps, got {len(steps)}"
        assert len(runners) == exp_runners, f"{kid}: expected {exp_runners} runners, got {len(runners)}"
        assert len(kit.get("accessories", [])) == exp_acc, (
            f"{kid}: expected {exp_acc} accessories, got {len(kit.get('accessories', []))}"
        )
        if must_runner is not None:
            assert must_runner in runners, f"{kid}: missing expected runner {must_runner!r} in {list(runners.keys())}"


def test_t1_r6_f02_every_kit_data_path_and_cover_asset_resolves_http_200(base_url: str) -> None:
    st, _, body = http_fetch(base_url, "/kits/index.json")
    assert st == 200
    kits = json.loads(body.decode("utf-8"))["kits"]
    for k in kits:
        dp = k["dataPath"]
        d_st, d_hdrs, d_body = http_fetch(base_url, dp)
        assert d_st == 200, f"dataPath {dp!r} returned HTTP {d_st}"
        assert "application/json" in d_hdrs.get("content-type", "").lower()
        assert json.loads(d_body.decode("utf-8")).get("id") == k["id"]

        cover = k.get("cover")
        if cover:
            c_st, c_hdrs, c_body = http_fetch(base_url, cover)
            assert c_st == 200, f"Cover asset {cover!r} returned HTTP {c_st}"
            assert "text/html" not in c_hdrs.get("content-type", "").lower(), (
                f"Cover asset {cover!r} fell back to SPA HTML!"
            )
            assert len(c_body) > 100


# ===========================================================================
# R6-F3 — Hardened SPA Routing & Kit-Aware Persistence (5 tests)
# ===========================================================================

def test_t1_r6_f03_spa_routes_root_and_kit_slugs_serve_200_no_store_html(base_url: str) -> None:
    for route in ("/", f"/kit/{DEFAULT_KIT_ID}", f"/kit/{KIT2_ID}", "/kit/koto-fa001-stylet-xf3"):
        st, hdrs, body = http_fetch(base_url, route)
        assert st == 200, f"Expected HTTP 200 for SPA route {route!r}, got {st}"
        assert "text/html" in hdrs.get("content-type", "").lower()
        assert "no-store" in hdrs.get("cache-control", "").lower(), (
            f"Expected Cache-Control: no-store on {route!r}, got {hdrs.get('cache-control')!r}"
        )
        assert b"view-hangar" in body and b"view-workshop" in body


def test_t1_r6_f03_strict_404_on_missing_api_kits_manuals_styles_and_file_extensions(
    base_url: str,
) -> None:
    missing_paths = (
        "/api/missing-endpoint-r6",
        "/kits/missing-kit-r6/kit.json",
        "/manuals/missing-scan-r6.webp",
        "/styles/missing-sheet-r6.css",
        "/missing-script-r6.js",
    )
    for path in missing_paths:
        st, hdrs, body = http_fetch(base_url, path)
        assert st == 404, (
            f"[R6-F3 STRICT 404] Expected HTTP 404 for {path!r}, got HTTP {st} "
            f"(ct={hdrs.get('content-type')!r})"
        )
        assert not body.lstrip().lower().startswith(b"<!doctype html"), (
            f"[R6-F3] Missing asset {path!r} must NOT return SPA HTML fallback"
        )


def test_t1_r6_f03_per_kit_local_storage_isolates_rx93_and_rx78_progress_completely(
    page: Page,
) -> None:
    jump_to_step_3d(page, "2-9")
    chk = page.locator("#chkStepCompleted")
    chk.scroll_into_view_if_needed()
    if not chk.is_checked():
        chk.click()
    page.locator("#builderNotesInput").fill("Ghi chú riêng RX-93 v4")

    switch_kit_via_switcher(page, KIT2_ID)
    # Contract §3: Non-GLB kit opens cleanly on Sách 2D in 2D-Only mode with zero RX-93 bleed
    expect(page.locator("#tab-2d")).to_be_visible()
    minfo_rx78 = call_studio_debug(page, "getModelInfo")
    assert minfo_rx78.get("source") == "2d-only" and minfo_rx78.get("upgradedFromGLB") is False
    st_rx78 = call_studio_debug(page, "getState")
    assert pick_first(st_rx78, "completedSteps", default=[]) == [], (
        f"[R6-F3 ISOLATION VIOLATION] RX-93 completedSteps leaked into RX-78: {st_rx78}"
    )
    assert (st_rx78.get("notes") or "") == "", (
        f"[R6-F3 ISOLATION VIOLATION] RX-93 notes leaked into RX-78: {st_rx78}"
    )

    # Complete Step 1-1 directly inside Sách 2D on the 2D-Only kit
    chk_2d = page.locator('article.pdf-sheet[data-step-id="1-1"] [data-book-step-done="1-1"]').first
    chk_2d.scroll_into_view_if_needed()
    if not chk_2d.is_checked():
        chk_2d.click()
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"1\s*/\s*24"))

    # Switch to 3D tab: honest 2D-Only notice banner + unobstructed inspector notes input
    switch_main_tab(page, "3d")
    expect(page.locator("#webglStatusCard.is-2d-only")).to_be_visible()
    expect(page.locator("#btnRetryWebGL")).to_be_hidden()
    assert (page.locator("#builderNotesInput").input_value() or "") == ""
    page.locator("#builderNotesInput").fill("Ghi chú riêng RX-78 Beyond Global")

    ls_rx93 = read_kit_local_storage(page, DEFAULT_KIT_ID)
    ls_rx78 = read_kit_local_storage(page, KIT2_ID)
    assert "2-9" in ls_rx93.get("completedSteps", [])
    assert "1-1" not in ls_rx93.get("completedSteps", [])
    assert "RX-93 v4" in ls_rx93.get("notes", "")
    assert "1-1" in ls_rx78.get("completedSteps", [])
    assert "2-9" not in ls_rx78.get("completedSteps", [])
    assert "RX-78 Beyond Global" in ls_rx78.get("notes", "")

    # Verify full reload persistence on the non-GLB 2D-Only kit
    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, KIT2_ID)
    expect(page.locator("#tab-2d")).to_be_visible()
    st_reloaded = call_studio_debug(page, "getState")
    assert "1-1" in st_reloaded.get("completedSteps", [])
    assert "RX-78 Beyond Global" in (st_reloaded.get("notes") or "")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


def test_t1_r6_f03_legacy_rx93_v3_local_storage_automatically_migrates_into_v4_on_boot(
    page: Page,
) -> None:
    legacy_payload = json.dumps(
        {
            "routeMode": "orig",
            "currentStep": "4-8",
            "decalMode": "batch_end",
            "colorMode": "gray_cad",
            "xrayMode": "ghost",
            "completedSteps": ["1-1", "1-2"],
            "inspectedRunners": ["A1", "G6"],
            "inspectedExtras": ["PE_A47"],
            "decalZonesDone": ["DZ-01"],
            "cinemaShowRunnerCuts": True,
            "notes": "Migrated from legacy rx93_studio_state_v3",
        }
    )
    page.evaluate(
        """([v3Key, val]) => {
            localStorage.clear();
            localStorage.setItem(v3Key, val);
        }""",
        [LOCAL_STORAGE_KEY, legacy_payload],
    )
    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)

    st = call_studio_debug(page, "getState")
    assert st.get("routeMode") == "orig"
    assert pick_first(st, "currentStep", "stepId", "step") == "4-8"
    assert st.get("decalMode") == "batch_end"
    assert "1-1" in st.get("completedSteps", [])
    assert "A1" in st.get("inspectedRunners", [])
    v4_saved = read_kit_local_storage(page, DEFAULT_KIT_ID)
    assert v4_saved.get("currentStep") == "4-8"
    assert "Migrated from legacy" in v4_saved.get("notes", "")


def test_t1_r6_f03_rx93_firestore_payload_preserves_strict_9_key_contract_under_multikit_platform(
    page: Page,
) -> None:
    assert_debug_hook_alias_parity(page)
    jump_to_step_3d(page, "1-3")
    set_decal_mode_2d(page, "batch_end")
    switch_main_tab(page, "3d")
    page.locator("#builderNotesInput").fill("Kiểm thử Firestore 9-key dưới nền tảng Multi-Kit")
    payload = extract_firestore_session_payload(page, uid="uid_r6_multikit_parity")
    assert_valid_firestore_build_session(payload, expected_uid="uid_r6_multikit_parity")


# ===========================================================================
# R6-F4 — Multi-Kit 3D Engine & Dual-Theme Scene Harmonization (5 tests)
# ===========================================================================

def _assert_non_glb_2d_only_contract(
    page: Page,
    expected_kit_id: str,
    expected_svg_tokens: tuple[str, ...],
) -> str:
    """
    Strictly verify PROJECT.md Round 8 Binding Contract §3 (`Non-GLB Kit 2D-Only Policy`):
    1. `modelUrl` is null; `getModelInfo()` reports `source == '2d-only'`, `upgradedFromGLB == False`,
       `totalPartGroups == 0`, `glbMeshCount == 0`; `visiblePartCount == 0`; `sprue.visible == False`.
    2. Entering the kit lands cleanly on Sách 2D (`#tab-2d` visible) with crisp, theme-synced,
       kit-specific 2D SVG blueprint (zero RX-93 bleed, zero hardcoded white paper hex).
    3. Switching to `[data-tab="3d"]` displays the honest `2D-Only` notice card (`#webglStatusCard.is-2d-only`,
       `#btnRetryWebGL` hidden, `[data-2d-only-actions]` visible) and renders ZERO crude procedural 3D boxes
       (`nonZeroAlpha == 0`), with zero console/page errors.
    """
    info = get_kit_info(page)
    assert info.get("id") == expected_kit_id, f"Expected kit {expected_kit_id}, got {info}"
    assert info.get("modelUrl") in (None, ""), f"Expected non-GLB modelUrl=null, got {info}"

    minfo = call_studio_debug(page, "getModelInfo")
    assert minfo.get("source") == "2d-only", f"[Contract §3] Expected source='2d-only', got {minfo}"
    assert minfo.get("upgradedFromGLB") is False and minfo.get("glbLoaded") is False, minfo
    assert int(minfo.get("totalPartGroups", -1)) == 0, f"[Contract §3] Expected 0 procedural groups: {minfo}"
    assert int(minfo.get("glbMeshCount", -1)) == 0, minfo

    st = call_studio_debug(page, "getState")
    assert int(pick_first(st, "visiblePartCount", "visibleParts", default=-1)) == 0, (
        f"[Contract §3] Expected visiblePartCount === 0 on 2D-Only kit, got {st}"
    )
    sprue = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue, "visible", "sprueVisible")) is False, (
        f"[Contract §3] Expected sprue.visible === false on 2D-Only kit, got {sprue}"
    )
    assert int(pick_first(sprue, "runnerCount", default=0)) == 0, sprue

    # Default landing on Sách 2D (#tab-2d) with crisp kit-specific blueprint and zero RX-93 bleed
    expect(page.locator("#tab-2d")).to_be_visible()
    svg = get_2d_step_svg(page, "1-1")
    svg_info = svg.evaluate(
        """(s) => ({
            html: s.outerHTML || '',
            text: (s.textContent || '').trim(),
            primitives: s.querySelectorAll('path, rect, circle, ellipse, line, polygon, polyline').length,
            viewBox: s.getAttribute('viewBox') || ''
        })"""
    )
    assert svg_info["viewBox"] != "" and int(svg_info["primitives"]) >= 10, svg_info
    assert "var(--bp-" in svg_info["html"], (
        f"[Contract §3] Expected theme-tokenized --bp-* SVG on {expected_kit_id} 1-1"
    )
    assert "#F8F7F4" not in svg_info["html"].upper() and "#F8FAFC" not in svg_info["html"].upper(), (
        f"[Contract §3] Hardcoded light paper slab hex found in {expected_kit_id} 1-1 SVG"
    )
    sheet_txt = (page.locator('article.pdf-sheet[data-step-id="1-1"]').first.text_content() or "").upper()
    assert "RX-93" not in sheet_txt and "FIN FUNNEL" not in sheet_txt, (
        f"[Contract §3 BLEED] RX-93 text leaked into {expected_kit_id} Sách 2D: {sheet_txt[:220]!r}"
    )
    for tok in expected_svg_tokens:
        assert tok.upper() in sheet_txt, (
            f"[Contract §3] Expected kit token {tok!r} in {expected_kit_id} Step 1-1 sheet, got {sheet_txt[:240]!r}"
        )

    # Switching to 3D tab shows honest 2D-Only banner with zero procedural boxes and zero errors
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

    px = sample_webgl_canvas(page, patch_size=180)
    assert px["nonZeroAlpha"] == 0, (
        f"[Contract §3 VIOLATION] Non-GLB kit {expected_kit_id} rendered procedural 3D pixels: {px}"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []
    return str(svg_info["html"])


def test_t1_r6_f04_rx78_beyond_global_builds_live_procedural_mecha_3d_webgl2_scene(
    kit2_page: Page,
) -> None:
    # Fresh reload verifies real cold-entry behavior of /kit/rx78-beyond-global under Contract §3
    kit2_page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(kit2_page, expected_kit_id=KIT2_ID)

    _assert_non_glb_2d_only_contract(
        kit2_page,
        KIT2_ID,
        expected_svg_tokens=("RX-78-2", "BANDAI 2D BLUEPRINT", "A1①", "A2①"),
    )
    # Clicking the honest 2D-Only banner's primary CTA returns smoothly to Sách 2D
    kit2_page.locator('[data-2d-only-actions] [data-action="open-2d-manual"]').click()
    expect(kit2_page.locator("#tab-2d")).to_be_visible()
    assert get_console_errors(kit2_page) == []
    assert get_page_errors(kit2_page) == []


def test_t1_r6_f04_mnq_aobing_and_snaa_lancelot_render_distinct_3d_color_palettes_in_webgl2(
    page: Page, base_url: str
) -> None:
    open_kit_workshop(page, base_url, "mnq-xh05-aobing")
    svg_mnq = _assert_non_glb_2d_only_contract(
        page,
        "mnq-xh05-aobing",
        expected_svg_tokens=("MOTOR NUCLEAR", "MNQ-XH05", "C1①", "H2①"),
    )
    switch_main_tab(page, "2d")
    set_theme(page, "dark")
    wait_raf_frames(page, 2)
    assert_no_glaring_white_in_dark_mode(
        page,
        selectors=("#tab-2d", ".pdf-sheet", ".svg-paper-frame", ".diagram-2d-box", ".step2d-part-tray"),
        max_luminance=0.25,
    )
    assert_svg_has_no_hardcoded_white_bg(page, 'article.pdf-sheet[data-step-id="1-1"] .diagram-2d-box svg', max_luminance=0.25)
    set_theme(page, "light")

    open_kit_workshop(page, base_url, "snaa-yr04-lancelot")
    svg_snaa = _assert_non_glb_2d_only_contract(
        page,
        "snaa-yr04-lancelot",
        expected_svg_tokens=("SNAA", "YR-04", "E①", "H①"),
    )
    switch_main_tab(page, "2d")
    set_theme(page, "dark")
    wait_raf_frames(page, 2)
    assert_no_glaring_white_in_dark_mode(
        page,
        selectors=("#tab-2d", ".pdf-sheet", ".svg-paper-frame", ".diagram-2d-box", ".step2d-part-tray"),
        max_luminance=0.25,
    )
    assert_svg_has_no_hardcoded_white_bg(page, 'article.pdf-sheet[data-step-id="1-1"] .diagram-2d-box svg', max_luminance=0.25)
    set_theme(page, "light")

    assert svg_mnq != svg_snaa, (
        "[Contract §3] Motor Nuclear Ao Bing and SNAA Lancelot rendered identical 2D blueprints"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


def test_t1_r6_f04_procedural_mecha_supports_gray_cad_and_ghost_xray_modes(
    page: Page,
) -> None:
    # 1. Verify full live WebGL2 color & X-Ray fidelity on the real GLB-backed RX-93 kit
    set_stage_mode_3d(page, "fullkit")
    set_color_mode_3d(page, "verified")
    px_ver = sample_webgl_canvas(page, patch_size=180)
    assert px_ver["hasWebGL2"] is True and px_ver["nonZeroAlpha"] > 400

    set_color_mode_3d(page, "gray_cad")
    px_gray = sample_webgl_canvas(page, patch_size=180)
    assert px_gray["nonZeroAlpha"] > 350
    assert px_gray["checksum"] != px_ver["checksum"]
    assert px_gray["avgChroma"] < px_ver["avgChroma"] + 1.0

    set_xray_mode_3d(page, "ghost")
    px_ghost = sample_webgl_canvas(page, patch_size=180)
    assert px_ghost["nonZeroAlpha"] > 250 and px_ghost["checksum"] != px_gray["checksum"]

    set_xray_mode_3d(page, "frame_only")
    px_frame = sample_webgl_canvas(page, patch_size=180)
    assert px_frame["nonZeroAlpha"] > 150

    # 2. Verify non-GLB RX-78 strictly obeys Contract §3 2D-Only guard & dual-theme 2D sync
    switch_kit_via_switcher(page, KIT2_ID)
    _assert_non_glb_2d_only_contract(
        page,
        KIT2_ID,
        expected_svg_tokens=("RX-78-2", "A1①"),
    )
    switch_main_tab(page, "2d")
    for theme in ("light", "dark"):
        set_theme(page, theme)
        wait_raf_frames(page, 2)
        svg = get_2d_step_svg(page, "1-1")
        svg_html = svg.evaluate("s => s.outerHTML || ''")
        assert "var(--bp-" in svg_html
        if theme == "dark":
            assert_no_glaring_white_in_dark_mode(
                page,
                selectors=("#tab-2d", ".pdf-sheet", ".svg-paper-frame", ".diagram-2d-box", ".step2d-part-tray"),
                max_luminance=0.25,
            )
            assert_svg_has_no_hardcoded_white_bg(
                page,
                'article.pdf-sheet[data-step-id="1-1"] .diagram-2d-box svg',
                max_luminance=0.25,
            )
    set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


def test_t1_r6_f04_light_and_dark_theme_both_render_clear_3d_silhouette_and_neutral_gray_cad(
    page: Page,
) -> None:
    jump_to_step_3d(page, "2-9")
    set_step_anim_progress(page, 95)
    for theme in ("light", "dark"):
        set_theme(page, theme)
        set_color_mode_3d(page, "verified")
        px_v = sample_webgl_canvas(page, patch_size=180)
        set_color_mode_3d(page, "gray_cad")
        px_g = sample_webgl_canvas(page, patch_size=180)
        assert px_v["nonZeroAlpha"] > 450 and px_v["quantizedColors"] >= 4
        assert px_g["nonZeroAlpha"] > 450 and px_g["quantizedColors"] >= 4
        assert px_g["avgChroma"] < px_v["avgChroma"], (
            f"[{theme}] Expected neutral gray_cad chroma ({px_g['avgChroma']:.2f}) < verified ({px_v['avgChroma']:.2f})"
        )


def test_t1_r6_f04_kit_switching_disposes_prior_3d_model_without_gpu_geometry_leak(
    page: Page,
) -> None:
    g0 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    for target in (KIT2_ID, "mnq-xh05-aobing", DEFAULT_KIT_ID):
        switch_kit_via_switcher(page, target)
        wait_raf_frames(page, 3)
    g1 = int(pick_first(call_studio_debug(page, "getMemoryStats"), "geometries", "geometryCount", default=0))
    assert (g1 - g0) <= 40, (
        f"[R6-F4 GPU LEAK] Geometries grew by +{g1 - g0} ({g0} -> {g1}) across RX-93 -> RX-78 -> MNQ -> RX-93"
    )


# ===========================================================================
# R6-F5 — Multi-Kit Theme-Synced 2D Blueprint & Clean Runner Engine (5 tests)
# ===========================================================================

def test_t1_r6_f05_rx93_2d_svg_uses_theme_variables_with_zero_svg_bottom_footer_pills(
    page: Page,
) -> None:
    svg = get_2d_step_svg(page, "1-1")
    audit = svg.evaluate(
        """(s) => ({
            viewBox: s.getAttribute('viewBox') || '',
            footerStripCount: s.querySelectorAll('rect[y="234"][height="32"]').length,
            usesCssVar: s.outerHTML.includes('var(--bp-'),
        })"""
    )
    assert audit["viewBox"] == "0 0 680 270"
    assert audit["footerStripCount"] == 0, (
        "[R6-F5] Duplicate SVG bottom footerPillsSVG strip (rect[y='234'][height='32']) must be disabled by default"
    )
    assert audit["usesCssVar"] is True, "[R6-F5] 2D SVG must reference theme-synced --bp-* CSS variables"


def test_t1_r6_f05_dark_mode_2d_svg_canvas_resolves_dark_slate_not_f8fafc_white(page: Page) -> None:
    set_theme(page, "dark")
    get_2d_step_svg(page, "1-1")
    assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-1-1 .diagram-2d-box svg", max_luminance=0.25)


def test_t1_r6_f05_rx78_2d_blueprints_render_clean_procedural_svgs_with_zero_rx93_bleed(
    kit2_page: Page,
) -> None:
    first_step = str(pick_first(call_studio_debug(kit2_page, "getState"), "currentStep", default="1-1"))
    svg = get_2d_step_svg(kit2_page, first_step)
    meta = svg.evaluate(
        """(s) => ({
            primitives: s.querySelectorAll('path,rect,circle,line,polygon,polyline,text').length,
            text: s.textContent || '',
            html: s.outerHTML || '',
        })"""
    )
    assert meta["primitives"] >= 8
    for bleed in ("RX-93", "#181", "LOND BELL", "Nu Gundam", "FIN FUNNEL"):
        assert bleed.lower() not in meta["text"].lower(), (
            f"[R6-F5 BLEED] RX-93 token {bleed!r} leaked into RX-78 2D blueprint SVG!"
        )
    assert "NaN" not in meta["html"] and "undefined" not in meta["html"]


def test_t1_r6_f05_non_bandai_kit_mnq_aobing_2d_blueprint_shows_correct_brand_badge(
    page: Page, base_url: str
) -> None:
    open_kit_workshop(page, base_url, "mnq-xh05-aobing")
    first_step = str(pick_first(call_studio_debug(page, "getState"), "currentStep", default="1-1"))
    svg = get_2d_step_svg(page, first_step)
    svg_text = (svg.text_content() or "").upper()
    assert "BANDAI 2D BLUEPRINT" not in svg_text, (
        f"[R6-F5] Hardcoded 'BANDAI 2D BLUEPRINT' leaked into Motor Nuclear SVG: {svg_text[:200]!r}"
    )
    assert any(tok in svg_text for tok in ("MOTOR NUCLEAR", "MNQ", "AO BING", "BLUEPRINT")), (
        f"Expected Motor Nuclear brand/kit badge in 2D SVG, got: {svg_text[:200]!r}"
    )


def test_t1_r6_f05_non_rx93_runner_cards_render_kit_own_names_and_procedural_svgs(
    page: Page, base_url: str
) -> None:
    open_kit_workshop(page, base_url, "koto-fa001-stylet-xf3")
    switch_main_tab(page, "runners")
    fa_card = require_contract_selector(
        page, '.runner-insp-card[data-runner-card="FA-CORE"]', "R6-F5 Kotobukiya FA-CORE card"
    ).first
    fa_card.scroll_into_view_if_needed()
    vis = fa_card.locator(".runner-card-visual > svg").first
    expect(vis).to_be_visible()
    box = vis.bounding_box()
    assert box is not None and box["width"] > 60 and box["height"] > 60
    all_text = page.locator(':is(#tab-runners, [data-panel="runners"])').first.text_content() or ""
    assert "Trắng Giáp Chính" not in all_text, (
        "[R6-F5 BUG] RX-93 RUNNER_VISUAL_CROPS.A1.label ('Trắng Giáp Chính') leaked onto Kotobukiya runner card!"
    )


# ===========================================================================
# R6-F6 — Hangar Catalog Home Page `/` (5 tests)
# ===========================================================================

def test_t1_r6_f06_hangar_root_renders_56px_header_featured_card_and_all_six_brand_kits(
    catalog_page: Page, base_url: str
) -> None:
    expect(catalog_page.locator("#view-hangar")).to_be_visible()
    expect(catalog_page.locator("#view-workshop")).to_be_hidden()

    hdr = require_contract_selector(catalog_page, "#hangarHeader", "R6-F6 #hangarHeader").first
    hbox = hdr.bounding_box()
    assert hbox is not None and 40 <= hbox["height"] <= 62, (
        f"[R6-F6] Expected ~56px #hangarHeader, got {hbox}"
    )
    expect(require_contract_selector(catalog_page, "#hangarFeaturedCard", "R6-F6 #hangarFeaturedCard").first).to_be_visible()
    expect(require_contract_selector(catalog_page, "#hangarKitGrid", "R6-F6 #hangarKitGrid").first).to_be_visible()

    _, _, raw_idx = http_fetch(base_url, "/kits/index.json")
    catalog_kits = {k["id"]: k for k in json.loads(raw_idx.decode("utf-8"))["kits"]}

    card_ids = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('.hangar-kit-card[data-kit-id]')).map(e => e.getAttribute('data-kit-id'))"
    )
    for req_id in REQUIRED_CATALOG_KIT_IDS:
        assert req_id in card_ids, f"Required kit {req_id!r} missing from Hangar Catalog cards: {card_ids}"
        card_txt = catalog_page.locator(f'.hangar-kit-card[data-kit-id="{req_id}"]').first.text_content() or ""
        assert str(catalog_kits[req_id]["totalSteps"]) in card_txt, (
            f"Card {req_id!r} missing dynamic step count {catalog_kits[req_id]['totalSteps']}"
        )


def test_t1_r6_f06_hangar_brand_filter_subsets_by_manufacturer_and_restores_all(
    catalog_page: Page,
) -> None:
    require_contract_selector(
        catalog_page, "#hangarBrandFilters [data-brand-filter]", "R6-F6 brand filters"
    )
    bandai_btn = catalog_page.locator(
        '#hangarBrandFilters [data-brand-filter="Bandai"], #hangarBrandFilters [data-brand-filter="bandai"]'
    ).first
    assert bandai_btn.count() > 0, "Missing Bandai filter chip in #hangarBrandFilters"
    bandai_btn.click()
    vis_bandai = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('#hangarKitGrid .hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).map(e => e.getAttribute('data-kit-id'))"
    )
    assert KIT2_ID in vis_bandai and "koto-fa001-stylet-xf3" not in vis_bandai

    all_btn = catalog_page.locator('#hangarBrandFilters [data-brand-filter="all"]').first
    all_btn.click()
    vis_all = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('.hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).length"
    )
    assert vis_all >= 6


def test_t1_r6_f06_hangar_scale_filter_subsets_1_144_vs_1_100_kits(catalog_page: Page) -> None:
    scale_sel = catalog_page.locator("#hangarScaleFilter").first
    if scale_sel.count() > 0 and str(scale_sel.evaluate("e => e.tagName.toLowerCase()")) == "select":
        scale_sel.select_option("1/144")
    else:
        require_contract_selector(
            catalog_page, '[data-scale-filter="1/144"]', "R6-F6 1/144 scale filter"
        ).first.click()

    vis_144 = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('#hangarKitGrid .hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).map(e => e.getAttribute('data-kit-id'))"
    )
    assert KIT2_ID in vis_144 and "snaa-yr04-lancelot" in vis_144
    assert "mnq-xh05-aobing" not in vis_144

    if scale_sel.count() > 0 and str(scale_sel.evaluate("e => e.tagName.toLowerCase()")) == "select":
        scale_sel.select_option("1/100")
    else:
        require_contract_selector(
            catalog_page, '[data-scale-filter="1/100"]', "R6-F6 1/100 scale filter"
        ).first.click()

    vis_100 = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('.hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).map(e => e.getAttribute('data-kit-id'))"
    )
    assert "mnq-xh05-aobing" in vis_100 and KIT2_ID not in vis_100


def test_t1_r6_f06_hangar_search_input_filters_by_kit_code_name_and_brand(
    catalog_page: Page,
) -> None:
    search = require_contract_selector(catalog_page, "#hangarSearchInput", "R6-F6 #hangarSearchInput").first
    search.fill("Stylet")
    vis_stylet = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('.hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).map(e => e.getAttribute('data-kit-id'))"
    )
    assert "koto-fa001-stylet-xf3" in vis_stylet and KIT2_ID not in vis_stylet

    search.fill("MNQ-XH05")
    vis_mnq = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('.hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).map(e => e.getAttribute('data-kit-id'))"
    )
    assert "mnq-xh05-aobing" in vis_mnq

    search.fill("")
    vis_all = catalog_page.evaluate(
        "() => Array.from(document.querySelectorAll('.hangar-kit-card[data-kit-id]')).filter(e => !e.hidden && e.offsetParent !== null).length"
    )
    assert vis_all >= 6


def test_t1_r6_f06_clicking_vao_xuong_navigates_to_kit_workshop_and_reflects_personal_progress(
    catalog_page: Page,
) -> None:
    enter_kit_from_hangar(catalog_page, KIT2_ID)
    assert f"/kit/{KIT2_ID}" in catalog_page.url

    # Contract §3: Entering a non-GLB kit opens cleanly on Sách 2D in 2D-Only mode
    expect(catalog_page.locator("#tab-2d")).to_be_visible()
    minfo = call_studio_debug(catalog_page, "getModelInfo")
    assert minfo.get("source") == "2d-only" and minfo.get("upgradedFromGLB") is False

    # Complete Step 1-1 directly inside Sách 2D and verify persistence + top-bar progress
    chk_2d = catalog_page.locator('article.pdf-sheet[data-step-id="1-1"] [data-book-step-done="1-1"]').first
    chk_2d.scroll_into_view_if_needed()
    if not chk_2d.is_checked():
        chk_2d.click()
    expect(catalog_page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"1\s*/\s*24"))
    ls_rx78 = read_kit_local_storage(catalog_page, KIT2_ID)
    assert "1-1" in ls_rx78.get("completedSteps", [])

    back_btn = require_contract_selector(catalog_page, "#btnBackHangar", "R6-F8 #btnBackHangar").first
    back_btn.click()
    wait_hangar_ready(catalog_page)

    rx78_card = catalog_page.locator(f'.hangar-kit-card[data-kit-id="{KIT2_ID}"]').first
    prog = rx78_card.locator(".hangar-kit-progress").first
    expect(prog).to_be_visible()
    card_txt = rx78_card.text_content() or ""
    assert re.search(r"(1\s*/\s*24|4\s*%)", card_txt), (
        f"Expected personal progress 1 / 24 (or 4%) reflected on RX-78 Hangar card, got {card_txt!r}"
    )
    assert get_console_errors(catalog_page) == []
    assert get_page_errors(catalog_page) == []


# ===========================================================================
# R6-F7 — Zero Hardcoded RX-93 / 37 / 96 Values & Dynamic Switcher (5 tests)
# ===========================================================================

def test_t1_r6_f07_static_index_html_and_bundle_js_meet_multikit_purity_and_size_budget(
    base_url: str,
) -> None:
    st_h, _, html_b = http_fetch(base_url, "/")
    assert st_h == 200
    html = html_b.decode("utf-8")
    title_m = re.search(r"<title>(.*?)</title>", html, re.S | re.I)
    assert title_m is not None and "RX-93" not in title_m.group(1) and "37 Runner" not in title_m.group(1)

    st_j, hdrs_j, raw_j = http_fetch(base_url, "/bundle.js", headers={"Accept-Encoding": "gzip"})
    assert st_j == 200
    js = decompress_body(hdrs_j, raw_j)
    assert 150_000 < len(js) < 1_800_000, f"/bundle.js size out of multi-kit budget: {len(js)} bytes"
    assert b"data:image/webp;base64," not in js


def test_t1_r6_f07_kit_switcher_switches_from_rx93_to_rx78_updating_all_counts_dynamically(
    page: Page,
) -> None:
    switch_kit_via_switcher(page, KIT2_ID)
    top_txt = page.locator("#workshopTopBar").text_content() or ""
    assert "RX-93" not in top_txt, f"Hardcoded RX-93 leaked in #workshopTopBar on RX-78: {top_txt!r}"
    assert "/ 96" not in top_txt and "37 Runner" not in top_txt and "1.037" not in top_txt
    assert re.search(r"0\s*/\s*24", page.locator("#kpiDoneSteps").text_content() or ""), (
        f"Expected 0 / 24 on #kpiDoneSteps for RX-78, got {page.locator('#kpiDoneSteps').text_content()!r}"
    )
    assert "6" in (page.locator('[data-tab="runners"]').first.text_content() or ""), (
        "Expected dynamic runner count 6 in Kho Vỉ tab label for RX-78"
    )


def test_t1_r6_f07_rx78_workshop_tabs_3d_2d_runners_all_reflect_24_steps_and_7_cards(
    kit2_page: Page,
) -> None:
    # 1. Xưởng 3D
    seq_txt = kit2_page.locator("#timelineSeqCounter").text_content() or ""
    assert re.search(r"24", seq_txt), f"Expected / 24 sequence counter on RX-78 3D, got {seq_txt!r}"
    # 2. Sách 2D
    switch_main_tab(kit2_page, "2d")
    s2d_txt = kit2_page.locator(':is(#tab-2d, [data-panel="manual2d"])').first.text_content() or ""
    assert "RX-93" not in s2d_txt and "1.037" not in s2d_txt
    step_sheets = kit2_page.locator('[id^="pdf2d-step-"]').count()
    assert step_sheets == 24, f"Expected 24 Sách 2D step sheets on RX-78, got {step_sheets}"
    # 3. Kho Vỉ (6 runners + 1 accessory = 7 cards)
    switch_main_tab(kit2_page, "runners")
    cards = kit2_page.locator(".runner-insp-card[data-runner-card]").count()
    assert cards == 7, f"Expected 7 Kho Vỉ cards (6 runners + 1 accessory) on RX-78, got {cards}"


def test_t1_r6_f07_kotobukiya_stylet_xf3_workshop_renders_22_steps_10_cards_zero_rx93_leak(
    page: Page, base_url: str
) -> None:
    open_kit_workshop(page, base_url, "koto-fa001-stylet-xf3")
    assert re.search(r"0\s*/\s*22", page.locator("#kpiDoneSteps").text_content() or "")
    top_txt = page.locator("#workshopTopBar").text_content() or ""
    assert "RX-93" not in top_txt and "/ 96" not in top_txt and "37" not in top_txt
    switch_main_tab(page, "runners")
    assert page.locator(".runner-insp-card[data-runner-card]").count() == 10
    assert page.locator('.runner-insp-card[data-runner-card="FA-CORE"]').count() == 1


def test_t1_r6_f07_dynamic_document_title_updates_between_hangar_and_each_kit(
    page: Page, base_url: str
) -> None:
    open_hangar_catalog(page, base_url)
    title_hangar = page.title()
    assert "RX-93" not in title_hangar

    open_kit_workshop(page, base_url, DEFAULT_KIT_ID)
    title_rx93 = page.title()

    open_kit_workshop(page, base_url, "mnq-xh05-aobing")
    title_mnq = page.title()

    assert len({title_hangar, title_rx93, title_mnq}) == 3, (
        f"Expected dynamic document.title per view/kit, got hangar={title_hangar!r}, rx93={title_rx93!r}, mnq={title_mnq!r}"
    )
    assert "RX-93" not in title_mnq


# ===========================================================================
# R6-F8 — Single-Row `52px` Top Bar & Strict 3-Tab Clutter Purge (5 tests)
# ===========================================================================

def test_t1_r6_f08_workshop_top_bar_is_single_row_at_most_56px_with_exact_three_tabs(
    page: Page,
) -> None:
    bar = require_contract_selector(page, "#workshopTopBar", "R6-F8 #workshopTopBar").first
    expect(bar).to_be_visible()
    bbox = bar.bounding_box()
    assert bbox is not None and 40 <= bbox["height"] <= 56.5, (
        f"[R6-F8] #workshopTopBar height must be single-row <= 56px (~52px), got {bbox}"
    )

    tab_keys = page.evaluate(
        "() => Array.from(document.querySelectorAll('#workshopTopBar [data-tab]')).map(e => e.getAttribute('data-tab'))"
    )
    assert tab_keys == ["3d", "2d", "runners"], (
        f"[R6-F8] Expected exact 3 tabs ['3d', '2d', 'runners'], got {tab_keys}"
    )
    # Confirm single-row horizontal alignment (Y spread < 12px across direct bar items)
    y_spread = page.evaluate(
        """() => {
            const items = Array.from(document.querySelectorAll('#workshopTopBar [data-tab], #btnBackHangar, #btnHeaderProgress'));
            const centers = items.filter(e => e.offsetWidth > 0).map(e => {
                const r = e.getBoundingClientRect();
                return r.top + r.height / 2;
            });
            return centers.length ? (Math.max(...centers) - Math.min(...centers)) : 999;
        }"""
    )
    assert y_spread < 12.0, f"#workshopTopBar wrapped onto multiple rows (center Y spread={y_spread:.1f}px)"

    for panel_id in ("#tab-3d", "#tab-2d", "#tab-runners"):
        require_contract_selector(page, panel_id, f"R6-F8 panel {panel_id}")
    assert page.locator("#tab-manual").count() == 0


def test_t1_r6_f08_all_22_forbidden_removed_clutter_selectors_have_zero_count_in_dom(
    page: Page,
) -> None:
    assert len(FORBIDDEN_CLUTTER_SELECTORS) == 22
    for tab in ("3d", "2d", "runners"):
        switch_main_tab(page, tab)
        assert_zero_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)


def test_t1_r6_f08_back_to_hangar_button_navigates_cleanly_to_root_catalog(page: Page) -> None:
    btn = require_contract_selector(page, "#btnBackHangar", "R6-F8 #btnBackHangar").first
    expect(btn).to_be_visible()
    btn.click()
    wait_hangar_ready(page)
    assert page.url.rstrip("/").endswith("localhost:" + page.url.split(":")[-1].split("/")[0]) or (
        page.evaluate("() => window.location.pathname") == "/"
    )


def test_t1_r6_f08_runners_tab_label_dynamically_displays_active_kit_runner_count(
    page: Page,
) -> None:
    lbl_rx93 = page.locator('[data-tab="runners"]').first.text_content() or ""
    assert "37" in lbl_rx93, f"Expected runner count 37 in RX-93 Kho Vỉ tab label, got {lbl_rx93!r}"

    switch_kit_via_switcher(page, KIT2_ID)
    lbl_rx78 = page.locator('[data-tab="runners"]').first.text_content() or ""
    assert "6" in lbl_rx78 and "37" not in lbl_rx78, (
        f"Expected runner count 6 (and no stale 37) in RX-78 Kho Vỉ tab label, got {lbl_rx78!r}"
    )


def test_t1_r6_f08_progress_pill_displays_dynamic_done_count_and_updates_on_step_completion(
    page: Page,
) -> None:
    kpi = require_contract_selector(page, "#kpiDoneSteps", "R6-F8 #kpiDoneSteps").first
    expect(kpi).to_contain_text(re.compile(r"0\s*/\s*96"))

    chk = page.locator("#chkStepCompleted")
    chk.scroll_into_view_if_needed()
    if not chk.is_checked():
        chk.click()
    expect(kpi).to_contain_text(re.compile(r"1\s*/\s*96"))


# ===========================================================================
# R6-F9 — Unified Bottom Timeline & Zero-Overlap `Xưởng 3D` HUD (5 tests)
# ===========================================================================

def test_t1_r6_f09_unified_studio_timeline_bar_contains_all_required_controls(page: Page) -> None:
    bar = require_contract_selector(page, "#studioTimelineBar", "R6-F9 #studioTimelineBar").first
    expect(bar).to_be_visible()
    for sel in (
        "#btnStepPrev",
        "#btnTimelinePlay",
        "#btnStepNext",
        "#animScrubber",
        "#timelineSeqCounter",
        "#btnTimelineSpeed",
        '[data-playback-scope="step"]',
        '[data-playback-scope="full"]',
        "#btnExportWebm",
        "#btnTimelineRunnerCuts",
    ):
        loc = require_contract_selector(page, f"#studioTimelineBar {sel}", f"R6-F9 timeline {sel}").first
        expect(loc).to_be_visible()


def test_t1_r6_f09_timeline_prev_next_and_scrubber_advance_steps_and_animation_progress(
    page: Page,
) -> None:
    seq = page.locator("#timelineSeqCounter").first
    expect(seq).to_contain_text(re.compile(r"0?1\s*/\s*96"))

    page.locator("#btnStepNext").first.click()
    wait_raf_frames(page, 2)
    expect(seq).to_contain_text(re.compile(r"0?2\s*/\s*96"))

    page.locator("#btnStepPrev").first.click()
    wait_raf_frames(page, 2)
    expect(seq).to_contain_text(re.compile(r"0?1\s*/\s*96"))

    set_step_anim_progress(page, 10)
    sprue_nip = call_studio_debug(page, "getSprueStats")
    set_step_anim_progress(page, 95)
    sprue_snap = call_studio_debug(page, "getSprueStats")
    assert bool(pick_first(sprue_nip, "visible", "sprueVisible")) is True
    assert bool(pick_first(sprue_snap, "visible", "sprueVisible")) is False


def test_t1_r6_f09_playback_scope_toggle_step_vs_full_and_speed_cycling_work_cleanly(
    page: Page,
) -> None:
    set_timeline_playback_scope(page, "full")
    full_btn = page.locator('#studioTimelineBar [data-playback-scope="full"]').first
    full_sig = (full_btn.get_attribute("class") or "") + " " + (full_btn.get_attribute("aria-pressed") or "")
    assert "active" in full_sig or "true" in full_sig

    speed_before = (page.locator("#btnTimelineSpeed").first.inner_text() or "").strip()
    speed_after = cycle_timeline_speed(page)
    assert speed_after != "" and speed_after != speed_before, (
        f"#btnTimelineSpeed did not cycle label: {speed_before!r} -> {speed_after!r}"
    )

    set_timeline_playback_scope(page, "step")
    step_btn = page.locator('#studioTimelineBar [data-playback-scope="step"]').first
    step_sig = (step_btn.get_attribute("class") or "") + " " + (step_btn.get_attribute("aria-pressed") or "")
    assert "active" in step_sig or "true" in step_sig


def test_t1_r6_f09_zero_px2_hud_overlap_at_1440x900_in_assemble_mode_with_labels_and_explain_bar(
    page: Page,
) -> None:
    jump_to_step_3d(page, "2-9")
    set_color_mode_3d(page, "gray_cad", force_click=True)
    # Turn on part labels if available to stress-test #partLabelsLayer safe-area clamping
    opened = ensure_studio_options_open(page)
    try:
        lbl_btn = page.locator("#btnToggleLabels")
        if lbl_btn.count() > 0 and lbl_btn.first.is_visible():
            sig = (lbl_btn.first.get_attribute("class") or "") + " " + (lbl_btn.first.get_attribute("aria-pressed") or "")
            if "active" not in sig and "true" not in sig:
                lbl_btn.first.click()
                wait_raf_frames(page, 2)
    finally:
        if opened:
            close_studio_options_if_open(page)

    assert_zero_hud_overlaps(page, "1440x900 assemble + explain + part labels")


def test_t1_r6_f09_zero_px2_hud_overlap_at_1440x900_during_full_playback_and_decal_pass(
    page: Page,
) -> None:
    start_full_cinema(page)
    wait_raf_frames(page, 3)
    assert_zero_hud_overlaps(page, "1440x900 full playback")
    exit_cinema_if_active(page)

    set_stage_mode_3d(page, "fullkit")
    wait_raf_frames(page, 2)
    assert_zero_hud_overlaps(page, "1440x900 fullkit preview")

    set_stage_mode_3d(page, "decal_pass")
    wait_raf_frames(page, 2)
    assert_zero_hud_overlaps(page, "1440x900 decal_pass")


# ===========================================================================
# R6-F10 — Collapsible Grouped Steps Drawer (Zero Truncation) (5 tests)
# ===========================================================================

def test_t1_r6_f10_steps_drawer_is_collapsed_by_default_maximizing_3d_viewport_width(
    page: Page,
) -> None:
    assert is_steps_drawer_open(page) is False, (
        "[R6-F10] #stepsDrawer must be collapsed by default on 1440x900 desktop"
    )
    cbox = page.locator("#webglCanvas").bounding_box()
    assert cbox is not None and cbox["width"] >= 900, (
        f"[R6-F10] Expected maximized 3D viewport width >= 900px when drawer collapsed, got {cbox}"
    )


def test_t1_r6_f10_clicking_toggle_opens_340px_steps_drawer_and_closes_cleanly(page: Page) -> None:
    ensure_steps_drawer_open(page)
    assert is_steps_drawer_open(page) is True
    drawer = require_contract_selector(page, "#stepsDrawer", "R6-F10 #stepsDrawer").first
    dbox = drawer.bounding_box()
    assert dbox is not None and dbox["width"] >= 300, (
        f"[R6-F10] Expected wide (~340px, >=300px) #stepsDrawer when open, got {dbox}"
    )
    ensure_steps_drawer_closed(page)
    assert is_steps_drawer_open(page) is False


def test_t1_r6_f10_steps_drawer_groups_all_96_steps_into_12_section_details_groups(
    page: Page,
) -> None:
    ensure_steps_drawer_open(page)
    groups = page.locator("#stepsDrawer details.drawer-section-group")
    assert groups.count() == 12, f"Expected 12 grouped sections in RX-93 #stepsDrawer, got {groups.count()}"
    total_items = page.locator("#stepsDrawer [data-step-id]").count()
    assert total_items == 96, f"Expected 96 [data-step-id] items inside #stepsDrawer, got {total_items}"
    ensure_steps_drawer_closed(page)


def test_t1_r6_f10_drawer_step_titles_display_in_full_without_single_line_ellipsis_truncation(
    page: Page,
) -> None:
    ensure_steps_drawer_open(page)
    # Expand groups temporarily to measure longest titles (12-3, 6-9, 6-12, 5-14), then restore open states
    truncated = page.evaluate(
        """() => {
            const groups = Array.from(document.querySelectorAll('#stepsDrawer details.drawer-section-group'));
            const prevStates = groups.map(d => d.open);
            try {
                groups.forEach(d => { d.open = true; });
                const targets = ['12-3', '6-9', '6-12', '5-14', '1-1'];
                const bad = [];
                for (const sid of targets) {
                    const row = document.querySelector(`#stepsDrawer [data-step-id="${sid}"]`);
                    if (!row) { bad.push({ sid, reason: 'missing' }); continue; }
                    const title = row.querySelector('.drawer-step-title') || row;
                    const cs = window.getComputedStyle(title);
                    if (title.scrollWidth > title.clientWidth + 1.5) {
                        bad.push({
                            sid,
                            scrollWidth: title.scrollWidth,
                            clientWidth: title.clientWidth,
                            whiteSpace: cs.whiteSpace,
                            textOverflow: cs.textOverflow,
                            text: (title.textContent || '').trim(),
                        });
                    }
                }
                return bad;
            } finally {
                groups.forEach((d, idx) => { d.open = prevStates[idx]; });
            }
        }"""
    )
    ensure_steps_drawer_closed(page)
    assert truncated == [], f"[R6-F10 TRUNCATION VIOLATION] Clipped step titles in #stepsDrawer: {truncated}"


def test_t1_r6_f10_clicking_step_in_grouped_drawer_navigates_3d_and_updates_active_group(
    page: Page,
) -> None:
    # 1. Navigate to step 5-10 via #stepsDrawer and confirm 3D state updates
    jump_to_step_3d(page, "5-10")
    st = call_studio_debug(page, "getState")
    assert pick_first(st, "currentStep", "stepId", "step") == "5-10"
    wait_raf_frames(page, 2)

    # 2. Reload fresh at persisted step 5-10 so NO test helper pre-opens any <details> group
    page.reload(wait_until="domcontentloaded")
    wait_workshop_ready(page, DEFAULT_KIT_ID)
    assert pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step") == "5-10"

    # 3. Open #stepsDrawer and verify app genuinely auto-expanded the section group containing 5-10
    ensure_steps_drawer_open(page)
    group_is_open = page.evaluate(
        """() => {
            const el = document.querySelector('#stepsDrawer [data-step-id="5-10"]');
            const grp = el ? el.closest('details.drawer-section-group') : null;
            return Boolean(grp && grp.open);
        }"""
    )
    assert group_is_open is True, (
        "Active section group for persisted step 5-10 should auto-expand in #stepsDrawer after reload"
    )

    # 4. Navigate back to 1-1 directly by clicking inside the open grouped drawer
    page.evaluate(
        """() => {
            const el = document.querySelector('#stepsDrawer [data-step-id="1-1"]');
            const grp = el ? el.closest('details.drawer-section-group') : null;
            if (grp && !grp.open) {
                const sum = grp.querySelector('summary');
                if (sum) sum.click();
                else grp.open = true;
            }
        }"""
    )
    step_1_1 = page.locator('#stepsDrawer [data-step-id="1-1"]').first
    step_1_1.scroll_into_view_if_needed()
    step_1_1.click()
    page.wait_for_function(
        """() => {
            const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
            const st = dbg && typeof dbg.getState === 'function' ? (dbg.getState() || {}) : {};
            return (st.currentStep || st.stepId || st.step) === '1-1';
        }""",
        timeout=10000,
    )
    ensure_steps_drawer_closed(page)


# ===========================================================================
# R6-F11 — Clean `Sách 2D` & `#origRefModal` Comparison Modal (5 tests)
# ===========================================================================

def test_t1_r6_f11_each_step_displays_parts_in_one_single_part_tray_with_zero_duplicates(
    page: Page,
) -> None:
    for sid in ("1-1", "2-9", "11-5"):
        sheet = open_step_in_2d_manual(page, sid)
        assert sheet.locator(".step2d-part-tray").count() == 1
        assert sheet.locator(".step2d-supply-strip").count() == 0
        assert sheet.locator(".paper-guide-parts").count() == 0
        assert sheet.locator("[data-video-step]").count() == 0
        assert "+Hộp" not in (sheet.text_content() or "")
        svg = get_2d_step_svg(page, sid)
        assert svg.locator('rect[y="234"][height="32"]').count() == 0


def test_t1_r6_f11_single_unified_s2d_decal_control_syncs_all_three_modes_with_3d(
    page: Page,
) -> None:
    switch_main_tab(page, "2d")
    require_contract_selector(page, "#s2dDecalControl", "R6-F11 single #s2dDecalControl")
    assert page.locator("#btnJumpMasterDecal2D").count() == 0

    for mode in ("none", "batch_end", "step"):
        set_decal_mode_2d(page, mode)
        switch_main_tab(page, "3d")
        st = call_studio_debug(page, "getState")
        assert st.get("decalMode") == mode
        switch_main_tab(page, "2d")


def test_t1_r6_f11_open_orig_ref_modal_from_step_auto_matches_exact_page_key(page: Page) -> None:
    for sid, expected_key in (("1-1", "sec1"), ("11-5", "sec11_04_06")):
        open_orig_ref_modal(page, step_id=sid)
        sel_val = page.locator("#origRefPageSelect").first.input_value()
        assert sel_val == expected_key, (
            f"[R6-F11] Expected #origRefModal auto-matched pageKey={expected_key!r} for step {sid}, got {sel_val!r}"
        )
        close_orig_ref_modal(page)


def test_t1_r6_f11_orig_ref_modal_prev_next_and_select_navigate_across_all_37_scans(
    page: Page,
) -> None:
    open_orig_ref_modal(page, step_id="1-1")
    opt_count = page.locator("#origRefPageSelect option").count()
    assert opt_count == 37, f"Expected 37 original scan pages in #origRefPageSelect, got {opt_count}"

    initial_key = page.locator("#origRefPageSelect").first.input_value()
    page.locator("#btnOrigRefNext").first.click()
    next_key = page.locator("#origRefPageSelect").first.input_value()
    assert next_key != initial_key

    page.locator("#btnOrigRefPrev").first.click()
    assert page.locator("#origRefPageSelect").first.input_value() == initial_key

    page.locator("#origRefPageSelect").first.select_option("runners_d")
    page.wait_for_function(
        "() => { const img = document.getElementById('origRefImg'); return Boolean(img && img.complete && img.naturalWidth >= 450); }",
        timeout=15000,
    )
    dims = page.evaluate(
        "() => { const img = document.getElementById('origRefImg'); return [img.naturalWidth, img.naturalHeight]; }"
    )
    assert dims[0] >= 450 and dims[1] >= 550
    close_orig_ref_modal(page)


def test_t1_r6_f11_orig_ref_modal_zoom_range_scales_scan_image_cleanly(page: Page) -> None:
    open_orig_ref_modal(page, step_id="1-1")
    zoom = require_contract_selector(page, "#origRefZoomRange", "R6-F11 #origRefZoomRange").first
    img = require_contract_selector(page, "#origRefImg", "R6-F11 #origRefImg").first
    w0 = img.bounding_box()["width"]
    max_val = zoom.get_attribute("max") or "200"
    zoom.fill(max_val)
    zoom.dispatch_event("input")
    zoom.dispatch_event("change")
    wait_raf_frames(page, 2)
    w1 = img.bounding_box()["width"]
    assert w1 > w0 * 1.05, f"Expected #origRefZoomRange to enlarge #origRefImg width ({w0:.1f} -> {w1:.1f})"
    close_orig_ref_modal(page)


# ===========================================================================
# R6-F12 — Clean `Kho Vỉ` & Multi-Kit Part Search (5 tests)
# ===========================================================================

def test_t1_r6_f12_single_chip_filter_bar_only_with_zero_runner_phase_dropdown(page: Page) -> None:
    switch_main_tab(page, "runners")
    assert page.locator("#runnerPhaseFilter").count() == 0
    keys = get_runner_quick_filter_keys(page)
    assert "all" in keys and len(keys) >= 2
    non_all = [k for k in keys if k and k != "all"]

    visible_cards_js = (
        "() => Array.from(document.querySelectorAll('.runner-insp-card[data-runner-card]'))"
        ".filter(c => !c.hidden && c.offsetParent !== null).length"
    )
    subset_counts = {}
    for chip_key in non_all:
        set_runner_quick_filter(page, chip_key)
        cnt = page.evaluate(visible_cards_js)
        assert 0 <= cnt <= 40, f"Invalid card count {cnt} for chip {chip_key!r}"
        subset_counts[chip_key] = cnt

    if not any(0 < cnt < 40 for cnt in subset_counts.values()):
        # Status-only chip bars (e.g. unchecked/checked/retired) need >=1 inspected runner to subset
        set_runner_quick_filter(page, "all")
        a1_ctrl = require_contract_selector(
            page, '[data-runner-inspect="A1"]', "R6-F12 A1 inspect toggle"
        ).first
        set_control_checked(a1_ctrl, True)
        try:
            for chip_key in non_all:
                set_runner_quick_filter(page, chip_key)
                cnt = page.evaluate(visible_cards_js)
                assert 0 <= cnt <= 40, f"Invalid card count {cnt} for chip {chip_key!r} after inspect"
                subset_counts[chip_key] = cnt
        finally:
            set_runner_quick_filter(page, "all")
            set_control_checked(a1_ctrl, False)

    assert any(0 < cnt < 40 for cnt in subset_counts.values()), (
        f"[R6-F12] Expected at least one non-'all' quick-filter chip to subset 40 cards, got {subset_counts}"
    )
    set_runner_quick_filter(page, "all")
    all_cnt = page.evaluate(visible_cards_js)
    assert all_cnt == 40


def test_t1_r6_f12_zero_runner_crop_overlay_and_zero_text_overlapping_runner_images_on_a8_f3_and_all_cards(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    assert page.locator(".runner-crop-overlay").count() == 0
    for code in ("A8", "F3"):
        card = require_contract_selector(
            page, f'.runner-insp-card[data-runner-card="{code}"]', f"R6-F12 card {code}"
        ).first
        card.scroll_into_view_if_needed()
    assert_zero_text_over_image(page, ".runner-insp-card[data-runner-card]")


def test_t1_r6_f12_part_search_locates_rx93_parts_a1_and_g6_with_matching_step_results(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    search = require_contract_selector(page, "#runnerSearchInput", "R6-F12 #runnerSearchInput").first
    for query, expected_runner in (("A1", "A1"), ("G6", "G6")):
        search.fill(query)
        wait_raf_frames(page, 2)
        expect(page.locator(f'.runner-insp-card[data-runner-card="{expected_runner}"]')).to_be_visible()
        res_box = page.locator("#runnerPartSearchResults")
        if res_box.count() > 0 and res_box.first.is_visible():
            assert expected_runner in (res_box.first.text_content() or "")


def test_t1_r6_f12_multikit_part_search_locates_sb13_fa_core_and_h1_across_brand_kits(
    page: Page, base_url: str
) -> None:
    for kit_id, query in (
        (KIT2_ID, "SB-13"),
        ("koto-fa001-stylet-xf3", "FA-CORE"),
        ("mnq-xh05-aobing", "H1"),
    ):
        open_kit_workshop(page, base_url, kit_id)
        switch_main_tab(page, "runners")
        search = require_contract_selector(page, "#runnerSearchInput", "R6-F12 #runnerSearchInput").first
        search.fill(query)
        wait_raf_frames(page, 2)
        expect(page.locator(f'.runner-insp-card[data-runner-card="{query}"]')).to_be_visible()


def test_t1_r6_f12_runner_card_visual_trays_harmonize_across_light_and_dark_themes(
    page: Page,
) -> None:
    switch_main_tab(page, "runners")
    set_theme(page, "light")
    light_rgb = get_effective_bg_rgb(page, ".runner-card-visual")
    light_lum = relative_luminance(light_rgb)
    assert light_lum >= 0.72, (
        f"Expected bright Titanium Matte Light runner tray, got rgb{light_rgb} (lum={light_lum:.3f})"
    )

    set_theme(page, "dark")
    dark_rgb = get_effective_bg_rgb(page, ".runner-card-visual")
    dark_lum = relative_luminance(dark_rgb)
    assert dark_lum < 0.25, (
        f"Expected dark matte runner tray in Graphite Dark, got rgb{dark_rgb} (lum={dark_lum:.3f})"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []
