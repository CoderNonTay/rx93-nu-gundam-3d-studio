import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { serverTimestamp } from 'firebase/firestore';
import KIT from './kit_complete.json';
import MANUAL_PACK from './manualPack.json';
import {
  MASTER_DECAL_ZONES,
  RUNNER_VISUAL_CROPS,
  render2DAssemblyDiagramSVG,
  renderMasterDecalBlueprintSVG,
  renderRunnerVisualCardSVG,
  renderMicroStepsStripHTML
} from './manual2d.js';
import {
  buildSculptedNuGundam,
  buildStepSprueFrame,
  disposeTransientGroup,
  applyModelColorMode,
  applyModelDecalMode,
  POST_ASSEMBLY_DECAL_ZONES,
  SHARED_SPRUE_GEOS,
  VERIFIED_RUNNER_HEX,
  SECTION_WORKBENCH_CENTERS,
  COMBINE_ANIMATIONS
} from './sculptParts.js';
import {
  auth,
  subscribeUserBuildSession,
  saveBuildSessionProgress,
  ensureGoogleSignedIn,
  signOutUser
} from './firebaseClient.js';
import {
  createStudioEnvironment,
  applyStudioEnvironmentIntensity,
  createContactAOFloorDisc,
  attachViewportResizeObserver,
  initHeaderProgressPopover,
  syncFloatingPhaseBadge
} from './ui/shell3dEnhancements.js';
import {
  renderPdf2DTocItemHTML,
  renderOrigTocItemHTML,
  renderRunnerZoomPillHTML,
  buildRunnerVisualAccessibilityLabel
} from './ui/docsRunnersEnhancements.js';

// ============================================================================
// CONSTANTS, ALLOWLISTS & PURE SANITIZATION / CONTRACT HELPERS
// ============================================================================
export const STORAGE_KEY_V3 = 'rx93_studio_state_v3';

export const ALLOWED_FIRESTORE_KEYS = Object.freeze([
  'ownerId',
  'kitName',
  'routeMode',
  'currentStep',
  'completedSteps',
  'completedRunners',
  'notes',
  'createdAt',
  'updatedAt'
]);

const ic = (name, extraClass = 'ic-sm') =>
  `<svg class="ic ${extraClass}" aria-hidden="true"><use href="#ic-${name}"/></svg>`;

export function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CIRCLED_DIGITS = [
  '⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩',
  '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳',
  '㉑', '㉒', '㉓', '㉔', '㉕', '㉖', '㉗', '㉘', '㉙', '㉚',
  '㉛', '㉜', '㉝', '㉞', '㉟', '㊱', '㊲', '㊳', '㊴', '㊵'
];
const circledNum = (n) => {
  const v = parseInt(String(n).replace(/[^\d]/g, ''), 10);
  return Number.isFinite(v) && v >= 0 && v < CIRCLED_DIGITS.length ? CIRCLED_DIGITS[v] : `(${n})`;
};

export const VERIFIED_RUNNERS = {};
for (const [code, meta] of Object.entries(KIT.runners)) {
  VERIFIED_RUNNERS[code] = {
    ...meta,
    color: VERIFIED_RUNNER_HEX[code] || meta.color
  };
}
const getRunnerHex = (code) =>
  VERIFIED_RUNNER_HEX[code] || (KIT.runners[code] && KIT.runners[code].color) || '#cbd5e1';

const STATION_WF = KIT.stationWorkflow;
const STATIONS = STATION_WF.stations;
const STEP_TO_STATION = new Map();
for (const stn of STATIONS) {
  for (const sid of stn.steps) {
    STEP_TO_STATION.set(sid, stn);
  }
}

const STEP_WF = KIT.stepWorkflow || { order: [], eras: [], stats: {}, steps: [] };
const STEP_WF_BY_ID = new Map((STEP_WF.steps || []).map((s) => [s.step, s]));

export const STEP_BY_ID = new Map();
export const STEP_ORDER = [];
for (const sec of KIT.sections) {
  for (const st of sec.steps) {
    const station = STEP_TO_STATION.get(st.step);
    const wfMeta = STEP_WF_BY_ID.get(st.step);
    const full = {
      ...st,
      secId: sec.id,
      secCode: sec.code,
      secName: sec.name,
      wave: sec.wave,
      zone: sec.zone,
      stationId: station ? station.id : 'ST-01',
      stationNumber: station ? station.stationNumber : 1,
      stationTitle: station ? station.title : '',
      seqNum: wfMeta ? wfMeta.seq : 1,
      era: wfMeta ? wfMeta.era : 1,
      wfMeta: wfMeta || null
    };
    STEP_BY_ID.set(st.step, full);
    STEP_ORDER.push(st.step);
  }
}

export const VALID_96_STEP_SET = new Set(STEP_ORDER);
export const VALID_FIRESTORE_STEP_SET = new Set([
  'WAVE-1',
  'WAVE-2',
  'WAVE-3',
  'WAVE-4',
  ...STEP_ORDER
]);
export const VALID_PLASTIC_RUNNER_SET = new Set(Object.keys(KIT.runners));
export const VALID_EXTRA_SET = new Set(['BASE', 'PE_A47', 'DECAL']);
export const VALID_DECAL_ZONE_SET = new Set(MASTER_DECAL_ZONES.map((z) => z.id));
export const FLOOR_BASE_STEP_SET = new Set(['11-1', '11-2', '11-3', '11-4']);

export function buildTimeline(mode) {
  const list = [];
  const seqIds = (mode === 'smart' && STEP_WF.order && STEP_WF.order.length === 96)
    ? STEP_WF.order
    : STEP_ORDER;
  seqIds.forEach((sid, idx) => {
    const stObj = STEP_BY_ID.get(sid);
    if (stObj) list.push({ kind: 'step', id: sid, timelineNum: idx + 1, ...stObj });
  });
  return list;
}

export function computeRunnerStats() {
  const stats = {};
  const lifecycle = STATION_WF.runnerLifecycle || {};
  for (const [code, meta] of Object.entries(VERIFIED_RUNNERS)) {
    const lc = lifecycle[code] || {
      isHub: false,
      firstStation: 1,
      retireStation: 21,
      retireStationId: 'ST-21',
      retirePhase: 4,
      stationPickups: 1,
      boxFetches: 1
    };
    const retireStepObj = (STEP_WF.steps || []).find(
      (ws) => Array.isArray(ws.retireRunners) && ws.retireRunners.includes(code)
    );
    stats[code] = {
      code,
      ...meta,
      totalPieces: 0,
      origPickups: 0,
      isHub: Boolean(lc.isHub),
      firstStation: lc.firstStation,
      retireStation: lc.retireStation,
      retireStationId: lc.retireStationId,
      retireStepId: retireStepObj ? retireStepObj.step : '12-3',
      retirePhase: lc.retirePhase,
      stationPickups: lc.stationPickups,
      boxFetches: lc.boxFetches,
      partsByStation: {}
    };
  }
  for (const stn of STATIONS) {
    for (const rc of stn.runnerCutList) {
      const target = stats[rc.runner];
      if (!target) continue;
      target.partsByStation[stn.id] = {
        stationNumber: stn.stationNumber,
        stationTitle: stn.title,
        phase: stn.phase,
        source: rc.source,
        isRetire: rc.isRetire,
        items: rc.cuts.map((c) => `${rc.runner}(${c.num}) ×${c.qty} [${c.step}]`)
      };
    }
  }
  for (const sec of KIT.sections) {
    for (const st of sec.steps) {
      const seen = new Set();
      for (const [r, , qty] of st.parts) {
        if (!stats[r]) continue;
        stats[r].totalPieces += qty;
        if (!seen.has(r)) {
          seen.add(r);
          stats[r].origPickups += 1;
        }
      }
    }
  }
  return Object.values(stats);
}

export const RUNNER_STATS = computeRunnerStats();
const RUNNER_STATS_BY_CODE = new Map(RUNNER_STATS.map((r) => [r.code, r]));

const SPECIAL_ACCESSORY_META = {
  BASE: {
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
    boxFetches: 1
  },
  PE_A47: {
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
    boxFetches: 1
  },
  DECAL: {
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
    boxFetches: 1
  }
};

export function buildAllRunnerCardsCatalog() {
  const orderedCodes = Object.keys(RUNNER_VISUAL_CROPS);
  return orderedCodes.map((code) => {
    const crop = RUNNER_VISUAL_CROPS[code];
    const rStat = RUNNER_STATS_BY_CODE.get(code);
    if (rStat) {
      return {
        code,
        category: 'runner',
        name: rStat.name || crop.label || `Khung Runner ${code}`,
        color: rStat.color || '#cbd5e1',
        isHub: Boolean(rStat.isHub),
        retirePhase: rStat.retirePhase,
        retireStationId: rStat.retireStationId || 'ST-21',
        retireStepId: rStat.retireStepId || '12-3',
        pieceCount: Number.isFinite(rStat.totalPieces) ? rStat.totalPieces : 0,
        pieceLabel: `${Number.isFinite(rStat.totalPieces) ? rStat.totalPieces : 0} mảnh`,
        sheet: crop.sheet || 'runners_a',
        note: crop.note || '',
        label: crop.label || code,
        origPickups: rStat.origPickups || 1,
        boxFetches: rStat.boxFetches || 1,
        partsByStation: rStat.partsByStation || {}
      };
    }
    const acc = SPECIAL_ACCESSORY_META[code] || {
      code,
      category: 'accessory',
      name: crop?.label || code,
      color: '#64748B',
      isHub: false,
      retirePhase: 'accessory',
      retireStationId: 'ST-21',
      retireStepId: '12-3',
      pieceCount: 1,
      pieceLabel: '1 phụ kiện',
      firstStep: '1-1',
      origPickups: 1,
      boxFetches: 1
    };
    return {
      ...acc,
      sheet: crop?.sheet || 'runners_d',
      note: crop?.note || '',
      label: crop?.label || acc.name,
      partsByStation: {}
    };
  });
}

export const ALL_RUNNER_CARDS = buildAllRunnerCardsCatalog();
const RUNNER_CARD_BY_CODE = new Map(ALL_RUNNER_CARDS.map((c) => [c.code, c]));

export function computeRetiredRunnersFromSteps(completedStepsIterable) {
  const retired = new Set();
  if (!completedStepsIterable) return retired;
  for (const sid of completedStepsIterable) {
    if (typeof sid !== 'string') continue;
    const ws = STEP_WF_BY_ID.get(sid);
    if (ws && Array.isArray(ws.retireRunners)) {
      for (const r of ws.retireRunners) {
        if (VALID_PLASTIC_RUNNER_SET.has(r)) retired.add(r);
      }
    }
  }
  return retired;
}

// ============================================================================
// NOTES METADATA TRAILER & FIRESTORE 9-KEY PAYLOAD BUILDER (F15)
// ============================================================================
const RX93_TRAILER_RE = /\n?<!--rx93:(\{[\s\S]*?\})-->\s*$/;

export function stripRx93Trailer(rawNotes) {
  if (typeof rawNotes !== 'string') return '';
  return rawNotes.replace(RX93_TRAILER_RE, '');
}

export function safeSliceUtf16(str, maxUnits) {
  const s = typeof str === 'string' ? str : '';
  if (s.length <= maxUnits) return s;
  if (maxUnits <= 0) return '';
  let cut = s.slice(0, maxUnits);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xD800 && last <= 0xDBFF) cut = cut.slice(0, -1);
  return cut;
}

export function packNotesWithMetadata(userNotesStr, stateLike = {}) {
  const cleanBody = stripRx93Trailer(typeof userNotesStr === 'string' ? userNotesStr : '');
  const extrasArr = Array.from(stateLike.inspectedExtras || []).filter(
    (x) => typeof x === 'string' && VALID_EXTRA_SET.has(x)
  );
  const zonesArr = Array.from(stateLike.decalZonesDone || []).filter(
    (z) => typeof z === 'string' && VALID_DECAL_ZONE_SET.has(z)
  );
  const meta = {
    v: 3,
    dm: ['step', 'none', 'batch_end'].includes(stateLike.decalMode) ? stateLike.decalMode : 'step',
    cm: stateLike.colorMode === 'gray_cad' ? 'gray_cad' : 'verified',
    xr: ['off', 'ghost', 'frame_only'].includes(stateLike.xrayMode) ? stateLike.xrayMode : 'off',
    rc: stateLike.cinemaShowRunnerCuts === false ? 0 : 1,
    ex: Array.from(new Set(extrasArr)),
    dz: Array.from(new Set(zonesArr))
  };
  const trailerCore = `<!--rx93:${JSON.stringify(meta)}-->`;
  if (!cleanBody) return safeSliceUtf16(trailerCore, 1000);
  const sepTrailer = `\n${trailerCore}`;
  const maxBodyUnits = Math.max(0, 1000 - sepTrailer.length);
  const fittedBody = safeSliceUtf16(cleanBody, maxBodyUnits);
  return fittedBody ? `${fittedBody}${sepTrailer}` : safeSliceUtf16(trailerCore, 1000);
}

export function unpackNotesAndMetadata(rawNotes) {
  if (typeof rawNotes !== 'string') {
    return { cleanNotes: '', meta: null };
  }
  const m = rawNotes.match(RX93_TRAILER_RE);
  const cleanNotes = stripRx93Trailer(rawNotes);
  if (!m || !m[1]) return { cleanNotes, meta: null };
  try {
    const parsed = JSON.parse(m[1]);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { cleanNotes, meta: null };
    }
    return { cleanNotes, meta: parsed };
  } catch {
    return { cleanNotes, meta: null };
  }
}

export function sanitizePersistedStudioState(rawInput) {
  const defaults = {
    routeMode: 'smart',
    currentStep: '1-1',
    stageMode: 'assemble',
    decalMode: 'step',
    activeDecalZone: 'DZ-01',
    colorMode: 'verified',
    xrayMode: 'off',
    subAssemblyOnly: true,
    isolateStep: false,
    showLabels: true,
    cinemaShowRunnerCuts: true,
    completedSteps: [],
    inspectedRunners: [],
    inspectedExtras: [],
    decalZonesDone: [],
    notes: ''
  };
  let obj = rawInput;
  if (typeof rawInput === 'string') {
    try {
      obj = JSON.parse(rawInput);
    } catch {
      return defaults;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return defaults;
  }

  const routeMode = obj.routeMode === 'orig' ? 'orig' : 'smart';
  const currentStep = (typeof obj.currentStep === 'string' && VALID_96_STEP_SET.has(obj.currentStep))
    ? obj.currentStep
    : '1-1';
  const stageMode = ['assemble', 'fullkit', 'decal_pass'].includes(obj.stageMode)
    ? obj.stageMode
    : 'assemble';
  const decalMode = ['step', 'none', 'batch_end'].includes(obj.decalMode)
    ? obj.decalMode
    : 'step';
  const activeDecalZone = (typeof obj.activeDecalZone === 'string' && VALID_DECAL_ZONE_SET.has(obj.activeDecalZone))
    ? obj.activeDecalZone
    : 'DZ-01';
  const colorMode = obj.colorMode === 'gray_cad' ? 'gray_cad' : 'verified';
  const xrayMode = ['off', 'ghost', 'frame_only'].includes(obj.xrayMode)
    ? obj.xrayMode
    : 'off';
  const subAssemblyOnly = typeof obj.subAssemblyOnly === 'boolean' ? obj.subAssemblyOnly : true;
  const isolateStep = typeof obj.isolateStep === 'boolean' ? obj.isolateStep : false;
  const showLabels = typeof obj.showLabels === 'boolean' ? obj.showLabels : true;
  const cinemaShowRunnerCuts = typeof obj.cinemaShowRunnerCuts === 'boolean'
    ? obj.cinemaShowRunnerCuts
    : true;

  const sanitizeArray = (arr, allowSet, maxLen) => {
    if (!Array.isArray(arr)) return [];
    const out = [];
    const seen = new Set();
    for (const item of arr) {
      if (typeof item === 'string' && allowSet.has(item) && !seen.has(item)) {
        seen.add(item);
        out.push(item);
        if (out.length >= maxLen) break;
      }
    }
    return out;
  };

  const completedSteps = sanitizeArray(obj.completedSteps, VALID_96_STEP_SET, 96);
  const inspectedRunners = sanitizeArray(obj.inspectedRunners, VALID_PLASTIC_RUNNER_SET, 37);
  const inspectedExtras = sanitizeArray(obj.inspectedExtras, VALID_EXTRA_SET, 3);
  const decalZonesDone = sanitizeArray(obj.decalZonesDone, VALID_DECAL_ZONE_SET, 10);
  const notes = typeof obj.notes === 'string' ? stripRx93Trailer(safeSliceUtf16(obj.notes, 4000)) : '';

  return {
    routeMode,
    currentStep,
    stageMode,
    decalMode,
    activeDecalZone,
    colorMode,
    xrayMode,
    subAssemblyOnly,
    isolateStep,
    showLabels,
    cinemaShowRunnerCuts,
    completedSteps,
    inspectedRunners,
    inspectedExtras,
    decalZonesDone,
    notes
  };
}

export function buildFirestoreSessionPayloadFromState(stateLike, uid, timestampFactory = serverTimestamp) {
  const fallbackUid = (stateLike && stateLike.user && typeof stateLike.user.uid === 'string' && stateLike.user.uid.trim())
    ? stateLike.user.uid.trim()
    : 'local_builder';
  const rawUid = (typeof uid === 'string' && uid.trim().length > 0) ? uid.trim() : fallbackUid;
  const cleanOwnerId = safeSliceUtf16(rawUid, 128) || 'local_builder';

  const cleanRouteMode = stateLike?.routeMode === 'orig' ? 'orig' : 'smart';

  let rawStep = '1-1';
  if (typeof stateLike?.activeBuildStepId === 'string' && VALID_FIRESTORE_STEP_SET.has(stateLike.activeBuildStepId)) {
    rawStep = stateLike.activeBuildStepId;
  } else if (Array.isArray(stateLike?.timeline)) {
    const curItem = stateLike.timeline[stateLike.currentIndex];
    if (curItem && VALID_FIRESTORE_STEP_SET.has(curItem.step)) {
      rawStep = curItem.step;
    }
  } else if (typeof stateLike?.currentStep === 'string' && VALID_FIRESTORE_STEP_SET.has(stateLike.currentStep)) {
    rawStep = stateLike.currentStep;
  }
  const cleanCurrentStep = VALID_FIRESTORE_STEP_SET.has(rawStep) ? rawStep : '1-1';

  const cleanCompletedSteps = Array.from(
    new Set(
      Array.from(stateLike?.completedSteps || []).filter(
        (s) => typeof s === 'string' && VALID_FIRESTORE_STEP_SET.has(s)
      )
    )
  ).slice(0, 100);

  // Strictly restrict completedRunners to the 37 plastic runners A1..G6 (never BASE, PE_A47, DECAL)
  const cleanCompletedRunners = Array.from(
    new Set(
      Array.from(stateLike?.inspectedRunners || []).filter(
        (r) => typeof r === 'string' && VALID_PLASTIC_RUNNER_SET.has(r)
      )
    )
  ).slice(0, 37);

  const packedNotes = packNotesWithMetadata(stateLike?.notes ?? '', stateLike || {});
  const ts = typeof timestampFactory === 'function' ? timestampFactory() : timestampFactory;

  return {
    ownerId: cleanOwnerId,
    kitName: 'RX-93 ν Gundam (Double Fin Funnel Ver.)',
    routeMode: cleanRouteMode,
    currentStep: cleanCurrentStep,
    completedSteps: cleanCompletedSteps,
    completedRunners: cleanCompletedRunners,
    notes: packedNotes,
    createdAt: ts,
    updatedAt: ts
  };
}

// ============================================================================
// SÁCH 2D DECLUTTERED SUPPLY STRIP & DECAL BANNER RENDERERS (F9 & F14)
// ============================================================================
export const STEP_DECAL_NOTES = Object.freeze({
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
});

export function renderStep2DSupplyStripHTML(wfStep, stObj) {
  const breakdown = (wfStep && Array.isArray(wfStep.runnersBreakdown)) ? wfStep.runnersBreakdown : [];
  const retireSet = new Set((wfStep && Array.isArray(wfStep.retireRunners)) ? wfStep.retireRunners : []);
  const isZeroPartCombine = !wfStep || wfStep.totalPcs === 0 || breakdown.length === 0;
  const stepCode = stObj?.step || wfStep?.step || '1-1';

  if (isZeroPartCombine) {
    return `<div class="step2d-supply-strip is-combine-strip" data-supply-strip="${escapeHtml(stepCode)}">
      <span class="supply-chip is-combine" data-supply-status="combine">
        ${ic('layers')}<span>Bước Hợp Thể • 0 part cắt mới (ghép các cụm đã ráp)</span>
      </span>
    </div>`;
  }

  const chipsHTML = breakdown.map((rb) => {
    const rCode = rb.runner;
    const hex = getRunnerHex(rCode);
    const isRetire = Boolean(rb.isRetire || retireSet.has(rCode));
    const status = isRetire ? 'retire' : (rb.status === 'keep' ? 'keep' : (rb.status === 'desk' ? 'desk' : 'pick'));
    const cls = isRetire ? 'is-retire' : (status === 'keep' ? 'is-keep' : (status === 'desk' ? 'is-desk' : 'is-pick'));
    const shortLbl = isRetire ? 'Vứt vỏ' : (status === 'keep' ? 'Giữ' : (status === 'desk' ? 'Bàn' : '+Hộp'));
    const retireAttr = isRetire ? ` data-retire-runner="${escapeHtml(rCode)}"` : '';
    return `<span class="supply-chip ${cls}" data-supply-runner="${escapeHtml(rCode)}" data-supply-status="${status}"${retireAttr}>
      <span class="swatch-paper" style="background:${escapeHtml(hex)}"></span>
      <strong>${escapeHtml(rCode)}</strong>
      <span class="supply-tag">${shortLbl}</span>
    </span>`;
  }).join('');

  return `<div class="step2d-supply-strip" data-supply-strip="${escapeHtml(stepCode)}">${chipsHTML}</div>`;
}

export function renderStep2DDecalBannerHTML(stObj, decalMode = 'step') {
  if (!stObj || decalMode === 'none') return '';
  if (decalMode === 'batch_end') {
    if (stObj.step === '1-1') {
      return `<div class="step2d-decal-banner is-internal-warning" data-step-decal-banner="181">
        ${ic('alert')}<span><strong>Ngoại lệ Lõi Mắt Kín #181:</strong> Dán ngay sticker mắt kép #181 lên G5⑥ trước khi đóng vỏ mũ đầu!</span>
      </div>`;
    }
    return '';
  }
  const note = STEP_DECAL_NOTES[stObj.step];
  if (!note) return '';
  return `<div class="step2d-decal-banner is-step-decal" data-step-decal-banner="${escapeHtml(stObj.step)}">
    ${ic('bolt')}<span>Decal: ${escapeHtml(note)}</span>
  </div>`;
}

// ============================================================================
// COMBINE-STEP ISOLATE VISIBILITY & SPHERICAL CAMERA MATH (F11 & F12)
// ============================================================================
export function findCombineOffsetForPart(part, combineCfg) {
  if (!combineCfg || !Array.isArray(combineCfg.groups)) return null;
  for (const grp of combineCfg.groups) {
    const stepHit = Array.isArray(grp.matchSteps) && grp.matchSteps.includes(part.step);
    const secHit = Array.isArray(grp.matchSecIds) && grp.matchSecIds.includes(part.secId);
    if (!stepHit && !secHit) continue;
    if (grp.sideFilter != null) {
      if (grp.sideFilter < 0 && part.homePos.x > -0.05) continue;
      if (grp.sideFilter > 0 && part.homePos.x < 0.05) continue;
    }
    return grp;
  }
  return null;
}

export function isPartInIsolatedStep(part, pRank, activeRank, item, combineCfg, stepPartsLen) {
  if (pRank > activeRank) return false;
  if (pRank === activeRank) return true;

  if (combineCfg) {
    if (item.step === '11-7' && FLOOR_BASE_STEP_SET.has(part.step)) return false;
    if (findCombineOffsetForPart(part, combineCfg)) return true;
    if (Array.isArray(combineCfg.targetSecIds) && combineCfg.targetSecIds.includes(part.secId)) {
      return true;
    }
  }

  if (item.isCombineStep || stepPartsLen === 0) {
    if (FLOOR_BASE_STEP_SET.has(item.step)) {
      return FLOOR_BASE_STEP_SET.has(part.step);
    }
    return part.secId === item.secId;
  }

  return false;
}

export function advanceSphericalCameraStep(
  curPos,
  curTarget,
  goalPos,
  goalTarget,
  startPos,
  orbitSign,
  dt,
  opts = {}
) {
  const speed = opts.speed ?? 9.5;
  const minDistance = opts.minDistance ?? 0.38;
  const maxDistance = opts.maxDistance ?? 42;
  const minPolarAngle = opts.minPolarAngle ?? 0.10;
  const maxPolarAngle = opts.maxPolarAngle ?? Math.PI * 0.86;

  const alpha = 1 - Math.exp(-speed * Math.max(0.001, dt));
  const curSph = new THREE.Spherical().setFromVector3(curPos.clone().sub(curTarget));
  const goalSph = new THREE.Spherical().setFromVector3(goalPos.clone().sub(goalTarget));

  let dTheta = goalSph.theta - curSph.theta;
  while (dTheta > Math.PI) dTheta -= Math.PI * 2;
  while (dTheta < -Math.PI) dTheta += Math.PI * 2;
  if (Math.abs(Math.abs(dTheta) - Math.PI) < 1e-3) {
    dTheta = (orbitSign || 1) * Math.PI;
  }

  const nextTarget = curTarget.clone().lerp(goalTarget, alpha);
  const nextRadius = THREE.MathUtils.clamp(
    THREE.MathUtils.lerp(curSph.radius, goalSph.radius, alpha),
    minDistance,
    maxDistance
  );
  const nextPhi = THREE.MathUtils.clamp(
    THREE.MathUtils.lerp(curSph.phi, goalSph.phi, alpha),
    minPolarAngle,
    maxPolarAngle
  );
  const nextSph = new THREE.Spherical(nextRadius, nextPhi, curSph.theta + dTheta * alpha);
  nextSph.makeSafe();

  const nextPos = nextTarget.clone().add(new THREE.Vector3().setFromSpherical(nextSph));

  // Torso horizontal spine radial clearance floor so Front (+Z) <-> Back (-Z) orbits never clip RX-93 chest
  const minEndXZ = Math.min(
    Math.hypot(startPos.x, startPos.z),
    Math.hypot(goalPos.x, goalPos.z)
  );
  const safeTorsoXZ = Math.min(2.55, minEndXZ * 0.92);
  if (nextPos.y > 0.15 && nextPos.y < 11.0) {
    const curXZ = Math.hypot(nextPos.x, nextPos.z);
    if (curXZ < safeTorsoXZ) {
      if (curXZ > 1e-5) {
        nextPos.x *= safeTorsoXZ / curXZ;
        nextPos.z *= safeTorsoXZ / curXZ;
      } else {
        nextPos.x = safeTorsoXZ;
      }
    }
  }

  const settled =
    nextTarget.distanceTo(goalTarget) < 0.012 &&
    nextPos.distanceTo(goalPos) < 0.020;

  if (settled) {
    return {
      pos: goalPos.clone(),
      target: goalTarget.clone(),
      settled: true
    };
  }
  return {
    pos: nextPos,
    target: nextTarget,
    settled: false
  };
}

// ============================================================================
// DETERMINISTIC MOBILE TOUCH DOUBLE-TAP GESTURE TRACKER (F12)
// ============================================================================
export function createTouchDoubleTapTracker(onDoubleTap, opts = {}) {
  if (typeof onDoubleTap !== 'function') {
    throw new TypeError('createTouchDoubleTapTracker requires an onDoubleTap callback');
  }
  const maxTapTravelPx = opts.maxTapTravelPx ?? 10;
  const maxTapDurationMs = opts.maxTapDurationMs ?? 260;
  const doubleTapWindowMs = opts.doubleTapWindowMs ?? 340;
  const maxInterTapDistPx = opts.maxInterTapDistPx ?? 32;
  const stalePointerTimeoutMs = opts.stalePointerTimeoutMs ?? 2500;
  const getNow = typeof opts.now === 'function' ? opts.now : () => performance.now();

  const activePointers = new Set();
  let gestureDisqualified = false;
  let downX = 0;
  let downY = 0;
  let downTs = 0;
  let downEvTs = 0;
  let lastDownAnyTs = 0;

  let touchFallbackActive = false;
  let touchFallbackDisqualified = false;

  let lastTapTs = 0;
  let lastTapEvTs = 0;
  let lastTapX = 0;
  let lastTapY = 0;

  function isTouchOrPen(e) {
    return Boolean(e && (e.pointerType === 'touch' || e.pointerType === 'pen'));
  }

  function extractEventTs(e, nowTs) {
    const ts = e && typeof e.timeStamp === 'number' ? e.timeStamp : NaN;
    if (Number.isFinite(ts) && ts > 0 && ts <= nowTs + 50) {
      return ts;
    }
    return 0;
  }

  function clearLastTap() {
    lastTapTs = 0;
    lastTapEvTs = 0;
    lastTapX = 0;
    lastTapY = 0;
  }

  function commitValidSingleTap(clientX, clientY, nowTs, evTs = 0) {
    if (lastTapTs > 0) {
      let interTapMs = nowTs - lastTapTs;
      if (evTs > 0) {
        if (evTs >= lastTapTs) {
          interTapMs = Math.min(interTapMs, evTs - lastTapTs);
        } else if (lastTapEvTs > 0 && evTs >= lastTapEvTs) {
          interTapMs = Math.min(interTapMs, evTs - lastTapEvTs);
        }
      }
      if (
        interTapMs >= 0 &&
        interTapMs < doubleTapWindowMs &&
        Math.hypot(clientX - lastTapX, clientY - lastTapY) < maxInterTapDistPx
      ) {
        clearLastTap();
        onDoubleTap(clientX, clientY);
        return true;
      }
    }
    lastTapTs = nowTs;
    lastTapEvTs = evTs;
    lastTapX = clientX;
    lastTapY = clientY;
    return false;
  }

  function handlePointerDown(e) {
    if (!isTouchOrPen(e)) return;
    const nowTs = getNow();
    if (activePointers.size > 0 && nowTs - lastDownAnyTs > stalePointerTimeoutMs) {
      activePointers.clear();
      gestureDisqualified = false;
    }
    lastDownAnyTs = nowTs;

    const pid = e.pointerId ?? 0;
    activePointers.add(pid);

    if (activePointers.size > 1 || e.isPrimary === false) {
      gestureDisqualified = true;
      clearLastTap();
      return;
    }

    gestureDisqualified = false;
    downX = Number(e.clientX) || 0;
    downY = Number(e.clientY) || 0;
    downTs = nowTs;
    downEvTs = extractEventTs(e, nowTs);
  }

  function handlePointerMove(e) {
    if (!isTouchOrPen(e)) return;
    const pid = e.pointerId ?? 0;
    if (!activePointers.has(pid)) return;
    const cx = Number(e.clientX) || 0;
    const cy = Number(e.clientY) || 0;
    if (activePointers.size > 1 || Math.hypot(cx - downX, cy - downY) > maxTapTravelPx) {
      gestureDisqualified = true;
      clearLastTap();
    }
  }

  function handlePointerCancel(e) {
    if (!isTouchOrPen(e)) return;
    const pid = e.pointerId ?? 0;
    activePointers.delete(pid);
    gestureDisqualified = activePointers.size > 0;
    clearLastTap();
  }

  function handlePointerUp(e) {
    if (!isTouchOrPen(e)) return false;
    const pid = e.pointerId ?? 0;
    const wasActive = activePointers.delete(pid);
    if (!wasActive || gestureDisqualified || activePointers.size > 0 || e.isPrimary === false) {
      clearLastTap();
      if (activePointers.size === 0) {
        gestureDisqualified = false;
      }
      return false;
    }

    const nowTs = getNow();
    const upEvTs = extractEventTs(e, nowTs);
    const cx = Number(e.clientX) || 0;
    const cy = Number(e.clientY) || 0;
    const travel = Math.hypot(cx - downX, cy - downY);
    const duration = (upEvTs > 0 && downEvTs > 0 && upEvTs >= downEvTs)
      ? (upEvTs - downEvTs)
      : (nowTs - downTs);

    if (travel > maxTapTravelPx || duration > maxTapDurationMs || duration < 0) {
      clearLastTap();
      return false;
    }

    return commitValidSingleTap(cx, cy, nowTs, upEvTs);
  }

  function handleTouchStart(e) {
    const touches = e && e.touches;
    if (!touches || touches.length === 0) return;
    if (touches.length > 1) {
      touchFallbackDisqualified = true;
      clearLastTap();
      return;
    }
    const t = touches[0];
    const nowTs = getNow();
    touchFallbackActive = true;
    touchFallbackDisqualified = false;
    downX = Number(t.clientX) || 0;
    downY = Number(t.clientY) || 0;
    downTs = nowTs;
    downEvTs = extractEventTs(e, nowTs);
  }

  function handleTouchMove(e) {
    if (!touchFallbackActive) return;
    const touches = e && e.touches;
    if (!touches || touches.length !== 1) {
      touchFallbackDisqualified = true;
      clearLastTap();
      return;
    }
    const t = touches[0];
    const cx = Number(t.clientX) || 0;
    const cy = Number(t.clientY) || 0;
    if (Math.hypot(cx - downX, cy - downY) > maxTapTravelPx) {
      touchFallbackDisqualified = true;
      clearLastTap();
    }
  }

  function handleTouchCancel() {
    touchFallbackActive = false;
    touchFallbackDisqualified = false;
    clearLastTap();
  }

  function handleTouchEnd(e) {
    const remaining = e && e.touches ? e.touches.length : 0;
    const changed = e && e.changedTouches;
    if (!touchFallbackActive || touchFallbackDisqualified || remaining > 0 || !changed || changed.length !== 1) {
      clearLastTap();
      if (remaining === 0) {
        touchFallbackActive = false;
        touchFallbackDisqualified = false;
      }
      return false;
    }

    touchFallbackActive = false;
    const t = changed[0];
    const nowTs = getNow();
    const upEvTs = extractEventTs(e, nowTs);
    const cx = Number(t.clientX) || 0;
    const cy = Number(t.clientY) || 0;
    const travel = Math.hypot(cx - downX, cy - downY);
    const duration = (upEvTs > 0 && downEvTs > 0 && upEvTs >= downEvTs)
      ? (upEvTs - downEvTs)
      : (nowTs - downTs);

    if (travel > maxTapTravelPx || duration > maxTapDurationMs || duration < 0) {
      clearLastTap();
      return false;
    }

    return commitValidSingleTap(cx, cy, nowTs, upEvTs);
  }

  function reset() {
    activePointers.clear();
    gestureDisqualified = false;
    touchFallbackActive = false;
    touchFallbackDisqualified = false;
    downEvTs = 0;
    clearLastTap();
  }

  function attach(targetEl, winObj = typeof window !== 'undefined' ? window : undefined) {
    if (!targetEl || typeof targetEl.addEventListener !== 'function') {
      return { mode: 'none', detach() {} };
    }
    const usePointerEvents = Boolean(winObj && 'PointerEvent' in winObj);
    const passiveOpts = { passive: true };

    if (usePointerEvents) {
      targetEl.addEventListener('pointerdown', handlePointerDown, passiveOpts);
      targetEl.addEventListener('pointermove', handlePointerMove, passiveOpts);
      targetEl.addEventListener('pointerup', handlePointerUp, passiveOpts);
      targetEl.addEventListener('pointercancel', handlePointerCancel, passiveOpts);

      const handleGlobalPointerCleanup = (e) => {
        if (!isTouchOrPen(e)) return;
        const pid = e.pointerId ?? 0;
        if (activePointers.has(pid)) {
          handlePointerCancel(e);
        }
      };
      const hasGlobalWin = Boolean(winObj && winObj !== targetEl && typeof winObj.addEventListener === 'function');
      if (hasGlobalWin) {
        winObj.addEventListener('pointerup', handleGlobalPointerCleanup, passiveOpts);
        winObj.addEventListener('pointercancel', handleGlobalPointerCleanup, passiveOpts);
      }

      return {
        mode: 'pointer',
        detach() {
          targetEl.removeEventListener('pointerdown', handlePointerDown, passiveOpts);
          targetEl.removeEventListener('pointermove', handlePointerMove, passiveOpts);
          targetEl.removeEventListener('pointerup', handlePointerUp, passiveOpts);
          targetEl.removeEventListener('pointercancel', handlePointerCancel, passiveOpts);
          if (hasGlobalWin && typeof winObj.removeEventListener === 'function') {
            winObj.removeEventListener('pointerup', handleGlobalPointerCleanup, passiveOpts);
            winObj.removeEventListener('pointercancel', handleGlobalPointerCleanup, passiveOpts);
          }
          reset();
        }
      };
    }

    targetEl.addEventListener('touchstart', handleTouchStart, passiveOpts);
    targetEl.addEventListener('touchmove', handleTouchMove, passiveOpts);
    targetEl.addEventListener('touchend', handleTouchEnd, passiveOpts);
    targetEl.addEventListener('touchcancel', handleTouchCancel, passiveOpts);
    return {
      mode: 'touch',
      detach() {
        targetEl.removeEventListener('touchstart', handleTouchStart, passiveOpts);
        targetEl.removeEventListener('touchmove', handleTouchMove, passiveOpts);
        targetEl.removeEventListener('touchend', handleTouchEnd, passiveOpts);
        targetEl.removeEventListener('touchcancel', handleTouchCancel, passiveOpts);
        reset();
      }
    };
  }

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleTouchCancel,
    reset,
    attach,
    getState() {
      return {
        activePointerCount: activePointers.size,
        gestureDisqualified,
        lastTapTs,
        lastTapX,
        lastTapY
      };
    }
  };
}

