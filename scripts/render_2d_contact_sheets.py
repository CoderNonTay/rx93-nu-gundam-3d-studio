#!/usr/bin/env python3
"""
Side-by-Side 2D CAD Blueprint Visual QA Contact-Sheet Renderer (Round 8 Option C)

Renders 3-column 2x DPR comparison sheets:
  [Raw Lossless Manual Scan Row | New 2D CAD SVG (Light Mode) | New 2D CAD SVG (Dark Mode)]

Uses:
  - Raw lossless 720x1280 PNG scans in /home/antigravity/manual_pages_screenshots/*.png
    (bleed-expanded quad deskew preserving edge part numbers & halftones, zero lossy WebP!)
  - Batched Bun invocation of src/manual2d.js with registerKit2DArtwork()
  - Headless Playwright Chromium at 2x DPR with real tokens.css & docs-runners.css
  - Dark-mode outer corner luminance assertion (<= 0.25)
  - Auto-pagination (--max-rows-per-sheet 5) + optional --per-step individual sheets
"""

import argparse
import json
import math
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from playwright.sync_api import sync_playwright

ROOT = Path("/home/antigravity")
DEFAULT_BUNDLE = ROOT / "public/kits/rx93-nu-verka/diagrams/bundle.json"
DEFAULT_KIT = ROOT / "public/kits/rx93-nu-verka/kit.json"
DEFAULT_OUT_DIR = ROOT / "preview_audit/2d_contact_sheets"
RAW_SCANS_DIR = ROOT / "manual_pages_screenshots"
TOKENS_CSS = ROOT / "public/styles/tokens.css"
DOCS_CSS = ROOT / "public/styles/docs-runners.css"
BUN_BIN = "/usr/local/bun/bin/bun"
ALT_P08B = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/"
    "jetski_remote_agents_3p_devbox/eddf24d5-0f3e-4176-aabc-b8e564cd0217/"
    "scratch/pages/p08b_unobstructed.png"
)

sys.path.insert(0, str(ROOT / "scripts"))
import crop_all_manual_pages as cam  # noqa: E402

PAGE_SPEC_BY_KEY = {key: (idx + 1, mode, params) for idx, (key, _src, mode, params) in enumerate(cam.PAGE_SPECS)}

# Per-page bleed expansion (left, right, top, bottom) in source 720x1280 pixels
BLEED_OVERRIDES = {
    "sec3_12_15": (18, 56, 12, 20),
    "sec3_16_sec4_01": (18, 24, 12, 28),
    "sec2_01_03": (18, 28, 12, 14),
}

# Verified vertical Y-fraction bands (top_frac, bot_frac) on deskewed scan
STEP_ROW_FRACS = {
    "1-1": (0.175, 0.385),
    "1-2": (0.345, 0.640),
    "1-3": (0.605, 0.960),
}


