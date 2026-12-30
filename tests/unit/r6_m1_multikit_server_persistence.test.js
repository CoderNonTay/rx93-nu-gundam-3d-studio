import { describe, expect, test, beforeAll, afterAll, beforeEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  RUNNER_VISUAL_CROPS,
  render2DAssemblyDiagramSVG
} from '../../src/manual2d.js';
import { VERIFIED_RUNNER_OVERRIDES } from '../../src/sculptParts.js';
import {
  KIT_INDEX_URL,
  DEFAULT_KIT_ID,
  STATE_STORAGE_PREFIX,
  LEGACY_RX93_STORAGE_KEY,
  THEME_STORAGE_KEY,
  DEFAULT_THEME,
  VALID_THEMES,
  REQUIRED_CATALOG_FIELDS,
  normalizeKitId as normalizeLoaderKitId,
  getKitStorageKey,
  resetKitLoaderCache,
  primeKitLoaderCache,
  fetchKitIndex,
  fetchKitData,
  buildManualUrlMap,
  sanitizeKitLocalState,
  readKitLocalProgressSummary,
  loadKitLocalState,
  saveKitLocalState,
  loadThemePreference,
  saveThemePreference
} from '../../src/kitLoader.js';
import {
  DEFAULT_KIT_ID as FB_DEFAULT_KIT_ID,
  LEGACY_RX93_PREFIX,
  DEFAULT_RX93_KIT_NAME,
  ALLOWED_FIRESTORE_KEYS,
  KIT_SLUG_RE,
  SAFE_STEP_ID_RE,
  SAFE_RUNNER_ID_RE,
  MULTI_KIT_RULES_PENDING_MESSAGE,
  RX93_VALID_STEP_IDS,
  RX93_VALID_RUNNER_IDS,
  OperationType,
  normalizeKitId as normalizeFirebaseKitId,
  isLegacyRx93Kit,
  getSessionDocId,
  parseKitIdFromSessionDocId,
  normalizeKitSessionsSnapshot,
  safeSliceUtf16,
  isPermissionDeniedError,
  sanitizeBuildSessionPayload,
  buildSafeBuildSessionDoc,
  subscribeUserBuildSession,
  saveBuildSessionProgress
} from '../../src/firebaseClient.js';

const require = createRequire(import.meta.url);
const app = require('../../server.js');

const ROOT_DIR = path.resolve(import.meta.dir, '../..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const KITS_DIR = path.join(PUBLIC_DIR, 'kits');
const MANUALS_DIR = path.join(PUBLIC_DIR, 'manuals');
const MANUAL2D_PATH = path.join(ROOT_DIR, 'src', 'manual2d.js');
const FIRESTORE_RULES_PATH = path.join(ROOT_DIR, 'firestore.rules');

const EXPECTED_KIT_IDS = [
  'rx93-nu-verka',
  'rx78-beyond-global',
  'mnq-xh05-aobing',
  'inera-ruling-type01',
  'snaa-yr04-lancelot',
  'koto-fa001-stylet-xf3'
];

const EXPECTED_TARGETS = {
  'rx93-nu-verka': { steps: 96, runners: 37, accessories: 3, pieces: 1037 },
  'rx78-beyond-global': { steps: 24, runners: 6, accessories: 1, pieces: 168 },
  'mnq-xh05-aobing': { steps: 28, runners: 12, accessories: 3, pieces: 312 },
  'inera-ruling-type01': { steps: 24, runners: 10, accessories: 2, pieces: 264 },
  'snaa-yr04-lancelot': { steps: 20, runners: 8, accessories: 1, pieces: 186 },
  'koto-fa001-stylet-xf3': { steps: 22, runners: 9, accessories: 1, pieces: 210 }
};

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
    keys() {
      return Array.from(map.keys());
    },
    snapshot() {
      return Object.fromEntries(map.entries());
    }
  };
}

function assertNoLoneSurrogates(str) {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = str.charCodeAt(i + 1);
      expect(next >= 0xDC00 && next <= 0xDFFF).toBe(true);
      i += 1;
    } else {
      expect(code >= 0xDC00 && code <= 0xDFFF).toBe(false);
    }
  }
}

// Independent 6-slot active desk LRU evaluator matching scripts/optimize_96_steps.py
function independentEvaluate6SlotLru(order, stepRunners) {
  const lastIdx = new Map();
  for (let i = 0; i < order.length; i += 1) {
    for (const r of stepRunners[order[i]] || []) {
      lastIdx.set(r, i);
    }
  }

  let prev = new Set();
  let desk = [];
  let directKeepHits = 0;
  let deskReuseHits = 0;
  let optBoxFetches = 0;
  const perStep = [];

  for (let i = 0; i < order.length; i += 1) {
    const sid = order[i];
    const used = stepRunners[sid] || [];
    const keepRunners = [];
    const deskRunners = [];
    const pickRunners = [];
    const retireRunners = [];

    for (const r of used) {
      if (prev.has(r)) {
        directKeepHits += 1;
        keepRunners.push(r);
      } else if (desk.includes(r)) {
        deskReuseHits += 1;
        deskRunners.push(r);
      } else {
        optBoxFetches += 1;
        pickRunners.push(r);
      }
      if (lastIdx.get(r) === i) {
        retireRunners.push(r);
      }
    }

    perStep.push({ sid, keepRunners, deskRunners, pickRunners, retireRunners });

    for (const r of used) {
      const idx = desk.indexOf(r);
      if (idx !== -1) desk.splice(idx, 1);
      if (lastIdx.get(r) > i) desk.unshift(r);
    }
    desk = desk.filter((r) => lastIdx.get(r) > i).slice(0, 6);
    if (used.length > 0) {
      prev = new Set(used.filter((r) => lastIdx.get(r) > i));
    }
  }

  return { optBoxFetches, directKeepHits, deskReuseHits, perStep };
}

function extractManual2dDiagramKinds() {
  const src = fs.readFileSync(MANUAL2D_PATH, 'utf8');
  const m = src.match(/const DIAGRAM_RENDERERS = \{([\s\S]*?)\};/);
  if (!m) throw new Error('Could not locate DIAGRAM_RENDERERS in src/manual2d.js');
  const keys = Array.from(m[1].matchAll(/^\s*([a-z0-9_]+)\s*:/gm)).map((x) => x[1]);
  return new Set(keys);
}

// ============================================================================
// 1. MULTI-KIT CATALOG & 6 PLAYABLE KIT.JSON INTEGRITY
// ============================================================================

