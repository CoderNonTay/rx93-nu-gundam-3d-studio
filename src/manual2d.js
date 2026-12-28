/**
 * Bandai / Katoki-Style 2D Technical Illustration SVG Engine
 * Zero-dependency ES Module for RX-93 ν Gundam (Double Fin Funnel Custom Ver.)
 *
 * Exports:
 *  - renderRunnerCutMapSVG(pickup, runnersMeta)
 *  - render2DAssemblyDiagramSVG(stepObj, runnersMeta, options)
 *  - renderMicroStepsStripHTML(stepObj, runnersMeta)
 *  - renderStationCutMatSVG(station, runnersMeta)
 *  - MASTER_DECAL_ZONES
 *  - renderMasterDecalBlueprintSVG(zoneId, runnersMeta)
 *  - RUNNER_VISUAL_CROPS
 *  - renderRunnerVisualCardSVG(code, kitData, manualPack)
 */

// ---------------------------------------------------------------------------
// 1. Utilities, Color Palette & Bandai Formatting Helpers
// ---------------------------------------------------------------------------

const DEFAULT_RUNNERS_META = {
  A1: { color: '#f1f5f9', name: 'Trắng Giáp Chính', mat: 'armor' },
  A2: { color: '#1e293b', name: 'Xanh Đen Ngực', mat: 'navy' },
  A3: { color: '#64748b', name: 'Xám Khung Thân', mat: 'frame' },
  A4: { color: '#233047', name: 'Xanh Đen Eo', mat: 'navy' },
  A5: { color: '#cbd5e1', name: 'Xám Sáng Phân Mảng', mat: 'armor' },
  A6: { color: '#2c3a52', name: 'Xanh Đậm Viền Vai', mat: 'navy' },
  A7: { color: '#1b2538', name: 'Xanh Đen Backpack', mat: 'navy' },
  A8: { color: '#475569', name: 'Gunmetal Khung Tay', mat: 'frame' },
  A9: { color: '#3f4957', name: 'Gunmetal Bàn Tay', mat: 'frame' },
  B1: { color: '#f3f6fa', name: 'Trắng Giáp Chân', mat: 'armor' },
  B2: { color: '#d5dde7', name: 'Xám Lạnh Giáp Đùi', mat: 'armor' },
  B3: { color: '#4b5563', name: 'Gunmetal Khung Chân', mat: 'frame' },
  B4: { color: '#1f2a3d', name: 'Xanh Đen Bàn Chân', mat: 'navy' },
  C1: { color: '#434c59', name: 'Gunmetal Thân Súng', mat: 'frame' },
  C2: { color: '#f1f5f9', name: 'Trắng Mặt Khiên', mat: 'armor' },
  C3: { color: '#1e293b', name: 'Xanh Đen Giữa Khiên', mat: 'navy' },
  C4: { color: '#24324a', name: 'Xanh Đen Hốc Đẩy', mat: 'navy' },
  C5: { color: '#586374', name: 'Xám Chi Tiết Vũ Khí', mat: 'frame' },
  C6: { color: '#525b69', name: 'Xám Khớp Vòng & Đế', mat: 'frame' },
  D1: { color: '#424a57', name: 'Xám Đậm Thân Bazooka', mat: 'frame' },
  D2: { color: '#e5eaf0', name: 'Trắng Nòng Bazooka', mat: 'armor' },
  D3: { color: '#373f4b', name: 'Gunmetal Ống Phóng', mat: 'frame' },
  E1: { color: '#38414e', name: 'Xám Lõi Fin Funnel', mat: 'frame' },
  E2: { color: '#f4f7fb', name: 'Trắng Cánh Fin Funnel', mat: 'armor' },
  E3: { color: '#555f6e', name: 'Xám Bản Lề Funnel', mat: 'frame' },
  E4: { color: '#eab308', name: 'Vàng Cam Lõi Đẩy', mat: 'gold' },
  E5: { color: '#f59e0b', name: 'Vàng Giáp Phản Lực', mat: 'gold' },
  E6: { color: '#333b47', name: 'Đen Khóa Đầu Funnel', mat: 'frame' },
  F1: { color: '#272e38', name: 'Đen Trụ Action Base', mat: 'navy' },
  F2: { color: '#323a46', name: 'Đen Tay Đỡ Đế', mat: 'navy' },
  F3: { color: '#7dd3fc', name: 'Trong Suốt Thanh Bay', mat: 'clear_cyan' },
  G1: { color: '#facc15', name: 'Vàng V-Fin & Khe Gió', mat: 'gold' },
  G2: { color: '#94a3b8', name: 'Bạc Kim Loại Vernier', mat: 'metal' },
  G3: { color: '#52525b', name: 'Xám Khớp Trục Chịu Lực', mat: 'frame' },
  G4: { color: '#64748b', name: 'Xám Khớp Cầu & Kẹp', mat: 'frame' },
  G5: { color: '#10b981', name: 'Xanh Lục Psycho/Mắt', mat: 'clear_green' },
  G6: { color: '#ec4899', name: 'Hồng Trong Beam Saber', mat: 'clear_pink' },
};

const TRAY_PALETTE = [
  { stroke: '#0284c7', bg: '#e0f2fe', text: '#0369a1', dot: '#0284c7' },
  { stroke: '#4f46e5', bg: '#e0e7ff', text: '#3730a3', dot: '#4f46e5' },
  { stroke: '#0d9488', bg: '#ccfbf1', text: '#115e59', dot: '#0d9488' },
  { stroke: '#ea580c', bg: '#ffedd5', text: '#9a3412', dot: '#ea580c' },
  { stroke: '#e11d48', bg: '#ffe4e6', text: '#9f1239', dot: '#e11d48' },
];

const CIRCLED_DIGITS = [
  '⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩',
  '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳',
  '㉑', '㉒', '㉓', '㉔', '㉕', '㉖', '㉗', '㉘', '㉙', '㉚',
  '㉛', '㉜', '㉝', '㉞', '㉟', '㊱', '㊲', '㊳', '㊴', '㊵',
  '㊶', '㊷', '㊸', '㊹', '㊺', '㊻', '㊼', '㊽', '㊾', '㊿',
];

function isArr(v) {
  try {
    return Array.isArray(v);
  } catch {
    return false;
  }
}

function hasOwn(obj, key) {
  try {
    return Boolean(obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key));
  } catch {
    return false;
  }
}

function asObj(v) {
  if (!v || typeof v !== 'object' || isArr(v)) return {};
  return v;
}

function ownProp(obj, key, fallback = undefined) {
  try {
    if (obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key)) {
      const val = obj[key];
      return val !== undefined ? val : fallback;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function asArr(v, maxItems = 4096) {
  if (!isArr(v)) return [];
  let rawLen = 0;
  try {
    const l = Number(v.length);
    rawLen = Number.isFinite(l) && l > 0 ? Math.floor(l) : 0;
  } catch {
    return [];
  }
  if (rawLen === 0) return [];
  const out = [];
  if (rawLen <= 256) {
    const lim = Math.min(rawLen, maxItems);
    for (let i = 0; i < lim; i++) {
      out.push(ownProp(v, i, undefined));
    }
    return out;
  }
  try {
    const keys = Reflect.ownKeys(v);
    for (let i = 0; i < keys.length && out.length < maxItems; i++) {
      const k = keys[i];
      if (typeof k === 'string' && /^(?:0|[1-9]\d*)$/.test(k)) {
        const idx = Number(k);
        if (idx >= 0 && idx < rawLen) {
          const val = ownProp(v, k, undefined);
          if (val !== undefined) out.push(val);
        }
      }
    }
  } catch {
    return [];
  }
  return out;
}

function safeEntries(obj, maxKeys = 4096) {
  if (!obj || typeof obj !== 'object' || isArr(obj)) return [];
  let keys;
  try {
    keys = Object.keys(obj);
  } catch {
    return [];
  }
  const out = [];
  const lim = Math.min(keys.length, maxKeys);
  for (let i = 0; i < lim; i++) {
    const k = keys[i];
    out.push([k, ownProp(obj, k, undefined)]);
  }
  return out;
}

function sanitizeXmlChars(s) {
  if (typeof s !== 'string' || s.length === 0) return '';
  const wellFormed = typeof s.toWellFormed === 'function'
    ? s.toWellFormed()
    : s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
  return wellFormed.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g, '');
}

function safeStr(val, fallback = '') {
  const fb = typeof fallback === 'string' ? sanitizeXmlChars(fallback) : '';
  if (val == null) return fb;
  if (typeof val === 'string') return sanitizeXmlChars(val);
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return fb;
    return Object.is(val, -0) ? '0' : String(val);
  }
  if (typeof val === 'bigint') return String(val);
  return fb;
}

function esc(val) {
  return sanitizeXmlChars(safeStr(val, ''))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function circled(n) {
  const num = parseInt(safeStr(n).replace(/[^\d]/g, ''), 10);
  if (Number.isFinite(num) && num >= 0 && num < CIRCLED_DIGITS.length) {
    return CIRCLED_DIGITS[num];
  }
  return `(${safeStr(n)})`;
}

function getRunnerInfo(code, runnersMeta) {
  const key = safeStr(code).trim().toUpperCase();
  const rm = asObj(runnersMeta);
  const rawUserMeta = key ? ownProp(rm, key, null) : null;
  const userMeta = (rawUserMeta && typeof rawUserMeta === 'object' && !isArr(rawUserMeta)) ? rawUserMeta : null;
  const defMeta = (key && hasOwn(DEFAULT_RUNNERS_META, key)) ? DEFAULT_RUNNERS_META[key] : null;
  const meta = userMeta || defMeta;
  const fallbackCode = key || '?';
  if (meta) {
    const color = safeStr(ownProp(meta, 'color', '')).trim() || defMeta?.color || '#94a3b8';
    const name = safeStr(ownProp(meta, 'name', '')).trim() || defMeta?.name || `Runner ${fallbackCode}`;
    const mat = safeStr(ownProp(meta, 'mat', '')).trim() || defMeta?.mat || 'frame';
    return {
      code: fallbackCode,
      color,
      name,
      mat,
    };
  }
  return { code: fallbackCode, color: '#94a3b8', name: `Runner ${fallbackCode}`, mat: 'frame' };
}

function isDarkHex(hex) {
  const clean = (safeStr(hex).trim() || '#94a3b8').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma < 128;
}

function trunc(text, maxLen) {
  const cps = Array.from(safeStr(text));
  return cps.length > maxLen ? `${cps.slice(0, Math.max(1, maxLen - 1)).join('')}…` : cps.join('');
}

function estimateGlyphWidth(ch, fontSize = 8) {
  if (ch === ' ') return fontSize * 0.36;
  if (ch === '…') return fontSize * 0.85;
  if (/[\u0300-\u036F\u200B-\u200D\uFE00-\uFE0F]/.test(ch)) return 0;
  if (/[⓪①-㊿]/.test(ch)) return fontSize * 1.15;
  if (
    ch.length > 1 ||
    /[\u1100-\u115F\u2300-\u27BF\u2B00-\u2BFF\u3000-\u9FFF\uA960-\uA97F\uAC00-\uD7FF\uF900-\uFAFF\uFE10-\uFE6F\uFF01-\uFF60\uFFE0-\uFFE6]/.test(ch)
  ) {
    return fontSize * 1.32;
  }
  if (/[MW@%ŒÆ]/.test(ch)) return fontSize * 1.15;
  if (/[mw]/.test(ch)) return fontSize * 0.98;
  if (/[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ▸•—–#&]/.test(ch)) return fontSize * 0.88;
  return fontSize * 0.68;
}

function estimateTextPx(str, fontSize = 8) {
  const s = safeStr(str);
  if (!s) return 0;
  let total = 0;
  for (const ch of Array.from(s)) {
    total += estimateGlyphWidth(ch, fontSize);
  }
  return total;
}

function truncToPx(text, maxPx, fontSize = 8) {
  const s = safeStr(text);
  if (!s) return '';
  const cps = Array.from(s);
  let used = 0;
  const ellipsisW = fontSize * 0.85;
  for (let i = 0; i < cps.length; i++) {
    const ch = cps[i];
    const cw = estimateGlyphWidth(ch, fontSize);
    if (used + cw + (i < cps.length - 1 ? ellipsisW : 0) > maxPx) {
      const prefix = cps.slice(0, Math.max(1, i)).join('').replace(/\u200D+$/u, '').trimEnd();
      return `${prefix || cps[0]}…`;
    }
    used += cw;
  }
  return s;
}

function hashStr(str) {
  let h = 2166136261;
  const s = safeStr(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hashUid(str) {
  const s = safeStr(str);
  let h1 = 2166136261;
  let h2 = 5381;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 16777619);
    h2 = (Math.imul(h2, 33) ^ code) >>> 0;
  }
  h2 ^= h2 >>> 16;
  h2 = Math.imul(h2, 2246822507) >>> 0;
  h2 ^= h2 >>> 13;
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

const PART_OBJ_KEYS = ['runner', 'r', 'part', 'num', 'p', 'id', 'code', 'label'];

function isValidPartInput(p) {
  if (p == null || typeof p === 'boolean' || typeof p === 'symbol' || typeof p === 'function') return false;
  if (typeof p === 'string') return safeStr(p).trim().length > 0;
  if (typeof p === 'number') return Number.isFinite(p);
  if (typeof p === 'bigint') return true;
  if (isArr(p)) {
    const tup = asArr(p, 4);
    return tup.length > 0 && (safeStr(tup[0]).trim().length > 0 || safeStr(tup[1]).trim().length > 0);
  }
  if (typeof p === 'object') {
    return PART_OBJ_KEYS.some((k) => safeStr(ownProp(p, k, '')).trim().length > 0);
  }
  return false;
}

function safeQty(val) {
  try {
    if (typeof val === 'number') {
      return (Number.isFinite(val) && val >= 1) ? Math.min(999999, Math.floor(val)) : 1;
    }
    if (typeof val === 'bigint') {
      if (val < 1n) return 1;
      return val > 999999n ? 999999 : Number(val);
    }
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return 1;
      const n = Number(trimmed);
      return (Number.isFinite(n) && n >= 1) ? Math.min(999999, Math.floor(n)) : 1;
    }
    return 1;
  } catch {
    return 1;
  }
}

function safeMetricText(val, fallback = '0') {
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val < 0) return String(fallback);
    return String(Math.round(val));
  }
  if (typeof val === 'bigint') {
    if (val < 0n) return String(fallback);
    return val > 999999n ? '999999' : String(val);
  }
  if (typeof val === 'string') {
    const s = safeStr(val).trim();
    if (!s || /^(?:NaN|[+-]?Infinity)$/i.test(s)) return String(fallback);
    return s;
  }
  return String(fallback);
}

/**
 * Parse any part representation:
 *  - ['A1', '7', 1]
 *  - { runner: 'A1', part: '7', qty: 1 } / { r, p, q } / { code: 'A1(7)', qty: 2 }
 *  - 'A1(7)' / 'A1⑦' / 'A1-7 x2' / '7'
 */
function normalizePart(raw, fallbackRunner = '') {
  const fb = safeStr(fallbackRunner).trim().toUpperCase();
  if (raw == null || typeof raw === 'boolean' || typeof raw === 'symbol' || typeof raw === 'function') {
    return { runner: fb || '?', part: '1', qty: 1 };
  }
  if (isArr(raw)) {
    const tup = asArr(raw, 4);
    return {
      runner: safeStr(tup[0]).trim().toUpperCase() || fb || '?',
      part: safeStr(tup[1] ?? '').trim(),
      qty: safeQty(tup[2] ?? 1),
    };
  }
  if (typeof raw === 'object') {
    const rVal = safeStr(ownProp(raw, 'runner', '')).trim()
      || safeStr(ownProp(raw, 'r', '')).trim();
    const pVal = safeStr(ownProp(raw, 'part', '')).trim()
      || safeStr(ownProp(raw, 'num', '')).trim()
      || safeStr(ownProp(raw, 'p', '')).trim()
      || safeStr(ownProp(raw, 'id', '')).trim();
    const qtyRaw = ownProp(raw, 'qty') ?? ownProp(raw, 'count') ?? ownProp(raw, 'q', 1);
    const trayVal = safeStr(ownProp(raw, 'tray', ''))
      || safeStr(ownProp(raw, 'dest', ''))
      || safeStr(ownProp(raw, 'bucket', ''))
      || safeStr(ownProp(raw, 'section', ''));
    if (rVal || pVal) {
      return {
        runner: rVal.toUpperCase() || fb || '?',
        part: pVal,
        qty: safeQty(qtyRaw),
        tray: trayVal,
      };
    }
    const codeVal = safeStr(ownProp(raw, 'code', '')).trim()
      || safeStr(ownProp(raw, 'label', '')).trim();
    if (codeVal) {
      const parsed = normalizePart(codeVal, fb);
      return {
        ...parsed,
        qty: Math.max(parsed.qty, safeQty(qtyRaw)),
        tray: trayVal,
      };
    }
    return { runner: fb || '?', part: '1', qty: 1 };
  }
  const str = safeStr(raw).trim();
  if (!str) {
    return { runner: fb || '?', part: '1', qty: 1 };
  }
  // Convert any circled digits back to ascii digits for parsing
  let ascii = str;
  CIRCLED_DIGITS.forEach((ch, idx) => {
    if (ascii.includes(ch)) ascii = ascii.split(ch).join(`(${idx})`);
  });
  let qty = 1;
  const qm = ascii.match(/[x×]\s*(\d+)\s*$/i);
  if (qm) {
    qty = safeQty(parseInt(qm[1], 10));
    ascii = ascii.slice(0, qm.index).trim();
  }
  const m = ascii.match(/^([A-Z]\d)\s*[-(\s]?\s*(\d+)\)?$/i);
  if (m) {
    return { runner: m[1].toUpperCase(), part: m[2], qty };
  }
  const numOnly = ascii.match(/^\(?(\d+)\)?$/);
  if (numOnly && fb) {
    return { runner: fb, part: numOnly[1], qty };
  }
  return { runner: fb || '?', part: ascii.replace(/[()]/g, ''), qty };
}

function formatPartLabel(p) {
  const base = `${p.runner}${circled(p.part)}`;
  return p.qty > 1 ? `${base}×${p.qty}` : base;
}

// ---------------------------------------------------------------------------
// 2. Shared SVG Technical Primitives (Bandai Manual Aesthetic)
// ---------------------------------------------------------------------------

function commonDefs(uid) {
  return `<defs>
    <pattern id="bpGrid_${uid}" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" stroke-width="0.65"/>
    </pattern>
    <linearGradient id="gWhite_${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#e2e8f0"/>
    </linearGradient>
    <linearGradient id="gNavy_${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#334155"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
    <linearGradient id="gFrame_${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#94a3b8"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <linearGradient id="gGold_${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fde047"/>
      <stop offset="100%" stop-color="#d97706"/>
    </linearGradient>
    <linearGradient id="gEmerald_${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#34d399"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <linearGradient id="gRed_${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f87171"/>
      <stop offset="100%" stop-color="#dc2626"/>
    </linearGradient>
    <linearGradient id="gClear_${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="#7dd3fc" stop-opacity="0.55"/>
    </linearGradient>
    <marker id="arrInk_${uid}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#0f172a"/>
    </marker>
    <marker id="arrSky_${uid}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#0284c7"/>
    </marker>
    <marker id="arrRed_${uid}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#dc2626"/>
    </marker>
  </defs>`;
}

/**
 * Iconic Bandai black callout pill: [● A1 (7)] or [● A1 (7) ×2]
 */
function calloutPill(x, y, runner, partNum, qty, runnersMeta, anchor = 'middle') {
  const info = getRunnerInfo(runner, runnersMeta);
  const pStr = safeStr(partNum);
  const safeQ = safeQty(qty);
  const qtyStr = safeQ > 1 ? `×${safeQ}` : '';
  const w = 44 + (pStr.length > 1 ? 4 : 0) + (qtyStr ? 18 : 0);
  const h = 18;
  let rx = x - w / 2;
  if (anchor === 'start') rx = x;
  if (anchor === 'end') rx = x - w;
  const ry = y - h / 2;
  const circleCx = rx + 33 + (pStr.length > 1 ? 2 : 0);
  return `<g class="bp-callout">
    <rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${w}" height="${h}" rx="9" fill="#0f172a" stroke="#ffffff" stroke-width="0.8"/>
    <circle cx="${(rx + 8.5).toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${esc(info.color)}" stroke="#cbd5e1" stroke-width="0.7"/>
    <text x="${(rx + 15).toFixed(1)}" y="${(y + 3.4).toFixed(1)}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="9.5" font-weight="800" fill="#ffffff">${esc(info.code)}</text>
    <circle cx="${circleCx.toFixed(1)}" cy="${y.toFixed(1)}" r="6.5" fill="#ffffff"/>
    <text x="${circleCx.toFixed(1)}" y="${(y + 3.3).toFixed(1)}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${pStr.length > 1 ? '8' : '9'}" font-weight="900" fill="#0f172a">${esc(pStr)}</text>
    ${qtyStr ? `<text x="${(circleCx + 9).toFixed(1)}" y="${(y + 3.2).toFixed(1)}" font-family="system-ui,sans-serif" font-size="8.5" font-weight="800" fill="#fde047">${esc(qtyStr)}</text>` : ''}
  </g>`;
}

/**
 * Iconic Bandai numbered diamond step marker: ◆ 1
 */
function stepDiamond(x, y, num, fill = '#0f172a') {
  return `<g>
    <polygon points="${x},${y - 8.5} ${x + 8.5},${y} ${x},${y + 8.5} ${x - 8.5},${y}" fill="${fill}" stroke="#ffffff" stroke-width="1"/>
    <text x="${x}" y="${y + 3.2}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.2" font-weight="900" fill="#ffffff">${esc(num)}</text>
  </g>`;
}

/**
 * Dashed assembly axis with arrowhead and optional midpoint step diamond
 */
function axisArrow(x1, y1, x2, y2, uid, stepNum = null, color = '#0284c7') {
  const marker = color === '#0f172a' ? `url(#arrInk_${uid})` : color === '#dc2626' ? `url(#arrRed_${uid})` : `url(#arrSky_${uid})`;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return `<g>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1.5" stroke-dasharray="4 2.5" marker-end="${marker}"/>
    ${stepNum != null ? stepDiamond(mx, my, stepNum, color === '#dc2626' ? '#dc2626' : '#0f172a') : ''}
  </g>`;
}

/**
 * Clean 2D isometric shaded block helper
 */
function isoBox(x, y, w, h, dx, dy, topFill, sideFill, frontFill) {
  return `<g stroke="#0f172a" stroke-width="1.35" stroke-linejoin="round">
    <polygon points="${x},${y} ${x + dx},${y - dy} ${x + w + dx},${y - dy} ${x + w},${y}" fill="${topFill}"/>
    <polygon points="${x + w},${y} ${x + w + dx},${y - dy} ${x + w + dx},${y + h - dy} ${x + w},${y + h}" fill="${sideFill}"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${frontFill}"/>
  </g>`;
}

/**
 * Clean 2D isometric vertical cylinder helper
 */
function isoCyl(cx, topY, rx, ry, h, bodyFill, topFill) {
  const botY = topY + h;
  return `<g stroke="#0f172a" stroke-width="1.35" stroke-linejoin="round">
    <path d="M ${cx - rx} ${topY} L ${cx - rx} ${botY} A ${rx} ${ry} 0 0 0 ${cx + rx} ${botY} L ${cx + rx} ${topY} Z" fill="${bodyFill}"/>
    <ellipse cx="${cx}" cy="${topY}" rx="${rx}" ry="${ry}" fill="${topFill}"/>
  </g>`;
}

// ---------------------------------------------------------------------------
// 3. EXPORT 1: Runner Sprue Cut Map SVG (viewBox="0 0 680 260")
// ---------------------------------------------------------------------------

function normalizePickupTrays(pickup, runnerCode) {
  const pk = asObj(pickup);
  const rawTrays = [];

  // Format A: pickup.trayDrops / trays / buckets / destinations array
  const candDrops = ownProp(pk, 'trayDrops');
  const candTrays = ownProp(pk, 'trays');
  const candBuckets = ownProp(pk, 'buckets');
  const candDests = ownProp(pk, 'destinations');
  const listSource = isArr(candDrops)
    ? asArr(candDrops)
    : isArr(candTrays)
    ? asArr(candTrays)
    : isArr(candBuckets)
    ? asArr(candBuckets)
    : isArr(candDests)
    ? asArr(candDests)
    : null;
  if (listSource && listSource.length) {
    listSource.forEach((t, idx) => {
      if (t == null || typeof t === 'boolean' || typeof t === 'symbol' || typeof t === 'function') return;
      if (typeof t === 'number') {
        if (!Number.isFinite(t)) return;
        const nm = safeStr(t).trim();
        if (nm) rawTrays.push({ name: nm, parts: [] });
        return;
      }
      if (typeof t === 'string' || typeof t === 'bigint') {
        const nm = safeStr(t).trim();
        if (nm) rawTrays.push({ name: nm, parts: [] });
        return;
      }
      if (isArr(t)) {
        const arrParts = asArr(t).filter(isValidPartInput).map((p) => normalizePart(p, runnerCode));
        if (arrParts.length) {
          rawTrays.push({
            name: `Khay ${idx + 1}`,
            parts: arrParts,
          });
        }
        return;
      }
      const tObj = asObj(t);
      const rawName = safeStr(ownProp(tObj, 'tray', '')).trim()
        || safeStr(ownProp(tObj, 'name', '')).trim()
        || safeStr(ownProp(tObj, 'label', '')).trim()
        || safeStr(ownProp(tObj, 'dest', '')).trim();
      const hasPartsField = hasOwn(tObj, 'parts') || hasOwn(tObj, 'cuts');
      if (!rawName && !hasPartsField) return;
      const name = rawName || `Khay ${idx + 1}`;
      const rawPartsSource = hasOwn(tObj, 'parts') ? ownProp(tObj, 'parts', null) : (hasOwn(tObj, 'cuts') ? ownProp(tObj, 'cuts', null) : null);
      const pList = isArr(rawPartsSource)
        ? asArr(rawPartsSource).filter(isValidPartInput).map((p) => normalizePart(p, runnerCode))
        : typeof rawPartsSource === 'string'
        ? safeStr(rawPartsSource).split(/[,;]+/).map((s) => s.trim()).filter(Boolean).map((s) => normalizePart(s, runnerCode))
        : [];
      rawTrays.push({ name, parts: pList });
    });
  }

  // Format B: pickup.byTray object map { "Khay 1: Đầu": [...] }
  const byTrayObj = ownProp(pk, 'byTray', null);
  if (!rawTrays.length && byTrayObj && typeof byTrayObj === 'object' && !isArr(byTrayObj)) {
    safeEntries(byTrayObj).forEach(([trayName, arr], idx) => {
      const pList = isArr(arr) ? asArr(arr).filter(isValidPartInput).map((p) => normalizePart(p, runnerCode)) : [];
      rawTrays.push({ name: safeStr(trayName).trim() || `Khay ${idx + 1}`, parts: pList });
    });
  }

  // Format C: flat pickup.parts array (optionally tagged with .tray / .dest)
  const pkParts = asArr(ownProp(pk, 'parts', null));
  if (!rawTrays.length && pkParts.length) {
    const grouped = new Map();
    const fallbackPkTray = safeStr(ownProp(pk, 'tray', '')).trim()
      || safeStr(ownProp(pk, 'dest', '')).trim()
      || 'Khay Phân Loại';
    pkParts.filter(isValidPartInput).forEach((raw) => {
      const p = normalizePart(raw, runnerCode);
      const tName = safeStr(p.tray).trim() || fallbackPkTray;
      if (!grouped.has(tName)) grouped.set(tName, []);
      grouped.get(tName).push(p);
    });
    grouped.forEach((parts, name) => rawTrays.push({ name, parts }));
  }

  // Optional stragglers list on pickup
  const stragglersList = asArr(ownProp(pk, 'stragglers', null));
  if (stragglersList.length) {
    const sParts = [];
    stragglersList.forEach((st) => {
      if (st == null || typeof st === 'boolean' || typeof st === 'symbol' || typeof st === 'function') return;
      if (typeof st === 'string' || (typeof st === 'number' && Number.isFinite(st)) || typeof st === 'bigint') {
        const sClean = safeStr(st).trim();
        if (sClean) sParts.push(normalizePart(sClean, runnerCode));
      } else if (typeof st === 'object' && !isArr(st)) {
        const stPartsRaw = ownProp(st, 'parts', null);
        if (isArr(stPartsRaw)) {
          asArr(stPartsRaw).filter(isValidPartInput).forEach((x) => {
            if (typeof x === 'string') {
              const clean = safeStr(x).replace(/\([^)]*part[^)]*\)/gi, '').trim();
              if (clean) sParts.push(normalizePart(clean, runnerCode));
            } else {
              sParts.push(normalizePart(x, runnerCode));
            }
          });
        } else if (typeof stPartsRaw === 'string') {
          safeStr(stPartsRaw).split(/[,;]+/).forEach((x) => {
            const clean = x.replace(/\([^)]*part[^)]*\)/gi, '').trim();
            if (clean) sParts.push(normalizePart(clean, runnerCode));
          });
        }
      }
    });
    if (sParts.length) {
      rawTrays.push({ name: 'Túi Part Lẻ (Đợt Sau)', parts: sParts });
    }
  }

  if (!rawTrays.length) {
    const fallbackTray = safeStr(ownProp(pk, 'tray', '')).trim()
      || safeStr(ownProp(pk, 'dest', '')).trim()
      || 'Khay 1: Gom Part';
    rawTrays.push({
      name: fallbackTray,
      parts: [{ runner: runnerCode, part: '1', qty: 1 }],
    });
  }

  return rawTrays.map((t, idx) => ({
    ...t,
    idx,
    palette: TRAY_PALETTE[idx % TRAY_PALETTE.length],
  }));
}

