"""
Pytest E2E harness for Multi-Kit Mecha Studio (Round 6, Tiers 1–4).

Guarantees:
- Zero `/tmp` writes and zero `__pycache__` / `.pytest_cache` residue (even under bare `pytest`)
- Ephemeral free TCP port for local `server.js` (0 hardcoded port 8080, 0 orphans on EXIT/SIGINT/SIGTERM)
- Fail-fast readiness polling when local `node server.js` exits prematurely
- `http://localhost:<port>` origin safety (prevents 127.0.0.1 -> localhost redirect race)
- Seamless external `E2E_BASE_URL` support (readiness check on `/`, never `/healthz`)
- Session-scoped Chromium SwiftShader WebGL 2.0 with 5 lazy parked holders (at most 1 active 3D loop):
  - `catalog_page` (`/` at 1440×900)
  - `mobile_catalog_page` (`/` at 390×844, mobile/touch)
  - `desktop_page` & `page` (`/kit/rx93-nu-verka` at 1440×900)
  - `mobile_page` (`/kit/rx93-nu-verka` at 390×844, mobile/touch)
  - `kit2_page` (`/kit/rx78-beyond-global` at 1440×900)
- Complete Round 6 fast reset between tests (Light theme default, `#stepsDrawer`, `#studioTimelineBar`,
  `#origRefModal`, `#runnerQuickFilters`, per-kit `mecha_studio_state_v4:<kitId>` + legacy `v3` clear)
"""

from __future__ import annotations

import sys

sys.dont_write_bytecode = True

import atexit
import glob
import os
import shutil
import signal
import socket
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
from typing import Any, Dict, Generator, List, Optional, Sequence, Set

os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")

# 1. Ensure tests/e2e and pyenv Python 3.12 site-packages (playwright, PIL) are importable
_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)


def _purge_local_pycache() -> None:
    """Remove any __pycache__ created for conftest.py before sys.dont_write_bytecode ran."""
    shutil.rmtree(os.path.join(_THIS_DIR, "__pycache__"), ignore_errors=True)


_purge_local_pycache()
atexit.register(_purge_local_pycache)

for _sp in sorted(glob.glob("/opt/pyenv/versions/3.12.*/lib/python3.12/site-packages"), reverse=True):
    if os.path.isdir(_sp) and _sp not in sys.path:
        sys.path.append(_sp)

# 2. Strict Disk Hygiene: Redirect TMPDIR away from /tmp even if pytest is invoked directly or TMPDIR=""
_FALLBACK_SCRATCH: Optional[str] = None
_raw_tmp = (os.environ.get("TMPDIR") or "").strip()
if not _raw_tmp or _raw_tmp.startswith("/tmp"):
    _FALLBACK_SCRATCH = (
        f"/home/antigravity/.gemini/jetski/scratch/teamwork_tmp/pytest_direct_{os.getpid()}"
    )
    os.makedirs(_FALLBACK_SCRATCH, exist_ok=True)
    for _env_key in ("TMPDIR", "TEMP", "TMP"):
        os.environ[_env_key] = _FALLBACK_SCRATCH
    tempfile.tempdir = _FALLBACK_SCRATCH
    atexit.register(lambda: shutil.rmtree(_FALLBACK_SCRATCH, ignore_errors=True))

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/opt/ms-playwright")

import pytest
from playwright.sync_api import Browser, BrowserContext, Page, Playwright, expect, sync_playwright

expect.set_options(timeout=10000)

PROJECT_ROOT = "/home/antigravity"
DESKTOP_VIEWPORT: Dict[str, int] = {"width": 1440, "height": 900}
MOBILE_VIEWPORT: Dict[str, int] = {"width": 390, "height": 844}

DEFAULT_KIT_ID = "rx93-nu-verka"
KIT2_ID = "rx78-beyond-global"
HANGAR_PATH = "/"
DEFAULT_WORKSHOP_PATH = f"/kit/{DEFAULT_KIT_ID}"
KIT2_WORKSHOP_PATH = f"/kit/{KIT2_ID}"
DEFAULT_THEME = "light"

# 3. Zero-Orphan Server Process Group Tracking & SIGTERM Unwind Handler
_ACTIVE_SERVER_PGIDS: Set[int] = set()
_ACTIVE_SERVER_PROCS: Dict[int, subprocess.Popen[Any]] = {}
_HANDLING_SIGTERM = False


def _terminate_active_servers() -> None:
    for pgid in list(_ACTIVE_SERVER_PGIDS):
        proc = _ACTIVE_SERVER_PROCS.pop(pgid, None)
        try:
            os.killpg(pgid, signal.SIGTERM)
        except ProcessLookupError:
            _ACTIVE_SERVER_PGIDS.discard(pgid)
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

        _ACTIVE_SERVER_PGIDS.discard(pgid)


atexit.register(_terminate_active_servers)


def _on_sigterm(signum: int, frame: Any) -> None:
    global _HANDLING_SIGTERM
    if _HANDLING_SIGTERM:
        return
    _HANDLING_SIGTERM = True
    _terminate_active_servers()
    raise SystemExit(143)


signal.signal(signal.SIGTERM, _on_sigterm)


def pytest_sessionfinish(session: Any, exitstatus: int) -> None:
    _terminate_active_servers()
    _purge_local_pycache()


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _normalize_browser_base_url(raw_url: str) -> str:
    """
    Strip trailing slash and normalize 127.0.0.1 -> localhost ONLY when hostname == '127.0.0.1'
    so firebaseClient.js never triggers mid-test window.location.replace('http://localhost:...').
    External URLs (e.g. Cloud Run https://*.a.run.app) remain untouched.
    """
    url = raw_url.strip().rstrip("/")
    parsed = urllib.parse.urlsplit(url)
    if parsed.hostname == "127.0.0.1":
        netloc = f"localhost:{parsed.port}" if parsed.port else "localhost"
        url = urllib.parse.urlunsplit((parsed.scheme, netloc, parsed.path, "", ""))
    return url


def _wait_http_ready(
    check_url: str,
    timeout: float = 15.0,
    proc: Optional[subprocess.Popen[Any]] = None,
) -> None:
    deadline = time.perf_counter() + timeout
    last_err: Optional[Exception] = None
    while time.perf_counter() < deadline:
        if proc is not None and proc.poll() is not None:
            raise RuntimeError(
                f"Local server.js exited prematurely with returncode={proc.returncode} "
                f"before {check_url} became ready"
            )
        try:
            req = urllib.request.Request(
                check_url, headers={"User-Agent": "mecha-studio-e2e-readiness/2.0"}
            )
            with urllib.request.urlopen(req, timeout=2.5) as resp:
                if 200 <= resp.status < 400:
                    return
        except Exception as exc:
            last_err = exc
            time.sleep(0.06)
    raise RuntimeError(
        f"Server readiness check failed for {check_url} within {timeout}s: {last_err}"
    )


