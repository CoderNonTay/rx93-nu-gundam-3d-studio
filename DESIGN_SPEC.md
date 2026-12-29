# DESIGN SPEC — RX-93 ν Gundam 3D Studio (Round 5 UI/UX Overhaul)

> **Phiên bản:** Round 5 (`v5.0 — Dark Technical SaaS + Borderless 3D Studio + Elevated Drafting Paper`)  
> **Chủ biên:** Agent 1 — Lead Product Designer & Trend Researcher (`r5_agent1_designer`)  
> **Đối tượng thực thi:** Agent 2 (Core Shell & 3D Studio), Agent 3 (`Sách 2D`, `Sách Gốc` & `37 Runner`), Agent 4 (Motion, Integration & Visual QA)  
> **Nguyên tắc bất biến:** Bảo toàn 100% logic nghiệp vụ và dữ liệu hiện có (`96` bước lắp tối ưu ít đổi vỉ, `37` trang sách gốc scan, `40` mục runner & phụ kiện, tìm kiếm mã part `searchPartsAcrossSteps`, xuất video `.webm`, đồng bộ Google/Firestore 9 trường chuẩn, và cơ chế fallback an toàn khi WebGL lỗi).

---

## 0. Danh Mục Skill Đã Cài Đặt & Quy Chuẩn Phổ Biến Cho Cả Team

### 0.1 Bộ Skill Đã Có Sẵn + Mới Cài Vào `/home/antigravity/.agents/skills/`
Toàn bộ workspace đã được trang bị đầy đủ bộ skill UI/UX và 3D/WebGL (ưu tiên nạp Priority 1 của Antigravity và đã được loại khỏi gói deploy Cloud Run nhờ `/.agents/` trong `.gcloudignore`):

| Nhóm | Skill đã cài đặt | Nguồn / Đường dẫn | Trọng tâm áp dụng cho Round 5 |
|---|---|---|---|
| **UI/UX (Sẵn có)** | `impeccable`, `design-taste-frontend`, `emil-design-eng`, `mobile-native`, `modern-web-guidance`, `web-app-development` | `~/.gemini/skills/`, plugin `modern-web-guidance`, built-in | Phân tách **Operate** vs **Read** surface; motion có kỷ luật (`emil-design-eng`: không `transition: all`, không `scale(0)`, `visibility` exit gate, `@media (hover: hover) and (pointer: fine)`); tối ưu touch/safe-area. |
| **UI/UX (Mới cài)** | `frontend-design`, `web-design-guidelines`, `ui-ux-pro-max` | `.agents/skills/{frontend-design,web-design-guidelines,ui-ux-pro-max}/SKILL.md` | Tiết chế màu nhấn (chỉ 1 điểm nhấn mạnh/màn hình), `min-width: 0` chống cắt chữ trong flex, `font-variant-numeric: tabular-nums`, `:focus-visible`, `aria-label` bắt buộc cho nút icon-only, `overscroll-behavior: contain`, `color-scheme: dark`, tránh emoji thay cho icon SVG. |
| **3D / Three.js (Mới cài — 18 skills)** | `threejs-fundamentals`, `threejs-lighting`, `threejs-materials`, `threejs-performance`, `threejs-labels`, `threejs-interaction`, `threejs-geometry`, `threejs-animation`, `threejs-loaders`, `threejs-asset-pipeline`, `threejs-postprocessing`, `threejs-shaders`, `threejs-textures`, `threejs-exporters`, `threejs-physics`, `threejs-audio`, `threejs-webxr`, `threejs-react-three-fiber` | `.agents/skills/threejs-*/SKILL.md` | Studio IBL bằng `RoomEnvironment` + `PMREMGenerator`, DPR cap `Math.min(dpr, 2)`, Contact-AO floor disc không tốn shadow pass, `ResizeObserver`, `compileAsync`, disposal chuẩn — **đã đối chiếu kỹ với `three@0.173.0` của dự án** (xem Mục 4). |
| **Blender → Web 3D & Hard-Surface (Mới cài — 9 skills)** | `blender-web-3d` + 8 skill chọn lọc (`hard-surface`, `blender-modeler`, `asset-optimization`, `export-pipeline`, `meshy-3d`, `materials`, `lighting`, `procedural-modeling`) | `.agents/skills/{blender-web-3d,hard-surface,...}/SKILL.md` | Quy chuẩn lookdev & viewer pipeline (hidden-pane capture, `touch-action: none`, `aria-label` trên canvas, phân cấp chi tiết hard-surface/bevel/chamfer cho cả UI cơ khí lẫn mô hình GLB mở rộng ở `PLATFORM_ROADMAP.md`). |

### 0.2 Quy Tắc Vàng Bắt Buộc Cho Mọi Agent (Synthesized Rules)
1. **Không `transition: all`**: Mọi transition CSS phải liệt kê rõ từng thuộc tính (`opacity`, `transform`, `background-color`, `border-color`, `color`, `grid-template-columns`).
2. **Không `scale(0)`**: Popover / tooltip / toast luôn mở từ `scale(0.96)` + `opacity: 0` → `scale(1)` + `opacity: 1`, đi kèm `visibility: hidden` khi đóng để không chặn click hoặc lọt vào tab-order bàn phím.
3. **Gating hover & reduced motion**: Mọi hiệu ứng `:hover` đặt trong `@media (hover: hover) and (pointer: fine)`; mọi animation/transition tôn trọng `@media (prefers-reduced-motion: reduce)`.
4. **Kiến trúc CSS 4 file tách biệt (Zero-Collision)**:
   - `/public/styles/tokens.css` — Design Tokens nền tảng (Agent 1 tạo, cả team dùng chung).
   - `/public/styles/shell-3d.css` — Header + Tab 1 (`Xưởng 3D`) + Modals/Toast (Agent 2 sở hữu).
   - `/public/styles/docs-runners.css` — Tab 2 (`Sách 2D`) + Tab 3 (`Sách Gốc`) + Tab 4 (`37 Runner`) + Print (Agent 3 sở hữu).
   - `/public/styles/motion.css` — Micro-interactions, scrollbar Dark Mode & `prefers-reduced-motion` (Agent 4 sở hữu).

---

## 1. Triết Lý Thiết Kế & Quy Chuẩn Đối Chiếu (Design Philosophy & Benchmarks)

RX-93 ν Gundam — 3D Studio là một ứng dụng kỹ thuật lai giữa **Operate Surface** (xưởng lắp ráp 3D + kiểm hộp 40 mục) và **Read Surface** (sách bản vẽ 2D + sách gốc scan). Giao diện mới hợp nhất 3 chuẩn mực thiết kế hàng đầu của ngành công cụ 3D & Dark Technical SaaS:

| Benchmark | Bề mặt áp dụng | Đặc trưng cốt lõi được áp dụng vào RX-93 Studio |
|---|---|---|
| **Spline / Shapr3D** | Tab 1 — `Xưởng 3D` | **Viewport 3D tràn viền 100%** (`.viewport-3d` chiếm trọn `.center-stage`), loại bỏ các thanh đặc chặn trên/dưới. Thanh chế độ phía trên và thanh playback phía dưới trở thành **floating glass HUD** (`rgba(14, 17, 24, 0.72)` + `backdrop-filter: blur(14px)`). Mô hình RX-93 được chiếu sáng bằng **Studio IBL (`RoomEnvironment`)** đứng trên đĩa bàn xoay Contact-AO tạo chiều sâu thực vật lý. |
| **Linear / Raycast / Vercel** | Header & Toàn bộ Dark Shell | **4 tầng độ sâu nền tối** (`#090B10` → `#0E1118` → `#151923` → `#1D2331`), viền mảnh hairline `1px solid rgba(255, 255, 255, 0.08)`, không viền thô dày. **Kỷ luật màu nhấn nghiêm ngặt**: Cam cháy `#F08224` chỉ dành cho **đúng 1 Primary CTA trên mỗi màn hình** (và vạch LED active nhỏ); xanh ngọc `#10B981` dành riêng cho hoàn thành / kiểm đủ. |
| **Figma / Adobe Acrobat Dark Mode** | Tab 2 — `Sách 2D` & Tab 3 — `Sách Gốc` | **Xóa triệt để đứt gãy Dark/Light** ngay dưới thanh Header: toàn bộ vỏ ứng dụng (sidebar mục lục trái, toolbar 1 hàng, bàn đọc tài liệu, thanh cuộn) dùng chung Dark Shell `#090B10` / `#0E1118`. Riêng tờ bản vẽ kỹ thuật SVG 2D và trang sách scan gốc nổi khối ở trung tâm như **tờ giấy kỹ thuật sáng ấm (`#F8F7F4`)** với đổ bóng mềm `0 16px 44px rgba(0, 0, 0, 0.48)`. |

