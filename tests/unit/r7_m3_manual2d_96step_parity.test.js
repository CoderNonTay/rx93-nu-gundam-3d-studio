import { describe, test, expect, beforeEach, afterEach, afterAll } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  render2DAssemblyDiagramSVG,
  registerKit2DArtwork,
  getRegisteredKit2DArtwork,
} from '../../src/manual2d.js';
import { extractSemanticUiBoxes as extractCadUiBoxes } from '../../scripts/build_rx93_2d_diagrams.mjs';

const ROOT = path.resolve(import.meta.dir, '../..');
const RX93_KIT_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/kit.json');
const RX93_BUNDLE_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/diagrams/bundle.json');
const RX93_KIT = JSON.parse(fs.readFileSync(RX93_KIT_PATH, 'utf8'));
const ALL_STEPS = RX93_KIT.sections.flatMap((sec) => sec.steps);

const PURE_COMBINE_STEPS = new Set(['3-10', '3-15', '4-3', '4-10', '5-14', '8-6']);
const SPLIT_QTY_STEPS = new Map([
  ['3-11', ['G4⑬', 'B2⑤']],
  ['3-12', ['G2⑦']],
  ['4-1', ['G4⑫']],
  ['4-2', ['G4⑪']],
]);

const FORBIDDEN_RECT_FILLS = [
  '#ffffff',
  '#f8fafc',
  '#fcfbf9',
  '#fff1f2',
  '#fffbeb',
  '#ecfdf5',
  '#f0f9ff',
  '#f1f5f9',
  '#fff7ed',
  '#f8f7f4',
];

