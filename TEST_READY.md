# E2E Test Suite Ready — Round 6 (Multi-Kit Mecha Studio)

- **Status**: **`READY`** (`5 / 5` Unanimous Verification Gate **`PASS`**: Forensic Auditor `CLEAN`, Primary Reviewer `APPROVE`, Secondary Reviewer `APPROVE`, Challenger 1 `APPROVE`, Challenger 2 `APPROVE`)
- **Gate Record**: `/home/antigravity/.agents/teamwork/sub_orch_r6_e2e_track/GATE_STATUS.md` (Iteration 4 Final Gate)
- **Infrastructure & Contract Reference**: `/home/antigravity/TEST_INFRA.md`
- **Total Explicit Opaque-Box E2E Tests**: **`319`** (`140` Tier 1 + `140` Tier 2 + `29` Tier 3 + `10` Tier 4; `>= 5` Tier 1 & `>= 5` Tier 2 across all `28` features `F1..F16` + `R6-F1..R6-F12`; **`0`** `@pytest.mark.parametrize` inflation, **`0`** skips/xfails, **`0`** stubs/mocks, **`0`** source imports, **`0`** `py_compile -W error` or pytest `-W error` warnings)
- **Deterministic `1440×900` Screenshot & Telemetry Tool**: `/home/antigravity/tests/e2e/capture_r6_screenshots.py` (`11` mandatory + `2` optional = `13` PNGs into `/home/antigravity/tests/e2e/screenshots_r6/` + `report.json`)

---

## 1. Canonical E2E & Screenshot Execution Commands

```bash
# Run full 4-tier Round 6 opaque-box Playwright WebGL 2.0 E2E suite (319 tests, dynamic ephemeral localhost port)
bash /home/antigravity/tests/e2e/run_e2e.sh

# Run individual tiers (Tier 1: 140, Tier 2: 140, Tier 3: 29, Tier 4: 10)
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 1
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 2
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 3
bash /home/antigravity/tests/e2e/run_e2e.sh --tier 4

# Run targeted Round 6 modules or -k subsets
bash /home/antigravity/tests/e2e/run_e2e.sh /home/antigravity/tests/e2e/test_tier1_r6_features.py
bash /home/antigravity/tests/e2e/run_e2e.sh /home/antigravity/tests/e2e/test_tier2_r6_boundaries.py
bash /home/antigravity/tests/e2e/run_e2e.sh -k "r6_f08 or r6_f09"

# Dry-run collection & fixture setup-plan verification (0 warnings, 319 collected)
bash /home/antigravity/tests/e2e/run_e2e.sh --collect-only -q -W error
bash /home/antigravity/tests/e2e/run_e2e.sh --setup-plan -W error

# Run against an already-running local or external URL
E2E_BASE_URL="http://localhost:8080" bash /home/antigravity/tests/e2e/run_e2e.sh

# Capture all required 1440×900 desktop verification screenshots + report.json
/opt/pyenv/shims/python3 -B /home/antigravity/tests/e2e/capture_r6_screenshots.py \
  --out-dir /home/antigravity/tests/e2e/screenshots_r6
```

---

## 2. Verified Suite Architecture & Hardening Guarantees

