# TEST_INFRA — Multi-Kit Mecha Studio (Round 6 Industrial Mecha Precision 3D & 2D Platform)

## 1. Opaque-Box E2E Harness Architecture

This 4-tier opaque-box E2E suite verifies the **Multi-Kit Mecha Studio** platform (supporting 6 playable multi-brand kits led by **Farmer's Creation 1/100 MG RX-93 ν Gundam Double Fin Funnel** `rx93-nu-verka` alongside Bandai `rx78-beyond-global`, Motor Nuclear `mnq-xh05-aobing`, In Era+ `inera-ruling-type01`, SNAA `snaa-yr04-lancelot`, and Kotobukiya `koto-fa001-stylet-xf3`) strictly as an **opaque box** over HTTP (`base_url`), real Chromium DOM/CSS/SVG, live WebGL 2.0 (`gl.readPixels` inside `requestAnimationFrame`), per-kit `localStorage` (`mecha_studio_state_v4:<kitId>` + `rx93_studio_state_v3` mirror + `mecha_studio_theme_v1`), and the read-only `window.__MECHA_STUDIO_DEBUG__` (and legacy alias `window.__RX93_STUDIO_DEBUG__`) contract defined in `PROJECT.md § Round 6 Interface Contracts`.

- **Zero Source Imports / Zero Mocks**: No test, fixture, or script imports, patches, or modifies `src/**`, `public/**`, `server.js`, `package.json`, `.gcloudignore`, `firestore.rules`, or `tests/unit/**`. The exact same **319-test** suite executes seamlessly against both an ephemeral localhost `node server.js` instance and an external HTTPS deployment (`E2E_BASE_URL`).
- **Dynamic Ephemeral Port, Fail-Fast Readiness & `localhost` Origin Safety (`tests/e2e/conftest.py`)**:
  - When `E2E_BASE_URL` is unset, `conftest.py` binds `127.0.0.1:0` to allocate an ephemeral free TCP port, spawns `node /home/antigravity/server.js` with `PORT=<free_port>` and `start_new_session=True`, polls `http://127.0.0.1:<port>/healthz` (failing fast if `proc.poll() is not None`), and yields `http://localhost:<port>` (`localhost` prevents `firebaseClient.js` from triggering a mid-test `127.0.0.1 -> localhost` redirect).
  - On session teardown, `SIGINT`, or `SIGTERM` (`signal.signal(signal.SIGTERM, _on_sigterm)` + `atexit` + `pytest_sessionfinish` + `finally:`), `_terminate_active_servers()` terminates every tracked process group (`SIGTERM` -> `SIGKILL` escalation), leaving **0 orphan processes**.
  - When `E2E_BASE_URL` is set, `conftest.py` checks readiness on `GET /` (never `/healthz`, which Cloud Run GFE reserves) and spawns no local server.
- **Chromium SwiftShader WebGL 2.0 & 5 Lazy Parked Session Holders (`tests/e2e/conftest.py`)**:
  - Launches headless Chromium (`/opt/ms-playwright`) with `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist --disable-dev-shm-usage --host-resolver-rules=MAP localhost 127.0.0.1` and stubs external `https://fonts.googleapis.com/**` (`200 text/css`) and `https://fonts.gstatic.com/**` (`204`) so sandbox TLS interception never causes spurious console errors.
  - Provides **5 lazy-booted session holders** (parking all 4 idle holders before yielding so **at most 1 active SwiftShader WebGL2 loop** ever runs):
    1. `catalog_page` — Hangar Catalog `/` (`1440×900`, Titanium Matte Light)
    2. `mobile_catalog_page` — Hangar Catalog `/` (`390×844`, `is_mobile=True, has_touch=True`)
    3. `desktop_page` & `page` (alias) — RX-93 Workshop `/kit/rx93-nu-verka` (`1440×900`)
    4. `mobile_page` — RX-93 Workshop `/kit/rx93-nu-verka` (`390×844`, `is_mobile=True, has_touch=True`)
    5. `kit2_page` — Kit #2 Workshop `/kit/rx78-beyond-global` (`1440×900`)
  - Splits SPA readiness waits cleanly into `_wait_hangar_ready()` (`#view-hangar` visible, `#hangarHeader`, `#hangarKitGrid`, `.hangar-kit-card[data-kit-id] >= 1`, `#view-workshop` hidden) and `_wait_workshop_ready(expected_kit_id)` (`#view-workshop` visible, `#view-hangar` hidden, `window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__` defined, `getKitInfo().id === expected_kit_id`, `getState().currentStep` populated, `[data-tab="3d"]` visible, `#studioTimelineBar` present, `#webglCanvas.width > 0` or fallback visible).
  - `ManagedStudioPage.fast_reset()` / `fast_reset_catalog()` restores canonical viewport dimensions, resets `data-theme="light"`, closes open dialogs/modals (`#runnerZoomModal`, `#origRefModal`, `#svg2DZoomModal`), resets unified `#studioTimelineBar` (`#btnTimelineRunnerCuts` ON, `#btnTimelinePlay` paused, `[data-playback-scope="step"]`), resets `#runnerQuickFilters [data-runner-filter="all"]`, handles collapsible `#stepsDrawer` + grouped `<details class="drawer-section-group">` (resetting to first step and re-collapsing `#stepsDrawer`), clears `.step2d-part-tray input[type="checkbox"]:checked` and all inspection/decal-zone/completion toggles, resets `decalMode='step'`, `colorMode='verified'`, `xrayMode='off'`, `isolateStep=False`, `funnelAttack=False`, clears `localStorage` (`mecha_studio_state_v4:*`, `rx93_studio_state_v3`, `mecha_studio_theme_v1`), reloads `default_path` if anything remains dirty, and clears error buffers.
- **Strict Zero-`/tmp` & Working-Tree Hygiene (`tests/e2e/run_e2e.sh`, `pytest.ini`, `conftest.py`, `capture_r6_screenshots.py`)**:
  - `TMPDIR`, `TEMP`, `TMP`, and `--basetemp` are isolated inside `/home/antigravity/.gemini/jetski/scratch/teamwork_tmp/...` (with empty/missing `TMPDIR` fallback guarded in `conftest.py` and `capture_r6_screenshots.py`).
  - `sys.dont_write_bytecode = True`, `PYTHONDONTWRITEBYTECODE=1`, and `-p no:cacheprovider` + `norecursedirs = __pycache__ .pytest_cache screenshots_r6` in `pytest.ini` ensure **0 bytes** written to `/tmp`, `.pytest_cache`, or `__pycache__`.

---

## 2. CLI Usage, Tier Filtering & `1440×900` Screenshot Capture

```bash
# Run full 4-tier opaque-box E2E suite (319 tests, spawns ephemeral local server.js)
bash /home/antigravity/tests/e2e/run_e2e.sh

# Run individual tiers (1, 2, 3, or 4)
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 1   # 140 tests (80 F1..F16 + 60 R6-F1..R6-F12)
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 2   # 140 tests (80 F1..F16 + 60 R6-F1..R6-F12)
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 3   # 29 pairwise tests (p01..p29)
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 4   # 10 end-user journeys (journey01..journey10)

# Run Round 6 companion files specifically
bash /home/antigravity/tests/e2e/run_e2e.sh /home/antigravity/tests/e2e/test_tier1_r6_features.py
bash /home/antigravity/tests/e2e/run_e2e.sh /home/antigravity/tests/e2e/test_tier2_r6_boundaries.py

# Dry-run collection check (0 warnings, 319 collected tests)
bash /home/antigravity/tests/e2e/run_e2e.sh --collect-only -q

# Capture deterministic 1440x900 Light + Dark + Kit #2 screenshots & telemetry report.json
/opt/pyenv/shims/python3 -B /home/antigravity/tests/e2e/capture_r6_screenshots.py --help
/opt/pyenv/shims/python3 -B /home/antigravity/tests/e2e/capture_r6_screenshots.py \
  --out-dir /home/antigravity/tests/e2e/screenshots_r6
# Optional flags: --base-url http://localhost:8080 --timeout-ms 30000 --skip-optional
```

---

## 3. Tier Count Summary (`N = 28` Features: `F1..F16` + `R6-F1..R6-F12`)

| Tier | File(s) | Marker | Explicit `def test_*` Count | `@pytest.mark.parametrize` |
|---|---|---|---:|---:|
| **Tier 1** — Core (`F1..F16`) + Round 6 (`R6-F1..R6-F12`) Functional | `tests/e2e/test_tier1_features.py` (`80`) + `tests/e2e/test_tier1_r6_features.py` (`60`) | `tier1` | **140** (`5` / feature) | `0` |
| **Tier 2** — Core (`F1..F16`) + Round 6 (`R6-F1..R6-F12`) Boundaries | `tests/e2e/test_tier2_boundaries.py` (`80`) + `tests/e2e/test_tier2_r6_boundaries.py` (`60`) | `tier2` | **140** (`5` / feature) | `0` |
| **Tier 3** — Cross-Feature Pairwise Interactions | `tests/e2e/test_tier3_pairwise.py` (`p01..p22` + `p23..p29`) | `tier3` | **29** | `0` |
| **Tier 4** — Multi-Step End-User Journeys | `tests/e2e/test_tier4_workflows.py` (`journey01..journey08` + `journey09..journey10`) | `tier4` | **10** | `0` |
| **Total** | `6` test modules + `conftest.py` + `helpers.py` + `capture_r6_screenshots.py` | `tier1..tier4` | **`319`** | **`0`** |

---

## 4. Complete Feature Coverage Matrix (`F1..F16` + `R6-F1..R6-F12`)

### 4.1 Preserved & Round 6-Aligned Core Invariants (`F1..F16` — `80` Tier 1 + `80` Tier 2)

| Feature | Tier 1 (`test_tier1_features.py`, `5` each) | Tier 2 (`test_tier2_boundaries.py`, `5` each) | Round 6 Alignment |
|---|---|---|---|
| **F1** `runners_d.webp` & 40 Runner Crops | `test_t1_f01_*` (5) | `test_t2_f01_*` (5) | Migrated scan viewer check from deleted `Sách Gốc` tab to `#origRefModal`; tightened missing scan check to strict HTTP `404`. |
| **F2** 2D SVG 3-Mode Decal Engine | `test_t1_f02_*` (5) | `test_t2_f02_*` (5) | Preserved 100% via unified `#s2dDecalControl`. |
| **F3** 2D Master Decal Blueprint (`DZ-01..DZ-10`) | `test_t1_f03_*` (5) | `test_t2_f03_*` (5) | Added `[data-open-orig-ref]` / `#origRefModal` trigger support and collapsed TOC drawer handling. |
| **F4** Health Endpoint (`/api/health`) | `test_t1_f04_*` (5) | `test_t2_f04_*` (5) | Tightened unknown `/api/*` route assertion to strict HTTP `404`. |
| **F5** Pooled 3D Sprue & Side-Rack Framing | `test_t1_f05_*` (5) | `test_t2_f05_*` (5) | Preserved 100% via `#animScrubber` & collapsible `#stepsDrawer`. |
| **F6** Floor Alignment & 12 Fin Funnels | `test_t1_f06_*` (5) | `test_t2_f06_*` (5) | Preserved 100%. |
| **F7** Color (`verified`/`gray_cad`) & X-Ray | `test_t1_f07_*` (5) | `test_t2_f07_*` (5) | Preserved 100% in Titanium Matte Light & Graphite Dark. |
| **F8** 3D 10-Zone Decal Metadata (44 Meshes) | `test_t1_f08_*` (5) | `test_t2_f08_*` (5) | Preserved 100%. |
| **F9** Decluttered `Sách 2D` Mobile Layout | `test_t1_f09_*` (5) | `test_t2_f09_*` (5) | Migrated away from removed `.step2d-supply-strip`/`+Hộp` to single `.step2d-part-tray`; preserved `0` `[data-cut-part]` & mobile above-the-fold `y < 430px`. |
| **F10** Visual `Kho Vỉ` Station (40 Cards) | `test_t1_f10_*` (5) | `test_t2_f10_*` (5) | Migrated `#runnerPhaseFilter` -> `#runnerQuickFilters` chips; added `0` `.runner-crop-overlay` (`A8`/`F3`) checks. |
| **F11** Mechanical Switchboard & Telemetry | `test_t1_f11_*` (5) | `test_t2_f11_*` (5) | Aligned on-demand `#workshopExplainBar`, `SEQ NN / 96` regexes, and `0px²` HUD overlap checks. |
| **F12** CAD `OrbitControls` & Ergonomics | `test_t1_f12_*` (5) | `test_t2_f12_*` (5) | Preserved 100%. |
| **F13** Full 96-Step Cinema & `.webm` Cuts | `test_t1_f13_*` (5) | `test_t2_f13_*` (5) | Migrated from deleted `#btnCinemaMenu`/`#cinemaHudBar`/`#btnCinemaSpeed`/`#btnCinemaRecord` to unified `#studioTimelineBar` (`#btnTimelinePlay`, `#btnTimelineSpeed`, `#btnTimelineRunnerCuts`, `#btnExportWebm`). |
| **F14** Synchronized 3D + 2D Decal Pass | `test_t1_f14_*` (5) | `test_t2_f14_*` (5) | Preserved 100% including `[data-jump-3d-zone]` & `#s2dDecalControl` parity. |
| **F15** Offline `localStorage` & 9-Key Firestore | `test_t1_f15_*` (5) | `test_t2_f15_*` (5) | Hardened reload waits (`wait_workshop_ready`) and dual `v4` + `v3` corruption tests. |
| **F16** Delivery, Responsive Boot & Security | `test_t1_f16_*` (5) | `test_t2_f16_*` (5) | Migrated to 3 tabs (`3d`, `2d`, `runners`), generic multi-kit `<title>`, `/bundle.js < 1.8 MB`, strict `404` on private file extensions, `/` Hangar + `/kit/:kitId` deep-link checks. |

### 4.2 Round 6 Multi-Kit & Industrial Precision Platform (`R6-F1..R6-F12` — `60` Tier 1 + `60` Tier 2)

| Feature | Milestone | Tier 1 (`test_tier1_r6_features.py`, `5` each) | Tier 2 (`test_tier2_r6_boundaries.py`, `5` each) | Tier 3 & Tier 4 Coverage |
|---|---|---|---|---|
| **R6-F1** Dual-Theme Industrial Tokens (`#F2F3F5` ↔ `#111317`) | R6-M4 | `test_t1_r6_f01_*` (Light default + dot-grid, Dark toggle + reload, Dark Sách 2D 0 white slabs, Dark Kho Vỉ 0 `#E6E9EF`, Typography/Chamfer/0 `#F08224`) | `test_t2_r6_f01_*` (6× rapid toggle 0 leak, Dark Master Decal/Zoom modal, Dark Hangar contrast >= 4.5, corrupt theme recovery, mobile `390×844` sync) | `test_t3_p23`, `test_t3_p26`, `test_t4_journey10` |
| **R6-F2** Multi-Kit JSON Catalog & 6 Brand Kits | R6-M1 | `test_t1_r6_f02_*` (`index.json` 6 kits, RX-93 96/37+3, RX-78 24/6+1 `SB-13`, MNQ/In Era+/SNAA/Kotobukiya kits, all `dataPath` & covers HTTP 200) | `test_t2_r6_f02_*` (Referential integrity, zero RX-93 contamination in 5 kits, gzip/size budget, missing kit strict 404, 37 RX-93 WebP scans) | `test_t3_p24`, `test_t3_p28`, `test_t4_journey09` |
| **R6-F3** Hardened SPA Routing & Kit Persistence | R6-M1 | `test_t1_r6_f03_*` (SPA 200 `no-store`, strict 404 missing routes/extensions, per-kit `v4` isolation, legacy `v3` auto-migration, 9-key Firestore + debug hook alias parity) | `test_t2_r6_f03_*` (Nested subpaths vs 404 traversal, unknown kit recovery, non-GET 404/405, corrupt RX-78 v4 isolation, popstate back/forward) | `test_t3_p17`, `test_t3_p24`, `test_t4_journey09` |
| **R6-F4** Multi-Kit 3D Engine & Dual-Theme Scene | R6-M2 | `test_t1_r6_f04_*` (RX-78 WebGL2, MNQ vs SNAA distinct palettes, procedural `gray_cad` + `ghost`/`frame_only`, Light & Dark neutral `gray_cad`, `disposeModelRoot` 0 GPU leak) | `test_t2_r6_f04_*` (6-kit sequential sweep, RX-78 sprue, non-funnel graceful handling, mid-playback kit switch stop, RX-78 OrbitControls + presets) | `test_t3_p24`, `test_t4_journey09` |
| **R6-F5** Multi-Kit Theme-Synced 2D & Clean Runners | R6-M3 | `test_t1_r6_f05_*` (RX-93 `--bp-*` & 0 SVG footer pills, Dark SVG backing slate, RX-78 procedural 2D 0 bleed, MNQ brand badge, Kotobukiya own runner names) | `test_t2_r6_f05_*` (RX-78 `batch_end` 0 `#181` bleed, SNAA `A..H` SVGs, RX-93 `A8`/`F3` 0 overlay, Dark Master Decal SVGs, In Era+ 0 RX-93 zone bleed) | `test_t3_p23`, `test_t3_p28`, `test_t4_journey10` |
| **R6-F6** Hangar Catalog Home (`/`) | R6-M4 | `test_t1_r6_f06_*` (56px header + Featured + 6 kits, Brand filter, Scale filter, Search, `Vào Xưởng` + personal progress bar) | `test_t2_r6_f06_*` (No-match empty state, Brand×Scale impossible combo, Search XSS, Mobile `390×844` Hangar, `#btnHangarAuth` + 1 CTA/card) | `test_t3_p29`, `test_t4_journey09`, `test_t4_journey10` |
| **R6-F7** Zero Hardcoded RX-93 / 37 / 96 & Switcher | R6-M4 | `test_t1_r6_f07_*` (HTML/bundle purity `< 1.8 MB`, Switcher RX-93 -> RX-78 dynamic counts, RX-78 24/7 across 3 tabs, Kotobukiya 22/10 zero leak, dynamic `document.title`) | `test_t2_r6_f07_*` (4-leg switcher round-trip, mid-tab rehydration, switcher lists all 6 kits, In Era+/MNQ explain bar 0 RX-93, non-96 smart order) | `test_t3_p24`, `test_t4_journey09` |
| **R6-F8** `52px` 1-Row Top Bar & 3-Tab Clutter Purge | R6-M4 | `test_t1_r6_f08_*` (Single-row `<= 56px` + exact 3 tabs, all 22 forbidden clutter selectors `=== 0`, `#btnBackHangar`, dynamic Kho Vỉ count, dynamic `#kpiDoneSteps`) | `test_t2_r6_f08_*` (`1280×720` no wrap/clip, Kit #2 0 clutter, right sidebar & modal 0 duplicate tab buttons, fallback 0 tab shortcuts, mobile `390×844` top bar) | `test_t3_p10`, `test_t4_journey10` |
| **R6-F9** Unified Timeline & `0px²` HUD Overlap | R6-M4 | `test_t1_r6_f09_*` (All 10 timeline controls, Prev/Next/Scrubber, Scope + Speed, `0px²` overlap assemble+labels+explain, `0px²` overlap playback+fullkit+decal_pass) | `test_t2_r6_f09_*` (`1280×720` `0px²` overlap, Prev/Next boundary clamp, `1440×900` single-row timeline, `#btnExportWebm` step & full, mobile `0px²` overlap with cam dock) | `test_t3_p25`, `test_t3_p26`, `test_t4_journey07`, `test_t4_journey10` |
| **R6-F10** Collapsible Grouped Steps Drawer | R6-M4 | `test_t1_r6_f10_*` (Collapsed default maximizing 3D width `>= 900px`, toggle opens `>= 300px` drawer, 12 `<details>` / 96 steps, zero truncated titles, step click updates active group) | `test_t2_r6_f10_*` (Dynamic groups RX-78/MNQ, collapse/expand all stability, open drawer `0px²` overlap + WebGL intact, mobile `390×844` drawer, smart/orig reorder) | `test_t3_p25`, `test_t4_journey10` |
| **R6-F11** Clean `Sách 2D` & `#origRefModal` | R6-M4 | `test_t1_r6_f11_*` (Single `.step2d-part-tray` 0 duplicates, single `#s2dDecalControl`, `#origRefModal` auto-match `sec1`/`sec11_04_06`, Prev/Next across 37 scans, zoom range) | `test_t2_r6_f11_*` (Modal Prev/Next clamp at 1 & 37, Escape & close button, RX-78 non-scan zero 404, mobile checklist above fold, `1440×900`/`1280×720` 1-row toolbar) | `test_t3_p11`, `test_t3_p20`, `test_t3_p27`, `test_t4_journey08`, `test_t4_journey10` |
| **R6-F12** Clean `Kho Vỉ` & Multi-Kit Search | R6-M4 | `test_t1_r6_f12_*` (Single `#runnerQuickFilters` 0 dropdown, `0` `.runner-crop-overlay` + `0px²` text-over-image on `A8`/`F3`/all 40, RX-93 search, Multi-kit `SB-13`/`FA-CORE`/`H1`, Light/Dark tray sync) | `test_t2_r6_f12_*` (Dynamic chips RX-78/MNQ, case-insensitive/whitespace/special chars, `A8`/`F3` zoom modal clean, RX-78 decoupled inspection, mobile `390×844` zero overlap) | `test_t3_p28`, `test_t4_journey01`, `test_t4_journey09`, `test_t4_journey10` |

---

## 5. `window.__MECHA_STUDIO_DEBUG__` & Legacy `__RX93_STUDIO_DEBUG__` Alias Contract

`window.__MECHA_STUDIO_DEBUG__` (with `window.__RX93_STUDIO_DEBUG__ === window.__MECHA_STUDIO_DEBUG__` preserved as an identical object alias) exposes live, read-only engine and UI telemetry (never hardcoded values):

1. **`getState()`**: `routeMode`, `currentStep`, `stageMode`, `colorMode`, `xrayMode`, `decalMode`, `activeDecalZone`, `isolateStep`, `subAssemblyOnly`, `funnelAttack`, `cinemaShowRunnerCuts`, `isPlaying`, `completedSteps`, `inspectedRunners`, `inspectedExtras`, `decalZonesDone`, `notes`, `visiblePartCount`.
2. **`getKitInfo()`**: `{ id, code, brand, origin, scale, grade, kitName, totalSteps, totalRunners, totalAccessories, modelType }`.
3. **`getTheme()`**: `"light" | "dark"` (or `{ theme: "light" | "dark" }`) reflecting live `document.documentElement.dataset.theme`.
4. **`getCameraInfo()`**: `position`, `target`, `distance`, `zoomToCursor`, `dampingFactor`.
5. **`getDecalStats()`**: `total`, `visible`, `internalVisible`, `outerVisible`, `zones` / `zoneCounts`, `activeZoneId`.
6. **`getSprueStats()`**: `visible`, `runnerCount`, `center`.
7. **`getMemoryStats()`**: `geometries`, `textures` (`renderer.info.memory`).
8. **`getFunnelStats()`**: `attackActive`, `totalUnits`, `deployedCount`, `units`, `chargingBaseMinY`.
9. **`buildFirestoreSessionPayload(uid)`**: Exact 9-key `firestore.rules`-compliant payload for `rx93-nu-verka` (`ownerId`, `kitName`, `routeMode`, `currentStep`, `completedSteps`, `completedRunners` restricted to `A1..G6`, `notes <= 1000` with `<!--rx93:{...}-->` trailer, `createdAt`, `updatedAt`).

---

## 6. Standalone `1440×900` Screenshot & Telemetry Tool (`tests/e2e/capture_r6_screenshots.py`)

`tests/e2e/capture_r6_screenshots.py` provides deterministic visual QA capture for Milestone `R6-M5` (stored in `/home/antigravity/tests/e2e/screenshots_r6/`, automatically ignored by `.gcloudignore` via `/tests/` and by `pytest.ini` via `norecursedirs`):

- **11 Mandatory + 2 Optional (`13` total) `1440×900` PNGs**:
  - Hangar Catalog (`/`): `01_hangar_light.png`, `05_hangar_dark.png`
  - RX-93 Workshop (`/kit/rx93-nu-verka`): `02_rx93_3d_light.png`, `03_rx93_2d_light.png`, `04_rx93_runners_light.png` (`A8` centered), `06_rx93_3d_dark.png`, `07_rx93_2d_dark.png`, `08_rx93_runners_dark.png`, plus optional `12_rx93_orig_ref_modal_light.png` and `13_rx93_steps_drawer_light.png`
  - Kit #2 Workshop (`/kit/rx78-beyond-global`): `09_rx78_3d_light.png`, `10_rx78_2d_light.png`, `11_rx78_runners_light.png` (`SB-13` visible)
- **Automated Gate Assertions**: Pillow `(1440, 900)` PNG & non-blank RGB variance check on every shot, `0` console errors, `0` page errors, `0` HTTP `>= 400`, `0` forbidden clutter selectors, and `0px²` Xưởng 3D HUD overlap, summarized in `<out_dir>/report.json`.
