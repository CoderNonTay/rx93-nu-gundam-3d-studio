# Project: RX-93 ν Gundam Double Fin Funnel — Anaheim Mechanical Workshop 3D & 2D Studio Upgrade

## Architecture
- **Overview**: Single-page interactive 3D WebGL & 2D technical assembly manual studio for the **Farmer's Creation (Fortune Meow GK Style) 1/100 MG RX-93 ν Gundam Double Fin Funnel** (`12` sections, `96` low-swap steps `1-1`..`12-3`, `37` plastic runners `A1`–`G6` + `3` special accessories `BASE`, `PE_A47`, `DECAL`, `1,037` pieces, `44` 3D waterslide/foil decal meshes across `10` Master Decal Zones `DZ-01`..`DZ-10`).
- **Module Boundaries & Data Flow**:
  1. **Static Assets & Dataset Layer (`src/kit_complete.json`, `src/manualPack.json`, `public/manuals/*.webp`)**: Canonical 96-step low-swap workflow data and 37 flatbed-normalized manual scan pages (including restored full-frame `runners_d.webp` from `VID_20261226_211506.mp4` at `t = 9.40s` capturing `G3, G4, G5, G6`, full `PE A47`, `BASE`, and `Decal 1..181`).
  2. **2D SVG Technical Blueprint & Runner Visual Engine (`src/manual2d.js`)**: Pure deterministic SVG renderer providing:
     - `render2DAssemblyDiagramSVG(stepObj, runnersMeta, options)` with 3-mode decal rendering (`'step' | 'none' | 'batch_end'`), step-level waterslide callouts, and Step `1-1` enclosed eye sticker `#181` warning in `'batch_end'`.
     - `renderMasterDecalBlueprintSVG(zoneId, runnersMeta)` + `MASTER_DECAL_ZONES` (`DZ-01`..`DZ-10`) for the post-assembly all-at-once decal pass.
     - `RUNNER_VISUAL_CROPS` (40 entries: `A1`..`G6` + `BASE`, `PE_A47`, `DECAL`) and `renderRunnerVisualCardSVG(code, kitData, manualPack)` for 100% crisp runner inspection imagery.
  3. **3D Procedural Sculpt, Sprue, Color & Decal Engine (`src/sculptParts.js`)**: Three.js procedural geometry engine for 329 part assemblies, upgraded with:
     - Floor-aligned Mục 11 charging base (`11-1..11-4` not sunk by `WAIST_SEAT_DY`) and full **12-unit** Fin Funnel attack deployment (`funnelUnits` containing all 12 blades `#1..#12` with staggered double-wing choreography).
     - Zero-leak pooled `SHARED_SPRUE_GEOS` / cached materials + Hangar Side-Rack framing in `buildStepSprueFrame(root, stepParts, kit, alreadyCutKeys, opts)` so Full 96-Step Cinema displays runner-cutting without GPU memory leaks or torso clipping in rear sections (`6, 7, 9`).
     - Enhanced `applyModelColorMode(gundamRoot, mode, opts)` supporting `'verified'` (7-tone Fortune Meow GK), `'gray_cad'` (4-tone Mr. Surfacer Primer CAD), and `'ghost'` / `'frame_only'` X-Ray inner-frame inspection.
     - `POST_ASSEMBLY_DECAL_ZONES` (`DZ-01`..`DZ-10`) metadata on all 44 decal meshes and `applyModelDecalMode(gundamRoot, opts)` supporting `'step'`, `'none'`, `'batch_end'` (clean snap-build during steps 1–96 keeping enclosed `#181` eyes, plus 10-zone post-assembly highlight & camera targets).
  4. **Mechanical Workshop UI, Camera Controller, Cinema & Persistence Client (`public/index.html`, `src/client.js`, `src/firebaseClient.js`)**:
     - Anaheim Mechanical Workshop (Hangar Console) UI with chamfered `4px` industrial switchboards, LED active indicators, color swatches, and permanent `#workshopExplainBar` live Vietnamese telemetry explaining every mode, color scheme, X-ray mode, and decal workflow.
     - CAD-grade `OrbitControls` (`zoomToCursor = true`, `dampingFactor = 0.13`, polar bounds, Smart Active-Part Pivot eliminating up to `9.33u` pivot offsets across 29 steps, `dt`-independent spherical orbit transitions avoiding torso clipping, double-tap/double-click raycast part focus, mobile camera angle dock, and rear-orbit sprue auto-fade).
     - Full 96-Step Cinema & `.webm` recorder with `cinemaShowRunnerCuts = true` (default ON + quick toggle `✂ Cắt Vỉ`), 2-phase pacing (`✂ TÁCH VỈ RUNNER` -> `⚙ ĐÓNG KHỚP LẮP RÁP`), and `clearAndDisposeGroup` zero-leak cleanup.
     - Decluttered `Sách 2D` (zero per-part checkboxes, single-line read-only `.step2d-supply-strip` placing 2D SVG above the fold on `390×844` mobile, synchronized 3-mode Decal selector, and Chapter `#97 / Phụ Lục Dán Decal 1 Lượt` cross-linked to 3D `DZ-01..DZ-10`).
     - Visual `37 Runner` Unbox Inspection Station (40 visual cards with `<svg viewBox>` scan crops, zoom modal, `inspectedRunners` `"✓ Đã kiểm đủ vỉ"` decoupled from auto-computed `retiredRunners`).
     - Offline-first `localStorage` (`rx93_studio_state_v3`) + `firestore.rules`-safe Cloud sync (`completedRunners` for `A1..G6` + compact `<!--rx93:{...}-->` metadata trailer inside `notes <= 1000` chars).
  5. **Express Static Server & Cloud Run Delivery (`server.js`, `.gcloudignore`)**: Serves `public/` on port `8080` with `GET /api/health` (GFE-safe JSON health endpoint) alongside `GET /healthz`, deployed cleanly to Cloud Run `rx93-3d-studio` (`asia-south1`, project `pioneering-principle-z3zd3`).

