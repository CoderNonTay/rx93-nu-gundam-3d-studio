#!/usr/bin/env python3
"""
Adobe Scan / Flatbed Studio PDF Pipeline for RX-93 Nu Gundam Double Fin Funnel Manual.
Crops, deskews, illumination-normalizes, and surgically removes outer dark book borders
and clean-margin corner thumbs for all 37 unobstructed manual page spreads into crisp
WebP files in /home/antigravity/public/manuals/ and packs them into
/home/antigravity/src/manualPack.json.

Pure Pillow implementation (no numpy/cv2 required).
"""

import base64
from collections import deque
import json
import math
from pathlib import Path
from PIL import (
    Image,
    ImageDraw,
    ImageEnhance,
    ImageFilter,
    ImageMath,
)

SRC_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/"
    "jetski_remote_agents_3p_devbox/eddf24d5-0f3e-4176-aabc-b8e564cd0217/"
    "scratch/pages"
)
OUT_DIR = Path("/home/antigravity/public/manuals")
PACK_PATH = Path("/home/antigravity/src/manualPack.json")

MAX_WIDTH = 620
PDF_PAD = 20
WEBP_QUALITY = 72
COLOR_KEYS = {"cover", "runners_d"}

# Verified blank-margin corner thumb wedges (strictly over empty white margin)
# Format: pageKey -> list of (corner_name, frac_x, frac_y)
EXTRA_CORNER_CLEAN = {
    "runners_a": [("br", 0.12, 0.075)],
    "runners_b": [("br", 0.34, 0.055)],
    "runners_c": [("bl", 0.28, 0.065)],
    "sec3_12_15": [("bl", 0.10, 0.12)],
    "sec4_02_04": [("bl", 0.12, 0.12)],
    "sec5_06_08": [("br", 0.28, 0.065)],
    "sec5_13_14": [("bl", 0.14, 0.14)],
    "sec6_06_09": [("bl", 0.12, 0.12)],
    "sec7_01_02": [("bl", 0.12, 0.12)],
    "sec12_03b": [("bl", 0.22, 0.14)],
}