- **100% Opaque-Box Multi-Kit Coverage**: Exercises the live HTTP server (`node /home/antigravity/server.js` on dynamically allocated `127.0.0.1:0` -> `http://localhost:<free_port>`, or external `E2E_BASE_URL`), real Chromium SwiftShader WebGL 2.0 (`gl.readPixels` inside `requestAnimationFrame`), Desktop (`1440×900`) & Mobile (`390×844`, touch-enabled) viewports, `localStorage` (`mecha_studio_state_v4:<kitId>` + RX-93 legacy mirror `rx93_studio_state_v3` + `mecha_studio_theme_v1`), and the read-only `window.__MECHA_STUDIO_DEBUG__` (aliased to `window.__RX93_STUDIO_DEBUG__`) contract defined in `/home/antigravity/PROJECT.md § Round 6 Interface Contracts`.
- **5 Lazy Parked Session Holders (`tests/e2e/conftest.py`)**:
  - `catalog_page` (`/` at `1440×900`), `mobile_catalog_page` (`/` at `390×844`), `desktop_page` / `page` (`/kit/rx93-nu-verka` at `1440×900`), `mobile_page` (`/kit/rx93-nu-verka` at `390×844`), `kit2_page` (`/kit/rx78-beyond-global` at `1440×900`).
  - Automatic idle parking ensures at most **1** active SwiftShader WebGL2 loop runs at any time.
  - Opaque-box boot-default capture (`subAssemblyOnly`, `labelsActive`, Unicode `1.0×`/ASCII `1.0x` speed), strict 6-step playback precedence (`isPlaying` -> `cinemaPlaying` -> `playing` -> `cinemaPaused`/`isPaused`/`paused` -> `aria-pressed="false"` -> fallback), delegated `[role="checkbox"]`/`[data-part-check]` reset, post-step-click auto-play re-pause, `#workshopExplainBar` cleanup, and stale-Hangar hard-reload backstop prevent inter-test state leakage without spurious reloads.
- **Zero-`/tmp`, Zero-Cache & Orphan-Free Hygiene**:
  - Whitespace-safe `TMPDIR` isolation under `/home/antigravity/.gemini/jetski/scratch/teamwork_tmp/`, `PYTHONDONTWRITEBYTECODE=1`, `-p no:cacheprovider`, `norecursedirs = __pycache__ .pytest_cache screenshots_r6`, and `SIGTERM -> SIGKILL` PGID teardown guarantee zero orphan `node server.js` processes and zero workspace/cache residue.
- **Exact File SHA-256 Manifest (Verified at Iteration 4 Gate)**:
  - `tests/e2e/conftest.py`: `d9f0722d3f3b5d626599f5733988f50af35718d1a7e3e167f2d5e2591934931a`
  - `tests/e2e/helpers.py`: `aeb02e54d0eb80c6904a56c0ee956edb732cb080fbff9505f0dee687715057c1`
  - `tests/e2e/test_tier1_features.py`: `f77596bcaef91bd844b5ad4d520459acd8f5024eb9c5fa474599be0036a347d6`
  - `tests/e2e/test_tier1_r6_features.py`: `4d44f5ab2cb5a4ee46fcbe672fe290132912154808e1333459a0959f0bd9faee`
  - `tests/e2e/test_tier2_boundaries.py`: `5acf7395f57606261defd6ba3ed0d67f268f5e1affbbc1491a6cc29e38e8b274`
  - `tests/e2e/test_tier2_r6_boundaries.py`: `cadd643f8eaefe79c6b11122dddc9b8453148b5a0c26736c43620cfdbc74178e`
  - `tests/e2e/test_tier3_pairwise.py`: `6eb62e6fadc7a4075a41f13cde55c4cf000b9bd40b777b4eed817a5f56185f56`
  - `tests/e2e/test_tier4_workflows.py`: `1339378e6523f187b2cf3a0ff73ce7e7c8247f892d48452d0e80654c9df7778e`
  - `tests/e2e/capture_r6_screenshots.py`: `2f911e0644ea99901c893f1b81cdb166d28f33d34dd626184c6b3ed1cfc54a29`
  - `tests/e2e/pytest.ini`: `9bc367f1514ac01d4c16eafbd17b3b4e2fd82a9740ae7c07007ecde328987144`
  - `tests/e2e/run_e2e.sh`: `de6e87237480a848bfb5945c305c3f12e8e33979f840474200bd6cacbc42bdf1` (untouched)
  - `TEST_INFRA.md`: `c5709e5b52a92e1def94cd1a833d5b3f2e9b0831f68400698ae9e020976e3fe3`

---

## 3. Tier Count Summary (`140 + 140 + 29 + 10 = 319`)

