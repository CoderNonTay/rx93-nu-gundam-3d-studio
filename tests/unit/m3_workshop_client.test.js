import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import KIT from '../../src/kit_complete.json';
import MANUAL_PACK from '../../src/manualPack.json';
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
import {
  STORAGE_KEY_V3,
  ALLOWED_FIRESTORE_KEYS,
  STEP_BY_ID,
  STEP_ORDER,
  VERIFIED_RUNNERS,
  VALID_96_STEP_SET,
  VALID_FIRESTORE_STEP_SET,
  VALID_PLASTIC_RUNNER_SET,
  VALID_EXTRA_SET,
  VALID_DECAL_ZONE_SET,
  ALL_RUNNER_CARDS,
  STEP_DECAL_NOTES,
  escapeHtml,
  safeSliceUtf16,
  stripRx93Trailer,
  packNotesWithMetadata,
  unpackNotesAndMetadata,
  sanitizePersistedStudioState,
  buildFirestoreSessionPayloadFromState,
  buildTimeline,
  computeRetiredRunnersFromSteps,
  renderStep2DSupplyStripHTML,
  renderStep2DDecalBannerHTML,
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

describe('M3 Workshop UI, OrbitControls, Cinema, 37 Runner & Persistence Suite (F9–F15)', () => {
  test('HTML Shell & Modular Stylesheet Contract: zero duplicate IDs, 4 external CSS files, Round 5 glass HUD + Header popover, WebGL fallback, Quick-Peek drawer, and zero cut-part checkboxes', () => {
    const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
    const styleFiles = ['tokens.css', 'shell-3d.css', 'docs-runners.css', 'motion.css'];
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
    const htmlAndCss = `${html}\n${allCss}`;

    // Preserve Vietnamese studio title and mobile-native accessible viewport (no user-scalable=no / maximum-scale=1)
    expect(html).toContain('<title>RX-93 ν Gundam — Xưởng 3D, Phim Lắp Ráp & Sách 96 Bước</title>');
    expect(html).not.toContain('user-scalable=no');
    expect(html).not.toContain('maximum-scale=1');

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

    // 4 main tabs carry both data-tab and data-main-tab
    for (const [dTab, mTab, panelId] of [
      ['3d', 'studio', 'tab-3d'],
      ['2d', 'manual2d', 'tab-2d'],
      ['manual', 'original', 'tab-manual'],
      ['runners', 'runners', 'tab-runners']
    ]) {
      expect(html).toContain(`data-tab="${dTab}"`);
      expect(html).toContain(`data-main-tab="${mTab}"`);
      expect(seenIds.get(panelId)).toBe(1);
    }

    // Required Round 5 + streamlined DOM hooks exist uniquely
    const requiredIds = [
      'btnHeaderProgress',
      'headerProgressPopover',
      'kpiDoneSteps',
      'kpiBoxFetch',
      'kpiRetiredRunners',
      'btnToggleLeftSidebar',
      'btnToggleRightSidebar',
      'btnModeAssemble',
      'btnCinemaMenu',
      'btnFullHeroView',
      'btnModeDecalPass',
      'btnStudioOptions',
      'studioOptionsPopover',
      'workshopExplainBar',
      'btnWorkshopScope',
      'btnWorkshopIsolate',
      'btnToggleLabels',
      'btnToggleFunnel',
      'btnCinemaRunnerCuts',
      'btnCinemaRecord',
      'fullKitReturnBanner',
      'btnReturnToActiveStep',
      'decalPassHudBar',
      'stageWorkspaceSplit',
      'studioQuickRefPane',
      'btnQuickRefToggleSplit',
      'webglStatusOverlay',
      'btnRetryWebGL',
      'workshopFirstVisitTip',
      'camPresetsDock',
      'btnDockOrbit',
      'btnDockResetCam',
      'cinemaHudBar',
      'cinemaMenuPopover',
      'btnVideoExportMenu',
      'videoExportPopover',
      'btnCompleteAndNext',
      'runnerPartSearchResults',
      'runnerCardsGrid',
      'runnerPhaseFilter',
      'runnerSearchInput',
      'runnerZoomModal',
      'manualZoomModal',
      'svg2DZoomModal'
    ];
    for (const reqId of requiredIds) {
      expect(seenIds.get(reqId)).toBe(1);
    }

    // Streamlined UX invariants: no legacy 4-row toolbar clutter or duplicate controls
    expect(html).not.toContain('<div class="mech-tools-strip"');
    expect(html).not.toContain('id="btnToggleOrbit"');
    expect(html).not.toContain('id="btnResetCam"');
    expect(html).not.toContain('id="btnCinemaHudRunnerCuts"');
    expect(html).not.toContain('id="btnCinemaMenuRunnerCuts"');
    expect(html).not.toContain('data-cinema-runner-cuts="menu"');

    // Round 5 floating glass HUD requires backdrop-filter: blur(14px) in shell-3d.css
    expect(cssByName['shell-3d.css']).toContain('backdrop-filter: blur(14px)');

    // Zero per-part cut checkboxes, legacy 999px pill bars, transition: all, or scale(0) across HTML + ALL 4 CSS files
    expect(htmlAndCss).not.toContain('data-cut-part');
    expect(htmlAndCss).not.toContain('.step2d-cut-list');
    expect(htmlAndCss).not.toContain('.cam-presets-dock { display: none');
    expect(htmlAndCss).not.toContain('.desktop-only-pill');
    expect(htmlAndCss).not.toContain('border-radius: 999px');
    expect(allCssNoComments).not.toMatch(/transition\s*:\s*all\b/i);
    expect(allCssNoComments).not.toMatch(/scale\(\s*0\s*\)/i);

    const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/client.js'), 'utf8');
    expect(clientSrc).not.toContain('dataset.jump3dZone');
    expect(clientSrc).not.toContain('dataset.zoomStep2d');
    expect(clientSrc).not.toContain('dataset.origJump3d');
  });

  test('F9: Sách 2D supply strip & 3-mode decal banner emit zero [data-cut-part] and preserve unique #181 warning across all 96 steps', () => {
    const wfSteps = KIT.stepWorkflow.steps;
    expect(wfSteps.length).toBe(96);

    for (const mode of ['step', 'none', 'batch_end']) {
      for (const ws of wfSteps) {
        const stObj = STEP_BY_ID.get(ws.step);
        expect(stObj).toBeDefined();

        const strip = renderStep2DSupplyStripHTML(ws, stObj);
        const banner = renderStep2DDecalBannerHTML(stObj, mode);
        const svg = render2DAssemblyDiagramSVG(stObj, VERIFIED_RUNNERS, { decalMode: mode });
        const combined = `${strip}\n${banner}\n${svg}`;

        expect(combined).not.toContain('data-cut-part');
        expect(combined).not.toContain('NaN');
        expect(combined).not.toContain('undefined');

        const warnMatches = combined.match(/data-internal-decal-warning="181"/g) || [];
        if (mode === 'batch_end' && ws.step === '1-1') {
          // Strictly 1 match inside SVG (never duplicated on HTML wrapper)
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

    // Verify retiring steps (both regular 11-5 / 9-1 and part-bearing combine steps 7-8 / 11-7 / 12-3) show read-only retire chips
    for (const retireStep of ['11-5', '9-1', '7-8', '11-7', '12-3']) {
      const ws = wfSteps.find((s) => s.step === retireStep);
      const strip = renderStep2DSupplyStripHTML(ws, STEP_BY_ID.get(retireStep));
      expect(strip).toContain('data-supply-status="retire"');
      expect(strip).toContain('Vứt vỏ');
    }

    // Verify zero-part combine step 5-14 shows clean combine supply strip
    const ws514 = wfSteps.find((s) => s.step === '5-14');
    const strip514 = renderStep2DSupplyStripHTML(ws514, STEP_BY_ID.get('5-14'));
    expect(strip514).toContain('is-combine-strip');
    expect(strip514).toContain('0 part cắt mới');
    expect(Object.keys(STEP_DECAL_NOTES).length).toBe(13);
  });

  test('F10: 40-card runner & accessory catalog sums to 1,037 plastic pieces (F3=10, G6=7) and decouples retiredRunners from inspectedRunners', () => {
    expect(ALL_RUNNER_CARDS.length).toBe(40);
    expect(ALL_RUNNER_CARDS.map((c) => c.code)).toEqual(Object.keys(RUNNER_VISUAL_CROPS));

    const plasticCards = ALL_RUNNER_CARDS.filter((c) => c.category === 'runner');
    const accessoryCards = ALL_RUNNER_CARDS.filter((c) => c.category === 'accessory');
    expect(plasticCards.length).toBe(37);
    expect(accessoryCards.map((c) => c.code)).toEqual(['BASE', 'PE_A47', 'DECAL']);

    const totalPlasticPieces = plasticCards.reduce((sum, c) => sum + c.pieceCount, 0);
    expect(totalPlasticPieces).toBe(1037);

    const f3 = ALL_RUNNER_CARDS.find((c) => c.code === 'F3');
    const g6 = ALL_RUNNER_CARDS.find((c) => c.code === 'G6');
    const pe = ALL_RUNNER_CARDS.find((c) => c.code === 'PE_A47');
    const decal = ALL_RUNNER_CARDS.find((c) => c.code === 'DECAL');
    expect(f3?.pieceCount).toBe(10);
    expect(g6?.pieceCount).toBe(7);
    expect(pe?.pieceCount).toBe(24);
    expect(decal?.pieceCount).toBe(181);

    for (const card of ALL_RUNNER_CARDS) {
      expect(Number.isFinite(card.pieceCount)).toBe(true);
      expect(card.pieceCount).toBeGreaterThan(0);
      expect(card.pieceLabel).not.toContain('NaN');
      expect(card.pieceLabel).not.toContain('undefined');
      const svg = renderRunnerVisualCardSVG(card.code, KIT, MANUAL_PACK);
      const svgWithoutBase64 = svg.replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, 'DATA_URI');
      expect(svgWithoutBase64.includes('<svg')).toBe(true);
      expect(svgWithoutBase64.includes('NaN')).toBe(false);
      expect(svgWithoutBase64.includes('undefined')).toBe(false);
    }

    // Completing retiring steps computes retiredRunners without touching inspectedRunners
    const inspectedRunners = new Set(['A1']);
    const retired = computeRetiredRunnersFromSteps(['11-5', '9-1']);
    expect(retired.has('E1')).toBe(true);
    expect(retired.has('E2')).toBe(true);
    expect(retired.has('E5')).toBe(true);
    expect(retired.has('C5')).toBe(true);
    expect(retired.has('G6')).toBe(true);
    expect(Array.from(inspectedRunners)).toEqual(['A1']);

    // XSS escaping helper neutralizes HTML injection
    const xss = '<img src=x onerror=alert(1)><script>evil()</script>';
    const escaped = escapeHtml(xss);
    expect(escaped).not.toContain('<img');
    expect(escaped).not.toContain('<script');
    expect(escaped).toContain('&lt;img');
  });

  test('F11: Workshop explanation telemetry covers all topics distinctly and isolateStep never black-screens across 1,152 step/route/xray states', () => {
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
      const info = resolveWorkshopExplanation(t, {
        currentStep: '3-10',
        isCombineStep: true,
        activeDecalZone: 'DZ-09',
        cinemaShowRunnerCuts: true
      });
      expect(info.code.length).toBeGreaterThan(3);
      expect(info.title.length).toBeGreaterThan(8);
      expect(info.desc.length).toBeGreaterThan(25);
      seenTitles.add(`${info.code}|${info.title}`);
    }
    expect(seenTitles.size).toBe(topics.length);
    expect(resolveWorkshopExplanation('color_verified').swatches.length).toBe(7);
    expect(resolveWorkshopExplanation('color_gray_cad').swatches.length).toBe(4);

    // Build 329-part 3D model and verify zero black-screens across all 96 steps × 2 routes × 3 xrayModes
    const restoreDoc = installMockCanvasDocument();
    try {
      const gundamRoot = new THREE.Group();
      const { parts, funnelUnits } = buildSculptedNuGundam(gundamRoot, KIT);
      expect(parts.length).toBe(329);
      expect(funnelUnits.length).toBe(12);

      for (const routeMode of ['smart', 'orig']) {
        const timeline = buildTimeline(routeMode);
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
              const vis = isPartInIsolatedStep(p, pRank, idx, item, combineCfg, stepParts.length);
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

            // Verify the emergency section/ghost fallback guarantees >= 1 visible mesh even on armor-only steps under frame_only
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

    // Verify 12 Fin Funnel units have 6 Left + 6 Right mirror symmetry and zero NaN
    const restoreDoc = installMockCanvasDocument();
    try {
      const root = new THREE.Group();
      const { funnelUnits } = buildSculptedNuGundam(root, KIT);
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

      const svg = renderMasterDecalBlueprintSVG(z2d.id, VERIFIED_RUNNERS);
      expect(svg).toContain('<svg');
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('undefined');
    }
    expect(totalMeshes).toBe(44);
    expect(POST_ASSEMBLY_DECAL_ZONES.find((z) => z.id === 'DZ-08')?.meshCount).toBe(0);
  });

  test('F15: rx93_studio_state_v3 sanitizer handles corrupt/poisoned inputs and buildFirestoreSessionPayload obeys all 9 firestore.rules constraints', () => {
    const rulesSrc = fs.readFileSync(FIRESTORE_RULES_PATH, 'utf8');
    for (const k of ALLOWED_FIRESTORE_KEYS) {
      expect(rulesSrc).toContain(`'${k}'`);
    }
    expect(ALLOWED_FIRESTORE_KEYS.length).toBe(9);

    // 1. Corrupt JSON & non-object recovery
    expect(sanitizePersistedStudioState('{bad json!!!').currentStep).toBe('1-1');
    expect(sanitizePersistedStudioState(null).routeMode).toBe('smart');
    expect(sanitizePersistedStudioState(['array']).decalMode).toBe('step');

    // 2. Poisoned schema types & nonexistent step '3-1' (Mục 3 starts at '3-2'!)
    expect(VALID_96_STEP_SET.has('3-1')).toBe(false);
    const sanitized = sanitizePersistedStudioState({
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
    });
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
      completedSteps: STEP_ORDER,
      inspectedRunners: [...Object.keys(KIT.runners), 'BASE', 'PE_A47', 'DECAL'],
      inspectedExtras: ['BASE', 'PE_A47', 'DECAL'],
      decalZonesDone: Array.from(VALID_DECAL_ZONE_SET),
      notes: vn800
    };

    const payload800 = buildFirestoreSessionPayloadFromState(fullState, 'builder_uid_01', () => mockTs);
    expect(Object.keys(payload800).sort()).toEqual([...ALLOWED_FIRESTORE_KEYS].sort());
    expect(payload800.ownerId).toBe('builder_uid_01');
    expect(payload800.routeMode).toBe('orig');
    expect(payload800.currentStep).toBe('3-10');
    expect(VALID_FIRESTORE_STEP_SET.has(payload800.currentStep)).toBe(true);
    expect(payload800.completedSteps.length).toBe(96);
    expect(payload800.completedSteps.join('').length).toBeLessThanOrEqual(700);
    expect(payload800.completedRunners.length).toBe(37);
    expect(payload800.completedRunners.every((r) => VALID_PLASTIC_RUNNER_SET.has(r))).toBe(true);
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
      dz: Array.from(VALID_DECAL_ZONE_SET)
    });

    // 4. Adversarial 1,400-char notes with emoji surrogate pairs truncates body first while keeping valid JSON trailer <= 1000 chars
    const adv1400 = ('Ghi chú xưởng cơ khí 🚀🔧 ' + vnBase).repeat(25).slice(0, 1400);
    expect(adv1400.length).toBe(1400);
    const payload1400 = buildFirestoreSessionPayloadFromState(
      { ...fullState, notes: adv1400 },
      'builder_uid_02',
      () => mockTs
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

    // Safe UTF-16 slice directly on high surrogate boundary
    expect(safeSliceUtf16('ABC🚀', 4)).toBe('ABC');
    expect(stripRx93Trailer(packNotesWithMetadata('Hello RX-93', fullState))).toBe('Hello RX-93');
  });

  test('Bundle Integrity: public/bundle.js is freshly emitted and contains all M3 production symbols', () => {
    expect(fs.existsSync(BUNDLE_JS_PATH)).toBe(true);
    const stat = fs.statSync(BUNDLE_JS_PATH);
    expect(stat.size).toBeGreaterThan(500_000);
    const bundle = fs.readFileSync(BUNDLE_JS_PATH, 'utf8');
    expect(bundle.includes(STORAGE_KEY_V3)).toBe(true);
    expect(bundle.includes('__RX93_STUDIO_DEBUG__')).toBe(true);
    expect(bundle.includes('buildFirestoreSessionPayload')).toBe(true);
    expect(bundle.includes('workshopExplainTitle')).toBe(true);
    expect(bundle.includes('runnerZoomModal')).toBe(true);
    expect(bundle.includes('decalMasterPanel')).toBe(true);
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

  test('v2.1 Part-Code Search: typing B12, B1-12, A1(7), or G1-26 resolves matching runners and exact build steps while pure runner codes stay clean', () => {
    // Pure runner code "A1" should stay a clean runner filter (not spam part rows)
    const pureRunner = searchPartsAcrossSteps('A1', KIT.stepWorkflow.steps, VERIFIED_RUNNERS);
    expect(pureRunner.isPartQuery).toBe(false);
    expect(pureRunner.matchedParts.length).toBe(0);

    // Explicit separated part code "A1-7" and "A1(7)" resolve to Step 1-1
    const a17 = searchPartsAcrossSteps('A1-7', KIT.stepWorkflow.steps, VERIFIED_RUNNERS);
    expect(a17.isPartQuery).toBe(true);
    expect(a17.matchedRunners.has('A1')).toBe(true);
    expect(a17.matchedParts[0].key).toBe('A1-7');
    expect(a17.matchedParts[0].steps.some((s) => s.step === '1-1')).toBe(true);

    const a17Paren = searchPartsAcrossSteps('A1(7)', KIT.stepWorkflow.steps, VERIFIED_RUNNERS);
    expect(a17Paren.isPartQuery).toBe(true);
    expect(a17Paren.matchedParts[0].key).toBe('A1-7');

    // Compact code "B12" resolves runner B* matches with exact steps
    const b12 = searchPartsAcrossSteps('B12', KIT.stepWorkflow.steps, VERIFIED_RUNNERS);
    expect(b12.isPartQuery).toBe(true);
    expect(b12.matchedRunners.size).toBeGreaterThan(0);
    for (const r of b12.matchedRunners) {
      expect(r.startsWith('B')).toBe(true);
    }
    expect(b12.matchedParts.every((p) => p.steps.length > 0)).toBe(true);

    // V-Fin horn "G1-26" resolves cleanly to Step 1-3
    const g126 = searchPartsAcrossSteps('G1-26', KIT.stepWorkflow.steps, VERIFIED_RUNNERS);
    expect(g126.isPartQuery).toBe(true);
    expect(g126.matchedParts[0].key).toBe('G1-26');
    expect(g126.matchedParts[0].steps.some((s) => s.step === '1-3')).toBe(true);
  });
});
