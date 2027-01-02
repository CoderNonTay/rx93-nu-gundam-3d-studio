"""
Tier 4 — Round 8 Real-World End-User Builder Journeys (`journey01..journey06`, 6 explicit
multi-step end-to-end workflows, @pytest.mark.tier4, zero parametrize, zero skips/xfails).

Simulates complete Gunpla builder sessions across Section 1 Head (`1-1..1-3`), Fortune Meow
GK Shoulder (`3-12..3-16`), Bell-Bottom Leg & Full-Body Combine (`5-7..5-14`), Weapons /
Shield / 12 Fin Funnels / Action Base (`6-9, 10-2, 11-5, 12-1, 12-3`), Light -> Graphite Dark
-> Master Decal Pass (`DZ-01..DZ-10`) -> 3D Jump -> `beforeprint`, and Multi-Kit Hangar +
Mobile `390×844` above-the-fold journeys.
"""

from __future__ import annotations

import math
import re
import xml.etree.ElementTree as ET

import pytest
from playwright.sync_api import Page, expect

from helpers import (
    DEFAULT_KIT_ID,
    KIT2_ID,
    MASTER_DECAL_ZONE_IDS,
    assert_no_glaring_white_in_dark_mode,
    assert_svg_has_no_hardcoded_white_bg,
    call_studio_debug,
    close_orig_ref_modal,
    close_zoom_modal,
    enter_kit_from_hangar,
    get_console_errors,
    get_page_errors,
    open_decal_master_panel_2d,
    open_hangar_catalog,
    open_orig_ref_modal,
    open_step_in_2d_manual,
    park_page_non_3d,
    set_control_checked,
    set_decal_mode_2d,
    set_theme,
    switch_main_tab,
    wait_raf_frames,
)
from test_tier1_r7_fidelity import derive_rx93_kit_ground_truth, fetch_rx93_kit_json
from test_tier1_r8_2d_ai3d import (
    R8_LEGACY_BLANK_RECT_SIGS,
    SVG_ZOOM_MODAL_SVG_SEL,
    assert_clean_svg_chrome_and_no_legacy,
    audit_bundle_step_cad_richness,
    compute_dom_to_bundle_path_binding_ratio,
    extract_decal_target_anchor,
    fetch_rx93_diagram_bundle,
    inspect_r8_rendered_2d_svg,
    open_svg_2d_zoom_modal,
    switch_kit_any_via_switcher,
    verify_multipage_orig_ref_step,
    wait_any_kit_workshop_ready,
)

pytestmark = pytest.mark.tier4


