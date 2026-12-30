#!/usr/bin/env python3
"""
Deterministic 1440×900 Playwright SwiftShader WebGL2 Screenshot & Telemetry Capture
for Round 6 Multi-Kit Mecha Studio (Light + Dark + Kit #2 verification).

Captures 11 mandatory (+ 2 optional = 13 total) 1440×900 PNGs in optimal 2-kit build order:
  1. 01_hangar_light.png              — `/` Titanium Matte Light
  2. 05_hangar_dark.png               — `/` Graphite Dark
  3. 02_rx93_3d_light.png             — `/kit/rx93-nu-verka` Xưởng 3D Light (drawer collapsed)
  4. 13_rx93_steps_drawer_light.png   — `/kit/rx93-nu-verka` Xưởng 3D Light (drawer open, optional)
  5. 03_rx93_2d_light.png             — `/kit/rx93-nu-verka` Sách 2D Light
  6. 12_rx93_orig_ref_modal_light.png — `/kit/rx93-nu-verka` Sách 2D `#origRefModal` (optional)
  7. 04_rx93_runners_light.png        — `/kit/rx93-nu-verka` Kho Vỉ Light (`A8` centered)
  8. 08_rx93_runners_dark.png         — `/kit/rx93-nu-verka` Kho Vỉ Dark (`A8` centered)
  9. 07_rx93_2d_dark.png              — `/kit/rx93-nu-verka` Sách 2D Dark
 10. 06_rx93_3d_dark.png              — `/kit/rx93-nu-verka` Xưởng 3D Dark
 11. 09_rx78_3d_light.png             — `/kit/rx78-beyond-global` Kit #2 Xưởng 3D Light
 12. 10_rx78_2d_light.png             — `/kit/rx78-beyond-global` Kit #2 Sách 2D Light
 13. 11_rx78_runners_light.png        — `/kit/rx78-beyond-global` Kit #2 Kho Vỉ Light (`SB-13`)

Validates every PNG with Pillow, enforces 0 console errors, 0 page errors, 0 HTTP >= 400,
0 forbidden clutter selectors, and 0px² Xưởng 3D HUD overlap, writes `<out_dir>/report.json`,
and exits non-zero if any check fails.
"""

from __future__ import annotations

import sys

sys.dont_write_bytecode = True

import argparse
import atexit
import glob
import json
import os
import shutil
import signal
import socket
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Set, Tuple

os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = "/home/antigravity"
DEFAULT_OUT_DIR = "/home/antigravity/tests/e2e/screenshots_r6"
VIEWPORT = {"width": 1440, "height": 900}

_ACTIVE_PGIDS: Set[int] = set()
_ACTIVE_PROCS: Dict[int, subprocess.Popen[Any]] = {}
_HANDLING_SIGTERM = False


def _purge_local_pycache() -> None:
    shutil.rmtree(os.path.join(_THIS_DIR, "__pycache__"), ignore_errors=True)


atexit.register(_purge_local_pycache)


