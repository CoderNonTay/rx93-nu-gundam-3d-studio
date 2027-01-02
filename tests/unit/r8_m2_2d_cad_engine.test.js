import { describe, test, expect, afterEach, afterAll } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import {
  registerKit2DArtwork,
  getRegisteredKit2DArtwork,
  render2DAssemblyDiagramSVG,
} from '../../src/manual2d.js';
import {
  fetchKitData,
  fetchKit2DDiagrams,
  buildManualUrlMap,
  resetKitLoaderCache,
  primeKitLoaderCache,
} from '../../src/kitLoader.js';
import {
  validateAndCompileDiagrams,
  extractSemanticUiBoxes,
} from '../../scripts/build_rx93_2d_diagrams.mjs';

const ROOT = '/home/antigravity';
const KIT_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/kit.json');
const SEC01_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/diagrams/sec01.json');
const BUNDLE_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/diagrams/bundle.json');
const BUILD_SCRIPT = path.join(ROOT, 'scripts/build_rx93_2d_diagrams.mjs');

const rx93Kit = JSON.parse(fs.readFileSync(KIT_PATH, 'utf8'));
const sec01Pack = JSON.parse(fs.readFileSync(SEC01_PATH, 'utf8'));
const stepById = new Map();
for (const sec of rx93Kit.sections) {
  for (const st of sec.steps) stepById.set(st.step, st);
}

const CANONICAL_BP = new Set([
  '--bp-canvas', '--bp-surface', '--bp-surface-alt', '--bp-ink',
  '--bp-muted', '--bp-grid', '--bp-border', '--bp-accent',
  '--bp-amber-bg', '--bp-amber-ink', '--bp-emerald', '--bp-tray',
]);
const FORBIDDEN_HEX = new Set([
  '#ffffff', '#fff', '#f8fafc', '#fcfbf9', '#fff1f2', '#fffbeb',
  '#ecfdf5', '#f0f9ff', '#f1f5f9', '#fff7ed', '#f8f7f4',
]);

afterEach(() => {
  registerKit2DArtwork('rx93-nu-verka', null);
  registerKit2DArtwork('synth-test-kit', null);
  resetKitLoaderCache();
});

afterAll(() => {
  registerKit2DArtwork('rx93-nu-verka', null);
  resetKitLoaderCache();
});

describe('R8-M2 • Group 1: registerKit2DArtwork & getRegisteredKit2DArtwork Registry Hardening', () => {
  test('registers, retrieves case-insensitively, unregisters with null, and resists hostile inputs', () => {
    expect(getRegisteredKit2DArtwork('rx93-nu-verka')).toBeNull();

    const reg = registerKit2DArtwork('RX93-NU-VERKA', sec01Pack);
    expect(reg).toEqual({ kitId: 'rx93-nu-verka', stepCount: 3 });

    const fetched = getRegisteredKit2DArtwork('rx93-nu-verka');
    expect(fetched).not.toBeNull();
    expect(fetched.stepCount).toBe(3);
    expect(Object.keys(fetched.steps)).toEqual(['1-1', '1-2', '1-3']);

    // Malformed / hostile non-null packs must NOT clobber existing valid pack
    expect(registerKit2DArtwork('rx93-nu-verka', {})).toEqual({ kitId: 'rx93-nu-verka', stepCount: 0 });
    expect(registerKit2DArtwork('rx93-nu-verka', { steps: [] })).toEqual({ kitId: 'rx93-nu-verka', stepCount: 0 });
    expect(registerKit2DArtwork('rx93-nu-verka', 'bad')).toEqual({ kitId: 'rx93-nu-verka', stepCount: 0 });
    expect(getRegisteredKit2DArtwork('rx93-nu-verka')?.stepCount).toBe(3);

    // Prototype pollution, Symbol, BigInt, revoked Proxy never throw or pollute
    expect(registerKit2DArtwork('__proto__', sec01Pack)).toEqual({ kitId: '', stepCount: 0 });
    expect(registerKit2DArtwork('constructor', sec01Pack)).toEqual({ kitId: '', stepCount: 0 });
    expect(registerKit2DArtwork('prototype', sec01Pack)).toEqual({ kitId: '', stepCount: 0 });
    expect(registerKit2DArtwork(Symbol('x'), sec01Pack)).toEqual({ kitId: '', stepCount: 0 });
    expect(registerKit2DArtwork(123n, sec01Pack)).toEqual({ kitId: '123', stepCount: 3 });
    registerKit2DArtwork('123', null);

    const rev = Proxy.revocable({}, {});
    rev.revoke();
    expect(() => registerKit2DArtwork('rx93-nu-verka', rev.proxy)).not.toThrow();
    expect(() => getRegisteredKit2DArtwork(rev.proxy)).not.toThrow();
    expect(() => getRegisteredKit2DArtwork('__proto__')).not.toThrow();
    expect(getRegisteredKit2DArtwork('__proto__')).toBeNull();

    // Unregister cleanly with null
    expect(registerKit2DArtwork('rx93-nu-verka', null)).toEqual({ kitId: 'rx93-nu-verka', stepCount: 0 });
    expect(getRegisteredKit2DArtwork('rx93-nu-verka')).toBeNull();
  });
});