| Tier | File(s) | Marker | Verified Explicit `def test_*` Count |
|---|---|---|---:|
| **Tier 1** — Core (`F1..F16`) + Round 6 (`R6-F1..R6-F12`) Functional Verification | `/home/antigravity/tests/e2e/test_tier1_features.py` (`80`) + `/home/antigravity/tests/e2e/test_tier1_r6_features.py` (`60`) | `tier1` | **140** (`5` / feature across all `28` features) |
| **Tier 2** — Core (`F1..F16`) + Round 6 (`R6-F1..R6-F12`) Boundary, Negative & Corner Cases | `/home/antigravity/tests/e2e/test_tier2_boundaries.py` (`80`) + `/home/antigravity/tests/e2e/test_tier2_r6_boundaries.py` (`60`) | `tier2` | **140** (`5` / feature across all `28` features) |
| **Tier 3** — Cross-Feature Pairwise Interactions | `/home/antigravity/tests/e2e/test_tier3_pairwise.py` (`p01..p29`) | `tier3` | **29** (`22` migrated core + `7` new Round 6) |
| **Tier 4** — Multi-Step Real-World End-User Journeys | `/home/antigravity/tests/e2e/test_tier4_workflows.py` (`journey01..journey10`) | `tier4` | **10** (`8` migrated core + `2` new Round 6) |
| **Total** | **6 Test Modules** (`tests/e2e/`) | `tier1..tier4` | **`319`** |

---

## 4. Round 6 (`R6-F1`..`R6-F12`) & Preserved Core (`F1`..`F16`) Verification Checklist

