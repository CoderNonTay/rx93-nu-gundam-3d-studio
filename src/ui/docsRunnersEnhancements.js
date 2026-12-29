/**
 * RX-93 ν Gundam — 3D Studio (Round 5 / R5-M3)
 * Blueprint (Sách 2D / Sách Gốc) & 37 Runner Gallery pure UI helpers.
 *
 * Designed for zero-dependency integration into src/client.js by Agent 4:
 * - Emits diacritic-safe .pdf-toc-label + full `title` tooltips on all 98 Sách 2D
 *   and 37 Sách Gốc sidebar TOC items (fixing mid-word hard clipping).
 * - Emits icon-only top-right .runner-zoom-pill (0px overlap on card A8 & all 40 cards,
 *   always measurable for E2E F10 bounds).
 * - Audits Vietnamese NFC diacritics (verifying canonical 'Bìa Kit Màu' U+00EC and
 *   guarding against ASCII 'Bia Kit' regressions).
 */

export const CANONICAL_COVER_TITLE =
  "B\u00ECa Kit M\u00E0u \u2014 Farmer's Creation 1/100 RX-93 Double Fin Funnel";

export const DEFAULT_ZOOM_ICON_SVG =
  '<svg class="ic ic-sm" aria-hidden="true"><use href="#ic-zoom"/></svg>';

export function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Render a single Sách 2D outline button (cover, 96 steps, or #97 Master Decal).
 * Guarantees .pdf-toc-label truncation inside .pdf-toc-left and a full `title` tooltip.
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
 * Render a single Sách Gốc outline button (all 37 scanned pages, including Page 01 'Bìa Kit Màu').
 * Guarantees .pdf-toc-label truncation inside .pdf-toc-left and a full `title` tooltip.
 */
export function renderOrigTocItemHTML({
  targetId,
  pageNum,
  titleText,
  firstStepText = '',
  isActive = false,
  extraClass = ''
} = {}) {
  const pageCode = String(pageNum ?? '').padStart(2, '0');
  const titleStr = String(titleText ?? '');
  const stepStr = String(firstStepText ?? '');

  const resolvedTitle = stepStr
    ? `Trang ${pageCode} — ${titleStr} (Bước ${stepStr})`
    : `Trang ${pageCode} — ${titleStr}`;

  const classList = [
    'pdf-toc-item',
    isActive ? 'is-active' : '',
    extraClass ? String(extraClass).trim() : ''
  ]
    .filter(Boolean)
    .join(' ');

  return (
    `<button type="button" class="${escapeHtml(classList)}" data-orig-target="${escapeHtml(targetId ?? '')}" title="${escapeHtml(resolvedTitle)}">` +
    `<span class="pdf-toc-left">` +
    `<span class="pdf-toc-code">${escapeHtml(pageCode)}</span>` +
    `<span class="pdf-toc-label">${escapeHtml(titleStr)}</span>` +
    `</span>` +
    `<span class="pdf-toc-pg">${escapeHtml(stepStr)}</span>` +
    `</button>`
  );
}

/**
 * Render the compact icon-only magnifying glass badge placed at top-right (6px, 6px)
 * of .runner-card-visual. Contains ZERO visible text ("Soi kỹ" lives on parent button's
 * title & aria-label) so card A8's bottom-right SVG badge has 0px overlap.
 */
export function renderRunnerZoomPillHTML(zoomIconSvg = DEFAULT_ZOOM_ICON_SVG) {
  const raw = typeof zoomIconSvg === 'string' ? zoomIconSvg.trim() : '';
  const iconMarkup = raw.startsWith('<svg') && raw.includes('</svg>')
    ? raw
    : DEFAULT_ZOOM_ICON_SVG;
  return `<span class="runner-zoom-pill" aria-hidden="true">${iconMarkup}</span>`;
}

/**
 * Build consistent accessible title & aria-label text for the parent .runner-card-visual button.
 */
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

/**
 * Audit Vietnamese UI strings for:
 * 1. Canonical NFC 'Bìa Kit Màu' (U+00EC) spelling,
 * 2. Zero ASCII diacritic regressions ('Bia Kit', 'Sach 2D', 'Sach Goc', 'Xuong 3D'),
 * 3. Unicode NFC normalization (no decomposed combining marks that clip vertically),
 * 4. Stray untranslated CJK text (distinguishing intentional L/R manual glyphs 左/右).
 */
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

/**
 * Frozen UI integration contract for #tab-runners (Agent 4 merge reference).
 */
export const RUNNER_UNIFIED_HEADER_SPEC = Object.freeze({
  containerClass: 'runner-toolbar-unified',
  topRowClass: 'runner-toolbar-top-row',
  preservedIds: Object.freeze([
    'runnerInspectSummary',
    'runnerRetiredSummary',
    'runnerInspectProgressFill',
    'runnerPhaseFilter',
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
    backgroundHex: '#E6E9EF',
    token: 'var(--runner-tray)',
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
    restingOpacity: 0.48,
    hoverOpacity: 1,
    neverDisplayNone: true,
    iconOnly: true
  }),
  inspectedAccentHex: '#10B981'
});