# Each entry: (pageKey, source_png, mode, params)
# mode == 'quad': (ul_x, ul_y, ll_x, ll_y, lr_x, lr_y, ur_x, ur_y)
# mode == 'rect': (x0, y0, x1, y1)
# mode == 'cover': custom upright rotation + seamless studio obsidian blend
PAGE_SPECS = [
    ("cover", "p35_cover.png", "cover", None),
    # Runner charts (4 pages)
    ("runners_a", "p01_runners_1.png", "quad", (96, 316, 4, 994, 554, 994, 554, 304)),
    ("runners_b", "p02_runners_2.png", "quad", (200, 362, 124, 1044, 716, 1034, 716, 362)),
    ("runners_c", "p03_runners_3.png", "quad", (134, 286, 4, 972, 554, 996, 598, 284)),
    ("runners_d", "p04_runners_4_decals.png", "rect", (48, 62, 714, 962)),
    # Section 1: Head (1-1, 1-2, 1-3) — preserve full top runner list & A1(9) on right
    ("sec1", "p05_sec1_head.png", "quad", (118, 238, 2, 954, 538, 1002, 580, 224)),
    # Section 2: Torso
    ("sec2_01_03", "p06_sec2_torso_a.png", "quad", (174, 290, 120, 1042, 718, 1040, 718, 284)),
    ("sec2_04_08", "p07_sec2_torso_b.png", "quad", (116, 250, 2, 988, 534, 1026, 588, 250)),
    # Section 2 end + Section 3 start (2-9, 2-10, 3-2)
    ("sec2_09_10_sec3_02", "p08_sec3_arms_a.png", "quad", (90, 300, 44, 1028, 712, 1026, 616, 290)),
    # Section 3: Arms & Shoulders
    ("sec3_03_07", "p09_sec3_arms_b.png", "quad", (96, 242, 2, 974, 516, 1014, 574, 246)),
    ("sec3_08_11", "p10b_unobstructed.png", "quad", (344, 270, 274, 1008, 720, 1022, 720, 276)),
    ("sec3_12_15", "p11_sec3_arms_d.png", "quad", (108, 246, 2, 956, 512, 1042, 608, 274)),
    ("sec3_16_sec4_01", "p12_sec4_waist_a.png", "quad", (194, 288, 138, 1014, 718, 1008, 684, 292)),
    # Section 4: Waist & Skirts
    ("sec4_02_04", "p13_sec4_waist_b.png", "quad", (186, 208, 2, 896, 564, 1012, 656, 252)),
    ("sec4_05_08", "p14_sec4_waist_c.png", "quad", (150, 254, 90, 994, 718, 1002, 656, 264)),
    ("sec4_09_10_sec5_01_02", "p15_sec5_legs_a.png", "quad", (182, 144, 2, 862, 544, 972, 656, 180)),
    # Section 5: Legs & Feet + Body Combine
    ("sec5_03_05", "p16_sec5_legs_b.png", "quad", (160, 240, 96, 992, 718, 1018, 678, 244)),
    ("sec5_06_08", "p17_sec5_legs_c.png", "quad", (132, 152, 2, 862, 506, 952, 606, 184)),
    ("sec5_09_12", "p18b_unobstructed.png", "quad", (322, 240, 252, 972, 720, 1018, 720, 246)),
    ("sec5_13_14", "p20_sec6_body.png", "quad", (126, 174, 0, 882, 496, 988, 630, 198)),
    # Section 6: Backpack & Verniers
    ("sec6_01_05", "p21_sec7_backpack_a.png", "quad", (236, 202, 114, 996, 720, 1046, 720, 208)),
    ("sec6_06_09", "p22_sec7_backpack_b.png", "quad", (136, 202, 2, 906, 486, 1012, 618, 236)),
    ("sec6_10_12", "p22b_backpack_right.png", "quad", (374, 228, 262, 1000, 720, 1030, 720, 230)),
    # Section 7: New Hyper Bazooka
    ("sec7_01_02", "p23_sec8_bazooka_a.png", "quad", (96, 148, 2, 852, 436, 952, 580, 168)),
    ("sec7_03_05", "p24_sec8_bazooka_b.png", "quad", (194, 194, 120, 982, 720, 992, 708, 190)),
    ("sec7_06_08", "p25b_bazooka_end.png", "quad", (182, 144, 2, 832, 472, 958, 656, 182)),
    # Section 8 & 9: Beam Rifle & Saber
    ("sec8_01_03", "p26_sec9_rifle.png", "quad", (222, 188, 100, 988, 720, 1002, 720, 210)),
    ("sec8_04_06_sec9", "p26b_rifle_end_sec9.png", "quad", (176, 114, 2, 812, 510, 942, 660, 162)),
    # Section 10: Shield & Missiles
    ("sec10_01_03", "p27_sec10_shield.png", "quad", (210, 198, 114, 994, 720, 1004, 708, 216)),
    ("sec10_04_07", "p28c_sec11_unobstructed.png", "quad", (120, 114, 2, 832, 486, 908, 616, 142)),
    # Section 11: 12 Double Fin Funnels
    ("sec11_01_03", "p28b_sec11_start.png", "quad", (194, 104, 104, 942, 720, 952, 720, 112)),
    ("sec11_04_06", "p29_sec11_funnels_b.png", "quad", (160, 174, 2, 858, 486, 952, 616, 212)),
    ("sec11_07", "p30b_funnels_base.png", "quad", (184, 238, 90, 1012, 716, 1068, 678, 282)),
    # Section 12: Action Base, Equip & Modes
    ("sec12_01", "p31b_stand_left.png", "quad", (176, 104, 2, 792, 516, 892, 666, 128)),
    ("sec12_02", "p32_sec12_equip.png", "quad", (194, 128, 100, 938, 716, 982, 698, 176)),
    ("sec12_03", "p33_modes_a.png", "quad", (186, 104, 2, 792, 476, 916, 662, 152)),
    ("sec12_03b", "p34b_flight_rods.png", "quad", (90, 134, 0, 834, 446, 934, 596, 174)),
]


def dist(ax, ay, bx, by):
    return math.hypot(bx - ax, by - ay)


