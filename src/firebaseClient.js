import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Normalize 127.0.0.1 to localhost so Firebase Auth pre-authorized domain works cleanly
if (
  typeof window !== 'undefined' &&
  window.location &&
  window.location.hostname === '127.0.0.1' &&
  typeof window.location.replace === 'function'
) {
  const u = new URL(window.location.href);
  u.hostname = 'localhost';
  window.location.replace(u.toString());
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const DEFAULT_KIT_ID = 'rx93-nu-verka';
export const LEGACY_RX93_PREFIX = 'rx93';
export const DEFAULT_RX93_KIT_NAME = 'RX-93 ν Gundam (Double Fin Funnel Ver.)';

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

export const KIT_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,47}[a-z0-9]$/;
const FORBIDDEN_KIT_SLUGS = new Set(['__proto__', 'constructor', 'prototype']);
export const SAFE_STEP_ID_RE = /^[A-Za-z0-9_-]{1,32}$/;
export const SAFE_RUNNER_ID_RE = /^[A-Za-z0-9_-]{1,24}$/;

export const MULTI_KIT_RULES_PENDING_MESSAGE =
  'Đã lưu cục bộ vào máy • Đồng bộ Cloud đa kit sẽ kích hoạt ngay sau khi cập nhật firestore.rules';

const RX93_TRAILER_OPEN = '<!--rx93:{';
const KIT_TRAILER_OPEN = '<!--kit:{';
const TRAILER_CLOSE = '}-->';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

export const RX93_VALID_STEP_IDS = new Set([
  'WAVE-1', 'WAVE-2', 'WAVE-3', 'WAVE-4',
  '1-1', '1-2', '1-3',
  '2-1', '2-2', '2-3', '2-4', '2-5', '2-6', '2-7', '2-8', '2-9', '2-10',
  '3-2', '3-3', '3-4', '3-5', '3-6', '3-7', '3-8', '3-9', '3-10', '3-11', '3-12', '3-13', '3-14', '3-15', '3-16',
  '4-1', '4-2', '4-3', '4-4', '4-5', '4-6', '4-7', '4-8', '4-9', '4-10',
  '5-1', '5-2', '5-3', '5-4', '5-5', '5-6', '5-7', '5-8', '5-9', '5-10', '5-11', '5-12', '5-13', '5-14',
  '6-1', '6-2', '6-3', '6-4', '6-5', '6-6', '6-7', '6-8', '6-9', '6-10', '6-11', '6-12',
  '7-1', '7-2', '7-3', '7-4', '7-5', '7-6', '7-7', '7-8',
  '8-1', '8-2', '8-3', '8-4', '8-5', '8-6',
  '9-1',
  '10-1', '10-2', '10-3', '10-4', '10-5', '10-6', '10-7',
  '11-1', '11-2', '11-3', '11-4', '11-5', '11-6', '11-7',
  '12-1', '12-2', '12-3'
]);

export const RX93_VALID_RUNNER_IDS = new Set([
  'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9',
  'B1', 'B2', 'B3', 'B4',
  'C1', 'C2', 'C3', 'C4', 'C5', 'C6',
  'D1', 'D2', 'D3',
  'E1', 'E2', 'E3', 'E4', 'E5', 'E6',
  'F1', 'F2', 'F3',
  'G1', 'G2', 'G3', 'G4', 'G5', 'G6'
]);

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

// ============================================================================
// PURE MULTI-KIT HELPERS & PAYLOAD SANITIZERS
// ============================================================================

function ensureWellFormedUtf16(str) {
  if (typeof str !== 'string') return '';
  return typeof str.toWellFormed === 'function'
    ? str.toWellFormed()
    : str.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
}