---

## 2. Hệ Thống Design Tokens Chuẩn (`public/styles/tokens.css`)

Tất cả các thành phần ở cả 4 tab **BẮT BUỘC** sử dụng biến CSS từ `/public/styles/tokens.css` — không hardcode màu nền/viền rời rạc.

### 2.1 Bảng Màu 4 Tầng Dark Surface, Viền Hairline & Semantic
```css
:root {
  /* 1. 4-Tier Dark Technical SaaS Surface Hierarchy */
  --bg-app: #090B10;           /* Tier 0: Deepest canvas / reading desk / recessed track */
  --bg-panel: #0E1118;         /* Tier 1: Header, sidebars, toolbars, modal body */
  --bg-surface: #151923;       /* Tier 2: Cards, interactive controls, phase banners */
  --bg-elev: #1D2331;          /* Tier 3: Elevated chips, active segments, popovers, toasts */
  --bg-hover: #242B3B;         /* Hover surface step */

  /* 2. Hairline Borders (Linear / Raycast / Vercel Precision) */
  --border-hairline: rgba(255, 255, 255, 0.08);
  --border-subtle: rgba(255, 255, 255, 0.14);
  --border-strong: rgba(255, 255, 255, 0.22);
  --border-faint: rgba(255, 255, 255, 0.06);
  --border: var(--border-hairline); /* Backward-compatible alias */

  /* 3. Text & Ink Hierarchy (WCAG AA >= 4.5:1 on #0E1118 / #151923) */
  --ink: #F4F5F7;              /* Primary headings & values (~16.5:1 on #0E1118) */
  --ink-secondary: #C3CBD8;    /* Body text, descriptions (~11.2:1 on #0E1118) */
  --ink-muted: #8490A4;        /* Secondary labels, hints (~5.6:1 on #0E1118) */

  /* 4. Brand Accent & Semantic Colors (STRICT: 1 Primary CTA / Screen) */
  --accent: #F08224;           /* Signature RX-93 Burnt Amber — Primary CTA & active LED */
  --accent-hover: #FF963D;
  --accent-soft: rgba(240, 130, 36, 0.14);
  --accent-border: rgba(240, 130, 36, 0.46);

  --ok: #10B981;               /* Completion / Inspected Emerald */
  --ok-soft: rgba(16, 185, 129, 0.14);
  --ok-border: rgba(16, 185, 129, 0.45);

  --warn: #F59E0B;             /* Warning Amber (Decal #181 internal eye, combine steps) */
  --warn-soft: rgba(245, 158, 11, 0.14);
  --warn-border: rgba(245, 158, 11, 0.45);

  --danger: #EF4444;           /* Danger Red (L/R symmetry warning, REC dot, WebGL error) */
  --danger-soft: rgba(239, 68, 68, 0.14);
  --danger-border: rgba(239, 68, 68, 0.45);

  /* 5. Floating Paper & Runner Gallery Surfaces */
  --paper-sheet: #F8F7F4;      /* Elevated warm drafting paper for Sách 2D & Sách Gốc */
  --paper-sheet-shadow: 0 16px 44px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.30);
  --paper-sheet-border: rgba(255, 255, 255, 0.12);
  --paper: #FFFFFF;            /* Crisp inner SVG canvas surface */
  --paper-subtle: #F2F0EB;     /* Subtle inset boxes on paper */
  --paper-ink: #111318;
  --paper-secondary: #374151;
  --paper-muted: #626A78;
  --paper-border: #DDD9D0;
  --paper-accent: #C95B0E;
  --paper-ok: #15803D;

  --runner-tray: #E6E9EF;      /* Glare-free neutral studio gray tray for 40 Runner cards */
  --runner-tray-pad: 12px;

  /* 6. Floating Glassmorphism Tokens (Spline / Shapr3D HUD) */
  --glass-bg: rgba(14, 17, 24, 0.72);
  --glass-bg-strong: rgba(14, 17, 24, 0.86);
  --glass-border: rgba(255, 255, 255, 0.10);
  --glass-blur: 14px;
  --glass-shadow: 0 12px 32px rgba(0, 0, 0, 0.46), inset 0 1px 0 rgba(255, 255, 255, 0.06);

  /* 7. Typography Scale (Vietnamese Diacritic-Safe) */
  --font-sans: 'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --lh-compact: 1.48;          /* Minimum >= 1.45 on compact Vietnamese labels */
  --lh-body: 1.55;

  /* 8. Spacing & Radii Scale (CRITICAL: .mech-switch/.mech-deck <= 6px; ZERO 999px!) */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;

  --radius-mech: 5px;          /* STRICTLY <= 6px for E2E F11 (.mech-switch & .mech-deck) */
  --radius-xs: 4px;
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 10px;
  --radius-xl: 12px;
  --radius-pill: 20px;         /* Use 20px (NEVER 999px!) for pill badges/buttons */

  /* 9. Motion & Scrollbar Tokens */
  --ease-ui: cubic-bezier(0.2, 0.8, 0.2, 1);
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --dur-fast: 150ms;
  --dur-base: 180ms;
  --dur-slow: 220ms;

  --scrollbar-size: 6px;
  --scrollbar-thumb: rgba(255, 255, 255, 0.15);
  --scrollbar-thumb-hover: rgba(255, 255, 255, 0.28);
}
```

### 2.2 Quy Chuẩn Typography & Dấu Tiếng Việt
| Vai trò | Font | Size / Weight | Line-height | Ghi chú bắt buộc |
|---|---|---|---|---|
| **Page Heading (`h2.page-h2`)** | `Be Vietnam Pro` | `20px` / `800` | `1.25` | `letter-spacing: -0.02em` |
| **Step Heading (`#stepTitleText`)** | `Be Vietnam Pro` | `15.5px` / `700` | `1.35` | `text-wrap: pretty` |
| **Brand Title (`h1.brand-title`)** | `Be Vietnam Pro` | `14px` / `800` | `1.2` | `white-space: nowrap`, kèm inline tag `GK 1/100` |
| **Body / Description** | `Be Vietnam Pro` | `12.5px–13.5px` / `400–500` | `1.52–1.55` | Tối đa ~76ch ở đoạn dẫn |
| **Sidebar TOC / Timeline Labels** | `Be Vietnam Pro` | `12px` / `500–600` | **`1.48` (`>= 1.45`)** | **Bắt buộc** `flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;` để không bao giờ cắt chữ giữa từ hoặc cắt mất dấu `ì`, `ề`, `ữ`, `ộ` (như `'Bìa Kit Màu'`). |
| **Technical Codes / KPIs / Part IDs** | `JetBrains Mono` | `10.5px–12px` / `700–800` | `1.35` | **Bắt buộc** `font-variant-numeric: tabular-nums; flex-shrink: 0;` |

