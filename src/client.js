import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { serverTimestamp } from 'firebase/firestore';
import {
  DEFAULT_KIT_ID,
  LEGACY_RX93_STORAGE_KEY,
  STATE_STORAGE_PREFIX,
  fetchKitIndex,
  fetchKitData,
  fetchKit2DDiagrams,
  buildManualUrlMap,
  loadKitLocalState,
  saveKitLocalState,
  sanitizeKitLocalState,
  loadThemePreference,
  saveThemePreference
} from './kitLoader.js';
import {
  buildKit3DModel,
  disposeModelRoot,
  loadKitGLBUpgrade
} from './kit3dRegistry.js';
import {
  registerKit2DArtwork,
  render2DAssemblyDiagramSVG,
  renderMasterDecalBlueprintSVG,
  renderRunnerVisualCardSVG,
  renderMicroStepsStripHTML
} from './manual2d.js';
import {
  buildStepSprueFrame,
  disposeTransientGroup,
  applyModelColorMode,
  applyModelDecalMode,
  SHARED_SPRUE_GEOS,
  VERIFIED_RUNNER_HEX
} from './sculptParts.js';
import {
  auth,
  ALLOWED_FIRESTORE_KEYS,
  DEFAULT_RX93_KIT_NAME,
  RX93_VALID_STEP_IDS,
  RX93_VALID_RUNNER_IDS,
  subscribeUserBuildSession,
  saveBuildSessionProgress,
  ensureGoogleSignedIn,
  signOutUser,
  sanitizeBuildSessionPayload,
  isLegacyRx93Kit
} from './firebaseClient.js';
import {
  createStudioEnvironment,
  createContactAOFloorDisc,
  createThemeAwareHangarGrid,
  applyStudioThemeToScene,
  attachViewportResizeObserver,
  initHeaderProgressPopover,
  syncFloatingPhaseBadge
} from './ui/shell3dEnhancements.js';
import {
  createHangarCatalogController,
  renderKitBlueprintPreviewSVG,
  sanitizeHexColor,
  isSafeCoverUrl
} from './ui/hangarCatalog.js';
import {
  escapeHtml,
  circledNum,
  renderPdf2DTocItemHTML,
  renderStep2DPartTrayHTML,
  renderStep2DDecalBannerHTML,
  buildKitRunnerCardsCatalog,
  buildDynamicRunnerQuickFilters,
  renderRunnerZoomPillHTML,
  buildRunnerVisualAccessibilityLabel
} from './ui/docsRunnersEnhancements.js';

// ============================================================================
// EXPORTS, CONSTANTS & PURE MULTI-KIT HELPERS
// ============================================================================
export const STORAGE_KEY_V3 = LEGACY_RX93_STORAGE_KEY;
export {
  ALLOWED_FIRESTORE_KEYS,
  escapeHtml,
  renderStep2DPartTrayHTML,
  renderStep2DDecalBannerHTML,
  buildKitRunnerCardsCatalog,
  buildDynamicRunnerQuickFilters
};

const PROTO_FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasOwn(obj, key) {
  return Boolean(obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key));
}

function isForbiddenKey(key) {
  return typeof key !== 'string' || !key || PROTO_FORBIDDEN_KEYS.has(key);
}

function escapeAttrVal(val) {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n\f]/g, ' ');
}

function getSafeManualUrl(urlMap, key) {
  if (!urlMap || isForbiddenKey(key) || !hasOwn(urlMap, key)) return '';
  const candidate = urlMap[key];
  return isSafeCoverUrl(candidate) ? candidate.trim() : '';
}

function getKitDisplayName(k, fallback = 'Mecha Studio') {
  return k?.shortName || k?.kitName || k?.name || k?.id || fallback;
}

function ensureWellFormedUtf16(str) {
  if (typeof str !== 'string') return '';
  return typeof str.toWellFormed === 'function'
    ? str.toWellFormed()
    : str.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
}

const ic = (name, extraClass = 'ic-sm') => {
  const safeName = String(name || '').replace(/[^a-z0-9-]/gi, '');
  const safeCls = String(extraClass || '').replace(/[^a-z0-9 _-]/gi, '');
  return `<svg class="ic ${safeCls}" aria-hidden="true"><use href="#ic-${safeName}"/></svg>`;
};

const RX93_TRAILER_OPEN = '<!--rx93:{';
const KIT_TRAILER_OPEN = '<!--kit:{';
const TRAILER_CLOSE = '}-->';

export function safeSliceUtf16(str, maxUnits) {
  const s = ensureWellFormedUtf16(typeof str === 'string' ? str : '');
  if (s.length <= maxUnits) return s;
  if (maxUnits <= 0) return '';
  let cut = s.slice(0, maxUnits);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xD800 && last <= 0xDBFF) cut = cut.slice(0, -1);
  return cut;
}

function parseFinalNotesTrailer(rawNotes) {
  if (typeof rawNotes !== 'string' || rawNotes.length === 0) return null;
  const trimmedEnd = rawNotes.trimEnd();
  if (!trimmedEnd.endsWith(TRAILER_CLOSE)) return null;
  const lastRx93 = trimmedEnd.lastIndexOf(RX93_TRAILER_OPEN);
  const lastKit = trimmedEnd.lastIndexOf(KIT_TRAILER_OPEN);
  const markerStart = Math.max(lastRx93, lastKit);
  if (markerStart === -1) return null;
  const openLen = markerStart === lastRx93 ? RX93_TRAILER_OPEN.length : KIT_TRAILER_OPEN.length;
  const jsonStart = markerStart + openLen - 1;
  const jsonEnd = trimmedEnd.length - 3;
  if (jsonEnd <= jsonStart) return null;
  const firstClose = trimmedEnd.indexOf('-->', markerStart + openLen);
  if (firstClose !== trimmedEnd.length - 3) return null;
  const stripStart = markerStart > 0 && trimmedEnd.charCodeAt(markerStart - 1) === 10
    ? markerStart - 1
    : markerStart;
  return {
    stripStart,
    jsonStr: trimmedEnd.slice(jsonStart, jsonEnd)
  };
}

export function stripRx93Trailer(rawNotes) {
  if (typeof rawNotes !== 'string') return '';
  const hit = parseFinalNotesTrailer(rawNotes);
  return hit ? rawNotes.slice(0, hit.stripStart) : rawNotes;
}

export function packNotesWithMetadata(userNotesStr, stateLike = {}, kitCtx = null) {
  const cleanBody = ensureWellFormedUtf16(
    stripRx93Trailer(typeof userNotesStr === 'string' ? userNotesStr : '')
  );
  const extraAllow = kitCtx?.validExtraSet || null;
  const zoneAllow = kitCtx?.validDecalZoneSet || null;

  const extrasArr = Array.from(stateLike.inspectedExtras || []).filter(
    (x) => typeof x === 'string' && x.trim() && (!extraAllow || extraAllow.has(x))
  );
  const zonesArr = Array.from(stateLike.decalZonesDone || []).filter(
    (z) => typeof z === 'string' && z.trim() && (!zoneAllow || zoneAllow.has(z))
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
  const trailerPrefix = (!kitCtx || kitCtx.id === DEFAULT_KIT_ID) ? '<!--rx93:' : '<!--kit:';
  const trailerCore = `${trailerPrefix}${JSON.stringify(meta)}-->`;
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
  const hit = parseFinalNotesTrailer(rawNotes);
  if (!hit) return { cleanNotes: rawNotes, meta: null };
  const cleanNotes = rawNotes.slice(0, hit.stripStart);
  try {
    const parsed = JSON.parse(hit.jsonStr);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { cleanNotes, meta: null };
    }
    return { cleanNotes, meta: parsed };
  } catch {
    return { cleanNotes, meta: null };
  }
}

/**
 * Builds all derived indexes, allowlists, runner cards, and manual maps for ANY kit JSON.
 */
export function buildKitRuntimeContext(kitData) {
  if (!kitData || typeof kitData !== 'object') {
    throw new Error('buildKitRuntimeContext requires a valid kitData object');
  }
  const id = String(kitData.id || DEFAULT_KIT_ID);
  const isRx93 = id === DEFAULT_KIT_ID || kitData.modelType === 'procedural-rx93';

  const runners = Object.create(null);
  for (const [code, meta] of Object.entries(kitData.runners || {})) {
    if (isForbiddenKey(code) || !meta || typeof meta !== 'object') continue;
    const rxHex = isRx93 && hasOwn(VERIFIED_RUNNER_HEX, code) ? VERIFIED_RUNNER_HEX[code] : null;
    runners[code] = {
      ...meta,
      color: sanitizeHexColor(rxHex || meta.color, '#CBD5E1')
    };
  }

  const stations = Array.isArray(kitData.stationWorkflow?.stations)
    ? kitData.stationWorkflow.stations
    : [];
  const stepToStation = new Map();
  for (const stn of stations) {
    for (const sid of (stn.steps || [])) {
      stepToStation.set(sid, stn);
    }
  }

  const stepWorkflow = kitData.stepWorkflow || { order: [], eras: [], stats: {}, steps: [] };
  const wfSteps = Array.isArray(stepWorkflow.steps) ? stepWorkflow.steps : [];
  const wfById = new Map(wfSteps.map((s) => [s.step, s]));

  const stepById = new Map();
  const stepOrder = [];
  for (const sec of (kitData.sections || [])) {
    for (const st of (sec.steps || [])) {
      const station = stepToStation.get(st.step);
      const wfMeta = wfById.get(st.step) || null;
      const full = {
        ...st,
        secId: sec.id,
        secCode: sec.code || `SEC-${String(sec.id).padStart(2, '0')}`,
        secName: sec.name || `Mục ${sec.id}`,
        wave: sec.wave ?? 1,
        zone: sec.zone || 'body',
        stationId: station ? station.id : '',
        stationNumber: station ? station.stationNumber : sec.id,
        stationTitle: station ? station.title : (sec.name || ''),
        seqNum: wfMeta ? wfMeta.seq : (stepOrder.length + 1),
        era: wfMeta ? wfMeta.era : (sec.wave ?? 1),
        wfMeta
      };
      stepById.set(st.step, full);
      stepOrder.push(st.step);
    }
  }

  const validStepSet = new Set(stepOrder);
  const validFirestoreStepSet = isRx93
    ? new Set(RX93_VALID_STEP_IDS)
    : new Set(stepOrder);
  const validPlasticRunnerSet = isRx93
    ? new Set(RX93_VALID_RUNNER_IDS)
    : new Set(Object.keys(runners));
  const accessories = Array.isArray(kitData.accessories) ? kitData.accessories : [];
  const validExtraSet = new Set(accessories.map((a) => a.code).filter(Boolean));
  const decalZones = Array.isArray(kitData.decalZones) ? kitData.decalZones : [];
  const validDecalZoneSet = new Set(decalZones.map((z) => z.id).filter(Boolean));
  const floorBaseStepSet = new Set(
    Array.isArray(kitData.floorBaseSteps)
      ? kitData.floorBaseSteps
      : (isRx93 ? ['11-1', '11-2', '11-3', '11-4'] : [])
  );

  const runnerCards = buildKitRunnerCardsCatalog(
    kitData,
    isRx93 ? VERIFIED_RUNNER_HEX : null
  );
  const runnerCardByCode = new Map(runnerCards.map((c) => [c.code, c]));
  const rawManualUrlMap = buildManualUrlMap(kitData);
  const manualUrlMap = Object.create(null);
  for (const [mKey, mUrl] of Object.entries(rawManualUrlMap || {})) {
    if (isForbiddenKey(mKey)) continue;
    if (isSafeCoverUrl(mUrl)) {
      manualUrlMap[mKey] = mUrl.trim();
    }
  }
  const manualPages = Array.isArray(kitData.manualPages) ? kitData.manualPages : [];
  const hasManualScans = Boolean(
    kitData.capabilities?.hasManualScans !== false &&
    kitData.manualBasePath &&
    manualPages.length > 0 &&
    Object.keys(manualUrlMap).length > 0
  );

  return {
    id,
    isRx93,
    kit: kitData,
    runners,
    accessories,
    sections: Array.isArray(kitData.sections) ? kitData.sections : [],
    stepWorkflow,
    wfSteps,
    wfById,
    stepById,
    stepOrder,
    firstStepId: stepOrder[0] || '1-1',
    validStepSet,
    validFirestoreStepSet,
    validPlasticRunnerSet,
    validExtraSet,
    decalZones,
    validDecalZoneSet,
    firstDecalZoneId: decalZones[0]?.id || 'DZ-01',
    floorBaseStepSet,
    runnerCards,
    runnerCardByCode,
    manualUrlMap,
    manualPages,
    hasManualScans,
    capabilities: kitData.capabilities || {}
  };
}

function asKitContext(kitCtxOrKit) {
  if (!kitCtxOrKit) return null;
  if (kitCtxOrKit.stepById instanceof Map && kitCtxOrKit.wfById instanceof Map) {
    return kitCtxOrKit;
  }
  return buildKitRuntimeContext(kitCtxOrKit);
}

/**
 * Dynamic timeline builder working for ANY step count (20 / 22 / 24 / 28 / 96 / N).
 */
export function buildTimeline(mode, kitCtxOrKit) {
  const ctx = asKitContext(kitCtxOrKit);
  if (!ctx) return [];
  const wfOrder = ctx.stepWorkflow?.order;
  const useSmartOrder =
    mode === 'smart' &&
    Array.isArray(wfOrder) &&
    wfOrder.length > 0 &&
    wfOrder.length === ctx.stepOrder.length;
  const seqIds = useSmartOrder ? wfOrder : ctx.stepOrder;

  const list = [];
  seqIds.forEach((sid, idx) => {
    const stObj = ctx.stepById.get(sid);
    if (stObj) {
      list.push({
        kind: 'step',
        id: sid,
        timelineNum: idx + 1,
        ...stObj
      });
    }
  });
  return list;
}

export function computeRetiredRunnersFromSteps(completedStepsIterable, kitCtxOrKit) {
  const ctx = asKitContext(kitCtxOrKit);
  const retired = new Set();
  if (!completedStepsIterable || !ctx) return retired;
  for (const sid of completedStepsIterable) {
    if (typeof sid !== 'string') continue;
    const ws = ctx.wfById.get(sid);
    if (ws && Array.isArray(ws.retireRunners)) {
      for (const r of ws.retireRunners) {
        if (ctx.validPlasticRunnerSet.has(r)) retired.add(r);
      }
    }
  }
  return retired;
}

export function sanitizePersistedStudioState(rawInput, kitCtxOrKit = null) {
  const ctx = asKitContext(kitCtxOrKit);
  if (!ctx) {
    return sanitizeKitLocalState(rawInput, {});
  }
  return sanitizeKitLocalState(rawInput, {
    currentStep: ctx.firstStepId,
    activeDecalZone: ctx.firstDecalZoneId,
    validSteps: ctx.validStepSet,
    validRunners: ctx.validPlasticRunnerSet,
    validExtras: ctx.validExtraSet,
    validDecalZones: ctx.validDecalZoneSet
  });
}

