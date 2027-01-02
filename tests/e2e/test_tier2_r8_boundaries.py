"""
Tier 2 — Round 8 Boundary, Negative, Size-Budget, Dual-Theme, Multi-Kit & AI-3D CLI
Hardening Verification (32 explicit tests: b01..b25 2D CAD/HTTP/Theme/Mobile/Multi-Kit +
b26..b32 AI-3D/Blender/Pilot negative validators; zero parametrize, zero skips/xfails).
"""

from __future__ import annotations

import json
import math
import os
import random
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

import pytest
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import Browser, Page, expect

from helpers import (
    DEFAULT_KIT_ID,
    KIT2_ID,
    MASTER_DECAL_ZONE_IDS,
    assert_no_glaring_white_in_dark_mode,
    assert_svg_has_no_hardcoded_white_bg,
    close_orig_ref_modal,
    close_zoom_modal,
    contrast_ratio,
    decompress_body,
    get_2d_step_svg,
    get_console_errors,
    get_effective_bg_rgb,
    get_page_errors,
    http_fetch,
    open_decal_master_panel_2d,
    open_orig_ref_modal,
    open_step_in_2d_manual,
    park_page_non_3d,
    parse_css_color_rgb,
    relative_luminance,
    set_decal_mode_2d,
    set_theme,
    switch_main_tab,
    wait_raf_frames,
    wait_workshop_ready,
)
from test_tier1_r7_fidelity import (
    derive_rx93_kit_ground_truth,
    fetch_rx93_kit_json,
)
from test_tier1_r8_2d_ai3d import (
    BLENDER_NORMALIZE_SCRIPT,
    BUN_BIN,
    FORBIDDEN_2D_HARDCODED_LIGHT_HEXES,
    GENERATE_3D_AI_SCRIPT,
    MANUAL2D_SRC_PATH,
    NON_RX93_KIT_IDS_4,
    PILOT_DELIVERABLES,
    PILOT_DIR,
    PILOT_HEAD_PNG,
    PILOT_HEAD_REF,
    PILOT_NORM_DIR,
    PILOT_OPT_DIR,
    PILOT_RAW_DIR,
    PILOT_SHOULDER_PNG,
    R8_DECAL_OUTER_STEPS_12,
    R8_DECAL_STEPS_13,
    R8_DENSEST_FIVE_STEPS,
    R8_LEGACY_BLANK_RECT_SIGS,
    R8_PURE_COMBINE_STEPS_6,
    R8_SPLIT_QTY_PARTS_5,
    R8_ZERO_PART_SUBSTEP_BAYS_22,
    SVG_ZOOM_MODAL_SVG_SEL,
    _python_cli_bin,
    _snapshot_tmp_blender_entries,
    assert_clean_svg_chrome_and_no_legacy,
    assert_no_secrets_in_output,
    audit_bundle_step_cad_richness,
    build_synthetic_test_glb,
    collect_r8_2d_svg_semantic_overlaps,
    compute_dom_to_bundle_path_binding_ratio,
    extract_decal_target_anchor,
    fetch_kit_json_by_id,
    fetch_rx93_diagram_bundle,
    inspect_r8_rendered_2d_svg,
    is_ai3d_pilot_strict_mode,
    normalize_points_fingerprint,
    open_isolated_context,
    open_svg_2d_zoom_modal,
    parse_svg_path_points,
    run_sanitized_subprocess,
    validate_pilot_glb_file,
    validate_pilot_studio_png,
    wait_any_kit_workshop_ready,
)

pytestmark = pytest.mark.tier2


