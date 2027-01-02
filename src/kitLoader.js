/**
 * Browser-safe ESM Multi-Kit Catalog Loader & Per-Kit Local Persistence Engine.
 * Zero Node built-in dependencies — runs natively in browsers (esbuild IIFE) and Bun tests.
 */

export const KIT_INDEX_URL = '/kits/index.json';
export const DEFAULT_KIT_ID = 'rx93-nu-verka';
export const STATE_STORAGE_PREFIX = 'mecha_studio_state_v4:';
export const LEGACY_RX93_STORAGE_KEY = 'rx93_studio_state_v3';
export const THEME_STORAGE_KEY = 'mecha_studio_theme_v1';
export const DEFAULT_THEME = 'light';
export const VALID_THEMES = Object.freeze(['light', 'dark']);
export const REQUIRED_CATALOG_FIELDS = Object.freeze([
  'id',
  'brand',
  'origin',
  'name',
  'code',
  'scale',
  'totalSteps',
  'totalRunners',
  'accentColor',
  'dataPath'
]);

const KIT_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const IMAGE_EXT_RE = /\.(?:webp|png|jpe?g|gif|svg|avif)$/i;
const RX93_TRAILER_OPEN = '<!--rx93:{';
const KIT_TRAILER_OPEN = '<!--kit:{';
const TRAILER_CLOSE = '}-->';
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isForbiddenMapKey(key) {
  return FORBIDDEN_KEYS.has(key) || Object.prototype.hasOwnProperty.call(Object.prototype, key);
}

function stripTrailingNotesTrailer(rawNotes) {
  if (typeof rawNotes !== 'string' || rawNotes.length === 0) return '';
  const trimmedEnd = rawNotes.trimEnd();
  if (!trimmedEnd.endsWith(TRAILER_CLOSE)) return rawNotes;

  const lastRx93 = trimmedEnd.lastIndexOf(RX93_TRAILER_OPEN);
  const lastKit = trimmedEnd.lastIndexOf(KIT_TRAILER_OPEN);
  const markerStart = Math.max(lastRx93, lastKit);
  if (markerStart === -1) return rawNotes;

  const openLen = markerStart === lastRx93 ? RX93_TRAILER_OPEN.length : KIT_TRAILER_OPEN.length;
  const closeIdx = trimmedEnd.length - TRAILER_CLOSE.length;
  if (closeIdx < markerStart + openLen) return rawNotes;

  const firstCloseAfterMarker = trimmedEnd.indexOf('-->', markerStart + openLen);
  if (firstCloseAfterMarker !== trimmedEnd.length - 3) return rawNotes;

  const stripStart =
    markerStart > 0 && trimmedEnd.charCodeAt(markerStart - 1) === 10
      ? markerStart - 1
      : markerStart;
  return rawNotes.slice(0, stripStart);
}

const VALID_ROUTE_MODES = new Set(['smart', 'orig']);
const VALID_STAGE_MODES = new Set(['assemble', 'fullkit', 'decal_pass']);
const VALID_DECAL_MODES = new Set(['step', 'none', 'batch_end']);
const VALID_COLOR_MODES = new Set(['verified', 'gray_cad']);
const VALID_XRAY_MODES = new Set(['off', 'ghost', 'frame_only']);

const MAX_LOCAL_NOTES_LEN = 4000;

let _indexCache = null;
let _indexInFlight = null;
const _kitDataCache = new Map();
const _kitInFlight = new Map();
const _kitDiagramsCache = new Map();
const _kitDiagramsInFlight = new Map();

function makeError(message, code, extra = {}) {
  const err = new Error(message);
  err.code = code;
  Object.assign(err, extra);
  return err;
}

function isPlainObject(val) {
  try {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
  } catch {
    return false;
  }
}

const CHECKED_2D_PART_RE = /^[A-Za-z0-9_-]{1,32}:[A-Za-z0-9_-]{1,24}:[A-Za-z0-9_-]{1,16}$/;
const MAX_CHECKED_2D_PARTS = 2000;

function ensureWellFormedUtf16(str) {
  if (typeof str !== 'string') return '';
  return typeof str.toWellFormed === 'function'
    ? str.toWellFormed()
    : str.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
}

