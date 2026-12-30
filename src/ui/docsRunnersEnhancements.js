/**
 * Mecha Studio — Multi-Kit Sách 2D & Kho Vỉ Pure UI Helpers (Round 6)
 *
 * Pure browser-safe ESM helpers shared between src/client.js and unit tests:
 * - Diacritic-safe `.pdf-toc-label` + full `title` tooltips on Sách 2D sidebar items.
 * - Single unified `.step2d-part-tray` + checklist (`data-part-check`, zero `[data-cut-part]`, zero `+Hộp`).
 * - Kit-aware `renderStep2DDecalBannerHTML` (zero `#181` bleed across non-RX-93 kits).
 * - Multi-kit `buildKitRunnerCardsCatalog` & `buildDynamicRunnerQuickFilters` (zero `#runnerPhaseFilter`, zero RX-93 leaks).
 * - Icon-only top-right `.runner-zoom-pill` (`0px` overlap on `A8`, `F3`, and all cards).
 * - Vietnamese NFC diacritic audit helper (`auditVietnameseCopy`).
 */

import { sanitizeHexColor } from './hangarCatalog.js';

export { sanitizeHexColor };

const PROTO_FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasOwn(obj, key) {
  return Boolean(obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key));
}

function isForbiddenKey(key) {
  return typeof key !== 'string' || !key || PROTO_FORBIDDEN_KEYS.has(key);
}

const SAFE_SPRITE_ICON_SVG_RE =
  /^<svg\s+class="[a-z0-9 _-]{1,64}"(?:\s+aria-hidden="true")?>\s*<use\s+href="#ic-[a-z0-9-]{1,40}"\s*\/>\s*<\/svg>$/i;

export const CANONICAL_COVER_TITLE =
  "B\u00ECa Kit M\u00E0u \u2014 Farmer's Creation 1/100 RX-93 Double Fin Funnel";

export const DEFAULT_ZOOM_ICON_SVG =
  '<svg class="ic ic-sm" aria-hidden="true"><use href="#ic-zoom"/></svg>';

const CIRCLED_DIGITS = [
  '⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩',
  '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳',
  '㉑', '㉒', '㉓', '㉔', '㉕', '㉖', '㉗', '㉘', '㉙', '㉚',
  '㉛', '㉜', '㉝', '㉞', '㉟', '㊱', '㊲', '㊳', '㊴', '㊵'
];

export function circledNum(n) {
  const v = parseInt(String(n ?? '').replace(/[^\d]/g, ''), 10);
  return Number.isFinite(v) && v >= 0 && v < CIRCLED_DIGITS.length ? CIRCLED_DIGITS[v] : `(${n ?? ''})`;
}

export function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Render a single Sách 2D outline button (cover, steps, or Master Decal appendix).
 * Guarantees `.pdf-toc-label` truncation inside `.pdf-toc-left` and a full `title` tooltip.
 */
export function renderPdf2DTocItemHTML({
  targetId,
  codeText,
  labelText,
  badgeText = '',
  fullTitle,
  isDone = false,
  isActive = false,
  extraClass = '',
  chapter = null,
  isDecalDoneCounter = false
} = {}) {
  const safeTarget = escapeHtml(targetId ?? '');
  const safeCode = escapeHtml(codeText ?? '');
  const safeLabel = escapeHtml(labelText ?? '');
  const safeBadge = escapeHtml(badgeText ?? '');

  const resolvedTitle =
    fullTitle !== undefined && fullTitle !== null && String(fullTitle).trim() !== ''
      ? String(fullTitle)
      : [codeText, labelText].filter((v) => v !== undefined && v !== null && String(v).trim() !== '').join(' — ');

  const classList = [
    'pdf-toc-item',
    isActive ? 'is-active' : '',
    isDone ? 'is-done' : '',
    extraClass ? String(extraClass).trim() : ''
  ]
    .filter(Boolean)
    .join(' ');

  const chapterAttr =
    chapter !== null && chapter !== undefined && String(chapter).trim() !== ''
      ? ` data-toc-chapter="${escapeHtml(chapter)}"`
      : '';
  const badgeDataAttr = isDecalDoneCounter ? ' data-decal-done-count' : '';

  return (
    `<button type="button" class="${escapeHtml(classList)}" data-toc2d-target="${safeTarget}"${chapterAttr} title="${escapeHtml(resolvedTitle)}">` +
    `<span class="pdf-toc-left">` +
    `<span class="pdf-toc-code">${safeCode}</span>` +
    `<span class="pdf-toc-label">${safeLabel}</span>` +
    `</span>` +
    `<span class="pdf-toc-pg"${badgeDataAttr}>${safeBadge}</span>` +
    `</button>`
  );
}

