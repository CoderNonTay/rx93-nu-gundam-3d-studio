import { describe, test, expect, beforeEach, afterEach, afterAll } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import {
  MASTER_DECAL_ZONES,
  render2DAssemblyDiagramSVG,
  renderMasterDecalBlueprintSVG,
  registerKit2DArtwork,
  getRegisteredKit2DArtwork,
} from '../../src/manual2d.js';
import {
  parseSvgPathSubpaths,
  extractSemanticUiBoxes,
  validateAndCompileDiagrams,
} from '../../scripts/build_rx93_2d_diagrams.mjs';

const ROOT = path.resolve(import.meta.dir, '../..');
const RX93_KIT_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/kit.json');
const RX93_BUNDLE_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/diagrams/bundle.json');
const BUNDLE_JS_PATH = path.join(ROOT, 'public/bundle.js');
const MANUAL2D_PATH = path.join(ROOT, 'src/manual2d.js');

const RX93_KIT = JSON.parse(fs.readFileSync(RX93_KIT_PATH, 'utf8'));
const ALL_STEPS = RX93_KIT.sections.flatMap((sec) => sec.steps);

const NON_RX93_KIT_IDS = [
  'rx78-beyond-global',
  'mnq-xh05-aobing',
  'inera-ruling-type01',
  'snaa-yr04-lancelot',
  'koto-fa001-stylet-xf3',
];

const PURE_COMBINE_STEPS = new Set(['3-10', '3-15', '4-3', '4-10', '5-14', '8-6']);
const FORBIDDEN_PHANTOM_RUNNERS = new Set(['BASE', 'PE', 'PE_A47', 'DECAL']);
const EXPECTED_DECAL_STEPS = new Set([
  '1-1', '1-3', '2-9', '3-12', '4-8', '4-9', '5-7', '5-9', '7-4', '7-5', '8-4', '10-2', '11-5',
]);
const BENCHMARK_STEPS = ['1-1', '1-2', '1-3', '2-1', '3-12', '4-8', '5-7', '7-1', '10-2', '11-5', '12-3'];

const CANONICAL_12_BP_VARS = new Set([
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
  '--bp-tray',
]);

const FORBIDDEN_LIGHT_FILLS = new Set([
  '#ffffff',
  '#fff',
  '#f8fafc',
  '#fcfbf9',
  '#fff1f2',
  '#fffbeb',
  '#ecfdf5',
  '#f0f9ff',
  '#f1f5f9',
  '#fff7ed',
  '#f8f7f4',
  'white',
  'snow',
  'ivory',
  'ghostwhite',
  'whitesmoke',
]);

function rx93Opts(decalMode = 'step', showFooterPills = false) {
  return {
    kitId: RX93_KIT.id,
    decalMode,
    showFooterPills,
    brandBadge: "FARMER'S CREATION 2D BLUEPRINT",
    stepDecalOverlays: RX93_KIT.stepDecalOverlays,
    stepDecalNotes: RX93_KIT.stepDecalNotes,
    internalDecalTraps: RX93_KIT.internalDecalTraps,
  };
}

function assertCanonicalBpVarsOnly(svg) {
  const vars = [...svg.matchAll(/var\(\s*(--bp-[a-z0-9-]+)/g)].map((m) => m[1]);
  expect(vars.length).toBeGreaterThan(0);
  for (const v of vars) {
    expect(CANONICAL_12_BP_VARS.has(v)).toBe(true);
  }
}

function assertBodyColorsAndRadii(svg) {
  const defsEnd = svg.indexOf('</defs>');
  expect(defsEnd).toBeGreaterThan(0);
  const body = svg.slice(defsEnd + 7);
  expect(body).not.toMatch(/\brx="(?:9|10|11)"/);
  for (const m of body.matchAll(/<(rect|path|polygon)\b([^>]*)>/gi)) {
    const tag = m[1].toLowerCase();
    const attrs = m[2];
    const fillMatch = attrs.match(/\bfill="([^"]+)"/i);
    if (fillMatch) {
      expect(FORBIDDEN_LIGHT_FILLS.has(fillMatch[1].trim().toLowerCase())).toBe(false);
    }
    if (tag === 'rect') {
      const rxMatch = attrs.match(/\brx="([\d.]+)"/);
      if (rxMatch) {
        expect(Number(rxMatch[1])).toBeLessThanOrEqual(6);
      }
    }
  }
}