### 2.3 Kỷ Luật Bo Góc & Kỷ Luật 1 Primary CTA
- **Bo góc (Radii Guardrail)**:
  - `.mech-switch` & `.mech-deck`: **Bắt buộc `4px`–`6px`** (`var(--radius-mech): 5px`) để vượt E2E F11 (`borderTopLeftRadius <= 6.5px`).
  - Floating glass toolbars, popovers, cards, modals: `8px`–`12px` (`var(--radius-md)` / `var(--radius-lg)` / `var(--radius-xl)`).
  - Chip/badge tròn mềm: dùng `var(--radius-pill)` (`20px`) — **TUYỆT ĐỐI KHÔNG dùng `border-radius: 999px`** ở bất kỳ file HTML hay CSS nào!
- **Kỷ luật 1 Primary CTA (`#F08224`) trên mỗi màn hình**:
  - **Tab 1 (`Xưởng 3D`)**: Chỉ duy nhất nút `#btnCompleteAndNext` (`✓ Đã lắp & Tiếp tục [Enter]`) ở Cột Phải mang nền cam cháy đặc `#F08224`. (Các nút `#btnPlayPause`, `#btnNextStep` trên thanh playback chuyển sang phong cách glass elevated sáng gọn có viền hairline để không tranh chấp thị giác với CTA chính; khi đang lỗi WebGL thì `#btnRetryWebGL` là CTA cam duy nhất của fallback card.)
  - **Tab 2 (`Sách 2D`) & Tab 3 (`Sách Gốc`)**: Nút `In PDF` mang kiểu dark-elevated trung tính; màu cam `#F08224` chỉ dùng làm indicator active cho trạng thái đang chọn.
  - **Tab 4 (`37 Runner`)**: Nút lọc active dùng nhấn viền/LED tinh tế; màu xanh ngọc `#10B981` làm chủ đạo cho thanh tiến độ kiểm hộp và viền thẻ đã kiểm đủ.

---

## 3. Wireframe & Đặc Tả Chi Tiết Cho Header + 4 Tab + Modals

### 3.1 Global Header (`54–56px`, Đúng 1 Hàng Gọn — Agent 2)

```text
+---------------------------------------------------------------------------------------------------+
| [ν93] RX-93 ν Gundam [GK 1/100]   |  [ Xưởng 3D | Sách 2D | Sách Gốc | 37 Runner ]  |  [● 0/96 ▾] |
|====================================(2px thin amber progress bar at bottom)========================|
+---------------------------------------------------------------------------------------------------+
                                                                      \
                                                                       v (#headerProgressPopover — glass)
                                                                       +-------------------------------+
                                                                       | Tiến độ & Đồng bộ Cloud       |
                                                                       | • Rút hộp:  99 (-63.5%)       |
                                                                       | • Vỏ vứt:   0/37 vỉ           |
                                                                       | ----------------------------- |
                                                                       | [Lưu tiến độ] [Đăng nhập GG]  |
                                                                       | Trạng thái: Đã tự lưu máy...  |
                                                                       +-------------------------------+
```

- **Chiều cao**: `height: 54px` (`54px–56px` trên desktop `1440×900` & `1280×720`, `padding: 0 16px`), nền `var(--bg-panel)` (`#0E1118`), viền đáy `1px solid var(--border-hairline)`.
- **Cụm Trái (`.brand-block`)**:
  - Giữ `.brand-mark` (`ν93`, `30×30px`, `border-radius: 6px`, hairline border + vạch nhấn `#F08224` đáy `2px`).
  - `h1.brand-title`: `RX-93 ν Gundam`.
  - Inline tag `.brand-tag`: `GK 1/100` (`JetBrains Mono`, `10.5px`, `padding: 2px 6px`, `border-radius: 4px`, `background: var(--bg-surface)`, `border: 1px solid var(--border-hairline)`, `color: var(--ink-muted)`). **Xóa bỏ dòng phụ `.brand-sub` dài.**
- **Cụm Giữa (`#mainTabsList`)**:
  - Segmented control bo `8px`, nền `#080A0F`, viền `1px solid var(--border-hairline)`, padding `3px`.
  - `#mainTabSlider` trượt mượt `200ms var(--ease-ui)` (`background: var(--bg-elev)`, `border: 1px solid var(--border-subtle)`, `border-radius: 6px`).
  - **BẮT BUỘC giữ nguyên** cặp thuộc tính `data-tab="3d|2d|manual|runners"` VÀ `data-main-tab="studio|manual2d|original|runners"` cùng `aria-controls="tab-3d|tab-2d|tab-manual|tab-runners"`.
- **Cụm Phải (`#btnHeaderProgress` + `#headerProgressPopover`)**:
  - Thay thế 3 pill KPI dài bằng **1 nút trigger nhỏ gọn `#btnHeaderProgress`** (`height: 32px`, `padding: 0 10px`, `border-radius: 6px`, `background: var(--bg-surface)`, `border: 1px solid var(--border-hairline)`):
    - Chấm trạng thái (`6×6px` màu `#10B981` khi có tiến độ / `#F08224` khi `0`), nhãn ngắn + **`<strong id="kpiDoneSteps">0/96</strong>`** (HIỂN THỊ TRỰC TIẾP không cần bấm popover để giữ 100% tương thích E2E `#kpiDoneSteps`!), mũi tên `▾`.
  - Popover **`#headerProgressPopover`** (mở từ `#btnHeaderProgress`, đóng khi bấm ngoài hoặc `Esc`, `backdrop-filter: blur(14px)`, `background: var(--glass-bg-strong)`, `border: 1px solid var(--glass-border)`, `border-radius: 10px`, `width: 288px`) chứa **duy nhất 1 bản thể DOM** (zero duplicate ID!) của:
    - `#kpiBoxFetch` (`99 (-63.5%)`), `#kpiRetiredRunners` (`0/37`)
    - `#btnSaveProgress`, `#btnGoogleAuth`, `#cloudSaveStatus`, `#iframePopupFallback`
  - **Cảnh báo JS cho Agent 2**: Bọc optional chaining (`?.`) khi ghi `.textContent` trong `updateHeaderProgressKPIs()` (`src/client.js:4529–4530`) và auth handlers (`src/client.js:4595, 4632–4687`).

---

### 3.2 Tab 1 — `Xưởng 3D` (`#tab-3d`, Agent 2)

```text
+------------------+-------------------------------------------------------+---------------------------+
| Lộ trình 96 bước | +---------------------------------------------------+ | [TIER 1: ACTION & HEADER] |
| [Ít Đổi Vỉ|Gốc]  | | [◧] [01 Lắp | 02 Phim | 03 Full | 04 Decal] [⚙][◨]| | #01/96 • BƯỚC 1-1  [✓]    |
| [Tất cả 12 Mục▾] | +---------------------------------------------------+ | Lõi sọ độc lập & khuôn... |
|                  |  ┌─[01] Lắp từng bước: Vỉ nhựa 3D + dẫn hướng... ─┐   | +-----------------------+ |
| 01 1-1 Lõi sọ... |                                                       | | ✓ Đã lắp & Tiếp [Ent] | |
| 02 1-2 Mặt nạ... |                    EDGE-TO-EDGE                       | +-----------------------+ |
| 03 1-3 Mũ giáp.. |                  3D WEBGL VIEWPORT                    | [Sách 2D]     [Sách Gốc]  |
| ...              |               (Studio IBL + Contact-AO)               +---------------------------+
| (collapsible     |                                                       | [TIER 2: RUNNER CHIPS]    |
|  260px -> 0px)   |                                [Trước|45°|Sau|360|⌖]  | [A1] Trắng GK  [Giữ]      |
|                  |              (badge #animPhaseHint chỉ hiện khi chạy) |  A1-7  A1-8  A1-12        |
|                  |    +---------------------------------------------+    +---------------------------+
|                  |    | [⏮][⏸][⏭]  ━━━━━━●──────── 42%  [1.0×] 1/96 [⋮] | | [TIER 3: VERTICAL STEPPER]|
|                  |    +---------------------------------------------+    |  ① ─ Cắt lõi sọ A1-7...  |
|                  +-------------------------------------------------------+  │                         |
|                  |                                                       |  ② ─ Gài mắt kép #181... |
|                  |                                                       +---------------------------+
|                  |                                                       | [Ghi chú tự lưu (compact)]|
+------------------+-------------------------------------------------------+---------------------------+
```

