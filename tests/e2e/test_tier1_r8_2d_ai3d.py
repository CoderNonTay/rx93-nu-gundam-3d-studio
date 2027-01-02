"""
Tier 1 — Round 8 AI-3D Pilot Pipeline & Manual-Faithful 96-Step 2D CAD Blueprint
Functional Verification (`R8-F1..R8-F11`, 55 explicit tests: 5 per feature, zero
@pytest.mark.parametrize inflation, zero skips/xfails, zero source imports).

Every test executes genuine opaque-box verification via:
  - Sanitized CLI subprocesses (`scripts/ai3d/generate_3d_ai.py`,
    `scripts/ai3d/blender_normalize_and_render.py`, `gltf-transform`, `blender`)
  - Live HTTP (`GET /kits/rx93-nu-verka/diagrams/bundle.json`, `kit.json`, `/bundle.js`,
    `/kits/rx93-nu-verka/model.glb`, strict `404` checks)
  - Real Chromium DOM/CSS/SVG (`getBoundingClientRect()` pill/text-only overlap,
    uniform-scale + translation-invariant silhouette anti-cloning, `#180` rear-head
    pointer accuracy, `ET.fromstring` XML validation, Light/Dark `--bp-*` sync)
  - Two-phase atomic state-aware AI-3D Pilot verification (`R8_REQUIRE_AI3D_PILOT=1`
    or presence of any Pilot output file enforces strict 4/4 binary glTF 2.0 +
    4-quadrant PNG validation with zero `pytest.skip`).
"""

from __future__ import annotations

import contextlib
import json
import math
import os
import re
import shutil
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Callable, Dict, Generator, Iterable, List, Optional, Sequence, Set, Tuple

import pytest
from PIL import Image
from playwright.sync_api import Browser, BrowserContext, Locator, Page, expect

from helpers import (
    DEFAULT_KIT_ID,
    FORBIDDEN_CLUTTER_SELECTORS,
    KIT2_ID,
    MASTER_DECAL_ZONE_IDS,
    assert_no_glaring_white_in_dark_mode,
    assert_svg_has_no_hardcoded_white_bg,
    call_studio_debug,
    close_orig_ref_modal,
    close_zoom_modal,
    compute_rect_overlap_area,
    decompress_body,
    get_2d_step_svg,
    get_console_errors,
    get_page_errors,
    http_fetch,
    open_decal_master_panel_2d,
    open_orig_ref_modal,
    open_step_in_2d_manual,
    require_contract_selector,
    set_decal_mode_2d,
    set_theme,
    switch_main_tab,
    wait_raf_frames,
    wait_workshop_ready,
)
from test_tier1_r7_fidelity import (
    FORBIDDEN_2D_HARDCODED_LIGHT_HEXES as _R7_FORBIDDEN_2D_HARDCODED_LIGHT_HEXES,
    _mat4_upper3x3_det,
    derive_rx93_kit_ground_truth,
    fetch_and_parse_rx93_glb,
    fetch_rx93_kit_json,
)

FORBIDDEN_2D_HARDCODED_LIGHT_HEXES: Tuple[str, ...] = tuple(
    dict.fromkeys((*_R7_FORBIDDEN_2D_HARDCODED_LIGHT_HEXES, "#fff"))
)

pytestmark = pytest.mark.tier1


# ===========================================================================
# Shared Round 8 Constants & Non-`test_` Helpers (Reusable Across Tiers 1–4)
# ===========================================================================

PROJECT_ROOT = "/home/antigravity"
SCRIPTS_AI3D_DIR = "/home/antigravity/scripts/ai3d"
GENERATE_3D_AI_SCRIPT = "/home/antigravity/scripts/ai3d/generate_3d_ai.py"
BLENDER_NORMALIZE_SCRIPT = "/home/antigravity/scripts/ai3d/blender_normalize_and_render.py"
GCLOUDIGNORE_PATH = "/home/antigravity/.gcloudignore"
SCRIPTS_BLENDER_DIR = "/home/antigravity/scripts/blender"
RX93_MODEL_GLB_PATH = "/home/antigravity/public/kits/rx93-nu-verka/model.glb"
MANUAL2D_SRC_PATH = "/home/antigravity/src/manual2d.js"
BUN_BIN = "/usr/local/bun/bin/bun"

PILOT_DIR = "/home/antigravity/pilot_ai3d"
PILOT_REFS_DIR = "/home/antigravity/pilot_ai3d/refs"
PILOT_RAW_DIR = "/home/antigravity/pilot_ai3d/raw"
PILOT_NORM_DIR = "/home/antigravity/pilot_ai3d/norm"
PILOT_OPT_DIR = "/home/antigravity/pilot_ai3d/opt"
PILOT_HEAD_REF = "/home/antigravity/pilot_ai3d/refs/pilot_ref_head.jpg"
PILOT_SHOULDER_REF = "/home/antigravity/pilot_ai3d/refs/pilot_ref_shoulder.jpg"
PILOT_OPT_HEAD_GLB = "/home/antigravity/pilot_ai3d/opt/head_opt.glb"
PILOT_OPT_SHOULDER_GLB = "/home/antigravity/pilot_ai3d/opt/shoulder_opt.glb"
PILOT_HEAD_PNG = "/home/antigravity/pilot_ai3d/pilot_head.png"
PILOT_SHOULDER_PNG = "/home/antigravity/pilot_ai3d/pilot_shoulder.png"
PILOT_DELIVERABLES: Tuple[str, ...] = (
    PILOT_OPT_HEAD_GLB,
    PILOT_OPT_SHOULDER_GLB,
    PILOT_HEAD_PNG,
    PILOT_SHOULDER_PNG,
)
PILOT_MULTIVIEW_REFS: Tuple[str, ...] = (
    "/home/antigravity/pilot_ai3d/refs/pilot_ref_head.jpg",
    "/home/antigravity/pilot_ai3d/refs/pilot_ref_shoulder.jpg",
    "/home/antigravity/pilot_ai3d/refs/crop_manual_head_br.png",
    "/home/antigravity/pilot_ai3d/refs/crop_manual_head_tl.png",
    "/home/antigravity/pilot_ai3d/refs/crop_manual_shoulder.png",
    "/home/antigravity/pilot_ai3d/refs/crop_real_head.png",
    "/home/antigravity/pilot_ai3d/refs/crop_real_shoulder_L.png",
    "/home/antigravity/pilot_ai3d/refs/crop_real_shoulder_R.png",
)

# Exact 13 decal-bearing steps in RX-93 kit.json (1 internal trap + 12 outer incl. 7-4 & 7-5)
R8_DECAL_INTERNAL_STEPS: Tuple[str, ...] = ("1-1",)
R8_DECAL_OUTER_STEPS_12: Tuple[str, ...] = (
    "1-3",
    "2-9",
    "3-12",
    "4-8",
    "4-9",
    "5-7",
    "5-9",
    "7-4",
    "7-5",
    "8-4",
    "10-2",
    "11-5",
)
R8_DECAL_STEPS_13: Tuple[str, ...] = R8_DECAL_INTERNAL_STEPS + R8_DECAL_OUTER_STEPS_12

R8_PURE_COMBINE_STEPS_6: Tuple[str, ...] = ("3-10", "3-15", "4-3", "4-10", "5-14", "8-6")
R8_HYBRID_COMBINE_STEPS_8: Tuple[str, ...] = (
    "3-16",
    "6-6",
    "7-8",
    "10-7",
    "11-4",
    "11-7",
    "12-2",
    "12-3",
)
R8_ZERO_PART_SUBSTEP_BAYS_22: Tuple[Tuple[str, int], ...] = (
    ("1-2", 2),
    ("2-5", 2),
    ("2-8", 1),
    ("2-9", 2),
    ("2-10", 2),
    ("3-5", 2),
    ("3-6", 1),
    ("3-8", 1),
    ("3-16", 2),
    ("3-16", 3),
    ("4-7", 1),
    ("6-6", 1),
    ("6-8", 1),
    ("6-10", 1),
    ("6-12", 2),
    ("7-8", 2),
    ("8-2", 1),
    ("10-6", 2),
    ("10-7", 2),
    ("11-4", 1),
    ("12-2", 1),
    ("12-3", 2),
)
R8_SPLIT_QTY_PARTS_5: Tuple[Tuple[str, str], ...] = (
    ("3-11", "G4(13)"),
    ("3-11", "B2(5)"),
    ("3-12", "G2(7)"),
    ("4-1", "G4(12)"),
    ("4-2", "G4(11)"),
)
R8_DENSEST_FIVE_STEPS: Tuple[Tuple[str, int], ...] = (
    ("3-11", 14),
    ("12-1", 13),
    ("3-12", 12),
    ("10-5", 11),
    ("3-2", 10),
)
R8_LEGACY_BLANK_RECT_SIGS: Tuple[str, ...] = (
    "-32,-14 -10,-18 -8,12 -30,14",
    "10,-16 34,-12 32,14 8,12",
)
NON_RX93_KIT_IDS_4: Tuple[Tuple[str, str], ...] = (
    ("mnq-xh05-aobing", "H1"),
    ("inera-ruling-type01", "P1"),
    ("snaa-yr04-lancelot", "A"),
    ("koto-fa001-stylet-xf3", "FA-CORE"),
)

_DIAGRAM_BUNDLE_CACHE: Dict[str, Dict[str, Any]] = {}
_OTHER_KIT_JSON_CACHE: Dict[Tuple[str, str], Dict[str, Any]] = {}

_SECRET_ENV_PATTERNS = re.compile(
    r"(?:KEY|TOKEN|SECRET|AUTH|PASS|CREDENTIAL|^HF_|^TRIPO_|^FAL_|^RODIN_|^HYPER3D_|^MESHY_|^REPLICATE_|^KAGGLE_)",
    re.IGNORECASE,
)


def _build_sanitized_cli_env(
    tmp_path: Path, extra_env: Optional[Dict[str, str]] = None
) -> Dict[str, str]:
    """
    Build a stripped subprocess environment removing all real credentials/tokens/HF_*
    variables while redirecting TMP/TEMP/TMPDIR to `tmp_path` and disabling `.pyc` writes.
    """
    safe_keys = ("PATH", "HOME", "LANG", "LC_ALL", "LC_CTYPE", "USER", "LOGNAME", "SHELL", "TERM")
    env: Dict[str, str] = {}
    for k in safe_keys:
        v = os.environ.get(k)
        if v is not None and not _SECRET_ENV_PATTERNS.search(k):
            env[k] = v
    tmp_dir = Path(tmp_path) / "subproc_tmp"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    env["TMPDIR"] = str(tmp_dir)
    env["TEMP"] = str(tmp_dir)
    env["TMP"] = str(tmp_dir)
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    if extra_env:
        env.update(extra_env)
    return env


def run_sanitized_subprocess(
    cmd: Sequence[str],
    tmp_path: Path,
    extra_env: Optional[Dict[str, str]] = None,
    timeout: float = 60.0,
    cwd: str = PROJECT_ROOT,
) -> subprocess.CompletedProcess[str]:
    env = _build_sanitized_cli_env(tmp_path, extra_env=extra_env)
    return subprocess.run(
        list(cmd),
        cwd=cwd,
        env=env,
        capture_output=True,
        text=True,
        timeout=timeout,
    )


def assert_no_secrets_in_output(
    stdout: str, stderr: str, sentinels: Iterable[str], context: str = ""
) -> None:
    combined = f"{stdout}\n{stderr}"
    for s in sentinels:
        if not s:
            continue
        assert s not in combined, (
            f"[SECRET LEAK VIOLATION {context}] Dummy secret sentinel leaked to subprocess output!"
        )


def _snapshot_tmp_blender_entries() -> Set[str]:
    try:
        return {name for name in os.listdir("/tmp") if name.startswith("blender")}
    except OSError:
        return set()


def _python_cli_bin() -> str:
    return "/opt/pyenv/shims/python3" if os.path.exists("/opt/pyenv/shims/python3") else sys.executable


# ---------------------------------------------------------------------------
# Binary glTF 2.0 & 4-Quadrant Studio PNG Validators + Synthetic GLB Builder
# ---------------------------------------------------------------------------

def build_synthetic_test_glb(
    out_path: Path,
    *,
    scale: Optional[Tuple[float, float, float]] = None,
    translation: Optional[Tuple[float, float, float]] = None,
    matrix: Optional[Sequence[float]] = None,
    corrupt_mode: Optional[str] = None,
) -> Path:
    """
    Create a genuine spec-compliant binary glTF 2.0 `.glb` containing two colored boxes
    (white/blue body + gold crest) so headless Blender renders produce multi-tone RGB
    variance across all 4 studio angles, OR emit specific corrupt fixtures when
    `corrupt_mode` is set for Tier 2 negative validator tests.
    """
    if corrupt_mode == "tiny":
        out_path.write_bytes(b"glTF\x02\x00\x00\x00\x0c\x00\x00\x00")
        return out_path

    def _box_geom(
        cx: float, cy: float, cz: float, sx: float, sy: float, sz: float
    ) -> Tuple[List[Tuple[float, float, float]], List[int]]:
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        verts = [
            (cx - hx, cy - hy, cz + hz),
            (cx + hx, cy - hy, cz + hz),
            (cx + hx, cy + hy, cz + hz),
            (cx - hx, cy + hy, cz + hz),
            (cx - hx, cy - hy, cz - hz),
            (cx + hx, cy - hy, cz - hz),
            (cx + hx, cy + hy, cz - hz),
            (cx - hx, cy + hy, cz - hz),
        ]
        # Outward CCW faces
        tris = [
            0, 1, 2, 0, 2, 3,  # +Z
            5, 4, 7, 5, 7, 6,  # -Z
            4, 0, 3, 4, 3, 7,  # -X
            1, 5, 6, 1, 6, 2,  # +X
            3, 2, 6, 3, 6, 7,  # +Y
            4, 5, 1, 4, 1, 0,  # -Y
        ]
        return verts, tris

    v1, t1 = _box_geom(0.0, 0.5, 0.0, 0.8, 0.9, 0.7)
    v2, t2 = _box_geom(0.0, 1.05, 0.25, 0.5, 0.35, 0.22)

    bin_chunks = bytearray()

    def _append_buf(raw: bytes) -> Tuple[int, int]:
        while len(bin_chunks) % 4 != 0:
            bin_chunks.append(0)
        off = len(bin_chunks)
        bin_chunks.extend(raw)
        return off, len(raw)

    def _pack_mesh_data(
        verts: List[Tuple[float, float, float]], tris: List[int]
    ) -> Tuple[int, int, int, int, List[float], List[float]]:
        v_bytes = b"".join(struct.pack("<fff", x, y, z) for x, y, z in verts)
        i_bytes = b"".join(struct.pack("<H", i) for i in tris)
        vo, vl = _append_buf(v_bytes)
        io, il = _append_buf(i_bytes)
        mins = [min(p[k] for p in verts) for k in range(3)]
        maxs = [max(p[k] for p in verts) for k in range(3)]
        return vo, vl, io, il, mins, maxs

    v1o, v1l, i1o, i1l, min1, max1 = _pack_mesh_data(v1, t1)
    v2o, v2l, i2o, i2l, min2, max2 = _pack_mesh_data(v2, t2)
    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)
    # Pad BIN buffer so total GLB exceeds 1024 B realistic binary size threshold
    if len(bin_chunks) < 1200:
        bin_chunks.extend(b"\x00" * (1200 - len(bin_chunks)))

    node0: Dict[str, Any] = {"name": "SyntheticPartBody", "mesh": 0}
    if matrix is not None:
        node0["matrix"] = [float(x) for x in matrix]
    else:
        if scale is not None:
            node0["scale"] = [float(x) for x in scale]
        if translation is not None:
            node0["translation"] = [float(x) for x in translation]

    gltf: Dict[str, Any] = {
        "asset": {"version": "2.0", "generator": "r8-e2e-synthetic-fixture"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [node0],
        "materials": [
            {
                "name": "NavyBody",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [0.16, 0.24, 0.48, 1.0],
                    "metallicFactor": 0.2,
                    "roughnessFactor": 0.45,
                },
            },
            {
                "name": "GoldCrest",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [0.92, 0.72, 0.14, 1.0],
                    "metallicFactor": 0.4,
                    "roughnessFactor": 0.35,
                },
            },
        ],
        "meshes": [
            {
                "name": "SyntheticHeadCrest",
                "primitives": [
                    {"attributes": {"POSITION": 0}, "indices": 1, "material": 0},
                    {"attributes": {"POSITION": 2}, "indices": 3, "material": 1},
                ],
            }
        ],
        "buffers": [{"byteLength": len(bin_chunks)}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": v1o, "byteLength": v1l, "target": 34962},
            {"buffer": 0, "byteOffset": i1o, "byteLength": i1l, "target": 34963},
            {"buffer": 0, "byteOffset": v2o, "byteLength": v2l, "target": 34962},
            {"buffer": 0, "byteOffset": i2o, "byteLength": i2l, "target": 34963},
        ],
        "accessors": [
            {
                "bufferView": 0,
                "componentType": 5126,
                "count": len(v1),
                "type": "VEC3",
                "min": min1,
                "max": max1,
            },
            {"bufferView": 1, "componentType": 5123, "count": len(t1), "type": "SCALAR"},
            {
                "bufferView": 2,
                "componentType": 5126,
                "count": len(v2),
                "type": "VEC3",
                "min": min2,
                "max": max2,
            },
            {"bufferView": 3, "componentType": 5123, "count": len(t2), "type": "SCALAR"},
        ],
    }

    if corrupt_mode == "empty_meshes":
        gltf["meshes"] = []
    elif corrupt_mode == "empty_primitives":
        gltf["meshes"] = [{"name": "EmptyPrimitivesMesh", "primitives": []}]
    elif corrupt_mode == "oob_position_accessor":
        gltf["meshes"][0]["primitives"][0]["attributes"]["POSITION"] = 999
    elif corrupt_mode == "truncated_bin_bufferview_overflow":
        gltf["buffers"] = [{"byteLength": 4}]
        gltf["bufferViews"][0]["byteLength"] = 1200
    elif corrupt_mode == "trailing_garbage":
        gltf["buffers"] = [{"byteLength": 4}]

    if corrupt_mode == "corrupt_json":
        json_raw = b"{not valid json!!!"
    else:
        json_raw = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    if (
        corrupt_mode in ("truncated_bin_vs_buffer", "truncated_bin_bufferview_overflow")
        and len(json_raw) < 1200
    ):
        json_raw += b" " * (1200 - len(json_raw))
    while len(json_raw) % 4 != 0:
        json_raw += b" "

    magic = 0x47544F4E if corrupt_mode == "bad_magic" else 0x46546C67
    version = 1 if corrupt_mode == "bad_version" else 2

    chunks = bytearray()
    chunks.extend(struct.pack("<II", len(json_raw), 0x4E4F534A))
    chunks.extend(json_raw)
    if corrupt_mode in ("truncated_bin_vs_buffer", "truncated_bin_bufferview_overflow"):
        # truncated_bin_vs_buffer: buffers[0].byteLength declares 1200 B, while BIN chunk holds only 4 B
        # truncated_bin_bufferview_overflow: buffers[0].byteLength == 4 B == BIN chunk, while bufferViews[0] spans 1200 B
        chunks.extend(struct.pack("<II", 4, 0x004E4942))
        chunks.extend(b"\x00\x00\x00\x00")
    elif corrupt_mode == "trailing_garbage":
        # Valid 4 B BIN chunk followed by 1196 B of unparsed trailing garbage
        chunks.extend(struct.pack("<II", 4, 0x004E4942))
        chunks.extend(b"\x00\x00\x00\x00")
        chunks.extend(b"\xde\xad\xbe\xef" * 299)
    elif corrupt_mode != "missing_bin":
        chunks.extend(struct.pack("<II", len(bin_chunks), 0x004E4942))
        chunks.extend(bin_chunks)

    total_len = 12 + len(chunks)
    if corrupt_mode == "length_mismatch":
        total_len += 64

    header = struct.pack("<III", magic, version, total_len)
    out_path.write_bytes(header + bytes(chunks))
    return out_path