function baseRx93Opts(decalMode = 'step', showFooterPills = false) {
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

/**
 * Extracts outer AABB rectangles for all semantic UI boxes inside a 2D step SVG:
 *  - `.bp-callout` (part callout pills, separated into scene vs optional footer strip)
 *  - `.bp-bay-header` (sub-step ①/②/③ & KẾT QUẢ target bay headers)
 *  - `.bp-module-tag` (combine/sub-assembly tags)
 *  - `.svg-decal-callout` (step decal & internal warning badges)
 */
function extractSemanticUiBoxes(svg) {
  const boxes = [];
  const groupRe = /<g\b([^>]*\bclass="[^"]*\b(?:bp-callout|bp-bay-header|bp-module-tag|svg-decal-callout)\b[^"]*"[^>]*)>([\s\S]*?)<\/g>/g;
  let gm;
  while ((gm = groupRe.exec(svg)) !== null) {
    const gAttrs = gm[1] || '';
    const cls = (gAttrs.match(/\bclass="([^"]*)"/) || [])[1] || '';
    const body = gm[2] || '';
    const rm = body.match(/<rect\b[^>]*\bx="([\d.-]+)"[^>]*\by="([\d.-]+)"[^>]*\bwidth="([\d.-]+)"[^>]*\bheight="([\d.-]+)"/);
    if (!rm) continue;
    const x = Number(rm[1]);
    const y = Number(rm[2]);
    const w = Number(rm[3]);
    const h = Number(rm[4]);
    const partCode = (gAttrs.match(/\bdata-part-code="([^"]*)"/) || [])[1] || null;
    boxes.push({
      cls,
      partCode,
      x,
      y,
      w,
      h,
      x2: x + w,
      y2: y + h,
      isFooter: cls.includes('bp-callout') && !partCode && y >= 234,
    });
  }
  return boxes;
}

describe('R7-M3 • RX-93 96-Step / 508-Tuple 2D Exploded Blueprint Parity Suite', () => {
  const xmlBatch = [];

  beforeEach(() => {
    registerKit2DArtwork('rx93-nu-verka', null);
  });
  afterEach(() => {
    registerKit2DArtwork('rx93-nu-verka', null);
  });
  afterAll(() => {
    registerKit2DArtwork('rx93-nu-verka', null);
  });

  test('Group 1: 96-Step × 508-Tuple 100.0% Part-Code Recall, 0 Phantoms, Exact Quantities, Runner Swatches & Leaders', () => {
    expect(RX93_KIT.sections.length).toBe(12);
    expect(ALL_STEPS.length).toBe(96);

    let totalTuples = 0;
    let totalPieces = 0;
    let renderedCalloutTotal = 0;

    for (const st of ALL_STEPS) {
      const svg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, baseRx93Opts('step', false));
      xmlBatch.push({ id: `step_${st.step}`, xml: svg });

      const expectedMap = new Map();
      for (const [r, p, q] of st.parts) {
        const code = `${r}(${p})`;
        expectedMap.set(code, { runner: r, part: String(p), qty: Number(q) });
        totalTuples += 1;
        totalPieces += Number(q);
      }

      const calloutGroups = [...svg.matchAll(/<g class="bp-callout" data-part-code="([^"]+)">([\s\S]*?)<\/g>/g)];
      renderedCalloutTotal += calloutGroups.length;

      // Exact 1-to-1 bijection between rendered [data-part-code] callouts and kit.json step.parts
      expect(calloutGroups.length).toBe(expectedMap.size);

      const seenCodes = new Set();
      for (const [, code, inner] of calloutGroups) {
        expect(expectedMap.has(code)).toBe(true);
        expect(seenCodes.has(code)).toBe(false);
        seenCodes.add(code);

        const exp = expectedMap.get(code);
        const runnerMeta = RX93_KIT.runners[exp.runner];
        expect(runnerMeta).toBeDefined();

        // Orthogonal dashed polyline leader + Signal Vermilion anchor circle inside <g class="bp-callout">
        expect(inner).toContain('<polyline points=');
        expect(inner).toContain('r="2"');

        // Runner swatch dot uses exact kit.json runner color
        expect(inner).toContain(`r="3.8" fill="${runnerMeta.color}"`);

        // Part number chip & exact quantity multiplier
        expect(inner).toContain(`>${exp.part}</text>`);
        if (exp.qty > 1) {
          expect(inner).toContain(`>×${exp.qty}</text>`);
        } else {
          expect(inner).not.toContain('>×');
        }

        // PE_A47 and BASE are never fabricated as plastic runner part callouts
        expect(code.startsWith('PE')).toBe(false);
        expect(code.startsWith('BASE')).toBe(false);
      }
    }

    expect(totalTuples).toBe(508);
    expect(totalPieces).toBe(1037);
    expect(renderedCalloutTotal).toBe(508);

    // Step 12-1 depicts octagonal BASE plinth silhouette without emitting a phantom BASE(...) callout
    const step121 = ALL_STEPS.find((s) => s.step === '12-1');
    const svg121 = render2DAssemblyDiagramSVG(step121, RX93_KIT.runners, baseRx93Opts('none', false));
    expect(svg121).toContain('>BASE</text>');
    expect(svg121).not.toContain('data-part-code="BASE');
  });

  test('Group 2: All 6 Pure 0-Part Combine Steps (3-10, 3-15, 4-3, 4-10, 5-14, 8-6) Emit 0 Callouts & Distinct Docking Blueprints', () => {
    const combineScenes = new Set();

    for (const st of ALL_STEPS) {
      const isCombine = st.parts.length === 0;
      expect(PURE_COMBINE_STEPS.has(st.step)).toBe(isCombine);
      if (!isCombine) continue;

      const svg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, baseRx93Opts('none', false));
      expect(svg).not.toContain('class="bp-callout"');
      expect(svg).not.toContain('data-part-code=');
      expect(svg).toContain('class="bp-module-tag"');
      expect(svg).toContain(`✓ HỢP THỂ ${st.step}`);

      const sceneBody = svg
        .slice(svg.indexOf('<!-- 2D Isometric Exploded Illustration -->'))
        .replace(/asm_[a-z_0-9]+/g, 'UID');
      combineScenes.add(sceneBody);
    }

    expect(combineScenes.size).toBe(6);
  });

  test('Group 3: 1-to-1 microSteps (① → ② → ③) Bay Synchronization Across All 221 Sub-Steps & Split-Quantity Silhouettes', () => {
    let totalMicroSteps = 0;

    for (const st of ALL_STEPS) {
      const msCount = st.microSteps.length;
      expect(msCount === 2 || msCount === 3).toBe(true);
      totalMicroSteps += msCount;

      const svg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, baseRx93Opts('none', false));
      const boxes = extractSemanticUiBoxes(svg);
      const headers = boxes.filter((b) => b.cls.includes('bp-bay-header')).sort((a, b) => a.x - b.x);

      // Exact N sub-step bay headers + 1 right-hand KẾT QUẢ target bay header
      expect(headers.length).toBe(msCount + 1);
      expect(svg).toContain('>①</text>');
      expect(svg).toContain('>②</text>');
      if (msCount === 3) {
        expect(svg).toContain('>③</text>');
      } else {
        expect(svg).not.toContain('>③</text>');
      }

      // Dashed bay separator lines establish exact bay X intervals
      const divXs = [...svg.matchAll(/<line x1="([\d.]+)" y1="39" x2="[\d.]+" y2="254"[^>]*stroke-dasharray="4 3"\/>/g)]
        .map((m) => Number(m[1]));
      expect(divXs.length).toBe(msCount);

      const bayIntervals = divXs.map((dx, idx) => ({
        xMin: idx === 0 ? 12 : divXs[idx - 1],
        xMax: dx,
      }));

      // Verify every primary part callout pill sits horizontally inside the first microStep bay that introduces it
      const firstBayOfCode = new Map();
      st.microSteps.forEach((ms, bi) => {
        for (const [r, p] of ms.parts) {
          const code = `${r}(${p})`;
          if (!firstBayOfCode.has(code)) firstBayOfCode.set(code, bi);
        }
      });

      const calloutBoxes = boxes.filter((b) => b.cls.includes('bp-callout') && b.partCode);
      for (const cb of calloutBoxes) {
        const bi = firstBayOfCode.get(cb.partCode);
        expect(bi).toBeDefined();
        const cx = cb.x + cb.w / 2;
        expect(cx).toBeGreaterThanOrEqual(bayIntervals[bi].xMin);
        expect(cx).toBeLessThanOrEqual(bayIntervals[bi].xMax);
      }

      // Verify split-quantity secondary anatomy references on 3-11, 3-12, 4-1, 4-2
      if (SPLIT_QTY_STEPS.has(st.step)) {
        for (const refTok of SPLIT_QTY_STEPS.get(st.step)) {
          expect(svg).toContain(`>${refTok}</text>`);
        }
      }
    }

    expect(totalMicroSteps).toBe(221);

    // Custom mutated microSteps partition dynamically re-partitions bays while keeping 100% recall
    const customStep = {
      step: '2-6',
      title: 'Khớp vai tùy biến 3 bay',
      parts: [['G4', '10', 2], ['G3', '4', 2], ['G4', '7', 2]],
      microSteps: [
        { order: 1, label: 'Bước ①: Chuẩn bị G4⑩', parts: [['G4', '10', 2]] },
        { order: 2, label: 'Bước ②: Ép đế xoay G3④', parts: [['G3', '4', 2]] },
        { order: 3, label: 'Bước ③: Khóa chốt G4⑦', parts: [['G4', '7', 2]] },
      ],
    };
    const customSvg = render2DAssemblyDiagramSVG(customStep, RX93_KIT.runners, { kitId: RX93_KIT.id, decalMode: 'none' });
    expect(customSvg).toContain('>③</text>');
    expect([...customSvg.matchAll(/data-part-code="([^"]+)"/g)].map((m) => m[1])).toEqual([
      'G4(10)',
      'G3(4)',
      'G4(7)',
    ]);
  });

  test('Group 4: Zero Pairwise AABB Overlap (0.0 px²) Across All 96 Steps × 3 Decal Modes × showFooterPills (576 Renders)', () => {
    let checkedRenders = 0;

    for (const st of ALL_STEPS) {
      for (const mode of ['step', 'none', 'batch_end']) {
        for (const showFooter of [false, true]) {
          const svg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, baseRx93Opts(mode, showFooter));
          if (mode !== 'step' || showFooter) {
            xmlBatch.push({ id: `m_${st.step}_${mode}_${showFooter ? 'ft' : 'noft'}`, xml: svg });
          }
          checkedRenders += 1;

          const boxes = extractSemanticUiBoxes(svg);
          for (const b of boxes) {
            expect(b.x).toBeGreaterThanOrEqual(4);
            expect(b.x2).toBeLessThanOrEqual(676);
            expect(b.y).toBeGreaterThanOrEqual(38);
            expect(b.y2).toBeLessThanOrEqual(266);
            if (showFooter && !b.isFooter) {
              expect(b.y2).toBeLessThanOrEqual(233.5);
            }
          }

          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              const a = boxes[i];
              const b = boxes[j];
              const ox = Math.min(a.x2, b.x2) - Math.max(a.x, b.x);
              const oy = Math.min(a.y2, b.y2) - Math.max(a.y, b.y);
              const area = (ox > 0 && oy > 0) ? ox * oy : 0;
              expect(area).toBe(0);
            }
          }
        }
      }
    }

    expect(checkedRenders).toBe(576);
  });

  test('Group 5: 96 / 96 Step Uniqueness (Zero Recycled Step Blueprints)', () => {
    const uniqueNormalizedScenes = new Set();

    for (const st of ALL_STEPS) {
      const svg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, baseRx93Opts('none', false));
      const sceneStart = svg.indexOf('<!-- 2D Isometric Exploded Illustration -->');
      expect(sceneStart).toBeGreaterThan(0);
      const sceneNorm = svg.slice(sceneStart).replace(/asm_[a-z_0-9]+/g, 'UID');
      uniqueNormalizedScenes.add(sceneNorm);
    }

    expect(uniqueNormalizedScenes.size).toBe(96);
  });

  test('Group 6 & 7: Strict Python ElementTree XML Validity (576 SVGs), Global <defs> ID Uniqueness & Dual-Theme Token Compliance', () => {
    expect(xmlBatch.length).toBe(576);

    const globalDefsIds = new Set();
    for (const item of xmlBatch) {
      const svg = item.xml;
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('viewBox="0 0 680 270"');
      expect(svg).not.toMatch(/\bNaN\b/);
      expect(svg).not.toContain('undefined');
      expect(svg).not.toContain('[object Object]');

      // Dual-theme CSS custom property tokens
      expect(svg).toContain('var(--bp-canvas');
      expect(svg).toContain('var(--bp-surface');
      expect(svg).toContain('var(--bp-ink');
      expect(svg).toContain('var(--bp-border');

      // Extract IDs only on the 288 non-footer renders (3 modes × 96 steps mounted simultaneously)
      if (!item.id.endsWith('_ft')) {
        for (const m of svg.matchAll(/\bid="([^"]+)"/g)) {
          expect(globalDefsIds.has(m[1])).toBe(false);
          globalDefsIds.add(m[1]);
        }
      }

      // Check body outside <defs> for forbidden light chrome <rect> fills & radius caps
      const bodyAfterDefs = svg.slice(svg.indexOf('</defs>') + 7);
      expect(bodyAfterDefs).not.toMatch(/\brx="(?:9|10|11)"/);
      for (const rm of bodyAfterDefs.matchAll(/<rect\b([^>]*)>/gi)) {
        const attrs = rm[1];
        const lower = attrs.toLowerCase();
        for (const badHex of FORBIDDEN_RECT_FILLS) {
          expect(lower).not.toContain(`fill="${badHex}"`);
        }
        const rxMatch = attrs.match(/\brx="([\d.]+)"/);
        if (rxMatch) {
          expect(Number(rxMatch[1])).toBeLessThanOrEqual(6);
        }
      }
    }

    // Parse all 576 SVG documents through Python's strict xml.etree.ElementTree parser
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
      input: JSON.stringify(xmlBatch),
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    expect(res.status).toBe(0);
    expect(res.stdout.trim()).toBe('XML_OK:576');
  }, 20000);

  test('Group 8: Backward Compatibility (Bare Stubs, Minimal-vs-Full Byte Identity, Synthetic RX-93 & Non-RX93 Isolation) + Minified Size < 246,238 B', () => {
    // 1. Bare legacy { step } calls (parts === undefined) preserve legacy drawers & assertions
    const bare11 = render2DAssemblyDiagramSVG({ step: '1-1' }, {}, { decalMode: 'step' });
    expect(bare11).toContain('#181');
    const bare59 = render2DAssemblyDiagramSVG({ step: '5-9' }, {}, { decalMode: 'step' });
    expect(bare59).toContain('A. Ống quyển loe Bell-Bottom (×2)');
    expect(bare59).toContain('#59-60');

    // 2. Minimal { step, parts, title } vs full kit.json step object produces byte-identical <g>...</g> across all 96 steps
    for (const st of ALL_STEPS) {
      const minSvg = render2DAssemblyDiagramSVG(
        { step: st.step, parts: st.parts, title: st.title },
        RX93_KIT.runners,
        { decalMode: 'none' }
      );
      const fullSvg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, { decalMode: 'none' });
      expect(minSvg.slice(minSvg.indexOf('<g>'), minSvg.lastIndexOf('</g>'))).toBe(
        fullSvg.slice(fullSvg.indexOf('<g>'), fullSvg.lastIndexOf('</g>'))
      );
    }

    // 3. Synthetic RX-93 step code with explicit parts emits 100% of tuples and 0 phantom callouts
    const synthSvg = render2DAssemblyDiagramSVG(
      { step: '99-1', title: 'Bước thử nghiệm', parts: [['A1', '7', 2], ['G5', '6', 1]] },
      RX93_KIT.runners,
      { kitId: 'rx93-nu-verka', decalMode: 'none' }
    );
    expect([...synthSvg.matchAll(/data-part-code="([^"]+)"/g)].map((m) => m[1])).toEqual(['A1(7)', 'G5(6)']);

    // 4. Non-RX-93 kit preserves bare `<g class="bp-callout">` with zero RX-93 bleed
    const nonRxSvg = render2DAssemblyDiagramSVG(
      { step: '1-1', diagramKind: 'generic_mecha', title: 'Khung Stylet', parts: [['FA-CORE', '1', 2]] },
      { 'FA-CORE': { color: '#475569', name: 'Architect Core' } },
      { kitId: 'koto-fa001-stylet-xf3', decalMode: 'step' }
    );
    expect(nonRxSvg).toContain('<g class="bp-callout">');
    expect(nonRxSvg).not.toContain('data-part-code=');
    expect(nonRxSvg).not.toContain('#181');

    // 5. Standalone minified src/manual2d.js byte size stays strictly below 246,238 bytes
    const minBuild = spawnSync(
      process.execPath,
      ['build', path.join(ROOT, 'src/manual2d.js'), '--minify'],
      { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024 }
    );
    expect(minBuild.status).toBe(0);
    expect(minBuild.stdout.byteLength).toBeGreaterThan(150000);
    expect(minBuild.stdout.byteLength).toBeLessThan(246238);
  }, 20000);

  test('Group 9: Compiled 96-Step Option C CAD bundle.json Parity, Bay Sync, Fallback Compatibility, 0.0 px² AABB & XML (576 Renders)', () => {
    const bundlePack = JSON.parse(fs.readFileSync(RX93_BUNDLE_PATH, 'utf8'));
    const ASCII_SPLIT_REFS = new Map([
      ['3-11', ['G4(13)', 'B2(5)']],
      ['3-12', ['G2(7)']],
      ['4-1', ['G4(12)']],
      ['4-2', ['G4(11)']],
    ]);

    try {
      const reg = registerKit2DArtwork('rx93-nu-verka', bundlePack);
      expect(reg).toEqual({ kitId: 'rx93-nu-verka', stepCount: 96 });

      let totalTuples = 0;
      let totalPieces = 0;
      let totalMicroSteps = 0;
      const combineScenes = new Set();
      const uniqueScenes = new Set();
      const globalDefsIds = new Set();
      const cadXmlBatch = [];

      for (const st of ALL_STEPS) {
        const msCount = st.microSteps.length;
        totalMicroSteps += msCount;

        const svgNone = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, baseRx93Opts('none', false));
        expect(svgNone).not.toContain('class="bp-target-backdrop"');
        expect(svgNone).not.toContain('>KẾT QUẢ</text>');

        // Bay header count === st.microSteps.length (no legacy KẾT QUẢ bay)
        const boxesNone = extractCadUiBoxes(svgNone);
        const headers = boxesNone.filter((b) => b.kind === 'bay-header');
        expect(headers.length).toBe(msCount);

        const divXs = [...svgNone.matchAll(/<line x1="([\d.]+)" y1="39" x2="[\d.]+" y2="254"[^>]*stroke-dasharray="4 3"\/>/g)];
        expect(divXs.length).toBe(msCount - 1);

        if (ASCII_SPLIT_REFS.has(st.step)) {
          for (const refTok of ASCII_SPLIT_REFS.get(st.step)) {
            expect(svgNone).toContain(refTok);
          }
        }

        // Minimal { step, parts, title } vs full kit.json step object scene byte-identity
        const minSvg = render2DAssemblyDiagramSVG(
          { step: st.step, parts: st.parts, title: st.title },
          RX93_KIT.runners,
          { kitId: RX93_KIT.id, decalMode: 'none' }
        );
        const fullSvg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, { kitId: RX93_KIT.id, decalMode: 'none' });
        expect(minSvg.slice(minSvg.indexOf('<g>'), minSvg.lastIndexOf('</g>'))).toBe(
          fullSvg.slice(fullSvg.indexOf('<g>'), fullSvg.lastIndexOf('</g>'))
        );

        const sceneStart = svgNone.indexOf('<!-- 2D Isometric Exploded Illustration -->');
        expect(sceneStart).toBeGreaterThan(0);
        const sceneNorm = svgNone.slice(sceneStart).replace(/asm_[a-z_0-9]+/g, 'UID');
        uniqueScenes.add(sceneNorm);

        if (st.parts.length === 0) {
          expect(PURE_COMBINE_STEPS.has(st.step)).toBe(true);
          expect(svgNone).not.toContain('class="bp-callout"');
          expect(svgNone).not.toContain('data-part-code=');
          expect(svgNone).toContain('class="bp-module-tag"');
          expect(svgNone).toContain(`✓ HỢP THỂ ${st.step}`);
          combineScenes.add(sceneNorm);
        } else {
          const expectedMap = new Map();
          for (const [r, p, q] of st.parts) {
            expectedMap.set(`${r}(${p})`, { runner: r, part: String(p), qty: Number(q) });
            totalTuples += 1;
            totalPieces += Number(q);
          }
          const callouts = [...svgNone.matchAll(/<g class="bp-callout" data-part-code="([^"]+)">([\s\S]*?)<\/g>/g)];
          expect(callouts.length).toBe(expectedMap.size);
          for (const [, code, inner] of callouts) {
            const exp = expectedMap.get(code);
            expect(exp).toBeDefined();
            expect(inner).toContain(`r="3.8" fill="${RX93_KIT.runners[exp.runner].color}"`);
            expect(inner).toContain(`>${exp.part}</text>`);
            if (exp.qty > 1) {
              expect(inner).toContain(`>×${exp.qty}</text>`);
            } else {
              expect(inner).not.toContain('>×');
            }
          }
        }

        if (st.step === '12-1') {
          expect(svgNone).toContain('Đế BASE');
          expect(svgNone).not.toContain('data-part-code="BASE');
        }

        for (const mode of ['step', 'none', 'batch_end']) {
          for (const showFooter of [false, true]) {
            const svg = render2DAssemblyDiagramSVG(st, RX93_KIT.runners, baseRx93Opts(mode, showFooter));
            cadXmlBatch.push({ id: `cad_${st.step}_${mode}_${showFooter ? 'ft' : 'noft'}`, xml: svg });

            expect(svg).toContain('viewBox="0 0 680 270"');
            expect(svg).not.toMatch(/\bNaN\b/);
            expect(svg).not.toContain('undefined');
            expect(svg).not.toContain('[object Object]');

            if (!showFooter) {
              for (const m of svg.matchAll(/\bid="([^"]+)"/g)) {
                expect(globalDefsIds.has(m[1])).toBe(false);
                globalDefsIds.add(m[1]);
              }
            }

            const bodyAfterDefs = svg.slice(svg.indexOf('</defs>') + 7);
            expect(bodyAfterDefs).not.toMatch(/\brx="(?:9|10|11)"/);
            for (const rm of bodyAfterDefs.matchAll(/<rect\b([^>]*)>/gi)) {
              const attrs = rm[1];
              const lower = attrs.toLowerCase();
              for (const badHex of FORBIDDEN_RECT_FILLS) {
                expect(lower).not.toContain(`fill="${badHex}"`);
              }
              const rxMatch = attrs.match(/\brx="([\d.]+)"/);
              if (rxMatch) {
                expect(Number(rxMatch[1])).toBeLessThanOrEqual(6);
              }
            }

            const boxes = extractCadUiBoxes(svg);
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

      expect(totalTuples).toBe(508);
      expect(totalPieces).toBe(1037);
      expect(totalMicroSteps).toBe(221);
      expect(combineScenes.size).toBe(6);
      expect(uniqueScenes.size).toBe(96);
      expect(cadXmlBatch.length).toBe(576);

      // Mutated 3-bay customStep still falls back cleanly even while bundle.json is registered
      const customStep = {
        step: '2-6',
        title: 'Khớp vai tùy biến 3 bay',
        parts: [['G4', '10', 2], ['G3', '4', 2], ['G4', '7', 2]],
        microSteps: [
          { order: 1, label: 'Bước ①: Chuẩn bị G4⑩', parts: [['G4', '10', 2]] },
          { order: 2, label: 'Bước ②: Ép đế xoay G3④', parts: [['G3', '4', 2]] },
          { order: 3, label: 'Bước ③: Khóa chốt G4⑦', parts: [['G4', '7', 2]] },
        ],
      };
      const customSvg = render2DAssemblyDiagramSVG(customStep, RX93_KIT.runners, { kitId: RX93_KIT.id, decalMode: 'none' });
      expect(customSvg).toContain('>③</text>');
      expect([...customSvg.matchAll(/data-part-code="([^"]+)"/g)].map((m) => m[1])).toEqual(['G4(10)', 'G3(4)', 'G4(7)']);

      const pyScript = `
import json, sys, xml.etree.ElementTree as ET
items = json.loads(sys.stdin.read())
for it in items:
    ET.fromstring(it["xml"])
print(f"XML_OK:{len(items)}")
`;
      const res = spawnSync('python3', ['-c', pyScript], {
        input: JSON.stringify(cadXmlBatch),
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      });
      expect(res.status).toBe(0);
      expect(res.stdout.trim()).toBe('XML_OK:576');
    } finally {
      registerKit2DArtwork('rx93-nu-verka', null);
    }
    expect(getRegisteredKit2DArtwork('rx93-nu-verka')).toBeNull();
  }, 30000);
});