def _parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Capture deterministic 1440x900 Playwright SwiftShader WebGL2 screenshots and "
            "telemetry (report.json) for Round 6 Multi-Kit Mecha Studio."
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
        help=f"Output directory for PNG screenshots and report.json (default: {DEFAULT_OUT_DIR}).",
    )
    parser.add_argument(
        "--timeout-ms",
        type=int,
        default=30000,
        help="Playwright screenshot & wait timeout in milliseconds (default: 30000).",
    )
    parser.add_argument(
        "--skip-optional",
        action="store_true",
        help="Skip optional shots 12 (#origRefModal) and 13 (#stepsDrawer open), capturing only the 11 mandatory shots.",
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
        scratch_dir = f"/home/antigravity/.gemini/jetski/scratch/teamwork_tmp/r6_screenshots_{os.getpid()}"
        os.makedirs(scratch_dir, exist_ok=True)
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
                req = urllib.request.Request(url, headers={"User-Agent": "r6-screenshots/1.0"})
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


def _validate_png(path: str) -> Tuple[int, int, int, int, List[str]]:
    from PIL import Image

    errors: List[str] = []
    size_bytes = os.path.getsize(path) if os.path.exists(path) else 0
    if size_bytes <= 5000:
        errors.append(f"PNG file too small ({size_bytes} bytes <= 5000)")
    with Image.open(path) as img:
        fmt = img.format
        w, h = img.size
        if fmt != "PNG":
            errors.append(f"Expected PNG format, got {fmt!r}")
        if (w, h) != (1440, 900):
            errors.append(f"Expected 1440x900 dimensions, got {w}x{h}")
        rgb = img.convert("RGB")
        # Sample central viewport crop to prove non-blank composited frame
        crop = rgb.crop((180, 110, 1260, 790)).resize((180, 114))
        quant = {(r >> 4, g >> 4, b >> 4) for (r, g, b) in crop.getdata()}
        distinct_colors = len(quant)
        if distinct_colors <= 15:
            errors.append(f"Captured frame looks blank/flat ({distinct_colors} distinct quantized RGB colors <= 15)")
    return w, h, size_bytes, distinct_colors, errors


def _take_screenshot_with_retry(page: Any, out_path: str, timeout_ms: int, wait_raf_fn: Any) -> None:
    wait_raf_fn(page, 3)
    try:
        page.screenshot(path=out_path, full_page=False, animations="allow", timeout=timeout_ms)
    except Exception:
        wait_raf_fn(page, 2)
        page.screenshot(path=out_path, full_page=False, animations="allow", timeout=timeout_ms)


def _wait_webgl_rendered(page: Any, sample_fn: Any, min_alpha: int = 200, max_wait_s: float = 5.0) -> Dict[str, Any]:
    deadline = time.perf_counter() + max_wait_s
    last = sample_fn(page)
    while last.get("nonZeroAlpha", 0) <= min_alpha and time.perf_counter() < deadline:
        page.wait_for_timeout(120)
        last = sample_fn(page)
    return last


def _wait_visible_images_loaded(page: Any, timeout_ms: int) -> None:
    page.wait_for_function(
        """() => {
            const vw = window.innerWidth || document.documentElement.clientWidth || 1440;
            const vh = window.innerHeight || document.documentElement.clientHeight || 900;
            const imgs = Array.from(document.querySelectorAll('img')).filter(img => {
                if (img.hidden || img.offsetWidth <= 0) return false;
                const cs = window.getComputedStyle(img);
                if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                const r = img.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0) return false;
                return r.bottom >= 0 && r.top <= vh && r.right >= 0 && r.left <= vw;
            });
            return imgs.every(img => img.complete && img.naturalWidth > 0);
        }""",
        timeout=timeout_ms,
    )


def _collect_forbidden_clutter(page: Any, selectors: Tuple[str, ...]) -> Dict[str, int]:
    return page.evaluate(
        """(sels) => {
            const found = {};
            for (const s of sels) {
                const n = document.querySelectorAll(s).length;
                if (n > 0) found[s] = n;
            }
            return found;
        }""",
        list(selectors),
    )


def _mean_rgb_of_selector(page: Any, selector: str) -> Optional[float]:
    info = page.evaluate(
        """(sel) => {
            const els = Array.from(document.querySelectorAll(sel));
            const el = els.find(e => {
                if (e.hidden) return false;
                const cs = window.getComputedStyle(e);
                if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                const r = e.getBoundingClientRect();
                return r.width > 1 && r.height > 1;
            });
            if (!el) return null;
            const theme = (document.documentElement.dataset.theme || 'light').toLowerCase();
            const layers = [];
            let cur = el;
            while (cur) {
                const bg = window.getComputedStyle(cur).backgroundColor;
                if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
                    layers.push(bg);
                    const mComma = bg.match(/^rgba?\\([^,]+,[^,]+,[^,]+,\\s*([\\d.]+)(%?)\\s*\\)$/i);
                    const mSlash = bg.match(/\\/\\s*([\\d.]+)(%?)\\s*\\)$/);
                    const m = mComma || mSlash;
                    let alpha = 1.0;
                    if (m) {
                        alpha = parseFloat(m[1]);
                        if (m[2] === '%') alpha /= 100.0;
                    }
                    if (alpha >= 0.999) break;
                }
                cur = cur.parentElement;
            }
            return { theme, layers };
        }""",
        selector,
    )
    if not info:
        return None
    from helpers import composite_color_layers

    base_rgb = (17, 19, 23) if info["theme"] == "dark" else (255, 255, 255)
    r, g, b = composite_color_layers(info["layers"], base_rgb)
    return (r + g + b) / 3.0


def main(argv: Optional[List[str]] = None) -> int:
    # Parse CLI arguments FIRST so `--help` exits 0 immediately with zero browser/scratch side effects
    args = _parse_args(argv)

    _setup_runtime_environment()
    atexit.register(_terminate_servers)
    signal.signal(signal.SIGTERM, _on_sigterm)

    from playwright.sync_api import sync_playwright
    from helpers import (
        DEFAULT_KIT_ID,
        FORBIDDEN_CLUTTER_SELECTORS,
        KIT2_ID,
        call_studio_debug,
        close_orig_ref_modal,
        collect_3d_hud_overlaps,
        ensure_steps_drawer_closed,
        ensure_steps_drawer_open,
        get_kit_info,
        open_orig_ref_modal,
        open_step_in_2d_manual,
        pick_first,
        sample_webgl_canvas,
        set_theme,
        switch_main_tab,
        wait_hangar_ready,
        wait_raf_frames,
        wait_workshop_ready,
    )

    os.makedirs(args.out_dir, exist_ok=True)
    timeout_ms = int(args.timeout_ms)

    console_errors: List[str] = []
    page_errors: List[str] = []
    http_errors: List[Dict[str, Any]] = []
    shot_reports: List[Dict[str, Any]] = []
    max_hud_overlap = 0.0

    try:
        if args.base_url:
            base_url = _normalize_base_url(args.base_url)
            _wait_http_ready([f"{base_url}/"], timeout=15.0)
        else:
            base_url = _start_ephemeral_server()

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
            ctx.route(
                "https://fonts.googleapis.com/**",
                lambda r: r.fulfill(status=200, content_type="text/css", body=""),
            )
            ctx.route(
                "https://fonts.gstatic.com/**",
                lambda r: r.fulfill(status=204, body=""),
            )
            ctx.set_default_timeout(max(35000, timeout_ms))
            ctx.set_default_navigation_timeout(max(45000, timeout_ms))

            page = ctx.new_page()
            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.on(
                "response",
                lambda resp: http_errors.append({"url": resp.url, "status": resp.status})
                if resp.status >= 400
                else None,
            )

            def record_shot(
                filename: str,
                route: str,
                theme: str,
                is_3d: bool = False,
                min_webgl_alpha: int = 200,
                extra_checks: Optional[List[str]] = None,
            ) -> None:
                nonlocal max_hud_overlap
                out_path = os.path.join(args.out_dir, filename)
                errors: List[str] = list(extra_checks or [])
                webgl_alpha: Optional[int] = None
                hud_overlaps: List[Dict[str, Any]] = []

                if is_3d:
                    px = _wait_webgl_rendered(page, sample_webgl_canvas, min_alpha=min_webgl_alpha)
                    webgl_alpha = int(px.get("nonZeroAlpha", 0))
                    if webgl_alpha <= min_webgl_alpha:
                        errors.append(f"WebGL2 nonZeroAlpha={webgl_alpha} <= {min_webgl_alpha}")
                    hud_overlaps = collect_3d_hud_overlaps(page)
                    for ov in hud_overlaps:
                        max_hud_overlap = max(max_hud_overlap, float(ov.get("area_px2", 0.0)))
                    if hud_overlaps:
                        errors.append(f"HUD overlaps detected: {hud_overlaps}")
                else:
                    try:
                        _wait_visible_images_loaded(page, timeout_ms)
                    except Exception as exc:
                        errors.append(f"Visible image readiness check failed: {exc}")

                clutter = _collect_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)
                if clutter:
                    errors.append(f"Forbidden clutter selectors present: {clutter}")

                _take_screenshot_with_retry(page, out_path, timeout_ms, wait_raf_frames)
                w, h, nbytes, distinct_colors, png_errs = _validate_png(out_path)
                errors.extend(png_errs)

                shot_reports.append(
                    {
                        "file": filename,
                        "path": out_path,
                        "route": route,
                        "theme": theme,
                        "width": w,
                        "height": h,
                        "bytes": nbytes,
                        "distinct_colors": distinct_colors,
                        "webgl_non_zero_alpha": webgl_alpha,
                        "hud_overlaps": hud_overlaps,
                        "forbidden_clutter": clutter,
                        "checks_passed": len(errors) == 0,
                        "errors": errors,
                    }
                )

            # 1. Hangar Catalog — Titanium Matte Light
            page.goto(f"{base_url}/", wait_until="domcontentloaded")
            wait_hangar_ready(page, timeout=timeout_ms)
            set_theme(page, "light")
            record_shot("01_hangar_light.png", "/", "light", is_3d=False)

            # 2. Hangar Catalog — Graphite Dark
            set_theme(page, "dark")
            record_shot("05_hangar_dark.png", "/", "dark", is_3d=False)
            set_theme(page, "light")

            # 3. RX-93 Xưởng 3D — Titanium Matte Light (drawer collapsed)
            page.goto(f"{base_url}/kit/{DEFAULT_KIT_ID}", wait_until="domcontentloaded")
            wait_workshop_ready(page, expected_kit_id=DEFAULT_KIT_ID, timeout=timeout_ms)
            ensure_steps_drawer_closed(page)
            record_shot("02_rx93_3d_light.png", f"/kit/{DEFAULT_KIT_ID}", "light", is_3d=True, min_webgl_alpha=300)

            # 4. (Optional) RX-93 Xưởng 3D Light — Grouped Steps Drawer open
            if not args.skip_optional:
                ensure_steps_drawer_open(page)
                trunc = page.evaluate(
                    """() => Array.from(document.querySelectorAll('#stepsDrawer .drawer-step-title'))
                        .filter(el => el.offsetWidth > 0 && el.scrollWidth > el.clientWidth + 2)
                        .map(el => (el.textContent || '').trim())"""
                )
                extra = [f"Truncated drawer titles: {trunc[:5]}"] if trunc else []
                record_shot(
                    "13_rx93_steps_drawer_light.png",
                    f"/kit/{DEFAULT_KIT_ID}",
                    "light",
                    is_3d=True,
                    min_webgl_alpha=250,
                    extra_checks=extra,
                )
                ensure_steps_drawer_closed(page)

            # 5. RX-93 Sách 2D — Titanium Matte Light
            open_step_in_2d_manual(page, "1-1")
            record_shot("03_rx93_2d_light.png", f"/kit/{DEFAULT_KIT_ID}#2d", "light", is_3d=False)

            # 6. (Optional) RX-93 Sách 2D Light — #origRefModal open
            if not args.skip_optional:
                open_orig_ref_modal(page, step_id="1-1")
                nw = page.evaluate("() => document.getElementById('origRefImg')?.naturalWidth || 0")
                extra = [f"#origRefImg naturalWidth={nw} <= 400"] if nw <= 400 else []
                record_shot(
                    "12_rx93_orig_ref_modal_light.png",
                    f"/kit/{DEFAULT_KIT_ID}#orig-ref",
                    "light",
                    is_3d=False,
                    extra_checks=extra,
                )
                close_orig_ref_modal(page)

            # 7. RX-93 Kho Vỉ — Titanium Matte Light (`A8` scrolled cleanly into center)
            switch_main_tab(page, "runners")
            page.evaluate(
                """() => {
                    const card = document.querySelector('.runner-insp-card[data-runner-card="A8"]');
                    if (card) card.scrollIntoView({ block: 'center', inline: 'nearest' });
                }"""
            )
            record_shot("04_rx93_runners_light.png", f"/kit/{DEFAULT_KIT_ID}#runners", "light", is_3d=False)

            # 8. RX-93 Kho Vỉ — Graphite Dark (`A8` in view)
            set_theme(page, "dark")
            tray_mean = _mean_rgb_of_selector(page, ".runner-card-visual")
            if tray_mean is None:
                extra_r_dark = ["Missing visible .runner-card-visual element on Dark Kho Vỉ shot"]
            elif tray_mean >= 65.0:
                extra_r_dark = [f"Dark runner tray RGB mean too bright ({tray_mean:.1f} >= 65)"]
            else:
                extra_r_dark = []
            record_shot(
                "08_rx93_runners_dark.png",
                f"/kit/{DEFAULT_KIT_ID}#runners",
                "dark",
                is_3d=False,
                extra_checks=extra_r_dark,
            )

            # 9. RX-93 Sách 2D — Graphite Dark
            open_step_in_2d_manual(page, "1-1")
            sheet_mean = _mean_rgb_of_selector(page, "#pdf2d-step-1-1")
            if sheet_mean is None:
                sheet_mean = _mean_rgb_of_selector(page, ".pdf-sheet")
            if sheet_mean is None:
                extra_2d_dark = ["Missing visible #pdf2d-step-1-1 / .pdf-sheet element on Dark Sách 2D shot"]
            elif sheet_mean >= 60.0:
                extra_2d_dark = [f"Dark Sách 2D sheet RGB mean too bright ({sheet_mean:.1f} >= 60)"]
            else:
                extra_2d_dark = []
            record_shot(
                "07_rx93_2d_dark.png",
                f"/kit/{DEFAULT_KIT_ID}#2d",
                "dark",
                is_3d=False,
                extra_checks=extra_2d_dark,
            )

            # 10. RX-93 Xưởng 3D — Graphite Dark (then restore Light)
            switch_main_tab(page, "3d")
            record_shot("06_rx93_3d_dark.png", f"/kit/{DEFAULT_KIT_ID}", "dark", is_3d=True, min_webgl_alpha=300)
            set_theme(page, "light")

            # 11. Kit #2 (`rx78-beyond-global`) Xưởng 3D — Titanium Matte Light
            page.goto(f"{base_url}/kit/{KIT2_ID}", wait_until="domcontentloaded")
            wait_workshop_ready(page, expected_kit_id=KIT2_ID, timeout=timeout_ms)
            ensure_steps_drawer_closed(page)
            extra_kit2: List[str] = []
            k2_info = get_kit_info(page)
            if k2_info.get("id") != KIT2_ID:
                extra_kit2.append(f"Expected active kit {KIT2_ID!r}, got {k2_info.get('id')!r}")
            top_txt = page.locator("#workshopTopBar").first.text_content() or ""
            for leak in ("RX-93", "/ 96", "37 Runner"):
                if leak in top_txt:
                    extra_kit2.append(f"Hardcoded RX-93 leak {leak!r} in #workshopTopBar on Kit #2")
            record_shot(
                "09_rx78_3d_light.png",
                f"/kit/{KIT2_ID}",
                "light",
                is_3d=True,
                min_webgl_alpha=200,
                extra_checks=extra_kit2,
            )

            # 12. Kit #2 Sách 2D — Titanium Matte Light
            k2_first_step = str(
                pick_first(call_studio_debug(page, "getState"), "currentStep", "stepId", "step", default="1-1")
            )
            open_step_in_2d_manual(page, k2_first_step)
            record_shot("10_rx78_2d_light.png", f"/kit/{KIT2_ID}#2d", "light", is_3d=False)

            # 13. Kit #2 Kho Vỉ — Titanium Matte Light (`SB-13` visible)
            switch_main_tab(page, "runners")
            sb13_cnt = page.locator('.runner-insp-card[data-runner-card="SB-13"]').count()
            extra_sb13 = ["Missing SB-13 card on RX-78 Kho Vỉ"] if sb13_cnt == 0 else []
            record_shot(
                "11_rx78_runners_light.png",
                f"/kit/{KIT2_ID}#runners",
                "light",
                is_3d=False,
                extra_checks=extra_sb13,
            )

            ctx.close()
            browser.close()
    finally:
        _terminate_servers()

    all_shots_ok = all(s["checks_passed"] for s in shot_reports) and len(shot_reports) >= (
        11 if args.skip_optional else 13
    )
    passed = (
        all_shots_ok
        and len(console_errors) == 0
        and len(page_errors) == 0
        and len(http_errors) == 0
        and max_hud_overlap <= 0.5
    )

    report = {
        "base_url": base_url,
        "viewport": VIEWPORT,
        "out_dir": args.out_dir,
        "shots_captured": len(shot_reports),
        "console_errors": console_errors,
        "page_errors": page_errors,
        "http_errors": http_errors,
        "max_hud_overlap_px2": round(max_hud_overlap, 2),
        "passed": passed,
        "shots": shot_reports,
    }
    report_path = os.path.join(args.out_dir, "report.json")
    with open(report_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2, ensure_ascii=False)

    if not passed:
        sys.stderr.write(
            f"R6 screenshot capture FAILED (shots={len(shot_reports)}, console_errors={len(console_errors)}, "
            f"page_errors={len(page_errors)}, http_errors={len(http_errors)}, "
            f"max_hud_overlap_px2={max_hud_overlap:.2f}). See {report_path}\n"
        )
        return 1

    print(
        f"R6 screenshot capture PASSED: {len(shot_reports)} screenshots saved to {args.out_dir} "
        f"(0 console/page/HTTP errors, max_hud_overlap_px2={max_hud_overlap:.2f}). Report: {report_path}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