describe('R6-M1 • Multi-Kit Catalog (public/kits/index.json) & 6 Brand Kits', () => {
  const indexRaw = fs.readFileSync(path.join(KITS_DIR, 'index.json'), 'utf8');
  const indexObj = JSON.parse(indexRaw);
  const kitsById = {};
  const kitRawById = {};
  for (const id of EXPECTED_KIT_IDS) {
    const raw = fs.readFileSync(path.join(KITS_DIR, id, 'kit.json'), 'utf8');
    kitRawById[id] = raw;
    kitsById[id] = JSON.parse(raw);
  }
  const manual2dDiagramKinds = extractManual2dDiagramKinds();

  test('index.json conforms to schema v1.0 with all 6 kits and all 10 required fields', () => {
    expect(indexObj.schemaVersion).toBe('1.0');
    expect(indexObj.defaultKitId).toBe('rx93-nu-verka');
    expect(indexObj.kits.map((k) => k.id)).toEqual(EXPECTED_KIT_IDS);
    expect(manual2dDiagramKinds.size).toBe(32);

    const brands = new Set(indexObj.kits.map((k) => k.brand));
    expect(brands).toEqual(
      new Set(["Farmer's Creation", 'Bandai', 'Motor Nuclear', 'In Era+', 'SNAA', 'Kotobukiya'])
    );

    for (const entry of indexObj.kits) {
      for (const field of REQUIRED_CATALOG_FIELDS) {
        expect(entry[field]).toBeDefined();
        expect(entry[field]).not.toBe('');
      }
      expect(entry.dataPath).toBe(`/kits/${entry.id}/kit.json`);
      expect(entry.accentColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(['JP', 'CN']).toContain(entry.origin);
      expect(['1/100', '1/144']).toContain(entry.scale);

      if (entry.id === 'rx93-nu-verka') {
        expect(entry.featured).toBe(true);
        expect(entry.cover).toBe('/manuals/cover.webp');
        expect(entry.manualBasePath).toBe('/manuals');
        expect(entry.modelType).toBe('procedural-rx93');
        expect(fs.existsSync(path.join(PUBLIC_DIR, entry.cover.slice(1)))).toBe(true);
      } else {
        expect(entry.cover).toBeNull();
        expect(entry.manualBasePath).toBeNull();
        expect(entry.modelType).toBe('procedural-mecha');
      }
    }
  });

  test('all 6 kits satisfy exact count parity, zero base64, special runner codes, and live manual2d SVG rendering', () => {
    for (const entry of indexObj.kits) {
      const id = entry.id;
      const kit = kitsById[id];
      const raw = kitRawById[id];
      const target = EXPECTED_TARGETS[id];

      expect(raw.includes('data:image/')).toBe(false);
      expect(kit.id).toBe(id);

      const allSteps = kit.sections.flatMap((s) => s.steps);
      const runnerCodes = Object.keys(kit.runners);
      const pcsFromSteps = allSteps.reduce(
        (sum, st) => sum + st.parts.reduce((s2, p) => s2 + p[2], 0),
        0
      );
      const pcsFromRunners = runnerCodes.reduce((sum, r) => sum + kit.runners[r].pieceCount, 0);

      expect(entry.totalSteps).toBe(target.steps);
      expect(kit.metrics.totalSteps).toBe(target.steps);
      expect(allSteps.length).toBe(target.steps);
      expect(kit.stepWorkflow.order.length).toBe(target.steps);
      expect(kit.stepWorkflow.steps.length).toBe(target.steps);

      expect(entry.totalRunners).toBe(target.runners);
      expect(kit.metrics.distinctRunners).toBe(target.runners);
      expect(runnerCodes.length).toBe(target.runners);
      expect(kit.stepWorkflow.stats.totalRunners).toBe(target.runners);

      expect(entry.totalAccessories).toBe(target.accessories);
      expect(kit.metrics.totalAccessories).toBe(target.accessories);
      expect(kit.accessories.length).toBe(target.accessories);

      expect(entry.totalPieces).toBe(target.pieces);
      expect(kit.metrics.totalPieces).toBe(target.pieces);
      expect(kit.stepWorkflow.stats.totalPieces).toBe(target.pieces);
      expect(pcsFromSteps).toBe(target.pieces);
      expect(pcsFromRunners).toBe(target.pieces);

      const validMatSet = new Set([
        'armor', 'navy', 'frame', 'gold', 'metal',
        'clear_green', 'clear_pink', 'clear_cyan'
      ]);
      for (const r of runnerCodes) {
        const rm = kit.runners[r];
        expect(rm.color).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(validMatSet.has(rm.mat)).toBe(true);
        expect(rm.pieceCount).toBeGreaterThan(0);
      }

      const accSet = new Set(kit.accessories.map((a) => a.code));
      for (const st of allSteps) {
        expect(manual2dDiagramKinds.has(st.diagramKind)).toBe(true);
        expect(Array.isArray(st.microSteps) && st.microSteps.length >= 2).toBe(true);
        for (const [r, num, qty] of st.parts) {
          expect(r in kit.runners || accSet.has(r)).toBe(true);
          expect(typeof num === 'string' && num.length > 0).toBe(true);
          expect(Number.isInteger(qty) && qty >= 1).toBe(true);
        }
      }

      // Render real 2D SVG for first, middle, and final steps to verify genuine manual2d compatibility
      const sampleSteps = [allSteps[0], allSteps[Math.floor(allSteps.length / 2)], allSteps[allSteps.length - 1]];
      for (const st of sampleSteps) {
        const svg = render2DAssemblyDiagramSVG(st, kit.runners, { decalMode: 'none' });
        expect(svg).toContain('<svg');
        expect(svg).toContain('</svg>');
        expect(svg).not.toContain('NaN');
        expect(svg).not.toContain('undefined');
      }
    }

    // Special brand runner & accessory checks
    expect('SB-13' in kitsById['rx78-beyond-global'].runners).toBe(true);
    expect(kitsById['rx78-beyond-global'].accessories.map((a) => a.code)).toContain('FOIL_SEAL');
    expect('H1' in kitsById['mnq-xh05-aobing'].runners).toBe(true);
    expect(kitsById['mnq-xh05-aobing'].accessories.map((a) => a.code)).toContain('ALLOY_FRAME');
    expect(kitsById['inera-ruling-type01'].accessories.map((a) => a.code)).toContain('METAL_FRAME');
    expect(Object.keys(kitsById['snaa-yr04-lancelot'].runners).sort()).toEqual([
      'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'
    ]);
    expect('FA-CORE' in kitsById['koto-fa001-stylet-xf3'].runners).toBe(true);
    expect('J' in kitsById['koto-fa001-stylet-xf3'].runners).toBe(true);
    expect('K' in kitsById['koto-fa001-stylet-xf3'].runners).toBe(true);
  });

  test('independent 6-slot active desk LRU recomputation matches stepWorkflow with 0 diffs and 0 topological violations across all 6 kits', () => {
    for (const id of EXPECTED_KIT_IDS) {
      const kit = kitsById[id];
      const origOrder = [];
      const stepById = new Map();
      const stepRunners = {};

      for (const sec of kit.sections) {
        for (const st of sec.steps) {
          origOrder.push(st.step);
          stepById.set(st.step, st);
          stepRunners[st.step] = Array.from(new Set(st.parts.map((p) => p[0]))).sort();
        }
      }

      // Topological prereq validation in BOTH origOrder and stepWorkflow.order
      for (const order of [origOrder, kit.stepWorkflow.order]) {
        const pos = new Map(order.map((sid, idx) => [sid, idx]));
        expect(pos.size).toBe(origOrder.length);
        for (const sid of order) {
          const st = stepById.get(sid);
          for (const prereq of st.prereqSteps || []) {
            expect(pos.get(prereq)).toBeLessThan(pos.get(sid));
          }
        }
      }

      const origEval = independentEvaluate6SlotLru(origOrder, stepRunners);
      const optEval = independentEvaluate6SlotLru(kit.stepWorkflow.order, stepRunners);
      const stats = kit.stepWorkflow.stats;

      expect(stats.origBoxFetches).toBe(origEval.optBoxFetches);
      expect(stats.optBoxFetches).toBe(optEval.optBoxFetches);
      expect(stats.directKeepHits).toBe(optEval.directKeepHits);
      expect(stats.deskReuseHits).toBe(optEval.deskReuseHits);
      expect(stats.reusedTotal).toBe(optEval.directKeepHits + optEval.deskReuseHits);
      expect(stats.optBoxFetches + stats.reusedTotal).toBe(stats.totalRunnerUses);
      expect(stats.optBoxFetches).toBeLessThanOrEqual(stats.origBoxFetches);
      expect(stats.savedVsOrigOrder).toBe(stats.origBoxFetches - stats.optBoxFetches);
      expect(stats.reductionVsNaivePct).toBeGreaterThan(0);

      const retireCounts = new Map(Object.keys(kit.runners).map((r) => [r, 0]));
      for (let i = 0; i < kit.stepWorkflow.steps.length; i += 1) {
        const ws = kit.stepWorkflow.steps[i];
        const exp = optEval.perStep[i];
        expect(ws.step).toBe(exp.sid);
        expect(ws.seq).toBe(i + 1);
        expect(ws.keepRunners).toEqual(exp.keepRunners);
        expect(ws.deskRunners).toEqual(exp.deskRunners);
        expect(ws.pickRunners).toEqual(exp.pickRunners);
        expect(ws.retireRunners).toEqual(exp.retireRunners);
        expect(ws.runnersBreakdown.map((rb) => rb.runner)).toEqual([
          ...exp.keepRunners,
          ...exp.deskRunners,
          ...exp.pickRunners
        ]);
        for (const rb of ws.runnersBreakdown) {
          expect(rb.color).toBe(kit.runners[rb.runner].color);
        }
        for (const r of exp.retireRunners) {
          retireCounts.set(r, (retireCounts.get(r) || 0) + 1);
        }
      }

      for (const [, count] of retireCounts.entries()) {
        expect(count).toBe(1);
      }
    }
  });

  test('rx93-nu-verka bakes all 37 VERIFIED_RUNNER_OVERRIDES, omits newBook/waves (< 350 KB), and matches 37 manuals + 40 crops + 44 decal meshes', () => {
    const rx93 = kitsById['rx93-nu-verka'];
    const byteLen = Buffer.byteLength(kitRawById['rx93-nu-verka'], 'utf8');

    expect('newBook' in rx93).toBe(false);
    expect('waves' in rx93).toBe(false);
    expect(rx93.stationWorkflow).toBeTruthy();
    expect(byteLen).toBeLessThan(350 * 1024);

    // Every single one of 37 VERIFIED_RUNNER_OVERRIDES baked accurately
    for (const [code, ov] of Object.entries(VERIFIED_RUNNER_OVERRIDES)) {
      expect(rx93.runners[code].color).toBe(ov.color);
      expect(rx93.runners[code].mat).toBe(ov.mat);
    }
    expect(rx93.runners.E3.mat).toBe('armor');
    expect(rx93.runners.E1.mat).toBe('navy');
    expect(rx93.runners.E6.mat).toBe('navy');

    // 37 manual pages verified on disk
    expect(rx93.manualBasePath).toBe('/manuals');
    expect(rx93.manualPages.length).toBe(37);
    for (const mp of rx93.manualPages) {
      expect(fs.existsSync(path.join(MANUALS_DIR, `${mp.key}.webp`))).toBe(true);
    }

    // 40 runnerVisualCrops matching manual2d.js
    expect(Object.keys(rx93.runnerVisualCrops).sort()).toEqual(
      Object.keys(RUNNER_VISUAL_CROPS).sort()
    );
    expect(Object.keys(rx93.runnerVisualCrops).length).toBe(40);

    // Unified 10 decalZones summing to 44 meshes + #181 trap
    expect(rx93.decalZones.length).toBe(10);
    expect(rx93.decalZones.reduce((s, z) => s + z.meshCount, 0)).toBe(44);
    for (const z of rx93.decalZones) {
      expect(Array.isArray(z.decalNumbers)).toBe(true);
      expect(Array.isArray(z.target) && z.target.length === 3).toBe(true);
      expect(Array.isArray(z.camPos) && z.camPos.length === 3).toBe(true);
      expect(typeof z.teardownTip === 'string' && z.teardownTip.length > 10).toBe(true);
      expect(typeof z.tip === 'string' && z.tip.length > 10).toBe(true);
    }
    expect(rx93.internalDecalTraps['1-1']?.decalId).toBe('#181');
    expect(Object.keys(rx93.stepDecalNotes).length).toBe(13);
    expect(Object.keys(rx93.stepDecalOverlays).length).toBe(12);
    expect(rx93.floorBaseSteps).toEqual(['11-1', '11-2', '11-3', '11-4']);
    expect(Object.keys(rx93.workbenchCenters).length).toBe(12);
    expect(Object.keys(rx93.combineAnimations).length).toBe(9);
  });
});

// ============================================================================
// 2. SERVER.JS HARDENED SPA ROUTING & STRICT 404/405/400 MATRIX
// ============================================================================

describe('R6-M1 • Hardened server.js HTTP Routing Matrix', () => {
  let srv;
  let baseUrl;

  beforeAll(async () => {
    srv = await new Promise((resolve, reject) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
      s.on('error', reject);
    });
    baseUrl = `http://127.0.0.1:${srv.address().port}`;
  });

  afterAll(async () => {
    if (srv) {
      await new Promise((resolve) => srv.close(resolve));
    }
  });

  test('serves SPA HTML (no-store) on /, /kit/:kitId, dotted slugs, and extensionless SPA fallback', async () => {
    const spaRoutes = [
      '/',
      '/kit/rx93-nu-verka',
      '/kit/rx78-beyond-global',
      '/kit/rx93-nu-verka/2d',
      '/kit/rx93-nu-verka/step/1.1',
      '/kit/rx93-ver.ka',
      '/spa-fallback-check',
      '/hangar-deep-link'
    ];

    for (const route of spaRoutes) {
      const res = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type') || '').toContain('text/html');
      expect(res.headers.get('cache-control') || '').toContain('no-store');
      const body = await res.text();
      expect(body.toLowerCase()).toContain('<!doctype html>');
    }

    const headRoot = await fetch(`${baseUrl}/`, { method: 'HEAD', redirect: 'manual' });
    expect(headRoot.status).toBe(200);
    expect((await headRoot.arrayBuffer()).byteLength).toBe(0);
  });

  test('serves static JSON, WebP, CSS with ETag + no-cache, and health endpoints with no-store', async () => {
    const idxRes = await fetch(`${baseUrl}/kits/index.json`);
    expect(idxRes.status).toBe(200);
    expect(idxRes.headers.get('content-type') || '').toContain('application/json');
    expect(idxRes.headers.get('cache-control') || '').toContain('no-cache');
    expect(idxRes.headers.get('etag')).toBeTruthy();
    const idxData = await idxRes.json();
    expect(idxData.kits.length).toBe(6);

    const kitRes = await fetch(`${baseUrl}/kits/rx78-beyond-global/kit.json`);
    expect(kitRes.status).toBe(200);
    expect(kitRes.headers.get('content-type') || '').toContain('application/json');
    const kitData = await kitRes.json();
    expect(kitData.id).toBe('rx78-beyond-global');

    const webpRes = await fetch(`${baseUrl}/manuals/runners_d.webp`);
    expect(webpRes.status).toBe(200);
    expect(webpRes.headers.get('content-type') || '').toContain('image/webp');
    const webpBuf = new Uint8Array(await webpRes.arrayBuffer());
    expect(String.fromCharCode(...webpBuf.slice(0, 4))).toBe('RIFF');

    const cssRes = await fetch(`${baseUrl}/styles/tokens.css`);
    expect(cssRes.status).toBe(200);
    expect(cssRes.headers.get('content-type') || '').toContain('text/css');

    const apiHealth = await fetch(`${baseUrl}/api/health`);
    expect(apiHealth.status).toBe(200);
    expect(apiHealth.headers.get('cache-control') || '').toContain('no-store');
    expect(await apiHealth.json()).toEqual({ ok: true, service: 'rx93-3d-studio' });

    const headHealth = await fetch(`${baseUrl}/api/health`, { method: 'HEAD' });
    expect(headHealth.status).toBe(200);
    expect((await headHealth.arrayBuffer()).byteLength).toBe(0);

    const hzRes = await fetch(`${baseUrl}/healthz`);
    expect(hzRes.status).toBe(200);
    expect(await hzRes.json()).toEqual({ ok: true });
  });

  test('returns strict 404 JSON (zero 301 redirect!) for missing /api/*, /kits/*, *.json', async () => {
    const json404Cases = [
      ['GET', '/api'],
      ['GET', '/api/unknown'],
      ['POST', '/api/health'],
      ['PUT', '/api/x'],
      ['DELETE', '/api/x'],
      ['GET', '//api/foo'],
      ['GET', '/kits'],
      ['GET', '/kits/'],
      ['GET', '/kits/rx93-nu-verka'],
      ['GET', '/kits/missing'],
      ['GET', '/kits/missing/kit.json'],
      ['GET', '/foo.json'],
      ['GET', '//kits/missing'],
      ['GET', '/kit/rx93-nu-verka/kit.json'],
      ['GET', '/package.json']
    ];

    for (const [method, route] of json404Cases) {
      const res = await fetch(`${baseUrl}${route}`, { method, redirect: 'manual' });
      expect(res.status).toBe(404);
      expect(res.headers.get('content-type') || '').toContain('application/json');
      expect(res.headers.get('cache-control') || '').toContain('no-store');
      expect(await res.json()).toEqual({ ok: false, error: 'Not Found' });
    }
  });

  test('returns strict 404 text/plain for missing static assets, dotfiles, traversal, and relative assets under /kit/', async () => {
    const text404Paths = [
      '/manuals',
      '/manuals/missing.webp',
      '/styles',
      '/styles/missing.css',
      '/assets/x.png',
      '/models/x.glb',
      '/missing.js',
      '/favicon.ico',
      '/foo/bar.webp',
      '/kit/rx93-nu-verka/bundle.js',
      '/kit/rx93-nu-verka/styles/tokens.css',
      '/kit/rx93-nu-verka/cover.webp',
      '/server.js',
      '/.gcloudignore',
      '/firestore.rules',
      '/src/client.js',
      '/.agents/teamwork/ORIGINAL_REQUEST.md',
      '/%2e%2e/server.js'
    ];

    for (const route of text404Paths) {
      const res = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
      expect(res.status).toBe(404);
      expect(res.headers.get('content-type') || '').toContain('text/plain');
      expect(res.headers.get('cache-control') || '').toContain('no-store');
      const body = await res.text();
      expect(body).toBe('Not Found');
    }
  });

  test('returns 400 on malformed percent-encoding and 405 + Allow header on non-GET/HEAD non-API routes', async () => {
    const badRes = await fetch(`${baseUrl}/%E0%A4%A`, { redirect: 'manual' });
    expect(badRes.status).toBe(400);
    expect(badRes.headers.get('cache-control') || '').toContain('no-store');

    const methodCases = [
      ['POST', '/', 'text/plain'],
      ['PUT', '/kit/rx93-nu-verka', 'text/plain'],
      ['DELETE', '/bundle.js', 'text/plain'],
      ['POST', '/manuals/cover.webp', 'text/plain'],
      ['POST', '/kits/index.json', 'application/json']
    ];

    for (const [method, route, expectedCt] of methodCases) {
      const res = await fetch(`${baseUrl}${route}`, { method, redirect: 'manual' });
      expect(res.status).toBe(405);
      expect(res.headers.get('allow')).toBe('GET, HEAD');
      expect(res.headers.get('content-type') || '').toContain(expectedCt);
      expect(res.headers.get('cache-control') || '').toContain('no-store');
    }
  });

  test('src/kitLoader.js fetches live catalog and all 6 kits seamlessly against server.js', async () => {
    resetKitLoaderCache();
    const index = await fetchKitIndex({ baseUrl });
    expect(index.defaultKitId).toBe('rx93-nu-verka');
    expect(index.kits.length).toBe(6);

    for (const entry of index.kits) {
      const data = await fetchKitData(entry.id, entry, { baseUrl });
      expect(data.id).toBe(entry.id);
      expect(data.stepWorkflow.order.length).toBe(entry.totalSteps);
    }

    await expect(fetchKitData('nonexistent-kit-999', { baseUrl })).rejects.toMatchObject({
      code: 'KIT_NOT_FOUND',
      status: 404
    });
  });

  test('hardening: rejects null bytes (%00) with 400 and trailing-slash static assets under /kit/* with strict 404', async () => {
    for (const nullRoute of ['/%00', '/kit/rx93-nu-verka/%00', '/kits/index.json%00', '/api/health%00']) {
      const res = await fetch(`${baseUrl}${nullRoute}`, { redirect: 'manual' });
      expect(res.status).toBe(400);
      expect(res.headers.get('cache-control') || '').toContain('no-store');
    }

    const trailingJson = await fetch(`${baseUrl}/kit/rx93-nu-verka/kit.json/`, { redirect: 'manual' });
    expect(trailingJson.status).toBe(404);
    expect(trailingJson.headers.get('content-type') || '').toContain('application/json');
    expect(trailingJson.headers.get('cache-control') || '').toContain('no-store');
    expect(await trailingJson.json()).toEqual({ ok: false, error: 'Not Found' });

    const trailingJs = await fetch(`${baseUrl}/kit/rx93-nu-verka/bundle.js/`, { redirect: 'manual' });
    expect(trailingJs.status).toBe(404);
    expect(trailingJs.headers.get('content-type') || '').toContain('text/plain');
    expect(trailingJs.headers.get('cache-control') || '').toContain('no-store');
    expect(await trailingJs.text()).toBe('Not Found');

    const trailingWebp = await fetch(`${baseUrl}/kit/rx93-nu-verka/cover.webp/`, { redirect: 'manual' });
    expect(trailingWebp.status).toBe(404);
    expect(trailingWebp.headers.get('content-type') || '').toContain('text/plain');

    // Legitimate trailing-slash SPA routes and dotted kit slugs still return 200 HTML
    for (const validSpa of ['/kit/rx93-nu-verka/', '/kit/rx93-ver.ka/', '/kit/rx93-nu-verka/step/1.1/']) {
      const res = await fetch(`${baseUrl}${validSpa}`, { redirect: 'manual' });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type') || '').toContain('text/html');
    }
  });
});

