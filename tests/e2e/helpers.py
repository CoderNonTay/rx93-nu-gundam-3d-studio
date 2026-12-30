"""
Opaque-box E2E constants, HTTP probes, WebGL 2.0 rAF pixel sampling,
HUD/image geometry overlap checkers, dual-theme luminance checks,
and Multi-Kit UI interaction helpers for Multi-Kit Mecha Studio (Tiers 1–4).

STRICT OPAQUE-BOX BOUNDARY:
Never imports or reads application source files; interacts strictly via
HTTP (`base_url`), Playwright DOM/CSS/SVG/WebGL2, `localStorage`, and the
documented read-only `window.__MECHA_STUDIO_DEBUG__` (and legacy alias
`window.__RX93_STUDIO_DEBUG__`) contract in PROJECT.md.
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
from typing import Any, Dict, List, Optional, Sequence, Tuple, Union

from PIL import Image
from playwright.sync_api import Locator, Page, expect

# ---------------------------------------------------------------------------
# 1. Canonical Dataset & Domain Contract Constants (PROJECT.md + Round 6)
# ---------------------------------------------------------------------------

DEFAULT_KIT_ID = "rx93-nu-verka"
KIT2_ID = "rx78-beyond-global"

REQUIRED_CATALOG_KIT_IDS: Tuple[str, ...] = (
    "rx93-nu-verka",
    "rx78-beyond-global",
    "mnq-xh05-aobing",
    "inera-ruling-type01",
    "snaa-yr04-lancelot",
    "koto-fa001-stylet-xf3",
)
R6_REQUIRED_KIT_IDS: Tuple[str, ...] = REQUIRED_CATALOG_KIT_IDS

KIT_LOCAL_STORAGE_PREFIX = "mecha_studio_state_v4:"
THEME_STORAGE_KEY = "mecha_studio_theme_v1"
LOCAL_STORAGE_KEY = "rx93_studio_state_v3"

# Exact 22 Forbidden Removed Clutter Selectors per PROJECT.md § Round 6 Interface Contracts §4
FORBIDDEN_CLUTTER_SELECTORS: Tuple[str, ...] = (
    "#tab-manual",
    '[data-tab="manual"]',
    "#btnCinemaMenu",
    "#cinemaMenuPopover",
    "#btnStartFullMovie",
    "#btnStartStepVideo",
    "#cinemaHudBar",
    "#btnVideoExportMenu",
    "#videoExportPopover",
    ".cross-links-row",
    "#btnJumpTo2DPDF",
    "#btnJumpToOrigScan",
    "#studioQuickRefPane",
    ".webgl-fallback-shortcuts",
    "[data-fallback-tab]",
    "#runnerPhaseFilter",
    "[data-video-step]",
    "[data-launch-full-movie]",
    ".step2d-supply-strip",
    "#btnJumpMasterDecal2D",
    "[data-goto-book]",
    ".runner-crop-overlay",
)
FORBIDDEN_R6_CLUTTER_SELECTORS: Tuple[str, ...] = FORBIDDEN_CLUTTER_SELECTORS

WORKSHOP_3D_HUD_SELECTORS: Tuple[str, ...] = (
    "#workshopTopBar",
    "#btnToggleStepsDrawer",
    "#stepsDrawer.is-open",
    "#studioTimelineBar",
    "#camPresetsDock",
    "#workshopExplainBar",
    "#fullKitReturnBanner",
    "#decalPassHudBar",
    "#btnStudioOptions",
    ".sidebar-right",
    "#studioInspector",
    "#partLabelsLayer .part-callout-badge",
)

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

ALL_37_RUNNERS: List[str] = list(RUNNER_PIECE_COUNTS.keys())
EXTRA_ACCESSORY_CODES: List[str] = ["BASE", "PE_A47", "DECAL"]
SPECIAL_ACCESSORIES: List[str] = list(EXTRA_ACCESSORY_CODES)
ALL_40_INSPECTION_CODES: List[str] = list(RUNNER_PIECE_COUNTS.keys()) + EXTRA_ACCESSORY_CODES
ALL_40_RUNNER_CARDS: List[str] = list(ALL_40_INSPECTION_CODES)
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
DECAL_BEARING_STEPS: List[str] = list(DECAL_STEPS_EXACT)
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


def kit_storage_key(kit_id: str) -> str:
    return f"{KIT_LOCAL_STORAGE_PREFIX}{kit_id}"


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
    req_headers = {"User-Agent": "mecha-studio-opaque-e2e/2.0"}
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
        f"per PROJECT.md Round 6 Interface Contracts, but found 0 elements on {page.url}"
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


def call_studio_debug_raw(page: Page, method_name: str) -> Any:
    res = page.evaluate(
        """(mName) => {
            const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
            if (!dbg) return { __missing_hook__: true };
            if (typeof dbg[mName] !== 'function') {
                return { __missing_method__: mName, keys: Object.keys(dbg) };
            }
            return { ok: true, data: dbg[mName]() };
        }""",
        method_name,
    )
    assert not res.get("__missing_hook__"), (
        "[CONTRACT MISSING — PROJECT.md Round 6 §4] Neither `window.__MECHA_STUDIO_DEBUG__` "
        "nor `window.__RX93_STUDIO_DEBUG__` is defined."
    )
    assert not res.get("__missing_method__"), (
        f"[CONTRACT MISSING — PROJECT.md Round 6 §4] Debug hook method `{method_name}` "
        f"is not a function (available keys: {res.get('keys')})."
    )
    return res.get("data")


def call_studio_debug(page: Page, method_name: str) -> Dict[str, Any]:
    data = call_studio_debug_raw(page, method_name)
    assert isinstance(data, dict), (
        f"`window.__MECHA_STUDIO_DEBUG__.{method_name}()` must return an object, got: {type(data)}"
    )
    return data


def get_kit_info(page: Page) -> Dict[str, Any]:
    return call_studio_debug(page, "getKitInfo")


def get_debug_theme(page: Page) -> str:
    raw = call_studio_debug_raw(page, "getTheme")
    if isinstance(raw, str):
        theme = raw.strip().lower()
    elif isinstance(raw, dict):
        theme = str(pick_first(raw, "theme", "mode", "current", default="")).strip().lower()
    else:
        raise AssertionError(f"Unexpected getTheme() return value: {raw!r}")
    assert theme in ("light", "dark"), f"Invalid getTheme() value: {raw!r}"
    return theme


def assert_debug_hook_alias_parity(page: Page) -> None:
    res = page.evaluate(
        """() => ({
            hasMecha: Boolean(window.__MECHA_STUDIO_DEBUG__),
            hasRx93: Boolean(window.__RX93_STUDIO_DEBUG__),
            sameRef: window.__MECHA_STUDIO_DEBUG__ === window.__RX93_STUDIO_DEBUG__,
            keys: window.__MECHA_STUDIO_DEBUG__ ? Object.keys(window.__MECHA_STUDIO_DEBUG__) : []
        })"""
    )
    assert res["hasMecha"], "window.__MECHA_STUDIO_DEBUG__ must be defined"
    assert res["hasRx93"], "window.__RX93_STUDIO_DEBUG__ legacy alias must be defined"
    assert res["sameRef"], (
        "window.__RX93_STUDIO_DEBUG__ must alias the exact same object as window.__MECHA_STUDIO_DEBUG__"
    )
    for req_fn in (
        "getState",
        "getKitInfo",
        "getTheme",
        "getCameraInfo",
        "getDecalStats",
        "getSprueStats",
        "getMemoryStats",
        "getFunnelStats",
        "buildFirestoreSessionPayload",
    ):
        assert req_fn in res["keys"], (
            f"Missing required method {req_fn!r} on window.__MECHA_STUDIO_DEBUG__ (keys={res['keys']})"
        )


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
    Tag-agnostic close helper for `#runnerZoomModal`, `#origRefModal`, or `#svg2DZoomModal`,
    supporting both `<dialog>` and CSS-faded `<div>` modals.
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
        '#btnOrigRefClose, [data-close-dialog], [data-close-modal], [data-zoom-close], '
        '[data-modal-close], .modal-close, .dialog-close, .zoom-close, '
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
    """Verify via computed-visibility wait that `#runnerZoomModal`, `#origRefModal`, `#svg2DZoomModal`, or `dialog[open]` opens, then close it cleanly."""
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
            for (const id of ['runnerZoomModal', 'origRefModal', 'svg2DZoomModal']) {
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
        '#btnOrigRefClose, [data-close-dialog], [data-close-modal], [data-zoom-close], '
        '[data-modal-close], .modal-close, .dialog-close, .zoom-close, '
        'button[aria-label*="Đóng"], button[aria-label*="Close"]'
    )
    if close_btn.count() > 0:
        close_btn.first.click()
    if dlg.count() > 0:
        page.evaluate("() => document.querySelectorAll('dialog[open]').forEach(d => d.close?.())")
    expect(dlg).to_have_count(0)


# ---------------------------------------------------------------------------
# 4. Round 6 Clutter Purge, Geometry Overlap & Dual-Theme Luminance Helpers
# ---------------------------------------------------------------------------

def assert_zero_forbidden_clutter(
    page: Page, selectors: Sequence[str] = FORBIDDEN_CLUTTER_SELECTORS
) -> None:
    hits = page.evaluate(
        """(sels) => {
            const found = {};
            for (const sel of sels) {
                const n = document.querySelectorAll(sel).length;
                if (n > 0) found[sel] = n;
            }
            return found;
        }""",
        list(selectors),
    )
    assert not hits, (
        f"[R6-F8 CLUTTER VIOLATION] Forbidden removed selector(s) found in DOM on {page.url}: {hits}"
    )


def compute_rect_intersection(r1: Dict[str, float], r2: Dict[str, float]) -> Tuple[float, float]:
    l1 = float(r1.get("left", r1.get("x", 0.0)))
    t1 = float(r1.get("top", r1.get("y", 0.0)))
    ri1 = float(r1.get("right", l1 + float(r1.get("width", 0.0))))
    b1 = float(r1.get("bottom", t1 + float(r1.get("height", 0.0))))

    l2 = float(r2.get("left", r2.get("x", 0.0)))
    t2 = float(r2.get("top", r2.get("y", 0.0)))
    ri2 = float(r2.get("right", l2 + float(r2.get("width", 0.0))))
    b2 = float(r2.get("bottom", t2 + float(r2.get("height", 0.0))))

    ow = max(0.0, min(ri1, ri2) - max(l1, l2))
    oh = max(0.0, min(b1, b2) - max(t1, t2))
    return ow, oh


def compute_rect_overlap_area(r1: Dict[str, float], r2: Dict[str, float]) -> float:
    ow, oh = compute_rect_intersection(r1, r2)
    return ow * oh


def collect_3d_hud_overlaps(
    page: Page,
    selectors: Sequence[str] = WORKSHOP_3D_HUD_SELECTORS,
    max_area_px2: float = 0.5,
) -> List[Dict[str, Any]]:
    """
    Collect pairwise bounding-box overlaps among computed-visible Xưởng 3D HUD elements,
    strictly skipping ancestor/descendant DOM pairs (`elA.contains(elB) || elB.contains(elA)`).
    """
    return page.evaluate(
        """([sels, tol]) => {
            const isComputedVisible = (el) => {
                if (!el || el.hidden) return false;
                let cur = el;
                while (cur && cur.nodeType === 1) {
                    if (cur.hidden) return false;
                    const cs = window.getComputedStyle(cur);
                    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                    if (parseFloat(cs.opacity || '1') <= 0.05) return false;
                    cur = cur.parentElement;
                }
                const r = el.getBoundingClientRect();
                return r.width > 1 && r.height > 1;
            };

            const seen = new Set();
            const entries = [];
            for (const sel of sels) {
                const els = document.querySelectorAll(sel);
                els.forEach((el, idx) => {
                    if (seen.has(el) || !isComputedVisible(el)) return;
                    seen.add(el);
                    const r = el.getBoundingClientRect();
                    const tag = el.id ? ('#' + el.id) : `${sel}[${idx}]`;
                    entries.push({
                        el,
                        label: tag,
                        rect: {
                            left: Math.round(r.left * 100) / 100,
                            top: Math.round(r.top * 100) / 100,
                            right: Math.round(r.right * 100) / 100,
                            bottom: Math.round(r.bottom * 100) / 100,
                            width: Math.round(r.width * 100) / 100,
                            height: Math.round(r.height * 100) / 100,
                        },
                    });
                });
            }

            const overlaps = [];
            for (let i = 0; i < entries.length; i++) {
                for (let j = i + 1; j < entries.length; j++) {
                    const a = entries[i];
                    const b = entries[j];
                    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
                    const ow = Math.max(0, Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left));
                    const oh = Math.max(0, Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top));
                    const area = Math.round(ow * oh * 100) / 100;
                    if (area > tol) {
                        overlaps.push({
                            a: a.label,
                            b: b.label,
                            area_px2: area,
                            rect_a: a.rect,
                            rect_b: b.rect,
                        });
                    }
                }
            }
            return overlaps;
        }""",
        [list(selectors), float(max_area_px2)],
    )


def assert_zero_hud_overlaps(
    page: Page,
    context_label: str = "",
    selectors: Sequence[str] = WORKSHOP_3D_HUD_SELECTORS,
    max_area_px2: float = 0.5,
) -> None:
    overlaps = collect_3d_hud_overlaps(page, selectors=selectors, max_area_px2=max_area_px2)
    prefix = f"[{context_label}] " if context_label else ""
    assert not overlaps, (
        f"{prefix}[R6-F9 HUD OVERLAP VIOLATION] Detected {len(overlaps)} overlapping HUD pair(s) "
        f"(> {max_area_px2}px²): {overlaps}"
    )


# Convenience aliases matching Explorer 2 & Explorer 3 naming
assert_zero_hud_overlap = assert_zero_hud_overlaps
assert_zero_3d_hud_overlaps = assert_zero_hud_overlaps


def assert_zero_text_over_image(
    page: Page, card_selector: str = ".runner-insp-card[data-runner-card]"
) -> None:
    """
    Verify on Kho Vỉ runner cards that:
    0. At least 1 visible rendered card matched `card_selector` (self-guarding against vacuous pass).
    1. 0 `.runner-crop-overlay` elements exist anywhere inside cards.
    2. 0 `<text>` nodes exist inside scan-crop `<svg>` elements that embed `<image>`.
    3. 0 visible HTML text-bearing elements overlap `.runner-card-visual > svg|img` (> 0.5px²).
    """
    res = page.evaluate(
        """(cardSel) => {
            const isRenderedVisible = (el) => {
                if (!el || el.nodeType !== 1) return false;
                const elCs = window.getComputedStyle(el);
                if (elCs.visibility === 'hidden' || elCs.visibility === 'collapse') return false;
                let effOpacity = 1;
                let cur = el;
                while (cur && cur.nodeType === 1) {
                    if (cur.hidden) return false;
                    const cs = window.getComputedStyle(cur);
                    if (cs.display === 'none') return false;
                    const op = parseFloat(cs.opacity || '1');
                    if (Number.isFinite(op)) effOpacity *= op;
                    if (effOpacity <= 0.05) return false;
                    if (
                        cur !== document.documentElement
                        && cur !== document.body
                        && cs.display !== 'contents'
                        && cs.display !== 'inline'
                    ) {
                        const clipsX = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
                        const clipsY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
                        if (clipsX || clipsY) {
                            const curRect = cur.getBoundingClientRect();
                            if ((clipsX && curRect.width <= 1) || (clipsY && curRect.height <= 1)) {
                                return false;
                            }
                        }
                    }
                    cur = cur.parentElement;
                }
                return true;
            };
            const out = [];
            let checkedCards = 0;
            const cards = document.querySelectorAll(cardSel);
            cards.forEach((card) => {
                const code = card.getAttribute('data-runner-card') || '?';
                const overlays = card.querySelectorAll('.runner-crop-overlay');
                if (overlays.length > 0) {
                    out.push({ code, reason: 'runner-crop-overlay', count: overlays.length });
                }
                const visualBox = card.querySelector('.runner-card-visual');
                if (!visualBox) return;
                const media = visualBox.querySelector(':scope > svg, :scope > img');
                if (!media) return;
                if (media.tagName.toLowerCase() === 'svg' && media.querySelector('image')) {
                    const texts = Array.from(media.querySelectorAll('text')).filter(
                        t => (t.textContent || '').trim().length > 0
                    );
                    if (texts.length > 0) {
                        out.push({
                            code,
                            reason: 'svg-text-over-scan-image',
                            texts: texts.map(t => (t.textContent || '').trim()),
                        });
                    }
                }
                const mr = media.getBoundingClientRect();
                const cr = card.getBoundingClientRect();
                const vr = visualBox.getBoundingClientRect();
                if (
                    mr.width <= 1 || mr.height <= 1
                    || cr.width <= 1 || cr.height <= 1
                    || vr.width <= 1 || vr.height <= 1
                    || !isRenderedVisible(media)
                ) {
                    return;
                }
                checkedCards += 1;
                const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
                let node;
                while ((node = walker.nextNode())) {
                    if (!(node.nodeValue || '').trim()) continue;
                    const parent = node.parentElement;
                    if (!parent || media.contains(parent)) continue;
                    if (!isRenderedVisible(parent)) continue;
                    const range = document.createRange();
                    range.selectNodeContents(node);
                    const tr = range.getBoundingClientRect();
                    if (tr.width <= 0.5 || tr.height <= 0.5) continue;
                    const ow = Math.max(0, Math.min(mr.right, tr.right) - Math.max(mr.left, tr.left));
                    const oh = Math.max(0, Math.min(mr.bottom, tr.bottom) - Math.max(mr.top, tr.top));
                    if (ow * oh > 0.5) {
                        out.push({
                            code,
                            reason: 'html-text-overlaps-visual',
                            text: (node.nodeValue || '').trim(),
                            area_px2: Math.round(ow * oh * 100) / 100,
                        });
                    }
                }
            });
            return { matchedCards: cards.length, checkedCards, violations: out };
        }""",
        card_selector,
    )
    assert res["checkedCards"] > 0, (
        f"[R6-F12 TEXT-OVER-IMAGE] Expected at least 1 visible rendered runner card matching "
        f"{card_selector!r}, got 0 (matched DOM cards={res['matchedCards']})"
    )
    violations = res["violations"]
    assert not violations, (
        f"[R6-F12 TEXT-OVER-IMAGE VIOLATION] Found {len(violations)} overlay/overlap defect(s): {violations[:8]}"
    )


_CSS_RGB_COMMA_RE = re.compile(
    r"^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)"
    r"(?:\s*,\s*(\d+(?:\.\d+)?|\.\d+)(%)?)?\s*\)$"
)
_CSS_RGB_SPACE_RE = re.compile(
    r"^rgba?\(\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)"
    r"(?:\s*/\s*(\d+(?:\.\d+)?|\.\d+)(%)?)?\s*\)$"
)
_CSS_HEX_RE = re.compile(r"^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$")


def parse_css_color_rgba(color_str: str) -> Tuple[int, int, int, float]:
    """
    Strictly parse `transparent`, `#rgb`/`#rgba`/`#rrggbb`/`#rrggbbaa`, or anchored
    `rgb(...)`/`rgba(...)` CSS color strings into `(r, g, b, alpha)` with `0 <= r,g,b <= 255`
    and `0.0 <= alpha <= 1.0`. Raises `ValueError` on malformed inputs or out-of-range channels.
    """
    if not isinstance(color_str, str):
        raise ValueError(f"Unable to parse non-string CSS color: {color_str!r}")
    s = color_str.strip().lower()
    if s == "transparent":
        return 0, 0, 0, 0.0

    hm = _CSS_HEX_RE.fullmatch(s)
    if hm:
        hx = hm.group(1)
        if len(hx) == 3:
            return int(hx[0] * 2, 16), int(hx[1] * 2, 16), int(hx[2] * 2, 16), 1.0
        if len(hx) == 4:
            return (
                int(hx[0] * 2, 16),
                int(hx[1] * 2, 16),
                int(hx[2] * 2, 16),
                int(hx[3] * 2, 16) / 255.0,
            )
        if len(hx) == 6:
            return int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16), 1.0
        return (
            int(hx[0:2], 16),
            int(hx[2:4], 16),
            int(hx[4:6], 16),
            int(hx[6:8], 16) / 255.0,
        )

    m = _CSS_RGB_COMMA_RE.fullmatch(s) or _CSS_RGB_SPACE_RE.fullmatch(s)
    if m:
        rf, gf, bf = float(m.group(1)), float(m.group(2)), float(m.group(3))
        if not (0.0 <= rf <= 255.0 and 0.0 <= gf <= 255.0 and 0.0 <= bf <= 255.0):
            raise ValueError(f"CSS RGB channel out of range 0..255: {color_str!r}")
        if m.group(4) is not None:
            af = float(m.group(4))
            if m.group(5) == "%":
                af /= 100.0
            if not (0.0 <= af <= 1.0):
                raise ValueError(f"CSS alpha channel out of range 0..1: {color_str!r}")
        else:
            af = 1.0
        return int(round(rf)), int(round(gf)), int(round(bf)), af

    raise ValueError(f"Unable to parse CSS color string: {color_str!r}")


def parse_css_color_rgb(color_str: str) -> Tuple[int, int, int]:
    """Parse strict CSS color string into `(r, g, b)` 0..255 (`transparent` -> `(0, 0, 0)`)."""
    r, g, b, _ = parse_css_color_rgba(color_str)
    return r, g, b


def composite_rgba_over_rgb(
    fg_rgba: Tuple[int, int, int, float], bg_rgb: Tuple[int, int, int]
) -> Tuple[int, int, int]:
    """Alpha-composite foreground `(r, g, b, a)` over opaque background `(br, bg, bb)`."""
    fr, fg, fb, fa = fg_rgba
    br, bg, bb = bg_rgb
    a = max(0.0, min(1.0, float(fa)))
    out_r = max(0, min(255, int(round(fr * a + br * (1.0 - a)))))
    out_g = max(0, min(255, int(round(fg * a + bg * (1.0 - a)))))
    out_b = max(0, min(255, int(round(fb * a + bb * (1.0 - a)))))
    return out_r, out_g, out_b


def composite_color_layers(
    layers: Sequence[str], base_rgb: Tuple[int, int, int]
) -> Tuple[int, int, int]:
    """Composite top-to-bottom CSS color layers `[el_bg, parent_bg, ...]` over opaque `base_rgb`."""
    acc = base_rgb
    for raw in reversed(layers):
        if not raw:
            continue
        r, g, b, a = parse_css_color_rgba(raw)
        if a <= 0.0:
            continue
        if a >= 0.999:
            acc = (r, g, b)
        else:
            acc = composite_rgba_over_rgb((r, g, b, a), acc)
    return acc


def get_effective_bg_rgb(page: Page, selector_or_locator: Union[str, Locator]) -> Tuple[int, int, int]:
    """
    Walk `el.parentElement` collecting translucent `backgroundColor` layers (`0 < alpha < 1`)
    until hitting an opaque ancestor (`alpha >= 0.999`, defaulting to `#111317` in dark mode or
    `#FFFFFF` in light mode at `document.documentElement`), then alpha-composite bottom-to-top.
    """
    if isinstance(selector_or_locator, str):
        data = page.evaluate(
            """(sel) => {
                const els = Array.from(document.querySelectorAll(sel));
                const el = els.find(e => {
                    if (e.hidden) return false;
                    const cs = window.getComputedStyle(e);
                    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
                    const r = e.getBoundingClientRect();
                    return r.width > 1 && r.height > 1;
                }) || els[0];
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
            selector_or_locator,
        )
        assert data is not None, f"No element matched selector {selector_or_locator!r} for effective bg"
    else:
        data = selector_or_locator.first.evaluate(
            """(el) => {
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
            }"""
        )
    base_rgb = (17, 19, 23) if data["theme"] == "dark" else (255, 255, 255)
    return composite_color_layers(data["layers"], base_rgb)


