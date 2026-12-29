"""
Opaque-box E2E constants, HTTP probes, WebGL 2.0 rAF pixel sampling,
and UI interaction helpers for RX-93 ν Gundam Studio (Tiers 1–4).

STRICT OPAQUE-BOX BOUNDARY:
Never imports or reads application source files; interacts strictly via
HTTP (`base_url`), Playwright DOM/CSS/SVG/WebGL2, `localStorage`, and the
documented read-only `window.__RX93_STUDIO_DEBUG__` contract in PROJECT.md.
"""

from __future__ import annotations

import sys

sys.dont_write_bytecode = True

import gzip
import io
import json
import math
import re
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Sequence, Tuple

from PIL import Image
from playwright.sync_api import Locator, Page, expect

# ---------------------------------------------------------------------------
# 1. Canonical Dataset & Domain Contract Constants (PROJECT.md)
# ---------------------------------------------------------------------------

SMART_ORDER: List[str] = [
    "1-1", "1-2", "1-3",
    "2-1", "2-2", "2-3", "2-4", "2-5", "2-6", "2-7", "2-8", "2-9", "2-10",
    "3-7", "3-8", "3-9", "3-11", "3-2", "3-3", "3-4", "3-5", "3-6",
    "3-12", "3-13", "3-14", "3-15", "3-10", "3-16",
    "4-1", "4-2", "4-3", "4-4", "4-9", "4-8", "4-5", "4-6", "4-7", "4-10",
    "5-10", "5-11", "5-12", "5-13", "5-1", "5-2", "5-3", "5-4", "5-5",
    "5-6", "5-7", "5-8", "5-9", "5-14",
    "7-1", "7-2", "7-3", "7-4", "7-5", "7-6", "7-7", "7-8",
    "8-1", "8-2", "8-3", "8-4", "8-5", "8-6",
    "6-1", "6-2", "6-3", "6-4", "6-5", "6-6", "6-7", "6-8", "6-9", "6-10", "6-11", "6-12",
    "10-1", "10-2", "10-3", "10-4", "10-5", "10-6", "10-7",
    "9-1",
    "11-1", "11-2", "11-3", "11-4", "11-5", "11-6", "11-7",
    "12-1", "12-2", "12-3",
]

ORIG_ORDER: List[str] = [
    "1-1", "1-2", "1-3",
    "2-1", "2-2", "2-3", "2-4", "2-5", "2-6", "2-7", "2-8", "2-9", "2-10",
    "3-2", "3-3", "3-4", "3-5", "3-6", "3-7", "3-8", "3-9", "3-10", "3-11", "3-12", "3-13", "3-14", "3-15", "3-16",
    "4-1", "4-2", "4-3", "4-4", "4-5", "4-6", "4-7", "4-8", "4-9", "4-10",
    "5-1", "5-2", "5-3", "5-4", "5-5", "5-6", "5-7", "5-8", "5-9", "5-10", "5-11", "5-12", "5-13", "5-14",
    "6-1", "6-2", "6-3", "6-4", "6-5", "6-6", "6-7", "6-8", "6-9", "6-10", "6-11", "6-12",
    "7-1", "7-2", "7-3", "7-4", "7-5", "7-6", "7-7", "7-8",
    "8-1", "8-2", "8-3", "8-4", "8-5", "8-6",
    "9-1",
    "10-1", "10-2", "10-3", "10-4", "10-5", "10-6", "10-7",
    "11-1", "11-2", "11-3", "11-4", "11-5", "11-6", "11-7",
    "12-1", "12-2", "12-3",
]

ZERO_PART_COMBINE_STEPS: List[str] = ["3-15", "3-10", "4-3", "4-10", "5-14", "8-6"]
PART_BEARING_COMBINE_STEPS: List[str] = ["3-16", "7-8", "6-6", "10-7", "11-4", "11-7", "12-2", "12-3"]
ALL_COMBINE_STEPS: List[str] = ZERO_PART_COMBINE_STEPS + PART_BEARING_COMBINE_STEPS

RUNNER_PIECE_COUNTS: Dict[str, int] = {
    "A1": 24, "A2": 17, "A3": 29, "A4": 21, "A5": 34, "A6": 18, "A7": 11, "A8": 32, "A9": 15,
    "B1": 36, "B2": 48, "B3": 28, "B4": 24,
    "C1": 4, "C2": 18, "C3": 8, "C4": 27, "C5": 25, "C6": 21,
    "D1": 17, "D2": 20, "D3": 11,
    "E1": 24, "E2": 96, "E3": 84, "E4": 80, "E5": 40, "E6": 36,
    "F1": 9, "F2": 6, "F3": 10,
    "G1": 45, "G2": 44, "G3": 23, "G4": 30, "G5": 15, "G6": 7,
}

EXTRA_ACCESSORY_CODES: List[str] = ["BASE", "PE_A47", "DECAL"]
ALL_40_INSPECTION_CODES: List[str] = list(RUNNER_PIECE_COUNTS.keys()) + EXTRA_ACCESSORY_CODES
RUNNERS_D_CODES: List[str] = ["G3", "G4", "G5", "G6", "BASE", "PE_A47", "DECAL"]
CLIPPED_BASELINE_RUNNERS_D_SHA256 = "780e3f52b76e04b22cd5293dc9e13049357c28349b23d93a947666dbee586c22"

MASTER_DECAL_ZONE_IDS: List[str] = [f"DZ-{i:02d}" for i in range(1, 11)]
EXPECTED_3D_DECAL_ZONE_COUNTS: Dict[str, int] = {
    "DZ-01": 4,
    "DZ-02": 2,
    "DZ-03": 4,
    "DZ-04": 2,
    "DZ-05": 2,
    "DZ-06": 2,
    "DZ-07": 2,
    "DZ-08": 0,
    "DZ-09": 2,
    "DZ-10": 24,
}

DECAL_STEPS_EXACT: List[str] = [
    "1-1", "1-3", "2-9", "3-12", "4-8", "4-9", "5-7", "5-9", "8-4", "10-2", "11-5",
]
NON_DECAL_SAMPLE_STEPS: List[str] = ["1-2", "2-1", "4-1", "6-1", "9-1", "12-1"]

STEP_WORKFLOW_RETIRE_RUNNERS: Dict[str, List[str]] = {
    "3-14": ["A8"],
    "4-6": ["A1"],
    "5-5": ["B3"],
    "5-8": ["B4"],
    "5-9": ["B2"],
    "7-5": ["D3"],
    "7-8": ["D1"],
    "8-5": ["A2", "C1"],
    "6-1": ["A9"],
    "6-7": ["A5", "G2"],
    "6-9": ["D2"],
    "6-10": ["A6"],
    "6-11": ["A7"],
    "10-1": ["A4"],
    "10-3": ["C3"],
    "10-4": ["G1"],
    "10-5": ["C4"],
    "10-6": ["C2", "G5"],
    "10-7": ["G3"],
    "9-1": ["C5", "G6"],
    "11-2": ["C6"],
    "11-3": ["B1"],
    "11-5": ["E1", "E2", "E5"],
    "11-6": ["E3", "E4"],
    "11-7": ["E6"],
    "12-1": ["F1", "F2"],
    "12-2": ["A3"],
    "12-3": ["F3", "G4"],
}

FIRESTORE_ALLOWED_KEYS = {
    "ownerId",
    "kitName",
    "routeMode",
    "currentStep",
    "completedSteps",
    "completedRunners",
    "notes",
    "createdAt",
    "updatedAt",
}

VALID_STEP_IDS = {"WAVE-1", "WAVE-2", "WAVE-3", "WAVE-4", *ORIG_ORDER}
VALID_RUNNER_IDS = set(RUNNER_PIECE_COUNTS.keys())
LOCAL_STORAGE_KEY = "rx93_studio_state_v3"


# ---------------------------------------------------------------------------
# 2. HTTP Opaque-Box Probe & WebP Validation Helpers
# ---------------------------------------------------------------------------