def estimate_paper_illumination(gray: Image.Image) -> Image.Image:
    """
    Estimate smooth local paper illumination via morphological rolling-ball:
    downscale 4x -> MaxFilter(9) erases ink & halftone drawings -> GaussianBlur -> upscale.
    """
    w, h = gray.size
    sw = max(32, w // 4)
    sh = max(32, h // 4)
    small = gray.resize((sw, sh), Image.Resampling.BILINEAR)
    paper = small.filter(ImageFilter.MaxFilter(9))
    paper = paper.filter(ImageFilter.GaussianBlur(radius=9))
    return paper.resize((w, h), Image.Resampling.BICUBIC)


def divide_illumination(channel: Image.Image, bg: Image.Image) -> Image.Image:
    """Flatbed division: out = clamp(int(channel * 255 / max(bg, 1)), 0, 255)."""
    return ImageMath.lambda_eval(
        lambda args: args["convert"](
            args["min"](
                args["int"](
                    args["float"](args["a"]) * 255.0 / args["max"](args["float"](args["b"]), 1.0)
                ),
                255,
            ),
            "L",
        ),
        a=channel,
        b=bg,
    )


def build_bw_scan_lut(black_pt=22, white_pt=234, gamma=1.22):
    """
    Smooth Adobe Scan LUT:
      - <= black_pt -> rich ink black (0)
      - >= white_pt -> pure flatbed white (255, #FFFFFF)
      - midtones    -> smooth halftone grayscale preserving faint & shaded Gunpla lines
    """
    lut = []
    span = float(white_pt - black_pt)
    for v in range(256):
        if v <= black_pt:
            lut.append(0)
        elif v >= white_pt:
            lut.append(255)
        else:
            t = (v - black_pt) / span
            out = int(round((t ** gamma) * 255.0))
            lut.append(max(0, min(255, out)))
    return lut


BW_SCAN_LUT = build_bw_scan_lut(black_pt=22, white_pt=234, gamma=1.22)


def erase_outer_dark_artifacts(scan_l: Image.Image, key: str) -> Image.Image:
    """
    Surgical full-resolution perimeter book-border & corner-thumb eraser:
    - Uses MaxFilter(5) at full resolution so 1-4px thin printed panel lines,
      runner header letters (A1 A2 C3...), and part callouts (A1(9), B3(1)) turn
      pure white and act as hard barriers that BFS can NEVER cross.
    - Flood-fills strictly through solid thick dark outer book borders / gutters
      (thick < 165) starting from the outermost 3px rim, bounded tightly to the outer
      26px book margin (plus verified empty-margin thumb corners).
    - Dilates erased border mask by only 2px (MaxFilter(5)) so printed content
      sitting cleanly behind the white moat stays 100% crisp and complete!
    """
    w, h = scan_l.size
    # Morphological opening of white (erodes dark by 2px on each side):
    # Completely erases 1-4px ink strokes & text while preserving >= 6px thick dark book borders!
    thick = scan_l.filter(ImageFilter.MaxFilter(5))
    s_px = scan_l.load()
    t_px = thick.load()

    # Tight outer margin limits:
    # - left/right kept strict (<= 19px) so close edge diagrams (e.g. sec5_13_14 leg tip) stay 100% intact
    # - bottom slightly deeper (<= 42px) to remove the thick black horizontal book bottom margin cleanly
    mx = min(19, int(w * 0.036))
    my_top = min(24, int(h * 0.034))
    my_bot = min(44, int(h * 0.058))
    extra_corners = EXTRA_CORNER_CLEAN.get(key, [])

    def in_extra_corner(x, y):
        for cname, fx, fy in extra_corners:
            cx_lim = int(w * fx)
            cy_lim = int(h * fy)
            if cname == "bl" and x < cx_lim and y >= h - cy_lim:
                return True
            if cname == "br" and x >= w - cx_lim and y >= h - cy_lim:
                return True
            if cname == "tl" and x < cx_lim and y < cy_lim:
                return True
            if cname == "tr" and x >= w - cx_lim and y < cy_lim:
                return True
        return False

    def in_clean_zone(x, y):
        if x < mx or x >= w - mx or y < my_top or y >= h - my_bot:
            return True
        return in_extra_corner(x, y)

    visited = bytearray(w * h)
    q = deque()

    def seed(x, y):
        idx = y * w + x
        if visited[idx]:
            return
        if t_px[x, y] < 195 or s_px[x, y] < 185:
            visited[idx] = 1
            q.append((x, y))

    # Seed along outer 4px perimeter ring
    for ring in range(4):
        for x in range(w):
            seed(x, ring)
            seed(x, h - 1 - ring)
        for y in range(h):
            seed(ring, y)
            seed(w - 1 - ring, y)

    # Also seed wide horizontal black book-bottom margin bars (thick dark span >= 40% of page width)
    for y in range(h - my_bot, h):
        dark_xs = [x for x in range(w) if t_px[x, y] < 165]
        if len(dark_xs) >= int(w * 0.40) or y >= h - 18:
            for x in dark_xs:
                seed(x, y)
    for cname, fx, fy in extra_corners:
        cx_lim = int(w * fx)
        cy_lim = int(h * fy)
        xs = range(0, cx_lim) if cname in ("bl", "tl") else range(w - cx_lim, w)
        ys = range(h - cy_lim, h) if cname in ("bl", "br") else range(0, cy_lim)
        for y in ys:
            for x in xs:
                if s_px[x, y] < 215:
                    visited[y * w + x] = 1
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and in_clean_zone(nx, ny):
                    near_rim = nx < 6 or nx >= w - 6 or ny < 8 or ny >= h - 10
                    if t_px[nx, ny] < 195 or (near_rim and s_px[nx, ny] < 210):
                        visited[idx] = 1
                        q.append((nx, ny))

    mask = Image.new("L", (w, h), 0)
    m_px = mask.load()
    for y in range(h):
        row_off = y * w
        for x in range(w):
            if visited[row_off + x]:
                m_px[x, y] = 255

    # Dilate by 2px (MaxFilter(5) at full-res) to remove the 2px border edge eroded by MaxFilter(5)
    mask = mask.filter(ImageFilter.MaxFilter(5))

    out = scan_l.copy()
    white = Image.new("L", (w, h), 255)
    out.paste(white, (0, 0), mask)

    # On runner chart pages (runners_a/b/c), wipe curved top/bottom printed page border arcs
    # strictly in the empty top/bottom 4.5% book margin where no runner sprues exist
    if key in ("runners_a", "runners_b", "runners_c"):
        dr_r = ImageDraw.Draw(out)
        top_cut = int(h * 0.048)
        bot_cut = int(h * 0.032)
        dr_r.rectangle([0, 0, w - 1, top_cut], fill=255)
        dr_r.rectangle([0, h - bot_cut, w - 1, h - 1], fill=255)
        dr_r.rectangle([0, 0, int(w * 0.055), int(h * 0.32)], fill=255)

    # Ensure outermost 4px rim is pure white
    dr = ImageDraw.Draw(out)
    for r in range(4):
        dr.rectangle([r, r, w - 1 - r, h - 1 - r], outline=255)

    return out


def flatbed_scan_bw(im: Image.Image, key: str) -> Image.Image:
    """Convert photographed B&W manual page into pure-white flatbed PDF scan."""
    gray = im.convert("L")
    bg = estimate_paper_illumination(gray)
    norm = divide_illumination(gray, bg)
    # Apply smooth Adobe Scan halftone LUT (paper -> 255, smooth 3D shading preserved)
    scanned = norm.point(BW_SCAN_LUT)
    # Surgically erase outer black curved book borders, gutter shadows & corner thumbs
    scanned = erase_outer_dark_artifacts(scanned, key)
    # Gentle ink-selective sharpening so part numbers (A1(13), G6(8)) are razor-crisp
    scanned = scanned.filter(ImageFilter.UnsharpMask(radius=0.8, percent=70, threshold=6))
    return scanned


def flatbed_scan_color_decal(im: Image.Image, key: str) -> Image.Image:
    """Color-preserving flatbed scan for the runners_d decal sheet."""
    rgb = im.convert("RGB")
    gray = rgb.convert("L")
    bg = estimate_paper_illumination(gray)

    r, g, b = rgb.split()
    r = divide_illumination(r, bg)
    g = divide_illumination(g, bg)
    b = divide_illumination(b, bg)

    # Gentle LUT snapping pale paper >= 230 to pure white while keeping colored decals vivid
    decal_lut = build_bw_scan_lut(black_pt=14, white_pt=230, gamma=1.10)
    r = r.point(decal_lut)
    g = g.point(decal_lut)
    b = b.point(decal_lut)

    out = Image.merge("RGB", (r, g, b))
    # Clean any stray perimeter dark spine slivers via mask from luminance
    lum = out.convert("L")
    cleaned_lum = erase_outer_dark_artifacts(lum, key)
    # Where cleaned_lum became 255 while lum was < 220, paint pure white in RGB
    w, h = out.size
    l_px = lum.load()
    c_px = cleaned_lum.load()
    o_px = out.load()
    for y in range(h):
        for x in range(w):
            if c_px[x, y] == 255 and l_px[x, y] < 220:
                o_px[x, y] = (255, 255, 255)

    out = ImageEnhance.Color(out).enhance(1.14)
    out = out.filter(ImageFilter.UnsharpMask(radius=0.8, percent=70, threshold=6))
    return out


def frame_pdf_sheet(im: Image.Image, pad: int = PDF_PAD) -> Image.Image:
    """Frame scanned manual page on a uniform crisp #FFFFFF PDF sheet with subtle hairline edge."""
    is_rgb = im.mode == "RGB"
    bg_val = (255, 255, 255) if is_rgb else 255
    border_val = (226, 232, 240) if is_rgb else 230  # #e2e8f0 subtle sheet edge
    sheet = Image.new(im.mode, (im.width + 2 * pad, im.height + 2 * pad), bg_val)
    sheet.paste(im, (pad, pad))
    dr = ImageDraw.Draw(sheet)
    dr.rectangle([0, 0, sheet.width - 1, sheet.height - 1], outline=border_val)
    return sheet


def build_cover_studio_lut(studio_floor=20, charcoal_ceil=64):
    """
    Smoothly map the warm dark charcoal booklet backdrop (<= 64) down to rich studio
    obsidian (20) so rotated edges vanish seamlessly with zero diagonal wedges, while
    keeping bright white armor and golden Fin Funnel highlights rich and crisp.
    """
    lut = []
    for v in range(256):
        if v <= charcoal_ceil:
            t = v / float(charcoal_ceil)
            val = studio_floor + int(round((t ** 3.2) * 8.0))
            lut.append(val)
        else:
            t = (v - charcoal_ceil) / float(255 - charcoal_ceil)
            val = studio_floor + 8 + int(round((t ** 0.94) * (255 - studio_floor - 8)))
            lut.append(max(studio_floor, min(255, val)))
    return lut


COVER_STUDIO_LUT = build_cover_studio_lut(studio_floor=20, charcoal_ceil=64)


def process_cover(im: Image.Image) -> Image.Image:
    """
    Produce a seamless studio-black upright cover of RX-93 Nu Gundam Double Fin Funnel
    with zero diagonal seam wedges and crisp, vibrant hero contrast.
    """
    studio_bg = (20, 21, 25)  # #141519 deep matte studio obsidian
    rgb = im.convert("RGB")
    rw, rh = rgb.size

    # Neutralize warm bedroom lamp cast on the dark charcoal cover BEFORE shadow crush
    r, g, b = rgb.split()
    r = r.point(lambda v: max(0, min(255, int(v * 0.95))))
    b = b.point(lambda v: max(0, min(255, int(v * 1.07))))
    rgb = Image.merge("RGB", (r, g, b))

    # Build a feathered source mask inset from raw frame edges so rotated boundaries dissolve seamlessly
    src_mask = Image.new("L", (rw, rh), 0)
    mdr = ImageDraw.Draw(src_mask)
    mdr.rectangle([10, 10, rw - 11, rh - 11], fill=255)
    src_mask = src_mask.filter(ImageFilter.GaussianBlur(radius=14))

    rot_img = rgb.rotate(31.2, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=studio_bg)
    rot_mask = src_mask.rotate(31.2, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=0)

    crop_box = (168, 178, 672, 1062)
    crop_img = rot_img.crop(crop_box)
    crop_mask = rot_mask.crop(crop_box)

    # Mask out the tiny upper-right slanted bedsheet sliver with feathered transition
    cm_dr = ImageDraw.Draw(crop_mask)
    cm_dr.polygon([(248, 0), (504, 0), (504, 34)], fill=0)
    crop_mask = crop_mask.filter(ImageFilter.GaussianBlur(radius=6))

    # Apply smooth studio charcoal-crush LUT so inner cover paper matches #141519 seamlessly
    r, g, b = crop_img.split()
    r = r.point(COVER_STUDIO_LUT)
    g = g.point(COVER_STUDIO_LUT)
    b = b.point(COVER_STUDIO_LUT)
    graded = Image.merge("RGB", (r, g, b))
    graded = ImageEnhance.Color(graded).enhance(1.12)
    graded = ImageEnhance.Contrast(graded).enhance(1.06)

    canvas = Image.new("RGB", graded.size, studio_bg)
    canvas.paste(graded, (0, 0), crop_mask)

    pad = 16
    framed = Image.new("RGB", (canvas.width + 2 * pad, canvas.height + 2 * pad), studio_bg)
    framed.paste(canvas, (pad, pad))
    framed = framed.filter(ImageFilter.UnsharpMask(radius=0.9, percent=85, threshold=4))
    return framed


def process_page(key: str, im: Image.Image, mode: str, params) -> Image.Image:
    if mode == "cover":
        out = process_cover(im)
        if out.width > MAX_WIDTH:
            new_h = round(out.height * (MAX_WIDTH / out.width))
            out = out.resize((MAX_WIDTH, new_h), Image.Resampling.LANCZOS)
        return out

    inner_max_w = MAX_WIDTH - 2 * PDF_PAD

    if mode == "rect":
        out = im.crop(params)
        if out.width > inner_max_w:
            new_h = round(out.height * (inner_max_w / out.width))
            out = out.resize((inner_max_w, new_h), Image.Resampling.LANCZOS)
        out = flatbed_scan_color_decal(out, key) if key in COLOR_KEYS else flatbed_scan_bw(out, key)
    elif mode == "quad":
        ul_x, ul_y, ll_x, ll_y, lr_x, lr_y, ur_x, ur_y = params
        top_w = dist(ul_x, ul_y, ur_x, ur_y)
        bot_w = dist(ll_x, ll_y, lr_x, lr_y)
        left_h = dist(ul_x, ul_y, ll_x, ll_y)
        right_h = dist(ur_x, ur_y, lr_x, lr_y)
        avg_w = (top_w + bot_w) / 2.0
        avg_h = (left_h + right_h) / 2.0
        target_w = min(inner_max_w, max(440, round(avg_w)))
        target_h = round(target_w * (avg_h / max(avg_w, 1.0)))
        warped = im.transform(
            (target_w, target_h),
            Image.Transform.QUAD,
            params,
            resample=Image.Resampling.BICUBIC,
        )
        out = flatbed_scan_bw(warped, key)
    else:
        raise ValueError(f"Unknown mode: {mode}")

    return frame_pdf_sheet(out, pad=PDF_PAD)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    expected_keys = {k for k, _, _, _ in PAGE_SPECS}

    for existing in OUT_DIR.glob("*.webp"):
        if existing.stem not in expected_keys:
            existing.unlink()
            print(f"Removed stale: {existing.name}")

    pack = {}
    total_webp_bytes = 0

    for key, src_name, mode, params in PAGE_SPECS:
        src_path = SRC_DIR / src_name
        if not src_path.exists():
            raise FileNotFoundError(f"Missing source photo for {key}: {src_path}")

        with Image.open(src_path) as raw:
            img = raw.convert("RGB")
            processed = process_page(key, img, mode, params)

        out_path = OUT_DIR / f"{key}.webp"
        processed.save(out_path, format="WEBP", quality=WEBP_QUALITY, method=6)
        raw_bytes = out_path.read_bytes()
        total_webp_bytes += len(raw_bytes)
        b64 = base64.b64encode(raw_bytes).decode("ascii")
        pack[key] = f"data:image/webp;base64,{b64}"
        print(
            f"  [OK] {key:24s} <- {src_name:28s} "
            f"{processed.width:3d}x{processed.height:3d}  {len(raw_bytes)/1024:5.1f} KB"
        )

    PACK_PATH.parent.mkdir(parents=True, exist_ok=True)
    PACK_PATH.write_text(json.dumps(pack, separators=(",", ":")), encoding="utf-8")
    pack_size = PACK_PATH.stat().st_size

    missing = expected_keys - set(pack.keys())
    assert not missing, f"Missing keys in manualPack.json: {missing}"
    assert len(pack) == len(PAGE_SPECS), "Key count mismatch!"

    print("-" * 78)
    print(f"Total cropped pages: {len(pack)} (0 missing)")
    print(f"Total WebP size    : {total_webp_bytes / 1024:.1f} KB ({total_webp_bytes / (1024*1024):.2f} MiB)")
    print(f"manualPack.json    : {pack_size / 1024:.1f} KB ({pack_size / (1024*1024):.2f} MiB)")


if __name__ == "__main__":
    main()