def relative_luminance(rgb: Tuple[int, int, int]) -> float:
    """Compute WCAG relative luminance in `[0.0, 1.0]` from `(r, g, b)` in `0..255`."""
    def _lin(ch: int) -> float:
        c = max(0.0, min(1.0, ch / 255.0))
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)


def parse_rgb_and_luminance(css_color: str) -> Tuple[int, int, int, float]:
    r, g, b = parse_css_color_rgb(css_color)
    return r, g, b, relative_luminance((r, g, b))


def contrast_ratio(rgb1: Tuple[int, int, int], rgb2: Tuple[int, int, int]) -> float:
    l1 = relative_luminance(rgb1)
    l2 = relative_luminance(rgb2)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def get_theme(page: Page) -> str:
    theme = page.evaluate("() => (document.documentElement.dataset.theme || '').toLowerCase()")
    assert theme in ("light", "dark"), (
        f"[R6-F1 CONTRACT] document.documentElement.dataset.theme must be 'light' or 'dark', got {theme!r}"
    )
    return str(theme)


def set_theme(page: Page, target: str) -> str:
    assert target in ("light", "dark"), f"Invalid theme target: {target!r}"
    cur = get_theme(page)
    if cur == target:
        return cur
    toggles = page.locator("[data-theme-toggle]")
    require_contract_selector(page, "[data-theme-toggle]", "R6-F1 Theme Toggle [data-theme-toggle]")
    clicked = False
    for idx in range(toggles.count()):
        cand = toggles.nth(idx)
        if cand.is_visible():
            cand.scroll_into_view_if_needed()
            cand.click()
            clicked = True
            break
    assert clicked, "[R6-F1 CONTRACT] No visible [data-theme-toggle] button found on active view"
    page.wait_for_function(
        "(exp) => (document.documentElement.dataset.theme || '').toLowerCase() === exp",
        arg=target,
        timeout=10000,
    )
    wait_raf_frames(page, 2)
    return get_theme(page)