@pytest.mark.tier4
def test_t4_r8_journey01_head_assembly_1_1_to_1_3_cad_181_180_and_scan_verification(
    page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    gt = derive_rx93_kit_ground_truth(kit_data)
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]

    # Step 1-1: Verify 6 distinct CAD parts + #181 trap in batch_end + complete step
    try:
        set_decal_mode_2d(page, "batch_end")
        info_11 = inspect_r8_rendered_2d_svg(page, "1-1")
        assert_clean_svg_chrome_and_no_legacy(info_11, "1-1")
        assert set(info_11["codes"]) == set(gt["step_part_codes"]["1-1"])
        assert info_11["distinctDomFilledSilhouettes"] >= 5
        assert page.locator(
            '#pdf2d-step-1-1 [data-internal-decal-warning="181"], '
            '#pdf2d-step-1-1 .svg-decal-callout.is-internal-warning'
        ).count() >= 1
        set_control_checked(page.locator('#pdf2d-step-1-1 [data-book-step-done="1-1"]').first, True)
    finally:
        set_decal_mode_2d(page, "step")

    # Step 1-2: Verify Bay ② skull cutaway (0 blank rects) + complete step
    info_12 = inspect_r8_rendered_2d_svg(page, "1-2")
    assert_clean_svg_chrome_and_no_legacy(info_12, "1-2")
    assert set(info_12["codes"]) == set(gt["step_part_codes"]["1-2"])
    for sig in R8_LEGACY_BLANK_RECT_SIGS:
        assert sig not in info_12["rawXml"]
    assert info_12["bay2Shapes"] >= 4
    set_control_checked(page.locator('#pdf2d-step-1-2 [data-book-step-done="1-2"]').first, True)

    # Step 1-3: Verify V-Fin + #179/#180 rear-head inset separation + cross-check sec1.webp + complete
    info_13 = inspect_r8_rendered_2d_svg(page, "1-3")
    assert_clean_svg_chrome_and_no_legacy(info_13, "1-3")
    assert set(info_13["codes"]) == {"G1(26)", "A2(5)", "A1(9)"}
    d179 = next(d for d in info_13["decalGroups"] if "179" in (d["ids"] + d["text"]))
    d180 = next(d for d in info_13["decalGroups"] if "180" in (d["ids"] + d["text"]))
    p179 = extract_decal_target_anchor(d179)
    p180 = extract_decal_target_anchor(d180)
    assert math.hypot(p180[0] - p179[0], p180[1] - p179[1]) >= 18.0

    open_orig_ref_modal(page, step_id="1-3")
    try:
        assert page.locator("#origRefPageSelect").first.input_value() == "sec1"
    finally:
        close_orig_ref_modal(page)
    set_control_checked(page.locator('#pdf2d-step-1-3 [data-book-step-done="1-3"]').first, True)
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"3\s*/\s*96"))

    # Reload and confirm 3/96 progress + bespoke CAD persisted cleanly
    page.reload(wait_until="domcontentloaded")
    wait_any_kit_workshop_ready(page, expected_kit_id=DEFAULT_KIT_ID)
    expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"3\s*/\s*96"))
    reloaded_13 = inspect_r8_rendered_2d_svg(page, "1-3")
    assert_clean_svg_chrome_and_no_legacy(reloaded_13, "1-3-reloaded")
    assert compute_dom_to_bundle_path_binding_ratio(reloaded_13, bundle["steps"]["1-3"]) >= 0.80
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier4
def test_t4_r8_journey02_fortune_meow_shoulder_3_12_to_3_16_cad_zoom_and_scan_crosscheck(
    page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    gt = derive_rx93_kit_ground_truth(kit_data)
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]

    try:
        # 1. Inspect 3-12 12-part GK shoulder CAD + G2(7) pin size + Zoom modal Light<->Dark
        audit_312 = audit_bundle_step_cad_richness(bundle["steps"]["3-12"], gt["step_map"]["3-12"])
        sils = audit_312["silhouettes"]
        assert sils["G2(7)"]["area"] < 0.70 * max(sils["A6(11)"]["area"], sils["A5(10)"]["area"])

        info_312 = inspect_r8_rendered_2d_svg(page, "3-12")
        assert_clean_svg_chrome_and_no_legacy(info_312, "3-12")
        assert len(info_312["codes"]) == 12

        set_theme(page, "dark")
        open_svg_2d_zoom_modal(page, "3-12")
        try:
            assert_svg_has_no_hardcoded_white_bg(page, SVG_ZOOM_MODAL_SVG_SEL, max_luminance=0.25)
            z_info = inspect_r8_rendered_2d_svg(page, "3-12", auto_open=False, svg_selector=SVG_ZOOM_MODAL_SVG_SEL)
            assert_clean_svg_chrome_and_no_legacy(z_info, "3-12-zoom-dark")
        finally:
            close_zoom_modal(page, "svg2DZoomModal")
            set_theme(page, "light")

        # 2. Cross-check original manual scan sec3_12_15
        open_orig_ref_modal(page, step_id="3-12")
        try:
            assert page.locator("#origRefPageSelect").first.input_value() == "sec3_12_15"
        finally:
            close_orig_ref_modal(page)

        # 3. Walk 3-12 -> 3-13 -> 3-14 -> 3-15 (pure combine) -> 3-16 (collar shroud) & tick all 5 done
        for sid in ("3-12", "3-13", "3-14", "3-15", "3-16"):
            sheet = open_step_in_2d_manual(page, sid)
            info = inspect_r8_rendered_2d_svg(page, sid, auto_open=False)
            assert_clean_svg_chrome_and_no_legacy(info, sid)
            assert set(info["codes"]) == set(gt["step_part_codes"][sid])
            if sid == "3-15":
                assert info["calloutCount"] == 0 and info["markerArrowCount"] >= 1
            first_tray_chk = sheet.locator('.step2d-part-tray input[type="checkbox"]').first
            if first_tray_chk.count() > 0:
                set_control_checked(first_tray_chk, True)
            set_control_checked(sheet.locator(f'[data-book-step-done="{sid}"]').first, True)

        expect(page.locator("#kpiDoneSteps")).to_contain_text(re.compile(r"5\s*/\s*96"))
    finally:
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier4
def test_t4_r8_journey03_bell_bottom_leg_5_7_to_5_14_calf_host_decals_and_ms_combine(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]

    try:
        # 5-7: Calf host frame + distinct B1/B2 plates + #61-78 decals
        audit_57 = audit_bundle_step_cad_richness(bundle["steps"]["5-7"], gt["step_map"]["5-7"])
        assert len(bundle["steps"]["5-7"].get("hosts") or []) >= 1
        assert audit_57["uniqueFullCount"] >= 5
        set_decal_mode_2d(page, "step")
        info_57 = inspect_r8_rendered_2d_svg(page, "5-7")
        assert_clean_svg_chrome_and_no_legacy(info_57, "5-7")
        assert info_57["decalCalloutCount"] >= 1

        open_orig_ref_modal(page, step_id="5-7")
        try:
            assert page.locator("#origRefPageSelect").first.input_value() == "sec5_06_08"
        finally:
            close_orig_ref_modal(page)

        # 5-8 & 5-9: Shin Psycho-Frame decals across step -> none -> batch_end
        info_58 = inspect_r8_rendered_2d_svg(page, "5-8")
        assert_clean_svg_chrome_and_no_legacy(info_58, "5-8")
        assert set(info_58["codes"]) == set(gt["step_part_codes"]["5-8"])

        info_59_step = inspect_r8_rendered_2d_svg(page, "5-9")
        assert_clean_svg_chrome_and_no_legacy(info_59_step, "5-9")
        assert info_59_step["decalCalloutCount"] >= 1
        set_decal_mode_2d(page, "none")
        assert inspect_r8_rendered_2d_svg(page, "5-9", auto_open=False)["decalCalloutCount"] == 0
        set_decal_mode_2d(page, "batch_end")
        assert inspect_r8_rendered_2d_svg(page, "5-9", auto_open=False)["decalCalloutCount"] == 0
        set_decal_mode_2d(page, "step")

        # 5-14: Full-MS pure combine docking blueprint + sec5_13_14 scan
        info_514 = inspect_r8_rendered_2d_svg(page, "5-14")
        assert_clean_svg_chrome_and_no_legacy(info_514, "5-14")
        assert info_514["calloutCount"] == 0 and info_514["markerArrowCount"] >= 1
        open_orig_ref_modal(page, step_id="5-14")
        try:
            assert page.locator("#origRefPageSelect").first.input_value() == "sec5_13_14"
        finally:
            close_orig_ref_modal(page)
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier4
def test_t4_r8_journey04_shield_10_2_12_fin_funnels_11_5_and_full_loadout_12_1_to_12_3(
    page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    gt = derive_rx93_kit_ground_truth(kit_data)
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]

    # 1. Step 6-9 dual-page scan verification (sec6_06_09 & sec6_10_12)
    info_69 = inspect_r8_rendered_2d_svg(page, "6-9")
    assert_clean_svg_chrome_and_no_legacy(info_69, "6-9")
    verify_multipage_orig_ref_step(page, kit_data, "6-9", "sec6_06_09", "sec6_10_12")

    # 2. Step 10-2 8-part distinct shield anti-cloning
    audit_102 = audit_bundle_step_cad_richness(bundle["steps"]["10-2"], gt["step_map"]["10-2"])
    assert audit_102["uniqueFullCount"] >= 6
    info_102 = inspect_r8_rendered_2d_svg(page, "10-2")
    assert_clean_svg_chrome_and_no_legacy(info_102, "10-2")
    assert info_102["distinctDomFilledSilhouettes"] >= 6

    # 3. Step 11-5 tall cathedral Fin Funnel blades + corrected Sec 11 #origRefModal titles
    info_115 = inspect_r8_rendered_2d_svg(page, "11-5")
    assert_clean_svg_chrome_and_no_legacy(info_115, "11-5")
    open_orig_ref_modal(page, step_id="11-5")
    try:
        opts = page.evaluate(
            """() => {
                const s = document.getElementById('origRefPageSelect');
                const m = {};
                if (s) for (const o of s.options) m[o.value] = (o.textContent || '').trim();
                return m;
            }"""
        )
        assert "đế sạc" in opts.get("sec11_01_03", "").lower()
        assert "đế sạc" in opts.get("sec11_04_06", "").lower()
    finally:
        close_orig_ref_modal(page)

    # 4. Step 12-1 13-part Action Base (0 BASE phantom callouts) & 12-3 F3 flight rods + dual-page scan
    info_121 = inspect_r8_rendered_2d_svg(page, "12-1")
    assert_clean_svg_chrome_and_no_legacy(info_121, "12-1")
    assert len(info_121["codes"]) == 13 and not any(c.startswith("BASE") for c in info_121["codes"])

    info_123 = inspect_r8_rendered_2d_svg(page, "12-3")
    assert_clean_svg_chrome_and_no_legacy(info_123, "12-3")
    assert {"F3(1)", "F3(2)", "F3(3)", "G4(4)"} == set(info_123["codes"])
    verify_multipage_orig_ref_step(page, kit_data, "12-3", "sec12_03", "sec12_03b")

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier4
def test_t4_r8_journey05_light_to_dark_zoom_batch_end_decal_master_pass_and_print_all(
    page: Page, base_url: str
) -> None:
    try:
        # 1. Start Light on 3-12 -> switch Dark -> inspect Zoom Modal
        set_theme(page, "light")
        info_light = inspect_r8_rendered_2d_svg(page, "3-12")
        assert_clean_svg_chrome_and_no_legacy(info_light, "3-12-light")

        set_theme(page, "dark")
        assert_svg_has_no_hardcoded_white_bg(page, "#pdf2d-step-3-12 .diagram-2d-box svg", max_luminance=0.25)
        open_svg_2d_zoom_modal(page, "3-12")
        try:
            assert_no_glaring_white_in_dark_mode(page, ["#svg2DZoomModal"], max_luminance=0.25)
        finally:
            close_zoom_modal(page, "svg2DZoomModal")

        # 2. Switch to batch_end -> verify all 10 Master Decal CAD zone cards -> tick DZ-01 & DZ-10 -> jump DZ-10 to 3D
        panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
        for zid in MASTER_DECAL_ZONE_IDS:
            assert panel.locator(f'[data-decal-zone-card="{zid}"] svg:not(.ic)').count() == 1
        set_control_checked(panel.locator('[data-decal-zone-check="DZ-01"]').first, True)
        set_control_checked(panel.locator('[data-decal-zone-check="DZ-10"]').first, True)

        jump = panel.locator('[data-jump-3d-zone="DZ-10"]').first
        jump.scroll_into_view_if_needed()
        jump.click()
        wait_raf_frames(page, 3)
        st = call_studio_debug(page, "getState")
        assert st.get("stageMode") == "decal_pass" and st.get("activeDecalZone") == "DZ-10"

        # 3. Return to Sách 2D -> fire beforeprint -> confirm all 96 hydrated with 0 duplicate IDs
        switch_main_tab(page, "2d")
        page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
        wait_raf_frames(page, 3)
        print_audit = page.evaluate(
            """() => {
                const skeletons = document.querySelectorAll('article.pdf-sheet .pdf-sheet-skeleton').length;
                const hydrated = document.querySelectorAll('article.pdf-sheet[data-step-id] .diagram-2d-box svg').length;
                const seen = new Set();
                const dups = [];
                for (const svg of document.querySelectorAll('#tab-2d svg')) {
                    for (const el of svg.querySelectorAll('[id]')) {
                        const id = (el.getAttribute('id') || '').trim();
                        if (!id) continue;
                        if (seen.has(id)) dups.push(id);
                        else seen.add(id);
                    }
                }
                return { skeletons, hydrated, dups };
            }"""
        )
        assert print_audit["skeletons"] == 0 and print_audit["hydrated"] == 96
        assert print_audit["dups"] == [], f"[R8-J05] Duplicate SVG IDs after beforeprint: {print_audit['dups'][:10]}"
    finally:
        set_decal_mode_2d(page, "step")
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier4
def test_t4_r8_journey06_multikit_hangar_rx93_cad_rx78_koto_return_and_mobile_fold(
    page: Page, mobile_page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]

    # 1. Start from Hangar `/` -> enter RX-93 -> confirm bespoke CAD loaded
    try:
        open_hangar_catalog(page, base_url)
        enter_kit_from_hangar(page, DEFAULT_KIT_ID)
        info_rx93 = inspect_r8_rendered_2d_svg(page, "1-1")
        assert_clean_svg_chrome_and_no_legacy(info_rx93, "1-1-hangar")
        assert compute_dom_to_bundle_path_binding_ratio(info_rx93, bundle["steps"]["1-1"]) >= 0.80

        # 2. Switch to RX-78 & Kotobukiya -> confirm zero bleed & valid SVGs
        for other_id in (KIT2_ID, "koto-fa001-stylet-xf3"):
            switch_kit_any_via_switcher(page, other_id)
            switch_main_tab(page, "2d")
            wait_raf_frames(page, 2)
            raw = page.evaluate(
                """() => {
                    const svg = document.querySelector('#pdf2d-step-1-1 .diagram-2d-box svg, article.pdf-sheet .diagram-2d-box svg');
                    return svg ? svg.outerHTML : '';
                }"""
            )
            assert raw and "#181" not in raw and "A6(11)" not in raw
            ET.fromstring(raw)

        # 3. Switch back to RX-93 -> confirm bespoke CAD intact
        switch_kit_any_via_switcher(page, DEFAULT_KIT_ID)
        info_ret = inspect_r8_rendered_2d_svg(page, "10-2")
        assert_clean_svg_chrome_and_no_legacy(info_ret, "10-2-return")
        assert compute_dom_to_bundle_path_binding_ratio(info_ret, bundle["steps"]["10-2"]) >= 0.80
    finally:
        if f"/kit/{DEFAULT_KIT_ID}" not in page.url:
            page.goto(f"{base_url}/kit/{DEFAULT_KIT_ID}", wait_until="domcontentloaded")
            wait_any_kit_workshop_ready(page, expected_kit_id=DEFAULT_KIT_ID)

    # 4. Park desktop page before checking Mobile `390x844` above-the-fold (y < 430px, scrollWidth <= 391)
    park_page_non_3d(page)
    switch_main_tab(mobile_page, "2d")
    for sid in ("1-1", "3-12"):
        open_step_in_2d_manual(mobile_page, sid)
        m = mobile_page.evaluate(
            """(s) => {
                const sh = document.getElementById(`pdf2d-step-${s}`);
                if (sh) sh.scrollIntoView({ block: 'start', behavior: 'instant' });
                const svg = document.querySelector(`#pdf2d-step-${s} .diagram-2d-box svg`);
                const r = svg ? svg.getBoundingClientRect() : null;
                return { top: r ? r.top : 9999, scrollWidth: document.documentElement.scrollWidth };
            }""",
            sid,
        )
        assert m["top"] < 430.0, f"[R8-J06 MOBILE] {sid} SVG top={m['top']:.1f} >= 430px"
        assert m["scrollWidth"] <= 391

    assert get_console_errors(page) == []
    assert get_page_errors(page) == []
    assert get_console_errors(mobile_page) == []
    assert get_page_errors(mobile_page) == []