export function buildFirestoreSessionPayloadFromState(
  stateLike,
  uid,
  timestampFactory = serverTimestamp,
  kitCtxOrKit = null
) {
  const ctx = asKitContext(kitCtxOrKit);
  const kitId = ctx?.id || stateLike?.kitId || DEFAULT_KIT_ID;
  const fallbackUid =
    stateLike && stateLike.user && typeof stateLike.user.uid === 'string' && stateLike.user.uid.trim()
      ? stateLike.user.uid.trim()
      : 'local_builder';
  const rawUid = typeof uid === 'string' && uid.trim().length > 0 ? uid.trim() : fallbackUid;
  const cleanOwnerId = safeSliceUtf16(rawUid, 128) || 'local_builder';

  let activeStep = ctx?.firstStepId || '1-1';
  if (typeof stateLike?.activeBuildStepId === 'string' && stateLike.activeBuildStepId.trim()) {
    activeStep = stateLike.activeBuildStepId.trim();
  } else if (Array.isArray(stateLike?.timeline) && stateLike.timeline[stateLike.currentIndex]?.step) {
    activeStep = stateLike.timeline[stateLike.currentIndex].step;
  } else if (typeof stateLike?.currentStep === 'string' && stateLike.currentStep.trim()) {
    activeStep = stateLike.currentStep.trim();
  }

  const packedNotes = packNotesWithMetadata(stateLike?.notes ?? '', stateLike || {}, ctx);
  const isRx93 = isLegacyRx93Kit(kitId);
  const kitName = isRx93
    ? DEFAULT_RX93_KIT_NAME
    : (ctx?.kit?.kitName || ctx?.kit?.name || kitId);

  return sanitizeBuildSessionPayload(
    {
      kitId,
      ownerId: cleanOwnerId,
      kitName,
      routeMode: stateLike?.routeMode === 'orig' ? 'orig' : 'smart',
      currentStep: activeStep,
      completedSteps: Array.from(stateLike?.completedSteps || []),
      completedRunners: Array.from(stateLike?.inspectedRunners || []),
      notes: packedNotes
    },
    {
      kitId,
      uid: cleanOwnerId,
      kitName,
      defaultStep: ctx?.firstStepId || '1-1',
      validStepIds: ctx?.validFirestoreStepSet || undefined,
      validRunnerIds: ctx?.validPlasticRunnerSet || undefined,
      timestampFactory
    }
  );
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

export function isPartInIsolatedStep(
  part,
  pRank,
  activeRank,
  item,
  combineCfg,
  stepPartsLen,
  floorBaseStepSet = null
) {
  if (pRank > activeRank) return false;
  if (pRank === activeRank) return true;

  const isFloorBase = (stepId) => Boolean(floorBaseStepSet && floorBaseStepSet.has(stepId));

  if (combineCfg) {
    if (item.step === '11-7' && isFloorBase(part.step)) return false;
    if (findCombineOffsetForPart(part, combineCfg)) return true;
    if (Array.isArray(combineCfg.targetSecIds) && combineCfg.targetSecIds.includes(part.secId)) {
      return true;
    }
  }

  if (item.isCombineStep || stepPartsLen === 0) {
    if (isFloorBase(item.step)) {
      return isFloorBase(part.step);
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

  // Torso horizontal spine radial clearance floor so Front (+Z) <-> Back (-Z) orbits never clip mecha chest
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
// DETERMINISTIC MOBILE TOUCH DOUBLE-TAP GESTURE TRACKER (F12 — PRESERVED 100%)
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
// MULTI-KIT DYNAMIC VIETNAMESE TELEMETRY EXPLANATIONS (ZERO RX-93 LEAK!)
// ============================================================================
const CAD_SWATCHES = [
  { hex: '#D6DCE5', label: 'Primer Sáng' },
  { hex: '#94A0B2', label: 'Primer Trung' },
  { hex: '#4C5564', label: 'Khung Đậm' },
  { hex: '#CBD5E1', label: 'Kính Mờ' }
];

function buildVerifiedSwatchesForKit(kitCtx) {
  if (kitCtx && kitCtx.isRx93) {
    return [
      { hex: '#E7ECF3', label: 'Trắng Ngọc' },
      { hex: '#CDD6E3', label: 'Xám Lạnh' },
      { hex: '#1E232C', label: 'Đen Than' },
      { hex: '#EB7A1C', label: 'Cam Vàng' },
      { hex: '#3A4250', label: 'Gunmetal' },
      { hex: '#E2E8F0', label: 'Chrome' },
      { hex: '#10B981', label: 'Psycho' }
    ];
  }
  const palette = kitCtx?.kit?.modelConfig?.palette || {};
  const list = [
    { hex: sanitizeHexColor(palette.primary, '#EDF1F7'), label: 'Giáp Chính' },
    { hex: sanitizeHexColor(palette.secondary, '#DC2626'), label: 'Giáp Phụ' },
    { hex: sanitizeHexColor(palette.frame, '#475569'), label: 'Khung Xương' },
    { hex: sanitizeHexColor(palette.accent, '#2563EB'), label: 'Điểm Nhấn' },
    { hex: sanitizeHexColor(palette.clear, '#38BDF8'), label: 'Hiệu Ứng' }
  ];
  return list;
}

export function resolveWorkshopExplanation(topic, stateLike = {}, kitCtx = null) {
  const ctx = asKitContext(kitCtx);
  const kitName = ctx?.kit?.shortName || ctx?.kit?.kitName || ctx?.kit?.code || 'Mecha Studio';
  const totalSteps = ctx ? ctx.stepOrder.length : (Number(stateLike.totalSteps) || 0);
  const zones = ctx?.decalZones || [];
  const totalZones = zones.length;
  const decalMeshCount = ctx?.capabilities?.decalMeshCount ?? zones.reduce((s, z) => s + (Number(z.meshCount) || 0), 0);
  const stepCode = stateLike.currentStep || ctx?.firstStepId || '1-1';
  const isCombine = Boolean(stateLike.isCombineStep);
  const zoneObj = zones.find((z) => z.id === stateLike.activeDecalZone) || zones[0] || {
    id: stateLike.activeDecalZone || 'DZ-01',
    title: 'Trạm dán decal',
    decalNumbers: []
  };
  const specialLabel = ctx?.capabilities?.specialDeployLabel || 'Triển khai trang bị đặc biệt';
  const verifiedSwatches = buildVerifiedSwatchesForKit(ctx);

  switch (topic) {
    case 'stage_cinema':
      return {
        code: 'TIMELINE • FULL',
        title: `Phát Toàn Bộ ${totalSteps} Bước — ${kitName}`,
        swatches: [],
        desc: `Trình diễn tự động trọn bộ ${totalSteps} bước lắp (Cảnh cắt vỉ 3D: ${stateLike.cinemaShowRunnerCuts !== false ? 'Đang BẬT' : 'Đang TẮT'}) từ tách vỉ tới đóng khớp, cho phép xoay tự do và xuất file .webm 30fps.`
      };
    case 'stage_fullkit':
      return {
        code: 'STAGE • 02',
        title: `Xem Trước Mô Hình Hoàn Chỉnh — ${kitName}`,
        swatches: [],
        desc: `Hiển thị trọn bộ ${kitName} hoàn chỉnh để kiểm tra tỷ lệ, phối màu và decal mà không làm mất vị trí Bước ${stepCode} bạn đang lắp dở.`
      };
    case 'stage_decal_pass': {
      const nums = Array.isArray(zoneObj.decalNumbers) ? zoneObj.decalNumbers.join(', ') : String(zoneObj.decalNumbers || '');
      return {
        code: `STAGE • 03 • ${zoneObj.id}`,
        title: `Dán Decal 1 Lượt — ${zoneObj.id}: ${zoneObj.title}`,
        swatches: [],
        desc: `Đưa camera cận cảnh vào trạm ${zoneObj.id}${nums ? ` (mã tem: ${nums})` : ''} sau khi lắp thô xong, làm nổi bật vùng dán 3D đồng bộ 1-1 với phụ lục Decal bên Sách 2D.`
      };
    }
    case 'color_verified':
      return {
        code: 'SURFACE • STD',
        title: `Màu Nhựa & Sơn Chuẩn — ${kitName}`,
        swatches: verifiedSwatches,
        desc: `Hiển thị đúng bảng màu nhựa và vật liệu đặc trưng của ${kitName} (giáp chính, giáp phụ, khung cơ khí và chi tiết trong suốt).`
      };
    case 'color_gray_cad':
      return {
        code: 'SURFACE • CAD-4',
        title: 'Xám Sơn Lót Primer CAD (5500K Trung Tính)',
        swatches: CAD_SWATCHES,
        desc: 'Phủ lớp xám sơn lót kỹ thuật 4 sắc độ trung tính kèm đường cạnh 48° sắc nét giúp soi rõ bề mặt vát, rãnh chìm và khớp nối trên mọi tông màu.'
      };
    case 'decal_step':
      return {
        code: 'DECAL • INLINE',
        title: `Chế Độ Decal: Dán Ngay Theo Từng Bước (${decalMeshCount} Mảng)`,
        swatches: [],
        desc: `Hiển thị đầy đủ ${decalMeshCount} mảng tem và chỉ dẫn dán decal ngay tại từng bước lắp tương ứng trên cả mô hình 3D lẫn bản vẽ Sách 2D.`
      };
    case 'decal_none':
      return {
        code: 'DECAL • CLEAN',
        title: 'Chế Độ Decal: Nhựa Sạch Không Dán (Clean Build)',
        swatches: [],
        desc: 'Ẩn toàn bộ tem decal trên sân khấu 3D, video .webm và bản vẽ Sách 2D để quan sát hình khối cơ khí thuần khiết hoặc ướm thử khớp trước khi sơn.'
      };
    case 'decal_batch_end':
      return {
        code: `DECAL • POST-${totalZones}`,
        title: 'Chế Độ Decal: Lắp Thô Xong Rồi Dán 1 Lượt Cuối',
        swatches: [],
        desc: `Ẩn các mảng decal vỏ ngoài trong suốt ${totalSteps} bước lắp để tránh trầy rách tem (vẫn giữ cảnh báo tem mắt kín bên trong nếu có), sau đó mở ${totalZones} trạm dán 1 lượt ở cuối.`
      };
    case 'xray_off':
      return {
        code: 'X-RAY • OFF',
        title: 'Chế Độ Vỏ Giáp: Đóng Đủ Giáp Ngoài (100% Đặc)',
        swatches: [],
        desc: 'Hiển thị đầy đủ lớp vỏ giáp nguyên bản bên ngoài khung xương cơ khí để kiểm tra khe tách mảng và tổng thể hoàn thiện.'
      };
    case 'xray_ghost':
      return {
        code: 'X-RAY • GHOST',
        title: 'X-Ray Bán Trong Suốt (Ghost Armor 16%)',
        swatches: [],
        desc: 'Làm mờ lớp vỏ giáp ngoài xuống 16% để soi xuyên thấu khung xương cơ khí, trục khớp và kết cấu bên trong trong khi vẫn giữ rõ phom dáng.'
      };
    case 'xray_frame_only':
      return {
        code: 'X-RAY • FRAME',
        title: 'X-Ray Lộ Khung Xương Cơ Khí (Ẩn Vỏ Giáp)',
        swatches: [],
        desc: 'Tạm tháo ẩn hoàn toàn vỏ giáp ngoài, chỉ giữ lại bộ khung xương chịu lực, trục khớp và lõi cảm biến để kiểm tra cơ cấu bên trong.'
      };
    case 'scope_sub':
      return {
        code: 'SCOPE • SUB',
        title: 'Phạm Vi Bàn Thợ: Chỉ Hiện Cụm Đang Lắp',
        swatches: [],
        desc: 'Đặt riêng cụm bộ phận đang ráp ngay giữa tâm xoay mà không bị các bộ phận khác che khuất — thuận tiện xoay 360° kiểm tra chốt cài.'
      };
    case 'scope_body':
      return {
        code: 'SCOPE • BODY',
        title: `Phạm Vi Bàn Thợ: Ghép Dần Toàn Thân ${kitName}`,
        swatches: [],
        desc: `Hiển thị toàn bộ các cụm đã lắp từ đầu lộ trình tới bước hiện tại để thấy rõ vị trí chi tiết trên tổng thể ${kitName}.`
      };
    case 'isolate_on':
      return {
        code: 'FOCUS • ISOLATE',
        title: `Cô Lập Bước ${stepCode}: Chỉ Soi Chi Tiết Tham Gia`,
        swatches: [],
        desc: isCombine
          ? `Bước Hợp Thể ${stepCode}: giữ hiển thị các cụm đang trượt đóng khớp với nhau để quan sát ngàm liên kết rõ nét.`
          : `Tạm ẩn các bước cũ và thu cận cảnh tâm xoay vào đúng các mảnh nhựa cắt mới của Bước ${stepCode}.`
      };
    case 'isolate_off':
      return {
        code: 'FOCUS • ACCUM',
        title: 'Tắt Cô Lập: Hiển Thị Đầy Đủ Cụm Tích Lũy',
        swatches: [],
        desc: 'Hiển thị trở lại toàn bộ các mảnh đã lắp ở những bước trước để quan sát mối liên kết liền mạch của cả cụm.'
      };
    case 'labels_on':
      return {
        code: 'HUD • LABELS ON',
        title: 'Nhãn Mã Part CAD: Đang Hiện Đường Gióng Mũi Tên',
        swatches: [],
        desc: 'Hiển thị nhãn mã vỉ và thứ tự lắp (① ② ③) dọc hai lề an toàn nối mũi tên chỉ thẳng từng chi tiết; bấm nhãn hoặc nhấp đúp lên part 3D để khóa tâm xoay.'
      };
    case 'labels_off':
      return {
        code: 'HUD • LABELS OFF',
        title: 'Nhãn Mã Part CAD: Đã Ẩn Để Soi Khối Sạch',
        swatches: [],
        desc: 'Tạm ẩn toàn bộ nhãn chữ và đường gióng hai lề để quan sát trọn vẹn hình khối cơ khí 3D không vướng chữ.'
      };
    case 'funnel_on':
      return {
        code: 'DEPLOY • ACTIVE',
        title: `Đang Kích Hoạt: ${specialLabel}`,
        swatches: [],
        desc: `Triển khai trạng thái chiến đấu mở rộng của ${kitName} theo đúng cơ cấu khớp thiết kế không va chạm thân chính.`
      };
    case 'funnel_off':
      return {
        code: 'DEPLOY • STOWED',
        title: `Thu Gọn Trang Bị Trưng Bày — ${kitName}`,
        swatches: [],
        desc: `Thu hồi trang bị đặc biệt của ${kitName} về tư thế xếp gọn trưng bày tiêu chuẩn trên giá đỡ.`
      };
    case 'runner_cuts_on':
      return {
        code: 'TIMELINE • CUT ON',
        title: 'Cảnh Cắt Vỉ 3D Khi Phát Toàn Bộ: ĐANG BẬT',
        swatches: [],
        desc: 'Mỗi bước có mảnh cắt đều dựng giá treo vỉ nhựa 3D bên hông kèm vòng kìm cắt trước khi bay vào đóng khớp (0 đâm xuyên, 0 rò rỉ GPU).'
      };
    case 'runner_cuts_off':
      return {
        code: 'TIMELINE • CUT OFF',
        title: 'Cảnh Cắt Vỉ 3D Khi Phát Toàn Bộ: ĐANG TẮT',
        swatches: [],
        desc: 'Bỏ qua pha hiện vỉ nhựa khi phát toàn bộ để lướt nhanh quá trình đóng khớp lắp ráp.'
      };
    case 'raycast_focus':
      return {
        code: 'CAM • PART LOCK',
        title: `Đã Khóa Tâm Xoay Vào Chi Tiết ${stateLike.focusedPartLabel || stepCode}`,
        swatches: [],
        desc: 'Tâm xoay OrbitControls đã bám chính xác vào chi tiết vừa nhấp đúp — kéo để xoay quanh đúng mảnh này hoặc cuộn/chụm ngón để soi sát.'
      };
    case 'stage_assemble':
    default:
      return {
        code: 'STAGE • 01',
        title: `Xưởng Lắp Từng Bước (${kitName} • Bước ${stepCode})`,
        swatches: [],
        desc: `Hiển thị giá vỉ 3D kèm vòng cắt và mũi tên dẫn hướng khớp nối cho Bước ${stepCode}${totalSteps ? ` / ${totalSteps} bước` : ''}.`
      };
  }
}

// ============================================================================
// MULTI-BRAND PART-CODE SEARCH HELPER (A1..G6, H1, SB-13, FA-CORE, A..H, J, K)
// ============================================================================
const MULTI_BRAND_SEP_RE = /^([A-Z]{1,4}(?:-[A-Z0-9]{1,6})?\d{0,2})[-:(/\s_]+(\d+[A-Z]?)\)?$/;
const KNOWN_RUNNER_REST_RE = /^[-:(/\s_]+(\d+[A-Z]?)\)?$/;
const MULTI_BRAND_COMPACT_RE = /^([A-Z]{1,2})(\d+[A-Z]?)$/;
const MAX_PART_SEARCH_QUERY_LEN = 64;

function normalizeCircledDigitsForSearch(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const cp = str.charCodeAt(i);
    if (cp === 0x24EA) {
      out += '(0)';
    } else if (cp >= 0x2460 && cp <= 0x2473) {
      out += `(${cp - 0x2460 + 1})`;
    } else if (cp >= 0x3251 && cp <= 0x325F) {
      out += `(${cp - 0x3251 + 21})`;
    } else if (cp >= 0x32B1 && cp <= 0x32BF) {
      out += `(${cp - 0x32B1 + 36})`;
    } else {
      out += str[i];
    }
  }
  return out;
}

export function searchPartsAcrossSteps(rawQuery, wfSteps = [], runnersMap = {}, extraCodesSet = null) {
  const rawTrimmed = String(rawQuery || '').trim().toUpperCase();
  if (!rawTrimmed || rawTrimmed.length > MAX_PART_SEARCH_QUERY_LEN) {
    return { isPartQuery: false, matchedParts: [], matchedRunners: new Set() };
  }
  const trimmed = normalizeCircledDigitsForSearch(rawTrimmed);
  if (!trimmed || trimmed.length > MAX_PART_SEARCH_QUERY_LEN) {
    return { isPartQuery: false, matchedParts: [], matchedRunners: new Set() };
  }

  const runnerKeySet = new Set(Object.keys(runnersMap || {}).map((k) => k.toUpperCase()));
  const extraSet = extraCodesSet instanceof Set
    ? new Set(Array.from(extraCodesSet).map((k) => String(k).toUpperCase()))
    : new Set(['BASE', 'PE_A47', 'DECAL', 'FOIL_SEAL', 'ALLOY_FRAME', 'METAL_FRAME']);

  // Keep exact runner / accessory code queries as clean runner-card filters (no spammy part rows)
  if (runnerKeySet.has(trimmed) || extraSet.has(trimmed)) {
    return { isPartQuery: false, matchedParts: [], matchedRunners: new Set() };
  }

  // First try exact known-runner prefix with separator (longest-first to avoid prefix collisions)
  const sortedRunners = Array.from(runnerKeySet).sort((a, b) => b.length - a.length);
  let explicitRunner = null;
  let explicitNum = null;
  for (const rCode of sortedRunners) {
    if (trimmed.startsWith(rCode) && trimmed.length > rCode.length) {
      const rest = trimmed.slice(rCode.length);
      const mRest = rest.match(KNOWN_RUNNER_REST_RE);
      if (mRest) {
        explicitRunner = rCode;
        explicitNum = mRest[1];
        break;
      }
    }
  }

  const sepMatch = explicitRunner ? [trimmed, explicitRunner, explicitNum] : trimmed.match(MULTI_BRAND_SEP_RE);
  const letterNumMatch = !sepMatch ? trimmed.match(MULTI_BRAND_COMPACT_RE) : null;
  const compactNorm = letterNumMatch ? trimmed : '';

  const isPartQuery = Boolean(sepMatch || (letterNumMatch && compactNorm.length >= 2));
  if (!isPartQuery) {
    return { isPartQuery: false, matchedParts: [], matchedRunners: new Set() };
  }

  const resultsByKey = new Map();
  const matchedRunners = new Set();

  for (const ws of (wfSteps || [])) {
    const breakdown = Array.isArray(ws.runnersBreakdown) ? ws.runnersBreakdown : [];
    for (const rb of breakdown) {
      const rCode = String(rb.runner || '').toUpperCase();
      const rCompact = rCode.replace(/[^A-Z0-9]/g, '');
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
          if (`${rCompact}${pNum}` === compactNorm) {
            priority = 1;
          } else if (letterNumMatch) {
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
          const rMeta = (hasOwn(runnersMap, rCode) && runnersMap[rCode] && typeof runnersMap[rCode] === 'object')
            ? runnersMap[rCode]
            : {};
          resultsByKey.set(key, {
            key,
            runner: rCode,
            num: pNum,
            priority,
            runnerName: rb.runnerName || rMeta.name || '',
            color: sanitizeHexColor(rb.color || rMeta.color, '#CBD5E1'),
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
// BROWSER RUNTIME MULTI-KIT SPA ENGINE
// ============================================================================
function bootStudioApp() {
  const SPEED_PRESETS = [0.6, 1.0, 2.0, 4.0];
  const NIP_PHASE_END = 0.28;
  const CIRCLED_NUM_MINI = ['', '①', '②', '③', '④', '⑤'];

  // SPA View Containers
  const elViewHangar = document.getElementById('view-hangar');
  const elViewWorkshop = document.getElementById('view-workshop');
  const elMetaThemeColor = document.getElementById('metaThemeColor');
  const elKitSwitcher = document.getElementById('kitSwitcher');
  const elKitSwitcherLabel = document.getElementById('kitSwitcherLabel');
  const elKitSwitcherDot = document.getElementById('kitSwitcherDot');
  const elKitSwitcherPopover = document.getElementById('kitSwitcherPopover');
  const elBtnBackHangar = document.getElementById('btnBackHangar');
  const elTabRunnersLabel = document.getElementById('tabRunnersLabel');

  // Toast
  const elToast = document.getElementById('appToast');
  const elToastMsg = document.getElementById('appToastMsg');
  let toastTimer = null;

  function showToast(message) {
    if (!elToast || !elToastMsg) return;
    elToastMsg.textContent = String(message ?? '');
    elToast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('is-visible'), 2300);
  }

  // Dual-Theme State (Titanium Matte Light default <-> Graphite Dark)
  let currentTheme = loadThemePreference();

  // Catalog & Active Kit Runtime Context
  let catalogIndex = null;
  let activeKitCtx = null;
  let activeKit3DBundle = null;
  let routeNavSeq = 0;
  let pendingKitId = null;
  let activeRoute = 'hangar'; // 'hangar' | 'workshop'

  // Cloud Session Cache across ALL kits
  let cloudMeta = {
    user: null,
    sessionsByKitId: {},
    docIdsByKitId: {}
  };
  let unsubCloudAuth = null;

  // Workshop Interactive State (Re-hydrated per kit cleanly!)
  const state = {
    kitId: null,
    activeTab: 'studio',           // 'studio' | 'manual2d' | 'runners'
    routeMode: 'smart',            // 'smart' | 'orig'
    timeline: [],
    currentIndex: 0,
    playing: false,
    playbackScope: 'step',         // 'step' | 'full'
    progress: 1.0,
    speedIdx: 1,                   // 1 -> 1.0x default
    speed: 1.0,
    cinemaSpeed: 1.0,
    subAssemblyOnly: true,
    showLabels: true,
    decalMode: 'step',             // 'step' | 'none' | 'batch_end'
    activeDecalZone: 'DZ-01',
    stageMode: 'assemble',         // 'assemble' | 'cinema' | 'fullkit' | 'decal_pass'
    stageViewMode: 'assemble',
    colorMode: 'verified',         // 'verified' | 'gray_cad'
    xrayMode: 'off',               // 'off' | 'ghost' | 'frame_only'
    isolateStep: false,
    funnelAttack: false,
    autoOrbit: false,
    camAngle: 'hero',
    cinemaMode: null,              // null | 'full' | 'step'
    cinemaPaused: false,
    cinemaUserCam: false,
    cinemaShowRunnerCuts: true,
    cinemaHoldTimer: 0,
    cinemaShowcaseTimer: 0,
    _preCinemaSnapshot: null,
    recording: false,
    pingPartKey: null,
    pingUntil: 0,
    focusedPartLabel: '',
    explainTopic: 'stage_assemble',
    completedSteps: new Set(),
    inspectedRunners: new Set(),
    inspectedExtras: new Set(),
    decalZonesDone: new Set(),
    checked2DParts: new Set(),
    notes: '',
    user: null,
    sessionDocId: null,
    runnerFilterPhase: 'all',
    runnerSearch: '',
    runnerModalView: 'crop',
    runnerModalCode: '',
    pdf2dBuilt: false,
    active2DZoomStepId: null,
    stepsDrawerOpen: false
  };
  window.__STUDIO_STATE__ = state;

  let activeTimelineStepRank = new Map();
  function rebuildActiveTimelineRank() {
    activeTimelineStepRank = new Map();
    state.timeline.forEach((it, idx) => activeTimelineStepRank.set(it.step, idx));
  }

  function getActiveBuildStepId() {
    if (state._preCinemaSnapshot && activeKitCtx?.validStepSet.has(state._preCinemaSnapshot.stepId)) {
      return state._preCinemaSnapshot.stepId;
    }
    const item = state.timeline[state.currentIndex];
    if (item && activeKitCtx?.validStepSet.has(item.step)) {
      return item.step;
    }
    return activeKitCtx?.firstStepId || '1-1';
  }

  function getRunnerHex(code) {
    if (isForbiddenKey(code)) return '#CBD5E1';
    if (hasOwn(activeKitCtx?.runners, code)) {
      return sanitizeHexColor(activeKitCtx.runners[code]?.color, '#CBD5E1');
    }
    return '#CBD5E1';
  }

  function isCurrentlyPlaying() {
    if (state.cinemaMode) {
      return !state.cinemaPaused;
    }
    return Boolean(state.playing && state.stageMode === 'assemble');
  }

  // --------------------------------------------------------------------------
  // DUAL-THEME ENGINE (TITANIUM MATTE LIGHT <-> GRAPHITE DARK)
  // --------------------------------------------------------------------------
  function syncThemeControlsUI() {
    const isDark = currentTheme === 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    if (document.body) {
      document.body.setAttribute('data-theme', currentTheme);
    }
    if (elMetaThemeColor) {
      elMetaThemeColor.setAttribute('content', isDark ? '#111317' : '#F2F3F5');
    }
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(isDark));
      const lbl = btn.querySelector('[data-theme-label]');
      if (lbl) lbl.textContent = isDark ? 'Tối' : 'Sáng';
    });
  }

  function applyTheme(nextTheme, { persist = true } = {}) {
    currentTheme = nextTheme === 'dark' ? 'dark' : 'light';
    if (persist) {
      saveThemePreference(currentTheme);
    }
    syncThemeControlsUI();
    if (webglEngineInitialized && webglReady) {
      sync3DColorAndXrayEngine();
      if (
        activeRoute === 'workshop' &&
        activeKitCtx &&
        (state.stageMode === 'assemble' || state.stageMode === 'cinema')
      ) {
        prepare3DForActiveItem();
      }
      renderStudioImmediate();
    }
  }

  syncThemeControlsUI();
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
    });
  });

  // --------------------------------------------------------------------------
  // PER-KIT LOCAL PERSISTENCE (mecha_studio_state_v4:<kitId> + RX-93 v3 compat)
  // --------------------------------------------------------------------------
  function persistLocalState() {
    if (!activeKitCtx) return;
    const persistedStage =
      state.stageMode === 'fullkit' || state.stageMode === 'decal_pass'
        ? state.stageMode
        : 'assemble';
    saveKitLocalState(
      activeKitCtx.id,
      {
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
        completedSteps: Array.from(state.completedSteps),
        inspectedRunners: Array.from(state.inspectedRunners),
        inspectedExtras: Array.from(state.inspectedExtras),
        decalZonesDone: Array.from(state.decalZonesDone),
        checked2DParts: Array.from(state.checked2DParts),
        notes: stripRx93Trailer(state.notes || '')
      },
      undefined,
      {
        currentStep: activeKitCtx.firstStepId,
        activeDecalZone: activeKitCtx.firstDecalZoneId,
        validSteps: activeKitCtx.validStepSet,
        validRunners: activeKitCtx.validPlasticRunnerSet,
        validExtras: activeKitCtx.validExtraSet,
        validDecalZones: activeKitCtx.validDecalZoneSet
      }
    );
  }

  function hydrateKitLocalState(ctx) {
    let hadLegacyV3Only = false;
    try {
      if (ctx.id === DEFAULT_KIT_ID) {
        const hasV4 = Boolean(
          String(window.localStorage.getItem(`${STATE_STORAGE_PREFIX}${DEFAULT_KIT_ID}`) || '').trim()
        );
        const hasV3 = Boolean(
          String(window.localStorage.getItem(LEGACY_RX93_STORAGE_KEY) || '').trim()
        );
        hadLegacyV3Only = !hasV4 && hasV3;
      }
    } catch {
      hadLegacyV3Only = false;
    }

    const clean = loadKitLocalState(ctx.id, {
      currentStep: ctx.firstStepId,
      activeDecalZone: ctx.firstDecalZoneId,
      validSteps: ctx.validStepSet,
      validRunners: ctx.validPlasticRunnerSet,
      validExtras: ctx.validExtraSet,
      validDecalZones: ctx.validDecalZoneSet
    });

    state.kitId = ctx.id;
    state.routeMode = clean.routeMode;
    state.timeline = buildTimeline(clean.routeMode, ctx);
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
    state.checked2DParts = new Set(clean.checked2DParts || []);
    state.notes = clean.notes;
    state.playing = false;
    state.playbackScope = 'step';
    state.progress = 1.0;
    state.speedIdx = 1;
    state.speed = SPEED_PRESETS[1];
    state.cinemaSpeed = SPEED_PRESETS[1];
    state.cinemaMode = null;
    state.cinemaPaused = false;
    state.cinemaUserCam = false;
    state._preCinemaSnapshot = null;
    state.funnelAttack = false;
    state.runnerFilterPhase = 'all';
    state.runnerSearch = '';
    state.pdf2dBuilt = false;
    state.explainTopic =
      state.stageMode === 'fullkit'
        ? 'stage_fullkit'
        : state.stageMode === 'decal_pass'
          ? 'stage_decal_pass'
          : 'stage_assemble';

    // Immediately materialize migrated legacy rx93_studio_state_v3 into mecha_studio_state_v4:rx93-nu-verka!
    if (hadLegacyV3Only) {
      persistLocalState();
    }
  }

  function applyWorkshopUrlParams(ctx) {
    try {
      const searchParams = new URLSearchParams(window.location.search || '');
      const rawHash = String(window.location.hash || '').replace(/^#/, '');
      let hashParams = null;
      if (rawHash.includes('=')) {
        hashParams = new URLSearchParams(rawHash);
      } else if (ctx.validStepSet.has(rawHash)) {
        const idx = state.timeline.findIndex((x) => x.step === rawHash);
        if (idx >= 0) state.currentIndex = idx;
      }
      const getParam = (k) => searchParams.get(k) || (hashParams ? hashParams.get(k) : null);

      const routeP = getParam('route');
      if (routeP === 'smart' || routeP === 'orig') {
        const curStep = getActiveBuildStepId();
        state.routeMode = routeP;
        state.timeline = buildTimeline(routeP, ctx);
        rebuildActiveTimelineRank();
        const rIdx = state.timeline.findIndex((x) => x.step === curStep);
        state.currentIndex = rIdx >= 0 ? rIdx : 0;
      }
      const stepP = getParam('step');
      if (stepP && ctx.validStepSet.has(stepP)) {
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
      if (zoneP && ctx.validDecalZoneSet.has(zoneP)) {
        state.activeDecalZone = zoneP;
      }
      const tabP = getParam('tab');
      if (tabP) {
        const norm = normalizeTabTarget(tabP);
        if (norm) state.activeTab = norm;
      }
    } catch {
      // Ignore malformed deep-link params safely
    }
  }

  // --------------------------------------------------------------------------
  // MAIN 3-TAB NAVIGATION (XƯỞNG 3D | SÁCH 2D | KHO VỈ)
  // --------------------------------------------------------------------------
  const elTabsList = document.getElementById('mainTabsList');
  const elTabSlider = document.getElementById('mainTabSlider');
  const tabBtns = document.querySelectorAll('[role="tab"][data-main-tab]');
  const tabPanels = document.querySelectorAll('[role="tabpanel"][data-panel]');

  function normalizeTabTarget(raw) {
    if (raw === 'studio' || raw === '3d') return 'studio';
    if (raw === 'manual2d' || raw === '2d') return 'manual2d';
    if (raw === 'runners') return 'runners';
    return null;
  }

  function syncTabSlider() {
    if (!elTabsList || !elTabSlider) return;
    const activeBtn = elTabsList.querySelector('.tab-btn.is-active');
    if (!activeBtn || activeBtn.offsetWidth <= 0) return;
    elTabSlider.style.width = `${activeBtn.offsetWidth}px`;
    elTabSlider.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
    elTabSlider.style.opacity = '1';
  }

  // --------------------------------------------------------------------------
  // LAZY THREE.JS WEBGL 2.0 ENGINE (INITIALIZES ONLY ON /kit/:kitId!)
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

  let webglEngineInitialized = false;
  let animateLoopStarted = false;
  let renderer = null;
  let studioEnvRT = null;
  let webglReady = false;
  let webglError = null;
  let isSoftwareGpu = false;
  let cachedSoftwareGpuDetection = null;

  let scene = null;
  let camera = null;
  let controls = null;
  let hemiLight = null;
  let keyLight = null;
  let rimLight = null;
  let warmRim = null;
  let matGroup = null;
  let hangarGrid = null;
  let floorDisc = null;
  let gundamRoot = null;
  let stepSprueRoot = null;
  let guideArrowsRoot = null;

  let SHARED_GUIDE_LINE_GEO = null;
  let SHARED_GUIDE_LINE_MAT = null;
  let SHARED_GUIDE_CONE_GEO = null;
  let SHARED_GUIDE_CONE_MAT = null;

  let gundamParts = [];
  let funnelUnits = [];
  const GUNDAM_PART_BY_GROUP = new Map();
  let SECTION_FLOOR_Y = Object.create(null);
  let activeStepSprue = null;
  let targetMatY = 0;
  let xrayGhostEmergencyActive = false;

  const camGoal = {
    active: false,
    target: new THREE.Vector3(0, 5.5, 0.08),
    pos: new THREE.Vector3(3.2, 6.8, 7.5),
    startPos: new THREE.Vector3(3.2, 6.8, 7.5),
    orbitSign: 1
  };

  function activeKitHas3DGLB(ctx = activeKitCtx) {
    return Boolean(ctx && (ctx.kit?.modelUrl || ctx.catalogEntry?.modelUrl));
  }

  function showWebGLStatus(mode, detailMsg = '', targetKit = null) {
    if (!elWebglOverlay) return;
    elWebglOverlay.hidden = false;
    const isErr = mode === 'error';
    const is2DOnly = mode === '2d-only';
    const kitLabel = getKitDisplayName(targetKit || activeKitCtx?.kit);
    elWebglCard?.classList.toggle('is-error', isErr);
    elWebglCard?.classList.toggle('is-2d-only', is2DOnly);
    if (elWebglSpinner) elWebglSpinner.hidden = isErr || is2DOnly;
    if (elWebglErrorIcon) elWebglErrorIcon.hidden = !isErr;
    if (elWebglActions) {
      elWebglActions.hidden = !(isErr || is2DOnly);
      const canQueryActions = typeof elWebglActions.querySelector === 'function';
      const retryBtn = canQueryActions ? elWebglActions.querySelector('#btnRetryWebGL') : null;
      if (retryBtn) retryBtn.hidden = is2DOnly;
      let extra2DBox = canQueryActions ? elWebglActions.querySelector('[data-2d-only-actions]') : null;
      if (is2DOnly && canQueryActions && typeof document !== 'undefined' && typeof document.createElement === 'function') {
        if (!extra2DBox) {
          extra2DBox = document.createElement('div');
          extra2DBox.setAttribute('data-2d-only-actions', '1');
          extra2DBox.className = 'webgl-2d-only-actions';
          extra2DBox.innerHTML = `
            <button type="button" class="btn btn-primary" data-action="open-2d-manual">Mở Sách 2D</button>
            <button type="button" class="btn btn-elev" data-action="open-rx93-3d">Xem RX-93 3D (.glb)</button>
          `;
          extra2DBox.querySelector('[data-action="open-2d-manual"]')?.addEventListener('click', () => {
            switchMainTab('manual2d');
          });
          extra2DBox.querySelector('[data-action="open-rx93-3d"]')?.addEventListener('click', () => {
            navigateToKit('rx93-nu-verka', { pushHistory: true });
          });
          elWebglActions.appendChild(extra2DBox);
        }
        extra2DBox.hidden = false;
      } else if (extra2DBox) {
        extra2DBox.hidden = true;
      }
    }
    if (elWebglTitle) {
      if (is2DOnly) {
        elWebglTitle.textContent = `Chế độ 2D Only — ${kitLabel}`;
      } else if (isErr) {
        elWebglTitle.textContent = 'Không thể khởi tạo khung hình 3D (WebGL)';
      } else {
        elWebglTitle.textContent = `Đang khởi tạo Xưởng 3D ${kitLabel}…`;
      }
    }
    if (elWebglDesc) {
      if (is2DOnly) {
        elWebglDesc.textContent = `Bộ kit này chưa có tệp mô hình Blender .glb (đã tắt chế độ khối hộp procedural). Toàn bộ Sách 2D từng bước và Kho Vỉ kiểm hộp vẫn sẵn sàng sử dụng ngay.`;
      } else if (isErr) {
        elWebglDesc.textContent = `Trình duyệt hiện không tạo được ngữ cảnh đồ họa 3D (${detailMsg || 'WebGL bị tắt hoặc quá tải GPU'}). Bạn vẫn có thể mở xem Sách 2D và Kho Vỉ bình thường từ thanh trên.`;
      } else {
        elWebglDesc.textContent = `Đang dựng mô hình 3D kỹ thuật cho ${kitLabel}. Các tab Sách 2D và Kho Vỉ luôn sẵn sàng mở bất cứ lúc nào.`;
      }
    }
  }

  function hideWebGLStatus() {
    if (elWebglOverlay) elWebglOverlay.hidden = true;
  }

  function detectSoftwareWebGLRenderer() {
    if (cachedSoftwareGpuDetection !== null) return cachedSoftwareGpuDetection;
    try {
      const probe = document.createElement('canvas');
      probe.width = 1;
      probe.height = 1;
      const glOpts = { alpha: false, depth: false, stencil: false, antialias: false };
      const gl = probe.getContext('webgl2', glOpts) || probe.getContext('webgl', glOpts);
      if (!gl || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
        return false;
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').trim() : '';
      const rendererStr = unmasked || String(gl.getParameter(gl.RENDERER) || '').trim();
      if ((typeof gl.isContextLost === 'function' && gl.isContextLost()) || !rendererStr) {
        return false;
      }
      cachedSoftwareGpuDetection = /swiftshader|llvmpipe|softpipe|software rasterizer|mesa offscreen/i.test(rendererStr);
      return cachedSoftwareGpuDetection;
    } catch {
      return false;
    }
  }

  function createWebGLRendererSafe() {
    if (!canvasEl) throw new Error('Không tìm thấy phần tử canvas WebGL');
    isSoftwareGpu = detectSoftwareWebGLRenderer();
    const glAttrs = {
      alpha: true,
      depth: true,
      stencil: false,
      antialias: !isSoftwareGpu,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false
    };
    const gl = canvasEl.getContext('webgl2', glAttrs);
    if (!gl || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
      throw new Error('Error creating WebGL context.');
    }
    const r = new THREE.WebGLRenderer({
      canvas: canvasEl,
      context: gl,
      antialias: !isSoftwareGpu,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    r.setPixelRatio(isSoftwareGpu ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.94;
    r.shadowMap.enabled = false;
    r.setClearColor(0x000000, 0);
    return r;
  }

  function installStudioEnvironment(targetRenderer) {
    if (studioEnvRT) {
      try { studioEnvRT.dispose(); } catch { /* ignore */ }
      studioEnvRT = null;
    }
    if (!scene) return;
    scene.environment = null;
    if (!targetRenderer || isSoftwareGpu) return;
    studioEnvRT = createStudioEnvironment(targetRenderer);
    if (studioEnvRT && studioEnvRT.texture) {
      scene.environment = studioEnvRT.texture;
    }
  }

  function getStudioThemeSceneCtx() {
    return {
      scene,
      renderer,
      hemiLight,
      keyLight,
      rimLight,
      warmRim,
      floorDisc,
      hangarGrid,
      guideLineMat: SHARED_GUIDE_LINE_MAT,
      guideConeMat: SHARED_GUIDE_CONE_MAT,
      isSoftwareGpu,
      hasIBL: Boolean(scene && scene.environment)
    };
  }

  function handleWebGLContextLost(ev) {
    ev.preventDefault();
    if (state.recording || videoRecorder) {
      stopCanvasVideoRecording();
    }
    const wasCinema = Boolean(state.cinemaMode) || state.stageMode === 'cinema' || state.stageViewMode === 'cinema';
    if (wasCinema) {
      stopCinemaMode({ skipStageRestore: true, restoreAssembleUI: true });
    }
    state.playing = false;
    webglReady = false;
    webglError = 'Mất kết nối ngữ cảnh đồ họa WebGL';
    updateTimelineBarUI();
    updateFloatingLabels([]);
    showWebGLStatus('error', webglError);
  }

  function handleWebGLContextRestored() {
    try {
      if (!renderer) {
        renderer = createWebGLRendererSafe();
        bindCanvasContextListeners();
      }
      webglReady = true;
      webglError = null;
      installStudioEnvironment(renderer);
      if (
        activeKitCtx &&
        (!activeKit3DBundle || activeKit3DBundle.kitId !== activeKitCtx.id || gundamParts.length === 0)
      ) {
        rebuild3DModelForActiveKit();
        if (!webglReady) return;
        handleResize();
        focusCameraForCurrentStep(true);
        prepare3DForActiveItem();
      } else {
        sync3DColorAndXrayEngine();
        sync3DDecalEngine();
        focusCameraForCurrentStep(true);
        prepare3DForActiveItem();
        handleResize();
      }
      renderStudioImmediate();
      if (webglReady) {
        const is2DOnlyKit =
          typeof activeKitHas3DGLB === 'function'
            ? Boolean(activeKitCtx && !activeKitHas3DGLB(activeKitCtx))
            : Boolean(activeKitCtx && activeKitCtx.kit && !activeKitCtx.kit.modelUrl && !activeKitCtx.catalogEntry?.modelUrl);
        if (is2DOnlyKit) {
          showWebGLStatus('2d-only', '', activeKitCtx && activeKitCtx.kit);
        } else {
          hideWebGLStatus();
        }
      }
    } catch (err) {
      webglReady = false;
      webglError = (err && err.message) ? String(err.message) : 'WebGL context restore error';
      showWebGLStatus('error', webglError);
    }
  }

  function bindCanvasContextListeners() {
    if (!canvasEl) return;
    canvasEl.removeEventListener('webglcontextlost', handleWebGLContextLost);
    canvasEl.removeEventListener('webglcontextrestored', handleWebGLContextRestored);
    canvasEl.addEventListener('webglcontextlost', handleWebGLContextLost);
    canvasEl.addEventListener('webglcontextrestored', handleWebGLContextRestored);
  }

  function ensureWebGLEngineInitialized() {
    if (webglEngineInitialized) return;
    webglEngineInitialized = true;

    scene = new THREE.Scene();
    scene.background = null;
    scene.environment = null;

    camera = new THREE.PerspectiveCamera(38, 1, 0.08, 180);
    camera.position.set(1.42, 8.95, 2.58);

    controls = new OrbitControls(camera, canvasEl);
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

    hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd2dc, 0.86);
    scene.add(hemiLight);

    keyLight = new THREE.DirectionalLight(0xfffcf7, 2.08);
    keyLight.position.set(7.5, 16.0, 10.5);
    keyLight.castShadow = false;
    scene.add(keyLight);

    rimLight = new THREE.DirectionalLight(0x9bb8e8, 1.15);
    rimLight.position.set(-8.5, 12.5, -10.5);
    scene.add(rimLight);

    warmRim = new THREE.DirectionalLight(0xffd6b5, 0.32);
    warmRim.position.set(-6.5, 5.2, 8.2);
    scene.add(warmRim);

    matGroup = new THREE.Group();
    hangarGrid = createThemeAwareHangarGrid(THREE, { size: 18, divisions: 36, y: 0.01, theme: currentTheme });
    matGroup.add(hangarGrid);

    floorDisc = createContactAOFloorDisc(THREE, { radius: 6.8, segments: 64, theme: currentTheme });
    matGroup.add(floorDisc);
    scene.add(matGroup);

    gundamRoot = new THREE.Group();
    scene.add(gundamRoot);

    stepSprueRoot = new THREE.Group();
    scene.add(stepSprueRoot);

    guideArrowsRoot = new THREE.Group();
    scene.add(guideArrowsRoot);

    SHARED_GUIDE_LINE_GEO = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 1)
    ]);
    SHARED_GUIDE_LINE_GEO.userData = { isShared: true };

    SHARED_GUIDE_LINE_MAT = new THREE.LineBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.78
    });
    SHARED_GUIDE_LINE_MAT.userData = { isShared: true };

    SHARED_GUIDE_CONE_GEO = new THREE.ConeGeometry(0.044, 0.12, 14);
    SHARED_GUIDE_CONE_GEO.rotateX(Math.PI / 2);
    SHARED_GUIDE_CONE_GEO.userData = { isShared: true };

    SHARED_GUIDE_CONE_MAT = new THREE.MeshBasicMaterial({
      color: 0xe5482b,
      transparent: true,
      opacity: 0.94
    });
    SHARED_GUIDE_CONE_MAT.userData = { isShared: true };

    try {
      renderer = createWebGLRendererSafe();
      installStudioEnvironment(renderer);
      webglReady = true;
      webglError = null;
    } catch (err) {
      renderer = null;
      webglReady = false;
      webglError = (err && err.message) ? String(err.message) : 'WebGL context unavailable';
      showWebGLStatus('error', webglError);
    }

    bindCanvasContextListeners();

    controls.addEventListener('start', cancelCamGoalOnUserInput);
    canvasEl?.addEventListener('pointerdown', cancelCamGoalOnUserInput, { passive: true, capture: true });
    canvasEl?.addEventListener('wheel', cancelCamGoalOnUserInput, { passive: true, capture: true });
    canvasEl?.addEventListener('touchstart', cancelCamGoalOnUserInput, { passive: true, capture: true });
    canvasEl?.addEventListener('dblclick', (e) => focusPartViaRaycast(e.clientX, e.clientY));

    const touchDoubleTapTracker = createTouchDoubleTapTracker((clientX, clientY) => {
      focusPartViaRaycast(clientX, clientY);
    });
    touchDoubleTapTracker.attach(canvasEl, window);

    attachViewportResizeObserver(viewportEl, () => {
      handleResize();
      renderStudioImmediate();
    });

    if (!animateLoopStarted) {
      animateLoopStarted = true;
      lastTime = performance.now();
      requestAnimationFrame(animate);
    }
  }

  function recomputeSectionFloorY() {
    SECTION_FLOOR_Y = Object.create(null);
    const floorSet = activeKit3DBundle?.floorBaseSteps || activeKitCtx?.floorBaseStepSet || new Set();
    const secIds = new Set((activeKitCtx?.sections || []).map((s) => s.id));
    for (const p of gundamParts) secIds.add(p.secId);

    for (const secId of secIds) {
      if (secId === null || secId === undefined || isForbiddenKey(String(secId))) continue;
      const secMeta = (activeKitCtx?.sections || []).find((s) => s.id === secId);
      const isGroundSec = secMeta && (secMeta.zone === 'legs' || secMeta.zone === 'base' || secMeta.zone === 'loadout');
      const secParts = gundamParts.filter((p) => p.secId === secId && !floorSet.has(p.step));
      if (secParts.length) {
        let minY = Infinity;
        for (const p of secParts) minY = Math.min(minY, p.homeBox.min.y - 0.18);
        SECTION_FLOOR_Y[secId] = isGroundSec ? 0 : Math.max(0, minY);
      } else {
        SECTION_FLOOR_Y[secId] = 0;
      }
    }
  }

  let glbLoadSeq = 0;
  let activeModelInfo = {
    source: 'procedural',
    glbLoaded: false,
    glbUrl: null,
    glbMeshCount: 0,
    glbReplacedGroups: 0,
    glbTriangleCount: 0
  };

  function rebuild3DModelForActiveKit() {
    if (!webglEngineInitialized || !activeKitCtx) return;
    const loadToken = ++glbLoadSeq;
    activeModelInfo = {
      source: 'procedural',
      glbLoaded: false,
      glbUrl: activeKitCtx.kit?.modelUrl || null,
      glbMeshCount: 0,
      glbReplacedGroups: 0,
      glbTriangleCount: 0
    };
    if (guideArrowsRoot) disposeTransientGroup(guideArrowsRoot);
    if (stepSprueRoot) disposeTransientGroup(stepSprueRoot);
    activeStepSprue = null;
    GUNDAM_PART_BY_GROUP.clear();
    gundamParts = [];
    funnelUnits = [];
    activeKit3DBundle = null;

    const modelUrl = activeKitCtx.kit?.modelUrl || activeKitCtx.catalogEntry?.modelUrl || null;
    if (!modelUrl) {
      if (gundamRoot && gundamRoot.children.length > 0) {
        disposeModelRoot(gundamRoot);
      }
      if (matGroup) matGroup.visible = false;
      activeModelInfo = {
        source: '2d-only',
        glbLoaded: false,
        glbUrl: null,
        glbMeshCount: 0,
        glbReplacedGroups: 0,
        glbTriangleCount: 0
      };
      if (webglReady && renderer) {
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, true, true);
      }
      showWebGLStatus('2d-only', '', activeKitCtx.kit);
      return;
    }

    if (!webglReady || !renderer) {
      if (gundamRoot && gundamRoot.children.length > 0) {
        disposeModelRoot(gundamRoot);
      }
      showWebGLStatus('error', webglError || 'WebGL context unavailable');
      return;
    }

    try {
      if (matGroup) matGroup.visible = true;
      const expectedKitId = activeKitCtx.id;
      const built = buildKit3DModel(expectedKitId, gundamRoot, activeKitCtx.kit);
      activeKit3DBundle = built;
      gundamParts = built.parts || [];
      funnelUnits = built.funnelUnits || [];
      gundamRoot.updateMatrixWorld(true);
      for (const p of gundamParts) {
        p.homeBox = new THREE.Box3().setFromObject(p.group);
        p.homeBoxCenter = p.homeBox.getCenter(new THREE.Vector3());
        GUNDAM_PART_BY_GROUP.set(p.group, p);
      }
      recomputeSectionFloorY();
      prewarmWebGLResourcesForKit();
      sync3DColorAndXrayEngine();
      sync3DDecalEngine();
      hideWebGLStatus();

      if (modelUrl && typeof fetch === 'function') {
        loadKitGLBUpgrade(expectedKitId, modelUrl, gundamRoot, built, {
          isStale: () => (
            loadToken !== glbLoadSeq ||
            !webglEngineInitialized ||
            !webglReady ||
            !activeKitCtx ||
            activeKitCtx.id !== expectedKitId ||
            activeKit3DBundle !== built
          )
        }).then((info) => {
          if (!info || !info.glbLoaded) return;
          if (loadToken !== glbLoadSeq || activeKit3DBundle !== built) return;
          activeModelInfo = { ...info };
          gundamParts = built.parts || [];
          GUNDAM_PART_BY_GROUP.clear();
          for (const p of gundamParts) {
            if (p.group) GUNDAM_PART_BY_GROUP.set(p.group, p);
          }
          recomputeSectionFloorY();
          prewarmWebGLResourcesForKit();
          prepare3DForActiveItem();
          sync3DColorAndXrayEngine();
          sync3DDecalEngine();
          handleResize();
          update3DSceneFrame(performance.now() * 0.001);
        }).catch(() => {
          // Graceful fallback: keep the already-aligned procedural model with zero console crash
        });
      }
    } catch (err) {
      webglReady = false;
      webglError = (err && err.message) ? String(err.message) : '3D geometry build error';
      gundamParts = [];
      funnelUnits = [];
      showWebGLStatus('error', webglError);
    }
  }

  function prewarmWebGLResourcesForKit() {
    if (!webglReady || !renderer || !scene || !activeKitCtx) return;
    if (stepSprueRoot) disposeTransientGroup(stepSprueRoot);
    const firstStep = activeKitCtx.firstStepId || '1-1';
    const warmStepParts = gundamParts.filter((p) => p.step === firstStep);
    if (warmStepParts.length > 0) {
      buildStepSprueFrame(stepSprueRoot, warmStepParts, activeKitCtx.kit, new Set(), {
        sectionCenters: activeKit3DBundle?.sectionCenters,
        obstacles: activeKit3DBundle?.sideRackObstacles,
        theme: currentTheme
      });
    }

    const uniqueGeos = new Set();
    scene.traverse((obj) => {
      if (obj.geometry) uniqueGeos.add(obj.geometry);
    });
    for (const geo of Object.values(SHARED_SPRUE_GEOS || {})) {
      if (geo) uniqueGeos.add(geo);
    }
    if (SHARED_GUIDE_CONE_GEO) uniqueGeos.add(SHARED_GUIDE_CONE_GEO);
    if (SHARED_GUIDE_LINE_GEO) uniqueGeos.add(SHARED_GUIDE_LINE_GEO);

    const warmScene = new THREE.Scene();
    const warmCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    warmCam.position.set(0, 0, 2);
    for (const geo of uniqueGeos) {
      const m = new THREE.Mesh(geo, SHARED_GUIDE_CONE_MAT);
      m.frustumCulled = false;
      warmScene.add(m);
    }

    const prevSize = new THREE.Vector2();
    renderer.getSize(prevSize);
    renderer.setSize(16, 16, false);
    renderer.render(warmScene, warmCam);
    if (prevSize.x > 16 && prevSize.y > 16) {
      renderer.setSize(prevSize.x, prevSize.y, false);
    }

    while (warmScene.children.length > 0) {
      warmScene.remove(warmScene.children[0]);
    }
    disposeTransientGroup(stepSprueRoot);
  }

  function getActiveSectionCenters() {
    return activeKit3DBundle?.sectionCenters || {};
  }

  function getFullKitPreset() {
    const centers = getActiveSectionCenters();
    return centers.full || centers[12] || { target: [0, 5.2, 0], camPos: [6.8, 7.2, 16.5] };
  }

  function getActiveCombineConfig(stepId) {
    const map = activeKit3DBundle?.combineAnimations || activeKitCtx?.kit?.combineAnimations || {};
    return Object.prototype.hasOwnProperty.call(map, stepId) ? map[stepId] : null;
  }

  function getActiveFloorBaseSet() {
    return activeKit3DBundle?.floorBaseSteps || activeKitCtx?.floorBaseStepSet || new Set();
  }

  function getActiveDecalZones() {
    return activeKit3DBundle?.decalZones || activeKitCtx?.decalZones || [];
  }

  function renderStudioImmediate() {
    if (!webglEngineInitialized || !webglReady || !renderer || activeRoute !== 'workshop') return;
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

  function stopOrbitMomentum() {
    if (!controls) return;
    if (controls._sphericalDelta) controls._sphericalDelta.set(0, 0, 0);
    if (controls._panOffset) controls._panOffset.set(0, 0, 0);
    controls._scale = 1;
    controls._performCursorZoom = false;
  }

  function startCameraTransition(targetVec, posVec, immediate = false) {
    if (!camera || !controls) return;
    stopOrbitMomentum();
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
      if (controls) controls.autoRotate = false;
    }
  }

  function getFullCinemaDirectorPreset(secId, step) {
    if (activeKitCtx?.isRx93) {
      const floorSet = getActiveFloorBaseSet();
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
        if (floorSet.has(step)) {
          return { target: [2.65, 1.25, -1.10], camPos: [8.25, 3.85, 7.85] };
        }
        return { target: [0, 7.85, -1.25], camPos: [9.60, 9.25, 21.50] };
      }
      return getFullKitPreset();
    }

    const centers = getActiveSectionCenters();
    const base = hasOwn(centers, secId) ? centers[secId] : getFullKitPreset();
    const tgt = new THREE.Vector3(...base.target);
    const pos = new THREE.Vector3(...base.camPos);
    const dir = pos.clone().sub(tgt);
    if (dir.length() < 4.5 && secId > 1) {
      dir.normalize().multiplyScalar(Math.max(5.5, dir.length() * 1.35));
      pos.copy(tgt).add(dir);
    }
    return { target: tgt.toArray(), camPos: pos.toArray() };
  }

  function focusCameraOnDecalZone(zoneId, immediate = false) {
    if (!camera) return;
    const zones = getActiveDecalZones();
    const z = zones.find((it) => it.id === zoneId) || zones[0];
    if (!z || !Array.isArray(z.target) || !Array.isArray(z.camPos)) return;
    const tgt = new THREE.Vector3(...z.target);
    const pos = new THREE.Vector3(...z.camPos);
    if (camera.aspect < 0.85) {
      const dir = pos.clone().sub(tgt);
      pos.copy(tgt).addScaledVector(dir, 1.18);
    }
    targetMatY = 0;
    if (immediate && matGroup) matGroup.position.y = 0;
    startCameraTransition(tgt, pos, immediate);
  }

  function focusCameraForCurrentStep(immediate = false) {
    if (!camera || !controls) return;
    const nextTarget = new THREE.Vector3();
    const nextPos = new THREE.Vector3();

    if (state.stageMode === 'decal_pass') {
      focusCameraOnDecalZone(state.activeDecalZone, immediate);
      return;
    }

    if (state.stageMode === 'fullkit') {
      const pFull = getFullKitPreset();
      nextTarget.set(...pFull.target);
      nextPos.set(...pFull.camPos);
      targetMatY = 0;
      if (immediate && matGroup) matGroup.position.y = 0;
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
      if (immediate && matGroup) matGroup.position.y = 0;
      startCameraTransition(nextTarget, nextPos, immediate);
      return;
    }

    const combineCfg = getActiveCombineConfig(item.step);
    const floorSet = getActiveFloorBaseSet();
    const stepParts = gundamParts.filter((p) => p.step === item.step);
    const activeRank = activeTimelineStepRank.get(item.step) ?? state.currentIndex;

    if (state.isolateStep) {
      const isoBox = new THREE.Box3();
      for (const p of gundamParts) {
        const pRank = activeTimelineStepRank.get(p.step) ?? 999;
        if (isPartInIsolatedStep(p, pRank, activeRank, item, combineCfg, stepParts.length, floorSet)) {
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
        const isRearZone = (item.zone === 'backpack' || item.zone === 'bazooka' || item.zone === 'saber') &&
          item.step !== '12-2' && item.step !== '12-3';
        const viewDir = isRearZone
          ? new THREE.Vector3(-0.62, 0.30, -0.84).normalize()
          : new THREE.Vector3(0.50, 0.28, 0.86).normalize();
        nextTarget.copy(center);
        nextPos.copy(center).addScaledVector(viewDir, dist);
        targetMatY = floorSet.has(item.step)
          ? 0
          : (state.subAssemblyOnly ? (hasOwn(SECTION_FLOOR_Y, item.secId) ? SECTION_FLOOR_Y[item.secId] : 0) : 0);
        if (immediate && matGroup) matGroup.position.y = targetMatY;
        startCameraTransition(nextTarget, nextPos, immediate);
        return;
      }
    }

    if (activeKitCtx?.isRx93 && combineCfg && item.step === '3-16') {
      nextTarget.set(0, 6.91, 0.08);
      nextPos.set(5.15, 7.91, 7.55);
      targetMatY = Math.max(0, (SECTION_FLOOR_Y[3] ?? 4.5) - 0.25);
    } else if (activeKitCtx?.isRx93 && combineCfg && item.step === '5-14') {
      nextTarget.set(0, 4.92, -0.25);
      nextPos.set(6.55, 6.32, 14.35);
      targetMatY = 0;
    } else if (combineCfg && (item.step === '12-2' || item.step === '12-3' || item.diagramKind === 'final_loadout')) {
      const pFull = getFullKitPreset();
      nextTarget.set(...pFull.target);
      nextPos.set(...pFull.camPos);
      targetMatY = 0;
    } else {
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

      const centers = getActiveSectionCenters();
      const secPreset = hasOwn(centers, item.secId) ? centers[item.secId] : getFullKitPreset();
      const aspectBoost = camera.aspect < 0.90 ? 1.24 : 1.0;

      if (focusBox.isEmpty()) {
        nextTarget.set(...secPreset.target);
        nextPos.set(...secPreset.camPos);
      } else {
        const activeCenter = focusBox.getCenter(new THREE.Vector3());
        const activeSize = focusBox.getSize(new THREE.Vector3());
        const radius = Math.max(0.42, activeSize.length() * 0.5);
        nextTarget.copy(activeCenter);

        if (item.step === '1-1') {
          const narrowBoost = camera.aspect < 0.90 ? 1.38 : 1.12;
          nextPos.set(
            activeCenter.x + 1.42 * narrowBoost,
            activeCenter.y + 0.53 + (narrowBoost - 1) * 0.42,
            activeCenter.z + 2.55 * narrowBoost
          );
        } else if (floorSet.has(item.step)) {
          const viewDir = new THREE.Vector3(0.46, 0.34, 0.82).normalize();
          const dist = THREE.MathUtils.clamp(radius * 3.8 * aspectBoost, 2.85, 6.5);
          nextPos.copy(activeCenter).addScaledVector(viewDir, dist);
        } else {
          const secTargetVec = new THREE.Vector3(...secPreset.target);
          const secCamVec = new THREE.Vector3(...secPreset.camPos);
          const secOffset = secCamVec.clone().sub(secTargetVec);
          const baseSecDist = Math.max(2.6, secOffset.length());
          const viewDir = secOffset.lengthSq() > 1e-5 ? secOffset.normalize() : new THREE.Vector3(0.45, 0.25, 0.85).normalize();
          const dist = THREE.MathUtils.clamp(
            Math.max(radius * 3.25, Math.min(baseSecDist, 4.45)) * aspectBoost,
            2.65,
            22.5
          );
          nextPos.copy(activeCenter).addScaledVector(viewDir, dist);
        }
      }

      targetMatY = floorSet.has(item.step)
        ? 0
        : (state.subAssemblyOnly ? (hasOwn(SECTION_FLOOR_Y, item.secId) ? SECTION_FLOOR_Y[item.secId] : 0) : 0);
    }

    if (immediate && matGroup) matGroup.position.y = targetMatY;
    startCameraTransition(nextTarget, nextPos, immediate);
  }

  function applyCameraAnglePreset(angle) {
    if (!camera || !controls) return;
    if (angle === 'reset') {
      state.camAngle = 'hero';
      state.cinemaUserCam = false;
      document.querySelectorAll('[data-cam-angle]').forEach((b) => {
        b.classList.toggle('is-on', b.dataset.camAngle === 'hero');
      });
      focusCameraForCurrentStep(false);
      return;
    }

    state.camAngle = angle;
    document.querySelectorAll('[data-cam-angle]').forEach((b) => {
      b.classList.toggle('is-on', b.dataset.camAngle === angle);
    });
    if (state.cinemaMode) {
      state.cinemaUserCam = true;
      controls.autoRotate = false;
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

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let lastRaycastFocusAt = -1000;

  function focusPartViaRaycast(clientX, clientY) {
    if (!webglReady || !camera || !controls || !canvasEl) return;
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
        renderWorkshopExplainBar('raycast_focus', { skipViewportSync: true });
        syncViewportAndRepaint();
        return;
      }
    }
    focusCameraForCurrentStep(false);
  }

  function prepare3DForActiveItem() {
    if (!webglEngineInitialized || !activeKitCtx || !guideArrowsRoot || !stepSprueRoot) return;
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
      const isRearZone = item.zone === 'backpack' || item.zone === 'bazooka' || item.zone === 'saber';
      const useSideRackForStep =
        (state.cinemaMode === 'full' && item.secId !== 1) ||
        (!state.subAssemblyOnly && item.secId !== 1) ||
        isRearZone;
      const sprueOpts = {
        sectionCenters: activeKit3DBundle?.sectionCenters,
        obstacles: activeKit3DBundle?.sideRackObstacles,
        theme: currentTheme,
        ...(useSideRackForStep
          ? {
              isFullCinema: true,
              activeCamPos: (state.cinemaMode === 'full' && state.cinemaUserCam) ? camera.position : camGoal.pos,
              activeTarget: (state.cinemaMode === 'full' && state.cinemaUserCam) ? controls.target : camGoal.target
            }
          : {})
      };
      activeStepSprue = buildStepSprueFrame(stepSprueRoot, stepParts, activeKitCtx.kit, alreadyCutKeys, sprueOpts);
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
        const hoverY = Math.sin(timeSec * 2.2 + fu.slotIndex * 0.68) * 0.06;
        fu.bladeGroup.position.copy(fu.restPos).add(fu.attackOffset);
        fu.bladeGroup.position.y += hoverY;
        if (fu.hingeGroup) fu.hingeGroup.position.copy(fu.bladeGroup.position);

        fu.bladeGroup.rotation.copy(fu.attackRot);
        if (fu.hingeGroup) fu.hingeGroup.rotation.copy(fu.attackRot);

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
          if (fu.hingeGroup) fu.hingeGroup.position.copy(fu.restPos);
          fu.bladeGroup.rotation.copy(fu.restRot);
          if (fu.hingeGroup) fu.hingeGroup.rotation.copy(fu.restRot);
        } else {
          fu.bladeGroup.rotation.copy(fu.restRot);
          if (fu.hingeGroup) fu.hingeGroup.rotation.copy(fu.restRot);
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

  function sync3DColorAndXrayEngine() {
    if (!webglEngineInitialized || !gundamRoot) return;
    xrayGhostEmergencyActive = false;
    applyStudioThemeToScene(getStudioThemeSceneCtx(), currentTheme, state.colorMode);
    applyModelColorMode(gundamRoot, state.colorMode, { xrayMode: state.xrayMode });
  }

  function sync3DDecalEngine(pulsePhase = 0) {
    if (!webglEngineInitialized || !gundamRoot) return;
    const inMasterPass = state.stageMode === 'decal_pass' && state.decalMode === 'batch_end';
    const activeZoneId = inMasterPass ? state.activeDecalZone : null;
    applyModelDecalMode(gundamRoot, state.decalMode, {
      inMasterPass,
      activeZoneId,
      pulsePhase
    });
  }

  const _tmpVecOffset = new THREE.Vector3();
  const _tmpVecExploded = new THREE.Vector3();
  const _tmpVecProj = new THREE.Vector3();

  function getSpecialDeployReadyRank() {
    const readyStep = activeKit3DBundle?.capabilities?.specialDeployReadyStep ||
      (activeKitCtx?.isRx93 ? '11-7' : null);
    if (!readyStep) return Math.max(0, state.timeline.length - 1);
    return activeTimelineStepRank.get(readyStep) ?? Math.max(0, state.timeline.length - 1);
  }

  function update3DSceneFrame(timeSec) {
    if (!webglEngineInitialized || !gundamRoot || !matGroup) return;
    const isFullModelStage = state.stageMode === 'fullkit' || state.stageMode === 'decal_pass';

    if (xrayGhostEmergencyActive && (!state.isolateStep || state.xrayMode !== 'frame_only' || isFullModelStage)) {
      sync3DColorAndXrayEngine();
    }

    if (isFullModelStage) {
      targetMatY = 0;
      if (!camGoal.active || Math.abs(matGroup.position.y) < 0.002) {
        matGroup.position.y = 0;
      } else {
        matGroup.position.y += (0 - matGroup.position.y) * 0.35;
      }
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
    if (!camGoal.active || Math.abs(targetMatY - matGroup.position.y) < 0.002) {
      matGroup.position.y = targetMatY;
    } else {
      matGroup.position.y += (targetMatY - matGroup.position.y) * 0.35;
    }

    const activeRank = activeTimelineStepRank.get(item.step) ?? state.currentIndex;
    const combineCfg = getActiveCombineConfig(item.step);
    const floorSet = getActiveFloorBaseSet();
    const t = state.progress;

    const stepParts = gundamParts.filter((p) => p.step === item.step);
    let maxSeqOrder = 1;
    for (const sp of stepParts) maxSeqOrder = Math.max(maxSeqOrder, sp.seqOrder || 1);
    if (combineCfg && Array.isArray(combineCfg.groups)) {
      for (const g of combineCfg.groups) maxSeqOrder = Math.max(maxSeqOrder, g.seqOrder || 1);
    }

    const showRunnerCutPhase = Boolean(state.cinemaShowRunnerCuts);
    const wantSpruePhase = Boolean(activeStepSprue) && t < 0.36 && showRunnerCutPhase;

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
        if (!isPartInIsolatedStep(p, pRank, activeRank, item, combineCfg, stepParts.length, floorSet)) {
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

    if (state.isolateStep) {
      if (countVisibleRenderMeshes() === 0) {
        for (const p of gundamParts) {
          const pRank = activeTimelineStepRank.get(p.step) ?? 999;
          if (pRank <= activeRank && p.secId === item.secId) {
            if (floorSet.has(item.step) && !floorSet.has(p.step)) continue;
            p.group.visible = true;
            if (pRank < activeRank) {
              p.group.position.copy(p.homePos);
              p.group.rotation.set(0, 0, 0);
            }
          }
        }
        if (state.xrayMode === 'frame_only' && countVisibleRenderMeshes() === 0) {
          applyModelColorMode(gundamRoot, state.colorMode, { xrayMode: 'ghost' });
          xrayGhostEmergencyActive = true;
        }
      }
    }

    const deployReadyRank = getSpecialDeployReadyRank();
    const canDeployFunnel = activeRank >= deployReadyRank;
    const stepSettled = t >= 0.999 || (activeRank > deployReadyRank && !combineCfg);
    updateFunnelUnitsPose(timeSec, canDeployFunnel, combineCfg, stepSettled);

    const isFinalHeroStep = item.diagramKind === 'final_loadout' || item.step === '12-3' || item.step === '12-2' || item.step === '5-14';
    const hideHeroLabels = !state.showLabels || state.cinemaMode === 'full' || (t >= 0.98 && isFinalHeroStep);
    updateFloatingLabels(hideHeroLabels ? [] : activeLabeledParts);
  }

  // --------------------------------------------------------------------------
  // SAFE-AREA PERIMETER CAD LEADER-ARROW CALLOUTS (0.0px² OVERLAP!)
  // --------------------------------------------------------------------------
  const labelPool = [];
  let lastLeaderSvgMarkup = '';
  let lastLeaderViewBox = '';

  function solveVerticalSpacing(items, minY, maxY, minGap) {
    if (!items.length) return;
    items.sort((a, b) => a.ay - b.ay);
    const safeMax = Math.max(minY, maxY);
    for (const it of items) {
      it.ly = THREE.MathUtils.clamp(it.ay, minY, safeMax);
    }
    for (let i = 1; i < items.length; i++) {
      if (items[i].ly - items[i - 1].ly < minGap) {
        items[i].ly = items[i - 1].ly + minGap;
      }
    }
    const last = items[items.length - 1];
    if (last.ly > safeMax) {
      last.ly = safeMax;
      for (let i = items.length - 2; i >= 0; i--) {
        if (items[i + 1].ly - items[i].ly < minGap) {
          items[i].ly = items[i + 1].ly - minGap;
        }
      }
      if (items[0].ly < minY) {
        const step = items.length > 1 ? (safeMax - minY) / (items.length - 1) : 0;
        items.forEach((it, idx) => { it.ly = minY + idx * step; });
      }
    }
  }

  function updateFloatingLabels(activeParts) {
    if (!canvasEl || !labelsLayer || !camera) return;
    const vpRect = (viewportEl || canvasEl).getBoundingClientRect();
    const rect = vpRect;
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

    // Deduplicate by partCode label + guard 0-mesh groups on upgraded GLB + anchor at true homeBoxCenter offset!
    const enforceMeshGuard = Boolean(typeof activeModelInfo !== 'undefined' && activeModelInfo && activeModelInfo.upgradedFromGLB);
    const repByCode = new Map();
    for (const p of activeParts) {
      if (!p || !p.group || !p.label) continue;
      if (enforceMeshGuard && typeof p.group.traverse === 'function') {
        let hasVisMesh = false;
        p.group.traverse((o) => {
          if (!hasVisMesh && o.isMesh && !o.userData?.isDecal && o.visible) hasVisMesh = true;
        });
        if (!hasVisMesh) continue;
      }
      _tmpVecProj.copy(p.group.position);
      if (p.homeBoxOffset) _tmpVecProj.add(p.homeBoxOffset);
      const distCam = _tmpVecProj.distanceTo(camera.position);
      _tmpVecProj.project(camera);
      if (_tmpVecProj.z > 1 || _tmpVecProj.z < -1) continue;
      const ax = (_tmpVecProj.x * 0.5 + 0.5) * w;
      const ay = (-_tmpVecProj.y * 0.5 + 0.5) * h;
      if (ax < 10 || ax > w - 10 || ay < 10 || ay > h - 10) continue;
      const prev = repByCode.get(p.label);
      if (!prev || (p.side >= 0 && prev.part.side < 0) || (p.side === prev.part.side && distCam < prev.distCam)) {
        repByCode.set(p.label, { part: p, ax, ay, ly: ay, distCam });
      }
    }

    let projected = Array.from(repByCode.values());
    const maxBadges = w < 520 ? 8 : 12;
    if (projected.length > maxBadges) {
      projected.sort((a, b) => (a.part.seqOrder || 1) - (b.part.seqOrder || 1) || a.distCam - b.distCam);
      projected = projected.slice(0, maxBadges);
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

    // Strict HUD safe-area margins: keep right badges above #camPresetsDock & left badges above #animPhaseHint!
    const isNarrow = w < 520;
    const minY = 26;
    let leftMaxY = h - 30;
    let rightMaxY = h - 62;

    const camDockEl = document.getElementById('camPresetsDock');
    if (camDockEl && camDockEl.offsetHeight > 0) {
      const dockRect = camDockEl.getBoundingClientRect();
      const dockBottomReserve = Math.max(camDockEl.offsetHeight, vpRect.bottom - dockRect.top);
      const dockSafeMaxY = Math.max(minY + 12, h - dockBottomReserve - 22);
      rightMaxY = Math.min(rightMaxY, dockSafeMaxY);
      if (dockRect.left < rect.left + 150) {
        leftMaxY = Math.min(leftMaxY, dockSafeMaxY);
      }
    }
    const phaseEl = document.getElementById('animPhaseHint');
    if (phaseEl && !phaseEl.hidden && phaseEl.offsetHeight > 0) {
      const phRect = phaseEl.getBoundingClientRect();
      const phBottomReserve = Math.max(phaseEl.offsetHeight, vpRect.bottom - phRect.top);
      const phSafeMaxY = Math.max(minY + 12, h - phBottomReserve - 22);
      leftMaxY = Math.min(leftMaxY, phSafeMaxY);
      if (phRect.right > rect.right - 150) {
        rightMaxY = Math.min(rightMaxY, phSafeMaxY);
      }
    }

    const minGap = isNarrow ? 26 : 30;
    const marginX = isNarrow ? 8 : 14;
    const badgeEstW = isNarrow ? 76 : 92;
    const shelfLen = isNarrow ? 10 : 16;

    solveVerticalSpacing(leftItems, minY, leftMaxY, minGap);
    solveVerticalSpacing(rightItems, minY, rightMaxY, minGap);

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
        renderWorkshopExplainBar('raycast_focus', { skipViewportSync: true });
        syncViewportAndRepaint();
      });
      labelsLayer.appendChild(el);
      labelPool.push(el);
    }

    const leaderHalo = currentTheme === 'dark' ? 'rgba(17,19,23,0.78)' : 'rgba(255,255,255,0.82)';
    const leaderStroke = '#E5482B';

    let svgPaths = `<defs>
      <marker id="cadArrowTip" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
        <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="${leaderStroke}"/>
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
      const hex = sanitizeHexColor(getRunnerHex(p.runner), '#CBD5E1');
      const seqTag = CIRCLED_NUM_MINI[p.seqOrder || 1] || '';
      const cacheKey = `${activeKitCtx?.id}|${p.step}|${p.label}|${seqTag}|${hex}|${isNarrow ? 1 : 0}`;

      if (el.style.display !== 'inline-flex') {
        el.style.display = 'inline-flex';
      }
      if (el._cachedKey !== cacheKey) {
        el._cachedKey = cacheKey;
        el.dataset.partIdx = String(gundamParts.indexOf(p));
        el.innerHTML = `<span class="seq-mini">${seqTag}</span><span class="swatch-dot" style="background:${hex}"></span><span>${escapeHtml(p.label)}</span>`;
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
      svgPaths += `<path d="${pathD}" fill="none" stroke="${leaderHalo}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
      svgPaths += `<path d="${pathD}" fill="none" stroke="${leaderStroke}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#cadArrowTip)"/>`;
      svgPaths += `<circle cx="${item.ax.toFixed(1)}" cy="${item.ay.toFixed(1)}" r="3.4" fill="#FFFFFF" stroke="${leaderStroke}" stroke-width="1.6"/>`;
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
    syncResponsiveDrawers();
    if (viewportEl && webglEngineInitialized && webglReady && renderer && camera && controls) {
      const rect = viewportEl.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        const w = Math.max(260, rect.width);
        const h = Math.max(220, rect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        controls.rotateSpeed = w < 560 ? 0.78 : 0.88;
      }
    }
    syncTabSlider();
  }

  function syncViewportAndRepaint() {
    handleResize();
    if (webglReady && renderer) {
      renderStudioImmediate();
    } else if (labelPool.length > 0) {
      updateFloatingLabels([]);
    }
  }

  window.addEventListener('resize', () => {
    syncViewportAndRepaint();
  });

  // --------------------------------------------------------------------------
  // WORKSHOP DOM ELEMENTS & CONSOLE RENDERING
  // --------------------------------------------------------------------------
  const elStudioGrid = document.getElementById('tab-3d');
  const elStepsDrawer = document.getElementById('stepsDrawer');
  const elStepsDrawerHeading = document.getElementById('stepsDrawerHeading');
  const elToggleStepsDrawerBtn = document.getElementById('btnToggleStepsDrawer');
  const elTimelineList = document.getElementById('timelineList');
  const elStepBadge = document.getElementById('stepCodeBadge');
  const elStepTitle = document.getElementById('stepTitleText');
  const elStepDesc = document.getElementById('stepDescText');
  const elLrWarning = document.getElementById('lrWarningBanner');
  const elStepRunnersBreakdown = document.getElementById('stepRunnersBreakdown');
  const elStudioMicroBox = document.getElementById('studioMicroStepsBox');
  const elDoneStepCheckbox = document.getElementById('chkStepCompleted');
  const elNotesInput = document.getElementById('builderNotesInput');
  const elSaveStatus = document.getElementById('cloudSaveStatus');
  const elAuthBtn = document.getElementById('btnGoogleAuth');
  const elSaveCloudBtn = document.getElementById('btnSaveProgress');
  const elIframeOpenLink = document.getElementById('iframePopupFallback');

  // Unified Bottom Timeline Bar Controls
  const elProgressSlider = document.getElementById('animScrubber');
  const elProgressPct = document.getElementById('animProgressPct');
  const elPhaseHint = document.getElementById('animPhaseHint');
  const elPlayPauseBtn = document.getElementById('btnTimelinePlay');
  const elStepCounter = document.getElementById('timelineSeqCounter');
  const elTimelineSpeedBtn = document.getElementById('btnTimelineSpeed');
  const elTimelineRunnerCutsBtn = document.getElementById('btnTimelineRunnerCuts');
  const elExportWebmBtn = document.getElementById('btnExportWebm');

  // Explain Bar, Return Banner, Decal Pass HUD
  const elExplainBar = document.getElementById('workshopExplainBar');
  const elExplainCode = document.getElementById('workshopExplainCode');
  const elExplainTitle = document.getElementById('workshopExplainTitle');
  const elExplainSwatches = document.getElementById('workshopExplainSwatches');
  const elExplainMeta = document.getElementById('workshopExplainMeta');
  const elExplainDesc = document.getElementById('workshopExplainDesc');

  const elFullKitBanner = document.getElementById('fullKitReturnBanner');
  const elFullKitBadgeCode = document.getElementById('fullKitBadgeCode');
  const elFullKitSavedText = document.getElementById('fullKitSavedStepText');
  const elBtnReturnAssemble = document.getElementById('btnReturnToActiveStep');
  const elBtnReturnAssembleLbl = document.getElementById('btnReturnToActiveStepLabel');
  const elDecalPassHud = document.getElementById('decalPassHudBar');

  const elStudioOptBtn = document.getElementById('btnStudioOptions');
  const elStudioPopover = document.getElementById('studioOptionsPopover');
  const elHeaderProgressBtn = document.getElementById('btnHeaderProgress');
  const elHeaderProgressPopover = document.getElementById('headerProgressPopover');
  const elMobileBackdrop = document.getElementById('mobileDrawerBackdrop');

  function closeKitSwitcherPopover() {
    if (!elKitSwitcherPopover) return;
    elKitSwitcherPopover.classList.remove('is-open');
    elKitSwitcherPopover.setAttribute('aria-hidden', 'true');
    elKitSwitcherPopover.style.top = '';
    elKitSwitcherPopover.style.left = '';
    elKitSwitcher?.setAttribute('aria-expanded', 'false');
  }

  function closeStudioPopover() {
    if (!elStudioPopover) return;
    elStudioPopover.classList.remove('is-open');
    elStudioOptBtn?.setAttribute('aria-expanded', 'false');
  }

  const headerProgressPopoverCtrl = initHeaderProgressPopover({
    triggerBtn: elHeaderProgressBtn,
    popoverEl: elHeaderProgressPopover,
    onBeforeOpen: () => {
      closeStudioPopover();
      closeKitSwitcherPopover();
    }
  });

  function closeHeaderProgressPopover() {
    headerProgressPopoverCtrl.close();
  }

  let lastResponsiveIsMobile = null;

  function syncResponsiveDrawers() {
    const isMobile = window.innerWidth <= 1024;
    lastResponsiveIsMobile = isMobile;
    const isStudioVisible = activeRoute === 'workshop' && state.activeTab === 'studio';
    const stepsOpenOnMobile = Boolean(state.stepsDrawerOpen && isMobile && isStudioVisible);

    if (elStepsDrawer) {
      elStepsDrawer.classList.toggle('is-open', Boolean(state.stepsDrawerOpen));
      elStepsDrawer.classList.toggle('is-drawer-open', stepsOpenOnMobile);
    }
    if (elStudioGrid) {
      elStudioGrid.classList.toggle('has-steps-drawer', Boolean(state.stepsDrawerOpen && !isMobile));
    }
    if (elToggleStepsDrawerBtn) {
      elToggleStepsDrawerBtn.classList.toggle('is-active', Boolean(state.stepsDrawerOpen));
      elToggleStepsDrawerBtn.setAttribute('aria-expanded', String(Boolean(state.stepsDrawerOpen)));
    }
    if (!isMobile) {
      document.querySelectorAll('.is-drawer-open').forEach((el) => el.classList.remove('is-drawer-open'));
      elMobileBackdrop?.classList.remove('is-open');
    } else {
      const anyMobileDrawerOpen = stepsOpenOnMobile || Boolean(document.querySelector('.is-drawer-open'));
      elMobileBackdrop?.classList.toggle('is-open', anyMobileDrawerOpen);
    }
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mobileBreakpointMql = window.matchMedia('(max-width: 1024px)');
    const onBreakpointChange = () => {
      syncViewportAndRepaint();
    };
    if (typeof mobileBreakpointMql.addEventListener === 'function') {
      mobileBreakpointMql.addEventListener('change', onBreakpointChange);
    } else if (typeof mobileBreakpointMql.addListener === 'function') {
      mobileBreakpointMql.addListener(onBreakpointChange);
    }
  }

  function setStepsDrawerOpen(nextOpen, opts = {}) {
    state.stepsDrawerOpen = Boolean(nextOpen);
    syncResponsiveDrawers();
    if (state.stepsDrawerOpen) {
      // Ensure active step's section group is open and visible when drawer opens
      const activeItem = state.timeline[state.currentIndex];
      if (activeItem && elTimelineList) {
        const activeBtn = elTimelineList.querySelector(`[data-step-id="${escapeAttrVal(activeItem.step)}"]`);
        const grp = activeBtn?.closest('details.drawer-section-group');
        if (grp && !grp.open) grp.open = true;
        activeBtn?.scrollIntoView({ block: 'nearest' });
      }
    }
    if (!opts?.skipRender) {
      handleResize();
      if (webglReady && renderer) {
        renderStudioImmediate();
      } else if (labelPool.length > 0) {
        updateFloatingLabels([]);
      }
    }
  }

  function closeMobileDrawers() {
    document.querySelectorAll('.is-drawer-open').forEach((el) => el.classList.remove('is-drawer-open'));
    if (elMobileBackdrop) elMobileBackdrop.classList.remove('is-open');
    const isMobile = window.innerWidth <= 1024;
    if (isMobile && state.stepsDrawerOpen) {
      setStepsDrawerOpen(false);
    } else if (!isMobile) {
      elStudioGrid?.classList.toggle('has-steps-drawer', Boolean(state.stepsDrawerOpen));
    }
  }

  function openMobileDrawer(drawerId) {
    closeMobileDrawers();
    closeStudioPopover();
    closeHeaderProgressPopover();
    const el = document.getElementById(drawerId);
    if (!el) return;
    el.classList.add('is-drawer-open');
    if (elMobileBackdrop) elMobileBackdrop.classList.add('is-open');
  }

  function renderWorkshopExplainBar(topic = state.explainTopic, opts = {}) {
    if (!activeKitCtx) return;
    const prevH = viewportEl ? viewportEl.getBoundingClientRect().height : 0;
    if (elExplainBar) elExplainBar.hidden = false;
    state.explainTopic = topic;
    const curItem = state.timeline[state.currentIndex];
    const info = resolveWorkshopExplanation(
      topic,
      {
        currentStep: getActiveBuildStepId(),
        totalSteps: activeKitCtx.stepOrder.length,
        isCombineStep: Boolean(curItem?.isCombineStep || getActiveCombineConfig(curItem?.step)),
        activeDecalZone: state.activeDecalZone,
        cinemaShowRunnerCuts: state.cinemaShowRunnerCuts,
        focusedPartLabel: state.focusedPartLabel
      },
      activeKitCtx
    );

    if (elExplainCode) elExplainCode.textContent = info.code;
    if (elExplainTitle) elExplainTitle.textContent = info.title;
    if (elExplainDesc) elExplainDesc.textContent = info.desc;
    if (elExplainSwatches) {
      elExplainSwatches.innerHTML = (info.swatches || [])
        .map(
          (s) =>
            `<span class="explain-swatch-tag"><span class="swatch-dot" style="background:${sanitizeHexColor(s.hex, '#CBD5E1')}"></span>${escapeHtml(s.label)}</span>`
        )
        .join('');
    }
    if (elExplainMeta) {
      elExplainMeta.textContent = `[${state.stageMode}] • [${state.colorMode}] • [${state.decalMode}] • [${state.xrayMode}]`;
    }
    if (!opts.skipViewportSync && viewportEl && Math.abs(viewportEl.getBoundingClientRect().height - prevH) > 0.5) {
      syncViewportAndRepaint();
    }
  }

  elExplainBar?.querySelector('[data-close-explain]')?.addEventListener('click', () => {
    if (elExplainBar) elExplainBar.hidden = true;
    handleResize();
    if (webglReady && renderer) {
      renderStudioImmediate();
    } else if (labelPool.length > 0) {
      updateFloatingLabels([]);
    }
  });

  function updateFullKitReturnBannerUI() {
    if (!elFullKitBanner || !activeKitCtx) return;
    const show = state.stageMode === 'fullkit';
    elFullKitBanner.hidden = !show;
    if (!show) return;
    const item = state.timeline[state.currentIndex];
    const stepId = item ? item.step : activeKitCtx.firstStepId;
    const total = state.timeline.length;
    const seqStr = String(state.currentIndex + 1).padStart(2, '0');
    const routeLbl = state.routeMode === 'orig' ? 'Thứ Tự Gốc' : 'Ít Đổi Vỉ';
    if (elFullKitBadgeCode) {
      elFullKitBadgeCode.textContent = `FULL KIT • ${activeKitCtx.kit.code || activeKitCtx.id}`;
    }
    if (elFullKitSavedText) {
      elFullKitSavedText.textContent =
        `Đang xem trước ${getKitDisplayName(activeKitCtx.kit)} — Lộ trình ${routeLbl} vẫn giữ nguyên tại SEQ ${seqStr}/${total} • Bước ${stepId}`;
    }
    if (elBtnReturnAssembleLbl) {
      elBtnReturnAssembleLbl.textContent = `Quay lại Bước ${stepId}`;
    }
  }

  function render3DDecalPassHudUI() {
    if (!elDecalPassHud || !activeKitCtx) return;
    const active = state.activeTab === 'studio' && state.stageMode === 'decal_pass';
    if (!active) {
      elDecalPassHud.hidden = true;
      elDecalPassHud.innerHTML = '';
      return;
    }
    const zones = getActiveDecalZones();
    if (zones.length === 0) {
      elDecalPassHud.hidden = true;
      elDecalPassHud.innerHTML = '';
      return;
    }
    elDecalPassHud.hidden = false;
    const zone = zones.find((z) => z.id === state.activeDecalZone) || zones[0];
    const isZoneDone = state.decalZonesDone.has(zone.id);
    const decalNums = Array.isArray(zone.decalNumbers)
      ? zone.decalNumbers.join(', ')
      : String(zone.decalNumbers || '');

    const pillsHTML = zones
      .map((z) => {
        const done = state.decalZonesDone.has(z.id);
        const isCur = z.id === zone.id;
        return `<button type="button" class="dz-pill-btn ${isCur ? 'is-active' : ''} ${done ? 'is-done' : ''}" data-3d-decal-zone="${escapeHtml(z.id)}" aria-pressed="${isCur}">
          <span>${done ? '✓ ' : ''}${escapeHtml(z.id)}</span>
        </button>`;
      })
      .join('');

    const scanBtnHTML = activeKitCtx.hasManualScans && zone.sheetRef
      ? `<button type="button" class="btn btn-sm" data-open-orig-ref="${escapeHtml(zone.sheetRef)}">${ic('zoom')}<span>Tờ Decal</span></button>`
      : '';

    elDecalPassHud.innerHTML = `
      <div class="decal-pass-top">
        <div class="decal-pass-title-row">
          <span class="mech-code">${escapeHtml(zone.id)} • ${state.decalZonesDone.size}/${zones.length} TRẠM</span>
          <strong style="font-size:12px">${escapeHtml(zone.title)}</strong>
          ${decalNums ? `<span class="mono" style="font-size:10.5px;color:var(--ok-text)">Tem: ${escapeHtml(decalNums)}</span>` : ''}
        </div>
        <div class="decal-pass-actions">
          <label class="check-inline">
            <input type="checkbox" data-decal-zone-check="${escapeHtml(zone.id)}" data-3d-decal-zone-check="${escapeHtml(zone.id)}" ${isZoneDone ? 'checked' : ''}>
            <span>Đã dán ${escapeHtml(zone.id)}</span>
          </label>
          ${scanBtnHTML}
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
      if (zid && activeKitCtx?.validDecalZoneSet.has(zid)) {
        state.activeDecalZone = zid;
        sync3DDecalEngine(performance.now() * 0.0042);
        focusCameraOnDecalZone(zid, false);
        render3DDecalPassHudUI();
        renderWorkshopExplainBar('stage_decal_pass', { skipViewportSync: true });
        syncViewportAndRepaint();
        persistLocalState();
      }
      return;
    }
    const origBtn = e.target.closest('[data-open-orig-ref]');
    if (origBtn) {
      openOrigRefModal(origBtn.getAttribute('data-open-orig-ref'));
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
      setDecalZoneDone(chk.dataset.decalZoneCheck, chk.checked);
    }
  });

  function updateTimelineBarUI() {
    const playingNow = isCurrentlyPlaying();
    const total = state.timeline.length;
    const seqStr = String(state.currentIndex + 1).padStart(2, '0');

    if (elStepCounter) {
      elStepCounter.textContent = `SEQ ${seqStr} / ${total}`;
    }

    if (elPlayPauseBtn) {
      elPlayPauseBtn.classList.toggle('is-playing', playingNow);
      elPlayPauseBtn.setAttribute('aria-pressed', String(playingNow));
      elPlayPauseBtn.innerHTML = playingNow
        ? `${ic('pause')}<span>Dừng</span>`
        : `${ic('play')}<span>Phát</span>`;
    }

    if (elTimelineSpeedBtn) {
      const spd = state.playbackScope === 'full' ? state.cinemaSpeed : state.speed;
      elTimelineSpeedBtn.textContent = `${spd.toFixed(1)}×`;
    }

    document.querySelectorAll('#studioTimelineBar [data-playback-scope]').forEach((btn) => {
      const active = btn.dataset.playbackScope === state.playbackScope;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    if (elTimelineRunnerCutsBtn) {
      const on = Boolean(state.cinemaShowRunnerCuts);
      elTimelineRunnerCutsBtn.classList.toggle('is-active', on);
      elTimelineRunnerCutsBtn.classList.toggle('is-on', on);
      elTimelineRunnerCutsBtn.setAttribute('aria-pressed', String(on));
      elTimelineRunnerCutsBtn.setAttribute('aria-checked', String(on));
    }

    if (elExportWebmBtn) {
      elExportWebmBtn.classList.toggle('is-recording', Boolean(state.recording));
      elExportWebmBtn.innerHTML = state.recording
        ? `<span class="rec-dot"></span><span>Lưu .webm</span>`
        : `${ic('video')}<span>.webm</span>`;
    }

    syncFloatingPhaseBadge(elPhaseHint, {
      playing: playingNow,
      stageMode: state.stageMode,
      cinemaMode: state.cinemaMode,
      pct: Math.round(state.progress * 100)
    });
  }

  function syncWorkshopSwitchesUI() {
    if (!activeKitCtx) return;
    const effStage = state.cinemaMode ? 'assemble' : state.stageMode;

    document.querySelectorAll('[data-stage-mode]').forEach((btn) => {
      const m = btn.dataset.stageMode;
      const active = m === effStage;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    document.querySelectorAll('[data-color-mode]').forEach((btn) => {
      const active = btn.dataset.colorMode === state.colorMode;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    document.querySelectorAll('[data-xray-mode]').forEach((btn) => {
      const active = btn.dataset.xrayMode === state.xrayMode;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    document.querySelectorAll('[data-decal-mode]').forEach((btn) => {
      const active = btn.dataset.decalMode === state.decalMode;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const btnScope = document.getElementById('btnWorkshopScope');
    if (btnScope) {
      btnScope.classList.toggle('is-on', state.subAssemblyOnly);
      btnScope.setAttribute('aria-pressed', String(state.subAssemblyOnly));
      btnScope.setAttribute('aria-checked', String(state.subAssemblyOnly));
    }

    const btnIso = document.getElementById('btnWorkshopIsolate');
    if (btnIso) {
      btnIso.classList.toggle('is-on', state.isolateStep);
      btnIso.setAttribute('aria-pressed', String(state.isolateStep));
      btnIso.setAttribute('aria-checked', String(state.isolateStep));
    }

    const btnLbl = document.getElementById('btnToggleLabels');
    if (btnLbl) {
      btnLbl.classList.toggle('is-on', state.showLabels);
      btnLbl.setAttribute('aria-pressed', String(state.showLabels));
      btnLbl.setAttribute('aria-checked', String(state.showLabels));
    }

    const btnFunnel = document.getElementById('btnToggleFunnel');
    const lblFunnel = document.getElementById('btnToggleFunnelLabel');
    const hasDeploy = Boolean(
      activeKit3DBundle?.capabilities?.hasSpecialDeploy ||
      activeKitCtx.capabilities?.hasSpecialDeploy ||
      funnelUnits.length > 0
    );
    if (btnFunnel) {
      btnFunnel.hidden = !hasDeploy;
      btnFunnel.classList.toggle('is-on', state.funnelAttack);
      btnFunnel.setAttribute('aria-pressed', String(state.funnelAttack));
      btnFunnel.setAttribute('aria-checked', String(state.funnelAttack));
    }
    if (lblFunnel && hasDeploy) {
      lblFunnel.textContent =
        activeKit3DBundle?.capabilities?.specialDeployLabel ||
        activeKitCtx.capabilities?.specialDeployLabel ||
        'Triển khai vũ khí đặc biệt';
    }

    const elColorHint = document.getElementById('displayColorHint');
    if (elColorHint) {
      const kitLabel = getKitDisplayName(activeKitCtx.kit, activeKitCtx.id);
      elColorHint.textContent = state.colorMode === 'gray_cad'
        ? 'Xám sơn lót Primer CAD (5500K) giúp soi rõ đường rãnh & góc vát 48°.'
        : `Màu nhựa & sơn tiêu chuẩn của ${kitLabel}.`;
    }

    const elOptDot = document.getElementById('studioOptionsDot');
    if (elOptDot) {
      const hasCustom =
        state.colorMode !== 'verified' ||
        state.xrayMode !== 'off' ||
        state.decalMode !== 'step' ||
        !state.subAssemblyOnly ||
        state.isolateStep ||
        !state.showLabels ||
        state.funnelAttack;
      elOptDot.hidden = !hasCustom;
    }

    document.getElementById('btnModeSmart')?.classList.toggle('active', state.routeMode === 'smart');
    document.getElementById('btnModeOrig')?.classList.toggle('active', state.routeMode === 'orig');

    updateTimelineBarUI();
    updateFullKitReturnBannerUI();
    render3DDecalPassHudUI();
  }

  function setStageMode(nextMode, opts = {}) {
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
      state.playing = false;
      sync3DDecalEngine();
      focusCameraForCurrentStep(Boolean(opts.immediateCam));
      syncWorkshopSwitchesUI();
      if (!opts.silentExplain) renderWorkshopExplainBar('stage_fullkit', { skipViewportSync: true });
      syncViewportAndRepaint();
      persistLocalState();
      return;
    }

    if (validMode === 'decal_pass') {
      if (opts.zoneId && activeKitCtx?.validDecalZoneSet.has(opts.zoneId)) {
        state.activeDecalZone = opts.zoneId;
      }
      state.playing = false;
      if (opts.autoBatchEnd) {
        setDecalMode('batch_end', { silentExplain: true, skipPersist: true });
      } else {
        sync3DDecalEngine(performance.now() * 0.0042);
      }
      focusCameraOnDecalZone(state.activeDecalZone, Boolean(opts.immediateCam));
      syncWorkshopSwitchesUI();
      if (!opts.silentExplain) renderWorkshopExplainBar('stage_decal_pass', { skipViewportSync: true });
      syncViewportAndRepaint();
      persistLocalState();
      return;
    }

    if (!opts.preservePlaying) {
      state.playing = false;
    }
    sync3DDecalEngine();
    focusCameraForCurrentStep(Boolean(opts.immediateCam));
    prepare3DForActiveItem();
    syncWorkshopSwitchesUI();
    if (!opts.silentExplain) renderWorkshopExplainBar('stage_assemble', { skipViewportSync: true });
    syncViewportAndRepaint();
    persistLocalState();
  }

  function setColorMode(nextMode, opts = {}) {
    state.colorMode = nextMode === 'gray_cad' ? 'gray_cad' : 'verified';
    sync3DColorAndXrayEngine();
    syncWorkshopSwitchesUI();
    if (!opts.silentExplain) {
      renderWorkshopExplainBar(state.colorMode === 'gray_cad' ? 'color_gray_cad' : 'color_verified', { skipViewportSync: true });
    }
    syncViewportAndRepaint();
    if (!opts.skipPersist) persistLocalState();
  }

  function setXrayMode(nextMode, opts = {}) {
    state.xrayMode = ['off', 'ghost', 'frame_only'].includes(nextMode) ? nextMode : 'off';
    sync3DColorAndXrayEngine();
    syncWorkshopSwitchesUI();
    if (!opts.silentExplain) {
      renderWorkshopExplainBar(`xray_${state.xrayMode}`, { skipViewportSync: true });
    }
    syncViewportAndRepaint();
    if (!opts.skipPersist) persistLocalState();
  }

  function get2DSvgOptions() {
    const brandUpper = String(activeKitCtx?.kit?.brand || 'MECHA').toUpperCase();
    return {
      kitId: activeKitCtx?.id,
      decalMode: state.decalMode,
      brandBadge: `${brandUpper} 2D BLUEPRINT`,
      stepDecalOverlays: activeKitCtx?.kit?.stepDecalOverlays,
      stepDecalNotes: activeKitCtx?.kit?.stepDecalNotes,
      internalDecalTraps: activeKitCtx?.kit?.internalDecalTraps,
      showFooterPills: false
    };
  }

  function refreshAllHydrated2DSheetsForDecalMode() {
    if (!state.pdf2dBuilt || !elPdf2dStack || !activeKitCtx) return;
    const svgOpts = get2DSvgOptions();
    elPdf2dStack.querySelectorAll('.pdf-sheet[data-step-id][data-rendered="1"]').forEach((sheetEl) => {
      const stepId = sheetEl.dataset.stepId;
      const stObj = activeKitCtx.stepById.get(stepId);
      if (!stObj) return;
      const diagBox = sheetEl.querySelector('.diagram-2d-box');
      if (diagBox) {
        diagBox.innerHTML = render2DAssemblyDiagramSVG(stObj, activeKitCtx.runners, svgOpts);
      }
      const bannerSlot = sheetEl.querySelector('.step2d-decal-slot');
      if (bannerSlot) {
        bannerSlot.innerHTML = renderStep2DDecalBannerHTML(stObj, state.decalMode, activeKitCtx.kit);
      }
    });
    const zoomDlg = document.getElementById('svg2DZoomModal');
    if (zoomDlg && zoomDlg.open && state.active2DZoomStepId) {
      const stObj = activeKitCtx.stepById.get(state.active2DZoomStepId);
      if (stObj) {
        document.getElementById('svg2DZoomBody').innerHTML = `
          <div class="svg-paper-frame" style="cursor:default">${render2DAssemblyDiagramSVG(stObj, activeKitCtx.runners, svgOpts)}</div>
          <div style="margin-top:12px">${renderMicroStepsStripHTML(stObj, activeKitCtx.runners, { kitId: activeKitCtx.id })}</div>
        `;
      }
    }
  }

  function setDecalMode(nextMode, opts = {}) {
    const mode = ['step', 'none', 'batch_end'].includes(nextMode) ? nextMode : 'step';
    state.decalMode = mode;
    sync3DDecalEngine(performance.now() * 0.0042);
    refreshAllHydrated2DSheetsForDecalMode();
    syncWorkshopSwitchesUI();
    if (!opts.silentExplain) {
      renderWorkshopExplainBar(`decal_${mode}`, { skipViewportSync: true });
    }
    syncViewportAndRepaint();
    if (!opts.skipPersist) persistLocalState();
  }

  function setCinemaRunnerCuts(nextVal, opts = {}) {
    state.cinemaShowRunnerCuts = Boolean(nextVal);
    syncWorkshopSwitchesUI();
    if (!opts.silentExplain) {
      renderWorkshopExplainBar(state.cinemaShowRunnerCuts ? 'runner_cuts_on' : 'runner_cuts_off', { skipViewportSync: true });
    }
    if (state.activeTab === 'studio') {
      syncViewportAndRepaint();
    }
    if (!opts.skipPersist) persistLocalState();
  }

  function setDecalZoneDone(zoneId, isDone) {
    if (!activeKitCtx?.validDecalZoneSet.has(zoneId)) return;
    if (isDone) state.decalZonesDone.add(zoneId);
    else state.decalZonesDone.delete(zoneId);

    const totalZones = Math.max(1, activeKitCtx.decalZones.length);
    const escapedZoneId = escapeAttrVal(zoneId);
    document.querySelectorAll(`[data-decal-zone-check="${escapedZoneId}"]`).forEach((chk) => {
      chk.checked = Boolean(isDone);
    });
    document.querySelectorAll(`[data-decal-zone-card="${escapedZoneId}"]`).forEach((card) => {
      card.classList.toggle('is-done', Boolean(isDone));
    });
    const doneCount = state.decalZonesDone.size;
    document.querySelectorAll('[data-decal-progress]').forEach((el) => {
      el.textContent = `${doneCount}/${totalZones}`;
    });
    document.querySelectorAll('[data-decal-done-count]').forEach((el) => {
      el.textContent = `${doneCount}/${totalZones}`;
    });
    const fill2d = document.getElementById('decalMasterProgressFill');
    if (fill2d) {
      fill2d.style.width = `${Math.round((doneCount / totalZones) * 100)}%`;
    }
    if (state.activeTab === 'studio' && state.stageMode === 'decal_pass') {
      render3DDecalPassHudUI();
    }
    persistLocalState();
  }

  // --------------------------------------------------------------------------
  // COLLAPSIBLE GROUPED STEPS DRAWER (ZERO TRUNCATION, EXACT N SECTIONS)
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
    const allParts = Array.isArray(stepObj.parts) ? stepObj.parts : [];
    return [{ num: 1, title: 'Ráp theo hướng dẫn', text: desc || 'Căn đúng chiều chốt khóa và ép khớp nhẹ tay.', parts: allParts }];
  }

  function renderStudioMicroListHTML(stepObj) {
    const rows = extractDetailedSteps(stepObj);
    return `<div class="studio-micro-list">${rows
      .map((r) => {
        const chips = (r.parts || [])
          .map((raw) => {
            const rr = Array.isArray(raw) ? raw[0] : (raw.runner || raw.r || '');
            const nn = Array.isArray(raw) ? raw[1] : (raw.part ?? raw.num ?? raw.p ?? '');
            const qq = Array.isArray(raw) ? raw[2] : (raw.qty ?? raw.q ?? 1);
            if (!rr) return '';
            return `<span class="part-pill" style="display:inline-flex;align-items:center;gap:4px">
              <span class="swatch-dot" style="background:${sanitizeHexColor(getRunnerHex(rr), '#CBD5E1')}"></span>${escapeHtml(rr)}${escapeHtml(circledNum(nn))}${qq > 1 ? ` <strong>×${escapeHtml(qq)}</strong>` : ''}
            </span>`;
          })
          .join('');
        return `<div class="studio-micro-row">
          <span class="studio-micro-num">${escapeHtml(r.num)}</span>
          <div class="studio-micro-body">
            <div class="studio-micro-title">${escapeHtml(r.title)}</div>
            ${r.text ? `<p class="studio-micro-text">${escapeHtml(r.text)}</p>` : ''}
            ${chips ? `<div class="studio-micro-chips">${chips}</div>` : ''}
          </div>
        </div>`;
      })
      .join('')}</div>`;
  }

  function renderTimelineSidebar() {
    if (!elTimelineList || !activeKitCtx) return;
    if (elStepsDrawerHeading) {
      elStepsDrawerHeading.textContent = `Lộ trình ${state.timeline.length} bước`;
    }

    // Group steps into exact kit.sections.length <details.drawer-section-group>
    // preserving exact timeline sequence order inside each section (smart vs orig)!
    const groupsMap = new Map();
    const activeItem = state.timeline[state.currentIndex];
    const activeSecId = activeItem ? activeItem.secId : null;

    state.timeline.forEach((item, idx) => {
      if (!groupsMap.has(item.secId)) {
        groupsMap.set(item.secId, {
          secId: item.secId,
          secCode: item.secCode || `MỤC ${item.secId}`,
          secName: item.secName || `Mục ${item.secId}`,
          items: []
        });
      }
      groupsMap.get(item.secId).items.push({ item, idx });
    });

    const frag = document.createDocumentFragment();
    for (const grp of groupsMap.values()) {
      const doneInGroup = grp.items.filter(({ item }) => state.completedSteps.has(item.id)).length;
      const details = document.createElement('details');
      details.className = 'drawer-section-group';
      details.dataset.secId = String(grp.secId);
      if (grp.secId === activeSecId) {
        details.open = true;
      }

      const summary = document.createElement('summary');
      summary.className = 'drawer-section-summary';
      summary.innerHTML = `
        <span class="drawer-sec-left">
          <span class="drawer-sec-code">M${escapeHtml(grp.secId)}</span>
          <span class="drawer-sec-name">${escapeHtml(grp.secName)}</span>
        </span>
        <span class="drawer-sec-count">${doneInGroup}/${grp.items.length}</span>
      `;
      details.appendChild(summary);

      const listWrap = document.createElement('div');
      listWrap.className = 'drawer-sec-steps';

      for (const { item, idx } of grp.items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isActive = idx === state.currentIndex;
        const isDone = state.completedSteps.has(item.id);
        const seqTag = `#${String(idx + 1).padStart(2, '0')}`;
        btn.className = `drawer-step-item timeline-item ${item.isCombineStep ? 'is-combine' : ''} ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`;
        btn.dataset.step = item.step;
        btn.dataset.stepId = item.step;
        btn.dataset.stepSelect = item.step;
        btn.innerHTML = `
          <span class="tl-code">${isDone ? '✓ ' : ''}${seqTag} • ${escapeHtml(item.step)}</span>
          <span class="drawer-step-title tl-title">${escapeHtml(item.title)}</span>
        `;
        btn.addEventListener('click', () => {
          if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
          selectStepIndex(idx, true);
        });
        listWrap.appendChild(btn);
      }
      details.appendChild(listWrap);
      frag.appendChild(details);
    }

    elTimelineList.innerHTML = '';
    elTimelineList.appendChild(frag);
  }

  function renderActiveStepDetails() {
    if (!activeKitCtx) return;
    const item = state.timeline[state.currentIndex];
    if (!item) return;

    const total = state.timeline.length;
    const seqNum = String(state.currentIndex + 1).padStart(2, '0');
    if (elDoneStepCheckbox) elDoneStepCheckbox.checked = state.completedSteps.has(item.id);

    if (elStepBadge) {
      elStepBadge.textContent = `SEQ ${seqNum} / ${total} • BƯỚC ${item.step}${item.qtyMult ? ` (${item.qtyMult})` : ''}`;
      elStepBadge.className = item.isCombineStep ? 'code-badge is-accent' : 'code-badge';
    }
    if (elStepTitle) elStepTitle.textContent = item.title;
    if (elStepDesc) elStepDesc.textContent = item.desc;
    if (elLrWarning) elLrWarning.hidden = !item.lr_warning;

    const wf = item.wfMeta;
    if (elStepRunnersBreakdown) {
      if (wf && Array.isArray(wf.runnersBreakdown) && wf.runnersBreakdown.length > 0) {
        elStepRunnersBreakdown.innerHTML = wf.runnersBreakdown
          .map((rb) => {
            const statusBadge = rb.isRetire
              ? '<span class="runner-status-pill is-retire">Cắt hết → Vứt vỏ</span>'
              : rb.status === 'keep'
                ? '<span class="runner-status-pill is-keep">Đang cầm sẵn</span>'
                : rb.status === 'desk'
                  ? '<span class="runner-status-pill">Sẵn trên bàn</span>'
                  : '<span class="runner-status-pill is-pick">Lấy mới</span>';
            return `<div class="step-runner-row">
              <div class="step-runner-top">
                <span class="step-runner-id">
                  <span class="swatch-dot" style="background:${sanitizeHexColor(getRunnerHex(rb.runner), '#CBD5E1')}"></span>
                  <span class="runner-code-tag">${escapeHtml(rb.runner)}</span>
                  <span class="runner-name-sub">${escapeHtml(rb.runnerName)}</span>
                </span>
                ${statusBadge}
              </div>
              <div class="step-runner-parts">
                ${(rb.parts || []).map((x) => `<button type="button" class="part-pill" data-ping-part="${escapeHtml(rb.runner)}:${escapeHtml(x.num)}" title="Bấm để nhấp nháy mảnh ${escapeHtml(rb.runner)}(${escapeHtml(x.num)}) trên sân khấu 3D">${escapeHtml(rb.runner)}(${escapeHtml(x.num)}) <strong>×${escapeHtml(x.qty)}</strong></button>`).join('')}
              </div>
            </div>`;
          })
          .join('');
      } else if (item.parts && item.parts.length > 0) {
        const byRunner = new Map();
        for (const [r, num, qty] of item.parts) {
          if (!byRunner.has(r)) byRunner.set(r, []);
          byRunner.get(r).push({ num, qty });
        }
        elStepRunnersBreakdown.innerHTML = [...byRunner.entries()]
          .map(([r, pList]) => {
            const rm = (hasOwn(activeKitCtx.runners, r) && activeKitCtx.runners[r]) || { color: '#CBD5E1', name: '' };
            return `<div class="step-runner-row">
              <div class="step-runner-top">
                <span class="step-runner-id">
                  <span class="swatch-dot" style="background:${sanitizeHexColor(rm.color, '#CBD5E1')}"></span>
                  <span class="runner-code-tag">${escapeHtml(r)}</span>
                  <span class="runner-name-sub">${escapeHtml(rm.name)}</span>
                </span>
              </div>
              <div class="step-runner-parts">
                ${pList.map((x) => `<button type="button" class="part-pill" data-ping-part="${escapeHtml(r)}:${escapeHtml(x.num)}">${escapeHtml(r)}(${escapeHtml(x.num)}) <strong>×${escapeHtml(x.qty)}</strong></button>`).join('')}
              </div>
            </div>`;
          })
          .join('');
      } else {
        elStepRunnersBreakdown.innerHTML = `<div class="combine-note"><strong>Bước Hợp Thể Cụm Đã Lắp</strong> — Không cắt thêm mảnh mới. Dùng các cụm vừa hoàn thiện ráp lại theo hoạt ảnh 3D.</div>`;
      }

      elStepRunnersBreakdown.querySelectorAll('[data-ping-part]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.pingPartKey = btn.dataset.pingPart;
          state.pingUntil = performance.now() + 1400;
          showToast(`Đang nhấp nháy mảnh ${btn.dataset.pingPart.replace(':', '(')}) trên sân khấu 3D`);
        });
      });
    }

    if (elStudioMicroBox) {
      elStudioMicroBox.innerHTML = renderStudioMicroListHTML(item);
    }

    const btnCompNext = document.getElementById('btnNextStep');
    const lblCompNext = document.getElementById('btnNextStepLabel');
    if (btnCompNext && lblCompNext) {
      const isLast = state.currentIndex >= state.timeline.length - 1;
      const isDone = state.completedSteps.has(item.id);
      btnCompNext.classList.toggle('is-completed-last', isLast && isDone);
      lblCompNext.textContent = isLast
        ? (isDone ? `Đã hoàn tất bước cuối ${item.step}` : `Hoàn tất bước cuối ${item.step}`)
        : (isDone ? `Đã lắp ${item.step} • Tiếp tục` : 'Đã lắp & Tiếp tục');
    }

    updateProgressReadout();
    updateTimelineBarUI();
    updateFullKitReturnBannerUI();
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
        elPhaseHint.textContent = `✂ Tách mảnh từ vỉ 3D [${runnersList}] tại vòng kìm cắt…`;
      } else if (pct >= 98) {
        elPhaseHint.textContent = `✓ Hoàn tất Bước ${item.step}. Kéo xoay 360° soi chi tiết hoặc bấm Tiếp.`;
      } else if (mSteps.length > 0) {
        const rel = Math.max(0, (state.progress - NIP_PHASE_END) / (1.0 - NIP_PHASE_END));
        const activeIdx = Math.min(mSteps.length - 1, Math.floor(rel * mSteps.length));
        const ms = mSteps[activeIdx];
        elPhaseHint.textContent = `⚙ Đang lắp ${CIRCLED_NUM_MINI[activeIdx + 1] || ''} ${ms.label || ms.desc || ms.title || ''}`;
      } else {
        elPhaseHint.textContent = '⚙ Đang trượt các cụm bộ phận vào khớp 3D…';
      }
      syncFloatingPhaseBadge(elPhaseHint, {
        playing: isCurrentlyPlaying(),
        stageMode: state.stageMode,
        cinemaMode: state.cinemaMode,
        pct
      });
    }
  }

  function selectStepIndex(newIdx, resetAnim = true, opts = {}) {
    if (!activeKitCtx || state.timeline.length === 0) return;
    const clamped = Math.max(0, Math.min(state.timeline.length - 1, newIdx));
    state.currentIndex = clamped;
    if (resetAnim) {
      state.stageMode = 'assemble';
      state.stageViewMode = 'assemble';
      if (opts.autoPlay === true) {
        state.progress = 0.0;
        state.playing = true;
      } else if (opts.preserveProgress !== true) {
        state.progress = 1.0;
        state.playing = false;
      }
      sync3DDecalEngine();
    }
    focusCameraForCurrentStep(Boolean(opts.immediateCam));
    prepare3DForActiveItem();
    renderTimelineSidebar();
    renderActiveStepDetails();
    syncWorkshopSwitchesUI();
    if (resetAnim && !opts.silentExplain) {
      renderWorkshopExplainBar(state.isolateStep ? 'isolate_on' : 'stage_assemble', { skipViewportSync: true });
    }
    closeMobileDrawers();
    syncViewportAndRepaint();
    if (!opts.skipPersist) persistLocalState();
  }

  // --------------------------------------------------------------------------
  // TAB 2: CLEAN SÁCH 2D + #origRefModal COMPARISON MODAL (R6-F11)
  // --------------------------------------------------------------------------
  const elPdf2dOutline = document.getElementById('pdf2dOutlineList');
  const elPdf2dOutlineHeading = document.getElementById('pdf2dOutlineHeading');
  const elPdf2dStack = document.getElementById('pdf2dPagesStack');
  const elPdf2dViewport = document.getElementById('pdf2dScrollViewport');
  const elPdf2dIndicator = document.getElementById('pdf2dPageIndicator');
  const elPdf2dPhaseJump = document.getElementById('pdf2dPhaseJump');
  const elBtnToolbarOrigRef = document.getElementById('btnToolbarOrigRef');

  let pdf2dLazyObserver = null;
  let pdf2dSpyObserver = null;
  let pdf2dListenersBound = false;

  function disconnect2DObservers() {
    if (pdf2dLazyObserver) {
      pdf2dLazyObserver.disconnect();
      pdf2dLazyObserver = null;
    }
    if (pdf2dSpyObserver) {
      pdf2dSpyObserver.disconnect();
      pdf2dSpyObserver = null;
    }
  }

  function renderStep2DSheetInnerHTML(wfStep) {
    if (!activeKitCtx) return '';
    const stObj = activeKitCtx.stepById.get(wfStep.step);
    if (!stObj) return '';
    const total = activeKitCtx.wfSteps.length;
    const seqLabel = `SEQ ${String(wfStep.seq).padStart(2, '0')} / ${total}`;
    const stepDone = state.completedSteps.has(stObj.step);
    const isZeroPartCombine =
      wfStep.totalPcs === 0 || !Array.isArray(wfStep.runnersBreakdown) || wfStep.runnersBreakdown.length === 0;
    const svg2d = render2DAssemblyDiagramSVG(stObj, activeKitCtx.runners, get2DSvgOptions());
    const decalBannerHTML = renderStep2DDecalBannerHTML(stObj, state.decalMode, activeKitCtx.kit);
    const partTrayHTML = renderStep2DPartTrayHTML(wfStep, stObj, activeKitCtx.runners, state.checked2DParts);
    const detailRows = extractDetailedSteps(stObj);

    const extraPagesAttr = Array.isArray(stObj.extraPageKeys) && stObj.extraPageKeys.length > 0
      ? ` data-orig-extra-pages="${escapeHtml(stObj.extraPageKeys.join(','))}"`
      : '';
    const origRefBtnHTML = activeKitCtx.hasManualScans && stObj.pageKey
      ? `<button type="button" class="paper-btn-outline" data-open-orig-ref="${escapeHtml(stObj.pageKey)}" data-orig-step="${escapeHtml(stObj.step)}"${extraPagesAttr} title="Mở trang sách scan gốc đối chiếu cho Bước ${escapeHtml(stObj.step)}">
          ${ic('scan')}<span>Xem ảnh gốc đối chiếu</span>
        </button>`
      : '';

    // Clean micro-steps prose ONLY (ZERO duplicate .paper-guide-parts pills!)
    const detailedListHTML = `<div class="paper-guide-list">${detailRows
      .map(
        (r) => `<div class="paper-guide-item">
          <span class="paper-guide-num">${escapeHtml(r.num)}</span>
          <div class="paper-guide-content">
            <div class="paper-guide-title">${escapeHtml(r.title)}</div>
            ${r.text ? `<p class="paper-guide-desc">${escapeHtml(r.text)}</p>` : ''}
          </div>
        </div>`
      )
      .join('')}</div>`;

    return `
      <div class="station-step-block" data-step-block="${escapeHtml(stObj.step)}">
        <header class="station-step-hdr">
          <div class="station-step-title-wrap">
            <span class="step2d-seq-pill">${escapeHtml(seqLabel)}</span>
            <span class="step2d-code-pill">BƯỚC ${escapeHtml(stObj.step)}${stObj.qtyMult ? ` (${escapeHtml(stObj.qtyMult)})` : ''}</span>
            <h3 class="station-step-title">${escapeHtml(stObj.title)}</h3>
          </div>
          <div class="station-step-actions">
            <label class="paper-check">
              <input type="checkbox" data-book-step-done="${escapeHtml(stObj.step)}" ${stepDone ? 'checked' : ''}>
              <span>Đã lắp</span>
            </label>
            ${origRefBtnHTML}
          </div>
        </header>

        <div class="step2d-decal-slot">${decalBannerHTML}</div>
        ${stObj.lr_warning ? `<div class="paper-lr-alert">${ic('alert')}<span>Chú ý phân biệt đúng bên Trái (L) / Phải (R) trước khi ép khớp!</span></div>` : ''}

        <div class="svg-paper-frame diagram-2d-box" data-zoom-step-2d="${escapeHtml(stObj.step)}" title="Bấm để phóng to bản vẽ kỹ thuật 2D">${svg2d}</div>

        ${partTrayHTML}

        ${detailedListHTML}

        <footer class="sheet-footer">
          <span>Mục ${escapeHtml(wfStep.secId)}: ${escapeHtml(wfStep.secTitle)} • ${isZeroPartCombine ? 'Bước Hợp Thể' : `${escapeHtml(wfStep.totalPcs)} mảnh từ ${escapeHtml(wfStep.runnersBreakdown.length)} vỉ`}</span>
          <span>${escapeHtml(seqLabel)} • ${escapeHtml(activeKitCtx.kit.code || activeKitCtx.id)}</span>
        </footer>
      </div>
    `;
  }

  function renderMasterDecalPanelInnerHTML() {
    if (!activeKitCtx) return '';
    const zones = activeKitCtx.decalZones;
    const totalZones = Math.max(1, zones.length);
    const doneCount = state.decalZonesDone.size;
    const pct = Math.round((doneCount / totalZones) * 100);
    const chapterNum = activeKitCtx.wfSteps.length + 1;
    const kitName = activeKitCtx.kit.shortName || activeKitCtx.kit.kitName || activeKitCtx.id;

    const cardsHTML = zones
      .map((zone) => {
        const done = state.decalZonesDone.has(zone.id);
        const decalNums = Array.isArray(zone.decalNumbers)
          ? zone.decalNumbers.join(', ')
          : String(zone.decalNumbers || '');
        const stepRefs = Array.isArray(zone.stepRefs)
          ? zone.stepRefs.join(', ')
          : String(zone.stepRefs || '');
        const svgBlueprint = renderMasterDecalBlueprintSVG(zone.id, activeKitCtx.runners, {
          kitId: activeKitCtx.id,
          zones,
          kitCode: activeKitCtx.kit.code,
          kitName: activeKitCtx.kit.kitName || activeKitCtx.kit.name
        });
        const scanBtn = activeKitCtx.hasManualScans && zone.sheetRef
          ? `<button type="button" class="paper-btn-outline" data-open-orig-ref="${escapeHtml(zone.sheetRef)}">${ic('zoom')}<span>Xem tờ Decal gốc</span></button>`
          : '';
        return `
          <article class="decal-zone-card ${done ? 'is-done' : ''}" data-decal-zone-card="${escapeHtml(zone.id)}">
            <div class="decal-zone-top">
              <div class="decal-zone-title-group">
                <span class="decal-zone-code">${escapeHtml(zone.id)}</span>
                <strong class="decal-zone-name">${escapeHtml(zone.title)}</strong>
              </div>
              <label class="paper-check">
                <input type="checkbox" data-decal-zone-check="${escapeHtml(zone.id)}" ${done ? 'checked' : ''}>
                <span>Đã dán ${escapeHtml(zone.id)}</span>
              </label>
            </div>
            <div class="decal-zone-meta">
              ${decalNums ? `<span><strong>Mã tem:</strong> ${escapeHtml(decalNums)}</span><span>•</span>` : ''}
              <span><strong>Bước liên quan:</strong> ${escapeHtml(stepRefs || zone.step || '')}</span>
            </div>
            <p class="decal-zone-tip"><strong>Ghi chú thao tác:</strong> ${escapeHtml(zone.teardownTip || zone.tip || '')}</p>
            <div class="svg-paper-frame" style="cursor:default">${svgBlueprint}</div>
            <div class="decal-zone-actions">
              ${scanBtn}
              <button type="button" class="paper-btn paper-btn-accent" data-jump-3d-zone="${escapeHtml(zone.id)}">
                ${ic('cube')}<span>Soi vị trí 3D (${escapeHtml(zone.id)})</span>
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    const decalSheetRef =
      zones.find((z) => typeof z?.sheetRef === 'string' && z.sheetRef.trim())?.sheetRef ||
      activeKitCtx.manualPages[0]?.key ||
      '';
    const headerScanBtn = activeKitCtx.hasManualScans && decalSheetRef
      ? `<button type="button" class="paper-btn" data-open-orig-ref="${escapeHtml(decalSheetRef)}">${ic('zoom')}<span>Tờ Decal gốc</span></button>`
      : '';

    return `
      <header class="decal-master-hdr">
        <div style="min-width:0;flex:1 1 280px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">
            <span class="step2d-seq-pill">CHƯƠNG #${chapterNum}</span>
            <span class="step2d-code-pill">PHỤ LỤC DÁN DECAL 1 LƯỢT (${zones.length} TRẠM)</span>
          </div>
          <h2 class="decal-master-title">Sơ Đồ Tổng Thể Dán Decal — ${escapeHtml(kitName)}</h2>
          <p class="decal-master-desc">
            Tổng hợp ${zones.length} vùng dán decal (${escapeHtml(zones[0]?.id || 'DZ-01')} → ${escapeHtml(zones[zones.length - 1]?.id || 'DZ-01')}) để tách cụm lớn sau khi lắp thô xong, căn chỉnh đồng loạt và phủ Topcoat bảo vệ.
          </p>
        </div>
        <div class="decal-master-kpis">
          <span class="step2d-seq-pill decal-progress-pill">Tiến độ: <strong id="decalMasterProgressCount" data-decal-progress>${doneCount}/${zones.length}</strong></span>
          ${headerScanBtn}
        </div>
      </header>
      <div class="decal-progress-track" aria-hidden="true">
        <div id="decalMasterProgressFill" class="decal-progress-fill" style="width:${pct}%"></div>
      </div>
      <div class="decal-zones-grid">${cardsHTML}</div>
    `;
  }

  function hydrate2DSheet(sheetEl) {
    if (!state.pdf2dBuilt || !sheetEl || sheetEl.dataset.rendered === '1' || !activeKitCtx) return;
    const stepId = sheetEl.dataset.stepId;
    const wfStep = activeKitCtx.wfById.get(stepId);
    if (!wfStep) return;
    sheetEl.classList.remove('pdf-sheet-skeleton');
    sheetEl.innerHTML = renderStep2DSheetInnerHTML(wfStep);
    sheetEl.dataset.rendered = '1';
  }

  function renderAll2DPagesImmediately() {
    if (!state.pdf2dBuilt || !elPdf2dStack || !activeKitCtx) return;
    elPdf2dStack.querySelectorAll('.pdf-sheet[data-step-id]').forEach(hydrate2DSheet);
  }
  window.addEventListener('beforeprint', renderAll2DPagesImmediately);

  function bind2DDelegatedListenersOnce() {
    if (pdf2dListenersBound) return;
    pdf2dListenersBound = true;

    elPdf2dStack?.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-book-step-done]')) {
        setStepCompleted(t.dataset.bookStepDone, t.checked);
      } else if (t.matches('[data-decal-zone-check]')) {
        setDecalZoneDone(t.dataset.decalZoneCheck, t.checked);
      } else if (t.matches('[data-part-check]')) {
        const key = t.getAttribute('data-part-check');
        if (key) {
          if (t.checked) state.checked2DParts.add(key);
          else state.checked2DParts.delete(key);
          t.closest('.part-tray-item')?.classList.toggle('is-checked', t.checked);
          persistLocalState();
        }
      }
    });

    elPdf2dStack?.addEventListener('click', (e) => {
      const tocJump = e.target.closest('[data-toc2d-jump]');
      if (tocJump) {
        scrollTo2DPDFElement(tocJump.dataset.toc2dJump);
        return;
      }
      const jumpZone = e.target.closest('[data-jump-3d-zone]');
      if (jumpZone) {
        enter3DDecalPassFromZone(jumpZone.getAttribute('data-jump-3d-zone'));
        return;
      }
      const origRef = e.target.closest('[data-open-orig-ref]');
      if (origRef) {
        openOrigRefModal(origRef.getAttribute('data-open-orig-ref'), origRef.getAttribute('data-orig-step'));
        return;
      }
      const zoom2d = e.target.closest('[data-zoom-step-2d]');
      if (zoom2d && activeKitCtx) {
        const stObj = activeKitCtx.stepById.get(zoom2d.getAttribute('data-zoom-step-2d'));
        if (stObj) open2DZoomModal(stObj);
      }
    });

    elPdf2dOutline?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-toc2d-target]');
      if (!btn) return;
      closeMobileDrawers();
      scrollTo2DPDFElement(btn.dataset.toc2dTarget);
    });
  }

  function buildContinuous2DPDF(forceRebuild = false) {
    if (!activeKitCtx || !elPdf2dStack || !elPdf2dOutline) return;
    if (state.pdf2dBuilt && !forceRebuild) return;
    disconnect2DObservers();
    bind2DDelegatedListenersOnce();
    state.pdf2dBuilt = true;

    const kit = activeKitCtx.kit;
    const wfSteps = activeKitCtx.wfSteps;
    const totalSteps = wfSteps.length;
    const totalRunners = Object.keys(activeKitCtx.runners).length;
    const totalZones = activeKitCtx.decalZones.length;
    const chapterNum = totalSteps + 1;
    const stats = activeKitCtx.stepWorkflow.stats || {};
    const totalPieces = Number(stats.totalPieces ?? kit.metrics?.totalPieces ?? 0);

    if (elPdf2dOutlineHeading) {
      elPdf2dOutlineHeading.textContent = `Sách 2D — ${totalSteps} Bước`;
    }
    if (elBtnToolbarOrigRef) {
      elBtnToolbarOrigRef.hidden = !activeKitCtx.hasManualScans;
      elBtnToolbarOrigRef.setAttribute('data-open-orig-ref', activeKitCtx.manualPages[0]?.key || '');
    }

    if (elPdf2dPhaseJump) {
      const eraOpts = (activeKitCtx.stepWorkflow.eras || []).map(
        (era) => `<option value="era-${escapeHtml(era.era)}">${escapeHtml(era.title)}</option>`
      );
      elPdf2dPhaseJump.innerHTML = [
        `<option value="cover">Bìa • Tổng quan (${totalSteps} bước)</option>`,
        ...eraOpts,
        `<option value="master-decal">Chương #${chapterNum} • Phụ Lục Decal (${totalZones} trạm)</option>`
      ].join('');
    }

    let outlineHTML = renderPdf2DTocItemHTML({
      targetId: 'pdf2d-cover',
      codeText: 'BÌA',
      labelText: `Hướng Dẫn ${totalSteps} Bước`,
      badgeText: `${totalSteps} bước`,
      fullTitle: `BÌA — ${getKitDisplayName(kit)} (${totalSteps} bước)`
    });

    let lastSecId = null;
    for (const ws of wfSteps) {
      if (ws.secId !== lastSecId) {
        lastSecId = ws.secId;
        outlineHTML += `<div class="pdf-toc-group" title="Mục ${escapeHtml(ws.secId)} • ${escapeHtml(ws.secTitle)}">Mục ${escapeHtml(ws.secId)} • ${escapeHtml(ws.secTitle)}</div>`;
      }
      const done = state.completedSteps.has(ws.step);
      const seqStr = `#${String(ws.seq).padStart(2, '0')}`;
      outlineHTML += renderPdf2DTocItemHTML({
        targetId: `pdf2d-step-${ws.step}`,
        codeText: done ? '✓' : seqStr,
        labelText: `${ws.step} • ${ws.title}`,
        badgeText: ws.totalPcs || 'Ghép',
        fullTitle: `${seqStr} • Bước ${ws.step} — ${ws.title}`,
        isDone: done
      });
    }

    outlineHTML += `<div class="pdf-toc-group" title="Phụ Lục Sau Lắp Thô">Phụ Lục Sau Lắp Thô</div>` +
      renderPdf2DTocItemHTML({
        targetId: 'decalMasterPanel',
        codeText: `#${chapterNum}`,
        labelText: `Phụ Lục Dán Decal 1 Lượt (${totalZones} trạm)`,
        badgeText: `${state.decalZonesDone.size}/${totalZones}`,
        fullTitle: `#${chapterNum} • Phụ Lục Dán Decal 1 Lượt (${totalZones} trạm)`,
        chapter: String(chapterNum),
        isDecalDoneCounter: true
      });
    elPdf2dOutline.innerHTML = outlineHTML;

    const frag = document.createDocumentFragment();

    const coverEl = document.createElement('article');
    coverEl.id = 'pdf2d-cover';
    coverEl.className = 'pdf-sheet';
    coverEl.dataset.indicatorLabel = `Trang Bìa • ${kit.code || kit.id} (${totalSteps} bước)`;

    const coverUrl = getSafeManualUrl(activeKitCtx.manualUrlMap, 'cover');
    const coverVisualHTML = coverUrl
      ? `<img src="${escapeHtml(coverUrl)}" alt="Bìa màu ${escapeHtml(getKitDisplayName(kit))}">`
      : renderKitBlueprintPreviewSVG({
          id: kit.id,
          code: kit.code,
          brand: kit.brand,
          origin: kit.origin,
          scale: kit.scale,
          grade: kit.grade,
          name: kit.kitName || kit.name,
          accentColor: kit.accentColor
        });

    const firstStepId = wfSteps[0]?.step || activeKitCtx.firstStepId;
    coverEl.innerHTML = `
      <div class="cover-grid">
        <div>
          <h2 class="cover-title">${escapeHtml(kit.kitName || kit.name)}<br>Sách ${totalSteps} Bước Tối Ưu Vỉ</h2>
          <p class="cover-lead">
            Đồng bộ 1-1 với Xưởng 3D (${escapeHtml(kit.brand || '')} ${escapeHtml(kit.scale || '')}), gom khay mã mảnh duy nhất cho từng bước, 3 chế độ Decal và Chương #${chapterNum} gồm ${totalZones} trạm dán decal 1 lượt.
          </p>
          <div class="cover-metrics-strip">
            <div class="cover-metric-cell">
              <span class="cover-metric-label">Giữ thẳng vỉ từ bước trước</span>
              <span class="cover-metric-val is-ok">${escapeHtml(stats.directKeepHits ?? 0)} lần (0s tìm)</span>
            </div>
            <div class="cover-metric-cell">
              <span class="cover-metric-label">Lượt rút hộp / tổng lượt dùng</span>
              <span class="cover-metric-val is-accent">${escapeHtml(stats.optBoxFetches ?? totalRunners)} / ${escapeHtml(stats.totalRunnerUses ?? totalRunners)} (-${escapeHtml(stats.reductionVsNaivePct ?? 0)}%)</span>
            </div>
            <div class="cover-metric-cell">
              <span class="cover-metric-label">Đồng bộ với Xưởng 3D</span>
              <span class="cover-metric-val">${totalSteps} Bước + Decal #${chapterNum}</span>
            </div>
            <div class="cover-metric-cell">
              <span class="cover-metric-label">Tổng chi tiết thực tế</span>
              <span class="cover-metric-val">${escapeHtml(totalPieces.toLocaleString('vi-VN'))} Mảnh / ${totalRunners} Vỉ</span>
            </div>
          </div>
          <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="paper-btn paper-btn-accent" data-toc2d-jump="pdf2d-step-${escapeHtml(firstStepId)}">
              ${ic('book')}<span>Bắt đầu ngay Bước #01 (${escapeHtml(firstStepId)})</span>
            </button>
            <button type="button" class="paper-btn-outline" data-toc2d-jump="decalMasterPanel">
              <span>Phụ Lục #${chapterNum}: Dán Decal 1 Lượt</span>
            </button>
          </div>
        </div>
        <div class="cover-photo">${coverVisualHTML}</div>
      </div>
      <footer class="sheet-footer">
        <span>Cuộn xuống để đi lần lượt từ Bước #01 → #${totalSteps} → Phụ lục #${chapterNum}</span>
        <span>Trang Bìa / ${totalSteps} Bước</span>
      </footer>
    `;
    frag.appendChild(coverEl);

    let lastEra = 0;
    for (const ws of wfSteps) {
      if (ws.era !== lastEra) {
        lastEra = ws.era;
        const eraObj = (activeKitCtx.stepWorkflow.eras || []).find((e) => e.era === lastEra);
        const divEl = document.createElement('section');
        divEl.id = `pdf2d-era-${lastEra}`;
        divEl.className = 'pdf-phase-divider';
        divEl.dataset.indicatorLabel = eraObj ? eraObj.title : `Giai Đoạn ${lastEra}`;
        divEl.innerHTML = `<h3>${escapeHtml(eraObj ? eraObj.title : `Giai Đoạn ${lastEra}`)}</h3><p>Các bước liên tiếp ưu tiên giữ chung vỉ nhựa trên tay — khay chi tiết gom gọn mã mảnh và ghi chú cất vỉ sau mỗi bước.</p>`;
        frag.appendChild(divEl);
      }

      const sheet = document.createElement('article');
      sheet.id = `pdf2d-step-${ws.step}`;
      sheet.className = 'pdf-sheet pdf-sheet-skeleton';
      sheet.dataset.stepId = ws.step;
      sheet.dataset.indicatorLabel = `SEQ ${String(ws.seq).padStart(2, '0')} / ${totalSteps} • Bước ${ws.step}`;
      sheet.innerHTML = `<div>Đang mở Bước #${String(ws.seq).padStart(2, '0')} (${escapeHtml(ws.step)}): ${escapeHtml(ws.title)}...</div>`;
      frag.appendChild(sheet);
    }

    const decalMasterEl = document.createElement('section');
    decalMasterEl.id = 'decalMasterPanel';
    decalMasterEl.className = 'pdf-sheet decal-master-panel';
    decalMasterEl.dataset.chapter = String(chapterNum);
    decalMasterEl.dataset.indicatorLabel = `#${chapterNum} • Phụ Lục Dán Decal 1 Lượt`;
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
            pdf2dLazyObserver?.unobserve(entry.target);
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
            if (lbl && elPdf2dIndicator) elPdf2dIndicator.textContent = lbl;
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
  }

  function enter3DDecalPassFromZone(zoneId) {
    if (!activeKitCtx) return;
    const validZone = activeKitCtx.validDecalZoneSet.has(zoneId) ? zoneId : activeKitCtx.firstDecalZoneId;
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    state.stageMode = 'decal_pass';
    state.stageViewMode = 'decal_pass';
    state.activeDecalZone = validZone;
    setDecalMode('batch_end', { silentExplain: true, skipPersist: true });
    switchMainTab('studio', { preserveDecalZoneCam: true });
    focusCameraOnDecalZone(validZone, true);
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar('stage_decal_pass', { skipViewportSync: true });
    syncViewportAndRepaint();
    persistLocalState();
  }

  function syncCheckboxStateAcross2DPDF() {
    if (!state.pdf2dBuilt || !elPdf2dStack || !activeKitCtx) return;
    elPdf2dStack.querySelectorAll('[data-book-step-done]').forEach((chk) => {
      chk.checked = state.completedSteps.has(chk.dataset.bookStepDone);
    });
    if (elPdf2dOutline) {
      elPdf2dOutline.querySelectorAll('[data-toc2d-target^="pdf2d-step-"]').forEach((btn) => {
        const sid = btn.dataset.toc2dTarget.replace('pdf2d-step-', '');
        const ws = activeKitCtx.wfById.get(sid);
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
    if (target.dataset.stepId && activeKitCtx) {
      const wfSteps = activeKitCtx.wfSteps;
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

  // Original Scan Comparison Modal (#origRefModal)
  const elOrigRefModal = document.getElementById('origRefModal');
  const elOrigRefTitle = document.getElementById('origRefTitle');
  const elOrigRefSelect = document.getElementById('origRefPageSelect');
  const elOrigRefPrev = document.getElementById('btnOrigRefPrev');
  const elOrigRefNext = document.getElementById('btnOrigRefNext');
  const elOrigRefZoom = document.getElementById('origRefZoomRange');
  const elOrigRefZoomVal = document.getElementById('origRefZoomVal');
  const elOrigRefImg = document.getElementById('origRefImg');
  const elOrigRefEmpty = document.getElementById('origRefEmptyMsg');
  const ORIG_REF_DEFAULT_EMPTY_TEXT =
    elOrigRefEmpty?.textContent?.trim() ||
    'Bộ kit này sử dụng bản vẽ kỹ thuật 2D & mô hình 3D trực tiếp, chưa có ảnh scan sách giấy.';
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

  function applyOrigRefZoom(rawPct) {
    const pct = Math.max(75, Math.min(250, Number(rawPct) || 100));
    if (elOrigRefZoom) elOrigRefZoom.value = String(pct);
    if (elOrigRefZoomVal) elOrigRefZoomVal.textContent = `${pct}%`;
    document.documentElement.style.setProperty('--orig-ref-pct', `${pct}%`);
    if (elOrigRefImg) elOrigRefImg.style.width = `${pct}%`;
  }

  function renderOrigRefPageByIndex(idx) {
    if (!activeKitCtx || !activeKitCtx.hasManualScans) return;
    const pages = activeKitCtx.manualPages;
    if (!pages.length) return;
    activeOrigRefIdx = Math.max(0, Math.min(pages.length - 1, idx));
    const pg = pages[activeOrigRefIdx];
    const url = getSafeManualUrl(activeKitCtx.manualUrlMap, pg?.key);
    if (elOrigRefSelect) elOrigRefSelect.value = pg.key;
    if (elOrigRefTitle) {
      elOrigRefTitle.textContent = `Trang ${String(pg.num || activeOrigRefIdx + 1).padStart(2, '0')} / ${pages.length} — ${pg.title || pg.key}`;
    }
    if (elOrigRefEmpty) {
      elOrigRefEmpty.textContent = ORIG_REF_DEFAULT_EMPTY_TEXT;
      elOrigRefEmpty.hidden = Boolean(url);
    }
    if (elOrigRefZoom) elOrigRefZoom.disabled = !url;
    if (elOrigRefImg) {
      if (url) {
        elOrigRefImg.hidden = false;
        elOrigRefImg.alt = pg.title || `Trang ${pg.key}`;
        elOrigRefImg.src = url;
      } else {
        elOrigRefImg.hidden = true;
        elOrigRefImg.removeAttribute('src');
      }
    }
    if (elOrigRefPrev) elOrigRefPrev.disabled = activeOrigRefIdx <= 0;
    if (elOrigRefNext) elOrigRefNext.disabled = activeOrigRefIdx >= pages.length - 1;
    if (typeof syncOrigRefStepPagesActive === 'function') syncOrigRefStepPagesActive(pg?.key);
  }

  function openOrigRefModal(pageKey = null, stepId = null) {
    if (!elOrigRefModal || !activeKitCtx) return;
    const pages = activeKitCtx.manualPages;
    if (!activeKitCtx.hasManualScans || pages.length === 0) {
      if (elOrigRefTitle) elOrigRefTitle.textContent = `Ảnh gốc — ${getKitDisplayName(activeKitCtx.kit)}`;
      if (elOrigRefSelect) {
        elOrigRefSelect.innerHTML = '<option value="">Chưa có ảnh scan</option>';
        elOrigRefSelect.disabled = true;
      }
      if (elOrigRefPrev) elOrigRefPrev.disabled = true;
      if (elOrigRefNext) elOrigRefNext.disabled = true;
      applyOrigRefZoom(100);
      if (elOrigRefZoom) elOrigRefZoom.disabled = true;
      if (elOrigRefImg) {
        elOrigRefImg.hidden = true;
        elOrigRefImg.removeAttribute('src');
      }
      if (elOrigRefEmpty) {
        elOrigRefEmpty.textContent = ORIG_REF_DEFAULT_EMPTY_TEXT;
        elOrigRefEmpty.hidden = false;
      }
      if (typeof syncOrigRefStepPagesBar === 'function') syncOrigRefStepPagesBar(null, null);
      if (!elOrigRefModal.open) elOrigRefModal.showModal();
      return;
    }

    if (elOrigRefSelect) {
      elOrigRefSelect.disabled = false;
      elOrigRefSelect.innerHTML = pages
        .map(
          (pg, i) =>
            `<option value="${escapeHtml(pg.key)}">Trang ${String(pg.num || i + 1).padStart(2, '0')} — ${escapeHtml(pg.title || pg.key)}</option>`
        )
        .join('');
    }

    let resolvedKey = pageKey;
    if (!resolvedKey && stepId) {
      resolvedKey = activeKitCtx.stepById.get(stepId)?.pageKey || null;
    }
    let idx = resolvedKey ? pages.findIndex((p) => p.key === resolvedKey) : 0;
    if (idx < 0) idx = 0;

    applyOrigRefZoom(100);
    renderOrigRefPageByIndex(idx);
    if (typeof syncOrigRefStepPagesBar === 'function') {
      syncOrigRefStepPagesBar(stepId, pages[activeOrigRefIdx]?.key || resolvedKey);
    }
    if (!elOrigRefModal.open) elOrigRefModal.showModal();
  }

  function resolveStepOrigRefKeys(stepId, fallbackPageKey = null) {
    if (!activeKitCtx || !Array.isArray(activeKitCtx.manualPages)) return [];
    const stObj = stepId ? activeKitCtx.stepById.get(stepId) : null;
    const rawKeys = [];
    if (stObj?.pageKey) rawKeys.push(stObj.pageKey);
    else if (fallbackPageKey) rawKeys.push(fallbackPageKey);
    if (Array.isArray(stObj?.extraPageKeys)) {
      for (const ek of stObj.extraPageKeys) {
        if (typeof ek === 'string' && ek.trim()) rawKeys.push(ek.trim());
      }
    }
    const validSet = new Set(activeKitCtx.manualPages.map((p) => p.key));
    const unique = [];
    for (const k of rawKeys) {
      if (validSet.has(k) && !unique.includes(k)) unique.push(k);
    }
    return unique;
  }

  function syncOrigRefStepPagesActive(currentKey) {
    if (!elOrigRefModal || typeof elOrigRefModal.querySelector !== 'function') return;
    const bar = elOrigRefModal.querySelector('[data-orig-step-pages]');
    if (!bar || bar.hidden) return;
    bar.querySelectorAll('.orig-ref-page-chip').forEach((btn) => {
      const isMatch = btn.getAttribute('data-orig-ref-key') === currentKey;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });
  }

  function syncOrigRefStepPagesBar(stepId, activeKey) {
    if (!elOrigRefModal || typeof elOrigRefModal.querySelector !== 'function' || typeof document === 'undefined') return;
    let bar = elOrigRefModal.querySelector('[data-orig-step-pages]');
    const keys = stepId ? resolveStepOrigRefKeys(stepId, activeKey) : [];
    if (keys.length <= 1) {
      if (bar) {
        bar.hidden = true;
        bar.innerHTML = '';
        delete bar.dataset.stepId;
      }
      return;
    }
    if (!bar) {
      const toolbar = elOrigRefModal.querySelector('.orig-ref-toolbar');
      if (!toolbar || typeof toolbar.insertAdjacentElement !== 'function') return;
      bar = document.createElement('div');
      bar.className = 'orig-ref-step-pages';
      bar.setAttribute('data-orig-step-pages', '1');
      bar.setAttribute('role', 'tablist');
      bar.setAttribute('aria-label', 'Các trang sách gốc của bước này');
      bar.addEventListener('click', (e) => {
        const chip = e.target?.closest?.('.orig-ref-page-chip[data-orig-ref-key]');
        if (!chip || !activeKitCtx) return;
        const key = chip.getAttribute('data-orig-ref-key');
        const targetIdx = activeKitCtx.manualPages.findIndex((p) => p.key === key);
        if (targetIdx >= 0) renderOrigRefPageByIndex(targetIdx);
      });
      toolbar.insertAdjacentElement('afterend', bar);
    }
    const pages = activeKitCtx.manualPages;
    bar.dataset.stepId = String(stepId);
    bar.hidden = false;
    const chipsHTML = keys
      .map((key, i) => {
        const pIdx = pages.findIndex((p) => p.key === key);
        const pg = pIdx >= 0 ? pages[pIdx] : null;
        const numStr = String(pg?.num || pIdx + 1).padStart(2, '0');
        const isActive = key === activeKey;
        return `<button type="button" class="btn btn-sm orig-ref-page-chip${isActive ? ' is-active' : ''}" data-orig-ref-key="${escapeHtml(key)}" role="tab" aria-selected="${isActive ? 'true' : 'false'}" title="${escapeHtml(pg?.title || key)}">Trang ${numStr} (${i + 1}/${keys.length})</button>`;
      })
      .join('');
    bar.innerHTML = `<span class="orig-ref-step-pages-label">Bước ${escapeHtml(stepId)} trải dài ${keys.length} trang sách gốc:</span><div class="orig-ref-step-pages-chips">${chipsHTML}</div>`;
  }

  elOrigRefSelect?.addEventListener('change', (e) => {
    if (!activeKitCtx) return;
    const idx = activeKitCtx.manualPages.findIndex((p) => p.key === e.target.value);
    if (idx >= 0) renderOrigRefPageByIndex(idx);
  });
  elOrigRefPrev?.addEventListener('click', () => renderOrigRefPageByIndex(activeOrigRefIdx - 1));
  elOrigRefNext?.addEventListener('click', () => renderOrigRefPageByIndex(activeOrigRefIdx + 1));
  elOrigRefZoom?.addEventListener('input', (e) => applyOrigRefZoom(e.target.value));
  elOrigRefZoom?.addEventListener('change', (e) => applyOrigRefZoom(e.target.value));
  elBtnToolbarOrigRef?.addEventListener('click', () => {
    const curStep = getActiveBuildStepId();
    const curPageKey = activeKitCtx?.stepById.get(curStep)?.pageKey || null;
    openOrigRefModal(curPageKey, curStep);
  });

  function jumpTo3DStep(stepId) {
    switchMainTab('studio');
    const idx = state.timeline.findIndex((x) => x.id === stepId);
    if (idx >= 0) selectStepIndex(idx, true);
    else setRouteMode('smart', stepId);
  }

  // --------------------------------------------------------------------------
  // TAB 3: CLEAN KHO VỈ (SINGLE CHIP FILTER, ZERO A8 OVERLAY, MULTI-KIT SEARCH)
  // --------------------------------------------------------------------------
  const elRunnersTabTitle = document.getElementById('runnersTabTitle');
  const elRunnersTabLead = document.getElementById('runnersTabLead');
  const elRunnerCardsGrid = document.getElementById('runnerCardsGrid');
  const elRunnerInspectSummary = document.getElementById('runnerInspectSummary');
  const elRunnerRetiredSummary = document.getElementById('runnerRetiredSummary');
  const elRunnerInspectFill = document.getElementById('runnerInspectProgressFill');
  const elRunnerSearchInput = document.getElementById('runnerSearchInput');
  const elRunnerQuickFilters = document.getElementById('runnerQuickFilters');
  const elRunnerPartSearchResults = document.getElementById('runnerPartSearchResults');
  const elRunnerStrategyAccordion = document.getElementById('runnerStrategyAccordion');

  function isItemInspected(code) {
    if (activeKitCtx?.validExtraSet.has(code)) return state.inspectedExtras.has(code);
    return state.inspectedRunners.has(code);
  }

  function setRunnerItemInspected(code, checked) {
    if (!activeKitCtx) return;
    if (activeKitCtx.validPlasticRunnerSet.has(code)) {
      if (checked) state.inspectedRunners.add(code);
      else state.inspectedRunners.delete(code);
    } else if (activeKitCtx.validExtraSet.has(code)) {
      if (checked) state.inspectedExtras.add(code);
      else state.inspectedExtras.delete(code);
    } else {
      return;
    }
    updateRunnerInspectionHeaderUI();
    const escapedCode = escapeAttrVal(code);
    const card = elRunnerCardsGrid?.querySelector(`[data-runner-card="${escapedCode}"]`);
    if (card) {
      card.classList.toggle('is-inspected', Boolean(checked));
      const chk = card.querySelector(`[data-runner-inspect="${escapedCode}"]`);
      if (chk) chk.checked = Boolean(checked);
      const lblWrap = card.querySelector('.runner-inspect-chk');
      if (lblWrap) {
        lblWrap.classList.toggle('is-checked', Boolean(checked));
        const span = lblWrap.querySelector('span');
        if (span) span.textContent = checked ? '✓ Đã kiểm đủ vỉ' : 'Đã kiểm đủ vỉ';
      }
    }
    const modalChk = document.querySelector(`[data-runner-modal-inspect="${escapedCode}"]`);
    if (modalChk) {
      modalChk.checked = Boolean(checked);
      modalChk.closest('.runner-inspect-chk')?.classList.toggle('is-checked', Boolean(checked));
    }
    persistLocalState();
  }

  function updateRunnerInspectionHeaderUI() {
    if (!activeKitCtx) return;
    const retiredSet = computeRetiredRunnersFromSteps(state.completedSteps, activeKitCtx);
    const totalRunners = activeKitCtx.validPlasticRunnerSet.size;
    const totalExtras = activeKitCtx.validExtraSet.size;
    const totalCards = activeKitCtx.runnerCards.length;
    const rCount = state.inspectedRunners.size;
    const eCount = state.inspectedExtras.size;
    const totalCount = rCount + eCount;

    if (elRunnerInspectSummary) {
      elRunnerInspectSummary.textContent =
        `${totalCount} / ${totalCards} mục đã kiểm đủ (${rCount}/${totalRunners} vỉ nhựa${totalExtras ? ` • ${eCount}/${totalExtras} phụ kiện` : ''})`;
    }
    if (elRunnerRetiredSummary) {
      elRunnerRetiredSummary.textContent =
        `Tiến độ lắp đã cắt hết & vứt vỏ: ${retiredSet.size}/${totalRunners} vỉ nhựa`;
    }
    if (elRunnerInspectFill) {
      elRunnerInspectFill.style.width = `${Math.round((totalCount / Math.max(1, totalCards)) * 100)}%`;
    }
  }

  function renderRunnerQuickFilterChips() {
    if (!elRunnerQuickFilters || !activeKitCtx) return;
    const chips = buildDynamicRunnerQuickFilters(activeKitCtx.kit, activeKitCtx.runnerCards);
    if (!chips.some((c) => c.key === state.runnerFilterPhase)) {
      state.runnerFilterPhase = 'all';
    }
    elRunnerQuickFilters.innerHTML = chips
      .map((chip) => {
        const active = chip.key === state.runnerFilterPhase;
        return `<button type="button" class="mech-switch ${escapeHtml(chip.accentClass)} ${active ? 'is-active' : ''}" data-runner-filter="${escapeHtml(chip.key)}" aria-pressed="${active}">${escapeHtml(chip.label)}</button>`;
      })
      .join('');
  }

  function renderRunnerStrategyAccordion() {
    if (!elRunnerStrategyAccordion || !activeKitCtx) return;
    const stats = activeKitCtx.stepWorkflow.stats || {};
    const totalRunners = activeKitCtx.validPlasticRunnerSet.size;
    const totalSteps = activeKitCtx.stepOrder.length;
    const safeNum = (v, fb = 0) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : fb;
    };
    const totalPieces = safeNum(stats.totalPieces ?? activeKitCtx.kit.metrics?.totalPieces, 0);
    const totalUses = safeNum(stats.totalRunnerUses, totalRunners);
    const optFetches = safeNum(stats.optBoxFetches, totalRunners);
    const redPct = safeNum(stats.reductionVsNaivePct, 0);
    const directKeep = safeNum(stats.directKeepHits, 0);
    const deskReuse = safeNum(stats.deskReuseHits, 0);

    elRunnerStrategyAccordion.innerHTML = `
      <summary>Phân Tích Tối Ưu Rút Hộp ${totalRunners} Vỉ Nhựa (Giảm ${redPct}% lượt lục hộp)</summary>
      <div class="strategy-grid">
        <article class="strategy-card">
          <div class="strategy-head"><span class="strategy-name">1. Theo Thứ Tự Ngây Thơ</span></div>
          <div class="stat-big stat-bad">${totalUses} lượt dùng</div>
          <p class="strategy-desc">Tổng lượt gọi vỉ qua lại trên ${totalSteps} bước của ${escapeHtml(getKitDisplayName(activeKitCtx.kit))}.</p>
        </article>
        <article class="strategy-card is-recommended">
          <div class="strategy-head">
            <span class="strategy-name">2. Lộ Trình ${totalSteps} Bước Ít Đổi Vỉ</span>
            <span class="rec-pill">KHUYÊN DÙNG</span>
          </div>
          <div class="stat-big stat-ok">${optFetches} lượt rút (-${redPct}%)</div>
          <p class="strategy-desc">${directKeep} lần giữ thẳng vỉ trên tay sang bước kế tiếp + ${deskReuse} lần dùng lại ngay trên bàn cắt.</p>
        </article>
        <article class="strategy-card">
          <div class="strategy-head"><span class="strategy-name">3. Tổng Chi Tiết Bộ Kit</span></div>
          <div class="stat-big stat-warn">${totalPieces.toLocaleString('vi-VN')} mảnh</div>
          <p class="strategy-desc">Phân bổ trên ${totalRunners} vỉ nhựa${activeKitCtx.validExtraSet.size ? ` + ${activeKitCtx.validExtraSet.size} phụ kiện` : ''} trong hộp tiêu chuẩn.</p>
        </article>
      </div>
    `;
  }

  function renderRunnerCardsGrid() {
    if (!elRunnerCardsGrid || !activeKitCtx) return;
    const phaseFilter = state.runnerFilterPhase || 'all';
    const q = (state.runnerSearch || '').trim().toUpperCase();
    const retiredSet = computeRetiredRunnersFromSteps(state.completedSteps, activeKitCtx);
    const partLookup = searchPartsAcrossSteps(
      q,
      activeKitCtx.wfSteps,
      activeKitCtx.runners,
      activeKitCtx.validExtraSet
    );

    updateRunnerInspectionHeaderUI();
    renderRunnerQuickFilterChips();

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
            <strong>Tìm thấy ${partLookup.matchedParts.length} mã mảnh khớp với "${escapeHtml(q)}" trên ${partLookup.matchedRunners.size} vỉ</strong>
            <span style="font-size:11px;color:var(--ink-muted)">Bấm bước để mở ngay trong Xưởng 3D</span>
          </div>
          <div class="part-search-list">
            ${partLookup.matchedParts.slice(0, 12).map((mp) => `
              <div class="part-search-row" data-part-result="${escapeHtml(mp.key)}">
                <span class="part-search-id">
                  <span class="swatch-dot" style="background:${sanitizeHexColor(mp.color, '#CBD5E1')}"></span>
                  <span>Vỉ ${escapeHtml(mp.runner)} • Mảnh ${escapeHtml(mp.num)}</span>
                  <span style="font-size:11px;font-weight:600;color:var(--ink-muted)">(${escapeHtml(mp.runnerName)} • ×${escapeHtml(mp.totalQty)})</span>
                </span>
                <div class="part-search-steps">
                  ${mp.steps.map((st) => `
                    <button type="button" class="part-step-jump-btn" data-part-jump-3d="${escapeHtml(st.step)}" title="Mở Bước ${escapeHtml(st.step)} trong Xưởng 3D: ${escapeHtml(st.title)}">
                      ${ic('cube')}<span>Bước ${escapeHtml(st.step)}${st.qty > 1 ? ` ×${escapeHtml(st.qty)}` : ''}</span>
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

    const filtered = activeKitCtx.runnerCards.filter((item) => {
      if (phaseFilter === 'runner' && item.category !== 'runner') return false;
      if (phaseFilter === 'accessory' && item.category !== 'accessory') return false;
      if (phaseFilter === 'hub' && !item.isHub) return false;
      if (/^\d+$/.test(phaseFilter)) {
        if (item.category !== 'runner' || String(item.retirePhase) !== phaseFilter) return false;
      }
      if (q) {
        if (partLookup.isPartQuery && partLookup.matchedRunners.has(item.code.toUpperCase())) return true;
        const hay = `${item.code} ${item.name} ${item.label} ${item.note} ${item.sheet || ''}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      elRunnerCardsGrid.innerHTML = '';
      const emptyEl = document.createElement('div');
      emptyEl.className = 'runner-empty-state';
      emptyEl.setAttribute('data-runner-empty', '1');
      emptyEl.textContent = 'Không tìm thấy vỉ nhựa, phụ kiện hoặc mã mảnh nào khớp với từ khóa đang lọc.';
      elRunnerCardsGrid.appendChild(emptyEl);
      return;
    }

    elRunnerCardsGrid.innerHTML = filtered
      .map((item) => {
        const isInspected = isItemInspected(item.code);
        const isRetired = item.category === 'runner' && retiredSet.has(item.code);
        const matchedPartList = partTagsByRunner.get(item.code.toUpperCase()) || [];
        const svgVisual = renderRunnerVisualCardSVG(item.code, activeKitCtx.kit, activeKitCtx.manualUrlMap);
        const scheduleText = item.category === 'runner'
          ? (item.isHub ? 'Kệ thường trực' : `Hết ở Bước ${item.retireStepId}`)
          : (item.sheet ? `Phụ kiện • Trang ${item.sheet}` : 'Phụ kiện trong hộp');

        return `
          <article class="runner-insp-card ${isInspected ? 'is-inspected' : ''} ${isRetired ? 'is-retired' : ''} ${matchedPartList.length ? 'is-part-match' : ''}"
                   data-runner-card="${escapeHtml(item.code)}"
                   data-runner-category="${escapeHtml(item.category)}"
                   data-piece-count="${escapeHtml(item.pieceCount)}">
            <div class="runner-card-top">
              <span class="runner-card-id">
                <span class="swatch-dot" style="background:${sanitizeHexColor(item.color, '#CBD5E1')}"></span>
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
            </div>
          </article>
        `;
      })
      .join('');
  }

  elRunnerPartSearchResults?.addEventListener('click', (e) => {
    const btn3d = e.target.closest('[data-part-jump-3d]');
    if (btn3d) {
      jumpTo3DStep(btn3d.getAttribute('data-part-jump-3d'));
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
    }
  });

  function renderRunnerZoomModalBody(code, viewMode = 'crop') {
    if (!activeKitCtx) return '';
    const item = activeKitCtx.runnerCardByCode.get(code) || activeKitCtx.runnerCards[0];
    if (!item) return '';
    state.runnerModalCode = item.code;
    state.runnerModalView = viewMode;
    const isInspected = isItemInspected(item.code);
    const retiredSet = computeRetiredRunnersFromSteps(state.completedSteps, activeKitCtx);
    const isRetired = item.category === 'runner' && retiredSet.has(item.code);
    const sheetImgSrc = item.sheet ? getSafeManualUrl(activeKitCtx.manualUrlMap, item.sheet) : '';
    const stEntries = Object.entries(item.partsByStation || {});

    let stageContent = '';
    if (viewMode === 'sheet' && sheetImgSrc) {
      stageContent = `<div class="runner-zoom-stage"><img src="${escapeHtml(sheetImgSrc)}" alt="Trang scan ${escapeHtml(item.sheet)}"></div>`;
    } else if (viewMode === 'parts' && stEntries.length > 0) {
      stageContent = `<div>${stEntries
        .map(
          ([stId, grp]) => `
        <div class="sec-part-row">
          <div class="sec-part-hdr">
            <strong>${escapeHtml(stId)}: ${escapeHtml(grp.stationTitle)}</strong>
            <span class="mono" style="font-size:11px;color:var(--ink-muted)">${grp.isRetire ? 'VỨT VỎ SAU BƯỚC NÀY' : `Giai đoạn ${escapeHtml(grp.phase)}`}</span>
          </div>
          <div class="sec-part-items">${(grp.items || []).map((x) => `<code>${escapeHtml(x)}</code>`).join(' ')}</div>
        </div>`
        )
        .join('')}</div>`;
    } else {
      stageContent = `<div class="runner-zoom-stage">${renderRunnerVisualCardSVG(item.code, activeKitCtx.kit, activeKitCtx.manualUrlMap)}</div>`;
    }

    return `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
        <div style="display:flex;flex-wrap:wrap;gap:5px">
          <button type="button" class="mech-switch ${viewMode === 'crop' ? 'is-active' : ''}" data-runner-modal-view="crop">Hình Vỉ Cắt Nét</button>
          ${sheetImgSrc ? `<button type="button" class="mech-switch ${viewMode === 'sheet' ? 'is-active' : ''}" data-runner-modal-view="sheet">Trang Scan Gốc (${escapeHtml(item.sheet)})</button>` : ''}
          ${stEntries.length > 0 ? `<button type="button" class="mech-switch ${viewMode === 'parts' ? 'is-active' : ''}" data-runner-modal-view="parts">Danh Mục Mảnh</button>` : ''}
        </div>
        <label class="runner-inspect-chk ${isInspected ? 'is-checked' : ''}">
          <input type="checkbox" data-runner-modal-inspect="${escapeHtml(item.code)}" ${isInspected ? 'checked' : ''}>
          <span>✓ Đã kiểm đủ khi mở hộp</span>
        </label>
      </div>

      <div class="modal-kpi-grid">
        <div class="mini-kpi"><span>Mã định danh</span><strong>${escapeHtml(item.code)}</strong></div>
        <div class="mini-kpi"><span>Số lượng</span><strong>${escapeHtml(item.pieceLabel)}</strong></div>
        <div class="mini-kpi"><span>Sơ đồ nguồn</span><strong>${escapeHtml(item.sheet || 'Vector 2D')}</strong></div>
        <div class="mini-kpi"><span>Trạng thái lắp</span><strong>${isRetired ? 'Đã cắt hết • Vứt vỏ' : (item.category === 'runner' ? `Hết ở ${escapeHtml(item.retireStepId)}` : 'Phụ kiện hộp')}</strong></div>
      </div>

      ${stageContent}
      ${item.note ? `<p style="margin:10px 0 0;font-size:12px;color:var(--ink-secondary)">${escapeHtml(item.note)}</p>` : ''}
    `;
  }

  function openRunnerZoomModal(code, viewMode = 'crop') {
    if (!activeKitCtx) return;
    const item = activeKitCtx.runnerCardByCode.get(code) || activeKitCtx.runnerCards[0];
    const dlg = document.getElementById('runnerZoomModal');
    if (!dlg || !item) return;
    const titleEl = document.getElementById('runnerZoomTitle');
    if (titleEl) {
      titleEl.innerHTML = `<span class="swatch-dot" style="background:${sanitizeHexColor(item.color, '#CBD5E1')}"></span><span>${escapeHtml(item.code)} — ${escapeHtml(item.name)}</span>`;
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
    }
  });

  document.getElementById('runnerZoomBody')?.addEventListener('change', (e) => {
    const chk = e.target.closest('[data-runner-modal-inspect]');
    if (chk) {
      setRunnerItemInspected(chk.dataset.runnerModalInspect, chk.checked);
    }
  });

  function open2DZoomModal(stepObj) {
    if (!activeKitCtx) return;
    const dlg = document.getElementById('svg2DZoomModal');
    if (!dlg) return;
    state.active2DZoomStepId = stepObj.step;
    document.getElementById('svg2DZoomTitle').textContent = `Bản Vẽ Kỹ Thuật 2D — Bước ${stepObj.step}: ${stepObj.title}`;
    document.getElementById('svg2DZoomBody').innerHTML = `
      <div class="svg-paper-frame" style="cursor:default">${render2DAssemblyDiagramSVG(stepObj, activeKitCtx.runners, get2DSvgOptions())}</div>
      <div style="margin-top:12px">${renderMicroStepsStripHTML(stepObj, activeKitCtx.runners, { kitId: activeKitCtx.id })}</div>
    `;
    if (!dlg.open) dlg.showModal();
  }

  // --------------------------------------------------------------------------
  // STEP COMPLETION & HEADER KPIS (DYNAMIC PER ACTIVE KIT)
  // --------------------------------------------------------------------------
  function updateHeaderProgressKPIs() {
    if (!activeKitCtx) return;
    const totalRealSteps = activeKitCtx.stepOrder.length;
    const totalRunners = activeKitCtx.validPlasticRunnerSet.size;
    const doneStepsOnly = Array.from(state.completedSteps).filter((s) => activeKitCtx.stepById.has(s)).length;
    const retiredSet = computeRetiredRunnersFromSteps(state.completedSteps, activeKitCtx);
    const stats = activeKitCtx.stepWorkflow.stats || {};

    const doneEl = document.getElementById('kpiDoneSteps');
    if (doneEl) doneEl.textContent = `${doneStepsOnly} / ${totalRealSteps}`;
    const retiredEl = document.getElementById('kpiRetiredRunners');
    if (retiredEl) retiredEl.textContent = `${retiredSet.size} / ${totalRunners}`;
    const fetchEl = document.getElementById('kpiBoxFetch');
    if (fetchEl) {
      fetchEl.textContent = `${stats.optBoxFetches ?? totalRunners} (-${stats.reductionVsNaivePct ?? 0}%)`;
    }
    const hppBadge = document.getElementById('hppKitBadge');
    if (hppBadge) {
      hppBadge.textContent = activeKitCtx.kit.code || activeKitCtx.id;
    }
    if (elTabRunnersLabel) {
      elTabRunnersLabel.textContent = `Kho Vỉ (${totalRunners})`;
    }
    const dotEl = document.getElementById('headerProgressDot');
    if (dotEl) dotEl.classList.toggle('has-progress', doneStepsOnly > 0);
    const fillEl = document.getElementById('topProgressFill');
    if (fillEl) {
      fillEl.style.width = `${Math.round((doneStepsOnly / Math.max(1, totalRealSteps)) * 100)}%`;
    }
  }

  function setStepCompleted(stepId, completed, { silentToast = false } = {}) {
    if (!activeKitCtx || !activeKitCtx.validStepSet.has(stepId)) return;
    if (completed) {
      state.completedSteps.add(stepId);
      if (!silentToast) {
        const ws = activeKitCtx.wfById.get(stepId);
        if (ws && Array.isArray(ws.retireRunners) && ws.retireRunners.length) {
          showToast(`Xong Bước ${stepId} — Đã cắt hết & vứt vỏ ${ws.retireRunners.join(', ')}!`);
        } else {
          showToast(`Đã hoàn thành Bước ${stepId}`);
        }
      }
    } else {
      state.completedSteps.delete(stepId);
    }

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
  // FIRESTORE MULTI-KIT CLOUD SYNC (9-KEY COMPLIANT + GRACEFUL FALLBACK)
  // --------------------------------------------------------------------------
  function buildFirestoreSessionPayload(uid) {
    return buildFirestoreSessionPayloadFromState(
      {
        ...state,
        kitId: activeKitCtx?.id || DEFAULT_KIT_ID,
        activeBuildStepId: getActiveBuildStepId()
      },
      uid,
      serverTimestamp,
      activeKitCtx
    );
  }

  function applyCloudSessionToActiveKit(docData) {
    if (!docData || !activeKitCtx) return;
    state.sessionDocId = docData.id || null;
    if (docData.routeMode === 'smart' || docData.routeMode === 'orig') {
      state.routeMode = docData.routeMode;
      state.timeline = buildTimeline(state.routeMode, activeKitCtx);
      rebuildActiveTimelineRank();
    }
    if (typeof docData.currentStep === 'string' && activeKitCtx.validStepSet.has(docData.currentStep)) {
      const idx = state.timeline.findIndex((x) => x.step === docData.currentStep);
      if (idx >= 0) state.currentIndex = idx;
    }
    if (Array.isArray(docData.completedSteps)) {
      state.completedSteps = new Set(docData.completedSteps.filter((s) => activeKitCtx.validStepSet.has(s)));
    }
    if (Array.isArray(docData.completedRunners)) {
      state.inspectedRunners = new Set(
        docData.completedRunners.filter((r) => activeKitCtx.validPlasticRunnerSet.has(r))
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
          state.inspectedExtras = new Set(meta.ex.filter((e) => activeKitCtx.validExtraSet.has(e)));
        }
        if (Array.isArray(meta.dz)) {
          state.decalZonesDone = new Set(meta.dz.filter((z) => activeKitCtx.validDecalZoneSet.has(z)));
        }
      }
    }
    if (elSaveStatus) elSaveStatus.textContent = 'Đã đồng bộ tiến độ lắp từ Cloud.';
    if (webglEngineInitialized) {
      sync3DColorAndXrayEngine();
      sync3DDecalEngine();
      focusCameraForCurrentStep(true);
      prepare3DForActiveItem();
      renderStudioImmediate();
    }
    renderTimelineSidebar();
    renderActiveStepDetails();
    refreshAllHydrated2DSheetsForDecalMode();
    syncCheckboxStateAcross2DPDF();
    renderRunnerCardsGrid();
    updateHeaderProgressKPIs();
    syncWorkshopSwitchesUI();
    persistLocalState();
  }

  function startCloudSubscription() {
    if (unsubCloudAuth) return;
    try {
      unsubCloudAuth = subscribeUserBuildSession(
        (user, _activeDoc, meta) => {
          state.user = user;
          cloudMeta = {
            user,
            sessionsByKitId: meta?.sessionsByKitId || {},
            docIdsByKitId: meta?.docIdsByKitId || {}
          };
          hangarCtrl.updateAuthState(user);
          if (activeRoute === 'hangar') {
            hangarCtrl.refreshProgress();
          }

          if (user) {
            if (elAuthBtn) elAuthBtn.textContent = `Đăng xuất (${user.displayName || user.email || 'Builder'})`;
            if (activeKitCtx) {
              const kitDoc = !isForbiddenKey(activeKitCtx.id) && hasOwn(cloudMeta.sessionsByKitId, activeKitCtx.id)
                ? cloudMeta.sessionsByKitId[activeKitCtx.id]
                : null;
              if (kitDoc) {
                applyCloudSessionToActiveKit(kitDoc);
              } else {
                state.sessionDocId = null;
                if (elSaveStatus) elSaveStatus.textContent = 'Đã đăng nhập — bấm "Lưu tiến độ" để đồng bộ lên Cloud.';
              }
            }
          } else {
            state.sessionDocId = null;
            if (elAuthBtn) elAuthBtn.textContent = 'Đăng nhập Google';
            if (elSaveStatus) {
              elSaveStatus.textContent = 'Đã tự lưu cục bộ cho bộ kit này • Đăng nhập Google để đồng bộ đa thiết bị.';
            }
          }
        },
        (err) => {
          if (elSaveStatus) elSaveStatus.textContent = `Không thể tải phiên lưu: ${err.message}`;
        },
        { kitId: activeKitCtx?.id || DEFAULT_KIT_ID }
      );
    } catch {
      // Offline / restricted environment safe no-op
    }
  }

  async function triggerCloudSave() {
    if (!activeKitCtx) return;
    if (elSaveStatus) elSaveStatus.textContent = 'Đang lưu tiến độ…';
    persistLocalState();
    try {
      const payload = buildFirestoreSessionPayload(auth.currentUser?.uid);
      const existingId =
        state.sessionDocId ||
        (!isForbiddenKey(activeKitCtx.id) && hasOwn(cloudMeta.docIdsByKitId, activeKitCtx.id)
          ? cloudMeta.docIdsByKitId[activeKitCtx.id]
          : null);
      const res = await saveBuildSessionProgress(activeKitCtx.id, payload, existingId, {
        kitName: activeKitCtx.isRx93 ? DEFAULT_RX93_KIT_NAME : (activeKitCtx.kit.kitName || activeKitCtx.kit.name),
        validStepIds: activeKitCtx.validFirestoreStepSet,
        validRunnerIds: activeKitCtx.validPlasticRunnerSet
      });

      if (res && typeof res === 'object' && res.status === 'permission_denied_local_only') {
        if (elSaveStatus) elSaveStatus.textContent = res.message;
        showToast('Đã lưu cục bộ — đồng bộ Cloud đa kit chờ cập nhật rules');
        return;
      }

      const savedId = typeof res === 'string' ? res : res?.sessionId;
      state.sessionDocId = savedId || existingId;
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

  async function handleAuthButtonClick() {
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
  }

  elAuthBtn?.addEventListener('click', handleAuthButtonClick);
  elSaveCloudBtn?.addEventListener('click', triggerCloudSave);

  if (elNotesInput) {
    elNotesInput.addEventListener('input', () => {
      state.notes = stripRx93Trailer(elNotesInput.value);
      persistLocalState();
    });
  }

  if (window.self !== window.top && elIframeOpenLink) {
    elIframeOpenLink.href = window.location.href;
    elIframeOpenLink.hidden = false;
  }

  // --------------------------------------------------------------------------
  // UNIFIED PLAYBACK ENGINE & .WEBM RECORDER (DYNAMIC MULTI-KIT CAPTIONS)
  // --------------------------------------------------------------------------
  let videoRecorder = null;
  let recordedChunks = [];
  let recordCanvas = null;
  let recordCtx = null;
  let recordFileName = 'Mecha-Studio-3D.webm';

  function drawRecordingCompositeFrame() {
    if (!state.recording || !recordCanvas || !recordCtx || !canvasEl || !activeKitCtx) return;
    try {
      const rw = recordCanvas.width;
      const rh = recordCanvas.height;
      const isDark = currentTheme === 'dark';
      const grad = recordCtx.createRadialGradient(rw * 0.5, rh * 0.42, rw * 0.06, rw * 0.5, rh * 0.5, rw * 0.72);
      if (isDark) {
        grad.addColorStop(0, '#1C212C');
        grad.addColorStop(0.74, '#141820');
        grad.addColorStop(1, '#111317');
      } else {
        grad.addColorStop(0, '#FAFBFD');
        grad.addColorStop(0.74, '#EFF1F4');
        grad.addColorStop(1, '#E3E7EE');
      }
      recordCtx.fillStyle = grad;
      recordCtx.fillRect(0, 0, rw, rh);

      recordCtx.drawImage(canvasEl, 0, 0, rw, rh);

      const item = state.timeline[state.currentIndex];
      const total = state.timeline.length;
      const barH = Math.round(rh * 0.10);
      recordCtx.fillStyle = 'rgba(20, 23, 28, 0.86)';
      recordCtx.fillRect(0, rh - barH, rw, barH);

      const pct = state.cinemaMode === 'full'
        ? (state.currentIndex + state.progress) / Math.max(1, total)
        : state.progress;
      recordCtx.fillStyle = '#E5482B';
      recordCtx.fillRect(0, rh - barH, rw * Math.min(1, Math.max(0, pct)), 3);

      const runnersList = item?.parts ? Array.from(new Set(item.parts.map((x) => x[0]))).join(', ') : '';
      const isNip = Boolean(runnersList && state.progress < 0.36 && (state.cinemaMode !== 'full' || state.cinemaShowRunnerCuts));
      const phaseTag = isNip ? `✂ TÁCH VỈ [${runnersList}]` : '⚙ ĐÓNG KHỚP LẮP RÁP';
      const decalTag = state.decalMode === 'none' ? 'CLEAN BUILD' : state.decalMode === 'batch_end' ? 'POST-DECAL' : 'DECAL STEP';
      const kitHeader = `${String(activeKitCtx.kit.code || activeKitCtx.id).toUpperCase()} ${activeKitCtx.kit.scale || ''}`.trim();

      recordCtx.fillStyle = '#F47258';
      recordCtx.font = `700 ${Math.max(12, Math.round(rh * 0.021))}px ui-monospace, Menlo, monospace`;
      recordCtx.fillText(
        `${kitHeader} • SEQ ${String(state.currentIndex + 1).padStart(2, '0')}/${total} BƯỚC ${item ? item.step : ''} • ${phaseTag} • ${decalTag}`,
        20,
        rh - barH * 0.56
      );

      recordCtx.fillStyle = '#EEF0F4';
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
    if (!webglReady || !renderer || !activeKitCtx) {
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
      const kitSlug = String(activeKitCtx.id || 'mecha').replace(/[^a-zA-Z0-9_-]/g, '');
      const total = state.timeline.length;
      const cutSuffix = state.cinemaShowRunnerCuts ? 'CutSprue' : 'FastSnap';
      recordFileName = state.playbackScope === 'full'
        ? `${kitSlug}-Full-${total}-${cutSuffix}.${ext}`
        : `${kitSlug}-Buoc-${item ? item.step : '1-1'}.${ext}`;

      videoRecorder = pickedMime
        ? new MediaRecorder(stream, { mimeType: pickedMime, videoBitsPerSecond: 4500000 })
        : new MediaRecorder(stream);

      videoRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
      };
      videoRecorder.onstop = () => {
        state.recording = false;
        updateTimelineBarUI();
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
      updateTimelineBarUI();
      showToast('Đang quay video 3D (30fps) — bấm lại ".webm" để dừng và tải về.');
    } catch (err) {
      state.recording = false;
      videoRecorder = null;
      recordCanvas = null;
      recordCtx = null;
      updateTimelineBarUI();
      showToast(`Chế độ ghi video không khả dụng (${err?.message || 'codec'})`);
    }
  }

  function stopCanvasVideoRecording() {
    state.recording = false;
    updateTimelineBarUI();
    try {
      if (videoRecorder && videoRecorder.state !== 'inactive') {
        videoRecorder.stop();
        return;
      }
    } catch {
      // Fallback cleanup below
    }
    videoRecorder = null;
    recordCanvas = null;
    recordCtx = null;
  }

  function startCinemaMode(mode = 'full', autoRecord = false) {
    closeStudioPopover();
    if (!webglReady || !renderer || !activeKitCtx) {
      showToast('Khung 3D WebGL chưa khả dụng — hãy thử khởi tạo lại 3D.');
      return;
    }
    if (state.activeTab !== 'studio') switchMainTab('studio');

    if (!state._preCinemaSnapshot) {
      state._preCinemaSnapshot = {
        stepId: state.timeline[state.currentIndex]?.step || activeKitCtx.firstStepId,
        currentIndex: state.currentIndex,
        subAssemblyOnly: state.subAssemblyOnly,
        isolateStep: state.isolateStep,
        funnelAttack: state.funnelAttack
      };
    }

    state.playbackScope = mode === 'full' ? 'full' : 'step';
    state.cinemaMode = mode;
    state.stageMode = 'cinema';
    state.stageViewMode = 'cinema';
    state.cinemaPaused = false;
    state.cinemaUserCam = false;
    state.cinemaHoldTimer = 0;
    state.cinemaShowcaseTimer = 0;
    state.playing = false;

    if (mode === 'full') {
      state.subAssemblyOnly = false;
      state.isolateStep = false;
      state.funnelAttack = false;
      state.currentIndex = 0;
      state.progress = 0.0;
      sync3DDecalEngine();
      focusCameraForCurrentStep(true);
      prepare3DForActiveItem();
      renderTimelineSidebar();
      renderActiveStepDetails();
    } else {
      state.progress = 0.0;
      sync3DDecalEngine();
      focusCameraForCurrentStep(false);
      prepare3DForActiveItem();
    }

    if (controls) {
      controls.autoRotate = true;
      controls.autoRotateSpeed = mode === 'full' ? 0.95 : 0.85;
    }
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar('stage_cinema', { skipViewportSync: true });
    handleResize();
    if (webglReady && renderer) {
      renderStudioImmediate();
    } else if (labelPool.length > 0) {
      updateFloatingLabels([]);
    }

    if (autoRecord) {
      requestAnimationFrame(() => startCanvasVideoRecording());
    }
  }

  function stopCinemaMode(opts = {}) {
    if (state.recording || videoRecorder) stopCanvasVideoRecording();
    closeStudioPopover();

    state.cinemaMode = null;
    state.cinemaPaused = false;
    state.cinemaUserCam = false;
    state.cinemaHoldTimer = 0;
    state.cinemaShowcaseTimer = 0;
    state.playing = false;

    let restoredSnapshot = false;
    if (state._preCinemaSnapshot) {
      const snap = state._preCinemaSnapshot;
      state._preCinemaSnapshot = null;
      state.subAssemblyOnly = snap.subAssemblyOnly;
      state.isolateStep = snap.isolateStep;
      state.funnelAttack = snap.funnelAttack;
      if (!opts.keepCurrentStep) {
        const idx = state.timeline.findIndex((x) => x.step === snap.stepId);
        if (idx >= 0) {
          state.currentIndex = idx;
          restoredSnapshot = true;
        }
      }
    }

    if (controls) {
      controls.autoRotate = state.autoOrbit;
      controls.autoRotateSpeed = 1.25;
    }

    if (!opts.skipStageRestore) {
      state.stageMode = 'assemble';
      state.stageViewMode = 'assemble';
      sync3DDecalEngine();
      focusCameraForCurrentStep(false);
      prepare3DForActiveItem();
      renderTimelineSidebar();
      renderActiveStepDetails();
      syncWorkshopSwitchesUI();
      renderWorkshopExplainBar('stage_assemble', { skipViewportSync: true });
      syncViewportAndRepaint();
    } else {
      if (opts.restoreAssembleUI) {
        state.stageMode = 'assemble';
        state.stageViewMode = 'assemble';
      }
      if (restoredSnapshot || opts.restoreAssembleUI) {
        renderTimelineSidebar();
        renderActiveStepDetails();
      }
      if (opts.restoreAssembleUI) {
        focusCameraForCurrentStep(true);
      }
      syncWorkshopSwitchesUI();
      if (opts.restoreAssembleUI && elExplainBar && !elExplainBar.hidden) {
        renderWorkshopExplainBar('stage_assemble', { skipViewportSync: true });
      }
    }
  }

  // --------------------------------------------------------------------------
  // WORKSHOP CONTROL EVENT BINDINGS
  // --------------------------------------------------------------------------
  elToggleStepsDrawerBtn?.addEventListener('click', () => {
    closeStudioPopover();
    closeHeaderProgressPopover();
    setStepsDrawerOpen(!state.stepsDrawerOpen);
  });

  function completeCurrentStepAndAdvance() {
    if (!activeKitCtx) return;
    const wasCinema = Boolean(state.cinemaMode) || state.stageMode === 'cinema';
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    const cur = state.timeline[state.currentIndex];
    if (cur) setStepCompleted(cur.id, true);
    if (state.currentIndex < state.timeline.length - 1) {
      selectStepIndex(state.currentIndex + 1, true);
    } else {
      if (wasCinema) {
        state.stageMode = 'assemble';
        state.stageViewMode = 'assemble';
        sync3DDecalEngine();
        focusCameraForCurrentStep(false);
        prepare3DForActiveItem();
        renderTimelineSidebar();
      }
      renderActiveStepDetails();
      if (wasCinema) {
        syncWorkshopSwitchesUI();
        renderWorkshopExplainBar('stage_assemble', { skipViewportSync: true });
        syncViewportAndRepaint();
      }
      showToast(`Chúc mừng! Bạn đã hoàn tất toàn bộ ${state.timeline.length} bước lắp ${getKitDisplayName(activeKitCtx.kit)}!`);
    }
  }
  document.getElementById('btnNextStep')?.addEventListener('click', completeCurrentStepAndAdvance);

  elStudioOptBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeHeaderProgressPopover();
    closeKitSwitcherPopover();
    const next = !elStudioPopover.classList.contains('is-open');
    elStudioPopover.classList.toggle('is-open', next);
    elStudioOptBtn.setAttribute('aria-expanded', String(next));
  });

  document.addEventListener('click', (e) => {
    if (elStudioPopover && !elStudioPopover.contains(e.target) && !elStudioOptBtn?.contains(e.target)) {
      closeStudioPopover();
    }
    if (elKitSwitcherPopover && !elKitSwitcherPopover.contains(e.target) && !elKitSwitcher?.contains(e.target)) {
      closeKitSwitcherPopover();
    }
  });

  // Stage Mode Buttons
  document.getElementById('btnModeAssemble')?.addEventListener('click', () => setStageMode('assemble'));
  document.getElementById('btnFullHeroView')?.addEventListener('click', () => setStageMode('fullkit'));
  document.getElementById('btnModeDecalPass')?.addEventListener('click', () => {
    setStageMode('decal_pass', {
      zoneId: state.activeDecalZone || activeKitCtx?.firstDecalZoneId || 'DZ-01',
      autoBatchEnd: state.decalMode !== 'none'
    });
  });
  elBtnReturnAssemble?.addEventListener('click', () => setStageMode('assemble'));

  // Color, X-Ray, Decal Controls
  document.querySelectorAll('[data-color-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setColorMode(btn.dataset.colorMode));
  });
  document.querySelectorAll('[data-xray-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setXrayMode(btn.dataset.xrayMode));
  });
  document.querySelectorAll('[data-decal-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setDecalMode(btn.dataset.decalMode));
  });

  const DECAL_CYCLE = ['step', 'none', 'batch_end'];
  function cycleDecalMode() {
    const idx = DECAL_CYCLE.indexOf(state.decalMode);
    setDecalMode(DECAL_CYCLE[(idx + 1) % DECAL_CYCLE.length]);
  }

  document.getElementById('btnWorkshopScope')?.addEventListener('click', () => {
    state.subAssemblyOnly = !state.subAssemblyOnly;
    focusCameraForCurrentStep(false);
    prepare3DForActiveItem();
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar(state.subAssemblyOnly ? 'scope_sub' : 'scope_body', { skipViewportSync: true });
    syncViewportAndRepaint();
    persistLocalState();
  });

  document.getElementById('btnWorkshopIsolate')?.addEventListener('click', () => {
    state.isolateStep = !state.isolateStep;
    if (state.stageMode === 'fullkit' || state.stageMode === 'decal_pass') {
      state.stageMode = 'assemble';
      state.stageViewMode = 'assemble';
      sync3DDecalEngine();
    }
    focusCameraForCurrentStep(false);
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar(state.isolateStep ? 'isolate_on' : 'isolate_off', { skipViewportSync: true });
    syncViewportAndRepaint();
    persistLocalState();
  });

  function setLabelsEnabled(next) {
    state.showLabels = Boolean(next);
    if (!state.showLabels) updateFloatingLabels([]);
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar(state.showLabels ? 'labels_on' : 'labels_off', { skipViewportSync: true });
    syncViewportAndRepaint();
    persistLocalState();
  }
  document.getElementById('btnToggleLabels')?.addEventListener('click', () => setLabelsEnabled(!state.showLabels));

  function toggleFunnelAttackMode() {
    state.funnelAttack = !state.funnelAttack;
    if (state.funnelAttack && state.stageMode === 'assemble') {
      const cur = state.timeline[state.currentIndex];
      const curRank = cur ? (activeTimelineStepRank.get(cur.step) ?? 0) : 0;
      const readyRank = getSpecialDeployReadyRank();
      if (curRank < readyRank) {
        setStageMode('fullkit', { silentExplain: true });
      }
    }
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar(state.funnelAttack ? 'funnel_on' : 'funnel_off', { skipViewportSync: true });
    syncViewportAndRepaint();
    persistLocalState();
  }
  document.getElementById('btnToggleFunnel')?.addEventListener('click', toggleFunnelAttackMode);

  // Unified Bottom Timeline Bar Handlers (#studioTimelineBar)
  document.getElementById('btnStepPrev')?.addEventListener('click', () => {
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    selectStepIndex(state.currentIndex - 1, true);
  });

  document.getElementById('btnStepNext')?.addEventListener('click', () => {
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    selectStepIndex(state.currentIndex + 1, true);
  });

  elPlayPauseBtn?.addEventListener('click', () => {
    if (isCurrentlyPlaying()) {
      if (state.cinemaMode) {
        state.cinemaPaused = true;
        if (controls) controls.autoRotate = state.autoOrbit;
      } else {
        state.playing = false;
      }
      updateTimelineBarUI();
      return;
    }

    if (state.playbackScope === 'full') {
      if (state.cinemaMode === 'full') {
        state.cinemaPaused = false;
        if (controls) controls.autoRotate = !state.cinemaUserCam;
        updateTimelineBarUI();
        renderStudioImmediate();
      } else {
        startCinemaMode('full', false);
      }
      return;
    }

    // Step scope play
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    if (state.stageMode !== 'assemble') {
      setStageMode('assemble', { silentExplain: true });
    }
    if (state.progress >= 0.99) state.progress = 0.0;
    state.playing = true;
    updateProgressReadout();
    updateTimelineBarUI();
    renderStudioImmediate();
  });

  elProgressSlider?.addEventListener('input', () => {
    const p = THREE.MathUtils.clamp(Number(elProgressSlider.value) / 100, 0, 1);
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    const changed = state.stageMode !== 'assemble';
    state.playing = false;
    state.progress = p;
    if (changed) {
      state.stageMode = state.stageViewMode = 'assemble';
      sync3DDecalEngine();
      focusCameraForCurrentStep(false);
      prepare3DForActiveItem();
      syncWorkshopSwitchesUI();
    }
    updateProgressReadout();
    updateTimelineBarUI();
    if (changed) syncViewportAndRepaint();
    else renderStudioImmediate();
  });

  elTimelineSpeedBtn?.addEventListener('click', () => {
    state.speedIdx = (state.speedIdx + 1) % SPEED_PRESETS.length;
    state.speed = SPEED_PRESETS[state.speedIdx];
    state.cinemaSpeed = state.speed;
    updateTimelineBarUI();
  });

  document.querySelectorAll('#studioTimelineBar [data-playback-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const scope = btn.dataset.playbackScope === 'full' ? 'full' : 'step';
      const wasPlaying = isCurrentlyPlaying();
      state.playbackScope = scope;
      if (scope === 'step' && state.cinemaMode) {
        stopCinemaMode();
      } else if (scope === 'full' && wasPlaying && state.cinemaMode !== 'full') {
        startCinemaMode('full', false);
      } else {
        updateTimelineBarUI();
      }
    });
  });

  elTimelineRunnerCutsBtn?.addEventListener('click', () => {
    setCinemaRunnerCuts(!state.cinemaShowRunnerCuts);
  });

  elExportWebmBtn?.addEventListener('click', () => {
    if (state.recording) {
      stopCanvasVideoRecording();
      return;
    }
    if (state.playbackScope === 'full') {
      if (state.cinemaMode !== 'full') {
        startCinemaMode('full', true);
      } else {
        state.cinemaPaused = false;
        startCanvasVideoRecording();
      }
    } else {
      if (state.stageMode !== 'assemble') setStageMode('assemble', { silentExplain: true });
      state.progress = 0.0;
      state.playing = true;
      updateProgressReadout();
      updateTimelineBarUI();
      renderStudioImmediate();
      startCanvasVideoRecording();
    }
  });

  // Camera Presets & 360° Auto-Orbit
  const btnDockOrbit = document.getElementById('btnDockOrbit');
  function setAutoOrbit(next) {
    state.autoOrbit = Boolean(next);
    if (controls) {
      controls.autoRotate = state.autoOrbit;
      controls.autoRotateSpeed = state.cinemaMode ? 0.95 : 1.25;
    }
    btnDockOrbit?.classList.toggle('is-on', state.autoOrbit);
  }
  btnDockOrbit?.addEventListener('click', () => setAutoOrbit(!state.autoOrbit));
  document.querySelectorAll('[data-cam-angle]').forEach((btn) => {
    btn.addEventListener('click', () => applyCameraAnglePreset(btn.dataset.camAngle));
  });

  // Route Mode Switch (Inside #stepsDrawer)
  function setRouteMode(mode, targetStepId = null) {
    if (!activeKitCtx) return;
    const cleanMode = mode === 'orig' ? 'orig' : 'smart';
    const keepStep = targetStepId && activeKitCtx.validStepSet.has(targetStepId)
      ? targetStepId
      : getActiveBuildStepId();
    state.routeMode = cleanMode;
    state.timeline = buildTimeline(cleanMode, activeKitCtx);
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
    selectStepIndex(nextIdx, true, { preserveProgress: true });
    updateHeaderProgressKPIs();
  }

  document.getElementById('btnModeSmart')?.addEventListener('click', () => {
    setRouteMode('smart', getActiveBuildStepId());
  });
  document.getElementById('btnModeOrig')?.addEventListener('click', () => {
    setRouteMode('orig', getActiveBuildStepId());
  });

  elDoneStepCheckbox?.addEventListener('change', () => {
    const cur = state.timeline[state.currentIndex];
    if (!cur) return;
    setStepCompleted(cur.id, elDoneStepCheckbox.checked);
    renderActiveStepDetails();
  });

  // WebGL Retry Recovery
  document.getElementById('btnRetryWebGL')?.addEventListener('click', () => {
    const gl = canvasEl?.getContext('webgl2');
    if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) {
      showWebGLStatus('error', 'Ngữ cảnh WebGL đang chờ trình duyệt khôi phục GPU…');
      return;
    }
    showWebGLStatus('loading');
    try {
      if (studioEnvRT) {
        try { studioEnvRT.dispose(); } catch { /* ignore */ }
        studioEnvRT = null;
      }
      if (scene) scene.environment = null;
      if (renderer) {
        try { renderer.dispose(); } catch { /* ignore */ }
        renderer = null;
      }
      renderer = createWebGLRendererSafe();
      bindCanvasContextListeners();
      installStudioEnvironment(renderer);
      webglReady = true;
      webglError = null;
      rebuild3DModelForActiveKit();
      if (!webglReady) return;
      handleResize();
      focusCameraForCurrentStep(true);
      prepare3DForActiveItem();
      renderStudioImmediate();
      if (!webglReady) return;
      hideWebGLStatus();
      showToast('Đã khởi tạo lại Xưởng 3D thành công!');
    } catch (err) {
      if (studioEnvRT) {
        try { studioEnvRT.dispose(); } catch { /* ignore */ }
        studioEnvRT = null;
      }
      if (scene) scene.environment = null;
      if (renderer) {
        try { renderer.dispose(); } catch { /* ignore */ }
      }
      renderer = null;
      webglReady = false;
      webglError = (err && err.message) ? String(err.message) : 'WebGL context unavailable';
      showWebGLStatus('error', webglError);
    }
  });

  // Drawers & Light-Dismiss Dialogs
  document.querySelectorAll('[data-open-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => openMobileDrawer(btn.dataset.openDrawer));
  });
  document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.closest('#stepsDrawer')) {
        setStepsDrawerOpen(false);
      } else {
        closeMobileDrawers();
      }
    });
  });
  elMobileBackdrop?.addEventListener('click', closeMobileDrawers);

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
      dlg.addEventListener('pointerdown', (ev) => { pressedOutside = isOutside(ev); });
      dlg.addEventListener('pointerup', (ev) => { if (pressedOutside && isOutside(ev)) dlg.close(); });
    }
  });

  // Sách 2D Toolbar Events
  elPdf2dPhaseJump?.addEventListener('change', (e) => {
    const val = e.target.value;
    if (val === 'cover') scrollTo2DPDFElement('pdf2d-cover');
    else if (val === 'master-decal') scrollTo2DPDFElement('decalMasterPanel');
    else scrollTo2DPDFElement(`pdf2d-${val}`);
  });
  document.getElementById('pdf2dZoomSlider')?.addEventListener('input', (e) => {
    const pct = Number(e.target.value) || 100;
    document.getElementById('pdf2dZoomVal').textContent = `${pct}%`;
    document.documentElement.style.setProperty('--pdf2d-scale', String(pct / 100));
  });
  document.getElementById('btnPrint2DPDF')?.addEventListener('click', () => {
    if (!state.pdf2dBuilt) buildContinuous2DPDF();
    renderAll2DPagesImmediately();
    setTimeout(() => window.print(), 120);
  });

  // Kho Vỉ Single Chip Filter & Search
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

  // Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      closeMobileDrawers();
      closeStudioPopover();
      closeKitSwitcherPopover();
      closeHeaderProgressPopover();
      if (state.cinemaMode) stopCinemaMode();
      return;
    }
    if (activeRoute !== 'workshop') return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    if (document.querySelector('dialog[open]')) return;
    if (state.activeTab !== 'studio') return;

    if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
      e.preventDefault();
      completeCurrentStepAndAdvance();
    } else if (e.code === 'Space') {
      e.preventDefault();
      elPlayPauseBtn?.click();
    } else if (e.key === 'ArrowRight' && !state.cinemaMode) {
      e.preventDefault();
      selectStepIndex(state.currentIndex + 1, true);
    } else if (e.key === 'ArrowLeft' && !state.cinemaMode) {
      e.preventDefault();
      selectStepIndex(state.currentIndex - 1, true);
    } else if (e.key === 'r' || e.key === 'R') {
      if (state.cinemaMode) return;
      if (state.stageMode !== 'assemble') {
        setStageMode('assemble', { silentExplain: true });
      }
      state.progress = 0;
      state.playing = true;
      updateProgressReadout();
      updateTimelineBarUI();
      renderStudioImmediate();
    } else if (e.key === 'l' || e.key === 'L') {
      setLabelsEnabled(!state.showLabels);
    } else if (e.key === 'd' || e.key === 'D') {
      cycleDecalMode();
    } else if (e.key === 'o' || e.key === 'O') {
      setAutoOrbit(!state.autoOrbit);
    }
  });

  // Main 3-Tab Switcher
  function switchMainTab(rawTarget, opts = {}) {
    const target = normalizeTabTarget(rawTarget) || 'studio';
    closeMobileDrawers();
    closeStudioPopover();
    closeKitSwitcherPopover();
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

  // --------------------------------------------------------------------------
  // LIVE READ-ONLY DIAGNOSTICS CONTRACT (window.__MECHA_STUDIO_DEBUG__ === __RX93_STUDIO_DEBUG__)
  // --------------------------------------------------------------------------
  function getDebugKitInfo() {
    if (!activeKitCtx) return null;
    const k = activeKitCtx.kit;
    return {
      id: activeKitCtx.id,
      code: k.code || activeKitCtx.id,
      brand: k.brand || '',
      origin: k.origin || '',
      name: k.kitName || k.name || activeKitCtx.id,
      shortName: getKitDisplayName(k, activeKitCtx.id),
      scale: k.scale || '',
      grade: k.grade || '',
      totalSteps: activeKitCtx.stepOrder.length,
      totalRunners: activeKitCtx.validPlasticRunnerSet.size,
      totalAccessories: activeKitCtx.validExtraSet.size,
      totalPieces: Number(k.metrics?.totalPieces ?? activeKitCtx.stepWorkflow?.stats?.totalPieces ?? 0),
      accentColor: k.accentColor || '#E5482B',
      modelType: k.modelType || 'procedural-mecha',
      capabilities: activeKit3DBundle?.capabilities || activeKitCtx.capabilities || {}
    };
  }

  function getDebugTheme() {
    return currentTheme;
  }

  function getDebugState() {
    const retiredSet = activeKitCtx
      ? computeRetiredRunnersFromSteps(state.completedSteps, activeKitCtx)
      : new Set();
    const visiblePartCount = gundamParts.reduce(
      (acc, p) => acc + (p.group && p.group.visible ? 1 : 0),
      0
    );
    const activeStep = getActiveBuildStepId();
    const effStage = state.cinemaMode ? 'cinema' : state.stageMode;
    const playingNow = isCurrentlyPlaying();
    return {
      kitId: activeKitCtx?.id || null,
      theme: currentTheme,
      webglReady: Boolean(webglReady),
      webglError: webglError || null,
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
      activeDecalZone: state.activeDecalZone,
      isolateStep: Boolean(state.isolateStep),
      isolate: Boolean(state.isolateStep),
      subAssemblyOnly: Boolean(state.subAssemblyOnly),
      showLabels: Boolean(state.showLabels),
      funnelAttack: Boolean(state.funnelAttack),
      isPlaying: playingNow,
      playing: playingNow,
      playbackScope: state.playbackScope,
      speed: state.playbackScope === 'full' ? state.cinemaSpeed : state.speed,
      cinemaMode: state.cinemaMode,
      cinemaPaused: Boolean(state.cinemaPaused),
      cinemaSpeed: state.cinemaSpeed,
      cinemaShowRunnerCuts: Boolean(state.cinemaShowRunnerCuts),
      recording: Boolean(state.recording),
      stepsDrawerOpen: Boolean(state.stepsDrawerOpen),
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
    if (!camera || !controls) {
      return {
        position: [0, 0, 0],
        target: [0, 0, 0],
        distance: 0,
        zoomToCursor: false,
        dampingFactor: 0,
        minDistance: 0,
        maxDistance: 0,
        minPolarAngle: 0,
        maxPolarAngle: 0,
        polarAngle: 0,
        azimuthalAngle: 0
      };
    }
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
    const zones = getActiveDecalZones();
    const zoneCounts = Object.create(null);
    for (const z of zones) {
      if (!z || isForbiddenKey(z.id)) continue;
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

    if (gundamRoot) {
      gundamRoot.traverse((obj) => {
        if (!obj.isMesh || !obj.userData?.isDecal) return;
        total += 1;
        const rawZid = obj.userData.decalZoneId;
        const zid = !isForbiddenKey(rawZid) ? rawZid : null;
        if (zid && !zoneCounts[zid]) {
          zoneCounts[zid] = { total: 0, visible: 0, highlighted: 0 };
        }
        if (zid && zoneCounts[zid]) zoneCounts[zid].total += 1;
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
    }

    return {
      total,
      visible,
      effectivelyVisible,
      internalVisible,
      outerVisible,
      highlightedCount,
      zoneCounts: Object.assign({}, zoneCounts),
      activeZoneId: state.stageMode === 'decal_pass' ? state.activeDecalZone : null
    };
  }

  function getDebugSprueStats() {
    const runnerCount = (activeStepSprue && Array.isArray(activeStepSprue.runnerFrames))
      ? activeStepSprue.runnerFrames.length
      : 0;
    const isVis = Boolean(
      stepSprueRoot &&
      stepSprueRoot.visible &&
      runnerCount > 0 &&
      stepSprueRoot.children.length > 0
    );
    let center = [0, 0, 0];
    let minY = 0;
    if (stepSprueRoot && runnerCount > 0 && stepSprueRoot.children.length > 0) {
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
      rearFaded: Boolean(stepSprueRoot?.userData?.rearAutoFaded)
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
    const floorSet = getActiveFloorBaseSet();
    const baseParts = gundamParts.filter((p) => floorSet.has(p.step));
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
    const readyRank = getSpecialDeployReadyRank();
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

  function getDebugModelInfo() {
    let emptyPartGroups = 0;
    const coveredSteps = new Set();
    const coveredCodes = new Set();
    let maxDrift = 0;
    for (const p of gundamParts) {
      let mc = 0;
      if (p.group) {
        p.group.traverse((o) => {
          if (o.isMesh && !o.userData?.isDecal) mc += 1;
        });
      }
      if (mc === 0) emptyPartGroups += 1;
      if (p.step) coveredSteps.add(p.step);
      if (p.mappedPartCodes && p.mappedPartCodes.size > 0) {
        for (const c of p.mappedPartCodes) coveredCodes.add(`${p.step}:${c}`);
      } else if (p.label) {
        coveredCodes.add(`${p.step}:${p.label}`);
      }
      if (p.homeBoxCenter && p.homePos && p.funnelSlot === undefined) {
        const d = p.homeBoxCenter.distanceTo(p.homePos);
        if (d > maxDrift) maxDrift = d;
      }
    }
    const base = { ...activeModelInfo };
    const upgraded = Boolean(base.upgradedFromGLB ?? base.glbLoaded);
    return {
      ...base,
      kitId: base.kitId || activeKitCtx?.id || null,
      upgradedFromGLB: upgraded,
      modelUrl: base.modelUrl || base.glbUrl || activeKitCtx?.kit?.modelUrl || null,
      totalPartGroups: gundamParts.length,
      emptyPartGroups,
      coveredPhysicalSteps: typeof base.coveredPhysicalSteps === 'number' && base.coveredPhysicalSteps > 0
        ? base.coveredPhysicalSteps
        : coveredSteps.size,
      phantomSteps: Array.isArray(base.phantomSteps) ? base.phantomSteps : [],
      coveredPartCodesCount: typeof base.coveredPartCodesCount === 'number' && base.coveredPartCodesCount > 0
        ? base.coveredPartCodesCount
        : coveredCodes.size,
      maxHomeBoxDrift: typeof base.maxHomeBoxDrift === 'number' ? base.maxHomeBoxDrift : Number(maxDrift.toFixed(4))
    };
  }

  function getDebugStepAudit(stepId) {
    const sid = stepId === undefined || stepId === null ? getActiveBuildStepId() : String(stepId);
    const stepObj = activeKitCtx?.stepById?.get(sid) || null;
    const expectedSet = new Set();
    if (stepObj && Array.isArray(stepObj.parts)) {
      for (const tuple of stepObj.parts) {
        if (Array.isArray(tuple) && tuple.length >= 2) {
          expectedSet.add(`${tuple[0]}(${tuple[1]})`);
        }
      }
    }
    const expectedPartCodes = Array.from(expectedSet);

    const stepParts = gundamParts.filter((p) => p.step === sid);
    const mappedSet = new Set();
    const subOrdersSet = new Set();
    let emptyGroupCount = 0;
    let meshCount = 0;
    let guideArrowCount = 0;
    const runnerSet = new Set();

    for (const p of stepParts) {
      if (p.runner) runnerSet.add(p.runner);
      if (p.subOrders && p.subOrders.size > 0) {
        for (const so of p.subOrders) subOrdersSet.add(Number(so));
      } else if (p.seqOrder) {
        subOrdersSet.add(Number(p.seqOrder));
      }
      if (p.mappedPartCodes && p.mappedPartCodes.size > 0) {
        for (const c of p.mappedPartCodes) mappedSet.add(c);
      } else if (p.partCode || p.label) {
        mappedSet.add(p.partCode || p.label);
      }
      let localMeshes = 0;
      if (p.group) {
        p.group.traverse((o) => {
          if (o.isMesh && !o.userData?.isDecal) {
            localMeshes += 1;
            if (o.userData?.rx93PartCode) mappedSet.add(o.userData.rx93PartCode);
            if (o.userData?.rx93Sub) subOrdersSet.add(Number(o.userData.rx93Sub));
            if (o.userData?.rx93Runner) runnerSet.add(o.userData.rx93Runner);
          }
        });
      }
      meshCount += localMeshes;
      if (localMeshes === 0) emptyGroupCount += 1;
      if (p.guideLine && p.guideCone) guideArrowCount += 1;
    }

    const mappedPartCodes = Array.from(mappedSet);
    const missingPartCodes = expectedPartCodes.filter((c) => !mappedSet.has(c));
    const subOrdersPresent = Array.from(subOrdersSet).sort((a, b) => a - b);

    const activeStep = getActiveBuildStepId();
    let calloutBadgeCount = 0;
    if (sid === activeStep && labelsLayer) {
      calloutBadgeCount = labelsLayer.querySelectorAll('.part-callout-badge').length
        ? Array.from(labelsLayer.querySelectorAll('.part-callout-badge')).filter((el) => el.style.display !== 'none').length
        : 0;
    }

    let sprueRunnerCodes = Array.from(runnerSet);
    if (sid === activeStep && activeStepSprue && Array.isArray(activeStepSprue.runnerFrames) && activeStepSprue.runnerFrames.length > 0) {
      const liveRunners = activeStepSprue.runnerFrames
        .map((rf) => rf.runnerCode || rf.runner || rf.code)
        .filter(Boolean);
      if (liveRunners.length > 0) sprueRunnerCodes = Array.from(new Set(liveRunners));
    }

    return {
      step: sid,
      expectedPartCodes,
      mappedPartCodes,
      missingPartCodes,
      subOrdersPresent,
      emptyGroupCount,
      meshCount,
      calloutBadgeCount,
      guideArrowCount,
      sprueRunnerCodes
    };
  }

  const studioDebugApi = Object.freeze({
    getState: getDebugState,
    getKitInfo: getDebugKitInfo,
    getModelInfo: getDebugModelInfo,
    getStepAudit: getDebugStepAudit,
    getTheme: getDebugTheme,
    getCameraInfo: getDebugCameraInfo,
    getDecalStats: getDebugDecalStats,
    getSprueStats: getDebugSprueStats,
    getMemoryStats: getDebugMemoryStats,
    getFunnelStats: getDebugFunnelStats,
    buildFirestoreSessionPayload,
    getFirestorePayload: buildFirestoreSessionPayload
  });

  function mountDebugHook() {
    window.buildFirestoreSessionPayload = buildFirestoreSessionPayload;
    window.__MECHA_STUDIO_DEBUG__ = studioDebugApi;
    window.__RX93_STUDIO_DEBUG__ = studioDebugApi;
  }

  // --------------------------------------------------------------------------
  // MAIN RENDER LOOP (PAUSES AUTOMATICALLY ON HANGAR VIEW OR NON-3D TABS!)
  // --------------------------------------------------------------------------
  let lastTime = performance.now();

  function animate(now) {
    requestAnimationFrame(animate);
    if ((window.innerWidth <= 1024) !== lastResponsiveIsMobile) {
      handleResize();
    }
    const rawDt = Math.max(0.0005, (now - lastTime) / 1000);
    const dt = Math.min(0.06, rawDt);
    lastTime = now;

    if (
      activeRoute === 'workshop' &&
      state.activeTab === 'studio' &&
      webglReady &&
      renderer &&
      !document.hidden &&
      activeKitCtx
    ) {
      if (state.cinemaMode === 'full' && !state.cinemaPaused) {
        if (state.cinemaShowcaseTimer > 0) {
          state.cinemaShowcaseTimer -= dt;
          if (state.cinemaShowcaseTimer < 2.6 && !state.funnelAttack && funnelUnits.length > 0) {
            state.funnelAttack = true;
            syncWorkshopSwitchesUI();
          }
          if (state.cinemaShowcaseTimer <= 0) {
            if (state.recording) stopCanvasVideoRecording();
            showToast(`Hoàn tất trình diễn ${state.timeline.length} bước ${getKitDisplayName(activeKitCtx.kit)}!`);
            state.cinemaPaused = true;
            updateTimelineBarUI();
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
          updateTimelineBarUI();
        }
      } else if (state.cinemaMode === 'step' && !state.cinemaPaused) {
        if (state.cinemaHoldTimer > 0) {
          state.cinemaHoldTimer -= dt;
          if (state.cinemaHoldTimer <= 0) {
            if (state.recording) stopCanvasVideoRecording();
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
        updateTimelineBarUI();
      } else if (state.playing && state.stageMode === 'assemble') {
        state.progress += dt * 0.17 * state.speed;
        if (state.progress >= 1.0) {
          state.progress = 1.0;
          state.playing = false;
          if (state.recording) stopCanvasVideoRecording();
          updateTimelineBarUI();
        }
        updateProgressReadout();
      }

      if (camGoal.active && camera && controls) {
        const speed = state.cinemaMode === 'full' ? 4.6 : 9.5;
        const camDt = state.cinemaMode === 'full' ? dt : Math.min(0.25, rawDt);
        const stepOut = advanceSphericalCameraStep(
          camera.position,
          controls.target,
          camGoal.pos,
          camGoal.target,
          camGoal.startPos,
          camGoal.orbitSign,
          camDt,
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
        controls?.update();
        update3DSceneFrame(now * 0.001);
        renderer.render(scene, camera);
        if (state.recording) drawRecordingCompositeFrame();
      } catch (err) {
        webglReady = false;
        webglError = (err && err.message) ? String(err.message) : 'WebGL render loop error';
        showWebGLStatus('error', webglError);
      }
    }
  }

  // --------------------------------------------------------------------------
  // HANGAR CATALOG CONTROLLER & SPA ROUTER (/ <-> /kit/:kitId)
  // --------------------------------------------------------------------------
  const hangarCtrl = createHangarCatalogController({
    rootEl: elViewHangar,
    onEnterKit: (kitId) => navigateToKit(kitId, { pushHistory: true }),
    onAuthClick: handleAuthButtonClick,
    getCloudSessions: () => cloudMeta
  });

  function updateKitSwitcherActiveUI(currentKitId) {
    if (!catalogIndex || !Array.isArray(catalogIndex.kits)) return;
    const entry = catalogIndex.kits.find((k) => k.id === currentKitId) || activeKitCtx?.kit || null;
    if (entry) {
      const displayName = getKitDisplayName(entry);
      const scalePart = entry.scale ? ` (${entry.scale})` : '';
      if (elKitSwitcherLabel) {
        elKitSwitcherLabel.textContent = `${displayName}${scalePart}`.trim();
      }
      if (elKitSwitcher) {
        elKitSwitcher.title = `${entry.brand || ''} • ${displayName}${scalePart} — Nhấn để chuyển kit`.replace(/^•\s*/, '').trim();
      }
      if (elKitSwitcherDot) {
        elKitSwitcherDot.style.backgroundColor = sanitizeHexColor(entry.accentColor, '#E5482B');
      }
    }
    if (elKitSwitcherPopover) {
      elKitSwitcherPopover.querySelectorAll('[data-switch-kit]').forEach((btn) => {
        const active = btn.getAttribute('data-switch-kit') === currentKitId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
    }
  }

  function populateKitSwitcher(indexData, currentKitId = null) {
    if (!elKitSwitcherPopover || !indexData || !Array.isArray(indexData.kits)) return;
    elKitSwitcherPopover.innerHTML = indexData.kits
      .map((k) => {
        const active = k.id === currentKitId;
        const has3D = Boolean(k.modelUrl);
        return `<button type="button" class="kit-switch-opt ${active ? 'is-active' : ''}" role="option" data-switch-kit="${escapeHtml(k.id)}" data-kit-option="${escapeHtml(k.id)}" aria-selected="${active}">
          <span class="kit-switch-opt-left">
            <span class="kit-switcher-dot" style="background-color:${sanitizeHexColor(k.accentColor, '#E5482B')}" aria-hidden="true"></span>
            <span class="kit-switch-opt-text">
              <span class="kit-switch-opt-name">${escapeHtml(getKitDisplayName(k))}</span>
              <span class="kit-switch-opt-sub">${escapeHtml(k.brand)} • ${escapeHtml(k.scale)}</span>
            </span>
          </span>
          <span class="kit-switch-opt-right">
            <span class="kit-switch-opt-mode ${has3D ? 'is-glb' : 'is-2d'}">${has3D ? '3D GLB' : '2D Only'}</span>
            <span class="kit-switch-opt-steps">${escapeHtml(k.totalSteps)} bước</span>
          </span>
        </button>`;
      })
      .join('');
    if (currentKitId) updateKitSwitcherActiveUI(currentKitId);
  }

  function showHangarView({ replacePath = false, toastMsg = '' } = {}) {
    ++routeNavSeq;
    pendingKitId = null;
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    if (state.recording) stopCanvasVideoRecording();
    closeStudioPopover();
    closeKitSwitcherPopover();
    closeHeaderProgressPopover();
    closeMobileDrawers();
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    disconnect2DObservers();
    state.pdf2dBuilt = false;
    state.active2DZoomStepId = null;
    if (elPdf2dStack) elPdf2dStack.innerHTML = '';
    if (elPdf2dOutline) elPdf2dOutline.innerHTML = '';
    if (elPdf2dIndicator) elPdf2dIndicator.textContent = '';

    activeRoute = 'hangar';
    if (elViewWorkshop) elViewWorkshop.hidden = true;
    if (elViewHangar) elViewHangar.hidden = false;
    document.title = 'Mecha Studio — Kho Mô Hình 3D & Sách 2D Đa Hãng';

    if (replacePath && window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }

    hangarCtrl.refreshProgress();
    if (toastMsg) showToast(toastMsg);
  }

  async function enterWorkshopForKit(kitId, { pushHistory = false, replaceHistory = false } = {}) {
    const navToken = ++routeNavSeq;
    const entry = catalogIndex?.kits?.find((k) => k.id === kitId) || null;
    if (!entry) {
      pendingKitId = null;
      showHangarView({
        replacePath: true,
        toastMsg: `Không tìm thấy bộ kit "${kitId}" — đã quay về Hangar.`
      });
      return;
    }

    pendingKitId = entry.id;

    // Close modals/popovers & stop active playback before loading new kit
    if (state.cinemaMode) stopCinemaMode({ skipStageRestore: true });
    if (state.recording) stopCanvasVideoRecording();
    closeStudioPopover();
    closeKitSwitcherPopover();
    closeHeaderProgressPopover();
    closeMobileDrawers();
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());

    activeRoute = 'workshop';
    if (elViewHangar) elViewHangar.hidden = true;
    if (elViewWorkshop) elViewWorkshop.hidden = false;

    const targetPath = `/kit/${encodeURIComponent(entry.id)}`;
    if (pushHistory && window.location.pathname !== targetPath) {
      window.history.pushState({ kitId: entry.id }, '', targetPath);
    } else if (replaceHistory && window.location.pathname !== targetPath) {
      window.history.replaceState({ kitId: entry.id }, '', targetPath);
    }

    if (entry.modelUrl) {
      showWebGLStatus('loading', '', entry);
    } else {
      showWebGLStatus('2d-only', '', entry);
    }

    let kitData;
    try {
      kitData = await fetchKitData(entry.id, entry);
    } catch (err) {
      if (navToken !== routeNavSeq) return;
      pendingKitId = null;
      showHangarView({
        replacePath: true,
        toastMsg: `Không thể tải dữ liệu kit "${getKitDisplayName(entry)}" (${err?.message || 'lỗi mạng'}).`
      });
      return;
    }
    if (navToken !== routeNavSeq) return;

    if (typeof kitData.diagramsPath === 'string' && kitData.diagramsPath.trim()) {
      const diagramPack = await fetchKit2DDiagrams(kitData);
      if (navToken !== routeNavSeq) return;
      if (diagramPack) {
        registerKit2DArtwork(kitData.id, diagramPack);
      }
    }

    pendingKitId = null;

    const ctx = buildKitRuntimeContext(kitData);
    activeKitCtx = ctx;

    // Reset active tab only when coming fresh from Hangar; route 2D-Only kits to Sách 2D by default!
    const prevTab = state.activeTab;
    const has3DGLB = activeKitHas3DGLB(ctx);
    hydrateKitLocalState(ctx);
    disconnect2DObservers();
    if (elPdf2dStack) elPdf2dStack.innerHTML = '';
    if (elPdf2dOutline) elPdf2dOutline.innerHTML = '';
    if (elPdf2dIndicator) elPdf2dIndicator.textContent = '';
    state.active2DZoomStepId = null;
    if (!has3DGLB) {
      state.activeTab = prevTab === 'runners' ? 'runners' : 'manual2d';
    } else {
      state.activeTab = prevTab || 'studio';
    }
    applyWorkshopUrlParams(ctx);

    // Update dynamic kit branding & titles (ZERO RX-93 leaks!)
    const kitTitle = getKitDisplayName(ctx.kit, ctx.id);
    document.title = `${kitTitle} (${ctx.kit.brand || 'Mecha'} ${ctx.kit.scale || ''}) — Mecha Studio`.trim();
    updateKitSwitcherActiveUI(ctx.id);
    if (elRunnersTabTitle) {
      elRunnersTabTitle.textContent = `Kho Vỉ & Kiểm Hộp — ${kitTitle} (${ctx.validPlasticRunnerSet.size} Vỉ${ctx.validExtraSet.size ? ` + ${ctx.validExtraSet.size} Phụ Kiện` : ''})`;
    }
    if (elRunnersTabLead) {
      elRunnersTabLead.textContent = `Đối chiếu ${ctx.runnerCards.length} mục khi mở hộp ${ctx.kit.brand || ''} ${kitTitle}; tick kiểm hộp độc lập hoàn toàn với trạng thái đã cắt hết khi lắp.`;
    }
    if (elNotesInput) elNotesInput.value = state.notes;
    if (elRunnerSearchInput) elRunnerSearchInput.value = '';

    // Update verified color swatches in #studioOptionsPopover dynamically for the active kit
    const swWrap = document.getElementById('verifiedColorSwatches');
    if (swWrap) {
      const sws = buildVerifiedSwatchesForKit(ctx).slice(0, 3);
      swWrap.innerHTML = sws
        .map((s) => `<span class="mech-swatch" style="background:${sanitizeHexColor(s.hex, '#CBD5E1')}"></span>`)
        .join('');
    }
    const lblVer = document.getElementById('colorVerifiedLabel');
    if (lblVer) {
      lblVer.textContent = ctx.isRx93 ? 'Sơn GK' : 'Màu chuẩn';
    }

    // Apply any already-loaded Cloud session for this kit
    if (cloudMeta.user && !isForbiddenKey(ctx.id) && hasOwn(cloudMeta.sessionsByKitId, ctx.id)) {
      applyCloudSessionToActiveKit(cloudMeta.sessionsByKitId[ctx.id]);
    } else {
      state.sessionDocId = null;
    }

    // Ensure Steps Drawer starts collapsed on boot/kit enter
    setStepsDrawerOpen(false, { skipRender: true });

    // Lazily initialize WebGL2 and build the active kit's 3D model (or 2D-Only guard)
    ensureWebGLEngineInitialized();
    rebuild3DModelForActiveKit();
    mountDebugHook();

    // Sync all Workshop UI panels cleanly
    renderTimelineSidebar();
    renderActiveStepDetails();
    renderRunnerStrategyAccordion();
    renderRunnerCardsGrid();
    updateHeaderProgressKPIs();
    syncWorkshopSwitchesUI();
    renderWorkshopExplainBar(state.explainTopic, { skipViewportSync: true });

    if (!has3DGLB) {
      showWebGLStatus('2d-only', '', ctx.kit);
      switchMainTab(state.activeTab, { skipAutoScroll: state.activeTab !== 'manual2d' });
    } else if (webglReady && renderer) {
      handleResize();
      if (state.stageMode === 'decal_pass') {
        focusCameraOnDecalZone(state.activeDecalZone, true);
      } else {
        focusCameraForCurrentStep(true);
      }
      prepare3DForActiveItem();
      switchMainTab(state.activeTab, { skipAutoScroll: state.activeTab !== 'manual2d' });
      if (webglReady) {
        hideWebGLStatus();
      }
    } else {
      showWebGLStatus('error', webglError || 'Trình duyệt không hỗ trợ WebGL');
      switchMainTab(state.activeTab);
    }
  }

  function navigateToKit(kitId, { pushHistory = true, targetTab = null } = {}) {
    const entry = catalogIndex?.kits?.find((k) => k.id === kitId) || null;
    if (targetTab) {
      state.activeTab = targetTab;
    } else if (entry && entry.modelUrl) {
      state.activeTab = activeRoute === 'workshop' ? state.activeTab : 'studio';
    } else {
      state.activeTab = 'manual2d';
    }
    return enterWorkshopForKit(kitId, { pushHistory });
  }

  function navigateToHangar({ pushHistory = true } = {}) {
    if (pushHistory && window.location.pathname !== '/') {
      window.history.pushState({ route: 'hangar' }, '', '/');
    }
    showHangarView({ replacePath: false });
  }

  elBtnBackHangar?.addEventListener('click', () => navigateToHangar({ pushHistory: true }));

  elKitSwitcher?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeStudioPopover();
    closeHeaderProgressPopover();
    if (!elKitSwitcherPopover) return;
    const next = !elKitSwitcherPopover.classList.contains('is-open');
    if (!next) {
      closeKitSwitcherPopover();
      return;
    }
    const r = elKitSwitcher.getBoundingClientRect();
    elKitSwitcherPopover.style.top = `${Math.round(r.bottom + 6)}px`;
    elKitSwitcherPopover.style.left = `${Math.max(10, Math.min(window.innerWidth - 346, Math.round(r.left)))}px`;
    elKitSwitcherPopover.classList.add('is-open');
    elKitSwitcherPopover.setAttribute('aria-hidden', 'false');
    elKitSwitcher.setAttribute('aria-expanded', 'true');
  });

  elKitSwitcherPopover?.addEventListener('click', (e) => {
    const opt = e.target.closest('[data-switch-kit]');
    if (!opt) return;
    const nextId = opt.getAttribute('data-switch-kit');
    closeKitSwitcherPopover();
    if (nextId && (nextId !== activeKitCtx?.id || pendingKitId !== null)) {
      navigateToKit(nextId, { pushHistory: true });
    }
  });

  function parseRouteFromLocation() {
    let path = String(window.location.pathname || '/');
    while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    const m = path.match(/^\/kit\/([^/]+)/);
    if (m && m[1]) {
      try {
        return { route: 'workshop', kitId: decodeURIComponent(m[1]) };
      } catch {
        return { route: 'workshop', kitId: m[1] };
      }
    }
    return { route: 'hangar', kitId: null };
  }

  window.addEventListener('popstate', () => {
    const parsed = parseRouteFromLocation();
    if (parsed.route === 'workshop' && parsed.kitId) {
      enterWorkshopForKit(parsed.kitId, { pushHistory: false });
    } else {
      showHangarView({ replacePath: false });
    }
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => syncTabSlider());
  }

  // Initial App Bootstrap: Fetch /kits/index.json -> Route to `/` Hangar or `/kit/:kitId` Workshop
  (async function initSpa() {
    try {
      catalogIndex = await fetchKitIndex();
      populateKitSwitcher(catalogIndex);
      const urlParams = new URLSearchParams(window.location.search || '');
      const initialBrand = urlParams.get('brand') || null;
      hangarCtrl.setCatalog(catalogIndex, { initialBrand });
      startCloudSubscription();

      const parsed = parseRouteFromLocation();
      if (parsed.route === 'workshop' && parsed.kitId) {
        await enterWorkshopForKit(parsed.kitId, { pushHistory: false });
      } else {
        showHangarView({ replacePath: false });
      }
    } catch (err) {
      showHangarView({
        replacePath: false,
        toastMsg: `Không thể tải danh mục kit (${err?.message || 'lỗi mạng'}).`
      });
    }
  })();

  window.addEventListener('beforeunload', () => {
    if (webglEngineInitialized && gundamRoot) {
      try { disposeModelRoot(gundamRoot); } catch { /* ignore */ }
    }
  });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  bootStudioApp();
}