function renderMiniPartSilhouette(cx, cy, variant, fill, stroke) {
  const sFill = esc(fill);
  const sStroke = esc(stroke);
  switch (variant % 8) {
    case 0: // Angular armor cowl
      return `<polygon points="${cx - 14},${cy - 6} ${cx + 8},${cy - 10} ${cx + 15},${cy + 2} ${cx + 6},${cy + 10} ${cx - 12},${cy + 8}" fill="${sFill}" stroke="${sStroke}" stroke-width="1.15"/>
              <line x1="${cx - 8}" y1="${cy - 1}" x2="${cx + 9}" y2="${cy - 2}" stroke="${sStroke}" stroke-width="0.7" opacity="0.6"/>`;
    case 1: // Joint cylinder drum + flange
      return `<rect x="${cx - 14}" y="${cy - 5}" width="28" height="10" rx="4" fill="${sFill}" stroke="${sStroke}" stroke-width="1.15"/>
              <circle cx="${cx - 7}" cy="${cy}" r="3.5" fill="#f8fafc" stroke="${sStroke}" stroke-width="0.9"/>
              <circle cx="${cx + 7}" cy="${cy}" r="3.5" fill="#f8fafc" stroke="${sStroke}" stroke-width="0.9"/>`;
    case 2: // L-bracket / vernier hinge
      return `<path d="M ${cx - 13} ${cy - 9} L ${cx + 3} ${cy - 9} L ${cx + 3} ${cy - 1} L ${cx + 14} ${cy - 1} L ${cx + 14} ${cy + 9} L ${cx - 13} ${cy + 9} Z" fill="${sFill}" stroke="${sStroke}" stroke-width="1.15"/>`;
    case 3: // Chamfered thruster vent
      return `<polygon points="${cx - 13},${cy - 8} ${cx + 13},${cy - 8} ${cx + 10},${cy + 9} ${cx - 10},${cy + 9}" fill="${sFill}" stroke="${sStroke}" stroke-width="1.15"/>
              <line x1="${cx - 7}" y1="${cy - 3}" x2="${cx + 7}" y2="${cy - 3}" stroke="${sStroke}" stroke-width="0.9"/>
              <line x1="${cx - 6}" y1="${cy + 2}" x2="${cx + 6}" y2="${cy + 2}" stroke="${sStroke}" stroke-width="0.9"/>`;
    case 4: // Swept curved fin / helmet half
      return `<path d="M ${cx - 14} ${cy + 6} Q ${cx - 12} ${cy - 11} ${cx + 13} ${cy - 8} L ${cx + 10} ${cy + 8} Q ${cx} ${cy + 4} ${cx - 14} ${cy + 6} Z" fill="${sFill}" stroke="${sStroke}" stroke-width="1.15"/>`;
    case 5: // Double peg mechanical strut
      return `<rect x="${cx - 14}" y="${cy - 4}" width="28" height="8" rx="2" fill="${sFill}" stroke="${sStroke}" stroke-width="1.15"/>
              <rect x="${cx - 5}" y="${cy - 9}" width="10" height="18" rx="2" fill="${sFill}" stroke="${sStroke}" stroke-width="1.15"/>`;
    case 6: // Sloped pauldron / skirt panel
      return `<polygon points="${cx - 10},${cy - 9} ${cx + 12},${cy - 7} ${cx + 14},${cy + 8} ${cx - 14},${cy + 8}" fill="${sFill}" stroke="${sStroke}" stroke-width="1.15"/>
              <polyline points="${cx - 6},${cy - 5} ${cx + 6},${cy - 4} ${cx + 7},${cy + 4}" fill="none" stroke="${sStroke}" stroke-width="0.8" opacity="0.65"/>`;
    default: // Tapered wing / weapon receiver
      return `<polygon points="${cx - 15},${cy - 3} ${cx - 4},${cy - 9} ${cx + 15},${cy - 4} ${cx + 12},${cy + 7} ${cx - 12},${cy + 8}" fill="${sFill}" stroke="${sStroke}" stroke-width="1.15"/>`;
  }
}

