/**
 * Mecha Studio — Multi-Kit Hangar Catalog Controller (`/`)
 * Pure browser-safe ESM (zero Node built-in dependencies, zero hardcoded kit data).
 * Supports Bento Split Showcase (Featured Kit left + Multi-Brand Grid right),
 * live search, manufacturer & scale filtering, XSS-safe rendering, personal progress
 * summaries (localStorage + Cloud sessions), and crisp procedural SVG mecha previews.
 */

import { readKitLocalProgressSummary } from '../kitLoader.js';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_COVER_RE = /^\/(?!\/)[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g|svg|avif)$/i;
const PROTO_FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHexColor(hex, fallback = '#E5482B') {
  const safeFallback =
    typeof fallback === 'string' && HEX_COLOR_RE.test(fallback.trim())
      ? fallback.trim()
      : '#E5482B';
  if (typeof hex !== 'string') return safeFallback;
  const trimmed = hex.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : safeFallback;
}

export function isSafeCoverUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (
    !trimmed ||
    trimmed.length > 256 ||
    trimmed.includes('..') ||
    trimmed.includes('//') ||
    trimmed.includes('%') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    /\s/.test(trimmed)
  ) {
    return false;
  }
  return SAFE_COVER_RE.test(trimmed);
}

function formatViNumber(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0';
  return Math.round(num).toLocaleString('vi-VN');
}