def validate_pilot_glb_file(path: str | Path, label: str = "pilot.glb") -> Dict[str, Any]:
    """
    Strictly validate a binary glTF 2.0 `.glb` artifact:
      - File exists, `1024 < size < 30_000_000`
      - Header `magic == 0x46546C67` (`b"glTF"`), `version == 2`, `total_len == len(body)`
      - Chunk 0 JSON (`0x4E4F534A`) parses cleanly with `meshes`, `nodes`, `accessors` non-empty
      - Chunk 1 BIN (`0x004E4942`) exists with `chunk1_len > 0` within file bounds
      - Every node has baked unit positive scale (`abs(s - 1.0) <= 1e-3`, `det > 0` on scale & matrix)
    """
    p = Path(path)
    assert p.is_file(), f"[AI-3D GLB] Missing file {label}: {p}"
    body = p.read_bytes()
    size = len(body)
    assert 1024 < size < 30_000_000, (
        f"[AI-3D GLB] {label} size {size} B outside valid range (1 KB, 30 MB)"
    )
    magic, version, total_len = struct.unpack_from("<III", body, 0)
    assert magic == 0x46546C67, f"[AI-3D GLB] {label} invalid magic 0x{magic:08x} (expected b'glTF')"
    assert version == 2, f"[AI-3D GLB] {label} expected glTF version 2, got {version}"
    assert total_len == size, (
        f"[AI-3D GLB] {label} header length {total_len} != actual file size {size}"
    )

    assert size >= 28, f"[AI-3D GLB] {label} truncated before chunk headers"
    chunk0_len, chunk0_type = struct.unpack_from("<II", body, 12)
    assert chunk0_type == 0x4E4F534A, (
        f"[AI-3D GLB] {label} chunk 0 must be JSON (0x4E4F534A), got 0x{chunk0_type:08x}"
    )
    chunk0_end = 20 + chunk0_len
    assert chunk0_end <= size, f"[AI-3D GLB] {label} JSON chunk overflows file bounds"
    try:
        gltf = json.loads(body[20:chunk0_end].decode("utf-8"))
    except Exception as exc:
        raise AssertionError(f"[AI-3D GLB] {label} JSON chunk invalid: {exc}") from exc

    assert isinstance(gltf, dict), f"[AI-3D GLB] {label} JSON root must be object"
    meshes = gltf.get("meshes") or []
    nodes = gltf.get("nodes") or []
    accessors = gltf.get("accessors") or []
    buffers = gltf.get("buffers") or []
    assert isinstance(meshes, list) and len(meshes) >= 1, f"[AI-3D GLB] {label} must contain >= 1 mesh"
    assert isinstance(nodes, list) and len(nodes) >= 1, f"[AI-3D GLB] {label} must contain >= 1 node"
    assert isinstance(accessors, list) and len(accessors) >= 1, (
        f"[AI-3D GLB] {label} must contain >= 1 accessor"
    )
    assert isinstance(buffers, list) and len(buffers) >= 1, (
        f"[AI-3D GLB] {label} must declare >= 1 buffer"
    )
    assert isinstance(buffers[0], dict), f"[AI-3D GLB] {label} buffers[0] must be an object"
    raw_buf0_len = buffers[0].get("byteLength", 0)
    assert isinstance(raw_buf0_len, int) and not isinstance(raw_buf0_len, bool) and raw_buf0_len > 0, (
        f"[AI-3D GLB] {label} buffers[0].byteLength must be a positive int (got {raw_buf0_len!r})"
    )
    buf0_len = raw_buf0_len

    has_position_prim = False
    for m_idx, m in enumerate(meshes):
        assert isinstance(m, dict), f"[AI-3D GLB] {label} meshes[{m_idx}] must be an object"
        prims = m.get("primitives")
        assert isinstance(prims, list) and len(prims) > 0, (
            f"[AI-3D GLB] {label} meshes[{m_idx}] must contain >= 1 primitive"
        )
        for p_idx, prim in enumerate(prims):
            assert isinstance(prim, dict), (
                f"[AI-3D GLB] {label} meshes[{m_idx}].primitives[{p_idx}] must be an object"
            )
            attrs = prim.get("attributes")
            assert isinstance(attrs, dict), (
                f"[AI-3D GLB] {label} meshes[{m_idx}].primitives[{p_idx}] missing attributes object"
            )
            if "POSITION" in attrs:
                pos_idx = attrs["POSITION"]
                assert (
                    isinstance(pos_idx, int)
                    and not isinstance(pos_idx, bool)
                    and 0 <= pos_idx < len(accessors)
                ), (
                    f"[AI-3D GLB] {label} meshes[{m_idx}].primitives[{p_idx}] invalid POSITION "
                    f"accessor index {pos_idx!r} (accessors={len(accessors)})"
                )
                has_position_prim = True
    assert has_position_prim, (
        f"[AI-3D GLB] {label} must contain >= 1 mesh primitive with a valid POSITION attribute"
    )

    assert chunk0_end + 8 <= size, f"[AI-3D GLB] {label} missing BIN chunk"
    chunk1_len, chunk1_type = struct.unpack_from("<II", body, chunk0_end)
    assert chunk1_type == 0x004E4942, (
        f"[AI-3D GLB] {label} chunk 1 must be BIN\\0 (0x004E4942), got 0x{chunk1_type:08x}"
    )
    chunk1_end = chunk0_end + 8 + chunk1_len
    assert chunk1_len > 0 and chunk1_end <= size, (
        f"[AI-3D GLB] {label} invalid BIN chunk length {chunk1_len}"
    )
    assert buf0_len <= chunk1_len, (
        f"[AI-3D GLB] {label} buffers[0].byteLength ({buf0_len}) exceeds BIN chunk length ({chunk1_len})"
    )
    assert chunk1_end == size, (
        f"[AI-3D GLB] {label} has {size - chunk1_end} trailing unparsed byte(s) after BIN chunk "
        f"(chunk1_end={chunk1_end}, size={size})"
    )

    buffer_views = gltf.get("bufferViews")
    assert isinstance(buffer_views, list) and len(buffer_views) >= 1, (
        f"[AI-3D GLB] {label} must declare >= 1 bufferView"
    )
    for bv_idx, bv in enumerate(buffer_views):
        assert isinstance(bv, dict), f"[AI-3D GLB] {label} bufferViews[{bv_idx}] must be an object"
        bv_buf = bv.get("buffer", 0)
        assert isinstance(bv_buf, int) and not isinstance(bv_buf, bool) and 0 <= bv_buf < len(buffers), (
            f"[AI-3D GLB] {label} bufferViews[{bv_idx}] invalid buffer index {bv_buf!r}"
        )
        bv_off = bv.get("byteOffset", 0)
        bv_len = bv.get("byteLength")
        assert isinstance(bv_off, int) and not isinstance(bv_off, bool) and bv_off >= 0, (
            f"[AI-3D GLB] {label} bufferViews[{bv_idx}] invalid byteOffset {bv_off!r}"
        )
        assert isinstance(bv_len, int) and not isinstance(bv_len, bool) and bv_len > 0, (
            f"[AI-3D GLB] {label} bufferViews[{bv_idx}] invalid byteLength {bv_len!r}"
        )
        if bv_buf == 0:
            assert bv_off + bv_len <= buf0_len, (
                f"[AI-3D GLB] {label} bufferViews[{bv_idx}] span "
                f"[{bv_off}, {bv_off + bv_len}) exceeds buffers[0].byteLength ({buf0_len})"
            )

    for idx, node in enumerate(nodes):
        if not isinstance(node, dict):
            raise AssertionError(f"[AI-3D GLB] {label} node[{idx}] is not an object")
        if "scale" in node:
            sc = node["scale"]
            assert isinstance(sc, list) and len(sc) == 3, (
                f"[AI-3D GLB] {label} node[{idx}] malformed scale={sc!r}"
            )
            det_s = float(sc[0]) * float(sc[1]) * float(sc[2])
            assert det_s > 0.0, (
                f"[AI-3D GLB] {label} node[{idx}] negative/zero scale determinant {det_s} (scale={sc})"
            )
            for axis_i, val in enumerate(sc):
                assert abs(float(val) - 1.0) <= 1e-3, (
                    f"[AI-3D GLB] {label} node[{idx}] unbaked scale[{axis_i}]={val} (expected ~1.0)"
                )
        if "translation" in node:
            tr = node["translation"]
            assert isinstance(tr, list) and len(tr) == 3, (
                f"[AI-3D GLB] {label} node[{idx}] malformed translation={tr!r}"
            )
            for axis_i, val in enumerate(tr):
                assert abs(float(val)) <= 1e-3, (
                    f"[AI-3D GLB] {label} node[{idx}] unbaked translation[{axis_i}]={val} (expected ~0.0)"
                )
        if "rotation" in node:
            rot = node["rotation"]
            assert isinstance(rot, list) and len(rot) == 4, (
                f"[AI-3D GLB] {label} node[{idx}] malformed rotation={rot!r}"
            )
            for axis_i in range(3):
                assert abs(float(rot[axis_i])) <= 1e-3, (
                    f"[AI-3D GLB] {label} node[{idx}] unbaked rotation[{axis_i}]={rot[axis_i]} (expected ~0.0)"
                )
            assert abs(abs(float(rot[3])) - 1.0) <= 1e-3, (
                f"[AI-3D GLB] {label} node[{idx}] unbaked rotation[3]={rot[3]} (expected ~±1.0)"
            )
        if "matrix" in node:
            mat = node["matrix"]
            assert isinstance(mat, list) and len(mat) == 16, (
                f"[AI-3D GLB] {label} node[{idx}] malformed matrix"
            )
            det_m = _mat4_upper3x3_det(mat)
            assert abs(det_m - 1.0) <= 1e-2, (
                f"[AI-3D GLB] {label} node[{idx}] non-unit/sheared/mirrored matrix determinant {det_m:.4f} (expected 1.0)"
            )
            cols = [
                (float(mat[col * 4]), float(mat[col * 4 + 1]), float(mat[col * 4 + 2]))
                for col in range(3)
            ]
            for col_i, cvec in enumerate(cols):
                col_len = math.sqrt(cvec[0] ** 2 + cvec[1] ** 2 + cvec[2] ** 2)
                assert abs(col_len - 1.0) <= 1e-2, (
                    f"[AI-3D GLB] {label} node[{idx}] unbaked matrix column {col_i} length={col_len}"
                )
            for ci in range(3):
                for cj in range(ci + 1, 3):
                    dot_ij = (
                        cols[ci][0] * cols[cj][0]
                        + cols[ci][1] * cols[cj][1]
                        + cols[ci][2] * cols[cj][2]
                    )
                    assert abs(dot_ij) <= 1e-2, (
                        f"[AI-3D GLB] {label} node[{idx}] non-orthogonal matrix columns ({ci},{cj}) dot={dot_ij:.4f}"
                    )
            for axis_i in range(3):
                assert abs(float(mat[12 + axis_i])) <= 1e-3, (
                    f"[AI-3D GLB] {label} node[{idx}] unbaked matrix translation[{axis_i}]={mat[12 + axis_i]}"
                )
            assert (
                abs(float(mat[3])) <= 1e-3
                and abs(float(mat[7])) <= 1e-3
                and abs(float(mat[11])) <= 1e-3
                and abs(float(mat[15]) - 1.0) <= 1e-3
            ), f"[AI-3D GLB] {label} node[{idx}] non-affine matrix bottom row"
            ident = (
                1.0, 0.0, 0.0, 0.0,
                0.0, 1.0, 0.0, 0.0,
                0.0, 0.0, 1.0, 0.0,
                0.0, 0.0, 0.0, 1.0,
            )
            assert all(
                math.isfinite(float(mat[k])) and abs(float(mat[k]) - ident[k]) <= 1e-2
                for k in range(16)
            ), f"[AI-3D GLB] {label} node[{idx}] unbaked non-identity matrix={mat!r} (expected 4x4 identity)"

    return {
        "path": str(p),
        "sizeBytes": size,
        "meshCount": len(meshes),
        "nodeCount": len(nodes),
        "accessorCount": len(accessors),
        "binBytes": chunk1_len,
    }


