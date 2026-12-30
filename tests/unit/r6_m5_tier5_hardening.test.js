import { describe, test, expect, beforeEach } from 'bun:test';
import fs from 'fs';
import path from 'path';
import net from 'net';
import * as THREE from 'three';

import {
  DEFAULT_KIT_ID,
  STATE_STORAGE_PREFIX,
  LEGACY_RX93_STORAGE_KEY,
  resetKitLoaderCache,
  fetchKitIndex,
  fetchKitData,
  sanitizeKitLocalState,
  loadKitLocalState,
  saveKitLocalState,
  readKitLocalProgressSummary
} from '../../src/kitLoader.js';

import {
  normalizeKitId as normalizeFirebaseKitId,
  parseKitIdFromSessionDocId,
  normalizeKitSessionsSnapshot,
  safeSliceUtf16 as firebaseSafeSliceUtf16,
  sanitizeBuildSessionPayload
} from '../../src/firebaseClient.js';

import { sanitizeHexColor } from '../../src/ui/hangarCatalog.js';

import {
  safeSliceUtf16 as clientSafeSliceUtf16,
  packNotesWithMetadata,
  buildKitRuntimeContext,
  buildFirestoreSessionPayloadFromState,
  searchPartsAcrossSteps,
  escapeHtml
} from '../../src/client.js';

const ROOT_DIR = path.resolve(import.meta.dir, '../..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const KITS_DIR = path.join(PUBLIC_DIR, 'kits');
const CLIENT_SRC = fs.readFileSync(path.join(ROOT_DIR, 'src/client.js'), 'utf8');
const DOCS_RUNNERS_CSS = fs.readFileSync(path.join(PUBLIC_DIR, 'styles/docs-runners.css'), 'utf8');
const CATALOG_INDEX = JSON.parse(fs.readFileSync(path.join(KITS_DIR, 'index.json'), 'utf8'));

function loadRawKitJson(kitId) {
  return JSON.parse(fs.readFileSync(path.join(KITS_DIR, kitId, 'kit.json'), 'utf8'));
}

function hasLoneUtf16Surrogate(str) {
  if (typeof str !== 'string') return false;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
      if (next >= 0xDC00 && next <= 0xDFFF) {
        i += 1;
      } else {
        return true;
      }
    } else if (code >= 0xDC00 && code <= 0xDFFF) {
      return true;
    }
  }
  return false;
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
    _dump() {
      return Object.fromEntries(map.entries());
    }
  };
}

function stripJsComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/[^\n]*/g, '$1');
}