1. **Full-Bleed `.center-stage` & `#viewport3d`**:
   - `.center-stage` là `position: relative; overflow: hidden;` với radial gradient tối sâu `#141925` → `#090B10`.
   - `#stageWorkspaceSplit` và `#viewport3d` chiếm **100% chiều cao & chiều rộng** của `.center-stage` (không còn dải thanh đặc cắt đầu/đáy sân khấu 3D).
2. **Floating Glass Top Toolbar (`.mech-console-header` + `.mech-stage-row`)**:
   - Đặt nổi `position: absolute; top: 10px; left: 10px; right: 10px; z-index: 24; pointer-events: none;` (các hộp con đặt `pointer-events: auto`).
   - `.mech-stage-row`: 1 hàng duy nhất, `background: var(--glass-bg); backdrop-filter: blur(var(--glass-blur)); -webkit-backdrop-filter: blur(var(--glass-blur)); border: 1px solid var(--glass-border); border-radius: 10px; box-shadow: var(--glass-shadow); padding: 5px 7px;`.
   - Giữ `.mech-deck` và `.mech-switch` có **`border-radius: 5px` (`<= 6px`)** để bảo toàn chất cơ khí tinh tế và pass 100% E2E F11 (`<= 6.5px`).
   - `#studioOptionsPopover` & `#cinemaMenuPopover`: nâng cấp sang glass popover (`background: var(--glass-bg-strong); backdrop-filter: blur(14px); border: 1px solid var(--glass-border); border-radius: 10px;`).
   - Contextual banners `#fullKitReturnBanner` và `#decalPassHudBar`: nổi gọn ngay dưới `.mech-stage-row` với `margin-top: 6px; border-radius: 8px; backdrop-filter: blur(14px);`.
3. **Whisper-Thin Floating `#workshopExplainBar` (0px Layout Footprint — E2E F11 Parity)**:
   - Hiển thị dạng chip telemetry glass siêu mảnh ngay dưới góc trên-trái thanh toolbar (`margin-top: 6px; width: fit-content; max-width: min(520px, 72%); min-height: 24px; padding: 4px 10px; background: var(--glass-bg); backdrop-filter: blur(14px); border: 1px solid var(--glass-border); border-left: 2.5px solid var(--accent); border-radius: 6px; pointer-events: auto;`), chứa `#workshopExplainCode`, `#workshopExplainTitle`, `#workshopExplainDesc` (và `#workshopExplainSwatches` ẩn gọn hoặc thu nhỏ).
   - **Lợi ích kép**: Không tốn 1px chiều cao layout sân khấu 3D (viewport vẫn tràn viền 100%), cung cấp giải thích trực tiếp rõ ràng mỗi khi đổi Chế độ / Màu GK⇄Xám CAD / X-Ray / Decal, VÀ làm toàn bộ 6 bài test E2E F11 truy vấn `#workshopExplainBar` pass không cần phá vỡ hợp đồng! *(Agent 4 cập nhật dòng bỏ cấm cũ trong `m3_workshop_client.test.js:199`.)*
4. **Floating Glass Bottom Playback Bar (`.transport-bar`) + Animating-Only `#animPhaseHint` Badge**:
   - `.transport-bar` nổi `position: absolute; left: 12px; right: 12px; bottom: 12px; max-width: 700px; margin: 0 auto; z-index: 25; border-radius: 10px; padding: 7px 11px; background: var(--glass-bg); backdrop-filter: blur(14px); border: 1px solid var(--glass-border); box-shadow: var(--glass-shadow);`.
   - **Không dùng `.btn-primary` cam chói trên `#btnPlayPause` & `#btnNextStep`**: Dùng kiểu `.btn-glass-accent` hoặc `.btn-elev` tinh tế để giữ duy nhất 1 CTA cam `#F08224` toàn màn hình ở `#btnCompleteAndNext`.
   - **`#animPhaseHint`**: Tách ra khỏi chiều cao cố định của `.transport-bar`, trở thành floating glass badge nhỏ gọn (`position: absolute; left: 50%; bottom: calc(100% + 8px); transform: translateX(-50%); padding: 4px 11px; border-radius: 20px; background: var(--glass-bg-strong); backdrop-filter: blur(14px); border: 1px solid var(--glass-border); font-size: 11px; color: var(--ink-secondary); white-space: nowrap; max-width: min(460px, 90%); overflow: hidden; text-overflow: ellipsis;`).
     - **Logic hiển thị (`src/client.js`)**: Chỉ hiện (`hidden = false` / `.is-active`) khi đang chạy hoạt ảnh (`(state.playing && state.stageMode === 'assemble' && pct < 98)` hoặc `Boolean(state.cinemaMode)`); khi dừng hoặc hoàn tất thì ẩn (`hidden = true`).
5. **`#camPresetsDock` & `#cinemaHudBar` (Khôi phục `#btnCinemaRecord`)**:
   - `#camPresetsDock` chuyển thành floating glass dock (`background: var(--glass-bg); backdrop-filter: blur(14px); border: 1px solid var(--glass-border); border-radius: 8px; right: 12px; bottom: 68px;`; khi Cinema HUD bật thì nâng lên `bottom: 126px`). Luôn hiển thị trên cả Desktop & Mobile.
   - `#cinemaHudBar` nâng cấp glass HUD (`backdrop-filter: blur(14px); border-radius: 10px; bottom: 68px;`), **khôi phục `<button type="button" id="btnCinemaRecord" class="btn btn-sm">`** trong `.cinema-controls` (đã có sẵn wiring trong `src/client.js:4703, 4749–4753, 5501`, khôi phục tương thích 100% E2E F13).
6. **Cột Phải (`.sidebar-right`, `348px`) — 3 Tầng Rõ Khoảng Thở + Footer Ghi Chú Gọn**:
   - **Tầng 1 — Header & Hành Động (`padding: 16px`, `gap: 12px`)**: `#stepCodeBadge` + `#chkStepCompleted`, `h2#stepTitleText`, `#stepDescText`, `#lrWarningBanner`, **duy nhất nút Primary CTA cam `#F08224`**: `#btnCompleteAndNext` (`✓ Đã lắp & Tiếp tục` + `<kbd class="kbd-chip">Enter</kbd>`), ngay bên dưới là 2 nút phụ kiểu **ghost** (`.btn-ghost`: nền trong suốt, viền hairline `var(--border-hairline)`, chữ `var(--ink-secondary)`) gồm `#btnJumpTo2DPDF` (`Sách 2D`) và `#btnJumpToOrigScan` (`Sách Gốc`).
   - **Tầng 2 — Chip Vỉ Runner & Mã Part (`padding: 16px`, `gap: 10px`)**: `#stepRunnersBreakdown` thiết kế thành các hàng vật tư thoáng, mã vỉ mono sắc nét + chấm màu nhựa + trạng thái (`Giữ` / `+Hộp` / `Vứt vỏ`) + các chip mã part bấm chọn dễ quét.
   - **Tầng 3 — Stepper Dọc `① → ② → ③` (`padding: 16px`, `gap: 10px`)**: `#studioMicroStepsBox` render dạng **vertical stepper** có đường nối trục dọc hairline (`1px solid var(--border-subtle)`) nối giữa các số tròn/bo mềm `1 → 2 → 3`, tiêu đề bước con đậm rõ, chip part đặt gọn bên dưới.
   - **Footer Ghi Chú Tự Lưu (Compact)**: Giữ `<textarea id="builderNotesInput" class="notes-area">` hiển thị trực tiếp (`min-height: 44px`, compact `padding: 8px 10px`, 1 dòng nhãn phụ `"Tự động lưu cục bộ • Đồng bộ Cloud ở góc trên phải"`) để 7 bài E2E F15/F16 `.fill('#builderNotesInput')` tiếp tục chạy thẳng không lỗi, đồng thời giải phóng toàn bộ cụm nút Google Auth/Save sang `#headerProgressPopover`!
