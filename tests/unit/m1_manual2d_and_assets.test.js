import { describe, test, expect } from 'bun:test';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

import {
  MASTER_DECAL_ZONES,
  RUNNER_VISUAL_CROPS,
  render2DAssemblyDiagramSVG,
  renderMasterDecalBlueprintSVG,
  renderRunnerVisualCardSVG,
  renderRunnerCutMapSVG,
  renderMicroStepsStripHTML,
  renderStationCutMatSVG,
} from '../../src/manual2d.js';

const require = createRequire(import.meta.url);
const ROOT_DIR = '/home/antigravity';
const KIT = JSON.parse(readFileSync(path.join(ROOT_DIR, 'src/kit_complete.json'), 'utf8'));
const MANUAL_PACK = JSON.parse(readFileSync(path.join(ROOT_DIR, 'src/manualPack.json'), 'utf8'));
const app = require('../../server.js');

// Collect all generated SVGs for strict XML well-formedness verification
const xmlBatch = [];
function pushXML(label, svg) {
  xmlBatch.push({ label, svg });
}

// Flatten all 96 canonical assembly steps from kit_complete.json
const ALL_STEPS = [];
for (const sec of KIT.sections) {
  for (const st of sec.steps) {
    ALL_STEPS.push(st);
  }
}

const EXPECTED_DECAL_STEPS = new Set([
  '1-1',
  '1-3',
  '2-9',
  '3-12',
  '4-8',
  '4-9',
  '5-7',
  '5-9',
  '7-4',
  '7-5',
  '8-4',
  '10-2',
  '11-5',
]);

function parseWebpDimensions(buf) {
  expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8 ') {
    expect(buf[23]).toBe(0x9d);
    expect(buf[24]).toBe(0x01);
    expect(buf[25]).toBe(0x2a);
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  if (chunk === 'VP8L') {
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { width, height };
  }
  if (chunk === 'VP8X') {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  throw new Error(`Unsupported WebP chunk: ${chunk}`);
}

function extractSvgIds(svg) {
  const ids = [];
  const re = /\bid="([^"]+)"/g;
  let m;
  while ((m = re.exec(svg)) !== null) {
    ids.push(m[1]);
  }
  return ids;
}

function countDecalCallouts(svg) {
  const matches = svg.match(/class="[^"]*\bsvg-decal-callout\b[^"]*"/g);
  return matches ? matches.length : 0;
}

describe('M1 • Deliverable F1: Restored runners_d.webp, manualPack.json & 40-Item Runner Visual Crops', () => {
  test('public/manuals/runners_d.webp is 655x864 and matches manualPack.json byte-for-byte alongside all 37 keys', () => {
    const packKeys = Object.keys(MANUAL_PACK);
    expect(packKeys.length).toBe(37);
    expect(MANUAL_PACK.runners_d).toBeDefined();
    expect(MANUAL_PACK.runners_d.startsWith('data:image/webp;base64,')).toBe(true);

    for (const key of packKeys) {
      const diskPath = path.join(ROOT_DIR, 'public/manuals', `${key}.webp`);
      expect(existsSync(diskPath)).toBe(true);
      const diskBytes = readFileSync(diskPath);
      const b64Part = MANUAL_PACK[key].split(',', 2)[1];
      const packBytes = Buffer.from(b64Part, 'base64');
      expect(packBytes.equals(diskBytes)).toBe(true);
    }

    const expectedSheetDims = {
      runners_a: { width: 544, height: 727 },
      runners_b: { width: 594, height: 719 },
      runners_c: { width: 547, height: 745 },
      runners_d: { width: 655, height: 864 },
      sec12_03b: { width: 522, height: 780 },
    };

    for (const [sheet, expected] of Object.entries(expectedSheetDims)) {
      const buf = readFileSync(path.join(ROOT_DIR, 'public/manuals', `${sheet}.webp`));
      expect(parseWebpDimensions(buf)).toEqual(expected);
    }
  });

  test('restored runners_d.webp contains genuine non-white graphic content across G3..G6, BASE, full PE_A47, and DECAL 1-181', () => {
    const pyScript = `
import json, sys
from PIL import Image, ImageStat

im = Image.open("/home/antigravity/public/manuals/runners_d.webp").convert("L")
assert im.size == (655, 864), f"Wrong size: {im.size}"
regions = json.loads(sys.stdin.read())
stats = {}
for code, box in regions.items():
    x, y, w, h = box["x"], box["y"], box["w"], box["h"]
    sub = im.crop((x, y, x + w, y + h))
    px = list(sub.getdata())
    non_white = sum(1 for v in px if v < 235) / len(px)
    stddev = ImageStat.Stat(sub).stddev[0]
    stats[code] = {"nonWhiteRatio": non_white, "stddev": stddev}

# Explicitly verify the previously clipped right-side of PE_A47 (x: 410..505, y: 220..332)
pe_right = im.crop((410, 220, 505, 332))
pe_px = list(pe_right.getdata())
stats["PE_A47_RIGHT_HALF"] = {
    "nonWhiteRatio": sum(1 for v in pe_px if v < 235) / len(pe_px),
    "stddev": ImageStat.Stat(pe_right).stddev[0],
}
print(json.dumps(stats))
`;
    const dRegions = {};
    for (const code of ['G3', 'G4', 'G5', 'G6', 'BASE', 'PE_A47', 'DECAL']) {
      dRegions[code] = RUNNER_VISUAL_CROPS[code];
    }
    const proc = Bun.spawnSync(['python3', '-c', pyScript], {
      stdin: Buffer.from(JSON.stringify(dRegions), 'utf8'),
    });
    expect(proc.exitCode).toBe(0);
    const stats = JSON.parse(proc.stdout.toString('utf8'));
    for (const code of ['G3', 'G4', 'G5', 'G6', 'BASE', 'PE_A47', 'DECAL', 'PE_A47_RIGHT_HALF']) {
      expect(stats[code].nonWhiteRatio).toBeGreaterThan(0.08);
      expect(stats[code].stddev).toBeGreaterThan(12);
    }
  });

  test('RUNNER_VISUAL_CROPS defines all 40 codes (37 plastic runners + BASE, PE_A47, DECAL) within verified sheet bounds', () => {
    const runnerCodes = Object.keys(KIT.runners);
    expect(runnerCodes.length).toBe(37);
    const expected40 = [...runnerCodes, 'BASE', 'PE_A47', 'DECAL'];
    expect(Object.keys(RUNNER_VISUAL_CROPS)).toEqual(expected40);

    const requiredProps = [
      'code', 'label', 'category', 'sheet', 'sheetW', 'sheetH',
      'x', 'y', 'w', 'h', 'xPct', 'yPct', 'wPct', 'hPct', 'note',
    ];

    for (const code of expected40) {
      const entry = RUNNER_VISUAL_CROPS[code];
      expect(entry).toBeDefined();
      for (const prop of requiredProps) {
        expect(entry[prop]).toBeDefined();
      }
      expect(entry.code).toBe(code);
      expect(entry.category).toBe(runnerCodes.includes(code) ? 'runner' : 'accessory');
      expect(MANUAL_PACK[entry.sheet]).toBeDefined();

      const diskDims = parseWebpDimensions(
        readFileSync(path.join(ROOT_DIR, 'public/manuals', `${entry.sheet}.webp`))
      );
      expect(entry.sheetW).toBe(diskDims.width);
      expect(entry.sheetH).toBe(diskDims.height);

      expect(entry.x).toBeGreaterThanOrEqual(0);
      expect(entry.y).toBeGreaterThanOrEqual(0);
      expect(entry.w).toBeGreaterThan(40);
      expect(entry.h).toBeGreaterThan(40);
      expect(entry.x + entry.w).toBeLessThanOrEqual(entry.sheetW);
      expect(entry.y + entry.h).toBeLessThanOrEqual(entry.sheetH);

      expect(Math.abs(entry.xPct - (entry.x / entry.sheetW) * 100)).toBeLessThan(0.02);
      expect(Math.abs(entry.yPct - (entry.y / entry.sheetH) * 100)).toBeLessThan(0.02);
      expect(Math.abs(entry.wPct - (entry.w / entry.sheetW) * 100)).toBeLessThan(0.02);
      expect(Math.abs(entry.hPct - (entry.h / entry.sheetH) * 100)).toBeLessThan(0.02);
    }
  });

  test('renderRunnerVisualCardSVG works in both exact scan-crop mode and procedural fallback mode', () => {
    const all40 = Object.keys(RUNNER_VISUAL_CROPS);

    // 1. Scan-crop mode with populated manualPack (use compact valid data URI so XML batch stays fast & realistic)
    const compactPack = {};
    for (const sheet of ['runners_a', 'runners_b', 'runners_c', 'runners_d', 'sec12_03b']) {
      expect(MANUAL_PACK[sheet].startsWith('data:image/webp;base64,')).toBe(true);
      compactPack[sheet] = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    }

    // Verify full real MANUAL_PACK on restored runners_d items as well
    for (const dCode of ['G3', 'G4', 'G5', 'G6', 'BASE', 'PE_A47', 'DECAL']) {
      const fullSvg = renderRunnerVisualCardSVG(dCode, KIT, MANUAL_PACK);
      const crop = RUNNER_VISUAL_CROPS[dCode];
      expect(fullSvg).toContain(`viewBox="${crop.x} ${crop.y} ${crop.w} ${crop.h}"`);
      expect(fullSvg).toContain(`width="${crop.sheetW}" height="${crop.sheetH}"`);
      expect(fullSvg).toContain('<image href="data:image/webp;base64,');
      expect(fullSvg).not.toContain('xlink:href');
    }

    for (const code of all40) {
      const crop = RUNNER_VISUAL_CROPS[code];
      const svg = renderRunnerVisualCardSVG(code, KIT, compactPack);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('is-scan-crop');
      expect(svg).toContain(`viewBox="${crop.x} ${crop.y} ${crop.w} ${crop.h}"`);
      expect(svg).toContain('preserveAspectRatio="xMidYMid meet"');
      const expectedImgClass = (code === 'PE_A47' || code === 'DECAL') ? 'runner-scan-img is-color-sheet' : 'runner-scan-img';
      expect(svg).toContain(`<image href="${compactPack[crop.sheet]}" x="0" y="0" width="${crop.sheetW}" height="${crop.sheetH}" class="${expectedImgClass}"/>`);
      expect(svg).toContain('fill="var(--bp-tray, #ECEFF3)"');
      expect(svg).not.toContain('runner-crop-overlay');
      expect(svg).not.toContain('<text');
      pushXML(`runner_crop_${code}`, svg);
    }

    // Verify friendly aliases normalize properly
    expect(renderRunnerVisualCardSVG('a47', KIT, compactPack)).toContain('data-runner-code="PE_A47"');
    expect(renderRunnerVisualCardSVG('decals', KIT, compactPack)).toContain('data-runner-code="DECAL"');

    // 2. Procedural fallback mode (null/empty manualPack & empty kitData + unknown runner code)
    for (const code of [...all40, 'Z9']) {
      const fbWithKit = renderRunnerVisualCardSVG(code, KIT, null);
      const fbNoKit = renderRunnerVisualCardSVG(code, {}, {});
      for (const svg of [fbWithKit, fbNoKit]) {
        expect(svg.startsWith('<svg')).toBe(true);
        expect(svg).toContain('is-procedural-fallback');
        expect(svg).toContain('viewBox="0 0 240 180"');
        expect(svg).not.toContain('<image');
      }
      pushXML(`runner_fallback_${code}`, fbNoKit);
    }

    expect(renderRunnerVisualCardSVG('A8', {}, null)).toContain('32p');
    expect(renderRunnerVisualCardSVG('E2', {}, null)).toContain('96p');
    expect(renderRunnerVisualCardSVG('G6', {}, null)).toContain('7p');
    expect(renderRunnerVisualCardSVG('PE_A47', {}, null)).toContain('A47');
    expect(renderRunnerVisualCardSVG('DECAL', {}, null)).toContain('#181');
    expect(renderRunnerVisualCardSVG('BASE', {}, null)).toContain('BASE');
  });
});

