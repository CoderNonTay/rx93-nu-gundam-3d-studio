#!/usr/bin/env python3
"""
Deterministic 1440×900 Playwright SwiftShader WebGL 2.0 15-Shot Visual Comparison & Telemetry
Harness for Round 7 Part-Accurate 96-Step / 508-Tuple RX-93 ν Gundam GK Overhaul (`R7-E2E` / `R7-M5`).

Captures all 15 canonical comparison views across Sections 1–12 + `<out_dir>/report.json`:
  01. 01_sec01_head_3d_vs_2d.png             — Sec 01 (`1-3` Head 3D + 2D callout parity telemetry)
  02. 02_sec02_torso_2_9_3d.png              — Sec 02 (`2-10` Layered Torso & Psycho-Frame Cockpit)
  03. 03_sec03_shoulder_3_12_sub1.png        — Sec 03 (`3-12` isolated at `①` Front Flap fly-in `t=0.42`)
  04. 04_sec03_shoulder_3_12_sub2.png        — Sec 03 (`3-12` isolated at `②` Rear Flap fly-in `t=0.68`)
  05. 05_sec03_shoulder_3_12_sub3.png        — Sec 03 (`3-12` isolated at `③` Roof Crown fly-in `t=0.90`)
  06. 06_sec03_shoulder_3_12_assembled_3d.png— Sec 03 (`3-12` assembled `t=1.00`, 12 GK parts + `0.0 px²` badges)
  07. 07_sec03_shoulder_3_12_sach2d.png      — Sec 03 (`3-12` in `Sách 2D`, all 12 `.bp-callout` codes)
  08. 08_sec03_shoulder_chest_seal_3_16.png  — Sec 03 (`3-16` spherical collar shrouds sealing chest peg)
  09. 09_sec04_waist_skirts_4_8.png          — Sec 04 (`4-10` Asymmetric GK Front/Side/Rear Skirts)
  10. 10_sec05_legs_calves_boots_5_12.png    — Sec 05 (`5-12` Bell-Bottom Calves & White/Navy/Yellow Boots)
  11. 11_sec06_backpack_engines_6_7.png      — Sec 06 (`6-7` Dual Engine Pods & 4× 6-Layer Verniers)
  12. 12_sec07_10_weapons_shield.png         — Sec 07–10 (Bazooka, Rifle, Pink Beam Saber & Split-Wing Shield)
  13. 13_sec11_dock_and_funnels_attack.png   — Sec 11 (`11-4` 12-Bay Floor Dock & 12 Fin Funnels C-Fold Attack)
  14. 14_sec12_fullkit_front_3q.png          — Sec 12 (`fullkit` Hero 3/4 Front Pose matching reference photo)
  15. 15_sec12_fullkit_xray_ghost.png        — Sec 12 (`fullkit` `ghost` X-Ray revealing unbroken inner skeleton)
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
DEFAULT_OUT_DIR = "/home/antigravity/tests/e2e/screenshots_r7"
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
            "Capture deterministic 1440x900 Playwright SwiftShader WebGL2 15-shot visual "
            "comparison screenshots and Round 7 fidelity telemetry (report.json)."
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
        default=45000,
        help="Playwright screenshot & readiness timeout in milliseconds (default: 45000).",
    )
    parser.add_argument(
        "--allow-pre-r7",
        action="store_true",
        help=(
            "Allow dry-running before R7-M4 lands: record r7_contract_passed & r7_contract_errors "
            "transparently in report.json while gating exit code on PNG, HTTP, console, clutter, and HUD overlap."
        ),
    )
    parser.add_argument(
        "--strict-r7",
        action="store_true",
        help="Force strict Round 7 contract enforcement (default unless --allow-pre-r7 is passed without --strict-r7).",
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
        scratch_dir = os.path.join(base_scratch, f"r7_screenshots_{os.getpid()}")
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
                req = urllib.request.Request(url, headers={"User-Agent": "r7-comparison-screenshots/1.0"})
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
        crop = rgb.crop((180, 110, 1260, 790)).resize((180, 114))
        raw_rgb = crop.tobytes()
        quant = {
            (raw_rgb[i] >> 4, raw_rgb[i + 1] >> 4, raw_rgb[i + 2] >> 4)
            for i in range(0, len(raw_rgb) - 2, 3)
        }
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
    last = sample_fn(page, patch_size=480)
    while last.get("nonZeroAlpha", 0) <= min_alpha and time.perf_counter() < deadline:
        page.wait_for_timeout(120)
        last = sample_fn(page, patch_size=480)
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


def _probe_model_info_graceful(page: Any, wait_ms: int = 12000) -> Tuple[Dict[str, Any], List[str]]:
    """Wait for async GLB load on RX-93 and evaluate Round 7 `getModelInfo()` contract without JS crashes."""
    deadline = time.perf_counter() + (wait_ms / 1000.0)
    info: Dict[str, Any] = {}
    while time.perf_counter() < deadline:
        snap = page.evaluate(
            """() => {
                const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                if (!dbg || typeof dbg.getModelInfo !== 'function') return { missing: true };
                try {
                    return { ok: true, info: dbg.getModelInfo() || {} };
                } catch (e) {
                    return { err: String(e) };
                }
            }"""
        )
        if snap.get("missing"):
            return {}, ["window.__MECHA_STUDIO_DEBUG__.getModelInfo() is missing"]
        if snap.get("err"):
            return {}, [f"getModelInfo() threw: {snap['err']}"]
        info = snap.get("info") or {}
        if info.get("upgradedFromGLB") is True:
            break
        if info.get("glbLoaded") is True and "upgradedFromGLB" not in info:
            break
        page.wait_for_timeout(50)

    errs: List[str] = []
    if info.get("upgradedFromGLB") is not True:
        errs.append(f"getModelInfo().upgradedFromGLB !== true (got {info.get('upgradedFromGLB')!r})")
    if info.get("kitId") != "rx93-nu-verka":
        errs.append(f"getModelInfo().kitId !== 'rx93-nu-verka' (got {info.get('kitId')!r})")
    cov_steps = info.get("coveredPhysicalSteps")
    cov_steps_n = len(cov_steps) if isinstance(cov_steps, list) else cov_steps
    if cov_steps_n != 90:
        errs.append(f"getModelInfo().coveredPhysicalSteps != 90 (got {cov_steps!r})")
    if info.get("coveredPartCodesCount") != 508:
        errs.append(f"getModelInfo().coveredPartCodesCount != 508 (got {info.get('coveredPartCodesCount')!r})")
    phantom = info.get("phantomSteps")
    if not isinstance(phantom, list) or len(phantom) != 0:
        errs.append(f"getModelInfo().phantomSteps != [] (got {phantom!r})")
    if info.get("emptyPartGroups") != 0:
        errs.append(f"getModelInfo().emptyPartGroups != 0 (got {info.get('emptyPartGroups')!r})")
    drift = info.get("maxHomeBoxDrift")
    if not isinstance(drift, (int, float)) or isinstance(drift, bool) or not (0.0 <= float(drift) < 0.15):
        errs.append(f"getModelInfo().maxHomeBoxDrift not in [0, 0.15) (got {drift!r})")
    return info, errs


def _probe_step_audit_graceful(page: Any, step_id: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    res = page.evaluate(
        """(sid) => {
            const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
            if (!dbg || typeof dbg.getStepAudit !== 'function') {
                return { missing: true };
            }
            try {
                return { ok: true, data: dbg.getStepAudit(sid) };
            } catch (e) {
                return { err: String(e) };
            }
        }""",
        step_id,
    )
    if res.get("missing"):
        return None, "window.__MECHA_STUDIO_DEBUG__.getStepAudit(stepId) is undefined"
    if res.get("err"):
        return None, f"getStepAudit({step_id!r}) threw: {res['err']}"
    return res.get("data"), None


def _select_cam_preset(page: Any, angle: str, wait_camera_settled_fn: Any) -> None:
    btn = page.locator(f'#camPresetsDock [data-cam-angle="{angle}"]').first
    if btn.count() > 0 and btn.is_visible():
        btn.click()
        page.wait_for_timeout(320)
        wait_camera_settled_fn(page)


def main(argv: Optional[List[str]] = None) -> int:
    # Parse CLI arguments FIRST so `--help` exits 0 immediately with zero browser/scratch side effects
    args = _parse_args(argv)
    strict_r7 = True if args.strict_r7 else (not args.allow_pre_r7)

    _setup_runtime_environment()
    atexit.register(_terminate_servers)
    signal.signal(signal.SIGTERM, _on_sigterm)

    from playwright.sync_api import sync_playwright
    from helpers import (
        DEFAULT_KIT_ID,
        FORBIDDEN_CLUTTER_SELECTORS,
        WORKSHOP_3D_HUD_SELECTORS,
        as_xyz,
        call_studio_debug,
        close_studio_options_if_open,
        collect_3d_hud_overlaps,
        compute_rect_overlap_area,
        decal_visible_count,
        decompress_body,
        ensure_steps_drawer_closed,
        ensure_studio_options_open,
        extract_funnel_deployed_count,
        get_2d_step_svg,
        http_fetch,
        is_control_checked,
        jump_to_step_3d,
        open_step_in_2d_manual,
        orbit_drag_canvas,
        pick_first,
        sample_webgl_canvas,
        set_color_mode_3d,
        set_decal_mode_2d,
        set_decal_mode_3d,
        set_funnel_attack_3d,
        set_isolate_step_3d,
        set_stage_mode_3d,
        set_step_anim_progress,
        set_theme,
        set_xray_mode_3d,
        switch_main_tab,
        toggle_timeline_play,
        vec_dist,
        wait_raf_frames,
        wait_workshop_ready,
        wheel_zoom_canvas,
    )

    def fetch_rx93_kit_json(b_url: str) -> Dict[str, Any]:
        st, hdrs, raw = http_fetch(b_url, "/kits/rx93-nu-verka/kit.json")
        if st != 200:
            raise RuntimeError(f"HTTP {st} fetching /kits/rx93-nu-verka/kit.json")
        return json.loads(decompress_body(hdrs, raw).decode("utf-8"))

    def derive_rx93_kit_ground_truth(kit_data: Dict[str, Any]) -> Dict[str, Any]:
        step_part_codes: Dict[str, List[str]] = {}
        for sec in kit_data.get("sections") or []:
            for st_obj in sec.get("steps") or []:
                sid = str(st_obj["step"])
                codes_ordered: List[str] = []
                seen: Set[str] = set()
                for r_code, p_id, _qty in (st_obj.get("parts") or []):
                    c = f"{r_code}({p_id})"
                    if c not in seen:
                        seen.add(c)
                        codes_ordered.append(c)
                step_part_codes[sid] = codes_ordered
        return {"step_part_codes": step_part_codes}

    def wait_camera_settled(p: Any, max_frames: int = 36, eps: float = 1e-4) -> Dict[str, Any]:
        prev_pos: Optional[Tuple[float, float, float]] = None
        prev_tgt: Optional[Tuple[float, float, float]] = None
        streak = 0
        last_cam: Dict[str, Any] = {}
        for _ in range(max_frames):
            wait_raf_frames(p, 1)
            last_cam = call_studio_debug(p, "getCameraInfo")
            pos = as_xyz(pick_first(last_cam, "position", "camPos", "cameraPos"))
            tgt = as_xyz(pick_first(last_cam, "target", "pivot", "lookAt"))
            if prev_pos is not None and prev_tgt is not None:
                if vec_dist(pos, prev_pos) <= eps and vec_dist(tgt, prev_tgt) <= eps:
                    streak += 1
                    if streak >= 2:
                        return last_cam
                else:
                    streak = 0
            prev_pos = pos
            prev_tgt = tgt
        return last_cam

    def pause_and_scrub_3d(p: Any, pct: int) -> None:
        toggle_timeline_play(p, False)
        wait_camera_settled(p)
        set_step_anim_progress(p, pct)
        wait_raf_frames(p, 2)

    def set_part_labels_3d(p: Any, enabled: bool) -> None:
        ensure_studio_options_open(p)
        try:
            btn = p.locator("#studioOptionsPopover #btnToggleLabels").first
            if btn.count() > 0 and is_control_checked(btn) != enabled:
                btn.click()
                wait_raf_frames(p, 2)
        finally:
            close_studio_options_if_open(p)
            wait_raf_frames(p, 2)

    def set_sub_assembly_scope_3d(p: Any, enabled: bool) -> None:
        ensure_studio_options_open(p)
        try:
            btn = p.locator("#studioOptionsPopover #btnWorkshopScope").first
            if btn.count() > 0 and is_control_checked(btn) != enabled:
                btn.click()
                wait_raf_frames(p, 2)
        finally:
            close_studio_options_if_open(p)
            wait_raf_frames(p, 2)

    def capture_webgl_grid_signature(p: Any, stride: int = 3) -> Dict[str, Any]:
        return p.evaluate(
            """(stepStride) => new Promise((resolve) => {
                requestAnimationFrame(() => {
                    const c = document.getElementById('webglCanvas');
                    if (!c || c.width <= 0 || c.height <= 0) {
                        resolve({ samples: [] });
                        return;
                    }
                    const gl = c.getContext('webgl2');
                    if (!gl) {
                        resolve({ samples: [] });
                        return;
                    }
                    const w = c.width, h = c.height;
                    const buf = new Uint8Array(w * h * 4);
                    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
                    const s = Math.max(2, Number(stepStride) || 3);
                    const samples = [];
                    for (let y = 0; y < h; y += s) {
                        for (let x = 0; x < w; x += s) {
                            const idx = (y * w + x) * 4;
                            samples.push((buf[idx] << 24) | (buf[idx + 1] << 16) | (buf[idx + 2] << 8) | buf[idx + 3]);
                        }
                    }
                    resolve({ samples });
                });
            })""",
            stride,
        )

    def compute_webgl_grid_delta(sig_a: Dict[str, Any], sig_b: Dict[str, Any], channel_tol: int = 16) -> Dict[str, Any]:
        arr_a = sig_a.get("samples") or []
        arr_b = sig_b.get("samples") or []
        if not arr_a or len(arr_a) != len(arr_b):
            return {"changedPixels": 0}
        changed = 0
        for pa, pb in zip(arr_a, arr_b):
            ua = int(pa) & 0xFFFFFFFF
            ub = int(pb) & 0xFFFFFFFF
            if ua == ub:
                continue
            l1 = (
                abs(((ua >> 24) & 0xFF) - ((ub >> 24) & 0xFF))
                + abs(((ua >> 16) & 0xFF) - ((ub >> 16) & 0xFF))
                + abs(((ua >> 8) & 0xFF) - ((ub >> 8) & 0xFF))
                + abs((ua & 0xFF) - (ub & 0xFF))
            )
            if l1 >= channel_tol:
                changed += 1
        return {"changedPixels": changed}

    def inspect_2d_step_blueprint(p: Any, step_id: str, auto_open: bool = True) -> Dict[str, Any]:
        if auto_open:
            get_2d_step_svg(p, step_id)
        info = p.evaluate(
            """(sid) => {
                const svg = document.querySelector(`#pdf2d-step-${sid} .diagram-2d-box svg`);
                if (!svg) return { calloutCount: 0, codes: [], labelRects: [] };
                const callouts = Array.from(svg.querySelectorAll('g.bp-callout'));
                const codes = [];
                const labelRects = [];
                callouts.forEach((g, idx) => {
                    const code = (g.getAttribute('data-part-code') || '').trim();
                    if (code) codes.push(code);
                    const texts = Array.from(g.querySelectorAll('text')).filter(t => (t.textContent || '').trim().length > 0);
                    if (texts.length > 0) {
                        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
                        for (const t of texts) {
                            const r = t.getBoundingClientRect();
                            if (r.width > 0.5 && r.height > 0.5) {
                                left = Math.min(left, r.left);
                                top = Math.min(top, r.top);
                                right = Math.max(right, r.right);
                                bottom = Math.max(bottom, r.bottom);
                            }
                        }
                        if (Number.isFinite(left) && right > left && bottom > top) {
                            labelRects.push({ idx, code, left, top, right, bottom, width: right - left, height: bottom - top });
                        }
                    }
                });
                return { calloutCount: callouts.length, codes, labelRects };
            }""",
            step_id,
        )
        rects = info["labelRects"]
        overlaps: List[Dict[str, Any]] = []
        for i in range(len(rects)):
            for j in range(i + 1, len(rects)):
                area = compute_rect_overlap_area(rects[i], rects[j])
                if area > 1.5:
                    overlaps.append({"a": rects[i]["code"], "b": rects[j]["code"], "area_px2": round(area, 2)})
        info["labelOverlaps"] = overlaps
        return info


    os.makedirs(args.out_dir, exist_ok=True)
    timeout_ms = int(args.timeout_ms)

    console_errors: List[str] = []
    page_errors: List[str] = []
    http_errors: List[Dict[str, Any]] = []
    shot_reports: List[Dict[str, Any]] = []
    r7_contract_errors: List[str] = []
    model_info_snapshot: Dict[str, Any] = {}
    max_hud_overlap = 0.0
    base_url = ""

    hud_selectors = (*WORKSHOP_3D_HUD_SELECTORS, "#animPhaseHint", ".part-callout-badge")

    try:
        if args.base_url:
            base_url = _normalize_base_url(args.base_url)
            _wait_http_ready([f"{base_url}/"], timeout=15.0)
        else:
            base_url = _start_ephemeral_server()

        gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))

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

            def dismiss_explain_and_popovers() -> None:
                close_studio_options_if_open(page)
                ensure_steps_drawer_closed(page)
                close_exp = page.locator("#workshopExplainBar [data-close-explain]").first
                if close_exp.count() > 0 and close_exp.is_visible():
                    close_exp.click()
                    wait_raf_frames(page, 1)

            def record_shot(
                filename: str,
                section_label: str,
                step_label: str,
                mode_label: str,
                route: str,
                is_3d: bool = True,
                min_webgl_alpha: int = 200,
                audit_step_id: Optional[str] = None,
                r7_checks: Optional[List[str]] = None,
                extra_telemetry: Optional[Dict[str, Any]] = None,
            ) -> None:
                nonlocal max_hud_overlap
                dismiss_explain_and_popovers()
                out_path = os.path.join(args.out_dir, filename)
                shot_ui_errors: List[str] = []
                shot_r7_errors: List[str] = list(r7_checks or [])
                webgl_alpha: Optional[int] = None
                hud_overlaps: List[Dict[str, Any]] = []
                step_audit_data: Optional[Dict[str, Any]] = None

                if is_3d:
                    px = _wait_webgl_rendered(page, sample_webgl_canvas, min_alpha=min_webgl_alpha)
                    webgl_alpha = int(px.get("nonZeroAlpha", 0))
                    if webgl_alpha <= min_webgl_alpha:
                        shot_ui_errors.append(f"WebGL2 nonZeroAlpha={webgl_alpha} <= {min_webgl_alpha}")
                    hud_overlaps = collect_3d_hud_overlaps(page, selectors=hud_selectors, max_area_px2=0.5)
                    for ov in hud_overlaps:
                        max_hud_overlap = max(max_hud_overlap, float(ov.get("area_px2", 0.0)))
                    if hud_overlaps:
                        shot_ui_errors.append(f"HUD/callout overlaps > 0.5px²: {hud_overlaps}")

                    if audit_step_id:
                        step_audit_data, audit_err = _probe_step_audit_graceful(page, audit_step_id)
                        if audit_err:
                            shot_r7_errors.append(f"{filename}: {audit_err}")
                        elif isinstance(step_audit_data, dict):
                            if (step_audit_data.get("missingPartCodes") or []) != []:
                                shot_r7_errors.append(
                                    f"{filename}: step {audit_step_id} missingPartCodes={step_audit_data.get('missingPartCodes')}"
                                )
                            if step_audit_data.get("emptyGroupCount") != 0:
                                shot_r7_errors.append(
                                    f"{filename}: step {audit_step_id} emptyGroupCount={step_audit_data.get('emptyGroupCount')}"
                                )
                else:
                    try:
                        _wait_visible_images_loaded(page, timeout_ms)
                    except Exception as exc:
                        shot_ui_errors.append(f"Visible image readiness check failed: {exc}")

                clutter = _collect_forbidden_clutter(page, FORBIDDEN_CLUTTER_SELECTORS)
                if clutter:
                    shot_ui_errors.append(f"Forbidden clutter selectors present: {clutter}")

                _take_screenshot_with_retry(page, out_path, timeout_ms, wait_raf_frames)
                w, h, nbytes, distinct_colors, png_errs = _validate_png(out_path)
                shot_ui_errors.extend(png_errs)

                for r_err in shot_r7_errors:
                    if r_err not in r7_contract_errors:
                        r7_contract_errors.append(r_err)

                effective_errors = shot_ui_errors + (shot_r7_errors if strict_r7 else [])
                entry: Dict[str, Any] = {
                    "file": filename,
                    "path": out_path,
                    "section": section_label,
                    "step": step_label,
                    "mode": mode_label,
                    "route": route,
                    "theme": "light",
                    "width": w,
                    "height": h,
                    "bytes": nbytes,
                    "distinct_colors": distinct_colors,
                    "webgl_non_zero_alpha": webgl_alpha,
                    "hud_overlaps": hud_overlaps,
                    "forbidden_clutter": clutter,
                    "step_audit": step_audit_data,
                    "r7_shot_contract_errors": shot_r7_errors,
                    "checks_passed": len(effective_errors) == 0,
                    "errors": effective_errors,
                }
                if extra_telemetry:
                    entry.update(extra_telemetry)
                shot_reports.append(entry)

            # Boot RX-93 Workshop in Titanium Matte Light
            kit_route = f"/kit/{DEFAULT_KIT_ID}"
            page.goto(f"{base_url}{kit_route}", wait_until="domcontentloaded")
            wait_workshop_ready(page, expected_kit_id=DEFAULT_KIT_ID, timeout=timeout_ms)
            set_theme(page, "light")
            ensure_steps_drawer_closed(page)

            model_info_snapshot, model_errs = _probe_model_info_graceful(page, wait_ms=14000)
            r7_contract_errors.extend(model_errs)

            set_color_mode_3d(page, "verified")
            set_xray_mode_3d(page, "off")
            set_decal_mode_3d(page, "step")
            set_part_labels_3d(page, True)

            # 01. Sec 01 — Head 1-3 3D (+ 1-3 Sách 2D parity telemetry)
            bp_13 = inspect_2d_step_blueprint(page, "1-3")
            exp_13 = set(gt["step_part_codes"]["1-3"])
            r7_01 = []
            if set(bp_13["codes"]) != exp_13:
                r7_01.append(f"01_sec01: 1-3 Sách 2D bp-callout {sorted(set(bp_13['codes']))} != {sorted(exp_13)}")
            switch_main_tab(page, "3d")
            jump_to_step_3d(page, "1-3")
            pause_and_scrub_3d(page, 100)
            _select_cam_preset(page, "hero", wait_camera_settled)
            record_shot(
                "01_sec01_head_3d_vs_2d.png",
                "Sec 01",
                "1-3",
                "3d_assemble",
                kit_route,
                is_3d=True,
                min_webgl_alpha=250,
                audit_step_id="1-3",
                r7_checks=r7_01,
                extra_telemetry={"sach2d_1_3_part_codes": bp_13["codes"]},
            )

            # 02. Sec 02 — Layered Torso & Psycho-Frame Cockpit (`2-10`)
            jump_to_step_3d(page, "2-10")
            pause_and_scrub_3d(page, 100)
            _select_cam_preset(page, "hero", wait_camera_settled)
            record_shot(
                "02_sec02_torso_2_9_3d.png",
                "Sec 02",
                "2-10",
                "3d_assemble",
                kit_route,
                is_3d=True,
                min_webgl_alpha=300,
                audit_step_id="2-10",
            )

            # 03..06. Sec 03 — Multi-Layer GK Shoulder `3-12` (`①` t=0.42 -> `②` t=0.68 -> `③` t=0.90 -> seated t=1.00)
            jump_to_step_3d(page, "3-12")
            toggle_timeline_play(page, False)
            set_isolate_step_3d(page, True)
            _select_cam_preset(page, "reset", wait_camera_settled)
            dismiss_explain_and_popovers()

            pause_and_scrub_3d(page, 42)
            sig_312_42 = capture_webgl_grid_signature(page, stride=3)
            record_shot(
                "03_sec03_shoulder_3_12_sub1.png",
                "Sec 03",
                "3-12@t=0.42",
                "3d_isolated_sub1",
                kit_route,
                is_3d=True,
                min_webgl_alpha=100,
                audit_step_id="3-12",
            )

            pause_and_scrub_3d(page, 68)
            sig_312_68 = capture_webgl_grid_signature(page, stride=3)
            d_03_04 = compute_webgl_grid_delta(sig_312_42, sig_312_68)["changedPixels"]
            r7_04 = [] if d_03_04 >= 10 else [f"04_sec03: 3-12 t=0.42->0.68 pixel delta too small ({d_03_04} < 10)"]
            record_shot(
                "04_sec03_shoulder_3_12_sub2.png",
                "Sec 03",
                "3-12@t=0.68",
                "3d_isolated_sub2",
                kit_route,
                is_3d=True,
                min_webgl_alpha=100,
                audit_step_id="3-12",
                r7_checks=r7_04,
                extra_telemetry={"grid_changed_pixels_vs_prev": d_03_04},
            )

            pause_and_scrub_3d(page, 90)
            sig_312_90 = capture_webgl_grid_signature(page, stride=3)
            d_04_05 = compute_webgl_grid_delta(sig_312_68, sig_312_90)["changedPixels"]
            r7_05 = [] if d_04_05 >= 10 else [f"05_sec03: 3-12 t=0.68->0.90 pixel delta too small ({d_04_05} < 10)"]
            record_shot(
                "05_sec03_shoulder_3_12_sub3.png",
                "Sec 03",
                "3-12@t=0.90",
                "3d_isolated_sub3",
                kit_route,
                is_3d=True,
                min_webgl_alpha=100,
                audit_step_id="3-12",
                r7_checks=r7_05,
                extra_telemetry={"grid_changed_pixels_vs_prev": d_04_05},
            )

            pause_and_scrub_3d(page, 100)
            sig_312_100 = capture_webgl_grid_signature(page, stride=3)
            d_05_06 = compute_webgl_grid_delta(sig_312_90, sig_312_100)["changedPixels"]
            r7_06: List[str] = []
            if d_05_06 < 10:
                r7_06.append(f"06_sec03: 3-12 t=0.90->1.00 pixel delta too small ({d_05_06} < 10)")
            a_312, _ = _probe_step_audit_graceful(page, "3-12")
            if isinstance(a_312, dict) and sorted(a_312.get("subOrdersPresent") or []) != [1, 2, 3]:
                r7_06.append(f"06_sec03: 3-12 subOrdersPresent={a_312.get('subOrdersPresent')} != [1, 2, 3]")
            record_shot(
                "06_sec03_shoulder_3_12_assembled_3d.png",
                "Sec 03",
                "3-12@t=1.00",
                "3d_isolated_seated",
                kit_route,
                is_3d=True,
                min_webgl_alpha=120,
                audit_step_id="3-12",
                r7_checks=r7_06,
                extra_telemetry={"grid_changed_pixels_vs_prev": d_05_06},
            )
            set_isolate_step_3d(page, False)

            # 07. Sec 03 — `3-12` in `Sách 2D` (12 unique `.bp-callout` codes across ①, ②, ③)
            open_step_in_2d_manual(page, "3-12")
            set_decal_mode_2d(page, "step")
            bp_312 = inspect_2d_step_blueprint(page, "3-12", auto_open=False)
            exp_312 = set(gt["step_part_codes"]["3-12"])
            got_312 = set(bp_312["codes"])
            r7_07: List[str] = []
            if got_312 != exp_312:
                r7_07.append(
                    f"07_sec03_sach2d: 3-12 .bp-callout codes ({len(got_312)}) mismatch: "
                    f"missing={sorted(exp_312 - got_312)}, phantom={sorted(got_312 - exp_312)}"
                )
            if bp_312["labelOverlaps"]:
                r7_07.append(f"07_sec03_sach2d: overlapping .bp-callout labels: {bp_312['labelOverlaps']}")
            record_shot(
                "07_sec03_shoulder_3_12_sach2d.png",
                "Sec 03",
                "3-12",
                "2d_blueprint",
                f"{kit_route}#2d",
                is_3d=False,
                r7_checks=r7_07,
                extra_telemetry={
                    "bp_callout_count": bp_312["calloutCount"],
                    "bp_callout_unique_codes": sorted(got_312),
                },
            )

            # 08. Sec 03 — `3-16` Assembled Shoulder-to-Chest Joint Seal Close-Up (ZERO exposed raw peg)
            switch_main_tab(page, "3d")
            jump_to_step_3d(page, "3-16")
            set_isolate_step_3d(page, False)
            pause_and_scrub_3d(page, 100)
            _select_cam_preset(page, "front", wait_camera_settled)
            wheel_zoom_canvas(page, delta_y=-260.0, norm_x=0.50, norm_y=0.45)
            wait_camera_settled(page)
            record_shot(
                "08_sec03_shoulder_chest_seal_3_16.png",
                "Sec 03",
                "3-16",
                "3d_assemble_closeup",
                kit_route,
                is_3d=True,
                min_webgl_alpha=300,
                audit_step_id="3-16",
            )

            # 09. Sec 04 — Asymmetric GK Front/Side/Rear Skirts (`4-10`)
            jump_to_step_3d(page, "4-10")
            pause_and_scrub_3d(page, 100)
            _select_cam_preset(page, "hero", wait_camera_settled)
            record_shot(
                "09_sec04_waist_skirts_4_8.png",
                "Sec 04",
                "4-10",
                "3d_assemble",
                kit_route,
                is_3d=True,
                min_webgl_alpha=300,
                audit_step_id="4-8",
            )

            # 10. Sec 05 — Flared Bell-Bottom Calves & White/Navy/Yellow Boots (`5-12`)
            jump_to_step_3d(page, "5-12")
            pause_and_scrub_3d(page, 100)
            _select_cam_preset(page, "hero", wait_camera_settled)
            record_shot(
                "10_sec05_legs_calves_boots_5_12.png",
                "Sec 05",
                "5-12",
                "3d_assemble",
                kit_route,
                is_3d=True,
                min_webgl_alpha=300,
                audit_step_id="5-12",
            )

            # 11. Sec 06 — Backpack Dual Engine Pods & 4× 6-Layer Vernier Bells (`6-7`)
            jump_to_step_3d(page, "6-7")
            pause_and_scrub_3d(page, 100)
            _select_cam_preset(page, "back", wait_camera_settled)
            record_shot(
                "11_sec06_backpack_engines_6_7.png",
                "Sec 06",
                "6-7",
                "3d_assemble_rear",
                kit_route,
                is_3d=True,
                min_webgl_alpha=250,
                audit_step_id="6-7",
            )

            # 12. Sec 07–10 — Weapons & Split-Wing Shield Loadout (`9-1` with subAssemblyOnly=False showing Sec 1–10 incl. Clear Pink Beam Saber)
            jump_to_step_3d(page, "9-1")
            set_sub_assembly_scope_3d(page, False)
            try:
                pause_and_scrub_3d(page, 100)
                _select_cam_preset(page, "hero", wait_camera_settled)
                record_shot(
                    "12_sec07_10_weapons_shield.png",
                    "Sec 07-10",
                    "9-1",
                    "3d_weapons_loadout",
                    kit_route,
                    is_3d=True,
                    min_webgl_alpha=300,
                    audit_step_id="9-1",
                )
            finally:
                set_sub_assembly_scope_3d(page, True)

            # 13. Sec 11 — 12-Bay Floor Charging Dock & 12 Fin Funnels C-Fold Aerial Attack
            set_stage_mode_3d(page, "fullkit")
            fstats = set_funnel_attack_3d(page, True)
            _select_cam_preset(page, "hero", wait_camera_settled)
            r7_13: List[str] = []
            if extract_funnel_deployed_count(fstats) != 12:
                r7_13.append(f"13_sec11: expected 12 deployed Fin Funnels, got {fstats}")
            c_min_y = pick_first(fstats, "chargingBaseMinY", "baseMinY", "minBaseY")
            if c_min_y is None or float(c_min_y) < -0.02:
                r7_13.append(f"13_sec11: chargingBaseMinY={c_min_y} < -0.02")
            record_shot(
                "13_sec11_dock_and_funnels_attack.png",
                "Sec 11",
                "fullkit+funnelAttack",
                "3d_fullkit_attack",
                kit_route,
                is_3d=True,
                min_webgl_alpha=350,
                audit_step_id="11-4",
                r7_checks=r7_13,
            )

            # 14. Sec 12 — Full-Kit Hero 3/4 Front Pose (matching reference photo `upload/.../image.png`)
            set_funnel_attack_3d(page, False)
            set_color_mode_3d(page, "verified")
            set_xray_mode_3d(page, "off")
            set_decal_mode_3d(page, "step")
            _select_cam_preset(page, "front", wait_camera_settled)
            orbit_drag_canvas(page, dx=-38.0, dy=-18.0, steps=8)
            wait_camera_settled(page)
            sig_shot14 = capture_webgl_grid_signature(page, stride=3)
            d_vis = decal_visible_count(call_studio_debug(page, "getDecalStats"))
            r7_14 = [] if d_vis == 44 else [f"14_sec12: expected 44 visible decals in step mode, got {d_vis}"]
            record_shot(
                "14_sec12_fullkit_front_3q.png",
                "Sec 12",
                "fullkit",
                "3d_fullkit_hero_3q",
                kit_route,
                is_3d=True,
                min_webgl_alpha=400,
                r7_checks=r7_14,
            )

            # 15. Sec 12 — Full-Kit `ghost` X-Ray at identical Hero 3/4 Front Pose
            set_xray_mode_3d(page, "ghost")
            wait_raf_frames(page, 3)
            sig_shot15 = capture_webgl_grid_signature(page, stride=3)
            d_14_15 = compute_webgl_grid_delta(sig_shot14, sig_shot15)["changedPixels"]
            r7_15 = [] if d_14_15 >= 40 else [f"15_sec12: ghost X-Ray pixel delta vs Shot 14 too small ({d_14_15} < 40)"]
            record_shot(
                "15_sec12_fullkit_xray_ghost.png",
                "Sec 12",
                "fullkit+ghost",
                "3d_fullkit_xray_ghost",
                kit_route,
                is_3d=True,
                min_webgl_alpha=300,
                r7_checks=r7_15,
                extra_telemetry={"grid_changed_pixels_vs_shot14": d_14_15},
            )
            set_xray_mode_3d(page, "off")

            ctx.close()
            browser.close()
    finally:
        _terminate_servers()

    all_shots_ok = all(s["checks_passed"] for s in shot_reports) and len(shot_reports) == 15
    r7_contract_passed = len(r7_contract_errors) == 0
    ui_and_png_ok = (
        all_shots_ok
        and len(console_errors) == 0
        and len(page_errors) == 0
        and len(http_errors) == 0
        and max_hud_overlap <= 0.5
    )
    passed = (ui_and_png_ok and r7_contract_passed) if strict_r7 else ui_and_png_ok

    report = {
        "base_url": base_url,
        "viewport": VIEWPORT,
        "out_dir": args.out_dir,
        "strict_r7": strict_r7,
        "shots_captured": len(shot_reports),
        "console_errors": console_errors,
        "page_errors": page_errors,
        "http_errors": http_errors,
        "max_hud_overlap_px2": round(max_hud_overlap, 2),
        "model_info": model_info_snapshot,
        "r7_contract_passed": r7_contract_passed,
        "r7_contract_errors": r7_contract_errors,
        "passed": passed,
        "shots": shot_reports,
    }
    report_path = os.path.join(args.out_dir, "report.json")
    with open(report_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2, ensure_ascii=False)

    if not passed:
        sys.stderr.write(
            f"R7 comparison screenshot capture FAILED (strict_r7={strict_r7}, shots={len(shot_reports)}/15, "
            f"r7_contract_passed={r7_contract_passed}, r7_errors={len(r7_contract_errors)}, "
            f"console_errors={len(console_errors)}, page_errors={len(page_errors)}, "
            f"http_errors={len(http_errors)}, max_hud_overlap_px2={max_hud_overlap:.2f}). See {report_path}\n"
        )
        return 1

    print(
        f"R7 comparison screenshot capture PASSED (strict_r7={strict_r7}, r7_contract_passed={r7_contract_passed}): "
        f"{len(shot_reports)} screenshots saved to {args.out_dir} "
        f"(0 console/page/HTTP errors, max_hud_overlap_px2={max_hud_overlap:.2f}). Report: {report_path}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