7. **Thu Gọn Mượt 2 Sidebar + `ResizeObserver`**:
   - `.studio-grid`: `grid-template-columns: 260px minmax(0, 1fr) 348px; transition: grid-template-columns 200ms var(--ease-ui);`
   - Nút `#btnToggleLeftSidebar` và `#btnToggleRightSidebar` có trạng thái active rõ ràng. Gắn `ResizeObserver` vào `#viewport3d` gọi `handleResize()` + `renderStudioImmediate()` để canvas WebGL không bao giờ bị kéo dãn khi đóng/mở sidebar.
8. **Card Fallback WebGL (`#webglStatusOverlay` / `#webglStatusCard`)**:
   - Nền sân khấu tối trầm có lưới mờ nhẹ (`radial-gradient`), card trung tâm glass (`max-width: 420px; padding: 24px 22px; border-radius: 12px; background: var(--glass-bg-strong); backdrop-filter: blur(14px); border: 1px solid var(--glass-border); box-shadow: 0 24px 64px rgba(0,0,0,0.6)`).
   - Khi báo lỗi WebGL: 1 biểu tượng cảnh báo rõ, tiêu đề + hướng dẫn ngắn gọn, **1 nút chính cam `#F08224`**: `#btnRetryWebGL` (`Thử khởi tạo lại 3D`) chiếm toàn chiều ngang hoặc nổi bật đầu tiên, bên dưới là hàng **3 lối tắt phụ dạng ghost**: `Sách 2D`, `Sách Gốc`, `37 Runner` (`[data-fallback-tab="manual2d|original|runners"]`).

---

### 3.3 Tab 2 — `Sách 2D` (`#tab-2d`) & Tab 3 — `Sách Gốc` (`#tab-manual`) (Agent 3)

```text
+-----------------------+--------------------------------------------------------------------------+
| [DARK SIDEBAR #0E1118]| [DARK TOOLBAR #0E1118 — ĐÚNG 1 HÀNG <= 46px @ 1280×720 & 1440×900]       |
| Sách 2D — 96 Bước     | [#01/96 • 1-1] [GĐ 1: Đầu...▾] [#97 Decal] [In] | [Có|Ko|1 Lượt] [─● 100%]|
| --------------------- +--------------------------------------------------------------------------+
| 01 1-1 Lõi sọ...   5p |                     [DARK READING DESK #090B10]                          |
| 02 1-2 Mặt nạ...   4p |          +---------------------------------------------------+           |
| 03 1-3 Mũ giáp...  6p |          |      ELEVATED DRAFTING PAPER SHEET (#F8F7F4)        |           |
| ...                   |          |  shadow: 0 16px 44px rgba(0, 0, 0, 0.48)            |           |
| (ellipsis + title     |          |  #01/96 • Bước 1-1 — Lõi sọ độc lập                 |           |
|  tooltip, lh >= 1.48) |          |  [Supply strip gọn]  [Bản vẽ 2D SVG sắc nét]        |           |
|                       |          +---------------------------------------------------+           |
+-----------------------+--------------------------------------------------------------------------+
```

1. **Vỏ Dark Shell Đồng Nhất + Tờ Giấy Nổi Khối `#F8F7F4` (Xóa Đứt Gãy Dark/Light)**:
   - `.pdf-reader-shell`: đổi sang `background: var(--bg-app); color: var(--ink); color-scheme: dark;`.
   - `.pdf-outline-sidebar`: `background: var(--bg-panel); border-right: 1px solid var(--border-hairline);`.
   - `.pdf-outline-header`: `background: var(--bg-panel); border-bottom: 1px solid var(--border-hairline);` (chữ `var(--ink)` & `var(--ink-muted)`).
   - `.pdf-top-toolbar`: `background: var(--bg-panel); border-bottom: 1px solid var(--border-hairline);`.
   - `.pdf-scroll-viewport`: `background: var(--bg-app);` (cùng thin Dark Mode scrollbar đồng bộ!).
   - `.pdf-sheet` & `.orig-scan-sheet`: nổi khối ở giữa bàn tối với `background: var(--paper-sheet);` (`#F8F7F4`), `color: var(--paper-ink);`, `border: 1px solid var(--paper-sheet-border);`, `border-radius: 8px;`, `box-shadow: var(--paper-sheet-shadow);` (`0 16px 44px rgba(0, 0, 0, 0.48)`).
   - `.pdf-phase-divider`: thẻ phân giai đoạn nổi khối trên nền bàn tối (`background: var(--bg-surface); border: 1px solid var(--border-subtle); border-left: 3px solid var(--accent); border-radius: 8px;`).
   - **Phân tách scope nút bấm**:
     - Nút/select/decal-bar trong `.pdf-top-toolbar` dùng Dark Shell styling (`background: var(--bg-surface); border: 1px solid var(--border-subtle); color: var(--ink);`).
     - Nút bấm nằm **bên trong tờ giấy** (`.pdf-sheet .paper-btn-outline`, `.orig-scan-sheet .paper-btn-outline`, `.decal-master-panel .paper-btn`) giữ style tương phản tối-trên-giấy-sáng (`#111318` trên `#FFFFFF/#F8F7F4`).
2. **Toolbar Đúng 1 Hàng Duy Nhất Tại Cả `1440×900` & `1280×720` (Ngân Sách Chiều Rộng Chính Xác)**:
   - Tại `1280×720`, sidebar `264px` để lại `1016px` (`padding: 0 14px` → **`988px` khả dụng**).
   - Áp dụng trên desktop (`@media (min-width: 1025px)`): `.pdf-top-toolbar { flex-wrap: nowrap; height: 46px; padding: 6px 14px; gap: 8px; }` và `.pdf-toolbar-left, .pdf-toolbar-right { flex-wrap: nowrap; gap: 6px; }`.
   - Bảng phân bổ chiều rộng cho **Tab 2 (`Sách 2D`)** (nhiều control nhất):
     | Thành phần | Quy tắc CSS | Chiều rộng @ `1280px` |
     |---|---|---:|
     | `#pdf2dPageIndicator` | `flex: 0 1 168px; min-width: 104px; overflow: hidden; text-overflow: ellipsis;` | `<= 168px` |
     | `#pdf2dPhaseJump` | `flex: 0 1 200px; min-width: 124px; overflow: hidden; text-overflow: ellipsis;` | `<= 200px` |
     | `#btnJumpMasterDecal2D` | `padding: 5px 8px; font-size: 11.5px; flex-shrink: 0;` | `~82px` |
     | `#btnPrint2DPDF` | `padding: 5px 9px; font-size: 11.5px; flex-shrink: 0;` | `~74px` |
     | `.pdf-decal-bar` (3 nút `Có Decal / Không Decal / Dán 1 Lượt`) | `padding: 2px; button { padding: 4px 7px; font-size: 11px; }` | `~242px` |
     | `.pdf-zoom-control` (`range width: 54px`; ẩn chữ `"Phóng"` dưới `1360px`) | `padding: 3px 7px; gap: 5px; flex-shrink: 0;` | `~108px` |
     | Khoảng cách (`gap`) | `6px` nội bộ + `8px` giữa 2 cụm | `~44px` |
     | **TỔNG CỘNG** | **Đảm bảo `<= 918px < 988px` (dư `70px` biên an toàn!)** | **`~918px`** |
   - **Tab 3 (`Sách Gốc`)**: Áp dụng cùng quy chuẩn (`#pdfOrigPageIndicator` `max-width: 165px`, `#pdfOrigFilterSelect` `max-width: 245px`, `.pdf-zoom-control`, `#btnPrintOrigPDF` → tổng `~690px`, 1 hàng hoàn hảo).