function extractFnDecl(src, fnSig) {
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

function extractHandlerSlice(src, anchor, maxChars = 750) {
  const idx = src.indexOf(anchor);
  if (idx === -1) return '';
  return stripJsComments(src.slice(idx, idx + maxChars));
}

function httpGetRaw(port, rawPath) {
  return new Promise((resolve, reject) => {
    let done = false;
    const chunks = [];
    const finish = () => {
      if (done) return;
      done = true;
      const rawBuf = Buffer.concat(chunks);
      const sepIdx = rawBuf.indexOf('\r\n\r\n');
      const head = sepIdx >= 0 ? rawBuf.subarray(0, sepIdx).toString('utf8') : rawBuf.toString('utf8');
      const body = sepIdx >= 0 ? rawBuf.subarray(sepIdx + 4).toString('utf8') : '';
      const lines = head.split('\r\n');
      const statusMatch = (lines[0] || '').match(/^HTTP\/1\.[01]\s+(\d{3})/);
      const status = statusMatch ? Number(statusMatch[1]) : 0;
      const headers = {};
      for (const line of lines.slice(1)) {
        const colon = line.indexOf(':');
        if (colon > 0) {
          headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
        }
      }
      resolve({ status, headers, body });
    };

    const sock = net.connect(port, '127.0.0.1', () => {
      sock.write(`GET ${rawPath} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`);
    });
    sock.on('data', (c) => {
      chunks.push(c);
      const rawBuf = Buffer.concat(chunks);
      const sepIdx = rawBuf.indexOf('\r\n\r\n');
      if (sepIdx >= 0) {
        const head = rawBuf.subarray(0, sepIdx).toString('utf8');
        const clMatch = head.match(/^content-length:\s*(\d+)/im);
        if (clMatch) {
          const need = Number(clMatch[1]);
          if (rawBuf.length - (sepIdx + 4) >= need) {
            sock.destroy();
            finish();
          }
        }
      }
    });
    sock.on('error', (err) => {
      if (!done) {
        done = true;
        reject(err);
      }
    });
    sock.on('end', finish);
    sock.on('close', finish);
  });
}

describe('R6-M5 Tier 5 White-Box Adversarial Hardening Suite (T5-01 .. T5-17)', () => {
  beforeEach(() => {
    resetKitLoaderCache();
  });

  // ==========================================================================
  // T5-01 (C1-GAP-1): Synchronous t=0ms Viewport Resize & Repaint Across All
  // Explain-Bar / Banner / Cinema / Switch Callers + !webglReady Badge Cleanup
  // ==========================================================================
  test('T5-01 (C1-GAP-1): renderWorkshopExplainBar & all 16 callers sync viewport height and repaint at t=0ms with 0px² dock overlap and !webglReady badge cleanup', () => {
    const fnSyncVpRaw = extractFnDecl(CLIENT_SRC, 'function syncViewportAndRepaint(');
    const fnExplainRaw = extractFnDecl(CLIENT_SRC, 'function renderWorkshopExplainBar(');
    const fnHandleResizeRaw = extractFnDecl(CLIENT_SRC, 'function handleResize(');
    const fnRenderImmRaw = extractFnDecl(CLIENT_SRC, 'function renderStudioImmediate(');
    const fnSolveVertRaw = extractFnDecl(CLIENT_SRC, 'function solveVerticalSpacing(');
    const fnUpdateLabelsRaw = extractFnDecl(CLIENT_SRC, 'function updateFloatingLabels(');

    expect(fnSyncVpRaw.length).toBeGreaterThan(60);
    expect(fnExplainRaw.length).toBeGreaterThan(150);

    // 1. Structural ordering checks across all reordered callers
    const fnStartCinema = stripJsComments(extractFnDecl(CLIENT_SRC, 'function startCinemaMode('));
    const fnStopCinema = stripJsComments(extractFnDecl(CLIENT_SRC, 'function stopCinemaMode('));
    const fnSetStage = stripJsComments(extractFnDecl(CLIENT_SRC, 'function setStageMode('));
    const fnSetColor = stripJsComments(extractFnDecl(CLIENT_SRC, 'function setColorMode('));
    const fnSetXray = stripJsComments(extractFnDecl(CLIENT_SRC, 'function setXrayMode('));
    const fnSetDecal = stripJsComments(extractFnDecl(CLIENT_SRC, 'function setDecalMode('));
    const fnSetCuts = stripJsComments(extractFnDecl(CLIENT_SRC, 'function setCinemaRunnerCuts('));
    const fnSelectStep = stripJsComments(extractFnDecl(CLIENT_SRC, 'function selectStepIndex('));
    const fnSetLabels = stripJsComments(extractFnDecl(CLIENT_SRC, 'function setLabelsEnabled('));
    const fnToggleFunnel = stripJsComments(extractFnDecl(CLIENT_SRC, 'function toggleFunnelAttackMode('));
    const fnFocusRay = stripJsComments(extractFnDecl(CLIENT_SRC, 'function focusPartViaRaycast('));
    const fnEnterDecalPass = stripJsComments(extractFnDecl(CLIENT_SRC, 'function enter3DDecalPassFromZone('));

    for (const [label, body] of [
      ['stopCinemaMode', fnStopCinema],
      ['setStageMode', fnSetStage],
      ['setColorMode', fnSetColor],
      ['setXrayMode', fnSetXray],
      ['setDecalMode', fnSetDecal],
      ['setCinemaRunnerCuts', fnSetCuts],
      ['selectStepIndex', fnSelectStep],
      ['setLabelsEnabled', fnSetLabels],
      ['toggleFunnelAttackMode', fnToggleFunnel],
      ['enter3DDecalPassFromZone', fnEnterDecalPass]
    ]) {
      const idxSwitches = body.indexOf('syncWorkshopSwitchesUI()');
      const idxExplain = body.indexOf('renderWorkshopExplainBar(');
      const idxSync = body.lastIndexOf('syncViewportAndRepaint()');
      expect(idxSwitches, `${label} missing syncWorkshopSwitchesUI`).toBeGreaterThan(-1);
      expect(idxExplain, `${label} missing renderWorkshopExplainBar`).toBeGreaterThan(-1);
      expect(idxSync, `${label} missing syncViewportAndRepaint`).toBeGreaterThan(idxSwitches);
      expect(idxSync, `${label} syncViewportAndRepaint must follow renderWorkshopExplainBar`).toBeGreaterThan(idxExplain);
    }

    // startCinemaMode keeps literal renderStudioImmediate() after explain/switches & handleResize()
    const scSwitches = fnStartCinema.indexOf('syncWorkshopSwitchesUI()');
    const scExplain = fnStartCinema.indexOf("renderWorkshopExplainBar('stage_cinema'");
    const scResize = fnStartCinema.indexOf('handleResize()');
    const scRender = fnStartCinema.indexOf('renderStudioImmediate()');
    expect(scSwitches).toBeGreaterThan(-1);
    expect(scExplain).toBeGreaterThan(scSwitches);
    expect(scResize).toBeGreaterThan(scExplain);
    expect(scRender).toBeGreaterThan(scResize);

    // focusPartViaRaycast, badge click, decal HUD click, #btnWorkshopScope, #btnWorkshopIsolate, #animScrubber
    expect(fnFocusRay).toMatch(/renderWorkshopExplainBar\('raycast_focus'[\s\S]{0,80}syncViewportAndRepaint\(\)/);
    expect(extractHandlerSlice(CLIENT_SRC, "el.className = 'part-callout-badge'", 900)).toMatch(
      /renderWorkshopExplainBar\('raycast_focus'[\s\S]{0,80}syncViewportAndRepaint\(\)/
    );
    expect(extractHandlerSlice(CLIENT_SRC, "elDecalPassHud?.addEventListener('click'", 600)).toMatch(
      /renderWorkshopExplainBar\('stage_decal_pass'[\s\S]{0,80}syncViewportAndRepaint\(\)/
    );
    expect(extractHandlerSlice(CLIENT_SRC, "getElementById('btnWorkshopScope')?.addEventListener('click'", 450)).toMatch(
      /syncWorkshopSwitchesUI\(\)[\s\S]{0,120}renderWorkshopExplainBar\([\s\S]{0,120}syncViewportAndRepaint\(\)/
    );
    expect(extractHandlerSlice(CLIENT_SRC, "getElementById('btnWorkshopIsolate')?.addEventListener('click'", 550)).toMatch(
      /syncWorkshopSwitchesUI\(\)[\s\S]{0,120}renderWorkshopExplainBar\([\s\S]{0,120}syncViewportAndRepaint\(\)/
    );
    expect(extractHandlerSlice(CLIENT_SRC, "elProgressSlider?.addEventListener('input'", 650)).toContain(
      'syncViewportAndRepaint()'
    );
    expect(extractHandlerSlice(CLIENT_SRC, "'[data-close-explain]'", 280)).toContain(
      'updateFloatingLabels([])'
    );

    // 2. Live behavioral execution of extracted renderWorkshopExplainBar + syncViewportAndRepaint
    //    proving 0px² overlap at t=0ms when #workshopExplainBar unhides & shrinks #viewport3d by 53.17px
    const elExplainBar = { hidden: true };
    const elExplainCode = { textContent: '' };
    const elExplainTitle = { textContent: '' };
    const elExplainDesc = { textContent: '' };
    const elExplainSwatches = { innerHTML: '' };
    const elExplainMeta = { textContent: '' };

    const getVpRect = () => {
      const topStripH = elExplainBar.hidden ? 88 : 141.17;
      const h = 900 - topStripH - 60; // 752px when hidden, 698.83px when shown
      return { left: 0, top: topStripH, right: 1124, bottom: topStripH + h, width: 1124, height: h };
    };
    const viewportEl = { getBoundingClientRect: () => getVpRect() };
    const canvasEl = { getBoundingClientRect: () => getVpRect() };
    const camDockEl = {
      offsetHeight: 34.5,
      getBoundingClientRect: () => {
        const vp = getVpRect();
        return { left: vp.right - 290, top: vp.bottom - 44.5, right: vp.right - 10, bottom: vp.bottom - 10, width: 280, height: 34.5 };
      }
    };
    const phaseEl = { hidden: true, offsetHeight: 0, getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) };
    const labelsLayer = { children: [], appendChild(el) { this.children.push(el); } };
    const leaderSvgEl = { attrs: {}, innerHTML: '', setAttribute(k, v) { this.attrs[k] = String(v); } };
    const docObj = {
      getElementById: (id) => (id === 'camPresetsDock' ? camDockEl : id === 'animPhaseHint' ? phaseEl : null),
      createElement: () => ({
        className: '',
        dataset: {},
        style: { display: '', transform: '' },
        offsetWidth: 72,
        innerHTML: '',
        addEventListener() {}
      })
    };

    let lastRendererSize = { w: 1124, h: 752 };
    const camera = new THREE.PerspectiveCamera(38, 1124 / 752, 0.08, 180);
    camera.position.set(0, 6.2, 4.4);
    camera.lookAt(0, 5.8, 0);
    camera.updateMatrixWorld();
    const controls = { target: new THREE.Vector3(0, 5.8, 0), rotateSpeed: 0.88 };
    const renderer = {
      setSize(w, h) { lastRendererSize = { w, h }; },
      render() {}
    };
    const gundamParts = Array.from({ length: 6 }, (_, i) => ({
      step: '3-11',
      label: `A1(${i + 1})`,
      runner: 'A1',
      seqOrder: i + 1,
      homeBoxCenter: new THREE.Vector3(i < 3 ? -0.4 : 0.4, 5.1 + (i % 3) * 0.55, 0),
      group: { position: new THREE.Vector3(i < 3 ? -0.4 : 0.4, 5.1 + (i % 3) * 0.55, 0) }
    }));

    const factory = new Function(
      'env',
      `
      let {
        THREE, window, document, performance, sanitizeHexColor, escapeHtml, escapeAttrVal, getRunnerHex,
        CIRCLED_NUM_MINI, activeKitCtx, activeRoute, currentTheme, webglEngineInitialized, webglReady, webglError,
        scene, renderer, camera, controls, viewportEl, canvasEl, labelsLayer, leaderSvgEl, gundamParts, state,
        elExplainBar, elExplainCode, elExplainTitle, elExplainDesc, elExplainSwatches, elExplainMeta,
        syncResponsiveDrawers, syncTabSlider, showWebGLStatus, startCameraTransition, resolveWorkshopExplanation,
        getActiveBuildStepId, getActiveCombineConfig
      } = env;
      const _tmpVecProj = new THREE.Vector3();
      const labelPool = [];
      let lastLeaderSvgMarkup = '';
      let lastLeaderViewBox = '';
      function update3DSceneFrame() {
        updateFloatingLabels(state.showLabels ? gundamParts : []);
      }
      ${fnRenderImmRaw}
      ${fnSolveVertRaw}
      ${fnUpdateLabelsRaw}
      ${fnHandleResizeRaw}
      ${fnSyncVpRaw}
      ${fnExplainRaw}
      return {
        renderWorkshopExplainBar,
        syncViewportAndRepaint,
        renderStudioImmediate,
        setWebglReady: (v) => { webglReady = Boolean(v); },
        getVisibleBadges: () => labelPool.filter((b) => b.style.display !== 'none'),
        getLeaderSvg: () => leaderSvgEl.innerHTML
      };
      `
    );

    const api = factory({
      THREE,
      window: { innerWidth: 1440, innerHeight: 900 },
      document: docObj,
      performance: { now: () => 1000 },
      sanitizeHexColor,
      escapeHtml,
      escapeAttrVal: (v) => String(v),
      getRunnerHex: () => '#CBD5E1',
      CIRCLED_NUM_MINI: ['', '①', '②', '③', '④', '⑤', '⑥'],
      activeKitCtx: { id: 'rx93-nu-verka', stepOrder: ['3-11'] },
      activeRoute: 'workshop',
      currentTheme: 'light',
      webglEngineInitialized: true,
      webglReady: true,
      webglError: null,
      scene: {},
      renderer,
      camera,
      controls,
      viewportEl,
      canvasEl,
      labelsLayer,
      leaderSvgEl,
      gundamParts,
      state: {
        activeTab: 'studio',
        currentIndex: 0,
        timeline: [{ step: '3-11' }],
        showLabels: true,
        cinemaMode: null,
        stageMode: 'assemble',
        colorMode: 'verified',
        decalMode: 'step',
        xrayMode: 'off',
        explainTopic: 'stage_assemble'
      },
      elExplainBar,
      elExplainCode,
      elExplainTitle,
      elExplainDesc,
      elExplainSwatches,
      elExplainMeta,
      syncResponsiveDrawers: () => {},
      syncTabSlider: () => {},
      showWebGLStatus: () => {},
      startCameraTransition: () => {},
      resolveWorkshopExplanation: () => ({ code: 'CAD', title: 'CAD', desc: 'CAD', swatches: [] }),
      getActiveBuildStepId: () => '3-11',
      getActiveCombineConfig: () => null
    });

    // Initial render with explain bar hidden (vpH = 752)
    api.syncViewportAndRepaint();
    expect(Math.abs(lastRendererSize.h - 752)).toBeLessThan(0.5);
    expect(api.getVisibleBadges().length).toBe(6);

    // Calling renderWorkshopExplainBar unhides bar -> shrinks vpH to 698.83 -> auto-resizes & repaints at t=0ms
    api.renderWorkshopExplainBar('color_gray_cad');
    expect(elExplainBar.hidden).toBe(false);
    expect(Math.abs(lastRendererSize.h - 698.83)).toBeLessThan(0.5);

    const vp = getVpRect();
    const dockRect = camDockEl.getBoundingClientRect();
    for (const b of api.getVisibleBadges()) {
      const m = b.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
      expect(m).not.toBeNull();
      const bx = Number(m[1]);
      const by = Number(m[2]);
      const abs = { left: vp.left + bx, top: vp.top + by - 11, right: vp.left + bx + 72, bottom: vp.top + by + 11 };
      const ow = Math.max(0, Math.min(abs.right, dockRect.right) - Math.max(abs.left, dockRect.left));
      const oh = Math.max(0, Math.min(abs.bottom, dockRect.bottom) - Math.max(abs.top, dockRect.top));
      expect(ow * oh).toBe(0);
    }

    // Under !webglReady, syncViewportAndRepaint clears stale visible badges & leader lines immediately
    api.setWebglReady(false);
    api.syncViewportAndRepaint();
    expect(api.getVisibleBadges().length).toBe(0);
    expect(api.getLeaderSvg()).toBe('');
  });

  // ==========================================================================
  // T5-02 (C1-GAP-2 / C2-GAP-04) & T5-03 (C1-GAP-3): SPA Async Route Cancel,
  // pendingKitId Switcher Cancel & Target Kit Loading Overlay Title
  // ==========================================================================
  test('T5-02 & T5-03 (C1-GAP-2/3, C2-GAP-04): showHangarView invalidates in-flight fetches, switcher cancels pending switch back to active kit, and showWebGLStatus shows target kit name', () => {
    const fnShowHangar = stripJsComments(extractFnDecl(CLIENT_SRC, 'function showHangarView('));
    const fnEnterKit = stripJsComments(extractFnDecl(CLIENT_SRC, 'async function enterWorkshopForKit('));
    const fnShowStatusRaw = extractFnDecl(CLIENT_SRC, 'function showWebGLStatus(');
    const fnGetDisplayRaw = extractFnDecl(CLIENT_SRC, 'function getKitDisplayName(');

    // T5-02: ++routeNavSeq and pendingKitId = null at top of showHangarView before resetting activeRoute
    const idxIncSeq = fnShowHangar.indexOf('++routeNavSeq');
    const idxClearPending = fnShowHangar.indexOf('pendingKitId = null');
    const idxActiveHangar = fnShowHangar.indexOf("activeRoute = 'hangar'");
    expect(idxIncSeq).toBeGreaterThan(-1);
    expect(idxClearPending).toBeGreaterThan(idxIncSeq);
    expect(idxActiveHangar).toBeGreaterThan(idxClearPending);

    // T5-03: pendingKitId tracked across enterWorkshopForKit and checked in #kitSwitcherPopover
    expect(CLIENT_SRC).toMatch(/\blet\s+pendingKitId\s*=\s*null\s*;/);
    expect(fnEnterKit).toContain('pendingKitId = entry.id;');
    expect(fnEnterKit).toContain("showWebGLStatus('loading', '', entry);");
    const switcherSlice = extractHandlerSlice(CLIENT_SRC, "elKitSwitcherPopover?.addEventListener('click'", 420);
    expect(switcherSlice).toMatch(/nextId\s*!==\s*activeKitCtx\?\.id\s*\|\|\s*pendingKitId\s*!==\s*null/);

    // Live behavioral execution of extracted showWebGLStatus: target entry overrides stale activeKitCtx
    const elWebglOverlay = { hidden: true };
    const elWebglTitle = { textContent: '' };
    const elWebglDesc = { textContent: '' };
    const elWebglCard = { classList: { toggle() {} } };
    const statusFactory = new Function(
      'env',
      `
      const { activeKitCtx, elWebglOverlay, elWebglCard, elWebglSpinner, elWebglErrorIcon, elWebglActions, elWebglTitle, elWebglDesc } = env;
      ${fnGetDisplayRaw}
      ${fnShowStatusRaw}
      return { showWebGLStatus };
      `
    );
    const { showWebGLStatus } = statusFactory({
      activeKitCtx: { kit: { id: 'rx93-nu-verka', kitName: 'RX-93 ν Gundam (Double Fin Funnel Custom Ver.)' } },
      elWebglOverlay,
      elWebglCard,
      elWebglSpinner: { hidden: false },
      elWebglErrorIcon: { hidden: true },
      elWebglActions: { hidden: true },
      elWebglTitle,
      elWebglDesc
    });

    showWebGLStatus('loading', '', { id: 'mnq-xh05-aobing', shortName: 'MNQ-XH05 Ao Bing', name: 'Motor Nuclear Ao Bing' });
    expect(elWebglOverlay.hidden).toBe(false);
    expect(elWebglTitle.textContent).toContain('MNQ-XH05 Ao Bing');
    expect(elWebglTitle.textContent).not.toContain('RX-93');
    expect(elWebglTitle.textContent).not.toContain('undefined');

    // Without targetKit, falls back cleanly to activeKitCtx.kit.kitName (never 'Mecha Studio' or 'undefined')
    showWebGLStatus('loading');
    expect(elWebglTitle.textContent).toContain('RX-93 ν Gundam');
    expect(elWebglTitle.textContent).not.toContain('undefined');
  });

  // ==========================================================================
  // T5-04 (C1-GAP-4) & T5-05 (C1-GAP-5): WebGL Context Loss/Restore Hardening
  // ==========================================================================
  test('T5-04 & T5-05 (C1-GAP-4/5): #btnRetryWebGL guards lost context, handleWebGLContextRestored recreates null renderer, and handleWebGLContextLost halts recording/cinema/badges', () => {
    const retrySlice = extractHandlerSlice(CLIENT_SRC, "getElementById('btnRetryWebGL')", 900);
    const idxGlLost = retrySlice.indexOf('isContextLost()');
    const idxDispose = retrySlice.indexOf('renderer.dispose()');
    expect(idxGlLost).toBeGreaterThan(-1);
    expect(idxDispose).toBeGreaterThan(idxGlLost);

    const fnLostRaw = extractFnDecl(CLIENT_SRC, 'function handleWebGLContextLost(');
    const fnRestoredRaw = extractFnDecl(CLIENT_SRC, 'function handleWebGLContextRestored(');
    const fnStopRecRaw = extractFnDecl(CLIENT_SRC, 'function stopCanvasVideoRecording(');

    // Live behavioral execution of handleWebGLContextLost + stopCanvasVideoRecording + handleWebGLContextRestored
    const events = [];
    const mockRecorder = {
      state: 'recording',
      stop() {
        events.push('recorder.stop');
        this.state = 'inactive';
      }
    };
    const harness = new Function(
      'events',
      `
      let state = { recording: true, cinemaMode: 'full', playing: true };
      let videoRecorder = arguments[1];
      let recordCanvas = {};
      let recordCtx = {};
      let webglReady = true;
      let webglError = null;
      let renderer = { id: 'initial' };
      let activeKitCtx = { id: 'rx93-nu-verka' };
      let activeKit3DBundle = { kitId: 'rx93-nu-verka' };
      let gundamParts = [{}];
      const stopCinemaMode = (opts) => { events.push(['stopCinemaMode', opts]); state.cinemaMode = null; };
      const updateTimelineBarUI = () => events.push(['updateTimelineBarUI', state.recording, state.playing]);
      const updateFloatingLabels = (arr) => events.push(['updateFloatingLabels', arr.length]);
      const showWebGLStatus = (mode, msg) => events.push(['showWebGLStatus', mode, msg]);
      const hideWebGLStatus = () => events.push('hideWebGLStatus');
      const createWebGLRendererSafe = () => { events.push('createWebGLRendererSafe'); return { id: 'recreated' }; };
      const bindCanvasContextListeners = () => events.push('bindCanvasContextListeners');
      const installStudioEnvironment = (r) => events.push(['installStudioEnvironment', r.id]);
      const rebuild3DModelForActiveKit = () => events.push('rebuild3DModelForActiveKit');
      const sync3DColorAndXrayEngine = () => events.push('sync3DColorAndXrayEngine');
      const sync3DDecalEngine = () => events.push('sync3DDecalEngine');
      const prepare3DForActiveItem = () => events.push('prepare3DForActiveItem');
      const focusCameraForCurrentStep = () => events.push('focusCameraForCurrentStep');
      const handleResize = () => events.push('handleResize');
      const renderStudioImmediate = () => events.push('renderStudioImmediate');

      ${fnStopRecRaw}
      ${fnLostRaw}
      ${fnRestoredRaw}

      return {
        handleWebGLContextLost,
        handleWebGLContextRestored,
        nullRenderer: () => { renderer = null; },
        getSnapshot: () => ({
          recording: state.recording,
          cinemaMode: state.cinemaMode,
          playing: state.playing,
          webglReady,
          webglError,
          rendererId: renderer ? renderer.id : null
        })
      };
      `
    )(events, mockRecorder);

    // 1. Trigger context loss while recording + cinema + playing
    let prevented = false;
    harness.handleWebGLContextLost({ preventDefault() { prevented = true; } });
    expect(prevented).toBe(true);
    const snapLost = harness.getSnapshot();
    expect(snapLost.webglReady).toBe(false);
    expect(snapLost.recording).toBe(false);
    expect(snapLost.cinemaMode).toBeNull();
    expect(snapLost.playing).toBe(false);
    expect(events).toContain('recorder.stop');
    expect(events.some((e) => Array.isArray(e) && e[0] === 'stopCinemaMode' && e[1]?.skipStageRestore === true)).toBe(true);
    expect(events.some((e) => Array.isArray(e) && e[0] === 'updateFloatingLabels' && e[1] === 0)).toBe(true);
    expect(events.some((e) => Array.isArray(e) && e[0] === 'showWebGLStatus' && e[1] === 'error')).toBe(true);

    // 2. Even if renderer was nulled, handleWebGLContextRestored recreates it & recovers cleanly
    events.length = 0;
    harness.nullRenderer();
    harness.handleWebGLContextRestored();
    const snapRestored = harness.getSnapshot();
    expect(snapRestored.webglReady).toBe(true);
    expect(snapRestored.webglError).toBeNull();
    expect(snapRestored.rendererId).toBe('recreated');
    expect(events).toContain('createWebGLRendererSafe');
    expect(events).toContain('bindCanvasContextListeners');
    expect(events).toContain('handleResize');
    expect(events).toContain('renderStudioImmediate');
    expect(events).toContain('hideWebGLStatus');
  });

  // ==========================================================================
  // T5-06 (C1-GAP-6): kitLoader.js AbortSignal Isolation on Shared In-Flight Fetches
  // ==========================================================================
  test('T5-06 (C1-GAP-6): aborting Caller 1 never poisons concurrent Caller 2 on fetchKitData or fetchKitIndex', async () => {
    const rx78Raw = loadRawKitJson('rx78-beyond-global');
    const rx78Entry = CATALOG_INDEX.kits.find((k) => k.id === 'rx78-beyond-global');

    // 1. fetchKitData concurrent AbortSignal isolation
    let dataFetchCalls = 0;
    let releaseData = null;
    const delayedDataFetch = async (_url, opts) => {
      dataFetchCalls += 1;
      // Verify shared fetch is NOT bound to a caller-specific signal
      expect(opts?.signal).toBeUndefined();
      await new Promise((resolve) => {
        releaseData = resolve;
      });
      return new Response(JSON.stringify(rx78Raw), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };

    const ac1 = new AbortController();
    const p1 = fetchKitData('rx78-beyond-global', rx78Entry, { fetchImpl: delayedDataFetch, signal: ac1.signal });
    const p2 = fetchKitData('rx78-beyond-global', rx78Entry, { fetchImpl: delayedDataFetch });

    // Abort Caller 1 while fetch is still pending
    ac1.abort();
    const r1 = await p1.then(
      (v) => ({ status: 'fulfilled', value: v }),
      (e) => ({ status: 'rejected', reason: e })
    );
    expect(r1.status).toBe('rejected');
    expect(r1.reason?.name).toBe('AbortError');

    // Release underlying fetch -> Caller 2 succeeds with single fetch call
    releaseData();
    const r2 = await p2;
    expect(dataFetchCalls).toBe(1);
    expect(r2.id).toBe('rx78-beyond-global');
    expect(r2.shortName).toBe(rx78Entry.shortName);

    // Pre-aborted signal rejects immediately with 0 fetch calls
    resetKitLoaderCache();
    const preAborted = new AbortController();
    preAborted.abort();
    let preCalls = 0;
    await expect(
      fetchKitData('rx78-beyond-global', rx78Entry, {
        fetchImpl: async () => {
          preCalls += 1;
          return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
        },
        signal: preAborted.signal
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(preCalls).toBe(0);

    // 2. fetchKitIndex concurrent AbortSignal isolation
    resetKitLoaderCache();
    let indexFetchCalls = 0;
    let releaseIndex = null;
    const delayedIndexFetch = async (_url, opts) => {
      indexFetchCalls += 1;
      expect(opts?.signal).toBeUndefined();
      await new Promise((resolve) => {
        releaseIndex = resolve;
      });
      return new Response(JSON.stringify(CATALOG_INDEX), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };

    const acIdx = new AbortController();
    const idxP1 = fetchKitIndex({ fetchImpl: delayedIndexFetch, signal: acIdx.signal });
    const idxP2 = fetchKitIndex({ fetchImpl: delayedIndexFetch });

    acIdx.abort();
    await expect(idxP1).rejects.toMatchObject({ name: 'AbortError' });

    releaseIndex();
    const idxR2 = await idxP2;
    expect(indexFetchCalls).toBe(1);
    expect(idxR2.kits.length).toBe(6);
  });

  // ==========================================================================
  // T5-07 (C1-GAP-7): Keyboard 'r'/'R' Replay & setStageMode('assemble') Playing Guard
  // ==========================================================================
  test('T5-07 (C1-GAP-7): keydown r/R ignores cinemaMode, switches out of fullkit/decal_pass cleanly, and setStageMode(assemble) clears latent playing state', () => {
    const keySlice = extractHandlerSlice(CLIENT_SRC, "e.key === 'r' || e.key === 'R'", 320);
    expect(keySlice).toMatch(/if\s*\(\s*state\.cinemaMode\s*\)\s*return\s*;/);
    expect(keySlice).toMatch(/if\s*\(\s*state\.stageMode\s*!==\s*'assemble'\s*\)[\s\S]{0,80}setStageMode\(\s*'assemble'\s*,\s*\{\s*silentExplain\s*:\s*true\s*\}\s*\)/);

    const fnSetStage = stripJsComments(extractFnDecl(CLIENT_SRC, 'function setStageMode('));
    const assembleTail = fnSetStage.slice(fnSetStage.lastIndexOf("if (validMode === 'decal_pass')"));
    expect(assembleTail).toMatch(/state\.playing\s*=\s*false\s*;/);
  });

  // ==========================================================================
  // T5-08 (C2-GAP-01): Zero "undefined" / Blank Kit Names Across All 6 Kits & 11 UI Sinks
  // ==========================================================================
  test('T5-08 (C2-GAP-01): fetchKitData backfills name/shortName for all 6 real kits and client.js has zero unsafe kit.shortName || kit.name sinks', async () => {
    // 1. Live fetchKitData across all 6 catalog kits populates name & shortName
    for (const entry of CATALOG_INDEX.kits) {
      resetKitLoaderCache();
      const rawKit = loadRawKitJson(entry.id);
      const fetched = await fetchKitData(entry.id, entry, {
        fetchImpl: async () =>
          new Response(JSON.stringify(rawKit), {
            status: 200,
            headers: { 'content-type': 'application/json' }
          })
      });
      expect(typeof fetched.shortName).toBe('string');
      expect(fetched.shortName.length).toBeGreaterThan(2);
      expect(fetched.shortName).toBe(entry.shortName);
      expect(typeof fetched.name).toBe('string');
      expect(fetched.name).toBe(entry.name);
    }

    // 2. Zero remaining `kit.shortName || kit.name` or `kit?.shortName || activeKitCtx?.kit?.name` without kitName fallback
    const stripped = stripJsComments(CLIENT_SRC);
    expect(stripped).not.toMatch(/\.shortName\s*\|\|\s*[a-zA-Z0-9_?.]+\.name\b/);

    // 3. Live execution of extracted getKitDisplayName on raw un-backfilled kit.json across all 6 kits
    const fnDisplayRaw = extractFnDecl(CLIENT_SRC, 'function getKitDisplayName(');
    const getKitDisplayName = new Function(`${fnDisplayRaw}; return getKitDisplayName;`)();
    for (const entry of CATALOG_INDEX.kits) {
      const rawKit = loadRawKitJson(entry.id);
      const ctx = buildKitRuntimeContext(rawKit);
      const display = getKitDisplayName(ctx.kit);
      expect(typeof display).toBe('string');
      expect(display.length).toBeGreaterThan(3);
      expect(display).not.toContain('undefined');
      expect(display).toBe(rawKit.kitName);
    }
    expect(getKitDisplayName(null)).toBe('Mecha Studio');
  });

  // ==========================================================================
  // T5-09 (C2-GAP-02): Pre-Existing Lone UTF-16 Surrogates Sanitized Everywhere
  // ==========================================================================
  test('T5-09 (C2-GAP-02): lone UTF-16 surrogates in notes and kitName are replaced with U+FFFD across kitLoader, client, and firebaseClient while preserving valid emoji pairs', () => {
    const vectors = [
      'Ghi chú \uD800 hỏng',
      'Ghi chú \uDC00 hỏng',
      'A'.repeat(100) + '\uD800' + 'B'.repeat(4900),
      '\uD800'.repeat(2000),
      'B'.repeat(999) + '\uDC00',
      'Valid emoji 🚀🔧 + lone \uD800 + tail \uDC00'
    ];

    for (const raw of vectors) {
      const local = sanitizeKitLocalState({ notes: raw });
      expect(hasLoneUtf16Surrogate(local.notes)).toBe(false);
      expect(local.notes.length).toBeLessThanOrEqual(4000);

      const clientSliced = clientSafeSliceUtf16(raw, 1000);
      expect(hasLoneUtf16Surrogate(clientSliced)).toBe(false);
      expect(clientSliced.length).toBeLessThanOrEqual(1000);

      const fbSliced = firebaseSafeSliceUtf16(raw, 1000);
      expect(hasLoneUtf16Surrogate(fbSliced)).toBe(false);
      expect(fbSliced.length).toBeLessThanOrEqual(1000);

      const packed = packNotesWithMetadata(raw, { decalMode: 'step', colorMode: 'verified' });
      expect(hasLoneUtf16Surrogate(packed)).toBe(false);
      expect(packed.length).toBeLessThanOrEqual(1000);

      const fbDoc = sanitizeBuildSessionPayload(
        { notes: raw, kitName: 'Mecha \uD800 Kit \uDC00' },
        { kitId: 'rx78-beyond-global', uid: 'uid_t5', timestampFactory: () => 'TS' }
      );
      expect(hasLoneUtf16Surrogate(fbDoc.notes)).toBe(false);
      expect(hasLoneUtf16Surrogate(fbDoc.kitName)).toBe(false);
      expect(fbDoc.notes.length).toBeLessThanOrEqual(1000);
      expect(fbDoc.kitName.length).toBeLessThanOrEqual(160);

      const fullPayload = buildFirestoreSessionPayloadFromState(
        { notes: raw, kitId: 'rx93-nu-verka', currentStep: '1-1' },
        'uid_t5',
        () => 'TS'
      );
      expect(hasLoneUtf16Surrogate(fullPayload.notes)).toBe(false);
      expect(hasLoneUtf16Surrogate(fullPayload.kitName)).toBe(false);
      expect(fullPayload.notes.length).toBeLessThanOrEqual(1000);
    }

    // Valid emoji surrogate pairs remain completely intact
    const emojiNote = 'Xưởng lắp 🚀🔧 1/100 hoàn thiện';
    expect(sanitizeKitLocalState({ notes: emojiNote }).notes).toBe(emojiNote);
    expect(packNotesWithMetadata(emojiNote, {})).toContain('🚀🔧');
    const fbEmoji = sanitizeBuildSessionPayload(
      { notes: emojiNote, kitName: 'Mecha 🚀 Kit' },
      { kitId: 'rx78-beyond-global', uid: 'uid_t5', timestampFactory: () => 'TS' }
    );
    expect(fbEmoji.notes).toBe(emojiNote);
    expect(fbEmoji.kitName).toBe('Mecha 🚀 Kit');
  });

  // ==========================================================================
  // T5-10 (C2-GAP-03): Empty/Whitespace v4 Falls Back to Legacy RX-93 v3
  // ==========================================================================
  test('T5-10 (C2-GAP-03): empty or whitespace-only v4 recovers legacy rx93_studio_state_v3 while non-empty corrupt v4 still resets safely', () => {
    const legacyV3 = JSON.stringify({
      v: 3,
      currentStep: '5-7',
      completedSteps: ['1-1', '1-2', '1-3'],
      inspectedRunners: ['A1', 'G5'],
      notes: 'Critical legacy build log'
    });

    for (const emptyV4 of ['', '   ', '\n\t  ']) {
      const store = createMemoryStorage({
        [`${STATE_STORAGE_PREFIX}${DEFAULT_KIT_ID}`]: emptyV4,
        [LEGACY_RX93_STORAGE_KEY]: legacyV3
      });

      const loaded = loadKitLocalState(DEFAULT_KIT_ID, {}, store);
      expect(loaded.currentStep).toBe('5-7');
      expect(loaded.completedSteps).toEqual(['1-1', '1-2', '1-3']);
      expect(loaded.inspectedRunners).toEqual(['A1', 'G5']);
      expect(loaded.notes).toBe('Critical legacy build log');

      const summary = readKitLocalProgressSummary(DEFAULT_KIT_ID, 96, store);
      expect(summary.completedCount).toBe(3);
      expect(summary.currentStep).toBe('5-7');
      expect(summary.hasProgress).toBe(true);

      // Non-RX-93 MUST still NEVER read legacy v3
      const rx78 = loadKitLocalState('rx78-beyond-global', {}, store);
      expect(rx78.completedSteps).toEqual([]);
      expect(rx78.notes).toBe('');
    }

    // Non-empty corrupt JSON in v4 MUST still reset to defaults (never bleed v3)
    const corruptStore = createMemoryStorage({
      [`${STATE_STORAGE_PREFIX}${DEFAULT_KIT_ID}`]: '{broken_json',
      [LEGACY_RX93_STORAGE_KEY]: legacyV3
    });
    const corruptLoaded = loadKitLocalState(DEFAULT_KIT_ID, {}, corruptStore);
    expect(corruptLoaded.currentStep).toBe('1-1');
    expect(corruptLoaded.completedSteps).toEqual([]);

    // Verify client.js hydrateKitLocalState trims both v4 & v3 before checking presence
    const fnHydrate = stripJsComments(extractFnDecl(CLIENT_SRC, 'function hydrateKitLocalState('));
    expect(fnHydrate).toMatch(/getItem\(\s*`\$\{STATE_STORAGE_PREFIX\}\$\{DEFAULT_KIT_ID\}`\s*\)[\s\S]{0,40}\.trim\(\)/);
    expect(fnHydrate).toMatch(/getItem\(\s*LEGACY_RX93_STORAGE_KEY\s*\)[\s\S]{0,40}\.trim\(\)/);
  });

  // ==========================================================================
  // T5-11 (C2-GAP-05): #origRefModal Image onerror Fallback & Zoom Reset/Disable
  // ==========================================================================
  test('T5-11 (C2-GAP-05): #origRefModal hides broken image on error, restores default empty copy, and resets/disables zoom on non-scan kits', () => {
    const origSlice = extractHandlerSlice(CLIENT_SRC, 'const ORIG_REF_DEFAULT_EMPTY_TEXT', 3600);
    expect(origSlice).toContain("elOrigRefImg?.addEventListener('error'");
    expect(origSlice).toContain('elOrigRefImg.hidden = true');
    expect(origSlice).toContain('elOrigRefZoom.disabled = true');
    expect(origSlice).toContain('elOrigRefZoom.disabled = !url');
    expect(origSlice).toContain('applyOrigRefZoom(100)');

    // Live behavioral execution of extracted #origRefModal handlers
    const fnApplyZoom = extractFnDecl(CLIENT_SRC, 'function applyOrigRefZoom(');
    const fnRenderOrig = extractFnDecl(CLIENT_SRC, 'function renderOrigRefPageByIndex(');
    const fnOpenOrig = extractFnDecl(CLIENT_SRC, 'function openOrigRefModal(');
    const fnDisplay = extractFnDecl(CLIENT_SRC, 'function getKitDisplayName(');

    const listeners = {};
    const elOrigRefModal = { open: false, showModal() { this.open = true; } };
    const elOrigRefTitle = { textContent: '' };
    const elOrigRefSelect = { innerHTML: '', value: '', disabled: false };
    const elOrigRefPrev = { disabled: false };
    const elOrigRefNext = { disabled: false };
    const elOrigRefZoom = { value: '100', disabled: false };
    const elOrigRefZoomVal = { textContent: '100%' };
    const elOrigRefImg = {
      hidden: false,
      alt: '',
      src: '',
      style: { width: '' },
      getAttribute(k) { return k === 'src' ? this.src : null; },
      removeAttribute(k) { if (k === 'src') this.src = ''; },
      addEventListener(ev, fn) { listeners[ev] = fn; }
    };
    const elOrigRefEmpty = { hidden: true, textContent: 'Default empty message' };
    const ORIG_REF_DEFAULT_EMPTY_TEXT = elOrigRefEmpty.textContent;

    const modalApi = new Function(
      'env',
      `
      let {
        activeKitCtx, escapeHtml, getSafeManualUrl,
        elOrigRefModal, elOrigRefTitle, elOrigRefSelect, elOrigRefPrev, elOrigRefNext,
        elOrigRefZoom, elOrigRefZoomVal, elOrigRefImg, elOrigRefEmpty, ORIG_REF_DEFAULT_EMPTY_TEXT,
        document
      } = env;
      let activeOrigRefIdx = 0;
      elOrigRefImg?.addEventListener('error', () => {
        if (!elOrigRefImg.getAttribute('src')) return;
        elOrigRefImg.hidden = true;
        if (elOrigRefEmpty) {
          elOrigRefEmpty.textContent =
            'Không thể tải ảnh trang sách gốc này. Vui lòng thử lại hoặc dùng bản vẽ kỹ thuật 2D.';
          elOrigRefEmpty.hidden = false;
        }
        if (elOrigRefZoom) elOrigRefZoom.disabled = true;
      });
      ${fnDisplay}
      ${fnApplyZoom}
      ${fnRenderOrig}
      ${fnOpenOrig}
      return {
        setKitCtx: (c) => { activeKitCtx = c; },
        applyOrigRefZoom,
        renderOrigRefPageByIndex,
        openOrigRefModal
      };
      `
    )({
      activeKitCtx: {
        hasManualScans: true,
        manualPages: [{ key: 'sec1', num: 1, title: 'Sec 1' }],
        manualUrlMap: { sec1: '/manuals/sec1.webp' },
        stepById: new Map(),
        kit: { id: 'rx93-nu-verka', kitName: 'RX-93 ν Gundam' }
      },
      escapeHtml,
      getSafeManualUrl: (m, k) => m[k] || '',
      elOrigRefModal,
      elOrigRefTitle,
      elOrigRefSelect,
      elOrigRefPrev,
      elOrigRefNext,
      elOrigRefZoom,
      elOrigRefZoomVal,
      elOrigRefImg,
      elOrigRefEmpty,
      ORIG_REF_DEFAULT_EMPTY_TEXT,
      document: { documentElement: { style: { setProperty() {} } } }
    });

    // 1. Open on scan kit, zoom to 220%, then simulate 404 image error
    modalApi.openOrigRefModal('sec1');
    modalApi.applyOrigRefZoom(220);
    expect(elOrigRefZoom.value).toBe('220');
    expect(elOrigRefZoom.disabled).toBe(false);
    listeners.error();
    expect(elOrigRefImg.hidden).toBe(true);
    expect(elOrigRefEmpty.hidden).toBe(false);
    expect(elOrigRefEmpty.textContent).toContain('Không thể tải ảnh');
    expect(elOrigRefZoom.disabled).toBe(true);

    // 2. Switch to non-scan kit (RX-78) -> zoom resets to 100%, disabled, real kit name, default copy restored
    modalApi.setKitCtx({
      hasManualScans: false,
      manualPages: [],
      manualUrlMap: {},
      stepById: new Map(),
      kit: { id: 'rx78-beyond-global', kitName: 'Bandai HGUC 1/144 RX-78-2 Gundam [Beyond Global]' }
    });
    modalApi.openOrigRefModal();
    expect(elOrigRefTitle.textContent).toContain('RX-78-2');
    expect(elOrigRefTitle.textContent).not.toContain('undefined');
    expect(elOrigRefZoom.value).toBe('100');
    expect(elOrigRefZoomVal.textContent).toBe('100%');
    expect(elOrigRefZoom.disabled).toBe(true);
    expect(elOrigRefEmpty.textContent).toBe(ORIG_REF_DEFAULT_EMPTY_TEXT);
    expect(elOrigRefEmpty.hidden).toBe(false);
  });

  // ==========================================================================
  // T5-12 (C2-GAP-06): Per-Kit Persistence & Sanitization of checked2DParts
  // ==========================================================================
  test('T5-12 (C2-GAP-06): checked2DParts persists cleanly per kit, strips XSS/prototype entries, and wires persistLocalState on [data-part-check]', () => {
    const store = createMemoryStorage();
    const ok = saveKitLocalState(
      'rx93-nu-verka',
      {
        checked2DParts: [
          '1-1:A1:7',
          '1-1:G5:6',
          '1-1:A1:7', // duplicate
          '__proto__',
          'constructor:A1:1',
          '<script>alert(1)</script>',
          '1-1:A1:7:extra',
          'bad key:A1:1',
          123,
          null
        ]
      },
      store
    );
    expect(ok).toBe(true);

    const loadedRx93 = loadKitLocalState('rx93-nu-verka', {}, store);
    expect(loadedRx93.checked2DParts).toEqual(['1-1:A1:7', '1-1:G5:6']);
    expect(loadedRx93.checked2DParts).not.toContain('__proto__');
    expect(loadedRx93.checked2DParts).not.toContain('constructor:A1:1');
    expect(loadedRx93.checked2DParts.some((x) => x.includes('<script>'))).toBe(false);

    // Isolated from rx78-beyond-global
    saveKitLocalState('rx78-beyond-global', { checked2DParts: new Set(['7-3:SB-13:1']) }, store);
    expect(loadKitLocalState('rx78-beyond-global', {}, store).checked2DParts).toEqual(['7-3:SB-13:1']);
    expect(loadKitLocalState('rx93-nu-verka', {}, store).checked2DParts).not.toContain('7-3:SB-13:1');

    // Enforces 2000-entry cap
    const huge = Array.from({ length: 2500 }, (_, i) => `1-1:A1:${i + 1}`);
    expect(sanitizeKitLocalState({ checked2DParts: huge }).checked2DParts.length).toBe(2000);

    // Structural wiring in src/client.js
    const fnPersist = stripJsComments(extractFnDecl(CLIENT_SRC, 'function persistLocalState('));
    const fnHydrate = stripJsComments(extractFnDecl(CLIENT_SRC, 'function hydrateKitLocalState('));
    expect(fnPersist).toContain('checked2DParts: Array.from(state.checked2DParts)');
    expect(fnHydrate).toContain('state.checked2DParts = new Set(clean.checked2DParts || [])');
    expect(extractHandlerSlice(CLIENT_SRC, "t.matches('[data-part-check]')", 420)).toContain('persistLocalState()');
  });

  // ==========================================================================
  // T5-13 (C2-GAP-07): Mobile .pdf-outline-sidebar Instant Visibility Transition
  // ==========================================================================
  test('T5-13 (C2-GAP-07): docs-runners.css maintains balanced 253 braces and sets visibility 0s on mobile .pdf-outline-sidebar.is-drawer-open', () => {
    const openCount = (DOCS_RUNNERS_CSS.match(/\{/g) || []).length;
    const closeCount = (DOCS_RUNNERS_CSS.match(/\}/g) || []).length;
    expect(openCount).toBe(253);
    expect(closeCount).toBe(253);

    const noComments = DOCS_RUNNERS_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
    const mediaIdx = noComments.indexOf('@media (max-width: 1024px)');
    expect(mediaIdx).toBeGreaterThan(-1);
    const mobileBlock = noComments.slice(mediaIdx, mediaIdx + 900);

    const closedMatch = mobileBlock.match(/\.pdf-outline-sidebar\s*\{([^}]*)\}/);
    const openMatch = mobileBlock.match(/\.pdf-outline-sidebar\.is-drawer-open\s*\{([^}]*)\}/);
    expect(closedMatch).not.toBeNull();
    expect(openMatch).not.toBeNull();
    expect(closedMatch[1]).toMatch(/transition\s*:[^;]*visibility\s+0s\s+linear\s+220ms\b/);
    expect(openMatch[1]).toMatch(/transition\s*:[^;]*visibility\s+0s\b/);
    expect(openMatch[1]).not.toMatch(/visibility\s+0s\s+linear\s+220ms\b/);
  });

  // ==========================================================================
  // T5-14 (C2-GAP-08): firebaseClient.js Rejects __proto__/constructor/prototype
  // ==========================================================================
  test('T5-14 (C2-GAP-08): firebaseClient rejects __proto__, constructor, and prototype across normalizeKitId, parseKitIdFromSessionDocId, and normalizeKitSessionsSnapshot', () => {
    for (const bad of ['__proto__', 'constructor', 'prototype', 'CONSTRUCTOR', 'Prototype']) {
      expect(normalizeFirebaseKitId(bad)).toBeNull();
    }
    expect(parseKitIdFromSessionDocId('constructor_uid1', 'uid1')).toBeNull();
    expect(parseKitIdFromSessionDocId('prototype_uid1', 'uid1')).toBeNull();
    expect(parseKitIdFromSessionDocId('__proto___uid1', 'uid1')).toBeNull();
    expect(parseKitIdFromSessionDocId('constructor_uid1')).toBeNull();
    expect(parseKitIdFromSessionDocId('prototype_uid1')).toBeNull();

    const snap = normalizeKitSessionsSnapshot(
      [
        { id: 'constructor_uid1', data: () => ({ ownerId: 'uid1', currentStep: '1-1' }) },
        { id: 'prototype_uid1', data: () => ({ ownerId: 'uid1', currentStep: '1-1' }) },
        { id: '__proto___uid1', data: () => ({ ownerId: 'uid1', currentStep: '1-1' }) },
        { id: 'rx93_uid1', data: () => ({ ownerId: 'uid1', currentStep: '2-1' }) },
        { id: 'rx78-beyond-global_uid1', data: () => ({ ownerId: 'uid1', currentStep: '3-1' }) }
      ],
      'uid1'
    );
    expect(Object.keys(snap.sessionsByKitId).sort()).toEqual(['rx78-beyond-global', 'rx93-nu-verka']);
    expect(Object.prototype.hasOwnProperty.call(snap.sessionsByKitId, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(snap.sessionsByKitId, 'prototype')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(snap.sessionsByKitId, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(snap.docIdsByKitId, 'constructor')).toBe(false);
  });

  // ==========================================================================
  // T5-15 (C2-GAP-09): Express server.js Trailing-Dot & Lone-Dot 404 Guard
  // ==========================================================================
  test('T5-15 (C2-GAP-09): server.js returns strict 404 (no-store) on trailing-dot filenames & lone-dot segments while serving valid dotted SPA routes 200 text/html', async () => {
    const app = require('../../server.js');
    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const { port } = server.address();
    try {
      const must404 = [
        '/server.js.',
        '/package.json.',
        '/kit/rx93-nu-verka/kit.json.',
        '/kit/rx93-nu-verka/bundle.js.',
        '/%2e',
        '/kit/rx93-nu-verka/.',
        '/kit/rx93-nu-verka/./step',
        '/kit/rx93-nu-verka/foo./bar'
      ];
      for (const p of must404) {
        const res = await httpGetRaw(port, p);
        expect(res.status, `Expected 404 for ${p}`).toBe(404);
        expect(String(res.headers['cache-control'] || '')).toContain('no-store');
      }

      const must200Html = [
        '/',
        '/kit/rx93-nu-verka',
        '/kit/rx93-ver.ka',
        '/kit/rx93-nu-verka/step/1.1'
      ];
      for (const p of must200Html) {
        const res = await httpGetRaw(port, p);
        expect(res.status, `Expected 200 for ${p}`).toBe(200);
        expect(String(res.headers['content-type'] || '')).toContain('text/html');
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  // ==========================================================================
  // T5-16 (C2-GAP-10): Circled-Digit Normalization in searchPartsAcrossSteps
  // ==========================================================================
  test('T5-16 (C2-GAP-10): searchPartsAcrossSteps resolves Unicode circled-digit part queries across rx93, rx78, snaa, and koto under 50ms ReDoS SLA', () => {
    const rx93Ctx = buildKitRuntimeContext(loadRawKitJson('rx93-nu-verka'));
    const rx78Ctx = buildKitRuntimeContext(loadRawKitJson('rx78-beyond-global'));
    const snaaCtx = buildKitRuntimeContext(loadRawKitJson('snaa-yr04-lancelot'));
    const kotoCtx = buildKitRuntimeContext(loadRawKitJson('koto-fa001-stylet-xf3'));

    const r1 = searchPartsAcrossSteps('A1⑦', rx93Ctx.wfSteps, rx93Ctx.runners, rx93Ctx.validExtraSet);
    expect(r1.isPartQuery).toBe(true);
    expect(r1.matchedParts[0]?.key).toBe('A1-7');
    expect(r1.matchedParts[0]?.steps.some((s) => s.step === '1-1')).toBe(true);

    const r2 = searchPartsAcrossSteps('G1㉖', rx93Ctx.wfSteps, rx93Ctx.runners, rx93Ctx.validExtraSet);
    expect(r2.isPartQuery).toBe(true);
    expect(r2.matchedParts[0]?.key).toBe('G1-26');
    expect(r2.matchedParts[0]?.steps.some((s) => s.step === '1-3')).toBe(true);

    const r3 = searchPartsAcrossSteps('SB-13①', rx78Ctx.wfSteps, rx78Ctx.runners, rx78Ctx.validExtraSet);
    expect(r3.isPartQuery).toBe(true);
    expect(r3.matchedParts[0]?.key).toBe('SB-13-1');
    expect(r3.matchedParts[0]?.steps.some((s) => s.step === '7-3')).toBe(true);

    const r4 = searchPartsAcrossSteps('FA-CORE①', kotoCtx.wfSteps, kotoCtx.runners, kotoCtx.validExtraSet);
    expect(r4.isPartQuery).toBe(true);
    expect(r4.matchedParts[0]?.key).toBe('FA-CORE-1');

    const r5 = searchPartsAcrossSteps('A①', snaaCtx.wfSteps, snaaCtx.runners, snaaCtx.validExtraSet);
    expect(r5.isPartQuery).toBe(true);
    expect(r5.matchedParts[0]?.key).toBe('A-1');

    // Upper range circled digits (⓪, ㊱..㊿) and ReDoS SLA on circled-digit spam
    const fnNormRaw = extractFnDecl(CLIENT_SRC, 'function normalizeCircledDigitsForSearch(');
    const normalizeCircled = new Function(`${fnNormRaw}; return normalizeCircledDigitsForSearch;`)();
    expect(normalizeCircled('A1⓪')).toBe('A1(0)');
    expect(normalizeCircled('A1①')).toBe('A1(1)');
    expect(normalizeCircled('A1⑳')).toBe('A1(20)');
    expect(normalizeCircled('A1㉑')).toBe('A1(21)');
    expect(normalizeCircled('A1㉟')).toBe('A1(35)');
    expect(normalizeCircled('A1㊱')).toBe('A1(36)');
    expect(normalizeCircled('A1㊿')).toBe('A1(50)');

    const t0 = performance.now();
    const spam64 = searchPartsAcrossSteps('①'.repeat(64), rx93Ctx.wfSteps, rx93Ctx.runners);
    const spam5k = searchPartsAcrossSteps('①'.repeat(5000), rx93Ctx.wfSteps, rx93Ctx.runners);
    expect(performance.now() - t0).toBeLessThan(50);
    expect(spam64.isPartQuery).toBe(false);
    expect(spam5k.isPartQuery).toBe(false);
  });

  // ==========================================================================
  // T5-17 (C2-GAP-11): #runnerZoomModal Inspect Checkbox Label .is-checked Sync
  // ==========================================================================
  test('T5-17 (C2-GAP-11): setRunnerItemInspected syncs .is-checked on #runnerZoomModal .runner-inspect-chk label', () => {
    const fnInspectRaw = extractFnDecl(CLIENT_SRC, 'function setRunnerItemInspected(');
    expect(stripJsComments(fnInspectRaw)).toContain(
      "modalChk.closest('.runner-inspect-chk')?.classList.toggle('is-checked', Boolean(checked))"
    );

    // Live behavioral execution of extracted setRunnerItemInspected
    const modalLabelClasses = new Set();
    const modalLabel = {
      classList: {
        toggle(cls, force) {
          if (force) modalLabelClasses.add(cls);
          else modalLabelClasses.delete(cls);
        }
      }
    };
    const modalChk = {
      checked: false,
      closest(sel) {
        return sel === '.runner-inspect-chk' ? modalLabel : null;
      }
    };

    const runInspect = new Function(
      'env',
      `
      const { activeKitCtx, state, updateRunnerInspectionHeaderUI, escapeAttrVal, elRunnerCardsGrid, document, persistLocalState } = env;
      ${fnInspectRaw}
      return setRunnerItemInspected;
      `
    )({
      activeKitCtx: {
        validPlasticRunnerSet: new Set(['A1']),
        validExtraSet: new Set()
      },
      state: {
        inspectedRunners: new Set(),
        inspectedExtras: new Set()
      },
      updateRunnerInspectionHeaderUI: () => {},
      escapeAttrVal: (v) => String(v),
      elRunnerCardsGrid: null,
      document: {
        querySelector: (sel) => (sel === '[data-runner-modal-inspect="A1"]' ? modalChk : null)
      },
      persistLocalState: () => {}
    });

    runInspect('A1', true);
    expect(modalChk.checked).toBe(true);
    expect(modalLabelClasses.has('is-checked')).toBe(true);

    runInspect('A1', false);
    expect(modalChk.checked).toBe(false);
    expect(modalLabelClasses.has('is-checked')).toBe(false);
  });

  // ==========================================================================
  // FRESH-C1-1 (Iter 2): Post-Recovery Zombie 'cinema' Regression Lock
  // ==========================================================================
  test('FRESH-C1-1: handleWebGLContextLost during Full Cinema resets stageMode to assemble, syncs sidebar/camera/explainBar, and restores 3D & Funnel Attack cleanly on webglcontextrestored', () => {
    const fnStopRecRaw = extractFnDecl(CLIENT_SRC, 'function stopCanvasVideoRecording(');
    const fnStopCinemaRaw = extractFnDecl(CLIENT_SRC, 'function stopCinemaMode(');
    const fnLostRaw = extractFnDecl(CLIENT_SRC, 'function handleWebGLContextLost(');
    const fnRestoredRaw = extractFnDecl(CLIENT_SRC, 'function handleWebGLContextRestored(');
    const fnToggleFunnelRaw = extractFnDecl(CLIENT_SRC, 'function toggleFunnelAttackMode(');

    expect(fnStopCinemaRaw.length).toBeGreaterThan(200);
    expect(fnLostRaw.length).toBeGreaterThan(100);
    expect(fnRestoredRaw.length).toBeGreaterThan(150);
    expect(fnToggleFunnelRaw.length).toBeGreaterThan(100);

    const events = [];
    const mockRecorder = {
      state: 'recording',
      stop() {
        events.push('recorder.stop');
        this.state = 'inactive';
      }
    };
    const timeline = Array.from({ length: 20 }, (_, i) => ({
      id: i === 16 ? '3-11' : `1-${i + 1}`,
      step: i === 16 ? '3-11' : `1-${i + 1}`
    }));

    const harness = new Function(
      'events',
      'timeline',
      'mockRecorder',
      `
      const state = {
        recording: true,
        cinemaMode: 'full',
        cinemaPaused: false,
        cinemaUserCam: false,
        cinemaHoldTimer: 0,
        cinemaShowcaseTimer: 0,
        stageMode: 'cinema',
        stageViewMode: 'cinema',
        playing: false,
        currentIndex: 0,
        timeline,
        subAssemblyOnly: false,
        isolateStep: false,
        funnelAttack: false,
        autoOrbit: false,
        _preCinemaSnapshot: {
          stepId: '3-11',
          currentIndex: 16,
          subAssemblyOnly: true,
          isolateStep: false,
          funnelAttack: false
        }
      };
      let videoRecorder = mockRecorder;
      let recordCanvas = {};
      let recordCtx = {};
      let webglReady = true;
      let webglError = null;
      let renderer = { id: 'ctx-1' };
      const controls = { autoRotate: true, autoRotateSpeed: 0.95 };
      const elExplainBar = { hidden: false };
      const activeKitCtx = { id: 'rx93-nu-verka' };
      const activeKit3DBundle = { kitId: 'rx93-nu-verka' };
      const gundamParts = [{ step: '3-11' }];
      const activeTimelineStepRank = new Map(timeline.map((it, idx) => [it.step, idx]));

      const closeStudioPopover = () => events.push('closeStudioPopover');
      const sync3DColorAndXrayEngine = () => events.push('sync3DColorAndXrayEngine');
      const sync3DDecalEngine = () => events.push('sync3DDecalEngine');
      const focusCameraForCurrentStep = (imm) => events.push(['focusCameraForCurrentStep', imm, state.stageMode, state.timeline[state.currentIndex]?.step]);
      const prepare3DForActiveItem = () => events.push(['prepare3DForActiveItem', state.stageMode, state.timeline[state.currentIndex]?.step]);
      const renderTimelineSidebar = () => events.push(['renderTimelineSidebar', state.timeline[state.currentIndex]?.step]);
      const renderActiveStepDetails = () => events.push(['renderActiveStepDetails', state.timeline[state.currentIndex]?.step]);
      const syncWorkshopSwitchesUI = () => events.push(['syncWorkshopSwitchesUI', state.stageMode, state.cinemaMode]);
      const renderWorkshopExplainBar = (topic, opts) => events.push(['renderWorkshopExplainBar', topic, opts]);
      const syncViewportAndRepaint = () => events.push(['syncViewportAndRepaint', state.stageMode]);
      const updateTimelineBarUI = () => events.push(['updateTimelineBarUI', state.recording, state.playing, state.stageMode]);
      const updateFloatingLabels = (arr) => events.push(['updateFloatingLabels', arr.length]);
      const showWebGLStatus = (mode, msg) => events.push(['showWebGLStatus', mode, msg]);
      const hideWebGLStatus = () => events.push('hideWebGLStatus');
      const createWebGLRendererSafe = () => ({ id: 'ctx-recreated' });
      const bindCanvasContextListeners = () => events.push('bindCanvasContextListeners');
      const installStudioEnvironment = () => events.push('installStudioEnvironment');
      const rebuild3DModelForActiveKit = () => events.push('rebuild3DModelForActiveKit');
      const handleResize = () => events.push('handleResize');
      const renderStudioImmediate = () => events.push(['renderStudioImmediate', state.stageMode, state.timeline[state.currentIndex]?.step]);
      const getSpecialDeployReadyRank = () => 90;
      const setStageMode = (m, opts) => {
        events.push(['setStageMode', m, opts]);
        state.stageMode = m;
        state.stageViewMode = m;
      };
      const persistLocalState = () => events.push('persistLocalState');

      ${fnStopRecRaw}
      ${fnStopCinemaRaw}
      ${fnLostRaw}
      ${fnRestoredRaw}
      ${fnToggleFunnelRaw}

      return {
        handleWebGLContextLost,
        handleWebGLContextRestored,
        toggleFunnelAttackMode,
        getState: () => ({ ...state, webglReady, autoRotate: controls.autoRotate })
      };
      `
    )(events, timeline, mockRecorder);

    // 1. Trigger WebGL context loss mid-Full Cinema + recording
    let prevented = false;
    harness.handleWebGLContextLost({ preventDefault() { prevented = true; } });
    expect(prevented).toBe(true);

    const afterLost = harness.getState();
    expect(afterLost.webglReady).toBe(false);
    expect(afterLost.recording).toBe(false);
    expect(afterLost.cinemaMode).toBeNull();
    expect(afterLost.playing).toBe(false);
    expect(afterLost.stageMode).toBe('assemble');
    expect(afterLost.stageViewMode).toBe('assemble');
    expect(afterLost.currentIndex).toBe(16);
    expect(afterLost.subAssemblyOnly).toBe(true);
    expect(afterLost._preCinemaSnapshot).toBeNull();
    expect(afterLost.autoRotate).toBe(false);
    expect(events).toContain('recorder.stop');
    expect(events.some((e) => Array.isArray(e) && e[0] === 'renderTimelineSidebar' && e[1] === '3-11')).toBe(true);
    expect(events.some((e) => Array.isArray(e) && e[0] === 'renderActiveStepDetails' && e[1] === '3-11')).toBe(true);
    expect(events.some((e) => Array.isArray(e) && e[0] === 'focusCameraForCurrentStep' && e[1] === true && e[2] === 'assemble' && e[3] === '3-11')).toBe(true);
    expect(events.some((e) => Array.isArray(e) && e[0] === 'syncWorkshopSwitchesUI' && e[1] === 'assemble' && e[2] === null)).toBe(true);
    expect(events.some((e) => Array.isArray(e) && e[0] === 'renderWorkshopExplainBar' && e[1] === 'stage_assemble' && e[2]?.skipViewportSync === true)).toBe(true);
    expect(events.some((e) => Array.isArray(e) && e[0] === 'updateFloatingLabels' && e[1] === 0)).toBe(true);
    // Must not call WebGL viewport repaint while lost
    expect(events.some((e) => Array.isArray(e) && e[0] === 'syncViewportAndRepaint')).toBe(false);

    // 2. Trigger automatic webglcontextrestored (gundamParts.length > 0 else-branch)
    events.length = 0;
    harness.handleWebGLContextRestored();
    const afterRestore = harness.getState();
    expect(afterRestore.webglReady).toBe(true);
    expect(afterRestore.stageMode).toBe('assemble');
    expect(afterRestore.cinemaMode).toBeNull();
    expect(afterRestore.currentIndex).toBe(16);
    expect(events).toContain('sync3DColorAndXrayEngine');
    expect(events).toContain('sync3DDecalEngine');
    expect(events.some((e) => Array.isArray(e) && e[0] === 'focusCameraForCurrentStep' && e[1] === true && e[3] === '3-11')).toBe(true);
    expect(events.some((e) => Array.isArray(e) && e[0] === 'prepare3DForActiveItem' && e[1] === 'assemble' && e[2] === '3-11')).toBe(true);
    expect(events).toContain('handleResize');
    expect(events.some((e) => Array.isArray(e) && e[0] === 'renderStudioImmediate' && e[1] === 'assemble' && e[2] === '3-11')).toBe(true);
    expect(events).toContain('hideWebGLStatus');

    // 3. Clicking Funnel Attack post-recovery promotes assemble -> fullkit so 12 funnels deploy
    events.length = 0;
    harness.toggleFunnelAttackMode();
    const afterFunnel = harness.getState();
    expect(afterFunnel.funnelAttack).toBe(true);
    expect(afterFunnel.stageMode).toBe('fullkit');
    expect(events.some((e) => Array.isArray(e) && e[0] === 'setStageMode' && e[1] === 'fullkit')).toBe(true);
  });

  // ==========================================================================
  // FRESH-C1-2 & Caveat 3 (Iter 2): stopCinemaMode({ skipStageRestore: true }),
  // #animScrubber Stage/Cinema Exit, Last-Step Completion, & Fullkit/DecalPass Switch
  // ==========================================================================
  test('FRESH-C1-2 & Caveat 3: stopCinemaMode syncs sidebar on snapshot restore, #animScrubber restores 3D/camera without clobbering scrub value, and final-step completion exits cinema to assemble', () => {
    const fnStopRecRaw = extractFnDecl(CLIENT_SRC, 'function stopCanvasVideoRecording(');
    const fnStopCinemaRaw = extractFnDecl(CLIENT_SRC, 'function stopCinemaMode(');
    const fnSetStageRaw = extractFnDecl(CLIENT_SRC, 'function setStageMode(');
    const fnCompleteRaw = extractFnDecl(CLIENT_SRC, 'function completeCurrentStepAndAdvance(');

    // Extract verbatim elProgressSlider 'input' handler body
    const sliderAnchor = "elProgressSlider?.addEventListener('input', () => {";
    const sliderStart = CLIENT_SRC.indexOf(sliderAnchor);
    expect(sliderStart).toBeGreaterThan(-1);
    const braceStart = CLIENT_SRC.indexOf('{', sliderStart);
    let depth = 0;
    let braceEnd = -1;
    for (let i = braceStart; i < CLIENT_SRC.length; i++) {
      if (CLIENT_SRC[i] === '{') depth += 1;
      else if (CLIENT_SRC[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          braceEnd = i;
          break;
        }
      }
    }
    expect(braceEnd).toBeGreaterThan(braceStart);
    const sliderBody = CLIENT_SRC.slice(braceStart + 1, braceEnd);

    const timeline = Array.from({ length: 20 }, (_, i) => ({
      id: i === 16 ? '3-11' : i === 19 ? '6-4' : `1-${i + 1}`,
      step: i === 16 ? '3-11' : i === 19 ? '6-4' : `1-${i + 1}`
    }));

    function makeHarness(initialOverrides = {}) {
      const events = [];
      const elProgressSlider = { value: '20' };
      const elExplainBar = { hidden: false };
      const completed = new Set();

      const h = new Function(
        'THREE',
        'events',
        'timeline',
        'elProgressSlider',
        'elExplainBar',
        'completed',
        'initialOverrides',
        `
        const state = Object.assign({
          recording: false,
          cinemaMode: 'full',
          cinemaPaused: false,
          cinemaUserCam: false,
          cinemaHoldTimer: 0,
          cinemaShowcaseTimer: 0,
          stageMode: 'cinema',
          stageViewMode: 'cinema',
          decalMode: 'step',
          activeDecalZone: 'DZ-01',
          playing: false,
          progress: 0.02,
          currentIndex: 0,
          timeline,
          subAssemblyOnly: false,
          isolateStep: false,
          funnelAttack: false,
          autoOrbit: false,
          _preCinemaSnapshot: {
            stepId: '3-11',
            currentIndex: 16,
            subAssemblyOnly: true,
            isolateStep: false,
            funnelAttack: false
          }
        }, initialOverrides);

        let videoRecorder = null;
        let recordCanvas = null;
        let recordCtx = null;
        const controls = { autoRotate: true, autoRotateSpeed: 0.95 };
        const activeKitCtx = {
          id: 'snaa-yr04-lancelot',
          kit: { id: 'snaa-yr04-lancelot', shortName: 'SNAA Lancelot' },
          validDecalZoneSet: new Set(['DZ-01'])
        };
        const getKitDisplayName = (k) => k?.shortName || k?.id || 'Kit';
        const closeStudioPopover = () => events.push('closeStudioPopover');
        const sync3DDecalEngine = () => events.push(['sync3DDecalEngine', state.stageMode]);
        const focusCameraForCurrentStep = (imm) => events.push(['focusCameraForCurrentStep', imm, state.stageMode, state.timeline[state.currentIndex]?.step]);
        const focusCameraOnDecalZone = (z, imm) => events.push(['focusCameraOnDecalZone', z, imm]);
        const prepare3DForActiveItem = () => events.push(['prepare3DForActiveItem', state.stageMode, state.timeline[state.currentIndex]?.step]);
        const renderTimelineSidebar = () => events.push(['renderTimelineSidebar', state.timeline[state.currentIndex]?.step]);
        const renderActiveStepDetails = () => {
          events.push(['renderActiveStepDetails', state.timeline[state.currentIndex]?.step]);
          // Mimics real renderActiveStepDetails -> updateProgressReadout overwriting slider value with current state.progress
          elProgressSlider.value = String(Math.round(state.progress * 100));
        };
        const syncWorkshopSwitchesUI = () => events.push(['syncWorkshopSwitchesUI', state.stageMode, state.cinemaMode]);
        const renderWorkshopExplainBar = (topic, opts) => events.push(['renderWorkshopExplainBar', topic, opts]);
        const syncViewportAndRepaint = () => events.push(['syncViewportAndRepaint', state.stageMode, state.progress]);
        const renderStudioImmediate = () => events.push(['renderStudioImmediate', state.stageMode, state.progress]);
        const updateProgressReadout = () => {
          elProgressSlider.value = String(Math.round(state.progress * 100));
          events.push(['updateProgressReadout', state.progress]);
        };
        const updateTimelineBarUI = () => events.push(['updateTimelineBarUI', state.stageMode, state.playing, state.progress]);
        const setDecalMode = (m) => { state.decalMode = m; events.push(['setDecalMode', m]); };
        const startCinemaMode = () => events.push('startCinemaMode');
        const setStepCompleted = (id, v) => { if (v) completed.add(id); events.push(['setStepCompleted', id, v]); };
        const selectStepIndex = (idx, reset) => { state.currentIndex = idx; events.push(['selectStepIndex', idx, reset]); };
        const showToast = (msg) => events.push(['showToast', msg]);
        const persistLocalState = () => events.push('persistLocalState');

        ${fnStopRecRaw}
        ${fnStopCinemaRaw}
        ${fnSetStageRaw}
        ${fnCompleteRaw}

        function triggerSliderInput() {
          ${sliderBody}
        }

        return {
          setStageMode,
          completeCurrentStepAndAdvance,
          triggerSliderInput,
          getState: () => ({ ...state }),
          getSliderVal: () => elProgressSlider.value
        };
        `
      )(THREE, events, timeline, elProgressSlider, elExplainBar, completed, initialOverrides);

      return { h, events, elProgressSlider, completed };
    }

    // Sub-case 1 (Caveat 3): setStageMode('fullkit') & setStageMode('decal_pass') during Full Cinema syncs Right Panel back to 3-11
    for (const targetStage of ['fullkit', 'decal_pass']) {
      const { h, events } = makeHarness();
      h.setStageMode(targetStage);
      const st = h.getState();
      expect(st.cinemaMode).toBeNull();
      expect(st.stageMode).toBe(targetStage);
      expect(st.currentIndex).toBe(16);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'renderTimelineSidebar' && e[1] === '3-11')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'renderActiveStepDetails' && e[1] === '3-11')).toBe(true);
    }

    // Sub-case 2 (Repro A): Scrubbing #animScrubber to 20% during Full Cinema preserves 0.20, restores 3-11 sidebar/3D/camera
    {
      const { h, events, elProgressSlider } = makeHarness({ progress: 0.02 });
      elProgressSlider.value = '20';
      h.triggerSliderInput();
      const st = h.getState();
      expect(st.cinemaMode).toBeNull();
      expect(st.stageMode).toBe('assemble');
      expect(st.stageViewMode).toBe('assemble');
      expect(st.currentIndex).toBe(16);
      expect(st.progress).toBeCloseTo(0.2, 6);
      expect(h.getSliderVal()).toBe('20');
      expect(events.some((e) => Array.isArray(e) && e[0] === 'renderTimelineSidebar' && e[1] === '3-11')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'renderActiveStepDetails' && e[1] === '3-11')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'focusCameraForCurrentStep' && e[1] === false && e[3] === '3-11')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'prepare3DForActiveItem' && e[1] === 'assemble' && e[2] === '3-11')).toBe(true);
      const idxTimeline = events.findIndex((e) => Array.isArray(e) && e[0] === 'updateTimelineBarUI');
      const idxRepaint = events.findIndex((e) => Array.isArray(e) && e[0] === 'syncViewportAndRepaint');
      expect(idxTimeline).toBeGreaterThan(-1);
      expect(idxRepaint).toBeGreaterThan(idxTimeline);
    }

    // Sub-case 3 (Repro B): Scrubbing #animScrubber to 50% to exit decal_pass restores camera & 3D for Step 3-11
    {
      const { h, events, elProgressSlider } = makeHarness({
        cinemaMode: null,
        stageMode: 'decal_pass',
        stageViewMode: 'decal_pass',
        currentIndex: 16,
        _preCinemaSnapshot: null
      });
      elProgressSlider.value = '50';
      h.triggerSliderInput();
      const st = h.getState();
      expect(st.stageMode).toBe('assemble');
      expect(st.progress).toBeCloseTo(0.5, 6);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'focusCameraForCurrentStep' && e[1] === false && e[2] === 'assemble' && e[3] === '3-11')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'prepare3DForActiveItem' && e[1] === 'assemble' && e[2] === '3-11')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'syncViewportAndRepaint' && e[1] === 'assemble')).toBe(true);
    }

    // Sub-case 4 (Repro C): Completing the final step (6-4, idx 19) during Full Cinema cleanly exits 'cinema' to 'assemble'
    {
      const { h, events, completed } = makeHarness({
        _preCinemaSnapshot: {
          stepId: '6-4',
          currentIndex: 19,
          subAssemblyOnly: true,
          isolateStep: false,
          funnelAttack: false
        }
      });
      h.completeCurrentStepAndAdvance();
      const st = h.getState();
      expect(st.cinemaMode).toBeNull();
      expect(st.stageMode).toBe('assemble');
      expect(st.stageViewMode).toBe('assemble');
      expect(st.currentIndex).toBe(19);
      expect(completed.has('6-4')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'focusCameraForCurrentStep' && e[1] === false && e[2] === 'assemble' && e[3] === '6-4')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'prepare3DForActiveItem' && e[1] === 'assemble' && e[2] === '6-4')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'syncWorkshopSwitchesUI' && e[1] === 'assemble' && e[2] === null)).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'renderWorkshopExplainBar' && e[1] === 'stage_assemble')).toBe(true);
      expect(events.some((e) => Array.isArray(e) && e[0] === 'syncViewportAndRepaint' && e[1] === 'assemble')).toBe(true);
    }
  });

  // ==========================================================================
  // FRESH-C1-3 (Iter 2): Synchronous t=0ms 0px² HUD Overlap on #btnTimelinePlay,
  // keydown 'r'/'R', & #btnExportWebm + onBreakpointChange Hygiene
  // ==========================================================================
  test('FRESH-C1-3: #btnTimelinePlay, keydown r/R, and #btnExportWebm unhide #animPhaseHint BEFORE renderStudioImmediate yielding 0.0px² overlap at t=0ms (and onBreakpointChange calls syncViewportAndRepaint)', async () => {
    const { syncFloatingPhaseBadge } = await import('../../src/ui/shell3dEnhancements.js');

    // 1. Structural ordering checks across Play, 'r'/'R', Export .webm, and onBreakpointChange
    const playSlice = extractHandlerSlice(CLIENT_SRC, "elPlayPauseBtn?.addEventListener('click'", 1100);
    const stepPlayPos = playSlice.indexOf("if (state.progress >= 0.99)");
    expect(stepPlayPos).toBeGreaterThan(-1);
    const stepPlayTail = playSlice.slice(stepPlayPos);
    const pUpdIdx = stepPlayTail.indexOf('updateTimelineBarUI()');
    const pRenIdx = stepPlayTail.indexOf('renderStudioImmediate()');
    expect(pUpdIdx).toBeGreaterThan(-1);
    expect(pRenIdx).toBeGreaterThan(pUpdIdx);

    const keyRSlice = extractHandlerSlice(CLIENT_SRC, "e.key === 'r' || e.key === 'R'", 360);
    const rUpdIdx = keyRSlice.indexOf('updateTimelineBarUI()');
    const rRenIdx = keyRSlice.indexOf('renderStudioImmediate()');
    expect(rUpdIdx).toBeGreaterThan(-1);
    expect(rRenIdx).toBeGreaterThan(rUpdIdx);

    const exportSlice = extractHandlerSlice(CLIENT_SRC, "elExportWebmBtn?.addEventListener('click'", 750);
    const eUpdIdx = exportSlice.indexOf('updateTimelineBarUI()');
    const eRenIdx = exportSlice.indexOf('renderStudioImmediate()');
    expect(eUpdIdx).toBeGreaterThan(-1);
    expect(eRenIdx).toBeGreaterThan(eUpdIdx);

    const bpSlice = extractHandlerSlice(CLIENT_SRC, 'const onBreakpointChange =', 120);
    expect(bpSlice).toContain('syncViewportAndRepaint()');

    // 2. Extract verbatim elPlayPauseBtn click handler, updateProgressReadout, updateTimelineBarUI,
    //    renderStudioImmediate, solveVerticalSpacing, and updateFloatingLabels
    const playAnchor = "elPlayPauseBtn?.addEventListener('click', () => {";
    const playStart = CLIENT_SRC.indexOf(playAnchor);
    const playBraceStart = CLIENT_SRC.indexOf('{', playStart);
    let pDepth = 0;
    let playBraceEnd = -1;
    for (let i = playBraceStart; i < CLIENT_SRC.length; i++) {
      if (CLIENT_SRC[i] === '{') pDepth += 1;
      else if (CLIENT_SRC[i] === '}') {
        pDepth -= 1;
        if (pDepth === 0) {
          playBraceEnd = i;
          break;
        }
      }
    }
    const playHandlerBody = CLIENT_SRC.slice(playBraceStart + 1, playBraceEnd);

    const fnUpdProgRaw = extractFnDecl(CLIENT_SRC, 'function updateProgressReadout(');
    const fnUpdBarRaw = extractFnDecl(CLIENT_SRC, 'function updateTimelineBarUI(');
    const fnRenderImmRaw = extractFnDecl(CLIENT_SRC, 'function renderStudioImmediate(');
    const fnSolveVertRaw = extractFnDecl(CLIENT_SRC, 'function solveVerticalSpacing(');
    const fnUpdateLabelsRaw = extractFnDecl(CLIENT_SRC, 'function updateFloatingLabels(');

    // 1440x900 viewport matching RX-93 Step 4-1 with #workshopExplainBar dismissed
    const vpRect = { left: 0, top: 88, right: 1124, bottom: 840, width: 1124, height: 752 };
    const viewportEl = { getBoundingClientRect: () => vpRect };
    const canvasEl = { getBoundingClientRect: () => vpRect };
    const camDockEl = {
      offsetHeight: 34.5,
      getBoundingClientRect: () => ({
        left: vpRect.right - 290,
        top: vpRect.bottom - 44.5,
        right: vpRect.right - 10,
        bottom: vpRect.bottom - 10,
        width: 280,
        height: 34.5
      })
    };
    const phaseEl = {
      hidden: true,
      textContent: '',
      classList: { toggle() {} },
      get offsetHeight() {
        return this.hidden ? 0 : 40.6;
      },
      getBoundingClientRect() {
        if (this.hidden) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
        return {
          left: vpRect.left + 10,
          top: vpRect.bottom - 50.6,
          right: vpRect.left + 350,
          bottom: vpRect.bottom - 10,
          width: 340,
          height: 40.6
        };
      }
    };
    const labelsLayer = { children: [], appendChild(el) { this.children.push(el); } };
    const leaderSvgEl = { attrs: {}, innerHTML: '', setAttribute(k, v) { this.attrs[k] = String(v); } };
    const docObj = {
      getElementById: (id) => (id === 'camPresetsDock' ? camDockEl : id === 'animPhaseHint' ? phaseEl : null),
      querySelectorAll: () => [],
      createElement: () => ({
        className: '',
        dataset: {},
        style: { display: '', transform: '' },
        offsetWidth: 72,
        innerHTML: '',
        addEventListener() {}
      })
    };

    const camera = new THREE.PerspectiveCamera(38, vpRect.width / vpRect.height, 0.08, 180);
    camera.position.set(0, 4.9, 4.5);
    camera.lookAt(0, 4.8, 0);
    camera.updateMatrixWorld();
    const controls = { target: new THREE.Vector3(0, 4.8, 0), autoRotate: false };
    const renderer = { render() {} };

    // Left-side parts projected near the bottom of viewport where #animPhaseHint sits
    const gundamParts = [
      { step: '4-1', label: 'A4(1)', runner: 'A4', seqOrder: 1, homeBoxCenter: new THREE.Vector3(-0.6, 4.4, 0), group: { position: new THREE.Vector3(-0.6, 4.4, 0) } },
      { step: '4-1', label: 'A4(4)', runner: 'A4', seqOrder: 2, homeBoxCenter: new THREE.Vector3(-0.5, 3.9, 0), group: { position: new THREE.Vector3(-0.5, 3.9, 0) } },
      { step: '4-1', label: 'A4(8)', runner: 'A4', seqOrder: 3, homeBoxCenter: new THREE.Vector3(-0.4, 3.45, 0), group: { position: new THREE.Vector3(-0.4, 3.45, 0) } },
      { step: '4-1', label: 'C1(2)', runner: 'C1', seqOrder: 4, homeBoxCenter: new THREE.Vector3(0.45, 4.4, 0), group: { position: new THREE.Vector3(0.45, 4.4, 0) } },
      { step: '4-1', label: 'C1(5)', runner: 'C1', seqOrder: 5, homeBoxCenter: new THREE.Vector3(0.55, 3.6, 0), group: { position: new THREE.Vector3(0.55, 3.6, 0) } }
    ];

    const keyRAnchor = "e.key === 'r' || e.key === 'R'";
    const keyRStart = CLIENT_SRC.indexOf(keyRAnchor);
    expect(keyRStart).toBeGreaterThan(-1);
    const keyRBraceStart = CLIENT_SRC.indexOf('{', keyRStart);
    let rDepth = 0;
    let keyRBraceEnd = -1;
    for (let i = keyRBraceStart; i < CLIENT_SRC.length; i++) {
      if (CLIENT_SRC[i] === '{') rDepth += 1;
      else if (CLIENT_SRC[i] === '}') {
        rDepth -= 1;
        if (rDepth === 0) {
          keyRBraceEnd = i;
          break;
        }
      }
    }
    expect(keyRBraceEnd).toBeGreaterThan(keyRBraceStart);
    const keyRHandlerBody = CLIENT_SRC.slice(keyRBraceStart + 1, keyRBraceEnd);

    const api = new Function(
      'env',
      `
      let {
        THREE, window, document, performance, sanitizeHexColor, escapeHtml, getRunnerHex,
        CIRCLED_NUM_MINI, NIP_PHASE_END, syncFloatingPhaseBadge, activeKitCtx, activeRoute, currentTheme,
        webglEngineInitialized, webglReady, webglError, scene, renderer, camera, controls, viewportEl, canvasEl, labelsLayer, leaderSvgEl,
        gundamParts, state, elPhaseHint, elProgressSlider, elProgressPct, elStepCounter,
        elPlayPauseBtn, elTimelineSpeedBtn, elTimelineRunnerCutsBtn, elExportWebmBtn
      } = env;
      const _tmpVecProj = new THREE.Vector3();
      const labelPool = [];
      let lastLeaderSvgMarkup = '';
      let lastLeaderViewBox = '';
      const ic = () => '';
      const isCurrentlyPlaying = () => Boolean((state.cinemaMode && !state.cinemaPaused) || state.playing);
      const stopCinemaMode = () => { state.cinemaMode = null; };
      const startCinemaMode = () => {};
      const setStageMode = (m) => { state.stageMode = m; state.stageViewMode = m; };
      const showWebGLStatus = () => {};
      const startCameraTransition = () => {};
      const renderWorkshopExplainBar = () => {};
      const syncViewportAndRepaint = () => renderStudioImmediate();
      function update3DSceneFrame() {
        updateFloatingLabels(state.showLabels ? gundamParts : []);
      }
      ${fnUpdProgRaw}
      ${fnUpdBarRaw}
      ${fnRenderImmRaw}
      ${fnSolveVertRaw}
      ${fnUpdateLabelsRaw}

      function clickPlayPause() {
        ${playHandlerBody}
      }
      function pressKeyR() {
        ${keyRHandlerBody}
      }
      return {
        clickPlayPause,
        pressKeyR,
        renderStudioImmediate,
        updateTimelineBarUI,
        getState: () => state,
        getVisibleBadges: () => labelPool.filter((b) => b.style.display !== 'none')
      };
      `
    )({
      THREE,
      window: { innerWidth: 1440, innerHeight: 900 },
      document: docObj,
      performance: { now: () => 1000 },
      sanitizeHexColor,
      escapeHtml,
      getRunnerHex: () => '#CBD5E1',
      CIRCLED_NUM_MINI: ['', '①', '②', '③', '④', '⑤'],
      NIP_PHASE_END: 0.28,
      syncFloatingPhaseBadge,
      activeKitCtx: { id: 'rx93-nu-verka' },
      activeRoute: 'workshop',
      currentTheme: 'light',
      webglEngineInitialized: true,
      webglReady: true,
      webglError: null,
      scene: {},
      renderer,
      camera,
      controls,
      viewportEl,
      canvasEl,
      labelsLayer,
      leaderSvgEl,
      gundamParts,
      state: {
        activeTab: 'studio',
        currentIndex: 0,
        timeline: [{ step: '4-1', parts: [['A4', '8', 1], ['C1', '5', 1]], microSteps: [{ label: 'Lắp giáp vai' }] }],
        showLabels: true,
        cinemaMode: null,
        cinemaPaused: false,
        cinemaUserCam: false,
        stageMode: 'assemble',
        stageViewMode: 'assemble',
        playbackScope: 'step',
        playing: false,
        recording: false,
        progress: 0.5,
        speed: 1,
        cinemaSpeed: 1,
        cinemaShowRunnerCuts: true,
        autoOrbit: false
      },
      elPhaseHint: phaseEl,
      elProgressSlider: { value: '50' },
      elProgressPct: { textContent: '50%' },
      elStepCounter: { textContent: '' },
      elPlayPauseBtn: { classList: { toggle() {} }, setAttribute() {}, innerHTML: '' },
      elTimelineSpeedBtn: { textContent: '' },
      elTimelineRunnerCutsBtn: null,
      elExportWebmBtn: null
    });

    const calcOverlap = (a, b) => {
      const ow = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const oh = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      return ow * oh;
    };
    const assertZeroOverlapWithHud = () => {
      const phRect = phaseEl.getBoundingClientRect();
      const dockRect = camDockEl.getBoundingClientRect();
      const visible = api.getVisibleBadges();
      expect(visible.length).toBe(5);
      for (const b of visible) {
        const m = b.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
        expect(m).not.toBeNull();
        const bx = Number(m[1]);
        const by = Number(m[2]);
        const abs = {
          left: vpRect.left + bx,
          top: vpRect.top + by - 11,
          right: vpRect.left + bx + 72,
          bottom: vpRect.top + by + 11
        };
        expect(calcOverlap(abs, phRect)).toBe(0);
        expect(calcOverlap(abs, dockRect)).toBe(0);
      }
    };

    // Baseline paused at progress = 50% (#animPhaseHint hidden)
    api.updateTimelineBarUI();
    api.renderStudioImmediate();
    expect(phaseEl.hidden).toBe(true);

    // Trigger #btnTimelinePlay at t = 0ms (zero rAF frames) -> #animPhaseHint visible, 0.0 px² overlap
    api.clickPlayPause();
    expect(api.getState().playing).toBe(true);
    expect(phaseEl.hidden).toBe(false);
    assertZeroOverlapWithHud();

    // Pause again, reset progress = 50%, then press 'r' at t = 0ms -> #animPhaseHint visible, 0.0 px² overlap
    api.clickPlayPause();
    expect(api.getState().playing).toBe(false);
    expect(phaseEl.hidden).toBe(true);
    api.getState().progress = 0.5;
    api.renderStudioImmediate();

    api.pressKeyR();
    expect(api.getState().playing).toBe(true);
    expect(api.getState().progress).toBe(0);
    expect(phaseEl.hidden).toBe(false);
    assertZeroOverlapWithHud();
  });
});
