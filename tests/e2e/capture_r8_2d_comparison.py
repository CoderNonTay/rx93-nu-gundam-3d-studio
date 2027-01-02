#!/usr/bin/env python3
"""
Deterministic 1440x900 Playwright + Lossless Manual Scan Visual Comparison & Telemetry
Harness for Round 8 96-Step Manual-Faithful 2D CAD Blueprint Redraw (`R8-E2E` / `R8-M6`).

Runs cleanly under `/opt/pyenv/shims/python3 -B` with ZERO `pytest` dependency.

Captures all 14 canonical benchmark steps across all 12 RX-93 sections (rendering 16 lossless
720x1280 scan panels across 14 distinct PNG files in `/home/antigravity/manual_pages_screenshots/`), saving:
  - `<out_dir>/<nn>_sec<ss>_step_<sid>_compare.png`  (14 balanced side-by-side sheets:
      1748x1400 for 12 single-page steps; 2476x1400 for 2 dual-page spans `6-9` & `12-3`)
  - `<out_dir>/raw/<nn>_sec<ss>_step_<sid>_{light,dark}.png` (28 raw 1440x900 captures)
  - `<out_dir>/report.json` (structured live DOM + HTTP + Pillow verification telemetry)
"""

from __future__ import annotations

import sys

sys.dont_write_bytecode = True

import argparse
import atexit
import glob
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = "/home/antigravity"
MANUAL_SCANS_DIR = "/home/antigravity/manual_pages_screenshots"
DEFAULT_OUT_DIR = "/home/antigravity/tests/e2e/screenshots_r8"
VIEWPORT = {"width": 1440, "height": 900}

FONT_BOLD_PATH = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_REG_PATH = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_MONO_PATH = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"

FORBIDDEN_2D_HARDCODED_LIGHT_HEXES: Tuple[str, ...] = (
    "#ffffff",
    "#fff",
    "#f8f7f4",
    "#f8fafc",
    "#fcfbf9",
    "#fff1f2",
    "#fffbeb",
    "#ecfdf5",
    "#f0f9ff",
    "#f1f5f9",
    "#fff7ed",
)

R8_LEGACY_BLANK_RECT_SIGS: Tuple[str, ...] = (
    "-32,-14 -10,-18 -8,12 -30,14",
    "10,-16 34,-12 32,14 8,12",
)

# Canonical 14 comparison steps across Sections 1..12 mapped to exact lossless 720x1280 PNGs
CANONICAL_R8_STEPS: Tuple[Tuple[int, str, int, Tuple[str, ...]], ...] = (
    (1, "1-1", 1, ("06_sec1.png",)),
    (2, "1-2", 1, ("06_sec1.png",)),
    (3, "1-3", 1, ("06_sec1.png",)),
    (4, "2-1", 2, ("07_sec2_01_03.png",)),
    (5, "3-12", 3, ("12_sec3_12_15.png",)),
    (6, "4-8", 4, ("15_sec4_05_08.png",)),
    (7, "5-7", 5, ("18_sec5_06_08.png",)),
    (8, "6-9", 6, ("22_sec6_06_09.png", "23_sec6_10_12.png")),
    (9, "7-1", 7, ("24_sec7_01_02.png",)),
    (10, "8-1", 8, ("27_sec8_01_03.png",)),
    (11, "9-1", 9, ("28_sec8_04_06_sec9.png",)),
    (12, "10-2", 10, ("29_sec10_01_03.png",)),
    (13, "11-5", 11, ("32_sec11_04_06.png",)),
    (14, "12-3", 12, ("36_sec12_03.png", "37_sec12_03b.png")),
)

_ACTIVE_PGIDS: Set[int] = set()
_ACTIVE_PROCS: Dict[int, subprocess.Popen[Any]] = {}
_HANDLING_SIGTERM = False


def _purge_local_pycache() -> None:
    shutil.rmtree(os.path.join(_THIS_DIR, "__pycache__"), ignore_errors=True)


atexit.register(_purge_local_pycache)


def _parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Capture deterministic Round 8 2D CAD vs. lossless manual scan side-by-side "
            "comparison sheets (Light + Dark) across all 12 RX-93 sections and emit report.json."
        )
    )
    parser.add_argument(
        "--base-url",
        default=None,
        help="Running server base URL (e.g. http://localhost:8080). If omitted, spawns an ephemeral local server.js.",
    )
    parser.add_argument(
        "--out-dir",
        default=DEFAULT_OUT_DIR,
        help=f"Output directory for comparison PNGs, raw/ PNGs, and report.json (default: {DEFAULT_OUT_DIR}).",
    )
    parser.add_argument(
        "--timeout-ms",
        type=int,
        default=45000,
        help="Playwright screenshot & readiness timeout in milliseconds (default: 45000).",
    )
    parser.add_argument(
        "--steps",
        default=None,
        help="Optional comma-separated subset of canonical step IDs (e.g. '1-1,3-12,10-2'). Default: all 14.",
    )
    parser.add_argument(
        "--allow-pre-r8",
        action="store_true",
        help=(
            "Allow Wave 1 dry-running before R8-M2/M4 lands: record r8_contract_passed and "
            "r8_contract_errors transparently while gating exit code on PNG, HTTP, console, and clutter."
        ),
    )
    parser.add_argument(
        "--strict-r8",
        action="store_true",
        help="Force strict Round 8 CAD contract enforcement (default unless --allow-pre-r8 is passed).",
    )
    return parser.parse_args(argv)


