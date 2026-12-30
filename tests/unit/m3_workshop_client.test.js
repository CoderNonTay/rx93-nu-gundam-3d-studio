import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  MASTER_DECAL_ZONES,
  RUNNER_VISUAL_CROPS,
  render2DAssemblyDiagramSVG,
  renderMasterDecalBlueprintSVG,
  renderRunnerVisualCardSVG
} from '../../src/manual2d.js';
import {
  POST_ASSEMBLY_DECAL_ZONES,
  COMBINE_ANIMATIONS,
  buildSculptedNuGundam,
  applyModelColorMode
} from '../../src/sculptParts.js';
import { buildManualUrlMap } from '../../src/kitLoader.js';
import {
  sanitizeHexColor,
  isSafeCoverUrl,
  renderKitBlueprintPreviewSVG,
  filterCatalogKits,
  renderHangarCardInnerHTML,
  resolveKitProgress
} from '../../src/ui/hangarCatalog.js';
import {
  DEFAULT_ZOOM_ICON_SVG,
  buildKitRunnerCardsCatalog,
  renderRunnerZoomPillHTML
} from '../../src/ui/docsRunnersEnhancements.js';
import {
  STORAGE_KEY_V3,
  ALLOWED_FIRESTORE_KEYS,
  buildKitRuntimeContext,
  escapeHtml,
  safeSliceUtf16,
  stripRx93Trailer,
  packNotesWithMetadata,
  unpackNotesAndMetadata,
  sanitizePersistedStudioState,
  buildFirestoreSessionPayloadFromState,
  buildTimeline,
  computeRetiredRunnersFromSteps,
  renderStep2DPartTrayHTML,
  renderStep2DDecalBannerHTML,
  buildDynamicRunnerQuickFilters,
  isPartInIsolatedStep,
  advanceSphericalCameraStep,
  createTouchDoubleTapTracker,
  resolveWorkshopExplanation,
  searchPartsAcrossSteps
} from '../../src/client.js';

const ROOT_DIR = path.resolve(import.meta.dir, '../..');
const INDEX_HTML_PATH = path.join(ROOT_DIR, 'public/index.html');
const BUNDLE_JS_PATH = path.join(ROOT_DIR, 'public/bundle.js');
const FIRESTORE_RULES_PATH = path.join(ROOT_DIR, 'firestore.rules');
const CATALOG_INDEX_PATH = path.join(ROOT_DIR, 'public/kits/index.json');

const CATALOG_INDEX = JSON.parse(fs.readFileSync(CATALOG_INDEX_PATH, 'utf8'));
const RX93_KIT = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'public/kits/rx93-nu-verka/kit.json'), 'utf8'));
const RX78_KIT = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'public/kits/rx78-beyond-global/kit.json'), 'utf8'));
const MNQ_KIT = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'public/kits/mnq-xh05-aobing/kit.json'), 'utf8'));
const KOTO_KIT = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'public/kits/koto-fa001-stylet-xf3/kit.json'), 'utf8'));

const RX93_CTX = buildKitRuntimeContext(RX93_KIT);
const RX78_CTX = buildKitRuntimeContext(RX78_KIT);
const MNQ_CTX = buildKitRuntimeContext(MNQ_KIT);
const KOTO_CTX = buildKitRuntimeContext(KOTO_KIT);

const FORBIDDEN_22_CLUTTER_MARKERS = [
  'id="tab-manual"',
  'data-tab="manual"',
  'id="btnCinemaMenu"',
  'id="cinemaMenuPopover"',
  'id="btnStartFullMovie"',
  'id="btnStartStepVideo"',
  'id="cinemaHudBar"',
  'id="btnVideoExportMenu"',
  'id="videoExportPopover"',
  'class="cross-links-row"',
  'id="btnJumpTo2DPDF"',
  'id="btnJumpToOrigScan"',
  'id="studioQuickRefPane"',
  'class="webgl-fallback-shortcuts"',
  'data-fallback-tab',
  'id="runnerPhaseFilter"',
  'data-video-step',
  'data-launch-full-movie',
  'step2d-supply-strip',
  'id="btnJumpMasterDecal2D"',
  'data-goto-book',
  'runner-crop-overlay'
];

const REQUIRED_12_BP_TOKENS = [
  '--bp-canvas',
  '--bp-surface',
  '--bp-surface-alt',
  '--bp-ink',
  '--bp-muted',
  '--bp-grid',
  '--bp-border',
  '--bp-accent',
  '--bp-amber-bg',
  '--bp-amber-ink',
  '--bp-emerald',
  '--bp-tray'
];

function installMockCanvasDocument() {
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement(tag) {
      if (String(tag).toLowerCase() !== 'canvas') return {};
      const canvas = {
        width: 256,
        height: 256,
        getContext(type) {
          if (type !== '2d') return null;
          const grad = { addColorStop() {} };
          return {
            canvas,
            fillStyle: '#000',
            strokeStyle: '#000',
            lineWidth: 1,
            font: '12px sans-serif',
            textAlign: 'left',
            textBaseline: 'alphabetic',
            globalAlpha: 1,
            save() {},
            restore() {},
            clearRect() {},
            fillRect() {},
            strokeRect() {},
            beginPath() {},
            closePath() {},
            moveTo() {},
            lineTo() {},
            quadraticCurveTo() {},
            bezierCurveTo() {},
            arc() {},
            ellipse() {},
            rect() {},
            roundRect() {},
            fill() {},
            stroke() {},
            clip() {},
            translate() {},
            rotate() {},
            scale() {},
            setTransform() {},
            fillText() {},
            strokeText() {},
            measureText(str) {
              return { width: String(str || '').length * 7 };
            },
            createLinearGradient() {
              return grad;
            },
            createRadialGradient() {
              return grad;
            },
            drawImage() {}
          };
        }
      };
      return canvas;
    }
  };
  return () => {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  };
}