/**
 * Render the single unified Part Tray + Checklist per Sách 2D step (`R6-F11`).
 * - Placed BELOW `.diagram-2d-box` so mobile `390x844` & `360x740` 2D SVG stays `y < 430px`.
 * - Uses `data-part-check` on `<input type="checkbox">` (NEVER `data-cut-part`!).
 * - Zero `+Hộp` strings, zero `.step2d-supply-strip` clutter.
 */
export function renderStep2DPartTrayHTML(wfStep, stObj, runnersMeta = {}, checkedPartSet = null) {
  const stepCode = stObj?.step || wfStep?.step || '1-1';
  const breakdown = Array.isArray(wfStep?.runnersBreakdown) ? wfStep.runnersBreakdown : [];
  const retireList = Array.isArray(wfStep?.retireRunners) ? wfStep.retireRunners : [];
  const isZeroPartCombine = !wfStep || wfStep.totalPcs === 0 || breakdown.length === 0;

  if (isZeroPartCombine) {
    return `<div class="step2d-part-tray is-combine-tray" data-part-tray="${escapeHtml(stepCode)}">
      <div class="part-tray-header">
        <span class="part-tray-heading">Khay chi tiết</span>
        <span class="part-tray-combine-note">Bước Hợp Thể • 0 mảnh cắt mới (ghép các cụm đã ráp)</span>
      </div>
    </div>`;
  }

  const itemsHTML = [];
  for (const rb of breakdown) {
    if (!rb || typeof rb !== 'object') continue;
    const rCode = String(rb.runner || '');
    if (isForbiddenKey(rCode)) continue;
    const metaEntry = hasOwn(runnersMeta, rCode) && runnersMeta[rCode] && typeof runnersMeta[rCode] === 'object'
      ? runnersMeta[rCode]
      : null;
    const hex = sanitizeHexColor(rb.color || metaEntry?.color, '#94A3B8');
    const parts = Array.isArray(rb.parts) ? rb.parts : [];
    for (const p of parts) {
      const num = String(p.num ?? '');
      if (!rCode || !num) continue;
      const qty = Number(p.qty) || 1;
      const partKey = `${stepCode}:${rCode}:${num}`;
      const isChecked = Boolean(checkedPartSet && checkedPartSet.has(partKey));
      itemsHTML.push(
        `<label class="part-tray-item ${isChecked ? 'is-checked' : ''}">` +
        `<input type="checkbox" class="part-tray-chk" data-part-check="${escapeHtml(partKey)}" ${isChecked ? 'checked' : ''}>` +
        `<span class="swatch-paper" style="background:${hex}"></span>` +
        `<span class="part-tray-code">${escapeHtml(rCode)}${escapeHtml(circledNum(num))}</span>` +
        (qty > 1 ? `<span class="part-tray-qty">×${escapeHtml(qty)}</span>` : '') +
        `</label>`
      );
    }
  }

  const retireNoteHTML = retireList.length > 0
    ? `<span class="part-tray-retire-note" data-retire-note="1">Cất vỉ sau bước này: ${escapeHtml(retireList.join(', '))}</span>`
    : '';

  return `<div class="step2d-part-tray" data-part-tray="${escapeHtml(stepCode)}">
    <div class="part-tray-header">
      <span class="part-tray-heading">Khay chi tiết • ${escapeHtml(wfStep.totalPcs)} mảnh (${escapeHtml(breakdown.length)} vỉ)</span>
      ${retireNoteHTML}
    </div>
    <div class="part-tray-grid">${itemsHTML.join('')}</div>
  </div>`;
}