### Round 6 Multi-Kit Mecha Studio Features (`R6-F1`..`R6-F12` — `60` Tier 1 + `60` Tier 2 + Tier 3/4)
- [x] **R6-F1 — Industrial Mecha Precision Dual-Theme System**: Default Titanium Matte Light (`#F2F3F5` + `dot-grid`) ↔ synced Graphite Dark (`#111317`), alpha-composited luminance proving `0` glaring `#FFFFFF`/`#F8F7F4` paper slabs or `#E6E9EF` bright trays in Dark Mode across `Sách 2D` & `Kho Vỉ`, `0` neon `#F08224` slop, chamfered `4–6px` geometry, and `Space Grotesk` / `JetBrains Mono` / `Be Vietnam Pro` typography.
- [x] **R6-F2 — Multi-Kit JSON Catalog & 6 Playable Brand Kits**: `GET /kits/index.json` + all 6 playable kits (`rx93-nu-verka`, `rx78-beyond-global`, `mnq-xh05-aobing`, `inera-ruling-type01`, `snaa-yr04-lancelot`, `koto-fa001-stylet-xf3`), full list+dict step-part referential integrity across all `917` parts, zero RX-93 contamination in non-RX93 kits, and HTTP 200 asset resolution.
- [x] **R6-F3 — Hardened SPA Routing & Kit-Aware Persistence**: `200 text/html` (`no-store`) on `/`, `/kit/:kitId`, and subpaths; strict `404` on `/api/<unknown>`, `/kits/<missing>`, `/manuals/<missing>`, `/styles/<missing>`, and missing extensions; `/api/health` & `/healthz` preserved; per-kit `mecha_studio_state_v4:<kitId>` isolation, RX-93 v3->v4 migration/mirror, exact 9-key Firestore payload, and `window.__MECHA_STUDIO_DEBUG__ === window.__RX93_STUDIO_DEBUG__`.
- [x] **R6-F4 — Multi-Kit 3D Engine & Dual-Theme Scene**: Live WebGL 2.0 renders on RX-78, MNQ, SNAA, and all 6 kits; neutral `gray_cad` + `ghost`/`frame_only` X-Ray in Light & Dark themes; zero GPU geometry leaks across `disposeModelRoot` kit switches; OrbitControls & presets on non-RX93 kits.
- [x] **R6-F5 — Multi-Kit Theme-Synced 2D Blueprint & Clean Runner Engine**: CSS-variable `--bp-*` dark/light SVGs (with `%` and rendered-bbox backdrop checks), `0` SVG bottom footer pills, zero RX-93 `#181`/`G5`/`BANDAI` bleed on non-RX93 kits (while respecting RX-78's own `#1` trap), SNAA single-letter `A..H` runners, and `0` `.runner-crop-overlay` markup on `A8`/`F3`.
- [x] **R6-F6 — Hangar Catalog Home (`/`)**: `56px` `#hangarHeader`, Featured Kit + Bento Grid across all 6 brand kits, working search/brand/scale filters, personal progress bars, `Vào Xưởng` navigation, XSS safety, and mobile `390×844` zero overflow.
- [x] **R6-F7 — Zero Hardcoded RX-93 / 37 / 96 Values & Kit Switcher**: `/bundle.js < 1.8 MB` with `0` base64 WebPs, zero hardcoded `RX-93` in static shell, dynamic Kit Switcher across all 6 kits updating step/runner counts and document title with zero `RX-93`/`37`/`96`/`1.037` leakage.
- [x] **R6-F8 — Single-Row `52px` Top Bar & Strict 3-Tab Clutter Purge**: Single-row `<= 56px` `#workshopTopBar` at `1440×900` & `1280×720`, exact **3** tabs (`3d`, `2d`, `runners`), and **`count === 0`** for ALL **22** Forbidden Removed Clutter Selectors (`PROJECT.md §4`).
- [x] **R6-F9 — Unified Bottom Timeline & `0px²` Overlap `Xưởng 3D`**: All 10 `#studioTimelineBar` controls (`#btnStepPrev`, `#btnTimelinePlay`, `#btnStepNext`, `#animScrubber`, `#timelineSeqCounter`, `#btnTimelineSpeed`, `[data-playback-scope="step"|"full"]`, `#btnExportWebm`, `#btnTimelineRunnerCuts`) + deterministic **`0px²` bounding-box HUD overlap** verification at `1440×900` & `1280×720`.
- [x] **R6-F10 — Collapsible Grouped Steps Drawer**: Collapsed by default maximizing 3D viewport, `340px` `#stepsDrawer` toggling via `#btnToggleStepsDrawer`, grouped `<details class="drawer-section-group">` adapting dynamically per kit, genuine active-group auto-expand on reload, and zero single-line `...` title truncation.
- [x] **R6-F11 — Clean `Sách 2D` & `Xem ảnh gốc đối chiếu` Modal**: Single `.step2d-part-tray` + checklist per step (`0` `+Hộp`, `0` `Video 3D`, `0` `.paper-guide-parts`, `0` SVG bottom pills), single `#s2dDecalControl` synced with 3D, working `[data-open-orig-ref]` -> `#origRefModal` matching `pageKey` across 37 scans with Prev/Next/page-select/zoom/Escape.
- [x] **R6-F12 — Clean `Kho Vỉ` & Multi-Kit Search**: `0` `#runnerPhaseFilter`, dynamic `#runnerQuickFilters` horizontal chips, multi-kit part search (`A1`, `G6`, `SB-13`, `FA-CORE`, `H1`), `0` `.runner-crop-overlay` on `A8`/`F3`, and CSS-spec ancestor-aware `0px²` text-over-image verification.

### Preserved Core Invariants (`F1`..`F16` — `80` Tier 1 + `80` Tier 2 + Tier 3/4, Zero Weakening)
- [x] All `160` core functional & boundary invariants (`F1` `runners_d.webp`/40 crops, `F2` 2D 3-mode Decals + `#181`, `F3` 10-Zone Master Decal `DZ-01..DZ-10`, `F4` `/api/health`, `F5` pooled zero-leak 3D sprue & Side-Rack framing, `F6` Mục 11 floor base & 12 Fin Funnels, `F7` GK/CAD Color + Ghost/Frame-Only X-Ray, `F8` 44-mesh 3D Decals, `F9` mobile `390×844` above-fold 2D SVG `y < 430px`, `F10` 40-card visual gallery & decoupled inspection vs retirement, `F11` chamfered console + `#fullKitReturnBanner` + combine `isolateStep`, `F12` CAD `OrbitControls` `zoomToCursor`/pivot/spherical transitions, `F13` Full Cinema runner cuts & `.webm`, `F14` 3D↔2D Master Decal sync, `F15` offline `localStorage` & 9-key `firestore.rules` compliance, `F16` responsive boot, HTTP burst & XSS security) preserved at full strength and migrated cleanly to Round 6 contracts.