describe('Round 6 Multi-Kit SPA, Dual-Theme UI, OrbitControls, 2D/Kho Vỉ & Persistence Suite', () => {
  test('HTML Shell & 5-Stylesheet Contract: Dual-Theme tokens, zero duplicate IDs, exact 3 tabs, zero hardcoded RX-93, and 0 of 22 forbidden clutter selectors', () => {
    const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
    const styleFiles = ['tokens.css', 'hangar.css', 'shell-3d.css', 'docs-runners.css', 'motion.css'];
    const cssByName = {};
    for (const sf of styleFiles) {
      expect(html).toContain(`<link rel="stylesheet" href="/styles/${sf}`);
      const cssPath = path.join(ROOT_DIR, 'public/styles', sf);
      expect(fs.existsSync(cssPath)).toBe(true);
      const content = fs.readFileSync(cssPath, 'utf8');
      expect(content.trim().length).toBeGreaterThan(100);
      cssByName[sf] = content;
    }
    const allCss = Object.values(cssByName).join('\n');
    const allCssNoComments = allCss.replace(/\/\*[\s\S]*?\*\//g, '');
    const htmlAndCss = `${html}\n${allCssNoComments}`;

    // Multi-kit generic title, Light theme default, zero hardcoded RX-93 / 37 Runner / 96 Bước
    expect(html).toContain('<html lang="vi" data-theme="light">');
    expect(html).not.toContain('RX-93');
    expect(html).not.toContain('37 Runner');
    expect(html).not.toContain('96 Bước');
    expect(html).not.toContain('user-scalable=no');
    expect(html).not.toContain('maximum-scale=1');

    // Fonts: Space Grotesk + Be Vietnam Pro + JetBrains Mono
    expect(html).toContain('Space+Grotesk');
    expect(html).toContain('Be+Vietnam+Pro');
    expect(html).toContain('JetBrains+Mono');

    // All 12 canonical --bp-* tokens present in BOTH Light and Dark blocks of tokens.css
    const tokensCss = cssByName['tokens.css'];
    const darkSplit = tokensCss.split('[data-theme="dark"] {');
    expect(darkSplit.length).toBe(2);
    for (const tok of REQUIRED_12_BP_TOKENS) {
      expect(darkSplit[0]).toContain(`${tok}:`);
      expect(darkSplit[1]).toContain(`${tok}:`);
    }

    // Strictly zero duplicate id="..." attributes anywhere in public/index.html
    const idRe = /\bid="([^"]+)"/g;
    const seenIds = new Map();
    let m;
    while ((m = idRe.exec(html)) !== null) {
      const id = m[1];
      seenIds.set(id, (seenIds.get(id) || 0) + 1);
    }
    const duplicateIds = Array.from(seenIds.entries()).filter(([, c]) => c > 1);
    expect(duplicateIds).toEqual([]);

    // Exact 3 main tabs carry both data-tab and data-main-tab
    for (const [dTab, mTab, panelId] of [
      ['3d', 'studio', 'tab-3d'],
      ['2d', 'manual2d', 'tab-2d'],
      ['runners', 'runners', 'tab-runners']
    ]) {
      expect(html).toContain(`data-tab="${dTab}"`);
      expect(html).toContain(`data-main-tab="${mTab}"`);
      expect(seenIds.get(panelId)).toBe(1);
    }

    // Required Round 6 DOM hooks exist uniquely
    const requiredIds = [
      'view-hangar',
      'hangarHeader',
      'hangarSearchInput',
      'hangarScaleFilter',
      'hangarBrandFilters',
      'hangarFeaturedCard',
      'hangarKitGrid',
      'btnHangarAuth',
      'view-workshop',
      'workshopTopBar',
      'btnBackHangar',
      'kitSwitcher',
      'kitSwitcherPopover',
      'btnHeaderProgress',
      'headerProgressPopover',
      'kpiDoneSteps',
      'kpiBoxFetch',
      'kpiRetiredRunners',
      'stepsDrawer',
      'btnToggleStepsDrawer',
      'btnModeAssemble',
      'btnFullHeroView',
      'btnModeDecalPass',
      'btnStudioOptions',
      'studioOptionsPopover',
      'workshopExplainBar',
      'btnWorkshopScope',
      'btnWorkshopIsolate',
      'btnToggleLabels',
      'btnToggleFunnel',
      'fullKitReturnBanner',
      'btnReturnToActiveStep',
      'decalPassHudBar',
      'webglStatusOverlay',
      'btnRetryWebGL',
      'camPresetsDock',
      'btnDockOrbit',
      'btnDockResetCam',
      'studioTimelineBar',
      'btnStepPrev',
      'btnTimelinePlay',
      'btnStepNext',
      'animScrubber',
      'timelineSeqCounter',
      'btnTimelineSpeed',
      'btnTimelineRunnerCuts',
      'btnExportWebm',
      'btnNextStep',
      's2dDecalControl',
      'origRefModal',
      'origRefPageSelect',
      'btnOrigRefPrev',
      'btnOrigRefNext',
      'origRefZoomRange',
      'origRefImg',
      'btnOrigRefClose',
      'runnerQuickFilters',
      'runnerSearchInput',
      'runnerPartSearchResults',
      'runnerCardsGrid',
      'runnerZoomModal',
      'svg2DZoomModal'
    ];
    for (const reqId of requiredIds) {
      expect(seenIds.get(reqId)).toBe(1);
    }

    // Zero of the 22 forbidden clutter markers in index.html
    for (const bad of FORBIDDEN_22_CLUTTER_MARKERS) {
      expect(html).not.toContain(bad);
    }

    // Streamlined UX invariants preserved from Round 5: zero legacy duplicate toolbar controls
    expect(html).not.toContain('<div class="mech-tools-strip"');
    expect(html).not.toContain('id="btnToggleOrbit"');
    expect(html).not.toContain('id="btnResetCam"');
    expect(html).not.toContain('id="btnCinemaHudRunnerCuts"');
    expect(html).not.toContain('id="btnCinemaMenuRunnerCuts"');
    expect(html).not.toContain('data-cinema-runner-cuts="menu"');

    // Frosted studio popover retains backdrop-filter: blur(14px) in shell-3d.css
    expect(cssByName['shell-3d.css']).toContain('backdrop-filter: blur(14px)');

    // Aesthetic & legacy guardrails: zero #F08224, #E6E9EF, #F8F7F4, 999px, cut-part list, transition:all, scale(0)
    expect(htmlAndCss.toUpperCase()).not.toContain('#F08224');
    expect(htmlAndCss.toUpperCase()).not.toContain('#E6E9EF');
    expect(htmlAndCss.toUpperCase()).not.toContain('#F8F7F4');
    expect(htmlAndCss).not.toContain('border-radius: 999px');
    expect(htmlAndCss).not.toContain('data-cut-part');
    expect(htmlAndCss).not.toContain('.step2d-cut-list');
    expect(htmlAndCss).not.toContain('.cam-presets-dock { display: none');
    expect(htmlAndCss).not.toContain('.desktop-only-pill');
    expect(allCssNoComments).not.toMatch(/transition\s*:\s*all\b/i);
    expect(allCssNoComments).not.toMatch(/scale\(\s*0\s*\)/i);

    // Zero hardcoded color-scheme: light/dark declarations inside docs-runners.css or motion.css
    const docsNoComments = cssByName['docs-runners.css'].replace(/\/\*[\s\S]*?\*\//g, '');
    const motionNoComments = cssByName['motion.css'].replace(/\/\*[\s\S]*?\*\//g, '');
    expect(docsNoComments).not.toMatch(/color-scheme\s*:\s*(?:light|dark)/i);
    expect(motionNoComments).not.toMatch(/color-scheme\s*:\s*(?:light|dark)/i);

    // Preserve Round 5 camelCase dataset.* bug guards in src/client.js
    const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/client.js'), 'utf8');
    expect(clientSrc).not.toContain('dataset.jump3dZone');
    expect(clientSrc).not.toContain('dataset.zoomStep2d');
    expect(clientSrc).not.toContain('dataset.origJump3d');
  });

  test('R6-F6 Hangar Catalog Engine: filters all 6 kits by brand/scale/search, renders procedural SVGs with zero RX-93 bleed, and escapes XSS safely', () => {
    expect(CATALOG_INDEX.kits.length).toBe(6);

    const bandai = filterCatalogKits(CATALOG_INDEX.kits, { brand: 'Bandai' });
    expect(bandai.map((k) => k.id)).toEqual(['rx78-beyond-global']);

    const scale144 = filterCatalogKits(CATALOG_INDEX.kits, { scale: '1/144' });
    expect(scale144.map((k) => k.id).sort()).toEqual(['rx78-beyond-global', 'snaa-yr04-lancelot']);

    const koto144 = filterCatalogKits(CATALOG_INDEX.kits, { brand: 'Kotobukiya', scale: '1/144' });
    expect(koto144.length).toBe(0);

    const stylet = filterCatalogKits(CATALOG_INDEX.kits, { query: 'Stylet' });
    expect(stylet.map((k) => k.id)).toEqual(['koto-fa001-stylet-xf3']);

    // Procedural blueprint preview SVG for all non-cover kits uses --bp-* tokens
    for (const kit of CATALOG_INDEX.kits) {
      const svg = renderKitBlueprintPreviewSVG(kit);
      expect(svg).toContain('<svg');
      expect(svg).toContain('var(--bp-canvas');
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('undefined');

      const prog = resolveKitProgress(kit, null, { getItem: () => null, setItem() {} });
      const html = renderHangarCardInnerHTML(kit, prog, { featured: Boolean(kit.featured) });
      const ctaMatches = html.match(/data-enter-kit="/g) || [];
      expect(ctaMatches.length).toBe(1);
    }

    // XSS injection safety
    const malicious = renderHangarCardInnerHTML(
      { ...CATALOG_INDEX.kits[1], name: '<img src=x onerror=alert(1)>', brand: '<script>x()</script>' },
      { done: 0, total: 24, percent: 0 }
    );
    expect(malicious).not.toContain('<img src=x');
    expect(malicious).not.toContain('<script>');
  });

  test('F9 / R6-F11: Sách 2D unified Part Tray & 3-mode decal banner emit zero [data-cut-part], zero +Hộp, and preserve unique #181 warning on RX-93 without leaking to RX-78', () => {
    expect(RX93_CTX.wfSteps.length).toBe(96);

    for (const mode of ['step', 'none', 'batch_end']) {
      for (const ws of RX93_CTX.wfSteps) {
        const stObj = RX93_CTX.stepById.get(ws.step);
        expect(stObj).toBeDefined();

        const tray = renderStep2DPartTrayHTML(ws, stObj, RX93_CTX.runners);
        const banner = renderStep2DDecalBannerHTML(stObj, mode, RX93_KIT);
        const svg = render2DAssemblyDiagramSVG(stObj, RX93_CTX.runners, {
          kitId: RX93_KIT.id,
          decalMode: mode,
          showFooterPills: false
        });
        const combined = `${tray}\n${banner}\n${svg}`;

        expect(combined).not.toContain('data-cut-part');
        expect(combined).not.toContain('+Hộp');
        expect(combined).not.toContain('step2d-supply-strip');
        expect(combined).not.toContain('NaN');
        expect(combined).not.toContain('undefined');

        const warnMatches = combined.match(/data-internal-decal-warning="181"/g) || [];
        if (mode === 'batch_end' && ws.step === '1-1') {
          expect(warnMatches.length).toBe(1);
          expect(banner).toContain('data-step-decal-banner="181"');
        } else {
          expect(warnMatches.length).toBe(0);
        }

        if (mode === 'none') {
          expect(banner).toBe('');
          expect(svg).not.toContain('svg-decal-callout');
        }
      }
    }

    // Verify zero RX-93 #181 bleed on RX-78 Beyond Global
    const rx78Step1 = RX78_CTX.stepById.get('1-1');
    const rx78Banner = renderStep2DDecalBannerHTML(rx78Step1, 'batch_end', RX78_KIT);
    expect(rx78Banner).not.toContain('#181');
    expect(rx78Banner).toContain('#1');

    // Verify retiring steps show clean retire note inside .step2d-part-tray
    for (const retireStep of ['11-5', '9-1', '7-8', '11-7', '12-3']) {
      const ws = RX93_CTX.wfById.get(retireStep);
      const tray = renderStep2DPartTrayHTML(ws, RX93_CTX.stepById.get(retireStep), RX93_CTX.runners);
      expect(tray).toContain('data-retire-note="1"');
    }

    // Zero-part combine step 5-14 shows combine tray
    const tray514 = renderStep2DPartTrayHTML(RX93_CTX.wfById.get('5-14'), RX93_CTX.stepById.get('5-14'), RX93_CTX.runners);
    expect(tray514).toContain('is-combine-tray');
    expect(tray514).toContain('0 mảnh cắt mới');
    expect(Object.keys(RX93_KIT.stepDecalNotes).length).toBe(13);
  });

  test('F10 / R6-F12: Multi-Kit Kho Vỉ cards & dynamic chip filters work for RX-93 (40 cards, 1,037 pcs, F3=10, G6=7, PE_A47=24, DECAL=181), RX-78 (7 cards), and Kotobukiya (10 cards) with zero RX-93 bleed', () => {
    expect(RX93_CTX.runnerCards.length).toBe(40);
    expect(RX93_CTX.runnerCards.map((c) => c.code)).toEqual(Object.keys(RUNNER_VISUAL_CROPS));

    const rx93Plastic = RX93_CTX.runnerCards.filter((c) => c.category === 'runner');
    const rx93Acc = RX93_CTX.runnerCards.filter((c) => c.category === 'accessory');
    expect(rx93Plastic.length).toBe(37);
    expect(rx93Acc.map((c) => c.code)).toEqual(['BASE', 'PE_A47', 'DECAL']);
    expect(rx93Plastic.reduce((sum, c) => sum + c.pieceCount, 0)).toBe(1037);
    expect(RX93_CTX.runnerCardByCode.get('F3')?.pieceCount).toBe(10);
    expect(RX93_CTX.runnerCardByCode.get('G6')?.pieceCount).toBe(7);
    expect(RX93_CTX.runnerCardByCode.get('PE_A47')?.pieceCount).toBe(24);
    expect(RX93_CTX.runnerCardByCode.get('DECAL')?.pieceCount).toBe(181);

    const rx93UrlMap = buildManualUrlMap(RX93_KIT);
    for (const card of RX93_CTX.runnerCards) {
      expect(Number.isFinite(card.pieceCount)).toBe(true);
      expect(card.pieceCount).toBeGreaterThan(0);
      expect(card.pieceLabel).not.toContain('NaN');
      expect(card.pieceLabel).not.toContain('undefined');
      const svg = renderRunnerVisualCardSVG(card.code, RX93_KIT, rx93UrlMap);
      expect(svg).toContain('<svg');
      expect(svg).not.toContain('runner-crop-overlay');
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('undefined');
    }

    // RX-78 & Kotobukiya cards + dynamic quick filter chips
    expect(RX78_CTX.runnerCards.length).toBe(7);
    expect(RX78_CTX.runnerCardByCode.has('SB-13')).toBe(true);
    expect(KOTO_CTX.runnerCards.length).toBe(10);
    expect(KOTO_CTX.runnerCardByCode.has('FA-CORE')).toBe(true);

    const rx78Chips = buildDynamicRunnerQuickFilters(RX78_KIT, RX78_CTX.runnerCards);
    expect(rx78Chips[0].key).toBe('all');
    expect(rx78Chips.map((c) => c.label).join(' ')).not.toContain('Fin Funnel');
    expect(rx78Chips.map((c) => c.label).join(' ')).not.toContain('RX-93');

    // Completing retiring steps computes retiredRunners without touching inspectedRunners
    const inspectedRunners = new Set(['A1']);
    const retired = computeRetiredRunnersFromSteps(['11-5', '9-1'], RX93_CTX);
    expect(retired.has('E1')).toBe(true);
    expect(retired.has('E2')).toBe(true);
    expect(retired.has('E5')).toBe(true);
    expect(retired.has('C5')).toBe(true);
    expect(retired.has('G6')).toBe(true);
    expect(Array.from(inspectedRunners)).toEqual(['A1']);

    // XSS escaping helper neutralizes HTML injection
    const escaped = escapeHtml('<img src=x onerror=alert(1)><script>evil()</script>');
    expect(escaped).not.toContain('<img');
    expect(escaped).not.toContain('<script');
    expect(escaped).toContain('&lt;img');
  });

  test('F11: Multi-Kit workshop explanation telemetry has zero RX-93 leaks on non-RX-93 kits and isolateStep never black-screens across 1,152 RX-93 step/route/xray states', () => {
    const topics = [
      'stage_assemble',
      'stage_cinema',
      'stage_fullkit',
      'stage_decal_pass',
      'color_verified',
      'color_gray_cad',
      'decal_step',
      'decal_none',
      'decal_batch_end',
      'xray_off',
      'xray_ghost',
      'xray_frame_only',
      'scope_sub',
      'scope_body',
      'isolate_on',
      'isolate_off',
      'labels_on',
      'labels_off',
      'funnel_on',
      'funnel_off',
      'runner_cuts_on',
      'runner_cuts_off'
    ];
    const seenTitles = new Set();
    for (const t of topics) {
      const info = resolveWorkshopExplanation(
        t,
        {
          currentStep: '3-10',
          isCombineStep: true,
          activeDecalZone: 'DZ-09',
          cinemaShowRunnerCuts: true
        },
        RX93_CTX
      );
      expect(info.code.length).toBeGreaterThan(3);
      expect(info.title.length).toBeGreaterThan(8);
      expect(info.desc.length).toBeGreaterThan(25);
      seenTitles.add(`${info.code}|${info.title}`);

      const mnqInfo = resolveWorkshopExplanation(t, { currentStep: '1-1' }, MNQ_CTX);
      expect(`${mnqInfo.title} ${mnqInfo.desc}`).not.toContain('RX-93');
      expect(`${mnqInfo.title} ${mnqInfo.desc}`).not.toContain('96 bước');
    }
    expect(seenTitles.size).toBe(topics.length);
    expect(resolveWorkshopExplanation('color_verified', {}, RX93_CTX).swatches.length).toBe(7);
    expect(resolveWorkshopExplanation('color_gray_cad', {}, RX93_CTX).swatches.length).toBe(4);

    // Build 329-part RX-93 3D model and verify zero black-screens across all 96 steps × 2 routes × 3 xrayModes
    const restoreDoc = installMockCanvasDocument();
    try {
      const gundamRoot = new THREE.Group();
      const { parts, funnelUnits } = buildSculptedNuGundam(gundamRoot, RX93_KIT);
      expect(parts.length).toBe(329);
      expect(funnelUnits.length).toBe(12);

      for (const routeMode of ['smart', 'orig']) {
        const timeline = buildTimeline(routeMode, RX93_CTX);
        expect(timeline.length).toBe(96);
        const rankMap = new Map(timeline.map((it, idx) => [it.step, idx]));

        for (const xrayMode of ['off', 'ghost', 'frame_only']) {
          applyModelColorMode(gundamRoot, 'verified', { xrayMode });

          for (let idx = 0; idx < timeline.length; idx++) {
            const item = timeline[idx];
            const combineCfg = COMBINE_ANIMATIONS[item.step] || null;
            const stepParts = parts.filter((p) => p.step === item.step);

            let isolatedGroupsVisible = 0;
            let isolatedMeshesVisible = 0;
            for (const p of parts) {
              const pRank = rankMap.get(p.step) ?? 999;
              const vis = isPartInIsolatedStep(
                p,
                pRank,
                idx,
                item,
                combineCfg,
                stepParts.length,
                RX93_CTX.floorBaseStepSet
              );
              if (vis) {
                isolatedGroupsVisible += 1;
                p.group.traverse((obj) => {
                  if (obj.isMesh && !obj.userData?.isDecal && obj.visible) {
                    isolatedMeshesVisible += 1;
                  }
                });
              }
            }
            expect(isolatedGroupsVisible).toBeGreaterThan(0);

            if (xrayMode === 'frame_only' && isolatedMeshesVisible === 0) {
              let secFrameMeshes = 0;
              for (const p of parts) {
                const pRank = rankMap.get(p.step) ?? 999;
                if (pRank <= idx && p.secId === item.secId) {
                  p.group.traverse((obj) => {
                    if (obj.isMesh && !obj.userData?.isDecal && obj.visible) secFrameMeshes += 1;
                  });
                }
              }
              if (secFrameMeshes === 0) {
                applyModelColorMode(gundamRoot, 'verified', { xrayMode: 'ghost' });
                let ghostMeshes = 0;
                for (const p of parts) {
                  const pRank = rankMap.get(p.step) ?? 999;
                  if (pRank <= idx && p.step === item.step) {
                    p.group.traverse((obj) => {
                      if (obj.isMesh && !obj.userData?.isDecal && obj.visible) ghostMeshes += 1;
                    });
                  }
                }
                expect(ghostMeshes).toBeGreaterThan(0);
                applyModelColorMode(gundamRoot, 'verified', { xrayMode: 'frame_only' });
              } else {
                expect(secFrameMeshes).toBeGreaterThan(0);
              }
            }
          }
        }
      }
    } finally {
      restoreDoc();
    }
  });

  test('F12 & F6: Spherical Front-to-Back orbit maintains >=2.50u torso clearance and 12 Fin Funnels preserve exact L/R mirror symmetry', () => {
    const startPos = new THREE.Vector3(0, 6.8, 9.0);
    const goalPos = new THREE.Vector3(0, 6.8, -9.0);
    const startTarget = new THREE.Vector3(0, 6.8, 0.05);
    const goalTarget = new THREE.Vector3(0, 6.8, 0.05);

    let curPos = startPos.clone();
    let curTarget = startTarget.clone();
    let minRadialXZ = Infinity;
    let settled = false;

    for (let step = 0; step < 120; step++) {
      const out = advanceSphericalCameraStep(
        curPos,
        curTarget,
        goalPos,
        goalTarget,
        startPos,
        1,
        1 / 60,
        { speed: 9.5 }
      );
      curPos = out.pos;
      curTarget = out.target;
      const radialXZ = Math.hypot(curPos.x, curPos.z);
      minRadialXZ = Math.min(minRadialXZ, radialXZ);
      if (out.settled) {
        settled = true;
        break;
      }
    }

    expect(minRadialXZ).toBeGreaterThanOrEqual(2.50);
    expect(settled).toBe(true);
    expect(curPos.distanceTo(goalPos)).toBeLessThan(0.025);

    const restoreDoc = installMockCanvasDocument();
    try {
      const root = new THREE.Group();
      const { funnelUnits } = buildSculptedNuGundam(root, RX93_KIT);
      expect(funnelUnits.length).toBe(12);
      const rights = funnelUnits.filter((f) => f.side === 'R');
      const lefts = funnelUnits.filter((f) => f.side === 'L');
      expect(rights.length).toBe(6);
      expect(lefts.length).toBe(6);

      for (let slot = 0; slot < 6; slot++) {
        const rFu = rights.find((f) => f.slotIndex === slot);
        const lFu = lefts.find((f) => f.slotIndex === slot);
        expect(rFu.sideSign).toBe(-1);
        expect(lFu.sideSign).toBe(1);

        const hoverY = Math.sin(1.5 * 2.2 + slot * 0.68) * 0.06;
        const rAttack = rFu.restPos.clone().add(rFu.attackOffset).add(new THREE.Vector3(0, hoverY, 0));
        const lAttack = lFu.restPos.clone().add(lFu.attackOffset).add(new THREE.Vector3(0, hoverY, 0));

        expect(Number.isFinite(rAttack.x)).toBe(true);
        expect(Number.isFinite(lAttack.x)).toBe(true);
        expect(Math.abs(rAttack.x + lAttack.x)).toBeLessThan(1e-6);
        expect(Math.abs(rAttack.y - lAttack.y)).toBeLessThan(1e-6);
        expect(Math.abs(rAttack.z - lAttack.z)).toBeLessThan(1e-6);
      }
    } finally {
      restoreDoc();
    }
  });

  test('F14: 10-Zone MASTER_DECAL_ZONES & POST_ASSEMBLY_DECAL_ZONES match 1-to-1 including zero-mesh DZ-08 finite camera framing', () => {
    expect(MASTER_DECAL_ZONES.length).toBe(10);
    expect(POST_ASSEMBLY_DECAL_ZONES.length).toBe(10);

    let totalMeshes = 0;
    for (let i = 0; i < 10; i++) {
      const z2d = MASTER_DECAL_ZONES[i];
      const z3d = POST_ASSEMBLY_DECAL_ZONES[i];
      expect(z2d.id).toBe(`DZ-${String(i + 1).padStart(2, '0')}`);
      expect(z3d.id).toBe(z2d.id);
      expect(z3d.meshCount).toBe(z2d.meshCount);
      totalMeshes += z3d.meshCount;

      for (const v of [...z3d.target, ...z3d.camPos]) {
        expect(Number.isFinite(v)).toBe(true);
      }
      const dist = new THREE.Vector3(...z3d.camPos).distanceTo(new THREE.Vector3(...z3d.target));
      expect(dist).toBeGreaterThan(1.0);

      const svg = renderMasterDecalBlueprintSVG(z2d.id, RX93_CTX.runners, { kitId: RX93_KIT.id });
      expect(svg).toContain('<svg');
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('undefined');
    }
    expect(totalMeshes).toBe(44);
    expect(POST_ASSEMBLY_DECAL_ZONES.find((z) => z.id === 'DZ-08')?.meshCount).toBe(0);
  });

  test('F15: State sanitizer handles corrupt/poisoned inputs and buildFirestoreSessionPayload obeys all 9 firestore.rules constraints for RX-93 & non-RX-93 kits', () => {
    const rulesSrc = fs.readFileSync(FIRESTORE_RULES_PATH, 'utf8');
    for (const k of ALLOWED_FIRESTORE_KEYS) {
      expect(rulesSrc).toContain(`'${k}'`);
    }
    expect(ALLOWED_FIRESTORE_KEYS.length).toBe(9);

    expect(sanitizePersistedStudioState('{bad json!!!', RX93_CTX).currentStep).toBe('1-1');
    expect(sanitizePersistedStudioState(null, RX93_CTX).routeMode).toBe('smart');
    expect(sanitizePersistedStudioState(['array'], RX93_CTX).decalMode).toBe('step');

    expect(RX93_CTX.validStepSet.has('3-1')).toBe(false);
    const sanitized = sanitizePersistedStudioState(
      {
        routeMode: 'invalid_route',
        currentStep: '3-1',
        stageMode: 'cinema',
        decalMode: 12345,
        colorMode: ['bad'],
        xrayMode: 'x_invalid',
        completedSteps: ['1-1', '3-1', '1-1', 999, '11-5'],
        inspectedRunners: ['A1', 'BASE', 'PE_A47', 'G6', 'A1', null],
        inspectedExtras: ['BASE', 'A1', 'DECAL', 'BOGUS'],
        decalZonesDone: ['DZ-01', 'DZ-99', 'DZ-10'],
        notes: { bad: true }
      },
      RX93_CTX
    );
    expect(sanitized.routeMode).toBe('smart');
    expect(sanitized.currentStep).toBe('1-1');
    expect(sanitized.stageMode).toBe('assemble');
    expect(sanitized.decalMode).toBe('step');
    expect(sanitized.colorMode).toBe('verified');
    expect(sanitized.xrayMode).toBe('off');
    expect(sanitized.completedSteps).toEqual(['1-1', '11-5']);
    expect(sanitized.inspectedRunners).toEqual(['A1', 'G6']);
    expect(sanitized.inspectedExtras).toEqual(['BASE', 'DECAL']);
    expect(sanitized.decalZonesDone).toEqual(['DZ-01', 'DZ-10']);
    expect(sanitized.notes).toBe('');

    // 3. 800-char Vietnamese notes + full metadata fits strictly within <= 1000 chars with zero body truncation
    const vnBase = 'Đã kiểm đủ 37 vỉ nhựa GK, sơn lót Mr. Surfacer 1000 và dán mắt #181. ';
    const vn800 = vnBase.repeat(20).slice(0, 800);
    expect(vn800.length).toBe(800);

    const mockTs = { _type: 'serverTimestamp' };
    const fullState = {
      routeMode: 'orig',
      activeBuildStepId: '3-10',
      stageMode: 'decal_pass',
      decalMode: 'batch_end',
      colorMode: 'gray_cad',
      xrayMode: 'frame_only',
      cinemaShowRunnerCuts: false,
      completedSteps: RX93_CTX.stepOrder,
      inspectedRunners: [...Object.keys(RX93_KIT.runners), 'BASE', 'PE_A47', 'DECAL'],
      inspectedExtras: ['BASE', 'PE_A47', 'DECAL'],
      decalZonesDone: Array.from(RX93_CTX.validDecalZoneSet),
      notes: vn800
    };

    const payload800 = buildFirestoreSessionPayloadFromState(fullState, 'builder_uid_01', () => mockTs, RX93_CTX);
    expect(Object.keys(payload800).sort()).toEqual([...ALLOWED_FIRESTORE_KEYS].sort());
    expect(payload800.ownerId).toBe('builder_uid_01');
    expect(payload800.routeMode).toBe('orig');
    expect(payload800.currentStep).toBe('3-10');
    expect(RX93_CTX.validFirestoreStepSet.has(payload800.currentStep)).toBe(true);
    expect(payload800.completedSteps.length).toBe(96);
    expect(payload800.completedSteps.join('').length).toBeLessThanOrEqual(700);
    expect(payload800.completedRunners.length).toBe(37);
    expect(payload800.completedRunners.every((r) => RX93_CTX.validPlasticRunnerSet.has(r))).toBe(true);
    expect(payload800.completedRunners.includes('BASE')).toBe(false);
    expect(payload800.completedRunners.includes('PE_A47')).toBe(false);
    expect(payload800.completedRunners.includes('DECAL')).toBe(false);
    expect(payload800.completedRunners.join('').length).toBeLessThanOrEqual(200);
    expect(payload800.notes.length).toBeLessThanOrEqual(1000);

    const unpacked800 = unpackNotesAndMetadata(payload800.notes);
    expect(unpacked800.cleanNotes).toBe(vn800);
    expect(unpacked800.meta).toEqual({
      v: 3,
      dm: 'batch_end',
      cm: 'gray_cad',
      xr: 'frame_only',
      rc: 0,
      ex: ['BASE', 'PE_A47', 'DECAL'],
      dz: Array.from(RX93_CTX.validDecalZoneSet)
    });

    // 4. Adversarial 1,400-char notes with emoji surrogate pairs truncates body first while keeping valid JSON trailer <= 1000 chars
    const adv1400 = ('Ghi chú xưởng cơ khí 🚀🔧 ' + vnBase).repeat(25).slice(0, 1400);
    expect(adv1400.length).toBe(1400);
    const payload1400 = buildFirestoreSessionPayloadFromState(
      { ...fullState, notes: adv1400 },
      'builder_uid_02',
      () => mockTs,
      RX93_CTX
    );
    expect(payload1400.notes.length).toBeLessThanOrEqual(1000);
    // Verify zero lone UTF-16 surrogates
    for (let i = 0; i < payload1400.notes.length; i++) {
      const code = payload1400.notes.charCodeAt(i);
      if (code >= 0xD800 && code <= 0xDBFF) {
        const next = payload1400.notes.charCodeAt(i + 1);
        expect(next >= 0xDC00 && next <= 0xDFFF).toBe(true);
        i += 1;
      } else {
        expect(code >= 0xDC00 && code <= 0xDFFF).toBe(false);
      }
    }
    const unpacked1400 = unpackNotesAndMetadata(payload1400.notes);
    expect(unpacked1400.cleanNotes.length).toBeGreaterThan(780);
    expect(adv1400.startsWith(unpacked1400.cleanNotes)).toBe(true);
    expect(unpacked1400.meta?.dm).toBe('batch_end');
    expect(unpacked1400.meta?.ex).toEqual(['BASE', 'PE_A47', 'DECAL']);
    expect(unpacked1400.meta?.dz?.length).toBe(10);

    // Multi-kit RX-78 payload preserves exact 9 keys with SB-13 runner
    const rx78Payload = buildFirestoreSessionPayloadFromState(
      {
        kitId: RX78_KIT.id,
        routeMode: 'smart',
        currentStep: '7-3',
        completedSteps: ['1-1', '7-3'],
        inspectedRunners: ['A1', 'SB-13'],
        notes: 'RX-78 Beyond Global note'
      },
      'builder_uid_03',
      () => mockTs,
      RX78_CTX
    );
    expect(Object.keys(rx78Payload).sort()).toEqual([...ALLOWED_FIRESTORE_KEYS].sort());
    expect(rx78Payload.kitName).toContain('RX-78-2');
    expect(rx78Payload.completedRunners).toEqual(['A1', 'SB-13']);

    expect(safeSliceUtf16('ABC🚀', 4)).toBe('ABC');
    expect(stripRx93Trailer(packNotesWithMetadata('Hello Multi-Kit', fullState, RX93_CTX))).toBe('Hello Multi-Kit');
  });

  test('Bundle Integrity: public/bundle.js meets < 1.8 MB Multi-Kit budget, embeds 0 base64 WebP images, and contains Round 5 + Round 6 symbols', () => {
    expect(fs.existsSync(BUNDLE_JS_PATH)).toBe(true);
    const stat = fs.statSync(BUNDLE_JS_PATH);
    expect(stat.size).toBeGreaterThan(500_000);
    expect(stat.size).toBeLessThan(1_800_000);
    const bundle = fs.readFileSync(BUNDLE_JS_PATH, 'utf8');
    expect(bundle.includes('data:image/webp;base64,')).toBe(false);
    expect(bundle.includes(STORAGE_KEY_V3)).toBe(true);
    expect(bundle.includes('__MECHA_STUDIO_DEBUG__')).toBe(true);
    expect(bundle.includes('__RX93_STUDIO_DEBUG__')).toBe(true);
    expect(bundle.includes('buildFirestoreSessionPayload')).toBe(true);
    expect(bundle.includes('workshopExplainTitle')).toBe(true);
    expect(bundle.includes('runnerZoomModal')).toBe(true);
    expect(bundle.includes('decalMasterPanel')).toBe(true);
    expect(bundle.includes('origRefModal')).toBe(true);
    expect(bundle.includes('hangarKitGrid')).toBe(true);
    expect(bundle.includes('createTouchDoubleTapTracker')).toBe(true);
  });

  test('F12 Mobile Touch Double-Tap Tracker: single tap (dual pointerup+touchend), 13px drag, 2-finger pinch, and long press never misfire, while 2 distinct taps fire once', () => {
    function createMockEventBus(withPointerEvent = true) {
      const targetListeners = new Map();
      const winListeners = new Map();
      const add = (map, type, fn) => {
        if (!map.has(type)) map.set(type, new Set());
        map.get(type).add(fn);
      };
      const remove = (map, type, fn) => {
        map.get(type)?.delete(fn);
      };
      const emit = (map, type, ev) => {
        for (const fn of Array.from(map.get(type) || [])) {
          fn(ev);
        }
      };
      const targetEl = {
        addEventListener(type, fn) {
          add(targetListeners, type, fn);
        },
        removeEventListener(type, fn) {
          remove(targetListeners, type, fn);
        },
        dispatch(type, ev) {
          emit(targetListeners, type, ev);
          // Simulate standard DOM bubble from canvasEl up to window
          emit(winListeners, type, ev);
        },
        hasListener(type) {
          return (targetListeners.get(type)?.size || 0) > 0;
        }
      };
      const winObj = {
        addEventListener(type, fn) {
          add(winListeners, type, fn);
        },
        removeEventListener(type, fn) {
          remove(winListeners, type, fn);
        },
        dispatchOnlyWindow(type, ev) {
          emit(winListeners, type, ev);
        }
      };
      if (withPointerEvent) {
        winObj.PointerEvent = function PointerEvent() {};
      }
      return { targetEl, winObj };
    }

    let nowMs = 10_000;
    const fired = [];
    const tracker = createTouchDoubleTapTracker(
      (x, y) => {
        fired.push({ x, y, ts: nowMs });
      },
      { now: () => nowMs }
    );

    const { targetEl, winObj } = createMockEventBus(true);
    const binding = tracker.attach(targetEl, winObj);
    expect(binding.mode).toBe('pointer');
    // Strictly zero touchstart/touchend listeners attached when PointerEvent is supported
    expect(targetEl.hasListener('pointerdown')).toBe(true);
    expect(targetEl.hasListener('pointerup')).toBe(true);
    expect(targetEl.hasListener('touchstart')).toBe(false);
    expect(targetEl.hasListener('touchend')).toBe(false);

    const simulateBrowserSingleTouchTap = (x, y, holdMs = 18, touchEndDelayMs = 32, pid = 1) => {
      targetEl.dispatch('pointerdown', { pointerId: pid, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y });
      nowMs += 0.2;
      targetEl.dispatch('touchstart', {
        touches: [{ identifier: pid, clientX: x, clientY: y }],
        changedTouches: [{ identifier: pid, clientX: x, clientY: y }]
      });
      nowMs += holdMs;
      targetEl.dispatch('pointerup', { pointerId: pid, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y });
      nowMs += touchEndDelayMs;
      targetEl.dispatch('touchend', {
        touches: [],
        changedTouches: [{ identifier: pid, clientX: x, clientY: y }]
      });
    };

    // 1. Single touch tap (including real browser dual pointerup + 32ms touchend sequence) -> 0 callbacks
    simulateBrowserSingleTouchTap(195, 380, 12, 32, 1);
    expect(fired.length).toBe(0);
    expect(tracker.getState().lastTapTs).toBeGreaterThan(0);

    // Wait beyond double-tap window (450ms) and verify another isolated single tap also fires 0 callbacks
    nowMs += 450;
    simulateBrowserSingleTouchTap(16, 16, 15, 32, 2);
    expect(fired.length).toBe(0);

    // 2. Gentle 13px single-finger touch drag (dx=+12, dy=+5 -> hypot=13px > 10px) right after a tap:
    //    must trigger 0 callbacks AND disarm lastTapTs so an immediate subsequent single tap also triggers 0 callbacks!
    nowMs += 50;
    targetEl.dispatch('pointerdown', { pointerId: 3, pointerType: 'touch', isPrimary: true, clientX: 200, clientY: 300 });
    nowMs += 25;
    targetEl.dispatch('pointermove', { pointerId: 3, pointerType: 'touch', isPrimary: true, clientX: 212, clientY: 305 });
    targetEl.dispatch('touchmove', {
      touches: [{ identifier: 3, clientX: 212, clientY: 305 }],
      changedTouches: [{ identifier: 3, clientX: 212, clientY: 305 }]
    });
    expect(tracker.getState().lastTapTs).toBe(0);
    expect(tracker.getState().gestureDisqualified).toBe(true);
    nowMs += 20;
    targetEl.dispatch('pointerup', { pointerId: 3, pointerType: 'touch', isPrimary: true, clientX: 212, clientY: 305 });
    nowMs += 30;
    targetEl.dispatch('touchend', {
      touches: [],
      changedTouches: [{ identifier: 3, clientX: 212, clientY: 305 }]
    });
    expect(fired.length).toBe(0);
    expect(tracker.getState().lastTapTs).toBe(0);

    // Subsequent single tap 60ms after drag release near (212, 305) must NOT pair with drag release -> 0 callbacks
    nowMs += 60;
    simulateBrowserSingleTouchTap(214, 306, 14, 32, 4);
    expect(fired.length).toBe(0);

    // 3. Two-finger multi-touch pinch/pan gesture -> 0 callbacks and disarms prior lastTapTs
    //    (Note: lastTapTs is currently armed by tap #4 above!)
    expect(tracker.getState().lastTapTs).toBeGreaterThan(0);
    nowMs += 45;
    targetEl.dispatch('pointerdown', { pointerId: 10, pointerType: 'touch', isPrimary: true, clientX: 180, clientY: 280 });
    nowMs += 10;
    targetEl.dispatch('pointerdown', { pointerId: 11, pointerType: 'touch', isPrimary: false, clientX: 240, clientY: 340 });
    expect(tracker.getState().lastTapTs).toBe(0);
    expect(tracker.getState().gestureDisqualified).toBe(true);
    nowMs += 30;
    // Secondary finger lifts outside canvasEl (handled by global window cleanup), primary finger lifts on canvasEl
    winObj.dispatchOnlyWindow('pointerup', { pointerId: 11, pointerType: 'touch', isPrimary: false, clientX: 260, clientY: 360 });
    nowMs += 12;
    targetEl.dispatch('pointerup', { pointerId: 10, pointerType: 'touch', isPrimary: true, clientX: 180, clientY: 280 });
    expect(fired.length).toBe(0);
    expect(tracker.getState().activePointerCount).toBe(0);
    expect(tracker.getState().lastTapTs).toBe(0);

    // Immediate single tap 55ms after pinch release -> 0 callbacks
    nowMs += 55;
    simulateBrowserSingleTouchTap(182, 281, 16, 30, 12);
    expect(fired.length).toBe(0);

    // 4. Long press (> 260ms, e.g. 350ms hold) -> 0 callbacks and disarms prior lastTapTs
    expect(tracker.getState().lastTapTs).toBeGreaterThan(0);
    nowMs += 60;
    targetEl.dispatch('pointerdown', { pointerId: 20, pointerType: 'touch', isPrimary: true, clientX: 183, clientY: 282 });
    nowMs += 350;
    targetEl.dispatch('pointerup', { pointerId: 20, pointerType: 'touch', isPrimary: true, clientX: 183, clientY: 282 });
    nowMs += 30;
    targetEl.dispatch('touchend', {
      touches: [],
      changedTouches: [{ identifier: 20, clientX: 183, clientY: 282 }]
    });
    expect(fired.length).toBe(0);
    expect(tracker.getState().lastTapTs).toBe(0);

    // Quick single tap 65ms after long-press release -> 0 callbacks (arms fresh tap 1)
    nowMs += 65;
    simulateBrowserSingleTouchTap(184, 282, 18, 28, 21);
    expect(fired.length).toBe(0);

    // 5. Two distinct valid single-finger touch taps (80ms apart, < 10px travel each, < 32px apart) -> fires ONCE!
    nowMs += 500; // reset out of prior tap window first
    // Tap 1 with 6px micro-jitter (< 10px allowed)
    targetEl.dispatch('pointerdown', { pointerId: 30, pointerType: 'touch', isPrimary: true, clientX: 150, clientY: 250 });
    nowMs += 22;
    targetEl.dispatch('pointerup', { pointerId: 30, pointerType: 'touch', isPrimary: true, clientX: 154, clientY: 253 });
    targetEl.dispatch('touchend', { touches: [], changedTouches: [{ identifier: 30, clientX: 154, clientY: 253 }] });
    expect(fired.length).toBe(0);

    // 80ms later: Tap 2 within 10px of Tap 1 (< 32px inter-tap threshold)
    nowMs += 80;
    targetEl.dispatch('pointerdown', { pointerId: 31, pointerType: 'touch', isPrimary: true, clientX: 158, clientY: 256 });
    nowMs += 20;
    targetEl.dispatch('pointerup', { pointerId: 31, pointerType: 'touch', isPrimary: true, clientX: 160, clientY: 258 });
    targetEl.dispatch('touchend', { touches: [], changedTouches: [{ identifier: 31, clientX: 160, clientY: 258 }] });
    expect(fired.length).toBe(1);
    expect(fired[0].x).toBe(160);
    expect(fired[0].y).toBe(258);
    expect(tracker.getState().lastTapTs).toBe(0);

    // A 3rd immediate tap 75ms later starts a fresh pair rather than firing again!
    nowMs += 75;
    simulateBrowserSingleTouchTap(161, 259, 18, 25, 32);
    expect(fired.length).toBe(1);
    expect(tracker.getState().lastTapTs).toBeGreaterThan(0);

    // A 4th immediate tap 75ms later completes the second distinct pair -> fires 2nd time
    nowMs += 75;
    simulateBrowserSingleTouchTap(162, 260, 18, 25, 33);
    expect(fired.length).toBe(2);

    // Verify far inter-tap distance (>= 32px) does not trigger double-tap
    nowMs += 500;
    simulateBrowserSingleTouchTap(100, 100, 15, 20, 40);
    nowMs += 80;
    simulateBrowserSingleTouchTap(145, 100, 15, 20, 41); // 45px apart >= 32px
    expect(fired.length).toBe(2);

    binding.detach();

    // 6. Legacy fallback when PointerEvent is absent (!('PointerEvent' in winObj))
    const fallbackFired = [];
    const fallbackTracker = createTouchDoubleTapTracker(
      (x, y) => fallbackFired.push({ x, y }),
      { now: () => nowMs }
    );
    const legacyBus = createMockEventBus(false);
    const legacyBinding = fallbackTracker.attach(legacyBus.targetEl, legacyBus.winObj);
    expect(legacyBinding.mode).toBe('touch');
    expect(legacyBus.targetEl.hasListener('pointerup')).toBe(false);
    expect(legacyBus.targetEl.hasListener('touchend')).toBe(true);

    // Single legacy touch tap -> 0 callbacks
    legacyBus.targetEl.dispatch('touchstart', { touches: [{ clientX: 90, clientY: 120 }] });
    nowMs += 20;
    legacyBus.targetEl.dispatch('touchend', { touches: [], changedTouches: [{ clientX: 90, clientY: 120 }] });
    expect(fallbackFired.length).toBe(0);

    // Second legacy touch tap 80ms later -> 1 callback
    nowMs += 80;
    legacyBus.targetEl.dispatch('touchstart', { touches: [{ clientX: 92, clientY: 122 }] });
    nowMs += 20;
    legacyBus.targetEl.dispatch('touchend', { touches: [], changedTouches: [{ clientX: 92, clientY: 122 }] });
    expect(fallbackFired.length).toBe(1);
    legacyBinding.detach();

    // 7. Compositor DOMHighResTimeStamp resilience under heavy main-thread WebGL render frame stalls:
    //    Tap 2 arriving 103ms after Tap 1 completion (e.timeStamp) but dequeued 433ms later still fires cleanly,
    //    whereas a slow single tap arriving >= 340ms after Tap 1 completion never misfires.
    const stallFired = [];
    let stallNow = 36246.4;
    const stallTracker = createTouchDoubleTapTracker(
      (x, y) => stallFired.push({ x, y }),
      { now: () => stallNow }
    );
    stallTracker.handlePointerDown({ pointerId: 6, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 555, timeStamp: 35570.1 });
    stallNow = 36246.6;
    stallTracker.handlePointerUp({ pointerId: 6, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 555, timeStamp: 35570.2 });
    expect(stallFired.length).toBe(0);

    // Tap 2 arrives 103ms after Tap 1 finished (timeStamp=36349.3..36349.9), dequeued after a 433ms SwiftShader frame (stallNow=36782.7)
    stallNow = 36782.6;
    stallTracker.handlePointerDown({ pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 555, timeStamp: 36349.3 });
    stallNow = 36782.7;
    stallTracker.handlePointerUp({ pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 555, timeStamp: 36349.9 });
    expect(stallFired.length).toBe(1);

    // Slow single taps 420ms apart in compositor time never misfire
    stallNow = 37250.0;
    stallTracker.handlePointerDown({ pointerId: 8, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 555, timeStamp: 37200.0 });
    stallNow = 37250.5;
    stallTracker.handlePointerUp({ pointerId: 8, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 555, timeStamp: 37200.4 });
    stallNow = 38100.0;
    stallTracker.handlePointerDown({ pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 555, timeStamp: 37680.0 });
    stallNow = 38100.5;
    stallTracker.handlePointerUp({ pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 555, timeStamp: 37680.4 });
    expect(stallFired.length).toBe(1);
  });

  test('Multi-Kit Part-Code Search: locates RX-93 (A1-7, A1(7), B12, G1-26), RX-78 (SB-13-1, SB-13(1)), and Kotobukiya (FA-CORE-1, FA-CORE(1)) while keeping exact runner codes clean', () => {
    // Pure runner code "A1" should stay a clean runner filter (not spam part rows)
    const pureRunner = searchPartsAcrossSteps('A1', RX93_CTX.wfSteps, RX93_CTX.runners, RX93_CTX.validExtraSet);
    expect(pureRunner.isPartQuery).toBe(false);
    expect(pureRunner.matchedParts.length).toBe(0);

    // Explicit separated part code "A1-7" and "A1(7)" resolve to Step 1-1
    const a17 = searchPartsAcrossSteps('A1-7', RX93_CTX.wfSteps, RX93_CTX.runners, RX93_CTX.validExtraSet);
    expect(a17.isPartQuery).toBe(true);
    expect(a17.matchedRunners.has('A1')).toBe(true);
    expect(a17.matchedParts[0].key).toBe('A1-7');
    expect(a17.matchedParts[0].steps.some((s) => s.step === '1-1')).toBe(true);

    const a17Paren = searchPartsAcrossSteps('A1(7)', RX93_CTX.wfSteps, RX93_CTX.runners, RX93_CTX.validExtraSet);
    expect(a17Paren.isPartQuery).toBe(true);
    expect(a17Paren.matchedParts[0].key).toBe('A1-7');

    // Compact code "B12" resolves runner B* matches with exact steps
    const b12 = searchPartsAcrossSteps('B12', RX93_CTX.wfSteps, RX93_CTX.runners, RX93_CTX.validExtraSet);
    expect(b12.isPartQuery).toBe(true);
    expect(b12.matchedRunners.size).toBeGreaterThan(0);
    for (const r of b12.matchedRunners) {
      expect(r.startsWith('B')).toBe(true);
    }
    expect(b12.matchedParts.every((p) => p.steps.length > 0)).toBe(true);

    // V-Fin horn "G1-26" resolves cleanly to Step 1-3
    const g126 = searchPartsAcrossSteps('G1-26', RX93_CTX.wfSteps, RX93_CTX.runners, RX93_CTX.validExtraSet);
    expect(g126.isPartQuery).toBe(true);
    expect(g126.matchedParts[0].key).toBe('G1-26');
    expect(g126.matchedParts[0].steps.some((s) => s.step === '1-3')).toBe(true);

    // Non-RX-93 multi-brand runner & part codes (hyphenated & parenthesized)
    const pureSb13 = searchPartsAcrossSteps('SB-13', RX78_CTX.wfSteps, RX78_CTX.runners, RX78_CTX.validExtraSet);
    expect(pureSb13.isPartQuery).toBe(false);
    expect(pureSb13.matchedParts.length).toBe(0);

    const sb13Part = searchPartsAcrossSteps('SB-13-1', RX78_CTX.wfSteps, RX78_CTX.runners, RX78_CTX.validExtraSet);
    expect(sb13Part.isPartQuery).toBe(true);
    expect(sb13Part.matchedRunners.has('SB-13')).toBe(true);
    expect(sb13Part.matchedParts[0].key).toBe('SB-13-1');
    expect(sb13Part.matchedParts[0].steps.some((s) => s.step === '7-3')).toBe(true);

    const sb13Paren = searchPartsAcrossSteps('SB-13(1)', RX78_CTX.wfSteps, RX78_CTX.runners, RX78_CTX.validExtraSet);
    expect(sb13Paren.isPartQuery).toBe(true);
    expect(sb13Paren.matchedParts[0].key).toBe('SB-13-1');

    const pureFaCore = searchPartsAcrossSteps('FA-CORE', KOTO_CTX.wfSteps, KOTO_CTX.runners, KOTO_CTX.validExtraSet);
    expect(pureFaCore.isPartQuery).toBe(false);
    expect(pureFaCore.matchedParts.length).toBe(0);

    const faCorePart = searchPartsAcrossSteps('FA-CORE-1', KOTO_CTX.wfSteps, KOTO_CTX.runners, KOTO_CTX.validExtraSet);
    expect(faCorePart.isPartQuery).toBe(true);
    expect(faCorePart.matchedRunners.has('FA-CORE')).toBe(true);
    expect(faCorePart.matchedParts[0].key).toBe('FA-CORE-1');

    const faCoreParen = searchPartsAcrossSteps('FA-CORE(1)', KOTO_CTX.wfSteps, KOTO_CTX.runners, KOTO_CTX.validExtraSet);
    expect(faCoreParen.isPartQuery).toBe(true);
    expect(faCoreParen.matchedParts[0].key).toBe('FA-CORE-1');
  });

  test('Security Regression (C2-1): searchPartsAcrossSteps enforces < 50ms ReDoS SLA without breaking valid spaced/parenthesized multi-brand queries', () => {
    // Static check: zero overlapping \s*[...\s...] +\s* catastrophic backtracking regexes in src/client.js
    const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/client.js'), 'utf8');
    expect(clientSrc).not.toMatch(/\\s\*\[[^\]]*\\s[^\]]*\]\+\\s\*/);

    // Runtime < 50ms SLA against all Challenger 2 cubic ReDoS vectors
    const redosPayloads = [
      { label: 'A1+1200sp+!', query: 'A1' + ' '.repeat(1200) + '!', ctx: RX93_CTX },
      { label: 'ZZ+1200sp+!', query: 'ZZ' + ' '.repeat(1200) + '!', ctx: RX93_CTX },
      { label: 'A1+5000sp+!', query: 'A1' + ' '.repeat(5000) + '!', ctx: RX93_CTX },
      { label: 'SB-13+1200sp+!', query: 'SB-13' + ' '.repeat(1200) + '!', ctx: RX78_CTX },
      { label: 'A1+50sp+!', query: 'A1' + ' '.repeat(50) + '!', ctx: RX93_CTX },
      { label: '20k-A-1', query: 'A'.repeat(20000) + '-1', ctx: RX93_CTX },
      { label: '20k-dashes', query: '----'.repeat(5000), ctx: RX93_CTX }
    ];

    for (const { query, ctx } of redosPayloads) {
      const t0 = performance.now();
      const res = searchPartsAcrossSteps(query, ctx.wfSteps, ctx.runners, ctx.validExtraSet);
      const elapsedMs = performance.now() - t0;
      expect(elapsedMs).toBeLessThan(50);
      expect(res.isPartQuery).toBe(false);
      expect(res.matchedParts).toEqual([]);
      expect(res.matchedRunners.size).toBe(0);
    }

    // Valid spaced & parenthesized queries must keep resolving cleanly after linear-time regex fix
    for (const [q, ctx, expectedKey] of [
      ['A1 7', RX93_CTX, 'A1-7'],
      ['A1 - 7', RX93_CTX, 'A1-7'],
      ['SB-13 1', RX78_CTX, 'SB-13-1'],
      ['FA-CORE (1)', KOTO_CTX, 'FA-CORE-1']
    ]) {
      const res = searchPartsAcrossSteps(q, ctx.wfSteps, ctx.runners, ctx.validExtraSet);
      expect(res.isPartQuery).toBe(true);
      expect(res.matchedParts[0]?.key).toBe(expectedKey);
    }
  });

  test('Security Regression (C2-2, C2-3, C2-4, C2-5): prototype pollution, SVG zoom-pill XSS, CSS style injection, and encoded cover traversal are blocked', () => {
    // ------------------------------------------------------------------
    // C2-2: Prototype-pollution & global Object / toString mutation guard
    // ------------------------------------------------------------------
    const hostileRunners = JSON.parse(
      '{"constructor":{"name":"EvilCtor","color":"#112233"},"toString":{"name":"EvilToStr","color":"#445566"},"__proto__":{"name":"EvilProto","color":"#778899"},"prototype":{"name":"EvilProto2","color":"#123456"},"A1":{"name":"Safe A1","color":"#AABBCC"},"B1":{"name":"Missing Color"}}'
    );
    const hostileKit = {
      id: 'hostile-proto-test',
      runners: hostileRunners,
      accessories: [
        { code: 'BASE_OK', name: 'Safe Base', color: '#112233; background-image:url(https://evil.example/a.png)', pieceCount: 1 }
      ],
      sections: [
        {
          id: 1,
          name: 'Hostile',
          steps: [
            {
              step: '1-1',
              parts: [
                ['constructor', '1', 1],
                ['toString', '1', 1],
                ['__proto__', '1', 1],
                ['A1', '1', 2]
              ]
            }
          ]
        }
      ],
      stepWorkflow: {
        steps: [
          {
            step: '1-1',
            seq: 1,
            secId: 1,
            era: 1,
            title: 'Step 1',
            totalPcs: 5,
            retireRunners: ['constructor', '__proto__', 'A1'],
            runnersBreakdown: [
              { runner: 'constructor', parts: [{ num: '1', qty: 1 }] },
              { runner: 'toString', parts: [{ num: '1', qty: 1 }] },
              { runner: '__proto__', parts: [{ num: '1', qty: 1 }] },
              { runner: 'A1', parts: [{ num: '1', qty: 2 }] }
            ]
          }
        ]
      },
      stationWorkflow: {
        stations: [
          {
            id: 'STN_POLLUTE_TEST',
            stationNumber: 1,
            title: 'Hostile Station',
            phase: 1,
            runnerCutList: [
              { runner: 'constructor', source: 'pick', isRetire: false, cuts: [{ num: '1', qty: 1, step: '1-1' }] },
              { runner: 'toString', source: 'pick', isRetire: false, cuts: [{ num: '1', qty: 1, step: '1-1' }] }
            ]
          }
        ]
      }
    };

    try {
      const cards = buildKitRunnerCardsCatalog(hostileKit, {});
      expect(Object.prototype.hasOwnProperty.call(Object, 'Mục 1 (1-1)')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(Object, 'STN_POLLUTE_TEST')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(Object.prototype.toString, 'Mục 1 (1-1)')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'Mục 1 (1-1)')).toBe(false);
      expect(cards.some((c) => c.code === '__proto__' || c.code === 'constructor' || c.code === 'prototype')).toBe(false);
      for (const card of cards) {
        expect(typeof card.color).toBe('string');
        expect(card.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
      expect(cards.find((c) => c.code === 'A1')?.color).toBe('#AABBCC');
      expect(cards.find((c) => c.code === 'B1')?.color).toBe('#CBD5E1');
      // C2-4 accessory CSS injection sanitized to safe hex
      expect(cards.find((c) => c.code === 'BASE_OK')?.color).toBe('#64748B');

      // renderStep2DPartTrayHTML with prototype keys & plain {} runnersMeta never leaks Object / toString
      const protoTrayHtml = renderStep2DPartTrayHTML(
        {
          step: '1-1',
          totalPcs: 3,
          runnersBreakdown: [
            { runner: 'constructor', parts: [{ num: '1', qty: 1 }] },
            { runner: 'toString', parts: [{ num: '2', qty: 1 }] },
            { runner: '__proto__', parts: [{ num: '3', qty: 1 }] }
          ]
        },
        { step: '1-1' },
        {}
      );
      expect(protoTrayHtml).not.toContain('native code');
      expect(protoTrayHtml).not.toContain('function ');
      const protoStyles = protoTrayHtml.match(/style="background:[^"]*"/g) || [];
      expect(protoStyles.length).toBeGreaterThan(0);
      for (const stAttr of protoStyles) {
        expect(stAttr).toMatch(/^style="background:#[0-9a-fA-F]{6}"$/);
      }
    } finally {
      delete Object['Mục 1 (1-1)'];
      delete Object['STN_POLLUTE_TEST'];
      delete Object.prototype.toString['Mục 1 (1-1)'];
      delete Object.prototype['Mục 1 (1-1)'];
    }

    // ------------------------------------------------------------------
    // C2-3: renderRunnerZoomPillHTML SVG / HTML XSS allowlist guard
    // ------------------------------------------------------------------
    const expectedFallbackPill = `<span class="runner-zoom-pill" aria-hidden="true">${DEFAULT_ZOOM_ICON_SVG}</span>`;
    const hostileZoomPayloads = [
      '<svg onload="window.__XSS=1"><script>window.__XSS=2</script></svg>',
      '<svg></svg><img src=x onerror="window.__XSS=3">',
      '<svg><foreignObject><body onload="window.__XSS=4"></body></foreignObject></svg>',
      '<svg class="ic ic-sm" aria-hidden="true"><use href="javascript:alert(1)"/></svg>',
      '<svg class="ic ic-sm" aria-hidden="true"><use href="https://evil.example/x.svg#ic-zoom"/></svg>',
      '',
      null,
      undefined
    ];
    for (const payload of hostileZoomPayloads) {
      const rendered = renderRunnerZoomPillHTML(payload);
      expect(rendered).toBe(expectedFallbackPill);
      expect(rendered).not.toContain('<script');
      expect(rendered).not.toContain('onload');
      expect(rendered).not.toContain('onerror');
      expect(rendered).not.toContain('<img');
      expect(rendered).not.toContain('foreignObject');
      expect(rendered).not.toContain('javascript:');
    }
    const validZoomSvg = '<svg class="ic ic-sm" aria-hidden="true"><use href="#ic-zoom"/></svg>';
    expect(renderRunnerZoomPillHTML(validZoomSvg)).toBe(
      `<span class="runner-zoom-pill" aria-hidden="true">${validZoomSvg}</span>`
    );
    const validSearchSvg = '<svg class="ic ic-md" aria-hidden="true"><use href="#ic-search"/></svg>';
    expect(renderRunnerZoomPillHTML(validSearchSvg)).toBe(
      `<span class="runner-zoom-pill" aria-hidden="true">${validSearchSvg}</span>`
    );

    // ------------------------------------------------------------------
    // C2-4: CSS style injection blocked in renderStep2DPartTrayHTML & all style="background" sites
    // ------------------------------------------------------------------
    const cssInjectTray = renderStep2DPartTrayHTML(
      {
        step: '1-1',
        totalPcs: 3,
        runnersBreakdown: [
          {
            runner: 'A1',
            color: '#fff; position:fixed; inset:0; background-image:url(https://evil.example/leak)',
            parts: [{ num: '1', qty: 1 }]
          },
          {
            runner: 'B1',
            parts: [{ num: '2', qty: 1 }]
          },
          {
            runner: 'C1',
            color: '#E5482B',
            parts: [{ num: '3', qty: 1 }]
          }
        ]
      },
      { step: '1-1' },
      {
        B1: { color: '#123456; background-image:url(https://evil.example/meta.png)' }
      }
    );
    expect(cssInjectTray).not.toContain('position:fixed');
    expect(cssInjectTray).not.toContain('background-image');
    expect(cssInjectTray).not.toContain('url(');
    expect(cssInjectTray).not.toContain('evil.example');
    const trayStyleAttrs = cssInjectTray.match(/style="background:[^"]*"/g) || [];
    expect(trayStyleAttrs.length).toBe(3);
    expect(trayStyleAttrs[0]).toBe('style="background:#94A3B8"');
    expect(trayStyleAttrs[1]).toBe('style="background:#94A3B8"');
    expect(trayStyleAttrs[2]).toBe('style="background:#E5482B"');

    // sanitizeHexColor strict contract
    expect(sanitizeHexColor('#E5482B')).toBe('#E5482B');
    expect(sanitizeHexColor('  #16a34a  ')).toBe('#16a34a');
    expect(sanitizeHexColor('#fff; position:fixed; inset:0', '#94A3B8')).toBe('#94A3B8');
    expect(sanitizeHexColor('#123456; background-image:url(x)', '#94A3B8')).toBe('#94A3B8');
    expect(sanitizeHexColor(Object, '#94A3B8')).toBe('#94A3B8');
    expect(sanitizeHexColor('', '#94A3B8')).toBe('#94A3B8');

    // Static audit: zero raw escapeHtml(...) interpolations inside style="background..." across frontend modules
    for (const relPath of ['src/client.js', 'src/ui/docsRunnersEnhancements.js', 'src/ui/hangarCatalog.js']) {
      const src = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
      expect(src).not.toMatch(/style="background(?:-color)?:\s*\$\{\s*escapeHtml\(/);
      expect(src).toContain('sanitizeHexColor(');
    }

    // ------------------------------------------------------------------
    // C2-5: isSafeCoverUrl rejects encoded traversal, spaces, and query/fragment
    // ------------------------------------------------------------------
    for (const safeUrl of [
      '/manuals/cover.webp',
      '/kits/rx93-nu-verka/cover.png',
      '/assets/mecha_01.jpg',
      '/assets/kit-2.jpeg',
      '/assets/thumb.svg',
      '/assets/hero.avif'
    ]) {
      expect(isSafeCoverUrl(safeUrl)).toBe(true);
    }
    for (const unsafeUrl of [
      '/manuals/%2e%2e/secret.png',
      '/manuals/%2E%2E/secret.png',
      '/manuals/%2e%2e%2fsecret.png',
      '/manuals/a b.png',
      '/manuals/a?x=1.png',
      '/manuals/cover.webp?v=1',
      '/manuals/cover.webp#hash',
      '/manuals/../../secret.png',
      '../../secret.png',
      '//evil.com/x.png',
      'https://evil.com/a.png',
      'javascript:alert(1)//.png',
      'data:image/png;base64,AAAA.png',
      '',
      null,
      undefined
    ]) {
      expect(isSafeCoverUrl(unsafeUrl)).toBe(false);
    }

    const encodedCoverCard = renderHangarCardInnerHTML(
      { ...CATALOG_INDEX.kits[1], cover: '/manuals/%2e%2e/secret.png' },
      { done: 0, total: 24, percent: 0 }
    );
    expect(encodedCoverCard).toContain('hangar-blueprint-svg');
    expect(encodedCoverCard).not.toContain('%2e%2e');

    // buildKitRuntimeContext strips hostile manualPages[].url from manualUrlMap
    const hostileManualCtx = buildKitRuntimeContext({
      ...RX78_KIT,
      manualBasePath: '/manuals',
      capabilities: { ...RX78_KIT.capabilities, hasManualScans: true },
      manualPages: [
        { key: 'cover', num: 1, title: 'Safe Cover', url: '/manuals/cover.webp' },
        { key: 'evil1', num: 2, title: 'Traversal', url: '/manuals/%2e%2e/secret.png' },
        { key: 'evil2', num: 3, title: 'External', url: 'https://evil.example/x.png' },
        { key: 'constructor', num: 4, title: 'Proto Key', url: '/manuals/cover.webp' }
      ]
    });
    expect(hostileManualCtx.manualUrlMap.cover).toBe('/manuals/cover.webp');
    expect(hostileManualCtx.manualUrlMap.evil1).toBeUndefined();
    expect(hostileManualCtx.manualUrlMap.evil2).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(hostileManualCtx.manualUrlMap, 'constructor')).toBe(false);
  });

  test('CSS/HTML/Lifecycle Regressions (BUG-1, BUG-2, BUG-3, BUG-4, BUG-5, C1-1, C1-2): specificity, WCAG AA contrast, accessible labels, responsive drawer/timeline, and kit-switch/WebGL guards', () => {
    const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
    const shellCss = fs.readFileSync(path.join(ROOT_DIR, 'public/styles/shell-3d.css'), 'utf8');
    const shellNoComments = shellCss.replace(/\/\*[\s\S]*?\*\//g, '');
    const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/client.js'), 'utf8');

    function extractMediaBlocks(cssText, headerRe) {
      const blocks = [];
      const globalRe = new RegExp(headerRe.source, headerRe.flags.includes('g') ? headerRe.flags : `${headerRe.flags}g`);
      let match;
      while ((match = globalRe.exec(cssText)) !== null) {
        const openIdx = cssText.indexOf('{', match.index);
        if (openIdx === -1) break;
        let depth = 0;
        let endIdx = -1;
        for (let i = openIdx; i < cssText.length; i++) {
          if (cssText[i] === '{') depth += 1;
          else if (cssText[i] === '}') {
            depth -= 1;
            if (depth === 0) {
              endIdx = i;
              break;
            }
          }
        }
        if (endIdx !== -1) {
          blocks.push(cssText.slice(openIdx + 1, endIdx));
          globalRe.lastIndex = endIdx + 1;
        }
      }
      return blocks.join('\n');
    }

    function extractFnBody(src, fnSig) {
      const idx = src.indexOf(fnSig);
      if (idx === -1) return '';
      let parenDepth = 0;
      let bodyStart = -1;
      for (let i = idx + fnSig.length - 1; i < src.length; i++) {
        if (src[i] === '(') parenDepth += 1;
        else if (src[i] === ')') {
          parenDepth -= 1;
          if (parenDepth === 0) {
            bodyStart = src.indexOf('{', i);
            break;
          }
        }
      }
      if (bodyStart === -1) return '';
      let depth = 0;
      for (let i = bodyStart; i < src.length; i++) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') {
          depth -= 1;
          if (depth === 0) return src.slice(bodyStart, i + 1);
        }
      }
      return '';
    }

    // BUG-1: .studio-popover.kit-switcher-popover specificity beats later .studio-popover rule
    const kitSwitchMatch = shellNoComments.match(/\.studio-popover\.kit-switcher-popover\s*\{([^}]*)\}/);
    expect(kitSwitchMatch).not.toBeNull();
    expect(kitSwitchMatch[1]).toMatch(/position\s*:\s*fixed\b/);
    expect(kitSwitchMatch[1]).toMatch(/top\s*:\s*56px\b/);
    expect(kitSwitchMatch[1]).toMatch(/right\s*:\s*auto\b/);
    expect(kitSwitchMatch[1]).toMatch(/transform-origin\s*:\s*top\s+left\b/);
    expect(kitSwitchMatch[1]).toMatch(/z-index\s*:\s*100\b/);

    // BUG-3: .dz-pill-btn.is-active uses WCAG AA var(--ok-cta) (#15803D, 5.02:1) instead of var(--ok) (#16A34A, 3.30:1)
    const dzActiveMatch = shellNoComments.match(/\.dz-pill-btn\.is-active\s*\{([^}]*)\}/);
    expect(dzActiveMatch).not.toBeNull();
    expect(dzActiveMatch[1]).toMatch(/background(?:-color)?\s*:\s*var\(--ok-cta\)/);
    expect(dzActiveMatch[1]).toMatch(/border-color\s*:\s*var\(--ok-cta\)/);
    expect(dzActiveMatch[1]).not.toMatch(/background(?:-color)?\s*:\s*var\(--ok\)\s*;/);

    // BUG-5: #builderNotesInput and #runnerSearchInput expose accessible aria-label attributes
    const notesTag = html.match(/<textarea\b[^>]*\bid="builderNotesInput"[^>]*>/i);
    expect(notesTag).not.toBeNull();
    expect(notesTag[0]).toMatch(/\baria-label="[^"]+"/i);

    const runnerSearchTag = html.match(/<input\b[^>]*\bid="runnerSearchInput"[^>]*>/i);
    expect(runnerSearchTag).not.toBeNull();
    expect(runnerSearchTag[0]).toMatch(/\baria-label="[^"]+"/i);
    expect(runnerSearchTag[0]).toMatch(/\bautocomplete="off"/i);
    expect(runnerSearchTag[0]).toMatch(/\bspellcheck="false"/i);

    // C1-1: @media (min-width: 1025px) and (max-width: 1359px) wraps .studio-timeline-bar when Steps Drawer is open
    const midDesktopBlock = extractMediaBlocks(
      shellNoComments,
      /@media\s*\(\s*min-width\s*:\s*1025px\s*\)\s*and\s*\(\s*max-width\s*:\s*1359px\s*\)/i
    );
    expect(midDesktopBlock.length).toBeGreaterThan(0);
    const drawerTimelineMatch = midDesktopBlock.match(
      /\.studio-grid\.has-steps-drawer\s+\.studio-timeline-bar\s*\{([^}]*)\}/
    );
    expect(drawerTimelineMatch).not.toBeNull();
    expect(drawerTimelineMatch[1]).toMatch(/flex-wrap\s*:\s*wrap\b/);
    expect(drawerTimelineMatch[1]).toMatch(/height\s*:\s*auto\b/);

    // C1-2: @media (max-width: 1024px) .steps-drawer.is-open preserves width: min(340px, 92vw) at (0,2,0) specificity
    const mobile1024Block = extractMediaBlocks(shellNoComments, /@media\s*\(\s*max-width\s*:\s*1024px\s*\)/i);
    expect(mobile1024Block.length).toBeGreaterThan(0);
    const mobileDrawerOpenMatch = mobile1024Block.match(/\.steps-drawer\.is-open[^{]*\{([^}]*)\}/);
    expect(mobileDrawerOpenMatch).not.toBeNull();
    expect(mobileDrawerOpenMatch[1]).toMatch(/width\s*:\s*min\(\s*340px\s*,\s*92vw\s*\)/);

    // BUG-2: Kit-switch disconnects 2D observers, guards unbuilt 2D refresh/checkbox sync, and drops duplicate rebuild
    const fnRefreshDecal = extractFnBody(clientSrc, 'function refreshAllHydrated2DSheetsForDecalMode(');
    const fnSyncChk = extractFnBody(clientSrc, 'function syncCheckboxStateAcross2DPDF(');
    const fnEnterKit = extractFnBody(clientSrc, 'async function enterWorkshopForKit(');
    expect(fnRefreshDecal).toContain('state.pdf2dBuilt');
    expect(fnSyncChk).toContain('state.pdf2dBuilt');
    expect(fnEnterKit).toContain('disconnect2DObservers()');
    expect(fnEnterKit).not.toContain('buildContinuous2DPDF(true)');

    // BUG-4: #btnRetryWebGL checks webglReady after rebuild3DModelForActiveKit() before hiding error overlay
    const retryIdx = clientSrc.indexOf("getElementById('btnRetryWebGL')");
    expect(retryIdx).toBeGreaterThan(-1);
    const retrySlice = clientSrc.slice(retryIdx, retryIdx + 1200);
    expect(retrySlice).toMatch(/rebuild3DModelForActiveKit\(\);[\s\S]{0,200}webglReady[\s\S]{0,400}hideWebGLStatus\(\)/);

    // C1-R1: .phase-hint reserves 316px against #camPresetsDock and stacks at bottom: 52px for open-drawer 1025..1359px viewports
    const phaseHintMatch = shellNoComments.match(/(?:^|\})\s*\.phase-hint\s*\{([^}]*)\}/);
    expect(phaseHintMatch).not.toBeNull();
    expect(phaseHintMatch[1]).toMatch(/max-width\s*:\s*min\(\s*340px\s*,\s*calc\(\s*100%\s*-\s*316px\s*\)\s*\)/);

    const midDrawerPhaseMatch = midDesktopBlock.match(
      /\.studio-grid\.has-steps-drawer\s+\.phase-hint\s*\{([^}]*)\}/
    );
    expect(midDrawerPhaseMatch).not.toBeNull();
    expect(midDrawerPhaseMatch[1]).toMatch(/bottom\s*:\s*52px\b/);
    expect(midDrawerPhaseMatch[1]).toMatch(/max-width\s*:\s*calc\(\s*100%\s*-\s*20px\s*\)/);

    const fnUpdateLabels = extractFnBody(clientSrc, 'function updateFloatingLabels(');
    expect(fnUpdateLabels).toContain('animPhaseHint');
    expect(fnUpdateLabels).toContain('vpRect.bottom - phRect.top');
    expect(fnUpdateLabels).toContain('rightMaxY = Math.min(rightMaxY, phSafeMaxY)');

    // C1-R2: Instant .mobile-drawer-backdrop.is-open visibility (0s) + syncResponsiveDrawers() inside handleResize()
    const backdropBaseMatch = shellNoComments.match(/\.mobile-drawer-backdrop\s*\{([^}]*)\}/);
    expect(backdropBaseMatch).not.toBeNull();
    expect(backdropBaseMatch[1]).toMatch(/visibility\s+0s\s+linear\s+180ms\b/);

    const backdropOpenMatch = shellNoComments.match(/\.mobile-drawer-backdrop\.is-open\s*\{([^}]*)\}/);
    expect(backdropOpenMatch).not.toBeNull();
    expect(backdropOpenMatch[1]).toMatch(/transition\s*:[^;]*visibility\s+0s\b/);

    const fnHandleResize = extractFnBody(clientSrc, 'function handleResize(');
    expect(fnHandleResize).toContain('syncResponsiveDrawers()');

    const fnSyncResponsive = extractFnBody(clientSrc, 'function syncResponsiveDrawers(');
    expect(fnSyncResponsive).toContain('window.innerWidth <= 1024');
    expect(fnSyncResponsive).toContain('has-steps-drawer');
    expect(fnSyncResponsive).toContain('is-drawer-open');
    expect(fnSyncResponsive).toContain('elMobileBackdrop');

    const fnCloseMobileDrawers = extractFnBody(clientSrc, 'function closeMobileDrawers(');
    expect(fnCloseMobileDrawers).toContain('setStepsDrawerOpen(false)');
    expect(fnCloseMobileDrawers).toContain('has-steps-drawer');
  });

  test('WebGL Probe Cache, Workshop Boot & Reduced-Motion Regressions (CHAL2-BUG-01, R6-M5): zero cache poisoning, guarded hideWebGLStatus, and reduced-motion delay zeroing without breaking normal popover transitions', () => {
    const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/client.js'), 'utf8');
    const motionCss = fs.readFileSync(path.join(ROOT_DIR, 'public/styles/motion.css'), 'utf8');

    function stripJsComments(src) {
      return src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|\s)\/\/[^\n]*/g, '$1');
    }

    function extractFnBody(src, fnSig) {
      const idx = src.indexOf(fnSig);
      if (idx === -1) return '';
      let parenDepth = 0;
      let bodyStart = -1;
      for (let i = idx + fnSig.length - 1; i < src.length; i++) {
        if (src[i] === '(') parenDepth += 1;
        else if (src[i] === ')') {
          parenDepth -= 1;
          if (parenDepth === 0) {
            bodyStart = src.indexOf('{', i);
            break;
          }
        }
      }
      if (bodyStart === -1) return '';
      let depth = 0;
      for (let i = bodyStart; i < src.length; i++) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') {
          depth -= 1;
          if (depth === 0) return src.slice(bodyStart, i + 1);
        }
      }
      return '';
    }

    function extractBracedBlock(src, headerRe) {
      const match = headerRe.exec(src);
      if (!match) return '';
      const openIdx = src.indexOf('{', match.index);
      if (openIdx === -1) return '';
      let depth = 0;
      for (let i = openIdx; i < src.length; i++) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') {
          depth -= 1;
          if (depth === 0) return src.slice(openIdx, i + 1);
        }
      }
      return '';
    }

    function extractIfGuards(src) {
      const guards = [];
      const ifRe = /\bif\s*\(/g;
      let match;
      while ((match = ifRe.exec(src)) !== null) {
        const parenStart = src.indexOf('(', match.index);
        if (parenStart === -1) break;
        let parenDepth = 0;
        let parenEnd = -1;
        for (let i = parenStart; i < src.length; i++) {
          if (src[i] === '(') parenDepth += 1;
          else if (src[i] === ')') {
            parenDepth -= 1;
            if (parenDepth === 0) {
              parenEnd = i;
              break;
            }
          }
        }
        if (parenEnd === -1) break;
        const cond = src.slice(parenStart + 1, parenEnd);
        let j = parenEnd + 1;
        while (j < src.length && /\s/.test(src[j])) j += 1;
        let body = '';
        if (src[j] === '{') {
          let depth = 0;
          for (let k = j; k < src.length; k++) {
            if (src[k] === '{') depth += 1;
            else if (src[k] === '}') {
              depth -= 1;
              if (depth === 0) {
                body = src.slice(j, k + 1);
                break;
              }
            }
          }
        } else {
          const semi = src.indexOf(';', j);
          const nl = src.indexOf('\n', j);
          const endPos = semi !== -1 ? semi + 1 : (nl !== -1 ? nl : src.length);
          body = src.slice(j, endPos);
        }
        guards.push({ index: match.index, cond, body });
      }
      return guards;
    }

    function splitMediaBlocks(cssText, headerRe) {
      const inside = [];
      const outsideParts = [];
      const globalRe = new RegExp(
        headerRe.source,
        headerRe.flags.includes('g') ? headerRe.flags : `${headerRe.flags}g`
      );
      let lastEnd = 0;
      let match;
      while ((match = globalRe.exec(cssText)) !== null) {
        const openIdx = cssText.indexOf('{', match.index);
        if (openIdx === -1) break;
        let depth = 0;
        let endIdx = -1;
        for (let i = openIdx; i < cssText.length; i++) {
          if (cssText[i] === '{') depth += 1;
          else if (cssText[i] === '}') {
            depth -= 1;
            if (depth === 0) {
              endIdx = i;
              break;
            }
          }
        }
        if (endIdx !== -1) {
          outsideParts.push(cssText.slice(lastEnd, match.index));
          inside.push(cssText.slice(openIdx + 1, endIdx));
          lastEnd = endIdx + 1;
          globalRe.lastIndex = endIdx + 1;
        }
      }
      outsideParts.push(cssText.slice(lastEnd));
      return { inside: inside.join('\n'), outside: outsideParts.join('\n') };
    }

    // ------------------------------------------------------------------
    // 1. CHAL2-BUG-01: detectSoftwareWebGLRenderer() never poisons cache
    //    on !gl, context-lost, empty renderer, or catch; keeps 1x1 probe
    //    without WEBGL_lose_context.loseContext()
    // ------------------------------------------------------------------
    expect(clientSrc).toMatch(/\blet\s+cachedSoftwareGpuDetection\s*=\s*null\s*;/);

    const fnDetect = stripJsComments(extractFnBody(clientSrc, 'function detectSoftwareWebGLRenderer('));
    expect(fnDetect.length).toBeGreaterThan(80);
    expect(fnDetect).toMatch(
      /if\s*\(\s*cachedSoftwareGpuDetection\s*!==\s*null\s*\)\s*return\s+cachedSoftwareGpuDetection\s*;/
    );

    // Minimal 1x1 offscreen probe with zero synchronous WEBGL_lose_context teardown stall
    expect(fnDetect).toMatch(/\bprobe\.width\s*=\s*(?:probe\.height\s*=\s*)?1\b/);
    expect(fnDetect).toMatch(/\bprobe\.height\s*=\s*(?:probe\.width\s*=\s*)?1\b/);
    expect(fnDetect).toMatch(/alpha\s*:\s*false/);
    expect(fnDetect).toMatch(/depth\s*:\s*false/);
    expect(fnDetect).toMatch(/stencil\s*:\s*false/);
    expect(fnDetect).toMatch(/antialias\s*:\s*false/);
    expect(fnDetect).not.toContain('WEBGL_lose_context');
    expect(fnDetect).not.toContain('loseContext');
    expect(fnDetect).toMatch(/\/[^/]*swiftshader[^/]*\/i\.test\(/i);

    // Strictly ONE cache write (never boolean/null literal) after all failure/poisoning guards
    const cacheAssignMatches = fnDetect.match(/\bcachedSoftwareGpuDetection\s*=(?!=)/g) || [];
    expect(cacheAssignMatches.length).toBe(1);
    expect(fnDetect).not.toMatch(/\bcachedSoftwareGpuDetection\s*=\s*(?:false|true|null|undefined)\b/);

    const cacheWriteIdx = fnDetect.search(/\bcachedSoftwareGpuDetection\s*=(?!=)/);
    expect(cacheWriteIdx).toBeGreaterThan(-1);

    // catch block returns false without mutating cachedSoftwareGpuDetection
    const catchBlock = extractBracedBlock(fnDetect, /\bcatch\b(?:\s*\([^)]*\))?\s*\{/);
    expect(catchBlock.length).toBeGreaterThan(0);
    expect(catchBlock).not.toMatch(/\bcachedSoftwareGpuDetection\s*=(?!=)/);
    expect(catchBlock).toMatch(/\breturn\s+false\s*;/);

    // if (!gl) guard runs before cache write and never mutates cachedSoftwareGpuDetection
    const detectIfGuards = extractIfGuards(fnDetect);
    const noGlGuards = detectIfGuards.filter((g) => g.index < cacheWriteIdx && /!gl\b/.test(g.cond));
    expect(noGlGuards.length).toBeGreaterThan(0);
    for (const g of noGlGuards) {
      expect(g.body).not.toMatch(/\bcachedSoftwareGpuDetection\s*=(?!=)/);
      expect(g.body).toMatch(/\breturn\s+false\s*;/);
    }

    // Context-lost guard runs before cache write (supports early-return or positive wrapper)
    const hasContextLostGuard = detectIfGuards.some(
      (g) =>
        g.index < cacheWriteIdx &&
        ((/\bisContextLost\b/.test(g.cond) &&
          /\breturn\s+false\s*;/.test(g.body) &&
          !/\bcachedSoftwareGpuDetection\s*=(?!=)/.test(g.body)) ||
          (/!\s*\(?[^)]*\bisContextLost\b/.test(g.cond) &&
            /\bcachedSoftwareGpuDetection\s*=(?!=)/.test(g.body)))
    );
    expect(hasContextLostGuard).toBe(true);

    // Empty/blank renderer string guard runs before cache write (supports early-return or positive wrapper)
    const emptyRendererCondRe =
      /(?:!\s*(?:\w*renderer\w*|trimmed\w*)(?:\.trim\(\))?|\b(?:\w*renderer\w*|trimmed\w*)(?:\.trim\(\))?\.length\s*(?:===?|<=)\s*0|\b(?:\w*renderer\w*|trimmed\w*)(?:\.trim\(\))?\s*===?\s*['"]['"])/i;
    const positiveRendererCondRe = /\b(?:\w*renderer\w*|trimmed\w*)(?:\.trim\(\))?(?:\.length\s*>\s*0)?\b/i;
    const hasEmptyRendererGuard = detectIfGuards.some(
      (g) =>
        g.index < cacheWriteIdx &&
        ((emptyRendererCondRe.test(g.cond) &&
          /\breturn\s+false\s*;/.test(g.body) &&
          !/\bcachedSoftwareGpuDetection\s*=(?!=)/.test(g.body)) ||
          (positiveRendererCondRe.test(g.cond) &&
            !emptyRendererCondRe.test(g.cond) &&
            /\bcachedSoftwareGpuDetection\s*=(?!=)/.test(g.body)))
    );
    expect(hasEmptyRendererGuard).toBe(true);

    // ------------------------------------------------------------------
    // 2. R6-M5 Workshop Boot: enterWorkshopForKit() guards hideWebGLStatus()
    //    with if (webglReady) and drops duplicate synchronous render
    // ------------------------------------------------------------------
    const fnEnterKit = stripJsComments(extractFnBody(clientSrc, 'async function enterWorkshopForKit('));
    expect(fnEnterKit.length).toBeGreaterThan(200);
    const hideCallsInEnter = fnEnterKit.match(/\bhideWebGLStatus\s*\(/g) || [];
    expect(hideCallsInEnter.length).toBe(1);
    expect(fnEnterKit).toMatch(
      /switchMainTab\([^)]*\)\s*;[\s\S]{0,120}\bif\s*\(\s*webglReady(?:\s*&&\s*[^)]+)?\s*\)\s*(?:\{\s*)?hideWebGLStatus\(\s*\)\s*;?(?:\s*\})?/
    );
    expect(fnEnterKit).not.toContain('renderer.render(');
    expect(fnEnterKit).not.toContain('update3DSceneFrame(');

    // ------------------------------------------------------------------
    // 3. R6-M5 Reduced-Motion Safeguard: motion.css zeroes transition-delay
    //    and animation-delay inside prefers-reduced-motion: reduce while
    //    keeping normal-motion .studio-popover 180ms transitions intact
    // ------------------------------------------------------------------
    const motionNoComments = motionCss.replace(/\/\*[\s\S]*?\*\//g, '');
    const { inside: reducedMotionBlock, outside: normalMotionCss } = splitMediaBlocks(
      motionNoComments,
      /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i
    );
    expect(reducedMotionBlock.length).toBeGreaterThan(0);

    const reducedUniversalMatch = reducedMotionBlock.match(
      /\*\s*,\s*\*::before\s*,\s*\*::after\s*\{([^}]*)\}/
    );
    expect(reducedUniversalMatch).not.toBeNull();
    expect(reducedUniversalMatch[1]).toMatch(/\btransition-delay\s*:\s*0m?s\s*!important\s*;/i);
    expect(reducedUniversalMatch[1]).toMatch(/\banimation-delay\s*:\s*0m?s\s*!important\s*;/i);
    expect(reducedUniversalMatch[1]).toMatch(/\btransition-duration\s*:\s*0\.01ms\s*!important\s*;/i);
    expect(reducedUniversalMatch[1]).toMatch(/\banimation-duration\s*:\s*0\.01ms\s*!important\s*;/i);

    const popoverClosedMatch = normalMotionCss.match(
      /\.studio-popover\s*,\s*\.header-progress-popover\s*\{([^}]*)\}/
    );
    expect(popoverClosedMatch).not.toBeNull();
    expect(popoverClosedMatch[1]).toMatch(/opacity\s+160ms\b/);
    expect(popoverClosedMatch[1]).toMatch(/transform\s+180ms\b/);
    expect(popoverClosedMatch[1]).toMatch(/visibility\s+0s\s+linear\s+180ms\b/);

    const popoverOpenMatch = normalMotionCss.match(
      /\.studio-popover\.is-open\s*,\s*\.header-progress-popover\.is-open\s*\{([^}]*)\}/
    );
    expect(popoverOpenMatch).not.toBeNull();
    expect(popoverOpenMatch[1]).toMatch(/opacity\s+160ms\b/);
    expect(popoverOpenMatch[1]).toMatch(/transform\s+180ms\b/);
    expect(popoverOpenMatch[1]).toMatch(/visibility\s+0s\b/);
    expect(popoverOpenMatch[1]).not.toMatch(/visibility\s+0s\s+linear\s+180ms\b/);

    expect(normalMotionCss).not.toMatch(/\btransition-delay\s*:\s*0m?s\s*!important/i);
    expect(normalMotionCss).not.toMatch(/\banimation-delay\s*:\s*0m?s\s*!important/i);
  });

  test('Full Cinema Frame-0 Camera Snap & E2E fast_reset Overlay Settle Regressions (R6-M5 Tier 2): immediate framing on full-cinema start, smooth inter-step glide, and non-rAF-starvable overlay settle', () => {
    const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/client.js'), 'utf8');
    const conftestSrc = fs.readFileSync(path.join(ROOT_DIR, 'tests/e2e/conftest.py'), 'utf8');
    const helpersSrc = fs.readFileSync(path.join(ROOT_DIR, 'tests/e2e/helpers.py'), 'utf8');

    function stripJsCommentsLocal(src) {
      return src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|\s)\/\/[^\n]*/g, '$1');
    }

    function extractFnBodyLocal(src, fnSig) {
      const idx = src.indexOf(fnSig);
      if (idx === -1) return '';
      let parenDepth = 0;
      let bodyStart = -1;
      for (let i = idx + fnSig.length - 1; i < src.length; i++) {
        if (src[i] === '(') parenDepth += 1;
        else if (src[i] === ')') {
          parenDepth -= 1;
          if (parenDepth === 0) {
            bodyStart = src.indexOf('{', i);
            break;
          }
        }
      }
      if (bodyStart === -1) return '';
      let depth = 0;
      for (let i = bodyStart; i < src.length; i++) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') {
          depth -= 1;
          if (depth === 0) return src.slice(bodyStart, i + 1);
        }
      }
      return '';
    }

    function extractBracedBlockLocal(src, headerRe) {
      const match = headerRe.exec(src);
      if (!match) return '';
      const openIdx = src.indexOf('{', match.index);
      if (openIdx === -1) return '';
      let depth = 0;
      for (let i = openIdx; i < src.length; i++) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') {
          depth -= 1;
          if (depth === 0) return src.slice(openIdx, i + 1);
        }
      }
      return '';
    }

    // 1. startCinemaMode(): if (mode === 'full') snaps camera immediately after step 0 reset
    //    and before prepare3DForActiveItem() & renderStudioImmediate()
    const fnStartCinema = stripJsCommentsLocal(extractFnBodyLocal(clientSrc, 'function startCinemaMode('));
    expect(fnStartCinema.length).toBeGreaterThan(200);
    const fullBranch = extractBracedBlockLocal(fnStartCinema, /\bif\s*\(\s*mode\s*===\s*['"]full['"]\s*\)/);
    expect(fullBranch.length).toBeGreaterThan(50);

    const idxResetStep = fullBranch.indexOf('state.currentIndex = 0');
    const idxResetProg = fullBranch.indexOf('state.progress = 0.0');
    const idxImmediateSnap = fullBranch.indexOf('focusCameraForCurrentStep(true)');
    const idxPrepare3D = fullBranch.indexOf('prepare3DForActiveItem()');
    const idxRenderImmediate = fnStartCinema.indexOf('renderStudioImmediate()');
    const fullBranchPos = fnStartCinema.indexOf(fullBranch);

    expect(idxResetStep).toBeGreaterThan(-1);
    expect(idxResetProg).toBeGreaterThan(idxResetStep);
    expect(idxImmediateSnap).toBeGreaterThan(idxResetProg);
    expect(idxPrepare3D).toBeGreaterThan(idxImmediateSnap);
    expect(idxRenderImmediate).toBeGreaterThan(fullBranchPos + idxPrepare3D);
    expect(fullBranch).not.toContain('focusCameraForCurrentStep(false)');

    // 2. animate(): Full Cinema inter-step advance retains smooth focusCameraForCurrentStep(false)
    const fnAnimate = stripJsCommentsLocal(extractFnBodyLocal(clientSrc, 'function animate('));
    expect(fnAnimate.length).toBeGreaterThan(500);
    expect(fnAnimate).toMatch(
      /state\.currentIndex\s*\+=\s*1\s*;[\s\S]{0,160}state\.progress\s*=\s*0\.0\s*;[\s\S]{0,160}focusCameraForCurrentStep\(\s*false\s*\)/
    );

    // 3. stopCinemaMode(): clears state.cinemaMode = null before focusCameraForCurrentStep(false)
    const fnStopCinema = stripJsCommentsLocal(extractFnBodyLocal(clientSrc, 'function stopCinemaMode('));
    expect(fnStopCinema.length).toBeGreaterThan(200);
    const idxClearCinemaMode = fnStopCinema.indexOf('state.cinemaMode = null');
    const idxRestoreFocus = fnStopCinema.indexOf('focusCameraForCurrentStep(false)');
    expect(idxClearCinemaMode).toBeGreaterThan(-1);
    expect(idxRestoreFocus).toBeGreaterThan(idxClearCinemaMode);

    // 4. tests/e2e/conftest.py fast_reset(): synchronous overlaysSettled + polling=50 + timeout=15000,
    //    preserving all 5 overlay selectors and strict display/visibility predicate (never opacity)
    const fastResetStart = conftestSrc.indexOf('def fast_reset(');
    const fastResetEnd = conftestSrc.indexOf('\ndef _park_others(', fastResetStart);
    expect(fastResetStart).toBeGreaterThan(-1);
    expect(fastResetEnd).toBeGreaterThan(fastResetStart);
    const fastResetSrc = conftestSrc.slice(fastResetStart, fastResetEnd);

    expect(fastResetSrc).toContain('const overlaysSettled = Array.from(document.querySelectorAll(');
    expect(fastResetSrc).toContain('return { needsHardReload: false, overlaysSettled };');
    expect(fastResetSrc).toContain('elif not overlays_settled:');
    expect(fastResetSrc).toMatch(/p\.wait_for_function\([\s\S]*?polling=50,\s*timeout=15000,/);
    expect(fastResetSrc).not.toMatch(/timeout=5000\b/);

    for (const sel of [
      '#studioOptionsPopover',
      '#kitSwitcherPopover',
      '#headerProgressPopover',
      '#mobileDrawerBackdrop',
      '#pdf2dOutlineDrawer'
    ]) {
      expect(fastResetSrc).toContain(sel);
    }
    expect(fastResetSrc).toContain("if (cs.display === 'none' || cs.visibility === 'hidden') return true;");
    expect(fastResetSrc).toContain("if (el.id === 'pdf2dOutlineDrawer' && cs.position !== 'fixed') return true;");

    const waitBlockStart = fastResetSrc.indexOf('elif not overlays_settled:');
    const waitBlockSrc = fastResetSrc.slice(waitBlockStart);
    expect(waitBlockSrc).not.toMatch(/\bopacity\b/);

    // 5. tests/e2e/helpers.py _wait_overlay_fully_closed(): uses polling=50 with strict predicate intact
    const helperOverlayStart = helpersSrc.indexOf('def _wait_overlay_fully_closed(');
    const helperOverlayEnd = helpersSrc.indexOf('\ndef _needs_studio_options_popover(', helperOverlayStart);
    expect(helperOverlayStart).toBeGreaterThan(-1);
    expect(helperOverlayEnd).toBeGreaterThan(helperOverlayStart);
    const helperOverlaySrc = helpersSrc.slice(helperOverlayStart, helperOverlayEnd);
    expect(helperOverlaySrc).toContain('polling=50,');
    expect(helperOverlaySrc).toContain('timeout=timeout,');
    expect(helperOverlaySrc).toContain("if (cs.display === 'none' || cs.visibility === 'hidden') return true;");
    expect(helperOverlaySrc).not.toMatch(/\bopacity\b/);
  });

  test('Interactive Camera Transition camDt Decoupling & Spherical Clearance Regression (R6-M5 Tier 2 Defect #3): preserves dt<=0.06 physics/cinema, caps interactive camDt<=0.25, crosses Z=0 in 1 low-FPS frame without premature settle, and enforces safeTorsoXZ', () => {
    const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/client.js'), 'utf8');

    function stripJsCommentsLocal(src) {
      return src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|\s)\/\/[^\n]*/g, '$1');
    }

    function extractFnBodyLocal(src, fnSig) {
      const idx = src.indexOf(fnSig);
      if (idx === -1) return '';
      let parenDepth = 0;
      let bodyStart = -1;
      for (let i = idx + fnSig.length - 1; i < src.length; i++) {
        if (src[i] === '(') parenDepth += 1;
        else if (src[i] === ')') {
          parenDepth -= 1;
          if (parenDepth === 0) {
            bodyStart = src.indexOf('{', i);
            break;
          }
        }
      }
      if (bodyStart === -1) return '';
      let depth = 0;
      for (let i = bodyStart; i < src.length; i++) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') {
          depth -= 1;
          if (depth === 0) return src.slice(bodyStart, i + 1);
        }
      }
      return '';
    }

    function extractBracedBlockLocal(src, headerRe) {
      const match = headerRe.exec(src);
      if (!match) return '';
      const openIdx = src.indexOf('{', match.index);
      if (openIdx === -1) return '';
      let depth = 0;
      for (let i = openIdx; i < src.length; i++) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') {
          depth -= 1;
          if (depth === 0) return src.slice(openIdx, i + 1);
        }
      }
      return '';
    }

    // (a) Source-level contract in src/client.js
    const fnAnimate = stripJsCommentsLocal(extractFnBodyLocal(clientSrc, 'function animate('));
    expect(fnAnimate.length).toBeGreaterThan(500);

    // Playback physics dt remains strictly clamped to <= 0.06s from rawDt
    expect(fnAnimate).toMatch(
      /const\s+rawDt\s*=\s*Math\.max\(\s*0\.0005\s*,\s*\(\s*now\s*-\s*lastTime\s*\)\s*\/\s*1000\s*\)\s*;/
    );
    expect(fnAnimate).toMatch(/const\s+dt\s*=\s*Math\.min\(\s*0\.06\s*,\s*rawDt\s*\)\s*;/);
    expect(fnAnimate).toMatch(/state\.cinemaShowcaseTimer\s*-=\s*dt\b/);
    expect(fnAnimate).toMatch(/state\.cinemaHoldTimer\s*-=\s*dt\b/);
    expect(fnAnimate).toMatch(/state\.progress\s*\+=\s*dt\s*\*\s*baseRate\s*\*\s*state\.cinemaSpeed\b/);
    expect(fnAnimate).toMatch(/state\.progress\s*\+=\s*dt\s*\*\s*0\.19\s*\*\s*state\.cinemaSpeed\b/);
    expect(fnAnimate).toMatch(/state\.progress\s*\+=\s*dt\s*\*\s*0\.17\s*\*\s*state\.speed\b/);
    expect(fnAnimate).not.toMatch(
      /state\.(?:progress|cinemaShowcaseTimer|cinemaHoldTimer)\s*[+-]=\s*(?:rawDt|camDt)\b/
    );

    // Camera transition block computes bounded camDt (dt during full cinema, Math.min(<=0.25, rawDt) interactively)
    const camGoalBlock = extractBracedBlockLocal(
      fnAnimate,
      /\bif\s*\(\s*camGoal\.active\s*&&\s*camera\s*&&\s*controls\s*\)/
    );
    expect(camGoalBlock.length).toBeGreaterThan(150);
    expect(camGoalBlock).toMatch(/const\s+speed\s*=\s*state\.cinemaMode\s*===\s*['"]full['"]\s*\?\s*4\.6\s*:\s*9\.5\s*;/);

    const camDtMatch = camGoalBlock.match(
      /const\s+camDt\s*=\s*state\.cinemaMode\s*===\s*['"]full['"]\s*\?\s*dt\s*:\s*Math\.min\(\s*([0-9.]+)\s*,\s*rawDt\s*\)\s*;/
    );
    expect(camDtMatch).not.toBeNull();
    const camDtCap = Number.parseFloat(camDtMatch[1]);
    expect(Number.isFinite(camDtCap)).toBe(true);
    expect(camDtCap).toBeGreaterThanOrEqual(0.18);
    expect(camDtCap).toBeLessThanOrEqual(0.25);

    expect(camGoalBlock).toMatch(
      /advanceSphericalCameraStep\(\s*camera\.position\s*,\s*controls\.target\s*,\s*camGoal\.pos\s*,\s*camGoal\.target\s*,\s*camGoal\.startPos\s*,\s*camGoal\.orbitSign\s*,\s*camDt\s*,/
    );
    expect(camGoalBlock).toMatch(/if\s*\(\s*stepOut\.settled\s*\)\s*\{\s*camGoal\.active\s*=\s*false\s*;/);

    // Anti-shortcut contract: user drag cancellation and animated preset transitions remain intact
    const fnCancel = stripJsCommentsLocal(extractFnBodyLocal(clientSrc, 'function cancelCamGoalOnUserInput('));
    expect(fnCancel).toMatch(/camGoal\.active\s*=\s*false\s*;/);
    const fnPreset = stripJsCommentsLocal(extractFnBodyLocal(clientSrc, 'function applyCameraAnglePreset('));
    expect(fnPreset).toMatch(/startCameraTransition\(\s*controls\.target\.clone\(\)\s*,\s*nextPos\s*,\s*false\s*\)/);
    expect(fnPreset).not.toMatch(/startCameraTransition\([^)]*,\s*true\s*\)/);

    // (b) Executable mathematical behavior of exported advanceSphericalCameraStep across all 3 regimes

    // Regime 1 — 60 FPS hardware GPU (rawDt = 1/60 ≈ 0.0167 => camDt === dt)
    {
      const rawDt60 = 1 / 60;
      const dt60 = Math.min(0.06, rawDt60);
      const camDt60 = Math.min(camDtCap, rawDt60);
      expect(Math.abs(camDt60 - dt60)).toBeLessThan(1e-12);

      const startPos = new THREE.Vector3(0, 8.85, 3.19);
      const goalPos = new THREE.Vector3(0, 8.85, -3.09);
      const target = new THREE.Vector3(0, 8.32, 0.05);
      const safeTorsoXZ = Math.min(
        2.55,
        Math.min(Math.hypot(startPos.x, startPos.z), Math.hypot(goalPos.x, goalPos.z)) * 0.92
      );

      let curPos = startPos.clone();
      let curTarget = target.clone();
      let settledAt = -1;
      for (let i = 0; i < 120; i++) {
        const out = advanceSphericalCameraStep(curPos, curTarget, goalPos, target, startPos, 1, camDt60, { speed: 9.5 });
        if (i === 0) {
          expect(out.settled).toBe(false);
          expect(out.pos.z).toBeGreaterThan(2.0);
          expect(out.pos.z).toBeLessThan(startPos.z);
        }
        expect(Math.hypot(out.pos.x, out.pos.z)).toBeGreaterThanOrEqual(safeTorsoXZ - 1e-6);
        expect(out.pos.distanceTo(out.target)).toBeGreaterThan(1.0);
        curPos = out.pos;
        curTarget = out.target;
        if (out.settled) {
          settledAt = i + 1;
          break;
        }
      }
      expect(settledAt).toBeGreaterThan(10);
      expect(settledAt).toBeLessThanOrEqual(80);
      expect(curPos.z).toBeLessThan(-3.0);
      expect(curPos.distanceTo(goalPos)).toBeLessThan(0.020);
    }

    // Regime 2 — Low-FPS SwiftShader (rawDt = 0.18..0.25 + tab-pause 0.60/5.0 capped at camDtCap)
    // Verify BOTH RX-78 (r_xz≈3.14) and RX-93 (r_xz=9.0), Front->Back and Back->Front
    for (const kit of [
      {
        frontPos: new THREE.Vector3(0, 8.85, 3.19),
        backPos: new THREE.Vector3(0, 8.85, -3.09),
        target: new THREE.Vector3(0, 8.32, 0.05)
      },
      {
        frontPos: new THREE.Vector3(0, 6.80, 9.05),
        backPos: new THREE.Vector3(0, 6.80, -8.95),
        target: new THREE.Vector3(0, 6.80, 0.05)
      }
    ]) {
      const safeTorsoXZ = Math.min(
        2.55,
        Math.min(Math.hypot(kit.frontPos.x, kit.frontPos.z), Math.hypot(kit.backPos.x, kit.backPos.z)) * 0.92
      );

      // Reproduces why legacy dt=0.06 failed 1-frame 180-deg crossing (z stayed positive)
      const legacyStep = advanceSphericalCameraStep(
        kit.frontPos,
        kit.target,
        kit.backPos,
        kit.target,
        kit.frontPos,
        1,
        0.06,
        { speed: 9.5 }
      );
      expect(legacyStep.pos.z).toBeGreaterThan(0);

      for (const rawDt of [0.18, 0.20, 0.25, 0.60, 5.0]) {
        const camDt = Math.min(camDtCap, rawDt);
        // Front -> Back crosses z < 0 on step 1 while remaining !settled (drag-cancelable) with safeTorsoXZ intact
        const outFB = advanceSphericalCameraStep(
          kit.frontPos,
          kit.target,
          kit.backPos,
          kit.target,
          kit.frontPos,
          1,
          camDt,
          { speed: 9.5 }
        );
        expect(outFB.pos.z).toBeLessThan(0);
        expect(outFB.settled).toBe(false);
        expect(outFB.pos.distanceTo(kit.backPos)).toBeGreaterThan(0.5);
        expect(Math.hypot(outFB.pos.x, outFB.pos.z)).toBeGreaterThanOrEqual(safeTorsoXZ - 1e-6);
        expect(outFB.pos.distanceTo(outFB.target)).toBeGreaterThan(1.0);

        // Back -> Front crosses z > 0 on step 1 while remaining !settled with safeTorsoXZ intact
        const outBF = advanceSphericalCameraStep(
          kit.backPos,
          kit.target,
          kit.frontPos,
          kit.target,
          kit.backPos,
          -1,
          camDt,
          { speed: 9.5 }
        );
        expect(outBF.pos.z).toBeGreaterThan(0);
        expect(outBF.settled).toBe(false);
        expect(Math.hypot(outBF.pos.x, outBF.pos.z)).toBeGreaterThanOrEqual(safeTorsoXZ - 1e-6);
      }
    }

    // Active safeTorsoXZ spine-clearance enforcement on torso-grazing asymmetric orbit under low-FPS camDt
    {
      const startPos = new THREE.Vector3(0, 6.8, 3.2);
      const goalPos = new THREE.Vector3(0, 6.8, -3.2);
      const target = new THREE.Vector3(-2.4, 6.8, 0.0);
      const safeTorsoXZ = Math.min(
        2.55,
        Math.min(Math.hypot(startPos.x, startPos.z), Math.hypot(goalPos.x, goalPos.z)) * 0.92
      );
      for (const camDt of [0.18, 0.20, camDtCap]) {
        let curPos = startPos.clone();
        let curTarget = target.clone();
        let settled = false;
        for (let i = 0; i < 20; i++) {
          const out = advanceSphericalCameraStep(curPos, curTarget, goalPos, target, startPos, 1, camDt, { speed: 9.5 });
          expect(Number.isFinite(out.pos.x)).toBe(true);
          expect(Number.isFinite(out.pos.y)).toBe(true);
          expect(Number.isFinite(out.pos.z)).toBe(true);
          expect(Math.hypot(out.pos.x, out.pos.z)).toBeGreaterThanOrEqual(safeTorsoXZ - 1e-6);
          expect(out.pos.distanceTo(out.target)).toBeGreaterThan(1.0);
          curPos = out.pos;
          curTarget = out.target;
          if (out.settled) {
            settled = true;
            break;
          }
        }
        expect(settled).toBe(true);
        expect(curPos.distanceTo(goalPos)).toBeLessThan(0.020);
      }
    }

    // Regime 3 — Full Cinema Mode (state.cinemaMode === 'full': speed=4.6, camDt === dt = 0.06 even when rawDt=0.25)
    {
      const startPos = new THREE.Vector3(2.15, 8.88, 3.45);
      const startTarget = new THREE.Vector3(0, 8.32, 0.08);
      const goalPos = new THREE.Vector3(-5.60, 7.50, -8.20);
      const goalTarget = new THREE.Vector3(0, 7.10, -1.05);
      const cinemaDt = Math.min(0.06, 0.25);

      const outCinema = advanceSphericalCameraStep(
        startPos,
        startTarget,
        goalPos,
        goalTarget,
        startPos,
        1,
        cinemaDt,
        { speed: 4.6 }
      );
      const outUncapped = advanceSphericalCameraStep(
        startPos,
        startTarget,
        goalPos,
        goalTarget,
        startPos,
        1,
        0.25,
        { speed: 4.6 }
      );
      expect(outCinema.settled).toBe(false);
      expect(outCinema.pos.z).toBeGreaterThan(0);
      expect(outCinema.pos.distanceTo(startPos)).toBeLessThan(outUncapped.pos.distanceTo(startPos) * 0.5);

      let curPos = startPos.clone();
      let curTarget = startTarget.clone();
      let settledSteps = 0;
      for (let i = 0; i < 60; i++) {
        const out = advanceSphericalCameraStep(curPos, curTarget, goalPos, goalTarget, startPos, 1, cinemaDt, { speed: 4.6 });
        expect(out.pos.distanceTo(out.target)).toBeGreaterThan(1.0);
        curPos = out.pos;
        curTarget = out.target;
        settledSteps = i + 1;
        if (out.settled) break;
      }
      expect(settledSteps).toBeGreaterThanOrEqual(15);
      expect(curPos.distanceTo(goalPos)).toBeLessThan(0.020);
    }
  });

  test('Synchronous Steps Drawer Toggle Resize, Floating Label Repaint & Badge Reduced-Motion CSS Lock (R6-M5 Tier 4 Branch B): eliminates stale right-edge badge overlaps at 0 rAF frames and disables 0.01ms phantom transitions', () => {
    const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/client.js'), 'utf8');
    const shellCss = fs.readFileSync(path.join(ROOT_DIR, 'public/styles/shell-3d.css'), 'utf8');

    function stripJsCommentsLocal(src) {
      return src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|\s)\/\/[^\n]*/g, '$1');
    }

    function extractFnDeclLocal(src, fnSig) {
      const idx = src.indexOf(fnSig);
      if (idx === -1) return '';
      let parenDepth = 0;
      let bodyStart = -1;
      for (let i = idx + fnSig.length - 1; i < src.length; i++) {
        if (src[i] === '(') parenDepth += 1;
        else if (src[i] === ')') {
          parenDepth -= 1;
          if (parenDepth === 0) {
            bodyStart = src.indexOf('{', i);
            break;
          }
        }
      }
      if (bodyStart === -1) return '';
      let depth = 0;
      for (let i = bodyStart; i < src.length; i++) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') {
          depth -= 1;
          if (depth === 0) return src.slice(idx, i + 1);
        }
      }
      return '';
    }

    function stripCallExprLocal(src, callee) {
      let out = src;
      const re = new RegExp(`\\b${callee}\\s*\\(`, 'g');
      while (true) {
        re.lastIndex = 0;
        const m = re.exec(out);
        if (!m) break;
        const openParen = out.indexOf('(', m.index);
        let depth = 0;
        let end = -1;
        for (let i = openParen; i < out.length; i++) {
          if (out[i] === '(') depth += 1;
          else if (out[i] === ')') {
            depth -= 1;
            if (depth === 0) {
              end = i + 1;
              break;
            }
          }
        }
        if (end === -1) break;
        out = out.slice(0, m.index) + out.slice(end);
      }
      return out;
    }

    // (a) Structural Bug B CSS lock in public/styles/shell-3d.css:
    //     .part-callout-badge MUST declare transition-property: none so motion.css's
    //     @media (prefers-reduced-motion: reduce) { transition-duration: 0.01ms !important }
    //     NEVER spawns a transform transition returning stale start keyframes in getBoundingClientRect().
    const shellCssNoComments = shellCss.replace(/\/\*[\s\S]*?\*\//g, '');
    const badgeRuleMatch = shellCssNoComments.match(/(?:^|\})\s*\.part-callout-badge\s*\{([^}]*)\}/);
    expect(badgeRuleMatch).not.toBeNull();
    expect(badgeRuleMatch[1]).toMatch(/\btransition-property\s*:\s*none\s*;/i);
    expect(badgeRuleMatch[1]).not.toMatch(/\btransition\s*:\s*all\b/i);

    // (b) Structural Bug A synchronous ordering contract in src/client.js
    const fnSetDrawerRaw = extractFnDeclLocal(clientSrc, 'function setStepsDrawerOpen(');
    const fnSyncDrawersRaw = extractFnDeclLocal(clientSrc, 'function syncResponsiveDrawers(');
    const fnHandleResizeRaw = extractFnDeclLocal(clientSrc, 'function handleResize(');
    const fnRenderImmRaw = extractFnDeclLocal(clientSrc, 'function renderStudioImmediate(');
    const fnSolveVertRaw = extractFnDeclLocal(clientSrc, 'function solveVerticalSpacing(');
    const fnUpdateLabelsRaw = extractFnDeclLocal(clientSrc, 'function updateFloatingLabels(');
    const fnEnterKitRaw = extractFnDeclLocal(clientSrc, 'async function enterWorkshopForKit(');

    expect(fnSetDrawerRaw.length).toBeGreaterThan(150);
    expect(fnSyncDrawersRaw.length).toBeGreaterThan(200);
    expect(fnHandleResizeRaw.length).toBeGreaterThan(150);
    expect(fnRenderImmRaw.length).toBeGreaterThan(100);
    expect(fnSolveVertRaw.length).toBeGreaterThan(150);
    expect(fnUpdateLabelsRaw.length).toBeGreaterThan(500);
    expect(fnEnterKitRaw.length).toBeGreaterThan(200);

    // Stripping requestAnimationFrame(...) proves handleResize() + renderStudioImmediate()
    // execute SYNCHRONOUSLY after syncResponsiveDrawers() (never deferred solely to async rAF!)
    const fnSetDrawer = stripJsCommentsLocal(fnSetDrawerRaw);
    const syncDrawerBody = stripCallExprLocal(fnSetDrawer, 'requestAnimationFrame');

    const idxStateSet = syncDrawerBody.search(/state\.stepsDrawerOpen\s*=\s*Boolean\(\s*nextOpen\s*\)\s*;/);
    const idxSyncDrawers = syncDrawerBody.indexOf('syncResponsiveDrawers()');
    const idxHandleResize = syncDrawerBody.indexOf('handleResize()');
    const idxRenderImm = syncDrawerBody.indexOf('renderStudioImmediate()');

    expect(idxStateSet).toBeGreaterThan(-1);
    expect(idxSyncDrawers).toBeGreaterThan(idxStateSet);
    expect(idxHandleResize).toBeGreaterThan(idxSyncDrawers);
    expect(idxRenderImm).toBeGreaterThan(idxHandleResize);
    expect(syncDrawerBody).toMatch(/skipRender/);
    expect(syncDrawerBody).toMatch(/updateFloatingLabels\(\s*\[\s*\]\s*\)/);

    // Kit-switch pre-rebuild guard in enterWorkshopForKit()
    const fnEnterKit = stripJsCommentsLocal(fnEnterKitRaw);
    expect(fnEnterKit).toMatch(/setStepsDrawerOpen\(\s*false\s*,\s*\{\s*skipRender\s*:\s*true\s*\}\s*\)/);

    // Closing #workshopExplainBar synchronously resizes and repaints #viewport3d
    const closeExplainIdx = clientSrc.indexOf("'[data-close-explain]'");
    expect(closeExplainIdx).toBeGreaterThan(-1);
    const closeExplainSlice = stripJsCommentsLocal(clientSrc.slice(closeExplainIdx, closeExplainIdx + 260));
    expect(closeExplainSlice).toMatch(/elExplainBar\.hidden\s*=\s*true\s*;[\s\S]{0,120}handleResize\(\s*\)\s*;[\s\S]{0,80}renderStudioImmediate\(\s*\)\s*;/);

    const fnHandleResize = stripJsCommentsLocal(fnHandleResizeRaw);
    expect(fnHandleResize).toMatch(/syncResponsiveDrawers\(\s*\)/);
    expect(fnHandleResize).toMatch(/viewportEl\.getBoundingClientRect\(\s*\)/);
    expect(fnHandleResize).toMatch(/camera\.aspect\s*=\s*w\s*\/\s*h\s*;/);
    expect(fnHandleResize).toMatch(/camera\.updateProjectionMatrix\(\s*\)\s*;/);
    expect(fnHandleResize).toMatch(/renderer\.setSize\(\s*w\s*,\s*h\s*,\s*false\s*\)\s*;/);

    const fnRenderImm = stripJsCommentsLocal(fnRenderImmRaw);
    expect(fnRenderImm).toMatch(/update3DSceneFrame\(/);
    expect(fnRenderImm).toMatch(/renderer\.render\(\s*scene\s*,\s*camera\s*\)/);

    const fnUpdateLabels = stripJsCommentsLocal(fnUpdateLabelsRaw);
    expect(fnUpdateLabels).toMatch(
      /(?:viewportEl|canvasEl|\(\s*viewportEl\s*\|\|\s*canvasEl\s*\))\.getBoundingClientRect\(\s*\)/
    );
    expect(fnUpdateLabels).toMatch(/badgeX\s*=\s*w\s*-\s*marginX\s*-\s*actualW\s*;/);

    // (c) Live behavioral execution of the verbatim extracted src/client.js functions
    //     against a CSS-grid-coupled mock DOM with a manual non-auto-flushing rAF queue
    const fnDecls = [
      fnRenderImmRaw,
      fnSolveVertRaw,
      fnUpdateLabelsRaw,
      fnHandleResizeRaw,
      fnSyncDrawersRaw,
      fnSetDrawerRaw
    ].join('\n\n');

    function createDrawerViewportHarness({
      winW = 1440,
      winH = 900,
      drawerW = 340,
      inspectorW = 316,
      simulateLaggingCanvas = false,
      webglReadyInit = true,
      activeTabInit = 'studio'
    } = {}) {
      const mkClassList = () => {
        const s = new Set();
        return {
          add: (...c) => c.forEach((x) => s.add(x)),
          remove: (...c) => c.forEach((x) => s.delete(x)),
          contains: (c) => s.has(c),
          toggle: (c, force) => {
            const next = force === undefined ? !s.has(c) : Boolean(force);
            if (next) s.add(c);
            else s.delete(c);
            return next;
          }
        };
      };

      const elStepsDrawer = { classList: mkClassList() };
      const elStudioGrid = { classList: mkClassList() };
      const elToggleStepsDrawerBtn = {
        classList: mkClassList(),
        attrs: {},
        setAttribute(k, v) {
          this.attrs[k] = String(v);
        }
      };
      const elMobileBackdrop = { classList: mkClassList() };

      const activeGroup = { open: false };
      let scrolledCount = 0;
      const activeBtn = {
        closest(sel) {
          return sel === 'details.drawer-section-group' ? activeGroup : null;
        },
        scrollIntoView() {
          scrolledCount += 1;
        }
      };
      const elTimelineList = {
        querySelector(sel) {
          return sel.includes('1-1') ? activeBtn : null;
        }
      };

      const winObj = { innerWidth: winW, innerHeight: winH };
      const topStripH = 100;
      const bottomBarH = 60;
      const vpH = winH - topStripH - bottomBarH;

      const getVpRect = () => {
        const isMobile = winObj.innerWidth <= 1024;
        const left = !isMobile && elStudioGrid.classList.contains('has-steps-drawer') ? drawerW : 0;
        const right = isMobile ? winObj.innerWidth : winObj.innerWidth - inspectorW;
        return {
          left,
          top: topStripH,
          right,
          bottom: topStripH + vpH,
          width: right - left,
          height: vpH
        };
      };

      let canvasSize = { w: getVpRect().width, h: getVpRect().height };
      const viewportEl = { getBoundingClientRect: () => getVpRect() };
      const canvasEl = {
        getBoundingClientRect: () => {
          const vp = getVpRect();
          if (!simulateLaggingCanvas) return vp;
          return {
            left: vp.left,
            top: vp.top,
            right: vp.left + canvasSize.w,
            bottom: vp.top + canvasSize.h,
            width: canvasSize.w,
            height: canvasSize.h
          };
        }
      };

      const camDockEl = {
        offsetHeight: 34,
        getBoundingClientRect: () => {
          const vp = getVpRect();
          return {
            left: vp.right - 220,
            top: vp.bottom - 44,
            right: vp.right - 10,
            bottom: vp.bottom - 10,
            width: 210,
            height: 34
          };
        }
      };
      const phaseEl = {
        hidden: false,
        offsetHeight: 28,
        getBoundingClientRect: () => {
          const vp = getVpRect();
          return {
            left: vp.left + 10,
            top: vp.bottom - 38,
            right: vp.left + 190,
            bottom: vp.bottom - 10,
            width: 180,
            height: 28
          };
        }
      };

      const labelsLayer = {
        children: [],
        appendChild(el) {
          this.children.push(el);
        }
      };
      const leaderSvgEl = {
        attrs: {},
        innerHTML: '',
        setAttribute(k, v) {
          this.attrs[k] = String(v);
        },
        getAttribute(k) {
          return this.attrs[k];
        }
      };

      const docObj = {
        getElementById(id) {
          if (id === 'camPresetsDock') return camDockEl;
          if (id === 'animPhaseHint') return phaseEl;
          return null;
        },
        querySelectorAll(sel) {
          return sel === '.is-drawer-open' && elStepsDrawer.classList.contains('is-drawer-open')
            ? [elStepsDrawer]
            : [];
        },
        querySelector(sel) {
          return sel === '.is-drawer-open' && elStepsDrawer.classList.contains('is-drawer-open')
            ? elStepsDrawer
            : null;
        },
        createElement(tag) {
          return {
            tagName: tag.toUpperCase(),
            className: '',
            dataset: {},
            style: { display: '', transform: '' },
            offsetWidth: 72,
            renderedWidth: 71.61,
            renderedHeight: 21.75,
            innerHTML: '',
            addEventListener() {}
          };
        }
      };

      const callOrder = [];
      const rafQueue = [];
      const camera = new THREE.PerspectiveCamera(38, canvasSize.w / canvasSize.h, 0.08, 180);
      camera.position.set(0, 8.5, 4.2);
      camera.lookAt(0, 8.3, 0);
      camera.updateMatrixWorld();

      const controls = { target: new THREE.Vector3(0, 8.3, 0), rotateSpeed: 0.88 };
      const renderer = {
        setSize(w, h, updateStyle) {
          callOrder.push(['renderer.setSize', w, h, updateStyle]);
          canvasSize = { w, h };
        },
        render() {
          callOrder.push(['renderer.render']);
        }
      };

      const gundamParts = [
        { step: '1-1', label: 'A1(1)', runner: 'A1', seqOrder: 1, homeBoxCenter: new THREE.Vector3(-0.45, 8.55, 0), group: { position: new THREE.Vector3(-0.45, 8.55, 0) } },
        { step: '1-1', label: 'A1(2)', runner: 'A1', seqOrder: 2, homeBoxCenter: new THREE.Vector3(-0.35, 8.30, 0), group: { position: new THREE.Vector3(-0.35, 8.30, 0) } },
        { step: '1-1', label: 'A2(3)', runner: 'A2', seqOrder: 3, homeBoxCenter: new THREE.Vector3(-0.25, 8.05, 0), group: { position: new THREE.Vector3(-0.25, 8.05, 0) } },
        { step: '1-1', label: 'C3(4)', runner: 'C3', seqOrder: 4, homeBoxCenter: new THREE.Vector3(0.25, 8.55, 0), group: { position: new THREE.Vector3(0.25, 8.55, 0) } },
        { step: '1-1', label: 'G5(5)', runner: 'G5', seqOrder: 5, homeBoxCenter: new THREE.Vector3(0.35, 8.30, 0), group: { position: new THREE.Vector3(0.35, 8.30, 0) } },
        { step: '1-1', label: 'G6(6)', runner: 'G6', seqOrder: 6, homeBoxCenter: new THREE.Vector3(0.45, 8.05, 0), group: { position: new THREE.Vector3(0.45, 8.05, 0) } }
      ];

      const env = {
        THREE,
        window: winObj,
        document: docObj,
        performance: { now: () => 1000 },
        requestAnimationFrame: (cb) => {
          rafQueue.push(cb);
          return rafQueue.length;
        },
        sanitizeHexColor,
        escapeHtml,
        escapeAttrVal: (v) => String(v),
        getRunnerHex: () => '#CBD5E1',
        CIRCLED_NUM_MINI: ['', '①', '②', '③', '④', '⑤', '⑥'],
        activeKitCtx: { id: 'rx93-nu-verka' },
        activeKit3DBundle: { kitId: 'rx93-nu-verka' },
        activeRoute: 'workshop',
        currentTheme: 'light',
        webglEngineInitialized: true,
        webglReady: webglReadyInit,
        webglError: null,
        scene: {},
        renderer,
        camera,
        controls,
        viewportEl,
        canvasEl,
        labelsLayer,
        leaderSvgEl,
        elStepsDrawer,
        elStudioGrid,
        elToggleStepsDrawerBtn,
        elMobileBackdrop,
        elTimelineList,
        gundamParts,
        state: {
          activeTab: activeTabInit,
          stepsDrawerOpen: false,
          currentIndex: 0,
          timeline: [{ step: '1-1' }],
          showLabels: true,
          cinemaMode: null
        },
        syncTabSlider: () => callOrder.push(['syncTabSlider']),
        showWebGLStatus: () => {},
        startCameraTransition: () => {},
        renderWorkshopExplainBar: () => {},
        onUpdateLabels: () => callOrder.push(['updateFloatingLabels'])
      };

      const factory = new Function(
        'env',
        `
        let {
          THREE, window, document, performance, requestAnimationFrame,
          sanitizeHexColor, escapeHtml, escapeAttrVal, getRunnerHex, CIRCLED_NUM_MINI,
          activeKitCtx, activeKit3DBundle, activeRoute, currentTheme, webglEngineInitialized, webglReady, webglError,
          scene, renderer, camera, controls, viewportEl, canvasEl, labelsLayer, leaderSvgEl,
          elStepsDrawer, elStudioGrid, elToggleStepsDrawerBtn, elMobileBackdrop, elTimelineList,
          gundamParts, state, syncTabSlider, showWebGLStatus, startCameraTransition, renderWorkshopExplainBar,
          onUpdateLabels
        } = env;
        const _tmpVecProj = new THREE.Vector3();
        const labelPool = [];
        let lastLeaderSvgMarkup = '';
        let lastLeaderViewBox = '';
        let lastResponsiveIsMobile = null;
        function update3DSceneFrame() {
          onUpdateLabels();
          updateFloatingLabels(state.showLabels ? gundamParts : []);
        }
        ${fnDecls}
        return {
          setStepsDrawerOpen,
          handleResize,
          renderStudioImmediate,
          updateFloatingLabels,
          setWebglReady: (v) => { webglReady = Boolean(v); },
          getLabelPool: () => labelPool,
          getState: () => state
        };
        `
      );
      const api = factory(env);

      const overlapArea = (a, b) => {
        const ow = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const oh = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        return Math.round(ow * oh * 100) / 100;
      };

      const inspectBadges = () => {
        const vp = getVpRect();
        const inspectorRect = {
          left: winObj.innerWidth - inspectorW,
          top: 52,
          right: winObj.innerWidth,
          bottom: winObj.innerHeight
        };
        const drawerRect = { left: 0, top: 52, right: drawerW, bottom: winObj.innerHeight };
        const dockRect = camDockEl.getBoundingClientRect();
        const phRect = phaseEl.getBoundingClientRect();

        return api
          .getLabelPool()
          .filter((b) => b.style.display !== 'none')
          .map((b, idx) => {
            const m = b.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
            expect(m).not.toBeNull();
            const bx = Number(m[1]);
            const by = Number(m[2]);
            const abs = {
              left: +(vp.left + bx).toFixed(2),
              top: +(vp.top + by - b.renderedHeight / 2).toFixed(2),
              right: +(vp.left + bx + b.renderedWidth).toFixed(2),
              bottom: +(vp.top + by + b.renderedHeight / 2).toFixed(2)
            };
            return {
              idx,
              bx,
              by,
              abs,
              ovInspector: winObj.innerWidth > 1024 ? overlapArea(abs, inspectorRect) : 0,
              ovDrawer:
                winObj.innerWidth > 1024 && elStepsDrawer.classList.contains('is-open')
                  ? overlapArea(abs, drawerRect)
                  : 0,
              ovDock: overlapArea(abs, dockRect),
              ovPhase: overlapArea(abs, phRect)
            };
          });
      };

      return {
        api,
        callOrder,
        rafQueue,
        inspectBadges,
        leaderSvgEl,
        camera,
        elStepsDrawer,
        elStudioGrid,
        elMobileBackdrop,
        activeGroup,
        getScrolledCount: () => scrolledCount
      };
    }

    // 1. 1440x900 Desktop (both normal and lagging-canvas modes): 0 stale right-edge coords on open & close with 0 rAFs
    for (const simulateLaggingCanvas of [false, true]) {
      const h = createDrawerViewportHarness({
        winW: 1440,
        winH: 900,
        drawerW: 340,
        inspectorW: 316,
        simulateLaggingCanvas
      });
      h.api.renderStudioImmediate();
      const initBadges = h.inspectBadges();
      expect(initBadges.length).toBe(6);
      expect(Math.abs(initBadges[3].bx - 1038.0)).toBeLessThan(0.2);

      // Open drawer WITHOUT flushing requestAnimationFrame
      h.callOrder.length = 0;
      h.api.setStepsDrawerOpen(true);
      expect(h.elStepsDrawer.classList.contains('is-open')).toBe(true);
      expect(h.elStudioGrid.classList.contains('has-steps-drawer')).toBe(true);
      expect(h.activeGroup.open).toBe(true);
      expect(h.getScrolledCount()).toBe(1);

      const setSizeOpenIdx = h.callOrder.findIndex((e) => e[0] === 'renderer.setSize' && e[1] === 784);
      const lblOpenIdx = h.callOrder.findIndex((e) => e[0] === 'updateFloatingLabels');
      const renderOpenIdx = h.callOrder.findIndex((e) => e[0] === 'renderer.render');
      expect(setSizeOpenIdx).toBeGreaterThan(-1);
      expect(lblOpenIdx).toBeGreaterThan(setSizeOpenIdx);
      expect(renderOpenIdx).toBeGreaterThan(setSizeOpenIdx);
      expect(Math.abs(h.camera.aspect - 784 / 740)).toBeLessThan(1e-6);
      expect(h.leaderSvgEl.getAttribute('viewBox')).toBe('0 0 784 740');

      const openBadges = h.inspectBadges();
      expect(openBadges.length).toBe(6);
      for (const b of openBadges) {
        expect(b.abs.left).toBeGreaterThanOrEqual(340);
        expect(b.abs.right).toBeLessThanOrEqual(1124);
        expect(b.ovInspector).toBe(0);
        expect(b.ovDrawer).toBe(0);
        expect(b.ovDock).toBe(0);
        expect(b.ovPhase).toBe(0);
      }
      for (const b of openBadges.slice(3)) {
        expect(Math.abs(b.bx - 698.0)).toBeLessThan(0.2);
      }

      // Close drawer WITHOUT flushing requestAnimationFrame
      h.callOrder.length = 0;
      h.api.setStepsDrawerOpen(false);
      expect(h.elStepsDrawer.classList.contains('is-open')).toBe(false);
      expect(h.elStudioGrid.classList.contains('has-steps-drawer')).toBe(false);
      expect(Math.abs(h.camera.aspect - 1124 / 740)).toBeLessThan(1e-6);
      expect(h.leaderSvgEl.getAttribute('viewBox')).toBe('0 0 1124 740');

      const closeBadges = h.inspectBadges();
      expect(closeBadges.length).toBe(6);
      for (const b of closeBadges) {
        expect(b.abs.left).toBeGreaterThanOrEqual(0);
        expect(b.abs.right).toBeLessThanOrEqual(1124);
        expect(b.ovInspector).toBe(0);
        expect(b.ovDrawer).toBe(0);
        expect(b.ovDock).toBe(0);
        expect(b.ovPhase).toBe(0);
      }
      for (const b of closeBadges.slice(3)) {
        expect(Math.abs(b.bx - 1038.0)).toBeLessThan(0.2);
      }

      // Any queued backup rAF callback remains idempotent
      while (h.rafQueue.length) {
        h.rafQueue.shift()();
      }
      expect(Math.abs(h.inspectBadges()[3].bx - 1038.0)).toBeLessThan(0.2);
    }

    // 2. 1280x720 Compact Desktop (984px <-> 664px, drawer=320px, inspector=296px)
    {
      const h = createDrawerViewportHarness({
        winW: 1280,
        winH: 720,
        drawerW: 320,
        inspectorW: 296,
        simulateLaggingCanvas: true
      });
      h.api.renderStudioImmediate();
      h.api.setStepsDrawerOpen(true);
      const openBadges = h.inspectBadges();
      expect(Math.abs(openBadges[3].bx - 578.0)).toBeLessThan(0.2);
      expect(openBadges.every((b) => b.ovInspector === 0 && b.ovDrawer === 0 && b.abs.right <= 984)).toBe(true);

      h.api.setStepsDrawerOpen(false);
      const closeBadges = h.inspectBadges();
      expect(Math.abs(closeBadges[3].bx - 898.0)).toBeLessThan(0.2);
      expect(closeBadges.every((b) => b.ovInspector === 0 && b.abs.right <= 984)).toBe(true);
    }

    // 3. 390x844 Mobile (overlay drawer, no grid column squeeze)
    {
      const h = createDrawerViewportHarness({
        winW: 390,
        winH: 844,
        drawerW: 340,
        inspectorW: 0,
        simulateLaggingCanvas: true
      });
      h.api.renderStudioImmediate();
      h.api.setStepsDrawerOpen(true);
      expect(h.elStepsDrawer.classList.contains('is-open')).toBe(true);
      expect(h.elStepsDrawer.classList.contains('is-drawer-open')).toBe(true);
      expect(h.elStudioGrid.classList.contains('has-steps-drawer')).toBe(false);
      expect(h.elMobileBackdrop.classList.contains('is-open')).toBe(true);
      expect(h.inspectBadges().every((b) => b.abs.left >= 0 && b.abs.right <= 390)).toBe(true);

      h.api.setStepsDrawerOpen(false);
      expect(h.elStepsDrawer.classList.contains('is-open')).toBe(false);
      expect(h.elMobileBackdrop.classList.contains('is-open')).toBe(false);
    }

    // 4. Safe-guards: pre-WebGL, non-studio tab, kit-switch { skipRender: true }, and mid-session WebGL loss stale-badge cleanup
    for (const cfg of [
      { webglReadyInit: false, activeTabInit: 'studio' },
      { webglReadyInit: true, activeTabInit: 'manual2d' }
    ]) {
      const h = createDrawerViewportHarness(cfg);
      h.api.setStepsDrawerOpen(true);
      h.api.setStepsDrawerOpen(false);
      expect(h.callOrder.filter((e) => e[0] === 'renderer.render').length).toBe(0);
    }

    // Kit-switch { skipRender: true } updates drawer classes without resizing/rendering the outgoing kit
    {
      const h = createDrawerViewportHarness({ winW: 1440, winH: 900, drawerW: 340, inspectorW: 316 });
      h.api.setStepsDrawerOpen(true, { skipRender: true });
      expect(h.elStepsDrawer.classList.contains('is-open')).toBe(true);
      expect(h.elStudioGrid.classList.contains('has-steps-drawer')).toBe(true);
      expect(h.callOrder.filter((e) => e[0] === 'renderer.setSize' || e[0] === 'renderer.render').length).toBe(0);

      h.api.setStepsDrawerOpen(false, { skipRender: true });
      expect(h.elStepsDrawer.classList.contains('is-open')).toBe(false);
      expect(h.elStudioGrid.classList.contains('has-steps-drawer')).toBe(false);
      expect(h.callOrder.filter((e) => e[0] === 'renderer.setSize' || e[0] === 'renderer.render').length).toBe(0);
    }

    // Mid-session WebGL context loss with pre-existing visible labels hides stale badges & clears leaders
    {
      const h = createDrawerViewportHarness({ winW: 1440, winH: 900, drawerW: 340, inspectorW: 316 });
      h.api.renderStudioImmediate();
      expect(h.inspectBadges().length).toBe(6);
      expect(h.leaderSvgEl.innerHTML.length).toBeGreaterThan(0);

      h.callOrder.length = 0;
      h.api.setWebglReady(false);
      h.api.setStepsDrawerOpen(true);
      expect(h.callOrder.filter((e) => e[0] === 'renderer.render').length).toBe(0);
      expect(h.inspectBadges().length).toBe(0);
      expect(h.leaderSvgEl.innerHTML).toBe('');
    }
  });
});