export function renderRunnerCutMapSVG(pickup = {}, runnersMeta = {}) {
  const pk = asObj(pickup);
  const rm = asObj(runnersMeta);
  const rawRunner = safeStr(ownProp(pk, 'runner', '')).trim()
    || safeStr(ownProp(pk, 'code', '')).trim()
    || safeStr(ownProp(pk, 'id', '')).trim();
  const runnerCode = rawRunner.toUpperCase() || 'A1';
  const rInfo = getRunnerInfo(runnerCode, rm);
  const isFinal = Boolean(
    ownProp(pk, 'isFinalPickup')
    ?? ownProp(pk, 'retired')
    ?? ownProp(pk, 'retire')
    ?? ownProp(pk, 'final', false)
  );
  const trays = normalizePickupTrays(pk, runnerCode);
  const pickupNumSeed = safeStr(ownProp(pk, 'pickupNumber') ?? ownProp(pk, 'id', ''));
  const waveSeed = safeStr(ownProp(pk, 'wave', ''));
  const chapSeed = safeStr(ownProp(pk, 'chapter') ?? ownProp(pk, 'section', ''));
  const unlockedList = asArr(ownProp(pk, 'unlockedStepsNow', null));
  const unlockedSeed = unlockedList.length ? unlockedList.map((u) => safeStr(u)).join(',') : '';
  const traysSeed = trays
    .map((t) => `${t.name}=[${t.parts.map((p) => `${p.runner}:${p.part}x${p.qty}`).join(',')}]`)
    .join('|');
  const uid = `rcm_${hashUid(`${pickupNumSeed}#${waveSeed}#${chapSeed}#${runnerCode}#${rInfo.color}#${isFinal ? '1' : '0'}#${unlockedSeed}#${traysSeed}`)}`;

  // Flatten distinct part items on the sprue with their tray color assignment
  const sprueParts = [];
  const seen = new Set();
  let totalPieces = 0;
  trays.forEach((t) => {
    t.parts.forEach((p) => {
      totalPieces += p.qty;
      const key = `${p.runner}:${p.part}:${t.idx}`;
      if (!seen.has(key)) {
        seen.add(key);
        sprueParts.push({ ...p, trayIdx: t.idx, palette: t.palette });
      }
    });
  });

  const maxCells = 12;
  const visibleParts = sprueParts.slice(0, maxCells);
  const overflowCount = Math.max(0, sprueParts.length - maxCells);

  // Determine sprue cell grid (3x3 or 4x3)
  const cols = visibleParts.length > 9 ? 4 : 3;
  const rows = Math.max(2, Math.min(3, Math.ceil((visibleParts.length + (overflowCount ? 1 : 0)) / cols)));

  // Sprue outer box coordinates
  const sx = 20;
  const sy = 48;
  const sw = 246;
  const sh = 196;

  // Runner frame visual fill (keep white/very-light runners visible against #f8fafc)
  const frameFill = rInfo.color;
  const safeFrameFill = esc(frameFill);
  const frameStroke = '#0f172a';
  const runnerTextFill = isDarkHex(frameFill) ? '#ffffff' : '#0f172a';

  // Internal sprue crossbars
  const innerX = sx + 12;
  const innerY = sy + 24;
  const innerW = sw - 24;
  const innerH = sh - 34;
  const cellW = innerW / cols;
  const cellH = innerH / rows;

  let crossbarsSVG = '';
  for (let r = 1; r < rows; r++) {
    const y = innerY + r * cellH;
    crossbarsSVG += `<line x1="${sx + 6}" y1="${y.toFixed(1)}" x2="${sx + sw - 6}" y2="${y.toFixed(1)}" stroke="${frameStroke}" stroke-width="4.4"/>
      <line x1="${sx + 6}" y1="${y.toFixed(1)}" x2="${sx + sw - 6}" y2="${y.toFixed(1)}" stroke="${safeFrameFill}" stroke-width="2.4"/>`;
  }
  // Horizontal header divider bar under corner letter plate & cut hint
  crossbarsSVG += `<line x1="${sx + 6}" y1="${innerY.toFixed(1)}" x2="${sx + sw - 6}" y2="${innerY.toFixed(1)}" stroke="${frameStroke}" stroke-width="3.6"/>
    <line x1="${sx + 6}" y1="${innerY.toFixed(1)}" x2="${sx + sw - 6}" y2="${innerY.toFixed(1)}" stroke="${safeFrameFill}" stroke-width="1.8"/>`;
  for (let c = 1; c < cols; c++) {
    const x = innerX + c * cellW;
    crossbarsSVG += `<line x1="${x.toFixed(1)}" y1="${innerY.toFixed(1)}" x2="${x.toFixed(1)}" y2="${sy + sh - 6}" stroke="${frameStroke}" stroke-width="4"/>
      <line x1="${x.toFixed(1)}" y1="${innerY.toFixed(1)}" x2="${x.toFixed(1)}" y2="${sy + sh - 6}" stroke="${safeFrameFill}" stroke-width="2"/>`;
  }

  // Render parts + gates + red nipper cut marks inside sprue cells
  let sprueCellsSVG = '';
  visibleParts.forEach((item, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const cx = innerX + c * cellW + cellW / 2;
    const cy = innerY + r * cellH + cellH / 2 + 2;
    const topBarY = innerY + r * cellH;
    const gateY1 = topBarY + 2;
    const gateY2 = cy - 9;
    const cutY = (gateY1 + gateY2) / 2;
    const variant = hashStr(`${runnerCode}-${item.part}`);

    // Gate stem + nipper cut mark (✂ + red slash)
    sprueCellsSVG += `<g>
      <line x1="${cx.toFixed(1)}" y1="${gateY1.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${gateY2.toFixed(1)}" stroke="${frameStroke}" stroke-width="2.6"/>
      <line x1="${cx.toFixed(1)}" y1="${gateY1.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${gateY2.toFixed(1)}" stroke="${safeFrameFill}" stroke-width="1.3"/>
      <line x1="${(cx - 5).toFixed(1)}" y1="${(cutY - 2).toFixed(1)}" x2="${(cx + 5).toFixed(1)}" y2="${(cutY + 2).toFixed(1)}" stroke="#dc2626" stroke-width="1.6"/>
      <text x="${(cx + 7).toFixed(1)}" y="${(cutY + 3).toFixed(1)}" font-family="system-ui,sans-serif" font-size="8.5" font-weight="800" fill="#dc2626">✂</text>
      ${renderMiniPartSilhouette(cx, cy, variant, frameFill, frameStroke)}
      <circle cx="${(cx - 11).toFixed(1)}" cy="${(cy + 8).toFixed(1)}" r="8" fill="${esc(item.palette.dot)}" stroke="#ffffff" stroke-width="1.1"/>
      <text x="${(cx - 11).toFixed(1)}" y="${(cy + 11).toFixed(1)}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${safeStr(item.part).length > 1 ? '7.5' : '8.5'}" font-weight="900" fill="#ffffff">${esc(item.part)}</text>
      ${item.qty > 1 ? `<rect x="${(cx + 3).toFixed(1)}" y="${(cy + 2).toFixed(1)}" width="17" height="11" rx="4" fill="#0f172a"/><text x="${(cx + 11.5).toFixed(1)}" y="${(cy + 10.2).toFixed(1)}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7.5" font-weight="800" fill="#fde047">×${esc(item.qty)}</text>` : ''}
    </g>`;
  });

  // Right Side: Isometric Labeled Sorting Trays + Center Directional Flow Arrows
  const maxTrays = Math.min(trays.length, 4);
  const shownTrays = trays.slice(0, maxTrays);
  const trayAreaY = 48;
  const trayAreaH = 196;
  const trayGap = 9;
  const trayH = Math.floor((trayAreaH - trayGap * (maxTrays - 1)) / maxTrays);
  const tx = 344;
  const tw = 316;

  let flowSVG = '';
  let traysSVG = '';

  shownTrays.forEach((t, idx) => {
    const ty = trayAreaY + idx * (trayH + trayGap);
    const midY = ty + trayH / 2;
    const srcY = sy + 28 + ((idx + 0.5) / maxTrays) * (sh - 44);
    const pal = t.palette;

    // Center curved directional arrow + numbered badge
    const c1x = 294;
    const c2x = 318;
    flowSVG += `<g>
      <path d="M ${sx + sw + 2} ${srcY.toFixed(1)} C ${c1x} ${srcY.toFixed(1)}, ${c2x} ${midY.toFixed(1)}, ${tx - 7} ${midY.toFixed(1)}" fill="none" stroke="${esc(pal.stroke)}" stroke-width="2" marker-end="url(#arrInk_${uid})"/>
      <circle cx="305" cy="${((srcY + midY) / 2).toFixed(1)}" r="8.5" fill="${esc(pal.dot)}" stroke="#ffffff" stroke-width="1.2"/>
      <text x="305" y="${(((srcY + midY) / 2) + 3.2).toFixed(1)}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9" font-weight="900" fill="#ffffff">${idx + 1}</text>
    </g>`;

    // Isometric 2D Tray Box
    const bevel = 6;
    const headerH = Math.min(20, Math.max(16, Math.floor(trayH * 0.34)));
    // Format wrapped part chips inside tray
    const labels = t.parts.map((p) => formatPartLabel(p));
    const maxLineChars = 42;
    const lines = [];
    let cur = '';
    labels.forEach((lb) => {
      const next = cur ? `${cur}, ${lb}` : lb;
      if (next.length > maxLineChars && cur) {
        lines.push(cur);
        cur = lb;
      } else {
        cur = next;
      }
    });
    if (cur) lines.push(cur);
    const maxLines = trayH >= 64 ? 2 : 1;
    const shownLines = lines.slice(0, maxLines);
    if (lines.length > maxLines) {
      shownLines[maxLines - 1] = `${trunc(shownLines[maxLines - 1], maxLineChars - 6)} …`;
    }
    const pieceSum = t.parts.reduce((acc, p) => acc + p.qty, 0);

    traysSVG += `<g>
      <!-- 3D Isometric tray rim & side depth -->
      <polygon points="${tx},${ty} ${tx + bevel},${ty - bevel} ${tx + tw + bevel},${ty - bevel} ${tx + tw},${ty}" fill="${esc(pal.bg)}" stroke="#0f172a" stroke-width="1.2"/>
      <polygon points="${tx + tw},${ty} ${tx + tw + bevel},${ty - bevel} ${tx + tw + bevel},${ty + trayH - bevel} ${tx + tw},${ty + trayH}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.2"/>
      <rect x="${tx}" y="${ty}" width="${tw}" height="${trayH}" rx="2" fill="#ffffff" stroke="#0f172a" stroke-width="1.4"/>
      <!-- Color-coded tray header strip -->
      <rect x="${tx + 1}" y="${ty + 1}" width="${tw - 2}" height="${headerH}" fill="${esc(pal.bg)}"/>
      <line x1="${tx}" y1="${ty + headerH}" x2="${tx + tw}" y2="${ty + headerH}" stroke="${esc(pal.stroke)}" stroke-width="1.1"/>
      <circle cx="${tx + 10}" cy="${ty + headerH / 2 + 0.5}" r="4" fill="${esc(pal.dot)}"/>
      <text x="${tx + 19}" y="${ty + headerH / 2 + 3.5}" font-family="system-ui,sans-serif" font-size="10" font-weight="800" fill="${esc(pal.text)}">${esc(trunc(t.name, 34))}</text>
      <text x="${tx + tw - 8}" y="${ty + headerH / 2 + 3.5}" text-anchor="end" font-family="ui-monospace,monospace" font-size="9" font-weight="800" fill="#334155">${esc(pieceSum)} pcs</text>
      <!-- Exact part codes dropping into tray -->
      ${shownLines.map((ln, li) => `<text x="${tx + 10}" y="${ty + headerH + 13 + li * 13}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="10" font-weight="700" fill="#0f172a">${esc(ln)}</text>`).join('')}
    </g>`;
  });

  // Top Status Stamp (Emerald Retire vs Amber Keep)
  const stampBg = isFinal ? '#ecfdf5' : '#fffbeb';
  const stampBorder = isFinal ? '#059669' : '#d97706';
  const stampText = isFinal ? '#065f46' : '#92400e';
  const stampLabel = isFinal ? '✓ CẮT HẾT — VỨT VỎ RUNNER NGAY' : '⏳ GIỮ VỎ CHO ĐỢT SAU';
  const stampW = isFinal ? 226 : 168;
  const codeDisplay = trunc(runnerCode, 8);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 260" width="100%" role="img" aria-label="Sơ đồ cắt Runner ${esc(runnerCode)}">
  ${commonDefs(uid)}
  <!-- Technical blueprint paper -->
  <rect x="0" y="0" width="680" height="260" rx="6" fill="#f8fafc"/>
  <rect x="4" y="4" width="672" height="252" rx="4" fill="url(#bpGrid_${uid})" stroke="#0f172a" stroke-width="1.8"/>

  <!-- Top Header Strip -->
  <rect x="4" y="4" width="672" height="32" rx="3" fill="#ffffff" stroke="#0f172a" stroke-width="1.4"/>
  <rect x="10" y="9" width="84" height="22" rx="3" fill="#0f172a"/>
  <text x="52" y="23.5" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11.5" font-weight="900" fill="#ffffff">RUNNER ${esc(codeDisplay)}</text>
  <rect x="102" y="13" width="14" height="14" rx="3" fill="${safeFrameFill}" stroke="#0f172a" stroke-width="1.2"/>
  <text x="122" y="23.5" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#0f172a">${esc(trunc(rInfo.name, 26))}</text>
  <text x="292" y="23.5" font-family="ui-monospace,monospace" font-size="10" font-weight="700" fill="#475569">• ${esc(totalPieces)} chi tiết${overflowCount > 0 ? ` (+${esc(overflowCount)} mã)` : ''}</text>

  <!-- Corner Retire / Keep Stamp -->
  <rect x="${670 - stampW}" y="9" width="${stampW}" height="22" rx="11" fill="${stampBg}" stroke="${stampBorder}" stroke-width="1.6"/>
  <text x="${670 - stampW / 2}" y="23.3" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.6" font-weight="900" fill="${stampText}">${esc(stampLabel)}</text>

  <!-- LEFT: Realistic Molded Plastic Sprue Frame -->
  <g>
    <!-- Outer injection-molded tubular runner border -->
    <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="10" fill="#ffffff" fill-opacity="0.72" stroke="${frameStroke}" stroke-width="7.5"/>
    <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="10" fill="none" stroke="${safeFrameFill}" stroke-width="4.5"/>
    <rect x="${sx + 1.5}" y="${sy + 1.5}" width="${sw - 3}" height="${sh - 3}" rx="9" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="0.9"/>

    <!-- Molded Corner Letter Plate -->
    <path d="M ${sx + 2} ${sy + 2} L ${sx + 66} ${sy + 2} L ${sx + 58} ${sy + 23} L ${sx + 2} ${sy + 23} Z" fill="${safeFrameFill}" stroke="${frameStroke}" stroke-width="1.5"/>
    <text x="${sx + 28}" y="${sy + 16.5}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="900" fill="${runnerTextFill}">${esc(codeDisplay)}</text>
    <circle cx="${sx + 50}" cy="${sy + 12}" r="2.3" fill="none" stroke="${runnerTextFill}" stroke-width="0.9" opacity="0.75"/>
    <circle cx="${sx + sw - 12}" cy="${sy + 12}" r="2.5" fill="#cbd5e1" stroke="#0f172a" stroke-width="0.8"/>
    <circle cx="${sx + 12}" cy="${sy + sh - 12}" r="2.5" fill="#cbd5e1" stroke="#0f172a" stroke-width="0.8"/>

    <!-- Sprue label hint -->
    <text x="${sx + sw - 18}" y="${sy + 15.5}" text-anchor="end" font-family="system-ui,sans-serif" font-size="8.2" font-weight="800" fill="#dc2626">✂ CẮT TẠI CỔNG GATE</text>

    ${crossbarsSVG}
    ${sprueCellsSVG}
  </g>

  <!-- CENTER: Flow Arrows -->
  ${flowSVG}

  <!-- RIGHT: Isometric Sorting Trays -->
  ${traysSVG}
</svg>`;
}

// ---------------------------------------------------------------------------
// 4. EXPORT 2: Bandai 2D Isometric Exploded Assembly Blueprint Engine
// ---------------------------------------------------------------------------

function resolveDiagramKind(stepObj = {}) {
  const step = asObj(stepObj);
  const rawDk = safeStr(ownProp(step, 'diagramKind', '')).trim();
  if (rawDk !== '') {
    const dk = rawDk.toLowerCase();
    if (hasOwn(DIAGRAM_RENDERERS, dk) && typeof DIAGRAM_RENDERERS[dk] === 'function') {
      return dk;
    }
  }
  const code = safeStr(ownProp(step, 'step', '')).trim();
  const exactMap = {
    '1-1': 'head_core',
    '1-2': 'head_shell',
    '1-3': 'head_vfin',
    '2-1': 'torso_spine',
    '2-2': 'torso_core',
    '2-3': 'torso_armor',
    '2-4': 'torso_core',
    '2-5': 'torso_armor',
    '2-6': 'torso_spine',
    '2-7': 'torso_vents',
    '2-8': 'torso_armor',
    '2-9': 'torso_armor',
    '2-10': 'torso_vents',
    '3-2': 'arm_frame',
    '3-3': 'arm_frame',
    '3-4': 'arm_gauntlet',
    '3-5': 'arm_gauntlet',
    '3-6': 'arm_gauntlet',
    '3-7': 'arm_gauntlet',
    '3-8': 'arm_gauntlet',
    '3-9': 'arm_gauntlet',
    '3-10': 'arm_gauntlet',
    '3-11': 'arm_hands',
    '3-12': 'shoulder_pauldron',
    '3-13': 'shoulder_pauldron',
    '3-14': 'shoulder_pauldron',
    '3-15': 'shoulder_pauldron',
    '3-16': 'upper_combine',
    '4-1': 'waist_frame',
    '4-2': 'waist_frame',
    '4-3': 'waist_frame',
    '4-4': 'waist_frame',
    '4-5': 'waist_skirts',
    '4-6': 'waist_skirts',
    '4-7': 'waist_skirts',
    '4-8': 'waist_skirts',
    '4-9': 'waist_skirts',
    '4-10': 'waist_skirts',
    '5-1': 'leg_knee',
    '5-2': 'leg_thigh',
    '5-3': 'leg_thigh',
    '5-4': 'leg_calf',
    '5-5': 'leg_calf',
    '5-6': 'leg_calf',
    '5-7': 'leg_calf',
    '5-8': 'leg_calf',
    '5-9': 'leg_calf',
    '5-10': 'leg_foot',
    '5-11': 'leg_foot',
    '5-12': 'leg_foot',
    '5-13': 'leg_foot',
    '5-14': 'ms_combine',
    '6-1': 'backpack_core',
    '6-2': 'backpack_core',
    '6-3': 'backpack_core',
    '6-4': 'backpack_core',
    '6-5': 'backpack_core',
    '6-6': 'backpack_core',
    '6-7': 'backpack_verniers',
    '6-8': 'backpack_verniers',
    '6-9': 'backpack_hangers',
    '6-10': 'backpack_hangers',
    '6-11': 'backpack_hangers',
    '6-12': 'backpack_hangers',
    '7-1': 'bazooka',
    '7-2': 'bazooka',
    '7-3': 'bazooka',
    '7-4': 'bazooka',
    '7-5': 'bazooka',
    '7-6': 'bazooka',
    '7-7': 'bazooka',
    '7-8': 'bazooka',
    '8-1': 'rifle',
    '8-2': 'rifle',
    '8-3': 'rifle',
    '8-4': 'rifle',
    '8-5': 'rifle',
    '8-6': 'rifle',
    '9': 'saber',
    '9-1': 'saber',
    '10-1': 'shield',
    '10-2': 'shield',
    '10-3': 'shield',
    '10-4': 'shield',
    '10-5': 'shield',
    '10-6': 'shield',
    '10-7': 'shield',
    '11-1': 'funnel_dock',
    '11-2': 'funnel_dock',
    '11-3': 'funnel_dock',
    '11-4': 'funnel_dock',
    '11-5': 'funnel_blade',
    '11-6': 'funnel_hinge',
    '11-7': 'funnel_stack',
    '12-1': 'action_base',
    '12-2': 'action_base',
    '12-3': 'final_loadout',
  };
  if (hasOwn(exactMap, code)) return exactMap[code];

  const zone = safeStr(ownProp(step, 'zone', '')).trim().toLowerCase();
  const zoneMap = {
    head: 'head_core',
    torso: 'torso_core',
    arms: 'arm_frame',
    waist: 'waist_frame',
    legs: 'leg_calf',
    backpack: 'backpack_core',
    bazooka: 'bazooka',
    rifle: 'rifle',
    saber: 'saber',
    shield: 'shield',
    funnels: 'funnel_blade',
    stand_final: 'final_loadout',
  };
  return hasOwn(zoneMap, zone) ? zoneMap[zone] : 'torso_core';
}

// Helper to pick a real part from stepObj.parts by index, falling back to canonical default
function partAt(parts, idx, defRunner, defNum) {
  if (isArr(parts) && parts[idx] && typeof parts[idx] === 'object') {
    const p = parts[idx];
    return {
      runner: safeStr(ownProp(p, 'runner', '')).trim() || defRunner,
      part: safeStr(ownProp(p, 'part', '')).trim() || defNum,
      qty: safeQty(ownProp(p, 'qty', 1)),
    };
  }
  return { runner: defRunner, part: defNum, qty: 1 };
}

function drawPanelDivider(x = 340) {
  return `<line x1="${x}" y1="38" x2="${x}" y2="230" stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="5 3"/>`;
}

function panelBadge(x, y, text) {
  return `<g>
    <rect x="${x}" y="${y}" width="${text.length * 6.2 + 12}" height="15" rx="3" fill="#e2e8f0" stroke="#64748b" stroke-width="0.8"/>
    <text x="${x + 6}" y="${y + 10.5}" font-family="system-ui,sans-serif" font-size="8.5" font-weight="800" fill="#1e293b">${esc(text)}</text>
  </g>`;
}

// --- BESPOKE BANDAI 2D ISOMETRIC BLUEPRINT SCENES ---

function drawHeadCore(uid, parts, rm, ctx = {}) {
  // Authentic 2-panel replica of p05_sec1_head.png Step 1-1!
  const decalMode = ctx.decalMode || 'step';
  const isStep11 = (ctx.stepCode || '1-1') === '1-1';
  let headOpticOverlaySVG = '';
  let maskStepNum = 2;

  if (isStep11 && decalMode === 'step') {
    maskStepNum = 3;
    headOpticOverlaySVG = `<g class="svg-decal-callout" data-decal-step="1-1" data-decal-ids="181">
    <path d="M 148 76 Q 168 83 188 76 L 185 83 Q 168 89 151 83 Z" fill="#1e293b" stroke="#0f172a" stroke-width="1"/>
    <polygon points="154,79 164,81 163,84 155,82" fill="#34d399"/>
    <polygon points="182,79 172,81 173,84 181,82" fill="#34d399"/>
    <line x1="198" y1="78" x2="188" y2="79" stroke="#e11d48" stroke-width="1.25" stroke-dasharray="3 2"/>
    <circle cx="188" cy="79" r="3.5" fill="none" stroke="#e11d48" stroke-width="1.1"/>
    <rect x="198" y="69" width="124" height="18" rx="3.5" fill="#fff1f2" stroke="#e11d48" stroke-width="1.25"/>
    <rect x="198" y="69" width="42" height="18" rx="3.5" fill="#e11d48"/>
    <text x="219" y="81.2" text-anchor="middle" font-family="ui-monospace,monospace" font-size="8.4" font-weight="900" fill="#ffffff">#181</text>
    <text x="245" y="81.2" font-family="system-ui,sans-serif" font-size="8.2" font-weight="800" fill="#881337">Foil mắt kép</text>
    ${axisArrow(168, 89, 168, 122, uid, 2)}
  </g>`;
  } else if (isStep11 && decalMode === 'batch_end') {
    maskStepNum = 3;
    headOpticOverlaySVG = `<g class="svg-decal-callout is-internal-warning" data-internal-decal-warning="181" data-decal-step="1-1" data-decal-ids="181">
    <path d="M 148 76 Q 168 83 188 76 L 185 83 Q 168 89 151 83 Z" fill="#1e293b" stroke="#d97706" stroke-width="1.35"/>
    <polygon points="154,79 164,81 163,84 155,82" fill="#34d399"/>
    <polygon points="182,79 172,81 173,84 181,82" fill="#34d399"/>
    <line x1="194" y1="78" x2="188" y2="79" stroke="#d97706" stroke-width="1.4" stroke-dasharray="3 2"/>
    <circle cx="168" cy="81" r="22" fill="none" stroke="#f59e0b" stroke-width="1.1" stroke-dasharray="3 2"/>
    <rect x="194" y="62" width="142" height="32" rx="4" fill="#fffbeb" stroke="#d97706" stroke-width="1.5"/>
    <text x="265" y="75" text-anchor="middle" font-family="ui-monospace,monospace" font-size="8.3" font-weight="900" fill="#b45309">⚠ DÁN NGAY TEM #181</text>
    <text x="265" y="87" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7.7" font-weight="800" fill="#92400e">LÕI MẮT KÍN TRƯỚC 1-2!</text>
    ${axisArrow(168, 89, 168, 122, uid, 2, '#dc2626')}
  </g>`;
  }

  return `
  ${drawPanelDivider(342)}
  ${panelBadge(16, 40, 'A. Cụm mắt & Mặt nạ V')}
  ${panelBadge(354, 40, 'B. Khung đầu trong C3⑧')}

  <!-- LEFT PANEL: A1(7) mask -> G5(6) twin-eye core <- G6(4) rear camera -->
  ${headOpticOverlaySVG}

  <!-- G5(6) T-shaped twin-eye sensor core -->
  <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <path d="M 146 130 L 190 130 L 188 144 L 177 146 L 175 174 L 161 174 L 159 146 L 148 144 Z" fill="url(#gEmerald_${uid})"/>
    <polygon points="151,135 164,137 163,143 152,141" fill="#ecfdf5" stroke="#065f46" stroke-width="0.9"/>
    <polygon points="185,135 172,137 173,143 184,141" fill="#ecfdf5" stroke="#065f46" stroke-width="0.9"/>
    <rect x="163" y="150" width="10" height="18" rx="1.5" fill="#059669"/>
  </g>
  ${calloutPill(168, 200, 'G5', '6', 1, rm)}

  <!-- A1(7) sculpted angular V-mask coming from left -->
  <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <polygon points="48,144 74,136 86,154 78,176 58,178 44,160" fill="url(#gWhite_${uid})"/>
    <polygon points="59,165 73,165 69,176 62,176" fill="url(#gRed_${uid})"/>
    <line x1="54" y1="152" x2="76" y2="150" stroke="#475569" stroke-width="1"/>
    <line x1="55" y1="157" x2="75" y2="155" stroke="#475569" stroke-width="1"/>
  </g>
  ${axisArrow(92, 156, 146, 156, uid, maskStepNum)}
  ${calloutPill(66, 200, 'A1', '7', 1, rm)}

  <!-- G6(4) tiny rear sensor coming from right (①) -->
  <g stroke="#0f172a" stroke-width="1.3" stroke-linejoin="round">
    <polygon points="258,136 294,132 302,142 290,149 260,146" fill="url(#gEmerald_${uid})"/>
    <rect x="276" y="136" width="14" height="6" rx="1" fill="#a7f3d0"/>
  </g>
  ${axisArrow(254, 141, 195, 141, uid, 1)}
  ${calloutPill(282, 174, 'G6', '4', 1, rm)}

  <!-- RIGHT PANEL: C3(8) U-shaped brow sandwiched by A2(7) left & A2(6) right -->
  <!-- C3(8) U-shaped dark brow band -->
  <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <path d="M 446 74 Q 492 58 538 74 L 548 98 L 528 104 L 520 86 Q 492 77 464 86 L 456 104 L 436 98 Z" fill="url(#gFrame_${uid})"/>
    <path d="M 464 78 Q 492 70 520 78" fill="none" stroke="#e2e8f0" stroke-width="1.1"/>
  </g>
  ${calloutPill(410, 74, 'C3', '8', 1, rm)}

  <!-- A2(7) left cranial temple plate -->
  <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <path d="M 380 156 L 414 138 L 434 148 L 430 180 L 396 186 L 378 172 Z" fill="url(#gNavy_${uid})"/>
    <circle cx="406" cy="162" r="5" fill="#94a3b8"/>
    <rect x="415" y="152" width="10" height="14" rx="1" fill="#475569"/>
  </g>
  ${axisArrow(428, 142, 466, 102, uid, 1)}
  ${calloutPill(406, 206, 'A2', '7', 1, rm)}

  <!-- A2(6) right cranial plate -->
  <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <path d="M 508 148 L 542 136 L 560 154 L 552 184 L 518 182 L 504 166 Z" fill="url(#gNavy_${uid})"/>
    <circle cx="534" cy="162" r="5" fill="#94a3b8"/>
    <rect x="514" y="152" width="10" height="14" rx="1" fill="#475569"/>
  </g>
  ${axisArrow(524, 138, 504, 102, uid, 2)}
  ${calloutPill(534, 206, 'A2', '6', 1, rm)}

  <!-- Assembled inner brow thumbnail -->
  <g transform="translate(592, 114)" stroke="#0f172a" stroke-width="1.2" stroke-linejoin="round">
    <rect x="-8" y="-12" width="66" height="54" rx="4" fill="#ffffff" stroke="#94a3b8" stroke-dasharray="3 2"/>
    <path d="M 4 8 Q 25 -4 46 8 L 48 26 L 36 32 L 14 32 L 2 26 Z" fill="url(#gNavy_${uid})"/>
    <path d="M 8 10 Q 25 2 42 10 L 40 17 Q 25 11 10 17 Z" fill="url(#gFrame_${uid})"/>
    <text x="25" y="-1" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7.5" font-weight="800" fill="#475569">KẾT QUẢ</text>
  </g>`;
}

function drawHeadShell(uid, parts, rm) {
  // Authentic 2-panel replica of p05_sec1_head.png Step 1-2!
  return `
  ${drawPanelDivider(350)}
  ${panelBadge(16, 40, 'A. Ốp mũ trái A1⑬ + lõi mắt')}
  ${panelBadge(362, 40, 'B. Khớp cổ G3③ + Đóng mũ phải A1⑭')}

  <!-- LEFT PANEL -->
  <!-- G6(8) curved top camera strip dropping in (①) -->
  <g stroke="#0f172a" stroke-width="1.35" stroke-linejoin="round">
    <path d="M 160 66 Q 186 58 212 66 L 208 77 Q 186 71 164 77 Z" fill="url(#gEmerald_${uid})"/>
  </g>
  ${calloutPill(252, 70, 'G6', '8', 1, rm)}
  ${axisArrow(184, 80, 148, 104, uid, 1)}

  <!-- A1(13) LEFT curved clamshell helmet half -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <path d="M 68 134 C 76 92, 134 86, 166 106 L 172 138 L 148 164 L 106 168 L 78 156 Z" fill="url(#gWhite_${uid})"/>
    <!-- Inner helmet cavity & ear vulcan duct -->
    <path d="M 96 122 C 110 108, 142 110, 152 126 L 142 148 L 104 148 Z" fill="#cbd5e1"/>
    <circle cx="88" cy="138" r="5" fill="#64748b"/>
    <line x1="74" y1="146" x2="102" y2="154" stroke="#0f172a" stroke-width="1.1"/>
  </g>
  ${calloutPill(64, 184, 'A1', '13', 1, rm)}

  <!-- Face/Eye sub-unit sliding UP from bottom (②) -->
  <g transform="translate(132, 192)" stroke="#0f172a" stroke-width="1.3" stroke-linejoin="round">
    <polygon points="-14,-8 14,-8 12,12 0,18 -12,12" fill="url(#gWhite_${uid})"/>
    <rect x="-12" y="-6" width="24" height="7" fill="url(#gEmerald_${uid})"/>
    <polygon points="-4,10 4,10 2,17 -2,17" fill="url(#gRed_${uid})"/>
  </g>
  ${axisArrow(132, 182, 132, 154, uid, 2)}

  <!-- Inner cranial block sliding in from right (③) -->
  <g transform="translate(274, 132)" stroke="#0f172a" stroke-width="1.35" stroke-linejoin="round">
    <path d="M -24 -14 Q 0 -24 24 -14 L 26 14 L 12 22 L -16 20 L -26 8 Z" fill="url(#gNavy_${uid})"/>
    <path d="M -18 -10 Q 0 -17 18 -10 L 16 -2 Q 0 -8 -16 -2 Z" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(244, 132, 174, 132, uid, 3)}
  <text x="274" y="170" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="700" fill="#475569">Lõi đầu từ 1-1</text>

  <!-- RIGHT PANEL -->
  <!-- A1(14) RIGHT curved clamshell helmet half closing (②) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <path d="M 384 114 C 402 80, 456 84, 470 116 L 456 154 L 424 162 L 392 146 Z" fill="url(#gWhite_${uid})"/>
    <path d="M 402 108 Q 430 96 452 114" fill="none" stroke="#64748b" stroke-width="1.1"/>
    <polygon points="440,126 454,124 452,142 436,144" fill="#cbd5e1"/>
  </g>
  ${calloutPill(418, 72, 'A1', '14', 1, rm)}
  ${axisArrow(472, 128, 526, 128, uid, 2)}

  <!-- Receiving assembled left shell -->
  <g transform="translate(588, 126)" stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <path d="M -46 -12 C -38 -42, 18 -46, 44 -18 L 48 16 L 20 36 L -22 34 L -46 14 Z" fill="url(#gWhite_${uid})"/>
    <path d="M -30 -8 C -18 -26, 16 -26, 30 -8 L 24 18 L -20 18 Z" fill="url(#gNavy_${uid})"/>
    <rect x="-14" y="6" width="24" height="8" rx="1" fill="url(#gEmerald_${uid})"/>
    <circle cx="0" cy="28" r="7" fill="#475569" stroke-dasharray="2 1.5"/>
  </g>

  <!-- G3(3) L-bent ball-joint neck peg inserting UP from bottom (①) -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <path d="M 508 190 L 524 190 L 526 206 L 510 206 Z" fill="url(#gFrame_${uid})"/>
    <circle cx="517" cy="186" r="8" fill="url(#gFrame_${uid})"/>
    <circle cx="518" cy="212" r="9.5" fill="url(#gFrame_${uid})"/>
  </g>
  ${calloutPill(458, 206, 'G3', '3', 1, rm)}
  ${axisArrow(528, 182, 578, 158, uid, 1)}`;
}

function drawHeadVfin(uid, parts, rm) {
  // Authentic 2-panel replica of p05_sec1_head.png Step 1-3!
  return `
  ${drawPanelDivider(366)}
  ${panelBadge(16, 40, 'A. Gắn sừng V-Fin G1㉖ + khóa trán A2⑤')}
  ${panelBadge(378, 40, 'B. Đậy nắp đỉnh đầu A1⑨')}

  <!-- LEFT PANEL: A2(5) crest + G1(26) 4-blade Nu Gundam V-fin -> Helmet -->
  <!-- A2(5) chamfered diamond forehead crest -->
  <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <polygon points="48,128 60,114 72,128 66,154 54,154" fill="url(#gNavy_${uid})"/>
    <polygon points="56,126 64,126 62,144 58,144" fill="url(#gRed_${uid})"/>
  </g>
  ${calloutPill(60, 178, 'A2', '5', 1, rm)}
  ${axisArrow(76, 136, 118, 136, uid, 2)}

  <!-- G1(26) iconic 4-blade Nu Gundam golden V-fin -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <!-- Main wide outer blades -->
    <polygon points="146,144 92,70 102,68 148,128 194,68 204,70 150,144 148,154" fill="url(#gGold_${uid})"/>
    <!-- Inner secondary Nu Gundam cheek-antennas -->
    <polygon points="146,138 124,84 131,84 148,126 165,84 172,84 150,138" fill="url(#gGold_${uid})"/>
    <!-- Center socket diamond -->
    <polygon points="142,132 148,124 154,132 148,148" fill="#fef08a"/>
  </g>
  ${calloutPill(148, 186, 'G1', '26', 1, rm)}
  ${axisArrow(184, 136, 236, 136, uid, 1)}

  <!-- Finished Helmet receiving V-fin -->
  <g transform="translate(292, 136)" stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <path d="M -46 -6 C -42 -42, 16 -46, 42 -16 L 44 20 L 18 40 L -24 38 L -46 16 Z" fill="url(#gWhite_${uid})"/>
    <path d="M -38 2 L -10 10 L -14 26 L -36 18 Z" fill="#e2e8f0"/>
    <polygon points="-38,6 -16,11 -18,17 -38,12" fill="url(#gEmerald_${uid})"/>
    <polygon points="-34,26 -24,28 -27,36 -33,34" fill="url(#gRed_${uid})"/>
    <line x1="6" y1="-22" x2="28" y2="16" stroke="#64748b" stroke-width="1"/>
  </g>

  <!-- RIGHT PANEL: A1(9) arched mohawk crest sliding straight DOWN (③) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <path d="M 484 74 Q 528 54 574 68 L 584 82 L 552 84 Q 528 76 492 86 Z" fill="url(#gWhite_${uid})"/>
    <rect x="492" y="75" width="12" height="6" fill="url(#gEmerald_${uid})"/>
  </g>
  ${calloutPill(616, 78, 'A1', '9', 1, rm)}
  ${axisArrow(530, 88, 530, 128, uid, 3)}

  <!-- Completed Nu Gundam Head Portrait -->
  <g transform="translate(530, 168)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <path d="M -46 -8 C -40 -42, 18 -46, 44 -16 L 46 18 L 18 38 L -24 36 L -46 14 Z" fill="url(#gWhite_${uid})"/>
    <polygon points="-36,4 -12,10 -14,16 -36,10" fill="url(#gEmerald_${uid})"/>
    <polygon points="-34,24 -22,26 -25,34 -32,32" fill="url(#gRed_${uid})"/>
    <!-- Mounted V-fin -->
    <polygon points="-30,0 -74,-52 -64,-54 -28,-12 8,-52 16,-48 -24,2" fill="url(#gGold_${uid})"/>
    <polygon points="-30,-2 -50,-40 -44,-40 -28,-14 -12,-38 -6,-36 -26,0" fill="url(#gGold_${uid})"/>
    <polygon points="-34,-6 -28,-16 -22,-6 -26,8 -31,8" fill="url(#gNavy_${uid})"/>
  </g>`;
}

function drawTorsoSpine(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'A3', '24');
  const p1 = partAt(parts, 1, 'G3', '7');
  const p2 = partAt(parts, 4, 'A3', '16');
  const p3 = partAt(parts, 6, 'A3', '15');
  return `
  ${drawPanelDivider(340)}
  ${panelBadge(16, 40, 'A. Trục cầu bụng & Đế khớp')}
  ${panelBadge(352, 40, 'B. Khung cột sống & Vòng vai')}

  <!-- LEFT: Waist ball post G3(7) + yoke A3(24/23) + base plate A1(8) -->
  ${isoCyl(174, 126, 20, 8, 34, `url(#gFrame_${uid})`, '#cbd5e1')}
  <circle cx="174" cy="116" r="13" fill="url(#gFrame_${uid})" stroke="#0f172a" stroke-width="1.5"/>
  <!-- Side peg A3(24) -->
  ${isoBox(74, 124, 30, 14, 8, 6, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}
  ${axisArrow(116, 131, 152, 131, uid, 1)}
  ${calloutPill(88, 162, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(174, 84, p1.runner, p1.part, p1.qty, rm)}
  <!-- Lower skirt collar -->
  ${isoBox(146, 184, 56, 18, 12, 8, '#f8fafc', '#cbd5e1', `url(#gWhite_${uid})`)}
  ${axisArrow(174, 164, 174, 182, uid, 2)}

  <!-- RIGHT: Ribbed central spine A3(16) + pins + back cage A3(15) -->
  ${isoBox(414, 96, 56, 86, 16, 10, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}
  <!-- Ribbed spine detail lines -->
  <line x1="422" y1="116" x2="462" y2="116" stroke="#0f172a" stroke-width="1.2"/>
  <line x1="422" y1="132" x2="462" y2="132" stroke="#0f172a" stroke-width="1.2"/>
  <line x1="422" y1="148" x2="462" y2="148" stroke="#0f172a" stroke-width="1.2"/>
  <line x1="422" y1="164" x2="462" y2="164" stroke="#0f172a" stroke-width="1.2"/>
  <!-- Shoulder loops on top -->
  <path d="M 422 94 C 422 76, 440 76, 440 94" fill="none" stroke="#0f172a" stroke-width="4"/>
  <path d="M 448 94 C 448 76, 466 76, 466 94" fill="none" stroke="#0f172a" stroke-width="4"/>

  ${calloutPill(442, 206, p2.runner, p2.part, p2.qty, rm)}
  <!-- Closing back spine shell -->
  ${isoBox(552, 102, 52, 76, 14, 9, '#cbd5e1', '#64748b', `url(#gFrame_${uid})`)}
  <rect x="564" y="120" width="28" height="36" rx="2" fill="#334155" stroke="#0f172a" stroke-width="1.2"/>
  ${axisArrow(546, 140, 490, 140, uid, 3)}
  ${calloutPill(580, 206, p3.runner, p3.part, p3.qty, rm)}`;
}

function drawTorsoCore(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'A2', '10');
  const p1 = partAt(parts, 1, 'G5', '4');
  const p2 = partAt(parts, 2, 'G4', '10');
  const p3 = partAt(parts, 3, 'G3', '4');
  return `
  ${drawPanelDivider(356)}
  ${panelBadge(16, 40, 'A. Buồng lái Psycho-Frame')}
  ${panelBadge(368, 40, 'B. Khớp kéo bả vai L/R')}

  <!-- LEFT: Cockpit core + glowing emerald Psycho-Frame sphere + hinged hatch -->
  ${isoBox(152, 92, 92, 98, 22, 14, '#64748b', '#334155', `url(#gFrame_${uid})`)}
  <!-- Emerald psycho-frame cockpit sphere -->
  <circle cx="198" cy="140" r="22" fill="url(#gEmerald_${uid})" stroke="#0f172a" stroke-width="1.6"/>
  <ellipse cx="198" cy="140" rx="22" ry="8" fill="none" stroke="#ecfdf5" stroke-width="1.1"/>
  <ellipse cx="198" cy="140" rx="8" ry="22" fill="none" stroke="#ecfdf5" stroke-width="1.1"/>
  ${calloutPill(292, 112, p1.runner, p1.part, p1.qty, rm)}
  <line x1="256" y1="116" x2="218" y2="132" stroke="#0f172a" stroke-width="1.1"/>

  <!-- Hinged navy cockpit door A2(10) snapping from left -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <polygon points="56,112 96,104 102,162 66,174 52,150" fill="url(#gNavy_${uid})"/>
    <polygon points="68,120 88,116 90,148 72,154" fill="#475569"/>
  </g>
  ${axisArrow(106, 140, 148, 140, uid, 1)}
  ${calloutPill(76, 198, p0.runner, p0.part, p0.qty, rm)}

  <!-- RIGHT: Pull-out shoulder swing drums (L/R) -->
  <!-- Left & Right shoulder drum blocks -->
  ${isoBox(402, 110, 44, 46, 12, 8, '#cbd5e1', '#475569', `url(#gFrame_${uid})`)}
  ${isoCyl(476, 118, 14, 6, 30, `url(#gFrame_${uid})`, '#94a3b8')}
  ${axisArrow(496, 134, 540, 134, uid, 2)}
  <!-- Receiving chest ribcage shoulder socket -->
  ${isoBox(546, 94, 82, 86, 18, 12, '#334155', '#1e293b', `url(#gNavy_${uid})`)}
  <circle cx="566" cy="134" r="14" fill="#0f172a" stroke="#94a3b8" stroke-width="1.6"/>
  <circle cx="566" cy="134" r="6" fill="#38bdf8"/>
  <!-- Pull-out swing motion arc -->
  <path d="M 464 88 Q 504 72 536 90" fill="none" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="3 2" marker-end="url(#arrRed_${uid})"/>
  <text x="502" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="800" fill="#dc2626">KHỚP KÉO MỞ VAI</text>
  ${calloutPill(424, 188, p2.runner, p2.part, p2.qty, rm)}
  ${calloutPill(516, 188, p3.runner, p3.part, p3.qty, rm)}`;
}

function drawTorsoArmor(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'A2', '15');
  const p1 = partAt(parts, 1, 'A2', '16');
  return `
  ${panelBadge(16, 40, 'Ốp Giáp Ngực Ngoài Midnight Navy L / R')}

  <!-- Center Torso Inner Frame -->
  <g transform="translate(340, 134)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="-64,-44 64,-44 74,4 54,48 -54,48 -74,4" fill="url(#gFrame_${uid})"/>
    <!-- Neck collar & emerald chest sensor -->
    <polygon points="-32,-58 32,-58 42,-42 -42,-42" fill="url(#gWhite_${uid})"/>
    <rect x="-14" y="-36" width="28" height="14" rx="2" fill="url(#gNavy_${uid})"/>
    <rect x="-8" y="-33" width="16" height="7" fill="url(#gEmerald_${uid})"/>
    <!-- Center cockpit wedge -->
    <polygon points="-20,-14 20,-14 24,38 0,48 -24,38" fill="url(#gNavy_${uid})"/>
    <polygon points="-14,40 14,40 10,56 -10,56" fill="url(#gRed_${uid})"/>
  </g>

  <!-- LEFT Sloped Midnight Navy Chest Cowl A2(15) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="94,94 176,84 196,124 176,174 106,164 86,126" fill="url(#gNavy_${uid})"/>
    <polygon points="118,128 164,124 160,150 116,152" fill="#0f172a"/>
    <line x1="102" y1="106" x2="178" y2="98" stroke="#94a3b8" stroke-width="1"/>
  </g>
  ${axisArrow(202, 132, 266, 132, uid, 1)}
  ${calloutPill(140, 198, p0.runner, p0.part, p0.qty, rm)}
  <text x="140" y="76" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.5" font-weight="900" fill="#0284c7">TRÁI (L)</text>

  <!-- RIGHT Sloped Midnight Navy Chest Cowl A2(16) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="586,94 504,84 484,124 504,174 574,164 594,126" fill="url(#gNavy_${uid})"/>
    <polygon points="562,128 516,124 520,150 564,152" fill="#0f172a"/>
    <line x1="578" y1="106" x2="502" y2="98" stroke="#94a3b8" stroke-width="1"/>
  </g>
  ${axisArrow(478, 132, 414, 132, uid, 2)}
  ${calloutPill(540, 198, p1.runner, p1.part, p1.qty, rm)}
  <text x="540" y="76" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.5" font-weight="900" fill="#dc2626">PHẢI (R)</text>`;
}

function drawTorsoVents(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'C3', '7');
  const p1 = partAt(parts, 1, 'A2', '8');
  const p2 = partAt(parts, 2, 'G1', '10');
  const p3 = partAt(parts, 3, 'G1', '11');
  return `
  ${drawPanelDivider(316)}
  ${panelBadge(16, 40, 'A. Chi tiết 3 lá tản nhiệt vàng')}
  ${panelBadge(328, 40, 'B. Lắp hốc gió L/R vào ngực')}

  <!-- LEFT: Zoomed 3-slat yellow chest vent stack -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <!-- Inner dark louver housing C3(7)/A2(8) -->
    ${isoBox(166, 94, 84, 72, 16, 10, '#475569', '#1e293b', `url(#gNavy_${uid})`)}
    <!-- 3-slat golden yellow vent insert -->
    <polygon points="56,102 114,94 118,162 60,168" fill="url(#gGold_${uid})"/>
    <line x1="62" y1="116" x2="112" y2="111" stroke="#0f172a" stroke-width="2.4"/>
    <line x1="64" y1="133" x2="113" y2="128" stroke="#0f172a" stroke-width="2.4"/>
    <line x1="66" y1="150" x2="114" y2="145" stroke="#0f172a" stroke-width="2.4"/>
  </g>
  ${axisArrow(122, 132, 162, 132, uid, 1)}
  ${calloutPill(86, 198, p2.runner, p2.part, p2.qty, rm)}
  ${calloutPill(212, 198, p0.runner, p0.part, p0.qty, rm)}

  <!-- RIGHT: Full Navy Torso Front receiving both Yellow Chest Vents -->
  <g transform="translate(498, 140)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="-96,-54 96,-54 108,8 78,56 -78,56 -108,8" fill="url(#gNavy_${uid})"/>
    <!-- White collar -->
    <polygon points="-42,-72 42,-72 52,-52 -52,-52" fill="url(#gWhite_${uid})"/>
    <!-- Center red/white cockpit -->
    <polygon points="-24,-46 24,-46 28,44 0,58 -28,44" fill="url(#gWhite_${uid})"/>
    <polygon points="-16,-16 16,-16 18,30 -18,30" fill="url(#gNavy_${uid})"/>
    <rect x="-12" y="34" width="24" height="14" fill="url(#gRed_${uid})"/>
    <!-- Left & Right Yellow 3-slat vents seated -->
    <polygon points="-86,-22 -36,-22 -34,26 -80,22" fill="url(#gGold_${uid})"/>
    <line x1="-82" y1="-10" x2="-38" y2="-10" stroke="#0f172a" stroke-width="2"/>
    <line x1="-80" y1="2" x2="-37" y2="2" stroke="#0f172a" stroke-width="2"/>
    <line x1="-78" y1="14" x2="-36" y2="14" stroke="#0f172a" stroke-width="2"/>

    <polygon points="86,-22 36,-22 34,26 80,22" fill="url(#gGold_${uid})"/>
    <line x1="82" y1="-10" x2="38" y2="-10" stroke="#0f172a" stroke-width="2"/>
    <line x1="80" y1="2" x2="37" y2="2" stroke="#0f172a" stroke-width="2"/>
    <line x1="78" y1="14" x2="36" y2="14" stroke="#0f172a" stroke-width="2"/>
  </g>
  ${axisArrow(382, 134, 412, 134, uid, 2)}
  ${axisArrow(614, 134, 584, 134, uid, 3)}
  ${calloutPill(374, 198, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(616, 198, p3.runner, p3.part, p3.qty, rm)}`;
}

function drawArmFrame(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'G4', '9');
  const p1 = partAt(parts, 1, 'A8', '9');
  const p2 = partAt(parts, 4, 'G3', '14');
  const p3 = partAt(parts, 5, 'G5', '1');
  return `
  ${drawPanelDivider(344)}
  ${panelBadge(16, 40, 'A. Bắp tay & Khớp khuỷu đôi (×2)')}
  ${panelBadge(356, 40, 'B. Xương cẳng tay & Cổ tay')}

  <!-- LEFT: Bicep cylinder + double-joint elbow drum linkage -->
  ${isoCyl(154, 72, 24, 9, 44, `url(#gWhite_${uid})`, '#e2e8f0')}
  <!-- Upper elbow drum -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <circle cx="154" cy="140" r="18" fill="url(#gFrame_${uid})"/>
    <circle cx="154" cy="140" r="7" fill="#cbd5e1"/>
    <!-- Connecting twin link bar -->
    <rect x="142" y="140" width="24" height="36" fill="url(#gFrame_${uid})"/>
    <!-- Lower elbow drum -->
    <circle cx="154" cy="180" r="18" fill="url(#gFrame_${uid})"/>
    <circle cx="154" cy="180" r="7" fill="#cbd5e1"/>
    <!-- Bicep side collar snapping from right -->
    <path d="M 226 122 L 260 122 L 260 162 L 226 162 Z" fill="url(#gFrame_${uid})"/>
    <circle cx="243" cy="142" r="9" fill="#94a3b8"/>
  </g>
  ${axisArrow(222, 142, 178, 142, uid, 1)}
  ${calloutPill(78, 94, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(78, 142, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(250, 186, p2.runner, p2.part, p2.qty, rm)}
  <!-- 180-deg articulation arc -->
  <path d="M 122 184 A 34 34 0 0 1 122 132" fill="none" stroke="#0284c7" stroke-width="1.3" stroke-dasharray="3 2" marker-end="url(#arrSky_${uid})"/>

  <!-- RIGHT: Forearm skeleton + emerald sensor + wrist socket -->
  ${isoBox(468, 76, 48, 96, 16, 10, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}
  <!-- Emerald forearm sensor G5(1) -->
  <rect x="556" y="108" width="26" height="14" rx="2" fill="url(#gEmerald_${uid})" stroke="#0f172a" stroke-width="1.3"/>
  ${axisArrow(552, 115, 526, 115, uid, 2)}
  ${calloutPill(598, 115, p3.runner, p3.part, p3.qty, rm)}
  <!-- Wrist ball socket plugging from bottom -->
  ${isoCyl(492, 198, 14, 5, 16, `url(#gFrame_${uid})`, '#cbd5e1')}
  <circle cx="492" cy="194" r="9" fill="#475569" stroke="#0f172a" stroke-width="1.4"/>
  ${axisArrow(492, 186, 492, 174, uid, 3)}`;
}

function drawArmGauntlet(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'A5', '14');
  const p1 = partAt(parts, 1, 'A8', '17');
  const p2 = partAt(parts, 2, 'C5', '20');
  const p3 = partAt(parts, 3, 'A1', '19');
  return `
  ${drawPanelDivider(356)}
  ${panelBadge(16, 40, 'A. Giáp cẳng tay đa lớp (×2)')}
  ${panelBadge(368, 40, 'B. Bao kiếm Beam Saber (Tay Trái)')}

  <!-- LEFT: Forearm core sandwiched by outer white/grey gauntlet plates -->
  ${isoBox(152, 82, 52, 106, 14, 9, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}
  <!-- Left gauntlet cheek plate -->
  <polygon points="62,88 100,82 104,186 72,190 58,150" fill="url(#gWhite_${uid})" stroke="#0f172a" stroke-width="1.45"/>
  <rect x="72" y="114" width="18" height="36" fill="url(#gGold_${uid})" stroke="#0f172a" stroke-width="1"/>
  ${axisArrow(108, 136, 148, 136, uid, 1)}
  <!-- Right gauntlet cheek plate -->
  <polygon points="294,88 256,82 252,186 284,190 298,150" fill="url(#gWhite_${uid})" stroke="#0f172a" stroke-width="1.45"/>
  <line x1="264" y1="108" x2="286" y2="112" stroke="#64748b" stroke-width="1.1"/>
  ${axisArrow(248, 136, 218, 136, uid, 2)}
  ${calloutPill(82, 208, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(274, 208, p1.runner, p1.part, p1.qty, rm)}

  <!-- RIGHT: Left forearm hidden Beam Saber rack -->
  <!-- Forearm gauntlet profile -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <polygon points="416,96 518,86 528,176 426,184" fill="url(#gWhite_${uid})"/>
    <!-- Recessed saber bay cavity -->
    <rect x="444" y="106" width="54" height="58" rx="3" fill="#334155"/>
    <!-- Beam Saber hilt C5(20) sliding into forearm rack -->
    <rect x="574" y="118" width="66" height="14" rx="4" fill="url(#gFrame_${uid})"/>
    <rect x="574" y="118" width="14" height="14" rx="2" fill="url(#gGold_${uid})"/>
    <line x1="600" y1="118" x2="600" y2="132" stroke="#0f172a" stroke-width="1.1"/>
    <line x1="614" y1="118" x2="614" y2="132" stroke="#0f172a" stroke-width="1.1"/>
    <!-- Navy hatch lid -->
    <polygon points="444,64 510,58 514,76 448,82" fill="url(#gNavy_${uid})"/>
  </g>
  ${axisArrow(570, 125, 504, 125, uid, 3)}
  ${axisArrow(478, 84, 478, 102, uid, 4)}
  ${calloutPill(604, 152, p2.runner, p2.part, p2.qty, rm)}
  ${calloutPill(562, 70, p3.runner, p3.part, p3.qty, rm)}`;
}

function drawArmHands(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'G4', '13');
  const p1 = partAt(parts, 1, 'B2', '5');
  const p2 = partAt(parts, 2, 'A9', '15');
  return `
  ${drawPanelDivider(340)}
  ${panelBadge(16, 40, 'A. Ráp bàn tay 5 ngón (Manipulator)')}
  ${panelBadge(352, 40, 'B. 4 cặp bàn tay L/R đi kèm')}

  <!-- LEFT: Exploded Hand: wrist ball G4(13) -> palm+fingers A9 -> knuckle armor B2(5) -->
  <!-- Wrist ball joint -->
  <g stroke="#0f172a" stroke-width="1.45">
    <circle cx="84" cy="142" r="12" fill="url(#gFrame_${uid})"/>
    <rect x="94" y="136" width="18" height="12" rx="2" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(116, 142, 160, 142, uid, 1)}
  ${calloutPill(86, 182, p0.runner, p0.part, p0.qty, rm)}

  <!-- Sculpted 5-finger mecha hand palm -->
  <g transform="translate(216, 142)" stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <polygon points="-44,-22 14,-24 22,22 -44,20" fill="url(#gFrame_${uid})"/>
    <!-- 4 articulated fingers -->
    <rect x="14" y="-22" width="38" height="9" rx="3" fill="#475569"/>
    <rect x="16" y="-11" width="44" height="9" rx="3" fill="#475569"/>
    <rect x="16" y="0" width="40" height="9" rx="3" fill="#475569"/>
    <rect x="14" y="11" width="32" height="9" rx="3" fill="#475569"/>
    <!-- Thumb -->
    <polygon points="-24,20 8,24 14,38 -14,34" fill="#475569"/>
  </g>
  ${calloutPill(224, 206, p2.runner, p2.part, p2.qty, rm)}

  <!-- White knuckle armor plate dropping down (②) -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <polygon points="172,72 232,68 240,86 176,90" fill="url(#gWhite_${uid})"/>
    <line x1="184" y1="78" x2="226" y2="75" stroke="#64748b" stroke-width="1"/>
  </g>
  ${axisArrow(206, 92, 206, 118, uid, 2)}
  ${calloutPill(286, 80, p1.runner, p1.part, p1.qty, rm)}

  <!-- RIGHT: 4 Hand Pose Icons (Fist / Rifle / Saber / Open) -->
  ${[
    { x: 378, y: 74, title: 'Nắm đấm (L/R)', tag: 'A9⑮⑯' },
    { x: 526, y: 74, title: 'Cầm Súng (L/R)', tag: 'A9①②' },
    { x: 378, y: 152, title: 'Cầm Kiếm (L/R)', tag: 'A9⑤⑥' },
    { x: 526, y: 152, title: 'Xòe bàn tay (L/R)', tag: 'A9③④' },
  ].map((h) => `<g>
    <rect x="${h.x}" y="${h.y}" width="132" height="64" rx="5" fill="#ffffff" stroke="#94a3b8" stroke-width="1.1"/>
    <rect x="${h.x + 12}" y="${h.y + 14}" width="26" height="22" rx="4" fill="url(#gFrame_${uid})" stroke="#0f172a" stroke-width="1.2"/>
    <rect x="${h.x + 14}" y="${h.y + 12}" width="22" height="8" rx="2" fill="url(#gWhite_${uid})" stroke="#0f172a" stroke-width="1"/>
    <text x="${h.x + 48}" y="${h.y + 24}" font-family="system-ui,sans-serif" font-size="9.5" font-weight="800" fill="#0f172a">${h.title}</text>
    <text x="${h.x + 48}" y="${h.y + 42}" font-family="ui-monospace,monospace" font-size="9" font-weight="800" fill="#0284c7">${h.tag}</text>
  </g>`).join('')}`;
}

function drawShoulderPauldron(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'A6', '11');
  const p1 = partAt(parts, 1, 'G2', '7');
  const p2 = partAt(parts, 2, 'A5', '7');
  return `
  ${drawPanelDivider(356)}
  ${panelBadge(16, 40, 'A. Vỏ giáp vai đa lớp & Vernier (×2)')}
  ${panelBadge(368, 40, 'B. Cụm vai hoàn chỉnh')}

  <!-- LEFT: Sweeping Nu Gundam Pauldron + Recessed Thrusters + Inner Core -->
  <!-- Inner shoulder frame -->
  ${isoBox(152, 114, 72, 64, 16, 10, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}
  <!-- Top sweeping white pauldron hood dropping down (①) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="104,76 244,64 266,92 126,102" fill="url(#gWhite_${uid})"/>
    <polygon points="104,76 126,102 120,118 96,94" fill="#cbd5e1"/>
  </g>
  ${axisArrow(186, 98, 186, 112, uid, 1)}
  ${calloutPill(86, 76, p2.runner, p2.part, p2.qty, rm)}

  <!-- Outer side thruster verniers plugging from right (②) -->
  <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <polygon points="274,118 308,110 318,136 282,142" fill="url(#gGold_${uid})"/>
    <polygon points="282,152 316,146 322,170 288,176" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(270, 140, 238, 140, uid, 2)}
  ${calloutPill(300, 198, p1.runner, p1.part, p1.qty, rm)}

  <!-- Lower flap guard -->
  <polygon points="62,134 106,126 112,174 68,184" fill="url(#gWhite_${uid})" stroke="#0f172a" stroke-width="1.45"/>
  ${axisArrow(114, 152, 148, 152, uid, 3)}
  ${calloutPill(84, 206, p0.runner, p0.part, p0.qty, rm)}

  <!-- RIGHT: Completed Asymmetric Nu Gundam Shoulder Pauldron -->
  <g transform="translate(520, 144)" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round">
    <polygon points="-84,-52 72,-64 106,-14 96,44 26,56 -72,40 -96,-6" fill="url(#gWhite_${uid})"/>
    <polygon points="-76,-42 64,-52 84,-18 -64,-8" fill="#e2e8f0"/>
    <!-- Recessed side thrusters -->
    <polygon points="44,-14 88,-20 82,22 40,26" fill="#334155"/>
    <rect x="52" y="-10" width="26" height="12" rx="1" fill="url(#gGold_${uid})"/>
    <rect x="50" y="6" width="26" height="12" rx="1" fill="url(#gGold_${uid})"/>
    <!-- Chamfer detail panel lines -->
    <polyline points="-54,6 18,0 24,44" fill="none" stroke="#64748b" stroke-width="1.2"/>
  </g>`;
}

function drawUpperCombine(uid, parts, rm) {
  // 3-16 Iconic Upper Body Combine (matching p12_sec4_waist_a.png!)
  return `
  ${panelBadge(16, 40, 'Hợp Thể Thân Trên: Đầu + Ngực + 2 Vai + 2 Tay')}

  <!-- Center Torso -->
  <g transform="translate(340, 154)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="-58,-34 58,-34 66,8 48,46 -48,46 -66,8" fill="url(#gNavy_${uid})"/>
    <polygon points="-24,-46 24,-46 30,-32 -30,-32" fill="url(#gWhite_${uid})"/>
    <polygon points="-16,-24 16,-24 18,34 0,44 -18,34" fill="url(#gWhite_${uid})"/>
    <rect x="-10" y="24" width="20" height="12" fill="url(#gRed_${uid})"/>
    <rect x="-48" y="-12" width="24" height="22" fill="url(#gGold_${uid})"/>
    <rect x="24" y="-12" width="24" height="22" fill="url(#gGold_${uid})"/>
    <!-- Shoulder pegs sticking out L/R -->
    <rect x="-80" y="-18" width="22" height="14" rx="2" fill="url(#gFrame_${uid})"/>
    <rect x="58" y="-18" width="22" height="14" rx="2" fill="url(#gFrame_${uid})"/>
  </g>

  <!-- HEAD dropping straight down onto neck (①) -->
  <g transform="translate(340, 74)" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <polygon points="-16,-14 16,-14 20,6 10,16 -10,16 -20,6" fill="url(#gWhite_${uid})"/>
    <polygon points="-4,-2 -34,-26 -28,-28 0,-8 28,-28 34,-26 4,-2" fill="url(#gGold_${uid})"/>
    <rect x="-11" y="1" width="22" height="5" fill="url(#gEmerald_${uid})"/>
  </g>
  ${axisArrow(340, 92, 340, 110, uid, 1)}

  <!-- LEFT ARM + SHOULDER sliding horizontally from left (②) -->
  <g transform="translate(154, 152)" stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <!-- Shoulder pauldron -->
    <polygon points="-38,-48 28,-54 44,-22 24,2 -32,-6" fill="url(#gWhite_${uid})"/>
    <rect x="-26" y="-26" width="16" height="12" fill="url(#gGold_${uid})"/>
    <!-- Bicep + Forearm + Hand -->
    <rect x="-14" y="0" width="28" height="26" rx="2" fill="url(#gWhite_${uid})"/>
    <rect x="-18" y="28" width="36" height="42" rx="3" fill="url(#gWhite_${uid})"/>
    <rect x="-12" y="70" width="24" height="14" rx="3" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(200, 144, 258, 144, uid, 2)}
  <text x="154" y="88" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.5" font-weight="900" fill="#0284c7">TAY TRÁI (L)</text>

  <!-- RIGHT ARM + SHOULDER sliding horizontally from right (③) -->
  <g transform="translate(526, 152)" stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <polygon points="38,-48 -28,-54 -44,-22 -24,2 32,-6" fill="url(#gWhite_${uid})"/>
    <rect x="10" y="-26" width="16" height="12" fill="url(#gGold_${uid})"/>
    <rect x="-14" y="0" width="28" height="26" rx="2" fill="url(#gWhite_${uid})"/>
    <rect x="-18" y="28" width="36" height="42" rx="3" fill="url(#gWhite_${uid})"/>
    <rect x="-12" y="70" width="24" height="14" rx="3" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(480, 144, 422, 144, uid, 3)}
  <text x="526" y="88" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.5" font-weight="900" fill="#dc2626">TAY PHẢI (R)</text>`;
}

function drawWaistFrame(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'A4', '1');
  const p1 = partAt(parts, 1, 'G3', '6');
  const p2 = partAt(parts, 2, 'G4', '12');
  const p3 = partAt(parts, 3, 'A1', '10');
  return `
  ${drawPanelDivider(344)}
  ${panelBadge(16, 40, 'A. Trục xoay đùi trượt L/R')}
  ${panelBadge(356, 40, 'B. Khung chậu & Biểu tượng chữ V')}

  <!-- LEFT: Hip swing axle T-block + twin ball-pegs -->
  ${isoBox(132, 102, 76, 56, 16, 10, '#64748b', '#1e293b', `url(#gNavy_${uid})`)}
  <!-- Top waist ball post -->
  ${isoCyl(170, 72, 14, 5, 24, `url(#gFrame_${uid})`, '#cbd5e1')}
  <!-- Left & Right swing hip axles -->
  <g stroke="#0f172a" stroke-width="1.45">
    <rect x="52" y="138" width="44" height="14" rx="4" fill="url(#gFrame_${uid})"/>
    <circle cx="52" cy="145" r="10" fill="url(#gFrame_${uid})"/>
    <rect x="244" y="138" width="44" height="14" rx="4" fill="url(#gFrame_${uid})"/>
    <circle cx="288" cy="145" r="10" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(100, 145, 130, 145, uid, 1)}
  ${axisArrow(240, 145, 224, 145, uid, 2)}
  ${calloutPill(74, 184, p2.runner, p2.part, p2.qty, rm)}
  ${calloutPill(172, 198, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(252, 78, p1.runner, p1.part, p1.qty, rm)}

  <!-- RIGHT: Pelvic front crotch block + iconic Gold Victory-V emblem -->
  <g transform="translate(520, 142)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="-58,-42 58,-42 66,4 36,54 -36,54 -66,4" fill="url(#gNavy_${uid})"/>
    <!-- Center white pelvic armor -->
    <polygon points="-24,-46 24,-46 28,46 0,58 -28,46" fill="url(#gWhite_${uid})"/>
    <polygon points="-18,-36 18,-36 20,26 0,36 -20,26" fill="url(#gNavy_${uid})"/>
    <!-- Gold Victory-V Emblem snapping onto front -->
    <polygon points="-16,-8 0,14 16,-8 10,-12 0,2 -10,-12" fill="url(#gGold_${uid})"/>
  </g>
  <!-- Emblem arrow -->
  ${axisArrow(406, 134, 496, 134, uid, 3)}
  ${calloutPill(414, 178, p3.runner, p3.part, p3.qty, rm)}`;
}

function drawWaistSkirts(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'A1', '11');
  const p1 = partAt(parts, 1, 'G1', '6');
  const p2 = partAt(parts, 2, 'A4', '4');
  return `
  ${drawPanelDivider(338)}
  ${panelBadge(16, 40, 'A. Váy trước/sau & Hốc đẩy vàng')}
  ${panelBadge(350, 40, 'B. Treo 6 mảng giáp váy quanh eo')}

  <!-- LEFT: Trapezoidal Front & Rear Skirt Panels + Yellow Thrusters -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <!-- Left front skirt -->
    <polygon points="48,92 128,84 140,174 56,184" fill="url(#gWhite_${uid})"/>
    <polygon points="62,144 122,140 124,164 66,168" fill="url(#gNavy_${uid})"/>
    <!-- Right rear skirt -->
    <polygon points="184,84 276,92 288,184 196,174" fill="url(#gWhite_${uid})"/>
    <polygon points="204,132 268,136 272,164 206,160" fill="url(#gNavy_${uid})"/>
    <!-- Yellow thruster inserts -->
    <rect x="74" y="149" width="38" height="10" rx="1" fill="url(#gGold_${uid})"/>
    <rect x="218" y="142" width="38" height="12" rx="1" fill="url(#gGold_${uid})"/>
  </g>
  ${axisArrow(92, 68, 92, 86, uid, 1)}
  ${axisArrow(232, 68, 232, 86, uid, 2)}
  ${calloutPill(94, 206, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(236, 206, p1.runner, p1.part, p1.qty, rm)}

  <!-- RIGHT: 4-10 Waist Skirt Hang Diagram -->
  <g transform="translate(514, 134)" stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <!-- Central pelvis -->
    <polygon points="-24,-40 24,-40 28,28 0,40 -28,28" fill="url(#gNavy_${uid})"/>
    <polygon points="-14,-10 0,8 14,-10 8,-14 0,-2 -8,-14" fill="url(#gGold_${uid})"/>
    <!-- Front L/R skirts hanging -->
    <polygon points="-76,-28 -30,-32 -28,36 -70,42" fill="url(#gWhite_${uid})"/>
    <polygon points="76,-28 30,-32 28,36 70,42" fill="url(#gWhite_${uid})"/>
    <!-- Side hip skirts clipping from outer L/R -->
    <polygon points="-134,-20 -96,-26 -92,38 -126,46" fill="url(#gWhite_${uid})"/>
    <polygon points="134,-20 96,-26 92,38 126,46" fill="url(#gWhite_${uid})"/>
    <rect x="-122" y="14" width="20" height="12" fill="url(#gGold_${uid})"/>
    <rect x="102" y="14" width="20" height="12" fill="url(#gGold_${uid})"/>
  </g>
  ${axisArrow(418, 134, 438, 134, uid, 3)}
  ${axisArrow(610, 134, 590, 134, uid, 3)}
  ${calloutPill(514, 204, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawLegKnee(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'B3', '12');
  const p1 = partAt(parts, 1, 'B3', '13');
  const p2 = partAt(parts, 2, 'G5', '7');
  return `
  ${drawPanelDivider(356)}
  ${panelBadge(16, 40, 'A. Khớp gối đôi & Xi-lanh trượt (×2)')}
  ${panelBadge(368, 40, 'B. Cơ cấu gập trượt liên động')}

  <!-- LEFT: Heavy double-joint knee drums + hydraulic piston -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <!-- Upper femur frame -->
    <polygon points="138,60 186,60 192,114 134,114" fill="url(#gFrame_${uid})"/>
    <!-- Upper knee drum -->
    <circle cx="164" cy="122" r="22" fill="url(#gFrame_${uid})"/>
    <circle cx="164" cy="122" r="9" fill="#e2e8f0"/>
    <!-- Lower knee drum -->
    <circle cx="164" cy="172" r="22" fill="url(#gFrame_${uid})"/>
    <circle cx="164" cy="172" r="9" fill="#e2e8f0"/>
    <!-- Twin link plates -->
    <rect x="150" y="122" width="28" height="50" fill="#64748b"/>
    <!-- Hydraulic silver/gold piston on rear -->
    <rect x="200" y="76" width="10" height="44" rx="2" fill="url(#gGold_${uid})"/>
    <rect x="197" y="114" width="16" height="48" rx="3" fill="#cbd5e1"/>
    <!-- Emerald knee psycho-frame sensor G5(7) -->
    <polygon points="82,126 116,120 120,148 86,154" fill="url(#gEmerald_${uid})"/>
  </g>
  ${axisArrow(122, 136, 144, 136, uid, 1)}
  ${calloutPill(86, 184, p2.runner, p2.part, p2.qty, rm)}
  ${calloutPill(266, 98, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(266, 166, p1.runner, p1.part, p1.qty, rm)}

  <!-- RIGHT: Articulated bent knee sliding linkage diagram -->
  <g transform="translate(510, 144)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <!-- Thigh angled -->
    <polygon points="-78,-58 -24,-74 8,-14 -44,8" fill="url(#gWhite_${uid})"/>
    <!-- Knee patella sliding forward -->
    <polygon points="-6,-42 30,-22 24,18 -14,2" fill="url(#gWhite_${uid})"/>
    <!-- Shin angled down-left -->
    <polygon points="-14,6 32,20 14,72 -42,58" fill="url(#gFrame_${uid})"/>
    <circle cx="-12" cy="-6" r="10" fill="#475569"/>
    <circle cx="-4" cy="20" r="10" fill="#475569"/>
  </g>
  ${axisArrow(548, 120, 586, 108, uid, 2)}
  <text x="588" y="96" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="800" fill="#0284c7">TRƯỢT ĐẦU GỐI</text>`;
}

function drawLegThigh(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'B2', '14');
  const p1 = partAt(parts, 1, 'B2', '11');
  const p2 = partAt(parts, 2, 'B4', '5');
  return `
  ${panelBadge(16, 40, 'Ốp Giáp Đùi V-Keel & Khung Trượt (×2)')}

  <!-- Center Femur Frame -->
  ${isoBox(298, 74, 72, 128, 18, 10, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}
  <circle cx="334" cy="184" r="16" fill="#475569" stroke="#0f172a" stroke-width="1.4"/>

  <!-- Front V-keel thigh plate sliding from left (①) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="118,78 202,68 214,188 142,202 108,140" fill="url(#gWhite_${uid})"/>
    <polyline points="154,74 176,136 158,198" fill="none" stroke="#475569" stroke-width="1.3"/>
    <polygon points="134,158 178,154 182,188 140,192" fill="url(#gNavy_${uid})"/>
  </g>
  ${axisArrow(218, 136, 294, 136, uid, 1)}
  ${calloutPill(154, 214, p0.runner, p0.part, p0.qty, rm)}

  <!-- Rear beveled thigh armor plate sliding from right (②) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="480,72 562,82 552,196 472,186" fill="url(#gWhite_${uid})"/>
    <polygon points="494,110 544,114 540,148 492,144" fill="#cbd5e1"/>
  </g>
  ${axisArrow(468, 136, 392, 136, uid, 2)}
  ${calloutPill(516, 214, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(334, 56, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawLegCalf(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'B1', '11');
  const p1 = partAt(parts, 1, 'B1', '10');
  const p2 = partAt(parts, 2, 'G2', '15');
  return `
  ${drawPanelDivider(356)}
  ${panelBadge(16, 40, 'A. Ống quyển loe Bell-Bottom (×2)')}
  ${panelBadge(368, 40, 'B. Nắp đẩy Vernier bắp chân')}

  <!-- LEFT: Flared Bezier Bell-Bottom Nu Gundam Calf Cowls -->
  <!-- Inner shin skeleton -->
  <polygon points="146,66 196,66 206,196 138,196" fill="url(#gFrame_${uid})" stroke="#0f172a" stroke-width="1.45"/>
  <!-- Left flared Bezier cowl -->
  <path d="M 52 78 C 58 118, 46 164, 34 198 L 96 192 C 102 154, 102 110, 96 72 Z" fill="url(#gWhite_${uid})" stroke="#0f172a" stroke-width="1.5"/>
  <path d="M 60 144 L 90 142 L 88 184 L 46 188 Z" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.1"/>
  ${axisArrow(102, 136, 142, 136, uid, 1)}
  <!-- Right flared Bezier cowl -->
  <path d="M 294 78 C 288 118, 300 164, 312 198 L 250 192 C 244 154, 244 110, 250 72 Z" fill="url(#gWhite_${uid})" stroke="#0f172a" stroke-width="1.5"/>
  ${axisArrow(244, 136, 206, 136, uid, 2)}
  ${calloutPill(70, 214, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(278, 214, p1.runner, p1.part, p1.qty, rm)}

  <!-- RIGHT: Rear calf hinged vernier booster flap -->
  <g transform="translate(506, 140)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <!-- Calf profile -->
    <path d="M -86 -72 L -16 -64 L -6 66 L -96 74 C -84 22, -78 -26, -86 -72 Z" fill="url(#gWhite_${uid})"/>
    <!-- Hinged rear thruster flap opening right -->
    <path d="M -8 -44 L 68 -14 L 54 54 L -4 34 Z" fill="url(#gWhite_${uid})"/>
    <!-- Twin vernier bells inside cavity -->
    <polygon points="8,-10 38,-22 44,4 12,10" fill="url(#gFrame_${uid})"/>
    <polygon points="10,16 40,8 46,34 14,36" fill="url(#gGold_${uid})"/>
  </g>
  ${axisArrow(594, 134, 562, 134, uid, 3)}
  ${calloutPill(612, 162, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawLegFoot(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'B1', '7');
  const p1 = partAt(parts, 1, 'B4', '3');
  const p2 = partAt(parts, 2, 'B2', '20');
  const p3 = partAt(parts, 3, 'G1', '24');
  return `
  ${drawPanelDivider(366)}
  ${panelBadge(16, 40, 'A. Bàn chân 3 mảnh & Đế Vernier (×2)')}
  ${panelBadge(378, 40, 'B. Bọc cổ chân & Khớp cầu')}

  <!-- LEFT: 3-piece Mecha Boot: Navy Toe + Heel + Sole Thruster + White Upper -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <!-- Sole base plate + heel spur -->
    <polygon points="48,186 248,186 266,162 216,158 104,160 66,164" fill="url(#gNavy_${uid})"/>
    <!-- Under-sole yellow vernier thruster -->
    <polygon points="118,186 154,186 150,196 122,196" fill="url(#gGold_${uid})"/>
    <polygon points="194,186 226,186 222,196 198,196" fill="url(#gGold_${uid})"/>
    <!-- Armored front toe block dropping down (①) -->
    <polygon points="56,116 146,104 162,134 62,144" fill="url(#gNavy_${uid})"/>
    <polygon points="74,116 134,108 142,126 78,132" fill="url(#gWhite_${uid})"/>
    <!-- Heel armor cap dropping down (②) -->
    <polygon points="196,102 266,106 274,136 198,138" fill="url(#gWhite_${uid})"/>
  </g>
  ${axisArrow(110, 142, 110, 160, uid, 1)}
  ${axisArrow(232, 138, 232, 158, uid, 2)}
  ${calloutPill(92, 82, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(242, 82, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(172, 214, p3.runner, p3.part, p3.qty, rm)}

  <!-- RIGHT: Ankle Ball Cuff B2(20) dropping onto completed boot -->
  <g transform="translate(524, 158)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="-98,30 88,30 102,4 58,-14 -46,-14 -88,4" fill="url(#gNavy_${uid})"/>
    <polygon points="-64,-10 32,-12 46,8 -56,10" fill="url(#gWhite_${uid})"/>
    <!-- Ball joint stem -->
    <circle cx="8" cy="-36" r="14" fill="url(#gFrame_${uid})"/>
    <rect x="0" y="-26" width="16" height="16" fill="url(#gFrame_${uid})"/>
  </g>
  <!-- White ankle armor guard dropping from top-left (③) -->
  <polygon points="446,66 516,62 526,90 438,94" fill="url(#gWhite_${uid})" stroke="#0f172a" stroke-width="1.5"/>
  ${axisArrow(486, 94, 514, 124, uid, 3)}
  ${calloutPill(590, 82, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawMSCombine(uid, parts, rm) {
  // 5-14 Iconic Full Standing MS Combine (matching p20_sec6_body.png!)
  return `
  ${panelBadge(16, 40, '5-14 Hợp Thể Toàn Thân Mobile Suit RX-93 ν Gundam')}

  <!-- LEFT: Leg + Foot Assembly inset -->
  <g transform="translate(154, 136)" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <!-- Thigh + Calf -->
    <polygon points="-18,-72 16,-72 20,-18 -20,-18" fill="url(#gWhite_${uid})"/>
    <polygon points="-24,-12 22,-12 32,42 -32,42" fill="url(#gWhite_${uid})"/>
    <polygon points="-14,-4 14,-4 16,24 -16,24" fill="#cbd5e1"/>
    <!-- Foot plugging UP (①) -->
    <polygon points="-34,76 28,76 22,58 -22,58" fill="url(#gNavy_${uid})"/>
  </g>
  ${axisArrow(154, 192, 154, 178, uid, 1)}
  <text x="154" y="224" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="800" fill="#475569">LẮP 2 BÀN CHÂN (L/R)</text>

  <!-- RIGHT: Full Standing MS Exploded Combine -->
  <!-- Upper Body (Head + Torso + Both Arms) descending from top (③) -->
  <g transform="translate(466, 86)" stroke="#0f172a" stroke-width="1.35" stroke-linejoin="round">
    <!-- Head + V-fin -->
    <polygon points="-10,-36 10,-36 12,-22 -12,-22" fill="url(#gWhite_${uid})"/>
    <polygon points="-2,-28 -22,-44 -18,-46 0,-32 18,-46 22,-44 2,-28" fill="url(#gGold_${uid})"/>
    <!-- Torso -->
    <polygon points="-28,-20 28,-20 24,18 -24,18" fill="url(#gNavy_${uid})"/>
    <rect x="-22" y="-8" width="12" height="10" fill="url(#gGold_${uid})"/>
    <rect x="10" y="-8" width="12" height="10" fill="url(#gGold_${uid})"/>
    <!-- L & R Shoulders + Arms -->
    <polygon points="-58,-24 -30,-22 -30,-2 -54,0" fill="url(#gWhite_${uid})"/>
    <rect x="-54" y="0" width="18" height="34" rx="2" fill="url(#gWhite_${uid})"/>
    <polygon points="58,-24 30,-22 30,-2 54,0" fill="url(#gWhite_${uid})"/>
    <rect x="36" y="0" width="18" height="34" rx="2" fill="url(#gWhite_${uid})"/>
  </g>
  ${axisArrow(466, 110, 466, 134, uid, 3)}

  <!-- Lower Body (Waist + Twin Standing Legs) -->
  <g transform="translate(466, 174)" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <!-- Waist & Skirts -->
    <polygon points="-36,-34 36,-34 42,-8 -42,-8" fill="url(#gWhite_${uid})"/>
    <polygon points="-10,-34 10,-34 12,-4 0,4 -12,-4" fill="url(#gNavy_${uid})"/>
    <!-- Left Leg -->
    <polygon points="-40,-6 -8,-6 -14,44 -54,44" fill="url(#gWhite_${uid})"/>
    <polygon points="-62,44 -16,44 -18,54 -68,54" fill="url(#gNavy_${uid})"/>
    <!-- Right Leg -->
    <polygon points="40,-6 8,-6 14,44 54,44" fill="url(#gWhite_${uid})"/>
    <polygon points="62,44 16,44 18,54 68,54" fill="url(#gNavy_${uid})"/>
  </g>
  <!-- Horizontal arrow from left completed leg to waist hip -->
  ${axisArrow(216, 152, 418, 152, uid, 2)}
  <g>
    <rect x="556" y="114" width="108" height="38" rx="5" fill="#ecfdf5" stroke="#059669" stroke-width="1.2"/>
    <text x="610" y="130" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9" font-weight="900" fill="#059669">✓ HOÀN THÀNH</text>
    <text x="610" y="144" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.4" font-weight="800" fill="#065f46">KHUNG CƠ BẢN MS</text>
  </g>`;
}

function drawBackpackCore(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'A7', '10');
  const p1 = partAt(parts, 2, 'G1', '3');
  const p2 = partAt(parts, 4, 'C4', '25');
  return `
  ${panelBadge(16, 40, 'Khung Chính Backpack & 2 Buồng Đẩy L/R')}

  <!-- Center Twin-Pod Angled Backpack Chassis -->
  <g transform="translate(340, 142)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <!-- Central spine housing -->
    <polygon points="-36,-54 36,-54 44,44 -44,44" fill="url(#gNavy_${uid})"/>
    <rect x="-22" y="-34" width="44" height="28" rx="2" fill="url(#gFrame_${uid})"/>
    <!-- Left angled thruster pod -->
    <polygon points="-98,-44 -38,-50 -42,50 -108,42" fill="url(#gNavy_${uid})"/>
    <polygon points="-86,-22 -48,-26 -50,18 -88,16" fill="#334155"/>
    <!-- Right angled thruster pod -->
    <polygon points="98,-44 38,-50 42,50 108,42" fill="url(#gNavy_${uid})"/>
    <polygon points="86,-22 48,-26 50,18 88,16" fill="#334155"/>
    <!-- Yellow accent vents -->
    <rect x="-82" y="-40" width="26" height="8" fill="url(#gGold_${uid})"/>
    <rect x="56" y="-40" width="26" height="8" fill="url(#gGold_${uid})"/>
  </g>
  <!-- Left & Right outer pod shells snapping in -->
  <polygon points="104,98 158,92 152,186 96,178" fill="url(#gNavy_${uid})" stroke="#0f172a" stroke-width="1.5"/>
  ${axisArrow(164, 140, 226, 140, uid, 1)}
  <polygon points="576,98 522,92 528,186 584,178" fill="url(#gNavy_${uid})" stroke="#0f172a" stroke-width="1.5"/>
  ${axisArrow(516, 140, 454, 140, uid, 2)}
  ${calloutPill(128, 206, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(340, 210, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(554, 206, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawBackpackVerniers(uid, parts, rm) {
  const p0 = partAt(parts, 4, 'G2', '6');
  const p1 = partAt(parts, 5, 'E4', '1');
  const p2 = partAt(parts, 7, 'A5', '4');
  return `
  ${drawPanelDivider(356)}
  ${panelBadge(16, 40, 'A. Ráp 4× Ống Phản Lực Vernier (×4)')}
  ${panelBadge(368, 40, 'B. Gắn 4 ống đẩy vào đáy Backpack')}

  <!-- LEFT: Exploded Parabolic Rocket Vernier Bell (Top-Down stack) -->
  <!-- Ball peg G2(6) -->
  <g stroke="#0f172a" stroke-width="1.45">
    <circle cx="176" cy="74" r="10" fill="url(#gFrame_${uid})"/>
    <rect x="170" y="82" width="12" height="10" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(176, 94, 176, 114, uid, 1)}
  ${calloutPill(92, 78, p0.runner, p0.part, p0.qty, rm)}

  <!-- Inner gold/copper rocket cone E4(1) -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <path d="M 152 120 L 200 120 L 210 144 Q 176 154 142 144 Z" fill="url(#gGold_${uid})"/>
    <ellipse cx="176" cy="120" rx="24" ry="6" fill="#fde047"/>
  </g>
  ${axisArrow(176, 150, 176, 170, uid, 2)}
  ${calloutPill(268, 132, p1.runner, p1.part, p1.qty, rm)}

  <!-- Outer metallic flared bell A5(4) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <path d="M 142 174 L 210 174 L 228 210 Q 176 224 124 210 Z" fill="url(#gFrame_${uid})"/>
    <ellipse cx="176" cy="174" rx="34" ry="8" fill="#cbd5e1"/>
    <line x1="158" y1="180" x2="148" y2="212" stroke="#0f172a" stroke-width="1"/>
    <line x1="176" y1="182" x2="176" y2="216" stroke="#0f172a" stroke-width="1"/>
    <line x1="194" y1="180" x2="204" y2="212" stroke="#0f172a" stroke-width="1"/>
  </g>
  ${calloutPill(84, 198, p2.runner, p2.part, p2.qty, rm)}

  <!-- RIGHT: Backpack base receiving all 4 parabolic verniers -->
  <g transform="translate(518, 110)" stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <polygon points="-108,-40 108,-40 118,22 -118,22" fill="url(#gNavy_${uid})"/>
    <rect x="-32" y="-26" width="64" height="38" fill="#334155"/>
    <!-- 4 Vernier sockets + bells plugging UP -->
    ${[-78, -28, 28, 78].map((vx) => `<g>
      <path d="M ${vx - 16} 56 L ${vx + 16} 56 L ${vx + 22} 84 Q ${vx} 92 ${vx - 22} 84 Z" fill="url(#gFrame_${uid})"/>
      <ellipse cx="${vx}" cy="56" rx="16" ry="4.5" fill="url(#gGold_${uid})"/>
    </g>`).join('')}
  </g>
  ${axisArrow(440, 162, 440, 134, uid, 3)}
  ${axisArrow(490, 162, 490, 134, uid, 3)}
  ${axisArrow(546, 162, 546, 134, uid, 3)}
  ${axisArrow(596, 162, 596, 134, uid, 3)}`;
}

function drawBackpackHangers(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'C4', '12');
  const p1 = partAt(parts, 2, 'G1', '31');
  const p2 = partAt(parts, 8, 'C5', '19');
  return `
  ${panelBadge(16, 40, 'Ngàm Treo Double Fin Funnel Kép & Thanh Năng Lượng')}

  <!-- Center Backpack -->
  <g transform="translate(340, 146)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="-76,-42 76,-42 84,38 -84,38" fill="url(#gNavy_${uid})"/>
    <rect x="-24" y="-28" width="48" height="48" fill="#334155"/>
  </g>

  <!-- Left Double Fin Funnel Hanger Pylon (symmetrical L) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="104,76 176,66 196,136 164,158 98,118" fill="url(#gNavy_${uid})"/>
    <rect x="118" y="84" width="46" height="14" rx="2" fill="url(#gGold_${uid})"/>
    <!-- Pivoting hinge knuckle -->
    <circle cx="182" cy="136" r="10" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(196, 136, 258, 136, uid, 1)}
  ${calloutPill(134, 188, p0.runner, p0.part, p0.qty, rm)}

  <!-- Right Double Fin Funnel Hanger Pylon (symmetrical R) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="576,76 504,66 484,136 516,158 582,118" fill="url(#gNavy_${uid})"/>
    <rect x="516" y="84" width="46" height="14" rx="2" fill="url(#gGold_${uid})"/>
    <circle cx="498" cy="136" r="10" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(484, 136, 422, 136, uid, 2)}
  ${calloutPill(546, 188, p1.runner, p1.part, p1.qty, rm)}

  <!-- Top Beam Saber / Bazooka U-Clamp sliding down (③) -->
  <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
    <path d="M 318 64 L 362 64 L 362 84 L 350 84 L 350 74 L 330 74 L 330 84 L 318 84 Z" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(340, 86, 340, 102, uid, 3)}
  ${calloutPill(416, 72, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawBazooka(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'D2', '15');
  const p1 = partAt(parts, 5, 'D1', '16');
  const p2 = partAt(parts, 9, 'G1', '22');
  return `
  ${panelBadge(16, 40, 'New Hyper Bazooka — Nòng Kéo Dài & Loa Thoát Khí')}

  <!-- Main horizontal ribbed bazooka launcher receiver -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <!-- Flared rear exhaust venturi nozzle plugging from left (①) -->
    <polygon points="34,114 82,126 82,158 34,170" fill="url(#gFrame_${uid})"/>
    <line x1="48" y1="118" x2="48" y2="166" stroke="#334155" stroke-width="1.2"/>
    <line x1="64" y1="122" x2="64" y2="162" stroke="#334155" stroke-width="1.2"/>

    <!-- Center ribbed cylindrical receiver -->
    <rect x="134" y="114" width="234" height="54" rx="4" fill="url(#gFrame_${uid})"/>
    <rect x="156" y="106" width="118" height="14" rx="2" fill="url(#gWhite_${uid})"/>
    <!-- Cooling ribs -->
    ${[156, 174, 192, 210, 228, 246, 264, 282, 300, 318, 336].map((rx) => `<line x1="${rx}" y1="116" x2="${rx}" y2="166" stroke="#334155" stroke-width="1.2"/>`).join('')}
    <!-- Gold sight & collar accent -->
    <rect x="284" y="100" width="24" height="14" rx="2" fill="url(#gGold_${uid})"/>

    <!-- Folding grip & rear ammo magazine underneath -->
    <polygon points="168,168 232,168 224,202 174,202" fill="url(#gNavy_${uid})"/>
    <polygon points="274,168 296,168 286,208 266,208" fill="#475569"/>

    <!-- Telescoping White Front Barrel Shroud sliding from right (②) -->
    <rect x="434" y="118" width="186" height="44" rx="3" fill="url(#gWhite_${uid})"/>
    <rect x="604" y="112" width="24" height="56" rx="2" fill="url(#gFrame_${uid})"/>
    <rect x="454" y="128" width="110" height="8" fill="#cbd5e1"/>
  </g>
  ${axisArrow(86, 142, 130, 142, uid, 1)}
  ${axisArrow(430, 140, 372, 140, uid, 2)}
  ${calloutPill(64, 196, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(250, 80, p2.runner, p2.part, p2.qty, rm)}
  ${calloutPill(526, 192, p1.runner, p1.part, p1.qty, rm)}`;
}

function drawRifle(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'C1', '2');
  const p1 = partAt(parts, 2, 'C5', '13');
  const p2 = partAt(parts, 5, 'G1', '1');
  return `
  ${panelBadge(16, 40, 'Nu Gundam Beam Rifle — Nòng Kép & Ống Phóng Lựu')}

  <!-- Main Beam Rifle Receiver -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <!-- Rear stock & scope -->
    <polygon points="88,122 204,114 216,158 142,162 96,148" fill="url(#gFrame_${uid})"/>
    <polygon points="212,92 316,92 326,112 204,112" fill="url(#gWhite_${uid})"/>
    <rect x="306" y="96" width="14" height="10" fill="url(#gEmerald_${uid})"/>
    <!-- Main white angular upper shroud -->
    <polygon points="196,112 456,112 468,142 206,150" fill="url(#gWhite_${uid})"/>
    <!-- Dark barrel frame & grip -->
    <rect x="242" y="142" width="218" height="22" fill="url(#gFrame_${uid})"/>
    <polygon points="216,154 240,154 228,198 206,198" fill="url(#gNavy_${uid})"/>
    <!-- Underslung Grenade Launcher / E-Pac plugging UP (①) -->
    <rect x="322" y="188" width="114" height="20" rx="3" fill="url(#gNavy_${uid})"/>
    <rect x="344" y="192" width="46" height="8" fill="url(#gGold_${uid})"/>
    <!-- Twin-rail Beam Muzzle Tip plugging from right (②) -->
    <polygon points="528,116 616,120 622,138 528,140" fill="url(#gNavy_${uid})"/>
    <rect x="546" y="140" width="58" height="14" fill="url(#gGold_${uid})"/>
  </g>
  ${axisArrow(378, 184, 378, 166, uid, 1)}
  ${axisArrow(524, 132, 470, 132, uid, 2)}
  ${calloutPill(138, 192, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(378, 220, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(576, 184, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawSaber(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'C5', '20');
  const p1 = partAt(parts, 1, 'G6', '1');
  return `
  ${panelBadge(16, 40, 'Mục 9: Beam Saber — Chuôi Kiếm & Lưỡi Plasma Cong')}

  <!-- Grooved Cylindrical Beam Saber Hilt -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <rect x="74" y="128" width="156" height="26" rx="5" fill="url(#gWhite_${uid})"/>
    <rect x="74" y="128" width="24" height="26" rx="4" fill="url(#gNavy_${uid})"/>
    <rect x="198" y="124" width="32" height="34" rx="3" fill="url(#gGold_${uid})"/>
    <!-- Grip grooves -->
    ${[112, 126, 140, 154, 168, 182].map((gx) => `<line x1="${gx}" y1="128" x2="${gx}" y2="154" stroke="#475569" stroke-width="1.3"/>`).join('')}
  </g>
  ${calloutPill(152, 186, p0.runner, p0.part, p0.qty, rm)}

  <!-- Arrow inserting plasma blade into emitter -->
  ${axisArrow(322, 141, 236, 141, uid, 1)}

  <!-- Glowing Curved Tapered Plasma Beam Blade G6(1) -->
  <g stroke="#065f46" stroke-width="1.4" stroke-linejoin="round">
    <path d="M 328 134 C 414 114, 524 106, 636 128 C 530 144, 418 148, 328 148 Z" fill="url(#gEmerald_${uid})"/>
    <path d="M 336 139 C 420 125, 514 120, 610 130" fill="none" stroke="#ecfdf5" stroke-width="2.5" stroke-linecap="round"/>
  </g>
  ${calloutPill(482, 178, p1.runner, p1.part, p1.qty, rm)}`;
}

function drawShield(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'C4', '13');
  const p1 = partAt(parts, 2, 'C2', '1');
  const p2 = partAt(parts, 4, 'G1', '30');
  return `
  ${drawPanelDivider(356)}
  ${panelBadge(16, 40, 'A. Mặt Khiên 8 Cạnh Phân Mảng')}
  ${panelBadge(368, 40, 'B. Mặt Sau: 4 Tên Lửa & Pháo Beam')}

  <!-- LEFT: Iconic 8-sided tapered Nu Gundam Shield (front layered view) -->
  <g transform="translate(184, 138)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <!-- Midnight Navy backing -->
    <polygon points="-58,-84 58,-84 82,-34 62,56 0,88 -62,56 -82,-34" fill="url(#gNavy_${uid})"/>
    <!-- Crisp White outer tapered armor plates -->
    <polygon points="-48,-76 48,-76 68,-32 48,46 0,74 -48,46 -68,-32" fill="url(#gWhite_${uid})"/>
    <!-- Center raised navy & gold crest strip -->
    <polygon points="-24,-66 24,-66 32,-12 0,48 -32,-12" fill="url(#gNavy_${uid})"/>
    <polygon points="-14,-44 14,-44 18,-10 0,24 -18,-10" fill="url(#gWhite_${uid})"/>
    <polygon points="-8,-26 8,-26 0,-8" fill="url(#gRed_${uid})"/>
  </g>
  ${axisArrow(64, 138, 102, 138, uid, 1)}
  ${calloutPill(62, 184, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(298, 184, p0.runner, p0.part, p0.qty, rm)}

  <!-- RIGHT: Rear Shield Face with Beam Cannon + 4 Warhead Missiles -->
  <g transform="translate(494, 138)" stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <polygon points="-52,-82 52,-82 72,-32 54,54 0,84 -54,54 -72,-32" fill="url(#gFrame_${uid})"/>
    <!-- Forearm mount bracket -->
    <rect x="-22" y="-14" width="44" height="32" rx="3" fill="url(#gNavy_${uid})"/>
    <!-- Beam Cannon barrel tip sticking out top -->
    <rect x="-8" y="-92" width="16" height="22" rx="2" fill="url(#gNavy_${uid})"/>
    <!-- 4 Warhead Missiles docking -->
    ${[-28, -10, 10, 28].map((mx) => `<g>
      <rect x="${mx - 5}" y="22" width="10" height="28" rx="3" fill="url(#gWhite_${uid})"/>
      <polygon points="${mx - 5},22 ${mx},11 ${mx + 5},22" fill="url(#gRed_${uid})"/>
    </g>`).join('')}
  </g>
  ${axisArrow(606, 166, 542, 166, uid, 2)}
  ${calloutPill(616, 194, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawFunnelDock(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'E3', '4');
  const p1 = partAt(parts, 1, 'C6', '3');
  const p2 = partAt(parts, 7, 'F2', '1');
  return `
  ${panelBadge(16, 40, 'Trạm Sạc & Đế Gá 12 Thanh Fin Funnel (6+6)')}

  <!-- Base Display Stand Plate F2(1) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="104,206 576,206 544,174 136,174" fill="url(#gNavy_${uid})"/>
    <rect x="292" y="138" width="96" height="40" rx="2" fill="url(#gFrame_${uid})"/>
    <!-- Twin horizontal charging rails B1(5/13) -->
    <rect x="82" y="122" width="224" height="22" rx="3" fill="url(#gWhite_${uid})"/>
    <rect x="374" y="122" width="224" height="22" rx="3" fill="url(#gWhite_${uid})"/>
    <!-- 12 Cradle Teeth (6 left + 6 right) snapping down -->
    ${[96, 132, 168, 204, 240, 276, 388, 424, 460, 496, 532, 568].map((cx) => `<rect x="${cx}" y="94" width="20" height="20" rx="2" fill="url(#gFrame_${uid})"/>`).join('')}
  </g>
  ${axisArrow(196, 88, 196, 118, uid, 1)}
  ${axisArrow(484, 88, 484, 118, uid, 2)}
  ${axisArrow(340, 148, 340, 174, uid, 3)}
  ${calloutPill(104, 72, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(340, 72, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(576, 214, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawFunnelBlade(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'E1', '1');
  const p1 = partAt(parts, 1, 'E4', '5');
  const p2 = partAt(parts, 2, 'E2', '1');
  const p3 = partAt(parts, 3, 'E3', '1');
  return `
  ${panelBadge(16, 40, 'Dây Chuyền Hàng Loạt: 24 Lá Cánh Fin Funnel (×24)')}
  <rect x="596" y="40" width="66" height="22" rx="4" fill="#dc2626"/>
  <text x="629" y="54.5" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="900" fill="#ffffff">× 24 LÁ</text>

  <!-- Layered horizontal Fin Funnel Wing Blade Explosion -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <!-- Top outer tapered white wing blade E1(1) -->
    <polygon points="84,82 544,74 590,94 94,102" fill="url(#gWhite_${uid})"/>
    <line x1="150" y1="86" x2="520" y2="82" stroke="#94a3b8" stroke-width="1"/>

    <!-- Middle gold/copper Psycho-Frame capacitor core strip E4(5) -->
    <polygon points="122,126 520,122 536,138 118,140" fill="url(#gGold_${uid})"/>
    ${[156, 212, 268, 324, 380, 436, 492].map((cx) => `<rect x="${cx}" y="126" width="30" height="10" rx="1" fill="#fef08a" stroke="#92400e" stroke-width="0.9"/>`).join('')}

    <!-- Dark radiator spine frame E3(1) + side trim E2(1) -->
    <polygon points="94,168 556,164 590,184 84,188" fill="url(#gFrame_${uid})"/>
    <polygon points="104,174 204,173 200,184 100,184" fill="url(#gNavy_${uid})"/>
    <polygon points="468,171 564,170 574,181 466,181" fill="url(#gNavy_${uid})"/>
  </g>
  ${axisArrow(220, 102, 220, 122, uid, 1)}
  ${axisArrow(420, 102, 420, 122, uid, 1)}
  ${axisArrow(220, 162, 220, 144, uid, 2)}
  ${axisArrow(420, 162, 420, 144, uid, 2)}

  ${calloutPill(76, 68, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(604, 130, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(154, 212, p2.runner, p2.part, p2.qty, rm)}
  ${calloutPill(486, 212, p3.runner, p3.part, p3.qty, rm)}`;
}

function drawFunnelHinge(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'E3', '3');
  const p1 = partAt(parts, 1, 'E6', '2');
  const p2 = partAt(parts, 2, 'E4', '6');
  return `
  ${drawPanelDivider(364)}
  ${panelBadge(16, 40, 'A. Ráp Khớp C-Hinge gập 3 khúc (×12)')}
  ${panelBadge(376, 40, 'B. Gập chữ U khai hỏa / xếp thẳng')}

  <!-- LEFT: Two funnel blades joined by central C-hinge + lock clip -->
  <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
    <!-- Left Funnel Wing Blade -->
    <polygon points="34,92 126,92 132,168 42,168" fill="url(#gWhite_${uid})"/>
    <rect x="46" y="106" width="70" height="12" fill="url(#gGold_${uid})"/>
    <!-- Central C-hinge + copper capacitor lock E3(3)+E4(6)+E6(2) -->
    <rect x="164" y="106" width="38" height="48" rx="4" fill="url(#gFrame_${uid})"/>
    <circle cx="174" cy="130" r="6" fill="#cbd5e1"/>
    <circle cx="192" cy="130" r="6" fill="#cbd5e1"/>
    <rect x="172" y="72" width="22" height="16" rx="2" fill="url(#gGold_${uid})"/>
    <!-- Right Funnel Wing Blade -->
    <polygon points="240,92 332,92 324,168 234,168" fill="url(#gWhite_${uid})"/>
    <rect x="248" y="106" width="70" height="12" fill="url(#gGold_${uid})"/>
  </g>
  ${axisArrow(134, 130, 162, 130, uid, 1)}
  ${axisArrow(232, 130, 204, 130, uid, 1)}
  ${axisArrow(183, 89, 183, 104, uid, 2)}
  ${calloutPill(84, 198, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(184, 198, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(284, 198, p2.runner, p2.part, p2.qty, rm)}

  <!-- RIGHT: U-Shaped Combat Firing Position of 1 Fin Funnel -->
  <g transform="translate(520, 146)" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <!-- U-shaped open beam emitter -->
    <polygon points="-76,-66 -40,-66 -36,42 -72,42" fill="url(#gWhite_${uid})"/>
    <polygon points="76,-66 40,-66 36,42 72,42" fill="url(#gWhite_${uid})"/>
    <rect x="-44" y="24" width="88" height="28" rx="3" fill="url(#gFrame_${uid})"/>
    <rect x="-24" y="30" width="48" height="14" fill="url(#gGold_${uid})"/>
    <!-- Beam emission arrow -->
    <path d="M 0 18 L 0 -54" stroke="#059669" stroke-width="2.5" stroke-dasharray="5 3" marker-end="url(#arrSky_${uid})"/>
    <text x="0" y="-68" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="900" fill="#059669">CHẾ ĐỘ KHAI HỎA (CHỮ U)</text>
  </g>`;
}

function drawFunnelStack(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'G4', '1');
  const p1 = partAt(parts, 1, 'G4', '2');
  return `
  ${panelBadge(16, 40, 'Kết Nối Đôi Cánh 6 + 6 Double Fin Funnel (Xếp Bậc Thang)')}

  <!-- Left 6 staggered Fin Funnels -->
  <g stroke="#0f172a" stroke-width="1.25" stroke-linejoin="round">
    ${[0, 1, 2, 3, 4, 5].map((i) => {
      const fx = 66 + i * 32;
      const fy = 62 + i * 10;
      const fh = 136 - i * 4;
      return `<g>
        <rect x="${fx}" y="${fy}" width="22" height="${fh}" rx="2" fill="url(#gWhite_${uid})"/>
        <rect x="${fx + 4}" y="${fy + 16}" width="14" height="18" fill="url(#gNavy_${uid})"/>
        <rect x="${fx + 5}" y="${fy + fh / 2}" width="12" height="16" fill="url(#gGold_${uid})"/>
        ${i < 5 ? `<rect x="${fx + 22}" y="${fy + 42}" width="10" height="8" fill="#dc2626"/>` : ''}
      </g>`;
    }).join('')}
  </g>
  <text x="160" y="218" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.5" font-weight="900" fill="#0284c7">6 THANH TRÁI (L)</text>

  <!-- Right 6 staggered Fin Funnels (Mirror cascade) -->
  <g stroke="#0f172a" stroke-width="1.25" stroke-linejoin="round">
    ${[0, 1, 2, 3, 4, 5].map((i) => {
      const fx = 592 - i * 32;
      const fy = 62 + i * 10;
      const fh = 136 - i * 4;
      return `<g>
        <rect x="${fx}" y="${fy}" width="22" height="${fh}" rx="2" fill="url(#gWhite_${uid})"/>
        <rect x="${fx + 4}" y="${fy + 16}" width="14" height="18" fill="url(#gNavy_${uid})"/>
        <rect x="${fx + 5}" y="${fy + fh / 2}" width="12" height="16" fill="url(#gGold_${uid})"/>
        ${i < 5 ? `<rect x="${fx - 10}" y="${fy + 42}" width="10" height="8" fill="#dc2626"/>` : ''}
      </g>`;
    }).join('')}
  </g>
  <text x="520" y="218" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9.5" font-weight="900" fill="#dc2626">6 THANH PHẢI (R)</text>

  <!-- Center G4(1) / G4(2) Interlock Clip Callouts -->
  <g>
    <rect x="292" y="88" width="96" height="94" rx="6" fill="#ffffff" stroke="#0f172a" stroke-width="1.3" stroke-dasharray="4 2"/>
    <text x="340" y="106" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="900" fill="#dc2626">CHỐT KHÓA KÉP</text>
    ${calloutPill(340, 128, p0.runner, p0.part, 5, rm)}
    ${calloutPill(340, 154, p1.runner, p1.part, 5, rm)}
    <text x="340" y="174" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7.8" font-weight="700" fill="#475569">Gài liên kết 5 khe/bên</text>
  </g>`;
}

function drawActionBase(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'F1', '1');
  const p1 = partAt(parts, 1, 'F1', '4');
  const p2 = partAt(parts, 4, 'F2', '5');
  return `
  ${panelBadge(16, 40, 'Đế Trưng Bày Action Base Chịu Lực & Khóa Cóc Ratchet')}

  <!-- Weighted Hexagonal Floor Plate F1(1) -->
  <g stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round">
    <polygon points="116,210 476,210 434,166 158,166" fill="url(#gNavy_${uid})"/>
    <polygon points="154,200 438,200 412,174 180,174" fill="#334155"/>
    <!-- Angled Ratcheting Main Support Arm -->
    <polygon points="274,174 304,174 368,78 338,78" fill="url(#gFrame_${uid})"/>
    <!-- Secondary support strut locking into ratchet teeth -->
    <polygon points="348,174 372,174 334,114 316,120" fill="url(#gFrame_${uid})"/>
    <!-- Ratchet gear joint -->
    <circle cx="326" cy="120" r="11" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.4"/>
    <circle cx="326" cy="120" r="4" fill="url(#gGold_${uid})"/>
    <!-- Hip Fork Adapter plugging onto top of arm (③) -->
    <path d="M 382 64 L 424 64 L 424 84 L 412 84 L 412 74 L 394 74 L 394 84 L 382 84 Z" fill="url(#gFrame_${uid})"/>
  </g>
  ${axisArrow(380, 74, 358, 80, uid, 3)}
  ${axisArrow(326, 152, 326, 174, uid, 1)}
  ${axisArrow(242, 134, 294, 134, uid, 2)}
  ${calloutPill(192, 134, p1.runner, p1.part, p1.qty, rm)}
  ${calloutPill(516, 192, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(472, 74, p2.runner, p2.part, p2.qty, rm)}`;
}

function drawFinalLoadout(uid, parts, rm) {
  const p0 = partAt(parts, 0, 'A3', '5');
  const p1 = partAt(parts, 1, 'G4', '4');
  const p2 = partAt(parts, 2, 'F3', '1');
  return `
  ${panelBadge(16, 40, 'Hợp Thể Hoàn Thiện: RX-93 ν Gundam Double Fin Funnel Full-Loadout!')}

  <!-- Action Base Floor -->
  <polygon points="236,204 444,204 420,186 260,186" fill="url(#gNavy_${uid})" stroke="#0f172a" stroke-width="1.4"/>

  <!-- Heroic Twin 6+6 Double Fin Funnel Wings fanning behind MS -->
  <g stroke="#0f172a" stroke-width="1.15" stroke-linejoin="round">
    ${[0, 1, 2, 3, 4, 5].map((i) => {
      const lx = 266 - i * 24;
      const ly = 54 + i * 7;
      const rx = 402 + i * 24;
      return `
        <rect x="${lx}" y="${ly}" width="16" height="100" rx="1.5" fill="url(#gWhite_${uid})"/>
        <rect x="${lx + 3}" y="${ly + 14}" width="10" height="15" fill="url(#gGold_${uid})"/>
        <rect x="${rx}" y="${ly}" width="16" height="100" rx="1.5" fill="url(#gWhite_${uid})"/>
        <rect x="${rx + 3}" y="${ly + 14}" width="10" height="15" fill="url(#gGold_${uid})"/>
      `;
    }).join('')}
  </g>

  <!-- Full Standing RX-93 Nu Gundam Silhouette in Center -->
  <g transform="translate(340, 126)" stroke="#0f172a" stroke-width="1.35" stroke-linejoin="round">
    <!-- Head + V-fin -->
    <polygon points="-8,-66 8,-66 10,-52 -10,-52" fill="url(#gWhite_${uid})"/>
    <polygon points="-2,-58 -18,-74 -14,-76 0,-62 14,-76 18,-74 2,-58" fill="url(#gGold_${uid})"/>
    <!-- Torso -->
    <polygon points="-24,-50 24,-50 20,-16 -20,-16" fill="url(#gNavy_${uid})"/>
    <rect x="-18" y="-40" width="10" height="9" fill="url(#gGold_${uid})"/>
    <rect x="8" y="-40" width="10" height="9" fill="url(#gGold_${uid})"/>
    <!-- Shoulders & Arms -->
    <polygon points="-48,-54 -24,-50 -24,-32 -44,-30" fill="url(#gWhite_${uid})"/>
    <polygon points="48,-54 24,-50 24,-32 44,-30" fill="url(#gWhite_${uid})"/>
    <rect x="-46" y="-30" width="14" height="32" fill="url(#gWhite_${uid})"/>
    <rect x="32" y="-30" width="14" height="32" fill="url(#gWhite_${uid})"/>
    <!-- Beam Rifle in Right Hand -->
    <polygon points="-82,-4 -42,-10 -40,2 -82,6" fill="url(#gNavy_${uid})"/>
    <!-- Tapered Nu Shield on Left Arm -->
    <polygon points="40,-26 66,-22 62,18 46,30 34,12" fill="url(#gWhite_${uid})"/>
    <polygon points="46,-16 58,-14 54,12 46,18 42,6" fill="url(#gNavy_${uid})"/>
    <!-- Waist & Legs -->
    <polygon points="-28,-16 28,-16 32,4 -32,4" fill="url(#gWhite_${uid})"/>
    <polygon points="-26,4 -4,4 -12,60 -40,60" fill="url(#gWhite_${uid})"/>
    <polygon points="26,4 4,4 12,60 40,60" fill="url(#gWhite_${uid})"/>
    <polygon points="-46,60 -12,60 -14,70 -50,70" fill="url(#gNavy_${uid})"/>
    <polygon points="46,60 12,60 14,70 50,70" fill="url(#gNavy_${uid})"/>
  </g>

  <!-- Transparent Flight Effect Rods F3(1/2/3) -->
  <line x1="116" y1="194" x2="146" y2="112" stroke="#0284c7" stroke-width="2.2" stroke-dasharray="5 3"/>
  <line x1="564" y1="194" x2="534" y2="112" stroke="#0284c7" stroke-width="2.2" stroke-dasharray="5 3"/>
  ${axisArrow(242, 108, 286, 108, uid, 1)}
  ${axisArrow(438, 108, 394, 108, uid, 2)}
  ${calloutPill(90, 214, p2.runner, p2.part, p2.qty, rm)}
  ${calloutPill(340, 220, p0.runner, p0.part, p0.qty, rm)}
  ${calloutPill(590, 214, p1.runner, p1.part, p1.qty, rm)}`;
}

const DIAGRAM_RENDERERS = {
  head_core: drawHeadCore,
  head_shell: drawHeadShell,
  head_vfin: drawHeadVfin,
  torso_spine: drawTorsoSpine,
  torso_core: drawTorsoCore,
  torso_armor: drawTorsoArmor,
  torso_vents: drawTorsoVents,
  arm_frame: drawArmFrame,
  arm_gauntlet: drawArmGauntlet,
  arm_hands: drawArmHands,
  shoulder_pauldron: drawShoulderPauldron,
  upper_combine: drawUpperCombine,
  waist_frame: drawWaistFrame,
  waist_skirts: drawWaistSkirts,
  leg_knee: drawLegKnee,
  leg_thigh: drawLegThigh,
  leg_calf: drawLegCalf,
  leg_foot: drawLegFoot,
  ms_combine: drawMSCombine,
  backpack_core: drawBackpackCore,
  backpack_verniers: drawBackpackVerniers,
  backpack_hangers: drawBackpackHangers,
  bazooka: drawBazooka,
  rifle: drawRifle,
  saber: drawSaber,
  shield: drawShield,
  funnel_dock: drawFunnelDock,
  funnel_blade: drawFunnelBlade,
  funnel_hinge: drawFunnelHinge,
  funnel_stack: drawFunnelStack,
  action_base: drawActionBase,
  final_loadout: drawFinalLoadout,
};

function normalizeDecalMode(options) {
  if (typeof options === 'boolean') return options ? 'step' : 'none';
  if (typeof options === 'string') {
    const s = options.trim().toLowerCase();
    return (s === 'none' || s === 'batch_end' || s === 'step') ? s : 'step';
  }
  const optObj = asObj(options);
  const rawMode = safeStr(ownProp(optObj, 'decalMode', '')).trim();
  if (rawMode !== '') {
    const m = rawMode.toLowerCase();
    return (m === 'none' || m === 'batch_end' || m === 'step') ? m : 'step';
  }
  const rawShow = ownProp(optObj, 'showDecals');
  if (typeof rawShow === 'boolean') {
    return rawShow ? 'step' : 'none';
  }
  return 'step';
}

function decalCalloutBadge(stepCode, { bx, by, tx, ty, code, label }) {
  const codeStr = safeStr(code);
  const labelStr = safeStr(label);
  const chipW = Math.max(36, Math.round(codeStr.length * 5.4 + 12));
  const totalW = Math.max(84, Math.round(chipW + labelStr.length * 5.2 + 14));
  const h = 18;
  const rx = bx - totalW / 2;
  const ry = by - h / 2;

  const lx = tx < rx ? rx : (tx > rx + totalW ? rx + totalW : bx);
  const ly = ty < ry ? ry : (ty > ry + h ? ry + h : by);

  return `<g class="svg-decal-callout" data-decal-step="${esc(stepCode)}" data-decal-ids="${esc(codeStr)}">
    <line x1="${lx.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#e11d48" stroke-width="1.25" stroke-dasharray="3.2 2"/>
    <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="5" fill="#fff1f2" fill-opacity="0.38" stroke="#e11d48" stroke-width="1.25"/>
    <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="2" fill="#e11d48"/>
    <rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${totalW}" height="${h}" rx="3.5" fill="#fff1f2" stroke="#e11d48" stroke-width="1.2"/>
    <rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${chipW}" height="${h}" rx="3.5" fill="#e11d48"/>
    <text x="${(rx + chipW / 2).toFixed(1)}" y="${(by + 3.1).toFixed(1)}" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="8" font-weight="900" fill="#ffffff">${esc(codeStr)}</text>
    <text x="${(rx + chipW + 6).toFixed(1)}" y="${(by + 3.1).toFixed(1)}" font-family="system-ui,sans-serif" font-size="8" font-weight="800" fill="#881337">${esc(labelStr)}</text>
  </g>`;
}

const STEP_2D_DECAL_OVERLAYS = {
  '1-3': [
    { bx: 424, by: 78,  tx: 496, ty: 78,  code: '#179',       label: 'Cam trán' },
    { bx: 616, by: 114, tx: 576, ty: 76,  code: '#180',       label: 'Cam gáy' },
  ],
  '2-9': [
    { bx: 236, by: 212, tx: 148, ty: 114, code: '#147,#1-6',  label: 'LOND BELL' },
    { bx: 444, by: 212, tx: 532, ty: 114, code: '#148,#7-13', label: 'E.F.S.F.' },
  ],
  '3-12': [
    { bx: 594, by: 66,  tx: 482, ty: 122, code: '#136-137',   label: 'A Amuro (L)' },
    { bx: 518, by: 216, tx: 516, ty: 166, code: '#148,151',   label: 'EFSF (R)' },
  ],
  '4-8': [
    { bx: 426, by: 74,  tx: 462, ty: 126, code: '#138,140',   label: 'A ν-93 (L)' },
    { bx: 594, by: 74,  tx: 566, ty: 126, code: '#149,152',   label: 'RX-93 (R)' },
  ],
  '4-9': [
    { bx: 418, by: 74,  tx: 402, ty: 132, code: '#53-55',     label: 'Váy hông L' },
    { bx: 598, by: 74,  tx: 626, ty: 132, code: '#56-58',     label: 'Váy hông R' },
  ],
  '5-7': [
    { bx: 174, by: 214, tx: 74,  ty: 126, code: '#61-78',     label: 'NO STEP' },
    { bx: 594, by: 74,  tx: 458, ty: 132, code: '#61-75',     label: 'LOND BELL' },
  ],
  '5-9': [
    { bx: 174, by: 214, tx: 172, ty: 108, code: '#59-60',     label: 'PSYCHO' },
    { bx: 594, by: 74,  tx: 428, ty: 96,  code: '#128-135',   label: 'Ống quyển' },
  ],
  '7-4': [
    { bx: 486, by: 76,  tx: 494, ty: 132, code: '#166-168',   label: 'Ốp trắng Bazooka' },
  ],
  '7-5': [
    { bx: 118, by: 78,  tx: 64,  ty: 134, code: '#169-171',   label: 'Loa phụt sau' },
    { bx: 468, by: 78,  tx: 322, ty: 134, code: '#174-178',   label: 'Bầu phóng' },
  ],
  '8-4': [
    { bx: 446, by: 74,  tx: 388, ty: 126, code: '#160-165',   label: 'Giáp sườn Rifle' },
  ],
  '10-2': [
    { bx: 58,  by: 82,  tx: 162, ty: 86,  code: '#139',       label: 'A Amuro' },
    { bx: 294, by: 214, tx: 184, ty: 156, code: '#147,172',   label: 'EFSF' },
  ],
  '11-5': [
    { bx: 462, by: 53,  tx: 336, ty: 88,  code: '#79-127',    label: 'Số 01-12' },
    { bx: 320, by: 212, tx: 320, ty: 176, code: '#153-159',   label: 'Sọc Ver.Ka' },
  ],
};

export function render2DAssemblyDiagramSVG(stepObj = {}, runnersMeta = {}, options = {}) {
  const step = asObj(stepObj);
  const rm = asObj(runnersMeta);
  const rawStep = safeStr(ownProp(step, 'step', '')).trim();
  const code = rawStep || '1-1';
  const [secPart, subPart] = code.split('-');
  const rawTitle = safeStr(ownProp(step, 'title', ''));
  const title = rawTitle.trim() ? rawTitle : `Bước ${code}`;
  const kind = resolveDiagramKind(step);
  const decalMode = normalizeDecalMode(options);
  const rawStepParts = ownProp(step, 'parts', null);
  const normParts = isArr(rawStepParts)
    ? asArr(rawStepParts).filter(isValidPartInput).map((p) => normalizePart(p))
    : [];
  const partsSeed = normParts.map((p) => `${p.runner}:${p.part}x${p.qty}`).join(',');
  const uid = `asm_${decalMode}_${hashUid(`${code}#${kind}#${title}#${decalMode}#${partsSeed}`)}`;

  const effectiveStepCode = rawStep || (kind === 'head_core' ? '1-1' : '');
  const drawScene = (hasOwn(DIAGRAM_RENDERERS, kind) && typeof DIAGRAM_RENDERERS[kind] === 'function')
    ? DIAGRAM_RENDERERS[kind]
    : drawTorsoCore;
  const sceneSVG = drawScene(uid, normParts, rm, {
    stepCode: effectiveStepCode,
    decalMode,
  });

  const overlayList = (
    decalMode === 'step' &&
    hasOwn(STEP_2D_DECAL_OVERLAYS, effectiveStepCode) &&
    isArr(STEP_2D_DECAL_OVERLAYS[effectiveStepCode])
  )
    ? STEP_2D_DECAL_OVERLAYS[effectiveStepCode]
    : null;
  const outerOverlaysSVG = overlayList
    ? overlayList.map((item) => decalCalloutBadge(effectiveStepCode, item)).join('\n  ')
    : '';

  // Build non-overlapping bottom REAL parts callout strip (y: 236..264)
  let footerPillsSVG = '';
  let cursorX = 14;
  const maxRightX = 604;
  let shownCount = 0;

  for (let i = 0; i < normParts.length; i++) {
    const p = normParts[i];
    const pStr = safeStr(p.part);
    const qtyStr = p.qty > 1 ? `×${p.qty}` : '';
    const w = 44 + (pStr.length > 1 ? 4 : 0) + (qtyStr ? 18 : 0);
    if (cursorX + w > maxRightX) break;
    footerPillsSVG += calloutPill(cursorX, 250, p.runner, p.part, p.qty, rm, 'start');
    cursorX += w + 6;
    shownCount += 1;
  }

  const remaining = normParts.length - shownCount;
  if (remaining > 0) {
    footerPillsSVG += `<g>
      <rect x="${cursorX}" y="241" width="60" height="18" rx="9" fill="#334155"/>
      <text x="${cursorX + 30}" y="253.2" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.8" font-weight="800" fill="#fde047">+${esc(remaining)} mã</text>
    </g>`;
  }

  // Optional symmetry / L-R warning pill in top-right header
  const hasLR = Boolean(ownProp(step, 'lr_warning', false));
  const isX2 = /x2|×2|x4|×4|x12|×12|x24|×24/i.test(title);
  const badgeTag = hasLR ? '⚠ CHÚ Ý TRÁI / PHẢI (L/R)' : isX2 ? '◆ LẮP ĐỐI XỨNG / HÀNG LOẠT' : 'BANDAI 2D BLUEPRINT';
  const badgeBg = hasLR ? '#fef2f2' : '#f1f5f9';
  const badgeStroke = hasLR ? '#dc2626' : '#64748b';
  const badgeColor = hasLR ? '#b91c1c' : '#334155';
  const badgeW = hasLR ? 156 : 154;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 270" width="100%" role="img" aria-label="Bản vẽ kỹ thuật 2D bước ${esc(code)}: ${esc(title)}">
  ${commonDefs(uid)}
  <!-- Bandai Manual Blueprint Paper -->
  <rect x="0" y="0" width="680" height="270" rx="6" fill="#f8fafc"/>
  <rect x="4" y="4" width="672" height="262" rx="4" fill="url(#bpGrid_${uid})" stroke="#0f172a" stroke-width="1.8"/>

  <!-- Top Classic Bandai Step Header -->
  <rect x="4" y="4" width="672" height="30" rx="3" fill="#ffffff" stroke="#0f172a" stroke-width="1.4"/>
  <!-- Split black step box [ SEC | SUB ] -->
  <rect x="8" y="8" width="28" height="22" rx="2" fill="#0f172a"/>
  <text x="22" y="23.2" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="900" fill="#ffffff">${esc(secPart || code)}</text>
  ${subPart ? `<rect x="37" y="8" width="28" height="22" rx="2" fill="#334155"/>
  <text x="51" y="22.8" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11.5" font-weight="900" fill="#fde047">${esc(subPart)}</text>` : ''}
  <text x="${subPart ? 74 : 44}" y="22.8" font-family="system-ui,sans-serif" font-size="11.5" font-weight="800" fill="#0f172a">${esc(trunc(title, 52))}</text>

  <!-- Right Header Tag -->
  <rect x="${670 - badgeW}" y="9" width="${badgeW}" height="20" rx="10" fill="${badgeBg}" stroke="${badgeStroke}" stroke-width="1.2"/>
  <text x="${670 - badgeW / 2}" y="22.2" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.6" font-weight="900" fill="${badgeColor}">${esc(badgeTag)}</text>

  <!-- Bespoke 2D Isometric Exploded Gunpla Illustration -->
  <g>${sceneSVG}</g>
  ${outerOverlaysSVG}

  <!-- Bottom Real-Parts Bandai Callout Strip -->
  <rect x="4" y="234" width="672" height="32" rx="3" fill="#e2e8f0" fill-opacity="0.72" stroke="#0f172a" stroke-width="1.2"/>
  ${footerPillsSVG}
</svg>`;
}

// ---------------------------------------------------------------------------
// 5. EXPORT 3: Micro-Steps ① → ② → ③ Printable Handbook Strip HTML
// ---------------------------------------------------------------------------

function extractPartsMentionedInText(text, allParts) {
  const found = [];
  const lower = safeStr(text).toLowerCase();
  const list = isArr(allParts) ? allParts : [];
  list.forEach((p) => {
    if (!p || typeof p !== 'object') return;
    const c = circled(p.part);
    const patterns = [
      `${p.runner}${c}`.toLowerCase(),
      `${p.runner}(${p.part})`.toLowerCase(),
      `${p.runner}-${p.part}`.toLowerCase(),
      `${p.runner} ${p.part}`.toLowerCase(),
    ];
    if (patterns.some((pat) => lower.includes(pat))) {
      found.push(p);
    }
  });
  return found;
}

function normalizeMicroSteps(stepObj = {}) {
  const step = asObj(stepObj);
  const rawStepParts = ownProp(step, 'parts', null);
  const allParts = isArr(rawStepParts)
    ? asArr(rawStepParts).filter(isValidPartInput).map((p) => normalizePart(p))
    : [];

  const rawMicroList = asArr(ownProp(step, 'microSteps', null));
  if (rawMicroList.length) {
    const validEntries = rawMicroList.filter((ms) => {
      if (ms == null || typeof ms === 'boolean' || typeof ms === 'symbol' || typeof ms === 'function') return false;
      if (typeof ms === 'number') return Number.isFinite(ms);
      if (typeof ms === 'string' || typeof ms === 'bigint') return safeStr(ms).trim().length > 0;
      if (typeof ms === 'object' && !isArr(ms)) {
        const hasText = ['title', 'label', 'desc', 'text', 'action', 'instruction', 'note', 'warn', 'warning']
          .some((k) => safeStr(ownProp(ms, k, '')).trim().length > 0);
        const msParts = ownProp(ms, 'parts', null);
        const hasValidParts = isArr(msParts) && asArr(msParts).some(isValidPartInput);
        return hasText || hasValidParts;
      }
      return false;
    });
    if (validEntries.length) {
      return validEntries.map((ms, idx) => {
        if (typeof ms === 'string' || typeof ms === 'number' || typeof ms === 'bigint') {
          const msText = safeStr(ms);
          return {
            num: idx + 1,
            title: `Thao tác ${circled(idx + 1)}`,
            text: msText,
            parts: extractPartsMentionedInText(msText, allParts),
            note: '',
          };
        }
        const msObj = asObj(ms);
        const text = safeStr(ownProp(msObj, 'desc', ''))
          || safeStr(ownProp(msObj, 'text', ''))
          || safeStr(ownProp(msObj, 'action', ''))
          || safeStr(ownProp(msObj, 'instruction', ''));
        const titleVal = safeStr(ownProp(msObj, 'title', '')).trim()
          || safeStr(ownProp(msObj, 'label', '')).trim()
          || `Thao tác ${circled(idx + 1)}`;
        const rawMsParts = ownProp(msObj, 'parts', null);
        const explicitParts = isArr(rawMsParts)
          ? asArr(rawMsParts).filter(isValidPartInput).map((p) => normalizePart(p))
          : extractPartsMentionedInText(`${titleVal} ${text}`, allParts);
        const rawNum = ownProp(msObj, 'order') ?? ownProp(msObj, 'num') ?? ownProp(msObj, 'step', null);
        const num = safeStr(rawNum).trim() ? rawNum : (idx + 1);
        const note = safeStr(ownProp(msObj, 'note', ''))
          || safeStr(ownProp(msObj, 'warn', ''))
          || safeStr(ownProp(msObj, 'warning', ''));
        return {
          num,
          title: titleVal,
          text,
          parts: explicitParts,
          note,
        };
      });
    }
  }

  // Graceful fallback: derive clean ① → ② → ③ micro-steps from stepObj.desc + stepObj.parts
  const desc = (safeStr(ownProp(step, 'desc', '')).trim() || safeStr(ownProp(step, 'title', '')).trim()).trim();
  const clauses = desc
    .split(/[;.]\s+|\s+rồi\s+|,\s+(?=(?:kẹp|lắp|gắn|ốp|đậy|khóa|cài|ráp|gài|ghép|đóng|nối|treo|cắm))/i)
    .map((s) => s.trim().replace(/\.$/, ''))
    .filter(Boolean);

  const chunks = clauses.length >= 2 ? clauses.slice(0, 4) : [desc || 'Chuẩn bị chi tiết & căn đúng chiều chốt khóa.'];
  const assigned = new Set();

  return chunks.map((clause, idx) => {
    let matched = extractPartsMentionedInText(clause, allParts);
    matched.forEach((p) => assigned.add(`${p.runner}:${p.part}`));
    if (!matched.length && allParts.length) {
      const sliceSize = Math.max(1, Math.ceil(allParts.length / chunks.length));
      matched = allParts.slice(idx * sliceSize, (idx + 1) * sliceSize);
    }
    return {
      num: idx + 1,
      title: `Bước con ${circled(idx + 1)}`,
      text: clause,
      parts: matched,
      note: '',
    };
  });
}

export function renderMicroStepsStripHTML(stepObj = {}, runnersMeta = {}) {
  const step = asObj(stepObj);
  const rm = asObj(runnersMeta);
  const microSteps = normalizeMicroSteps(step);
  if (!microSteps.length) return '';

  const cards = microSteps.map((ms, idx) => {
    const badgesHTML = (isArr(ms.parts) ? ms.parts : []).filter((p) => p && typeof p === 'object').map((p) => {
      const info = getRunnerInfo(p.runner, rm);
      const qtyTag = p.qty > 1 ? `<span class="ms-qty">×${esc(p.qty)}</span>` : '';
      return `<span class="ms-part-chip">
        <span class="ms-swatch" style="background:${esc(info.color)};"></span>
        <span>${esc(p.runner)}${esc(circled(p.part))}</span>${qtyTag}
      </span>`;
    }).join('');

    const arrowHTML = idx < microSteps.length - 1
      ? `<div class="ms-arrow" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg></div>`
      : '';

    const noteHTML = ms.note
      ? `<div class="ms-note">${esc(ms.note)}</div>`
      : '';

    return `<div class="ms-card">
      <div class="ms-card-head">
        <span class="ms-step-num">${esc(circled(ms.num))}</span>
        <span class="ms-card-title">${esc(ms.title)}</span>
      </div>
      ${ms.text ? `<p class="ms-card-text">${esc(ms.text)}</p>` : ''}
      ${badgesHTML ? `<div class="ms-parts-row">${badgesHTML}</div>` : ''}
      ${noteHTML}
    </div>${arrowHTML}`;
  }).join('');

  return `<div class="ms-strip">${cards}</div>`;
}

/**
 * Architectural 2D Step-Slotted Cutting Mat Blueprint for a Cut-and-Snap Micro-Station.
 * Left: Active Runners for this Station (source badge: GIỮ BÀN / + HỘP / KỆ G1-G6, plus VỨT VỎ).
 * Center: Clean precision routing curves from each Runner to its destination step slot(s).
 * Right: Numbered small Cutting Mat Slots (1 slot = 1 printed manual step, 0% part mix-up).
 */
export function renderStationCutMatSVG(station = {}, runnersMeta = {}) {
  const st = asObj(station);
  const rm = asObj(runnersMeta);
  const stationId = safeStr(ownProp(st, 'id', '')).trim() || 'ST-00';
  const stationTitle = safeStr(ownProp(st, 'title', ''));
  const runners = asArr(ownProp(st, 'runnerCutList', null))
    .filter((rc) => rc && typeof rc === 'object' && !isArr(rc));
  const slots = asArr(ownProp(st, 'stepSlots', null))
    .filter((sl) => sl && typeof sl === 'object' && !isArr(sl));
  const estMinRaw = safeMetricText(ownProp(st, 'estMinutes', null), '12');
  const runnersSeed = runners
    .map((rc, i) => {
      const rCode = safeStr(ownProp(rc, 'runner', '')).trim() || `R${i + 1}`;
      const tCut = safeMetricText(ownProp(rc, 'totalCut', null), 0);
      const dCodes = safeMetricText(ownProp(rc, 'distinctCodes', null), 0);
      const src = safeStr(ownProp(rc, 'source', ''));
      const ret = Boolean(ownProp(rc, 'isRetire', false)) ? '1' : '0';
      const cuts = asArr(ownProp(rc, 'cuts', null))
        .map((c) => (c && typeof c === 'object' && !isArr(c) ? safeStr(ownProp(c, 'step', '')) : ''))
        .join(',');
      return `${rCode}:${src}:${tCut}:${dCodes}:${ret}:[${cuts}]`;
    })
    .join('|');
  const slotsSeed = slots
    .map((sl, i) => {
      const sStep = safeStr(ownProp(sl, 'step', '')).trim() || `${i + 1}`;
      const sTitle = safeStr(ownProp(sl, 'title', ''));
      const sParts = asArr(ownProp(sl, 'parts', null))
        .filter(isValidPartInput)
        .map((p) => {
          const np = normalizePart(p);
          return `${np.runner}:${np.part}x${np.qty}`;
        })
        .join(',');
      return `${sStep}:${sTitle}:[${sParts}]`;
    })
    .join('|');
  const cleanStPrefix = stationId.replace(/[^a-z0-9]/gi, '').slice(0, 16) || '0';
  const uid = `stmat_${cleanStPrefix}_${hashUid(`${stationId}#${stationTitle}#${estMinRaw}#${runnersSeed}#${slotsSeed}`)}`;

  const rowH = 38;
  const runnerGap = 8;
  const slotH = 54;
  const slotGap = 10;
  const topPad = 52;
  const bottomPad = 42;

  const leftTotalH = Math.max(1, runners.length) * (rowH + runnerGap) - runnerGap;
  const rightTotalH = Math.max(1, slots.length) * (slotH + slotGap) - slotGap;
  const bodyH = Math.max(leftTotalH, rightTotalH, 140);
  const rawSvgH = topPad + bodyH + bottomPad;
  const svgH = Number.isFinite(rawSvgH) && rawSvgH > 0 ? Math.round(rawSvgH) : 234;
  const svgW = 840;

  const leftStartY = topPad + Math.max(0, (bodyH - leftTotalH) / 2);
  const rightStartY = topPad + Math.max(0, (bodyH - rightTotalH) / 2);

  // Compute node anchor centers
  const runnerCenters = new Map();
  runners.forEach((rc, i) => {
    const rKey = safeStr(ownProp(rc, 'runner', '')).trim() || `R${i + 1}`;
    const y = leftStartY + i * (rowH + runnerGap) + rowH / 2;
    runnerCenters.set(rKey, { x: 296, y, rc, idx: i });
  });

  const slotCenters = new Map();
  slots.forEach((sl, i) => {
    const sKey = safeStr(ownProp(sl, 'step', '')).trim() || `${i + 1}`;
    const y = rightStartY + i * (slotH + slotGap) + slotH / 2;
    slotCenters.set(sKey, { x: 422, y, sl, idx: i });
  });

  // Clean routing curves (runner -> distinct step slots)
  let routesSVG = '';
  runners.forEach((rc, i) => {
    const rKey = safeStr(ownProp(rc, 'runner', '')).trim() || `R${i + 1}`;
    const src = runnerCenters.get(rKey);
    if (!src) return;
    const validCuts = asArr(ownProp(rc, 'cuts', null))
      .filter((c) => c && typeof c === 'object' && !isArr(c));
    const destSteps = Array.from(new Set(validCuts.map((c) => safeStr(ownProp(c, 'step', '')).trim()).filter(Boolean)));
    const rcSource = safeStr(ownProp(rc, 'source', ''));
    const strokeCol = rcSource === 'box' ? '#c95b0e' : (rcSource === 'carryover' ? '#15803d' : '#475569');
    destSteps.forEach((stepId) => {
      const dst = slotCenters.get(stepId);
      if (!dst) return;
      const midX1 = src.x + 52;
      const midX2 = dst.x - 52;
      routesSVG += `<path d="M ${src.x.toFixed(1)} ${src.y.toFixed(1)} C ${midX1.toFixed(1)} ${src.y.toFixed(1)}, ${midX2.toFixed(1)} ${dst.y.toFixed(1)}, ${dst.x.toFixed(1)} ${dst.y.toFixed(1)}" fill="none" stroke="${strokeCol}" stroke-width="1.35" stroke-opacity="0.52"/>`;
      routesSVG += `<circle cx="${dst.x.toFixed(1)}" cy="${dst.y.toFixed(1)}" r="2.6" fill="${strokeCol}" fill-opacity="0.8"/>`;
    });
  });

  // Render Left Runner cards
  let leftSVG = '';
  runners.forEach((rc, i) => {
    const y = leftStartY + i * (rowH + runnerGap);
    const rCode = safeStr(ownProp(rc, 'runner', '')).trim() || `R${i + 1}`;
    const info = getRunnerInfo(rCode, rm);
    const rcSource = safeStr(ownProp(rc, 'source', ''));
    const isRetire = Boolean(ownProp(rc, 'isRetire', false));
    const rName = safeStr(ownProp(rc, 'runnerName', '')).trim() || info.name;
    const totalCutText = safeMetricText(ownProp(rc, 'totalCut', null), 0);
    const distinctCodesText = safeMetricText(ownProp(rc, 'distinctCodes', null), 0);
    const badgeLabel = rcSource === 'carryover' ? 'GIỮ BÀN' : (rcSource === 'hub' ? 'KỆ G1–G6' : '+ RÚT HỘP');
    const badgeFill = rcSource === 'carryover' ? '#ecfdf5' : (rcSource === 'hub' ? '#f1f5f9' : '#fff7ed');
    const badgeStroke = rcSource === 'carryover' ? '#16a34a' : (rcSource === 'hub' ? '#64748b' : '#c95b0e');
    const badgeText = rcSource === 'carryover' ? '#15803d' : (rcSource === 'hub' ? '#334155' : '#9a3412');

    leftSVG += `<g>
      <rect x="20" y="${y.toFixed(1)}" width="276" height="${rowH}" rx="5" fill="#ffffff" stroke="${isRetire ? '#15803d' : '#cbd5e1'}" stroke-width="${isRetire ? '1.5' : '1.1'}"/>
      <circle cx="38" cy="${(y + rowH / 2).toFixed(1)}" r="7" fill="${esc(info.color)}" stroke="#111318" stroke-width="1.2"/>
      <text x="53" y="${(y + 17).toFixed(1)}" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="13" font-weight="800" fill="#111318">${esc(rCode)}</text>
      <text x="53" y="${(y + 30).toFixed(1)}" font-family="'Be Vietnam Pro', system-ui, sans-serif" font-size="9.5" font-weight="500" fill="#525866">${esc(trunc(rName, 19))}</text>
      <rect x="166" y="${(y + 9).toFixed(1)}" width="64" height="20" rx="3" fill="${badgeFill}" stroke="${badgeStroke}" stroke-width="0.9"/>
      <text x="198" y="${(y + 22.5).toFixed(1)}" text-anchor="middle" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="8.5" font-weight="700" fill="${badgeText}">${esc(badgeLabel)}</text>
      <text x="286" y="${(y + 17).toFixed(1)}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="11" font-weight="800" fill="#111318">${esc(totalCutText)}p</text>
      ${isRetire
        ? `<text x="286" y="${(y + 30).toFixed(1)}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="8" font-weight="800" fill="#15803d">VỨT VỎ</text>`
        : `<text x="286" y="${(y + 30).toFixed(1)}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="8" font-weight="600" fill="#7c8594">${esc(distinctCodesText)} mã</text>`}
      <circle cx="296" cy="${(y + rowH / 2).toFixed(1)}" r="3" fill="${badgeStroke}"/>
    </g>`;
  });

  // Render Right Cutting Mat Step Slots
  let rightSVG = '';
  slots.forEach((sl, i) => {
    const y = rightStartY + i * (slotH + slotGap);
    const validSlotParts = asArr(ownProp(sl, 'parts', null))
      .filter(isValidPartInput)
      .map((p) => normalizePart(p));
    const isZero = validSlotParts.length === 0;
    const partPreview = isZero
      ? 'Hợp thể trực tiếp các cụm đã lắp xong ở ô trên (không cần cắt thêm part)'
      : validSlotParts.slice(0, 8).map((np) => `${np.runner}${circled(np.part)}${np.qty > 1 ? `×${np.qty}` : ''}`).join('  ') + (validSlotParts.length > 8 ? `  +${validSlotParts.length - 8} mã` : '');
    const slotStepLabel = safeStr(ownProp(sl, 'step', '')).trim() || `${i + 1}`;
    const slotTitle = safeStr(ownProp(sl, 'title', ''));
    const hasSlotLR = Boolean(ownProp(sl, 'lr_warning', false));
    const computedPcs = validSlotParts.reduce((acc, np) => acc + np.qty, 0);
    const slotPcsLabel = esc(hasOwn(sl, 'totalPcs') ? safeMetricText(ownProp(sl, 'totalPcs', null), computedPcs) : String(computedPcs));

    rightSVG += `<g>
      <rect x="422" y="${y.toFixed(1)}" width="398" height="${slotH}" rx="5" fill="${isZero ? '#f8f7f4' : '#ffffff'}" stroke="${hasSlotLR ? '#dc2626' : (isZero ? '#94a3b8' : '#111318')}" stroke-width="${isZero ? '1.1' : '1.35'}" ${isZero ? 'stroke-dasharray="5 3"' : ''}/>
      <rect x="430" y="${(y + 8).toFixed(1)}" width="74" height="19" rx="3" fill="${isZero ? '#525866' : '#111318'}"/>
      <text x="467" y="${(y + 20.8).toFixed(1)}" text-anchor="middle" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10" font-weight="800" fill="#ffffff">Ô ${esc(slotStepLabel)}</text>
      <text x="512" y="${(y + 21).toFixed(1)}" font-family="'Be Vietnam Pro', system-ui, sans-serif" font-size="11" font-weight="700" fill="#111318">${esc(trunc(slotTitle, 33))}</text>
      <text x="810" y="${(y + 21).toFixed(1)}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10" font-weight="700" fill="${hasSlotLR ? '#dc2626' : '#c95b0e'}">${isZero ? 'HỢP THỂ' : `${slotPcsLabel} part`}</text>
      <text x="431" y="${(y + 42).toFixed(1)}" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="9.6" font-weight="600" fill="${isZero ? '#64748b' : '#334155'}">${esc(trunc(partPreview, 58))}</text>
    </g>`;
  });

  const estMinText = esc(estMinRaw);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="Sơ đồ thảm cắt theo ô bước cho ${esc(stationId)}">
    <defs>
      <pattern id="${uid}_grid" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e6e3dc" stroke-width="0.65"/>
      </pattern>
    </defs>
    <rect x="0" y="0" width="${svgW}" height="${svgH}" fill="#fcfbf9"/>
    <rect x="412" y="38" width="416" height="${(bodyH + 22).toFixed(1)}" rx="6" fill="url(#${uid}_grid)" stroke="#d6d3cb" stroke-width="1"/>
    <text x="20" y="25" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10.5" font-weight="800" fill="#111318" letter-spacing="0.4">1. CẦM TỪNG VỈ 1 LẦN (${esc(runners.length)} VỈ)</text>
    <text x="416" y="25" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10.5" font-weight="800" fill="#111318" letter-spacing="0.4">2. THẢ ĐÚNG Ô BƯỚC TRÊN THẢM (${esc(slots.length)} Ô — 0% LẪN PART)</text>
    ${routesSVG}
    ${leftSVG}
    ${rightSVG}
    <line x1="20" y1="${svgH - 26}" x2="${svgW - 20}" y2="${svgH - 26}" stroke="#d6d3cb" stroke-width="1"/>
    <text x="20" y="${svgH - 10}" font-family="'Be Vietnam Pro', system-ui, sans-serif" font-size="10.5" font-weight="600" fill="#525866">Quy trình: Cắt lần lượt từ trên xuống dưới thả vào từng ô số bước → Lắp liền ngay từ Ô 1 đến Ô ${esc(slots.length)} bên dưới trang này.</text>
    <text x="${svgW - 20}" y="${svgH - 10}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10" font-weight="700" fill="#c95b0e">${esc(stationId)} • ~${estMinText} PHÚT</text>
  </svg>`;
}

// ---------------------------------------------------------------------------
// 7. EXPORT 5 & 6: 10-Zone Post-Assembly Master Decal Blueprint Engine
// ---------------------------------------------------------------------------

export const MASTER_DECAL_ZONES = [
  {
    id: 'DZ-01',
    code: 'HEAD-01',
    title: 'Cụm Đầu & Lõi Mắt Kép',
    stepRefs: ['1-1', '1-3'],
    decalNumbers: ['#181', '#179', '#180'],
    meshCount: 4,
    teardownTip: 'NGOẠI LỆ LÕI KÍN: Sticker mắt kép ánh kim #181 nằm chìm trong mặt nạ A1⑦ & vỏ mũ A1⑬/⑭ nên PHẢI dán ngay từ Bước 1-1! Khi dán lượt cuối chỉ cần nhấc nhẹ nắp sống đỉnh đầu A1⑨ để dán foil camera trán #179 & gáy #180 (cẩn thận sừng V-Fin G1㉖).',
    sheetRef: 'runners_d',
    manualScanPage: 'sec1',
  },
  {
    id: 'DZ-02',
    code: 'CHEST-02',
    title: 'Giáp Ngực & Khoang Lái LOND BELL',
    stepRefs: ['2-9'],
    decalNumbers: ['#147–150', '#1–13'],
    meshCount: 2,
    teardownTip: 'Rút đầu và 2 tay khỏi khớp vai để lộ mặt phẳng Midnight Navy A2⑮ (Trái) & A2⑯ (Phải). Căn mép trên tem trắng/cam RX-93 LOND BELL (#147/#149) và E.F.S.F. UNIT 01 (#148/#150) song song gờ hốc tản nhiệt vàng G1⑩/⑪, chấm Mark Softer ôm sát gờ vát GK.',
    sheetRef: 'runners_d',
    manualScanPage: 'cover',
  },
  {
    id: 'DZ-03',
    code: 'ARMS-03',
    title: 'Đôi Giáp Vai GK & Cánh Tay',
    stepRefs: ['3-12'],
    decalNumbers: ['#136–137', '#148', '#151', '#18–45'],
    meshCount: 4,
    teardownTip: 'Tháo rời nguyên cụm 2 tay + giáp vai khỏi trục ngực. Vai Trái A5⑨ dán huy hiệu Kỳ Lân chữ A Amuro (#136 trước, #137 sau); Vai Phải A5⑦ dán E.F.S.F. AE•01 (#148/#151). Các tem micro-caution #18–45 chia đều lên mép vát vai và giáp cẳng tay A5⑭.',
    sheetRef: 'runners_d',
    manualScanPage: 'cover',
  },
  {
    id: 'DZ-04',
    code: 'SKIRT-F04',
    title: 'Giáp Váy Trước Bất Đối Xứng',
    stepRefs: ['4-8'],
    decalNumbers: ['#138', '#140', '#149', '#152', '#46–52'],
    meshCount: 2,
    teardownTip: 'Bẻ nhẹ khớp bi hoặc nhấc 2 tấm váy trước khỏi khung eo để đặt nằm phẳng trên thảm. Váy trước Trái A1⑫ dán huy hiệu chữ A & ν-93 (#138, #140); Váy trước Phải A1⑪ dán RX-93 E.F.S.F. (#149, #152) và dải cảnh báo #46–52 sát khe đẩy vàng G1⑥/⑦.',
    sheetRef: 'runners_d',
    manualScanPage: 'cover',
  },
  {
    id: 'DZ-05',
    code: 'SKIRT-S05',
    title: 'Giáp Váy Hông & Sau Thruster',
    stepRefs: ['4-9'],
    decalNumbers: ['#53–58'],
    meshCount: 2,
    teardownTip: 'Xoay ngang hoặc tháo 2 cụm giáp váy hông A5⑬ để dán cặp tem tam giác đỏ ! CAUTION THRUSTER VENT (#53–56) chính giữa mảng xám phân lớp, sau đó bổ sung cặp stencil hốc thoát nhiệt #57–58 ở mép dưới giáp váy sau A4④.',
    sheetRef: 'runners_d',
    manualScanPage: 'cover',
  },
  {
    id: 'DZ-06',
    code: 'SHIN-06',
    title: 'Giáp Ống Quyển Trước Psycho-Frame',
    stepRefs: ['5-9'],
    decalNumbers: ['#59–60', '#128–135'],
    meshCount: 2,
    teardownTip: 'Rút đôi chân khỏi trục đùi G4⑫. Gập nhẹ khớp gối trượt để lộ trọn đỉnh giáp gối và sống ống quyển trước B2⑮: dán cặp chữ V đỏ-cam #128–135 ôm đỉnh gối và stencil ν-93 PSYCHO FRAME (#59–60) ngay phía trên khe cam mặt trước ống quyển.',
    sheetRef: 'runners_d',
    manualScanPage: 'cover',
  },
  {
    id: 'DZ-07',
    code: 'CALF-07',
    title: 'Má Ngoài Bắp Chân Loe Bell-Bottom',
    stepRefs: ['5-7'],
    decalNumbers: ['#61–78'],
    meshCount: 2,
    teardownTip: 'Đặt từng chân nằm nghiêng trên khăn mềm để mặt cong loe má ngoài B1⑪ hướng thẳng lên trên. Dán cụm stencil RX-93 LOND BELL (#61–70) ở phần phình giữa, tem NO STEP ▲ (#71–75) sát viền loe cổ chân và #76–78 lên nắp đẩy Vernier gót sau.',
    sheetRef: 'runners_d',
    manualScanPage: 'cover',
  },
  {
    id: 'DZ-08',
    code: 'PACK-WPN08',
    title: 'Backpack Phản Lực, Beam Rifle & Hyper Bazooka',
    stepRefs: ['6-6', '6-8', '7-4', '7-5', '8-4'],
    decalNumbers: ['#14–17', '#160–171', '#174–178', 'PE A47'],
    meshCount: 0,
    teardownTip: 'Nhấc rời Backpack, Beam Rifle và Hyper Bazooka để thao tác độc lập. Dán #14–17 lên 2 buồng đẩy Backpack (kiểm tra tấm kim loại PE A47 #5 & #A lòng chuông Vernier), #160–165 dọc ốp trắng Beam Rifle C5①/②, và #166–171, #174–178 quanh nòng trắng Bazooka D1⑥/⑮.',
    sheetRef: 'runners_d',
    manualScanPage: 'sec6_06_09',
  },
  {
    id: 'DZ-09',
    code: 'SHIELD-09',
    title: 'Khiên Chắn GK Ver.CMM',
    stepRefs: ['10-2'],
    decalNumbers: ['#139', '#147', '#172–173'],
    meshCount: 2,
    teardownTip: 'Tháo Khiên khỏi ngàm cẳng tay trái, đặt úp phẳng trên bàn. Miếng huy hiệu Kỳ Lân chữ A Amuro cỡ đại (#139) trên mặt trắng C2⑯ có diện tích màng rất lớn: bắt buộc thoa Mr. Mark Setter, lăn tăm bông từ tâm ra rìa đẩy sạch bọt khí, rồi dán #147, #172–173 dọc sống đen C3②.',
    sheetRef: 'runners_d',
    manualScanPage: 'cover',
  },
  {
    id: 'DZ-10',
    code: 'FUNNEL-10',
    title: '12× Cánh Double Fin Funnel',
    stepRefs: ['11-5'],
    decalNumbers: ['#79–127', '#153–159'],
    meshCount: 24,
    teardownTip: 'MẸO SỐNG CÒN: Dán tem cho 12 thanh Fin Funnel khi đang TÁCH RỜI TỪNG THANH (trước khi gài cứng 10 chốt chữ H G4①/② của Bước 11-7)! Trải phẳng 12 thanh để căn thẳng một đường kẻ cho dải sọc chéo đỏ-cam #153–159 và số thứ tự 01–06 (Cánh Trái) / 07–12 (Cánh Phải) (#79–127, kèm PE A47 #B ở khớp gập).',
    sheetRef: 'runners_d',
    manualScanPage: 'cover',
  },
];

function resolveMasterDecalZone(zoneId) {
  const rawInput = (zoneId != null && typeof zoneId !== 'object' && typeof zoneId !== 'boolean')
    ? safeStr(zoneId)
    : '';
  const raw = (rawInput.trim() || 'DZ-01').toUpperCase().replace(/\s+/g, '_');
  if (raw === 'ALL' || raw === 'OVERVIEW' || raw === 'MASTER' || raw === 'FULL' || raw === '0' || raw === 'DZ-00') {
    return { isAll: true, zone: null, resolvedId: 'ALL' };
  }

  const slugToId = {
    HEAD: 'DZ-01',
    TORSO: 'DZ-02',
    CHEST: 'DZ-02',
    ARMS: 'DZ-03',
    SHOULDERS: 'DZ-03',
    SHOULDERS_ARMS: 'DZ-03',
    FRONT_SKIRT: 'DZ-04',
    WAIST: 'DZ-04',
    SIDE_SKIRT: 'DZ-05',
    SHIN: 'DZ-06',
    LEGS: 'DZ-06',
    CALF: 'DZ-07',
    BACKPACK: 'DZ-08',
    WEAPONS: 'DZ-08',
    BACKPACK_WEAPONS: 'DZ-08',
    SHIELD: 'DZ-09',
    FUNNELS: 'DZ-10',
    FIN_FUNNELS: 'DZ-10',
  };

  let targetId = hasOwn(slugToId, raw) ? slugToId[raw] : raw;
  const numMatch = raw.match(/^(?:DZ[-_]?)?0?([1-9]|10)$/);
  if (numMatch) {
    targetId = `DZ-${String(numMatch[1]).padStart(2, '0')}`;
  }

  const found = MASTER_DECAL_ZONES.find(
    (z) => z.id === targetId || z.code.toUpperCase() === raw
  ) || MASTER_DECAL_ZONES[0];

  return { isAll: false, zone: found, resolvedId: found.id };
}

function masterDecalPin({ num, tx, ty, bx, by, bw = 194, code, desc, variant = 'waterslide' }) {
  const palette = variant === 'foil_warn'
    ? { bg: '#fffbeb', stroke: '#d97706', badge: '#d97706', codeFill: '#92400e', cls: 'svg-decal-callout master-decal-pin is-internal-warning' }
    : variant === 'pe_metal'
    ? { bg: '#f0f9ff', stroke: '#0284c7', badge: '#0284c7', codeFill: '#0369a1', cls: 'svg-decal-callout master-decal-pin is-pe-metal' }
    : { bg: '#fff1f2', stroke: '#e11d48', badge: '#e11d48', codeFill: '#9f1239', cls: 'svg-decal-callout master-decal-pin' };
  const bh = 30;
  const anchorX = tx < bx ? bx : (tx > bx + bw ? bx + bw : bx + bw / 2);
  const anchorY = by + bh / 2;
  const elbowX = (tx + anchorX) / 2;

  return `<g class="${palette.cls}">
    <polyline points="${tx.toFixed(1)},${ty.toFixed(1)} ${elbowX.toFixed(1)},${anchorY.toFixed(1)} ${anchorX.toFixed(1)},${anchorY.toFixed(1)}" fill="none" stroke="${palette.stroke}" stroke-width="1.35" stroke-dasharray="3.5 2"/>
    <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="7" fill="${palette.bg}" fill-opacity="0.38" stroke="${palette.stroke}" stroke-width="1.3"/>
    <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="2.6" fill="${palette.badge}"/>
    <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw}" height="${bh}" rx="4" fill="${palette.bg}" stroke="${palette.stroke}" stroke-width="1.3"/>
    <rect x="${(bx + 4).toFixed(1)}" y="${(by + 4).toFixed(1)}" width="18" height="22" rx="2.5" fill="${palette.badge}"/>
    <text x="${(bx + 13).toFixed(1)}" y="${(by + 18.5).toFixed(1)}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.4" font-weight="900" fill="#ffffff">${esc(num)}</text>
    <text x="${(bx + 27).toFixed(1)}" y="${(by + 13.5).toFixed(1)}" font-family="ui-monospace,monospace" font-size="9" font-weight="900" fill="${palette.codeFill}">${esc(trunc(code, 27))}</text>
    <text x="${(bx + 27).toFixed(1)}" y="${(by + 24.5).toFixed(1)}" font-family="system-ui,sans-serif" font-size="8.1" font-weight="700" fill="#1e293b">${esc(trunc(desc, 30))}</text>
  </g>`;
}

function drawMasterZoneDivider(x) {
  return `<line x1="${x}" y1="40" x2="${x}" y2="246" stroke="#94a3b8" stroke-width="1.1" stroke-dasharray="5 3"/>`;
}

function drawMasterDecalZoneScene(resolvedId, uid, rm) {
  if (resolvedId === 'ALL') {
    const leftStations = [
      { id: 'DZ-01', label: 'Đầu & Lõi Mắt', ids: '#179–181', meshes: 4, by: 46, tx: 340, ty: 68 },
      { id: 'DZ-02', label: 'Giáp Ngực LOND BELL', ids: '#147–150,#1–13', meshes: 2, by: 86, tx: 330, ty: 98 },
      { id: 'DZ-03', label: 'Vai GK & Cánh Tay', ids: '#136–137,#18–45', meshes: 4, by: 126, tx: 296, ty: 96 },
      { id: 'DZ-04', label: 'Váy Trước Bất Đối Xứng', ids: '#138,#149,#46–52', meshes: 2, by: 166, tx: 326, ty: 136 },
      { id: 'DZ-06', label: 'Ống Quyển Psycho', ids: '#59–60,#128–135', meshes: 2, by: 206, tx: 322, ty: 184 },
    ];
    const rightStations = [
      { id: 'DZ-10', label: '12× Double Fin Funnel', ids: '#79–127,#153–159', meshes: 24, by: 46, tx: 416, ty: 78 },
      { id: 'DZ-08', label: 'Backpack & Vũ Khí', ids: '#14–17,#160–178', meshes: 0, by: 86, tx: 368, ty: 94 },
      { id: 'DZ-09', label: 'Khiên Chắn GK', ids: '#139,#147,#172', meshes: 2, by: 126, tx: 392, ty: 128 },
      { id: 'DZ-05', label: 'Váy Hông & Váy Sau', ids: '#53–58', meshes: 2, by: 166, tx: 360, ty: 138 },
      { id: 'DZ-07', label: 'Má Ngoài Chân Loe', ids: '#61–78', meshes: 2, by: 206, tx: 366, ty: 194 },
    ];

    const renderIdxCard = (st, side) => {
      const bx = side === 'L' ? 14 : 472;
      const bw = 194;
      const bh = 32;
      const ax = side === 'L' ? bx + bw : bx;
      const ay = st.by + bh / 2;
      return `<g class="svg-decal-callout master-zone-index-pin" data-zone-ref="${esc(st.id)}">
        <line x1="${ax}" y1="${ay}" x2="${st.tx}" y2="${st.ty}" stroke="#e11d48" stroke-width="1.15" stroke-dasharray="3 2"/>
        <circle cx="${st.tx}" cy="${st.ty}" r="3.2" fill="#e11d48" stroke="#ffffff" stroke-width="0.9"/>
        <rect x="${bx}" y="${st.by}" width="${bw}" height="${bh}" rx="4" fill="#ffffff" stroke="#0f172a" stroke-width="1.15"/>
        <rect x="${bx + 4}" y="${st.by + 4}" width="44" height="24" rx="2.5" fill="#0f172a"/>
        <text x="${bx + 26}" y="${st.by + 19.2}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9" font-weight="900" fill="#fde047">${esc(st.id)}</text>
        <text x="${bx + 54}" y="${st.by + 13.8}" font-family="system-ui,sans-serif" font-size="8.4" font-weight="800" fill="#0f172a">${esc(trunc(st.label, 22))}</text>
        <text x="${bx + 54}" y="${st.by + 25}" font-family="ui-monospace,monospace" font-size="7.7" font-weight="800" fill="#be123c">${esc(st.ids)} • ${st.meshes}m</text>
      </g>`;
    };

    return `
      <!-- Center RX-93 Double Fin Funnel Full-Body Silhouette -->
      <g stroke="#0f172a" stroke-width="1.25" stroke-linejoin="round">
        <!-- Double Fin Funnel Wings (Left 6 + Right 6) -->
        <polygon points="250,52 288,58 296,158 258,150" fill="url(#gWhite_${uid})"/>
        <polygon points="430,52 392,58 384,158 422,150" fill="url(#gWhite_${uid})"/>
        <line x1="264" y1="54" x2="270" y2="152" stroke="#64748b" stroke-width="0.9"/>
        <line x1="276" y1="56" x2="282" y2="154" stroke="#64748b" stroke-width="0.9"/>
        <line x1="416" y1="54" x2="410" y2="152" stroke="#64748b" stroke-width="0.9"/>
        <line x1="404" y1="56" x2="398" y2="154" stroke="#64748b" stroke-width="0.9"/>
        <!-- Head & V-Fin -->
        <polygon points="340,62 320,48 334,64 346,64 360,48" fill="url(#gGold_${uid})"/>
        <rect x="331" y="61" width="18" height="16" rx="4" fill="url(#gWhite_${uid})"/>
        <!-- Shoulders & Arms -->
        <polygon points="286,84 316,78 316,104 284,100" fill="url(#gWhite_${uid})"/>
        <polygon points="394,84 364,78 364,104 396,100" fill="url(#gWhite_${uid})"/>
        <rect x="290" y="102" width="16" height="42" rx="3" fill="url(#gWhite_${uid})"/>
        <rect x="374" y="102" width="16" height="42" rx="3" fill="url(#gWhite_${uid})"/>
        <!-- GK Shield -->
        <polygon points="384,96 410,102 404,166 390,174 380,156" fill="url(#gWhite_${uid})"/>
        <!-- Navy Chest & Cockpit -->
        <polygon points="316,80 364,80 360,118 320,118" fill="url(#gNavy_${uid})"/>
        <rect x="335" y="92" width="10" height="16" rx="1.5" fill="url(#gRed_${uid})"/>
        <!-- Asymmetric Front & Side Skirts -->
        <polygon points="314,120 338,120 336,154 310,150" fill="url(#gWhite_${uid})"/>
        <polygon points="342,120 366,120 370,150 344,154" fill="url(#gWhite_${uid})"/>
        <!-- Legs & Bell-Bottom Calves -->
        <polygon points="316,156 334,156 338,224 308,228" fill="url(#gWhite_${uid})"/>
        <polygon points="346,156 364,156 372,228 342,224" fill="url(#gWhite_${uid})"/>
        <polygon points="306,228 338,228 340,238 302,238" fill="url(#gNavy_${uid})"/>
        <polygon points="342,228 374,228 378,238 340,238" fill="url(#gNavy_${uid})"/>
      </g>
      ${leftStations.map((st) => renderIdxCard(st, 'L')).join('\n      ')}
      ${rightStations.map((st) => renderIdxCard(st, 'R')).join('\n      ')}
    `;
  }

  switch (resolvedId) {
    case 'DZ-01':
      return `
        ${drawMasterZoneDivider(336)}
        ${panelBadge(16, 42, 'A. Lõi mắt kép G5⑥ (Bước 1-1)')}
        ${panelBadge(348, 42, 'B. Đỉnh mũ A1⑨ & Sừng V-Fin (Bước 1-3)')}
        <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
          <path d="M 222 128 L 274 128 L 270 146 L 257 149 L 255 182 L 241 182 L 239 149 L 226 146 Z" fill="url(#gEmerald_${uid})"/>
          <polygon points="228,133 244,136 242,143 229,140" fill="#0f172a"/>
          <polygon points="268,133 252,136 254,143 267,140" fill="#0f172a"/>
        </g>
        ${calloutPill(248, 214, 'G5', '6', 1, rm)}
        ${masterDecalPin({ num: 1, tx: 248, ty: 136, bx: 16, by: 76, bw: 196, code: '#181 (FOIL LÕI KÍN)', desc: 'Dán ngay Bước 1-1 trước đóng mũ!', variant: 'foil_warn' })}

        <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
          <polygon points="508,132 438,94 484,138 508,142 532,138 578,94" fill="url(#gGold_${uid})"/>
          <path d="M 468 136 Q 508 110 548 136 L 556 184 L 528 198 L 488 198 L 460 184 Z" fill="url(#gWhite_${uid})"/>
          <rect x="498" y="114" width="20" height="24" rx="3" fill="url(#gWhite_${uid})"/>
          <rect x="502" y="118" width="12" height="7" rx="1" fill="url(#gEmerald_${uid})"/>
        </g>
        ${calloutPill(508, 224, 'A1', '9', 1, rm)}
        ${masterDecalPin({ num: 2, tx: 504, ty: 121, bx: 348, by: 62, bw: 152, code: '#179', desc: 'Cam trán trước A1⑨' })}
        ${masterDecalPin({ num: 3, tx: 522, ty: 122, bx: 510, by: 62, bw: 154, code: '#180', desc: 'Cam gáy sau A1⑨' })}
      `;

    case 'DZ-02':
      return `
        ${panelBadge(248, 42, 'Mặt trước Giáp Ngực Midnight Navy A2⑮ / A2⑯')}
        <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
          <polygon points="256,82 326,76 326,184 268,192 248,146" fill="url(#gNavy_${uid})"/>
          <polygon points="424,82 354,76 354,184 412,192 432,146" fill="url(#gNavy_${uid})"/>
          <rect x="326" y="78" width="28" height="114" rx="3" fill="url(#gWhite_${uid})"/>
          <polygon points="329,112 351,112 348,158 332,158" fill="url(#gRed_${uid})"/>
          <rect x="270" y="132" width="42" height="18" rx="2" fill="url(#gGold_${uid})"/>
          <rect x="368" y="132" width="42" height="18" rx="2" fill="url(#gGold_${uid})"/>
        </g>
        ${calloutPill(288, 222, 'A2', '15', 1, rm)}
        ${calloutPill(392, 222, 'A2', '16', 1, rm)}
        ${masterDecalPin({ num: 1, tx: 290, ty: 108, bx: 18, by: 68, bw: 204, code: '#147, #149', desc: 'RX-93 LOND BELL ngực trái A2⑮' })}
        ${masterDecalPin({ num: 2, tx: 390, ty: 108, bx: 458, by: 68, bw: 204, code: '#148, #150', desc: 'E.F.S.F. UNIT 01 ngực phải A2⑯' })}
        ${masterDecalPin({ num: 3, tx: 282, ty: 168, bx: 18, by: 162, bw: 204, code: '#1–6', desc: 'Micro-caution vát sườn trái' })}
        ${masterDecalPin({ num: 4, tx: 398, ty: 168, bx: 458, by: 162, bw: 204, code: '#7–13', desc: 'Caution khoang lái & sườn phải' })}
      `;

    case 'DZ-03':
      return `
        ${drawMasterZoneDivider(340)}
        ${panelBadge(16, 42, 'A. Vai Trái A5⑨ & Cẳng tay Trái')}
        ${panelBadge(352, 42, 'B. Vai Phải A5⑦ & Cẳng tay Phải')}
        <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
          <polygon points="222,86 292,76 306,124 226,130" fill="url(#gWhite_${uid})"/>
          <polygon points="292,76 314,90 306,124" fill="url(#gNavy_${uid})"/>
          <rect x="242" y="144" width="44" height="58" rx="4" fill="url(#gWhite_${uid})"/>
          <rect x="232" y="150" width="12" height="44" rx="2" fill="url(#gNavy_${uid})"/>
        </g>
        ${calloutPill(264, 224, 'A5', '9', 1, rm)}
        ${masterDecalPin({ num: 1, tx: 262, ty: 104, bx: 16, by: 68, bw: 196, code: '#136–137', desc: 'Huy hiệu "A" Amuro vai trái T/S' })}
        ${masterDecalPin({ num: 2, tx: 264, ty: 172, bx: 16, by: 162, bw: 196, code: '#26–35', desc: 'Stencil bao kiếm & cẳng tay L' })}

        <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
          <polygon points="458,86 388,76 374,124 454,130" fill="url(#gWhite_${uid})"/>
          <polygon points="388,76 366,90 374,124" fill="url(#gNavy_${uid})"/>
          <rect x="394" y="144" width="44" height="58" rx="4" fill="url(#gWhite_${uid})"/>
        </g>
        ${calloutPill(416, 224, 'A5', '7', 1, rm)}
        ${masterDecalPin({ num: 3, tx: 418, ty: 104, bx: 468, by: 68, bw: 196, code: '#148, #151', desc: 'E.F.S.F. AE•01 vai phải T/S' })}
        ${masterDecalPin({ num: 4, tx: 416, ty: 172, bx: 468, by: 162, bw: 196, code: '#18–25, #36–45', desc: 'Micro-caution viền vai & tay R' })}
      `;

    case 'DZ-04':
      return `
        ${panelBadge(234, 42, 'Giáp Váy Trước Bất Đối Xứng GK A1⑫ (L) & A1⑪ (R)')}
        <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
          <polygon points="248,84 316,84 312,196 242,186" fill="url(#gWhite_${uid})"/>
          <polygon points="318,80 362,80 356,192 324,192" fill="url(#gNavy_${uid})"/>
          <polygon points="332,118 348,118 340,142" fill="url(#gGold_${uid})"/>
          <polygon points="364,84 432,84 438,186 368,196" fill="url(#gWhite_${uid})"/>
          <rect x="380" y="152" width="40" height="16" rx="2" fill="url(#gGold_${uid})"/>
        </g>
        ${calloutPill(282, 224, 'A1', '12', 1, rm)}
        ${calloutPill(398, 224, 'A1', '11', 1, rm)}
        ${masterDecalPin({ num: 1, tx: 282, ty: 118, bx: 18, by: 68, bw: 202, code: '#138, #140', desc: 'Huy hiệu "A" & ν-93 váy trái' })}
        ${masterDecalPin({ num: 2, tx: 398, ty: 118, bx: 460, by: 68, bw: 202, code: '#149, #152', desc: 'RX-93 E.F.S.F. váy phải A1⑪' })}
        ${masterDecalPin({ num: 3, tx: 280, ty: 176, bx: 18, by: 162, bw: 202, code: '#46–49', desc: 'Caution mép dưới váy trước trái' })}
        ${masterDecalPin({ num: 4, tx: 400, ty: 176, bx: 460, by: 162, bw: 202, code: '#50–52', desc: 'Hazard khe đẩy vàng váy phải' })}
      `;

    case 'DZ-05':
      return `
        ${drawMasterZoneDivider(340)}
        ${panelBadge(16, 42, 'A. Cặp Giáp Váy Hông A5⑬ ×2')}
        ${panelBadge(352, 42, 'B. Giáp Váy Sau Lớn A4④')}
        <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
          <polygon points="228,96 296,90 304,186 222,182" fill="url(#gFrame_${uid})"/>
          <rect x="242" y="118" width="42" height="24" rx="3" fill="url(#gWhite_${uid})"/>
          <rect x="246" y="156" width="34" height="12" rx="2" fill="url(#gGold_${uid})"/>
        </g>
        ${calloutPill(264, 222, 'A5', '13', 2, rm)}
        ${masterDecalPin({ num: 1, tx: 263, ty: 130, bx: 16, by: 92, bw: 196, code: '#53–56', desc: '! CAUTION THRUSTER váy hông ×2' })}

        <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
          <polygon points="372,88 416,88 414,194 366,186" fill="url(#gNavy_${uid})"/>
          <polygon points="424,88 468,88 474,186 426,194" fill="url(#gNavy_${uid})"/>
          <rect x="380" y="168" width="24" height="10" rx="1.5" fill="url(#gGold_${uid})"/>
          <rect x="436" y="168" width="24" height="10" rx="1.5" fill="url(#gGold_${uid})"/>
        </g>
        ${calloutPill(420, 222, 'A4', '4', 1, rm)}
        ${masterDecalPin({ num: 2, tx: 448, ty: 164, bx: 468, by: 92, bw: 196, code: '#57–58', desc: 'Stencil thoát nhiệt giáp váy sau' })}
      `;

    case 'DZ-06':
      return `
        ${panelBadge(228, 42, 'Đôi Giáp Gối Trượt & Sống Ống Quyển Trước B2⑮')}
        <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
          <!-- Left Shin -->
          <polygon points="274,76 312,76 318,118 268,118" fill="url(#gWhite_${uid})"/>
          <polygon points="268,120 318,120 312,204 274,204" fill="url(#gFrame_${uid})"/>
          <rect x="286" y="140" width="14" height="36" rx="2" fill="url(#gGold_${uid})"/>
          <!-- Right Shin -->
          <polygon points="368,76 406,76 412,118 362,118" fill="url(#gWhite_${uid})"/>
          <polygon points="362,120 412,120 406,204 368,204" fill="url(#gFrame_${uid})"/>
          <rect x="380" y="140" width="14" height="36" rx="2" fill="url(#gGold_${uid})"/>
        </g>
        ${calloutPill(340, 226, 'B2', '15', 2, rm)}
        ${masterDecalPin({ num: 1, tx: 293, ty: 98, bx: 18, by: 76, bw: 210, code: '#128–135', desc: 'Chữ V đỏ-cam đỉnh gối trượt L/R' })}
        ${masterDecalPin({ num: 2, tx: 387, ty: 152, bx: 452, by: 132, bw: 210, code: '#59–60', desc: 'ν-93 PSYCHO FRAME ống quyển L/R' })}
      `;

    case 'DZ-07':
      return `
        ${panelBadge(228, 42, 'Má Ngoài Bắp Chân Loe Bell-Bottom B1⑪ & Gót Vernier')}
        <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
          <polygon points="286,78 364,82 392,196 266,202 272,132" fill="url(#gWhite_${uid})"/>
          <polygon points="364,104 410,118 416,184 388,188" fill="url(#gFrame_${uid})"/>
          <rect x="292" y="176" width="76" height="10" rx="2" fill="url(#gGold_${uid})"/>
        </g>
        ${calloutPill(340, 226, 'B1', '11', 2, rm)}
        ${masterDecalPin({ num: 1, tx: 322, ty: 124, bx: 18, by: 68, bw: 212, code: '#61–70', desc: 'RX-93 LOND BELL má ngoài B1⑪ ×2' })}
        ${masterDecalPin({ num: 2, tx: 314, ty: 182, bx: 18, by: 164, bw: 212, code: '#71–75', desc: 'NO STEP ▲ HIGH OUTPUT viền loe' })}
        ${masterDecalPin({ num: 3, tx: 396, ty: 152, bx: 454, by: 118, bw: 208, code: '#76–78', desc: 'Vạch kỹ thuật nắp Vernier gót sau' })}
      `;

    case 'DZ-08':
      return `
        ${drawMasterZoneDivider(228)}
        ${drawMasterZoneDivider(452)}
        ${panelBadge(16, 42, 'A. Backpack & Vernier')}
        ${panelBadge(238, 42, 'B. Súng Beam Rifle')}
        ${panelBadge(462, 42, 'C. New Hyper Bazooka')}
        <!-- Col 1: Backpack -->
        <g stroke="#0f172a" stroke-width="1.35" stroke-linejoin="round">
          <rect x="74" y="96" width="88" height="64" rx="5" fill="url(#gNavy_${uid})"/>
          <circle cx="94" cy="168" r="11" fill="url(#gFrame_${uid})"/>
          <circle cx="142" cy="168" r="11" fill="url(#gFrame_${uid})"/>
        </g>
        ${masterDecalPin({ num: 1, tx: 118, ty: 116, bx: 16, by: 60, bw: 200, code: '#14–17', desc: 'Stencil buồng đẩy Backpack' })}
        ${masterDecalPin({ num: 2, tx: 118, ty: 168, bx: 16, by: 200, bw: 200, code: 'PE A47 (#5, #A)', desc: 'Lưới kim loại & lòng Vernier', variant: 'pe_metal' })}

        <!-- Col 2: Beam Rifle -->
        <g stroke="#0f172a" stroke-width="1.35" stroke-linejoin="round">
          <polygon points="248,128 430,124 434,142 320,148 302,168 286,168 292,146 248,144" fill="url(#gWhite_${uid})"/>
          <rect x="276" y="116" width="76" height="12" rx="2" fill="url(#gNavy_${uid})"/>
        </g>
        ${calloutPill(340, 88, 'C5', '1', 1, rm)}
        ${masterDecalPin({ num: 3, tx: 344, ty: 134, bx: 238, by: 200, bw: 204, code: '#160–165', desc: 'Ốp thân trắng & bình E-Pac Rifle' })}

        <!-- Col 3: Hyper Bazooka -->
        <g stroke="#0f172a" stroke-width="1.35" stroke-linejoin="round">
          <rect x="470" y="124" width="166" height="20" rx="3" fill="url(#gWhite_${uid})"/>
          <polygon points="632,118 654,114 654,154 632,150" fill="url(#gFrame_${uid})"/>
          <rect x="524" y="144" width="24" height="24" rx="2" fill="url(#gNavy_${uid})"/>
        </g>
        ${calloutPill(560, 88, 'D2', '9', 1, rm)}
        ${masterDecalPin({ num: 4, tx: 556, ty: 134, bx: 460, by: 200, bw: 204, code: '#166–171, #174–178', desc: 'Nòng trắng kéo dài & loa Bazooka' })}
      `;

    case 'DZ-09':
      return `
        ${panelBadge(238, 42, 'Khiên Chắn GK Ver.CMM (Mặt ngoài C2⑯ & Sống C3②)')}
        <g stroke="#0f172a" stroke-width="1.45" stroke-linejoin="round">
          <polygon points="292,68 388,68 402,134 368,214 312,214 278,134" fill="url(#gWhite_${uid})"/>
          <polygon points="318,128 362,128 354,208 326,208" fill="url(#gNavy_${uid})"/>
          <polygon points="326,86 356,96 336,118 320,104" fill="url(#gRed_${uid})"/>
        </g>
        ${calloutPill(340, 232, 'C2', '16', 1, rm)}
        ${masterDecalPin({ num: 1, tx: 340, ty: 102, bx: 18, by: 76, bw: 214, code: '#139', desc: 'Kỳ Lân "A" Amuro cỡ đại trên C2⑯' })}
        ${masterDecalPin({ num: 2, tx: 340, ty: 166, bx: 448, by: 134, bw: 214, code: '#147, #172–173', desc: 'E.F.S.F. LOND BELL AE•93 sống C3②' })}
      `;

    case 'DZ-10':
    default:
      return `
        ${drawMasterZoneDivider(414)}
        ${panelBadge(16, 42, 'A. Trải phẳng từng thanh Fin Funnel (×12)')}
        ${panelBadge(426, 42, 'B. Đánh số 2 Cánh 01–06 (L) & 07–12 (R)')}
        <g stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round">
          <rect x="38" y="118" width="152" height="32" rx="3" fill="url(#gWhite_${uid})"/>
          <rect x="192" y="114" width="28" height="40" rx="3" fill="url(#gGold_${uid})"/>
          <rect x="222" y="118" width="166" height="32" rx="3" fill="url(#gWhite_${uid})"/>
          <polygon points="96,118 124,118 106,150 78,150" fill="url(#gRed_${uid})"/>
          <polygon points="134,118 150,118 132,150 116,150" fill="url(#gRed_${uid})"/>
        </g>
        ${masterDecalPin({ num: 1, tx: 118, ty: 126, bx: 16, by: 62, bw: 186, code: '#153–159', desc: 'Sọc chéo đỏ-cam Ver.Ka ×24 mặt' })}
        ${masterDecalPin({ num: 2, tx: 286, ty: 126, bx: 212, by: 62, bw: 190, code: '#79–102', desc: 'Số hiệu 01–06 (L) & 07–12 (R)' })}
        ${masterDecalPin({ num: 3, tx: 206, ty: 148, bx: 88, by: 196, bw: 236, code: '#103–127 (+PE A47 #B)', desc: 'Stencil AE•FUNNEL & ốp kim loại khớp gập' })}

        <!-- Right Wing Index Map (01-06 Left & 07-12 Right) -->
        <g stroke="#0f172a" stroke-width="1.1">
          ${[0, 1, 2, 3, 4, 5].map((i) => {
            const lx = 434 + i * 16;
            const ly = 72 + i * 5;
            const rx = 556 + i * 16;
            const ry = 72 + i * 5;
            return `<rect x="${lx}" y="${ly}" width="13" height="96" rx="2" fill="#ffffff"/>
              <text x="${lx + 6.5}" y="${ly + 14}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7.2" font-weight="900" fill="#be123c">0${i + 1}</text>
              <rect x="${rx}" y="${ry}" width="13" height="96" rx="2" fill="#ffffff"/>
              <text x="${rx + 6.5}" y="${ry + 14}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7.2" font-weight="900" fill="#0369a1">${String(i + 7).padStart(2, '0')}</text>`;
          }).join('\n          ')}
        </g>
        <rect x="428" y="198" width="232" height="28" rx="4" fill="#fffbeb" stroke="#d97706" stroke-width="1.3"/>
        <text x="544" y="215.5" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.4" font-weight="900" fill="#92400e">⚠ DÁN RỜI 12 THANH TRƯỚC KHI KẸP G4①/②</text>
      `;
  }
}

export function renderMasterDecalBlueprintSVG(zoneId = 'DZ-01', runnersMeta = {}) {
  const rm = asObj(runnersMeta);
  const { isAll, zone, resolvedId } = resolveMasterDecalZone(zoneId);
  const uid = `mdz_${resolvedId.replace(/[^A-Z0-9]/g, '')}_${hashUid(resolvedId)}`;

  const headerId = isAll ? 'DZ-ALL' : zone.id;
  const headerCode = isAll ? 'MASTER-10' : zone.code;
  const headerTitle = isAll
    ? 'Tổng Quan 10 Trạm Dán Decal Nước 1 Lượt (RX-93 GK)'
    : zone.title;
  const rightCounter = isAll
    ? '10 TRẠM • 44 MESH 3D'
    : `TỜ #1–181 • ${zone.meshCount} MESH 3D`;
  const tipText = isAll
    ? 'Lắp thô xong 96 bước (riêng #181 dán ở 1-1) → Tách 10 cụm lớn theo sơ đồ trên để dán tem nước đồng loạt 1 mẻ & phủ Topcoat.'
    : zone.teardownTip;
  const stepsLabel = isAll
    ? 'BƯỚC: 1-1 .. 12-3'
    : `BƯỚC: ${zone.stepRefs.join(', ')}`;
  const decalNumsSummary = isAll
    ? '#1–#181 + PE A47'
    : (isArr(zone.decalNumbers) ? zone.decalNumbers.join(', ') : safeStr(zone.decalNumbers));

  // Dynamic Strip 1 width budget so left teardown tip never collides with right-anchored stepsLabel
  const stepsEstW = Math.ceil(stepsLabel.length * 5.4);
  const availTipPx = Math.max(180, 664 - 100 - stepsEstW - 32);
  const fittedTipText = truncToPx(tipText, availTipPx, 7.9);

  const sceneSVG = drawMasterDecalZoneScene(resolvedId, uid, rm);

  return `<svg xmlns="http://www.w3.org/2000/svg" class="master-decal-blueprint-svg" data-decal-zone="${esc(resolvedId)}" viewBox="0 0 680 320" width="100%" role="img" aria-label="${esc(`Sơ đồ dán Decal trạm ${headerId}: ${headerTitle} (${decalNumsSummary})`)}">
  ${commonDefs(uid)}
  <rect x="0" y="0" width="680" height="320" rx="6" fill="#f8fafc"/>
  <rect x="4" y="4" width="672" height="312" rx="4" fill="url(#bpGrid_${uid})" stroke="#0f172a" stroke-width="1.8"/>

  <!-- Top Master Decal Blueprint Header -->
  <rect x="4" y="4" width="672" height="32" rx="3" fill="#ffffff" stroke="#0f172a" stroke-width="1.4"/>
  <rect x="8" y="9" width="58" height="22" rx="2.5" fill="#0f172a"/>
  <text x="37" y="23.5" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="900" fill="#fde047">${esc(headerId)}</text>
  <rect x="70" y="9" width="84" height="22" rx="2.5" fill="#334155"/>
  <text x="112" y="23.2" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.5" font-weight="800" fill="#e2e8f0">${esc(headerCode)}</text>
  <text x="162" y="23.5" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#0f172a">${esc(trunc(headerTitle, 40))}</text>

  <rect x="502" y="10" width="168" height="20" rx="4" fill="#fff1f2" stroke="#e11d48" stroke-width="1.2"/>
  <text x="586" y="23.2" text-anchor="middle" font-family="ui-monospace,monospace" font-size="8.6" font-weight="900" fill="#9f1239">${esc(rightCounter)}</text>

  <!-- Technical Subassembly Silhouette & Numbered Decal Placement Pins -->
  <g>${sceneSVG}</g>

  <!-- Strip 1: Partial-Teardown Guidance & Step References -->
  <rect x="8" y="252" width="664" height="28" rx="3.5" fill="#fffbeb" stroke="#d97706" stroke-width="1.2"/>
  <rect x="12" y="256" width="82" height="20" rx="2.5" fill="#d97706"/>
  <text x="53" y="269.2" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.2" font-weight="900" fill="#ffffff">MẸO THÁO CỤM</text>
  <text x="100" y="269.2" font-family="system-ui,sans-serif" font-size="7.9" font-weight="700" fill="#78350f">${esc(fittedTipText)}</text>
  <text x="664" y="269.2" text-anchor="end" font-family="ui-monospace,monospace" font-size="8.0" font-weight="900" fill="#92400e">${esc(stepsLabel)}</text>

  <!-- Strip 2: Waterslide Mark Setter / Mark Softer / Topcoat Standard Process -->
  <rect x="8" y="284" width="664" height="28" rx="3.5" fill="#0f172a"/>
  <text x="16" y="301.2" font-family="system-ui,sans-serif" font-size="7.5" font-weight="800" fill="#f8fafc">TEM NƯỚC: ① Ngâm ấm 15s ▸ ② Mark Setter ▸ ③ Lăn tăm bông từ tâm ▸ ④ Mark Softer ôm gờ ▸ ⑤ Topcoat</text>
  <text x="662" y="301.2" text-anchor="end" font-family="ui-monospace,monospace" font-size="7.8" font-weight="800" fill="#fde047">${esc(trunc(decalNumsSummary, 20))}</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// 8. EXPORT 7 & 8: 40-Item Runner Visual Crop Dictionary & Visual Card SVG
// ---------------------------------------------------------------------------

export const RUNNER_VISUAL_CROPS = {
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
  DECAL: { code: 'DECAL', label: 'Tờ Decal Nước 1–181', category: 'accessory', sheet: 'runners_d', sheetW: 655, sheetH: 864, x: 30, y: 426, w: 240, h: 286, xPct: 4.58, yPct: 49.31, wPct: 36.64, hPct: 33.1, note: 'Trang 4 H3-C1 • Tờ Decal nước Water-slide GK & sticker mắt kim loại (#1–#181)' },
};

const RUNNER_FALLBACK_PARTS = {
  A1: { totalPieces: 24, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['12', 1], ['13', 1], ['14', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1], ['19', 1], ['20', 1], ['21', 1], ['22', 1], ['23', 1], ['24', 1], ['25', 1]] },
  A2: { totalPieces: 17, parts: [['1', 1], ['2', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['12', 1], ['13', 1], ['14', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1]] },
  A3: { totalPieces: 29, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 2], ['9', 1], ['10', 1], ['11', 1], ['12', 1], ['13', 1], ['14', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1], ['19', 1], ['20', 1], ['21', 1], ['22', 1], ['23', 1], ['24', 1], ['25', 1], ['26', 1], ['27', 1], ['28', 1]] },
  A4: { totalPieces: 21, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['13', 1], ['14', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1], ['19', 1], ['20', 1], ['21', 1], ['22', 1]] },
  A5: { totalPieces: 34, parts: [['1', 2], ['2', 2], ['3', 2], ['4', 4], ['5', 4], ['7', 2], ['8', 2], ['9', 2], ['10', 2], ['11', 2], ['12', 2], ['13', 2], ['14', 2], ['15', 2], ['16', 2]] },
  A6: { totalPieces: 18, parts: [['1', 4], ['2', 1], ['3', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 2], ['10', 1], ['11', 2], ['12', 2], ['13', 2]] },
  A7: { totalPieces: 11, parts: [['2', 1], ['3', 1], ['4', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['17', 1], ['18', 1]] },
  A8: { totalPieces: 32, parts: [['1', 2], ['2', 2], ['3', 2], ['4', 2], ['5', 2], ['6', 2], ['8', 2], ['9', 2], ['10', 2], ['11', 2], ['12', 2], ['13', 2], ['14', 2], ['15', 2], ['16', 2], ['17', 2]] },
  A9: { totalPieces: 15, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['12', 1], ['15', 1], ['16', 1], ['19', 1]] },
  B1: { totalPieces: 36, parts: [['1', 2], ['2', 2], ['3', 2], ['4', 2], ['5', 2], ['6', 2], ['7', 2], ['8', 2], ['9', 2], ['10', 2], ['11', 2], ['12', 2], ['13', 2], ['15', 2], ['16', 2], ['18', 2], ['19', 2], ['20', 2]] },
  B2: { totalPieces: 48, parts: [['1', 4], ['2', 2], ['3', 2], ['4', 2], ['5', 4], ['6', 2], ['7', 2], ['8', 2], ['9', 2], ['10', 2], ['11', 2], ['12', 2], ['13', 2], ['14', 2], ['15', 2], ['16', 2], ['17', 2], ['18', 2], ['19', 4], ['20', 2], ['21', 2]] },
  B3: { totalPieces: 28, parts: [['1', 4], ['2', 2], ['3', 2], ['5', 2], ['6', 2], ['7', 2], ['8', 2], ['9', 2], ['10', 2], ['11', 2], ['12', 2], ['13', 2], ['14', 2]] },
  B4: { totalPieces: 24, parts: [['1', 2], ['2', 2], ['3', 2], ['5', 2], ['6', 2], ['7', 2], ['8', 2], ['9', 2], ['10', 2], ['11', 2], ['12', 2], ['13', 2]] },
  C1: { totalPieces: 4, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1]] },
  C2: { totalPieces: 18, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['12', 1], ['13', 1], ['14', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1]] },
  C3: { totalPieces: 8, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1]] },
  C4: { totalPieces: 27, parts: [['1', 1], ['2', 2], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 2], ['12', 1], ['13', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1], ['19', 1], ['20', 1], ['21', 1], ['22', 1], ['23', 1], ['24', 1], ['25', 1], ['26', 1]] },
  C5: { totalPieces: 25, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['12', 1], ['13', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1], ['19', 1], ['20', 2], ['21', 1], ['22', 1], ['23', 1], ['24', 1], ['25', 1]] },
  C6: { totalPieces: 21, parts: [['1', 2], ['2', 1], ['3', 6], ['4', 6], ['5', 6]] },
  D1: { totalPieces: 17, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['13', 1], ['14', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1]] },
  D2: { totalPieces: 20, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 2], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['12', 1], ['13', 1], ['14', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1], ['19', 1]] },
  D3: { totalPieces: 11, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1]] },
  E1: { totalPieces: 24, parts: [['1', 24]] },
  E2: { totalPieces: 96, parts: [['1', 48], ['2', 24], ['3', 24]] },
  E3: { totalPieces: 84, parts: [['1', 24], ['2', 12], ['3', 12], ['4', 12], ['5', 12], ['6', 12]] },
  E4: { totalPieces: 80, parts: [['1', 4], ['2', 2], ['3', 2], ['4', 4], ['5', 24], ['6', 12], ['7', 24], ['8', 4], ['9', 2], ['11', 2]] },
  E5: { totalPieces: 40, parts: [['1', 24], ['2', 2], ['3', 2], ['4', 2], ['5', 2], ['6', 2], ['7', 2], ['8', 2], ['9', 2]] },
  E6: { totalPieces: 36, parts: [['1', 24], ['2', 12]] },
  F1: { totalPieces: 9, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1]] },
  F2: { totalPieces: 6, parts: [['1', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1]] },
  F3: { totalPieces: 10, parts: [['1', 6], ['2', 2], ['3', 2]] },
  G1: { totalPieces: 45, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['12', 2], ['13', 1], ['14', 1], ['15', 1], ['16', 1], ['17', 1], ['18', 1], ['19', 2], ['20', 2], ['21', 1], ['22', 1], ['23', 1], ['24', 2], ['25', 1], ['26', 1], ['27', 1], ['28', 2], ['29', 1], ['30', 1], ['31', 1], ['32', 1], ['33', 1], ['34', 4], ['35', 1], ['36', 1], ['37', 1]] },
  G2: { totalPieces: 44, parts: [['1', 4], ['2', 2], ['3', 2], ['4', 2], ['5', 2], ['6', 4], ['7', 4], ['8', 2], ['9', 2], ['10', 2], ['11', 2], ['12', 2], ['15', 2], ['16', 2], ['17', 2], ['18', 4], ['19', 2], ['20', 2]] },
  G3: { totalPieces: 23, parts: [['1', 2], ['2', 1], ['3', 1], ['4', 2], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['10', 1], ['11', 1], ['12', 1], ['13', 2], ['14', 2], ['15', 4], ['16', 2]] },
  G4: { totalPieces: 30, parts: [['1', 5], ['2', 5], ['4', 2], ['5', 2], ['6', 1], ['7', 2], ['8', 1], ['9', 2], ['10', 2], ['11', 2], ['12', 2], ['13', 4]] },
  G5: { totalPieces: 15, parts: [['1', 2], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 2], ['8', 2], ['9', 4]] },
  G6: { totalPieces: 7, parts: [['1', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1]] },
};

function extractRunnerPartsFromKit(normCode, kitData) {
  const kit = asObj(kitData);
  const sections = asArr(ownProp(kit, 'sections', null));
  if (sections.length > 0) {
    const counts = new Map();
    let totalPieces = 0;
    for (const sec of sections) {
      if (!sec || typeof sec !== 'object' || isArr(sec)) continue;
      const steps = asArr(ownProp(sec, 'steps', null));
      for (const st of steps) {
        if (!st || typeof st !== 'object' || isArr(st)) continue;
        const parts = asArr(ownProp(st, 'parts', null));
        for (const p of parts) {
          if (!isValidPartInput(p)) continue;
          const np = normalizePart(p);
          if (np.runner === normCode && np.part) {
            counts.set(np.part, (counts.get(np.part) || 0) + np.qty);
            totalPieces += np.qty;
          }
        }
      }
    }
    if (counts.size > 0) {
      const sorted = Array.from(counts.entries()).sort((a, b) => Number(a[0]) - Number(b[0]));
      return { totalPieces, parts: sorted };
    }
  }
  if (hasOwn(RUNNER_FALLBACK_PARTS, normCode)) {
    return RUNNER_FALLBACK_PARTS[normCode];
  }
  return { totalPieces: 4, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1]] };
}

export function renderRunnerVisualCardSVG(code, kitData = {}, manualPack = null) {
  const kit = asObj(kitData);
  const pack = asObj(manualPack);
  const rawInput = (code != null && typeof code !== 'object' && typeof code !== 'boolean')
    ? safeStr(code)
    : '';
  const rawCode = (rawInput.trim() || 'A1').toUpperCase().replace(/[\s-]+/g, '_');
  const aliasMap = {
    A47: 'PE_A47',
    PE: 'PE_A47',
    PHOTO_ETCH: 'PE_A47',
    DECALS: 'DECAL',
    WATERSLIDE: 'DECAL',
    ACTION_BASE: 'BASE',
    STAND: 'BASE',
  };
  const normCode = hasOwn(aliasMap, rawCode) ? aliasMap[rawCode] : rawCode;
  const crop = hasOwn(RUNNER_VISUAL_CROPS, normCode) ? RUNNER_VISUAL_CROPS[normCode] : null;

  // Mode 1: Crisp <svg viewBox> crop directly from manualPack[crop.sheet]
  const rawSheetVal = crop ? ownProp(pack, crop.sheet, null) : null;
  const sheetHref = typeof rawSheetVal === 'string' ? safeStr(rawSheetVal).trim() : '';
  if (crop && sheetHref.length > 0) {
    const cx = Number.isFinite(Number(crop.x)) ? Number(crop.x) : 0;
    const cy = Number.isFinite(Number(crop.y)) ? Number(crop.y) : 0;
    const cw = Number.isFinite(Number(crop.w)) && Number(crop.w) > 0 ? Number(crop.w) : 160;
    const ch = Number.isFinite(Number(crop.h)) && Number(crop.h) > 0 ? Number(crop.h) : 160;
    const sheetW = Number.isFinite(Number(crop.sheetW)) && Number(crop.sheetW) > 0 ? Number(crop.sheetW) : cw;
    const sheetH = Number.isFinite(Number(crop.sheetH)) && Number(crop.sheetH) > 0 ? Number(crop.sheetH) : ch;

    let overlaySVG = '';
    if (crop.code === 'A8') {
      overlaySVG = `<g class="runner-crop-overlay" pointer-events="none">
        <rect x="${cx + 28}" y="${cy + 1}" width="52" height="12" rx="2" fill="#334155" stroke="#ffffff" stroke-width="0.8"/>
        <text x="${cx + 54}" y="${cy + 9.6}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="8.2" font-weight="900" fill="#ffffff">A8 ×2</text>
        <rect x="${cx + cw - 104}" y="${cy + ch - 13.5}" width="102" height="12" rx="2" fill="#0f172a" fill-opacity="0.88"/>
        <text x="${cx + cw - 53}" y="${cy + ch - 5.2}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="6.0" font-weight="800" fill="#f8fafc">KHUNG TAY 32p • GỘP A5</text>
      </g>`;
    } else if (crop.code === 'F3') {
      overlaySVG = `<g class="runner-crop-overlay" pointer-events="none">
        <rect x="${cx + 4}" y="${cy + ch - 20}" width="118" height="16" rx="3" fill="#0f172a" fill-opacity="0.86"/>
        <text x="${cx + 63}" y="${cy + ch - 9.2}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.1" font-weight="800" fill="#7dd3fc">F3 • THANH BAY 10p</text>
      </g>`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-scan-crop" data-runner-code="${esc(crop.code)}" data-runner-sheet="${esc(crop.sheet)}" viewBox="${cx} ${cy} ${cw} ${ch}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(`${crop.code} — ${crop.label}`)}">
  <svg x="${cx}" y="${cy}" width="${cw}" height="${ch}" viewBox="${cx} ${cy} ${cw} ${ch}" overflow="hidden" style="overflow:hidden">
    <rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" fill="#ffffff"/>
    <image href="${esc(sheetHref)}" x="0" y="0" width="${sheetW}" height="${sheetH}"/>
    ${overlaySVG}
  </svg>
</svg>`;
  }

  // Mode 2: Automatic Procedural Vector Schematic / Sprue Fallback
  const rawRunners = ownProp(kit, 'runners', null);
  const runnersMeta = (rawRunners && typeof rawRunners === 'object' && !isArr(rawRunners))
    ? rawRunners
    : kit;

  if (normCode === 'BASE') {
    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="BASE" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="BASE — Đế Bát Giác Action Base">
  <rect x="0" y="0" width="240" height="180" rx="6" fill="#f8fafc"/>
  <rect x="6" y="6" width="228" height="22" rx="3" fill="#0f172a"/>
  <text x="120" y="20.5" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.2" font-weight="900" fill="#fde047">BASE • ĐẾ BÁT GIÁC ACTION BASE • 1 TẤM</text>
  <polygon points="54,40 166,40 186,60 186,148 166,168 54,168 34,148 34,60" fill="#334155" stroke="#0f172a" stroke-width="2"/>
  <polygon points="64,50 156,50 172,66 172,142 156,158 64,158 48,142 48,66" fill="#475569" stroke="#cbd5e1" stroke-width="1"/>
  <rect x="100" y="92" width="104" height="24" rx="3" fill="#1e293b" stroke="#0f172a" stroke-width="1.5"/>
  <circle cx="118" cy="104" r="4" fill="#f8fafc"/>
  <circle cx="152" cy="104" r="4" fill="#f8fafc"/>
  <circle cx="186" cy="104" r="4" fill="#f8fafc"/>
</svg>`;
  }

  if (normCode === 'PE_A47') {
    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="PE_A47" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="PE_A47 — Tấm Kim Loại Photo-Etch A47">
  <rect x="0" y="0" width="240" height="180" rx="6" fill="#fffbeb"/>
  <rect x="6" y="6" width="228" height="22" rx="3" fill="#92400e"/>
  <text x="120" y="20.5" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9" font-weight="900" fill="#fef3c7">A47 • PHOTO-ETCH KIM LOẠI 1–22, A, B</text>
  <rect x="14" y="38" width="212" height="128" rx="4" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${26 + i * 32}" y="50" width="20" height="28" rx="1.5" fill="#f59e0b" stroke="#78350f" stroke-width="1"/><text x="${36 + i * 32}" y="88" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7.5" font-weight="900" fill="#78350f">${i + 1}</text>`).join('')}
  ${[0, 1, 2, 3].map((i) => `<circle cx="${52 + i * 44}" cy="122" r="13" fill="none" stroke="#b45309" stroke-width="3.2"/><text x="${52 + i * 44}" y="125" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7.5" font-weight="900" fill="#78350f">${18 + i}</text>`).join('')}
  <text x="24" y="158" font-family="ui-monospace,monospace" font-size="10" font-weight="900" fill="#92400e">A47 • PE A / B</text>
</svg>`;
  }

  if (normCode === 'DECAL') {
    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="DECAL" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="DECAL — Tờ Decal Nước 1–181">
  <rect x="0" y="0" width="240" height="180" rx="6" fill="#f0f9ff"/>
  <rect x="6" y="6" width="228" height="22" rx="3" fill="#0369a1"/>
  <text x="120" y="20.5" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9" font-weight="900" fill="#ffffff">DECAL NƯỚC WATER-SLIDE #1–#181</text>
  <rect x="16" y="36" width="208" height="132" rx="4" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.8"/>
  <polygon points="36,52 64,62 46,88 28,74" fill="#e11d48"/>
  <text x="74" y="66" font-family="ui-monospace,monospace" font-size="10" font-weight="900" fill="#be123c">#139 AMURO A</text>
  <text x="74" y="82" font-family="ui-monospace,monospace" font-size="9" font-weight="800" fill="#0f172a">RX-93 LOND BELL #147</text>
  <rect x="28" y="98" width="184" height="10" rx="2" fill="#e11d48"/>
  <text x="120" y="106" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7.5" font-weight="900" fill="#ffffff">FIN FUNNEL 01–12 (#79–127, #153–159)</text>
  <rect x="28" y="122" width="184" height="32" rx="3" fill="#0f172a"/>
  <text x="120" y="142" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10" font-weight="900" fill="#34d399">FOIL MẮT KÉP #181 + #179/#180</text>
</svg>`;
  }

  // Plastic runner ('A1'..'G6' or unknown code) procedural sprue card
  const rInfo = getRunnerInfo(normCode, runnersMeta);
  const codeLabel = truncToPx(normCode, 64, 10) || Array.from(normCode).slice(0, 2).join('') || '?';
  const label = crop?.label || (hasOwn(runnersMeta, normCode) ? rInfo.name : `Runner ${codeLabel}`);
  const { totalPieces, parts } = extractRunnerPartsFromKit(normCode, kit);
  const maxShow = 12;
  const shown = parts.slice(0, maxShow);
  const extraCount = Math.max(0, parts.length - maxShow);
  const cols = shown.length > 9 ? 4 : 3;
  const rows = Math.max(2, Math.min(3, Math.ceil(shown.length / cols)));

  const sx = 12;
  const sy = 34;
  const sw = 216;
  const sh = 136;
  const frameFill = rInfo.color || '#94a3b8';
  const safeFrameFill = esc(frameFill);
  const frameStroke = '#0f172a';
  const plateText = isDarkHex(frameFill) ? '#ffffff' : '#0f172a';

  const codeTextPx = Math.ceil(estimateTextPx(codeLabel, 10));
  const codeW = Math.max(26, codeTextPx + 8);
  const labelX = 14 + codeW + 6;
  const rightCountText = `${totalPieces}p${extraCount > 0 ? ` (+${extraCount})` : ''}`;
  const rightCountPx = Math.ceil(estimateTextPx(rightCountText, 8.4)) + 8;
  const availLabelPx = Math.max(20, 226 - rightCountPx - labelX - 10);
  const fittedLabel = truncToPx(label, availLabelPx, 8.6);

  const plateTextPx = Math.ceil(estimateTextPx(codeLabel, 9.2));
  const plateTopW = Math.max(52, Math.min(180, plateTextPx + 22));
  const plateBotW = plateTopW - 6;
  const plateTextX = (14 + plateBotW / 2).toFixed(1);

  const innerX = sx + 10;
  const innerY = sy + 20;
  const innerW = sw - 20;
  const innerH = sh - 28;
  const cellW = innerW / cols;
  const cellH = innerH / rows;

  let barsSVG = `<line x1="${sx + 4}" y1="${innerY}" x2="${sx + sw - 4}" y2="${innerY}" stroke="${frameStroke}" stroke-width="3"/>
    <line x1="${sx + 4}" y1="${innerY}" x2="${sx + sw - 4}" y2="${innerY}" stroke="${safeFrameFill}" stroke-width="1.5"/>`;
  for (let r = 1; r < rows; r++) {
    const y = innerY + r * cellH;
    barsSVG += `<line x1="${sx + 4}" y1="${y.toFixed(1)}" x2="${sx + sw - 4}" y2="${y.toFixed(1)}" stroke="${frameStroke}" stroke-width="3.2"/>
      <line x1="${sx + 4}" y1="${y.toFixed(1)}" x2="${sx + sw - 4}" y2="${y.toFixed(1)}" stroke="${safeFrameFill}" stroke-width="1.6"/>`;
  }
  for (let c = 1; c < cols; c++) {
    const x = innerX + c * cellW;
    barsSVG += `<line x1="${x.toFixed(1)}" y1="${innerY}" x2="${x.toFixed(1)}" y2="${sy + sh - 4}" stroke="${frameStroke}" stroke-width="3"/>
      <line x1="${x.toFixed(1)}" y1="${innerY}" x2="${x.toFixed(1)}" y2="${sy + sh - 4}" stroke="${safeFrameFill}" stroke-width="1.5"/>`;
  }

  let cellsSVG = '';
  shown.forEach(([partNum, qty], idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const cx = innerX + c * cellW + cellW / 2;
    const cy = innerY + r * cellH + cellH / 2 + 2;
    const gateY1 = innerY + r * cellH + 1.5;
    const gateY2 = cy - 8;
    const variant = hashStr(`${normCode}-${partNum}`);
    cellsSVG += `<g>
      <line x1="${cx.toFixed(1)}" y1="${gateY1.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${gateY2.toFixed(1)}" stroke="${frameStroke}" stroke-width="2"/>
      ${renderMiniPartSilhouette(cx, cy, variant, frameFill, frameStroke)}
      <circle cx="${(cx - 10).toFixed(1)}" cy="${(cy + 6).toFixed(1)}" r="6.5" fill="#0f172a" stroke="#ffffff" stroke-width="0.9"/>
      <text x="${(cx - 10).toFixed(1)}" y="${(cy + 8.6).toFixed(1)}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="${safeStr(partNum).length > 1 ? '6.6' : '7.6'}" font-weight="900" fill="#ffffff">${esc(partNum)}</text>
      ${qty > 1 ? `<text x="${(cx + 10).toFixed(1)}" y="${(cy + 9).toFixed(1)}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7" font-weight="900" fill="#b45309">×${esc(qty)}</text>` : ''}
    </g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="${esc(normCode)}" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(`${normCode} — ${label} (${totalPieces} mảnh)`)}">
  <rect x="0" y="0" width="240" height="180" rx="6" fill="#f8fafc"/>
  <rect x="6" y="5" width="228" height="22" rx="3" fill="#0f172a"/>
  <text x="14" y="19.5" font-family="ui-monospace,monospace" font-size="10" font-weight="900" fill="#fde047">${esc(codeLabel)}</text>
  <text x="${labelX}" y="19.5" font-family="system-ui,sans-serif" font-size="8.6" font-weight="800" fill="#ffffff">${esc(fittedLabel)}</text>
  <text x="228" y="19.5" text-anchor="end" font-family="ui-monospace,monospace" font-size="8.4" font-weight="900" fill="#7dd3fc">${esc(rightCountText)}</text>

  <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="8" fill="#ffffff" stroke="${frameStroke}" stroke-width="5.5"/>
  <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="8" fill="none" stroke="${safeFrameFill}" stroke-width="3"/>
  <path d="M ${sx + 2} ${sy + 2} L ${sx + 2 + plateTopW} ${sy + 2} L ${sx + 2 + plateBotW} ${sy + 19} L ${sx + 2} ${sy + 19} Z" fill="${safeFrameFill}" stroke="${frameStroke}" stroke-width="1.3"/>
  <text x="${plateTextX}" y="${sy + 13.8}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.2" font-weight="900" fill="${plateText}">${esc(codeLabel)}</text>
  ${barsSVG}
  ${cellsSVG}
</svg>`;
}