// ============================================================================
// ANAHEIM WORKSHOP LIVE VIETNAMESE EXPLANATION TELEMETRY DICTIONARY (F11)
// ============================================================================
const GK_SWATCHES = [
  { hex: '#E7ECF3', label: 'Trắng Ngọc' },
  { hex: '#CDD6E3', label: 'Xám Lạnh' },
  { hex: '#1E232C', label: 'Đen Than' },
  { hex: '#EB7A1C', label: 'Cam Vàng' },
  { hex: '#3A4250', label: 'Gunmetal' },
  { hex: '#E2E8F0', label: 'Chrome' },
  { hex: '#10B981', label: 'Psycho' }
];
const CAD_SWATCHES = [
  { hex: '#D6DCE5', label: 'Primer Sáng' },
  { hex: '#94A0B2', label: 'Primer Trung' },
  { hex: '#4C5564', label: 'Khung Đậm' },
  { hex: '#CBD5E1', label: 'Kính Mờ' }
];

export function resolveWorkshopExplanation(topic, stateLike = {}) {
  const stepCode = stateLike.currentStep || '1-1';
  const isCombine = Boolean(stateLike.isCombineStep);
  const zoneObj = POST_ASSEMBLY_DECAL_ZONES.find((z) => z.id === stateLike.activeDecalZone) || POST_ASSEMBLY_DECAL_ZONES[0];

  switch (topic) {
    case 'stage_cinema':
      return {
        code: 'STAGE • 02',
        title: 'Xưởng Phim 3D & Xuất Video (.webm)',
        swatches: [],
        desc: `Trình diễn tự động toàn bộ 96 bước lắp từ cắt vỉ Runner 3D (Giá treo Side-Rack: ${stateLike.cinemaShowRunnerCuts !== false ? 'Đang BẬT' : 'Đang TẮT'}) tới đóng khớp hoàn chỉnh, cho phép xoay/zoom tự do và ghi file .webm 30fps.`
      };
    case 'stage_fullkit':
      return {
        code: 'STAGE • 03',
        title: 'Xem Trước Mô Hình Hoàn Chỉnh (329 Cụm Part)',
        swatches: [],
        desc: `Hiển thị trọn bộ RX-93 ν Gundam Full-Loadout + 12 Double Fin Funnel + Vũ khí & Action Base để kiểm tra tổng thể phối màu/decal mà KHÔNG làm mất vị trí Bước ${stepCode} bạn đang lắp dở.`
      };
    case 'stage_decal_pass':
      return {
        code: `STAGE • 04 • ${zoneObj.id}`,
        title: `Xưởng Dán Decal 1 Lượt — ${zoneObj.id}: ${zoneObj.title}`,
        swatches: [],
        desc: `Bay camera cận cảnh vào trạm ${zoneObj.id} (mã tem: ${Array.isArray(zoneObj.decalNumbers) ? zoneObj.decalNumbers.join(', ') : zoneObj.decalNumbers}) sau khi lắp thô xong, nhấp nháy vị trí dán trên 3D đồng bộ 1-1 với Phụ lục #97 bên Sách 2D.`
      };
    case 'color_verified':
      return {
        code: 'SURFACE • GK-7',
        title: 'Màu Nhựa & Sơn GK Chuẩn (7 Tông Fortune Meow)',
        swatches: GK_SWATCHES,
        desc: 'Hiển thị đúng 7 tông vật liệu thật của bản độ Farmer\'s Creation GK: giáp Trắng Ngọc Trai tách mảng Xám Lạnh, giáp ngực Đen Than mờ, điểm nhấn Cam Ánh Kim, khung Gunmetal, piston Chrome và lõi mắt/Psycho-Frame phát sáng.'
      };
    case 'color_gray_cad':
      return {
        code: 'SURFACE • CAD-4',
        title: 'Xám Sơn Lót Primer CAD (Mr. Surfacer 1000)',
        swatches: CAD_SWATCHES,
        desc: 'Phủ lớp xám sơn lót kỹ thuật 4 sắc độ giống mẫu thử Resin GK chưa sơn và tăng độ tương phản đường gân vát cạnh 48°. Giúp mắt soi cực rõ mặt phẳng vát, rãnh chìm kẻ line và chốt nối vốn dễ bị giáp xanh đen tối màu che khuất.'
      };
    case 'decal_step':
      return {
        code: 'DECAL • INLINE',
        title: 'Chế Độ Decal: Dán Ngay Theo Từng Bước (44 Tem)',
        swatches: [],
        desc: 'Hiển thị đầy đủ toàn bộ 44 mảng tem nước Amuro / Lond Bell / số hiệu 01–12 và chỉ dẫn dán decal ngay tại từng bước lắp tương ứng trên cả mô hình 3D lẫn bản vẽ Sách 2D.'
      };
    case 'decal_none':
      return {
        code: 'DECAL • CLEAN',
        title: 'Chế Độ Decal: Nhựa Sạch Không Dán (Clean Build)',
        swatches: [],
        desc: 'Ẩn hoàn toàn 44 mảng decal trên mô hình 3D, video .webm và bản vẽ Sách 2D. Dành cho người chơi thích vẻ đẹp cơ khí thuần khiết của mảng giáp phân lớp GK hoặc đang ướm thử khớp trước khi sơn.'
      };
    case 'decal_batch_end':
      return {
        code: 'DECAL • POST-10',
        title: 'Chế Độ Decal: Lắp Thô Xong Rồi Dán 1 Lượt Cuối',
        swatches: [],
        desc: 'Quy trình chuẩn thợ Gunpla: ẩn 42 mảng tem nước vỏ ngoài suốt 96 bước lắp để mồ hôi tay không làm rách tem (riêng Bước 1-1 vẫn giữ cảnh báo dán ngay mắt chìm #181 trước khi đóng mũ đầu), sau đó mở 10 Trạm Dán Decal 1 Lượt ở cuối!'
      };
    case 'xray_off':
      return {
        code: 'X-RAY • OFF',
        title: 'Chế Độ Vỏ Giáp: Đóng Đủ Giáp Ngoài (100% Opaque)',
        swatches: [],
        desc: 'Hiển thị đầy đủ lớp vỏ giáp trắng/đen đặc nguyên bản bên ngoài khung xương cơ khí để kiểm tra khe hở tách giáp và bố cục mảng màu hoàn thiện.'
      };
    case 'xray_ghost':
      return {
        code: 'X-RAY • GHOST',
        title: 'X-Ray Bán Trong Suốt (Ghost Armor 16% Opacity)',
        swatches: [],
        desc: 'Làm mờ lớp vỏ giáp trắng & xanh đen xuống độ trong suốt 16% như kính mờ để soi xuyên thấu khung xương Gunmetal chịu lực, khớp trượt và piston bạc Chrome bên trong mà vẫn giữ rõ phom dáng giáp ngoài.'
      };
    case 'xray_frame_only':
      return {
        code: 'X-RAY • FRAME',
        title: 'X-Ray Lộ Khung Xương Cơ Khí (Tháo Hẳn Giáp Ngoài)',
        swatches: [],
        desc: 'Tạm tháo ẩn hoàn toàn 382 chi tiết vỏ giáp ngoài, chỉ giữ lại 359 chi tiết bộ khung xương Gunmetal, trục khớp, piston Chrome, chi tiết cam vàng và lõi quang học để kiểm tra kết cấu cơ khí chịu lực bên trong.'
      };
    case 'scope_sub':
      return {
        code: 'SCOPE • SUB',
        title: 'Phạm Vi Bàn Thợ: Chỉ Hiện Cụm Mục Đang Lắp',
        swatches: [],
        desc: 'Đặt riêng cụm bộ phận đang ráp (Đầu, Ngực, Tay, Chân, Vũ khí...) ngay giữa bàn cắt không bị các bộ phận khác che khuất — dễ xoay 360° kiểm tra hướng cắm chốt nhất.'
      };
    case 'scope_body':
      return {
        code: 'SCOPE • BODY',
        title: 'Phạm Vi Bàn Thợ: Ghép Dần Lên Toàn Thân Robot',
        swatches: [],
        desc: 'Hiển thị toàn bộ các cụm cơ thể đã hoàn thành từ đầu lộ trình tới bước hiện tại để thấy rõ chi tiết đang lắp nằm ở vị trí nào trên tổng thể RX-93 ν Gundam.'
      };
    case 'isolate_on':
      return {
        code: 'FOCUS • ISOLATE',
        title: `Cô Lập Bước ${stepCode}: Chỉ Soi Chi Tiết / Cụm Tham Gia`,
        swatches: [],
        desc: isCombine
          ? `Bước Hợp Thể ${stepCode}: giữ hiển thị trực quan các cụm bộ phận đang trượt đóng khớp với nhau để quan sát điểm ngàm liên kết không bị khuất.`
          : `Tạm ẩn các bước trước và thu cận cảnh tâm camera vào đúng các mảnh nhựa mới cắt ở Bước ${stepCode}.`
      };
    case 'isolate_off':
      return {
        code: 'FOCUS • ACCUM',
        title: 'Tắt Cô Lập: Hiển Thị Đầy Đủ Cụm Tích Lũy',
        swatches: [],
        desc: 'Hiển thị trở lại toàn bộ các mảnh đã ráp ở những bước trước để quan sát mối liên kết liền mạch của cả cụm bộ phận.'
      };
    case 'labels_on':
      return {
        code: 'HUD • LABELS ON',
        title: 'Nhãn Mã Part CAD: Đang Hiện Đường Gióng Mũi Tên',
        swatches: [],
        desc: 'Hiển thị nhãn mã vỉ + số thứ tự lắp (① ② ③) dọc hai lề màn hình nối mũi tên chỉ đúng từng chi tiết. Bấm vào nhãn hoặc nhấp đúp lên part 3D để khóa tâm xoay vào chi tiết đó.'
      };
    case 'labels_off':
      return {
        code: 'HUD • LABELS OFF',
        title: 'Nhãn Mã Part CAD: Đã Ẩn Để Soi Khối Sạch',
        swatches: [],
        desc: 'Tạm ẩn toàn bộ nhãn chữ và đường gióng hai bên lề để quan sát trọn vẹn hình khối điêu khắc 3D không vướng chữ.'
      };
    case 'funnel_on':
      return {
        code: 'PSYCHO • 12-WING',
        title: 'Triển Khai Chiến Đấu: Phóng Đủ 12 Cánh Fin Funnel!',
        swatches: [],
        desc: 'Tách toàn bộ 12 thanh Double Fin Funnel (6 cánh Trái + 6 cánh Phải) bay lơ lửng thành vòng hào quang chiến đấu đối xứng quanh vai RX-93 và gập mở khớp chữ C phóng tia Beam.'
      };
    case 'funnel_off':
      return {
        code: 'PSYCHO • STOWED',
        title: 'Thu Cánh Trưng Bày: Khóa Đôi Cánh 6+6 Trên Backpack',
        swatches: [],
        desc: 'Thu hồi toàn bộ 12 thanh Fin Funnel về tư thế xếp cánh thiên thần 6+6 gắn cố định trên ngàm Backpack sau lưng đúng chuẩn trưng bày Action Base.'
      };
    case 'runner_cuts_on':
      return {
        code: 'CINEMA • CUT ON',
        title: 'Cảnh Cắt Vỉ Runner Trong Phim Full: ĐANG BẬT',
        swatches: [],
        desc: 'Trong Phim Full 96 Bước và file .webm xuất ra, mỗi bước có cắt part đều dựng Giá Treo Vỉ Side-Rack bên hông kèm vòng kìm cắt cam trước khi bay vào đóng khớp (0 đâm xuyên thân, 0 rò rỉ bộ nhớ GPU).'
      };
    case 'runner_cuts_off':
      return {
        code: 'CINEMA • CUT OFF',
        title: 'Cảnh Cắt Vỉ Runner Trong Phim Full: ĐANG TẮT',
        swatches: [],
        desc: 'Bỏ qua pha hiện vỉ nhựa trong Phim Full 96 Bước để lướt timelapse thuần đóng khớp nhanh gọn.'
      };
    case 'raycast_focus':
      return {
        code: 'CAM • PART LOCK',
        title: `Đã Khóa Tâm Xoay Vào Chi Tiết ${stateLike.focusedPartLabel || stepCode}`,
        swatches: [],
        desc: 'Tâm OrbitControls đã bám chính xác vào hộp bao 3D của chi tiết vừa nhấp đúp — kéo để xoay tròn quanh đúng chi tiết này hoặc cuộn/chụm 2 ngón để soi sát bề mặt.'
      };
    case 'stage_assemble':
    default:
      return {
        code: 'STAGE • 01',
        title: `Xưởng Lắp Từng Bước (1 → 96 • Đang ở Bước ${stepCode})`,
        swatches: [],
        desc: 'Hiển thị giá vỉ Runner 3D kèm vòng kìm cắt cam và mũi tên dẫn hướng lắp khớp cho đúng bước đang chọn. Tâm xoay camera tự bám vào cụm part đang ráp, cuộn chuột/chụm ngón zoom thẳng vào vị trí trỏ.'
      };
  }
}