describe('M1 • Deliverable F2: 2D SVG 3-Mode Decal Engine & DEFAULT_RUNNERS_META / resolveDiagramKind Sync', () => {
  test('all 96 canonical steps obey strict decalMode rules across step, none, and batch_end', () => {
    expect(ALL_STEPS.length).toBe(96);

    for (const stepObj of ALL_STEPS) {
      const code = stepObj.step;
      const svgStep = render2DAssemblyDiagramSVG(stepObj, KIT.runners, { decalMode: 'step' });
      const svgNone = render2DAssemblyDiagramSVG(stepObj, KIT.runners, { decalMode: 'none' });
      const svgBatch = render2DAssemblyDiagramSVG(stepObj, KIT.runners, { decalMode: 'batch_end' });

      pushXML(`asm_step_${code}`, svgStep);
      pushXML(`asm_none_${code}`, svgNone);
      pushXML(`asm_batch_${code}`, svgBatch);

      for (const svg of [svgStep, svgNone, svgBatch]) {
        expect(svg.startsWith('<svg')).toBe(true);
        expect(svg).toContain('viewBox="0 0 680 270"');
      }

      // 1. 'none' mode: ZERO decal callouts on ALL 96 steps (including Step 1-1 #181)
      expect(countDecalCallouts(svgNone)).toBe(0);
      expect(svgNone).not.toContain('svg-decal-callout');
      if (code === '1-1') {
        expect(svgNone).not.toContain('#181');
        expect(svgNone).not.toContain('>181<');
        expect(svgNone.toLowerCase()).not.toContain('decal');
      }

      // 2. 'batch_end' mode: ONLY Step 1-1 renders internal warning #181; steps 1-2..12-3 have 0 callouts
      if (code === '1-1') {
        expect(countDecalCallouts(svgBatch)).toBe(1);
        expect(svgBatch).toContain('class="svg-decal-callout is-internal-warning"');
        expect(svgBatch).toContain('data-internal-decal-warning="181"');
        expect(svgBatch).toContain('#181');
      } else {
        expect(countDecalCallouts(svgBatch)).toBe(0);
        expect(svgBatch).not.toContain('svg-decal-callout');
      }

      // 3. 'step' mode: exact 13 decal-bearing steps render .svg-decal-callout; other 83 steps render 0
      if (EXPECTED_DECAL_STEPS.has(code)) {
        expect(countDecalCallouts(svgStep)).toBeGreaterThanOrEqual(1);
        expect(svgStep).not.toContain('is-internal-warning');
      } else {
        expect(countDecalCallouts(svgStep)).toBe(0);
      }
    }
  });

  test('boolean showDecals fallback, default options, shared-renderer isolation, and minimal { step } calls work cleanly', () => {
    const step11 = ALL_STEPS.find((s) => s.step === '1-1');
    expect(countDecalCallouts(render2DAssemblyDiagramSVG(step11, KIT.runners))).toBe(1);
    expect(countDecalCallouts(render2DAssemblyDiagramSVG(step11, KIT.runners, { showDecals: true }))).toBe(1);
    expect(countDecalCallouts(render2DAssemblyDiagramSVG(step11, KIT.runners, { showDecals: false }))).toBe(0);

    // Non-decal steps sharing renderers with decal steps + Photo-Etch steps 6-6 & 6-8 must have 0 callouts
    const nonDecalSiblings = [
      '2-3', '2-5', '2-8',
      '3-13', '3-14', '3-15',
      '4-5', '4-6', '4-7', '4-10',
      '5-4', '5-5', '5-6', '5-8',
      '6-6', '6-8',
      '7-1', '7-2', '7-3', '7-6', '7-7', '7-8',
      '8-1', '8-2', '8-3', '8-5', '8-6',
      '10-1', '10-3', '10-4', '10-5', '10-6', '10-7',
      '11-1', '11-2', '11-3', '11-4', '11-6', '11-7',
    ];
    for (const code of nonDecalSiblings) {
      expect(countDecalCallouts(render2DAssemblyDiagramSVG({ step: code }, {}, { decalMode: 'step' }))).toBe(0);
    }

    // Distinct decal steps sharing the same diagramKind must emit their own distinct decal numbers
    const s48 = render2DAssemblyDiagramSVG({ step: '4-8' }, {}, { decalMode: 'step' });
    const s49 = render2DAssemblyDiagramSVG({ step: '4-9' }, {}, { decalMode: 'step' });
    expect(s48).toContain('#138,140');
    expect(s48).not.toContain('#53-55');
    expect(s49).toContain('#53-55');
    expect(s49).not.toContain('#138,140');

    const s57 = render2DAssemblyDiagramSVG({ step: '5-7' }, {}, { decalMode: 'step' });
    const s59 = render2DAssemblyDiagramSVG({ step: '5-9' }, {}, { decalMode: 'step' });
    expect(s57).toContain('#61-78');
    expect(s59).toContain('#59-60');
    expect(s59).toContain('#128-135');
    expect(s59).toContain('A. Ống quyển loe Bell-Bottom (×2)');
    expect(s59).not.toContain('Bàn chân 3 mảnh');

    // Every minimal { step } call across all 96 steps must resolve to the exact same diagramKind as kit_complete.json
    for (const st of ALL_STEPS) {
      const minSvg = render2DAssemblyDiagramSVG({ step: st.step, parts: st.parts, title: st.title }, KIT.runners, { decalMode: 'none' });
      const fullSvg = render2DAssemblyDiagramSVG(st, KIT.runners, { decalMode: 'none' });
      expect(minSvg.includes('Bell-Bottom')).toBe(fullSvg.includes('Bell-Bottom'));
      expect(minSvg.slice(minSvg.indexOf('<g>'), minSvg.lastIndexOf('</g>'))).toBe(
        fullSvg.slice(fullSvg.indexOf('<g>'), fullSvg.lastIndexOf('</g>'))
      );
    }

    // Empty {} call must not bleed #181 onto torso_core fallback
    const emptySvg = render2DAssemblyDiagramSVG({});
    expect(countDecalCallouts(emptySvg)).toBe(0);
    pushXML('asm_empty_fallback', emptySvg);
  });

  test('SVG <defs> IDs are unique across decal modes on the same page', () => {
    const step11 = ALL_STEPS.find((s) => s.step === '1-1');
    const combinedIds = [
      ...extractSvgIds(render2DAssemblyDiagramSVG(step11, KIT.runners, { decalMode: 'step' })),
      ...extractSvgIds(render2DAssemblyDiagramSVG(step11, KIT.runners, { decalMode: 'none' })),
      ...extractSvgIds(render2DAssemblyDiagramSVG(step11, KIT.runners, { decalMode: 'batch_end' })),
    ];
    expect(combinedIds.length).toBeGreaterThanOrEqual(33);
    expect(new Set(combinedIds).size).toBe(combinedIds.length);
  });

  test('DEFAULT_RUNNERS_META fallback colors match kit_complete.json across all 37 runners & legacy exports remain intact', () => {
    for (const [code, meta] of Object.entries(KIT.runners)) {
      const cutSvg = renderRunnerCutMapSVG({ runner: code, parts: [[code, '1', 1]] }, {});
      expect(cutSvg.toLowerCase()).toContain(meta.color.toLowerCase());
      pushXML(`cutmap_${code}`, cutSvg);
    }

    const stripHtml = renderMicroStepsStripHTML(ALL_STEPS[0], {});
    expect(stripHtml).toContain('class="ms-strip"');

    const stationSvg = renderStationCutMatSVG({
      id: 'ST-01',
      title: 'Trạm Đầu & Cổ',
      runnerCutList: [{ runner: 'A1', runnerName: 'Trắng Giáp Chính', source: 'box', totalCut: 3, distinctCodes: 3, isRetire: false, cuts: [{ step: '1-1' }] }],
      stepSlots: [{ step: '1-1', title: 'Lõi mắt & Khung đầu', totalPcs: 5, parts: [{ r: 'A1', num: '7', qty: 1 }] }],
    }, {});
    expect(stationSvg.startsWith('<svg')).toBe(true);
    pushXML('station_cutmat', stationSvg);
  });
});