function safeSliceUtf16(str, maxUnits) {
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

function makeAbortError(signal) {
  if (signal && signal.reason !== undefined) {
    return signal.reason;
  }
  if (typeof DOMException === 'function') {
    return new DOMException('Aborted', 'AbortError');
  }
  const err = new Error('Aborted');
  err.name = 'AbortError';
  return err;
}

function raceWithSignal(sharedPromise, signal) {
  if (!signal) return sharedPromise;
  if (signal.aborted) {
    sharedPromise.catch(() => {});
    return Promise.reject(makeAbortError(signal));
  }
  let onAbort = null;
  const abortPromise = new Promise((_resolve, reject) => {
    onAbort = () => reject(makeAbortError(signal));
    signal.addEventListener('abort', onAbort, { once: true });
  });
  sharedPromise.catch(() => {});
  return Promise.race([sharedPromise, abortPromise]).finally(() => {
    if (onAbort) {
      signal.removeEventListener('abort', onAbort);
      onAbort = null;
    }
  });
}

function sanitizeChecked2DParts(raw) {
  let iterable = null;
  if (Array.isArray(raw)) {
    iterable = raw;
  } else if (raw instanceof Set) {
    iterable = Array.from(raw);
  } else {
    return [];
  }
  const out = [];
  const seen = new Set();
  for (const item of iterable) {
    if (typeof item !== 'string') continue;
    const s = item.trim();
    if (!s || seen.has(s) || !CHECKED_2D_PART_RE.test(s)) continue;
    if (s.split(':').some((seg) => FORBIDDEN_KEYS.has(seg.toLowerCase()))) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= MAX_CHECKED_2D_PARTS) break;
  }
  return out;
}

function toAllowlistSet(input) {
  if (!input) return null;
  if (input instanceof Set) return input;
  if (Array.isArray(input)) return new Set(input.map((v) => String(v)));
  return null;
}

function sanitizeStringArray(raw, allowSet, maxLen) {
  let iterable = null;
  if (Array.isArray(raw)) {
    iterable = raw;
  } else if (raw instanceof Set) {
    iterable = Array.from(raw);
  } else {
    return [];
  }

  const out = [];
  const seen = new Set();
  for (const item of iterable) {
    if (typeof item !== 'string') continue;
    const s = item.trim();
    if (!s || seen.has(s)) continue;
    if (allowSet && !allowSet.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= maxLen) break;
  }
  return out;
}