export function safeSliceUtf16(str, maxUnits) {
  if (typeof str !== 'string') return '';
  const wellFormed = ensureWellFormedUtf16(str);
  if (wellFormed.length <= maxUnits) return wellFormed;
  if (maxUnits <= 0) return '';
  let end = maxUnits;
  const lastCode = wellFormed.charCodeAt(end - 1);
  if (lastCode >= 0xD800 && lastCode <= 0xDBFF) {
    end -= 1;
  }
  return wellFormed.slice(0, end);
}

function findFinalNotesTrailer(rawNotes) {
  if (typeof rawNotes !== 'string' || rawNotes.length === 0) return null;
  const trimmedEnd = rawNotes.trimEnd();
  if (!trimmedEnd.endsWith(TRAILER_CLOSE)) return null;

  const lastRx93 = trimmedEnd.lastIndexOf(RX93_TRAILER_OPEN);
  const lastKit = trimmedEnd.lastIndexOf(KIT_TRAILER_OPEN);
  const markerStart = Math.max(lastRx93, lastKit);
  if (markerStart === -1) return null;

  const openLen = markerStart === lastRx93 ? RX93_TRAILER_OPEN.length : KIT_TRAILER_OPEN.length;
  const closeIdx = trimmedEnd.length - TRAILER_CLOSE.length;
  if (closeIdx < markerStart + openLen) return null;

  const firstCloseAfterMarker = trimmedEnd.indexOf('-->', markerStart + openLen);
  if (firstCloseAfterMarker !== trimmedEnd.length - 3) return null;

  const hasLeadingNewline = markerStart > 0 && trimmedEnd.charCodeAt(markerStart - 1) === 10;
  const stripStart = hasLeadingNewline ? markerStart - 1 : markerStart;
  const compactTrailer = trimmedEnd.slice(markerStart);

  return {
    stripStart,
    markerStart,
    hasLeadingNewline,
    compactTrailer
  };
}

function sanitizeNotesField(rawNotes, maxLen = 1000) {
  if (typeof rawNotes !== 'string') return '';
  const wellFormedNotes = ensureWellFormedUtf16(rawNotes);
  if (wellFormedNotes.length <= maxLen) return wellFormedNotes;

  const trailer = findFinalNotesTrailer(wellFormedNotes);
  if (trailer) {
    const { stripStart, hasLeadingNewline, compactTrailer } = trailer;
    if (compactTrailer.length <= maxLen) {
      const prose = wellFormedNotes.slice(0, stripStart);
      if (!prose) {
        return compactTrailer;
      }
      const sep = hasLeadingNewline ? '\n' : '';
      const budget = maxLen - sep.length - compactTrailer.length;
      if (budget > 0) {
        return `${safeSliceUtf16(prose, budget)}${sep}${compactTrailer}`;
      }
      return compactTrailer;
    }
  }

  return safeSliceUtf16(wellFormedNotes, maxLen);
}

export function isPermissionDeniedError(err) {
  if (!err) return false;
  const code = typeof err.code === 'string' ? err.code.toLowerCase() : '';
  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return true;
  }
  const msg = String(err.message || err).toLowerCase();
  return (
    msg.includes('permission-denied') ||
    msg.includes('permission_denied') ||
    msg.includes('missing or insufficient permissions')
  );
}

export function normalizeKitId(kitId) {
  if (kitId == null || kitId === '') return DEFAULT_KIT_ID;
  if (typeof kitId !== 'string') return null;
  const lower = kitId.trim().toLowerCase();
  if (lower === '' || FORBIDDEN_KIT_SLUGS.has(lower)) return null;
  if (lower === LEGACY_RX93_PREFIX || lower === DEFAULT_KIT_ID) {
    return DEFAULT_KIT_ID;
  }
  if (KIT_SLUG_RE.test(lower)) {
    return lower;
  }
  return null;
}

export function isLegacyRx93Kit(kitId) {
  return normalizeKitId(kitId) === DEFAULT_KIT_ID;
}