// ============================================================================
// 3. SRC/KITLOADER.JS — CACHING, VALIDATION, MANUAL MAP & LOCAL PERSISTENCE
// ============================================================================

describe('R6-M1 • src/kitLoader.js Loader, Manual Map, Per-Kit Storage & Theme', () => {
  beforeEach(() => {
    resetKitLoaderCache();
  });

  test('normalizeKitId and getKitStorageKey validate safe slugs and reject path traversal', () => {
    expect(normalizeLoaderKitId('rx93-nu-verka')).toBe('rx93-nu-verka');
    expect(normalizeLoaderKitId('  rx93-ver.ka  ')).toBe('rx93-ver.ka');
    expect(getKitStorageKey('rx78-beyond-global')).toBe(`${STATE_STORAGE_PREFIX}rx78-beyond-global`);

    for (const bad of ['', '   ', '../secret', 'a/b', 'a\\b', 'kit?x=1', 'kit#hash', null, 42]) {
      expect(() => normalizeLoaderKitId(bad)).toThrow();
      try {
        normalizeLoaderKitId(bad);
      } catch (err) {
        expect(err.code).toBe('INVALID_KIT_ID');
      }
    }
  });

  test('fetchKitIndex caches, deduplicates concurrent calls, never caches failures, and rejects HTML', async () => {
    let calls = 0;
    const mockPayload = {
      schemaVersion: '1.0',
      defaultKitId: 'rx93-nu-verka',
      kits: [{ id: 'rx93-nu-verka', dataPath: '/kits/rx93-nu-verka/kit.json' }]
    };

    // 1. Transient failure must NOT be cached
    const flakyFetch = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response('Server Error', { status: 500, headers: { 'content-type': 'text/plain' } });
      }
      if (calls === 2) {
        return new Response('<html>SPA fallback</html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' }
        });
      }
      await new Promise((r) => setTimeout(r, 15));
      return new Response(JSON.stringify(mockPayload), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };

    await expect(fetchKitIndex({ fetchImpl: flakyFetch })).rejects.toMatchObject({
      code: 'KIT_INDEX_FETCH_FAILED',
      status: 500
    });
    await expect(fetchKitIndex({ fetchImpl: flakyFetch })).rejects.toMatchObject({
      code: 'KIT_INDEX_INVALID_CONTENT_TYPE'
    });

    // 2. Concurrent calls deduplicated into single fetch (calls === 3)
    const [a, b, c] = await Promise.all([
      fetchKitIndex({ fetchImpl: flakyFetch }),
      fetchKitIndex({ fetchImpl: flakyFetch }),
      fetchKitIndex({ fetchImpl: flakyFetch })
    ]);
    expect(calls).toBe(3);
    expect(a).toBe(b);
    expect(b).toBe(c);

    // 3. Cached hit uses 0 extra calls; forceRefresh triggers call 4
    const cached = await fetchKitIndex({ fetchImpl: flakyFetch });
    expect(calls).toBe(3);
    expect(cached).toBe(a);

    await fetchKitIndex({ fetchImpl: flakyFetch, forceRefresh: true });
    expect(calls).toBe(4);
  });

  test('fetchKitData validates schema, enforces KIT_DATA_ID_MISMATCH, supports 2-arg/3-arg calls, and backfills metadata', async () => {
    const validKit = {
      id: 'rx78-beyond-global',
      runners: { A1: { name: 'White', color: '#ffffff', mat: 'armor' } },
      sections: [{ id: 1, steps: [{ step: '1-1' }] }],
      stepWorkflow: { order: ['1-1'], steps: [{ seq: 1, step: '1-1' }] }
    };

    // Mismatched data.id must reject with KIT_DATA_ID_MISMATCH and not cache
    const mismatchFetch = async () =>
      new Response(JSON.stringify({ ...validKit, id: 'wrong-kit-id' }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    await expect(fetchKitData('rx78-beyond-global', { fetchImpl: mismatchFetch })).rejects.toMatchObject({
      code: 'KIT_DATA_ID_MISMATCH'
    });

    // HTML response rejected
    const htmlFetch = async () =>
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' }
      });
    await expect(fetchKitData('rx78-beyond-global', { fetchImpl: htmlFetch })).rejects.toMatchObject({
      code: 'KIT_DATA_INVALID_CONTENT_TYPE'
    });

    // Valid 3-arg call backfills missing metadata without overriding existing fields
    let fetchCount = 0;
    const okFetch = async () => {
      fetchCount += 1;
      return new Response(JSON.stringify(validKit), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };

    const entry = {
      id: 'rx78-beyond-global',
      brand: 'Bandai',
      origin: 'JP',
      scale: '1/144',
      accentColor: '#2563EB',
      dataPath: '/kits/rx78-beyond-global/kit.json'
    };
    const [d1, d2] = await Promise.all([
      fetchKitData('rx78-beyond-global', entry, { fetchImpl: okFetch }),
      fetchKitData('rx78-beyond-global', entry, { fetchImpl: okFetch })
    ]);
    expect(fetchCount).toBe(1);
    expect(d1).toBe(d2);
    expect(d1.brand).toBe('Bandai');
    expect(d1.scale).toBe('1/144');

    // primeKitLoaderCache & selective reset
    resetKitLoaderCache('rx78-beyond-global');
    primeKitLoaderCache({ kits: { 'rx78-beyond-global': { ...validKit, primed: true } } });
    const primed = await fetchKitData('rx78-beyond-global', { fetchImpl: okFetch });
    expect(primed.primed).toBe(true);
    expect(fetchCount).toBe(1);
  });

  test('buildManualUrlMap builds all 37 RX-93 URLs, returns {} for non-scan kits, and blocks prototype pollution', () => {
    const rx93 = JSON.parse(fs.readFileSync(path.join(KITS_DIR, 'rx93-nu-verka', 'kit.json'), 'utf8'));
    const rx78 = JSON.parse(fs.readFileSync(path.join(KITS_DIR, 'rx78-beyond-global', 'kit.json'), 'utf8'));

    const rx93Map = buildManualUrlMap(rx93);
    expect(Object.keys(rx93Map).length).toBe(37);
    expect(rx93Map.cover).toBe('/manuals/cover.webp');
    expect(rx93Map.runners_d).toBe('/manuals/runners_d.webp');
    expect(rx93Map.sec12_03b).toBe('/manuals/sec12_03b.webp');
    for (const [k, url] of Object.entries(rx93Map)) {
      expect(url).toBe(`/manuals/${k}.webp`);
      expect(fs.existsSync(path.join(PUBLIC_DIR, url.slice(1)))).toBe(true);
    }

    expect(buildManualUrlMap(rx78)).toEqual({});
    expect(buildManualUrlMap(null)).toEqual({});

    const polluted = buildManualUrlMap({
      manualBasePath: '/manuals/',
      manualPages: [{ key: '__proto__' }, { key: 'constructor' }, { key: 'safe_page' }]
    });
    expect(Object.prototype.hasOwnProperty.call(polluted, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(polluted, 'constructor')).toBe(false);
    expect(polluted.safe_page).toBe('/manuals/safe_page.webp');
  });

  test('per-kit localStorage isolation, RX-93 v3 fallback + dual-write mirror, sanitization, progress summary & theme preference', () => {
    const store = createMemoryStorage();

    // 1. RX-93 falls back to legacy rx93_studio_state_v3 when v4 is absent
    store.setItem(
      LEGACY_RX93_STORAGE_KEY,
      JSON.stringify({
        v: 3,
        routeMode: 'orig',
        currentStep: '2-9',
        stageMode: 'cinema',
        decalMode: 'batch_end',
        completedSteps: ['1-1', '1-2', '3-1'],
        inspectedRunners: ['A1', 'BASE'],
        notes: 'Legacy RX-93 note\n<!--rx93:{"v":3}-->'
      })
    );

    const rx93Loaded = loadKitLocalState(
      DEFAULT_KIT_ID,
      { validSteps: RX93_VALID_STEP_IDS, validRunners: RX93_VALID_RUNNER_IDS },
      store
    );
    expect(rx93Loaded.routeMode).toBe('orig');
    expect(rx93Loaded.currentStep).toBe('2-9');
    expect(rx93Loaded.stageMode).toBe('assemble'); // cinema coerced!
    expect(rx93Loaded.completedSteps).toEqual(['1-1', '1-2']); // '3-1' rejected!
    expect(rx93Loaded.inspectedRunners).toEqual(['A1']); // 'BASE' rejected!
    expect(rx93Loaded.notes).toBe('Legacy RX-93 note'); // trailer stripped!

    // Non-RX-93 MUST NEVER read rx93_studio_state_v3!
    const rx78Fresh = loadKitLocalState('rx78-beyond-global', {}, store);
    expect(rx78Fresh.currentStep).toBe('1-1');
    expect(rx78Fresh.completedSteps).toEqual([]);
    expect(rx78Fresh.notes).toBe('');

    // 2. Saving non-RX-93 writes ONLY mecha_studio_state_v4:rx78-beyond-global (never touches v3)
    const v3Before = store.getItem(LEGACY_RX93_STORAGE_KEY);
    const savedRx78 = saveKitLocalState(
      'rx78-beyond-global',
      {
        currentStep: '3-2',
        stageMode: 'cinema',
        completedSteps: new Set(['1-1', '1-2', '2-1']),
        inspectedRunners: new Set(['A1', 'SB-13']),
        notes: 'Bandai HGUC 🚀'
      },
      store
    );
    expect(savedRx78).toBe(true);
    expect(store.getItem(LEGACY_RX93_STORAGE_KEY)).toBe(v3Before);
    const rx78After = loadKitLocalState('rx78-beyond-global', {}, store);
    expect(rx78After.stageMode).toBe('assemble');
    expect(rx78After.completedSteps).toEqual(['1-1', '1-2', '2-1']);
    expect(rx78After.inspectedRunners).toEqual(['A1', 'SB-13']);

    // 3. Saving RX-93 dual-writes BOTH v4 and legacy v3
    const longEmojiNotes = 'Ghi chú xưởng 🚀🔧 '.repeat(350);
    expect(longEmojiNotes.length).toBeGreaterThan(4000);
    const savedRx93 = saveKitLocalState(
      DEFAULT_KIT_ID,
      {
        routeMode: 'smart',
        currentStep: '5-7',
        decalMode: 'none',
        colorMode: 'gray_cad',
        xrayMode: 'ghost',
        completedSteps: new Set(['1-1', '1-2', '1-3', '2-1']),
        inspectedRunners: new Set(['A1', 'G6']),
        inspectedExtras: new Set(['BASE']),
        decalZonesDone: new Set(['DZ-01']),
        cinemaShowRunnerCuts: false,
        notes: longEmojiNotes
      },
      store
    );
    expect(savedRx93).toBe(true);
    const v4Parsed = JSON.parse(store.getItem(`${STATE_STORAGE_PREFIX}${DEFAULT_KIT_ID}`));
    const v3Parsed = JSON.parse(store.getItem(LEGACY_RX93_STORAGE_KEY));
    expect(v4Parsed.v).toBe(4);
    expect(v4Parsed.kitId).toBe(DEFAULT_KIT_ID);
    expect(v3Parsed.v).toBe(3);
    expect(v3Parsed.currentStep).toBe('5-7');
    expect(v3Parsed.notes.length).toBeLessThanOrEqual(4000);
    assertNoLoneSurrogates(v3Parsed.notes);

    // 4. Corrupt JSON recovery
    const corruptStore = createMemoryStorage({
      [`${STATE_STORAGE_PREFIX}snaa-yr04-lancelot`]: '{broken json!!!'
    });
    expect(loadKitLocalState('snaa-yr04-lancelot', {}, corruptStore).currentStep).toBe('1-1');
    expect(sanitizeKitLocalState(['not-an-object']).routeMode).toBe('smart');

    // 5. Progress summary clamping (0..100%)
    const overStore = createMemoryStorage({
      [`${STATE_STORAGE_PREFIX}rx78-beyond-global`]: JSON.stringify({
        completedSteps: Array.from({ length: 40 }, (_, i) => `step-${i}`),
        inspectedRunners: ['A1', 'SB-13'],
        currentStep: '7-4',
        updatedAt: 1700000000000
      })
    });
    const summary = readKitLocalProgressSummary('rx78-beyond-global', 24, overStore);
    expect(summary.completedCount).toBe(24);
    expect(summary.totalSteps).toBe(24);
    expect(summary.percent).toBe(100);
    expect(summary.inspectedRunnersCount).toBe(2);
    expect(summary.hasProgress).toBe(true);
    expect(summary.updatedAt).toBe(1700000000000);

    const corruptSummary = readKitLocalProgressSummary('snaa-yr04-lancelot', 20, corruptStore);
    expect(corruptSummary.completedCount).toBe(0);
    expect(corruptSummary.percent).toBe(0);
    expect(corruptSummary.hasProgress).toBe(false);

    // RX-93 progress summary falls back to legacy v3 while non-RX-93 ignores v3 completely
    const legacyOnlyStore = createMemoryStorage({
      [LEGACY_RX93_STORAGE_KEY]: JSON.stringify({
        v: 3,
        currentStep: '4-1',
        completedSteps: ['1-1', '1-2', '1-3', '2-1', '2-2', '2-3'],
        inspectedRunners: ['A1', 'A2', 'G5']
      })
    });
    const rx93LegacySummary = readKitLocalProgressSummary(DEFAULT_KIT_ID, 96, legacyOnlyStore);
    expect(rx93LegacySummary.completedCount).toBe(6);
    expect(rx93LegacySummary.percent).toBe(6);
    expect(rx93LegacySummary.inspectedRunnersCount).toBe(3);
    expect(rx93LegacySummary.currentStep).toBe('4-1');
    expect(rx93LegacySummary.hasProgress).toBe(true);

    const rx78IgnoresLegacySummary = readKitLocalProgressSummary('rx78-beyond-global', 24, legacyOnlyStore);
    expect(rx78IgnoresLegacySummary.completedCount).toBe(0);
    expect(rx78IgnoresLegacySummary.percent).toBe(0);
    expect(rx78IgnoresLegacySummary.hasProgress).toBe(false);

    const zeroTotalSummary = readKitLocalProgressSummary(DEFAULT_KIT_ID, 0, legacyOnlyStore);
    expect(zeroTotalSummary.percent).toBe(0);
    expect(Number.isNaN(zeroTotalSummary.percent)).toBe(false);

    // 6. Theme preference
    const themeStore = createMemoryStorage();
    expect(DEFAULT_THEME).toBe('light');
    expect(VALID_THEMES).toEqual(['light', 'dark']);
    expect(loadThemePreference(themeStore)).toBe('light');
    expect(saveThemePreference('dark', themeStore)).toBe('dark');
    expect(themeStore.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(loadThemePreference(themeStore)).toBe('dark');
    expect(saveThemePreference('neon-slop', themeStore)).toBe('light');
    expect(loadThemePreference(themeStore)).toBe('light');
  });

  test('hardening: preserves multi-marker prose, rejects protocol-relative // dataPath, and blocks Object.prototype keys in buildManualUrlMap', async () => {
    // 1. Multi-marker prose preservation in sanitizeKitLocalState and readKitLocalProgressSummary
    const rx93Multi = 'Old <!--rx93:{"old":1}--> keep middle prose intact\n<!--rx93:{"v":3,"dm":"batch_end"}-->';
    const kitMulti = 'Old <!--kit:{"old":1}--> keep kit middle prose\n<!--kit:{"v":4}-->';
    const partialOpen = 'Typed <!--rx93:{ in note and kept going\n<!--rx93:{"v":3}-->';
    const bogusEnd = 'Old <!--rx93:{"old":1}--> trailing user text }-->';

    expect(sanitizeKitLocalState({ notes: rx93Multi }).notes).toBe(
      'Old <!--rx93:{"old":1}--> keep middle prose intact'
    );
    expect(sanitizeKitLocalState({ notes: kitMulti }).notes).toBe(
      'Old <!--kit:{"old":1}--> keep kit middle prose'
    );
    expect(sanitizeKitLocalState({ notes: partialOpen }).notes).toBe(
      'Typed <!--rx93:{ in note and kept going'
    );
    expect(sanitizeKitLocalState({ notes: bogusEnd }).notes).toBe(bogusEnd);

    const summaryStore = createMemoryStorage({
      [`${STATE_STORAGE_PREFIX}rx78-beyond-global`]: JSON.stringify({
        notes: '<!--kit:{"v":4}-->'
      }),
      [`${STATE_STORAGE_PREFIX}snaa-yr04-lancelot`]: JSON.stringify({
        notes: rx93Multi
      })
    });
    expect(readKitLocalProgressSummary('rx78-beyond-global', 24, summaryStore).hasProgress).toBe(false);
    expect(readKitLocalProgressSummary('snaa-yr04-lancelot', 20, summaryStore).hasProgress).toBe(true);

    // 2. Reject protocol-relative '//evil.example/kit.json' in fetchKitData
    let fetchCalled = false;
    const guardFetch = async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    };
    await expect(
      fetchKitData(
        'rx78-beyond-global',
        { id: 'rx78-beyond-global', dataPath: '//evil.example/kit.json' },
        { fetchImpl: guardFetch }
      )
    ).rejects.toMatchObject({ code: 'INVALID_KIT_DATA_PATH' });
    await expect(
      fetchKitData(
        'rx78-beyond-global',
        { id: 'rx78-beyond-global', dataPath: '///evil.example/kit.json' },
        { fetchImpl: guardFetch }
      )
    ).rejects.toMatchObject({ code: 'INVALID_KIT_DATA_PATH' });
    expect(fetchCalled).toBe(false);

    // 3. Block Object.prototype property keys (toString, valueOf, hasOwnProperty, etc.) in buildManualUrlMap
    const safeMap = buildManualUrlMap({
      manualBasePath: '/manuals/',
      manualPages: [
        { key: '__proto__' },
        { key: 'constructor' },
        { key: 'prototype' },
        { key: 'toString' },
        { key: 'valueOf' },
        { key: 'hasOwnProperty' },
        { key: 'toLocaleString' },
        { key: 'cover' }
      ],
      runnerVisualCrops: {
        A1: { sheet: 'toString' },
        A2: { sheet: 'runners_a' }
      },
      sections: [
        { id: 1, steps: [{ step: '1-1', pageKey: 'valueOf' }, { step: '1-2', pageKey: 'sec1_01' }] }
      ]
    });
    for (const forbidden of [
      '__proto__',
      'constructor',
      'prototype',
      'toString',
      'valueOf',
      'hasOwnProperty',
      'toLocaleString'
    ]) {
      expect(Object.prototype.hasOwnProperty.call(safeMap, forbidden)).toBe(false);
    }
    expect(() => String(safeMap)).not.toThrow();
    expect(safeMap.cover).toBe('/manuals/cover.webp');
    expect(safeMap.runners_a).toBe('/manuals/runners_a.webp');
    expect(safeMap.sec1_01).toBe('/manuals/sec1_01.webp');
  });
});