describe('R8-M2 • Group 2: Bespoke CAD Engine on Golden Reference sec01.json (1-1..1-3)', () => {
  test('18-render matrix (3 steps × 3 decalModes × 2 showFooterPills): bijection, 0.0 px² overlap, tokens, XML, minSvg===fullSvg', () => {
    registerKit2DArtwork('rx93-nu-verka', sec01Pack);
    const svgsForXml = [];
    const globalDefs = new Set();

    for (const sid of ['1-1', '1-2', '1-3']) {
      const st = stepById.get(sid);
      for (const decalMode of ['step', 'none', 'batch_end']) {
        for (const showFooterPills of [false, true]) {
          const svg = render2DAssemblyDiagramSVG(st, rx93Kit.runners, {
            kitId: 'rx93-nu-verka',
            decalMode,
            showFooterPills,
            stepDecalOverlays: rx93Kit.stepDecalOverlays,
            stepDecalNotes: rx93Kit.stepDecalNotes,
            internalDecalTraps: rx93Kit.internalDecalTraps,
          });
          svgsForXml.push(svg);

          expect(svg).toContain('viewBox="0 0 680 270"');
          expect(svg).toContain('class="bp-crosshairs"');
          expect(svg).not.toMatch(/\bNaN\b|\bundefined\b|\[object Object\]/);

          // Strictly 12 canonical --bp-* tokens
          const vars = svg.match(/--bp-[a-z-]+/g) || [];
          for (const v of vars) expect(CANONICAL_BP.has(v)).toBe(true);

          // Body checks after </defs>
          const body = svg.slice(svg.indexOf('</defs>') + 7);
          expect(body).not.toMatch(/\brx="(?:9|10|11)"/);
          const rects = body.matchAll(/<rect\b([^>]*)\/?>/g);
          for (const rm of rects) {
            const rxM = rm[1].match(/\brx="([+-]?\d+(?:\.\d+)?)"/);
            if (rxM) expect(parseFloat(rxM[1])).toBeLessThanOrEqual(6);
            const fillM = rm[1].match(/\bfill="([^"]+)"/);
            if (fillM) expect(FORBIDDEN_HEX.has(fillM[1].trim().toLowerCase())).toBe(false);
          }

          // Exact part-code bijection
          const callouts = Array.from(
            svg.matchAll(/<g class="bp-callout" data-part-code="([^"]+)">([\s\S]*?)<\/g>/g)
          );
          expect(callouts.length).toBe(st.parts.length);
          const renderedCodes = new Set(callouts.map((c) => c[1]));
          for (const [r, p] of st.parts) {
            expect(renderedCodes.has(`${r}(${p})`)).toBe(true);
          }

          // 0.0 px² pairwise AABB overlap & footer bounds
          const boxes = extractSemanticUiBoxes(svg);
          for (const b of boxes) {
            expect(b.x).toBeGreaterThanOrEqual(4);
            expect(b.x2).toBeLessThanOrEqual(676);
            expect(b.y).toBeGreaterThanOrEqual(38);
            expect(b.y2).toBeLessThanOrEqual(266);
            if (showFooterPills && b.y < 234) {
              expect(b.y2).toBeLessThanOrEqual(233.5);
            }
          }
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              const ox = Math.min(boxes[i].x2, boxes[j].x2) - Math.max(boxes[i].x, boxes[j].x);
              const oy = Math.min(boxes[i].y2, boxes[j].y2) - Math.max(boxes[i].y, boxes[j].y);
              expect(ox > 0 && oy > 0).toBe(false);
            }
          }

          // Global <defs> ID uniqueness across non-footer mounts
          if (!showFooterPills) {
            const defsM = svg.match(/<defs>([\s\S]*?)<\/defs>/);
            expect(defsM).not.toBeNull();
            for (const im of defsM[1].matchAll(/\bid="([^"]+)"/g)) {
              expect(globalDefs.has(im[1])).toBe(false);
              globalDefs.add(im[1]);
            }
          }
        }
      }

      // minSvg === fullSvg byte identity
      const minSvg = render2DAssemblyDiagramSVG(
        { step: st.step, parts: st.parts, title: st.title },
        rx93Kit.runners,
        { kitId: 'rx93-nu-verka', decalMode: 'none' }
      );
      const fullSvg = render2DAssemblyDiagramSVG(st, rx93Kit.runners, {
        kitId: 'rx93-nu-verka',
        decalMode: 'none',
      });
      const normScene = (s) =>
        s.slice(s.indexOf('<!-- 2D Isometric Exploded Illustration -->')).replace(/asm_[a-z_0-9]+/g, 'UID');
      expect(normScene(minSvg)).toBe(normScene(fullSvg));
    }

    // Strict Python ElementTree XML check on all 18 SVGs
    const py = spawnSync(
      'python3',
      ['-c', 'import json,sys,xml.etree.ElementTree as ET\nfor s in json.loads(sys.stdin.read()): ET.fromstring(s)\nprint("OK")'],
      { input: JSON.stringify(svgsForXml), encoding: 'utf8' }
    );
    expect(py.status).toBe(0);
    expect(py.stdout.trim()).toBe('OK');
  });

  test('1-1 #181 internal trap across step/none/batch_end, 1-2 cutaway inset, and 1-3 #180 rear-head inset accuracy', () => {
    registerKit2DArtwork('rx93-nu-verka', sec01Pack);

    // 1-1: none hides #181 completely
    const s11None = render2DAssemblyDiagramSVG(stepById.get('1-1'), rx93Kit.runners, {
      kitId: 'rx93-nu-verka',
      decalMode: 'none',
      internalDecalTraps: rx93Kit.internalDecalTraps,
    });
    expect(s11None).not.toContain('svg-decal-callout');
    expect(s11None).not.toContain('#181');

    // 1-1: step shows #181 callout pointing to G5(6)
    const s11Step = render2DAssemblyDiagramSVG(stepById.get('1-1'), rx93Kit.runners, {
      kitId: 'rx93-nu-verka',
      decalMode: 'step',
      internalDecalTraps: rx93Kit.internalDecalTraps,
    });
    expect(s11Step).toContain('data-decal-ids="181"');
    expect(s11Step).toContain('#181');

    // 1-1: batch_end shows amber internal warning with both custom kit warning & default short warning
    const s11BatchKit = render2DAssemblyDiagramSVG(stepById.get('1-1'), rx93Kit.runners, {
      kitId: 'rx93-nu-verka',
      decalMode: 'batch_end',
      internalDecalTraps: rx93Kit.internalDecalTraps,
    });
    expect(s11BatchKit).toContain('is-internal-warning');
    expect(s11BatchKit).toContain('data-internal-decal-warning="181"');
    expect(s11BatchKit).toContain('sticker mắt kép #181');

    const s11BatchDef = render2DAssemblyDiagramSVG(stepById.get('1-1'), rx93Kit.runners, {
      kitId: 'rx93-nu-verka',
      decalMode: 'batch_end',
    });
    expect(s11BatchDef).toContain('LÕI MẮT KÍN TRƯỚC 1-2!');

    // 1-2: contains Mặt cắt lồng sọ cutaway inset & multi-layer hosts (no empty bay)
    const s12 = render2DAssemblyDiagramSVG(stepById.get('1-2'), rx93Kit.runners, {
      kitId: 'rx93-nu-verka',
      decalMode: 'step',
    });
    expect(s12).toContain('class="bp-inset"');
    expect(s12).toContain('Mặt cắt lồng sọ');
    expect(s12).toContain('class="bp-host"');

    // 1-3: curated decalAnchors override legacy kit.stepDecalOverlays; #180 targets Rear Head inset [18..78, 142..224]
    const s13 = render2DAssemblyDiagramSVG(stepById.get('1-3'), rx93Kit.runners, {
      kitId: 'rx93-nu-verka',
      decalMode: 'step',
      stepDecalOverlays: rx93Kit.stepDecalOverlays,
    });
    expect(s13).toContain('Mặt trước');
    expect(s13).toContain('Mặt sau');
    const m179 = s13.match(/<g class="svg-decal-callout" data-decal-step="1-3" data-decal-ids="#179">([\s\S]*?)<\/g>/);
    const m180 = s13.match(/<g class="svg-decal-callout" data-decal-step="1-3" data-decal-ids="#180">([\s\S]*?)<\/g>/);
    expect(m179).not.toBeNull();
    expect(m180).not.toBeNull();
    const t179 = m179[1].match(/<circle cx="([0-9.]+)" cy="([0-9.]+)" r="2"/);
    const t180 = m180[1].match(/<circle cx="([0-9.]+)" cy="([0-9.]+)" r="2"/);
    expect(parseFloat(t179[1])).toBeGreaterThanOrEqual(18);
    expect(parseFloat(t179[1])).toBeLessThanOrEqual(78);
    expect(parseFloat(t179[2])).toBeGreaterThanOrEqual(58);
    expect(parseFloat(t179[2])).toBeLessThanOrEqual(134);
    expect(parseFloat(t180[1])).toBeGreaterThanOrEqual(18);
    expect(parseFloat(t180[1])).toBeLessThanOrEqual(78);
    expect(parseFloat(t180[2])).toBeGreaterThanOrEqual(142);
    expect(parseFloat(t180[2])).toBeLessThanOrEqual(224);
  });

  test('non-RX93 kit isolation, bare legacy stub preservation, XSS/NaN hardening, and pure combine auto-tag', () => {
    registerKit2DArtwork('rx93-nu-verka', sec01Pack);

    // 1. Bare legacy { step: '5-9' } preserves legacy DIAGRAM_RENDERERS Bell-Bottom text
    const bare59 = render2DAssemblyDiagramSVG({ step: '5-9' }, rx93Kit.runners, { decalMode: 'none' });
    expect(bare59).toContain('Bell-Bottom');

    // 2. Non-RX93 kits experience ZERO RX-93 bespoke bleed
    const rx78Kit = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/kits/rx78-beyond-global/kit.json'), 'utf8'));
    const rx78Step = rx78Kit.sections[0].steps[0];
    const rx78Svg = render2DAssemblyDiagramSVG(rx78Step, rx78Kit.runners, {
      kitId: 'rx78-beyond-global',
      decalMode: 'step',
    });
    expect(rx78Svg).not.toContain('data-part-code=');
    expect(rx78Svg).not.toContain('class="bp-part-geo"');
    expect(rx78Svg).not.toContain('#181');

    // 3. XSS / NaN / Infinity hardening inside bespoke pack
    registerKit2DArtwork('rx93-nu-verka', {
      schemaVersion: '1.0',
      kitId: 'rx93-nu-verka',
      steps: {
        '3-10': {
          step: '3-10',
          section: 3,
          bays: [{ order: 1, x: 14, w: 652, title: '<script>alert(1)</script>' }],
          hosts: [{ d: 'M 20 80 L 100 80 L 100 140 Z', opacity: Infinity }],
          parts: [],
          arrows: [{ x1: NaN, y1: 100, x2: 200, y2: 100, num: 1 }],
          insets: [{ x: 400, y: 80, w: 120, h: 80, title: '<img onerror=1>', paths: [{ t: 'p', d: '" onload="alert(1)' }] }],
          symbols: [],
          decalAnchors: [],
        },
      },
    });
    const hostileSvg = render2DAssemblyDiagramSVG(stepById.get('3-10'), rx93Kit.runners, {
      kitId: 'rx93-nu-verka',
      decalMode: 'none',
    });
    expect(hostileSvg).not.toContain('<script>');
    expect(hostileSvg).not.toContain('onload=');
    expect(hostileSvg).not.toMatch(/\bNaN\b|\bInfinity\b/);
    // Pure combine auto-guarantee
    expect(hostileSvg).toContain('✓ HỢP THỂ 3-10');
    expect(hostileSvg).not.toContain('data-part-code=');
  });
});