export function getSessionDocId(kitId, uid) {
  if (typeof uid !== 'string' || uid.length === 0 || uid.trim() !== uid || uid.length > 128) {
    throw new Error('Invalid Firebase UID for session document ID');
  }
  const normKitId = normalizeKitId(kitId);
  if (!normKitId) {
    throw new Error(`Invalid kitId slug: "${kitId}"`);
  }
  const prefix = normKitId === DEFAULT_KIT_ID ? LEGACY_RX93_PREFIX : normKitId;
  const sessionId = `${prefix}_${uid}`;
  if (sessionId.length > 128) {
    throw new RangeError(`Session document ID exceeds 128 chars (${sessionId.length})`);
  }
  return sessionId;
}

export function parseKitIdFromSessionDocId(sessionDocId, uid) {
  if (typeof sessionDocId !== 'string' || sessionDocId.length < 3 || sessionDocId.length > 128) {
    return null;
  }

  let rawPrefix = '';
  if (typeof uid === 'string' && uid.length > 0) {
    if (uid.trim() !== uid) {
      return null;
    }
    const suffix = `_${uid}`;
    if (!sessionDocId.endsWith(suffix) || sessionDocId.length <= suffix.length) {
      return null;
    }
    rawPrefix = sessionDocId.slice(0, sessionDocId.length - suffix.length);
  } else {
    const sep = sessionDocId.indexOf('_');
    if (sep <= 0 || sep >= sessionDocId.length - 1) {
      return null;
    }
    const rawUid = sessionDocId.slice(sep + 1);
    if (rawUid.trim() !== rawUid) {
      return null;
    }
    rawPrefix = sessionDocId.slice(0, sep);
  }

  if (rawPrefix === LEGACY_RX93_PREFIX || rawPrefix === DEFAULT_KIT_ID) {
    return DEFAULT_KIT_ID;
  }
  if (!FORBIDDEN_KIT_SLUGS.has(rawPrefix) && KIT_SLUG_RE.test(rawPrefix)) {
    return rawPrefix;
  }
  return null;
}

export function normalizeKitSessionsSnapshot(snapOrDocs, uid) {
  const rawDocs = Array.isArray(snapOrDocs)
    ? snapOrDocs
    : (snapOrDocs && Array.isArray(snapOrDocs.docs) ? snapOrDocs.docs : []);

  const sessionsByKitId = {};
  const docIdsByKitId = {};

  for (const docSnap of rawDocs) {
    if (!docSnap || typeof docSnap !== 'object') continue;
    const id = typeof docSnap.id === 'string' ? docSnap.id : '';
    if (!id) continue;

    const rawData = typeof docSnap.data === 'function' ? docSnap.data() : docSnap;
    if (!rawData || typeof rawData !== 'object') continue;

    if (typeof uid === 'string' && uid.length > 0 && rawData.ownerId != null && rawData.ownerId !== uid) {
      continue;
    }

    const kitId = parseKitIdFromSessionDocId(id, uid);
    if (!kitId || FORBIDDEN_KIT_SLUGS.has(kitId)) continue;

    const normalizedDoc = { ...rawData, id, kitId };
    if (Object.prototype.hasOwnProperty.call(sessionsByKitId, kitId)) {
      let canonicalId = null;
      if (typeof uid === 'string' && uid.length > 0) {
        try {
          canonicalId = getSessionDocId(kitId, uid);
        } catch {
          canonicalId = null;
        }
      }
      if (canonicalId && id === canonicalId) {
        Object.defineProperty(sessionsByKitId, kitId, {
          value: normalizedDoc,
          writable: true,
          enumerable: true,
          configurable: true
        });
        Object.defineProperty(docIdsByKitId, kitId, {
          value: id,
          writable: true,
          enumerable: true,
          configurable: true
        });
      }
    } else {
      Object.defineProperty(sessionsByKitId, kitId, {
        value: normalizedDoc,
        writable: true,
        enumerable: true,
        configurable: true
      });
      Object.defineProperty(docIdsByKitId, kitId, {
        value: id,
        writable: true,
        enumerable: true,
        configurable: true
      });
    }
  }

  return {
    sessionsByKitId,
    docIdsByKitId,
    sessions: Object.values(sessionsByKitId)
  };
}