describe('M1 • Deliverable F3: 10-Zone Master Decal Blueprint Engine (DZ-01..DZ-10 + ALL)', () => {
  test('MASTER_DECAL_ZONES exports exact 10 ordered zones summing to 44 3D decal meshes with verified manualPack references', () => {
    expect(Array.isArray(MASTER_DECAL_ZONES)).toBe(true);
    expect(MASTER_DECAL_ZONES.length).toBe(10);

    const expectedIds = ['DZ-01', 'DZ-02', 'DZ-03', 'DZ-04', 'DZ-05', 'DZ-06', 'DZ-07', 'DZ-08', 'DZ-09', 'DZ-10'];
    expect(MASTER_DECAL_ZONES.map((z) => z.id)).toEqual(expectedIds);

    const validStepSet = new Set(ALL_STEPS.map((s) => s.step));
    let totalMeshes = 0;

    for (const z of MASTER_DECAL_ZONES) {
      expect(typeof z.code).toBe('string');
      expect(z.code.length).toBeGreaterThan(3);
      expect(typeof z.title).toBe('string');
      expect(z.title.length).toBeGreaterThan(5);
      expect(Array.isArray(z.stepRefs)).toBe(true);
      expect(z.stepRefs.length).toBeGreaterThan(0);
      for (const sr of z.stepRefs) {
        expect(validStepSet.has(sr)).toBe(true);
      }
      expect(Array.isArray(z.decalNumbers)).toBe(true);
      expect(z.decalNumbers.length).toBeGreaterThan(0);
      expect(typeof z.meshCount).toBe('number');
      totalMeshes += z.meshCount;
      expect(typeof z.teardownTip).toBe('string');
      expect(z.teardownTip.length).toBeGreaterThan(20);
      expect(z.sheetRef).toBe('runners_d');
      expect(MANUAL_PACK[z.sheetRef]).toBeDefined();
      expect(MANUAL_PACK[z.manualScanPage]).toBeDefined();
    }

    expect(totalMeshes).toBe(44);
  });

  test('renderMasterDecalBlueprintSVG renders valid unique-ID blueprints for DZ-01..DZ-10, ALL, aliases, and unknown fallback', () => {
    const allZoneIds = [];
    for (const z of MASTER_DECAL_ZONES) {
      const svg = renderMasterDecalBlueprintSVG(z.id, KIT.runners);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('viewBox="0 0 680 320"');
      expect(svg).toContain(`data-decal-zone="${z.id}"`);
      expect(svg).toContain(z.id);
      expect(countDecalCallouts(svg)).toBeGreaterThanOrEqual(2);
      allZoneIds.push(...extractSvgIds(svg));
      pushXML(`master_zone_${z.id}`, svg);
    }

    const allOverviewSvg = renderMasterDecalBlueprintSVG('ALL', KIT.runners);
    expect(allOverviewSvg).toContain('data-decal-zone="ALL"');
    expect(countDecalCallouts(allOverviewSvg)).toBe(10);
    for (const z of MASTER_DECAL_ZONES) {
      expect(allOverviewSvg).toContain(z.id);
    }
    allZoneIds.push(...extractSvgIds(allOverviewSvg));
    pushXML('master_zone_ALL', allOverviewSvg);

    // Zero <defs> ID collisions when all 11 master blueprints coexist in DOM
    expect(new Set(allZoneIds).size).toBe(allZoneIds.length);

    // Case-insensitive, slug, and unknown fallback checks
    const lowerSvg = renderMasterDecalBlueprintSVG('dz-03', {});
    expect(lowerSvg).toContain('data-decal-zone="DZ-03"');
    pushXML('master_zone_lower', lowerSvg);

    const slugSvg = renderMasterDecalBlueprintSVG('funnels', {});
    expect(slugSvg).toContain('data-decal-zone="DZ-10"');
    pushXML('master_zone_slug', slugSvg);

    const fallbackSvg = renderMasterDecalBlueprintSVG('NON_EXISTENT_ZONE_999', {});
    expect(fallbackSvg).toContain('data-decal-zone="DZ-01"');
    pushXML('master_zone_fallback', fallbackSvg);
  });
});

function validateXmlStrings(items) {
  const pyValidator = `
import json, sys, xml.etree.ElementTree as ET
items = json.loads(sys.stdin.read())
errors = []
for item in items:
    try:
        root = ET.fromstring(item["xml"])
        expected = item.get("rootTag", "svg")
        if not root.tag.endswith(expected):
            errors.append(f"{item['label']}: expected root <{expected}>, got {root.tag}")
    except Exception as exc:
        errors.append(f"{item['label']}: {exc}")
if errors:
    print("\\n".join(errors[:25]), file=sys.stderr)
    sys.exit(1)
print(json.dumps({"validated": len(items)}))
`;
  const proc = Bun.spawnSync(['python3', '-c', pyValidator], {
    stdin: Buffer.from(JSON.stringify(items), 'utf8'),
  });
  if (proc.exitCode !== 0) {
    throw new Error(`Strict XML validation failed:\n${proc.stderr.toString('utf8')}`);
  }
  const parsed = JSON.parse(proc.stdout.toString('utf8'));
  expect(parsed.validated).toBe(items.length);
}

