# TEST_INFRA — Multi-Kit Mecha Studio (Round 6 Industrial Mecha Precision & Round 7 Part-Accurate 96-Step / 508-Tuple Fidelity Platform)

## 1. Opaque-Box E2E Harness Architecture

This 4-tier opaque-box E2E suite verifies the **Multi-Kit Mecha Studio** platform (supporting 6 playable multi-brand kits led by **Farmer's Creation 1/100 MG RX-93 ν Gundam Double Fin Funnel** `rx93-nu-verka` alongside Bandai `rx78-beyond-global`, Motor Nuclear `mnq-xh05-aobing`, In Era+ `inera-ruling-type01`, SNAA `snaa-yr04-lancelot`, and Kotobukiya `koto-fa001-stylet-xf3`) strictly as an **opaque box** over HTTP (`base_url`, including `/kits/*.json`, `/kits/rx93-nu-verka/model.glb`, `/bundle.js`), real Chromium DOM/CSS/SVG, live WebGL 2.0 (`gl.readPixels` inside `requestAnimationFrame`), per-kit `localStorage` (`mecha_studio_state_v4:<kitId>` + `rx93_studio_state_v3` mirror + `mecha_studio_theme_v1`), and the read-only `window.__MECHA_STUDIO_DEBUG__` (and legacy alias `window.__RX93_STUDIO_DEBUG__`) contract defined in `PROJECT.md § Round 6 & Round 7 Binding Interface Contracts`.

- **Zero Source Imports / Zero Mocks**: No test, fixture, or script imports, patches, or modifies `src/**`, `scripts/**`, `public/**`, `server.js`, `package.json`, `.gcloudignore`, `firestore.rules`, or `tests/unit/**`. The exact same **387-test** suite executes seamlessly against both an ephemeral localhost `node server.js` instance and an external HTTPS deployment (`E2E_BASE_URL`).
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
  - Splits SPA readiness waits cleanly into `_wait_hangar_ready()` (`#view-hangar` visible, `#hangarHeader`, `#hangarKitGrid`, `.hangar-kit-card[data-kit-id] >= 1`, `#view-workshop` hidden) and `_wait_workshop_ready(expected_kit_id)` (`#view-workshop` visible, `#view-hangar` hidden, `window.__MECHA_STUDIO_DEBUG__ || window.__RX93_STUDIO_DEBUG__` defined, `getKitInfo().id === expected_kit_id`, `getState().currentStep` populated, `[data-tab="3d"]` visible, `#studioTimelineBar` present, `#webglCanvas.width > 0` or fallback visible). Round 7 3D GLB fidelity tests additionally call `wait_for_glb_upgrade(page)` to await async `loadKitGLBUpgrade` (`getModelInfo().upgradedFromGLB === true`) with fail-fast contract diagnostics.
  - `ManagedStudioPage.fast_reset()` / `fast_reset_catalog()` restores canonical viewport dimensions, resets `data-theme="light"`, closes open dialogs/modals (`#runnerZoomModal`, `#origRefModal`, `#svg2DZoomModal`), resets unified `#studioTimelineBar` (`#btnTimelineRunnerCuts` ON, `#btnTimelinePlay` paused, `[data-playback-scope="step"]`), resets `#runnerQuickFilters [data-runner-filter="all"]`, handles collapsible `#stepsDrawer` + grouped `<details class="drawer-section-group">` (resetting to first step and re-collapsing `#stepsDrawer`), clears `.step2d-part-tray input[type="checkbox"]:checked` and all inspection/decal-zone/completion toggles, resets `decalMode='step'`, `colorMode='verified'`, `xrayMode='off'`, `isolateStep=False`, `funnelAttack=False`, clears `localStorage` (`mecha_studio_state_v4:*`, `rx93_studio_state_v3`, `mecha_studio_theme_v1`), reloads `default_path` if anything remains dirty, and clears error buffers.
- **Strict Zero-`/tmp` & Working-Tree Hygiene (`tests/e2e/run_e2e.sh`, `pytest.ini`, `conftest.py`, `capture_r6_screenshots.py`, `capture_r7_comparison_screenshots.py`)**:
  - `TMPDIR`, `TEMP`, `TMP`, and `--basetemp` are isolated inside `/home/antigravity/.gemini/jetski/scratch/teamwork_tmp/...` (with empty/missing `TMPDIR` fallback guarded in `conftest.py` and both screenshot scripts).
  - `sys.dont_write_bytecode = True`, `PYTHONDONTWRITEBYTECODE=1`, and `-p no:cacheprovider` + `norecursedirs = __pycache__ .pytest_cache screenshots_r6` in `pytest.ini` ensure **0 bytes** written to `/tmp`, `.pytest_cache`, or `__pycache__`.

---

## 2. CLI Usage, Tier Filtering & `1440×900` Screenshot Capture

```bash
# Run full 4-tier opaque-box E2E suite (387 tests, spawns ephemeral local server.js)
bash /home/antigravity/tests/e2e/run_e2e.sh

# Run individual tiers (1, 2, 3, or 4)
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 1   # 170 tests (80 F1..F16 + 60 R6-F1..R6-F12 + 30 R7-REQ-1..R7-REQ-6)
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 2   # 170 tests (80 F1..F16 + 60 R6-F1..R6-F12 + 30 R7-REQ-1..R7-REQ-6)
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 3   # 35 pairwise tests (p01..p29 + Round 7 p30..p35)
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 4   # 12 end-user journeys (journey01..journey10 + Round 7 journey11..journey12)

# Run Round 6 or Round 7 companion files specifically
bash /home/antigravity/tests/e2e/run_e2e.sh /home/antigravity/tests/e2e/test_tier1_r6_features.py
bash /home/antigravity/tests/e2e/run_e2e.sh /home/antigravity/tests/e2e/test_tier2_r6_boundaries.py
bash /home/antigravity/tests/e2e/run_e2e.sh /home/antigravity/tests/e2e/test_tier1_r7_fidelity.py
bash /home/antigravity/tests/e2e/run_e2e.sh /home/antigravity/tests/e2e/test_tier2_r7_boundaries.py

# Dry-run collection & fixture setup-plan check (0 warnings under -W error, 387 collected tests)
bash /home/antigravity/tests/e2e/run_e2e.sh --collect-only -q -W error
bash /home/antigravity/tests/e2e/run_e2e.sh --setup-plan -W error

# Capture Round 6 deterministic 1440x900 Light + Dark + Kit #2 screenshots & report.json
/opt/pyenv/shims/python3 -B /home/antigravity/tests/e2e/capture_r6_screenshots.py --help
/opt/pyenv/shims/python3 -B /home/antigravity/tests/e2e/capture_r6_screenshots.py \
  --out-dir /home/antigravity/tests/e2e/screenshots_r6

# Capture Round 7 deterministic 1440x900 15-shot anatomical & 2D/3D comparison screenshots & report.json
/opt/pyenv/shims/python3 -B /home/antigravity/tests/e2e/capture_r7_comparison_screenshots.py --help
/opt/pyenv/shims/python3 -B /home/antigravity/tests/e2e/capture_r7_comparison_screenshots.py \
  --out-dir /home/antigravity/tests/e2e/screenshots_r7
# Optional flags: --base-url http://localhost:8080 --timeout-ms 45000 --allow-pre-r7 --strict-r7
```

---

## 3. Tier Count Summary (`N = 34` Feature Areas: `F1..F16` + `R6-F1..R6-F12` + `R7-REQ-1..R7-REQ-6`)

| Tier | File(s) | Marker | Explicit `def test_*` Count | `@pytest.mark.parametrize` |
|---|---|---|---:|---:|
| **Tier 1** — Core (`F1..F16`) + Round 6 (`R6-F1..R6-F12`) + Round 7 (`R7-REQ-1..R7-REQ-6`) Functional | `tests/e2e/test_tier1_features.py` (`80`) + `tests/e2e/test_tier1_r6_features.py` (`60`) + `tests/e2e/test_tier1_r7_fidelity.py` (`30`) | `tier1` | **170** (`5` / feature) | `0` |
| **Tier 2** — Core (`F1..F16`) + Round 6 (`R6-F1..R6-F12`) + Round 7 (`R7-REQ-1..R7-REQ-6`) Boundaries | `tests/e2e/test_tier2_boundaries.py` (`80`) + `tests/e2e/test_tier2_r6_boundaries.py` (`60`) + `tests/e2e/test_tier2_r7_boundaries.py` (`30`) | `tier2` | **170** (`5` / feature) | `0` |
| **Tier 3** — Cross-Feature Pairwise Interactions | `tests/e2e/test_tier3_pairwise.py` (`p01..p22` + `p23..p29` + Round 7 `p30..p35`) | `tier3` | **35** | `0` |
| **Tier 4** — Multi-Step End-User Journeys | `tests/e2e/test_tier4_workflows.py` (`journey01..journey08` + `journey09..journey10` + Round 7 `journey11..journey12`) | `tier4` | **12** | `0` |
| **Total** | `8` test modules + `conftest.py` + `helpers.py` + `capture_r6_screenshots.py` + `capture_r7_comparison_screenshots.py` | `tier1..tier4` | **`387`** | **`0`** |

---

## 4. Complete Feature Coverage Matrix (`F1..F16` + `R6-F1..R6-F12` + `R7-REQ-1..R7-REQ-6`)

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

### 4.3 Round 7 Part-Accurate 96-Step / 508-Tuple 3D & 2D Fidelity (`R7-REQ-1..R7-REQ-6` — `30` Tier 1 + `30` Tier 2 + `6` Tier 3 + `2` Tier 4)

| Requirement | Milestone | Tier 1 (`test_tier1_r7_fidelity.py`, `5` each) | Tier 2 (`test_tier2_r7_boundaries.py`, `5` each) | Tier 3 & Tier 4 Coverage |
|---|---|---|---|---|
| **R7-REQ-1** 96-Step / 508-Tuple 3D Part Completeness, glTF Binary Contract & Zero Phantom Steps | R7-M1, R7-M2, R7-M4 | `test_t1_r7_req01_*` (`getModelInfo()` post-GLB `508`/`90`/`0` phantom/`<0.15` drift + alias parity; HTTP `model.glb` `< 2.8 MB` & `det > 0` winding; glTF `node.extras` 15-key `508`-tuple contract; restored `4-5,4-6,6-2..6-5,9-1` & `11-1..11-4,11-7` isolated render) | `test_t2_r7_req01_*` (`6` pure 0-part combine steps audit + non-blank `isolateStep`; procedural kits `upgradedFromGLB === false` + zero-leak `rx93->rx78->mnq->rx93` re-upgrade; seated `Y >= -0.02` floor bounds; `/bundle.js < 1.8 MB` `0` `data:image/`; `getStepAudit()` 0-arg & unknown step safety) | `test_t3_p32`, `test_t3_p34`, `test_t4_journey11`, `test_t4_journey12` |
| **R7-REQ-2** Multi-Layer Shoulder (`3-12..3-16`) & Body Sub-Step (`① → ② → ③`) Progressive Fly-In | R7-M1, R7-M2, R7-M4 | `test_t1_r7_req02_*` (`3-12` 12-tuple `[1,2,3]` audit & consecutive `10->42->68->90->100` WebGL2 pixel deltas; `3-13` `[1,2]` & `3-14` `[1,2,3]`; `3-15` 3-way pauldron clamp motion & `3-16` 5-pc collar shroud joint seal; `1-1..1-3`/`2-3`/`2-4`; `4-8` & `5-7`) | `test_t2_r7_req02_*` (Reverse scrubbing `100->90->68->42->10->0->100` deterministic seating; exhaustive `90`-physical-step `getStepAudit` `0` missing & `subOrdersPresent` sweep; `1` vs `2` vs `3` microStep scrub windows; rapid mid-scrub step jump `3-12@42->3-15->3-16->3-12`; `5` split-microStep codes) | `test_t3_p30`, `test_t4_journey11` |
| **R7-REQ-3** 3D Callout Arrows, `0.0 px²` Safe-Area Badges, 100% Pingable Part Pills & Sprue Runner Parity | R7-M4 | `test_t1_r7_req03_*` (Zero orphan/`NaN` callouts & `<0.15` `homeBox` drift; `100%` `[data-ping-part]` pills mapped & pulsing WebGL2 on `3-12` `A5:8`/`A8:14`/`E5:9`; `100%` `sprueRunnerCodes` parity on `3-12,2-4,5-3,6-7,10-5`; `<= 0.5 px²` dense overlap at `1440×900`, `1280×720`, and `390×844` mobile) | `test_t2_r7_req03_*` (`12-1` `BASE` + `F1/F2` sprue/ping safety; `6` 0-part combine steps `sprueRunnerCodes == []` & `0` badges/pills; camera presets `front/hero/back/reset` + `360°` dynamic badge re-projection; open `#stepsDrawer` + `#workshopExplainBar` safe-area; label OFF/ON toggle + `90`-step sprue sweep) | `test_t3_p30`, `test_t3_p35`, `test_t4_journey11` |
| **R7-REQ-4** 96-Step `Sách 2D` ↔ `kit.json` ↔ `Xưởng 3D` 100% Part-Code & `microSteps` Parity (`0` Phantoms) | R7-M3 | `test_t1_r7_req04_*` (`3-12..3-16,2-3,2-4` `g.bp-callout[data-part-code]` 1-to-1 with `kit.json` & `getStepAudit`; `7-1..12-3` weapons/shield/funnels/stand parity; all `6` 0-part combine steps `0` `.bp-callout` + docking cues; `①/②/③` & `◆` vectors + `0` label overlap + `rx <= 6` + `--bp-*`; Light & Graphite Dark parity) | `test_t2_r7_req04_*` (Exhaustive all-`96`-step **`508 / 508`** `(step_id, part_code)` set equality & `0` phantoms; 3-mode Decals `step/none/batch_end` + `#181` warning preserving `.bp-callout`; `#svg2DZoomModal` parity on `3-12` & `3-15`; Kit #2 `rx78-beyond-global` `0` RX-93 bleed; mobile `390×844` `y < 430px` on `3-11` & `3-12`) | `test_t3_p31`, `test_t4_journey11`, `test_t4_journey12` |
| **R7-REQ-5** X-Ray (`ghost` / `frame_only`) Inner Skeleton Integrity, Asymmetric L/R Fidelity & 37-Runner Colors | R7-M1, R7-M2, R7-M4 | `test_t1_r7_req05_*` (`1-1` optic core & `1-2` helmet `off != ghost != frame_only`; `5-10` foot frame, `3-12` `A8(14)` shoulder frame & `fullkit` upper-body inner skeleton in `frame_only`; `verified` 37-runner PBR vs neutral 5500K `gray_cad` Light/Dark; asymmetric `3-7/3-8` `+X` vs `3-9` `-X`; `4-5` `-X` vs `4-6` `+X` & `4-8` `①/②`) | `test_t2_r7_req05_*` (`5-10..5-13` boots `0` red `"accent"` role; curve-safe `rx93_is_curved` on verniers/barrels/saber/rods vs flat GK plates; `frame_only` + `isolateStep` fallback & restoration; rapid `color × xray × theme` `0` WebGL memory leak; all `7` cross-step repeated part codes present on every declared step) | `test_t3_p32`, `test_t3_p33`, `test_t4_journey12` |
| **R7-REQ-6** 12 Fin Funnel C-Fold Attack Alignment, `11-7` Clip Hiding & `44/44` Raycast-Flush Decals | R7-M2, R7-M4 | `test_t1_r7_req06_*` (`12`-unit deployment in `fullkit` & `assemble` `11-7` + `chargingBaseMinY >= -0.02`; cohesive C-fold `upper+hinge+lower` per slot `0..11` & `12` distinct aerial coordinates; `11-7` `endlock/clip` hiding on `funnelAttack=True` & reappearing when stowed; `44/44` 3-mode decal stats; `decal_pass` framing on `DZ-01,DZ-03,DZ-04,DZ-10`) | `test_t2_r7_req06_*` (Early-step `funnelAttack` auto-`fullkit` -> `11-7` `OFF/ON/OFF` edge transitions; full 10-zone `DZ-01..DZ-10` tour + cross-tab `[data-jump-3d-zone="DZ-03"]` onto upgraded `3-12` shoulder; `funnelAttack + ghost/frame_only + decal=none` clean restoration; `12-3` clear `F3` rods + `11-1..11-4` floor dock; `12-2`/`12-3` hero badge auto-hide at `t=1.00`) | `test_t3_p33`, `test_t4_journey12` |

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
10. **`getModelInfo()`** *(Round 7 Binding Contract §3)*: `{ kitId, upgradedFromGLB, modelUrl, glbMeshCount, glbTriangleCount, totalPartGroups, emptyPartGroups, coveredPhysicalSteps, phantomSteps, coveredPartCodesCount, maxHomeBoxDrift }`. On `rx93-nu-verka` post-GLB upgrade: `upgradedFromGLB === true`, `emptyPartGroups === 0`, `coveredPhysicalSteps === 90` (int `90` or 90-step array), `phantomSteps.length === 0`, `coveredPartCodesCount === 508`, `maxHomeBoxDrift < 0.15`, `glbMeshCount >= 508`, `glbTriangleCount > 10000`. On non-GLB procedural kits (`rx78-beyond-global`, etc.): `upgradedFromGLB === false`.
11. **`getStepAudit(stepId)`** *(Round 7 Binding Contract §3)*: `{ step, expectedPartCodes, mappedPartCodes, missingPartCodes, subOrdersPresent, emptyGroupCount, meshCount, calloutBadgeCount, guideArrowCount, sprueRunnerCodes }` (defaults to `currentStep` when `stepId` is omitted). On all 90 physical steps: `missingPartCodes.length === 0`, `emptyGroupCount === 0`, `meshCount >= expectedPartCodes.length`, `subOrdersPresent` matches `kit.json` `microSteps[*].order`, and `sprueRunnerCodes` covers `100%` of plastic runners (`A1..G6`) in `step.parts`. On all 6 pure 0-part combine steps (`3-10, 3-15, 4-3, 4-10, 5-14, 8-6`): `expectedPartCodes === []`, `missingPartCodes === []`, `sprueRunnerCodes === []`.

---

## 6. Standalone Round 6 `1440×900` Multi-Kit & Dual-Theme Screenshot Tool (`tests/e2e/capture_r6_screenshots.py`)

`tests/e2e/capture_r6_screenshots.py` provides deterministic visual QA capture for Milestone `R6-M5` (stored in `/home/antigravity/tests/e2e/screenshots_r6/`, automatically ignored by `.gcloudignore` via `/tests/` and by `pytest.ini` via `norecursedirs`):

- **11 Mandatory + 2 Optional (`13` total) `1440×900` PNGs**:
  - Hangar Catalog (`/`): `01_hangar_light.png`, `05_hangar_dark.png`
  - RX-93 Workshop (`/kit/rx93-nu-verka`): `02_rx93_3d_light.png`, `03_rx93_2d_light.png`, `04_rx93_runners_light.png` (`A8` centered), `06_rx93_3d_dark.png`, `07_rx93_2d_dark.png`, `08_rx93_runners_dark.png`, plus optional `12_rx93_orig_ref_modal_light.png` and `13_rx93_steps_drawer_light.png`
  - Kit #2 Workshop (`/kit/rx78-beyond-global`): `09_rx78_3d_light.png`, `10_rx78_2d_light.png`, `11_rx78_runners_light.png` (`SB-13` visible)
- **Automated Gate Assertions**: Pillow `(1440, 900)` PNG & non-blank RGB variance check on every shot, `0` console errors, `0` page errors, `0` HTTP `>= 400`, `0` forbidden clutter selectors, and `0px²` Xưởng 3D HUD overlap, summarized in `<out_dir>/report.json`.

---

## 7. Standalone Round 7 `1440×900` 15-Shot Anatomical & 2D/3D Comparison Harness (`tests/e2e/capture_r7_comparison_screenshots.py`)

`tests/e2e/capture_r7_comparison_screenshots.py` captures deterministic `1440×900` comparison sheets across all 12 RX-93 anatomical sections (default output `/home/antigravity/tests/e2e/screenshots_r7/`, ignored from Cloud Run uploads via `.gcloudignore` `/tests/`):

- **CLI Flags**:
  - `--out-dir <path>` (default `/home/antigravity/tests/e2e/screenshots_r7`)
  - `--base-url <url>` (optional; spawns ephemeral `node server.js` on `127.0.0.1:0` -> `http://localhost:<port>` with `SIGTERM -> SIGKILL` PGID teardown when omitted)
  - `--timeout-ms <ms>` (default `45000`)
  - `--strict-r7` (default behavior) / `--allow-pre-r7` (records `r7_contract_passed` and `r7_contract_errors` transparently in `report.json` while gating exit code on PNG/HTTP/console/clutter/HUD integrity during pre-integration dry runs)

| # | Filename (`1440×900` PNG) | Section | Target View & Verification Focus |
|--:|---|---|---|
| 01 | `01_sec01_head_3d_vs_2d.png` | Sec 01 | `1-3` assembled layered GK Head + 4-blade yellow V-Fin in `Xưởng 3D` + `1-3` `Sách 2D` callout parity telemetry |
| 02 | `02_sec02_torso_2_9_3d.png` | Sec 02 | `2-10` layered abdomen (`2-3`), Psycho-Frame cockpit (`2-4`), navy chest (`2-9`) & yellow intake vents (`2-10`) |
| 03 | `03_sec03_shoulder_3_12_sub1.png` | Sec 03 | `3-12` isolated at `t=0.42` (`pct=42`): `①` Front Flap (`A6(11), G2(7), A5(7), A5(10)`) mid-flight |
| 04 | `04_sec03_shoulder_3_12_sub2.png` | Sec 03 | `3-12` isolated at `t=0.68` (`pct=68`): `②` Rear Flap (`A6(12), G2(7), A5(9), A5(8)`) mid-flight (pixel delta vs Shot 03 `> 0`) |
| 05 | `05_sec03_shoulder_3_12_sub3.png` | Sec 03 | `3-12` isolated at `t=0.90` (`pct=90`): `③` Pitched Roof & Twin U-Arches (`E5(9), E5(3), A5(11), A8(14), G1(12)`) descending (pixel delta vs Shot 04 `> 0`) |
| 06 | `06_sec03_shoulder_3_12_assembled_3d.png` | Sec 03 | `3-12` isolated at `t=1.00` (`pct=100`): all 12 multi-color GK part codes seated + `0.0 px²` callout badges (pixel delta vs Shot 05 `> 0`) |
| 07 | `07_sec03_shoulder_3_12_sach2d.png` | Sec 03 | `3-12` in `Sách 2D` showing all 12 unique `<g class="bp-callout">` tags across `①, ②, ③` + unified `.step2d-part-tray` |
| 08 | `08_sec03_shoulder_chest_seal_3_16.png` | Sec 03 | `3-16` upper-chest close-up proving `A6(3), A6(2), B3(11), C6(2)` spherical collar shrouds seal the shoulder joint with zero exposed peg |
| 09 | `09_sec04_waist_skirts_4_8.png` | Sec 04 | `4-10` assembled pelvis + asymmetric `4-8` R/L Ver.Ka front skirts, `4-5/4-6/4-7` rear skirts & `4-9` thruster side skirts |
| 10 | `10_sec05_legs_calves_boots_5_12.png` | Sec 05 | `5-12` flared bell-bottom calves (`5-7..5-9`) & white/navy/yellow boots (`5-10..5-12`) flat on `Y=0.000` (zero red on boots) |
| 11 | `11_sec06_backpack_engines_6_7.png` | Sec 06 | `6-7` rear view framing `6-2..6-5` dual engine pods & `4×` 6-layer chrome/orange vernier bells |
| 12 | `12_sec07_10_weapons_shield.png` | Sec 07–10 | `10-5` full-scope weapon loadout framing Folding Bazooka, 5-Gill Beam Rifle, Clear Pink Beam Saber & Split-Wing Shield |
| 13 | `13_sec11_dock_and_funnels_attack.png` | Sec 11 | `fullkit` + `funnelAttack=True`: `11-1..11-4` grounded 12-bay floor dock + `12` Fin Funnels in cohesive C-fold attack (`11-7` clips hidden) |
| 14 | `14_sec12_fullkit_front_3q.png` | Sec 12 | `fullkit` Hero 3/4 Front Pose (`verified` GK colors, `44/44` flush decals, matching real GK product reference angle) |
| 15 | `15_sec12_fullkit_xray_ghost.png` | Sec 12 | `fullkit` `ghost` X-Ray at identical Hero 3/4 Front Pose revealing complete inner skeleton under translucent GK armor |