function toFilteredAllowSet(rawSet, tokenRe) {
  if (!rawSet) return null;
  const arr = rawSet instanceof Set ? Array.from(rawSet) : (Array.isArray(rawSet) ? rawSet : null);
  if (!arr) return null;
  const out = new Set();
  for (const v of arr) {
    if (typeof v === 'string' && tokenRe.test(v)) {
      out.add(v);
    }
  }
  return out;
}

function sanitizeTokenList(rawList, predicate, maxItems, maxJoinedChars) {
  const arr = rawList instanceof Set ? Array.from(rawList) : (Array.isArray(rawList) ? rawList : []);
  const out = [];
  const seen = new Set();
  let joinedLen = 0;

  for (const item of arr) {
    if (typeof item !== 'string') continue;
    if (seen.has(item)) continue;
    if (!predicate(item)) continue;
    if (out.length >= maxItems) break;
    if (joinedLen + item.length > maxJoinedChars) break;
    seen.add(item);
    out.push(item);
    joinedLen += item.length;
  }

  return out;
}

export function sanitizeBuildSessionPayload(payload = {}, options = {}) {
  const safePayload = isPlainObject(payload) ? payload : {};
  const safeOpts = isPlainObject(options) ? options : {};

  const rawKitId = safeOpts.kitId !== undefined ? safeOpts.kitId : safePayload.kitId;
  const normKitId = normalizeKitId(rawKitId);
  if (!normKitId) {
    throw new Error(`Invalid kitId for build session payload: "${rawKitId}"`);
  }

  const rawOwner = safeOpts.uid !== undefined ? safeOpts.uid : safePayload.ownerId;
  let ownerId = '';
  if (rawOwner !== undefined && rawOwner !== null && rawOwner !== '') {
    if (typeof rawOwner !== 'string' || rawOwner.trim() !== rawOwner || rawOwner.length > 128) {
      if (safeOpts.uid !== undefined) {
        throw new Error('Invalid Firebase UID for build session payload');
      }
      ownerId = '';
    } else {
      ownerId = rawOwner;
    }
  }

  const routeMode = safePayload.routeMode === 'orig' ? 'orig' : 'smart';
  const notes = sanitizeNotesField(safePayload.notes, 1000);

  const makeTs = () => {
    if (typeof safeOpts.timestampFactory === 'function') {
      return safeOpts.timestampFactory();
    }
    if (safeOpts.timestampFactory !== undefined) {
      return safeOpts.timestampFactory;
    }
    return serverTimestamp();
  };

  let kitName;
  let currentStep;
  let completedSteps;
  let completedRunners;

  if (normKitId === DEFAULT_KIT_ID) {
    // Strict RX-93 live firestore.rules enforcement (never relaxed by custom options!)
    const rawName = safeOpts.kitName !== undefined ? safeOpts.kitName : safePayload.kitName;
    const trimmedName = typeof rawName === 'string' ? rawName.trim() : '';
    kitName = safeSliceUtf16(trimmedName, 160) || DEFAULT_RX93_KIT_NAME;

    const rawStep = typeof safePayload.currentStep === 'string' ? safePayload.currentStep : '';
    currentStep = RX93_VALID_STEP_IDS.has(rawStep) ? rawStep : '1-1';

    completedSteps = sanitizeTokenList(
      safePayload.completedSteps,
      (s) => RX93_VALID_STEP_IDS.has(s),
      100,
      700
    );
    completedRunners = sanitizeTokenList(
      safePayload.completedRunners,
      (r) => RX93_VALID_RUNNER_IDS.has(r),
      37,
      200
    );
  } else {
    const rawName = safeOpts.kitName !== undefined ? safeOpts.kitName : safePayload.kitName;
    const trimmedName = typeof rawName === 'string' ? rawName.trim() : '';
    kitName = safeSliceUtf16(trimmedName, 160) || normKitId;

    const validStepsSet = toFilteredAllowSet(safeOpts.validStepIds, SAFE_STEP_ID_RE);
    const validRunnersSet = toFilteredAllowSet(safeOpts.validRunnerIds, SAFE_RUNNER_ID_RE);

    const isStepValid = (s) => SAFE_STEP_ID_RE.test(s) && (!validStepsSet || validStepsSet.has(s));
    const isRunnerValid = (r) =>
      SAFE_RUNNER_ID_RE.test(r) && (!validRunnersSet || validRunnersSet.has(r));

    let fallbackStep = '1-1';
    if (typeof safeOpts.defaultStep === 'string' && isStepValid(safeOpts.defaultStep)) {
      fallbackStep = safeOpts.defaultStep;
    } else if (validStepsSet && validStepsSet.size > 0) {
      fallbackStep = validStepsSet.values().next().value;
    }

    const rawStep = typeof safePayload.currentStep === 'string' ? safePayload.currentStep : '';
    currentStep = isStepValid(rawStep) ? rawStep : fallbackStep;

    completedSteps = sanitizeTokenList(safePayload.completedSteps, isStepValid, 200, 1400);
    completedRunners = sanitizeTokenList(safePayload.completedRunners, isRunnerValid, 100, 600);
  }

  return {
    ownerId,
    kitName,
    routeMode,
    currentStep,
    completedSteps,
    completedRunners,
    notes,
    createdAt: makeTs(),
    updatedAt: makeTs()
  };
}

