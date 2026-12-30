/**
 * R6-M3 Unit Test Suite: Multi-Kit 2D Technical SVG Engine, Dual-Theme `--bp-*` Sync,
 * Clean Zero-Overlay Runner Cards, Generic Multi-Kit Blueprints & Security Hardening.
 */
import { describe, test, expect } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  renderRunnerCutMapSVG,
  render2DAssemblyDiagramSVG,
  renderMicroStepsStripHTML,
  renderStationCutMatSVG,
  MASTER_DECAL_ZONES,
  renderMasterDecalBlueprintSVG,
  RUNNER_VISUAL_CROPS,
  renderRunnerVisualCardSVG,
} from '../../src/manual2d.js';
import { buildManualUrlMap } from '../../src/kitLoader.js';

const ROOT_DIR = path.resolve(import.meta.dir, '../..');
const KITS_DIR = path.join(ROOT_DIR, 'public/kits');
const MANUAL2D_PATH = path.join(ROOT_DIR, 'src/manual2d.js');
const MANUAL_PACK_PATH = path.join(ROOT_DIR, 'src/manualPack.json');

const INDEX_DATA = JSON.parse(fs.readFileSync(path.join(KITS_DIR, 'index.json'), 'utf8'));
const KITS = Object.fromEntries(
  INDEX_DATA.kits.map((entry) => [
    entry.id,
    JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'public', entry.dataPath), 'utf8')),
  ])
);
const NON_RX93_KIT_IDS = INDEX_DATA.kits.map((k) => k.id).filter((id) => id !== 'rx93-nu-verka');
const MANUAL_PACK = JSON.parse(fs.readFileSync(MANUAL_PACK_PATH, 'utf8'));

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