## Feature Inventory
Every Survey feature assigned a milestone (none unassigned).

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F1 | Restore Full `runners_d.webp` & 40 Runner Crop Map | Restore unclipped Page 4 (`G3, G4, G5, G6`, full `PE A47`, `BASE`, `Decal 1–181`) from `VID_20261226_211506.mp4` (`t=9.40s`) into `public/manuals/runners_d.webp` & `src/manualPack.json`, and export `RUNNER_VISUAL_CROPS` + `renderRunnerVisualCardSVG` for all 37 runners + 3 accessories. | M1 | survey_1, survey_3 |
| F2 | 2D SVG 3-Mode Decal Engine (`'step' \| 'none' \| 'batch_end'`) | Upgrade `render2DAssemblyDiagramSVG(stepObj, runnersMeta, { decalMode })` in `src/manual2d.js` so `'none'` hides all decals (fixing hardcoded `#181`), `'step'` renders accurate waterslide callouts on decal steps, and `'batch_end'` hides outer decals during steps 1–96 while showing enclosed-optic `#181` warning on Step `1-1`. | M1 | survey_2, survey_3 |
| F3 | 2D Master Decal Blueprint Renderer (`DZ-01`..`DZ-10`) | Export `MASTER_DECAL_ZONES` and `renderMasterDecalBlueprintSVG(zoneId, runnersMeta)` in `src/manual2d.js` covering all 10 major subassembly zones and `#1–#181` sheet mappings + pro Gunpla partial-teardown & Mark Setter/Softer guidance. | M1 | survey_2, survey_3 |
| F4 | Cloud Run Health Endpoint & Deploy Ignore Hygiene | Add `GET /api/health` JSON endpoint to `server.js` (bypassing Google Frontend's `/healthz` 404 reservation) and add `.agents/`, `tests/`, `upload/` to `.gcloudignore`. | M1 | survey_3 |
| F5 | Zero-Leak Pooled 3D Sprue & Hangar Side-Rack Framing | Refactor `buildStepSprueFrame` in `src/sculptParts.js` with module-level `SHARED_SPRUE_GEOS`/material caches and `opts = { isFullCinema, activeCamPos, activeTarget }` lateral Hangar Side-Rack framing so Full Video never leaks ~3,500 geometries or clips through RX-93 torso in Mục 6/7/9. | M2 | survey_2 |
| F6 | 3D Geometry Bug Fixes (Mục 11 Floor Alignment & 12 Fin Funnel Attack) | Fix `WAIST_SEAT_DY` floor-sinking bug on `11-1..11-4` charging base (`y >= 0`) and register all 12 Fin Funnel blades (`#1..#12`) in `funnelUnits` for true 12-funnel deployment choreography. | M2 | survey_2 |
| F7 | 3D Surface/Color & Ghost X-Ray Engine | Upgrade `applyModelColorMode` in `src/sculptParts.js` supporting `'verified'` (7-tone Fortune Meow GK), `'gray_cad'` (4-tone Mr. Surfacer Primer CAD with enhanced 48° edge lines), and `'ghost'` translucent armor X-Ray (`opacity ~0.16` outer armor over solid Gunmetal/Chrome inner frame) + `'frame_only'`. | M2 | survey_1, survey_2 |
| F8 | 3D 10-Zone Decal Metadata & Post-Assembly Highlight Engine | Tag all 44 decal meshes with `decalZoneId` (`DZ-01`..`DZ-10`) & `isInternalFoil` (`#181`), export `POST_ASSEMBLY_DECAL_ZONES` camera presets, and upgrade `applyModelDecalMode(gundamRoot, opts)` for `'step' \| 'none' \| 'batch_end'` + active zone pulse highlight. | M2 | survey_2, survey_3 |
| F9 | Declutter `Sách 2D` Mobile Layout (Above-the-Fold Blueprint) | Remove `.step2d-cut-list` per-part checkboxes (`input[data-cut-part]`) and dead station CSS; replace with single-line read-only `.step2d-supply-strip` (`Giữ / +Hộp / Vứt vỏ`) so 2D SVG assembly blueprint renders immediately above the fold on `390×844` mobile without Force-Darktriple-box clutter. | M3 | survey_1, survey_3 |
| F10 | Visual `37 Runner` Unbox Inspection Station | Transform `37 Runner` tab into a visual card grid (37 runners `A1`–`G6` + `BASE`, `PE_A47`, `DECAL` = 40 cards) with crisp `<svg viewBox>` scan crops, click-to-zoom full-sheet modal, filter/search bar, progress bar, and `"✓ Đã kiểm đủ vỉ"` (`inspectedRunners`) decoupled from auto-computed `retiredRunners`. | M3 | survey_1, survey_3 |
| F11 | Anaheim Mechanical Workshop Switchboard & Live Mode Explanation Bar | Redesign 3D HUD & controls into chamfered `4px` Mechanical Workshop switchboards with LED indicators, color swatches, mobile-accessible horizontal tool strip, safe Full-Kit preview banner (preserving current build step!), combine-step `isolateStep` black-screen fix, and `#workshopExplainBar` giving clear Vietnamese explanations whenever switching any mode/color/decal/X-ray setting. | M3 | survey_1, survey_2 |
| F12 | CAD-Grade `OrbitControls` & Camera Ergonomics | Enable `zoomToCursor = true`, `dampingFactor = 0.13`, polar angle bounds, Smart Active-Part Pivot (fixing 29 off-center steps), `dt`-independent spherical orbit transitions (never clipping through Gundam torso), immediate cancellation on user pointer/wheel input, double-tap/double-click raycast part focus, mobile camera preset dock, and rear-orbit sprue auto-fade. | M3 | survey_2 |
| F13 | Full 96-Step Cinema & `.webm` Runner-Cutting Choreography | Enable runner-cutting scenes in Full 96-Step Cinema & `.webm` export (`cinemaShowRunnerCuts = true` default + `✂ Cắt Vỉ` HUD toggle, `2.0×` 2-phase pacing, rear-angle director camera for Mục 6/7/9, composite `.webm` phase captions, and `clearAndDisposeGroup` zero-leak cleanup). | M3 | survey_2 |
| F14 | Synchronized 3D + 2D Post-Assembly Master Decal Pass | Synchronize `decalMode` (`'step' \| 'none' \| 'batch_end'`) across `Xưởng 3D` and `Sách 2D`, providing interactive 3D `[04 • Dán Decal 1 Lượt]` (`DZ-01`..`DZ-10` camera tour + callout pins + sheet zoom) and `Sách 2D` Chapter `#97 / Phụ Lục Dán Decal 1 Lượt` with cross-tab `"Soi vị trí 3D"` jump and per-zone completion ticks. | M3 | survey_1, survey_2, survey_3 |
| F15 | Offline-First `localStorage` & `firestore.rules`-Safe Cloud Sync | Auto-persist full user state to `localStorage` (`rx93_studio_state_v3`) on every change and sync cleanly to Firestore `rx93-studio-db` (`buildSessions/rx93_${uid}`) strictly within the 9 allowed fields of `firestore.rules` (`completedRunners` + `<!--rx93:{...}-->` trailer in `notes <= 1000` chars). | M3 | survey_1, survey_2, survey_3 |
| F16 | Full E2E Suite Pass (Tiers 1–4), Tier 5 Adversarial Hardening & Live Cloud Run Deploy | Pass 100% of requirement-driven Desktop (`1440×900`) & Mobile (`390×844`) Playwright WebGL 2.0 E2E tests (`TEST_READY.md`), complete Tier 5 white-box adversarial hardening, deploy clean production build to Cloud Run `rx93-3d-studio` (`asia-south1`), and verify live HTTPS URL + Vietnamese Critique deliverable. | M4 | ORIGINAL_REQUEST, survey_3 |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | M1: 2D Blueprint Engine, Runner Visual Assets & Server Health | F1, F2, F3, F4 (`src/manual2d.js`, `public/manuals/runners_d.webp`, `src/manualPack.json`, `server.js`, `.gcloudignore`, `tests/unit/m1_*.test.js`) | none | DONE (`sub_orch_m1_r2`: `src/manual2d.js`, `public/manuals/runners_d.webp`, `src/manualPack.json`, `server.js`, `.gcloudignore`, `tests/unit/m1_manual2d_and_assets.test.js`: 24/24 pass, 8,985 assertions; Auditor CLEAN, 2 Reviewers + 2 Challengers APPROVE) |
| 2 | M2: 3D Sculpt Engine, Pooled Side-Rack Sprue & Decal/Color Engine | F5, F6, F7, F8 (`src/sculptParts.js`, `tests/unit/m2_*.test.js`) | none | DONE (`src/sculptParts.js`, `tests/unit/m2_sculpt3d_engine.test.js`: 13/13 pass, 250,408 assertions; Auditor CLEAN, 2 Reviewers + 2 Challengers APPROVE) |
| 3 | M3: Mechanical Workshop UI, OrbitControls, Full Cinema, 37 Runner Station & Persistence | F9, F10, F11, F12, F13, F14, F15 (`public/index.html`, `src/client.js`, `public/bundle.js`, `tests/unit/m3_*.test.js`) | M1, M2 | DONE (`sub_orch_m3_r4`: `public/index.html`, `src/client.js`, `public/bundle.js` `sha256=ab9cb505...`, `tests/unit/m3_workshop_client.test.js`: 46/46 combined unit tests `263,326` assertions + 190/190 4-tier E2E PASS; Auditor CLEAN, 2 Reviewers + 2 Challengers APPROVE) |
| 4 | M4: Final Milestone — E2E Pass (Tiers 1–4), Tier 5 Hardening & Live Cloud Run Deploy | F16 + Victory Audit F10 CSS Remediation (`public/index.html`, `tests/e2e/test_tier1_features.py`, `tests/e2e/test_tier2_boundaries.py`, clean `--production` Cloud Run redeploy) | M3, E2E-Track | DONE (`teamwork_preview_orchestrator_r4_3`: `5/5` unanimous PASS [Auditor `CLEAN` + 4/4 `APPROVE`]; `public/index.html` `sha256=cb5f6d86...`, `public/bundle.js` `sha256=ab9cb505...` unchanged; `46/46` unit tests `263,326` assertions; `190` collected E2E, `10/10` live HTTPS `-k "f10"`; Cloud Run `rx93-3d-studio-00011-px5` `Ready=True`, `100%` traffic, `0_DIFF` HTTPS parity) |
| E2E | E2E Testing Track (Parallel Opaque-Box Suite) | `TEST_INFRA.md`, 4-Tier Playwright WebGL 2.0 + Mobile/Desktop E2E suite (`tests/e2e/`), `TEST_READY.md` | none | DONE (`sub_orch_e2e_r2`: `TEST_INFRA.md`, `tests/e2e/` 190 tests `80+80+22+8`, `TEST_READY.md` published; Auditor CLEAN, 2 Reviewers + 2 Challengers APPROVE) |

## Interface Contracts

### 1. `src/manual2d.js` ↔ `src/client.js` (M1 → M3)
- `export const MASTER_DECAL_ZONES`: Array of **10** zone descriptors (`id`: `'DZ-01'`..`'DZ-10'`, `code`, `title`, `stepRefs`, `decalNumbers`, `meshCount`, `teardownTip`, `sheetRef`, `manualScanPage`).
  - Exact 10 IDs in order:
    1. `'DZ-01'` — Cụm Đầu & Lõi Mắt Kép (`#181` enclosed eye sticker + `#179, #180` crown sensors; 4 meshes; steps `1-1, 1-3`)
    2. `'DZ-02'` — Giáp Ngực & Khoang Lái LOND BELL (`#147–150, #1–13`; 2 meshes; step `2-9`)
    3. `'DZ-03'` — Đôi Giáp Vai GK & Cánh Tay (`#136–137, #148, #151, #18–45`; 4 meshes; step `3-12`)
    4. `'DZ-04'` — Giáp Váy Trước Bất Đối Xứng (`#138, #140, #149, #152, #46–52`; 2 meshes; step `4-8`)
    5. `'DZ-05'` — Giáp Váy Hông & Sau Thruster (`#53–58`; 2 meshes; step `4-9`)
    6. `'DZ-06'` — Giáp Ống Quyển Trước Psycho-Frame (`#59–60, #128–135`; 2 meshes; step `5-9`)
    7. `'DZ-07'` — Má Ngoài Bắp Chân Loe Bell-Bottom (`#61–78`; 2 meshes; step `5-7`)
    8. `'DZ-08'` — Backpack Phản Lực, Beam Rifle & Hyper Bazooka (`#14–17, #160–171, #174–178` + PE `A47`; 0 3D decal meshes / weapon-backpack focus; steps `6-6..8-6`)
    9. `'DZ-09'` — Khiên Chắn GK Ver.CMM (`#139, #147, #172–173`; 2 meshes; step `10-2`)
    10. `'DZ-10'` — 12× Cánh Double Fin Funnel (`#79–127, #153–159`; 24 meshes; step `11-5`)
- `export function render2DAssemblyDiagramSVG(stepObj = {}, runnersMeta = {}, options = {})`:
  - `options.decalMode`: `'step' | 'none' | 'batch_end'` (defaults to `'step'`; also accepts boolean `options.showDecals` fallback where `false -> 'none'`, `true -> 'step'`).
  - Returns valid `<svg ...>` string (`viewBox="0 0 680 270"`).
  - In `'none'`: zero decal badges/callouts rendered on ANY step (including Step `1-1` `#181`).
  - In `'step'`: renders decal callout badges (`class="svg-decal-callout"`) on all decal-bearing steps (`1-1`, `1-3`, `2-9`, `3-12`, `4-8`, `4-9`, `5-7`, `5-9`, `7-4`/`7-5`, `8-4`, `10-2`, `11-5`).
  - In `'batch_end'`: omits outer decal callouts across steps `1-2`..`12-3`, while on Step `1-1` renders `#181` with warning class `class="svg-decal-callout is-internal-warning"` reminding the builder to apply `#181` before closing the helmet clamshell.
- `export function renderMasterDecalBlueprintSVG(zoneId = 'DZ-01', runnersMeta = {})`:
  - Renders a dedicated high-contrast technical 2D decal placement blueprint `<svg ...>` for each `'DZ-01'`..`'DZ-10'` (or `'ALL'` overview) with numbered crimson/amber placement pins, decal ID callouts, and partial-teardown/application notes.
- `export const RUNNER_VISUAL_CROPS`: Object keyed by all 37 runner codes (`'A1'`..`'G6'`) plus `'BASE'`, `'PE_A47'`, `'DECAL'` (40 entries total), each containing `{ code, label, category, sheet, sheetW, sheetH, x, y, w, h, xPct, yPct, wPct, hPct, note }`.
- `export function renderRunnerVisualCardSVG(code, kitData, manualPack)`:
  - Returns a crisp `<svg ...>` string cropping the exact runner/accessory bounding box from `manualPack[crop.sheet]` via `<svg viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid meet"><image .../></svg>` (with automatic part-numbered procedural sprue diagram fallback if `manualPack` lacks the sheet).

### 2. `src/sculptParts.js` ↔ `src/client.js` (M2 → M3)
- `export const POST_ASSEMBLY_DECAL_ZONES`: Array of 10 zone objects (`id`: `'DZ-01'`..`'DZ-10'`, `title`, `step`, `decalNumbers`, `meshCount`, `target`: `[x, y, z]`, `camPos`: `[x, y, z]`, `tip`). IDs `'DZ-01'`..`'DZ-10'` match `MASTER_DECAL_ZONES` 1-to-1.
- `buildSculptedNuGundam(gundamRoot, KIT)`:
  - Returns `{ parts, funnelUnits, ... }` where:
    - `parts` has 329 part entries; `11-1..11-4` base stand parts rest cleanly on/above floor (`y >= -0.02`, no `-0.34` floor sinking).
    - `funnelUnits` contains **all 12** Fin Funnel blade units (`bladeIndex: 0..11`, `side: 'R' | 'L'`, `slotIndex: 0..5`, `restPos`, `restRot`, `attackOffset`, `attackRot`) so `funnelAttack` deploys all 12 Fin Funnels in an iconic double-wing battle formation (backward-compatible with existing `.group` / hinge fields).
    - All **44** decal meshes carry `mesh.userData = { isDecal: true, skipColorMode: true, decalZoneId: 'DZ-01'..'DZ-10', decalStep, decalIds, isInternalFoil: Boolean }`.
- `export function buildStepSprueFrame(stepSprueRoot, stepParts, KIT, alreadyCutKeys, opts = {})`:
  - `opts`: `{ isFullCinema?: boolean, activeCamPos?: THREE.Vector3 | number[], activeTarget?: THREE.Vector3 | number[] }`.
  - Uses pooled `SHARED_SPRUE_GEOS` (`geo.userData.isShared = true`) and cached sign/tag materials + disposes any non-shared transient child geometries/materials when rebuilding `stepSprueRoot` so running 96 steps leaks **0** WebGL geometries/materials.
  - When `opts.isFullCinema` is true (or `activeCamPos` provided), positions the sprue rack in **Hangar Side-Rack Framing** lateral to the active assembly bounding sphere and orients labels toward `activeCamPos` (never clipping through RX-93 torso and never mirroring/flipping labels in Mục 6, 7, 9).
- `export function disposeTransientGroup(group)`: Helper exported to safely dispose any non-shared geometries/materials/textures inside transient Three.js groups (`stepSprueRoot`, `guideArrowsRoot`).
- `export function applyModelColorMode(gundamRoot, mode = 'verified', opts = {})`:
  - `mode`: `'verified'` (7-tone Fortune Meow GK) | `'gray_cad'` (4-tone Mr. Surfacer Primer CAD).
  - `opts.xrayMode`: `'off'` (default) | `'ghost'` (outer `armor`/`navy` meshes rendered semi-transparent `opacity: 0.16, transparent: true, depthWrite: false` revealing solid Gunmetal/Chrome inner frame!) | `'frame_only'` (outer armor hidden completely). Also remains 100% backward-compatible if called as `applyModelColorMode(gundamRoot, 'verified')`.
- `export function applyModelDecalMode(gundamRoot, modeOrBool = 'step', opts = {})`:
  - Backward-compatible: if `typeof modeOrBool === 'boolean'`, `true -> 'step'`, `false -> 'none'`.
  - `modeOrBool`: `'step' | 'none' | 'batch_end'`.
  - `opts`: `{ inMasterPass?: boolean, activeZoneId?: string | null, pulsePhase?: number }`.
  - Visibility rules:
    - `'none'`: all 44 decal meshes `visible = false`.
    - `'step'`: all 44 decal meshes `visible = true`.
    - `'batch_end'`: if `!opts.inMasterPass`, only `isInternalFoil === true` (`#181`, 2 meshes) is `visible = true` while the 42 outer waterslide meshes have `visible = false`; if `opts.inMasterPass === true`, all 44 decal meshes have `visible = true`, and if `opts.activeZoneId` (`'DZ-01'`..`'DZ-10'`) is selected, meshes in that zone get an amber/emerald highlight pulse while other decal zones stay softly visible.

### 3. User-Facing DOM, E2E & Cloud Persistence Contracts (M3 ↔ E2E Testing Track & M4)
- **HTTP & Health**:
  - `GET /` serves `public/index.html` (`200 OK`) + `/bundle.js` (`200 OK`, zero uncaught `pageerror` or `console.error`).
  - `GET /api/health` returns `200 OK` JSON `{"ok":true,"service":"rx93-3d-studio"}`.
- **Main Navigation Tabs**:
  - 4 tabs selectable on Desktop (`1440×900`) and Mobile (`390×844`): `[data-tab="3d"]` / `Xưởng 3D`, `[data-tab="2d"]` / `Sách 2D`, `[data-tab="manual"]` / `Sách Gốc`, `[data-tab="runners"]` / `37 Runner` (preserve existing tab trigger hooks in `index.html` and expose `data-main-tab` aliases if helpful).
- **Tab 1 — `Xưởng 3D` (Mechanical Workshop Console & 3D Viewport)**:
  - **Mechanical Workshop Aesthetic**: Chamfered industrial switchboard controls (`.mech-switch` / `.mech-deck`, `border-radius <= 6px`, LED status bar, `JetBrains Mono` technical codes — no generic `999px` pill bar).
  - **Stage Mode Controls** (all clearly labeled and accessible on desktop & mobile):
    - `[data-stage-mode="assemble"]`: Lắp Từng Bước (`1..96`)
    - `[data-stage-mode="cinema"]` (or `#btnCinemaMenu`): Phim 3D & Xuất Video `.webm`
    - `[data-stage-mode="fullkit"]`: Mô Hình Hoàn Chỉnh (displays non-destructive preview banner `#fullKitReturnBanner` with button to jump right back to the builder's active assembly step!)
    - `[data-stage-mode="decal_pass"]`: Xưởng Dán Decal 1 Lượt (`DZ-01`..`DZ-10` interactive 3D tour)
  - **Surface / Color & Inspection Controls** (directly accessible in horizontal workshop toolbar on both desktop & mobile, not hidden in an unlabeled icon-only menu):
    - Color mode switch (`#btnWorkshopColor` / `[data-color-mode]`): toggles/selects between `'verified'` (`Sơn GK Chuẩn`) and `'gray_cad'` (`Xám Sơn Lót CAD`) with visible color swatches.
    - Decal mode selector (`[data-decal-mode="step"|"none"|"batch_end"]`): 3-way selector synchronized immediately with `Sách 2D`.
    - X-Ray mode switch (`#btnWorkshopXray` / `[data-xray-mode]`): cycles/toggles `'off'` -> `'ghost'` (Bán trong suốt thấy khung xương) -> `'frame_only'` (Tháo hẳn giáp ngoài).
    - Scope switch (`#btnWorkshopScope`), Isolate Step switch (`#btnWorkshopIsolate` — never produces an empty black screen on combine steps!), Part Labels switch (`#btnToggleLabels`), 12 Fin Funnel Attack switch (`#btnToggleFunnel` — deploys all 12 funnels!).
  - **Live Mode Explanation Banner (`#workshopExplainBar`)**:
    - Always present in `Xưởng 3D`; every click on Stage Mode, Color Mode, Decal Mode, X-Ray, Isolate, Scope, or Funnel updates `#workshopExplainBar` with a clear, detailed Vietnamese title + explanation of what changed visually and why builders use that mode.
  - **Camera & `OrbitControls`**:
    - `zoomToCursor === true`, active-part pivot targeting, spherical front/back transitions, `#camPresetsDock` visible on both desktop and mobile (`Trước`, `45°`, `Sau`, `360°`, `Căn tâm`), double-click/double-tap part focus.
  - **Full 96-Step Cinema Runner Cutting**:
    - Toggle `[data-cinema-runner-cuts]` / `#btnCinemaRunnerCuts` defaults to `true` (ON). When Full Cinema runs on a part-cutting step, 3D runner sprue rack & cutting phase are visible during the nip phase without WebGL memory leaks.
  - **Read-Only Diagnostics Hook (`window.__RX93_STUDIO_DEBUG__`)**:
    - Expose a clean read-only getter `window.__RX93_STUDIO_DEBUG__` returning `{ getState, getCameraInfo, getDecalStats, getSprueStats, getMemoryStats, getFunnelStats }` (reflecting live Three.js `camera`, `controls`, `gundamRoot`, `stepSprueRoot`, and `renderer.info.memory` — genuine live engine state, NEVER hardcoded values!) so automated Playwright WebGL E2E tests and Challengers can verify 3D camera pivots, `zoomToCursor`, 44 decal mesh visibilities, sprue visibility in Full Cinema, 12-funnel deployment, and WebGL geometry counts deterministically alongside pixel/DOM checks.
- **Tab 2 — `Sách 2D` (Decluttered Above-the-Fold 2D Blueprint + 3-Mode Decal + Master Decal Pass)**:
  - Zero `input[data-cut-part]` checkboxes (`document.querySelectorAll('[data-cut-part]').length === 0`).
  - Compact `.step2d-supply-strip` (`<= 72px` tall on `390×844` mobile) so `.diagram-2d-box svg` top Y-coordinate is `< 430px` (above the fold on `390×844` phone screen without scrolling!).
  - Synchronized 3-way Decal selector (`[data-decal-mode="step"|"none"|"batch_end"]`):
    - `'step'`: shows SVG `.svg-decal-callout` on decal steps + step decal banner.
    - `'none'`: zero `.svg-decal-callout` in SVG on all 96 steps (including `1-1`) and no step decal banner.
    - `'batch_end'`: zero outer `.svg-decal-callout` on steps `1-2..12-3`; Step `1-1` displays `[data-internal-decal-warning="181"]`; and renders/unlocks the **10-Zone Master Decal Blueprint Pass (`#decalMasterPanel` / Chapter `#97`)** with 10 zone cards (`[data-decal-zone-card="DZ-01".."DZ-10"]`), 2D SVG placement blueprints, per-zone completion checkboxes (`[data-decal-zone-check="DZ-01".."DZ-10"]`), `runners_d` sheet zoom modal trigger, and `[data-jump-3d-zone="DZ-01".."DZ-10"]` jumping directly to `Xưởng 3D` `decal_pass` at that zone!
- **Tab 4 — `37 Runner` (Visual Unbox Inspection Station)**:
  - Renders **40** visual inspection cards (`.runner-insp-card[data-runner-card="<code>"]`: 37 plastic runners `A1`..`G6` + `BASE`, `PE_A47`, `DECAL`).
  - Each card has an unobstructed direct-child visual runner graphic (`.runner-card-visual > svg` or `> img` with rendered width/height > 60px), a compact overlay zoom pill (`.runner-zoom-pill` height `<= 32px`, width `<= 96px`, nested `svg.ic` width/height `<= 24px` — never inflated by descendant `svg` rules or occluding the card visual!), click-to-zoom modal (`#runnerZoomModal`), unbox tick control (`[data-runner-inspect="<code>"]`), piece count badge, and separate read-only assembly retirement badge (`[data-runner-retired-badge]`).
  - Completing assembly steps (`completedSteps`) updates retirement badges automatically **without** mutating `inspectedRunners`!
- **Persistence & Firestore Sync**:
  - `localStorage.getItem('rx93_studio_state_v3')` automatically saves and restores across `page.reload()`: `routeMode`, `currentStep`, `decalMode`, `colorMode`, `xrayMode`, `completedSteps`, `inspectedRunners`, `inspectedExtras`, `decalZonesDone`, `cinemaShowRunnerCuts`, `notes`.
  - Firestore payload builder (`buildFirestoreSessionPayload`) produces ONLY the exact 9 allowed keys in `firestore.rules` (`ownerId`, `kitName`, `routeMode`, `currentStep`, `completedSteps`, `completedRunners`, `notes`, `createdAt`, `updatedAt`) with `completedRunners` restricted to `A1..G6` (`<= 37`) and `notes.length <= 1000`.

## Code Layout
- `/home/antigravity/public/index.html` — Application HTML shell & Mechanical Workshop CSS (Desktop + Mobile responsive)
- `/home/antigravity/public/bundle.js` — Bundled client output emitted by `/usr/local/bun/bin/bun run build`
- `/home/antigravity/public/manuals/*.webp` — Normalized manual & runner scan sheets (`runners_a..d.webp`, `cover.webp`, `sec1..sec12_03b.webp`)
- `/home/antigravity/src/client.js` — Main client controller (UI tabs, Three.js scene/camera/cinema, 2D reader shell, 37 Runner grid, `localStorage` + Firestore sync)
- `/home/antigravity/src/sculptParts.js` — Procedural 3D RX-93 sculpt engine, pooled 3D sprue rack, color/X-ray engine, 44-mesh 10-zone decal engine
- `/home/antigravity/src/manual2d.js` — Procedural 2D SVG assembly diagram engine, 3-mode decal overlays, 10-zone Master Decal Blueprint SVG renderer, 40-item runner visual crop map & card SVG renderer
- `/home/antigravity/src/manualPack.json` — Embedded base64 WebP dictionary for instant zero-latency manual/runner sheet rendering
- `/home/antigravity/src/kit_complete.json` — Canonical 96-step low-swap kit dataset (read-only reference)
- `/home/antigravity/src/firebaseClient.js` & `/home/antigravity/firestore.rules` — Firebase Auth & Firestore `rx93-studio-db` client/rules
- `/home/antigravity/server.js` & `/home/antigravity/.gcloudignore` — Express static production server (`PORT=8080`, `/api/health`) & Cloud Run upload filter
- `/home/antigravity/tests/unit/` — Module unit & integration tests (`m1_*.test.js`, `m2_*.test.js`, `m3_*.test.js`)
- `/home/antigravity/tests/e2e/` — Opaque-box 4-tier (+ Tier 5 hardened) Playwright WebGL 2.0 Desktop & Mobile E2E test suite

## Synthesized Vietnamese Requirement Analysis & Constructive Critique (Phân Tích & Phản Biện Chuyên Sâu)
1. **Bỏ tick từng part lúc lắp ở `Sách 2D` & chuyển tick kiểm vỉ + hình vỉ sang tab `37 Runner`**:
   - **Đồng tình 100%**: Khi đang cầm kìm GodHand và dao gọt nub lắp từng bước (2–8 mảnh), không ai bỏ kìm xuống bấm 6–9 ô checkbox lẻ trên điện thoại rồi mới cuộn xuống xem bản vẽ; trên màn `390×844` khối `.step2d-cut-list` cao ~550px làm bản vẽ 2D bị đẩy tụt hoàn toàn khỏi màn hình đầu tiên, lại không hề lưu `localStorage`. Ngược lại, kiểm vỉ khi vừa khui hộp (trước khi xé bọc nilon để bảo hành thiếu/lỗi đúc với kit GK hãng thứ 3) là quy trình sống còn.
   - **Phản biện tinh chỉnh (2 điểm)**: (a) Xóa sạch 100% checkbox từng part nhưng **giữ lại 1 dải chip vật tư chỉ-đọc siêu gọn (~36px)** báo vỉ nào *Giữ trên tay / +Lấy từ hộp / Cắt xong vứt vỏ* để bảo toàn giá trị cốt lõi `-63.5%` lượt đổi vỉ mà bản vẽ 2D vẫn nằm trọn ngay trên màn hình đầu tiên; (b) Mở rộng danh sách kiểm hộp từ 37 vỉ nhựa lên **40 mục (37 vỉ `A1–G6` + Đế Bát Giác + Tấm Kim Loại Photo-Etch `A47` + Tờ Decal Nước `1–181`)** kèm khôi phục khung hình gốc `t = 9.40s` từ video scan cho `G3–G6` & `A47`, đồng thời **tách bạch trạng thái "Đã kiểm đủ khi mở hộp" khỏi trạng thái "Vỉ đã cắt hết & vứt vỏ"** để khi lắp không bị tự động tick nhầm vào bảng kiểm hộp.
2. **Video Full (`Phim 3D`) có cảnh cắt Runner + Tối ưu kéo thả góc nhìn 3D**:
   - **Phân tích nguyên nhân gốc**: `Phim Full` hiện đã dựng ngầm vỉ 3D mỗi bước nhưng bị 4 cờ `state.cinemaMode !== 'full'` ẩn đi (và rò rỉ ~3.500 Geometry!). Còn kéo thả khó chịu là do 29/96 bước đặt tâm xoay lệch xa chi tiết đang lắp tới `9.33` đơn vị, tắt `zoomToCursor`, `dampingFactor = 0.07` trượt quá lâu, và nội suy phẳng Descartes xuyên qua bụng Gundam khi đảo Trước ↔ Sau.
   - **Phản biện tinh chỉnh cho Phim Full**: Nếu bật cảnh cắt vỉ ở tốc độ cũ `4.0×` (`0.6s/bước`), vỉ nhựa sẽ chớp tắt 89 lần trong `0.16s` gây nhức mắt, và ở Mục 6/7/9 vỉ sẽ đâm xuyên ngực Gundam. Giải pháp tối ưu là dàn dựng **Giá Treo Vỉ Bên Hông Xưởng (Hangar Side-Rack)** không đâm xuyên mô hình, nhịp 2 pha mượt ở `2.0×`, **mặc định BẬT cảnh cắt vỉ trong Phim Full** nhưng kèm **công tắc nhanh `[✂ Cắt Vỉ: Bật/Tắt]`** ngay trên thanh Cinema để người xem vừa có phim xưởng lắp ráp đầy đủ từ vỉ nhựa, vừa có thể chuyển sang timelapse thuần khớp nối khi muốn xem nhanh!
3. **Sách 2D có mode Có Decal / Không Decal + Tính năng "Lắp xong rồi dán Decal 1 lượt" cho cả 3D & 2D**:
   - **Đánh giá 10/10 (Chuẩn quy trình thợ Gunpla/GK chuyên nghiệp)**: Lắp thô sạch 100% rồi mới tách cụm lớn để kẻ lằn chìm, dán decal nước đồng loạt 1 mẻ với *Mark Setter/Softer* và phủ *Topcoat* giúp tránh mồ hôi tay/bụi nhám làm rách tem và giúp căn thẳng trục đối xứng trên giáp phân mảng GK. Đặc biệt, sách giấy gốc của Farmer's Creation **không hề in trang sơ đồ vị trí dán decal nước `1–178` ở cuối sách**, nên tính năng **10 Trạm Vùng Dán Decal 1 Lượt (`DZ-01..DZ-10`)** đồng bộ giữa Phụ lục 2D và Xưởng 3D bay camera cận cảnh lấp đúng khoảng trống lớn nhất của bộ kit!
   - **Phản biện sống còn (Bẫy Decal Lõi Kín `#181` & Mẹo 12 Cánh Funnel)**: Riêng **Sticker kim loại đôi mắt `#181` ở Bước `1-1`** bị khóa chìm hoàn toàn bên trong mặt nạ và vỏ mũ đầu từ Bước `1-2` (nếu đợi lắp xong cả robot mới dán sẽ phải cạy đầu rất dễ gãy sừng V-Fin `G1㉖`!). Do đó ở chế độ *"Lắp xong dán Decal 1 lượt"*, app ẩn sạch 42 cụm tem vỏ ngoài suốt 96 bước lắp nhưng **tự động giữ thẻ cảnh báo vàng ở Bước `1-1` nhắc dán ngay mắt chìm `#181`**, đồng thời ở Trạm `DZ-10` khuyên dán tem `01–12` cho 12 cánh Fin Funnel trước khi kẹp cứng chốt chữ H `G4①/②`.
4. **Phong cách Xưởng Cơ Khí (Mechanical Workshop), nút đổi Mode dễ dùng & giải thích kỹ từng chế độ / màu Model**:
   - **Phản biện thẩm mỹ**: Tránh lạm dụng sọc vàng-đen cảnh báo lòe loẹt làm rối mắt trên điện thoại; chất **Xưởng Cơ Khí Chuẩn (Anaheim Precision Hangar)** nằm ở bảng công tắc kim loại phay tối vát góc `4px`, đèn vạch LED cam/ngọc rõ trạng thái, đưa các công tắc `Màu Sơn GK 7 Tông ⇄ Xám Sơn Lót Primer CAD`, `Decal 3 Chế Độ`, `X-Ray Bán Trong Suốt (Ghost Frame)` ra thanh công cụ trực diện dễ bấm trên cả mobile & desktop, đi kèm **Thanh Giải Thích Kỹ Thuật Trực Tiếp (`#workshopExplainBar`)** giải thích rõ công dụng thực tế của từng chế độ ngay khi người dùng chạm tay chuyển đổi.

---

# Round 5 Addendum: Dark Technical SaaS UI/UX Overhaul, 3D Skills & Open-Core Platform Roadmap

## Round 5 Architecture & Disjoint File Layout
- **CSS Modularization (Zero-Collision Parallel Layout)**: Extract the inline `<style>` from `/home/antigravity/public/index.html` into 4 domain stylesheets under `/home/antigravity/public/styles/` served natively by `server.js` (`text/css; charset=UTF-8`, gzip, `ETag`, `Cache-Control: no-cache, must-revalidate`):
  - `/home/antigravity/public/styles/tokens.css` — 4-tier Dark Technical SaaS surfaces (`#090B10` / `#0E1118` / `#151923` / `#1D2331`), hairline borders (`1px solid rgba(255,255,255,0.08)`), primary CTA `#F08224`, completion emerald `#10B981`, floating paper `#F8F7F4`, runner card tray `#E6E9EF`, typography (`Be Vietnam Pro` + `JetBrains Mono`), glassmorphism blur (`14px`), spacing & radii tokens.
  - `/home/antigravity/public/styles/shell-3d.css` — Header (`54–56px` 1-row), 4-tab segmented control, mini progress trigger & `#headerProgressPopover`, borderless `#viewport3d`, floating glass top/bottom toolbars (`backdrop-filter: blur(14px)`), animating-only `#animPhaseHint` badge, floating `#workshopExplainBar` telemetry chip, 3-tier Right Sidebar, smooth sidebar collapse, centered WebGL fallback card.
  - `/home/antigravity/public/styles/docs-runners.css` — Unified Dark Shell + elevated `#F8F7F4` floating paper sheets for `Sách 2D` & `Sách Gốc`, single-row desktop toolbars (`1440×900` & `1280×720`), `.pdf-toc-label` ellipsis (`line-height >= 1.45`), compact mobile `390×844` rules (`top Y < 430px`, supply strip `<= 72px`), 4-column `37 Runner` grid (`gap: 16px`), `#E6E9EF` `padding: 12px` visual frames, top-right magnifying-glass `.runner-zoom-pill` (`26–28px`, resting `opacity: 0.48` → hover `1`, zero overlap on `A8`), emerald `#10B981` inspected borders.
  - `/home/antigravity/public/styles/motion.css` — `150ms–220ms` micro-interactions, popover/tab/sidebar transitions, thin Dark Mode scrollbars across all 4 tabs, `prefers-reduced-motion` safeguards.
- **Modular JS Helpers**:
  - `/home/antigravity/src/ui/shell3dEnhancements.js` — `RoomEnvironment` PMREM studio IBL (`three@0.173.0`), grounded turntable Contact-AO disc, `ResizeObserver` smooth sidebar collapse, header mini-progress popover & animating-only phase badge controllers, safe `#btnRetryWebGL` renderer disposal.
  - `/home/antigravity/src/ui/docsRunnersEnhancements.js` — TOC `.pdf-toc-label` + `title` tooltip renderers, compact `37 Runner` header/toolbar & non-overlapping icon-only `.runner-zoom-pill` builders.
- **Installed Project Skills** (`/home/antigravity/.agents/skills/`, ignored by `.gcloudignore` `/.agents/`):
  - UI/UX: `frontend-design`, `web-design-guidelines`, `ui-ux-pro-max` (complementing locally pre-installed `impeccable`, `design-taste-frontend`, `emil-design-eng`, `mobile-native`, `modern-web-guidance`, `web-app-development`).
  - 3D/WebGL/Blender: `cloudai-x/threejs-skills`, `czlonkowski/blender-web-3d-skill` (`blender-web-3d`), and 8 curated hard-surface/GLB/Meshy skills from `arjun988/blender-skills`.
- **Strategic Documents**:
  - `/home/antigravity/DESIGN_SPEC.md` (added to `.gcloudignore`)
  - `/home/antigravity/PLATFORM_ROADMAP.md` (added to `.gcloudignore`)

## Round 5 Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F17 | UI/UX & 3D Skill Suite Installation | Install `frontend-design`, `web-design-guidelines`, `ui-ux-pro-max`, `cloudai-x/threejs-skills`, `czlonkowski/blender-web-3d-skill`, and 8 curated `arjun988/blender-skills` into `/home/antigravity/.agents/skills/` cleanly without bloat. | R5-M1 | ORIGINAL_REQUEST, survey_3 |
| F18 | `DESIGN_SPEC.md` & Modular CSS Token Split | Author `DESIGN_SPEC.md` grounded in Spline/Shapr3D, Linear/Raycast/Vercel, and Figma/Acrobat Dark Mode benchmarks + extract inline `<style>` from `public/index.html` into `public/styles/{tokens,shell-3d,docs-runners,motion}.css`. | R5-M1 | ORIGINAL_REQUEST, survey_1, survey_2 |
| F19 | Minimalist 1-Row Header & Mini Progress Popover | Redesign `<header>` to `54–56px` 1 row (`ν93` + `RX-93 ν Gundam` + `GK 1/100`, 4-tab segmented slider, compact `#btnHeaderProgress` showing `<strong id="kpiDoneSteps">0/96</strong>` opening `#headerProgressPopover` with `#kpiBoxFetch`, `#kpiRetiredRunners`, Google Auth/Sync). | R5-M2 | ORIGINAL_REQUEST, survey_1 |
| F20 | Borderless Xưởng 3D, Floating Glass HUD & Three.js PBR/IBL | Full-bleed `#viewport3d` with floating glass toolbars (`backdrop-filter: blur(14px)`), animating-only `#animPhaseHint` badge, 3-tier Right Sidebar + `ResizeObserver` sidebar collapse, centered WebGL fallback card, restored `#btnCinemaRecord`, floating 0px-footprint `#workshopExplainBar`, and `RoomEnvironment` PMREM IBL + `envMapIntensity` calibration (`three@0.173.0`). | R5-M2 | ORIGINAL_REQUEST, survey_1, survey_3 |
| F21 | Unified Dark Shell + Elevated `#F8F7F4` Paper (`Sách 2D` & `Sách Gốc`) | Eliminate Dark/Light cliff below Header by converting `.pdf-reader-shell`, sidebars, toolbars, scroll viewport, and scrollbars to Dark Mode while floating `.pdf-sheet` & `.orig-scan-sheet` as elevated `#F8F7F4` paper sheets with soft shadow. | R5-M3 | ORIGINAL_REQUEST, survey_2 |
| F22 | Single-Row `Sách 2D`/`Sách Gốc` Toolbars, Zero Clipping & Vietnamese Polish | Fit `Sách 2D` & `Sách Gốc` toolbars on 1 row at `1440×900` & `1280×720`; add `.pdf-toc-label` (`text-overflow: ellipsis`, `line-height >= 1.45`) + `title` tooltips on all `98` + `37` sidebar items with `flex-shrink: 0; gap: 8px`; verify `'Bìa Kit Màu'` and all Vietnamese diacritics; protect `390×844` mobile above-the-fold (`top Y < 430px`, supply strip `<= 72px`). | R5-M3 | ORIGINAL_REQUEST, survey_2 |
| F23 | Redesigned `37 Runner` 4-Col Gallery & Non-Overlapping `A8` Zoom Icon | 4-col grid (`gap: 16px`), 1-line intro, combined progress+search+`#runnerPhaseFilter` bar, `#E6E9EF` (`padding: 12px`) card visual frames, compact top-right magnifying-glass `.runner-zoom-pill` (`26–28px`, resting `opacity: 0.48` → hover `1`, zero overlap on `A8` `KHUNG TAY 32p • GỘP A5`), `#10B981` inspected emerald borders. | R5-M3 | ORIGINAL_REQUEST, survey_2 |
| F24 | `PLATFORM_ROADMAP.md` (5-Part Open-Core SaaS Blueprint) | Author detailed 5-part SaaS architecture & product plan at `/home/antigravity/PLATFORM_ROADMAP.md` grounded in RX-93 metrics (`bundle.js` split, `kit-manifest.json`, 5-stage AI + HITL pipeline, Open-Core + Creator Skill + MCP, Cloud & Cost table, 3-phase rollout). | R5-M5 | ORIGINAL_REQUEST, survey_3 |
| F25 | Motion Polish, Integration, `.gcloudignore` & Test Reconciliation | Integrate Agent 2 + Agent 3 cleanly, add `150ms–220ms` micro-interactions & thin dark scrollbars (`motion.css`), update `.gcloudignore` (`/DESIGN_SPEC.md`, `/PLATFORM_ROADMAP.md`), update `m3_workshop_client.test.js` (`backdrop-filter: blur(14px)` + external CSS coverage) & `tests/e2e/helpers.py` (`ensure_studio_options_open`), rebuild `public/bundle.js`. | R5-M4 | ORIGINAL_REQUEST, survey_1, survey_2, survey_3 |
| F26 | Live Browser Visual QA (`1440×900` & `1280×720`) & 5 Mandatory Gates + Independent Verification | Pass all 47+ unit tests, 190 Playwright E2E tests, all 5 mandatory Visual QA gates at both `1440×900` & `1280×720` (0 clipping, 1-row toolbars, 0 button overlap on `A8`/all 40 cards, 0 Dark/Light cliff, 0 console errors), and unanimous 5/5 Independent Verification Gate (2 Reviewers + 2 Challengers + Forensic Auditor). | R5-M4 | ORIGINAL_REQUEST, survey_1, survey_2 |

## Round 5 Milestones
| # | Name | Owner / Role | Exclusive File Ownership | Dependencies | Status |
|---|---|---|---|---|---|
| R5-M1 | Skills Install, Research, `DESIGN_SPEC.md` & CSS Split | Agent 1 (`r5_agent1_designer`) | `.agents/skills/*`, `DESIGN_SPEC.md`, `public/styles/{tokens,shell-3d,docs-runners,motion}.css`, initial `<style>` extraction in `public/index.html` | Survey | DONE (30 curated skills verified, `DESIGN_SPEC.md` 480 lines, 4 CSS files HTTP 200 `text/css`, `<body>` SHA-256 bit-exact, 47/47 unit tests pass) |
| R5-M5 | Open-Core SaaS Platform Roadmap (`PLATFORM_ROADMAP.md`) | Agent 5 (`r5_agent5_architect`) | `PLATFORM_ROADMAP.md` | Survey | DONE (`PLATFORM_ROADMAP.md` 1,323 lines, 102 KB, 5 Mermaid diagrams, 2 valid `kit-manifest.json` examples passing 10/10 strict invariants) |
| R5-M2 | Core Shell & 3D Studio Overhaul | Agent 2 (`r5_agent2_shell_3d`) | `public/styles/shell-3d.css`, `src/sculptParts.js`, `src/ui/shell3dEnhancements.js`, `public/index.html` (Header & `#tab-3d`), `src/client.js` (Header & Tab 1) | R5-M1 | DONE (`shell3dEnhancements.js`, `sculptParts.js`, `shell-3d.css`, Header/`#tab-3d`, `bundle.js` built; 37/37 M1+M2 pass; 9/10 M3 pass pending scheduled `m3:199,213` update in R5-M4) |
| R5-M3 | Blueprint (`Sách 2D`/`Sách Gốc`) & `37 Runner` Gallery | Agent 3 (`r5_agent3_docs_runners`) | `public/styles/docs-runners.css`, `src/ui/docsRunnersEnhancements.js` (+ Tab 2/3/4 HTML/JS patch spec in handoff; zero concurrent edits to `index.html`/`client.js`) | R5-M1 | DONE (`docs-runners.css` 1,986 lines 298 balanced blocks 0 missing vars 0 `999px`; `docsRunnersEnhancements.js` 262 lines verified; Patch A & Patch B ready for Agent 4) |
| R5-M4 | Motion, Integration, Build/Test, Visual QA (`1440×900`/`1280×720`) & Final Gate | Agent 4 (`r5_agent4_integrator_qa`) + Iter 2–4 Fixes + Final 5-Agent Gate | `public/styles/motion.css`, final merge of `public/index.html` & `src/client.js`, `public/styles/{shell-3d,docs-runners}.css`, `.gcloudignore`, `tests/unit/m3_workshop_client.test.js`, `tests/e2e/helpers.py`, `public/bundle.js` | R5-M2, R5-M3, R5-M5 | **DONE** — Unanimous **5/5 Iteration 4 Independent Gate PASS** (Whole-Project Forensic Auditor **CLEAN**, 2 Reviewers **APPROVE**, 2 Challengers **APPROVE**): bit-exact `bundle.js` (`ce1cecc0...`, `3,770,844 B`), `47/47` unit tests (`263,379` expects), `190/190` Agent 4 + `135/135` Iter 1 + `57/57` Iter 2 + `39/39` Iter 4 live WebGL2 E2E PASS (`0` skips/weakening), `5/5` Mandatory Visual QA Gates verified via 57+ rendered PNG screenshots across 10 viewports (`1025..1440px`, `390×844`, `360×740`), neutral 5500K `gray_cad` calibration (`15/15` chroma checks PASS), `0` console/page/HTTP errors |