export function buildSafeBuildSessionDoc(kitId, uid, payload = {}, options = {}) {
  const normKitId = normalizeKitId(kitId);
  if (!normKitId) {
    throw new Error(`Invalid kitId: "${kitId}"`);
  }
  const sessionId = getSessionDocId(normKitId, uid);
  const createDoc = sanitizeBuildSessionPayload(payload, {
    ...options,
    kitId: normKitId,
    uid
  });

  const mutableFields = {
    kitName: createDoc.kitName,
    routeMode: createDoc.routeMode,
    currentStep: createDoc.currentStep,
    completedSteps: createDoc.completedSteps,
    completedRunners: createDoc.completedRunners,
    notes: createDoc.notes,
    updatedAt: createDoc.updatedAt
  };

  return {
    kitId: normKitId,
    sessionId,
    createDoc,
    mutableFields
  };
}

// ============================================================================
// FIREBASE ADAPTER & RUNTIME AUTH / FIRESTORE OPERATIONS
// ============================================================================

export function handleFirestoreError(error, operationType, path, userOverride) {
  const u = userOverride !== undefined ? userOverride : auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u ? u.uid : null,
      email: u ? u.email : null,
      emailVerified: u ? u.emailVerified : null,
      isAnonymous: u ? u.isAnonymous : null,
      tenantId: u ? u.tenantId : null,
      providerInfo:
        u && Array.isArray(u.providerData)
          ? u.providerData.map((p) => ({ providerId: p.providerId, email: p.email }))
          : []
    }
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function ensureGoogleSignedIn(adapter) {
  if (adapter && typeof adapter.ensureGoogleSignedIn === 'function') {
    return adapter.ensureGoogleSignedIn();
  }
  if (auth.currentUser) return auth.currentUser;
  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(auth, provider);
  return res.user;
}

export async function signOutUser(adapter) {
  if (adapter && typeof adapter.signOut === 'function') {
    await adapter.signOut();
    return;
  }
  await signOut(auth);
}