def assert_no_glaring_white_in_dark_mode(
    page: Page, selectors: Sequence[str], max_luminance: float = 0.25
) -> None:
    """
    Assert that every visible container matched by `selectors` resolves a dark effective
    composited background (walking translucent ancestor layers over `#111317`) with no white slabs.
    """
    assert get_theme(page) == "dark", "assert_no_glaring_white_in_dark_mode requires data-theme='dark'"
    samples = page.evaluate(
        """(sels) => {
            const out = [];
            for (const sel of sels) {
                const els = document.querySelectorAll(sel);
                els.forEach((el, idx) => {
                    if (el.hidden) return;
                    const cs = window.getComputedStyle(el);
                    if (cs.display === 'none' || cs.visibility === 'hidden') return;
                    const r = el.getBoundingClientRect();
                    if (r.width <= 1 || r.height <= 1) return;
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
                    out.push({ selector: sel, idx, layers, bg: layers[0] || 'rgb(17, 19, 23)' });
                });
            }
            return out;
        }""",
        list(selectors),
    )
    assert samples, f"No visible elements matched selectors {selectors!r} in Dark Mode"
    offenders = []
    for item in samples:
        rgb = composite_color_layers(item["layers"], (17, 19, 23))
        lum = relative_luminance(rgb)
        if lum > max_luminance:
            offenders.append({**item, "rgb": rgb, "luminance": round(lum, 4)})
    assert not offenders, (
        f"[R6-F1 DARK SYNC VIOLATION] Found glaring light background(s) > lum {max_luminance}: {offenders[:6]}"
    )