/**
 * Kit-aware 3-mode Sách 2D decal callout banner (`step` | `none` | `batch_end`).
 * Uses strictly `kitData.internalDecalTraps` and `kitData.stepDecalNotes` (zero RX-93 bleed).
 * Note: emits `data-step-decal-banner`, NEVER duplicates SVG `data-internal-decal-warning="181"`.
 */
export function renderStep2DDecalBannerHTML(stObj, decalMode = 'step', kitData = null) {
  if (!stObj || decalMode === 'none') return '';
  const stepCode = stObj.step;
  if (isForbiddenKey(stepCode)) return '';

  if (decalMode === 'batch_end') {
    const traps = kitData && typeof kitData.internalDecalTraps === 'object' ? kitData.internalDecalTraps : null;
    const trap = traps && Object.prototype.hasOwnProperty.call(traps, stepCode) ? traps[stepCode] : null;
    if (!trap) return '';
    const cleanId = String(trap.decalId || stepCode).replace(/^#/, '');
    const warningText = String(trap.warning || '').trim();
    if (!warningText) return '';
    return `<div class="step2d-decal-banner is-internal-warning" data-step-decal-banner="${escapeHtml(cleanId)}">
      <svg class="ic ic-sm" aria-hidden="true"><use href="#ic-alert"/></svg>
      <span>${escapeHtml(warningText)}</span>
    </div>`;
  }

  const notesMap = kitData && typeof kitData.stepDecalNotes === 'object' ? kitData.stepDecalNotes : null;
  const note = notesMap && Object.prototype.hasOwnProperty.call(notesMap, stepCode) ? notesMap[stepCode] : null;
  if (!note) return '';
  return `<div class="step2d-decal-banner is-step-decal" data-step-decal-banner="${escapeHtml(stepCode)}">
    <svg class="ic ic-sm" aria-hidden="true"><use href="#ic-bolt"/></svg>
    <span>Decal: ${escapeHtml(note)}</span>
  </div>`;
}

/**
 * Builds the complete Kho Vỉ cards catalog dynamically for ANY multi-kit JSON (`runners` + `accessories`).
 * Works seamlessly for kits with or without `stationWorkflow` / `runnerVisualCrops` (zero RX-93 bleed).
 */
export function buildKitRunnerCardsCatalog(kitData, colorOverrides = null) {
  if (!kitData || typeof kitData !== 'object') return [];
  const runnersMap = kitData.runners && typeof kitData.runners === 'object' ? kitData.runners : {};
  const accessories = Array.isArray(kitData.accessories) ? kitData.accessories : [];
  const crops = kitData.runnerVisualCrops && typeof kitData.runnerVisualCrops === 'object'
    ? kitData.runnerVisualCrops
    : {};
  const wfSteps = Array.isArray(kitData.stepWorkflow?.steps) ? kitData.stepWorkflow.steps : [];
  const stations = Array.isArray(kitData.stationWorkflow?.stations) ? kitData.stationWorkflow.stations : [];
  const lifecycle = kitData.stationWorkflow?.runnerLifecycle || {};
  const sections = Array.isArray(kitData.sections) ? kitData.sections : [];

  // Recompute exact piece counts & orig pickups from steps (fallback to runner.pieceCount)
  const pieceCounts = Object.create(null);
  const origPickups = Object.create(null);
  for (const sec of sections) {
    for (const st of (sec.steps || [])) {
      const seenInStep = new Set();
      for (const part of (st.parts || [])) {
        const r = Array.isArray(part) ? part[0] : part?.runner;
        const qty = Number(Array.isArray(part) ? part[2] : part?.qty) || 1;
        if (isForbiddenKey(r) || !hasOwn(runnersMap, r)) continue;
        pieceCounts[r] = (pieceCounts[r] || 0) + qty;
        if (!seenInStep.has(r)) {
          seenInStep.add(r);
          origPickups[r] = (origPickups[r] || 0) + 1;
        }
      }
    }
  }

  // Map retire step & era dynamically from stepWorkflow.steps
  const retireInfo = Object.create(null);
  const partsByStepGroup = Object.create(null);
  for (const ws of wfSteps) {
    for (const r of (ws.retireRunners || [])) {
      if (isForbiddenKey(r)) continue;
      retireInfo[r] = { step: ws.step, era: ws.era };
    }
    for (const rb of (ws.runnersBreakdown || [])) {
      if (!rb || isForbiddenKey(rb.runner)) continue;
      if (!partsByStepGroup[rb.runner]) partsByStepGroup[rb.runner] = Object.create(null);
      const key = `Mục ${ws.secId} (${ws.step})`;
      if (!isForbiddenKey(key)) {
        partsByStepGroup[rb.runner][key] = {
          stationNumber: ws.seq,
          stationTitle: ws.title,
          phase: ws.era,
          source: rb.status || 'pick',
          isRetire: Boolean(rb.isRetire),
          items: (rb.parts || []).map((p) => `${rb.runner}(${p.num}) ×${p.qty} [${ws.step}]`)
        };
      }
    }
  }

  // Prefer station-level breakdown when stationWorkflow exists (RX-93)
  const partsByStation = Object.create(null);
  for (const stn of stations) {
    if (!stn || isForbiddenKey(stn.id)) continue;
    for (const rc of (stn.runnerCutList || [])) {
      if (!rc || isForbiddenKey(rc.runner)) continue;
      if (!partsByStation[rc.runner]) partsByStation[rc.runner] = Object.create(null);
      partsByStation[rc.runner][stn.id] = {
        stationNumber: stn.stationNumber,
        stationTitle: stn.title,
        phase: stn.phase,
        source: rc.source,
        isRetire: Boolean(rc.isRetire),
        items: (rc.cuts || []).map((c) => `${rc.runner}(${c.num}) ×${c.qty} [${c.step}]`)
      };
    }
  }

  const lastStepId = wfSteps.length > 0 ? wfSteps[wfSteps.length - 1].step : '1-1';
  const cards = [];

  for (const [code, meta] of Object.entries(runnersMap)) {
    if (isForbiddenKey(code) || !meta || typeof meta !== 'object') continue;
    const crop = hasOwn(crops, code) ? crops[code] : null;
    const lc = hasOwn(lifecycle, code) ? lifecycle[code] : null;
    const ret = retireInfo[code] || null;
    const totalPcs = Number.isFinite(pieceCounts[code]) && pieceCounts[code] > 0
      ? pieceCounts[code]
      : (Number(meta.pieceCount) || 0);
    const overrideHex = hasOwn(colorOverrides, code) ? colorOverrides[code] : null;
    const hex = sanitizeHexColor(overrideHex || meta.color, '#CBD5E1');

    cards.push({
      code,
      category: 'runner',
      name: meta.name || crop?.label || `Khung Runner ${code}`,
      color: hex,
      isHub: Boolean(meta.isHub ?? lc?.isHub),
      retirePhase: meta.retirePhase ?? lc?.retirePhase ?? ret?.era ?? 1,
      retireStationId: lc?.retireStationId || '',
      retireStepId: meta.retireStepId || ret?.step || lastStepId,
      pieceCount: totalPcs,
      pieceLabel: `${totalPcs} mảnh`,
      sheet: crop?.sheet || null,
      note: crop?.note || meta.note || '',
      label: crop?.label || meta.name || code,
      origPickups: origPickups[code] || meta.origPickups || 1,
      boxFetches: meta.boxFetches ?? lc?.boxFetches ?? 1,
      partsByStation: partsByStation[code] || partsByStepGroup[code] || Object.create(null)
    });
  }

  for (const acc of accessories) {
    if (!acc || isForbiddenKey(acc.code)) continue;
    const code = acc.code;
    const crop = hasOwn(crops, code) ? crops[code] : null;
    const count = Number(acc.pieceCount) || 1;
    cards.push({
      code,
      category: 'accessory',
      name: acc.name || crop?.label || code,
      color: sanitizeHexColor(acc.color, '#64748B'),
      isHub: false,
      retirePhase: 'accessory',
      retireStationId: '',
      retireStepId: acc.retireStepId || lastStepId,
      pieceCount: count,
      pieceLabel: acc.pieceLabel || `${count} phụ kiện`,
      firstStep: acc.firstStep || '1-1',
      sheet: crop?.sheet || acc.sheet || null,
      note: crop?.note || acc.note || '',
      label: crop?.label || acc.name || code,
      origPickups: acc.origPickups || 1,
      boxFetches: acc.boxFetches || 1,
      partsByStation: Object.create(null)
    });
  }

  return cards;
}

/**
 * Generates dynamic horizontal chip filter specs for `#runnerQuickFilters` from active kit data.
 * Contains ZERO hardcoded `Fin Funnel`, `G1–G6`, or `RX-93` labels!
 */
export function buildDynamicRunnerQuickFilters(kitData, runnerCards = []) {
  const cards = Array.isArray(runnerCards) ? runnerCards : [];
  const plasticCards = cards.filter((c) => c.category === 'runner');
  const accessoryCards = cards.filter((c) => c.category === 'accessory');
  const hubCards = plasticCards.filter((c) => c.isHub);

  const chips = [
    { key: 'all', label: `Tất cả (${cards.length})`, accentClass: '' },
    { key: 'runner', label: `${plasticCards.length} Vỉ Nhựa`, accentClass: '' }
  ];

  if (accessoryCards.length > 0) {
    chips.push({
      key: 'accessory',
      label: `${accessoryCards.length} Phụ Kiện`,
      accentClass: 'is-emerald'
    });
  }

  if (hubCards.length > 0) {
    chips.push({
      key: 'hub',
      label: `Kệ Thường Trực (${hubCards.length})`,
      accentClass: ''
    });
  }

  const eras = Array.isArray(kitData?.stepWorkflow?.eras) ? kitData.stepWorkflow.eras : [];
  for (const eraObj of eras) {
    const eraKey = String(eraObj.era);
    const hasEraRunners = plasticCards.some((c) => String(c.retirePhase) === eraKey);
    if (hasEraRunners) {
      chips.push({
        key: eraKey,
        label: `GĐ ${eraKey}`,
        accentClass: ''
      });
    }
  }

  return chips;
}

/**
 * Render the compact icon-only magnifying glass badge placed at top-right (6px, 6px)
 * of `.runner-card-visual`. Contains ZERO visible text so `A8`/`F3` have `0px` overlap.
 */
export function renderRunnerZoomPillHTML(zoomIconSvg = DEFAULT_ZOOM_ICON_SVG) {
  const raw = typeof zoomIconSvg === 'string' ? zoomIconSvg.trim() : '';
  const iconMarkup = raw.length <= 200 && SAFE_SPRITE_ICON_SVG_RE.test(raw)
    ? raw
    : DEFAULT_ZOOM_ICON_SVG;
  return `<span class="runner-zoom-pill" aria-hidden="true">${iconMarkup}</span>`;
}

export function buildRunnerVisualAccessibilityLabel(code, name = '') {
  const cleanCode = String(code ?? '').trim();
  const cleanName = String(name ?? '').trim();
  return cleanName ? `Soi kỹ ${cleanCode} — ${cleanName}` : `Soi kỹ ${cleanCode}`;
}

const ASCII_REGRESSION_PATTERNS = Object.freeze([
  { id: 'ascii_bia_kit', regex: /\bBia\s+Kit\b/i, expected: 'Bìa Kit' },
  { id: 'ascii_sach_2d', regex: /\bSach\s+2D\b/i, expected: 'Sách 2D' },
  { id: 'ascii_sach_goc', regex: /\bSach\s+Goc\b/i, expected: 'Sách Gốc' },
  { id: 'ascii_xuong_3d', regex: /\bXuong\s+3D\b/i, expected: 'Xưởng 3D' }
]);

const CJK_CHAR_RE = /[\u4E00-\u9FFF]/;
const INTENTIONAL_LR_GLYPHS_RE = /[左右]/g;

export function auditVietnameseCopy(input) {
  let entries = [];
  if (typeof input === 'string') {
    entries = [{ key: '0', value: input }];
  } else if (Array.isArray(input)) {
    entries = input.map((v, idx) => ({ key: String(idx), value: String(v ?? '') }));
  } else if (input && typeof input === 'object') {
    entries = Object.entries(input).map(([k, v]) => ({ key: String(k), value: String(v ?? '') }));
  }

  let hasCanonicalBiaKitMau = false;
  const asciiBiaKitRegressions = [];
  const nonNfcEntries = [];
  const cjkEntries = [];

  for (const { key, value } of entries) {
    if (value.includes('B\u00ECa Kit M\u00E0u')) {
      hasCanonicalBiaKitMau = true;
    }

    if (value !== value.normalize('NFC')) {
      nonNfcEntries.push({ key, value });
    }

    for (const rule of ASCII_REGRESSION_PATTERNS) {
      const m = value.match(rule.regex);
      if (m) {
        asciiBiaKitRegressions.push({
          key,
          rule: rule.id,
          matched: m[0],
          expected: rule.expected,
          value
        });
      }
    }

    if (CJK_CHAR_RE.test(value)) {
      const withoutLR = value.replace(INTENTIONAL_LR_GLYPHS_RE, '');
      if (CJK_CHAR_RE.test(withoutLR)) {
        cjkEntries.push({ key, value });
      }
    }
  }

  return {
    ok: asciiBiaKitRegressions.length === 0 && nonNfcEntries.length === 0,
    totalChecked: entries.length,
    hasCanonicalBiaKitMau,
    canonicalCoverTitle: CANONICAL_COVER_TITLE,
    asciiBiaKitRegressions,
    nonNfcEntries,
    cjkEntries
  };
}

export const RUNNER_UNIFIED_HEADER_SPEC = Object.freeze({
  containerClass: 'runner-toolbar-unified',
  topRowClass: 'runner-toolbar-top-row',
  preservedIds: Object.freeze([
    'runnerInspectSummary',
    'runnerRetiredSummary',
    'runnerInspectProgressFill',
    'runnerSearchInput',
    'runnerQuickFilters',
    'runnerPartSearchResults',
    'runnerCardsGrid'
  ]),
  gridColumns: Object.freeze({
    desktopMinWidthPx: 1120,
    desktopCols: 4,
    desktopGapPx: 16,
    tabletRangePx: [760, 1119],
    tabletCols: 3,
    tabletGapPx: 14,
    mobileMaxWidthPx: 759,
    mobileCols: 2,
    mobileGapPx: 10
  }),
  visualFrame: Object.freeze({
    lightHex: '#ECEFF3',
    darkHex: '#1A1F28',
    token: 'var(--bp-tray)',
    paddingPx: 12,
    desktopHeightPx: 162,
    mobileHeightPx: 120
  }),
  zoomPill: Object.freeze({
    position: 'top-right',
    topPx: 6,
    rightPx: 6,
    widthPx: 28,
    heightPx: 28,
    iconSizePx: 14,
    restingOpacity: 0.56,
    hoverOpacity: 1,
    neverDisplayNone: true,
    iconOnly: true
  }),
  inspectedAccentHex: '#16A34A'
});