function createDefaultFirebaseAdapter() {
  return {
    getCurrentUser: () => auth.currentUser,
    ensureGoogleSignedIn: () => ensureGoogleSignedIn(),
    signOut: () => signOutUser(),
    onAuthStateChanged: (cb) => onAuthStateChanged(auth, cb),
    subscribeOwnerSessions: (uid, onNext, onError) => {
      const q = query(collection(db, 'buildSessions'), where('ownerId', '==', uid));
      return onSnapshot(q, onNext, onError);
    },
    getSessionExists: async (sessionId) => {
      const ref = doc(db, 'buildSessions', sessionId);
      const snap = await getDoc(ref);
      return snap.exists();
    },
    createSession: async (sessionId, createDoc) => {
      const ref = doc(db, 'buildSessions', sessionId);
      await setDoc(ref, createDoc);
    },
    updateSession: async (sessionId, mutableFields) => {
      const ref = doc(db, 'buildSessions', sessionId);
      await updateDoc(ref, mutableFields);
    },
    serverTimestamp: () => serverTimestamp()
  };
}

function resolveAdapter(customAdapter) {
  const base = createDefaultFirebaseAdapter();
  return isPlainObject(customAdapter) ? { ...base, ...customAdapter } : base;
}

export function subscribeUserBuildSession(onUserAndData, onErrorCallback, options = {}) {
  let errCb = onErrorCallback;
  let opts = options;
  if (isPlainObject(onErrorCallback)) {
    opts = onErrorCallback;
    errCb = null;
  }
  const safeOpts = isPlainObject(opts) ? opts : {};
  const adapter = resolveAdapter(safeOpts.adapter);
  const rawKitOpt = safeOpts.kitId !== undefined ? safeOpts.kitId : safeOpts.activeKitId;
  const activeKitId =
    rawKitOpt === undefined || rawKitOpt === null || rawKitOpt === ''
      ? DEFAULT_KIT_ID
      : normalizeKitId(rawKitOpt);

  let disposed = false;
  let snapGen = 0;
  let unsubSnap = null;
  let unsubAuth = null;

  unsubAuth = adapter.onAuthStateChanged((user) => {
    if (disposed) return;

    snapGen += 1;
    if (unsubSnap) {
      const prevUnsubSnap = unsubSnap;
      unsubSnap = null;
      prevUnsubSnap();
    }
    if (disposed) return;

    if (!user) {
      onUserAndData(null, null, {
        activeKitId,
        sessionsByKitId: {},
        docIdsByKitId: {},
        sessions: []
      });
      return;
    }

    const myGen = snapGen;
    const nextUnsubSnap = adapter.subscribeOwnerSessions(
      user.uid,
      (snap) => {
        if (disposed || myGen !== snapGen) return;
        const normalized = normalizeKitSessionsSnapshot(snap, user.uid);
        const activeSession =
          activeKitId !== null &&
          Object.prototype.hasOwnProperty.call(normalized.sessionsByKitId, activeKitId)
            ? normalized.sessionsByKitId[activeKitId]
            : null;
        onUserAndData(user, activeSession, {
          activeKitId,
          sessionsByKitId: normalized.sessionsByKitId,
          docIdsByKitId: normalized.docIdsByKitId,
          sessions: normalized.sessions
        });
      },
      (err) => {
        if (disposed || myGen !== snapGen) return;
        try {
          handleFirestoreError(err, OperationType.LIST, 'buildSessions', user);
        } catch (e) {
          if (!disposed && myGen === snapGen && typeof errCb === 'function') errCb(e);
        }
      }
    );

    if (disposed || myGen !== snapGen) {
      if (typeof nextUnsubSnap === 'function') {
        nextUnsubSnap();
      }
      return;
    }
    unsubSnap = nextUnsubSnap;
  });

  if (disposed && typeof unsubAuth === 'function') {
    const authCleanup = unsubAuth;
    unsubAuth = null;
    authCleanup();
  }

  return () => {
    if (disposed) return;
    disposed = true;
    snapGen += 1;
    if (unsubSnap) {
      const snapCleanup = unsubSnap;
      unsubSnap = null;
      snapCleanup();
    }
    if (typeof unsubAuth === 'function') {
      const authCleanup = unsubAuth;
      unsubAuth = null;
      authCleanup();
    }
  };
}