describe('R8-M2 • Group 3: src/kitLoader.js fetchKit2DDiagrams & extraPageKeys', () => {
  test('caches, deduplicates, invokes registerFn, and isolates AbortSignal without poisoning concurrent callers', async () => {
    resetKitLoaderCache();
    let calls = 0;
    let resolveFetch;
    const mockFetch = async (url, reqOpts) => {
      calls += 1;
      expect(url).toBe('/kits/rx93-nu-verka/diagrams/bundle.json');
      expect(reqOpts?.signal).toBeUndefined();
      return await new Promise((res) => {
        resolveFetch = () =>
          res({
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => sec01Pack,
          });
      });
    };

    const kitRef = { id: 'rx93-nu-verka', diagramsPath: '/kits/rx93-nu-verka/diagrams/bundle.json' };
    const ac1 = new AbortController();
    const ac2 = new AbortController();

    const p1 = fetchKit2DDiagrams(kitRef, { fetchImpl: mockFetch, signal: ac1.signal });
    const regCalls = [];
    const p2 = fetchKit2DDiagrams(kitRef, {
      fetchImpl: mockFetch,
      signal: ac2.signal,
      registerFn: (id, pack) => regCalls.push([id, Object.keys(pack.steps).length]),
    });

    ac1.abort();
    expect(await p1).toBeNull();
    resolveFetch();
    const pack = await p2;
    expect(pack).toEqual(sec01Pack);
    expect(calls).toBe(1);
    expect(regCalls).toEqual([['rx93-nu-verka', 3]]);

    // Cached second hit makes 0 additional fetches
    const cached = await fetchKit2DDiagrams(kitRef, { fetchImpl: mockFetch });
    expect(cached).toEqual(sec01Pack);
    expect(calls).toBe(1);

    // Pre-aborted signal makes 0 fetches
    resetKitLoaderCache('rx93-nu-verka');
    const preAborted = new AbortController();
    preAborted.abort();
    expect(await fetchKit2DDiagrams(kitRef, { fetchImpl: mockFetch, signal: preAborted.signal })).toBeNull();
    expect(calls).toBe(1);

    // primeKitLoaderCache({ diagrams }) works cleanly
    primeKitLoaderCache({ diagrams: { 'rx93-nu-verka': sec01Pack } });
    expect(await fetchKit2DDiagrams(kitRef, { fetchImpl: () => { throw new Error('should not fetch'); } })).toEqual(sec01Pack);
  });

  test('gracefully returns null for non-RX93 kits, unsafe paths, HTML fallback, cross-kit mismatch, and never caches errors', async () => {
    resetKitLoaderCache();
    let fetchCount = 0;

    // Non-RX93 kit without diagramsPath -> instant null, 0 fetches
    expect(await fetchKit2DDiagrams({ id: 'rx78-beyond-global' }, { fetchImpl: () => { fetchCount++; } })).toBeNull();
    expect(fetchCount).toBe(0);

    // Unsafe paths -> instant null, 0 fetches
    for (const badPath of ['//evil.example/bundle.json', '/kits/../etc/passwd', 'relative/path.json']) {
      expect(await fetchKit2DDiagrams({ id: 'rx93-nu-verka', diagramsPath: badPath }, { fetchImpl: () => { fetchCount++; } })).toBeNull();
    }
    expect(fetchCount).toBe(0);

    // Cross-kit kitId mismatch -> rejected & NOT cached
    const wrongKitFetch = async () => {
      fetchCount++;
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ ...sec01Pack, kitId: 'other-kit' }),
      };
    };
    const ref = { id: 'rx93-nu-verka', diagramsPath: '/kits/rx93-nu-verka/diagrams/bundle.json' };
    expect(await fetchKit2DDiagrams(ref, { fetchImpl: wrongKitFetch })).toBeNull();

    // SPA HTML fallback -> rejected & NOT cached
    const htmlFetch = async () => {
      fetchCount++;
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'text/html; charset=utf-8' },
        json: async () => sec01Pack,
      };
    };
    expect(await fetchKit2DDiagrams(ref, { fetchImpl: htmlFetch })).toBeNull();

    // Subsequent valid fetch succeeds (proves errors were NOT cached)
    const okFetch = async () => {
      fetchCount++;
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => sec01Pack,
      };
    };
    expect(await fetchKit2DDiagrams(ref, { fetchImpl: okFetch })).toEqual(sec01Pack);
    expect(fetchCount).toBe(3);
  });

  test('buildManualUrlMap includes extraPageKeys and blocks prototype-polluting extraPageKeys', () => {
    const urls = buildManualUrlMap(rx93Kit);
    expect(Object.keys(urls).length).toBe(37);
    expect(urls.sec6_10_12).toBe('/manuals/sec6_10_12.webp');
    expect(urls.sec12_03b).toBe('/manuals/sec12_03b.webp');

    const synthUrls = buildManualUrlMap({
      manualBasePath: '/manuals',
      sections: [
        {
          steps: [
            { pageKey: 'p1', extraPageKeys: ['p2', '__proto__', 'constructor', 'toString'] },
          ],
        },
      ],
    });
    expect(synthUrls.p1).toBe('/manuals/p1.webp');
    expect(synthUrls.p2).toBe('/manuals/p2.webp');
    expect(Object.prototype.hasOwnProperty.call(synthUrls, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(synthUrls, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(synthUrls, 'toString')).toBe(false);
  });
});