const FORBIDDEN_LIGHT_CHROME_HEX = [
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

const RX93_BLEED_TOKENS = [
  'RX-93',
  'LOND BELL',
  'AMURO',
  'FIN FUNNEL',
  'PE A47',
  '#181',
  'FORTUNE MEOW',
  'ν GUNDAM',
  'NU GUNDAM',
  'VER.CMM',
  'NEW HYPER BAZOOKA',
  'MIDNIGHT NAVY',
  'BELL-BOTTOM',
  'PSYCHO-FRAME',
  'BANDAI 2D BLUEPRINT',
  'A9⑮⑯',
  'G1㉖',
  'C3⑧',
  'G5⑥',
  'TỜ #1–181',
];

const xmlBatch = [];
let realStepXmlCount = 0;
let realCardXmlCount = 0;
let realMasterDecalXmlCount = 0;
function pushXml(label, xml, rootTag = 'svg') {
  xmlBatch.push({ label, xml, rootTag });
}

function parseSvgBoxesForOverlap(svg, showFooterPills) {
  const decalCallouts = [];
  const sceneObstacles = [];
  const txStack = [[0, 0, false, false]];
  const tagRe = /<(\/?)(g|rect)\b([^>]*)>/gi;
  let m;
  while ((m = tagRe.exec(svg)) !== null) {
    const isClose = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';
    const selfClose = attrs.trimEnd().endsWith('/');
    if (tag === 'g') {
      if (isClose) {
        if (txStack.length > 1) txStack.pop();
      } else if (!selfClose) {
        const [px, py, pCallout, pDecal] = txStack[txStack.length - 1];
        const tm = attrs.match(/\btransform="translate\([ \t]*([+-]?\d+(?:\.\d+)?)(?:[ \t,]+([+-]?\d+(?:\.\d+)?))?[ \t]*\)/);
        const dx = tm ? Number(tm[1]) || 0 : 0;
        const dy = (tm && tm[2] !== undefined) ? Number(tm[2]) || 0 : 0;
        const cls = (attrs.match(/\bclass="([^"]*)"/) || [])[1] || '';
        txStack.push([
          px + dx,
          py + dy,
          pCallout || /\bbp-callout\b/.test(cls),
          pDecal || /\bsvg-decal-callout\b/.test(cls),
        ]);
      }
      continue;
    }
    if (tag === 'rect' && !isClose) {
      const [ox, oy, inCallout, inDecal] = txStack[txStack.length - 1];
      const x = Number((attrs.match(/\bx="([^"]+)"/) || [])[1]);
      const y = Number((attrs.match(/\by="([^"]+)"/) || [])[1]);
      const w = Number((attrs.match(/\bwidth="([^"]+)"/) || [])[1]);
      const h = Number((attrs.match(/\bheight="([^"]+)"/) || [])[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
        continue;
      }
      const box = { x: x + ox, y: y + oy, x2: x + ox + w, y2: y + oy + h, w, h };
      if (inDecal) {
        decalCallouts.push(box);
        continue;
      }
      // Skip outer canvas/grid/header/footer wrapper rects (y < 36 or width > 650)
      if (box.y < 36 || box.w > 650) continue;
      const fill = (attrs.match(/\bfill="([^"]*)"/) || [])[1] || '';
      const isUiBox = inCallout
        || fill.includes('var(--bp-surface')
        || fill.includes('var(--bp-accent')
        || fill.includes('var(--bp-amber')
        || fill.includes('var(--bp-ink');
      if (isUiBox) {
        sceneObstacles.push(box);
      }
    }
  }
  const yBotCross = showFooterPills ? 228 : 260;
  sceneObstacles.push(
    { x: 7, y: 35, x2: 13, y2: 41, w: 6, h: 6 },
    { x: 667, y: 35, x2: 673, y2: 41, w: 6, h: 6 },
    { x: 7, y: yBotCross - 3, x2: 13, y2: yBotCross + 3, w: 6, h: 6 },
    { x: 667, y: yBotCross - 3, x2: 673, y2: yBotCross + 3, w: 6, h: 6 }
  );
  if (showFooterPills) {
    sceneObstacles.push({ x: 4, y: 234, x2: 676, y2: 266, w: 672, h: 32 });
  }
  // Pick the outer decal badge rect (widest rect inside .svg-decal-callout)
  const decalOuter = decalCallouts.length
    ? decalCallouts.reduce((best, b) => (b.w > best.w ? b : best), decalCallouts[0])
    : null;
  return { decalOuter, sceneObstacles };
}

function extractBpVars(svg) {
  return Array.from(svg.matchAll(/var\((--bp-[a-z0-9_-]+)/g)).map((m) => m[1]);
}

function extractSvgIds(svg) {
  return Array.from(svg.matchAll(/\bid="([^"]+)"/g)).map((m) => m[1]);
}

function countDecalCallouts(svg) {
  return (svg.match(/class="[^"]*\bsvg-decal-callout\b[^"]*"/g) || []).length;
}

function stripDefs(svg) {
  return svg.replace(/<defs>[\s\S]*?<\/defs>/g, '');
}

function getAllSteps(kit) {
  return (kit.sections || []).flatMap((sec) => sec.steps || []);
}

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

// ============================================================================
// 1. CANONICAL 12 --bp-* THEME SYNC & INDUSTRIAL GEOMETRY
// ============================================================================

describe('R6-M3 • Group 1: Canonical 12 --bp-* Dual-Theme Sync & Industrial Geometry', () => {
  test('all 5 SVG renderers strictly use ONLY the 12 canonical --bp-* CSS variables with zero light chrome hexes or pill corners', () => {
    const rx93 = KITS['rx93-nu-verka'];
    const rx78 = KITS['rx78-beyond-global'];
    const urlMap = buildManualUrlMap(rx93);

    const samples = [
      {
        label: 'theme_asm_rx93',
        svg: render2DAssemblyDiagramSVG(rx93.sections[0].steps[0], rx93.runners, {
          kitId: rx93.id,
          brandBadge: 'RX-93 2D BLUEPRINT',
          decalMode: 'step',
        }),
      },
      {
        label: 'theme_asm_rx93_batch',
        svg: render2DAssemblyDiagramSVG(rx93.sections[0].steps[0], rx93.runners, {
          kitId: rx93.id,
          decalMode: 'batch_end',
        }),
      },
      {
        label: 'theme_asm_rx78_generic',
        svg: render2DAssemblyDiagramSVG(
          { ...rx78.sections[0].steps[0], diagramKind: 'generic_mecha' },
          rx78.runners,
          { kitId: rx78.id, brandBadge: 'BANDAI 2D BLUEPRINT', decalMode: 'none' }
        ),
      },
      {
        label: 'theme_master_rx93_all',
        svg: renderMasterDecalBlueprintSVG('ALL', rx93.runners, { kitId: rx93.id, zones: rx93.decalZones }),
      },
      {
        label: 'theme_master_rx93_dz01',
        svg: renderMasterDecalBlueprintSVG('DZ-01', rx93.runners, { kitId: rx93.id, zones: rx93.decalZones }),
      },
      {
        label: 'theme_master_rx93_dz10',
        svg: renderMasterDecalBlueprintSVG('DZ-10', rx93.runners, { kitId: rx93.id, zones: rx93.decalZones }),
      },
      {
        label: 'theme_master_rx78_all',
        svg: renderMasterDecalBlueprintSVG('ALL', rx78.runners, { kitId: rx78.id, zones: rx78.decalZones, kitCode: rx78.code }),
      },
      {
        label: 'theme_cutmap_rx93',
        svg: renderRunnerCutMapSVG(
          { runner: 'A1', isFinalPickup: true, trays: [{ tray: 'Khay 1: Đầu', parts: [['A1', '7', 1], ['A1', '13', 2]] }] },
          rx93.runners
        ),
      },
      {
        label: 'theme_cutmap_keep',
        svg: renderRunnerCutMapSVG(
          { runner: 'SB-13', isFinalPickup: false, trays: [{ tray: 'Khay 1: Vũ Khí', parts: [['SB-13', '1', 2]] }] },
          rx78.runners
        ),
      },
      {
        label: 'theme_station_cutmat',
        svg: renderStationCutMatSVG(
          {
            id: 'ST-01',
            title: 'Trạm Đầu',
            estMinutes: 14,
            runnerCutList: [
              { runner: 'A1', source: 'box', totalCut: 3, distinctCodes: 2, isRetire: false, cuts: [{ step: '1-1' }] },
              { runner: 'G5', source: 'hub', totalCut: 1, distinctCodes: 1, isRetire: true, cuts: [{ step: '1-1' }] },
            ],
            stepSlots: [
              { step: '1-1', title: 'Lõi mắt', parts: [['A1', '7', 1], ['G5', '6', 1]] },
              { step: '1-2', title: 'Hợp thể', parts: [] },
            ],
          },
          rx93.runners
        ),
      },
      {
        label: 'theme_card_scan',
        svg: renderRunnerVisualCardSVG('A1', rx93, urlMap),
      },
      {
        label: 'theme_card_fb_plastic',
        svg: renderRunnerVisualCardSVG('SB-13', rx78, null),
      },
      {
        label: 'theme_card_fb_pe',
        svg: renderRunnerVisualCardSVG('PE_A47', rx93, null),
      },
      {
        label: 'theme_card_fb_decal',
        svg: renderRunnerVisualCardSVG('DECAL', rx93, null),
      },
      {
        label: 'theme_card_fb_base',
        svg: renderRunnerVisualCardSVG('BASE', rx93, null),
      },
    ];

    const usedVars = new Set();
    for (const { label, svg } of samples) {
      pushXml(label, svg);
      const vars = extractBpVars(svg);
      expect(vars.length).toBeGreaterThan(0);
      for (const v of vars) {
        expect(CANONICAL_12_BP_VARS.has(v)).toBe(true);
        usedVars.add(v);
      }

      const body = stripDefs(svg).toLowerCase();
      // Zero canvas/chrome <rect> filled with bare light paper/card hexes outside <defs>
      const rectTags = body.match(/<rect\b[^>]*>/g) || [];
      for (const rectTag of rectTags) {
        expect(rectTag).not.toMatch(/\bfill="#ffffff"/);
        for (const badHex of FORBIDDEN_LIGHT_CHROME_HEX) {
          expect(rectTag).not.toContain(`fill="${badHex}"`);
        }
      }
      // Zero pill corners rx="9"/"10"/"11"
      expect(body).not.toMatch(/\brx="(?:9|10|11)"/);
    }

    // All 12 canonical tokens are actively exercised across the SVG engine
    expect(usedVars.size).toBe(12);

    // Corner crosshairs present on blueprint frames with zero extra <defs> IDs
    expect(samples[0].svg).toContain('class="bp-crosshairs"');
    expect(samples[3].svg).toContain('class="bp-crosshairs"');
    expect(samples[7].svg).toContain('class="bp-crosshairs"');
  });

  test('DIAGRAM_RENDERERS retains exact 32-key R6-M1 schema contract and source has zero hardcoded BANDAI 2D BLUEPRINT', () => {
    const src = fs.readFileSync(MANUAL2D_PATH, 'utf8');
    const m = src.match(/const DIAGRAM_RENDERERS = \{([\s\S]*?)\};/);
    expect(m).not.toBeNull();
    const keys = Array.from(m[1].matchAll(/^\s*([a-z0-9_]+)\s*:/gm)).map((x) => x[1]);
    expect(keys.length).toBe(32);
    expect(src).not.toContain('BANDAI 2D BLUEPRINT');
  });
});

// ============================================================================
// 2. showFooterPills DEFAULT FALSE & DYNAMIC brandBadge
// ============================================================================

describe('R6-M3 • Group 2: showFooterPills Default false & Dynamic brandBadge', () => {
  test('render2DAssemblyDiagramSVG disables bottom footerPillsSVG strip by default and enables cleanly when showFooterPills: true', () => {
    const rx93 = KITS['rx93-nu-verka'];
    const stylet = KITS['koto-fa001-stylet-xf3'];
    const stepRx93 = rx93.sections[0].steps[0];
    const stepStylet = stylet.sections[0].steps[0];

    const defaultSvg = render2DAssemblyDiagramSVG(stepRx93, rx93.runners, { kitId: rx93.id, decalMode: 'none' });
    expect(defaultSvg).toContain('viewBox="0 0 680 270"');
    expect(defaultSvg).not.toContain('y="234" width="672" height="32"');
    expect(defaultSvg).toContain('MECHA 2D BLUEPRINT');
    expect(defaultSvg).not.toContain('BANDAI 2D BLUEPRINT');

    const optInSvg = render2DAssemblyDiagramSVG(stepStylet, stylet.runners, {
      kitId: stylet.id,
      showFooterPills: true,
      brandBadge: 'KOTOBUKIYA 2D BLUEPRINT',
      decalMode: 'none',
    });
    expect(optInSvg).toContain('y="234" width="672" height="32"');
    expect(optInSvg).toContain('KOTOBUKIYA 2D BLUEPRINT');
    expect(optInSvg).toContain('FA-CORE');
    pushXml('footer_opt_in_stylet', optInSvg);
  });

  test('brandBadge & brand options render exact dynamic badge text across all 6 brands', () => {
    for (const entry of INDEX_DATA.kits) {
      const kit = KITS[entry.id];
      const st = { ...kit.sections[0].steps[0], lr_warning: false, title: 'Lắp lõi cơ bản' };
      const expectedBadge = `${entry.brand.toUpperCase()} 2D BLUEPRINT`;
      const svg = render2DAssemblyDiagramSVG(st, kit.runners, {
        kitId: kit.id,
        brandBadge: expectedBadge,
        decalMode: 'none',
      });
      const expectedEscaped = expectedBadge.slice(0, 24).replace(/'/g, '&#39;');
      expect(svg).toContain(expectedEscaped);
      if (entry.brand !== 'Bandai') {
        expect(svg).not.toContain('BANDAI 2D BLUEPRINT');
      }
      pushXml(`brand_badge_${entry.id}`, svg);
    }
  });
});

// ============================================================================
// 3. ALL 6 REAL KITS × ALL STEPS (214 STEPS) — ZERO RX-93 BLEED & GENERIC DRAWER
// ============================================================================

describe('R6-M3 • Group 3: All 6 Real Kits × Every Step (Zero RX-93 Bleed & Generic Drawer)', () => {
  test('all 5 non-RX-93 kits render all 118 steps across step/none/batch_end with ZERO RX-93 bleed and accurate decal traps', () => {
    let nonRx93StepCount = 0;

    for (const kitId of NON_RX93_KIT_IDS) {
      const kit = KITS[kitId];
      const steps = getAllSteps(kit);
      nonRx93StepCount += steps.length;
      const trapSteps = new Set(Object.keys(kit.internalDecalTraps || {}));
      const noteSteps = new Set(Object.keys(kit.stepDecalNotes || {}));

      for (const st of steps) {
        const baseOpts = {
          kitId: kit.id,
          brandBadge: `${kit.brand.toUpperCase()} 2D BLUEPRINT`,
          stepDecalOverlays: kit.stepDecalOverlays || {},
          stepDecalNotes: kit.stepDecalNotes || {},
          internalDecalTraps: kit.internalDecalTraps || {},
        };

        const svgStep = render2DAssemblyDiagramSVG(st, kit.runners, { ...baseOpts, decalMode: 'step' });
        const svgNone = render2DAssemblyDiagramSVG(st, kit.runners, { ...baseOpts, decalMode: 'none' });
        const svgBatch = render2DAssemblyDiagramSVG(st, kit.runners, { ...baseOpts, decalMode: 'batch_end' });

        for (const [modeName, svg] of [['step', svgStep], ['none', svgNone], ['batch', svgBatch]]) {
          expect(svg.startsWith('<svg')).toBe(true);
          expect(svg).toContain('viewBox="0 0 680 270"');
          expect(svg).not.toContain('y="234" width="672" height="32"');
          expect(svg).not.toMatch(/\bNaN\b/);
          expect(svg).not.toContain('undefined');
          const upper = svg.toUpperCase();
          for (const tok of RX93_BLEED_TOKENS) {
            if (tok === 'BANDAI 2D BLUEPRINT' && kit.brand === 'Bandai') continue;
            expect(upper).not.toContain(tok.toUpperCase());
          }
          pushXml(`kit_${kitId}_s_${st.step}_${modeName}`, svg);
          realStepXmlCount += 1;
        }

        // 'none' mode: strictly 0 decal callouts
        expect(countDecalCallouts(svgNone)).toBe(0);

        // 'batch_end' mode: ONLY steps in kit.internalDecalTraps emit .is-internal-warning with kit's own decalId
        if (trapSteps.has(st.step)) {
          const trap = kit.internalDecalTraps[st.step];
          const cleanId = trap.decalId.replace(/^#+/, '');
          expect(countDecalCallouts(svgBatch)).toBe(1);
          expect(svgBatch).toContain('is-internal-warning');
          expect(svgBatch).toContain(`data-internal-decal-warning="${cleanId}"`);
          expect(svgBatch).toContain(trap.decalId);
          expect(svgBatch).not.toContain('#181');
        } else {
          expect(countDecalCallouts(svgBatch)).toBe(0);
          expect(svgBatch).not.toContain('is-internal-warning');
        }

        // 'step' mode: decal-bearing steps render callouts; non-decal steps render 0
        if (trapSteps.has(st.step) || noteSteps.has(st.step)) {
          expect(countDecalCallouts(svgStep)).toBeGreaterThanOrEqual(1);
        } else {
          expect(countDecalCallouts(svgStep)).toBe(0);
        }
      }
    }

    expect(nonRx93StepCount).toBe(118);
  });

  test('drawGenericMechaStep handles explicit generic_mecha, missing diagramKind on non-RX-93 kits, >4 parts overflow, and 0-part combine steps', () => {
    const aobing = KITS['mnq-xh05-aobing'];
    const multiPartStep = {
      step: '9-1',
      title: 'Lắp cụm cánh Băng Long tùy chỉnh',
      parts: [
        ['A1', '1', 2],
        ['B1', '4', 2],
        ['C1', '2', 1],
        ['H1', '3', 2],
        ['E1', '5', 2],
        ['F1', '1', 1],
      ],
      microSteps: [
        { order: 1, title: 'Gắn khớp trụ', desc: 'Cắm H1(3) vào lõi A1(1)' },
        { order: 2, title: 'Ốp giáp cánh', desc: 'Kẹp B1(4) và C1(2) đối xứng' },
        { order: 3, title: 'Khóa chốt đuôi', desc: 'Cố định E1(5) cùng F1(1)' },
      ],
    };
    const svgGen = render2DAssemblyDiagramSVG(multiPartStep, aobing.runners, {
      kitId: aobing.id,
      brandBadge: 'MOTOR NUCLEAR 2D BLUEPRINT',
      decalMode: 'none',
    });
    expect(svgGen).toContain('A. Sơ đồ tách lớp &amp; Lắp khớp');
    expect(svgGen).toContain('B. Trình tự thao tác &amp; Vật tư');
    expect(svgGen).toContain('+2 chi tiết');
    expect(svgGen).toContain('H1');
    expect(svgGen).not.toContain('Psycho-Frame');
    pushXml('generic_multipart', svgGen);

    const combineStep = {
      step: '9-2',
      diagramKind: 'generic_exploded',
      title: 'Hợp thể cụm Long Tướng',
      parts: [],
      microSteps: ['Cắm cụm cánh vào ổ lưng', 'Kiểm tra cân bằng trọng tâm'],
    };
    const svgComb = render2DAssemblyDiagramSVG(combineStep, aobing.runners, {
      kitId: aobing.id,
      decalMode: 'none',
    });
    expect(svgComb).toContain('A. Hợp thể cụm mô-đun');
    expect(svgComb).toContain('✓ HỢP THỂ CỤM MÔ-ĐUN');
    expect(svgComb).toContain('Không cần cắt thêm vỉ nhựa');
    pushXml('generic_combine', svgComb);
  });

  test('RX-93 public/kits/rx93-nu-verka/kit.json renders all 96 steps × 3 modes (288 SVGs) into strict XML matrix with exact 13 decal-step invariants', () => {
    const rx93 = KITS['rx93-nu-verka'];
    const steps = getAllSteps(rx93);
    expect(steps.length).toBe(96);
    const trapSteps = new Set(Object.keys(rx93.internalDecalTraps || {}));
    const overlaySteps = new Set(Object.keys(rx93.stepDecalOverlays || {}));
    const noteSteps = new Set(Object.keys(rx93.stepDecalNotes || {}));
    let stepModeWithCallouts = 0;

    for (const st of steps) {
      const baseOpts = {
        kitId: rx93.id,
        brandBadge: `${rx93.brand.toUpperCase()} 2D BLUEPRINT`,
        stepDecalOverlays: rx93.stepDecalOverlays || {},
        stepDecalNotes: rx93.stepDecalNotes || {},
        internalDecalTraps: rx93.internalDecalTraps || {},
      };
      const svgStep = render2DAssemblyDiagramSVG(st, rx93.runners, { ...baseOpts, decalMode: 'step' });
      const svgNone = render2DAssemblyDiagramSVG(st, rx93.runners, { ...baseOpts, decalMode: 'none' });
      const svgBatch = render2DAssemblyDiagramSVG(st, rx93.runners, { ...baseOpts, decalMode: 'batch_end' });

      for (const [modeName, svg] of [['step', svgStep], ['none', svgNone], ['batch', svgBatch]]) {
        expect(svg.startsWith('<svg')).toBe(true);
        expect(svg).toContain('viewBox="0 0 680 270"');
        expect(svg).not.toContain('y="234" width="672" height="32"');
        expect(svg).not.toMatch(/\bNaN\b/);
        expect(svg).not.toContain('undefined');
        pushXml(`kit_rx93_s_${st.step}_${modeName}`, svg);
        realStepXmlCount += 1;
      }

      expect(countDecalCallouts(svgNone)).toBe(0);

      if (trapSteps.has(st.step)) {
        expect(st.step).toBe('1-1');
        expect(countDecalCallouts(svgBatch)).toBe(1);
        expect(svgBatch).toContain('is-internal-warning');
        expect(svgBatch).toContain('data-internal-decal-warning="181"');
        expect(svgBatch).toContain('#181');
        expect(svgBatch).toContain('sticker mắt kép #181');
      } else {
        expect(countDecalCallouts(svgBatch)).toBe(0);
        expect(svgBatch).not.toContain('is-internal-warning');
      }

      if (trapSteps.has(st.step) || overlaySteps.has(st.step) || noteSteps.has(st.step)) {
        expect(countDecalCallouts(svgStep)).toBeGreaterThanOrEqual(1);
        stepModeWithCallouts += 1;
      } else {
        expect(countDecalCallouts(svgStep)).toBe(0);
      }
    }

    expect(stepModeWithCallouts).toBe(13);
  });

  test('parseQtyMult handles string multipliers (mnq-xh05-aobing:7-2 "x6", "×6", "x4", numeric 6) and safely ignores malformed/Proxy values', () => {
    const aobing = KITS['mnq-xh05-aobing'];
    const step72 = getAllSteps(aobing).find((s) => s.step === '7-2');
    expect(step72).toBeDefined();
    expect(step72.qtyMult).toBe('x6');

    const svg72 = render2DAssemblyDiagramSVG(step72, aobing.runners, {
      kitId: aobing.id,
      stepDecalNotes: aobing.stepDecalNotes,
      decalMode: 'step',
    });
    expect(svg72).toContain('× 6 BỘ');
    expect(svg72).toContain('◆ LẮP ĐỐI XỨNG / HÀNG LOẠT');
    expect(svg72).not.toContain('× 24 LÁ');
    pushXml('qtymult_aobing_7_2', svg72);

    for (const [val, expectedBadge] of [[6, '× 6 BỘ'], ['×6', '× 6 BỘ'], ['x4', '× 4 BỘ'], ['x12', '× 12 BỘ']]) {
      const s = render2DAssemblyDiagramSVG(
        { step: '7-2', diagramKind: 'funnel_blade', title: 'Cụm cánh', qtyMult: val, parts: [['A1', '1', 1]] },
        aobing.runners,
        { kitId: aobing.id, decalMode: 'none' }
      );
      expect(s).toContain(expectedBadge);
      expect(s).toContain('◆ LẮP ĐỐI XỨNG / HÀNG LOẠT');
    }

    const { proxy: revokedProxy, revoke } = Proxy.revocable({}, {});
    revoke();
    const throwingProxy = new Proxy({}, { get() { throw new Error('proxy_boom'); } });
    for (const badVal of ['x0', 'x-2', Number.NaN, Symbol('q'), revokedProxy, throwingProxy, 'abc']) {
      const s = render2DAssemblyDiagramSVG(
        { step: '7-2', diagramKind: 'funnel_blade', title: 'Cụm cánh đơn', qtyMult: badVal, parts: [['A1', '1', 1]] },
        aobing.runners,
        { kitId: aobing.id, brandBadge: 'MOTOR NUCLEAR 2D BLUEPRINT', decalMode: 'none' }
      );
      expect(s.startsWith('<svg')).toBe(true);
      expect(s).not.toContain('× 1 BỘ');
      expect(s).not.toContain('× 0 BỘ');
      expect(s).not.toMatch(/\bNaN\b/);
    }
  });

  test('zero bounding-box overlaps (0px²) for stepDecalNotes callout badges across ALL 26 non-RX-93 decal steps × 2 footer states', () => {
    let checked = 0;
    const verifiedSpecials = new Set();

    for (const kitId of NON_RX93_KIT_IDS) {
      const kit = KITS[kitId];
      const decalStepSet = new Set([
        ...Object.keys(kit.internalDecalTraps || {}),
        ...Object.keys(kit.stepDecalNotes || {}),
      ]);
      for (const st of getAllSteps(kit)) {
        if (!decalStepSet.has(st.step)) continue;
        for (const showFooterPills of [false, true]) {
          const svg = render2DAssemblyDiagramSVG(st, kit.runners, {
            kitId: kit.id,
            brandBadge: `${kit.brand.toUpperCase()} 2D BLUEPRINT`,
            stepDecalOverlays: kit.stepDecalOverlays || {},
            stepDecalNotes: kit.stepDecalNotes || {},
            internalDecalTraps: kit.internalDecalTraps || {},
            decalMode: 'step',
            showFooterPills,
          });
          const { decalOuter, sceneObstacles } = parseSvgBoxesForOverlap(svg, showFooterPills);
          expect(decalOuter).not.toBeNull();
          expect(decalOuter.x).toBeGreaterThanOrEqual(12);
          expect(decalOuter.x2).toBeLessThanOrEqual(668);
          expect(decalOuter.y).toBeGreaterThanOrEqual(38);
          if (showFooterPills) {
            expect(decalOuter.y2).toBeLessThanOrEqual(234);
          }

          let overlapPx2 = 0;
          for (const ob of sceneObstacles) {
            const ox = Math.min(decalOuter.x2, ob.x2) - Math.max(decalOuter.x, ob.x);
            const oy = Math.min(decalOuter.y2, ob.y2) - Math.max(decalOuter.y, ob.y);
            if (ox > 0 && oy > 0) overlapPx2 += ox * oy;
          }
          expect(overlapPx2).toBe(0);
          checked += 1;
          verifiedSpecials.add(`${kitId}:${st.step}`);
        }
      }
    }

    expect(checked).toBe(52);
    expect(verifiedSpecials.has('rx78-beyond-global:1-2')).toBe(true);
    expect(verifiedSpecials.has('koto-fa001-stylet-xf3:6-3')).toBe(true);
    expect(verifiedSpecials.has('mnq-xh05-aobing:7-2')).toBe(true);
  });

  test('drawHeadCore honors custom activeTrap.warning without hardcoded 1-2! and drawGenericMechaStep Slot 1 clears divider at x=364', () => {
    const customTrapSvg = render2DAssemblyDiagramSVG(
      { step: '2-1', diagramKind: 'head_core', title: 'Lắp kính visor đầu', parts: [['A', '1', 1]] },
      { A: { color: '#38bdf8', name: 'Giáp Đầu' } },
      {
        kitId: 'custom-mecha',
        decalMode: 'batch_end',
        internalDecalTraps: {
          '2-1': { decalId: '#9', warning: 'DÁN NGAY KÍNH VISOR TRƯỚC 2-2!' },
        },
      }
    );
    expect(customTrapSvg).toContain('data-internal-decal-warning="9"');
    expect(customTrapSvg).toContain('#9');
    expect(customTrapSvg).toContain('KÍNH VISOR TRƯỚC 2-2!');
    expect(customTrapSvg).not.toContain('1-2!');
    pushXml('headcore_custom_trap_2_1', customTrapSvg);

    const emptyWarnSvg = render2DAssemblyDiagramSVG(
      { step: '2-1', diagramKind: 'head_core', title: 'Lắp lõi đầu', parts: [['A', '1', 1]] },
      { A: { color: '#38bdf8', name: 'Giáp Đầu' } },
      {
        kitId: 'custom-mecha',
        decalMode: 'batch_end',
        internalDecalTraps: { '2-1': { decalId: '#7', warning: '' } },
      }
    );
    expect(emptyWarnSvg).toContain('LÕI KÍN TRƯỚC KHI ĐÓNG!');
    expect(emptyWarnSvg).not.toContain('1-2!');

    // Legacy RX-93 Step 1-1 preserves exact canonical warning
    const rx93 = KITS['rx93-nu-verka'];
    const rx93Batch11 = render2DAssemblyDiagramSVG(rx93.sections[0].steps[0], rx93.runners, {
      kitId: rx93.id,
      decalMode: 'batch_end',
    });
    expect(rx93Batch11).toContain('LÕI MẮT KÍN TRƯỚC 1-2!');

    // drawGenericMechaStep Slot 1 with extreme wide 124px callout strictly clears x=364 panel divider
    const wideSlotSvg = render2DAssemblyDiagramSVG(
      {
        step: '3-1',
        diagramKind: 'generic_mecha',
        title: 'Khung tay rộng',
        parts: [
          ['FA-CORE', '1', 1],
          ['FA-CORE', '124', 12],
        ],
      },
      { 'FA-CORE': { color: '#475569', name: 'Khung Architect' } },
      { kitId: 'koto-fa001-stylet-xf3', decalMode: 'none' }
    );
    const callouts = [...wideSlotSvg.matchAll(/<g class="bp-callout">[\s\S]*?<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g)];
    expect(callouts.length).toBeGreaterThanOrEqual(2);
    const slot1X = Number(callouts[1][1]);
    const slot1W = Number(callouts[1][3]);
    expect(slot1X + slot1W).toBeLessThanOrEqual(362);
    pushXml('generic_slot1_wide_clearance', wideSlotSvg);
  });
});

// ============================================================================
// 4. MULTI-KIT MASTER DECAL BLUEPRINTS (ALL 6 KITS)
// ============================================================================

describe('R6-M3 • Group 4: Multi-Kit Master Decal Blueprints & Global <defs> ID Isolation', () => {
  test('renderMasterDecalBlueprintSVG renders kit-specific ALL + every zone for all 6 kits with zero RX-93 bleed and zero <defs> collisions', () => {
    const allIds = new Map();
    const collisions = [];

    for (const entry of INDEX_DATA.kits) {
      const kit = KITS[entry.id];
      const isRx93 = kit.id === 'rx93-nu-verka';
      const opts = { kitId: kit.id, zones: kit.decalZones, kitCode: kit.code, kitName: kit.kitName };

      const allSvg = renderMasterDecalBlueprintSVG('ALL', kit.runners, opts);
      expect(allSvg).toContain('data-decal-zone="ALL"');
      expect(allSvg).toContain(`MASTER-${kit.decalZones.length}`);
      expect(countDecalCallouts(allSvg)).toBe(kit.decalZones.length);
      for (const z of kit.decalZones) {
        expect(allSvg).toContain(`data-zone-ref="${z.id}"`);
      }
      if (!isRx93) {
        const up = allSvg.toUpperCase();
        for (const tok of ['RX-93', 'LOND BELL', 'AMURO', 'DOUBLE FIN FUNNEL', 'PE A47', '#181', '96 BƯỚC']) {
          expect(up).not.toContain(tok);
        }
      }
      pushXml(`mdz_${kit.id}_ALL`, allSvg);
      realMasterDecalXmlCount += 1;
      for (const id of extractSvgIds(allSvg)) {
        if (allIds.has(id)) collisions.push(`${id}: ${allIds.get(id)} vs ${kit.id}_ALL`);
        else allIds.set(id, `${kit.id}_ALL`);
      }

      for (const z of kit.decalZones) {
        const zSvg = renderMasterDecalBlueprintSVG(z.id, kit.runners, opts);
        expect(zSvg).toContain(`data-decal-zone="${z.id}"`);
        expect(zSvg).toContain(z.code);
        expect(countDecalCallouts(zSvg)).toBeGreaterThanOrEqual(2);
        if (z.stepRefs.length > 0) {
          expect(zSvg).toContain(z.stepRefs[0]);
        }
        if (!isRx93) {
          const up = zSvg.toUpperCase();
          for (const tok of ['RX-93', 'LOND BELL', 'AMURO', 'DOUBLE FIN FUNNEL', 'PE A47', '#181', 'TỜ #1–181']) {
            expect(up).not.toContain(tok);
          }
          if (z.id === 'DZ-01' && z.stepRefs.includes('1-1')) {
            expect(zSvg).toContain('is-internal-warning');
          }
        }
        pushXml(`mdz_${kit.id}_${z.id}`, zSvg);
        realMasterDecalXmlCount += 1;
        for (const id of extractSvgIds(zSvg)) {
          if (allIds.has(id)) collisions.push(`${id}: ${allIds.get(id)} vs ${kit.id}_${z.id}`);
          else allIds.set(id, `${kit.id}_${z.id}`);
        }
      }
    }

    // Empty zones array on non-RX-93 kit never bleeds RX-93 zones
    const emptyNonRx = renderMasterDecalBlueprintSVG('DZ-01', {}, { kitId: 'custom-mecha-01', zones: [] });
    expect(emptyNonRx).not.toContain('RX-93');
    expect(emptyNonRx).not.toContain('#181');
    pushXml('mdz_custom_empty', emptyNonRx);

    expect(collisions).toEqual([]);
    expect(allIds.size).toBeGreaterThan(350);
  });

  test('all 26 non-RX-93 zones classify exact anatomical archetypes, ALL leader targets, slug lookups, unknown fallback -> DZ-01, and WCAG #14171C on #D98A1A', () => {
    const expectedArchetypes = {
      'rx78-beyond-global': { 'DZ-01': 'head', 'DZ-02': 'chest', 'DZ-03': 'shoulder', 'DZ-04': 'leg', 'DZ-05': 'weapon' },
      'mnq-xh05-aobing': { 'DZ-01': 'head', 'DZ-02': 'chest', 'DZ-03': 'shoulder', 'DZ-04': 'skirt', 'DZ-05': 'leg', 'DZ-06': 'wing' },
      'inera-ruling-type01': { 'DZ-01': 'head', 'DZ-02': 'chest', 'DZ-03': 'shoulder', 'DZ-04': 'leg', 'DZ-05': 'weapon' },
      'snaa-yr04-lancelot': { 'DZ-01': 'head', 'DZ-02': 'chest', 'DZ-03': 'skirt', 'DZ-04': 'leg', 'DZ-05': 'weapon' },
      'koto-fa001-stylet-xf3': { 'DZ-01': 'head', 'DZ-02': 'chest', 'DZ-03': 'leg', 'DZ-04': 'wing', 'DZ-05': 'weapon' },
    };
    const expectedAllTy = { head: 68, chest: 98, shoulder: 92, skirt: 136, leg: 190, wing: 84, weapon: 134 };
    const archSilhouetteSignature = {
      head: 'M 294 128 Q 340 96 386 128',
      chest: 'points="256,82 326,76 326,184 268,192 248,146"',
      shoulder: 'points="248,84 324,74 334,132 254,136"',
      skirt: 'points="248,86 316,86 312,198 242,188"',
      leg: 'points="274,76 314,76 322,208 264,208"',
      wing: 'points="298,96 232,70 222,162 292,174"',
      weapon: 'points="274,76 348,76 358,136 334,204 288,204 264,136"',
    };

    let verifiedZones = 0;
    for (const [kitId, zoneMap] of Object.entries(expectedArchetypes)) {
      const kit = KITS[kitId];
      const opts = { kitId: kit.id, zones: kit.decalZones, kitCode: kit.code };
      const allSvg = renderMasterDecalBlueprintSVG('ALL', kit.runners, opts);

      for (const [zId, expArch] of Object.entries(zoneMap)) {
        const zSvg = renderMasterDecalBlueprintSVG(zId, kit.runners, opts);
        expect(zSvg).toContain(`data-zone-archetype="${expArch}"`);
        expect(zSvg).toContain(archSilhouetteSignature[expArch]);
        // Verify ALL overview leader pin target cy matches exact anatomical Y
        const pinMatch = allSvg.match(new RegExp(`data-zone-ref="${zId}"[\\s\\S]*?<circle cx="(\\d+)" cy="(\\d+)"`));
        expect(pinMatch).not.toBeNull();
        expect(Number(pinMatch[2])).toBe(expectedAllTy[expArch]);
        verifiedZones += 1;
      }

      // Unknown zoneId MUST fall back cleanly to DZ-01 (NEVER DZ-02!)
      for (const unknownId of ['NON_EXISTENT', 'DZ-99', 'UNKNOWN_ZONE']) {
        const fbSvg = renderMasterDecalBlueprintSVG(unknownId, kit.runners, opts);
        expect(fbSvg).toContain('data-decal-zone="DZ-01"');
        expect(fbSvg).not.toContain('data-decal-zone="DZ-02"');
      }
    }
    expect(verifiedZones).toBe(26);

    // Explicit slug lookups across all 5 non-RX-93 kits
    const slugChecks = [
      ['rx78-beyond-global', 'LEGS', 'DZ-04'],
      ['rx78-beyond-global', 'LEG', 'DZ-04'],
      ['rx78-beyond-global', 'SHIELD', 'DZ-05'],
      ['rx78-beyond-global', 'RIFLE', 'DZ-05'],
      ['rx78-beyond-global', 'ARMS', 'DZ-03'],
      ['mnq-xh05-aobing', 'WINGS', 'DZ-06'],
      ['mnq-xh05-aobing', 'SKIRTS', 'DZ-04'],
      ['inera-ruling-type01', 'RAILGUN', 'DZ-05'],
      ['inera-ruling-type01', 'SHIELD', 'DZ-05'],
      ['inera-ruling-type01', 'LEGS', 'DZ-04'],
      ['snaa-yr04-lancelot', 'LEGS', 'DZ-04'],
      ['snaa-yr04-lancelot', 'SHIELD', 'DZ-05'],
      ['snaa-yr04-lancelot', 'AXE', 'DZ-05'],
      ['koto-fa001-stylet-xf3', 'LEGS', 'DZ-03'],
      ['koto-fa001-stylet-xf3', 'WINGS', 'DZ-04'],
      ['koto-fa001-stylet-xf3', 'GATLING', 'DZ-05'],
      ['koto-fa001-stylet-xf3', 'WEAPON', 'DZ-05'],
    ];
    for (const [kitId, slug, expectedZoneId] of slugChecks) {
      const kit = KITS[kitId];
      const svg = renderMasterDecalBlueprintSVG(slug, kit.runners, { kitId: kit.id, zones: kit.decalZones });
      expect(svg).toContain(`data-decal-zone="${expectedZoneId}"`);
    }

    // WCAG 2.1 contrast check across ALL 42 Master Decal SVGs: #D98A1A badges use #14171C (6.50:1), NEVER #ffffff (2.76:1)
    let wcagChecked = 0;
    for (const entry of INDEX_DATA.kits) {
      const kit = KITS[entry.id];
      const opts = { kitId: kit.id, zones: kit.decalZones, kitCode: kit.code };
      const zoneIds = ['ALL', ...kit.decalZones.map((z) => z.id)];
      for (const zid of zoneIds) {
        const svg = renderMasterDecalBlueprintSVG(zid, kit.runners, opts);
        expect(svg).toContain('fill="#14171C">MẸO THÁO CỤM</text>');
        expect(svg).not.toContain('fill="#ffffff">MẸO THÁO CỤM</text>');
        // Every #D98A1A filled rect immediately followed by badge text must use #14171C
        const amberBadgePairs = [...svg.matchAll(/<rect\b[^>]*fill="#D98A1A"[^>]*\/>\s*<text\b[^>]*fill="([^"]+)"/g)];
        expect(amberBadgePairs.length).toBeGreaterThanOrEqual(1);
        for (const pair of amberBadgePairs) {
          expect(pair[1]).toBe('#14171C');
        }
        wcagChecked += 1;
      }
    }
    expect(wcagChecked).toBe(42);
  });
});

// ============================================================================
// 5. CLEAN ZERO-OVERLAY RUNNER SCAN CROPS (URL MAP & BASE64 & CUSTOM CROPS)
// ============================================================================

describe('R6-M3 • Group 5: Clean Runner Scan-Crop Cards (Zero Overlays, URL Map & is-color-sheet)', () => {
  test('RX-93 all 40 scan-crop cards render cleanly from buildManualUrlMap(rx93) with zero overlays, zero <text>, --bp-tray backing, and exact is-color-sheet classification', () => {
    const rx93 = KITS['rx93-nu-verka'];
    const urlMap = buildManualUrlMap(rx93);
    expect(Object.keys(urlMap).length).toBe(37);

    for (const [code, crop] of Object.entries(RUNNER_VISUAL_CROPS)) {
      const svg = renderRunnerVisualCardSVG(code, rx93, urlMap);
      expect(svg).toContain('is-scan-crop');
      expect(svg).toContain(`data-runner-code="${code}"`);
      expect(svg).toContain(`viewBox="${crop.x} ${crop.y} ${crop.w} ${crop.h}"`);
      expect(svg).toContain('fill="var(--bp-tray, #ECEFF3)"');
      expect(svg).toContain(`href="/manuals/`);
      expect(svg).not.toContain('runner-crop-overlay');
      expect(svg).not.toContain('<text');
      expect(extractSvgIds(svg).length).toBe(0);

      if (code === 'PE_A47' || code === 'DECAL') {
        expect(svg).toContain('class="runner-scan-img is-color-sheet"');
      } else {
        expect(svg).toContain('class="runner-scan-img"');
        expect(svg).not.toContain('is-color-sheet');
      }
      pushXml(`rx93_urlcrop_${code}`, svg);
      realCardXmlCount += 1;

      // Also validate RX-93 procedural fallback (manualPack = null) for all 40 entries
      const fbSvg = renderRunnerVisualCardSVG(code, rx93, null);
      expect(fbSvg).toContain('is-procedural-fallback');
      expect(fbSvg).toContain(`data-runner-code="${code}"`);
      expect(fbSvg).toContain('fill="var(--bp-tray, #ECEFF3)"');
      const fbBody = stripDefs(fbSvg).toLowerCase();
      for (const rectTag of fbBody.match(/<rect\b[^>]*>/g) || []) {
        expect(rectTag).not.toMatch(/\bfill="#ffffff"/);
        for (const badHex of FORBIDDEN_LIGHT_CHROME_HEX) {
          expect(rectTag).not.toContain(`fill="${badHex}"`);
        }
      }
      pushXml(`rx93_fallback_${code}`, fbSvg);
      realCardXmlCount += 1;
    }

    // Verify base64 MANUAL_PACK on A8 & F3 also has zero overlays
    for (const code of ['A8', 'F3']) {
      const b64Svg = renderRunnerVisualCardSVG(code, rx93, MANUAL_PACK);
      expect(b64Svg).toContain('is-scan-crop');
      expect(b64Svg).not.toContain('runner-crop-overlay');
      expect(b64Svg).not.toContain('<text');
    }
  });

  test('non-RX-93 kit with custom runnerVisualCrops renders scan-crop mode while kits without crops never borrow RX-93 RUNNER_VISUAL_CROPS', () => {
    const rx93UrlMap = buildManualUrlMap(KITS['rx93-nu-verka']);
    const aobing = KITS['mnq-xh05-aobing'];
    // Even if RX-93 urlMap is accidentally passed with aobing, A1 MUST stay procedural fallback (no RX-93 crop bleed!)
    const aobingA1 = renderRunnerVisualCardSVG('A1', aobing, rx93UrlMap);
    expect(aobingA1).toContain('is-procedural-fallback');
    expect(aobingA1).not.toContain('is-scan-crop');
    expect(aobingA1).not.toContain('Trắng Giáp Chính');

    // Custom kit providing its own runnerVisualCrops renders Mode 1 scan crop cleanly
    const customKit = {
      id: 'custom-scan-kit',
      runners: { 'X-01': { color: '#38bdf8', name: 'Giáp Xanh Custom' } },
      runnerVisualCrops: {
        'X-01': { code: 'X-01', label: 'Giáp Xanh Custom', sheet: 'sheet_1', sheetW: 500, sheetH: 700, x: 20, y: 30, w: 140, h: 160 },
      },
    };
    const customCropSvg = renderRunnerVisualCardSVG('X-01', customKit, { sheet_1: '/manuals/custom_s1.webp' });
    expect(customCropSvg).toContain('is-scan-crop');
    expect(customCropSvg).toContain('data-runner-code="X-01"');
    expect(customCropSvg).toContain('href="/manuals/custom_s1.webp"');
    expect(customCropSvg).not.toContain('<text');
    pushXml('custom_kit_scan_crop', customCropSvg);
  });
});

// ============================================================================
// 6. NON-RX-93 RUNNER & ACCESSORY PROCEDURAL CARDS (ALL 5 KITS)
// ============================================================================

describe('R6-M3 • Group 6: Non-RX-93 Runner Cards, Label Precedence & All 8 Accessories', () => {
  test('all 45 non-RX-93 runners & 8 accessories render kit-accurate procedural SVGs with zero RX-93 label/part bleed', () => {
    let totalRunners = 0;
    let totalAccessories = 0;

    for (const kitId of NON_RX93_KIT_IDS) {
      const kit = KITS[kitId];
      for (const [rCode, rMeta] of Object.entries(kit.runners)) {
        totalRunners += 1;
        const svg = renderRunnerVisualCardSVG(rCode, kit, null);
        expect(svg).toContain('is-procedural-fallback');
        expect(svg).toContain(`data-runner-code="${rCode}"`);
        const escName = rMeta.name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        expect(svg).toContain(`aria-label="${rCode} — ${escName}`);
        expect(svg).toContain('viewBox="0 0 240 180"');
        // Never leak RX-93 RUNNER_VISUAL_CROPS[code].label when kit's own runner name differs
        if (RUNNER_VISUAL_CROPS[rCode] && RUNNER_VISUAL_CROPS[rCode].label !== rMeta.name) {
          expect(svg).not.toContain(RUNNER_VISUAL_CROPS[rCode].label);
        }
        expect(svg).not.toContain('Xanh Đen Ngực');
        expect(svg).not.toContain('Xám Lõi Fin Funnel');
        expect(svg).not.toMatch(/\bNaN\b/);
        expect(svg).not.toContain('undefined');
        pushXml(`runner_${kitId}_${rCode}`, svg);
        realCardXmlCount += 1;
      }

      for (const acc of kit.accessories || []) {
        totalAccessories += 1;
        const svg = renderRunnerVisualCardSVG(acc.code, kit, null);
        expect(svg).toContain('is-procedural-fallback');
        expect(svg).toContain(`data-runner-code="${acc.code}"`);
        expect(svg).toContain('viewBox="0 0 240 180"');
        const up = svg.toUpperCase();
        for (const tok of ['RX-93', 'AMURO', 'LOND BELL', 'FIN FUNNEL', 'PE A47', '#181']) {
          expect(up).not.toContain(tok);
        }
        pushXml(`accessory_${kitId}_${acc.code}`, svg);
        realCardXmlCount += 1;
      }
    }

    expect(totalRunners).toBe(45);
    expect(totalAccessories).toBe(8);

    // Explicit hyphenated runner checks: SB-13 & FA-CORE keep hyphens intact and count real parts
    const sb13Kit = KITS['rx78-beyond-global'];
    const sb13Svg = renderRunnerVisualCardSVG('SB-13', sb13Kit, null);
    expect(sb13Svg).toContain('data-runner-code="SB-13"');
    expect(sb13Svg).toContain(`${sb13Kit.runners['SB-13'].pieceCount}p`);

    const styletKit = KITS['koto-fa001-stylet-xf3'];
    const faCoreSvg = renderRunnerVisualCardSVG('FA-CORE', styletKit, null);
    expect(faCoreSvg).toContain('data-runner-code="FA-CORE"');
    expect(faCoreSvg).not.toContain('FA_CORE');
    expect(faCoreSvg).toContain(`${styletKit.runners['FA-CORE'].pieceCount}p`);

    // Explicit precedence check: mnq-xh05-aobing A1/E1 & inera A1 never show RX-93 labels
    const aoA1 = renderRunnerVisualCardSVG('A1', KITS['mnq-xh05-aobing'], null);
    expect(aoA1).toContain(KITS['mnq-xh05-aobing'].runners.A1.name.slice(0, 10));
    expect(aoA1).not.toContain('Trắng Giáp Chính');
  });

  test('renderRunnerCutMapSVG, renderStationCutMatSVG, and renderMicroStepsStripHTML prevent RX-93 bleed, scope <defs> IDs by kitId, and preserve 2-arg legacy RX-93', () => {
    // 1. renderRunnerCutMapSVG: non-RX-93 empty metadata & partial metadata
    const cutInera = renderRunnerCutMapSVG(
      { runner: 'E1', kitId: 'inera-ruling-type01', parts: [['E1', '1', 2]] },
      {}
    );
    expect(cutInera).toContain('Runner E1');
    expect(cutInera).not.toContain('Xám Lõi Fin Funnel');
    expect(cutInera).not.toContain('#38414e');
    pushXml('cutmap_inera_zero_bleed', cutInera);

    const cutPartial = renderRunnerCutMapSVG(
      { runner: 'A2', parts: [['A2', '3', 1]] },
      { A2: { color: '#2563eb' } },
      { kitId: 'rx78-beyond-global' }
    );
    expect(cutPartial).toContain('#2563eb');
    expect(cutPartial).toContain('Runner A2');
    expect(cutPartial).not.toContain('Xanh Đen Ngực');
    pushXml('cutmap_rx78_partial_zero_bleed', cutPartial);

    // 2-arg legacy RX-93 default preserved + kit-scoped <defs> IDs never collide
    const cutRx93 = renderRunnerCutMapSVG({ runner: 'E1', parts: [['E1', '1', 2]] }, {});
    expect(cutRx93).toContain('Xám Lõi Fin Funnel');
    const rx93CutIds = new Set(extractSvgIds(cutRx93));
    for (const id of extractSvgIds(cutInera)) {
      expect(rx93CutIds.has(id)).toBe(false);
    }

    // 2. renderStationCutMatSVG: non-RX-93 via st.kitId & 3rd-arg options, zero RX-93 bleed, isolated <defs> IDs
    const baseStation = {
      id: 'ST-01',
      title: 'Trạm Cánh',
      runnerCutList: [{ runner: 'E1', source: 'box', totalCut: 4, distinctCodes: 2, isRetire: false, cuts: [{ step: '1-1' }] }],
      stepSlots: [{ step: '1-1', title: 'Lắp E1', parts: [['E1', '1', 2]] }],
    };
    const matInera = renderStationCutMatSVG({ ...baseStation, kitId: 'inera-ruling-type01' }, {});
    expect(matInera).toContain('Runner E1');
    expect(matInera).not.toContain('Xám Lõi Fin Funnel');
    expect(matInera).not.toContain('#38414e');
    pushXml('cutmat_inera_zero_bleed', matInera);

    const matOpt = renderStationCutMatSVG(baseStation, { E1: { color: '#0284c7' } }, { kitId: 'mnq-xh05-aobing' });
    expect(matOpt).toContain('#0284c7');
    expect(matOpt).toContain('Runner E1');
    expect(matOpt).not.toContain('Xám Lõi Fin Funnel');

    const matRx93 = renderStationCutMatSVG(baseStation, {});
    expect(matRx93).toContain('Xám Lõi Fin Funnel');
    const rx93MatIds = new Set(extractSvgIds(matRx93));
    for (const id of extractSvgIds(matInera)) {
      expect(rx93MatIds.has(id)).toBe(false);
    }

    // 3. renderMicroStepsStripHTML: non-RX-93 zero RX-93 default color bleed
    const stripInera = renderMicroStepsStripHTML(
      { step: '1-1', kitId: 'inera-ruling-type01', parts: ['E1(1)'], microSteps: [{ desc: 'Gắn E1(1)' }] },
      {}
    );
    expect(stripInera).toContain('background:#94a3b8;');
    expect(stripInera).not.toContain('#38414e');
    pushXml('microsteps_inera_zero_bleed', stripInera, 'div');

    const stripOpt = renderMicroStepsStripHTML(
      { step: '1-1', parts: ['E1(1)'], microSteps: [{ desc: 'Gắn E1(1)' }] },
      {},
      { kitId: 'snaa-yr04-lancelot' }
    );
    expect(stripOpt).toContain('background:#94a3b8;');
    expect(stripOpt).not.toContain('#38414e');

    const stripRx93 = renderMicroStepsStripHTML(
      { step: '1-1', parts: ['E1(1)'], microSteps: [{ desc: 'Gắn E1(1)' }] },
      {}
    );
    expect(stripRx93).toContain('background:#38414e;');
  });
});

// ============================================================================
// 7. WIDENED MULTI-BRAND PARSER, DYNAMIC calloutPill & TOKEN BOUNDARIES
// ============================================================================

describe('R6-M3 • Group 7: Multi-Brand Part Parser, Dynamic calloutPill & Token-Boundary Matching', () => {
  test('parses hyphenated (SB-13, FA-CORE), single-letter (A..K), 2-digit (A10), polycap (PC-4), and PE tokens across all renderers', () => {
    const runners = {
      'SB-13': { color: '#fb7185', name: 'Tia Beam Hồng' },
      'FA-CORE': { color: '#475569', name: 'Khung Architect' },
      A: { color: '#f8fafc', name: 'Giáp Trắng' },
      A10: { color: '#64748b', name: 'Khung Xám' },
      PC: { color: '#334155', name: 'Polycap' },
      H1: { color: '#0ea5e9', name: 'Giáp Lam' },
    };

    const cutSvg = renderRunnerCutMapSVG(
      {
        runner: 'FA-CORE',
        trays: [
          {
            tray: 'Khay Khung Architect',
            parts: ['FA-CORE①', 'FA-CORE(2) ×2', 'FA-CORE-3 x4', 'SB-13(1)', 'A⑤', 'A10(12)', 'PC-4', 'H1 3'],
          },
        ],
      },
      runners
    );
    expect(cutSvg).toContain('RUNNER FA-CORE');
    expect(cutSvg).toContain('FA-CORE①');
    expect(cutSvg).toContain('FA-CORE②×2');
    expect(cutSvg).toContain('FA-CORE③×4');
    expect(cutSvg).toContain('SB-13①');
    expect(cutSvg).toContain('A⑤');
    expect(cutSvg).toContain('A10⑫');
    expect(cutSvg).toContain('PC④');
    expect(cutSvg).toContain('H1③');
    pushXml('multi_brand_cutmap', cutSvg);

    // Dynamic calloutPill widens for FA-CORE and SB-13 so part chip never overlaps runner code
    const asmSvg = render2DAssemblyDiagramSVG(
      {
        step: '1-1',
        diagramKind: 'generic_mecha',
        title: 'Khung Frame Architect',
        parts: [['FA-CORE', '1', 2], ['SB-13', '1', 2]],
      },
      runners,
      { kitId: 'koto-fa001-stylet-xf3', decalMode: 'none' }
    );
    const callouts = [...asmSvg.matchAll(/<g class="bp-callout">[\s\S]*?<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"[\s\S]*?FA-CORE[\s\S]*?<rect x="([\d.]+)"/g)];
    expect(callouts.length).toBeGreaterThanOrEqual(1);
    const pillRx = Number(callouts[0][1]);
    const pillW = Number(callouts[0][2]);
    const pChipX = Number(callouts[0][3]);
    expect(pillW).toBeGreaterThanOrEqual(90);
    expect(pChipX).toBeGreaterThan(pillRx + 60);
    expect(pillRx).toBeGreaterThanOrEqual(8);
    expect(pillRx + pillW).toBeLessThanOrEqual(672);
    pushXml('dynamic_callout_facore', asmSvg);
  });

  test('extractPartsMentionedInText respects token boundaries (Vietnamese "Bước 1" never false-matches runner C part 1)', () => {
    const runners = {
      C: { color: '#ef4444', name: 'Đỏ Giáp' },
      'SB-13': { color: '#fb7185', name: 'Beam' },
    };
    const html = renderMicroStepsStripHTML(
      {
        step: '1-1',
        parts: [['C', '1', 1], ['SB-13', '2', 1]],
        microSteps: [
          { order: 1, title: 'Chuẩn bị', desc: 'Bước 1 kiểm tra khung đầu trước khi lắp.' },
          { order: 2, title: 'Gắn chi tiết', desc: 'Gắn C 1 và SB-13(2) vào vị trí khóa.' },
        ],
      },
      runners
    );
    const cards = html.split('<div class="ms-card">').slice(1);
    expect(cards.length).toBe(2);
    // Card 1 says "Bước 1" — MUST NOT contain part chip C①!
    expect(cards[0]).not.toContain('C①');
    // Card 2 explicitly mentions "C 1" and "SB-13(2)" — MUST contain both!
    expect(cards[1]).toContain('C①');
    expect(cards[1]).toContain('SB-13②');
    pushXml('microsteps_boundary_check', html, 'div');
  });

  test('extractPartsMentionedInText handles NFD Vietnamese phrases with 0 false chips and distinguishes SB-13(1) from SB(13)', () => {
    const runners = {
      C: { color: '#ef4444', name: 'C' },
      N: { color: '#3b82f6', name: 'N' },
      P: { color: '#10b981', name: 'P' },
      SB: { color: '#64748b', name: 'SB' },
      'SB-13': { color: '#fb7185', name: 'SB-13' },
    };
    const nfdPhrases = [
      'Bước 1: Lắp giáp ngực',
      'Mục 2 kiểm tra khung',
      'Phần 3 gắn ống đẩy',
      'Nắp 1 đậy khoang lái',
      'Khớp 2 xoay trục cổ',
    ].map((s) => s.normalize('NFD'));

    const nfdHtml = renderMicroStepsStripHTML(
      {
        step: '1-1',
        parts: [['C', '1', 1], ['C', '2', 1], ['N', '3', 1], ['P', '1', 1], ['P', '2', 1]],
        microSteps: nfdPhrases.map((desc, i) => ({ order: i + 1, title: `Pha ${i + 1}`, desc })),
      },
      runners,
      { kitId: 'custom-nfd' }
    );
    expect(nfdHtml).not.toContain('C①');
    expect(nfdHtml).not.toContain('C②');
    expect(nfdHtml).not.toContain('N③');
    expect(nfdHtml).not.toContain('P①');
    expect(nfdHtml).not.toContain('P②');
    pushXml('microsteps_nfd_vietnamese', nfdHtml, 'div');

    // Hyphenated prefix SB-13(1) / SB-13-1 / SB-13① must NOT false-match SB(13)
    const sbHtml = renderMicroStepsStripHTML(
      {
        step: '2-1',
        parts: [['SB-13', '1', 1], ['SB', '13', 1]],
        microSteps: [
          { order: 1, title: 'Gắn tia', desc: 'Gắn SB-13(1) vào chuôi' },
          { order: 2, title: 'Gắn tia 2', desc: 'Gắn SB-13-1 vào chuôi' },
          { order: 3, title: 'Gắn tia 3', desc: 'Gắn SB-13① vào chuôi' },
          { order: 4, title: 'Gắn SB', desc: 'Gắn SB-13 vào chuôi' },
        ],
      },
      runners,
      { kitId: 'rx78-beyond-global' }
    );
    const sbCards = sbHtml.split('<div class="ms-card">').slice(1);
    expect(sbCards.length).toBe(4);
    for (let i = 0; i < 3; i++) {
      expect(sbCards[i]).toContain('SB-13①');
      expect(sbCards[i]).not.toContain('SB⑬');
    }
    expect(sbCards[3]).toContain('SB⑬');
    expect(sbCards[3]).not.toContain('SB-13①');
    pushXml('microsteps_sb13_boundary', sbHtml, 'div');
  });

  test('normalizePart parses runners ending in X (M1X 1, M1X1, M1X 1 x2) without breaking A1 7x2 or SB-13(1) ×2', () => {
    const runners = {
      M1X: { color: '#38bdf8', name: 'Armor X' },
      M: { color: '#94a3b8', name: 'Frame M' },
      A1: { color: '#f1f5f9', name: 'Giáp A1' },
      'SB-13': { color: '#fb7185', name: 'Tia Beam' },
    };
    const cutSvg = renderRunnerCutMapSVG(
      {
        runner: 'M1X',
        kitId: 'custom-m1x',
        trays: [
          { tray: 'Khay 1', parts: ['M1X 1', 'M1X 2 x2', 'A1 7x2', 'SB-13(1) ×2'] },
          { tray: 'Khay 2', parts: ['M1X1'] },
        ],
      },
      runners
    );
    expect(cutSvg).toContain('M1X①');
    expect(cutSvg).toContain('M1X②×2');
    expect(cutSvg).toContain('A1⑦×2');
    expect(cutSvg).toContain('SB-13①×2');
    expect(cutSvg).not.toContain('M1X(7X2)');
    expect(cutSvg).not.toContain('A1(7X2)');
    pushXml('parser_m1x_ordering', cutSvg);
  });
});

// ============================================================================
// 8. SECURITY HARDENING: isSafeImageHref XSS & ReDoS TIMING BOUNDS
// ============================================================================

describe('R6-M3 • Group 8: Security Hardening (isSafeImageHref XSS & ReDoS Bounds)', () => {
  test('renderRunnerVisualCardSVG strictly rejects unsafe hrefs (javascript:, svg+xml, html, remote, protocol-relative, traversal) and falls back cleanly', () => {
    const rx93 = KITS['rx93-nu-verka'];
    const unsafeHrefs = [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:image/svg+xml;base64,PHN2Zy8+',
      'data:text/html;base64,PHNjcmlwdD4=',
      'https://evil.example/runners_a.webp',
      'http://evil.example/runners_a.webp',
      '//evil.example/runners_a.webp',
      '/manuals/../../etc/passwd',
      '/manuals/..\\secret.webp',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
    ];

    for (const badHref of unsafeHrefs) {
      const svg = renderRunnerVisualCardSVG('A1', rx93, { runners_a: badHref });
      expect(svg).toContain('is-procedural-fallback');
      expect(svg).not.toContain('is-scan-crop');
      expect(svg).not.toContain('<image');
      expect(svg).not.toContain('javascript:');
      pushXml(`xss_blocked_${unsafeHrefs.indexOf(badHref)}`, svg);
    }

    // Valid relative path & valid data:image/webp pass
    const validRel = renderRunnerVisualCardSVG('A1', rx93, { runners_a: '/manuals/p01_runners_a.webp?v=6' });
    expect(validRel).toContain('is-scan-crop');
    expect(validRel).toContain('href="/manuals/p01_runners_a.webp?v=6"');
    pushXml('valid_rel_href', validRel);

    // Raw control-char, newline, whitespace, and lone-surrogate URL bypass attempts MUST be rejected
    const rawCtrlHrefs = [
      '\x00/manuals/a.webp',
      '/manuals/a\x00.webp',
      '\x01/manuals/a.webp',
      'data:image/webp;base64,\x00AAAA',
      'data:image/webp;base64,AAAA\n',
      'data:image/webp;base64,AAAA\t',
      '/manuals/a.webp\n',
      ' /manuals/a.webp',
      '/manuals/a.webp ',
      '/manuals/\uD800a.webp',
    ];
    for (let i = 0; i < rawCtrlHrefs.length; i++) {
      const svg = renderRunnerVisualCardSVG('A1', rx93, { runners_a: rawCtrlHrefs[i] });
      expect(svg).toContain('is-procedural-fallback');
      expect(svg).not.toContain('is-scan-crop');
      expect(svg).not.toContain('<image');
      pushXml(`raw_ctrl_href_blocked_${i}`, svg);
    }
  });

  test('ReDoS-free parsers process 100k-char whitespace/paren/part spam and 40k ZWJ spam in < 50ms each', () => {
    const evilInputs = [
      `A1${' '.repeat(100_000)}x`,
      `${'A-1'.repeat(30_000)}x`,
      `SB-13${'-'.repeat(80_000)}1`,
      `X${'1'.repeat(100_000)}`,
    ];

    const t0 = performance.now();
    for (const bad of evilInputs) {
      const asm = render2DAssemblyDiagramSVG(
        { step: '1-1', diagramKind: 'generic_mecha', parts: [bad] },
        {},
        { kitId: 'rx78-beyond-global', decalMode: 'none' }
      );
      expect(asm.startsWith('<svg')).toBe(true);
      const cut = renderRunnerCutMapSVG({ runner: 'A1', parts: [bad] }, {});
      expect(cut.startsWith('<svg')).toBe(true);
      const strip = renderMicroStepsStripHTML({ step: '1-1', parts: [bad], microSteps: [{ desc: 'Check' }] }, {});
      expect(strip).toContain('class="ms-strip"');
    }
    expect(performance.now() - t0).toBeLessThan(200);

    // 1. normalizeMicroSteps & generic_mecha on 100k spaces and 100k newlines (< 50ms each)
    for (const ch of [' ', '\n']) {
      const spamDesc = `FA-CORE${ch.repeat(100_000)}x2`;
      const ts1 = performance.now();
      const html = renderMicroStepsStripHTML({ step: '1-1', desc: spamDesc, parts: [['FA-CORE', '1', 1]] }, {}, { kitId: 'koto-fa001-stylet-xf3' });
      expect(performance.now() - ts1).toBeLessThan(50);
      expect(html).toContain('class="ms-strip"');

      const ts2 = performance.now();
      const svg = render2DAssemblyDiagramSVG(
        { step: '1-1', diagramKind: 'generic_mecha', desc: spamDesc, parts: [['FA-CORE', '1', 1]] },
        {},
        { kitId: 'koto-fa001-stylet-xf3', decalMode: 'none' }
      );
      expect(performance.now() - ts2).toBeLessThan(50);
      expect(svg.startsWith('<svg')).toBe(true);
    }

    // 2. normalizePickupTrays stragglers on 100k '(' and '(' + 'part'.repeat(25k) (< 50ms)
    const ts3 = performance.now();
    const cutSpam = renderRunnerCutMapSVG(
      {
        runner: 'A1',
        kitId: 'rx78-beyond-global',
        stragglers: [
          { parts: ['('.repeat(100_000)] },
          { parts: `(${'part'.repeat(25_000)}` },
        ],
      },
      {}
    );
    expect(performance.now() - ts3).toBeLessThan(50);
    expect(cutSpam.startsWith('<svg')).toBe(true);

    // 3. truncToPx on 40k ZWJ spam (< 50ms; was 11,820ms!)
    const ts4 = performance.now();
    const zwjSvg = render2DAssemblyDiagramSVG(
      { step: '1-1', diagramKind: 'generic_mecha', title: `${'\u200D'.repeat(40_000)}A${'B'.repeat(50)}`, parts: [['A', '1', 1]] },
      {},
      { kitId: 'rx78-beyond-global', decalMode: 'none' }
    );
    expect(performance.now() - ts4).toBeLessThan(50);
    expect(zwjSvg.startsWith('<svg')).toBe(true);
    pushXml('redos_zwj_safe', zwjSvg);
  });

  test('safeColor blocks CSS style= and SVG url(...) paint injection while accepting all valid CSS color formats', () => {
    const evilCssColor = 'red; background-image: url(https://evil.example/leak); position: fixed; inset: 0';
    const stripHtml = renderMicroStepsStripHTML(
      { step: '1-1', parts: ['X1(1)'], microSteps: [{ desc: 'Gắn X1(1)' }] },
      { X1: { color: evilCssColor, name: 'Test' } },
      { kitId: 'custom-color-kit' }
    );
    expect(stripHtml).toContain('background:#94a3b8;');
    expect(stripHtml).not.toContain('evil.example');
    expect(stripHtml).not.toContain('background-image');
    expect(stripHtml).not.toContain('position: fixed');
    expect(stripHtml).not.toContain('url(');
    pushXml('color_inject_blocked_strip', stripHtml, 'div');

    const accSvg = renderRunnerVisualCardSVG(
      'DECAL_EVIL',
      {
        id: 'custom-color-kit',
        accessories: [{ code: 'DECAL_EVIL', name: 'Decal', color: 'url(https://evil.example/p.svg#x)' }],
      },
      null
    );
    expect(accSvg).toContain('#64748b');
    expect(accSvg).not.toContain('evil.example');
    expect(accSvg).not.toContain('url(https://');
    pushXml('color_inject_blocked_acc', accSvg);

    // Positive valid CSS color formats accepted
    const validColors = [
      '#fff',
      '#1e293bff',
      'rgb(10, 20, 30)',
      'hsl(210, 50%, 40%)',
      'crimson',
      'var(--bp-accent, #E5482B)',
    ];
    for (const col of validColors) {
      const okHtml = renderMicroStepsStripHTML(
        { step: '1-1', parts: ['V1(1)'], microSteps: [{ desc: 'Gắn V1(1)' }] },
        { V1: { color: col, name: 'Valid' } },
        { kitId: 'custom-valid-colors' }
      );
      expect(okHtml).toContain(`background:${col};`);
    }
  });
});

// ============================================================================
// 9. ADVERSARIAL MULTI-KIT INPUTS & PROTOTYPE POLLUTION ON NEW OPTIONS
// ============================================================================

describe('R6-M3 • Group 9: Adversarial Multi-Kit Options & Prototype Pollution Hardening', () => {
  test('prototype keys, throwing getters, NaN coords, and hostile XML in new multi-kit options never throw or leak', () => {
    const hostile = 'Bad & <script>"\'</svg>';
    const throwingObj = {};
    Object.defineProperty(throwingObj, 'decalId', { get() { throw new Error('trap_boom'); } });
    Object.defineProperty(throwingObj, 'bx', { get() { throw new Error('bx_boom'); } });

    const protoKeys = ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty'];
    for (const pk of protoKeys) {
      const asm = render2DAssemblyDiagramSVG(
        { step: pk, title: hostile, diagramKind: pk, parts: [[pk, '1', 2]] },
        {},
        {
          kitId: pk,
          brandBadge: hostile,
          decalMode: 'step',
          showFooterPills: true,
          stepDecalOverlays: { [pk]: [null, undefined, throwingObj, { bx: NaN, by: Infinity, code: hostile, label: hostile }] },
          stepDecalNotes: { [pk]: hostile },
          internalDecalTraps: { [pk]: throwingObj },
        }
      );
      expect(asm.startsWith('<svg')).toBe(true);
      expect(asm).not.toContain('<script>');
      expect(asm).not.toMatch(/\bNaN\b/);
      expect(asm).not.toContain('Infinity');
      expect(asm).not.toContain('[object Object]');
      pushXml(`adv_asm_${pk}`, asm);

      const mdz = renderMasterDecalBlueprintSVG(pk, {}, {
        kitId: pk,
        kitCode: hostile,
        zones: [
          null,
          undefined,
          throwingObj,
          { id: pk, code: hostile, title: hostile, stepRefs: [pk], decalNumbers: [hostile], meshCount: NaN, teardownTip: hostile },
        ],
      });
      expect(mdz.startsWith('<svg')).toBe(true);
      expect(mdz).not.toContain('<script>');
      expect(mdz).not.toMatch(/\bNaN\b/);
      expect(mdz).not.toContain('[object Object]');
      pushXml(`adv_mdz_${pk}`, mdz);

      const card = renderRunnerVisualCardSVG(
        pk,
        {
          id: pk,
          code: hostile,
          runners: { [pk]: { color: hostile, name: hostile, pieceCount: Number.NaN } },
          accessories: [null, { code: pk, name: hostile, pieceLabel: hostile, color: hostile }],
          runnerVisualCrops: { [pk]: { sheet: pk, x: NaN, y: NaN, w: -5, h: 0 } },
        },
        { [pk]: hostile },
        { kitId: pk }
      );
      expect(card.startsWith('<svg')).toBe(true);
      expect(card).not.toContain('<script>');
      expect(card).not.toMatch(/\bNaN\b/);
      expect(card).not.toContain('[object Object]');
      pushXml(`adv_card_${pk}`, card);
    }
  });

  test('revoked Proxy, throwing Proxy, Symbol(), and throwing valueOf() never crash any numeric site, and Object.create(null) uppercase proto keys stay blocked', () => {
    const { proxy: revokedProxy, revoke } = Proxy.revocable({}, {});
    revoke();
    const throwingProxy = new Proxy({}, {
      get() { throw new Error('proxy_get_boom'); },
      getOwnPropertyDescriptor() { throw new Error('proxy_desc_boom'); },
    });
    const throwingValueOf = {
      valueOf() { throw new Error('valueOf_boom'); },
      toString() { throw new Error('toString_boom'); },
      [Symbol.toPrimitive]() { throw new Error('toPrimitive_boom'); },
    };
    const bombs = [revokedProxy, throwingProxy, Symbol('boom'), throwingValueOf];

    for (let i = 0; i < bombs.length; i++) {
      const b = bombs[i];
      const asm = render2DAssemblyDiagramSVG(
        { step: '1-2', diagramKind: 'funnel_blade', qtyMult: b, parts: [['A1', '1', 1]] },
        {},
        {
          kitId: 'bomb-kit',
          decalMode: 'step',
          stepDecalOverlays: { '1-2': [{ bx: b, by: b, tx: b, ty: b, code: '#1', label: 'Bomb' }] },
        }
      );
      expect(asm.startsWith('<svg')).toBe(true);
      expect(asm).not.toMatch(/\bNaN\b/);
      expect(asm).not.toContain('Infinity');
      pushXml(`bomb_asm_${i}`, asm);

      const mdz = renderMasterDecalBlueprintSVG('DZ-01', {}, {
        kitId: 'bomb-kit',
        zones: [{ id: 'DZ-01', code: 'HEAD-01', title: 'Head', meshCount: b, decalNumbers: ['#1'] }],
      });
      expect(mdz.startsWith('<svg')).toBe(true);
      expect(mdz).not.toMatch(/\bNaN\b/);
      pushXml(`bomb_mdz_${i}`, mdz);

      const cardFallback = renderRunnerVisualCardSVG(
        'A1',
        { id: 'bomb-kit', runners: { A1: { name: 'Bomb Runner', color: '#38bdf8', pieceCount: b } } },
        null
      );
      expect(cardFallback.startsWith('<svg')).toBe(true);
      expect(cardFallback).not.toMatch(/\bNaN\b/);
      pushXml(`bomb_card_fb_${i}`, cardFallback);

      const cardCrop = renderRunnerVisualCardSVG(
        'A1',
        {
          id: 'bomb-kit',
          runners: { A1: { name: 'Bomb Crop', color: '#38bdf8' } },
          runnerVisualCrops: { A1: { sheet: 's1', x: b, y: b, w: b, h: b, sheetW: b, sheetH: b } },
        },
        { s1: '/manuals/safe.webp' }
      );
      expect(cardCrop.startsWith('<svg')).toBe(true);
      expect(cardCrop).not.toMatch(/\bNaN\b/);
      expect(cardCrop).toContain('viewBox="0 0 160 160"');
      pushXml(`bomb_card_crop_${i}`, cardCrop);
    }

    // Object.create(null) uppercase proto-key guard (TOSTRING / VALUEOF / HASOWNPROPERTY)
    const nullRunners = Object.assign(Object.create(null), {
      TOSTRING: { name: 'BYPASSED_PROTO_GUARD', color: '#ff0000', pieceCount: 99 },
      VALUEOF: { name: 'BYPASSED_PROTO_GUARD', color: '#ff0000', pieceCount: 88 },
      HASOWNPROPERTY: { name: 'BYPASSED_PROTO_GUARD', color: '#ff0000', pieceCount: 77 },
    });
    for (const k of ['toString', 'valueOf', 'hasOwnProperty']) {
      const card = renderRunnerVisualCardSVG(k, { id: 'null-proto-kit', runners: nullRunners }, null);
      expect(card.startsWith('<svg')).toBe(true);
      expect(card).not.toContain('BYPASSED_PROTO_GUARD');
      expect(card).toContain('(0 mảnh)');
      pushXml(`null_proto_blocked_${k}`, card);
    }
  });

  test('decalCalloutBadge clamps tx/ty to [0,680]x[0,270] and renderRunnerVisualCardSVG clamps crop x/y/w/h/sheetW/sheetH', () => {
    const clampedDecal = render2DAssemblyDiagramSVG(
      { step: '1-2', diagramKind: 'generic_mecha', parts: [['A1', '1', 1]] },
      {},
      {
        kitId: 'clamp-kit',
        decalMode: 'step',
        stepDecalOverlays: { '1-2': [{ bx: -500, by: 9999, tx: -1e9, ty: 1e9, code: '#1', label: 'Extreme' }] },
      }
    );
    const circleMatch = clampedDecal.match(/class="svg-decal-callout"[\s\S]*?<circle cx="([\d.-]+)" cy="([\d.-]+)"/);
    expect(circleMatch).not.toBeNull();
    const tx = Number(circleMatch[1]);
    const ty = Number(circleMatch[2]);
    expect(tx).toBeGreaterThanOrEqual(0);
    expect(tx).toBeLessThanOrEqual(680);
    expect(ty).toBeGreaterThanOrEqual(0);
    expect(ty).toBeLessThanOrEqual(270);
    pushXml('clamped_decal_coords', clampedDecal);

    const clampedCrop = renderRunnerVisualCardSVG(
      'X1',
      {
        id: 'clamp-kit',
        runners: { X1: { name: 'Clamp Test', color: '#38bdf8' } },
        runnerVisualCrops: { X1: { sheet: 's1', x: -5, y: -10, w: 1e9, h: 1e9, sheetW: 1e9, sheetH: 1e9 } },
      },
      { s1: '/manuals/safe.webp' }
    );
    expect(clampedCrop).toContain('viewBox="0 0 100000 100000"');
    expect(clampedCrop).toContain('width="100000" height="100000"');
    pushXml('clamped_crop_viewbox', clampedCrop);
  });
});

// ============================================================================
// 10. STRICT PYTHON XML WELL-FORMEDNESS ACROSS ENTIRE MULTI-KIT MATRIX
// ============================================================================

describe('R6-M3 • Group 10: Strict Python ElementTree XML Validation Across Full Multi-Kit Matrix', () => {
  test('every generated multi-kit SVG and HTML fragment parses cleanly with zero XML syntax errors across all >=817 real-matrix SVGs', () => {
    expect(realStepXmlCount).toBe(642);
    expect(realCardXmlCount).toBe(133);
    expect(realMasterDecalXmlCount).toBe(42);
    expect(xmlBatch.length).toBeGreaterThanOrEqual(817);
    validateXmlStrings(xmlBatch);
  });
});