def _setup_runtime_environment() -> Optional[str]:
    """Configure zero-/tmp scratch TMPDIR, Playwright browsers path, and pyenv site-packages."""
    if _THIS_DIR not in sys.path:
        sys.path.insert(0, _THIS_DIR)
    for sp in sorted(glob.glob("/opt/pyenv/versions/3.12.*/lib/python3.12/site-packages"), reverse=True):
        if os.path.isdir(sp) and sp not in sys.path:
            sys.path.append(sp)

    scratch_dir: Optional[str] = None
    _raw_tmp = (os.environ.get("TMPDIR") or "").strip()
    if not _raw_tmp or _raw_tmp.startswith("/tmp"):
        base_scratch = "/home/antigravity/.gemini/jetski/scratch/teamwork_tmp"
        os.makedirs(base_scratch, exist_ok=True)
        scratch_dir = os.path.join(base_scratch, f"r8_2d_comparison_{os.getpid()}")
        os.makedirs(scratch_dir, mode=0o700, exist_ok=True)
        os.chmod(scratch_dir, 0o700)
        for k in ("TMPDIR", "TEMP", "TMP"):
            os.environ[k] = scratch_dir
        tempfile.tempdir = scratch_dir
        atexit.register(lambda d=scratch_dir: shutil.rmtree(d, ignore_errors=True))

    os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/opt/ms-playwright")
    return scratch_dir


def _terminate_servers() -> None:
    for pgid in list(_ACTIVE_PGIDS):
        proc = _ACTIVE_PROCS.pop(pgid, None)
        try:
            os.killpg(pgid, signal.SIGTERM)
        except ProcessLookupError:
            _ACTIVE_PGIDS.discard(pgid)
            continue
        except OSError:
            pass

        deadline = time.perf_counter() + 1.0
        while time.perf_counter() < deadline:
            if proc is not None and proc.poll() is not None:
                break
            try:
                os.killpg(pgid, 0)
            except OSError:
                break
            time.sleep(0.03)
        else:
            try:
                os.killpg(pgid, signal.SIGKILL)
            except OSError:
                pass
            if proc is not None:
                try:
                    proc.wait(timeout=0.5)
                except Exception:
                    pass
        _ACTIVE_PGIDS.discard(pgid)


def _on_sigterm(signum: int, frame: Any) -> None:
    global _HANDLING_SIGTERM
    if _HANDLING_SIGTERM:
        return
    _HANDLING_SIGTERM = True
    _terminate_servers()
    raise SystemExit(143)


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _normalize_base_url(raw_url: str) -> str:
    url = raw_url.strip().rstrip("/")
    parsed = urllib.parse.urlsplit(url)
    if parsed.hostname == "127.0.0.1":
        netloc = f"localhost:{parsed.port}" if parsed.port else "localhost"
        url = urllib.parse.urlunsplit((parsed.scheme, netloc, parsed.path, "", ""))
    return url


def _wait_http_ready(
    urls: List[str], timeout: float = 15.0, proc: Optional[subprocess.Popen[Any]] = None
) -> None:
    deadline = time.perf_counter() + timeout
    last_err: Optional[Exception] = None
    while time.perf_counter() < deadline:
        if proc is not None and proc.poll() is not None:
            raise RuntimeError(f"Local server.js exited prematurely with code {proc.returncode}")
        for url in urls:
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "r8-2d-comparison/1.0"})
                with urllib.request.urlopen(req, timeout=2.5) as resp:
                    if 200 <= resp.status < 400:
                        return
            except Exception as exc:
                last_err = exc
        time.sleep(0.06)
    raise RuntimeError(f"Server readiness failed for {urls} within {timeout}s: {last_err}")