describe('R8-M2 • Group 4: rx93-nu-verka/kit.json Mapping Fixes & Size Budget', () => {
  test('kit.json carries diagramsPath, 6-9/12-3 extraPageKeys, corrected manualPages titles, and compact size < 358,400 B', () => {
    const rawBytes = fs.statSync(KIT_PATH).size;
    expect(rawBytes).toBeLessThan(358_400);
    expect(rx93Kit.diagramsPath).toBe('/kits/rx93-nu-verka/diagrams/bundle.json');
    expect(fs.existsSync(BUNDLE_PATH)).toBe(true);

    expect(stepById.get('6-9').pageKey).toBe('sec6_06_09');
    expect(stepById.get('6-9').extraPageKeys).toEqual(['sec6_10_12']);
    expect(stepById.get('12-3').pageKey).toBe('sec12_03');
    expect(stepById.get('12-3').extraPageKeys).toEqual(['sec12_03b']);

    const byKey = new Map(rx93Kit.manualPages.map((p) => [p.key, p]));
    expect(byKey.get('runners_a').title).toContain('A1 – B2');
    expect(byKey.get('runners_b').title).toContain('B3 – D3');
    expect(byKey.get('runners_c').title).toContain('E1 – G2');
    expect(byKey.get('sec11_01_03').title).toContain('Đế sạc 12 Fin Funnel');
    expect(byKey.get('sec11_04_06').title).toContain('Đế sạc & Cánh Fin Funnel');
  });
});

describe('R8-M2 • Group 5: build_rx93_2d_diagrams.mjs Positive & Negative Anti-Cloning Gates', () => {
  test('passes real sec01.json across all 7 gates (check-only CLI + API)', () => {
    const report = validateAndCompileDiagrams({ sections: ['sec01'], checkOnly: true });
    expect(report.ok).toBe(true);
    expect(report.steps).toBe(3);
    expect(report.parts).toBe(13);
    expect(report.pieces).toBe(13);
    expect(report.xmlChecked).toBe(18);
    expect(report.maxOverlapPx2).toBe(0);

    const cli = spawnSync('/usr/local/bun/bin/bun', [BUILD_SCRIPT, '--section', 'sec01', '--check-only'], {
      encoding: 'utf8',
    });
    expect(cli.status).toBe(0);
    expect(cli.stdout).toContain('[2D-CAD-BUILD] PASS');
  }, 25000);

  test('NEGATIVE anti-cloning test: cloned full silhouettes AND rescaled primary-contour clones FAIL Gate 3 loudly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'r8_m2_anticlone_'));
    try {
      // Case A: Exact cloned silhouette across G5(6) and G6(4) in 1-1
      const cloneFull = JSON.parse(JSON.stringify(sec01Pack));
      cloneFull.steps['1-1'].parts[1].layers = JSON.parse(JSON.stringify(cloneFull.steps['1-1'].parts[0].layers));
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(cloneFull), 'utf8');
      const resA = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(resA.ok).toBe(false);
      expect(resA.errors.some((e) => e.includes('CLONED_SILHOUETTE'))).toBe(true);

      // Case B: Rescaled + translated primary contour clone with a dummy extra triangle tacked on
      const clonePrimary = JSON.parse(JSON.stringify(sec01Pack));
      clonePrimary.steps['1-1'].parts[0].layers = [
        { t: 'p', d: 'M 60 120 L 100 120 L 110 150 L 90 170 L 70 170 L 50 150 Z', shade: 'front' },
        { t: 'p', d: 'M 60 120 L 100 120 L 90 130 L 70 130 Z', shade: 'top' },
      ];
      clonePrimary.steps['1-1'].parts[1].layers = [
        { t: 'p', d: 'M 155 125 L 187 125 L 195 149 L 179 165 L 163 165 L 147 149 Z', shade: 'front' },
        { t: 'p', d: 'M 162 132 L 170 132 L 166 138 Z', shade: 'top' },
      ];
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(clonePrimary), 'utf8');
      const resB = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(resB.ok).toBe(false);
      expect(resB.errors.some((e) => e.includes('CLONED_PRIMARY_CONTOUR'))).toBe(true);

      // Case C: Missing part fails Gate 2 bijection
      const missingPart = JSON.parse(JSON.stringify(sec01Pack));
      missingPart.steps['1-1'].parts.pop();
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(missingPart), 'utf8');
      const resC = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(resC.ok).toBe(false);
      expect(resC.errors.some((e) => e.includes('MISSING_PART'))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 25000);
});