@pytest.fixture(scope="session")
def base_url() -> Generator[str, None, None]:
    ext_url = os.environ.get("E2E_BASE_URL", "").strip()
    if ext_url:
        norm = _normalize_browser_base_url(ext_url)
        # Check `/` (NOT `/healthz`, which Google Cloud Run Frontend reserves as 404)
        _wait_http_ready(f"{norm}/")
        yield norm
        return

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
    _ACTIVE_SERVER_PGIDS.add(pgid)
    _ACTIVE_SERVER_PROCS[pgid] = proc
    try:
        _wait_http_ready(f"http://127.0.0.1:{port}/healthz", proc=proc)
        yield f"http://localhost:{port}"
    finally:
        _terminate_active_servers()


@pytest.fixture(scope="session")
def pw_instance() -> Generator[Playwright, None, None]:
    with sync_playwright() as pw:
        yield pw


@pytest.fixture(scope="session")
def webgl_browser(pw_instance: Playwright) -> Generator[Browser, None, None]:
    browser = pw_instance.chromium.launch(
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
    try:
        yield browser
    finally:
        browser.close()


def _install_offline_font_stubs(ctx: BrowserContext) -> None:
    """Stub external Google Fonts so sandbox TLS interception never produces console.error."""
    ctx.route(
        "https://fonts.googleapis.com/**",
        lambda r: r.fulfill(status=200, content_type="text/css", body=""),
    )
    ctx.route(
        "https://fonts.gstatic.com/**",
        lambda r: r.fulfill(status=204, body=""),
    )
    ctx.set_default_timeout(35000)
    ctx.set_default_navigation_timeout(45000)


class ManagedStudioPage:
    def __init__(
        self,
        ctx: BrowserContext,
        page: Page,
        base_url: str,
        canonical_viewport: Dict[str, int],
        mode: str = "workshop",
        kit_id: Optional[str] = DEFAULT_KIT_ID,
    ) -> None:
        assert mode in ("catalog", "workshop"), f"Unsupported ManagedStudioPage mode: {mode!r}"
        self.ctx = ctx
        self.page = page
        self.base_url = base_url
        self.canonical_viewport = dict(canonical_viewport)
        self.mode = mode
        self.kit_id: Optional[str] = None if mode == "catalog" else (kit_id or DEFAULT_KIT_ID)
        self.default_path = HANGAR_PATH if mode == "catalog" else f"/kit/{self.kit_id}"
        self.console_errors: List[str] = []
        self.page_errors: List[str] = []
        self.booted = False
        self._boot_defaults: Optional[Dict[str, Any]] = None
        setattr(self.page, "_rx93_console_errors", self.console_errors)
        setattr(self.page, "_rx93_page_errors", self.page_errors)
        page.on("console", self._on_console)
        page.on("pageerror", lambda err: self.page_errors.append(str(err)))

    def _on_console(self, msg: Any) -> None:
        if msg.type == "error":
            self.console_errors.append(msg.text)

    def _wait_hangar_ready(self, timeout: int = 35000) -> None:
        self.page.wait_for_function(
            """() => {
                const isVis = (el) => {
                    if (!el || el.hidden) return false;
                    const cs = window.getComputedStyle(el);
                    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetWidth > 0;
                };
                const hangar = document.getElementById('view-hangar');
                const workshop = document.getElementById('view-workshop');
                const hdr = document.getElementById('hangarHeader');
                const grid = document.getElementById('hangarKitGrid');
                const cards = document.querySelectorAll('.hangar-kit-card[data-kit-id]');
                return Boolean(
                    isVis(hangar)
                    && (!workshop || !isVis(workshop))
                    && hdr
                    && grid
                    && cards.length >= 1
                );
            }""",
            timeout=timeout,
        )

    def _wait_workshop_ready(
        self, expected_kit_id: Optional[str] = None, timeout: int = 35000
    ) -> None:
        self.page.wait_for_function(
            """(expKitId) => {
                const isVis = (el) => {
                    if (!el || el.hidden) return false;
                    const cs = window.getComputedStyle(el);
                    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetWidth > 0;
                };
                const workshop = document.getElementById('view-workshop');
                const hangar = document.getElementById('view-hangar');
                if (!isVis(workshop)) return false;
                if (hangar && isVis(hangar)) return false;

                const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                if (!dbg || typeof dbg.getState !== 'function') return false;
                let st = null;
                try {
                    if (expKitId) {
                        if (typeof dbg.getKitInfo !== 'function') return false;
                        const info = dbg.getKitInfo();
                        if (!info || info.id !== expKitId) return false;
                    }
                    st = dbg.getState() || {};
                } catch (_) {
                    return false;
                }
                const curStep = st.currentStep || st.stepId || st.step;
                if (!curStep) return false;

                const tab3d = document.querySelector('[data-tab="3d"], [data-main-tab="studio"]');
                const timeline = document.getElementById('studioTimelineBar');
                if (!isVis(tab3d) || !timeline) return false;

                const canvas = document.getElementById('webglCanvas');
                const fallback = document.querySelector('#webglFallback, .webgl-fallback-card, #btnRetryWebGL');
                const canvasReady = Boolean(canvas && canvas.width > 0 && canvas.height > 0);
                const fallbackReady = Boolean(fallback && isVis(fallback));
                return canvasReady || fallbackReady;
            }""",
            arg=expected_kit_id,
            timeout=timeout,
        )

    def _capture_boot_defaults(self) -> Dict[str, Any]:
        """Observe and record clean-boot workshop defaults from the live opaque-box page."""
        if self.mode != "workshop":
            return {}
        captured = self.page.evaluate(
            """() => {
                const isElVisible = (el) => {
                    if (!el || el.hidden) return false;
                    const cs = window.getComputedStyle(el);
                    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetWidth > 0;
                };
                const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                let st = {};
                if (dbg && typeof dbg.getState === 'function') {
                    try { st = dbg.getState() || {}; } catch (_) { st = {}; }
                }
                const subAssemblyOnly = (typeof st.subAssemblyOnly === 'boolean')
                    ? st.subAssemblyOnly
                    : null;

                const studioScope = ':is(#tab-3d, [data-panel="studio"])';
                let labelsActive = false;
                if (typeof st.showLabels === 'boolean') {
                    labelsActive = st.showLabels;
                } else if (typeof st.labelsVisible === 'boolean') {
                    labelsActive = st.labelsVisible;
                } else {
                    const lBtn = document.querySelector(`${studioScope} #btnToggleLabels, #btnToggleLabels`);
                    if (lBtn) {
                        const ap = lBtn.getAttribute('aria-pressed');
                        if (ap === 'true') {
                            labelsActive = true;
                        } else if (ap === 'false') {
                            labelsActive = false;
                        } else {
                            labelsActive = Boolean(
                                lBtn.classList.contains('is-active')
                                || lBtn.classList.contains('active')
                                || Array.from(document.querySelectorAll('.part-callout-badge')).some(isElVisible)
                            );
                        }
                    } else {
                        labelsActive = Array.from(document.querySelectorAll('.part-callout-badge')).some(isElVisible);
                    }
                }

                const sBtn = document.getElementById('btnTimelineSpeed');
                const speedText = sBtn ? (sBtn.textContent || '').trim() : '';
                const speedNum = (typeof st.speed === 'number' && Number.isFinite(st.speed))
                    ? st.speed
                    : null;

                return {
                    subAssemblyOnly,
                    labelsActive,
                    speedText,
                    speedNum,
                };
            }"""
        )
        self._boot_defaults = dict(captured) if isinstance(captured, dict) else {}
        return self._boot_defaults

    def ensure_booted(self) -> Page:
        if not self.booted or self.page.url == "about:blank":
            if self.page.viewport_size != self.canonical_viewport:
                self.page.set_viewport_size(self.canonical_viewport)
            self.console_errors.clear()
            self.page_errors.clear()
            self.page.goto(f"{self.base_url}{self.default_path}", wait_until="domcontentloaded")
            if self.mode == "catalog":
                self._wait_hangar_ready()
            else:
                self._wait_workshop_ready(self.kit_id)
                self._capture_boot_defaults()
            self.booted = True
        return self.page

    def park_non_3d(self) -> None:
        """
        Park an inactive session page so SwiftShader never runs two concurrent 3D render loops:
        - Catalog holders navigate back to `/` if they wandered into `/kit/:id`.
        - Workshop holders pause `#btnTimelinePlay`, close popovers, switch to `[data-tab="runners"]`,
          and flush 1 `rAF`.
        """
        if not self.booted or self.page.is_closed():
            return
        try:
            if self.mode == "catalog":
                parsed = urllib.parse.urlsplit(self.page.url)
                if parsed.path not in ("", "/"):
                    self.page.goto(f"{self.base_url}/", wait_until="domcontentloaded")
                    self._wait_hangar_ready()
                return

            self.page.evaluate(
                """() => new Promise((resolve) => {
                    const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                    let st = {};
                    if (dbg && typeof dbg.getState === 'function') {
                        try { st = dbg.getState() || {}; } catch (_) { st = {}; }
                    }
                    const playBtn = document.getElementById('btnTimelinePlay');
                    const getIsPlaying = (curSt) => {
                        if (typeof curSt.isPlaying === 'boolean') return curSt.isPlaying;
                        if (typeof curSt.cinemaPlaying === 'boolean') return curSt.cinemaPlaying;
                        if (typeof curSt.playing === 'boolean') return curSt.playing;
                        if (curSt.cinemaPaused === true || curSt.isPaused === true || curSt.paused === true) {
                            return false;
                        }
                        if (playBtn && playBtn.getAttribute('aria-pressed') === 'false') return false;
                        if (curSt.stageMode === 'cinema') return true;
                        if (!playBtn) return false;
                        return (
                            playBtn.getAttribute('aria-pressed') === 'true'
                            || playBtn.classList.contains('is-playing')
                            || playBtn.classList.contains('is-active')
                            || playBtn.classList.contains('active')
                        );
                    };
                    if (getIsPlaying(st) && playBtn) {
                        try { playBtn.click(); } catch (_) {}
                    }
                    document.querySelectorAll('.studio-popover.is-open, .header-progress-popover.is-open').forEach(p => {
                        p.classList.remove('is-open');
                        if (p.hasAttribute('aria-hidden')) p.setAttribute('aria-hidden', 'true');
                        if (p.id === 'kitSwitcherPopover') {
                            p.style.top = '';
                            p.style.left = '';
                        }
                    });
                    ['btnStudioOptions', 'btnHeaderProgress', 'kitSwitcher'].forEach(btnId => {
                        const b = document.getElementById(btnId);
                        if (b) b.setAttribute('aria-expanded', 'false');
                    });
                    const btn = document.querySelector('[data-tab="runners"], [data-main-tab="runners"]');
                    if (btn) btn.click();
                    requestAnimationFrame(() => resolve(true));
                })"""
            )
        except Exception:
            pass

    def fast_reset_catalog(self) -> Page:
        """Reset Hangar Catalog (`/`) holder back to clean Light theme, unfiltered 6-kit state."""
        p = self.ensure_booted()
        if p.viewport_size != self.canonical_viewport:
            p.set_viewport_size(self.canonical_viewport)

        parsed = urllib.parse.urlsplit(p.url)
        hangar_hidden = bool(
            p.evaluate(
                """() => {
                    const h = document.getElementById('view-hangar');
                    if (!h || h.hidden) return true;
                    const cs = window.getComputedStyle(h);
                    return cs.display === 'none' || cs.visibility === 'hidden';
                }"""
            )
        )
        if (
            not p.url.startswith(self.base_url)
            or parsed.path not in ("", "/")
            or parsed.query
            or parsed.fragment
            or hangar_hidden
        ):
            try:
                p.evaluate("() => { try { localStorage.clear(); } catch (_) {} }")
            except Exception:
                pass
            p.goto(f"{self.base_url}/", wait_until="domcontentloaded")
            self._wait_hangar_ready()

        needs_hard_reload = p.evaluate(
            """() => {
                const hadStoredOrWorkshop = (
                    (() => { try { return localStorage.length > 0; } catch (_) { return false; } })()
                    || Boolean(window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__)
                );
                try { localStorage.clear(); } catch (_) {}
                if (hadStoredOrWorkshop) {
                    return true;
                }

                document.querySelectorAll('dialog[open]').forEach(d => {
                    try { d.close(); } catch (_) {}
                });
                ['runnerZoomModal', 'origRefModal', 'svg2DZoomModal'].forEach(id => {
                    const m = document.getElementById(id);
                    if (!m) return;
                    if (typeof m.close === 'function' && m.open) {
                        try { m.close(); } catch (_) {}
                    }
                    const cs = window.getComputedStyle(m);
                    const isVis = !m.hidden && cs.display !== 'none' && cs.visibility !== 'hidden'
                        && (m.tagName !== 'DIALOG' || m.hasAttribute('open'));
                    if (isVis) {
                        const closeBtn = m.querySelector(
                            '#btnOrigRefClose, [data-close-dialog], [data-close-modal], '
                            + '.modal-close, .dialog-close, button[aria-label*="Đóng"], button[aria-label*="Close"]'
                        );
                        if (closeBtn) {
                            try { closeBtn.click(); } catch (_) {}
                        }
                    }
                });

                // Reset theme back to Titanium Matte Light
                if ((document.documentElement.dataset.theme || 'light') !== 'light') {
                    const toggles = Array.from(document.querySelectorAll('[data-theme-toggle]'));
                    const visToggle = toggles.find(el => {
                        if (el.hidden || el.offsetWidth <= 0) return false;
                        const cs = window.getComputedStyle(el);
                        return cs.display !== 'none' && cs.visibility !== 'hidden';
                    }) || toggles[0];
                    if (visToggle) {
                        try { visToggle.click(); } catch (_) {}
                    }
                }

                // Clear Hangar search, brand filter, and scale filter
                const search = document.getElementById('hangarSearchInput');
                if (search && search.value !== '') {
                    search.value = '';
                    search.dispatchEvent(new Event('input', { bubbles: true }));
                }
                const allBrand = document.querySelector('#hangarBrandFilters [data-brand-filter="all"]');
                if (allBrand) {
                    try { allBrand.click(); } catch (_) {}
                }
                const scaleSel = document.getElementById('hangarScaleFilter');
                if (scaleSel && scaleSel.tagName === 'SELECT') {
                    const defaultVal = Array.from(scaleSel.options).some(o => o.value === 'all')
                        ? 'all'
                        : (scaleSel.options[0]?.value ?? '');
                    if (scaleSel.value !== defaultVal) {
                        scaleSel.value = defaultVal;
                        scaleSel.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                } else {
                    const allScale = document.querySelector('[data-scale-filter="all"]');
                    if (allScale) {
                        try { allScale.click(); } catch (_) {}
                    }
                }

                try { localStorage.clear(); } catch (_) {}
                if ((document.documentElement.dataset.theme || 'light') !== 'light') {
                    return true;
                }
                const hangar = document.getElementById('view-hangar');
                if (!hangar || hangar.hidden || window.getComputedStyle(hangar).display === 'none') {
                    return true;
                }
                return false;
            }"""
        )

        if needs_hard_reload:
            p.evaluate("() => { try { localStorage.clear(); } catch (_) {} }")
            p.goto(f"{self.base_url}/", wait_until="domcontentloaded")
            self._wait_hangar_ready()

        self.console_errors.clear()
        self.page_errors.clear()
        return p

    def fast_reset(self) -> Page:
        """
        Complete opaque-box isolation between tests without destroying the WebGL2 context:
        1. Restores canonical viewport size if altered by responsive orientation tests.
        2. Navigates back to `self.default_path` (`/kit/<kit_id>`) if prior test navigated away
           or switched to another kit.
        3. Resets Light theme default, dialogs/modals (`#runnerZoomModal`, `#origRefModal`,
           `#svg2DZoomModal`), unified `#studioTimelineBar`, `#stepsDrawer` (collapsed + first step),
           `#runnerQuickFilters`, search/notes, checkboxes/buttons, decal/color/xray/stage modes,
           isolate/funnel toggles, clears `localStorage` (`mecha_studio_state_v4:*`,
           `rx93_studio_state_v3`, `mecha_studio_theme_v1`), and reloads cleanly if anything
           remains dirty.
        """
        if self.mode == "catalog":
            return self.fast_reset_catalog()

        p = self.ensure_booted()
        if p.viewport_size != self.canonical_viewport:
            p.set_viewport_size(self.canonical_viewport)

        parsed = urllib.parse.urlsplit(p.url)
        active_kit_mismatch = bool(
            p.evaluate(
                """(expKitId) => {
                    const ws = document.getElementById('view-workshop');
                    if (!ws || ws.hidden || window.getComputedStyle(ws).display === 'none') return true;
                    const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                    if (!dbg || typeof dbg.getKitInfo !== 'function') return true;
                    try {
                        const info = dbg.getKitInfo();
                        return !info || info.id !== expKitId;
                    } catch (_) {
                        return true;
                    }
                }""",
                self.kit_id,
            )
        )
        if (
            not p.url.startswith(self.base_url)
            or parsed.path.rstrip("/") != self.default_path.rstrip("/")
            or parsed.query
            or parsed.fragment
            or active_kit_mismatch
        ):
            try:
                p.evaluate("() => { try { localStorage.clear(); } catch (_) {} }")
            except Exception:
                pass
            p.goto(f"{self.base_url}{self.default_path}", wait_until="domcontentloaded")
            self._wait_workshop_ready(self.kit_id)
            if self._boot_defaults is None:
                self._capture_boot_defaults()

        boot_defaults = self._boot_defaults or {}
        reset_res = p.evaluate(
            """({ expectedKitId, bootDefaults = {} }) => {
                try { localStorage.clear(); } catch (_) {}

                const isElVisible = (el) => {
                    if (!el || el.hidden) return false;
                    const cs = window.getComputedStyle(el);
                    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetWidth > 0;
                };

                // 1. Close any open <dialog> or div-based modals (#runnerZoomModal, #origRefModal, #svg2DZoomModal)
                document.querySelectorAll('dialog[open]').forEach(d => {
                    try { d.close(); } catch (_) {}
                });
                ['runnerZoomModal', 'origRefModal', 'svg2DZoomModal'].forEach(id => {
                    const m = document.getElementById(id);
                    if (!m) return;
                    if (typeof m.close === 'function' && m.open) {
                        try { m.close(); } catch (_) {}
                    }
                    const cs = window.getComputedStyle(m);
                    const isVis = !m.hidden && cs.display !== 'none' && cs.visibility !== 'hidden'
                        && (m.tagName !== 'DIALOG' || m.hasAttribute('open'));
                    if (isVis) {
                        const closeBtn = m.querySelector(
                            '#btnOrigRefClose, [data-close-dialog], [data-close-modal], .modal-close, '
                            + '.dialog-close, button[aria-label*="Đóng"], button[aria-label*="Close"]'
                        );
                        if (closeBtn) {
                            try { closeBtn.click(); } catch (_) {}
                        }
                    }
                });

                // 2. Restore default Titanium Matte Light theme
                if ((document.documentElement.dataset.theme || 'light') !== 'light') {
                    const toggles = Array.from(document.querySelectorAll('[data-theme-toggle]'));
                    const visToggle = toggles.find(isElVisible) || toggles[0];
                    if (visToggle) {
                        try { visToggle.click(); } catch (_) {}
                    }
                }

                const closeOpenPopovers = () => {
                    document.querySelectorAll('.studio-popover.is-open, .header-progress-popover.is-open').forEach(pop => {
                        pop.classList.remove('is-open');
                        if (pop.hasAttribute('aria-hidden')) pop.setAttribute('aria-hidden', 'true');
                        if (pop.id === 'kitSwitcherPopover') {
                            pop.style.top = '';
                            pop.style.left = '';
                        }
                    });
                    ['btnStudioOptions', 'btnHeaderProgress', 'kitSwitcher'].forEach(btnId => {
                        const b = document.getElementById(btnId);
                        if (b) b.setAttribute('aria-expanded', 'false');
                    });
                };

                // 3. Reset unified #studioTimelineBar (runner cuts ON, paused, default speed, step scope) & popovers
                const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                const getSt = () => {
                    if (!dbg || typeof dbg.getState !== 'function') return {};
                    try { return dbg.getState() || {}; } catch (_) { return {}; }
                };
                const getIsPlaying = (curSt) => {
                    if (typeof curSt.isPlaying === 'boolean') return curSt.isPlaying;
                    if (typeof curSt.cinemaPlaying === 'boolean') return curSt.cinemaPlaying;
                    if (typeof curSt.playing === 'boolean') return curSt.playing;
                    if (curSt.cinemaPaused === true || curSt.isPaused === true || curSt.paused === true) {
                        return false;
                    }
                    const pBtn = document.getElementById('btnTimelinePlay');
                    if (pBtn && pBtn.getAttribute('aria-pressed') === 'false') return false;
                    if (curSt.stageMode === 'cinema') return true;
                    if (!pBtn) return false;
                    return (
                        pBtn.getAttribute('aria-pressed') === 'true'
                        || pBtn.classList.contains('is-playing')
                        || pBtn.classList.contains('is-active')
                        || pBtn.classList.contains('active')
                    );
                };
                const isDefaultSpeed = () => {
                    const sBtn = document.getElementById('btnTimelineSpeed');
                    const curSt = getSt();
                    const txt = sBtn ? (sBtn.textContent || '').trim() : '';
                    const hasBootSpeedText = Boolean(
                        bootDefaults
                        && typeof bootDefaults.speedText === 'string'
                        && bootDefaults.speedText.length > 0
                    );
                    const hasBootSpeedNum = Boolean(
                        bootDefaults
                        && typeof bootDefaults.speedNum === 'number'
                        && Number.isFinite(bootDefaults.speedNum)
                    );
                    if (hasBootSpeedText && sBtn) {
                        if (txt !== bootDefaults.speedText) return false;
                        if (hasBootSpeedNum && typeof curSt.speed === 'number' && Number.isFinite(curSt.speed)) {
                            return Math.abs(curSt.speed - bootDefaults.speedNum) < 1e-6;
                        }
                        return true;
                    }
                    if (typeof curSt.speed === 'number' && Number.isFinite(curSt.speed)) {
                        const targetNum = hasBootSpeedNum ? bootDefaults.speedNum : 1;
                        return Math.abs(curSt.speed - targetNum) < 1e-6;
                    }
                    if (!sBtn || !txt) return true;
                    return /(?:^|[^\\d.])1(?:\\.0+)?\\s*[x×](?!\\w)/i.test(txt);
                };

                let st = getSt();

                if (st.cinemaShowRunnerCuts === false) {
                    const rcBtn = document.querySelector('#btnTimelineRunnerCuts, [data-cinema-runner-cuts]');
                    if (rcBtn) {
                        try { rcBtn.click(); } catch (_) {}
                    }
                }
                const playBtn = document.getElementById('btnTimelinePlay');
                if (getIsPlaying(st) && playBtn) {
                    try { playBtn.click(); } catch (_) {}
                }
                const speedBtn = document.getElementById('btnTimelineSpeed');
                if (speedBtn && !isDefaultSpeed()) {
                    for (let i = 0; i < 6 && !isDefaultSpeed(); i++) {
                        try { speedBtn.click(); } catch (_) { break; }
                    }
                }
                const stepScopeBtn = document.querySelector('#studioTimelineBar [data-playback-scope="step"], [data-playback-scope="step"]');
                if (stepScopeBtn && !stepScopeBtn.classList.contains('is-active') && !stepScopeBtn.classList.contains('active') && stepScopeBtn.getAttribute('aria-pressed') !== 'true') {
                    try { stepScopeBtn.click(); } catch (_) {}
                }
                closeOpenPopovers();

                // 4. Switch to main Tab 1 (Xưởng 3D)
                const tab3d = document.querySelector('[data-tab="3d"], [data-main-tab="studio"]');
                if (tab3d) tab3d.click();

                // 5. Clear Runner search, reset #runnerQuickFilters chip to "all", clear Builder notes
                const searchInp = document.getElementById('runnerSearchInput');
                if (searchInp && searchInp.value !== '') {
                    searchInp.value = '';
                    searchInp.dispatchEvent(new Event('input', { bubbles: true }));
                }
                const allChip = document.querySelector('#runnerQuickFilters [data-runner-filter="all"]');
                if (
                    allChip
                    && (!allChip.classList.contains('is-active') || allChip.getAttribute('aria-pressed') !== 'true')
                ) {
                    try { allChip.click(); } catch (_) {}
                }
                const notesInp = document.getElementById('builderNotesInput');
                if (notesInp && notesInp.value !== '') {
                    notesInp.value = '';
                    notesInp.dispatchEvent(new Event('input', { bubbles: true }));
                }

                // 6. Return to Assemble stage mode ONLY if dirty (prevents involuntarily opening #workshopExplainBar)
                st = getSt();
                const curStageMode = st.stageMode || st.stageViewMode || '';
                const fkBanner = document.getElementById('fullKitReturnBanner');
                const fkBannerVis = Boolean(fkBanner && isElVisible(fkBanner));
                if ((curStageMode && curStageMode !== 'assemble') || fkBannerVis) {
                    const asmBtn = document.querySelector(
                        ':is(#tab-3d, [data-panel="studio"]) [data-stage-mode="assemble"], #btnModeAssemble'
                    );
                    if (asmBtn) asmBtn.click();
                }

                // 7. Reset routeMode='smart' & optional #selSectionJump='all'
                const smartBtn = document.getElementById('btnModeSmart');
                if (smartBtn && !smartBtn.classList.contains('active') && !smartBtn.classList.contains('is-active')) {
                    smartBtn.click();
                }
                const secSel = document.getElementById('selSectionJump');
                if (secSel && secSel.value !== 'all') {
                    secSel.value = 'all';
                    secSel.dispatchEvent(new Event('change', { bubbles: true }));
                }

                // 8a. Uncheck input-based runner inspection, decal zone, step-done, and Sách 2D part-tray checkboxes
                // Re-query each iteration so delegated innerHTML re-renders never detach remaining checkboxes.
                const checkedInputSel = (
                    '[data-runner-inspect]:checked, [data-runner-done]:checked, '
                    + '[data-decal-zone-check]:checked, [data-book-step-done]:checked, '
                    + '.step2d-part-tray input[type="checkbox"]:checked'
                );
                for (let guard = 0; guard < 60; guard++) {
                    const chk = document.querySelector(checkedInputSel);
                    if (!chk) break;
                    try { chk.click(); } catch (_) { break; }
                    if (chk.isConnected && chk.checked) break;
                }

                // 8b. Reset active button-style or wrapper-style toggles (re-querying each iteration)
                const isWrapperToggleActive = (el) => {
                    if (el instanceof HTMLInputElement) return false;
                    const nested = el.querySelector('input[type="checkbox"], input[type="radio"]');
                    if (nested) return Boolean(nested.checked);
                    const ariaPressed = el.getAttribute('aria-pressed');
                    const ariaChecked = el.getAttribute('aria-checked');
                    const cls = el.classList;
                    const active = (
                        ariaPressed === 'true'
                        || ariaChecked === 'true'
                        || cls.contains('is-active')
                        || cls.contains('is-checked')
                        || cls.contains('active')
                        || cls.contains('inspected')
                        || cls.contains('is-done')
                    );
                    return active && ariaPressed !== 'false' && ariaChecked !== 'false';
                };
                const wrapperToggleSel = (
                    '[data-runner-inspect], [data-decal-zone-check], [data-book-step-done], '
                    + '.step2d-part-tray [role="checkbox"], .step2d-part-tray [data-part-check]'
                );
                for (let guard = 0; guard < 60; guard++) {
                    const activeEl = Array.from(document.querySelectorAll(wrapperToggleSel)).find(isWrapperToggleActive);
                    if (!activeEl) break;
                    const nested = activeEl.querySelector('input[type="checkbox"], input[type="radio"]');
                    const target = nested || activeEl;
                    try { target.click(); } catch (_) { break; }
                    if (activeEl.isConnected && isWrapperToggleActive(activeEl)) break;
                }

                // 9. Reset completed steps and navigate back to the kit's first step via string IDs (re-querying fresh DOM)
                st = getSt();
                const completedArr = Array.isArray(st.completedSteps) ? st.completedSteps : [];
                if (completedArr.length > 25) {
                    return true; // Faster and cleaner to hard-reload when > 25 steps were completed
                }

                const drawer = document.getElementById('stepsDrawer') || document.getElementById('studioStepsDrawer');
                const drawerToggle = document.getElementById('btnToggleStepsDrawer') || document.getElementById('btnOpenStepsDrawer');
                const isDrawerOpen = () => Boolean(
                    drawer && (drawer.classList.contains('is-open') || drawer.classList.contains('is-drawer-open'))
                );
                const ensureDrawer = (wantOpen) => {
                    if (!drawer || !drawerToggle) return;
                    if (isDrawerOpen() !== wantOpen) {
                        try { drawerToggle.click(); } catch (_) {}
                    }
                };

                const stepSelector = '#stepsDrawer [data-step-id], #timelineList .timeline-item[data-step-id], #timelineList .timeline-item';
                const getStepIdFromEl = (el) => el
                    ? (el.getAttribute('data-step-id') || el.getAttribute('data-step') || '')
                    : '';
                const queryStepElById = (sid) => {
                    if (!sid) return document.querySelector(stepSelector);
                    const esc = (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') ? CSS.escape(sid) : sid;
                    return document.querySelector(
                        `#stepsDrawer [data-step-id="${esc}"], `
                        + `#stepsDrawer [data-step="${esc}"], `
                        + `#timelineList .timeline-item[data-step-id="${esc}"], `
                        + `#timelineList .timeline-item[data-step="${esc}"]`
                    );
                };

                const doneIdSet = new Set();
                document.querySelectorAll(
                    '#stepsDrawer [data-step-id].is-done, #timelineList .timeline-item.is-done'
                ).forEach(el => {
                    const sid = getStepIdFromEl(el);
                    if (sid) doneIdSet.add(sid);
                });
                for (const sid of completedArr) {
                    if (typeof sid === 'string' && sid) doneIdSet.add(sid);
                }
                const doneStepIds = Array.from(doneIdSet);
                const firstStepId = getStepIdFromEl(document.querySelector(stepSelector));
                const curStepId = st.currentStep || st.stepId || st.step || '';

                const clickStepById = (sid) => {
                    const el = queryStepElById(sid);
                    if (!el) return;
                    const grp = el.closest('details.drawer-section-group, details');
                    if (grp && !grp.open) {
                        const sum = grp.querySelector('summary');
                        if (sum) {
                            try { sum.click(); } catch (_) {}
                        } else {
                            grp.open = true;
                        }
                    }
                    const fresh = el.isConnected ? el : queryStepElById(sid);
                    if (fresh) {
                        try { fresh.click(); } catch (_) {}
                    }
                };

                if (doneStepIds.length > 0 || completedArr.length > 0 || (firstStepId && curStepId !== firstStepId)) {
                    ensureDrawer(true);
                    for (const sid of doneStepIds) {
                        clickStepById(sid);
                        const chk = document.getElementById('chkStepCompleted');
                        if (chk && chk.checked) chk.click();
                    }
                    if (firstStepId) {
                        clickStepById(firstStepId);
                    }
                    const chkCur = document.getElementById('chkStepCompleted');
                    if (chkCur && chkCur.checked) chkCur.click();
                }

                // Collapse extra <details.drawer-section-group> back to default (only first/active group open)
                const drawerGroups = Array.from(document.querySelectorAll('#stepsDrawer details.drawer-section-group'));
                if (drawerGroups.length > 0) {
                    const activeEl = queryStepElById(firstStepId || curStepId);
                    const activeGrp = (activeEl && activeEl.closest('details.drawer-section-group')) || drawerGroups[0];
                    drawerGroups.forEach(grp => {
                        grp.open = (grp === activeGrp);
                    });
                }
                ensureDrawer(false);

                // Reset #animScrubber (fallback #animProgressSlider) to max (100) so Step 1-1 isn't left mid-sprue
                const scrubber = document.getElementById('animScrubber') || document.getElementById('animProgressSlider');
                if (scrubber) {
                    const maxVal = parseFloat(scrubber.max || '100');
                    const curVal = parseFloat(scrubber.value || '100');
                    if (Number.isFinite(maxVal) && Number.isFinite(curVal) && curVal < maxVal) {
                        scrubber.value = String(maxVal);
                        scrubber.dispatchEvent(new Event('input', { bubbles: true }));
                        scrubber.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                }
                // Re-pause if selecting firstStepId or scrubbing auto-started playback
                const playBtnPost = document.getElementById('btnTimelinePlay');
                if (getIsPlaying(getSt()) && playBtnPost) {
                    try { playBtnPost.click(); } catch (_) {}
                }

                const studioScope = ':is(#tab-3d, [data-panel="studio"])';

                // 10. Reset decalMode -> 'step' ONLY if dirty (prevents involuntarily opening #workshopExplainBar)
                st = getSt();
                if (st.decalMode && st.decalMode !== 'step') {
                    const decalStepBtn = document.querySelector(`${studioScope} [data-decal-mode="step"]`);
                    if (decalStepBtn) decalStepBtn.click();
                }

                // 11. Reset colorMode -> 'verified'
                st = getSt();
                if (st.colorMode && st.colorMode !== 'verified') {
                    const verBtn = document.querySelector(`${studioScope} [data-color-mode="verified"]`);
                    const allColorBtns = document.querySelectorAll(`${studioScope} [data-color-mode]`);
                    if (allColorBtns.length >= 2 && verBtn) {
                        verBtn.click();
                    } else {
                        const cToggle = document.querySelector(`${studioScope} #btnWorkshopColor`);
                        if (cToggle) cToggle.click();
                    }
                }

                // 12. Reset xrayMode -> 'off'
                st = getSt();
                if (st.xrayMode && st.xrayMode !== 'off') {
                    const offBtn = document.querySelector(`${studioScope} [data-xray-mode="off"]`);
                    const allXrayBtns = document.querySelectorAll(`${studioScope} [data-xray-mode]`);
                    if (allXrayBtns.length >= 3 && offBtn) {
                        offBtn.click();
                    } else {
                        const xToggle = document.querySelector(`${studioScope} #btnWorkshopXray`);
                        for (let i = 0; i < 4 && xToggle; i++) {
                            if (getSt().xrayMode === 'off') break;
                            xToggle.click();
                        }
                    }
                }

                // 13. Restore isolateStep (OFF), subAssemblyOnly & part labels (captured boot defaults), & funnelAttack (OFF)
                const targetSubAssembly = (typeof bootDefaults.subAssemblyOnly === 'boolean')
                    ? bootDefaults.subAssemblyOnly
                    : false;
                const targetLabels = (typeof bootDefaults.labelsActive === 'boolean')
                    ? bootDefaults.labelsActive
                    : false;
                st = getSt();
                if (st.isolateStep) {
                    const isoBtn = document.querySelector(`${studioScope} #btnWorkshopIsolate`);
                    if (isoBtn) isoBtn.click();
                }
                if (typeof st.subAssemblyOnly === 'boolean' && st.subAssemblyOnly !== targetSubAssembly) {
                    const scopeBtn = document.querySelector(`${studioScope} #btnWorkshopScope, #btnWorkshopScope`);
                    if (scopeBtn) scopeBtn.click();
                }
                const isLabelsActive = () => {
                    const curSt = getSt();
                    if (typeof curSt.showLabels === 'boolean') return curSt.showLabels;
                    if (typeof curSt.labelsVisible === 'boolean') return curSt.labelsVisible;
                    const lBtn = document.querySelector(`${studioScope} #btnToggleLabels, #btnToggleLabels`);
                    if (lBtn) {
                        const ap = lBtn.getAttribute('aria-pressed');
                        if (ap === 'true') return true;
                        if (ap === 'false') return false;
                        if (lBtn.classList.contains('is-active') || lBtn.classList.contains('active')) {
                            return true;
                        }
                    }
                    return Array.from(document.querySelectorAll('.part-callout-badge')).some(isElVisible);
                };
                if (isLabelsActive() !== targetLabels) {
                    const lBtn = document.querySelector(`${studioScope} #btnToggleLabels, #btnToggleLabels`);
                    if (lBtn) {
                        try { lBtn.click(); } catch (_) {}
                    }
                }
                const fStats = (dbg && typeof dbg.getFunnelStats === 'function')
                    ? (() => { try { return dbg.getFunnelStats() || {}; } catch (_) { return {}; } })()
                    : {};
                if (st.funnelAttack || fStats.attackActive || fStats.funnelAttack || fStats.deployed) {
                    const funBtn = document.querySelector(`${studioScope} #btnToggleFunnel`);
                    if (funBtn) funBtn.click();
                }

                // 14. Close any open mobile drawers/backdrops, studio popovers, & dismissible #workshopExplainBar
                const backdrop = document.getElementById('mobileDrawerBackdrop');
                if (backdrop && backdrop.classList.contains('is-open')) backdrop.click();
                document.querySelectorAll('.is-drawer-open [data-close-drawer], #pdf2dOutlineDrawer.is-drawer-open [data-close-drawer], #stepsDrawer.is-open [data-close-drawer]').forEach(b => {
                    try { b.click(); } catch (_) {}
                });
                if (backdrop && backdrop.classList.contains('is-open')) {
                    backdrop.classList.remove('is-open');
                }
                ['pdf2dOutlineDrawer', 'stepsDrawer'].forEach(id => {
                    const dr = document.getElementById(id);
                    if (dr && dr.classList.contains('is-drawer-open')) {
                        dr.classList.remove('is-drawer-open');
                    }
                });
                closeOpenPopovers();
                const explainBar = document.getElementById('workshopExplainBar');
                if (explainBar && isElVisible(explainBar)) {
                    const explainClose = explainBar.querySelector(
                        '[data-close-explain], .explain-close, button[aria-label*="Đóng"], button[aria-label*="Close"]'
                    );
                    if (explainClose) {
                        try { explainClose.click(); } catch (_) {}
                    }
                }

                try { localStorage.clear(); } catch (_) {}

                // 15. Dirty-state backstop: force fresh reload if ANY state, control, theme, kit, or drawer remained dirty
                if ((document.documentElement.dataset.theme || 'light') !== 'light') {
                    return true;
                }
                if (expectedKitId && dbg && typeof dbg.getKitInfo === 'function') {
                    try {
                        const info = dbg.getKitInfo();
                        if (!info || info.id !== expectedKitId) return true;
                    } catch (_) {
                        return true;
                    }
                }
                st = getSt();
                for (const arrKey of ['inspectedRunners', 'inspectedExtras', 'decalZonesDone', 'completedSteps']) {
                    if (Array.isArray(st[arrKey]) && st[arrKey].length > 0) {
                        return true;
                    }
                }
                if (typeof st.notes === 'string' && st.notes.trim().length > 0) {
                    return true;
                }
                if (isDrawerOpen()) {
                    return true;
                }
                if (
                    document.querySelectorAll('.step2d-part-tray input[type="checkbox"]:checked').length > 0
                    || Array.from(
                        document.querySelectorAll('.step2d-part-tray [role="checkbox"], .step2d-part-tray [data-part-check]')
                    ).some(isWrapperToggleActive)
                ) {
                    return true;
                }
                const curStepAfter = st.currentStep || st.stepId || st.step || '';
                if (firstStepId && curStepAfter !== firstStepId) {
                    return true;
                }
                const stageAfter = st.stageMode || st.stageViewMode || '';
                if (stageAfter && stageAfter !== 'assemble') {
                    return true;
                }
                if (st.routeMode && st.routeMode !== 'smart') {
                    return true;
                }
                if (st.colorMode && st.colorMode !== 'verified') {
                    return true;
                }
                if (st.xrayMode && st.xrayMode !== 'off') {
                    return true;
                }
                if (st.decalMode && st.decalMode !== 'step') {
                    return true;
                }
                if (
                    Boolean(st.isolateStep)
                    || Boolean(st.funnelAttack)
                    || (typeof st.subAssemblyOnly === 'boolean' && st.subAssemblyOnly !== targetSubAssembly)
                ) {
                    return true;
                }
                if (st.cinemaShowRunnerCuts === false) {
                    return true;
                }
                if (getIsPlaying(st)) {
                    return true;
                }
                if (!isDefaultSpeed()) {
                    return true;
                }
                if (isLabelsActive() !== targetLabels) {
                    return true;
                }
                if (scrubber) {
                    const mv = parseFloat(scrubber.max || '100');
                    const cv = parseFloat(scrubber.value || '100');
                    if (Number.isFinite(mv) && Number.isFinite(cv) && cv < mv) {
                        return true;
                    }
                }
                const overlaysSettled = Array.from(document.querySelectorAll(
                    '#studioOptionsPopover, #kitSwitcherPopover, #headerProgressPopover, #mobileDrawerBackdrop, #pdf2dOutlineDrawer'
                )).every((el) => {
                    if (el.classList.contains('is-open') || el.classList.contains('is-drawer-open')) {
                        return false;
                    }
                    const cs = window.getComputedStyle(el);
                    if (cs.display === 'none' || cs.visibility === 'hidden') return true;
                    if (el.id === 'pdf2dOutlineDrawer' && cs.position !== 'fixed') return true;
                    const r = el.getBoundingClientRect();
                    return r.width === 0 && r.height === 0;
                });
                return { needsHardReload: false, overlaysSettled };
            }""",
            {"expectedKitId": self.kit_id, "bootDefaults": boot_defaults},
        )

        needs_hard_reload = (
            reset_res
            if isinstance(reset_res, bool)
            else bool(reset_res.get("needsHardReload", True))
        )
        overlays_settled = (
            False
            if isinstance(reset_res, bool)
            else bool(reset_res.get("overlaysSettled", False))
        )

        if needs_hard_reload:
            p.evaluate("() => { try { localStorage.clear(); } catch (_) {} }")
            p.goto(f"{self.base_url}{self.default_path}", wait_until="domcontentloaded")
            self._wait_workshop_ready(self.kit_id)
            if self._boot_defaults is None:
                self._capture_boot_defaults()
        elif not overlays_settled:
            p.wait_for_function(
                """() => {
                    const els = Array.from(document.querySelectorAll(
                        '#studioOptionsPopover, #kitSwitcherPopover, #headerProgressPopover, #mobileDrawerBackdrop, #pdf2dOutlineDrawer'
                    ));
                    return els.every((el) => {
                        if (el.classList.contains('is-open') || el.classList.contains('is-drawer-open')) {
                            return false;
                        }
                        const cs = window.getComputedStyle(el);
                        if (cs.display === 'none' || cs.visibility === 'hidden') return true;
                        if (el.id === 'pdf2dOutlineDrawer' && cs.position !== 'fixed') return true;
                        const r = el.getBoundingClientRect();
                        return r.width === 0 && r.height === 0;
                    });
                }""",
                polling=50,
                timeout=15000,
            )

        self.console_errors.clear()
        self.page_errors.clear()
        return p


def _park_others(active: ManagedStudioPage, holders: Sequence[ManagedStudioPage]) -> None:
    for h in holders:
        if h is not active:
            h.park_non_3d()


@pytest.fixture(scope="session")
def _catalog_holder(
    webgl_browser: Browser, base_url: str
) -> Generator[ManagedStudioPage, None, None]:
    ctx = webgl_browser.new_context(viewport=DESKTOP_VIEWPORT, reduced_motion="reduce")
    _install_offline_font_stubs(ctx)
    holder = ManagedStudioPage(
        ctx, ctx.new_page(), base_url, DESKTOP_VIEWPORT, mode="catalog", kit_id=None
    )
    try:
        yield holder
    finally:
        ctx.close()


@pytest.fixture(scope="session")
def _mobile_catalog_holder(
    webgl_browser: Browser, base_url: str
) -> Generator[ManagedStudioPage, None, None]:
    ctx = webgl_browser.new_context(
        viewport=MOBILE_VIEWPORT,
        is_mobile=True,
        has_touch=True,
        device_scale_factor=1,
        reduced_motion="reduce",
    )
    _install_offline_font_stubs(ctx)
    holder = ManagedStudioPage(
        ctx, ctx.new_page(), base_url, MOBILE_VIEWPORT, mode="catalog", kit_id=None
    )
    try:
        yield holder
    finally:
        ctx.close()


@pytest.fixture(scope="session")
def _desktop_holder(
    webgl_browser: Browser, base_url: str
) -> Generator[ManagedStudioPage, None, None]:
    ctx = webgl_browser.new_context(viewport=DESKTOP_VIEWPORT, reduced_motion="reduce")
    _install_offline_font_stubs(ctx)
    holder = ManagedStudioPage(
        ctx, ctx.new_page(), base_url, DESKTOP_VIEWPORT, mode="workshop", kit_id=DEFAULT_KIT_ID
    )
    try:
        yield holder
    finally:
        ctx.close()


@pytest.fixture(scope="session")
def _mobile_holder(
    webgl_browser: Browser, base_url: str
) -> Generator[ManagedStudioPage, None, None]:
    ctx = webgl_browser.new_context(
        viewport=MOBILE_VIEWPORT,
        is_mobile=True,
        has_touch=True,
        device_scale_factor=1,
        reduced_motion="reduce",
    )
    _install_offline_font_stubs(ctx)
    holder = ManagedStudioPage(
        ctx, ctx.new_page(), base_url, MOBILE_VIEWPORT, mode="workshop", kit_id=DEFAULT_KIT_ID
    )
    try:
        yield holder
    finally:
        ctx.close()


@pytest.fixture(scope="session")
def _kit2_holder(
    webgl_browser: Browser, base_url: str
) -> Generator[ManagedStudioPage, None, None]:
    ctx = webgl_browser.new_context(viewport=DESKTOP_VIEWPORT, reduced_motion="reduce")
    _install_offline_font_stubs(ctx)
    holder = ManagedStudioPage(
        ctx, ctx.new_page(), base_url, DESKTOP_VIEWPORT, mode="workshop", kit_id=KIT2_ID
    )
    try:
        yield holder
    finally:
        ctx.close()


@pytest.fixture
def catalog_page(
    _catalog_holder: ManagedStudioPage,
    _mobile_catalog_holder: ManagedStudioPage,
    _desktop_holder: ManagedStudioPage,
    _mobile_holder: ManagedStudioPage,
    _kit2_holder: ManagedStudioPage,
) -> Generator[Page, None, None]:
    _park_others(
        _catalog_holder,
        (_catalog_holder, _mobile_catalog_holder, _desktop_holder, _mobile_holder, _kit2_holder),
    )
    p = _catalog_holder.fast_reset_catalog()
    yield p
    assert not _catalog_holder.page_errors, (
        f"Uncaught catalog pageerror(s): {_catalog_holder.page_errors}"
    )


@pytest.fixture
def mobile_catalog_page(
    _mobile_catalog_holder: ManagedStudioPage,
    _catalog_holder: ManagedStudioPage,
    _desktop_holder: ManagedStudioPage,
    _mobile_holder: ManagedStudioPage,
    _kit2_holder: ManagedStudioPage,
) -> Generator[Page, None, None]:
    _park_others(
        _mobile_catalog_holder,
        (_catalog_holder, _mobile_catalog_holder, _desktop_holder, _mobile_holder, _kit2_holder),
    )
    p = _mobile_catalog_holder.fast_reset_catalog()
    yield p
    assert not _mobile_catalog_holder.page_errors, (
        f"Uncaught mobile catalog pageerror(s): {_mobile_catalog_holder.page_errors}"
    )


@pytest.fixture
def desktop_page(
    _desktop_holder: ManagedStudioPage,
    _catalog_holder: ManagedStudioPage,
    _mobile_catalog_holder: ManagedStudioPage,
    _mobile_holder: ManagedStudioPage,
    _kit2_holder: ManagedStudioPage,
) -> Generator[Page, None, None]:
    _park_others(
        _desktop_holder,
        (_catalog_holder, _mobile_catalog_holder, _desktop_holder, _mobile_holder, _kit2_holder),
    )
    p = _desktop_holder.fast_reset()
    yield p
    assert not _desktop_holder.page_errors, (
        f"Uncaught desktop pageerror(s): {_desktop_holder.page_errors}"
    )


@pytest.fixture
def page(desktop_page: Page) -> Page:
    """Default `page` fixture alias pointing to `desktop_page` (`/kit/rx93-nu-verka`, 1440×900)."""
    return desktop_page


@pytest.fixture
def mobile_page(
    _mobile_holder: ManagedStudioPage,
    _catalog_holder: ManagedStudioPage,
    _mobile_catalog_holder: ManagedStudioPage,
    _desktop_holder: ManagedStudioPage,
    _kit2_holder: ManagedStudioPage,
) -> Generator[Page, None, None]:
    _park_others(
        _mobile_holder,
        (_catalog_holder, _mobile_catalog_holder, _desktop_holder, _mobile_holder, _kit2_holder),
    )
    p = _mobile_holder.fast_reset()
    yield p
    assert not _mobile_holder.page_errors, (
        f"Uncaught mobile pageerror(s): {_mobile_holder.page_errors}"
    )


@pytest.fixture
def kit2_page(
    _kit2_holder: ManagedStudioPage,
    _catalog_holder: ManagedStudioPage,
    _mobile_catalog_holder: ManagedStudioPage,
    _desktop_holder: ManagedStudioPage,
    _mobile_holder: ManagedStudioPage,
) -> Generator[Page, None, None]:
    _park_others(
        _kit2_holder,
        (_catalog_holder, _mobile_catalog_holder, _desktop_holder, _mobile_holder, _kit2_holder),
    )
    p = _kit2_holder.fast_reset()
    yield p
    assert not _kit2_holder.page_errors, (
        f"Uncaught kit2 pageerror(s): {_kit2_holder.page_errors}"
    )