3. **Sửa Triệt Để Lỗi Cắt Chữ, Dính Số & Bảo Vệ Dấu Tiếng Việt (`Sách 2D` + `Sách Gốc` + `Xưởng 3D`)**:
   - **Nguyên nhân gốc đã kiểm chứng**: `.pdf-toc-left` là flex container nên `text-overflow: ellipsis` trên nó bị vô hiệu; thẻ `<span>` chứa tiêu đề bên trong không có class truncation và toàn bộ 98 + 37 mục thiếu thuộc tính `title`.
   - **Đặc tả HTML/CSS bắt buộc cho Agent 3 (và đồng bộ `.timeline-item` của Agent 2)**:
     ```html
     <button type="button" class="pdf-toc-item" title="${escapeHtml(fullLabel)}" ...>
       <span class="pdf-toc-left">
         <span class="pdf-toc-code">${code}</span>
         <span class="pdf-toc-label">${escapeHtml(label)}</span>
       </span>
       <span class="pdf-toc-pg">${badge}</span>
     </button>
     ```
     ```css
     .pdf-toc-item { min-width: 0; gap: 8px; padding: 6px 8px; color: var(--ink-secondary); }
     .pdf-toc-left { display: flex; align-items: center; gap: 7px; flex: 1; min-width: 0; overflow: hidden; }
     .pdf-toc-label {
       flex: 1; min-width: 0;
       overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
       line-height: 1.48; /* >= 1.45: chống cắt dấu huyền/hỏi/ngã/mũ tiếng Việt */
     }
     .pdf-toc-code, .pdf-toc-pg { flex-shrink: 0; font-variant-numeric: tabular-nums; }
     ```
   - **Kiểm tra chính tả & dấu tiếng Việt**:
     - Xác nhận `'Bìa Kit Màu'` (`U+00EC`) ở `src/client.js:1235` hiển thị rõ dấu huyền nhờ `line-height: 1.48` và `padding-block: 1px` không cắt đỉnh chữ `ì`.
     - Dọn chuỗi tiếng Trung dư `轻微挤压形变` trong `src/kit_complete.json` (nếu nằm trong phạm vi dữ liệu cho phép, hoặc giữ sạch hiển thị UI; kiểm tra toàn bộ nhãn tiếng Việt trên 4 tab).
4. **Bảo Toàn Tuyệt Đối Bố Cục Mobile `390×844` & `360×740` (E2E F9 Guardrail)**:
   - Không gian bàn đọc rộng (`padding: 22px 24px 64px`, `.pdf-sheet { padding: 22px 26px; }`) **CHỈ đặt ở desktop (`min-width: 1025px`)**.
   - Trong `@media (max-width: 1024px)`, giữ nguyên chế độ nén siêu gọn (`.pdf-top-toolbar` `<= 67px`, `.pdf-scroll-viewport` `padding: 5px`, `.pdf-sheet` `padding: 9px`, `.step2d-supply-strip` `max-height: 68px <= 72px`) để **`.diagram-2d-box svg` có `top Y < 430px`** trên cả Bước `1-1` lẫn Bước `11-5` (`216` mảnh)!

---

### 3.4 Tab 4 — `37 Runner` (`#tab-runners`, Agent 3)

```text
+---------------------------------------------------------------------------------------------------+
| Trạm Kiểm Hộp: 37 Runner & 3 Phụ Kiện                                                             |
| Đối chiếu ảnh từng vỉ nhựa (A1→G6), Đế, PE A47 & Decal ngay khi khui hộp; tách riêng với vứt vỏ.  |
|                                                                                                   |
| [ 0/40 đã kiểm • 0/37 vứt vỏ | ━━━──────── ]  [Tất cả 40 mục ▾]  [🔍 Tìm vỉ / mã part (A1-7)... ] |
| [Tất cả (40)] [37 Vỉ Nhựa] [3 Phụ Kiện] [Kệ G1-G6] [GĐ 1] [GĐ 2] [GĐ 3] [GĐ 4]                   |
+---------------------------------------------------------------------------------------------------+
| +----------------------+  +----------------------+  +----------------------+  +-----------------+ |
| | A1             [27p] |  | A2             [24p] |  | A8             [32p] |  | B1        [18p] | |
| | +------------------+ |  | +------------------+ |  | +------------------+ |  | +-------------+ | |
| | | #E6E9EF    [🔍]  | |  | | #E6E9EF    [🔍]  | |  | | [A8×2]     [🔍]  | |  | | #E6E9EF [🔍]| | |
| | |   padding: 12px  | |  | |   padding: 12px  | |  | |  (ảnh vỉ sạch)   | |  | |             | | |
| | |                  | |  | |                  | |  | | [KHUNG TAY 32p•] | |  | |             | | |
| | +------------------+ |  | +------------------+ |  | +------------------+ |  | +-------------+ | |
| | Trắng Giáp Chính     |  | Trắng Giáp Ngực      |  | Khung Tay (Gộp A5)   |  | Khung Xương...  | |
| | [☐ Đã kiểm đủ vỉ]    |  | [☑ Đã kiểm đủ vỉ] ✓  |  | [☐ Đã kiểm đủ vỉ]    |  | [☐ Đã kiểm đủ]  | |
| +----------------------+  +----------------------+  +----------------------+  +-----------------+ |
+---------------------------------------------------------------------------------------------------+
```

1. **Thu Gọn Phần Đầu Trang (Giảm ~140px Rác Dọc)**:
   - Tiêu đề `h2.page-h2` gọn 1 dòng + `.page-lead` đúng **1 dòng ngắn gọn** (`white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` trên desktop, wrap sạch trên mobile).
   - **Thanh Công Cụ Hợp Nhất (1 hàng ngang trên desktop)**: Gom cụm tiến độ kiểm hộp (`#runnerInspectSummary` giữ đúng định dạng `0 / 40`, `#runnerRetiredSummary`, thanh `#runnerInspectProgressFill`) nằm **cùng hàng** với `#runnerPhaseFilter` (`<select>` **BẮT BUỘC GIỮ** cho E2E!) và `#runnerSearchInput` (`input[type="search"]`). Hàng quick-filter pills gọn phía dưới.
2. **Grid 4 Cột Thoáng Trên Desktop (`gap: 16px`)**:
   - Container `.page-container`: `max-width: 1360px; padding: 18px 24px 48px;`.
   - `#runnerCardsGrid`:
     - Desktop `>= 1120px` (cả `1440×900` & `1280×720`): **`grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px;`**
     - Tablet `760px–1119px`: `grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px;`
     - Mobile `<= 759px`: `grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;`
3. **Khung Ảnh Vỉ Dịu Mắt (`#E6E9EF`, `padding: 12px`)**:
   - `.runner-card-visual` & `#runnerZoomModal .runner-zoom-stage`: `background: var(--runner-tray);` (`#E6E9EF`), `padding: 12px;`, `border: 1px solid var(--border-subtle);`, `border-radius: 6px;`.
   - Chiều cao: `height: 162px` trên desktop, `height: 120px` trên mobile (`<= 640px`) để phần tử `:scope > svg` luôn có kích thước `>= 92px > 60px` (vượt chuẩn E2E F10).