def _start_ephemeral_server() -> str:
    port = _find_free_port()
    env = os.environ.copy()
    env["PORT"] = str(port)
    proc = subprocess.Popen(
        ["node", os.path.join(PROJECT_ROOT, "server.js")],
        cwd=PROJECT_ROOT,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    pgid = os.getpgid(proc.pid)
    _ACTIVE_PGIDS.add(pgid)
    _ACTIVE_PROCS[pgid] = proc
    _wait_http_ready(
        [f"http://127.0.0.1:{port}/api/health", f"http://127.0.0.1:{port}/healthz"],
        timeout=15.0,
        proc=proc,
    )
    return f"http://localhost:{port}"


def _load_font(path: str, size: int) -> Any:
    from PIL import ImageFont

    if os.path.isfile(path):
        try:
            return ImageFont.truetype(path, size=size)
        except Exception:
            pass
    return ImageFont.load_default()


def _wait_workshop_ready_any(page: Any, expected_kit_id: str, timeout_ms: int) -> None:
    page.wait_for_function(
        """(expKitId) => {
            const isVis = (el) => {
                if (!el || el.hidden) return false;
                const cs = window.getComputedStyle(el);
                return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetWidth > 0;
            };
            const workshop = document.getElementById('view-workshop');
            const hangar = document.getElementById('view-hangar');
            if (!isVis(workshop) || (hangar && isVis(hangar))) return false;
            const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
            if (!dbg || typeof dbg.getState !== 'function') return false;
            try {
                if (expKitId && typeof dbg.getKitInfo === 'function') {
                    const info = dbg.getKitInfo();
                    if (!info || info.id !== expKitId) return false;
                }
                const st = dbg.getState() || {};
                if (!(st.currentStep || st.stepId || st.step)) return false;
            } catch (_) {
                return false;
            }
            const tab2d = document.querySelector('[data-tab="2d"], [data-main-tab="manual2d"]');
            if (!isVis(tab2d)) return false;
            const canvas = document.getElementById('webglCanvas');
            const fallback = document.querySelector('#webglFallback, .webgl-fallback-card, #btnRetryWebGL');
            const tab2dPanel = document.querySelector('#tab-2d, [data-panel="manual2d"]');
            const sheetReady = Boolean(
                isVis(tab2dPanel)
                && document.querySelectorAll('article.pdf-sheet[data-step-id], .pdf-sheet').length >= 1
            );
            return Boolean(
                (canvas && canvas.width > 0 && canvas.height > 0)
                || (fallback && isVis(fallback))
                || sheetReady
            );
        }""",
        arg=expected_kit_id,
        timeout=timeout_ms,
    )


def _canonicalize_d(d: str) -> str:
    return re.sub(r"[\s,]+", " ", (d or "").strip())


def _inspect_live_2d_step_svg(page: Any, step_id: str, compute_overlap_fn: Any) -> Dict[str, Any]:
    sel = f"#pdf2d-step-{step_id} .diagram-2d-box svg"
    info = page.evaluate(
        """(svgSel) => {
            const svg = document.querySelector(svgSel);
            if (!svg) return { exists: false };
            const rawXml = svg.outerHTML || '';
            const svgRect = svg.getBoundingClientRect();
            const codes = Array.from(svg.querySelectorAll('g.bp-callout')).map(
                g => (g.getAttribute('data-part-code') || '').trim()
            );
            const maxRx = Array.from(svg.querySelectorAll('rect')).reduce((acc, el) => {
                const v = parseFloat(el.getAttribute('rx') || '0');
                return Number.isFinite(v) ? Math.max(acc, v) : acc;
            }, 0);
            const chromeRectFills = Array.from(svg.querySelectorAll('rect'))
                .filter(el => !el.closest('defs'))
                .map(el => (el.getAttribute('fill') || '').trim().toLowerCase())
                .filter(Boolean);
            const isChrome = (el) => Boolean(
                el.closest('defs')
                || el.closest('.bp-crosshairs')
                || el.closest('g.bp-callout')
                || el.closest('g.bp-bay-header')
                || el.closest('g.bp-module-tag')
                || el.closest('.svg-decal-callout')
            );
            const artworkPaths = [];
            for (const el of svg.querySelectorAll('path')) {
                if (isChrome(el)) continue;
                const d = (el.getAttribute('d') || '').trim();
                if (d) artworkPaths.push(d);
            }
            const nodes = Array.from(
                svg.querySelectorAll(
                    'g.bp-callout, g.bp-bay-header, g.bp-module-tag, g.svg-decal-callout, g.bp-sym-pe, g.bp-sym-mirror, g.bp-sym-fit'
                )
            );
            const groups = [];
            nodes.forEach((g, idx) => {
                const cs = window.getComputedStyle(g);
                if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.05) {
                    return;
                }
                const rects = Array.from(g.querySelectorAll('rect')).filter(el => {
                    const r = el.getBoundingClientRect();
                    return r.width > 1 && r.height > 1;
                });
                const texts = Array.from(g.querySelectorAll('text')).filter(el => (el.textContent || '').trim().length > 0);
                const pillEls = [...rects, ...texts];
                if (rects.length === 0) {
                    pillEls.push(...Array.from(g.querySelectorAll('circle')).filter(c => parseFloat(c.getAttribute('r') || '0') >= 4.5));
                }
                let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
                for (const el of pillEls) {
                    const r = el.getBoundingClientRect();
                    if (r.width > 0.5 && r.height > 0.5) {
                        left = Math.min(left, r.left);
                        top = Math.min(top, r.top);
                        right = Math.max(right, r.right);
                        bottom = Math.max(bottom, r.bottom);
                    }
                }
                if (Number.isFinite(left) && right > left && bottom > top) {
                    groups.push({ idx, left, top, right, bottom });
                }
            });
            const ancestorPairs = [];
            for (let i = 0; i < nodes.length; i++) {
                for (let j = i + 1; j < nodes.length; j++) {
                    if (nodes[i].contains(nodes[j]) || nodes[j].contains(nodes[i])) {
                        ancestorPairs.push([i, j]);
                    }
                }
            }
            return {
                exists: true,
                rawXml,
                codes,
                maxRx,
                chromeRectFills,
                legacyTargetBackdropCount: svg.querySelectorAll('.bp-target-backdrop').length,
                artworkPaths,
                groups,
                ancestorPairs,
                svgRect: { left: svgRect.left, top: svgRect.top, right: svgRect.right, bottom: svgRect.bottom },
            };
        }""",
        sel,
    )
    if not info.get("exists"):
        raise RuntimeError(f"Missing live 2D SVG for step {step_id}")

    xml_valid = True
    try:
        ET.fromstring(info["rawXml"])
    except ET.ParseError:
        xml_valid = False

    skip_pairs = {(int(a), int(b)) for a, b in info.get("ancestorPairs") or []}
    groups = info["groups"]
    max_ov = 0.0
    overlaps: List[float] = []
    for i in range(len(groups)):
        for j in range(i + 1, len(groups)):
            gi, gj = groups[i], groups[j]
            pk = (min(gi["idx"], gj["idx"]), max(gi["idx"], gj["idx"]))
            if pk in skip_pairs:
                continue
            area = float(compute_overlap_fn(gi, gj))
            if area > max_ov:
                max_ov = area
            if area > 0.5:
                overlaps.append(round(area, 2))

    info["xmlValid"] = xml_valid
    info["maxOverlapPx2"] = round(max_ov, 2)
    info["semanticOverlaps"] = overlaps
    return info


def _compute_binding_ratio(artwork_paths: Sequence[str], bundle_step: Dict[str, Any]) -> float:
    dom_set = {_canonicalize_d(d) for d in artwork_paths}
    total = 0
    matched = 0
    for part in bundle_step.get("parts") or []:
        for lyr in part.get("layers") or []:
            if isinstance(lyr, dict) and lyr.get("t") == "p":
                d_str = str(lyr.get("d") or "").strip()
                if len(d_str) < 6:
                    continue
                total += 1
                if _canonicalize_d(d_str) in dom_set:
                    matched += 1
    return 1.0 if total == 0 else (matched / float(total))


def _measure_png_stats(
    path: str, expected_size: Tuple[int, int]
) -> Tuple[int, int, int, int, float, List[str]]:
    from PIL import Image

    errors: List[str] = []
    size_bytes = os.path.getsize(path) if os.path.exists(path) else 0
    if size_bytes <= 5000:
        errors.append(f"PNG file too small ({size_bytes} B <= 5000 B)")
    with Image.open(path) as img:
        if img.format != "PNG":
            errors.append(f"Expected PNG format, got {img.format!r}")
        w, h = img.size
        if (w, h) != expected_size:
            errors.append(f"Expected {expected_size[0]}x{expected_size[1]}, got {w}x{h}")
        rgb = img.convert("RGB")
        x1, y1 = int(w * 0.12), int(h * 0.12)
        x2, y2 = int(w * 0.92), int(h * 0.92)
        crop = rgb.crop((x1, y1, x2, y2)).resize((180, 120))
        raw = crop.tobytes()
        quant = {
            (raw[i] >> 4, raw[i + 1] >> 4, raw[i + 2] >> 4)
            for i in range(0, len(raw) - 2, 3)
        }
        distinct_colors = len(quant)
        mean_rgb = sum(raw) / float(max(1, len(raw)))
        if distinct_colors <= 15:
            errors.append(f"Frame looks blank/flat ({distinct_colors} quantized RGB colors <= 15)")
    return w, h, size_bytes, distinct_colors, round(mean_rgb, 2), errors


def _compose_side_by_side_sheet(
    *,
    out_path: str,
    sec_num: int,
    step_id: str,
    step_title: str,
    scan_files: Sequence[str],
    light_png_path: str,
    dark_png_path: str,
    parts_got: int,
    parts_exp: int,
    ov_light: float,
    ov_dark: float,
    mean_light: float,
    mean_dark: float,
    dark_forbidden_hex_count: int,
    bundle_http_status: int,
    bundle_step_count: int,
    in_bundle_pack: bool,
    step_passed: bool,
) -> Tuple[int, int]:
    """
    Compose balanced Studio Side-by-Side Comparison Sheet preserving 100% native 1:1
    lossless 720x1280 manual scan pixel clarity on the left and 980x612 Light over
    980x612 Dark live Sách 2D captures on the right (`1748x1400` single, `2476x1400` dual).
    """
    from PIL import Image, ImageDraw

    is_dual = len(scan_files) >= 2
    canvas_w = 2476 if is_dual else 1748
    canvas_h = 1400
    canvas = Image.new("RGB", (canvas_w, canvas_h), (20, 23, 29))
    draw = ImageDraw.Draw(canvas)

    # 1. Top Header Banner (W x 96px + 4px Vermilion #E5482B accent stripe)
    draw.rectangle([0, 0, canvas_w, 92], fill=(17, 19, 23))
    draw.rectangle([0, 92, canvas_w, 96], fill=(229, 72, 43))

    font_title = _load_font(FONT_BOLD_PATH, 20)
    font_meta = _load_font(FONT_MONO_PATH, 13)
    font_label = _load_font(FONT_BOLD_PATH, 13)

    title_line = f"R8 2D CAD COMPARISON • SEC {sec_num:02d} • STEP {step_id}: {step_title}"
    if len(title_line) > 108:
        title_line = title_line[:105] + "..."
    status_tag = "PASS" if step_passed else "CHECK"
    meta_line = (
        f"Scan: {' + '.join(scan_files)} | Parts: {parts_got}/{parts_exp} | "
        f"Overlap: L={ov_light:.2f} / D={ov_dark:.2f} px² | "
        f"Bundle: HTTP {bundle_http_status} ({bundle_step_count}/96, in_pack={in_bundle_pack}) | "
        f"Status: {status_tag}"
    )
    draw.text((20, 18), title_line, fill=(248, 250, 252), font=font_title)
    draw.text((20, 54), meta_line, fill=(176, 188, 206), font=font_meta)

    # 2. Left Column: Native 720x1280 Lossless Manual Scan(s) (ZERO resampling!)
    x_cursor = 16
    y_top = 112
    for scan_name in scan_files:
        scan_abs = os.path.join(MANUAL_SCANS_DIR, scan_name)
        with Image.open(scan_abs) as s_img:
            s_rgb = s_img.convert("RGB")
            if s_rgb.size != (720, 1280):
                s_rgb = s_rgb.resize((720, 1280), Image.Resampling.LANCZOS)
            canvas.paste(s_rgb, (x_cursor, y_top))
        pill_text = f"{scan_name} • 720×1280 LOSSLESS"
        pill_w = min(700, 16 + len(pill_text) * 8)
        draw.rectangle([x_cursor + 8, y_top + 8, x_cursor + 8 + pill_w, y_top + 34], fill=(17, 19, 23))
        draw.rectangle([x_cursor + 8, y_top + 8, x_cursor + 12, y_top + 34], fill=(229, 72, 43))
        draw.text((x_cursor + 18, y_top + 13), pill_text, fill=(241, 245, 249), font=font_meta)
        x_cursor += 720 + 8

    # 3. Right Column: Stacked 980x612 Light (top) + 980x612 Dark (bottom)
    right_x = 1480 if is_dual else 752
    right_w = 980

    # Top-Right Light block (y=112..750)
    draw.rectangle([right_x, y_top, right_x + right_w, y_top + 26], fill=(38, 43, 54))
    draw.text(
        (right_x + 12, y_top + 5),
        f"LIVE SÁCH 2D — TITANIUM MATTE LIGHT (1440×900 → 980×612) • meanRGB={mean_light:.1f} • ov={ov_light:.2f}px²",
        fill=(241, 245, 249),
        font=font_label,
    )
    with Image.open(light_png_path) as l_img:
        l_resized = l_img.convert("RGB").resize((right_w, 612), Image.Resampling.LANCZOS)
        canvas.paste(l_resized, (right_x, y_top + 26))

    # Bottom-Right Dark block (y=754..1392)
    dark_y = y_top + 638 + 4
    draw.rectangle([right_x, dark_y, right_x + right_w, dark_y + 26], fill=(30, 34, 44))
    draw.text(
        (right_x + 12, dark_y + 5),
        f"LIVE SÁCH 2D — GRAPHITE DARK (1440×900 → 980×612) • meanRGB={mean_dark:.1f} • forbiddenHex={dark_forbidden_hex_count}",
        fill=(226, 232, 240),
        font=font_label,
    )
    with Image.open(dark_png_path) as d_img:
        d_resized = d_img.convert("RGB").resize((right_w, 612), Image.Resampling.LANCZOS)
        canvas.paste(d_resized, (right_x, dark_y + 26))

    canvas.save(out_path, format="PNG")
    return canvas_w, canvas_h


def _take_screenshot_with_retry(page: Any, out_path: str, timeout_ms: int, wait_raf_fn: Any) -> None:
    wait_raf_fn(page, 2)
    try:
        page.screenshot(path=out_path, full_page=False, animations="allow", timeout=timeout_ms)
    except Exception:
        wait_raf_fn(page, 2)
        page.screenshot(path=out_path, full_page=False, animations="allow", timeout=timeout_ms)


def main(argv: Optional[List[str]] = None) -> int:
    # 1. Parse CLI args FIRST (--help exits 0 immediately with zero side effects!)
    args = _parse_args(argv)
    strict_r8 = True if args.strict_r8 else (not args.allow_pre_r8)

    selected_steps = list(CANONICAL_R8_STEPS)
    if args.steps is not None:
        by_id = {entry[1]: entry for entry in CANONICAL_R8_STEPS}
        wanted = list(dict.fromkeys(s.strip() for s in args.steps.split(",") if s.strip()))
        if not wanted:
            print(
                f"ERROR: --steps produced an empty step list ({args.steps!r}). Allowed: {sorted(by_id.keys())}",
                file=sys.stderr,
            )
            return 2
        unknown = [w for w in wanted if w not in by_id]
        if unknown:
            print(
                f"ERROR: Unknown --steps ID(s): {unknown}. Allowed: {sorted(by_id.keys())}",
                file=sys.stderr,
            )
            return 2
        selected_steps = [by_id[w] for w in wanted]

    _setup_runtime_environment()
    atexit.register(_terminate_servers)
    signal.signal(signal.SIGTERM, _on_sigterm)

    from playwright.sync_api import sync_playwright

    from helpers import (
        DEFAULT_KIT_ID,
        FORBIDDEN_CLUTTER_SELECTORS,
        compute_rect_overlap_area,
        decompress_body,
        http_fetch,
        open_step_in_2d_manual,
        set_decal_mode_2d,
        set_theme,
        switch_main_tab,
        wait_raf_frames,
    )

    out_dir = os.path.abspath(args.out_dir)
    raw_dir = os.path.join(out_dir, "raw")
    os.makedirs(raw_dir, exist_ok=True)

    spawned_local = False
    try:
        if args.base_url:
            base_url = _normalize_base_url(args.base_url)
            _wait_http_ready([f"{base_url}/api/health", f"{base_url}/"], timeout=15.0)
        else:
            base_url = _start_ephemeral_server()
            spawned_local = True

        # Probe kit.json, /bundle.js, and /diagrams/bundle.json via Python HTTP
        # (never in-page fetch, so pre-R8-M2 404 never pollutes Playwright's http_errors)
        kst, khdrs, kraw = http_fetch(base_url, "/kits/rx93-nu-verka/kit.json", timeout=15.0)
        if kst != 200:
            raise RuntimeError(f"GET /kits/rx93-nu-verka/kit.json failed with HTTP {kst}")
        kit_data = json.loads(decompress_body(khdrs, kraw).decode("utf-8"))
        step_map: Dict[str, Dict[str, Any]] = {}
        step_part_codes: Dict[str, List[str]] = {}
        for sec in kit_data.get("sections") or []:
            for st_obj in sec.get("steps") or []:
                sid_k = str(st_obj["step"])
                step_map[sid_k] = st_obj
                step_part_codes[sid_k] = [f"{r}({p})" for r, p, _ in (st_obj.get("parts") or [])]

        bjs_st, bjs_hdrs, bjs_raw = http_fetch(base_url, "/bundle.js", timeout=15.0)
        bjs_body = decompress_body(bjs_hdrs, bjs_raw) if bjs_st == 200 else b""
        bundle_js_bytes = len(bjs_body)
        bundle_js_data_image_count = bjs_body.count(b"data:image/")

        diag_st, diag_hdrs, diag_raw = http_fetch(
            base_url,
            "/kits/rx93-nu-verka/diagrams/bundle.json",
            headers={"Accept-Encoding": "gzip"},
            timeout=15.0,
        )
        bundle_gzip_bytes = len(diag_raw) if diag_st == 200 else 0
        bundle_decompressed = decompress_body(diag_hdrs, diag_raw) if diag_st == 200 else b""
        bundle_bytes = len(bundle_decompressed)
        bundle_data: Dict[str, Any] = {}
        if diag_st == 200 and bundle_decompressed:
            try:
                bundle_data = json.loads(bundle_decompressed.decode("utf-8"))
            except Exception:
                bundle_data = {}
        bundle_steps = bundle_data.get("steps") if isinstance(bundle_data, dict) else {}
        if not isinstance(bundle_steps, dict):
            bundle_steps = {}
        bundle_step_count = len(bundle_steps)

        console_errors: List[str] = []
        page_errors: List[str] = []
        http_errors: List[Dict[str, Any]] = []
        r8_contract_errors: List[str] = []
        hard_errors: List[str] = []
        step_reports: List[Dict[str, Any]] = []

        if bjs_st != 200 or bundle_js_bytes >= 1_800_000 or bundle_js_data_image_count > 0:
            hard_errors.append(
                f"/bundle.js budget violation: status={bjs_st}, bytes={bundle_js_bytes}, data_images={bundle_js_data_image_count}"
            )
        if diag_st != 200:
            r8_contract_errors.append(f"GET /kits/rx93-nu-verka/diagrams/bundle.json returned HTTP {diag_st}")
        elif bundle_step_count != 96:
            r8_contract_errors.append(f"bundle.json step count={bundle_step_count} != 96")

        max_callout_overlap_px2 = 0.0
        forbidden_clutter_found: Dict[str, int] = {}

        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                    "--disable-dev-shm-usage",
                    "--host-resolver-rules=MAP localhost 127.0.0.1",
                ],
            )
            ctx = browser.new_context(
                viewport=VIEWPORT,
                device_scale_factor=1,
                reduced_motion="reduce",
            )
            ctx.set_default_timeout(args.timeout_ms)
            ctx.set_default_navigation_timeout(args.timeout_ms)
            ctx.route(
                "https://fonts.googleapis.com/**",
                lambda r: r.fulfill(status=200, content_type="text/css", body=""),
            )
            ctx.route(
                "https://fonts.gstatic.com/**",
                lambda r: r.fulfill(status=204, body=""),
            )
            page = ctx.new_page()
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.on(
                "response",
                lambda resp: http_errors.append({"url": resp.url, "status": resp.status})
                if resp.status >= 400 and base_url in str(resp.url)
                else None,
            )

            try:
                page.goto(f"{base_url}/kit/{DEFAULT_KIT_ID}", wait_until="domcontentloaded")
                _wait_workshop_ready_any(page, DEFAULT_KIT_ID, args.timeout_ms)
                switch_main_tab(page, "2d")
                set_decal_mode_2d(page, "step")
                wait_raf_frames(page, 2)

                forbidden_clutter_found = page.evaluate(
                    """(sels) => {
                        const found = {};
                        for (const s of sels) {
                            const n = document.querySelectorAll(s).length;
                            if (n > 0) found[s] = n;
                        }
                        return found;
                    }""",
                    list(FORBIDDEN_CLUTTER_SELECTORS),
                )
                if forbidden_clutter_found:
                    hard_errors.append(f"Forbidden clutter selectors detected: {forbidden_clutter_found}")

                for idx_num, sid, sec_num, scan_files in selected_steps:
                    step_obj = step_map[sid]
                    step_title = str(step_obj.get("title") or f"Step {sid}")
                    exp_codes = step_part_codes[sid]
                    in_pack = sid in bundle_steps
                    prefix = f"{idx_num:02d}_sec{sec_num:02d}_step_{sid}"
                    light_raw_path = os.path.join(raw_dir, f"{prefix}_light.png")
                    dark_raw_path = os.path.join(raw_dir, f"{prefix}_dark.png")
                    compare_path = os.path.join(out_dir, f"{prefix}_compare.png")

                    # --- Light Theme Capture ---
                    set_theme(page, "light")
                    open_step_in_2d_manual(page, sid)
                    page.evaluate(
                        """(s) => {
                            const sh = document.getElementById(`pdf2d-step-${s}`);
                            if (sh) sh.scrollIntoView({ block: 'start', behavior: 'instant' });
                        }""",
                        sid,
                    )
                    wait_raf_frames(page, 2)
                    _take_screenshot_with_retry(page, light_raw_path, args.timeout_ms, wait_raf_frames)
                    info_light = _inspect_live_2d_step_svg(page, sid, compute_rect_overlap_area)

                    # --- Dark Theme Capture ---
                    set_theme(page, "dark")
                    page.evaluate(
                        """(s) => {
                            const sh = document.getElementById(`pdf2d-step-${s}`);
                            if (sh) sh.scrollIntoView({ block: 'start', behavior: 'instant' });
                        }""",
                        sid,
                    )
                    wait_raf_frames(page, 2)
                    _take_screenshot_with_retry(page, dark_raw_path, args.timeout_ms, wait_raf_frames)
                    info_dark = _inspect_live_2d_step_svg(page, sid, compute_rect_overlap_area)

                    # Validate raw PNGs
                    _lw, _lh, l_sz, _l_cols, mean_light, l_errs = _measure_png_stats(light_raw_path, (1440, 900))
                    _dw, _dh, d_sz, _d_cols, mean_dark, d_errs = _measure_png_stats(dark_raw_path, (1440, 900))
                    hard_errors.extend([f"{sid} light PNG: {e}" for e in l_errs])
                    hard_errors.extend([f"{sid} dark PNG: {e}" for e in d_errs])

                    ov_light = float(info_light["maxOverlapPx2"])
                    ov_dark = float(info_dark["maxOverlapPx2"])
                    max_callout_overlap_px2 = max(max_callout_overlap_px2, ov_light, ov_dark)

                    dark_forbidden_hexes = [
                        hx for hx in FORBIDDEN_2D_HARDCODED_LIGHT_HEXES if hx in info_dark["chromeRectFills"]
                    ]
                    binding_ratio = (
                        _compute_binding_ratio(info_light["artworkPaths"], bundle_steps[sid])
                        if in_pack
                        else 0.0
                    )

                    step_r8_errs: List[str] = []
                    if not info_light["xmlValid"] or not info_dark["xmlValid"]:
                        step_r8_errs.append("invalid SVG XML")
                    if (
                        len(info_light["codes"]) != len(exp_codes)
                        or sorted(info_light["codes"]) != sorted(exp_codes)
                    ):
                        step_r8_errs.append(
                            f"light part codes mismatch ({len(info_light['codes'])}/{len(exp_codes)})"
                        )
                    if (
                        len(info_dark["codes"]) != len(exp_codes)
                        or sorted(info_dark["codes"]) != sorted(exp_codes)
                    ):
                        step_r8_errs.append(
                            f"dark part codes mismatch ({len(info_dark['codes'])}/{len(exp_codes)})"
                        )
                    if not (mean_dark < mean_light and mean_dark < 110.0 and mean_light > 170.0):
                        theme_err = (
                            f"Light/Dark theme luminance failed (mean_light={mean_light:.1f}, "
                            f"mean_dark={mean_dark:.1f}; expected mean_light > 170.0 and mean_dark < 110.0)"
                        )
                        step_r8_errs.append(theme_err)
                        hard_errors.append(f"{sid}: {theme_err}")
                    if not in_pack:
                        step_r8_errs.append("step missing from diagrams/bundle.json")
                    elif binding_ratio < 0.80:
                        step_r8_errs.append(f"DOM-to-bundle CAD path binding ratio {binding_ratio:.2f} < 0.80")
                    if info_light["legacyTargetBackdropCount"] > 0 or info_dark["legacyTargetBackdropCount"] > 0:
                        step_r8_errs.append("legacy KẾT QUẢ .bp-target-backdrop present")
                    if any(sig in info_light["rawXml"] for sig in R8_LEGACY_BLANK_RECT_SIGS):
                        step_r8_errs.append("legacy blank-rectangle signature present")
                    if info_light["semanticOverlaps"] or info_dark["semanticOverlaps"]:
                        step_r8_errs.append(
                            f"semantic pill/text overlap L={ov_light:.2f} D={ov_dark:.2f} px²"
                        )
                    if dark_forbidden_hexes:
                        step_r8_errs.append(f"dark forbidden light hexes: {dark_forbidden_hexes}")
                    if info_light["maxRx"] > 6.0 or info_dark["maxRx"] > 6.0:
                        step_r8_errs.append(f"rect rx > 6.0 (L={info_light['maxRx']}, D={info_dark['maxRx']})")

                    for err in step_r8_errs:
                        r8_contract_errors.append(f"Step {sid}: {err}")

                    _compose_side_by_side_sheet(
                        out_path=compare_path,
                        sec_num=sec_num,
                        step_id=sid,
                        step_title=step_title,
                        scan_files=scan_files,
                        light_png_path=light_raw_path,
                        dark_png_path=dark_raw_path,
                        parts_got=len(info_light["codes"]),
                        parts_exp=len(exp_codes),
                        ov_light=ov_light,
                        ov_dark=ov_dark,
                        mean_light=mean_light,
                        mean_dark=mean_dark,
                        dark_forbidden_hex_count=len(dark_forbidden_hexes),
                        bundle_http_status=diag_st,
                        bundle_step_count=bundle_step_count,
                        in_bundle_pack=in_pack,
                        step_passed=(len(step_r8_errs) == 0),
                    )
                    expected_comp_size = (2476, 1400) if len(scan_files) >= 2 else (1748, 1400)
                    cw, ch, c_sz, c_cols, _c_mean, c_errs = _measure_png_stats(compare_path, expected_comp_size)
                    hard_errors.extend([f"{sid} compare PNG: {e}" for e in c_errs])

                    step_reports.append(
                        {
                            "index": idx_num,
                            "step": sid,
                            "section": sec_num,
                            "title": step_title,
                            "scan_files": list(scan_files),
                            "compare_png": compare_path,
                            "compare_size": [cw, ch],
                            "compare_bytes": c_sz,
                            "compare_distinct_colors": c_cols,
                            "raw_light_png": light_raw_path,
                            "raw_light_bytes": l_sz,
                            "raw_light_mean_rgb": mean_light,
                            "raw_dark_png": dark_raw_path,
                            "raw_dark_bytes": d_sz,
                            "raw_dark_mean_rgb": mean_dark,
                            "expected_part_count": len(exp_codes),
                            "rendered_part_count": len(info_light["codes"]),
                            "in_bundle_pack": in_pack,
                            "dom_bundle_binding_ratio": round(binding_ratio, 3),
                            "overlap_light_px2": ov_light,
                            "overlap_dark_px2": ov_dark,
                            "dark_forbidden_hexes": dark_forbidden_hexes,
                            "r8_errors": step_r8_errs,
                        }
                    )

                set_theme(page, "light")
            finally:
                ctx.close()
                browser.close()

        if console_errors:
            hard_errors.append(f"console_errors={len(console_errors)}")
        if page_errors:
            hard_errors.append(f"page_errors={len(page_errors)}")
        if http_errors:
            hard_errors.append(f"http_errors={len(http_errors)}")

        r8_contract_passed = len(r8_contract_errors) == 0
        passed = (len(hard_errors) == 0) and (r8_contract_passed if strict_r8 else True)

        report = {
            "base_url": base_url,
            "spawned_local_server": spawned_local,
            "viewport": VIEWPORT,
            "out_dir": out_dir,
            "strict_r8": strict_r8,
            "steps_captured": len(step_reports),
            "bundle_http_status": diag_st,
            "bundle_bytes": bundle_bytes,
            "bundle_gzip_bytes": bundle_gzip_bytes,
            "bundle_step_count": bundle_step_count,
            "bundle_js_bytes": bundle_js_bytes,
            "bundle_js_data_image_count": bundle_js_data_image_count,
            "forbidden_clutter": forbidden_clutter_found,
            "console_errors": console_errors,
            "page_errors": page_errors,
            "http_errors": http_errors,
            "max_callout_overlap_px2": round(max_callout_overlap_px2, 2),
            "hard_errors": hard_errors,
            "r8_contract_passed": r8_contract_passed,
            "r8_contract_errors": r8_contract_errors,
            "passed": passed,
            "steps": step_reports,
        }
        report_path = os.path.join(out_dir, "report.json")
        with open(report_path, "w", encoding="utf-8") as fh:
            json.dump(report, fh, ensure_ascii=False, indent=2)

        print(
            json.dumps(
                {
                    "out_dir": out_dir,
                    "report_json": report_path,
                    "steps_captured": len(step_reports),
                    "strict_r8": strict_r8,
                    "bundle_http_status": diag_st,
                    "bundle_step_count": bundle_step_count,
                    "max_callout_overlap_px2": round(max_callout_overlap_px2, 2),
                    "hard_errors": len(hard_errors),
                    "r8_contract_passed": r8_contract_passed,
                    "passed": passed,
                },
                ensure_ascii=False,
            )
        )
        return 0 if passed else 1
    finally:
        _terminate_servers()


if __name__ == "__main__":
    raise SystemExit(main())