// ============================================================================
// CANONICAL 37-PAGE ORIGINAL MANUAL FLATBED-SCAN MANIFEST
// ============================================================================
const ORIG_PAGES_MANIFEST = [
  { num: 1,  key: 'cover',                 group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',           title: 'Bìa Kit Màu — Farmer\'s Creation 1/100 RX-93 Double Fin Funnel', firstStep: '12-3', isCover: true },
  { num: 2,  key: 'runners_a',             group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',           title: 'Sơ Đồ Khung Nhựa Runner (Trang 1: A1 – A9)',                     firstStep: '1-1' },
  { num: 3,  key: 'runners_b',             group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',           title: 'Sơ Đồ Khung Nhựa Runner (Trang 2: B1 – C6)',                     firstStep: '2-1' },
  { num: 4,  key: 'runners_c',             group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',           title: 'Sơ Đồ Khung Nhựa Runner (Trang 3: D1 – G6)',                     firstStep: '5-1' },
  { num: 5,  key: 'runners_d',             group: 'runners', groupLabel: 'Bìa & Sơ Đồ Runner',           title: 'Sơ Đồ Runner G3–G6, Đế Base, Photo-Etch A47 & Tờ Decal 1–181',   firstStep: '11-1' },
  { num: 6,  key: 'sec1',                  group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 1: Đầu RX-93 ν Gundam (Bước 1-1 → 1-3)',                     firstStep: '1-1' },
  { num: 7,  key: 'sec2_01_03',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 2: Ngực & Buồng Lái (Bước 2-1 → 2-3)',                       firstStep: '2-1' },
  { num: 8,  key: 'sec2_04_08',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 2: Giáp Ngực & Khớp Vai (Bước 2-4 → 2-8)',                   firstStep: '2-4' },
  { num: 9,  key: 'sec2_09_10_sec3_02',    group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 2–3: Hoàn Thiện Thân Trên & Khởi Đầu Tay (2-9 → 3-2)',       firstStep: '2-9' },
  { num: 10, key: 'sec3_03_07',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 3: Khung Cánh Tay & Khuỷu Tay (Bước 3-3 → 3-7)',             firstStep: '3-3' },
  { num: 11, key: 'sec3_08_11',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 3: Cẳng Tay, Bao Beam Saber & Bàn Tay (Bước 3-8 → 3-11)',    firstStep: '3-8' },
  { num: 12, key: 'sec3_12_15',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 3: Cụm Giáp Vai Nhiều Lớp GK (Bước 3-12 → 3-15)',            firstStep: '3-12' },
  { num: 13, key: 'sec3_16_sec4_01',       group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 3–4: Hợp Thể Thân Trên (3-16) & Trục Háng (4-1)',            firstStep: '3-16' },
  { num: 14, key: 'sec4_02_04',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 4: Khung Xương Chậu & Lõi Eo (Bước 4-2 → 4-4)',              firstStep: '4-2' },
  { num: 15, key: 'sec4_05_08',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 4: Giáp Váy Trước & Sau (Bước 4-5 → 4-8)',                   firstStep: '4-5' },
  { num: 16, key: 'sec4_09_10_sec5_01_02', group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 4–5: Treo Giáp Váy (4-9, 4-10) & Khung Đùi (5-1, 5-2)',      firstStep: '4-9' },
  { num: 17, key: 'sec5_03_05',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 5: Giáp Đùi & Khớp Gối Đôi (Bước 5-3 → 5-5)',                firstStep: '5-3' },
  { num: 18, key: 'sec5_06_08',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 5: Xương Ống Chân & Piston Thủy Lực (Bước 5-6 → 5-8)',       firstStep: '5-6' },
  { num: 19, key: 'sec5_09_12',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 5: Cánh Phản Lực Bắp Chân & Bàn Chân (Bước 5-9 → 5-12)',     firstStep: '5-9' },
  { num: 20, key: 'sec5_13_14',            group: 'body',    groupLabel: 'Mục 1–5: Cơ Thể Mobile Suit',  title: 'Mục 5: Khớp Cổ Chân (5-13) & Hợp Thể Mobile Suit (5-14)',        firstStep: '5-13' },
  { num: 21, key: 'sec6_01_05',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 6: Khung Lõi Backpack (Bước 6-1 → 6-5)',                     firstStep: '6-1' },
  { num: 22, key: 'sec6_06_09',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 6: Vỏ Giáp & Ngàm Treo Funnel (Bước 6-6 → 6-9)',             firstStep: '6-6' },
  { num: 23, key: 'sec6_10_12',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 6: 4 Loa Vernier & Lắp Backpack (Bước 6-10 → 6-12)',         firstStep: '6-10' },
  { num: 24, key: 'sec7_01_02',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 7: Nòng & Thân New Hyper Bazooka (Bước 7-1 → 7-2)',          firstStep: '7-1' },
  { num: 25, key: 'sec7_03_05',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 7: Tay Cầm & Ốp Giáp Bazooka (Bước 7-3 → 7-5)',              firstStep: '7-3' },
  { num: 26, key: 'sec7_06_08',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 7: Băng Đạn & Gắn Bazooka Lên Lưng (Bước 7-6 → 7-8)',        firstStep: '7-6' },
  { num: 27, key: 'sec8_01_03',            group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 8: Lõi Súng Trường Beam Rifle (Bước 8-1 → 8-3)',             firstStep: '8-1' },
  { num: 28, key: 'sec8_04_06_sec9',       group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 8–9: Hoàn Thiện Beam Rifle (8-4..8-6) & Beam Saber (9-1)',   firstStep: '8-4' },
  { num: 29, key: 'sec10_01_03',           group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 10: Khung Lõi Khiên GK Ver.CMM (Bước 10-1 → 10-3)',          firstStep: '10-1' },
  { num: 30, key: 'sec10_04_07',           group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 10: 4 Tên Lửa, Pháo Beam & Gắn Khiên (Bước 10-4 → 10-7)',    firstStep: '10-4' },
  { num: 31, key: 'sec11_01_03',           group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 11: Lõi Cánh 12 Double Fin Funnel (Bước 11-1 → 11-3)',       firstStep: '11-1' },
  { num: 32, key: 'sec11_04_06',           group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 11: Giáp Cánh & Khớp Gập Chữ C Cam (Bước 11-4 → 11-6)',      firstStep: '11-4' },
  { num: 33, key: 'sec11_07',              group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 11: Khóa Khớp & Liên Kết Cụm 6+6 Funnel (Bước 11-7)',        firstStep: '11-7' },
  { num: 34, key: 'sec12_01',              group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 12: Đế Trưng Bày Bát Giác Action Base (Bước 12-1)',          firstStep: '12-1' },
  { num: 35, key: 'sec12_02',              group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 12: Ngàm Chốt Đế & Trang Bị Vũ Khí (Bước 12-2)',             firstStep: '12-2' },
  { num: 36, key: 'sec12_03',              group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 12: Xếp Cánh 6+6 Double Fin Funnel (Bước 12-3)',             firstStep: '12-3' },
  { num: 37, key: 'sec12_03b',             group: 'weapons', groupLabel: 'Mục 6–12: Backpack & Vũ Khí',  title: 'Mục 12: Gắn Thanh Đỡ Trong Suốt & Trưng Bày Full-Loadout',       firstStep: '12-3' }
];

// Pure part-code search helper across all 96 build steps (e.g. "B12", "B1-12", "A1(7)", "G1-26")
export function searchPartsAcrossSteps(rawQuery, wfSteps = STEP_WF.steps || [], runnersMap = VERIFIED_RUNNERS) {
  const trimmed = String(rawQuery || '').trim().toUpperCase();
  if (!trimmed) {
    return { isPartQuery: false, matchedParts: [], matchedRunners: new Set() };
  }

  // If user typed an exact runner/accessory code without a part separator (e.g. "A1", "B3", "G6", "PE_A47", "BASE", "DECAL"),
  // keep pure runner filtering without spamming part-match rows.
  if (VALID_PLASTIC_RUNNER_SET.has(trimmed) || VALID_EXTRA_SET.has(trimmed)) {
    return { isPartQuery: false, matchedParts: [], matchedRunners: new Set() };
  }

  // Parse explicit separated form: "B1-12", "B1 12", "B1(12)", "B1:12", "A1_7"
  const sepMatch = trimmed.match(/^([A-G]\d?)\s*[-:(/\s_]+\s*(\d+[A-Z]?)\)?$/);
  // Parse compact form: "B12", "A17", "G126", "F314"
  const compactNorm = trimmed.replace(/[^A-Z0-9]/g, '');
  const letterNumMatch = compactNorm.match(/^([A-G])(\d+[A-Z]?)$/);

  const isPartQuery = Boolean(sepMatch || (letterNumMatch && compactNorm.length >= 2));
  if (!isPartQuery) {
    return { isPartQuery: false, matchedParts: [], matchedRunners: new Set() };
  }

  const resultsByKey = new Map();
  const matchedRunners = new Set();

  for (const ws of wfSteps) {
    const breakdown = Array.isArray(ws.runnersBreakdown) ? ws.runnersBreakdown : [];
    for (const rb of breakdown) {
      const rCode = String(rb.runner || '').toUpperCase();
      const parts = Array.isArray(rb.parts) ? rb.parts : [];
      for (const p of parts) {
        const pNum = String(p.num ?? '').toUpperCase();
        if (!pNum) continue;
        let priority = 0;

        if (sepMatch) {
          const [, qRunner, qNum] = sepMatch;
          if (rCode === qRunner && pNum === qNum) {
            priority = 1;
          } else if (qRunner.length === 1 && rCode.startsWith(qRunner) && pNum === qNum) {
            priority = 2;
          }
        } else {
          // Exact concatenated match: e.g. "B12" -> B1 + 2, "A17" -> A1 + 7, "G126" -> G1 + 26
          if (`${rCode}${pNum}` === compactNorm) {
            priority = 1;
          } else if (letterNumMatch) {
            // Letter + part number match: e.g. "B12" -> any B* runner with part 12 ("B1-12", "B2-12", ...)
            const [, qLetter, qNum] = letterNumMatch;
            if (rCode.startsWith(qLetter) && pNum === qNum) {
              priority = 2;
            }
          }
        }

        if (!priority) continue;

        const key = `${rCode}-${pNum}`;
        matchedRunners.add(rCode);
        if (!resultsByKey.has(key)) {
          const rMeta = runnersMap[rCode] || {};
          resultsByKey.set(key, {
            key,
            runner: rCode,
            num: pNum,
            priority,
            runnerName: rb.runnerName || rMeta.name || '',
            color: rb.color || rMeta.color || '#cbd5e1',
            totalQty: 0,
            steps: []
          });
        }
        const entry = resultsByKey.get(key);
        entry.priority = Math.min(entry.priority, priority);
        const qty = Number(p.qty) || 1;
        entry.totalQty += qty;
        const existingStep = entry.steps.find((s) => s.step === ws.step);
        if (existingStep) {
          existingStep.qty += qty;
        } else {
          entry.steps.push({
            step: ws.step,
            seq: ws.seq,
            title: ws.title,
            qty
          });
        }
      }
    }
  }

  const matchedParts = Array.from(resultsByKey.values()).sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.runner !== b.runner) return a.runner.localeCompare(b.runner);
    return (Number.parseInt(a.num, 10) || 0) - (Number.parseInt(b.num, 10) || 0);
  });

  return { isPartQuery: matchedParts.length > 0, matchedParts, matchedRunners };
}

// ============================================================================
// BROWSER RUNTIME BOOTSTRAP
// ============================================================================
function bootStudioApp() {
  const SPEED_PRESETS = [0.6, 1.0, 1.7];
  const CINEMA_SPEEDS = [1.0, 2.0, 4.0, 8.0];
  const NIP_PHASE_END = 0.28;
  const INTRO_TIP_STORAGE_KEY = 'rx93_intro_tip_dismissed_v21';

  const state = {
    activeTab: 'studio',
    routeMode: 'smart',
    timeline: buildTimeline('smart'),
    currentIndex: 0,
    playing: true,
    progress: 0.0,
    speedIdx: 1,
    speed: 1.0,
    subAssemblyOnly: true,
    showLabels: true,
    decalMode: 'step',            // 'step' | 'none' | 'batch_end'
    activeDecalZone: 'DZ-01',     // 'DZ-01'..'DZ-10'
    stageMode: 'assemble',        // 'assemble' | 'cinema' | 'fullkit' | 'decal_pass'
    stageViewMode: 'assemble',    // kept 100% synchronized with stageMode
    colorMode: 'verified',        // 'verified' | 'gray_cad'
    xrayMode: 'off',              // 'off' | 'ghost' | 'frame_only'
    isolateStep: false,
    funnelAttack: false,
    autoOrbit: false,
    camAngle: 'hero',
    cinemaMode: null,             // null | 'full' | 'step'
    cinemaPaused: false,
    cinemaUserCam: false,
    cinemaSpeedIdx: 1,            // default 2.0x when runner cuts enabled
    cinemaSpeed: 2.0,
    cinemaShowRunnerCuts: true,   // default ON per F13
    cinemaHoldTimer: 0,
    cinemaShowcaseTimer: 0,
    _preCinemaSnapshot: null,
    recording: false,
    pingPartKey: null,
    pingUntil: 0,
    focusedPartLabel: '',
    explainTopic: 'stage_assemble',
    completedSteps: new Set(),
    inspectedRunners: new Set(),  // strictly A1..G6 unbox ticks (decoupled from retiredRunners)
    inspectedExtras: new Set(),   // BASE, PE_A47, DECAL
    decalZonesDone: new Set(),    // DZ-01..DZ-10
    notes: '',
    user: null,
    sessionDocId: null,
    runnerFilterPhase: 'all',
    runnerSearch: '',
    runnerModalView: 'crop',
    runnerModalCode: 'A1',
    sectionJump: 'all',
    origFilter: 'all',
    pdf2dBuilt: false,
    pdfOrigBuilt: false,
    active2DZoomStepId: null,
    quickRefOpen: false,
    quickRefMode: '2d',           // '2d' | 'scan'
    quickRefSplit: false,
    leftSidebarCollapsed: false,
    rightSidebarCollapsed: false
  };
  window.__STUDIO_STATE__ = state;

  let activeTimelineStepRank = new Map();
  function rebuildActiveTimelineRank() {
    activeTimelineStepRank = new Map();
    state.timeline.forEach((it, idx) => activeTimelineStepRank.set(it.step, idx));
  }
  rebuildActiveTimelineRank();

  function getActiveBuildStepId() {
    if (state._preCinemaSnapshot && VALID_96_STEP_SET.has(state._preCinemaSnapshot.stepId)) {
      return state._preCinemaSnapshot.stepId;
    }
    const item = state.timeline[state.currentIndex];
    return (item && VALID_96_STEP_SET.has(item.step)) ? item.step : '1-1';
  }

  // --------------------------------------------------------------------------
  // OFFLINE-FIRST LOCALSTORAGE HYDRATION & DEEP-LINK BOOT (F15 & F16)
  // --------------------------------------------------------------------------
  function hydrateLocalState() {
    let rawStr = null;
    try {
      rawStr = window.localStorage.getItem(STORAGE_KEY_V3);
    } catch {
      rawStr = null;
    }
    if (!rawStr) return;
    const clean = sanitizePersistedStudioState(rawStr);
    state.routeMode = clean.routeMode;
    state.timeline = buildTimeline(clean.routeMode);
    rebuildActiveTimelineRank();
    const foundIdx = state.timeline.findIndex((x) => x.step === clean.currentStep);
    state.currentIndex = foundIdx >= 0 ? foundIdx : 0;
    state.stageMode = clean.stageMode;
    state.stageViewMode = clean.stageMode;
    state.decalMode = clean.decalMode;
    state.activeDecalZone = clean.activeDecalZone;
    state.colorMode = clean.colorMode;
    state.xrayMode = clean.xrayMode;
    state.subAssemblyOnly = clean.subAssemblyOnly;
    state.isolateStep = clean.isolateStep;
    state.showLabels = clean.showLabels;
    state.cinemaShowRunnerCuts = clean.cinemaShowRunnerCuts;
    state.completedSteps = new Set(clean.completedSteps);
    state.inspectedRunners = new Set(clean.inspectedRunners);
    state.inspectedExtras = new Set(clean.inspectedExtras);
    state.decalZonesDone = new Set(clean.decalZonesDone);
    state.notes = clean.notes;
    if (state.stageMode === 'fullkit') state.explainTopic = 'stage_fullkit';
    else if (state.stageMode === 'decal_pass') state.explainTopic = 'stage_decal_pass';
  }

  function applyInitialUrlParams() {
    try {
      const searchParams = new URLSearchParams(window.location.search || '');
      const rawHash = String(window.location.hash || '').replace(/^#/, '');
      let hashParams = null;
      if (rawHash.includes('=')) {
        hashParams = new URLSearchParams(rawHash);
      } else if (VALID_96_STEP_SET.has(rawHash)) {
        const idx = state.timeline.findIndex((x) => x.step === rawHash);
        if (idx >= 0) state.currentIndex = idx;
      }
      const getParam = (k) => searchParams.get(k) || (hashParams ? hashParams.get(k) : null);

      const routeP = getParam('route');
      if (routeP === 'smart' || routeP === 'orig') {
        const curStep = getActiveBuildStepId();
        state.routeMode = routeP;
        state.timeline = buildTimeline(routeP);
        rebuildActiveTimelineRank();
        const rIdx = state.timeline.findIndex((x) => x.step === curStep);
        state.currentIndex = rIdx >= 0 ? rIdx : 0;
      }
      const stepP = getParam('step');
      if (stepP && VALID_96_STEP_SET.has(stepP)) {
        const sIdx = state.timeline.findIndex((x) => x.step === stepP);
        if (sIdx >= 0) state.currentIndex = sIdx;
      }
      const decalP = getParam('decal');
      if (decalP && ['step', 'none', 'batch_end'].includes(decalP)) {
        state.decalMode = decalP;
      }
      const colorP = getParam('color');
      if (colorP === 'verified' || colorP === 'gray_cad') {
        state.colorMode = colorP;
      }
      const xrayP = getParam('xray');
      if (xrayP && ['off', 'ghost', 'frame_only'].includes(xrayP)) {
        state.xrayMode = xrayP;
      }
      const zoneP = getParam('zone');
      if (zoneP && VALID_DECAL_ZONE_SET.has(zoneP)) {
        state.activeDecalZone = zoneP;
      }
      const tabP = getParam('tab');
      if (tabP) {
        const norm = normalizeTabTarget(tabP);
        if (norm) state.activeTab = norm;
      }
    } catch {
      // Ignore malformed deep-link URLs safely
    }
  }

  function persistLocalState() {
    const persistedStage = (state.stageMode === 'fullkit' || state.stageMode === 'decal_pass')
      ? state.stageMode
      : 'assemble';
    const snap = {
      v: 3,
      routeMode: state.routeMode === 'orig' ? 'orig' : 'smart',
      currentStep: getActiveBuildStepId(),
      stageMode: persistedStage,
      decalMode: state.decalMode,
      activeDecalZone: state.activeDecalZone,
      colorMode: state.colorMode,
      xrayMode: state.xrayMode,
      subAssemblyOnly: Boolean(state.subAssemblyOnly),
      isolateStep: Boolean(state.isolateStep),
      showLabels: Boolean(state.showLabels),
      cinemaShowRunnerCuts: Boolean(state.cinemaShowRunnerCuts),
      completedSteps: Array.from(state.completedSteps).filter((s) => VALID_96_STEP_SET.has(s)),
      inspectedRunners: Array.from(state.inspectedRunners).filter((r) => VALID_PLASTIC_RUNNER_SET.has(r)),
      inspectedExtras: Array.from(state.inspectedExtras).filter((e) => VALID_EXTRA_SET.has(e)),
      decalZonesDone: Array.from(state.decalZonesDone).filter((z) => VALID_DECAL_ZONE_SET.has(z)),
      notes: stripRx93Trailer(state.notes || '')
    };
    try {
      window.localStorage.setItem(STORAGE_KEY_V3, JSON.stringify(snap));
    } catch {
      // Quota / private-mode safe no-op
    }
  }

  hydrateLocalState();
  applyInitialUrlParams();

  // --------------------------------------------------------------------------
  // TOAST & MAIN TABS
  // --------------------------------------------------------------------------
  const elToast = document.getElementById('appToast');
  const elToastMsg = document.getElementById('appToastMsg');
  let toastTimer = null;

  function showToast(message) {
    if (!elToast || !elToastMsg) return;
    elToastMsg.textContent = message;
    elToast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('is-visible'), 2200);
  }

  const elTabsList = document.getElementById('mainTabsList');
  const elTabSlider = document.getElementById('mainTabSlider');
  const tabBtns = document.querySelectorAll('[role="tab"][data-main-tab]');
  const tabPanels = document.querySelectorAll('[role="tabpanel"][data-panel]');

  function normalizeTabTarget(raw) {
    if (raw === 'studio' || raw === '3d') return 'studio';
    if (raw === 'manual2d' || raw === '2d') return 'manual2d';
    if (raw === 'original' || raw === 'manual') return 'original';
    if (raw === 'runners') return 'runners';
    return null;
  }

  function syncTabSlider() {
    if (!elTabsList || !elTabSlider) return;
    const activeBtn = elTabsList.querySelector('.tab-btn.is-active');
    if (!activeBtn) return;
    elTabSlider.style.width = `${activeBtn.offsetWidth}px`;
    elTabSlider.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
    elTabSlider.style.opacity = '1';
  }

  // --------------------------------------------------------------------------
  // THREE.JS WEBGL 2.0 ENGINE & CAD-GRADE ORBITCONTROLS (F12)
  // --------------------------------------------------------------------------
  const viewportEl = document.getElementById('viewport3d');
  const canvasEl = document.getElementById('webglCanvas');
  const leaderSvgEl = document.getElementById('calloutLeaderSvg');
  const labelsLayer = document.getElementById('partLabelsLayer');
  const elWebglOverlay = document.getElementById('webglStatusOverlay');
  const elWebglCard = document.getElementById('webglStatusCard');
  const elWebglSpinner = document.getElementById('webglStatusSpinner');
  const elWebglErrorIcon = document.getElementById('webglStatusErrorIcon');
  const elWebglTitle = document.getElementById('webglStatusTitle');
  const elWebglDesc = document.getElementById('webglStatusDesc');
  const elWebglActions = document.getElementById('webglStatusActions');

  let renderer = null;
  let studioEnvRT = null;
  let webglReady = false;
  let webglError = null;

  function showWebGLStatus(mode, detailMsg = '') {
    if (!elWebglOverlay) return;
    elWebglOverlay.hidden = false;
    const isErr = mode === 'error';
    elWebglCard?.classList.toggle('is-error', isErr);
    if (elWebglSpinner) elWebglSpinner.hidden = isErr;
    if (elWebglErrorIcon) elWebglErrorIcon.hidden = !isErr;
    if (elWebglActions) elWebglActions.hidden = !isErr;
    if (elWebglTitle) {
      elWebglTitle.textContent = isErr
        ? 'Không thể khởi tạo khung hình 3D (WebGL)'
        : 'Đang khởi tạo Xưởng 3D RX-93 ν Gundam...';
    }
    if (elWebglDesc) {
      elWebglDesc.textContent = isErr
        ? `Thiết bị hoặc trình duyệt hiện không tạo được ngữ cảnh đồ họa 3D (${detailMsg || 'WebGL bị tắt hoặc quá tải GPU'}). Bạn vẫn có thể mở xem toàn bộ Sách 2D, Sách Gốc Scan và 37 Runner bình thường.`
        : 'Đang dựng 329 chi tiết cơ khí và 12 cánh Double Fin Funnel. Các tab Sách 2D, Sách Gốc và 37 Runner luôn sẵn sàng mở bất cứ lúc nào.';
    }
  }

  function hideWebGLStatus() {
    if (elWebglOverlay) elWebglOverlay.hidden = true;
  }

  let isSoftwareGpu = false;

  function detectSoftwareWebGLRenderer() {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return false;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = String(
        (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || ''
      );
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /swiftshader|llvmpipe|softpipe|software rasterizer|mesa offscreen/i.test(rendererStr);
    } catch {
      return false;
    }
  }

  function createWebGLRendererSafe() {
    if (!canvasEl) throw new Error('Không tìm thấy phần tử canvas WebGL');
    isSoftwareGpu = detectSoftwareWebGLRenderer();
    const r = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: !isSoftwareGpu,
      alpha: true,
      powerPreference: 'high-performance'
    });
    r.setPixelRatio(isSoftwareGpu ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.98;
    r.shadowMap.enabled = false;
    r.setClearColor(0x000000, 0);
    return r;
  }

  showWebGLStatus('loading');

  try {
    renderer = createWebGLRendererSafe();
    webglReady = true;
    webglError = null;
  } catch (err) {
    renderer = null;
    webglReady = false;
    webglError = (err && err.message) ? String(err.message) : 'WebGL context unavailable';
    showWebGLStatus('error', webglError);
  }

  const scene = new THREE.Scene();
  scene.background = null;
  scene.environment = null;

  function installStudioEnvironment(targetRenderer) {
    if (studioEnvRT) {
      try { studioEnvRT.dispose(); } catch { /* ignore */ }
      studioEnvRT = null;
    }
    scene.environment = null;
    if (!targetRenderer) return;
    // Software CPU rasterizers (SwiftShader/llvmpipe) choke for ~16s compiling CubeUV PMREM
    // shaders across 741 physical meshes; fall back cleanly to our calibrated 4-light studio rig.
    if (isSoftwareGpu) return;
    studioEnvRT = createStudioEnvironment(targetRenderer);
    if (studioEnvRT && studioEnvRT.texture) {
      scene.environment = studioEnvRT.texture;
      applyStudioEnvironmentIntensity(scene, state.colorMode);
    }
  }

  if (webglReady && renderer) {
    installStudioEnvironment(renderer);
  }

  const camera = new THREE.PerspectiveCamera(38, 1, 0.08, 180);
  camera.position.set(1.42, 8.95, 2.58);

  const controls = new OrbitControls(camera, canvasEl);
  controls.enableDamping = true;
  controls.dampingFactor = 0.13;
  controls.zoomToCursor = true;
  controls.screenSpacePanning = true;
  controls.minDistance = 0.38;
  controls.maxDistance = 42;
  controls.minPolarAngle = 0.10;
  controls.maxPolarAngle = Math.PI * 0.86;
  controls.cursor.set(0, 5.5, 0);
  controls.maxTargetRadius = 16;
  controls.zoomSpeed = 1.05;
  controls.panSpeed = 0.90;
  controls.rotateSpeed = window.innerWidth < 640 ? 0.78 : 0.88;
  controls.target.set(0, 8.32, 0.08);

  const hemiLight = new THREE.HemisphereLight(0xe8eff8, 0x111622, 0.42);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.95);
  keyLight.position.set(7.5, 16.0, 10.5);
  keyLight.castShadow = false;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc7dcff, 1.28);
  rimLight.position.set(-8.5, 12.5, -10.5);
  scene.add(rimLight);

  const warmRim = new THREE.DirectionalLight(0xf6a964, 0.42);
  warmRim.position.set(-6.5, 5.2, 8.2);
  scene.add(warmRim);

  const matGroup = new THREE.Group();
  const hangarGrid = new THREE.GridHelper(18, 36, 0x3b4458, 0x1b202c);
  hangarGrid.position.y = 0.01;
  hangarGrid.material.transparent = true;
  hangarGrid.material.opacity = 0.20;
  hangarGrid.matrixAutoUpdate = false;
  hangarGrid.updateMatrix();
  matGroup.add(hangarGrid);

  const floorDisc = createContactAOFloorDisc(6.8, 64);
  matGroup.add(floorDisc);
  scene.add(matGroup);

  const gundamRoot = new THREE.Group();
  scene.add(gundamRoot);

  const stepSprueRoot = new THREE.Group();
  scene.add(stepSprueRoot);

  const guideArrowsRoot = new THREE.Group();
  scene.add(guideArrowsRoot);

  let gundamParts = [];
  let funnelUnits = [];
  if (webglReady) {
    try {
      const built = buildSculptedNuGundam(gundamRoot, KIT);
      gundamParts = built.parts || [];
      funnelUnits = built.funnelUnits || [];
    } catch (err) {
      webglReady = false;
      webglError = (err && err.message) ? String(err.message) : '3D geometry build error';
      gundamParts = [];
      funnelUnits = [];
      showWebGLStatus('error', webglError);
    }
  }

  gundamRoot.updateMatrixWorld(true);
  const GUNDAM_PART_BY_GROUP = new Map();
  for (const p of gundamParts) {
    p.homeBox = new THREE.Box3().setFromObject(p.group);
    p.homeBoxCenter = p.homeBox.getCenter(new THREE.Vector3());
    GUNDAM_PART_BY_GROUP.set(p.group, p);
  }

  // Pooled guide-arrow resources (isShared: true so disposeTransientGroup never disposes them)
  const SHARED_GUIDE_LINE_GEO = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 1)
  ]);
  SHARED_GUIDE_LINE_GEO.userData = { isShared: true };

  const SHARED_GUIDE_LINE_MAT = new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.72
  });
  SHARED_GUIDE_LINE_MAT.userData = { isShared: true };

  const SHARED_GUIDE_CONE_GEO = new THREE.ConeGeometry(0.044, 0.12, 14);
  SHARED_GUIDE_CONE_GEO.rotateX(Math.PI / 2);
  SHARED_GUIDE_CONE_GEO.userData = { isShared: true };

  const SHARED_GUIDE_CONE_MAT = new THREE.MeshBasicMaterial({
    color: 0xf08224,
    transparent: true,
    opacity: 0.92
  });
  SHARED_GUIDE_CONE_MAT.userData = { isShared: true };

  const SECTION_FLOOR_Y = {};
  function recomputeSectionFloorY() {
    for (let secId = 1; secId <= 12; secId++) {
      const secParts = gundamParts.filter(
        (p) => p.secId === secId && !FLOOR_BASE_STEP_SET.has(p.step)
      );
      if (secParts.length) {
        let minY = Infinity;
        for (const p of secParts) minY = Math.min(minY, p.homeBox.min.y - 0.18);
        SECTION_FLOOR_Y[secId] = (secId === 5 || secId === 12) ? 0 : Math.max(0, minY);
      } else {
        SECTION_FLOOR_Y[secId] = 0;
      }
    }
  }
  recomputeSectionFloorY();

  const camGoal = {
    active: false,
    target: new THREE.Vector3(0, 8.32, 0.08),
    pos: new THREE.Vector3(1.42, 8.95, 2.58),
    startPos: new THREE.Vector3(1.42, 8.95, 2.58),
    orbitSign: 1
  };

  let activeStepSprue = null;
  let targetMatY = 0;
  let xrayGhostEmergencyActive = false;
  let sceneDirtyFrames = 2;
  let lastRenderTimeMs = 0;

  function markSceneDirty(frames = 2) {
    sceneDirtyFrames = Math.max(sceneDirtyFrames, frames);
  }

  function renderStudioImmediate() {
    if (!webglReady || !renderer) return;
    markSceneDirty(1);
    if (state.activeTab === 'studio') {
      try {
        update3DSceneFrame(performance.now() * 0.001);
        renderer.render(scene, camera);
      } catch (err) {
        webglReady = false;
        webglError = (err && err.message) ? String(err.message) : 'WebGL render error';
        showWebGLStatus('error', webglError);
      }
    }
  }

  canvasEl?.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    webglReady = false;
    webglError = 'Mất kết nối ngữ cảnh đồ họa WebGL';
    showWebGLStatus('error', webglError);
  });
  canvasEl?.addEventListener('webglcontextrestored', () => {
    webglReady = Boolean(renderer);
    webglError = null;
    if (webglReady) {
      installStudioEnvironment(renderer);
      sync3DColorAndXrayEngine();
      hideWebGLStatus();
      handleResize();
      renderStudioImmediate();
    }
  });

  controls.addEventListener('change', () => markSceneDirty(2));

  function stopOrbitMomentum() {
    if (controls._sphericalDelta) controls._sphericalDelta.set(0, 0, 0);
    if (controls._panOffset) controls._panOffset.set(0, 0, 0);
    controls._scale = 1;
    controls._performCursorZoom = false;
  }

  function startCameraTransition(targetVec, posVec, immediate = false) {
    stopOrbitMomentum();
    markSceneDirty(2);
    camGoal.target.copy(targetVec);
    camGoal.pos.copy(posVec);
    camGoal.startPos.copy(camera.position);

    if (state.cinemaMode !== 'full') {
      controls.target.copy(camGoal.target);
    }

    const curSph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const goalSph = new THREE.Spherical().setFromVector3(posVec.clone().sub(targetVec));
    let dTheta = goalSph.theta - curSph.theta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;
    camGoal.orbitSign = dTheta >= 0 ? 1 : -1;

    if (immediate) {
      controls.target.copy(camGoal.target);
      camera.position.copy(camGoal.pos);
      camera.lookAt(controls.target);
      camGoal.active = false;
      controls.update();
    } else {
      camera.lookAt(controls.target);
      camGoal.active = true;
    }
  }

  function cancelCamGoalOnUserInput() {
    camGoal.active = false;
    if (state.cinemaMode && !state.cinemaUserCam) {
      state.cinemaUserCam = true;
      controls.autoRotate = false;
      updateCinemaHudUI();
    }
  }
  controls.addEventListener('start', cancelCamGoalOnUserInput);
  canvasEl.addEventListener('pointerdown', cancelCamGoalOnUserInput, { passive: true, capture: true });
  canvasEl.addEventListener('wheel', cancelCamGoalOnUserInput, { passive: true, capture: true });
  canvasEl.addEventListener('touchstart', cancelCamGoalOnUserInput, { passive: true, capture: true });

  // --------------------------------------------------------------------------
  // DIRECTOR CAMERA PRESETS, SMART ACTIVE-PART PIVOT & RAYCAST FOCUS (F12 & F13)
  // --------------------------------------------------------------------------
  function getFullCinemaDirectorPreset(secId, step) {
    if (secId === 1) return { target: [0, 8.32, 0.08], camPos: [2.15, 8.88, 3.45] };
    if (secId === 2) return { target: [0, 7.20, 0.08], camPos: [3.45, 8.05, 5.45] };
    if (secId === 3) return { target: [0, 6.85, 0.12], camPos: [5.55, 7.95, 8.15] };
    if (secId === 4) return { target: [0, 5.85, 0.08], camPos: [5.85, 6.95, 9.45] };
    if (secId === 5) {
      if (step === '5-10' || step === '5-11' || step === '5-12' || step === '5-13') {
        return { target: [0, 1.85, 0.15], camPos: [5.45, 3.45, 9.65] };
      }
      return { target: [0, 4.85, -0.15], camPos: [6.85, 6.45, 14.35] };
    }
    if (secId === 6) return { target: [0, 7.10, -1.05], camPos: [-5.60, 7.50, -8.20] };
    if (secId === 7) return { target: [0, 7.55, -1.45], camPos: [5.60, 8.10, -8.60] };
    if (secId === 8) return { target: [-1.45, 5.15, 0.75], camPos: [-6.65, 6.35, 9.85] };
    if (secId === 9) return { target: [-0.45, 8.45, -0.96], camPos: [-5.60, 8.85, -8.20] };
    if (secId === 10) return { target: [1.55, 5.45, 0.35], camPos: [7.25, 6.45, 10.45] };
    if (secId === 11) {
      if (FLOOR_BASE_STEP_SET.has(step)) {
        return { target: [2.65, 1.25, -1.10], camPos: [8.25, 3.85, 7.85] };
      }
      return { target: [0, 7.85, -1.25], camPos: [9.60, 9.25, 21.50] };
    }
    return SECTION_WORKBENCH_CENTERS[12];
  }

  function focusCameraOnDecalZone(zoneId, immediate = false) {
    const z = POST_ASSEMBLY_DECAL_ZONES.find((it) => it.id === zoneId) || POST_ASSEMBLY_DECAL_ZONES[0];
    const tgt = new THREE.Vector3(...z.target);
    const pos = new THREE.Vector3(...z.camPos);
    if (camera.aspect < 0.85) {
      const dir = pos.clone().sub(tgt);
      pos.copy(tgt).addScaledVector(dir, 1.18);
    }
    targetMatY = 0;
    if (immediate) matGroup.position.y = 0;
    startCameraTransition(tgt, pos, immediate);
  }

  function focusCameraForCurrentStep(immediate = false) {
    const nextTarget = new THREE.Vector3();
    const nextPos = new THREE.Vector3();

    if (state.stageMode === 'decal_pass') {
      focusCameraOnDecalZone(state.activeDecalZone, immediate);
      return;
    }

    if (state.stageMode === 'fullkit') {
      const p12 = SECTION_WORKBENCH_CENTERS[12];
      nextTarget.set(...p12.target);
      nextPos.set(...p12.camPos);
      targetMatY = 0;
      if (immediate) matGroup.position.y = 0;
      startCameraTransition(nextTarget, nextPos, immediate);
      return;
    }

    const item = state.timeline[state.currentIndex];
    if (!item) return;

    if (state.cinemaMode === 'full') {
      const preset = getFullCinemaDirectorPreset(item.secId, item.step);
      nextTarget.set(...preset.target);
      nextPos.set(...preset.camPos);
      targetMatY = 0;
      if (immediate) matGroup.position.y = 0;
      startCameraTransition(nextTarget, nextPos, immediate);
      return;
    }

    const combineCfg = COMBINE_ANIMATIONS[item.step] || null;
    const stepParts = gundamParts.filter((p) => p.step === item.step);
    const activeRank = activeTimelineStepRank.get(item.step) ?? state.currentIndex;

    if (state.isolateStep) {
      const isoBox = new THREE.Box3();
      for (const p of gundamParts) {
        const pRank = activeTimelineStepRank.get(p.step) ?? 999;
        if (isPartInIsolatedStep(p, pRank, activeRank, item, combineCfg, stepParts.length)) {
          isoBox.union(p.homeBox);
        }
      }
      if (!isoBox.isEmpty()) {
        const center = isoBox.getCenter(new THREE.Vector3());
        const sphere = isoBox.getBoundingSphere(new THREE.Sphere());
        const radius = Math.max(0.45, sphere.radius);
        const fovRad = THREE.MathUtils.degToRad(camera.fov);
        const aspectBoost = camera.aspect < 1.0 ? (1.0 / Math.max(0.45, camera.aspect)) * 0.74 : 1.0;
        const dist = THREE.MathUtils.clamp((radius / Math.tan(fovRad * 0.5)) * 1.32 * aspectBoost, 2.15, 25.0);
        const isRearZone = (item.zone === 'backpack' || item.zone === 'bazooka' || item.zone === 'saber')
          && item.step !== '12-2' && item.step !== '12-3';
        const viewDir = isRearZone
          ? new THREE.Vector3(-0.62, 0.30, -0.84).normalize()
          : new THREE.Vector3(0.50, 0.28, 0.86).normalize();
        nextTarget.copy(center);
        nextPos.copy(center).addScaledVector(viewDir, dist);
        targetMatY = FLOOR_BASE_STEP_SET.has(item.step)
          ? 0
          : (state.subAssemblyOnly ? (SECTION_FLOOR_Y[item.secId] ?? 0) : 0);
        if (immediate) matGroup.position.y = targetMatY;
        startCameraTransition(nextTarget, nextPos, immediate);
        return;
      }
    }

    if (combineCfg && item.step === '3-16') {
      nextTarget.set(0, 6.91, 0.08);
      nextPos.set(5.15, 7.91, 7.55);
      targetMatY = Math.max(0, (SECTION_FLOOR_Y[3] ?? 4.5) - 0.25);
    } else if (combineCfg && item.step === '5-14') {
      nextTarget.set(0, 4.92, -0.25);
      nextPos.set(6.55, 6.32, 14.35);
      targetMatY = 0;
    } else if (combineCfg && (item.step === '12-2' || item.step === '12-3')) {
      const p12 = SECTION_WORKBENCH_CENTERS[12];
      nextTarget.set(...p12.target);
      nextPos.set(...p12.camPos);
      targetMatY = 0;
    } else {
      // Smart Active-Part Pivot: center OrbitControls target directly on the active step's precomputed homeBox
      const focusBox = new THREE.Box3();
      if (stepParts.length > 0) {
        for (const p of stepParts) focusBox.union(p.homeBox);
      } else if (combineCfg) {
        for (const p of gundamParts) {
          if (findCombineOffsetForPart(p, combineCfg)) focusBox.union(p.homeBox);
        }
      } else {
        for (const p of gundamParts) {
          if (p.secId === item.secId) focusBox.union(p.homeBox);
        }
      }

      const secPreset = SECTION_WORKBENCH_CENTERS[item.secId] || SECTION_WORKBENCH_CENTERS[12];
      const aspectBoost = camera.aspect < 1.05 ? 1.24 : 1.0;

      if (focusBox.isEmpty()) {
        nextTarget.set(...secPreset.target);
        nextPos.set(...secPreset.camPos);
      } else {
        const activeCenter = focusBox.getCenter(new THREE.Vector3());
        const activeSize = focusBox.getSize(new THREE.Vector3());
        const radius = Math.max(0.42, activeSize.length() * 0.5);

        nextTarget.copy(activeCenter);

        if (item.step === '1-1') {
          const narrowBoost = camera.aspect < 1.05 ? 1.38 : 1.12;
          nextPos.set(
            activeCenter.x + 1.42 * narrowBoost,
            activeCenter.y + 0.53 + (narrowBoost - 1) * 0.42,
            activeCenter.z + 2.55 * narrowBoost
          );
        } else if (FLOOR_BASE_STEP_SET.has(item.step)) {
          const viewDir = new THREE.Vector3(0.46, 0.34, 0.82).normalize();
          const dist = THREE.MathUtils.clamp(radius * 3.8 * aspectBoost, 2.85, 6.5);
          nextPos.copy(activeCenter).addScaledVector(viewDir, dist);
        } else {
          const secTargetVec = new THREE.Vector3(...secPreset.target);
          const secCamVec = new THREE.Vector3(...secPreset.camPos);
          const secOffset = secCamVec.clone().sub(secTargetVec);
          const baseSecDist = Math.max(2.6, secOffset.length());
          const viewDir = secOffset.normalize();
          const dist = THREE.MathUtils.clamp(
            Math.max(radius * 3.25, Math.min(baseSecDist, 4.45)) * aspectBoost,
            2.65,
            22.5
          );
          nextPos.copy(activeCenter).addScaledVector(viewDir, dist);
        }
      }

      targetMatY = FLOOR_BASE_STEP_SET.has(item.step)
        ? 0
        : (state.subAssemblyOnly ? (SECTION_FLOOR_Y[item.secId] ?? 0) : 0);
    }

    if (immediate) matGroup.position.y = targetMatY;
    startCameraTransition(nextTarget, nextPos, immediate);
  }

  function applyCameraAnglePreset(angle) {
    if (angle === 'reset') {
      state.camAngle = 'hero';
      state.cinemaUserCam = false;
      document.querySelectorAll('[data-cam-angle]').forEach((b) => {
        b.classList.toggle('is-on', b.dataset.camAngle === 'hero');
      });
      focusCameraForCurrentStep(false);
      updateCinemaHudUI();
      return;
    }

    state.camAngle = angle;
    document.querySelectorAll('[data-cam-angle]').forEach((b) => {
      b.classList.toggle('is-on', b.dataset.camAngle === angle);
    });
    if (state.cinemaMode) {
      state.cinemaUserCam = true;
      controls.autoRotate = false;
      updateCinemaHudUI();
    }
    const offset = camera.position.clone().sub(controls.target);
    const dist = Math.max(2.65, offset.length());
    const elev = THREE.MathUtils.clamp(offset.y / dist, 0.08, 0.42);
    const horiz = Math.sqrt(Math.max(0.1, 1 - elev * elev)) * dist;
    let yaw = Math.PI * 0.22;
    if (angle === 'front') yaw = 0.0;
    else if (angle === 'back') yaw = Math.PI;
    else if (angle === 'side') yaw = Math.PI * 0.5;

    const nextPos = new THREE.Vector3(
      controls.target.x + Math.sin(yaw) * horiz,
      controls.target.y + elev * dist,
      controls.target.z + Math.cos(yaw) * horiz
    );
    startCameraTransition(controls.target.clone(), nextPos, false);
  }

  // Double-Click (Desktop) & Double-Tap (Mobile Touch) Raycast Part Focus (F12)
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let lastRaycastFocusAt = -1000;

  function focusPartViaRaycast(clientX, clientY) {
    const nowTs = performance.now();
    if (nowTs - lastRaycastFocusAt < 220) return;
    lastRaycastFocusAt = nowTs;

    const rect = canvasEl.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, camera);
    const pickables = [];
    for (const p of gundamParts) {
      if (!p.group.visible) continue;
      p.group.traverse((obj) => {
        if (obj.isMesh && obj.visible) pickables.push(obj);
      });
    }
    const hits = raycaster.intersectObjects(pickables, false);
    if (hits.length > 0) {
      let cur = hits[0].object;
      let matchedPart = null;
      while (cur) {
        if (GUNDAM_PART_BY_GROUP.has(cur)) {
          matchedPart = GUNDAM_PART_BY_GROUP.get(cur);
          break;
        }
        cur = cur.parent;
      }
      if (matchedPart) {
        matchedPart.group.updateMatrixWorld(true);
        const liveBox = new THREE.Box3().setFromObject(matchedPart.group);
        const focusCenter = liveBox.isEmpty()
          ? matchedPart.group.position.clone()
          : liveBox.getCenter(new THREE.Vector3());
        const span = liveBox.isEmpty() ? 0.5 : Math.max(0.42, liveBox.getSize(new THREE.Vector3()).length());
        const viewDir = camera.position.clone().sub(controls.target);
        if (viewDir.lengthSq() < 1e-5) viewDir.set(0.45, 0.28, 0.85);
        viewDir.normalize();
        const focusDist = THREE.MathUtils.clamp(span * 2.45, 1.55, 8.5);
        const focusPos = focusCenter.clone().addScaledVector(viewDir, focusDist);
        startCameraTransition(focusCenter, focusPos, false);

        const pKey = matchedPart.label ? matchedPart.label.replace('(', ':').replace(')', '') : '';
        if (pKey) {
          state.pingPartKey = pKey;
          state.pingUntil = performance.now() + 1400;
        }
        state.focusedPartLabel = matchedPart.label || matchedPart.step;
        renderWorkshopExplainBar('raycast_focus');
        return;
      }
    }
    focusCameraForCurrentStep(false);
  }

  canvasEl.addEventListener('dblclick', (e) => {
    focusPartViaRaycast(e.clientX, e.clientY);
  });

  const touchDoubleTapTracker = createTouchDoubleTapTracker((clientX, clientY) => {
    focusPartViaRaycast(clientX, clientY);
  });
  touchDoubleTapTracker.attach(canvasEl, window);

  // --------------------------------------------------------------------------
  // ZERO-LEAK PREPARE 3D STEP & SCENE FRAME UPDATE (F5, F6, F7, F8, F11, F12, F13)
  // --------------------------------------------------------------------------
  function prepare3DForActiveItem() {
    for (const p of gundamParts) {
      p.guideLine = null;
      p.guideCone = null;
    }
    disposeTransientGroup(guideArrowsRoot);
    disposeTransientGroup(stepSprueRoot);
    activeStepSprue = null;
    stepSprueRoot.userData.rearAutoFaded = false;

    const item = state.timeline[state.currentIndex];
    if (!item) return;

    gundamRoot.visible = true;
    const stepParts = gundamParts.filter((p) => p.step === item.step);
    const hasRunnerCuts = Array.isArray(item.parts) && item.parts.length > 0 && stepParts.length > 0;

    if (hasRunnerCuts) {
      const alreadyCutKeys = new Set();
      for (let k = 0; k < state.currentIndex; k++) {
        const prev = state.timeline[k];
        if (!prev || !Array.isArray(prev.parts)) continue;
        for (const [r, num] of prev.parts) alreadyCutKeys.add(`${r}:${num}`);
      }
      // Use Hangar Side-Rack Framing in Full Cinema (Sections 2..12 where torso exists),
      // full-body view (Sections 2..12), and rear sections (6, 7, 9). Section 1 (macro head)
      // keeps the sprue rack centered behind the head so macro camera shots include both sprue & parts.
      const useSideRackForStep =
        (state.cinemaMode === 'full' && item.secId !== 1) ||
        (!state.subAssemblyOnly && item.secId !== 1) ||
        item.secId === 6 ||
        item.secId === 7 ||
        item.secId === 9;
      const sprueOpts = useSideRackForStep
        ? {
            isFullCinema: true,
            activeCamPos: (state.cinemaMode === 'full' && state.cinemaUserCam) ? camera.position : camGoal.pos,
            activeTarget: (state.cinemaMode === 'full' && state.cinemaUserCam) ? controls.target : camGoal.target
          }
        : {};
      activeStepSprue = buildStepSprueFrame(stepSprueRoot, stepParts, KIT, alreadyCutKeys, sprueOpts);
      if (activeStepSprue) {
        activeStepSprue.isSideRack = useSideRackForStep;
      }
    } else {
      for (const p of stepParts) p.sprueSlotPos = null;
    }

    for (const p of stepParts) {
      const startPt = p.homePos.clone().add(p.explodeVec);
      const endPt = p.homePos.clone();
      const segLen = Math.max(0.001, startPt.distanceTo(endPt));
      const line = new THREE.Line(SHARED_GUIDE_LINE_GEO, SHARED_GUIDE_LINE_MAT);
      line.position.copy(startPt);
      line.lookAt(endPt);
      line.scale.set(1, 1, segLen);

      const cone = new THREE.Mesh(SHARED_GUIDE_CONE_GEO, SHARED_GUIDE_CONE_MAT);
      const dir = endPt.clone().sub(startPt).normalize();
      cone.position.copy(endPt).addScaledVector(dir, -0.12);
      cone.lookAt(endPt);

      guideArrowsRoot.add(line);
      guideArrowsRoot.add(cone);
      p.guideLine = line;
      p.guideCone = cone;
    }
  }

  function getSeqWindowProgress(t, seqOrder, maxOrder) {
    const span = 1.0 - NIP_PHASE_END;
    const count = Math.max(1, maxOrder);
    const idx = Math.max(0, Math.min(count - 1, (seqOrder || 1) - 1));
    const winStart = NIP_PHASE_END + (idx / count) * span;
    const winEnd = NIP_PHASE_END + ((idx + 1) / count) * span;
    return THREE.MathUtils.clamp((t - winStart) / Math.max(0.01, winEnd - winStart), 0, 1);
  }

  const _funnelLockOffset = new THREE.Vector3();

  function updateFunnelUnitsPose(timeSec, canDeploy, combineCfg, stepSettled) {
    for (const fu of funnelUnits) {
      const up = fu.upperPivot || fu.bladeGroup.userData.upperPivot;
      const dn = fu.lowerPivot || fu.bladeGroup.userData.lowerPivot;
      if (!fu.bladeGroup.visible) continue;

      if (state.funnelAttack && canDeploy) {
        // Slot-symmetric wave keeps 6 Left + 6 Right wings in exact mirror balance at every frame
        const hoverY = Math.sin(timeSec * 2.2 + fu.slotIndex * 0.68) * 0.06;
        fu.bladeGroup.position.copy(fu.restPos).add(fu.attackOffset);
        fu.bladeGroup.position.y += hoverY;
        fu.hingeGroup.position.copy(fu.bladeGroup.position);

        fu.bladeGroup.rotation.copy(fu.attackRot);
        fu.hingeGroup.rotation.copy(fu.attackRot);

        if (up && dn) {
          up.rotation.z = -fu.sideSign * fu.cFoldAngle;
          dn.rotation.z = fu.sideSign * fu.cFoldAngle;
        }
        if (fu.endLockGroup && fu.endLockGroup.visible) {
          _funnelLockOffset.set(0, 0, -0.12).applyEuler(fu.attackRot);
          fu.endLockGroup.position.copy(fu.bladeGroup.position).add(_funnelLockOffset);
          fu.endLockGroup.rotation.copy(fu.attackRot);
        }
        if (fu.clipGroup) {
          fu.clipGroup.visible = false;
        }
      } else {
        if (up && dn) {
          up.rotation.set(0, 0, 0);
          dn.rotation.set(0, 0, 0);
        }
        if (stepSettled && !combineCfg) {
          fu.bladeGroup.position.copy(fu.restPos);
          fu.hingeGroup.position.copy(fu.restPos);
          fu.bladeGroup.rotation.copy(fu.restRot);
          fu.hingeGroup.rotation.copy(fu.restRot);
        } else {
          fu.bladeGroup.rotation.copy(fu.restRot);
          fu.hingeGroup.rotation.copy(fu.restRot);
        }
      }
    }
  }

  function countVisibleRenderMeshes() {
    let count = 0;
    for (const p of gundamParts) {
      if (!p.group.visible) continue;
      p.group.traverse((obj) => {
        if (obj.isMesh && !obj.userData?.isDecal && obj.visible) count += 1;
      });
    }
    return count;
  }

  function applyStudioLightingForColorMode(mode) {
    const hasEnvIbl = Boolean(scene.environment);
    applyStudioEnvironmentIntensity(scene, mode);
    if (mode === 'gray_cad') {
      // Calibrated neutral 5500K studio primer inspection booth lighting (balances cool slate primer to true neutral gray)
      hemiLight.color.setRGB(1.0, 0.895, 0.778, THREE.LinearSRGBColorSpace);
      hemiLight.groundColor.setRGB(0.24, 0.215, 0.19, THREE.LinearSRGBColorSpace);
      hemiLight.intensity = hasEnvIbl ? 0.90 : 0.96;
      keyLight.color.setRGB(1.0, 0.885, 0.758, THREE.LinearSRGBColorSpace);
      keyLight.intensity = 1.96;
      rimLight.color.setRGB(1.0, 0.885, 0.758, THREE.LinearSRGBColorSpace);
      rimLight.intensity = 1.18;
      warmRim.color.setRGB(1.0, 0.885, 0.758, THREE.LinearSRGBColorSpace);
      warmRim.intensity = 0.34;
    } else {
      // Slightly reduced hemisphere fill (~15%) when Studio IBL RoomEnvironment is active so reflections stay crisp
      hemiLight.color.setHex(0xeaf0fa);
      hemiLight.groundColor.setHex(0x1e2638);
      hemiLight.intensity = hasEnvIbl ? 0.82 : 0.96;
      keyLight.color.setHex(0xfffaf0);
      keyLight.intensity = 2.02;
      rimLight.color.setHex(0xc7dcff);
      rimLight.intensity = 1.30;
      warmRim.color.setHex(0xf6a964);
      warmRim.intensity = 0.48;
    }
  }

  function sync3DColorAndXrayEngine() {
    xrayGhostEmergencyActive = false;
    applyStudioLightingForColorMode(state.colorMode);
    applyModelColorMode(gundamRoot, state.colorMode, { xrayMode: state.xrayMode });
  }

  function sync3DDecalEngine(pulsePhase = 0) {
    const inMasterPass = state.stageMode === 'decal_pass' && state.decalMode === 'batch_end';
    const activeZoneId = inMasterPass ? state.activeDecalZone : null;
    applyModelDecalMode(gundamRoot, state.decalMode, {
      inMasterPass,
      activeZoneId,
      pulsePhase
    });
  }

  // Hoisted zero-GC scratch vectors reused across update3DSceneFrame() & updateFloatingLabels()
  const _tmpVecOffset = new THREE.Vector3();
  const _tmpVecExploded = new THREE.Vector3();
  const _tmpVecProj = new THREE.Vector3();

  function update3DSceneFrame(timeSec) {
    const isFullModelStage = state.stageMode === 'fullkit' || state.stageMode === 'decal_pass';

    if (xrayGhostEmergencyActive && (!state.isolateStep || state.xrayMode !== 'frame_only' || isFullModelStage)) {
      sync3DColorAndXrayEngine();
    }

    if (isFullModelStage) {
      targetMatY = 0;
      matGroup.position.y += (0 - matGroup.position.y) * 0.14;
      stepSprueRoot.visible = false;
      stepSprueRoot.userData.rearAutoFaded = false;
      guideArrowsRoot.visible = false;

      const isPinging = Boolean(state.pingPartKey) && performance.now() < state.pingUntil;
      for (const p of gundamParts) {
        p.group.visible = true;
        p.group.position.copy(p.homePos);
        p.group.rotation.set(0, 0, 0);
        const partCodeMatch = p.label ? p.label.replace('(', ':').replace(')', '') : '';
        p.group.scale.setScalar(
          isPinging && partCodeMatch === state.pingPartKey
            ? 1.0 + 0.16 * Math.abs(Math.sin(timeSec * 15.0))
            : 1
        );
      }
      updateFunnelUnitsPose(timeSec, true, null, true);

      if (state.stageMode === 'decal_pass' && state.decalMode === 'batch_end') {
        sync3DDecalEngine(timeSec * 4.2);
      }
      updateFloatingLabels([]);
      return;
    }

    const item = state.timeline[state.currentIndex];
    if (!item) return;

    guideArrowsRoot.visible = true;
    matGroup.position.y += (targetMatY - matGroup.position.y) * 0.14;

    const activeRank = activeTimelineStepRank.get(item.step) ?? state.currentIndex;
    const combineCfg = COMBINE_ANIMATIONS[item.step] || null;
    const t = state.progress;

    const stepParts = gundamParts.filter((p) => p.step === item.step);
    let maxSeqOrder = 1;
    for (const sp of stepParts) maxSeqOrder = Math.max(maxSeqOrder, sp.seqOrder || 1);
    if (combineCfg) {
      for (const g of combineCfg.groups) maxSeqOrder = Math.max(maxSeqOrder, g.seqOrder || 1);
    }

    const showRunnerCutPhase = state.cinemaMode !== 'full' || state.cinemaShowRunnerCuts;
    const wantSpruePhase = Boolean(activeStepSprue) && t < 0.36 && showRunnerCutPhase;

    // Rear-orbit sprue auto-fade on front-camera steps so user rear orbit is never blocked by the sprue wall
    let isRearBlocked = false;
    if (wantSpruePhase && !activeStepSprue.isSideRack && state.cinemaMode !== 'full') {
      const spruePos = activeStepSprue.frameGroup
        ? activeStepSprue.frameGroup.position
        : stepSprueRoot.position;
      if (camera.position.z < controls.target.z - 0.35 && spruePos.z <= controls.target.z + 0.25) {
        isRearBlocked = true;
      }
    }
    stepSprueRoot.userData.rearAutoFaded = isRearBlocked;

    const sprueVisible = wantSpruePhase && !isRearBlocked;
    stepSprueRoot.visible = sprueVisible;
    if (activeStepSprue && sprueVisible) {
      const fade = 1 - THREE.MathUtils.clamp((t - 0.26) / 0.10, 0, 1);
      activeStepSprue.frameGroup.scale.setScalar(Math.max(0.01, 0.84 + 0.16 * fade));
      if (Array.isArray(activeStepSprue.cutRings)) {
        const pulse = 1.0 + 0.30 * Math.sin(timeSec * 11.0);
        for (const cr of activeStepSprue.cutRings) {
          cr.mesh.visible = t < 0.24;
          cr.mesh.scale.setScalar(pulse);
        }
      }
    }

    const allowedSecIds = state.cinemaMode === 'full'
      ? null
      : (combineCfg
          ? new Set(combineCfg.targetSecIds)
          : (state.subAssemblyOnly ? new Set([item.secId]) : null));

    const activeLabeledParts = [];
    const isPinging = Boolean(state.pingPartKey) && performance.now() < state.pingUntil;

    for (const p of gundamParts) {
      const pRank = activeTimelineStepRank.get(p.step) ?? 999;

      if (pRank > activeRank) {
        p.group.visible = false;
        continue;
      }

      if (state.isolateStep) {
        if (!isPartInIsolatedStep(p, pRank, activeRank, item, combineCfg, stepParts.length)) {
          p.group.visible = false;
          continue;
        }
      } else if (allowedSecIds && !allowedSecIds.has(p.secId)) {
        p.group.visible = false;
        continue;
      }

      if (pRank < activeRank) {
        p.group.visible = true;
        p.group.rotation.set(0, 0, 0);
        p.group.scale.setScalar(1);

        if (combineCfg) {
          const grp = findCombineOffsetForPart(p, combineCfg);
          if (grp) {
            const localT = getSeqWindowProgress(t, grp.seqOrder || 1, maxSeqOrder);
            const ease = 1 - Math.pow(1 - localT, 3);
            _tmpVecOffset.set(grp.offset[0], grp.offset[1], grp.offset[2]);
            p.group.position.copy(p.homePos).addScaledVector(_tmpVecOffset, 1 - ease);
            continue;
          }
        }
        p.group.position.copy(p.homePos);
        continue;
      }

      p.group.visible = true;
      if (p.label) activeLabeledParts.push(p);

      const partCodeMatch = p.label ? p.label.replace('(', ':').replace(')', '') : '';
      if (isPinging && partCodeMatch === state.pingPartKey) {
        const pulseS = 1.0 + 0.16 * Math.abs(Math.sin(timeSec * 15.0));
        p.group.scale.setScalar(pulseS);
      } else {
        p.group.scale.setScalar(1);
      }

      _tmpVecExploded.copy(p.homePos).addScaledVector(
        p.explodeVec,
        state.isolateStep ? 0.65 : 0.90
      );

      if (t < NIP_PHASE_END && p.sprueSlotPos && showRunnerCutPhase) {
        const rawNip = THREE.MathUtils.clamp((t - 0.04) / (NIP_PHASE_END - 0.04), 0, 1);
        const nipT = THREE.MathUtils.smoothstep(rawNip, 0, 1);
        p.group.position.lerpVectors(p.sprueSlotPos, _tmpVecExploded, nipT);
        p.group.rotation.y = (1 - nipT) * 0.35;
      } else {
        const seqT = (!showRunnerCutPhase && state.cinemaMode === 'full')
          ? THREE.MathUtils.clamp(t / 0.90, 0, 1)
          : getSeqWindowProgress(t, p.seqOrder || 1, maxSeqOrder);
        const ease = 1 - Math.pow(1 - seqT, 3);
        p.group.position.lerpVectors(_tmpVecExploded, p.homePos, ease);
        p.group.rotation.set(0, 0, 0);
      }

      if (p.guideLine && p.guideCone) {
        const seqT = getSeqWindowProgress(t, p.seqOrder || 1, maxSeqOrder);
        const showGuide = state.cinemaMode !== 'full' && t >= 0.22 && seqT < 0.97;
        p.guideLine.visible = showGuide;
        p.guideCone.visible = showGuide;
      }
    }

    // Pairwise safeguard: isolateStep === true && xrayMode === 'frame_only' on armor-only steps
    if (state.isolateStep && state.xrayMode === 'frame_only') {
      if (countVisibleRenderMeshes() === 0) {
        for (const p of gundamParts) {
          const pRank = activeTimelineStepRank.get(p.step) ?? 999;
          if (pRank <= activeRank && p.secId === item.secId) {
            if (FLOOR_BASE_STEP_SET.has(item.step) && !FLOOR_BASE_STEP_SET.has(p.step)) continue;
            p.group.visible = true;
            if (pRank < activeRank) {
              p.group.position.copy(p.homePos);
              p.group.rotation.set(0, 0, 0);
            }
          }
        }
        if (countVisibleRenderMeshes() === 0) {
          applyModelColorMode(gundamRoot, state.colorMode, { xrayMode: 'ghost' });
          xrayGhostEmergencyActive = true;
        }
      }
    }

    const funnelReadyRank = activeTimelineStepRank.get('11-7') ?? 92;
    const canDeployFunnel = activeRank >= funnelReadyRank;
    const stepSettled = t >= 0.999 || (activeRank > funnelReadyRank && !combineCfg);
    updateFunnelUnitsPose(timeSec, canDeployFunnel, combineCfg, stepSettled);

    const hideHeroLabels = !state.showLabels
      || state.cinemaMode === 'full'
      || (t >= 0.98 && (item.step === '12-3' || item.step === '12-2' || item.step === '5-14'));
    updateFloatingLabels(hideHeroLabels ? [] : activeLabeledParts);
  }

  // --------------------------------------------------------------------------
  // PERIMETER CAD LEADER-ARROW CALLOUT ENGINE
  // --------------------------------------------------------------------------
  const CIRCLED_NUM = ['', '①', '②', '③', '④', '⑤'];
  const labelPool = [];

  function solveVerticalSpacing(items, minY, maxY, minGap) {
    if (!items.length) return;
    items.sort((a, b) => a.ay - b.ay);
    for (const it of items) {
      it.ly = THREE.MathUtils.clamp(it.ay, minY, maxY);
    }
    for (let i = 1; i < items.length; i++) {
      if (items[i].ly - items[i - 1].ly < minGap) {
        items[i].ly = items[i - 1].ly + minGap;
      }
    }
    const last = items[items.length - 1];
    if (last.ly > maxY) {
      last.ly = maxY;
      for (let i = items.length - 2; i >= 0; i--) {
        if (items[i + 1].ly - items[i].ly < minGap) {
          items[i].ly = items[i + 1].ly - minGap;
        }
      }
      if (items[0].ly < minY) {
        const step = items.length > 1 ? (maxY - minY) / (items.length - 1) : 0;
        items.forEach((it, idx) => { it.ly = minY + idx * step; });
      }
    }
  }

  let lastLeaderSvgMarkup = '';
  let lastLeaderViewBox = '';

  function updateFloatingLabels(activeParts) {
    const rect = canvasEl.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    if (!activeParts.length || w < 120 || h < 120) {
      for (const el of labelPool) {
        if (el.style.display !== 'none') el.style.display = 'none';
      }
      if (leaderSvgEl && lastLeaderSvgMarkup !== '') {
        leaderSvgEl.innerHTML = '';
        lastLeaderSvgMarkup = '';
      }
      return;
    }

    const projected = [];
    for (const p of activeParts) {
      _tmpVecProj.copy(p.group.position).project(camera);
      if (_tmpVecProj.z > 1 || _tmpVecProj.z < -1) continue;
      const ax = (_tmpVecProj.x * 0.5 + 0.5) * w;
      const ay = (-_tmpVecProj.y * 0.5 + 0.5) * h;
      if (ax < 10 || ax > w - 10 || ay < 10 || ay > h - 10) continue;
      projected.push({ part: p, ax, ay, ly: ay });
    }

    if (!projected.length) {
      for (const el of labelPool) {
        if (el.style.display !== 'none') el.style.display = 'none';
      }
      if (leaderSvgEl && lastLeaderSvgMarkup !== '') {
        leaderSvgEl.innerHTML = '';
        lastLeaderSvgMarkup = '';
      }
      return;
    }

    const centroidX = projected.reduce((acc, it) => acc + it.ax, 0) / projected.length;
    const splitX = THREE.MathUtils.clamp(centroidX, w * 0.35, w * 0.65);
    const leftItems = [];
    const rightItems = [];
    for (const it of projected) {
      if (it.ax < splitX) leftItems.push(it);
      else rightItems.push(it);
    }
    while (leftItems.length - rightItems.length >= 2) {
      leftItems.sort((a, b) => b.ax - a.ax);
      rightItems.push(leftItems.shift());
    }
    while (rightItems.length - leftItems.length >= 2) {
      rightItems.sort((a, b) => a.ax - b.ax);
      leftItems.push(rightItems.shift());
    }

    const isNarrow = w < 520;
    const minY = isNarrow ? 26 : 32;
    const maxY = h - (isNarrow ? 34 : 38);
    const minGap = isNarrow ? 26 : 30;
    const marginX = isNarrow ? 8 : 14;
    const badgeEstW = isNarrow ? 74 : 90;
    const shelfLen = isNarrow ? 10 : 16;

    solveVerticalSpacing(leftItems, minY, maxY, minGap);
    solveVerticalSpacing(rightItems, minY, maxY, minGap);

    const ordered = [
      ...leftItems.map((it) => ({ ...it, side: 'left' })),
      ...rightItems.map((it) => ({ ...it, side: 'right' }))
    ];

    while (labelPool.length < ordered.length) {
      const el = document.createElement('div');
      el.className = 'part-callout-badge';
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.partIdx);
        const p = Number.isFinite(idx) ? gundamParts[idx] : null;
        if (!p) return;
        const pKey = p.label ? p.label.replace('(', ':').replace(')', '') : '';
        if (pKey) {
          state.pingPartKey = pKey;
          state.pingUntil = performance.now() + 1400;
        }
        state.focusedPartLabel = p.label || p.step;
        const focusCenter = p.homeBoxCenter.clone();
        const viewDir = camera.position.clone().sub(controls.target).normalize();
        startCameraTransition(focusCenter, focusCenter.clone().addScaledVector(viewDir, 2.35), false);
        renderWorkshopExplainBar('raycast_focus');
      });
      labelsLayer.appendChild(el);
      labelPool.push(el);
    }

    let svgPaths = `<defs>
      <marker id="cadArrowTip" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
        <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#F08224"/>
      </marker>
    </defs>`;

    for (let i = 0; i < labelPool.length; i++) {
      const el = labelPool[i];
      if (i >= ordered.length) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      const item = ordered[i];
      const p = item.part;
      const hex = getRunnerHex(p.runner);
      const seqTag = CIRCLED_NUM[p.seqOrder || 1] || '';
      const cacheKey = `${p.step}|${p.label}|${seqTag}|${hex}|${isNarrow ? 1 : 0}`;

      if (el.style.display !== 'inline-flex') {
        el.style.display = 'inline-flex';
      }
      if (el._cachedKey !== cacheKey) {
        el._cachedKey = cacheKey;
        el.dataset.partIdx = String(gundamParts.indexOf(p));
        el.innerHTML = `<span class="seq-mini">${seqTag}</span><span class="swatch-dot" style="background:${escapeHtml(hex)}"></span><span>${escapeHtml(p.label)}</span>`;
        el._cachedWidth = el.offsetWidth || badgeEstW;
      }
      const actualW = el._cachedWidth || badgeEstW;

      let badgeX, edgeX, elbowX;
      if (item.side === 'left') {
        badgeX = marginX;
        edgeX = badgeX + actualW;
        elbowX = Math.min(edgeX + shelfLen, item.ax - 12);
        if (elbowX < edgeX + 4) elbowX = edgeX + 4;
      } else {
        badgeX = w - marginX - actualW;
        edgeX = badgeX;
        elbowX = Math.max(edgeX - shelfLen, item.ax + 12);
        if (elbowX > edgeX - 4) elbowX = edgeX - 4;
      }
      const nextTransform = `translate(${badgeX.toFixed(1)}px, ${item.ly.toFixed(1)}px) translate(0, -50%)`;
      if (el._cachedTransform !== nextTransform) {
        el._cachedTransform = nextTransform;
        el.style.transform = nextTransform;
      }

      const dx = item.ax - elbowX;
      const dy = item.ay - item.ly;
      const dist = Math.hypot(dx, dy) || 1;
      const endX = dist > 10 ? item.ax - (dx / dist) * 6 : item.ax;
      const endY = dist > 10 ? item.ay - (dy / dist) * 6 : item.ay;

      const pathD = `M ${edgeX.toFixed(1)} ${item.ly.toFixed(1)} L ${elbowX.toFixed(1)} ${item.ly.toFixed(1)} L ${endX.toFixed(1)} ${endY.toFixed(1)}`;
      svgPaths += `<path d="${pathD}" fill="none" stroke="rgba(9,11,16,0.72)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
      svgPaths += `<path d="${pathD}" fill="none" stroke="rgba(240,130,36,0.86)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#cadArrowTip)"/>`;
      svgPaths += `<circle cx="${item.ax.toFixed(1)}" cy="${item.ay.toFixed(1)}" r="3.4" fill="#FFFFFF" stroke="#F08224" stroke-width="1.6"/>`;
    }

    if (leaderSvgEl) {
      const nextVb = `0 0 ${w} ${h}`;
      if (lastLeaderViewBox !== nextVb) {
        lastLeaderViewBox = nextVb;
        leaderSvgEl.setAttribute('viewBox', nextVb);
      }
      if (lastLeaderSvgMarkup !== svgPaths) {
        lastLeaderSvgMarkup = svgPaths;
        leaderSvgEl.innerHTML = svgPaths;
      }
    }
  }

  function handleResize() {
    if (viewportEl && webglReady && renderer) {
      const rect = viewportEl.getBoundingClientRect();
      const w = Math.max(260, rect.width);
      const h = Math.max(220, rect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      controls.rotateSpeed = w < 560 ? 0.78 : 0.88;
      markSceneDirty(2);
    }
    syncTabSlider();
  }
  window.addEventListener('resize', () => {
    handleResize();
    renderStudioImmediate();
  });
  attachViewportResizeObserver(viewportEl, () => {
    handleResize();
    renderStudioImmediate();
  });

  // --------------------------------------------------------------------------
  // WORKSHOP CONSOLE, SWITCHES, EXPLAIN BAR, RETURN BANNER & 3D DECAL HUD
  // --------------------------------------------------------------------------
  const elTimelineList = document.getElementById('timelineList');
  const elStepBadge = document.getElementById('stepCodeBadge');
  const elStepTitle = document.getElementById('stepTitleText');
  const elStepDesc = document.getElementById('stepDescText');
  const elLrWarning = document.getElementById('lrWarningBanner');
  const elStepRunnersBreakdown = document.getElementById('stepRunnersBreakdown');
  const elStudioMicroBox = document.getElementById('studioMicroStepsBox');
  const elProgressSlider = document.getElementById('animProgressSlider');
  const elProgressPct = document.getElementById('animProgressPct');
  const elPhaseHint = document.getElementById('animPhaseHint');
  const elPlayPauseBtn = document.getElementById('btnPlayPause');
  const elStepCounter = document.getElementById('stepCounterText');
  const elDoneStepCheckbox = document.getElementById('chkStepCompleted');
  const elNotesInput = document.getElementById('builderNotesInput');
  const elSaveStatus = document.getElementById('cloudSaveStatus');
  const elAuthBtn = document.getElementById('btnGoogleAuth');
  const elSaveCloudBtn = document.getElementById('btnSaveProgress');
  const elIframeOpenLink = document.getElementById('iframePopupFallback');
  const elSectionJump = document.getElementById('selSectionJump');

  const elExplainBar = document.getElementById('workshopExplainBar');
  const elExplainCode = document.getElementById('workshopExplainCode');
  const elExplainTitle = document.getElementById('workshopExplainTitle');
  const elExplainSwatches = document.getElementById('workshopExplainSwatches');
  const elExplainMeta = document.getElementById('workshopExplainMeta');
  const elExplainDesc = document.getElementById('workshopExplainDesc');

  const elFullKitBanner = document.getElementById('fullKitReturnBanner');
  const elFullKitSavedText = document.getElementById('fullKitSavedStepText');
  const elBtnReturnAssemble = document.getElementById('btnReturnToActiveStep');
  const elBtnReturnAssembleLbl = document.getElementById('btnReturnToActiveStepLabel');
  const elDecalPassHud = document.getElementById('decalPassHudBar');

  function renderWorkshopExplainBar(topic = state.explainTopic) {
    if (elExplainBar) elExplainBar.hidden = false;
    state.explainTopic = topic;
    const curItem = state.timeline[state.currentIndex];
    const info = resolveWorkshopExplanation(topic, {
      currentStep: getActiveBuildStepId(),
      isCombineStep: Boolean(curItem?.isCombineStep || COMBINE_ANIMATIONS[curItem?.step]),
      activeDecalZone: state.activeDecalZone,
      cinemaShowRunnerCuts: state.cinemaShowRunnerCuts,
      focusedPartLabel: state.focusedPartLabel
    });

    if (elExplainCode) elExplainCode.textContent = info.code;
    if (elExplainTitle) elExplainTitle.textContent = info.title;
    if (elExplainDesc) elExplainDesc.textContent = info.desc;
    if (elExplainSwatches) {
      elExplainSwatches.innerHTML = (info.swatches || []).map(
        (s) => `<span class="explain-swatch-tag"><span class="swatch-dot" style="background:${escapeHtml(s.hex)}"></span>${escapeHtml(s.label)}</span>`
      ).join('');
    }
    if (elExplainMeta) {
      const stageTag = state.stageMode === 'assemble'
        ? `Lắp ${getActiveBuildStepId()}`
        : state.stageMode === 'fullkit'
          ? `FullKit (giữ ${getActiveBuildStepId()})`
          : state.stageMode === 'decal_pass'
            ? `Decal ${state.activeDecalZone}`
            : 'Phim 3D';
      const colorTag = state.colorMode === 'gray_cad' ? 'Xám CAD' : 'Sơn GK';
      const decalTag = state.decalMode === 'none'
        ? 'Ko Decal'
        : state.decalMode === 'batch_end'
          ? 'Dán 1 Lượt'
          : 'Decal Bước';
      const xrayTag = state.xrayMode === 'ghost'
        ? 'X-Ray Mờ'
        : state.xrayMode === 'frame_only'
          ? 'Lộ Khung'
          : 'Giáp Đủ';
      elExplainMeta.textContent = `[${stageTag}] • [${colorTag}] • [${decalTag}] • [${xrayTag}]`;
    }
  }

  function updateFullKitReturnBannerUI() {
    if (!elFullKitBanner) return;
    const show = state.stageMode === 'fullkit';
    elFullKitBanner.hidden = !show;
    if (!show) return;
    const item = state.timeline[state.currentIndex];
    const stepId = item ? item.step : '1-1';
    const seqStr = String(state.currentIndex + 1).padStart(2, '0');
    const routeLbl = state.routeMode === 'orig' ? 'Sách Gốc (orig)' : '96 Bước Ít Đổi Vỉ (smart)';
    if (elFullKitSavedText) {
      elFullKitSavedText.textContent =
        `Đang xem trước RX-93 Hoàn Chỉnh — Lộ trình ${routeLbl} vẫn giữ nguyên tại #${seqStr}/96 • Bước ${stepId}`;
    }
    if (elBtnReturnAssembleLbl) {
      elBtnReturnAssembleLbl.textContent = `Quay lại Bước ${stepId}`;
    }
  }

  function render3DDecalPassHudUI() {
    if (!elDecalPassHud) return;
    const active = state.activeTab === 'studio' && state.stageMode === 'decal_pass';
    if (!active) {
      elDecalPassHud.hidden = true;
      // Unmount inner controls when leaving decal_pass or switching to Sách 2D so [data-decal-zone-check] is strictly unique in Sách 2D
      elDecalPassHud.innerHTML = '';
      return;
    }
    elDecalPassHud.hidden = false;
    const zone = MASTER_DECAL_ZONES.find((z) => z.id === state.activeDecalZone) || MASTER_DECAL_ZONES[0];
    const isZoneDone = state.decalZonesDone.has(zone.id);
    const decalNums = Array.isArray(zone.decalNumbers) ? zone.decalNumbers.join(', ') : String(zone.decalNumbers || '');

    const pillsHTML = MASTER_DECAL_ZONES.map((z) => {
      const done = state.decalZonesDone.has(z.id);
      const isCur = z.id === zone.id;
      return `<button type="button" class="dz-pill-btn ${isCur ? 'is-active' : ''} ${done ? 'is-done' : ''}" data-3d-decal-zone="${escapeHtml(z.id)}" aria-pressed="${isCur}">
        <span>${done ? '✓ ' : ''}${escapeHtml(z.id)}</span>
      </button>`;
    }).join('');

    elDecalPassHud.innerHTML = `
      <div class="decal-pass-top">
        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0">
          <span class="mech-code" style="color:#6EE7B7;border-color:rgba(16,185,129,0.5)">${escapeHtml(zone.id)} • ${state.decalZonesDone.size}/10 TRẠM</span>
          <strong style="font-size:12px;color:#ECFDF5">${escapeHtml(zone.title)}</strong>
          <span style="font-family:var(--font-mono);font-size:10.5px;color:#A7F3D0">Tem: ${escapeHtml(decalNums)}</span>
        </div>
        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:5px">
          <label class="check-inline" style="color:#ECFDF5">
            <input type="checkbox" data-decal-zone-check="${escapeHtml(zone.id)}" data-3d-decal-zone-check="${escapeHtml(zone.id)}" ${isZoneDone ? 'checked' : ''}>
            <span>Đã dán ${escapeHtml(zone.id)}</span>
          </label>
          <button type="button" class="btn btn-sm" data-zoom-orig-key="${escapeHtml(zone.sheetRef || 'runners_d')}" data-zoom-orig-title="Tờ Decal Nước Gốc #1–181 (runners_d)">
            ${ic('zoom')}<span>Tờ Decal</span>
          </button>
          <button type="button" class="btn btn-sm" data-return-2d-master="${escapeHtml(zone.id)}">
            ${ic('book')}<span>Phụ lục #97 2D</span>
          </button>
          <button type="button" class="btn btn-sm btn-primary" data-exit-decal-pass="1">
            <span>Về Bước ${escapeHtml(getActiveBuildStepId())}</span>
          </button>
        </div>
      </div>
      <div class="decal-pass-zones">${pillsHTML}</div>
    `;
  }

  elDecalPassHud?.addEventListener('click', (e) => {
    const zBtn = e.target.closest('[data-3d-decal-zone]');
    if (zBtn) {
      const zid = zBtn.getAttribute('data-3d-decal-zone');
      if (zid && VALID_DECAL_ZONE_SET.has(zid)) {
        state.activeDecalZone = zid;
        sync3DDecalEngine(performance.now() * 0.0042);
        focusCameraOnDecalZone(zid, false);
        render3DDecalPassHudUI();
        renderWorkshopExplainBar('stage_decal_pass');
        persistLocalState();
      }
      return;
    }
    const zoomSheet = e.target.closest('[data-zoom-orig-key]');
    if (zoomSheet) {
      openOrigManualZoom(zoomSheet.dataset.zoomOrigKey, zoomSheet.dataset.zoomOrigTitle);
      return;
    }
    const back2d = e.target.closest('[data-return-2d-master]');
    if (back2d) {
      const zid = back2d.getAttribute('data-return-2d-master') || state.activeDecalZone;
      switchMainTab('manual2d', { skipAutoScroll: true });
      buildContinuous2DPDF();
      const card = elPdf2dStack?.querySelector(`[data-decal-zone-card="${zid}"]`);
      if (card) card.scrollIntoView({ behavior: 'instant', block: 'start' });
      else scrollTo2DPDFElement('decalMasterPanel');
      return;
    }
    const exitBtn = e.target.closest('[data-exit-decal-pass]');
    if (exitBtn) {
      setStageMode('assemble');
    }
  });

  elDecalPassHud?.addEventListener('change', (e) => {
    const chk = e.target.closest('[data-decal-zone-check]');
    if (chk) {
      const zid = chk.dataset.decalZoneCheck;
      setDecalZoneDone(zid, chk.checked);
    }
  });

  function syncWorkshopSwitchesUI() {
    const effStage = state.cinemaMode ? 'cinema' : state.stageMode;

    document.querySelectorAll('[data-stage-mode]').forEach((btn) => {
      const m = btn.dataset.stageMode;
      const active = m === effStage;
      btn.classList.toggle('is-active', active && !(m === 'cinema' && state.recording));
      if (m === 'cinema') {
        btn.classList.toggle('is-cinema-live', active && state.recording);
      }
      btn.setAttribute('aria-pressed', String(active));
    });

    // Color switches
    const isCad = state.colorMode === 'gray_cad';
    const btnWColor = document.getElementById('btnWorkshopColor');
    if (btnWColor) {
      btnWColor.classList.toggle('is-active', isCad);
      btnWColor.classList.toggle('is-on', isCad);
      btnWColor.setAttribute('aria-pressed', String(isCad));
    }
    document.getElementById('btnToggleColorMode')?.classList.toggle('is-on', isCad);
    document.querySelectorAll('[data-color-mode]').forEach((btn) => {
      const active = btn.dataset.colorMode === state.colorMode;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    // X-Ray switches
    const isXrayOn = state.xrayMode !== 'off';
    const btnWXray = document.getElementById('btnWorkshopXray');
    if (btnWXray) {
      btnWXray.classList.toggle('is-active', isXrayOn);
      btnWXray.classList.toggle('is-on', isXrayOn);
      btnWXray.setAttribute('aria-pressed', String(isXrayOn));
    }
    document.getElementById('btnToggleXray')?.classList.toggle('is-on', isXrayOn);
    document.querySelectorAll('[data-xray-mode]').forEach((btn) => {
      const active = btn.dataset.xrayMode === state.xrayMode;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    // Decal mode switches (both 3D console and Sách 2D toolbar!)
    document.querySelectorAll('[data-decal-mode]').forEach((btn) => {
      const active = btn.dataset.decalMode === state.decalMode;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const decOn = state.decalMode !== 'none';
    const btnCinMenuDecal = document.getElementById('btnCinemaMenuDecal');
    if (btnCinMenuDecal) {
      btnCinMenuDecal.classList.toggle('is-on', decOn);
      btnCinMenuDecal.setAttribute('aria-checked', String(decOn));
    }
    const elCinMenuDecalSub = document.getElementById('cinemaMenuDecalSub');
    if (elCinMenuDecalSub) {
      elCinMenuDecalSub.textContent = state.decalMode === 'step'
        ? 'Đang chọn: Decal Theo Bước (44 tem)'
        : state.decalMode === 'batch_end'
          ? 'Đang chọn: Lắp Thô Xong Dán 1 Lượt (#181 mắt kín)'
          : 'Đang chọn: Không Decal (Clean Build)';
    }
    const btnCinDecal = document.getElementById('btnCinemaDecal');
    if (btnCinDecal) {
      const lbl = state.decalMode === 'step' ? 'Decal: Bước' : state.decalMode === 'batch_end' ? 'Decal: 1 Lượt' : 'Decal: Tắt';
      btnCinDecal.innerHTML = `${ic('bolt')}<span>${lbl}</span>`;
    }

    // Scope, Isolate, Labels, 12 Funnel, Cinema Runner Cuts
    const btnScope = document.getElementById('btnWorkshopScope');
    if (btnScope) {
      btnScope.classList.toggle('is-active', state.subAssemblyOnly);
      btnScope.classList.toggle('is-on', state.subAssemblyOnly);
      btnScope.setAttribute('aria-pressed', String(state.subAssemblyOnly));
    }
    const btnSubMenu = document.getElementById('btnToggleSubAssembly');
    if (btnSubMenu) {
      btnSubMenu.classList.toggle('is-on', state.subAssemblyOnly);
      btnSubMenu.setAttribute('aria-checked', String(state.subAssemblyOnly));
    }

    const btnIso = document.getElementById('btnWorkshopIsolate');
    if (btnIso) {
      btnIso.classList.toggle('is-active', state.isolateStep);
      btnIso.classList.toggle('is-on', state.isolateStep);
      btnIso.setAttribute('aria-pressed', String(state.isolateStep));
    }
    document.getElementById('btnToggleIsolate')?.classList.toggle('is-on', state.isolateStep);

    const btnLbl = document.getElementById('btnToggleLabels');
    if (btnLbl) {
      btnLbl.classList.toggle('is-active', state.showLabels);
      btnLbl.classList.toggle('is-on', state.showLabels);
      btnLbl.setAttribute('aria-pressed', String(state.showLabels));
    }
    const btnLblMenu = document.getElementById('btnToggleLabelsMenu');
    if (btnLblMenu) {
      btnLblMenu.classList.toggle('is-on', state.showLabels);
      btnLblMenu.setAttribute('aria-checked', String(state.showLabels));
    }

    const btnFunnel = document.getElementById('btnToggleFunnel');
    if (btnFunnel) {
      btnFunnel.classList.toggle('is-active', state.funnelAttack);
      btnFunnel.classList.toggle('is-on', state.funnelAttack);
      btnFunnel.setAttribute('aria-pressed', String(state.funnelAttack));
    }
    document.getElementById('btnToggleFunnelMenu')?.classList.toggle('is-on', state.funnelAttack);

    // Synchronize all 3 runner-cuts controls (toolbar + HUD + popover)
    document.querySelectorAll('[data-cinema-runner-cuts], #btnCinemaMenuRunnerCuts').forEach((btn) => {
      const on = Boolean(state.cinemaShowRunnerCuts);
      btn.classList.toggle('is-on', on);
      if (btn.classList.contains('mech-switch')) {
        btn.classList.toggle('is-active', on);
      }
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-checked', String(on));
    });
    const elHudCuts = document.getElementById('btnCinemaHudRunnerCuts');
    if (elHudCuts) {
      elHudCuts.innerHTML = `${ic('scissors')}<span>✂ Cắt Vỉ: ${state.cinemaShowRunnerCuts ? 'Bật' : 'Tắt'}</span>`;
    }
    const elMenuCutsSub = document.getElementById('cinemaRunnerCutsSub');
    if (elMenuCutsSub) {
      elMenuCutsSub.textContent = state.cinemaShowRunnerCuts
        ? 'Đang BẬT — Hiện giá vỉ Side-Rack & vòng cắt kìm'
        : 'Đang TẮT — Timelapse thuần đóng khớp nhanh';
    }

    const elColorHint = document.getElementById('displayColorHint');
    if (elColorHint) {
      elColorHint.textContent = state.colorMode === 'gray_cad'
        ? 'Xám sơn lót Primer CAD (Mr. Surfacer 1000) giúp soi rõ đường rãnh & góc vát 48°.'
        : 'Sơn GK chuẩn 7 tông màu thực tế của RX-93 Double Fin Funnel.';
    }

    const elOptDot = document.getElementById('studioOptionsDot');
    if (elOptDot) {
      const hasCustomDisplay =
        state.colorMode !== 'verified' ||
        state.xrayMode !== 'off' ||
        state.decalMode !== 'step' ||
        !state.subAssemblyOnly ||
        state.isolateStep ||
        !state.showLabels ||
        state.funnelAttack ||
        !state.cinemaShowRunnerCuts;
      elOptDot.hidden = !hasCustomDisplay;
    }

    document.getElementById('btnModeSmart')?.classList.toggle('active', state.routeMode === 'smart');
    document.getElementById('btnModeOrig')?.classList.toggle('active', state.routeMode === 'orig');

    updateFullKitReturnBannerUI();
    render3DDecalPassHudUI();
  }

  // Unified non-destructive Stage Mode Transition Machine
  function setStageMode(nextMode, opts = {}) {
    closeCinemaPopover();
    closeStudioPopover();

    if (nextMode === 'cinema') {
      startCinemaMode('full', false);
      return;
    }

    if (state.cinemaMode) {
      stopCinemaMode({ skipStageRestore: true });
    }

    const validMode = ['assemble', 'fullkit', 'decal_pass'].includes(nextMode) ? nextMode : 'assemble';
    state.stageMode = validMode;
    state.stageViewMode = validMode;

    if (validMode === 'fullkit') {
      // STRICT NON-MUTATION: never mutate currentIndex, routeMode, subAssemblyOnly, or isolateStep!
      state.playing = false;
      updatePlayButtonUI();
      sync3DDecalEngine();
      focusCameraForCurrentStep(Boolean(opts.immediateCam));
      renderStudioImmediate();
      syncWorkshopSwitchesUI();
      if (!opts.silentExplain) renderWorkshopExplainBar('stage_fullkit');
      persistLocalState();
      return;
    }

    if (validMode === 'decal_pass') {
      if (opts.zoneId && VALID_DECAL_ZONE_SET.has(opts.zoneId)) {
        state.activeDecalZone = opts.zoneId;
      }
      state.playing = false;
      updatePlayButtonUI();
      if (opts.autoBatchEnd) {
        setDecalMode('batch_end', { silentExplain: true, skipPersist: true });
      } else {
        sync3DDecalEngine(performance.now() * 0.0042);
      }
      focusCameraOnDecalZone(state.activeDecalZone, Boolean(opts.immediateCam));
      renderStudioImmediate();
      syncWorkshopSwitchesUI();
      if (!opts.silentExplain) renderWorkshopExplainBar('stage_decal_pass');
      persistLocalState();
      return;
    }

    // validMode === 'assemble'
    sync3DDecalEngine();
    focusCameraForCurrentStep(Boolean(opts.immediateCam));
    prepare3DForActiveItem();
    renderStudioImmediate();
    syncWorkshopSwitchesUI();
    if (!opts.silentExplain) renderWorkshopExplainBar('stage_assemble');
    persistLocalState();
  }

  function setColorMode(nextMode, opts = {}) {
    state.colorMode = nextMode === 'gray_cad' ? 'gray_cad' : 'verified';
    sync3DColorAndXrayEngine();
    renderStudioImmediate();
    syncWorkshopSwitchesUI();
    if (!opts.silentExplain) {
      renderWorkshopExplainBar(state.colorMode === 'gray_cad' ? 'color_gray_cad' : 'color_verified');
    }
    if (!opts.skipPersist) persistLocalState();
  }

  function setXrayMode(nextMode, opts = {}) {
    state.xrayMode = ['off', 'ghost', 'frame_only'].includes(nextMode) ? nextMode : 'off';
    sync3DColorAndXrayEngine();
    renderStudioImmediate();
    syncWorkshopSwitchesUI();
    if (!opts.silentExplain) {
      renderWorkshopExplainBar(`xray_${state.xrayMode}`);
    }
    if (!opts.skipPersist) persistLocalState();
  }

  function refreshAllHydrated2DSheetsForDecalMode() {
    if (!elPdf2dStack) return;
    elPdf2dStack.querySelectorAll('.pdf-sheet[data-step-id][data-rendered="1"]').forEach((sheetEl) => {
      const stepId = sheetEl.dataset.stepId;
      const stObj = STEP_BY_ID.get(stepId);
      if (!stObj) return;
      const diagBox = sheetEl.querySelector('.diagram-2d-box');
      if (diagBox) {
        diagBox.innerHTML = render2DAssemblyDiagramSVG(stObj, VERIFIED_RUNNERS, { decalMode: state.decalMode });
      }
      const bannerSlot = sheetEl.querySelector('.step2d-decal-slot');
      if (bannerSlot) {
        bannerSlot.innerHTML = renderStep2DDecalBannerHTML(stObj, state.decalMode);
      }
    });
    const zoomDlg = document.getElementById('svg2DZoomModal');
    if (zoomDlg && zoomDlg.open && state.active2DZoomStepId) {
      const stObj = STEP_BY_ID.get(state.active2DZoomStepId);
      if (stObj) {
        document.getElementById('svg2DZoomBody').innerHTML = `
          <div class="svg-paper-frame" style="cursor:default">${render2DAssemblyDiagramSVG(stObj, VERIFIED_RUNNERS, { decalMode: state.decalMode })}</div>
          <div style="margin-top:12px">${renderMicroStepsStripHTML(stObj, VERIFIED_RUNNERS)}</div>
        `;
      }
    }
    if (state.quickRefOpen && state.quickRefMode === '2d') {
      renderQuickRefPane();
    }
  }

  function setDecalMode(nextMode, opts = {}) {
    const mode = ['step', 'none', 'batch_end'].includes(nextMode) ? nextMode : 'step';
    state.decalMode = mode;
    sync3DDecalEngine(performance.now() * 0.0042);
    renderStudioImmediate();
    refreshAllHydrated2DSheetsForDecalMode();
    syncWorkshopSwitchesUI();
    if (!opts.silentExplain) {
      renderWorkshopExplainBar(`decal_${mode}`);
    }
    if (!opts.skipPersist) persistLocalState();
  }

  function setCinemaRunnerCuts(nextVal, opts = {}) {
    state.cinemaShowRunnerCuts = Boolean(nextVal);
    syncWorkshopSwitchesUI();
    if (state.activeTab === 'studio' && webglReady && renderer) {
      renderStudioImmediate();
    }
    if (!opts.silentExplain) {
      renderWorkshopExplainBar(state.cinemaShowRunnerCuts ? 'runner_cuts_on' : 'runner_cuts_off');
    }
    if (!opts.skipPersist) persistLocalState();
  }

  function setDecalZoneDone(zoneId, isDone) {
    if (!VALID_DECAL_ZONE_SET.has(zoneId)) return;
    if (isDone) state.decalZonesDone.add(zoneId);
    else state.decalZonesDone.delete(zoneId);

    // Sync 2D Master Decal Panel checkboxes, card borders, and progress counters
    document.querySelectorAll(`[data-decal-zone-check="${zoneId}"]`).forEach((chk) => {
      chk.checked = Boolean(isDone);
    });
    document.querySelectorAll(`[data-decal-zone-card="${zoneId}"]`).forEach((card) => {
      card.classList.toggle('is-done', Boolean(isDone));
    });
    const doneCount = state.decalZonesDone.size;
    document.querySelectorAll('[data-decal-progress]').forEach((el) => {
      el.textContent = `${doneCount}/10`;
    });
    document.querySelectorAll('[data-decal-done-count]').forEach((el) => {
      el.textContent = `${doneCount}/10`;
    });
    const fill2d = document.getElementById('decalMasterProgressFill');
    if (fill2d) {
      fill2d.style.width = `${Math.round((doneCount / 10) * 100)}%`;
    }
    if (state.activeTab === 'studio' && state.stageMode === 'decal_pass') {
      render3DDecalPassHudUI();
    }
    persistLocalState();
  }

  // --------------------------------------------------------------------------
  // STEP DETAILS, TIMELINE & STEP SELECTION
  // --------------------------------------------------------------------------
  function extractDetailedSteps(stepObj) {
    if (Array.isArray(stepObj.microSteps) && stepObj.microSteps.length) {
      return stepObj.microSteps.map((ms, idx) => {
        if (typeof ms === 'string') return { num: idx + 1, title: `Thao tác ${idx + 1}`, text: ms, parts: [] };
        return {
          num: ms.order || ms.num || idx + 1,
          title: ms.title || ms.label || `Thao tác ${idx + 1}`,
          text: ms.desc || ms.text || ms.action || '',
          parts: Array.isArray(ms.parts) ? ms.parts : []
        };
      });
    }
    const desc = String(stepObj.desc || stepObj.title || '').trim();
    const clauses = desc
      .split(/[;.]\s+|\s+rồi\s+|,\s+(?=(?:kẹp|lắp|gắn|ốp|đậy|khóa|cài|ráp|gài|ghép|đóng|nối|treo|cắm))/i)
      .map((s) => s.trim().replace(/\.$/, ''))
      .filter(Boolean);
    const allParts = Array.isArray(stepObj.parts) ? stepObj.parts : [];
    if (clauses.length >= 2) {
      const chunkSize = Math.max(1, Math.ceil(allParts.length / clauses.length));
      return clauses.slice(0, 4).map((cl, i) => ({
        num: i + 1,
        title: `Bước con ${i + 1}`,
        text: cl,
        parts: allParts.slice(i * chunkSize, (i + 1) * chunkSize)
      }));
    }
    return [{ num: 1, title: 'Ráp theo hướng dẫn', text: desc || 'Căn đúng chiều chốt khóa và ép khớp nhẹ tay.', parts: allParts }];
  }

  function renderStudioMicroListHTML(stepObj) {
    const rows = extractDetailedSteps(stepObj);
    return `<div class="studio-micro-list">${rows.map((r) => {
      const chips = (r.parts || []).map((raw) => {
        const rr = Array.isArray(raw) ? raw[0] : (raw.runner || raw.r || '');
        const nn = Array.isArray(raw) ? raw[1] : (raw.part ?? raw.num ?? raw.p ?? '');
        const qq = Array.isArray(raw) ? raw[2] : (raw.qty ?? raw.q ?? 1);
        if (!rr) return '';
        return `<span class="part-pill" style="display:inline-flex;align-items:center;gap:4px">
          <span class="swatch-dot" style="background:${escapeHtml(getRunnerHex(rr))}"></span>${escapeHtml(rr)}${escapeHtml(circledNum(nn))}${qq > 1 ? ` <strong>×${escapeHtml(qq)}</strong>` : ''}
        </span>`;
      }).join('');
      return `<div class="studio-micro-row">
        <span class="studio-micro-num">${escapeHtml(r.num)}</span>
        <div class="studio-micro-body">
          <div class="studio-micro-title">${escapeHtml(r.title)}</div>
          ${r.text ? `<p class="studio-micro-text">${escapeHtml(r.text)}</p>` : ''}
          ${chips ? `<div class="studio-micro-chips">${chips}</div>` : ''}
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  function renderTimelineSidebar() {
    if (!elTimelineList) return;
    elTimelineList.innerHTML = '';
    const secFilter = state.sectionJump;
    let lastSecId = null;

    state.timeline.forEach((item, idx) => {
      if (secFilter !== 'all' && String(item.secId) !== secFilter) return;

      if (secFilter === 'all' && item.secId !== lastSecId) {
        lastSecId = item.secId;
        const hdr = document.createElement('div');
        hdr.className = 'timeline-station-hdr';
        hdr.title = `Mục ${item.secId}: ${item.secName}`;
        hdr.innerHTML = `<span class="st-code">MỤC ${escapeHtml(item.secId)}</span><span>${escapeHtml(item.secName)}</span>`;
        elTimelineList.appendChild(hdr);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = idx === state.currentIndex;
      const isDone = state.completedSteps.has(item.id);
      const seqTag = `#${String(idx + 1).padStart(2, '0')}`;
      btn.className = `timeline-item ${item.isCombineStep ? 'is-combine' : ''} ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`;
      btn.title = `${seqTag} • Bước ${item.step}: ${item.title}`;
      btn.dataset.step = item.step;
      btn.dataset.stepId = item.step;
      btn.dataset.stepSelect = item.step;
      btn.innerHTML = `
        <span class="tl-code">${isDone ? '✓ ' : ''}${seqTag} • ${escapeHtml(item.step)}</span>
        <span class="tl-title">${escapeHtml(item.title)}</span>
      `;
      btn.addEventListener('click', () => {
        if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
        selectStepIndex(idx, true);
      });
      elTimelineList.appendChild(btn);
    });

    const activeEl = elTimelineList.querySelector('.is-active');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  }

  function renderActiveStepDetails() {
    const item = state.timeline[state.currentIndex];
    if (!item) return;

    const seqNum = String(state.currentIndex + 1).padStart(2, '0');
    elStepCounter.textContent = `${state.currentIndex + 1} / ${state.timeline.length}`;
    elDoneStepCheckbox.checked = state.completedSteps.has(item.id);

    elStepBadge.textContent = `#${seqNum} / 96 • BƯỚC ${item.step}${item.qtyMult ? ' (' + item.qtyMult + ')' : ''}`;
    elStepBadge.className = item.isCombineStep ? 'code-badge is-accent' : 'code-badge';
    elStepTitle.textContent = item.title;
    elStepDesc.textContent = item.desc;
    elLrWarning.hidden = !item.lr_warning;

    const wf = item.wfMeta;
    if (wf && wf.runnersBreakdown && wf.runnersBreakdown.length > 0) {
      elStepRunnersBreakdown.innerHTML = wf.runnersBreakdown.map((rb) => {
        const statusBadge = rb.isRetire
          ? '<span class="runner-status-pill is-retire">Cắt hết → Vứt vỏ</span>'
          : rb.status === 'keep'
            ? '<span class="runner-status-pill is-keep">Đang cầm sẵn</span>'
            : rb.status === 'desk'
              ? '<span class="runner-status-pill">Sẵn trên bàn</span>'
              : '<span class="runner-status-pill is-pick">+ Lấy từ hộp</span>';
        return `<div class="step-runner-row">
          <div class="step-runner-top">
            <span class="step-runner-id">
              <span class="swatch-dot" style="background:${escapeHtml(getRunnerHex(rb.runner))}"></span>
              <span class="runner-code-tag">${escapeHtml(rb.runner)}</span>
              <span class="runner-name-sub">${escapeHtml(rb.runnerName)}</span>
            </span>
            ${statusBadge}
          </div>
          <div class="step-runner-parts">
            ${rb.parts.map((x) => `<button type="button" class="part-pill" data-ping-part="${escapeHtml(rb.runner)}:${escapeHtml(x.num)}" title="Bấm để nhấp nháy part ${escapeHtml(rb.runner)}(${escapeHtml(x.num)}) trên mô hình 3D">${escapeHtml(rb.runner)}(${escapeHtml(x.num)}) <strong>×${escapeHtml(x.qty)}</strong></button>`).join('')}
          </div>
        </div>`;
      }).join('');
    } else if (item.parts && item.parts.length > 0) {
      const byRunner = new Map();
      for (const [r, num, qty] of item.parts) {
        if (!byRunner.has(r)) byRunner.set(r, []);
        byRunner.get(r).push({ num, qty });
      }
      elStepRunnersBreakdown.innerHTML = [...byRunner.entries()].map(([r, pList]) => {
        const rm = VERIFIED_RUNNERS[r] || { color: '#cbd5e1', name: '' };
        return `<div class="step-runner-row">
          <div class="step-runner-top">
            <span class="step-runner-id">
              <span class="swatch-dot" style="background:${escapeHtml(rm.color)}"></span>
              <span class="runner-code-tag">${escapeHtml(r)}</span>
              <span class="runner-name-sub">${escapeHtml(rm.name)}</span>
            </span>
          </div>
          <div class="step-runner-parts">
            ${pList.map((x) => `<button type="button" class="part-pill" data-ping-part="${escapeHtml(r)}:${escapeHtml(x.num)}">${escapeHtml(r)}(${escapeHtml(x.num)}) <strong>×${escapeHtml(x.qty)}</strong></button>`).join('')}
          </div>
        </div>`;
      }).join('');
    } else {
      elStepRunnersBreakdown.innerHTML = `<div class="combine-note"><strong>Bước Hợp Thể Cụm Đã Lắp</strong> — Không cắt thêm part mới. Dùng các cụm vừa hoàn thiện ráp lại theo hoạt ảnh 3D.</div>`;
    }

    elStudioMicroBox.innerHTML = renderStudioMicroListHTML(item);

    elStepRunnersBreakdown.querySelectorAll('[data-ping-part]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.pingPartKey = btn.dataset.pingPart;
        state.pingUntil = performance.now() + 1400;
        showToast(`Đang nhấp nháy part ${btn.dataset.pingPart.replace(':', '(')}) trên sân khấu 3D`);
      });
    });

    const btnCompNext = document.getElementById('btnCompleteAndNext');
    const lblCompNext = document.getElementById('btnCompleteAndNextLabel');
    if (btnCompNext && lblCompNext) {
      const isLast = state.currentIndex >= state.timeline.length - 1;
      const isDone = state.completedSteps.has(item.id);
      btnCompNext.classList.toggle('is-completed-last', isLast && isDone);
      lblCompNext.textContent = isLast
        ? (isDone ? `Đã hoàn tất bước cuối ${item.step}` : `Hoàn tất bước cuối ${item.step}`)
        : (isDone ? `Đã lắp ${item.step} • Tiếp tục` : 'Đã lắp & Tiếp tục');
    }

    updateProgressReadout();
    updateFullKitReturnBannerUI();
    if (state.quickRefOpen) {
      renderQuickRefPane();
    }
  }

  function updateProgressReadout() {
    const pct = Math.round(state.progress * 100);
    if (elProgressSlider) elProgressSlider.value = String(pct);
    if (elProgressPct) elProgressPct.textContent = `${pct}%`;
    const item = state.timeline[state.currentIndex];
    if (!item) return;

    if (elPhaseHint) {
      const mSteps = item.microSteps || [];
      const runnersList = item.parts ? Array.from(new Set(item.parts.map((x) => x[0]))).join(', ') : '';
      if (pct < 28 && item.parts && item.parts.length > 0) {
        elPhaseHint.textContent = `✂ Tách part từ vỉ Runner 3D [${runnersList}] tại các vòng kìm cắt...`;
      } else if (pct >= 98) {
        elPhaseHint.textContent = `✓ Hoàn tất Bước ${item.step}. Kéo xoay 360° soi chi tiết hoặc bấm Tiếp.`;
      } else if (mSteps.length > 0) {
        const rel = Math.max(0, (state.progress - NIP_PHASE_END) / (1.0 - NIP_PHASE_END));
        const activeIdx = Math.min(mSteps.length - 1, Math.floor(rel * mSteps.length));
        const ms = mSteps[activeIdx];
        elPhaseHint.textContent = `⚙ Đang lắp ${CIRCLED_NUM[activeIdx + 1] || ''} ${ms.label || ms.desc || ms.title || ''}`;
      } else {
        elPhaseHint.textContent = '⚙ Đang trượt các cụm bộ phận vào khớp 3D...';
      }
      syncFloatingPhaseBadge(elPhaseHint, {
        playing: state.playing,
        stageMode: state.stageMode,
        cinemaMode: state.cinemaMode,
        pct
      });
    }
  }

  function updatePlayButtonUI() {
    if (elPlayPauseBtn) {
      elPlayPauseBtn.innerHTML = state.playing
        ? `${ic('pause')}<span>Dừng</span>`
        : `${ic('play')}<span>Phát</span>`;
    }
    syncFloatingPhaseBadge(elPhaseHint, {
      playing: state.playing,
      stageMode: state.stageMode,
      cinemaMode: state.cinemaMode,
      pct: Math.round(state.progress * 100)
    });
  }

  function selectStepIndex(newIdx, resetAnim = true, opts = {}) {
    const clamped = Math.max(0, Math.min(state.timeline.length - 1, newIdx));
    state.currentIndex = clamped;
    if (resetAnim) {
      state.stageMode = 'assemble';
      state.stageViewMode = 'assemble';
      state.progress = 0.0;
      state.playing = true;
      updatePlayButtonUI();
      sync3DDecalEngine();
    }
    // IMPORTANT: Compute camera target/pos FIRST so buildStepSprueFrame receives the current step's camera
    focusCameraForCurrentStep(Boolean(opts.immediateCam));
    prepare3DForActiveItem();
    renderStudioImmediate();
    renderTimelineSidebar();
    renderActiveStepDetails();
    syncWorkshopSwitchesUI();
    if (resetAnim && !opts.silentExplain) {
      renderWorkshopExplainBar(state.isolateStep ? 'isolate_on' : 'stage_assemble');
    }
    closeMobileDrawers();
    if (!opts.skipPersist) persistLocalState();
  }

  // --------------------------------------------------------------------------
  // TAB 2: SÁCH 2D — ABOVE-THE-FOLD BLUEPRINT + CHAPTER #97 MASTER DECAL PASS
  // --------------------------------------------------------------------------
  const elPdf2dOutline = document.getElementById('pdf2dOutlineList');
  const elPdf2dStack = document.getElementById('pdf2dPagesStack');
  const elPdf2dViewport = document.getElementById('pdf2dScrollViewport');
  const elPdf2dIndicator = document.getElementById('pdf2dPageIndicator');
  let pdf2dLazyObserver = null;
  let pdf2dSpyObserver = null;

  function renderStep2DSheetInnerHTML(wfStep) {
    const stObj = STEP_BY_ID.get(wfStep.step);
    if (!stObj) return '';
    const seqLabel = `#${String(wfStep.seq).padStart(2, '0')} / 96`;
    const stepDone = state.completedSteps.has(stObj.step);
    const isZeroPartCombine = (wfStep.totalPcs === 0) || !Array.isArray(wfStep.runnersBreakdown) || wfStep.runnersBreakdown.length === 0;
    const svg2d = render2DAssemblyDiagramSVG(stObj, VERIFIED_RUNNERS, { decalMode: state.decalMode });
    const origImgSrc = MANUAL_PACK[stObj.pageKey] || MANUAL_PACK.sec1 || '';
    const detailRows = extractDetailedSteps(stObj);

    const supplyStripHTML = renderStep2DSupplyStripHTML(wfStep, stObj);
    const decalBannerHTML = renderStep2DDecalBannerHTML(stObj, state.decalMode);

    const detailedListHTML = `<div class="paper-guide-list">${detailRows.map((r) => {
      const partPills = (r.parts || []).map((raw) => {
        const rr = Array.isArray(raw) ? raw[0] : (raw.runner || raw.r || '');
        const nn = Array.isArray(raw) ? raw[1] : (raw.part ?? raw.num ?? raw.p ?? '');
        const qq = Array.isArray(raw) ? raw[2] : (raw.qty ?? raw.q ?? 1);
        if (!rr) return '';
        return `<span class="slot-part-pill"><span class="swatch-paper" style="background:${escapeHtml(getRunnerHex(rr))}"></span>${escapeHtml(rr)}${escapeHtml(circledNum(nn))}${qq > 1 ? ` ×${escapeHtml(qq)}` : ''}</span>`;
      }).join('');
      return `<div class="paper-guide-item">
        <span class="paper-guide-num">${escapeHtml(r.num)}</span>
        <div class="paper-guide-content">
          <div class="paper-guide-title">${escapeHtml(r.title)}</div>
          ${r.text ? `<p class="paper-guide-desc">${escapeHtml(r.text)}</p>` : ''}
          ${partPills ? `<div class="paper-guide-parts">${partPills}</div>` : ''}
        </div>
      </div>`;
    }).join('')}</div>`;

    return `
      <div class="station-step-block" data-step-block="${escapeHtml(stObj.step)}">
        <header class="station-step-hdr">
          <div class="station-step-title-wrap">
            <span class="step2d-seq-pill">${escapeHtml(seqLabel)}</span>
            <span class="step2d-code-pill">BƯỚC ${escapeHtml(stObj.step)}${stObj.qtyMult ? ' (' + escapeHtml(stObj.qtyMult) + ')' : ''}</span>
            <h3 class="station-step-title">${escapeHtml(stObj.title)}</h3>
          </div>
          <div class="station-step-actions">
            <label class="paper-check">
              <input type="checkbox" data-book-step-done="${escapeHtml(stObj.step)}" ${stepDone ? 'checked' : ''}>
              <span>Đã lắp</span>
            </label>
            <button type="button" class="paper-btn-outline" data-video-step="${escapeHtml(stObj.step)}" title="Chiếu Video 3D riêng bước này">
              ${ic('film')}<span>Video 3D</span>
            </button>
            <button type="button" class="paper-btn paper-btn-accent" data-jump-step="${escapeHtml(stObj.step)}">
              ${ic('cube')}<span>Xem 3D</span>
            </button>
          </div>
        </header>

        ${supplyStripHTML}
        <div class="step2d-decal-slot">${decalBannerHTML}</div>
        ${stObj.lr_warning ? `<div class="paper-lr-alert">${ic('alert')}<span>Chú ý phân biệt đúng bên Trái (L) / Phải (R) trước khi bấm khớp!</span></div>` : ''}

        <div class="step-visual-tabs" role="tablist" aria-label="Chế độ xem hình bước ${escapeHtml(stObj.step)}">
          <button type="button" class="step-vis-btn is-active" data-step-vis="2d">${ic('layers')}<span>Bản vẽ 2D</span></button>
          <button type="button" class="step-vis-btn" data-step-vis="orig">${ic('scan')}<span>Ảnh Sách Gốc</span></button>
        </div>

        <div class="svg-paper-frame diagram-2d-box" data-vis-pane="2d" data-zoom-step-2d="${escapeHtml(stObj.step)}" title="Bấm để phóng to bản vẽ 2D">${svg2d}</div>
        <div class="svg-paper-frame" data-vis-pane="orig" hidden data-zoom-orig-key="${escapeHtml(stObj.pageKey)}" data-zoom-orig-title="Sách Gốc — Bước ${escapeHtml(stObj.step)}: ${escapeHtml(stObj.title)}" title="Bấm để phóng to trang sách gốc">
          <img src="${origImgSrc}" alt="Trang sách gốc cho bước ${escapeHtml(stObj.step)}" loading="lazy">
        </div>

        ${detailedListHTML}

        <footer class="sheet-footer">
          <span>Mục ${escapeHtml(wfStep.secId)}: ${escapeHtml(wfStep.secTitle)} • ${isZeroPartCombine ? 'Bước Hợp Thể' : `${escapeHtml(wfStep.totalPcs)} mảnh từ ${escapeHtml(wfStep.runnersBreakdown.length)} vỉ`}</span>
          <span>Bước ${escapeHtml(seqLabel)} • Đồng bộ 1-1 với Xưởng 3D</span>
        </footer>
      </div>
    `;
  }

  function renderMasterDecalPanelInnerHTML() {
    const doneCount = state.decalZonesDone.size;
    const pct = Math.round((doneCount / 10) * 100);
    const cardsHTML = MASTER_DECAL_ZONES.map((zone) => {
      const done = state.decalZonesDone.has(zone.id);
      const decalNums = Array.isArray(zone.decalNumbers) ? zone.decalNumbers.join(', ') : String(zone.decalNumbers || '');
      const stepRefs = Array.isArray(zone.stepRefs) ? zone.stepRefs.join(', ') : String(zone.stepRefs || '');
      const svgBlueprint = renderMasterDecalBlueprintSVG(zone.id, VERIFIED_RUNNERS);
      return `
        <article class="decal-zone-card ${done ? 'is-done' : ''}" data-decal-zone-card="${escapeHtml(zone.id)}">
          <div class="decal-zone-top">
            <div class="decal-zone-title-group">
              <span class="decal-zone-code">${escapeHtml(zone.id)}</span>
              <strong style="font-size:14.5px;color:#0F172A">${escapeHtml(zone.title)}</strong>
            </div>
            <label class="paper-check">
              <input type="checkbox" data-decal-zone-check="${escapeHtml(zone.id)}" ${done ? 'checked' : ''}>
              <span>Đã dán xong trạm ${escapeHtml(zone.id)}</span>
            </label>
          </div>
          <div class="decal-zone-meta">
            <span><strong>Mã tem nước:</strong> ${escapeHtml(decalNums)}</span>
            <span>•</span>
            <span><strong>Bước liên quan:</strong> ${escapeHtml(stepRefs)}</span>
          </div>
          <p class="decal-zone-tip"><strong>Mẹo tách cụm & Mark Setter/Softer:</strong> ${escapeHtml(zone.teardownTip)}</p>
          <div class="svg-paper-frame" style="cursor:default">${svgBlueprint}</div>
          <div class="decal-zone-actions">
            <button type="button" class="paper-btn-outline" data-zoom-orig-key="${escapeHtml(zone.sheetRef || 'runners_d')}" data-zoom-orig-title="Tờ Decal Nước #1–181 & Photo-Etch A47 (runners_d)">
              ${ic('zoom')}<span>Soi Tờ Decal Gốc (runners_d)</span>
            </button>
            <button type="button" class="paper-btn paper-btn-accent" data-jump-3d-zone="${escapeHtml(zone.id)}">
              ${ic('cube')}<span>Soi vị trí 3D (${escapeHtml(zone.id)})</span>
            </button>
          </div>
        </article>
      `;
    }).join('');

    return `
      <header class="decal-master-hdr">
        <div style="min-width:0;flex:1 1 280px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">
            <span class="step2d-seq-pill">CHƯƠNG #97</span>
            <span class="step2d-code-pill">PHỤ LỤC DÁN DECAL 1 LƯỢT (10 TRẠM DZ-01 → DZ-10)</span>
          </div>
          <h2 style="margin:0 0 4px;font-size:19px;font-weight:800;color:#0F172A">Sơ Đồ Tổng Thể Dán Decal Nước Sau Khi Lắp Thô Xong</h2>
          <p style="margin:0;font-size:12.5px;color:#334155;line-height:1.5">
            Sách giấy gốc không in trang tổng hợp vị trí dán 181 mã decal nước. Phụ lục #97 chia toàn thân RX-93 & 12 Fin Funnel thành <strong>10 Trạm Cụm Lớn (DZ-01 → DZ-10)</strong> để tháo rời từng cụm lớn, chấm <em>Mr. Mark Setter / Softer</em>, dán đồng loạt không bị lệch trục và phủ <em>Topcoat</em> bảo vệ.
          </p>
        </div>
        <div class="decal-master-kpis">
          <span class="step2d-seq-pill" style="background:#059669">Tiến độ: <strong id="decalMasterProgressCount" data-decal-progress>${doneCount}/10</strong></span>
          <button type="button" class="paper-btn" data-zoom-orig-key="runners_d" data-zoom-orig-title="Tờ Decal Nước #1–181 & Photo-Etch A47 (runners_d)">
            ${ic('zoom')}<span>Tờ Decal #1–181</span>
          </button>
        </div>
      </header>
      <div class="decal-progress-track" aria-hidden="true">
        <div id="decalMasterProgressFill" class="decal-progress-fill" style="width:${pct}%"></div>
      </div>
      <div class="decal-zones-grid">${cardsHTML}</div>
    `;
  }

  function hydrate2DSheet(sheetEl) {
    if (!sheetEl || sheetEl.dataset.rendered === '1') return;
    const stepId = sheetEl.dataset.stepId;
    const wfStep = STEP_WF_BY_ID.get(stepId);
    if (!wfStep) return;
    sheetEl.classList.remove('pdf-sheet-skeleton');
    sheetEl.innerHTML = renderStep2DSheetInnerHTML(wfStep);
    sheetEl.dataset.rendered = '1';
  }

  function renderAll2DPagesImmediately() {
    if (!elPdf2dStack) return;
    elPdf2dStack.querySelectorAll('.pdf-sheet[data-step-id]').forEach(hydrate2DSheet);
  }
  window.addEventListener('beforeprint', renderAll2DPagesImmediately);

  function buildContinuous2DPDF() {
    if (state.pdf2dBuilt) return;
    state.pdf2dBuilt = true;

    const wfSteps = STEP_WF.steps || [];
    const stats = STEP_WF.stats || {
      totalSteps: 96,
      totalPieces: 1037,
      totalRunnerUses: 271,
      optBoxFetches: 99,
      directKeepHits: 117,
      deskReuseHits: 55,
      reductionVsNaivePct: 63.5
    };

    let outlineHTML = renderPdf2DTocItemHTML({
      targetId: 'pdf2d-cover',
      codeText: 'BÌA',
      labelText: 'Hướng Dẫn 96 Bước 1-1',
      badgeText: '96 bước',
      fullTitle: 'BÌA — Hướng Dẫn 96 Bước 1-1 (96 bước)'
    });

    let lastSecId = null;
    for (const ws of wfSteps) {
      if (ws.secId !== lastSecId) {
        lastSecId = ws.secId;
        outlineHTML += `<div class="pdf-toc-group" title="Mục ${escapeHtml(ws.secId)} • ${escapeHtml(ws.secTitle)}">Mục ${escapeHtml(ws.secId)} • ${escapeHtml(ws.secTitle)}</div>`;
      }
      const done = state.completedSteps.has(ws.step);
      const seqStr = `#${String(ws.seq).padStart(2, '0')}`;
      const labelText = `${ws.step} • ${ws.title}`;
      outlineHTML += renderPdf2DTocItemHTML({
        targetId: `pdf2d-step-${ws.step}`,
        codeText: done ? '✓' : seqStr,
        labelText,
        badgeText: ws.totalPcs || 'Ghép',
        fullTitle: `${seqStr} • Bước ${ws.step} — ${ws.title}`,
        isDone: done
      });
    }

    outlineHTML += `<div class="pdf-toc-group" title="Phụ Lục Sau Lắp Thô">Phụ Lục Sau Lắp Thô</div>` +
      renderPdf2DTocItemHTML({
        targetId: 'decalMasterPanel',
        codeText: '#97',
        labelText: 'Phụ Lục Dán Decal 1 Lượt (DZ-01 → DZ-10)',
        badgeText: `${state.decalZonesDone.size}/10`,
        fullTitle: '#97 • Phụ Lục Dán Decal 1 Lượt (DZ-01 → DZ-10)',
        chapter: '97',
        isDecalDoneCounter: true
      });
    elPdf2dOutline.innerHTML = outlineHTML;

    const frag = document.createDocumentFragment();

    const coverEl = document.createElement('article');
    coverEl.id = 'pdf2d-cover';
    coverEl.className = 'pdf-sheet';
    coverEl.dataset.indicatorLabel = 'Trang Bìa • Sách 96 Bước Tối Ưu Vỉ';
    coverEl.innerHTML = `
      <div class="cover-grid">
        <div>
          <h2 class="cover-title">RX-93 ν GUNDAM<br>Sách 96 Bước Ít Đổi Runner</h2>
          <p class="cover-lead">
            Chia đúng <strong>96 bước 1-1 trùng khớp hoàn toàn với Xưởng 3D</strong> — đã loại bỏ danh sách tick part rườm rà để bản vẽ kỹ thuật 2D hiện ngay đầu màn hình điện thoại, kèm <strong>3 chế độ Decal</strong> và <strong>Chương #97: 10 Trạm Dán Decal 1 Lượt</strong>.
          </p>
          <div class="cover-metrics-strip">
            <div class="cover-metric-cell">
              <span class="cover-metric-label">Giữ thẳng vỉ từ bước trước</span>
              <span class="cover-metric-val is-ok">${escapeHtml(stats.directKeepHits)} lần (0s tìm)</span>
            </div>
            <div class="cover-metric-cell">
              <span class="cover-metric-label">Lượt rút hộp / tổng lượt dùng</span>
              <span class="cover-metric-val is-accent">${escapeHtml(stats.optBoxFetches)} / ${escapeHtml(stats.totalRunnerUses)} (-${escapeHtml(stats.reductionVsNaivePct)}%)</span>
            </div>
            <div class="cover-metric-cell">
              <span class="cover-metric-label">Đồng bộ với Xưởng 3D</span>
              <span class="cover-metric-val">96 Bước + Decal #97</span>
            </div>
            <div class="cover-metric-cell">
              <span class="cover-metric-label">Tổng chi tiết thực tế</span>
              <span class="cover-metric-val">1.037 Part / 37 Vỉ</span>
            </div>
          </div>
          <div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="paper-btn paper-btn-accent" data-launch-full-movie="1">
              ${ic('film')}<span>Xem Phim 3D Ráp Full 96 Bước (1 → 96)</span>
            </button>
            <button type="button" class="paper-btn-outline" data-toc2d-jump="pdf2d-step-1-1">
              ${ic('book')}<span>Bắt đầu ngay Bước #01 (1-1)</span>
            </button>
            <button type="button" class="paper-btn-outline" data-toc2d-jump="decalMasterPanel">
              <span>Phụ Lục #97: Dán Decal 1 Lượt</span>
            </button>
          </div>
        </div>
        <div class="cover-photo">
          <img src="${MANUAL_PACK.cover || ''}" alt="Bìa màu RX-93 Double Fin Funnel">
        </div>
      </div>
      <footer class="sheet-footer">
        <span>Cuộn xuống để đi lần lượt từ Bước #01 → #96 → Phụ lục #97</span>
        <span>Trang Bìa / 96 Bước</span>
      </footer>
    `;
    frag.appendChild(coverEl);

    let lastEra = 0;
    for (const ws of wfSteps) {
      if (ws.era !== lastEra) {
        lastEra = ws.era;
        const eraObj = (STEP_WF.eras || []).find((e) => e.era === lastEra);
        const divEl = document.createElement('section');
        divEl.id = `pdf2d-era-${lastEra}`;
        divEl.className = 'pdf-phase-divider';
        divEl.dataset.indicatorLabel = eraObj ? eraObj.title : `Giai Đoạn ${lastEra}`;
        divEl.innerHTML = `<h3>${escapeHtml(eraObj ? eraObj.title : `Giai Đoạn ${lastEra}`)}</h3><p>Các bước liên tiếp ưu tiên giữ chung Runner trên tay — dải vật tư gọn 1 dòng chỉ rõ vỉ nào Giữ / +Hộp / Vứt vỏ.</p>`;
        frag.appendChild(divEl);
      }

      const sheet = document.createElement('article');
      sheet.id = `pdf2d-step-${ws.step}`;
      sheet.className = 'pdf-sheet pdf-sheet-skeleton';
      sheet.dataset.stepId = ws.step;
      sheet.dataset.indicatorLabel = `#${String(ws.seq).padStart(2, '0')} / 96 • Bước ${ws.step} — ${ws.title}`;
      sheet.innerHTML = `<div>Đang mở Bước #${String(ws.seq).padStart(2, '0')} (${escapeHtml(ws.step)}): ${escapeHtml(ws.title)}...</div>`;
      frag.appendChild(sheet);
    }

    // Chapter #97: 10-Zone Master Decal Blueprint Panel (always mounted & reachable!)
    const decalMasterEl = document.createElement('section');
    decalMasterEl.id = 'decalMasterPanel';
    decalMasterEl.className = 'pdf-sheet decal-master-panel';
    decalMasterEl.dataset.chapter = '97';
    decalMasterEl.dataset.indicatorLabel = '#97 • Phụ Lục Dán Decal 1 Lượt (DZ-01 → DZ-10)';
    decalMasterEl.innerHTML = renderMasterDecalPanelInnerHTML();
    frag.appendChild(decalMasterEl);

    elPdf2dStack.innerHTML = '';
    elPdf2dStack.appendChild(frag);

    elPdf2dStack.querySelectorAll('.pdf-sheet[data-step-id]').forEach((el, i) => {
      if (i < 4) hydrate2DSheet(el);
    });

    pdf2dLazyObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            hydrate2DSheet(entry.target);
            pdf2dLazyObserver.unobserve(entry.target);
          }
        }
      },
      { root: elPdf2dViewport, rootMargin: '1200px 0px' }
    );
    elPdf2dStack.querySelectorAll('.pdf-sheet[data-step-id]').forEach((el) => {
      if (el.dataset.rendered !== '1') pdf2dLazyObserver.observe(el);
    });

    pdf2dSpyObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const lbl = entry.target.dataset.indicatorLabel;
            if (lbl) elPdf2dIndicator.textContent = lbl;
            const id = entry.target.id;
            elPdf2dOutline.querySelectorAll('.pdf-toc-item').forEach((btn) => {
              btn.classList.toggle('is-active', btn.dataset.toc2dTarget === id);
            });
          }
        }
      },
      { root: elPdf2dViewport, rootMargin: '-14% 0px -70% 0px', threshold: 0.01 }
    );
    elPdf2dStack.querySelectorAll('#pdf2d-cover, .pdf-sheet[data-step-id], #decalMasterPanel').forEach((el) => {
      pdf2dSpyObserver.observe(el);
    });

    elPdf2dStack.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-book-step-done]')) {
        const sid = t.dataset.bookStepDone;
        setStepCompleted(sid, t.checked);
      } else if (t.matches('[data-decal-zone-check]')) {
        const zid = t.dataset.decalZoneCheck;
        setDecalZoneDone(zid, t.checked);
      }
    });

    elPdf2dStack.addEventListener('click', (e) => {
      const launchMovie = e.target.closest('[data-launch-full-movie]');
      if (launchMovie) {
        switchMainTab('studio');
        startCinemaMode('full', false);
        return;
      }
      const tocJump = e.target.closest('[data-toc2d-jump]');
      if (tocJump) {
        scrollTo2DPDFElement(tocJump.dataset.toc2dJump);
        return;
      }
      const jumpZone = e.target.closest('[data-jump-3d-zone]');
      if (jumpZone) {
        const zid = jumpZone.getAttribute('data-jump-3d-zone');
        enter3DDecalPassFromZone(zid);
        return;
      }
      const visBtn = e.target.closest('[data-step-vis]');
      if (visBtn) {
        const mode = visBtn.dataset.stepVis;
        const block = visBtn.closest('[data-step-block]');
        if (block) {
          block.querySelectorAll('[data-step-vis]').forEach((b) => b.classList.toggle('is-active', b.dataset.stepVis === mode));
          block.querySelectorAll('[data-vis-pane]').forEach((p) => { p.hidden = p.dataset.visPane !== mode; });
        }
        return;
      }
      const videoStep = e.target.closest('[data-video-step]');
      if (videoStep) {
        jumpTo3DStep(videoStep.dataset.videoStep);
        startCinemaMode('step', false);
        return;
      }
      const jump3d = e.target.closest('[data-jump-step]');
      if (jump3d) {
        jumpTo3DStep(jump3d.dataset.jumpStep);
        return;
      }
      const zoom2d = e.target.closest('[data-zoom-step-2d]');
      if (zoom2d) {
        const stObj = STEP_BY_ID.get(zoom2d.getAttribute('data-zoom-step-2d'));
        if (stObj) open2DZoomModal(stObj);
        return;
      }
      const zoomOrig = e.target.closest('[data-zoom-orig-key]');
      if (zoomOrig) {
        openOrigManualZoom(zoomOrig.dataset.zoomOrigKey, zoomOrig.dataset.zoomOrigTitle);
      }
    });

    elPdf2dOutline.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-toc2d-target]');
      if (!btn) return;
      closeMobileDrawers();
      scrollTo2DPDFElement(btn.dataset.toc2dTarget);
    });
  }

  function enter3DDecalPassFromZone(zoneId) {
    const validZone = VALID_DECAL_ZONE_SET.has(zoneId) ? zoneId : 'DZ-01';
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    state.stageMode = 'decal_pass';
    state.stageViewMode = 'decal_pass';
    state.activeDecalZone = validZone;
    setDecalMode('batch_end', { silentExplain: true, skipPersist: true });
    switchMainTab('studio', { preserveDecalZoneCam: true });
    handleResize();
    focusCameraOnDecalZone(validZone, true);
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar('stage_decal_pass');
    persistLocalState();
  }

  function syncCheckboxStateAcross2DPDF() {
    if (!elPdf2dStack) return;
    elPdf2dStack.querySelectorAll('[data-book-step-done]').forEach((chk) => {
      chk.checked = state.completedSteps.has(chk.dataset.bookStepDone);
    });
    if (elPdf2dOutline) {
      elPdf2dOutline.querySelectorAll('[data-toc2d-target^="pdf2d-step-"]').forEach((btn) => {
        const sid = btn.dataset.toc2dTarget.replace('pdf2d-step-', '');
        const ws = STEP_WF_BY_ID.get(sid);
        const isDone = state.completedSteps.has(sid);
        btn.classList.toggle('is-done', isDone);
        const codeEl = btn.querySelector('.pdf-toc-code');
        if (codeEl && ws) {
          codeEl.textContent = isDone ? '✓' : `#${String(ws.seq).padStart(2, '0')}`;
        }
      });
    }
  }

  function scrollTo2DPDFElement(elementId) {
    buildContinuous2DPDF();
    const target = document.getElementById(elementId);
    if (!target) return;
    if (target.dataset.stepId) {
      const wfSteps = STEP_WF.steps || [];
      const idx = wfSteps.findIndex((s) => s.step === target.dataset.stepId);
      for (let k = Math.max(0, idx - 2); k <= Math.min(wfSteps.length - 1, idx + 2); k++) {
        const neighbor = document.getElementById(`pdf2d-step-${wfSteps[k].step}`);
        if (neighbor) hydrate2DSheet(neighbor);
      }
      hydrate2DSheet(target);
    }
    try {
      target.scrollIntoView({ behavior: 'instant', block: 'start' });
    } catch {
      target.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
    const lbl = target.dataset.indicatorLabel;
    if (lbl && elPdf2dIndicator) elPdf2dIndicator.textContent = lbl;
    if (elPdf2dOutline) {
      elPdf2dOutline.querySelectorAll('.pdf-toc-item').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.toc2dTarget === elementId);
      });
    }
  }

  function open2DPDFToStep(stepId) {
    const cleanStep = VALID_96_STEP_SET.has(stepId) ? stepId : getActiveBuildStepId();
    switchMainTab('manual2d', { skipAutoScroll: true });
    scrollTo2DPDFElement(`pdf2d-step-${cleanStep}`);
  }

  function open2DPDFToRunner(runnerCode) {
    if (runnerCode === 'DECAL') {
      switchMainTab('manual2d', { skipAutoScroll: true });
      scrollTo2DPDFElement('decalMasterPanel');
      return;
    }
    if (runnerCode === 'BASE') {
      open2DPDFToStep('12-1');
      return;
    }
    if (runnerCode === 'PE_A47') {
      open2DPDFToStep('6-6');
      return;
    }
    const firstStep = (STEP_WF.steps || []).find(
      (ws) => ws.runnersBreakdown && ws.runnersBreakdown.some((rb) => rb.runner === runnerCode)
    );
    open2DPDFToStep(firstStep ? firstStep.step : '1-1');
  }

  // --------------------------------------------------------------------------
  // TAB 3: ORIGINAL MANUAL FLATBED-SCAN VIEWER
  // --------------------------------------------------------------------------
  const elPdfOrigOutline = document.getElementById('pdfOrigOutlineList');
  const elPdfOrigStack = document.getElementById('pdfOrigPagesStack');
  const elPdfOrigViewport = document.getElementById('pdfOrigScrollViewport');
  const elPdfOrigIndicator = document.getElementById('pdfOrigPageIndicator');
  let pdfOrigSpyObserver = null;

  function buildContinuousOrigScanPDF() {
    const filter = state.origFilter;
    const pages = ORIG_PAGES_MANIFEST.filter((p) => filter === 'all' || p.group === filter);

    let outlineHTML = '';
    let lastGroup = '';
    for (const pg of pages) {
      if (pg.groupLabel !== lastGroup) {
        outlineHTML += `<div class="pdf-toc-group" title="${escapeHtml(pg.groupLabel)}">${escapeHtml(pg.groupLabel)}</div>`;
        lastGroup = pg.groupLabel;
      }
      outlineHTML += renderOrigTocItemHTML({
        targetId: `orig-scan-${pg.key}`,
        pageNum: pg.num,
        titleText: pg.title,
        firstStepText: pg.firstStep || '',
        isActive: pg.num === pages[0].num
      });
    }
    elPdfOrigOutline.innerHTML = outlineHTML;

    const frag = document.createDocumentFragment();
    for (const pg of pages) {
      const imgSrc = MANUAL_PACK[pg.key] || `/manuals/${pg.key}.webp`;
      const sheet = document.createElement('article');
      sheet.id = `orig-scan-${pg.key}`;
      sheet.className = `orig-scan-sheet ${pg.isCover ? 'is-cover-sheet' : ''}`;
      sheet.dataset.scanKey = pg.key;
      sheet.dataset.indicatorLabel = `Trang ${String(pg.num).padStart(2, '0')} / 37 • ${pg.title}`;
      sheet.innerHTML = `
        <div class="orig-scan-bar">
          <div>
            <span class="orig-scan-pg">TRANG ${String(pg.num).padStart(2, '0')} / 37</span>
            <strong>${escapeHtml(pg.title)}</strong>
          </div>
          <div class="orig-scan-actions" style="display:flex;gap:6px;align-items:center">
            <button type="button" class="paper-btn-outline" data-zoom-orig-key="${escapeHtml(pg.key)}" data-zoom-orig-title="Trang ${String(pg.num).padStart(2, '0')} / 37 — ${escapeHtml(pg.title)}">
              ${ic('zoom')}<span>Phóng to</span>
            </button>
            ${pg.firstStep ? `<button type="button" class="paper-btn paper-btn-accent" data-orig-jump-3d="${escapeHtml(pg.firstStep)}">${ic('cube')}<span>Lắp 3D (${escapeHtml(pg.firstStep)})</span></button>` : ''}
          </div>
        </div>
        <div class="orig-scan-img-wrap" data-zoom-orig-key="${escapeHtml(pg.key)}" data-zoom-orig-title="Trang ${String(pg.num).padStart(2, '0')} / 37 — ${escapeHtml(pg.title)}">
          <img src="${imgSrc}" alt="${escapeHtml(pg.title)}" loading="${pg.num <= 6 ? 'eager' : 'lazy'}">
        </div>
      `;
      frag.appendChild(sheet);
    }
    elPdfOrigStack.innerHTML = '';
    elPdfOrigStack.appendChild(frag);
    state.pdfOrigBuilt = true;

    if (pdfOrigSpyObserver) pdfOrigSpyObserver.disconnect();
    pdfOrigSpyObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const lbl = entry.target.dataset.indicatorLabel;
            if (lbl) elPdfOrigIndicator.textContent = lbl;
            const id = entry.target.id;
            elPdfOrigOutline.querySelectorAll('.pdf-toc-item').forEach((btn) => {
              btn.classList.toggle('is-active', btn.dataset.origTarget === id);
            });
          }
        }
      },
      { root: elPdfOrigViewport, rootMargin: '-20% 0px -65% 0px', threshold: 0.01 }
    );
    elPdfOrigStack.querySelectorAll('.orig-scan-sheet').forEach((el) => pdfOrigSpyObserver.observe(el));
  }

  elPdfOrigOutline?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-orig-target]');
    if (!btn) return;
    closeMobileDrawers();
    document.getElementById(btn.dataset.origTarget)?.scrollIntoView({ behavior: 'instant', block: 'start' });
  });

  elPdfOrigStack?.addEventListener('click', (e) => {
    const jump3d = e.target.closest('[data-orig-jump-3d]');
    if (jump3d) {
      jumpTo3DStep(jump3d.getAttribute('data-orig-jump-3d'));
      return;
    }
    const zoomBtn = e.target.closest('[data-zoom-orig-key]');
    if (zoomBtn) openOrigManualZoom(zoomBtn.dataset.zoomOrigKey, zoomBtn.dataset.zoomOrigTitle);
  });

  function openOrigScanToPageKey(pageKey) {
    state.origFilter = 'all';
    const sel = document.getElementById('pdfOrigFilterSelect');
    if (sel) sel.value = 'all';
    switchMainTab('original');
    buildContinuousOrigScanPDF();
    document.getElementById(`orig-scan-${pageKey || 'sec1'}`)?.scrollIntoView({ behavior: 'instant', block: 'start' });
  }

  function jumpTo3DStep(stepId) {
    switchMainTab('studio');
    const idx = state.timeline.findIndex((x) => x.id === stepId);
    if (idx >= 0) selectStepIndex(idx, true);
    else setRouteMode('smart', stepId);
  }

  // --------------------------------------------------------------------------
  // TAB 4: 40-CARD VISUAL RUNNER & ACCESSORY UNBOX STATION (F10)
  // --------------------------------------------------------------------------
  const elRunnerCardsGrid = document.getElementById('runnerCardsGrid');
  const elRunnerInspectSummary = document.getElementById('runnerInspectSummary');
  const elRunnerRetiredSummary = document.getElementById('runnerRetiredSummary');
  const elRunnerInspectFill = document.getElementById('runnerInspectProgressFill');
  const elRunnerPhaseFilter = document.getElementById('runnerPhaseFilter');
  const elRunnerSearchInput = document.getElementById('runnerSearchInput');
  const elRunnerQuickFilters = document.getElementById('runnerQuickFilters');

  function isItemInspected(code) {
    if (VALID_EXTRA_SET.has(code)) return state.inspectedExtras.has(code);
    return state.inspectedRunners.has(code);
  }

  function setRunnerItemInspected(code, checked) {
    if (VALID_PLASTIC_RUNNER_SET.has(code)) {
      if (checked) state.inspectedRunners.add(code);
      else state.inspectedRunners.delete(code);
    } else if (VALID_EXTRA_SET.has(code)) {
      if (checked) state.inspectedExtras.add(code);
      else state.inspectedExtras.delete(code);
    } else {
      return;
    }
    updateRunnerInspectionHeaderUI();
    // Update matching card in-place if rendered so focus & scroll never jump
    const card = elRunnerCardsGrid?.querySelector(`[data-runner-card="${code}"]`);
    if (card) {
      card.classList.toggle('is-inspected', Boolean(checked));
      const chk = card.querySelector(`[data-runner-inspect="${code}"]`);
      if (chk) chk.checked = Boolean(checked);
      const lblWrap = card.querySelector('.runner-inspect-chk');
      if (lblWrap) {
        lblWrap.classList.toggle('is-checked', Boolean(checked));
        const span = lblWrap.querySelector('span');
        if (span) span.textContent = checked ? '✓ Đã kiểm đủ vỉ' : 'Đã kiểm đủ vỉ';
      }
    }
    const modalChk = document.querySelector(`[data-runner-modal-inspect="${code}"]`);
    if (modalChk) modalChk.checked = Boolean(checked);
    persistLocalState();
  }

  function updateRunnerInspectionHeaderUI() {
    const retiredSet = computeRetiredRunnersFromSteps(state.completedSteps);
    const rCount = state.inspectedRunners.size;
    const eCount = state.inspectedExtras.size;
    const totalCount = rCount + eCount;
    if (elRunnerInspectSummary) {
      elRunnerInspectSummary.textContent =
        `${totalCount} / 40 mục đã kiểm đủ khi mở hộp (${rCount}/37 vỉ nhựa • ${eCount}/3 phụ kiện)`;
    }
    if (elRunnerRetiredSummary) {
      elRunnerRetiredSummary.textContent =
        `Tiến độ lắp đã cắt hết & vứt vỏ: ${retiredSet.size}/37 vỉ nhựa`;
    }
    if (elRunnerInspectFill) {
      elRunnerInspectFill.style.width = `${Math.round((totalCount / 40) * 100)}%`;
    }
  }

  const elRunnerPartSearchResults = document.getElementById('runnerPartSearchResults');

  function renderRunnerCardsGrid() {
    if (!elRunnerCardsGrid) return;
    const phaseFilter = state.runnerFilterPhase || 'all';
    const q = (state.runnerSearch || '').trim().toUpperCase();
    const retiredSet = computeRetiredRunnersFromSteps(state.completedSteps);
    const partLookup = searchPartsAcrossSteps(q, STEP_WF.steps || [], VERIFIED_RUNNERS);

    updateRunnerInspectionHeaderUI();

    if (elRunnerPhaseFilter && elRunnerPhaseFilter.value !== phaseFilter) {
      elRunnerPhaseFilter.value = phaseFilter;
    }
    if (elRunnerQuickFilters) {
      elRunnerQuickFilters.querySelectorAll('[data-runner-filter]').forEach((btn) => {
        const active = btn.dataset.runnerFilter === phaseFilter;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }

    // Render matched part-code results panel (e.g. searching "B12" shows runner B* & exact steps using part 12)
    const partTagsByRunner = new Map();
    if (elRunnerPartSearchResults) {
      if (partLookup.isPartQuery && partLookup.matchedParts.length > 0) {
        for (const mp of partLookup.matchedParts) {
          if (!partTagsByRunner.has(mp.runner)) partTagsByRunner.set(mp.runner, []);
          partTagsByRunner.get(mp.runner).push(mp.key);
        }
        elRunnerPartSearchResults.hidden = false;
        elRunnerPartSearchResults.innerHTML = `
          <div class="part-search-hdr">
            <strong>Tìm thấy ${partLookup.matchedParts.length} mã Part khớp với "${escapeHtml(q)}" trên ${partLookup.matchedRunners.size} vỉ Runner</strong>
            <span style="font-size:11px;color:var(--ink-muted)">Bấm bước để mở ngay Xưởng 3D hoặc Sách 2D</span>
          </div>
          <div class="part-search-list">
            ${partLookup.matchedParts.slice(0, 12).map((mp) => `
              <div class="part-search-row" data-part-result="${escapeHtml(mp.key)}">
                <span class="part-search-id">
                  <span class="swatch-dot" style="background:${escapeHtml(mp.color)}"></span>
                  <span>Vỉ ${escapeHtml(mp.runner)} • Part ${escapeHtml(mp.num)}</span>
                  <span style="font-size:11px;font-weight:600;color:var(--ink-muted)">(${escapeHtml(mp.runnerName)} • ×${escapeHtml(mp.totalQty)})</span>
                </span>
                <div class="part-search-steps">
                  ${mp.steps.map((st) => `
                    <button type="button" class="part-step-jump-btn" data-part-jump-3d="${escapeHtml(st.step)}" title="Mở Bước ${escapeHtml(st.step)} trong Xưởng 3D: ${escapeHtml(st.title)}">
                      ${ic('cube')}<span>Bước ${escapeHtml(st.step)}${st.qty > 1 ? ` ×${escapeHtml(st.qty)}` : ''}</span>
                    </button>
                    <button type="button" class="part-step-jump-btn" data-part-jump-2d="${escapeHtml(st.step)}" title="Mở Bước ${escapeHtml(st.step)} trong Sách 2D">
                      <span>2D</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        `;
      } else {
        elRunnerPartSearchResults.hidden = true;
        elRunnerPartSearchResults.innerHTML = '';
      }
    }

    const filtered = ALL_RUNNER_CARDS.filter((item) => {
      if (phaseFilter === 'runner' && item.category !== 'runner') return false;
      if (phaseFilter === 'accessory' && item.category !== 'accessory') return false;
      if (phaseFilter === 'hub' && !item.isHub) return false;
      if (['1', '2', '3', '4'].includes(phaseFilter)) {
        if (item.category !== 'runner' || String(item.retirePhase) !== phaseFilter) return false;
      }
      if (q) {
        if (partLookup.isPartQuery && partLookup.matchedRunners.has(item.code)) return true;
        const hay = `${item.code} ${item.name} ${item.label} ${item.note} ${item.sheet}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      elRunnerCardsGrid.innerHTML = '';
      const emptyEl = document.createElement('div');
      emptyEl.className = 'runner-empty-state';
      emptyEl.setAttribute('data-runner-empty', '1');
      emptyEl.textContent = 'Không tìm thấy vỉ Runner, phụ kiện hoặc mã Part nào khớp với từ khóa đang lọc.';
      elRunnerCardsGrid.appendChild(emptyEl);
      return;
    }

    elRunnerCardsGrid.innerHTML = filtered.map((item) => {
      const isInspected = isItemInspected(item.code);
      const isRetired = item.category === 'runner' && retiredSet.has(item.code);
      const matchedPartList = partTagsByRunner.get(item.code) || [];
      const svgVisual = renderRunnerVisualCardSVG(item.code, KIT, MANUAL_PACK);
      const scheduleText = item.category === 'runner'
        ? (item.isHub ? 'Kệ thường trực G1–G6' : `Hết ở Bước ${item.retireStepId}`)
        : `Phụ kiện • Trang ${item.sheet}`;

      return `
        <article class="runner-insp-card ${isInspected ? 'is-inspected' : ''} ${isRetired ? 'is-retired' : ''} ${matchedPartList.length ? 'is-part-match' : ''}"
                 data-runner-card="${escapeHtml(item.code)}"
                 data-runner-category="${escapeHtml(item.category)}"
                 data-piece-count="${escapeHtml(item.pieceCount)}">
          <div class="runner-card-top">
            <span class="runner-card-id">
              <span class="swatch-dot" style="background:${escapeHtml(item.color)}"></span>
              <strong class="runner-card-code">${escapeHtml(item.code)}</strong>
            </span>
            <span class="runner-piece-badge" data-runner-pieces="${escapeHtml(item.pieceCount)}">${escapeHtml(item.pieceLabel)}</span>
          </div>

          <button type="button" class="runner-card-visual" data-runner-zoom="${escapeHtml(item.code)}" aria-label="${escapeHtml(buildRunnerVisualAccessibilityLabel(item.code, item.name))}" title="${escapeHtml(buildRunnerVisualAccessibilityLabel(item.code, item.name))}">
            ${svgVisual}
            ${renderRunnerZoomPillHTML(ic('zoom'))}
          </button>

          <div class="runner-card-title">${escapeHtml(item.name)}</div>

          <div class="runner-card-meta">
            <span class="runner-schedule-hint">${escapeHtml(scheduleText)}</span>
            ${matchedPartList.length ? `<span class="runner-part-match-tag">Khớp: ${escapeHtml(matchedPartList.join(', '))}</span>` : ''}
            <span class="runner-retired-badge ${isRetired ? 'is-retired' : ''}" data-runner-retired-badge="${escapeHtml(item.code)}" ${isRetired ? '' : 'hidden'}>
              ✓ Đã cắt hết • Vứt vỏ
            </span>
          </div>

          <div class="runner-card-footer">
            <label class="runner-inspect-chk ${isInspected ? 'is-checked' : ''}">
              <input type="checkbox" data-runner-inspect="${escapeHtml(item.code)}" ${isInspected ? 'checked' : ''}>
              <span>${isInspected ? '✓ Đã kiểm đủ vỉ' : 'Đã kiểm đủ vỉ'}</span>
            </label>
            <button type="button" class="btn btn-sm" data-goto-book="${escapeHtml(item.code)}" title="Xem bước dùng trong Sách 2D">2D</button>
          </div>
        </article>
      `;
    }).join('');
  }

  elRunnerPartSearchResults?.addEventListener('click', (e) => {
    const btn3d = e.target.closest('[data-part-jump-3d]');
    if (btn3d) {
      jumpTo3DStep(btn3d.getAttribute('data-part-jump-3d'));
      return;
    }
    const btn2d = e.target.closest('[data-part-jump-2d]');
    if (btn2d) {
      open2DPDFToStep(btn2d.getAttribute('data-part-jump-2d'));
    }
  });

  elRunnerCardsGrid?.addEventListener('change', (e) => {
    const chk = e.target.closest('[data-runner-inspect]');
    if (!chk) return;
    setRunnerItemInspected(chk.dataset.runnerInspect, chk.checked);
  });

  elRunnerCardsGrid?.addEventListener('click', (e) => {
    const zoomBtn = e.target.closest('[data-runner-zoom]');
    if (zoomBtn) {
      openRunnerZoomModal(zoomBtn.dataset.runnerZoom, 'crop');
      return;
    }
    const gotoBtn = e.target.closest('[data-goto-book]');
    if (gotoBtn) {
      open2DPDFToRunner(gotoBtn.dataset.gotoBook);
    }
  });

  function renderRunnerZoomModalBody(code, viewMode = 'crop') {
    const item = RUNNER_CARD_BY_CODE.get(code) || ALL_RUNNER_CARDS[0];
    state.runnerModalCode = item.code;
    state.runnerModalView = viewMode;
    const isInspected = isItemInspected(item.code);
    const retiredSet = computeRetiredRunnersFromSteps(state.completedSteps);
    const isRetired = item.category === 'runner' && retiredSet.has(item.code);
    const sheetImgSrc = MANUAL_PACK[item.sheet] || `/manuals/${item.sheet}.webp`;
    const stEntries = Object.entries(item.partsByStation || {});

    let stageContent = '';
    if (viewMode === 'sheet') {
      stageContent = `<div class="runner-zoom-stage"><img src="${sheetImgSrc}" alt="Trang scan ${escapeHtml(item.sheet)}"></div>`;
    } else if (viewMode === 'parts' && stEntries.length > 0) {
      stageContent = `<div>${stEntries.map(([stId, grp]) => `
        <div class="sec-part-row">
          <div class="sec-part-hdr">
            <strong>${escapeHtml(stId)}: ${escapeHtml(grp.stationTitle)}</strong>
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--ink-muted)">${grp.isRetire ? 'VỨT VỎ SAU TRẠM NÀY' : `Giai đoạn ${escapeHtml(grp.phase)}`}</span>
          </div>
          <div class="sec-part-items">${grp.items.map((x) => `<code>${escapeHtml(x)}</code>`).join(' ')}</div>
        </div>
      `).join('')}</div>`;
    } else {
      stageContent = `<div class="runner-zoom-stage">${renderRunnerVisualCardSVG(item.code, KIT, MANUAL_PACK)}</div>`;
    }

    return `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
        <div style="display:flex;flex-wrap:wrap;gap:5px">
          <button type="button" class="mech-switch ${viewMode === 'crop' ? 'is-active' : ''}" data-runner-modal-view="crop">Hình Vỉ Cắt Nét</button>
          <button type="button" class="mech-switch ${viewMode === 'sheet' ? 'is-active' : ''}" data-runner-modal-view="sheet">Trang Scan Gốc (${escapeHtml(item.sheet)})</button>
          ${stEntries.length > 0 ? `<button type="button" class="mech-switch ${viewMode === 'parts' ? 'is-active' : ''}" data-runner-modal-view="parts">Danh Mục Part</button>` : ''}
        </div>
        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px">
          <label class="runner-inspect-chk ${isInspected ? 'is-checked' : ''}">
            <input type="checkbox" data-runner-modal-inspect="${escapeHtml(item.code)}" ${isInspected ? 'checked' : ''}>
            <span>✓ Đã kiểm đủ khi mở hộp</span>
          </label>
          <button type="button" class="btn btn-sm btn-primary" data-modal-open-book="${escapeHtml(item.code)}">${ic('book')}<span>Mở Sách 2D</span></button>
        </div>
      </div>

      <div class="modal-kpi-grid">
        <div class="mini-kpi"><span>Mã định danh</span><strong>${escapeHtml(item.code)}</strong></div>
        <div class="mini-kpi"><span>Số lượng</span><strong>${escapeHtml(item.pieceLabel)}</strong></div>
        <div class="mini-kpi"><span>Trang sơ đồ</span><strong>${escapeHtml(item.sheet)}</strong></div>
        <div class="mini-kpi"><span>Trạng thái lắp</span><strong>${isRetired ? 'Đã cắt hết • Vứt vỏ' : (item.category === 'runner' ? `Hết ở ${escapeHtml(item.retireStepId)}` : 'Phụ kiện hộp')}</strong></div>
      </div>

      ${stageContent}
      ${item.note ? `<p style="margin:10px 0 0;font-size:12px;color:var(--ink-secondary)">${escapeHtml(item.note)}</p>` : ''}
    `;
  }

  function openRunnerZoomModal(code, viewMode = 'crop') {
    const item = RUNNER_CARD_BY_CODE.get(code) || ALL_RUNNER_CARDS[0];
    const dlg = document.getElementById('runnerZoomModal');
    if (!dlg) return;
    const titleEl = document.getElementById('runnerZoomTitle');
    if (titleEl) {
      titleEl.innerHTML = `<span class="swatch-dot" style="background:${escapeHtml(item.color)}"></span><span>${escapeHtml(item.code)} — ${escapeHtml(item.name)}</span>`;
    }
    const bodyEl = document.getElementById('runnerZoomBody');
    if (bodyEl) {
      bodyEl.innerHTML = renderRunnerZoomModalBody(item.code, viewMode);
    }
    if (!dlg.open) dlg.showModal();
  }

  document.getElementById('runnerZoomBody')?.addEventListener('click', (e) => {
    const viewBtn = e.target.closest('[data-runner-modal-view]');
    if (viewBtn) {
      const bodyEl = document.getElementById('runnerZoomBody');
      if (bodyEl) {
        bodyEl.innerHTML = renderRunnerZoomModalBody(state.runnerModalCode, viewBtn.dataset.runnerModalView);
      }
      return;
    }
    const bookBtn = e.target.closest('[data-modal-open-book]');
    if (bookBtn) {
      document.getElementById('runnerZoomModal')?.close();
      open2DPDFToRunner(bookBtn.dataset.modalOpenBook);
    }
  });

  document.getElementById('runnerZoomBody')?.addEventListener('change', (e) => {
    const chk = e.target.closest('[data-runner-modal-inspect]');
    if (chk) {
      setRunnerItemInspected(chk.dataset.runnerModalInspect, chk.checked);
    }
  });

  function open2DZoomModal(stepObj) {
    const dlg = document.getElementById('svg2DZoomModal');
    if (!dlg) return;
    state.active2DZoomStepId = stepObj.step;
    document.getElementById('svg2DZoomTitle').textContent = `Bản Vẽ Kỹ Thuật 2D — Bước ${stepObj.step}: ${stepObj.title}`;
    document.getElementById('svg2DZoomBody').innerHTML = `
      <div class="svg-paper-frame" style="cursor:default">${render2DAssemblyDiagramSVG(stepObj, VERIFIED_RUNNERS, { decalMode: state.decalMode })}</div>
      <div style="margin-top:12px">${renderMicroStepsStripHTML(stepObj, VERIFIED_RUNNERS)}</div>
    `;
    if (!dlg.open) dlg.showModal();
  }

  function openOrigManualZoom(pageKey, title) {
    const dlg = document.getElementById('manualZoomModal');
    if (!dlg) return;
    const key = pageKey || 'runners_d';
    document.getElementById('manualZoomImg').src = MANUAL_PACK[key] || `/manuals/${key}.webp`;
    document.getElementById('manualZoomTitle').textContent = title || 'Trang sách gốc scan';
    if (!dlg.open) dlg.showModal();
  }

  // --------------------------------------------------------------------------
  // STEP COMPLETION & HEADER KPIS (STRICTLY DECOUPLED FROM INSPECTED RUNNERS!)
  // --------------------------------------------------------------------------
  function updateHeaderProgressKPIs() {
    const totalRealSteps = STEP_ORDER.length;
    const doneStepsOnly = Array.from(state.completedSteps).filter((s) => STEP_BY_ID.has(s)).length;
    const retiredSet = computeRetiredRunnersFromSteps(state.completedSteps);
    const doneEl = document.getElementById('kpiDoneSteps');
    if (doneEl) doneEl.textContent = `${doneStepsOnly}/${totalRealSteps}`;
    const retiredEl = document.getElementById('kpiRetiredRunners');
    if (retiredEl) retiredEl.textContent = `${retiredSet.size}/37`;
    const dotEl = document.getElementById('headerProgressDot');
    if (dotEl) dotEl.classList.toggle('has-progress', doneStepsOnly > 0);
    const fillEl = document.getElementById('topProgressFill');
    if (fillEl) {
      fillEl.style.width = `${Math.round((doneStepsOnly / Math.max(1, totalRealSteps)) * 100)}%`;
    }
  }

  function setStepCompleted(stepId, completed, { silentToast = false } = {}) {
    if (!VALID_96_STEP_SET.has(stepId)) return;
    if (completed) {
      state.completedSteps.add(stepId);
      if (!silentToast) {
        const ws = STEP_WF_BY_ID.get(stepId);
        if (ws && Array.isArray(ws.retireRunners) && ws.retireRunners.length) {
          showToast(`Xong Bước ${stepId} — Đã cắt hết & vứt vỏ ${ws.retireRunners.join(', ')}!`);
        } else {
          showToast(`Đã hoàn thành Bước ${stepId}`);
        }
      }
    } else {
      state.completedSteps.delete(stepId);
    }
    // Never mutate state.inspectedRunners here — retired badges derive purely from completedSteps!
    if (elDoneStepCheckbox) {
      const cur = state.timeline[state.currentIndex];
      if (cur) elDoneStepCheckbox.checked = state.completedSteps.has(cur.id);
    }
    renderTimelineSidebar();
    syncCheckboxStateAcross2DPDF();
    renderRunnerCardsGrid();
    updateHeaderProgressKPIs();
    persistLocalState();
  }

  // --------------------------------------------------------------------------
  // FIRESTORE SYNC & CLOUD PAYLOAD (F15)
  // --------------------------------------------------------------------------
  function buildFirestoreSessionPayload(uid) {
    return buildFirestoreSessionPayloadFromState(
      {
        ...state,
        activeBuildStepId: getActiveBuildStepId()
      },
      uid,
      serverTimestamp
    );
  }

  if (elNotesInput) {
    elNotesInput.value = state.notes;
    elNotesInput.addEventListener('input', () => {
      state.notes = stripRx93Trailer(elNotesInput.value);
      persistLocalState();
    });
  }

  if (window.self !== window.top && elIframeOpenLink) {
    elIframeOpenLink.href = window.location.href;
    elIframeOpenLink.hidden = false;
  }

  subscribeUserBuildSession(
    (user, docData) => {
      state.user = user;
      if (user) {
        if (elAuthBtn) elAuthBtn.textContent = `Đăng xuất (${user.displayName || user.email || 'Builder'})`;
        if (docData) {
          state.sessionDocId = docData.id;
          if (docData.routeMode === 'smart' || docData.routeMode === 'orig') {
            state.routeMode = docData.routeMode;
            state.timeline = buildTimeline(state.routeMode);
            rebuildActiveTimelineRank();
          }
          if (typeof docData.currentStep === 'string' && VALID_96_STEP_SET.has(docData.currentStep)) {
            const idx = state.timeline.findIndex((x) => x.step === docData.currentStep);
            if (idx >= 0) state.currentIndex = idx;
          }
          if (Array.isArray(docData.completedSteps)) {
            state.completedSteps = new Set(docData.completedSteps.filter((s) => VALID_96_STEP_SET.has(s)));
          }
          if (Array.isArray(docData.completedRunners)) {
            state.inspectedRunners = new Set(
              docData.completedRunners.filter((r) => VALID_PLASTIC_RUNNER_SET.has(r))
            );
          }
          if (typeof docData.notes === 'string') {
            const { cleanNotes, meta } = unpackNotesAndMetadata(docData.notes);
            state.notes = cleanNotes;
            if (elNotesInput) elNotesInput.value = cleanNotes;
            if (meta) {
              if (['step', 'none', 'batch_end'].includes(meta.dm)) state.decalMode = meta.dm;
              if (meta.cm === 'verified' || meta.cm === 'gray_cad') state.colorMode = meta.cm;
              if (['off', 'ghost', 'frame_only'].includes(meta.xr)) state.xrayMode = meta.xr;
              if (meta.rc === 0 || meta.rc === 1) state.cinemaShowRunnerCuts = Boolean(meta.rc);
              if (Array.isArray(meta.ex)) {
                state.inspectedExtras = new Set(meta.ex.filter((e) => VALID_EXTRA_SET.has(e)));
              }
              if (Array.isArray(meta.dz)) {
                state.decalZonesDone = new Set(meta.dz.filter((z) => VALID_DECAL_ZONE_SET.has(z)));
              }
            }
          }
          if (elSaveStatus) elSaveStatus.textContent = 'Đã đồng bộ tiến độ lắp từ Cloud.';
          sync3DColorAndXrayEngine();
          sync3DDecalEngine();
          focusCameraForCurrentStep(true);
          prepare3DForActiveItem();
          renderTimelineSidebar();
          renderActiveStepDetails();
          refreshAllHydrated2DSheetsForDecalMode();
          syncCheckboxStateAcross2DPDF();
          renderRunnerCardsGrid();
          updateHeaderProgressKPIs();
          syncWorkshopSwitchesUI();
          persistLocalState();
        } else if (elSaveStatus) {
          elSaveStatus.textContent = 'Đã đăng nhập — bấm "Lưu tiến độ" để đồng bộ lên Cloud.';
        }
      } else {
        state.sessionDocId = null;
        if (elAuthBtn) elAuthBtn.textContent = 'Đăng nhập Google';
        if (elSaveStatus) elSaveStatus.textContent = 'Đã tự lưu trên thiết bị này • Đăng nhập Google để đồng bộ đa thiết bị.';
      }
    },
    (err) => {
      if (elSaveStatus) elSaveStatus.textContent = `Không thể tải phiên lưu: ${err.message}`;
    }
  );

  async function triggerCloudSave() {
    if (elSaveStatus) elSaveStatus.textContent = 'Đang lưu tiến độ...';
    persistLocalState();
    try {
      const payload = buildFirestoreSessionPayload(auth.currentUser?.uid);
      const savedId = await saveBuildSessionProgress(payload, state.sessionDocId);
      state.sessionDocId = savedId;
      if (elSaveStatus) elSaveStatus.textContent = 'Đã lưu tiến độ lắp lên Cloud thành công.';
      showToast('Đã đồng bộ tiến độ lắp vào tài khoản Google');
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      if (msg.includes('popup') || window.self !== window.top) {
        if (elIframeOpenLink) {
          elIframeOpenLink.href = window.location.href;
          elIframeOpenLink.hidden = false;
        }
        if (elSaveStatus) elSaveStatus.textContent = 'Đã lưu cục bộ vào máy • Mở tab mới để đăng nhập Google Cloud.';
      } else if (elSaveStatus) {
        elSaveStatus.textContent = `Đã lưu cục bộ vào máy (Cloud: ${msg})`;
      }
    }
  }

  elAuthBtn?.addEventListener('click', async () => {
    try {
      if (auth.currentUser) await signOutUser();
      else await ensureGoogleSignedIn();
    } catch {
      if (elIframeOpenLink) {
        elIframeOpenLink.href = window.location.href;
        elIframeOpenLink.hidden = false;
      }
      if (elSaveStatus) elSaveStatus.textContent = 'Hãy mở ứng dụng trong tab trình duyệt đầy đủ để đăng nhập Google.';
    }
  });
  elSaveCloudBtn?.addEventListener('click', triggerCloudSave);

  // --------------------------------------------------------------------------
  // CINEMA 96-STEP RUNNER-CUTTING STUDIO & .WEBM RECORDER (F13)
  // --------------------------------------------------------------------------
  const elCinemaMenuBtn = document.getElementById('btnCinemaMenu');
  const elCinemaPopover = document.getElementById('cinemaMenuPopover');
  const elCinemaHud = document.getElementById('cinemaHudBar');
  const elCinemaBadge = document.getElementById('cinemaModeBadge');
  const elCinemaTitle = document.getElementById('cinemaTitleText');
  const elCinemaFill = document.getElementById('cinemaProgressFill');
  const elCinemaSpeedBtn = document.getElementById('btnCinemaSpeed');
  const elCinemaPauseBtn = document.getElementById('btnCinemaPause');
  const elCinemaRecBtn = document.getElementById('btnCinemaRecord');
  const elCinemaAutoCamBtn = document.getElementById('btnCinemaAutoCam');
  const elCamDock = document.getElementById('camPresetsDock');

  let videoRecorder = null;
  let recordedChunks = [];
  let recordCanvas = null;
  let recordCtx = null;
  let recordFileName = 'RX93-Nu-Gundam-3D.webm';

  function closeCinemaPopover() {
    if (!elCinemaPopover) return;
    elCinemaPopover.classList.remove('is-open');
    elCinemaMenuBtn?.setAttribute('aria-expanded', 'false');
  }

  function updateCinemaHudUI() {
    if (!elCinemaHud) return;
    const active = Boolean(state.cinemaMode);
    elCinemaHud.hidden = !active;
    if (elCamDock) {
      elCamDock.hidden = false;
      elCamDock.classList.toggle('is-cinema-lifted', active);
    }
    syncFloatingPhaseBadge(elPhaseHint, {
      playing: state.playing,
      stageMode: state.stageMode,
      cinemaMode: state.cinemaMode,
      pct: Math.round(state.progress * 100)
    });
    syncWorkshopSwitchesUI();
    if (!active) return;

    const item = state.timeline[state.currentIndex];
    const seqStr = `#${String(state.currentIndex + 1).padStart(2, '0')} / ${state.timeline.length}`;
    if (state.recording) {
      elCinemaBadge.className = 'cinema-badge is-rec';
      elCinemaBadge.innerHTML = `<span class="rec-dot"></span><span>REC • ${state.cinemaMode === 'full' ? 'FULL 96' : 'VIDEO BƯỚC'}</span>`;
    } else {
      elCinemaBadge.className = 'cinema-badge';
      elCinemaBadge.textContent = state.cinemaMode === 'full' ? 'PHIM FULL 96 BƯỚC' : 'VIDEO TỪNG BƯỚC';
    }
    elCinemaTitle.textContent = item ? `${seqStr} • Bước ${item.step} — ${item.title}` : '';
    if (elCinemaAutoCamBtn) {
      elCinemaAutoCamBtn.hidden = !state.cinemaUserCam;
    }
    if (elCinemaSpeedBtn) elCinemaSpeedBtn.textContent = `${state.cinemaSpeed.toFixed(1)}×`;
    if (elCinemaPauseBtn) {
      elCinemaPauseBtn.innerHTML = state.cinemaPaused
        ? `${ic('play')}<span>Tiếp</span>`
        : `${ic('pause')}<span>Dừng</span>`;
    }
    if (elCinemaRecBtn) {
      elCinemaRecBtn.innerHTML = state.recording
        ? `${ic('video')}<span>Lưu Video</span>`
        : `${ic('video')}<span>Tải Video</span>`;
    }

    const pct = state.cinemaMode === 'full'
      ? ((state.currentIndex + state.progress) / Math.max(1, state.timeline.length)) * 100
      : state.progress * 100;
    if (elCinemaFill) elCinemaFill.style.width = `${Math.min(100, Math.max(0, pct)).toFixed(1)}%`;
  }

  function drawRecordingCompositeFrame() {
    if (!state.recording || !recordCanvas || !recordCtx) return;
    try {
      const rw = recordCanvas.width;
      const rh = recordCanvas.height;
      const grad = recordCtx.createRadialGradient(rw * 0.5, rh * 0.42, rw * 0.06, rw * 0.5, rh * 0.5, rw * 0.72);
      grad.addColorStop(0, '#181F2D');
      grad.addColorStop(0.74, '#0C0F16');
      grad.addColorStop(1, '#080A0F');
      recordCtx.fillStyle = grad;
      recordCtx.fillRect(0, 0, rw, rh);

      recordCtx.drawImage(canvasEl, 0, 0, rw, rh);

      const item = state.timeline[state.currentIndex];
      const barH = Math.round(rh * 0.10);
      recordCtx.fillStyle = 'rgba(9, 12, 19, 0.82)';
      recordCtx.fillRect(0, rh - barH, rw, barH);

      const pct = state.cinemaMode === 'full'
        ? (state.currentIndex + state.progress) / Math.max(1, state.timeline.length)
        : state.progress;
      recordCtx.fillStyle = '#F08224';
      recordCtx.fillRect(0, rh - barH, rw * Math.min(1, Math.max(0, pct)), 3);

      const runnersList = item?.parts ? Array.from(new Set(item.parts.map((x) => x[0]))).join(', ') : '';
      const isNip = Boolean(runnersList && state.progress < 0.36 && (state.cinemaMode !== 'full' || state.cinemaShowRunnerCuts));
      const phaseTag = isNip ? `✂ TÁCH VỈ RUNNER [${runnersList}]` : '⚙ ĐÓNG KHỚP LẮP RÁP';
      const decalTag = state.decalMode === 'none' ? 'CLEAN BUILD' : state.decalMode === 'batch_end' ? 'POST-DECAL' : 'DECAL GK';

      recordCtx.fillStyle = '#F08224';
      recordCtx.font = `700 ${Math.max(12, Math.round(rh * 0.021))}px ui-monospace, Menlo, monospace`;
      recordCtx.fillText(
        `RX-93 ν GUNDAM 1/100 • #${String(state.currentIndex + 1).padStart(2, '0')}/96 BƯỚC ${item ? item.step : ''} • ${phaseTag} • ${decalTag}`,
        20,
        rh - barH * 0.56
      );

      recordCtx.fillStyle = '#F4F5F7';
      recordCtx.font = `600 ${Math.max(13, Math.round(rh * 0.023))}px system-ui, -apple-system, sans-serif`;
      recordCtx.fillText(item ? item.title : '', 20, rh - barH * 0.20);
    } catch {
      // Safe against headless SwiftShader composite surface glitches
    }
  }

  function startCanvasVideoRecording() {
    if (state.recording) {
      stopCanvasVideoRecording();
      return;
    }
    if (!webglReady || !renderer) {
      showToast('Khung 3D WebGL chưa khả dụng — hãy thử khởi tạo lại 3D trước khi quay video.');
      return;
    }
    if (
      typeof MediaRecorder === 'undefined' ||
      !canvasEl ||
      typeof HTMLCanvasElement.prototype.captureStream !== 'function'
    ) {
      showToast('Trình duyệt hiện tại chưa hỗ trợ MediaRecorder .webm');
      return;
    }

    try {
      const rect = canvasEl.getBoundingClientRect();
      const scale = Math.min(1.5, 1280 / Math.max(320, rect.width || 640));
      recordCanvas = document.createElement('canvas');
      recordCanvas.width = Math.max(640, Math.round((rect.width || 640) * scale));
      recordCanvas.height = Math.max(400, Math.round((rect.height || 400) * scale));
      recordCtx = recordCanvas.getContext('2d');

      const mimeTypes = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4'
      ];
      const pickedMime = mimeTypes.find((m) => {
        try {
          return MediaRecorder.isTypeSupported(m);
        } catch {
          return false;
        }
      }) || '';

      const stream = recordCanvas.captureStream(30);
      recordedChunks = [];
      const item = state.timeline[state.currentIndex];
      const ext = pickedMime.includes('mp4') ? 'mp4' : 'webm';
      const cutSuffix = state.cinemaShowRunnerCuts ? 'CutSprue' : 'FastSnap';
      recordFileName = state.cinemaMode === 'full'
        ? `RX93-Nu-Gundam-Full-96-${cutSuffix}.${ext}`
        : `RX93-Nu-Gundam-Buoc-${item ? item.step : '1-1'}.${ext}`;

      videoRecorder = pickedMime
        ? new MediaRecorder(stream, { mimeType: pickedMime, videoBitsPerSecond: 4500000 })
        : new MediaRecorder(stream);

      videoRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
      };
      videoRecorder.onstop = () => {
        state.recording = false;
        updateCinemaHudUI();
        if (recordedChunks.length > 0) {
          try {
            const blob = new Blob(recordedChunks, { type: pickedMime || 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = recordFileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
            showToast(`Đã xuất file video ${recordFileName}!`);
          } catch {
            showToast('Đã hoàn tất phiên ghi video 3D');
          }
        }
        recordedChunks = [];
        videoRecorder = null;
        recordCanvas = null;
        recordCtx = null;
      };

      videoRecorder.start(200);
      state.recording = true;
      updateCinemaHudUI();
      showToast('Đang quay video 3D (30fps) — bấm "Thoát" để dừng và tải file .webm!');
    } catch (err) {
      state.recording = false;
      videoRecorder = null;
      recordCanvas = null;
      recordCtx = null;
      updateCinemaHudUI();
      showToast(`Chế độ ghi video không khả dụng trên thiết bị này (${err?.message || 'codec'})`);
    }
  }

  function stopCanvasVideoRecording() {
    try {
      if (videoRecorder && videoRecorder.state !== 'inactive') {
        videoRecorder.stop();
        return;
      }
    } catch {
      // Fallback cleanup below
    }
    state.recording = false;
    videoRecorder = null;
    recordCanvas = null;
    recordCtx = null;
    updateCinemaHudUI();
  }

  function startCinemaMode(mode = 'full', autoRecord = false) {
    closeStudioPopover();
    closeCinemaPopover();
    closeVideoExportPopover();
    if (!webglReady || !renderer) {
      showToast('Khung 3D WebGL chưa khả dụng — hãy thử khởi tạo lại 3D hoặc xem Sách 2D.');
      return;
    }
    if (state.activeTab !== 'studio') switchMainTab('studio');

    if (!state._preCinemaSnapshot) {
      state._preCinemaSnapshot = {
        stepId: state.timeline[state.currentIndex]?.step || '1-1',
        currentIndex: state.currentIndex,
        subAssemblyOnly: state.subAssemblyOnly,
        isolateStep: state.isolateStep,
        funnelAttack: state.funnelAttack
      };
    }

    state.cinemaMode = mode;
    state.stageMode = 'cinema';
    state.stageViewMode = 'cinema';
    state.cinemaPaused = false;
    state.cinemaUserCam = false;
    state.cinemaHoldTimer = 0;
    state.cinemaShowcaseTimer = 0;
    state.playing = false;

    if (mode === 'full') {
      state.cinemaSpeedIdx = state.cinemaShowRunnerCuts ? 1 : 2;
      state.cinemaSpeed = CINEMA_SPEEDS[state.cinemaSpeedIdx];
      state.subAssemblyOnly = false;
      state.isolateStep = false;
      state.funnelAttack = false;
      state.currentIndex = 0;
      state.progress = 0.0;
      sync3DDecalEngine();
      // Compute director camera BEFORE building Side-Rack sprue frame!
      focusCameraForCurrentStep(false);
      prepare3DForActiveItem();
      renderTimelineSidebar();
      renderActiveStepDetails();
      updatePlayButtonUI();
    } else {
      state.cinemaSpeedIdx = 0;
      state.cinemaSpeed = CINEMA_SPEEDS[0];
      state.progress = 0.0;
      sync3DDecalEngine();
      focusCameraForCurrentStep(false);
      prepare3DForActiveItem();
      updatePlayButtonUI();
    }

    controls.autoRotate = true;
    controls.autoRotateSpeed = mode === 'full' ? 0.95 : 0.85;
    renderStudioImmediate();
    updateCinemaHudUI();
    renderWorkshopExplainBar('stage_cinema');

    if (autoRecord) {
      requestAnimationFrame(() => startCanvasVideoRecording());
    }
  }

  function stopCinemaMode(opts = {}) {
    if (state.recording || videoRecorder) stopCanvasVideoRecording();
    closeStudioPopover();
    closeCinemaPopover();

    state.cinemaMode = null;
    state.cinemaPaused = false;
    state.cinemaUserCam = false;
    state.cinemaHoldTimer = 0;
    state.cinemaShowcaseTimer = 0;

    if (state._preCinemaSnapshot) {
      const snap = state._preCinemaSnapshot;
      state._preCinemaSnapshot = null;
      state.subAssemblyOnly = snap.subAssemblyOnly;
      state.isolateStep = snap.isolateStep;
      state.funnelAttack = snap.funnelAttack;
      if (!opts.keepCurrentStep) {
        const idx = state.timeline.findIndex((x) => x.step === snap.stepId);
        if (idx >= 0) state.currentIndex = idx;
      }
    }

    controls.autoRotate = state.autoOrbit;
    controls.autoRotateSpeed = 1.25;

    if (!opts.skipStageRestore) {
      state.stageMode = 'assemble';
      state.stageViewMode = 'assemble';
      sync3DDecalEngine();
      focusCameraForCurrentStep(false);
      prepare3DForActiveItem();
      renderStudioImmediate();
      renderTimelineSidebar();
      renderActiveStepDetails();
      renderWorkshopExplainBar('stage_assemble');
    }
    updateCinemaHudUI();
    updatePlayButtonUI();
  }

  // --------------------------------------------------------------------------
  // POPOVERS, DRAWERS, MAIN TAB SWITCHING & ALL UI EVENT BINDINGS
  // --------------------------------------------------------------------------
  const elStudioOptBtn = document.getElementById('btnStudioOptions');
  const elStudioPopover = document.getElementById('studioOptionsPopover');
  const elVideoExportBtn = document.getElementById('btnVideoExportMenu');
  const elVideoExportPopover = document.getElementById('videoExportPopover');
  const elHeaderProgressBtn = document.getElementById('btnHeaderProgress');
  const elHeaderProgressPopover = document.getElementById('headerProgressPopover');
  const elMobileBackdrop = document.getElementById('mobileDrawerBackdrop');
  const elStudioGrid = document.getElementById('tab-3d');
  const elToggleLeftBtn = document.getElementById('btnToggleLeftSidebar');
  const elToggleRightBtn = document.getElementById('btnToggleRightSidebar');
  const elWorkspaceSplit = document.getElementById('stageWorkspaceSplit');
  const elQuickRefPane = document.getElementById('studioQuickRefPane');
  const elQuickRefBody = document.getElementById('quickRefBody');
  const elQuickRefStepLabel = document.getElementById('quickRefStepLabel');
  const elQuickRefToggleSplit = document.getElementById('btnQuickRefToggleSplit');
  const elFirstVisitTip = document.getElementById('workshopFirstVisitTip');

  function closeStudioPopover() {
    if (!elStudioPopover) return;
    elStudioPopover.classList.remove('is-open');
    elStudioOptBtn?.setAttribute('aria-expanded', 'false');
  }

  function closeVideoExportPopover() {
    if (!elVideoExportPopover) return;
    elVideoExportPopover.classList.remove('is-open');
    elVideoExportBtn?.setAttribute('aria-expanded', 'false');
  }

  const headerProgressPopoverCtrl = initHeaderProgressPopover({
    triggerBtn: elHeaderProgressBtn,
    popoverEl: elHeaderProgressPopover,
    onBeforeOpen: () => {
      closeStudioPopover();
      closeCinemaPopover();
      closeVideoExportPopover();
    }
  });

  function closeHeaderProgressPopover() {
    headerProgressPopoverCtrl.close();
  }

  function closeMobileDrawers() {
    document.querySelectorAll('.is-drawer-open').forEach((el) => el.classList.remove('is-drawer-open'));
    if (elMobileBackdrop) elMobileBackdrop.classList.remove('is-open');
  }

  function openMobileDrawer(drawerId) {
    closeMobileDrawers();
    closeStudioPopover();
    closeCinemaPopover();
    closeVideoExportPopover();
    closeHeaderProgressPopover();
    const el = document.getElementById(drawerId);
    if (!el) return;
    el.classList.add('is-drawer-open');
    if (elMobileBackdrop) elMobileBackdrop.classList.add('is-open');
  }

  // Collapsible Left / Right Sidebars (Desktop Hands-Busy Stage Expansion)
  function syncSidebarCollapseUI() {
    if (elStudioGrid) {
      elStudioGrid.classList.toggle('is-left-collapsed', Boolean(state.leftSidebarCollapsed));
      elStudioGrid.classList.toggle('is-right-collapsed', Boolean(state.rightSidebarCollapsed));
    }
    if (elToggleLeftBtn) {
      elToggleLeftBtn.classList.toggle('is-active', Boolean(state.leftSidebarCollapsed));
      elToggleLeftBtn.setAttribute('aria-pressed', String(Boolean(state.leftSidebarCollapsed)));
    }
    if (elToggleRightBtn) {
      elToggleRightBtn.classList.toggle('is-active', Boolean(state.rightSidebarCollapsed));
      elToggleRightBtn.setAttribute('aria-pressed', String(Boolean(state.rightSidebarCollapsed)));
    }
    requestAnimationFrame(() => {
      handleResize();
      renderStudioImmediate();
    });
  }

  elToggleLeftBtn?.addEventListener('click', () => {
    state.leftSidebarCollapsed = !state.leftSidebarCollapsed;
    syncSidebarCollapseUI();
  });
  elToggleRightBtn?.addEventListener('click', () => {
    state.rightSidebarCollapsed = !state.rightSidebarCollapsed;
    syncSidebarCollapseUI();
  });

  // Quick-Peek Reference Pane (Slide-Over Drawer OR Split View for Current Step 2D / Original Scan)
  function renderQuickRefPane() {
    if (!elQuickRefPane || !elQuickRefBody) return;
    const item = state.timeline[state.currentIndex];
    const stepId = item ? item.step : getActiveBuildStepId();
    const stObj = STEP_BY_ID.get(stepId);
    const wfStep = STEP_WF_BY_ID.get(stepId);
    const seqStr = String(state.currentIndex + 1).padStart(2, '0');

    if (elQuickRefStepLabel) {
      elQuickRefStepLabel.textContent = `#${seqStr} / 96 • Bước ${stepId}${item ? ` — ${item.title}` : ''}`;
    }

    document.querySelectorAll('[data-quick-ref-mode]').forEach((btn) => {
      const isCur = btn.dataset.quickRefMode === state.quickRefMode;
      btn.classList.toggle('is-active', isCur);
      btn.setAttribute('aria-pressed', String(isCur));
    });

    if (elQuickRefToggleSplit) {
      elQuickRefToggleSplit.classList.toggle('is-on', Boolean(state.quickRefSplit));
      elQuickRefToggleSplit.setAttribute('aria-pressed', String(Boolean(state.quickRefSplit)));
    }
    if (elWorkspaceSplit) {
      elWorkspaceSplit.classList.toggle('is-split-mode', Boolean(state.quickRefOpen && state.quickRefSplit));
    }

    if (state.quickRefMode === 'scan') {
      const pageKey = (stObj && stObj.pageKey) || (item && item.pageKey) || 'sec1';
      const pageMeta = ORIG_PAGES_MANIFEST.find((p) => p.key === pageKey);
      const imgSrc = MANUAL_PACK[pageKey] || `/manuals/${pageKey}.webp`;
      const pageTitle = pageMeta
        ? `Trang ${String(pageMeta.num).padStart(2, '0')} / 37 — ${pageMeta.title}`
        : `Trang scan gốc (${pageKey})`;
      elQuickRefBody.innerHTML = `
        <div class="quick-ref-scan-wrap">
          <div style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:700;color:#111827">
            <span>${escapeHtml(pageTitle)}</span>
            <button type="button" class="paper-btn-outline" data-quick-zoom-orig="${escapeHtml(pageKey)}" data-quick-zoom-title="${escapeHtml(pageTitle)}">
              ${ic('zoom')}<span>Phóng to</span>
            </button>
          </div>
          <img src="${imgSrc}" alt="${escapeHtml(pageTitle)}" data-quick-zoom-orig="${escapeHtml(pageKey)}" data-quick-zoom-title="${escapeHtml(pageTitle)}">
        </div>
      `;
    } else if (stObj) {
      const supplyStripHTML = wfStep ? renderStep2DSupplyStripHTML(wfStep, stObj) : '';
      const decalBannerHTML = renderStep2DDecalBannerHTML(stObj, state.decalMode);
      const svg2d = render2DAssemblyDiagramSVG(stObj, VERIFIED_RUNNERS, { decalMode: state.decalMode });
      const microStrip = renderMicroStepsStripHTML(stObj, VERIFIED_RUNNERS);
      elQuickRefBody.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:8px">
          ${supplyStripHTML}
          ${decalBannerHTML}
          <div class="svg-paper-frame" data-quick-zoom-2d="${escapeHtml(stObj.step)}" title="Bấm để phóng to bản vẽ kỹ thuật 2D">
            ${svg2d}
          </div>
          ${microStrip}
        </div>
      `;
    }
  }

  function openQuickRefPane(mode = '2d') {
    if (!elQuickRefPane) return;
    closeStudioPopover();
    closeCinemaPopover();
    closeVideoExportPopover();
    closeHeaderProgressPopover();
    state.quickRefMode = mode === 'scan' ? 'scan' : '2d';
    state.quickRefOpen = true;
    elQuickRefPane.hidden = false;
    renderQuickRefPane();
    if (state.quickRefSplit) {
      requestAnimationFrame(() => {
        handleResize();
        renderStudioImmediate();
      });
    }
  }

  function closeQuickRefPane() {
    if (!elQuickRefPane || !state.quickRefOpen) return;
    state.quickRefOpen = false;
    elQuickRefPane.hidden = true;
    if (elWorkspaceSplit) elWorkspaceSplit.classList.remove('is-split-mode');
    requestAnimationFrame(() => {
      handleResize();
      renderStudioImmediate();
    });
  }

  document.querySelectorAll('[data-quick-ref-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.quickRefMode = btn.dataset.quickRefMode === 'scan' ? 'scan' : '2d';
      renderQuickRefPane();
    });
  });
  elQuickRefToggleSplit?.addEventListener('click', () => {
    state.quickRefSplit = !state.quickRefSplit;
    renderQuickRefPane();
    requestAnimationFrame(() => {
      handleResize();
      renderStudioImmediate();
    });
  });
  document.getElementById('btnQuickRefOpenFullTab')?.addEventListener('click', () => {
    const mode = state.quickRefMode;
    const item = state.timeline[state.currentIndex];
    closeQuickRefPane();
    if (mode === 'scan') {
      if (item) openOrigScanToPageKey(item.pageKey || 'sec1');
      else switchMainTab('original');
    } else {
      open2DPDFToStep(getActiveBuildStepId());
    }
  });
  document.getElementById('btnQuickRefClose')?.addEventListener('click', closeQuickRefPane);
  elQuickRefBody?.addEventListener('click', (e) => {
    const zoomOrig = e.target.closest('[data-quick-zoom-orig]');
    if (zoomOrig) {
      openOrigManualZoom(zoomOrig.getAttribute('data-quick-zoom-orig'), zoomOrig.getAttribute('data-quick-zoom-title'));
      return;
    }
    const zoom2d = e.target.closest('[data-quick-zoom-2d]');
    if (zoom2d) {
      const stObj = STEP_BY_ID.get(zoom2d.getAttribute('data-quick-zoom-2d'));
      if (stObj) open2DZoomModal(stObj);
    }
  });

  // First-Visit Dismissible Tip (Never eats permanent vertical space once dismissed)
  function initFirstVisitTip() {
    if (!elFirstVisitTip) return;
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(INTRO_TIP_STORAGE_KEY) === '1';
    } catch {
      dismissed = false;
    }
    elFirstVisitTip.hidden = dismissed || !webglReady;
  }
  document.getElementById('btnDismissIntroTip')?.addEventListener('click', () => {
    if (elFirstVisitTip) elFirstVisitTip.hidden = true;
    try {
      window.localStorage.setItem(INTRO_TIP_STORAGE_KEY, '1');
    } catch {
      // ignore private mode storage errors
    }
  });

  // WebGL Fallback Recovery & Static-Tab Jump Actions
  document.querySelectorAll('[data-fallback-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchMainTab(btn.getAttribute('data-fallback-tab'));
    });
  });
  document.getElementById('btnRetryWebGL')?.addEventListener('click', () => {
    showWebGLStatus('loading');
    try {
      if (studioEnvRT) {
        try { studioEnvRT.dispose(); } catch { /* ignore */ }
        studioEnvRT = null;
      }
      scene.environment = null;
      if (renderer) {
        try { renderer.dispose(); } catch { /* ignore */ }
        renderer = null;
      }
      renderer = createWebGLRendererSafe();
      installStudioEnvironment(renderer);
      if (gundamParts.length === 0) {
        const built = buildSculptedNuGundam(gundamRoot, KIT);
        gundamParts = built.parts || [];
        funnelUnits = built.funnelUnits || [];
        gundamRoot.updateMatrixWorld(true);
        GUNDAM_PART_BY_GROUP.clear();
        for (const p of gundamParts) {
          p.homeBox = new THREE.Box3().setFromObject(p.group);
          p.homeBoxCenter = p.homeBox.getCenter(new THREE.Vector3());
          GUNDAM_PART_BY_GROUP.set(p.group, p);
        }
        recomputeSectionFloorY();
      }
      webglReady = true;
      webglError = null;
      prewarmWebGLResourcesOnce();
      handleResize();
      sync3DColorAndXrayEngine();
      sync3DDecalEngine();
      focusCameraForCurrentStep(true);
      prepare3DForActiveItem();
      renderStudioImmediate();
      hideWebGLStatus();
      showToast('Đã khởi tạo lại Xưởng 3D thành công!');
    } catch (err) {
      if (studioEnvRT) {
        try { studioEnvRT.dispose(); } catch { /* ignore */ }
        studioEnvRT = null;
      }
      scene.environment = null;
      if (renderer) {
        try { renderer.dispose(); } catch { /* ignore */ }
      }
      renderer = null;
      webglReady = false;
      webglError = (err && err.message) ? String(err.message) : 'WebGL context unavailable';
      showWebGLStatus('error', webglError);
    }
  });

  // Complete Step + Advance Next Helper (Used by Large CTA Button & Enter Shortcut)
  function completeCurrentStepAndAdvance() {
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    const cur = state.timeline[state.currentIndex];
    if (cur) setStepCompleted(cur.id, true);
    if (state.currentIndex < state.timeline.length - 1) {
      selectStepIndex(state.currentIndex + 1, true);
    } else {
      renderActiveStepDetails();
      showToast('Chúc mừng! Bạn đã hoàn tất toàn bộ 96 bước lắp RX-93 ν Gundam!');
    }
  }
  document.getElementById('btnCompleteAndNext')?.addEventListener('click', completeCurrentStepAndAdvance);

  elStudioOptBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeCinemaPopover();
    closeVideoExportPopover();
    closeHeaderProgressPopover();
    const next = !elStudioPopover.classList.contains('is-open');
    elStudioPopover.classList.toggle('is-open', next);
    elStudioOptBtn.setAttribute('aria-expanded', String(next));
  });

  elCinemaMenuBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeStudioPopover();
    closeVideoExportPopover();
    closeHeaderProgressPopover();
    const next = !elCinemaPopover.classList.contains('is-open');
    elCinemaPopover.classList.toggle('is-open', next);
    elCinemaMenuBtn.setAttribute('aria-expanded', String(next));
    renderWorkshopExplainBar('stage_cinema');
  });

  elVideoExportBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeStudioPopover();
    closeCinemaPopover();
    closeHeaderProgressPopover();
    const next = !elVideoExportPopover.classList.contains('is-open');
    elVideoExportPopover.classList.toggle('is-open', next);
    elVideoExportBtn.setAttribute('aria-expanded', String(next));
  });

  document.addEventListener('click', (e) => {
    if (elStudioPopover && !elStudioPopover.contains(e.target) && !elStudioOptBtn?.contains(e.target)) {
      closeStudioPopover();
    }
    if (elCinemaPopover && !elCinemaPopover.contains(e.target) && !elCinemaMenuBtn?.contains(e.target)) {
      closeCinemaPopover();
    }
    if (elVideoExportPopover && !elVideoExportPopover.contains(e.target) && !elVideoExportBtn?.contains(e.target)) {
      closeVideoExportPopover();
    }
  });

  // Stage Mode Buttons
  document.getElementById('btnModeAssemble')?.addEventListener('click', () => setStageMode('assemble'));
  document.getElementById('btnFullHeroView')?.addEventListener('click', () => setStageMode('fullkit'));
  document.getElementById('btnModeDecalPass')?.addEventListener('click', () => {
    setStageMode('decal_pass', { zoneId: state.activeDecalZone || 'DZ-01', autoBatchEnd: state.decalMode !== 'none' });
  });
  elBtnReturnAssemble?.addEventListener('click', () => setStageMode('assemble'));

  // Color Mode Controls
  document.getElementById('btnWorkshopColor')?.addEventListener('click', () => {
    setColorMode(state.colorMode === 'verified' ? 'gray_cad' : 'verified');
  });
  document.getElementById('btnToggleColorMode')?.addEventListener('click', () => {
    setColorMode(state.colorMode === 'verified' ? 'gray_cad' : 'verified');
    closeStudioPopover();
  });
  document.querySelectorAll('[data-color-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setColorMode(btn.dataset.colorMode));
  });

  // X-Ray Mode Controls
  const XRAY_CYCLE = ['off', 'ghost', 'frame_only'];
  function cycleXrayMode() {
    const idx = XRAY_CYCLE.indexOf(state.xrayMode);
    setXrayMode(XRAY_CYCLE[(idx + 1) % XRAY_CYCLE.length]);
  }
  document.getElementById('btnWorkshopXray')?.addEventListener('click', cycleXrayMode);
  document.getElementById('btnToggleXray')?.addEventListener('click', () => {
    cycleXrayMode();
    closeStudioPopover();
  });
  document.querySelectorAll('[data-xray-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setXrayMode(btn.dataset.xrayMode));
  });

  // Decal Mode 3-Way Controls (both 3D Display popover & Sách 2D toolbar!)
  document.querySelectorAll('[data-decal-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setDecalMode(btn.dataset.decalMode));
  });
  const DECAL_CYCLE = ['step', 'none', 'batch_end'];
  function cycleDecalMode() {
    const idx = DECAL_CYCLE.indexOf(state.decalMode);
    setDecalMode(DECAL_CYCLE[(idx + 1) % DECAL_CYCLE.length]);
  }
  document.getElementById('btnCinemaMenuDecal')?.addEventListener('click', (e) => {
    e.stopPropagation();
    cycleDecalMode();
  });
  document.getElementById('btnCinemaDecal')?.addEventListener('click', cycleDecalMode);

  // Scope, Isolate, Labels, 12 Funnel, Cinema Runner Cuts
  function toggleScopeMode() {
    state.subAssemblyOnly = !state.subAssemblyOnly;
    focusCameraForCurrentStep(false);
    prepare3DForActiveItem();
    renderStudioImmediate();
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar(state.subAssemblyOnly ? 'scope_sub' : 'scope_body');
    persistLocalState();
  }
  document.getElementById('btnWorkshopScope')?.addEventListener('click', toggleScopeMode);
  document.getElementById('btnToggleSubAssembly')?.addEventListener('click', () => {
    toggleScopeMode();
    closeStudioPopover();
  });

  function toggleIsolateMode() {
    state.isolateStep = !state.isolateStep;
    if (state.stageMode === 'fullkit' || state.stageMode === 'decal_pass') {
      state.stageMode = 'assemble';
      state.stageViewMode = 'assemble';
      sync3DDecalEngine();
    }
    focusCameraForCurrentStep(false);
    renderStudioImmediate();
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar(state.isolateStep ? 'isolate_on' : 'isolate_off');
    persistLocalState();
  }
  document.getElementById('btnWorkshopIsolate')?.addEventListener('click', toggleIsolateMode);
  document.getElementById('btnToggleIsolate')?.addEventListener('click', () => {
    toggleIsolateMode();
    closeStudioPopover();
  });

  function setLabelsEnabled(next) {
    state.showLabels = Boolean(next);
    if (!state.showLabels) updateFloatingLabels([]);
    markSceneDirty(2);
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar(state.showLabels ? 'labels_on' : 'labels_off');
    persistLocalState();
  }
  document.getElementById('btnToggleLabels')?.addEventListener('click', () => setLabelsEnabled(!state.showLabels));
  document.getElementById('btnToggleLabelsMenu')?.addEventListener('click', () => {
    setLabelsEnabled(!state.showLabels);
    closeStudioPopover();
  });

  function toggleFunnelAttackMode() {
    state.funnelAttack = !state.funnelAttack;
    if (state.funnelAttack && state.stageMode === 'assemble') {
      const cur = state.timeline[state.currentIndex];
      const curRank = cur ? (activeTimelineStepRank.get(cur.step) ?? 0) : 0;
      const readyRank = activeTimelineStepRank.get('11-7') ?? 92;
      if (curRank < readyRank) {
        setStageMode('fullkit', { silentExplain: true });
      }
    }
    renderStudioImmediate();
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar(state.funnelAttack ? 'funnel_on' : 'funnel_off');
    persistLocalState();
  }
  document.getElementById('btnToggleFunnel')?.addEventListener('click', toggleFunnelAttackMode);
  document.getElementById('btnToggleFunnelMenu')?.addEventListener('click', () => {
    toggleFunnelAttackMode();
    closeStudioPopover();
  });

  document.querySelectorAll('[data-cinema-runner-cuts], #btnCinemaMenuRunnerCuts').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setCinemaRunnerCuts(!state.cinemaShowRunnerCuts);
    });
  });

  // Cinema Menu, Video Export Menu & HUD Buttons
  document.getElementById('btnStartFullMovie')?.addEventListener('click', () => startCinemaMode('full', false));
  document.getElementById('btnStartStepVideo')?.addEventListener('click', () => startCinemaMode('step', false));
  document.getElementById('btnQuickExportStepVideo')?.addEventListener('click', () => {
    closeVideoExportPopover();
    startCinemaMode('step', true);
  });
  document.getElementById('btnQuickExportFullVideo')?.addEventListener('click', () => {
    closeVideoExportPopover();
    startCinemaMode('full', true);
  });

  elCinemaSpeedBtn?.addEventListener('click', () => {
    state.cinemaSpeedIdx = (state.cinemaSpeedIdx + 1) % CINEMA_SPEEDS.length;
    state.cinemaSpeed = CINEMA_SPEEDS[state.cinemaSpeedIdx];
    updateCinemaHudUI();
  });
  elCinemaPauseBtn?.addEventListener('click', () => {
    state.cinemaPaused = !state.cinemaPaused;
    controls.autoRotate = !state.cinemaPaused && !state.cinemaUserCam;
    updateCinemaHudUI();
  });
  elCinemaAutoCamBtn?.addEventListener('click', () => {
    state.cinemaUserCam = false;
    controls.autoRotate = !state.cinemaPaused;
    focusCameraForCurrentStep(false);
    if (state.cinemaMode === 'full') prepare3DForActiveItem();
    updateCinemaHudUI();
    showToast('Đã bật lại góc quay đạo diễn tự bám theo bước lắp');
  });
  elCinemaRecBtn?.addEventListener('click', startCanvasVideoRecording);
  document.getElementById('btnCinemaExit')?.addEventListener('click', () => stopCinemaMode());

  // Camera Presets & 360° Auto-Orbit (Single Canonical Home: #camPresetsDock)
  const btnToggleOrbitMenu = document.getElementById('btnToggleOrbit');
  const btnDockOrbit = document.getElementById('btnDockOrbit');
  function setAutoOrbit(next) {
    state.autoOrbit = Boolean(next);
    controls.autoRotate = state.autoOrbit;
    controls.autoRotateSpeed = state.cinemaMode ? 0.95 : 1.25;
    btnToggleOrbitMenu?.classList.toggle('is-on', state.autoOrbit);
    btnDockOrbit?.classList.toggle('is-on', state.autoOrbit);
  }
  btnToggleOrbitMenu?.addEventListener('click', () => {
    setAutoOrbit(!state.autoOrbit);
    closeStudioPopover();
  });
  btnDockOrbit?.addEventListener('click', () => setAutoOrbit(!state.autoOrbit));
  document.querySelectorAll('[data-cam-angle]').forEach((btn) => {
    btn.addEventListener('click', () => applyCameraAnglePreset(btn.dataset.camAngle));
  });
  document.getElementById('btnResetCam')?.addEventListener('click', () => {
    applyCameraAnglePreset('reset');
    closeStudioPopover();
  });

  // Mobile Drawers
  document.querySelectorAll('[data-open-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => openMobileDrawer(btn.dataset.openDrawer));
  });
  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', closeMobileDrawers);
  });
  elMobileBackdrop?.addEventListener('click', closeMobileDrawers);

  // Dialog Closing & Light-Dismiss Fallback (modern-web-guidance)
  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => btn.closest('dialog')?.close());
  });
  document.querySelectorAll('dialog').forEach((dlg) => {
    dlg.addEventListener('close', () => {
      dlg.returnValue = '';
    });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (ev) => {
        const r = dlg.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      };
      dlg.addEventListener('pointerdown', (ev) => {
        pressedOutside = isOutside(ev);
      });
      dlg.addEventListener('pointerup', (ev) => {
        if (pressedOutside && isOutside(ev)) dlg.close();
      });
    }
  });

  // Hands-Busy Keyboard Shortcuts (←/→ Step, Space Play/Pause, Enter Complete+Next, Esc Close)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      closeQuickRefPane();
      closeMobileDrawers();
      closeStudioPopover();
      closeCinemaPopover();
      closeVideoExportPopover();
      closeHeaderProgressPopover();
      if (state.cinemaMode) stopCinemaMode();
      return;
    }
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    if (document.querySelector('dialog[open]')) return;
    if (state.activeTab !== 'studio') return;

    if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
      e.preventDefault();
      completeCurrentStepAndAdvance();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (state.cinemaMode) {
        state.cinemaPaused = !state.cinemaPaused;
        controls.autoRotate = !state.cinemaPaused && !state.cinemaUserCam;
        updateCinemaHudUI();
      } else {
        if (!state.playing && state.progress >= 0.99) state.progress = 0;
        state.playing = !state.playing;
        updatePlayButtonUI();
      }
    } else if (e.key === 'ArrowRight' && !state.cinemaMode) {
      e.preventDefault();
      selectStepIndex(state.currentIndex + 1, true);
    } else if (e.key === 'ArrowLeft' && !state.cinemaMode) {
      e.preventDefault();
      selectStepIndex(state.currentIndex - 1, true);
    } else if (e.key === 'r' || e.key === 'R') {
      state.progress = 0;
      state.playing = true;
      updatePlayButtonUI();
    } else if (e.key === 'l' || e.key === 'L') {
      setLabelsEnabled(!state.showLabels);
    } else if (e.key === 'd' || e.key === 'D') {
      cycleDecalMode();
    } else if (e.key === 'o' || e.key === 'O') {
      setAutoOrbit(!state.autoOrbit);
    } else if (e.key === 'm' || e.key === 'M') {
      if (state.cinemaMode) stopCinemaMode();
      else startCinemaMode('full', false);
    }
  });

  // Main Tab Switcher (Always Works Even When WebGL Is Unavailable!)
  function switchMainTab(rawTarget, opts = {}) {
    const target = normalizeTabTarget(rawTarget) || 'studio';
    closeMobileDrawers();
    closeStudioPopover();
    closeCinemaPopover();
    closeVideoExportPopover();
    closeHeaderProgressPopover();
    if (target !== 'studio' && state.cinemaMode) stopCinemaMode();

    state.activeTab = target;
    tabBtns.forEach((b) => {
      const active = b.dataset.mainTab === target;
      b.setAttribute('aria-selected', String(active));
      b.classList.toggle('is-active', active);
    });
    tabPanels.forEach((p) => {
      p.hidden = p.dataset.panel !== target;
    });
    syncTabSlider();
    render3DDecalPassHudUI();

    if (target === 'studio') {
      handleResize();
      renderStudioImmediate();
      if (webglReady && !opts.preserveDecalZoneCam) {
        requestAnimationFrame(() => {
          handleResize();
          if (state.stageMode === 'decal_pass') {
            focusCameraOnDecalZone(state.activeDecalZone, true);
          } else if (!camGoal.active) {
            focusCameraForCurrentStep(true);
          }
          renderStudioImmediate();
        });
      }
    } else if (target === 'manual2d') {
      buildContinuous2DPDF();
      if (!opts.skipAutoScroll) {
        const activeStep = getActiveBuildStepId();
        scrollTo2DPDFElement(`pdf2d-step-${activeStep}`);
      }
    } else if (target === 'original') {
      if (!state.pdfOrigBuilt) buildContinuousOrigScanPDF();
    } else if (target === 'runners') {
      renderRunnerCardsGrid();
    }
  }

  tabBtns.forEach((btn) => btn.addEventListener('click', () => switchMainTab(btn.dataset.mainTab)));

  elTabsList?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const list = Array.from(tabBtns);
    const idx = list.findIndex((b) => b.classList.contains('is-active'));
    if (idx < 0) return;
    e.preventDefault();
    const next = list[(idx + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length];
    next.focus();
    switchMainTab(next.dataset.mainTab);
  });

  // Right-Panel Quick-Peek Triggers (Open Slide-Over / Split View Without Leaving 3D!)
  document.getElementById('btnJumpTo2DPDF')?.addEventListener('click', () => {
    openQuickRefPane('2d');
  });
  document.getElementById('btnJumpToOrigScan')?.addEventListener('click', () => {
    openQuickRefPane('scan');
  });
  document.getElementById('btnJumpMasterDecal2D')?.addEventListener('click', () => {
    scrollTo2DPDFElement('decalMasterPanel');
  });
  document.getElementById('pdf2dPhaseJump')?.addEventListener('change', (e) => {
    const val = e.target.value;
    if (val === 'cover') scrollTo2DPDFElement('pdf2d-cover');
    else if (val === 'master-decal' || val === 'decal-master') scrollTo2DPDFElement('decalMasterPanel');
    else scrollTo2DPDFElement(`pdf2d-${val}`);
  });
  document.getElementById('pdf2dZoomSlider')?.addEventListener('input', (e) => {
    const pct = Number(e.target.value) || 100;
    document.getElementById('pdf2dZoomVal').textContent = `${pct}%`;
    document.documentElement.style.setProperty('--pdf2d-scale', String(pct / 100));
  });
  document.getElementById('btnPrint2DPDF')?.addEventListener('click', () => {
    renderAll2DPagesImmediately();
    setTimeout(() => window.print(), 120);
  });

  document.getElementById('pdfOrigFilterSelect')?.addEventListener('change', (e) => {
    state.origFilter = e.target.value;
    buildContinuousOrigScanPDF();
    if (elPdfOrigViewport) elPdfOrigViewport.scrollTop = 0;
  });
  document.getElementById('pdfOrigZoomSlider')?.addEventListener('input', (e) => {
    const pct = Number(e.target.value) || 100;
    document.getElementById('pdfOrigZoomVal').textContent = `${pct}%`;
    document.documentElement.style.setProperty('--pdforig-scale', String(pct / 100));
  });
  document.getElementById('btnPrintOrigPDF')?.addEventListener('click', () => window.print());

  // Route Mode & Timeline Controls
  function setRouteMode(mode, targetStepId = null) {
    const cleanMode = mode === 'orig' ? 'orig' : 'smart';
    const keepStep = targetStepId && VALID_96_STEP_SET.has(targetStepId)
      ? targetStepId
      : getActiveBuildStepId();
    state.routeMode = cleanMode;
    state.timeline = buildTimeline(cleanMode);
    rebuildActiveTimelineRank();
    const found = state.timeline.findIndex((x) => x.step === keepStep);
    const nextIdx = found >= 0 ? found : 0;

    if (state.stageMode === 'fullkit' || state.stageMode === 'decal_pass') {
      state.currentIndex = nextIdx;
      renderTimelineSidebar();
      renderActiveStepDetails();
      syncWorkshopSwitchesUI();
      updateHeaderProgressKPIs();
      persistLocalState();
      return;
    }
    selectStepIndex(nextIdx, true);
    updateHeaderProgressKPIs();
  }

  document.getElementById('btnModeSmart')?.addEventListener('click', () => {
    setRouteMode('smart', getActiveBuildStepId());
  });
  document.getElementById('btnModeOrig')?.addEventListener('click', () => {
    setRouteMode('orig', getActiveBuildStepId());
  });

  elSectionJump?.addEventListener('change', (e) => {
    state.sectionJump = e.target.value;
    renderTimelineSidebar();
    if (state.sectionJump !== 'all') {
      const firstStepIdx = state.timeline.findIndex((x) => String(x.secId) === state.sectionJump);
      if (firstStepIdx >= 0) selectStepIndex(firstStepIdx, true);
    }
  });

  document.getElementById('btnPrevStep')?.addEventListener('click', () => {
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    selectStepIndex(state.currentIndex - 1, true);
  });
  document.getElementById('btnNextStep')?.addEventListener('click', () => {
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    const cur = state.timeline[state.currentIndex];
    if (cur) setStepCompleted(cur.id, true);
    selectStepIndex(state.currentIndex + 1, true);
  });

  elPlayPauseBtn?.addEventListener('click', () => {
    if (state.cinemaMode) stopCinemaMode();
    if (state.stageMode === 'fullkit' || state.stageMode === 'decal_pass') {
      setStageMode('assemble');
      state.playing = true;
      updatePlayButtonUI();
      return;
    }
    if (!state.playing && state.progress >= 0.99) state.progress = 0;
    state.playing = !state.playing;
    updatePlayButtonUI();
  });
  document.getElementById('btnReplayStep')?.addEventListener('click', () => {
    closeVideoExportPopover();
    if (state.stageMode !== 'assemble') setStageMode('assemble');
    state.progress = 0;
    state.playing = true;
    updatePlayButtonUI();
  });
  elProgressSlider?.addEventListener('input', () => {
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    if (state.stageMode !== 'assemble') {
      state.stageMode = 'assemble';
      state.stageViewMode = 'assemble';
      sync3DDecalEngine();
      syncWorkshopSwitchesUI();
    }
    state.playing = false;
    updatePlayButtonUI();
    state.progress = Number(elProgressSlider.value) / 100;
    renderStudioImmediate();
    updateProgressReadout();
  });

  const elCycleSpeedBtn = document.getElementById('btnCycleSpeed');
  elCycleSpeedBtn?.addEventListener('click', () => {
    state.speedIdx = (state.speedIdx + 1) % SPEED_PRESETS.length;
    state.speed = SPEED_PRESETS[state.speedIdx];
    elCycleSpeedBtn.textContent = `${state.speed.toFixed(1)}×`;
  });

  elDoneStepCheckbox?.addEventListener('change', () => {
    const cur = state.timeline[state.currentIndex];
    if (!cur) return;
    setStepCompleted(cur.id, elDoneStepCheckbox.checked);
    renderActiveStepDetails();
  });

  // 37 Runner Filter & Search Controls
  elRunnerPhaseFilter?.addEventListener('change', (e) => {
    state.runnerFilterPhase = e.target.value;
    renderRunnerCardsGrid();
  });
  elRunnerQuickFilters?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-runner-filter]');
    if (!btn) return;
    state.runnerFilterPhase = btn.dataset.runnerFilter;
    renderRunnerCardsGrid();
  });
  elRunnerSearchInput?.addEventListener('input', (e) => {
    state.runnerSearch = e.target.value;
    renderRunnerCardsGrid();
  });

  // --------------------------------------------------------------------------
  // LIVE READ-ONLY DIAGNOSTICS CONTRACT (window.__RX93_STUDIO_DEBUG__)
  // --------------------------------------------------------------------------
  function getDebugState() {
    const retiredSet = computeRetiredRunnersFromSteps(state.completedSteps);
    const visiblePartCount = gundamParts.reduce(
      (acc, p) => acc + (p.group && p.group.visible ? 1 : 0),
      0
    );
    const activeStep = getActiveBuildStepId();
    const effStage = state.cinemaMode ? 'cinema' : state.stageMode;
    return {
      webglReady: Boolean(webglReady),
      webglError: webglError || null,
      quickRefOpen: Boolean(state.quickRefOpen),
      quickRefMode: state.quickRefMode,
      quickRefSplit: Boolean(state.quickRefSplit),
      leftSidebarCollapsed: Boolean(state.leftSidebarCollapsed),
      rightSidebarCollapsed: Boolean(state.rightSidebarCollapsed),
      routeMode: state.routeMode,
      currentStep: activeStep,
      stepId: activeStep,
      step: activeStep,
      cinemaCurrentStep: state.timeline[state.currentIndex]?.step || activeStep,
      stageMode: effStage,
      stageViewMode: effStage,
      colorMode: state.colorMode,
      xrayMode: state.xrayMode,
      decalMode: state.decalMode,
      activeDecalZone: state.stageMode === 'decal_pass' ? state.activeDecalZone : state.activeDecalZone,
      isolateStep: Boolean(state.isolateStep),
      isolate: Boolean(state.isolateStep),
      subAssemblyOnly: Boolean(state.subAssemblyOnly),
      showLabels: Boolean(state.showLabels),
      funnelAttack: Boolean(state.funnelAttack),
      cinemaMode: state.cinemaMode,
      cinemaPaused: Boolean(state.cinemaPaused),
      cinemaSpeed: state.cinemaSpeed,
      cinemaShowRunnerCuts: Boolean(state.cinemaShowRunnerCuts),
      recording: Boolean(state.recording),
      completedSteps: Array.from(state.completedSteps),
      inspectedRunners: Array.from(state.inspectedRunners),
      inspectedExtras: Array.from(state.inspectedExtras),
      retiredRunners: Array.from(retiredSet),
      decalZonesDone: Array.from(state.decalZonesDone),
      notes: state.notes,
      visiblePartCount,
      visibleParts: visiblePartCount
    };
  }

  function getDebugCameraInfo() {
    return {
      position: camera.position.toArray(),
      target: controls.target.toArray(),
      distance: camera.position.distanceTo(controls.target),
      zoomToCursor: Boolean(controls.zoomToCursor),
      dampingFactor: controls.dampingFactor,
      minDistance: controls.minDistance,
      maxDistance: controls.maxDistance,
      minPolarAngle: controls.minPolarAngle,
      maxPolarAngle: controls.maxPolarAngle,
      polarAngle: controls.getPolarAngle(),
      azimuthalAngle: controls.getAzimuthalAngle()
    };
  }

  function getDebugDecalStats() {
    const zoneCounts = {};
    for (const z of POST_ASSEMBLY_DECAL_ZONES) {
      zoneCounts[z.id] = { total: 0, visible: 0, highlighted: 0 };
    }
    let total = 0;
    let visible = 0;
    let effectivelyVisible = 0;
    let internalVisible = 0;
    let outerVisible = 0;
    let highlightedCount = 0;

    const isAncestorChainVisible = (obj) => {
      let cur = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    };

    gundamRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.userData?.isDecal) return;
      total += 1;
      const zid = obj.userData.decalZoneId;
      if (zid && zoneCounts[zid]) {
        zoneCounts[zid].total += 1;
      }
      const selfVis = Boolean(obj.visible);
      const effVis = selfVis && isAncestorChainVisible(obj);
      if (selfVis) {
        visible += 1;
        if (obj.userData.isInternalFoil) internalVisible += 1;
        else outerVisible += 1;
        if (zid && zoneCounts[zid]) zoneCounts[zid].visible += 1;
      }
      if (effVis) effectivelyVisible += 1;
      if (selfVis && obj.userData.isZoneHighlighted) {
        highlightedCount += 1;
        if (zid && zoneCounts[zid]) zoneCounts[zid].highlighted += 1;
      }
    });

    return {
      total,
      visible,
      effectivelyVisible,
      internalVisible,
      outerVisible,
      highlightedCount,
      zoneCounts,
      activeZoneId: state.stageMode === 'decal_pass' ? state.activeDecalZone : null
    };
  }

  function getDebugSprueStats() {
    const runnerCount = (activeStepSprue && Array.isArray(activeStepSprue.runnerFrames))
      ? activeStepSprue.runnerFrames.length
      : 0;
    const isVis = Boolean(
      stepSprueRoot.visible &&
      runnerCount > 0 &&
      stepSprueRoot.children.length > 0
    );
    let center = [0, 0, 0];
    let minY = 0;
    if (runnerCount > 0 && stepSprueRoot.children.length > 0) {
      stepSprueRoot.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(stepSprueRoot);
      if (!box.isEmpty()) {
        const c = box.getCenter(new THREE.Vector3());
        center = [c.x, c.y, c.z];
        minY = box.min.y;
      }
    }
    return {
      visible: isVis,
      runnerCount,
      center,
      minY,
      rearFaded: Boolean(stepSprueRoot.userData.rearAutoFaded)
    };
  }

  function getDebugMemoryStats() {
    if (!renderer || !renderer.info) {
      return { geometries: 0, textures: 0, calls: 0, triangles: 0 };
    }
    return {
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles
    };
  }

  function getDebugFunnelStats() {
    const baseParts = gundamParts.filter((p) => FLOOR_BASE_STEP_SET.has(p.step));
    const visBaseParts = baseParts.filter((p) => p.group && p.group.visible);
    const sampleParts = visBaseParts.length > 0 ? visBaseParts : baseParts;
    let chargingBaseMinY = 0;
    if (sampleParts.length > 0) {
      let minVal = Infinity;
      for (const p of sampleParts) {
        p.group.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(p.group);
        if (!b.isEmpty()) minVal = Math.min(minVal, b.min.y);
      }
      if (Number.isFinite(minVal)) chargingBaseMinY = minVal;
    }

    const isFullModelStage = state.stageMode === 'fullkit' || state.stageMode === 'decal_pass';
    const curItem = state.timeline[state.currentIndex];
    const activeRank = curItem ? (activeTimelineStepRank.get(curItem.step) ?? state.currentIndex) : 0;
    const readyRank = activeTimelineStepRank.get('11-7') ?? 92;
    const attackActive = Boolean(state.funnelAttack && (isFullModelStage || activeRank >= readyRank));

    const units = funnelUnits.map((fu) => ({
      bladeIndex: fu.bladeIndex,
      funnelNumber: fu.funnelNumber,
      side: fu.side,
      slotIndex: fu.slotIndex,
      visible: Boolean(fu.bladeGroup.visible),
      x: fu.bladeGroup.position.x,
      y: fu.bladeGroup.position.y,
      z: fu.bladeGroup.position.z,
      position: fu.bladeGroup.position.toArray()
    }));

    return {
      attackActive,
      totalUnits: funnelUnits.length,
      deployedCount: attackActive ? funnelUnits.length : 0,
      chargingBaseMinY,
      units
    };
  }

  window.buildFirestoreSessionPayload = buildFirestoreSessionPayload;
  window.__RX93_STUDIO_DEBUG__ = Object.freeze({
    getState: getDebugState,
    getCameraInfo: getDebugCameraInfo,
    getDecalStats: getDebugDecalStats,
    getSprueStats: getDebugSprueStats,
    getMemoryStats: getDebugMemoryStats,
    getFunnelStats: getDebugFunnelStats,
    buildFirestoreSessionPayload,
    getFirestorePayload: buildFirestoreSessionPayload
  });

  // --------------------------------------------------------------------------
  // MAIN RENDER LOOP (NORMAL + FULL 96-STEP RUNNER-CUTTING CINEMA + SPHERICAL CAM)
  // --------------------------------------------------------------------------
  let lastTime = performance.now();

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.06, Math.max(0.0005, (now - lastTime) / 1000));
    lastTime = now;

    if (state.activeTab === 'studio' && webglReady && renderer && !document.hidden) {
      if (state.cinemaMode === 'full' && !state.cinemaPaused) {
        if (state.cinemaShowcaseTimer > 0) {
          state.cinemaShowcaseTimer -= dt;
          if (state.cinemaShowcaseTimer < 2.6 && !state.funnelAttack) {
            state.funnelAttack = true;
            syncWorkshopSwitchesUI();
          }
          if (state.cinemaShowcaseTimer <= 0) {
            if (state.recording) stopCanvasVideoRecording();
            showToast('Hoàn tất Phim 3D Full 96 Bước RX-93 ν Gundam!');
            state.cinemaPaused = true;
            updateCinemaHudUI();
          }
        } else {
          const curItem = state.timeline[state.currentIndex];
          const stepHasCuts = Boolean(
            curItem &&
            Array.isArray(curItem.parts) &&
            curItem.parts.length > 0 &&
            state.cinemaShowRunnerCuts
          );
          const baseRate = stepHasCuts ? 0.30 : 0.42;
          state.progress += dt * baseRate * state.cinemaSpeed;
          if (state.progress >= 1.0) {
            if (state.currentIndex < state.timeline.length - 1) {
              state.currentIndex += 1;
              state.progress = 0.0;
              // Compute new director camera BEFORE building Side-Rack sprue frame!
              if (!state.cinemaUserCam) {
                focusCameraForCurrentStep(false);
              }
              prepare3DForActiveItem();
              renderTimelineSidebar();
              renderActiveStepDetails();
            } else {
              state.progress = 1.0;
              state.cinemaShowcaseTimer = 4.2;
            }
          }
          updateProgressReadout();
          updateCinemaHudUI();
        }
      } else if (state.cinemaMode === 'step' && !state.cinemaPaused) {
        if (state.cinemaHoldTimer > 0) {
          state.cinemaHoldTimer -= dt;
          if (state.cinemaHoldTimer <= 0) {
            if (state.recording) {
              stopCanvasVideoRecording();
            }
            state.progress = 0.0;
          }
        } else {
          state.progress += dt * 0.19 * state.cinemaSpeed;
          if (state.progress >= 1.0) {
            state.progress = 1.0;
            state.cinemaHoldTimer = 1.8;
          }
        }
        updateProgressReadout();
        updateCinemaHudUI();
      } else if (state.playing && state.stageMode === 'assemble') {
        state.progress += dt * 0.17 * state.speed;
        if (state.progress >= 1.0) {
          state.progress = 1.0;
          state.playing = false;
          updatePlayButtonUI();
        }
        updateProgressReadout();
      }

      if (camGoal.active) {
        const speed = state.cinemaMode === 'full' ? 4.6 : 9.5;
        const stepOut = advanceSphericalCameraStep(
          camera.position,
          controls.target,
          camGoal.pos,
          camGoal.target,
          camGoal.startPos,
          camGoal.orbitSign,
          dt,
          {
            speed,
            minDistance: controls.minDistance,
            maxDistance: controls.maxDistance,
            minPolarAngle: controls.minPolarAngle,
            maxPolarAngle: controls.maxPolarAngle
          }
        );
        controls.target.copy(stepOut.target);
        camera.position.copy(stepOut.pos);
        camera.lookAt(controls.target);
        if (stepOut.settled) {
          camGoal.active = false;
        }
      }

      try {
        controls.update();
        update3DSceneFrame(now * 0.001);
        renderer.render(scene, camera);

        if (state.recording) {
          drawRecordingCompositeFrame();
        }
      } catch (err) {
        webglReady = false;
        webglError = (err && err.message) ? String(err.message) : 'WebGL render loop error';
        showWebGLStatus('error', webglError);
      }
    }
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => syncTabSlider());
  }

  // Fast <25ms flat unlit VBO registration pass across all unique static BufferGeometries
  // so renderer.info.memory.geometries is 100% steady-state from frame 0 without slow PBR boot passes.
  function prewarmWebGLResourcesOnce() {
    if (!webglReady || !renderer) return;
    const warmStepParts = gundamParts.filter((p) => p.step === '1-1');
    buildStepSprueFrame(stepSprueRoot, warmStepParts, KIT, new Set(), {});

    const uniqueGeos = new Set();
    scene.traverse((obj) => {
      if (obj.geometry) uniqueGeos.add(obj.geometry);
    });
    for (const geo of Object.values(SHARED_SPRUE_GEOS)) {
      if (geo) uniqueGeos.add(geo);
    }
    uniqueGeos.add(SHARED_GUIDE_CONE_GEO);
    uniqueGeos.add(SHARED_GUIDE_LINE_GEO);

    const warmScene = new THREE.Scene();
    const warmCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    warmCam.position.set(0, 0, 2);
    for (const geo of uniqueGeos) {
      const m = new THREE.Mesh(geo, SHARED_GUIDE_CONE_MAT);
      m.frustumCulled = false;
      warmScene.add(m);
    }

    renderer.setSize(16, 16, false);
    renderer.render(warmScene, warmCam);

    while (warmScene.children.length > 0) {
      warmScene.remove(warmScene.children[0]);
    }
    disposeTransientGroup(stepSprueRoot);
  }

  // Initial Static UI & Isolated WebGL Synchronization
  renderTimelineSidebar();
  renderActiveStepDetails();
  renderRunnerCardsGrid();
  if (state.decalZonesDone.size > 0) {
    buildContinuous2DPDF();
  }
  updateHeaderProgressKPIs();
  updatePlayButtonUI();
  syncWorkshopSwitchesUI();
  renderWorkshopExplainBar(state.explainTopic);

  if (webglReady && renderer) {
    try {
      prewarmWebGLResourcesOnce();
      handleResize();
      sync3DColorAndXrayEngine();
      sync3DDecalEngine();
      if (state.stageMode === 'decal_pass') {
        state.playing = false;
        focusCameraOnDecalZone(state.activeDecalZone, true);
      } else if (state.stageMode === 'fullkit') {
        state.playing = false;
        focusCameraForCurrentStep(true);
      } else {
        focusCameraForCurrentStep(true);
      }
      prepare3DForActiveItem();
      switchMainTab(state.activeTab);
      if (state.activeTab === 'studio') {
        update3DSceneFrame(performance.now() * 0.001);
        renderer.render(scene, camera);
      }
      hideWebGLStatus();
    } catch (err) {
      webglReady = false;
      webglError = (err && err.message) ? String(err.message) : 'WebGL initialization error';
      showWebGLStatus('error', webglError);
      switchMainTab(state.activeTab);
    }
  } else {
    showWebGLStatus('error', webglError || 'Trình duyệt không hỗ trợ WebGL');
    switchMainTab(state.activeTab);
  }

  initFirstVisitTip();
  requestAnimationFrame(() => syncTabSlider());
  requestAnimationFrame(animate);
}

if (
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  typeof document.getElementById === 'function' &&
  document.getElementById('webglCanvas')
) {
  bootStudioApp();
}