4. **Nút Kính Lúp Góc Trên-Phải — 0px Đè Lên Thẻ `A8` & Toàn Bộ 40 Thẻ**:
   - **Tuyệt đối không sửa SVG của `A8` trong `src/manual2d.js`** (khóa bởi `m1_manual2d_and_assets.test.js:807–810`).
   - Đổi `.runner-zoom-pill` thành nút/badge **chỉ gồm icon kính lúp** đặt tại **`top: 6px; right: 6px;`** (xóa `bottom: 5px; right: 5px;` và bỏ chữ `"Soi kỹ"`, giữ `title="Soi kỹ"` / `aria-label="Soi kỹ"` trên nút ảnh):
     ```css
     .runner-zoom-pill {
       position: absolute;
       top: 6px;
       right: 6px;
       width: 28px;
       height: 28px;
       padding: 0;
       display: inline-flex;
       align-items: center;
       justify-content: center;
       border-radius: 6px;
       background: rgba(14, 17, 24, 0.78);
       border: 1px solid rgba(255, 255, 255, 0.16);
       color: #F4F5F7;
       opacity: 0.48; /* NEVER display: none! Must remain measurable for E2E F10 */
       pointer-events: none;
       transition: opacity 160ms var(--ease-ui), background-color 160ms var(--ease-ui), transform 160ms var(--ease-ui);
     }
     .runner-zoom-pill svg.ic { width: 14px; height: 14px; }
     @media (hover: hover) and (pointer: fine) {
       .runner-insp-card:hover .runner-zoom-pill,
       .runner-card-visual:focus-visible .runner-zoom-pill {
         opacity: 1;
         background: rgba(14, 17, 24, 0.94);
         transform: scale(1.04);
       }
     }
     ```
   - **Kiểm chứng hình học trên thẻ `A8`**:
     - `A8 ×2` nằm ở vùng trên-giữa-trái (`SVG x: 204..256 / 176..332`), chừa nguyên **`49%` góc trên-phải (`~100px`)** trống hoàn toàn.
     - `KHUNG TAY 32p • GỘP A5` nằm ở góc dưới-phải (`SVG y: 409.5..421.5`).
     - Icon `28×28px` tại `top: 6px; right: 6px;` cách xa cả hai nhãn → **diện tích giao nhau = `0px × 0px`**, đồng thời thỏa mãn 100% E2E F10 (`0 < w <= 96`, `0 < h <= 32`, `areaRatio <= 0.20`, `8 <= iconW/H <= 24`) ở cả trạng thái tĩnh không hover!
5. **Viền Xanh Ngọc `#10B981` Cho Thẻ Đã Kiểm Đủ (`.is-inspected`)**:
   - `.runner-insp-card.is-inspected`: `border-color: rgba(16, 185, 129, 0.68); background: linear-gradient(180deg, rgba(16, 185, 129, 0.08) 0%, var(--bg-panel) 58%); box-shadow: inset 0 1px 0 rgba(16, 185, 129, 0.24);`.

---

## 4. Cẩm Nang Kỹ Thuật 3D & WebGL Cho `three@0.173.0` (Agent 2 Execution Playbook)

Tổng hợp trực tiếp từ các skill 3D vừa cài (`threejs-lighting`, `threejs-materials`, `threejs-performance`, `threejs-labels`, `blender-web-3d`, `ui-ux-pro-max/data/stacks/threejs.csv`) và **đối chiếu trực tiếp với mã nguồn `node_modules/three@0.173.0`** của dự án:

### 4.1 Bảng Chênh Lệch API Quan Trọng: `three@0.173.0` (Dự Án) vs `three@0.188` (Docs Skill)
| API / Tính năng | Trong skill (`three@0.188`) | Trong dự án (`three@0.173.0` đã kiểm chứng) | Hành động chuẩn cho Agent 2 |
|---|---|---|---|
| **HDR Environment Loader** | `HDRLoader` (`three/addons/loaders/HDRLoader.js`) | `HDRLoader.js` **KHÔNG tồn tại**; có `RoomEnvironment.js` và `RGBELoader.js` | Dùng **`RoomEnvironment`** từ `'three/examples/jsm/environments/RoomEnvironment.js'` + `THREE.PMREMGenerator` (100% procedural, 0 byte network!). |
| **`scene.environmentIntensity` vs `material.envMapIntensity`** | `threejs-lighting:233` cảnh báo `material.envMapIntensity` chỉ nhân với `material.envMap` riêng | Đã xác minh trực tiếp tại `node_modules/three/build/three.module.js:16457–16461`: khi `material.envMap === null && scene.environment !== null`, renderer gán **`m_uniforms.envMapIntensity.value = scene.environmentIntensity`** (ghi đè `material.envMapIntensity`!) | **Dùng `scene.environmentIntensity` làm đòn bẩy chính** (`0.55` ở `verified`, `0.28` ở `gray_cad`). Vẫn thêm `envMapIntensity` chuẩn hóa trong `sculptParts.js` (`metal: 1.25`, `gold: 1.0`, `frame: 0.90`, `armor: 0.65`, `navy: 0.70`, `gray_cad: 0.45`) để sẵn sàng cho per-material override/nâng cấp sau; phân tách phản xạ vật liệu ngay lập tức nhờ `metalness`/`roughness`/`clearcoat` vật lý có sẵn. |
| **Delta Time (`Timer` vs `Clock`)** | `new THREE.Timer()` trong core `'three'` | `THREE.Timer` **KHÔNG có** trong core `'three'` (chỉ có ở `examples/jsm/misc/Timer.js`) | Giữ bộ đếm `performance.now()` (kèm clamp `dt`) đang chạy ổn định trong `src/client.js`. |
| **Renderer Backend** | `WebGPURenderer` + `three/tsl` | Dự án dùng `THREE.WebGLRenderer` (WebGL2) | **KHÔNG đổi sang WebGPU** (E2E `sample_webgl_canvas` dùng `gl.readPixels` trên WebGL2/SwiftShader). |
| **Shader Precompile** | `await renderer.compileAsync(scene, camera)` | `compileAsync` **CÓ TỒN TẠI** trên `WebGLRenderer` của `0.173.0` | Có thể giữ `prewarmWebGLResourcesOnce()` hiện tại và/hoặc gọi `renderer.compile(scene, camera)` không chặn UI. |

### 4.2 Checklist Kỹ Thuật Bắt Buộc Cho `src/ui/shell3dEnhancements.js`, `src/client.js` & `src/sculptParts.js`
1. **Procedural Studio IBL (`PMREMGenerator` + `RoomEnvironment`)**:
   ```js
   import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

   export function createStudioEnvironment(renderer) {
     const pmrem = new THREE.PMREMGenerator(renderer);
     pmrem.compileEquirectangularShader();
     const roomEnv = new RoomEnvironment();
     const envRT = pmrem.fromScene(roomEnv, 0.04);
     roomEnv.dispose();
     pmrem.dispose();
     return envRT; // caller sets scene.environment = envRT.texture; dispose on retry!
   }
   ```
   - Trong `applyStudioLightingForColorMode(mode)`:
     - `'verified'`: `scene.environmentIntensity = 0.55`; giảm nhẹ `hemiLight.intensity` ~15% (theo `threejs-lighting:75`: tránh `HemisphereLight` cộng dồn quá sáng lên trên `scene.environment`).
     - `'gray_cad'`: `scene.environmentIntensity = 0.28` để giữ bề mặt sơn lót Mr. Surfacer lì mờ trung tính (**BẮT BUỘC** đảm bảo E2E `avgChroma < verified` và `avgChroma < 20.0` trong `test_t1_f07` & `test_t3_p18`!).
   - Trong `src/sculptParts.js`: hiệu chỉnh `envMapIntensity` an toàn trong `getRunnerMaterial` & `getGrayCadMaterial` — **TUYỆT ĐỐI KHÔNG** thay đổi class vật liệu (giữ 44 decal là `THREE.MeshStandardMaterial`), số lượng mesh (`741`), edge lines (`508`, opacity `0.24` ở `gray_cad`), hay thông số `ghost` (`opacity: 0.16, depthWrite: false, renderOrder: 1`).