function assertLocalUrlRefsResolve(svg) {
  const defsMatch = svg.match(/<defs>([\s\S]*?)<\/defs>/);
  expect(defsMatch).not.toBeNull();
  const defsIds = new Set([...defsMatch[1].matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) {
    expect(defsIds.has(m[1])).toBe(true);
  }
}

function runPythonXmlBatch(items) {
  const pyScript = `
import json, sys, xml.etree.ElementTree as ET
items = json.loads(sys.stdin.read())
for it in items:
    try:
        ET.fromstring(it["xml"])
    except Exception as exc:
        print(f"XML_FAIL:{it['id']}:{exc}")
        sys.exit(1)
print(f"XML_OK:{len(items)}")
`;
  const res = spawnSync('python3', ['-c', pyScript], {
    input: JSON.stringify(items),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  expect(res.status).toBe(0);
  expect(res.stdout.trim()).toBe(`XML_OK:${items.length}`);
}

function polygonArea(pts) {
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    acc += x1 * y2 - x2 * y1;
  }
  return Math.abs(acc) * 0.5;
}

function computePointsBBox(groups) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pts of groups) {
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

function canonicalRingHash(pts, minX, minY, w, h, mirrorX = false) {
  const safeW = Math.max(1e-3, w);
  const safeH = Math.max(1e-3, h);
  const q = [];
  for (const [x, y] of pts) {
    const nx = mirrorX ? 1 - (x - minX) / safeW : (x - minX) / safeW;
    const ny = (y - minY) / safeH;
    const gx = Math.round(nx * 20);
    const gy = Math.round(ny * 20);
    if (!q.length || q[q.length - 1][0] !== gx || q[q.length - 1][1] !== gy) {
      q.push([gx, gy]);
    }
  }
  if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) {
    q.pop();
  }
  if (!q.length) return '';
  const encodeRot = (arr) => {
    let best = null;
    for (let s = 0; s < arr.length; s++) {
      let str = '';
      for (let i = 0; i < arr.length; i++) {
        const [gx, gy] = arr[(s + i) % arr.length];
        str += (i ? ';' : '') + `${gx},${gy}`;
      }
      if (best === null || str < best) best = str;
    }
    return best;
  };
  const fwd = encodeRot(q);
  const rev = encodeRot([...q].reverse());
  return fwd < rev ? fwd : rev;
}

function computePartFingerprints(part) {
  const pSubpaths = [];
  for (const layer of part.layers) {
    if (layer.t !== 'p') continue;
    const sps = parseSvgPathSubpaths(layer.d);
    for (const sp of sps) {
      if (sp.points.length >= 3) pSubpaths.push(sp);
    }
  }
  expect(pSubpaths.length).toBeGreaterThanOrEqual(1);
  let largest = pSubpaths[0];
  let maxArea = -1;
  const spAreas = pSubpaths.map((sp) => {
    const area = polygonArea(sp.points);
    if (area > maxArea) {
      maxArea = area;
      largest = sp;
    }
    return { sp, area };
  });
  const sig = spAreas.filter((x) => x.area >= 0.05 * maxArea && x.area >= 4).map((x) => x.sp);
  const active = sig.length > 0 ? sig : pSubpaths;
  const bbox = computePointsBBox(active.map((sp) => sp.points));
  const fullHash = active
    .map((sp) => canonicalRingHash(sp.points, bbox.minX, bbox.minY, bbox.w, bbox.h, false))
    .filter(Boolean)
    .sort()
    .join('|');
  const mirrorHash = active
    .map((sp) => canonicalRingHash(sp.points, bbox.minX, bbox.minY, bbox.w, bbox.h, true))
    .filter(Boolean)
    .sort()
    .join('|');

  const pBbox = computePointsBBox([largest.points]);
  const primaryHash = canonicalRingHash(largest.points, pBbox.minX, pBbox.minY, pBbox.w, pBbox.h, false);
  const primaryAr = Math.max(1e-3, pBbox.w) / Math.max(1e-3, pBbox.h);
  return { fullHash, mirrorHash, primaryHash, primaryAr };
}

function extractMasterDecalUiBoxes(svg) {
  const boxes = [];
  // 1. Pins (.svg-decal-callout) & callout pills (.bp-callout) & panelBadge (<g><rect y="42"...>)
  const gRe = /<g\b([^>]*)>([\s\S]*?)<\/g>/g;
  let gm;
  while ((gm = gRe.exec(svg)) !== null) {
    const attrs = gm[1] || '';
    const body = gm[2] || '';
    const cls = (attrs.match(/\bclass="([^"]*)"/) || [])[1] || '';
    const isPin = cls.includes('svg-decal-callout');
    const isCallout = cls.includes('bp-callout');
    const firstRect = body.match(/<rect\b([^>]*)\/>/);
    if (!firstRect) continue;
    const rAttrs = firstRect[1];
    const num = (k) => {
      const m = rAttrs.match(new RegExp(`\\b${k}="([+-]?\\d+(?:\\.\\d+)?)"`));
      return m ? parseFloat(m[1]) : NaN;
    };
    const x = num('x');
    const y = num('y');
    const w = num('width');
    const h = num('height');
    const isPanelBadge = !cls && Math.abs(y - 42) < 1.5 && h <= 18;
    if ((isPin || isCallout || isPanelBadge) && [x, y, w, h].every(Number.isFinite)) {
      boxes.push({ kind: isPin ? 'pin' : isCallout ? 'callout' : 'panelBadge', x, y, x2: x + w, y2: y + h });
    }
  }
  // 2. Standalone DZ-10 warning banner (190 <= y <= 220, w >= 120) & Strips 1/2 (y=252, y=284)
  for (const rm of svg.matchAll(/<rect\b([^>]*)\/>/g)) {
    const rAttrs = rm[1];
    const num = (k) => {
      const m = rAttrs.match(new RegExp(`\\b${k}="([+-]?\\d+(?:\\.\\d+)?)"`));
      return m ? parseFloat(m[1]) : NaN;
    };
    const x = num('x');
    const y = num('y');
    const w = num('width');
    const h = num('height');
    if (![x, y, w, h].every(Number.isFinite)) continue;
    if (y >= 190 && y <= 220 && w >= 120 && h >= 20 && h <= 34 && rAttrs.includes('#D98A1A')) {
      boxes.push({ kind: 'warnBanner', x, y, x2: x + w, y2: y + h });
    } else if (Math.abs(y - 252) < 1 && w >= 600) {
      boxes.push({ kind: 'strip1', x, y, x2: x + w, y2: y + h });
    } else if (Math.abs(y - 284) < 1 && w >= 600) {
      boxes.push({ kind: 'strip2', x, y, x2: x + w, y2: y + h });
    }
  }
  return boxes;
}

describe('R8-M4 • Full 96-Step 2D CAD Bundle Integration, Master Decal CAD Refresh & Production Budgets', () => {
  beforeEach(() => {
    registerKit2DArtwork('rx93-nu-verka', null);
  });
  afterEach(() => {
    registerKit2DArtwork('rx93-nu-verka', null);
  });
  afterAll(() => {
    registerKit2DArtwork('rx93-nu-verka', null);
  });

  test('Group 1: Compiled 96-Step bundle.json Schema, Bijection, Size Budget & Strict-All Validator Parity', () => {
    const rawBuf = fs.readFileSync(RX93_BUNDLE_PATH);
    const rawBytes = rawBuf.byteLength;
    const gzipBytes = zlib.gzipSync(rawBuf, { level: 9 }).byteLength;
    const bundle = JSON.parse(rawBuf.toString('utf8'));

    expect(bundle.schemaVersion).toBe('1.0');
    expect(bundle.kitId).toBe('rx93-nu-verka');
    expect(bundle.viewBox).toBe('0 0 680 270');

    const expectedOrder = ALL_STEPS.map((s) => s.step);
    const actualOrder = Object.keys(bundle.steps);
    expect(actualOrder.length).toBe(96);
    expect(actualOrder).toEqual(expectedOrder);

    let totalParts = 0;
    let totalPieces = 0;
    let totalLayers = 0;
    let minLayers = Infinity;

    for (const st of ALL_STEPS) {
      const entry = bundle.steps[st.step];
      expect(entry).toBeDefined();
      expect(entry.step).toBe(st.step);

      if (PURE_COMBINE_STEPS.has(st.step)) {
        expect(st.parts.length).toBe(0);
        expect(entry.parts.length).toBe(0);
        expect(entry.hosts.length).toBeGreaterThanOrEqual(2);
        expect(entry.arrows.length).toBeGreaterThanOrEqual(1);
        continue;
      }

      const expMap = new Map();
      for (const [r, p, q] of st.parts) {
        expMap.set(`${r}(${p})`, { runner: r, part: String(p), qty: Number(q) });
      }
      expect(entry.parts.length).toBe(expMap.size);

      const seen = new Set();
      for (const part of entry.parts) {
        expect(FORBIDDEN_PHANTOM_RUNNERS.has(part.runner)).toBe(false);
        expect(expMap.has(part.code)).toBe(true);
        expect(seen.has(part.code)).toBe(false);
        seen.add(part.code);

        const exp = expMap.get(part.code);
        expect(part.runner).toBe(exp.runner);
        expect(String(part.part)).toBe(exp.part);
        expect(Number(part.qty)).toBe(exp.qty);

        expect(Array.isArray(part.layers)).toBe(true);
        expect(part.layers.length).toBeGreaterThanOrEqual(4);
        minLayers = Math.min(minLayers, part.layers.length);
        totalLayers += part.layers.length;
        totalParts += 1;
        totalPieces += Number(part.qty);
      }
    }

    expect(totalParts).toBe(508);
    expect(totalPieces).toBe(1037);
    expect(minLayers).toBeGreaterThanOrEqual(4);
    expect(totalLayers / totalParts).toBeGreaterThanOrEqual(5.0);

    expect(rawBytes).toBeGreaterThan(200000);
    expect(gzipBytes).toBeLessThan(450 * 1024);

    // Exact compiler parity against sec01..sec12.json
    const report = validateAndCompileDiagrams({ strictAll: true, checkOnly: true });
    expect(report.ok).toBe(true);
    expect(report.steps).toBe(96);
    expect(report.parts).toBe(508);
    expect(report.pieces).toBe(1037);
    expect(report.avgLayersPerPart).toBeGreaterThanOrEqual(5.0);
    expect(report.xmlChecked).toBe(576);
    expect(report.maxOverlapPx2).toBe(0);
    expect(report.errors.length).toBe(0);
    expect(rawBytes).toBe(report.rawBytes);
  }, 30000);

  test('Group 2: Live 96-Step × 3 Decal Modes (288 Renders + Footer Checks) — Tokens, 0.0 px² AABB, minSvg===fullSvg & XML', () => {
    const bundle = JSON.parse(fs.readFileSync(RX93_BUNDLE_PATH, 'utf8'));
    const FOOTER_CHECK_STEPS = new Set([...EXPECTED_DECAL_STEPS, '3-11', '3-12', '10-5', '12-1']);

    try {
      const reg = registerKit2DArtwork('rx93-nu-verka', bundle);
      expect(reg).toEqual({ kitId: 'rx93-nu-verka', stepCount: 96 });

      const xmlBatch = [];
      const globalDefsIds = new Set();
      const uniqueNormalizedScenes = new Set();
      const calloutTotals = { step: 0, none: 0, batch_end: 0 };

      for (const st of ALL_STEPS) {
        // Minimal vs full byte identity (decalMode: 'none')
        const minSvg = render2DAssemblyDiagramSVG(
          { step: st.step, parts: st.parts, title: st.title },
          RX93_KIT.runners,
          { kitId: RX93_KIT.id, decalMode: 'none' }
        );
        const fullSvg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, { kitId: RX93_KIT.id, decalMode: 'none' });
        expect(minSvg.slice(minSvg.indexOf('<g>'), minSvg.lastIndexOf('</g>'))).toBe(
          fullSvg.slice(fullSvg.indexOf('<g>'), fullSvg.lastIndexOf('</g>'))
        );

        const sceneStart = fullSvg.indexOf('<!-- 2D Isometric Exploded Illustration -->');
        expect(sceneStart).toBeGreaterThan(0);
        uniqueNormalizedScenes.add(fullSvg.slice(sceneStart).replace(/asm_[a-z_0-9]+/g, 'UID'));

        const footerModes = FOOTER_CHECK_STEPS.has(st.step) ? [false, true] : [false];

        for (const mode of ['step', 'none', 'batch_end']) {
          for (const showFooter of footerModes) {
            const svg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, rx93Opts(mode, showFooter));
            xmlBatch.push({ id: `${st.step}_${mode}_${showFooter ? 'ft' : 'nf'}`, xml: svg });

            expect(svg.startsWith('<svg')).toBe(true);
            expect(svg).toContain('viewBox="0 0 680 270"');
            expect(svg).toContain('class="bp-crosshairs"');
            expect(svg).not.toContain('class="bp-target-backdrop"');
            expect(svg).not.toMatch(/\bNaN\b/);
            expect(svg).not.toContain('undefined');
            expect(svg).not.toContain('[object Object]');

            assertCanonicalBpVarsOnly(svg);
            assertBodyColorsAndRadii(svg);
            assertLocalUrlRefsResolve(svg);

            if (!showFooter) {
              for (const m of svg.matchAll(/\bid="([^"]+)"/g)) {
                expect(globalDefsIds.has(m[1])).toBe(false);
                globalDefsIds.add(m[1]);
              }
            }

            // Callout bijection & pure combine semantics
            const callouts = [...svg.matchAll(/<g class="bp-callout" data-part-code="([^"]+)">/g)].map((m) => m[1]);
            if (!showFooter) {
              calloutTotals[mode] += callouts.length;
            }
            if (PURE_COMBINE_STEPS.has(st.step)) {
              expect(callouts.length).toBe(0);
              expect(svg).toContain('class="bp-module-tag"');
              expect(svg).toContain(`✓ HỢP THỂ ${st.step}`);
            } else {
              expect(callouts.length).toBe(st.parts.length);
            }

            // 3-Mode Decal Semantics
            const decalBadges = [...svg.matchAll(/<g\s+class="[^"]*\bsvg-decal-callout\b[^"]*"[^>]*>/g)];
            if (mode === 'none') {
              expect(decalBadges.length).toBe(0);
              if (st.step === '1-1') {
                expect(svg).not.toContain('#181');
                expect(svg).not.toContain('data-internal-decal-warning');
              }
              if (st.step === '1-3') {
                expect(svg).not.toContain('#179');
                expect(svg).not.toContain('#180');
                expect(svg).not.toContain('Decal');
              }
            } else if (mode === 'batch_end') {
              if (st.step === '1-1') {
                expect(svg).toContain('is-internal-warning');
                expect(svg).toContain('data-internal-decal-warning="181"');
              } else {
                expect(decalBadges.length).toBe(0);
              }
            } else {
              // mode === 'step'
              if (EXPECTED_DECAL_STEPS.has(st.step)) {
                expect(decalBadges.length).toBeGreaterThanOrEqual(1);
              } else {
                expect(decalBadges.length).toBe(0);
              }
              if (st.step === '1-3' && !showFooter) {
                // Verify #179 targets Front Head inset [18..78, 58..134] and #180 targets Rear Head inset [18..78, 142..224]
                const groups = [...svg.matchAll(/<g\s+class="[^"]*\bsvg-decal-callout\b[^"]*"[^>]*>([\s\S]*?)<\/g>/g)];
                let found179 = false;
                let found180 = false;
                for (const [, inner] of groups) {
                  const cm = inner.match(/<circle\s+cx="([\d.]+)"\s+cy="([\d.]+)"\s+r="(?:2|5)"/);
                  if (!cm) continue;
                  const tx = Number(cm[1]);
                  const ty = Number(cm[2]);
                  if (inner.includes('#179')) {
                    expect(tx).toBeGreaterThanOrEqual(18);
                    expect(tx).toBeLessThanOrEqual(78);
                    expect(ty).toBeGreaterThanOrEqual(58);
                    expect(ty).toBeLessThanOrEqual(134);
                    found179 = true;
                  }
                  if (inner.includes('#180')) {
                    expect(tx).toBeGreaterThanOrEqual(18);
                    expect(tx).toBeLessThanOrEqual(78);
                    expect(ty).toBeGreaterThanOrEqual(142);
                    expect(ty).toBeLessThanOrEqual(224);
                    found180 = true;
                  }
                }
                expect(found179).toBe(true);
                expect(found180).toBe(true);
              }
            }

            // 0.0 px² semantic UI AABB overlap + viewport containment
            const boxes = extractSemanticUiBoxes(svg);
            for (const b of boxes) {
              const isFooter = b.kind === 'callout' && b.y >= 234;
              expect(b.x).toBeGreaterThanOrEqual(4);
              expect(b.x2).toBeLessThanOrEqual(676);
              expect(b.y).toBeGreaterThanOrEqual(38);
              expect(b.y2).toBeLessThanOrEqual(266);
              if (showFooter && !isFooter) {
                expect(b.y2).toBeLessThanOrEqual(233.5);
              }
            }
            for (let i = 0; i < boxes.length; i++) {
              for (let j = i + 1; j < boxes.length; j++) {
                const a = boxes[i];
                const b = boxes[j];
                const ox = Math.min(a.x2, b.x2) - Math.max(a.x, b.x);
                const oy = Math.min(a.y2, b.y2) - Math.max(a.y, b.y);
                expect((ox > 0 && oy > 0) ? ox * oy : 0).toBe(0);
              }
            }
          }
        }
      }

      expect(calloutTotals.step).toBe(508);
      expect(calloutTotals.none).toBe(508);
      expect(calloutTotals.batch_end).toBe(508);
      expect(uniqueNormalizedScenes.size).toBe(96);
      expect(xmlBatch.length).toBeGreaterThanOrEqual(288);

      runPythonXmlBatch(xmlBatch);
    } finally {
      registerKit2DArtwork('rx93-nu-verka', null);
    }
  }, 30000);

  test('Group 3: Anti-Cloning Geometry Proof Across 11 Benchmark Steps (Respecting L/R Mirrors) & Global 508-Part Richness', () => {
    const bundle = JSON.parse(fs.readFileSync(RX93_BUNDLE_PATH, 'utf8'));

    for (const stepId of BENCHMARK_STEPS) {
      const entry = bundle.steps[stepId];
      expect(entry).toBeDefined();
      expect(entry.parts.length).toBeGreaterThanOrEqual(3);

      let layerSum = 0;
      const fps = [];
      for (const part of entry.parts) {
        expect(part.layers.length).toBeGreaterThanOrEqual(4);
        layerSum += part.layers.length;
        fps.push({ code: part.code, ...computePartFingerprints(part) });
      }
      expect(layerSum / entry.parts.length).toBeGreaterThanOrEqual(5.0);

      const uniqueFull = new Set(fps.map((f) => f.fullHash));
      expect(uniqueFull.size).toBe(entry.parts.length);

      for (let i = 0; i < fps.length; i++) {
        for (let j = i + 1; j < fps.length; j++) {
          const a = fps[i];
          const b = fps[j];
          expect(a.fullHash).not.toBe(b.fullHash);
          const isTrueHorizontalMirror = a.fullHash === b.mirrorHash;
          if (!isTrueHorizontalMirror) {
            const arRatio = Math.max(a.primaryAr, b.primaryAr) / Math.max(1e-3, Math.min(a.primaryAr, b.primaryAr));
            expect(a.primaryHash !== b.primaryHash || arRatio > 1.25).toBe(true);
          }
        }
      }
    }

    // Global 508-part anti-cloning richness floor
    const globalFull = new Set();
    const globalPrimary = new Set();
    let collapsedSteps = 0;

    for (const st of ALL_STEPS) {
      const entry = bundle.steps[st.step];
      const stepPrimary = new Set();
      for (const part of entry.parts) {
        const fp = computePartFingerprints(part);
        globalFull.add(fp.fullHash);
        globalPrimary.add(fp.primaryHash);
        stepPrimary.add(fp.primaryHash);
      }
      if (entry.parts.length >= 4 && stepPrimary.size <= 1) {
        collapsedSteps += 1;
      }
    }

    expect(globalFull.size).toBeGreaterThanOrEqual(400);
    expect(globalPrimary.size).toBeGreaterThanOrEqual(350);
    expect(collapsedSteps).toBe(0);
  });

  test('Group 4: Master Decal Blueprint CAD Refresh (ALL + DZ-01..DZ-10) — XML, Dual-Theme Tokens, CAD Richness, 0.0 px² Overlap & Multi-Kit Isolation', () => {
    const rx93OptsMdz = { kitId: RX93_KIT.id, zones: RX93_KIT.decalZones };
    const ids = ['ALL', ...MASTER_DECAL_ZONES.map((z) => z.id)];
    const rx93XmlBatch = [];
    const globalDefsIds = new Set();
    const zoneSilhouettes = new Set();

    for (const zid of ids) {
      const svg = renderMasterDecalBlueprintSVG(zid, RX93_KIT.runners, rx93OptsMdz);
      rx93XmlBatch.push({ id: `rx93_mdz_${zid}`, xml: svg });

      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('viewBox="0 0 680 320"');
      expect(svg).toContain(`data-decal-zone="${zid}"`);
      expect(svg).toContain('class="bp-crosshairs"');
      expect(svg).not.toMatch(/\bNaN\b/);
      expect(svg).not.toContain('undefined');
      expect(svg).not.toContain('[object Object]');

      assertCanonicalBpVarsOnly(svg);
      assertBodyColorsAndRadii(svg);
      assertLocalUrlRefsResolve(svg);

      for (const m of svg.matchAll(/\bid="([^"]+)"/g)) {
        expect(globalDefsIds.has(m[1])).toBe(false);
        globalDefsIds.add(m[1]);
      }

      // WCAG 2.1 contrast lock on every #D98A1A amber badge rect + Strip 1 & Strip 2 copy
      expect(svg).toContain('fill="#14171C">MẸO THÁO CỤM</text>');
      expect(svg).toContain('TEM NƯỚC: ① Ngâm ấm 15s ▸ ② Mark Setter ▸ ③ Lăn tăm bông từ tâm ▸ ④ Mark Softer ôm gờ ▸ ⑤ Topcoat');
      if (zid === 'DZ-08') {
        expect(svg).toContain('BƯỚC: 6-6, 6-8, 7-4, 7-5, 8-4');
      }
      for (const am of svg.matchAll(/<rect\b[^>]*fill="#D98A1A"[^>]*\/>\s*<text\b([^>]*)>/gi)) {
        expect(am[1]).toContain('fill="#14171C"');
      }

      // Extract scene <g>...</g> for CAD line-art geometric richness
      const sceneMarker = '<!-- Technical Subassembly Silhouette & Numbered Decal Placement Pins -->';
      const stripMarker = '<!-- Strip 1:';
      const sceneSlice = svg.slice(svg.indexOf(sceneMarker), svg.indexOf(stripMarker));
      const cadShapes = (sceneSlice.match(/<(?:path|polygon)\b/gi) || []).length;
      const cadPrimitives = (sceneSlice.match(/<(?:path|polygon|line|polyline|circle|ellipse)\b/gi) || []).length;
      const detailStrokes = (sceneSlice.match(/<path\b[^>]*fill="none"|<line\b/gi) || []).length;

      if (zid === 'ALL') {
        expect(cadShapes).toBeGreaterThanOrEqual(16);
        expect(cadPrimitives).toBeGreaterThanOrEqual(25);
        for (const z of MASTER_DECAL_ZONES) {
          expect(svg).toContain(`data-zone-ref="${z.id}"`);
        }
      } else {
        expect(cadShapes).toBeGreaterThanOrEqual(6);
        expect(cadPrimitives).toBeGreaterThanOrEqual(12);
        expect(detailStrokes).toBeGreaterThanOrEqual(1);

        // Strip pins & uid to verify 10/10 distinct zone silhouettes
        const geoOnly = (sceneSlice.match(/<g class="mdz-cad-geo"[\s\S]*?<\/g>/) || [''])[0];
        expect(geoOnly.length).toBeGreaterThan(200);
        zoneSilhouettes.add(geoOnly.replace(/mdz_[a-zA-Z0-9_]+/g, 'UID'));
      }

      // 0.0 px² AABB overlap across pins, callouts, panelBadges, DZ-10 warning banner, Strip 1 & Strip 2
      const uiBoxes = extractMasterDecalUiBoxes(svg);
      expect(uiBoxes.length).toBeGreaterThanOrEqual(4);
      for (const b of uiBoxes) {
        expect(b.x).toBeGreaterThanOrEqual(4);
        expect(b.x2).toBeLessThanOrEqual(676);
        if (b.kind === 'strip1' || b.kind === 'strip2') {
          expect(b.y).toBeGreaterThanOrEqual(250);
          expect(b.y2).toBeLessThanOrEqual(316);
        } else {
          expect(b.y).toBeGreaterThanOrEqual(38);
          expect(b.y2).toBeLessThanOrEqual(250);
        }
      }
      for (let i = 0; i < uiBoxes.length; i++) {
        for (let j = i + 1; j < uiBoxes.length; j++) {
          const a = uiBoxes[i];
          const b = uiBoxes[j];
          const ox = Math.min(a.x2, b.x2) - Math.max(a.x, b.x);
          const oy = Math.min(a.y2, b.y2) - Math.max(a.y, b.y);
          expect((ox > 0 && oy > 0) ? ox * oy : 0).toBe(0);
        }
      }
    }

    expect(zoneSilhouettes.size).toBe(10);

    // Multi-kit isolation WITH RX-93 96-step bundle.json REGISTERED!
    const bundle = JSON.parse(fs.readFileSync(RX93_BUNDLE_PATH, 'utf8'));
    const allMdzXml = [...rx93XmlBatch];
    const BLEED_TOKENS = ['RX-93', 'LOND BELL', 'AMURO', 'DOUBLE FIN FUNNEL', 'PE A47', '#181', 'TỜ #1–181'];

    try {
      registerKit2DArtwork('rx93-nu-verka', bundle);
      for (const kitId of NON_RX93_KIT_IDS) {
        const kit = JSON.parse(fs.readFileSync(path.join(ROOT, `public/kits/${kitId}/kit.json`), 'utf8'));
        const opts = { kitId: kit.id, zones: kit.decalZones, kitCode: kit.code };

        const allSvg = renderMasterDecalBlueprintSVG('ALL', kit.runners, opts);
        allMdzXml.push({ id: `${kitId}_ALL`, xml: allSvg });
        for (const tok of BLEED_TOKENS) {
          expect(allSvg).not.toContain(tok);
        }

        for (const z of kit.decalZones) {
          const zSvg = renderMasterDecalBlueprintSVG(z.id, kit.runners, opts);
          allMdzXml.push({ id: `${kitId}_${z.id}`, xml: zSvg });
          for (const tok of BLEED_TOKENS) {
            expect(zSvg).not.toContain(tok);
          }
        }

        // Non-RX93 assembly diagram must NEVER invoke RX-93 Option C bespoke CAD
        const firstStep = kit.sections[0].steps[0];
        const asmSvg = render2DAssemblyDiagramSVG(firstStep, kit.runners, { kitId: kit.id, decalMode: 'step' });
        expect(asmSvg).not.toContain('class="bp-part-geo"');
        expect(asmSvg).not.toContain('#181');
      }
    } finally {
      registerKit2DArtwork('rx93-nu-verka', null);
    }

    expect(allMdzXml.length).toBe(42);
    runPythonXmlBatch(allMdzXml);
  }, 25000);

  test('Group 5: Production Bundle & Minified Engine Budgets', () => {
    expect(fs.existsSync(BUNDLE_JS_PATH)).toBe(true);
    const bundleStat = fs.statSync(BUNDLE_JS_PATH);
    expect(bundleStat.size).toBeGreaterThan(500000);
    expect(bundleStat.size).toBeLessThan(1800000);

    const bundleText = fs.readFileSync(BUNDLE_JS_PATH, 'utf8');
    expect(bundleText.includes('data:image/')).toBe(false);
    // Verify compiled client bundle includes external 2D diagram loader + Master Decal entrypoints
    expect(bundleText).toContain('diagramsPath');
    expect(bundleText).toContain('master-decal-blueprint-svg');
    expect(bundleText).toContain('mdz-cad-geo');

    // Standalone minified src/manual2d.js budget
    const minBuild = spawnSync(
      process.execPath,
      ['build', MANUAL2D_PATH, '--minify'],
      { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024 }
    );
    expect(minBuild.status).toBe(0);
    expect(minBuild.stdout.byteLength).toBeGreaterThan(150000);
    expect(minBuild.stdout.byteLength).toBeLessThan(246238);
    expect(minBuild.stdout.toString('utf8').includes('data:image/')).toBe(false);

    // kit.json size & diagramsPath contract
    const kitStat = fs.statSync(RX93_KIT_PATH);
    expect(kitStat.size).toBeLessThan(358400);
    expect(RX93_KIT.diagramsPath).toBe('/kits/rx93-nu-verka/diagrams/bundle.json');
  }, 25000);

  test('Group 6: Registry Teardown & Zero Cross-Suite State Leakage', () => {
    const bundle = JSON.parse(fs.readFileSync(RX93_BUNDLE_PATH, 'utf8'));
    const step11 = ALL_STEPS[0];

    expect(getRegisteredKit2DArtwork('rx93-nu-verka')).toBeNull();
    try {
      const reg = registerKit2DArtwork('rx93-nu-verka', bundle);
      expect(reg.stepCount).toBe(96);
      expect(getRegisteredKit2DArtwork('rx93-nu-verka')?.stepCount).toBe(96);

      const cadSvg = render2DAssemblyDiagramSVG(step11, RX93_KIT.runners, { kitId: 'rx93-nu-verka', decalMode: 'none' });
      expect(cadSvg).toContain('class="bp-part-geo"');
      expect(cadSvg).not.toContain('class="bp-target-backdrop"');
    } finally {
      registerKit2DArtwork('rx93-nu-verka', null);
    }

    expect(getRegisteredKit2DArtwork('rx93-nu-verka')).toBeNull();
    const fallbackSvg = render2DAssemblyDiagramSVG(step11, RX93_KIT.runners, { kitId: 'rx93-nu-verka', decalMode: 'none' });
    expect(fallbackSvg).toContain('class="bp-target-backdrop"');
    expect(fallbackSvg).not.toContain('class="bp-part-geo"');
  });
});