function getBlueprintSilhouettePaths(kitId, accent) {
  switch (kitId) {
    case 'rx78-beyond-global':
      // Classic RX-78-2 V-Fin + Twin Saber Pack + Cross Shield schematic
      return `
        <g stroke="var(--bp-ink)" stroke-width="1.4" fill="var(--bp-surface)">
          <polygon points="160,24 146,44 174,44"/>
          <path d="M160,34 L124,20 M160,34 L196,20" stroke="${accent}" stroke-width="2" fill="none"/>
          <rect x="136" y="48" width="48" height="36" rx="2"/>
          <rect x="114" y="50" width="18" height="22" rx="2"/>
          <rect x="188" y="50" width="18" height="22" rx="2"/>
          <rect x="142" y="88" width="36" height="14" rx="2"/>
          <rect x="138" y="106" width="16" height="26" rx="2"/>
          <rect x="166" y="106" width="16" height="26" rx="2"/>
          <path d="M214,48 L244,48 L244,96 L229,112 L214,96 Z" fill="var(--bp-surface-alt)"/>
          <path d="M229,60 L229,94 M220,76 L238,76" stroke="${accent}" stroke-width="1.8"/>
        </g>`;
    case 'mnq-xh05-aobing':
      // Dragon Mecha swept crystalline wings + halberd silhouette
      return `
        <g stroke="var(--bp-ink)" stroke-width="1.4" fill="var(--bp-surface)">
          <path d="M134,54 L70,24 L94,64 L66,86 L124,78 Z" fill="var(--bp-surface-alt)"/>
          <path d="M186,54 L250,24 L226,64 L254,86 L196,78 Z" fill="var(--bp-surface-alt)"/>
          <path d="M84,36 L128,58 M236,36 L192,58" stroke="${accent}" stroke-width="2"/>
          <polygon points="160,22 148,44 172,44"/>
          <polygon points="136,48 184,48 176,86 144,86"/>
          <rect x="140" y="92" width="15" height="38" rx="2"/>
          <rect x="165" y="92" width="15" height="38" rx="2"/>
          <line x1="258" y1="22" x2="246" y2="128" stroke="${accent}" stroke-width="2"/>
        </g>`;
    case 'inera-ruling-type01':
      // Heavy Assault Twin Shoulder Railguns schematic
      return `
        <g stroke="var(--bp-ink)" stroke-width="1.4" fill="var(--bp-surface)">
          <rect x="78" y="34" width="54" height="14" rx="2" fill="var(--bp-surface-alt)"/>
          <rect x="188" y="34" width="54" height="14" rx="2" fill="var(--bp-surface-alt)"/>
          <line x1="72" y1="41" x2="132" y2="41" stroke="${accent}" stroke-width="2"/>
          <line x1="188" y1="41" x2="248" y2="41" stroke="${accent}" stroke-width="2"/>
          <rect x="146" y="28" width="28" height="20" rx="2"/>
          <polygon points="130,52 190,52 182,92 138,92"/>
          <rect x="110" y="54" width="16" height="34" rx="2"/>
          <rect x="194" y="54" width="16" height="34" rx="2"/>
          <rect x="136" y="96" width="18" height="34" rx="2"/>
          <rect x="166" y="96" width="18" height="34" rx="2"/>
        </g>`;
    case 'snaa-yr04-lancelot':
      // Knight crest + Arondight blade + kite shield schematic
      return `
        <g stroke="var(--bp-ink)" stroke-width="1.4" fill="var(--bp-surface)">
          <polygon points="160,20 148,44 172,44"/>
          <line x1="160" y1="16" x2="160" y2="38" stroke="${accent}" stroke-width="2.2"/>
          <polygon points="134,48 186,48 178,86 142,86"/>
          <polygon points="110,50 132,46 126,74 112,72"/>
          <polygon points="210,50 188,46 194,74 208,72"/>
          <path d="M222,48 L248,54 L242,102 L222,116 L208,98 Z" fill="var(--bp-surface-alt)"/>
          <path d="M90,26 L98,26 L96,122 L92,122 Z" fill="var(--bp-surface-alt)" stroke="${accent}" stroke-width="1.6"/>
          <rect x="140" y="92" width="15" height="38" rx="2"/>
          <rect x="165" y="92" width="15" height="38" rx="2"/>
        </g>`;
    case 'koto-fa001-stylet-xf3':
      // Swept Aero Fighter Wings + Smart Gatling schematic
      return `
        <g stroke="var(--bp-ink)" stroke-width="1.4" fill="var(--bp-surface)">
          <polygon points="132,56 64,40 82,74 130,74" fill="var(--bp-surface-alt)"/>
          <polygon points="188,56 256,40 238,74 190,74" fill="var(--bp-surface-alt)"/>
          <line x1="74" y1="48" x2="128" y2="62" stroke="${accent}" stroke-width="2"/>
          <line x1="246" y1="48" x2="192" y2="62" stroke="${accent}" stroke-width="2"/>
          <polygon points="160,24 148,46 172,46"/>
          <rect x="138" y="48" width="44" height="36" rx="2"/>
          <rect x="140" y="90" width="14" height="38" rx="2"/>
          <rect x="166" y="90" width="14" height="38" rx="2"/>
          <rect x="206" y="78" width="42" height="10" rx="2" stroke="${accent}"/>
        </g>`;
    default:
      // Generic CAD Mecha Blueprint fallback for any future JSON kit
      return `
        <g stroke="var(--bp-ink)" stroke-width="1.4" fill="var(--bp-surface)">
          <rect x="146" y="26" width="28" height="20" rx="2"/>
          <rect x="132" y="50" width="56" height="38" rx="2"/>
          <rect x="110" y="52" width="18" height="30" rx="2" fill="var(--bp-surface-alt)"/>
          <rect x="192" y="52" width="18" height="30" rx="2" fill="var(--bp-surface-alt)"/>
          <rect x="138" y="94" width="16" height="34" rx="2"/>
          <rect x="166" y="94" width="16" height="34" rx="2"/>
          <line x1="132" y1="68" x2="188" y2="68" stroke="${accent}" stroke-width="1.8"/>
        </g>`;
  }
}

/**
 * Generates a crisp dual-theme procedural blueprint SVG preview for kits with `cover: null`.
 * Uses strictly canonical `--bp-*` tokens so Light and Graphite Dark stay 100% synchronized.
 */