2. **HiDPI Pixel Ratio & Antialiasing**:
   - Trong `createWebGLRendererSafe()`: `antialias: true`, `alpha: true`, `powerPreference: 'high-performance'`, `renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))`, `renderer.outputColorSpace = THREE.SRGBColorSpace`, `renderer.toneMapping = THREE.ACESFilmicToneMapping`, `renderer.toneMappingExposure = 0.98`.
   - Thêm thuộc tính a11y lên `<canvas id="webglCanvas">`: `role="img"` và `aria-label="Mô hình 3D tương tác RX-93 ν Gundam. Kéo để xoay, cuộn để phóng to."`.
3. **Đĩa Bàn Xoay Contact-AO (Zero Shadow-Pass GPU Overhead)**:
   - Thay `floorDisc` phẳng bằng `CircleGeometry(6.8, 64)` phủ `CanvasTexture` radial-gradient (`userData.isShared = true`, `transparent: true`, `depthWrite: false`) có bóng tiếp xúc tối dịu ở tâm + 2 vòng vạch đo đồng tâm mảnh kiểu xưởng cơ khí (theo khuyến nghị `threejs-lighting/SKILL.md:231` — đẹp như Spline/Shapr3D mà giữ `renderer.shadowMap.enabled = false` siêu nhẹ).
4. **Zero-GC Render Loop & `ResizeObserver`**:
   - Đưa toàn bộ scratch vectors `_tmpVecA`, `_tmpVecB`, `_tmpVecC` ra ngoài `update3DSceneFrame()` để xóa cấp phát `new THREE.Vector3()` mỗi frame (`src/client.js:2513, 2533–2534, 2644`).
   - Gắn `ResizeObserver` vào `#viewport3d` gọi `handleResize()` + `renderStudioImmediate()` mỗi khi sidebar trái/phải thu gọn hoặc mở rộng.
   - Sửa `#btnRetryWebGL`: gọi `studioEnvRT?.dispose()` và `renderer?.dispose()` trước khi khởi tạo lại WebGL, đồng thời tính lại `SECTION_FLOOR_Y` nếu lần khởi động đầu thất bại trước khi dựng Gundam.
5. **CẢNH BÁO SỐNG CÒN VỀ `gl.readPixels` (NON-PRESERVED DRAWING BUFFER)**:
   - **TUYỆT ĐỐI KHÔNG** bỏ qua `renderer.render(scene, camera)` trong `animate()` khi `state.activeTab === 'studio'` (kể cả khi camera đang đứng yên), vì `preserveDrawingBuffer` là `false` — bỏ render frame sẽ làm `sample_webgl_canvas()` của Playwright đọc ra frame đen (`nonZeroAlpha === 0`) và làm trượt hàng loạt test E2E! Chỉ được phép tạm dừng render khi `document.hidden === true` hoặc `state.activeTab !== 'studio'`.

---

## 5. Bảng Guardrail Kiểm Thử & Hợp Đồng Bất Biến (Cho Agents 2, 3 & 4)

| # | Hợp đồng / Test Lock | File nguồn kiểm soát | Bắt buộc tuân thủ |
|---|---|---|---|
| **G1** | **0 Duplicate `id="..."`** trong `public/index.html` & giữ đủ 37 `requiredIds` | `tests/unit/m3_workshop_client.test.js:132–196` | Mỗi ID xuất hiện **đúng 1 lần** (`#kpiDoneSteps`, `#kpiBoxFetch`, `#kpiRetiredRunners`, `#btnGoogleAuth`, `#btnSaveProgress`, `#cloudSaveStatus`, `#btnCinemaRecord`, `#runnerPhaseFilter`, `#runnerSearchInput`, v.v.). |
| **G2** | **Không dùng `border-radius: 999px`** ở bất kỳ đâu; `.mech-switch` & `.mech-deck` **`<= 6px`** | `m3:211` + `test_tier1_features.py:863–877` | Dùng `5px` cho `.mech-switch`/`.mech-deck`, `6px–12px` cho cards/bars, `20px` cho pill chips. |
| **G3** | **Global `svg.ic <= 28×28px`** trên toàn DOM | `test_tier1_features.py:751–761, 805` | Không dùng class `.ic` cho đồ họa lớn; icon trong `.runner-zoom-pill` đặt `14×14px` (`8 <= w,h <= 24`). |
| **G4** | **`.runner-zoom-pill` luôn đo được (`opacity: 0.48 → 1`, KHÔNG `display: none`)** + **0px đè trên thẻ `A8`** | `m1:807–810` + `t1:720–808`, `t2:870–922` | Không sửa SVG `A8` trong `src/manual2d.js`; chuyển `.runner-zoom-pill` sang góc `top: 6px; right: 6px` kích thước `28×28px` (`0 < w <= 96`, `0 < h <= 32`, `areaRatio <= 0.20`). |
| **G5** | **`#kpiDoneSteps` luôn thấy ở Header** & **`#builderNotesInput` điền thẳng được** | `t3:310, 494`, `t4:275`, `t1:1184` | `<strong id="kpiDoneSteps">0/96</strong>` đặt trực tiếp trên nút `#btnHeaderProgress`; `#builderNotesInput` luôn visible trong footer gọn của Cột Phải. |
| **G6** | **Mobile `390×844` & `360×740` `Sách 2D` Above-the-Fold** | `t1:656–680`, `t2:701–725` | `.step2d-supply-strip <= 72px` và `.diagram-2d-box svg` **`top Y < 430px`** trên cả Bước `1-1` & `11-5`; `scrollWidth <= viewportWidth`. |
| **G7** | **M2 3D Engine Invariants** | `tests/unit/m2_sculpt3d_engine.test.js` | Giữ nguyên `329` parts, `12` Fin Funnels, `44` decals (`MeshStandardMaterial` + 26 shared textures), `741` meshes, `508` edges (`0.24` ở `gray_cad`), `ghost` `0.16`, `0` steady-state sprue leaks. |
| **G8** | **Đồng bộ hóa test ở Agent 4 (R5-M4)** | `m3_workshop_client.test.js:199, 213` + `tests/e2e/helpers.py` | Agent 4 cập nhật `m3_workshop_client.test.js` để đọc thêm `public/styles/*.css`, xác thực `backdrop-filter: blur(14px)` và cho phép floating telemetry `#workshopExplainBar`; bổ sung `ensure_studio_options_open(page)` vào `tests/e2e/helpers.py`; thêm `/DESIGN_SPEC.md` & `/PLATFORM_ROADMAP.md` vào `.gcloudignore`. |
| **G9** | **5 Cổng Nghiệm Thu Visual QA (`1440×900` & `1280×720`)** | `ORIGINAL_REQUEST.md:189–194` | (1) `0` chữ cắt cụt thiếu `...` hoặc đè số ở mọi sidebar; (2) Toolbar cả 4 tab gọn đúng **1 hàng** không rớt dòng; (3) `0px` nút đè lên nhãn ảnh runner (xác nhận trực tiếp thẻ `A8`); (4) `0` ranh giới Dark/Light gắt dưới Header; (5) Toàn bộ 96 bước, 37 trang, 40 runner, tìm mã part, chuyển tab mượt, `0` lỗi console. |