function resolveStorage(explicitStorage) {
  if (
    explicitStorage &&
    typeof explicitStorage.getItem === 'function' &&
    typeof explicitStorage.setItem === 'function'
  ) {
    return explicitStorage;
  }
  try {
    if (
      typeof globalThis !== 'undefined' &&
      globalThis.localStorage &&
      typeof globalThis.localStorage.getItem === 'function' &&
      typeof globalThis.localStorage.setItem === 'function'
    ) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveRequestUrl(targetPath, baseUrl = '') {
  if (/^https?:\/\//i.test(targetPath)) {
    return targetPath;
  }
  if (!baseUrl) {
    return targetPath;
  }
  const cleanBase = String(baseUrl).replace(/\/+$/, '');
  const cleanPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  return `${cleanBase}${cleanPath}`;
}

function validateDataPath(rawPath, kitId) {
  if (typeof rawPath !== 'string') {
    throw makeError(`Invalid dataPath for kit "${kitId}"`, 'INVALID_KIT_DATA_PATH', { kitId });
  }
  const trimmed = rawPath.trim();
  const unsafeRe = /(?:^|\/|%2f)(?:\.|%2e)(?:\.|%2e)(?:\/|%2f|$)/i;
  if (
    !trimmed ||
    trimmed.startsWith('//') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    /%2e%2e/i.test(trimmed) ||
    unsafeRe.test(trimmed) ||
    /%5c/i.test(trimmed) ||
    (!trimmed.startsWith('/') && !/^https?:\/\//i.test(trimmed))
  ) {
    throw makeError(`Unsafe dataPath "${rawPath}" for kit "${kitId}"`, 'INVALID_KIT_DATA_PATH', {
      kitId,
      dataPath: rawPath
    });
  }
  const isHttpUrl = /^https?:\/\//i.test(trimmed);
  let dec = trimmed;
  for (let pass = 0; pass < 2; pass++) {
    let next;
    try {
      next = decodeURIComponent(dec);
    } catch {
      throw makeError(`Unsafe dataPath "${rawPath}" for kit "${kitId}"`, 'INVALID_KIT_DATA_PATH', {
        kitId,
        dataPath: rawPath
      });
    }
    if (next === dec) break;
    dec = next;
    if (
      dec.includes('..') ||
      dec.includes('\\') ||
      /(?:^|\/)\.\.(?:\/|$)/.test(dec) ||
      /%2e%2e/i.test(dec) ||
      unsafeRe.test(dec) ||
      /%5c/i.test(dec) ||
      (dec.startsWith('//') && !isHttpUrl) ||
      (!dec.startsWith('/') && !/^https?:\/\//i.test(dec))
    ) {
      throw makeError(`Unsafe dataPath "${rawPath}" for kit "${kitId}"`, 'INVALID_KIT_DATA_PATH', {
        kitId,
        dataPath: rawPath
      });
    }
  }
  return trimmed;
}

function hasValidDiagramSteps(steps) {
  try {
    if (!isPlainObject(steps)) return false;
    for (const k of Object.keys(steps)) {
      const sk = typeof k === 'string' ? k.trim() : '';
      if (!sk || isForbiddenMapKey(sk)) continue;
      const v = steps[k];
      if (isPlainObject(v)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isHtmlContentType(res) {
  const ct = res && res.headers && typeof res.headers.get === 'function'
    ? String(res.headers.get('content-type') || '').toLowerCase()
    : '';
  return ct.includes('text/html');
}

// ============================================================================
// A. HELPER & CACHE MANAGEMENT EXPORTS
// ============================================================================

export function normalizeKitId(kitId) {
  if (typeof kitId !== 'string') {
    throw makeError('Kit ID must be a non-empty string', 'INVALID_KIT_ID', { kitId });
  }
  const trimmed = kitId.trim();
  if (!trimmed || trimmed.includes('..') || !KIT_ID_RE.test(trimmed)) {
    throw makeError(`Invalid kit ID: "${kitId}"`, 'INVALID_KIT_ID', { kitId });
  }
  return trimmed;
}

export function getKitStorageKey(kitId) {
  return `${STATE_STORAGE_PREFIX}${normalizeKitId(kitId)}`;
}

export function resetKitLoaderCache(kitId) {
  if (kitId !== undefined && kitId !== null && kitId !== '') {
    const key = typeof kitId === 'string' ? kitId.trim() : String(kitId);
    _kitDataCache.delete(key);
    _kitInFlight.delete(key);
    _kitDiagramsCache.delete(key);
    _kitDiagramsInFlight.delete(key);
    return;
  }
  _indexCache = null;
  _indexInFlight = null;
  _kitDataCache.clear();
  _kitInFlight.clear();
  _kitDiagramsCache.clear();
  _kitDiagramsInFlight.clear();
}

export function primeKitLoaderCache({ index, kits, diagrams } = {}) {
  if (index && isPlainObject(index) && Array.isArray(index.kits)) {
    _indexCache = index;
  }
  if (kits) {
    const entries = kits instanceof Map ? Array.from(kits.entries()) : Object.entries(kits);
    for (const [id, data] of entries) {
      if (typeof id === 'string' && id.trim() && isPlainObject(data)) {
        _kitDataCache.set(id.trim(), data);
      }
    }
  }
  if (diagrams) {
    let entries = [];
    try {
      entries = diagrams instanceof Map ? Array.from(diagrams.entries()) : Object.entries(diagrams);
    } catch {
      entries = [];
    }
    for (const [id, pack] of entries) {
      try {
        if (typeof id === 'string' && id.trim() && isPlainObject(pack) && hasValidDiagramSteps(pack.steps)) {
          _kitDiagramsCache.set(id.trim(), pack);
        }
      } catch {
        // Safely skip hostile Proxy or throwing-getter diagram entries
      }
    }
  }
}

// ============================================================================
// B. NETWORK LOADERS (fetchKitIndex, fetchKitData)
// ============================================================================

export async function fetchKitIndex(opts = {}) {
  const {
    url = KIT_INDEX_URL,
    baseUrl = '',
    forceRefresh = false,
    fetchImpl = globalThis.fetch,
    signal
  } = isPlainObject(opts) ? opts : {};

  if (signal && signal.aborted) {
    throw makeAbortError(signal);
  }
  if (!forceRefresh && _indexCache) {
    return _indexCache;
  }
  if (!forceRefresh && _indexInFlight) {
    return raceWithSignal(_indexInFlight, signal);
  }
  if (typeof fetchImpl !== 'function') {
    throw makeError('No fetch implementation available', 'KIT_INDEX_FETCH_FAILED', { url });
  }

  const fullUrl = resolveRequestUrl(url, baseUrl);
  const reqOpts = {
    headers: { Accept: 'application/json' }
  };

  let settled = false;
  let promise;
  promise = (async () => {
    try {
      const res = await fetchImpl(fullUrl, reqOpts);
      if (!res || !res.ok) {
        throw makeError(
          `Failed to fetch kit index (${res ? res.status : 'network error'})`,
          'KIT_INDEX_FETCH_FAILED',
          { status: res ? res.status : 0, url: fullUrl }
        );
      }
      if (isHtmlContentType(res)) {
        throw makeError(
          `Expected JSON kit index from ${fullUrl}, received text/html`,
          'KIT_INDEX_INVALID_CONTENT_TYPE',
          { status: res.status, url: fullUrl }
        );
      }

      let data;
      try {
        data = await res.json();
      } catch (err) {
        throw makeError(
          `Invalid JSON in kit index from ${fullUrl}`,
          'KIT_INDEX_INVALID_SCHEMA',
          { url: fullUrl, cause: err }
        );
      }

      if (!isPlainObject(data) || !Array.isArray(data.kits) || data.kits.length === 0) {
        throw makeError(
          'Kit index payload must contain a non-empty kits array',
          'KIT_INDEX_INVALID_SCHEMA',
          { url: fullUrl }
        );
      }

      for (const entry of data.kits) {
        if (
          !isPlainObject(entry) ||
          typeof entry.id !== 'string' ||
          !entry.id.trim() ||
          typeof entry.dataPath !== 'string' ||
          !entry.dataPath.trim()
        ) {
          throw makeError(
            'Every kit index entry must have non-empty string id and dataPath',
            'KIT_INDEX_INVALID_SCHEMA',
            { url: fullUrl }
          );
        }
      }

      const defaultKitId =
        typeof data.defaultKitId === 'string' &&
        data.kits.some((k) => k.id === data.defaultKitId)
          ? data.defaultKitId
          : data.kits[0].id;

      const normalized = {
        schemaVersion:
          typeof data.schemaVersion === 'string' && data.schemaVersion.trim()
            ? data.schemaVersion.trim()
            : '1.0',
        defaultKitId,
        kits: data.kits
      };
      _indexCache = normalized;
      return normalized;
    } finally {
      settled = true;
      if (_indexInFlight === promise) {
        _indexInFlight = null;
      }
    }
  })();

  if (!settled) {
    _indexInFlight = promise;
  }
  return await raceWithSignal(promise, signal);
}

export async function fetchKitData(kitId, indexEntry = null, opts = {}) {
  let resolvedEntry = indexEntry;
  let resolvedOpts = opts;

  // Support 2-arg call: fetchKitData(kitId, { fetchImpl, forceRefresh, baseUrl, signal })
  if (
    isPlainObject(indexEntry) &&
    !('dataPath' in indexEntry) &&
    !('id' in indexEntry) &&
    (
      'fetchImpl' in indexEntry ||
      'forceRefresh' in indexEntry ||
      'baseUrl' in indexEntry ||
      'signal' in indexEntry
    )
  ) {
    resolvedOpts = indexEntry;
    resolvedEntry = null;
  }

  const {
    baseUrl = '',
    forceRefresh = false,
    fetchImpl = globalThis.fetch,
    signal
  } = isPlainObject(resolvedOpts) ? resolvedOpts : {};

  if (signal && signal.aborted) {
    throw makeAbortError(signal);
  }

  const id = normalizeKitId(kitId || (isPlainObject(resolvedEntry) ? resolvedEntry.id : ''));

  if (!forceRefresh && _kitDataCache.has(id)) {
    return _kitDataCache.get(id);
  }
  if (!forceRefresh && _kitInFlight.has(id)) {
    return raceWithSignal(_kitInFlight.get(id), signal);
  }
  if (typeof fetchImpl !== 'function') {
    throw makeError('No fetch implementation available', 'KIT_DATA_FETCH_FAILED', { kitId: id });
  }

  const cachedCatalogEntry =
    _indexCache && Array.isArray(_indexCache.kits)
      ? _indexCache.kits.find((k) => k.id === id) || null
      : null;

  const effectiveEntry = isPlainObject(resolvedEntry) ? resolvedEntry : cachedCatalogEntry;
  const rawDataPath =
    (isPlainObject(resolvedEntry) && resolvedEntry.dataPath) ||
    (cachedCatalogEntry && cachedCatalogEntry.dataPath) ||
    `/kits/${encodeURIComponent(id)}/kit.json`;

  const validatedPath = validateDataPath(rawDataPath, id);
  const fullUrl = resolveRequestUrl(validatedPath, baseUrl);
  const reqOpts = {
    headers: { Accept: 'application/json' }
  };

  let settled = false;
  let promise;
  promise = (async () => {
    try {
      const res = await fetchImpl(fullUrl, reqOpts);
      if (!res || !res.ok) {
        const status = res ? res.status : 0;
        throw makeError(
          `Failed to fetch kit "${id}" (${status || 'network error'})`,
          status === 404 ? 'KIT_NOT_FOUND' : 'KIT_DATA_FETCH_FAILED',
          { status, kitId: id, url: fullUrl }
        );
      }
      if (isHtmlContentType(res)) {
        throw makeError(
          `Expected JSON kit data for "${id}", received text/html`,
          'KIT_DATA_INVALID_CONTENT_TYPE',
          { status: res.status, kitId: id, url: fullUrl }
        );
      }

      let data;
      try {
        data = await res.json();
      } catch (err) {
        throw makeError(
          `Invalid JSON in kit data for "${id}"`,
          'KIT_DATA_INVALID_SCHEMA',
          { kitId: id, url: fullUrl, cause: err }
        );
      }

      if (
        !isPlainObject(data) ||
        !isPlainObject(data.runners) ||
        !Array.isArray(data.sections) ||
        data.sections.length === 0 ||
        !isPlainObject(data.stepWorkflow) ||
        !Array.isArray(data.stepWorkflow.steps) ||
        !Array.isArray(data.stepWorkflow.order)
      ) {
        throw makeError(
          `Kit data for "${id}" failed schema validation`,
          'KIT_DATA_INVALID_SCHEMA',
          { kitId: id, url: fullUrl }
        );
      }

      if (data.id !== undefined && data.id !== null && data.id !== '') {
        if (typeof data.id !== 'string' || data.id.trim() !== id) {
          throw makeError(
            `Kit data id mismatch: expected "${id}", got "${data.id}"`,
            'KIT_DATA_ID_MISMATCH',
            { kitId: id, receivedId: data.id, url: fullUrl }
          );
        }
      }

      const normalized = { ...data, id };
      if (isPlainObject(effectiveEntry)) {
        const backfillKeys = [
          'brand', 'origin', 'scale', 'grade',
          'name', 'shortName',
          'accentColor', 'manualBasePath', 'modelType', 'code', 'diagramsPath'
        ];
        for (const k of backfillKeys) {
          if (normalized[k] === undefined && effectiveEntry[k] !== undefined) {
            normalized[k] = effectiveEntry[k];
          }
        }
      }

      _kitDataCache.set(id, normalized);
      return normalized;
    } finally {
      settled = true;
      if (_kitInFlight.get(id) === promise) {
        _kitInFlight.delete(id);
      }
    }
  })();

  if (!settled) {
    _kitInFlight.set(id, promise);
  }
  return await raceWithSignal(promise, signal);
}

export async function fetchKit2DDiagrams(kitData, opts = {}) {
  if (
    !isPlainObject(kitData) ||
    typeof kitData.diagramsPath !== 'string' ||
    !kitData.diagramsPath.trim()
  ) {
    return null;
  }

  const {
    baseUrl = '',
    forceRefresh = false,
    fetchImpl = globalThis.fetch,
    signal,
    registerFn = null
  } = isPlainObject(opts) ? opts : {};

  if (signal && signal.aborted) {
    return null;
  }

  let id;
  let validatedPath;
  try {
    id = normalizeKitId(kitData.id);
    validatedPath = validateDataPath(kitData.diagramsPath, id);
  } catch {
    return null;
  }

  const maybeRegister = (pack) => {
    if (pack && typeof registerFn === 'function') {
      try {
        registerFn(id, pack);
      } catch {
        // Non-fatal: caller retains graceful fallback
      }
    }
  };

  if (!forceRefresh && _kitDiagramsCache.has(id)) {
    const cached = _kitDiagramsCache.get(id);
    maybeRegister(cached);
    return cached;
  }

  if (!forceRefresh && _kitDiagramsInFlight.has(id)) {
    try {
      const shared = await raceWithSignal(_kitDiagramsInFlight.get(id), signal);
      maybeRegister(shared);
      return shared;
    } catch {
      return null;
    }
  }

  if (typeof fetchImpl !== 'function') {
    return null;
  }

  const fullUrl = resolveRequestUrl(validatedPath, baseUrl);
  const reqOpts = {
    headers: { Accept: 'application/json' }
  };

  let settled = false;
  let promise;
  promise = (async () => {
    try {
      const res = await fetchImpl(fullUrl, reqOpts);
      if (!res || !res.ok || isHtmlContentType(res)) {
        return null;
      }
      let pack;
      try {
        pack = await res.json();
      } catch {
        return null;
      }
      if (!isPlainObject(pack) || !hasValidDiagramSteps(pack.steps)) {
        return null;
      }
      if (pack.kitId !== undefined && pack.kitId !== null && pack.kitId !== '') {
        if (typeof pack.kitId !== 'string' || pack.kitId.trim() !== id) {
          return null;
        }
      }
      _kitDiagramsCache.set(id, pack);
      return pack;
    } catch {
      return null;
    } finally {
      settled = true;
      if (_kitDiagramsInFlight.get(id) === promise) {
        _kitDiagramsInFlight.delete(id);
      }
    }
  })();

  if (!settled) {
    _kitDiagramsInFlight.set(id, promise);
  }

  try {
    const result = await raceWithSignal(promise, signal);
    maybeRegister(result);
    return result;
  } catch {
    return null;
  }
}

// ============================================================================
// C. MANUAL SCAN URL MAP (buildManualUrlMap)
// ============================================================================

function keyToManualUrl(base, key, ext) {
  const cleanKey = String(key).trim().replace(/^\/+/, '');
  if (!cleanKey) return '';
  if (IMAGE_EXT_RE.test(cleanKey)) {
    return `${base}/${cleanKey}`;
  }
  return `${base}/${cleanKey}${ext}`;
}

export function buildManualUrlMap(kitData) {
  if (
    !isPlainObject(kitData) ||
    typeof kitData.manualBasePath !== 'string' ||
    !kitData.manualBasePath.trim()
  ) {
    return {};
  }

  const base = kitData.manualBasePath.trim().replace(/\/+$/, '');
  const defaultExt =
    typeof kitData.manualExt === 'string' && kitData.manualExt.startsWith('.')
      ? kitData.manualExt
      : '.webp';

  const urlMap = {};
  const setEntry = (rawKey, rawUrl) => {
    if (typeof rawKey !== 'string') return;
    const key = rawKey.trim();
    if (!key || isForbiddenMapKey(key)) return;
    if (Object.prototype.hasOwnProperty.call(urlMap, key)) return;
    if (typeof rawUrl === 'string' && rawUrl.trim()) {
      urlMap[key] = rawUrl.trim();
    }
  };

  // Priority 1: explicit manualPages entries
  if (Array.isArray(kitData.manualPages)) {
    for (const page of kitData.manualPages) {
      if (!isPlainObject(page) || typeof page.key !== 'string') continue;
      const key = page.key.trim();
      if (!key || isForbiddenMapKey(key)) continue;
      let resolved = '';
      if (typeof page.url === 'string' && page.url.trim()) {
        resolved = page.url.trim();
      } else if (typeof page.file === 'string' && page.file.trim()) {
        resolved = `${base}/${page.file.trim().replace(/^\/+/, '')}`;
      } else {
        resolved = keyToManualUrl(base, key, defaultExt);
      }
      setEntry(key, resolved);
    }
  }

  // Priority 2: runnerVisualCrops sheet references
  if (isPlainObject(kitData.runnerVisualCrops)) {
    for (const crop of Object.values(kitData.runnerVisualCrops)) {
      if (!isPlainObject(crop) || typeof crop.sheet !== 'string') continue;
      const sheet = crop.sheet.trim();
      if (!sheet) continue;
      setEntry(sheet, keyToManualUrl(base, sheet, defaultExt));
    }
  }

  // Priority 3: sections[].steps[].pageKey and extraPageKeys references
  if (Array.isArray(kitData.sections)) {
    for (const sec of kitData.sections) {
      if (!isPlainObject(sec) || !Array.isArray(sec.steps)) continue;
      for (const st of sec.steps) {
        if (!isPlainObject(st)) continue;
        if (typeof st.pageKey === 'string') {
          const pageKey = st.pageKey.trim();
          if (pageKey) setEntry(pageKey, keyToManualUrl(base, pageKey, defaultExt));
        }
        if (Array.isArray(st.extraPageKeys)) {
          for (const extraKey of st.extraPageKeys) {
            if (typeof extraKey !== 'string') continue;
            const trimmed = extraKey.trim();
            if (trimmed) setEntry(trimmed, keyToManualUrl(base, trimmed, defaultExt));
          }
        }
      }
    }
  }

  return urlMap;
}

// ============================================================================
// D. PER-KIT LOCAL PERSISTENCE & RX-93 LEGACY COMPATIBILITY
// ============================================================================

export function sanitizeKitLocalState(rawInput, defaults = {}) {
  const def = isPlainObject(defaults) ? defaults : {};
  const validSteps = toAllowlistSet(def.validSteps);
  const validRunners = toAllowlistSet(def.validRunners);
  const validExtras = toAllowlistSet(def.validExtras);
  const validDecalZones = toAllowlistSet(def.validDecalZones);

  const defaultCurrentStep =
    typeof def.currentStep === 'string' && def.currentStep.trim()
      ? def.currentStep.trim()
      : '1-1';
  const defaultActiveDecalZone =
    typeof def.activeDecalZone === 'string' && def.activeDecalZone.trim()
      ? def.activeDecalZone.trim()
      : 'DZ-01';

  const base = {
    routeMode: VALID_ROUTE_MODES.has(def.routeMode) ? def.routeMode : 'smart',
    currentStep: defaultCurrentStep,
    stageMode: VALID_STAGE_MODES.has(def.stageMode) ? def.stageMode : 'assemble',
    decalMode: VALID_DECAL_MODES.has(def.decalMode) ? def.decalMode : 'step',
    activeDecalZone: defaultActiveDecalZone,
    colorMode: VALID_COLOR_MODES.has(def.colorMode) ? def.colorMode : 'verified',
    xrayMode: VALID_XRAY_MODES.has(def.xrayMode) ? def.xrayMode : 'off',
    subAssemblyOnly: typeof def.subAssemblyOnly === 'boolean' ? def.subAssemblyOnly : true,
    isolateStep: typeof def.isolateStep === 'boolean' ? def.isolateStep : false,
    showLabels: typeof def.showLabels === 'boolean' ? def.showLabels : true,
    cinemaShowRunnerCuts:
      typeof def.cinemaShowRunnerCuts === 'boolean' ? def.cinemaShowRunnerCuts : true,
    completedSteps: [],
    inspectedRunners: [],
    inspectedExtras: [],
    decalZonesDone: [],
    checked2DParts: [],
    notes: ''
  };

  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch {
      return base;
    }
  }
  if (!isPlainObject(parsed)) {
    return base;
  }

  const routeMode = VALID_ROUTE_MODES.has(parsed.routeMode) ? parsed.routeMode : base.routeMode;

  let currentStep = base.currentStep;
  if (typeof parsed.currentStep === 'string' && parsed.currentStep.trim()) {
    const candStep = parsed.currentStep.trim();
    if (!validSteps || validSteps.has(candStep)) {
      currentStep = candStep;
    }
  }

  let stageMode = base.stageMode;
  if (typeof parsed.stageMode === 'string') {
    if (parsed.stageMode === 'cinema') {
      stageMode = 'assemble';
    } else if (VALID_STAGE_MODES.has(parsed.stageMode)) {
      stageMode = parsed.stageMode;
    }
  }

  const decalMode = VALID_DECAL_MODES.has(parsed.decalMode) ? parsed.decalMode : base.decalMode;

  let activeDecalZone = base.activeDecalZone;
  if (typeof parsed.activeDecalZone === 'string' && parsed.activeDecalZone.trim()) {
    const candZone = parsed.activeDecalZone.trim();
    if (!validDecalZones || validDecalZones.has(candZone)) {
      activeDecalZone = candZone;
    }
  }

  const colorMode = VALID_COLOR_MODES.has(parsed.colorMode) ? parsed.colorMode : base.colorMode;
  const xrayMode = VALID_XRAY_MODES.has(parsed.xrayMode) ? parsed.xrayMode : base.xrayMode;

  const maxSteps = validSteps ? Math.max(validSteps.size, 1) : 500;
  const maxRunners = validRunners ? Math.max(validRunners.size, 1) : 200;
  const maxExtras = validExtras ? Math.max(validExtras.size, 1) : 50;
  const maxZones = validDecalZones ? Math.max(validDecalZones.size, 1) : 50;

  const rawNotes = typeof parsed.notes === 'string' ? parsed.notes : '';
  const cleanNotes = safeSliceUtf16(stripTrailingNotesTrailer(rawNotes), MAX_LOCAL_NOTES_LEN);

  return {
    routeMode,
    currentStep,
    stageMode,
    decalMode,
    activeDecalZone,
    colorMode,
    xrayMode,
    subAssemblyOnly:
      typeof parsed.subAssemblyOnly === 'boolean' ? parsed.subAssemblyOnly : base.subAssemblyOnly,
    isolateStep:
      typeof parsed.isolateStep === 'boolean' ? parsed.isolateStep : base.isolateStep,
    showLabels:
      typeof parsed.showLabels === 'boolean' ? parsed.showLabels : base.showLabels,
    cinemaShowRunnerCuts:
      typeof parsed.cinemaShowRunnerCuts === 'boolean'
        ? parsed.cinemaShowRunnerCuts
        : base.cinemaShowRunnerCuts,
    completedSteps: sanitizeStringArray(parsed.completedSteps, validSteps, maxSteps),
    inspectedRunners: sanitizeStringArray(parsed.inspectedRunners, validRunners, maxRunners),
    inspectedExtras: sanitizeStringArray(parsed.inspectedExtras, validExtras, maxExtras),
    decalZonesDone: sanitizeStringArray(parsed.decalZonesDone, validDecalZones, maxZones),
    checked2DParts: sanitizeChecked2DParts(parsed.checked2DParts),
    notes: cleanNotes
  };
}

function readRawStoredRecord(id, store) {
  if (!store) return null;
  let raw = null;
  try {
    raw = store.getItem(`${STATE_STORAGE_PREFIX}${id}`);
  } catch {
    return null;
  }
  if (
    (raw === null || raw === undefined || (typeof raw === 'string' && !raw.trim())) &&
    id === DEFAULT_KIT_ID
  ) {
    try {
      raw = store.getItem(LEGACY_RX93_STORAGE_KEY);
    } catch {
      return null;
    }
  }
  return raw;
}

export function loadKitLocalState(kitId, defaults = {}, storage) {
  let id;
  try {
    id = normalizeKitId(kitId);
  } catch {
    return sanitizeKitLocalState(null, defaults);
  }
  const store = resolveStorage(storage);
  const raw = readRawStoredRecord(id, store);
  return sanitizeKitLocalState(raw, defaults);
}

export function saveKitLocalState(kitId, stateObj, storage, opts = {}) {
  let id;
  try {
    id = normalizeKitId(kitId);
  } catch {
    return false;
  }
  const store = resolveStorage(storage);
  if (!store) return false;

  const clean = sanitizeKitLocalState(stateObj, opts);
  const v4Record = {
    v: 4,
    kitId: id,
    ...clean,
    updatedAt: Date.now()
  };

  let primaryOk = false;
  try {
    store.setItem(`${STATE_STORAGE_PREFIX}${id}`, JSON.stringify(v4Record));
    primaryOk = true;
  } catch {
    return false;
  }

  if (id === DEFAULT_KIT_ID) {
    try {
      const v3Record = {
        v: 3,
        ...clean
      };
      store.setItem(LEGACY_RX93_STORAGE_KEY, JSON.stringify(v3Record));
    } catch {
      // Non-fatal: primary v4 key succeeded
    }
  }

  return primaryOk;
}

export function readKitLocalProgressSummary(kitId, totalSteps = 0, storage) {
  const numTotal = Number(totalSteps);
  const safeTotal = Number.isFinite(numTotal) && numTotal > 0 ? Math.floor(numTotal) : 0;

  let id = null;
  try {
    id = normalizeKitId(kitId);
  } catch {
    return {
      kitId: typeof kitId === 'string' ? kitId : '',
      completedCount: 0,
      totalSteps: safeTotal,
      percent: 0,
      inspectedRunnersCount: 0,
      currentStep: null,
      hasProgress: false,
      updatedAt: null
    };
  }

  const zeroSummary = {
    kitId: id,
    completedCount: 0,
    totalSteps: safeTotal,
    percent: 0,
    inspectedRunnersCount: 0,
    currentStep: null,
    hasProgress: false,
    updatedAt: null
  };

  const store = resolveStorage(storage);
  const raw = readRawStoredRecord(id, store);
  if (typeof raw !== 'string' || !raw.trim()) {
    return zeroSummary;
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return zeroSummary;
  }
  if (!isPlainObject(parsed)) {
    return zeroSummary;
  }

  const uniqueCompleted = sanitizeStringArray(parsed.completedSteps, null, 500);
  const completedCount =
    safeTotal > 0 ? Math.min(uniqueCompleted.length, safeTotal) : uniqueCompleted.length;
  const percent =
    safeTotal > 0 ? Math.min(100, Math.max(0, Math.round((completedCount / safeTotal) * 100))) : 0;

  const uniqueInspected = sanitizeStringArray(parsed.inspectedRunners, null, 200);
  const uniqueDecalZones = sanitizeStringArray(parsed.decalZonesDone, null, 50);
  const cleanNotes =
    typeof parsed.notes === 'string'
      ? stripTrailingNotesTrailer(parsed.notes).trim()
      : '';
  const currentStep =
    typeof parsed.currentStep === 'string' && parsed.currentStep.trim()
      ? parsed.currentStep.trim()
      : null;

  const rawUpdatedAt = Number(parsed.updatedAt);
  const updatedAt =
    Number.isFinite(rawUpdatedAt) && rawUpdatedAt > 0 ? Math.floor(rawUpdatedAt) : null;

  const hasProgress =
    completedCount > 0 ||
    uniqueInspected.length > 0 ||
    uniqueDecalZones.length > 0 ||
    cleanNotes.length > 0;

  return {
    kitId: id,
    completedCount,
    totalSteps: safeTotal,
    percent,
    inspectedRunnersCount: uniqueInspected.length,
    currentStep,
    hasProgress,
    updatedAt
  };
}

// ============================================================================
// E. THEME PREFERENCE (loadThemePreference, saveThemePreference)
// ============================================================================

export function loadThemePreference(storage) {
  const store = resolveStorage(storage);
  if (!store) return DEFAULT_THEME;
  try {
    const val = store.getItem(THEME_STORAGE_KEY);
    return val === 'dark' ? 'dark' : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveThemePreference(theme, storage) {
  const normalized = theme === 'dark' ? 'dark' : DEFAULT_THEME;
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Non-fatal in private browsing or quota-exceeded storage
    }
  }
  return normalized;
}
