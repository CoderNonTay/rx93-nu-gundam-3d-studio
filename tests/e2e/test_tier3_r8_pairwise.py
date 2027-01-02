"""
Tier 3 — Round 8 Cross-Feature Pairwise Interaction Tests (`p01..p12`, 12 explicit tests,
@pytest.mark.tier3, zero @pytest.mark.parametrize, zero skips/xfails, zero source imports).

Exercises critical multi-factor interactions across the Round 8 external 2D CAD Blueprint
pack, Graphite Dark / Titanium Matte Light dual themes, 3-mode Decals (`step`/`none`/`batch_end`),
`#svg2DZoomModal`, `#origRefModal` multi-page spans (`6-9`, `12-3`), `beforeprint` 96-sheet
hydration, Multi-Kit Switcher isolation, `Kho Vỉ`, Mobile `390×844`, `localStorage` reload
persistence, and isolated `page.route` HTTP 500 fallback.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from typing import Any, List

import pytest
from playwright.sync_api import Browser, Page, expect

from helpers import (
    DEFAULT_KIT_ID,
    KIT2_ID,
    assert_no_glaring_white_in_dark_mode,
    assert_svg_has_no_hardcoded_white_bg,
    assert_zero_text_over_image,
    call_studio_debug,
    close_orig_ref_modal,
    close_zoom_modal,
    get_2d_step_svg,
    get_console_errors,
    get_page_errors,
    open_decal_master_panel_2d,
    open_orig_ref_modal,
    open_step_in_2d_manual,
    park_page_non_3d,
    read_kit_local_storage,
    set_control_checked,
    set_decal_mode_2d,
    set_decal_mode_3d,
    set_theme,
    switch_main_tab,
    wait_raf_frames,
)
from test_tier1_r7_fidelity import derive_rx93_kit_ground_truth, fetch_rx93_kit_json
from test_tier1_r8_2d_ai3d import (
    R8_DECAL_OUTER_STEPS_12,
    R8_DECAL_STEPS_13,
    SVG_ZOOM_MODAL_SVG_SEL,
    assert_clean_svg_chrome_and_no_legacy,
    compute_dom_to_bundle_path_binding_ratio,
    fetch_rx93_diagram_bundle,
    inspect_r8_rendered_2d_svg,
    open_isolated_context,
    open_svg_2d_zoom_modal,
    switch_kit_any_via_switcher,
    verify_multipage_orig_ref_step,
    wait_any_kit_workshop_ready,
)

pytestmark = pytest.mark.tier3


@pytest.mark.tier3
def test_t3_r8_p01_dark_theme_times_batch_end_decal_mode_on_head_1_1_and_1_3(
    page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    try:
        switch_main_tab(page, "2d")
        set_theme(page, "dark")
        set_decal_mode_2d(page, "batch_end")

        info_11 = inspect_r8_rendered_2d_svg(page, "1-1")
        assert_clean_svg_chrome_and_no_legacy(info_11, "1-1-dark-batch")
        assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-1-1 .diagram-2d-box svg", max_luminance=0.25)
        assert compute_dom_to_bundle_path_binding_ratio(info_11, bundle["steps"]["1-1"]) >= 0.80
        warn = page.locator(
            '#pdf2d-step-1-1 [data-internal-decal-warning="181"], '
            '#pdf2d-step-1-1 .svg-decal-callout.is-internal-warning'
        )
        assert warn.count() >= 1, "[R8-P01] Missing #181 amber internal warning in Dark × batch_end"

        info_13 = inspect_r8_rendered_2d_svg(page, "1-3")
        assert_clean_svg_chrome_and_no_legacy(info_13, "1-3-dark-batch")
        assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-1-3 .diagram-2d-box svg", max_luminance=0.25)
        assert info_13["decalCalloutCount"] == 0, (
            "[R8-P01] Step 1-3 outer decals (#179/#180) must be hidden in Dark × batch_end"
        )
    finally:
        set_decal_mode_2d(page, "step")
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p02_svg2d_zoom_modal_times_three_decal_modes_on_1_3_and_3_12(
    page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    try:
        for mode in ("step", "none", "batch_end"):
            set_decal_mode_2d(page, mode)
            for sid in ("1-3", "3-12"):
                sheet_info = inspect_r8_rendered_2d_svg(page, sid)
                open_svg_2d_zoom_modal(page, sid)
                try:
                    modal_info = inspect_r8_rendered_2d_svg(
                        page, sid, auto_open=False, svg_selector=SVG_ZOOM_MODAL_SVG_SEL
                    )
                    assert_clean_svg_chrome_and_no_legacy(modal_info, f"{sid}-zoom-{mode}")
                    assert modal_info["codes"] == sheet_info["codes"]
                    assert modal_info["decalCalloutCount"] == sheet_info["decalCalloutCount"], (
                        f"[R8-P02] Zoom modal decal count ({modal_info['decalCalloutCount']}) != "
                        f"sheet ({sheet_info['decalCalloutCount']}) on {sid}@{mode}"
                    )
                    assert compute_dom_to_bundle_path_binding_ratio(modal_info, bundle["steps"][sid]) >= 0.80
                finally:
                    close_zoom_modal(page, "svg2DZoomModal")
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p03_dark_theme_times_svg2d_zoom_modal_times_10_2_eight_part_shield(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    try:
        set_theme(page, "dark")
        set_decal_mode_2d(page, "step")
        open_svg_2d_zoom_modal(page, "10-2")
        try:
            assert_no_glaring_white_in_dark_mode(page, ["#svg2DZoomModal"], max_luminance=0.25)
            assert_svg_has_no_hardcoded_white_bg(page, SVG_ZOOM_MODAL_SVG_SEL, max_luminance=0.25)
            modal_info = inspect_r8_rendered_2d_svg(
                page, "10-2", auto_open=False, svg_selector=SVG_ZOOM_MODAL_SVG_SEL
            )
            assert_clean_svg_chrome_and_no_legacy(modal_info, "10-2-dark-zoom")
            assert len(modal_info["codes"]) == 8
            assert set(modal_info["codes"]) == set(gt["step_part_codes"]["10-2"])
            assert modal_info["distinctDomFilledSilhouettes"] >= 6
            assert modal_info["decalCalloutCount"] >= 1
            assert compute_dom_to_bundle_path_binding_ratio(modal_info, bundle["steps"]["10-2"]) >= 0.80
        finally:
            close_zoom_modal(page, "svg2DZoomModal")
    finally:
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p04_multikit_switcher_rx93_to_rx78_to_koto_and_back_preserves_rx93_cad(
    page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    http_404s: List[str] = []

    def _on_resp(resp: Any) -> None:
        if resp.status == 404 and base_url in str(resp.url):
            http_404s.append(str(resp.url))

    page.on("response", _on_resp)
    try:
        # 1. Confirm RX-93 starts with bespoke CAD
        info_start = inspect_r8_rendered_2d_svg(page, "1-1")
        assert compute_dom_to_bundle_path_binding_ratio(info_start, bundle["steps"]["1-1"]) >= 0.80

        # 2. Switch RX-93 -> RX-78 -> Kotobukiya (verify zero bleed & zero 404s)
        for other_kit in (KIT2_ID, "koto-fa001-stylet-xf3"):
            switch_kit_any_via_switcher(page, other_kit)
            switch_main_tab(page, "2d")
            wait_raf_frames(page, 2)
            svg_raw = page.evaluate(
                """() => {
                    const svg = document.querySelector('#pdf2d-step-1-1 .diagram-2d-box svg, article.pdf-sheet .diagram-2d-box svg');
                    return svg ? svg.outerHTML : '';
                }"""
            )
            assert svg_raw and "#181" not in svg_raw and "A6(11)" not in svg_raw
            ET.fromstring(svg_raw)

        # 3. Switch back to RX-93 -> bespoke CAD pack MUST be restored (zero fallback regression!)
        switch_kit_any_via_switcher(page, DEFAULT_KIT_ID)
        info_back = inspect_r8_rendered_2d_svg(page, "3-12")
        assert_clean_svg_chrome_and_no_legacy(info_back, "3-12-return")
        assert len(info_back["codes"]) == 12
        assert compute_dom_to_bundle_path_binding_ratio(info_back, bundle["steps"]["3-12"]) >= 0.80
    finally:
        page.remove_listener("response", _on_resp)
        if f"/kit/{DEFAULT_KIT_ID}" not in page.url:
            switch_kit_any_via_switcher(page, DEFAULT_KIT_ID)
    assert http_404s == [], f"[R8-P04] Multi-kit switcher triggered 404s: {http_404s}"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p05_orig_ref_modal_multipage_6_9_and_12_3_times_dark_theme_and_zoom(
    page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    try:
        set_theme(page, "dark")
        for sid, p1, p2 in (("6-9", "sec6_06_09", "sec6_10_12"), ("12-3", "sec12_03", "sec12_03b")):
            verify_multipage_orig_ref_step(page, kit_data, sid, p1, p2)

        # Verify Dark Mode luminance + 100% -> 150% zoom inside #origRefModal on 12-3
        open_orig_ref_modal(page, step_id="12-3")
        try:
            assert_no_glaring_white_in_dark_mode(page, ["#origRefModal"], max_luminance=0.25)
            w100 = float(
                page.evaluate("() => document.getElementById('origRefImg').getBoundingClientRect().width")
            )
            page.locator("#origRefZoomRange").first.evaluate(
                """(el) => {
                    el.value = '150';
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new Event('change', { bubbles: true }));
                }"""
            )
            wait_raf_frames(page, 2)
            w150 = float(
                page.evaluate("() => document.getElementById('origRefImg').getBoundingClientRect().width")
            )
            assert w150 > w100 * 1.15, f"[R8-P05] Zoom 150% did not enlarge #origRefImg ({w100:.1f} -> {w150:.1f})"
        finally:
            close_orig_ref_modal(page)
    finally:
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p06_beforeprint_hydrate_all_96_times_dark_theme_and_decal_batch_end(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    try:
        set_theme(page, "dark")
        set_decal_mode_2d(page, "batch_end")
        page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
        wait_raf_frames(page, 3)

        audit = page.evaluate(
            """(outerSteps) => {
                const skeletons = document.querySelectorAll('article.pdf-sheet .pdf-sheet-skeleton').length;
                const sheets = Array.from(document.querySelectorAll('article.pdf-sheet[data-step-id]'));
                const pairs = [];
                const outerLeaks = [];
                const ids = [];
                for (const sh of sheets) {
                    const sid = sh.getAttribute('data-step-id') || '';
                    const svg = sh.querySelector('.diagram-2d-box svg');
                    if (!svg) continue;
                    for (const g of svg.querySelectorAll('g.bp-callout[data-part-code]')) {
                        pairs.push([sid, (g.getAttribute('data-part-code') || '').trim()]);
                    }
                    if (outerSteps.includes(sid)) {
                        const dc = svg.querySelectorAll('.svg-decal-callout').length;
                        if (dc > 0) outerLeaks.push({ sid, dc });
                    }
                }
                for (const svg of document.querySelectorAll('#tab-2d svg')) {
                    for (const el of svg.querySelectorAll('[id]')) {
                        const id = (el.getAttribute('id') || '').trim();
                        if (id) ids.push(id);
                    }
                }
                const seen = new Set();
                const dups = [];
                for (const id of ids) {
                    if (seen.has(id)) dups.push(id);
                    else seen.add(id);
                }
                const warn181 = document.querySelectorAll(
                    '#pdf2d-step-1-1 [data-internal-decal-warning="181"], #pdf2d-step-1-1 .svg-decal-callout.is-internal-warning'
                ).length;
                return { skeletons, hydrated: sheets.length, pairs, outerLeaks, dups, warn181 };
            }""",
            list(R8_DECAL_OUTER_STEPS_12),
        )
        assert audit["skeletons"] == 0 and audit["hydrated"] == 96
        assert len(audit["pairs"]) == 508 and {(a, b) for a, b in audit["pairs"]} == gt["kit_508_pairs"], (
            f"[R8-P06] Expected exact 508 unique (step, part) callouts, got {len(audit['pairs'])}"
        )
        assert audit["warn181"] >= 1, "[R8-P06] Missing #181 warning on 1-1 in Dark × batch_end"
        assert audit["outerLeaks"] == [], f"[R8-P06] Outer decal leaks in batch_end: {audit['outerLeaks']}"
        assert audit["dups"] == [], f"[R8-P06] Duplicate SVG IDs: {audit['dups'][:8]}"
        open_step_in_2d_manual(page, "1-1")
        assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-1-1 .diagram-2d-box svg", max_luminance=0.25)
    finally:
        set_decal_mode_2d(page, "step")
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p07_3d_to_2d_decal_sync_and_dz03_master_pass_jump_with_new_cad(
    page: Page, base_url: str
) -> None:
    try:
        # 1. Switch decalMode in Xưởng 3D -> verify Sách 2D 3-12 CAD updates immediately
        set_decal_mode_3d(page, "none")
        info_none = inspect_r8_rendered_2d_svg(page, "3-12")
        assert info_none["decalCalloutCount"] == 0

        set_decal_mode_3d(page, "step")
        info_step = inspect_r8_rendered_2d_svg(page, "3-12")
        assert info_step["decalCalloutCount"] >= 1
        assert_clean_svg_chrome_and_no_legacy(info_step, "3-12-synced")

        # 2. Switch to batch_end, tick DZ-03 and jump directly to 3D decal_pass
        panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
        zchk = panel.locator('[data-decal-zone-check="DZ-03"]').first
        set_control_checked(zchk, True)
        jump = panel.locator('[data-jump-3d-zone="DZ-03"]').first
        jump.scroll_into_view_if_needed()
        jump.click()
        wait_raf_frames(page, 3)

        st = call_studio_debug(page, "getState")
        assert st.get("stageMode") == "decal_pass"
        assert st.get("activeDecalZone") == "DZ-03"
        assert "DZ-03" in (st.get("decalZonesDone") or [])
    finally:
        switch_main_tab(page, "2d")
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p08_mobile_390x844_times_dark_theme_times_orig_ref_modal_on_12_3(
    mobile_page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    try:
        set_theme(mobile_page, "dark")
        open_step_in_2d_manual(mobile_page, "12-3")
        metrics = mobile_page.evaluate(
            """() => {
                const sh = document.getElementById('pdf2d-step-12-3');
                if (sh) sh.scrollIntoView({ block: 'start', behavior: 'instant' });
                const svg = document.querySelector('#pdf2d-step-12-3 .diagram-2d-box svg');
                const r = svg ? svg.getBoundingClientRect() : null;
                return {
                    top: r ? r.top : 9999,
                    scrollWidth: document.documentElement.scrollWidth,
                };
            }"""
        )
        assert metrics["top"] < 430.0, f"[R8-P08] Mobile 12-3 SVG pushed below fold: top={metrics['top']}"
        assert metrics["scrollWidth"] <= 391, f"[R8-P08] Mobile overflow: {metrics['scrollWidth']}"
        assert_svg_has_no_hardcoded_white_bg(mobile_page, "#pdf2d-step-12-3 .diagram-2d-box svg", max_luminance=0.25)
        verify_multipage_orig_ref_step(mobile_page, kit_data, "12-3", "sec12_03", "sec12_03b")
    finally:
        set_theme(mobile_page, "light")
    assert get_console_errors(mobile_page) == []
    assert get_page_errors(mobile_page) == []


@pytest.mark.tier3
def test_t3_r8_p09_sach2d_part_tray_checklist_and_step_done_reload_with_cad_pack(
    page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    checked_steps = ("1-1", "3-12", "10-2")
    for sid in checked_steps:
        sheet = open_step_in_2d_manual(page, sid)
        tray_chk = sheet.locator('.step2d-part-tray input[type="checkbox"]').first
        if tray_chk.count() > 0:
            set_control_checked(tray_chk, True)
        done_chk = sheet.locator(f'[data-book-step-done="{sid}"]').first
        set_control_checked(done_chk, True)

    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"3\s*/\s*96"))
    saved = read_kit_local_storage(page, DEFAULT_KIT_ID)
    assert set(checked_steps).issubset(set(saved.get("completedSteps") or []))

    # Full page reload -> persistence + bespoke CAD re-hydration intact!
    page.reload(wait_until="domcontentloaded")
    wait_any_kit_workshop_ready(page, expected_kit_id=DEFAULT_KIT_ID)
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"3\s*/\s*96"))
    for sid in checked_steps:
        info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(info, f"{sid}-reload")
        assert compute_dom_to_bundle_path_binding_ratio(info, bundle["steps"][sid]) >= 0.80
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p10_orig_ref_corrected_runner_titles_times_kho_vi_zoom_runners_a_to_d(
    page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    open_orig_ref_modal(page, step_id="1-1")
    try:
        opts = page.evaluate(
            """() => {
                const s = document.getElementById('origRefPageSelect');
                const m = {};
                if (s) for (const o of s.options) m[o.value] = (o.textContent || '').trim();
                return m;
            }"""
        )
        assert "A1" in opts.get("runners_a", "") and "B2" in opts.get("runners_a", "")
        assert "B3" in opts.get("runners_b", "") and "D3" in opts.get("runners_b", "")
        assert "E1" in opts.get("runners_c", "") and "G2" in opts.get("runners_c", "")
    finally:
        close_orig_ref_modal(page)

    switch_main_tab(page, "runners")
    wait_raf_frames(page, 2)
    assert page.locator(".runner-insp-card[data-runner-card]").count() == 40
    assert page.locator(".runner-crop-overlay").count() == 0
    assert_zero_text_over_image(page, '.runner-insp-card[data-runner-card="A8"]')
    assert_zero_text_over_image(page, '.runner-insp-card[data-runner-card="F3"]')
    assert page.locator('.runner-insp-card[data-runner-card="PE_A47"]').count() == 1

    # Return to Sách 2D -> bespoke CAD intact
    info = inspect_r8_rendered_2d_svg(page, "3-12")
    assert_clean_svg_chrome_and_no_legacy(info, "3-12-after-runners")
    assert compute_dom_to_bundle_path_binding_ratio(info, bundle["steps"]["3-12"]) >= 0.80
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p11_beforeprint_hydrate_all_times_decal_mode_refresh_all_96_sheets(
    page: Page, base_url: str
) -> None:
    switch_main_tab(page, "2d")
    page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
    wait_raf_frames(page, 3)

    try:
        set_decal_mode_2d(page, "none")
        res_none = page.evaluate(
            """() => {
                const sheets = Array.from(document.querySelectorAll('article.pdf-sheet[data-step-id]'));
                let decals = 0, ketQua = 0;
                for (const sh of sheets) {
                    const svg = sh.querySelector('.diagram-2d-box svg');
                    if (!svg) continue;
                    decals += svg.querySelectorAll('.svg-decal-callout').length;
                    if (svg.querySelectorAll('.bp-target-backdrop').length > 0) ketQua++;
                }
                return { sheets: sheets.length, decals, ketQua };
            }"""
        )
        assert res_none["sheets"] == 96 and res_none["decals"] == 0 and res_none["ketQua"] == 0

        set_decal_mode_2d(page, "step")
        res_step = page.evaluate(
            """() => {
                const decalSteps = [];
                let ketQua = 0;
                for (const sh of document.querySelectorAll('article.pdf-sheet[data-step-id]')) {
                    const sid = sh.getAttribute('data-step-id') || '';
                    const svg = sh.querySelector('.diagram-2d-box svg');
                    if (!svg) continue;
                    if (svg.querySelectorAll('.svg-decal-callout').length > 0) decalSteps.push(sid);
                    if (svg.querySelectorAll('.bp-target-backdrop').length > 0) ketQua++;
                }
                return { decalSteps, ketQua };
            }"""
        )
        assert set(res_step["decalSteps"]) == set(R8_DECAL_STEPS_13), (
            f"[R8-P11] Refresh in step mode mismatched 13 decal steps: {sorted(res_step['decalSteps'])}"
        )
        assert res_step["ketQua"] == 0, "[R8-P11] Decal refresh regressed to legacy KẾT QUẢ fallback!"
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier3
def test_t3_r8_p12_network_500_diagrams_fallback_times_dark_theme_and_orig_ref_modal(
    page: Page, webgl_browser: Browser, base_url: str
) -> None:
    park_page_non_3d(page)
    kit_data = fetch_rx93_kit_json(base_url)
    gt = derive_rx93_kit_ground_truth(kit_data)

    hits = {"count": 0}

    def _fail_500_p12(route: Any) -> None:
        hits["count"] += 1
        route.fulfill(
            status=500, content_type="application/json", body='{"ok":false,"error":"injected_500"}'
        )

    with open_isolated_context(
        webgl_browser,
        route_pattern="**/kits/rx93-nu-verka/diagrams/bundle.json*",
        route_handler=_fail_500_p12,
    ) as (_ctx, iso_page, _c_errs, p_errs):
        iso_page.goto(f"{base_url}/kit/{DEFAULT_KIT_ID}", wait_until="domcontentloaded")
        wait_any_kit_workshop_ready(iso_page, expected_kit_id=DEFAULT_KIT_ID)
        assert hits["count"] >= 1, (
            "[R8-P12] HTTP 500 fault handler was never triggered — client did not fetch diagrams/bundle.json"
        )
        set_theme(iso_page, "dark")
        switch_main_tab(iso_page, "2d")

        svg = get_2d_step_svg(iso_page, "6-9")
        assert svg.get_attribute("viewBox") == "0 0 680 270"
        assert_svg_has_no_hardcoded_white_bg(iso_page, "#pdf2d-step-6-9 .diagram-2d-box svg", max_luminance=0.25)
        codes = iso_page.evaluate(
            """() => Array.from(
                document.querySelectorAll('#pdf2d-step-6-9 .diagram-2d-box svg g.bp-callout[data-part-code]')
            ).map(g => (g.getAttribute('data-part-code') || '').trim())"""
        )
        assert len(codes) == len(gt["step_part_codes"]["6-9"]) and set(codes) == set(gt["step_part_codes"]["6-9"])

        verify_multipage_orig_ref_step(iso_page, kit_data, "6-9", "sec6_06_09", "sec6_10_12")
        assert p_errs == [], f"[R8-P12] Uncaught JS pageerror during 500 fallback + Dark + origRefModal: {p_errs}"
