"""
Pytest E2E harness for RX-93 ν Gundam Studio (Tiers 1–4).

Guarantees:
- Zero `/tmp` writes and zero `__pycache__` / `.pytest_cache` residue (even under bare `pytest`)
- Ephemeral free TCP port for local `server.js` (0 hardcoded port 8080, 0 orphans on EXIT/SIGINT/SIGTERM)
- `http://localhost:<port>` origin safety (prevents 127.0.0.1 -> localhost redirect race)
- Seamless external `E2E_BASE_URL` support (readiness check on `/`, never `/healthz`)
- Session-scoped Chromium SwiftShader WebGL 2.0 with single-active-3D-loop parking
- Complete fast in-memory UI + button/checkbox + viewport + URL + localStorage reset between tests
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
from typing import Any, Dict, Generator, List, Optional, Set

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

# 2. Strict Disk Hygiene: Redirect TMPDIR away from /tmp even if pytest is invoked directly
_FALLBACK_SCRATCH: Optional[str] = None
if os.environ.get("TMPDIR", "/tmp").startswith("/tmp"):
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


def _wait_http_ready(check_url: str, timeout: float = 15.0) -> None:
    deadline = time.perf_counter() + timeout
    last_err: Optional[Exception] = None
    while time.perf_counter() < deadline:
        try:
            req = urllib.request.Request(
                check_url, headers={"User-Agent": "rx93-e2e-readiness/1.0"}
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
        _wait_http_ready(f"http://127.0.0.1:{port}/healthz")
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
    ) -> None:
        self.ctx = ctx
        self.page = page
        self.base_url = base_url
        self.canonical_viewport = dict(canonical_viewport)
        self.console_errors: List[str] = []
        self.page_errors: List[str] = []
        self.booted = False
        setattr(self.page, "_rx93_console_errors", self.console_errors)
        setattr(self.page, "_rx93_page_errors", self.page_errors)
        page.on("console", self._on_console)
        page.on("pageerror", lambda err: self.page_errors.append(str(err)))

    def _on_console(self, msg: Any) -> None:
        if msg.type == "error":
            self.console_errors.append(msg.text)

    def _wait_studio_ready(self) -> None:
        self.page.wait_for_function(
            """() => {
                const c = document.getElementById('webglCanvas');
                const tab = document.querySelector('[data-main-tab], [data-tab]');
                return Boolean((c && c.width > 0) || tab);
            }""",
            timeout=8000,
        )

    def ensure_booted(self) -> Page:
        if not self.booted or self.page.url == "about:blank":
            if self.page.viewport_size != self.canonical_viewport:
                self.page.set_viewport_size(self.canonical_viewport)
            self.console_errors.clear()
            self.page_errors.clear()
            self.page.goto(f"{self.base_url}/", wait_until="domcontentloaded")
            self._wait_studio_ready()
            self.booted = True
        return self.page

    def park_non_3d(self) -> None:
        """Park inactive session page on non-3D tab (`runners`) and flush 1 rAF so SwiftShader goes idle."""
        if not self.booted or self.page.is_closed():
            return
        try:
            self.page.evaluate(
                """() => new Promise((resolve) => {
                    const hud = document.getElementById('cinemaHudBar');
                    const exitBtn = document.getElementById('btnCinemaExit');
                    if (exitBtn && hud && !hud.hidden) exitBtn.click();
                    document.querySelectorAll('.studio-popover.is-open').forEach(p => {
                        p.classList.remove('is-open');
                    });
                    ['btnCinemaMenu', 'btnStudioOptions'].forEach(btnId => {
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

    def fast_reset(self) -> Page:
        """
        Complete opaque-box isolation between tests without destroying the WebGL2 context:
        1. Restores canonical viewport size if altered by responsive orientation tests.
        2. Navigates back to `/` if prior test navigated to a deep link or query/hash URL.
        3. Resets dialogs/modals, cinema, search/filter/notes inputs, checkbox AND button-style
           inspection/decal-zone toggles, decal/color/xray/stage modes, isolate/funnel toggles,
           routeMode='smart', step='1-1', clears localStorage, and forces a fresh `page.goto`
           if any residual in-memory state array or notes remains dirty.
        """
        p = self.ensure_booted()
        if p.viewport_size != self.canonical_viewport:
            p.set_viewport_size(self.canonical_viewport)

        parsed = urllib.parse.urlsplit(p.url)
        if (
            not p.url.startswith(self.base_url)
            or parsed.path not in ("", "/")
            or parsed.query
            or parsed.fragment
        ):
            try:
                p.evaluate("() => { try { localStorage.clear(); } catch (_) {} }")
            except Exception:
                pass
            p.goto(f"{self.base_url}/", wait_until="domcontentloaded")
            self._wait_studio_ready()

        needs_hard_reload = p.evaluate(
            """() => {
                try { localStorage.clear(); } catch (_) {}

                // 1. Close any open <dialog> or div-based zoom modals (#runnerZoomModal, etc.)
                document.querySelectorAll('dialog[open]').forEach(d => {
                    try { d.close(); } catch (_) {}
                });
                ['runnerZoomModal', 'manualZoomModal', 'svg2DZoomModal'].forEach(id => {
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
                            '[data-close-dialog], [data-close-modal], .modal-close, .dialog-close, '
                            + 'button[aria-label*="Đóng"], button[aria-label*="Close"]'
                        );
                        if (closeBtn) {
                            try { closeBtn.click(); } catch (_) {}
                        }
                    }
                });

                const closeOpenPopovers = () => {
                    document.querySelectorAll('.studio-popover.is-open').forEach(p => {
                        p.classList.remove('is-open');
                    });
                    ['btnCinemaMenu', 'btnStudioOptions'].forEach(btnId => {
                        const b = document.getElementById(btnId);
                        if (b) b.setAttribute('aria-expanded', 'false');
                    });
                };

                // 2. Restore cinemaShowRunnerCuts default (true), exit Cinema if active, & close open popovers
                const dbg = window.__RX93_STUDIO_DEBUG__;
                const getSt = () => (dbg && typeof dbg.getState === 'function') ? (dbg.getState() || {}) : {};
                let st = getSt();
                if (st.cinemaShowRunnerCuts === false) {
                    const rcBtn = document.querySelector('#btnCinemaRunnerCuts, [data-cinema-runner-cuts]');
                    if (rcBtn) rcBtn.click();
                }
                const exitBtn = document.getElementById('btnCinemaExit');
                const hud = document.getElementById('cinemaHudBar');
                if (exitBtn && hud && !hud.hidden) {
                    exitBtn.click();
                }
                closeOpenPopovers();

                // 3. Switch to main Tab 1 (Xưởng 3D)
                const tab3d = document.querySelector('[data-tab="3d"], [data-main-tab="studio"]');
                if (tab3d) tab3d.click();

                // 4. Clear Runner search/phase filter & Builder notes
                const searchInp = document.getElementById('runnerSearchInput');
                if (searchInp && searchInp.value !== '') {
                    searchInp.value = '';
                    searchInp.dispatchEvent(new Event('input', { bubbles: true }));
                }
                const phaseSel = document.getElementById('runnerPhaseFilter');
                if (phaseSel && phaseSel.value !== 'all') {
                    phaseSel.value = 'all';
                    phaseSel.dispatchEvent(new Event('change', { bubbles: true }));
                }
                const notesInp = document.getElementById('builderNotesInput');
                if (notesInp && notesInp.value !== '') {
                    notesInp.value = '';
                    notesInp.dispatchEvent(new Event('input', { bubbles: true }));
                }

                // 5. Return to Assemble stage mode
                const asmBtn = document.querySelector('[data-panel="studio"] [data-stage-mode="assemble"], #btnModeAssemble');
                if (asmBtn) asmBtn.click();

                // 6. Reset routeMode='smart' and section filter='all'
                const smartBtn = document.getElementById('btnModeSmart');
                if (smartBtn && !smartBtn.classList.contains('active') && !smartBtn.classList.contains('is-active')) {
                    smartBtn.click();
                }
                const secSel = document.getElementById('selSectionJump');
                if (secSel && secSel.value !== 'all') {
                    secSel.value = 'all';
                    secSel.dispatchEvent(new Event('change', { bubbles: true }));
                }

                // 7a. Uncheck input-based runner inspection, decal zone, and 2D/3D step completion checkboxes
                document.querySelectorAll(
                    '[data-runner-inspect]:checked, [data-runner-done]:checked, [data-decal-zone-check]:checked, [data-book-step-done]:checked'
                ).forEach(chk => {
                    try { chk.click(); } catch (_) {}
                });

                // 7b. Reset active button-style or wrapper-style [data-runner-inspect] / [data-decal-zone-check] toggles
                document.querySelectorAll(
                    '[data-runner-inspect], [data-decal-zone-check], [data-book-step-done]'
                ).forEach(el => {
                    if (el instanceof HTMLInputElement) return;
                    const nested = el.querySelector('input[type="checkbox"], input[type="radio"]');
                    if (nested) {
                        if (nested.checked) {
                            try { nested.click(); } catch (_) {}
                        }
                        return;
                    }
                    const ariaPressed = el.getAttribute('aria-pressed');
                    const ariaChecked = el.getAttribute('aria-checked');
                    const cls = el.classList;
                    const isActive = (
                        ariaPressed === 'true'
                        || ariaChecked === 'true'
                        || cls.contains('is-active')
                        || cls.contains('is-checked')
                        || cls.contains('active')
                        || cls.contains('inspected')
                        || cls.contains('is-done')
                    );
                    if (isActive && ariaPressed !== 'false' && ariaChecked !== 'false') {
                        try { el.click(); } catch (_) {}
                    }
                });

                const doneItems = Array.from(document.querySelectorAll('#timelineList .timeline-item.is-done'));
                if (doneItems.length > 25) {
                    return true; // Faster and cleaner to reload once if dozens of steps were completed
                }
                for (const item of doneItems) {
                    item.click();
                    const chk = document.getElementById('chkStepCompleted');
                    if (chk && chk.checked) chk.click();
                }

                // 8. Select Step 1-1 (#01) and verify #chkStepCompleted is unchecked
                const firstStep = document.querySelector('#timelineList .timeline-item');
                if (firstStep) firstStep.click();
                const chkCur = document.getElementById('chkStepCompleted');
                if (chkCur && chkCur.checked) chkCur.click();

                // 9. Reset decalMode -> 'step'
                const decalStepBtn = document.querySelector('[data-panel="studio"] [data-decal-mode="step"]');
                if (decalStepBtn) decalStepBtn.click();

                // 10. Reset colorMode -> 'verified'
                st = getSt();
                if (st.colorMode && st.colorMode !== 'verified') {
                    const verBtn = document.querySelector('[data-panel="studio"] [data-color-mode="verified"]');
                    const allColorBtns = document.querySelectorAll('[data-panel="studio"] [data-color-mode]');
                    if (allColorBtns.length >= 2 && verBtn) {
                        verBtn.click();
                    } else {
                        const cToggle = document.querySelector('[data-panel="studio"] #btnWorkshopColor');
                        if (cToggle) cToggle.click();
                    }
                }

                // 11. Reset xrayMode -> 'off'
                st = getSt();
                if (st.xrayMode && st.xrayMode !== 'off') {
                    const offBtn = document.querySelector('[data-panel="studio"] [data-xray-mode="off"]');
                    const allXrayBtns = document.querySelectorAll('[data-panel="studio"] [data-xray-mode]');
                    if (allXrayBtns.length >= 3 && offBtn) {
                        offBtn.click();
                    } else {
                        const xToggle = document.querySelector('[data-panel="studio"] #btnWorkshopXray');
                        for (let i = 0; i < 4 && xToggle; i++) {
                            if (getSt().xrayMode === 'off') break;
                            xToggle.click();
                        }
                    }
                }

                // 12. Ensure isolateStep & funnelAttack are OFF
                st = getSt();
                if (st.isolateStep) {
                    const isoBtn = document.querySelector('[data-panel="studio"] #btnWorkshopIsolate');
                    if (isoBtn) isoBtn.click();
                }
                const fStats = (dbg && typeof dbg.getFunnelStats === 'function') ? (dbg.getFunnelStats() || {}) : {};
                if (st.funnelAttack || fStats.attackActive || fStats.funnelAttack || fStats.deployed) {
                    const funBtn = document.querySelector('[data-panel="studio"] #btnToggleFunnel');
                    if (funBtn) funBtn.click();
                }

                // 13. Close any open mobile drawers/backdrops & studio popovers
                const backdrop = document.getElementById('mobileDrawerBackdrop');
                if (backdrop && backdrop.classList.contains('is-open')) backdrop.click();
                document.querySelectorAll('.is-drawer-open [data-close-drawer]').forEach(b => {
                    try { b.click(); } catch (_) {}
                });
                closeOpenPopovers();

                try { localStorage.clear(); } catch (_) {}

                // 14. Dirty-state backstop: reload via page.goto(base_url) if any state array or notes remained dirty
                st = getSt();
                for (const arrKey of ['inspectedRunners', 'inspectedExtras', 'decalZonesDone', 'completedSteps']) {
                    if (Array.isArray(st[arrKey]) && st[arrKey].length > 0) {
                        return true;
                    }
                }
                if (typeof st.notes === 'string' && st.notes.trim().length > 0) {
                    return true;
                }
                return false;
            }"""
        )

        if needs_hard_reload:
            p.evaluate("() => { try { localStorage.clear(); } catch (_) {} }")
            p.goto(f"{self.base_url}/", wait_until="domcontentloaded")
            self._wait_studio_ready()

        self.console_errors.clear()
        self.page_errors.clear()
        return p


@pytest.fixture(scope="session")
def _desktop_holder(
    webgl_browser: Browser, base_url: str
) -> Generator[ManagedStudioPage, None, None]:
    ctx = webgl_browser.new_context(viewport=DESKTOP_VIEWPORT, reduced_motion="reduce")
    _install_offline_font_stubs(ctx)
    holder = ManagedStudioPage(ctx, ctx.new_page(), base_url, DESKTOP_VIEWPORT)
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
    holder = ManagedStudioPage(ctx, ctx.new_page(), base_url, MOBILE_VIEWPORT)
    try:
        yield holder
    finally:
        ctx.close()


@pytest.fixture
def desktop_page(
    _desktop_holder: ManagedStudioPage, _mobile_holder: ManagedStudioPage
) -> Generator[Page, None, None]:
    _mobile_holder.park_non_3d()
    p = _desktop_holder.fast_reset()
    yield p
    assert not _desktop_holder.page_errors, (
        f"Uncaught desktop pageerror(s): {_desktop_holder.page_errors}"
    )


@pytest.fixture
def page(desktop_page: Page) -> Page:
    """Default `page` fixture alias pointing to `desktop_page` (1440×900)."""
    return desktop_page


@pytest.fixture
def mobile_page(
    _mobile_holder: ManagedStudioPage, _desktop_holder: ManagedStudioPage
) -> Generator[Page, None, None]:
    _desktop_holder.park_non_3d()
    p = _mobile_holder.fast_reset()
    yield p
    assert not _mobile_holder.page_errors, (
        f"Uncaught mobile pageerror(s): {_mobile_holder.page_errors}"
    )