def assert_svg_has_no_hardcoded_white_bg(
    page: Page, svg_selector: str, max_luminance: float = 0.25
) -> None:
    """
    Assert SVG canvas backing `<rect>` elements resolve dark composited fills in Dark Mode
    (detects percentage `<rect width="100%" height="100%">`, rendered bbox, and user-unit backdrops).
    """
    assert get_theme(page) == "dark", "assert_svg_has_no_hardcoded_white_bg requires data-theme='dark'"
    fills = page.evaluate(
        """(sel) => {
            const collectBgLayers = (startEl) => {
                const layers = [];
                let cur = startEl;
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
                return layers;
            };
            const svgs = document.querySelectorAll(sel);
            const out = [];
            svgs.forEach((svg, sIdx) => {
                const bgLayers = collectBgLayers(svg);
                const rects = Array.from(svg.querySelectorAll(':scope > rect'));
                const targetRects = rects.length > 0 ? rects.slice(0, 3) : Array.from(svg.querySelectorAll('rect')).slice(0, 2);
                targetRects.forEach((rect, rIdx) => {
                    const wAttr = (rect.getAttribute('width') || '').trim();
                    const hAttr = (rect.getAttribute('height') || '').trim();
                    const bbox = rect.getBoundingClientRect();
                    const byRenderedBox = bbox.width >= 80 && bbox.height >= 30;
                    const byPercent = (
                        wAttr.endsWith('%') && parseFloat(wAttr) >= 50
                        && hAttr.endsWith('%') && parseFloat(hAttr) >= 50
                    );
                    const byUserUnits = (
                        !wAttr.endsWith('%') && parseFloat(wAttr || '0') >= 120
                        && !hAttr.endsWith('%') && parseFloat(hAttr || '0') >= 40
                    );
                    if (!byRenderedBox && !byPercent && !byUserUnits) return;
                    const cs = window.getComputedStyle(rect);
                    const fill = cs.fill;
                    if (!fill || fill === 'none' || fill.startsWith('url(')) return;
                    const fillOpacity = parseFloat(cs.fillOpacity || '1');
                    const elOpacity = parseFloat(cs.opacity || '1');
                    const combinedOpacity = (Number.isFinite(fillOpacity) ? fillOpacity : 1)
                        * (Number.isFinite(elOpacity) ? elOpacity : 1);
                    out.push({
                        sIdx,
                        rIdx,
                        rawAttr: rect.getAttribute('fill') || '',
                        computedFill: fill,
                        fillOpacity: Math.max(0, Math.min(1, combinedOpacity)),
                        bgLayers,
                    });
                });
            });
            return out;
        }""",
        svg_selector,
    )
    assert fills, f"No backing <rect> fills found inside SVG selector {svg_selector!r}"
    offenders = []
    for f in fills:
        parent_rgb = composite_color_layers(f["bgLayers"], (17, 19, 23))
        fr, fg, fb, fa = parse_css_color_rgba(f["computedFill"])
        eff_alpha = max(0.0, min(1.0, fa * float(f.get("fillOpacity", 1.0))))
        rgb = composite_rgba_over_rgb((fr, fg, fb, eff_alpha), parent_rgb)
        lum = relative_luminance(rgb)
        if lum > max_luminance:
            offenders.append({**f, "rgb": rgb, "luminance": round(lum, 4)})
    assert not offenders, (
        f"[R6-F5 DARK SVG VIOLATION] Hardcoded bright SVG backing rect(s) in {svg_selector!r}: {offenders[:6]}"
    )


# ---------------------------------------------------------------------------
# 5. Fast Inside-rAF WebGL 2.0 Framebuffer Pixel Sampler (~50ms)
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
# 6. Multi-Kit SPA Navigation, Readiness & 3-Tab Workshop Helpers
# ---------------------------------------------------------------------------

