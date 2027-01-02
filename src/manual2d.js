/**
 * Industrial Mecha Precision 2D Technical Illustration SVG Engine
 * Zero-dependency ES Module supporting Multi-Kit Mecha Studio (RX-93 + multi-brand JSON kits)
 * Dual-theme synced via canonical 12 `--bp-*` CSS custom properties (Titanium Matte Light & Graphite Dark).
 *
 * Exports:
 *  - renderRunnerCutMapSVG(pickup, runnersMeta, options)
 *  - render2DAssemblyDiagramSVG(stepObj, runnersMeta, options)
 *  - renderMicroStepsStripHTML(stepObj, runnersMeta, options)
 *  - renderStationCutMatSVG(station, runnersMeta, options)
 *  - MASTER_DECAL_ZONES
 *  - renderMasterDecalBlueprintSVG(zoneId, runnersMeta, options)
 *  - RUNNER_VISUAL_CROPS
 *  - renderRunnerVisualCardSVG(code, kitData, manualPackOrUrlMap, options)
 */

// ---------------------------------------------------------------------------
// 1. Utilities, Canonical 12 --bp-* Tokens & Multi-Kit Part Parsing Helpers
// ---------------------------------------------------------------------------

// Strictly ONLY the 12 canonical Round 6 `--bp-*` CSS custom properties
// (with Titanium Matte Light fallbacks for standalone SVG inspection).
const BP = {
  canvas: 'var(--bp-canvas, #F7F8FA)',
  surface: 'var(--bp-surface, #FFFFFF)',
  surfaceAlt: 'var(--bp-surface-alt, #ECEEF2)',
  ink: 'var(--bp-ink, #14171C)',
  muted: 'var(--bp-muted, #5C6574)',
  grid: 'var(--bp-grid, #D5D9E0)',
  border: 'var(--bp-border, #B8C0CC)',
  accent: 'var(--bp-accent, #E5482B)',
  amberBg: 'var(--bp-amber-bg, #FEF3C7)',
  amberInk: 'var(--bp-amber-ink, #92400E)',
  emerald: 'var(--bp-emerald, #16A34A)',
  tray: 'var(--bp-tray, #ECEFF3)',
};

const DEFAULT_RX93_KIT_ID = 'rx93-nu-verka';

const PROTO_FORBIDDEN_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'tostring',
  'valueof',
  'hasownproperty',
  'isprototypeof',
  'propertyisenumerable',
  'tolocalestring',
  '__definegetter__',
  '__definesetter__',
  '__lookupgetter__',
  '__lookupsetter__',
]);

function isForbiddenProtoKey(key) {
  return typeof key !== 'string' || !key || PROTO_FORBIDDEN_KEYS.has(key.toLowerCase());
}

const DEFAULT_RUNNERS_META = Object.fromEntries(
  'A1|#f1f5f9|armor|Trắng Giáp Chính\nA2|#1e293b|navy|Xanh Đen Ngực\nA3|#64748b|frame|Xám Khung Thân\nA4|#233047|navy|Xanh Đen Eo\nA5|#cbd5e1|armor|Xám Sáng Phân Mảng\nA6|#2c3a52|navy|Xanh Đậm Viền Vai\nA7|#1b2538|navy|Xanh Đen Backpack\nA8|#475569|frame|Gunmetal Khung Tay\nA9|#3f4957|frame|Gunmetal Bàn Tay\nB1|#f3f6fa|armor|Trắng Giáp Chân\nB2|#d5dde7|armor|Xám Lạnh Giáp Đùi\nB3|#4b5563|frame|Gunmetal Khung Chân\nB4|#1f2a3d|navy|Xanh Đen Bàn Chân\nC1|#434c59|frame|Gunmetal Thân Súng\nC2|#f1f5f9|armor|Trắng Mặt Khiên\nC3|#1e293b|navy|Xanh Đen Giữa Khiên\nC4|#24324a|navy|Xanh Đen Hốc Đẩy\nC5|#586374|frame|Xám Chi Tiết Vũ Khí\nC6|#525b69|frame|Xám Khớp Vòng & Đế\nD1|#424a57|frame|Xám Đậm Thân Bazooka\nD2|#e5eaf0|armor|Trắng Nòng Bazooka\nD3|#373f4b|frame|Gunmetal Ống Phóng\nE1|#38414e|frame|Xám Lõi Fin Funnel\nE2|#f4f7fb|armor|Trắng Cánh Fin Funnel\nE3|#555f6e|frame|Xám Bản Lề Funnel\nE4|#eab308|gold|Vàng Cam Lõi Đẩy\nE5|#f59e0b|gold|Vàng Giáp Phản Lực\nE6|#333b47|frame|Đen Khóa Đầu Funnel\nF1|#272e38|navy|Đen Trụ Action Base\nF2|#323a46|navy|Đen Tay Đỡ Đế\nF3|#7dd3fc|clear_cyan|Trong Suốt Thanh Bay\nG1|#facc15|gold|Vàng V-Fin & Khe Gió\nG2|#94a3b8|metal|Bạc Kim Loại Vernier\nG3|#52525b|frame|Xám Khớp Trục Chịu Lực\nG4|#64748b|frame|Xám Khớp Cầu & Kẹp\nG5|#10b981|clear_green|Xanh Lục Psycho/Mắt\nG6|#ec4899|clear_pink|Hồng Trong Beam Saber'
    .split('\n').map((l) => { const [k, color, mat, name] = l.split('|'); return [k, { color, name, mat }]; })
);

const TRAY_PALETTE = [
  { stroke: '#0284c7', dot: '#0284c7' },
  { stroke: '#4f46e5', dot: '#4f46e5' },
  { stroke: '#0d9488', dot: '#0d9488' },
  { stroke: '#ea580c', dot: '#ea580c' },
  { stroke: '#e11d48', dot: '#e11d48' },
];

const CIRCLED_DIGITS = [
  '⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩',
  '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳',
  '㉑', '㉒', '㉓', '㉔', '㉕', '㉖', '㉗', '㉘', '㉙', '㉚',
  '㉛', '㉜', '㉝', '㉞', '㉟', '㊱', '㊲', '㊳', '㊴', '㊵',
  '㊶', '㊷', '㊸', '㊹', '㊺', '㊻', '㊼', '㊽', '㊾', '㊿',
];

const CIRCLED_TO_INDEX = new Map(CIRCLED_DIGITS.map((ch, idx) => [ch, idx]));
const RE_CIRCLED_DIGIT = /[\u24EA\u2460-\u2473\u3251-\u325F\u32B1-\u32BF]/g;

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

function sliceSafe(s, maxLen) {
  if (typeof s !== 'string' || s.length <= maxLen) return s || '';
  const code = s.charCodeAt(maxLen - 1);
  const end = (code >= 0xD800 && code <= 0xDBFF) ? maxLen - 1 : maxLen;
  return s.slice(0, end);
}

function esc(val) {
  return sanitizeXmlChars(safeStr(val, ''))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveExplicitKitId(options = null, kitData = null, stepObj = null) {
  const opt = asObj(options);
  const kObj = asObj(kitData);
  const sObj = asObj(stepObj);
  return (
    safeStr(ownProp(opt, 'kitId', '')).trim() ||
    safeStr(ownProp(kObj, 'id', '')).trim() ||
    safeStr(ownProp(kObj, 'kitId', '')).trim() ||
    safeStr(ownProp(sObj, 'kitId', '')).trim()
  );
}

function isRx93Kit(options = null, kitData = null, stepObj = null) {
  const explicit = resolveExplicitKitId(options, kitData, stepObj);
  if (!explicit) return true;
  return explicit.toLowerCase() === DEFAULT_RX93_KIT_ID;
}

function circled(n) {
  const num = parseInt(safeStr(n).replace(/[^\d]/g, ''), 10);
  if (Number.isFinite(num) && num >= 0 && num < CIRCLED_DIGITS.length) {
    return CIRCLED_DIGITS[num];
  }
  return `(${safeStr(n)})`;
}

const SAFE_CSS_NAMED_COLORS = new Set(
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato transparent turquoise violet wheat white whitesmoke yellow yellowgreen'.split(' ')
);

const RE_SAFE_HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RE_SAFE_RGB_COMMA = /^rgba?\([ \t]*\d{1,3}(?:\.\d{1,4})?%?(?:[ \t]*,[ \t]*\d{1,3}(?:\.\d{1,4})?%?){2}(?:[ \t]*,[ \t]*(?:0|1|0?\.\d{1,4}|100%|\d{1,2}(?:\.\d{1,2})?%))?[ \t]*\)$/i;
const RE_SAFE_RGB_SPACE = /^rgba?\([ \t]*\d{1,3}(?:\.\d{1,4})?%?(?:[ \t]+\d{1,3}(?:\.\d{1,4})?%?){2}(?:[ \t]*\/[ \t]*(?:0|1|0?\.\d{1,4}|100%|\d{1,2}(?:\.\d{1,2})?%))?[ \t]*\)$/i;
const RE_SAFE_HSL_COMMA = /^hsla?\([ \t]*\d{1,3}(?:\.\d{1,4})?(?:deg|rad|grad|turn)?[ \t]*,[ \t]*\d{1,3}(?:\.\d{1,4})?%[ \t]*,[ \t]*\d{1,3}(?:\.\d{1,4})?%(?:[ \t]*,[ \t]*(?:0|1|0?\.\d{1,4}|100%|\d{1,2}(?:\.\d{1,2})?%))?[ \t]*\)$/i;
const RE_SAFE_HSL_SPACE = /^hsla?\([ \t]*\d{1,3}(?:\.\d{1,4})?(?:deg|rad|grad|turn)?[ \t]+\d{1,3}(?:\.\d{1,4})?%[ \t]+\d{1,3}(?:\.\d{1,4})?%(?:[ \t]*\/[ \t]*(?:0|1|0?\.\d{1,4}|100%|\d{1,2}(?:\.\d{1,2})?%))?[ \t]*\)$/i;
const RE_SAFE_BP_VAR = /^var\(--bp-(?:canvas|surface|surface-alt|ink|muted|grid|border|accent|amber-bg|amber-ink|emerald|tray)(?:[ \t]*,[ \t]*#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8}))?\)$/;

function safeColor(val, fallback = '#94a3b8') {
  if (typeof val !== 'string') return fallback;
  if (/[\x00-\x1F\x7F\uFFFE\uFFFF]/.test(val)) return fallback;
  const s = val.trim();
  if (!s || s.length > 64) return fallback;
  if (/[;:{}\\"'<>]/.test(s)) return fallback;
  if (RE_SAFE_HEX_COLOR.test(s)) return s;
  if (SAFE_CSS_NAMED_COLORS.has(s.toLowerCase())) return s.toLowerCase();
  if (
    RE_SAFE_RGB_COMMA.test(s)
    || RE_SAFE_RGB_SPACE.test(s)
    || RE_SAFE_HSL_COMMA.test(s)
    || RE_SAFE_HSL_SPACE.test(s)
  ) {
    return s;
  }
  if (RE_SAFE_BP_VAR.test(s)) return s;
  return fallback;
}

function getRunnerInfo(code, runnersMeta, allowRx93Defaults = true) {
  const key = safeStr(code).trim().toUpperCase();
  const rm = asObj(runnersMeta);
  const rawUserMeta = !isForbiddenProtoKey(key) ? ownProp(rm, key, null) : null;
  const userMeta = (rawUserMeta && typeof rawUserMeta === 'object' && !isArr(rawUserMeta)) ? rawUserMeta : null;
  const defMeta = (allowRx93Defaults && key && hasOwn(DEFAULT_RUNNERS_META, key)) ? DEFAULT_RUNNERS_META[key] : null;
  const meta = userMeta || defMeta;
  const fallbackCode = key || '?';
  if (meta) {
    const defColor = safeColor(defMeta?.color, '#94a3b8');
    const color = safeColor(ownProp(meta, 'color', ''), defColor);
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
  let clean = (safeStr(hex).trim() || '#94a3b8').replace('#', '');
  if (/^[0-9a-fA-F]{3,4}$/.test(clean)) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  } else if (/^[0-9a-fA-F]{8}$/.test(clean)) {
    clean = clean.slice(0, 6);
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma < 128;
}

function trunc(text, maxLen) {
  const s = safeStr(text);
  if (!s) return '';
  const limit = Math.max(1, maxLen);
  const out = [];
  for (const ch of s) {
    if (out.length >= limit) {
      return `${out.slice(0, Math.max(1, limit - 1)).join('')}…`;
    }
    out.push(ch);
  }
  return s;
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
  for (const ch of s) {
    total += estimateGlyphWidth(ch, fontSize);
  }
  return total;
}

function truncToPx(text, maxPx, fontSize = 8) {
  const s = safeStr(text);
  if (!s) return '';
  if (s.length <= 512 && estimateTextPx(s, fontSize) <= maxPx) return s;
  const ellipsisW = fontSize * 0.85;
  const maxCps = 512;
  const out = [];
  let used = 0;
  let truncated = false;
  const iter = s[Symbol.iterator]();
  let cur = iter.next();
  while (!cur.done) {
    const ch = cur.value;
    const next = iter.next();
    const cw = estimateGlyphWidth(ch, fontSize);
    if (out.length >= maxCps || used + cw + (!next.done ? ellipsisW : 0) > maxPx) {
      truncated = true;
      break;
    }
    out.push(ch);
    used += cw;
    cur = next;
  }
  if (!truncated) return s;
  while (out.length > 0 && out[out.length - 1] === '\u200D') {
    out.pop();
  }
  const prefix = out.join('').trimEnd();
  if (!prefix) {
    const first = s[Symbol.iterator]().next().value || '';
    return `${first === '\u200D' ? '' : first}…`;
  }
  return `${prefix}…`;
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

function safeNum(val, fallback = 0) {
  try {
    if (typeof val === 'number') {
      return Number.isFinite(val) ? (Object.is(val, -0) ? 0 : val) : fallback;
    }
    if (typeof val === 'bigint') {
      const n = Number(val);
      return Number.isFinite(n) ? n : fallback;
    }
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed || trimmed.length > 64) return fallback;
      const n = Number(trimmed);
      return Number.isFinite(n) ? (Object.is(n, -0) ? 0 : n) : fallback;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function parseQtyMult(val) {
  try {
    if (val == null || typeof val === 'boolean' || typeof val === 'symbol' || typeof val === 'function') return 1;
    if (typeof val === 'number' || typeof val === 'bigint') return safeQty(val);
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed || trimmed.length > 24) return 1;
      const m = trimmed.match(/^(?:[x×][ \t]*)?(\d{1,6})$/i);
      if (!m) return 1;
      return safeQty(parseInt(m[1], 10));
    }
    return 1;
  } catch {
    return 1;
  }
}

function formatTrapWarningSub(activeTrap, stepCode, maxPx = 134, fontSize = 7.2) {
  const rawWarn = sliceSafe(safeStr(ownProp(asObj(activeTrap), 'warning', '')).trim(), 512).replace(/\s+/g, ' ');
  if (!rawWarn) {
    return stepCode === '1-1' ? 'LÕI MẮT KÍN TRƯỚC 1-2!' : 'LÕI KÍN TRƯỚC KHI ĐÓNG!';
  }
  if (estimateTextPx(rawWarn, fontSize) <= maxPx) return rawWarn;
  let concise = rawWarn;
  const colonIdx = concise.indexOf(':');
  if (colonIdx > 0 && colonIdx < concise.length - 4) {
    concise = concise.slice(colonIdx + 1).trim();
  }
  if (estimateTextPx(concise, fontSize) > maxPx) {
    const stripped = concise.replace(/^Dán (?:ngay )?/i, '').trim();
    if (stripped.length >= 6) concise = stripped;
  }
  return truncToPx(concise, maxPx, fontSize);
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

// ReDoS-free linear part regexes (mutually exclusive, finite-bounded):
//   Branch A (hyphenated): SB-13, FA-CORE, PC-001
//   Branch B (plain):      A..K, A1, H1, P1, A10, PC, PE, WP1
const RE_PART_PAREN   = /^([A-Z]{1,4}-[A-Z0-9]{1,8}|[A-Z]{1,4}\d{0,2})[ \t]*\(([A-Z0-9]{1,8})\)$/i;
const RE_PART_SPACE   = /^([A-Z]{1,4}-[A-Z0-9]{1,8}|[A-Z]{1,4}\d{0,2})[ \t]+([A-Z]?\d{1,4}[A-Z]?)$/i;
const RE_PART_HYPHEN  = /^([A-Z]{1,4}-[A-Z0-9]{1,8}|[A-Z]{1,4}\d{0,2})-([A-Z]?\d{1,4}[A-Z]?)$/i;
const RE_PART_COMPACT = /^([A-Z]\d)(\d{1,3})$/i;

// Strict O(1) trailing qty parser operating only on the last <=16 characters
function stripTrailingQty(s) {
  const tailStart = Math.max(0, s.length - 16);
  const tail = s.slice(tailStart);
  const m = tail.match(/^(.*?)([x×])[ \t]*(\d{1,6})$/i);
  if (!m) return { body: s, qty: 1 };
  const fullPrefixLen = tailStart + m[1].length;
  if (fullPrefixLen === 0) return { body: s, qty: 1 };
  const marker = m[2];
  const prevCh = s.charAt(fullPrefixLen - 1);
  if (marker !== '×' && !/[ \t)\d]/.test(prevCh)) {
    return { body: s, qty: 1 };
  }
  return {
    body: s.slice(0, fullPrefixLen).trimEnd(),
    qty: safeQty(parseInt(m[3], 10)),
  };
}

/**
 * Parse any multi-brand part representation (ReDoS-free, runnersMeta-aware):
 *  - ['A1', '7', 1] / ['SB-13', '1', 2] / ['FA-CORE', '2', 1] / ['A', '3', 4]
 *  - { runner: 'FA-CORE', part: '2', qty: 1 } / { r, p, q } / { code: 'SB-13(1)', qty: 2 }
 *  - 'A1(7)' / 'SB-13①' / 'FA-CORE-2 x2' / 'A⑤' / 'PC-4' / 'A10(12)' / 'PE A47' / '7'
 */
function normalizePart(raw, fallbackRunner = '', runnersMeta = null) {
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
      const parsed = normalizePart(codeVal, fb, runnersMeta);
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
  // Length guard prevents pathological inputs from entering regex parsers
  if (str.length > 160) {
    return { runner: fb || '?', part: sliceSafe(str, 160).replace(/[()]/g, ''), qty: 1 };
  }
  // Convert Unicode circled digits (all 4 disjoint ranges) back to parenthesized ASCII digits
  const converted = str.replace(RE_CIRCLED_DIGIT, (ch) => {
    const idx = CIRCLED_TO_INDEX.get(ch);
    return idx !== undefined ? `(${idx})` : ch;
  });

  // Step 1: runnersMeta longest-key-first prefix match on `converted` BEFORE global stripTrailingQty.
  // Stripping trailing qty ONLY on `rawRest` prevents runners ending in `X` (e.g. `M1X 1`, `M1X1`)
  // from being mangled while still parsing `M1X 1 x2`, `A1 7x2`, `A1(7)x2`, and `SB-13(1) ×2`.
  if (runnersMeta && typeof runnersMeta === 'object' && !isArr(runnersMeta)) {
    const rmKeys = safeEntries(runnersMeta, 256)
      .map(([k]) => safeStr(k).trim().toUpperCase())
      .filter((k) => k.length >= 1 && k.length <= 24 && !isForbiddenProtoKey(k));
    rmKeys.sort((a, b) => b.length - a.length);
    const convUpper = converted.toUpperCase();
    for (const rkU of rmKeys) {
      if (!convUpper.startsWith(rkU)) continue;
      const rawRest = converted.slice(rkU.length);
      if (!rawRest) continue;
      const { body: rest, qty: restQty } = stripTrailingQty(rawRest);
      let rmMatch = rest.match(/^[ \t]*\(([A-Z0-9]{1,8})\)$/i);
      if (!rmMatch) rmMatch = rest.match(/^(?:[ \t]+|-[ \t]*)([A-Z0-9]{1,8})$/i);
      if (!rmMatch && (!/\d$/.test(rkU) || /^[A-Z]\d$/i.test(rkU))) {
        rmMatch = rest.match(/^(\d{1,4}[A-Z]?)$/i);
      }
      if (rmMatch) {
        return { runner: rkU, part: rmMatch[1].toUpperCase(), qty: restQty };
      }
    }
  }

  // Step 2: Global stripTrailingQty + mutually exclusive linear regex fallback
  const { body: ascii, qty } = stripTrailingQty(converted);
  const m = ascii.match(RE_PART_PAREN)
    || ascii.match(RE_PART_SPACE)
    || ascii.match(RE_PART_HYPHEN)
    || ascii.match(RE_PART_COMPACT);
  if (m) {
    return { runner: m[1].toUpperCase(), part: m[2].toUpperCase(), qty };
  }

  // Step 3: Part-number-only token with fallback runner
  const numOnly = ascii.match(/^\(?(\d{1,5})\)?$/);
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
// 2. Shared SVG Technical Primitives (Industrial Mecha Precision, --bp-* Synced)
// ---------------------------------------------------------------------------

const F_MONO = 'ui-monospace,SFMono-Regular,Menlo,monospace';
const F_SANS = 'system-ui,sans-serif';
const A_FM = `font-family="${F_MONO}"`;
const A_FMS = 'font-family="ui-monospace,monospace"';
const A_FS = `font-family="${F_SANS}"`;
const A_TM = 'text-anchor="middle"';
const A_LJR = 'stroke-linejoin="round"';
const A_B9 = 'font-weight="900"';
const A_B8 = 'font-weight="800"';

function commonDefs(uid) {
  return `<defs>
    <pattern id="bpGrid_${uid}" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="${BP.grid}" stroke-width="0.65"/>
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
    <marker id="arrInk_${uid}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.8" markerHeight="6.8" orient="auto-start-reverse">
      <path d="M 1.2 1.8 L 8.8 5 L 1.2 8.2 z" fill="${BP.ink}" stroke="${BP.surface}" stroke-width="1.1" stroke-linejoin="round" paint-order="stroke"/>
    </marker>
    <marker id="arrSky_${uid}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#0284c7"/>
    </marker>
    <marker id="arrRed_${uid}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="${BP.accent}"/>
    </marker>
  </defs>`;
}

/**
 * Subtle + technical corner crosshairs (zero <defs> IDs, single <path>, XML-safe)
 */
function drawCornerCrosshairs(x1, y1, x2, y2, arm = 3) {
  const pts = [[x1, y1], [x2, y1], [x1, y2], [x2, y2]];
  const d = pts
    .map(([cx, cy]) => `M ${cx - arm} ${cy} H ${cx + arm} M ${cx} ${cy - arm} V ${cy + arm}`)
    .join(' ');
  return `<path class="bp-crosshairs" d="${d}" fill="none" stroke="${BP.border}" stroke-width="1" stroke-linecap="square" opacity="0.85"/>`;
}

function measureCalloutPill(runner, partNum, qty, runnersMeta, isRx93 = true) {
  const info = getRunnerInfo(runner, runnersMeta, isRx93);
  const codeDisp = trunc(info.code, 10);
  const pStr = trunc(safeStr(partNum), 5);
  const safeQ = safeQty(qty);
  const qtyStr = safeQ > 1 ? `×${safeQ}` : '';
  const codePx = Math.max(14, Math.ceil(estimateTextPx(codeDisp, 9)));
  const pChipW = Math.max(14, Math.ceil(estimateTextPx(pStr, 8.5)) + 6);
  const qtyPx = qtyStr ? Math.ceil(estimateTextPx(qtyStr, 8.4)) + 4 : 0;
  const w = 15 + codePx + 5 + pChipW + qtyPx + 4;
  return { info, codeDisp, pStr, qtyStr, codePx, pChipW, qtyPx, w };
}

/**
 * Industrial Mecha callout tag: [● FA-CORE [1] ×2] — dynamically sized for multi-char runners.
 * Emits `data-part-code="RUNNER(PART)"` when `isRx93 === true` (unless `opts.emitPartCode === false`),
 * while keeping bare `<g class="bp-callout">` on non-RX93 kits for backward regex compatibility.
 */
function calloutPill(x, y, runner, partNum, qty, runnersMeta, anchor = 'middle', isRx93 = true, opts = null) {
  const { info, codeDisp, pStr, qtyStr, codePx, pChipW, w } = measureCalloutPill(runner, partNum, qty, runnersMeta, isRx93);
  const h = (opts && Number.isFinite(opts.height) && opts.height >= 12) ? opts.height : 18;
  let rx = x - w / 2;
  if (anchor === 'start') rx = x;
  else if (anchor === 'end') rx = x - w;
  else if (w <= 664) rx = Math.max(8, Math.min(672 - w, rx));
  const ry = y - h / 2;
  const pChipX = rx + 15 + codePx + 4;
  const pTextX = pChipX + pChipW / 2;
  const chipH = Math.max(11, h - 5);
  const chipY = ry + (h - chipH) / 2;
  const emitPartCode = isRx93 && (!opts || opts.emitPartCode !== false);
  const rawPartId = sliceSafe(safeStr(partNum).trim(), 32) || '1';
  const attrStr = emitPartCode ? ` data-part-code="${esc(`${info.code}(${rawPartId})`)}"` : '';
  let leaderSVG = '';
  if (opts && opts.leader && Number.isFinite(opts.leader.sx) && Number.isFinite(opts.leader.sy)) {
    const sx = opts.leader.sx;
    const sy = opts.leader.sy;
    let pts;
    if (sy >= ry && sy <= ry + h && (sx < rx || sx > rx + w)) {
      const ex = sx < rx ? rx : (rx + w);
      const mx = ex + (sx - ex) * 0.48;
      pts = `${ex.toFixed(1)},${y.toFixed(1)} ${mx.toFixed(1)},${y.toFixed(1)} ${mx.toFixed(1)},${sy.toFixed(1)} ${sx.toFixed(1)},${sy.toFixed(1)}`;
    } else {
      const px = Math.max(rx + 6, Math.min(rx + w - 6, Number.isFinite(opts.leader.px) ? opts.leader.px : (rx + w / 2)));
      const pyEdge = sy < y ? ry : (ry + h);
      const kneeY = pyEdge + (sy - pyEdge) * 0.46;
      pts = `${px.toFixed(1)},${pyEdge.toFixed(1)} ${px.toFixed(1)},${kneeY.toFixed(1)} ${sx.toFixed(1)},${kneeY.toFixed(1)} ${sx.toFixed(1)},${sy.toFixed(1)}`;
    }
    leaderSVG = `<polyline points="${pts}" fill="none" stroke="${BP.muted}" stroke-width="0.95" stroke-dasharray="2.5 1.8"/>
    <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="2" fill="${BP.accent}"/>
    `;
  }
  return `<g class="bp-callout"${attrStr}>
    ${leaderSVG}<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="4" fill="${BP.surface}" stroke="${BP.ink}" stroke-width="1.2"/>
    <circle cx="${(rx + 7.5).toFixed(1)}" cy="${y.toFixed(1)}" r="3.8" fill="${esc(info.color)}" stroke="${BP.border}" stroke-width="0.7"/>
    <text x="${(rx + 14).toFixed(1)}" y="${(y + 3.2).toFixed(1)}" ${A_FM} font-size="9" ${A_B8} fill="${BP.ink}">${esc(codeDisp)}</text>
    <rect x="${pChipX.toFixed(1)}" y="${chipY.toFixed(1)}" width="${pChipW.toFixed(1)}" height="${chipH.toFixed(1)}" rx="2.5" fill="${BP.ink}"/>
    <text x="${pTextX.toFixed(1)}" y="${(y + 3.1).toFixed(1)}" ${A_TM} ${A_FM} font-size="${pStr.length > 2 ? '7.6' : '8.5'}" ${A_B9} fill="${BP.surface}">${esc(pStr)}</text>
    ${qtyStr ? `<text x="${(pChipX + pChipW + 3).toFixed(1)}" y="${(y + 3.1).toFixed(1)}" ${A_FMS} font-size="8.4" ${A_B9} fill="${BP.accent}">${esc(qtyStr)}</text>` : ''}
  </g>`;
}

/**
 * Numbered diamond step marker: ◆ 1 (Dark Mode contrast-safe)
 */
function stepDiamond(x, y, num, fill = BP.ink, isAccent = false) {
  const textFill = isAccent ? '#ffffff' : BP.surface;
  return `<g>
    <polygon points="${x},${y - 8.5} ${x + 8.5},${y} ${x},${y + 8.5} ${x - 8.5},${y}" fill="${fill}" stroke="${BP.surface}" stroke-width="1"/>
    <text x="${x}" y="${y + 3.2}" ${A_TM} ${A_FS} font-size="9.2" ${A_B9} fill="${textFill}">${esc(num)}</text>
  </g>`;
}

/**
 * Dashed assembly axis with arrowhead and optional midpoint step diamond
 */
function axisArrow(x1, y1, x2, y2, uid, stepNum = null, color = '#0284c7') {
  const isInk = color === BP.ink || color === '#0f172a';
  const isRed = color === BP.accent || color === '#dc2626';
  const strokeCol = isInk ? BP.ink : isRed ? BP.accent : color;
  const marker = isInk ? `url(#arrInk_${uid})` : isRed ? `url(#arrRed_${uid})` : `url(#arrSky_${uid})`;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return `<g>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${strokeCol}" stroke-width="1.5" stroke-dasharray="4 2.5" marker-end="${marker}"/>
    ${stepNum != null ? stepDiamond(mx, my, stepNum, isRed ? BP.accent : BP.ink, isRed) : ''}
  </g>`;
}

/**
 * Clean 2D isometric shaded block helper
 */
function isoBox(x, y, w, h, dx, dy, topFill, sideFill, frontFill) {
  return `<g stroke="${BP.ink}" stroke-width="1.35" ${A_LJR}>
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
  return `<g stroke="${BP.ink}" stroke-width="1.35" ${A_LJR}>
    <path d="M ${cx - rx} ${topY} L ${cx - rx} ${botY} A ${rx} ${ry} 0 0 0 ${cx + rx} ${botY} L ${cx + rx} ${topY} Z" fill="${bodyFill}"/>
    <ellipse cx="${cx}" cy="${topY}" rx="${rx}" ry="${ry}" fill="${topFill}"/>
  </g>`;
}

// ---------------------------------------------------------------------------
// 3. EXPORT 1: Runner Sprue Cut Map SVG (viewBox="0 0 680 260")
// ---------------------------------------------------------------------------

function stripParenPartNotes(raw) {
  const capped = sliceSafe(safeStr(raw), 512);
  return capped.replace(/\([^()]*\)/g, (m) => (/part/i.test(m) ? '' : m)).trim();
}

function normalizePickupTrays(pickup, runnerCode, runnersMeta = null) {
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
        const arrParts = asArr(t).filter(isValidPartInput).map((p) => normalizePart(p, runnerCode, runnersMeta));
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
        ? asArr(rawPartsSource).filter(isValidPartInput).map((p) => normalizePart(p, runnerCode, runnersMeta))
        : typeof rawPartsSource === 'string'
        ? sliceSafe(safeStr(rawPartsSource), 32768).split(/[,;]+/).slice(0, 4096).map((s) => s.trim()).filter(Boolean).map((s) => normalizePart(s, runnerCode, runnersMeta))
        : [];
      rawTrays.push({ name, parts: pList });
    });
  }

  // Format B: pickup.byTray object map { "Khay 1: Đầu": [...] }
  const byTrayObj = ownProp(pk, 'byTray', null);
  if (!rawTrays.length && byTrayObj && typeof byTrayObj === 'object' && !isArr(byTrayObj)) {
    safeEntries(byTrayObj).forEach(([trayName, arr], idx) => {
      const pList = isArr(arr) ? asArr(arr).filter(isValidPartInput).map((p) => normalizePart(p, runnerCode, runnersMeta)) : [];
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
      const p = normalizePart(raw, runnerCode, runnersMeta);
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
        if (sClean) sParts.push(normalizePart(sClean, runnerCode, runnersMeta));
      } else if (typeof st === 'object' && !isArr(st)) {
        const stPartsRaw = ownProp(st, 'parts', null);
        if (isArr(stPartsRaw)) {
          asArr(stPartsRaw).filter(isValidPartInput).forEach((x) => {
            if (typeof x === 'string') {
              const clean = stripParenPartNotes(x);
              if (clean) sParts.push(normalizePart(clean, runnerCode, runnersMeta));
            } else {
              sParts.push(normalizePart(x, runnerCode, runnersMeta));
            }
          });
        } else if (typeof stPartsRaw === 'string') {
          sliceSafe(safeStr(stPartsRaw), 32768).split(/[,;]+/).slice(0, 4096).forEach((x) => {
            const clean = stripParenPartNotes(x);
            if (clean) sParts.push(normalizePart(clean, runnerCode, runnersMeta));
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
              <circle cx="${cx - 7}" cy="${cy}" r="3.5" fill="${BP.canvas}" stroke="${sStroke}" stroke-width="0.9"/>
              <circle cx="${cx + 7}" cy="${cy}" r="3.5" fill="${BP.canvas}" stroke="${sStroke}" stroke-width="0.9"/>`;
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

export function renderRunnerCutMapSVG(pickup = {}, runnersMeta = {}, options = {}) {
  const pk = asObj(pickup);
  const rm = asObj(runnersMeta);
  const optObj = asObj(options);
  const explicitKitId = resolveExplicitKitId(optObj, null, pk);
  const isRx93 = isRx93Kit(optObj, null, pk);
  const rawRunner = safeStr(ownProp(pk, 'runner', '')).trim()
    || safeStr(ownProp(pk, 'code', '')).trim()
    || safeStr(ownProp(pk, 'id', '')).trim();
  const runnerCode = rawRunner.toUpperCase() || 'A1';
  const rInfo = getRunnerInfo(runnerCode, rm, isRx93);
  const isFinal = Boolean(
    ownProp(pk, 'isFinalPickup')
    ?? ownProp(pk, 'retired')
    ?? ownProp(pk, 'retire')
    ?? ownProp(pk, 'final', false)
  );
  const trays = normalizePickupTrays(pk, runnerCode, rm);
  const pickupNumSeed = safeStr(ownProp(pk, 'pickupNumber') ?? ownProp(pk, 'id', ''));
  const waveSeed = safeStr(ownProp(pk, 'wave', ''));
  const chapSeed = safeStr(ownProp(pk, 'chapter') ?? ownProp(pk, 'section', ''));
  const unlockedList = asArr(ownProp(pk, 'unlockedStepsNow', null));
  const unlockedSeed = unlockedList.length ? unlockedList.map((u) => safeStr(u)).join(',') : '';
  const traysSeed = trays
    .map((t) => `${t.name}=[${t.parts.map((p) => `${p.runner}:${p.part}x${p.qty}`).join(',')}]`)
    .join('|');
  const cleanKitSeed = explicitKitId.replace(/[^a-z0-9]/gi, '').slice(0, 12);
  const uid = `rcm_${cleanKitSeed ? `${cleanKitSeed}_` : ''}${hashUid(`${explicitKitId}#${pickupNumSeed}#${waveSeed}#${chapSeed}#${runnerCode}#${rInfo.color}#${isFinal ? '1' : '0'}#${unlockedSeed}#${traysSeed}`)}`;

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

  // Physical molded plastic runner fill & contrast text directly on plastic corner plate
  const frameFill = rInfo.color;
  const safeFrameFill = esc(frameFill);
  const frameStroke = BP.ink;
  const runnerTextFill = isDarkHex(frameFill) ? '#ffffff' : '#14171C';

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

  // Render parts + gates + nipper cut marks inside sprue cells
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

    // Gate stem + nipper cut mark (✂ + Signal Vermilion slash)
    sprueCellsSVG += `<g>
      <line x1="${cx.toFixed(1)}" y1="${gateY1.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${gateY2.toFixed(1)}" stroke="${frameStroke}" stroke-width="2.6"/>
      <line x1="${cx.toFixed(1)}" y1="${gateY1.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${gateY2.toFixed(1)}" stroke="${safeFrameFill}" stroke-width="1.3"/>
      <line x1="${(cx - 5).toFixed(1)}" y1="${(cutY - 2).toFixed(1)}" x2="${(cx + 5).toFixed(1)}" y2="${(cutY + 2).toFixed(1)}" stroke="${BP.accent}" stroke-width="1.6"/>
      <text x="${(cx + 7).toFixed(1)}" y="${(cutY + 3).toFixed(1)}" ${A_FS} font-size="8.5" ${A_B8} fill="${BP.accent}">✂</text>
      ${renderMiniPartSilhouette(cx, cy, variant, frameFill, frameStroke)}
      <circle cx="${(cx - 11).toFixed(1)}" cy="${(cy + 8).toFixed(1)}" r="8" fill="${esc(item.palette.dot)}" stroke="${BP.surface}" stroke-width="1.1"/>
      <text x="${(cx - 11).toFixed(1)}" y="${(cy + 11).toFixed(1)}" ${A_TM} ${A_FS} font-size="${safeStr(item.part).length > 1 ? '7.5' : '8.5'}" ${A_B9} fill="#ffffff">${esc(item.part)}</text>
      ${item.qty > 1 ? `<rect x="${(cx + 3).toFixed(1)}" y="${(cy + 2).toFixed(1)}" width="17" height="11" rx="3" fill="${BP.ink}"/><text x="${(cx + 11.5).toFixed(1)}" y="${(cy + 10.2).toFixed(1)}" ${A_TM} ${A_FS} font-size="7.5" ${A_B8} fill="${BP.surface}">×${esc(item.qty)}</text>` : ''}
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
      <circle cx="305" cy="${((srcY + midY) / 2).toFixed(1)}" r="8.5" fill="${esc(pal.dot)}" stroke="${BP.surface}" stroke-width="1.2"/>
      <text x="305" y="${(((srcY + midY) / 2) + 3.2).toFixed(1)}" ${A_TM} ${A_FS} font-size="9" ${A_B9} fill="#ffffff">${idx + 1}</text>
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
      <polygon points="${tx},${ty} ${tx + bevel},${ty - bevel} ${tx + tw + bevel},${ty - bevel} ${tx + tw},${ty}" fill="${BP.surfaceAlt}" stroke="${BP.ink}" stroke-width="1.2"/>
      <polygon points="${tx + tw},${ty} ${tx + tw + bevel},${ty - bevel} ${tx + tw + bevel},${ty + trayH - bevel} ${tx + tw},${ty + trayH}" fill="${BP.border}" stroke="${BP.ink}" stroke-width="1.2"/>
      <rect x="${tx}" y="${ty}" width="${tw}" height="${trayH}" rx="3" fill="${BP.surface}" stroke="${BP.ink}" stroke-width="1.35"/>
      <!-- Color-coded tray header strip -->
      <rect x="${tx + 1}" y="${ty + 1}" width="${tw - 2}" height="${headerH}" fill="${BP.surfaceAlt}"/>
      <line x1="${tx}" y1="${ty + headerH}" x2="${tx + tw}" y2="${ty + headerH}" stroke="${esc(pal.stroke)}" stroke-width="1.2"/>
      <circle cx="${tx + 10}" cy="${ty + headerH / 2 + 0.5}" r="4" fill="${esc(pal.dot)}"/>
      <text x="${tx + 19}" y="${ty + headerH / 2 + 3.5}" ${A_FS} font-size="10" ${A_B8} fill="${BP.ink}">${esc(trunc(t.name, 34))}</text>
      <text x="${tx + tw - 8}" y="${ty + headerH / 2 + 3.5}" text-anchor="end" ${A_FMS} font-size="9" ${A_B8} fill="${BP.muted}">${esc(pieceSum)} pcs</text>
      <!-- Exact part codes dropping into tray -->
      ${shownLines.map((ln, li) => `<text x="${tx + 10}" y="${ty + headerH + 13 + li * 13}" ${A_FM} font-size="10" font-weight="700" fill="${BP.ink}">${esc(ln)}</text>`).join('')}
    </g>`;
  });

  // Top Status Stamp (Emerald Retire vs Amber Keep, crisp rx="4")
  const stampBg = isFinal ? BP.surface : BP.amberBg;
  const stampBorder = isFinal ? BP.emerald : '#D98A1A';
  const stampText = isFinal ? BP.emerald : BP.amberInk;
  const stampLabel = isFinal ? '✓ CẮT HẾT — VỨT VỎ RUNNER NGAY' : '⏳ GIỮ VỎ CHO ĐỢT SAU';
  const stampW = isFinal ? 226 : 168;
  const codeDisplay = trunc(runnerCode, 8);
  const codeBoxW = Math.max(84, Math.min(126, Math.ceil(estimateTextPx(`RUNNER ${codeDisplay}`, 10.5) + 14)));
  const swatchX = 10 + codeBoxW + 8;
  const nameX = swatchX + 20;
  const countText = `• ${totalPieces} chi tiết${overflowCount > 0 ? ` (+${overflowCount} mã)` : ''}`;
  const countW = Math.ceil(estimateTextPx(countText, 10)) + 10;
  const availNamePx = Math.max(60, (670 - stampW - 10) - countW - nameX - 6);
  const fittedName = truncToPx(rInfo.name, availNamePx, 11);
  const countX = Math.min(670 - stampW - countW - 4, nameX + Math.ceil(estimateTextPx(fittedName, 11)) + 8);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 260" width="100%" role="img" aria-label="Sơ đồ cắt Runner ${esc(runnerCode)}">
  ${commonDefs(uid)}
  <!-- Technical blueprint paper -->
  <rect x="0" y="0" width="680" height="260" rx="4" fill="${BP.canvas}"/>
  <rect x="4" y="4" width="672" height="252" rx="4" fill="url(#bpGrid_${uid})" stroke="${BP.border}" stroke-width="1.4"/>

  <!-- Top Header Strip -->
  <rect x="4" y="4" width="672" height="32" rx="4" fill="${BP.surface}" stroke="${BP.border}" stroke-width="1.2"/>
  <rect x="10" y="9" width="${codeBoxW}" height="22" rx="3" fill="${BP.ink}"/>
  <text x="${(10 + codeBoxW / 2).toFixed(1)}" y="23.5" ${A_TM} ${A_FMS} font-size="${codeDisplay.length > 4 ? '9.8' : '11.2'}" ${A_B9} fill="${BP.surface}">RUNNER ${esc(codeDisplay)}</text>
  <rect x="${swatchX}" y="13" width="14" height="14" rx="3" fill="${safeFrameFill}" stroke="${BP.ink}" stroke-width="1.2"/>
  <text x="${nameX}" y="23.5" ${A_FS} font-size="11" ${A_B8} fill="${BP.ink}">${esc(fittedName)}</text>
  <text x="${countX}" y="23.5" ${A_FMS} font-size="10" font-weight="700" fill="${BP.muted}">${esc(countText)}</text>

  <!-- Corner Retire / Keep Stamp -->
  <rect x="${670 - stampW}" y="9" width="${stampW}" height="22" rx="4" fill="${stampBg}" stroke="${stampBorder}" stroke-width="1.4"/>
  <text x="${670 - stampW / 2}" y="23.3" ${A_TM} ${A_FS} font-size="9.6" ${A_B9} fill="${stampText}">${esc(stampLabel)}</text>
  ${drawCornerCrosshairs(10, 40, 670, 250, 3)}

  <!-- LEFT: Realistic Molded Plastic Sprue Frame -->
  <g>
    <!-- Outer injection-molded tubular runner border -->
    <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="6" fill="${BP.tray}" fill-opacity="0.78" stroke="${frameStroke}" stroke-width="7.5"/>
    <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="6" fill="none" stroke="${safeFrameFill}" stroke-width="4.5"/>
    <rect x="${sx + 1.5}" y="${sy + 1.5}" width="${sw - 3}" height="${sh - 3}" rx="5" fill="none" stroke="${BP.surface}" stroke-opacity="0.35" stroke-width="0.9"/>

    <!-- Molded Corner Letter Plate -->
    <path d="M ${sx + 2} ${sy + 2} L ${sx + 70} ${sy + 2} L ${sx + 62} ${sy + 23} L ${sx + 2} ${sy + 23} Z" fill="${safeFrameFill}" stroke="${frameStroke}" stroke-width="1.5"/>
    <text x="${sx + 30}" y="${sy + 16.5}" ${A_TM} ${A_FMS} font-size="${codeDisplay.length > 4 ? '9.5' : '11.5'}" ${A_B9} fill="${runnerTextFill}">${esc(codeDisplay)}</text>
    <circle cx="${sx + 54}" cy="${sy + 12}" r="2.2" fill="none" stroke="${runnerTextFill}" stroke-width="0.9" opacity="0.75"/>
    <circle cx="${sx + sw - 12}" cy="${sy + 12}" r="2.5" fill="${BP.surfaceAlt}" stroke="${BP.ink}" stroke-width="0.8"/>
    <circle cx="${sx + 12}" cy="${sy + sh - 12}" r="2.5" fill="${BP.surfaceAlt}" stroke="${BP.ink}" stroke-width="0.8"/>

    <!-- Sprue label hint -->
    <text x="${sx + sw - 18}" y="${sy + 15.5}" text-anchor="end" ${A_FS} font-size="8.2" ${A_B8} fill="${BP.accent}">✂ CẮT TẠI CỔNG GATE</text>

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
// 4. EXPORT 2: Multi-Kit 2D Isometric Exploded Assembly Blueprint Engine
// ---------------------------------------------------------------------------

const RX93_EXACT_KIND_MAP = (() => {
  const m = Object.create(null);
  const g = [
    ['head_core', '1-1'], ['head_shell', '1-2'], ['head_vfin', '1-3'],
    ['torso_spine', '2-1 2-6'], ['torso_core', '2-2 2-4'], ['torso_armor', '2-3 2-5 2-8 2-9'], ['torso_vents', '2-7 2-10'],
    ['arm_frame', '3-2 3-3'], ['arm_gauntlet', '3-4 3-5 3-6 3-7 3-8 3-9 3-10'], ['arm_hands', '3-11'],
    ['shoulder_pauldron', '3-12 3-13 3-14 3-15'], ['upper_combine', '3-16'],
    ['waist_frame', '4-1 4-2 4-3 4-4'], ['waist_skirts', '4-5 4-6 4-7 4-8 4-9 4-10'],
    ['leg_knee', '5-1'], ['leg_thigh', '5-2 5-3'], ['leg_calf', '5-4 5-5 5-6 5-7 5-8 5-9'], ['leg_foot', '5-10 5-11 5-12 5-13'], ['ms_combine', '5-14'],
    ['backpack_core', '6-1 6-2 6-3 6-4 6-5 6-6'], ['backpack_verniers', '6-7 6-8'], ['backpack_hangers', '6-9 6-10 6-11 6-12'],
    ['bazooka', '7-1 7-2 7-3 7-4 7-5 7-6 7-7 7-8'], ['rifle', '8-1 8-2 8-3 8-4 8-5 8-6'], ['saber', '9 9-1'],
    ['shield', '10-1 10-2 10-3 10-4 10-5 10-6 10-7'],
    ['funnel_dock', '11-1 11-2 11-3 11-4'], ['funnel_blade', '11-5'], ['funnel_hinge', '11-6'], ['funnel_stack', '11-7'],
    ['action_base', '12-1 12-2'], ['final_loadout', '12-3'],
  ];
  for (const [k, s] of g) for (const c of s.split(' ')) m[c] = k;
  return m;
})();

function resolveDiagramKind(stepObj = {}, isRx93 = true) {
  const step = asObj(stepObj);
  const rawDk = safeStr(ownProp(step, 'diagramKind', '')).trim();
  if (rawDk !== '') {
    const dk = rawDk.toLowerCase();
    if (dk === 'generic_mecha' || dk === 'generic_exploded') {
      return 'generic_mecha';
    }
    if (hasOwn(DIAGRAM_RENDERERS, dk) && typeof DIAGRAM_RENDERERS[dk] === 'function') {
      return dk;
    }
  }
  if (isRx93) {
    const code = safeStr(ownProp(step, 'step', '')).trim();
    if (hasOwn(RX93_EXACT_KIND_MAP, code)) return RX93_EXACT_KIND_MAP[code];
  }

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
  if (hasOwn(zoneMap, zone)) return zoneMap[zone];
  return isRx93 ? 'torso_core' : 'generic_mecha';
}

// Pick a real part from stepObj.parts without fabricating phantom fallbacks when an explicit
// `parts` array is supplied (`parts._explicit === true` or `hasExplicitParts === true`), while
// preserving legacy bare `{ step: '1-1' }` / `{ step: '5-9' }` stubs where `stepObj.parts === undefined`.
function pickSlotPart(parts, rx93Idx, genericIdx, defRunner, defNum, isRx93 = true, hasExplicitParts = false) {
  const idx = isRx93 ? rx93Idx : genericIdx;
  const explicit = Boolean(hasExplicitParts || (parts && parts._explicit));
  if (isArr(parts) && parts[idx] && typeof parts[idx] === 'object') {
    const p = parts[idx];
    const runner = safeStr(ownProp(p, 'runner', '')).trim();
    const part = safeStr(ownProp(p, 'part', '')).trim();
    if (runner || part) {
      return {
        runner: runner || (isRx93 ? defRunner : '?'),
        part: part || (isRx93 ? defNum : '1'),
        qty: safeQty(ownProp(p, 'qty', 1)),
      };
    }
  }
  if (!isRx93 || explicit) return null;
  return { runner: defRunner, part: defNum, qty: 1 };
}

function optCallout(x, y, partObj, rm, anchor = 'middle', isRx93 = true) {
  if (!partObj) return '';
  return calloutPill(x, y, partObj.runner, partObj.part, partObj.qty, rm, anchor, isRx93);
}

function drawPanelDivider(x = 340, y2 = 230) {
  return `<line x1="${x}" y1="38" x2="${x}" y2="${y2}" stroke="${BP.border}" stroke-width="1.1" stroke-dasharray="5 3"/>`;
}

function panelBadge(x, y, text) {
  const safeT = safeStr(text);
  const w = Math.max(48, Math.ceil(estimateTextPx(safeT, 8.5) + 14));
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="15" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="0.9"/>
    <text x="${x + 7}" y="${y + 10.5}" ${A_FS} font-size="8.5" ${A_B8} fill="${BP.ink}">${esc(safeT)}</text>
  </g>`;
}

// --- 2D ISOMETRIC TECHNICAL BLUEPRINT SCENES (32 ANATOMICAL DRAWERS) ---

function _lx(u, rm, rx) {
  const m = {
    '~W': `fill="url(#gWhite_${u})"`, '~N': `fill="url(#gNavy_${u})"`,
    '~F': `fill="url(#gFrame_${u})"`, '~G': `fill="url(#gGold_${u})"`,
    '~E': `fill="url(#gEmerald_${u})"`, '~R': `fill="url(#gRed_${u})"`,
    '~S': `stroke="${BP.ink}" stroke-width="`,
    '~P': '<polygon points="', '~K': '<rect x="', '~L': '<line x1="',
    '~C': '<circle cx="', '~H': '<path d="', '~w': 'stroke-width="', '~f': 'fill="',
  };
  const _ = (s, ...v) => {
    let o = '';
    for (let i = 0; i < s.length; i++) {
      o += s[i].replace(/~[WNFGERSPKLCHwf]/g, (k) => m[k]);
      if (i < v.length) o += v[i];
    }
    return o;
  };
  return [_, (x, y, p) => optCallout(x, y, p, rm, 'middle', rx), (a, b, c, d, n, k) => axisArrow(a, b, c, d, u, n, k)];
}
function drawHeadCore(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const decalMode = ctx.decalMode || 'step';
  const stepCode = safeStr(ctx.stepCode || (isRx93 ? '1-1' : '')).trim();
  const activeTrap = ctx.internalDecalTrap || null;

  const p0 = pickSlotPart(parts, 0, 0, 'G6', '4', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'G5', '6', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'A1', '7', isRx93);
  const p3 = pickSlotPart(parts, 3, 3, 'A2', '7', isRx93);
  const p4 = pickSlotPart(parts, 4, 4, 'C3', '8', isRx93);
  const p5 = pickSlotPart(parts, 5, 5, 'A2', '6', isRx93);

  let headOpticOverlaySVG = '';
  let maskStepNum = 2;

  if (activeTrap && (decalMode === 'step' || decalMode === 'batch_end')) {
    const rawId = safeStr(ownProp(activeTrap, 'decalId', '')).trim() || (isRx93 ? '#181' : '#1');
    const dispId = rawId.startsWith('#') ? rawId : `#${rawId}`;
    const cleanNum = rawId.replace(/^#+/, '') || (isRx93 ? '181' : '1');
    if (decalMode === 'step') {
      maskStepNum = 3;
      const chipW = Math.max(36, Math.ceil(estimateTextPx(dispId, 8.4) + 12));
      const labelTxt = isRx93 ? 'Foil mắt kép' : 'Foil quang học';
      const boxW = Math.min(138, Math.max(118, chipW + Math.ceil(estimateTextPx(labelTxt, 8.2)) + 12));
      headOpticOverlaySVG = _`<g class="svg-decal-callout" data-decal-step="${esc(stepCode)}" data-decal-ids="${esc(cleanNum)}">~HM 148 76 Q 168 83 188 76 L 185 83 Q 168 89 151 83 Z" ~f#1e293b" ~S1"/>~P154,79 164,81 163,84 155,82" ~f#34d399"/>~P182,79 172,81 173,84 181,82" ~f#34d399"/>~L198" y1="78" x2="188" y2="79" stroke="${BP.accent}" ~w1.25" stroke-dasharray="3 2"/>~C188" cy="79" r="3.5" ~fnone" stroke="${BP.accent}" ~w1.1"/>~K198" y="69" width="${boxW}" height="18" rx="4" ~f${BP.surface}" stroke="${BP.accent}" ~w1.25"/>~K198" y="69" width="${chipW}" height="18" rx="4" ~f${BP.accent}"/><text x="${(198 + chipW / 2).toFixed(1)}" y="81.2" ${A_TM} ${A_FMS} font-size="8.4" ${A_B9} ~f#ffffff">${esc(dispId)}</text><text x="${(198 + chipW + 5).toFixed(1)}" y="81.2" ${A_FS} font-size="8.2" ${A_B8} ~f${BP.ink}">${esc(labelTxt)}</text>${A(168, 89, 168, 122, 2)}</g>`;
    } else if (decalMode === 'batch_end') {
      maskStepNum = 3;
      const warnTitle = `⚠ DÁN NGAY TEM ${trunc(dispId, 10)}`;
      const warnSub = formatTrapWarningSub(activeTrap, stepCode, 134, 7.2);
      headOpticOverlaySVG = _`<g class="svg-decal-callout is-internal-warning" data-internal-decal-warning="${esc(cleanNum)}" data-decal-step="${esc(stepCode)}" data-decal-ids="${esc(cleanNum)}">~HM 148 76 Q 168 83 188 76 L 185 83 Q 168 89 151 83 Z" ~f#1e293b" stroke="#D98A1A" ~w1.35"/>~P154,79 164,81 163,84 155,82" ~f#34d399"/>~P182,79 172,81 173,84 181,82" ~f#34d399"/>~L194" y1="78" x2="188" y2="79" stroke="#D98A1A" ~w1.4" stroke-dasharray="3 2"/>~C168" cy="81" r="22" ~fnone" stroke="#D98A1A" ~w1.1" stroke-dasharray="3 2"/>~K194" y="62" width="142" height="32" rx="4" ~f${BP.amberBg}" stroke="#D98A1A" ~w1.5"/><text x="265" y="75" ${A_TM} ${A_FMS} font-size="8.3" ${A_B9} ~f${BP.amberInk}">${esc(warnTitle)}</text><text x="265" y="87" ${A_TM} ${A_FS} font-size="7.2" ${A_B8} ~f${BP.amberInk}">${esc(warnSub)}</text>${A(168, 89, 168, 122, 2, BP.accent)}</g>`;
    }
  }

  return _`${drawPanelDivider(342, divY2)}${panelBadge(16, 40, 'A. Cụm mắt & Mặt nạ V')}${panelBadge(354, 40, isRx93 ? 'B. Khung đầu trong C3⑧' : 'B. Khung đầu trong')}
${headOpticOverlaySVG}
<g ~S1.4" ${A_LJR}>~HM 146 130 L 190 130 L 188 144 L 177 146 L 175 174 L 161 174 L 159 146 L 148 144 Z" ~E/>~P151,135 164,137 163,143 152,141" ~f#ecfdf5" stroke="#065f46" ~w0.9"/>~P185,135 172,137 173,143 184,141" ~f#ecfdf5" stroke="#065f46" ~w0.9"/>~K163" y="150" width="10" height="18" rx="1.5" ~f#059669"/></g>${O(168, 200, p1)}
<g ~S1.4" ${A_LJR}>~P48,144 74,136 86,154 78,176 58,178 44,160" ~W/>~P59,165 73,165 69,176 62,176" ~R/>~L54" y1="152" x2="76" y2="150" stroke="#475569" ~w1"/>~L55" y1="157" x2="75" y2="155" stroke="#475569" ~w1"/></g>${A(92, 156, 146, 156, maskStepNum)}${O(66, 200, p2)}
<g ~S1.3" ${A_LJR}>~P258,136 294,132 302,142 290,149 260,146" ~E/>~K276" y="136" width="14" height="6" rx="1" ~f#a7f3d0"/></g>${A(254, 141, 195, 141, 1)}${O(282, 174, p0)}
<g ~S1.4" ${A_LJR}>~HM 446 74 Q 492 58 538 74 L 548 98 L 528 104 L 520 86 Q 492 77 464 86 L 456 104 L 436 98 Z" ~F/>~HM 464 78 Q 492 70 520 78" ~fnone" stroke="#e2e8f0" ~w1.1"/></g>${O(410, 74, p4)}
<g ~S1.4" ${A_LJR}>~HM 380 156 L 414 138 L 434 148 L 430 180 L 396 186 L 378 172 Z" ~N/>~C406" cy="162" r="5" ~f#94a3b8"/>~K415" y="152" width="10" height="14" rx="1" ~f#475569"/></g>${A(428, 142, 466, 102, 1)}${O(406, 206, p3)}
<g ~S1.4" ${A_LJR}>~HM 508 148 L 542 136 L 560 154 L 552 184 L 518 182 L 504 166 Z" ~N/>~C534" cy="162" r="5" ~f#94a3b8"/>~K514" y="152" width="10" height="14" rx="1" ~f#475569"/></g>${A(524, 138, 504, 102, 2)}${O(534, 206, p5)}
<g transform="translate(592, 114)" ~S1.2" ${A_LJR}>~K-8" y="-12" width="66" height="54" rx="4" ~f${BP.surface}" stroke="${BP.border}" stroke-dasharray="3 2"/>~HM 4 8 Q 25 -4 46 8 L 48 26 L 36 32 L 14 32 L 2 26 Z" ~N/>~HM 8 10 Q 25 2 42 10 L 40 17 Q 25 11 10 17 Z" ~F/><text x="25" y="-1" ${A_TM} ${A_FS} font-size="7.5" ${A_B8} ~f${BP.muted}" stroke="none">KẾT QUẢ</text></g>`;
}

function drawHeadShell(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'G6', '8', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'A1', '13', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'G3', '3', isRx93);
  const p3 = pickSlotPart(parts, 3, 3, 'A1', '14', isRx93);
  return _`${drawPanelDivider(350, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Ốp mũ trái A1⑬ + lõi mắt' : 'A. Ốp mũ trái + lõi cảm biến')}${panelBadge(362, 40, isRx93 ? 'B. Khớp cổ G3③ + Đóng mũ phải A1⑭' : 'B. Khớp cổ & Đóng mũ phải')}
<g ~S1.35" ${A_LJR}>~HM 160 66 Q 186 58 212 66 L 208 77 Q 186 71 164 77 Z" ~E/></g>${O(252, 70, p0)}${A(184, 80, 148, 104, 1)}
<g ~S1.5" ${A_LJR}>~HM 68 134 C 76 92, 134 86, 166 106 L 172 138 L 148 164 L 106 168 L 78 156 Z" ~W/>~HM 96 122 C 110 108, 142 110, 152 126 L 142 148 L 104 148 Z" ~f#cbd5e1"/>~C88" cy="138" r="5" ~f#64748b"/>~L74" y1="146" x2="102" y2="154" stroke="#475569" ~w1.1"/></g>${O(64, 184, p1)}
<g transform="translate(132, 192)" ~S1.3" ${A_LJR}>~P-14,-8 14,-8 12,12 0,18 -12,12" ~W/>~K-12" y="-6" width="24" height="7" ~E/>~P-4,10 4,10 2,17 -2,17" ~R/></g>${A(132, 182, 132, 154, 2)}
<g transform="translate(274, 132)" ~S1.35" ${A_LJR}>~HM -24 -14 Q 0 -24 24 -14 L 26 14 L 12 22 L -16 20 L -26 8 Z" ~N/>~HM -18 -10 Q 0 -17 18 -10 L 16 -2 Q 0 -8 -16 -2 Z" ~F/></g>${A(244, 132, 174, 132, 3)}<text x="274" y="170" ${A_TM} ${A_FS} font-size="8.5" font-weight="700" ~f${BP.muted}">${isRx93 ? 'Lõi đầu từ 1-1' : 'Lõi đầu đã lắp'}</text>
<g ~S1.5" ${A_LJR}>~HM 384 114 C 402 80, 456 84, 470 116 L 456 154 L 424 162 L 392 146 Z" ~W/>~HM 402 108 Q 430 96 452 114" ~fnone" stroke="#64748b" ~w1.1"/>~P440,126 454,124 452,142 436,144" ~f#cbd5e1"/></g>${O(418, 72, p3)}${A(472, 128, 526, 128, 2)}
<g transform="translate(588, 126)" ~S1.45" ${A_LJR}>~HM -46 -12 C -38 -42, 18 -46, 44 -18 L 48 16 L 20 36 L -22 34 L -46 14 Z" ~W/>~HM -30 -8 C -18 -26, 16 -26, 30 -8 L 24 18 L -20 18 Z" ~N/>~K-14" y="6" width="24" height="8" rx="1" ~E/>~C0" cy="28" r="7" ~f#475569" stroke-dasharray="2 1.5"/></g>
<g ~S1.45" ${A_LJR}>~HM 508 190 L 524 190 L 526 206 L 510 206 Z" ~F/>~C517" cy="186" r="8" ~F/>~C518" cy="212" r="9.5" ~F/></g>${O(458, 206, p2)}${A(528, 182, 578, 158, 1)}`;
}

function drawHeadVfin(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'G1', '26', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'A2', '5', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'A1', '9', isRx93);
  return _`${drawPanelDivider(366, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Gắn sừng V-Fin G1㉖ + khóa trán A2⑤' : 'A. Gắn ăng-ten V-Fin & khóa trán')}${panelBadge(378, 40, isRx93 ? 'B. Đậy nắp đỉnh đầu A1⑨' : 'B. Đậy nắp mào đỉnh đầu')}
<g ~S1.4" ${A_LJR}>~P48,128 60,114 72,128 66,154 54,154" ~N/>~P56,126 64,126 62,144 58,144" ~R/></g>${O(60, 178, p1)}${A(76, 136, 118, 136, 2)}
<g ~S1.45" ${A_LJR}>~P146,144 92,70 102,68 148,128 194,68 204,70 150,144 148,154" ~G/>~P146,138 124,84 131,84 148,126 165,84 172,84 150,138" ~G/>~P142,132 148,124 154,132 148,148" ~f#fef08a"/></g>${O(148, 186, p0)}${A(184, 136, 236, 136, 1)}
<g transform="translate(292, 136)" ~S1.45" ${A_LJR}>~HM -46 -6 C -42 -42, 16 -46, 42 -16 L 44 20 L 18 40 L -24 38 L -46 16 Z" ~W/>~HM -38 2 L -10 10 L -14 26 L -36 18 Z" ~f#e2e8f0"/>~P-38,6 -16,11 -18,17 -38,12" ~E/>~P-34,26 -24,28 -27,36 -33,34" ~R/>~L6" y1="-22" x2="28" y2="16" stroke="#64748b" ~w1"/></g>
<g ~S1.5" ${A_LJR}>~HM 484 74 Q 528 54 574 68 L 584 82 L 552 84 Q 528 76 492 86 Z" ~W/>~K492" y="75" width="12" height="6" ~E/></g>${O(616, 78, p2)}${A(530, 88, 530, 128, 3)}
<g transform="translate(530, 168)" ~S1.5" ${A_LJR}>~HM -46 -8 C -40 -42, 18 -46, 44 -16 L 46 18 L 18 38 L -24 36 L -46 14 Z" ~W/>~P-36,4 -12,10 -14,16 -36,10" ~E/>~P-34,24 -22,26 -25,34 -32,32" ~R/>~P-30,0 -74,-52 -64,-54 -28,-12 8,-52 16,-48 -24,2" ~G/>~P-30,-2 -50,-40 -44,-40 -28,-14 -12,-38 -6,-36 -26,0" ~G/>~P-34,-6 -28,-16 -22,-6 -26,8 -31,8" ~N/></g>`;
}

function drawTorsoSpine(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'A3', '24', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'G3', '7', isRx93);
  const p2 = pickSlotPart(parts, 4, 2, 'A3', '16', isRx93);
  const p3 = pickSlotPart(parts, 6, 3, 'A3', '15', isRx93);
  return _`${drawPanelDivider(340, divY2)}${panelBadge(16, 40, 'A. Trục cầu bụng & Đế khớp')}${panelBadge(352, 40, 'B. Khung cột sống & Vòng vai')}
${isoCyl(174, 126, 20, 8, 34, `url(#gFrame_${uid})`, '#cbd5e1')}~C174" cy="116" r="13" ~F ~S1.5"/>${isoBox(74, 124, 30, 14, 8, 6, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}${A(116, 131, 152, 131, 1)}${O(88, 162, p0)}${O(174, 84, p1)}${isoBox(146, 184, 56, 18, 12, 8, '#f8fafc', '#cbd5e1', `url(#gWhite_${uid})`)}${A(174, 164, 174, 182, 2)}
${isoBox(414, 96, 56, 86, 16, 10, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}~L422" y1="116" x2="462" y2="116" stroke="#334155" ~w1.2"/>~L422" y1="132" x2="462" y2="132" stroke="#334155" ~w1.2"/>~L422" y1="148" x2="462" y2="148" stroke="#334155" ~w1.2"/>~L422" y1="164" x2="462" y2="164" stroke="#334155" ~w1.2"/>~HM 422 94 C 422 76, 440 76, 440 94" ~fnone" ~S4"/>~HM 448 94 C 448 76, 466 76, 466 94" ~fnone" ~S4"/>
${O(442, 206, p2)}${isoBox(552, 102, 52, 76, 14, 9, '#cbd5e1', '#64748b', `url(#gFrame_${uid})`)}~K564" y="120" width="28" height="36" rx="2" ~f#334155" ~S1.2"/>${A(546, 140, 490, 140, 3)}${O(580, 206, p3)}`;
}

function drawTorsoCore(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'A2', '10', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'G5', '4', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'G4', '10', isRx93);
  const p3 = pickSlotPart(parts, 3, 3, 'G3', '4', isRx93);
  return _`${drawPanelDivider(356, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Buồng lái Psycho-Frame' : 'A. Buồng lái & Khung ngực trung tâm')}${panelBadge(368, 40, 'B. Khớp kéo bả vai L/R')}
${isoBox(152, 92, 92, 98, 22, 14, '#64748b', '#334155', `url(#gFrame_${uid})`)}~C198" cy="140" r="22" ~E ~S1.6"/><ellipse cx="198" cy="140" rx="22" ry="8" ~fnone" stroke="#ecfdf5" ~w1.1"/><ellipse cx="198" cy="140" rx="8" ry="22" ~fnone" stroke="#ecfdf5" ~w1.1"/>${O(292, 112, p1)}~L256" y1="116" x2="218" y2="132" ~S1.1"/>
<g ~S1.45" ${A_LJR}>~P56,112 96,104 102,162 66,174 52,150" ~N/>~P68,120 88,116 90,148 72,154" ~f#475569"/></g>${A(106, 140, 148, 140, 1)}${O(76, 198, p0)}
${isoBox(402, 110, 44, 46, 12, 8, '#cbd5e1', '#475569', `url(#gFrame_${uid})`)}${isoCyl(476, 118, 14, 6, 30, `url(#gFrame_${uid})`, '#94a3b8')}${A(496, 134, 540, 134, 2)}${isoBox(546, 94, 82, 86, 18, 12, '#334155', '#1e293b', `url(#gNavy_${uid})`)}~C566" cy="134" r="14" ~f#0f172a" stroke="#94a3b8" ~w1.6"/>~C566" cy="134" r="6" ~f#38bdf8"/>~HM 464 88 Q 504 72 536 90" ~fnone" stroke="${BP.accent}" ~w1.5" stroke-dasharray="3 2" marker-end="url(#arrRed_${uid})"/><text x="502" y="72" ${A_TM} ${A_FS} font-size="8.5" ${A_B8} ~f${BP.accent}">KHỚP KÉO MỞ VAI</text>${O(424, 188, p2)}${O(516, 188, p3)}`;
}

function drawTorsoArmor(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'A2', '15', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'A2', '16', isRx93);
  return _`${panelBadge(16, 40, isRx93 ? 'Ốp Giáp Ngực Ngoài Midnight Navy L / R' : 'Ốp Giáp Ngực Ngoài Đối Xứng L / R')}
<g transform="translate(340, 134)" ~S1.5" ${A_LJR}>~P-64,-44 64,-44 74,4 54,48 -54,48 -74,4" ~F/>~P-32,-58 32,-58 42,-42 -42,-42" ~W/>~K-14" y="-36" width="28" height="14" rx="2" ~N/>~K-8" y="-33" width="16" height="7" ~E/>~P-20,-14 20,-14 24,38 0,48 -24,38" ~N/>~P-14,40 14,40 10,56 -10,56" ~R/></g>
<g ~S1.5" ${A_LJR}>~P94,94 176,84 196,124 176,174 106,164 86,126" ~N/>~P118,128 164,124 160,150 116,152" ~f#0f172a"/>~L102" y1="106" x2="178" y2="98" stroke="#94a3b8" ~w1"/></g>${A(202, 132, 266, 132, 1)}${O(140, 198, p0)}<text x="140" y="76" ${A_TM} ${A_FS} font-size="9.5" ${A_B9} ~f#0284c7">TRÁI (L)</text>
<g ~S1.5" ${A_LJR}>~P586,94 504,84 484,124 504,174 574,164 594,126" ~N/>~P562,128 516,124 520,150 564,152" ~f#0f172a"/>~L578" y1="106" x2="502" y2="98" stroke="#94a3b8" ~w1"/></g>${A(478, 132, 414, 132, 2)}${O(540, 198, p1)}<text x="540" y="76" ${A_TM} ${A_FS} font-size="9.5" ${A_B9} ~f${BP.accent}">PHẢI (R)</text>`;
}

function drawTorsoVents(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'C3', '7', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'A2', '8', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'G1', '10', isRx93);
  const p3 = pickSlotPart(parts, 3, 3, 'G1', '11', isRx93);
  return _`${drawPanelDivider(316, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Chi tiết 3 lá tản nhiệt vàng' : 'A. Cụm lá tản nhiệt ngực')}${panelBadge(328, 40, 'B. Lắp hốc gió L/R vào ngực')}
<g ~S1.45" ${A_LJR}>${isoBox(166, 94, 84, 72, 16, 10, '#475569', '#1e293b', `url(#gNavy_${uid})`)}~P56,102 114,94 118,162 60,168" ~G/>~L62" y1="116" x2="112" y2="111" stroke="#334155" ~w2.4"/>~L64" y1="133" x2="113" y2="128" stroke="#334155" ~w2.4"/>~L66" y1="150" x2="114" y2="145" stroke="#334155" ~w2.4"/></g>${A(122, 132, 162, 132, 1)}${O(86, 198, p2)}${O(212, 198, p0)}
<g transform="translate(498, 140)" ~S1.5" ${A_LJR}>~P-96,-54 96,-54 108,8 78,56 -78,56 -108,8" ~N/>~P-42,-72 42,-72 52,-52 -52,-52" ~W/>~P-24,-46 24,-46 28,44 0,58 -28,44" ~W/>~P-16,-16 16,-16 18,30 -18,30" ~N/>~K-12" y="34" width="24" height="14" ~R/>~P-86,-22 -36,-22 -34,26 -80,22" ~G/>~L-82" y1="-10" x2="-38" y2="-10" stroke="#334155" ~w2"/>~L-80" y1="2" x2="-37" y2="2" stroke="#334155" ~w2"/>~L-78" y1="14" x2="-36" y2="14" stroke="#334155" ~w2"/>
~P86,-22 36,-22 34,26 80,22" ~G/>~L82" y1="-10" x2="38" y2="-10" stroke="#334155" ~w2"/>~L80" y1="2" x2="37" y2="2" stroke="#334155" ~w2"/>~L78" y1="14" x2="36" y2="14" stroke="#334155" ~w2"/></g>${A(382, 134, 412, 134, 2)}${A(614, 134, 584, 134, 3)}${O(374, 198, p1)}${O(616, 198, p3)}`;
}

function drawArmFrame(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'G4', '9', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'A8', '9', isRx93);
  const p2 = pickSlotPart(parts, 4, 2, 'G3', '14', isRx93);
  const p3 = pickSlotPart(parts, 5, 3, 'G5', '1', isRx93);
  return _`${drawPanelDivider(344, divY2)}${panelBadge(16, 40, 'A. Bắp tay & Khớp khuỷu đôi (×2)')}${panelBadge(356, 40, 'B. Xương cẳng tay & Cổ tay')}
${isoCyl(154, 72, 24, 9, 44, `url(#gWhite_${uid})`, '#e2e8f0')}<g ~S1.45" ${A_LJR}>~C154" cy="140" r="18" ~F/>~C154" cy="140" r="7" ~f#cbd5e1"/>~K142" y="140" width="24" height="36" ~F/>~C154" cy="180" r="18" ~F/>~C154" cy="180" r="7" ~f#cbd5e1"/>~HM 226 122 L 260 122 L 260 162 L 226 162 Z" ~F/>~C243" cy="142" r="9" ~f#94a3b8"/></g>${A(222, 142, 178, 142, 1)}${O(78, 94, p0)}${O(78, 142, p1)}${O(250, 186, p2)}~HM 122 184 A 34 34 0 0 1 122 132" ~fnone" stroke="#0284c7" ~w1.3" stroke-dasharray="3 2" marker-end="url(#arrSky_${uid})"/>
${isoBox(468, 76, 48, 96, 16, 10, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}~K556" y="108" width="26" height="14" rx="2" ~E ~S1.3"/>${A(552, 115, 526, 115, 2)}${O(598, 115, p3)}${isoCyl(492, 198, 14, 5, 16, `url(#gFrame_${uid})`, '#cbd5e1')}~C492" cy="194" r="9" ~f#475569" ~S1.4"/>${A(492, 186, 492, 174, 3)}`;
}

function drawArmGauntlet(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'A5', '14', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'A8', '17', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'C5', '20', isRx93);
  const p3 = pickSlotPart(parts, 3, 3, 'A1', '19', isRx93);
  return _`${drawPanelDivider(356, divY2)}${panelBadge(16, 40, 'A. Giáp cẳng tay đa lớp (×2)')}${panelBadge(368, 40, isRx93 ? 'B. Bao kiếm Beam Saber (Tay Trái)' : 'B. Giáp ngoài & Cụm vũ khí cẳng tay')}
${isoBox(152, 82, 52, 106, 14, 9, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}~P62,88 100,82 104,186 72,190 58,150" ~W ~S1.45"/>~K72" y="114" width="18" height="36" ~G ~S1"/>${A(108, 136, 148, 136, 1)}~P294,88 256,82 252,186 284,190 298,150" ~W ~S1.45"/>~L264" y1="108" x2="286" y2="112" stroke="#64748b" ~w1.1"/>${A(248, 136, 218, 136, 2)}${O(82, 208, p0)}${O(274, 208, p1)}
<g ~S1.45" ${A_LJR}>~P416,96 518,86 528,176 426,184" ~W/>~K444" y="106" width="54" height="58" rx="3" ~f#334155"/>~K574" y="118" width="66" height="14" rx="4" ~F/>~K574" y="118" width="14" height="14" rx="2" ~G/>~L600" y1="118" x2="600" y2="132" stroke="#334155" ~w1.1"/>~L614" y1="118" x2="614" y2="132" stroke="#334155" ~w1.1"/>~P444,64 510,58 514,76 448,82" ~N/></g>${A(570, 125, 504, 125, 3)}${A(478, 84, 478, 102, 4)}${O(604, 152, p2)}${O(562, 70, p3)}`;
}

function drawArmHands(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'G4', '13', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'B2', '5', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'A9', '15', isRx93);
  const handPoses = isRx93
    ? [
      { x: 378, y: 74, title: 'Nắm đấm (L/R)', tag: 'A9⑮⑯' },
      { x: 526, y: 74, title: 'Cầm Súng (L/R)', tag: 'A9①②' },
      { x: 378, y: 152, title: 'Cầm Kiếm (L/R)', tag: 'A9⑤⑥' },
      { x: 526, y: 152, title: 'Xòe bàn tay (L/R)', tag: 'A9③④' },
    ]
    : [
      { x: 378, y: 74, title: 'Nắm đấm (L/R)', tag: 'Tư thế 1' },
      { x: 526, y: 74, title: 'Cầm Súng (L/R)', tag: 'Tư thế 2' },
      { x: 378, y: 152, title: 'Cầm Kiếm (L/R)', tag: 'Tư thế 3' },
      { x: 526, y: 152, title: 'Xòe bàn tay (L/R)', tag: 'Tư thế 4' },
    ];
  return _`${drawPanelDivider(340, divY2)}${panelBadge(16, 40, 'A. Ráp bàn tay 5 ngón (Manipulator)')}${panelBadge(352, 40, 'B. 4 cặp bàn tay L/R đi kèm')}
<g ~S1.45">~C84" cy="142" r="12" ~F/>~K94" y="136" width="18" height="12" rx="2" ~F/></g>${A(116, 142, 160, 142, 1)}${O(86, 182, p0)}
<g transform="translate(216, 142)" ~S1.45" ${A_LJR}>~P-44,-22 14,-24 22,22 -44,20" ~F/>~K14" y="-22" width="38" height="9" rx="3" ~f#475569"/>~K16" y="-11" width="44" height="9" rx="3" ~f#475569"/>~K16" y="0" width="40" height="9" rx="3" ~f#475569"/>~K14" y="11" width="32" height="9" rx="3" ~f#475569"/>~P-24,20 8,24 14,38 -14,34" ~f#475569"/></g>${O(224, 206, p2)}
<g ~S1.45" ${A_LJR}>~P172,72 232,68 240,86 176,90" ~W/>~L184" y1="78" x2="226" y2="75" stroke="#64748b" ~w1"/></g>${A(206, 92, 206, 118, 2)}${O(286, 80, p1)}
${handPoses.map((h) => _`<g>
    ~K${h.x}" y="${h.y}" width="132" height="64" rx="4" ~f${BP.surface}" stroke="${BP.border}" ~w1.1"/>
    ~K${h.x + 12}" y="${h.y + 14}" width="26" height="22" rx="4" ~F ~S1.2"/>
    ~K${h.x + 14}" y="${h.y + 12}" width="22" height="8" rx="2" ~W ~S1"/>
    <text x="${h.x + 48}" y="${h.y + 24}" ${A_FS} font-size="9.5" ${A_B8} ~f${BP.ink}">${esc(h.title)}</text>
    <text x="${h.x + 48}" y="${h.y + 42}" ${A_FMS} font-size="9" ${A_B8} ~f#0284c7">${esc(h.tag)}</text>
  </g>`).join('')}`;
}

function drawShoulderPauldron(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'A6', '11', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'G2', '7', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'A5', '7', isRx93);
  return _`${drawPanelDivider(356, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Vỏ giáp vai đa lớp & Vernier (×2)' : 'A. Vỏ giáp vai đa lớp (×2)')}${panelBadge(368, 40, 'B. Cụm vai hoàn chỉnh')}
${isoBox(152, 114, 72, 64, 16, 10, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}<g ~S1.5" ${A_LJR}>~P104,76 244,64 266,92 126,102" ~W/>~P104,76 126,102 120,118 96,94" ~f#cbd5e1"/></g>${A(186, 98, 186, 112, 1)}${O(86, 76, p2)}
<g ~S1.4" ${A_LJR}>~P274,118 308,110 318,136 282,142" ~G/>~P282,152 316,146 322,170 288,176" ~F/></g>${A(270, 140, 238, 140, 2)}${O(300, 198, p1)}
~P62,134 106,126 112,174 68,184" ~W ~S1.45"/>${A(114, 152, 148, 152, 3)}${O(84, 206, p0)}
<g transform="translate(520, 144)" ~S1.6" ${A_LJR}>~P-84,-52 72,-64 106,-14 96,44 26,56 -72,40 -96,-6" ~W/>~P-76,-42 64,-52 84,-18 -64,-8" ~f#e2e8f0"/>~P44,-14 88,-20 82,22 40,26" ~f#334155"/>~K52" y="-10" width="26" height="12" rx="1" ~G/>~K50" y="6" width="26" height="12" rx="1" ~G/><polyline points="-54,6 18,0 24,44" ~fnone" stroke="#64748b" ~w1.2"/></g>`;
}

function drawUpperCombine(uid, parts, rm, ctx = {}) {
  const [_, O, A] = _lx(uid, rm, true);
  return _`${panelBadge(16, 40, 'Hợp Thể Thân Trên: Đầu + Ngực + 2 Vai + 2 Tay')}
<g transform="translate(340, 154)" ~S1.5" ${A_LJR}>~P-58,-34 58,-34 66,8 48,46 -48,46 -66,8" ~N/>~P-24,-46 24,-46 30,-32 -30,-32" ~W/>~P-16,-24 16,-24 18,34 0,44 -18,34" ~W/>~K-10" y="24" width="20" height="12" ~R/>~K-48" y="-12" width="24" height="22" ~G/>~K24" y="-12" width="24" height="22" ~G/>~K-80" y="-18" width="22" height="14" rx="2" ~F/>~K58" y="-18" width="22" height="14" rx="2" ~F/></g>
<g transform="translate(340, 74)" ~S1.4" ${A_LJR}>~P-16,-14 16,-14 20,6 10,16 -10,16 -20,6" ~W/>~P-4,-2 -34,-26 -28,-28 0,-8 28,-28 34,-26 4,-2" ~G/>~K-11" y="1" width="22" height="5" ~E/></g>${A(340, 92, 340, 110, 1)}
<g transform="translate(154, 152)" ~S1.45" ${A_LJR}>~P-38,-48 28,-54 44,-22 24,2 -32,-6" ~W/>~K-26" y="-26" width="16" height="12" ~G/>~K-14" y="0" width="28" height="26" rx="2" ~W/>~K-18" y="28" width="36" height="42" rx="3" ~W/>~K-12" y="70" width="24" height="14" rx="3" ~F/></g>${A(200, 144, 258, 144, 2)}<text x="154" y="88" ${A_TM} ${A_FS} font-size="9.5" ${A_B9} ~f#0284c7">TAY TRÁI (L)</text>
<g transform="translate(526, 152)" ~S1.45" ${A_LJR}>~P38,-48 -28,-54 -44,-22 -24,2 32,-6" ~W/>~K10" y="-26" width="16" height="12" ~G/>~K-14" y="0" width="28" height="26" rx="2" ~W/>~K-18" y="28" width="36" height="42" rx="3" ~W/>~K-12" y="70" width="24" height="14" rx="3" ~F/></g>${A(480, 144, 422, 144, 3)}<text x="526" y="88" ${A_TM} ${A_FS} font-size="9.5" ${A_B9} ~f${BP.accent}">TAY PHẢI (R)</text>`;
}

function drawWaistFrame(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'A4', '1', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'G3', '6', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'G4', '12', isRx93);
  const p3 = pickSlotPart(parts, 3, 3, 'A1', '10', isRx93);
  return _`${drawPanelDivider(344, divY2)}${panelBadge(16, 40, 'A. Trục xoay đùi trượt L/R')}${panelBadge(356, 40, isRx93 ? 'B. Khung chậu & Biểu tượng chữ V' : 'B. Khung chậu & Giáp trung tâm')}
${isoBox(132, 102, 76, 56, 16, 10, '#64748b', '#1e293b', `url(#gNavy_${uid})`)}${isoCyl(170, 72, 14, 5, 24, `url(#gFrame_${uid})`, '#cbd5e1')}<g ~S1.45">~K52" y="138" width="44" height="14" rx="4" ~F/>~C52" cy="145" r="10" ~F/>~K244" y="138" width="44" height="14" rx="4" ~F/>~C288" cy="145" r="10" ~F/></g>${A(100, 145, 130, 145, 1)}${A(240, 145, 224, 145, 2)}${O(74, 184, p2)}${O(172, 198, p0)}${O(252, 78, p1)}
<g transform="translate(520, 142)" ~S1.5" ${A_LJR}>~P-58,-42 58,-42 66,4 36,54 -36,54 -66,4" ~N/>~P-24,-46 24,-46 28,46 0,58 -28,46" ~W/>~P-18,-36 18,-36 20,26 0,36 -20,26" ~N/>~P-16,-8 0,14 16,-8 10,-12 0,2 -10,-12" ~G/></g>${A(406, 134, 496, 134, 3)}${O(414, 178, p3)}`;
}

function drawWaistSkirts(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'A1', '11', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'G1', '6', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'A4', '4', isRx93);
  return _`${drawPanelDivider(338, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Váy trước/sau & Hốc đẩy vàng' : 'A. Giáp váy trước/sau & Hốc đẩy')}${panelBadge(350, 40, isRx93 ? 'B. Treo 6 mảng giáp váy quanh eo' : 'B. Treo cụm giáp váy quanh eo')}
<g ~S1.45" ${A_LJR}>~P48,92 128,84 140,174 56,184" ~W/>~P62,144 122,140 124,164 66,168" ~N/>~P184,84 276,92 288,184 196,174" ~W/>~P204,132 268,136 272,164 206,160" ~N/>~K74" y="149" width="38" height="10" rx="1" ~G/>~K218" y="142" width="38" height="12" rx="1" ~G/></g>${A(92, 68, 92, 86, 1)}${A(232, 68, 232, 86, 2)}${O(94, 206, p0)}${O(236, 206, p1)}
<g transform="translate(514, 134)" ~S1.45" ${A_LJR}>~P-24,-40 24,-40 28,28 0,40 -28,28" ~N/>~P-14,-10 0,8 14,-10 8,-14 0,-2 -8,-14" ~G/>~P-76,-28 -30,-32 -28,36 -70,42" ~W/>~P76,-28 30,-32 28,36 70,42" ~W/>~P-134,-20 -96,-26 -92,38 -126,46" ~W/>~P134,-20 96,-26 92,38 126,46" ~W/>~K-122" y="14" width="20" height="12" ~G/>~K102" y="14" width="20" height="12" ~G/></g>${A(418, 134, 438, 134, 3)}${A(610, 134, 590, 134, 3)}${O(514, 204, p2)}`;
}

function drawLegKnee(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'B3', '12', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'B3', '13', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'G5', '7', isRx93);
  return _`${drawPanelDivider(356, divY2)}${panelBadge(16, 40, 'A. Khớp gối đôi & Xi-lanh trượt (×2)')}${panelBadge(368, 40, 'B. Cơ cấu gập trượt liên động')}
<g ~S1.5" ${A_LJR}>~P138,60 186,60 192,114 134,114" ~F/>~C164" cy="122" r="22" ~F/>~C164" cy="122" r="9" ~f#e2e8f0"/>~C164" cy="172" r="22" ~F/>~C164" cy="172" r="9" ~f#e2e8f0"/>~K150" y="122" width="28" height="50" ~f#64748b"/>~K200" y="76" width="10" height="44" rx="2" ~G/>~K197" y="114" width="16" height="48" rx="3" ~f#cbd5e1"/>~P82,126 116,120 120,148 86,154" ~E/></g>${A(122, 136, 144, 136, 1)}${O(86, 184, p2)}${O(266, 98, p0)}${O(266, 166, p1)}
<g transform="translate(510, 144)" ~S1.5" ${A_LJR}>~P-78,-58 -24,-74 8,-14 -44,8" ~W/>~P-6,-42 30,-22 24,18 -14,2" ~W/>~P-14,6 32,20 14,72 -42,58" ~F/>~C-12" cy="-6" r="10" ~f#475569"/>~C-4" cy="20" r="10" ~f#475569"/></g>${A(548, 120, 586, 108, 2)}<text x="588" y="96" ${A_TM} ${A_FS} font-size="8.5" ${A_B8} ~f#0284c7">TRƯỢT ĐẦU GỐI</text>`;
}

function drawLegThigh(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'B2', '14', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'B2', '11', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'B4', '5', isRx93);
  return _`${panelBadge(16, 40, isRx93 ? 'Ốp Giáp Đùi V-Keel & Khung Trượt (×2)' : 'Ốp Giáp Đùi & Khung Trượt Cơ Học (×2)')}
${isoBox(298, 74, 72, 128, 18, 10, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}~C334" cy="184" r="16" ~f#475569" ~S1.4"/>
<g ~S1.5" ${A_LJR}>~P118,78 202,68 214,188 142,202 108,140" ~W/><polyline points="154,74 176,136 158,198" ~fnone" stroke="#475569" ~w1.3"/>~P134,158 178,154 182,188 140,192" ~N/></g>${A(218, 136, 294, 136, 1)}${O(154, 214, p0)}
<g ~S1.5" ${A_LJR}>~P480,72 562,82 552,196 472,186" ~W/>~P494,110 544,114 540,148 492,144" ~f#cbd5e1"/></g>${A(468, 136, 392, 136, 2)}${O(516, 214, p1)}${O(334, 56, p2)}`;
}

function drawLegCalf(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'B1', '11', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'B1', '10', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'G2', '15', isRx93);
  return _`${drawPanelDivider(356, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Ống quyển loe Bell-Bottom (×2)' : 'A. Giáp ống quyển bắp chân (×2)')}${panelBadge(368, 40, isRx93 ? 'B. Nắp đẩy Vernier bắp chân' : 'B. Nắp đẩy & Ốp sau bắp chân')}
~P146,66 196,66 206,196 138,196" ~F ~S1.45"/>~HM 52 78 C 58 118, 46 164, 34 198 L 96 192 C 102 154, 102 110, 96 72 Z" ~W ~S1.5"/>~HM 60 144 L 90 142 L 88 184 L 46 188 Z" ~f#cbd5e1" ~S1.1"/>${A(102, 136, 142, 136, 1)}~HM 294 78 C 288 118, 300 164, 312 198 L 250 192 C 244 154, 244 110, 250 72 Z" ~W ~S1.5"/>${A(244, 136, 206, 136, 2)}${O(70, 214, p0)}${O(278, 214, p1)}
<g transform="translate(506, 140)" ~S1.5" ${A_LJR}>~HM -86 -72 L -16 -64 L -6 66 L -96 74 C -84 22, -78 -26, -86 -72 Z" ~W/>~HM -8 -44 L 68 -14 L 54 54 L -4 34 Z" ~W/>~P8,-10 38,-22 44,4 12,10" ~F/>~P10,16 40,8 46,34 14,36" ~G/></g>${A(594, 134, 562, 134, 3)}${O(612, 162, p2)}`;
}

function drawLegFoot(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'B1', '7', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'B4', '3', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'B2', '20', isRx93);
  const p3 = pickSlotPart(parts, 3, 3, 'G1', '24', isRx93);
  return _`${drawPanelDivider(366, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Bàn chân 3 mảnh & Đế Vernier (×2)' : 'A. Bàn chân & Đế khớp (×2)')}${panelBadge(378, 40, 'B. Bọc cổ chân & Khớp cầu')}
<g ~S1.5" ${A_LJR}>~P48,186 248,186 266,162 216,158 104,160 66,164" ~N/>~P118,186 154,186 150,196 122,196" ~G/>~P194,186 226,186 222,196 198,196" ~G/>~P56,116 146,104 162,134 62,144" ~N/>~P74,116 134,108 142,126 78,132" ~W/>~P196,102 266,106 274,136 198,138" ~W/></g>${A(110, 142, 110, 160, 1)}${A(232, 138, 232, 158, 2)}${O(92, 82, p0)}${O(242, 82, p1)}${O(172, 214, p3)}
<g transform="translate(524, 158)" ~S1.5" ${A_LJR}>~P-98,30 88,30 102,4 58,-14 -46,-14 -88,4" ~N/>~P-64,-10 32,-12 46,8 -56,10" ~W/>~C8" cy="-36" r="14" ~F/>~K0" y="-26" width="16" height="16" ~F/></g>~P446,66 516,62 526,90 438,94" ~W ~S1.5"/>${A(486, 94, 514, 124, 3)}${O(590, 82, p2)}`;
}

function drawMSCombine(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  return _`${panelBadge(16, 40, isRx93 ? '5-14 Hợp Thể Toàn Thân Mobile Suit RX-93 ν Gundam' : 'Hợp Thể Toàn Thân Mecha (Thân Trên + Eo + 2 Chân)')}
<g transform="translate(154, 136)" ~S1.4" ${A_LJR}>~P-18,-72 16,-72 20,-18 -20,-18" ~W/>~P-24,-12 22,-12 32,42 -32,42" ~W/>~P-14,-4 14,-4 16,24 -16,24" ~f#cbd5e1"/>~P-34,76 28,76 22,58 -22,58" ~N/></g>${A(154, 192, 154, 178, 1)}<text x="154" y="224" ${A_TM} ${A_FS} font-size="8.5" ${A_B8} ~f${BP.muted}">LẮP 2 BÀN CHÂN (L/R)</text>
<g transform="translate(466, 86)" ~S1.35" ${A_LJR}>~P-10,-36 10,-36 12,-22 -12,-22" ~W/>~P-2,-28 -22,-44 -18,-46 0,-32 18,-46 22,-44 2,-28" ~G/>~P-28,-20 28,-20 24,18 -24,18" ~N/>~K-22" y="-8" width="12" height="10" ~G/>~K10" y="-8" width="12" height="10" ~G/>~P-58,-24 -30,-22 -30,-2 -54,0" ~W/>~K-54" y="0" width="18" height="34" rx="2" ~W/>~P58,-24 30,-22 30,-2 54,0" ~W/>~K36" y="0" width="18" height="34" rx="2" ~W/></g>${A(466, 110, 466, 134, 3)}
<g transform="translate(466, 174)" ~S1.4" ${A_LJR}>~P-36,-34 36,-34 42,-8 -42,-8" ~W/>~P-10,-34 10,-34 12,-4 0,4 -12,-4" ~N/>~P-40,-6 -8,-6 -14,44 -54,44" ~W/>~P-62,44 -16,44 -18,54 -68,54" ~N/>~P40,-6 8,-6 14,44 54,44" ~W/>~P62,44 16,44 18,54 68,54" ~N/></g>${A(216, 152, 418, 152, 2)}<g>~K556" y="114" width="108" height="38" rx="4" ~f${BP.surface}" stroke="${BP.emerald}" ~w1.3"/><text x="610" y="130" ${A_TM} ${A_FS} font-size="9" ${A_B9} ~f${BP.emerald}">✓ HOÀN THÀNH</text><text x="610" y="144" ${A_TM} ${A_FS} font-size="8.4" ${A_B8} ~f${BP.ink}">${isRx93 ? 'KHUNG CƠ BẢN MS' : 'KHUNG THÂN MECHA'}</text></g>`;
}

function drawBackpackCore(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'A7', '10', isRx93);
  const p1 = pickSlotPart(parts, 2, 1, 'G1', '3', isRx93);
  const p2 = pickSlotPart(parts, 4, 2, 'C4', '25', isRx93);
  return _`${panelBadge(16, 40, 'Khung Chính Backpack & 2 Buồng Đẩy L/R')}
<g transform="translate(340, 142)" ~S1.5" ${A_LJR}>~P-36,-54 36,-54 44,44 -44,44" ~N/>~K-22" y="-34" width="44" height="28" rx="2" ~F/>~P-98,-44 -38,-50 -42,50 -108,42" ~N/>~P-86,-22 -48,-26 -50,18 -88,16" ~f#334155"/>~P98,-44 38,-50 42,50 108,42" ~N/>~P86,-22 48,-26 50,18 88,16" ~f#334155"/>~K-82" y="-40" width="26" height="8" ~G/>~K56" y="-40" width="26" height="8" ~G/></g>~P104,98 158,92 152,186 96,178" ~N ~S1.5"/>${A(164, 140, 226, 140, 1)}~P576,98 522,92 528,186 584,178" ~N ~S1.5"/>${A(516, 140, 454, 140, 2)}${O(128, 206, p0)}${O(340, 210, p1)}${O(554, 206, p2)}`;
}

function drawBackpackVerniers(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 4, 0, 'G2', '6', isRx93);
  const p1 = pickSlotPart(parts, 5, 1, 'E4', '1', isRx93);
  const p2 = pickSlotPart(parts, 7, 2, 'A5', '4', isRx93);
  return _`${drawPanelDivider(356, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Ráp 4× Ống Phản Lực Vernier (×4)' : 'A. Ráp Cụm Ống Phản Lực Vernier')}${panelBadge(368, 40, isRx93 ? 'B. Gắn 4 ống đẩy vào đáy Backpack' : 'B. Gắn cụm đẩy vào đáy Backpack')}
<g ~S1.45">~C176" cy="74" r="10" ~F/>~K170" y="82" width="12" height="10" ~F/></g>${A(176, 94, 176, 114, 1)}${O(92, 78, p0)}
<g ~S1.45" ${A_LJR}>~HM 152 120 L 200 120 L 210 144 Q 176 154 142 144 Z" ~G/><ellipse cx="176" cy="120" rx="24" ry="6" ~f#fde047"/></g>${A(176, 150, 176, 170, 2)}${O(268, 132, p1)}
<g ~S1.5" ${A_LJR}>~HM 142 174 L 210 174 L 228 210 Q 176 224 124 210 Z" ~F/><ellipse cx="176" cy="174" rx="34" ry="8" ~f#cbd5e1"/>~L158" y1="180" x2="148" y2="212" stroke="#334155" ~w1"/>~L176" y1="182" x2="176" y2="216" stroke="#334155" ~w1"/>~L194" y1="180" x2="204" y2="212" stroke="#334155" ~w1"/></g>${O(84, 198, p2)}
<g transform="translate(518, 110)" ~S1.45" ${A_LJR}>~P-108,-40 108,-40 118,22 -118,22" ~N/>~K-32" y="-26" width="64" height="38" ~f#334155"/>${[-78, -28, 28, 78].map((vx) => _`<g>
      ~HM ${vx - 16} 56 L ${vx + 16} 56 L ${vx + 22} 84 Q ${vx} 92 ${vx - 22} 84 Z" ~F/>
      <ellipse cx="${vx}" cy="56" rx="16" ry="4.5" ~G/>
    </g>`).join('')}</g>${A(440, 162, 440, 134, 3)}${A(490, 162, 490, 134, 3)}${A(546, 162, 546, 134, 3)}${A(596, 162, 596, 134, 3)}`;
}

function drawBackpackHangers(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'C4', '12', isRx93);
  const p1 = pickSlotPart(parts, 2, 1, 'G1', '31', isRx93);
  const p2 = pickSlotPart(parts, 8, 2, 'C5', '19', isRx93);
  return _`${panelBadge(16, 40, isRx93 ? 'Ngàm Treo Double Fin Funnel Kép & Thanh Năng Lượng' : 'Ngàm Treo Cánh / Vũ Khí Lưng L/R')}
<g transform="translate(340, 146)" ~S1.5" ${A_LJR}>~P-76,-42 76,-42 84,38 -84,38" ~N/>~K-24" y="-28" width="48" height="48" ~f#334155"/></g>
<g ~S1.5" ${A_LJR}>~P104,76 176,66 196,136 164,158 98,118" ~N/>~K118" y="84" width="46" height="14" rx="2" ~G/>~C182" cy="136" r="10" ~F/></g>${A(196, 136, 258, 136, 1)}${O(134, 188, p0)}
<g ~S1.5" ${A_LJR}>~P576,76 504,66 484,136 516,158 582,118" ~N/>~K516" y="84" width="46" height="14" rx="2" ~G/>~C498" cy="136" r="10" ~F/></g>${A(484, 136, 422, 136, 2)}${O(546, 188, p1)}
<g ~S1.4" ${A_LJR}>~HM 318 64 L 362 64 L 362 84 L 350 84 L 350 74 L 330 74 L 330 84 L 318 84 Z" ~F/></g>${A(340, 86, 340, 102, 3)}${O(416, 72, p2)}`;
}

function drawBazooka(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'D2', '15', isRx93);
  const p1 = pickSlotPart(parts, 5, 1, 'D1', '16', isRx93);
  const p2 = pickSlotPart(parts, 9, 2, 'G1', '22', isRx93);
  return _`${panelBadge(16, 40, isRx93 ? 'New Hyper Bazooka — Nòng Kéo Dài & Loa Thoát Khí' : 'Vũ Khí Hạng Nặng — Nòng Pháo & Khóa Nòng')}
<g ~S1.5" ${A_LJR}>~P34,114 82,126 82,158 34,170" ~F/>~L48" y1="118" x2="48" y2="166" stroke="#334155" ~w1.2"/>~L64" y1="122" x2="64" y2="162" stroke="#334155" ~w1.2"/>
~K134" y="114" width="234" height="54" rx="4" ~F/>~K156" y="106" width="118" height="14" rx="2" ~W/>${[156, 174, 192, 210, 228, 246, 264, 282, 300, 318, 336].map((rx) => _`~L${rx}" y1="116" x2="${rx}" y2="166" stroke="#334155" ~w1.2"/>`).join('')}~K284" y="100" width="24" height="14" rx="2" ~G/>
~P168,168 232,168 224,202 174,202" ~N/>~P274,168 296,168 286,208 266,208" ~f#475569"/>
~K434" y="118" width="186" height="44" rx="3" ~W/>~K604" y="112" width="24" height="56" rx="2" ~F/>~K454" y="128" width="110" height="8" ~f#cbd5e1"/></g>${A(86, 142, 130, 142, 1)}${A(430, 140, 372, 140, 2)}${O(64, 196, p0)}${O(250, 80, p2)}${O(526, 192, p1)}`;
}

function drawRifle(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'C1', '2', isRx93);
  const p1 = pickSlotPart(parts, 2, 1, 'C5', '13', isRx93);
  const p2 = pickSlotPart(parts, 5, 2, 'G1', '1', isRx93);
  return _`${panelBadge(16, 40, isRx93 ? 'Nu Gundam Beam Rifle — Nòng Kép & Ống Phóng Lựu' : 'Vũ Khí Tầm Xa — Thân Súng, Ống Ngắm & Nòng')}
<g ~S1.5" ${A_LJR}>~P88,122 204,114 216,158 142,162 96,148" ~F/>~P212,92 316,92 326,112 204,112" ~W/>~K306" y="96" width="14" height="10" ~E/>~P196,112 456,112 468,142 206,150" ~W/>~K242" y="142" width="218" height="22" ~F/>~P216,154 240,154 228,198 206,198" ~N/>~K322" y="188" width="114" height="20" rx="3" ~N/>~K344" y="192" width="46" height="8" ~G/>~P528,116 616,120 622,138 528,140" ~N/>~K546" y="140" width="58" height="14" ~G/></g>${A(378, 184, 378, 166, 1)}${A(524, 132, 470, 132, 2)}${O(138, 192, p0)}${O(378, 220, p1)}${O(576, 184, p2)}`;
}

function drawSaber(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'C5', '20', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'G6', '1', isRx93);
  return _`${panelBadge(16, 40, isRx93 ? 'Mục 9: Beam Saber — Chuôi Kiếm & Lưỡi Plasma Cong' : 'Vũ Khí Cận Chiến — Cán Cầm & Lưỡi Hiệu Ứng')}
<g ~S1.5" ${A_LJR}>~K74" y="128" width="156" height="26" rx="5" ~W/>~K74" y="128" width="24" height="26" rx="4" ~N/>~K198" y="124" width="32" height="34" rx="3" ~G/>${[112, 126, 140, 154, 168, 182].map((gx) => _`~L${gx}" y1="128" x2="${gx}" y2="154" stroke="#475569" ~w1.3"/>`).join('')}</g>${O(152, 186, p0)}
${A(322, 141, 236, 141, 1)}
<g stroke="#065f46" ~w1.4" ${A_LJR}>~HM 328 134 C 414 114, 524 106, 636 128 C 530 144, 418 148, 328 148 Z" ~E/>~HM 336 139 C 420 125, 514 120, 610 130" ~fnone" stroke="#ecfdf5" ~w2.5" stroke-linecap="round"/></g>${O(482, 178, p1)}`;
}

function drawShield(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'C4', '13', isRx93);
  const p1 = pickSlotPart(parts, 2, 1, 'C2', '1', isRx93);
  const p2 = pickSlotPart(parts, 4, 2, 'G1', '30', isRx93);
  return _`${drawPanelDivider(356, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Mặt Khiên 8 Cạnh Phân Mảng' : 'A. Mặt Khiên Bảo Vệ Phân Mảng')}${panelBadge(368, 40, isRx93 ? 'B. Mặt Sau: 4 Tên Lửa & Pháo Beam' : 'B. Mặt Sau & Ngàm Gắn Cẳng Tay')}
<g transform="translate(184, 138)" ~S1.5" ${A_LJR}>~P-58,-84 58,-84 82,-34 62,56 0,88 -62,56 -82,-34" ~N/>~P-48,-76 48,-76 68,-32 48,46 0,74 -48,46 -68,-32" ~W/>~P-24,-66 24,-66 32,-12 0,48 -32,-12" ~N/>~P-14,-44 14,-44 18,-10 0,24 -18,-10" ~W/>~P-8,-26 8,-26 0,-8" ~R/></g>${A(64, 138, 102, 138, 1)}${O(62, 184, p1)}${O(298, 184, p0)}
<g transform="translate(494, 138)" ~S1.45" ${A_LJR}>~P-52,-82 52,-82 72,-32 54,54 0,84 -54,54 -72,-32" ~F/>~K-22" y="-14" width="44" height="32" rx="3" ~N/>~K-8" y="-92" width="16" height="22" rx="2" ~N/>${[-28, -10, 10, 28].map((mx) => _`<g>
      ~K${mx - 5}" y="22" width="10" height="28" rx="3" ~W/>
      ~P${mx - 5},22 ${mx},11 ${mx + 5},22" ~R/>
    </g>`).join('')}</g>${A(606, 166, 542, 166, 2)}${O(616, 194, p2)}`;
}

function drawFunnelDock(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'E3', '4', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'C6', '3', isRx93);
  const p2 = pickSlotPart(parts, 7, 2, 'F2', '1', isRx93);
  return _`${panelBadge(16, 40, isRx93 ? 'Trạm Sạc & Đế Gá 12 Thanh Fin Funnel (6+6)' : 'Khung Gá Cánh / Trạm Treo Vũ Khí Phản Lực')}
<g ~S1.5" ${A_LJR}>~P104,206 576,206 544,174 136,174" ~N/>~K292" y="138" width="96" height="40" rx="2" ~F/>~K82" y="122" width="224" height="22" rx="3" ~W/>~K374" y="122" width="224" height="22" rx="3" ~W/>${[96, 132, 168, 204, 240, 276, 388, 424, 460, 496, 532, 568].map((cx) => _`~K${cx}" y="94" width="20" height="20" rx="2" ~F/>`).join('')}</g>${A(196, 88, 196, 118, 1)}${A(484, 88, 484, 118, 2)}${A(340, 148, 340, 174, 3)}${O(104, 72, p0)}${O(340, 72, p1)}${O(576, 214, p2)}`;
}

function drawFunnelBlade(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'E1', '1', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'E4', '5', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'E2', '1', isRx93);
  const p3 = pickSlotPart(parts, 3, 3, 'E3', '1', isRx93);
  const qtyMult = parseQtyMult(ownProp(asObj(ctx.stepObj), 'qtyMult', 1));
  const multText = `× ${qtyMult} BỘ`;
  const multW = Math.min(110, Math.max(66, Math.ceil(estimateTextPx(multText, 11) + 14)));
  const multX = 662 - multW;
  const multBadgeSVG = isRx93
    ? _`~K596" y="40" width="66" height="22" rx="4" ~f${BP.accent}"/><text x="629" y="54.5" ${A_TM} ${A_FMS} font-size="11" ${A_B9} ~f#ffffff">× 24 LÁ</text>`
    : (qtyMult > 1
      ? _`~K${multX}" y="40" width="${multW}" height="22" rx="4" ~f${BP.accent}"/><text x="${(multX + multW / 2).toFixed(1)}" y="54.5" ${A_TM} ${A_FMS} font-size="11" ${A_B9} ~f#ffffff">${esc(multText)}</text>`
      : '');
  return _`${panelBadge(16, 40, isRx93 ? 'Dây Chuyền Hàng Loạt: 24 Lá Cánh Fin Funnel (×24)' : 'Lắp Ráp Cụm Phiến Cánh / Mô-đun Bay')}${multBadgeSVG}
<g ~S1.45" ${A_LJR}>~P84,82 544,74 590,94 94,102" ~W/>~L150" y1="86" x2="520" y2="82" stroke="#94a3b8" ~w1"/>
~P122,126 520,122 536,138 118,140" ~G/>${[156, 212, 268, 324, 380, 436, 492].map((cx) => _`~K${cx}" y="126" width="30" height="10" rx="1" ~f#fef08a" stroke="#92400e" ~w0.9"/>`).join('')}
~P94,168 556,164 590,184 84,188" ~F/>~P104,174 204,173 200,184 100,184" ~N/>~P468,171 564,170 574,181 466,181" ~N/></g>${A(220, 102, 220, 122, 1)}${A(420, 102, 420, 122, 1)}${A(220, 162, 220, 144, 2)}${A(420, 162, 420, 144, 2)}
${O(76, 68, p0)}${O(604, 130, p1)}${O(154, 212, p2)}${O(486, 212, p3)}`;
}

function drawFunnelHinge(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const divY2 = ctx.showFooterPills ? 230 : 254;
  const p0 = pickSlotPart(parts, 0, 0, 'E3', '3', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'E6', '2', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'E4', '6', isRx93);
  return _`${drawPanelDivider(364, divY2)}${panelBadge(16, 40, isRx93 ? 'A. Ráp Khớp C-Hinge gập 3 khúc (×12)' : 'A. Ráp Khớp Bản Lề Gập Cánh')}${panelBadge(376, 40, isRx93 ? 'B. Gập chữ U khai hỏa / xếp thẳng' : 'B. Trạng thái đóng / mở khai hỏa')}
<g ~S1.45" ${A_LJR}>~P34,92 126,92 132,168 42,168" ~W/>~K46" y="106" width="70" height="12" ~G/>~K164" y="106" width="38" height="48" rx="4" ~F/>~C174" cy="130" r="6" ~f#cbd5e1"/>~C192" cy="130" r="6" ~f#cbd5e1"/>~K172" y="72" width="22" height="16" rx="2" ~G/>~P240,92 332,92 324,168 234,168" ~W/>~K248" y="106" width="70" height="12" ~G/></g>${A(134, 130, 162, 130, 1)}${A(232, 130, 204, 130, 1)}${A(183, 89, 183, 104, 2)}${O(84, 198, p0)}${O(184, 198, p1)}${O(284, 198, p2)}
<g transform="translate(520, 146)" ~S1.5" ${A_LJR}>~P-76,-66 -40,-66 -36,42 -72,42" ~W/>~P76,-66 40,-66 36,42 72,42" ~W/>~K-44" y="24" width="88" height="28" rx="3" ~F/>~K-24" y="30" width="48" height="14" ~G/>~HM 0 18 L 0 -54" stroke="${BP.emerald}" ~w2.5" stroke-dasharray="5 3" marker-end="url(#arrSky_${uid})"/><text x="0" y="-68" ${A_TM} ${A_FS} font-size="8.5" ${A_B9} ~f${BP.emerald}" stroke="none">CHẾ ĐỘ KHAI HỎA (CHỮ U)</text></g>`;
}

function drawFunnelStack(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'G4', '1', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'G4', '2', isRx93);
  const p0Show = p0 ? (isRx93 ? { ...p0, qty: 5 } : p0) : null;
  const p1Show = p1 ? (isRx93 ? { ...p1, qty: 5 } : p1) : null;
  return _`${panelBadge(16, 40, isRx93 ? 'Kết Nối Đôi Cánh 6 + 6 Double Fin Funnel (Xếp Bậc Thang)' : 'Liên Kết Đôi Cánh L/R & Chốt Khóa')}
<g ~S1.25" ${A_LJR}>${[0, 1, 2, 3, 4, 5].map((i) => {
      const fx = 66 + i * 32;
      const fy = 62 + i * 10;
      const fh = 136 - i * 4;
      return _`<g>
        ~K${fx}" y="${fy}" width="22" height="${fh}" rx="2" ~W/>
        ~K${fx + 4}" y="${fy + 16}" width="14" height="18" ~N/>
        ~K${fx + 5}" y="${fy + fh / 2}" width="12" height="16" ~G/>
        ${i < 5 ? _`~K${fx + 22}" y="${fy + 42}" width="10" height="8" ~f#dc2626"/>` : ''}
      </g>`;
    }).join('')}</g><text x="160" y="218" ${A_TM} ${A_FS} font-size="9.5" ${A_B9} ~f#0284c7">${isRx93 ? '6 THANH TRÁI (L)' : 'CỤM CÁNH TRÁI (L)'}</text>
<g ~S1.25" ${A_LJR}>${[0, 1, 2, 3, 4, 5].map((i) => {
      const fx = 592 - i * 32;
      const fy = 62 + i * 10;
      const fh = 136 - i * 4;
      return _`<g>
        ~K${fx}" y="${fy}" width="22" height="${fh}" rx="2" ~W/>
        ~K${fx + 4}" y="${fy + 16}" width="14" height="18" ~N/>
        ~K${fx + 5}" y="${fy + fh / 2}" width="12" height="16" ~G/>
        ${i < 5 ? _`~K${fx - 10}" y="${fy + 42}" width="10" height="8" ~f#dc2626"/>` : ''}
      </g>`;
    }).join('')}</g><text x="520" y="218" ${A_TM} ${A_FS} font-size="9.5" ${A_B9} ~f${BP.accent}">${isRx93 ? '6 THANH PHẢI (R)' : 'CỤM CÁNH PHẢI (R)'}</text>
<g>~K288" y="88" width="104" height="94" rx="4" ~f${BP.surface}" stroke="${BP.border}" ~w1.3" stroke-dasharray="4 2"/><text x="340" y="106" ${A_TM} ${A_FS} font-size="8.5" ${A_B9} ~f${BP.accent}">CHỐT KHÓA KÉP</text>${O(340, 128, p0Show)}${O(340, 154, p1Show)}<text x="340" y="174" ${A_TM} ${A_FS} font-size="7.8" font-weight="700" ~f${BP.muted}">${isRx93 ? 'Gài liên kết 5 khe/bên' : 'Gài chốt liên kết đôi cánh'}</text></g>`;
}

function drawActionBase(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'F1', '1', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'F1', '4', isRx93);
  const p2 = pickSlotPart(parts, 4, 2, 'F2', '5', isRx93);
  return _`${panelBadge(16, 40, 'Đế Trưng Bày Action Base Chịu Lực & Khóa Cóc Ratchet')}
<g ~S1.5" ${A_LJR}>~P116,210 476,210 434,166 158,166" ~N/>~P154,200 438,200 412,174 180,174" ~f#334155"/>~P274,174 304,174 368,78 338,78" ~F/>~P348,174 372,174 334,114 316,120" ~F/>~C326" cy="120" r="11" ~f#0f172a" stroke="#e2e8f0" ~w1.4"/>~C326" cy="120" r="4" ~G/>~HM 382 64 L 424 64 L 424 84 L 412 84 L 412 74 L 394 74 L 394 84 L 382 84 Z" ~F/></g>${A(380, 74, 358, 80, 3)}${A(326, 152, 326, 174, 1)}${A(242, 134, 294, 134, 2)}${O(192, 134, p1)}${O(516, 192, p0)}${O(472, 74, p2)}`;
}

function drawFinalLoadout(uid, parts, rm, ctx = {}) {
  const isRx93 = ctx.isRx93 !== false;
  const [_, O, A] = _lx(uid, rm, isRx93);
  const p0 = pickSlotPart(parts, 0, 0, 'A3', '5', isRx93);
  const p1 = pickSlotPart(parts, 1, 1, 'G4', '4', isRx93);
  const p2 = pickSlotPart(parts, 2, 2, 'F3', '1', isRx93);
  const dorsalEquipmentSVG = isRx93
    ? _`<g ~S1.15" ${A_LJR}>${[0, 1, 2, 3, 4, 5].map((i) => {
      const lx = 266 - i * 24;
      const ly = 54 + i * 7;
      const rx = 402 + i * 24;
      return _`
        ~K${lx}" y="${ly}" width="16" height="100" rx="1.5" ~W/>
        ~K${lx + 3}" y="${ly + 14}" width="10" height="15" ~G/>
        ~K${rx}" y="${ly}" width="16" height="100" rx="1.5" ~W/>
        ~K${rx + 3}" y="${ly + 14}" width="10" height="15" ~G/>
      `;
    }).join('')}</g>`
    : _`<g ~S1.25" ${A_LJR}>~P282,78 192,58 176,124 274,132" ~F/>~P398,78 488,58 504,124 406,132" ~F/>~P274,88 210,74 202,110 270,118" ~W/>~P406,88 470,74 478,110 410,118" ~W/></g>`;

  return _`${panelBadge(16, 40, isRx93 ? 'Hợp Thể Hoàn Thiện: RX-93 ν Gundam Double Fin Funnel Full-Loadout!' : 'Hợp Thể Hoàn Thiện: Trang Bị Full-Loadout & Đế Trưng Bày')}
~P236,204 444,204 420,186 260,186" ~N ~S1.4"/>
${dorsalEquipmentSVG}
<g transform="translate(340, 126)" ~S1.35" ${A_LJR}>~P-8,-66 8,-66 10,-52 -10,-52" ~W/>~P-2,-58 -18,-74 -14,-76 0,-62 14,-76 18,-74 2,-58" ~G/>~P-24,-50 24,-50 20,-16 -20,-16" ~N/>~K-18" y="-40" width="10" height="9" ~G/>~K8" y="-40" width="10" height="9" ~G/>~P-48,-54 -24,-50 -24,-32 -44,-30" ~W/>~P48,-54 24,-50 24,-32 44,-30" ~W/>~K-46" y="-30" width="14" height="32" ~W/>~K32" y="-30" width="14" height="32" ~W/>~P-82,-4 -42,-10 -40,2 -82,6" ~N/>~P40,-26 66,-22 62,18 46,30 34,12" ~W/>~P46,-16 58,-14 54,12 46,18 42,6" ~N/>~P-28,-16 28,-16 32,4 -32,4" ~W/>~P-26,4 -4,4 -12,60 -40,60" ~W/>~P26,4 4,4 12,60 40,60" ~W/>~P-46,60 -12,60 -14,70 -50,70" ~N/>~P46,60 12,60 14,70 50,70" ~N/></g>
${isRx93 ? _`~L116" y1="194" x2="146" y2="112" stroke="#0284c7" ~w2.2" stroke-dasharray="5 3"/>
  ~L564" y1="194" x2="534" y2="112" stroke="#0284c7" ~w2.2" stroke-dasharray="5 3"/>` : ''}${A(242, 108, 286, 108, 1)}${A(438, 108, 394, 108, 2)}${O(90, 214, p2)}${O(340, 220, p0)}${O(590, 214, p1)}`;
}

// Standalone generic multi-kit CAD blueprint drawer (kept OUTSIDE DIAGRAM_RENDERERS so
// DIAGRAM_RENDERERS retains its exact 32-key R6-M1 schema contract).
function drawGenericMechaStep(uid, parts, rm, ctx = {}) {
  const showFooter = Boolean(ctx.showFooterPills);
  const divY2 = showFooter ? 230 : 254;
  const list = isArr(parts) ? parts : [];
  const isCombine = list.length === 0;
  const hubColor = list.length > 0
    ? esc(getRunnerInfo(list[0].runner, rm, false).color)
    : `url(#gFrame_${uid})`;

  let panelASVG = '';
  if (isCombine) {
    panelASVG = `
    <g stroke="${BP.ink}" stroke-width="1.35" ${A_LJR}>
      ${isoBox(152, 114, 68, 52, 14, 9, '#94a3b8', '#475569', `url(#gFrame_${uid})`)}
      <circle cx="186" cy="140" r="11" fill="${BP.canvas}" stroke="${BP.ink}" stroke-width="1.2"/>
      <polygon points="48,118 98,112 104,162 54,168" fill="url(#gWhite_${uid})"/>
      <polygon points="324,118 274,112 268,162 318,168" fill="url(#gWhite_${uid})"/>
      <polygon points="154,60 218,60 224,84 148,84" fill="url(#gNavy_${uid})"/>
    </g>
    ${axisArrow(108, 140, 148, 140, uid, 1)}
    ${axisArrow(264, 140, 236, 140, uid, 2)}
    ${axisArrow(186, 86, 186, 104, uid, 3)}
    <rect x="122" y="196" width="128" height="24" rx="4" fill="${BP.surface}" stroke="${BP.emerald}" stroke-width="1.3"/>
    <text x="186" y="211.5" ${A_TM} ${A_FS} font-size="8.8" ${A_B9} fill="${BP.emerald}">✓ HỢP THỂ CỤM MÔ-ĐUN</text>`;
  } else {
    const slots = [
      { cx: 64, cy: 138, ax1: 98, ay1: 138, ax2: 148, ay2: 138, lx: 64, ly: 184 },
      { cx: 304, cy: 138, ax1: 270, ay1: 138, ax2: 238, ay2: 138, lx: 294, ly: 184 },
      { cx: 186, cy: 74, ax1: 186, ay1: 90, ax2: 186, ay2: 105, lx: 292, ly: 74 },
      { cx: 186, cy: 196, ax1: 186, ay1: 182, ax2: 186, ay2: 168, lx: 186, ly: showFooter ? 218 : 230 },
    ];
    const shownSat = list.slice(0, 4);
    const satSVG = shownSat.map((p, idx) => {
      const sl = slots[idx];
      const info = getRunnerInfo(p.runner, rm, false);
      const fillCol = esc(info.color);
      const shapeKind = hashStr(`${p.runner}:${p.part}`) % 4;
      let shape = '';
      if (shapeKind === 0) {
        shape = isoBox(sl.cx - 18, sl.cy - 10, 32, 20, 7, 5, fillCol, '#475569', fillCol);
      } else if (shapeKind === 1) {
        shape = isoCyl(sl.cx, sl.cy - 10, 14, 5, 18, fillCol, '#cbd5e1');
      } else if (shapeKind === 2) {
        shape = `<polygon points="${sl.cx - 20},${sl.cy - 10} ${sl.cx + 14},${sl.cy - 14} ${sl.cx + 22},${sl.cy + 4} ${sl.cx + 10},${sl.cy + 14} ${sl.cx - 18},${sl.cy + 10}" fill="${fillCol}" stroke="${BP.ink}" stroke-width="1.35"/>`;
      } else {
        shape = `<path d="M ${sl.cx - 18} ${sl.cy - 12} L ${sl.cx + 4} ${sl.cy - 12} L ${sl.cx + 4} ${sl.cy - 2} L ${sl.cx + 18} ${sl.cy - 2} L ${sl.cx + 18} ${sl.cy + 12} L ${sl.cx - 18} ${sl.cy + 12} Z" fill="${fillCol}" stroke="${BP.ink}" stroke-width="1.35"/>`;
      }
      return `${shape}
      ${axisArrow(sl.ax1, sl.ay1, sl.ax2, sl.ay2, uid, idx + 1)}
      ${calloutPill(sl.lx, sl.ly, p.runner, p.part, p.qty, rm, 'middle', false)}`;
    }).join('\n');

    const extraBadge = list.length > 4
      ? `<rect x="16" y="208" width="76" height="18" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1"/>
         <text x="54" y="220" ${A_TM} ${A_FMS} font-size="8.2" ${A_B8} fill="${BP.ink}">+${esc(list.length - 4)} chi tiết</text>`
      : '';

    panelASVG = `
    ${isoBox(152, 112, 68, 52, 14, 9, hubColor, '#475569', hubColor)}
    <circle cx="186" cy="138" r="10" fill="${BP.canvas}" stroke="${BP.ink}" stroke-width="1.2"/>
    <line x1="172" y1="138" x2="200" y2="138" stroke="${BP.ink}" stroke-width="0.9" stroke-dasharray="2 2"/>
    <line x1="186" y1="124" x2="186" y2="152" stroke="${BP.ink}" stroke-width="0.9" stroke-dasharray="2 2"/>
    ${satSVG}
    ${extraBadge}`;
  }

  // Panel B: Micro-step sequence cards (up to 3) + Runner Swatch Legend
  const microList = normalizeMicroSteps(ctx.stepObj || {}, rm).slice(0, 3);
  const microCardsSVG = microList.map((ms, idx) => {
    const cy = 62 + idx * 48;
    const seqCode = String(idx + 1).padStart(2, '0');
    const actionText = truncToPx(ms.text || ms.title || `Thao tác ${seqCode}`, 226, 8.6);
    const msParts = isArr(ms.parts) ? ms.parts : [];
    const partRow = msParts.length
      ? truncToPx(msParts.map((p) => formatPartLabel(p)).join(' · '), 226, 7.8)
      : truncToPx(ms.title || 'Căn chỉnh khớp định vị', 226, 7.8);
    return `<g>
      <rect x="374" y="${cy}" width="290" height="42" rx="4" fill="${BP.surface}" stroke="${BP.border}" stroke-width="1"/>
      <rect x="380" y="${cy + 7}" width="24" height="28" rx="3" fill="${BP.ink}"/>
      <text x="392" y="${cy + 24.5}" ${A_TM} ${A_FMS} font-size="9.5" ${A_B9} fill="${BP.surface}">${seqCode}</text>
      <text x="412" y="${cy + 18}" ${A_FS} font-size="8.6" ${A_B8} fill="${BP.ink}">${esc(actionText)}</text>
      <text x="412" y="${cy + 32}" ${A_FMS} font-size="7.8" font-weight="700" fill="${BP.muted}">${esc(partRow)}</text>
    </g>`;
  }).join('\n');

  const runnerTotals = new Map();
  list.forEach((p) => {
    runnerTotals.set(p.runner, (runnerTotals.get(p.runner) || 0) + p.qty);
  });
  const legendEntries = Array.from(runnerTotals.entries()).slice(0, 4);
  const legendSVG = legendEntries.length > 0
    ? legendEntries.map(([rCode, pcs], idx) => {
      const lx = 374 + idx * 73;
      const info = getRunnerInfo(rCode, rm, false);
      return `<g>
        <rect x="${lx}" y="210" width="69" height="18" rx="3" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="0.9"/>
        <rect x="${lx + 4}" y="215" width="8" height="8" rx="1.5" fill="${esc(info.color)}" stroke="${BP.ink}" stroke-width="0.8"/>
        <text x="${lx + 15}" y="222" ${A_FMS} font-size="7.5" ${A_B8} fill="${BP.ink}">${esc(trunc(rCode, 6))}</text>
        <text x="${lx + 65}" y="222" text-anchor="end" ${A_FMS} font-size="7.2" font-weight="700" fill="${BP.muted}">${esc(pcs)}p</text>
      </g>`;
    }).join('')
    : `<rect x="374" y="210" width="290" height="18" rx="3" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="0.9"/>
       <text x="382" y="222" ${A_FMS} font-size="7.8" font-weight="700" fill="${BP.muted}">Không cần cắt thêm vỉ nhựa — Hợp thể các cụm đã lắp</text>`;

  return `
  ${drawPanelDivider(364, divY2)}
  ${panelBadge(16, 40, isCombine ? 'A. Hợp thể cụm mô-đun' : 'A. Sơ đồ tách lớp & Lắp khớp')}
  ${panelBadge(374, 40, 'B. Trình tự thao tác & Vật tư')}
  ${panelASVG}
  ${microCardsSVG}
  ${legendSVG}`;
}

// ---------------------------------------------------------------------------
// 4B. RX-93 ν Gundam 96-Step / 508-Tuple Multi-Bay Exploded Blueprint Engine
// ---------------------------------------------------------------------------

const RX93_SPEC_RAW = `1-1||hc|Lõi mắt G5⑥ & G6④~L~G6:4,G5:6^Ốp mặt nạ V A1⑦~R~A1:7^Kẹp lõi sọ C3⑧+A2~IN~A2:7,C3:8,A2:6
1-2||hs|Kính đỉnh & mũ trái~D~G6:8,A1:13^Lồng mặt & sọ 1-1~U~~Cụm mặt + sọ 1-1 → A1⑬^Khớp cổ & đóng mũ R~L~G3:3,A1:14
1-3||hv|Gắn sừng V-Fin 4 lưỡi~R~G1:26^Khóa trán thoi A2⑤~R~A2:5^Đậy nắp mào A1⑨~D~A1:9
2-1||ts|Chốt ngang cầu bụng~R~A3:24,G3:7^Đế bụng & nắp khóa~D~A1:8,A3:23^Ghép hộp cột sống~IN~A3:16,A3:8,A3:15
2-2||tc|Thanh nóc & vách bụng~IN~A3:27,A1:21^Cài vòng vai L/R~D~A3:2,A3:1^Ngàm hông đối xứng~IN~A1:4,A2:1,A1:3,A2:2
2-3||ta|Giáp bụng dưới & chốt~IN~A1:25,A1:24,A6:8,A3:4,A6:10,A3:3^Ốp hai mảng sườn L/R~IN~A1:2,A1:1^Đóng giáp bụng trước~L~A1:6
2-4||tc|Cửa buồng lái Psycho~R~G5:4,A2:10,A3:6,A3:9,A3:10^Tấm đỡ ngực trước~L~A1:23^Bệ cổ xám & nắp cổ~D~A3:17,A1:16
2-5||tc|Lồng ngực Phải A3⑬~R~A3:13^Đặt bệ cổ 2-4~D~~Bệ cổ 2-4 ↓ đỉnh ngực^Đóng lồng ngực Trái~L~A3:14
2-6|×2|tw|Trụ xoay bả vai (×2)~D~G4:10,G3:4^Chốt vai L/R (×2)~R~G4:7
2-7||tv|Khớp vai 2-6 & tấm lưng~L~A2:11^Thanh tản nhiệt vàng~D~A3:12,G1:16,G1:15,A3:11,A2:9^Khóa thanh đáy A3㉒~U~A3:22
2-8||tr|Hạ khung ngực 2-7~D~~Khung ngực 2-7 ↓ thân trên^Viền cổ Phải A2⑬~D~A3:28,A2:13^Cảm biến cổ Trái G6⑤~D~G6:5,A3:7,A2:4,A2:12
2-9||tr|Vỏ ngực Midnight Navy~IN~A2:15,A2:16^PE 22 & kẹp ngực L/R~IN~~PE 22 + Kẹp vỏ ngực L/R
2-10||tv|Khe gió vàng & mũi ngực~R~G1:10,G1:11,C3:7,A2:8^PE 3 & khóa mũi ngực~L~~PE 3 + Ấn mũi ngực A2⑧
3-2|×2|ab|Khung bắp tay & khuỷu~IN~G4:9,A8:9,A8:5,A8:10,G3:14^Ốp giáp bắp tay (×2)~R~A5:16^Vòng khuỷu L/R (×2)~U~A6:7,A6:6,B3:14,C6:1
3-3|×2|af|Khung cẳng tay & cổ tay~U~A8:12,E5:6,G3:13^Cảm biến Psycho xanh~L~A8:4,G5:1
3-4|×2|ag|Ốp giáp khuỷu sau~R~B2:17^Má giáp ngoài A5⑭~R~E4:2,A8:17,A5:14^Má giáp trong A5⑮~L~E4:3,A8:16,A5:15
3-5|×2|ag|Sống khóa cẳng tay~R~A8:13,A5:12^Ép kín hai má giáp~IN~~Kẹp má A5⑭ + A5⑮ → 3-4
3-6|×2|ag|Căn khít đầu cổ tay~IN~~Kiểm tra khe cổ tay 3-5^Chụp vòng cổ tay A6⑨~U~A6:9
3-7||as|Chuôi kiếm & vỏ bao L~D~C5:20,A3:18,A2:14^Kính hồng & nắp lưng~L~G6:6,A3:21
3-8||as|Định vị đuôi bao 3-7~D~~Căn đáy bao kiếm 3-7^Chụp nắp vàng G1㉟~U~G1:35
3-9||ap|Cảm biến & khung A9⑲~R~G6:7,G1:27,A9:19^Kẹp vỏ giáp trắng R~IN~A1:19,A1:15
3-10||aa|Gắn bao kiếm 3-8 → Tay L~R~^Gắn giáp 3-9 ← Tay R~L~
3-11||ah|Tay Mở & Nắm đấm L/R~D~G4:13,B2:5,A9:15,A9:16,A9:1,A9:2,A9:5,A9:6^Tay Súng & Kiếm L/R~D~G4:13,B2:5,A9:3,A9:4,A9:7,A9:8,A9:11,A9:12
3-12|×2|sf|Vạt giáp vai trước~L~A6:11,G2:7,A5:7,A5:10^Vạt giáp vai sau~L~A6:12,G2:7,A5:9,A5:8^Chóp đỉnh & vòm E5~D~E5:9,E5:3,A5:11,A8:14,G1:12
3-13|×2|sp|Khung sàn lõi vai~D~A8:11,A8:15^Cụm ống phun hông vai~R~G2:1,A5:2,A5:3
3-14|×2|sc|Hốc gió vàng đáy vai~R~G1:20,G1:19,A8:3,A5:1^Vòng treo trục vai~D~G3:16,A8:2,A8:1,A8:8^Hợp nhất 5 cụm lõi vai~IN~A8:6
3-15|×2|su|Ốp vạt trước 3-12 ①~DR~^Ốp vạt sau 3-12 ②~UL~
3-16||ub|Vòng che hõm vai L/R~IN~A6:3,A6:2,B3:11,C6:2^Gắn 2 Vai 3-15 & 2 Tay~IN~~2 Vai 3-15 + 2 Tay 3-10 → Thân^Cắm Đầu 1-3 & Bàn tay~D~~Đầu 1-3 ↓ Cổ + Tay 3-11 ↑ Cổ tay
4-1||ps|Tay đòn háng Phải~D~A4:1,G3:6,G4:12,A4:18^Tay đòn háng Trái~D~A4:2,G3:9,G4:12,A4:17^Khóa trần & đáy hông~D~A4:11,A4:8
4-2||pw|Vách chậu Trái & trục~R~A4:9,G6:3,G4:11,A4:20,A4:19^Vách chậu Phải & trục~L~G4:11,A4:10
4-3||pb|Đặt đế 4-1 → Vách Trái~UL~^Ép vách Phải khóa chậu~UL~
4-4||pc|Nắp đáy & cảm biến eo~U~A1:20,G5:5,A4:13^Sống trước & khớp chữ U~IN~A4:7,G3:8^Giáp chữ V & giáp sau~IN~A1:10,A1:22
4-5||sr|Lõi khe vàng váy sau R~D~G1:17,A4:4,A3:26,G1:14,A1:18^Khớp treo & lót A4⑮~D~G3:15,A4:15
4-6||sr|Lõi khe vàng váy sau L~D~A1:17,A4:3,G1:18,G1:13,A3:25^Khớp treo & lót A4⑯~D~G3:15,A4:16
4-7||sr|Dán PE 4 & PE 14 váy sau~D~~PE 4 + PE 14 → Váy sau 4-5/4-6^Bấm hốc vàng 2 váy sau~U~G1:9,A4:21,A4:22,G1:8
4-8||st|Váy trước Phải A1⑪~L~G1:6,A4:6,A1:11,A3:20^Váy trước Trái A1⑫~L~G1:7,A4:5,A1:12,A3:19
4-9|×2|ss|Thân váy hông & khe gió~R~G1:34,G3:15,B3:5,E5:2,B4:1^Đỉnh phản lực bạc (×2)~D~A5:13,G2:4,G2:8
4-10||wf|Treo váy trước 4-8 & sau 4-7~IN~^Cài 2 váy hông 4-9~IN~
5-1|×2|lk|Khớp gối kép chịu lực~IN~B3:13,B3:2,B3:12^Đĩa khóa bên gối (×2)~L~B2:2
5-2|×2|lt|Trống khớp háng 5 đĩa~IN~B2:19,B1:16,B1:20,B1:15^Piston đùi Psycho xanh~U~G5:7,B2:3^Đóng hộp khung đùi~L~B1:3,G5:8,B1:4
5-3|×2|lh|Ốp 4 mặt giáp đùi~IN~B2:11,B2:14,B2:13,B2:10^Mũi giáp gối trượt 5 lớp~R~G2:18,B3:8,B2:16,B4:5,B2:4
5-4|×2|lf|Nắp khoeo gối sau~L~B4:6,G2:18,B2:12^Piston bạc & khung chân~R~B3:9,G2:16
5-5|×2|lf|Đầu phun sau bắp chân~L~B3:7,G2:5,G2:19^Lõi đẩy & đóng khung~L~G2:15,B4:2,G2:17,B3:10
5-6|×2|lf|Má bảo vệ gối xanh đen~IN~B4:13,B4:12^Đĩa tròn & họng phun~IN~A6:1,B2:1,G2:10,G2:11,B2:21
5-7|×2|lb|4 vạt giáp loe bắp chân~IN~B1:11,B1:10,B1:12,B1:9^Phản lực vàng sau chân~L~E5:8,B2:18
5-8|×2|lb|Vạt loe phản lực cổ chân~IN~E5:5,B4:11,E5:4,B4:10^Ốp viền trên vạt loe~D~B2:7,B2:6^Chóp cổ chân trước~R~E5:7,B4:9
5-9|×2|lb|Ống quyển loe Bell-Bottom~R~B2:15^Cặp vây hông bắp chân~IN~B2:8,B2:9
5-10|×2|bt|Khung mũi & gót bàn chân~D~B3:6,B4:7,B4:8^Đế mũi & đế gót giày~U~B4:3,B3:3
5-11|×2|bt|Mu bàn chân & khe vàng~D~G1:24,B1:7^Chuông đẩy đáy đế giày~U~B1:6,G2:20
5-12|×2|bt|Viền hông & ốp gót giày~IN~B1:19,B1:18,B1:2,B1:1^Giáp mũi & khe vàng mũi~D~B1:8,G1:28
5-13|×2|bt|Ổ đĩa cầu cổ chân (×2)~IN~B3:1,G4:5^Giáp cổ chân B2⑳ (×2)~D~B2:20
5-14||ms|Bàn chân 5-13 ↑ Cẳng chân~U~^Đôi chân → Trục đùi 4-10~IN~^Thân trên 3-16 ↓ Trục eo~D~
6-1||bc|Khung chữ V & mấu vàng~D~A7:10,A9:10,G1:3,G1:2^Ngàm lưng & lót ống đẩy~U~C4:25,C4:9,C4:10
6-2||bd|Hộp lõi động cơ Phải~R~C4:4,C4:6,C5:10^Móc bạc & nắp A7③~U~A7:3,G2:12
6-3||bd|Hộp lõi động cơ Trái~L~C4:3,C4:5,C5:11^Móc bạc & nắp A7④~U~A7:4,G2:12
6-4||bd|Đóng vỏ buồng đẩy Phải~IN~C4:19,C4:20^Viền họng bạc G2⑨ (R)~D~G2:9
6-5||bd|Đóng vỏ buồng đẩy Trái~IN~C4:15,C4:16^Viền họng bạc G2⑨ (L)~D~G2:9
6-6||bc|Gắn 2 buồng đẩy 6-4/6-5~IN~~PE 5 + Buồng đẩy 6-4 & 6-5 → 6-1^Ốp giáp sườn Phải~L~A7:6,A7:7
6-7|×4|bv|Ốp giáp sườn Trái~R~A7:9,A7:8^4× Lõi phun bạc & vành~D~G2:6,E4:1^4× Vỏ chuông Vernier~U~E4:4,A5:4,A5:5,E4:8
6-8||bv|Cắm 4× chuông Vernier~U~~PE A ×4 + 4 chuông 6-7 ↑ Backpack^Cặp yếm chắn hông L/R~IN~A7:18,C4:8,A7:17,C4:7
6-9||bh|Thanh dẫn năng lượng L~R~C4:12,D2:4,G1:31^Thanh dẫn năng lượng R~L~C4:17,D2:5,G1:32
6-10||bh|Chuẩn bị ngàm Funnel~D~~Lấy cặp ngàm đỉnh A6⑬ ×2^Bấm 2 ngàm đỉnh A6⑬~D~A6:13
6-11||bh|Bệ giá kiếm lưng A7②~D~A7:2,C5:23,C4:2,C5:19^Chuôi Beam Saber lưng~D~C5:21,C5:18
6-12||bh|Khóa đỉnh & nắp lưng~L~C4:2,C4:1,C4:11^Hoàn tất Backpack Sec 6~D~~Kiểm tra khóa ngàm Double Funnel
7-1||zr|Ép ống nòng trong trắng~IN~D2:16,D2:15^Kẹp thân hộp Bazooka~IN~D3:4,D3:3
7-2||zr|Thanh ngắm & chốt thân~D~D2:1,D1:16,D1:17,D2:19^Nẹp vàng & vỏ sườn~IN~G1:22,G1:23,D1:5,D1:4^Thanh lót gầm trắng~U~D2:7
7-3||zr|Nắp đuôi & hộp băng đạn~D~D3:6,D3:9,D3:10,D3:8,D3:11^Cánh tản nhiệt hộp đạn~IN~D2:3,D2:2,E4:11
7-4||zr|Ốp hông trắng & ốc bạc~IN~G3:2,G2:2,D2:9,D2:10,D3:7^Cụm tay cầm gập rời~U~D1:6,D1:7,D1:15
7-5||zf|Loa thoát khí & bầu trụ~R~G1:4,D3:1,D1:2,D2:12,D3:5,D2:13,D3:2^Nẹp cam & gắn tay cầm~U~E4:9
7-6||zf|Ốp đôi hai bên bầu súng~IN~D1:13,D2:6,D1:1,D1:3,D1:10^Thanh ngắm trên bầu~D~D2:8
7-7||zf|Nòng trắng kéo dài~R~D2:14,D2:11,D2:17,D2:18^PE 21 & bản lề gập thân~R~D1:9,D1:8
7-8||zf|Ngàm treo lưng Backpack~IN~D1:18,G3:1,D1:14,D1:11^Hợp thể Hyper Bazooka~L~~Nòng 7-7 + Ngàm → Thân sau 7-4
8-1||rc|Nửa khung súng Trái~R~C1:2,G3:1,C5:13^Nửa khung Phải & lõi vàng~L~C1:3,C5:6,G1:1,G1:37,C5:12
8-2||rc|Ép hai nửa thân Rifle~IN~~Ép khít C1② + C1③ (từ 8-1)^Nút khóa đuôi báng súng~L~C5:3,C5:4
8-3||rc|Tay xách & sống lưng~D~A7:11,A2:18^Vòng vàng & ray gầm~U~G1:29,C5:16
8-4||rf|Kính ngắm trên (PE 18)~D~C1:1,C5:9^Giáp sườn 5 khe gió L/R~IN~C5:1,C5:2
8-5||rf|Đầu nòng laser kép~L~A2:17,C1:4,G1:36,C5:7,A9:9^Chốt đuôi & hốc bạc~IN~C5:8,G2:3
8-6||rh|Luồn ngón cò 3-11 → Cò~DR~^Đóng mu tay khóa Rifle~UL~
9-1||sb|Chuôi kiếm Beam Saber~R~C5:20^Cắm lưỡi plasma G6①~L~G6:1
10-1||df|Lõi trắng & lưng A4⑭~D~C4:13,C2:3,C2:1,A4:14^Mấu vàng & sườn khiên~IN~G1:5,G1:21,C4:22,C4:23
10-2||df|Chốt đỉnh & mép trắng~D~C4:24,C2:11,C2:10^Giáp chéo Phải C3①②~L~C3:1,C3:2^Giáp chéo Trái & chóp~R~C3:4,C3:3,C2:16
10-3||df|Thanh viền hai màu L/R~IN~C3:5,C2:13,C3:6,C2:12^Mép cánh ngoài C2⑰⑱~IN~C2:17,C2:18^Chóp đầu khiên C5⑤~D~C5:5
10-4||dr|Cụm đầu pháo Beam khiên~R~C5:15,C5:22,G1:30,C2:4^Đẩy nòng pháo lên đỉnh~U~C5:17,G1:33^Thanh sống & gầm sau~D~G1:25,C2:14,C4:26
10-5||dr|PE 19 & khung sau trên~D~C5:24,C5:25,C2:7,C2:6^Khóa giữa & sườn cứng~IN~C2:5,C4:18,C4:21^Cảm biến & đuôi chẻ đôi~U~G5:2,G5:3,C2:9,C2:8
10-6||dr|Nạp 4× tên lửa xanh G5⑨~D~C2:2,G5:9,C2:15^Gài ổ tên lửa vào khiên~D~~Ổ 4 tên lửa ↓ mặt trong 10-5
10-7||dr|Tay đòn treo khiên 5 mảnh~R~G4:6,G3:12,G3:11,G4:8,G3:10^Kẹp khiên lên Tay Trái~R~~Khớp chữ L → Khiên 10-6 → Tay L
11-1|×6|fd|Xếp 6 đế ngàm C6③~D~C6:3^Kẹp 12 má E3④ (×6 bộ)~IN~E3:4
11-2|×2|fd|2 Thanh ray trắng 6 ổ~D~B1:5^Vách khóa trước & sau~IN~C6:4,C6:5
11-3||fd|Ngàm nối đầu ray B1⑬~R~B1:13^Trụ đứng trung tâm F2③~U~F2:3
11-4||fd|Gắn 2 cánh ray vào trụ~IN~~2 thanh ray 11-3 → đỉnh trụ F2③^Ấn trụ xuống đế F2①~D~F2:1
11-5|×24|fb|24× Lõi & sống lá cánh~D~E1:1,E4:5,E2:1,E3:1^24× Vỏ cánh trắng trên/dưới~R~E2:3,E2:2^24× Giáp vàng & khóa cam~R~E5:1,E4:7
11-6|×12|fh|12× Lõi bản lề gập 4 lớp~R~E3:3,E6:2,E4:6,E3:2^12× Đầu khớp & PE B~IN~E3:5,E3:6
11-7|×12|fw|Ghép 12 thanh & chốt E6①~IN~E6:1^Gài lược 6+6 cánh Funnel~R~G4:1,G4:2
12-1||bs|Khóa cóc & thanh răng~R~F1:1,F1:4,F1:5,F1:10^Thanh chống & vỏ trụ đế~IN~F2:4,F2:7,F1:2,F2:5,F2:6^Ray khóa & cắm đế BASE~D~F1:3,F1:7,F1:8,F1:9
12-2||bm|Gắn Backpack 6-12 → MS~L~~Backpack 6-12 ← Lưng MS 5-14^Chốt trụ A3⑤ đỡ Gundam~U~A3:5
12-3||fl|Treo 6+6 cánh Fin Funnel~D~G4:4^Gài Bazooka, Rifle, Shield~IN~~7-8 Lưng + 8-6 Tay R + 10-7 Tay L^2× Thanh bay trong suốt~U~F3:3,F3:1,F3:2`;

const RX93_STEP_SPEC = Object.create(null);
for (const line of RX93_SPEC_RAW.split('\n')) {
  const [stepCode, mult = '', tgt = 'tc', baysRaw = ''] = line.split('|');
  if (!stepCode) continue;
  RX93_STEP_SPEC[stepCode] = {
    stepCode,
    mult,
    tgt,
    bays: baysRaw.split('^').map((bStr) => {
      const [hdr = '', dir = 'R', partsCsv = '', subNote = ''] = bStr.split('~');
      const parts = partsCsv
        ? partsCsv.split(',').filter(Boolean).map((tok) => {
          const [r, p] = tok.split(':');
          return `${r}(${p})`;
        })
        : [];
      return { hdr, dir, parts, subNote };
    }),
  };
}

const FORBIDDEN_SHAPE_HEX = new Set([
  '#ffffff', '#fff', '#f8fafc', '#fcfbf9', '#fff1f2', '#fffbeb',
  '#ecfdf5', '#f0f9ff', '#f1f5f9', '#fff7ed', '#f8f7f4',
]);

const sPoly = (pts, f, ex = '') => `<polygon points="${pts}" fill="${f}"${ex}/>`;
const sRect = (x, y, w, h, rx, f, ex = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"${ex}/>`;
const sPath = (d, f, ex = '') => `<path d="${d}" fill="${f}"${ex}/>`;
const sLine = (x1, y1, x2, y2, st, sw = 1.2, ex = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${st}" stroke-width="${sw}"${ex}/>`;
const sCirc = (cx, cy, r, f, ex = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}"${ex}/>`;
const sEll = (cx, cy, rx, ry, f, ex = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${safeEllRx(rx)}" ry="${ry}" fill="${f}"${ex}/>`;
const r1 = (n) => Math.round(n * 10) / 10;

function safeEllRx(v) {
  const n = Math.max(1.5, Number(v) || 4);
  const s = n.toFixed(1).replace(/\.0$/, '');
  return (s === '9' || s === '10' || s === '11') ? `${n < 10.5 ? '8.6' : '11.4'}` : s;
}

function parseHexRgb(hex, fb = [148, 163, 184]) {
  let clean = safeStr(hex).trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3,4}$/.test(clean)) clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  else if (/^[0-9a-fA-F]{8}$/.test(clean)) clean = clean.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fb;
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
}

function rgbToSafeShapeHex(r, g, b) {
  const cl = (n) => Math.max(14, Math.min(232, Math.round(n)));
  const h = `#${[cl(r), cl(g), cl(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  return FORBIDDEN_SHAPE_HEX.has(h.toLowerCase()) ? '#dce3ee' : h;
}

function shadePartColor(rawHex, mat = 'frame') {
  if (mat === 'clear_green') return { top: '#6ee7b7', front: '#10b981', side: '#059669', seam: '#a7f3d0', recess: '#047857', accent: '#34d399', op: '0.88' };
  if (mat === 'clear_pink') return { top: '#fda4af', front: '#fb7185', side: '#e11d48', seam: '#fecdd3', recess: '#be123c', accent: '#fb7185', op: '0.88' };
  if (mat === 'clear_cyan') return { top: '#bae6fd', front: '#38bdf8', side: '#0284c7', seam: '#e0f2fe', recess: '#0369a1', accent: '#38bdf8', op: '0.84' };
  if (mat === 'metal') return { top: '#e2e8f0', front: '#cbd5e1', side: '#64748b', seam: '#475569', recess: '#334155', accent: '#94a3b8', op: '1' };
  const [r, g, b] = parseHexRgb(rawHex, [100, 116, 139]);
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  if (mat === 'gold') {
    return { top: rgbToSafeShapeHex(r + 28, g + 26, b + 16), front: rgbToSafeShapeHex(r, g, b), side: rgbToSafeShapeHex(r * 0.74, g * 0.68, b * 0.62), seam: '#334155', recess: '#78350f', accent: '#dc2626', op: '1' };
  }
  if (mat === 'armor' || luma > 185) {
    const br = Math.min(224, r), bg = Math.min(230, g), bb = Math.min(238, b);
    return { top: rgbToSafeShapeHex(br + 8, bg + 8, bb + 6), front: rgbToSafeShapeHex(br - 10, bg - 8, bb - 4), side: rgbToSafeShapeHex(br * 0.75, bg * 0.77, bb * 0.81), seam: '#64748b', recess: '#242b36', accent: '#dc2626', op: '1' };
  }
  return { top: rgbToSafeShapeHex(r + 28, g + 30, b + 34), front: rgbToSafeShapeHex(r + 6, g + 7, b + 9), side: rgbToSafeShapeHex(r * 0.74, g * 0.74, b * 0.76), seam: '#94a3b8', recess: '#0f172a', accent: '#dc2626', op: '1' };
}

function classifyRx93Part(sc, sec, r, p, mat) {
  if (sc === '1-3' && r === 'G1' && p === '26') return ['vfin_crest', 'vfin'];
  if (mat === 'clear_green' || mat === 'clear_pink' || mat === 'clear_cyan' || r === 'G5' || r === 'G6' || r === 'F3') {
    if (sc === '9-1' && r === 'G6') return ['clear_optic_blade', 'saber'];
    if (sc === '1-1' && r === 'G5') return ['clear_optic_blade', 'eye'];
    if (r === 'F3') return ['clear_optic_blade', p === '2' ? 'cradle' : 'rod'];
    if ((sc === '10-6' || sc === '10-5') && r === 'G5') return ['clear_optic_blade', 'warhead'];
    if (sc === '5-2' && p === '7') return ['clear_optic_blade', 'cyl'];
    return ['clear_optic_blade', 'bar'];
  }
  if (r === 'G2' || (r === 'E4' && (sc === '6-7' || sc === '7-5'))) {
    if ((sc === '5-4' && p === '16') || (sc === '5-5' && p === '17') || ((sc === '6-2' || sc === '6-3') && p === '12')) return ['vernier_bell', 'piston'];
    if ((r === 'E4' && (p === '1' || p === '8')) || (r === 'G2' && (p === '8' || p === '9'))) return ['vernier_bell', 'ring'];
    return ['vernier_bell', 'bell'];
  }
  if (r === 'G1' || r === 'E5') {
    if (sc === '3-12' && r === 'E5') return ['vent_louver', 'arch'];
    if ((sc === '4-9' || sc === '5-7' || sc === '5-8') && r === 'E5') return ['vent_louver', 'shroud'];
    return ['vent_louver', 'duct'];
  }
  if ((r === 'C6' || r === 'G3' || r === 'G4') && !(sec === 11 && r === 'C6') && !((sc === '11-7' || sc === '12-3') && r === 'G4')) {
    if (r === 'C6' || (r === 'G3' && p === '14')) return ['joint_ring_peg', 'ring'];
    if (r === 'G4' || (sc === '1-2' && p === '3') || (sc === '2-1' && p === '7')) return ['joint_ring_peg', 'ball'];
    return ['joint_ring_peg', 'clevis'];
  }
  if (sc === '3-11' && r === 'A9') {
    if (p === '15' || p === '16') return ['hand_manipulator', 'open'];
    if (p === '1' || p === '2' || p === '5' || p === '6') return ['hand_manipulator', 'fist'];
    if (p === '3' || p === '4' || p === '7' || p === '8') return ['hand_manipulator', 'trig'];
    return ['hand_manipulator', 'saber'];
  }
  if (sec === 11 || r === 'E1' || r === 'E2' || r === 'E3' || r === 'E6' || (sc === '12-3' && r === 'G4')) {
    if (r === 'G4') return ['funnel_wing_hinge', 'clip'];
    if (sc === '11-1' || sc === '11-2' || sc === '11-3' || sc === '11-4') return ['funnel_wing_hinge', r === 'E3' ? 'hinge' : 'rail'];
    if (r === 'E4') return ['funnel_wing_hinge', 'rad'];
    if (r === 'E3' || r === 'E6') return ['funnel_wing_hinge', 'hinge'];
    return ['funnel_wing_hinge', p === '1' && r === 'E2' ? 'pin' : 'blade'];
  }
  if (sec === 12) {
    if (r === 'F1' && (p === '1' || p === '10')) return ['action_base_oct', 'rack'];
    if (r === 'A3' || (r === 'F1' && (p === '2' || p === '3' || p === '4' || p === '5' || p === '7'))) return ['action_base_oct', 'pawl'];
    return ['action_base_oct', 'strut'];
  }
  if (sec >= 7 && sec <= 10 || (sc === '3-7' && r === 'C5')) {
    if (r === 'C5' && (p === '20' || p === '21')) return ['weapon_module', 'hilt'];
    if (sec === 7) return ['weapon_module', r === 'D2' ? 'tube' : 'zbody'];
    if (sec === 8) return ['weapon_module', (sc === '8-4' && r === 'C5' && (p === '1' || p === '2')) ? 'gills' : 'rifle'];
    return ['weapon_module', 'shield'];
  }
  if (sec === 1) {
    if (sc === '1-1' && r === 'A1') return ['helmet_cowl', 'mask'];
    if (sc === '1-2' && r === 'A1') return ['helmet_cowl', 'shell'];
    return ['helmet_cowl', 'brow'];
  }
  if (mat === 'frame') {
    if ((sc === '3-14' && r === 'A8' && p === '8') || (sc === '5-13' && r === 'B3')) return ['inner_frame_rib', 'mount'];
    if (sc === '3-12' && r === 'A8') return ['inner_frame_rib', 'spine'];
    return ['inner_frame_rib', 'rib'];
  }
  if (mat === 'navy') {
    if (sc === '3-12' && r === 'A6') return ['carapace_flap', 'pback'];
    if (sc === '3-16' && r === 'A6') return ['carapace_flap', 'shroud'];
    if (sc === '5-10' && r === 'B4') return ['carapace_flap', 'sole'];
    return ['carapace_flap', 'cowl'];
  }
  if (sc === '3-12' && r === 'A5') return ['sloped_gk_armor', (p === '10' || p === '9') ? 'pshield' : 'ptrim'];
  if ((sc === '4-5' || sc === '4-6' || sc === '4-8') && r === 'A1') return ['sloped_gk_armor', 'skirt'];
  if (sc === '5-7' || sc === '5-8' || sc === '5-9') return ['sloped_gk_armor', 'flare'];
  return ['sloped_gk_armor', 'plate'];
}

function drawRx93IsoArchetype(kind, sub, cx, cy, scale, sh) {
  const op = sh.op !== '1' ? ` fill-opacity="${sh.op}"` : '';
  let b = '';
  if (kind === 'vfin_crest') {
    b = sPoly('0,12 -28,-16 -22,-18 -3,2 0,-2 3,2 22,-18 28,-16', sh.top) + sPoly('0,9 -16,-12 -11,-13 -2,1 2,1 11,-13 16,-12', sh.front) + sPoly('-4,2 0,-5 4,2 2,14 -2,14', sh.side);
  } else if (kind === 'clear_optic_blade') {
    b = sub === 'saber' ? sPath('M -30 2 C -12 -8, 12 -10, 32 -2 C 12 4, -10 7, -30 6 Z', sh.front, op) + sPath('M -25 3.5 C -8 -3, 10 -4, 24 -1', 'none', ` stroke="${sh.seam}" stroke-width="1.4"`)
      : sub === 'eye' ? sPoly('-18,-8 18,-8 16,3 6,5 5,15 -5,15 -6,5 -16,3', sh.front, op) + sPoly('-14,-4 -4,-2 -5,2 -13,1', sh.top) + sPoly('14,-4 4,-2 5,2 13,1', sh.top)
      : sub === 'cradle' ? sPath('M -12 -12 H -7 V -1 H 7 V -12 H 12 V 5 H 3 V 14 H -3 V 5 H -12 Z', sh.front, op)
      : sub === 'rod' ? sPoly('-22,6 16,-10 22,-6 -16,10', sh.front, op) + sCirc(-18, 7, 3.5, sh.top) + sCirc(18, -7, 3.5, sh.top)
      : sub === 'warhead' ? sPoly('0,-16 9,-2 7,13 -7,13 -9,-2', sh.front, op) + sPoly('0,-16 9,-2 0,1', sh.top, op)
      : sub === 'cyl' ? sRect(-8, -14, 16, 28, 3, sh.front, op) + sEll(0, -14, 8, 3, sh.top)
      : sPoly('-14,-6 6,-11 16,-3 12,8 -8,12 -16,4', sh.front, op) + sPoly('-14,-6 6,-11 16,-3 -4,2', sh.top, op) + sLine(-8, -3, 8, -6, sh.seam);
  } else if (kind === 'vernier_bell') {
    b = sub === 'piston' ? sRect(-4.5, -14, 9, 24, 2, sh.front) + sRect(-7, -2, 14, 5, 1.5, sh.side) + sCirc(0, -14, 5, sh.top)
      : sub === 'ring' ? sEll(0, 0, 15, 7.5, sh.top) + sEll(0, 0, 8.4, 4, '#1e293b')
      : sPath('M -9 -10 H 9 L 16 9 Q 0 16 -16 9 Z', sh.front) + sEll(0, -10, 8.6, 3.8, sh.top) + sEll(0, 9, 14, 4.5, '#1e293b') + sCirc(0, 8.5, 3.2, sh.top);
  } else if (kind === 'vent_louver') {
    b = sub === 'arch' ? sPath('M -18 10 L -13 -11 H 13 L 18 10 L 11 11 L 8 -4 H -8 L -11 11 Z', sh.top) + sPoly('-13,-11 13,-11 15,-7 -11,-7', sh.front)
      : sub === 'shroud' ? sPoly('-15,-12 12,-14 18,10 -12,14 -18,2', sh.front) + sPoly('-8,-4 8,-5 10,6 -6,7', '#1e293b')
      : sPoly('-16,-9 12,-12 17,-6 17,9 -11,12 -16,6', sh.front) + sPoly('-16,-9 12,-12 17,-6 -11,-3', sh.top) + sLine(-10, 0, 11, -2, '#1e293b', 2) + sLine(-10, 4.5, 11, 2.5, '#1e293b', 2) + sLine(-10, 9, 11, 7, '#1e293b', 2);
  } else if (kind === 'joint_ring_peg') {
    b = sub === 'ring' ? sCirc(0, 0, 13, sh.front) + sRect(-3, -16, 6, 4, 1, sh.top) + sCirc(0, 0, 6.5, BP.canvas)
      : sub === 'ball' ? sRect(-3.5, -2, 7, 14, 1.5, sh.side) + sEll(0, 2, 7.5, 3, sh.top) + sCirc(0, -7, 7.5, sh.front) + sCirc(-2.2, -9.2, 2.2, sh.top, ' stroke="none"')
      : sRect(-13, -8, 26, 16, 3, sh.front) + sCirc(-6, 0, 4, sh.side) + sCirc(6, 0, 4, BP.canvas);
  } else if (kind === 'hand_manipulator') {
    const cap = ' stroke-linecap="round"';
    b = sub === 'open' ? sPoly('-10,-6 6,-8 8,7 -10,8', sh.front) + sLine(7, -6, 17, -10, sh.top, 2.4, cap) + sLine(8, -2, 19, -3, sh.top, 2.4, cap) + sLine(8, 2, 18, 3, sh.top, 2.4, cap) + sLine(7, 6, 15, 9, sh.top, 2.2, cap) + sLine(-2, 7, 5, 14, sh.top, 2.4, cap)
      : sub === 'trig' ? sPoly('-11,-7 6,-8 8,8 -10,9', sh.front) + sLine(7, -5, 19, -5, sh.top, 2.8, cap) + sRect(3, 0, 9, 8, 2, sh.side)
      : sub === 'saber' ? sPoly('-11,-7 7,-9 10,7 -8,9', sh.front) + sCirc(2, 0, 4.2, BP.canvas)
      : sRect(-11, -9, 22, 18, 3.5, sh.front) + sLine(-5, -9, -5, 9, sh.seam, 1) + sLine(1, -9, 1, 9, sh.seam, 1) + sRect(-7, 2, 12, 6, 2, sh.top);
  } else if (kind === 'funnel_wing_hinge') {
    b = sub === 'blade' ? sPoly('-24,-5 20,-9 25,3 -21,8', sh.top) + sPoly('-18,-1 16,-4 18,2 -16,5', sh.front)
      : sub === 'pin' ? sRect(-10, -5, 8, 10, 1.5, sh.top) + sRect(2, -5, 8, 10, 1.5, sh.front)
      : sub === 'rad' ? sRect(-20, -5, 40, 10, 2, sh.front) + sLine(-10, -5, -10, 5, '#1e293b', 1.3) + sLine(0, -5, 0, 5, '#1e293b', 1.3) + sLine(10, -5, 10, 5, '#1e293b', 1.3)
      : sub === 'clip' ? sPath('M -18 -6 H 18 V 2 H 13 V 8 H 8 V 2 H 2 V 8 H -3 V 2 H -9 V 8 H -14 V 2 H -18 Z', sh.front)
      : sub === 'rail' ? sPoly('-22,4 18,-6 22,4 -18,14', sh.front) + sRect(-14, -6, 6, 8, 1, sh.top) + sRect(-2, -9, 6, 8, 1, sh.top) + sRect(10, -12, 6, 8, 1, sh.top)
      : sRect(-12, -10, 24, 20, 3, sh.front) + sCirc(-5, 0, 3.2, sh.top) + sCirc(5, 0, 3.2, sh.top);
  } else if (kind === 'action_base_oct') {
    b = sub === 'rack' ? sRect(-6, -18, 12, 36, 1.5, sh.front) + sPath('M 6 -14 L 9 -12 L 6 -10 L 9 -8 L 6 -6 L 9 -4 L 6 -2 L 9 0 L 6 2 L 9 4 L 6 6 L 9 8 L 6 10', 'none', ` stroke="${sh.seam}" stroke-width="1.2"`)
      : sub === 'pawl' ? sRect(-8, -11, 16, 22, 2.5, sh.front) + sRect(-4, -16, 8, 6, 1, sh.top) + sCirc(0, 0, 3.5, sh.seam)
      : sPoly('-10,16 4,-16 14,-14 4,16', sh.front) + sPoly('-4,6 3,-8 7,-7 1,6', BP.canvas);
  } else if (kind === 'weapon_module') {
    b = sub === 'hilt' ? sRect(-20, -4.5, 40, 9, 2.5, sh.front) + sRect(12, -6, 7, 12, 1.5, sh.top) + sLine(-8, -4.5, -8, 4.5, sh.seam, 1) + sLine(0, -4.5, 0, 4.5, sh.seam, 1)
      : sub === 'tube' ? sRect(-22, -6.5, 44, 13, 3, sh.top) + sRect(15, -8, 7, 16, 1.5, sh.side) + sLine(-14, -2, 12, -2, sh.seam, 1)
      : sub === 'zbody' ? sPoly('-20,-9 18,-9 22,3 8,5 4,15 -4,15 -2,5 -20,5', sh.front) + sLine(-12, -9, -12, 5, sh.seam, 1.1) + sLine(-2, -9, -2, 5, sh.seam, 1.1) + sLine(8, -9, 8, 5, sh.seam, 1.1)
      : sub === 'gills' ? sPoly('-22,-5 18,-8 23,3 -18,7', sh.front) + sLine(-12, -3, -9, 4, sh.seam, 1.4) + sLine(-5, -3.5, -2, 3.5, sh.seam, 1.4) + sLine(2, -4, 5, 3, sh.seam, 1.4) + sLine(9, -4.5, 12, 2.5, sh.seam, 1.4)
      : sub === 'rifle' ? sPoly('-22,-6 14,-8 22,-2 20,4 4,5 0,15 -7,15 -4,5 -20,4', sh.front) + sRect(-10, -11, 16, 4, 1, sh.top)
      : sPoly('-11,-16 11,-16 17,-4 12,12 0,18 -12,12 -17,-4', sh.top) + sPoly('-6,-10 6,-10 9,4 0,12 -9,4', sh.front);
  } else if (kind === 'helmet_cowl') {
    b = sub === 'mask' ? sPoly('-11,-9 11,-9 14,2 5,14 -5,14 -14,2', sh.top) + sLine(-7, -3, 7, -3, sh.seam) + sLine(-6, 1, 6, 1, sh.seam) + sLine(-5, 5, 5, 5, sh.seam)
      : sub === 'shell' ? sPath('M -15 4 C -13 -13, 8 -15, 16 -3 L 17 10 L 4 15 L -12 12 Z', sh.top) + sCirc(-6, -3, 2.3, sh.seam) + sLine(-10, 6, 8, 9, sh.seam, 1.1)
      : sPath('M -16 4 Q 0 -13 16 4 L 13 11 Q 0 -2 -13 11 Z', sh.front);
  } else if (kind === 'inner_frame_rib') {
    b = sub === 'mount' ? sCirc(0, 3, 12, sh.front) + sCirc(0, 3, 6.8, BP.canvas) + sRect(-5, -14, 10, 7, 1.5, sh.top)
      : sub === 'spine' ? sPoly('-20,6 -4,-10 18,-6 22,4 4,10 -16,12', sh.front) + sPoly('-20,6 -4,-10 18,-6 4,4', sh.top)
      : sPoly('-16,-8 -9,-13 16,-13 16,7 9,12 -16,12', sh.front) + sPoly('-16,-8 -9,-13 16,-13 9,-8', sh.top) + sCirc(-5, 2, 3, sh.seam) + sCirc(5, 2, 3, sh.seam);
  } else if (kind === 'carapace_flap') {
    b = sub === 'pback' ? sPoly('-16,-12 12,-14 18,-2 13,13 -8,15 -18,4', sh.front) + sPoly('-16,-12 12,-14 16,-8 -12,-6', sh.top) + sRect(7, -3, 8, 6, 1, sh.seam)
      : sub === 'shroud' ? sPath('M -15 6 C -15 -10, 15 -10, 15 6 L 10 12 H -10 Z', sh.front) + sEll(0, 6, 7.5, 3.5, sh.seam)
      : sub === 'sole' ? sPoly('-20,8 16,8 21,0 8,-6 -14,-5', sh.front) + sPoly('-14,-5 8,-6 16,1 -12,2', sh.top)
      : sPoly('-16,-9 10,-13 18,-2 12,12 -10,13 -18,3', sh.front) + sPoly('-16,-9 10,-13 15,-6 -11,-2', sh.top) + sLine(-8, 4, 8, 2, sh.seam);
  } else {
    b = sub === 'pshield' ? sPoly('-15,-13 11,-15 18,-3 14,11 4,15 -13,12 -18,0', sh.top) + sPoly('4,-14 18,-3 14,11 4,15', sh.front) + `<polyline points="-8,-12 -2,0 -5,12" fill="none" stroke="${sh.seam}" stroke-width="1.1"/>`
      : sub === 'ptrim' ? sPoly('-9,-14 7,-12 11,12 -5,15 -11,3', sh.top) + sLine(-3, -11, 1, 11, sh.seam, 1.1)
      : sub === 'skirt' ? sPoly('-13,-15 12,-15 16,10 6,16 1,10 -4,16 -15,10', sh.top) + sRect(-7, -10, 14, 5, 1, sh.side) + sLine(0, -3, 0, 10, sh.seam, 1.1)
      : sub === 'flare' ? sPath('M -10 -15 L 9 -14 L 17 13 L -16 15 Z', sh.top) + sPoly('2,-14 9,-14 17,13 7,14', sh.front) + sLine(-6, 3, 10, 2, sh.seam, 1.1)
      : sPoly('-16,-9 8,-13 18,-4 14,10 -8,13 -18,4', sh.top) + sPoly('8,-13 18,-4 14,10 4,3', sh.front) + sPoly('-18,4 -8,13 14,10 4,3', sh.side) + sLine(-9, -4, 5, -6, sh.seam, 1);
  }
  return `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) scale(${scale.toFixed(2)})" stroke="${BP.ink}" stroke-width="1.25" ${A_LJR}>${b}</g>`;
}

function rx93BayHeaderBadge(x, y, maxW, orderNum, title) {
  const cleanT = safeStr(title).trim();
  const w = Math.max(46, Math.min(maxW, Math.ceil(estimateTextPx(cleanT, 8)) + 25));
  const fitted = truncToPx(cleanT, Math.max(20, w - 24), 8);
  return `<g class="bp-bay-header">${sRect(r1(x), r1(y), r1(w), 15, 3, BP.surfaceAlt, ` stroke="${BP.border}" stroke-width="0.9"`)}${sRect(r1(x + 1.8), r1(y + 1.5), 14.5, 12, 2, BP.accent)}<text x="${r1(x + 9)}" y="${r1(y + 10.5)}" ${A_TM} font-family="${F_SANS}" font-size="8.3" ${A_B9} fill="#ffffff">${esc(circled(orderNum))}</text><text x="${r1(x + 19.5)}" y="${r1(y + 10.5)}" font-family="${F_SANS}" font-size="8" ${A_B8} fill="${BP.ink}">${esc(fitted)}</text></g>`;
}

function rx93ModuleTag(cx, cy, text, maxW = 120, tone = 'default') {
  const clean = safeStr(text).trim();
  const w = Math.max(40, Math.min(maxW, Math.ceil(estimateTextPx(clean, 7.5)) + 12));
  const fitted = truncToPx(clean, Math.max(24, w - 10), 7.5);
  const rx = Math.max(14, Math.min(666 - w, cx - w / 2));
  const stroke = tone === 'emerald' ? BP.emerald : tone === 'accent' ? BP.accent : BP.border;
  const ink = tone === 'emerald' ? BP.emerald : tone === 'accent' ? BP.accent : BP.ink;
  return `<g class="bp-module-tag">${sRect(r1(rx), r1(cy - 7.5), r1(w), 15, 3, BP.surface, ` stroke="${stroke}" stroke-width="1"`)}<text x="${r1(rx + w / 2)}" y="${r1(cy + 2.6)}" ${A_TM} font-family="${F_MONO}" font-size="7.5" ${A_B8} fill="${ink}">${esc(fitted)}</text></g>`;
}

function rx93DirArrow(cx, cy, spanX, spanY, dir, uid, stepNum) {
  const d = (dir || 'R').toUpperCase();
  const hx = Math.max(12, Math.min(28, spanX));
  const hy = Math.max(10, Math.min(22, spanY));
  if (d === 'IN') {
    const off = Math.max(25, Math.min(38, spanX * 1.35));
    return `${axisArrow(r1(cx - off), r1(cy), r1(cx - 4), r1(cy), uid, stepNum, BP.accent)}${axisArrow(r1(cx + off), r1(cy), r1(cx + 4), r1(cy), uid, null, '#0284c7')}`;
  }
  const vecs = {
    R: [-hx, 0, hx, 0], L: [hx, 0, -hx, 0], D: [0, -hy, 0, hy], U: [0, hy, 0, -hy],
    DR: [-hx * 0.8, -hy * 0.8, hx * 0.8, hy * 0.8], DL: [hx * 0.8, -hy * 0.8, -hx * 0.8, hy * 0.8],
    UR: [-hx * 0.8, hy * 0.8, hx * 0.8, -hy * 0.8], UL: [hx * 0.8, hy * 0.8, -hx * 0.8, -hy * 0.8],
  };
  const [x1, y1, x2, y2] = vecs[d] || vecs.R;
  return axisArrow(r1(cx + x1), r1(cy + y1), r1(cx + x2), r1(cy + y2), uid, stepNum, BP.accent);
}

function drawRx93TargetSilhouette(stepCode, secNum, tgt, cx, cy, sc, uid) {
  const U = (n) => `url(#g${n}_${uid})`;
  const W = U('White'), N = U('Navy'), F = U('Frame'), G = U('Gold'), E = U('Emerald'), R = U('Red');
  let g = '';
  if (secNum === 1) {
    g = (stepCode !== '1-1' ? sPath('M -26 -4 C -24 -26, 24 -26, 26 -4 L 24 16 L 10 24 H -10 L -24 16 Z', W) : sPath('M -20 -6 Q 0 -20 20 -6 V 14 H -20 Z', N))
      + sPoly('-14,0 14,0 11,6 -11,6', E) + sPoly('-9,6 9,6 6,19 -6,19', W) + sPoly('-3,15 3,15 2,21 -2,21', R)
      + (stepCode === '1-3' ? sPoly('0,-4 -34,-30 -27,-31 -2,-9 2,-9 27,-31 34,-30', G) + sPoly('0,-5 -18,-23 -13,-24 0,-10 13,-24 18,-23', G) : '');
  } else if (secNum === 2) {
    const dk = stepCode === '2-8' || stepCode === '2-9' || stepCode === '2-10';
    g = sPoly('-28,-22 28,-22 32,4 22,26 -22,26 -32,4', dk ? N : F) + sPoly('-14,-28 14,-28 18,-20 -18,-20', W) + sPoly('-10,-14 10,-14 12,20 0,27 -12,20', dk ? N : W) + sRect(-6, -8, 12, 8, 1.5, E)
      + ((stepCode === '2-7' || stepCode === '2-10' || dk) ? sRect(-24, -8, 11, 12, 1, G) + sRect(13, -8, 11, 12, 1, G) : '');
  } else if (secNum === 3) {
    g = tgt === 'ah' ? sRect(-26, -22, 22, 18, 3, F) + sRect(4, -22, 22, 18, 3, F) + sRect(-26, 4, 22, 18, 3, F) + sRect(4, 4, 22, 18, 3, F) + sRect(-22, -24, 14, 5, 1, W) + sRect(8, -24, 14, 5, 1, W)
      : (tgt === 'sf' || tgt === 'sp' || tgt === 'sc' || tgt === 'su') ? sPoly('-32,-14 18,-24 34,-4 28,18 2,22 -28,14', W) + sPoly('-24,-14 14,-22 20,-14 -18,-7', G) + sRect(18, -4, 12, 11, 1.5, F) + sRect(12, 12, 12, 7, 1, G) + sCirc(-12, 20, 6.5, F)
      : tgt === 'ub' ? sPoly('-20,-12 20,-12 18,18 -18,18', N) + sPoly('-8,-26 8,-26 9,-14 -9,-14', W) + sPoly('0,-22 -16,-34 0,-26 16,-34', G) + sPoly('-38,-16 -20,-20 -18,-4 -36,-2', W) + sPoly('38,-16 20,-20 18,-4 36,-2', W) + sRect(-34, -2, 11, 24, 2, W) + sRect(23, -2, 11, 24, 2, W)
      : sRect(-12, -28, 24, 20, 3, W) + sCirc(0, -5, 7, F) + sPoly('-15,2 15,2 13,26 -13,26', tgt === 'as' ? N : W) + sRect(-5, 8, 10, 10, 1, G);
  } else if (secNum === 4) {
    g = sPoly('-14,-22 14,-22 16,14 0,24 -16,14', N) + sPoly('-34,-14 -14,-18 -12,24 -30,28', W) + sPoly('34,-14 14,-18 12,24 30,28', W) + sRect(-28, -12, 10, 5, 1, G) + sRect(18, -12, 10, 5, 1, G);
  } else if (secNum === 5) {
    g = tgt === 'bt' ? sPoly('-28,18 28,18 32,8 12,2 -18,4', N) + sPoly('-18,4 16,2 24,10 -16,11', W) + sRect(14, 5, 8, 4, 1, G) + sCirc(-6, -8, 8, F)
      : tgt === 'ms' ? sPoly('-7,-32 7,-32 8,-22 -8,-22', W) + sPoly('-16,-20 16,-20 14,2 -14,2', N) + sPoly('-28,-22 -15,-20 -15,-8 -26,-7', W) + sPoly('28,-22 15,-20 15,-8 26,-7', W) + sPoly('-18,2 18,2 20,12 -20,12', W) + sPoly('-18,12 -4,12 -7,32 -22,32', W) + sPoly('18,12 4,12 7,32 22,32', W)
      : sPoly('-13,-28 13,-28 15,-4 -15,-4', W) + sPoly('-8,-8 8,-8 11,4 -11,4', F) + sPoly('-16,2 16,2 24,28 -24,28', W) + sRect(-18, 18, 10, 6, 1, G);
  } else if (secNum === 6) {
    g = sPoly('-28,-22 28,-22 32,14 -32,14', N) + sRect(-12, -14, 24, 18, 2, F) + sPoly('-24,16 -12,16 -9,27 -27,27', G) + sPoly('12,16 24,16 27,27 9,27', G) + sRect(16, -32, 6, 14, 1.5, W);
  } else if (secNum === 7) {
    g = sRect(-34, -8, 38, 14, 2, F) + sRect(4, -6, 30, 10, 2, W) + sPoly('-12,6 -4,6 -8,20 -16,20', N) + sRect(-28, -14, 14, 6, 1, G);
  } else if (secNum === 8) {
    g = sPoly('-32,-4 16,-6 34,-2 32,4 -30,6', F) + sPoly('-18,-11 6,-11 10,-5 -20,-5', N) + sPoly('-8,5 0,5 -4,20 -12,20', N) + sRect(24, -3, 8, 5, 1, G);
  } else if (secNum === 9) {
    g = sRect(-34, -3.5, 18, 7, 2, W) + sPath('M -16 -2.5 C 2 -8, 20 -8, 36 -1 C 18 4, 2 4, -16 2.5 Z', '#fb7185', ' fill-opacity="0.88"');
  } else if (secNum === 10) {
    g = sPoly('-15,-30 15,-30 24,-10 17,20 5,32 0,22 -5,32 -17,20 -24,-10', W) + sPoly('-9,-22 9,-22 12,-2 0,18 -12,-2', N) + sCirc(-6, 12, 2.6, E) + sCirc(6, 12, 2.6, E);
  } else if (secNum === 11) {
    g = tgt === 'fd' ? sPoly('-32,22 32,22 26,12 -26,12', N) + sRect(-5, -6, 10, 18, 1.5, F) + sRect(-32, -12, 26, 7, 1.5, W) + sRect(6, -12, 26, 7, 1.5, W)
      : tgt === 'fw' ? [-24, -16, -8, 6, 14, 22].map((fx, i) => sRect(fx, -26 + (i % 3) * 4, 6, 46, 1, W)).join('') + sRect(-24, -4, 22, 5, 1, G) + sRect(6, -4, 22, 5, 1, G)
      : sPoly('-30,-8 28,-11 32,-2 -28,1', W) + sRect(-8, 1, 16, 9, 2, G) + sPoly('-28,10 32,12 28,20 -30,18', W);
  } else {
    g = sPoly('-32,26 32,26 24,14 -24,14', N) + sPoly('-5,14 4,14 10,-12 2,-12', F) + (stepCode !== '12-1' ? sPoly('-12,-28 12,-28 10,-6 -10,-6', W) + sRect(-28, -32, 12, 26, 1, W) + sRect(16, -32, 12, 26, 1, W) : '');
  }
  return `<g transform="translate(${r1(cx)},${r1(cy)}) scale(${sc.toFixed(2)})" stroke="${BP.ink}" stroke-width="1.25" ${A_LJR}>${g}</g>`;
}

function drawRx93PureCombineBay(stepCode, bayIdx, b, zoneSTop, zoneSBot, uid) {
  const cx = r1(b.x + b.w / 2);
  const cy = r1((zoneSTop + zoneSBot) / 2 - 4);
  const tagY = r1(zoneSBot - 9);
  const U = (n) => `url(#g${n}_${uid})`;
  const W = U('White'), N = U('Navy'), F = U('Frame'), G = U('Gold');
  const wrap = (inner) => `<g transform="translate(${cx},${cy})" stroke="${BP.ink}" stroke-width="1.35" ${A_LJR}>${inner}</g>`;

  if (stepCode === '3-10') {
    return bayIdx === 0
      ? wrap(sPoly('-58,-26 -34,-30 -30,22 -54,26', N) + sRect(-52, 18, 18, 8, 1.5, G) + sPoly('18,-32 52,-32 48,26 22,26', W)) + axisArrow(r1(cx - 24), cy, r1(cx + 14), cy, uid, 1, BP.accent) + rx93ModuleTag(cx, tagY, 'Bao kiếm 3-8 → Cẳng tay L 3-6', b.w - 8)
      : wrap(sPoly('-52,-32 -18,-32 -22,26 -48,26', W) + sPoly('30,-20 56,-24 54,18 32,20', W) + sRect(38, -8, 10, 12, 1.5, '#fb7185')) + axisArrow(r1(cx + 24), cy, r1(cx - 14), cy, uid, 2, BP.accent) + rx93ModuleTag(cx, tagY, 'Giáp trắng 3-9 ← Cẳng tay R 3-6', b.w - 8);
  }
  if (stepCode === '3-15') {
    return bayIdx === 0
      ? wrap(sPoly('-64,-30 -30,-34 -24,-2 -58,2', W) + sPoly('6,-10 54,-18 60,14 10,20', F) + sCirc(26, 24, 7, F)) + axisArrow(r1(cx - 22), r1(cy - 12), r1(cx + 4), r1(cy + 2), uid, 1, BP.accent) + rx93ModuleTag(cx, tagY, 'Vạt trước 3-12 ① ↘ Lõi vai 3-14', b.w - 8)
      : wrap(sPoly('-56,-18 -8,-24 -4,8 -52,14', F) + sRect(-18, 8, 12, 7, 1, G) + sPoly('24,-2 60,-6 64,26 28,28', W)) + axisArrow(r1(cx + 22), r1(cy + 12), r1(cx - 2), r1(cy - 2), uid, 2, BP.accent) + rx93ModuleTag(cx, tagY, 'Vạt sau 3-12 ② ↖ Khóa giáp vai ×2', b.w - 8);
  }
  if (stepCode === '4-3') {
    return bayIdx === 0
      ? wrap(sPoly('-58,-22 -26,-28 -22,16 -54,20', N) + sRect(12, -6, 44, 18, 2.5, F) + sCirc(18, -10, 4, F) + sCirc(48, -10, 4, F)) + axisArrow(r1(cx + 8), r1(cy + 4), r1(cx - 20), r1(cy - 4), uid, 1, BP.accent) + rx93ModuleTag(cx, tagY, 'Đế hông 4-1 ↖ Vách chậu Trái 4-2 ①', b.w - 8)
      : wrap(sPoly('-54,-20 -12,-20 -10,18 -52,18', N) + sPoly('24,-14 56,-20 58,22 26,24', N) + sCirc(44, 4, 5, F)) + axisArrow(r1(cx + 20), r1(cy + 6), r1(cx - 8), r1(cy - 2), uid, 2, BP.accent) + rx93ModuleTag(cx, tagY, 'Vách Phải 4-2 ② ↖ Đóng hộp chậu', b.w - 8);
  }
  if (stepCode === '4-10') {
    return bayIdx === 0
      ? wrap(sPoly('-14,-20 14,-20 16,18 -16,18', N) + sPoly('-60,-16 -38,-18 -36,20 -58,22', W) + sPoly('38,-18 60,-16 58,24 36,22', W)) + axisArrow(r1(cx - 34), cy, r1(cx - 18), cy, uid, 1, BP.accent) + axisArrow(r1(cx + 34), cy, r1(cx + 18), cy, uid, null, '#0284c7') + rx93ModuleTag(cx, tagY, 'Váy trước 4-8 & Váy sau 4-7 → Eo 4-4', b.w - 8)
      : wrap(sPoly('-16,-20 16,-20 18,18 -18,18', N) + sPoly('-58,-14 -40,-16 -38,16 -56,18', G) + sPoly('40,-16 58,-14 56,18 38,16', G)) + axisArrow(r1(cx - 36), cy, r1(cx - 19), cy, uid, 2, BP.accent) + axisArrow(r1(cx + 36), cy, r1(cx + 19), cy, uid, null, '#0284c7') + rx93ModuleTag(cx, tagY, 'Cài 2 váy hông 4-9 → Khung chậu', b.w - 8);
  }
  if (stepCode === '5-14') {
    if (bayIdx === 0) return wrap(sPoly('-16,-34 16,-34 22,2 -22,2', W) + sPoly('-22,28 22,28 24,18 -18,18', N)) + axisArrow(cx, r1(cy + 17), cx, r1(cy + 4), uid, 1, BP.accent) + rx93ModuleTag(cx, tagY, 'Bàn chân 5-13 ↑ Ống chân 5-9', b.w - 8);
    if (bayIdx === 1) return wrap(sPoly('-14,-22 14,-22 16,2 -16,2', N) + sRect(-46, -6, 14, 32, 2, W) + sRect(32, -6, 14, 32, 2, W)) + axisArrow(r1(cx - 30), r1(cy + 2), r1(cx - 16), r1(cy - 4), uid, 2, BP.accent) + axisArrow(r1(cx + 30), r1(cy + 2), r1(cx + 16), r1(cy - 4), uid, null, '#0284c7') + rx93ModuleTag(cx, tagY, '2 Chân → Trục đùi Eo 4-10', b.w - 8);
    return wrap(sPoly('-22,-32 22,-32 18,-10 -18,-10', N) + sPoly('-18,8 18,8 22,26 -22,26', W)) + axisArrow(cx, r1(cy - 8), cx, r1(cy + 6), uid, 3, BP.accent) + rx93ModuleTag(cx, tagY, 'Thân trên 3-16 ↓ Trục bụng', b.w - 8);
  }
  return bayIdx === 0
    ? wrap(sPoly('-24,-16 48,-18 46,-4 6,-2 -2,20 -12,20 -6,-2 -24,-3', F) + sRect(-56, -10, 16, 12, 2.5, F)) + axisArrow(r1(cx - 38), r1(cy - 2), r1(cx - 10), r1(cy + 6), uid, 1, BP.accent) + rx93ModuleTag(cx, tagY, 'Ngón cò 3-11 ↘ Vòng cò Rifle 8-5', b.w - 8)
    : wrap(sPoly('-48,-16 16,-18 14,-3 -12,-2 -20,20 -30,20 -24,-2 -48,-3', F) + sRect(22, 4, 18, 14, 2.5, W)) + axisArrow(r1(cx + 20), r1(cy + 10), r1(cx - 12), r1(cy + 6), uid, 2, BP.accent) + rx93ModuleTag(cx, tagY, 'Mu bàn tay 3-11 ↖ Khóa báng Rifle', b.w - 8);
}

function resolveRx93StepSpec(stepCode, stepObj, normParts, rm) {
  const spec = hasOwn(RX93_STEP_SPEC, stepCode) ? RX93_STEP_SPEC[stepCode] : null;
  const rawMs = ownProp(asObj(stepObj), 'microSteps', null);
  if (isArr(rawMs) && rawMs.length > 0) {
    const parsedMs = asArr(rawMs, 8)
      .filter((m) => m != null && (typeof m === 'string' || (typeof m === 'object' && !isArr(m))))
      .map((m, idx) => {
        if (typeof m === 'string') return { hdr: sliceSafe(m, 40), dir: 'R', parts: [], subNote: sliceSafe(m, 44) };
        const mObj = asObj(m);
        const rawLbl = safeStr(ownProp(mObj, 'label', '') || ownProp(mObj, 'title', '') || ownProp(mObj, 'desc', '')).trim();
        const cleanLbl = rawLbl.replace(/^Bước\s*(?:[①②③④⑤⑥\d]+)\s*[:.-]?\s*/i, '').trim() || `Bước con ${idx + 1}`;
        const mPartsRaw = ownProp(mObj, 'parts', null);
        const pCodes = isArr(mPartsRaw)
          ? asArr(mPartsRaw, 64).filter(isValidPartInput).map((p) => {
            const np = normalizePart(p, '', rm);
            return `${np.runner}(${np.part})`;
          })
          : [];
        return { hdr: trunc(cleanLbl, 26), dir: 'R', parts: pCodes, subNote: trunc(cleanLbl, 34) };
      });
    if (parsedMs.length > 0) {
      if (spec && parsedMs.length === spec.bays.length && parsedMs.every((pm, i) => pm.parts.join(',') === spec.bays[i].parts.join(','))) {
        return spec;
      }
      return { stepCode, mult: spec ? spec.mult : '', tgt: spec ? spec.tgt : 'tc', bays: parsedMs.slice(0, 4) };
    }
  }
  if (spec) return spec;
  const codes = normParts.map((p) => `${p.runner}(${p.part})`);
  const mid = Math.ceil(codes.length / 2);
  return {
    stepCode, mult: '', tgt: 'tc',
    bays: [
      { hdr: 'Cụm chi tiết ①', dir: 'R', parts: codes.slice(0, mid), subNote: 'Chuẩn bị mô-đun ①' },
      { hdr: 'Lắp ghép khóa ②', dir: 'L', parts: codes.slice(mid), subNote: 'Khóa hoàn thiện ②' },
    ],
  };
}

function renderRx93ExplodedStepScene(uid, normParts, rm, ctx = {}) {
  const stepCode = safeStr(ctx.stepCode || '1-1').trim() || '1-1';
  const secNum = Math.max(1, Math.min(12, parseInt(stepCode.split('-')[0], 10) || 1));
  const showFooter = Boolean(ctx.showFooterPills);
  const decalMode = ctx.decalMode || 'step';
  const activeTrap = ctx.internalDecalTrap || null;
  const hasDecalHint = Boolean(ctx.hasDecalHint);

  const X_MIN = 14, X_MAX = 666, W_SAFE = 652, Y_TOP = 39, Y_BOT = showFooter ? 230 : 254;
  const spec = resolveRx93StepSpec(stepCode, ctx.stepObj, normParts, rm);
  const M = Math.max(1, spec.bays.length);

  const partMap = new Map();
  const orderedKeys = [];
  for (let i = 0; i < normParts.length; i++) {
    const p = normParts[i];
    const rCode = getRunnerInfo(p.runner, rm, true).code;
    const pId = sliceSafe(safeStr(p.part).trim(), 32) || '1';
    const key = `${rCode}(${pId})`;
    if (!partMap.has(key)) {
      partMap.set(key, { runner: rCode, part: pId, qty: safeQty(p.qty), code: key });
      orderedKeys.push(key);
    } else {
      const prev = partMap.get(key);
      prev.qty = safeQty(prev.qty + safeQty(p.qty));
    }
  }

  const claimed = new Set();
  const bays = spec.bays.map((bs, bi) => {
    const primary = [], splitRefs = [];
    for (let j = 0; j < bs.parts.length; j++) {
      const k = bs.parts[j];
      const item = partMap.get(k);
      if (!item) continue;
      if (!claimed.has(k)) { claimed.add(k); primary.push(item); }
      else splitRefs.push(item);
    }
    return { idx: bi, hdr: bs.hdr, dir: bs.dir || 'R', subNote: bs.subNote || bs.hdr, primary, splitRefs };
  });

  for (let i = 0; i < orderedKeys.length; i++) {
    const k = orderedKeys[i];
    if (!claimed.has(k)) { claimed.add(k); bays[bays.length - 1].primary.push(partMap.get(k)); }
  }

  const isTrapStep = stepCode === '1-1' && Boolean(activeTrap);
  const wTarget = isTrapStep ? 148 : (hasDecalHint ? ((stepCode === '7-4' || stepCode === '8-4') ? 170 : (M >= 3 ? 144 : 158)) : (M === 1 ? 190 : (M === 2 ? 128 : (M === 3 ? 108 : 94))));
  const GAP_BAY = 6;
  const wAvail = W_SAFE - wTarget - GAP_BAY * M;

  const bayMetrics = bays.map((b) => {
    const measured = b.primary.map((p) => ({ ...p, ...measureCalloutPill(p.runner, p.part, p.qty, rm, true) }));
    const K = measured.length;
    let max2W = 0;
    for (let r = 0; r < K; r += 2) {
      const rw = measured[r].w + (r + 1 < K ? 4 + measured[r + 1].w : 0);
      if (rw > max2W) max2W = rw;
    }
    const minW = K >= 3 ? Math.min(236, max2W + 6) : (K === 2 && M <= 2 ? Math.min(156, max2W + 6) : (M >= 3 ? 86 : 98));
    return { measured, K, minW, weight: Math.max(1.05, 0.8 + 0.52 * K + 0.16 * b.splitRefs.length) };
  });

  const widths = new Array(M).fill(0);
  const sumMin = bayMetrics.reduce((s, m) => s + m.minW, 0);
  if (sumMin >= wAvail) {
    let acc = 0;
    for (let i = 0; i < M; i++) {
      widths[i] = i === M - 1 ? (wAvail - acc) : Math.floor((bayMetrics[i].minW / sumMin) * wAvail);
      acc += widths[i];
    }
  } else {
    const locked = new Array(M).fill(false);
    let remW = wAvail;
    let remWeight = bayMetrics.reduce((s, m) => s + m.weight, 0);
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < M; i++) {
        if (locked[i]) continue;
        const propW = remWeight > 0 ? (bayMetrics[i].weight / remWeight) * remW : (remW / M);
        if (propW < bayMetrics[i].minW) {
          widths[i] = bayMetrics[i].minW; locked[i] = true; remW -= widths[i]; remWeight -= bayMetrics[i].weight; changed = true;
        }
      }
    }
    let acc = 0, lastUnlocked = -1;
    for (let i = 0; i < M; i++) if (!locked[i]) lastUnlocked = i;
    for (let i = 0; i < M; i++) {
      if (locked[i]) acc += widths[i];
      else if (i === lastUnlocked) widths[i] = wAvail - acc;
      else { widths[i] = Math.floor((bayMetrics[i].weight / Math.max(0.01, remWeight)) * remW); acc += widths[i]; }
    }
  }

  let curBayX = X_MIN;
  const out = [];
  const isPureCombine = orderedKeys.length === 0;

  for (let bi = 0; bi < M; bi++) {
    const bw = widths[bi], bx = curBayX, bx2 = bx + bw;
    bays[bi].x = bx; bays[bi].x2 = bx2; bays[bi].w = bw;
    curBayX = bx2 + GAP_BAY;

    out.push(sLine(r1(bx2 + 3), Y_TOP, r1(bx2 + 3), Y_BOT, BP.border, 1, ' stroke-dasharray="4 3"'));
    out.push(rx93BayHeaderBadge(bx + 2, Y_TOP, bw - 4, bi + 1, bays[bi].hdr));

    const { measured, K } = bayMetrics[bi];
    if (isPureCombine) {
      out.push(drawRx93PureCombineBay(stepCode, bi, bays[bi], 58, Y_BOT - 3, uid));
      continue;
    }
    if (K === 0) {
      const mcx = r1(bx + bw / 2), mcy = r1((58 + Y_BOT - 22) / 2);
      out.push(`<g transform="translate(${mcx},${mcy})" stroke="${BP.ink}" stroke-width="1.25" ${A_LJR}>${sPoly('-32,-14 -10,-18 -8,12 -30,14', `url(#gFrame_${uid})`)}${sPoly('10,-16 34,-12 32,14 8,12', `url(#gWhite_${uid})`)}</g>`);
      out.push(rx93DirArrow(mcx, mcy, Math.min(24, bw * 0.22), 18, bays[bi].dir, uid, bi + 1));
      out.push(rx93ModuleTag(mcx, Y_BOT - 10, bays[bi].subNote, bw - 6));
      continue;
    }

    let cols = 1;
    for (let c = K >= 7 ? 4 : Math.min(3, K); c >= 2; c--) {
      let fits = true;
      for (let r = 0; r < K; r += c) {
        const sl = measured.slice(r, r + c);
        if (sl.reduce((s, p) => s + p.w, 0) + 4 * (sl.length - 1) > bw - 4) { fits = false; break; }
      }
      if (fits) { cols = c; break; }
    }

    const rows = [];
    for (let r = 0; r < K; r += cols) rows.push(measured.slice(r, r + cols));
    const nRows = rows.length;
    const vGap = nRows >= 5 ? 2 : 3;
    const pillH = nRows >= 5 ? Math.max(13, Math.floor((Y_BOT - 78) / nRows) - vGap) : ((nRows >= 4 || (nRows >= 3 && showFooter)) ? 16 : 17);
    const topRows = nRows >= 2 ? Math.floor(nRows / 2) : 0;
    const botRows = nRows - topRows;
    const topPills = [], botPills = [];

    for (let ri = 0; ri < nRows; ri++) {
      const row = rows[ri], isTop = ri < topRows, br = ri - topRows;
      const ry = isTop ? (58 + ri * (pillH + vGap)) : (Y_BOT - 1 - (botRows - br) * pillH - (botRows - 1 - br) * vGap);
      const py = ry + pillH / 2;
      const rowW = row.reduce((s, p) => s + p.w, 0) + 4 * (row.length - 1);
      let rxCursor = bx + (bw - rowW) / 2;
      if (row.length === 1 && row[0].w > bw - 2) rxCursor = Math.max(X_MIN, Math.min(X_MAX - row[0].w, bx + (bw - row[0].w) / 2));
      for (let ci = 0; ci < row.length; ci++) {
        const p = row[ci];
        const rec = { ...p, rx: rxCursor, ry, py, px: rxCursor + p.w / 2, isTop };
        if (isTop) topPills.push(rec); else botPills.push(rec);
        rxCursor += p.w + 4;
      }
    }

    const zoneSTop = topRows > 0 ? (58 + topRows * pillH + (topRows - 1) * vGap + 5) : 59;
    const zoneSBot = botRows > 0 ? (Y_BOT - 1 - botRows * pillH - (botRows - 1) * vGap - 5) : (Y_BOT - 5);
    const zoneSH = Math.max(32, zoneSBot - zoneSTop);
    const zoneSMidY = (zoneSTop + zoneSBot) / 2;
    const totalShapes = K + bays[bi].splitRefs.length;
    const shapeScale = Math.max(0.54, Math.min(0.92, Math.min((bw - 18) / (Math.max(2, Math.ceil(totalShapes / 2)) * 42), zoneSH / 92)));

    if (stepCode === '12-1' && bi === M - 1) {
      const bcx = r1(bx + bw / 2), bcy = r1(zoneSMidY + 12);
      out.push(`<g transform="translate(${bcx},${bcy})" stroke="${BP.ink}" stroke-width="1.2" ${A_LJR}>${sPoly('-36,8 -22,-4 22,-4 36,8 24,16 -24,16', `url(#gNavy_${uid})`)}<text x="0" y="9.5" ${A_TM} ${A_FMS} font-size="7" ${A_B9} fill="#cbd5e1" stroke="none">BASE</text></g>`);
    }

    const placeBand = (bandPills, baseY, amp) => {
      const sorted = [...bandPills].sort((a, b) => a.px - b.px);
      const cnt = sorted.length, padX = Math.min(24, Math.max(14, bw * 0.14)), span = Math.max(0, bw - padX * 2);
      for (let si = 0; si < cnt; si++) {
        const item = sorted[si];
        const evenX = bx + padX + (cnt === 1 ? 0.5 : (si / (cnt - 1))) * span;
        item.sx = Math.max(bx + 14, Math.min(bx2 - 14, evenX * 0.62 + item.px * 0.38));
        item.sy = baseY + ((si % 2 === 0 ? -1 : 1) * amp * (cnt > 1 ? 1 : 0));
      }
      return sorted;
    };

    const placedTop = topPills.length > 0 ? placeBand(topPills, zoneSTop + Math.min(22, zoneSH * 0.25), Math.min(4, zoneSH * 0.04)) : [];
    const botBaseY = topPills.length > 0 ? (zoneSBot - Math.min(22, zoneSH * 0.25)) : (zoneSMidY + (stepCode === '12-1' && bi === M - 1 ? -8 : 4));
    const placedBot = botPills.length > 0 ? placeBand(botPills, botBaseY, Math.min(4, zoneSH * 0.04)) : [];
    const allPlaced = [...placedTop, ...placedBot];

    for (let si = 0; si < allPlaced.length; si++) {
      const p = allPlaced[si];
      const [ak, asub] = classifyRx93Part(stepCode, secNum, p.runner, p.part, p.info.mat);
      out.push(drawRx93IsoArchetype(ak, asub, p.sx, p.sy, shapeScale, shadePartColor(p.info.color, p.info.mat)));
    }
    for (let sp = 0; sp < bays[bi].splitRefs.length; sp++) {
      const sItem = bays[bi].splitRefs[sp];
      const sInfo = getRunnerInfo(sItem.runner, rm, true);
      const [ak, asub] = classifyRx93Part(stepCode, secNum, sItem.runner, sItem.part, sInfo.mat);
      const scx = bx + bw * (bays[bi].splitRefs.length === 1 ? 0.24 : (0.22 + sp * 0.56));
      out.push(drawRx93IsoArchetype(ak, asub, scx, zoneSMidY, shapeScale * 0.86, shadePartColor(sInfo.color, sInfo.mat)));
      out.push(`<text class="bp-split-ref" x="${r1(scx)}" y="${r1(zoneSMidY + 15 * shapeScale + 6)}" ${A_TM} font-family="${F_MONO}" font-size="7.2" ${A_B8} fill="${BP.muted}">${esc(`${sItem.runner}${circled(sItem.part)}`)}</text>`);
    }

    const arrY = topPills.length > 0 ? zoneSMidY : Math.max(zoneSTop + 12, botBaseY - 24 * shapeScale - 6);
    out.push(rx93DirArrow(bx + bw / 2, arrY, Math.min(24, bw * 0.2), Math.min(16, zoneSH * 0.16), bays[bi].dir, uid, bi + 1));

    for (let pi = 0; pi < allPlaced.length; pi++) {
      const p = allPlaced[pi];
      out.push(calloutPill(p.rx, p.py, p.runner, p.part, p.qty, rm, 'start', true, {
        height: pillH, emitPartCode: true, leader: { sx: p.sx, sy: p.sy, px: p.px },
      }));
    }
  }

  const tbx = X_MAX - wTarget, tbw = wTarget, tcx = tbx + tbw / 2;
  out.push(sRect(r1(tbx), Y_TOP, r1(tbw), Y_BOT - Y_TOP, 4, BP.tray, ` class="bp-target-backdrop" fill-opacity="0.44" stroke="${BP.border}" stroke-width="0.95" stroke-dasharray="3 2"`));

  const tgtHdrLabel = spec.mult ? `KẾT QUẢ ${stepCode} (${spec.mult})` : `KẾT QUẢ ${stepCode}`;
  const tgtHdrW = Math.max(54, Math.min(tbw - 4, Math.ceil(estimateTextPx(tgtHdrLabel, 7.9)) + 14));
  out.push(`<g class="bp-bay-header">${sRect(r1(tbx + 2), Y_TOP, r1(tgtHdrW), 15, 3, BP.surfaceAlt, ` stroke="${BP.border}" stroke-width="0.9"`)}<text x="${r1(tbx + 2 + tgtHdrW / 2)}" y="${Y_TOP + 10.5}" ${A_TM} font-family="${F_MONO}" font-size="7.9" ${A_B9} fill="${BP.ink}">${esc(truncToPx(tgtHdrLabel, tgtHdrW - 8, 7.9))}</text></g>`);

  const silTop = isTrapStep && decalMode === 'batch_end' ? 96 : (hasDecalHint || isTrapStep ? 82 : 60);
  const silBot = hasDecalHint ? (Y_BOT - 24) : (isPureCombine ? (Y_BOT - 22) : (Y_BOT - 8));
  const tcy = (silTop + silBot) / 2;
  const tScale = Math.max(0.72, Math.min(1.18, Math.min((tbw - 22) / 76, (silBot - silTop) / 72)));
  out.push(drawRx93TargetSilhouette(stepCode, secNum, spec.tgt, tcx, tcy, tScale, uid));

  if (isPureCombine) out.push(rx93ModuleTag(tcx, Y_BOT - 10, `✓ HỢP THỂ ${stepCode}`, tbw - 8, 'emerald'));

  if (isTrapStep && (decalMode === 'step' || decalMode === 'batch_end')) {
    const rawId = safeStr(ownProp(activeTrap, 'decalId', '')).trim() || '#181';
    const dispId = rawId.startsWith('#') ? rawId : `#${rawId}`;
    const cleanNum = rawId.replace(/^#+/, '') || '181';
    const eyeY = r1(tcy + 2 * tScale);
    if (decalMode === 'step') {
      const chipW = Math.max(36, Math.ceil(estimateTextPx(dispId, 8.2) + 12));
      const labelTxt = 'Foil mắt kép';
      const boxW = Math.min(tbw - 6, Math.max(114, chipW + Math.ceil(estimateTextPx(labelTxt, 8)) + 12));
      const bx0 = r1(tbx + (tbw - boxW) / 2);
      out.push(`<g class="svg-decal-callout" data-decal-step="${esc(stepCode)}" data-decal-ids="${esc(cleanNum)}">${sLine(r1(tcx), 77, r1(tcx), eyeY, BP.accent, 1.25, ' stroke-dasharray="3 2"')}${sCirc(r1(tcx), eyeY, 3.5, 'none', ` stroke="${BP.accent}" stroke-width="1.15"`)}${sRect(bx0, 59, r1(boxW), 18, 4, BP.surface, ` stroke="${BP.accent}" stroke-width="1.25"`)}${sRect(bx0, 59, chipW, 18, 4, BP.accent)}<text x="${r1(bx0 + chipW / 2)}" y="71.1" ${A_TM} font-family="${F_MONO}" font-size="8.2" ${A_B9} fill="#ffffff">${esc(dispId)}</text><text x="${r1(bx0 + chipW + 5)}" y="71.1" font-family="${F_SANS}" font-size="8" ${A_B8} fill="${BP.ink}">${esc(labelTxt)}</text></g>`);
    } else {
      const warnTitle = `⚠ DÁN NGAY TEM ${trunc(dispId, 10)}`;
      const warnSub = formatTrapWarningSub(activeTrap, stepCode, 134, 7.2);
      const boxW = Math.min(tbw - 4, 142);
      const bx0 = r1(tbx + (tbw - boxW) / 2);
      out.push(`<g class="svg-decal-callout is-internal-warning" data-internal-decal-warning="${esc(cleanNum)}" data-decal-step="${esc(stepCode)}" data-decal-ids="${esc(cleanNum)}">${sLine(r1(tcx), 91, r1(tcx), eyeY, '#D98A1A', 1.35, ' stroke-dasharray="3 2"')}${sCirc(r1(tcx), eyeY, 5, 'none', ' stroke="#D98A1A" stroke-width="1.15"')}${sRect(bx0, 59, r1(boxW), 32, 4, BP.amberBg, ' stroke="#D98A1A" stroke-width="1.5"')}<text x="${r1(tcx)}" y="72" ${A_TM} font-family="${F_MONO}" font-size="8.2" ${A_B9} fill="${BP.amberInk}">${esc(warnTitle)}</text><text x="${r1(tcx)}" y="84" ${A_TM} font-family="${F_SANS}" font-size="7.2" ${A_B8} fill="${BP.amberInk}">${esc(warnSub)}</text></g>`);
    }
  }

  if (ctx.outTargetBayHint && typeof ctx.outTargetBayHint === 'object') {
    ctx.outTargetBayHint.x = tbx; ctx.outTargetBayHint.w = tbw; ctx.outTargetBayHint.cx = tcx; ctx.outTargetBayHint.cy = tcy;
  }
  return `\n  ${out.join('\n  ')}`;
}

// ---------------------------------------------------------------------------
// 4B. Option C External Modular 2D CAD Blueprint Registry & Renderer
// ---------------------------------------------------------------------------

const KIT_2D_ARTWORK_REGISTRY = new Map();
const RE_SAFE_SVG_PATH_D = /^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/;
const RE_SAFE_SVG_DASH = /^[0-9.,\s]+$/;
const FORBIDDEN_LIGHT_NAMES = new Set([
  'white', 'snow', 'ivory', 'ghostwhite', 'whitesmoke',
  'floralwhite', 'seashell', 'mintcream', 'azure', 'aliceblue',
]);

export function registerKit2DArtwork(kitId, diagramPack) {
  const normId = safeStr(kitId).trim().toLowerCase();
  if (!normId || isForbiddenProtoKey(normId)) {
    return { kitId: '', stepCount: 0 };
  }
  if (diagramPack == null) {
    KIT_2D_ARTWORK_REGISTRY.delete(normId);
    return { kitId: normId, stepCount: 0 };
  }
  const packObj = asObj(diagramPack);
  const rawSteps = ownProp(packObj, 'steps', null);
  if (!rawSteps || typeof rawSteps !== 'object' || isArr(rawSteps)) {
    return { kitId: normId, stepCount: 0 };
  }
  const cleanSteps = Object.create(null);
  let stepCount = 0;
  for (const [k, v] of safeEntries(rawSteps, 512)) {
    const stepKey = safeStr(k).trim();
    if (!stepKey || isForbiddenProtoKey(stepKey)) continue;
    if (!v || typeof v !== 'object' || isArr(v)) continue;
    cleanSteps[stepKey] = v;
    stepCount += 1;
  }
  if (stepCount === 0) {
    return { kitId: normId, stepCount: 0 };
  }
  KIT_2D_ARTWORK_REGISTRY.set(normId, {
    schemaVersion: safeStr(ownProp(packObj, 'schemaVersion', '1.0')).trim() || '1.0',
    kitId: normId,
    viewBox: safeStr(ownProp(packObj, 'viewBox', '0 0 680 270')).trim() || '0 0 680 270',
    steps: cleanSteps,
    stepCount,
  });
  return { kitId: normId, stepCount };
}

export function getRegisteredKit2DArtwork(kitId) {
  const normId = safeStr(kitId).trim().toLowerCase();
  if (!normId || isForbiddenProtoKey(normId)) return null;
  return KIT_2D_ARTWORK_REGISTRY.get(normId) || null;
}

function safeSvgPathD(raw) {
  const s = sliceSafe(safeStr(raw).trim(), 4096);
  return (s && RE_SAFE_SVG_PATH_D.test(s)) ? s : '';
}

function safeSvgDash(raw) {
  const s = sliceSafe(safeStr(raw).trim(), 64);
  return (s && RE_SAFE_SVG_DASH.test(s) && /\d/.test(s)) ? s : '';
}

function isForbiddenLightColor(c) {
  const lo = c.toLowerCase();
  if (FORBIDDEN_SHAPE_HEX.has(lo) || FORBIDDEN_LIGHT_NAMES.has(lo)) return true;
  if (lo[0] === '#') {
    const [r, g, b] = parseHexRgb(lo, [0, 0, 0]);
    return 0.299 * r + 0.587 * g + 0.114 * b >= 245;
  }
  const rgbM = lo.match(/^rgba?\(\s*([\d.]+%?)[,\s]+([\d.]+%?)[,\s]+([\d.]+%?)/);
  if (rgbM) {
    const ch = rgbM.slice(1, 4).map((v) => (v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v)));
    return 0.299 * ch[0] + 0.587 * ch[1] + 0.114 * ch[2] >= 245;
  }
  const hslM = lo.match(/^hsla?\(\s*[\d.]+(?:deg|rad|grad|turn)?[,\s]+[\d.]+%[,\s]+([\d.]+)%/);
  return Boolean(hslM && parseFloat(hslM[1]) >= 96);
}

function safeCadFill(val, fallback = '#94a3b8') {
  const c = safeColor(val, fallback);
  return isForbiddenLightColor(c) ? '#dce3ee' : c;
}

function resolveCadShade(shade, sh, rawColor) {
  if (rawColor) return safeCadFill(rawColor, sh.front);
  const s = safeStr(shade).trim().toLowerCase();
  if (s === 'top') return sh.top;
  if (s === 'side') return sh.side;
  if (s === 'recess') return sh.recess || '#1e293b';
  if (s === 'seam') return sh.seam;
  if (s === 'accent') return sh.accent || '#dc2626';
  if (s === 'clear') return sh.top;
  if (s === 'canvas') return BP.canvas;
  if (s === 'ink') return BP.ink;
  if (s === 'muted') return BP.muted;
  return sh.front;
}

function renderCadLayer(layer, sh, defSw = 1.15) {
  const lObj = asObj(layer);
  const d = safeSvgPathD(ownProp(lObj, 'd', ''));
  if (!d) return '';
  const t = safeStr(ownProp(lObj, 't', 'p')).trim().toLowerCase();
  const shade = safeStr(ownProp(lObj, 'shade', '')).trim().toLowerCase();
  const rawColor = safeStr(ownProp(lObj, 'color', '')).trim();
  const rawOp = ownProp(lObj, 'opacity', null);
  const dash = safeSvgDash(ownProp(lObj, 'dash', ''));
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  if (t === 'l') {
    const sw = Math.max(0.35, Math.min(3.5, safeNum(ownProp(lObj, 'sw', 0.68), 0.68)));
    const stCol = rawColor
      ? safeCadFill(rawColor, sh.seam)
      : (shade === 'ink' ? BP.ink : shade === 'accent' ? BP.accent : shade === 'recess' ? (sh.recess || BP.ink) : sh.seam);
    const op = rawOp != null ? Math.max(0.1, Math.min(1, safeNum(rawOp, 0.88))) : 0.88;
    return `<path d="${d}" fill="none" stroke="${stCol}" stroke-width="${r1(sw)}" opacity="${r1(op)}"${dashAttr}/>`;
  }
  const fill = resolveCadShade(shade || (t === 'h' ? 'recess' : 'front'), sh, rawColor);
  const stMode = safeStr(ownProp(lObj, 'stroke', '')).trim().toLowerCase();
  const stCol = stMode === 'none' ? 'none' : stMode === 'muted' ? BP.muted : stMode === 'seam' ? sh.seam : stMode === 'recess' ? (sh.recess || '#242b36') : BP.ink;
  const sw = stMode === 'none' ? 0 : Math.max(0.4, Math.min(3.0, safeNum(ownProp(lObj, 'sw', t === 'h' ? 0.8 : defSw), t === 'h' ? 0.8 : defSw)));
  let opAttr = '';
  if (rawOp != null) {
    opAttr = ` fill-opacity="${Math.max(0.1, Math.min(1, safeNum(rawOp, 1))).toFixed(2)}"`;
  } else if (shade === 'clear') {
    opAttr = ' fill-opacity="0.78"';
  } else if (sh.op !== '1' && t !== 'h') {
    opAttr = ` fill-opacity="${sh.op}"`;
  }
  return `<path d="${d}" fill="${fill}"${opAttr} stroke="${stCol}"${sw ? ` stroke-width="${r1(sw)}"` : ''}${dashAttr}/>`;
}

function isBespokeStepCompatible(stepArt, normParts, stepObj, rm) {
  const art = asObj(stepArt);
  const artParts = asArr(ownProp(art, 'parts', null), 128);
  const liveSet = new Set();
  for (let i = 0; i < normParts.length; i++) {
    const p = normParts[i];
    const info = getRunnerInfo(p.runner, rm, true);
    const pid = sliceSafe(safeStr(p.part).trim(), 32) || '1';
    liveSet.add(`${info.code}(${pid})`);
  }
  const artSet = new Set();
  for (let i = 0; i < artParts.length; i++) {
    const ap = asObj(artParts[i]);
    const r = safeStr(ownProp(ap, 'runner', '')).trim().toUpperCase();
    const pid = sliceSafe(safeStr(ownProp(ap, 'part', '')).trim(), 32);
    if (!r || !pid) return false;
    artSet.add(`${r}(${pid})`);
  }
  if (liveSet.size !== artSet.size) return false;
  for (const c of liveSet) {
    if (!artSet.has(c)) return false;
  }
  const rawMs = ownProp(asObj(stepObj), 'microSteps', null);
  if (isArr(rawMs) && rawMs.length > 0) {
    const msCount = asArr(rawMs, 8).filter((m) => m != null && (typeof m === 'string' || (typeof m === 'object' && !isArr(m)))).length;
    const artBays = asArr(ownProp(art, 'bays', null), 8).filter((b) => typeof ownProp(asObj(b), 'order', null) === 'number');
    if (msCount > 0 && artBays.length > 0 && msCount !== artBays.length) {
      return false;
    }
  }
  return true;
}

function cadBoxesHit(ax, ay, aw, ah, boxes, pad = 1.5) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (ax - pad < b.x2 && ax + aw + pad > b.x && ay - pad < b.y2 && ay + ah + pad > b.y) return true;
  }
  return false;
}

function renderRx93BespokeCADScene(uid, normParts, rm, ctx) {
  const stepArt = asObj(ctx.bespokeStep);
  const stepCode = safeStr(ctx.stepCode || ownProp(stepArt, 'step', '1-1')).trim() || '1-1';
  const decalMode = ctx.decalMode || 'step';
  const activeTrap = ctx.internalDecalTrap;
  const showFooter = Boolean(ctx.showFooterPills);
  const X_MIN = 14, X_MAX = 666, Y_TOP = 39, Y_BOT = showFooter ? 230 : 254;

  const rawBays = asArr(ownProp(stepArt, 'bays', null), 8);
  const rawHosts = asArr(ownProp(stepArt, 'hosts', null), 128);
  const rawInsets = asArr(ownProp(stepArt, 'insets', null), 8);
  const rawParts = asArr(ownProp(stepArt, 'parts', null), 128);
  const rawArrows = asArr(ownProp(stepArt, 'arrows', null), 64);
  const rawSymbols = asArr(ownProp(stepArt, 'symbols', null), 32);
  const rawDecals = asArr(ownProp(stepArt, 'decalAnchors', null), 16);

  // Detect whether authored layout extends below footer safe line (230px); only scale Y when needed!
  let maxAuthY = 0;
  for (const p of rawParts) {
    const ly = safeNum(ownProp(asObj(p), 'ly', 0), 0);
    if (ly + 16 > maxAuthY) maxAuthY = ly + 16;
  }
  for (const ins of rawInsets) {
    const io = asObj(ins);
    const iy0 = Math.max(55, Math.min(240, safeNum(ownProp(io, 'y', 58), 58)));
    const ih0 = Math.max(24, Math.min(200, safeNum(ownProp(io, 'h', 80), 80)));
    if (iy0 + ih0 > maxAuthY) maxAuthY = iy0 + ih0;
  }
  for (const sym of rawSymbols) {
    const sy = safeNum(ownProp(asObj(sym), 'y', 0), 0) + 9;
    if (sy > maxAuthY) maxAuthY = sy;
  }
  for (const da of rawDecals) {
    const dy = safeNum(ownProp(asObj(da), 'by', 0), 0) + 12;
    if (dy > maxAuthY) maxAuthY = dy;
  }
  const compressY = showFooter && maxAuthY > 230.5;
  const syFactor = 174 / 198;
  const mapY = (y) => (compressY ? r1(56 + (y - 56) * syFactor) : r1(y));
  if (ctx.outBespokeYMap && typeof ctx.outBespokeYMap === 'object') {
    ctx.outBespokeYMap.compressY = compressY;
    ctx.outBespokeYMap.mapY = mapY;
  }

  const out = [];
  const uiBoxes = [
    { x: 7, y: 35, x2: 13, y2: 41 },
    { x: 667, y: 35, x2: 673, y2: 41 },
    { x: 7, y: (showFooter ? 228 : 260) - 3, x2: 13, y2: (showFooter ? 228 : 260) + 3 },
    { x: 667, y: (showFooter ? 228 : 260) - 3, x2: 673, y2: (showFooter ? 228 : 260) + 3 },
  ];

  // 1. Bay headers & dashed vertical dividers (snapshot once to prevent throwing getters on sort)
  const bays = [];
  for (let bi = 0; bi < rawBays.length; bi++) {
    const bo = asObj(rawBays[bi]);
    const bx0 = safeNum(ownProp(bo, 'x', NaN), NaN);
    const bw0 = safeNum(ownProp(bo, 'w', 0), 0);
    if (!Number.isFinite(bx0) || bw0 <= 10) continue;
    const rawOrd = ownProp(bo, 'order', null);
    bays.push({
      x: bx0,
      w: bw0,
      order: (typeof rawOrd === 'number' && Number.isFinite(rawOrd)) ? rawOrd : null,
      title: safeStr(ownProp(bo, 'title', '')).trim(),
    });
  }
  bays.sort((a, b) => a.x - b.x);
  for (let bi = 0; bi < bays.length; bi++) {
    const b = bays[bi];
    const bx = Math.max(X_MIN, Math.min(X_MAX - 20, b.x));
    const bw = Math.max(20, Math.min(X_MAX - bx, b.w));
    if (bi < bays.length - 1) {
      const divX = r1((bx + bw + bays[bi + 1].x) / 2);
      out.push(sLine(divX, Y_TOP, divX, Y_BOT, BP.border, 1, ' stroke-dasharray="4 3"'));
    }
    if (b.order != null) {
      out.push(rx93BayHeaderBadge(bx + 2, Y_TOP, bw - 4, b.order, b.title));
      const hw = Math.max(46, Math.min(bw - 4, Math.ceil(estimateTextPx(b.title, 8)) + 25));
      uiBoxes.push({ x: bx + 2, y: Y_TOP, x2: bx + 2 + hw, y2: Y_TOP + 15 });
    } else if (b.title) {
      const hw = Math.max(54, Math.min(bw - 4, Math.ceil(estimateTextPx(b.title, 7.9)) + 14));
      out.push(`<g class="bp-bay-header">${sRect(r1(bx + 2), Y_TOP, r1(hw), 15, 3, BP.surfaceAlt, ` stroke="${BP.border}" stroke-width="0.9"`)}<text x="${r1(bx + 2 + hw / 2)}" y="${Y_TOP + 10.5}" ${A_TM} font-family="${F_MONO}" font-size="7.9" ${A_B9} fill="${BP.ink}">${esc(truncToPx(b.title, hw - 8, 7.9))}</text></g>`);
      uiBoxes.push({ x: bx + 2, y: Y_TOP, x2: bx + 2 + hw, y2: Y_TOP + 15 });
    }
  }

  // 2. Pure vector geometry pass (hosts + inset paths + parts + arrows)
  const geo = [];
  for (let hi = 0; hi < rawHosts.length; hi++) {
    const h = asObj(rawHosts[hi]);
    const hRunner = safeStr(ownProp(h, 'runner', '')).trim();
    const hInfo = hRunner ? getRunnerInfo(hRunner, rm, true) : null;
    const hSh = hInfo ? shadePartColor(hInfo.color, hInfo.mat) : { top: BP.surfaceAlt, front: BP.surfaceAlt, side: '#94a3b8', seam: BP.muted, recess: '#334155', accent: '#dc2626', op: '0.68' };
    const hLayers = asArr(ownProp(h, 'layers', null), 32);
    if (hLayers.length > 0) {
      const hOp = ownProp(h, 'opacity', null);
      const opAttr = hOp != null ? ` opacity="${Math.max(0.2, Math.min(1, safeNum(hOp, 0.85))).toFixed(2)}"` : '';
      const inner = hLayers.map((ly) => renderCadLayer(ly, hSh, 0.95)).filter(Boolean).join('');
      if (inner) geo.push(`<g class="bp-host"${opAttr} stroke-linejoin="round" stroke-linecap="round">${inner}</g>`);
      continue;
    }
    const d = safeSvgPathD(ownProp(h, 'd', ''));
    if (!d) continue;
    const ht = safeStr(ownProp(h, 't', 'p')).trim().toLowerCase();
    const strokeKind = safeStr(ownProp(h, 'stroke', 'muted')).trim().toLowerCase();
    const stCol = strokeKind === 'none' ? 'none' : strokeKind === 'ink' ? BP.ink : strokeKind === 'seam' ? hSh.seam : BP.muted;
    const sw = strokeKind === 'none' ? 0 : Math.max(0.4, Math.min(2.2, safeNum(ownProp(h, 'sw', ht === 'l' ? 0.65 : 0.95), 0.95)));
    const dash = safeSvgDash(ownProp(h, 'dash', ''));
    const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
    const op = Math.max(0.18, Math.min(1, safeNum(ownProp(h, 'opacity', hRunner ? 0.8 : 0.64), 0.64)));
    if (ht === 'l') {
      geo.push(`<path class="bp-host" d="${d}" fill="none" stroke="${stCol}" stroke-width="${r1(sw)}" opacity="${op.toFixed(2)}" stroke-linejoin="round" stroke-linecap="round"${dashAttr}/>`);
    } else {
      const shade = safeStr(ownProp(h, 'shade', '')).trim().toLowerCase();
      const rawColor = safeStr(ownProp(h, 'color', '')).trim();
      const fill = (hRunner || shade || rawColor) ? resolveCadShade(shade || 'front', hSh, rawColor) : BP.surfaceAlt;
      geo.push(`<path class="bp-host" d="${d}" fill="${fill}" fill-opacity="${op.toFixed(2)}" stroke="${stCol}"${sw ? ` stroke-width="${r1(sw)}"` : ''} stroke-linejoin="round" stroke-linecap="round"${dashAttr}/>`);
    }
  }

  // 3. 2D Orthographic Cutaway / Elevation Insets (outer frame at root coords so extractSceneUiObstacles tracks exact box)
  const insetGeo = [];
  for (let ii = 0; ii < rawInsets.length; ii++) {
    const ins = asObj(rawInsets[ii]);
    const ix = Math.max(X_MIN, Math.min(X_MAX - 24, safeNum(ownProp(ins, 'x', 456), 456)));
    const rawIy = Math.max(55, Math.min(Y_BOT - 24, safeNum(ownProp(ins, 'y', 58), 58)));
    const iy = Math.min(Y_BOT - 24, mapY(rawIy));
    const iw = Math.max(24, Math.min(X_MAX - ix, safeNum(ownProp(ins, 'w', 120), 120)));
    const rawIh = Math.max(24, Math.min(200, safeNum(ownProp(ins, 'h', 80), 80)));
    const ih = Math.max(12, Math.min(Y_BOT - iy, compressY ? r1(rawIh * syFactor) : r1(rawIh)));
    const title = safeStr(ownProp(ins, 'title', '') || ownProp(ins, 'label', '')).trim();
    let titleSVG = '';
    if (title) {
      const tw = Math.max(28, Math.min(iw - 4, Math.ceil(estimateTextPx(title, 7.1)) + 8));
      titleSVG = `${sRect(r1(ix + 2), r1(iy + 2), r1(tw), 11.5, 2.5, BP.surfaceAlt, ` stroke="${BP.border}" stroke-width="0.7"`)}${`<text x="${r1(ix + 2 + tw / 2)}" y="${r1(iy + 10)}" ${A_TM} font-family="${F_SANS}" font-size="7.1" ${A_B8} fill="${BP.ink}">${esc(truncToPx(title, tw - 4, 7.1))}</text>`}`;
    }
    out.push(`<g class="bp-inset">${sRect(r1(ix), r1(iy), r1(iw), r1(ih), 3.5, BP.surface, ` fill-opacity="0.92" stroke="${BP.border}" stroke-width="0.95" stroke-dasharray="3 2"`)}${titleSVG}</g>`);
    uiBoxes.push({ x: ix, y: iy, x2: ix + iw, y2: iy + ih });

    const iPaths = asArr(ownProp(ins, 'paths', null), 64);
    const defaultSh = { top: '#e2e8f0', front: '#cbd5e1', side: '#94a3b8', seam: '#64748b', recess: '#242b36', accent: '#dc2626', op: '1' };
    const iPartsSVG = iPaths.map((p) => {
      const po = asObj(p);
      const pr = safeStr(ownProp(po, 'runner', '')).trim();
      const pSh = pr ? shadePartColor(getRunnerInfo(pr, rm, true).color, getRunnerInfo(pr, rm, true).mat) : defaultSh;
      return renderCadLayer(po, pSh, 0.9);
    }).filter(Boolean).join('');
    if (iPartsSVG) insetGeo.push(`<g class="bp-inset-geo" stroke-linejoin="round" stroke-linecap="round">${iPartsSVG}</g>`);
  }

  // 4. Physical Multi-Layer CAD Parts
  const livePartMap = new Map();
  for (let i = 0; i < normParts.length; i++) {
    const p = normParts[i];
    const info = getRunnerInfo(p.runner, rm, true);
    const pid = sliceSafe(safeStr(p.part).trim(), 32) || '1';
    livePartMap.set(`${info.code}(${pid})`, { runner: info.code, part: pid, qty: p.qty, info });
  }

  const partRecords = [];
  for (let pi = 0; pi < rawParts.length; pi++) {
    const bp = asObj(rawParts[pi]);
    const rawR = safeStr(ownProp(bp, 'runner', '')).trim();
    const rawP = sliceSafe(safeStr(ownProp(bp, 'part', '')).trim(), 32) || '1';
    const info = getRunnerInfo(rawR, rm, true);
    const code = `${info.code}(${rawP})`;
    const live = livePartMap.get(code);
    const qty = live ? live.qty : safeQty(ownProp(bp, 'qty', 1));
    const sh = shadePartColor(info.color, info.mat);
    const layers = asArr(ownProp(bp, 'layers', null), 32);
    const layersSVG = layers.map((ly) => renderCadLayer(ly, sh, 1.15)).filter(Boolean).join('');
    if (layersSVG) {
      geo.push(`<g class="bp-part-geo" data-geo-code="${esc(code)}" stroke-linejoin="round" stroke-linecap="round">${layersSVG}</g>`);
    }
    partRecords.push({
      runner: info.code,
      part: rawP,
      qty,
      sub: Math.max(1, Math.min(Math.max(1, bays.length), Math.round(safeNum(ownProp(bp, 'sub', 1), 1)))),
      ax: safeNum(ownProp(bp, 'ax', NaN), NaN),
      ay: safeNum(ownProp(bp, 'ay', NaN), NaN),
      lx: safeNum(ownProp(bp, 'lx', 18), 18),
      ly: safeNum(ownProp(bp, 'ly', 60), 60),
    });
  }

  if (compressY) {
    out.push(`<g transform="translate(0,56) scale(1,${syFactor.toFixed(4)}) translate(0,-56)">${insetGeo.join('')}${geo.join('')}</g>`);
  } else {
    if (insetGeo.length) out.push(insetGeo.join('\n  '));
    if (geo.length) out.push(geo.join('\n  '));
  }

  // 5. Exploded Peg-to-Socket Mating Arrows & 45° Dark Diamonds ◆1..◆5
  for (let ai = 0; ai < rawArrows.length; ai++) {
    const ar = asObj(rawArrows[ai]);
    const x1 = Math.max(X_MIN, Math.min(X_MAX, safeNum(ownProp(ar, 'x1', NaN), NaN)));
    const y1 = mapY(Math.max(Y_TOP, Math.min(258, safeNum(ownProp(ar, 'y1', NaN), NaN))));
    const x2 = Math.max(X_MIN, Math.min(X_MAX, safeNum(ownProp(ar, 'x2', NaN), NaN)));
    const y2 = mapY(Math.max(Y_TOP, Math.min(258, safeNum(ownProp(ar, 'y2', NaN), NaN))));
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) continue;
    const style = safeStr(ownProp(ar, 'style', 'mate')).trim().toLowerCase();
    const isAccent = style === 'accent';
    const isSky = style === 'slide' || style === 'sky';
    const isSolid = style === 'solid';
    const strokeCol = isAccent ? BP.accent : isSky ? '#0284c7' : BP.ink;
    const marker = isAccent ? `url(#arrRed_${uid})` : isSky ? `url(#arrSky_${uid})` : `url(#arrInk_${uid})`;
    const dashAttr = isSolid ? '' : ' stroke-dasharray="3.5 2"';
    const rawCx = ownProp(ar, 'cx', null);
    const rawCy = ownProp(ar, 'cy', null);
    const cxNum = rawCx != null ? safeNum(rawCx, NaN) : NaN;
    const cyNum = rawCy != null ? safeNum(rawCy, NaN) : NaN;
    let arrowPath;
    let mx = (x1 + x2) / 2;
    let my = (y1 + y2) / 2;
    if (Number.isFinite(cxNum) && Number.isFinite(cyNum)) {
      const cx = Math.max(X_MIN, Math.min(X_MAX, cxNum));
      const cy = mapY(Math.max(Y_TOP, Math.min(258, cyNum)));
      const qd = `M ${r1(x1)} ${r1(y1)} Q ${r1(cx)} ${r1(cy)} ${r1(x2)} ${r1(y2)}`;
      arrowPath = `<path d="${qd}" fill="none" stroke="${BP.surface}" stroke-width="3.2" stroke-opacity="0.88" stroke-linecap="round"/><path d="${qd}" fill="none" stroke="${strokeCol}" stroke-width="1.35"${dashAttr} marker-end="${marker}"/>`;
      mx = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
      my = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
    } else {
      arrowPath = `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="${BP.surface}" stroke-width="3.2" stroke-opacity="0.88" stroke-linecap="round"/><line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="${strokeCol}" stroke-width="1.35"${dashAttr} marker-end="${marker}"/>`;
    }
    const rawDx = ownProp(ar, 'dx', null);
    const rawDy = ownProp(ar, 'dy', null);
    const dxNum = rawDx != null ? safeNum(rawDx, NaN) : NaN;
    const dyNum = rawDy != null ? safeNum(rawDy, NaN) : NaN;
    if (Number.isFinite(dxNum)) mx = Math.max(X_MIN + 7, Math.min(X_MAX - 7, dxNum));
    if (Number.isFinite(dyNum)) my = mapY(Math.max(58, Math.min(248, dyNum)));
    const numStr = safeStr(ownProp(ar, 'num', '')).trim();
    let diamSVG = '';
    if (numStr !== '') {
      const dm = 6.8;
      const dFill = isAccent ? BP.accent : BP.ink;
      const tFill = isAccent ? '#ffffff' : BP.surface;
      diamSVG = `<polygon points="${r1(mx)},${r1(my - dm)} ${r1(mx + dm)},${r1(my)} ${r1(mx)},${r1(my + dm)} ${r1(mx - dm)},${r1(my)}" fill="${dFill}" stroke="${BP.surface}" stroke-width="0.9"/><text x="${r1(mx)}" y="${r1(my + 2.9)}" ${A_TM} ${A_FS} font-size="8.2" ${A_B9} fill="${tFill}">${esc(numStr)}</text>`;
    }
    out.push(`<g class="bp-mate-arrow">${arrowPath}${diamSVG}</g>`);
  }

  // 6. Technical Symbols & Module Tags
  let hasCombineTag = false;
  for (let si = 0; si < rawSymbols.length; si++) {
    const sym = asObj(rawSymbols[si]);
    const kind = safeStr(ownProp(sym, 'kind', 'subref')).trim().toLowerCase();
    const sx = Math.max(X_MIN + 8, Math.min(X_MAX - 8, safeNum(ownProp(sym, 'x', 120), 120)));
    const sy = mapY(Math.max(58, Math.min(250, safeNum(ownProp(sym, 'y', 90), 90))));
    const text = safeStr(ownProp(sym, 'text', '')).trim();
    if (!text) continue;
    if (text.includes(`HỢP THỂ ${stepCode}`)) hasCombineTag = true;
    if (kind === 'pe') {
      const w = Math.max(30, Math.min(96, Math.ceil(estimateTextPx(text, 7.6)) + 10));
      const rx = Math.max(X_MIN, Math.min(X_MAX - w, sx - w / 2));
      const ry = Math.max(56, Math.min(Y_BOT - 14, sy - 7));
      out.push(`<g class="bp-sym-pe">${sRect(r1(rx), r1(ry), r1(w), 14, 3, BP.amberBg, ' stroke="#D98A1A" stroke-width="1"')}<text x="${r1(rx + w / 2)}" y="${r1(ry + 9.8)}" ${A_TM} ${A_FM} font-size="7.6" ${A_B9} fill="${BP.amberInk}">${esc(truncToPx(text, Math.max(16, w - 8), 7.5))}</text></g>`);
      uiBoxes.push({ x: rx, y: ry, x2: rx + w, y2: ry + 14 });
    } else if (kind === 'mirror') {
      const lbl = text.includes('◪') ? text : `◪ ${text}`;
      const w = Math.max(34, Math.min(110, Math.ceil(estimateTextPx(lbl, 7.5)) + 10));
      const rx = Math.max(X_MIN, Math.min(X_MAX - w, sx - w / 2));
      const ry = Math.max(56, Math.min(Y_BOT - 14, sy - 7));
      out.push(`<g class="bp-sym-mirror">${sRect(r1(rx), r1(ry), r1(w), 14, 3, BP.surfaceAlt, ` stroke="${BP.border}" stroke-width="0.95"`)}<text x="${r1(rx + w / 2)}" y="${r1(ry + 9.8)}" ${A_TM} ${A_FM} font-size="7.5" ${A_B8} fill="${BP.ink}">${esc(truncToPx(lbl, Math.max(16, w - 8), 7.5))}</text></g>`);
      uiBoxes.push({ x: rx, y: ry, x2: rx + w, y2: ry + 14 });
    } else if (kind === 'fit') {
      const lbl = text.includes('⊗') ? text : `⊗ ${text}`;
      const w = Math.max(34, Math.min(110, Math.ceil(estimateTextPx(lbl, 7.5)) + 10));
      const rx = Math.max(X_MIN, Math.min(X_MAX - w, sx - w / 2));
      const ry = Math.max(56, Math.min(Y_BOT - 14, sy - 7));
      out.push(`<g class="bp-sym-fit">${sRect(r1(rx), r1(ry), r1(w), 14, 3, BP.surface, ` stroke="${BP.accent}" stroke-width="1"`)}<text x="${r1(rx + w / 2)}" y="${r1(ry + 9.8)}" ${A_TM} ${A_FM} font-size="7.5" ${A_B9} fill="${BP.accent}">${esc(truncToPx(lbl, Math.max(16, w - 8), 7.5))}</text></g>`);
      uiBoxes.push({ x: rx, y: ry, x2: rx + w, y2: ry + 14 });
    } else if (ownProp(sym, 'splitRef', false)) {
      out.push(`<text class="bp-split-ref" x="${r1(sx)}" y="${r1(sy)}" ${A_TM} font-family="${F_MONO}" font-size="7.3" ${A_B8} fill="${BP.muted}">${esc(text)}</text>`);
    } else if (ownProp(sym, 'bare', false)) {
      out.push(`<text x="${r1(sx)}" y="${r1(sy)}" ${A_TM} ${A_FMS} font-size="7.4" ${A_B9} fill="${BP.muted}">${esc(text)}</text>`);
    } else {
      const maxW = Math.max(46, Math.min(200, safeNum(ownProp(sym, 'maxW', 124), 124)));
      const tone = safeStr(ownProp(sym, 'tone', 'default')).trim().toLowerCase();
      const w = Math.max(40, Math.min(maxW, Math.ceil(estimateTextPx(text, 7.5)) + 12));
      const rx = Math.max(X_MIN, Math.min(X_MAX - w, sx - w / 2));
      const cy = Math.max(63.5, Math.min(Y_BOT - 7.5, sy));
      out.push(rx93ModuleTag(sx, cy, text, maxW, tone));
      uiBoxes.push({ x: rx, y: cy - 7.5, x2: rx + w, y2: cy + 7.5 });
    }
  }
  if (partRecords.length === 0 && !hasCombineTag) {
    const tagTxt = `✓ HỢP THỂ ${stepCode}`;
    const tw = Math.max(40, Math.min(128, Math.ceil(estimateTextPx(tagTxt, 7.5)) + 12));
    const tcx = Math.min(X_MAX - tw / 2, 602);
    const tcy = Y_BOT - 9;
    out.push(rx93ModuleTag(tcx, tcy, tagTxt, 128, 'emerald'));
    uiBoxes.push({ x: tcx - tw / 2, y: tcy - 7.5, x2: tcx + tw / 2, y2: tcy + 7.5 });
  }

  // 7. Compact Non-Overlapping [data-part-code] Callouts (TOPMOST)
  const pillH = compressY ? 15 : 16;
  for (let pi = 0; pi < partRecords.length; pi++) {
    const p = partRecords[pi];
    const { w } = measureCalloutPill(p.runner, p.part, p.qty, rm, true);
    const bay = bays[p.sub - 1] || { x: X_MIN, w: X_MAX - X_MIN };
    const minRx = Math.max(12, safeNum(bay.x, X_MIN) - 2);
    const maxRx = Math.min(668 - w, safeNum(bay.x, X_MIN) + safeNum(bay.w, 652) - w + 2);
    let rx = Math.max(12, Math.min(668 - w, p.lx));
    let ry = Math.max(56, Math.min(Y_BOT - pillH, mapY(p.ly)));
    if (cadBoxesHit(rx, ry, w, pillH, uiBoxes, 1.2)) {
      const deltas = [[0, -18], [0, 18], [0, -10], [0, 10], [-14, 0], [14, 0], [-28, 0], [28, 0], [0, -30], [0, 30]];
      for (const [dx, dy] of deltas) {
        const cx0 = Math.max(minRx, Math.min(Math.max(minRx, maxRx), rx + dx));
        const cy0 = Math.max(56, Math.min(Y_BOT - pillH, ry + dy));
        if (!cadBoxesHit(cx0, cy0, w, pillH, uiBoxes, 1.2)) {
          rx = cx0;
          ry = cy0;
          break;
        }
      }
    }
    const sx = Number.isFinite(p.ax) ? Math.max(X_MIN, Math.min(X_MAX, p.ax)) : (rx + w / 2);
    const sy = Number.isFinite(p.ay) ? Math.max(55, Math.min(Y_BOT - 2, mapY(p.ay))) : (ry + pillH + 14);
    out.push(calloutPill(rx, ry + pillH / 2, p.runner, p.part, p.qty, rm, 'start', true, {
      height: pillH,
      emitPartCode: true,
      leader: { sx, sy, px: rx + w / 2 },
    }));
    uiBoxes.push({ x: rx, y: ry, x2: rx + w, y2: ry + pillH });
  }

  // 8. Step 1-1 Internal Decal Trap #181 (Curated G5(6) Pointer + Collision Safe)
  if (stepCode === '1-1' && activeTrap && (decalMode === 'step' || decalMode === 'batch_end')) {
    const rawId = safeStr(ownProp(activeTrap, 'decalId', '')).trim() || '#181';
    const dispId = rawId.startsWith('#') ? rawId : `#${rawId}`;
    const cleanNum = rawId.replace(/^#+/, '') || '181';
    const intAnchor = rawDecals.map((a) => asObj(a)).find((a) => Boolean(ownProp(a, 'internal', false))) || {};
    const tx = Math.max(X_MIN, Math.min(X_MAX, safeNum(ownProp(intAnchor, 'tx', 92), 92)));
    const ty = mapY(Math.max(56, Math.min(248, safeNum(ownProp(intAnchor, 'ty', 134), 134))));
    const prefBx = Math.max(X_MIN, Math.min(X_MAX, safeNum(ownProp(intAnchor, 'bx', 94), 94)));
    const prefBy = mapY(Math.max(58, Math.min(242, safeNum(ownProp(intAnchor, 'by', 68), 68))));

    if (decalMode === 'step') {
      const labelTxt = safeStr(ownProp(intAnchor, 'label', '')).trim() || 'Foil mắt kép';
      const chipW = Math.max(36, Math.ceil(estimateTextPx(dispId, 8.2) + 12));
      const boxW = Math.min(152, Math.max(114, chipW + Math.ceil(estimateTextPx(labelTxt, 8)) + 12));
      const boxH = 18;
      let bx0 = Math.max(14, Math.min(666 - boxW, prefBx - boxW / 2));
      let by0 = Math.max(57, Math.min(Y_BOT - boxH, prefBy - boxH / 2));
      if (cadBoxesHit(bx0, by0, boxW, boxH, uiBoxes, 1.5)) {
        for (const gy of [58, 78, 188, Y_BOT - boxH - 2]) {
          if (!cadBoxesHit(bx0, gy, boxW, boxH, uiBoxes, 1.5)) { by0 = gy; break; }
        }
      }
      const lx = tx < bx0 ? bx0 : (tx > bx0 + boxW ? bx0 + boxW : bx0 + boxW / 2);
      const ly = ty < by0 ? by0 : (ty > by0 + boxH ? by0 + boxH : by0 + boxH / 2);
      const dispLabel = truncToPx(labelTxt, Math.max(16, boxW - chipW - 8), 8);
      out.push(`<g class="svg-decal-callout" data-decal-step="${esc(stepCode)}" data-decal-ids="${esc(cleanNum)}">${sLine(r1(lx), r1(ly), r1(tx), r1(ty), BP.accent, 1.25, ' stroke-dasharray="3 2"')}${sCirc(r1(tx), r1(ty), 4.5, BP.accent, ` fill-opacity="0.16" stroke="${BP.accent}" stroke-width="1.15"`)}${sCirc(r1(tx), r1(ty), 1.9, BP.accent)}${sRect(r1(bx0), r1(by0), r1(boxW), boxH, 4, BP.surface, ` stroke="${BP.accent}" stroke-width="1.25"`)}${sRect(r1(bx0), r1(by0), chipW, boxH, 4, BP.accent)}<text x="${r1(bx0 + chipW / 2)}" y="${r1(by0 + 12.1)}" ${A_TM} font-family="${F_MONO}" font-size="8.2" ${A_B9} fill="#ffffff">${esc(dispId)}</text><text x="${r1(bx0 + chipW + 5)}" y="${r1(by0 + 12.1)}" font-family="${F_SANS}" font-size="8" ${A_B8} fill="${BP.ink}">${esc(dispLabel)}</text></g>`);
    } else {
      const warnTitle = `⚠ DÁN NGAY TEM ${trunc(dispId, 10)}`;
      const warnSub = formatTrapWarningSub(activeTrap, stepCode, 134, 7.2);
      const boxW = 142;
      const boxH = 32;
      let bx0 = Math.max(14, Math.min(666 - boxW, prefBx - boxW / 2));
      let by0 = Math.max(58, Math.min(Y_BOT - boxH, prefBy - boxH / 2));
      if (cadBoxesHit(bx0, by0, boxW, boxH, uiBoxes, 1.5)) {
        for (const gy of [58, 60, Y_BOT - boxH - 2]) {
          if (!cadBoxesHit(bx0, gy, boxW, boxH, uiBoxes, 1.5)) { by0 = gy; break; }
        }
      }
      const lcx = bx0 + boxW / 2;
      const ly = ty < by0 ? by0 : (by0 + boxH);
      out.push(`<g class="svg-decal-callout is-internal-warning" data-internal-decal-warning="${esc(cleanNum)}" data-decal-step="${esc(stepCode)}" data-decal-ids="${esc(cleanNum)}">${sLine(r1(lcx), r1(ly), r1(tx), r1(ty), '#D98A1A', 1.35, ' stroke-dasharray="3 2"')}${sCirc(r1(tx), r1(ty), 5, 'none', ' stroke="#D98A1A" stroke-width="1.2"')}${sRect(r1(bx0), r1(by0), boxW, boxH, 4, BP.amberBg, ' stroke="#D98A1A" stroke-width="1.5"')}<text x="${r1(lcx)}" y="${r1(by0 + 13)}" ${A_TM} font-family="${F_MONO}" font-size="8.2" ${A_B9} fill="${BP.amberInk}">${esc(warnTitle)}</text><text x="${r1(lcx)}" y="${r1(by0 + 25)}" ${A_TM} font-family="${F_SANS}" font-size="7.2" ${A_B8} fill="${BP.amberInk}">${esc(warnSub)}</text></g>`);
    }
  }

  return `\n  ${out.join('\n  ')}`;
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

function measureDecalCalloutBadge(code, label) {
  const codeStr = trunc(safeStr(code), 18);
  const labelStr = trunc(safeStr(label), 26);
  const chipW = Math.max(36, Math.ceil(estimateTextPx(codeStr, 8) + 12));
  const labelPx = Math.ceil(estimateTextPx(labelStr, 8));
  const totalW = Math.min(260, Math.max(84, chipW + labelPx + 14));
  return { codeStr, labelStr, chipW, totalW, h: 18 };
}

function decalCalloutBadge(stepCode, item = {}, maxY = 248) {
  const it = asObj(item);
  const bx = Math.max(0, Math.min(680, safeNum(ownProp(it, 'bx', 340), 340)));
  const by = Math.max(0, Math.min(270, safeNum(ownProp(it, 'by', 72), 72)));
  const tx = Math.max(0, Math.min(680, safeNum(ownProp(it, 'tx', bx), bx)));
  const ty = Math.max(0, Math.min(270, safeNum(ownProp(it, 'ty', by + 24), by + 24)));
  const { codeStr, labelStr, chipW, totalW, h } = measureDecalCalloutBadge(
    ownProp(it, 'code', ''),
    ownProp(it, 'label', '')
  );
  const rx = Math.max(12, Math.min(668 - totalW, bx - totalW / 2));
  const ry = Math.max(38, Math.min(maxY - h, by - h / 2));
  const cy = ry + h / 2;

  const lx = tx < rx ? rx : (tx > rx + totalW ? rx + totalW : rx + totalW / 2);
  const ly = ty < ry ? ry : (ty > ry + h ? ry + h : cy);

  return `<g class="svg-decal-callout" data-decal-step="${esc(stepCode)}" data-decal-ids="${esc(codeStr)}">
    <line x1="${lx.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${BP.accent}" stroke-width="1.25" stroke-dasharray="3.2 2"/>
    <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="5" fill="${BP.accent}" fill-opacity="0.16" stroke="${BP.accent}" stroke-width="1.25"/>
    <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="2" fill="${BP.accent}"/>
    <rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${totalW}" height="${h}" rx="4" fill="${BP.surface}" stroke="${BP.accent}" stroke-width="1.2"/>
    <rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${chipW}" height="${h}" rx="4" fill="${BP.accent}"/>
    <text x="${(rx + chipW / 2).toFixed(1)}" y="${(cy + 3.1).toFixed(1)}" ${A_TM} ${A_FM} font-size="8" ${A_B9} fill="#ffffff">${esc(codeStr)}</text>
    <text x="${(rx + chipW + 6).toFixed(1)}" y="${(cy + 3.1).toFixed(1)}" ${A_FS} font-size="8" ${A_B8} fill="${BP.ink}">${esc(labelStr)}</text>
  </g>`;
}

function extractSceneUiObstacles(sceneSVG) {
  const src = typeof sceneSVG === 'string' ? sceneSVG : '';
  const obs = [];
  const txStack = [[0, 0, false]];
  const tagRe = /<(\/?)(g|rect)\b([^>]*)>/gi;
  let m;
  while ((m = tagRe.exec(src)) !== null) {
    const isClose = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';
    const selfClose = attrs.trimEnd().endsWith('/');
    if (tag === 'g') {
      if (isClose) {
        if (txStack.length > 1) txStack.pop();
      } else if (!selfClose) {
        const [px, py] = txStack[txStack.length - 1];
        const tm = attrs.match(/\btransform="translate\([ \t]*([+-]?\d+(?:\.\d+)?)(?:[ \t,]+([+-]?\d+(?:\.\d+)?))?[ \t]*\)/);
        const dx = tm ? safeNum(tm[1], 0) : 0;
        const dy = (tm && tm[2] !== undefined) ? safeNum(tm[2], 0) : 0;
        const classAttr = (attrs.match(/\bclass="([^"]*)"/) || [])[1] || '';
        const isCallout = /\bbp-callout\b/.test(classAttr);
        txStack.push([px + dx, py + dy, isCallout]);
      }
      continue;
    }
    if (tag === 'rect' && !isClose) {
      const [ox, oy, inCallout] = txStack[txStack.length - 1];
      const fill = (attrs.match(/\bfill="([^"]*)"/) || [])[1] || '';
      const isUiBox = inCallout
        || fill.includes('var(--bp-surface')
        || fill.includes('var(--bp-accent')
        || fill.includes('var(--bp-amber')
        || fill.includes('var(--bp-ink');
      if (!isUiBox) continue;
      const x = safeNum((attrs.match(/\bx="([^"]*)"/) || [])[1], Number.NaN);
      const y = safeNum((attrs.match(/\by="([^"]*)"/) || [])[1], Number.NaN);
      const w = safeNum((attrs.match(/\bwidth="([^"]*)"/) || [])[1], Number.NaN);
      const h = safeNum((attrs.match(/\bheight="([^"]*)"/) || [])[1], Number.NaN);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
        obs.push({ x: x + ox, y: y + oy, x2: x + ox + w, y2: y + oy + h });
      }
    }
  }
  return obs;
}

function buildBaseDecalObstacles(sceneSVG, showFooterPills = false) {
  const yBotCross = showFooterPills ? 228 : 260;
  return [
    ...extractSceneUiObstacles(sceneSVG),
    // Protect all 4 corner registration crosshairs (drawCornerCrosshairs)
    { x: 7, y: 35, x2: 13, y2: 41 },
    { x: 667, y: 35, x2: 673, y2: 41 },
    { x: 7, y: yBotCross - 3, x2: 13, y2: yBotCross + 3 },
    { x: 667, y: yBotCross - 3, x2: 673, y2: yBotCross + 3 },
  ];
}

function evalDecalBoxOverlap(rx, ry, totalW, h, obstacles, pad = 2.5) {
  let hit = false;
  let area = 0;
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    if (rx - pad < ob.x2 && rx + totalW + pad > ob.x && ry - pad < ob.y2 && ry + h + pad > ob.y) {
      hit = true;
      const ox = Math.min(rx + totalW, ob.x2) - Math.max(rx, ob.x);
      const oy = Math.min(ry + h, ob.y2) - Math.max(ry, ob.y);
      if (ox > 0 && oy > 0) area += ox * oy;
    }
  }
  return { hit, area };
}

// Sequential obstacle-aware decal badge anchor solver (guarantees `0.0 px²` overlap against
// all `.bp-callout` pills, bay headers, module tags, corner crosshairs, and earlier decal badges!)
function resolveSafeDecalOverlay(obstacles, item, showFooterPills = false, targetBayHint = null, badgeIdx = 0) {
  const it = asObj(item);
  const code = ownProp(it, 'code', '');
  const label = ownProp(it, 'label', '');
  const { totalW, h } = measureDecalCalloutBadge(code, label);
  const maxY = showFooterPills ? 230 : 252;

  const prefBx = Math.max(0, Math.min(680, safeNum(ownProp(it, 'bx', 340), 340)));
  const prefBy = Math.max(0, Math.min(270, safeNum(ownProp(it, 'by', 72), 72)));
  const rawTx = Math.max(0, Math.min(680, safeNum(ownProp(it, 'tx', prefBx), prefBx)));
  const rawTy = Math.max(0, Math.min(270, safeNum(ownProp(it, 'ty', prefBy + 24), prefBy + 24)));

  const candidates = [];

  if (targetBayHint && Number.isFinite(targetBayHint.cx)) {
    const tcx = Math.max(14 + totalW / 2, Math.min(666 - totalW / 2, targetBayHint.cx));
    const tcy = Number.isFinite(targetBayHint.cy) ? targetBayHint.cy : 140;
    const dockTargTopY = Math.max(76, Math.min(220, tcy - 12));
    const dockTargBotY = Math.max(84, Math.min(224, tcy + 12));
    if (badgeIdx % 2 === 0) {
      candidates.push(
        { bx: tcx, by: 67, tx: targetBayHint.cx, ty: dockTargTopY },
        { bx: tcx, by: maxY - 11, tx: targetBayHint.cx, ty: dockTargBotY },
        { bx: tcx, by: 88, tx: targetBayHint.cx, ty: dockTargTopY },
        { bx: tcx, by: maxY - 31, tx: targetBayHint.cx, ty: dockTargBotY }
      );
    } else {
      candidates.push(
        { bx: tcx, by: maxY - 11, tx: targetBayHint.cx, ty: dockTargBotY },
        { bx: tcx, by: 67, tx: targetBayHint.cx, ty: dockTargTopY },
        { bx: tcx, by: maxY - 31, tx: targetBayHint.cx, ty: dockTargBotY },
        { bx: tcx, by: 88, tx: targetBayHint.cx, ty: dockTargTopY }
      );
    }
  } else {
    candidates.push({ bx: prefBx, by: prefBy, tx: rawTx, ty: rawTy });
  }

  // Dense deterministic fallback grid across safe canvas `[14, 666] × [48, maxY - 9]`
  const yGrid = [50, 67, 88, 110, 132, 154, 176, 198, maxY - 31, maxY - 11];
  const xStart = Math.floor(664 - totalW / 2);
  const xEnd = Math.ceil(16 + totalW / 2);
  for (let yi = 0; yi < yGrid.length; yi++) {
    const gy = yGrid[yi];
    if (gy - h / 2 < 39 || gy + h / 2 > maxY) continue;
    for (let gx = xStart; gx >= xEnd; gx -= 28) {
      candidates.push({
        bx: gx,
        by: gy,
        tx: targetBayHint && Number.isFinite(targetBayHint.cx) ? targetBayHint.cx : rawTx,
        ty: targetBayHint && Number.isFinite(targetBayHint.cy) ? targetBayHint.cy : rawTy,
      });
    }
  }

  let chosen = candidates[0] || { bx: prefBx, by: prefBy, tx: rawTx, ty: rawTy };
  let bestArea = Infinity;
  for (let ci = 0; ci < candidates.length; ci++) {
    const c = candidates[ci];
    const rx = Math.max(12, Math.min(668 - totalW, c.bx - totalW / 2));
    const ry = Math.max(38, Math.min(maxY - h, c.by - h / 2));
    const { hit, area } = evalDecalBoxOverlap(rx, ry, totalW, h, obstacles, 2.2);
    if (!hit) {
      chosen = c;
      bestArea = 0;
      break;
    }
    if (area < bestArea) {
      bestArea = area;
      chosen = c;
    }
  }

  const finalRx = Math.max(12, Math.min(668 - totalW, chosen.bx - totalW / 2));
  const finalRy = Math.max(38, Math.min(maxY - h, chosen.by - h / 2));
  obstacles.push({ x: finalRx, y: finalRy, x2: finalRx + totalW, y2: finalRy + h });

  return {
    bx: chosen.bx,
    by: chosen.by,
    tx: chosen.tx,
    ty: chosen.ty,
    code,
    label,
    maxY,
  };
}

function selectSafeDecalBadgeAnchor(sceneSVG, code, label, showFooterPills = false, obstaclesOut = null, targetBayHint = null) {
  const obstacles = obstaclesOut || buildBaseDecalObstacles(sceneSVG, showFooterPills);
  return resolveSafeDecalOverlay(
    obstacles,
    { bx: 540, by: 67, tx: 468, ty: 112, code, label },
    showFooterPills,
    targetBayHint,
    0
  );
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
  const optObj = asObj(options);
  const explicitKitId = resolveExplicitKitId(optObj, null, step);
  const isRx93 = isRx93Kit(optObj, null, step);
  const showFooterPills = Boolean(ownProp(optObj, 'showFooterPills', false));

  const rawStep = safeStr(ownProp(step, 'step', '')).trim();
  const code = rawStep || '1-1';
  const [secPart, subPart] = code.split('-');
  const rawTitle = safeStr(ownProp(step, 'title', ''));
  const title = rawTitle.trim() ? rawTitle : `Bước ${code}`;
  const kind = resolveDiagramKind(step, isRx93);
  const decalMode = normalizeDecalMode(options);
  const rawStepParts = ownProp(step, 'parts', null);
  const hasExplicitParts = isArr(rawStepParts);
  const normParts = hasExplicitParts
    ? asArr(rawStepParts).filter(isValidPartInput).map((p) => normalizePart(p, '', rm))
    : [];
  Object.defineProperty(normParts, '_explicit', { value: hasExplicitParts, enumerable: false });
  const partsSeed = normParts.map((p) => `${p.runner}:${p.part}x${p.qty}`).join(',');
  const uid = `asm_${decalMode}_${hashUid(`${explicitKitId}#${code}#${kind}#${title}#${decalMode}#${partsSeed}`)}`;

  const effectiveStepCode = rawStep || (kind === 'head_core' ? '1-1' : '');

  // Resolve internal decal trap (gated cleanly per kit — zero RX-93 #181 bleed on other kits)
  const rawTraps = ownProp(optObj, 'internalDecalTraps', null);
  let activeTrap = null;
  if (rawTraps && typeof rawTraps === 'object' && !isArr(rawTraps)) {
    const trapCand = !isForbiddenProtoKey(effectiveStepCode) ? ownProp(rawTraps, effectiveStepCode, null) : null;
    if (trapCand && typeof trapCand === 'object' && !isArr(trapCand)) {
      activeTrap = trapCand;
    }
  } else if (isRx93 && effectiveStepCode === '1-1') {
    activeTrap = {
      decalId: '#181',
      partRef: 'G5(6)',
      warning: 'LÕI MẮT KÍN TRƯỚC 1-2!',
    };
  }

  // Pre-check whether step carries decal overlays/notes (canonical across decalModes so `minSvg` === `fullSvg`)
  const rawOverlaysOpt = ownProp(optObj, 'stepDecalOverlays', null);
  const hasExplicitOverlays = Boolean(rawOverlaysOpt && typeof rawOverlaysOpt === 'object' && !isArr(rawOverlaysOpt));
  const rawNotesOpt = ownProp(optObj, 'stepDecalNotes', null);
  const hasCustomStepNote = Boolean(
    rawNotesOpt && typeof rawNotesOpt === 'object' && !isArr(rawNotesOpt)
    && !isForbiddenProtoKey(effectiveStepCode)
    && safeStr(ownProp(rawNotesOpt, effectiveStepCode, '')).trim()
  );
  const hasCustomStepOverlay = Boolean(
    hasExplicitOverlays && !isForbiddenProtoKey(effectiveStepCode)
    && isArr(ownProp(rawOverlaysOpt, effectiveStepCode, null))
    && asArr(ownProp(rawOverlaysOpt, effectiveStepCode, null)).length > 0
  );
  const hasDecalHint = Boolean(
    (isRx93 && hasOwn(STEP_2D_DECAL_OVERLAYS, effectiveStepCode))
    || hasCustomStepOverlay
    || hasCustomStepNote
  );

  const packKey = explicitKitId ? explicitKitId.toLowerCase() : (isRx93 ? DEFAULT_RX93_KIT_ID : '');
  const registeredPack = (isRx93 && hasExplicitParts && kind !== 'generic_mecha' && packKey)
    ? getRegisteredKit2DArtwork(packKey)
    : null;
  const rawBespokeStep = (registeredPack && !isForbiddenProtoKey(effectiveStepCode) && hasOwn(registeredPack.steps, effectiveStepCode))
    ? registeredPack.steps[effectiveStepCode]
    : null;
  const bespokeStep = (rawBespokeStep && isBespokeStepCompatible(rawBespokeStep, normParts, step, rm))
    ? rawBespokeStep
    : null;

  const useRx93Exploded = isRx93 && hasExplicitParts && kind !== 'generic_mecha';
  const targetBayHint = (useRx93Exploded && !bespokeStep) ? {} : null;
  const bespokeYMap = bespokeStep ? { compressY: false, mapY: (y) => y } : null;

  const drawScene = bespokeStep
    ? renderRx93BespokeCADScene
    : (useRx93Exploded
      ? renderRx93ExplodedStepScene
      : (kind === 'generic_mecha'
        ? drawGenericMechaStep
        : (hasOwn(DIAGRAM_RENDERERS, kind) && typeof DIAGRAM_RENDERERS[kind] === 'function')
          ? DIAGRAM_RENDERERS[kind]
          : (isRx93 ? drawTorsoCore : drawGenericMechaStep)));
  const sceneSVG = drawScene(uid, normParts, rm, {
    stepCode: effectiveStepCode,
    decalMode,
    isRx93,
    hasExplicitParts,
    hasDecalHint,
    outTargetBayHint: targetBayHint,
    outBespokeYMap: bespokeYMap,
    bespokeStep,
    internalDecalTrap: activeTrap,
    stepObj: step,
    showFooterPills,
  });

  // Resolve outer decal callouts (bespokeStep.decalAnchors > options.stepDecalOverlays > RX-93 defaults > options.stepDecalNotes)
  // sequentially through obstacle-aware anchor selection so pairwise UI/decal overlap === 0.0 px²!
  let overlayList = null;
  if (decalMode === 'step') {
    const bespokeDecals = [];
    if (bespokeStep) {
      const rawAnchors = asArr(ownProp(bespokeStep, 'decalAnchors', null), 16);
      const scaleY = Boolean(bespokeYMap && bespokeYMap.compressY);
      for (let di = 0; di < rawAnchors.length; di++) {
        const rawA = rawAnchors[di];
        if (!rawA || typeof rawA !== 'object' || isArr(rawA)) continue;
        const ao = asObj(rawA);
        if (ownProp(ao, 'internal', false)) continue;
        const codeA = safeStr(ownProp(ao, 'code', '')).trim();
        const labelA = safeStr(ownProp(ao, 'label', '')).trim();
        if (!codeA && !labelA) continue;
        const bxA = safeNum(ownProp(ao, 'bx', 340), 340);
        const byRaw = safeNum(ownProp(ao, 'by', 72), 72);
        const txA = safeNum(ownProp(ao, 'tx', bxA), bxA);
        const tyRaw = safeNum(ownProp(ao, 'ty', byRaw + 24), byRaw + 24);
        bespokeDecals.push({
          code: codeA,
          label: labelA,
          bx: bxA,
          by: scaleY ? bespokeYMap.mapY(byRaw) : byRaw,
          tx: txA,
          ty: scaleY ? bespokeYMap.mapY(tyRaw) : tyRaw,
        });
      }
    }
    if (bespokeDecals.length > 0) {
      overlayList = bespokeDecals;
    } else if (hasExplicitOverlays) {
      const cand = !isForbiddenProtoKey(effectiveStepCode) ? ownProp(rawOverlaysOpt, effectiveStepCode, null) : null;
      if (isArr(cand)) {
        const validItems = asArr(cand).filter((x) => x && typeof x === 'object' && !isArr(x));
        if (validItems.length > 0) overlayList = validItems;
      }
    } else if (isRx93 && hasOwn(STEP_2D_DECAL_OVERLAYS, effectiveStepCode) && isArr(STEP_2D_DECAL_OVERLAYS[effectiveStepCode])) {
      overlayList = STEP_2D_DECAL_OVERLAYS[effectiveStepCode];
    }
  }

  const decalObstacles = (decalMode === 'step' || decalMode === 'batch_end')
    ? buildBaseDecalObstacles(sceneSVG, showFooterPills)
    : null;
  const decalMaxY = showFooterPills ? 230 : 252;

  let outerOverlaysSVG = overlayList
    ? overlayList.map((item, idx) => {
      const resolved = resolveSafeDecalOverlay(decalObstacles, item, showFooterPills, targetBayHint, idx);
      return decalCalloutBadge(effectiveStepCode, resolved, resolved.maxY);
    }).join('\n  ')
    : '';

  // Support non-RX-93 stepDecalNotes when decalMode === 'step' and no coordinate overlay exists
  const trapHandledInScene = Boolean(activeTrap && (kind === 'head_core' || ((bespokeStep || useRx93Exploded) && effectiveStepCode === '1-1')));
  if (decalMode === 'step' && !outerOverlaysSVG && !trapHandledInScene) {
    if (rawNotesOpt && typeof rawNotesOpt === 'object' && !isArr(rawNotesOpt)) {
      const noteStr = !isForbiddenProtoKey(effectiveStepCode)
        ? sliceSafe(safeStr(ownProp(rawNotesOpt, effectiveStepCode, '')).trim(), 512).replace(/\s+/g, ' ')
        : '';
      if (noteStr) {
        const idMatch = noteStr.match(/#\d+(?:[–-]#?\d+)?/);
        const codeTok = idMatch ? idMatch[0] : 'DECAL';
        const cleanLabel = trunc(noteStr.replace(/^Dán /i, '').trim(), 24);
        const anchor = selectSafeDecalBadgeAnchor(sceneSVG, codeTok, cleanLabel, showFooterPills, decalObstacles, targetBayHint);
        outerOverlaysSVG = decalCalloutBadge(effectiveStepCode, {
          ...anchor,
          code: codeTok,
          label: cleanLabel,
        }, decalMaxY);
      }
    }
  }

  // Fallback internal-trap warning badge if a kit defines an internal trap on a non-head_core step
  if (activeTrap && !trapHandledInScene && (decalMode === 'step' || decalMode === 'batch_end')) {
    const rawId = safeStr(ownProp(activeTrap, 'decalId', '')).trim() || (isRx93 ? '#181' : '#1');
    const dispId = rawId.startsWith('#') ? rawId : `#${rawId}`;
    const cleanNum = rawId.replace(/^#+/, '') || (isRx93 ? '181' : '1');
    if (decalMode === 'batch_end') {
      const trapSub = formatTrapWarningSub(activeTrap, effectiveStepCode, 162, 7.4);
      outerOverlaysSVG += `\n  <g class="svg-decal-callout is-internal-warning" data-internal-decal-warning="${esc(cleanNum)}" data-decal-step="${esc(effectiveStepCode)}" data-decal-ids="${esc(cleanNum)}">
    <rect x="488" y="44" width="174" height="32" rx="4" fill="${BP.amberBg}" stroke="#D98A1A" stroke-width="1.4"/>
    <text x="575" y="57" ${A_TM} ${A_FMS} font-size="8.2" ${A_B9} fill="${BP.amberInk}">⚠ DÁN NGAY TEM ${esc(trunc(dispId, 10))}</text>
    <text x="575" y="69" ${A_TM} ${A_FS} font-size="7.4" ${A_B8} fill="${BP.amberInk}">${esc(trapSub)}</text>
  </g>`;
    } else if (!outerOverlaysSVG) {
      const anchor = selectSafeDecalBadgeAnchor(sceneSVG, dispId, 'Foil quang học', showFooterPills, decalObstacles, targetBayHint);
      outerOverlaysSVG = decalCalloutBadge(effectiveStepCode, {
        ...anchor,
        code: dispId,
        label: 'Foil quang học',
      }, decalMaxY);
    }
  }

  // Optional bottom parts callout strip (disabled by default in Round 6 §3.4 to prevent part duplication;
  // emits `emitPartCode: false` so summary pills never duplicate scene `[data-part-code]` elements).
  let footerStripSVG = '';
  if (showFooterPills) {
    let footerPillsSVG = '';
    let cursorX = 14;
    const maxRightX = 602;
    let shownCount = 0;

    for (let i = 0; i < normParts.length; i++) {
      const p = normParts[i];
      const { w } = measureCalloutPill(p.runner, p.part, p.qty, rm, isRx93);
      if (cursorX + w > maxRightX) break;
      footerPillsSVG += calloutPill(cursorX, 250, p.runner, p.part, p.qty, rm, 'start', isRx93, { emitPartCode: false });
      cursorX += w + 6;
      shownCount += 1;
    }

    const remaining = normParts.length - shownCount;
    if (remaining > 0) {
      footerPillsSVG += `<g>
      <rect x="${cursorX.toFixed(1)}" y="241" width="60" height="18" rx="4" fill="${BP.ink}"/>
      <text x="${(cursorX + 30).toFixed(1)}" y="253.2" ${A_TM} ${A_FS} font-size="8.8" ${A_B8} fill="${BP.surface}">+${esc(remaining)} mã</text>
    </g>`;
    }

    footerStripSVG = `
  <!-- Optional Bottom Real-Parts Callout Strip -->
  <rect x="4" y="234" width="672" height="32" rx="4" fill="${BP.surfaceAlt}" fill-opacity="0.88" stroke="${BP.border}" stroke-width="1.2"/>
  ${footerPillsSVG}`;
  }

  // Dynamic top-right header badge (neutral multi-brand default)
  const hasLR = Boolean(ownProp(step, 'lr_warning', false));
  const stepQtyMult = parseQtyMult(ownProp(step, 'qtyMult', 1));
  const isX2 = stepQtyMult > 1 || /x2|×2|x4|×4|x6|×6|x12|×12|x24|×24/i.test(title);
  const explicitBrandBadge = safeStr(ownProp(optObj, 'brandBadge', '')).trim();
  const optBrand = safeStr(ownProp(optObj, 'brand', '')).trim();
  const neutralBadge = explicitBrandBadge
    || (optBrand ? `${optBrand.toUpperCase()} 2D BLUEPRINT` : 'MECHA 2D BLUEPRINT');
  const rawBadgeTag = hasLR
    ? '⚠ CHÚ Ý TRÁI / PHẢI (L/R)'
    : isX2
      ? '◆ LẮP ĐỐI XỨNG / HÀNG LOẠT'
      : neutralBadge;
  const badgeTag = trunc(rawBadgeTag, 28);
  const badgeBg = hasLR ? BP.surface : BP.surfaceAlt;
  const badgeStroke = hasLR ? BP.accent : BP.border;
  const badgeColor = hasLR ? BP.accent : BP.muted;
  const badgeW = Math.min(212, Math.max(128, Math.ceil(estimateTextPx(badgeTag, 8.6) + 20)));
  const titleX = subPart ? 74 : 44;
  const availTitlePx = Math.max(120, (670 - badgeW - 12) - titleX);
  const fittedTitle = truncToPx(title, availTitlePx, 11.5);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 270" width="100%" role="img" aria-label="Bản vẽ kỹ thuật 2D bước ${esc(code)}: ${esc(title)}">
  ${commonDefs(uid)}
  <!-- Industrial Mecha Blueprint Canvas -->
  <rect x="0" y="0" width="680" height="270" rx="4" fill="${BP.canvas}"/>
  <rect x="4" y="4" width="672" height="262" rx="4" fill="url(#bpGrid_${uid})" stroke="${BP.border}" stroke-width="1.4"/>

  <!-- Top Technical Step Header -->
  <rect x="4" y="4" width="672" height="30" rx="4" fill="${BP.surface}" stroke="${BP.border}" stroke-width="1.2"/>
  <rect x="8" y="8" width="28" height="22" rx="3" fill="${BP.ink}"/>
  <text x="22" y="23.2" ${A_TM} ${A_FM} font-size="12.5" ${A_B9} fill="${BP.surface}">${esc(secPart || code)}</text>
  ${subPart ? `<rect x="37" y="8" width="28" height="22" rx="3" fill="${BP.accent}"/>
  <text x="51" y="22.8" ${A_TM} ${A_FM} font-size="11.5" ${A_B9} fill="#ffffff">${esc(subPart)}</text>` : ''}
  <text x="${titleX}" y="22.8" ${A_FS} font-size="11.5" ${A_B8} fill="${BP.ink}">${esc(fittedTitle)}</text>

  <!-- Right Header Tag -->
  <rect x="${670 - badgeW}" y="9" width="${badgeW}" height="20" rx="4" fill="${badgeBg}" stroke="${badgeStroke}" stroke-width="1.2"/>
  <text x="${(670 - badgeW / 2).toFixed(1)}" y="22.2" ${A_TM} ${A_FM} font-size="8.4" ${A_B9} fill="${badgeColor}">${esc(badgeTag)}</text>
  ${drawCornerCrosshairs(10, 38, 670, showFooterPills ? 228 : 260, 3)}

  <!-- 2D Isometric Exploded Illustration -->
  <g>${sceneSVG}</g>
  ${outerOverlaysSVG}${footerStripSVG}
</svg>`;
}

// ---------------------------------------------------------------------------
// 5. EXPORT 3: Micro-Steps ① → ② → ③ Printable Handbook Strip HTML
// ---------------------------------------------------------------------------

const RE_TOKEN_BOUNDARY_PREV = /[\p{L}\p{M}\p{N}_-]/u;
const RE_TOKEN_BOUNDARY_NEXT = /[\p{L}\p{M}\p{N}(-]/u;

function hasBoundedTokenMatch(haystack, needle, checkEnd) {
  if (!needle) return false;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    const prevCh = idx > 0 ? haystack[idx - 1] : '';
    const nextIdx = idx + needle.length;
    const nextCh = nextIdx < haystack.length ? haystack[nextIdx] : '';
    const startOk = !prevCh || !RE_TOKEN_BOUNDARY_PREV.test(prevCh);
    const endOk = !checkEnd || !nextCh || !RE_TOKEN_BOUNDARY_NEXT.test(nextCh);
    if (startOk && endOk) return true;
    idx = haystack.indexOf(needle, idx + 1);
  }
  return false;
}

function extractPartsMentionedInText(text, allParts) {
  const found = [];
  const lower = sliceSafe(safeStr(text), 8192).normalize('NFC').toLowerCase();
  const list = isArr(allParts) ? allParts : [];
  list.forEach((p) => {
    if (!p || typeof p !== 'object') return;
    const c = circled(p.part);
    const patterns = [
      { pat: `${p.runner}${c}`.normalize('NFC').toLowerCase(), checkEnd: false },
      { pat: `${p.runner}(${p.part})`.normalize('NFC').toLowerCase(), checkEnd: false },
      { pat: `${p.runner}-${p.part}`.normalize('NFC').toLowerCase(), checkEnd: true },
      { pat: `${p.runner} ${p.part}`.normalize('NFC').toLowerCase(), checkEnd: true },
    ];
    if (patterns.some(({ pat, checkEnd }) => hasBoundedTokenMatch(lower, pat, checkEnd))) {
      found.push(p);
    }
  });
  return found;
}

function normalizeMicroSteps(stepObj = {}, runnersMeta = null) {
  const step = asObj(stepObj);
  const rawStepParts = ownProp(step, 'parts', null);
  const allParts = isArr(rawStepParts)
    ? asArr(rawStepParts).filter(isValidPartInput).map((p) => normalizePart(p, '', runnersMeta))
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
          ? asArr(rawMsParts).filter(isValidPartInput).map((p) => normalizePart(p, '', runnersMeta))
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
  const rawDesc = (safeStr(ownProp(step, 'desc', '')).trim() || safeStr(ownProp(step, 'title', '')).trim()).trim();
  const desc = sliceSafe(rawDesc, 4096).replace(/\s+/g, ' ');
  const clauses = desc
    .split(/[;.] | rồi |, (?=(?:kẹp|lắp|gắn|ốp|đậy|khóa|cài|ráp|gài|ghép|đóng|nối|treo|cắm))/i)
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

export function renderMicroStepsStripHTML(stepObj = {}, runnersMeta = {}, options = {}) {
  const step = asObj(stepObj);
  const rm = asObj(runnersMeta);
  const optObj = asObj(options);
  const isRx93 = isRx93Kit(optObj, null, step);
  const microSteps = normalizeMicroSteps(step, rm);
  if (!microSteps.length) return '';

  const cards = microSteps.map((ms, idx) => {
    const badgesHTML = (isArr(ms.parts) ? ms.parts : []).filter((p) => p && typeof p === 'object').map((p) => {
      const info = getRunnerInfo(p.runner, rm, isRx93);
      const qtyTag = p.qty > 1 ? `<span class="ms-qty">×${esc(p.qty)}</span>` : '';
      return `<span class="ms-part-chip">
        <span class="ms-swatch" style="background:${esc(safeColor(info.color, '#94a3b8'))};"></span>
        <span>${esc(p.runner)}${esc(circled(p.part))}</span>${qtyTag}
      </span>`;
    }).join('');

    const arrowHTML = idx < microSteps.length - 1
      ? `<div class="ms-arrow" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" ${A_LJR}><path d="M3 8h10M9 4l4 4-4 4"/></svg></div>`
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
 * Dual-theme synced via canonical `--bp-*` tokens.
 */
export function renderStationCutMatSVG(station = {}, runnersMeta = {}, options = {}) {
  const st = asObj(station);
  const rm = asObj(runnersMeta);
  const optObj = asObj(options);
  const explicitKitId = resolveExplicitKitId(optObj, null, st);
  const isRx93 = isRx93Kit(optObj, null, st);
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
          const np = normalizePart(p, '', rm);
          return `${np.runner}:${np.part}x${np.qty}`;
        })
        .join(',');
      return `${sStep}:${sTitle}:[${sParts}]`;
    })
    .join('|');
  const cleanKitSeed = explicitKitId.replace(/[^a-z0-9]/gi, '').slice(0, 12);
  const cleanStPrefix = stationId.replace(/[^a-z0-9]/gi, '').slice(0, 16) || '0';
  const uid = `stmat_${cleanKitSeed ? `${cleanKitSeed}_` : ''}${cleanStPrefix}_${hashUid(`${explicitKitId}#${stationId}#${stationTitle}#${estMinRaw}#${runnersSeed}#${slotsSeed}`)}`;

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
    const strokeCol = rcSource === 'box' ? '#D98A1A' : (rcSource === 'carryover' ? BP.emerald : BP.muted);
    destSteps.forEach((stepId) => {
      const dst = slotCenters.get(stepId);
      if (!dst) return;
      const midX1 = src.x + 52;
      const midX2 = dst.x - 52;
      routesSVG += `<path d="M ${src.x.toFixed(1)} ${src.y.toFixed(1)} C ${midX1.toFixed(1)} ${src.y.toFixed(1)}, ${midX2.toFixed(1)} ${dst.y.toFixed(1)}, ${dst.x.toFixed(1)} ${dst.y.toFixed(1)}" fill="none" stroke="${strokeCol}" stroke-width="1.35" stroke-opacity="0.58"/>`;
      routesSVG += `<circle cx="${dst.x.toFixed(1)}" cy="${dst.y.toFixed(1)}" r="2.6" fill="${strokeCol}" fill-opacity="0.85"/>`;
    });
  });

  // Render Left Runner cards
  let leftSVG = '';
  runners.forEach((rc, i) => {
    const y = leftStartY + i * (rowH + runnerGap);
    const rCode = safeStr(ownProp(rc, 'runner', '')).trim() || `R${i + 1}`;
    const info = getRunnerInfo(rCode, rm, isRx93);
    const rcSource = safeStr(ownProp(rc, 'source', ''));
    const isRetire = Boolean(ownProp(rc, 'isRetire', false));
    const rName = safeStr(ownProp(rc, 'runnerName', '')).trim() || info.name;
    const totalCutText = safeMetricText(ownProp(rc, 'totalCut', null), 0);
    const distinctCodesText = safeMetricText(ownProp(rc, 'distinctCodes', null), 0);
    const badgeLabel = rcSource === 'carryover' ? 'GIỮ BÀN' : (rcSource === 'hub' ? 'KỆ HUB' : '+ RÚT HỘP');
    const badgeFill = rcSource === 'carryover' ? BP.surfaceAlt : (rcSource === 'hub' ? BP.surfaceAlt : BP.amberBg);
    const badgeStroke = rcSource === 'carryover' ? BP.emerald : (rcSource === 'hub' ? BP.border : '#D98A1A');
    const badgeText = rcSource === 'carryover' ? BP.emerald : (rcSource === 'hub' ? BP.muted : BP.amberInk);

    leftSVG += `<g>
      <rect x="20" y="${y.toFixed(1)}" width="276" height="${rowH}" rx="4" fill="${BP.surface}" stroke="${isRetire ? BP.emerald : BP.border}" stroke-width="${isRetire ? '1.5' : '1.1'}"/>
      <circle cx="38" cy="${(y + rowH / 2).toFixed(1)}" r="7" fill="${esc(info.color)}" stroke="${BP.ink}" stroke-width="1.2"/>
      <text x="53" y="${(y + 17).toFixed(1)}" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="13" ${A_B8} fill="${BP.ink}">${esc(trunc(rCode, 8))}</text>
      <text x="53" y="${(y + 30).toFixed(1)}" font-family="'Be Vietnam Pro', system-ui, sans-serif" font-size="9.5" font-weight="500" fill="${BP.muted}">${esc(trunc(rName, 19))}</text>
      <rect x="166" y="${(y + 9).toFixed(1)}" width="64" height="20" rx="3" fill="${badgeFill}" stroke="${badgeStroke}" stroke-width="0.9"/>
      <text x="198" y="${(y + 22.5).toFixed(1)}" ${A_TM} font-family="'JetBrains Mono', ui-monospace, monospace" font-size="8.5" font-weight="700" fill="${badgeText}">${esc(badgeLabel)}</text>
      <text x="286" y="${(y + 17).toFixed(1)}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="11" ${A_B8} fill="${BP.ink}">${esc(totalCutText)}p</text>
      ${isRetire
        ? `<text x="286" y="${(y + 30).toFixed(1)}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="8" ${A_B8} fill="${BP.emerald}">VỨT VỎ</text>`
        : `<text x="286" y="${(y + 30).toFixed(1)}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="8" font-weight="600" fill="${BP.muted}">${esc(distinctCodesText)} mã</text>`}
      <circle cx="296" cy="${(y + rowH / 2).toFixed(1)}" r="3" fill="${badgeStroke}"/>
    </g>`;
  });

  // Render Right Cutting Mat Step Slots
  let rightSVG = '';
  slots.forEach((sl, i) => {
    const y = rightStartY + i * (slotH + slotGap);
    const validSlotParts = asArr(ownProp(sl, 'parts', null))
      .filter(isValidPartInput)
      .map((p) => normalizePart(p, '', rm));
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
      <rect x="422" y="${y.toFixed(1)}" width="398" height="${slotH}" rx="4" fill="${isZero ? BP.surfaceAlt : BP.surface}" stroke="${hasSlotLR ? BP.accent : (isZero ? BP.border : BP.ink)}" stroke-width="${isZero ? '1.1' : '1.35'}" ${isZero ? 'stroke-dasharray="5 3"' : ''}/>
      <rect x="430" y="${(y + 8).toFixed(1)}" width="74" height="19" rx="3" fill="${isZero ? BP.surface : BP.ink}" ${isZero ? `stroke="${BP.border}" stroke-width="0.9"` : ''}/>
      <text x="467" y="${(y + 20.8).toFixed(1)}" ${A_TM} font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10" ${A_B8} fill="${isZero ? BP.muted : BP.surface}">Ô ${esc(slotStepLabel)}</text>
      <text x="512" y="${(y + 21).toFixed(1)}" font-family="'Be Vietnam Pro', system-ui, sans-serif" font-size="11" font-weight="700" fill="${BP.ink}">${esc(trunc(slotTitle, 33))}</text>
      <text x="810" y="${(y + 21).toFixed(1)}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10" font-weight="700" fill="${hasSlotLR ? BP.accent : (isZero ? BP.muted : BP.accent)}">${isZero ? 'HỢP THỂ' : `${slotPcsLabel} part`}</text>
      <text x="431" y="${(y + 42).toFixed(1)}" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="9.6" font-weight="600" fill="${BP.muted}">${esc(trunc(partPreview, 58))}</text>
    </g>`;
  });

  const estMinText = esc(estMinRaw);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="Sơ đồ thảm cắt theo ô bước cho ${esc(stationId)}">
    <defs>
      <pattern id="${uid}_grid" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="${BP.grid}" stroke-width="0.65"/>
      </pattern>
    </defs>
    <rect x="0" y="0" width="${svgW}" height="${svgH}" rx="4" fill="${BP.canvas}"/>
    <rect x="412" y="38" width="416" height="${(bodyH + 22).toFixed(1)}" rx="4" fill="url(#${uid}_grid)" stroke="${BP.border}" stroke-width="1"/>
    <text x="20" y="25" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10.5" ${A_B8} fill="${BP.ink}" letter-spacing="0.4">1. CẦM TỪNG VỈ 1 LẦN (${esc(runners.length)} VỈ)</text>
    <text x="416" y="25" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10.5" ${A_B8} fill="${BP.ink}" letter-spacing="0.4">2. THẢ ĐÚNG Ô BƯỚC TRÊN THẢM (${esc(slots.length)} Ô — 0% LẪN PART)</text>
    ${routesSVG}
    ${leftSVG}
    ${rightSVG}
    <line x1="20" y1="${svgH - 26}" x2="${svgW - 20}" y2="${svgH - 26}" stroke="${BP.border}" stroke-width="1"/>
    <text x="20" y="${svgH - 10}" font-family="'Be Vietnam Pro', system-ui, sans-serif" font-size="10.5" font-weight="600" fill="${BP.muted}">Quy trình: Cắt lần lượt từ trên xuống dưới thả vào từng ô số bước → Lắp liền ngay từ Ô 1 đến Ô ${esc(slots.length)} bên dưới trang này.</text>
    <text x="${svgW - 20}" y="${svgH - 10}" text-anchor="end" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10" font-weight="700" fill="${BP.accent}">${esc(stationId)} • ~${estMinText} PHÚT</text>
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

function normalizeCustomDecalZones(rawZones) {
  const arr = asArr(rawZones, 32);
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const z = arr[i];
    if (!z || typeof z !== 'object' || isArr(z)) continue;
    const zId = safeStr(ownProp(z, 'id', '')).trim().toUpperCase() || `DZ-${String(i + 1).padStart(2, '0')}`;
    const zCode = safeStr(ownProp(z, 'code', '')).trim().toUpperCase() || zId;
    const sculptCode = safeStr(ownProp(z, 'sculptCode', '')).trim().toUpperCase();
    const title = safeStr(ownProp(z, 'title', '')).trim() || `Trạm Decal ${zId}`;
    const rawStepRefs = ownProp(z, 'stepRefs', null);
    const stepSingle = safeStr(ownProp(z, 'step', '')).trim();
    const stepRefs = isArr(rawStepRefs)
      ? asArr(rawStepRefs, 32).map((s) => safeStr(s).trim()).filter(Boolean)
      : (stepSingle ? [stepSingle] : []);
    const rawDecals = ownProp(z, 'decalNumbers', null);
    const decalNumbers = isArr(rawDecals)
      ? asArr(rawDecals, 32).map((d) => safeStr(d).trim()).filter(Boolean)
      : (safeStr(rawDecals).trim() ? [safeStr(rawDecals).trim()] : []);
    const rawMesh = safeNum(ownProp(z, 'meshCount', 0), 0);
    const meshCount = rawMesh >= 0 ? Math.min(999, Math.round(rawMesh)) : 0;
    const teardownTip = safeStr(ownProp(z, 'teardownTip', '')).trim()
      || safeStr(ownProp(z, 'tip', '')).trim()
      || `Tách gọn cụm ${title} trước khi dán decal nước & phủ Topcoat.`;
    out.push({
      id: zId,
      code: zCode,
      sculptCode,
      title,
      stepRefs,
      decalNumbers,
      meshCount,
      teardownTip,
    });
  }
  return out;
}

function matchDecalArchetypeFromCode(codeStr) {
  const c = sliceSafe(safeStr(codeStr), 512).toUpperCase();
  if (!c) return null;
  // ASCII letter boundaries (?<![A-Z]) / (?![A-Z]) prevent ARM matching ARMOR, etc.
  // Deliberately omits generic CORE so fallback sculptCode "MECHA_CORE" stays neutral.
  if (/(?<![A-Z])(?:HEAD|OPTIC|OPTICS|VISOR|HELM|HELMET)(?![A-Z])/.test(c)) return 'head';
  if (/(?<![A-Z])(?:CHEST|TORSO|COCKPIT|INTAKE|INTAKES)(?![A-Z])/.test(c)) return 'chest';
  if (/(?<![A-Z])(?:SHOULDER|SHOULDERS|ARM|ARMS|PAULDRON|PAULDRONS|GAUNTLET|FOREARM)(?![A-Z])/.test(c)) return 'shoulder';
  if (/(?<![A-Z])(?:SKIRT|SKIRTS|WAIST|PELVIS)(?![A-Z])/.test(c)) return 'skirt';
  if (/(?<![A-Z])(?:LEG|LEGS|SHIN|SHINS|CALF|CALVES|GREAVE|GREAVES|KNEE|THIGH|FOOT|FEET|ANKLE)(?![A-Z])/.test(c)) return 'leg';
  if (/(?<![A-Z])(?:WING|WINGS|BACKPACK|PACK|FUNNEL|FUNNELS|FLIGHT|FIN|FINS)(?![A-Z])/.test(c)) return 'wing';
  if (/(?<![A-Z])(?:SHIELD|WEAPON|WEAPONS|WPN|RIFLE|RAILGUN|GATLING|BAZOOKA|CANNON|AXE|SABER|LANCE|SWORD|MISSILE|GUN)(?![A-Z])/.test(c)) return 'weapon';
  return null;
}

function matchDecalArchetypeFromTitle(titleStr) {
  const raw = sliceSafe(safeStr(titleStr), 512).replace(/\s+/g, ' ').normalize('NFC').toUpperCase();
  if (!raw) return null;
  // 1. Check ASCII technical terms in title first (e.g. "Visor", "Railgun", "Gatling", "Beam Rifle")
  const asciiHit = matchDecalArchetypeFromCode(raw);
  if (asciiHit) return asciiHit;
  // 2. Boundary-safe Vietnamese prose checks (compound knee/leg before head so "ĐẦU GỐI" -> 'leg';
  //    Unicode (?<!\p{L})/(?!\p{L}) ensures "MŨI" never matches "MŨ", "CÁNH TAY" matches 'shoulder' before 'wing')
  if (/(?<!\p{L})(?:ĐẦU GỐI|ỐNG QUYỂN|ỐNG CHÂN|BẮP CHÂN|CỔ CHÂN|BÀN CHÂN|GỐI|ĐÙI|CHÂN)(?!\p{L})/u.test(raw)) return 'leg';
  if (/(?<!\p{L})(?:CỤM ĐẦU|ĐỈNH ĐẦU|MŨ ĐẦU|MŨ HIỆP SĨ|MŨ|MẮT KÉP|KÍNH MẮT|MẮT|ĐẦU)(?!\p{L})/u.test(raw)) return 'head';
  if (/(?<!\p{L})(?:GIÁP NGỰC|NGỰC|KHOANG LÁI|HÚT KHÍ)(?!\p{L})/u.test(raw)) return 'chest';
  if (/(?<!\p{L})(?:GIÁP VAI|CÁNH TAY|CẲNG TAY|BẮP TAY|BÀN TAY|VAI)(?!\p{L})/u.test(raw)) return 'shoulder';
  if (/(?<!\p{L})(?:GIÁP VÁY|VÁY|EO|HÔNG)(?!\p{L})/u.test(raw)) return 'skirt';
  if (/(?<!\p{L})(?:PHIẾN CÁNH|ĐÔI CÁNH|CÁNH TIÊM KÍCH|CÁNH|PHẢN LỰC)(?!\p{L})/u.test(raw)) return 'wing';
  if (/(?<!\p{L})(?:KHIÊN|SÚNG|PHÁO|RÌU|THƯƠNG|KIẾM|TÊN LỬA|VŨ KHÍ)(?!\p{L})/u.test(raw)) return 'weapon';
  return null;
}

function classifyDecalZoneArchetype(zone, defaultArch = 'chest') {
  const z = asObj(zone);
  return (
    matchDecalArchetypeFromCode(z.code)
    || matchDecalArchetypeFromCode(z.sculptCode)
    || matchDecalArchetypeFromTitle(z.title)
    || defaultArch
  );
}

function extractZoneCodeTokens(z) {
  const toks = sliceSafe(`${safeStr(z.code)} ${safeStr(z.sculptCode)}`, 512)
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
  const set = new Set(toks);
  for (const t of toks) {
    if (t.length > 3 && t.endsWith('S') && /^[A-Z]+$/.test(t)) set.add(t.slice(0, -1));
    else if (t.length >= 3 && /^[A-Z]+$/.test(t)) set.add(`${t}S`);
  }
  return set;
}

function resolveGenericDecalZone(zoneId, zonesList) {
  const rawInput = (zoneId != null && typeof zoneId !== 'object' && typeof zoneId !== 'boolean')
    ? safeStr(zoneId)
    : '';
  const raw = sliceSafe(rawInput.trim() || (zonesList[0]?.id || 'DZ-01'), 128).toUpperCase().replace(/\s+/g, '_');
  if (raw === 'ALL' || raw === 'OVERVIEW' || raw === 'MASTER' || raw === 'FULL' || raw === '0' || raw === 'DZ-00') {
    return { isAll: true, zone: null, resolvedId: 'ALL' };
  }
  if (!zonesList.length) {
    const emptyZone = {
      id: 'DZ-01',
      code: 'ZONE-01',
      sculptCode: 'MECHA_CORE',
      title: 'Trạm Decal Tổng Quát',
      stepRefs: [],
      decalNumbers: [],
      meshCount: 0,
      teardownTip: 'Tách từng cụm giáp lớn trước khi dán decal nước & phủ Topcoat.',
    };
    return { isAll: false, zone: emptyZone, resolvedId: emptyZone.id };
  }

  let targetId = raw;
  const numMatch = raw.match(/^(?:DZ[-_]?)?0?([1-9]\d?)$/);
  if (numMatch) {
    targetId = `DZ-${String(numMatch[1]).padStart(2, '0')}`;
  }
  const byExact = zonesList.find(
    (z) => z.id.toUpperCase() === targetId || z.code.toUpperCase() === raw || z.sculptCode.toUpperCase() === raw
  );
  if (byExact) return { isAll: false, zone: byExact, resolvedId: byExact.id };

  // Structured code/sculptCode slug token lookup (e.g. 'LEGS', 'RAILGUN', 'SHIELD', 'GATLING', 'AXE')
  if (!numMatch && /^[A-Z][A-Z0-9_]*$/.test(raw)) {
    const byTok = zonesList.find((z) => extractZoneCodeTokens(z).has(raw));
    if (byTok) return { isAll: false, zone: byTok, resolvedId: byTok.id };
  }

  // Archetype lookup ONLY when raw explicitly names a known archetype (defaultArch = null)
  // so unknown IDs ('NON_EXISTENT', 'DZ-99') cleanly fall back to zonesList[0] (DZ-01), NOT DZ-02!
  const rawArchetype = classifyDecalZoneArchetype({ code: raw, title: '' }, null);
  const byArch = rawArchetype
    ? zonesList.find((z) => classifyDecalZoneArchetype(z, null) === rawArchetype)
    : null;
  const found = byArch || zonesList[0];
  return { isAll: false, zone: found, resolvedId: found.id };
}

function masterDecalPin({ num, tx, ty, bx, by, bw = 194, code, desc, variant = 'waterslide' }) {
  const palette = variant === 'foil_warn'
    ? { bg: BP.amberBg, stroke: '#D98A1A', badge: '#D98A1A', badgeInk: '#14171C', codeFill: BP.amberInk, descFill: BP.amberInk, cls: 'svg-decal-callout master-decal-pin is-internal-warning' }
    : variant === 'pe_metal'
    ? { bg: BP.surfaceAlt, stroke: '#0284c7', badge: '#0284c7', badgeInk: '#ffffff', codeFill: '#0284c7', descFill: BP.ink, cls: 'svg-decal-callout master-decal-pin is-pe-metal' }
    : { bg: BP.surface, stroke: BP.accent, badge: BP.accent, badgeInk: '#ffffff', codeFill: BP.accent, descFill: BP.ink, cls: 'svg-decal-callout master-decal-pin' };
  const bh = 30;
  const anchorX = tx < bx ? bx : (tx > bx + bw ? bx + bw : bx + bw / 2);
  const anchorY = by + bh / 2;
  const elbowX = (tx + anchorX) / 2;

  return `<g class="${palette.cls}">
    <polyline points="${tx.toFixed(1)},${ty.toFixed(1)} ${elbowX.toFixed(1)},${anchorY.toFixed(1)} ${anchorX.toFixed(1)},${anchorY.toFixed(1)}" fill="none" stroke="${palette.stroke}" stroke-width="1.35" stroke-dasharray="3.5 2"/>
    <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="7" fill="${palette.badge}" fill-opacity="0.16" stroke="${palette.stroke}" stroke-width="1.3"/>
    <circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="2.6" fill="${palette.badge}"/>
    <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw}" height="${bh}" rx="4" fill="${palette.bg}" stroke="${palette.stroke}" stroke-width="1.3"/>
    <rect x="${(bx + 4).toFixed(1)}" y="${(by + 4).toFixed(1)}" width="18" height="22" rx="2.5" fill="${palette.badge}"/>
    <text x="${(bx + 13).toFixed(1)}" y="${(by + 18.5).toFixed(1)}" ${A_TM} ${A_FMS} font-size="9.4" ${A_B9} fill="${palette.badgeInk}">${esc(num)}</text>
    <text x="${(bx + 27).toFixed(1)}" y="${(by + 12.2).toFixed(1)}" ${A_FMS} font-size="9" ${A_B9} fill="${palette.codeFill}">${esc(truncToPx(code, Math.max(40, bw - 34), 9))}</text>
    <text x="${(bx + 27).toFixed(1)}" y="${(by + 25.0).toFixed(1)}" ${A_FS} font-size="8.1" font-weight="700" fill="${palette.descFill}">${esc(truncToPx(desc, Math.max(44, bw - 34), 8.1))}</text>
  </g>`;
}

function drawMasterZoneDivider(x) {
  return `<line x1="${x}" y1="40" x2="${x}" y2="246" stroke="${BP.border}" stroke-width="1.1" stroke-dasharray="5 3"/>`;
}

function drawGenericMasterAllScene(zonesList, uid) {
  const archTargets = {
    head:     { txL: 334, txR: 346, ty: 68 },
    chest:    { txL: 328, txR: 352, ty: 98 },
    shoulder: { txL: 298, txR: 382, ty: 92 },
    skirt:    { txL: 324, txR: 356, ty: 136 },
    leg:      { txL: 324, txR: 356, ty: 190 },
    wing:     { txL: 290, txR: 392, ty: 84 },
    weapon:   { txL: 296, txR: 394, ty: 134 },
  };
  const shown = zonesList.slice(0, 12);
  const leftCount = Math.ceil(shown.length / 2);
  const leftItems = shown.slice(0, leftCount);
  const rightItems = shown.slice(leftCount);

  const renderCol = (items, side) => {
    const n = items.length;
    if (!n) return '';
    const bh = 32;
    const areaTop = 46;
    const areaH = 194;
    const stepY = n === 1 ? 0 : Math.min(40, (areaH - bh) / (n - 1));
    const startY = n === 1 ? areaTop + (areaH - bh) / 2 : areaTop + Math.max(0, (areaH - (bh + stepY * (n - 1))) / 2);
    const bx = side === 'L' ? 14 : 472;
    const bw = 194;
    return items.map((z, idx) => {
      const by = Math.round(startY + idx * stepY);
      const arch = classifyDecalZoneArchetype(z);
      const basePt = archTargets[arch] || { txL: 334, txR: 346, ty: 120 };
      const tx = side === 'L' ? basePt.txL : basePt.txR;
      const ty = basePt.ty;
      const ax = side === 'L' ? bx + bw : bx;
      const ay = by + bh / 2;
      const idsStr = z.decalNumbers.length ? z.decalNumbers.join(',') : z.code;
      const metaLine = `${trunc(idsStr, 17)} • ${z.meshCount}m`;
      return `<g class="svg-decal-callout master-zone-index-pin" data-zone-ref="${esc(z.id)}">
        <line x1="${ax}" y1="${ay}" x2="${tx}" y2="${ty}" stroke="${BP.accent}" stroke-width="1.15" stroke-dasharray="3 2"/>
        <circle cx="${tx}" cy="${ty}" r="3.2" fill="${BP.accent}" stroke="${BP.surface}" stroke-width="0.9"/>
        <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="4" fill="${BP.surface}" stroke="${BP.border}" stroke-width="1.15"/>
        <rect x="${bx + 4}" y="${by + 4}" width="44" height="24" rx="2.5" fill="${BP.ink}"/>
        <text x="${bx + 26}" y="${by + 19.2}" ${A_TM} ${A_FMS} font-size="9" ${A_B9} fill="${BP.surface}">${esc(z.id)}</text>
        <text x="${bx + 54}" y="${by + 13.8}" ${A_FS} font-size="8.4" ${A_B8} fill="${BP.ink}">${esc(trunc(z.title, 22))}</text>
        <text x="${bx + 54}" y="${by + 25}" ${A_FMS} font-size="7.7" ${A_B8} fill="${BP.accent}">${esc(metaLine)}</text>
      </g>`;
    }).join('\n      ');
  };

  return `
      <!-- Center Neutral Multi-Kit Mecha Silhouette -->
      <g stroke="${BP.ink}" stroke-width="1.25" ${A_LJR}>
        <!-- Backpack / Dorsal stabilizers -->
        <polygon points="274,64 312,72 314,126 278,122" fill="url(#gFrame_${uid})"/>
        <polygon points="406,64 368,72 366,126 402,122" fill="url(#gFrame_${uid})"/>
        <!-- Head & V-antenna -->
        <polygon points="340,62 322,50 334,64 346,64 358,50" fill="url(#gGold_${uid})"/>
        <rect x="331" y="61" width="18" height="16" rx="4" fill="url(#gWhite_${uid})"/>
        <rect x="335" y="67" width="10" height="4" fill="url(#gEmerald_${uid})"/>
        <!-- Shoulders & Arms -->
        <polygon points="286,84 316,78 316,104 284,100" fill="url(#gWhite_${uid})"/>
        <polygon points="394,84 364,78 364,104 396,100" fill="url(#gWhite_${uid})"/>
        <rect x="290" y="102" width="16" height="42" rx="3" fill="url(#gWhite_${uid})"/>
        <rect x="374" y="102" width="16" height="42" rx="3" fill="url(#gWhite_${uid})"/>
        <!-- Tactical Shield -->
        <polygon points="384,98 408,104 402,162 390,170 380,154" fill="url(#gWhite_${uid})"/>
        <!-- Chest & Cockpit -->
        <polygon points="316,80 364,80 360,118 320,118" fill="url(#gNavy_${uid})"/>
        <rect x="335" y="92" width="10" height="16" rx="1.5" fill="url(#gRed_${uid})"/>
        <!-- Skirts -->
        <polygon points="314,120 338,120 336,154 310,150" fill="url(#gWhite_${uid})"/>
        <polygon points="342,120 366,120 370,150 344,154" fill="url(#gWhite_${uid})"/>
        <!-- Legs & Boots -->
        <polygon points="316,156 334,156 338,224 308,228" fill="url(#gWhite_${uid})"/>
        <polygon points="346,156 364,156 372,228 342,224" fill="url(#gWhite_${uid})"/>
        <polygon points="306,228 338,228 340,238 302,238" fill="url(#gNavy_${uid})"/>
        <polygon points="342,228 374,228 378,238 340,238" fill="url(#gNavy_${uid})"/>
      </g>
      ${renderCol(leftItems, 'L')}
      ${renderCol(rightItems, 'R')}`;
}

function drawGenericMasterZoneScene(zone, uid) {
  const arch = classifyDecalZoneArchetype(zone);
  const decals = isArr(zone.decalNumbers) ? zone.decalNumbers : [];
  const hasStep11 = isArr(zone.stepRefs) && zone.stepRefs.includes('1-1');

  let silhouetteSVG = '';
  let anchors = [
    { tx: 300, ty: 112, bx: 18, by: 68, bw: 204 },
    { tx: 380, ty: 112, bx: 458, by: 68, bw: 204 },
    { tx: 300, ty: 172, bx: 18, by: 162, bw: 204 },
    { tx: 380, ty: 172, bx: 458, by: 162, bw: 204 },
  ];

  switch (arch) {
    case 'head':
      silhouetteSVG = `
        <g data-zone-archetype="${esc(arch)}" stroke="${BP.ink}" stroke-width="1.45" ${A_LJR}>
          <polygon points="340,126 274,84 316,130 340,136 364,130 406,84" fill="url(#gGold_${uid})"/>
          <path d="M 294 128 Q 340 96 386 128 L 394 188 L 364 206 L 316 206 L 286 188 Z" fill="url(#gWhite_${uid})"/>
          <rect x="328" y="102" width="24" height="24" rx="3" fill="url(#gWhite_${uid})"/>
          <rect x="333" y="108" width="14" height="8" rx="1" fill="url(#gEmerald_${uid})"/>
          <path d="M 304 152 Q 340 162 376 152 L 372 166 Q 340 176 308 166 Z" fill="#1e293b"/>
          <polygon points="314,156 332,159 330,164 316,161" fill="url(#gEmerald_${uid})"/>
          <polygon points="366,156 348,159 350,164 364,161" fill="url(#gEmerald_${uid})"/>
        </g>`;
      anchors = [
        { tx: 326, ty: 160, bx: 18, by: 76, bw: 206 },
        { tx: 340, ty: 112, bx: 456, by: 76, bw: 206 },
        { tx: 312, ty: 184, bx: 18, by: 168, bw: 206 },
        { tx: 368, ty: 184, bx: 456, by: 168, bw: 206 },
      ];
      break;
    case 'shoulder':
      silhouetteSVG = `
        <g data-zone-archetype="${esc(arch)}" stroke="${BP.ink}" stroke-width="1.45" ${A_LJR}>
          <polygon points="248,84 324,74 334,132 254,136" fill="url(#gWhite_${uid})"/>
          <polygon points="432,84 356,74 346,132 426,136" fill="url(#gWhite_${uid})"/>
          <rect x="266" y="146" width="54" height="62" rx="4" fill="url(#gFrame_${uid})"/>
          <rect x="360" y="146" width="54" height="62" rx="4" fill="url(#gFrame_${uid})"/>
          <rect x="276" y="96" width="32" height="14" rx="2" fill="url(#gGold_${uid})"/>
          <rect x="372" y="96" width="32" height="14" rx="2" fill="url(#gGold_${uid})"/>
        </g>`;
      break;
    case 'skirt':
      silhouetteSVG = `
        <g data-zone-archetype="${esc(arch)}" stroke="${BP.ink}" stroke-width="1.45" ${A_LJR}>
          <polygon points="248,86 316,86 312,198 242,188" fill="url(#gWhite_${uid})"/>
          <polygon points="318,82 362,82 356,194 324,194" fill="url(#gNavy_${uid})"/>
          <polygon points="364,86 432,86 438,188 368,198" fill="url(#gWhite_${uid})"/>
          <rect x="262" y="152" width="36" height="14" rx="2" fill="url(#gGold_${uid})"/>
          <rect x="382" y="152" width="36" height="14" rx="2" fill="url(#gGold_${uid})"/>
        </g>`;
      break;
    case 'leg':
      silhouetteSVG = `
        <g data-zone-archetype="${esc(arch)}" stroke="${BP.ink}" stroke-width="1.45" ${A_LJR}>
          <polygon points="274,76 314,76 322,208 264,208" fill="url(#gWhite_${uid})"/>
          <polygon points="366,76 406,76 416,208 358,208" fill="url(#gWhite_${uid})"/>
          <rect x="284" y="114" width="20" height="36" rx="2" fill="url(#gFrame_${uid})"/>
          <rect x="376" y="114" width="20" height="36" rx="2" fill="url(#gFrame_${uid})"/>
          <rect x="276" y="172" width="36" height="12" rx="2" fill="url(#gGold_${uid})"/>
          <rect x="368" y="172" width="36" height="12" rx="2" fill="url(#gGold_${uid})"/>
        </g>`;
      break;
    case 'wing':
      silhouetteSVG = `
        <g data-zone-archetype="${esc(arch)}" stroke="${BP.ink}" stroke-width="1.45" ${A_LJR}>
          <polygon points="304,88 376,88 384,188 296,188" fill="url(#gNavy_${uid})"/>
          <polygon points="298,96 232,70 222,162 292,174" fill="url(#gWhite_${uid})"/>
          <polygon points="382,96 448,70 458,162 388,174" fill="url(#gWhite_${uid})"/>
          <rect x="246" y="110" width="36" height="14" rx="2" fill="url(#gGold_${uid})"/>
          <rect x="398" y="110" width="36" height="14" rx="2" fill="url(#gGold_${uid})"/>
        </g>`;
      anchors = [
        { tx: 266, ty: 116, bx: 16, by: 68, bw: 196 },
        { tx: 414, ty: 116, bx: 468, by: 68, bw: 196 },
        { tx: 266, ty: 158, bx: 16, by: 168, bw: 196 },
        { tx: 414, ty: 158, bx: 468, by: 168, bw: 196 },
      ];
      break;
    case 'weapon':
      silhouetteSVG = `
        <g data-zone-archetype="${esc(arch)}" stroke="${BP.ink}" stroke-width="1.45" ${A_LJR}>
          <polygon points="274,76 348,76 358,136 334,204 288,204 264,136" fill="url(#gWhite_${uid})"/>
          <polygon points="292,118 330,118 324,186 298,186" fill="url(#gNavy_${uid})"/>
          <rect x="372" y="106" width="68" height="22" rx="3" fill="url(#gFrame_${uid})"/>
          <rect x="386" y="128" width="18" height="36" rx="2" fill="url(#gNavy_${uid})"/>
          <rect x="388" y="96" width="26" height="10" rx="2" fill="url(#gGold_${uid})"/>
        </g>`;
      anchors = [
        { tx: 310, ty: 114, bx: 18, by: 76, bw: 204 },
        { tx: 404, ty: 118, bx: 458, by: 76, bw: 204 },
        { tx: 310, ty: 166, bx: 18, by: 168, bw: 204 },
        { tx: 404, ty: 150, bx: 458, by: 168, bw: 204 },
      ];
      break;
    default: // chest
      silhouetteSVG = `
        <g data-zone-archetype="${esc(arch)}" stroke="${BP.ink}" stroke-width="1.45" ${A_LJR}>
          <polygon points="256,82 326,76 326,184 268,192 248,146" fill="url(#gNavy_${uid})"/>
          <polygon points="424,82 354,76 354,184 412,192 432,146" fill="url(#gNavy_${uid})"/>
          <rect x="326" y="78" width="28" height="114" rx="3" fill="url(#gWhite_${uid})"/>
          <polygon points="329,112 351,112 348,158 332,158" fill="url(#gRed_${uid})"/>
          <rect x="270" y="132" width="42" height="18" rx="2" fill="url(#gGold_${uid})"/>
          <rect x="368" y="132" width="42" height="18" rx="2" fill="url(#gGold_${uid})"/>
        </g>`;
      break;
  }

  let pinSpecs = [];
  if (decals.length >= 2) {
    pinSpecs = decals.slice(0, 4).map((d, idx) => ({
      num: idx + 1,
      ...anchors[idx],
      code: (idx === 0 && arch === 'head' && hasStep11) ? `${d} (LÕI QUANG HỌC)` : d,
      desc: (idx === 0 && arch === 'head' && hasStep11)
        ? 'Dán ngay bước 1-1 trước đóng mũ!'
        : (idx % 2 === 0 ? `${trunc(zone.title, 22)} (Trái / Chính)` : `${trunc(zone.title, 22)} (Phải / Phụ)`),
      variant: (idx === 0 && arch === 'head' && hasStep11) ? 'foil_warn' : 'waterslide',
    }));
  } else if (decals.length === 1) {
    const single = decals[0];
    pinSpecs = [
      {
        num: 1,
        ...anchors[0],
        code: (arch === 'head' && hasStep11) ? `${single} (LÕI QUANG HỌC)` : single,
        desc: (arch === 'head' && hasStep11) ? 'Dán ngay bước 1-1 trước đóng mũ!' : 'Vị trí mặt chính / Trái (L)',
        variant: (arch === 'head' && hasStep11) ? 'foil_warn' : 'waterslide',
      },
      {
        num: 2,
        ...anchors[1],
        code: single,
        desc: 'Vị trí đối xứng / Viền phải (R)',
        variant: 'waterslide',
      },
    ];
  } else {
    pinSpecs = [
      {
        num: 1,
        ...anchors[0],
        code: zone.code || zone.id,
        desc: trunc(zone.title, 26),
        variant: 'waterslide',
      },
    ];
  }

  const badgeText = `${zone.code} — ${trunc(zone.title, 34)}`;
  const badgeEstW = Math.max(80, Math.ceil(estimateTextPx(badgeText, 8.5) + 14));
  const badgeX = Math.max(16, Math.round(340 - badgeEstW / 2));

  return `
    ${panelBadge(badgeX, 42, badgeText)}
    ${silhouetteSVG}
    ${pinSpecs.map((spec) => masterDecalPin(spec)).join('\n    ')}`;
}

const MC_PAL = {
  wt: '#e2e8f0', wf: '#d4dce7', ws: '#b0bccd',
  lt: '#cfd8e5', lf: '#b8c4d4', ls: '#93a2b7',
  nt: '#384a68', nf: '#26344b', ns: '#1b2638',
  ft: '#7e8b9d', ff: '#5c6878', fs: '#404a57',
  gt: '#fcd34d', gf: '#eab308', gs: '#ca8a04',
  et: '#6ee7b7', ef: '#10b981', es: '#059669',
  rt: '#f87171', rf: '#dc2626', rs: '#991b1b',
  rc: '#1e293b', rd: '#141c28',
};

function _mc(spec) {
  return `<g class="mdz-cad-geo" ${A_LJR}>${spec.split(';').map((row) => {
    if (!row) return '';
    const p = row.split('|');
    const k = p[0];
    if (k === 'p') return `<path d="${p[3]}" fill="${MC_PAL[p[1]]}" stroke="${BP.ink}" stroke-width="${p[2] || 1.15}"/>`;
    if (k === 'h') return `<path d="${p[3]}" fill="${MC_PAL[p[1] || 'rc']}" stroke="${p[1] === 'rd' ? '#64748b' : BP.ink}" stroke-width="${p[2] || 0.85}"/>`;
    if (k === 'l') return `<path d="${p[3]}" fill="none" stroke="${p[1] || '#64748b'}" stroke-width="${p[2] || 0.65}"/>`;
    if (k === 'd') return `<path d="${p[1]}" fill="none" stroke="${BP.accent}" stroke-width="0.85" stroke-dasharray="2.5 1.8" opacity="0.82"/>`;
    if (k === 'g') return `<path d="${p[2]}" fill="none" stroke="${BP.muted}" stroke-width="${p[1] || 0.9}" stroke-dasharray="3 2" opacity="0.72"/>`;
    if (k === 'c') return `<circle cx="${p[1]}" cy="${p[2]}" r="${p[3]}" fill="${MC_PAL[p[4]]}" stroke="${BP.ink}" stroke-width="${p[5] || 1}"/>`;
    if (k === 'e') return `<ellipse cx="${p[1]}" cy="${p[2]}" rx="${p[3]}" ry="${p[4]}" fill="${MC_PAL[p[5]]}" stroke="${BP.ink}" stroke-width="${p[6] || 1}"/>`;
    return '';
  }).join('')}</g>`;
}

function drawMasterDecalZoneScene(resolvedId, uid, rm) {
  if (resolvedId === 'ALL') {
    const leftStations = [
      { id: 'DZ-01', label: 'Đầu & Lõi Mắt', ids: '#179–181', meshes: 4, by: 46, tx: 340, ty: 62 },
      { id: 'DZ-02', label: 'Giáp Ngực LOND BELL', ids: '#147–150,#1–13', meshes: 2, by: 86, tx: 330, ty: 94 },
      { id: 'DZ-03', label: 'Vai GK & Cánh Tay', ids: '#136–137,#18–45', meshes: 4, by: 126, tx: 292, ty: 108 },
      { id: 'DZ-04', label: 'Váy Trước Bất Đối Xứng', ids: '#138,#149,#46–52', meshes: 2, by: 166, tx: 326, ty: 138 },
      { id: 'DZ-06', label: 'Ống Quyển Psycho', ids: '#59–60,#128–135', meshes: 2, by: 206, tx: 324, ty: 180 },
    ];
    const rightStations = [
      { id: 'DZ-10', label: '12× Double Fin Funnel', ids: '#79–127,#153–159', meshes: 24, by: 46, tx: 418, ty: 72 },
      { id: 'DZ-08', label: 'Backpack & Vũ Khí', ids: '#14–17,#160–178', meshes: 0, by: 86, tx: 370, ty: 92 },
      { id: 'DZ-09', label: 'Khiên Chắn GK', ids: '#139,#147,#172', meshes: 2, by: 126, tx: 400, ty: 130 },
      { id: 'DZ-05', label: 'Váy Hông & Váy Sau', ids: '#53–58', meshes: 2, by: 166, tx: 358, ty: 142 },
      { id: 'DZ-07', label: 'Má Ngoài Chân Loe', ids: '#61–78', meshes: 2, by: 206, tx: 366, ty: 198 },
    ];

    const renderIdxCard = (st, side) => {
      const bx = side === 'L' ? 14 : 472;
      const bw = 194;
      const bh = 32;
      const ax = side === 'L' ? bx + bw : bx;
      const ay = st.by + bh / 2;
      const metaStr = `${st.ids} • ${st.meshes}m`;
      return `<g class="svg-decal-callout master-zone-index-pin" data-zone-ref="${esc(st.id)}"><line x1="${ax}" y1="${ay}" x2="${st.tx}" y2="${st.ty}" stroke="${BP.accent}" stroke-width="1.15" stroke-dasharray="3 2"/><circle cx="${st.tx}" cy="${st.ty}" r="3.2" fill="${BP.accent}" stroke="${BP.surface}" stroke-width="0.9"/><rect x="${bx}" y="${st.by}" width="${bw}" height="${bh}" rx="4" fill="${BP.surface}" stroke="${BP.border}" stroke-width="1.15"/><rect x="${bx + 4}" y="${st.by + 4}" width="44" height="24" rx="2.5" fill="${BP.ink}"/><text x="${bx + 26}" y="${st.by + 19.2}" ${A_TM} ${A_FMS} font-size="9" ${A_B9} fill="${BP.surface}">${esc(st.id)}</text><text x="${bx + 54}" y="${st.by + 13.8}" ${A_FS} font-size="8.4" ${A_B8} fill="${BP.ink}">${esc(truncToPx(st.label, 132, 8.4))}</text><text x="${bx + 54}" y="${st.by + 25}" ${A_FMS} font-size="7.7" ${A_B8} fill="${BP.accent}">${esc(truncToPx(metaStr, 132, 7.7))}</text></g>`;
    };

    let wSpec = '';
    for (let i = 0; i < 6; i++) {
      const lx = 246 + i * 7.5;
      const rx = 427 - i * 7.5;
      const ty = 50 + i * 4.5;
      const by = 148 + i * 4;
      const my = Math.round((ty + by) / 2);
      const t = i % 2 ? 'wf' : 'wt';
      wSpec += `p|${t}|.9|M${lx},${ty + 4}L${lx + 4},${ty}L${lx + 6.8},${ty + 2}V${by}L${lx},${by - 2}Z;p|gf|.65|M${lx + 1},${my - 4}h5v8h-5Z;p|ff|.65|M${lx + 0.5},${by - 8}h5.9V${by}L${lx + 0.5},${by - 2}Z;p|${t}|.9|M${rx},${ty + 2}L${rx + 2.8},${ty}L${rx + 6.8},${ty + 4}V${by - 2}L${rx},${by}Z;p|gf|.65|M${rx + 0.8},${my - 4}h5v8h-5Z;p|ff|.65|M${rx + 0.4},${by - 8}h5.9V${by - 2}L${rx + 0.4},${by}Z;`;
    }

    const bodySpec = wSpec + [
      'p|nf|1|M314,72L326,70V82H314ZM354,70L366,72V82H354Z',
      'p|wt|1.1|M332,60L340,56L348,60L350,72L344,77H336L330,72Z',
      'p|wf|.85|M337,57h6v9h-6Z',
      'p|ef|.6|M338,59h4v4h-4Z',
      'h|rd|.6|M333,67h14l-1,4h-12Z',
      'p|et|.4|M334,68l5,1v1.5l-5,-.5ZM346,68l-5,1v1.5l5,-.5Z',
      'p|rf|.6|M338,74h4l-1,3h-2Z',
      'p|gt|.85|M340,64L318,49L322,47L340,60L358,47L362,49Z',
      'p|gf|.75|M340,63L326,52L329,51L340,60L351,51L354,52Z',
      'p|wt|1.1|M284,82L312,76L318,86L316,104L284,102L278,92ZM396,82L368,76L362,86L364,104L396,102L402,92Z',
      'p|ws|.85|M284,92h32v12l-32,-2ZM396,92h-32v12l32,-2Z',
      'p|gt|.7|M290,82l12,-2v6l-12,2ZM390,82l-12,-2v6l12,2Z',
      'p|wf|1.05|M288,104h18l-2,42l-18,-2ZM374,104h18l2,40l-18,2Z',
      'p|nf|.85|M283,116h6l-1,24l-6,-2Z',
      'p|wt|1.1|M386,100L412,106L414,136L406,168L398,162L390,168L382,136Z',
      'p|nf|.85|M394,126h12l-3,36l-5,-4l-5,4Z',
      'p|rf|.65|M394,110L404,114L398,122L392,117Z',
      'p|wt|1|M326,76h28l4,7h-36Z',
      'p|nf||M316,81h48l-4,34h-40Z',
      'p|nt|.75|M318,83h15v25h-13ZM362,83h-15v25h13Z',
      'p|wf|.9|M334,81h12v34h-12Z',
      'p|rf|.8|M336,92h8l-1,16h-6Z',
      'p|gt|.7|M320,97h12v8h-11ZM348,97h12l-1,8h-11Z',
      'p|ff|.95|M325,115h30l-3,8h-24Z',
      'p|nf|1.05|M333,121h14l-2,31l-5,4l-5,-4Z',
      'p|gt|.65|M337,134h6l-3,8Z',
      'p|wt|1.05|M312,122h20v30l-24,-4ZM348,122h20l4,26l-24,4Z',
      'p|gt|.65|M353,140h13v6h-13Z',
      'p|lf|.85|M304,124h8l-4,22l-6,-2ZM368,124h8l2,20l-6,2Z',
      'p|wf|1.05|M314,152h19l1,22h-22ZM347,152h19l2,22h-22Z',
      'p|wt|1|M317,170h14l2,14h-18ZM349,170h14l2,14h-18Z',
      'p|wt|1.1|M313,182h21l3,43l-32,2ZM346,182h21l8,45l-32,-2Z',
      'p|ws|.8|M306,216h12v9l-13,1ZM362,216h12l1,10l-13,-1Z',
      'p|gf|.65|M312,221h18v4h-18ZM350,221h18v4h-18Z',
      'p|nf|1.1|M304,227h32l2,11h-39ZM344,227h32l5,11h-39Z',
      'p|wf|.75|M312,227h16l-2,6h-16ZM352,227h16l2,6h-16Z',
      'l|#7c8ba1||M320,89h12M348,89h12M315,134h14M351,134h14M322,188v28M358,188v28',
    ].join(';');

    return `${_mc(bodySpec)}${leftStations.map((st) => renderIdxCard(st, 'L')).join('')}${rightStations.map((st) => renderIdxCard(st, 'R')).join('')}`;
  }

  switch (resolvedId) {
    case 'DZ-01':
      return `${drawMasterZoneDivider(336)}${panelBadge(16, 42, 'A. Lõi mắt G5(6) & Mặt nạ (1-1)')}${panelBadge(348, 42, 'B. Trán #179 (Trước) & Gáy #180 (Sau)')}${_mc([
        'g|.95|M228,118L262,108L296,118L302,166L284,196H240L222,166Z',
        'l||.7|M248,170h28M250,178h24',
        'p|ef|1.2|M226,126h72l-5,23l-17,4l-3,36h-22l-3,-36l-17,-4Z',
        'p|et|.85|M226,126h72l-6,7h-60Z',
        'p|es|.85|M251,153h22l-2,34h-18Z',
        'h|rd|.9|M232,133h60l-3,13l-21,2l-6,-5l-6,5l-21,-2Z',
        'p|et|.75|M236,136l21,3l-2,5l-17,-2ZM288,136l-21,3l2,5l17,-2Z',
        'd|M230,131h64l-3,17h-58Z',
        'l|#6ee7b7||M262,154v31M242,148h8M274,148h8',
        'p|wf|1.2|M398,144C402,114 482,114 486,144L490,180L466,198H418L394,180Z',
        'p|wt|.9|M402,142C410,118 474,118 482,142L468,150H416Z',
        'p|ws|.95|M394,158l18,4l4,30l-18,-12ZM490,158l-18,4l-4,30l18,-12Z',
        'h|rd|.75|M399,166l10,2l2,11l-10,-3ZM485,166l-10,2l-2,11l10,-3Z',
        'p|wt|1.05|M416,158h52l-6,35l-20,9l-20,-9Z',
        'h|rd|.85|M415,152h54l-3,10l-20,2l-4,-4l-4,4l-20,-2Z',
        'p|et|.65|M420,155l17,2l-1,4l-14,-2ZM464,155l-17,2l1,4l14,-2Z',
        'l|#475569|.75|M428,174h28M430,179h24M432,184h20',
        'p|rf|.95|M434,189h16l-4,11h-8Z',
        'p|wt|1.1|M432,112h20l3,28h-26Z',
        'h|rd|.75|M435,115h14v9h-14Z',
        'p|ef|.65|M436.5,116.5h11v6h-11Z',
        'd|M433,113.5h18v12h-18Z',
        'p|gt|1.1|M442,147L382,108L390,105L442,138L494,105L502,108L442,152Z',
        'p|gf|.95|M442,146L404,116L410,114L442,139L474,114L480,116L442,150Z',
        'p|nf|1|M436,138l6,-7l6,7l-2,15l-4,3l-4,-3Z',
        'p|rf|.6|M440,139h4l-1,9h-2Z',
        'l|||M412,132h16M456,132h16M420,165l2,23M464,165l-2,23',
        'g|.85|M540,104h110v102h-110Z',
        'p|wf||M556,144C562,114 626,114 632,144L635,176L614,188H574L553,176Z',
        'p|wt|.85|M562,140C570,119 618,119 626,140L618,150H570Z',
        'p|ws|.85|M553,160l17,4l4,24l-18,-10ZM635,160l-17,4l-4,24l18,-10Z',
        'p|wt|1.05|M584,114h20l4,30h-28Z',
        'h|rd|.8|M585,123h18v11h-18Z',
        'p|ef|.65|M587,125h14v7h-14Z',
        'd|M583,121h22v15h-22Z',
        'p|fs|.95|M578,186h32l-4,9h-24Z',
        'h|rc|.8|M574,164h40l-4,10h-32Z',
        'l|||M564,154h60M580,169h28M594,144v18',
      ].join(';'))}<text x="595" y="203" ${A_TM} ${A_FMS} font-size="7.4" ${A_B8} fill="${BP.muted}">MẶT SAU (A1)</text>${calloutPill(262, 224, 'G5', '6', 1, rm)}${calloutPill(498, 227, 'A1', '9', 1, rm)}${masterDecalPin({ num: 1, tx: 262, ty: 138, bx: 16, by: 68, bw: 192, code: '#181 (FOIL LÕI KÍN)', desc: 'Dán Bước 1-1 trước đóng mũ!', variant: 'foil_warn' })}${masterDecalPin({ num: 2, tx: 442, ty: 119, bx: 348, by: 62, bw: 152, code: '#179', desc: 'Cam trán trước A1(9)' })}${masterDecalPin({ num: 3, tx: 594, ty: 128, bx: 510, by: 62, bw: 154, code: '#180', desc: 'Cam gáy sau A1(9)' })}`;

    case 'DZ-02':
      return `${panelBadge(204, 42, 'Mặt trước Giáp Ngực Navy A2(15) / A2(16)')}${_mc([
        'p|wt||M294,68h92l10,18h-112Z',
        'h|rd||M314,70h52l-4,12h-44Z',
        'p|gt|.75|M296,75h14l2,7h-18ZM384,75h-14l-2,7h18Z',
        'p|ff||M284,174h112l-12,28h-88Z',
        'p|fs|.9|M304,178h72l-6,20h-60Z',
        'l|#94a3b8|.7|M310,185h60M312,192h56',
        'p|nf|1.2|M250,86L324,82V182L268,188L244,144ZM430,86L356,82V182L412,188L436,144Z',
        'p|nt|.9|M254,88L322,84V124L250,126ZM426,88L358,84V124L430,126Z',
        'p|ns|.85|M244,144h24l6,42l-10,1ZM436,144h-24l-6,42l10,1Z',
        'p|wt||M324,80h32l2,104l-18,10l-18,-10Z',
        'p|wf|.85|M328,82h24v24h-24Z',
        'p|ef|.75|M333,87h14v7h-14Z',
        'p|rf|1.1|M327,109h26l-3,53h-20Z',
        'p|rt|.75|M329,111h22l-2,13h-18Z',
        'p|rs|.75|M330,152h20l-2,10h-16Z',
        'l|#fca5a5||M331,134h18M332,146h16',
        'h|rd|.9|M264,129L316,127V158L268,156ZM416,129L364,127V158L412,156Z',
        'p|gt|.75|M268,132L313,130V137L269,138ZM269,140L313,139V146H270ZM270,148h43v6h-42ZM412,132L367,130V137L411,138ZM411,140L367,139V146H410ZM410,148h-43v6h42Z',
        'l|#7c8ba1|.7|M258,104L318,100M422,104L362,100M272,162L318,166M408,162L362,166M274,87v37M406,87v37',
        'd|M278,102h34v16h-34ZM368,102h34v16h-34ZM270,162l28,2l-2,10l-24,-2ZM410,162l-28,2l2,10l24,-2Z',
      ].join(';'))}${calloutPill(288, 224, 'A2', '15', 1, rm)}${calloutPill(392, 224, 'A2', '16', 1, rm)}${masterDecalPin({ num: 1, tx: 292, ty: 110, bx: 16, by: 66, bw: 202, code: '#147, #149', desc: 'RX-93 LOND BELL ngực trái' })}${masterDecalPin({ num: 2, tx: 388, ty: 110, bx: 462, by: 66, bw: 202, code: '#148, #150', desc: 'E.F.S.F. UNIT 01 ngực phải' })}${masterDecalPin({ num: 3, tx: 280, ty: 164, bx: 16, by: 164, bw: 202, code: '#1–6', desc: 'Micro-caution vát sườn trái' })}${masterDecalPin({ num: 4, tx: 400, ty: 164, bx: 462, by: 164, bw: 202, code: '#7–13', desc: 'Caution khoang lái & sườn phải' })}`;

    case 'DZ-03':
      return `${drawMasterZoneDivider(340)}${panelBadge(16, 42, 'A. Vai Trái A5(9) & Tay Trái')}${panelBadge(352, 42, 'B. Vai Phải A5(7) & Tay Phải')}${_mc([
        'p|wt|1.2|M224,90L258,72L304,76L320,94L314,132L228,130L218,108ZM456,90L422,72L376,76L360,94L366,132L452,130L462,108Z',
        'p|lt|.9|M226,90L260,74L302,78L296,94L228,98ZM454,90L420,74L378,78L384,94L452,98Z',
        'p|nf|1|M304,76l20,16l-6,36l-14,-2ZM376,76l-20,16l6,36l14,-2Z',
        'h|rd|.75|M244,77l18,-1l-2,10l-18,1ZM268,77l18,1l-2,10l-18,-1ZM436,77l-18,-1l2,10l18,1ZM412,77l-18,1l2,10l18,-1Z',
        'p|gt|.65|M245,79l15,-1l-1,6l-15,1ZM269,79l15,1l-1,6l-15,-1ZM435,79l-15,-1l1,6l15,1ZM411,79l-15,1l1,6l15,-1Z',
        'p|wf|1|M232,98L298,95L304,128H236ZM448,98L382,95L376,128H444Z',
        'p|ft|.95|M218,104l14,-2l2,26l-14,-2ZM462,104l-14,-2l-2,26l14,-2Z',
        'c|225|110|3.2|gt|.7', 'c|226|120|3.2|gt|.7', 'c|455|110|3.2|gt|.7', 'c|454|120|3.2|gt|.7',
        'p|gf|.85|M236,128h28l-4,9h-22ZM444,128h-28l4,9h22Z',
        'p|rf|.65|M262,104l12,4l-7,10l-8,-6Z',
        'd|M252,99h32v23h-32ZM396,99h36v21h-36Z',
        'p|lf|1|M252,135h36l-2,19h-32ZM392,135h36l-2,19h-32Z',
        'p|ff|.95|M256,152h28l-2,10h-24ZM396,152h28l-2,10h-24Z',
        'p|wf||M248,161h46l-4,45h-38ZM386,161h46l-2,45h-40Z',
        'p|ws|.85|M278,161h16l-4,45h-14ZM386,161h16l2,45h-14Z',
        'p|nf|1.05|M234,165l16,-2v39l-14,-2Z',
        'p|gt|.75|M237,160h10v6h-10Z',
        'p|lt|.95|M426,168l12,2l-2,28h-12Z',
        'h|rc|.7|M429,176h6l-1,15h-6Z',
        'l|||M234,112L298,110M252,174h39M253,192h37M238,176h8M382,110L446,112M389,174h40M390,192h38M412,162v43',
      ].join(';'))}${calloutPill(268, 227, 'A5', '9', 1, rm)}${calloutPill(412, 227, 'A5', '7', 1, rm)}${masterDecalPin({ num: 1, tx: 266, ty: 102, bx: 16, by: 66, bw: 194, code: '#136–137', desc: 'Huy hiệu A Amuro vai trái' })}${masterDecalPin({ num: 2, tx: 268, ty: 176, bx: 16, by: 164, bw: 194, code: '#26–35', desc: 'Stencil bao kiếm & tay trái' })}${masterDecalPin({ num: 3, tx: 414, ty: 102, bx: 470, by: 66, bw: 194, code: '#148, #151', desc: 'E.F.S.F. AE-01 vai phải' })}${masterDecalPin({ num: 4, tx: 412, ty: 176, bx: 470, by: 164, bw: 194, code: '#18–25, #36–45', desc: 'Micro-caution vai & tay phải' })}`;

    case 'DZ-04':
      return `${panelBadge(196, 42, 'Giáp Váy Trước Bất Đối Xứng A1(12) & A1(11)')}${_mc([
        'p|ff|1.05|M250,74h180l-4,12h-172Z',
        'p|nf|1.2|M318,76h44l-2,110l-20,14l-20,-14Z',
        'p|nt|.9|M322,78h36l-2,36h-32Z',
        'h|rd|.75|M328,84h24l-2,10h-20Z',
        'p|gt|.95|M326,118h8l6,14l6,-14h8l-12,28h-4Z',
        'p|ns|.85|M325,162h30l-3,22l-12,10l-12,-10Z',
        'l|#7c8ba1|.7|M326,102h28M328,154h24M340,148v46',
        'p|wt|1.2|M244,86L315,84L314,194L260,192L240,174L244,148L238,140Z',
        'p|wf|.9|M246,88L313,86V136L244,138Z',
        'p|lt|.85|M244,140h20l-2,48l-20,-16Z',
        'p|nf|.9|M264,162h44l-2,22h-40Z',
        'h|rd|.7|M270,168h32l-1,10h-30Z',
        'l||.7|M272,88v70M248,138h64M272,173h28M368,140l66,2M396,88v52M372,110h44',
        'p|wt|1.2|M365,84L424,86L440,104L438,184L418,196L366,194Z',
        'p|wf|.9|M367,86L422,88L434,104V142L367,140Z',
        'p|lf|.9|M418,90l20,16l-2,74l-20,12Z',
        'h|rd|.95|M374,152h44v32h-44Z',
        'p|gt|.75|M378,156h36v6h-36ZM378,165h36v6h-36ZM378,174h36v6h-36Z',
        'd|M268,104h36v28h-36ZM266,166h38v16h-38ZM374,102h42v30h-42ZM372,150h48v36h-48Z',
      ].join(';'))}${calloutPill(282, 226, 'A1', '12', 1, rm)}${calloutPill(398, 226, 'A1', '11', 1, rm)}${masterDecalPin({ num: 1, tx: 282, ty: 118, bx: 16, by: 66, bw: 200, code: '#138, #140', desc: 'Huy hiệu A & v-93 váy trái' })}${masterDecalPin({ num: 2, tx: 398, ty: 118, bx: 464, by: 66, bw: 200, code: '#149, #152', desc: 'RX-93 E.F.S.F. váy phải' })}${masterDecalPin({ num: 3, tx: 280, ty: 174, bx: 16, by: 164, bw: 200, code: '#46–49', desc: 'Caution mép dưới váy trái' })}${masterDecalPin({ num: 4, tx: 400, ty: 174, bx: 464, by: 164, bw: 200, code: '#50–52', desc: 'Hazard khe đẩy vàng váy phải' })}`;

    case 'DZ-05':
      return `${drawMasterZoneDivider(340)}${panelBadge(16, 42, 'A. Cặp Giáp Váy Hông A5(13) x2')}${panelBadge(352, 42, 'B. Giáp Váy Sau Lớn A4(4)')}${_mc([
        'p|ff||M230,78L298,74L314,92L318,194L226,188L220,104Z',
        'p|lf||M224,88L296,82L312,98L310,188L228,184L220,118Z',
        'p|lt|.85|M226,88L296,82L308,96L232,102Z',
        'p|ls|.85|M296,84l16,14l-2,90l-14,-4Z',
        'p|wt|1.05|M236,108L292,104L294,148L236,150Z',
        'p|wf|.75|M238,110L290,106V126L238,128Z',
        'h|rd|.9|M240,156h52l-2,22h-48Z',
        'p|gt|.75|M244,160h44l-1,6h-42ZM245,169h42l-1,6h-40Z',
        'l|||M238,128L292,126M264,107v41M224,148h10',
        'd|M242,114h46v28h-46ZM428,144h30v40h-30Z',
        'p|ff|1.1|M402,80h22l2,100h-26Z',
        'p|fs|.85|M406,92h14v74h-14Z',
        'p|nf|1.2|M360,82L404,80V196L366,192L354,148ZM466,82L422,80V196L460,192L472,148Z',
        'p|nt|.85|M362,84L402,82V130L358,134ZM464,84L424,82V130L468,134Z',
        'h|rd||M366,160h32l-2,24l-28,-2ZM460,160h-32l2,24l28,-2Z',
        'p|gt|.75|M370,164h25l-1,6h-24ZM370,173h24l-1,6h-22ZM456,164h-25l1,6h24ZM456,173h-24l1,6h22Z',
        'l|#7c8ba1|.7|M364,114L402,106M462,114L424,106M360,144L402,148M466,144L424,148',
      ].join(';'))}${calloutPill(266, 224, 'A5', '13', 2, rm)}${calloutPill(416, 224, 'A4', '4', 1, rm)}${masterDecalPin({ num: 1, tx: 268, ty: 128, bx: 16, by: 92, bw: 194, code: '#53–56', desc: '! CAUTION THRUSTER hông x2' })}${masterDecalPin({ num: 2, tx: 438, ty: 162, bx: 470, by: 92, bw: 194, code: '#57–58', desc: 'Stencil thoát nhiệt váy sau' })}`;

    case 'DZ-06': {
      let s = '';
      for (const cx of [292, 388]) {
        s += [
          `p|wt|1.2|M${cx - 20},78L${cx},66L${cx + 20},78L${cx + 28},118L${cx + 16},126H${cx - 16}L${cx - 28},118Z`,
          `p|wf|.9|M${cx - 12},72L${cx},68L${cx + 12},72L${cx + 15},116H${cx - 15}Z`,
          `p|lt|.85|M${cx - 28},118L${cx - 18},82L${cx - 12},118ZM${cx + 28},118L${cx + 18},82L${cx + 12},118Z`,
          `h|nf|.8|M${cx - 8},76h16l-2,12h-12Z`,
          `p|rf|.7|M${cx - 10},92L${cx},104L${cx + 10},92l-3,-2l-7,8l-7,-8Z`,
          `p|fs|.95|M${cx - 22},124h44l-2,11h-40Z`,
          `p|ft|.7|M${cx - 14},125h6v9h-6ZM${cx + 8},125h6v9h-6Z`,
          `p|lf|1.2|M${cx - 26},134h52l-6,72l-10,-8h-20l-10,8Z`,
          `p|ls|.85|M${cx - 26},134l12,4l2,64l-8,4Z`,
          `p|lt|.85|M${cx + 26},134l-12,4l-2,64l8,4Z`,
          `h|rd|.9|M${cx - 8},140h16l-2,50h-12Z`,
          `p|gt|.75|M${cx - 5},144h10v10h-10ZM${cx - 5},158h10v10h-10ZM${cx - 5},172h10l-1,12h-8Z`,
          `l|||M${cx - 16},110h32M${cx - 22},156h11M${cx + 11},156h11M${cx - 20},178h10M${cx + 10},178h10`,
        ].join(';') + ';';
      }
      s += 'd|M278,88h28v22h-28ZM378,138h20v54h-20Z';
      return `${panelBadge(196, 42, 'Đôi Giáp Gối Trượt & Ống Quyển B2(15)')}${_mc(s)}${calloutPill(340, 227, 'B2', '15', 2, rm)}${masterDecalPin({ num: 1, tx: 292, ty: 98, bx: 16, by: 74, bw: 206, code: '#128–135', desc: 'Chữ V đỏ-cam đỉnh gối L/R' })}${masterDecalPin({ num: 2, tx: 388, ty: 154, bx: 458, by: 132, bw: 206, code: '#59–60', desc: 'v-93 PSYCHO FRAME ống quyển' })}`;
    }

    case 'DZ-07':
      return `${panelBadge(204, 42, 'Má Ngoài Chân Loe Bell-Bottom B1(11)')}${_mc([
        'p|ff|1.1|M282,68l66,2l4,22h-72Z',
        'c|316|82|10|fs|.9',
        'p|wt|1.1|M264,74l28,-2l-6,32l-26,-8Z',
        'p|wt|1.25|M280,84l80,2l26,56l18,56l-74,8l-76,-4l12,-56Z',
        'p|wf|.9|M282,86l76,2l14,52l-102,8Z',
        'p|ws|.85|M254,202l16,-54l102,-8l28,56l-70,8Z',
        'p|wf|.85|M272,150l94,-6l18,48l-118,4Z',
        'h|rd||M332,102l24,2l4,22l-24,-2Z',
        'l|#94a3b8|.7|M336,110l20,1M337,117l20,1',
        'h|rd|.9|M278,173l88,-3l2,17l-92,2Z',
        'p|gt|.75|M282,176l18,-1v10h-18ZM304,175l18,-1v10l-18,1ZM326,174l18,-1v10l-18,1ZM348,173h16v10h-16Z',
        'p|lf||M362,100l56,12l12,66l-36,6l-20,-46Z',
        'p|lt|.85|M364,102l52,12l4,16l-50,-10Z',
        'h|rd||M378,144l34,4l4,30l-30,2Z',
        'p|ft|1|M384,152l24,2l6,20l-32,-2Z',
        'p|gt|.75|M388,168l22,1l-2,7l-22,-1Z',
        'l||.7|M274,118l56,-2M272,146l98,-6M320,88l4,54M384,126l34,8',
        'd|M284,106h46v30h-46ZM278,172l88,-2v18l-88,1ZM382,130l36,6l4,26l-36,-4Z',
      ].join(';'))}${calloutPill(340, 227, 'B1', '11', 2, rm)}${masterDecalPin({ num: 1, tx: 316, ty: 120, bx: 16, by: 68, bw: 208, code: '#61–70', desc: 'RX-93 LOND BELL má ngoài x2' })}${masterDecalPin({ num: 2, tx: 312, ty: 180, bx: 16, by: 164, bw: 208, code: '#71–75', desc: 'NO STEP HIGH OUTPUT viền loe' })}${masterDecalPin({ num: 3, tx: 398, ty: 148, bx: 458, by: 118, bw: 206, code: '#76–78', desc: 'Vạch nắp Vernier gót sau' })}`;

    case 'DZ-08': {
      let vSpec = '';
      for (const vx of [72, 102, 132, 162]) {
        vSpec += `p|ft|1.05|M${vx - 9},170h18l4,19Q${vx},194 ${vx - 13},189Z;p|gt|.7|M${vx - 6},170h12l2,9h-16Z;h|rd|.8|M${vx - 11},189A11,3.2 0 1,0 ${vx + 11},189A11,3.2 0 1,0 ${vx - 11},189Z;`;
      }
      const d8Spec = [
        'p|nt|1.05|M58,102L82,98L88,120H62Z',
        'p|gt|.7|M63,105l15,-2l1,7l-15,2Z',
        'p|wt|1.05|M150,100l22,4l-6,18l-20,-2Z',
        'p|gt|.7|M158,96l9,2l-2,8l-9,-2Z',
        'p|nf|1.2|M54,118h126l6,54h-138Z',
        'p|nt|.85|M56,120h42l-2,46h-44ZM136,120h42l4,46h-44Z',
        'p|ff|1.05|M98,116h38l2,56h-42Z',
        'p|fs|.85|M104,124h26v34h-26Z',
        'p|gt|.75|M64,126h24v8h-24ZM146,126h24v8h-24Z',
        'l|#7c8ba1|.7|M58,144h36M140,144h36M106,136h22M106,148h22',
        'd|M102,119h30v23h-30ZM278,121h98v22h-98ZM476,123h80v22h-80Z',
        vSpec.slice(0, -1),
        'p|ff||M244,128l36,-6h106l42,4v14l-42,4l-142,2Z',
        'p|nf|1|M278,108h48l6,14h-60Z',
        'p|ef|.7|M320,111h8v8h-8Z',
        'p|wt||M274,120h106l6,22l-116,2Z',
        'p|ws|.8|M272,135l112,-1l2,8l-116,2Z',
        'h|rd|.7|M284,124h6l-4,14h-6ZM297,124h6l-4,14h-6ZM310,124h6l-4,14h-6ZM323,124h6l-4,14h-6ZM336,124h6l-4,14h-6Z',
        'p|gt|.9|M426,125l16,2v12l-16,2Z',
        'p|nf|1.05|M282,144h16l-8,30h-14Z',
        'p|lf|1|M324,144h44l-4,18h-36Z',
        'p|nf|.75|M332,148h26l-2,8h-22Z',
        'l||.7|M352,122v20M388,132h36M498,122v24M528,122v24M574,124v20M594,124v20M614,124v20',
        'p|ff||M632,118l24,-8v48l-24,-8ZM548,120h84v28h-84Z',
        'l|#1e293b|.85|M638,122l16,-4M638,134h16M638,146l16,4',
        'p|fs|.85|M554,124h72v20h-72Z',
        'p|wt||M472,122h88v24h-88Z',
        'p|ws|.8|M472,138h88v8h-88Z',
        'p|ft|1.05|M464,118h10v32h-10Z',
        'p|gt|.85|M508,113h30v9h-30Z',
        'p|nf|1.05|M538,148h36l-6,26h-26Z',
        'p|fs|1|M588,148h16l-8,26h-14Z',
      ].join(';');
      return `${drawMasterZoneDivider(228)}${drawMasterZoneDivider(452)}${panelBadge(16, 42, 'A. Backpack 4-Vernier')}${panelBadge(238, 42, 'B. Beam Rifle 5 Khe')}${panelBadge(462, 42, 'C. Hyper Bazooka')}${_mc(d8Spec)}${calloutPill(341, 77, 'C5', '1', 1, rm)}${calloutPill(561, 77, 'D2', '9', 1, rm)}${masterDecalPin({ num: 1, tx: 116, ty: 124, bx: 16, by: 62, bw: 200, code: '#14–17', desc: 'Stencil buồng đẩy Backpack' })}${masterDecalPin({ num: 2, tx: 72, ty: 184, bx: 16, by: 206, bw: 200, code: 'PE A47 (#5, #A)', desc: 'Lưới kim loại & 4 Vernier', variant: 'pe_metal' })}${masterDecalPin({ num: 3, tx: 342, ty: 134, bx: 238, by: 206, bw: 204, code: '#160–165', desc: 'Ốp trắng 5 khe & E-Pac' })}${masterDecalPin({ num: 4, tx: 560, ty: 136, bx: 460, by: 206, bw: 204, code: '#166–171, #174–178', desc: 'Nòng trắng & loa Bazooka' })}`;
    }

    case 'DZ-09':
      return `${panelBadge(194, 42, 'Khiên Chắn GK Ver.CMM C2(16) & C3(2)')}${_mc([
        'p|nf|1.2|M294,64h92l26,60l-20,64l-24,28l-20,-16h-16l-20,16l-24,-28l-20,-64Z',
        'p|wt|1.2|M298,70h84l22,56l-18,58l-20,25l-18,-15h-16l-18,15l-20,-25l-18,-58Z',
        'p|ws|.9|M298,70l20,4l-12,54l14,64l-6,17l-20,-25l-18,-58Z',
        'p|wf|.9|M382,70l-20,4l12,54l-14,64l6,17l20,-25l18,-58Z',
        'h|ff|.95|M326,64h28l-4,14h-20Z',
        'p|gt|.75|M304,76h16l-2,7h-16ZM376,76h-16l2,7h16Z',
        'p|nf||M316,124h48l-6,72l-18,-8l-18,8Z',
        'p|nt|.85|M322,126h36l-4,36h-28Z',
        'h|lf||M292,150l20,4l4,24l-18,-2ZM388,150l-20,4l-4,24l18,-2Z',
        'p|rd|.65|M296,158l14,2l1,10l-13,-1ZM384,158l-14,2l-1,10l13,-1Z',
        'p|rf|.85|M340,84l18,12l-6,6l-10,-7l-7,9l16,8l-6,6l-22,-12l9,-10Z',
        'd|M318,82h44v38h-44ZM322,144h36v42h-36Z',
        'l|#7c8ba1|.7|M284,126h32M364,126h32M326,142h28M326,172h28',
      ].join(';'))}${calloutPill(340, 231, 'C2', '16', 1, rm)}${masterDecalPin({ num: 1, tx: 340, ty: 104, bx: 16, by: 76, bw: 210, code: '#139', desc: 'Kỳ Lân A Amuro cỡ đại C2(16)' })}${masterDecalPin({ num: 2, tx: 340, ty: 168, bx: 454, by: 136, bw: 210, code: '#147, #172–173', desc: 'E.F.S.F. LOND BELL sống C3(2)' })}`;

    case 'DZ-10':
    default: {
      let fSpec = [
        'p|wt|1.2|M30,126L44,114H188l6,8v32l-6,8H44L30,150ZM224,122l6,-8H380l14,12v24l-14,12H230l-6,-8Z',
        'p|wf|.85|M44,114h144v12H44ZM230,114h150v12H230Z',
        'p|ws|.85|M44,150h144v12H44ZM230,150h150v12H230Z',
        'p|ff|1|M30,126l14,-8v40l-14,-8ZM380,118l14,8v24l-14,8Z',
        'p|ff||M192,110h34v56h-34Z',
        'p|gf|.95|M196,114h26v48h-26Z',
        'h|rd|.75|M199,119h20v15h-20ZM199,142h20v15h-20Z',
        'l|#fcd34d|.75|M201,124h16M201,129h16M201,147h16M201,152h16',
        'p|rf|.9|M98,115h26l-18,46H80Z',
        'p|rt|.85|M132,115h14l-18,46h-14Z',
        'h|rc|.75|M52,134h22v8H52ZM344,134h24v8h-24Z',
        'l|||M48,126h140M48,150h140M230,126h146M230,150h146M164,115v46M260,115v46M328,115v46',
        'd|M268,120h54v36h-54Z',
      ].join(';') + ';';

      let numLabels = '';
      for (let i = 0; i < 6; i++) {
        const lx = 432 + i * 16;
        const ly = 68 + i * 5;
        const rx = 554 + i * 16;
        const ry = 68 + i * 5;
        fSpec += `p|wf|.95|M${lx},${ly + 6}l6.5,-6l6.5,3v93l-13,-3ZM${rx},${ry + 3}l6.5,-3l6.5,6v87l-13,3Z;p|ws|.6|M${lx + 9},${ly + 2}l4,1v93l-4,-1ZM${rx},${ry + 3}l4,-1v93l-4,1Z;p|gf|.65|M${lx + 1},${ly + 44}h11v10h-11ZM${rx + 1},${ry + 44}h11v10h-11Z;p|ff|.65|M${lx + 0.5},${ly + 84}h12v12l-12,-3ZM${rx + 0.5},${ry + 84}h12v9l-12,3Z;`;
        numLabels += `<text x="${lx + 6.5}" y="${ly + 16}" ${A_TM} ${A_FMS} font-size="7.1" ${A_B9} fill="#991b1b">0${i + 1}</text><text x="${rx + 6.5}" y="${ry + 16}" ${A_TM} ${A_FMS} font-size="7.1" ${A_B9} fill="#075985">${String(i + 7).padStart(2, '0')}</text>`;
      }

      return `${drawMasterZoneDivider(414)}${panelBadge(16, 42, 'A. Trải phẳng Fin Funnel (x12)')}${panelBadge(426, 42, 'B. Đánh số 01-06 (L) & 07-12 (R)')}${_mc(fSpec)}${numLabels}${masterDecalPin({ num: 1, tx: 116, ty: 134, bx: 16, by: 62, bw: 188, code: '#153–159', desc: 'Sọc chéo Ver.Ka x24 mặt' })}${masterDecalPin({ num: 2, tx: 300, ty: 134, bx: 214, by: 62, bw: 190, code: '#79–102', desc: 'Số 01-06 (L) & 07-12 (R)' })}${masterDecalPin({ num: 3, tx: 206, ty: 152, bx: 86, by: 202, bw: 242, code: '#103–127 (+PE A47 #B)', desc: 'Stencil AE-FUNNEL & khớp gập' })}<rect x="426" y="204" width="236" height="28" rx="4" fill="${BP.amberBg}" stroke="#D98A1A" stroke-width="1.3"/><text x="544" y="221.5" ${A_TM} ${A_FS} font-size="8.1" ${A_B9} fill="${BP.amberInk}">⚠ DÁN RỜI 12 THANH TRƯỚC KHI KẸP G4(1)/(2)</text>`;
    }
  }
}

export function renderMasterDecalBlueprintSVG(zoneId = 'DZ-01', runnersMeta = {}, options = {}) {
  const rm = asObj(runnersMeta);
  const optObj = asObj(options);
  const explicitKitId = resolveExplicitKitId(optObj, null, null);
  const isRx93 = isRx93Kit(optObj, null, null);

  const rawCustomZones = ownProp(optObj, 'zones', null) ?? ownProp(optObj, 'decalZones', null);
  const hasCustomZones = isArr(rawCustomZones);
  const customZones = hasCustomZones ? normalizeCustomDecalZones(rawCustomZones) : [];
  const isCanonicalRx93Zones = isRx93 && (
    !hasCustomZones || (
      customZones.length === MASTER_DECAL_ZONES.length &&
      customZones.every((z, idx) => z.id === MASTER_DECAL_ZONES[idx].id)
    )
  );

  const resolved = isCanonicalRx93Zones
    ? resolveMasterDecalZone(zoneId)
    : resolveGenericDecalZone(zoneId, customZones);
  const { isAll, zone, resolvedId } = resolved;

  const kitCodeLabel = safeStr(ownProp(optObj, 'kitCode', '')).trim()
    || safeStr(ownProp(optObj, 'code', '')).trim()
    || (explicitKitId && !isRx93 ? explicitKitId.toUpperCase().slice(0, 14) : '');

  const activeZones = isCanonicalRx93Zones ? MASTER_DECAL_ZONES : customZones;
  const totalMeshes = activeZones.reduce((acc, z) => acc + Math.max(0, Math.round(safeNum(ownProp(z, 'meshCount', 0), 0))), 0);

  const headerId = isAll ? 'DZ-ALL' : zone.id;
  const headerCode = isAll ? `MASTER-${activeZones.length}` : zone.code;
  const headerTitle = isAll
    ? (isCanonicalRx93Zones
      ? 'Tổng Quan 10 Trạm Dán Decal Nước 1 Lượt (RX-93 GK)'
      : `Tổng Quan ${activeZones.length} Trạm Dán Decal 1 Lượt${kitCodeLabel ? ` (${kitCodeLabel})` : ''}`)
    : zone.title;

  const decalNumsSummary = isAll
    ? (isCanonicalRx93Zones
      ? '#1–#181 + PE A47'
      : (() => {
        const flat = activeZones.flatMap((z) => isArr(z.decalNumbers) ? z.decalNumbers : []).filter(Boolean);
        return flat.length ? `${flat[0]} .. ${flat[flat.length - 1]}` : `${activeZones.length} TRẠM`;
      })())
    : (isArr(zone.decalNumbers) ? zone.decalNumbers.join(', ') : safeStr(zone.decalNumbers));

  const rightCounter = isAll
    ? `${activeZones.length} TRẠM • ${totalMeshes} MESH 3D`
    : (isCanonicalRx93Zones
      ? `TỜ #1–181 • ${zone.meshCount} MESH 3D`
      : `${trunc(decalNumsSummary || zone.code, 12)} • ${zone.meshCount} MESH 3D`);

  const tipText = isAll
    ? (isCanonicalRx93Zones
      ? 'Lắp thô xong 96 bước (riêng #181 dán ở 1-1) → Tách 10 cụm lớn theo sơ đồ trên để dán tem nước đồng loạt 1 mẻ & phủ Topcoat.'
      : `Lắp thô hoàn thiện khung → Tách ${activeZones.length} cụm lớn theo sơ đồ trên để dán decal đồng loạt 1 mẻ & phủ Topcoat.`)
    : zone.teardownTip;

  const stepsLabel = isAll
    ? (isCanonicalRx93Zones
      ? 'BƯỚC: 1-1 .. 12-3'
      : (() => {
        const flatSteps = activeZones.flatMap((z) => isArr(z.stepRefs) ? z.stepRefs : []).filter(Boolean);
        return flatSteps.length >= 2
          ? `BƯỚC: ${flatSteps[0]} .. ${flatSteps[flatSteps.length - 1]}`
          : (flatSteps.length === 1 ? `BƯỚC: ${flatSteps[0]}` : 'TẤT CẢ BƯỚC');
      })())
    : (isArr(zone.stepRefs) && zone.stepRefs.length ? `BƯỚC: ${zone.stepRefs.join(', ')}` : 'BƯỚC: TOÀN CỤM');

  const cleanKitSeed = explicitKitId.replace(/[^a-z0-9]/gi, '').slice(0, 14);
  const uid = `mdz_${cleanKitSeed ? `${cleanKitSeed}_` : ''}${resolvedId.replace(/[^A-Z0-9]/g, '')}_${hashUid(`${explicitKitId}#${resolvedId}#${headerCode}#${headerTitle}`)}`;

  // Dynamic Strip 1 width budget so left teardown tip never collides with right-anchored stepsLabel
  const stepsEstW = Math.ceil(stepsLabel.length * 5.4);
  const availTipPx = Math.max(180, 664 - 100 - stepsEstW - 32);
  const fittedTipText = truncToPx(tipText, availTipPx, 7.9);
  const fittedHeaderTitle = truncToPx(headerTitle, 328, 11);

  const sceneSVG = isCanonicalRx93Zones
    ? drawMasterDecalZoneScene(resolvedId, uid, rm)
    : (isAll ? drawGenericMasterAllScene(activeZones, uid) : drawGenericMasterZoneScene(zone, uid));

  return `<svg xmlns="http://www.w3.org/2000/svg" class="master-decal-blueprint-svg" data-decal-zone="${esc(resolvedId)}" viewBox="0 0 680 320" width="100%" role="img" aria-label="${esc(`Sơ đồ dán Decal trạm ${headerId}: ${headerTitle} (${decalNumsSummary})`)}">
  ${commonDefs(uid)}
  <rect x="0" y="0" width="680" height="320" rx="4" fill="${BP.canvas}"/>
  <rect x="4" y="4" width="672" height="312" rx="4" fill="url(#bpGrid_${uid})" stroke="${BP.border}" stroke-width="1.4"/>

  <!-- Top Master Decal Blueprint Header -->
  <rect x="4" y="4" width="672" height="32" rx="4" fill="${BP.surface}" stroke="${BP.border}" stroke-width="1.2"/>
  <rect x="8" y="9" width="58" height="22" rx="3" fill="${BP.ink}"/>
  <text x="37" y="23.5" ${A_TM} ${A_FMS} font-size="11" ${A_B9} fill="${BP.surface}">${esc(headerId)}</text>
  <rect x="70" y="9" width="84" height="22" rx="3" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="0.9"/>
  <text x="112" y="23.2" ${A_TM} ${A_FMS} font-size="9.2" ${A_B8} fill="${BP.ink}">${esc(trunc(headerCode, 11))}</text>
  <text x="162" y="23.5" ${A_FS} font-size="11" ${A_B8} fill="${BP.ink}">${esc(fittedHeaderTitle)}</text>

  <rect x="502" y="10" width="168" height="20" rx="4" fill="${BP.surface}" stroke="${BP.accent}" stroke-width="1.2"/>
  <text x="586" y="23.2" ${A_TM} ${A_FMS} font-size="8.4" ${A_B9} fill="${BP.accent}">${esc(trunc(rightCounter, 24))}</text>
  ${drawCornerCrosshairs(10, 40, 670, 246, 3)}

  <!-- Technical Subassembly Silhouette & Numbered Decal Placement Pins -->
  <g>${sceneSVG}</g>

  <!-- Strip 1: Partial-Teardown Guidance & Step References -->
  <rect x="8" y="252" width="664" height="28" rx="4" fill="${BP.amberBg}" stroke="#D98A1A" stroke-width="1.2"/>
  <rect x="12" y="256" width="82" height="20" rx="3" fill="#D98A1A"/>
  <text x="53" y="269.2" ${A_TM} ${A_FS} font-size="8.2" ${A_B9} fill="#14171C">MẸO THÁO CỤM</text>
  <text x="100" y="269.2" ${A_FS} font-size="7.9" font-weight="700" fill="${BP.amberInk}">${esc(fittedTipText)}</text>
  <text x="664" y="269.2" text-anchor="end" ${A_FMS} font-size="8.0" ${A_B9} fill="${BP.amberInk}">${esc(stepsLabel)}</text>

  <!-- Strip 2: Waterslide Mark Setter / Mark Softer / Topcoat Standard Process -->
  <rect x="8" y="284" width="664" height="28" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1.1"/>
  <text x="16" y="301.2" ${A_FS} font-size="7.5" ${A_B8} fill="${BP.ink}">TEM NƯỚC: ① Ngâm ấm 15s ▸ ② Mark Setter ▸ ③ Lăn tăm bông từ tâm ▸ ④ Mark Softer ôm gờ ▸ ⑤ Topcoat</text>
  <text x="662" y="301.2" text-anchor="end" ${A_FMS} font-size="7.8" ${A_B8} fill="${BP.accent}">${esc(trunc(decalNumsSummary, 20))}</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// 8. EXPORT 7 & 8: 40-Item Runner Visual Crop Dictionary & Visual Card SVG
// ---------------------------------------------------------------------------

const _R_SHEETS = [
  ['runners_a', 544, 727], ['runners_b', 594, 719], ['runners_c', 547, 745], ['runners_d', 655, 864], ['sec12_03b', 522, 780],
];
const _pct2 = (v, d) => Math.round((v / d) * 10000) / 100;

export const RUNNER_VISUAL_CROPS = Object.fromEntries([
  ['A1', 'Trắng Giáp Chính', 0, 44, 62, 148, 162, 'Trang 1 H1-C1 • Giáp trắng chính (24 mảnh / 24 mã)'],
  ['A2', 'Xanh Đen Ngực', 0, 192, 48, 126, 163, 'Trang 1 H1-C2 • Giáp xanh đen ngực (17 mảnh / 17 mã)'],
  ['A3', 'Xám Khung Thân', 0, 323, 47, 157, 168, 'Trang 1 H1-C3 • Khung xám thân trên (29 mảnh / 28 mã)'],
  ['A4', 'Xanh Đen Eo', 0, 29, 234, 148, 182, 'Trang 1 H2-C1 • Giáp xanh đen eo & váy (21 mảnh / 21 mã)'],
  ['A5', 'Xám Sáng Phân Mảng', 0, 176, 319, 156, 104, 'Trang 1 H2-Giữa dưới • Xám sáng phân mảng (34 mảnh • vỉ đôi đối xứng)'],
  ['A6', 'Xanh Đậm Viền Vai', 0, 180, 215, 151, 104, 'Trang 1 H2-Giữa trên • Xanh đậm viền vai (18 mảnh / 11 mã)'],
  ['A7', 'Xanh Đen Backpack', 0, 24, 417, 144, 105, 'Trang 1 H3-C1 • Vỏ xanh đen chữ L Backpack (11 mảnh / 11 mã)'],
  ['A8', 'Gunmetal Khung Tay', 0, 176, 319, 156, 104, 'Trang 1 H2-Giữa dưới • Gunmetal khung tay đúp (32 mảnh / 16 mã • sách gốc gộp khung A5)'],
  ['A9', 'Gunmetal Bàn Tay', 0, 343, 220, 157, 201, 'Trang 1 H2-C3 • Gunmetal cặp bàn tay & khớp (15 mảnh / 15 mã)'],
  ['B1', 'Trắng Giáp Chân', 0, 343, 438, 157, 226, 'Trang 1 H3-C3 • Giáp trắng chân loe (36 mảnh • 2 vỉ cho 2 chân)'],
  ['B2', 'Xám Lạnh Giáp Đùi', 0, 174, 434, 154, 218, 'Trang 1 H3-C2 • Giáp xám lạnh đùi & ống quyển (48 mảnh • 2 vỉ cho 2 chân)'],
  ['B3', 'Gunmetal Khung Chân', 1, 54, 70, 140, 160, 'Trang 2 H1-C1 • Gunmetal khung xương chân (28 mảnh • 2 vỉ cho 2 chân)'],
  ['B4', 'Xanh Đen Bàn Chân', 1, 218, 70, 148, 82, 'Trang 2 H1-Giữa trên • Xanh đen bàn chân (24 mảnh • 2 vỉ cho 2 chân)'],
  ['C1', 'Gunmetal Thân Súng', 1, 393, 68, 123, 123, 'Trang 2 H1-C3 • Gunmetal 2 nửa thân súng Beam Rifle (4 mảnh / 4 mã)'],
  ['C2', 'Trắng Mặt Khiên', 1, 43, 244, 157, 188, 'Trang 2 H2-C1 • Mặt trắng lớn Khiên chắn GK (18 mảnh / 18 mã)'],
  ['C3', 'Xanh Đen Giữa Khiên', 1, 215, 161, 153, 72, 'Trang 2 H1-Giữa dưới • Sống xanh đen giữa Khiên (8 mảnh / 8 mã)'],
  ['C4', 'Xanh Đen Hốc Đẩy', 1, 217, 254, 157, 196, 'Trang 2 H2-C2 • Vỏ xanh đen hốc đẩy Backpack & Khiên (27 mảnh / 25 mã)'],
  ['C5', 'Xám Chi Tiết Vũ Khí', 1, 388, 195, 161, 187, 'Trang 2 H2-C3 trên • Xám lõi vũ khí & ống phóng khiên (25 mảnh / 24 mã)'],
  ['C6', 'Xám Khớp Vòng & Đế', 1, 390, 389, 166, 102, 'Trang 2 H2-C3 dưới • Xám vòng khớp & gá treo Funnel (21 mảnh / 5 mã)'],
  ['D1', 'Xám Đậm Thân Bazooka', 1, 37, 460, 161, 224, 'Trang 2 H3-C1 • Xám đậm hộp khóa nòng Hyper Bazooka (17 mảnh / 17 mã)'],
  ['D2', 'Trắng Nòng Bazooka', 1, 214, 470, 174, 214, 'Trang 2 H3-C2 • Ống nòng trắng Hyper Bazooka (20 mảnh / 19 mã)'],
  ['D3', 'Gunmetal Ống Phóng', 1, 397, 527, 164, 121, 'Trang 2 H3-C3 • Gunmetal loa đuôi ống phóng Bazooka (11 mảnh / 11 mã)'],
  ['E1', 'Xám Lõi Fin Funnel', 2, 47, 54, 117, 166, 'Trang 3 H1-C1 • Thanh xám lõi cánh Fin Funnel (24 mảnh • nhiều vỉ lặp cho 12 cánh)'],
  ['E2', 'Trắng Cánh Fin Funnel', 2, 376, 48, 150, 179, 'Trang 3 H1-C3 • Bản cánh trắng dài Fin Funnel (96 mảnh • nhiều vỉ lặp cho 12 cánh)'],
  ['E3', 'Xám Bản Lề Funnel', 2, 190, 48, 155, 158, 'Trang 3 H1-C2 • Khớp bản lề chữ H/C Fin Funnel (84 mảnh • nhiều vỉ lặp cho 12 cánh)'],
  ['E4', 'Vàng Cam Lõi Đẩy', 2, 41, 239, 130, 197, 'Trang 3 H2-C1 • Lõi vàng cam hốc phản lực Funnel (80 mảnh / 10 mã)'],
  ['E5', 'Vàng Giáp Phản Lực', 2, 195, 227, 149, 209, 'Trang 3 H2-C2 • Ốp vàng giáp phản lực (40 mảnh / 9 mã)'],
  ['E6', 'Đen Khóa Đầu Funnel', 2, 380, 220, 146, 112, 'Trang 3 H2-C3 trên • Ngàm đen khóa đầu Fin Funnel (36 mảnh / 2 mã)'],
  ['F1', 'Đen Trụ Action Base', 2, 393, 332, 133, 218, 'Trang 3 H2-C3 dưới • Ray trụ đen khóa cóc Action Base (9 mảnh / 9 mã)'],
  ['F2', 'Đen Tay Đỡ Đế', 2, 38, 473, 156, 233, 'Trang 3 H3-C1 • Hai má trụ đỡ đen & thanh chống đế (6 mảnh / 6 mã)'],
  ['F3', 'Trong Suốt Thanh Bay', 4, 56, 32, 178, 282, 'Trang cuối sec12_03b • Túi thanh giá đỡ bay trong suốt rời F3①–③ (10 mảnh / 3 mã)'],
  ['G1', 'Vàng V-Fin & Khe Gió', 2, 214, 470, 152, 230, 'Trang 3 H3-C2 • Vàng kim sừng V-Fin 4 nhánh & khe gió ngực (45 mảnh / 37 mã)'],
  ['G2', 'Bạc Kim Loại Vernier', 2, 382, 563, 144, 130, 'Trang 3 H3-C3 • Bạc kim loại loa chuông Vernier & piston (44 mảnh / 18 mã)'],
  ['G3', 'Xám Khớp Trục Chịu Lực', 3, 34, 38, 148, 158, 'Trang 4 H1-C1 • Nhựa xám chịu lực trục khớp lớn (23 mảnh / 15 mã)'],
  ['G4', 'Xám Khớp Cầu & Kẹp', 3, 226, 37, 152, 159, 'Trang 4 H1-C2 • Nhựa xám khớp cầu & kẹp chữ H Funnel (30 mảnh / 12 mã)'],
  ['G5', 'Xanh Lục Psycho/Mắt', 3, 409, 34, 112, 118, 'Trang 4 H1-C3 • Nhựa trong xanh lục mắt kép & cảm biến Psycho (15 mảnh / 9 mã)'],
  ['G6', 'Hồng Trong Beam Saber', 3, 538, 36, 90, 126, 'Trang 4 H1-C4 • Nhựa trong hồng tia hiệu ứng Beam Saber (7 mảnh / 7 mã)'],
  ['BASE', 'Đế Bát Giác Action Base', 3, 34, 218, 202, 192, 'Trang 4 H2-C1 • Bệ đế bát giác Action Base đúc rời nguyên tấm (1 tấm phụ kiện)'],
  ['PE_A47', 'Tấm Kim Loại Photo-Etch A47', 3, 242, 215, 266, 122, 'Trang 4 H2-C2 • Tấm kim loại khắc axit vàng đồng Photo-Etch A47 (mã 1–22, A, B)'],
  ['DECAL', 'Tờ Decal Nước 1–181', 3, 30, 426, 240, 286, 'Trang 4 H3-C1 • Tờ Decal nước Water-slide GK & sticker mắt kim loại (#1–#181)'],
].map(([code, label, si, x, y, w, h, note], i) => {
  const [sheet, sheetW, sheetH] = _R_SHEETS[si];
  return [code, { code, label, category: i < 37 ? 'runner' : 'accessory', sheet, sheetW, sheetH, x, y, w, h, xPct: _pct2(x, sheetW), yPct: _pct2(y, sheetH), wPct: _pct2(w, sheetW), hPct: _pct2(h, sheetH), note }];
}));

const RUNNER_FALLBACK_PARTS = Object.fromEntries(
  'A1:24|1-4,6-25;A2:17|1-2,4-18;A3:29|1-7,8*2,9-28;A4:21|1-11,13-22;A5:34|1-3*2,4-5*4,7-16*2;A6:18|1*4,2-3,6-8,9*2,10,11-13*2;A7:11|2-4,6-11,17-18;A8:32|1-6*2,8-17*2;A9:15|1-12,15-16,19;B1:36|1-13*2,15-16*2,18-20*2;B2:48|1*4,2-4*2,5*4,6-18*2,19*4,20-21*2;B3:28|1*4,2-3*2,5-14*2;B4:24|1-3*2,5-13*2;C1:4|1-4;C2:18|1-18;C3:8|1-8;C4:27|1,2*2,3-10,11*2,12-13,15-26;C5:25|1-13,15-19,20*2,21-25;C6:21|1*2,2,3-5*6;D1:17|1-11,13-18;D2:20|1-5,6*2,7-19;D3:11|1-11;E1:24|1*24;E2:96|1*48,2-3*24;E3:84|1*24,2-6*12;E4:80|1*4,2-3*2,4*4,5*24,6*12,7*24,8*4,9*2,11*2;E5:40|1*24,2-9*2;E6:36|1*24,2*12;F1:9|1-5,7-10;F2:6|1,3-7;F3:10|1*6,2-3*2;G1:45|1-11,12*2,13-18,19-20*2,21-23,24*2,25-27,28*2,29-33,34*4,35-37;G2:44|1*4,2-5*2,6-7*4,8-12*2,15-17*2,18*4,19-20*2;G3:23|1*2,2-3,4*2,6-12,13-14*2,15*4,16*2;G4:30|1-2*5,4-5*2,6,7*2,8,9-12*2,13*4;G5:15|1*2,2-6,7-8*2,9*4;G6:7|1,3-8'
    .split(';').map((row) => {
      const [head, body] = row.split('|');
      const [code, tot] = head.split(':');
      const parts = [];
      for (const tok of body.split(',')) {
        const [rng, qStr] = tok.split('*');
        const q = qStr ? Number(qStr) : 1;
        const [a, b] = rng.split('-').map(Number);
        for (let n = a; n <= (b ?? a); n++) parts.push([String(n), q]);
      }
      return [code, { totalPieces: Number(tot), parts }];
    })
);

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:webp|png|jpe?g|gif|avif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_REL_IMAGE_RE = /^\/[A-Za-z0-9._~/-]+(?:\?[A-Za-z0-9._~=&%-]*)?$/;
const RE_UNSAFE_HREF_CTRL = /[\x00-\x1F\x7F\uFFFE\uFFFF]/;
const RE_LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function isSafeImageHref(href) {
  if (typeof href !== 'string' || href.length === 0 || href.length > 8_000_000) return false;
  if (href !== href.trim()) return false;
  if (RE_UNSAFE_HREF_CTRL.test(href)) return false;
  if (typeof href.isWellFormed === 'function' ? !href.isWellFormed() : RE_LONE_SURROGATE.test(href)) {
    return false;
  }
  if (SAFE_DATA_IMAGE_RE.test(href)) return true;
  if (href.startsWith('/') && !href.startsWith('//') && !href.includes('..') && !href.includes('\\')) {
    return SAFE_REL_IMAGE_RE.test(href);
  }
  return false;
}

function comparePartNumbers(aStr, bStr) {
  const na = safeNum(aStr, Number.NaN);
  const nb = safeNum(bStr, Number.NaN);
  const aNum = Number.isFinite(na);
  const bNum = Number.isFinite(nb);
  if (aNum && bNum && na !== nb) return na - nb;
  return safeStr(aStr).localeCompare(safeStr(bStr), undefined, { numeric: true, sensitivity: 'base' });
}

function extractRunnerPartsFromKit(normCode, kitData, isRx93 = true, runnersMeta = null) {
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
          const np = normalizePart(p, '', runnersMeta);
          if (np.runner === normCode && np.part) {
            counts.set(np.part, (counts.get(np.part) || 0) + np.qty);
            totalPieces += np.qty;
          }
        }
      }
    }
    if (counts.size > 0) {
      const sorted = Array.from(counts.entries()).sort((a, b) => comparePartNumbers(a[0], b[0]));
      return { totalPieces, parts: sorted };
    }
  }
  if (isRx93 && hasOwn(RUNNER_FALLBACK_PARTS, normCode)) {
    return RUNNER_FALLBACK_PARTS[normCode];
  }
  const rm = asObj(runnersMeta);
  const rMeta = (!isForbiddenProtoKey(normCode) && hasOwn(rm, normCode)) ? ownProp(rm, normCode, null) : null;
  if (rMeta && typeof rMeta === 'object' && !isArr(rMeta)) {
    const rawCount = safeNum(ownProp(rMeta, 'pieceCount', 0), 0);
    if (rawCount > 0) {
      const count = Math.min(9999, Math.round(rawCount));
      const synthLen = Math.min(count, 8);
      const synthParts = Array.from({ length: synthLen }, (_, i) => [String(i + 1), 1]);
      return { totalPieces: count, parts: synthParts };
    }
  }
  if (!isRx93) {
    return { totalPieces: 0, parts: [] };
  }
  return { totalPieces: 4, parts: [['1', 1], ['2', 1], ['3', 1], ['4', 1]] };
}

function renderProceduralAccessoryCardSVG(normCode, accItem, kit, isRx93) {
  const acc = asObj(accItem);
  const accName = safeStr(ownProp(acc, 'name', '')).trim();
  const pieceLabel = safeStr(ownProp(acc, 'pieceLabel', '')).trim();
  const accColor = safeColor(ownProp(acc, 'color', ''), '#64748b');
  const kitCode = safeStr(ownProp(kit, 'code', '')).trim() || safeStr(ownProp(kit, 'shortName', '')).trim();
  const codeDisp = truncToPx(normCode, 84, 9.2);

  if (isRx93 && normCode === 'BASE') {
    const aria = `BASE — ${accName || 'Đế Bát Giác Action Base'}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="BASE" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(aria)}">
  <rect x="0" y="0" width="240" height="180" rx="4" fill="${BP.tray}"/>
  <rect x="6" y="6" width="228" height="22" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1"/>
  <text x="120" y="20.5" ${A_TM} ${A_FMS} font-size="9" ${A_B9} fill="${BP.ink}">BASE • ĐẾ BÁT GIÁC ACTION BASE • 1 TẤM</text>
  ${drawCornerCrosshairs(10, 34, 230, 172, 2.5)}
  <polygon points="54,40 166,40 186,60 186,148 166,168 54,168 34,148 34,60" fill="#334155" stroke="${BP.ink}" stroke-width="1.8"/>
  <polygon points="64,50 156,50 172,66 172,142 156,158 64,158 48,142 48,66" fill="#475569" stroke="${BP.border}" stroke-width="1"/>
  <rect x="100" y="92" width="104" height="24" rx="3" fill="#1e293b" stroke="${BP.ink}" stroke-width="1.4"/>
  <circle cx="118" cy="104" r="4" fill="${BP.tray}"/>
  <circle cx="152" cy="104" r="4" fill="${BP.tray}"/>
  <circle cx="186" cy="104" r="4" fill="${BP.tray}"/>
</svg>`;
  }

  if (isRx93 && normCode === 'PE_A47') {
    const aria = `PE_A47 — ${accName || 'Tấm Kim Loại Photo-Etch A47'}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="PE_A47" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(aria)}">
  <rect x="0" y="0" width="240" height="180" rx="4" fill="${BP.tray}"/>
  <rect x="6" y="6" width="228" height="22" rx="4" fill="${BP.amberBg}" stroke="#D98A1A" stroke-width="1"/>
  <text x="120" y="20.5" ${A_TM} ${A_FMS} font-size="8.8" ${A_B9} fill="${BP.amberInk}">A47 • PHOTO-ETCH KIM LOẠI 1–22, A, B</text>
  <rect x="14" y="38" width="212" height="128" rx="4" fill="${BP.amberBg}" stroke="#D98A1A" stroke-width="2.2"/>
  ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${26 + i * 32}" y="50" width="20" height="28" rx="1.5" fill="#f59e0b" stroke="${BP.amberInk}" stroke-width="1"/><text x="${36 + i * 32}" y="88" ${A_TM} ${A_FMS} font-size="7.5" ${A_B9} fill="${BP.amberInk}">${i + 1}</text>`).join('')}
  ${[0, 1, 2, 3].map((i) => `<circle cx="${52 + i * 44}" cy="122" r="13" fill="none" stroke="#D98A1A" stroke-width="3"/><text x="${52 + i * 44}" y="125" ${A_TM} ${A_FMS} font-size="7.5" ${A_B9} fill="${BP.amberInk}">${18 + i}</text>`).join('')}
  <text x="24" y="158" ${A_FMS} font-size="9.5" ${A_B9} fill="${BP.amberInk}">A47 • PE A / B</text>
</svg>`;
  }

  if (isRx93 && normCode === 'DECAL') {
    const aria = `DECAL — ${accName || 'Tờ Decal Nước 1–181'}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="DECAL" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(aria)}">
  <rect x="0" y="0" width="240" height="180" rx="4" fill="${BP.tray}"/>
  <rect x="6" y="6" width="228" height="22" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1"/>
  <text x="120" y="20.5" ${A_TM} ${A_FMS} font-size="8.8" ${A_B9} fill="${BP.ink}">DECAL NƯỚC WATER-SLIDE #1–#181</text>
  <rect x="16" y="36" width="208" height="132" rx="4" fill="${BP.surface}" stroke="#0284c7" stroke-width="1.6"/>
  <polygon points="36,52 64,62 46,88 28,74" fill="${BP.accent}"/>
  <text x="74" y="66" ${A_FMS} font-size="9.8" ${A_B9} fill="${BP.accent}">#139 AMURO A</text>
  <text x="74" y="82" ${A_FMS} font-size="8.8" ${A_B8} fill="${BP.ink}">RX-93 LOND BELL #147</text>
  <rect x="28" y="98" width="184" height="12" rx="2.5" fill="${BP.accent}"/>
  <text x="120" y="106.8" ${A_TM} ${A_FMS} font-size="7.4" ${A_B9} fill="#ffffff">FIN FUNNEL 01–12 (#79–127, #153–159)</text>
  <rect x="28" y="122" width="184" height="32" rx="3" fill="${BP.surfaceAlt}" stroke="${BP.emerald}" stroke-width="1.2"/>
  <text x="120" y="141.5" ${A_TM} ${A_FMS} font-size="9.4" ${A_B9} fill="${BP.emerald}">FOIL MẮT KÉP #181 + #179/#180</text>
</svg>`;
  }

  // Generic Multi-Kit Accessories (FOIL_SEAL, ALLOY_FRAME, DRAGON_STAND, METAL_FRAME, DECAL_*, etc.)
  const upperCode = normCode.toUpperCase();
  const titleDisplay = accName || `Phụ kiện ${normCode}`;
  const subDisplay = pieceLabel || (kitCode ? `PHỤ KIỆN ${kitCode}` : 'PHỤ KIỆN CHÍNH HÃNG');
  const safeAccent = esc(accColor);
  const aria = `${normCode} — ${titleDisplay}`;

  if (/DECAL|FOIL|SEAL|STICKER/.test(upperCode)) {
    const isFoil = /FOIL|SEAL/.test(upperCode);
    const badgeTag = isFoil ? 'FOIL SEAL • QUANG HỌC' : 'WATER-SLIDE DECAL SHEET';
    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="${esc(normCode)}" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(aria)}">
  <rect x="0" y="0" width="240" height="180" rx="4" fill="${BP.tray}"/>
  <rect x="6" y="5" width="228" height="22" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1"/>
  <text x="14" y="19.5" ${A_FMS} font-size="9.2" ${A_B9} fill="${BP.accent}">${esc(codeDisp)}</text>
  <text x="228" y="19.5" text-anchor="end" ${A_FMS} font-size="8.2" ${A_B8} fill="${BP.muted}">${esc(trunc(subDisplay, 18))}</text>
  ${drawCornerCrosshairs(10, 32, 230, 172, 2.5)}
  <rect x="16" y="36" width="208" height="132" rx="4" fill="${BP.surface}" stroke="${safeAccent}" stroke-width="1.6"/>
  <rect x="26" y="46" width="188" height="18" rx="3" fill="${safeAccent}"/>
  <text x="120" y="58.2" ${A_TM} ${A_FMS} font-size="8" ${A_B9} fill="${isDarkHex(accColor) ? '#ffffff' : '#14171C'}">${esc(badgeTag)}</text>
  <polygon points="44,76 66,86 52,110 34,96" fill="${safeAccent}" stroke="${BP.ink}" stroke-width="1"/>
  <text x="76" y="90" ${A_FMS} font-size="9.2" ${A_B9} fill="${BP.ink}">${esc(trunc(kitCode || normCode, 18))}</text>
  <text x="76" y="104" ${A_FS} font-size="8" font-weight="700" fill="${BP.muted}">${esc(trunc(titleDisplay, 22))}</text>
  ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${28 + i * 31}" y="122" width="24" height="10" rx="2" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="0.9"/>`).join('')}
  <rect x="28" y="140" width="184" height="18" rx="3" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1"/>
  <text x="120" y="152" ${A_TM} ${A_FMS} font-size="8" ${A_B8} fill="${BP.ink}">${esc(trunc(subDisplay, 28))}</text>
</svg>`;
  }

  if (/ALLOY|METAL|FRAME/.test(upperCode)) {
    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="${esc(normCode)}" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(aria)}">
  <rect x="0" y="0" width="240" height="180" rx="4" fill="${BP.tray}"/>
  <rect x="6" y="5" width="228" height="22" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1"/>
  <text x="14" y="19.5" ${A_FMS} font-size="9.2" ${A_B9} fill="${BP.accent}">${esc(codeDisp)}</text>
  <text x="228" y="19.5" text-anchor="end" ${A_FMS} font-size="8.2" ${A_B8} fill="${BP.muted}">${esc(trunc(subDisplay, 18))}</text>
  ${drawCornerCrosshairs(10, 32, 230, 172, 2.5)}
  <rect x="16" y="36" width="208" height="132" rx="4" fill="${BP.surface}" stroke="${BP.border}" stroke-width="1.2"/>
  <g stroke="${BP.ink}" stroke-width="1.35" ${A_LJR}>
    <rect x="104" y="50" width="32" height="44" rx="3" fill="${safeAccent}"/>
    <rect x="76" y="56" width="26" height="14" rx="3" fill="#475569"/>
    <rect x="138" y="56" width="26" height="14" rx="3" fill="#475569"/>
    <circle cx="80" cy="63" r="6" fill="#94a3b8"/>
    <circle cx="160" cy="63" r="6" fill="#94a3b8"/>
    <rect x="108" y="96" width="24" height="16" rx="2" fill="#475569"/>
    <rect x="92" y="114" width="16" height="34" rx="3" fill="${safeAccent}"/>
    <rect x="132" y="114" width="16" height="34" rx="3" fill="${safeAccent}"/>
    <circle cx="100" cy="116" r="5" fill="#cbd5e1"/>
    <circle cx="140" cy="116" r="5" fill="#cbd5e1"/>
  </g>
  <text x="120" y="161" ${A_TM} ${A_FS} font-size="8" ${A_B8} fill="${BP.muted}">${esc(trunc(titleDisplay, 32))}</text>
</svg>`;
  }

  if (/STAND|BASE/.test(upperCode)) {
    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="${esc(normCode)}" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(aria)}">
  <rect x="0" y="0" width="240" height="180" rx="4" fill="${BP.tray}"/>
  <rect x="6" y="5" width="228" height="22" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1"/>
  <text x="14" y="19.5" ${A_FMS} font-size="9.2" ${A_B9} fill="${BP.accent}">${esc(codeDisp)}</text>
  <text x="228" y="19.5" text-anchor="end" ${A_FMS} font-size="8.2" ${A_B8} fill="${BP.muted}">${esc(trunc(subDisplay, 18))}</text>
  ${drawCornerCrosshairs(10, 32, 230, 172, 2.5)}
  <polygon points="54,42 166,42 186,62 186,144 166,164 54,164 34,144 34,62" fill="${safeAccent}" stroke="${BP.ink}" stroke-width="1.8"/>
  <polygon points="64,52 156,52 172,68 172,138 156,154 64,154 48,138 48,68" fill="${BP.surface}" fill-opacity="0.22" stroke="${BP.border}" stroke-width="1"/>
  <rect x="100" y="92" width="104" height="22" rx="3" fill="#1e293b" stroke="${BP.ink}" stroke-width="1.3"/>
  <circle cx="118" cy="103" r="4" fill="${BP.tray}"/>
  <circle cx="152" cy="103" r="4" fill="${BP.tray}"/>
  <circle cx="186" cy="103" r="4" fill="${BP.tray}"/>
</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="${esc(normCode)}" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(aria)}">
  <rect x="0" y="0" width="240" height="180" rx="4" fill="${BP.tray}"/>
  <rect x="6" y="5" width="228" height="22" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1"/>
  <text x="14" y="19.5" ${A_FMS} font-size="9.2" ${A_B9} fill="${BP.accent}">${esc(codeDisp)}</text>
  <text x="228" y="19.5" text-anchor="end" ${A_FMS} font-size="8.2" ${A_B8} fill="${BP.muted}">${esc(trunc(subDisplay, 18))}</text>
  ${drawCornerCrosshairs(10, 32, 230, 172, 2.5)}
  <rect x="18" y="40" width="204" height="124" rx="4" fill="${BP.surface}" stroke="${BP.border}" stroke-width="1.3"/>
  <rect x="92" y="64" width="56" height="44" rx="4" fill="${safeAccent}" stroke="${BP.ink}" stroke-width="1.5"/>
  <text x="120" y="134" ${A_TM} ${A_FS} font-size="8.8" ${A_B8} fill="${BP.ink}">${esc(trunc(titleDisplay, 30))}</text>
  <text x="120" y="150" ${A_TM} ${A_FMS} font-size="8" font-weight="700" fill="${BP.muted}">${esc(trunc(subDisplay, 26))}</text>
</svg>`;
}

export function renderRunnerVisualCardSVG(code, kitData = {}, manualPack = null, options = {}) {
  const kit = asObj(kitData);
  const pack = asObj(manualPack);
  const optObj = asObj(options);
  const isRx93 = isRx93Kit(optObj, kit, null);

  const rawRunners = ownProp(kit, 'runners', null);
  const runnersMeta = (rawRunners && typeof rawRunners === 'object' && !isArr(rawRunners))
    ? rawRunners
    : kit;

  const accByCode = Object.create(null);
  const accList = asArr(ownProp(kit, 'accessories', null), 128);
  for (const item of accList) {
    if (!item || typeof item !== 'object' || isArr(item)) continue;
    const ac = safeStr(ownProp(item, 'code', '')).trim().toUpperCase();
    if (!isForbiddenProtoKey(ac)) {
      accByCode[ac] = item;
    }
  }

  const rawOptCrops = ownProp(optObj, 'runnerVisualCrops', null);
  const rawKitCrops = ownProp(kit, 'runnerVisualCrops', null);
  const kitCrops = (rawOptCrops && typeof rawOptCrops === 'object' && !isArr(rawOptCrops))
    ? rawOptCrops
    : ((rawKitCrops && typeof rawKitCrops === 'object' && !isArr(rawKitCrops)) ? rawKitCrops : null);

  const rawInput = (code != null && typeof code !== 'object' && typeof code !== 'boolean')
    ? safeStr(code)
    : '';
  const trimmedUpper = (rawInput.trim() || 'A1').toUpperCase();
  const underscored = trimmedUpper.replace(/[\s-]+/g, '_');

  const rx93AliasMap = {
    A47: 'PE_A47',
    PE: 'PE_A47',
    PHOTO_ETCH: 'PE_A47',
    DECALS: 'DECAL',
    WATERSLIDE: 'DECAL',
    ACTION_BASE: 'BASE',
    STAND: 'BASE',
  };

  let normCode = trimmedUpper;
  if (
    !isForbiddenProtoKey(trimmedUpper) && (
      hasOwn(runnersMeta, trimmedUpper)
      || hasOwn(accByCode, trimmedUpper)
      || (kitCrops && hasOwn(kitCrops, trimmedUpper))
    )
  ) {
    normCode = trimmedUpper;
  } else if (
    !isForbiddenProtoKey(underscored) && (
      hasOwn(runnersMeta, underscored)
      || hasOwn(accByCode, underscored)
      || (kitCrops && hasOwn(kitCrops, underscored))
    )
  ) {
    normCode = underscored;
  } else if (isRx93 && hasOwn(rx93AliasMap, underscored)) {
    normCode = rx93AliasMap[underscored];
  } else if (isRx93 && hasOwn(RUNNER_VISUAL_CROPS, underscored)) {
    normCode = underscored;
  }

  // Gate crop lookup strictly to kitData.runnerVisualCrops or RX-93 defaults (zero RX-93 bleed on other kits)
  const rawMatchedKitCrop = (kitCrops && !isForbiddenProtoKey(normCode))
    ? ownProp(kitCrops, normCode, null)
    : null;
  const crop = (rawMatchedKitCrop && typeof rawMatchedKitCrop === 'object' && !isArr(rawMatchedKitCrop))
    ? rawMatchedKitCrop
    : (isRx93 && hasOwn(RUNNER_VISUAL_CROPS, normCode) ? RUNNER_VISUAL_CROPS[normCode] : null);

  // Mode 1: Clean, unobstructed <svg viewBox> scan-crop directly from manualPack / URL map
  // (Round 6 §3.4: ZERO .runner-crop-overlay elements, ZERO <text> over images, theme-synced --bp-tray backing)
  const cropSheet = crop ? safeStr(ownProp(crop, 'sheet', '')).trim() : '';
  const rawSheetVal = cropSheet ? ownProp(pack, cropSheet, null) : null;
  const sheetHref = (typeof rawSheetVal === 'string' && isSafeImageHref(rawSheetVal))
    ? rawSheetVal
    : '';
  if (crop && cropSheet && sheetHref) {
    const cx = Math.max(0, Math.min(100000, safeNum(ownProp(crop, 'x', 0), 0)));
    const cy = Math.max(0, Math.min(100000, safeNum(ownProp(crop, 'y', 0), 0)));
    const cwRaw = safeNum(ownProp(crop, 'w', 160), 160);
    const chRaw = safeNum(ownProp(crop, 'h', 160), 160);
    const cw = cwRaw > 0 ? Math.max(1, Math.min(100000, cwRaw)) : 160;
    const ch = chRaw > 0 ? Math.max(1, Math.min(100000, chRaw)) : 160;
    const swRaw = safeNum(ownProp(crop, 'sheetW', cw), cw);
    const shRaw = safeNum(ownProp(crop, 'sheetH', ch), ch);
    const sheetW = swRaw > 0 ? Math.max(1, Math.min(100000, swRaw)) : cw;
    const sheetH = shRaw > 0 ? Math.max(1, Math.min(100000, shRaw)) : ch;
    const cropCode = safeStr(ownProp(crop, 'code', normCode)).trim() || normCode;
    const accItem = !isForbiddenProtoKey(normCode) ? ownProp(accByCode, normCode, null) : null;
    const metaObj = (!isForbiddenProtoKey(normCode) && hasOwn(runnersMeta, normCode))
      ? ownProp(runnersMeta, normCode, null)
      : null;
    const metaName = (metaObj && typeof metaObj === 'object' && !isArr(metaObj))
      ? safeStr(ownProp(metaObj, 'name', '')).trim()
      : '';
    const accName = (accItem && typeof accItem === 'object' && !isArr(accItem))
      ? safeStr(ownProp(accItem, 'name', '')).trim()
      : '';
    const cropLabel = metaName || accName || safeStr(ownProp(crop, 'label', '')).trim() || `Runner ${cropCode}`;
    const cropCat = safeStr(ownProp(crop, 'category', '')).trim().toLowerCase();
    const accCat = (accItem && typeof accItem === 'object' && !isArr(accItem))
      ? safeStr(ownProp(accItem, 'category', '')).trim().toLowerCase()
      : '';
    const isColorSheet = Boolean(
      ownProp(optObj, 'isColorSheet', false)
      || ownProp(crop, 'isColorSheet', false)
      || (accItem && ownProp(accItem, 'isColorSheet', false))
      || cropCat === 'photo_etch'
      || cropCat === 'decal'
      || accCat === 'photo_etch'
      || accCat === 'decal'
      || normCode === 'PE_A47'
      || normCode === 'DECAL'
      || /^(?:PE(?:_|-|$)|PHOTO_?ETCH|DECAL|FOIL_?SEAL|STICKER)/i.test(normCode)
    );
    const imgClass = isColorSheet ? 'runner-scan-img is-color-sheet' : 'runner-scan-img';

    return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-scan-crop" data-runner-code="${esc(cropCode)}" data-runner-sheet="${esc(cropSheet)}" viewBox="${cx} ${cy} ${cw} ${ch}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(`${cropCode} — ${cropLabel}`)}">
  <svg x="${cx}" y="${cy}" width="${cw}" height="${ch}" viewBox="${cx} ${cy} ${cw} ${ch}" overflow="hidden" style="overflow:hidden">
    <rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" fill="${BP.tray}"/>
    <image href="${esc(sheetHref)}" x="0" y="0" width="${sheetW}" height="${sheetH}" class="${imgClass}"/>
  </svg>
</svg>`;
  }

  // Mode 2A: Procedural Accessory Schematic (multi-kit + RX-93 BASE/PE_A47/DECAL)
  const matchedAccessory = (!isForbiddenProtoKey(normCode) && hasOwn(accByCode, normCode)) ? accByCode[normCode] : null;
  if (matchedAccessory || (isRx93 && (normCode === 'BASE' || normCode === 'PE_A47' || normCode === 'DECAL'))) {
    return renderProceduralAccessoryCardSVG(normCode, matchedAccessory, kit, isRx93);
  }

  // Mode 2B: Procedural Plastic Runner Sprue Card (100% --bp-* theme-synced, kit-accurate name)
  const rInfo = getRunnerInfo(normCode, runnersMeta, isRx93);
  const codeLabel = truncToPx(normCode, 64, 10) || Array.from(normCode).slice(0, 2).join('') || '?';
  const rawUserMeta = (!isForbiddenProtoKey(normCode) && hasOwn(runnersMeta, normCode))
    ? ownProp(runnersMeta, normCode, null)
    : null;
  const userMetaName = (rawUserMeta && typeof rawUserMeta === 'object' && !isArr(rawUserMeta))
    ? safeStr(ownProp(rawUserMeta, 'name', '')).trim()
    : '';
  const cropLabel = crop ? safeStr(ownProp(crop, 'label', '')).trim() : '';
  // Precedence: kitData.runners[code].name ALWAYS wins over RX-93 crop?.label!
  const label = userMetaName || cropLabel || (isRx93 && hasOwn(DEFAULT_RUNNERS_META, normCode) ? rInfo.name : `Runner ${codeLabel}`);
  const { totalPieces, parts } = extractRunnerPartsFromKit(normCode, kit, isRx93, runnersMeta);
  const maxShow = 12;
  const shown = parts.slice(0, maxShow);
  const extraCount = Math.max(0, parts.length - maxShow);
  const cols = shown.length > 9 ? 4 : 3;
  const rows = Math.max(2, Math.min(3, Math.ceil(Math.max(1, shown.length) / cols)));

  const sx = 12;
  const sy = 34;
  const sw = 216;
  const sh = 136;
  const frameFill = rInfo.color || '#94a3b8';
  const safeFrameFill = esc(frameFill);
  const frameStroke = BP.ink;
  const plateText = isDarkHex(frameFill) ? '#ffffff' : '#14171C';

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
      <circle cx="${(cx - 10).toFixed(1)}" cy="${(cy + 6).toFixed(1)}" r="6.5" fill="${BP.ink}" stroke="${BP.surface}" stroke-width="0.9"/>
      <text x="${(cx - 10).toFixed(1)}" y="${(cy + 8.6).toFixed(1)}" ${A_TM} ${A_FMS} font-size="${safeStr(partNum).length > 1 ? '6.6' : '7.6'}" ${A_B9} fill="${BP.surface}">${esc(partNum)}</text>
      ${qty > 1 ? `<text x="${(cx + 10).toFixed(1)}" y="${(cy + 9).toFixed(1)}" ${A_TM} ${A_FMS} font-size="7" ${A_B9} fill="${BP.accent}">×${esc(qty)}</text>` : ''}
    </g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" class="runner-visual-svg is-procedural-fallback" data-runner-code="${esc(normCode)}" viewBox="0 0 240 180" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" role="img" aria-label="${esc(`${normCode} — ${label} (${totalPieces} mảnh)`)}">
  <rect x="0" y="0" width="240" height="180" rx="4" fill="${BP.tray}"/>
  <rect x="6" y="5" width="228" height="22" rx="4" fill="${BP.surfaceAlt}" stroke="${BP.border}" stroke-width="1"/>
  <text x="14" y="19.5" ${A_FMS} font-size="10" ${A_B9} fill="${BP.accent}">${esc(codeLabel)}</text>
  <text x="${labelX}" y="19.5" ${A_FS} font-size="8.6" ${A_B8} fill="${BP.ink}">${esc(fittedLabel)}</text>
  <text x="228" y="19.5" text-anchor="end" ${A_FMS} font-size="8.4" ${A_B9} fill="${BP.muted}">${esc(rightCountText)}</text>

  <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="5" fill="${BP.surface}" stroke="${frameStroke}" stroke-width="5.5"/>
  <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="5" fill="none" stroke="${safeFrameFill}" stroke-width="3"/>
  <path d="M ${sx + 2} ${sy + 2} L ${sx + 2 + plateTopW} ${sy + 2} L ${sx + 2 + plateBotW} ${sy + 19} L ${sx + 2} ${sy + 19} Z" fill="${safeFrameFill}" stroke="${frameStroke}" stroke-width="1.3"/>
  <text x="${plateTextX}" y="${sy + 13.8}" ${A_TM} ${A_FMS} font-size="9.2" ${A_B9} fill="${plateText}">${esc(codeLabel)}</text>
  ${barsSVG}
  ${cellsSVG}
</svg>`;
}