def _strip_svg_uids_for_uniqueness(xml_str: str) -> str:
    """
    Strip per-instance `uid` suffixes, `<defs>`, `<text>...</text>` labels/step titles,
    `aria-label`, and semantic data attributes so identical cloned vector scenes differing
    only by step text or part-code metadata collapse to the exact same normalized string.
    """
    s = re.sub(r"<defs\b[^>]*>.*?</defs>", "", xml_str, flags=re.IGNORECASE | re.DOTALL)
    s = re.sub(r"<text\b[^>]*>.*?</text>", "", s, flags=re.IGNORECASE | re.DOTALL)
    s = re.sub(
        r'\b(?:aria-label|data-(?:part-code|decal-ids|decal-step|geo-code|step-id))=(?:"[^"]*"|\'[^\']*\')',
        "",
        s,
    )
    s = re.sub(
        r'\b(?:id|clip-path|mask|filter|marker-end|marker-start|fill)="[^"]*url\(#[^)]+\)[^"]*"',
        "REF",
        s,
    )
    s = re.sub(r'\bid="[^"]+"', 'id="UID"', s)
    s = re.sub(r"url\(#[^)]+\)", "url(#UID)", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


# ===========================================================================
# 2D CAD, Budget, HTTP Negative, Dual-Theme, Mobile & Multi-Kit Boundaries (b01..b25)
# ===========================================================================

@pytest.mark.tier2
def test_t2_r8_b01_bundle_js_minified_manual2d_and_diagrams_gzip_size_budgets(
    base_url: str, tmp_path: Path
) -> None:
    # 1. Live HTTP /bundle.js < 1.8 MB with 0 embedded base64 images
    st, hdrs, raw = http_fetch(base_url, "/bundle.js")
    assert st == 200
    bundle_body = decompress_body(hdrs, raw)
    assert 50_000 < len(bundle_body) < 1_800_000, (
        f"[R8-B01] /bundle.js size {len(bundle_body)} B outside (50 KB, 1.8 MB)"
    )
    assert b"data:image/" not in bundle_body, "[R8-B01] /bundle.js contains embedded data:image/"

    # 2. Zero-write stdout-only `bun build src/manual2d.js --minify` < 246,238 B
    bun_cmd = [BUN_BIN, "build", MANUAL2D_SRC_PATH, "--minify"]
    res = run_sanitized_subprocess(bun_cmd, tmp_path, timeout=45.0)
    assert res.returncode == 0, f"[R8-B01] bun build manual2d.js --minify failed: {res.stderr}"
    minified_bytes = res.stdout.encode("utf-8")
    assert 10_000 < len(minified_bytes) < 246_238, (
        f"[R8-B01] Minified src/manual2d.js size {len(minified_bytes)} B exceeds 246,238 B budget"
    )
    assert b"data:image/" not in minified_bytes, "[R8-B01] manual2d.js contains embedded data:image/"

    # 3. External diagrams/bundle.json gzip wire budget < 450 KB & ratio < 0.45
    diag = fetch_rx93_diagram_bundle(base_url, force_gzip=True)
    assert "gzip" in diag["headers"].get("content-encoding", "").lower()
    raw_len = len(diag["rawBytes"])
    dec_len = len(diag["decompressedBytes"])
    assert raw_len < 450_000, f"[R8-B01] Gzipped bundle.json {raw_len} B >= 450,000 B"
    assert raw_len < dec_len * 0.45, f"[R8-B01] Gzip ratio {raw_len / max(1, dec_len):.3f} >= 0.45"


@pytest.mark.tier2
def test_t2_r8_b02_densest_five_steps_zero_overlap_across_all_three_decal_modes(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    try:
        for mode in ("step", "none", "batch_end"):
            set_decal_mode_2d(page, mode)
            for sid, exp_n in R8_DENSEST_FIVE_STEPS:
                svg_info = inspect_r8_rendered_2d_svg(page, sid)
                assert_clean_svg_chrome_and_no_legacy(svg_info, f"{sid}@{mode}")
                assert len(svg_info["codes"]) == exp_n, (
                    f"[R8-B02] {sid}@{mode} expected {exp_n} callouts, got {len(svg_info['codes'])}"
                )
                assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b03_all_five_split_quantity_parts_emitted_once_without_callout_duplication(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]

    checked_steps: Set[str] = set()
    for sid, part_code in R8_SPLIT_QTY_PARTS_5:
        b_parts = [p for p in bundle["steps"][sid]["parts"] if p["code"] == part_code]
        assert len(b_parts) == 1, f"[R8-B03] bundle.json {sid} split part {part_code} count={len(b_parts)} != 1"
        if sid not in checked_steps:
            checked_steps.add(sid)
            svg_info = inspect_r8_rendered_2d_svg(page, sid)
            assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
            assert len(svg_info["codes"]) == len(set(svg_info["codes"])), (
                f"[R8-B03] Duplicate [data-part-code] pill on step {sid}: {svg_info['codes']}"
            )
            assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
        count_in_dom = page.locator(
            f'#pdf2d-step-{sid} .diagram-2d-box svg g.bp-callout[data-part-code="{part_code}"]'
        ).count()
        assert count_in_dom == 1, (
            f"[R8-B03] Split-qty part {part_code} on {sid} rendered {count_in_dom} times (expected exact 1)"
        )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b04_all_six_pure_combine_steps_distinct_docking_cad_zero_callouts(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]

    scene_sigs: Set[str] = set()
    for sid in R8_PURE_COMBINE_STEPS_6:
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == 0
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert svg_info["calloutCount"] == 0, f"[R8-B04] Pure combine {sid} emitted phantom callouts"
        assert svg_info["markerArrowCount"] >= 1
        assert svg_info["artworkPrimitiveCount"] >= 4
        # Strip step-ID text and UIDs so scenes must differ in actual vector geometry, not just title!
        geom_sig = "|".join(
            sorted(
                str(normalize_points_fingerprint(parse_svg_path_points(d), grid=0.05))
                for d in svg_info["artworkPaths"]
                if len(parse_svg_path_points(d)) >= 3
            )
        )
        assert geom_sig, f"[R8-B04] Pure combine {sid} has no multi-vertex CAD path geometry"
        scene_sigs.add(geom_sig)

    assert len(scene_sigs) == 6, (
        f"[R8-B04 ANTI-CLONE] Expected 6/6 distinct combine CAD geometries across {R8_PURE_COMBINE_STEPS_6}, "
        f"got {len(scene_sigs)}"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b05_all_twenty_two_zero_part_substep_bays_zero_blank_rectangles(
    page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    switch_main_tab(page, "2d")
    page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
    wait_raf_frames(page, 3)

    bays_by_step: Dict[str, List[int]] = {}
    for sid, zero_order in R8_ZERO_PART_SUBSTEP_BAYS_22:
        bays_by_step.setdefault(sid, []).append(zero_order)

    for sid, zero_orders in sorted(bays_by_step.items()):
        svg_info = inspect_r8_rendered_2d_svg(page, sid, auto_open=False, check_overlaps=False)
        for bad_sig in R8_LEGACY_BLANK_RECT_SIGS:
            assert bad_sig not in svg_info["rawXml"], (
                f"[R8-B05] Step {sid} (empty sub-step bay) contains legacy blank-rect signature {bad_sig!r}"
            )
        assert svg_info["legacyTargetBackdropCount"] == 0, f"[R8-B05] Step {sid} has legacy KẾT QUẢ box"
        assert svg_info["artworkPrimitiveCount"] >= 4, (
            f"[R8-B05] Step {sid} lacks positive CAD artwork ({svg_info['artworkPrimitiveCount']} primitives)"
        )

        step_def = bundle["steps"][sid]
        bays = step_def.get("bays") or []
        assert len(bays) >= 1, f"[R8-B05] bundle.json step {sid} missing bays[] metadata"
        for zero_order in zero_orders:
            bay_obj = next(
                (b for b in bays if isinstance(b, dict) and b.get("order") == zero_order),
                bays[zero_order - 1] if 1 <= zero_order <= len(bays) else None,
            )
            assert isinstance(bay_obj, dict) and float(bay_obj.get("w", 0)) > 10.0, (
                f"[R8-B05] bundle.json step {sid} missing bay order={zero_order}: {bays}"
            )
            bx0 = float(bay_obj["x"])
            bx1 = bx0 + float(bay_obj["w"])
            bay_prim_count = int(
                page.evaluate(
                    """([s, xMin, xMax]) => {
                        const svg = document.querySelector(`#pdf2d-step-${s} .diagram-2d-box svg`);
                        if (!svg) return 0;
                        const isChrome = (el) => Boolean(
                            el.closest('defs')
                            || el.closest('.bp-crosshairs')
                            || el.closest('g.bp-callout')
                            || el.closest('g.bp-bay-header')
                            || el.closest('g.bp-module-tag')
                            || el.closest('.svg-decal-callout')
                            || el.closest('g.bp-inset')
                            || el.closest('g.bp-sym-pe')
                            || el.closest('g.bp-sym-mirror')
                            || el.closest('g.bp-sym-fit')
                            || el.closest('g.bp-mate-arrow')
                        );
                        let count = 0;
                        for (const el of svg.querySelectorAll('path, polygon, polyline, line, rect, circle, ellipse')) {
                            if (isChrome(el)) continue;
                            const tag = el.tagName.toLowerCase();
                            if (tag === 'line' && (el.getAttribute('stroke-dasharray') || '').trim() !== '') continue;
                            if (tag === 'rect') {
                                const y = parseFloat(el.getAttribute('y') || '0');
                                const w = parseFloat(el.getAttribute('width') || '0');
                                const h = parseFloat(el.getAttribute('height') || '0');
                                if (w >= 650 && h >= 240) continue;
                                if (y < 36 && h <= 36 && w >= 400) continue;
                            }
                            try {
                                const bb = el.getBBox();
                                if (!(bb.width > 1.0 && bb.height > 1.0) || bb.y < 38) continue;
                                const cx = bb.x + bb.width * 0.5;
                                if (cx >= (xMin + 2.0) && cx <= (xMax - 2.0)) {
                                    count++;
                                }
                            } catch (_) {
                                continue;
                            }
                        }
                        return count;
                    }""",
                    [sid, bx0, bx1],
                )
            )
            assert bay_prim_count >= 2, (
                f"[R8-B05] Step {sid} zero-part sub-step bay #{zero_order} (x=[{bx0:.1f}, {bx1:.1f}]) "
                f"has only {bay_prim_count} CAD artwork primitive(s) (< 2)"
            )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b06_http_404_strict_json_on_missing_diagram_and_path_traversal(
    base_url: str,
) -> None:
    bad_paths = (
        "/kits/rx93-nu-verka/diagrams/nonexistent.json",
        "/kits/rx93-nu-verka/diagrams/sec99.json",
        "/kits/rx93-nu-verka/diagrams/.env",
        "/kits/rx93-nu-verka/diagrams/../../server.js",
        "/kits/rx93-nu-verka/diagrams/%2e%2e/%2e%2e/server.js",
    )
    for path in bad_paths:
        st, hdrs, raw = http_fetch(base_url, path)
        assert st == 404, f"[R8-B06] Expected strict HTTP 404 for {path!r}, got {st}"
        body = decompress_body(hdrs, raw).decode("utf-8", errors="replace")
        assert "<html" not in body.lower(), f"[R8-B06] {path!r} leaked SPA HTML instead of 404"
        if path.endswith(".json"):
            assert "application/json" in hdrs.get("content-type", "").lower(), (
                f"[R8-B06] Expected application/json 404 on {path!r}, got {hdrs.get('content-type')!r}"
            )
            parsed = json.loads(body)
            assert parsed == {"ok": False, "error": "Not Found"}, (
                f"[R8-B06] Expected exact JSON 404 body on {path!r}, got {parsed!r}"
            )
            assert "no-store" in hdrs.get("cache-control", "").lower(), (
                f"[R8-B06] Expected Cache-Control: no-store on {path!r}, got {hdrs.get('cache-control')!r}"
            )


@pytest.mark.tier2
def test_t2_r8_b07_page_route_http_500_on_diagrams_bundle_graceful_fallback(
    page: Page, webgl_browser: Browser, base_url: str
) -> None:
    park_page_non_3d(page)
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))

    hits = {"count": 0}

    def _fail_500(route: Any) -> None:
        hits["count"] += 1
        route.fulfill(
            status=500,
            content_type="application/json",
            body='{"ok":false,"error":"injected_e2e_500"}',
        )

    with open_isolated_context(
        webgl_browser,
        route_pattern="**/kits/rx93-nu-verka/diagrams/bundle.json*",
        route_handler=_fail_500,
    ) as (_ctx, iso_page, _c_errs, p_errs):
        iso_page.goto(f"{base_url}/kit/{DEFAULT_KIT_ID}", wait_until="domcontentloaded")
        wait_any_kit_workshop_ready(iso_page, expected_kit_id=DEFAULT_KIT_ID)
        assert hits["count"] >= 1, (
            "[R8-B07] Fault handler was never triggered — client did not fetch /kits/rx93-nu-verka/diagrams/bundle.json"
        )
        switch_main_tab(iso_page, "2d")
        for sid, exp_n in (("1-1", 6), ("3-12", 12), ("3-15", 0), ("11-5", 8)):
            svg = get_2d_step_svg(iso_page, sid)
            assert svg.get_attribute("viewBox") == "0 0 680 270"
            codes = iso_page.evaluate(
                """(s) => Array.from(
                    document.querySelectorAll(`#pdf2d-step-${s} .diagram-2d-box svg g.bp-callout[data-part-code]`)
                ).map(g => (g.getAttribute('data-part-code') || '').trim())""",
                sid,
            )
            assert len(codes) == exp_n and set(codes) == set(gt["step_part_codes"][sid]), (
                f"[R8-B07] Fallback SVG on {sid} mismatch: {codes}"
            )
        set_decal_mode_2d(iso_page, "none")
        set_decal_mode_2d(iso_page, "batch_end")
        set_decal_mode_2d(iso_page, "step")
        assert p_errs == [], f"[R8-B07] Uncaught JS exception during bundle.json HTTP 500 fallback: {p_errs}"


@pytest.mark.tier2
def test_t2_r8_b08_page_route_network_abort_on_diagrams_bundle_graceful_fallback(
    page: Page, webgl_browser: Browser, base_url: str
) -> None:
    park_page_non_3d(page)
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))

    hits = {"count": 0}

    def _abort_bundle(route: Any) -> None:
        hits["count"] += 1
        route.abort("failed")

    with open_isolated_context(
        webgl_browser,
        route_pattern="**/kits/rx93-nu-verka/diagrams/bundle.json*",
        route_handler=_abort_bundle,
    ) as (_ctx, iso_page, _c_errs, p_errs):
        iso_page.goto(f"{base_url}/kit/{DEFAULT_KIT_ID}", wait_until="domcontentloaded")
        wait_any_kit_workshop_ready(iso_page, expected_kit_id=DEFAULT_KIT_ID)
        assert hits["count"] >= 1, (
            "[R8-B08] Abort fault handler was never triggered — client did not fetch diagrams/bundle.json"
        )
        switch_main_tab(iso_page, "2d")
        for sid, exp_n in (("1-1", 6), ("3-12", 12), ("10-2", 8)):
            svg = get_2d_step_svg(iso_page, sid)
            assert svg.get_attribute("viewBox") == "0 0 680 270"
            codes = iso_page.evaluate(
                """(s) => Array.from(
                    document.querySelectorAll(`#pdf2d-step-${s} .diagram-2d-box svg g.bp-callout[data-part-code]`)
                ).map(g => (g.getAttribute('data-part-code') || '').trim())""",
                sid,
            )
            assert len(codes) == exp_n and set(codes) == set(gt["step_part_codes"][sid])

        open_svg_2d_zoom_modal(iso_page, "1-1")
        close_zoom_modal(iso_page, "svg2DZoomModal")
        assert p_errs == [], f"[R8-B08] Uncaught JS exception during bundle.json network abort: {p_errs}"