def wait_hangar_ready(page: Page, timeout: int = 35000) -> None:
    page.wait_for_function(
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


def wait_workshop_ready(
    page: Page, expected_kit_id: Optional[str] = None, timeout: int = 35000
) -> None:
    page.wait_for_function(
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


wait_studio_hydrated = wait_workshop_ready


def open_hangar_catalog(page: Page, base_url: str) -> None:
    page.goto(f"{base_url.rstrip('/')}/", wait_until="domcontentloaded")
    wait_hangar_ready(page)


def enter_kit_from_hangar(page: Page, kit_id: str) -> None:
    wait_hangar_ready(page)
    btn = require_contract_selector(
        page, f'[data-enter-kit="{kit_id}"]', f"R6-F6 Hangar Vào Xưởng [{kit_id}]"
    ).first
    btn.scroll_into_view_if_needed()
    btn.click()
    wait_workshop_ready(page, expected_kit_id=kit_id)


def open_kit_workshop(page: Page, base_url: str, kit_id: str) -> None:
    page.goto(f"{base_url.rstrip('/')}/kit/{kit_id}", wait_until="domcontentloaded")
    wait_workshop_ready(page, expected_kit_id=kit_id)


goto_kit = open_kit_workshop


def switch_kit_via_switcher(page: Page, kit_id: str) -> None:
    switcher = require_contract_selector(
        page, "#kitSwitcherSelect, #kitSwitcher", "R6-F7/F8 Kit Switcher"
    ).first
    tag = str(switcher.evaluate("el => el.tagName.toLowerCase()"))
    if tag == "select":
        switcher.select_option(kit_id)
    else:
        already_open = bool(
            page.evaluate(
                """() => {
                    const p = document.getElementById('kitSwitcherPopover');
                    return Boolean(p && p.classList.contains('is-open'));
                }"""
            )
        )
        if not already_open:
            switcher.scroll_into_view_if_needed()
            switcher.click()
        page.wait_for_function(
            """() => {
                const p = document.getElementById('kitSwitcherPopover');
                if (!p) return true;
                const cs = window.getComputedStyle(p);
                return p.classList.contains('is-open')
                    && cs.display !== 'none'
                    && cs.visibility === 'visible'
                    && cs.pointerEvents !== 'none'
                    && parseFloat(cs.opacity || '0') > 0.9;
            }""",
            timeout=15000,
        )
        opt = require_contract_selector(
            page,
            f'[data-switch-kit="{kit_id}"], [data-kit-option="{kit_id}"], option[value="{kit_id}"]',
            f"R6-F7 Kit Switcher option [{kit_id}]",
        ).first
        opt.click()
    wait_workshop_ready(page, expected_kit_id=kit_id)
    _wait_overlay_fully_closed(page, "#kitSwitcherPopover")
    assert f"/kit/{kit_id}" in page.url, (
        f"Expected URL to contain '/kit/{kit_id}' after switching kit, got {page.url!r}"
    )


# Exact 3 main tabs in Round 6 (4th tab `Sách Gốc` is deleted!)
TAB_SELECTORS: Dict[str, str] = {
    "3d": '[data-tab="3d"], [data-main-tab="studio"]',
    "2d": '[data-tab="2d"], [data-main-tab="manual2d"]',
    "runners": '[data-tab="runners"], [data-main-tab="runners"]',
}

PANEL_SELECTORS: Dict[str, str] = {
    "3d": ':is(#tab-3d, [data-panel="studio"])',
    "2d": ':is(#tab-2d, [data-panel="manual2d"])',
    "runners": ':is(#tab-runners, [data-panel="runners"])',
}


def switch_main_tab(page: Page, tab_key: str) -> None:
    assert tab_key in TAB_SELECTORS, (
        f"Unknown tab_key {tab_key!r} (Round 6 has exact 3 tabs: {tuple(TAB_SELECTORS.keys())})"
    )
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
            document.querySelectorAll('.is-drawer-open [data-close-drawer], #stepsDrawer.is-open [data-close-drawer]').forEach(btn => {
                try { btn.click(); } catch (_) {}
            });
            const stepsDrawer = document.getElementById('stepsDrawer') || document.getElementById('studioStepsDrawer');
            if (stepsDrawer && (stepsDrawer.classList.contains('is-open') || stepsDrawer.classList.contains('is-drawer-open'))) {
                const toggle = document.getElementById('btnToggleStepsDrawer') || document.getElementById('btnOpenStepsDrawer');
                if (toggle) {
                    try { toggle.click(); } catch (_) {}
                }
            }
        }"""
    )
    _wait_overlay_fully_closed(page, "#mobileDrawerBackdrop, #pdf2dOutlineDrawer")


def is_steps_drawer_open(page: Page) -> bool:
    return bool(
        page.evaluate(
            """() => {
                const drawer = document.getElementById('stepsDrawer') || document.getElementById('studioStepsDrawer');
                if (!drawer || drawer.hidden) return false;
                if (drawer.classList.contains('is-open') || drawer.classList.contains('is-drawer-open')) {
                    const cs = window.getComputedStyle(drawer);
                    return cs.display !== 'none' && cs.visibility !== 'hidden';
                }
                return false;
            }"""
        )
    )


def ensure_steps_drawer_open(page: Page) -> bool:
    """Ensure `#stepsDrawer` is open. Returns True if this call toggled it open."""
    if is_steps_drawer_open(page):
        return False
    toggle = page.locator("#btnToggleStepsDrawer, #btnOpenStepsDrawer").first
    if toggle.count() > 0 and toggle.is_visible():
        toggle.scroll_into_view_if_needed()
        toggle.click()
        page.wait_for_function(
            """() => {
                const d = document.getElementById('stepsDrawer') || document.getElementById('studioStepsDrawer');
                return Boolean(d && (d.classList.contains('is-open') || d.classList.contains('is-drawer-open')));
            }""",
            timeout=10000,
        )
        return True
    return False


def ensure_steps_drawer_closed(page: Page) -> bool:
    """Ensure `#stepsDrawer` is collapsed. Returns True if this call toggled it closed."""
    if not is_steps_drawer_open(page):
        return False
    close_btn = page.locator("#stepsDrawer [data-close-drawer], #btnToggleStepsDrawer, #btnOpenStepsDrawer")
    for idx in range(close_btn.count()):
        cand = close_btn.nth(idx)
        if cand.is_visible():
            cand.click()
            break
    page.wait_for_function(
        """() => {
            const d = document.getElementById('stepsDrawer') || document.getElementById('studioStepsDrawer');
            return !d || (!d.classList.contains('is-open') && !d.classList.contains('is-drawer-open'));
        }""",
        timeout=10000,
    )
    return True


def toggle_steps_drawer(page: Page, open_state: bool) -> None:
    if open_state:
        ensure_steps_drawer_open(page)
    else:
        ensure_steps_drawer_closed(page)


def switch_route_mode(page: Page, mode: str) -> None:
    assert mode in ("smart", "orig")
    switch_main_tab(page, "3d")
    opened = ensure_steps_drawer_open(page)
    try:
        btn_id = "#btnModeSmart" if mode == "smart" else "#btnModeOrig"
        btn = page.locator(btn_id).first
        expect(btn).to_be_visible()
        btn.click()
        expect(btn).to_have_class(re.compile(r"\b(active|is-active)\b"))
    finally:
        if opened:
            ensure_steps_drawer_closed(page)
        close_open_mobile_drawers(page)


def jump_to_step_3d(page: Page, step_id: str) -> None:
    """
    Kit-agnostic step navigation in Xưởng 3D:
    - Returns early if already in `assemble` mode on `step_id` (verified via debug state).
    - Opens collapsible `#stepsDrawer`, expands parent `<details class="drawer-section-group">`
      via `<summary>` click if closed, clicks `[data-step-id="<step_id>"]`, waits for
      `getState().currentStep === step_id` and camera settle, then re-collapses `#stepsDrawer`
      if this helper opened it.
    """
    switch_main_tab(page, "3d")
    already_on_step = page.evaluate(
        """(targetStep) => {
            const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
            if (!dbg || typeof dbg.getState !== 'function') return false;
            const st = dbg.getState() || {};
            const cur = st.currentStep || st.stepId || st.step;
            if (cur !== targetStep) return false;
            const sm = st.stageMode || st.stageViewMode || 'assemble';
            if (sm !== 'assemble') return false;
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

    opened_drawer = ensure_steps_drawer_open(page)
    try:
        sec_sel = page.locator("#selSectionJump")
        if sec_sel.count() > 0 and sec_sel.first.is_visible() and sec_sel.first.input_value() != "all":
            sec_sel.first.select_option("all")

        # Expand ancestor <details class="drawer-section-group"> if target step sits inside a collapsed group
        page.evaluate(
            """(targetStep) => {
                const target = document.querySelector(
                    `#stepsDrawer [data-step-id="${targetStep}"], `
                    + `#stepsDrawer [data-step="${targetStep}"], `
                    + `#timelineList [data-step-id="${targetStep}"], `
                    + `#timelineList [data-step="${targetStep}"]`
                );
                if (!target) return;
                const grp = target.closest('details.drawer-section-group, details');
                if (grp && !grp.open) {
                    const summary = grp.querySelector('summary');
                    if (summary) summary.click();
                    else grp.open = true;
                }
            }""",
            step_id,
        )

        direct = page.locator(
            f'#stepsDrawer [data-step-id="{step_id}"], '
            f'#stepsDrawer [data-step="{step_id}"], '
            f'#timelineList .timeline-item[data-step-id="{step_id}"], '
            f'#timelineList .timeline-item[data-step="{step_id}"]'
        )
        if direct.count() > 0:
            item = direct.first
        else:
            pattern = re.compile(rf"(?:•|\b){re.escape(step_id)}(?:\s|$)")
            item = page.locator("#stepsDrawer .drawer-step-item, #timelineList .timeline-item").filter(
                has_text=pattern
            ).first

        assert item.count() > 0, f"Step {step_id!r} not found in #stepsDrawer / #timelineList"
        item.scroll_into_view_if_needed()
        item.click()
        page.wait_for_function(
            """(expStep) => {
                const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                if (!dbg || typeof dbg.getState !== 'function') return false;
                const st = dbg.getState() || {};
                return (st.currentStep || st.stepId || st.step) === expStep;
            }""",
            arg=step_id,
            timeout=10000,
        )
    finally:
        if opened_drawer:
            ensure_steps_drawer_closed(page)
        close_open_mobile_drawers(page)

    page.evaluate(
        """() => new Promise((resolve) => {
            const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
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
    """Set animation scrubber `#animScrubber` (fallback `#animProgressSlider`) scaled to `slider.max`."""
    clamped = max(0, min(100, int(pct)))
    page.evaluate(
        """(pctVal) => {
            const slider = document.getElementById('animScrubber') || document.getElementById('animProgressSlider');
            if (!slider) throw new Error('#animScrubber / #animProgressSlider missing');
            const minV = parseFloat(slider.min || '0');
            const maxV = parseFloat(slider.max || '100');
            const scaled = minV + ((maxV - minV) * (pctVal / 100));
            slider.value = String(scaled);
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
    if open_toc_btn.count() > 0 and open_toc_btn.first.is_visible() and "is-drawer-open" not in (
        toc_drawer.get_attribute("class") or ""
    ):
        open_toc_btn.first.click()
        page.wait_for_function(
            """() => {
                const d = document.getElementById('pdf2dOutlineDrawer');
                if (!d) return false;
                const cs = window.getComputedStyle(d);
                return d.classList.contains('is-drawer-open')
                    && cs.display !== 'none'
                    && cs.visibility === 'visible'
                    && cs.pointerEvents !== 'none';
            }""",
            timeout=15000,
        )
    toc_btn = page.locator(f'#pdf2dOutlineList [data-toc2d-target="pdf2d-step-{step_id}"]')
    if toc_btn.count() > 0:
        toc_btn.first.scroll_into_view_if_needed()
        toc_btn.first.click()
    else:
        sheet_direct = page.locator(f"#pdf2d-step-{step_id}")
        assert sheet_direct.count() > 0, f"2D step sheet #pdf2d-step-{step_id} not found"
        sheet_direct.first.scroll_into_view_if_needed()
    close_open_mobile_drawers(page)
    sheet = page.locator(f"#pdf2d-step-{step_id}").first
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
        f"F9/R6-F11 Sách 2D .diagram-2d-box svg on step {step_id}",
    )
    svg = sheet.locator(".diagram-2d-box svg").first
    expect(svg).to_be_visible()
    return svg


def open_decal_master_panel_2d(page: Page, ensure_batch_end: bool = True) -> Locator:
    switch_main_tab(page, "2d")
    if ensure_batch_end:
        set_decal_mode_2d(page, "batch_end")
    panel_sel = ':is(#tab-2d, [data-panel="manual2d"]) #decalMasterPanel'
    require_contract_selector(page, panel_sel, "F3/F14 #decalMasterPanel")
    panel = page.locator(panel_sel).first
    toc_jump = page.locator(
        '#pdf2dOutlineList [data-toc2d-target="decalMasterPanel"], '
        '#pdf2dOutlineList [data-toc2d-target*="decal"], '
        '#pdf2dOutlineList [data-toc2d-target*="97"]'
    )
    toc_interactive = False
    if toc_jump.count() > 0:
        toc_interactive = bool(
            toc_jump.first.evaluate(
                """(el) => {
                    const cs = window.getComputedStyle(el);
                    const r = el.getBoundingClientRect();
                    if (
                        cs.display === 'none'
                        || cs.visibility !== 'visible'
                        || cs.pointerEvents === 'none'
                        || r.width === 0
                        || r.height === 0
                    ) {
                        return false;
                    }
                    const drawer = el.closest('#pdf2dOutlineDrawer');
                    if (drawer) {
                        const dcs = window.getComputedStyle(drawer);
                        if (dcs.position === 'fixed') {
                            if (
                                !drawer.classList.contains('is-drawer-open')
                                || dcs.visibility !== 'visible'
                                || dcs.pointerEvents === 'none'
                            ) {
                                return false;
                            }
                        }
                    }
                    return true;
                }"""
            )
        )
    if toc_interactive:
        toc_jump.first.click()
    else:
        panel.scroll_into_view_if_needed()
    expect(panel).to_be_visible()
    return panel


def open_orig_ref_modal(
    page: Page, step_id: Optional[str] = None, page_key: Optional[str] = None
) -> Locator:
    """
    Open the Round 6 `Xem ảnh gốc đối chiếu` comparison modal (`#origRefModal`) from Sách 2D.
    Optionally opens a specific step's `[data-open-orig-ref]` trigger and/or selects `page_key`
    in `#origRefPageSelect`, waiting until `#origRefImg` finishes loading (`naturalWidth > 0`).
    """
    switch_main_tab(page, "2d")
    if step_id is not None:
        sheet = open_step_in_2d_manual(page, step_id)
        trigger = sheet.locator("[data-open-orig-ref]").first
        if trigger.count() == 0:
            trigger = require_contract_selector(
                page, '[data-open-orig-ref]', "R6-F11 [data-open-orig-ref] trigger"
            ).first
    else:
        trigger = require_contract_selector(
            page,
            ':is(#tab-2d, [data-panel="manual2d"]) [data-open-orig-ref]',
            "R6-F11 [data-open-orig-ref] trigger",
        ).first
    trigger.scroll_into_view_if_needed()
    trigger.click()

    modal = require_contract_selector(page, "#origRefModal", "R6-F11 #origRefModal").first
    expect(modal).to_be_visible()

    if page_key is not None:
        sel = require_contract_selector(page, "#origRefPageSelect", "R6-F11 #origRefPageSelect").first
        sel.select_option(page_key)

    page.wait_for_function(
        """() => {
            const img = document.getElementById('origRefImg');
            return Boolean(img && img.complete && img.naturalWidth > 0);
        }""",
        timeout=15000,
    )
    return modal


def close_orig_ref_modal(page: Page) -> None:
    close_zoom_modal(page, "origRefModal")


# ---------------------------------------------------------------------------
# 7. Active-Tab Scoped Mode / Color / X-Ray / Decal / Timeline / Kho Vỉ Helpers
# ---------------------------------------------------------------------------

def _wait_overlay_fully_closed(
    page: Page, selector: str, timeout: int = 15000
) -> None:
    page.wait_for_function(
        """(sel) => {
            const els = Array.from(document.querySelectorAll(sel));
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
        arg=selector,
        polling=50,
        timeout=timeout,
    )


def _needs_studio_options_popover(btn: Locator) -> bool:
    return bool(
        btn.evaluate(
            """(el) => {
                if (el.closest('#studioOptionsPopover')) return true;
                const cs = window.getComputedStyle(el);
                const r = el.getBoundingClientRect();
                return cs.display === 'none'
                    || cs.visibility !== 'visible'
                    || cs.pointerEvents === 'none'
                    || r.width === 0
                    || r.height === 0;
            }"""
        )
    )


def ensure_studio_options_open(page: Page) -> bool:
    switch_main_tab(page, "3d")
    pop = page.locator("#studioOptionsPopover")
    trigger = page.locator("#btnStudioOptions")
    if pop.count() == 0 or trigger.count() == 0:
        return False
    has_open_class = bool(
        page.evaluate(
            """() => {
                const p = document.getElementById('studioOptionsPopover');
                return Boolean(p && p.classList.contains('is-open'));
            }"""
        )
    )
    did_open = False
    if not has_open_class:
        trigger.first.scroll_into_view_if_needed()
        trigger.first.click()
        did_open = True
    page.wait_for_function(
        """() => {
            const p = document.getElementById('studioOptionsPopover');
            if (!p) return false;
            const cs = window.getComputedStyle(p);
            return p.classList.contains('is-open')
                && cs.display !== 'none'
                && cs.visibility === 'visible'
                && cs.pointerEvents !== 'none'
                && parseFloat(cs.opacity || '0') > 0.9;
        }""",
        timeout=15000,
    )
    return did_open


def close_studio_options_if_open(page: Page) -> None:
    is_open = bool(
        page.evaluate(
            """() => {
                const p = document.getElementById('studioOptionsPopover');
                return Boolean(p && p.classList.contains('is-open'));
            }"""
        )
    )
    if is_open:
        trigger = page.locator("#btnStudioOptions")
        if trigger.count() > 0 and trigger.first.is_visible():
            trigger.first.scroll_into_view_if_needed()
            trigger.first.click()
        else:
            page.evaluate(
                """() => {
                    const p = document.getElementById('studioOptionsPopover');
                    if (p) p.classList.remove('is-open');
                    const b = document.getElementById('btnStudioOptions');
                    if (b) b.setAttribute('aria-expanded', 'false');
                }"""
            )
    _wait_overlay_fully_closed(page, "#studioOptionsPopover")


def set_stage_mode_3d(page: Page, stage_mode: str) -> None:
    assert stage_mode in ("assemble", "cinema", "fullkit", "decal_pass")
    if stage_mode == "cinema":
        start_full_cinema(page)
        return
    switch_main_tab(page, "3d")
    sel = f':is(#tab-3d, [data-panel="studio"]) [data-stage-mode="{stage_mode}"]'
    require_contract_selector(page, sel, f"F11/F14 Stage Mode [{stage_mode}]")
    btn = page.locator(sel).first
    if _needs_studio_options_popover(btn):
        opened = ensure_studio_options_open(page)
        try:
            btn.scroll_into_view_if_needed()
            btn.click()
            wait_raf_frames(page, 2)
        finally:
            if opened:
                close_studio_options_if_open(page)
            else:
                _wait_overlay_fully_closed(page, "#studioOptionsPopover")
    else:
        btn.scroll_into_view_if_needed()
        btn.click()
        wait_raf_frames(page, 2)
        _wait_overlay_fully_closed(page, "#studioOptionsPopover")


def set_decal_mode_3d(page: Page, mode: str) -> None:
    assert mode in ("step", "none", "batch_end")
    switch_main_tab(page, "3d")
    sel = f':is(#tab-3d, [data-panel="studio"]) [data-decal-mode="{mode}"]'
    require_contract_selector(page, sel, f"F8/F11/F14 3D Decal Mode [{mode}]")
    btn = page.locator(sel).first
    opened = False
    if _needs_studio_options_popover(btn):
        opened = ensure_studio_options_open(page)
    try:
        btn.scroll_into_view_if_needed()
        btn.click()
        wait_raf_frames(page, 2)
    finally:
        if opened:
            close_studio_options_if_open(page)


def set_decal_mode_2d(page: Page, mode: str) -> None:
    """Drive the single unified `#s2dDecalControl` in Sách 2D (supports segmented buttons or `<select>`)."""
    assert mode in ("step", "none", "batch_end")
    switch_main_tab(page, "2d")
    ctrl = page.locator("#s2dDecalControl").first
    if ctrl.count() > 0:
        tag = str(ctrl.evaluate("el => el.tagName.toLowerCase()"))
        if tag == "select":
            ctrl.select_option(mode)
        else:
            btn = ctrl.locator(f'[data-decal-mode="{mode}"]').first
            assert btn.count() > 0, f"[R6-F11] Missing [data-decal-mode={mode!r}] inside #s2dDecalControl"
            btn.scroll_into_view_if_needed()
            btn.click()
    else:
        sel = f':is(#tab-2d, [data-panel="manual2d"]) [data-decal-mode="{mode}"]'
        btn = require_contract_selector(page, sel, f"F2/R6-F11 2D Decal Mode [{mode}]").first
        btn.scroll_into_view_if_needed()
        btn.click()
    wait_raf_frames(page, 2)
    st = call_studio_debug(page, "getState")
    assert st.get("decalMode") == mode, f"Expected decalMode={mode!r} after 2D switch, got {st.get('decalMode')!r}"


def set_color_mode_3d(page: Page, target_mode: str, force_click: bool = False) -> Dict[str, Any]:
    assert target_mode in ("verified", "gray_cad")
    switch_main_tab(page, "3d")
    studio = ':is(#tab-3d, [data-panel="studio"])'
    require_contract_selector(
        page,
        f"{studio} #btnWorkshopColor, {studio} [data-color-mode]",
        "F7/F11 Workshop Color Switch",
    )
    multi_btns = page.locator(f"{studio} [data-color-mode]")
    direct_btn = page.locator(f'{studio} [data-color-mode="{target_mode}"]')
    toggle_btn = page.locator(f"{studio} #btnWorkshopColor")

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
    assert target_mode in ("off", "ghost", "frame_only")
    switch_main_tab(page, "3d")
    studio = ':is(#tab-3d, [data-panel="studio"])'
    require_contract_selector(
        page,
        f"{studio} #btnWorkshopXray, {studio} [data-xray-mode]",
        "F7/F11 Workshop X-Ray Switch",
    )
    multi_btns = page.locator(f"{studio} [data-xray-mode]")
    direct_btn = page.locator(f'{studio} [data-xray-mode="{target_mode}"]')
    toggle_btn = page.locator(f"{studio} #btnWorkshopXray")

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
    sel = ':is(#tab-3d, [data-panel="studio"]) #btnWorkshopIsolate'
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
    sel = ':is(#tab-3d, [data-panel="studio"]) #btnToggleFunnel'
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
    return call_studio_debug(page, "getFunnelStats")


def select_3d_decal_zone(page: Page, zone_id: str) -> None:
    assert zone_id.startswith("DZ-"), f"Invalid decal zone_id: {zone_id!r}"
    switch_main_tab(page, "3d")
    studio = ':is(#tab-3d, [data-panel="studio"])'
    candidates = page.locator(
        f'{studio} [data-decal-zone="{zone_id}"], '
        f'{studio} [data-3d-decal-zone="{zone_id}"], '
        f'{studio} [data-zone-id="{zone_id}"], '
        f'{studio} [data-select-decal-zone="{zone_id}"], '
        f'{studio} [data-decal-pass-zone="{zone_id}"]'
    )
    if candidates.count() > 0:
        btn = candidates.first
    else:
        btn = page.locator(f'{studio} button, {studio} [role="button"]').filter(
            has_text=zone_id
        ).first
    assert btn.count() > 0, (
        f"[CONTRACT MISSING — F8/F14] 3D decal zone selector button for {zone_id!r} not found in Xưởng 3D"
    )
    btn.scroll_into_view_if_needed()
    btn.click()
    wait_raf_frames(page, 3)


# --- Unified Round 6 `#studioTimelineBar` Playback Helpers ---

def set_timeline_playback_scope(page: Page, scope: str) -> None:
    assert scope in ("step", "full"), f"Invalid playback scope: {scope!r}"
    switch_main_tab(page, "3d")
    btn = require_contract_selector(
        page,
        f'#studioTimelineBar [data-playback-scope="{scope}"], [data-playback-scope="{scope}"]',
        f"R6-F9 Timeline playback scope [{scope}]",
    ).first
    btn.scroll_into_view_if_needed()
    btn.click()
    wait_raf_frames(page, 1)


def is_timeline_playing(page: Page) -> bool:
    return bool(
        page.evaluate(
            """() => {
                const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__;
                let st = {};
                if (dbg && typeof dbg.getState === 'function') {
                    try { st = dbg.getState() || {}; } catch (_) { st = {}; }
                }
                if (typeof st.isPlaying === 'boolean') return st.isPlaying;
                if (typeof st.cinemaPlaying === 'boolean') return st.cinemaPlaying;
                if (typeof st.playing === 'boolean') return st.playing;
                if (st.cinemaPaused === true || st.isPaused === true || st.paused === true) {
                    return false;
                }
                const btn = document.getElementById('btnTimelinePlay');
                if (btn && btn.getAttribute('aria-pressed') === 'false') return false;
                if (st.stageMode === 'cinema') return true;
                if (!btn) return false;
                return (
                    btn.getAttribute('aria-pressed') === 'true'
                    || btn.classList.contains('is-playing')
                    || btn.classList.contains('is-active')
                    || btn.classList.contains('active')
                );
            }"""
        )
    )


def toggle_timeline_play(page: Page, playing: bool = True) -> bool:
    switch_main_tab(page, "3d")
    btn = require_contract_selector(page, "#btnTimelinePlay", "R6-F9 #btnTimelinePlay").first
    cur = is_timeline_playing(page)
    if cur != playing:
        btn.scroll_into_view_if_needed()
        btn.click()
        wait_raf_frames(page, 2)
    return is_timeline_playing(page)


def set_timeline_runner_cuts(page: Page, enabled: bool) -> bool:
    switch_main_tab(page, "3d")
    st = call_studio_debug(page, "getState")
    cur = bool(st.get("cinemaShowRunnerCuts", True))
    if cur != enabled:
        btn = require_contract_selector(
            page, "#btnTimelineRunnerCuts, [data-cinema-runner-cuts]", "R6-F9/F13 #btnTimelineRunnerCuts"
        ).first
        opened = False
        if _needs_studio_options_popover(btn):
            opened = ensure_studio_options_open(page)
        try:
            btn.scroll_into_view_if_needed()
            btn.click()
            wait_raf_frames(page, 2)
        finally:
            if opened:
                close_studio_options_if_open(page)
    st_after = call_studio_debug(page, "getState")
    actual = bool(st_after.get("cinemaShowRunnerCuts", False))
    assert actual is enabled, f"Expected cinemaShowRunnerCuts={enabled}, got {actual}"
    return actual


def cycle_timeline_speed(page: Page) -> str:
    switch_main_tab(page, "3d")
    btn = require_contract_selector(page, "#btnTimelineSpeed", "R6-F9 #btnTimelineSpeed").first
    btn.scroll_into_view_if_needed()
    btn.click()
    wait_raf_frames(page, 2)
    return (btn.inner_text() or "").strip()


def start_full_cinema(page: Page) -> None:
    """Launch Full Kit playback via the unified Round 6 `#studioTimelineBar` (`[data-playback-scope="full"]` + `#btnTimelinePlay`)."""
    switch_main_tab(page, "3d")
    require_contract_selector(page, "#studioTimelineBar", "R6-F9 #studioTimelineBar")
    set_timeline_playback_scope(page, "full")
    if not is_timeline_playing(page):
        toggle_timeline_play(page, True)
    wait_raf_frames(page, 2)


def start_cinema_on_current_step(page: Page, step_id: str) -> None:
    """
    Launch playback specifically on `step_id` via `#studioTimelineBar`:
    jumps to `step_id`, ensures `cinemaShowRunnerCuts === True`, selects `[data-playback-scope="step"]`,
    starts `#btnTimelinePlay`, and verifies `getState().currentStep == step_id`.
    """
    exit_cinema_if_active(page)
    jump_to_step_3d(page, step_id)
    set_timeline_runner_cuts(page, True)
    set_timeline_playback_scope(page, "step")
    toggle_timeline_play(page, True)
    wait_raf_frames(page, 2)

    st_final = call_studio_debug(page, "getState")
    actual_step = pick_first(st_final, "currentStep", "stepId", "step")
    assert actual_step == step_id, (
        f"Expected timeline playback active on step {step_id!r}, got {actual_step!r} (state={st_final})"
    )
    assert st_final.get("cinemaShowRunnerCuts") is True, (
        f"Expected cinemaShowRunnerCuts===True on step {step_id!r}, got {st_final.get('cinemaShowRunnerCuts')!r}"
    )


def exit_cinema_if_active(page: Page) -> None:
    """Pause active playback on `#studioTimelineBar` and return cleanly to interactive `assemble` state."""
    if is_timeline_playing(page):
        play_btn = page.locator("#btnTimelinePlay")
        if play_btn.count() > 0 and play_btn.first.is_visible():
            play_btn.first.click()
            wait_raf_frames(page, 2)
    step_scope = page.locator('#studioTimelineBar [data-playback-scope="step"], [data-playback-scope="step"]')
    if step_scope.count() > 0 and step_scope.first.is_visible():
        step_scope.first.click()
    page.evaluate(
        """() => {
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
        }"""
    )
    _wait_overlay_fully_closed(
        page, "#studioOptionsPopover, #kitSwitcherPopover, #headerProgressPopover"
    )


# --- Kho Vỉ Single-Chip Filter Helpers ---

def get_runner_quick_filter_keys(page: Page) -> List[str]:
    switch_main_tab(page, "runners")
    require_contract_selector(page, "#runnerQuickFilters", "R6-F12 #runnerQuickFilters")
    return page.evaluate(
        """() => Array.from(document.querySelectorAll('#runnerQuickFilters [data-runner-filter]'))
            .map(el => el.getAttribute('data-runner-filter') || '')
            .filter(Boolean)"""
    )


def set_runner_quick_filter(page: Page, filter_key: str) -> None:
    switch_main_tab(page, "runners")
    assert page.locator("#runnerPhaseFilter").count() == 0, (
        "[R6-F12 VIOLATION] Forbidden duplicate dropdown #runnerPhaseFilter must be absent"
    )
    chip = require_contract_selector(
        page,
        f'#runnerQuickFilters [data-runner-filter="{filter_key}"]',
        f"R6-F12 Runner quick filter chip [{filter_key}]",
    ).first
    chip.scroll_into_view_if_needed()
    chip.click()
    wait_raf_frames(page, 1)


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
# 8. Persistence (`localStorage` v4 + v3 mirror + `firestore.rules` 9-Key Validator)
# ---------------------------------------------------------------------------

def read_kit_local_storage(page: Page, kit_id: str) -> Dict[str, Any]:
    key = kit_storage_key(kit_id)
    raw = page.evaluate("(k) => localStorage.getItem(k)", key)
    assert raw is not None, (
        f"[CONTRACT MISSING — R6-F3] localStorage.getItem({key!r}) returned null"
    )
    parsed = json.loads(raw)
    assert isinstance(parsed, dict), f"Expected JSON object in localStorage[{key!r}], got {type(parsed)}"
    return parsed


def read_local_storage_state(
    page: Page, key: Optional[str] = None, kit_id: str = DEFAULT_KIT_ID
) -> Dict[str, Any]:
    if key is not None:
        raw = page.evaluate("(k) => localStorage.getItem(k)", key)
        assert raw is not None, (
            f"[CONTRACT MISSING — F15/R6-F3] localStorage.getItem({key!r}) returned null"
        )
        parsed = json.loads(raw)
        assert isinstance(parsed, dict), f"Expected JSON object in localStorage[{key!r}], got {type(parsed)}"
        return parsed

    v4_key = kit_storage_key(kit_id)
    raw = page.evaluate("(k) => localStorage.getItem(k)", v4_key)
    resolved_key = v4_key
    if raw is None and kit_id == DEFAULT_KIT_ID:
        raw = page.evaluate("(k) => localStorage.getItem(k)", LOCAL_STORAGE_KEY)
        resolved_key = LOCAL_STORAGE_KEY
    assert raw is not None, (
        f"[CONTRACT MISSING — F15/R6-F3] Neither {v4_key!r} nor {LOCAL_STORAGE_KEY!r} present in localStorage"
    )
    parsed = json.loads(raw)
    assert isinstance(parsed, dict), (
        f"Expected JSON object in localStorage[{resolved_key!r}], got {type(parsed)}"
    )
    return parsed


def extract_firestore_session_payload(page: Page, uid: str = "e2e_uid_rx93") -> Dict[str, Any]:
    res = page.evaluate(
        """(targetUid) => {
            const dbg = window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__ || {};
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
        "[CONTRACT MISSING — F15/R6-F3] `buildFirestoreSessionPayload` is not exposed on "
        "`window.__MECHA_STUDIO_DEBUG__`, `window.__RX93_STUDIO_DEBUG__`, or `window`."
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