// ============================================================================
// 4. SRC/FIREBASECLIENT.JS & FIRESTORE.RULES — MULTI-KIT CLOUD SYNC & SECURITY
// ============================================================================

describe('R6-M1 • Kit-Aware src/firebaseClient.js & CEL v2 firestore.rules', () => {
  test('getSessionDocId and parseKitIdFromSessionDocId handle underscores, regex chars, and block spoofing', () => {
    expect(FB_DEFAULT_KIT_ID).toBe('rx93-nu-verka');
    expect(LEGACY_RX93_PREFIX).toBe('rx93');
    expect(isLegacyRx93Kit(undefined)).toBe(true);
    expect(isLegacyRx93Kit('rx93')).toBe(true);
    expect(isLegacyRx93Kit('rx93-nu-verka')).toBe(true);
    expect(isLegacyRx93Kit('rx78-beyond-global')).toBe(false);

    const trickyUids = ['u_1_2', 'rx93_meta_uid', 'user.1+2[x]|y*z'];
    for (const uid of trickyUids) {
      expect(getSessionDocId('rx93-nu-verka', uid)).toBe(`rx93_${uid}`);
      expect(getSessionDocId('rx93', uid)).toBe(`rx93_${uid}`);
      expect(getSessionDocId(undefined, uid)).toBe(`rx93_${uid}`);
      expect(parseKitIdFromSessionDocId(`rx93_${uid}`, uid)).toBe('rx93-nu-verka');

      for (const kitId of EXPECTED_KIT_IDS.slice(1)) {
        const docId = getSessionDocId(kitId, uid);
        expect(docId).toBe(`${kitId}_${uid}`);
        expect(parseKitIdFromSessionDocId(docId, uid)).toBe(kitId);
        expect(parseKitIdFromSessionDocId(docId)).toBe(kitId);
      }
    }

    // Underscore-prefix spoofing: attacker with uid='b' cannot claim 'rx78-beyond-global_a_b'
    expect(parseKitIdFromSessionDocId('rx78-beyond-global_a_b', 'b')).toBeNull();
    // Foreign UID mismatch
    expect(parseKitIdFromSessionDocId('rx78-beyond-global_alice', 'bob')).toBeNull();

    // Invalid slugs & length caps
    for (const badSlug of ['bad_slug', 'a', '-lead', 'trail-', 'x'.repeat(50), 'no space']) {
      expect(normalizeFirebaseKitId(badSlug)).toBeNull();
      expect(() => getSessionDocId(badSlug, 'uid123')).toThrow();
    }
    expect(() => getSessionDocId('rx93-nu-verka', '')).toThrow();
    expect(() => getSessionDocId('koto-fa001-stylet-xf3', 'u'.repeat(115))).toThrow(RangeError);
  });

  test('subscribeUserBuildSession fixes snap.docs[0] bug, isolates kits, skips foreign docs, and cleans up both listeners', () => {
    const uid = 'builder_u_1';
    const user = { uid, email: 'builder@example.com' };
    let authCb = null;
    let snapNextCb = null;
    let authUnsubCount = 0;
    let snapUnsubCount = 0;

    const adapter = {
      onAuthStateChanged(cb) {
        authCb = cb;
        return () => {
          authUnsubCount += 1;
        };
      },
      subscribeOwnerSessions(_uid, onNext) {
        snapNextCb = onNext;
        return () => {
          snapUnsubCount += 1;
        };
      }
    };

    const events = [];
    const unsub = subscribeUserBuildSession(
      (u, activeSession, meta) => {
        events.push({ u, activeSession, meta });
      },
      null,
      { adapter }
    );

    // Emit signed-out first
    authCb(null);
    expect(events[0].u).toBeNull();
    expect(events[0].activeSession).toBeNull();
    expect(events[0].meta.activeKitId).toBe('rx93-nu-verka');
    expect(events[0].meta.sessionsByKitId).toEqual({});

    // Emit signed-in with lexicographically earlier kit before rx93 + foreign doc + stray rx93-nu-verka doc
    authCb(user);
    snapNextCb({
      docs: [
        {
          id: `inera-ruling-type01_${uid}`,
          data: () => ({ ownerId: uid, currentStep: '4-2', kitName: 'In Era+' })
        },
        {
          id: `rx93-nu-verka_${uid}`,
          data: () => ({ ownerId: uid, currentStep: '1-2', kitName: 'Stray RX93' })
        },
        {
          id: `rx93_${uid}`,
          data: () => ({ ownerId: uid, currentStep: '5-7', kitName: DEFAULT_RX93_KIT_NAME })
        },
        {
          id: `rx78-beyond-global_foreign_user`,
          data: () => ({ ownerId: 'foreign_user', currentStep: '7-4', kitName: 'Foreign' })
        }
      ]
    });

    const latest = events[events.length - 1];
    expect(latest.u.uid).toBe(uid);
    // Must pick canonical rx93_builder_u_1 (NOT docs[0] inera-ruling-type01 and NOT stray rx93-nu-verka!)
    expect(latest.activeSession.id).toBe(`rx93_${uid}`);
    expect(latest.activeSession.currentStep).toBe('5-7');
    expect(Object.keys(latest.meta.sessionsByKitId).sort()).toEqual([
      'inera-ruling-type01',
      'rx93-nu-verka'
    ]);
    expect(latest.meta.docIdsByKitId['rx93-nu-verka']).toBe(`rx93_${uid}`);
    expect(latest.meta.sessionsByKitId['rx78-beyond-global']).toBeUndefined();

    // Unsubscribing cleans up BOTH onSnapshot and onAuthStateChanged
    unsub();
    expect(snapUnsubCount).toBe(1);
    expect(authUnsubCount).toBe(1);

    // Subscribing for an unsaved kit delivers null activeSession without bleeding RX-93
    const rx78Events = [];
    const unsubRx78 = subscribeUserBuildSession(
      (u, activeSession, meta) => rx78Events.push({ u, activeSession, meta }),
      { kitId: 'rx78-beyond-global', adapter }
    );
    authCb(user);
    snapNextCb({
      docs: [{ id: `rx93_${uid}`, data: () => ({ ownerId: uid, currentStep: '9-1' }) }]
    });
    expect(rx78Events[0].activeSession).toBeNull();
    expect(rx78Events[0].meta.sessionsByKitId['rx93-nu-verka'].currentStep).toBe('9-1');
    unsubRx78();
  });

  test('sanitizeBuildSessionPayload & buildSafeBuildSessionDoc enforce 9-key schema, kit allowlists, and trailer-preserving 1000-char notes cap', () => {
    const fakeTs = { _ts: true };

    // 1. RX-93 strict enforcement + trailer-preserving truncation with emoji surrogate pairs
    const trailer = '\n<!--rx93:{"v":3,"dm":"batch_end","cm":"gray_cad","ex":["BASE"],"dz":["DZ-01","DZ-10"]}-->';
    const prose = 'Nhật ký lắp RX-93 🚀🔧 cắt vỉ sạch sẽ. '.repeat(40);
    const combinedNotes = `${prose}${trailer}`;
    expect(combinedNotes.length).toBeGreaterThan(1400);

    const rx93Built = buildSafeBuildSessionDoc(
      'rx93-nu-verka',
      'u_1',
      {
        routeMode: 'orig',
        currentStep: '3-1', // invalid RX-93 step -> fallback '1-1'
        completedSteps: ['1-1', '3-1', '11-5', '1-1'],
        completedRunners: ['A1', 'BASE', 'PE_A47', 'DECAL', 'SB-13', 'H1', 'G6'],
        notes: combinedNotes,
        extraInjectedField: 'should-be-dropped'
      },
      {
        validStepIds: new Set(['3-1', '99-99']), // MUST be ignored for RX-93!
        validRunnerIds: new Set(['SB-13', 'H1']), // MUST be ignored for RX-93!
        timestampFactory: () => fakeTs
      }
    );

    expect(rx93Built.sessionId).toBe('rx93_u_1');
    expect(Object.keys(rx93Built.createDoc).sort()).toEqual([...ALLOWED_FIRESTORE_KEYS].sort());
    expect(Object.keys(rx93Built.mutableFields).sort()).toEqual([
      'completedRunners', 'completedSteps', 'currentStep', 'kitName', 'notes', 'routeMode', 'updatedAt'
    ]);
    expect(rx93Built.createDoc.currentStep).toBe('1-1');
    expect(rx93Built.createDoc.completedSteps).toEqual(['1-1', '11-5']);
    expect(rx93Built.createDoc.completedRunners).toEqual(['A1', 'G6']);
    expect(rx93Built.createDoc.notes.length).toBeLessThanOrEqual(1000);
    assertNoLoneSurrogates(rx93Built.createDoc.notes);
    expect(rx93Built.createDoc.notes.endsWith(trailer)).toBe(true);

    // 2. Non-string notes coerced to '' (never '[object Object]')
    const nonStr = sanitizeBuildSessionPayload(
      { notes: { hacked: true }, currentStep: '1-1' },
      { kitId: 'rx93-nu-verka', uid: 'u_1', timestampFactory: () => fakeTs }
    );
    expect(nonStr.notes).toBe('');

    // 3. Multi-kit allows brand runners (SB-13, H1, FA-CORE, A..H, J, K), filters accessories & bad tokens, preserves <!--kit:{...}--> trailer
    const kitTrailer = '\n<!--kit:{"v":4,"dm":"none","cm":"verified"}-->';
    const kitDoc = buildSafeBuildSessionDoc(
      'koto-fa001-stylet-xf3',
      'u_2',
      {
        kitName: 'Kotobukiya Stylet XF-3',
        currentStep: '6-3',
        completedSteps: ['1-1', '1-1,1-2', '1-1;1-2', '<svg>', '6-3'],
        completedRunners: ['FA-CORE', 'J', 'K', 'A', 'DECAL_FA01', 'ALLOY_FRAME', 'bad,runner'],
        notes: 'Frame Arms 3mm 🔧 '.repeat(80) + kitTrailer
      },
      {
        validStepIds: new Set(['1-1', '6-3']),
        validRunnerIds: new Set(['FA-CORE', 'A', 'B', 'C', 'D', 'E', 'F', 'J', 'K']),
        timestampFactory: () => fakeTs
      }
    );
    expect(kitDoc.sessionId).toBe('koto-fa001-stylet-xf3_u_2');
    expect(Object.keys(kitDoc.createDoc).sort()).toEqual([...ALLOWED_FIRESTORE_KEYS].sort());
    expect(kitDoc.createDoc.completedSteps).toEqual(['1-1', '6-3']);
    expect(kitDoc.createDoc.completedRunners).toEqual(['FA-CORE', 'J', 'K', 'A']);
    expect(kitDoc.createDoc.notes.length).toBeLessThanOrEqual(1000);
    assertNoLoneSurrogates(kitDoc.createDoc.notes);
    expect(kitDoc.createDoc.notes.endsWith(kitTrailer)).toBe(true);
    expect(safeSliceUtf16('ABC🚀', 4)).toBe('ABC');
    expect(isPermissionDeniedError({ code: 'permission-denied' })).toBe(true);
    expect(isPermissionDeniedError(new Error('Missing or insufficient permissions'))).toBe(true);
  });

  test('saveBuildSessionProgress supports legacy 2-arg, multi-kit sync, graceful permission-denied on getDoc/setDoc, and auth propagation', async () => {
    const uid = 'sync_u_1';
    const fakeTs = { _ts: true };
    const dbState = new Map();

    const makeAdapter = (overrides = {}) => ({
      ensureGoogleSignedIn: async () => ({ uid, email: 'test@example.com' }),
      serverTimestamp: () => fakeTs,
      getSessionExists: async (id) => dbState.has(id),
      createSession: async (id, docData) => {
        dbState.set(id, { ...docData });
      },
      updateSession: async (id, patch) => {
        dbState.set(id, { ...(dbState.get(id) || {}), ...patch });
      },
      ...overrides
    });

    // 1. Legacy RX-93 create (returns string sessionId when legacyReturn: true)
    const rx93Id = await saveBuildSessionProgress(
      { currentStep: '1-3', completedSteps: ['1-1', '1-2'], completedRunners: ['A1'], notes: 'ok' },
      null,
      { legacyReturn: true, adapter: makeAdapter() }
    );
    expect(rx93Id).toBe(`rx93_${uid}`);
    expect(dbState.has(`rx93_${uid}`)).toBe(true);
    expect(Object.keys(dbState.get(`rx93_${uid}`)).sort()).toEqual([...ALLOWED_FIRESTORE_KEYS].sort());

    // 2. Multi-kit create & update succeeds against multi-kit-enabled adapter
    const mkCreate = await saveBuildSessionProgress(
      'rx78-beyond-global',
      { currentStep: '2-3', completedSteps: ['1-1', '1-2'], completedRunners: ['A1', 'SB-13'], notes: 'HGUC' },
      null,
      {
        kitName: 'RX-78-2 Beyond Global',
        validRunnerIds: new Set(['A1', 'A2', 'B1', 'C1', 'D1', 'SB-13']),
        adapter: makeAdapter()
      }
    );
    expect(mkCreate).toEqual({
      ok: true,
      synced: true,
      status: 'synced',
      sessionId: `rx78-beyond-global_${uid}`,
      kitId: 'rx78-beyond-global',
      operation: OperationType.CREATE
    });

    const mkUpdate = await saveBuildSessionProgress(
      'rx78-beyond-global',
      { currentStep: '3-4', completedSteps: ['1-1', '1-2', '2-3'], completedRunners: ['A1', 'SB-13'], notes: 'HGUC2' },
      `rx78-beyond-global_${uid}`,
      { adapter: makeAdapter() }
    );
    expect(mkUpdate.operation).toBe(OperationType.UPDATE);

    // 3. Graceful permission-denied on BOTH getSessionExists AND createSession for non-RX-93 (rx93 untouched!)
    const rx93SnapshotBefore = JSON.stringify(dbState.get(`rx93_${uid}`));
    const denyGet = await saveBuildSessionProgress(
      'mnq-xh05-aobing',
      { currentStep: '1-1', completedRunners: ['H1'] },
      null,
      {
        adapter: makeAdapter({
          getSessionExists: async () => {
            const err = new Error('Missing or insufficient permissions');
            err.code = 'permission-denied';
            throw err;
          }
        })
      }
    );
    expect(denyGet).toEqual({
      ok: false,
      synced: false,
      status: 'permission_denied_local_only',
      sessionId: `mnq-xh05-aobing_${uid}`,
      kitId: 'mnq-xh05-aobing',
      code: 'permission-denied',
      message: MULTI_KIT_RULES_PENDING_MESSAGE
    });

    const denySet = await saveBuildSessionProgress(
      'mnq-xh05-aobing',
      { currentStep: '1-2', completedRunners: ['H1'] },
      null,
      {
        adapter: makeAdapter({
          getSessionExists: async () => false,
          createSession: async () => {
            const err = new Error('PERMISSION_DENIED');
            err.code = 'permission-denied';
            throw err;
          }
        })
      }
    );
    expect(denySet.status).toBe('permission_denied_local_only');
    expect(JSON.stringify(dbState.get(`rx93_${uid}`))).toBe(rx93SnapshotBefore);

    // 4. permission-denied on RX-93 STILL throws (never swallowed!)
    await expect(
      saveBuildSessionProgress(
        'rx93-nu-verka',
        { currentStep: '1-1' },
        null,
        {
          adapter: makeAdapter({
            getSessionExists: async () => {
              const err = new Error('permission-denied');
              err.code = 'permission-denied';
              throw err;
            }
          })
        }
      )
    ).rejects.toThrow(/permission-denied/i);

    // 5. Auth popup failure propagates directly untouched outside Firestore try/catch
    const popupErr = new Error('auth/popup-closed-by-user');
    await expect(
      saveBuildSessionProgress(
        'rx78-beyond-global',
        { currentStep: '1-1' },
        null,
        {
          adapter: makeAdapter({
            ensureGoogleSignedIn: async () => {
              throw popupErr;
            }
          })
        }
      )
    ).rejects.toBe(popupErr);
  });

  test('remediation: blocks prototype lookup leak, cross-kit RX-93 bleed on invalid/dotted kitId, and late-auth orphan listeners', () => {
    const uid = 'remed_u_1';
    const user = { uid, email: 'remed@example.com' };
    const rx93Snap = {
      docs: [{ id: `rx93_${uid}`, data: () => ({ ownerId: uid, currentStep: '9-1', kitName: 'RX-93' }) }]
    };

    // 1. Defect 1: { kitId: 'constructor' } MUST return activeSession === null (NEVER [Function: Object])
    {
      let authCb = null;
      let snapCb = null;
      const events = [];
      const adapter = {
        onAuthStateChanged(cb) {
          authCb = cb;
          return () => {};
        },
        subscribeOwnerSessions(_uid, onNext) {
          snapCb = onNext;
          return () => {};
        }
      };
      const unsub = subscribeUserBuildSession(
        (u, activeSession, meta) => events.push({ u, activeSession, meta }),
        { kitId: 'constructor', adapter }
      );
      authCb(user);
      snapCb(rx93Snap);
      expect(events.length).toBe(1);
      expect(events[0].activeSession).toBeNull();
      expect(typeof events[0].activeSession).not.toBe('function');
      expect(events[0].meta.sessionsByKitId['rx93-nu-verka'].id).toBe(`rx93_${uid}`);
      unsub();
    }

    // 2. Defect 2: explicit invalid/dotted/whitespace kitId MUST NEVER bleed RX-93 session
    for (const invalidKitId of ['rx93-ver.ka', 'bad_slug', '   ']) {
      let authCb = null;
      let snapCb = null;
      const events = [];
      const adapter = {
        onAuthStateChanged(cb) {
          authCb = cb;
          return () => {};
        },
        subscribeOwnerSessions(_uid, onNext) {
          snapCb = onNext;
          return () => {};
        }
      };
      const unsub = subscribeUserBuildSession(
        (u, activeSession, meta) => events.push({ u, activeSession, meta }),
        { kitId: invalidKitId, adapter }
      );
      authCb(user);
      snapCb(rx93Snap);
      expect(events.length).toBe(1);
      expect(events[0].activeSession).toBeNull();
      expect(events[0].meta.activeKitId).toBeNull();
      expect(events[0].meta.sessionsByKitId['rx93-nu-verka'].id).toBe(`rx93_${uid}`);
      unsub();
    }

    // 3. Defect 4: late authCb & late snapshot/error emissions after unsub() leak 0 listeners, fire 0 callbacks, and double unsub() is idempotent
    {
      let authCb = null;
      let snapSubCount = 0;
      let snapUnsubCount = 0;
      let authUnsubCount = 0;
      let lastSnapNext = null;
      let lastSnapErr = null;
      const events = [];
      const errors = [];

      const adapter = {
        onAuthStateChanged(cb) {
          authCb = cb;
          return () => {
            authUnsubCount += 1;
          };
        },
        subscribeOwnerSessions(_uid, onNext, onError) {
          snapSubCount += 1;
          lastSnapNext = onNext;
          lastSnapErr = onError;
          return () => {
            snapUnsubCount += 1;
          };
        }
      };

      // Case A: unsub() before any auth emission -> late authCb must NOT subscribe or invoke callbacks
      const unsubEarly = subscribeUserBuildSession(
        (u, s, m) => events.push({ u, s, m }),
        (e) => errors.push(e),
        { adapter }
      );
      unsubEarly();
      unsubEarly(); // double unsub must be idempotent
      expect(authUnsubCount).toBe(1);
      authCb({ uid: 'u_late' });
      authCb(null);
      expect(snapSubCount).toBe(0);
      expect(snapUnsubCount).toBe(0);
      expect(events.length).toBe(0);
      expect(errors.length).toBe(0);

      // Case B: unsub() after snapshot subscription -> late onNext / onError must invoke 0 callbacks & double unsub calls unsubSnap/unsubAuth once
      snapSubCount = 0;
      snapUnsubCount = 0;
      authUnsubCount = 0;
      const unsubActive = subscribeUserBuildSession(
        (u, s, m) => events.push({ u, s, m }),
        (e) => errors.push(e),
        { adapter }
      );
      authCb(user);
      expect(snapSubCount).toBe(1);
      unsubActive();
      unsubActive();
      expect(snapUnsubCount).toBe(1);
      expect(authUnsubCount).toBe(1);
      lastSnapNext(rx93Snap);
      lastSnapErr(new Error('late error'));
      authCb(user);
      expect(snapSubCount).toBe(1);
      expect(events.length).toBe(0);
      expect(errors.length).toBe(0);
    }
  });

  test('remediation: multi-marker trailer preservation, whitespace UID/kitId rejection, and accurate GET operationType telemetry', async () => {
    const fakeTs = { _ts: true };

    // 1. Defect 3: All 3 multi-marker prose cases preserve the real end trailer within <= 1000 UTF-16 units and 0 lone surrogates
    const multiCases = [
      {
        input: 'Old <!--rx93:{"old":1}--> ' + 'A'.repeat(980) + '\n<!--rx93:{"d":"batch_end"}-->',
        expectedTail: '\n<!--rx93:{"d":"batch_end"}-->'
      },
      {
        input: 'Old <!--kit:{"old":1}--> ' + 'B'.repeat(980) + '\n<!--kit:{"d":"batch_end"}-->',
        expectedTail: '\n<!--kit:{"d":"batch_end"}-->'
      },
      {
        input: 'Typed <!--rx93:{ in note ' + 'C'.repeat(985) + '\n<!--rx93:{"d":"batch_end"}-->',
        expectedTail: '\n<!--rx93:{"d":"batch_end"}-->'
      },
      {
        input: 'Old <!--rx93:{"old":1}--> ' + '🚀'.repeat(500) + '\n<!--rx93:{"d":"batch_end"}-->',
        expectedTail: '\n<!--rx93:{"d":"batch_end"}-->'
      }
    ];
    for (const tc of multiCases) {
      const sanitized = sanitizeBuildSessionPayload(
        { notes: tc.input, currentStep: '1-1' },
        { kitId: 'rx93-nu-verka', uid: 'u1', timestampFactory: () => fakeTs }
      );
      expect(sanitized.notes.length).toBeLessThanOrEqual(1000);
      assertNoLoneSurrogates(sanitized.notes);
      expect(sanitized.notes.endsWith(tc.expectedTail)).toBe(true);
    }

    // Single oversized trailer (> 1000 chars) still clamps safely with 0 lone surrogates
    const hugeTrailer = '<!--rx93:{"x":"' + '🚀'.repeat(600) + '"}-->';
    const hugeRes = sanitizeBuildSessionPayload(
      { notes: hugeTrailer, currentStep: '1-1' },
      { kitId: 'rx93-nu-verka', uid: 'u1', timestampFactory: () => fakeTs }
    );
    expect(hugeRes.notes.length).toBeLessThanOrEqual(1000);
    assertNoLoneSurrogates(hugeRes.notes);

    // 2. Secondary fixes: whitespace-only kitId ('   ') & whitespace/padded UIDs ('   ', ' u1 ') rejected
    expect(normalizeFirebaseKitId('   ')).toBeNull();
    expect(normalizeFirebaseKitId('\t\n')).toBeNull();
    expect(isLegacyRx93Kit('   ')).toBe(false);
    expect(() => getSessionDocId('   ', 'u1')).toThrow();
    expect(() => getSessionDocId('rx93-nu-verka', '   ')).toThrow();
    expect(() => getSessionDocId('rx93-nu-verka', ' u1 ')).toThrow();
    expect(() => getSessionDocId('rx93-nu-verka', 'u1 ')).toThrow();
    expect(() => buildSafeBuildSessionDoc('rx93-nu-verka', '   ', { currentStep: '1-1' })).toThrow();
    expect(() => buildSafeBuildSessionDoc('rx93-nu-verka', ' u1 ', { currentStep: '1-1' })).toThrow();
    expect(parseKitIdFromSessionDocId('rx93_ u1 ', ' u1 ')).toBeNull();
    expect(parseKitIdFromSessionDocId('rx93_   ')).toBeNull();
    await expect(saveBuildSessionProgress('   ', { currentStep: '1-1' })).rejects.toThrow(/Invalid kitId/i);

    // 3. Secondary fix: accurate operationType telemetry ('get' when getSessionExists throws)
    const makeErrAdapter = (overrides) => ({
      ensureGoogleSignedIn: async () => ({ uid: 'u_tel', email: 'tel@example.com' }),
      serverTimestamp: () => fakeTs,
      getSessionExists: async () => false,
      createSession: async () => {},
      updateSession: async () => {},
      ...overrides
    });

    // RX-93 getSessionExists failure -> operationType === "get"
    let rx93GetErr = null;
    try {
      await saveBuildSessionProgress(
        'rx93-nu-verka',
        { currentStep: '1-1' },
        null,
        {
          adapter: makeErrAdapter({
            getSessionExists: async () => {
              const e = new Error('permission-denied');
              e.code = 'permission-denied';
              throw e;
            }
          })
        }
      );
    } catch (e) {
      rx93GetErr = JSON.parse(e.message);
    }
    expect(rx93GetErr).not.toBeNull();
    expect(rx93GetErr.operationType).toBe(OperationType.GET);
    expect(rx93GetErr.path).toBe('buildSessions/rx93_u_tel');

    // Multi-kit getSessionExists non-permission failure ('unavailable') -> operationType === "get"
    let mkGetErr = null;
    try {
      await saveBuildSessionProgress(
        'rx78-beyond-global',
        { currentStep: '1-1' },
        null,
        {
          adapter: makeErrAdapter({
            getSessionExists: async () => {
              const e = new Error('Service unavailable');
              e.code = 'unavailable';
              throw e;
            }
          })
        }
      );
    } catch (e) {
      mkGetErr = JSON.parse(e.message);
    }
    expect(mkGetErr).not.toBeNull();
    expect(mkGetErr.operationType).toBe(OperationType.GET);
    expect(mkGetErr.path).toBe('buildSessions/rx78-beyond-global_u_tel');

    // createSession failure -> operationType === "create", updateSession failure -> operationType === "update"
    let createErr = null;
    try {
      await saveBuildSessionProgress(
        'rx93-nu-verka',
        { currentStep: '1-1' },
        null,
        {
          adapter: makeErrAdapter({
            getSessionExists: async () => false,
            createSession: async () => {
              throw new Error('write failed');
            }
          })
        }
      );
    } catch (e) {
      createErr = JSON.parse(e.message);
    }
    expect(createErr.operationType).toBe(OperationType.CREATE);

    let updateErr = null;
    try {
      await saveBuildSessionProgress(
        'rx93-nu-verka',
        { currentStep: '1-1' },
        'rx93_u_tel',
        {
          adapter: makeErrAdapter({
            updateSession: async () => {
              throw new Error('update failed');
            }
          })
        }
      );
    } catch (e) {
      updateErr = JSON.parse(e.message);
    }
    expect(updateErr.operationType).toBe(OperationType.UPDATE);
  });

  test('firestore.rules static CEL v2 hygiene & behavioral security mirror', () => {
    const rules = fs.readFileSync(FIRESTORE_RULES_PATH, 'utf8');

    // Static CEL v2 syntax & security hygiene
    expect(rules).toContain("rules_version = '2';");
    for (const key of ALLOWED_FIRESTORE_KEYS) {
      expect(rules).toContain(`'${key}'`);
    }
    expect(rules).not.toContain('.endsWith(');
    expect(rules).not.toContain('.startsWith(');
    expect(rules).not.toMatch(/\.matches\([^)]*request\.auth\.uid/);
    expect(rules).toContain('match /{document=**}');
    expect(rules).toContain('allow read, write: if false;');

    // Verify exact 100 RX-93 step IDs & 37 runner IDs preserved in firestore.rules
    for (const sid of RX93_VALID_STEP_IDS) {
      expect(rules).toContain(`'${sid}'`);
    }
    expect(rules).not.toContain("'3-1'");
    for (const rid of RX93_VALID_RUNNER_IDS) {
      expect(rules).toContain(`'${rid}'`);
    }

    // Faithful CEL v2 behavioral mirror matching firestore.rules logic verbatim
    const celHasOwnUidSuffix = (sessionId, uid) =>
      typeof uid === 'string' &&
      uid.length >= 1 &&
      sessionId.length <= 128 &&
      sessionId.length >= uid.length + 3 &&
      sessionId.slice(sessionId.length - uid.length - 1, sessionId.length) === `_${uid}`;

    const celSessionKitPrefix = (sessionId, uid) =>
      sessionId.slice(0, sessionId.length - uid.length - 1);

    const celIsValidKitSlug = (slug) =>
      slug.length >= 2 && slug.length <= 49 && KIT_SLUG_RE.test(slug);

    const celIsLegacyRx93 = (sessionId, uid) =>
      typeof uid === 'string' && uid.length >= 1 && sessionId.length <= 128 && sessionId === `rx93_${uid}`;

    const celIsMultiKit = (sessionId, uid) =>
      celHasOwnUidSuffix(sessionId, uid) &&
      celIsValidKitSlug(celSessionKitPrefix(sessionId, uid)) &&
      celSessionKitPrefix(sessionId, uid) !== 'rx93' &&
      celSessionKitPrefix(sessionId, uid) !== 'rx93-nu-verka';

    const celIsValidTokenList = (items, commaRe, semiRe) =>
      items.length === 0 || (commaRe.test(items.join(',')) && semiRe.test(items.join(';')));

    const stepCommaRe = /^[A-Za-z0-9_-]{1,32}(,[A-Za-z0-9_-]{1,32})*$/;
    const stepSemiRe = /^[A-Za-z0-9_-]{1,32}(;[A-Za-z0-9_-]{1,32})*$/;
    const runnerCommaRe = /^[A-Za-z0-9_-]{1,24}(,[A-Za-z0-9_-]{1,24})*$/;
    const runnerSemiRe = /^[A-Za-z0-9_-]{1,24}(;[A-Za-z0-9_-]{1,24})*$/;

    const celIsValidBuildSession = (sessionId, uid, data) => {
      const keys = Object.keys(data);
      const hasExact9 =
        ALLOWED_FIRESTORE_KEYS.every((k) => keys.includes(k)) &&
        keys.every((k) => ALLOWED_FIRESTORE_KEYS.includes(k));
      if (!hasExact9) return false;
      if (data.ownerId !== uid) return false;
      if (typeof data.kitName !== 'string' || data.kitName.length < 1 || data.kitName.length > 160) return false;
      if (data.routeMode !== 'smart' && data.routeMode !== 'orig') return false;
      if (typeof data.notes !== 'string' || data.notes.length > 1000) return false;

      if (celIsLegacyRx93(sessionId, uid)) {
        return (
          RX93_VALID_STEP_IDS.has(data.currentStep) &&
          Array.isArray(data.completedSteps) &&
          data.completedSteps.length <= 100 &&
          new Set(data.completedSteps).size === data.completedSteps.length &&
          data.completedSteps.every((s) => RX93_VALID_STEP_IDS.has(s)) &&
          data.completedSteps.join('').length <= 700 &&
          Array.isArray(data.completedRunners) &&
          data.completedRunners.length <= 37 &&
          new Set(data.completedRunners).size === data.completedRunners.length &&
          data.completedRunners.every((r) => RX93_VALID_RUNNER_IDS.has(r)) &&
          data.completedRunners.join('').length <= 200
        );
      }

      if (celIsMultiKit(sessionId, uid)) {
        return (
          SAFE_STEP_ID_RE.test(data.currentStep) &&
          Array.isArray(data.completedSteps) &&
          data.completedSteps.length <= 200 &&
          new Set(data.completedSteps).size === data.completedSteps.length &&
          data.completedSteps.join('').length <= 1400 &&
          celIsValidTokenList(data.completedSteps, stepCommaRe, stepSemiRe) &&
          Array.isArray(data.completedRunners) &&
          data.completedRunners.length <= 100 &&
          new Set(data.completedRunners).size === data.completedRunners.length &&
          data.completedRunners.join('').length <= 600 &&
          celIsValidTokenList(data.completedRunners, runnerCommaRe, runnerSemiRe)
        );
      }
      return false;
    };

    const ts = { _ts: true };
    const regexUid = 'user.1+2[x]_9';

    // All 6 kits pass CEL mirror with tricky regex+underscore UID
    for (const id of EXPECTED_KIT_IDS) {
      const kit = JSON.parse(fs.readFileSync(path.join(KITS_DIR, id, 'kit.json'), 'utf8'));
      const built = buildSafeBuildSessionDoc(
        id,
        regexUid,
        {
          kitName: kit.kitName,
          routeMode: 'smart',
          currentStep: kit.stepWorkflow.order[0],
          completedSteps: kit.stepWorkflow.order.slice(0, 3),
          completedRunners: Object.keys(kit.runners).slice(0, 5),
          notes: `Test ${id}`
        },
        { timestampFactory: () => ts }
      );
      expect(celIsValidBuildSession(built.sessionId, regexUid, built.createDoc)).toBe(true);
    }

    // Security rejection cases
    expect(celIsMultiKit(`rx93-nu-verka_${regexUid}`, regexUid)).toBe(false); // split-brain blocked!
    expect(celIsMultiKit(`rx78-beyond-global_alice_${regexUid}`, regexUid)).toBe(false); // underscore spoofing blocked!
    expect(celIsMultiKit('rx78-beyond-global_userX1+2[x]_9', regexUid)).toBe(false); // dot NOT treated as regex wildcard!

    const validMk = buildSafeBuildSessionDoc(
      'rx78-beyond-global',
      regexUid,
      { currentStep: '1-1', completedSteps: ['1-1'], completedRunners: ['SB-13'] },
      { timestampFactory: () => ts }
    );
    // Delimiter smuggling rejected by dual comma/semicolon check
    expect(
      celIsValidBuildSession(validMk.sessionId, regexUid, {
        ...validMk.createDoc,
        completedSteps: ['1-1,1-2']
      })
    ).toBe(false);
    expect(
      celIsValidBuildSession(validMk.sessionId, regexUid, {
        ...validMk.createDoc,
        completedSteps: ['1-1;1-2']
      })
    ).toBe(false);
    // Extra top-level key rejected
    expect(
      celIsValidBuildSession(validMk.sessionId, regexUid, {
        ...validMk.createDoc,
        kitId: 'rx78-beyond-global'
      })
    ).toBe(false);
    // Cross-user ownerId rejected
    expect(
      celIsValidBuildSession(validMk.sessionId, regexUid, {
        ...validMk.createDoc,
        ownerId: 'other_user'
      })
    ).toBe(false);
  });
});