@pytest.mark.tier2
def test_t2_r8_b09_dark_mode_luminance_and_forbidden_light_hex_sweep_all_96_steps(
    page: Page, base_url: str
) -> None:
    try:
        set_theme(page, "dark")
        switch_main_tab(page, "2d")
        page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
        open_decal_master_panel_2d(page, ensure_batch_end=True)
        wait_raf_frames(page, 3)

        sweep = page.evaluate(
            """(badHexes) => {
                const svgs = [
                    ...Array.from(document.querySelectorAll('article.pdf-sheet[data-step-id] .diagram-2d-box svg')),
                    ...Array.from(document.querySelectorAll('#decalMasterPanel [data-decal-zone-card] svg')),
                ];
                const violations = [];
                for (let idx = 0; idx < svgs.length; idx++) {
                    const svg = svgs[idx];
                    const rects = Array.from(svg.querySelectorAll('rect'))
                        .filter(el => !el.closest('defs'));
                    for (const r of rects) {
                        const fill = (r.getAttribute('fill') || '').trim().toLowerCase();
                        if (badHexes.includes(fill)) {
                            violations.push({ svgIdx: idx, fill });
                        }
                    }
                }
                return { totalSvgs: svgs.length, violations };
            }""",
            list(FORBIDDEN_2D_HARDCODED_LIGHT_HEXES),
        )
        assert sweep["totalSvgs"] >= 106, f"Expected >= 106 SVGs (96 + 10), got {sweep['totalSvgs']}"
        assert sweep["violations"] == [], f"[R8-B09] Forbidden light hexes in Dark Mode: {sweep['violations'][:10]}"

        for sid in ("1-1", "3-12", "10-2", "12-1"):
            open_step_in_2d_manual(page, sid)
            assert_svg_has_no_hardcoded_white_bg(page, f"#pdf2d-step-{sid} .diagram-2d-box svg", max_luminance=0.25)
            assert_no_glaring_white_in_dark_mode(page, [f"#pdf2d-step-{sid}"], max_luminance=0.25)
    finally:
        set_decal_mode_2d(page, "step")
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b10_dark_mode_wcag_contrast_on_2d_step_headers_trays_and_zoom_modal(
    page: Page, base_url: str
) -> None:
    try:
        set_theme(page, "dark")
        for sid in ("1-1", "3-12", "10-2"):
            open_step_in_2d_manual(page, sid)
            samples = page.evaluate(
                """(s) => {
                    const sheet = document.getElementById(`pdf2d-step-${s}`);
                    if (!sheet) return [];
                    const sels = ['h2, h3, .pdf-sheet-title, .step-title', '.step2d-part-tray .part-tray-item, .step2d-part-tray label, .step2d-part-tray'];
                    const out = [];
                    for (const sel of sels) {
                        const el = sheet.querySelector(sel);
                        if (!el) continue;
                        const cs = window.getComputedStyle(el);
                        out.push({ sel, color: cs.color });
                    }
                    return out;
                }""",
                sid,
            )
            assert len(samples) == 2, (
                f"[R8-B10] Expected both step header and part tray samples on {sid}, got {samples}"
            )
            for item in samples:
                fg = parse_css_color_rgb(item["color"])
                scoped_sel = f"#pdf2d-step-{sid} :is({item['sel']})"
                bg = get_effective_bg_rgb(page, scoped_sel)
                assert relative_luminance(bg) <= 0.25, f"Dark bg too bright on {sid} {scoped_sel}: {bg}"
                ratio = contrast_ratio(fg, bg)
                assert ratio >= 4.5, (
                    f"[R8-B10 WCAG] Contrast ratio {ratio:.2f} < 4.5 on {sid} {scoped_sel} (fg={fg}, bg={bg})"
                )

        open_svg_2d_zoom_modal(page, "3-12")
        try:
            assert_no_glaring_white_in_dark_mode(page, ["#svg2DZoomModal"], max_luminance=0.25)
            assert_svg_has_no_hardcoded_white_bg(page, SVG_ZOOM_MODAL_SVG_SEL, max_luminance=0.25)
        finally:
            close_zoom_modal(page, "svg2DZoomModal")

        open_orig_ref_modal(page, step_id="1-1")
        try:
            assert_no_glaring_white_in_dark_mode(page, ["#origRefModal"], max_luminance=0.25)
        finally:
            close_orig_ref_modal(page)
    finally:
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b11_mobile_390x844_above_fold_y_under_430_on_golden_and_densest_steps(
    mobile_page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    switch_main_tab(mobile_page, "2d")
    for sid in ("1-1", "1-2", "3-11", "3-12", "10-2", "11-5", "12-1"):
        open_step_in_2d_manual(mobile_page, sid)
        metrics = mobile_page.evaluate(
            """(s) => {
                const sheet = document.getElementById(`pdf2d-step-${s}`);
                if (sheet) sheet.scrollIntoView({ block: 'start', behavior: 'instant' });
                const svg = document.querySelector(`#pdf2d-step-${s} .diagram-2d-box svg`);
                if (!svg) return { exists: false };
                const r = svg.getBoundingClientRect();
                const codes = Array.from(svg.querySelectorAll('g.bp-callout[data-part-code]'))
                    .map(g => (g.getAttribute('data-part-code') || '').trim());
                return {
                    exists: true,
                    top: r.top,
                    width: r.width,
                    height: r.height,
                    scrollWidth: document.documentElement.scrollWidth,
                    codes,
                };
            }""",
            sid,
        )
        assert metrics.get("exists") is True
        assert metrics["top"] < 430.0, (
            f"[R8-B11 MOBILE] Step {sid} 2D SVG top={metrics['top']:.1f}px >= 430px (pushed below fold!)"
        )
        assert metrics["scrollWidth"] <= 391, (
            f"[R8-B11 MOBILE] Horizontal overflow on {sid}: scrollWidth={metrics['scrollWidth']} > 390"
        )
        assert set(metrics["codes"]) == set(gt["step_part_codes"][sid])
    assert get_console_errors(mobile_page) == []
    assert get_page_errors(mobile_page) == []


@pytest.mark.tier2
def test_t2_r8_b12_non_rx93_rx78_zero_diagram_bundle_fetch_and_zero_rx93_bleed(
    kit2_page: Page, base_url: str
) -> None:
    rx93_diagram_reqs: List[str] = []
    http_404s: List[str] = []

    def _on_response(resp: Any) -> None:
        url = str(resp.url)
        if "/kits/rx93-nu-verka/diagrams/" in url:
            rx93_diagram_reqs.append(url)
        if resp.status == 404 and base_url in url:
            http_404s.append(url)

    kit2_page.on("response", _on_response)
    try:
        switch_main_tab(kit2_page, "2d")
        wait_raf_frames(kit2_page, 2)
        rx78_kit = fetch_kit_json_by_id(base_url, KIT2_ID)
        assert rx78_kit.get("diagramsPath") in (None, ""), "RX-78 must not carry RX-93 diagramsPath"

        for sid in ("1-1", "1-2", "2-1"):
            svg = get_2d_step_svg(kit2_page, sid)
            raw = svg.evaluate("el => el.outerHTML || ''")
            ET.fromstring(raw)
            for rx93_tok in ("#181", "A6(11)", "G5(6)", "G1(26)", "E5(9)"):
                assert rx93_tok not in raw, f"[R8-B12 BLEED] RX-93 token {rx93_tok!r} leaked into RX-78 step {sid}"
    finally:
        kit2_page.remove_listener("response", _on_response)

    assert rx93_diagram_reqs == [], f"[R8-B12] RX-78 fetched RX-93 diagram pack: {rx93_diagram_reqs}"
    assert http_404s == [], f"[R8-B12] RX-78 triggered HTTP 404s: {http_404s}"
    assert get_console_errors(kit2_page) == []
    assert get_page_errors(kit2_page) == []


@pytest.mark.tier2
def test_t2_r8_b13_non_rx93_remaining_four_brand_kits_zero_404_and_zero_bleed(
    page: Page, webgl_browser: Browser, base_url: str
) -> None:
    park_page_non_3d(page)
    with open_isolated_context(webgl_browser) as (_ctx, iso_page, c_errs, p_errs):
        rx93_diagram_reqs: List[str] = []
        http_404s: List[str] = []

        def _on_resp(resp: Any) -> None:
            url = str(resp.url)
            if "/kits/rx93-nu-verka/diagrams/" in url:
                rx93_diagram_reqs.append(url)
            if resp.status == 404 and base_url in url:
                http_404s.append(url)

        iso_page.on("response", _on_resp)
        for kit_id, own_runner_code in NON_RX93_KIT_IDS_4:
            kit_json = fetch_kit_json_by_id(base_url, kit_id)
            assert kit_json.get("diagramsPath") in (None, ""), f"{kit_id} must not point to diagramsPath"
            assert own_runner_code in (kit_json.get("runners") or {}), f"{kit_id} missing runner {own_runner_code}"

            iso_page.goto(f"{base_url}/kit/{kit_id}", wait_until="domcontentloaded")
            wait_any_kit_workshop_ready(iso_page, expected_kit_id=kit_id)
            switch_main_tab(iso_page, "2d")
            wait_raf_frames(iso_page, 2)

            svg_raw = iso_page.evaluate(
                """() => {
                    const svg = document.querySelector('#pdf2d-step-1-1 .diagram-2d-box svg, article.pdf-sheet .diagram-2d-box svg');
                    return svg ? svg.outerHTML : '';
                }"""
            )
            assert svg_raw, f"[R8-B13] Missing 2D SVG on non-RX93 kit {kit_id}"
            ET.fromstring(svg_raw)
            assert "#181" not in svg_raw and "A6(11)" not in svg_raw and "G1(26)" not in svg_raw, (
                f"[R8-B13 BLEED] RX-93 bleed found on {kit_id}"
            )
            # Confirm own runner code appears in Kho Vỉ cards
            switch_main_tab(iso_page, "runners")
            assert iso_page.locator(f'.runner-insp-card[data-runner-card="{own_runner_code}"]').count() >= 1, (
                f"[R8-B13] Expected runner card {own_runner_code!r} on {kit_id}"
            )

        assert rx93_diagram_reqs == [], f"[R8-B13] Non-RX93 kits fetched RX-93 diagrams: {rx93_diagram_reqs}"
        assert http_404s == [], f"[R8-B13] Non-RX93 kits triggered 404s: {http_404s}"
        assert c_errs == [], f"[R8-B13] Console errors across 4 brand kits: {c_errs}"
        assert p_errs == [], f"[R8-B13] Page errors across 4 brand kits: {p_errs}"


@pytest.mark.tier2
def test_t2_r8_b14_all_thirteen_decal_bearing_steps_exact_mode_matrix_step_none_batch_end(
    page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    expected_13 = set((kit_data.get("stepDecalNotes") or {}).keys())
    assert expected_13 == set(R8_DECAL_STEPS_13), (
        f"[R8-B14] R8_DECAL_STEPS_13 mismatch vs kit.json stepDecalNotes: {sorted(expected_13)}"
    )

    try:
        # Mode 1: step -> >= 1 .svg-decal-callout on ALL 13 decal-bearing steps
        set_decal_mode_2d(page, "step")
        for sid in R8_DECAL_STEPS_13:
            info = inspect_r8_rendered_2d_svg(page, sid, check_overlaps=False)
            assert info["decalCalloutCount"] >= 1, (
                f"[R8-B14] Decal-bearing step {sid} missing .svg-decal-callout in decalMode='step'"
            )

        # Mode 2: none -> 0 .svg-decal-callout on ALL 13 steps (including 1-1 #181)
        set_decal_mode_2d(page, "none")
        for sid in R8_DECAL_STEPS_13:
            info = inspect_r8_rendered_2d_svg(page, sid, auto_open=False, check_overlaps=False)
            assert info["decalCalloutCount"] == 0, (
                f"[R8-B14] Step {sid} leaked {info['decalCalloutCount']} decal callout(s) in decalMode='none'"
            )

        # Mode 3: batch_end -> ONLY 1-1 shows #181 warning; 0 outer callouts on the 12 outer steps
        set_decal_mode_2d(page, "batch_end")
        warn_11 = page.locator(
            '#pdf2d-step-1-1 [data-internal-decal-warning="181"], '
            '#pdf2d-step-1-1 .svg-decal-callout.is-internal-warning'
        )
        assert warn_11.count() >= 1, "[R8-B14] Step 1-1 missing #181 internal warning in batch_end"
        for sid in R8_DECAL_OUTER_STEPS_12:
            info = inspect_r8_rendered_2d_svg(page, sid, auto_open=False, check_overlaps=False)
            assert info["decalCalloutCount"] == 0, (
                f"[R8-B14] Outer decal step {sid} leaked {info['decalCalloutCount']} callout(s) in batch_end"
            )
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b15_non_decal_steps_zero_spurious_decal_callouts_across_all_three_modes(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    non_decal_83 = sorted(set(gt["all_steps"]) - set(R8_DECAL_STEPS_13))
    assert len(non_decal_83) == 83

    switch_main_tab(page, "2d")
    page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
    wait_raf_frames(page, 3)

    try:
        for mode in ("step", "none", "batch_end"):
            set_decal_mode_2d(page, mode)
            spurious = page.evaluate(
                """(sids) => {
                    const bad = [];
                    for (const sid of sids) {
                        const n = document.querySelectorAll(`#pdf2d-step-${sid} .diagram-2d-box svg .svg-decal-callout`).length;
                        if (n > 0) bad.push({ sid, count: n });
                    }
                    return bad;
                }""",
                non_decal_83,
            )
            assert spurious == [], (
                f"[R8-B15] Spurious .svg-decal-callout on non-decal step(s) in mode={mode!r}: {spurious}"
            )
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b16_orig_ref_modal_multipage_boundary_clamping_and_zoom_75_to_250(
    page: Page, base_url: str
) -> None:
    open_orig_ref_modal(page, step_id="12-3")
    try:
        sel = page.locator("#origRefPageSelect").first
        # Jump to page 1 (cover) -> Prev must be disabled
        first_key = sel.evaluate("el => el.options[0].value")
        last_key = sel.evaluate("el => el.options[el.options.length - 1].value")
        assert last_key == "sec12_03b", f"Expected last manualPage key 'sec12_03b', got {last_key!r}"

        sel.select_option(first_key)
        wait_raf_frames(page, 2)
        expect(page.locator("#btnOrigRefPrev").first).to_be_disabled()
        expect(page.locator("#btnOrigRefNext").first).to_be_enabled()

        # Jump to last page (sec12_03b) -> Next must be disabled
        sel.select_option(last_key)
        page.wait_for_function(
            """() => {
                const img = document.getElementById('origRefImg');
                return Boolean(img && img.complete && img.naturalWidth > 100 && (img.currentSrc || img.src || '').includes('sec12_03b'));
            }""",
            timeout=15000,
        )
        expect(page.locator("#btnOrigRefNext").first).to_be_disabled()
        expect(page.locator("#btnOrigRefPrev").first).to_be_enabled()

        # Verify zoom slider bounds 75..250
        z = page.locator("#origRefZoomRange").first
        assert z.get_attribute("min") == "75" and z.get_attribute("max") == "250"
        z.evaluate(
            """(el) => {
                el.value = '250';
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
            }"""
        )
        wait_raf_frames(page, 1)
        assert "250" in (page.locator("#origRefZoomVal").first.inner_text() or "")

        z.evaluate(
            """(el) => {
                el.value = '75';
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
            }"""
        )
        wait_raf_frames(page, 1)
        assert "75" in (page.locator("#origRefZoomVal").first.inner_text() or "")

        # Close via Escape key
        page.keyboard.press("Escape")
        expect(page.locator("#origRefModal").first).not_to_be_visible()
    finally:
        if page.locator("#origRefModal").first.is_visible():
            close_orig_ref_modal(page)
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b17_orig_ref_modal_on_non_scan_kit_rx78_graceful_empty_state(
    kit2_page: Page, base_url: str
) -> None:
    manual_404s: List[str] = []

    def _on_resp(resp: Any) -> None:
        if "/manuals/" in str(resp.url) and resp.status >= 400:
            manual_404s.append(str(resp.url))

    kit2_page.on("response", _on_resp)
    try:
        switch_main_tab(kit2_page, "2d")
        wait_raf_frames(kit2_page, 2)
        toolbar_btn = kit2_page.locator("#btnToolbarOrigRef")
        if toolbar_btn.count() > 0:
            assert not toolbar_btn.first.is_visible(), (
                "[R8-B17] #btnToolbarOrigRef must be hidden on non-scan kit RX-78"
            )
        sheet_triggers = kit2_page.locator('article.pdf-sheet [data-open-orig-ref]')
        visible_triggers = [
            i for i in range(sheet_triggers.count()) if sheet_triggers.nth(i).is_visible()
        ]
        assert visible_triggers == [], (
            f"[R8-B17] Non-scan kit RX-78 should expose 0 visible [data-open-orig-ref] triggers"
        )
    finally:
        kit2_page.remove_listener("response", _on_resp)
    assert manual_404s == [], f"[R8-B17] RX-78 triggered /manuals/ 404s: {manual_404s}"
    assert get_console_errors(kit2_page) == []
    assert get_page_errors(kit2_page) == []


@pytest.mark.tier2
def test_t2_r8_b18_step_1_3_decal_180_anchor_invariance_across_zoom_modal_and_theme(
    page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    a180 = next(a for a in bundle["steps"]["1-3"]["decalAnchors"] if "180" in str(a.get("code", "")))
    tx180, ty180 = float(a180["tx"]), float(a180["ty"])

    try:
        set_decal_mode_2d(page, "step")
        for theme in ("light", "dark"):
            set_theme(page, theme)
            sheet_info = inspect_r8_rendered_2d_svg(page, "1-3")
            assert_clean_svg_chrome_and_no_legacy(sheet_info, f"1-3-{theme}")
            d179 = next(d for d in sheet_info["decalGroups"] if "179" in (d["ids"] + d["text"]))
            d180 = next(d for d in sheet_info["decalGroups"] if "180" in (d["ids"] + d["text"]))
            p179 = extract_decal_target_anchor(d179)
            p180 = extract_decal_target_anchor(d180)
            assert math.hypot(p180[0] - p179[0], p180[1] - p179[1]) >= 18.0
            assert math.hypot(p180[0] - tx180, p180[1] - ty180) <= 2.5

        open_svg_2d_zoom_modal(page, "1-3")
        try:
            modal_info = inspect_r8_rendered_2d_svg(
                page, "1-3", auto_open=False, svg_selector=SVG_ZOOM_MODAL_SVG_SEL
            )
            assert_clean_svg_chrome_and_no_legacy(modal_info, "1-3-zoom-dark")
            md179 = next(d for d in modal_info["decalGroups"] if "179" in (d["ids"] + d["text"]))
            md180 = next(d for d in modal_info["decalGroups"] if "180" in (d["ids"] + d["text"]))
            mp179 = extract_decal_target_anchor(md179)
            mp180 = extract_decal_target_anchor(md180)
            assert math.hypot(mp180[0] - mp179[0], mp180[1] - mp179[1]) >= 18.0
            assert math.hypot(mp180[0] - tx180, mp180[1] - ty180) <= 2.5
        finally:
            close_zoom_modal(page, "svg2DZoomModal")
    finally:
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b19_all_96_steps_xml_elementtree_finite_coords_and_rx_le_6_cap(
    page: Page, base_url: str
) -> None:
    switch_main_tab(page, "2d")
    page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
    wait_raf_frames(page, 3)

    rows = page.evaluate(
        """() => Array.from(document.querySelectorAll('article.pdf-sheet[data-step-id]')).map(sh => {
            const sid = sh.getAttribute('data-step-id') || '?';
            const svg = sh.querySelector('.diagram-2d-box svg');
            if (!svg) return { sid, exists: false };
            const maxRx = Array.from(svg.querySelectorAll('rect')).reduce((acc, el) => {
                const v = parseFloat(el.getAttribute('rx') || '0');
                return Number.isFinite(v) ? Math.max(acc, v) : acc;
            }, 0);
            return { sid, exists: true, maxRx, rawXml: svg.outerHTML || '' };
        })"""
    )
    assert len(rows) == 96
    for r in rows:
        assert r["exists"] is True, f"Step {r['sid']} SVG missing after beforeprint"
        assert r["maxRx"] <= 6.0, f"Step {r['sid']} rect rx={r['maxRx']} > 6.0"
        raw = r["rawXml"]
        for bad in ("NaN", "Infinity", "undefined", "[object Object]"):
            assert bad not in raw, f"Step {r['sid']} SVG contains forbidden token {bad!r}"
        ET.fromstring(raw)
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b20_all_96_steps_cross_step_uniqueness_zero_duplicate_scenes(
    page: Page, base_url: str
) -> None:
    switch_main_tab(page, "2d")
    page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
    wait_raf_frames(page, 3)

    rows = page.evaluate(
        """() => Array.from(document.querySelectorAll('article.pdf-sheet[data-step-id]')).map(sh => {
            const sid = sh.getAttribute('data-step-id') || '?';
            const svg = sh.querySelector('.diagram-2d-box svg');
            if (!svg) return { sid, xml: '', artwork: [] };
            const isChrome = (el) => Boolean(
                el.closest('defs')
                || el.closest('.bp-crosshairs')
                || el.closest('g.bp-callout')
                || el.closest('g.bp-bay-header')
                || el.closest('g.bp-module-tag')
                || el.closest('.svg-decal-callout')
                || el.closest('g.bp-sym-pe')
                || el.closest('g.bp-sym-mirror')
                || el.closest('g.bp-sym-fit')
            );
            const artwork = [];
            for (const el of svg.querySelectorAll('path, polygon')) {
                if (isChrome(el)) continue;
                const tag = el.tagName.toLowerCase();
                if (tag === 'path') {
                    const d = (el.getAttribute('d') || '').replace(/\\s+/g, ' ').trim();
                    if (d) artwork.push('P:' + d);
                } else if (tag === 'polygon') {
                    const pts = (el.getAttribute('points') || '').replace(/\\s+/g, ' ').trim();
                    if (pts) artwork.push('G:' + pts);
                }
            }
            return { sid, xml: svg.outerHTML || '', artwork };
        })"""
    )
    assert len(rows) == 96
    by_norm: Dict[str, List[str]] = {}
    by_geom: Dict[str, List[str]] = {}
    for row in rows:
        sid = str(row["sid"])
        xml_str = str(row["xml"])
        artwork = [str(x) for x in (row.get("artwork") or [])]
        assert xml_str, f"Step {sid} missing SVG"
        assert len(artwork) >= 1, f"[R8-B20] Step {sid} has zero non-chrome vector artwork primitives"
        norm = _strip_svg_uids_for_uniqueness(xml_str)
        geom_sig = "|".join(sorted(artwork))
        by_norm.setdefault(norm, []).append(sid)
        by_geom.setdefault(geom_sig, []).append(sid)

    dup_norm = {k: v for k, v in by_norm.items() if len(v) > 1}
    dup_geom = {k: v for k, v in by_geom.items() if len(v) > 1}
    assert len(by_norm) == 96 and not dup_norm, (
        f"[R8-B20] Found duplicate text-stripped 2D SVG scenes across 96 steps: {list(dup_norm.values())}"
    )
    assert len(by_geom) == 96 and not dup_geom, (
        f"[R8-B20] Found duplicate non-chrome vector artwork geometry across 96 steps: {list(dup_geom.values())}"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b21_rapid_theme_and_decal_mode_cycling_no_dom_leak_or_stale_svg(
    page: Page, base_url: str
) -> None:
    cycles = (
        ("dark", "none"),
        ("light", "batch_end"),
        ("dark", "step"),
        ("light", "none"),
        ("dark", "batch_end"),
        ("light", "step"),
    )
    try:
        for sid in ("1-1", "1-3", "3-12"):
            open_step_in_2d_manual(page, sid)
        for theme, mode in cycles:
            set_theme(page, theme)
            set_decal_mode_2d(page, mode)
            for sid, exp_parts in (("1-1", 6), ("1-3", 3), ("3-12", 12)):
                svg_count = page.locator(f"#pdf2d-step-{sid} .diagram-2d-box svg").count()
                assert svg_count == 1, f"[R8-B21 DOM LEAK] Step {sid} has {svg_count} SVGs after ({theme},{mode})"
                info = inspect_r8_rendered_2d_svg(page, sid, auto_open=False, check_overlaps=False)
                assert len(info["codes"]) == exp_parts
                if mode == "none":
                    assert info["decalCalloutCount"] == 0
                elif mode == "step":
                    assert info["decalCalloutCount"] >= 1
                elif sid != "1-1":
                    assert info["decalCalloutCount"] == 0
    finally:
        set_theme(page, "light")
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b22_step_12_1_base_plinth_and_pe_symbols_never_leak_into_part_codes(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    pe_and_base_steps = ("12-1", "2-10", "3-12", "3-14", "4-5", "6-8", "11-6")
    for sid in pe_and_base_steps:
        info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(info, sid)
        assert set(info["codes"]) == set(gt["step_part_codes"][sid])
        for code in info["codes"]:
            assert not code.upper().startswith("PE"), f"[R8-B22] PE symbol leaked into data-part-code on {sid}: {code}"
            assert not code.upper().startswith("BASE"), f"[R8-B22] BASE leaked into data-part-code on {sid}: {code}"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b23_svg_2d_zoom_modal_live_updates_when_decal_mode_changes_or_esc_closes(
    page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    try:
        set_decal_mode_2d(page, "step")
        for sid in ("1-1", "1-3", "10-2"):
            open_svg_2d_zoom_modal(page, sid)
            try:
                m_info = inspect_r8_rendered_2d_svg(
                    page, sid, auto_open=False, svg_selector=SVG_ZOOM_MODAL_SVG_SEL
                )
                assert_clean_svg_chrome_and_no_legacy(m_info, f"{sid}-zoom")
                assert compute_dom_to_bundle_path_binding_ratio(m_info, bundle["steps"][sid]) >= 0.80
                assert m_info["decalCalloutCount"] >= 1
                if sid == "1-3":
                    page.keyboard.press("Escape")
                    expect(page.locator("#svg2DZoomModal").first).not_to_be_visible()
                else:
                    close_zoom_modal(page, "svg2DZoomModal")
            finally:
                if page.locator("#svg2DZoomModal").first.is_visible():
                    close_zoom_modal(page, "svg2DZoomModal")

        # Verify decalMode switch updates zoom modal SVG cleanly when reopened
        set_decal_mode_2d(page, "none")
        open_svg_2d_zoom_modal(page, "1-3")
        try:
            m_none = inspect_r8_rendered_2d_svg(
                page, "1-3", auto_open=False, svg_selector=SVG_ZOOM_MODAL_SVG_SEL
            )
            assert m_none["decalCalloutCount"] == 0
        finally:
            close_zoom_modal(page, "svg2DZoomModal")
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b24_1280x720_compact_desktop_single_row_s2d_toolbar_and_cad_fit(
    page: Page, base_url: str
) -> None:
    try:
        page.set_viewport_size({"width": 1280, "height": 720})
        switch_main_tab(page, "2d")
        wait_raf_frames(page, 2)
        for sid in ("3-12", "10-2"):
            info = inspect_r8_rendered_2d_svg(page, sid)
            assert_clean_svg_chrome_and_no_legacy(info, f"{sid}@1280")
            layout = page.evaluate(
                """(s) => {
                    const tb = document.querySelector('#tab-2d .s2d-toolbar, #tab-2d .pdf-toolbar, #tab-2d .pdf-reader-toolbar');
                    const tbRect = tb ? tb.getBoundingClientRect() : null;
                    const svg = document.querySelector(`#pdf2d-step-${s} .diagram-2d-box svg`);
                    const svgRect = svg ? svg.getBoundingClientRect() : null;
                    return {
                        tbHeight: tbRect ? tbRect.height : 0,
                        svgWidth: svgRect ? svgRect.width : 0,
                        scrollWidth: document.documentElement.scrollWidth,
                    };
                }""",
                sid,
            )
            assert 10.0 < layout["tbHeight"] <= 56.0, (
                f"[R8-B24] 1280x720 Sách 2D toolbar wrapped ({layout['tbHeight']:.1f}px > 56px)"
            )
            assert layout["scrollWidth"] <= 1281, (
                f"[R8-B24] 1280x720 horizontal overflow: scrollWidth={layout['scrollWidth']}"
            )
            assert 200.0 <= layout["svgWidth"] <= 1260.0
    finally:
        page.set_viewport_size({"width": 1440, "height": 900})
        wait_raf_frames(page, 2)
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier2
def test_t2_r8_b25_bundle_json_every_source_scan_and_section_matches_kit_json(
    base_url: str,
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    steps_b = bundle["steps"]

    expected_sec_by_step: Dict[str, int] = {}
    expected_ms_len: Dict[str, int] = {}
    for sec in kit_data["sections"]:
        sec_num = int(sec["id"])
        for st_obj in sec["steps"]:
            sid = str(st_obj["step"])
            expected_sec_by_step[sid] = sec_num
            expected_ms_len[sid] = len(st_obj.get("microSteps") or [])

    total_qty = 0
    for sid, exp_sec in expected_sec_by_step.items():
        b_step = steps_b[sid]
        assert int(b_step.get("section", -1)) == exp_sec, (
            f"[R8-B25] Step {sid} section {b_step.get('section')} != {exp_sec}"
        )
        src_scan = str(b_step.get("sourceScan") or "").strip()
        assert src_scan.endswith(".png") or src_scan.endswith(".webp"), (
            f"[R8-B25] Step {sid} missing valid sourceScan filename: {src_scan!r}"
        )
        bays = b_step.get("bays") or []
        assert len(bays) == expected_ms_len[sid], (
            f"[R8-B25] Step {sid} bays length {len(bays)} != kit.json microSteps {expected_ms_len[sid]}"
        )
        for p in b_step.get("parts") or []:
            total_qty += int(p.get("qty", 0))
    assert total_qty == 1037, f"[R8-B25] Total part quantities across bundle.json = {total_qty} != 1,037"


# ===========================================================================
# AI-3D CLI, Blender & Pilot Binary Validator Negative Boundaries (b26..b32)
# ===========================================================================

@pytest.mark.tier2
def test_t2_r8_b26_ai3d_cli_magic_byte_spoofing_jpeg_png_webp_extension_mismatch(
    tmp_path: Path,
) -> None:
    sentinel = "e2e_dummy_tripo_magic_6e2a19"
    # 1. Spoofed extension: real JPEG bytes copied into .png filename -> MUST detect image/jpeg!
    spoof_png = tmp_path / "actually_jpeg.png"
    spoof_png.write_bytes(Path(PILOT_HEAD_REF).read_bytes())

    # 2. Genuine tiny PNG & WebP created via Pillow in tmp_path
    real_png = tmp_path / "genuine_tiny.png"
    real_webp = tmp_path / "genuine_tiny.webp"
    img = Image.new("RGB", (64, 64), (40, 80, 160))
    img.save(real_png, format="PNG")
    img.save(real_webp, format="WEBP")

    for img_path, expected_mime in (
        (spoof_png, "image/jpeg"),
        (real_png, "image/png"),
        (real_webp, "image/webp"),
    ):
        out_p = tmp_path / f"out_{img_path.stem}.glb"
        res = run_sanitized_subprocess(
            [
                _python_cli_bin(),
                "-B",
                GENERATE_3D_AI_SCRIPT,
                "--provider",
                "tripo",
                "--image",
                str(img_path),
                "--out",
                str(out_p),
                "--dry-run",
            ],
            tmp_path,
            extra_env={"TRIPO_API_KEY": sentinel},
        )
        assert res.returncode == 0, f"[R8-B26] Magic-byte test failed on {img_path.name}: {res.stderr}"
        assert_no_secrets_in_output(res.stdout, res.stderr, [sentinel], img_path.name)
        low = (res.stdout + "\n" + res.stderr).lower()
        assert expected_mime in low, (
            f"[R8-B26] Expected {expected_mime!r} from magic bytes of {img_path.name}, got: {low[:500]}"
        )


@pytest.mark.tier2
def test_t2_r8_b27_ai3d_cli_rejects_missing_args_invalid_provider_and_missing_file(
    tmp_path: Path,
) -> None:
    sentinels = {
        "TRIPO_API_KEY": "e2e_dummy_tripo_neg_111",
        "FAL_KEY": "e2e_dummy_fal_neg_222",
        "RODIN_API_KEY": "e2e_dummy_rodin_neg_333",
        "MESHY_API_KEY": "e2e_dummy_meshy_neg_444",
    }
    bad_invocations = (
        ([], 2),
        (["--image", PILOT_HEAD_REF], 2),
        (["--out", str(tmp_path / "x.glb")], 2),
        (["--provider", "bogus_xyz", "--image", PILOT_HEAD_REF, "--out", str(tmp_path / "x.glb"), "--dry-run"], 2),
        (["--provider", "tripo", "--image", str(tmp_path / "no_such_ref.jpg"), "--out", str(tmp_path / "x.glb"), "--dry-run"], None),
    )
    for args, expected_rc in bad_invocations:
        res = run_sanitized_subprocess(
            [_python_cli_bin(), "-B", GENERATE_3D_AI_SCRIPT, *args],
            tmp_path,
            extra_env=sentinels,
        )
        assert_no_secrets_in_output(res.stdout, res.stderr, sentinels.values(), f"args={args}")
        if expected_rc is not None:
            assert res.returncode == expected_rc, (
                f"[R8-B27] Expected rc={expected_rc} for {args}, got rc={res.returncode}"
            )
        else:
            assert res.returncode != 0, f"[R8-B27] Expected non-zero exit for missing file: {args}"


@pytest.mark.tier2
def test_t2_r8_b28_ai3d_cli_rejects_corrupt_and_zero_byte_images_without_secret_leak(
    tmp_path: Path,
) -> None:
    sentinel = "e2e_dummy_tripo_corrupt_7d9f12"
    corrupt_jpg = tmp_path / "corrupt.jpg"
    corrupt_jpg.write_bytes(b"NOT_AN_IMAGE_GARBAGE_PAYLOAD_1234567890")
    empty_jpg = tmp_path / "empty.jpg"
    empty_jpg.write_bytes(b"")

    for bad_file in (corrupt_jpg, empty_jpg):
        out_p = tmp_path / f"bad_{bad_file.stem}.glb"
        res = run_sanitized_subprocess(
            [
                _python_cli_bin(),
                "-B",
                GENERATE_3D_AI_SCRIPT,
                "--provider",
                "tripo",
                "--image",
                str(bad_file),
                "--out",
                str(out_p),
                "--dry-run",
            ],
            tmp_path,
            extra_env={"TRIPO_API_KEY": sentinel},
        )
        assert res.returncode != 0, (
            f"[R8-B28] CLI must reject {bad_file.name} (got rc=0, stdout={res.stdout})"
        )
        assert_no_secrets_in_output(res.stdout, res.stderr, [sentinel], bad_file.name)
        assert not out_p.exists()

    # Passing a 2D .jpg image to 3D mesh-to-parts provider `hunyuan3d-part` MUST fail cleanly
    hfsp_sentinel = "e2e_dummy_hfsp_part_reject_9a4c"
    out_part_bad = tmp_path / "part_reject_jpg.glb"
    res_part_bad = run_sanitized_subprocess(
        [
            _python_cli_bin(),
            "-B",
            GENERATE_3D_AI_SCRIPT,
            "--provider",
            "hunyuan3d-part",
            "--image",
            PILOT_HEAD_REF,
            "--out",
            str(out_part_bad),
            "--dry-run",
        ],
        tmp_path,
        extra_env={"HF_SPACES_TOKEN": hfsp_sentinel},
    )
    assert res_part_bad.returncode != 0, (
        f"[R8-B28] hunyuan3d-part MUST reject 2D .jpg input (got rc=0, stdout={res_part_bad.stdout})"
    )
    assert_no_secrets_in_output(res_part_bad.stdout, res_part_bad.stderr, [hfsp_sentinel], "hunyuan3d-part jpg reject")
    assert not out_part_bad.exists()


@pytest.mark.tier2
def test_t2_r8_b29_ai3d_cli_auto_mode_rejects_empty_env_and_never_leaks_sentinels(
    tmp_path: Path,
) -> None:
    out_p = tmp_path / "auto_empty.glb"
    res = run_sanitized_subprocess(
        [
            _python_cli_bin(),
            "-B",
            GENERATE_3D_AI_SCRIPT,
            "--provider",
            "auto",
            "--image",
            PILOT_HEAD_REF,
            "--out",
            str(out_p),
            "--dry-run",
        ],
        tmp_path,
        extra_env={},
    )
    assert res.returncode != 0, (
        f"[R8-B29] --provider auto with zero keys MUST fail non-zero, got rc=0: {res.stdout}"
    )
    assert not out_p.exists()

    # Also verify missing key for explicit commercial provider:
    # (a) --dry-run exits 0 with auth_configured === False and never leaks unrelated sentinels
    unrelated = "e2e_dummy_unrelated_secret_f00bar99"
    res_no_tripo_dry = run_sanitized_subprocess(
        [
            _python_cli_bin(),
            "-B",
            GENERATE_3D_AI_SCRIPT,
            "--provider",
            "tripo",
            "--image",
            PILOT_HEAD_REF,
            "--out",
            str(out_p),
            "--dry-run",
        ],
        tmp_path,
        extra_env={"MESHY_API_KEY": unrelated},
    )
    assert res_no_tripo_dry.returncode == 0, (
        f"[R8-B29] Explicit tripo --dry-run should exit 0 with auth_configured=False, got rc={res_no_tripo_dry.returncode}: {res_no_tripo_dry.stderr}"
    )
    assert_no_secrets_in_output(
        res_no_tripo_dry.stdout, res_no_tripo_dry.stderr, [unrelated], "missing tripo key dry-run"
    )
    dry_plan = json.loads(res_no_tripo_dry.stdout)
    assert dry_plan.get("provider") == "tripo", f"[R8-B29] Unexpected dry-run provider: {dry_plan}"
    assert dry_plan.get("auth_configured") is False, (
        f"[R8-B29] Expected auth_configured=False when TRIPO_API_KEY missing, got {dry_plan.get('auth_configured')!r}"
    )
    assert not out_p.exists()

    # (b) Live mode (no --dry-run) fails fast pre-HTTP with non-zero rc and zero secret leakage
    res_no_tripo_live = run_sanitized_subprocess(
        [
            _python_cli_bin(),
            "-B",
            GENERATE_3D_AI_SCRIPT,
            "--provider",
            "tripo",
            "--image",
            PILOT_HEAD_REF,
            "--out",
            str(out_p),
        ],
        tmp_path,
        extra_env={"MESHY_API_KEY": unrelated},
    )
    assert res_no_tripo_live.returncode != 0, (
        f"[R8-B29] Explicit tripo without TRIPO_API_KEY (non-dry-run) MUST fail fast non-zero, got rc=0"
    )
    assert_no_secrets_in_output(
        res_no_tripo_live.stdout, res_no_tripo_live.stderr, [unrelated], "missing tripo key live"
    )
    assert "TRIPO_API_KEY" in (res_no_tripo_live.stderr + res_no_tripo_live.stdout)
    assert not out_p.exists()


@pytest.mark.tier2
def test_t2_r8_b30_blender_normalize_rejects_missing_args_and_missing_glb_zero_tmp_leak(
    tmp_path: Path,
) -> None:
    before_tmp = _snapshot_tmp_blender_entries()

    # Case 1: Missing required args -> rc == 2 via --python-exit-code 2
    res_no_args = run_sanitized_subprocess(
        [
            "blender",
            "--background",
            "--factory-startup",
            "--python-exit-code",
            "2",
            "--python",
            BLENDER_NORMALIZE_SCRIPT,
            "--",
        ],
        tmp_path,
        timeout=60.0,
    )
    assert res_no_args.returncode == 2, (
        f"[R8-B30] Expected rc=2 on missing args, got rc={res_no_args.returncode}"
    )

    # Case 2: Non-existent --in-glb -> non-zero exit & zero output files created
    out_glb = tmp_path / "should_not_exist.glb"
    out_png = tmp_path / "should_not_exist.png"
    res_missing = run_sanitized_subprocess(
        [
            "blender",
            "--background",
            "--factory-startup",
            "--python-exit-code",
            "2",
            "--python",
            BLENDER_NORMALIZE_SCRIPT,
            "--",
            "--in-glb",
            str(tmp_path / "no_such_input.glb"),
            "--out-glb",
            str(out_glb),
            "--out-png",
            str(out_png),
        ],
        tmp_path,
        timeout=60.0,
    )
    after_tmp = _snapshot_tmp_blender_entries()
    assert res_missing.returncode != 0, "[R8-B30] Blender normalize must fail on missing --in-glb"
    assert not out_glb.exists() and not out_png.exists()
    leaked = sorted(after_tmp - before_tmp)
    assert not leaked, f"[R8-B30 HYGIENE] Leaked /tmp blender dirs: {leaked}"


@pytest.mark.tier2
def test_t2_r8_b31_ai3d_pilot_glb_validator_rejects_corrupt_unbaked_negative_det(
    tmp_path: Path,
) -> None:
    # 1. Valid unit-scale GLB passes cleanly
    good_glb = build_synthetic_test_glb(tmp_path / "valid_unit.glb", scale=(1.0, 1.0, 1.0))
    stats = validate_pilot_glb_file(good_glb, label="valid_unit.glb")
    assert stats["meshCount"] == 1 and stats["binBytes"] >= 1200

    # 2. Every negative GLB defect class MUST be rejected
    shear_col1_x = math.sqrt(1.0 - 0.2 * 0.2)  # unit-length columns with det = 0.2
    bad_specs = [
        ("tiny", {"corrupt_mode": "tiny"}),
        ("bad_magic", {"corrupt_mode": "bad_magic"}),
        ("bad_version", {"corrupt_mode": "bad_version"}),
        ("length_mismatch", {"corrupt_mode": "length_mismatch"}),
        ("corrupt_json", {"corrupt_mode": "corrupt_json"}),
        ("missing_bin", {"corrupt_mode": "missing_bin"}),
        ("empty_meshes", {"corrupt_mode": "empty_meshes"}),
        ("empty_primitives", {"corrupt_mode": "empty_primitives"}),
        ("truncated_bin_vs_buffer", {"corrupt_mode": "truncated_bin_vs_buffer"}),
        ("trailing_garbage", {"corrupt_mode": "trailing_garbage"}),
        ("unbaked_scale", {"scale": (2.0, 2.0, 2.0)}),
        ("unbaked_translation", {"translation": (10.0, 20.0, -5.0)}),
        ("negative_det_scale", {"scale": (-1.0, 1.0, 1.0)}),
        (
            "negative_det_matrix",
            {"matrix": [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]},
        ),
        (
            "sheared_matrix_det_0_2",
            {"matrix": [1.0, 0.0, 0.0, 0.0, shear_col1_x, 0.2, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0]},
        ),
        (
            "unbaked_90deg_rot_matrix",
            {"matrix": [0.0, 0.0, -1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0]},
        ),
        ("oob_position_accessor", {"corrupt_mode": "oob_position_accessor"}),
        ("truncated_bin_bufferview_overflow", {"corrupt_mode": "truncated_bin_bufferview_overflow"}),
    ]
    for name, kwargs in bad_specs:
        bad_path = build_synthetic_test_glb(tmp_path / f"bad_{name}.glb", **kwargs)
        with pytest.raises(AssertionError):
            validate_pilot_glb_file(bad_path, label=name)

    # 3. Partial-state guard on real pilot_ai3d/{raw,norm,opt}
    strict, present = is_ai3d_pilot_strict_mode()
    if strict:
        missing = [p for p in PILOT_DELIVERABLES if not os.path.isfile(p)]
        assert not missing, f"[R8-B31 PILOT GUARD] Partial Pilot state detected: present={present}, missing={missing}"
        for d in (PILOT_NORM_DIR, PILOT_OPT_DIR):
            for fname in sorted(os.listdir(d)):
                if fname.endswith(".glb"):
                    validate_pilot_glb_file(os.path.join(d, fname), label=fname)


@pytest.mark.tier2
def test_t2_r8_b32_ai3d_pilot_png_validator_rejects_blank_and_tiny_sheets(
    tmp_path: Path,
) -> None:
    def _paint_rich_panel(draw: ImageDraw.ImageDraw, x1: int, y1: int, x2: int, y2: int, idx: int) -> None:
        for step in range(42):
            c = (
                (25 + step * 5 + idx * 19) % 256,
                (40 + step * 6 + idx * 31) % 256,
                (70 + step * 7 + idx * 13) % 256,
            )
            inset = step * 5
            if x1 + inset < x2 - inset and y1 + inset < y2 - inset:
                draw.rectangle([x1 + inset, y1 + inset, x2 - inset, y2 - inset], fill=c)
                if x1 + inset + 8 < x2 - inset - 8 and y1 + inset + 8 < y2 - inset - 8:
                    draw.ellipse(
                        [x1 + inset + 6, y1 + inset + 6, x2 - inset - 6, y2 - inset - 6],
                        outline=((c[0] + 90) % 256, (c[1] + 70) % 256, (c[2] + 50) % 256),
                        width=2,
                    )
                draw.line(
                    [x1 + inset, y1 + inset, x2 - inset, y2 - inset],
                    fill=((c[2] + 40) % 256, (c[0] + 60) % 256, (c[1] + 80) % 256),
                    width=1,
                )

    def _make_rich_4q_sheet(path: Path, blank_br: bool = False, size: Tuple[int, int] = (1200, 1200)) -> Path:
        img = Image.new("RGB", size, (36, 40, 48))
        draw = ImageDraw.Draw(img)
        w, h = size
        y0 = 70
        mx, my = w // 2, y0 + (h - y0) // 2
        boxes = [(0, y0, mx, my), (mx, y0, w, my), (0, my, mx, h), (mx, my, w, h)]
        for idx, (x1, y1, x2, y2) in enumerate(boxes):
            if blank_br and idx == 3:
                continue
            _paint_rich_panel(draw, x1, y1, x2, y2, idx)
        img.save(path, format="PNG")
        return path

    def _make_stitch2x2_sheet(
        path: Path,
        blank_quadrants: Set[int],
        blank_rgb: Tuple[int, int, int] = (120, 126, 134),
        high_entropy_header: bool = False,
    ) -> Path:
        """Replicate exact `blender_normalize_and_render.py:stitch_2x2` 1236x1306 geometry & badges."""
        pw, ph, header_h, pad = 600, 600, 70, 12
        w = 2 * pw + 3 * pad
        h = header_h + 2 * ph + 3 * pad
        img = Image.new("RGB", (w, h), (236, 239, 244))
        draw = ImageDraw.Draw(img)
        if high_entropy_header:
            # Deterministic incompressible banner strictly inside y < 70 header so PNG > 20 KB
            # even when ALL 4 render viewports are 100% solid gray!
            hdr_bytes = random.Random(42).randbytes(w * header_h * 3)
            img.paste(Image.frombytes("RGB", (w, header_h), hdr_bytes), (0, 0))
        else:
            draw.rectangle([0, 0, w, header_h], fill=(18, 21, 27))

        try:
            fl = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 13)
        except Exception:
            fl = ImageFont.load_default()
        labels = ("1. FRONT", "2. 3/4 FRONT", "3. SIDE PROFILE", "4. BACK 3/4")
        coords = [
            (pad, header_h + pad),
            (2 * pad + pw, header_h + pad),
            (pad, header_h + 2 * pad + ph),
            (2 * pad + pw, header_h + 2 * pad + ph),
        ]
        for idx, ((x0, y0), lbl) in enumerate(zip(coords, labels)):
            if idx in blank_quadrants:
                draw.rectangle([x0, y0, x0 + pw - 1, y0 + ph - 1], fill=blank_rgb)
            else:
                _paint_rich_panel(draw, x0, y0, x0 + pw, y0 + ph, idx)
            draw.rectangle([x0, y0, x0 + pw - 1, y0 + ph - 1], outline=(196, 202, 212), width=2)
            bbox = draw.textbbox((0, 0), lbl, font=fl)
            tw = max(40, int(bbox[2] - bbox[0]))
            th = max(14, int(bbox[3] - bbox[1]))
            draw.rectangle([x0 + 8, y0 + 8, x0 + 8 + tw + 18, y0 + 8 + th + 10], fill=(18, 21, 27))
            draw.text((x0 + 17, y0 + 12), lbl, fill=(255, 255, 255), font=fl)
        img.save(path, format="PNG")
        return path

    # 1. Rich 4-quadrant 1200x1200 sheet AND rich stitch_2x2 1236x1306 sheet pass cleanly
    good_png = _make_rich_4q_sheet(tmp_path / "good_4q.png", blank_br=False)
    assert good_png.stat().st_size > 20_000
    stats = validate_pilot_studio_png(good_png, label="good_4q.png")
    assert stats["width"] == 1200 and stats["height"] == 1200

    good_stitch = _make_stitch2x2_sheet(tmp_path / "good_stitch.png", blank_quadrants=set())
    assert good_stitch.stat().st_size > 20_000
    stitch_stats = validate_pilot_studio_png(good_stitch, label="good_stitch.png")
    assert stitch_stats["width"] == 1236 and stitch_stats["height"] == 1306

    # 2a. >20KB stitch_2x2 sheet with ALL 4 panels blank solid-gray (despite badge pills!) rejected
    all4_blank_stitch = _make_stitch2x2_sheet(
        tmp_path / "stitch_all4_blank_gray.png",
        blank_quadrants={0, 1, 2, 3},
        blank_rgb=(120, 126, 134),
        high_entropy_header=True,
    )
    assert all4_blank_stitch.stat().st_size > 20_000, (
        "Negative fixture must exceed 20 KB so the interior quadrant blankness guard is genuinely exercised"
    )
    with pytest.raises(AssertionError, match=r"blank|flat"):
        validate_pilot_studio_png(all4_blank_stitch, label="stitch_all4_blank_gray.png")

    # 2b. stitch_2x2 3-rich + 1-blank-gray "4. BACK 3/4" badged panel rejected!
    br_gray_stitch = _make_stitch2x2_sheet(
        tmp_path / "stitch_br_blank_gray.png",
        blank_quadrants={3},
        blank_rgb=(120, 126, 134),
    )
    assert br_gray_stitch.stat().st_size > 20_000
    with pytest.raises(AssertionError, match="BR_BACK_3Q"):
        validate_pilot_studio_png(br_gray_stitch, label="stitch_br_blank_gray.png")

    # 2c. stitch_2x2 3-rich + 1-blank-black "4. BACK 3/4" badged panel rejected!
    br_black_stitch = _make_stitch2x2_sheet(
        tmp_path / "stitch_br_blank_black.png",
        blank_quadrants={3},
        blank_rgb=(0, 0, 0),
    )
    assert br_black_stitch.stat().st_size > 20_000
    with pytest.raises(AssertionError, match="BR_BACK_3Q"):
        validate_pilot_studio_png(br_black_stitch, label="stitch_br_blank_black.png")

    # 3. Single unbadged blank quadrant (3 good + 1 failed BR angle) rejected!
    one_blank_q = _make_rich_4q_sheet(tmp_path / "one_blank_q.png", blank_br=True)
    assert one_blank_q.stat().st_size > 20_000
    with pytest.raises(AssertionError, match="BR_BACK_3Q"):
        validate_pilot_studio_png(one_blank_q, label="one_blank_q.png")

    # 4. Tiny low-res PNG rejected
    tiny_png = _make_rich_4q_sheet(tmp_path / "tiny_600.png", size=(600, 600))
    with pytest.raises(AssertionError):
        validate_pilot_studio_png(tiny_png, label="tiny_600.png")

    # 5. Ultra-compressed <20KB PNG rejected even at 1200x1200
    small_bytes_png = tmp_path / "small_bytes_1200.png"
    Image.new("RGB", (1200, 1200), (18, 22, 28)).save(small_bytes_png, format="PNG")
    assert small_bytes_png.stat().st_size < 20_000
    with pytest.raises(AssertionError, match="too small"):
        validate_pilot_studio_png(small_bytes_png, label="small_bytes_1200.png")

    # 6. Live Pilot PNG guard if R8-M5 deliverables exist or required
    strict, present = is_ai3d_pilot_strict_mode()
    if strict:
        missing = [p for p in PILOT_DELIVERABLES if not os.path.isfile(p)]
        assert not missing, f"[R8-B32 PILOT GUARD] Partial Pilot state: present={present}, missing={missing}"
        validate_pilot_studio_png(PILOT_HEAD_PNG, label="pilot_head.png")
        validate_pilot_studio_png(PILOT_SHOULDER_PNG, label="pilot_shoulder.png")