def validate_pilot_studio_png(path: str | Path, label: str = "pilot.png") -> Dict[str, Any]:
    """
    Strictly validate a 4-angle studio review sheet PNG:
      - Exists, `size > 20_000` B, Pillow `format == "PNG"`, `w >= 1000`, `h >= 1000`
      - Below top banner (`y >= 70`), every one of the 4 quadrants (TL, TR, BL, BR)
        is cropped strictly to its interior render viewport (insetting 10% left/right/bottom
        and 16% top to skip `stitch_2x2`'s outer pad, border, and top-left `"4. BACK 3/4"`
        title badge) and verified to have `>= 15` distinct quantized RGB colors and
        luminance dynamic range `>= 25`.
    """
    p = Path(path)
    assert p.is_file(), f"[AI-3D PNG] Missing studio sheet {label}: {p}"
    size = p.stat().st_size
    assert size > 20_000, f"[AI-3D PNG] {label} too small ({size} B <= 20,000 B)"
    with Image.open(p) as img:
        assert img.format == "PNG", f"[AI-3D PNG] {label} expected PNG, got {img.format!r}"
        w, h = img.size
        assert w >= 1000 and h >= 1000, (
            f"[AI-3D PNG] {label} expected >= 1000x1000, got {w}x{h}"
        )
        rgb = img.convert("RGB")
        y0 = min(70, h // 8)
        mid_x = w // 2
        mid_y = y0 + (h - y0) // 2
        raw_quadrants = {
            "TL_FRONT": (0, y0, mid_x, mid_y),
            "TR_3Q_FRONT": (mid_x, y0, w, mid_y),
            "BL_SIDE": (0, mid_y, mid_x, h),
            "BR_BACK_3Q": (mid_x, mid_y, w, h),
        }
        q_stats: Dict[str, Dict[str, Any]] = {}
        for q_name, (qx0, qy0, qx1, qy1) in raw_quadrants.items():
            qw = qx1 - qx0
            qh = qy1 - qy0
            box = (
                qx0 + int(qw * 0.10),
                qy0 + int(qh * 0.16),
                qx1 - int(qw * 0.10),
                qy1 - int(qh * 0.10),
            )
            crop = rgb.crop(box).resize((160, 160))
            raw = crop.tobytes()
            quant: Set[Tuple[int, int, int]] = set()
            lum_min = 255.0
            lum_max = 0.0
            for i in range(0, len(raw) - 2, 3):
                r, g, b = raw[i], raw[i + 1], raw[i + 2]
                quant.add((r >> 4, g >> 4, b >> 4))
                lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
                if lum < lum_min:
                    lum_min = lum
                if lum > lum_max:
                    lum_max = lum
            dyn_range = lum_max - lum_min
            q_stats[q_name] = {
                "distinctColors": len(quant),
                "lumRange": round(dyn_range, 2),
            }
            assert len(quant) >= 15, (
                f"[AI-3D PNG] {label} quadrant {q_name} interior viewport looks blank/flat "
                f"({len(quant)} quantized RGB colors < 15)"
            )
            assert dyn_range >= 25.0, (
                f"[AI-3D PNG] {label} quadrant {q_name} interior viewport luminance range too flat "
                f"({dyn_range:.1f} < 25.0)"
            )
    return {"path": str(p), "sizeBytes": size, "width": w, "height": h, "quadrants": q_stats}


def validate_pilot_ref_jpg(path: str | Path, label: str = "pilot_ref.jpg") -> Dict[str, Any]:
    p = Path(path)
    assert p.is_file(), f"[AI-3D REF] Missing studio macro ref {label}: {p}"
    raw = p.read_bytes()
    assert len(raw) > 100_000, f"[AI-3D REF] {label} unexpectedly small ({len(raw)} B)"
    assert raw[:3] == b"\xff\xd8\xff", f"[AI-3D REF] {label} missing JPEG magic FFD8FF"
    with Image.open(p) as img:
        assert img.format == "JPEG", f"[AI-3D REF] {label} expected JPEG format, got {img.format!r}"
        assert img.mode == "RGB", f"[AI-3D REF] {label} expected RGB mode, got {img.mode!r}"
        assert img.size == (1024, 1024), (
            f"[AI-3D REF] {label} expected 1024x1024, got {img.size}"
        )
        small = img.resize((160, 160)).tobytes()
        quant = {
            (small[i] >> 4, small[i + 1] >> 4, small[i + 2] >> 4)
            for i in range(0, len(small) - 2, 3)
        }
        assert len(quant) > 50, (
            f"[AI-3D REF] {label} image appears flat/blank ({len(quant)} quantized colors <= 50)"
        )
    return {"path": str(p), "sizeBytes": len(raw), "size": (1024, 1024), "distinctColors": len(quant)}


def is_ai3d_pilot_strict_mode() -> Tuple[bool, List[str]]:
    """
    Two-phase atomic state-aware gate trigger (zero `pytest.skip`):
      Returns `(strict, present_files)` where `strict` is True whenever
      `R8_REQUIRE_AI3D_PILOT=1` (or `true`/`yes`) OR ANY output file exists in
      `pilot_ai3d/{raw,norm,opt}` or `pilot_ai3d/pilot_*.png`.
    """
    env_req = os.environ.get("R8_REQUIRE_AI3D_PILOT", "").strip().lower() in ("1", "true", "yes")
    present: List[str] = []
    for p in PILOT_DELIVERABLES:
        if os.path.exists(p):
            present.append(p)
    for d in (PILOT_RAW_DIR, PILOT_NORM_DIR, PILOT_OPT_DIR):
        if os.path.isdir(d):
            for name in sorted(os.listdir(d)):
                if name.startswith("."):
                    continue
                full = os.path.join(d, name)
                if os.path.isfile(full) and full not in present:
                    present.append(full)
    if os.path.isdir(PILOT_DIR):
        for name in sorted(os.listdir(PILOT_DIR)):
            if name.startswith("pilot_") and name.endswith(".png"):
                full = os.path.join(PILOT_DIR, name)
                if os.path.isfile(full) and full not in present:
                    present.append(full)
    return (env_req or len(present) > 0), present


# ---------------------------------------------------------------------------
# HTTP `bundle.json` & Multi-Kit JSON Loaders
# ---------------------------------------------------------------------------

def fetch_rx93_diagram_bundle(base_url: str, force_gzip: bool = False) -> Dict[str, Any]:
    cache_key = f"{base_url}|gz={int(force_gzip)}"
    cached = _DIAGRAM_BUNDLE_CACHE.get(cache_key)
    if cached is not None:
        return cached
    req_hdrs = {"Accept-Encoding": "gzip"} if force_gzip else {"Accept-Encoding": "gzip, identity"}
    st, hdrs, raw = http_fetch(
        base_url,
        "/kits/rx93-nu-verka/diagrams/bundle.json",
        headers=req_hdrs,
        timeout=20.0,
    )
    assert st == 200, (
        f"[R8-F4 CONTRACT] Expected HTTP 200 for /kits/rx93-nu-verka/diagrams/bundle.json, got {st}"
    )
    decompressed = decompress_body(hdrs, raw)
    data = json.loads(decompressed.decode("utf-8"))
    assert isinstance(data, dict), "Expected JSON object in diagrams/bundle.json"
    result = {
        "status": st,
        "headers": hdrs,
        "rawBytes": raw,
        "decompressedBytes": decompressed,
        "data": data,
    }
    _DIAGRAM_BUNDLE_CACHE[cache_key] = result
    return result


def fetch_rx93_diagram_section(base_url: str, sec_num: int) -> Dict[str, Any]:
    st, hdrs, raw = http_fetch(
        base_url,
        f"/kits/rx93-nu-verka/diagrams/sec{sec_num:02d}.json",
        timeout=15.0,
    )
    assert st == 200, f"Expected HTTP 200 for sec{sec_num:02d}.json, got {st}"
    return json.loads(decompress_body(hdrs, raw).decode("utf-8"))


def fetch_kit_json_by_id(base_url: str, kit_id: str) -> Dict[str, Any]:
    key = (base_url, kit_id)
    cached = _OTHER_KIT_JSON_CACHE.get(key)
    if cached is not None:
        return cached
    st, hdrs, raw = http_fetch(base_url, f"/kits/{kit_id}/kit.json")
    assert st == 200, f"Expected HTTP 200 for /kits/{kit_id}/kit.json, got {st}"
    data = json.loads(decompress_body(hdrs, raw).decode("utf-8"))
    _OTHER_KIT_JSON_CACHE[key] = data
    return data


# ---------------------------------------------------------------------------
# Complete SVG Path `d` Command Parser & Scale/Translation-Invariant Anti-Cloning
# ---------------------------------------------------------------------------

_SVG_CMD_SET = set("MmLlHhVvCcSsQqTtAaZz")
_SVG_NUM_RE = re.compile(r"[-+]?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?")


def _sample_cubic(
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    p3: Tuple[float, float],
) -> List[Tuple[float, float]]:
    pts: List[Tuple[float, float]] = []
    for t in (0.25, 0.5, 0.75, 1.0):
        mt = 1.0 - t
        x = (mt**3) * p0[0] + 3 * (mt**2) * t * p1[0] + 3 * mt * (t**2) * p2[0] + (t**3) * p3[0]
        y = (mt**3) * p0[1] + 3 * (mt**2) * t * p1[1] + 3 * mt * (t**2) * p2[1] + (t**3) * p3[1]
        pts.append((x, y))
    return pts


def _sample_quad(
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    p2: Tuple[float, float],
) -> List[Tuple[float, float]]:
    pts: List[Tuple[float, float]] = []
    for t in (0.25, 0.5, 0.75, 1.0):
        mt = 1.0 - t
        x = (mt**2) * p0[0] + 2 * mt * t * p1[0] + (t**2) * p2[0]
        y = (mt**2) * p0[1] + 2 * mt * t * p1[1] + (t**2) * p2[1]
        pts.append((x, y))
    return pts


def _sample_svg_arc(
    cx: float,
    cy: float,
    rx_in: float,
    ry_in: float,
    x_rot_deg: float,
    large_arc: int,
    sweep: int,
    ex: float,
    ey: float,
    steps: int = 6,
) -> List[Tuple[float, float]]:
    """
    Proper W3C SVG 1.1 F.6.5/F.6.6 endpoint-to-center elliptical arc sampling.
    Handles degenerate zero radii as straight lines and scales radii when lambda > 1.
    """
    rx = abs(float(rx_in))
    ry = abs(float(ry_in))
    if rx < 1e-6 or ry < 1e-6 or (abs(cx - ex) < 1e-6 and abs(cy - ey) < 1e-6):
        return [(ex, ey)]

    phi = math.radians(float(x_rot_deg))
    cos_p = math.cos(phi)
    sin_p = math.sin(phi)
    dx2 = (cx - ex) * 0.5
    dy2 = (cy - ey) * 0.5
    x1p = cos_p * dx2 + sin_p * dy2
    y1p = -sin_p * dx2 + cos_p * dy2

    lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
    if lam > 1.0:
        s = math.sqrt(lam)
        rx *= s
        ry *= s

    sign = -1.0 if bool(large_arc) == bool(sweep) else 1.0
    rx2 = rx * rx
    ry2 = ry * ry
    x1p2 = x1p * x1p
    y1p2 = y1p * y1p
    num = max(0.0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2)
    den = max(1e-12, rx2 * y1p2 + ry2 * x1p2)
    coef = sign * math.sqrt(num / den)
    cxp = (coef * rx * y1p) / ry
    cyp = (-coef * ry * x1p) / rx

    arc_cx = cos_p * cxp - sin_p * cyp + (cx + ex) * 0.5
    arc_cy = sin_p * cxp + cos_p * cyp + (cy + ey) * 0.5

    def _vec_angle(ux: float, uy: float, vx: float, vy: float) -> float:
        dot = ux * vx + uy * vy
        mag = max(1e-12, math.hypot(ux, uy) * math.hypot(vx, vy))
        cos_a = max(-1.0, min(1.0, dot / mag))
        ang = math.acos(cos_a)
        return -ang if (ux * vy - uy * vx) < 0.0 else ang

    ux = (x1p - cxp) / rx
    uy = (y1p - cyp) / ry
    vx = (-x1p - cxp) / rx
    vy = (-y1p - cyp) / ry

    theta1 = _vec_angle(1.0, 0.0, ux, uy)
    d_theta = _vec_angle(ux, uy, vx, vy)
    if not bool(sweep) and d_theta > 0.0:
        d_theta -= 2.0 * math.pi
    elif bool(sweep) and d_theta < 0.0:
        d_theta += 2.0 * math.pi

    n = max(4, int(steps))
    out: List[Tuple[float, float]] = []
    for i in range(1, n + 1):
        t = theta1 + d_theta * (i / n)
        cos_t = math.cos(t)
        sin_t = math.sin(t)
        px = cos_p * rx * cos_t - sin_p * ry * sin_t + arc_cx
        py = sin_p * rx * cos_t + cos_p * ry * sin_t + arc_cy
        out.append((px, py))
    return out


def parse_svg_path_points(d: str) -> List[Tuple[float, float]]:
    """
    Full SVG `d` command parser supporting `M/m/L/l/H/h/V/v/C/c/S/s/Q/q/T/t/A/a/Z/z`,
    scientific notation, adjacent signs (`10-5`), adjacent decimals (`.5.5`), compact
    arc flags (`01`), and implicit repeated commands.
    """
    if not isinstance(d, str) or not d.strip():
        return []
    n = len(d)
    pos = 0
    cmd = ""
    cx, cy = 0.0, 0.0
    sx, sy = 0.0, 0.0
    last_ctrl: Optional[Tuple[float, float]] = None
    last_cmd = ""
    pts: List[Tuple[float, float]] = []

    def _skip_sep() -> None:
        nonlocal pos
        while pos < n and (d[pos].isspace() or d[pos] == ","):
            pos += 1

    def _read_num() -> Optional[float]:
        nonlocal pos
        _skip_sep()
        if pos >= n:
            return None
        m = _SVG_NUM_RE.match(d, pos)
        if not m:
            return None
        pos = m.end()
        return float(m.group(0))

    def _read_flag() -> Optional[int]:
        nonlocal pos
        _skip_sep()
        if pos < n and d[pos] in ("0", "1"):
            val = int(d[pos])
            pos += 1
            return val
        return None

    while True:
        _skip_sep()
        if pos >= n:
            break
        if d[pos] in _SVG_CMD_SET:
            cmd = d[pos]
            pos += 1
        elif not cmd:
            break

        if cmd in ("Z", "z"):
            cx, cy = sx, sy
            pts.append((cx, cy))
            last_ctrl = None
            last_cmd = cmd
            cmd = ""
            continue

        if cmd in ("M", "m"):
            x = _read_num()
            y = _read_num()
            if x is None or y is None:
                break
            if cmd == "m":
                cx += x
                cy += y
            else:
                cx, cy = x, y
            sx, sy = cx, cy
            pts.append((cx, cy))
            last_ctrl = None
            last_cmd = cmd
            cmd = "l" if cmd == "m" else "L"
            continue

        if cmd in ("L", "l"):
            x = _read_num()
            y = _read_num()
            if x is None or y is None:
                break
            if cmd == "l":
                cx += x
                cy += y
            else:
                cx, cy = x, y
            pts.append((cx, cy))
            last_ctrl = None
            last_cmd = cmd
            continue

        if cmd in ("H", "h"):
            x = _read_num()
            if x is None:
                break
            cx = (cx + x) if cmd == "h" else x
            pts.append((cx, cy))
            last_ctrl = None
            last_cmd = cmd
            continue

        if cmd in ("V", "v"):
            y = _read_num()
            if y is None:
                break
            cy = (cy + y) if cmd == "v" else y
            pts.append((cx, cy))
            last_ctrl = None
            last_cmd = cmd
            continue

        if cmd in ("C", "c"):
            vals = [_read_num() for _ in range(6)]
            if any(v is None for v in vals):
                break
            x1, y1, x2, y2, x, y = [float(v) for v in vals]  # type: ignore[arg-type]
            if cmd == "c":
                x1, y1 = cx + x1, cy + y1
                x2, y2 = cx + x2, cy + y2
                x, y = cx + x, cy + y
            pts.extend(_sample_cubic((cx, cy), (x1, y1), (x2, y2), (x, y)))
            last_ctrl = (x2, y2)
            cx, cy = x, y
            last_cmd = cmd
            continue

        if cmd in ("S", "s"):
            vals = [_read_num() for _ in range(4)]
            if any(v is None for v in vals):
                break
            x2, y2, x, y = [float(v) for v in vals]  # type: ignore[arg-type]
            if cmd == "s":
                x2, y2 = cx + x2, cy + y2
                x, y = cx + x, cy + y
            if last_cmd in ("C", "c", "S", "s") and last_ctrl is not None:
                x1 = 2.0 * cx - last_ctrl[0]
                y1 = 2.0 * cy - last_ctrl[1]
            else:
                x1, y1 = cx, cy
            pts.extend(_sample_cubic((cx, cy), (x1, y1), (x2, y2), (x, y)))
            last_ctrl = (x2, y2)
            cx, cy = x, y
            last_cmd = cmd
            continue

        if cmd in ("Q", "q"):
            vals = [_read_num() for _ in range(4)]
            if any(v is None for v in vals):
                break
            x1, y1, x, y = [float(v) for v in vals]  # type: ignore[arg-type]
            if cmd == "q":
                x1, y1 = cx + x1, cy + y1
                x, y = cx + x, cy + y
            pts.extend(_sample_quad((cx, cy), (x1, y1), (x, y)))
            last_ctrl = (x1, y1)
            cx, cy = x, y
            last_cmd = cmd
            continue

        if cmd in ("T", "t"):
            x = _read_num()
            y = _read_num()
            if x is None or y is None:
                break
            if cmd == "t":
                x, y = cx + x, cy + y
            if last_cmd in ("Q", "q", "T", "t") and last_ctrl is not None:
                x1 = 2.0 * cx - last_ctrl[0]
                y1 = 2.0 * cy - last_ctrl[1]
            else:
                x1, y1 = cx, cy
            pts.extend(_sample_quad((cx, cy), (x1, y1), (x, y)))
            last_ctrl = (x1, y1)
            cx, cy = x, y
            last_cmd = cmd
            continue

        if cmd in ("A", "a"):
            rx = _read_num()
            ry = _read_num()
            rot = _read_num()
            fa = _read_flag()
            fs = _read_flag()
            x = _read_num()
            y = _read_num()
            if None in (rx, ry, rot, fa, fs, x, y):
                break
            ex, ey = (cx + float(x), cy + float(y)) if cmd == "a" else (float(x), float(y))  # type: ignore[arg-type]
            pts.extend(
                _sample_svg_arc(
                    cx,
                    cy,
                    float(rx),  # type: ignore[arg-type]
                    float(ry),  # type: ignore[arg-type]
                    float(rot),  # type: ignore[arg-type]
                    int(fa),  # type: ignore[arg-type]
                    int(fs),  # type: ignore[arg-type]
                    ex,
                    ey,
                    steps=6,
                )
            )
            cx, cy = ex, ey
            last_ctrl = None
            last_cmd = cmd
            continue

        break

    return pts


def parse_svg_polygon_points(points_attr: str) -> List[Tuple[float, float]]:
    nums = [float(m.group(0)) for m in _SVG_NUM_RE.finditer(points_attr or "")]
    return [(nums[i], nums[i + 1]) for i in range(0, len(nums) - 1, 2)]


def compute_points_bbox(pts: Sequence[Tuple[float, float]]) -> Tuple[float, float, float, float]:
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def normalize_points_fingerprint(
    pts: Sequence[Tuple[float, float]], grid: float = 0.05
) -> Optional[Tuple[Any, ...]]:
    if len(pts) < 3:
        return None
    min_x, min_y, max_x, max_y = compute_points_bbox(pts)
    w = max_x - min_x
    h = max_y - min_y
    scale = max(w, h, 1e-6)
    if scale <= 1e-4:
        return None
    aspect = round((w / max(h, 1e-6)) + 1e-9, 1)
    bins = max(1, int(round(1.0 / max(float(grid), 1e-3))))
    q_pts = tuple(
        sorted(
            {
                (
                    int(math.floor(((x - min_x) / scale) * bins + 1e-9)),
                    int(math.floor(((y - min_y) / scale) * bins + 1e-9)),
                )
                for x, y in pts
            }
        )
    )
    return (aspect, q_pts)


def compute_part_silhouettes(part_obj: Dict[str, Any]) -> Dict[str, Any]:
    """
    Compute BOTH full multi-layer silhouette fingerprint `full_fp` (strictly over `t == 'p'`
    polygon planes — NEVER counting `t == 'l'` seams) and layer-count-agnostic primary outer
    shape fingerprint `shape_fp` (translation + uniform-scale invariant, preserving aspect ratio
    and L/R asymmetry).
    """
    layers = part_obj.get("layers") or []
    p_layer_pts: List[List[Tuple[float, float]]] = []
    p_layer_paths: List[str] = []
    all_p_pts: List[Tuple[float, float]] = []
    for lyr in layers:
        if not isinstance(lyr, dict):
            continue
        if lyr.get("t") == "p":
            d_str = str(lyr.get("d") or "")
            pts = parse_svg_path_points(d_str)
            if len(pts) >= 3:
                p_layer_pts.append(pts)
                p_layer_paths.append(d_str)
                all_p_pts.extend(pts)

    assert all_p_pts, f"Part {part_obj.get('code')!r} has zero valid polygon (t='p') layers"
    min_x, min_y, max_x, max_y = compute_points_bbox(all_p_pts)
    w = max_x - min_x
    h = max_y - min_y
    scale = max(w, h, 1e-6)
    aspect = round((w / max(h, 1e-6)) + 1e-9, 1)

    per_layer_sigs: List[Tuple[Tuple[int, int], ...]] = []
    primary_pts = p_layer_pts[0]
    primary_area = -1.0
    for pts in p_layer_pts:
        lminx, lminy, lmaxx, lmaxy = compute_points_bbox(pts)
        l_area = (lmaxx - lminx) * (lmaxy - lminy)
        if l_area > primary_area:
            primary_area = l_area
            primary_pts = pts
        q = tuple(
            sorted(
                {
                    (
                        int(math.floor(((x - min_x) / scale) * 10.0 + 1e-9)),
                        int(math.floor(((y - min_y) / scale) * 10.0 + 1e-9)),
                    )
                    for x, y in pts
                }
            )
        )
        per_layer_sigs.append(q)

    full_fp = (aspect, len(per_layer_sigs), tuple(sorted(per_layer_sigs)))
    shape_fp = normalize_points_fingerprint(primary_pts, grid=0.05)
    assert shape_fp is not None, f"Failed to normalize primary silhouette for {part_obj.get('code')!r}"
    return {
        "code": str(part_obj.get("code") or ""),
        "full_fp": full_fp,
        "shape_fp": shape_fp,
        "bbox": (min_x, min_y, max_x, max_y),
        "width": w,
        "height": h,
        "area": w * h,
        "p_layer_paths": p_layer_paths,
        "layer_count": len(layers),
    }


def _canonicalize_svg_d_for_match(d: str) -> str:
    return re.sub(r"[\s,]+", " ", (d or "").strip())


def audit_bundle_step_cad_richness(
    step_def: Dict[str, Any], kit_step_obj: Dict[str, Any]
) -> Dict[str, Any]:
    """
    Validate a single step entry in `bundle.json` against `kit.json` and Round 8 Binding Contract §1:
      - Exact 1-to-1 part bijection, runner & qty parity
      - Every part has `layers.length >= 2` with >= 1 finite `t="p"` polygon (`>= 3` verts,
        non-zero area `w > 1.5 and h > 1.5`) + >= 1 secondary detail layer (`top`/`side`/`h`/`l`)
      - All coordinates finite and within canvas `[0, 680] x [24, 270]`
      - Pure 0-part combines have `parts == []`, `len(hosts) >= 2` (supporting BOTH multi-layer
        `hosts[].layers` and flat `hosts[].d`), `len(arrows) >= 1`
    """
    sid = str(kit_step_obj["step"])
    assert str(step_def.get("step")) == sid, f"Step key mismatch: {step_def.get('step')!r} != {sid!r}"
    kit_parts = kit_step_obj.get("parts") or []
    bundle_parts = step_def.get("parts") or []
    assert isinstance(bundle_parts, list)

    expected_map: Dict[str, Tuple[str, str, int]] = {}
    for r_code, p_id, qty in kit_parts:
        code = f"{r_code}({p_id})"
        expected_map[code] = (str(r_code), str(p_id), int(qty))

    got_codes = [str(p.get("code") or "") for p in bundle_parts]
    assert len(got_codes) == len(set(got_codes)), (
        f"[R8 BIJECTION] Duplicate part code(s) in bundle.json step {sid}: {got_codes}"
    )
    assert set(got_codes) == set(expected_map.keys()), (
        f"[R8 BIJECTION] Step {sid} part mismatch: "
        f"missing={sorted(set(expected_map) - set(got_codes))}, "
        f"phantom={sorted(set(got_codes) - set(expected_map))}"
    )

    silhouettes: Dict[str, Dict[str, Any]] = {}
    if len(kit_parts) == 0:
        hosts = step_def.get("hosts") or []
        arrows = step_def.get("arrows") or []
        assert len(hosts) >= 2, f"[R8 COMBINE] Pure combine step {sid} must have >= 2 hosts, got {len(hosts)}"
        for h_idx, h_obj in enumerate(hosts):
            assert isinstance(h_obj, dict), f"[R8 COMBINE] Step {sid} host[{h_idx}] must be an object"
            h_layers = h_obj.get("layers")
            if isinstance(h_layers, list) and len(h_layers) > 0:
                has_valid_poly = False
                for hl_idx, h_lyr in enumerate(h_layers):
                    assert isinstance(h_lyr, dict), (
                        f"[R8 COMBINE] Step {sid} host[{h_idx}].layers[{hl_idx}] must be an object"
                    )
                    hl_pts = parse_svg_path_points(str(h_lyr.get("d") or ""))
                    for x, y in hl_pts:
                        assert math.isfinite(x) and math.isfinite(y), (
                            f"[R8 COMBINE] Step {sid} host[{h_idx}].layers[{hl_idx}] non-finite coord"
                        )
                    if str(h_lyr.get("t") or "p").lower() != "l" and len(hl_pts) >= 3:
                        xs = [pt[0] for pt in hl_pts]
                        ys = [pt[1] for pt in hl_pts]
                        if (max(xs) - min(xs)) > 1.5 and (max(ys) - min(ys)) > 1.5:
                            has_valid_poly = True
                assert has_valid_poly, (
                    f"[R8 COMBINE] Step {sid} multi-layer host[{h_idx}] lacks non-'l' polygon layer "
                    f"with >= 3 vertices and non-degenerate bbox (> 1.5x1.5)"
                )
            else:
                assert str(h_obj.get("t") or "p").lower() != "l", (
                    f"[R8 COMBINE] Step {sid} flat host[{h_idx}] must be a non-'l' polygon layer"
                )
                h_pts = parse_svg_path_points(str(h_obj.get("d") or ""))
                for x, y in h_pts:
                    assert math.isfinite(x) and math.isfinite(y), (
                        f"[R8 COMBINE] Step {sid} host[{h_idx}] non-finite coord"
                    )
                assert len(h_pts) >= 3, f"[R8 COMBINE] Step {sid} host[{h_idx}] lacks >= 3 vertices"
                xs = [pt[0] for pt in h_pts]
                ys = [pt[1] for pt in h_pts]
                assert (max(xs) - min(xs)) > 1.5 and (max(ys) - min(ys)) > 1.5, (
                    f"[R8 COMBINE] Step {sid} flat host[{h_idx}] has degenerate bbox "
                    f"({max(xs) - min(xs):.2f}x{max(ys) - min(ys):.2f}, expected > 1.5x1.5)"
                )
        assert len(arrows) >= 1, f"[R8 COMBINE] Pure combine step {sid} must have >= 1 docking arrow"
    else:
        for p in bundle_parts:
            code = str(p["code"])
            exp_r, exp_pid, exp_qty = expected_map[code]
            assert str(p.get("runner")) == exp_r, f"Step {sid} {code} runner mismatch"
            assert str(p.get("part")) == exp_pid, f"Step {sid} {code} part mismatch"
            assert int(p.get("qty", 0)) == exp_qty, f"Step {sid} {code} qty mismatch"

            layers = p.get("layers") or []
            assert isinstance(layers, list) and len(layers) >= 2, (
                f"[R8 CAD RICHNESS] Step {sid} part {code} must have layers.length >= 2, got {len(layers)}"
            )
            p_layers = [lyr for lyr in layers if isinstance(lyr, dict) and lyr.get("t") == "p"]
            assert len(p_layers) >= 1, f"[R8 CAD RICHNESS] Step {sid} part {code} missing t='p' layer"

            has_secondary = len(p_layers) >= 2 or any(
                isinstance(lyr, dict)
                and (
                    lyr.get("t") in ("h", "l")
                    or lyr.get("shade") in ("top", "side", "recess", "seam", "accent", "clear")
                )
                for lyr in layers
            )
            assert has_secondary, (
                f"[R8 CAD RICHNESS] Step {sid} part {code} lacks secondary isometric/recess/seam detail layer"
            )

            for l_idx, lyr in enumerate(layers):
                pts = parse_svg_path_points(str(lyr.get("d") or ""))
                assert len(pts) >= 2, f"Step {sid} {code} layer[{l_idx}] has < 2 points"
                for x, y in pts:
                    assert math.isfinite(x) and math.isfinite(y), (
                        f"Step {sid} {code} layer[{l_idx}] non-finite coord ({x}, {y})"
                    )
                    assert -10.0 <= x <= 690.0 and 0.0 <= y <= 275.0, (
                        f"Step {sid} {code} layer[{l_idx}] coord ({x:.1f}, {y:.1f}) outside 680x270 canvas"
                    )
            sil = compute_part_silhouettes(p)
            assert sil["width"] > 1.5 and sil["height"] > 1.5, (
                f"Step {sid} {code} degenerate bbox {sil['width']:.2f}x{sil['height']:.2f}"
            )
            silhouettes[code] = sil

    unique_full = len({s["full_fp"] for s in silhouettes.values()})
    unique_shape = len({s["shape_fp"] for s in silhouettes.values()})
    return {
        "step": sid,
        "partCount": len(bundle_parts),
        "silhouettes": silhouettes,
        "uniqueFullCount": unique_full,
        "uniqueShapeCount": unique_shape,
    }


# ---------------------------------------------------------------------------
# Live Browser Helpers (Non-RX93 Safe Readiness, Isolated Contexts, Overlap, Modals)
# ---------------------------------------------------------------------------

def wait_any_kit_workshop_ready(
    page: Page, expected_kit_id: Optional[str] = None, timeout: int = 35000
) -> None:
    """
    Kit-agnostic readiness wait safe for BOTH 3D-capable kits (`rx93-nu-verka`) AND
    `2d-only` non-RX93 kits (`modelUrl: null` whose default tab is `Sách 2D`).
    """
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

            const tab2d = document.querySelector('[data-tab="2d"], [data-main-tab="manual2d"]');
            if (!isVis(tab2d)) return false;

            const canvas = document.getElementById('webglCanvas');
            const fallback = document.querySelector('#webglFallback, .webgl-fallback-card, #btnRetryWebGL');
            const tab2dPanel = document.querySelector('#tab-2d, [data-panel="manual2d"]');
            const sheetReady = Boolean(
                isVis(tab2dPanel)
                && document.querySelectorAll('article.pdf-sheet[data-step-id], .pdf-sheet').length >= 1
            );
            const canvasReady = Boolean(canvas && canvas.width > 0 && canvas.height > 0);
            const fallbackReady = Boolean(fallback && isVis(fallback));
            return canvasReady || fallbackReady || sheetReady;
        }""",
        arg=expected_kit_id,
        timeout=timeout,
    )


def switch_kit_any_via_switcher(page: Page, kit_id: str) -> None:
    """Switch active kit via `#kitSwitcherSelect` / `#kitSwitcher` safely for both 3D & 2D-only kits."""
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
    wait_any_kit_workshop_ready(page, expected_kit_id=kit_id)
    assert f"/kit/{kit_id}" in page.url, (
        f"Expected URL to contain '/kit/{kit_id}' after switching kit, got {page.url!r}"
    )


@contextlib.contextmanager
def open_isolated_context(
    webgl_browser: Browser,
    *,
    viewport: Optional[Dict[str, int]] = None,
    route_pattern: Optional[str] = None,
    route_handler: Optional[Callable[[Any], None]] = None,
) -> Generator[Tuple[BrowserContext, Page, List[str], List[str]], None, None]:
    """
    Create a fresh isolated BrowserContext with offline Google Fonts stubs and optional
    custom `ctx.route(...)`, guaranteeing `ctx.close()` in `finally:` so shared session
    holders are NEVER polluted.
    """
    vp = viewport or {"width": 1440, "height": 900}
    ctx = webgl_browser.new_context(viewport=vp, reduced_motion="reduce")
    ctx.set_default_timeout(35000)
    ctx.set_default_navigation_timeout(45000)
    ctx.route(
        "https://fonts.googleapis.com/**",
        lambda r: r.fulfill(status=200, content_type="text/css", body=""),
    )
    ctx.route(
        "https://fonts.gstatic.com/**",
        lambda r: r.fulfill(status=204, body=""),
    )
    if route_pattern and route_handler:
        ctx.route(route_pattern, route_handler)
    iso_page = ctx.new_page()
    console_errors: List[str] = []
    page_errors: List[str] = []
    iso_page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
    iso_page.on("pageerror", lambda err: page_errors.append(str(err)))
    try:
        yield ctx, iso_page, console_errors, page_errors
    finally:
        ctx.close()


SVG_ZOOM_MODAL_SVG_SEL = '#svg2DZoomBody svg, #svg2DZoomModal svg[viewBox="0 0 680 270"]'


def open_svg_2d_zoom_modal(page: Page, step_id: str) -> Locator:
    """Open `#svg2DZoomModal` from `step_id` in `Sách 2D` and wait for its diagram `<svg>` to render."""
    sheet = open_step_in_2d_manual(page, step_id)
    box = sheet.locator(".diagram-2d-box").first
    expect(box).to_be_visible()
    box.scroll_into_view_if_needed()
    box.click()
    modal = require_contract_selector(page, "#svg2DZoomModal", "R6-F11/R8 #svg2DZoomModal").first
    expect(modal).to_be_visible()
    page.wait_for_function(
        """(sel) => {
            const svg = document.querySelector(sel);
            if (!svg) return false;
            const r = svg.getBoundingClientRect();
            return r.width > 120 && r.height > 60;
        }""",
        arg=SVG_ZOOM_MODAL_SVG_SEL,
        timeout=15000,
    )
    wait_raf_frames(page, 2)
    return modal


def collect_r8_2d_svg_semantic_overlaps(
    page: Page,
    svg_selector: str,
    max_area_px2: float = 0.5,
) -> Dict[str, Any]:
    """
    Algorithm (d): Measure pill/text-only `getBoundingClientRect()` pairwise overlaps across
    `g.bp-callout, g.bp-bay-header, g.bp-module-tag, g.svg-decal-callout` (strictly measuring
    `<rect>` + `<text>` + `<circle r >= 4.5>` fallback; NEVER leader `<line>`/`<polyline>`/
    `<path>`/`<circle r <= 3.5>`) AND canvas containment inside parent `<svg>` (`±2.0 px`).
    """
    raw = page.evaluate(
        """([sel, tol]) => {
            const svg = document.querySelector(sel);
            if (!svg) return { exists: false };
            const svgRect = svg.getBoundingClientRect();
            if (svgRect.width <= 1 || svgRect.height <= 1) {
                return { exists: true, visible: false, groupCount: 0, groups: [], containmentViolations: [] };
            }
            const nodes = Array.from(
                svg.querySelectorAll(
                    'g.bp-callout, g.bp-bay-header, g.bp-module-tag, g.svg-decal-callout, g.bp-sym-pe, g.bp-sym-mirror, g.bp-sym-fit'
                )
            );
            const groups = [];
            const containmentViolations = [];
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
                    const bigCircles = Array.from(g.querySelectorAll('circle')).filter(c => {
                        const rad = parseFloat(c.getAttribute('r') || '0');
                        return Number.isFinite(rad) && rad >= 4.5;
                    });
                    pillEls.push(...bigCircles);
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
                if (!Number.isFinite(left) || right <= left || bottom <= top) return;
                const cls = String(g.getAttribute('class') || '');
                const code = (g.getAttribute('data-part-code') || g.getAttribute('data-decal-ids') || '').trim();
                const txt = (g.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 32);
                const label = `${cls.split(' ')[0] || 'g'}[${code || txt || idx}]`;
                const box = {
                    idx,
                    label,
                    cls,
                    code,
                    left,
                    top,
                    right,
                    bottom,
                    width: right - left,
                    height: bottom - top,
                };
                groups.push(box);
                if (
                    left < svgRect.left - 2.0
                    || top < svgRect.top - 2.0
                    || right > svgRect.right + 2.0
                    || bottom > svgRect.bottom + 2.0
                ) {
                    containmentViolations.push({
                        label,
                        box: { left: Math.round(left), top: Math.round(top), right: Math.round(right), bottom: Math.round(bottom) },
                        svg: { left: Math.round(svgRect.left), top: Math.round(svgRect.top), right: Math.round(svgRect.right), bottom: Math.round(svgRect.bottom) },
                    });
                }
            });
            // Track ancestor-descendant index pairs so nested semantic groups are never self-flagged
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
                visible: true,
                groupCount: groups.length,
                groups,
                ancestorPairs,
                containmentViolations,
            };
        }""",
        [svg_selector, float(max_area_px2)],
    )
    assert raw.get("exists") is True, f"SVG not found for overlap check: {svg_selector!r}"
    assert raw.get("visible") is True, f"SVG not visible for overlap check: {svg_selector!r}"
    groups = raw["groups"]
    skip_pairs: Set[Tuple[int, int]] = {(int(a), int(b)) for a, b in raw.get("ancestorPairs") or []}
    overlaps: List[Dict[str, Any]] = []
    max_area = 0.0
    for i in range(len(groups)):
        for j in range(i + 1, len(groups)):
            gi, gj = groups[i], groups[j]
            pair_key = (min(gi["idx"], gj["idx"]), max(gi["idx"], gj["idx"]))
            if pair_key in skip_pairs:
                continue
            area = compute_rect_overlap_area(gi, gj)
            if area > max_area:
                max_area = area
            if area > max_area_px2:
                overlaps.append(
                    {
                        "a": gi["label"],
                        "b": gj["label"],
                        "area_px2": round(area, 2),
                    }
                )
    return {
        "groupCount": len(groups),
        "overlaps": overlaps,
        "maxAreaPx2": round(max_area, 2),
        "containmentViolations": raw["containmentViolations"],
    }


def inspect_r8_rendered_2d_svg(
    page: Page,
    step_id: str,
    *,
    auto_open: bool = True,
    svg_selector: Optional[str] = None,
    check_overlaps: bool = True,
) -> Dict[str, Any]:
    """
    Comprehensive Round 8 live DOM SVG inspector:
      - XML well-formedness (`ET.fromstring`) + zero `NaN`/`Infinity`/`undefined`/`[object Object]`
      - Exact `viewBox`, `rx <= 6`, `--bp-*` tokens, zero forbidden light hexes on chrome rects
      - Zero legacy `KẾT QUẢ` `.bp-target-backdrop` & zero legacy blank-rectangle signatures
      - Artwork vector primitive counts, DOM path strings, mating arrows & `◆` diamonds
      - Exact `g.bp-callout[data-part-code]` codes & `.svg-decal-callout` metadata + anchor pins
      - Algorithm (d) pill/text-only Chromium overlap & canvas containment checks
    """
    sel = svg_selector or f"#pdf2d-step-{step_id} .diagram-2d-box svg"
    if auto_open and svg_selector is None:
        get_2d_step_svg(page, step_id)

    info = page.evaluate(
        """(svgSel) => {
            const svg = document.querySelector(svgSel);
            if (!svg) return { exists: false };
            const rawXml = svg.outerHTML || '';
            const viewBox = (svg.getAttribute('viewBox') || '').trim();
            const callouts = Array.from(svg.querySelectorAll('g.bp-callout'));
            const codes = [];
            const missingAttrIndices = [];
            callouts.forEach((g, idx) => {
                const c = (g.getAttribute('data-part-code') || '').trim();
                if (!c) missingAttrIndices.push(idx);
                codes.push(c);
            });

            const maxRx = Array.from(svg.querySelectorAll('rect')).reduce((acc, el) => {
                const v = parseFloat(el.getAttribute('rx') || '0');
                return Number.isFinite(v) ? Math.max(acc, v) : acc;
            }, 0);

            const chromeRectFills = Array.from(svg.querySelectorAll('rect'))
                .filter(el => !el.closest('defs'))
                .map(el => (el.getAttribute('fill') || '').trim().toLowerCase())
                .filter(Boolean);

            const isChromeOrLabel = (el) => Boolean(
                el.closest('defs')
                || el.closest('.bp-crosshairs')
                || el.closest('g.bp-callout')
                || el.closest('g.bp-bay-header')
                || el.closest('g.bp-module-tag')
                || el.closest('.svg-decal-callout')
            );

            const artworkPaths = [];
            const filledArtworkPaths = [];
            let artworkPrimitiveCount = 0;
            const primEls = Array.from(svg.querySelectorAll('path, polygon, polyline, line, rect, circle, ellipse'));
            for (const el of primEls) {
                if (isChromeOrLabel(el)) continue;
                const tag = el.tagName.toLowerCase();
                if (tag === 'rect') {
                    const y = parseFloat(el.getAttribute('y') || '0');
                    const w = parseFloat(el.getAttribute('width') || '0');
                    const h = parseFloat(el.getAttribute('height') || '0');
                    // Skip full-canvas backdrop and top title bar strip
                    if (w >= 650 && h >= 240) continue;
                    if (y < 36 && h <= 36 && w >= 400) continue;
                }
                artworkPrimitiveCount++;
                const fill = (el.getAttribute('fill') || '').trim().toLowerCase();
                if (tag === 'path') {
                    const d = (el.getAttribute('d') || '').trim();
                    if (d) {
                        artworkPaths.push(d);
                        if (fill && fill !== 'none') filledArtworkPaths.push(d);
                    }
                } else if (tag === 'polygon') {
                    const pts = (el.getAttribute('points') || '').trim();
                    if (pts && fill && fill !== 'none') {
                        filledArtworkPaths.push('POLY:' + pts);
                    }
                }
            }

            const markerArrowCount = svg.querySelectorAll('[marker-end]').length;
            const fullText = (svg.textContent || '').trim();
            const isGeometricDiamondPoly = (polyEl) => {
                const rawPts = (polyEl.getAttribute('points') || '').trim();
                const nums = (rawPts.match(/[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?/g) || []).map(Number);
                if (nums.length !== 8 || nums.some(v => !Number.isFinite(v))) return false;
                const [x0, y0, x1, y1, x2, y2, x3, y3] = nums;
                const centerMatch = Math.abs((x0 + x2) - (x1 + x3)) <= 3.0 && Math.abs((y0 + y2) - (y1 + y3)) <= 3.0;
                if (!centerMatch) return false;
                const dx13 = Math.abs(x1 - x3);
                const dy20 = Math.abs(y2 - y0);
                if (
                    Math.abs(x0 - x2) <= 1.5
                    && Math.abs(y1 - y3) <= 1.5
                    && dx13 >= 4.0 && dx13 <= 26.0
                    && dy20 >= 4.0 && dy20 <= 26.0
                    && Math.abs(dx13 - dy20) <= 3.0
                ) {
                    return true;
                }
                const dx20 = Math.abs(x2 - x0);
                const dy13 = Math.abs(y1 - y3);
                return (
                    Math.abs(y0 - y2) <= 1.5
                    && Math.abs(x1 - x3) <= 1.5
                    && dx20 >= 4.0 && dx20 <= 26.0
                    && dy13 >= 4.0 && dy13 <= 26.0
                    && Math.abs(dx20 - dy13) <= 3.0
                );
            };
            const hasDiamond = /◆/.test(fullText)
                || Array.from(svg.querySelectorAll('polygon, rect')).some(el => {
                    if (el.closest('defs')) return false;
                    const tf = (el.getAttribute('transform') || '').toLowerCase();
                    if (tf.includes('rotate(45')) return true;
                    return el.tagName.toLowerCase() === 'polygon' && isGeometricDiamondPoly(el);
                });

            const decalGroups = Array.from(svg.querySelectorAll('.svg-decal-callout')).map(g => {
                const ids = (g.getAttribute('data-decal-ids') || '').trim();
                const cls = String(g.getAttribute('class') || '');
                const txt = (g.textContent || '').replace(/\\s+/g, ' ').trim();
                const circles = Array.from(g.querySelectorAll('circle')).map(c => ({
                    cx: parseFloat(c.getAttribute('cx') || 'NaN'),
                    cy: parseFloat(c.getAttribute('cy') || 'NaN'),
                    r: parseFloat(c.getAttribute('r') || 'NaN'),
                })).filter(c => Number.isFinite(c.cx) && Number.isFinite(c.cy));
                const lines = Array.from(g.querySelectorAll('line')).map(l => ({
                    x1: parseFloat(l.getAttribute('x1') || 'NaN'),
                    y1: parseFloat(l.getAttribute('y1') || 'NaN'),
                    x2: parseFloat(l.getAttribute('x2') || 'NaN'),
                    y2: parseFloat(l.getAttribute('y2') || 'NaN'),
                })).filter(l => Number.isFinite(l.x2) && Number.isFinite(l.y2));
                const polylines = Array.from(g.querySelectorAll('polyline')).map(p => (p.getAttribute('points') || '').trim()).filter(Boolean);
                return { ids, cls, text: txt, circles, lines, polylines };
            });

            const bay2Shapes = primEls.filter(el => {
                if (isChromeOrLabel(el)) return false;
                const tag = el.tagName.toLowerCase();
                if (tag === 'rect') {
                    const w = parseFloat(el.getAttribute('width') || '0');
                    const h = parseFloat(el.getAttribute('height') || '0');
                    if (w >= 650 && h >= 240) return false;
                }
                try {
                    const bb = el.getBBox();
                    return bb.width > 1 && bb.height > 1 && bb.x >= 215 && (bb.x + bb.width) <= 470 && bb.y >= 40;
                } catch (_) {
                    return false;
                }
            }).length;

            const bay2Arrows = Array.from(svg.querySelectorAll('[marker-end]')).filter(el => {
                try {
                    const bb = el.getBBox();
                    return (bb.x + bb.width * 0.5) >= 210 && (bb.x + bb.width * 0.5) <= 475;
                } catch (_) {
                    return false;
                }
            }).length;

            return {
                exists: true,
                viewBox,
                rawXml,
                rawXmlLower: rawXml.toLowerCase(),
                calloutCount: callouts.length,
                codes,
                missingAttrIndices,
                maxRx,
                chromeRectFills,
                hasBpVars: rawXml.includes('var(--bp-'),
                hasCrosshairs: svg.querySelectorAll('.bp-crosshairs').length > 0,
                legacyTargetBackdropCount: svg.querySelectorAll('.bp-target-backdrop').length,
                artworkPrimitiveCount,
                artworkPaths,
                filledArtworkPaths,
                markerArrowCount,
                hasDiamond,
                fullText,
                decalGroups,
                decalCalloutCount: decalGroups.length,
                bay2Shapes,
                bay2Arrows,
            };
        }""",
        sel,
    )
    assert info.get("exists") is True, f"Rendered SVG missing for selector {sel!r}"
    assert info["missingAttrIndices"] == [], (
        f"g.bp-callout missing data-part-code on {step_id}: {info['missingAttrIndices']}"
    )

    # Validate XML well-formedness in Python
    ET.fromstring(info["rawXml"])
    for bad_tok in ("NaN", "Infinity", "undefined", "[object Object]"):
        assert bad_tok not in info["rawXml"], (
            f"[R8 XML HYGIENE] Found forbidden token {bad_tok!r} in SVG for {step_id}"
        )

    # Distinct normalized filled DOM silhouettes
    dom_fps: Set[Tuple[Any, ...]] = set()
    for entry in info["filledArtworkPaths"]:
        if entry.startswith("POLY:"):
            pts = parse_svg_polygon_points(entry[5:])
        else:
            pts = parse_svg_path_points(entry)
        fp = normalize_points_fingerprint(pts, grid=0.05)
        if fp is not None:
            dom_fps.add(fp)
    info["distinctDomFilledSilhouettes"] = len(dom_fps)

    if check_overlaps:
        ov = collect_r8_2d_svg_semantic_overlaps(page, sel, max_area_px2=0.5)
        info["semanticOverlaps"] = ov["overlaps"]
        info["maxOverlapPx2"] = ov["maxAreaPx2"]
        info["containmentViolations"] = ov["containmentViolations"]
    else:
        info["semanticOverlaps"] = []
        info["maxOverlapPx2"] = 0.0
        info["containmentViolations"] = []
    return info


def compute_dom_to_bundle_path_binding_ratio(
    svg_info: Dict[str, Any], bundle_step: Dict[str, Any]
) -> float:
    """
    Compute the fraction of `bundle.json` part silhouette (`t == 'p'`) layers whose path
    geometry appears in the rendered Chromium DOM SVG (matching either canonical `d` string
    or normalized vertex fingerprint).
    """
    dom_d_set = {_canonicalize_svg_d_for_match(d) for d in svg_info.get("artworkPaths") or []}
    dom_fp_set: Set[Tuple[Any, ...]] = set()
    for d in svg_info.get("artworkPaths") or []:
        fp = normalize_points_fingerprint(parse_svg_path_points(d), grid=0.05)
        if fp is not None:
            dom_fp_set.add(fp)

    total = 0
    matched = 0
    for part in bundle_step.get("parts") or []:
        for lyr in part.get("layers") or []:
            if not isinstance(lyr, dict) or lyr.get("t") != "p":
                continue
            d_raw = str(lyr.get("d") or "")
            pts = parse_svg_path_points(d_raw)
            if len(pts) < 3:
                continue
            total += 1
            if _canonicalize_svg_d_for_match(d_raw) in dom_d_set:
                matched += 1
                continue
            fp = normalize_points_fingerprint(pts, grid=0.05)
            if fp is not None and fp in dom_fp_set:
                matched += 1
    return 1.0 if total == 0 else (matched / float(total))


def extract_decal_target_anchor(decal_group: Dict[str, Any]) -> Tuple[float, float]:
    """
    Extract target pin `(tx, ty)` from a rendered `.svg-decal-callout` group using its
    smallest `<circle>` anchor dot (or target ring) or `<line>`/`<polyline>` endpoint.
    """
    circles = decal_group.get("circles") or []
    if circles:
        # Target anchor dot is typically the smallest circle (r <= 4.5); fall back to first
        small = sorted(circles, key=lambda c: c.get("r", 99.0))
        return float(small[0]["cx"]), float(small[0]["cy"])
    lines = decal_group.get("lines") or []
    if lines:
        return float(lines[0]["x2"]), float(lines[0]["y2"])
    polys = decal_group.get("polylines") or []
    if polys:
        pts = parse_svg_polygon_points(polys[0])
        if pts:
            return pts[-1]
    raise AssertionError(f"Could not extract target anchor from decal callout: {decal_group}")


def assert_clean_svg_chrome_and_no_legacy(svg_info: Dict[str, Any], step_id: str) -> None:
    assert svg_info["viewBox"] == "0 0 680 270", (
        f"[R8 SVG] Step {step_id} expected viewBox '0 0 680 270', got {svg_info['viewBox']!r}"
    )
    assert svg_info["hasBpVars"] is True, f"[R8 SVG] Step {step_id} missing var(--bp-*) tokens"
    assert svg_info["maxRx"] <= 6.0, f"[R8 SVG] Step {step_id} max rx {svg_info['maxRx']} > 6"
    assert svg_info["legacyTargetBackdropCount"] == 0, (
        f"[R8 ANTI-LEGACY] Step {step_id} rendered legacy .bp-target-backdrop cartoon box!"
    )
    assert f"KẾT QUẢ {step_id}" not in svg_info["fullText"], (
        f"[R8 ANTI-LEGACY] Step {step_id} rendered legacy 'KẾT QUẢ {step_id}' box!"
    )
    for bad_hex in FORBIDDEN_2D_HARDCODED_LIGHT_HEXES:
        assert bad_hex not in svg_info["chromeRectFills"], (
            f"[R8 THEME] Step {step_id} has forbidden light hex {bad_hex} on chrome <rect>"
        )
    assert svg_info["semanticOverlaps"] == [], (
        f"[R8 OVERLAP] Step {step_id} pill/text overlap (> 0.5 px²): {svg_info['semanticOverlaps']}"
    )
    assert svg_info["containmentViolations"] == [], (
        f"[R8 CONTAINMENT] Step {step_id} labels overflow SVG bounds: {svg_info['containmentViolations']}"
    )


def verify_multipage_orig_ref_step(
    page: Page,
    kit_data: Dict[str, Any],
    step_id: str,
    page1_key: str,
    page2_key: str,
) -> None:
    """
    Verify multi-page scan step (`6-9` or `12-3`) both in `kit.json` (`pageKey` + `extraPageKeys`)
    and in live `#origRefModal` without brittle internal class assumptions.
    """
    st_obj = next(
        s for sec in kit_data["sections"] for s in sec["steps"] if str(s["step"]) == step_id
    )
    assert st_obj.get("pageKey") == page1_key, (
        f"[R8-F4] kit.json step {step_id} expected pageKey={page1_key!r}, got {st_obj.get('pageKey')!r}"
    )
    extras = st_obj.get("extraPageKeys") or []
    assert isinstance(extras, list) and page2_key in extras, (
        f"[R8-F4] kit.json step {step_id} missing extraPageKeys containing {page2_key!r} (got {extras!r})"
    )

    sheet = open_step_in_2d_manual(page, step_id)
    sheet_triggers = sheet.locator("[data-open-orig-ref]")
    assert sheet_triggers.count() >= 1, f"Missing [data-open-orig-ref] trigger on step {step_id}"
    has_sheet_second_trigger = sheet_triggers.count() >= 2 or (
        sheet.locator(f'[data-open-orig-ref="{page2_key}"]').count() > 0
    )

    open_orig_ref_modal(page, step_id=step_id)
    try:
        sel = page.locator("#origRefPageSelect").first
        assert sel.input_value() == page1_key, (
            f"[R8-F4] Opening #origRefModal from {step_id} expected page {page1_key!r}, got {sel.input_value()!r}"
        )
        img1 = page.evaluate(
            """() => {
                const img = document.getElementById('origRefImg');
                return { src: img ? (img.currentSrc || img.src || '') : '', w: img ? img.naturalWidth : 0, h: img ? img.naturalHeight : 0 };
            }"""
        )
        assert img1["w"] > 100 and page1_key in img1["src"], (
            f"[R8-F4] Page 1 scan {page1_key} failed to load on {step_id}: {img1}"
        )

        # Check for dedicated multi-page chip/button inside #origRefModal OR dual trigger on sheet
        modal_extra_info = page.evaluate(
            r"""(p2) => {
                const modal = document.getElementById('origRefModal');
                if (!modal) return { hasChip: false, chipSelector: '' };
                for (const stale of modal.querySelectorAll('[data-e2e-r8-extra-page]')) {
                    stale.removeAttribute('data-e2e-r8-extra-page');
                }
                const cands = Array.from(
                    modal.querySelectorAll(
                        'button, [role="tab"], [role="button"], .orig-ref-page-chip, [data-orig-ref-key], [data-orig-page], [data-page-key], [data-open-orig-ref]'
                    )
                ).filter(
                    el => el.id !== 'btnOrigRefNext' && el.id !== 'btnOrigRefPrev' && el.id !== 'btnOrigRefClose'
                );

                // Pass 1: Exact page-key attribute match (=== p2) BEFORE any text heuristic
                for (const el of cands) {
                    const keyVals = [
                        el.getAttribute('data-orig-ref-key'),
                        el.getAttribute('data-orig-page'),
                        el.getAttribute('data-page-key'),
                        el.getAttribute('data-open-orig-ref'),
                    ];
                    let exactHit = keyVals.some(v => (v || '').trim() === p2);
                    if (!exactHit) {
                        for (const attr of Array.from(el.attributes || [])) {
                            if (
                                attr.name.startsWith('data-')
                                && attr.name !== 'data-e2e-r8-extra-page'
                                && (attr.value || '').trim() === p2
                            ) {
                                exactHit = true;
                                break;
                            }
                        }
                    }
                    if (exactHit) {
                        el.setAttribute('data-e2e-r8-extra-page', '1');
                        return { hasChip: true, matchMode: 'exact-attr', text: (el.textContent || '').trim() };
                    }
                }

                // Pass 2: Word-bounded text fallback skipping active chips and rejecting 1/2 labels
                for (const el of cands) {
                    if (el.classList.contains('is-active') || el.getAttribute('aria-selected') === 'true') {
                        continue;
                    }
                    const txt = (el.textContent || '').trim();
                    if (/\b1\s*\/\s*2\b/.test(txt)) continue;
                    if (/(?:^|[^\d])trang\s*2(?![\d])|\(2\s*\/\s*2\)|\b2\s*\/\s*2\b|tiếp|\bpart\s*2\b/i.test(txt)) {
                        el.setAttribute('data-e2e-r8-extra-page', '1');
                        return { hasChip: true, matchMode: 'text-fallback', text: txt };
                    }
                }

                const modalText = (modal.textContent || '');
                const mentionsMulti = modalText.includes(p2) || /trang\s*1\s*\/\s*2|2\s*trang/i.test(modalText);
                return { hasChip: false, mentionsMulti };
            }""",
            page2_key,
        )
        assert has_sheet_second_trigger or modal_extra_info.get("hasChip") or modal_extra_info.get("mentionsMulti"), (
            f"[R8-F4] Step {step_id} multi-page span ({page1_key} + {page2_key}) is not visibly exposed "
            f"via sheet triggers or #origRefModal UI (modal_extra_info={modal_extra_info})"
        )

        # Navigate to page 2 cleanly via extra chip (if present), else #btnOrigRefNext
        if modal_extra_info.get("hasChip"):
            page.locator('#origRefModal [data-e2e-r8-extra-page="1"]').first.click()
        else:
            next_btn = page.locator("#btnOrigRefNext").first
            expect(next_btn).to_be_enabled()
            next_btn.click()

        page.wait_for_function(
            """(p2) => {
                const selEl = document.getElementById('origRefPageSelect');
                const img = document.getElementById('origRefImg');
                return Boolean(
                    selEl && selEl.value === p2
                    && img && img.complete && img.naturalWidth > 100
                    && (img.currentSrc || img.src || '').includes(p2)
                );
            }""",
            arg=page2_key,
            timeout=15000,
        )
    finally:
        close_orig_ref_modal(page)


# ===========================================================================
# R8-F1 — Harden AI-3D Generator CLI (`scripts/ai3d/generate_3d_ai.py`) [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f01_ai3d_cli_help_exposes_all_eight_providers_and_contract_flags(
    tmp_path: Path,
) -> None:
    res = run_sanitized_subprocess(
        [_python_cli_bin(), "-B", GENERATE_3D_AI_SCRIPT, "--help"],
        tmp_path,
    )
    assert res.returncode == 0, f"generate_3d_ai.py --help failed: {res.stderr}"
    out = res.stdout
    for provider in (
        "auto",
        "tripo",
        "fal",
        "rodin",
        "meshy",
        "trellis2",
        "hunyuan3d2mv",
        "hunyuan3d-part",
    ):
        assert provider in out, f"[R8-F1] Missing provider {provider!r} in --help output"
    for flag in (
        "--provider",
        "--image",
        "--mesh",
        "--out",
        "--dry-run",
        "--model-version",
        "--fal-model",
        "--front",
        "--back",
        "--left",
        "--right",
    ):
        assert flag in out, f"[R8-F1] Missing CLI flag {flag!r} in --help output"


@pytest.mark.tier1
def test_t1_r8_f01_ai3d_cli_tripo_and_meshy_jpeg_magic_dry_run_no_hardcoded_png(
    tmp_path: Path,
) -> None:
    tripo_sentinel = "e2e_dummy_tripo_sentinel_9f3a7c"
    meshy_sentinel = "e2e_dummy_meshy_sentinel_4e8b1d"
    out_head = tmp_path / "head_dry.glb"
    out_shoulder = tmp_path / "shoulder_dry.glb"

    res_tripo = run_sanitized_subprocess(
        [
            _python_cli_bin(),
            "-B",
            GENERATE_3D_AI_SCRIPT,
            "--provider",
            "tripo",
            "--image",
            PILOT_HEAD_REF,
            "--model-version",
            "v3.1-20260211",
            "--out",
            str(out_head),
            "--dry-run",
        ],
        tmp_path,
        extra_env={"TRIPO_API_KEY": tripo_sentinel},
    )
    assert res_tripo.returncode == 0, f"Tripo dry-run failed: {res_tripo.stdout}\n{res_tripo.stderr}"
    assert_no_secrets_in_output(res_tripo.stdout, res_tripo.stderr, [tripo_sentinel], "tripo dry-run")
    low_t = (res_tripo.stdout + "\n" + res_tripo.stderr).lower()
    assert "image/jpeg" in low_t, f"[R8-F1] Tripo dry-run must detect image/jpeg: {low_t[:600]}"
    assert ("jpg" in low_t or "jpeg" in low_t), "[R8-F1] Tripo dry-run must record jpg/jpeg type"
    assert "v3.1-20260211" in low_t, "[R8-F1] Tripo dry-run must echo --model-version v3.1-20260211"
    assert "image/png" not in low_t and '"type": "png"' not in low_t and "data:image/png" not in low_t, (
        f"[R8-F1] Tripo dry-run still hardcodes PNG MIME/type: {low_t[:600]}"
    )
    assert not out_head.exists(), "--dry-run must NOT create output GLB file"

    res_meshy = run_sanitized_subprocess(
        [
            _python_cli_bin(),
            "-B",
            GENERATE_3D_AI_SCRIPT,
            "--provider",
            "meshy",
            "--image",
            PILOT_SHOULDER_REF,
            "--out",
            str(out_shoulder),
            "--dry-run",
        ],
        tmp_path,
        extra_env={"MESHY_API_KEY": meshy_sentinel},
    )
    assert res_meshy.returncode == 0, f"Meshy dry-run failed: {res_meshy.stdout}\n{res_meshy.stderr}"
    assert_no_secrets_in_output(res_meshy.stdout, res_meshy.stderr, [meshy_sentinel], "meshy dry-run")
    low_m = (res_meshy.stdout + "\n" + res_meshy.stderr).lower()
    assert "image/jpeg" in low_m, f"[R8-F1] Meshy dry-run must detect image/jpeg: {low_m[:600]}"
    assert "data:image/png" not in low_m and "image/png" not in low_m, (
        f"[R8-F1] Meshy dry-run still hardcodes data:image/png: {low_m[:600]}"
    )
    assert not out_shoulder.exists(), "--dry-run must NOT create output GLB file"


@pytest.mark.tier1
def test_t1_r8_f01_ai3d_cli_fal_rodin_and_hf_spaces_providers_dry_run_contract(
    tmp_path: Path,
) -> None:
    sentinels = {
        "FAL_KEY": "e2e_dummy_fal_sentinel_7c2e11",
        "RODIN_API_KEY": "e2e_dummy_rodin_sentinel_5a9d04",
        "HF_SPACES_TOKEN": "e2e_dummy_hfsp_sentinel_3b6f82",
    }
    cases = [
        (
            "fal",
            ["--image", PILOT_HEAD_REF, "--fal-model", "fal-ai/trellis-2"],
            {"FAL_KEY": sentinels["FAL_KEY"]},
            ("fal", "trellis-2", "image/jpeg"),
        ),
        (
            "rodin",
            ["--image", PILOT_HEAD_REF],
            {"RODIN_API_KEY": sentinels["RODIN_API_KEY"]},
            ("rodin", "image/jpeg"),
        ),
        (
            "trellis2",
            ["--image", PILOT_HEAD_REF],
            {"HF_SPACES_TOKEN": sentinels["HF_SPACES_TOKEN"]},
            ("trellis2", "image/jpeg"),
        ),
        (
            "hunyuan3d2mv",
            ["--image", PILOT_HEAD_REF],
            {"HF_SPACES_TOKEN": sentinels["HF_SPACES_TOKEN"]},
            ("hunyuan3d2mv", "image/jpeg"),
        ),
    ]
    for provider, extra_args, env_vars, expected_tokens in cases:
        out_p = tmp_path / f"{provider}_dry.glb"
        res = run_sanitized_subprocess(
            [
                _python_cli_bin(),
                "-B",
                GENERATE_3D_AI_SCRIPT,
                "--provider",
                provider,
                *extra_args,
                "--out",
                str(out_p),
                "--dry-run",
            ],
            tmp_path,
            extra_env=env_vars,
        )
        assert res.returncode == 0, (
            f"[R8-F1] Provider {provider} dry-run failed (rc={res.returncode}): {res.stdout}\n{res.stderr}"
        )
        assert_no_secrets_in_output(res.stdout, res.stderr, sentinels.values(), f"provider={provider}")
        low = (res.stdout + "\n" + res.stderr).lower()
        for tok in expected_tokens:
            assert tok in low, f"[R8-F1] Provider {provider} dry-run missing {tok!r}: {low[:600]}"
        assert not out_p.exists()

    # Hunyuan3D-Part is strictly a 3D mesh-to-parts model (.glb/.obj/.ply via --mesh)
    syn_mesh = build_synthetic_test_glb(tmp_path / "hunyuan_part_input.glb")
    out_part = tmp_path / "hunyuan3d_part_dry.glb"
    res_part = run_sanitized_subprocess(
        [
            _python_cli_bin(),
            "-B",
            GENERATE_3D_AI_SCRIPT,
            "--provider",
            "hunyuan3d-part",
            "--mesh",
            str(syn_mesh),
            "--out",
            str(out_part),
            "--dry-run",
        ],
        tmp_path,
        extra_env={"HF_SPACES_TOKEN": sentinels["HF_SPACES_TOKEN"]},
    )
    assert res_part.returncode == 0, (
        f"[R8-F1] hunyuan3d-part --mesh dry-run failed (rc={res_part.returncode}): "
        f"{res_part.stdout}\n{res_part.stderr}"
    )
    assert_no_secrets_in_output(res_part.stdout, res_part.stderr, sentinels.values(), "provider=hunyuan3d-part")
    low_part = (res_part.stdout + "\n" + res_part.stderr).lower()
    assert "hunyuan3d-part" in low_part
    assert any(tok in low_part for tok in ("glb", "gltf", "mesh")), (
        f"[R8-F1] hunyuan3d-part dry-run output should reflect 3D mesh input: {low_part[:600]}"
    )
    assert not out_part.exists()


@pytest.mark.tier1
def test_t1_r8_f01_ai3d_cli_multiview_front_back_left_right_flags_dry_run(
    tmp_path: Path,
) -> None:
    tripo_sentinel = "e2e_dummy_tripo_mv_a1c4f0"
    rodin_sentinel = "e2e_dummy_rodin_mv_b2d5e1"
    for provider, env_key, sentinel in (
        ("tripo", "TRIPO_API_KEY", tripo_sentinel),
        ("rodin", "RODIN_API_KEY", rodin_sentinel),
    ):
        out_p = tmp_path / f"{provider}_mv.glb"
        res = run_sanitized_subprocess(
            [
                _python_cli_bin(),
                "-B",
                GENERATE_3D_AI_SCRIPT,
                "--provider",
                provider,
                "--image",
                PILOT_HEAD_REF,
                "--front",
                PILOT_HEAD_REF,
                "--back",
                PILOT_SHOULDER_REF,
                "--left",
                PILOT_HEAD_REF,
                "--right",
                PILOT_SHOULDER_REF,
                "--out",
                str(out_p),
                "--dry-run",
            ],
            tmp_path,
            extra_env={env_key: sentinel},
        )
        assert res.returncode == 0, (
            f"[R8-F1] Multi-view {provider} dry-run failed: {res.stdout}\n{res.stderr}"
        )
        assert_no_secrets_in_output(res.stdout, res.stderr, [sentinel], f"mv {provider}")
        low = (res.stdout + "\n" + res.stderr).lower()
        assert "image/jpeg" in low
        assert any(k in low for k in ("front", "multiview", "multi_view", "back", "4")), (
            f"[R8-F1] Multi-view {provider} dry-run did not reflect multi-view inputs: {low[:600]}"
        )
        assert not out_p.exists()


@pytest.mark.tier1
def test_t1_r8_f01_ai3d_cli_auto_provider_priority_and_unswapped_hf_token_safety(
    tmp_path: Path,
) -> None:
    hf_unswapped = "e2e_dummy_hf_unswapped_8b2d"
    out_fail = tmp_path / "auto_hf_only.glb"

    # Case 1: ONLY unswapped HF_TOKEN set -> MUST fail non-zero and NEVER pick trellis2/*.hf.space
    res_hf_only = run_sanitized_subprocess(
        [
            _python_cli_bin(),
            "-B",
            GENERATE_3D_AI_SCRIPT,
            "--provider",
            "auto",
            "--image",
            PILOT_HEAD_REF,
            "--out",
            str(out_fail),
            "--dry-run",
        ],
        tmp_path,
        extra_env={"HF_TOKEN": hf_unswapped},
    )
    assert res_hf_only.returncode != 0, (
        f"[R8-F1] --provider auto MUST exit non-zero when only unswapped HF_TOKEN is set; "
        f"got rc=0 stdout={res_hf_only.stdout}"
    )
    assert_no_secrets_in_output(res_hf_only.stdout, res_hf_only.stderr, [hf_unswapped], "auto hf-only")
    assert not out_fail.exists()

    # Case 2: HF_TOKEN + commercial key(s) -> MUST choose exact highest-priority commercial provider
    # Priority order: TRIPO_API_KEY > FAL_KEY > RODIN_API_KEY > MESHY_API_KEY (NEVER trellis2!)
    priority_cases = [
        ("single_meshy", {"HF_TOKEN": hf_unswapped, "MESHY_API_KEY": "e2e_dummy_meshy_p1"}, "meshy"),
        ("single_rodin", {"HF_TOKEN": hf_unswapped, "RODIN_API_KEY": "e2e_dummy_rodin_p2"}, "rodin"),
        ("single_fal", {"HF_TOKEN": hf_unswapped, "FAL_KEY": "e2e_dummy_fal_p3"}, "fal"),
        ("single_tripo", {"HF_TOKEN": hf_unswapped, "TRIPO_API_KEY": "e2e_dummy_tripo_p4"}, "tripo"),
        (
            "multi_all_keys",
            {
                "HF_TOKEN": hf_unswapped,
                "TRIPO_API_KEY": "e2e_dummy_tripo_m1",
                "FAL_KEY": "e2e_dummy_fal_m1",
                "RODIN_API_KEY": "e2e_dummy_rodin_m1",
                "MESHY_API_KEY": "e2e_dummy_meshy_m1",
            },
            "tripo",
        ),
        (
            "multi_fal_over_rodin_meshy",
            {
                "HF_TOKEN": hf_unswapped,
                "FAL_KEY": "e2e_dummy_fal_m2",
                "RODIN_API_KEY": "e2e_dummy_rodin_m2",
                "MESHY_API_KEY": "e2e_dummy_meshy_m2",
            },
            "fal",
        ),
        (
            "multi_rodin_over_meshy",
            {
                "HF_TOKEN": hf_unswapped,
                "RODIN_API_KEY": "e2e_dummy_rodin_m3",
                "MESHY_API_KEY": "e2e_dummy_meshy_m3",
            },
            "rodin",
        ),
        (
            "multi_meshy_over_hf",
            {
                "HF_TOKEN": hf_unswapped,
                "MESHY_API_KEY": "e2e_dummy_meshy_m4",
            },
            "meshy",
        ),
    ]
    for case_name, env_map, expected_provider in priority_cases:
        out_p = tmp_path / f"auto_{case_name}.glb"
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
            extra_env=env_map,
        )
        assert res.returncode == 0, (
            f"[R8-F1] auto ({case_name}) with {list(env_map.keys())} failed: {res.stdout}\n{res.stderr}"
        )
        assert_no_secrets_in_output(res.stdout, res.stderr, env_map.values(), f"auto {case_name}")
        try:
            plan = json.loads(res.stdout)
        except json.JSONDecodeError as exc:
            raise AssertionError(
                f"[R8-F1] auto ({case_name}) --dry-run did not emit valid JSON: {res.stdout[:500]}"
            ) from exc
        assert plan.get("provider") == expected_provider, (
            f"[R8-F1] Expected auto ({case_name}) plan['provider']=={expected_provider!r}, got {plan.get('provider')!r}"
        )
        assert plan.get("auth_configured") is True, (
            f"[R8-F1] Expected auto ({case_name}) auth_configured=True, got {plan.get('auth_configured')!r}"
        )
        assert plan.get("provider") != "trellis2"


# ===========================================================================
# R8-F2 — Harden Blender Normalization, `gltf-transform` & 4-Angle Renderer [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f02_blender_normalize_help_exposes_all_three_axis_and_opt_flags(
    tmp_path: Path,
) -> None:
    res = run_sanitized_subprocess(
        [
            "blender",
            "--background",
            "--factory-startup",
            "--python-exit-code",
            "2",
            "--python",
            BLENDER_NORMALIZE_SCRIPT,
            "--",
            "--help",
        ],
        tmp_path,
        timeout=60.0,
    )
    assert res.returncode == 0, f"blender_normalize_and_render.py --help failed: {res.stderr}"
    out = res.stdout
    for flag in (
        "--in-glb",
        "--out-glb",
        "--opt-glb",
        "--out-png",
        "--title",
        "--target-width",
        "--target-height",
        "--target-max-dim",
        "--yaw-deg",
        "--pitch-deg",
        "--roll-deg",
        "--samples",
        "--skip-optimize",
    ):
        assert flag in out, f"[R8-F2] Missing CLI flag {flag!r} in blender_normalize_and_render.py --help"


@pytest.mark.tier1
def test_t1_r8_f02_gltf_transform_cli_installed_persistently_on_path_with_semver(
    tmp_path: Path,
) -> None:
    exe = shutil.which("gltf-transform")
    assert exe is not None, "[R8-F2] gltf-transform CLI must be installed persistently on PATH"
    assert "/_npx/" not in exe, f"[R8-F2] gltf-transform must not resolve to ephemeral npx cache: {exe}"

    res_ver = run_sanitized_subprocess(["gltf-transform", "--version"], tmp_path, timeout=30.0)
    assert res_ver.returncode == 0, f"gltf-transform --version failed: {res_ver.stderr}"
    ver_out = (res_ver.stdout + "\n" + res_ver.stderr).strip()
    assert re.search(r"\b\d+\.\d+\.\d+\b", ver_out), (
        f"[R8-F2] Expected semver from gltf-transform --version, got {ver_out!r}"
    )

    res_help = run_sanitized_subprocess(["gltf-transform", "--help"], tmp_path, timeout=30.0)
    assert res_help.returncode == 0, f"gltf-transform --help failed: {res_help.stderr}"
    assert "optimize" in (res_help.stdout + res_help.stderr).lower()


@pytest.mark.tier1
def test_t1_r8_f02_blender_normalize_help_default_samples_and_zero_tmp_dir_leak(
    tmp_path: Path,
) -> None:
    before_tmp = _snapshot_tmp_blender_entries()
    res = run_sanitized_subprocess(
        [
            "blender",
            "--background",
            "--factory-startup",
            "--python-exit-code",
            "2",
            "--python",
            BLENDER_NORMALIZE_SCRIPT,
            "--",
            "--help",
        ],
        tmp_path,
        timeout=60.0,
    )
    after_tmp = _snapshot_tmp_blender_entries()
    assert res.returncode == 0, f"blender --help failed: {res.stderr}"
    leaked = sorted(after_tmp - before_tmp)
    assert not leaked, f"[R8-F2 HYGIENE] Blender leaked /tmp directories despite TMPDIR override: {leaked}"
    # Verify default samples documented or Cycles OIDN normalization present
    assert "--samples" in res.stdout and "--pitch-deg" in res.stdout and "--roll-deg" in res.stdout


@pytest.mark.tier1
def test_t1_r8_f02_blender_and_gltf_transform_tool_versions_and_headless_readiness(
    tmp_path: Path,
) -> None:
    res_bl = run_sanitized_subprocess(["blender", "--version"], tmp_path, timeout=30.0)
    assert res_bl.returncode == 0, f"blender --version failed: {res_bl.stderr}"
    assert re.search(r"Blender\s+4\.\d+", res_bl.stdout), (
        f"Expected Blender 4.x, got: {res_bl.stdout[:200]}"
    )

    assert os.path.isfile(GENERATE_3D_AI_SCRIPT), f"Missing {GENERATE_3D_AI_SCRIPT}"
    assert os.path.isfile(BLENDER_NORMALIZE_SCRIPT), f"Missing {BLENDER_NORMALIZE_SCRIPT}"

    # Verify gltf-transform inspect works cleanly on a synthetic valid GLB
    syn_glb = build_synthetic_test_glb(tmp_path / "inspect_ok.glb")
    res_ins = run_sanitized_subprocess(
        ["gltf-transform", "inspect", str(syn_glb)], tmp_path, timeout=30.0
    )
    assert res_ins.returncode == 0, f"gltf-transform inspect failed: {res_ins.stderr}"
    assert "SyntheticHeadCrest" in res_ins.stdout or "MESHES" in res_ins.stdout.upper()


@pytest.mark.tier1
def test_t1_r8_f02_blender_normalize_live_synthetic_glb_bakes_scale_and_renders_4_angles(
    tmp_path: Path,
) -> None:
    """
    End-to-end opaque-box test of `blender_normalize_and_render.py` on an unnormalized,
    non-unit-scaled, offset synthetic GLB verifying 3-axis leveling, baked `scale=(1,1,1)`,
    `gltf-transform` optimization, JSON summary stdout, 4-angle studio PNG, and zero `/tmp` leaks.
    """
    in_glb = build_synthetic_test_glb(
        tmp_path / "raw_unnormalized.glb",
        scale=(2.5, 2.5, 2.5),
        translation=(0.4, -0.7, 0.3),
    )
    norm_glb = tmp_path / "norm_out.glb"
    opt_glb = tmp_path / "opt_out.glb"
    sheet_png = tmp_path / "sheet_4angle.png"

    before_tmp = _snapshot_tmp_blender_entries()
    res = run_sanitized_subprocess(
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
            str(in_glb),
            "--out-glb",
            str(norm_glb),
            "--opt-glb",
            str(opt_glb),
            "--out-png",
            str(sheet_png),
            "--title",
            "E2E SYNTHETIC NORMALIZATION CHECK",
            "--target-height",
            "0.18",
            "--pitch-deg",
            "5",
            "--roll-deg",
            "-5",
            "--yaw-deg",
            "15",
            "--samples",
            "4",
        ],
        tmp_path,
        timeout=120.0,
    )
    after_tmp = _snapshot_tmp_blender_entries()
    leaked = sorted(after_tmp - before_tmp)
    assert not leaked, f"[R8-F2 HYGIENE] Blender leaked /tmp entries: {leaked}"
    assert res.returncode == 0, (
        f"[R8-F2] Live Blender normalization failed (rc={res.returncode}):\n"
        f"STDOUT:\n{res.stdout[-1500:]}\nSTDERR:\n{res.stderr[-1500:]}"
    )

    # Validate normalized & optimized GLB outputs (baked scale == 1, det > 0, valid glTF 2.0)
    norm_stats = validate_pilot_glb_file(norm_glb, label="synthetic_norm.glb")
    opt_stats = validate_pilot_glb_file(opt_glb, label="synthetic_opt.glb")
    assert norm_stats["meshCount"] >= 1 and opt_stats["meshCount"] >= 1

    # Validate 4-angle studio sheet PNG
    png_stats = validate_pilot_studio_png(sheet_png, label="synthetic_4angle.png")
    assert png_stats["width"] >= 1000 and png_stats["height"] >= 1000

    # Verify JSON summary emitted to stdout (supports optional log prefix before `{...}`)
    parsed_summary: Optional[Dict[str, Any]] = None
    for ln in reversed(res.stdout.splitlines()):
        lo = ln.find("{")
        hi = ln.rfind("}")
        if lo == -1 or hi <= lo:
            continue
        try:
            obj = json.loads(ln[lo : hi + 1])
            if isinstance(obj, dict) and ("triangles" in obj or "dims_m" in obj):
                parsed_summary = obj
                break
        except json.JSONDecodeError:
            continue
    assert parsed_summary is not None, (
        f"[R8-F2] Expected JSON summary in stdout (triangles/dims_m/baked_scale), got:\n{res.stdout[-1200:]}"
    )
    assert int(parsed_summary.get("triangles", 0)) >= 24, f"Expected >= 24 triangles: {parsed_summary}"
    assert "baked_scale" in parsed_summary, (
        f"[R8-F2] Expected mandatory 'baked_scale' field in JSON summary, got: {parsed_summary}"
    )
    bs = parsed_summary["baked_scale"]
    assert isinstance(bs, list) and len(bs) == 3 and all(abs(float(v) - 1.0) <= 1e-3 for v in bs), (
        f"[R8-F2] Expected baked_scale ~[1,1,1], got {bs!r}"
    )


# ===========================================================================
# R8-F3 — Deploy Hygiene & Deprecated Procedural 3D Freeze [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f03_gcloudignore_excludes_pilot_ai3d_preview_audit_and_scripts() -> None:
    p = Path(GCLOUDIGNORE_PATH)
    assert p.is_file(), f"Missing {GCLOUDIGNORE_PATH}"
    entries = {
        ln.strip()
        for ln in p.read_text(encoding="utf-8").splitlines()
        if ln.strip() and not ln.strip().startswith("#")
    }
    for required_dir in ("pilot_ai3d", "preview_audit", "scripts"):
        candidates = {f"/{required_dir}/", f"{required_dir}/", f"/{required_dir}", required_dir}
        assert entries & candidates, (
            f"[R8-F3] .gcloudignore must exclude {required_dir}/ (entries={sorted(entries)})"
        )


@pytest.mark.tier1
def test_t1_r8_f03_gcloudignore_preserves_existing_deploy_exclusions() -> None:
    entries = {
        ln.strip()
        for ln in Path(GCLOUDIGNORE_PATH).read_text(encoding="utf-8").splitlines()
        if ln.strip() and not ln.strip().startswith("#")
    }
    for preserved in ("tests", "manual_pages_screenshots", ".agents", "CoderNonTay", "upload", ".env"):
        candidates = {f"/{preserved}/", f"{preserved}/", f"/{preserved}", preserved}
        assert entries & candidates, (
            f"[R8-F3] .gcloudignore must preserve existing exclusion for {preserved!r}"
        )
    assert any("*.blend" in e for e in entries), "[R8-F3] .gcloudignore must preserve *.blend exclusion"


@pytest.mark.tier1
def test_t1_r8_f03_http_server_blocks_pilot_ai3d_and_scripts_with_strict_404(
    base_url: str,
) -> None:
    blocked_paths = (
        "/pilot_ai3d/refs/pilot_ref_head.jpg",
        "/pilot_ai3d/refs/pilot_ref_shoulder.jpg",
        "/pilot_ai3d/pilot_head.png",
        "/pilot_ai3d/opt/head_opt.glb",
        "/scripts/ai3d/generate_3d_ai.py",
        "/scripts/ai3d/blender_normalize_and_render.py",
        "/preview_audit/index.html",
    )
    for path in blocked_paths:
        st, hdrs, raw = http_fetch(base_url, path)
        assert st == 404, f"[R8-F3 SECURITY] Expected strict HTTP 404 for {path!r}, got {st}"
        body = decompress_body(hdrs, raw).decode("utf-8", errors="replace")
        assert "<html" not in body.lower(), (
            f"[R8-F3 SECURITY] {path!r} must NOT return SPA HTML fallback!"
        )


@pytest.mark.tier1
def test_t1_r8_f03_frozen_rx93_model_glb_preserved_intact_and_valid_gltf2(
    base_url: str,
) -> None:
    assert os.path.isfile(RX93_MODEL_GLB_PATH), (
        "[R8-F3] Existing /public/kits/rx93-nu-verka/model.glb must remain intact prior to Pilot approval"
    )
    parsed = fetch_and_parse_rx93_glb(base_url)
    assert parsed["status"] == 200
    assert 100_000 < parsed["byteLength"] < 2_800_000, (
        f"[R8-F3] Frozen model.glb size out of budget: {parsed['byteLength']} B"
    )
    assert len(parsed["meshNodes"]) >= 100


@pytest.mark.tier1
def test_t1_r8_f03_deprecated_procedural_blender_scripts_preserved_frozen_on_disk() -> None:
    assert os.path.isdir(SCRIPTS_BLENDER_DIR), "[R8-F3] Deprecated scripts/blender/ dir must remain intact"
    expected_frozen = (
        "build_rx93_glb.py",
        "rx93_lib.py",
        "sec01_02_head_torso.py",
        "sec03_shoulders_arms.py",
    )
    for fname in expected_frozen:
        fp = os.path.join(SCRIPTS_BLENDER_DIR, fname)
        assert os.path.isfile(fp) and os.path.getsize(fp) > 500, (
            f"[R8-F3] Frozen procedural script {fp} missing or truncated"
        )


# ===========================================================================
# R8-F4 — Option C External 2D CAD Pack, Preloader & `kit.json` Fixes [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f04_http_diagrams_bundle_json_schema_v1_and_gzip_compression(
    base_url: str,
) -> None:
    res = fetch_rx93_diagram_bundle(base_url, force_gzip=True)
    hdrs = res["headers"]
    raw = res["rawBytes"]
    decompressed = res["decompressedBytes"]
    data = res["data"]

    assert "application/json" in hdrs.get("content-type", "").lower()
    assert "gzip" in hdrs.get("content-encoding", "").lower(), (
        f"[R8-F4] Expected Content-Encoding: gzip on diagrams/bundle.json, got {hdrs}"
    )
    assert raw[:2] == b"\x1f\x8b", "[R8-F4] Expected gzip magic bytes 0x1f 0x8b on wire"
    assert "etag" in hdrs, "[R8-F4] Expected ETag header on diagrams/bundle.json"
    assert len(raw) < 450_000, f"[R8-F4] Gzipped bundle.json {len(raw)} B exceeds 450 KB budget"
    assert len(raw) < len(decompressed) * 0.45, (
        f"[R8-F4] Gzip compression ratio {len(raw) / max(1, len(decompressed)):.3f} >= 0.45"
    )

    assert data.get("schemaVersion") == "1.0"
    assert data.get("kitId") == DEFAULT_KIT_ID
    assert data.get("viewBox") == "0 0 680 270"
    steps = data.get("steps") or {}
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    assert set(steps.keys()) == set(gt["all_steps"]), (
        f"[R8-F4] bundle.json step keys mismatch: missing={sorted(set(gt['all_steps']) - set(steps))}"
    )


@pytest.mark.tier1
def test_t1_r8_f04_kit_json_diagrams_path_and_synchronous_browser_preload_no_flash(
    page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    assert kit_data.get("diagramsPath") == "/kits/rx93-nu-verka/diagrams/bundle.json", (
        f"[R8-F4] Expected kit.json diagramsPath='/kits/rx93-nu-verka/diagrams/bundle.json', "
        f"got {kit_data.get('diagramsPath')!r}"
    )
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]

    # Immediately switch to Sách 2D after workshop boot (zero extra wait) and inspect first paint
    switch_main_tab(page, "2d")
    svg_info = inspect_r8_rendered_2d_svg(page, "1-1", auto_open=True)
    assert_clean_svg_chrome_and_no_legacy(svg_info, "1-1")
    ratio = compute_dom_to_bundle_path_binding_ratio(svg_info, bundle["steps"]["1-1"])
    assert ratio >= 0.80, (
        f"[R8-F4] Step 1-1 live DOM SVG does not reflect preloaded bundle.json CAD paths (ratio={ratio:.2f})"
    )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f04_kit_json_manual_pages_corrected_titles_in_orig_ref_modal_select(
    page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    pages_by_key = {str(p["key"]): str(p.get("title") or "") for p in (kit_data.get("manualPages") or [])}

    assert "A1" in pages_by_key["runners_a"] and "B2" in pages_by_key["runners_a"]
    assert "A9" not in pages_by_key["runners_a"], f"Stale runners_a title: {pages_by_key['runners_a']!r}"
    assert "B3" in pages_by_key["runners_b"] and "D3" in pages_by_key["runners_b"]
    assert "C6" not in pages_by_key["runners_b"], f"Stale runners_b title: {pages_by_key['runners_b']!r}"
    assert "E1" in pages_by_key["runners_c"] and "G2" in pages_by_key["runners_c"]
    assert "G6" not in pages_by_key["runners_c"], f"Stale runners_c title: {pages_by_key['runners_c']!r}"
    assert "đế sạc" in pages_by_key["sec11_01_03"].lower(), (
        f"Stale sec11_01_03 title (must mention Đế sạc): {pages_by_key['sec11_01_03']!r}"
    )
    assert (
        "đế sạc" in pages_by_key["sec11_04_06"].lower()
        and "fin funnel" in pages_by_key["sec11_04_06"].lower()
    ), f"Stale sec11_04_06 title: {pages_by_key['sec11_04_06']!r}"

    open_orig_ref_modal(page, step_id="1-1")
    try:
        opt_map = page.evaluate(
            """() => {
                const sel = document.getElementById('origRefPageSelect');
                if (!sel) return {};
                const out = {};
                for (const opt of sel.options) out[opt.value] = (opt.textContent || '').trim();
                return out;
            }"""
        )
        assert "A1" in opt_map.get("runners_a", "") and "B2" in opt_map.get("runners_a", "")
        assert "A9" not in opt_map.get("runners_a", "")
        assert "B3" in opt_map.get("runners_b", "") and "D3" in opt_map.get("runners_b", "")
        assert "E1" in opt_map.get("runners_c", "") and "G2" in opt_map.get("runners_c", "")
        assert "đế sạc" in opt_map.get("sec11_01_03", "").lower()
        assert (
            "đế sạc" in opt_map.get("sec11_04_06", "").lower()
            and "fin funnel" in opt_map.get("sec11_04_06", "").lower()
        )
    finally:
        close_orig_ref_modal(page)
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f04_multi_page_scan_step_6_9_exposes_sec6_06_09_and_sec6_10_12(
    page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    verify_multipage_orig_ref_step(page, kit_data, "6-9", "sec6_06_09", "sec6_10_12")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f04_multi_page_scan_step_12_3_exposes_sec12_03_and_sec12_03b(
    page: Page, base_url: str
) -> None:
    kit_data = fetch_rx93_kit_json(base_url)
    verify_multipage_orig_ref_step(page, kit_data, "12-3", "sec12_03", "sec12_03b")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R8-F5 — Section 1 Golden Reference Head (`sec01.json`: `1-1..1-3`) [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f05_golden_head_1_1_distinct_skull_brow_silhouettes_and_181_trap(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    audit = audit_bundle_step_cad_richness(bundle["steps"]["1-1"], gt["step_map"]["1-1"])
    assert audit["partCount"] == 6
    sils = audit["silhouettes"]
    # Anti-boomerang check: A2(7), C3(8), A2(6) MUST be 3 distinct silhouettes!
    brow_fps = {sils["A2(7)"]["shape_fp"], sils["C3(8)"]["shape_fp"], sils["A2(6)"]["shape_fp"]}
    assert len(brow_fps) == 3, (
        f"[R8-F5 ANTI-CLONE] Step 1-1 A2(7)/C3(8)/A2(6) collapsed to {len(brow_fps)} silhouette(s)!"
    )
    assert audit["uniqueFullCount"] >= 5
    assert audit["uniqueShapeCount"] >= 5

    try:
        set_decal_mode_2d(page, "step")
        svg_step = inspect_r8_rendered_2d_svg(page, "1-1")
        assert_clean_svg_chrome_and_no_legacy(svg_step, "1-1")
        assert set(svg_step["codes"]) == set(gt["step_part_codes"]["1-1"])
        assert svg_step["distinctDomFilledSilhouettes"] >= 5
        assert any("181" in (d["ids"] + d["text"]) for d in svg_step["decalGroups"]), (
            f"[R8-F5] Missing #181 eye foil callout on 1-1 in step mode: {svg_step['decalGroups']}"
        )

        set_decal_mode_2d(page, "batch_end")
        warn = page.locator('#pdf2d-step-1-1 [data-internal-decal-warning="181"], #pdf2d-step-1-1 .svg-decal-callout.is-internal-warning')
        assert warn.count() >= 1, "[R8-F5] Missing #181 internal trap warning on 1-1 in batch_end mode"

        set_decal_mode_2d(page, "none")
        svg_none = inspect_r8_rendered_2d_svg(page, "1-1", auto_open=False)
        assert svg_none["decalCalloutCount"] == 0, "[R8-F5] #181 must be hidden in decalMode='none'"
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f05_golden_head_1_2_bay2_skull_cutaway_zero_blank_rectangles(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    step12 = bundle["steps"]["1-2"]
    audit = audit_bundle_step_cad_richness(step12, gt["step_map"]["1-2"])
    assert audit["partCount"] == 4

    has_bay2_bundle = bool(step12.get("insets")) or bool(step12.get("hosts"))
    assert has_bay2_bundle, "[R8-F5] bundle.json 1-2 must define cutaway insets or hosts for Bay ②"
    assert len(step12.get("arrows") or []) >= 1

    svg_info = inspect_r8_rendered_2d_svg(page, "1-2")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "1-2")
    assert set(svg_info["codes"]) == set(gt["step_part_codes"]["1-2"])
    for bad_sig in R8_LEGACY_BLANK_RECT_SIGS:
        assert bad_sig not in svg_info["rawXml"], (
            f"[R8-F5] Step 1-2 still contains legacy blank-rectangle signature {bad_sig!r}"
        )
    assert svg_info["bay2Shapes"] >= 4, (
        f"[R8-F5] Step 1-2 Bay ② must contain >= 4 real CAD cutaway shapes, got {svg_info['bay2Shapes']}"
    )
    assert svg_info["bay2Arrows"] >= 1 or svg_info["markerArrowCount"] >= 2, (
        f"[R8-F5] Step 1-2 Bay ② missing mating arrows (bay2={svg_info['bay2Arrows']}, total={svg_info['markerArrowCount']})"
    )
    assert svg_info["hasDiamond"] is True
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


def assert_180_in_rear_head_inset(step13: Dict[str, Any]) -> Tuple[float, float, Dict[str, Any]]:
    """
    Strictly verify that Step `1-3`'s `#180` rear camera decal anchor lies inside a
    dedicated rear-head inset (tight ±2.0 margin, upper 65% of inset, NEVER sharing
    `#179`'s front-face inset or pointing to a front-titled inset!).
    """
    anchors = step13.get("decalAnchors") or []
    a179 = next((a for a in anchors if "179" in str(a.get("code", ""))), None)
    a180 = next((a for a in anchors if "180" in str(a.get("code", ""))), None)
    assert a179 is not None and a180 is not None, (
        f"[R8-F5] bundle.json 1-3 must include curated decalAnchors for #179 and #180: {anchors}"
    )
    tx179, ty179 = float(a179["tx"]), float(a179["ty"])
    tx180, ty180 = float(a180["tx"]), float(a180["ty"])
    sep_bundle = math.hypot(tx180 - tx179, ty180 - ty179)
    assert sep_bundle >= 18.0, f"[R8-F5] #179/#180 bundle anchor separation {sep_bundle:.1f} < 18.0"

    insets = step13.get("insets") or []
    assert len(insets) >= 1, "[R8-F5] Step 1-3 must include a rear-head inset for #180 camera sensor"
    margin = 2.0

    def _hit_indices(px: float, py: float) -> List[int]:
        out: List[int] = []
        for idx, ins in enumerate(insets):
            ix, iy = float(ins["x"]), float(ins["y"])
            iw, ih = float(ins["w"]), float(ins["h"])
            if (ix - margin) <= px <= (ix + iw + margin) and (iy - margin) <= py <= (iy + ih + margin):
                out.append(idx)
        return out

    hits_180 = _hit_indices(tx180, ty180)
    assert hits_180, (
        f"[R8-F5] #180 anchor ({tx180}, {ty180}) does not lie inside any 1-3 inset (±{margin}px): {insets}"
    )
    hits_179 = _hit_indices(tx179, ty179)
    rear_re = re.compile(r"sau|gáy|rear|back|180", re.IGNORECASE)
    front_re = re.compile(r"trước|front|face", re.IGNORECASE)
    rear_titled = [
        idx
        for idx, ins in enumerate(insets)
        if rear_re.search(str(ins.get("title") or ins.get("label") or ""))
    ]

    if len(insets) >= 2:
        if hits_179:
            non_179 = [idx for idx in hits_180 if idx not in hits_179]
            assert non_179, (
                f"[R8-F5] #180 anchor ({tx180}, {ty180}) landed inside #179's front inset {hits_179} "
                f"instead of a distinct rear-head inset!"
            )
            hits_180 = non_179
        if rear_titled:
            rear_hits = [idx for idx in hits_180 if idx in rear_titled]
            assert rear_hits, (
                f"[R8-F5] #180 anchor ({tx180}, {ty180}) hit inset(s) {hits_180}, not rear-head inset(s) {rear_titled}"
            )
            chosen_idx = rear_hits[0]
        else:
            chosen_idx = hits_180[0]
    else:
        chosen_idx = hits_180[0]
        assert chosen_idx not in hits_179, (
            f"[R8-F5] #180 shares the single inset {chosen_idx} with front #179!"
        )

    rear_ins = insets[chosen_idx]
    ins_title = str(rear_ins.get("title") or rear_ins.get("label") or "")
    assert not (front_re.search(ins_title) and not rear_re.search(ins_title)), (
        f"[R8-F5] #180 anchor ({tx180}, {ty180}) landed inside front-titled inset {ins_title!r}!"
    )
    rel_y = (ty180 - float(rear_ins["y"])) / max(1.0, float(rear_ins["h"]))
    assert rel_y <= 0.65, (
        f"[R8-F5] #180 rear camera anchor rel_y={rel_y:.2f} > 0.65 (must point to upper rear crown, not chin!)"
    )
    return tx180, ty180, rear_ins


@pytest.mark.tier1
def test_t1_r8_f05_golden_head_1_3_vfin_gem_mohawk_and_180_rear_head_camera_pointer(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    step13 = bundle["steps"]["1-3"]
    audit = audit_bundle_step_cad_richness(step13, gt["step_map"]["1-3"])
    assert audit["partCount"] == 3
    assert audit["uniqueShapeCount"] == 3, "G1(26), A2(5), A1(9) must be 3 distinct silhouettes"

    tx180, ty180, _rear_ins = assert_180_in_rear_head_inset(step13)

    try:
        set_decal_mode_2d(page, "step")
        svg_info = inspect_r8_rendered_2d_svg(page, "1-3")
        assert_clean_svg_chrome_and_no_legacy(svg_info, "1-3")
        assert set(svg_info["codes"]) == {"G1(26)", "A2(5)", "A1(9)"}

        d179 = next((d for d in svg_info["decalGroups"] if "179" in (d["ids"] + d["text"])), None)
        d180 = next((d for d in svg_info["decalGroups"] if "180" in (d["ids"] + d["text"])), None)
        assert d179 is not None and d180 is not None, (
            f"[R8-F5] Live DOM 1-3 missing #179 or #180 decal callout: {svg_info['decalGroups']}"
        )
        dom179 = extract_decal_target_anchor(d179)
        dom180 = extract_decal_target_anchor(d180)
        sep_dom = math.hypot(dom180[0] - dom179[0], dom180[1] - dom179[1])
        assert sep_dom >= 18.0, f"[R8-F5] Live DOM #179/#180 pin separation {sep_dom:.1f} < 18.0"
        drift = math.hypot(dom180[0] - tx180, dom180[1] - ty180)
        assert drift <= 2.5, (
            f"[R8-F5] Live DOM #180 anchor {dom180} drifted {drift:.2f} units from curated bundle anchor {(tx180, ty180)}"
        )

        set_decal_mode_2d(page, "none")
        assert inspect_r8_rendered_2d_svg(page, "1-3", auto_open=False)["decalCalloutCount"] == 0
        set_decal_mode_2d(page, "batch_end")
        assert inspect_r8_rendered_2d_svg(page, "1-3", auto_open=False)["decalCalloutCount"] == 0
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f05_sec01_dom_matches_bundle_json_cad_paths_and_zero_legacy_ket_qua(
    page: Page, base_url: str
) -> None:
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid in ("1-1", "1-2", "1-3"):
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        n_parts = len(bundle["steps"][sid]["parts"])
        assert svg_info["artworkPrimitiveCount"] >= 2 * n_parts, (
            f"Step {sid} too few CAD primitives ({svg_info['artworkPrimitiveCount']} < {2 * n_parts})"
        )
        assert len(svg_info["filledArtworkPaths"]) >= n_parts
        assert svg_info["markerArrowCount"] >= 1
        assert svg_info["hasDiamond"] is True
        ratio = compute_dom_to_bundle_path_binding_ratio(svg_info, bundle["steps"][sid])
        assert ratio >= 0.80, f"Step {sid} DOM↔bundle path binding {ratio:.2f} < 0.80"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f05_sec01_dual_theme_light_dark_and_zoom_modal_cad_fidelity(
    page: Page, base_url: str
) -> None:
    try:
        set_theme(page, "light")
        light_codes = {sid: inspect_r8_rendered_2d_svg(page, sid)["codes"] for sid in ("1-1", "1-2", "1-3")}

        set_theme(page, "dark")
        for sid in ("1-1", "1-2", "1-3"):
            dark_info = inspect_r8_rendered_2d_svg(page, sid)
            assert_clean_svg_chrome_and_no_legacy(dark_info, sid)
            assert dark_info["codes"] == light_codes[sid]
            assert_svg_has_no_hardcoded_white_bg(page, f"#pdf2d-step-{sid} .diagram-2d-box svg", max_luminance=0.25)

        open_svg_2d_zoom_modal(page, "1-3")
        try:
            modal_info = inspect_r8_rendered_2d_svg(
                page, "1-3", auto_open=False, svg_selector=SVG_ZOOM_MODAL_SVG_SEL
            )
            assert_clean_svg_chrome_and_no_legacy(modal_info, "1-3-zoom")
            assert set(modal_info["codes"]) == {"G1(26)", "A2(5)", "A1(9)"}
            assert any("180" in (d["ids"] + d["text"]) for d in modal_info["decalGroups"])
        finally:
            close_zoom_modal(page, "svg2DZoomModal")
    finally:
        set_theme(page, "light")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R8-F6 — Sections 2 & 3 Torso, Arms & Fortune Meow GK Shoulders [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f06_sec02_torso_2_1_five_distinct_a3_frame_parts_and_no_cartoon_vest(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    audit = audit_bundle_step_cad_richness(bundle["steps"]["2-1"], gt["step_map"]["2-1"])
    assert audit["partCount"] == 7
    sils = audit["silhouettes"]
    a3_codes = ("A3(24)", "A3(23)", "A3(16)", "A3(8)", "A3(15)")
    a3_unique = len({sils[c]["shape_fp"] for c in a3_codes})
    assert a3_unique >= 4, (
        f"[R8-F6 ANTI-CLONE] Step 2-1 five A3(*) frame parts collapsed to {a3_unique} silhouette(s) (< 4)!"
    )
    assert audit["uniqueFullCount"] >= 6
    assert audit["uniqueShapeCount"] >= 5

    svg_info = inspect_r8_rendered_2d_svg(page, "2-1")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "2-1")
    assert set(svg_info["codes"]) == set(gt["step_part_codes"]["2-1"])
    assert svg_info["distinctDomFilledSilhouettes"] >= 5
    assert compute_dom_to_bundle_path_binding_ratio(svg_info, bundle["steps"]["2-1"]) >= 0.80
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f06_sec02_torso_2_3_2_4_2_9_multi_layer_cad_and_chest_decals(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("2-3", 9), ("2-4", 8), ("2-9", 2)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
        assert svg_info["markerArrowCount"] >= 1
        assert svg_info["hasDiamond"] is True
        if sid == "2-9":
            assert svg_info["decalCalloutCount"] >= 1, "[R8-F6] Step 2-9 chest decals missing in step mode"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f06_sec03_shoulder_3_12_twelve_distinct_gk_parts_g2_7_pin_and_e5_arches(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    audit = audit_bundle_step_cad_richness(bundle["steps"]["3-12"], gt["step_map"]["3-12"])
    assert audit["partCount"] == 12
    assert audit["uniqueFullCount"] >= 8, (
        f"[R8-F6] Step 3-12 shoulder needs >= 8 distinct full silhouettes, got {audit['uniqueFullCount']}"
    )
    assert audit["uniqueShapeCount"] >= 7, (
        f"[R8-F6] Step 3-12 shoulder needs >= 7 distinct outer shapes, got {audit['uniqueShapeCount']}"
    )
    sils = audit["silhouettes"]
    assert len({sils["A5(7)"]["shape_fp"], sils["A5(10)"]["shape_fp"], sils["A5(11)"]["shape_fp"]}) == 3
    assert sils["E5(9)"]["shape_fp"] != sils["G1(12)"]["shape_fp"]
    # G2(7) is a compact hinge pin, NOT a giant thruster bell larger than the armor flaps!
    max_flap_area = max(sils["A6(11)"]["area"], sils["A5(10)"]["area"])
    assert sils["G2(7)"]["area"] < 0.70 * max_flap_area, (
        f"[R8-F6] G2(7) hinge pin area {sils['G2(7)']['area']:.1f} >= 0.70 * max_flap ({max_flap_area:.1f})"
    )

    svg_info = inspect_r8_rendered_2d_svg(page, "3-12")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "3-12")
    assert len(svg_info["codes"]) == 12
    assert set(svg_info["codes"]) == set(gt["step_part_codes"]["3-12"])
    assert svg_info["distinctDomFilledSilhouettes"] >= 10
    assert svg_info["decalCalloutCount"] >= 1
    assert compute_dom_to_bundle_path_binding_ratio(svg_info, bundle["steps"]["3-12"]) >= 0.80
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f06_sec03_shoulder_3_13_3_14_3_15_combine_and_3_16_collar_shroud(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("3-13", 5), ("3-14", 9), ("3-15", 0), ("3-16", 4)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert len(svg_info["codes"]) == exp_n
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
        assert svg_info["markerArrowCount"] >= 1
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f06_sec03_arms_and_hands_3_2_3_10_combine_and_3_11_densest_14_parts(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("3-2", 10), ("3-10", 0), ("3-11", 14)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert len(svg_info["codes"]) == exp_n
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R8-F7 — Sections 4 & 5 Asymmetric Waist Skirts & Bell-Bottom Legs [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f07_sec04_waist_4_8_asymmetric_rl_front_skirts_zero_underpants_clone(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    audit = audit_bundle_step_cad_richness(bundle["steps"]["4-8"], gt["step_map"]["4-8"])
    assert audit["partCount"] == 8
    sils = audit["silhouettes"]
    assert sils["A1(11)"]["shape_fp"] != sils["A1(12)"]["shape_fp"], (
        "[R8-F7 ANTI-CLONE] Step 4-8 A1(11) and A1(12) MUST be genuinely asymmetric R/L front skirts!"
    )
    assert audit["uniqueFullCount"] >= 6
    assert audit["uniqueShapeCount"] >= 5

    svg_info = inspect_r8_rendered_2d_svg(page, "4-8")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "4-8")
    assert set(svg_info["codes"]) == set(gt["step_part_codes"]["4-8"])
    assert svg_info["decalCalloutCount"] >= 1
    assert compute_dom_to_bundle_path_binding_ratio(svg_info, bundle["steps"]["4-8"]) >= 0.80
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f07_sec04_waist_4_1_4_5_4_9_and_pure_combines_4_3_4_10(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("4-1", 9), ("4-3", 0), ("4-5", 7), ("4-9", 8), ("4-10", 0)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert len(svg_info["codes"]) == exp_n
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
        if sid == "4-9":
            assert svg_info["decalCalloutCount"] >= 1
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f07_sec05_leg_5_7_calf_host_frame_and_distinct_b1_b2_armor_plates(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    step57 = bundle["steps"]["5-7"]
    audit = audit_bundle_step_cad_richness(step57, gt["step_map"]["5-7"])
    assert audit["partCount"] == 6
    assert len(step57.get("hosts") or []) >= 1, "[R8-F7] Step 5-7 must depict calf host sub-assembly"

    sils = audit["silhouettes"]
    b_plates = ("B1(11)", "B1(10)", "B1(12)", "B1(9)", "B2(18)")
    b_unique = len({sils[c]["shape_fp"] for c in b_plates})
    assert b_unique >= 4, (
        f"[R8-F7 ANTI-CLONE] Step 5-7 five B1/B2 calf plates collapsed to {b_unique} lampshade silhouette(s) (< 4)!"
    )
    for b1_code in ("B1(11)", "B1(10)", "B1(12)", "B1(9)"):
        assert sils["B2(18)"]["shape_fp"] != sils[b1_code]["shape_fp"], (
            f"[R8-F7] Ankle guard B2(18) must be distinct from calf plate {b1_code}"
        )
    assert audit["uniqueFullCount"] >= 5
    assert audit["uniqueShapeCount"] >= 5

    svg_info = inspect_r8_rendered_2d_svg(page, "5-7")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "5-7")
    assert set(svg_info["codes"]) == set(gt["step_part_codes"]["5-7"])
    assert svg_info["distinctDomFilledSilhouettes"] >= 5
    assert svg_info["decalCalloutCount"] >= 1
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f07_sec05_legs_and_boots_5_2_5_9_5_10_5_12_multi_layer_cad(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("5-2", 9), ("5-9", 3), ("5-10", 5), ("5-12", 6)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
        if sid == "5-9":
            assert svg_info["decalCalloutCount"] >= 1
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f07_sec05_full_ms_combine_5_14_docking_blueprint_zero_phantoms(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    audit = audit_bundle_step_cad_richness(bundle["steps"]["5-14"], gt["step_map"]["5-14"])
    assert audit["partCount"] == 0

    svg_info = inspect_r8_rendered_2d_svg(page, "5-14")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "5-14")
    assert svg_info["calloutCount"] == 0
    assert svg_info["markerArrowCount"] >= 1
    assert svg_info["hasDiamond"] is True
    assert svg_info["artworkPrimitiveCount"] >= 4
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R8-F8 — Sections 6, 7, 8 & 9 Backpack, Bazooka, Rifle & Saber [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f08_sec06_backpack_6_1_6_6_6_7_6_9_multi_layer_cad_and_verniers(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("6-1", 7), ("6-6", 2), ("6-7", 8), ("6-9", 6)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        if sid == "6-7":
            assert audit["uniqueFullCount"] >= 5
            assert audit["uniqueShapeCount"] >= 5
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f08_sec07_bazooka_7_1_vertical_mirrored_barrel_and_receiver_halves(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    audit = audit_bundle_step_cad_richness(bundle["steps"]["7-1"], gt["step_map"]["7-1"])
    assert audit["partCount"] == 4
    sils = audit["silhouettes"]
    assert sils["D3(4)"]["shape_fp"] != sils["D3(3)"]["shape_fp"], (
        "[R8-F8 ANTI-CLONE] Bazooka receiver halves D3(4)/D3(3) must be mirrored, not cloned hairdryers!"
    )
    assert sils["D2(16)"]["shape_fp"] != sils["D3(4)"]["shape_fp"]
    elongated = [
        max(s["width"], s["height"]) / max(min(s["width"], s["height"]), 1.0)
        for s in sils.values()
    ]
    assert max(elongated) >= 1.35, (
        f"[R8-F8] Bazooka barrel/receiver silhouettes lack elongated aspect ratio: {elongated}"
    )

    svg_info = inspect_r8_rendered_2d_svg(page, "7-1")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "7-1")
    assert set(svg_info["codes"]) == {"D2(16)", "D2(15)", "D3(4)", "D3(3)"}
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f08_sec07_bazooka_7_4_7_5_weapon_decals_and_7_8_hybrid_combine(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("7-4", 8), ("7-5", 8), ("7-8", 4)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n

    try:
        set_decal_mode_2d(page, "step")
        for sid in ("7-4", "7-5"):
            svg_step = inspect_r8_rendered_2d_svg(page, sid)
            assert_clean_svg_chrome_and_no_legacy(svg_step, sid)
            assert set(svg_step["codes"]) == set(gt["step_part_codes"][sid])
            assert svg_step["decalCalloutCount"] >= 1, (
                f"[R8-F8] Step {sid} weapon decals must render in decalMode='step'"
            )
        svg_78 = inspect_r8_rendered_2d_svg(page, "7-8")
        assert_clean_svg_chrome_and_no_legacy(svg_78, "7-8")
        assert set(svg_78["codes"]) == set(gt["step_part_codes"]["7-8"])

        for mode in ("none", "batch_end"):
            set_decal_mode_2d(page, mode)
            for sid in ("7-4", "7-5"):
                svg_m = inspect_r8_rendered_2d_svg(page, sid, auto_open=False)
                assert svg_m["decalCalloutCount"] == 0, (
                    f"[R8-F8] Step {sid} outer decals must hide in decalMode={mode!r}"
                )
    finally:
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f08_sec08_beam_rifle_8_1_8_4_decals_and_8_6_pure_combine(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("8-1", 8), ("8-4", 4), ("8-6", 0)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert len(svg_info["codes"]) == exp_n
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
        if sid == "8-4":
            assert svg_info["decalCalloutCount"] >= 1
        if sid == "8-6":
            assert svg_info["markerArrowCount"] >= 1
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f08_sec09_beam_saber_9_1_hilt_and_clear_pink_blade_cad(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    audit = audit_bundle_step_cad_richness(bundle["steps"]["9-1"], gt["step_map"]["9-1"])
    assert audit["partCount"] == 2
    assert audit["uniqueShapeCount"] == 2, "Beam Saber hilt C5(20) & blade G6(1) must be distinct"

    svg_info = inspect_r8_rendered_2d_svg(page, "9-1")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "9-1")
    assert set(svg_info["codes"]) == {"C5(20)", "G6(1)"}
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R8-F9 — Sections 10, 11 & 12 Shield, Fin Funnels & Action Base [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f09_sec10_shield_10_2_eight_distinct_anatomical_parts_anti_cloning(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    audit = audit_bundle_step_cad_richness(bundle["steps"]["10-2"], gt["step_map"]["10-2"])
    assert audit["partCount"] == 8
    assert audit["uniqueFullCount"] >= 6, (
        f"[R8-F9 ANTI-CLONE] Step 10-2 shield parts must have >= 6 distinct full silhouettes, got {audit['uniqueFullCount']}"
    )
    assert audit["uniqueShapeCount"] >= 5, (
        f"[R8-F9 ANTI-CLONE] Step 10-2 shield parts must have >= 5 distinct outer shapes, got {audit['uniqueShapeCount']}"
    )
    sils = audit["silhouettes"]
    core_five = ("C4(24)", "C2(16)", "C2(11)", "C3(1)", "C3(2)")
    assert len({sils[c]["shape_fp"] for c in core_five}) == 5, (
        "[R8-F9 ANTI-CLONE] Core 5 shield parts C4(24)/C2(16)/C2(11)/C3(1)/C3(2) must all be pairwise distinct!"
    )

    svg_info = inspect_r8_rendered_2d_svg(page, "10-2")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "10-2")
    assert set(svg_info["codes"]) == set(gt["step_part_codes"]["10-2"])
    assert svg_info["distinctDomFilledSilhouettes"] >= 6
    assert svg_info["decalCalloutCount"] >= 1
    assert compute_dom_to_bundle_path_binding_ratio(svg_info, bundle["steps"]["10-2"]) >= 0.80
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f09_sec10_shield_10_3_restored_occluded_and_10_5_dense_11_parts(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("10-3", 7), ("10-5", 11), ("10-7", 5)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert len(svg_info["codes"]) == exp_n
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f09_sec11_charging_dock_11_1_11_4_and_funnel_stack_11_7(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("11-1", 2), ("11-4", 1), ("11-7", 3)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
        for bad_sig in R8_LEGACY_BLANK_RECT_SIGS:
            assert bad_sig not in svg_info["rawXml"]
        if sid == "11-7":
            assert svg_info["markerArrowCount"] >= 1
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f09_sec11_fin_funnel_11_5_tall_cathedral_blades_and_verka_decals(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    audit = audit_bundle_step_cad_richness(bundle["steps"]["11-5"], gt["step_map"]["11-5"])
    assert audit["partCount"] == 8
    assert audit["uniqueFullCount"] >= 6
    assert audit["uniqueShapeCount"] >= 5
    sils = audit["silhouettes"]
    blade_ratios = [
        (
            sils[c]["height"] / max(sils[c]["width"], 1.0),
            max(sils[c]["width"], sils[c]["height"]) / max(min(sils[c]["width"], sils[c]["height"]), 1.0),
        )
        for c in ("E1(1)", "E2(3)", "E2(2)")
    ]
    assert any(h_over_w >= 1.3 or max_min >= 1.6 for h_over_w, max_min in blade_ratios), (
        f"[R8-F9] Fin Funnel blades E1(1)/E2(3)/E2(2) look like square dominoes: {blade_ratios}"
    )

    svg_info = inspect_r8_rendered_2d_svg(page, "11-5")
    assert_clean_svg_chrome_and_no_legacy(svg_info, "11-5")
    assert set(svg_info["codes"]) == set(gt["step_part_codes"]["11-5"])
    assert svg_info["decalCalloutCount"] >= 1
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f09_sec12_action_base_12_1_13_parts_12_2_and_12_3_f3_flight_rods(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    for sid, exp_n in (("12-1", 13), ("12-2", 1), ("12-3", 4)):
        audit = audit_bundle_step_cad_richness(bundle["steps"][sid], gt["step_map"][sid])
        assert audit["partCount"] == exp_n
        svg_info = inspect_r8_rendered_2d_svg(page, sid)
        assert_clean_svg_chrome_and_no_legacy(svg_info, sid)
        assert len(svg_info["codes"]) == exp_n
        assert set(svg_info["codes"]) == set(gt["step_part_codes"][sid])
        if sid == "12-1":
            assert not any(c.startswith("BASE") for c in svg_info["codes"]), (
                "[R8-F9] 12-1 must not emit phantom data-part-code='BASE...'"
            )
            assert len(bundle["steps"]["12-1"].get("hosts") or []) >= 1 or svg_info["artworkPrimitiveCount"] >= 27
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R8-F10 — Full 96-Step Integration, `beforeprint`, Master Decal & Overlap [5 Tests]
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f10_all_96_steps_508_parts_bijection_and_global_anti_cloning_richness(
    base_url: str,
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    bundle = fetch_rx93_diagram_bundle(base_url)["data"]
    steps = bundle["steps"]
    assert len(steps) == 96

    total_parts = 0
    global_full_fps: Set[Tuple[Any, ...]] = set()
    global_shape_fps: Set[Tuple[Any, ...]] = set()
    collapsed_steps: List[str] = []

    for sid in gt["all_steps"]:
        audit = audit_bundle_step_cad_richness(steps[sid], gt["step_map"][sid])
        total_parts += audit["partCount"]
        if audit["partCount"] >= 4 and audit["uniqueShapeCount"] <= 1:
            collapsed_steps.append(sid)
        for sil in audit["silhouettes"].values():
            global_full_fps.add(sil["full_fp"])
            global_shape_fps.add(sil["shape_fp"])

    assert total_parts == 508, f"[R8-F10] Expected exact 508 parts across 96 steps, got {total_parts}"
    assert not collapsed_steps, (
        f"[R8-F10 ANTI-CLONE] Steps with >= 4 parts collapsed to <= 1 outer silhouette: {collapsed_steps}"
    )
    assert len(global_full_fps) >= 220, (
        f"[R8-F10 ANTI-CLONE] Global distinct CAD full silhouettes {len(global_full_fps)} < 220 "
        f"(legacy clipart had ~30)"
    )
    assert len(global_shape_fps) >= 180, (
        f"[R8-F10 ANTI-CLONE] Global distinct outer CAD shapes {len(global_shape_fps)} < 180 "
        f"(legacy clipart had ~13)"
    )


@pytest.mark.tier1
def test_t1_r8_f10_beforeprint_hydrates_all_96_bespoke_cad_svgs_zero_defs_id_collisions(
    page: Page, base_url: str
) -> None:
    gt = derive_rx93_kit_ground_truth(fetch_rx93_kit_json(base_url))
    switch_main_tab(page, "2d")
    page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
    wait_raf_frames(page, 3)

    summary = page.evaluate(
        """() => {
            const skeletons = document.querySelectorAll('article.pdf-sheet .pdf-sheet-skeleton').length;
            const sheets = Array.from(document.querySelectorAll('article.pdf-sheet[data-step-id]'));
            const pairs = [];
            let ketQuaCount = 0;
            const allSvgIds = [];
            for (const sh of sheets) {
                const sid = sh.getAttribute('data-step-id') || '';
                const svg = sh.querySelector('.diagram-2d-box svg');
                if (!svg) continue;
                if (svg.querySelectorAll('.bp-target-backdrop').length > 0) ketQuaCount++;
                for (const g of svg.querySelectorAll('g.bp-callout[data-part-code]')) {
                    pairs.push([sid, (g.getAttribute('data-part-code') || '').trim()]);
                }
            }
            const mountedSvgs = Array.from(document.querySelectorAll('#tab-2d svg'));
            for (const svg of mountedSvgs) {
                for (const el of svg.querySelectorAll('[id]')) {
                    const id = (el.getAttribute('id') || '').trim();
                    if (id) allSvgIds.push(id);
                }
            }
            const idCounts = {};
            const dupIds = [];
            for (const id of allSvgIds) {
                idCounts[id] = (idCounts[id] || 0) + 1;
                if (idCounts[id] === 2) dupIds.push(id);
            }
            return {
                skeletons,
                hydratedCount: document.querySelectorAll('article.pdf-sheet[data-step-id] .diagram-2d-box svg').length,
                ketQuaCount,
                pairs,
                mountedSvgCount: mountedSvgs.length,
                dupIds,
            };
        }"""
    )
    assert summary["skeletons"] == 0, f"[R8-F10] beforeprint left {summary['skeletons']} unhydrated skeletons"
    assert summary["hydratedCount"] == 96, f"[R8-F10] Expected 96 hydrated step SVGs, got {summary['hydratedCount']}"
    assert summary["ketQuaCount"] == 0, f"[R8-F10] Found {summary['ketQuaCount']} legacy KẾT QUẢ boxes!"
    dom_pairs = {(str(a), str(b)) for a, b in summary["pairs"]}
    assert len(summary["pairs"]) == 508 and dom_pairs == gt["kit_508_pairs"], (
        f"[R8-F10] Live DOM 508 bijection failed: got {len(summary['pairs'])}, "
        f"missing={len(gt['kit_508_pairs'] - dom_pairs)}, extra={len(dom_pairs - gt['kit_508_pairs'])}"
    )
    assert summary["dupIds"] == [], f"[R8-F10] Duplicate SVG <defs>/element IDs across mounted SVGs: {summary['dupIds'][:10]}"
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f10_master_decal_panel_dz01_to_dz10_cad_blueprints_and_3d_jump(
    page: Page, base_url: str
) -> None:
    try:
        panel = open_decal_master_panel_2d(page, ensure_batch_end=True)
        expect(panel).to_be_visible()

        zone_audit = page.evaluate(
            """(zoneIds) => {
                const out = [];
                for (const zid of zoneIds) {
                    const card = document.querySelector(`#decalMasterPanel [data-decal-zone-card="${zid}"]`);
                    const svg = card ? card.querySelector('svg') : null;
                    if (!svg) {
                        out.push({ zid, exists: false });
                        continue;
                    }
                    const raw = svg.outerHTML || '';
                    const maxRx = Array.from(svg.querySelectorAll('rect')).reduce((acc, el) => {
                        const v = parseFloat(el.getAttribute('rx') || '0');
                        return Number.isFinite(v) ? Math.max(acc, v) : acc;
                    }, 0);
                    const chromeFills = Array.from(svg.querySelectorAll('rect'))
                        .filter(el => !el.closest('defs'))
                        .map(el => (el.getAttribute('fill') || '').trim().toLowerCase())
                        .filter(Boolean);
                    const vectorCount = svg.querySelectorAll('path, polygon, polyline, line, circle, ellipse').length;
                    out.push({
                        zid,
                        exists: true,
                        viewBox: (svg.getAttribute('viewBox') || '').trim(),
                        hasBpVars: raw.includes('var(--bp-'),
                        maxRx,
                        chromeFills,
                        vectorCount,
                        rawXml: raw,
                    });
                }
                return out;
            }""",
            list(MASTER_DECAL_ZONE_IDS),
        )
        assert len(zone_audit) == 10
        for item in zone_audit:
            assert item["exists"] is True, f"Missing Master Decal SVG for {item['zid']}"
            assert item["viewBox"] == "0 0 680 320", f"{item['zid']} bad viewBox {item['viewBox']!r}"
            assert item["hasBpVars"] is True, f"{item['zid']} missing --bp-* vars"
            assert item["maxRx"] <= 6.0, f"{item['zid']} maxRx {item['maxRx']} > 6"
            assert item["vectorCount"] >= 6, f"{item['zid']} vector count {item['vectorCount']} < 6"
            for bad_hex in FORBIDDEN_2D_HARDCODED_LIGHT_HEXES:
                assert bad_hex not in item["chromeFills"], f"{item['zid']} forbidden hex {bad_hex}"
            ET.fromstring(item["rawXml"])

        jump_btn = page.locator('#decalMasterPanel [data-jump-3d-zone="DZ-03"]').first
        expect(jump_btn).to_be_visible()
        jump_btn.scroll_into_view_if_needed()
        jump_btn.click()
        wait_raf_frames(page, 3)
        st = call_studio_debug(page, "getState")
        assert st.get("stageMode") == "decal_pass", f"Expected 3D stageMode='decal_pass', got {st}"
        assert st.get("activeDecalZone") == "DZ-03", f"Expected activeDecalZone='DZ-03', got {st}"
    finally:
        switch_main_tab(page, "2d")
        set_decal_mode_2d(page, "step")
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f10_live_chromium_zero_overlap_across_callout_bay_header_and_decal_boxes(
    page: Page, base_url: str
) -> None:
    sample_steps = ("1-1", "1-3", "2-9", "3-11", "3-12", "4-8", "5-7", "10-2", "10-5", "11-5", "12-1")
    set_decal_mode_2d(page, "step")
    for sid in sample_steps:
        get_2d_step_svg(page, sid)
        ov = collect_r8_2d_svg_semantic_overlaps(
            page, f"#pdf2d-step-{sid} .diagram-2d-box svg", max_area_px2=0.5
        )
        assert ov["groupCount"] >= 3, f"Expected >= 3 semantic label groups on {sid}, got {ov['groupCount']}"
        assert ov["overlaps"] == [], f"[R8-F10 OVERLAP] Step {sid} overlaps: {ov['overlaps']}"
        assert ov["containmentViolations"] == [], (
            f"[R8-F10 CONTAINMENT] Step {sid} overflow: {ov['containmentViolations']}"
        )
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


@pytest.mark.tier1
def test_t1_r8_f10_bundle_js_under_1_8mb_zero_embedded_images_and_clean_xml_parity(
    page: Page, base_url: str
) -> None:
    st, hdrs, raw = http_fetch(base_url, "/bundle.js")
    assert st == 200
    body = decompress_body(hdrs, raw)
    assert 50_000 < len(body) < 1_800_000, f"[R8-F10] /bundle.js size {len(body)} B >= 1.8 MB"
    assert b"data:image/" not in body, "[R8-F10] /bundle.js must contain ZERO data:image/ strings"

    switch_main_tab(page, "2d")
    page.evaluate("() => window.dispatchEvent(new Event('beforeprint'))")
    wait_raf_frames(page, 3)

    all_xmls: List[Tuple[str, str]] = page.evaluate(
        """() => {
            const out = [];
            for (const sh of document.querySelectorAll('article.pdf-sheet[data-step-id]')) {
                const svg = sh.querySelector('.diagram-2d-box svg');
                if (svg) out.push([sh.getAttribute('data-step-id') || '?', svg.outerHTML || '']);
            }
            for (const card of document.querySelectorAll('#decalMasterPanel [data-decal-zone-card]')) {
                const svg = card.querySelector('svg');
                if (svg) out.push([card.getAttribute('data-decal-zone-card') || '?', svg.outerHTML || '']);
            }
            return out;
        }"""
    )
    assert len(all_xmls) >= 96, f"Expected >= 96 live DOM SVGs, got {len(all_xmls)}"
    for label, xml_str in all_xmls:
        try:
            ET.fromstring(xml_str)
        except ET.ParseError as exc:
            raise AssertionError(f"[R8-F10 XML] Invalid XML in SVG {label}: {exc}") from exc
    assert get_console_errors(page) == []
    assert get_page_errors(page) == []


# ===========================================================================
# R8-F11 — AI-3D Head & Shoulder Pilot (Atomic State-Aware Gate) [5 Tests]
# All 5 tests embed `ai3d_pilot` for `bash tests/e2e/run_e2e.sh -k "ai3d_pilot"`.
# ===========================================================================

@pytest.mark.tier1
def test_t1_r8_f11_ai3d_pilot_head_studio_macro_ref_jpg_integrity_and_dimensions(
    base_url: str,
) -> None:
    stats = validate_pilot_ref_jpg(PILOT_HEAD_REF, label="pilot_ref_head.jpg")
    assert stats["size"] == (1024, 1024)
    st, _, _ = http_fetch(base_url, "/pilot_ai3d/refs/pilot_ref_head.jpg")
    assert st == 404, f"[R8-F11] pilot_ref_head.jpg must NOT be publicly served (got HTTP {st})"


@pytest.mark.tier1
def test_t1_r8_f11_ai3d_pilot_shoulder_studio_macro_ref_jpg_integrity_and_dimensions(
    base_url: str,
) -> None:
    stats = validate_pilot_ref_jpg(PILOT_SHOULDER_REF, label="pilot_ref_shoulder.jpg")
    assert stats["size"] == (1024, 1024)
    st, _, _ = http_fetch(base_url, "/pilot_ai3d/refs/pilot_ref_shoulder.jpg")
    assert st == 404, f"[R8-F11] pilot_ref_shoulder.jpg must NOT be publicly served (got HTTP {st})"


@pytest.mark.tier1
def test_t1_r8_f11_ai3d_pilot_multiview_reference_pack_completeness() -> None:
    for d in (PILOT_DIR, PILOT_REFS_DIR, PILOT_RAW_DIR, PILOT_NORM_DIR, PILOT_OPT_DIR):
        assert os.path.isdir(d), f"[R8-F11] Missing Pilot directory: {d}"
    for ref_path in PILOT_MULTIVIEW_REFS:
        assert os.path.isfile(ref_path) and os.path.getsize(ref_path) > 5_000, (
            f"[R8-F11] Missing or truncated Pilot reference asset: {ref_path}"
        )
        with Image.open(ref_path) as img:
            w, h = img.size
            assert w >= 80 and h >= 80, f"[R8-F11] Tiny reference asset {ref_path}: {w}x{h}"


@pytest.mark.tier1
def test_t1_r8_f11_ai3d_pilot_head_deliverables_atomic_gltf2_and_4angle_png_gate(
    base_url: str,
) -> None:
    # Phase A (Always Active): Studio ref + HTTP 404 isolation + frozen model.glb intact
    validate_pilot_ref_jpg(PILOT_HEAD_REF, label="pilot_ref_head.jpg")
    for p in ("/pilot_ai3d/opt/head_opt.glb", "/pilot_ai3d/pilot_head.png"):
        st, _, _ = http_fetch(base_url, p)
        assert st == 404, f"[R8-F11] Pilot output {p} must NOT be publicly served (HTTP {st})"

    # Phase B (Auto-Activating on ANY Pilot artifact OR R8_REQUIRE_AI3D_PILOT=1): Strict 4/4 Gate
    strict, present = is_ai3d_pilot_strict_mode()
    if strict:
        missing = [p for p in PILOT_DELIVERABLES if not os.path.isfile(p)]
        assert not missing, (
            f"[R8-F11 ATOMIC PILOT GATE] Incomplete Pilot deliverables (present={present}, missing={missing})"
        )
        glb_stats = validate_pilot_glb_file(PILOT_OPT_HEAD_GLB, label="head_opt.glb")
        png_stats = validate_pilot_studio_png(PILOT_HEAD_PNG, label="pilot_head.png")
        assert glb_stats["meshCount"] >= 1 and png_stats["width"] >= 1000


@pytest.mark.tier1
def test_t1_r8_f11_ai3d_pilot_shoulder_deliverables_atomic_gltf2_and_4angle_png_gate(
    base_url: str,
) -> None:
    # Phase A (Always Active): Studio ref + HTTP 404 isolation
    validate_pilot_ref_jpg(PILOT_SHOULDER_REF, label="pilot_ref_shoulder.jpg")
    for p in ("/pilot_ai3d/opt/shoulder_opt.glb", "/pilot_ai3d/pilot_shoulder.png"):
        st, _, _ = http_fetch(base_url, p)
        assert st == 404, f"[R8-F11] Pilot output {p} must NOT be publicly served (HTTP {st})"

    # Phase B (Auto-Activating on ANY Pilot artifact OR R8_REQUIRE_AI3D_PILOT=1): Strict 4/4 Gate
    strict, present = is_ai3d_pilot_strict_mode()
    if strict:
        missing = [p for p in PILOT_DELIVERABLES if not os.path.isfile(p)]
        assert not missing, (
            f"[R8-F11 ATOMIC PILOT GATE] Incomplete Pilot deliverables (present={present}, missing={missing})"
        )
        glb_stats = validate_pilot_glb_file(PILOT_OPT_SHOULDER_GLB, label="shoulder_opt.glb")
        png_stats = validate_pilot_studio_png(PILOT_SHOULDER_PNG, label="pilot_shoulder.png")
        assert glb_stats["meshCount"] >= 1 and png_stats["width"] >= 1000