export async function saveBuildSessionProgress(...args) {
  let rawKitId;
  let payload;
  let existingDocId = null;
  let opts = {};
  let legacyReturnMode = false;

  if (typeof args[0] === 'string') {
    // Positional multi-kit form: (kitId, payload, existingDocIdOrOptions, maybeOptions)
    rawKitId = args[0];
    payload = isPlainObject(args[1]) ? args[1] : {};
    if (isPlainObject(args[2])) {
      opts = args[2];
    } else {
      existingDocId = args[2] ?? null;
      opts = isPlainObject(args[3]) ? args[3] : {};
    }
    legacyReturnMode = Boolean(opts.legacyReturn);
  } else {
    // Legacy 2-arg form (payload, existingDocId) or extended (payload, existingDocId, options) / (payload, options)
    payload = isPlainObject(args[0]) ? args[0] : {};
    let isPureTwoArg = false;
    if (isPlainObject(args[1])) {
      opts = args[1];
    } else {
      existingDocId = args[1] ?? null;
      if (isPlainObject(args[2])) {
        opts = args[2];
      } else {
        isPureTwoArg = args[2] === undefined;
      }
    }
    rawKitId = opts.kitId !== undefined ? opts.kitId : payload.kitId;
    const tentativeNorm = normalizeKitId(rawKitId);
    legacyReturnMode =
      opts.legacyReturn !== undefined
        ? Boolean(opts.legacyReturn)
        : (isPureTwoArg && tentativeNorm === DEFAULT_KIT_ID);
  }

  const resolvedKitId = normalizeKitId(rawKitId);
  if (!resolvedKitId) {
    throw new Error(`Invalid kitId for saveBuildSessionProgress: "${rawKitId}"`);
  }

  const adapter = resolveAdapter(opts.adapter);

  // Keep Google sign-in outside Firestore try/catch so popup/auth errors propagate directly to callers
  const user = await adapter.ensureGoogleSignedIn();

  const { sessionId, createDoc, mutableFields } = buildSafeBuildSessionDoc(
    resolvedKitId,
    user.uid,
    payload,
    {
      ...opts,
      timestampFactory: () => adapter.serverTimestamp()
    }
  );

  let existsAlready = existingDocId === sessionId;
  let currentOp = existsAlready ? OperationType.UPDATE : OperationType.GET;
  try {
    if (!existsAlready) {
      currentOp = OperationType.GET;
      existsAlready = Boolean(await adapter.getSessionExists(sessionId));
    }
    if (existsAlready) {
      currentOp = OperationType.UPDATE;
      await adapter.updateSession(sessionId, mutableFields);
    } else {
      currentOp = OperationType.CREATE;
      await adapter.createSession(sessionId, createDoc);
    }

    if (legacyReturnMode) {
      return sessionId;
    }
    return {
      ok: true,
      synced: true,
      status: 'synced',
      sessionId,
      kitId: resolvedKitId,
      operation: currentOp
    };
  } catch (err) {
    if (!isLegacyRx93Kit(resolvedKitId) && isPermissionDeniedError(err)) {
      console.warn(
        `[firebaseClient] Multi-kit cloud sync deferred for ${sessionId}: permission-denied (local state preserved)`
      );
      return {
        ok: false,
        synced: false,
        status: 'permission_denied_local_only',
        sessionId,
        kitId: resolvedKitId,
        code: 'permission-denied',
        message: MULTI_KIT_RULES_PENDING_MESSAGE
      };
    }

    handleFirestoreError(
      err,
      currentOp,
      `buildSessions/${sessionId}`,
      user
    );
  }
}
