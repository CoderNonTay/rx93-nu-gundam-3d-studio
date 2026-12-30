#!/usr/bin/env node
/**
 * Deterministic Multi-Kit Generator & Validator for Round 6 (R6-M1).
 *
 * Uses ONLY Node built-ins (node:fs, node:path, node:url) — zero npm imports,
 * zero imports from src/*.js — so BOTH `node scripts/build_r6_kits.mjs` AND
 * `/usr/local/bun/bin/bun scripts/build_r6_kits.mjs` produce byte-identical outputs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_KIT_PATH = path.join(ROOT_DIR, 'src', 'kit_complete.json');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const MANUALS_DIR = path.join(PUBLIC_DIR, 'manuals');
const KITS_OUT_DIR = path.join(PUBLIC_DIR, 'kits');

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

const REQUIRED_CATALOG_FIELDS = [
  'id', 'brand', 'origin', 'name', 'code',
  'scale', 'totalSteps', 'totalRunners', 'accentColor', 'dataPath'
];

const VALID_MATS = new Set([
  'armor', 'navy', 'frame', 'gold', 'metal',
  'clear_green', 'clear_pink', 'clear_cyan'
]);

// Exhaustive 32-element DIAGRAM_RENDERERS key set from src/manual2d.js
const VALID_DIAGRAM_KINDS = new Set([
  'head_core', 'head_shell', 'head_vfin',
  'torso_spine', 'torso_core', 'torso_armor', 'torso_vents',
  'arm_frame', 'arm_gauntlet', 'arm_hands', 'shoulder_pauldron', 'upper_combine',
  'waist_frame', 'waist_skirts',
  'leg_knee', 'leg_thigh', 'leg_calf', 'leg_foot', 'ms_combine',
  'backpack_core', 'backpack_verniers', 'backpack_hangers',
  'bazooka', 'rifle', 'saber', 'shield',
  'funnel_dock', 'funnel_blade', 'funnel_hinge', 'funnel_stack',
  'action_base', 'final_loadout'
]);

// ============================================================================
// 1. EXACT 6-SLOT ACTIVE DESK LRU OPTIMIZER (PORTED FROM optimize_96_steps.py)
// ============================================================================

function evaluateOrder(order, stepRunners) {
  const lastIdx = new Map();
  for (let i = 0; i < order.length; i += 1) {
    const rs = stepRunners[order[i]] || [];
    for (const r of rs) {
      lastIdx.set(r, i);
    }
  }

  let prevRunners = new Set();
  let deskLru = [];
  let directKeep = 0;
  let deskHits = 0;
  let boxFetches = 0;

  for (let i = 0; i < order.length; i += 1) {
    const rs = stepRunners[order[i]] || [];
    for (const r of rs) {
      if (prevRunners.has(r)) {
        directKeep += 1;
      } else if (deskLru.includes(r)) {
        deskHits += 1;
      } else {
        boxFetches += 1;
      }
    }

    for (const r of rs) {
      const idx = deskLru.indexOf(r);
      if (idx !== -1) deskLru.splice(idx, 1);
      if (lastIdx.get(r) > i) {
        deskLru.unshift(r);
      }
    }
    deskLru = deskLru.filter((r) => lastIdx.get(r) > i).slice(0, 6);
    if (rs.length > 0) {
      prevRunners = new Set(rs.filter((r) => lastIdx.get(r) > i));
    }
  }

  return {
    score: boxFetches * 10 - directKeep * 3 - deskHits,
    boxFetches,
    directKeep,
    deskHits
  };
}

function generatePermutations(items) {
  if (items.length <= 1) return [items.slice()];
  const result = [];
  for (let i = 0; i < items.length; i += 1) {
    const head = items[i];
    const rest = items.slice(0, i).concat(items.slice(i + 1));
    for (const tail of generatePermutations(rest)) {
      result.push([head, ...tail]);
    }
  }
  return result;
}

function optimizeEraOrder(eraSpecs, stepRunners) {
  const flatGroups = [];
  for (const eraSpec of eraSpecs) {
    for (const grp of eraSpec.groups) {
      flatGroups.push(grp);
    }
  }

  const bestPrefix = [];
  for (let gIdx = 0; gIdx < flatGroups.length; gIdx += 1) {
    const grp = flatGroups[gIdx];
    if (grp.length === 1) {
      bestPrefix.push(...grp[0]);
      continue;
    }

    const suffix = [];
    for (let nextIdx = gIdx + 1; nextIdx < flatGroups.length; nextIdx += 1) {
      for (const chain of flatGroups[nextIdx]) {
        suffix.push(...chain);
      }
    }

    let bestPerm = null;
    let bestEval = null;
    for (const perm of generatePermutations(grp)) {
      const cand = bestPrefix.slice();
      for (const chain of perm) {
        cand.push(...chain);
      }
      cand.push(...suffix);
      const ev = evaluateOrder(cand, stepRunners);
      const isBetter = !bestEval ||
        ev.boxFetches < bestEval.boxFetches ||
        (ev.boxFetches === bestEval.boxFetches && ev.score < bestEval.score);
      if (isBetter) {
        bestEval = ev;
        bestPerm = perm;
      }
    }
    for (const chain of bestPerm) {
      bestPrefix.push(...chain);
    }
  }
  return bestPrefix;
}

function computeStepWorkflow(sections, runners, eraSpecs) {
  const stepLookup = new Map();
  const origOrder = [];
  const stepRunners = {};

  for (const sec of sections) {
    for (const st of sec.steps) {
      const sid = st.step;
      stepLookup.set(sid, { sec, st });
      origOrder.push(sid);
      const uniqueRunners = Array.from(new Set((st.parts || []).map((p) => p[0]))).sort();
      stepRunners[sid] = uniqueRunners;
    }
  }

  const eraByStep = new Map();
  for (const eraSpec of eraSpecs) {
    for (const grp of eraSpec.groups) {
      for (const chain of grp) {
        for (const sid of chain) {
          eraByStep.set(sid, eraSpec.era);
        }
      }
    }
  }

  const optOrder = optimizeEraOrder(eraSpecs, stepRunners);
  const origEval = evaluateOrder(origOrder, stepRunners);
  const optEval = evaluateOrder(optOrder, stepRunners);

  const lastIdx = new Map();
  for (let i = 0; i < optOrder.length; i += 1) {
    for (const r of stepRunners[optOrder[i]]) {
      lastIdx.set(r, i);
    }
  }

  let prevRunners = new Set();
  let deskLru = [];
  const stepsOut = [];
  let totalPieces = 0;
  let totalRunnerUses = 0;

  for (let i = 0; i < optOrder.length; i += 1) {
    const sid = optOrder[i];
    const { sec, st } = stepLookup.get(sid);
    const byR = new Map();
    let stepPcs = 0;

    for (const [r, num, qty] of st.parts || []) {
      if (!byR.has(r)) byR.set(r, []);
      byR.get(r).push({ num: String(num), qty });
      stepPcs += qty;
      totalPieces += qty;
    }

    const used = Array.from(byR.keys()).sort();
    totalRunnerUses += used.length;

    const keepRunners = used.filter((r) => prevRunners.has(r));
    const deskRunners = used.filter((r) => !prevRunners.has(r) && deskLru.includes(r));
    const pickRunners = used.filter((r) => !prevRunners.has(r) && !deskLru.includes(r));
    const retireRunners = used.filter((r) => lastIdx.get(r) === i);

    const orderedRunners = [...keepRunners, ...deskRunners, ...pickRunners];
    const runnersBreakdown = orderedRunners.map((r) => {
      const rm = runners[r] || { name: r, color: '#cbd5e1' };
      const status = keepRunners.includes(r) ? 'keep' : (deskRunners.includes(r) ? 'desk' : 'pick');
      const partsList = byR.get(r);
      const totalCut = partsList.reduce((acc, p) => acc + p.qty, 0);
      return {
        runner: r,
        runnerName: rm.name,
        color: rm.color,
        status,
        isRetire: retireRunners.includes(r),
        totalCut,
        parts: partsList
      };
    });

    for (const r of used) {
      const idx = deskLru.indexOf(r);
      if (idx !== -1) deskLru.splice(idx, 1);
      if (lastIdx.get(r) > i) {
        deskLru.unshift(r);
      }
    }
    deskLru = deskLru.filter((r) => lastIdx.get(r) > i).slice(0, 6);
    if (used.length > 0) {
      prevRunners = new Set(used.filter((r) => lastIdx.get(r) > i));
    }

    stepsOut.push({
      seq: i + 1,
      step: sid,
      secId: sec.id,
      secCode: sec.code,
      secTitle: sec.name,
      era: eraByStep.get(sid) || 1,
      title: st.title,
      totalPcs: stepPcs,
      isCombineStep: Boolean(st.isCombineStep),
      keepRunners,
      deskRunners,
      pickRunners,
      retireRunners,
      runnersBreakdown
    });
  }

  const totalRunners = Object.keys(runners).length;
  const reductionVsNaivePct = totalRunnerUses > 0
    ? Number(((1 - optEval.boxFetches / totalRunnerUses) * 100).toFixed(1))
    : 0;

  return {
    order: optOrder,
    eras: eraSpecs.map((e) => ({ era: e.era, title: e.title })),
    stats: {
      totalSteps: optOrder.length,
      totalPieces,
      totalRunners,
      totalRunnerUses,
      origBoxFetches: origEval.boxFetches,
      optBoxFetches: optEval.boxFetches,
      directKeepHits: optEval.directKeep,
      deskReuseHits: optEval.deskHits,
      reusedTotal: optEval.directKeep + optEval.deskHits,
      reductionVsNaivePct,
      savedVsOrigOrder: origEval.boxFetches - optEval.boxFetches
    },
    steps: stepsOut
  };
}

function enrichRunnersLifecycle(runners, sections, stepWorkflow, explicitHubSet = null) {
  const pieceCount = new Map();
  const origPickups = new Map();
  const erasUsed = new Map();
  const retireStepId = new Map();
  const retirePhase = new Map();
  const boxFetches = new Map();

  for (const code of Object.keys(runners)) {
    pieceCount.set(code, 0);
    origPickups.set(code, 0);
    erasUsed.set(code, new Set());
    boxFetches.set(code, 0);
  }

  for (const sec of sections) {
    for (const st of sec.steps) {
      const seen = new Set();
      for (const [r, , qty] of st.parts || []) {
        if (!pieceCount.has(r)) continue;
        pieceCount.set(r, pieceCount.get(r) + qty);
        if (!seen.has(r)) {
          seen.add(r);
          origPickups.set(r, origPickups.get(r) + 1);
        }
      }
    }
  }

  for (const ws of stepWorkflow.steps) {
    for (const rb of ws.runnersBreakdown) {
      if (erasUsed.has(rb.runner)) {
        erasUsed.get(rb.runner).add(ws.era);
      }
    }
    for (const r of ws.pickRunners) {
      if (boxFetches.has(r)) {
        boxFetches.set(r, boxFetches.get(r) + 1);
      }
    }
    for (const r of ws.retireRunners) {
      retireStepId.set(r, ws.step);
      retirePhase.set(r, ws.era);
    }
  }

  const enriched = {};
  for (const [code, meta] of Object.entries(runners)) {
    const isHub = explicitHubSet
      ? explicitHubSet.has(code)
      : (typeof meta.isHub === 'boolean' ? meta.isHub : erasUsed.get(code).size >= 3);
    enriched[code] = {
      color: meta.color,
      name: meta.name,
      mat: meta.mat,
      isHub,
      retirePhase: retirePhase.get(code) ?? 1,
      retireStepId: retireStepId.get(code) ?? null,
      pieceCount: pieceCount.get(code) ?? 0,
      origPickups: origPickups.get(code) ?? 0,
      boxFetches: boxFetches.get(code) ?? 0
    };
  }
  return enriched;
}

// ============================================================================
// 2. RX-93 VERIFIED MIGRATION OVERLAYS (FROM sculptParts, manual2d, client)
// ============================================================================

const RX93_VERIFIED_OVERRIDES = {
  A1: { color: '#e7ecf3', mat: 'armor' },
  B1: { color: '#e7ecf3', mat: 'armor' },
  C2: { color: '#e7ecf3', mat: 'armor' },
  D2: { color: '#e0e6ef', mat: 'armor' },
  E2: { color: '#e7ecf3', mat: 'armor' },
  A5: { color: '#cdd6e3', mat: 'armor' },
  B2: { color: '#c3cddc', mat: 'armor' },
  E3: { color: '#a4b0c0', mat: 'armor' },
  A2: { color: '#1e232c', mat: 'navy' },
  A4: { color: '#212733', mat: 'navy' },
  A6: { color: '#252c38', mat: 'navy' },
  A7: { color: '#1b2029', mat: 'navy' },
  B4: { color: '#1f2530', mat: 'navy' },
  C3: { color: '#1e232c', mat: 'navy' },
  C4: { color: '#232a36', mat: 'navy' },
  E1: { color: '#1e242e', mat: 'navy' },
  E6: { color: '#1b2029', mat: 'navy' },
  F1: { color: '#1a1f27', mat: 'navy' },
  F2: { color: '#232934', mat: 'navy' },
  G1: { color: '#eb7a1c', mat: 'gold' },
  E4: { color: '#eb7a1c', mat: 'gold' },
  E5: { color: '#e06e14', mat: 'gold' },
  A3: { color: '#454e5d', mat: 'frame' },
  A8: { color: '#3a4250', mat: 'frame' },
  A9: { color: '#323a46', mat: 'frame' },
  B3: { color: '#3c4452', mat: 'frame' },
  C1: { color: '#353d4a', mat: 'frame' },
  C5: { color: '#485161', mat: 'frame' },
  C6: { color: '#414a58', mat: 'frame' },
  D1: { color: '#38404d', mat: 'frame' },
  D3: { color: '#303743', mat: 'frame' },
  G3: { color: '#404957', mat: 'frame' },
  G4: { color: '#4c5565', mat: 'frame' },
  G2: { color: '#e2e8f0', mat: 'metal' },
  G5: { color: '#10b981', mat: 'clear_green' },
  G6: { color: '#fb7185', mat: 'clear_pink' },
  F3: { color: '#bae6fd', mat: 'clear_cyan' }
};

const RX93_ACCESSORIES = [
  {
    code: 'BASE',
    category: 'accessory',
    name: 'Đế Bát Giác Trưng Bày Action Base',
    color: '#334155',
    isHub: false,
    retirePhase: 'accessory',
    retireStationId: 'ST-21',
    retireStepId: '12-1',
    pieceCount: 1,
    pieceLabel: '1 tấm đế',
    firstStep: '12-1',
    origPickups: 1,
    boxFetches: 1,
    sheet: 'runners_d',
    note: 'Trang 4 H2-C1 • Bệ đế bát giác Action Base đúc rời nguyên tấm (1 tấm phụ kiện)'
  },
  {
    code: 'PE_A47',
    category: 'accessory',
    name: 'Tấm Kim Loại Khắc Quang Học Photo-Etch A47 (1–22, A, B)',
    color: '#EAB308',
    isHub: false,
    retirePhase: 'accessory',
    retireStationId: 'ST-14',
    retireStepId: '6-6',
    pieceCount: 24,
    pieceLabel: '24 chi tiết PE',
    firstStep: '6-6',
    origPickups: 1,
    boxFetches: 1,
    sheet: 'runners_d',
    note: 'Trang 4 H2-C2 • Tấm kim loại khắc axit vàng đồng Photo-Etch A47 (mã 1–22, A, B)'
  },
  {
    code: 'DECAL',
    category: 'accessory',
    name: 'Tờ Decal Nước Water-Slide & Sticker Mắt Kép #1–181',
    color: '#38BDF8',
    isHub: false,
    retirePhase: 'accessory',
    retireStationId: 'ST-21',
    retireStepId: '12-3',
    pieceCount: 181,
    pieceLabel: '181 mã tem',
    firstStep: '1-1',
    origPickups: 1,
    boxFetches: 1,
    sheet: 'runners_d',
    note: 'Trang 4 H3-C1 • Tờ Decal nước Water-slide GK & sticker mắt kim loại (#1–#181)'
  }
];

const RX93_MANUAL_PAGES = [
  { num: 1,  key: 'cover',                 group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',          title: "Bìa Kit Màu — Farmer's Creation 1/100 RX-93 Double Fin Funnel", firstStep: '12-3', isCover: true },
  { num: 2,  key: 'runners_a',             group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',          title: 'Sơ Đồ Khung Nhựa Runner (Trang 1: A1 – A9)',                    firstStep: '1-1' },
  { num: 3,  key: 'runners_b',             group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',          title: 'Sơ Đồ Khung Nhựa Runner (Trang 2: B1 – C6)',                    firstStep: '2-1' },
  { num: 4,  key: 'runners_c',             group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',          title: 'Sơ Đồ Khung Nhựa Runner (Trang 3: D1 – G6)',                    firstStep: '5-1' },
  { num: 5,  key: 'runners_d',             group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',          title: 'Sơ Đồ Runner G3–G6, Đế Base, Photo-Etch A47 & Tờ Decal 1–181',  firstStep: '11-1' },
  { num: 6,  key: 'sec1',                  group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 1: Đầu RX-93 ν Gundam (Bước 1-1 → 1-3)',                    firstStep: '1-1' },
  { num: 7,  key: 'sec2_01_03',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 2: Ngực & Buồng Lái (Bước 2-1 → 2-3)',                      firstStep: '2-1' },
  { num: 8,  key: 'sec2_04_08',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 2: Giáp Ngực & Khớp Vai (Bước 2-4 → 2-8)',                  firstStep: '2-4' },
  { num: 9,  key: 'sec2_09_10_sec3_02',    group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 2–3: Hoàn Thiện Thân Trên & Khởi Đầu Tay (2-9 → 3-2)',      firstStep: '2-9' },
  { num: 10, key: 'sec3_03_07',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 3: Khung Cánh Tay & Khuỷu Tay (Bước 3-3 → 3-7)',            firstStep: '3-3' },
  { num: 11, key: 'sec3_08_11',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 3: Cẳng Tay, Bao Beam Saber & Bàn Tay (Bước 3-8 → 3-11)',   firstStep: '3-8' },
  { num: 12, key: 'sec3_12_15',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 3: Cụm Giáp Vai Nhiều Lớp GK (Bước 3-12 → 3-15)',           firstStep: '3-12' },
  { num: 13, key: 'sec3_16_sec4_01',       group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 3–4: Hợp Thể Thân Trên (3-16) & Trục Háng (4-1)',           firstStep: '3-16' },
  { num: 14, key: 'sec4_02_04',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 4: Khung Xương Chậu & Lõi Eo (Bước 4-2 → 4-4)',             firstStep: '4-2' },
  { num: 15, key: 'sec4_05_08',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 4: Giáp Váy Trước & Sau (Bước 4-5 → 4-8)',                  firstStep: '4-5' },
  { num: 16, key: 'sec4_09_10_sec5_01_02', group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 4–5: Treo Giáp Váy (4-9, 4-10) & Khung Đùi (5-1, 5-2)',     firstStep: '4-9' },
  { num: 17, key: 'sec5_03_05',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 5: Giáp Đùi & Khớp Gối Đôi (Bước 5-3 → 5-5)',               firstStep: '5-3' },
  { num: 18, key: 'sec5_06_08',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 5: Xương Ống Chân & Piston Thủy Lực (Bước 5-6 → 5-8)',      firstStep: '5-6' },
  { num: 19, key: 'sec5_09_12',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 5: Cánh Phản Lực Bắp Chân & Bàn Chân (Bước 5-9 → 5-12)',    firstStep: '5-9' },
  { num: 20, key: 'sec5_13_14',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit', title: 'Mục 5: Khớp Cổ Chân (5-13) & Hợp Thể Mobile Suit (5-14)',       firstStep: '5-13' },
  { num: 21, key: 'sec6_01_05',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 6: Khung Lõi Backpack (Bước 6-1 → 6-5)',                    firstStep: '6-1' },
  { num: 22, key: 'sec6_06_09',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 6: Vỏ Giáp & Ngàm Treo Funnel (Bước 6-6 → 6-9)',            firstStep: '6-6' },
  { num: 23, key: 'sec6_10_12',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 6: 4 Loa Vernier & Lắp Backpack (Bước 6-10 → 6-12)',        firstStep: '6-10' },
  { num: 24, key: 'sec7_01_02',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 7: Nòng & Thân New Hyper Bazooka (Bước 7-1 → 7-2)',         firstStep: '7-1' },
  { num: 25, key: 'sec7_03_05',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 7: Tay Cầm & Ốp Giáp Bazooka (Bước 7-3 → 7-5)',             firstStep: '7-3' },
  { num: 26, key: 'sec7_06_08',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 7: Băng Đạn & Gắn Bazooka Lên Lưng (Bước 7-6 → 7-8)',       firstStep: '7-6' },
  { num: 27, key: 'sec8_01_03',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 8: Lõi Súng Trường Beam Rifle (Bước 8-1 → 8-3)',            firstStep: '8-1' },
  { num: 28, key: 'sec8_04_06_sec9',       group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 8–9: Hoàn Thiện Beam Rifle (8-4..8-6) & Beam Saber (9-1)',  firstStep: '8-4' },
  { num: 29, key: 'sec10_01_03',           group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 10: Khung Lõi Khiên GK Ver.CMM (Bước 10-1 → 10-3)',         firstStep: '10-1' },
  { num: 30, key: 'sec10_04_07',           group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 10: 4 Tên Lửa, Pháo Beam & Gắn Khiên (Bước 10-4 → 10-7)',   firstStep: '10-4' },
  { num: 31, key: 'sec11_01_03',           group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 11: Lõi Cánh 12 Double Fin Funnel (Bước 11-1 → 11-3)',      firstStep: '11-1' },
  { num: 32, key: 'sec11_04_06',           group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 11: Giáp Cánh & Khớp Gập Chữ C Cam (Bước 11-4 → 11-6)',     firstStep: '11-4' },
  { num: 33, key: 'sec11_07',              group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 11: Khóa Khớp & Liên Kết Cụm 6+6 Funnel (Bước 11-7)',       firstStep: '11-7' },
  { num: 34, key: 'sec12_01',              group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 12: Đế Trưng Bày Bát Giác Action Base (Bước 12-1)',         firstStep: '12-1' },
  { num: 35, key: 'sec12_02',              group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 12: Ngàm Chốt Đế & Trang Bị Vũ Khí (Bước 12-2)',            firstStep: '12-2' },
  { num: 36, key: 'sec12_03',              group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 12: Xếp Cánh 6+6 Double Fin Funnel (Bước 12-3)',            firstStep: '12-3' },
  { num: 37, key: 'sec12_03b',             group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí', title: 'Mục 12: Gắn Thanh Đỡ Trong Suốt & Trưng Bày Full-Loadout',      firstStep: '12-3' }
];

const RX93_RUNNER_VISUAL_CROPS = {
  A1: { code: 'A1', label: 'Trắng Giáp Chính', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 44, y: 62, w: 148, h: 162, xPct: 8.09, yPct: 8.53, wPct: 27.21, hPct: 22.28, note: 'Trang 1 H1-C1 • Giáp trắng chính (24 mảnh / 24 mã)' },
  A2: { code: 'A2', label: 'Xanh Đen Ngực', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 192, y: 48, w: 126, h: 163, xPct: 35.29, yPct: 6.6, wPct: 23.16, hPct: 22.42, note: 'Trang 1 H1-C2 • Giáp xanh đen ngực (17 mảnh / 17 mã)' },
  A3: { code: 'A3', label: 'Xám Khung Thân', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 323, y: 47, w: 157, h: 168, xPct: 59.38, yPct: 6.46, wPct: 28.86, hPct: 23.11, note: 'Trang 1 H1-C3 • Khung xám thân trên (29 mảnh / 28 mã)' },
  A4: { code: 'A4', label: 'Xanh Đen Eo', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 29, y: 234, w: 148, h: 182, xPct: 5.33, yPct: 32.19, wPct: 27.21, hPct: 25.03, note: 'Trang 1 H2-C1 • Giáp xanh đen eo & váy (21 mảnh / 21 mã)' },
  A5: { code: 'A5', label: 'Xám Sáng Phân Mảng', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 176, y: 319, w: 156, h: 104, xPct: 32.35, yPct: 43.88, wPct: 28.68, hPct: 14.31, note: 'Trang 1 H2-Giữa dưới • Xám sáng phân mảng (34 mảnh • vỉ đôi đối xứng)' },
  A6: { code: 'A6', label: 'Xanh Đậm Viền Vai', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 180, y: 215, w: 151, h: 104, xPct: 33.09, yPct: 29.57, wPct: 27.76, hPct: 14.31, note: 'Trang 1 H2-Giữa trên • Xanh đậm viền vai (18 mảnh / 11 mã)' },
  A7: { code: 'A7', label: 'Xanh Đen Backpack', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 24, y: 417, w: 144, h: 105, xPct: 4.41, yPct: 57.36, wPct: 26.47, hPct: 14.44, note: 'Trang 1 H3-C1 • Vỏ xanh đen chữ L Backpack (11 mảnh / 11 mã)' },
  A8: { code: 'A8', label: 'Gunmetal Khung Tay', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 176, y: 319, w: 156, h: 104, xPct: 32.35, yPct: 43.88, wPct: 28.68, hPct: 14.31, note: 'Trang 1 H2-Giữa dưới • Gunmetal khung tay đúp (32 mảnh / 16 mã • sách gốc gộp khung A5)' },
  A9: { code: 'A9', label: 'Gunmetal Bàn Tay', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 343, y: 220, w: 157, h: 201, xPct: 63.05, yPct: 30.26, wPct: 28.86, hPct: 27.65, note: 'Trang 1 H2-C3 • Gunmetal cặp bàn tay & khớp (15 mảnh / 15 mã)' },
  B1: { code: 'B1', label: 'Trắng Giáp Chân', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 343, y: 438, w: 157, h: 226, xPct: 63.05, yPct: 60.25, wPct: 28.86, hPct: 31.09, note: 'Trang 1 H3-C3 • Giáp trắng chân loe (36 mảnh • 2 vỉ cho 2 chân)' },
  B2: { code: 'B2', label: 'Xám Lạnh Giáp Đùi', category: 'runner', sheet: 'runners_a', sheetW: 544, sheetH: 727, x: 174, y: 434, w: 154, h: 218, xPct: 31.99, yPct: 59.7, wPct: 28.31, hPct: 29.99, note: 'Trang 1 H3-C2 • Giáp xám lạnh đùi & ống quyển (48 mảnh • 2 vỉ cho 2 chân)' },
  B3: { code: 'B3', label: 'Gunmetal Khung Chân', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 54, y: 70, w: 140, h: 160, xPct: 9.09, yPct: 9.74, wPct: 23.57, hPct: 22.25, note: 'Trang 2 H1-C1 • Gunmetal khung xương chân (28 mảnh • 2 vỉ cho 2 chân)' },
  B4: { code: 'B4', label: 'Xanh Đen Bàn Chân', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 218, y: 70, w: 148, h: 82, xPct: 36.7, yPct: 9.74, wPct: 24.92, hPct: 11.4, note: 'Trang 2 H1-Giữa trên • Xanh đen bàn chân (24 mảnh • 2 vỉ cho 2 chân)' },
  C1: { code: 'C1', label: 'Gunmetal Thân Súng', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 393, y: 68, w: 123, h: 123, xPct: 66.16, yPct: 9.46, wPct: 20.71, hPct: 17.11, note: 'Trang 2 H1-C3 • Gunmetal 2 nửa thân súng Beam Rifle (4 mảnh / 4 mã)' },
  C2: { code: 'C2', label: 'Trắng Mặt Khiên', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 43, y: 244, w: 157, h: 188, xPct: 7.24, yPct: 33.94, wPct: 26.43, hPct: 26.15, note: 'Trang 2 H2-C1 • Mặt trắng lớn Khiên chắn GK (18 mảnh / 18 mã)' },
  C3: { code: 'C3', label: 'Xanh Đen Giữa Khiên', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 215, y: 161, w: 153, h: 72, xPct: 36.2, yPct: 22.39, wPct: 25.76, hPct: 10.01, note: 'Trang 2 H1-Giữa dưới • Sống xanh đen giữa Khiên (8 mảnh / 8 mã)' },
  C4: { code: 'C4', label: 'Xanh Đen Hốc Đẩy', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 217, y: 254, w: 157, h: 196, xPct: 36.53, yPct: 35.33, wPct: 26.43, hPct: 27.26, note: 'Trang 2 H2-C2 • Vỏ xanh đen hốc đẩy Backpack & Khiên (27 mảnh / 25 mã)' },
  C5: { code: 'C5', label: 'Xám Chi Tiết Vũ Khí', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 388, y: 195, w: 161, h: 187, xPct: 65.32, yPct: 27.12, wPct: 27.1, hPct: 26.01, note: 'Trang 2 H2-C3 trên • Xám lõi vũ khí & ống phóng khiên (25 mảnh / 24 mã)' },
  C6: { code: 'C6', label: 'Xám Khớp Vòng & Đế', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 390, y: 389, w: 166, h: 102, xPct: 65.66, yPct: 54.1, wPct: 27.95, hPct: 14.19, note: 'Trang 2 H2-C3 dưới • Xám vòng khớp & gá treo Funnel (21 mảnh / 5 mã)' },
  D1: { code: 'D1', label: 'Xám Đậm Thân Bazooka', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 37, y: 460, w: 161, h: 224, xPct: 6.23, yPct: 63.98, wPct: 27.1, hPct: 31.15, note: 'Trang 2 H3-C1 • Xám đậm hộp khóa nòng Hyper Bazooka (17 mảnh / 17 mã)' },
  D2: { code: 'D2', label: 'Trắng Nòng Bazooka', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 214, y: 470, w: 174, h: 214, xPct: 36.03, yPct: 65.37, wPct: 29.29, hPct: 29.76, note: 'Trang 2 H3-C2 • Ống nòng trắng Hyper Bazooka (20 mảnh / 19 mã)' },
  D3: { code: 'D3', label: 'Gunmetal Ống Phóng', category: 'runner', sheet: 'runners_b', sheetW: 594, sheetH: 719, x: 397, y: 527, w: 164, h: 121, xPct: 66.84, yPct: 73.3, wPct: 27.61, hPct: 16.83, note: 'Trang 2 H3-C3 • Gunmetal loa đuôi ống phóng Bazooka (11 mảnh / 11 mã)' },
  E1: { code: 'E1', label: 'Xám Lõi Fin Funnel', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 47, y: 54, w: 117, h: 166, xPct: 8.59, yPct: 7.25, wPct: 21.39, hPct: 22.28, note: 'Trang 3 H1-C1 • Thanh xám lõi cánh Fin Funnel (24 mảnh • nhiều vỉ lặp cho 12 cánh)' },
  E2: { code: 'E2', label: 'Trắng Cánh Fin Funnel', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 376, y: 48, w: 150, h: 179, xPct: 68.74, yPct: 6.44, wPct: 27.42, hPct: 24.03, note: 'Trang 3 H1-C3 • Bản cánh trắng dài Fin Funnel (96 mảnh • nhiều vỉ lặp cho 12 cánh)' },
  E3: { code: 'E3', label: 'Xám Bản Lề Funnel', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 190, y: 48, w: 155, h: 158, xPct: 34.73, yPct: 6.44, wPct: 28.34, hPct: 21.21, note: 'Trang 3 H1-C2 • Khớp bản lề chữ H/C Fin Funnel (84 mảnh • nhiều vỉ lặp cho 12 cánh)' },
  E4: { code: 'E4', label: 'Vàng Cam Lõi Đẩy', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 41, y: 239, w: 130, h: 197, xPct: 7.5, yPct: 32.08, wPct: 23.77, hPct: 26.44, note: 'Trang 3 H2-C1 • Lõi vàng cam hốc phản lực Funnel (80 mảnh / 10 mã)' },
  E5: { code: 'E5', label: 'Vàng Giáp Phản Lực', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 195, y: 227, w: 149, h: 209, xPct: 35.65, yPct: 30.47, wPct: 27.24, hPct: 28.05, note: 'Trang 3 H2-C2 • Ốp vàng giáp phản lực (40 mảnh / 9 mã)' },
  E6: { code: 'E6', label: 'Đen Khóa Đầu Funnel', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 380, y: 220, w: 146, h: 112, xPct: 69.47, yPct: 29.53, wPct: 26.69, hPct: 15.03, note: 'Trang 3 H2-C3 trên • Ngàm đen khóa đầu Fin Funnel (36 mảnh / 2 mã)' },
  F1: { code: 'F1', label: 'Đen Trụ Action Base', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 393, y: 332, w: 133, h: 218, xPct: 71.85, yPct: 44.56, wPct: 24.31, hPct: 29.26, note: 'Trang 3 H2-C3 dưới • Ray trụ đen khóa cóc Action Base (9 mảnh / 9 mã)' },
  F2: { code: 'F2', label: 'Đen Tay Đỡ Đế', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 38, y: 473, w: 156, h: 233, xPct: 6.95, yPct: 63.49, wPct: 28.52, hPct: 31.28, note: 'Trang 3 H3-C1 • Hai má trụ đỡ đen & thanh chống đế (6 mảnh / 6 mã)' },
  F3: { code: 'F3', label: 'Trong Suốt Thanh Bay', category: 'runner', sheet: 'sec12_03b', sheetW: 522, sheetH: 780, x: 56, y: 32, w: 178, h: 282, xPct: 10.73, yPct: 4.1, wPct: 34.1, hPct: 36.15, note: 'Trang cuối sec12_03b • Túi thanh giá đỡ bay trong suốt rời F3①–③ (10 mảnh / 3 mã)' },
  G1: { code: 'G1', label: 'Vàng V-Fin & Khe Gió', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 214, y: 470, w: 152, h: 230, xPct: 39.12, yPct: 63.09, wPct: 27.79, hPct: 30.87, note: 'Trang 3 H3-C2 • Vàng kim sừng V-Fin 4 nhánh & khe gió ngực (45 mảnh / 37 mã)' },
  G2: { code: 'G2', label: 'Bạc Kim Loại Vernier', category: 'runner', sheet: 'runners_c', sheetW: 547, sheetH: 745, x: 382, y: 563, w: 144, h: 130, xPct: 69.84, yPct: 75.57, wPct: 26.33, hPct: 17.45, note: 'Trang 3 H3-C3 • Bạc kim loại loa chuông Vernier & piston (44 mảnh / 18 mã)' },
  G3: { code: 'G3', label: 'Xám Khớp Trục Chịu Lực', category: 'runner', sheet: 'runners_d', sheetW: 655, sheetH: 864, x: 34, y: 38, w: 148, h: 158, xPct: 5.19, yPct: 4.4, wPct: 22.6, hPct: 18.29, note: 'Trang 4 H1-C1 • Nhựa xám chịu lực trục khớp lớn (23 mảnh / 15 mã)' },
  G4: { code: 'G4', label: 'Xám Khớp Cầu & Kẹp', category: 'runner', sheet: 'runners_d', sheetW: 655, sheetH: 864, x: 226, y: 37, w: 152, h: 159, xPct: 34.5, yPct: 4.28, wPct: 23.21, hPct: 18.4, note: 'Trang 4 H1-C2 • Nhựa xám khớp cầu & kẹp chữ H Funnel (30 mảnh / 12 mã)' },
  G5: { code: 'G5', label: 'Xanh Lục Psycho/Mắt', category: 'runner', sheet: 'runners_d', sheetW: 655, sheetH: 864, x: 409, y: 34, w: 112, h: 118, xPct: 62.44, yPct: 3.94, wPct: 17.1, hPct: 13.66, note: 'Trang 4 H1-C3 • Nhựa trong xanh lục mắt kép & cảm biến Psycho (15 mảnh / 9 mã)' },
  G6: { code: 'G6', label: 'Hồng Trong Beam Saber', category: 'runner', sheet: 'runners_d', sheetW: 655, sheetH: 864, x: 538, y: 36, w: 90, h: 126, xPct: 82.14, yPct: 4.17, wPct: 13.74, hPct: 14.58, note: 'Trang 4 H1-C4 • Nhựa trong hồng tia hiệu ứng Beam Saber (7 mảnh / 7 mã)' },
  BASE: { code: 'BASE', label: 'Đế Bát Giác Action Base', category: 'accessory', sheet: 'runners_d', sheetW: 655, sheetH: 864, x: 34, y: 218, w: 202, h: 192, xPct: 5.19, yPct: 25.23, wPct: 30.84, hPct: 22.22, note: 'Trang 4 H2-C1 • Bệ đế bát giác Action Base đúc rời nguyên tấm (1 tấm phụ kiện)' },
  PE_A47: { code: 'PE_A47', label: 'Tấm Kim Loại Photo-Etch A47', category: 'accessory', sheet: 'runners_d', sheetW: 655, sheetH: 864, x: 242, y: 215, w: 266, h: 122, xPct: 36.95, yPct: 24.88, wPct: 40.61, hPct: 14.12, note: 'Trang 4 H2-C2 • Tấm kim loại khắc axit vàng đồng Photo-Etch A47 (mã 1–22, A, B)' },
  DECAL: { code: 'DECAL', label: 'Tờ Decal Nước 1–181', category: 'accessory', sheet: 'runners_d', sheetW: 655, sheetH: 864, x: 30, y: 426, w: 240, h: 286, xPct: 4.58, yPct: 49.31, wPct: 36.64, hPct: 33.1, note: 'Trang 4 H3-C1 • Tờ Decal nước Water-slide GK & sticker mắt kim loại (#1–#181)' }
};

const RX93_DECAL_ZONES = [
  {
    id: 'DZ-01',
    code: 'HEAD-01',
    sculptCode: 'HEAD_OPTICS',
    title: 'Cụm Đầu & Lõi Mắt Kép',
    step: '1-1',
    stepRefs: ['1-1', '1-3'],
    decalNumbers: ['#181', '#179', '#180'],
    meshCount: 4,
    teardownTip: 'NGOẠI LỆ LÕI KÍN: Sticker mắt kép ánh kim #181 nằm chìm trong mặt nạ A1⑦ & vỏ mũ A1⑬/⑭ nên PHẢI dán ngay từ Bước 1-1! Khi dán lượt cuối chỉ cần nhấc nhẹ nắp sống đỉnh đầu A1⑨ để dán foil camera trán #179 & gáy #180 (cẩn thận sừng V-Fin G1㉖).',
    tip: 'Sticker mắt kép #181 nằm kẹp kín dưới mặt nạ A1(7) — bắt buộc dán ngay ở Bước 1-1 trước khi đóng vỏ mũ đầu; #179 (trán) và #180 (gáy) dán ngoài nắp mào A1(9).',
    target: [0.00, 8.52, 0.18],
    camPos: [0.34, 8.46, 1.88],
    sheetRef: 'runners_d',
    manualScanPage: 'sec1'
  },
  {
    id: 'DZ-02',
    code: 'CHEST-02',
    sculptCode: 'CHEST_LOND_BELL',
    title: 'Giáp Ngực & Khoang Lái LOND BELL',
    step: '2-9',
    stepRefs: ['2-9'],
    decalNumbers: ['#147–150', '#1–13'],
    meshCount: 2,
    teardownTip: 'Rút đầu và 2 tay khỏi khớp vai để lộ mặt phẳng Midnight Navy A2⑮ (Trái) & A2⑯ (Phải). Căn mép trên tem trắng/cam RX-93 LOND BELL (#147/#149) và E.F.S.F. UNIT 01 (#148/#150) song song gờ hốc tản nhiệt vàng G1⑩/⑪, chấm Mark Softer ôm sát gờ vát GK.',
    tip: 'Căn song song 2 cụm chữ trắng-cam RX-93 LOND BELL (ngực trái A2(16)) và E.F.S.F. UNIT 01 (ngực phải A2(15)) theo mép trên vỉ tản nhiệt cam G1.',
    target: [0.00, 7.42, 0.56],
    camPos: [0.28, 7.95, 3.55],
    sheetRef: 'runners_d',
    manualScanPage: 'cover'
  },
  {
    id: 'DZ-03',
    code: 'ARMS-03',
    sculptCode: 'SHOULDERS_ARMS',
    title: 'Đôi Giáp Vai GK & Cánh Tay',
    step: '3-12',
    stepRefs: ['3-12'],
    decalNumbers: ['#136–137', '#148', '#151', '#18–45'],
    meshCount: 4,
    teardownTip: 'Tháo rời nguyên cụm 2 tay + giáp vai khỏi trục ngực. Vai Trái A5⑨ dán huy hiệu Kỳ Lân chữ A Amuro (#136 trước, #137 sau); Vai Phải A5⑦ dán E.F.S.F. AE•01 (#148/#151). Các tem micro-caution #18–45 chia đều lên mép vát vai và giáp cẳng tay A5⑭.',
    tip: 'Rút rời 2 cánh tay khỏi trục ngực để đặt phẳng giáp vai xuống bàn: Vai Trái A5(9) dán Kỳ Lân chữ A Amuro (#136/#137), Vai Phải A5(7) dán E.F.S.F. AE•01 (#148/#151).',
    target: [0.00, 7.68, 0.12],
    camPos: [0.45, 8.05, 9.25],
    sheetRef: 'runners_d',
    manualScanPage: 'cover'
  },
  {
    id: 'DZ-04',
    code: 'SKIRT-F04',
    sculptCode: 'FRONT_SKIRTS',
    title: 'Giáp Váy Trước Bất Đối Xứng',
    step: '4-8',
    stepRefs: ['4-8'],
    decalNumbers: ['#138', '#140', '#149', '#152', '#46–52'],
    meshCount: 2,
    teardownTip: 'Bẻ nhẹ khớp bi hoặc nhấc 2 tấm váy trước khỏi khung eo để đặt nằm phẳng trên thảm. Váy trước Trái A1⑫ dán huy hiệu chữ A & ν-93 (#138, #140); Váy trước Phải A1⑪ dán RX-93 E.F.S.F. (#149, #152) và dải cảnh báo #46–52 sát khe đẩy vàng G1⑥/⑦.',
    tip: 'Váy trước RX-93 thiết kế bất đối xứng chuẩn Ver.Ka: tấm trái A1(12) (có khối cảm biến A4(5)) dán chữ A ν-93 (#138), tấm phải A1(11) dán RX-93 E.F.S.F. (#149).',
    target: [0.00, 5.34, 0.58],
    camPos: [0.18, 5.56, 3.25],
    sheetRef: 'runners_d',
    manualScanPage: 'cover'
  },
  {
    id: 'DZ-05',
    code: 'SKIRT-S05',
    sculptCode: 'SIDE_REAR_SKIRTS',
    title: 'Giáp Váy Hông & Sau Thruster',
    step: '4-9',
    stepRefs: ['4-9'],
    decalNumbers: ['#53–58'],
    meshCount: 2,
    teardownTip: 'Xoay ngang hoặc tháo 2 cụm giáp váy hông A5⑬ để dán cặp tem tam giác đỏ ! CAUTION THRUSTER VENT (#53–56) chính giữa mảng xám phân lớp, sau đó bổ sung cặp stencil hốc thoát nhiệt #57–58 ở mép dưới giáp váy sau A4④.',
    tip: 'Bẻ ngang hoặc tháo nhẹ 2 cánh giáp váy hông A5(13) để dán cân tâm tem cảnh báo tam giác đỏ CAUTION THRUSTER VENT (#53–58) ngay dưới khe xả cam E5(2).',
    target: [-1.14, 5.42, -0.04],
    camPos: [-3.65, 5.35, -1.45],
    sheetRef: 'runners_d',
    manualScanPage: 'cover'
  },
  {
    id: 'DZ-06',
    code: 'SHIN-06',
    sculptCode: 'SHIN_PSYCHO',
    title: 'Giáp Ống Quyển Trước Psycho-Frame',
    step: '5-9',
    stepRefs: ['5-9'],
    decalNumbers: ['#59–60', '#128–135'],
    meshCount: 2,
    teardownTip: 'Rút đôi chân khỏi trục đùi G4⑫. Gập nhẹ khớp gối trượt để lộ trọn đỉnh giáp gối và sống ống quyển trước B2⑮: dán cặp chữ V đỏ-cam #128–135 ôm đỉnh gối và stencil ν-93 PSYCHO FRAME (#59–60) ngay phía trên khe cam mặt trước ống quyển.',
    tip: 'Dán stencil ν-93 PSYCHO FRAME (#59–60, #128–135) dọc sống giữa giáp ống quyển trước B2(15), chấm nhẹ Mr. Mark Softer để tem ôm sát gân vát chữ V.',
    target: [0.00, 2.64, 0.48],
    camPos: [0.36, 2.82, 4.55],
    sheetRef: 'runners_d',
    manualScanPage: 'cover'
  },
  {
    id: 'DZ-07',
    code: 'CALF-07',
    sculptCode: 'OUTER_CALVES',
    title: 'Má Ngoài Bắp Chân Loe Bell-Bottom',
    step: '5-7',
    stepRefs: ['5-7'],
    decalNumbers: ['#61–78'],
    meshCount: 2,
    teardownTip: 'Đặt từng chân nằm nghiêng trên khăn mềm để mặt cong loe má ngoài B1⑪ hướng thẳng lên trên. Dán cụm stencil RX-93 LOND BELL (#61–70) ở phần phình giữa, tem NO STEP ▲ (#71–75) sát viền loe cổ chân và #76–78 lên nắp đẩy Vernier gót sau.',
    tip: 'Má ngoài bắp chân loe B1(11) là mặt cong lớn — dùng tăm bông lăn từ tâm ra mép cho cụm chữ RX-93 LOND BELL • NO STEP ▲ (#61–78) không bị bọt khí.',
    target: [-1.28, 2.02, 0.04],
    camPos: [-4.15, 2.36, 1.18],
    sheetRef: 'runners_d',
    manualScanPage: 'cover'
  },
  {
    id: 'DZ-08',
    code: 'PACK-WPN08',
    sculptCode: 'BACKPACK_WEAPONS',
    title: 'Backpack Phản Lực, Beam Rifle & Hyper Bazooka',
    step: '6-6',
    stepRefs: ['6-6', '6-8', '7-4', '7-5', '8-4'],
    decalNumbers: ['#14–17', '#160–171', '#174–178', 'PE A47'],
    meshCount: 0,
    teardownTip: 'Nhấc rời Backpack, Beam Rifle và Hyper Bazooka để thao tác độc lập. Dán #14–17 lên 2 buồng đẩy Backpack (kiểm tra tấm kim loại PE A47 #5 & #A lòng chuông Vernier), #160–165 dọc ốp trắng Beam Rifle C5①/②, và #166–171, #174–178 quanh nòng trắng Bazooka D1⑥/⑮.',
    tip: 'Tháo rời Beam Rifle và Hyper Bazooka để điểm các tem line/caution nhỏ (#160–178) dọc nòng súng, đồng thời kiểm tra lưới kim loại Photo-Etch A47 (#5, #A) trên Backpack.',
    target: [-0.65, 6.75, -0.55],
    camPos: [-6.45, 7.45, -5.85],
    sheetRef: 'runners_d',
    manualScanPage: 'sec6_06_09'
  },
  {
    id: 'DZ-09',
    code: 'SHIELD-09',
    sculptCode: 'SHIELD_VER_CMM',
    title: 'Khiên Chắn GK Ver.CMM',
    step: '10-2',
    stepRefs: ['10-2'],
    decalNumbers: ['#139', '#147', '#172–173'],
    meshCount: 2,
    teardownTip: 'Tháo Khiên khỏi ngàm cẳng tay trái, đặt úp phẳng trên bàn. Miếng huy hiệu Kỳ Lân chữ A Amuro cỡ đại (#139) trên mặt trắng C2⑯ có diện tích màng rất lớn: bắt buộc thoa Mr. Mark Setter, lăn tăm bông từ tâm ra rìa đẩy sạch bọt khí, rồi dán #147, #172–173 dọc sống đen C3②.',
    tip: 'Tháo ngàm G4(6) để đặt phẳng mặt khiên lên bàn: thấm Mr. Mark Setter trước khi trượt huy hiệu Kỳ Lân A cỡ đại (#139) lên mặt trắng C2(16) và tem E.F.S.F. LOND BELL lên sống đen C3(2).',
    target: [2.64, 6.14, 0.31],
    camPos: [6.45, 6.02, 0.55],
    sheetRef: 'runners_d',
    manualScanPage: 'cover'
  },
  {
    id: 'DZ-10',
    code: 'FUNNEL-10',
    sculptCode: 'DOUBLE_FIN_FUNNELS',
    title: '12× Cánh Double Fin Funnel',
    step: '11-5',
    stepRefs: ['11-5'],
    decalNumbers: ['#79–127', '#153–159'],
    meshCount: 24,
    teardownTip: 'MẸO SỐNG CÒN: Dán tem cho 12 thanh Fin Funnel khi đang TÁCH RỜI TỪNG THANH (trước khi gài cứng 10 chốt chữ H G4①/② của Bước 11-7)! Trải phẳng 12 thanh để căn thẳng một đường kẻ cho dải sọc chéo đỏ-cam #153–159 và số thứ tự 01–06 (Cánh Trái) / 07–12 (Cánh Phải) (#79–127, kèm PE A47 #B ở khớp gập).',
    tip: 'Mẹo sống còn: Dán số hiệu 01–12 và dải vạch chéo đỏ-cam (#79–127, #153–159) lên cả 2 mặt của 12 thanh Funnel khi từng thanh còn rời (hoặc tháo chốt chữ H G4(1)/(2) trải phẳng 6 thanh cạnh nhau để gióng thẳng tắp đường chéo!).',
    target: [0.00, 9.88, -1.55],
    camPos: [0.45, 9.95, 11.85],
    sheetRef: 'runners_d',
    manualScanPage: 'cover'
  }
];

const RX93_STEP_DECAL_NOTES = {
  '1-1': 'Dán sticker kim loại đôi mắt #181 lên cụm mắt G5(6)',
  '1-3': 'Dán decal cảm biến trán #179 (trước) & đỉnh đầu #180 (sau)',
  '2-9': 'Dán tem nước E.F.S.F. (#147) ngực phải & RX-93 LOND BELL (#148–150, #1–13) ngực trái',
  '3-12': 'Dán huy hiệu chữ A Amuro (#136–137) vai trái & E.F.S.F. AE-01 (#18–45) vai phải',
  '4-8': 'Dán tem chữ A ν-93 (#138, #140) váy trước trái & RX-93 E.F.S.F. (#46–52) váy trước phải',
  '4-9': 'Dán tem cảnh báo CAUTION THRUSTER (#53–58) hai bên giáp váy hông & sau',
  '5-7': 'Dán tem RX-93 LOND BELL • NO STEP (#61–78) hai bên má bắp chân ngoài',
  '5-9': 'Dán tem ν-93 PSYCHO FRAME (#59–60, #128–135) mặt trước giáp ống quyển',
  '7-4': 'Dán tem thông số nòng & thân New Hyper Bazooka (#160–165)',
  '7-5': 'Dán tem cảnh báo khóa nòng & ốp bên Hyper Bazooka (#166–171)',
  '8-4': 'Dán tem E.F.S.F. & vạch cảm biến ngắm lên vỏ Beam Rifle (#14–17, #174–178)',
  '10-2': 'Dán huy hiệu chữ A Amuro cỡ lớn (#139) & tem E.F.S.F. LOND BELL (#172–173) lên mặt khiên',
  '11-5': 'Dán số hiệu 01–12, vạch chéo đỏ-cam Ver.Ka & logo AE (#79–127, #153–159) lên 12 cánh Fin Funnel'
};

const RX93_STEP_DECAL_OVERLAYS = {
  '1-3': [
    { bx: 424, by: 78,  tx: 496, ty: 78,  code: '#179',       label: 'Cam trán' },
    { bx: 616, by: 114, tx: 576, ty: 76,  code: '#180',       label: 'Cam gáy' }
  ],
  '2-9': [
    { bx: 236, by: 212, tx: 148, ty: 114, code: '#147,#1-6',  label: 'LOND BELL' },
    { bx: 444, by: 212, tx: 532, ty: 114, code: '#148,#7-13', label: 'E.F.S.F.' }
  ],
  '3-12': [
    { bx: 594, by: 66,  tx: 482, ty: 122, code: '#136-137',   label: 'A Amuro (L)' },
    { bx: 518, by: 216, tx: 516, ty: 166, code: '#148,151',   label: 'EFSF (R)' }
  ],
  '4-8': [
    { bx: 426, by: 74,  tx: 462, ty: 126, code: '#138,140',   label: 'A ν-93 (L)' },
    { bx: 594, by: 74,  tx: 566, ty: 126, code: '#149,152',   label: 'RX-93 (R)' }
  ],
  '4-9': [
    { bx: 418, by: 74,  tx: 402, ty: 132, code: '#53-55',     label: 'Váy hông L' },
    { bx: 598, by: 74,  tx: 626, ty: 132, code: '#56-58',     label: 'Váy hông R' }
  ],
  '5-7': [
    { bx: 174, by: 214, tx: 74,  ty: 126, code: '#61-78',     label: 'NO STEP' },
    { bx: 594, by: 74,  tx: 458, ty: 132, code: '#61-75',     label: 'LOND BELL' }
  ],
  '5-9': [
    { bx: 174, by: 214, tx: 172, ty: 108, code: '#59-60',     label: 'PSYCHO' },
    { bx: 594, by: 74,  tx: 428, ty: 96,  code: '#128-135',   label: 'Ống quyển' }
  ],
  '7-4': [
    { bx: 486, by: 76,  tx: 494, ty: 132, code: '#166-168',   label: 'Ốp trắng Bazooka' }
  ],
  '7-5': [
    { bx: 118, by: 78,  tx: 64,  ty: 134, code: '#169-171',   label: 'Loa phụt sau' },
    { bx: 468, by: 78,  tx: 322, ty: 134, code: '#174-178',   label: 'Bầu phóng' }
  ],
  '8-4': [
    { bx: 446, by: 74,  tx: 388, ty: 126, code: '#160-165',   label: 'Giáp sườn Rifle' }
  ],
  '10-2': [
    { bx: 58,  by: 82,  tx: 162, ty: 86,  code: '#139',       label: 'A Amuro' },
    { bx: 294, by: 214, tx: 184, ty: 156, code: '#147,172',   label: 'EFSF' }
  ],
  '11-5': [
    { bx: 462, by: 53,  tx: 336, ty: 88,  code: '#79-127',    label: 'Số 01-12' },
    { bx: 320, by: 212, tx: 320, ty: 176, code: '#153-159',   label: 'Sọc Ver.Ka' }
  ]
};

const RX93_INTERNAL_DECAL_TRAPS = {
  '1-1': {
    decalId: '#181',
    partRef: 'G5(6)',
    warning: 'Ngoại lệ Lõi Mắt Kín #181: Dán ngay sticker mắt kép #181 lên G5⑥ trước khi đóng vỏ mũ đầu ở Bước 1-2!'
  }
};

const RX93_FLOOR_BASE_STEPS = ['11-1', '11-2', '11-3', '11-4'];

const RX93_WORKBENCH_CENTERS = {
  '1':  { target: [0, 8.40, 0.06],      camPos: [1.55, 8.88, 2.55] },
  '2':  { target: [0, 6.92, 0.08],      camPos: [2.55, 7.64, 3.95] },
  '3':  { target: [0, 6.48, 0.14],      camPos: [4.55, 7.28, 5.75] },
  '4':  { target: [0, 5.46, 0.08],      camPos: [2.55, 6.14, 3.95] },
  '5':  { target: [0, 2.75, 0.12],      camPos: [4.35, 3.65, 6.35] },
  '6':  { target: [0, 7.08, -1.08],     camPos: [-2.95, 7.76, -4.45] },
  '7':  { target: [0, 7.84, -1.62],     camPos: [3.55, 8.36, -5.35] },
  '8':  { target: [-1.92, 4.94, 0.95],  camPos: [-4.65, 5.74, 3.45] },
  '9':  { target: [-0.52, 9.01, -0.96], camPos: [-2.45, 9.41, -3.60] },
  '10': { target: [2.42, 5.26, 0.44],   camPos: [5.95, 6.11, 4.15] },
  '11': { target: [0, 8.51, -1.55],     camPos: [7.85, 9.41, 17.85] },
  '12': { target: [0, 6.95, -0.45],     camPos: [10.40, 8.85, 25.00] }
};

const RX93_COMBINE_ANIMATIONS = {
  '3-10': {
    label: 'Gắn bao Beam Saber (tay trái) & giáp cẳng tay phải',
    targetSecIds: [3],
    groups: [
      { name: 'Bao Beam Saber Tay Trái (3-7, 3-8)', matchSteps: ['3-7', '3-8'], sideFilter: 1,  offset: [1.45, 0.12, -0.45], seqOrder: 1 },
      { name: 'Giáp Cẳng Tay Phải (3-9)',           matchSteps: ['3-9'],        sideFilter: -1, offset: [-1.45, 0.12, 0.45], seqOrder: 2 }
    ]
  },
  '3-15': {
    label: 'Đóng vỏ giáp vai trước/sau vào khung lõi vai',
    targetSecIds: [3],
    groups: [
      { name: 'Vỏ Giáp Vai Phải (3-12)', matchSteps: ['3-12'], sideFilter: -1, offset: [-1.45, 0.45, 0], seqOrder: 1 },
      { name: 'Vỏ Giáp Vai Trái (3-12)', matchSteps: ['3-12'], sideFilter: 1,  offset: [1.45, 0.45, 0],  seqOrder: 1 }
    ]
  },
  '3-16': {
    label: 'Hợp thể Thân Trên: Đầu + Ngực + 2 Vai + 2 Cánh Tay',
    targetSecIds: [1, 2, 3],
    groups: [
      { name: 'Tay & Vai Phải (Sec 3)', matchSecIds: [3], sideFilter: -1, offset: [-1.85, 0.10, 0], seqOrder: 2 },
      { name: 'Tay & Vai Trái (Sec 3)', matchSecIds: [3], sideFilter: 1,  offset: [1.85, 0.10, 0],  seqOrder: 2 },
      { name: 'Cụm Đầu RX-93 (Sec 1)',  matchSecIds: [1], sideFilter: null, offset: [0, 1.55, 0],   seqOrder: 3 }
    ]
  },
  '4-3': {
    label: 'Lồng đế trục háng (4-1) vào khung xương chậu (4-2)',
    targetSecIds: [4],
    groups: [
      { name: 'Đế Trục Háng (4-1)', matchSteps: ['4-1'], sideFilter: null, offset: [0, -1.15, 0], seqOrder: 1 }
    ]
  },
  '4-10': {
    label: 'Treo giáp váy Trước, Sau & Hông lên khung eo',
    targetSecIds: [4],
    groups: [
      { name: 'Giáp Váy Sau (4-5..4-7)',  matchSteps: ['4-5', '4-6', '4-7'], sideFilter: null, offset: [0, 0.05, -1.45], seqOrder: 1 },
      { name: 'Giáp Váy Trước (4-8)',     matchSteps: ['4-8'],               sideFilter: null, offset: [0, 0.05, 1.45],  seqOrder: 2 },
      { name: 'Giáp Váy Hông Phải (4-9)', matchSteps: ['4-9'],               sideFilter: -1,   offset: [-1.45, 0.10, 0], seqOrder: 3 },
      { name: 'Giáp Váy Hông Trái (4-9)', matchSteps: ['4-9'],               sideFilter: 1,    offset: [1.45, 0.10, 0],  seqOrder: 3 }
    ]
  },
  '5-14': {
    label: 'Hợp thể Mobile Suit Hoàn Chỉnh: Bàn Chân + Đôi Chân + Eo + Thân Trên',
    targetSecIds: [1, 2, 3, 4, 5],
    groups: [
      { name: 'Đôi Bàn Chân (5-10..5-13)', matchSteps: ['5-10', '5-11', '5-12', '5-13'], sideFilter: null, offset: [0, -1.10, 0], seqOrder: 1 },
      { name: 'Chân Phải (Sec 5)',         matchSecIds: [5], sideFilter: -1, offset: [-0.90, -1.35, 0], seqOrder: 2 },
      { name: 'Chân Trái (Sec 5)',         matchSecIds: [5], sideFilter: 1,  offset: [0.90, -1.35, 0],  seqOrder: 2 },
      { name: 'Cụm Thân Trên (Sec 1-3)',   matchSecIds: [1, 2, 3], sideFilter: null, offset: [0, 1.85, 0], seqOrder: 3 }
    ]
  },
  '11-7': {
    label: 'Ghép 24 lá cánh vào 12 bản lề & khóa thành đôi cánh 6+6 Double Fin Funnel',
    targetSecIds: [11],
    groups: [
      { name: 'Cánh Fin Funnel Phải (11-5)', matchSteps: ['11-5'], sideFilter: -1, offset: [-1.25, 0.95, 0], seqOrder: 1 },
      { name: 'Cánh Fin Funnel Trái (11-5)', matchSteps: ['11-5'], sideFilter: 1,  offset: [1.25, 0.95, 0],  seqOrder: 1 }
    ]
  },
  '12-2': {
    label: 'Gắn Backpack lên lưng & cố định RX-93 lên Đế Action Base qua đầu nối A3(5)',
    targetSecIds: [1, 2, 3, 4, 5, 6, 12],
    groups: [
      { name: 'Cụm Backpack & 4 Vernier (Sec 6)', matchSecIds: [6], sideFilter: null, offset: [0, 0.35, -2.15], seqOrder: 1 },
      { name: 'Mobile Suit RX-93 (Sec 1-6)',      matchSecIds: [1, 2, 3, 4, 5, 6], sideFilter: null, offset: [0, 1.20, 0.95], seqOrder: 2 }
    ]
  },
  '12-3': {
    label: 'Trang bị Full-Loadout: 12 Double Fin Funnel + Bazooka + Beam Rifle + Shield + Thanh Bay',
    targetSecIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    groups: [
      { name: 'Cánh 6 Fin Funnel Phải (Sec 11)', matchSteps: ['11-5', '11-6', '11-7'], sideFilter: -1, offset: [-2.20, 1.15, -1.35], seqOrder: 1 },
      { name: 'Cánh 6 Fin Funnel Trái (Sec 11)', matchSteps: ['11-5', '11-6', '11-7'], sideFilter: 1,  offset: [2.20, 1.15, -1.35],  seqOrder: 1 },
      { name: 'New Hyper Bazooka (Sec 7)',       matchSecIds: [7],  sideFilter: null, offset: [0, 1.65, -1.85],     seqOrder: 2 },
      { name: 'Beam Saber (Sec 9)',              matchSecIds: [9],  sideFilter: null, offset: [-0.85, 1.85, -1.25], seqOrder: 2 },
      { name: 'Beam Rifle (Sec 8)',              matchSecIds: [8],  sideFilter: null, offset: [-1.70, 0, 1.85],     seqOrder: 3 },
      { name: 'Khiên Chắn RX-93 (Sec 10)',       matchSecIds: [10], sideFilter: null, offset: [2.25, 0.20, 0.90],   seqOrder: 3 }
    ]
  }
};

function buildRx93Kit() {
  const raw = JSON.parse(fs.readFileSync(SRC_KIT_PATH, 'utf8'));

  // Bake VERIFIED_RUNNER_OVERRIDES (color + mat) onto runners
  const bakedRunnersBase = {};
  for (const [code, meta] of Object.entries(raw.runners)) {
    const ov = RX93_VERIFIED_OVERRIDES[code];
    bakedRunnersBase[code] = {
      color: ov ? ov.color : meta.color,
      name: meta.name,
      mat: ov ? ov.mat : meta.mat
    };
  }

  // Deep-clone stepWorkflow and propagate baked colors to runnersBreakdown
  const stepWorkflow = JSON.parse(JSON.stringify(raw.stepWorkflow));
  for (const ws of stepWorkflow.steps) {
    for (const rb of ws.runnersBreakdown) {
      if (bakedRunnersBase[rb.runner]) {
        rb.color = bakedRunnersBase[rb.runner].color;
      }
    }
  }

  // Preserve hub set from stationWorkflow.runnerLifecycle
  const rx93Hubs = new Set(raw.stationWorkflow?.hubRunners || ['G1', 'G2', 'G3', 'G4', 'G5', 'G6']);
  const enrichedRunners = enrichRunnersLifecycle(bakedRunnersBase, raw.sections, stepWorkflow, rx93Hubs);

  const metrics = {
    ...raw.metrics,
    totalAccessories: RX93_ACCESSORIES.length
  };

  const kit = {
    id: 'rx93-nu-verka',
    code: 'RX-93',
    brand: "Farmer's Creation",
    origin: 'CN',
    scale: '1/100',
    grade: 'MG / GK',
    kitName: raw.kitName,
    accentColor: '#E5482B',
    modelType: 'procedural-rx93',
    modelConfig: {
      silhouette: 'rx93_nu_gk',
      palette: {
        primary: '#e7ecf3',
        secondary: '#cdd6e3',
        frame: '#3a4250',
        accent: '#eb7a1c',
        clear: '#10b981'
      },
      headStyle: 'nu_gundam',
      backpackStyle: 'double_fin_funnel',
      weaponStyle: 'beam_rifle_bazooka_shield',
      hasSpecialDeploy: true,
      specialDeployLabel: 'Phóng 12 cánh Fin Funnel'
    },
    capabilities: {
      hasManualScans: true,
      hasFunnelAttack: true,
      hasSpecialDeploy: true,
      specialDeployLabel: 'Phóng 12 cánh Fin Funnel',
      supportsDecalBatchEnd: true,
      decalMeshCount: 44,
      colorModes: [
        { id: 'verified', label: 'Sơn GK Chuẩn (7 Tông)' },
        { id: 'gray_cad', label: 'Xám Sơn Lót CAD' }
      ]
    },
    metrics,
    runners: enrichedRunners,
    accessories: RX93_ACCESSORIES,
    manualBasePath: '/manuals',
    manualPages: RX93_MANUAL_PAGES,
    runnerVisualCrops: RX93_RUNNER_VISUAL_CROPS,
    decalZones: RX93_DECAL_ZONES,
    stepDecalNotes: RX93_STEP_DECAL_NOTES,
    stepDecalOverlays: RX93_STEP_DECAL_OVERLAYS,
    internalDecalTraps: RX93_INTERNAL_DECAL_TRAPS,
    floorBaseSteps: RX93_FLOOR_BASE_STEPS,
    workbenchCenters: RX93_WORKBENCH_CENTERS,
    combineAnimations: RX93_COMBINE_ANIMATIONS,
    sections: raw.sections,
    stepWorkflow,
    stationWorkflow: raw.stationWorkflow
  };

  const catalogEntry = {
    id: 'rx93-nu-verka',
    brand: "Farmer's Creation",
    origin: 'CN',
    name: 'RX-93 ν Gundam (Double Fin Funnel)',
    shortName: 'RX-93 ν Gundam',
    code: 'RX-93',
    scale: '1/100',
    grade: 'MG / GK',
    totalSteps: metrics.totalSteps,
    totalRunners: metrics.distinctRunners,
    totalAccessories: RX93_ACCESSORIES.length,
    totalPieces: metrics.totalPieces,
    accentColor: '#E5482B',
    dataPath: '/kits/rx93-nu-verka/kit.json',
    cover: '/manuals/cover.webp',
    manualBasePath: '/manuals',
    modelType: 'procedural-rx93',
    featured: true,
    tags: ['UC 0093', 'Double Fin Funnel', 'GK Resin Style', 'Decal #1–181'],
    summary: 'Kit 1/100 GK 96 bước tối ưu giảm 63.5% lượt lục hộp, 37 vỉ nhựa + 3 phụ kiện, 12 cánh Fin Funnel & 37 trang scan gốc.'
  };

  return { kit, catalogEntry };
}

// ============================================================================
// 3. HELPERS FOR BUILDING CLEAN PROCEDURAL MULTI-BRAND KITS (KITS 2–6)
// ============================================================================

function makeStep({
  step,
  title,
  diagramKind,
  desc,
  parts = [],
  microLabels,
  axis = [0, 0, 1],
  qtyMult = '',
  lr_warning = false,
  isCombineStep = false,
  prereqSteps = []
}) {
  const labels = Array.isArray(microLabels) && microLabels.length >= 2
    ? microLabels
    : [
      `Bước ①: Chuẩn bị và làm sạch cổng nhựa cho cụm ${title}`,
      `Bước ②: Ép khớp định vị chính xác và kiểm tra độ kín mạch ghép`
    ];

  const microSteps = [];
  if (parts.length === 0) {
    labels.forEach((lbl, idx) => {
      microSteps.push({ order: idx + 1, label: lbl, parts: [] });
    });
  } else {
    const count = labels.length;
    for (let idx = 0; idx < count; idx += 1) {
      const start = Math.floor((idx * parts.length) / count);
      const end = idx === count - 1 ? parts.length : Math.floor(((idx + 1) * parts.length) / count);
      microSteps.push({
        order: idx + 1,
        label: labels[idx],
        parts: parts.slice(start, end)
      });
    }
  }

  return {
    step,
    title,
    qtyMult,
    lr_warning,
    isCombineStep,
    pageKey: null,
    desc,
    diagramKind,
    axis,
    microSteps,
    parts,
    prereqSteps
  };
}

function finalizeSection(id, code, name, wave, zone, steps) {
  const declared = Array.from(
    new Set(steps.flatMap((st) => (st.parts || []).map((p) => p[0])))
  ).sort();
  return {
    id,
    code,
    name,
    wave,
    zone,
    declared_runners: declared,
    steps
  };
}

function buildProceduralKit(spec) {
  const stepWorkflow = computeStepWorkflow(spec.sections, spec.runners, spec.eraSpecs);
  const enrichedRunners = enrichRunnersLifecycle(spec.runners, spec.sections, stepWorkflow, null);

  const metrics = {
    totalPieces: stepWorkflow.stats.totalPieces,
    distinctRunners: stepWorkflow.stats.totalRunners,
    totalSteps: stepWorkflow.stats.totalSteps,
    totalSections: spec.sections.length,
    totalAccessories: spec.accessories.length,
    origSubstepPickups: stepWorkflow.stats.totalRunnerUses,
    onePassPickups: stepWorkflow.stats.totalRunners,
    pickupReductionPct: stepWorkflow.stats.reductionVsNaivePct
  };

  const decalMeshCount = spec.decalZones.reduce((acc, z) => acc + (z.meshCount || 0), 0);

  const kit = {
    id: spec.id,
    code: spec.code,
    brand: spec.brand,
    origin: spec.origin,
    scale: spec.scale,
    grade: spec.grade,
    kitName: spec.kitName,
    accentColor: spec.accentColor,
    modelType: 'procedural-mecha',
    modelConfig: spec.modelConfig,
    capabilities: {
      hasManualScans: false,
      hasFunnelAttack: Boolean(spec.modelConfig.hasSpecialDeploy),
      hasSpecialDeploy: Boolean(spec.modelConfig.hasSpecialDeploy),
      specialDeployLabel: spec.modelConfig.specialDeployLabel || null,
      supportsDecalBatchEnd: true,
      decalMeshCount,
      colorModes: [
        { id: 'verified', label: spec.verifiedColorLabel || 'Sơn Chuẩn Hãng' },
        { id: 'gray_cad', label: 'Xám Sơn Lót CAD' }
      ]
    },
    metrics,
    runners: enrichedRunners,
    accessories: spec.accessories,
    manualBasePath: null,
    manualPages: [],
    runnerVisualCrops: {},
    decalZones: spec.decalZones,
    stepDecalNotes: spec.stepDecalNotes,
    stepDecalOverlays: {},
    internalDecalTraps: spec.internalDecalTraps,
    floorBaseSteps: [],
    workbenchCenters: null,
    combineAnimations: null,
    sections: spec.sections,
    stepWorkflow,
    stationWorkflow: null
  };

  const catalogEntry = {
    id: spec.id,
    brand: spec.brand,
    origin: spec.origin,
    name: spec.name,
    shortName: spec.shortName,
    code: spec.code,
    scale: spec.scale,
    grade: spec.grade,
    totalSteps: metrics.totalSteps,
    totalRunners: metrics.distinctRunners,
    totalAccessories: spec.accessories.length,
    totalPieces: metrics.totalPieces,
    accentColor: spec.accentColor,
    dataPath: `/kits/${spec.id}/kit.json`,
    cover: null,
    manualBasePath: null,
    modelType: 'procedural-mecha',
    featured: false,
    tags: spec.tags,
    summary: spec.summary
  };

  return { kit, catalogEntry };
}

// ============================================================================
// 4. KIT 2 — BANDAI HGUC 1/144 RX-78-2 GUNDAM (BEYOND GLOBAL)
//    Targets: 24 steps | 6 runners (incl. SB-13) | 1 accessory | 168 pcs
// ============================================================================

function buildRx78BeyondGlobal() {
  const runners = {
    A1: { color: '#edf1f7', name: 'Trắng Giáp Chính', mat: 'armor', isHub: false },
    A2: { color: '#dc2626', name: 'Đỏ Giáp Khối & Khiên', mat: 'armor', isHub: false },
    B1: { color: '#1d4ed8', name: 'Xanh Lam Ngực & Vai', mat: 'navy', isHub: false },
    C1: { color: '#475569', name: 'Xám Khung Khớp Chính', mat: 'frame', isHub: true },
    D1: { color: '#334155', name: 'Xám Đậm Vũ Khí & Đế Chân', mat: 'frame', isHub: false },
    'SB-13': { color: '#fb7185', name: 'Hồng Trong Lưỡi Beam Saber', mat: 'clear_pink', isHub: false }
  };

  const accessories = [
    {
      code: 'FOIL_SEAL',
      category: 'accessory',
      name: 'Tem Foil Mắt Kép & Cảm Biến Đầu',
      color: '#eab308',
      isHub: false,
      retirePhase: 'accessory',
      retireStepId: '7-1',
      pieceCount: 8,
      pieceLabel: '8 tem foil',
      firstStep: '1-1',
      origPickups: 1,
      boxFetches: 1,
      sheet: null,
      note: 'Bộ tem ánh kim mắt kép vàng (#1), cảm biến trán xanh (#2) và kính ngắm Beam Rifle (#3–#8).'
    }
  ];

  const sections = [
    finalizeSection(1, 'SEC-01', 'Đầu (Head Unit)', 1, 'head', [
      makeStep({
        step: '1-1',
        title: 'Lõi sọ đầu, cụm mắt kép & mặt nạ RX-78-2',
        diagramKind: 'head_core',
        axis: [0, 0, 1],
        desc: 'Ghép lõi mắt kép với cằm đỏ A2① và mặt nạ trắng A1①; dán ngay tem foil mắt #1 trước khi đóng mũ.',
        parts: [['A1', '1', 1], ['A1', '2', 1], ['A2', '1', 1], ['C1', '1', 2], ['A1', '3', 2]],
        microLabels: [
          'Bước ①: Gài lõi khung C1① và dán tem mắt kép ánh kim #1',
          'Bước ②: Lắp cằm đỏ A2① vào mặt nạ trắng A1①–A1②',
          'Bước ③: Đóng hai má sườn A1③ cố định lõi đầu'
        ]
      }),
      makeStep({
        step: '1-2',
        title: 'Vỏ mũ đầu liền khối, mào cảm biến & sừng V-Fin trắng',
        diagramKind: 'head_vfin',
        axis: [0, 1, 0],
        desc: 'Chụp vỏ mũ đúc liền không lộ đường ghép giữa và gắn cụm sừng V-Fin truyền thống lên sống trán.',
        parts: [['A1', '4', 2], ['A1', '5', 1], ['A2', '2', 1], ['A1', '6', 2]],
        prereqSteps: ['1-1'],
        microLabels: [
          'Bước ①: Trượt vỏ mũ đầu A1④–A1⑤ chụp kín lõi đầu 1-1',
          'Bước ②: Gắn khóa trán đỏ A2② cùng sừng V-Fin trắng A1⑥'
        ]
      })
    ]),
    finalizeSection(2, 'SEC-02', 'Ngực & Thân Trên (Torso)', 1, 'torso', [
      makeStep({
        step: '2-1',
        title: 'Khung trục sống bụng linh hoạt xoay 2 trục',
        diagramKind: 'torso_spine',
        axis: [0, 1, 0],
        desc: 'Lắp cụm xương bụng chữ T kết hợp khớp gập trước-sau đặc trưng của dòng Beyond Global.',
        parts: [['C1', '2', 2], ['C1', '3', 2], ['D1', '1', 2], ['A2', '3', 1]],
        microLabels: [
          'Bước ①: Ghép khung trục sống C1②–C1③ và chốt xoay D1①',
          'Bước ②: Bọc khối bụng đỏ A2③ hoàn thiện lõi eo trên'
        ]
      }),
      makeStep({
        step: '2-2',
        title: 'Lõi buồng lái ngực trước & khớp kéo vai chữ C',
        diagramKind: 'torso_core',
        axis: [0, 0, 1],
        desc: 'Gắn thanh kéo vai xoay mở về trước giúp cầm Beam Rifle hai tay tự nhiên.',
        parts: [['C1', '4', 2], ['C1', '5', 2], ['B1', '1', 2], ['A2', '4', 2]],
        prereqSteps: ['2-1'],
        microLabels: [
          'Bước ①: Lắp hai trục kéo vai C1④–C1⑤ vào khung ngực',
          'Bước ②: Khóa lõi buồng lái đỏ A2④ cùng ốp trong xanh lam B1①'
        ]
      }),
      makeStep({
        step: '2-3',
        title: 'Giáp ngực xanh lam chia mảng & cổ áo trắng',
        diagramKind: 'torso_armor',
        axis: [0, 0, 1],
        desc: 'Ốp hai mảng ngực xanh lam B1②–③ vát sắc nét và vòng cổ trắng ôm trục cổ.',
        parts: [['B1', '2', 2], ['B1', '3', 2], ['A1', '7', 2], ['A1', '8', 2]],
        prereqSteps: ['2-2'],
        microLabels: [
          'Bước ①: Ép vỏ giáp ngực trước và lưng xanh lam B1②–B1③',
          'Bước ②: Cài vòng cổ trắng A1⑦–A1⑧ khóa đỉnh ngực'
        ]
      }),
      makeStep({
        step: '2-4',
        title: 'Khe tản nhiệt ngực & chốt cổ đa hướng',
        diagramKind: 'torso_vents',
        axis: [0, 0.4, 1],
        desc: 'Gài cặp hốc tản nhiệt mặt trước và khớp cổ nghiêng sâu của RX-78-2.',
        parts: [['A2', '5', 2], ['B1', '4', 2], ['A1', '9', 2], ['C1', '6', 1]],
        prereqSteps: ['2-3'],
        microLabels: [
          'Bước ①: Đặt hốc gió ngực A2⑤ và nắp che B1④ cân đối hai bên',
          'Bước ②: Lắp thanh cổ nghiêng C1⑥ và viền lưng trắng A1⑨'
        ]
      })
    ]),
    finalizeSection(3, 'SEC-03', 'Hai Tay & Vai (Arms & Shoulders)', 1, 'arms', [
      makeStep({
        step: '3-1',
        title: 'Khung xương bắp tay & khớp khuỷu gập đôi 180°',
        diagramKind: 'arm_frame',
        qtyMult: 'x2',
        axis: [1, 0, 0],
        desc: 'Lắp đồng thời 2 khung cánh tay với khớp khuỷu gập đôi liền mạch không cần polycap.',
        parts: [['C1', '7', 4], ['C1', '8', 4], ['A1', '10', 2]],
        microLabels: [
          'Bước ①: Ghép trục bắp tay và khớp khuỷu kép C1⑦–C1⑧ cho cả 2 tay',
          'Bước ②: Trượt ống giáp bắp tay trắng A1⑩ ôm kín trục'
        ]
      }),
      makeStep({
        step: '3-2',
        title: 'Giáp cẳng tay trắng & cặp bàn tay cầm vũ khí',
        diagramKind: 'arm_gauntlet',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [1, 0, 0],
        desc: 'Đóng vỏ cẳng tay xoay cổ tay độc lập và lắp 2 bộ bàn tay xám đậm D1②.',
        parts: [['A1', '11', 4], ['A1', '12', 2], ['D1', '2', 4]],
        prereqSteps: ['3-1'],
        microLabels: [
          'Bước ①: Ốp giáp cẳng tay trắng A1⑪–A1⑫ phân biệt rõ mặt trái/phải',
          'Bước ②: Gắn cụm bàn tay cầm súng D1② vào khớp cầu cổ tay'
        ]
      }),
      makeStep({
        step: '3-3',
        title: 'Giáp vai vuông Beyond Global liền khớp xoay',
        diagramKind: 'shoulder_pauldron',
        qtyMult: 'x2',
        axis: [0, 1, 0],
        desc: 'Lắp 2 bầu vai chữ nhật vát cạnh có thanh nối C1⑨ giữ chắc lên trục vai.',
        parts: [['A1', '13', 4], ['A1', '14', 2], ['C1', '9', 2]],
        microLabels: [
          'Bước ①: Ghép hai má giáp vai trắng A1⑬–A1⑭ tạo khối hộp gọn',
          'Bước ②: Cài chốt khớp vai C1⑨ bên trong bầu vai'
        ]
      }),
      makeStep({
        step: '3-4',
        title: 'Hợp thể Thân Trên RX-78-2 (Đầu + Ngực + Vai + 2 Tay)',
        diagramKind: 'upper_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Lắp đầu 1-2, đôi giáp vai 3-3 và 2 cánh tay 3-2 vào thân ngực 2-4.',
        parts: [],
        prereqSteps: ['1-2', '2-4', '3-2', '3-3'],
        microLabels: [
          'Bước ①: Gắn đôi giáp vai 3-3 và hai cánh tay 3-2 vào khớp kéo chữ C ở ngực',
          'Bước ②: Nhấn khớp cổ cụm đầu 1-2 vào thân trên 2-4 cho đến khi kêu tách'
        ]
      })
    ]),
    finalizeSection(4, 'SEC-04', 'Eo & Giáp Váy (Waist Unit)', 2, 'waist', [
      makeStep({
        step: '4-1',
        title: 'Khung chậu & trục háng trượt mở rộng biên độ đá',
        diagramKind: 'waist_frame',
        axis: [0, -1, 0],
        desc: 'Lắp khung hông chịu lực C1⑩–⑪ với khối trung tâm đỏ A2⑥ và chốt háng gập.',
        parts: [['C1', '10', 2], ['C1', '11', 2], ['A2', '6', 2], ['B1', '5', 1]],
        microLabels: [
          'Bước ①: Ghép hai nửa khung chậu C1⑩–C1⑪ cùng khóa xanh B1⑤',
          'Bước ②: Đóng nắp khối háng trước/sau đỏ A2⑥'
        ]
      }),
      makeStep({
        step: '4-2',
        title: 'Giáp váy trước chữ V đỏ-trắng & thanh nối bi',
        diagramKind: 'waist_skirts',
        axis: [0, 0, 1],
        desc: 'Gắn chữ V nhận diện màu đỏ và hai tấm váy trước cắt rời chuyển động độc lập.',
        parts: [['A1', '15', 2], ['A2', '7', 2], ['A1', '16', 2], ['C1', '12', 1]],
        prereqSteps: ['4-1'],
        microLabels: [
          'Bước ①: Ép họa tiết chữ V đỏ A2⑦ lên mặt váy trước trắng A1⑮',
          'Bước ②: Gài chốt trục váy C1⑫ cùng lớp lót trong A1⑯ vào khung 4-1'
        ]
      }),
      makeStep({
        step: '4-3',
        title: 'Giáp váy hông & váy sau có khe treo Beam Rifle',
        diagramKind: 'waist_skirts',
        axis: [0, 0, -1],
        desc: 'Hoàn thiện 2 giáp váy hông trượt ngang và cụm váy sau tích hợp chốt gá súng.',
        parts: [['A1', '17', 2], ['A1', '18', 2], ['D1', '3', 2]],
        prereqSteps: ['4-1'],
        microLabels: [
          'Bước ①: Lắp hai tấm giáp váy hông A1⑰ vào ngàm hai bên khung chậu',
          'Bước ②: Ghép váy sau A1⑱ kèm khóa treo vũ khí D1③'
        ]
      })
    ]),
    finalizeSection(5, 'SEC-05', 'Đôi Chân & Hợp Thể MS (Legs)', 2, 'legs', [
      makeStep({
        step: '5-1',
        title: 'Khung đùi trượt cơ học & vỏ giáp đùi trắng',
        diagramKind: 'leg_thigh',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Lắp 2 cụm đùi có cơ chế khớp trượt liên động khi gập gối sâu.',
        parts: [['C1', '13', 4], ['A1', '19', 4]],
        microLabels: [
          'Bước ①: Lắp lõi khớp đùi chịu lực C1⑬ cho chân trái và phải',
          'Bước ②: Đóng vỏ giáp đùi trắng A1⑲ ôm kín mặt trước-sau'
        ]
      }),
      makeStep({
        step: '5-2',
        title: 'Khớp gối gập kép & giáp che đầu gối',
        diagramKind: 'leg_knee',
        qtyMult: 'x2',
        axis: [0, 0, 1],
        desc: 'Gắn cụm khớp gối 2 trục C1⑭ và giáp che gối gọn gàng.',
        parts: [['C1', '14', 4], ['A1', '20', 4]],
        prereqSteps: ['5-1'],
        microLabels: [
          'Bước ①: Nối khung gối 2 trục C1⑭ vào đầu dưới cụm đùi 5-1',
          'Bước ②: Cài tấm giáp che đầu gối trắng A1⑳ trượt theo trục gối'
        ]
      }),
      makeStep({
        step: '5-3',
        title: 'Ống quyển bắp chân khí động học & khớp cổ chân',
        diagramKind: 'leg_calf',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [0, -1, 0],
        desc: 'Hoàn thiện vỏ ống chân thon dài kiểu Beyond Global cùng chốt cổ chân xoay nghiêng.',
        parts: [['A1', '21', 4], ['A1', '22', 4], ['C1', '15', 2]],
        prereqSteps: ['5-2'],
        microLabels: [
          'Bước ①: Gắn khớp cổ chân C1⑮ vào đầu dưới trục gối 5-2',
          'Bước ②: Đóng hai mảnh giáp ống quyển và bắp chân A1㉑–A1㉒'
        ]
      }),
      makeStep({
        step: '5-4',
        title: 'Bàn chân đỏ 2 đốt gập mũi & đế xám bám sàn',
        diagramKind: 'leg_foot',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Lắp cặp bàn chân có khớp gập mũi giúp đứng tấn vững chắc ở góc nghiêng lớn.',
        parts: [['A2', '8', 4], ['D1', '4', 2], ['A1', '23', 2]],
        microLabels: [
          'Bước ①: Ghép đế chân xám đậm D1④ với vỏ bàn chân đỏ 2 đốt A2⑧',
          'Bước ②: Lắp vòng cổ chân trắng A1㉓ bảo vệ khớp cầu'
        ]
      }),
      makeStep({
        step: '5-5',
        title: 'Hợp thể Mobile Suit RX-78-2 Hoàn Chỉnh',
        diagramKind: 'ms_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Nối bàn chân 5-4, đôi chân 5-3, cụm eo 4-2/4-3 và thân trên 3-4.',
        parts: [],
        prereqSteps: ['3-4', '4-2', '4-3', '5-3', '5-4'],
        microLabels: [
          'Bước ①: Cắm đôi bàn chân 5-4 vào khớp cổ chân của cụm ống chân 5-3',
          'Bước ②: Lắp hai chân vào trục háng của khung eo 4-1..4-3 rồi gắn thân trên 3-4'
        ]
      })
    ]),
    finalizeSection(6, 'SEC-06', 'Backpack Phản Lực', 3, 'backpack', [
      makeStep({
        step: '6-1',
        title: 'Thân ba lô đẩy tiêu chuẩn & 2 ống gắn chuôi Saber',
        diagramKind: 'backpack_core',
        axis: [0, 0, -1],
        desc: 'Lắp khối ba lô xám đậm D1⑤–⑥ tích hợp 2 ngàm cắm chuôi Beam Saber nghiêng góc chuẩn.',
        parts: [['D1', '5', 2], ['D1', '6', 2], ['A1', '24', 2], ['C1', '16', 1]],
        microLabels: [
          'Bước ①: Ghép vỏ trước-sau thân ba lô D1⑤–D1⑥ cùng chốt lưng C1⑯',
          'Bước ②: Cài hai ống gắn chuôi Saber trắng A1㉔ vào đỉnh ba lô'
        ]
      }),
      makeStep({
        step: '6-2',
        title: 'Cặp loa phản lực Vernier & chốt gắn lưng',
        diagramKind: 'backpack_verniers',
        axis: [0, -1, -0.5],
        desc: 'Gắn 2 loa chuông Vernier D1⑦ và ốp lưng xanh lam B1⑥ hoàn thiện Backpack.',
        parts: [['D1', '7', 2], ['C1', '17', 2], ['B1', '6', 2]],
        prereqSteps: ['6-1'],
        microLabels: [
          'Bước ①: Lắp 2 loa phản lực D1⑦ cùng cổ khớp xoay C1⑰ dưới đáy ba lô',
          'Bước ②: Ốp nắp xanh lam B1⑥ cố định chốt cài vào lưng RX-78-2'
        ]
      })
    ]),
    finalizeSection(7, 'SEC-07', 'Vũ Khí & Trang Bị (Weapons & Loadout)', 3, 'rifle', [
      makeStep({
        step: '7-1',
        title: 'Súng trường Beam Rifle BOWA•XBR-M-79-07G & kính ngắm',
        diagramKind: 'rifle',
        axis: [0, 0, 1],
        desc: 'Lắp thân súng Beam Rifle hai mảnh, tay cầm phụ xoay được và kính ngắm vàng dán foil #3.',
        parts: [['D1', '8', 4], ['D1', '9', 2], ['C1', '18', 2], ['A2', '9', 2]],
        microLabels: [
          'Bước ①: Kẹp nòng và thân súng D1⑧–D1⑨ quanh lõi cò C1⑱',
          'Bước ②: Gắn kính ngắm xoay và chi tiết điểm nhấn đỏ A2⑨'
        ]
      }),
      makeStep({
        step: '7-2',
        title: 'Khiên chữ thập liên bang 3 lớp đỏ-trắng-xám',
        diagramKind: 'shield',
        axis: [1, 0, 0],
        desc: 'Xếp 3 lớp khiên đúc phân màu không cần dán decal lớn, kèm tay cầm gá cẳng tay hoặc sau lưng.',
        parts: [['A2', '10', 2], ['A1', '25', 2], ['A1', '26', 2], ['D1', '10', 4]],
        microLabels: [
          'Bước ①: Ép mặt đỏ A2⑩ lên khung viền trắng A1㉕–A1㉖ tạo chữ thập nổi',
          'Bước ②: Lắp khung lót sau và tay cầm ngàm kẹp D1⑩'
        ]
      }),
      makeStep({
        step: '7-3',
        title: 'Đôi Beam Saber cán trắng & lưỡi hồng trong suốt SB-13',
        diagramKind: 'saber',
        qtyMult: 'x2',
        axis: [0, 1, 0],
        desc: 'Cắt 2 lưỡi beam hồng trong suốt từ vỉ tiêu chuẩn SB-13① và lắp vào chuôi trắng A1㉗.',
        parts: [['A1', '27', 2], ['D1', '11', 2], ['SB-13', '1', 2]],
        microLabels: [
          'Bước ①: Lắp cổ chuôi xám D1⑪ vào hai thân chuôi trắng A1㉗',
          'Bước ②: Cắm 2 lưỡi năng lượng hồng trong suốt SB-13① vào đầu chuôi'
        ]
      }),
      makeStep({
        step: '7-4',
        title: 'Trang bị Full-Loadout RX-78-2 (Backpack + Rifle + Shield + Saber)',
        diagramKind: 'final_loadout',
        isCombineStep: true,
        axis: [0, 0, 1],
        desc: 'Gắn Backpack 6-2 lên lưng, cài chuôi Saber, trang bị Beam Rifle 7-1 và Khiên 7-2 lên RX-78-2.',
        parts: [['B1', '7', 2], ['C1', '19', 2]],
        prereqSteps: ['5-5', '6-2', '7-1', '7-2', '7-3'],
        microLabels: [
          'Bước ①: Gài chốt chuyển đổi C1⑲ và ốp khóa lưng B1⑦ khi gắn Backpack 6-2',
          'Bước ②: Trang bị Beam Rifle 7-1 (tay phải), Khiên 7-2 (tay trái) và Beam Saber 7-3'
        ]
      })
    ])
  ];

  const eraSpecs = [
    {
      era: 1,
      title: 'Giai Đoạn 1: Đầu, Thân Trên & Hai Tay',
      groups: [
        [['1-1', '1-2']],
        [['2-1', '2-2', '2-3', '2-4']],
        [['3-1', '3-2'], ['3-3']],
        [['3-4']]
      ]
    },
    {
      era: 2,
      title: 'Giai Đoạn 2: Khung Eo, Đôi Chân & Hợp Thể MS',
      groups: [
        [['4-1']],
        [['4-2'], ['4-3'], ['5-1', '5-2', '5-3'], ['5-4']],
        [['5-5']]
      ]
    },
    {
      era: 3,
      title: 'Giai Đoạn 3: Backpack, Vũ Khí & Full-Loadout',
      groups: [
        [['6-1', '6-2'], ['7-1'], ['7-2'], ['7-3']],
        [['7-4']]
      ]
    }
  ];

  const decalZones = [
    {
      id: 'DZ-01',
      code: 'HEAD-01',
      sculptCode: 'HEAD_OPTICS',
      title: 'Mắt Kép & Cảm Biến Đỉnh Đầu',
      step: '1-1',
      stepRefs: ['1-1', '1-2'],
      decalNumbers: ['#1', '#2'],
      meshCount: 2,
      teardownTip: 'Dán ngay tem mắt kép #1 ở Bước 1-1 trước khi đóng vỏ mũ liền khối; tem cảm biến trán/gáy #2 dán sau khi lắp xong mũ.',
      tip: 'Sticker mắt kép #1 nằm kín sau mặt nạ — bắt buộc dán ở Bước 1-1 trước khi chụp vỏ mũ.',
      target: [0, 8.4, 0.15],
      camPos: [0.35, 8.5, 2.2],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-02',
      code: 'CHEST-02',
      sculptCode: 'CHEST_MARKINGS',
      title: 'Giáp Ngực & Hốc Tản Nhiệt E.F.S.F.',
      step: '2-3',
      stepRefs: ['2-3', '2-4'],
      decalNumbers: ['#3', '#4'],
      meshCount: 2,
      teardownTip: 'Lau sạch bề mặt xanh lam B1② trước khi dán ký hiệu WB-102 và viền cửa khoang lái.',
      tip: 'Căn ngang ký hiệu WB-102 theo mép trên hốc tản nhiệt ngực.',
      target: [0, 7.2, 0.55],
      camPos: [0.3, 7.5, 3.6],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-03',
      code: 'SHOULDER-03',
      sculptCode: 'SHOULDER_NUMBERS',
      title: 'Đôi Giáp Vai Số Hiệu RX-78-2',
      step: '3-3',
      stepRefs: ['3-3'],
      decalNumbers: ['#5', '#6'],
      meshCount: 2,
      teardownTip: 'Tháo rời hai bầu vai A1⑬ đặt phẳng lên thảm cắt để căn thẳng số hiệu WB-102 và logo E.F.S.F.',
      tip: 'Đặt phẳng bầu vai để dán số hiệu hai bên cân xứng.',
      target: [0, 7.4, 0.1],
      camPos: [0.4, 7.8, 5.2],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-04',
      code: 'LEGS-04',
      sculptCode: 'LEG_CAUTION',
      title: 'Giáp Đầu Gối & Cổ Chân',
      step: '5-3',
      stepRefs: ['5-2', '5-3'],
      decalNumbers: ['#7'],
      meshCount: 2,
      teardownTip: 'Gập nhẹ khớp gối để dán tem cảnh báo nhỏ ở gờ ống quyển mà không cấn mép trượt.',
      tip: 'Dán vạch cảnh báo dọc sống trước ống quyển A1㉑.',
      target: [0, 2.6, 0.45],
      camPos: [0.4, 2.9, 4.4],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-05',
      code: 'WEAPONS-05',
      sculptCode: 'RIFLE_SHIELD',
      title: 'Kính Ngắm Beam Rifle & Khiên Liên Bang',
      step: '7-1',
      stepRefs: ['7-1', '7-2'],
      decalNumbers: ['#8'],
      meshCount: 2,
      teardownTip: 'Dán tem kính ngắm xanh/vàng #8 vào lòng thấu kính Beam Rifle và căn logo E.F.S.F. góc trên khiên đỏ.',
      tip: 'Gắn tem quang học vào hốc kính ngắm Beam Rifle trước khi kẹp hoàn chỉnh.',
      target: [1.6, 5.8, 0.5],
      camPos: [4.2, 6.0, 2.8],
      sheetRef: null,
      manualScanPage: null
    }
  ];

  const stepDecalNotes = {
    '1-1': 'Dán tem foil ánh kim đôi mắt #1 lên lõi đầu trước khi đóng mặt nạ',
    '1-2': 'Dán tem cảm biến trán & gáy #2 lên sống mào đầu',
    '2-3': 'Dán ký hiệu WB-102 (#3–#4) lên giáp ngực xanh lam',
    '3-3': 'Dán số hiệu đơn vị (#5–#6) cân đối hai bên giáp vai trắng',
    '7-1': 'Dán tem kính ngắm quang học #8 lên cảm biến Beam Rifle'
  };

  const internalDecalTraps = {
    '1-1': {
      decalId: '#1',
      partRef: 'C1(1)',
      warning: 'Ngoại lệ Lõi Mắt Kín #1: Dán tem foil mắt kép #1 ở Bước 1-1 trước khi đóng vỏ mũ liền khối ở Bước 1-2!'
    }
  };

  return buildProceduralKit({
    id: 'rx78-beyond-global',
    code: 'RX-78-2',
    brand: 'Bandai',
    origin: 'JP',
    name: 'HGUC 1/144 RX-78-2 Gundam (Beyond Global)',
    shortName: 'RX-78-2 Beyond Global',
    kitName: 'Bandai HGUC 1/144 RX-78-2 Gundam [Beyond Global]',
    scale: '1/144',
    grade: 'HGUC',
    accentColor: '#2563EB',
    verifiedColorLabel: 'Màu Nhựa Bandai Beyond Global',
    tags: ['UC 0079', 'HGUC 1/144', 'K-Articulation', 'Classic Gunpla'],
    summary: 'HGUC 1/144 kỷ niệm 40 năm tối ưu biên độ khớp cơ học, 24 bước gọn gàng, 6 vỉ nhựa kèm lưỡi Beam Saber SB-13.',
    modelConfig: {
      silhouette: 'rx78_classic',
      palette: {
        primary: '#edf1f7',
        secondary: '#dc2626',
        frame: '#475569',
        accent: '#1d4ed8',
        clear: '#fb7185'
      },
      headStyle: 'rx78_classic',
      backpackStyle: 'twin_saber_pack',
      weaponStyle: 'beam_rifle_shield_saber',
      hasSpecialDeploy: false,
      specialDeployLabel: null
    },
    runners,
    accessories,
    sections,
    eraSpecs,
    decalZones,
    stepDecalNotes,
    internalDecalTraps
  });
}

// ============================================================================
// 5. KIT 3 — MOTOR NUCLEAR MNQ-XH05 AO BING (1/100 ALLOY MG)
//    Targets: 28 steps | 12 runners (incl. H1) | 3 accessories (incl. ALLOY_FRAME) | 312 pcs
// ============================================================================

function buildMnqAobing() {
  const runners = {
    A1: { color: '#eef4fb', name: 'Trắng Ngọc Giáp Băng Long', mat: 'armor', isHub: false },
    A2: { color: '#bae6fd', name: 'Xanh Băng Giáp Phân Lớp', mat: 'armor', isHub: false },
    B1: { color: '#0284c7', name: 'Xanh Thiên Thanh Giáp Chính', mat: 'navy', isHub: false },
    B2: { color: '#1e3a8a', name: 'Xanh Hải Quân Khối Sâu', mat: 'navy', isHub: false },
    C1: { color: '#374151', name: 'Xám Gunmetal Lõi Khớp', mat: 'frame', isHub: true },
    D1: { color: '#eab308', name: 'Vàng Kim Hoa Văn Long Lân', mat: 'gold', isHub: true },
    E1: { color: '#dbe4ee', name: 'Bạc Phay Piston & Sống Đao', mat: 'metal', isHub: false },
    F1: { color: '#475569', name: 'Xám Đậm Khung Cánh & Đế', mat: 'frame', isHub: false },
    G1: { color: '#0369a1', name: 'Xanh Lam Đậm Vây Lưng', mat: 'navy', isHub: false },
    G2: { color: '#e2eef8', name: 'Trắng Xanh Phiến Cánh Long', mat: 'armor', isHub: false },
    H1: { color: '#38bdf8', name: 'Lam Băng Trong Suốt Hiệu Ứng', mat: 'clear_cyan', isHub: false },
    H2: { color: '#10b981', name: 'Lục Bảo Cảm Biến & Lõi Mắt', mat: 'clear_green', isHub: false }
  };

  const accessories = [
    {
      code: 'ALLOY_FRAME',
      category: 'accessory',
      name: 'Khung Xương Hợp Kim Đúc Sẵn (Die-Cast Alloy)',
      color: '#64748b',
      isHub: false,
      retirePhase: 'accessory',
      retireStepId: '5-5',
      pieceCount: 1,
      pieceLabel: '1 bộ khung hợp kim',
      firstStep: '2-1',
      origPickups: 1,
      boxFetches: 1,
      sheet: null,
      note: 'Khung lõi hợp kim kẽm lắp sẵn khớp vai-hông-gối chịu lực cho đôi cánh Băng Long.'
    },
    {
      code: 'DRAGON_STAND',
      category: 'accessory',
      name: 'Đế Trưng Bày Long Cung & Thanh Đỡ Cánh',
      color: '#0ea5e9',
      isHub: false,
      retirePhase: 'accessory',
      retireStepId: '8-2',
      pieceCount: 5,
      pieceLabel: '5 chi tiết đế',
      firstStep: '8-1',
      origPickups: 1,
      boxFetches: 1,
      sheet: null,
      note: 'Bệ đứng bát giác cỡ lớn kèm ngàm khóa chịu tải cho thân hợp kim và 6 phiến cánh rồng.'
    },
    {
      code: 'DECAL_AO',
      category: 'accessory',
      name: 'Tờ Decal Nước Long Lân Băng Lam (#1–#64)',
      color: '#38bdf8',
      isHub: false,
      retirePhase: 'accessory',
      retireStepId: '8-2',
      pieceCount: 64,
      pieceLabel: '64 mã tem',
      firstStep: '1-1',
      origPickups: 1,
      boxFetches: 1,
      sheet: null,
      note: 'Tem nước họa tiết vảy rồng ánh bạc và ký hiệu đơn vị MNQ-XH05 Ao Bing.'
    }
  ];

  const sections = [
    finalizeSection(1, 'SEC-01', 'Đầu Long Tướng (Head Unit)', 1, 'head', [
      makeStep({
        step: '1-1',
        title: 'Lõi đầu Long Tướng, cụm mắt lục bảo & cảm biến trán',
        diagramKind: 'head_core',
        axis: [0, 0, 1],
        desc: 'Ghép mắt trong suốt H2① vào lõi sọ C1① cùng mặt nạ trắng ngọc A1① và viền vàng D1①.',
        parts: [['C1', '1', 2], ['H2', '1', 2], ['A1', '1', 2], ['B2', '1', 2], ['D1', '1', 1]],
        microLabels: [
          'Bước ①: Gắn thấu kính mắt lục bảo H2① vào lõi sọ C1① (dán lót phản quang #1)',
          'Bước ②: Lắp mặt nạ A1①, hàm B2① và khảm viền vàng D1①'
        ]
      }),
      makeStep({
        step: '1-2',
        title: 'Vỏ mũ giáp nhiều tầng & má che sườn lam băng',
        diagramKind: 'head_shell',
        axis: [0, 1, 0],
        desc: 'Bọc vỏ mũ giáp sắc nhọn đa tầng phối trắng ngọc A1②, xanh băng A2① và thanh bạc E1①.',
        parts: [['A1', '2', 2], ['A2', '1', 2], ['B1', '1', 2], ['B2', '2', 2], ['E1', '1', 2]],
        prereqSteps: ['1-1'],
        microLabels: [
          'Bước ①: Ốp vòm mũ trắng A1② và lớp xanh băng A2① lên lõi đầu 1-1',
          'Bước ②: Gài hai má che sườn B1①–B2② cùng ống bạc E1①'
        ]
      }),
      makeStep({
        step: '1-3',
        title: 'Sừng Rồng vàng kim 4 nhánh & đỉnh mào pha lê băng',
        diagramKind: 'head_vfin',
        axis: [0, 0.4, 1],
        desc: 'Gắn cặp sừng rồng vàng kim D1②–③ vươn cao cùng tinh thể lam trong suốt H1①.',
        parts: [['D1', '2', 2], ['D1', '3', 2], ['H1', '1', 2], ['A1', '3', 2], ['H2', '2', 1]],
        prereqSteps: ['1-2'],
        microLabels: [
          'Bước ①: Khóa tinh thể trán H1① và cảm biến đỉnh H2② vào nắp A1③',
          'Bước ②: Gắn 4 nhánh sừng Long Vương vàng kim D1②–D1③'
        ]
      })
    ]),
    finalizeSection(2, 'SEC-02', 'Ngực & Khung Hợp Kim (Torso)', 1, 'torso', [
      makeStep({
        step: '2-1',
        title: 'Ốp sống lưng bọc khung hợp kim & xy-lanh eo bạc',
        diagramKind: 'torso_spine',
        axis: [0, 1, 0],
        desc: 'Bọc áo khóa nhựa chịu lực quanh cụm trục sống khung hợp kim ALLOY_FRAME và lắp piston bạc E1②.',
        parts: [['C1', '2', 3], ['F1', '1', 2], ['E1', '2', 2], ['B2', '3', 2], ['D1', '4', 2]],
        microLabels: [
          'Bước ①: Kẹp vỏ định vị C1② và F1① ôm chặt lõi eo hợp kim',
          'Bước ②: Gắn cặp xy-lanh bạc E1②, ốp xanh đậm B2③ và chốt vàng D1④'
        ]
      }),
      makeStep({
        step: '2-2',
        title: 'Lõi buồng lái ngực trong & lò phản ứng băng lam',
        diagramKind: 'torso_core',
        axis: [0, 0, 1],
        desc: 'Lắp khoang lõi ngực phát sáng bằng tinh thể lam trong H1② và thấu kính H2③.',
        parts: [['C1', '3', 3], ['H1', '2', 2], ['H2', '3', 1], ['B1', '2', 3], ['A2', '2', 3]],
        prereqSteps: ['2-1'],
        microLabels: [
          'Bước ①: Đặt tinh thể lò phản ứng H1② và cảm biến H2③ vào khung C1③',
          'Bước ②: Cố định khoang ngực trong xanh B1② và lớp giáp băng A2②'
        ]
      }),
      makeStep({
        step: '2-3',
        title: 'Giáp ngực chia tầng trắng-xanh & cổ áo long lân',
        diagramKind: 'torso_armor',
        axis: [0, 0, 1],
        desc: 'Xếp tầng giáp ngực góc cạnh vát nhọn kiểu Long Tướng với viền vàng nổi D1⑤.',
        parts: [['A1', '4', 4], ['B1', '3', 3], ['B2', '4', 3], ['D1', '5', 2]],
        prereqSteps: ['2-2'],
        microLabels: [
          'Bước ①: Lắp lớp giáp ngực trắng A1④ và cánh ngực xanh B1③',
          'Bước ②: Khóa vòng cổ B2④ và huy hiệu rồng vàng kim D1⑤'
        ]
      }),
      makeStep({
        step: '2-4',
        title: 'Hốc tản nhiệt ngực vàng kim & khóa vai chịu lực',
        diagramKind: 'torso_vents',
        axis: [0, 0.4, 1],
        desc: 'Hoàn thiện khe tỏa nhiệt ngực vàng kim và ốp gia cường ổ khớp vai hợp kim.',
        parts: [['D1', '6', 3], ['E1', '3', 2], ['A2', '3', 3], ['C1', '4', 3]],
        prereqSteps: ['2-3'],
        microLabels: [
          'Bước ①: Cài hốc gió vàng D1⑥ cùng lưới kim loại bạc E1③ ở mặt ngực',
          'Bước ②: Đóng ốp khóa vai A2③ và C1④ lên trục vai chịu lực'
        ]
      })
    ]),
    finalizeSection(3, 'SEC-03', 'Hai Tay & Giáp Vai Long Lân (Arms)', 1, 'arms', [
      makeStep({
        step: '3-1',
        title: 'Ốp khung bắp tay hợp kim & trục khuỷu piston bạc',
        diagramKind: 'arm_frame',
        qtyMult: 'x2',
        axis: [1, 0, 0],
        desc: 'Bọc ốp bắp tay quanh trục tay hợp kim và lắp ống piston bạc E1④ liên động theo khớp khuỷu.',
        parts: [['C1', '5', 4], ['E1', '4', 4], ['B2', '5', 4], ['D1', '7', 2]],
        microLabels: [
          'Bước ①: Ghép vỏ khung bắp tay C1⑤ và piston bạc E1④ cho 2 tay',
          'Bước ②: Lắp giáp bắp tay xanh đậm B2⑤ kèm đai vàng D1⑦'
        ]
      }),
      makeStep({
        step: '3-2',
        title: 'Giáp cẳng tay vuốt rồng, phiến băng trong & bàn tay',
        diagramKind: 'arm_gauntlet',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [1, 0, 0],
        desc: 'Hoàn thiện giáp cẳng tay sắc bén gắn lưỡi pha lê băng H1③ và cặp bàn tay cầm thương.',
        parts: [['A1', '5', 4], ['B1', '4', 4], ['H1', '3', 2], ['C1', '6', 4]],
        prereqSteps: ['3-1'],
        microLabels: [
          'Bước ①: Đóng vỏ cẳng tay trắng A1⑤ và vây xanh B1④ theo đúng bên L/R',
          'Bước ②: Gắn phiến băng trong H1③ cùng bộ bàn tay C1⑥'
        ]
      }),
      makeStep({
        step: '3-3',
        title: 'Đôi giáp vai nhọn đa tầng viền vàng long lân',
        diagramKind: 'shoulder_pauldron',
        qtyMult: 'x2',
        axis: [0, 1, 0],
        desc: 'Lắp 2 cụm giáp vai xòe lớn nhiều tầng có cánh phụ mở góc khi giơ tay.',
        parts: [['A1', '6', 4], ['A2', '4', 4], ['B1', '5', 2], ['D1', '8', 4]],
        microLabels: [
          'Bước ①: Xếp giáp vai chính A1⑥ cùng tầng phụ xanh băng A2④',
          'Bước ②: Khóa vây vai B1⑤ và 4 thanh viền vàng long lân D1⑧'
        ]
      }),
      makeStep({
        step: '3-4',
        title: 'Hợp thể Thân Trên Ao Bing (Đầu + Ngực + Vai + 2 Tay)',
        diagramKind: 'upper_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Lắp đầu Long Tướng 1-3, giáp vai 3-3 và 2 tay 3-2 lên thân ngực 2-4.',
        parts: [],
        prereqSteps: ['1-3', '2-4', '3-2', '3-3'],
        microLabels: [
          'Bước ①: Khóa đôi giáp vai 3-3 và hai tay 3-2 vào trục vai hợp kim',
          'Bước ②: Lắp cụm đầu Long Tướng 1-3 vào khớp cổ thân trên 2-4'
        ]
      })
    ]),
    finalizeSection(4, 'SEC-04', 'Eo & Giáp Váy Vảy Rồng (Waist)', 2, 'waist', [
      makeStep({
        step: '4-1',
        title: 'Ốp khóa khung chậu hợp kim & khe tỏa nhiệt bụng',
        diagramKind: 'waist_frame',
        axis: [0, -1, 0],
        desc: 'Gia cố vỏ khung chậu xung quanh cụm háng kim loại với ốp C1⑦ và F1②.',
        parts: [['C1', '7', 3], ['F1', '2', 3], ['B2', '6', 2], ['D1', '9', 2]],
        microLabels: [
          'Bước ①: Kẹp vỏ khung chậu C1⑦ và khung phụ F1② quanh trục háng',
          'Bước ②: Gắn khóa trung tâm xanh đậm B2⑥ cùng tấm huy hiệu vàng D1⑨'
        ]
      }),
      makeStep({
        step: '4-2',
        title: 'Giáp váy trước vảy rồng & lá giáp tầng xanh băng',
        diagramKind: 'waist_skirts',
        axis: [0, 0, 1],
        desc: 'Lắp hai tấm váy trước dài chia lớp vảy rồng có khớp mở tách góc linh hoạt.',
        parts: [['A1', '7', 4], ['A2', '5', 4], ['B1', '6', 2], ['D1', '10', 2]],
        prereqSteps: ['4-1'],
        microLabels: [
          'Bước ①: Xếp lớp giáp váy trắng A1⑦ và vảy xanh băng A2⑤',
          'Bước ②: Cài chốt bản lề B1⑥ cùng đường gân vàng D1⑩ vào khung 4-1'
        ]
      }),
      makeStep({
        step: '4-3',
        title: 'Giáp váy hông cánh vây & váy sau gắn đuôi đẩy',
        diagramKind: 'waist_skirts',
        axis: [0, 0, -1],
        desc: 'Hoàn thiện cặp giáp hông nhọn vươn về sau và giáp váy sau tích hợp hốc phản lực bạc.',
        parts: [['B1', '7', 4], ['G1', '1', 4], ['E1', '5', 2]],
        prereqSteps: ['4-1'],
        microLabels: [
          'Bước ①: Ghép cánh vây hông B1⑦ và G1① đối xứng hai bên hông',
          'Bước ②: Gắn đầu phun phản lực bạc E1⑤ vào cụm váy sau'
        ]
      })
    ]),
    finalizeSection(5, 'SEC-05', 'Đôi Chân Hợp Kim & Đại Hợp Thể (Legs)', 2, 'legs', [
      makeStep({
        step: '5-1',
        title: 'Giáp đùi trượt tách khe & ống thủy lực bạc',
        diagramKind: 'leg_thigh',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Bọc giáp đùi tách mảng quanh khung đùi hợp kim kèm xy-lanh bạc E1⑥ lộ cơ khí.',
        parts: [['A1', '8', 4], ['A2', '6', 4], ['E1', '6', 2], ['C1', '8', 2]],
        microLabels: [
          'Bước ①: Gắn ống piston bạc E1⑥ và ngàm trượt C1⑧ vào trục đùi',
          'Bước ②: Đóng mảng giáp đùi trắng A1⑧ và xanh băng A2⑥'
        ]
      }),
      makeStep({
        step: '5-2',
        title: 'Mũi giáp đầu gối nhọn viền vàng & pha lê băng',
        diagramKind: 'leg_knee',
        qtyMult: 'x2',
        axis: [0, 0, 1],
        desc: 'Lắp khiên che gối nhọn kiểu chiến tướng khảm tinh thể lam trong H1④.',
        parts: [['B1', '8', 4], ['D1', '11', 4], ['H1', '4', 2], ['C1', '9', 2]],
        prereqSteps: ['5-1'],
        microLabels: [
          'Bước ①: Khảm tinh thể lam H1④ và viền vàng D1⑪ lên khiên gối B1⑧',
          'Bước ②: Nối thanh trượt gối C1⑨ liên kết vào cụm đùi 5-1'
        ]
      }),
      makeStep({
        step: '5-3',
        title: 'Giáp bắp chân vây đẩy sau & ống quyển chia mảng',
        diagramKind: 'leg_calf',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [0, -1, 0],
        desc: 'Lắp giáp ống chân nhiều mảng kèm cánh vây ổn định mặt sau bắp chân.',
        parts: [['A1', '9', 4], ['B2', '7', 4], ['G1', '2', 4], ['F1', '3', 4]],
        prereqSteps: ['5-2'],
        microLabels: [
          'Bước ①: Lắp khung xương đỡ sau F1③ và vỏ bắp chân xanh đậm B2⑦',
          'Bước ②: Đóng giáp ống quyển trắng A1⑨ cùng cặp vây đẩy G1②'
        ]
      }),
      makeStep({
        step: '5-4',
        title: 'Bàn chân giáp long trảo & gót giữ thăng bằng',
        diagramKind: 'leg_foot',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Hoàn thiện cặp bàn chân mũi nhọn chia đốt bám sàn chịu tải trọng khung hợp kim.',
        parts: [['B2', '8', 4], ['A2', '7', 4], ['D1', '12', 2], ['F1', '4', 2]],
        microLabels: [
          'Bước ①: Ghép đế chân chịu tải F1④ với mũi giáp xanh đậm B2⑧',
          'Bước ②: Lắp mui chân xanh băng A2⑦ và móng khóa vàng D1⑫'
        ]
      }),
      makeStep({
        step: '5-5',
        title: 'Hợp thể Cơ Thể Ao Bing Hợp Kim Hoàn Chỉnh',
        diagramKind: 'ms_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Liên kết đôi bàn chân 5-4, chân 5-3, cụm eo 4-2/4-3 và thân trên 3-4.',
        parts: [],
        prereqSteps: ['3-4', '4-2', '4-3', '5-3', '5-4'],
        microLabels: [
          'Bước ①: Gài bàn chân 5-4 vào khớp cổ chân của hai ống chân 5-3',
          'Bước ②: Khóa đôi chân vào trục háng hợp kim và nối thân trên 3-4'
        ]
      })
    ]),
    finalizeSection(6, 'SEC-06', 'Backpack Long Dực (Backpack)', 3, 'backpack', [
      makeStep({
        step: '6-1',
        title: 'Lõi ba lô Long Dực & bản lề chịu tải kép',
        diagramKind: 'backpack_core',
        axis: [0, 0, -1],
        desc: 'Lắp khối ba lô trung tâm tích hợp bánh răng khóa góc chịu trọng lượng 6 phiến cánh Băng Long.',
        parts: [['F1', '5', 4], ['C1', '10', 4], ['B2', '9', 2], ['D1', '13', 2]],
        microLabels: [
          'Bước ①: Ghép lõi khung tải F1⑤ và cặp bánh răng khóa C1⑩',
          'Bước ②: Đóng vỏ lưng B2⑨ cùng tấm khóa vàng trung tâm D1⑬'
        ]
      }),
      makeStep({
        step: '6-2',
        title: '4 cụm đẩy phản lực lưng & ống phun kim loại',
        diagramKind: 'backpack_verniers',
        axis: [0, -1, -0.5],
        desc: 'Gắn 4 loa phản lực bạc phay E1⑦ kèm thấu kính năng lượng H2④.',
        parts: [['E1', '7', 4], ['G1', '3', 4], ['B1', '9', 2], ['H2', '4', 2]],
        prereqSteps: ['6-1'],
        microLabels: [
          'Bước ①: Lắp 4 loa chuông phản lực bạc E1⑦ vào bầu đẩy G1③',
          'Bước ②: Cố định cụm đẩy lên lưng ba lô 6-1 cùng viền B1⑨ và mắt cảm biến H2④'
        ]
      }),
      makeStep({
        step: '6-3',
        title: 'Tay đòn treo 6 phiến cánh Băng Long hai bên',
        diagramKind: 'backpack_hangers',
        axis: [1, 0, -1],
        desc: 'Lắp hai cụm tay đòn đa khớp gập mở cánh theo biên độ rộng 160°.',
        parts: [['F1', '6', 4], ['G1', '4', 4], ['D1', '14', 2]],
        prereqSteps: ['6-2'],
        microLabels: [
          'Bước ①: Ghép khớp gập tay đòn F1⑥ với vỏ ốp xanh đậm G1④',
          'Bước ②: Chốt khóa bản lề vàng D1⑭ vào hai bên sườn ba lô 6-2'
        ]
      })
    ]),
    finalizeSection(7, 'SEC-07', 'Cánh Băng Long & Trường Thương (Dragon Wings)', 3, 'funnels', [
      makeStep({
        step: '7-1',
        title: 'Khung gốc cánh rồng & cơ cấu mở nan quạt',
        diagramKind: 'funnel_dock',
        qtyMult: 'x2',
        axis: [1, 0, 0],
        desc: 'Lắp 2 bộ trục gốc cánh cho phép xòe tròn 6 phiến lông vũ Băng Long đồng bộ.',
        parts: [['F1', '7', 4], ['G1', '5', 4], ['G2', '1', 4], ['D1', '15', 2]],
        microLabels: [
          'Bước ①: Lắp khung trượt nan quạt F1⑦ vào vỏ trục G1⑤',
          'Bước ②: Ốp giáp gốc cánh G2① và khóa chốt vàng D1⑮'
        ]
      }),
      makeStep({
        step: '7-2',
        title: '6 phiến lông cánh Băng Long trắng xanh & lưỡi băng H1',
        diagramKind: 'funnel_blade',
        qtyMult: 'x6',
        axis: [0, 1, 0],
        desc: 'Lắp đồng loạt 6 phiến cánh sắc nhọn kẹp lõi hiệu ứng băng lam trong suốt H1⑤.',
        parts: [['G2', '2', 6], ['G1', '6', 6], ['H1', '5', 6]],
        prereqSteps: ['7-1'],
        microLabels: [
          'Bước ①: Kẹp 6 lõi lưỡi băng trong suốt H1⑤ vào khung dẫn G1⑥',
          'Bước ②: Ép 6 bản cánh trắng xanh G2② khóa chặt lưỡi băng'
        ]
      }),
      makeStep({
        step: '7-3',
        title: 'Băng Long Phương Thiên Họa Kích (Trường Thương + Lưỡi Lam)',
        diagramKind: 'saber',
        axis: [0, 1, 0],
        desc: 'Lắp cây trường thương dài 32 cm gồm cán thép bạc, ngàm rồng vàng và lưỡi băng trong suốt H1⑥.',
        parts: [['E1', '8', 4], ['F1', '8', 4], ['D1', '16', 2], ['H1', '6', 4]],
        microLabels: [
          'Bước ①: Nối thanh cán trường thương F1⑧ bọc ống kim loại bạc E1⑧',
          'Bước ②: Gắn đầu rồng vàng D1⑯ và kẹp bộ lưỡi băng trong suốt H1⑥'
        ]
      }),
      makeStep({
        step: '7-4',
        title: 'Khóa liên kết đôi cánh Băng Long 6+6 & vây đuôi',
        diagramKind: 'funnel_stack',
        axis: [1, 0, 0],
        desc: 'Gài 6 phiến cánh 7-2 vào khung gốc 7-1 tạo thành cặp cánh Băng Long đối xứng hoàn chỉnh.',
        parts: [['G2', '3', 4], ['G1', '7', 4], ['B1', '10', 2], ['H2', '5', 2]],
        prereqSteps: ['7-2'],
        microLabels: [
          'Bước ①: Gắn lần lượt 6 phiến cánh 7-2 lên trục nan quạt 7-1 kèm chốt G2③–G1⑦',
          'Bước ②: Lắp vây đuôi phụ B1⑩ và tinh thể lục bảo H2⑤ hoàn thiện đôi cánh'
        ]
      })
    ]),
    finalizeSection(8, 'SEC-08', 'Đế Long Cung & Full-Loadout (Stand & Final)', 3, 'stand_final', [
      makeStep({
        step: '8-1',
        title: 'Cụm trụ đỡ đế Long Cung & giá chống cánh rời',
        diagramKind: 'action_base',
        axis: [0, 1, 0],
        desc: 'Lắp trụ nâng khóa răng cưa F1⑨–⑩ cùng thanh hiệu ứng trong suốt H1⑦ gắn vào bệ DRAGON_STAND.',
        parts: [['F1', '9', 4], ['F1', '10', 4], ['H1', '7', 4]],
        microLabels: [
          'Bước ①: Ghép thân trụ khóa răng F1⑨–F1⑩ cố định lên bệ đứng Long Cung',
          'Bước ②: Gài 4 thanh đỡ hiệu ứng trong suốt H1⑦ cho thế bay lơ lửng'
        ]
      }),
      makeStep({
        step: '8-2',
        title: 'Hợp thể Full-Loadout Ao Bing + Đôi Cánh Băng Long + Trường Thương',
        diagramKind: 'final_loadout',
        isCombineStep: true,
        axis: [0, 0, 1],
        desc: 'Gắn Backpack 6-3 và đôi cánh 7-4 lên thân Ao Bing 5-5, đặt lên đế 8-1 và trao Trường Thương 7-3.',
        parts: [['G2', '4', 4], ['D1', '17', 2], ['C1', '11', 2]],
        prereqSteps: ['5-5', '6-3', '7-3', '7-4', '8-1'],
        microLabels: [
          'Bước ①: Khóa chốt lưng C1⑪ và viền vàng D1⑰ khi lắp Backpack 6-3 cùng đôi cánh 7-4',
          'Bước ②: Đặt Ao Bing lên trụ đế 8-1, cài vây phụ G2④ và lắp Trường Thương 7-3 vào tay'
        ]
      })
    ])
  ];

  const eraSpecs = [
    {
      era: 1,
      title: 'Giai Đoạn 1: Đầu Long Tướng, Thân Hợp Kim & Hai Tay',
      groups: [
        [['1-1', '1-2', '1-3']],
        [['2-1', '2-2', '2-3', '2-4']],
        [['3-1', '3-2'], ['3-3']],
        [['3-4']]
      ]
    },
    {
      era: 2,
      title: 'Giai Đoạn 2: Khung Eo, Đôi Chân & Đại Hợp Thể',
      groups: [
        [['4-1']],
        [['4-2'], ['4-3'], ['5-1', '5-2', '5-3'], ['5-4']],
        [['5-5']]
      ]
    },
    {
      era: 3,
      title: 'Giai Đoạn 3: Backpack, Đôi Cánh Băng Long & Trường Thương',
      groups: [
        [['6-1', '6-2', '6-3'], ['7-1', '7-2', '7-4'], ['7-3'], ['8-1']],
        [['8-2']]
      ]
    }
  ];

  const decalZones = [
    {
      id: 'DZ-01',
      code: 'HEAD-01',
      sculptCode: 'DRAGON_HEAD',
      title: 'Đầu Long Tướng & Tinh Thể Mào',
      step: '1-1',
      stepRefs: ['1-1', '1-3'],
      decalNumbers: ['#1', '#2–#5'],
      meshCount: 2,
      teardownTip: 'Dán tem phản quang lót mắt #1 ngay Bước 1-1; các tem viền nhỏ #2–#5 dán dọc hai má mũ trắng ngọc.',
      tip: 'Lót tem phản quang #1 sau thấu kính mắt H2① trước khi đóng vỏ mũ.',
      target: [0, 8.6, 0.2],
      camPos: [0.4, 8.6, 2.3],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-02',
      code: 'CHEST-02',
      sculptCode: 'CHEST_ARMOR',
      title: 'Giáp Ngực & Cổ Áo Long Lân',
      step: '2-3',
      stepRefs: ['2-3', '2-4'],
      decalNumbers: ['#6–#14'],
      meshCount: 2,
      teardownTip: 'Căn tem hoa văn vảy rồng ánh bạc #6–#14 đối xứng trên hai cánh ngực xanh thiên thanh B1③.',
      tip: 'Căn đối xứng bộ tem bạc theo sống ngực chữ V.',
      target: [0, 7.3, 0.6],
      camPos: [0.3, 7.7, 3.8],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-03',
      code: 'SHOULDER-03',
      sculptCode: 'SHOULDER_PAULDRONS',
      title: 'Đôi Giáp Vai Đa Tầng',
      step: '3-3',
      stepRefs: ['3-3'],
      decalNumbers: ['#15–#26'],
      meshCount: 4,
      teardownTip: 'Tháo rời hai cụm vai lớn khỏi trục vai hợp kim để đặt phẳng khi trượt decal nước dài #15–#26.',
      tip: 'Đặt phẳng hai tầng giáp vai để tránh rách tem dài.',
      target: [0, 7.5, 0.15],
      camPos: [0.45, 7.9, 6.2],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-04',
      code: 'SKIRTS-04',
      sculptCode: 'WAIST_SKIRTS',
      title: 'Giáp Váy Vảy Rồng Trước & Hông',
      step: '4-2',
      stepRefs: ['4-2', '4-3'],
      decalNumbers: ['#27–#36'],
      meshCount: 2,
      teardownTip: 'Nhấc từng lá giáp váy trước A1⑦ và vây hông B1⑦ để dán hoa văn bạc gọn mép.',
      tip: 'Dán dải ký hiệu MNQ-XH05 dọc mép dưới váy trước.',
      target: [0, 5.2, 0.55],
      camPos: [0.3, 5.5, 3.5],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-05',
      code: 'LEGS-05',
      sculptCode: 'LEGS_GREAVES',
      title: 'Giáp Đùi & Ống Chân Vây Đẩy',
      step: '5-3',
      stepRefs: ['5-1', '5-3'],
      decalNumbers: ['#37–#48'],
      meshCount: 4,
      teardownTip: 'Đặt nghiêng từng chân trên khăn mềm để dán các tem stencil cảnh báo dọc ống quyển trắng A1⑨.',
      tip: 'Lăn tăm bông đẩy bọt khí trên mặt cong giáp bắp chân.',
      target: [0, 2.5, 0.45],
      camPos: [-3.4, 2.7, 2.4],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-06',
      code: 'WINGS-06',
      sculptCode: 'DRAGON_WINGS',
      title: '6 Phiến Cánh Băng Long & Trường Thương',
      step: '7-2',
      stepRefs: ['7-2', '7-3', '7-4'],
      decalNumbers: ['#49–#64'],
      meshCount: 6,
      teardownTip: 'Trải rời 6 phiến cánh G2② trước khi gài vào trục nan quạt 7-4 để căn thẳng dải vạch băng lam #49–#64.',
      tip: 'Dán tem trên từng phiến cánh rời trước khi ghép lên trục nan quạt.',
      target: [0, 8.8, -1.4],
      camPos: [0.6, 9.2, 9.8],
      sheetRef: null,
      manualScanPage: null
    }
  ];

  const stepDecalNotes = {
    '1-1': 'Dán lót phản quang #1 phía sau thấu kính mắt lục bảo H2(1)',
    '2-3': 'Dán hoa văn bạc Long Lân (#6–#14) đối xứng hai bên giáp ngực',
    '3-3': 'Dán ký hiệu MNQ-XH05 (#15–#26) dọc các tầng giáp vai nhọn',
    '4-2': 'Dán viền bạc (#27–#36) lên giáp váy trước và vây hông',
    '5-3': 'Dán stencil kỹ thuật (#37–#48) dọc giáp ống quyển và bắp chân',
    '7-2': 'Dán bộ tem băng lam (#49–#64) lên cả 6 phiến cánh Băng Long'
  };

  const internalDecalTraps = {
    '1-1': {
      decalId: '#1',
      partRef: 'H2(1)',
      warning: 'Ngoại lệ Lõi Mắt Kín #1: Dán tem phản quang #1 phía sau thấu kính mắt H2① ngay Bước 1-1 trước khi đóng vỏ mũ 1-2!'
    }
  };

  return buildProceduralKit({
    id: 'mnq-xh05-aobing',
    code: 'MNQ-XH05',
    brand: 'Motor Nuclear',
    origin: 'CN',
    name: 'MNQ-XH05 Ao Bing — Bạch Long Chiến Tướng',
    shortName: 'MNQ-XH05 Ao Bing',
    kitName: 'Motor Nuclear 1/100 Alloy MG MNQ-XH05 Ao Bing',
    scale: '1/100',
    grade: 'Alloy MG',
    accentColor: '#0EA5E9',
    verifiedColorLabel: 'Sơn Long Lân Băng Lam',
    tags: ['Alloy Frame', '1/100 MG', 'Dragon Wings', 'Motor Nuclear'],
    summary: 'Kit 1/100 khung xương hợp kim die-cast từ Motor Nuclear: 28 bước, 12 vỉ nhựa (gồm hiệu ứng băng H1) + 3 phụ kiện & 6 phiến cánh Băng Long.',
    modelConfig: {
      silhouette: 'dragon_mecha',
      palette: {
        primary: '#eef4fb',
        secondary: '#0284c7',
        frame: '#374151',
        accent: '#eab308',
        clear: '#38bdf8'
      },
      headStyle: 'dragon_crest',
      backpackStyle: 'dragon_wings',
      weaponStyle: 'halberd_dragon_spear',
      hasSpecialDeploy: true,
      specialDeployLabel: 'Triển khai Cánh Băng Long'
    },
    runners,
    accessories,
    sections,
    eraSpecs,
    decalZones,
    stepDecalNotes,
    internalDecalTraps
  });
}

// ============================================================================
// 6. KIT 4 — IN ERA+ RMD-01 RULING TYPE 01 (1/100 RMD)
//    Targets: 24 steps | 10 runners | 2 accessories (incl. METAL_FRAME) | 264 pcs
// ============================================================================

function buildIneraRulingType01() {
  const runners = {
    A1: { color: '#dce2ea', name: 'Xám Trắng Giáp Chiến Thuật', mat: 'armor', isHub: false },
    A2: { color: '#94a3b8', name: 'Xám Đá Phân Mảng Giáp', mat: 'armor', isHub: false },
    B1: { color: '#1f2937', name: 'Đen Than Giáp Nặng', mat: 'navy', isHub: false },
    B2: { color: '#334155', name: 'Xám Chì Ốp Vai & Súng', mat: 'navy', isHub: false },
    C1: { color: '#475569', name: 'Xám Khung Nội Xương Chính', mat: 'frame', isHub: true },
    C2: { color: '#52525b', name: 'Xám Kẽm Khớp Nặng & Ray Pháo', mat: 'frame', isHub: false },
    D1: { color: '#d97706', name: 'Vàng Hổ Phách Tản Nhiệt & Điểm Nhấn', mat: 'gold', isHub: true },
    E1: { color: '#cbd5e1', name: 'Bạc Thép Piston & Nòng Railgun', mat: 'metal', isHub: false },
    F1: { color: '#1e232b', name: 'Đen Mờ Lõi Backpack & Khiên', mat: 'navy', isHub: false },
    P1: { color: '#10b981', name: 'Lục Quang Học Kính Ngắm & Cảm Biến', mat: 'clear_green', isHub: false }
  };

  const accessories = [
    {
      code: 'METAL_FRAME',
      category: 'accessory',
      name: 'Khung Xương Kim Loại Đúc Sẵn RMD-01',
      color: '#64748b',
      isHub: false,
      retirePhase: 'accessory',
      retireStepId: '5-5',
      pieceCount: 1,
      pieceLabel: '1 khung kim loại',
      firstStep: '2-1',
      origPickups: 1,
      boxFetches: 1,
      sheet: null,
      note: 'Bộ khung kim loại chịu tải cho cặp pháo Railgun vai và giáp nặng Ruling Type 01.'
    },
    {
      code: 'DECAL_RMD',
      category: 'accessory',
      name: 'Tờ Decal Nước Ký Hiệu Chiến Thuật RMD-01 (#1–#52)',
      color: '#d97706',
      isHub: false,
      retirePhase: 'accessory',
      retireStepId: '7-3',
      pieceCount: 52,
      pieceLabel: '52 mã tem',
      firstStep: '1-1',
      origPickups: 1,
      boxFetches: 1,
      sheet: null,
      note: 'Tem nước stencil cảnh báo hổ phách-trắng chuẩn cơ khí quân sự RMD.'
    }
  ];

  const sections = [
    finalizeSection(1, 'SEC-01', 'Đầu Chiến Thuật (Head Unit)', 1, 'head', [
      makeStep({
        step: '1-1',
        title: 'Lõi cảm biến đầu chiến thuật, kính mắt lục P1 & mặt nạ',
        diagramKind: 'head_core',
        axis: [0, 0, 1],
        desc: 'Gắn bộ thấu kính mắt xanh lục P1① vào lõi đầu C1①, đóng mặt nạ xám trắng A1① và viền cam D1①.',
        parts: [['C1', '1', 2], ['P1', '1', 2], ['A1', '1', 2], ['B1', '1', 2], ['D1', '1', 2]],
        microLabels: [
          'Bước ①: Lắp thấu kính quang học P1① vào lõi đầu C1① (dán lót bạc #1)',
          'Bước ②: Đóng mặt nạ A1①, ốp cằm B1① và viền cảm biến hổ phách D1①'
        ]
      }),
      makeStep({
        step: '1-2',
        title: 'Vỏ mũ giáp góc cạnh, ăng-ten đôi & mào radar',
        diagramKind: 'head_vfin',
        axis: [0, 1, 0],
        desc: 'Đóng vỏ mũ đa diện quân sự với kính radar đỉnh P1② và cụm ăng-ten chữ V hổ phách.',
        parts: [['A1', '2', 2], ['A2', '1', 2], ['B2', '1', 2], ['D1', '2', 2], ['P1', '2', 2]],
        prereqSteps: ['1-1'],
        microLabels: [
          'Bước ①: Bọc vỏ mũ A1② và ốp phân mảng xám đá A2①–B2① quanh lõi 1-1',
          'Bước ②: Gắn kính radar P1② và cụm ăng-ten hổ phách D1②'
        ]
      })
    ]),
    finalizeSection(2, 'SEC-02', 'Ngực & Lõi Khung Kim Loại (Torso)', 1, 'torso', [
      makeStep({
        step: '2-1',
        title: 'Ốp khóa khung kim loại bụng & xy-lanh nghiêng lưng',
        diagramKind: 'torso_spine',
        axis: [0, 1, 0],
        desc: 'Bọc vỏ nhựa chịu lực C1②–C2① lên cột sống khung kim loại METAL_FRAME và lắp 2 ống thủy lực thép.',
        parts: [['C1', '2', 3], ['C2', '1', 3], ['E1', '1', 2], ['B1', '2', 2]],
        microLabels: [
          'Bước ①: Kẹp vỏ định vị C1②–C2① ôm cụm khớp eo khung kim loại',
          'Bước ②: Gắn cặp xy-lanh thép E1① và tấm che bụng đen than B1②'
        ]
      }),
      makeStep({
        step: '2-2',
        title: 'Lõi buồng lái bọc thép & lò phản ứng trung tâm',
        diagramKind: 'torso_core',
        axis: [0, 0, 1],
        desc: 'Lắp khoang lái mở nắp được kèm cảm biến xanh lục P1③ và thanh giằng hổ phách.',
        parts: [['C1', '3', 3], ['B1', '3', 3], ['A2', '2', 3], ['P1', '3', 1], ['D1', '3', 2]],
        prereqSteps: ['2-1'],
        microLabels: [
          'Bước ①: Ghép khoang lái B1③ và lõi C1③ cùng cảm biến P1③',
          'Bước ②: Lắp tấm bảo vệ xám đá A2② và thanh khóa D1③'
        ]
      }),
      makeStep({
        step: '2-3',
        title: 'Giáp ngực chữ V phân mảng đa tông & cổ chắn đạn',
        diagramKind: 'torso_armor',
        axis: [0, 0, 1],
        desc: 'Ốp hệ giáp ngực 3 tông xám-trắng-than sắc nét cùng cổ chắn đạn dày.',
        parts: [['A1', '3', 4], ['A2', '3', 4], ['B2', '2', 2], ['B1', '4', 2]],
        prereqSteps: ['2-2'],
        microLabels: [
          'Bước ①: Lắp mảng giáp ngực chính A1③ và phân mảng xám đá A2③',
          'Bước ②: Khóa vòng cổ chắn đạn B2② và ốp lưng B1④'
        ]
      }),
      makeStep({
        step: '2-4',
        title: '4 hốc tản nhiệt hổ phách & ngàm chịu lực vai',
        diagramKind: 'torso_vents',
        axis: [0, 0.4, 1],
        desc: 'Cài 4 cửa tản nhiệt màu hổ phách nổi bật và ốp chốt gia cố ổ khớp vai.',
        parts: [['D1', '4', 4], ['E1', '2', 2], ['C2', '2', 3], ['A1', '4', 3]],
        prereqSteps: ['2-3'],
        microLabels: [
          'Bước ①: Lắp 4 hốc tản nhiệt hổ phách D1④ cùng thanh bạc E1②',
          'Bước ②: Đóng chốt chịu lực vai C2② và viền trên A1④'
        ]
      })
    ]),
    finalizeSection(3, 'SEC-03', 'Hai Tay & Giáp Vai Hạng Nặng (Arms)', 1, 'arms', [
      makeStep({
        step: '3-1',
        title: 'Khung bắp tay giáp nặng & khớp khuỷu ống piston',
        diagramKind: 'arm_frame',
        qtyMult: 'x2',
        axis: [1, 0, 0],
        desc: 'Hoàn thiện khung bắp tay và khớp khuỷu gập sâu tích hợp ống thủy lực thép E1③.',
        parts: [['C1', '4', 4], ['C2', '3', 4], ['E1', '3', 4], ['B1', '5', 2]],
        microLabels: [
          'Bước ①: Ghép khung bắp tay C1④–C2③ và lắp cặp piston bạc E1③',
          'Bước ②: Khóa ống bắp tay đen than B1⑤ cho cả 2 tay'
        ]
      }),
      makeStep({
        step: '3-2',
        title: 'Giáp cẳng tay gắn khiên & cặp bàn tay chiến thuật',
        diagramKind: 'arm_gauntlet',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [1, 0, 0],
        desc: 'Đóng vỏ cẳng tay tích hợp chốt cài khiên vuông và lắp bộ bàn tay chiến thuật.',
        parts: [['A1', '5', 4], ['A2', '4', 4], ['B2', '3', 4], ['D1', '5', 2]],
        prereqSteps: ['3-1'],
        microLabels: [
          'Bước ①: Lắp giáp cẳng tay hai tông A1⑤–A2④ đúng bên Trái/Phải',
          'Bước ②: Gắn ổ gài khiên B2③ và chi tiết hổ phách D1⑤'
        ]
      }),
      makeStep({
        step: '3-3',
        title: 'Đôi giáp vai vuông cỡ đại có ray gắn vũ khí',
        diagramKind: 'shoulder_pauldron',
        qtyMult: 'x2',
        axis: [0, 1, 0],
        desc: 'Lắp 2 khối giáp vai hạng nặng vát chamfer sắc nét có nắp mở khe tản nhiệt.',
        parts: [['A1', '6', 4], ['B1', '6', 4], ['D1', '6', 2], ['C1', '5', 2]],
        microLabels: [
          'Bước ①: Ghép vỏ giáp vai A1⑥ và khung mặt trong đen than B1⑥',
          'Bước ②: Cài thanh nối vai C1⑤ cùng chốt cánh gió hổ phách D1⑥'
        ]
      }),
      makeStep({
        step: '3-4',
        title: 'Hợp thể Thân Trên Ruling Type 01',
        diagramKind: 'upper_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Lắp đầu 1-2, đôi giáp vai 3-3 và 2 tay 3-2 vào thân ngực 2-4.',
        parts: [],
        prereqSteps: ['1-2', '2-4', '3-2', '3-3'],
        microLabels: [
          'Bước ①: Gài hai giáp vai 3-3 và hai cánh tay 3-2 vào chốt vai kim loại',
          'Bước ②: Lắp cụm đầu 1-2 vào trục cổ thân trên 2-4'
        ]
      })
    ]),
    finalizeSection(4, 'SEC-04', 'Eo & Giáp Váy Chiến Thuật (Waist)', 2, 'waist', [
      makeStep({
        step: '4-1',
        title: 'Ốp khóa khung háng kim loại & khớp trượt biên độ',
        diagramKind: 'waist_frame',
        axis: [0, -1, 0],
        desc: 'Bọc ốp định vị quanh trục háng kim loại và gắn khóa trục giữa B1⑦.',
        parts: [['C1', '6', 3], ['C2', '4', 3], ['B1', '7', 2], ['D1', '7', 2]],
        microLabels: [
          'Bước ①: Kẹp vỏ định vị C1⑥–C2④ quanh khớp háng kim loại',
          'Bước ②: Khóa khối trung tâm B1⑦ và vạch nhấn hổ phách D1⑦'
        ]
      }),
      makeStep({
        step: '4-2',
        title: 'Giáp váy trước chữ nhật đa tầng & khe thông gió cam',
        diagramKind: 'waist_skirts',
        axis: [0, 0, 1],
        desc: 'Lắp hai tấm váy trước chia lớp xám-trắng có cửa thông gió hổ phách nổi khối.',
        parts: [['A1', '7', 4], ['A2', '5', 4], ['B2', '4', 2], ['D1', '8', 2]],
        prereqSteps: ['4-1'],
        microLabels: [
          'Bước ①: Xếp tầng giáp váy A1⑦ và A2⑤ trên bản lề B2④',
          'Bước ②: Cài khe thông gió hổ phách D1⑧ và gắn lên khung eo 4-1'
        ]
      }),
      makeStep({
        step: '4-3',
        title: 'Giáp váy hông chứa hộp đạn & váy sau phản lực',
        diagramKind: 'waist_skirts',
        axis: [0, 0, -1],
        desc: 'Hoàn thiện 2 giáp hông tích hợp khoang đạn phụ và giáp váy sau đen mờ.',
        parts: [['A2', '6', 4], ['B1', '8', 2], ['F1', '1', 4]],
        prereqSteps: ['4-1'],
        microLabels: [
          'Bước ①: Ghép hộp giáp váy hông A2⑥ với khoang lót F1①',
          'Bước ②: Đóng nắp giáp váy sau B1⑧ hoàn thiện cụm eo'
        ]
      })
    ]),
    finalizeSection(5, 'SEC-05', 'Đôi Chân Hạng Nặng & Hợp Thể MS (Legs)', 2, 'legs', [
      makeStep({
        step: '5-1',
        title: 'Giáp đùi cơ khí trượt tách & thanh thủy lực thép',
        diagramKind: 'leg_thigh',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Lắp cơ chế giáp đùi trượt tách mảng khi gập gối cùng thanh piston thép sáng E1④.',
        parts: [['A1', '8', 4], ['A2', '7', 4], ['E1', '4', 2], ['C1', '7', 2]],
        microLabels: [
          'Bước ①: Lắp thanh thủy lực E1④ và khung trượt C1⑦ vào trục đùi',
          'Bước ②: Đóng hai lớp giáp đùi A1⑧ và A2⑦'
        ]
      }),
      makeStep({
        step: '5-2',
        title: 'Giáp đầu gối chữ H có khe cảm biến & khung gối đôi',
        diagramKind: 'leg_knee',
        qtyMult: 'x2',
        axis: [0, 0, 1],
        desc: 'Hoàn thiện khiên đầu gối quân sự chữ H có đèn cảm biến xanh lục P1④.',
        parts: [['B2', '5', 4], ['C2', '5', 4], ['D1', '9', 2], ['P1', '4', 2]],
        prereqSteps: ['5-1'],
        microLabels: [
          'Bước ①: Ghép lõi trượt gối C2⑤ và giáp gối chữ H B2⑤',
          'Bước ②: Gài thấu kính cảm biến P1④ cùng ốp khóa hổ phách D1⑨'
        ]
      }),
      makeStep({
        step: '5-3',
        title: 'Ống quyển bắp chân mở hốc đẩy & giáp sau chân',
        diagramKind: 'leg_calf',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [0, -1, 0],
        desc: 'Lắp cụm ống chân vững chãi có cửa tản nhiệt bắp chân mở được để lộ ống đẩy E1⑤.',
        parts: [['A1', '9', 4], ['B1', '9', 4], ['F1', '2', 4], ['E1', '5', 2]],
        prereqSteps: ['5-2'],
        microLabels: [
          'Bước ①: Gắn ống đẩy bắp chân E1⑤ vào lõi sau F1② và vỏ đen B1⑨',
          'Bước ②: Đóng giáp ống quyển trước A1⑨ đúng chiều Trái/Phải'
        ]
      }),
      makeStep({
        step: '5-4',
        title: 'Bàn chân đế phẳng chống giật & móng bám sau gót',
        diagramKind: 'leg_foot',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Lắp bàn chân bản rộng có càng bám gót chống giật khi khai hỏa cặp Railgun vai.',
        parts: [['B1', '10', 4], ['A2', '8', 4], ['C2', '6', 2], ['D1', '10', 2]],
        microLabels: [
          'Bước ①: Ghép đế phẳng B1⑩ với mũi chân xám đá A2⑧',
          'Bước ②: Lắp càng chống giật sau gót C2⑥ và khóa hổ phách D1⑩'
        ]
      }),
      makeStep({
        step: '5-5',
        title: 'Hợp thể Cơ Thể Ruling Type 01 Hoàn Chỉnh',
        diagramKind: 'ms_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Nối bàn chân 5-4, đôi chân 5-3, cụm eo 4-2/4-3 và thân trên 3-4.',
        parts: [],
        prereqSteps: ['3-4', '4-2', '4-3', '5-3', '5-4'],
        microLabels: [
          'Bước ①: Gắn đôi bàn chân 5-4 vào cổ chân của hai cụm ống chân 5-3',
          'Bước ②: Cắm hai chân vào khung chậu kim loại rồi hợp thể với thân trên 3-4'
        ]
      })
    ]),
    finalizeSection(6, 'SEC-06', 'Backpack & Cặp Pháo Railgun Vai (Heavy Pack)', 3, 'backpack', [
      makeStep({
        step: '6-1',
        title: 'Lõi ba lô hỏa lực nặng & ray trượt pháo kép',
        diagramKind: 'backpack_core',
        axis: [0, 0, -1],
        desc: 'Lắp khối ba lô tải trọng lớn mang 2 thanh ray trượt chịu lực cho cặp pháo Railgun vai.',
        parts: [['F1', '3', 4], ['C2', '7', 4], ['B2', '6', 4], ['D1', '11', 2]],
        microLabels: [
          'Bước ①: Ghép hộp lõi ba lô đen mờ F1③ với 2 ray trượt C2⑦',
          'Bước ②: Đóng vỏ ngoài B2⑥ và chốt định vị hổ phách D1⑪'
        ]
      }),
      makeStep({
        step: '6-2',
        title: '4 ống phản lực lớn & cánh tản nhiệt lưng',
        diagramKind: 'backpack_verniers',
        axis: [0, -1, -0.5],
        desc: 'Gắn 4 loa phản lực kim loại E1⑥ công suất cao và cánh tản nhiệt mở góc.',
        parts: [['E1', '6', 4], ['F1', '4', 4], ['A2', '9', 2], ['D1', '12', 2]],
        prereqSteps: ['6-1'],
        microLabels: [
          'Bước ①: Lắp 4 loa phản lực bạc E1⑥ vào cụm ống đẩy F1④',
          'Bước ②: Gài cánh tản nhiệt A2⑨ và thanh khóa D1⑫ lên lưng 6-1'
        ]
      }),
      makeStep({
        step: '6-3',
        title: 'Cặp Pháo Railgun Vai gập mở nòng dài',
        diagramKind: 'bazooka',
        qtyMult: 'x2',
        axis: [0, 0, 1],
        desc: 'Lắp 2 khẩu pháo điện từ Railgun kéo dài nòng thép bạc E1⑦ với cảm biến mục tiêu P1⑤.',
        parts: [['F1', '5', 4], ['E1', '7', 4], ['A1', '10', 4], ['B2', '7', 2], ['P1', '5', 2]],
        prereqSteps: ['6-2'],
        microLabels: [
          'Bước ①: Kẹp ray nòng thép bạc E1⑦ vào thân pháo đen F1⑤ và ốp trắng A1⑩',
          'Bước ②: Gắn kính ngắm xanh P1⑤ cùng khớp tay đòn B2⑦ lên ba lô 6-2'
        ]
      })
    ]),
    finalizeSection(7, 'SEC-07', 'Vũ Khí Cầm Tay & Full-Loadout (Rifle & Shield)', 3, 'rifle', [
      makeStep({
        step: '7-1',
        title: 'Súng trường xung lực hạng nặng & ống ngắm laser',
        diagramKind: 'rifle',
        axis: [0, 0, 1],
        desc: 'Lắp súng trường xung lực đa module kèm ống ngắm lục quang học P1⑥ và hộp đạn tháo rời.',
        parts: [['F1', '6', 4], ['B2', '8', 4], ['E1', '8', 2], ['A2', '10', 2], ['P1', '6', 2]],
        microLabels: [
          'Bước ①: Ghép thân súng F1⑥–B2⑧ với nòng thép E1⑧ và ốp xám A2⑩',
          'Bước ②: Lắp kính ngắm laser xanh lục P1⑥ trên ray trên'
        ]
      }),
      makeStep({
        step: '7-2',
        title: 'Khiên giáp chiến thuật gắn lưỡi cưa & đèn hiệu',
        diagramKind: 'shield',
        axis: [1, 0, 0],
        desc: 'Lắp tấm khiên công kích đa tầng phối trắng-đen-hổ phách kèm tay cầm xoay.',
        parts: [['A1', '11', 4], ['B1', '11', 4], ['F1', '7', 4], ['D1', '13', 2]],
        microLabels: [
          'Bước ①: Ép mặt giáp trắng A1⑪ và viền đen B1⑪ lên khung lõi F1⑦',
          'Bước ②: Cài chốt đèn hiệu hổ phách D1⑬ và tay nắm cẳng tay'
        ]
      }),
      makeStep({
        step: '7-3',
        title: 'Trang bị Full-Loadout Ruling Type 01 + Cặp Pháo Railgun Vai',
        diagramKind: 'final_loadout',
        isCombineStep: true,
        axis: [0, 0, 1],
        desc: 'Lắp cụm Backpack pháo Railgun 6-3 lên lưng thân 5-5, trang bị súng 7-1 và khiên chiến thuật 7-2.',
        parts: [['C1', '8', 2], ['C2', '8', 2], ['D1', '14', 2]],
        prereqSteps: ['5-5', '6-3', '7-1', '7-2'],
        microLabels: [
          'Bước ①: Chốt khóa lưng C1⑧–C2⑧ và ốp hổ phách D1⑭ cố định Backpack 6-3',
          'Bước ②: Trang bị súng trường xung lực 7-1 và khiên giáp chiến thuật 7-2'
        ]
      })
    ])
  ];

  const eraSpecs = [
    {
      era: 1,
      title: 'Giai Đoạn 1: Đầu Chiến Thuật, Khung Ngực & Hai Tay',
      groups: [
        [['1-1', '1-2']],
        [['2-1', '2-2', '2-3', '2-4']],
        [['3-1', '3-2'], ['3-3']],
        [['3-4']]
      ]
    },
    {
      era: 2,
      title: 'Giai Đoạn 2: Khung Eo, Đôi Chân & Hợp Thể MS',
      groups: [
        [['4-1']],
        [['4-2'], ['4-3'], ['5-1', '5-2', '5-3'], ['5-4']],
        [['5-5']]
      ]
    },
    {
      era: 3,
      title: 'Giai Đoạn 3: Backpack Railgun, Vũ Khí & Full-Loadout',
      groups: [
        [['6-1', '6-2', '6-3'], ['7-1'], ['7-2']],
        [['7-3']]
      ]
    }
  ];

  const decalZones = [
    {
      id: 'DZ-01',
      code: 'HEAD-01',
      sculptCode: 'HEAD_OPTICS',
      title: 'Cụm Đầu & Radar Quang Học',
      step: '1-1',
      stepRefs: ['1-1', '1-2'],
      decalNumbers: ['#1', '#2–#4'],
      meshCount: 2,
      teardownTip: 'Dán lót phản quang #1 sau thấu kính mắt P1① ngay Bước 1-1 trước khi đóng vỏ mũ.',
      tip: 'Gắn tem phản quang #1 ngay Bước 1-1 để mắt xanh P1① bắt sáng tốt.',
      target: [0, 8.5, 0.2],
      camPos: [0.35, 8.5, 2.2],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-02',
      code: 'CHEST-02',
      sculptCode: 'CHEST_STENCILS',
      title: 'Giáp Ngực & Cửa Hốc Gió Hổ Phách',
      step: '2-3',
      stepRefs: ['2-3', '2-4'],
      decalNumbers: ['#5–#14'],
      meshCount: 2,
      teardownTip: 'Dán mã hiệu RMD-01 và vạch CAUTION cam-trắng song song cửa tản nhiệt ngực.',
      tip: 'Căn thẳng stencil RMD-01 theo mép giáp ngực chữ V.',
      target: [0, 7.3, 0.6],
      camPos: [0.3, 7.7, 3.7],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-03',
      code: 'SHOULDER-03',
      sculptCode: 'HEAVY_SHOULDERS',
      title: 'Giáp Vai Hạng Nặng & Cánh Tay',
      step: '3-3',
      stepRefs: ['3-2', '3-3'],
      decalNumbers: ['#15–#26'],
      meshCount: 4,
      teardownTip: 'Tháo rời giáp vai A1⑥ để dán tem cảnh báo đường ray và số đơn vị 01 phẳng phiu.',
      tip: 'Đặt phẳng giáp vai vuông để dán dải vạch cảnh báo sắc nét.',
      target: [0, 7.5, 0.15],
      camPos: [0.5, 7.8, 6.0],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-04',
      code: 'LEGS-04',
      sculptCode: 'HEAVY_LEGS',
      title: 'Giáp Đùi, Gối Chữ H & Ống Chân',
      step: '5-3',
      stepRefs: ['5-1', '5-2', '5-3'],
      decalNumbers: ['#27–#38'],
      meshCount: 4,
      teardownTip: 'Dán các tem NO STEP và chỉ dấu bảo trì thủy lực dọc sống ống quyển A1⑨.',
      tip: 'Dán tem cảnh báo dọc giáp ống quyển và nắp tản nhiệt bắp chân.',
      target: [0, 2.6, 0.45],
      camPos: [-3.5, 2.8, 2.5],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-05',
      code: 'RAILGUN-05',
      sculptCode: 'RAILGUN_SHIELD',
      title: 'Cặp Pháo Railgun Vai & Khiên Chiến Thuật',
      step: '6-3',
      stepRefs: ['6-3', '7-1', '7-2'],
      decalNumbers: ['#39–#52'],
      meshCount: 4,
      teardownTip: 'Tháo rời 2 khẩu Railgun 6-3 và khiên 7-2 để dán dải thông số điện từ dài dọc thân nòng trắng A1⑩.',
      tip: 'Tháo rời pháo Railgun để dán thẳng băng tem số hiệu dọc nòng.',
      target: [0.4, 7.4, -1.2],
      camPos: [4.6, 8.0, -4.2],
      sheetRef: null,
      manualScanPage: null
    }
  ];

  const stepDecalNotes = {
    '1-1': 'Dán tem phản quang #1 sau thấu kính mắt P1(1)',
    '2-3': 'Dán mã hiệu RMD-01 & stencil hổ phách (#5–#14) lên giáp ngực',
    '3-3': 'Dán ký hiệu số 01 & vạch cảnh báo (#15–#26) trên đôi giáp vai nặng',
    '5-3': 'Dán stencil kỹ thuật (#27–#38) dọc giáp gối và ống quyển',
    '6-3': 'Dán thông số điện từ & cảnh báo cao áp (#39–#52) dọc cặp pháo Railgun vai'
  };

  const internalDecalTraps = {
    '1-1': {
      decalId: '#1',
      partRef: 'P1(1)',
      warning: 'Ngoại lệ Lõi Mắt Kín #1: Dán lớp phản quang #1 phía sau thấu kính mắt P1① ở Bước 1-1 trước khi đóng mũ 1-2!'
    }
  };

  return buildProceduralKit({
    id: 'inera-ruling-type01',
    code: 'RMD-01',
    brand: 'In Era+',
    origin: 'CN',
    name: 'RMD-01 Ruling Type 01 — Hỏa Lực Railgun',
    shortName: 'Ruling Type 01',
    kitName: 'In Era+ 1/100 RMD-01 Ruling Type 01',
    scale: '1/100',
    grade: 'RMD',
    accentColor: '#D97706',
    verifiedColorLabel: 'Sơn Quân Sự RMD Hổ Phách',
    tags: ['Metal Frame', '1/100 RMD', 'Twin Railgun', 'In Era+'],
    summary: 'Mecha hỏa lực nặng 1/100 từ In Era+ với khung kim loại đúc sẵn, 24 bước, 10 vỉ nhựa, cặp pháo Railgun vai gập mở & giáp đa tông.',
    modelConfig: {
      silhouette: 'heavy_assault',
      palette: {
        primary: '#dce2ea',
        secondary: '#94a3b8',
        frame: '#475569',
        accent: '#d97706',
        clear: '#10b981'
      },
      headStyle: 'tactical_visor',
      backpackStyle: 'twin_railgun_pack',
      weaponStyle: 'pulse_rifle_assault_shield',
      hasSpecialDeploy: true,
      specialDeployLabel: 'Mở Cặp Pháo Railgun Vai'
    },
    runners,
    accessories,
    sections,
    eraSpecs,
    decalZones,
    stepDecalNotes,
    internalDecalTraps
  });
}

// ============================================================================
// 7. KIT 5 — SNAA YR-04 LANCELOT (1/144 BE — SINGLE-LETTER RUNNERS A..H)
//    Targets: 20 steps | 8 runners (A..H) | 1 accessory | 186 pcs
// ============================================================================

function buildSnaaLancelot() {
  const runners = {
    A: { color: '#f1f4f9', name: 'Trắng Bạch Kim Giáp Hiệp Sĩ', mat: 'armor', isHub: false },
    B: { color: '#cbd5e1', name: 'Xám Bạc Giáp Phụ Tầng', mat: 'armor', isHub: false },
    C: { color: '#5b21b6', name: 'Tím Hoàng Gia Giáp Vai & Khiên', mat: 'navy', isHub: false },
    D: { color: '#1e1b2e', name: 'Đen Ánh Tím Đệm Giáp', mat: 'navy', isHub: false },
    E: { color: '#475569', name: 'Xám Gunmetal Khung BE 1/144', mat: 'frame', isHub: true },
    F: { color: '#eab308', name: 'Vàng Hoàng Kim Vương Miện & Viền', mat: 'gold', isHub: true },
    G: { color: '#e2e8f0', name: 'Bạc Phay Lưỡi Rìu & Thanh Kiếm', mat: 'metal', isHub: false },
    H: { color: '#a78bfa', name: 'Tím Pha Lê Trong Suốt Hiệu Ứng', mat: 'clear_cyan', isHub: false }
  };

  const accessories = [
    {
      code: 'DECAL_YR04',
      category: 'accessory',
      name: 'Tờ Decal Nước Huy Hiệu Bàn Tròn YR-04 (#1–#38)',
      color: '#7c3aed',
      isHub: false,
      retirePhase: 'accessory',
      retireStepId: '6-4',
      pieceCount: 38,
      pieceLabel: '38 mã tem',
      firstStep: '1-1',
      origPickups: 1,
      boxFetches: 1,
      sheet: null,
      note: 'Tem nước huy hiệu hiệp sĩ Lancelot ánh vàng-tím cho khiên, giáp vai và giáp ngực.'
    }
  ];

  const sections = [
    finalizeSection(1, 'SEC-01', 'Đầu Hiệp Sĩ (Knight Head)', 1, 'head', [
      makeStep({
        step: '1-1',
        title: 'Lõi đầu hiệp sĩ, kính mắt pha lê tím & cằm mặt nạ',
        diagramKind: 'head_core',
        axis: [0, 0, 1],
        desc: 'Ghép kính mắt tím trong H① vào lõi đầu E① cùng mặt nạ trắng bạch kim A① và hàm đen D①.',
        parts: [['E', '1', 2], ['H', '1', 2], ['A', '1', 2], ['D', '1', 2]],
        microLabels: [
          'Bước ①: Gắn thấu kính mắt tím H① vào lõi sọ E① (dán lót bạc #1)',
          'Bước ②: Đóng mặt nạ trắng A① và ốp hàm đen ánh tím D①'
        ]
      }),
      makeStep({
        step: '1-2',
        title: 'Mũ giáp kỵ sĩ, mào lông tím & vương miện V-Fin vàng',
        diagramKind: 'head_vfin',
        axis: [0, 1, 0],
        desc: 'Chụp vỏ mũ hiệp sĩ vát sắc nét với sống mào tím hoàng gia C① và vương miện vàng F①.',
        parts: [['A', '2', 2], ['C', '1', 2], ['F', '1', 2], ['B', '1', 2]],
        prereqSteps: ['1-1'],
        microLabels: [
          'Bước ①: Đóng vỏ mũ trắng A② và lớp đệm xám bạc B① lên lõi 1-1',
          'Bước ②: Cài mào tím C① cùng vương miện V-Fin vàng hoàng kim F①'
        ]
      })
    ]),
    finalizeSection(2, 'SEC-02', 'Ngực & Khung Xương BE 1/144 (Torso)', 1, 'torso', [
      makeStep({
        step: '2-1',
        title: 'Khung xương sống BE 1/144 gập đa đoạn & lõi eo',
        diagramKind: 'torso_spine',
        axis: [0, 1, 0],
        desc: 'Lắp cột sống khung hoàn chỉnh dòng Beyond Exquisite tỷ lệ 1/144 kèm xy-lanh bạc G①.',
        parts: [['E', '2', 4], ['E', '3', 2], ['D', '2', 2], ['G', '1', 2]],
        microLabels: [
          'Bước ①: Ghép khung xương sống đa đốt E②–E③ và thanh piston bạc G①',
          'Bước ②: Bọc ốp đệm eo đen ánh tím D② khóa cụm bụng'
        ]
      }),
      makeStep({
        step: '2-2',
        title: 'Khoang ngực hiệp sĩ, đá năng lượng tím & khung vai',
        diagramKind: 'torso_core',
        axis: [0, 0, 1],
        desc: 'Lắp lõi ngực gắn tinh thể tím trong H② giữa ức và cặp thanh kéo vai linh hoạt.',
        parts: [['E', '4', 3], ['C', '2', 3], ['H', '2', 1], ['F', '2', 2], ['B', '2', 2]],
        prereqSteps: ['2-1'],
        microLabels: [
          'Bước ①: Đặt tinh thể ngực tím H② và viền vàng F② vào lõi E④',
          'Bước ②: Lắp khoang ngực tím C② cùng tấm đệm bạc B②'
        ]
      }),
      makeStep({
        step: '2-3',
        title: 'Giáp ngực chữ thập trắng-tím & cổ áo hoàng gia',
        diagramKind: 'torso_armor',
        axis: [0, 0, 1],
        desc: 'Hoàn thiện lớp giáp ngoài trắng bạch kim ôm khít ngực tím hoàng gia và viền cổ vàng.',
        parts: [['A', '3', 4], ['C', '3', 3], ['D', '3', 2], ['F', '3', 2]],
        prereqSteps: ['2-2'],
        microLabels: [
          'Bước ①: Ốp giáp ngực trắng A③ và vây ngực tím C③ lên lõi 2-2',
          'Bước ②: Gắn cổ áo cao D③ cùng hoa văn viền vàng F③'
        ]
      })
    ]),
    finalizeSection(3, 'SEC-03', 'Hai Tay & Giáp Vai Hiệp Sĩ (Arms)', 1, 'arms', [
      makeStep({
        step: '3-1',
        title: 'Khung tay BE 1/144 tích hợp khớp khuỷu gập sâu',
        diagramKind: 'arm_frame',
        qtyMult: 'x2',
        axis: [1, 0, 0],
        desc: 'Lắp đồng thời 2 khung xương cánh tay với khớp khuỷu đôi gập gần 180° và piston bạc G②.',
        parts: [['E', '5', 4], ['E', '6', 4], ['G', '2', 2]],
        microLabels: [
          'Bước ①: Ghép khung bắp tay và khớp khuỷu kép E⑤–E⑥ cho 2 tay',
          'Bước ②: Lắp thanh liên kết kim loại bạc G② dọc trục khuỷu'
        ]
      }),
      makeStep({
        step: '3-2',
        title: 'Giáp cẳng tay găng sắt & bộ bàn tay cầm rìu',
        diagramKind: 'arm_gauntlet',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [1, 0, 0],
        desc: 'Đóng vỏ cẳng tay vát nhọn kiểu găng hiệp sĩ và lắp bàn tay cầm vũ khí nặng.',
        parts: [['A', '4', 4], ['B', '3', 4], ['D', '4', 2], ['F', '4', 2]],
        prereqSteps: ['3-1'],
        microLabels: [
          'Bước ①: Lắp vỏ cẳng tay trắng A④ và lớp phụ xám bạc B③ đúng bên L/R',
          'Bước ②: Gắn cổ tay D④ và viền vàng F④ hoàn thiện đôi cánh tay'
        ]
      }),
      makeStep({
        step: '3-3',
        title: 'Đôi giáp vai nhọn hiệp sĩ viền vàng hoàng kim',
        diagramKind: 'shoulder_pauldron',
        qtyMult: 'x2',
        axis: [0, 1, 0],
        desc: 'Lắp 2 giáp vai nhiều cánh vươn cao phối trắng bạch kim, tím hoàng gia và viền vàng nổi.',
        parts: [['A', '5', 4], ['C', '4', 4], ['F', '5', 4]],
        microLabels: [
          'Bước ①: Xếp giáp vai trắng A⑤ ôm ngoài tầng tím hoàng gia C④',
          'Bước ②: Khóa 4 thanh viền vàng hoàng kim F⑤ dọc gân vai'
        ]
      }),
      makeStep({
        step: '3-4',
        title: 'Hợp thể Thân Trên Hiệp Sĩ Lancelot',
        diagramKind: 'upper_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Lắp đầu 1-2, đôi giáp vai 3-3 và 2 cánh tay 3-2 vào thân ngực 2-3.',
        parts: [],
        prereqSteps: ['1-2', '2-3', '3-2', '3-3'],
        microLabels: [
          'Bước ①: Gài hai giáp vai 3-3 và hai cánh tay 3-2 vào trục vai khung BE',
          'Bước ②: Lắp cụm đầu hiệp sĩ 1-2 vào khớp cổ thân trên 2-3'
        ]
      })
    ]),
    finalizeSection(4, 'SEC-04', 'Eo & Chiến Bào Hiệp Sĩ (Waist)', 2, 'waist', [
      makeStep({
        step: '4-1',
        title: 'Khung hông BE trượt xoay & giáp bụng chữ V',
        diagramKind: 'waist_frame',
        axis: [0, -1, 0],
        desc: 'Lắp khung hông chịu lực E⑦ có chốt hạ trục đùi giúp tạo dáng vung rìu rộng.',
        parts: [['E', '7', 4], ['D', '5', 2], ['C', '5', 2], ['F', '6', 2]],
        microLabels: [
          'Bước ①: Ghép khung chậu E⑦ và khóa trục đùi đen D⑤',
          'Bước ②: Lắp ốp trung tâm tím C⑤ cùng huy hiệu vàng chữ V F⑥'
        ]
      }),
      makeStep({
        step: '4-2',
        title: 'Giáp váy chiến bào trước-hông-sau phân tầng',
        diagramKind: 'waist_skirts',
        axis: [0, 0, 1],
        desc: 'Lắp trọn bộ giáp váy chiến bào 6 mảnh cắt lớp sắc nét quanh khung eo 4-1.',
        parts: [['A', '6', 4], ['B', '4', 4], ['C', '6', 2], ['F', '7', 2]],
        prereqSteps: ['4-1'],
        microLabels: [
          'Bước ①: Xếp giáp váy trắng A⑥, lớp lót bạc B④ và tấm tím C⑥',
          'Bước ②: Cài viền vàng F⑦ rồi bấm tất cả lên khớp bi khung eo 4-1'
        ]
      })
    ]),
    finalizeSection(5, 'SEC-05', 'Đôi Chân Kỵ Sĩ & Hợp Thể MS (Legs)', 2, 'legs', [
      makeStep({
        step: '5-1',
        title: 'Khung đùi thanh thoát & giáp đùi trắng viền bạc',
        diagramKind: 'leg_thigh',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Lắp khung đùi BE liền mạch cùng giáp đùi tách tầng gọn gàng.',
        parts: [['E', '8', 4], ['A', '7', 4], ['B', '5', 2]],
        microLabels: [
          'Bước ①: Lắp trục khung đùi E⑧ cho cả hai chân',
          'Bước ②: Đóng vỏ giáp đùi trắng A⑦ và má phụ xám bạc B⑤'
        ]
      }),
      makeStep({
        step: '5-2',
        title: 'Giáp gối mũi nhọn hiệp sĩ & khóa trục gối kép',
        diagramKind: 'leg_knee',
        qtyMult: 'x2',
        axis: [0, 0, 1],
        desc: 'Lắp khiên che gối mũi nhọn đặc trưng dòng hiệp sĩ Bàn Tròn.',
        parts: [['A', '8', 2], ['C', '7', 4], ['E', '9', 2], ['F', '8', 2]],
        prereqSteps: ['5-1'],
        microLabels: [
          'Bước ①: Nối trục gối kép E⑨ với giáp gối tím C⑦ và mũi trắng A⑧',
          'Bước ②: Cài viền vàng F⑧ hoàn thiện cụm khớp gối'
        ]
      }),
      makeStep({
        step: '5-3',
        title: 'Giáp ống chân bọc thép & cánh ổn định cổ chân',
        diagramKind: 'leg_calf',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [0, -1, 0],
        desc: 'Đóng giáp ống chân thon gọn kèm piston gót chân bạc G③.',
        parts: [['A', '9', 4], ['B', '6', 4], ['D', '6', 2], ['G', '3', 2]],
        prereqSteps: ['5-2'],
        microLabels: [
          'Bước ①: Gắn piston cổ chân bạc G③ và lõi sau đen D⑥ vào trục gối 5-2',
          'Bước ②: Đóng giáp ống quyển trắng A⑨ và cánh ổn định xám bạc B⑥'
        ]
      }),
      makeStep({
        step: '5-4',
        title: 'Đôi hài giáp mũi nhọn & đế giữ thăng bằng',
        diagramKind: 'leg_foot',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Lắp đôi hài giáp mũi cong kỵ sĩ có đế đen ánh tím vững vàng.',
        parts: [['D', '7', 4], ['C', '8', 2], ['B', '7', 2], ['E', '10', 2]],
        microLabels: [
          'Bước ①: Ghép đế chân D⑦ với khung khớp cổ chân E⑩',
          'Bước ②: Ốp mui hài tím C⑧ và giáp gót xám bạc B⑦'
        ]
      }),
      makeStep({
        step: '5-5',
        title: 'Hợp thể Cơ Thể YR-04 Lancelot Hoàn Chỉnh',
        diagramKind: 'ms_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Nối bàn chân 5-4, đôi chân 5-3, cụm eo 4-2 và thân trên 3-4.',
        parts: [],
        prereqSteps: ['3-4', '4-2', '5-3', '5-4'],
        microLabels: [
          'Bước ①: Gắn đôi hài giáp 5-4 vào khớp cổ chân của ống chân 5-3',
          'Bước ②: Lắp đôi chân vào trục háng khung eo 4-2 rồi nối thân trên 3-4'
        ]
      })
    ]),
    finalizeSection(6, 'SEC-06', 'Ba Lô, Rìu Chiến Arondight & Khiên (Knight Arms)', 3, 'saber', [
      makeStep({
        step: '6-1',
        title: 'Ba lô cánh đẩy ngắn & giá treo rìu sau lưng',
        diagramKind: 'backpack_core',
        axis: [0, 0, -1],
        desc: 'Lắp ba lô gọn gàng kiểu kỵ sĩ tích hợp ngàm treo Đại Rìu Chiến sau lưng.',
        parts: [['D', '8', 4], ['C', '9', 4], ['E', '11', 2], ['F', '9', 2]],
        microLabels: [
          'Bước ①: Ghép lõi ba lô D⑧ với khớp treo vũ khí E⑪',
          'Bước ②: Đóng cặp cánh đẩy tím C⑨ và viền vàng F⑨'
        ]
      }),
      makeStep({
        step: '6-2',
        title: 'Đại Rìu Chiến Arondight Battle Axe & hiệu ứng lưỡi tím H',
        diagramKind: 'saber',
        axis: [0, 1, 0],
        desc: 'Lắp Đại Rìu Chiến lưỡi bạc G④ kẹp dải năng lượng tím pha lê trong suốt H③.',
        parts: [['G', '4', 4], ['D', '9', 2], ['F', '10', 2], ['H', '3', 4]],
        microLabels: [
          'Bước ①: Lắp cán rìu đen D⑨ với đầu rìu thép bạc G④ và khóa vàng F⑩',
          'Bước ②: Cài lưỡi hiệu ứng pha lê tím trong suốt H③ vào rãnh lưỡi rìu'
        ]
      }),
      makeStep({
        step: '6-3',
        title: 'Khiên Hiệp Sĩ Bàn Tròn gắn lưỡi chém năng lượng',
        diagramKind: 'shield',
        axis: [1, 0, 0],
        desc: 'Lắp tấm khiên hiệp sĩ hình thoi trắng-tím kèm lưỡi cắt năng lượng H④ ở mũi khiên.',
        parts: [['A', '10', 4], ['C', '10', 4], ['F', '11', 2], ['H', '4', 2]],
        microLabels: [
          'Bước ①: Ghép mặt khiên trắng A⑩ với viền tím hoàng gia C⑩',
          'Bước ②: Gắn huy hiệu vàng F⑪ và lưỡi năng lượng tím H④'
        ]
      }),
      makeStep({
        step: '6-4',
        title: 'Trang bị Full-Loadout YR-04 Lancelot + Rìu Chiến + Khiên Hiệp Sĩ',
        diagramKind: 'final_loadout',
        isCombineStep: true,
        axis: [0, 0, 1],
        desc: 'Gắn ba lô 6-1 lên lưng Lancelot 5-5, trang bị Đại Rìu Chiến 6-2 và Khiên Hiệp Sĩ 6-3.',
        parts: [['E', '12', 2], ['G', '5', 2]],
        prereqSteps: ['5-5', '6-1', '6-2', '6-3'],
        microLabels: [
          'Bước ①: Gài chốt khóa lưng E⑫ và khớp gá khiên G⑤ lên thân 5-5',
          'Bước ②: Trang bị Đại Rìu Chiến 6-2 (tay phải) và Khiên Hiệp Sĩ 6-3 (tay trái)'
        ]
      })
    ])
  ];

  const eraSpecs = [
    {
      era: 1,
      title: 'Giai Đoạn 1: Đầu Hiệp Sĩ, Thân BE & Hai Tay',
      groups: [
        [['1-1', '1-2']],
        [['2-1', '2-2', '2-3']],
        [['3-1', '3-2'], ['3-3']],
        [['3-4']]
      ]
    },
    {
      era: 2,
      title: 'Giai Đoạn 2: Chiến Bào Eo, Đôi Chân & Hợp Thể MS',
      groups: [
        [['4-1', '4-2'], ['5-1', '5-2', '5-3'], ['5-4']],
        [['5-5']]
      ]
    },
    {
      era: 3,
      title: 'Giai Đoạn 3: Ba Lô, Rìu Chiến & Khiên Hiệp Sĩ',
      groups: [
        [['6-1'], ['6-2'], ['6-3']],
        [['6-4']]
      ]
    }
  ];

  const decalZones = [
    {
      id: 'DZ-01',
      code: 'HEAD-01',
      sculptCode: 'KNIGHT_HELM',
      title: 'Mũ Hiệp Sĩ & Kính Mắt Pha Lê',
      step: '1-1',
      stepRefs: ['1-1', '1-2'],
      decalNumbers: ['#1', '#2–#4'],
      meshCount: 2,
      teardownTip: 'Dán tem phản quang #1 sau thấu kính mắt tím H① ngay ở Bước 1-1 trước khi đóng mũ.',
      tip: 'Lót tem phản quang #1 dưới thấu kính mắt H① ở Bước 1-1.',
      target: [0, 8.3, 0.2],
      camPos: [0.35, 8.4, 2.2],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-02',
      code: 'CHEST-02',
      sculptCode: 'KNIGHT_CHEST',
      title: 'Giáp Ngực Hoàng Gia & Vai Kỵ Sĩ',
      step: '2-3',
      stepRefs: ['2-3', '3-3'],
      decalNumbers: ['#5–#14'],
      meshCount: 4,
      teardownTip: 'Tháo rời giáp vai A⑤/C④ để dán huy hiệu Bàn Tròn ánh vàng #5–#14 cân tâm hai bên.',
      tip: 'Căn đều huy hiệu vàng hoàng gia trên vai trái và phải.',
      target: [0, 7.3, 0.3],
      camPos: [0.4, 7.6, 5.2],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-03',
      code: 'SKIRT-03',
      sculptCode: 'KNIGHT_SKIRTS',
      title: 'Chiến Bào Váy Trước & Váy Hông',
      step: '4-2',
      stepRefs: ['4-2'],
      decalNumbers: ['#15–#22'],
      meshCount: 2,
      teardownTip: 'Nhấc hai tấm váy trước A⑥ đặt phẳng trên thảm để dán dải hoa văn viền vàng-tím #15–#22.',
      tip: 'Dán dải hoa văn chiến bào song song mép dưới váy trước.',
      target: [0, 5.2, 0.5],
      camPos: [0.25, 5.4, 3.4],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-04',
      code: 'LEGS-04',
      sculptCode: 'KNIGHT_GREAVES',
      title: 'Giáp Gối Mũi Nhọn & Ống Chân',
      step: '5-3',
      stepRefs: ['5-2', '5-3'],
      decalNumbers: ['#23–#30'],
      meshCount: 2,
      teardownTip: 'Dán mã hiệu YR-04 dọc má ngoài giáp ống chân A⑨ bằng tăm bông lăn nhẹ.',
      tip: 'Dán ký hiệu YR-04 cân xứng hai bên ống chân.',
      target: [0, 2.5, 0.4],
      camPos: [-3.2, 2.8, 2.4],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-05',
      code: 'SHIELD-05',
      sculptCode: 'KNIGHT_SHIELD_AXE',
      title: 'Khiên Hiệp Sĩ & Đại Rìu Chiến Arondight',
      step: '6-3',
      stepRefs: ['6-2', '6-3'],
      decalNumbers: ['#31–#38'],
      meshCount: 2,
      teardownTip: 'Tháo khiên 6-3 đặt phẳng lên thảm cắt để dán đại huy hiệu Bàn Tròn #31–#38 chính giữa mặt trắng A⑩.',
      tip: 'Thoa Mark Setter trước khi đặt huy hiệu lớn lên giữa Khiên Hiệp Sĩ.',
      target: [2.0, 5.8, 0.4],
      camPos: [4.8, 6.0, 2.2],
      sheetRef: null,
      manualScanPage: null
    }
  ];

  const stepDecalNotes = {
    '1-1': 'Dán lót phản quang #1 sau thấu kính mắt tím H(1)',
    '2-3': 'Dán huy hiệu hoàng gia (#5–#10) trên giáp ngực trắng-tím',
    '3-3': 'Dán phù hiệu Bàn Tròn (#11–#14) lên đôi giáp vai nhọn',
    '4-2': 'Dán dải hoa văn chiến bào (#15–#22) lên giáp váy trước',
    '6-3': 'Dán đại huy hiệu hiệp sĩ Lancelot (#31–#38) giữa mặt khiên'
  };

  const internalDecalTraps = {
    '1-1': {
      decalId: '#1',
      partRef: 'H(1)',
      warning: 'Ngoại lệ Lõi Mắt Kín #1: Dán tem phản quang #1 sau thấu kính mắt tím H① ngay Bước 1-1 trước khi đóng mũ kỵ sĩ 1-2!'
    }
  };

  return buildProceduralKit({
    id: 'snaa-yr04-lancelot',
    code: 'YR-04',
    brand: 'SNAA',
    origin: 'CN',
    name: 'YR-04 Lancelot — Hiệp Sĩ Bàn Tròn (BE 1/144)',
    shortName: 'YR-04 Lancelot',
    kitName: 'SNAA 1/144 Beyond Exquisite YR-04 Lancelot',
    scale: '1/144',
    grade: 'BE',
    accentColor: '#7C3AED',
    verifiedColorLabel: 'Sơn Hoàng Gia Trắng Tím',
    tags: ['BE 1/144', 'Full Inner Frame', 'Round Table', 'SNAA'],
    summary: 'Hiệp sĩ 1/144 có khung xương hoàn chỉnh từ SNAA: 20 bước tinh gọn, 8 vỉ đơn chữ cái A–H, Đại Rìu Chiến Arondight & Khiên Hiệp Sĩ.',
    modelConfig: {
      silhouette: 'knight_blade',
      palette: {
        primary: '#f1f4f9',
        secondary: '#5b21b6',
        frame: '#475569',
        accent: '#eab308',
        clear: '#a78bfa'
      },
      headStyle: 'knight_crown',
      backpackStyle: 'knight_thruster_pack',
      weaponStyle: 'battle_axe_knight_shield',
      hasSpecialDeploy: false,
      specialDeployLabel: null
    },
    runners,
    accessories,
    sections,
    eraSpecs,
    decalZones,
    stepDecalNotes,
    internalDecalTraps
  });
}

// ============================================================================
// 8. KIT 6 — KOTOBUKIYA 1/100 FRAME ARMS FA-001 STYLET XF-3
//    Targets: 22 steps | 9 runners (incl. FA-CORE, J, K) | 1 accessory | 210 pcs
// ============================================================================

function buildKotoStyletXf3() {
  const runners = {
    'FA-CORE': { color: '#3b4252', name: 'Khung Xương Tiêu Chuẩn Frame Architect RE2', mat: 'frame', isHub: true },
    A: { color: '#0284c7', name: 'Xanh Không Quân Giáp Tiêm Kích', mat: 'armor', isHub: false },
    B: { color: '#94a3b8', name: 'Xám Hàng Không Phân Mảng', mat: 'armor', isHub: false },
    C: { color: '#1e3a5f', name: 'Xanh Đậm Cửa Hút Khí & Cánh Đuôi', mat: 'navy', isHub: false },
    D: { color: '#334155', name: 'Xám Đậm Vỏ Súng & Đầu Nối 3mm', mat: 'frame', isHub: false },
    E: { color: '#e2e8f0', name: 'Trắng Sáng Ốp Viền & Đuôi Đứng', mat: 'armor', isHub: false },
    F: { color: '#f59e0b', name: 'Vàng Cam Cảm Biến & Vạch Cảnh Báo', mat: 'gold', isHub: false },
    J: { color: '#cbd5e1', name: 'Bạc Kim Loại Nòng Gatling & Ống Phản Lực', mat: 'metal', isHub: true },
    K: { color: '#22c55e', name: 'Lục Trong Suốt Kính Buồng Lái & Visor', mat: 'clear_green', isHub: false }
  };

  const accessories = [
    {
      code: 'DECAL_FA01',
      category: 'accessory',
      name: 'Tờ Decal Nước Không Quân XF-3 (#1–#44)',
      color: '#0284c7',
      isHub: false,
      retirePhase: 'accessory',
      retireStepId: '7-3',
      pieceCount: 44,
      pieceLabel: '44 mã tem',
      firstStep: '1-1',
      origPickups: 1,
      boxFetches: 1,
      sheet: null,
      note: 'Tem nước mã phi đội XF-3, số hiệu cánh đuôi đứng và cảnh báo cửa hút khí phản lực.'
    }
  ];

  const sections = [
    finalizeSection(1, 'SEC-01', 'Đầu Tiêm Kích (Sensor Head)', 1, 'head', [
      makeStep({
        step: '1-1',
        title: 'Lõi đầu tiêm kích, kính visor lục K & cảm biến mũi',
        diagramKind: 'head_core',
        axis: [0, 0, 1],
        desc: 'Lắp kính visor trong suốt xanh lục K① lên lõi đầu FA-CORE① kèm ốp cằm khí động học B①.',
        parts: [['FA-CORE', '1', 2], ['K', '1', 2], ['B', '1', 2], ['D', '1', 2]],
        microLabels: [
          'Bước ①: Gắn kính visor quang học K① vào lõi đầu FA-CORE① (dán lót bạc #1)',
          'Bước ②: Lắp ốp cảm biến mũi B① và má trong xám đậm D①'
        ]
      }),
      makeStep({
        step: '1-2',
        title: 'Vỏ mũ khí động học xanh lam & cặp ăng-ten cánh gió',
        diagramKind: 'head_vfin',
        axis: [0, 1, 0],
        desc: 'Đóng vỏ mũ tiêm kích thuôn gọn xanh không quân A①–② với cánh ăng-ten trắng E①.',
        parts: [['A', '1', 2], ['A', '2', 2], ['E', '1', 2], ['F', '1', 2]],
        prereqSteps: ['1-1'],
        microLabels: [
          'Bước ①: Bọc vỏ mũ xanh không quân A①–A② quanh cụm lõi 1-1',
          'Bước ②: Cài cặp ăng-ten trắng E① và cảm biến đỉnh vàng cam F①'
        ]
      })
    ]),
    finalizeSection(2, 'SEC-02', 'Ngực & Khung Frame Architect RE2 (Torso)', 1, 'torso', [
      makeStep({
        step: '2-1',
        title: 'Khung cột sống Frame Architect RE2 & trục xoay eo',
        diagramKind: 'torso_spine',
        axis: [0, 1, 0],
        desc: 'Lắp cụm xương sống tiêu chuẩn Frame Architect RE2 có khớp gập sâu và thanh bạc J①.',
        parts: [['FA-CORE', '2', 4], ['FA-CORE', '3', 4], ['J', '1', 2]],
        microLabels: [
          'Bước ①: Ghép khớp ngực và trục bụng từ vỉ khung FA-CORE②–FA-CORE③',
          'Bước ②: Cài 2 thanh gia cường kim loại J① hai bên sườn khung'
        ]
      }),
      makeStep({
        step: '2-2',
        title: 'Khoang ngực mũi tiêm kích & kính buồng cảm biến',
        diagramKind: 'torso_core',
        axis: [0, 0, 1],
        desc: 'Lắp phần mũi máy bay phản lực trên ngực Stylet XF-3 với kính buồng cảm biến K②.',
        parts: [['FA-CORE', '4', 3], ['A', '3', 3], ['C', '1', 3], ['K', '2', 1], ['F', '2', 2]],
        prereqSteps: ['2-1'],
        microLabels: [
          'Bước ①: Gắn mũi cảm biến K② và viền vàng cam F② lên khung FA-CORE④',
          'Bước ②: Bọc vỏ mũi ngực xanh A③ và cửa gió trong C①'
        ]
      }),
      makeStep({
        step: '2-3',
        title: 'Giáp cửa hút khí phản lực hai bên & cổ áo trắng',
        diagramKind: 'torso_armor',
        axis: [0, 0, 1],
        desc: 'Ốp hai cửa hút khí kiểu máy bay chiến đấu F-15 cùng cổ áo trắng E② tương phản sắc nét.',
        parts: [['A', '4', 4], ['B', '2', 4], ['E', '2', 2], ['C', '2', 2]],
        prereqSteps: ['2-2'],
        microLabels: [
          'Bước ①: Lắp hai khối cửa hút khí xanh-xám A④–B② lên sườn ngực 2-2',
          'Bước ②: Khóa vòng cổ trắng E② và tấm lưng trên C②'
        ]
      })
    ]),
    finalizeSection(3, 'SEC-03', 'Hai Tay & Vai Khí Động Học (Arms)', 1, 'arms', [
      makeStep({
        step: '3-1',
        title: 'Khung tay RE2 chuẩn chốt 3mm & khớp khuỷu kép',
        diagramKind: 'arm_frame',
        qtyMult: 'x2',
        axis: [1, 0, 0],
        desc: 'Lắp 2 khung cánh tay RE2 tương thích hệ lỗ 3mm Kotobukiya M.S.G với trục kim loại J②.',
        parts: [['FA-CORE', '5', 4], ['FA-CORE', '6', 4], ['J', '2', 2]],
        microLabels: [
          'Bước ①: Ghép khung bắp tay và khớp khuỷu FA-CORE⑤–FA-CORE⑥ cho 2 tay',
          'Bước ②: Lắp thanh piston bạc J② tạo điểm nhấn cơ khí'
        ]
      }),
      makeStep({
        step: '3-2',
        title: 'Giáp cẳng tay xanh-xám tích hợp lỗ gắn tên lửa & bàn tay',
        diagramKind: 'arm_gauntlet',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [1, 0, 0],
        desc: 'Đóng vỏ cẳng tay có ngàm cứng 3mm gắn Smart Gatling hoặc giàn tên lửa cùng bàn tay cầm chắc.',
        parts: [['A', '5', 4], ['B', '3', 4], ['D', '2', 4]],
        prereqSteps: ['3-1'],
        microLabels: [
          'Bước ①: Ốp giáp cẳng tay xanh A⑤ và xám hàng không B③ đúng bên L/R',
          'Bước ②: Gắn ổ chốt 3mm và bộ bàn tay xám đậm D②'
        ]
      }),
      makeStep({
        step: '3-3',
        title: 'Giáp vai khí động học vát cánh & hốc gió cam',
        diagramKind: 'shoulder_pauldron',
        qtyMult: 'x2',
        axis: [0, 1, 0],
        desc: 'Lắp cặp giáp vai vát góc siêu âm có vây trắng E③ và cửa thông gió vàng cam F③.',
        parts: [['A', '6', 4], ['C', '3', 2], ['E', '3', 2], ['F', '3', 2]],
        microLabels: [
          'Bước ①: Ghép vỏ vai chính xanh A⑥ với cánh lướt trắng E③',
          'Bước ②: Cài cửa hút gió xanh đậm C③ và khe báo hiệu cam F③'
        ]
      }),
      makeStep({
        step: '3-4',
        title: 'Hợp thể Thân Trên Stylet XF-3',
        diagramKind: 'upper_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Gắn đầu tiêm kích 1-2, giáp vai 3-3 và 2 tay 3-2 lên thân ngực 2-3.',
        parts: [],
        prereqSteps: ['1-2', '2-3', '3-2', '3-3'],
        microLabels: [
          'Bước ①: Gắn hai giáp vai 3-3 và hai cánh tay 3-2 vào trục vai RE2',
          'Bước ②: Lắp cụm đầu 1-2 vào khớp cổ thân trên 2-3'
        ]
      })
    ]),
    finalizeSection(4, 'SEC-04', 'Eo & Cánh Dẫn Hướng Hông (Waist)', 2, 'waist', [
      makeStep({
        step: '4-1',
        title: 'Khung chậu RE2 chốt 3mm & trục đùi gia cường',
        diagramKind: 'waist_frame',
        axis: [0, -1, 0],
        desc: 'Lắp khung hông tiêu chuẩn RE2 kèm chốt gài đế bay 3mm dưới đáy.',
        parts: [['FA-CORE', '7', 4], ['D', '3', 4], ['C', '4', 2]],
        microLabels: [
          'Bước ①: Ghép lõi chậu FA-CORE⑦ và thanh khóa gia cường D③',
          'Bước ②: Ốp giáp giữa màu xanh đậm C④'
        ]
      }),
      makeStep({
        step: '4-2',
        title: 'Giáp váy trước-sau & cánh dẫn hướng hông',
        diagramKind: 'waist_skirts',
        axis: [0, 0, 1],
        desc: 'Gắn các tấm giáp váy gọn nhẹ kiểu tiêm kích cùng cặp vây trắng dẫn hướng hai bên hông.',
        parts: [['A', '7', 4], ['B', '4', 4], ['E', '4', 2]],
        prereqSteps: ['4-1'],
        microLabels: [
          'Bước ①: Ghép giáp váy trước-sau A⑦ và lớp xám B④ lên khớp khung 4-1',
          'Bước ②: Lắp cặp cánh dẫn hướng trắng E④ ở hai bên hông'
        ]
      })
    ]),
    finalizeSection(5, 'SEC-05', 'Đôi Chân Phản Lực & Hợp Thể MS (Legs)', 2, 'legs', [
      makeStep({
        step: '5-1',
        title: 'Khung đùi RE2 & vỏ giáp đùi vát cánh',
        diagramKind: 'leg_thigh',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Lắp khung xương đùi FA-CORE⑧ và ốp giáp đùi vát phẳng khí động học.',
        parts: [['FA-CORE', '8', 4], ['A', '8', 4], ['B', '5', 2]],
        microLabels: [
          'Bước ①: Ghép khung đùi RE2 FA-CORE⑧ cho cả 2 chân',
          'Bước ②: Đóng vỏ giáp đùi xanh A⑧ và mảng xám hàng không B⑤'
        ]
      }),
      makeStep({
        step: '5-2',
        title: 'Giáp đầu gối mũi tên & chốt khóa trục gập',
        diagramKind: 'leg_knee',
        qtyMult: 'x2',
        axis: [0, 0, 1],
        desc: 'Lắp cụm gối vát nhọn mũi tên có cửa thông gió cam F④.',
        parts: [['A', '9', 2], ['C', '5', 4], ['FA-CORE', '9', 2], ['F', '4', 2]],
        prereqSteps: ['5-1'],
        microLabels: [
          'Bước ①: Nối khung gối FA-CORE⑨ và vỏ xanh đậm C⑤ vào đùi 5-1',
          'Bước ②: Lắp mũi gối xanh A⑨ cùng chi tiết hốc gió cam F④'
        ]
      }),
      makeStep({
        step: '5-3',
        title: 'Động cơ phản lực ống chân & vây ổn định sau bắp chân',
        diagramKind: 'leg_calf',
        qtyMult: 'x2',
        lr_warning: true,
        axis: [0, -1, 0],
        desc: 'Hoàn thiện bắp chân tích hợp tuabin đẩy kim loại J③ và cánh ổn định hướng.',
        parts: [['A', '10', 4], ['B', '6', 4], ['J', '3', 4]],
        prereqSteps: ['5-2'],
        microLabels: [
          'Bước ①: Lắp 4 ống đẩy tuabin kim loại bạc J③ vào khoang sau bắp chân',
          'Bước ②: Đóng giáp ống chân A⑩ và vây ổn định xám B⑥ theo đúng bên L/R'
        ]
      }),
      makeStep({
        step: '5-4',
        title: 'Chân hạ cánh tiêm kích 2 càng & gót phanh gió',
        diagramKind: 'leg_foot',
        qtyMult: 'x2',
        axis: [0, -1, 0],
        desc: 'Lắp bàn chân gập mũi thuôn gọn mô phỏng càng đáp chiến đấu cơ.',
        parts: [['C', '6', 4], ['D', '4', 4], ['E', '5', 2]],
        microLabels: [
          'Bước ①: Ghép khung càng đáp D④ với mũi bàn chân xanh đậm C⑥',
          'Bước ②: Cài tấm phanh gió trắng E⑤ ở sau cổ chân'
        ]
      }),
      makeStep({
        step: '5-5',
        title: 'Hợp thể Cơ Thể Stylet XF-3 Hoàn Chỉnh',
        diagramKind: 'ms_combine',
        isCombineStep: true,
        axis: [0, 1, 0],
        desc: 'BƯỚC HỢP THỂ (0 mảnh mới): Nối bàn chân 5-4, đôi chân 5-3, khung eo 4-2 và thân trên 3-4.',
        parts: [],
        prereqSteps: ['3-4', '4-2', '5-3', '5-4'],
        microLabels: [
          'Bước ①: Cắm đôi chân càng đáp 5-4 vào cổ chân của hai ống chân 5-3',
          'Bước ②: Lắp đôi chân vào khung chậu RE2 4-2 rồi nối thân trên 3-4'
        ]
      })
    ]),
    finalizeSection(6, 'SEC-06', 'Động Cơ Lưng & Đôi Cánh Tiêm Kích XF-3 (Flight Pack)', 3, 'backpack', [
      makeStep({
        step: '6-1',
        title: 'Lõi động cơ phản lực lưng & giá treo cánh chính',
        diagramKind: 'backpack_core',
        axis: [0, 0, -1],
        desc: 'Lắp cụm động cơ phản lực lưng gắn chuẩn chốt 3mm của Frame Arms.',
        parts: [['C', '7', 4], ['D', '5', 4], ['FA-CORE', '10', 2], ['E', '6', 2]],
        microLabels: [
          'Bước ①: Ghép lõi động cơ D⑤ với khớp gắn lưng FA-CORE⑩',
          'Bước ②: Đóng vỏ khí động học C⑦ và sống lưng trắng E⑥'
        ]
      }),
      makeStep({
        step: '6-2',
        title: 'Cặp ống xả phản lực đốt sau kim loại J & vây đuôi',
        diagramKind: 'backpack_verniers',
        axis: [0, -1, -0.5],
        desc: 'Lắp 2 miệng xả động cơ đốt sau kim loại bạc J④ có cánh điều hướng lực đẩy.',
        parts: [['J', '4', 4], ['C', '8', 4], ['F', '5', 2]],
        prereqSteps: ['6-1'],
        microLabels: [
          'Bước ①: Lắp 4 mảnh loa ống xả kim loại bạc J④ vào đuôi động cơ 6-1',
          'Bước ②: Gắn cánh điều hướng C⑧ và viền cảnh báo nhiệt F⑤'
        ]
      }),
      makeStep({
        step: '6-3',
        title: 'Đôi cánh tiêm kích XF-3 sải rộng & cánh đuôi đứng',
        diagramKind: 'backpack_hangers',
        qtyMult: 'x2',
        axis: [1, 0, -1],
        desc: 'Lắp đôi cánh chính sải rộng có khớp gập góc chiến đấu cùng đèn đầu cánh xanh lục K③.',
        parts: [['A', '11', 4], ['E', '7', 4], ['B', '7', 2], ['K', '3', 2]],
        prereqSteps: ['6-2'],
        microLabels: [
          'Bước ①: Ghép cánh chính xanh A⑪ với đuôi đứng trắng E⑦ và khớp gập B⑦',
          'Bước ②: Cài đèn tín hiệu đầu cánh K③ rồi gắn vào thân động cơ 6-2'
        ]
      })
    ]),
    finalizeSection(7, 'SEC-07', 'Smart Gatling Gun, Tên Lửa & Full-Loadout (Ordnance)', 3, 'rifle', [
      makeStep({
        step: '7-1',
        title: 'Súng máy 6 nòng Smart Gatling Gun & hộp tiếp đạn',
        diagramKind: 'rifle',
        axis: [0, 0, 1],
        desc: 'Lắp khẩu súng xoay 6 nòng bạc J⑤ đặc trưng của Stylet XF-3 kèm kính ngắm lục K④.',
        parts: [['D', '6', 4], ['J', '5', 6], ['B', '8', 2], ['K', '4', 2]],
        microLabels: [
          'Bước ①: Gài cụm 6 nòng xoay kim loại J⑤ vào hộp thân súng D⑥',
          'Bước ②: Lắp hộp đạn B⑧ và thấu kính ngắm xanh lục K④'
        ]
      }),
      makeStep({
        step: '7-2',
        title: 'Cụm ống phóng tên lửa hành trình 4 nòng & dao găm chiến thuật',
        diagramKind: 'bazooka',
        axis: [0, 0, 1],
        desc: 'Lắp giàn tên lửa treo cẳng tay/cánh với đầu đạn cam F⑥ và dao găm kim loại J⑥.',
        parts: [['D', '7', 4], ['A', '12', 4], ['F', '6', 2], ['J', '6', 2]],
        microLabels: [
          'Bước ①: Ghép vỏ giàn phóng A⑫ với hộp ống phóng D⑦ và đầu đạn F⑥',
          'Bước ②: Lắp lưỡi dao găm kim loại J⑥ kèm ngàm treo 3mm'
        ]
      }),
      makeStep({
        step: '7-3',
        title: 'Trang bị Full-Loadout Stylet XF-3 + Cánh Tiêm Kích + Gatling Gun',
        diagramKind: 'final_loadout',
        isCombineStep: true,
        axis: [0, 0, 1],
        desc: 'Lắp bộ cánh phản lực 6-3 lên lưng Stylet XF-3 5-5, trang bị Smart Gatling 7-1 và giàn tên lửa 7-2.',
        parts: [['FA-CORE', '11', 2], ['C', '9', 2], ['E', '8', 2]],
        prereqSteps: ['5-5', '6-3', '7-1', '7-2'],
        microLabels: [
          'Bước ①: Lắp chốt nối 3mm FA-CORE⑪ cùng ốp khóa C⑨–E⑧ cố định cánh 6-3 lên lưng',
          'Bước ②: Gắn Smart Gatling Gun 7-1 và giàn tên lửa 7-2 lên cẳng tay'
        ]
      })
    ])
  ];

  const eraSpecs = [
    {
      era: 1,
      title: 'Giai Đoạn 1: Đầu Cảm Biến, Khung RE2 & Hai Tay',
      groups: [
        [['1-1', '1-2']],
        [['2-1', '2-2', '2-3']],
        [['3-1', '3-2'], ['3-3']],
        [['3-4']]
      ]
    },
    {
      era: 2,
      title: 'Giai Đoạn 2: Khung Eo, Đôi Chân Phản Lực & Hợp Thể MS',
      groups: [
        [['4-1', '4-2'], ['5-1', '5-2', '5-3'], ['5-4']],
        [['5-5']]
      ]
    },
    {
      era: 3,
      title: 'Giai Đoạn 3: Động Cơ Cánh Tiêm Kích & Hỏa Lực Gatling',
      groups: [
        [['6-1', '6-2', '6-3'], ['7-1'], ['7-2']],
        [['7-3']]
      ]
    }
  ];

  const decalZones = [
    {
      id: 'DZ-01',
      code: 'HEAD-01',
      sculptCode: 'VISOR_HEAD',
      title: 'Kính Visor Đầu & Mũi Tiêm Kích Ngực',
      step: '1-1',
      stepRefs: ['1-1', '2-2'],
      decalNumbers: ['#1', '#2–#6'],
      meshCount: 2,
      teardownTip: 'Dán lót phản quang #1 dưới kính visor K① ở Bước 1-1; các vạch phi đội XF-3 (#2–#6) dán dọc sống mũi ngực.',
      tip: 'Lót tem phản quang #1 dưới kính K① ngay Bước 1-1.',
      target: [0, 8.2, 0.2],
      camPos: [0.35, 8.3, 2.3],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-02',
      code: 'CHEST-02',
      sculptCode: 'AIR_INTAKES',
      title: 'Cửa Hút Khí Phản Lực & Giáp Vai',
      step: '2-3',
      stepRefs: ['2-3', '3-3'],
      decalNumbers: ['#7–#16'],
      meshCount: 4,
      teardownTip: 'Dán tam giác cảnh báo DANGER INTAKE màu cam-trắng sát mép cửa hút khí A④ và hai bên vai A⑥.',
      tip: 'Căn tam giác cảnh báo hút khí sát mép giáp vai và ngực.',
      target: [0, 7.3, 0.45],
      camPos: [0.4, 7.6, 4.6],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-03',
      code: 'LEGS-03',
      sculptCode: 'THRUSTER_LEGS',
      title: 'Giáp Đùi & Tuabin Ống Chân',
      step: '5-3',
      stepRefs: ['5-1', '5-3'],
      decalNumbers: ['#17–#24'],
      meshCount: 2,
      teardownTip: 'Dán stencil NO STEP và số hiệu 01 lên cánh ổn định xám B⑥ ở hai bên ống chân.',
      tip: 'Dán mã hiệu hàng không dọc sống ống chân A⑩.',
      target: [0, 2.5, 0.4],
      camPos: [-3.4, 2.8, 2.4],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-04',
      code: 'WINGS-04',
      sculptCode: 'FIGHTER_WINGS',
      title: 'Đôi Cánh Tiêm Kích & Đuôi Đứng XF-3',
      step: '6-3',
      stepRefs: ['6-3'],
      decalNumbers: ['#25–#36'],
      meshCount: 4,
      teardownTip: 'Tháo rời hai cánh chính A⑪ và đuôi đứng E⑦ đặt nằm phẳng trên thảm để dán sọc không quân và mã XF-3 thẳng tắp.',
      tip: 'Trải phẳng hai cánh chính để căn đối xứng sọc không quân XF-3.',
      target: [0, 7.8, -1.6],
      camPos: [0.5, 8.4, -7.8],
      sheetRef: null,
      manualScanPage: null
    },
    {
      id: 'DZ-05',
      code: 'GATLING-05',
      sculptCode: 'GATLING_PODS',
      title: 'Smart Gatling Gun & Giàn Tên Lửa',
      step: '7-1',
      stepRefs: ['7-1', '7-2'],
      decalNumbers: ['#37–#44'],
      meshCount: 2,
      teardownTip: 'Dán mã cỡ đạn và vạch cảnh báo giàn tên lửa dọc vỏ xanh A⑫ và hộp đạn B⑧.',
      tip: 'Dán tem thông số hỏa lực dọc thân Gatling và hộp tên lửa.',
      target: [-1.8, 5.4, 0.9],
      camPos: [-4.6, 5.8, 3.2],
      sheetRef: null,
      manualScanPage: null
    }
  ];

  const stepDecalNotes = {
    '1-1': 'Dán lót phản quang #1 dưới kính visor xanh lục K(1)',
    '2-3': 'Dán cảnh báo DANGER INTAKE (#7–#12) sát cửa hút khí ngực',
    '3-3': 'Dán mã phi đội FA-001 (#13–#16) trên đôi giáp vai khí động học',
    '6-3': 'Dán số hiệu XF-3 & sọc cánh không quân (#25–#36) lên đôi cánh chính & đuôi đứng',
    '7-1': 'Dán thông số kỹ thuật (#37–#44) lên thân Smart Gatling Gun & giàn tên lửa'
  };

  const internalDecalTraps = {
    '1-1': {
      decalId: '#1',
      partRef: 'K(1)',
      warning: 'Ngoại lệ Lõi Kính Visor #1: Dán tem phản quang #1 phía sau kính K① ở Bước 1-1 trước khi đóng vỏ mũ 1-2!'
    }
  };

  return buildProceduralKit({
    id: 'koto-fa001-stylet-xf3',
    code: 'FA-001',
    brand: 'Kotobukiya',
    origin: 'JP',
    name: 'Frame Arms 1/100 FA-001 Stylet XF-3',
    shortName: 'Stylet XF-3',
    kitName: 'Kotobukiya Frame Arms 1/100 FA-001 Stylet XF-3',
    scale: '1/100',
    grade: 'Frame Arms',
    accentColor: '#0284C7',
    verifiedColorLabel: 'Sơn Không Quân XF-3',
    tags: ['Frame Arms', '1/100', '3mm Modular', 'Kotobukiya'],
    summary: 'Chiến đấu cơ cơ khí 1/100 của Kotobukiya trên khung chuẩn FA-CORE RE2: 22 bước, 9 vỉ (gồm FA-CORE, J, K), cánh tiêm kích & Smart Gatling Gun.',
    modelConfig: {
      silhouette: 'frame_arms',
      palette: {
        primary: '#0284c7',
        secondary: '#94a3b8',
        frame: '#3b4252',
        accent: '#f59e0b',
        clear: '#22c55e'
      },
      headStyle: 'jet_visor',
      backpackStyle: 'fighter_jet_wings',
      weaponStyle: 'gatling_missile_pod',
      hasSpecialDeploy: true,
      specialDeployLabel: 'Triển khai Cánh Tiêm Kích XF-3'
    },
    runners,
    accessories,
    sections,
    eraSpecs,
    decalZones,
    stepDecalNotes,
    internalDecalTraps
  });
}

// ============================================================================
// 9. STRICT SELF-VALIDATION (EXITS NON-ZERO ON ANY FAILURE)
// ============================================================================

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`VALIDATION FAILED: ${msg}`);
  }
}

function validateCatalogAndKits(indexObj, kitsById, serializedById) {
  assert(indexObj.schemaVersion === '1.0', `schemaVersion must be "1.0"`);
  assert(indexObj.defaultKitId === 'rx93-nu-verka', `defaultKitId must be "rx93-nu-verka"`);
  assert(Array.isArray(indexObj.kits) && indexObj.kits.length === 6, `expected 6 kits in index`);

  const actualIds = indexObj.kits.map((k) => k.id);
  assert(
    JSON.stringify(actualIds) === JSON.stringify(EXPECTED_KIT_IDS),
    `kit IDs mismatch: got ${JSON.stringify(actualIds)}`
  );

  for (const entry of indexObj.kits) {
    const id = entry.id;
    const kit = kitsById[id];
    const jsonStr = serializedById[id];
    const target = EXPECTED_TARGETS[id];

    // 1. Catalog required fields & cover path check
    for (const f of REQUIRED_CATALOG_FIELDS) {
      assert(entry[f] !== undefined && entry[f] !== null && entry[f] !== '', `${id}: missing catalog field ${f}`);
    }
    assert(entry.dataPath === `/kits/${id}/kit.json`, `${id}: invalid dataPath ${entry.dataPath}`);
    assert(/^#[0-9a-fA-F]{6}$/.test(entry.accentColor), `${id}: invalid accentColor ${entry.accentColor}`);
    if (entry.cover !== null) {
      const coverPath = path.join(PUBLIC_DIR, entry.cover.replace(/^\/+/, ''));
      assert(fs.existsSync(coverPath), `${id}: cover does not exist on disk: ${coverPath}`);
    }

    // 2. Zero base64
    assert(!jsonStr.includes('data:image/'), `${id}: serialized kit.json contains data:image/ base64!`);

    // 3. Exact counts parity
    const allSteps = kit.sections.flatMap((s) => s.steps);
    const runnerCodes = Object.keys(kit.runners);
    const totalPcsFromParts = allSteps.reduce(
      (sum, st) => sum + (st.parts || []).reduce((ps, p) => ps + p[2], 0),
      0
    );
    const totalPcsFromRunners = runnerCodes.reduce((sum, r) => sum + kit.runners[r].pieceCount, 0);

    assert(entry.totalSteps === target.steps, `${id}: entry.totalSteps=${entry.totalSteps} != ${target.steps}`);
    assert(kit.metrics.totalSteps === target.steps, `${id}: metrics.totalSteps=${kit.metrics.totalSteps} != ${target.steps}`);
    assert(allSteps.length === target.steps, `${id}: sum(sec.steps)=${allSteps.length} != ${target.steps}`);
    assert(kit.stepWorkflow.order.length === target.steps, `${id}: order.length != ${target.steps}`);
    assert(kit.stepWorkflow.steps.length === target.steps, `${id}: wf.steps.length != ${target.steps}`);

    assert(entry.totalRunners === target.runners, `${id}: entry.totalRunners=${entry.totalRunners} != ${target.runners}`);
    assert(kit.metrics.distinctRunners === target.runners, `${id}: distinctRunners != ${target.runners}`);
    assert(runnerCodes.length === target.runners, `${id}: runners keys=${runnerCodes.length} != ${target.runners}`);
    assert(kit.stepWorkflow.stats.totalRunners === target.runners, `${id}: stats.totalRunners != ${target.runners}`);

    assert(entry.totalAccessories === target.accessories, `${id}: entry.totalAccessories != ${target.accessories}`);
    assert(kit.metrics.totalAccessories === target.accessories, `${id}: metrics.totalAccessories != ${target.accessories}`);
    assert(kit.accessories.length === target.accessories, `${id}: accessories.length != ${target.accessories}`);

    assert(entry.totalPieces === target.pieces, `${id}: entry.totalPieces=${entry.totalPieces} != ${target.pieces}`);
    assert(kit.metrics.totalPieces === target.pieces, `${id}: metrics.totalPieces=${kit.metrics.totalPieces} != ${target.pieces}`);
    assert(kit.stepWorkflow.stats.totalPieces === target.pieces, `${id}: wf.stats.totalPieces != ${target.pieces}`);
    assert(totalPcsFromParts === target.pieces, `${id}: parts sum=${totalPcsFromParts} != ${target.pieces}`);
    assert(totalPcsFromRunners === target.pieces, `${id}: runners pieceCount sum=${totalPcsFromRunners} != ${target.pieces}`);

    // 4. Runner, material, part & diagramKind validity
    const accessoryCodes = new Set(kit.accessories.map((a) => a.code));
    for (const r of runnerCodes) {
      const meta = kit.runners[r];
      assert(/^#[0-9a-fA-F]{6}$/.test(meta.color), `${id}: runner ${r} invalid hex ${meta.color}`);
      assert(VALID_MATS.has(meta.mat), `${id}: runner ${r} invalid mat ${meta.mat}`);
      assert(typeof meta.name === 'string' && meta.name.trim().length > 0, `${id}: runner ${r} empty name`);
      assert(Number.isInteger(meta.pieceCount) && meta.pieceCount > 0, `${id}: runner ${r} pieceCount=${meta.pieceCount}`);
    }

    const origOrder = [];
    const stepById = new Map();
    const stepRunners = {};
    for (const sec of kit.sections) {
      for (const st of sec.steps) {
        assert(!stepById.has(st.step), `${id}: duplicate step ID ${st.step}`);
        stepById.set(st.step, st);
        origOrder.push(st.step);
        assert(VALID_DIAGRAM_KINDS.has(st.diagramKind), `${id}: step ${st.step} invalid diagramKind ${st.diagramKind}`);
        assert(typeof st.title === 'string' && st.title.trim().length > 0, `${id}: step ${st.step} empty title`);
        assert(typeof st.desc === 'string' && st.desc.trim().length > 0, `${id}: step ${st.step} empty desc`);
        assert(Array.isArray(st.microSteps) && st.microSteps.length >= 2, `${id}: step ${st.step} needs >= 2 microSteps`);
        assert(
          Array.isArray(st.axis) && st.axis.length === 3 && st.axis.every((n) => typeof n === 'number' && Number.isFinite(n)),
          `${id}: step ${st.step} invalid axis`
        );
        for (const [r, num, qty] of st.parts || []) {
          assert(r in kit.runners || accessoryCodes.has(r), `${id}: step ${st.step} unknown runner ${r}`);
          assert(typeof num === 'string' && num.trim().length > 0, `${id}: step ${st.step} empty part num`);
          assert(Number.isInteger(qty) && qty >= 1, `${id}: step ${st.step} invalid qty ${qty}`);
        }
        stepRunners[st.step] = Array.from(new Set((st.parts || []).map((p) => p[0]))).sort();
      }
    }

    // 5. Topological prerequisite verification in BOTH origOrder AND stepWorkflow.order
    const checkTopo = (order, label) => {
      const idxMap = new Map(order.map((sid, idx) => [sid, idx]));
      assert(idxMap.size === target.steps, `${id}: ${label} has duplicates`);
      for (const sid of order) {
        const st = stepById.get(sid);
        assert(st, `${id}: ${label} references unknown step ${sid}`);
        for (const prereq of st.prereqSteps || []) {
          assert(idxMap.has(prereq), `${id}: step ${sid} references missing prereq ${prereq}`);
          assert(
            idxMap.get(prereq) < idxMap.get(sid),
            `${id}: topological violation in ${label}: prereq ${prereq} (${idxMap.get(prereq)}) >= ${sid} (${idxMap.get(sid)})`
          );
        }
      }
    };
    checkTopo(origOrder, 'origOrder');
    checkTopo(kit.stepWorkflow.order, 'stepWorkflow.order');

    // 6. Independent recomputation of stepWorkflow (0 diffs!)
    const origEval = evaluateOrder(origOrder, stepRunners);
    const optEval = evaluateOrder(kit.stepWorkflow.order, stepRunners);
    const wfStats = kit.stepWorkflow.stats;
    assert(wfStats.origBoxFetches === origEval.boxFetches, `${id}: origBoxFetches mismatch (${wfStats.origBoxFetches} vs ${origEval.boxFetches})`);
    assert(wfStats.optBoxFetches === optEval.boxFetches, `${id}: optBoxFetches mismatch (${wfStats.optBoxFetches} vs ${optEval.boxFetches})`);
    assert(wfStats.directKeepHits === optEval.directKeep, `${id}: directKeepHits mismatch`);
    assert(wfStats.deskReuseHits === optEval.deskHits, `${id}: deskReuseHits mismatch`);
    assert(wfStats.reusedTotal === wfStats.directKeepHits + wfStats.deskReuseHits, `${id}: reusedTotal mismatch`);
    assert(wfStats.directKeepHits + wfStats.deskReuseHits + wfStats.optBoxFetches === wfStats.totalRunnerUses, `${id}: runner use sum mismatch`);
    assert(wfStats.optBoxFetches <= wfStats.origBoxFetches, `${id}: optBoxFetches > origBoxFetches`);
    assert(wfStats.reductionVsNaivePct > 0, `${id}: reductionVsNaivePct <= 0`);

    // Step-by-step keep/desk/pick/retire & breakdown verification
    const lastIdx = new Map();
    kit.stepWorkflow.order.forEach((sid, i) => {
      for (const r of stepRunners[sid]) lastIdx.set(r, i);
    });
    let prev = new Set();
    let lru = [];
    const retireCount = new Map(runnerCodes.map((r) => [r, 0]));

    for (let i = 0; i < kit.stepWorkflow.steps.length; i += 1) {
      const ws = kit.stepWorkflow.steps[i];
      const sid = kit.stepWorkflow.order[i];
      assert(ws.step === sid && ws.seq === i + 1, `${id}: step ${i} seq/step mismatch`);

      const used = stepRunners[sid];
      const expKeep = used.filter((r) => prev.has(r));
      const expDesk = used.filter((r) => !prev.has(r) && lru.includes(r));
      const expPick = used.filter((r) => !prev.has(r) && !lru.includes(r));
      const expRetire = used.filter((r) => lastIdx.get(r) === i);

      assert(JSON.stringify(ws.keepRunners) === JSON.stringify(expKeep), `${id}: ${sid} keepRunners diff`);
      assert(JSON.stringify(ws.deskRunners) === JSON.stringify(expDesk), `${id}: ${sid} deskRunners diff`);
      assert(JSON.stringify(ws.pickRunners) === JSON.stringify(expPick), `${id}: ${sid} pickRunners diff`);
      assert(JSON.stringify(ws.retireRunners) === JSON.stringify(expRetire), `${id}: ${sid} retireRunners diff`);

      const expOrderR = [...expKeep, ...expDesk, ...expPick];
      assert(
        JSON.stringify(ws.runnersBreakdown.map((rb) => rb.runner)) === JSON.stringify(expOrderR),
        `${id}: ${sid} runnersBreakdown order diff`
      );
      let bdPcs = 0;
      for (const rb of ws.runnersBreakdown) {
        assert(rb.color === kit.runners[rb.runner].color, `${id}: ${sid} runner ${rb.runner} unbaked color ${rb.color}`);
        bdPcs += rb.totalCut;
      }
      assert(bdPcs === ws.totalPcs, `${id}: ${sid} breakdown totalCut=${bdPcs} != totalPcs=${ws.totalPcs}`);

      for (const r of expRetire) {
        retireCount.set(r, (retireCount.get(r) || 0) + 1);
      }

      for (const r of used) {
        const idx = lru.indexOf(r);
        if (idx !== -1) lru.splice(idx, 1);
        if (lastIdx.get(r) > i) lru.unshift(r);
      }
      lru = lru.filter((r) => lastIdx.get(r) > i).slice(0, 6);
      if (used.length > 0) {
        prev = new Set(used.filter((r) => lastIdx.get(r) > i));
      }
    }

    for (const [r, cnt] of retireCount.entries()) {
      assert(cnt === 1, `${id}: runner ${r} retired ${cnt} times (expected exactly 1)`);
    }
  }

  // 7. Specific brand & special runner/accessory assertions
  assert('SB-13' in kitsById['rx78-beyond-global'].runners, 'rx78-beyond-global missing SB-13');
  assert('H1' in kitsById['mnq-xh05-aobing'].runners, 'mnq-xh05-aobing missing H1');
  assert(
    kitsById['mnq-xh05-aobing'].accessories.some((a) => a.code === 'ALLOY_FRAME'),
    'mnq-xh05-aobing missing ALLOY_FRAME'
  );
  assert(
    kitsById['inera-ruling-type01'].accessories.some((a) => a.code === 'METAL_FRAME'),
    'inera-ruling-type01 missing METAL_FRAME'
  );
  assert(
    JSON.stringify(Object.keys(kitsById['snaa-yr04-lancelot'].runners).sort()) ===
      JSON.stringify(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']),
    'snaa-yr04-lancelot must have exact single-letter runners A..H'
  );
  assert('FA-CORE' in kitsById['koto-fa001-stylet-xf3'].runners, 'koto-fa001-stylet-xf3 missing FA-CORE');
  assert('J' in kitsById['koto-fa001-stylet-xf3'].runners, 'koto-fa001-stylet-xf3 missing J');
  assert('K' in kitsById['koto-fa001-stylet-xf3'].runners, 'koto-fa001-stylet-xf3 missing K');

  // 8. RX-93 flagship specific assertions
  const rx93 = kitsById['rx93-nu-verka'];
  const rx93Bytes = Buffer.byteLength(serializedById['rx93-nu-verka'], 'utf8');
  assert(!('newBook' in rx93) && !('waves' in rx93), 'rx93 must omit newBook and waves');
  assert(rx93Bytes < 350 * 1024, `rx93 kit.json too large: ${rx93Bytes} bytes`);
  assert(rx93.manualBasePath === '/manuals', 'rx93 manualBasePath must be "/manuals"');
  assert(rx93.manualPages.length === 37, `rx93 manualPages=${rx93.manualPages.length} != 37`);
  for (const mp of rx93.manualPages) {
    const webpPath = path.join(MANUALS_DIR, `${mp.key}.webp`);
    assert(fs.existsSync(webpPath), `rx93 manual scan missing on disk: ${webpPath}`);
  }
  assert(Object.keys(rx93.runnerVisualCrops).length === 40, 'rx93 runnerVisualCrops must have 40 entries');
  for (const crop of Object.values(rx93.runnerVisualCrops)) {
    const sheetPath = path.join(MANUALS_DIR, `${crop.sheet}.webp`);
    assert(fs.existsSync(sheetPath), `rx93 crop sheet missing on disk: ${sheetPath}`);
  }
  assert(rx93.decalZones.length === 10, 'rx93 must have 10 decalZones');
  assert(
    rx93.decalZones.reduce((s, z) => s + z.meshCount, 0) === 44,
    'rx93 decalZones meshCount sum must equal 44'
  );
  assert(rx93.internalDecalTraps['1-1']?.decalId === '#181', 'rx93 missing internal #181 trap');
  assert(rx93.runners.E3.mat === 'armor' && rx93.runners.E3.color === '#a4b0c0', 'rx93 E3 override not baked');
  assert(rx93.runners.E1.mat === 'navy' && rx93.runners.E6.mat === 'navy', 'rx93 E1/E6 navy override not baked');
}

// ============================================================================
// 10. MAIN ENTRYPOINT
// ============================================================================

function main() {
  const built = [
    buildRx93Kit(),
    buildRx78BeyondGlobal(),
    buildMnqAobing(),
    buildIneraRulingType01(),
    buildSnaaLancelot(),
    buildKotoStyletXf3()
  ];

  const indexObj = {
    schemaVersion: '1.0',
    defaultKitId: 'rx93-nu-verka',
    kits: built.map((b) => b.catalogEntry)
  };

  const kitsById = {};
  const serializedById = {};
  for (const { kit } of built) {
    kitsById[kit.id] = kit;
    serializedById[kit.id] = JSON.stringify(kit);
  }

  validateCatalogAndKits(indexObj, kitsById, serializedById);

  fs.mkdirSync(KITS_OUT_DIR, { recursive: true });
  const indexPath = path.join(KITS_OUT_DIR, 'index.json');
  fs.writeFileSync(indexPath, JSON.stringify(indexObj, null, 2) + '\n', 'utf8');

  for (const { kit } of built) {
    const kitDir = path.join(KITS_OUT_DIR, kit.id);
    fs.mkdirSync(kitDir, { recursive: true });
    const kitPath = path.join(kitDir, 'kit.json');
    fs.writeFileSync(kitPath, serializedById[kit.id], 'utf8');
  }

  console.log('=== R6 MULTI-KIT GENERATOR: 6 KITS VALIDATED & WRITTEN ===');
  for (const entry of indexObj.kits) {
    const k = kitsById[entry.id];
    const bytes = Buffer.byteLength(serializedById[entry.id], 'utf8');
    const st = k.stepWorkflow.stats;
    console.log(
      `  ✓ ${entry.id.padEnd(22)} | ${entry.brand.padEnd(17)} | ${String(entry.totalSteps).padStart(2)} steps | ` +
      `${String(entry.totalRunners).padStart(2)} runners (+${entry.totalAccessories}) | ` +
      `${String(entry.totalPieces).padStart(4)} pcs | opt=${st.optBoxFetches}/${st.origBoxFetches} (-${st.reductionVsNaivePct}%) | ` +
      `${(bytes / 1024).toFixed(1)} KB`
    );
  }
}

main();