describe('R8-M2 • Group 6: Iteration 2 Hardening & Adversarial Regression Tests', () => {
  test('registerKit2DArtwork never clobbers valid pack on 0-step/malformed/revoked-Proxy steps; fetchKit2DDiagrams rejects empty steps & %2e%2e traversal', async () => {
    registerKit2DArtwork('rx93-nu-verka', sec01Pack);
    expect(getRegisteredKit2DArtwork('rx93-nu-verka')?.stepCount).toBe(3);

    // 0-step, all-invalid, revoked-Proxy, and throwing-getter steps MUST NOT clobber
    expect(registerKit2DArtwork('rx93-nu-verka', { steps: {} })).toEqual({ kitId: 'rx93-nu-verka', stepCount: 0 });
    expect(
      registerKit2DArtwork('rx93-nu-verka', {
        steps: { '1-1': 'bad', '1-2': [], '1-3': null, constructor: { step: '1-2' } },
      })
    ).toEqual({ kitId: 'rx93-nu-verka', stepCount: 0 });

    const revSteps = Proxy.revocable({}, {});
    revSteps.revoke();
    expect(registerKit2DArtwork('rx93-nu-verka', { steps: revSteps.proxy })).toEqual({ kitId: 'rx93-nu-verka', stepCount: 0 });

    const throwingSteps = {};
    Object.defineProperty(throwingSteps, '1-1', {
      enumerable: true,
      get() { throw new Error('boom'); },
    });
    expect(registerKit2DArtwork('rx93-nu-verka', { steps: throwingSteps })).toEqual({ kitId: 'rx93-nu-verka', stepCount: 0 });

    // Valid pack remains completely intact
    expect(getRegisteredKit2DArtwork('rx93-nu-verka')?.stepCount).toBe(3);

    // primeKitLoaderCache ignores { steps: {} } and fetchKit2DDiagrams rejects & never caches { steps: {} }
    resetKitLoaderCache();
    primeKitLoaderCache({ diagrams: { 'rx93-nu-verka': { kitId: 'rx93-nu-verka', steps: {} } } });
    let fetchCalls = 0;
    const emptyFetch = async () => {
      fetchCalls++;
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ kitId: 'rx93-nu-verka', steps: {} }),
      };
    };
    let regCalled = 0;
    const ref = { id: 'rx93-nu-verka', diagramsPath: '/kits/rx93-nu-verka/diagrams/bundle.json' };
    expect(await fetchKit2DDiagrams(ref, { fetchImpl: emptyFetch, registerFn: () => { regCalled++; } })).toBeNull();
    expect(fetchCalls).toBe(1);
    expect(regCalled).toBe(0);
    expect(getRegisteredKit2DArtwork('rx93-nu-verka')?.stepCount).toBe(3);

    // Subsequent valid fetch succeeds (proves empty pack was NOT cached)
    const validFetch = async () => {
      fetchCalls++;
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => sec01Pack,
      };
    };
    expect(await fetchKit2DDiagrams(ref, { fetchImpl: validFetch })).toEqual(sec01Pack);
    expect(fetchCalls).toBe(2);

    // primeKitLoaderCache safely skips revoked Proxy & throwing-getter diagram entries without throwing or caching
    resetKitLoaderCache();
    const revPack = Proxy.revocable({}, {});
    revPack.revoke();
    const revStepsPrime = Proxy.revocable({}, {});
    revStepsPrime.revoke();
    const throwingStepsPrime = {};
    Object.defineProperty(throwingStepsPrime, '1-1', {
      enumerable: true,
      get() { throw new Error('boom'); },
    });
    expect(() => primeKitLoaderCache({ diagrams: { 'rx93-nu-verka': revPack.proxy } })).not.toThrow();
    expect(() => primeKitLoaderCache({ diagrams: { 'rx93-nu-verka': { steps: revStepsPrime.proxy } } })).not.toThrow();
    expect(() => primeKitLoaderCache({ diagrams: { 'rx93-nu-verka': { steps: throwingStepsPrime } } })).not.toThrow();
    let probeAfterPrime = 0;
    const probeFetch = async () => {
      probeAfterPrime++;
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => sec01Pack,
      };
    };
    expect(await fetchKit2DDiagrams(ref, { fetchImpl: probeFetch })).toEqual(sec01Pack);
    expect(probeAfterPrime).toBe(1);

    // URL-encoded (%2e, %2f, %252e, %5c) & protocol-relative traversal paths rejected with 0 fetches in BOTH fetchKit2DDiagrams and fetchKitData
    resetKitLoaderCache();
    let badFetchCalls = 0;
    const badPaths = [
      '/kits/%2e%2e/secret.json',
      '/kits/.%2e/x.json',
      '/kits/%2E./x.json',
      '/kits/%5csecret.json',
      '/kits/.%2e%2fsecret.json',
      '/kits/%2e.%2fsecret.json',
      '/kits/a%2f.%2e/secret.json',
      '/kits/%252e%252e/secret.json',
      '//evil.com/x.json',
    ];
    for (const badPath of badPaths) {
      expect(
        await fetchKit2DDiagrams(
          { id: 'rx93-nu-verka', diagramsPath: badPath },
          { fetchImpl: () => { badFetchCalls++; } }
        )
      ).toBeNull();
      let kitErr = null;
      try {
        await fetchKitData(
          'rx93-nu-verka',
          { id: 'rx93-nu-verka', dataPath: badPath },
          { fetchImpl: () => { badFetchCalls++; } }
        );
      } catch (e) {
        kitErr = e;
      }
      expect(kitErr?.code).toBe('INVALID_KIT_DATA_PATH');
    }
    expect(badFetchCalls).toBe(0);

    // Valid relative & HTTPS kit paths continue to pass validateDataPath cleanly
    resetKitLoaderCache();
    let okPathCalls = 0;
    for (const okPath of ['/kits/rx93-nu-verka/kit.json', 'https://cdn.example.com/kits/rx93-nu-verka/kit.json']) {
      resetKitLoaderCache();
      const loaded = await fetchKitData(
        'rx93-nu-verka',
        { id: 'rx93-nu-verka', dataPath: okPath },
        {
          fetchImpl: async () => {
            okPathCalls++;
            return {
              ok: true,
              status: 200,
              headers: { get: () => 'application/json' },
              json: async () => rx93Kit,
            };
          },
        }
      );
      expect(loaded?.id).toBe('rx93-nu-verka');
    }
    expect(okPathCalls).toBe(2);
  });

  test('hostile Symbol/revoked Proxy/throwing getters, negative inset height, light-white colors, dash regex & text truncation render safely', () => {
    const rev = Proxy.revocable({}, {});
    rev.revoke();

    let bayXReads = 0;
    const statefulBay = { order: 1, w: 652, title: 'Bay 1' };
    Object.defineProperty(statefulBay, 'x', {
      enumerable: true,
      get() {
        bayXReads += 1;
        if (bayXReads > 1) throw new Error('stateful bay.x throw');
        return 14;
      },
    });

    const throwingDecal = { code: '#180', label: 'Cam', tx: 48, ty: 165, bx: 130 };
    Object.defineProperty(throwingDecal, 'by', {
      enumerable: true,
      get() { throw new Error('by throw'); },
    });

    // Test hostile arrows, stateful bay.x, negative inset height, light-white colors, invalid dash, & long symbol/decal labels
    const s11Base = JSON.parse(JSON.stringify(sec01Pack.steps['1-1']));
    s11Base.bays = [statefulBay, { order: 2, x: 216, w: 170, title: 'Bay 2' }, { order: 3, x: 392, w: 274, title: 'Bay 3' }];
    s11Base.insets = [
      { x: 100, y: 235, w: 80, h: -100, title: 'NegH', paths: [] },
    ];
    s11Base.arrows = [
      { x1: 50, y1: 100, x2: 120, y2: 100, cx: Symbol('cx'), cy: 90, dx: Symbol('dx'), dy: 90, num: rev.proxy },
    ];
    s11Base.parts[0].layers = [
      { t: 'p', d: 'M 60 110 L 110 110 L 110 160 L 60 160 Z', shade: 'front', color: 'white', dash: 'M 10 10 L 20 20 Z' },
      { t: 'p', d: 'M 65 115 L 105 115 L 105 155 L 65 155 Z', shade: 'top', color: '#ffffffff', dash: '3 2' },
      { t: 'p', d: 'M 70 120 L 100 120 L 100 150 L 70 150 Z', shade: 'side', color: 'rgb(255, 255, 255)' },
      { t: 'p', d: 'M 75 125 L 95 125 L 95 145 L 75 145 Z', shade: 'front', color: 'hsl(0, 0%, 100%)' },
      { t: 'p', d: 'M 78 128 L 92 128 L 92 142 L 78 142 Z', shade: 'front', color: 'snow' },
    ];
    s11Base.symbols = [
      { kind: 'pe', x: 300, y: 80, text: 'PE_SUPER_LONG_PHOTO_ETCH_LABEL_THAT_MUST_BE_TRUNCATED_SAFELY' },
      { kind: 'mirror', x: 300, y: 105, text: 'MIRROR_SUPER_LONG_SYMMETRY_TEXT_THAT_MUST_BE_TRUNCATED_SAFELY' },
      { kind: 'fit', x: 300, y: 130, text: 'FIT_SUPER_LONG_PRESS_FIT_LABEL_THAT_MUST_BE_TRUNCATED_SAFELY' },
    ];
    s11Base.decalAnchors = [
      {
        code: '#181',
        label: 'SUPER_LONG_INTERNAL_DECAL_LABEL_THAT_WOULD_OVERFLOW_152PX_BOX',
        tx: 90,
        ty: 135,
        bx: 94,
        by: 68,
        internal: true,
      },
      rev.proxy,
      throwingDecal,
    ];

    registerKit2DArtwork('rx93-nu-verka', {
      schemaVersion: '1.0',
      kitId: 'rx93-nu-verka',
      steps: { '1-1': s11Base },
    });

    const svg = render2DAssemblyDiagramSVG(stepById.get('1-1'), rx93Kit.runners, {
      kitId: 'rx93-nu-verka',
      decalMode: 'step',
      showFooterPills: true,
      internalDecalTraps: rx93Kit.internalDecalTraps,
    });

    expect(svg).toContain('viewBox="0 0 680 270"');
    expect(svg).not.toMatch(/\bNaN\b|\bInfinity\b/);
    // Zero negative <rect height>
    for (const hm of svg.matchAll(/<rect\b[^>]*\bheight="([^"]+)"/g)) {
      expect(parseFloat(hm[1])).toBeGreaterThan(0);
    }
    // Zero light-white color bypass in body shapes
    const body = svg.slice(svg.indexOf('</defs>') + 7);
    expect(body).not.toMatch(/\bfill="(?:white|snow|#ffff|#ffffffff|rgb\(255,\s*255,\s*255\)|hsl\(0,\s*0%,\s*100%\))"/i);
    // Invalid dash stripped, valid numeric dash preserved
    expect(body).not.toContain('stroke-dasharray="M 10 10 L 20 20 Z"');
    expect(body).toContain('stroke-dasharray="3 2"');
    // Clamped labels truncated cleanly with ellipsis
    expect(body).not.toContain('SUPER_LONG_INTERNAL_DECAL_LABEL_THAT_WOULD_OVERFLOW_152PX_BOX');
    expect(body).not.toContain('PE_SUPER_LONG_PHOTO_ETCH_LABEL_THAT_MUST_BE_TRUNCATED_SAFELY');
    expect(body).not.toContain('MIRROR_SUPER_LONG_SYMMETRY_TEXT_THAT_MUST_BE_TRUNCATED_SAFELY');
    expect(body).not.toContain('FIT_SUPER_LONG_PRESS_FIT_LABEL_THAT_MUST_BE_TRUNCATED_SAFELY');
    expect(body).toContain('…');
    // Dark-mode arrow contrast halo & paint-order marker present
    expect(svg).toContain('paint-order="stroke"');
    expect(body).toContain('stroke-opacity="0.88"');

    // Step 1-3 in decalMode='none' has zero decal text leak and zero garbled ㉖ glyph
    registerKit2DArtwork('rx93-nu-verka', sec01Pack);
    const s13None = render2DAssemblyDiagramSVG(stepById.get('1-3'), rx93Kit.runners, {
      kitId: 'rx93-nu-verka',
      decalMode: 'none',
    });
    expect(s13None).not.toContain('#179');
    expect(s13None).not.toContain('#180');
    expect(s13None).not.toContain('Decal');
    expect(s13None).not.toContain('㉖');
  });

  test('NEGATIVE validator probes (Part A): Attack E authored overlaps (E1/E3/E4/E6/E6b/E7 + bare symbol overlap) FAIL loudly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'r8_m2_iter3_advA_'));
    try {
      // Attack E1: Exact authored callout collision (G6(4) moved onto G5(6) at lx=18, ly=210)
      const atkE1 = JSON.parse(JSON.stringify(sec01Pack));
      atkE1.steps['1-1'].parts[1].lx = 18;
      atkE1.steps['1-1'].parts[1].ly = 210;
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkE1), 'utf8');
      const rE1 = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rE1.ok).toBe(false);
      expect(rE1.errors.some((e) => e.includes('AUTHORED_UI_OVERLAP'))).toBe(true);

      // Attack E3: Callout placed directly on Lõi 1-1 inset
      const atkE3 = JSON.parse(JSON.stringify(sec01Pack));
      atkE3.steps['1-1'].parts[3].lx = 604;
      atkE3.steps['1-1'].parts[3].ly = 120;
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkE3), 'utf8');
      const rE3 = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rE3.ok).toBe(false);
      expect(rE3.errors.some((e) => e.includes('AUTHORED_UI_OVERLAP'))).toBe(true);

      // Attack E4: Callout placed on bay header (ly = 40 < 56)
      const atkE4 = JSON.parse(JSON.stringify(sec01Pack));
      atkE4.steps['1-1'].parts[1].lx = 20;
      atkE4.steps['1-1'].parts[1].ly = 40;
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkE4), 'utf8');
      const rE4 = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rE4.ok).toBe(false);
      expect(rE4.errors.some((e) => e.includes('AUTHORED_UI_OVERLAP'))).toBe(true);

      // Attack E6: PE symbol placed directly on G5(6) callout fails Gate 2 authored overlap (even though manual2d auto-nudges callout)
      const atkE6 = JSON.parse(JSON.stringify(sec01Pack));
      atkE6.steps['1-1'].symbols.push({ kind: 'pe', x: 45, y: 218, text: 'PE 8' });
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkE6), 'utf8');
      const rE6 = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rE6.ok).toBe(false);
      expect(rE6.errors.some((e) => e.includes('AUTHORED_UI_OVERLAP'))).toBe(true);

      // Attack E6b: PE symbol placed directly on Lõi 1-1 inset fails BOTH Gate 2 authored overlap AND Gate 4 rendered AABB_OVERLAP
      const atkE6b = JSON.parse(JSON.stringify(sec01Pack));
      atkE6b.steps['1-1'].symbols.push({ kind: 'pe', x: 630, y: 140, text: 'PE 8' });
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkE6b), 'utf8');
      const rE6b = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rE6b.ok).toBe(false);
      expect(rE6b.errors.some((e) => e.includes('AUTHORED_UI_OVERLAP'))).toBe(true);
      expect(rE6b.errors.some((e) => e.includes('AABB_OVERLAP'))).toBe(true);

      // Attack E7: Inset placed directly over #181 decal fails Gate 2 authored overlap
      const atkE7 = JSON.parse(JSON.stringify(sec01Pack));
      atkE7.steps['1-1'].insets.push({ x: 20, y: 58, w: 140, h: 40, title: 'Cover', paths: [] });
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkE7), 'utf8');
      const rE7 = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rE7.ok).toBe(false);
      expect(rE7.errors.some((e) => e.includes('AUTHORED_UI_OVERLAP'))).toBe(true);

      // Attack E14: bare: true symbol placed directly on G5(6) callout fails Gate 2 authored overlap
      const atkBare = JSON.parse(JSON.stringify(sec01Pack));
      atkBare.steps['1-1'].symbols.push({ kind: 'subref', x: 45, y: 218, text: 'BareOverlap', bare: true });
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkBare), 'utf8');
      const rBare = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rBare.ok).toBe(false);
      expect(rBare.errors.some((e) => e.includes('AUTHORED_UI_OVERLAP') && e.includes('sym-bare'))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 25000);

  test('NEGATIVE validator probes (Part B): Attack A (1.15x exact-float & int-rounded A2(7)->A2(6)), 1px vertex nudge, Attack B2 (1.28x & 2.5x stretch + dummy triangles), light-white color, inset dash & symmetric #179/#181 targets FAIL loudly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'r8_m2_iter3_advB_'));
    const transformPath = (d, ox, oy, sx, sy, dx, dy, roundInt = false) =>
      d.replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g, (_m, x, y) => {
        const nx = (parseFloat(x) - ox) * sx + ox + dx;
        const ny = (parseFloat(y) - oy) * sy + oy + dy;
        return roundInt ? `${Math.round(nx)} ${Math.round(ny)}` : `${nx} ${ny}`;
      });
    try {
      // Attack A (exact-float): 1.15x uniform scale + translate of real A2(7) into A2(6)
      const atkAFloat = JSON.parse(JSON.stringify(sec01Pack));
      atkAFloat.steps['1-1'].parts[5].layers = atkAFloat.steps['1-1'].parts[4].layers.map((ly) => ({
        ...ly,
        d: transformPath(ly.d, 438, 160, 1.15, 1.15, 112, 0, false),
      }));
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkAFloat), 'utf8');
      const rAFloat = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rAFloat.ok).toBe(false);
      expect(rAFloat.errors.some((e) => e.includes('CLONED_SILHOUETTE') || e.includes('CLONED_PRIMARY_CONTOUR'))).toBe(true);

      // Attack A (int-rounded): 1.15x uniform scale + translate rounded to integers of real A2(7) into A2(6)
      const atkAInt = JSON.parse(JSON.stringify(sec01Pack));
      atkAInt.steps['1-1'].parts[5].layers = atkAInt.steps['1-1'].parts[4].layers.map((ly) => ({
        ...ly,
        d: transformPath(ly.d, 438, 160, 1.15, 1.15, 112, 0, true),
      }));
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkAInt), 'utf8');
      const rAInt = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rAInt.ok).toBe(false);
      expect(rAInt.errors.some((e) => e.includes('CLONED_SILHOUETTE') || e.includes('CLONED_PRIMARY_CONTOUR'))).toBe(true);

      // Attack A-1px: 1.00x pure translated clone of A2(7) into A2(6) with 1 vertex nudged by 1px
      const atk1px = JSON.parse(JSON.stringify(sec01Pack));
      atk1px.steps['1-1'].parts[5].layers = atk1px.steps['1-1'].parts[4].layers.map((ly, idx) => {
        let shifted = transformPath(ly.d, 438, 160, 1.0, 1.0, 112, 0, true);
        if (idx === 0) {
          shifted = shifted.replace(/^M\s+(\d+)\s+(\d+)/, (_m, x, y) => `M ${Number(x) + 1} ${y}`);
        }
        return { ...ly, d: shifted };
      });
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atk1px), 'utf8');
      const r1px = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(r1px.ok).toBe(false);
      expect(r1px.errors.some((e) => e.includes('CLONED_SILHOUETTE') || e.includes('CLONED_PRIMARY_CONTOUR'))).toBe(true);

      // Attack B2 (1.28x stretch + 8x6 dummy triangle)
      const atkB2 = JSON.parse(JSON.stringify(sec01Pack));
      const a27Poly = 'M 431 128 L 441 128 L 442 138 L 461 134 L 473 143 L 470 162 L 456 174 L 445 178 L 429 196 L 415 180 L 407 175 L 403 166 L 410 149 L 423 139 Z';
      const stretchX = (d, ox, sx, dx) =>
        d.replace(/([0-9.]+)\s+([0-9.]+)/g, (_m, x, y) => `${((parseFloat(x) - ox) * sx + ox + dx).toFixed(1)} ${y}`);
      atkB2.steps['1-1'].parts[4].layers = [
        { t: 'p', d: a27Poly, shade: 'front' },
        { t: 'l', d: 'M 424 146 L 456 146', shade: 'seam' },
      ];
      atkB2.steps['1-1'].parts[5].layers = [
        { t: 'p', d: stretchX(a27Poly, 438, 1.28, 110), shade: 'front' },
        { t: 'p', d: 'M 540 160 L 548 160 L 544 166 Z', shade: 'top' },
      ];
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkB2), 'utf8');
      const rB2 = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rB2.ok).toBe(false);
      expect(rB2.errors.some((e) => e.includes('CLONED_SILHOUETTE') || e.includes('CLONED_PRIMARY_CONTOUR'))).toBe(true);

      // Attack B2-extreme (2.5x X-stretch of real 6-layer A2(7) primary contour + TWO 8x6 dummy triangles)
      // Keeps real multi-subpath A2(7) in parts[4] so silhouetteHash differs, proving cyclicContourRMS catches unbounded AR stretch!
      const atkB2Ext = JSON.parse(JSON.stringify(sec01Pack));
      const realA27Primary = atkB2Ext.steps['1-1'].parts[4].layers[0].d;
      atkB2Ext.steps['1-1'].parts[5].layers = [
        { t: 'p', d: transformPath(realA27Primary, 438, 160, 2.5, 1.0, 112, 0, false), shade: 'front' },
        { t: 'p', d: 'M 540 160 L 548 160 L 544 166 Z', shade: 'top' },
        { t: 'p', d: 'M 552 160 L 560 160 L 556 166 Z', shade: 'side' },
      ];
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkB2Ext), 'utf8');
      const rB2Ext = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rB2Ext.ok).toBe(false);
      expect(rB2Ext.errors.some((e) => e.includes('CLONED_PRIMARY_CONTOUR'))).toBe(true);

      // Light-white color bypass in raw JSON fails Gate 3 loudly
      const atkWhite = JSON.parse(JSON.stringify(sec01Pack));
      atkWhite.steps['1-1'].parts[0].layers[0].color = 'white';
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkWhite), 'utf8');
      const rWhite = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rWhite.ok).toBe(false);
      expect(rWhite.errors.some((e) => e.includes('FORBIDDEN_COLOR'))).toBe(true);

      // Invalid dash inside insets[].paths[] fails Gate 3 loudly
      const atkInsetDash = JSON.parse(JSON.stringify(sec01Pack));
      atkInsetDash.steps['1-1'].insets[0].paths[0].dash = 'M 10 10 L 20 20';
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atkInsetDash), 'utf8');
      const rInsetDash = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(rInsetDash.ok).toBe(false);
      expect(rInsetDash.errors.some((e) => e.includes('INVALID_DASH'))).toBe(true);

      // Symmetric #179 target misdirected to Rear Head inset fails Gate 4 loudly
      const atk179 = JSON.parse(JSON.stringify(sec01Pack));
      atk179.steps['1-3'].decalAnchors[0].ty = 165;
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atk179), 'utf8');
      const r179 = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(r179.ok).toBe(false);
      expect(r179.errors.some((e) => e.includes('DECAL_179_FRONT_INSET'))).toBe(true);

      // Symmetric #181 target misdirected to C3(8) fails Gate 4 loudly
      const atk181 = JSON.parse(JSON.stringify(sec01Pack));
      atk181.steps['1-1'].decalAnchors[0].tx = 530;
      atk181.steps['1-1'].decalAnchors[0].ty = 86;
      fs.writeFileSync(path.join(tmpDir, 'sec01.json'), JSON.stringify(atk181), 'utf8');
      const r181 = validateAndCompileDiagrams({ dir: tmpDir, sections: ['sec01'], checkOnly: true });
      expect(r181.ok).toBe(false);
      expect(r181.errors.some((e) => e.includes('DECAL_181_TARGET'))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 25000);

  test('Contact-sheet CLI rejects unknown --steps (99-99) and invalid --section (foo) cleanly without Python traceback', () => {
    const cliUnknown = spawnSync(
      'python3',
      [path.join(ROOT, 'scripts/render_2d_contact_sheets.py'), '--steps', '99-99'],
      { encoding: 'utf8' }
    );
    expect(cliUnknown.status).not.toBe(0);
    expect(cliUnknown.stderr).toContain('Unknown step ID');
    expect(cliUnknown.stderr).not.toContain('KeyError');
    expect(cliUnknown.stderr).not.toContain('Traceback');

    const cliBadSec = spawnSync(
      'python3',
      [path.join(ROOT, 'scripts/render_2d_contact_sheets.py'), '--section', 'foo'],
      { encoding: 'utf8' }
    );
    expect(cliBadSec.status).not.toBe(0);
    expect(cliBadSec.stderr).toContain('Unknown section');
    expect(cliBadSec.stderr).not.toContain('ValueError');
    expect(cliBadSec.stderr).not.toContain('Traceback');
  }, 25000);
});