export function renderKitBlueprintPreviewSVG(kit = {}) {
  const accent = sanitizeHexColor(kit.accentColor, '#E5482B');
  const code = escapeHtml(kit.code || kit.id || 'MECHA');
  const scale = escapeHtml(kit.scale || '');
  const originGrade = escapeHtml([kit.origin, kit.grade].filter(Boolean).join(' • '));
  const label = escapeHtml(`${kit.brand || ''} ${kit.shortName || kit.name || code}`.trim());
  const silhouette = getBlueprintSilhouettePaths(kit.id, accent);

  return `<svg class="hangar-blueprint-svg" viewBox="0 0 320 148" role="img" aria-label="Bản vẽ kỹ thuật ${label}" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="320" height="148" fill="var(--bp-canvas, #F7F8FA)"/>
    <g stroke="var(--bp-grid, #D5D9E0)" stroke-width="0.7" opacity="0.75">
      <line x1="0" y1="37" x2="320" y2="37"/>
      <line x1="0" y1="74" x2="320" y2="74"/>
      <line x1="0" y1="111" x2="320" y2="111"/>
      <line x1="80" y1="0" x2="80" y2="148"/>
      <line x1="160" y1="0" x2="160" y2="148"/>
      <line x1="240" y1="0" x2="240" y2="148"/>
    </g>
    <circle cx="160" cy="74" r="46" fill="none" stroke="var(--bp-border, #B8C0CC)" stroke-width="0.9" stroke-dasharray="4 3"/>
    <path d="M10,6 V14 M6,10 H14 M310,6 V14 M306,10 H314 M10,134 V142 M6,138 H14 M310,134 V142 M306,138 H314" stroke="var(--bp-border, #B8C0CC)" stroke-width="1"/>
    ${silhouette}
    <rect x="12" y="16" width="4" height="14" fill="${accent}"/>
    <text x="22" y="27" fill="var(--bp-ink, #14171C)" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="700">${code}${scale ? ` // ${scale}` : ''}</text>
    <text x="306" y="136" text-anchor="end" fill="var(--bp-muted, #5C6574)" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">${originGrade}</text>
  </svg>`;
}

/**
 * Merges localStorage progress summary with optional authenticated Cloud session progress.
 */
export function resolveKitProgress(kit, sessionsByKitId = null, storage = undefined) {
  const total = Math.max(0, Number(kit?.totalSteps) || 0);
  const local = readKitLocalProgressSummary(kit?.id || '', total, storage);

  let done = local.completedCount;
  let inspectedRunnersCount = local.inspectedRunnersCount;
  let currentStep = local.currentStep;
  let hasCloud = false;

  if (
    sessionsByKitId &&
    typeof sessionsByKitId === 'object' &&
    typeof kit?.id === 'string' &&
    kit.id &&
    !PROTO_FORBIDDEN_KEYS.has(kit.id) &&
    Object.prototype.hasOwnProperty.call(sessionsByKitId, kit.id)
  ) {
    const cloudDoc = sessionsByKitId[kit.id];
    if (cloudDoc && typeof cloudDoc === 'object') {
      hasCloud = true;
      const cloudCompleted = Array.isArray(cloudDoc.completedSteps)
        ? new Set(cloudDoc.completedSteps.filter((s) => typeof s === 'string' && s.trim())).size
        : 0;
      if (cloudCompleted > done) {
        done = total > 0 ? Math.min(cloudCompleted, total) : cloudCompleted;
      }
      if (Array.isArray(cloudDoc.completedRunners)) {
        inspectedRunnersCount = Math.max(inspectedRunnersCount, cloudDoc.completedRunners.length);
      }
      if (!currentStep && typeof cloudDoc.currentStep === 'string') {
        currentStep = cloudDoc.currentStep;
      }
    }
  }

  const percent = total > 0 ? Math.min(100, Math.max(0, Math.round((done / total) * 100))) : 0;
  return {
    done,
    total,
    percent,
    hasCloud,
    inspectedRunnersCount,
    currentStep
  };
}

/**
 * Pure deterministic kit filtering helper (unit-testable across all 6+ kits).
 */
export function filterCatalogKits(kits = [], filters = {}) {
  const list = Array.isArray(kits) ? kits : [];
  const brand = String(filters.brand ?? 'all').trim();
  const scale = String(filters.scale ?? 'all').trim();
  const query = String(filters.query ?? filters.search ?? '').trim().toLowerCase();

  return list.filter((kit) => {
    if (!kit || typeof kit !== 'object') return false;
    if (brand && brand.toLowerCase() !== 'all') {
      if (String(kit.brand || '').trim().toLowerCase() !== brand.toLowerCase()) {
        return false;
      }
    }
    if (scale && scale.toLowerCase() !== 'all') {
      if (String(kit.scale || '').trim() !== scale) {
        return false;
      }
    }
    if (query) {
      const hay = [
        kit.id,
        kit.code,
        kit.name,
        kit.shortName,
        kit.brand,
        kit.origin,
        kit.scale,
        kit.grade,
        kit.summary,
        ...(Array.isArray(kit.tags) ? kit.tags : [])
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

/**
 * Renders the interior HTML of a single Hangar kit card (Featured or Grid).
 * Guarantees strictly 1 `[data-enter-kit]` CTA and strict XSS escaping on all fields.
 */
export function renderHangarCardInnerHTML(kit, progress, { featured = false } = {}) {
  const escId = escapeHtml(kit.id);
  const escBrand = escapeHtml(kit.brand);
  const escOrigin = escapeHtml(kit.origin);
  const escScale = escapeHtml(kit.scale);
  const escGrade = escapeHtml(kit.grade);
  const escCode = escapeHtml(kit.code);
  const escName = escapeHtml(featured ? (kit.name || kit.shortName) : (kit.shortName || kit.name));
  const escSummary = escapeHtml(kit.summary || '');
  const accent = sanitizeHexColor(kit.accentColor, '#E5482B');

  const done = Math.max(0, Math.floor(Number.isFinite(Number(progress?.done)) ? Number(progress.done) : 0));
  const total = Math.max(0, Math.floor(Number.isFinite(Number(progress?.total)) ? Number(progress.total) : (Number(kit.totalSteps) || 0)));
  const pct = Math.min(100, Math.max(0, Math.round(Number.isFinite(Number(progress?.percent)) ? Number(progress.percent) : 0)));

  const has3DModel = Boolean(kit.modelUrl);
  const modeBadgeHTML = has3DModel
    ? `<span class="hangar-mode-tag is-glb">3D GLB</span>`
    : `<span class="hangar-mode-tag is-2d-only">Chế độ 2D Only</span>`;

  let visualHTML = '';
  if (isSafeCoverUrl(kit.cover)) {
    const safeCover = escapeHtml(kit.cover.trim());
    visualHTML = `<div class="${featured ? 'hangar-featured-visual' : 'hangar-card-visual'} tech-crosshair-frame">
      <img class="hangar-cover-img" src="${safeCover}" alt="Ảnh bìa ${escName}" width="536" height="916" loading="eager" decoding="async">
    </div>`;
  } else {
    visualHTML = `<div class="${featured ? 'hangar-featured-visual' : 'hangar-card-visual'}">
      ${renderKitBlueprintPreviewSVG(kit)}
    </div>`;
  }

  return `
    <div class="hangar-card-meta-row">
      <span class="hangar-brand-origin" translate="no">
        <span>${escBrand}</span>
        ${escOrigin ? `<span class="hangar-origin-tag">${escOrigin}</span>` : ''}
      </span>
      <span class="hangar-scale-tag">${escScale}${escGrade ? ` ${escGrade}` : ''}</span>
    </div>

    ${visualHTML}

    <div class="hangar-card-head">
      <div class="hangar-card-code-row">
        <span class="hangar-card-code" translate="no">
          <span class="hangar-accent-bar" style="background-color:${accent}" aria-hidden="true"></span>
          <span>${escCode}</span>
        </span>
        ${modeBadgeHTML}
      </div>
      <h2 class="hangar-card-title">${escName}</h2>
      ${featured && escSummary ? `<p class="hangar-card-summary">${escSummary}</p>` : ''}
    </div>

    <div class="hangar-card-specs">
      <div class="hangar-spec-item">
        <span class="hangar-spec-val">${escapeHtml(kit.totalSteps)}</span>
        <span class="hangar-spec-lbl">Bước lắp</span>
      </div>
      <div class="hangar-spec-item">
        <span class="hangar-spec-val">${escapeHtml(kit.totalRunners)}</span>
        <span class="hangar-spec-lbl">Vỉ nhựa</span>
      </div>
      <div class="hangar-spec-item">
        <span class="hangar-spec-val">${escapeHtml(formatViNumber(kit.totalPieces))}</span>
        <span class="hangar-spec-lbl">Mảnh</span>
      </div>
    </div>

    <div class="hangar-kit-progress">
      <div class="hangar-progress-head">
        <span>Tiến độ</span>
        <strong>${done} / ${total} (${pct}%)</strong>
      </div>
      <div class="hangar-progress-track" aria-hidden="true">
        <div class="hangar-progress-fill ${pct >= 100 ? 'is-complete' : ''}" style="width:${pct}%"></div>
      </div>
    </div>

    <button type="button" class="hangar-cta" data-enter-kit="${escId}" data-primary-cta="${featured ? 'featured' : 'grid'}">
      <span>${has3DModel ? 'Vào Xưởng 3D' : 'Mở Sách 2D'}</span>
    </button>
  `;
}

/**
 * Interactive Hangar Catalog Controller bound to `#view-hangar`.
 */
export function createHangarCatalogController({
  rootEl,
  onEnterKit,
  onAuthClick,
  getCloudSessions
} = {}) {
  const noop = {
    setCatalog() {},
    refreshProgress() {},
    updateAuthState() {},
    resetFilters() {},
    getFilters: () => ({ brand: 'all', scale: 'all', query: '' }),
    destroy() {}
  };
  if (!rootEl) return noop;

  const elSearch = rootEl.querySelector('#hangarSearchInput');
  const elScale = rootEl.querySelector('#hangarScaleFilter');
  const elBrandFilters = rootEl.querySelector('#hangarBrandFilters');
  const elStats = rootEl.querySelector('#hangarCatalogStats');
  const elResultMeta = rootEl.querySelector('#hangarResultMeta');
  const elShowcase = rootEl.querySelector('#hangarShowcase');
  const elFeatured = rootEl.querySelector('#hangarFeaturedCard');
  const elGrid = rootEl.querySelector('#hangarKitGrid');
  const elAuthBtn = rootEl.querySelector('#btnHangarAuth');
  const elAuthLbl = rootEl.querySelector('#hangarAuthLabel');

  let allKits = [];
  const filters = {
    brand: 'all',
    scale: 'all',
    query: ''
  };

  function getSessionsMap() {
    if (typeof getCloudSessions !== 'function') return null;
    try {
      const info = getCloudSessions();
      return info && info.sessionsByKitId ? info.sessionsByKitId : null;
    } catch {
      return null;
    }
  }

  function renderTelemetryStats() {
    if (!elStats) return;
    const brandsCount = new Set(allKits.map((k) => k.brand).filter(Boolean)).size;
    const totalStepsAll = allKits.reduce((sum, k) => sum + (Number(k.totalSteps) || 0), 0);
    elStats.innerHTML = `
      <div class="hangar-stat-cell">
        <span class="hangar-stat-val">${allKits.length}</span>
        <span class="hangar-stat-lbl">Bộ kit</span>
      </div>
      <div class="hangar-stat-cell">
        <span class="hangar-stat-val">${brandsCount}</span>
        <span class="hangar-stat-lbl">Hãng sản xuất</span>
      </div>
      <div class="hangar-stat-cell">
        <span class="hangar-stat-val">${formatViNumber(totalStepsAll)}</span>
        <span class="hangar-stat-lbl">Bước 3D &amp; 2D</span>
      </div>
    `;
  }

  function renderBrandChips() {
    if (!elBrandFilters) return;
    const uniqueBrands = [];
    const seen = new Set();
    for (const k of allKits) {
      if (k.brand && !seen.has(k.brand)) {
        seen.add(k.brand);
        uniqueBrands.push(k.brand);
      }
    }

    const chips = [
      `<button type="button" class="hangar-filter-chip ${filters.brand === 'all' ? 'is-active' : ''}" data-brand-filter="all" aria-pressed="${filters.brand === 'all'}">Tất cả <span class="mono">(${allKits.length})</span></button>`,
      ...uniqueBrands.map((b) => {
        const active = filters.brand.toLowerCase() === b.toLowerCase();
        return `<button type="button" class="hangar-filter-chip ${active ? 'is-active' : ''}" data-brand-filter="${escapeHtml(b)}" aria-pressed="${active}" translate="no">${escapeHtml(b)}</button>`;
      })
    ];
    elBrandFilters.innerHTML = chips.join('');
  }

  function renderScaleOptions() {
    if (!elScale) return;
    const uniqueScales = Array.from(new Set(allKits.map((k) => k.scale).filter(Boolean))).sort();
    const curVal = filters.scale;
    elScale.innerHTML = [
      '<option value="all">Mọi tỷ lệ</option>',
      ...uniqueScales.map((sc) => `<option value="${escapeHtml(sc)}">Tỷ lệ ${escapeHtml(sc)}</option>`)
    ].join('');
    if (curVal === 'all' || uniqueScales.includes(curVal)) {
      elScale.value = curVal;
    } else {
      filters.scale = 'all';
      elScale.value = 'all';
    }
  }

  function renderCards() {
    if (!elGrid || !elFeatured || !elShowcase) return;
    const sessionsByKitId = getSessionsMap();
    const isFiltering =
      filters.brand !== 'all' ||
      filters.scale !== 'all' ||
      filters.query.trim() !== '';

    const matched = filterCatalogKits(allKits, filters);

    if (elResultMeta) {
      elResultMeta.textContent = isFiltering
        ? `${matched.length} / ${allKits.length} bộ kit khớp`
        : `${allKits.length} bộ kit sẵn sàng`;
    }

    if (!isFiltering && allKits.length > 0) {
      const featuredKit = allKits.find((k) => k.featured) || allKits[0];
      const gridKits = allKits.filter((k) => k.id !== featuredKit.id);

      elShowcase.classList.remove('is-filtering');
      elFeatured.hidden = false;
      elFeatured.setAttribute('data-kit-id', featuredKit.id);
      elFeatured.innerHTML = renderHangarCardInnerHTML(
        featuredKit,
        resolveKitProgress(featuredKit, sessionsByKitId),
        { featured: true }
      );

      elGrid.innerHTML = gridKits
        .map((kit) => {
          const prog = resolveKitProgress(kit, sessionsByKitId);
          return `<article class="hangar-kit-card" data-kit-id="${escapeHtml(kit.id)}">${renderHangarCardInnerHTML(kit, prog, { featured: false })}</article>`;
        })
        .join('');
      return;
    }

    // Filtered mode: hide dedicated featured column and show ALL matches cleanly in #hangarKitGrid
    elShowcase.classList.add('is-filtering');
    elFeatured.hidden = true;
    elFeatured.removeAttribute('data-kit-id');
    elFeatured.innerHTML = '';

    if (matched.length === 0) {
      elGrid.innerHTML = '';
      const emptyBox = document.createElement('div');
      emptyBox.className = 'hangar-empty-state';
      emptyBox.setAttribute('data-hangar-empty', '1');

      const title = document.createElement('h3');
      title.className = 'hangar-empty-title';
      title.textContent = 'Không tìm thấy bộ kit phù hợp';

      const desc = document.createElement('p');
      desc.className = 'hangar-empty-desc';
      const qRaw = filters.query.trim();
      desc.textContent = qRaw
        ? `Không có mô hình nào khớp với "${qRaw}" và bộ lọc hiện tại.`
        : 'Không có mô hình nào khớp với tổ hợp hãng sản xuất và tỷ lệ đang chọn.';

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'hangar-empty-reset';
      resetBtn.setAttribute('data-reset-hangar-filters', '1');
      resetBtn.textContent = 'Đặt lại bộ lọc';

      emptyBox.append(title, desc, resetBtn);
      elGrid.appendChild(emptyBox);
      return;
    }

    elGrid.innerHTML = matched
      .map((kit) => {
        const prog = resolveKitProgress(kit, sessionsByKitId);
        return `<article class="hangar-kit-card" data-kit-id="${escapeHtml(kit.id)}">${renderHangarCardInnerHTML(kit, prog, { featured: false })}</article>`;
      })
      .join('');
  }

  function syncBrandChipsActiveState() {
    if (!elBrandFilters) return;
    elBrandFilters.querySelectorAll('[data-brand-filter]').forEach((btn) => {
      const val = btn.getAttribute('data-brand-filter') || 'all';
      const active = val.toLowerCase() === filters.brand.toLowerCase();
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function resetFilters() {
    filters.brand = 'all';
    filters.scale = 'all';
    filters.query = '';
    if (elSearch) elSearch.value = '';
    if (elScale) elScale.value = 'all';
    syncBrandChipsActiveState();
    renderCards();
  }

  const onSearchInput = (e) => {
    filters.query = String(e.target?.value ?? '');
    renderCards();
  };

  const onScaleChange = (e) => {
    filters.scale = String(e.target?.value ?? 'all');
    renderCards();
  };

  const onRootClick = (e) => {
    const brandBtn = e.target.closest('[data-brand-filter]');
    if (brandBtn && elBrandFilters?.contains(brandBtn)) {
      filters.brand = brandBtn.getAttribute('data-brand-filter') || 'all';
      syncBrandChipsActiveState();
      renderCards();
      return;
    }
    const resetBtn = e.target.closest('[data-reset-hangar-filters]');
    if (resetBtn) {
      resetFilters();
      return;
    }
    const enterBtn = e.target.closest('[data-enter-kit]');
    if (enterBtn) {
      const kitId = enterBtn.getAttribute('data-enter-kit');
      if (kitId && typeof onEnterKit === 'function') {
        onEnterKit(kitId);
      }
    }
  };

  const onAuthButtonClick = () => {
    if (typeof onAuthClick === 'function') onAuthClick();
  };

  elSearch?.addEventListener('input', onSearchInput);
  elScale?.addEventListener('change', onScaleChange);
  rootEl.addEventListener('click', onRootClick);
  elAuthBtn?.addEventListener('click', onAuthButtonClick);

  return {
    setCatalog(indexData, { initialBrand = null } = {}) {
      allKits = Array.isArray(indexData?.kits) ? indexData.kits.slice() : [];
      if (typeof initialBrand === 'string' && initialBrand.trim()) {
        const matchedBrand = allKits.find(
          (k) => String(k.brand || '').toLowerCase() === initialBrand.trim().toLowerCase()
        );
        if (matchedBrand) {
          filters.brand = matchedBrand.brand;
        }
      }
      renderTelemetryStats();
      renderBrandChips();
      renderScaleOptions();
      renderCards();
    },
    refreshProgress() {
      if (allKits.length > 0) {
        renderCards();
      }
    },
    updateAuthState(user) {
      if (!elAuthBtn || !elAuthLbl) return;
      if (user) {
        const shortName = String(user.displayName || user.email || 'Cloud').split(/\s+/)[0];
        elAuthLbl.textContent = `${shortName} • Cloud`;
        elAuthBtn.classList.add('is-signed-in');
        elAuthBtn.setAttribute('aria-label', 'Tài khoản Google đã đăng nhập — bấm để đăng xuất');
      } else {
        elAuthLbl.textContent = 'Đăng nhập';
        elAuthBtn.classList.remove('is-signed-in');
        elAuthBtn.setAttribute('aria-label', 'Đăng nhập Google để đồng bộ tiến độ');
      }
    },
    resetFilters,
    getFilters() {
      return { ...filters };
    },
    destroy() {
      elSearch?.removeEventListener('input', onSearchInput);
      elScale?.removeEventListener('change', onScaleChange);
      rootEl.removeEventListener('click', onRootClick);
      elAuthBtn?.removeEventListener('click', onAuthButtonClick);
    }
  };
}