describe('M1 • Adversarial Hardening: Prototype-Pollution, Null/Primitive Inputs, Hostile XML & SVG Viewport Clipping', () => {
  const PROTO_KEYS = [
    '__proto__',
    'constructor',
    'toString',
    'valueOf',
    'hasOwnProperty',
    'isPrototypeOf',
    'propertyIsEnumerable',
    'toLocaleString',
  ];

  test('Object.prototype keys & bogus diagramKind values never crash, leak inherited properties, or emit raw UID text', () => {
    const localXml = [];

    for (const pk of PROTO_KEYS) {
      // 1. render2DAssemblyDiagramSVG: step, diagramKind, zone, options, parts, runnersMeta
      const svgStepKey = render2DAssemblyDiagramSVG({ step: pk }, {}, { decalMode: 'step' });
      expect(svgStepKey.startsWith('<svg')).toBe(true);
      expect(countDecalCallouts(svgStepKey)).toBe(0);
      localXml.push({ label: `proto_step_${pk}`, xml: svgStepKey });
      pushXML(`proto_step_${pk}`, svgStepKey);

      const svgKindKey = render2DAssemblyDiagramSVG({ step: '1-1', diagramKind: pk }, {}, { decalMode: 'step' });
      expect(svgKindKey.startsWith('<svg')).toBe(true);
      // Must fall through bogus/prototype diagramKind to exactMap['1-1'] -> head_core (#181), NEVER Object(uid)
      expect(svgKindKey).toContain('#181');
      expect(svgKindKey).not.toMatch(/<g>asm_[a-z_]+_\d+<\/g>/);
      localXml.push({ label: `proto_kind_${pk}`, xml: svgKindKey });
      pushXML(`proto_kind_${pk}`, svgKindKey);

      const svgZoneKey = render2DAssemblyDiagramSVG({ zone: pk }, {}, { decalMode: 'none' });
      expect(svgZoneKey.startsWith('<svg')).toBe(true);
      expect(svgZoneKey).toContain('Buồng lái Psycho-Frame');
      localXml.push({ label: `proto_zone_${pk}`, xml: svgZoneKey });

      const svgOptKey = render2DAssemblyDiagramSVG(
        { step: '2-9', parts: [[pk, pk, 1]] },
        {},
        { decalMode: pk }
      );
      expect(svgOptKey.startsWith('<svg')).toBe(true);
      localXml.push({ label: `proto_opt_${pk}`, xml: svgOptKey });

      // 2. renderMasterDecalBlueprintSVG
      const mdSvg = renderMasterDecalBlueprintSVG(pk, {});
      expect(mdSvg).toContain('data-decal-zone="DZ-01"');
      localXml.push({ label: `proto_master_${pk}`, xml: mdSvg });
      pushXML(`proto_master_${pk}`, mdSvg);

      // 3. renderRunnerVisualCardSVG (code, runnersMeta, manualPack)
      const cardSvg = renderRunnerVisualCardSVG(pk, {}, {});
      expect(cardSvg).toContain('is-procedural-fallback');
      localXml.push({ label: `proto_card_${pk}`, xml: cardSvg });
      pushXML(`proto_card_${pk}`, cardSvg);

      // 4. renderRunnerCutMapSVG & renderStationCutMatSVG & renderMicroStepsStripHTML
      const cutSvg = renderRunnerCutMapSVG({ runner: pk, parts: [[pk, '1', 2]] }, {});
      expect(cutSvg.startsWith('<svg')).toBe(true);
      localXml.push({ label: `proto_cut_${pk}`, xml: cutSvg });

      const matSvg = renderStationCutMatSVG({
        id: pk,
        title: pk,
        runnerCutList: [{ runner: pk, cuts: [{ step: pk }] }],
        stepSlots: [{ step: pk, title: pk, parts: [{ r: pk, num: '1', qty: 1 }] }],
      }, {});
      expect(matSvg.startsWith('<svg')).toBe(true);
      localXml.push({ label: `proto_mat_${pk}`, xml: matSvg });

      const stripHtml = renderMicroStepsStripHTML({ step: pk, parts: [[pk, '1', 1]] }, {});
      expect(stripHtml).toContain('class="ms-strip"');
      localXml.push({ label: `proto_strip_${pk}`, xml: stripHtml, rootTag: 'div' });
    }

    // Bogus non-prototype diagramKind also falls through cleanly to exactMap
    const bogusKindSvg = render2DAssemblyDiagramSVG({ step: '2-9', diagramKind: 'BOGUS_UNKNOWN_SCENE' }, {}, { decalMode: 'step' });
    expect(bogusKindSvg).toContain('#147,#1-6');
    expect(bogusKindSvg).toContain('Midnight Navy');
    localXml.push({ label: 'bogus_diagram_kind', xml: bogusKindSvg });

    validateXmlStrings(localXml);
  });

  test('null, primitive arguments, and [null, undefined, "bad"] array items never throw across all 6 rendering functions', () => {
    const localXml = [];
    const weirdValues = [null, undefined, false, true, 0, 999, Number.NaN, 'str', [], Object.create(null)];

    weirdValues.forEach((val, idx) => {
      const asmSvg = render2DAssemblyDiagramSVG(val, val, val);
      expect(asmSvg.startsWith('<svg')).toBe(true);
      localXml.push({ label: `weird_asm_${idx}`, xml: asmSvg });

      const mdSvg = renderMasterDecalBlueprintSVG(val, val);
      expect(mdSvg.startsWith('<svg')).toBe(true);
      localXml.push({ label: `weird_md_${idx}`, xml: mdSvg });

      const cardSvg = renderRunnerVisualCardSVG(val, val, val);
      expect(cardSvg.startsWith('<svg')).toBe(true);
      localXml.push({ label: `weird_card_${idx}`, xml: cardSvg });

      const cutSvg = renderRunnerCutMapSVG(val, val);
      expect(cutSvg.startsWith('<svg')).toBe(true);
      localXml.push({ label: `weird_cut_${idx}`, xml: cutSvg });

      const matSvg = renderStationCutMatSVG(val, val);
      expect(matSvg.startsWith('<svg')).toBe(true);
      localXml.push({ label: `weird_mat_${idx}`, xml: matSvg });

      const stripHtml = renderMicroStepsStripHTML(val, val);
      expect(stripHtml).toContain('class="ms-strip"');
      localXml.push({ label: `weird_strip_${idx}`, xml: stripHtml, rootTag: 'div' });
    });

    // Arrays containing [null, undefined, false, '', 'bad']
    const dirtyAsm = render2DAssemblyDiagramSVG(
      { step: '1-1', parts: [null, undefined, false, '', 'bad', ['A1', '7', 1]] },
      { A1: null },
      null
    );
    expect(dirtyAsm.startsWith('<svg')).toBe(true);
    localXml.push({ label: 'dirty_array_asm', xml: dirtyAsm });

    const dirtyCut = renderRunnerCutMapSVG(
      {
        runner: 'A1',
        trays: [
          null,
          undefined,
          false,
          'bad',
          { tray: 'Khay 1', parts: [null, undefined, false, 'bad', ['A1', '7', 2]] },
          { tray: 'Khay 2', cuts: [null, undefined, 'bad', 'A1(8)'] },
        ],
        stragglers: [null, undefined, false, 'bad', { parts: [null, undefined, false, 'A1(9)'] }],
      },
      null
    );
    expect(dirtyCut.startsWith('<svg')).toBe(true);
    localXml.push({ label: 'dirty_array_cut', xml: dirtyCut });

    const dirtyStrip1 = renderMicroStepsStripHTML(
      {
        step: '1-1',
        parts: [null, undefined, false, 'bad', ['A1', '7', 1]],
        microSteps: [
          null,
          undefined,
          false,
          '',
          'bad',
          { title: null, desc: 'Gắn A1(7)', parts: [null, undefined, false, 'bad', ['A1', '7', 1]] },
        ],
      },
      null
    );
    expect(dirtyStrip1).toContain('class="ms-strip"');
    localXml.push({ label: 'dirty_array_strip_1', xml: dirtyStrip1, rootTag: 'div' });

    const dirtyStrip2 = renderMicroStepsStripHTML({ step: '1-1', microSteps: [null, undefined, false] }, null);
    expect(dirtyStrip2).toContain('class="ms-strip"');
    localXml.push({ label: 'dirty_array_strip_all_null', xml: dirtyStrip2, rootTag: 'div' });

    const dirtyMat = renderStationCutMatSVG(
      {
        id: 'ST-DIRTY',
        runnerCutList: [
          null,
          undefined,
          'bad',
          { runner: 'A1', totalCut: 2, distinctCodes: 1, cuts: [null, undefined, 'bad', { step: '1-1' }] },
        ],
        stepSlots: [
          null,
          undefined,
          'bad',
          { step: '1-1', totalPcs: 2, parts: [null, undefined, false, 'bad', { r: 'A1', num: '7', qty: 1 }] },
        ],
      },
      null
    );
    expect(dirtyMat.startsWith('<svg')).toBe(true);
    localXml.push({ label: 'dirty_array_mat', xml: dirtyMat });

    const dirtyCard = renderRunnerVisualCardSVG(
      'A1',
      {
        sections: [
          null,
          undefined,
          'bad',
          { steps: [null, undefined, 'bad', { parts: [null, undefined, false, 'bad', ['A1', '7', 3]] }] },
        ],
      },
      null
    );
    expect(dirtyCard).toContain('3p');
    localXml.push({ label: 'dirty_array_card', xml: dirtyCard });

    validateXmlStrings(localXml);
  });

  test('hostile XML payloads in runnersMeta colors, counts, minutes, and hrefs escape cleanly across renderRunnerCutMapSVG & renderStationCutMatSVG', () => {
    const hostile = 'A & B <script>"\'</svg>';
    const hostileRunnersMeta = {
      A1: { color: hostile, name: hostile, mat: hostile },
      C5: { color: hostile, name: hostile, mat: hostile },
    };

    const cutSvg = renderRunnerCutMapSVG(
      {
        runner: 'A1',
        trays: [{ tray: hostile, parts: [['A1', hostile, 2]] }],
      },
      hostileRunnersMeta
    );
    expect(cutSvg).not.toContain('<script>');

    const matSvg = renderStationCutMatSVG(
      {
        id: hostile,
        title: hostile,
        estMinutes: hostile,
        runnerCutList: [
          {
            runner: 'A1',
            runnerName: hostile,
            source: 'box',
            totalCut: hostile,
            distinctCodes: hostile,
            isRetire: false,
            cuts: [{ step: '1-1' }],
          },
        ],
        stepSlots: [
          {
            step: '1-1',
            title: hostile,
            totalPcs: hostile,
            parts: [{ r: 'A1', num: hostile, qty: 2 }],
          },
        ],
      },
      hostileRunnersMeta
    );
    expect(matSvg).not.toContain('<script>');

    const asmSvg = render2DAssemblyDiagramSVG(
      { step: hostile, title: hostile, parts: [['A1', hostile, 2]] },
      hostileRunnersMeta,
      { decalMode: 'step' }
    );
    expect(asmSvg).not.toContain('<script>');

    const mdSvg = renderMasterDecalBlueprintSVG('DZ-08', hostileRunnersMeta);
    expect(mdSvg).not.toContain('<script>');

    const cardScanSvg = renderRunnerVisualCardSVG('A1', { runners: hostileRunnersMeta }, { runners_a: hostile });
    expect(cardScanSvg).not.toContain('<script>');

    const cardFbSvg = renderRunnerVisualCardSVG('A1', { runners: hostileRunnersMeta }, null);
    expect(cardFbSvg).not.toContain('<script>');

    const stripHtml = renderMicroStepsStripHTML(
      { step: '1-1', title: hostile, desc: hostile, parts: [['A1', hostile, 2]], microSteps: [{ title: hostile, desc: hostile, note: hostile, parts: [['A1', hostile, 2]] }] },
      hostileRunnersMeta
    );
    expect(stripHtml).not.toContain('<script>');

    const items = [
      { label: 'hostile_cutmap', xml: cutSvg },
      { label: 'hostile_station_cutmat', xml: matSvg },
      { label: 'hostile_asm_color', xml: asmSvg },
      { label: 'hostile_md_color', xml: mdSvg },
      { label: 'hostile_card_scan_href', xml: cardScanSvg },
      { label: 'hostile_card_fb_color', xml: cardFbSvg },
      { label: 'hostile_microsteps_html', xml: stripHtml, rootTag: 'div' },
    ];
    for (const item of items) {
      if (!item.rootTag) pushXML(item.label, item.xml);
    }
    validateXmlStrings(items);
  });

  test('renderRunnerVisualCardSVG clips full-sheet <image> via zero-ID inner <svg overflow="hidden">, keeps A8/F3 scan-crops 100% overlay-free, fits >=4-char fallback codes, and Master Decal footer strips avoid overlap', () => {
    const compactPack = {};
    for (const sheet of ['runners_a', 'runners_b', 'runners_c', 'runners_d', 'sec12_03b']) {
      compactPack[sheet] = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    }

    for (const [code, crop] of Object.entries(RUNNER_VISUAL_CROPS)) {
      const svg = renderRunnerVisualCardSVG(code, KIT, compactPack);
      expect(extractSvgIds(svg).length).toBe(0);
      expect(svg).toContain(
        `<svg x="${crop.x}" y="${crop.y}" width="${crop.w}" height="${crop.h}" viewBox="${crop.x} ${crop.y} ${crop.w} ${crop.h}" overflow="hidden" style="overflow:hidden">`
      );
      expect(svg).not.toContain('runner-crop-overlay');
      expect(svg).not.toContain('<text');
    }

    // Round 6 §3.4: A8 & F3 scan-crops must remain 100% unobstructed (zero overlay pills or text over image)
    const a8Svg = renderRunnerVisualCardSVG('A8', KIT, compactPack);
    expect(a8Svg).not.toContain('runner-crop-overlay');
    expect(a8Svg).not.toContain('KHUNG TAY 32p');
    expect(a8Svg).not.toContain('<text');
    const f3Svg = renderRunnerVisualCardSVG('F3', KIT, compactPack);
    expect(f3Svg).not.toContain('runner-crop-overlay');
    expect(f3Svg).not.toContain('THANH BAY 10p');
    expect(f3Svg).not.toContain('<text');

    // Procedural fallback >= 4-char code shifts header labelX dynamically (> 42) and widens corner plate (> 52)
    const extraFb = renderRunnerVisualCardSVG('EXTRA1', {}, null);
    expect(extraFb).toContain('data-runner-code="EXTRA1"');
    const labelTextMatch = extraFb.match(/<text x="(\d+)" y="19\.5" font-family="system-ui/);
    expect(labelTextMatch).not.toBeNull();
    expect(Number(labelTextMatch[1])).toBeGreaterThanOrEqual(65);
    pushXML('fallback_extra1', extraFb);

    const giantFb = renderRunnerVisualCardSVG('SUPER_LONG_RUNNER_CODE_999', {}, null);
    expect(giantFb).toContain('data-runner-code="SUPER_LONG_RUNNER_CODE_999"');
    expect(giantFb).toContain('SUPER_…');
    pushXML('fallback_giant_code', giantFb);

    // Master Decal Strip 1 & Strip 2 concise spacing across ALL + DZ-01..DZ-10
    for (const zId of ['ALL', ...MASTER_DECAL_ZONES.map((z) => z.id)]) {
      const mdSvg = renderMasterDecalBlueprintSVG(zId, KIT.runners);
      expect(mdSvg).toContain('TEM NƯỚC: ① Ngâm ấm 15s ▸ ② Mark Setter ▸ ③ Lăn tăm bông từ tâm ▸ ④ Mark Softer ôm gờ ▸ ⑤ Topcoat');
      if (zId === 'DZ-08') {
        expect(mdSvg).toContain('BƯỚC: 6-6, 6-8, 7-4, 7-5, 8-4');
      }
    }
  });

  test('safeQty, calloutPill, and part tuples/objects withstand Symbol(), Object.create(null), throwing toPrimitive, huge BigInt, and non-finite numbers across all 6 renderers', () => {
    const throwingToPrim = {
      [Symbol.toPrimitive]() {
        throw new Error('toPrimitive_boom');
      },
      toString() {
        throw new Error('toString_boom');
      },
      valueOf() {
        throw new Error('valueOf_boom');
      },
    };
    const throwingGetterPart = {};
    Object.defineProperty(throwingGetterPart, 'runner', {
      enumerable: true,
      get() {
        throw new Error('getter_boom');
      },
    });

    const hostileQtyValues = [
      Symbol('qty_sym'),
      Object.create(null),
      throwingToPrim,
      10n ** 500n,
      -10n,
      0n,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.MAX_VALUE,
      true,
      false,
    ];

    const localXml = [];
    hostileQtyValues.forEach((badQty, idx) => {
      const tupleParts = [
        ['A1', '7', badQty],
        ['G5', throwingToPrim, badQty],
        [Symbol('r_sym'), Object.create(null), badQty],
        { runner: 'A1', part: '8', qty: badQty },
        { r: 'A2', num: throwingToPrim, count: badQty, tray: Object.create(null) },
        { code: 'A1(9)', qty: badQty },
        throwingGetterPart,
      ];

      const asmSvg = render2DAssemblyDiagramSVG(
        { step: '1-1', title: throwingToPrim, parts: tupleParts },
        { A1: { color: throwingToPrim, name: throwingToPrim, mat: throwingToPrim } },
        { decalMode: 'step' }
      );
      const mdSvg = renderMasterDecalBlueprintSVG(throwingToPrim, {
        G5: { color: throwingToPrim, name: Symbol('n'), mat: Object.create(null) },
      });
      const cardSvg = renderRunnerVisualCardSVG(
        'A1',
        { sections: [{ steps: [{ parts: tupleParts }] }] },
        null
      );
      const cutSvg = renderRunnerCutMapSVG(
        {
          runner: 'A1',
          pickupNumber: throwingToPrim,
          wave: Symbol('w'),
          parts: tupleParts,
          trays: [{ tray: throwingToPrim, parts: tupleParts }],
        },
        { A1: { color: Object.create(null) } }
      );
      const matSvg = renderStationCutMatSVG(
        {
          id: 'ST-QTY',
          title: throwingToPrim,
          estMinutes: badQty,
          runnerCutList: [{ runner: 'A1', totalCut: badQty, distinctCodes: badQty, cuts: [{ step: '1-1' }] }],
          stepSlots: [{ step: '1-1', title: throwingToPrim, totalPcs: badQty, parts: tupleParts }],
        },
        { A1: { color: Symbol('c') } }
      );
      const stripHtml = renderMicroStepsStripHTML(
        {
          step: '1-1',
          title: throwingToPrim,
          parts: tupleParts,
          microSteps: [{ order: badQty, title: throwingToPrim, desc: 'Lắp A1⑦', parts: tupleParts }],
        },
        { A1: { color: throwingToPrim } }
      );

      for (const out of [asmSvg, mdSvg, cardSvg, cutSvg, matSvg, stripHtml]) {
        expect(out).not.toMatch(/\bNaN\b/);
        expect(out).not.toMatch(/Infinity/);
        expect(out).not.toContain('[object Object]');
      }

      localXml.push(
        { label: `qty_asm_${idx}`, xml: asmSvg },
        { label: `qty_md_${idx}`, xml: mdSvg },
        { label: `qty_card_${idx}`, xml: cardSvg },
        { label: `qty_cut_${idx}`, xml: cutSvg },
        { label: `qty_mat_${idx}`, xml: matSvg },
        { label: `qty_strip_${idx}`, xml: stripHtml, rootTag: 'div' }
      );
    });

    validateXmlStrings(localXml);
  });

  test('hostile mixed arrays, Object.create(null) colors, and non-finite station metrics emit zero [object Object], empty fill/stroke, NaN, or Infinity', () => {
    const hostileArr = [
      null,
      undefined,
      true,
      false,
      42,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      {},
      { bogus: 1 },
      Object.create(null),
      Symbol('s'),
      'bad',
      [],
      [null, undefined],
      [{}, Object.create(null), Symbol('s')],
    ];
    const hostileMeta = {
      A1: { color: Object.create(null), name: {}, mat: Symbol('m') },
      G5: { color: '   ', name: Number.NaN, mat: () => {} },
    };

    const asmSvg = render2DAssemblyDiagramSVG({ step: '1-1', parts: hostileArr }, hostileMeta, { decalMode: 'step' });
    const mdSvg = renderMasterDecalBlueprintSVG('DZ-01', hostileMeta);
    const cardSvg = renderRunnerVisualCardSVG(
      'A1',
      { runners: hostileMeta, sections: [{ steps: [{ parts: hostileArr }] }] },
      null
    );
    const cutSvg = renderRunnerCutMapSVG(
      { runner: 'A1', trays: hostileArr, stragglers: hostileArr, parts: hostileArr },
      hostileMeta
    );
    const matSvgEmptyParts = renderStationCutMatSVG(
      {
        estMinutes: Number.NaN,
        runnerCutList: [
          ...hostileArr,
          { runner: 'A1', runnerName: Object.create(null), totalCut: Number.POSITIVE_INFINITY, distinctCodes: Number.NaN },
        ],
        stepSlots: [
          ...hostileArr,
          { step: '1-1', title: {}, totalPcs: Number.NEGATIVE_INFINITY },
        ],
      },
      hostileMeta
    );
    const matSvgWithParts = renderStationCutMatSVG(
      {
        estMinutes: 'Infinity',
        runnerCutList: [
          { runner: 'A1', runnerName: {}, totalCut: 'NaN', distinctCodes: Object.create(null) },
        ],
        stepSlots: [
          { step: '1-1', title: Symbol('t'), totalPcs: Number.NEGATIVE_INFINITY, parts: [...hostileArr, ['A1', '7', 2]] },
        ],
      },
      hostileMeta
    );
    const stripHtml = renderMicroStepsStripHTML(
      { step: '1-1', parts: hostileArr, microSteps: hostileArr },
      hostileMeta
    );

    for (const out of [asmSvg, mdSvg, cardSvg, cutSvg, matSvgEmptyParts, matSvgWithParts, stripHtml]) {
      expect(out).not.toContain('[object Object]');
      expect(out).not.toMatch(/\bNaN\b/);
      expect(out).not.toMatch(/Infinity/);
      expect(out).not.toContain('fill=""');
      expect(out).not.toContain('stroke=""');
      expect(out).not.toMatch(/fill="\s+"/);
      expect(out).not.toMatch(/stroke="\s+"/);
    }

    expect(matSvgEmptyParts).toContain('0p');
    expect(matSvgEmptyParts).toContain('0 mã');
    expect(matSvgEmptyParts).toContain('~12 PHÚT');

    validateXmlStrings([
      { label: 'defect2_asm', xml: asmSvg },
      { label: 'defect2_md', xml: mdSvg },
      { label: 'defect2_card', xml: cardSvg },
      { label: 'defect2_cut', xml: cutSvg },
      { label: 'defect2_mat_empty', xml: matSvgEmptyParts },
      { label: 'defect2_mat_parts', xml: matSvgWithParts },
      { label: 'defect2_strip', xml: stripHtml, rootTag: 'div' },
    ]);
  });

  test('illegal XML 1.0 control characters, noncharacters, and lone UTF-16 surrogates are stripped while preserving whitespace, Vietnamese, circled digits, and emojis', () => {
    let illegalControls = '';
    for (let c = 0; c <= 0x1f; c++) {
      if (c !== 0x09 && c !== 0x0a && c !== 0x0d) {
        illegalControls += String.fromCharCode(c);
      }
    }
    illegalControls += '\x7f\ufffe\uffff';
    const loneSurrogates = 'LoneHigh\uD800Mid\uDBFFLoneLow\uDC00End\uDFFF';
    const preservedValid = 'Tiếng Việt ⓪①⑦㉖㊿ 🦾🚀\tTab\nLine\rCR';
    const payload = `${illegalControls}${loneSurrogates} ${preservedValid}`;

    const meta = { A1: { color: `#f1f5f9${illegalControls}`, name: payload, mat: payload } };
    const asmSvg = render2DAssemblyDiagramSVG(
      { step: `1-1${illegalControls}`, title: payload, parts: [['A1', `7${illegalControls}`, 2]] },
      meta,
      { decalMode: 'step' }
    );
    const mdSvg = renderMasterDecalBlueprintSVG(`DZ-01${illegalControls}`, { G5: { color: '#10b981', name: payload } });
    const cardScanSvg = renderRunnerVisualCardSVG(
      `A1${illegalControls}`,
      { runners: meta },
      { runners_a: `data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=${illegalControls}` }
    );
    const cardControlOnlyHrefSvg = renderRunnerVisualCardSVG('A1', { runners: meta }, { runners_a: illegalControls });
    expect(cardControlOnlyHrefSvg).toContain('is-procedural-fallback');

    const cutSvg = renderRunnerCutMapSVG(
      { runner: 'A1', trays: [{ tray: payload, parts: [['A1', payload, 2]] }] },
      meta
    );
    const matSvg = renderStationCutMatSVG(
      {
        id: `ST-XML${illegalControls}`,
        title: payload,
        estMinutes: `15${illegalControls}`,
        runnerCutList: [{ runner: 'A1', runnerName: payload, totalCut: 2, distinctCodes: 1 }],
        stepSlots: [{ step: '1-1', title: payload, totalPcs: 2, parts: [['A1', '7', 2]] }],
      },
      meta
    );
    const stripHtml = renderMicroStepsStripHTML(
      {
        step: '1-1',
        title: payload,
        microSteps: [{ title: payload, desc: payload, note: payload, parts: [['A1', '7', 1]] }],
      },
      meta
    );

    const emojiBoundaryCard = renderRunnerVisualCardSVG('ABCD🦾🚀XYZ', {}, null);
    expect(emojiBoundaryCard).toContain('ABCD🦾…');
    expect(emojiBoundaryCard).not.toContain('\uFFFD');
    const emojiCutBeforePairCard = renderRunnerVisualCardSVG('ABCDEF🦾🚀XYZ', {}, null);
    expect(emojiCutBeforePairCard).toContain('ABCDEF…');
    expect(emojiCutBeforePairCard).not.toContain('\uFFFD');

    expect(asmSvg).toContain('Tiếng Việt ⓪①⑦㉖㊿ 🦾🚀');
    expect(stripHtml).toContain('Tiếng Việt ⓪①⑦㉖㊿ 🦾🚀\tTab\nLine\rCR');

    const xmlItems = [
      { label: 'xml10_asm', xml: asmSvg },
      { label: 'xml10_md', xml: mdSvg },
      { label: 'xml10_card_scan', xml: cardScanSvg },
      { label: 'xml10_card_ctrl_fallback', xml: cardControlOnlyHrefSvg },
      { label: 'xml10_card_emoji_boundary', xml: emojiBoundaryCard },
      { label: 'xml10_cut', xml: cutSvg },
      { label: 'xml10_mat', xml: matSvg },
      { label: 'xml10_strip', xml: stripHtml, rootTag: 'div' },
    ];
    for (const item of xmlItems) {
      if (!item.rootTag) pushXML(item.label, item.xml);
    }
    validateXmlStrings(xmlItems);
  });

  test('full-project canonical multi-SVG mount (459+ simultaneous SVGs across all 5 SVG renderers) has zero <defs> ID collisions and 100% valid internal url(#...) references', () => {
    const compactPack = {};
    for (const sheet of ['runners_a', 'runners_b', 'runners_c', 'runners_d', 'sec12_03b']) {
      compactPack[sheet] = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    }

    const mountedSvgs = [];

    // 1. 288 Assembly Diagram SVGs (96 steps x 3 modes)
    for (const st of ALL_STEPS) {
      for (const mode of ['step', 'none', 'batch_end']) {
        mountedSvgs.push({
          label: `mount_asm_${mode}_${st.step}`,
          svg: render2DAssemblyDiagramSVG(st, KIT.runners, { decalMode: mode }),
        });
      }
    }

    // 2. 11 Master Decal Blueprint SVGs (DZ-01..DZ-10 + ALL)
    for (const zId of ['ALL', ...MASTER_DECAL_ZONES.map((z) => z.id)]) {
      mountedSvgs.push({
        label: `mount_mdz_${zId}`,
        svg: renderMasterDecalBlueprintSVG(zId, KIT.runners),
      });
    }

    // 3. 80 Runner Visual Card SVGs (40 scan-crop + 40 procedural fallback)
    for (const code of Object.keys(RUNNER_VISUAL_CROPS)) {
      mountedSvgs.push({
        label: `mount_card_scan_${code}`,
        svg: renderRunnerVisualCardSVG(code, KIT, compactPack),
      });
      mountedSvgs.push({
        label: `mount_card_fb_${code}`,
        svg: renderRunnerVisualCardSVG(code, KIT, null),
      });
    }

    // 4. All 59 canonical KIT.newBook.chapters runnerPickups (including Pickup #32 WAVE-2 G4 vs Pickup #48 WAVE-3 G4)
    const canonicalPickups = KIT.newBook.chapters.flatMap((ch) => ch.runnerPickups || []);
    expect(canonicalPickups.length).toBe(59);
    const pk32Ids = extractSvgIds(renderRunnerCutMapSVG(canonicalPickups[31], KIT.runners));
    const pk48Ids = extractSvgIds(renderRunnerCutMapSVG(canonicalPickups[47], KIT.runners));
    expect(pk32Ids.length).toBeGreaterThan(0);
    expect(pk32Ids.filter((id) => pk48Ids.includes(id))).toEqual([]);

    canonicalPickups.forEach((pk, idx) => {
      const svg = renderRunnerCutMapSVG(pk, KIT.runners);
      mountedSvgs.push({ label: `mount_pickup_${idx + 1}_${pk.runner}`, svg });
      pushXML(`canonical_pickup_${idx + 1}`, svg);
    });

    // 5. All 21 canonical KIT.stationWorkflow.stations + anonymous distinct stations
    const canonicalStations = KIT.stationWorkflow.stations || [];
    expect(canonicalStations.length).toBe(21);
    canonicalStations.forEach((st, idx) => {
      const svg = renderStationCutMatSVG(st, KIT.runners);
      mountedSvgs.push({ label: `mount_station_${idx + 1}_${st.id}`, svg });
      pushXML(`canonical_station_${idx + 1}`, svg);
    });
    mountedSvgs.push(
      { label: 'mount_anon_st_a1', svg: renderStationCutMatSVG({ runnerCutList: [{ runner: 'A1' }] }, KIT.runners) },
      { label: 'mount_anon_st_b1', svg: renderStationCutMatSVG({ runnerCutList: [{ runner: 'B1' }] }, KIT.runners) }
    );

    expect(mountedSvgs.length).toBe(461);

    const globalIds = new Map();
    const collisions = [];
    for (const { label, svg } of mountedSvgs) {
      const localIds = new Set(extractSvgIds(svg));
      for (const id of localIds) {
        if (globalIds.has(id)) {
          collisions.push(`${id} (${globalIds.get(id)} vs ${label})`);
        } else {
          globalIds.set(id, label);
        }
      }
      // Every url(#...) reference inside this SVG must resolve to a local <defs> id in the same SVG
      const refs = [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
      for (const refId of refs) {
        expect(localIds.has(refId)).toBe(true);
      }
    }

    expect(collisions).toEqual([]);
    expect(globalIds.size).toBeGreaterThan(3900);
  });

  test('getter-throwing tuples (tup[0..2]), getter-throwing metric/meta/container objects, hostile Proxy traps, revoked Proxy.revocable, and sparse arrays never throw across all 6 renderers', () => {
    const tup0Throw = [];
    Object.defineProperty(tup0Throw, '0', { get() { throw new Error('tuple_runner_boom'); } });
    tup0Throw[1] = '7';
    tup0Throw[2] = 2;

    const tup1Throw = ['A1'];
    Object.defineProperty(tup1Throw, '1', { get() { throw new Error('tuple_part_boom'); } });
    tup1Throw[2] = 2;

    const tup2Throw = ['A1', '7'];
    Object.defineProperty(tup2Throw, '2', { get() { throw new Error('tuple_qty_boom'); } });

    const tupAllThrow = [];
    for (const idx of ['0', '1', '2']) {
      Object.defineProperty(tupAllThrow, idx, { get() { throw new Error(`tuple_${idx}_boom`); } });
    }

    // Stateful getter: returns valid string on 1st read (isValidPartInput) and throws on 2nd read (normalizePart)
    function makeSecondReadBomb() {
      let reads = 0;
      const obj = {};
      Object.defineProperty(obj, 'runner', {
        enumerable: true,
        get() {
          reads += 1;
          if (reads > 1) throw new Error('second_read_runner_boom');
          return 'A1';
        },
      });
      Object.defineProperty(obj, 'part', {
        enumerable: true,
        get() {
          if (reads > 1) throw new Error('second_read_part_boom');
          return '7';
        },
      });
      return obj;
    }

    function makeThrowingObj(keys, extra = {}) {
      const obj = { ...extra };
      for (const k of keys) {
        Object.defineProperty(obj, k, {
          enumerable: true,
          get() {
            throw new Error(`getter_${k}_boom`);
          },
        });
      }
      return obj;
    }

    const allTraps = {
      get() { throw new Error('proxy_get_boom'); },
      has() { throw new Error('proxy_has_boom'); },
      ownKeys() { throw new Error('proxy_ownKeys_boom'); },
      getOwnPropertyDescriptor() { throw new Error('proxy_desc_boom'); },
      getPrototypeOf() { throw new Error('proxy_proto_boom'); },
    };
    const hostileObjProxy = new Proxy({}, allTraps);
    const hostileArrProxy = new Proxy(['A1', '7', 2], allTraps);

    const revObj = Proxy.revocable({}, {});
    revObj.revoke();
    const revokedObj = revObj.proxy;

    const revArr = Proxy.revocable(['A1', '7', 2], {});
    revArr.revoke();
    const revokedArr = revArr.proxy;

    const localXml = [];
    function recordChecked(label, out, rootTag = 'svg') {
      expect(typeof out).toBe('string');
      expect(out.length).toBeGreaterThan(20);
      expect(out).not.toContain('[object Object]');
      expect(out).not.toMatch(/\bNaN\b/);
      expect(out).not.toMatch(/Infinity/);
      if (rootTag === 'svg') {
        expect(out.startsWith('<svg')).toBe(true);
        pushXML(label, out);
      } else {
        expect(out).toContain('class="ms-strip"');
      }
      localXml.push({ label, xml: out, rootTag });
    }

    // 1. Top-level argument slots across all 6 renderers
    for (const [tag, val] of [
      ['hostile_obj_proxy', hostileObjProxy],
      ['hostile_arr_proxy', hostileArrProxy],
      ['revoked_obj_proxy', revokedObj],
      ['revoked_arr_proxy', revokedArr],
    ]) {
      recordChecked(`top_asm_${tag}`, render2DAssemblyDiagramSVG(val, val, val));
      recordChecked(`top_md_${tag}`, renderMasterDecalBlueprintSVG(val, val));
      recordChecked(`top_card_${tag}`, renderRunnerVisualCardSVG(val, val, val));
      recordChecked(`top_cut_${tag}`, renderRunnerCutMapSVG(val, val));
      recordChecked(`top_mat_${tag}`, renderStationCutMatSVG(val, val));
      recordChecked(`top_strip_${tag}`, renderMicroStepsStripHTML(val, val), 'div');
    }

    // 2. Nested getter-throwing tuples, objects, containers, metadata, and sparse arrays across all 6 renderers
    const partBombs = [
      tup0Throw,
      tup1Throw,
      tup2Throw,
      tupAllThrow,
      hostileObjProxy,
      hostileArrProxy,
      revokedObj,
      revokedArr,
      makeSecondReadBomb(),
      makeThrowingObj(['runner', 'r', 'part', 'num', 'p', 'id', 'qty', 'count', 'q', 'tray', 'code', 'label']),
      ['A1', '7', 2],
    ];

    const metaBombs = {
      get A1() { throw new Error('meta_A1_boom'); },
      A2: makeThrowingObj(['color', 'name', 'mat']),
      G5: hostileObjProxy,
      C3: revokedObj,
    };

    recordChecked(
      'nested_asm_bombs',
      render2DAssemblyDiagramSVG(
        makeThrowingObj(['step', 'title', 'diagramKind', 'zone', 'lr_warning'], { parts: partBombs }),
        metaBombs,
        makeThrowingObj(['decalMode', 'showDecals'])
      )
    );

    recordChecked('nested_md_bombs', renderMasterDecalBlueprintSVG('DZ-01', metaBombs));

    recordChecked(
      'nested_card_bombs',
      renderRunnerVisualCardSVG(
        'A1',
        {
          runners: metaBombs,
          sections: [
            hostileObjProxy,
            revokedObj,
            revokedArr,
            makeThrowingObj(['steps']),
            { steps: [hostileObjProxy, revokedObj, makeThrowingObj(['parts']), { parts: partBombs }] },
          ],
        },
        makeThrowingObj(['runners_a', 'runners_b', 'runners_c', 'runners_d', 'sec12_03b'])
      )
    );

    recordChecked(
      'nested_cut_trays_bombs',
      renderRunnerCutMapSVG(
        makeThrowingObj(
          ['runner', 'code', 'id', 'isFinalPickup', 'retired', 'retire', 'final', 'pickupNumber', 'wave', 'chapter', 'section', 'unlockedStepsNow', 'tray', 'dest'],
          {
            trays: [
              hostileObjProxy,
              hostileArrProxy,
              revokedObj,
              revokedArr,
              partBombs,
              makeThrowingObj(['tray', 'name', 'label', 'dest', 'parts', 'cuts']),
              { tray: 'Khay 1', parts: partBombs },
            ],
            stragglers: [
              hostileObjProxy,
              revokedObj,
              makeThrowingObj(['parts']),
              { parts: partBombs },
            ],
          }
        ),
        metaBombs
      )
    );

    recordChecked(
      'nested_cut_bytray_bombs',
      renderRunnerCutMapSVG(
        {
          runner: 'A1',
          byTray: {
            get ['Khay Throw']() { throw new Error('byTray_boom'); },
            ['Khay HostileArr']: hostileArrProxy,
            ['Khay Revoked']: revokedArr,
            ['Khay Valid']: partBombs,
          },
        },
        metaBombs
      )
    );
    recordChecked('nested_cut_bytray_proxy', renderRunnerCutMapSVG({ runner: 'A1', byTray: hostileObjProxy }, hostileObjProxy));

    recordChecked(
      'nested_mat_bombs',
      renderStationCutMatSVG(
        makeThrowingObj(['id', 'title', 'estMinutes'], {
          runnerCutList: [
            hostileObjProxy,
            revokedObj,
            revokedArr,
            makeThrowingObj(['runner', 'runnerName', 'source', 'totalCut', 'distinctCodes', 'isRetire', 'cuts']),
            {
              runner: 'A1',
              get totalCut() { throw new Error('totalCut_boom'); },
              get distinctCodes() { throw new Error('distinctCodes_boom'); },
              cuts: [hostileObjProxy, revokedObj, makeThrowingObj(['step']), { step: '1-1' }],
            },
          ],
          stepSlots: [
            hostileObjProxy,
            revokedObj,
            revokedArr,
            makeThrowingObj(['step', 'title', 'lr_warning', 'totalPcs', 'parts']),
            {
              step: '1-1',
              get totalPcs() { throw new Error('totalPcs_boom'); },
              parts: partBombs,
            },
          ],
        }),
        metaBombs
      )
    );

    recordChecked(
      'nested_strip_bombs',
      renderMicroStepsStripHTML(
        {
          parts: partBombs,
          microSteps: [
            hostileObjProxy,
            revokedObj,
            revokedArr,
            makeThrowingObj(['order', 'num', 'step', 'title', 'label', 'desc', 'text', 'action', 'instruction', 'note', 'warn', 'warning', 'parts']),
            {
              title: 'Bước A1⑦',
              get order() { throw new Error('order_boom'); },
              get note() { throw new Error('note_boom'); },
              parts: partBombs,
            },
          ],
        },
        metaBombs
      ),
      'div'
    );

    // Sparse array with valid high-index element + throwing high-index getter
    const sparseParts = new Array(1_000_000);
    sparseParts[400_000] = ['A1', '7', 3];
    Object.defineProperty(sparseParts, '800000', { get() { throw new Error('sparse_boom'); } });
    const sparseSvg = render2DAssemblyDiagramSVG({ step: '1-1', parts: sparseParts }, {}, { decalMode: 'none' });
    expect(sparseSvg).toContain('×3');
    recordChecked('sparse_high_index_getter', sparseSvg);

    validateXmlStrings(localXml);
  });

  test('procedural fallback headers budget astral emojis, wide W/M/w runs, ZWJ sequences, and fullwidth CJK labels & codes without overlap or corner-plate overflow', () => {
    const wideCases = [
      {
        label: 'emj4_astral_repeat',
        code: 'EMJ4',
        kit: {
          runners: { EMJ4: { color: '#1e293b', name: '🦾🚀'.repeat(14) } },
          sections: [{ steps: [{ parts: Array.from({ length: 14 }, (_, i) => ['EMJ4', String(i + 1), 2]) }] }],
        },
      },
      {
        label: 'abcd_mixed_emoji',
        code: 'ABCD',
        kit: {
          runners: { ABCD: { color: '#1e293b', name: '🦾🚀🔧⚙🔩🧪🎯🛸🔥💎⚡🛡️🔩🔧🚀🦾' } },
          sections: [{ steps: [{ parts: Array.from({ length: 16 }, (_, i) => ['ABCD', String(i + 1), 2]) }] }],
        },
      },
      {
        label: 'abcd_wide_W',
        code: 'ABCD',
        kit: {
          runners: { ABCD: { color: '#1e293b', name: 'W'.repeat(28) } },
          sections: [{ steps: [{ parts: Array.from({ length: 16 }, (_, i) => ['ABCD', String(i + 1), 2]) }] }],
        },
      },
      {
        label: 'gk01_cjk_label',
        code: 'GK01',
        kit: {
          runners: { GK01: { color: '#1e293b', name: '機動戦士ガンダム逆襲のシャアニューガンダムフィンファンネル' } },
          sections: [{ steps: [{ parts: Array.from({ length: 14 }, (_, i) => ['GK01', String(i + 1), 2]) }] }],
        },
      },
      {
        label: 'cjk_fullwidth_code',
        code: '機動戦士ガンダム',
        kit: {
          runners: { '機動戦士ガンダム': { color: '#1e293b', name: 'ニューガンダム装甲' } },
          sections: [{ steps: [{ parts: Array.from({ length: 16 }, (_, i) => ['機動戦士ガンダム', String(i + 1), 2]) }] }],
        },
      },
      {
        label: 'astral_emoji_code',
        code: '🦾🚀🔧⚙🔩🧪🎯🛸',
        kit: {
          runners: { '🦾🚀🔧⚙🔩🧪🎯🛸': { color: '#1e293b', name: '🔥💎⚡🛡️'.repeat(10) } },
          sections: [{ steps: [{ parts: Array.from({ length: 16 }, (_, i) => ['🦾🚀🔧⚙🔩🧪🎯🛸', String(i + 1), 2]) }] }],
        },
      },
      {
        label: 'wide_W_code',
        code: 'WWWWWWWWWW',
        kit: {
          runners: { WWWWWWWWWW: { color: '#1e293b', name: 'M'.repeat(28) } },
          sections: [{ steps: [{ parts: Array.from({ length: 16 }, (_, i) => ['WWWWWWWWWW', String(i + 1), 2]) }] }],
        },
      },
      {
        label: 'zwj_emoji_label',
        code: 'ZWJ99',
        kit: {
          runners: { ZWJ99: { color: '#1e293b', name: '👨‍🔧👩‍🚀'.repeat(12) } },
          sections: [{ steps: [{ parts: Array.from({ length: 15 }, (_, i) => ['ZWJ99', String(i + 1), 3]) }] }],
        },
      },
    ];

    const localXml = [];
    for (const tc of wideCases) {
      const svg = renderRunnerVisualCardSVG(tc.code, tc.kit, null);
      expect(svg).toContain(`data-runner-code="${tc.code}"`);
      expect(svg).not.toContain('\uFFFD');
      expect(svg).not.toContain('\u200D…');

      const headerMatches = [...svg.matchAll(/<text x="([\d.]+)" y="19\.5"[^>]*>([^<]+)<\/text>/g)];
      expect(headerMatches.length).toBe(3);
      const labelX = Number(headerMatches[1][1]);
      const fittedLabel = headerMatches[1][2];
      const rightCount = headerMatches[2][2];

      expect(labelX).toBeGreaterThanOrEqual(46);
      expect(fittedLabel.endsWith('…')).toBe(true);
      // Astral emojis / wide W / CJK labels must be conservatively truncated well below 14 code points
      expect(Array.from(fittedLabel).length).toBeLessThanOrEqual(12);
      expect(rightCount).toMatch(/^\d+p/);

      // Corner plate polygon and centered text must stay strictly within sprue frame [14, 194]
      const pathMatch = svg.match(/<path d="M 14 36 L ([\d.]+) 36 L ([\d.]+) 53 L 14 53 Z"/);
      expect(pathMatch).not.toBeNull();
      const plateRightTop = Number(pathMatch[1]);
      const plateRightBot = Number(pathMatch[2]);
      expect(plateRightTop).toBeGreaterThanOrEqual(66);
      expect(plateRightTop).toBeLessThanOrEqual(194);

      const plateTextMatch = svg.match(/<text x="([\d.]+)" y="47\.8" text-anchor="middle"/);
      expect(plateTextMatch).not.toBeNull();
      const plateTextX = Number(plateTextMatch[1]);
      expect(plateTextX).toBeCloseTo((14 + plateRightBot) / 2, 1);

      localXml.push({ label: `wide_fb_${tc.label}`, xml: svg });
      pushXML(`wide_fb_${tc.label}`, svg);
    }

    // Fullwidth CJK and astral-emoji codes must widen corner plate (> 52) and shift labelX (>= 80)
    const cjkSvg = localXml.find((x) => x.label === 'wide_fb_cjk_fullwidth_code').xml;
    const cjkLabelX = Number(cjkSvg.match(/<text x="([\d.]+)" y="19\.5" font-family="system-ui/)[1]);
    const cjkPlateRight = Number(cjkSvg.match(/<path d="M 14 36 L ([\d.]+) 36/)[1]);
    expect(cjkLabelX).toBeGreaterThanOrEqual(84);
    expect(cjkPlateRight).toBeGreaterThan(14 + 52);

    validateXmlStrings(localXml);
  });
});

describe('M1 • Strict XML Well-Formedness Across Entire SVG Matrix (~420 SVGs + Hostile Characters)', () => {
  test('every generated SVG parses cleanly with Python xml.etree.ElementTree.fromstring with zero syntax or namespace errors', () => {
    const hostileTitle = 'Thử nghiệm XML & Ký tự <Đặc Biệt> "Nháy Kép" \'Nháy Đơn\'';
    pushXML(
      'hostile_asm',
      render2DAssemblyDiagramSVG(
        { step: '2-9', title: hostileTitle, parts: [['A2', '15', 1]], lr_warning: true },
        { A2: { color: '#1e293b', name: hostileTitle, mat: 'navy' } },
        { decalMode: 'step' }
      )
    );
    pushXML(
      'hostile_runner_card',
      renderRunnerVisualCardSVG('A1', { runners: { A1: { color: '#f1f5f9', name: hostileTitle } } }, null)
    );
    pushXML(
      'hostile_master_decal',
      renderMasterDecalBlueprintSVG('DZ-08', { C5: { color: '#586374', name: hostileTitle } })
    );

    expect(xmlBatch.length).toBeGreaterThan(400);

    const pyValidator = `
import json, sys, xml.etree.ElementTree as ET
items = json.loads(sys.stdin.read())
errors = []
for item in items:
    try:
        root = ET.fromstring(item["svg"])
        if not root.tag.endswith("svg"):
            errors.append(f"{item['label']}: root tag is {root.tag}")
    except Exception as exc:
        errors.append(f"{item['label']}: {exc}")
if errors:
    print("\\n".join(errors[:20]), file=sys.stderr)
    sys.exit(1)
print(json.dumps({"validated": len(items)}))
`;
    const proc = Bun.spawnSync(['python3', '-c', pyValidator], {
      stdin: Buffer.from(JSON.stringify(xmlBatch), 'utf8'),
    });
    if (proc.exitCode !== 0) {
      throw new Error(`XML validation failed:\n${proc.stderr.toString('utf8')}`);
    }
    const res = JSON.parse(proc.stdout.toString('utf8'));
    expect(res.validated).toBe(xmlBatch.length);
  });
});

describe('M1 • Deliverable F4: server.js GET /api/health, Standalone Startup & .gcloudignore Hygiene', () => {
  test('GET /api/health returns 200 JSON {"ok":true,"service":"rx93-3d-studio"} before SPA catch-all, while /healthz and SPA routes work', async () => {
    const srv = await new Promise((resolve, reject) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
      s.on('error', reject);
    });

    try {
      const port = srv.address().port;
      const baseUrl = `http://127.0.0.1:${port}`;

      const apiRes = await fetch(`${baseUrl}/api/health`);
      expect(apiRes.status).toBe(200);
      expect(apiRes.headers.get('content-type') || '').toContain('application/json');
      expect(await apiRes.json()).toEqual({ ok: true, service: 'rx93-3d-studio' });

      const hzRes = await fetch(`${baseUrl}/healthz`);
      expect(hzRes.status).toBe(200);
      expect(hzRes.headers.get('content-type') || '').toContain('application/json');
      expect(await hzRes.json()).toEqual({ ok: true });

      const spaRes = await fetch(`${baseUrl}/spa-fallback-check`);
      expect(spaRes.status).toBe(200);
      expect(spaRes.headers.get('content-type') || '').toContain('text/html');
    } finally {
      await new Promise((resolve) => srv.close(resolve));
    }
  });

  test('standalone CLI execution (PORT=0 node server.js) boots cleanly via require.main === module', async () => {
    const child = spawn('node', [path.join(ROOT_DIR, 'server.js')], {
      cwd: ROOT_DIR,
      env: { ...process.env, PORT: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    try {
      const line = await new Promise((resolve, reject) => {
        let out = '';
        let err = '';
        const timer = setTimeout(() => reject(new Error(`Timeout waiting for server.js stdout (stderr=${err})`)), 4000);
        child.stdout.on('data', (chunk) => {
          out += chunk.toString('utf8');
          if (out.includes('RX-93 3D Assembly Studio running')) {
            clearTimeout(timer);
            resolve(out.trim());
          }
        });
        child.stderr.on('data', (chunk) => {
          err += chunk.toString('utf8');
        });
        child.on('exit', (code) => {
          clearTimeout(timer);
          reject(new Error(`server.js exited prematurely with code ${code}: ${err}`));
        });
      });

      expect(line).toContain('RX-93 3D Assembly Studio running at http://localhost:0');
    } finally {
      child.kill('SIGTERM');
      await new Promise((resolve) => child.once('close', resolve));
    }
  });

  test('.gcloudignore excludes non-runtime workspace & agent artifacts while keeping pre-existing rules', () => {
    const raw = readFileSync(path.join(ROOT_DIR, '.gcloudignore'), 'utf8');
    const lines = new Set(
      raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith('#'))
    );

    const requiredEntries = [
      '.git/',
      '/.gemini/',
      '/VID_20261226_211506.mp4',
      '/.config/',
      '/.agents/',
      '/tests/',
      '/upload/',
      '/PROJECT.md',
      '/TEST_INFRA.md',
      '/TEST_READY.md',
    ];

    for (const entry of requiredEntries) {
      expect(lines.has(entry)).toBe(true);
    }
  });
});