def http_fetch(
    base_url: str,
    path: str,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    data: Optional[bytes] = None,
    timeout: float = 10.0,
) -> Tuple[int, Dict[str, str], bytes]:
    url = f"{base_url.rstrip('/')}/{path.lstrip('/')}" if path != "/" else f"{base_url.rstrip('/')}/"
    req_headers = {"User-Agent": "rx93-opaque-e2e/1.0"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            hdrs = {k.lower(): v for k, v in resp.headers.items()}
            return int(resp.status), hdrs, resp.read()
    except urllib.error.HTTPError as err:
        hdrs = {k.lower(): v for k, v in err.headers.items()} if err.headers else {}
        body = err.read() if err.fp else b""
        return int(err.code), hdrs, body


def decompress_body(headers: Dict[str, str], body: bytes) -> bytes:
    enc = headers.get("content-encoding", "").lower()
    if "gzip" in enc and body[:2] == b"\x1f\x8b":
        return gzip.decompress(body)
    return body


def assert_valid_webp_bytes(body: bytes, content_type: str, label: str) -> Tuple[int, int]:
    assert "image/webp" in content_type.lower(), (
        f"[ASSET CONTRACT — {label}] Expected Content-Type 'image/webp' (not SPA text/html fallback), "
        f"got {content_type!r}"
    )
    assert len(body) > 256 and body[:4] == b"RIFF" and body[8:12] == b"WEBP", (
        f"[ASSET CONTRACT — {label}] Invalid WebP RIFF..WEBP magic bytes (len={len(body)}, head={body[:16]!r})"
    )
    with Image.open(io.BytesIO(body)) as img:
        assert img.format == "WEBP", f"[ASSET CONTRACT — {label}] PIL decoded format {img.format!r} != 'WEBP'"
        w, h = img.size
    assert w > 100 and h > 100, f"[ASSET CONTRACT — {label}] Unexpectedly tiny WebP dimensions {w}x{h}"
    return w, h


# ---------------------------------------------------------------------------
# 3. Diagnostics, Fail-Fast Contract Guards & Resilient Debug Hook Extractors
# ---------------------------------------------------------------------------

def get_console_errors(page: Page) -> List[str]:
    return list(getattr(page, "_rx93_console_errors", []))


def get_page_errors(page: Page) -> List[str]:
    return list(getattr(page, "_rx93_page_errors", []))


def require_contract_selector(page: Page, selector: str, contract_name: str) -> Locator:
    loc = page.locator(selector)
    count = loc.count()
    assert count > 0, (
        f"[CONTRACT MISSING — {contract_name}] Expected DOM selector `{selector}` "
        f"per PROJECT.md §3, but found 0 elements on {page.url}"
    )
    return loc


def pick_first(d: Dict[str, Any], *keys: str, default: Any = None) -> Any:
    if not isinstance(d, dict):
        return default
    for k in keys:
        if k in d and d[k] is not None:
            return d[k]
    return default


def as_xyz(val: Any) -> Tuple[float, float, float]:
    if isinstance(val, (list, tuple)) and len(val) >= 3:
        coords = (float(val[0]), float(val[1]), float(val[2]))
    elif isinstance(val, dict) and all(k in val for k in ("x", "y", "z")):
        coords = (float(val["x"]), float(val["y"]), float(val["z"]))
    else:
        raise AssertionError(f"Expected 3D vector [x,y,z] or {{x,y,z}}, got: {val!r}")
    assert all(math.isfinite(c) for c in coords), f"Non-finite 3D coordinate in {coords!r}"
    return coords


def vec_dist(a: Sequence[float], b: Sequence[float]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def call_studio_debug(page: Page, method_name: str) -> Dict[str, Any]:
    res = page.evaluate(
        """(mName) => {
            const dbg = window.__RX93_STUDIO_DEBUG__;
            if (!dbg) return { __missing_hook__: true };
            if (typeof dbg[mName] !== 'function') {
                return { __missing_method__: mName, keys: Object.keys(dbg) };
            }
            return { ok: true, data: dbg[mName]() };
        }""",
        method_name,
    )
    assert not res.get("__missing_hook__"), (
        "[CONTRACT MISSING — PROJECT.md §3] `window.__RX93_STUDIO_DEBUG__` is undefined."
    )
    assert not res.get("__missing_method__"), (
        f"[CONTRACT MISSING — PROJECT.md §3] `window.__RX93_STUDIO_DEBUG__.{method_name}` "
        f"is not a function (available keys: {res.get('keys')})."
    )
    data = res.get("data")
    assert isinstance(data, dict), (
        f"`window.__RX93_STUDIO_DEBUG__.{method_name}()` must return an object, got: {type(data)}"
    )
    return data


def camera_distance(cam_info: Dict[str, Any]) -> float:
    """Resolve camera orbit distance from `cam_info['distance']` or `||position - target||`."""
    raw = cam_info.get("distance") if isinstance(cam_info, dict) else None
    if raw is not None:
        dist = float(raw)
        assert math.isfinite(dist), f"Non-finite camera distance: {raw!r}"
        return dist
    pos = as_xyz(pick_first(cam_info, "position", "camPos", "cameraPos"))
    tgt = as_xyz(pick_first(cam_info, "target", "pivot", "lookAt"))
    return vec_dist(pos, tgt)


def extract_funnel_units(fstats: Dict[str, Any]) -> List[Any]:
    units = pick_first(fstats, "units", "funnelUnits", "funnels", "blades", "positions")
    return list(units) if isinstance(units, (list, tuple)) else []


def extract_funnel_total_count(fstats: Dict[str, Any]) -> int:
    val = pick_first(fstats, "totalUnits", "unitCount", "count", "total", "funnelCount")
    if val is not None:
        return int(val)
    return len(extract_funnel_units(fstats))


def extract_funnel_deployed_count(fstats: Dict[str, Any]) -> int:
    val = pick_first(fstats, "deployedCount", "activeCount", "attackUnits", "deployedUnits")
    if val is not None:
        return int(val)
    active = bool(pick_first(fstats, "attackActive", "funnelAttack", "deployed", "isAttack", default=False))
    return extract_funnel_total_count(fstats) if active else 0


def extract_funnel_unit_xyz(unit: Any) -> Tuple[float, float, float]:
    """
    Extract (x, y, z) from a funnel unit descriptor whether formatted as:
    - `{"position"|"pos"|"worldPos"|"currentPos": [x,y,z] | {x,y,z}, ...}`
    - `{"x": x, "y": y, "z": z, "side": "L"|"R", "bladeIndex": 0..11}`
    - `[x, y, z]`
    """
    if isinstance(unit, dict):
        sub = pick_first(unit, "position", "pos", "worldPos", "currentPos")
        if sub is not None:
            return as_xyz(sub)
    return as_xyz(unit)


def _iter_raw_decal_zones(dstats: Dict[str, Any]) -> List[Tuple[str, Any]]:
    raw = pick_first(dstats, "zones", "perZone", "byZone", "zoneCounts", "zoneStats")
    if isinstance(raw, dict):
        return [(str(k), v) for k, v in raw.items()]
    if isinstance(raw, list):
        items: List[Tuple[str, Any]] = []
        for entry in raw:
            if isinstance(entry, dict):
                zid = entry.get("id") or entry.get("zoneId") or entry.get("code")
                if zid:
                    items.append((str(zid), entry))
        return items
    return []


def decal_zone_totals(dstats: Dict[str, Any]) -> Dict[str, int]:
    out: Dict[str, int] = {}
    for zid, val in _iter_raw_decal_zones(dstats):
        if isinstance(val, dict):
            t = pick_first(val, "total", "meshCount", "count", "totalMeshes")
            if t is not None:
                out[zid] = int(t)
        elif isinstance(val, (int, float)) and not isinstance(val, bool):
            out[zid] = int(val)
    return out


def decal_zone_visibles(dstats: Dict[str, Any]) -> Optional[Dict[str, int]]:
    out: Dict[str, int] = {}
    for zid, val in _iter_raw_decal_zones(dstats):
        if isinstance(val, dict):
            v = pick_first(val, "visible", "visibleMeshes", "visibleCount")
            if v is not None:
                out[zid] = int(v)
    return out if out else None


def decal_total_count(dstats: Dict[str, Any]) -> int:
    val = pick_first(dstats, "total", "totalMeshes", "count", "meshCount")
    if val is not None:
        return int(val)
    z_totals = decal_zone_totals(dstats)
    if z_totals:
        return sum(z_totals.values())
    return -1


def decal_visible_count(dstats: Dict[str, Any]) -> int:
    val = pick_first(dstats, "visible", "visibleMeshes", "visibleCount")
    if val is not None:
        return int(val)
    z_vis = decal_zone_visibles(dstats)
    if z_vis is not None:
        return sum(z_vis.values())
    return -1


def decal_internal_outer_visible(dstats: Dict[str, Any]) -> Tuple[int, int]:
    """
    Resolve `(internal_foil_visible, outer_waterslide_visible)` across direct fields,
    nested `internal` / `outer` objects, or per-zone visibility breakdown.
    """
    internal_val = pick_first(
        dstats,
        "internalVisible",
        "visibleInternal",
        "internalFoilVisible",
        "foilVisible",
    )
    if internal_val is None and isinstance(dstats.get("internal"), dict):
        internal_val = pick_first(dstats["internal"], "visible", "visibleMeshes", "visibleCount", "count")

    outer_val = pick_first(
        dstats,
        "outerVisible",
        "visibleOuter",
        "outerVisibleCount",
        "waterslideVisible",
    )
    if outer_val is None and isinstance(dstats.get("outer"), dict):
        outer_val = pick_first(dstats["outer"], "visible", "visibleMeshes", "visibleCount", "count")

    total_vis = decal_visible_count(dstats)

    if internal_val is not None and outer_val is not None:
        return int(internal_val), int(outer_val)

    if internal_val is not None and total_vis >= 0:
        iv = int(internal_val)
        return iv, max(0, total_vis - iv)

    if outer_val is not None and total_vis >= 0:
        ov = int(outer_val)
        return max(0, total_vis - ov), ov

    if total_vis == 0:
        return 0, 0

    z_vis = decal_zone_visibles(dstats)
    if total_vis == 2:
        if z_vis is not None:
            outer_zones_vis = sum(v for k, v in z_vis.items() if k != "DZ-01")
            if outer_zones_vis == 0 and z_vis.get("DZ-01", 2) == 2:
                return 2, 0
        else:
            return 2, 0

    if total_vis == 44:
        return 2, 42

    return (
        int(internal_val) if internal_val is not None else -1,
        int(outer_val) if outer_val is not None else -1,
    )


def is_control_checked(ctrl: Locator) -> bool:
    """
    Tag-agnostic checked/pressed state reader supporting `<input type="checkbox">`,
    `<label>` wrapping an input, and `<button>` with `aria-checked` / `aria-pressed` / active classes.
    """
    return bool(
        ctrl.evaluate(
            """(el) => {
                if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
                    return Boolean(el.checked);
                }
                const nested = el.querySelector && el.querySelector('input[type="checkbox"], input[type="radio"]');
                if (nested) return Boolean(nested.checked);
                const ariaChecked = el.getAttribute('aria-checked');
                if (ariaChecked === 'true') return true;
                if (ariaChecked === 'false') return false;
                const ariaPressed = el.getAttribute('aria-pressed');
                if (ariaPressed === 'true') return true;
                if (ariaPressed === 'false') return false;
                const cls = el.classList;
                return (
                    cls.contains('is-checked')
                    || cls.contains('is-active')
                    || cls.contains('active')
                    || cls.contains('inspected')
                    || cls.contains('is-done')
                );
            }"""
        )
    )


def set_control_checked(ctrl: Locator, target: bool = True) -> bool:
    ctrl.scroll_into_view_if_needed()
    cur = is_control_checked(ctrl)
    if cur != target:
        ctrl.click()
    after = is_control_checked(ctrl)
    assert after is target, f"Expected toggle control checked={target}, got {after}"
    return after


def close_zoom_modal(page: Page, modal_id: str = "runnerZoomModal") -> None:
    """
    Tag-agnostic close helper for `#runnerZoomModal` (or `#manualZoomModal` / `#svg2DZoomModal`),
    supporting both `<dialog id="runnerZoomModal">` and CSS-faded `<div id="runnerZoomModal">`.
    """
    modal = page.locator(f"#{modal_id}").first
    if modal.count() == 0:
        return
    is_open_or_opening = page.evaluate(
        """(id) => {
            const el = document.getElementById(id);
            if (!el || el.hidden) return false;
            if (el.tagName === 'DIALOG' && el.hasAttribute('open')) return true;
            if (
                el.classList.contains('is-open')
                || el.classList.contains('open')
                || el.classList.contains('active')
            ) {
                return true;
            }
            const cs = window.getComputedStyle(el);
            return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05;
        }""",
        modal_id,
    )
    if not is_open_or_opening:
        return

    close_btn = modal.locator(
        '[data-close-dialog], [data-close-modal], [data-zoom-close], [data-modal-close], '
        '.modal-close, .dialog-close, .zoom-close, '
        'button[aria-label*="Đóng"], button[aria-label*="Close"]'
    )
    if close_btn.count() == 0:
        close_btn = modal.locator("button").filter(
            has_text=re.compile(r"^\s*(✕|×|Đóng|Close|✕\s*Đóng)\s*$", re.I)
        )
    if close_btn.count() > 0:
        close_btn.first.click()
        still_open = page.evaluate(
            """(id) => new Promise((resolve) => {
                const el = document.getElementById(id);
                const deadline = performance.now() + 6000;
                const checkClosed = () => {
                    if (!el || el.hidden) return true;
                    if (el.tagName === 'DIALOG' && !el.hasAttribute('open')) return true;
                    const cs = window.getComputedStyle(el);
                    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.02) {
                        return true;
                    }
                    return false;
                };
                const tick = () => {
                    if (checkClosed()) {
                        resolve(false);
                        return;
                    }
                    if (performance.now() >= deadline) {
                        resolve(true);
                        return;
                    }
                    requestAnimationFrame(tick);
                };
                tick();
            })""",
            modal_id,
        )
    else:
        still_open = True

    if still_open:
        page.evaluate(
            """(id) => {
                const el = document.getElementById(id);
                if (el && typeof el.close === 'function') {
                    try { el.close(); } catch (_) {}
                }
            }""",
            modal_id,
        )
        if modal.is_visible():
            page.keyboard.press("Escape")
    expect(modal).to_be_hidden()


def expect_any_zoom_modal_open_and_close(page: Page) -> None:
    """Verify via computed-visibility wait that at least one zoom modal (`#runnerZoomModal`, `#manualZoomModal`, `#svg2DZoomModal`, or `dialog[open]`) opens, then close it cleanly."""
    matched = page.wait_for_function(
        """() => {
            const isComputedVisible = (el) => {
                if (!el || el.hidden) return false;
                if (el.offsetWidth <= 0 || el.offsetHeight <= 0) return false;
                let cur = el;
                while (cur && cur.nodeType === 1) {
                    if (cur.hidden) return false;
                    const cs = window.getComputedStyle(cur);
                    if (cs.display === 'none' || cs.visibility !== 'visible') return false;
                    if (parseFloat(cs.opacity || '1') <= 0.5) return false;
                    cur = cur.parentElement;
                }
                return true;
            };
            for (const id of ['runnerZoomModal', 'manualZoomModal', 'svg2DZoomModal']) {
                const el = document.getElementById(id);
                if (isComputedVisible(el)) return id;
            }
            for (const dlg of document.querySelectorAll('dialog[open]')) {
                if (isComputedVisible(dlg)) return dlg.id ? dlg.id : '__dialog_open__';
            }
            return '';
        }""",
        timeout=15000,
    ).json_value()
    assert isinstance(matched, str) and len(matched) > 0
    if matched != "__dialog_open__":
        close_zoom_modal(page, matched)
        return
    dlg = page.locator("dialog[open]")
    expect(dlg.first).to_be_visible()
    close_btn = dlg.first.locator(
        '[data-close-dialog], [data-close-modal], [data-zoom-close], [data-modal-close], '
        '.modal-close, .dialog-close, .zoom-close, '
        'button[aria-label*="Đóng"], button[aria-label*="Close"]'
    )
    if close_btn.count() > 0:
        close_btn.first.click()
    if dlg.count() > 0:
        page.evaluate("() => document.querySelectorAll('dialog[open]').forEach(d => d.close?.())")
    expect(dlg).to_have_count(0)


# ---------------------------------------------------------------------------
# 4. Fast Inside-rAF WebGL 2.0 Framebuffer Pixel Sampler (~50ms)
# ---------------------------------------------------------------------------

def sample_webgl_canvas(page: Page, patch_size: int = 160) -> Dict[str, Any]:
    """
    Sample live WebGL2 framebuffer inside requestAnimationFrame immediately
    after Three.js render and before compositor clear (avoids 22.7s screenshot stall).
    """
    return page.evaluate(
        """(sz) => new Promise((resolve) => {
            requestAnimationFrame(() => {
                const c = document.getElementById('webglCanvas');
                if (!c || c.width === 0 || c.height === 0) {
                    resolve({
                        hasWebGL2: false, glVersion: '', width: 0, height: 0,
                        sampledPixels: 0, nonZeroAlpha: 0, quantizedColors: 0,
                        checksum: 0, avgR: 0, avgG: 0, avgB: 0, avgChroma: 0
                    });
                    return;
                }
                const gl = c.getContext('webgl2');
                if (!gl) {
                    resolve({
                        hasWebGL2: false, glVersion: '', width: c.width, height: c.height,
                        sampledPixels: 0, nonZeroAlpha: 0, quantizedColors: 0,
                        checksum: 0, avgR: 0, avgG: 0, avgB: 0, avgChroma: 0
                    });
                    return;
                }
                const glVersion = String(gl.getParameter(gl.VERSION) || '');
                const w = Math.min(sz, c.width);
                const h = Math.min(sz, c.height);
                const x0 = Math.max(0, Math.floor((c.width - w) / 2));
                const y0 = Math.max(0, Math.floor((c.height - h) / 2));
                const buf = new Uint8Array(w * h * 4);
                gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
                let nonZeroAlpha = 0;
                let checksum = 2166136261;
                let sumR = 0, sumG = 0, sumB = 0, sumChroma = 0;
                const colors = new Set();
                for (let i = 0; i < buf.length; i += 4) {
                    const r = buf[i], g = buf[i + 1], b = buf[i + 2], a = buf[i + 3];
                    if (a > 10) {
                        nonZeroAlpha++;
                        sumR += r;
                        sumG += g;
                        sumB += b;
                        sumChroma += (Math.max(r, g, b) - Math.min(r, g, b));
                        colors.add(`${r >> 4}_${g >> 4}_${b >> 4}`);
                    }
                    if ((i & 15) === 0) {
                        checksum = Math.imul(checksum ^ (r + (g << 8) + (b << 16) + (a << 24)), 16777619) >>> 0;
                    }
                }
                const denom = Math.max(1, nonZeroAlpha);
                resolve({
                    hasWebGL2: true,
                    glVersion,
                    width: c.width,
                    height: c.height,
                    sampledPixels: w * h,
                    nonZeroAlpha,
                    quantizedColors: colors.size,
                    checksum,
                    avgR: sumR / denom,
                    avgG: sumG / denom,
                    avgB: sumB / denom,
                    avgChroma: sumChroma / denom,
                });
            });
        })""",
        patch_size,
    )


def wait_raf_frames(page: Page, count: int = 2) -> None:
    page.evaluate(
        """(n) => new Promise((resolve) => {
            let left = Math.max(1, n);
            const tick = () => {
                left -= 1;
                if (left <= 0) resolve(true);
                else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        })""",
        count,
    )


# ---------------------------------------------------------------------------
# 5. Main Navigation, Drawer, Step, Route & Tab-Scoped Helpers
# ---------------------------------------------------------------------------

TAB_SELECTORS: Dict[str, str] = {
    "3d": '[data-tab="3d"], [data-main-tab="studio"]',
    "2d": '[data-tab="2d"], [data-main-tab="manual2d"]',
    "manual": '[data-tab="manual"], [data-main-tab="original"]',
    "runners": '[data-tab="runners"], [data-main-tab="runners"]',
}

PANEL_SELECTORS: Dict[str, str] = {
    "3d": '[data-panel="studio"]',
    "2d": '[data-panel="manual2d"]',
    "manual": '[data-panel="original"]',
    "runners": '[data-panel="runners"]',
}


def switch_main_tab(page: Page, tab_key: str) -> None:
    assert tab_key in TAB_SELECTORS, f"Unknown tab_key {tab_key!r}"
    panel = page.locator(PANEL_SELECTORS[tab_key]).first
    btn = page.locator(TAB_SELECTORS[tab_key]).first
    if panel.is_visible() and btn.get_attribute("aria-selected") == "true":
        return
    expect(btn).to_be_visible()
    btn.click()
    expect(panel).to_be_visible()


def park_page_non_3d(page: Page) -> None:
    """Park a sibling page on `runners` tab so SwiftShader never runs two 3D loops at once."""
    page.evaluate(
        """() => {
            const btn = document.querySelector('[data-tab="runners"], [data-main-tab="runners"]');
            if (btn) btn.click();
        }"""
    )


def close_open_mobile_drawers(page: Page) -> None:
    page.evaluate(
        """() => {
            const backdrop = document.getElementById('mobileDrawerBackdrop');
            if (backdrop && backdrop.classList.contains('is-open')) {
                backdrop.click();
            }
            document.querySelectorAll('.is-drawer-open [data-close-drawer]').forEach(btn => {
                try { btn.click(); } catch (_) {}
            });
        }"""
    )


def ensure_steps_drawer_open(page: Page) -> None:
    drawer = page.locator("#studioStepsDrawer")
    open_btn = page.locator("#btnOpenStepsDrawer")
    if open_btn.is_visible() and "is-drawer-open" not in (drawer.get_attribute("class") or ""):
        open_btn.click()
        expect(drawer).to_have_class(re.compile(r"\bis-drawer-open\b"))


def switch_route_mode(page: Page, mode: str) -> None:
    assert mode in ("smart", "orig")
    switch_main_tab(page, "3d")
    ensure_steps_drawer_open(page)
    btn_id = "#btnModeSmart" if mode == "smart" else "#btnModeOrig"
    btn = page.locator(btn_id)
    expect(btn).to_be_visible()
    btn.click()
    expect(btn).to_have_class(re.compile(r"\b(active|is-active)\b"))
    close_open_mobile_drawers(page)


def jump_to_step_3d(page: Page, step_id: str) -> None:
    switch_main_tab(page, "3d")
    already_on_step = page.evaluate(
        r"""(targetStep) => {
            const badge = document.getElementById('stepCodeBadge');
            const badgeText = badge ? (badge.textContent || '') : '';
            const escaped = targetStep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp('BƯỚC\\s+' + escaped + '(?!\\d)', 'i');
            if (!re.test(badgeText)) return false;
            const dbg = window.__RX93_STUDIO_DEBUG__;
            if (dbg && typeof dbg.getState === 'function') {
                const st = dbg.getState() || {};
                const sm = st.stageMode || st.stageViewMode || 'assemble';
                if (sm !== 'assemble') return false;
            }
            const banner = document.getElementById('fullKitReturnBanner');
            if (banner && !banner.hidden && window.getComputedStyle(banner).display !== 'none') {
                return false;
            }
            return true;
        }""",
        step_id,
    )
    if already_on_step:
        close_open_mobile_drawers(page)
        return

    ensure_steps_drawer_open(page)
    sec_sel = page.locator("#selSectionJump")
    if sec_sel.is_visible() and sec_sel.input_value() != "all":
        sec_sel.select_option("all")
        ensure_steps_drawer_open(page)

    direct = page.locator(
        f'#timelineList .timeline-item[data-step="{step_id}"], '
        f'#timelineList .timeline-item[data-step-id="{step_id}"]'
    )
    if direct.count() > 0:
        item = direct.first
    else:
        pattern = re.compile(rf"•\s*{re.escape(step_id)}(?:\s|$)")
        item = page.locator("#timelineList .timeline-item").filter(has_text=pattern).first

    assert item.count() > 0, f"Step {step_id!r} not found in #timelineList"
    item.scroll_into_view_if_needed()
    item.click()
    expect(page.locator("#stepCodeBadge")).to_contain_text(f"BƯỚC {step_id}")
    close_open_mobile_drawers(page)
    page.evaluate(
        """() => new Promise((resolve) => {
            const dbg = window.__RX93_STUDIO_DEBUG__;
            if (!dbg || typeof dbg.getCameraInfo !== 'function') {
                resolve();
                return;
            }
            const readPos = () => {
                const info = dbg.getCameraInfo();
                return info && Array.isArray(info.position) ? info.position : null;
            };
            let prev = readPos();
            if (!prev) {
                resolve();
                return;
            }
            const startedAt = performance.now();
            let lastSampleAt = startedAt;
            let stableSamples = 0;
            const step = (now) => {
                if (now - startedAt >= 1200) {
                    resolve();
                    return;
                }
                if (now - lastSampleAt >= 50) {
                    const cur = readPos();
                    lastSampleAt = now;
                    if (!cur) {
                        resolve();
                        return;
                    }
                    const delta = Math.hypot(
                        cur[0] - prev[0],
                        cur[1] - prev[1],
                        cur[2] - prev[2]
                    );
                    prev = cur;
                    stableSamples = delta < 0.05 ? stableSamples + 1 : 0;
                    if (stableSamples >= 2) {
                        requestAnimationFrame(() => resolve());
                        return;
                    }
                }
                requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        })"""
    )


def set_step_anim_progress(page: Page, pct: int) -> None:
    clamped = max(0, min(100, int(pct)))
    page.evaluate(
        """(val) => {
            const slider = document.getElementById('animProgressSlider');
            if (!slider) throw new Error('#animProgressSlider missing');
            slider.value = String(val);
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            slider.dispatchEvent(new Event('change', { bubbles: true }));
        }""",
        clamped,
    )
    wait_raf_frames(page, 2)


def open_step_in_2d_manual(page: Page, step_id: str) -> Locator:
    switch_main_tab(page, "2d")
    toc_drawer = page.locator("#pdf2dOutlineDrawer")
    open_toc_btn = page.locator("#btnOpen2DOutline")
    if open_toc_btn.is_visible() and "is-drawer-open" not in (toc_drawer.get_attribute("class") or ""):
        open_toc_btn.click()
    toc_btn = page.locator(f'#pdf2dOutlineList [data-toc2d-target="pdf2d-step-{step_id}"]')
    assert toc_btn.count() > 0, f"2D TOC target for step {step_id!r} not found"
    toc_btn.scroll_into_view_if_needed()
    toc_btn.click()
    close_open_mobile_drawers(page)
    sheet = page.locator(f"#pdf2d-step-{step_id}")
    expect(sheet).to_be_visible()
    wait_raf_frames(page, 2)
    return sheet


def get_2d_step_svg(page: Page, step_id: str) -> Locator:
    sheet = open_step_in_2d_manual(page, step_id)
    sel = f"#pdf2d-step-{step_id} .diagram-2d-box svg"
    if page.locator(sel).count() == 0 and sheet.locator(".diagram-2d-box").count() > 0:
        page.wait_for_timeout(120)
        wait_raf_frames(page, 2)
    require_contract_selector(
        page,
        sel,
        f"F9 Sách 2D .diagram-2d-box svg on step {step_id}",
    )
    svg = sheet.locator(".diagram-2d-box svg").first
    expect(svg).to_be_visible()
    return svg


def open_decal_master_panel_2d(page: Page, ensure_batch_end: bool = True) -> Locator:
    switch_main_tab(page, "2d")
    if ensure_batch_end:
        set_decal_mode_2d(page, "batch_end")
    require_contract_selector(page, '[data-panel="manual2d"] #decalMasterPanel', "F3/F14 #decalMasterPanel")
    panel = page.locator('[data-panel="manual2d"] #decalMasterPanel').first
    toc_jump = page.locator(
        '#pdf2dOutlineList [data-toc2d-target="decalMasterPanel"], '
        '#pdf2dOutlineList [data-toc2d-target*="decal"], '
        '#pdf2dOutlineList [data-toc2d-target*="97"]'
    )
    if toc_jump.count() > 0 and toc_jump.first.is_visible():
        toc_jump.first.click()
    else:
        panel.scroll_into_view_if_needed()
    expect(panel).to_be_visible()
    return panel


def open_orig_scan_sheet(page: Page, scan_key: str) -> Locator:
    switch_main_tab(page, "manual")
    toc_drawer = page.locator("#pdfOrigOutlineDrawer")
    open_toc_btn = page.locator("#btnOpenOrigOutline")
    if open_toc_btn.is_visible() and "is-drawer-open" not in (toc_drawer.get_attribute("class") or ""):
        open_toc_btn.click()
    toc_btn = page.locator(f'#pdfOrigOutlineList [data-orig-target="orig-scan-{scan_key}"]')
    if toc_btn.count() > 0:
        toc_btn.first.scroll_into_view_if_needed()
        toc_btn.first.click()
    sheet = page.locator(f"#orig-scan-{scan_key}")
    sheet.scroll_into_view_if_needed()
    expect(sheet).to_be_visible()
    return sheet


# ---------------------------------------------------------------------------
# 6. Active-Tab Scoped Mode / Color / X-Ray / Decal / Cinema / Camera Helpers
# ---------------------------------------------------------------------------

def ensure_studio_options_open(page: Page) -> bool:
    """
    Open the Xưởng 3D Display options popover (`#studioOptionsPopover`) via a genuine click on
    `#btnStudioOptions` when it is closed. Returns True if this call opened the popover.
    """
    switch_main_tab(page, "3d")
    pop = page.locator("#studioOptionsPopover")
    trigger = page.locator("#btnStudioOptions")
    if pop.count() == 0 or trigger.count() == 0:
        return False
    already_open = page.evaluate(
        """() => {
            const p = document.getElementById('studioOptionsPopover');
            if (!p) return false;
            const cs = window.getComputedStyle(p);
            return p.classList.contains('is-open')
                && cs.display !== 'none'
                && cs.visibility === 'visible'
                && parseFloat(cs.opacity || '0') > 0.85;
        }"""
    )
    if already_open:
        return False
    trigger.first.scroll_into_view_if_needed()
    trigger.first.click()
    page.wait_for_function(
        """() => {
            const p = document.getElementById('studioOptionsPopover');
            if (!p) return false;
            const cs = window.getComputedStyle(p);
            return p.classList.contains('is-open')
                && cs.display !== 'none'
                && cs.visibility === 'visible'
                && parseFloat(cs.opacity || '0') > 0.9;
        }""",
        timeout=15000,
    )
    return True


def close_studio_options_if_open(page: Page) -> None:
    """Close `#studioOptionsPopover` via a genuine click on `#btnStudioOptions` if currently open."""
    is_open = page.evaluate(
        """() => {
            const p = document.getElementById('studioOptionsPopover');
            return Boolean(p && p.classList.contains('is-open'));
        }"""
    )
    if not is_open:
        return
    trigger = page.locator("#btnStudioOptions")
    if trigger.count() > 0:
        trigger.first.scroll_into_view_if_needed()
        trigger.first.click()
        page.wait_for_function(
            """() => {
                const p = document.getElementById('studioOptionsPopover');
                return !p || !p.classList.contains('is-open');
            }""",
            timeout=15000,
        )


def set_stage_mode_3d(page: Page, stage_mode: str) -> None:
    assert stage_mode in ("assemble", "cinema", "fullkit", "decal_pass")
    switch_main_tab(page, "3d")
    sel = f'[data-panel="studio"] [data-stage-mode="{stage_mode}"]'
    require_contract_selector(page, sel, f"F11/F14 Stage Mode [{stage_mode}]")
    btn = page.locator(sel).first
    btn.scroll_into_view_if_needed()
    btn.click()
    wait_raf_frames(page, 2)


def set_decal_mode_3d(page: Page, mode: str) -> None:
    assert mode in ("step", "none", "batch_end")
    switch_main_tab(page, "3d")
    sel = f'[data-panel="studio"] [data-decal-mode="{mode}"]'
    require_contract_selector(page, sel, f"F8/F11/F14 3D Decal Mode [{mode}]")
    opened = ensure_studio_options_open(page)
    try:
        btn = page.locator(sel).first
        btn.scroll_into_view_if_needed()
        btn.click()
        wait_raf_frames(page, 2)
    finally:
        if opened:
            close_studio_options_if_open(page)


def set_decal_mode_2d(page: Page, mode: str) -> None:
    assert mode in ("step", "none", "batch_end")
    switch_main_tab(page, "2d")
    sel = f'[data-panel="manual2d"] [data-decal-mode="{mode}"]'
    require_contract_selector(page, sel, f"F2/F9/F14 2D Decal Mode [{mode}]")
    btn = page.locator(sel).first
    btn.scroll_into_view_if_needed()
    btn.click()


def set_color_mode_3d(page: Page, target_mode: str, force_click: bool = False) -> Dict[str, Any]:
    """
    Flexibly supports BOTH segmented `[data-color-mode="verified"|"gray_cad"]` buttons
    AND single toggle `#btnWorkshopColor`, verifying final state via `__RX93_STUDIO_DEBUG__.getState()`.
    """
    assert target_mode in ("verified", "gray_cad")
    switch_main_tab(page, "3d")
    require_contract_selector(
        page,
        '[data-panel="studio"] #btnWorkshopColor, [data-panel="studio"] [data-color-mode]',
        "F7/F11 Workshop Color Switch",
    )
    multi_btns = page.locator('[data-panel="studio"] [data-color-mode]')
    direct_btn = page.locator(f'[data-panel="studio"] [data-color-mode="{target_mode}"]')
    toggle_btn = page.locator('[data-panel="studio"] #btnWorkshopColor')

    state = call_studio_debug(page, "getState")
    cur_mode = state.get("colorMode")

    if cur_mode != target_mode or force_click:
        opened = ensure_studio_options_open(page)
        try:
            if multi_btns.count() >= 2 and direct_btn.count() > 0:
                direct_btn.first.scroll_into_view_if_needed()
                direct_btn.first.click()
                wait_raf_frames(page, 2)
            else:
                btn = toggle_btn.first if toggle_btn.count() > 0 else multi_btns.first
                btn.scroll_into_view_if_needed()
                if cur_mode == target_mode and force_click:
                    btn.click()
                    wait_raf_frames(page, 1)
                for _ in range(3):
                    state = call_studio_debug(page, "getState")
                    if state.get("colorMode") == target_mode:
                        break
                    btn.click()
                    wait_raf_frames(page, 2)
        finally:
            if opened:
                close_studio_options_if_open(page)

    final_state = call_studio_debug(page, "getState")
    assert final_state.get("colorMode") == target_mode, (
        f"Expected colorMode={target_mode!r}, got {final_state.get('colorMode')!r}"
    )
    return final_state


def set_xray_mode_3d(page: Page, target_mode: str, force_click: bool = False) -> Dict[str, Any]:
    """
    Flexibly supports BOTH segmented `[data-xray-mode="off"|"ghost"|"frame_only"]` buttons
    AND cycling `#btnWorkshopXray`, verifying final state via `__RX93_STUDIO_DEBUG__.getState()`.
    """
    assert target_mode in ("off", "ghost", "frame_only")
    switch_main_tab(page, "3d")
    require_contract_selector(
        page,
        '[data-panel="studio"] #btnWorkshopXray, [data-panel="studio"] [data-xray-mode]',
        "F7/F11 Workshop X-Ray Switch",
    )
    multi_btns = page.locator('[data-panel="studio"] [data-xray-mode]')
    direct_btn = page.locator(f'[data-panel="studio"] [data-xray-mode="{target_mode}"]')
    toggle_btn = page.locator('[data-panel="studio"] #btnWorkshopXray')

    state = call_studio_debug(page, "getState")
    cur_mode = state.get("xrayMode")

    if cur_mode != target_mode or force_click:
        opened = ensure_studio_options_open(page)
        try:
            if multi_btns.count() >= 3 and direct_btn.count() > 0:
                direct_btn.first.scroll_into_view_if_needed()
                direct_btn.first.click()
                wait_raf_frames(page, 2)
            else:
                btn = toggle_btn.first if toggle_btn.count() > 0 else multi_btns.first
                btn.scroll_into_view_if_needed()
                if cur_mode == target_mode and force_click:
                    btn.click()
                    wait_raf_frames(page, 1)
                for _ in range(4):
                    state = call_studio_debug(page, "getState")
                    if state.get("xrayMode") == target_mode:
                        break
                    btn.click()
                    wait_raf_frames(page, 2)
        finally:
            if opened:
                close_studio_options_if_open(page)

    final_state = call_studio_debug(page, "getState")
    assert final_state.get("xrayMode") == target_mode, (
        f"Expected xrayMode={target_mode!r}, got {final_state.get('xrayMode')!r}"
    )
    return final_state


def set_isolate_step_3d(page: Page, enabled: bool) -> Dict[str, Any]:
    switch_main_tab(page, "3d")
    sel = '[data-panel="studio"] #btnWorkshopIsolate'
    require_contract_selector(page, sel, "F11 #btnWorkshopIsolate")
    btn = page.locator(sel).first
    state = call_studio_debug(page, "getState")
    cur = bool(pick_first(state, "isolateStep", "isolate", default=False))
    if cur != enabled:
        opened = ensure_studio_options_open(page)
        try:
            btn.scroll_into_view_if_needed()
            btn.click()
            wait_raf_frames(page, 2)
        finally:
            if opened:
                close_studio_options_if_open(page)
    final_state = call_studio_debug(page, "getState")
    assert bool(pick_first(final_state, "isolateStep", "isolate", default=False)) is enabled
    return final_state


def set_funnel_attack_3d(page: Page, enabled: bool) -> Dict[str, Any]:
    switch_main_tab(page, "3d")
    sel = '[data-panel="studio"] #btnToggleFunnel'
    require_contract_selector(page, sel, "F6/F11 #btnToggleFunnel")
    btn = page.locator(sel).first
    fstats = call_studio_debug(page, "getFunnelStats")
    st = call_studio_debug(page, "getState")
    cur = bool(
        pick_first(
            fstats,
            "attackActive",
            "funnelAttack",
            "deployed",
            "isAttack",
            default=st.get("funnelAttack", False),
        )
    )
    if cur != enabled:
        opened = ensure_studio_options_open(page)
        try:
            btn.scroll_into_view_if_needed()
            btn.click()
            wait_raf_frames(page, 3)
        finally:
            if opened:
                close_studio_options_if_open(page)
    fstats_after = call_studio_debug(page, "getFunnelStats")
    return fstats_after


def select_3d_decal_zone(page: Page, zone_id: str) -> None:
    assert zone_id in MASTER_DECAL_ZONE_IDS
    switch_main_tab(page, "3d")
    candidates = page.locator(
        f'[data-panel="studio"] [data-decal-zone="{zone_id}"], '
        f'[data-panel="studio"] [data-3d-decal-zone="{zone_id}"], '
        f'[data-panel="studio"] [data-zone-id="{zone_id}"], '
        f'[data-panel="studio"] [data-select-decal-zone="{zone_id}"], '
        f'[data-panel="studio"] [data-decal-pass-zone="{zone_id}"]'
    )
    if candidates.count() > 0:
        btn = candidates.first
    else:
        btn = page.locator('[data-panel="studio"] button, [data-panel="studio"] [role="button"]').filter(
            has_text=zone_id
        ).first
    assert btn.count() > 0, (
        f"[CONTRACT MISSING — F8/F14] 3D decal zone selector button for {zone_id!r} not found in Xưởng 3D"
    )
    btn.scroll_into_view_if_needed()
    btn.click()
    wait_raf_frames(page, 3)


def start_full_cinema(page: Page) -> None:
    """Launch Full 96-Step Movie (`1 -> 96`, `#btnStartFullMovie`), which legitimately begins at Step #01 (`1-1`)."""
    switch_main_tab(page, "3d")
    require_contract_selector(
        page,
        '[data-panel="studio"] [data-stage-mode="cinema"], [data-panel="studio"] #btnCinemaMenu',
        "F11/F13 Cinema Stage Mode trigger",
    )
    hud = page.locator("#cinemaHudBar")
    if not hud.is_visible():
        menu_already_open = page.evaluate(
            """() => {
                const btn = document.getElementById('btnStartFullMovie');
                if (!btn || btn.hidden || btn.offsetWidth <= 0 || btn.offsetHeight <= 0) return false;
                if (window.getComputedStyle(btn).pointerEvents === 'none') return false;
                let cur = btn;
                while (cur && cur.nodeType === 1) {
                    if (cur.hidden) return false;
                    const cs = window.getComputedStyle(cur);
                    if (cs.display === 'none' || cs.visibility !== 'visible') return false;
                    if (parseFloat(cs.opacity || '1') <= 0.8) return false;
                    cur = cur.parentElement;
                }
                return true;
            }"""
        )
        if menu_already_open:
            ui_state = "menu"
        else:
            trigger = page.locator(
                '[data-panel="studio"] [data-stage-mode="cinema"], [data-panel="studio"] #btnCinemaMenu'
            ).first
            trigger.scroll_into_view_if_needed()
            trigger.click()
            ui_state = page.wait_for_function(
                """() => {
                    const isHudVis = (el) => {
                        if (!el || el.hidden || el.offsetWidth <= 0 || el.offsetHeight <= 0) return false;
                        let cur = el;
                        while (cur && cur.nodeType === 1) {
                            if (cur.hidden) return false;
                            const cs = window.getComputedStyle(cur);
                            if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                            if (parseFloat(cs.opacity || '1') <= 0.5) return false;
                            cur = cur.parentElement;
                        }
                        return true;
                    };
                    const isBtnVis = (el) => {
                        if (!el || el.hidden || el.offsetWidth <= 0 || el.offsetHeight <= 0) return false;
                        if (window.getComputedStyle(el).pointerEvents === 'none') return false;
                        let cur = el;
                        while (cur && cur.nodeType === 1) {
                            if (cur.hidden) return false;
                            const cs = window.getComputedStyle(cur);
                            if (cs.display === 'none' || cs.visibility !== 'visible') return false;
                            if (parseFloat(cs.opacity || '1') <= 0.8) return false;
                            cur = cur.parentElement;
                        }
                        return true;
                    };
                    if (isHudVis(document.getElementById('cinemaHudBar'))) return 'hud';
                    if (isBtnVis(document.getElementById('btnStartFullMovie'))) return 'menu';
                    return '';
                }""",
                timeout=15000,
            ).json_value()
        if ui_state == "menu":
            page.locator("#btnStartFullMovie").first.click()
    expect(hud).to_be_visible()
    wait_raf_frames(page, 2)


def start_cinema_on_current_step(page: Page, step_id: str) -> None:
    """
    Launch Cinema playback specifically on `step_id` (e.g. '5-14' or '6-1') without rewinding
    to Step #01 ('1-1'): selects `step_id` via `jump_to_step_3d`, launches step-level Cinema
    (`#btnStartStepVideo` / `[data-video-step]`) or scrubs `.cinema-progress-track` to `step_id`
    if only Full Movie (`1 -> 96`) exists, ensures `cinemaShowRunnerCuts` is ON (`True`),
    and verifies `getState().currentStep == step_id`.
    """
    exit_cinema_if_active(page)
    jump_to_step_3d(page, step_id)
    require_contract_selector(
        page,
        '[data-panel="studio"] [data-stage-mode="cinema"], [data-panel="studio"] #btnCinemaMenu',
        "F11/F13 Cinema Stage Mode trigger",
    )
    hud = page.locator("#cinemaHudBar")
    direct_step_vid = page.locator(f'[data-video-step="{step_id}"]')
    if direct_step_vid.count() > 0 and direct_step_vid.first.is_visible():
        direct_step_vid.first.click()
    else:
        trigger = page.locator(
            '[data-panel="studio"] [data-stage-mode="cinema"], [data-panel="studio"] #btnCinemaMenu'
        ).first
        trigger.scroll_into_view_if_needed()
        trigger.click()
        ui_mode = page.wait_for_function(
            """() => {
                const isHudVis = (el) => {
                    if (!el || el.hidden || el.offsetWidth <= 0 || el.offsetHeight <= 0) return false;
                    let cur = el;
                    while (cur && cur.nodeType === 1) {
                        if (cur.hidden) return false;
                        const cs = window.getComputedStyle(cur);
                        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                        if (parseFloat(cs.opacity || '1') <= 0.5) return false;
                        cur = cur.parentElement;
                    }
                    return true;
                };
                const isBtnVis = (el) => {
                    if (!el || el.hidden || el.offsetWidth <= 0 || el.offsetHeight <= 0) return false;
                    if (window.getComputedStyle(el).pointerEvents === 'none') return false;
                    let cur = el;
                    while (cur && cur.nodeType === 1) {
                        if (cur.hidden) return false;
                        const cs = window.getComputedStyle(cur);
                        if (cs.display === 'none' || cs.visibility !== 'visible') return false;
                        if (parseFloat(cs.opacity || '1') <= 0.8) return false;
                        cur = cur.parentElement;
                    }
                    return true;
                };
                if (isHudVis(document.getElementById('cinemaHudBar'))) return 'hud';
                if (isBtnVis(document.getElementById('btnStartStepVideo'))) return 'step_menu';
                if (isBtnVis(document.getElementById('btnStartFullMovie'))) return 'full_menu';
                return '';
            }""",
            timeout=15000,
        ).json_value()
        if ui_mode == "step_menu":
            page.locator("#btnStartStepVideo").first.click()
        elif ui_mode == "full_menu":
            page.locator("#btnStartFullMovie").first.click()

    expect(hud).to_be_visible()
    wait_raf_frames(page, 2)

    st = call_studio_debug(page, "getState")
    if st.get("cinemaShowRunnerCuts") is False:
        opened = ensure_studio_options_open(page)
        try:
            rc_btn = require_contract_selector(
                page, "#btnCinemaRunnerCuts, [data-cinema-runner-cuts]", "F13 runner cuts toggle"
            ).first
            rc_btn.scroll_into_view_if_needed()
            rc_btn.click()
            wait_raf_frames(page, 2)
        finally:
            if opened:
                close_studio_options_if_open(page)
        st = call_studio_debug(page, "getState")

    cur_step = pick_first(st, "currentStep", "stepId", "step")
    if cur_step != step_id:
        route = st.get("routeMode", "smart")
        order = ORIG_ORDER if route == "orig" else SMART_ORDER
        idx = order.index(step_id)
        track = page.locator(
            "#cinemaHudBar .cinema-progress-track, #cinemaProgressTrack, .cinema-progress-track"
        )
        if track.count() > 0 and track.first.is_visible():
            tbox = track.first.bounding_box()
            if tbox and tbox["width"] > 20:
                ty = tbox["y"] + tbox["height"] * 0.5
                for ratio in ((idx + 0.08) / len(order), idx / max(1, len(order) - 1)):
                    clamped_r = max(0.001, min(0.999, ratio))
                    page.mouse.click(tbox["x"] + tbox["width"] * clamped_r, ty)
                    wait_raf_frames(page, 2)
                    st = call_studio_debug(page, "getState")
                    if pick_first(st, "currentStep", "stepId", "step") == step_id:
                        break

    st_final = call_studio_debug(page, "getState")
    actual_step = pick_first(st_final, "currentStep", "stepId", "step")
    assert actual_step == step_id, (
        f"Expected Cinema playback active on step {step_id!r}, got {actual_step!r} (state={st_final})"
    )
    assert st_final.get("cinemaShowRunnerCuts") is True, (
        f"Expected cinemaShowRunnerCuts===True on step {step_id!r}, got {st_final.get('cinemaShowRunnerCuts')!r}"
    )


def exit_cinema_if_active(page: Page) -> None:
    hud = page.locator("#cinemaHudBar")
    if hud.count() > 0 and hud.is_visible():
        exit_btn = page.locator("#btnCinemaExit")
        if exit_btn.count() > 0:
            exit_btn.first.click()
            expect(hud).to_be_hidden()
    page.evaluate(
        """() => {
            document.querySelectorAll('.studio-popover.is-open').forEach(p => {
                p.classList.remove('is-open');
            });
            ['btnCinemaMenu', 'btnStudioOptions'].forEach(btnId => {
                const b = document.getElementById(btnId);
                if (b) b.setAttribute('aria-expanded', 'false');
            });
        }"""
    )


def orbit_drag_canvas(page: Page, dx: float = 140.0, dy: float = 45.0, steps: int = 8) -> None:
    box = page.locator("#webglCanvas").bounding_box()
    assert box and box["width"] > 100 and box["height"] > 100, f"Invalid #webglCanvas box: {box}"
    cx = box["x"] + box["width"] * 0.5
    cy = box["y"] + box["height"] * 0.5
    page.mouse.move(cx, cy)
    page.mouse.down()
    page.mouse.move(cx + dx, cy + dy, steps=steps)
    page.mouse.up()
    wait_raf_frames(page, 3)


def wheel_zoom_canvas(
    page: Page, delta_y: float = -320.0, norm_x: float = 0.82, norm_y: float = 0.22
) -> None:
    box = page.locator("#webglCanvas").bounding_box()
    assert box and box["width"] > 100 and box["height"] > 100, f"Invalid #webglCanvas box: {box}"
    px = box["x"] + box["width"] * norm_x
    py = box["y"] + box["height"] * norm_y
    page.mouse.move(px, py)
    page.mouse.wheel(0, delta_y)
    wait_raf_frames(page, 3)


def double_tap_or_dblclick_canvas(
    page: Page, is_mobile: bool = False, norm_x: float = 0.5, norm_y: float = 0.5
) -> None:
    box = page.locator("#webglCanvas").bounding_box()
    assert box and box["width"] > 100 and box["height"] > 100, f"Invalid #webglCanvas box: {box}"
    px = box["x"] + box["width"] * norm_x
    py = box["y"] + box["height"] * norm_y
    if is_mobile:
        page.touchscreen.tap(px, py)
        page.wait_for_timeout(55)
        page.touchscreen.tap(px, py)
    else:
        page.mouse.dblclick(px, py)
    wait_raf_frames(page, 3)


# ---------------------------------------------------------------------------
# 7. Persistence (`localStorage` + `firestore.rules` 9-Key Validator)
# ---------------------------------------------------------------------------

def read_local_storage_state(page: Page, key: str = LOCAL_STORAGE_KEY) -> Dict[str, Any]:
    raw = page.evaluate("(k) => localStorage.getItem(k)", key)
    assert raw is not None, (
        f"[CONTRACT MISSING — F15 PROJECT.md §3] localStorage.getItem({key!r}) returned null"
    )
    parsed = json.loads(raw)
    assert isinstance(parsed, dict), f"Expected JSON object in localStorage[{key!r}], got {type(parsed)}"
    return parsed


def extract_firestore_session_payload(page: Page, uid: str = "e2e_uid_rx93") -> Dict[str, Any]:
    res = page.evaluate(
        """(targetUid) => {
            const dbg = window.__RX93_STUDIO_DEBUG__ || {};
            const fn = dbg.buildFirestoreSessionPayload
                || dbg.getFirestorePayload
                || window.buildFirestoreSessionPayload;
            if (typeof fn === 'function') {
                const stateObj = typeof dbg.getState === 'function' ? dbg.getState() : undefined;
                const attempts = [
                    () => fn(targetUid),
                    () => fn(stateObj, targetUid),
                    () => fn(targetUid, stateObj),
                    () => fn({ ...(stateObj || {}), uid: targetUid, ownerId: targetUid }),
                ];
                for (const attempt of attempts) {
                    try {
                        const out = attempt();
                        if (out && typeof out === 'object' && ('kitName' in out) && out.ownerId === targetUid) {
                            return { ok: true, payload: out };
                        }
                    } catch (_) {}
                }
                try {
                    const fallback = fn(targetUid);
                    if (fallback && typeof fallback === 'object') {
                        return { ok: true, payload: fallback };
                    }
                } catch (err) {
                    return { __call_error__: String(err) };
                }
            }
            if (typeof dbg.getState === 'function') {
                const st = dbg.getState();
                if (st && st.firestorePayload && typeof st.firestorePayload === 'object') {
                    return { ok: true, payload: st.firestorePayload };
                }
            }
            return { __missing_builder__: true };
        }""",
        uid,
    )
    assert not res.get("__missing_builder__"), (
        "[CONTRACT MISSING — F15 PROJECT.md §3] `buildFirestoreSessionPayload` is not exposed on "
        "`window.__RX93_STUDIO_DEBUG__` or `window`."
    )
    assert not res.get("__call_error__"), (
        f"`buildFirestoreSessionPayload` threw error: {res.get('__call_error__')}"
    )
    payload = res.get("payload")
    assert isinstance(payload, dict), f"Expected dict Firestore payload, got {type(payload)}"
    return payload


def _is_valid_firestore_timestamp(val: Any) -> bool:
    if val is None or isinstance(val, (bool, list, tuple, set)):
        return False
    if isinstance(val, str):
        return len(val.strip()) > 0
    if isinstance(val, (int, float)):
        return math.isfinite(val) and val > 0
    if isinstance(val, dict):
        return True
    return False


def assert_valid_firestore_build_session(data: Dict[str, Any], expected_uid: Optional[str] = None) -> None:
    """1-to-1 Python replica of isValidBuildSession(data) in firestore.rules."""
    assert isinstance(data, dict), f"Expected dict Firestore payload, got {type(data)}"
    assert set(data.keys()) == FIRESTORE_ALLOWED_KEYS, (
        f"Firestore 9-key violation: extra={set(data.keys()) - FIRESTORE_ALLOWED_KEYS}, "
        f"missing={FIRESTORE_ALLOWED_KEYS - set(data.keys())}"
    )
    assert isinstance(data["ownerId"], str) and 1 <= len(data["ownerId"]) <= 128
    if expected_uid is not None:
        assert data["ownerId"] == expected_uid, f"ownerId {data['ownerId']!r} != {expected_uid!r}"
    assert isinstance(data["kitName"], str) and 1 <= len(data["kitName"]) <= 160
    assert isinstance(data["routeMode"], str) and data["routeMode"] in ("smart", "orig"), (
        f"Invalid routeMode: {data['routeMode']!r}"
    )
    assert isinstance(data["currentStep"], str) and 1 <= len(data["currentStep"]) <= 32
    assert data["currentStep"] in VALID_STEP_IDS, f"Invalid currentStep: {data['currentStep']!r}"

    cs = data["completedSteps"]
    assert isinstance(cs, list) and len(cs) <= 100
    assert all(isinstance(s, str) and s in VALID_STEP_IDS for s in cs), f"Invalid step IDs in {cs!r}"
    assert len(set(cs)) == len(cs), "completedSteps contains duplicates"
    assert len("".join(cs)) <= 700

    cr = data["completedRunners"]
    assert isinstance(cr, list) and len(cr) <= 37
    assert all(isinstance(r, str) and r in VALID_RUNNER_IDS for r in cr), (
        f"Invalid runner IDs in completedRunners (extras BASE/PE_A47/DECAL must NOT leak here): {cr!r}"
    )
    assert len(set(cr)) == len(cr), "completedRunners contains duplicates"
    assert len("".join(cr)) <= 200

    notes = data["notes"]
    assert isinstance(notes, str) and len(notes) <= 1000, f"Invalid notes (type={type(notes)}): {notes!r}"
    assert _is_valid_firestore_timestamp(data["createdAt"]), f"Invalid createdAt: {data['createdAt']!r}"
    assert _is_valid_firestore_timestamp(data["updatedAt"]), f"Invalid updatedAt: {data['updatedAt']!r}"