def load_font(size: int, bold: bool = False, mono: bool = False) -> ImageFont.FreeTypeFont:
    candidates = []
    if mono:
        candidates = [
            "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
    else:
        candidates = [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    for fp in candidates:
        if Path(fp).exists():
            try:
                return ImageFont.truetype(fp, size)
            except Exception:
                pass
    return ImageFont.load_default()


def expand_quad(quad, w_img: int, h_img: int, pad_l: int, pad_r: int, pad_t: int, pad_b: int):
    ul_x, ul_y, ll_x, ll_y, lr_x, lr_y, ur_x, ur_y = [float(v) for v in quad]

    def unit(ax, ay, bx, by):
        d = math.hypot(bx - ax, by - ay) or 1.0
        return (bx - ax) / d, (by - ay) / d

    # Edge unit vectors pointing outward from quad corners
    top_ux, top_uy = unit(ur_x, ur_y, ul_x, ul_y)      # left along top
    bot_ux, bot_uy = unit(lr_x, lr_y, ll_x, ll_y)      # left along bottom
    left_ux, left_uy = unit(ll_x, ll_y, ul_x, ul_y)    # up along left
    right_ux, right_uy = unit(lr_x, lr_y, ur_x, ur_y)  # up along right

    def clamp_pt(x, y):
        return (max(0.0, min(float(w_img), x)), max(0.0, min(float(h_img), y)))

    n_ul = clamp_pt(ul_x + top_ux * pad_l + left_ux * pad_t, ul_y + top_uy * pad_l + left_uy * pad_t)
    n_ll = clamp_pt(ll_x + bot_ux * pad_l - left_ux * pad_b, ll_y + bot_uy * pad_l - left_uy * pad_b)
    n_lr = clamp_pt(lr_x - bot_ux * pad_r - right_ux * pad_b, lr_y - bot_uy * pad_r - right_uy * pad_b)
    n_ur = clamp_pt(ur_x - top_ux * pad_r + right_ux * pad_t, ur_y - top_uy * pad_r + right_uy * pad_t)
    return (n_ul[0], n_ul[1], n_ll[0], n_ll[1], n_lr[0], n_lr[1], n_ur[0], n_ur[1])


def find_raw_scan_path(page_key: str) -> Path:
    spec = PAGE_SPEC_BY_KEY.get(page_key)
    if spec:
        num = spec[0]
        p = RAW_SCANS_DIR / f"{num:02d}_{page_key}.png"
        if p.exists():
            return p
    matches = sorted(RAW_SCANS_DIR.glob(f"*_{page_key}.png"))
    if matches:
        return matches[0]
    raise FileNotFoundError(f"Raw lossless scan not found for pageKey={page_key} in {RAW_SCANS_DIR}")


def deskew_raw_page(page_key: str, cache: dict) -> Image.Image:
    if page_key in cache:
        return cache[page_key]
    raw_path = find_raw_scan_path(page_key)
    img = Image.open(raw_path).convert("RGB")
    w_img, h_img = img.size
    spec = PAGE_SPEC_BY_KEY.get(page_key)
    if not spec:
        out = ImageOps.autocontrast(img, cutoff=0.4)
        cache[page_key] = out
        return out

    _num, mode, params = spec
    pad_l, pad_r, pad_t, pad_b = BLEED_OVERRIDES.get(page_key, (18, 24, 12, 14))

    if mode == "quad" and params:
        q = expand_quad(params, w_img, h_img, pad_l, pad_r, pad_t, pad_b)
        ul_x, ul_y, ll_x, ll_y, lr_x, lr_y, ur_x, ur_y = q
        avg_w = max(200, int(round((math.hypot(ur_x - ul_x, ur_y - ul_y) + math.hypot(lr_x - ll_x, lr_y - ll_y)) / 2.0)))
        avg_h = max(200, int(round((math.hypot(ll_x - ul_x, ll_y - ul_y) + math.hypot(lr_x - ur_x, lr_y - ur_y)) / 2.0)))
        warped = img.transform((avg_w, avg_h), Image.Transform.QUAD, q, resample=Image.Resampling.BICUBIC)
    elif mode == "rect" and params:
        x0, y0, x1, y1 = params
        box = (max(0, x0 - pad_l), max(0, y0 - pad_t), min(w_img, x1 + pad_r), min(h_img, y1 + pad_b))
        warped = img.crop(box)
    else:
        warped = img

    # Gentle readability lift preserving full halftone detail & edge callouts
    lifted = ImageOps.autocontrast(warped, cutoff=0.4)
    cache[page_key] = lifted
    return lifted


def build_page_step_index(kit: dict) -> dict:
    by_page = {}
    for sec in kit["sections"]:
        for st in sec["steps"]:
            pk = st.get("pageKey")
            if pk:
                by_page.setdefault(pk, []).append(st["step"])
    return by_page


def crop_step_reference_tile(
    step_obj: dict,
    page_step_index: dict,
    deskew_cache: dict,
    tile_w: int,
    tile_h: int,
) -> tuple[Image.Image, str]:
    step_id = step_obj["step"]
    page_key = step_obj.get("pageKey", "sec1")
    extra_keys = step_obj.get("extraPageKeys") or []

    # Optional unobstructed 3-2 scan override
    if step_id == "3-2" and ALT_P08B.exists():
        raw_alt = Image.open(ALT_P08B).convert("RGB")
        crop_img = ImageOps.autocontrast(raw_alt, cutoff=0.4)
        src_label = "p08b_unobstructed.png"
    else:
        page_img = deskew_raw_page(page_key, deskew_cache)
        pw, ph = page_img.size
        if step_id in STEP_ROW_FRACS:
            y0_f, y1_f = STEP_ROW_FRACS[step_id]
        else:
            siblings = page_step_index.get(page_key, [step_id])
            k = max(1, len(siblings))
            idx = siblings.index(step_id) if step_id in siblings else 0
            starts_sec = siblings[0].endswith("-1") or siblings[0] == "3-2"
            y_start = 0.19 if starts_sec else 0.02
            y_end = 0.96
            band = (y_end - y_start) / k
            y0_f = max(0.0, y_start + idx * band - 0.035)
            y1_f = min(1.0, y_start + (idx + 1) * band + 0.035)
        crop_img = page_img.crop((0, int(round(ph * y0_f)), pw, int(round(ph * y1_f))))
        src_label = find_raw_scan_path(page_key).name

        # Multi-page step stitching (e.g. 6-9, 12-3)
        if extra_keys:
            extra_img = deskew_raw_page(extra_keys[0], deskew_cache)
            ew, eh = extra_img.size
            if step_id == "6-9":
                extra_crop = extra_img.crop((0, 0, ew, int(round(eh * 0.38))))
            else:
                extra_crop = extra_img.crop((0, int(round(eh * 0.04)), ew, int(round(eh * 0.96))))
            # Stitch side-by-side normalized to matching height
            target_h = max(crop_img.height, extra_crop.height)
            c1 = crop_img.resize((max(1, int(round(crop_img.width * target_h / crop_img.height))), target_h), Image.Resampling.LANCZOS)
            c2 = extra_crop.resize((max(1, int(round(extra_crop.width * target_h / extra_crop.height))), target_h), Image.Resampling.LANCZOS)
            stitched = Image.new("RGB", (c1.width + 12 + c2.width, target_h), (236, 238, 242))
            stitched.paste(c1, (0, 0))
            stitched.paste(c2, (c1.width + 12, 0))
            crop_img = stitched
            src_label = f"{src_label} + {find_raw_scan_path(extra_keys[0]).name}"

    # Letterbox-fit (preserving aspect ratio, zero stretching!) onto neutral mat #ECEEF2
    mat = Image.new("RGB", (tile_w, tile_h), (236, 238, 242))
    pad = 12
    avail_w = tile_w - pad * 2
    avail_h = tile_h - pad * 2
    scale = min(avail_w / max(1, crop_img.width), avail_h / max(1, crop_img.height))
    nw = max(1, int(round(crop_img.width * scale)))
    nh = max(1, int(round(crop_img.height * scale)))
    resized = crop_img.resize((nw, nh), Image.Resampling.LANCZOS)
    mat.paste(resized, ((tile_w - nw) // 2, (tile_h - nh) // 2))
    return mat, src_label


def batch_extract_svgs(kit_path: Path, bundle_path: Path, step_ids: list[str], decal_mode: str) -> dict:
    js_code = r"""
import fs from 'node:fs';
import { registerKit2DArtwork, render2DAssemblyDiagramSVG } from '/home/antigravity/src/manual2d.js';

const [kitPath, bundlePath, decalMode, stepsJson] = process.argv.slice(-4);
const kit = JSON.parse(fs.readFileSync(kitPath, 'utf8'));
const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8'));
const stepIds = JSON.parse(stepsJson);

registerKit2DArtwork('rx93-nu-verka', bundle);
const stepMap = new Map();
for (const sec of kit.sections) {
  for (const st of sec.steps) stepMap.set(st.step, st);
}

const out = {};
for (const sid of stepIds) {
  const st = stepMap.get(sid);
  if (!st) continue;
  const svg = render2DAssemblyDiagramSVG(st, kit.runners, {
    kitId: 'rx93-nu-verka',
    decalMode,
    showFooterPills: false,
    brandBadge: "FARMER'S CREATION 2D BLUEPRINT",
    stepDecalOverlays: kit.stepDecalOverlays,
    stepDecalNotes: kit.stepDecalNotes,
    internalDecalTraps: kit.internalDecalTraps,
  });
  let pieces = 0;
  for (const [, , q] of st.parts) pieces += Number(q || 1);
  out[sid] = {
    svg,
    title: st.title || '',
    pageKey: st.pageKey || '',
    partCount: st.parts.length,
    pieceCount: pieces,
  };
}
process.stdout.write(JSON.stringify(out));
"""
    proc = subprocess.run(
        [BUN_BIN, "-e", js_code, str(kit_path), str(bundle_path), decal_mode, json.dumps(step_ids)],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Bun SVG extraction failed (exit {proc.returncode}):\n{proc.stderr}")
    return json.loads(proc.stdout)


def check_dark_corner_luminance(img: Image.Image, step_id: str) -> float:
    rgb = img.convert("RGB")
    w, h = rgb.size
    pts = [(6, 6), (w - 7, 6), (6, h - 7), (w - 7, h - 7)]
    lums = []
    for x, y in pts:
        r, g, b = rgb.getpixel((x, y))
        lums.append((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255.0)
    max_lum = max(lums)
    if max_lum > 0.25:
        raise AssertionError(
            f"Dark mode corner luminance too bright on step {step_id}: {max_lum:.3f} > 0.25 (corners={lums})"
        )
    return max_lum


def render_svgs_with_playwright(svg_map: dict, step_ids: list[str], dpr: float) -> dict:
    tokens_css = TOKENS_CSS.read_text(encoding="utf-8")
    docs_css = DOCS_CSS.read_text(encoding="utf-8")
    html_shell = f"""<!doctype html>
<html lang="vi" data-theme="light">
<head>
<meta charset="utf-8">
<style>{tokens_css}\n{docs_css}
html, body {{ margin: 0; padding: 0; background: var(--bp-canvas); }}
#shot {{ width: 680px; height: 270px; border: none; border-radius: 0; overflow: hidden; background: var(--bp-canvas); }}
#shot > svg {{ width: 680px; height: 270px; display: block; }}
</style>
</head>
<body><div class="svg-paper-frame" id="shot"></div></body>
</html>"""

    rendered = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 720, "height": 320}, device_scale_factor=dpr)
        page = context.new_page()
        page.set_content(html_shell, wait_until="domcontentloaded")

        for sid in step_ids:
            svg = svg_map[sid]["svg"]
            page.evaluate("(s) => { document.getElementById('shot').innerHTML = s; }", svg)

            page.evaluate("() => { document.documentElement.dataset.theme = 'light'; }")
            light_bytes = page.locator("#shot").screenshot(type="png")

            page.evaluate("() => { document.documentElement.dataset.theme = 'dark'; }")
            dark_bytes = page.locator("#shot").screenshot(type="png")

            from io import BytesIO
            light_img = Image.open(BytesIO(light_bytes)).convert("RGB")
            dark_img = Image.open(BytesIO(dark_bytes)).convert("RGB")
            dark_lum = check_dark_corner_luminance(dark_img, sid)
            rendered[sid] = (light_img, dark_img, dark_lum)

        browser.close()
    return rendered


def compose_sheet(
    rows: list[dict],
    banner_title: str,
    banner_meta: str,
    tile_w: int,
    tile_h: int,
) -> Image.Image:
    gap = 16
    margin = 16
    banner_h = 62
    col_hdr_h = 34
    row_hdr_h = 34
    row_gap = 16

    sheet_w = margin * 2 + tile_w * 3 + gap * 2
    sheet_h = banner_h + col_hdr_h + margin + len(rows) * (row_hdr_h + tile_h + row_gap)

    canvas = Image.new("RGB", (sheet_w, sheet_h), (242, 243, 245))
    draw = ImageDraw.Draw(canvas)

    f_banner = load_font(22, bold=True)
    f_meta = load_font(14, mono=True)
    f_col = load_font(15, bold=True)
    f_row = load_font(15, bold=True)
    f_row_meta = load_font(13, mono=True)

    # Top dark banner with Signal Vermilion accent strip
    draw.rectangle([0, 0, sheet_w, banner_h], fill=(20, 23, 28))
    draw.rectangle([0, banner_h - 4, sheet_w, banner_h], fill=(229, 72, 43))
    draw.text((margin, 14), banner_title, fill=(238, 240, 244), font=f_banner)
    draw.text((margin, 41), banner_meta, fill=(156, 166, 184), font=f_meta)

    # Column headers
    col_y = banner_h
    col_labels = [
        "1. RAW LOSSLESS MANUAL SCAN (UNCLIPPED)",
        "2. NEW 2D CAD BLUEPRINT — TITANIUM MATTE LIGHT",
        "3. NEW 2D CAD BLUEPRINT — GRAPHITE DARK",
    ]
    col_bgs = [(232, 234, 238), (255, 255, 255), (23, 27, 34)]
    col_fgs = [(20, 23, 28), (20, 23, 28), (238, 240, 244)]
    for ci in range(3):
        cx = margin + ci * (tile_w + gap)
        draw.rectangle([cx, col_y + 4, cx + tile_w, col_y + col_hdr_h], fill=col_bgs[ci], outline=(184, 192, 204), width=1)
        draw.text((cx + 12, col_y + 10), col_labels[ci], fill=col_fgs[ci], font=f_col)

    y_cur = banner_h + col_hdr_h + margin
    for r in rows:
        # Row header bar
        draw.rectangle([margin, y_cur, sheet_w - margin, y_cur + row_hdr_h], fill=(230, 233, 239), outline=(184, 192, 204), width=1)
        draw.rectangle([margin, y_cur, margin + 6, y_cur + row_hdr_h], fill=(229, 72, 43))
        row_title = f"STEP {r['step']}  •  {r['title']}"
        row_right = f"{r['partCount']} tuples / {r['pieceCount']} pcs  •  Source: {r['sourceLabel']}  •  DarkLum={r['darkLum']:.3f}"
        draw.text((margin + 16, y_cur + 8), row_title, fill=(20, 23, 28), font=f_row)
        rbbox = draw.textbbox((0, 0), row_right, font=f_row_meta)
        rw = rbbox[2] - rbbox[0]
        draw.text((sheet_w - margin - rw - 12, y_cur + 10), row_right, fill=(92, 101, 116), font=f_row_meta)

        y_tiles = y_cur + row_hdr_h
        for ci, tile in enumerate([r["rawImg"], r["lightImg"], r["darkImg"]]):
            cx = margin + ci * (tile_w + gap)
            canvas.paste(tile, (cx, y_tiles))
            draw.rectangle([cx, y_tiles, cx + tile_w - 1, y_tiles + tile_h - 1], outline=(184, 192, 204), width=1)

        y_cur = y_tiles + tile_h + row_gap

    return canvas


def main():
    parser = argparse.ArgumentParser(description="Render 2x DPR Side-by-Side 2D CAD Contact Sheets")
    parser.add_argument("--section", action="append", default=[], help="Section to render (e.g. sec01)")
    parser.add_argument("--steps", default="", help="Comma-separated step IDs (e.g. 1-1,1-2,1-3)")
    parser.add_argument("--all", action="store_true", help="Render all steps present in bundle.json")
    parser.add_argument("--bundle", type=Path, default=DEFAULT_BUNDLE)
    parser.add_argument("--kit", type=Path, default=DEFAULT_KIT)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument("--decal-mode", default="step", choices=["step", "none", "batch_end"])
    parser.add_argument("--dpr", type=float, default=2.0)
    parser.add_argument("--max-rows-per-sheet", type=int, default=5)
    parser.add_argument("--per-step", action="store_true", help="Also write individual <step>_compare.png sheets")
    args = parser.parse_args()

    kit = json.loads(args.kit.read_text(encoding="utf-8"))
    bundle = json.loads(args.bundle.read_text(encoding="utf-8"))
    bundle_steps = bundle.get("steps", {})
    page_step_index = build_page_step_index(kit)

    step_lookup = {}
    sec_to_steps = {}
    for s_idx, sec in enumerate(kit["sections"]):
        s_tag = f"sec{s_idx + 1:02d}"
        sec_to_steps[s_tag] = []
        for st in sec["steps"]:
            step_lookup[st["step"]] = (s_tag, sec.get("name", s_tag), st)
            sec_to_steps[s_tag].append(st["step"])

    selected_groups = []  # list of (group_tag, group_title, [step_ids])
    if args.steps:
        ids = [s.strip() for s in args.steps.split(",") if s.strip()]
        if not ids:
            raise SystemExit("No step IDs specified for --steps")
        unknown_kit = [sid for sid in ids if sid not in step_lookup]
        if unknown_kit:
            raise SystemExit(f"Unknown step ID(s) not in {args.kit}: {', '.join(unknown_kit)}")
        missing_bundle = [sid for sid in ids if sid not in bundle_steps]
        if missing_bundle:
            raise SystemExit(f"Step ID(s) not found in {args.bundle}: {', '.join(missing_bundle)}")
        selected_groups.append(("custom", f"Steps {', '.join(ids)}", ids))
    elif args.section:
        for raw in args.section:
            for tok in raw.split(","):
                t = tok.strip().lower().replace(".json", "")
                if not t.startswith("sec"):
                    try:
                        t = f"sec{int(t):02d}"
                    except ValueError:
                        raise SystemExit(f"Unknown section: {raw}")
                elif len(t) == 4:
                    t = f"sec0{t[3:]}"
                if t not in sec_to_steps:
                    raise SystemExit(f"Unknown section: {raw}")
                ids = [sid for sid in sec_to_steps[t] if sid in bundle_steps]
                if not ids:
                    raise SystemExit(f"No steps for {t} found in {args.bundle}")
                sec_name = step_lookup[ids[0]][1]
                selected_groups.append((t, f"{t.upper()} — {sec_name}", ids))
    elif args.all:
        for s_tag, s_ids in sec_to_steps.items():
            ids = [sid for sid in s_ids if sid in bundle_steps]
            if ids:
                sec_name = step_lookup[ids[0]][1]
                selected_groups.append((s_tag, f"{s_tag.upper()} — {sec_name}", ids))
    else:
        raise SystemExit("Specify --section sec01, --steps 1-1,1-2, or --all")

    all_ids = []
    for _g, _t, ids in selected_groups:
        for sid in ids:
            if sid not in all_ids:
                all_ids.append(sid)

    svg_map = batch_extract_svgs(args.kit, args.bundle, all_ids, args.decal_mode)
    pw_rendered = render_svgs_with_playwright(svg_map, all_ids, args.dpr)

    tile_w = int(round(680 * args.dpr))
    tile_h = int(round(270 * args.dpr))
    deskew_cache = {}
    args.out_dir.mkdir(parents=True, exist_ok=True)

    written = []
    for g_tag, g_title, ids in selected_groups:
        rows = []
        for sid in ids:
            _stag, _sname, st_obj = step_lookup[sid]
            raw_tile, src_label = crop_step_reference_tile(st_obj, page_step_index, deskew_cache, tile_w, tile_h)
            light_img, dark_img, dark_lum = pw_rendered[sid]
            meta = svg_map[sid]
            row = {
                "step": sid,
                "title": meta["title"],
                "partCount": meta["partCount"],
                "pieceCount": meta["pieceCount"],
                "sourceLabel": src_label,
                "rawImg": raw_tile,
                "lightImg": light_img,
                "darkImg": dark_img,
                "darkLum": dark_lum,
            }
            rows.append(row)

            if args.per_step:
                step_sheet = compose_sheet(
                    [row],
                    f"RX-93 2D CAD QA — STEP {sid} ({args.decal_mode.upper()})",
                    f"{g_title}  |  DPR={args.dpr}x  |  Panel={tile_w}x{tile_h}  |  Decal={args.decal_mode}",
                    tile_w,
                    tile_h,
                )
                step_out = args.out_dir / f"{sid}_compare.png"
                step_sheet.save(step_out, format="PNG", optimize=True)
                written.append((step_out, step_sheet.size))

        # Group contact sheet(s) with auto-pagination
        max_r = max(1, args.max_rows_per_sheet)
        pages = [rows[i : i + max_r] for i in range(0, len(rows), max_r)]
        for pi, chunk in enumerate(pages):
            suffix = "_contact_sheet.png" if len(pages) == 1 else f"_p{pi + 1}.png"
            out_path = args.out_dir / f"{g_tag}{suffix}"
            step_range = f"{chunk[0]['step']}..{chunk[-1]['step']}" if len(chunk) > 1 else chunk[0]["step"]
            page_note = f" (Page {pi + 1}/{len(pages)})" if len(pages) > 1 else ""
            sheet = compose_sheet(
                chunk,
                f"RX-93 2D CAD CONTACT SHEET — {g_title}{page_note}",
                f"Steps: {step_range}  |  Decal Mode: {args.decal_mode}  |  DPR: {args.dpr}x  |  Panel: {tile_w}x{tile_h}",
                tile_w,
                tile_h,
            )
            sheet.save(out_path, format="PNG", optimize=True)
            written.append((out_path, sheet.size))

    for fp, (w, h) in written:
        print(f"[2D-QA-SHEET] wrote {fp} ({w}x{h}, {fp.stat().st_size} B)")


if __name__ == "__main__":
    main()
