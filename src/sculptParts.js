import * as THREE from 'three';

/**
 * Parametric Sculpted Gunpla CAD Mesh Engine for:
 * Farmer's Creation (Fortune Meow GK Style) 1/100 MG RX-93 ν Gundam Double Fin Funnel
 *
 * Covers ALL 96 numbered manual steps (1-1 through 12-3) with:
 * - Official verified Farmer's Creation GK color palette (Pure Pearl White + Cool Resin Gray +
 *   Stealth Charcoal-Obsidian + Burnt Tangerine Orange-Gold + Crimson Red + Anodized Gunmetal + Chrome)
 * - Live All-Gray Bandai Prototype / Resin GK CAD toggle (`applyModelColorMode`)
 * - Heroic Katoki / Fortune Meow proportions: V-taper chest, proud swept pauldrons, bent athletic arms,
 *   splayed A-stance legs with towering knee spires & winged calves, massive razor-tapered GK shield,
 *   and towering Cathedral Angel-Wing 6+6 Double Fin Funnels
 * - Explicit Labeled Multi-Runner 3D Sprue Rack (`buildStepSprueFrame`) with high-contrast CanvasTexture
 *   runner code tags and pulsing amber-crimson 3D Nipper-Cut Rings
 * - Sequential micro-step staging (`seqOrder`: 1..4), `SECTION_WORKBENCH_CENTERS`, and `COMBINE_ANIMATIONS`
 */

// ============================================================================
// OFFICIAL VERIFIED FARMER'S CREATION GK COLOR PALETTE OVERRIDES
// ============================================================================
export const VERIFIED_RUNNER_OVERRIDES = {
  // Primary Pure Pearl White GK Main Armor (#e7ecf3 — calibrated so 3D bevels & chamfers catch studio gradients cleanly)
  A1: { color: '#e7ecf3', mat: 'armor' },
  B1: { color: '#e7ecf3', mat: 'armor' },
  C2: { color: '#e7ecf3', mat: 'armor' },
  D2: { color: '#e0e6ef', mat: 'armor' },
  E2: { color: '#e7ecf3', mat: 'armor' },

  // Cool Resin Light-Gray GK Multi-Tone Panel Separation (#cdd6e3 / #c3cddc)
  A5: { color: '#cdd6e3', mat: 'armor' },
  B2: { color: '#c3cddc', mat: 'armor' },

  // Technical Mid-Gray GK Armor Splits (#a4b0c0)
  E3: { color: '#a4b0c0', mat: 'armor' },

  // Stealth Charcoal-Obsidian Matte-Satin Carapace (#1e232c)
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

  // Burnt Tangerine Orange-Gold (Signature Farmer's Creation GK Accent: V-Fin, Vents, Funnel Hinges!)
  G1: { color: '#eb7a1c', mat: 'gold' },
  E4: { color: '#eb7a1c', mat: 'gold' },
  E5: { color: '#e06e14', mat: 'gold' },

  // Deep Anodized Metallic Gunmetal Inner Frame (#3a4250)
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

  // Machined Chrome Silver Metallic Verniers & Hydraulic Pistons (#e2e8f0)
  G2: { color: '#e2e8f0', mat: 'metal' },

  // Clear Optical & Effect Parts
  G5: { color: '#10b981', mat: 'clear_green' },
  G6: { color: '#fb7185', mat: 'clear_pink' },
  F3: { color: '#bae6fd', mat: 'clear_cyan' }
};

export const VERIFIED_RUNNER_HEX = Object.fromEntries(
  Object.entries(VERIFIED_RUNNER_OVERRIDES).map(([code, cfg]) => [code, cfg.color])
);

const MAT_CACHE = new Map();
const RX93_RUNNER_SIGNATURE_KEYS = Object.keys(VERIFIED_RUNNER_OVERRIDES);

function isLegacyRx93RunnersMap(runnersMeta) {
  if (!runnersMeta || typeof runnersMeta !== 'object') return true;
  const keys = Object.keys(runnersMeta);
  if (keys.length !== RX93_RUNNER_SIGNATURE_KEYS.length) return false;
  for (let i = 0; i < RX93_RUNNER_SIGNATURE_KEYS.length; i++) {
    if (!(RX93_RUNNER_SIGNATURE_KEYS[i] in runnersMeta)) return false;
  }
  return true;
}

export function shouldUseLegacyRx93Overrides(kitOrRunners = null, opts = null) {
  if (opts && typeof opts.useLegacyRx93Overrides === 'boolean') {
    return opts.useLegacyRx93Overrides;
  }
  if (opts && typeof opts.useRx93Overrides === 'boolean') {
    return opts.useRx93Overrides;
  }
  const kit = (opts && opts.kitData)
    || (kitOrRunners && typeof kitOrRunners === 'object'
        && ('runners' in kitOrRunners || 'id' in kitOrRunners || 'modelType' in kitOrRunners)
      ? kitOrRunners
      : null);
  if (kit) {
    if (typeof kit.id === 'string' && kit.id.length > 0) {
      return kit.id === 'rx93-nu-verka';
    }
    if (typeof kit.modelType === 'string' && kit.modelType.length > 0) {
      return kit.modelType === 'procedural-rx93';
    }
    return isLegacyRx93RunnersMap(kit.runners);
  }
  return isLegacyRx93RunnersMap(kitOrRunners);
}

export function resolveRunnerMeta(runnerCode, runnersMeta, opts = null) {
  const useRx93 = shouldUseLegacyRx93Overrides(
    opts && opts.kitData ? opts.kitData : runnersMeta,
    opts
  );
  if (useRx93) {
    const ov = VERIFIED_RUNNER_OVERRIDES[runnerCode];
    if (ov) return ov;
  }
  if (runnersMeta && runnersMeta[runnerCode]) {
    const entry = runnersMeta[runnerCode];
    return {
      color: entry.color || '#dce3ec',
      mat: entry.mat || 'armor'
    };
  }
  return { color: '#dce3ec', mat: 'armor' };
}

export function getRunnerMaterial(runnerCode, runnersMeta, customHex = null, customMatType = null, opts = null) {
  const meta = resolveRunnerMeta(runnerCode, runnersMeta, opts);
  const hex = customHex || meta.color || '#dce3ec';
  const hexLower = String(hex).toLowerCase();
  const matType = customMatType || meta.mat || 'armor';
  const key = `${runnerCode}_${hexLower}_${matType}`;
  if (MAT_CACHE.has(key)) return MAT_CACHE.get(key);

  let mat;
  if (matType === 'metal') {
    mat = new THREE.MeshPhysicalMaterial({
      color: hex,
      metalness: 0.90,
      roughness: 0.16,
      clearcoat: 0.45,
      envMapIntensity: 1.25
    });
  } else if (matType === 'gold') {
    // Satin-metallic accent gold / tangerine-gold
    mat = new THREE.MeshPhysicalMaterial({
      color: hex,
      metalness: 0.36,
      roughness: 0.28,
      clearcoat: 0.52,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.0
    });
  } else if (matType === 'frame') {
    mat = new THREE.MeshStandardMaterial({
      color: hex,
      metalness: 0.66,
      roughness: 0.34,
      envMapIntensity: 0.90
    });
  } else if (matType === 'navy') {
    // Matte-satin dark carapace / navy armor
    mat = new THREE.MeshPhysicalMaterial({
      color: hex,
      metalness: 0.16,
      roughness: 0.38,
      clearcoat: 0.24,
      clearcoatRoughness: 0.30,
      envMapIntensity: 0.70
    });
  } else if (matType === 'clear_green') {
    const cHex = hex || '#10b981';
    const eHex = (!hex || hexLower === '#10b981') ? '#059669' : cHex;
    mat = new THREE.MeshPhysicalMaterial({
      color: cHex,
      emissive: eHex,
      emissiveIntensity: 0.95,
      roughness: 0.10,
      transparent: true,
      opacity: 0.92,
      clearcoat: 1.0,
      envMapIntensity: 1.1
    });
  } else if (matType === 'clear_pink') {
    const cHex = hex || '#fb7185';
    const eHex = (!hex || hexLower === '#fb7185') ? '#f43f5e' : cHex;
    mat = new THREE.MeshPhysicalMaterial({
      color: cHex,
      emissive: eHex,
      emissiveIntensity: 0.95,
      roughness: 0.10,
      transparent: true,
      opacity: 0.86,
      clearcoat: 1.0,
      envMapIntensity: 1.1
    });
  } else if (matType === 'clear_cyan') {
    const cHex = hex || '#bae6fd';
    const isDefaultRx93Clear = !hex || hexLower === '#bae6fd';
    mat = new THREE.MeshPhysicalMaterial({
      color: cHex,
      emissive: isDefaultRx93Clear ? '#000000' : cHex,
      emissiveIntensity: isDefaultRx93Clear ? 0 : 0.35,
      roughness: 0.08,
      transparent: true,
      opacity: isDefaultRx93Clear ? 0.46 : 0.78,
      clearcoat: 1.0,
      envMapIntensity: 1.1
    });
  } else {
    // Satin Pearl White / Multi-Tone Painted Armor
    mat = new THREE.MeshPhysicalMaterial({
      color: hex,
      metalness: 0.05,
      roughness: 0.30,
      clearcoat: 0.32,
      clearcoatRoughness: 0.24,
      envMapIntensity: 0.65
    });
  }
  mat.userData = { matType, baseColor: hex, isShared: true };
  MAT_CACHE.set(key, mat);
  return mat;
}

// ============================================================================
// LIVE ALL-GRAY PROTOTYPE / RESIN GK CAD MODE & GHOST X-RAY ENGINE
// ============================================================================
const CAD_MAT_CACHE = {};
const OUTER_ARMOR_MAT_TYPES = new Set(['armor', 'navy']);
const GHOST_XRAY_MAT_CACHE = new WeakMap();

function getGrayCadMaterial(matType, doubleSided = false) {
  let bucket = 'armor';
  if (matType && matType.startsWith('clear_')) bucket = 'clear';
  else if (matType === 'frame' || matType === 'metal') bucket = 'frame';
  else if (matType === 'navy' || matType === 'gold' || matType === 'accent') bucket = 'mid';

  const key = `${bucket}_${doubleSided ? 'ds' : 'fs'}`;
  if (CAD_MAT_CACHE[key]) return CAD_MAT_CACHE[key];

  const side = doubleSided ? THREE.DoubleSide : THREE.FrontSide;
  let mat;
  if (bucket === 'clear') {
    mat = new THREE.MeshPhysicalMaterial({
      color: '#cbd5e1',
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: 0.56,
      clearcoat: 0.85,
      envMapIntensity: 0.65,
      side
    });
  } else if (bucket === 'frame') {
    mat = new THREE.MeshStandardMaterial({
      color: '#4c5564',
      metalness: 0.44,
      roughness: 0.36,
      envMapIntensity: 0.50,
      side
    });
  } else if (bucket === 'mid') {
    mat = new THREE.MeshPhysicalMaterial({
      color: '#94a0b2',
      metalness: 0.08,
      roughness: 0.40,
      clearcoat: 0.14,
      envMapIntensity: 0.45,
      side
    });
  } else {
    mat = new THREE.MeshPhysicalMaterial({
      color: '#d6dce5',
      metalness: 0.04,
      roughness: 0.36,
      clearcoat: 0.18,
      envMapIntensity: 0.45,
      side
    });
  }
  mat.userData = { matType: bucket, cadBucket: bucket, isGrayCad: true, isShared: true };
  CAD_MAT_CACHE[key] = mat;
  return mat;
}

const LINE_DARK = new THREE.LineBasicMaterial({ color: 0x1e2430, transparent: true, opacity: 0.14 });
LINE_DARK.userData = { isShared: true };
const LINE_LIGHT = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.12 });
LINE_LIGHT.userData = { isShared: true };
const LINE_CAD_CHARCOAL = new THREE.LineBasicMaterial({ color: 0x1e2430, transparent: true, opacity: 0.24 });
LINE_CAD_CHARCOAL.userData = { isShared: true };
const LINE_GHOST_VERIFIED = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.06, depthWrite: false });
LINE_GHOST_VERIFIED.userData = { isShared: true };
const LINE_GHOST_CAD = new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.08, depthWrite: false });
LINE_GHOST_CAD.userData = { isShared: true };

/**
 * Harmonizes 48-degree hard-surface panel edge lines for Titanium Matte Light vs Graphite Dark.
 * Keeps `LINE_CAD_CHARCOAL.opacity === 0.24` locked across both themes for M2 compatibility.
 */
export function setEdgeLineTheme(theme = 'light') {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  if (resolved === 'light') {
    LINE_DARK.color.setHex(0x14171c);
    LINE_DARK.opacity = 0.22;
    LINE_LIGHT.color.setHex(0x64748b);
    LINE_LIGHT.opacity = 0.16;
    LINE_CAD_CHARCOAL.color.setHex(0x1e2430);
    LINE_CAD_CHARCOAL.opacity = 0.24;
    LINE_GHOST_VERIFIED.color.setHex(0x475569);
    LINE_GHOST_VERIFIED.opacity = 0.10;
    LINE_GHOST_CAD.color.setHex(0x334155);
    LINE_GHOST_CAD.opacity = 0.11;
  } else {
    LINE_DARK.color.setHex(0x1e2430);
    LINE_DARK.opacity = 0.14;
    LINE_LIGHT.color.setHex(0x94a3b8);
    LINE_LIGHT.opacity = 0.12;
    LINE_CAD_CHARCOAL.color.setHex(0x1e2430);
    LINE_CAD_CHARCOAL.opacity = 0.24;
    LINE_GHOST_VERIFIED.color.setHex(0x94a3b8);
    LINE_GHOST_VERIFIED.opacity = 0.06;
    LINE_GHOST_CAD.color.setHex(0x475569);
    LINE_GHOST_CAD.opacity = 0.08;
  }
  LINE_DARK.needsUpdate = true;
  LINE_LIGHT.needsUpdate = true;
  LINE_CAD_CHARCOAL.needsUpdate = true;
  LINE_GHOST_VERIFIED.needsUpdate = true;
  LINE_GHOST_CAD.needsUpdate = true;
  return resolved;
}

export function getEdgeLineThemeState() {
  return {
    darkColor: LINE_DARK.color.getHex(),
    darkOpacity: LINE_DARK.opacity,
    lightColor: LINE_LIGHT.color.getHex(),
    lightOpacity: LINE_LIGHT.opacity,
    cadColor: LINE_CAD_CHARCOAL.color.getHex(),
    cadOpacity: LINE_CAD_CHARCOAL.opacity,
    ghostVerifiedColor: LINE_GHOST_VERIFIED.color.getHex(),
    ghostVerifiedOpacity: LINE_GHOST_VERIFIED.opacity,
    ghostCadColor: LINE_GHOST_CAD.color.getHex(),
    ghostCadOpacity: LINE_GHOST_CAD.opacity
  };
}

function getGhostXrayMaterial(baseMat) {
  let ghostMat = GHOST_XRAY_MAT_CACHE.get(baseMat);
  if (!ghostMat) {
    ghostMat = baseMat.clone();
    ghostMat.transparent = true;
    ghostMat.opacity = 0.16;
    ghostMat.depthWrite = false;
    const baseIsShared = Boolean(baseMat && baseMat.userData && baseMat.userData.isShared);
    ghostMat.userData = { ...(baseMat.userData || {}), isGhostXray: true, isShared: baseIsShared };
    GHOST_XRAY_MAT_CACHE.set(baseMat, ghostMat);
  }
  return ghostMat;
}

/**
 * Live surface/color & Ghost X-Ray mode engine across gundamRoot:
 * - mode: 'verified' (7-tone Fortune Meow GK) | 'gray_cad' (4-tone Mr. Surfacer 1000 Primer CAD)
 * - opts.xrayMode: 'off' (default) | 'ghost' (outer armor/navy at opacity 0.16) | 'frame_only' (outer armor/navy hidden)
 */
export function applyModelColorMode(gundamRoot, mode = 'verified', opts = {}) {
  if (!gundamRoot) return;
  let rawMode = mode;
  let resolvedOpts = (opts && typeof opts === 'object') ? opts : {};
  if (mode && typeof mode === 'object') {
    resolvedOpts = mode;
    rawMode = resolvedOpts.mode || resolvedOpts.colorMode || 'verified';
  }
  const resolvedMode = rawMode === 'gray_cad' ? 'gray_cad' : 'verified';
  const useCad = resolvedMode === 'gray_cad';
  const rawXray = resolvedOpts.xrayMode;
  const xrayMode = (rawXray === 'ghost' || rawXray === 'frame_only') ? rawXray : 'off';

  gundamRoot.userData.colorMode = resolvedMode;
  gundamRoot.userData.xrayMode = xrayMode;

  gundamRoot.traverse((obj) => {
    if (obj.isMesh && obj.material && !obj.userData.skipColorMode) {
      if (!obj.userData._verifiedMat) {
        obj.userData._verifiedMat = obj.material;
      }
      if (obj.userData._origRenderOrder === undefined) {
        obj.userData._origRenderOrder = obj.renderOrder || 0;
      }
      const origMat = obj.userData._verifiedMat;
      const mType = obj.userData._matType || (origMat.userData && origMat.userData.matType) || 'armor';
      const isDS = origMat.side === THREE.DoubleSide;
      const baseMat = useCad ? getGrayCadMaterial(mType, isDS) : origMat;
      const isOuterArmor = OUTER_ARMOR_MAT_TYPES.has(mType);

      if (isOuterArmor && xrayMode === 'frame_only') {
        obj.material = baseMat;
        obj.visible = false;
        obj.renderOrder = obj.userData._origRenderOrder;
      } else if (isOuterArmor && xrayMode === 'ghost') {
        obj.material = getGhostXrayMaterial(baseMat);
        obj.visible = true;
        obj.renderOrder = 1;
      } else {
        obj.material = baseMat;
        obj.visible = true;
        obj.renderOrder = obj.userData._origRenderOrder;
      }
    } else if (obj.isLineSegments && obj.userData.isEdgeLine) {
      if (!obj.userData._verifiedLineMat) {
        obj.userData._verifiedLineMat = obj.material;
      }
      const parentMat = obj.parent && obj.parent.userData && obj.parent.userData._verifiedMat;
      const parentType = (obj.parent && obj.parent.userData && obj.parent.userData._matType)
        || (parentMat && parentMat.userData && parentMat.userData.matType)
        || 'armor';
      const parentIsOuterArmor = OUTER_ARMOR_MAT_TYPES.has(parentType);

      if (parentIsOuterArmor && xrayMode === 'frame_only') {
        obj.material = useCad ? LINE_CAD_CHARCOAL : obj.userData._verifiedLineMat;
        obj.visible = false;
      } else if (parentIsOuterArmor && xrayMode === 'ghost') {
        obj.material = useCad ? LINE_GHOST_CAD : LINE_GHOST_VERIFIED;
        obj.visible = true;
      } else {
        obj.material = useCad ? LINE_CAD_CHARCOAL : obj.userData._verifiedLineMat;
        obj.visible = true;
      }
    }
  });
}

// ============================================================================
// AUTHENTIC WATER-SLIDE DECAL ENGINE (FORTUNE MEOW GK / MG ν GUNDAM VER.KA)
// Procedural high-DPI transparent CanvasTexture decals mounted flush on armor
// parts so they move/explode with every step and toggle cleanly in 3D & Video!
// ============================================================================
const DECAL_TEX_CACHE = new Map();
const DECAL_MAT_CACHE = new Map();

function drawAmuroCrest(ctx, cx, cy, r, color = '#D93829') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  // Iconic stylized Amuro Ray winged "A" / Unicorn-ν silhouette
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.02);
  ctx.lineTo(r * 0.22, -r * 0.52);
  ctx.lineTo(r * 0.88, r * 0.86);
  ctx.lineTo(r * 0.54, r * 0.86);
  ctx.lineTo(r * 0.24, r * 0.22);
  ctx.lineTo(-r * 0.14, r * 0.22);
  ctx.lineTo(-r * 0.36, r * 0.86);
  ctx.lineTo(-r * 0.82, r * 0.86);
  ctx.lineTo(-r * 0.12, -r * 0.72);
  ctx.closePath();
  ctx.fill();

  // Sharp forward-swept Unicorn/ν upper crest horn
  ctx.beginPath();
  ctx.moveTo(-r * 0.04, -r * 0.98);
  ctx.lineTo(r * 0.62, -r * 0.72);
  ctx.lineTo(r * 0.18, -r * 0.56);
  ctx.closePath();
  ctx.fill();

  // Crossbar slash accent
  ctx.fillStyle = '#F08224';
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, r * 0.34);
  ctx.lineTo(r * 0.68, r * 0.12);
  ctx.lineTo(r * 0.74, r * 0.27);
  ctx.lineTo(-r * 0.48, r * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function makeDecalTexture(kind, label = '') {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const key = `${kind}_${label}`;
  if (DECAL_TEX_CACHE.has(key)) return DECAL_TEX_CACHE.get(key);

  const canvas = document.createElement('canvas');
  if (kind === 'funnel_blade') {
    canvas.width = 256;
    canvas.height = 512;
  } else if (kind === 'amuro_shield') {
    canvas.width = 512;
    canvas.height = 512;
  } else if (kind === 'shield_efsf' || kind === 'calf_mark') {
    canvas.width = 256;
    canvas.height = 384;
  } else {
    canvas.width = 320;
    canvas.height = 320;
  }

  const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx) return null;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const drawCornerBrackets = (pad, len, color = '#475569', lw = 4) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    const corners = [
      [pad, pad, 1, 1],
      [w - pad, pad, -1, 1],
      [pad, h - pad, 1, -1],
      [w - pad, h - pad, -1, -1]
    ];
    for (const [x, y, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x + dx * len, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * len);
      ctx.stroke();
    }
  };

  if (kind === 'amuro_shoulder') {
    drawCornerBrackets(20, 26, '#64748B', 4);
    drawAmuroCrest(ctx, w * 0.5, h * 0.41, 88, '#D93829');
    ctx.fillStyle = '#1E293B';
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RX-93', w * 0.5, h * 0.79);
    ctx.fillStyle = '#D93829';
    ctx.font = '800 18px ui-monospace, monospace';
    ctx.fillText('LOND BELL • AMURO', w * 0.5, h * 0.89);
    // Top amber warning micro-bar
    ctx.fillStyle = '#E8751A';
    ctx.fillRect(w * 0.22, 22, w * 0.56, 8);
  } else if (kind === 'efsf_shoulder') {
    drawCornerBrackets(20, 26, '#64748B', 4);
    ctx.fillStyle = '#E8751A';
    ctx.fillRect(28, 36, w - 56, 12);
    ctx.fillStyle = '#1E293B';
    ctx.font = '900 54px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('E.F.S.F.', w * 0.5, h * 0.40);
    // Bold Unit 01 + AE mark
    ctx.fillStyle = '#D93829';
    ctx.fillRect(w * 0.16, h * 0.50, w * 0.68, 6);
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 44px ui-monospace, monospace';
    ctx.fillText('AE • 01', w * 0.5, h * 0.72);
    ctx.fillStyle = '#475569';
    ctx.font = '700 17px ui-monospace, monospace';
    ctx.fillText('ANAHEIM ELECTRONICS', w * 0.5, h * 0.86);
  } else if (kind === 'chest_mark_L' || kind === 'chest_mark_R') {
    ctx.fillStyle = '#F08224';
    ctx.fillRect(18, 42, w - 36, 12);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 56px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(kind === 'chest_mark_L' ? 'RX-93' : 'E.F.S.F.', w * 0.5, h * 0.54);
    ctx.fillStyle = '#F97316';
    ctx.font = '800 24px ui-monospace, monospace';
    ctx.fillText(kind === 'chest_mark_L' ? 'LOND BELL' : 'UNIT 01', w * 0.5, h * 0.78);
  } else if (kind === 'front_skirt_L') {
    drawAmuroCrest(ctx, w * 0.5, h * 0.44, 78, '#D93829');
    ctx.fillStyle = '#1E293B';
    ctx.font = '900 34px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ν-93', w * 0.5, h * 0.85);
  } else if (kind === 'front_skirt_R') {
    ctx.fillStyle = '#E8751A';
    ctx.fillRect(28, 46, w - 56, 14);
    ctx.fillStyle = '#1E293B';
    ctx.font = '900 50px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RX-93', w * 0.5, h * 0.48);
    ctx.fillStyle = '#D93829';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillText('E.F.S.F.', w * 0.5, h * 0.70);
    // Micro caution stripes
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = k % 2 === 0 ? '#D93829' : '#334155';
      ctx.fillRect(46 + k * 46, h * 0.80, 32, 12);
    }
  } else if (kind === 'side_skirt') {
    ctx.fillStyle = '#E8751A';
    ctx.fillRect(24, 34, w - 48, 16);
    ctx.fillStyle = '#D93829';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 76);
    ctx.lineTo(w * 0.72, 134);
    ctx.lineTo(w * 0.28, 134);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', w * 0.5, 126);
    ctx.fillStyle = '#1E293B';
    ctx.font = '800 30px ui-monospace, monospace';
    ctx.fillText('CAUTION', w * 0.5, 188);
    ctx.fillStyle = '#475569';
    ctx.font = '700 22px ui-monospace, monospace';
    ctx.fillText('THRUSTER VENT', w * 0.5, 230);
    ctx.fillStyle = '#334155';
    ctx.fillRect(36, 256, w - 72, 8);
  } else if (kind === 'shin_mark') {
    ctx.fillStyle = '#D93829';
    ctx.fillRect(34, 44, w - 68, 12);
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 58px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ν-93', w * 0.5, h * 0.52);
    ctx.fillStyle = '#E8751A';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('PSYCHO FRAME', w * 0.5, h * 0.76);
  } else if (kind === 'calf_mark') {
    drawCornerBrackets(18, 22, '#64748B', 4);
    ctx.fillStyle = '#D93829';
    ctx.fillRect(28, 36, w - 56, 16);
    ctx.fillStyle = '#1E293B';
    ctx.font = '900 44px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RX-93', w * 0.5, 118);
    ctx.fillStyle = '#E8751A';
    ctx.font = '800 24px ui-monospace, monospace';
    ctx.fillText('LOND BELL', w * 0.5, 164);
    // Technical stencil bars
    ctx.fillStyle = '#334155';
    ctx.fillRect(36, 204, w - 72, 6);
    ctx.fillRect(36, 222, w * 0.45, 6);
    ctx.fillStyle = '#D93829';
    ctx.font = '800 24px ui-monospace, monospace';
    ctx.fillText('NO STEP ▲', w * 0.5, 294);
    ctx.fillStyle = '#475569';
    ctx.font = '700 18px ui-monospace, monospace';
    ctx.fillText('HIGH OUTPUT', w * 0.5, 336);
  } else if (kind === 'amuro_shield') {
    // Legendary oversized Shield Amuro Ray Crest + Diagonal Military Band
    ctx.save();
    ctx.fillStyle = 'rgba(217, 56, 41, 0.92)';
    ctx.fillRect(34, 42, w - 68, 16);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(34, 66, w - 68, 7);
    ctx.restore();
    drawAmuroCrest(ctx, w * 0.5, h * 0.46, 152, '#D93829');
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 50px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RX-93 ν', w * 0.5, h * 0.82);
    ctx.fillStyle = '#E8751A';
    ctx.font = '800 24px ui-monospace, monospace';
    ctx.fillText('E.F.S.F. • LOND BELL', w * 0.5, h * 0.92);
  } else if (kind === 'shield_efsf') {
    ctx.fillStyle = '#F08224';
    ctx.fillRect(26, 26, w - 52, 14);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 44px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('E.F.S.F.', w * 0.5, 118);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(42, 146, w - 84, 4);
    ctx.fillStyle = '#FDBA74';
    ctx.font = '800 28px ui-monospace, monospace';
    ctx.fillText('LOND BELL', w * 0.5, 200);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 34px ui-monospace, monospace';
    ctx.fillText('AE • 93', w * 0.5, 264);
    // Bottom hazard hash
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k % 2 === 0 ? '#EF4444' : '#F59E0B';
      ctx.fillRect(34 + k * 48, 316, 36, 16);
    }
  } else if (kind === 'funnel_blade') {
    // Ver.Ka / Fortune Meow GK Double Fin Funnel Blade Water-Slide Markings!
    // Bold crimson + burnt-orange diagonal warning slash across blade face
    ctx.save();
    ctx.fillStyle = '#D93829';
    ctx.beginPath();
    ctx.moveTo(18, 86);
    ctx.lineTo(w - 18, 46);
    ctx.lineTo(w - 18, 78);
    ctx.lineTo(18, 118);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E8751A';
    ctx.beginPath();
    ctx.moveTo(18, 128);
    ctx.lineTo(w - 18, 88);
    ctx.lineTo(w - 18, 104);
    ctx.lineTo(18, 144);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crisp Unit Funnel Number ("01" .. "12")
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 84px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label || '01', w * 0.5, 236);

    // Fin Funnel & AE Stencil
    ctx.fillStyle = '#334155';
    ctx.fillRect(34, 268, w - 68, 6);
    ctx.fillStyle = '#D93829';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText('RX-93', w * 0.5, 326);
    ctx.fillStyle = '#1E293B';
    ctx.font = '800 22px ui-monospace, monospace';
    ctx.fillText('FIN FUNNEL', w * 0.5, 368);
    ctx.fillStyle = '#64748B';
    ctx.font = '800 26px ui-monospace, monospace';
    ctx.fillText('AE', w * 0.5, 424);

    // Lower amber micro-tick bar
    ctx.fillStyle = '#E8751A';
    ctx.fillRect(46, 458, w - 92, 12);
  } else if (kind === 'head_sensor') {
    // Metallic holographic emerald Bandai foil sticker (179/180/181)
    const grd = ctx.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#34D399');
    grd.addColorStop(0.45, '#A7F3D0');
    grd.addColorStop(0.55, '#10B981');
    grd.addColorStop(1, '#047857');
    ctx.fillStyle = grd;
    ctx.fillRect(16, 16, w - 32, h - 32);
    ctx.strokeStyle = '#ECFDF5';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, w - 40, h - 40);
  }

  const tex = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData = { isShared: true };
  DECAL_TEX_CACHE.set(key, tex);
  return tex;
}

/**
 * Canonical 10-Zone 3D Post-Assembly Master Decal Tour & Raycast-Verified Camera Presets (DZ-01..DZ-10).
 * Matches `MASTER_DECAL_ZONES` in `src/manual2d.js` 1-to-1 (`meshCount` sum = 44).
 */
export const POST_ASSEMBLY_DECAL_ZONES = [
  {
    id: 'DZ-01',
    code: 'HEAD_OPTICS',
    title: 'Cụm Đầu & Lõi Mắt Kép',
    step: '1-1',
    steps: ['1-1', '1-3'],
    stepRefs: ['1-1', '1-3'],
    decalNumbers: '#181, #179, #180',
    meshCount: 4,
    target: [0.00, 8.52, 0.18],
    camPos: [0.34, 8.46, 1.88],
    tip: 'Sticker mắt kép #181 nằm kẹp kín dưới mặt nạ A1(7) — bắt buộc dán ngay ở Bước 1-1 trước khi đóng vỏ mũ đầu; #179 (trán) và #180 (gáy) dán ngoài nắp mào A1(9).'
  },
  {
    id: 'DZ-02',
    code: 'CHEST_LOND_BELL',
    title: 'Giáp Ngực & Khoang Lái LOND BELL',
    step: '2-9',
    steps: ['2-9'],
    stepRefs: ['2-9'],
    decalNumbers: '#147–150, #1–13',
    meshCount: 2,
    target: [0.00, 7.42, 0.56],
    camPos: [0.28, 7.95, 3.55],
    tip: 'Căn song song 2 cụm chữ trắng-cam RX-93 LOND BELL (ngực trái A2(16)) và E.F.S.F. UNIT 01 (ngực phải A2(15)) theo mép trên vỉ tản nhiệt cam G1.'
  },
  {
    id: 'DZ-03',
    code: 'SHOULDERS_ARMS',
    title: 'Đôi Giáp Vai GK & Cánh Tay',
    step: '3-12',
    steps: ['3-12'],
    stepRefs: ['3-12'],
    decalNumbers: '#136–137, #148, #151, #18–45',
    meshCount: 4,
    target: [0.00, 7.68, 0.12],
    camPos: [0.45, 8.05, 9.25],
    tip: 'Rút rời 2 cánh tay khỏi trục ngực để đặt phẳng giáp vai xuống bàn: Vai Trái A5(9) dán Kỳ Lân chữ A Amuro (#136/#137), Vai Phải A5(7) dán E.F.S.F. AE•01 (#148/#151).'
  },
  {
    id: 'DZ-04',
    code: 'FRONT_SKIRTS',
    title: 'Giáp Váy Trước Bất Đối Xứng',
    step: '4-8',
    steps: ['4-8'],
    stepRefs: ['4-8'],
    decalNumbers: '#138, #140, #149, #152, #46–52',
    meshCount: 2,
    target: [0.00, 5.34, 0.58],
    camPos: [0.18, 5.56, 3.25],
    tip: 'Váy trước RX-93 thiết kế bất đối xứng chuẩn Ver.Ka: tấm trái A1(12) (có khối cảm biến A4(5)) dán chữ A ν-93 (#138), tấm phải A1(11) dán RX-93 E.F.S.F. (#149).'
  },
  {
    id: 'DZ-05',
    code: 'SIDE_REAR_SKIRTS',
    title: 'Giáp Váy Hông & Sau Thruster',
    step: '4-9',
    steps: ['4-9'],
    stepRefs: ['4-9'],
    decalNumbers: '#53–58',
    meshCount: 2,
    target: [-1.14, 5.42, -0.04],
    camPos: [-3.65, 5.35, -1.45],
    tip: 'Bẻ ngang hoặc tháo nhẹ 2 cánh giáp váy hông A5(13) để dán cân tâm tem cảnh báo tam giác đỏ CAUTION THRUSTER VENT (#53–58) ngay dưới khe xả cam E5(2).'
  },
  {
    id: 'DZ-06',
    code: 'SHIN_PSYCHO',
    title: 'Giáp Ống Quyển Trước Psycho-Frame',
    step: '5-9',
    steps: ['5-9'],
    stepRefs: ['5-9'],
    decalNumbers: '#59–60, #128–135',
    meshCount: 2,
    target: [0.00, 2.64, 0.48],
    camPos: [0.36, 2.82, 4.55],
    tip: 'Dán stencil ν-93 PSYCHO FRAME (#59–60, #128–135) dọc sống giữa giáp ống quyển trước B2(15), chấm nhẹ Mr. Mark Softer để tem ôm sát gân vát chữ V.'
  },
  {
    id: 'DZ-07',
    code: 'OUTER_CALVES',
    title: 'Má Ngoài Bắp Chân Loe Bell-Bottom',
    step: '5-7',
    steps: ['5-7'],
    stepRefs: ['5-7'],
    decalNumbers: '#61–78',
    meshCount: 2,
    target: [-1.28, 2.02, 0.04],
    camPos: [-4.15, 2.36, 1.18],
    tip: 'Má ngoài bắp chân loe B1(11) là mặt cong lớn — dùng tăm bông lăn từ tâm ra mép cho cụm chữ RX-93 LOND BELL • NO STEP ▲ (#61–78) không bị bọt khí.'
  },
  {
    id: 'DZ-08',
    code: 'BACKPACK_WEAPONS',
    title: 'Backpack Phản Lực, Beam Rifle & Hyper Bazooka',
    step: '6-6',
    steps: ['6-6', '7-4', '8-4'],
    stepRefs: ['6-6', '7-4', '8-4'],
    decalNumbers: '#14–17, #160–171, #174–178, PE A47',
    meshCount: 0,
    target: [-0.65, 6.75, -0.55],
    camPos: [-6.45, 7.45, -5.85],
    tip: 'Tháo rời Beam Rifle và Hyper Bazooka để điểm các tem line/caution nhỏ (#160–178) dọc nòng súng, đồng thời kiểm tra lưới kim loại Photo-Etch A47 (#5, #A) trên Backpack.'
  },
  {
    id: 'DZ-09',
    code: 'SHIELD_VER_CMM',
    title: 'Khiên Chắn GK Ver.CMM',
    step: '10-2',
    steps: ['10-2'],
    stepRefs: ['10-2'],
    decalNumbers: '#139, #147, #172–173',
    meshCount: 2,
    target: [2.64, 6.14, 0.31],
    camPos: [6.45, 6.02, 0.55],
    tip: 'Tháo ngàm G4(6) để đặt phẳng mặt khiên lên bàn: thấm Mr. Mark Setter trước khi trượt huy hiệu Kỳ Lân A cỡ đại (#139) lên mặt trắng C2(16) và tem E.F.S.F. LOND BELL lên sống đen C3(2).'
  },
  {
    id: 'DZ-10',
    code: 'DOUBLE_FIN_FUNNELS',
    title: '12× Cánh Double Fin Funnel',
    step: '11-5',
    steps: ['11-5'],
    stepRefs: ['11-5'],
    decalNumbers: '#79–127, #153–159',
    meshCount: 24,
    target: [0.00, 9.88, -1.55],
    camPos: [0.45, 9.95, 11.85],
    tip: 'Mẹo sống còn: Dán số hiệu 01–12 và dải vạch chéo đỏ-cam (#79–127, #153–159) lên cả 2 mặt của 12 thanh Funnel khi từng thanh còn rời (hoặc tháo chốt chữ H G4(1)/(2) trải phẳng 6 thanh cạnh nhau để gióng thẳng tắp đường chéo!).'
  }
];

function resolveDefaultDecalMeta(kind, label = '') {
  if (kind === 'head_sensor') {
    if (label === '181') {
      return { decalZoneId: 'DZ-01', decalStep: '1-1', decalIds: ['181'], isInternalFoil: true };
    }
    return { decalZoneId: 'DZ-01', decalStep: '1-3', decalIds: [label || '179'], isInternalFoil: false };
  }
  if (kind === 'chest_mark_L' || kind === 'chest_mark_R') {
    return {
      decalZoneId: 'DZ-02',
      decalStep: '2-9',
      decalIds: kind === 'chest_mark_L' ? ['147', '149', '1-6'] : ['148', '150', '7-13'],
      isInternalFoil: false
    };
  }
  if (kind === 'amuro_shoulder' || kind === 'efsf_shoulder') {
    return {
      decalZoneId: 'DZ-03',
      decalStep: '3-12',
      decalIds: kind === 'amuro_shoulder' ? ['136', '137', '32-45'] : ['148', '151', '18-31'],
      isInternalFoil: false
    };
  }
  if (kind === 'front_skirt_L' || kind === 'front_skirt_R') {
    return {
      decalZoneId: 'DZ-04',
      decalStep: '4-8',
      decalIds: kind === 'front_skirt_L' ? ['138', '140'] : ['149', '152', '46-52'],
      isInternalFoil: false
    };
  }
  if (kind === 'side_skirt') {
    return { decalZoneId: 'DZ-05', decalStep: '4-9', decalIds: ['53-58'], isInternalFoil: false };
  }
  if (kind === 'shin_mark') {
    return { decalZoneId: 'DZ-06', decalStep: '5-9', decalIds: ['59-60', '128-135'], isInternalFoil: false };
  }
  if (kind === 'calf_mark') {
    return { decalZoneId: 'DZ-07', decalStep: '5-7', decalIds: ['61-78'], isInternalFoil: false };
  }
  if (kind === 'amuro_shield' || kind === 'shield_efsf') {
    return {
      decalZoneId: 'DZ-09',
      decalStep: '10-2',
      decalIds: kind === 'amuro_shield' ? ['139'] : ['147', '172-173'],
      isInternalFoil: false
    };
  }
  if (kind === 'funnel_blade') {
    return {
      decalZoneId: 'DZ-10',
      decalStep: '11-5',
      decalIds: [label || '01', '79-127', '153-159'],
      isInternalFoil: false
    };
  }
  return { decalZoneId: 'DZ-02', decalStep: '2-9', decalIds: [], isInternalFoil: false };
}

function addDecalMesh(parent, kind, w, h, pos, rot = [0, 0, 0], label = '', meta = null) {
  const tex = makeDecalTexture(kind, label);
  if (tex) tex.userData = { ...(tex.userData || {}), isShared: true };
  const cacheKey = `${tex ? 'tex' : 'flat'}_${kind}_${label}`;
  let templateMat = DECAL_MAT_CACHE.get(cacheKey);
  if (!templateMat) {
    const isFoil = kind === 'head_sensor';
    templateMat = tex
      ? new THREE.MeshStandardMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.04,
          roughness: isFoil ? 0.12 : 0.30,
          metalness: isFoil ? 0.72 : 0.10,
          emissive: isFoil ? new THREE.Color('#10b981') : new THREE.Color('#000000'),
          emissiveIntensity: isFoil ? 0.85 : 0,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
          depthWrite: false,
          side: THREE.FrontSide
        })
      : new THREE.MeshStandardMaterial({
          color: isFoil ? '#10b981' : (kind.includes('amuro') ? '#d93829' : '#e8751a'),
          transparent: true,
          opacity: 0.92,
          roughness: isFoil ? 0.12 : 0.32,
          metalness: isFoil ? 0.72 : 0.10,
          emissive: isFoil ? new THREE.Color('#10b981') : new THREE.Color('#000000'),
          emissiveIntensity: isFoil ? 0.85 : 0,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
          depthWrite: false,
          side: THREE.FrontSide
        });
    templateMat.userData = { isShared: true };
    DECAL_MAT_CACHE.set(cacheKey, templateMat);
  }

  // Clone material per mesh (sharing CanvasTexture map) so active-zone highlight never cross-bleeds
  const mat = templateMat.clone();
  mat.userData = { isDecalMat: true };
  const resolvedMeta = { ...resolveDefaultDecalMeta(kind, label), ...(meta || {}) };

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.renderOrder = 2;
  mesh.userData = {
    ...mesh.userData,
    isDecal: true,
    skipColorMode: true,
    decalKind: kind,
    decalLabel: label,
    decalZoneId: resolvedMeta.decalZoneId,
    decalStep: resolvedMeta.decalStep,
    decalIds: resolvedMeta.decalIds,
    isInternalFoil: Boolean(resolvedMeta.isInternalFoil),
    isZoneHighlighted: false,
    isZoneDimmed: false,
    _baseDecalMat: {
      colorHex: mat.color.getHex(),
      opacity: mat.opacity,
      emissiveHex: mat.emissive ? mat.emissive.getHex() : 0x000000,
      emissiveIntensity: mat.emissiveIntensity ?? 0
    }
  };
  parent.add(mesh);
  return mesh;
}

function restoreBaseDecalAppearance(obj) {
  const b = obj.userData && obj.userData._baseDecalMat;
  const mat = obj.material;
  if (b && mat) {
    if (mat.color) mat.color.setHex(b.colorHex);
    mat.opacity = b.opacity;
    if (mat.emissive) {
      mat.emissive.setHex(b.emissiveHex);
      mat.emissiveIntensity = b.emissiveIntensity;
    }
  }
  obj.scale.set(1, 1, 1);
  obj.userData.isZoneHighlighted = false;
  obj.userData.isZoneDimmed = false;
}

/**
 * Unified 3-Mode Water-Slide & Foil Decal Engine across gundamRoot:
 * - Backward-compatible: boolean `true -> 'step'`, `false -> 'none'`, or options object in 2nd arg.
 * - Modes: 'step' | 'none' | 'batch_end'
 * - opts: { inMasterPass?: boolean, activeZoneId?: string | null, pulsePhase?: number }
 */
export function applyModelDecalMode(gundamRoot, modeOrBool = 'step', opts = {}) {
  if (!gundamRoot) return;

  let resolvedOpts = (opts && typeof opts === 'object') ? opts : {};
  let mode = 'step';
  if (typeof modeOrBool === 'boolean') {
    mode = modeOrBool ? 'step' : 'none';
  } else if (modeOrBool && typeof modeOrBool === 'object') {
    resolvedOpts = modeOrBool;
    mode = resolvedOpts.mode || 'step';
  } else if (typeof modeOrBool === 'string') {
    mode = modeOrBool;
  }
  if (mode === 'inline') mode = 'step';
  if (mode === 'post_pass') mode = 'batch_end';
  if (mode !== 'none' && mode !== 'batch_end') mode = 'step';

  const inMasterPass = Boolean(resolvedOpts.inMasterPass);
  const rawZone = resolvedOpts.activeZoneId || null;
  const activeZoneId = (rawZone && rawZone !== 'all' && rawZone !== 'ALL') ? rawZone : null;
  const pulsePhase = Number.isFinite(resolvedOpts.pulsePhase) ? resolvedOpts.pulsePhase : 0;
  const wave = 0.5 + 0.5 * Math.sin(pulsePhase);

  gundamRoot.userData.decalMode = mode;
  gundamRoot.userData.decalInMasterPass = inMasterPass;
  gundamRoot.userData.activeDecalZoneId = activeZoneId;

  gundamRoot.traverse((obj) => {
    if (!obj.userData || !obj.userData.isDecal) return;

    if (mode === 'none') {
      obj.visible = false;
      restoreBaseDecalAppearance(obj);
      return;
    }

    if (mode === 'step') {
      obj.visible = true;
      restoreBaseDecalAppearance(obj);
      return;
    }

    // mode === 'batch_end'
    if (!inMasterPass) {
      // Steps 1..96 clean snap-build: ONLY enclosed #181 twin-eye foil (2 meshes) stays visible!
      obj.visible = Boolean(obj.userData.isInternalFoil);
      restoreBaseDecalAppearance(obj);
      return;
    }

    // Post-Assembly Master Decal Pass: all 44 decals visible!
    obj.visible = true;
    if (!activeZoneId) {
      restoreBaseDecalAppearance(obj);
      return;
    }

    const b = obj.userData._baseDecalMat;
    const mat = obj.material;
    if (obj.userData.decalZoneId === activeZoneId) {
      const hiHex = obj.userData.isInternalFoil ? 0x10b981 : 0xf59e0b;
      if (b && mat) {
        if (mat.color) {
          mat.color.setHex(b.colorHex).lerp(new THREE.Color(0xfffbeb), 0.25 + 0.20 * wave);
        }
        mat.opacity = 1.0;
        if (mat.emissive) {
          mat.emissive.setHex(hiHex);
          mat.emissiveIntensity = 0.65 + 0.70 * wave;
        }
      }
      const sc = 1.0 + 0.045 * wave;
      obj.scale.set(sc, sc, 1);
      obj.userData.isZoneHighlighted = true;
      obj.userData.isZoneDimmed = false;
    } else {
      if (b && mat) {
        if (mat.color) {
          mat.color.setHex(b.colorHex).multiplyScalar(0.72);
        }
        mat.opacity = +(b.opacity * 0.34).toFixed(4);
        if (mat.emissive) {
          mat.emissive.setHex(b.emissiveHex);
          mat.emissiveIntensity = +(b.emissiveIntensity * 0.25).toFixed(4);
        }
      }
      obj.scale.set(1, 1, 1);
      obj.userData.isZoneHighlighted = false;
      obj.userData.isZoneDimmed = true;
    }
  });
}

/**
 * Per-section macro workbench camera framing (secId 1..12) tuned for heroic showcase angles.
 */
export const SECTION_WORKBENCH_CENTERS = {
  1:  { target: [0, 8.40, 0.06],      camPos: [1.55, 8.88, 2.55] },
  2:  { target: [0, 6.92, 0.08],      camPos: [2.55, 7.64, 3.95] },
  3:  { target: [0, 6.48, 0.14],      camPos: [4.55, 7.28, 5.75] },
  4:  { target: [0, 5.46, 0.08],      camPos: [2.55, 6.14, 3.95] },
  5:  { target: [0, 2.75, 0.12],      camPos: [4.35, 3.65, 6.35] },
  6:  { target: [0, 7.08, -1.08],     camPos: [-2.95, 7.76, -4.45] },
  7:  { target: [0, 7.84, -1.62],     camPos: [3.55, 8.36, -5.35] },
  8:  { target: [-1.92, 4.94, 0.95],  camPos: [-4.65, 5.74, 3.45] },
  9:  { target: [-0.52, 9.01, -0.96], camPos: [-2.45, 9.41, -3.60] },
  10: { target: [2.42, 5.26, 0.44],   camPos: [5.95, 6.11, 4.15] },
  11: { target: [0, 8.51, -1.55],     camPos: [7.85, 9.41, 17.85] },
  12: { target: [0, 6.95, -0.45],     camPos: [10.40, 8.85, 25.00] }
};

/**
 * Combine step animation choreography describing which completed sub-assemblies
 * slide together smoothly during pure combine and multi-section docking steps.
 */
export const COMBINE_ANIMATIONS = {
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

export function decorateMesh(mesh, matType) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData._verifiedMat = mesh.material;
  mesh.userData._matType = matType || (mesh.material && mesh.material.userData && mesh.material.userData.matType) || 'armor';

  // Skip wireframe edge lines on curved/organic primitives & transparent parts so satin specular highlights stay silky
  const gType = mesh.geometry && mesh.geometry.type;
  const isOrganic = gType === 'SphereGeometry' || gType === 'CylinderGeometry' || gType === 'LatheGeometry' || gType === 'TorusGeometry' || gType === 'ConeGeometry';
  if (!isOrganic && (!matType || !matType.startsWith('clear_'))) {
    // Whisper-subtle 48-degree structural crease lines (never boxy wireframe cartoons!)
    const edges = new THREE.EdgesGeometry(mesh.geometry, 48);
    const lineMat = matType === 'navy' || matType === 'frame' ? LINE_LIGHT : LINE_DARK;
    const line = new THREE.LineSegments(edges, lineMat);
    line.userData.isEdgeLine = true;
    line.userData._verifiedLineMat = lineMat;
    mesh.add(line);
  }
  return mesh;
}

/**
 * Compound-Sculpted Chamfered Gunpla Armor Generator:
 * - Automatically micro-fillets sharp polygon corners with quadratic curves (eliminating blocky box edges)
 * - Uses smooth 4-segment chamfered bevels
 * - Applies subtle 3D aerodynamic front-to-back taper & gentle convex doming so every armor plate
 *   catches silky studio light like injection-molded Bandai / Fortune Meow resin GK parts!
 */
export function extrudePoly(pts, depth, bevel = 0.018, opts = {}) {
  const hasExplicitCurves = pts.some((p) => p.length === 4);
  const shape = new THREE.Shape();

  if (hasExplicitCurves || pts.length < 3 || opts.sharpCorners) {
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].length === 4) {
        shape.quadraticCurveTo(pts[i][0], pts[i][1], pts[i][2], pts[i][3]);
      } else {
        shape.lineTo(pts[i][0], pts[i][1]);
      }
    }
    shape.closePath();
  } else {
    // Micro-fillet every sharp polygon corner smoothly (8% of shortest adjacent segment, capped at 0.035)
    const n = pts.length;
    const rFactor = opts.cornerFillet ?? 0.14;
    const getPt = (idx) => pts[(idx + n) % n];
    const startA = getPt(0);
    const prev0 = getPt(n - 1);
    const next0 = getPt(1);
    const dPrev0 = Math.hypot(startA[0] - prev0[0], startA[1] - prev0[1]);
    const dNext0 = Math.hypot(next0[0] - startA[0], next0[1] - startA[1]);
    const cut0 = Math.min(0.038, Math.min(dPrev0, dNext0) * rFactor);

    for (let i = 0; i < n; i++) {
      const prev = getPt(i - 1);
      const curr = getPt(i);
      const next = getPt(i + 1);
      const len1 = Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
      const len2 = Math.hypot(next[0] - curr[0], next[1] - curr[1]);
      const c = Math.min(0.038, Math.min(len1, len2) * rFactor);
      const pInX = len1 > 1e-5 ? curr[0] - ((curr[0] - prev[0]) / len1) * c : curr[0];
      const pInY = len1 > 1e-5 ? curr[1] - ((curr[1] - prev[1]) / len1) * c : curr[1];
      const pOutX = len2 > 1e-5 ? curr[0] + ((next[0] - curr[0]) / len2) * c : curr[0];
      const pOutY = len2 > 1e-5 ? curr[1] + ((next[1] - curr[1]) / len2) * c : curr[1];
      if (i === 0) shape.moveTo(pInX, pInY);
      else shape.lineTo(pInX, pInY);
      if (c > 1e-4) shape.quadraticCurveTo(curr[0], curr[1], pOutX, pOutY);
    }
    shape.closePath();
    void cut0;
  }

  const effBevel = bevel > 0 ? Math.max(bevel, Math.min(depth * 0.24, 0.024)) : 0;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: effBevel > 0,
    bevelThickness: effBevel,
    bevelSize: effBevel * 0.92,
    bevelSegments: 2,
    curveSegments: 6
  });
  geo.translate(0, 0, -depth * 0.5);

  // Apply subtle organic 3D surface sculpting: gentle convex pillowing & edge taper so armor never looks like flat slabs
  const pos = geo.attributes.position;
  if (pos && pos.count > 0 && depth > 0.015) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const cx = (bb.min.x + bb.max.x) * 0.5;
    const cy = (bb.min.y + bb.max.y) * 0.5;
    const hx = Math.max(0.02, (bb.max.x - bb.min.x) * 0.5);
    const hy = Math.max(0.02, (bb.max.y - bb.min.y) * 0.5);
    const hz = Math.max(0.01, (bb.max.z - bb.min.z) * 0.5);
    const taper = opts.taper ?? 0.055;
    const dome = opts.dome ?? Math.min(0.028, depth * 0.14);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const zn = THREE.MathUtils.clamp(z / hz, -1, 1);
      const rx = (x - cx) / hx;
      const ry = (y - cy) / hy;
      const r2 = Math.min(1.0, rx * rx + ry * ry);
      // Slight sculpted taper toward outer front face + gentle organic camber
      const s = 1 - Math.abs(zn) * taper;
      const nx = cx + (x - cx) * s;
      const ny = cy + (y - cy) * s;
      const nz = z + Math.sign(zn) * (1 - r2) * dome * Math.abs(zn);
      pos.setXYZ(i, nx, ny, nz);
    }
    pos.needsUpdate = true;
  }

  geo.computeVertexNormals();
  return geo;
}

// Multi-station 3D lofted shell builder for organically curved Gundam head, cheeks & compound armor plates
export function loftClosedSections(sections) {
  const rings = sections.length;
  const segs = sections[0].length;
  const positions = [];
  const indices = [];

  for (let r = 0; r < rings; r++) {
    for (let j = 0; j < segs; j++) {
      const p = sections[r][j];
      positions.push(p[0], p[1], p[2]);
    }
  }
  for (let r = 0; r < rings - 1; r++) {
    for (let j = 0; j < segs; j++) {
      const jn = (j + 1) % segs;
      const a = r * segs + j;
      const b = r * segs + jn;
      const c = (r + 1) * segs + jn;
      const d = (r + 1) * segs + j;
      indices.push(a, b, c, a, c, d);
    }
  }
  // Cap first and last rings cleanly
  const addCap = (ringIdx, reverse) => {
    const centerIdx = positions.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < segs; j++) {
      cx += sections[ringIdx][j][0];
      cy += sections[ringIdx][j][1];
      cz += sections[ringIdx][j][2];
    }
    positions.push(cx / segs, cy / segs, cz / segs);
    for (let j = 0; j < segs; j++) {
      const jn = (j + 1) % segs;
      const a = ringIdx * segs + j;
      const b = ringIdx * segs + jn;
      if (reverse) indices.push(centerIdx, b, a);
      else indices.push(centerIdx, a, b);
    }
  };
  addCap(0, true);
  addCap(rings - 1, false);

  // Guarantee outward-facing normals using signed mesh volume (fixes inside-out backface culling!)
  let signedVol6 = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;
    const ax = positions[i0], ay = positions[i0 + 1], az = positions[i0 + 2];
    const bx = positions[i1], by = positions[i1 + 1], bz = positions[i1 + 2];
    const cx = positions[i2], cy = positions[i2 + 1], cz = positions[i2 + 2];
    signedVol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  if (signedVol6 < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const tmp = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = tmp;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Lathe revolved rocket vernier bell / nozzle / warhead / barrel / hilt
export function latheCurve(pts2d, segs = 32) {
  const v2 = pts2d.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(v2, segs);
  geo.computeVertexNormals();
  return geo;
}

// Add realistic 3mm Gunpla male peg so exploded parts look like authentic snap-fit plastic pieces
export function addSnapPeg(parent, mat, dirVec, len = 0.13, rad = 0.036, offset = [0, 0, 0]) {
  const pegGeo = new THREE.CylinderGeometry(rad * 0.92, rad, len, 14);
  const peg = new THREE.Mesh(pegGeo, mat);
  peg.userData._verifiedMat = mat;
  peg.userData._matType = (mat && mat.userData && mat.userData.matType) || 'frame';
  const dir = new THREE.Vector3(...dirVec).normalize();
  peg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  peg.position.set(offset[0], offset[1], offset[2]).addScaledVector(dir, len * 0.5);
  parent.add(peg);
}

// Helper to wrap inner pose rotations cleanly (unaffected when client.js resets p.group.rotation!)
export function makePoseWrap(parent, rx = 0, ry = 0, rz = 0) {
  const wrap = new THREE.Group();
  wrap.rotation.set(rx, ry, rz);
  parent.add(wrap);
  return wrap;
}

// Helper to register an articulated/sculpted part unit mapped to a manual step, section, and seqOrder (1..4)
export function makePartUnit(partsRegistry, secId, step, seqOrder, runner, labelTag, pos, explodeVec, runnersMeta, buildFn, customHex = null, customMatType = null, opts = null) {
  const group = new THREE.Group();
  group.position.set(pos[0], pos[1], pos[2]);
  const mat = getRunnerMaterial(runner, runnersMeta, customHex, customMatType, opts);
  const meta = resolveRunnerMeta(runner, runnersMeta, opts);
  const matType = customMatType || meta.mat || 'armor';
  buildFn(group, mat, (geo, subMat = mat, subType = matType) => {
    const m = new THREE.Mesh(geo, subMat);
    return decorateMesh(m, subType);
  });

  const entry = {
    step,
    secId,
    seqOrder,
    runner,
    label: labelTag ? `${runner}(${labelTag})` : '',
    group,
    homePos: new THREE.Vector3(pos[0], pos[1], pos[2]),
    explodeVec: new THREE.Vector3(explodeVec[0], explodeVec[1], explodeVec[2]),
    matType
  };
  partsRegistry.push(entry);
  return group;
}

// Reusable Vernier Rocket Nozzle Bell (LatheGeometry parabolic contour + inner cone)
export function buildVernierBellMesh(group, outerMat, innerMat, mk, scale = 1.0) {
  const bellGeo = latheCurve([
    [0.06 * scale,  0.20 * scale],
    [0.10 * scale,  0.16 * scale],
    [0.16 * scale,  0.06 * scale],
    [0.23 * scale, -0.12 * scale],
    [0.24 * scale, -0.18 * scale],
    [0.21 * scale, -0.18 * scale],
    [0.15 * scale, -0.02 * scale],
    [0.08 * scale,  0.12 * scale]
  ], 28);
  group.add(mk(bellGeo, outerMat, 'metal'));
  const coneGeo = new THREE.ConeGeometry(0.11 * scale, 0.18 * scale, 20);
  const cone = mk(coneGeo, innerMat, 'gold');
  cone.rotation.x = Math.PI;
  cone.position.y = -0.03 * scale;
  group.add(cone);
}

/**
 * Builds one curved half of the iconic RX-93 Nu Gundam helmet clamshell:
 * side = -1 => LEFT half A1(13) closing from -X
 * side = +1 => RIGHT half A1(14) closing from +X
 * Matches p05_sec1_head.png Step 1-2 with curved dome half, sharp angular brow,
 * swept cheek guard, flared jaw vent, circular ear pod, temple Vulcan barrel & rear helmet skirt!
 */
function buildHelmetClamshellHalf(g, s, mat, coolGrayMat, frameMat, silverMat, darkMat, mk) {
  const domeMat = mat.clone();
  domeMat.side = THREE.DoubleSide;
  domeMat.userData = { matType: 'armor', baseColor: mat.userData ? mat.userData.baseColor : '#f4f6fa' };

  const phiStart = s < 0 ? -Math.PI * 0.5 : Math.PI * 0.66;
  const phiLen = Math.PI * 0.84;
  // High-resolution silky curved cranial dome (zero faceting!)
  const domeGeo = new THREE.SphereGeometry(0.348, 32, 22, phiStart, phiLen, 0.14, Math.PI * 0.58);
  domeGeo.scale(0.95, 0.96, 1.15);
  const dome = mk(domeGeo, domeMat, 'armor');
  dome.position.set(0, 0.032, -0.02);
  g.add(dome);

  const linerGeo = new THREE.SphereGeometry(0.314, 24, 16, phiStart, phiLen, 0.16, Math.PI * 0.54);
  linerGeo.scale(0.95, 0.96, 1.15);
  const liner = new THREE.Mesh(linerGeo, domeMat);
  liner.userData._verifiedMat = domeMat;
  liner.userData._matType = 'armor';
  liner.position.set(0, 0.032, -0.02);
  g.add(liner);

  // Fierce swept Katoki angular brow visor hood overhanging Twin-Eyes
  const browHalf = mk(extrudePoly([
    [0, 0.036], [s * 0.232, 0.072], [s * 0.260, -0.008], [s * 0.148, -0.040], [0, -0.022]
  ], 0.112, 0.014, { taper: 0.08, dome: 0.016 }));
  browHalf.position.set(0, 0.128, 0.228);
  browHalf.rotation.x = 0.25;
  browHalf.rotation.y = -s * 0.21;
  g.add(browHalf);

  // Swept aerodynamic Gundam cheek fairing hugging jawline tightly around A1(7)
  const cheek = mk(extrudePoly([
    [-0.24, 0.21], [0.15, 0.24], [0.27, 0.07],
    [0.24, -0.14], [0.06, -0.22], [-0.14, -0.235], [-0.27, -0.15]
  ], 0.072, 0.016, { taper: 0.09, dome: 0.018 }));
  cheek.rotation.y = s * (Math.PI / 2 - 0.24);
  cheek.position.set(s * 0.236, -0.048, 0.072);
  g.add(cheek);

  // Cool-gray recessed cheek split accent plate
  const cheekSplit = mk(extrudePoly([
    [-0.135, 0.095], [0.095, 0.115], [0.135, -0.075], [-0.115, -0.095]
  ], 0.036, 0.009, { taper: 0.08 }), coolGrayMat, 'armor');
  cheekSplit.rotation.y = s * (Math.PI / 2 - 0.24);
  cheekSplit.position.set(s * 0.270, -0.02, 0.042);
  g.add(cheekSplit);

  // Sculpted dark jaw intake duct with recessed vane
  const jawVent = mk(extrudePoly([
    [-0.092, 0.036], [0.102, 0.044], [0.082, -0.044], [-0.102, -0.034]
  ], 0.050, 0.008), darkMat, 'navy');
  jawVent.rotation.y = s * (Math.PI / 2 - 0.28);
  jawVent.position.set(s * 0.252, -0.152, 0.130);
  g.add(jawVent);

  // Multi-tiered circular mechanical ear pod + chamfered cap
  const earRing = mk(new THREE.CylinderGeometry(0.092, 0.098, 0.052, 28), frameMat, 'frame');
  earRing.rotation.z = Math.PI / 2;
  earRing.position.set(s * 0.314, -0.02, -0.03);
  g.add(earRing);

  const earCap = mk(new THREE.CylinderGeometry(0.050, 0.056, 0.066, 24), mat, 'armor');
  earCap.rotation.z = Math.PI / 2;
  earCap.position.set(s * 0.324, -0.02, -0.03);
  g.add(earCap);

  // Machined Chrome 60mm temple Vulcan gun barrel + dark muzzle bore
  const vulcan = mk(new THREE.CylinderGeometry(0.020, 0.026, 0.17, 18), silverMat, 'metal');
  vulcan.rotation.x = Math.PI / 2;
  vulcan.position.set(s * 0.228, 0.11, 0.19);
  g.add(vulcan);

  // Flared aerodynamic rear helmet skirt half
  const rearSkirt = mk(extrudePoly([
    [0, 0.06], [s * 0.27, 0.05], [s * 0.34, -0.20], [0, -0.19]
  ], 0.082, 0.016, { taper: 0.08, dome: 0.016 }));
  rearSkirt.rotation.x = 0.34;
  rearSkirt.position.set(0, -0.09, -0.30);
  g.add(rearSkirt);

  // Internal 3mm clamshell alignment pegs pointing toward center seam
  addSnapPeg(g, mat, [-s, 0, 0], 0.10, 0.024, [s * 0.16, 0.16, -0.14]);
  addSnapPeg(g, mat, [-s, 0, 0], 0.09, 0.022, [s * 0.20, -0.10, -0.12]);
}

export function buildSculptedNuGundam(sceneRoot, KIT) {
  const parts = [];
  const R = KIT.runners;

  // Shared Verified Farmer's Creation GK Palette Materials
  const pearlWhiteMat = getRunnerMaterial('A1', R);
  const coolGrayMat = getRunnerMaterial('A5', R);
  const midGrayMat = getRunnerMaterial('E3', R);
  const charcoalMat = getRunnerMaterial('A2', R);
  const frameMat = getRunnerMaterial('A8', R);
  const silverMat = getRunnerMaterial('G2', R);
  const orangeGoldMat = getRunnerMaterial('G1', R);
  const crimsonRedMat = getRunnerMaterial('A2', R, '#c82333', 'accent');
  const darkVisorMat = getRunnerMaterial('A9', R, '#11161f', 'navy');
  const e1Mat = getRunnerMaterial('E1', R);
  const e5Mat = getRunnerMaterial('E5', R);

  // =========================================================================
  // SEC 1: SCULPTED KATOKI / FORTUNE MEOW GUNDAM HEAD UNIT (Steps 1-1 .. 1-3)
  // =========================================================================

  // --- STEP 1-1: Contoured Twin-Eye Core, Rear Sensor, 3D Lofted Faceplate & Cranial Frame ---
  makePartUnit(parts, 1, '1-1', 1, 'G5', '6', [0, 8.66, 0.20], [0, 0.10, 0.48], R, (g, mat, mk) => {
    // Tapered central optical spine
    const tStem = mk(extrudePoly([
      [-0.048, -0.165], [0.048, -0.165], [0.062, 0.088], [-0.062, 0.088]
    ], 0.105, 0.012, { taper: 0.10 }), darkVisorMat, 'navy');
    g.add(tStem);

    // Swept contoured matte-obsidian twin-eye visor shroud (curved subtly backward at temples)
    for (const s of [-1, 1]) {
      const visorHalf = mk(extrudePoly([
        [0, 0.028], [s * 0.188, 0.056], [s * 0.172, -0.046], [0, -0.062]
      ], 0.082, 0.011, { taper: 0.09 }), darkVisorMat, 'navy');
      visorHalf.position.set(0, 0.022, 0.012);
      visorHalf.rotation.y = -s * 0.22;
      g.add(visorHalf);

      // Fierce faceted luminous emerald Gundam optics
      const eye = mk(extrudePoly([
        [s * 0.024, 0.008], [s * 0.150, 0.036], [s * 0.136, -0.019], [s * 0.024, -0.028]
      ], 0.040, 0.007, { taper: 0.12 }), mat, 'clear_green');
      eye.position.set(0, 0.022, 0.048);
      eye.rotation.y = -s * 0.22;
      g.add(eye);
      // Bandai Metallic Foil Sticker 181 (Twin Eyes)
      addDecalMesh(g, 'head_sensor', 0.112, 0.042, [s * 0.086, 0.024, 0.078], [0, -s * 0.22, s * 0.16], '181');
    }

    // Beveled forehead sensor light-pipe
    const topPipe = mk(extrudePoly([
      [-0.048, -0.022], [0.048, -0.022], [0.040, 0.034], [-0.040, 0.034]
    ], 0.12, 0.008), mat, 'clear_green');
    topPipe.position.set(0, 0.096, -0.01);
    g.add(topPipe);

    // Recessed chin mounting tongue
    const chinTab = mk(extrudePoly([
      [-0.038, -0.032], [0.038, -0.032], [0.032, 0.024], [-0.032, 0.024]
    ], 0.074, 0.008), darkVisorMat, 'navy');
    chinTab.position.set(0, -0.162, 0.032);
    g.add(chinTab);
  });

  makePartUnit(parts, 1, '1-1', 1, 'G6', '4', [0, 8.71, 0.02], [0, 0.06, -1.20], R, (g, mat, mk) => {
    const bar = mk(extrudePoly([
      [-0.042, -0.024], [0.042, -0.024], [0.038, 0.032], [-0.038, 0.032]
    ], 0.23, 0.009));
    g.add(bar);
    const rearLens = mk(extrudePoly([
      [-0.054, -0.036], [0.054, -0.036], [0.046, 0.042], [-0.046, 0.042]
    ], 0.056, 0.008));
    rearLens.position.set(0, 0.01, -0.14);
    g.add(rearLens);
    addSnapPeg(g, mat, [0, 0, 1], 0.08, 0.018, [0, 0, 0.10]);
  });

  // Sculpted 3D Multi-Station Lofted Gundam Faceplate A1(7) — Sharp Chiseled Nose Bridge & Tapered Cheek Planes!
  makePartUnit(parts, 1, '1-1', 2, 'A1', '7', [0, 8.545, 0.258], [0, -0.10, 1.35], R, (g, mat, mk) => {
    // Organic 3D multi-station lofted Gundam mask (5 vertical stations from upper brow bridge down to jaw tip)
    const faceLoft = loftClosedSections([
      // Station 0: Upper bridge tucked under emerald twin-eyes
      [[0, 0.130, 0.076], [0.076, 0.118, 0.050], [0.126, 0.102, -0.002], [0.094, 0.098, -0.050], [0, 0.104, -0.058], [-0.094, 0.098, -0.050], [-0.126, 0.102, -0.002], [-0.076, 0.118, 0.050]],
      // Station 1: Chiseled nose ridge & sculpted cheek peaks
      [[0, 0.052, 0.096], [0.082, 0.042, 0.062], [0.130, 0.020, -0.004], [0.096, 0.018, -0.056], [0, 0.022, -0.062], [-0.096, 0.018, -0.056], [-0.130, 0.020, -0.004], [-0.082, 0.042, 0.062]],
      // Station 2: Upper mouth-vent zone (sleek angled slant)
      [[0, -0.020, 0.088], [0.074, -0.028, 0.055], [0.114, -0.046, -0.006], [0.084, -0.046, -0.052], [0, -0.042, -0.058], [-0.084, -0.046, -0.052], [-0.114, -0.046, -0.006], [-0.074, -0.028, 0.055]],
      // Station 3: Lower face taper toward chin
      [[0, -0.086, 0.068], [0.055, -0.092, 0.042], [0.080, -0.102, -0.008], [0.058, -0.102, -0.044], [0, -0.100, -0.050], [-0.058, -0.102, -0.044], [-0.080, -0.102, -0.008], [-0.055, -0.092, 0.042]],
      // Station 4: Tapered lower jaw bevel
      [[0, -0.126, 0.044], [0.035, -0.126, 0.024], [0.046, -0.128, -0.010], [0.034, -0.128, -0.036], [0, -0.128, -0.042], [-0.034, -0.128, -0.036], [-0.046, -0.128, -0.010], [-0.035, -0.126, 0.024]]
    ]);
    const faceMesh = mk(faceLoft, mat, 'armor');
    g.add(faceMesh);

    // Subtle crisp dual Katoki mouth-vent grooves seated flush on front angled cheek planes
    for (const [vy, vz] of [[-0.014, 0.075], [-0.050, 0.067]]) {
      for (const s of [-1, 1]) {
        const slit = mk(extrudePoly([
          [-0.024, -0.0038], [0.024, -0.0038], [0.020, 0.0038], [-0.020, 0.0038]
        ], 0.008, 0.0015, { sharpCorners: true }), darkVisorMat, 'navy');
        slit.position.set(s * 0.040, vy, vz);
        slit.rotation.y = s * 0.38;
        slit.rotation.z = -s * 0.14;
        g.add(slit);
      }
    }

    // Faceted crimson chin guard tucked sharply under faceplate lip
    const chin = mk(extrudePoly([
      [-0.026, 0.022], [0.026, 0.022], [0.019, -0.042], [0, -0.052], [-0.019, -0.042]
    ], 0.064, 0.009, { taper: 0.15, dome: 0.009 }), crimsonRedMat, 'accent');
    chin.position.set(0, -0.130, 0.022);
    chin.rotation.x = -0.12;
    g.add(chin);
    addSnapPeg(g, mat, [0, 0, -1], 0.11, 0.024, [0, 0.01, -0.04]);
  });

  // Smoothly Arched Forehead Crown Collar C3(8)
  makePartUnit(parts, 1, '1-1', 3, 'C3', '8', [0, 8.75, 0.02], [0, 0.90, -0.75], R, (g, mat, mk) => {
    const uBand = mk(extrudePoly([
      [-0.235, -0.18], [-0.235, 0.11], [-0.16, 0.22, 0, 0.255], [0.16, 0.22, 0.235, 0.11], [0.235, -0.18],
      [0.165, -0.18],  [0.165, 0.09],  [0.11, 0.165, 0, 0.185],  [-0.11, 0.165, -0.165, 0.09], [-0.165, -0.18]
    ], 0.112, 0.015, { taper: 0.07 }));
    uBand.rotation.x = Math.PI / 2;
    g.add(uBand);

    const browLip = mk(extrudePoly([
      [-0.165, 0.036], [0, 0.068], [0.165, 0.036], [0.145, -0.028], [0, -0.042], [-0.145, -0.028]
    ], 0.054, 0.010, { taper: 0.10 }));
    browLip.position.set(0, 0.01, 0.225);
    g.add(browLip);
  });

  // Sculpted Organic Inner Cranial Skeleton Halves A2(7) & A2(6) (NO flat thick bricks!)
  for (const [s, tag] of [[-1, '7'], [1, '6']]) {
    makePartUnit(parts, 1, '1-1', 3, 'A2', tag, [s * 0.132, 8.64, -0.04], [s * 1.15, 0.15, -0.35], R, (g, mat, mk) => {
      // Curved partial cranial sphere shell for organic inner mechanical skull
      const skullCap = mk(new THREE.SphereGeometry(0.245, 22, 16, s < 0 ? Math.PI * 0.55 : -Math.PI * 0.45, Math.PI * 0.90, 0.25, Math.PI * 0.62), frameMat, 'frame');
      skullCap.scale.set(0.62, 0.92, 1.06);
      skullCap.position.set(-s * 0.03, 0.02, 0.0);
      g.add(skullCap);

      // Chamfered structural side truss plate
      const corePlate = mk(extrudePoly([
        [-0.19, -0.15], [0.16, -0.13], [0.20, 0.05], [0.11, 0.20], [-0.11, 0.21], [-0.21, 0.07]
      ], 0.068, 0.014, { taper: 0.10 }), frameMat, 'frame');
      corePlate.rotation.y = Math.PI / 2;
      g.add(corePlate);

      // Precision cylindrical ear socket hub + metallic inner bushing
      const earBoss = mk(new THREE.CylinderGeometry(0.066, 0.072, 0.068, 22), mat, 'navy');
      earBoss.rotation.z = Math.PI / 2;
      earBoss.position.set(s * 0.042, 0.0, -0.02);
      g.add(earBoss);

      const earInner = mk(new THREE.CylinderGeometry(0.034, 0.034, 0.078, 18), silverMat, 'metal');
      earInner.rotation.z = Math.PI / 2;
      earInner.position.set(s * 0.044, 0.0, -0.02);
      g.add(earInner);

      addSnapPeg(g, frameMat, [-s, 0, 0], 0.11, 0.024, [-s * 0.03, 0.06, -0.04]);
      addSnapPeg(g, frameMat, [-s, 0, 0], 0.11, 0.024, [-s * 0.03, -0.09, 0.04]);
    });
  }

  // --- STEP 1-2 (4 distinct parts — Left & Right Clamshell Helmet Halves + Top Camera + L-Bent Neck!) ---
  makePartUnit(parts, 1, '1-2', 1, 'A1', '13', [-0.012, 8.68, 0.0], [-1.55, 0.15, 0], R, (g, mat, mk) => {
    buildHelmetClamshellHalf(g, -1, mat, coolGrayMat, frameMat, silverMat, darkVisorMat, mk);
  });

  makePartUnit(parts, 1, '1-2', 1, 'G6', '8', [0, 9.01, 0.06], [0, 1.35, 0.25], R, (g, mat, mk) => {
    const camBody = mk(extrudePoly([
      [-0.20, -0.042], [0.22, -0.032], [0.18, 0.052], [-0.16, 0.048]
    ], 0.098, 0.011));
    camBody.rotation.y = Math.PI / 2;
    g.add(camBody);
    addSnapPeg(g, mat, [0, -1, 0], 0.08, 0.020, [0, -0.03, 0]);
  });

  makePartUnit(parts, 1, '1-2', 2, 'G3', '3', [0, 8.28, -0.02], [0, -1.25, 0], R, (g, mat, mk) => {
    const lowerBall = mk(new THREE.SphereGeometry(0.112, 24, 18));
    lowerBall.position.set(0, -0.09, 0.02);
    g.add(lowerBall);

    const stem = mk(new THREE.CylinderGeometry(0.070, 0.092, 0.22, 22));
    stem.position.set(0, 0.04, 0.0);
    stem.rotation.x = 0.26;
    g.add(stem);

    const upperCollar = mk(new THREE.CylinderGeometry(0.095, 0.085, 0.08, 22));
    upperCollar.position.set(0, 0.15, -0.03);
    g.add(upperCollar);

    const topPeg = mk(new THREE.SphereGeometry(0.088, 20, 16));
    topPeg.position.set(0, 0.22, -0.03);
    g.add(topPeg);
  });

  makePartUnit(parts, 1, '1-2', 3, 'A1', '14', [0.012, 8.68, 0.0], [1.55, 0.15, 0], R, (g, mat, mk) => {
    buildHelmetClamshellHalf(g, 1, mat, coolGrayMat, frameMat, silverMat, darkVisorMat, mk);
  });

  // --- STEP 1-3 (3 distinct parts — Razor-Tapered Katoki 4-Blade V-Fin, Crimson Crest, Curved Mohawk) ---
  makePartUnit(parts, 1, '1-3', 1, 'G1', '26', [0, 8.85, 0.34], [0, 0.35, 1.55], R, (g, mat, mk) => {
    for (const s of [-1, 1]) {
      const notchArm = mk(extrudePoly([
        [0, -0.056], [s * 0.058, 0.010], [s * 0.036, 0.042], [0, -0.016]
      ], 0.024, 0.005, { sharpCorners: true, taper: 0.18 }));
      g.add(notchArm);

      // Sleek razor-pointed MG RX-93 Nu Gundam outer V-Fin blade (authentic tapered silhouette!)
      const outerBlade = mk(extrudePoly([
        [s * 0.028, -0.020],
        [s * 0.42,  0.145],
        [s * 0.80,  0.352],
        [s * 0.77,  0.372],
        [s * 0.38,  0.195],
        [s * 0.032, 0.030]
      ], 0.022, 0.005, { sharpCorners: true, taper: 0.28, dome: 0.006 }));
      outerBlade.rotation.y = -s * 0.22;
      g.add(outerBlade);

      // Steeper razor-pointed inner Nu Gundam V-Fin blade
      const innerBlade = mk(extrudePoly([
        [s * 0.030, 0.024],
        [s * 0.28,  0.245],
        [s * 0.51,  0.482],
        [s * 0.485, 0.496],
        [s * 0.24,  0.282],
        [s * 0.022, 0.068]
      ], 0.020, 0.004, { sharpCorners: true, taper: 0.28, dome: 0.005 }));
      innerBlade.rotation.y = -s * 0.15;
      g.add(innerBlade);
    }
    addSnapPeg(g, mat, [0, 0, -1], 0.10, 0.022, [0, -0.01, -0.02]);
  });

  makePartUnit(parts, 1, '1-3', 2, 'A2', '5', [0, 8.85, 0.375], [0, 0.20, 2.05], R, (g, mat, mk) => {
    const crest = mk(extrudePoly([
      [0, 0.106], [0.056, 0.024], [0.038, -0.078], [-0.038, -0.078], [-0.056, 0.024]
    ], 0.054, 0.010, { sharpCorners: true, taper: 0.22, dome: 0.010 }));
    g.add(crest);
    addSnapPeg(g, mat, [0, 0, -1], 0.12, 0.024, [0, 0, -0.03]);
  }, '#c82333', 'accent');

  makePartUnit(parts, 1, '1-3', 3, 'A1', '9', [0, 9.04, -0.02], [0, 1.45, 0], R, (g, mat, mk) => {
    const mohawk = mk(extrudePoly([
      [-0.37, -0.055], [-0.25, 0.090], [0.06, 0.124], [0.32, 0.100], [0.38, -0.035], [0.22, -0.045], [-0.22, -0.045]
    ], 0.138, 0.018, { taper: 0.10, dome: 0.016 }));
    mohawk.rotation.y = Math.PI / 2;
    g.add(mohawk);
    const lensFront = mk(extrudePoly([
      [-0.040, -0.020], [0.040, -0.020], [0.034, 0.020], [-0.034, 0.020]
    ], 0.028, 0.005), getRunnerMaterial('G5', R), 'clear_green');
    lensFront.position.set(0, 0.04, 0.34);
    g.add(lensFront);
    // Metallic Foil Crown Camera Stickers 179 (Front) & 180 (Rear)
    addDecalMesh(g, 'head_sensor', 0.076, 0.038, [0, 0.042, 0.362], [0, 0, 0], '179');
    addDecalMesh(g, 'head_sensor', 0.070, 0.034, [0, 0.038, -0.362], [0, Math.PI, 0], '180');
    addSnapPeg(g, mat, [0, -1, 0], 0.08, 0.022, [0, -0.04, -0.14]);
    addSnapPeg(g, mat, [0, -1, 0], 0.08, 0.022, [0, -0.04, 0.14]);
  });

  // =========================================================================
  // SEC 2: HEROIC V-TAPER FORTUNE MEOW CHEST & TORSO (Steps 2-1 .. 2-10)
  // Broad Stealth-Charcoal carapace + Pearl White/Cool Gray layered splits + Burnt-Orange vents
  // =========================================================================

  // --- STEP 2-1: Deep-Seated Waist Ball Post, Polycap Bellows & Contoured Lower Waist Cuff ---
  makePartUnit(parts, 2, '2-1', 1, 'G3', '7', [0, 6.24, 0], [0, -1.30, 0], R, (g, mat, mk) => {
    g.add(mk(new THREE.SphereGeometry(0.19, 20, 16)));
    const post = mk(new THREE.CylinderGeometry(0.17, 0.21, 0.34, 18));
    post.position.y = 0.14;
    g.add(post);
    // Mechanical articulated bellows flange (tucks cleanly inside pelvis socket when seated!)
    const flange = mk(new THREE.CylinderGeometry(0.30, 0.32, 0.14, 24), charcoalMat, 'navy');
    flange.position.y = -0.07;
    g.add(flange);
    const lowerShaft = mk(new THREE.CylinderGeometry(0.18, 0.19, 0.28, 20));
    lowerShaft.position.y = -0.22;
    g.add(lowerShaft);
    const lowerBall = mk(new THREE.SphereGeometry(0.195, 18, 14));
    lowerBall.position.y = -0.36;
    g.add(lowerBall);
  });
  makePartUnit(parts, 2, '2-1', 1, 'A3', '24', [-0.14, 6.36, 0], [-1.15, 0, 0], R, (g, mat, mk) => {
    const pin = mk(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 14));
    pin.rotation.z = Math.PI / 2;
    g.add(pin);
  });
  makePartUnit(parts, 2, '2-1', 2, 'A1', '8', [0, 6.32, 0.04], [0, -0.75, 1.15], R, (g, mat, mk) => {
    // Contoured pearl-white lower waist cuff wrapping flush down onto pelvis collar
    const cuff = mk(extrudePoly([
      [-0.31, -0.19], [0.31, -0.19], [0.35, 0.16], [-0.35, 0.16]
    ], 0.44, 0.018));
    g.add(cuff);
    const sideTrim = mk(extrudePoly([
      [-0.35, -0.15], [0.35, -0.15], [0.33, 0.06], [-0.33, 0.06]
    ], 0.36, 0.014), coolGrayMat, 'armor');
    sideTrim.position.y = -0.04;
    g.add(sideTrim);
  });
  makePartUnit(parts, 2, '2-1', 2, 'A3', '23', [0, 6.54, 0], [0, 0.95, 0], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.18, -0.07], [0.18, -0.07], [0.14, 0.10], [-0.14, 0.10]], 0.26, 0.014)));
  });
  makePartUnit(parts, 2, '2-1', 3, 'A3', '16', [0, 6.80, -0.04], [0, 0.65, 1.05], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([
      [-0.25, -0.28], [0.25, -0.28], [0.33, -0.06], [0.30, 0.28], [-0.30, 0.28], [-0.33, -0.06]
    ], 0.22, 0.018)));
  });
  makePartUnit(parts, 2, '2-1', 3, 'A3', '15', [0, 6.80, -0.22], [0, 0.65, -1.25], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([
      [-0.26, -0.28], [0.26, -0.28], [0.34, 0.04], [0.29, 0.30], [-0.29, 0.30], [-0.34, 0.04]
    ], 0.20, 0.018)));
    for (const ry of [-0.14, 0.04, 0.20]) {
      const rib = mk(extrudePoly([[-0.18, -0.035], [0.18, -0.035], [0.15, 0.035], [-0.15, 0.035]], 0.26, 0.010));
      rib.position.y = ry;
      g.add(rib);
    }
  });

  // --- STEP 2-2: Central Cockpit Core, Upper Shoulder Loops & Flank Latches ---
  makePartUnit(parts, 2, '2-2', 1, 'A3', '27', [0, 7.12, 0.02], [0, 0.95, 1.15], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([
      [-0.36, -0.26], [0.36, -0.26], [0.46, 0.04], [0.38, 0.28], [-0.38, 0.28], [-0.46, 0.04]
    ], 0.52, 0.020)));
  });
  makePartUnit(parts, 2, '2-2', 1, 'A1', '21', [0, 6.84, 0.30], [0, 0, 1.50], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([
      [-0.25, 0.20], [0.25, 0.20], [0.20, -0.10], [0, -0.22], [-0.20, -0.10]
    ], 0.16, 0.018)));
  });
  for (const s of [-1, 1]) {
    makePartUnit(parts, 2, '2-2', 2, 'A3', s < 0 ? '1' : '2', [s * 0.42, 7.34, 0.0], [s * 1.10, 0.95, 0], R, (g, mat, mk) => {
      const loop = mk(new THREE.TorusGeometry(0.11, 0.032, 10, 18));
      loop.rotation.y = Math.PI / 2;
      g.add(loop);
    });
    makePartUnit(parts, 2, '2-2', 3, 'A2', s < 0 ? '2' : '1', [s * 0.38, 6.86, 0.04], [s * 1.35, 0, 0.45], R, (g, mat, mk) => {
      const clip = mk(extrudePoly([[-0.18, -0.14], [0.18, -0.14], [0.20, 0.14], [-0.16, 0.14]], 0.12, 0.014));
      clip.rotation.y = Math.PI / 2;
      g.add(clip);
    });
  }

  // --- STEP 2-3: Slim V-Tapered Tiered Abdomen Armor & Exposed Chrome/Orange Hydraulic Pistons ---
  makePartUnit(parts, 2, '2-3', 1, 'A1', '25', [0, 6.42, 0.30], [0, -0.35, 1.50], R, (g, mat, mk) => {
    const tier1 = mk(extrudePoly([
      [-0.31, 0.17], [0.31, 0.17], [0.24, -0.07], [0, -0.20], [-0.24, -0.07]
    ], 0.22, 0.018));
    g.add(tier1);
    const keel = mk(extrudePoly([[-0.072, -0.20], [0.072, -0.20], [0.095, 0.18], [-0.095, 0.18]], 0.26, 0.012), coolGrayMat, 'armor');
    g.add(keel);
  });
  makePartUnit(parts, 2, '2-3', 2, 'A1', '6', [0, 6.66, 0.36], [0, -0.10, 1.75], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.24, -0.13], [0.24, -0.13], [0.28, 0.14], [-0.28, 0.14]], 0.13, 0.016)));
  });
  for (const s of [-1, 1]) {
    makePartUnit(parts, 2, '2-3', 2, 'A6', s < 0 ? '8' : '10', [s * 0.39, 6.62, 0.06], [s * 1.25, -0.10, 0.25], R, (g, mat, mk) => {
      const bracket = mk(extrudePoly([[-0.18, -0.18], [0.18, -0.18], [0.16, 0.18], [-0.16, 0.18]], 0.09, 0.012));
      bracket.rotation.y = Math.PI / 2;
      g.add(bracket);
      const cyl = mk(new THREE.CylinderGeometry(0.042, 0.042, 0.48, 16), silverMat, 'metal');
      cyl.position.set(s * 0.055, 0.0, 0.14);
      cyl.rotation.z = -s * 0.12;
      g.add(cyl);
      const sleeve = mk(new THREE.CylinderGeometry(0.064, 0.064, 0.20, 16), orangeGoldMat, 'gold');
      sleeve.position.set(s * 0.055, -0.11, 0.14);
      sleeve.rotation.z = -s * 0.12;
      g.add(sleeve);
    });
    makePartUnit(parts, 2, '2-3', 3, 'A1', s < 0 ? '2' : '1', [s * 0.44, 6.60, 0.03], [s * 1.65, 0.05, 0.35], R, (g, mat, mk) => {
      const rib = mk(extrudePoly([
        [-0.27, -0.25], [0.22, -0.26], [0.30, 0.08], [0.22, 0.26], [-0.24, 0.24]
      ], 0.14, 0.016));
      rib.rotation.y = Math.PI / 2;
      rib.rotation.z = -s * 0.10;
      g.add(rib);
      addSnapPeg(g, mat, [-s, 0, 0], 0.10, 0.028);
    });
  }

  // --- STEP 2-4: Glowing Emerald Psycho-Frame Cockpit Hatch + Crimson Jewel & Collar Pedestal ---
  makePartUnit(parts, 2, '2-4', 1, 'G5', '4', [0, 7.22, 0.38], [0, 0.25, 1.95], R, (g, mat, mk) => {
    g.add(mk(new THREE.SphereGeometry(0.155, 22, 18)));
  });
  makePartUnit(parts, 2, '2-4', 1, 'A2', '10', [0, 7.18, 0.50], [0, 0.20, 1.60], R, (g, mat, mk) => {
    const hatch = mk(extrudePoly([
      [-0.20, -0.30], [0.20, -0.30], [0.24, 0.10], [0.14, 0.30], [-0.14, 0.30], [-0.24, 0.10]
    ], 0.20, 0.020));
    hatch.rotation.x = -0.18;
    g.add(hatch);
    // Signature crimson cockpit hatch center accent jewel
    const redJewel = mk(extrudePoly([[-0.085, -0.11], [0.085, -0.11], [0.10, 0.08], [0, 0.14], [-0.10, 0.08]], 0.06, 0.008), crimsonRedMat, 'accent');
    redJewel.position.set(0, -0.02, 0.11);
    redJewel.rotation.x = -0.18;
    g.add(redJewel);
    addSnapPeg(g, mat, [0, 0, -1], 0.14, 0.038);
  });
  makePartUnit(parts, 2, '2-4', 2, 'A1', '23', [0, 7.16, 0.32], [0, 0.20, 1.25], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.28, -0.24], [0.28, -0.24], [0.30, 0.24], [-0.30, 0.24]], 0.14, 0.016)));
  });
  makePartUnit(parts, 2, '2-4', 3, 'A3', '17', [0, 7.98, 0.02], [0, 1.25, 0.20], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.32, -0.12], [0.32, -0.12], [0.36, 0.08], [-0.36, 0.08]], 0.44, 0.016)));
  });
  makePartUnit(parts, 2, '2-4', 3, 'A1', '16', [0, 8.13, 0.04], [0, 1.50, 0.35], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([
      [-0.38, -0.09], [0.38, -0.09], [0.46, 0.04], [0.28, 0.13], [-0.28, 0.13], [-0.46, 0.04]
    ], 0.48, 0.018)));
  });

  // --- STEP 2-5: Broad V-Taper C-Arch Ribcage Inner Frames (L/R) ---
  for (const s of [-1, 1]) {
    makePartUnit(parts, 2, '2-5', s < 0 ? 1 : 2, 'A3', s < 0 ? '13' : '14', [s * 0.58, 7.52, 0.02], [s * 1.55, 0.28, 0], R, (g, mat, mk) => {
      const ribCage = mk(extrudePoly([
        [-0.22, -0.40], [0.22, -0.36], [0.38, -0.04], [0.34, 0.38], [-0.18, 0.40], [-0.30, 0.10]
      ], 0.64, 0.022));
      if (s < 0) ribCage.scale.x = -1;
      g.add(ribCage);
      const drum = mk(new THREE.CylinderGeometry(0.19, 0.19, 0.24, 18));
      drum.rotation.z = Math.PI / 2;
      drum.position.set(s * 0.26, 0.18, 0);
      g.add(drum);
    });
  }

  // --- STEP 2-6: Pull-Out Polycap Shoulder Swing Sockets (x2 L/R) ---
  for (const s of [-1, 1]) {
    makePartUnit(parts, 2, '2-6', s < 0 ? 1 : 2, 'G4', s < 0 ? '10' : '7', [s * 1.06, 7.74, 0], [s * 1.65, 0.78, 0], R, (g, mat, mk) => {
      const sock = mk(new THREE.CylinderGeometry(0.18, 0.18, 0.46, 20));
      sock.rotation.z = Math.PI / 2;
      g.add(sock);
      const peg = mk(new THREE.CylinderGeometry(0.085, 0.085, 0.38, 16));
      peg.rotation.z = Math.PI / 2;
      peg.position.x = s * 0.30;
      g.add(peg);
      const baseBlock = mk(extrudePoly([[-0.12, -0.13], [0.12, -0.13], [0.11, 0.13], [-0.11, 0.13]], 0.24, 0.016), frameMat, 'frame');
      baseBlock.position.set(-s * 0.14, -0.10, 0);
      g.add(baseBlock);
    });
  }

  // --- STEP 2-7: Backplate with Dual Backpack Ports, Collar Heat Sinks & Front Truss ---
  makePartUnit(parts, 2, '2-7', 1, 'A2', '11', [0, 7.50, -0.45], [0, 0.30, -1.65], R, (g, mat, mk) => {
    const backArmor = mk(extrudePoly([
      [-0.56, -0.46], [0.56, -0.46], [0.74, 0.10], [0.56, 0.48], [-0.56, 0.48], [-0.74, 0.10]
    ], 0.16, 0.022));
    g.add(backArmor);
    for (const s of [-1, 1]) {
      const port = mk(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 16), frameMat, 'frame');
      port.rotation.x = Math.PI / 2;
      port.position.set(s * 0.30, 0.08, -0.08);
      g.add(port);
    }
  });
  for (const s of [-1, 1]) {
    makePartUnit(parts, 2, '2-7', 2, 'G1', s < 0 ? '16' : '15', [s * 0.52, 8.00, 0.26], [s * 0.85, 1.35, 0.80], R, (g, mat, mk) => {
      g.add(mk(extrudePoly([[-0.18, -0.055], [0.18, -0.055], [0.14, 0.065], [-0.14, 0.065]], 0.24, 0.012)));
    });
  }
  makePartUnit(parts, 2, '2-7', 3, 'A2', '9', [0, 7.82, 0.35], [0, 0.90, 1.45], R, (g, mat, mk) => {
    const upperDeck = mk(extrudePoly([[-0.48, -0.10], [0.48, -0.10], [0.40, 0.15], [-0.40, 0.15]], 0.26, 0.016));
    upperDeck.rotation.x = -0.24;
    g.add(upperDeck);
  });

  // --- STEP 2-8: Layered White/Charcoal Collar Guards & Top Chest Sensor Pod ---
  makePartUnit(parts, 2, '2-8', 1, 'A2', '13', [0, 8.16, -0.22], [0, 1.45, -0.85], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.40, -0.10], [0.40, -0.10], [0.34, 0.13], [-0.34, 0.13]], 0.22, 0.016)));
  });
  makePartUnit(parts, 2, '2-8', 2, 'G6', '5', [0, 8.20, 0.42], [0, 1.65, 1.25], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.08, -0.04], [0.08, -0.04], [0.06, 0.05], [-0.06, 0.05]], 0.10, 0.008)));
  });
  makePartUnit(parts, 2, '2-8', 3, 'A2', '12', [0, 8.16, 0.10], [0, 1.50, 0.40], R, (g, mat, mk) => {
    for (const s of [-1, 1]) {
      const col = mk(extrudePoly([[-0.085, -0.14], [0.085, -0.14], [0.065, 0.18], [-0.065, 0.14]], 0.56, 0.016));
      col.position.x = s * 0.36;
      col.rotation.z = -s * 0.14;
      g.add(col);
      // Crisp Pearl White Fortune Meow upper collar edge trim
      const whiteTrim = mk(extrudePoly([[-0.055, -0.04], [0.055, -0.04], [0.045, 0.10], [-0.045, 0.08]], 0.50, 0.010), pearlWhiteMat, 'armor');
      whiteTrim.position.set(s * 0.42, 0.06, 0.02);
      whiteTrim.rotation.z = -s * 0.14;
      g.add(whiteTrim);
    }
  });

  // --- STEP 2-9: Multi-Faceted Broad Stealth-Charcoal Chest Cowls + Layered GK Pearl-White Splits ---
  for (const s of [-1, 1]) {
    makePartUnit(parts, 2, '2-9', s < 0 ? 1 : 2, 'A2', s < 0 ? '15' : '16', [s * 0.64, 7.52, 0.18], [s * 1.75, 0.20, 0.65], R, (g, mat, mk) => {
      // Sharp forward-jutting Stealth Charcoal pectoral carapace
      const cowl = mk(extrudePoly([
        [-0.42, -0.44], [0.50, -0.34], [0.60, 0.08], [0.26, 0.45], [-0.42, 0.42]
      ], 0.68, 0.024));
      cowl.rotation.y = s < 0 ? -Math.PI / 2 : Math.PI / 2;
      if (s < 0) cowl.scale.x = -1;
      cowl.rotation.z = -s * 0.08;
      g.add(cowl);

      // Iconic Fortune Meow Pearl-White layered upper-chest armor trim & flank cheek
      const topWhiteSplit = mk(extrudePoly([
        [-0.22, -0.06], [0.26, -0.04], [0.18, 0.11], [-0.20, 0.12]
      ], 0.36, 0.012), pearlWhiteMat, 'armor');
      topWhiteSplit.position.set(s * 0.04, 0.39, 0.16);
      topWhiteSplit.rotation.x = 0.26;
      topWhiteSplit.rotation.z = -s * 0.12;
      g.add(topWhiteSplit);

      const sideGraySplit = mk(extrudePoly([
        [-0.18, -0.26], [0.20, -0.22], [0.24, 0.18], [-0.16, 0.22]
      ], 0.08, 0.012), coolGrayMat, 'armor');
      sideGraySplit.rotation.y = Math.PI / 2;
      sideGraySplit.position.set(s * 0.34, -0.02, 0.08);
      g.add(sideGraySplit);

      // Upper Chest Stealth-Charcoal Water-Slide Stencil (Right: E.F.S.F., Left: RX-93)
      addDecalMesh(
        g,
        s > 0 ? 'chest_mark_L' : 'chest_mark_R',
        0.34,
        0.18,
        [s * 0.02, 0.23, 0.465],
        [-0.58, s * 0.08, 0]
      );

      addSnapPeg(g, mat, [-s, 0, 0], 0.16, 0.040);
    });
  }

  // --- STEP 2-10: Sharp Center Sternum & 4-Fin Slatted Burnt-Orange Chest Louver Vents ---
  makePartUnit(parts, 2, '2-10', 1, 'A2', '8', [0, 7.58, 0.58], [0, 0.20, 1.75], R, (g, mat, mk) => {
    const stern = mk(extrudePoly([[-0.22, -0.25], [0.22, -0.25], [0.18, 0.28], [-0.18, 0.28]], 0.26, 0.020));
    stern.rotation.x = -0.18;
    g.add(stern);
  });
  makePartUnit(parts, 2, '2-10', 1, 'C3', '7', [0, 7.84, 0.60], [0, 0.65, 1.95], R, (g, mat, mk) => {
    const cap = mk(extrudePoly([[-0.18, -0.06], [0.18, -0.06], [0.14, 0.07], [-0.14, 0.07]], 0.19, 0.012), pearlWhiteMat, 'armor');
    cap.rotation.x = -0.20;
    g.add(cap);
  });
  for (const s of [-1, 1]) {
    makePartUnit(parts, 2, '2-10', 2, 'G1', s < 0 ? '10' : '11', [s * 0.62, 7.47, 0.63], [s * 0.65, 0, 1.85], R, (g, mat, mk) => {
      const frame = mk(extrudePoly([[-0.23, -0.15], [0.23, -0.15], [0.21, 0.15], [-0.21, 0.15]], 0.08, 0.012));
      frame.rotation.x = -0.22;
      frame.rotation.y = s * 0.12;
      g.add(frame);
      const darkBack = mk(extrudePoly([[-0.18, -0.115], [0.18, -0.115], [0.165, 0.115], [-0.165, 0.115]], 0.044, 0.006), darkVisorMat, 'navy');
      darkBack.position.z = 0.01;
      darkBack.rotation.x = -0.22;
      darkBack.rotation.y = s * 0.12;
      g.add(darkBack);
      for (let k = -1.5; k <= 1.5; k += 1) {
        const slat = mk(extrudePoly([[-0.175, -0.012], [0.175, -0.012], [0.168, 0.012], [-0.168, 0.012]], 0.064, 0.004));
        slat.position.set(0, k * 0.056, 0.036);
        slat.rotation.x = -0.48;
        slat.rotation.y = s * 0.12;
        g.add(slat);
      }
    });
  }

  // =========================================================================
  // SEC 3: PROUD SWEPT PAULDRONS & ATHLETIC FORWARD-BENT ARMS (Steps 3-2 .. 3-16)
  // Upper arm angles subtly outward; Forearm bends athletically 16° forward!
  // =========================================================================
  for (const s of [-1, 1]) {
    const shX = s * 1.66;
    const elbX = s * 1.80, elbY = 6.66, elbZ = -0.04;
    const midForeX = s * 1.84, midForeY = 6.11, midForeZ = 0.12;
    const wrX = s * 1.88, wrY = 5.56, wrZ = 0.28;
    const foreRX = -0.283;
    const foreRZ = s * 0.072;

    // --- STEP 3-2: Athletic Angled Bicep Frame & Double-Joint Elbow Drum (x2) ---
    makePartUnit(parts, 3, '3-2', 1, 'A8', s < 0 ? '9' : '', [s * 1.74, 7.10, -0.02], [s * 1.25, 0.75, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0.04, 0, s * 0.14);
      pw.add(mk(new THREE.CylinderGeometry(0.175, 0.165, 0.78, 18)));
      const elbowDrum = mk(new THREE.CylinderGeometry(0.19, 0.19, 0.36, 20));
      elbowDrum.rotation.z = Math.PI / 2;
      elbowDrum.position.set(0, -0.42, -0.01);
      pw.add(elbowDrum);
    });
    makePartUnit(parts, 3, '3-2', 2, 'G3', s < 0 ? '14' : '', [elbX, elbY, elbZ], [s * 1.35, 0.20, -0.55], R, (g, mat, mk) => {
      const jCyl = mk(new THREE.CylinderGeometry(0.135, 0.135, 0.38, 18));
      jCyl.rotation.z = Math.PI / 2;
      g.add(jCyl);
    });
    makePartUnit(parts, 3, '3-2', 3, 'A5', s < 0 ? '16' : '', [s * 1.73, 7.16, -0.01], [s * 1.45, 0.90, 0.35], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0.04, 0, s * 0.14);
      // Layered Pearl White + Cool-Gray faceted bicep armor
      pw.add(mk(extrudePoly([[-0.22, -0.28], [0.22, -0.28], [0.25, 0.28], [-0.25, 0.28]], 0.42, 0.018), pearlWhiteMat, 'armor'));
      const accent = mk(extrudePoly([[-0.14, -0.18], [0.14, -0.18], [0.16, 0.18], [-0.16, 0.18]], 0.46, 0.012), mat, 'armor');
      pw.add(accent);
    });
    makePartUnit(parts, 3, '3-2', 3, 'C6', s < 0 ? '1' : '', [shX, 7.56, 0], [s * 1.05, 1.15, 0], R, (g, mat, mk) => {
      g.add(mk(new THREE.CylinderGeometry(0.225, 0.225, 0.22, 20)));
    });

    // --- STEP 3-3: Athletic Forward-Bent Forearm Mechanical Skeleton & Wrist Pivot (x2) ---
    makePartUnit(parts, 3, '3-3', 1, 'A8', s < 0 ? '12' : '', [midForeX, midForeY, midForeZ], [s * 1.20, -0.35, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX, 0, foreRZ);
      pw.add(mk(extrudePoly([[-0.155, -0.48], [0.155, -0.48], [0.18, 0.48], [-0.18, 0.48]], 0.35, 0.018)));
    });
    makePartUnit(parts, 3, '3-3', 2, 'G3', s < 0 ? '13' : '', [wrX, wrY + 0.10, wrZ - 0.03], [s * 1.10, -0.95, 0.30], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX, 0, foreRZ);
      pw.add(mk(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 16)));
      const goldPin = mk(new THREE.CylinderGeometry(0.032, 0.032, 0.28, 12), e5Mat, 'gold');
      goldPin.position.set(s * 0.08, 0.14, 0.10);
      pw.add(goldPin);
    });
    makePartUnit(parts, 3, '3-3', 3, 'G5', s < 0 ? '1' : '', [midForeX, midForeY + 0.16, midForeZ + 0.19], [s * 1.30, 0.10, 1.20], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX, 0, foreRZ);
      pw.add(mk(extrudePoly([[-0.048, -0.085], [0.048, -0.085], [0.048, 0.085], [-0.048, 0.085]], 0.055, 0.006)));
    });

    // --- STEP 3-4: Layered Hexagonal Forearm Cheek Plates & Burnt-Orange Fins (x2) ---
    makePartUnit(parts, 3, '3-4', 1, 'B2', s < 0 ? '17' : '', [elbX, elbY - 0.04, elbZ - 0.22], [s * 1.10, 0.30, -1.25], R, (g, mat, mk) => {
      const elbCap = mk(extrudePoly([[-0.16, -0.15], [0.16, -0.15], [0.14, 0.18], [-0.14, 0.18]], 0.13, 0.015));
      g.add(elbCap);
    });
    makePartUnit(parts, 3, '3-4', 2, 'A5', s < 0 ? '14' : '15', [midForeX + s * 0.18, midForeY, midForeZ], [s * 1.80, 0, 0.40], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX, 0, foreRZ);
      const sidePlate = mk(extrudePoly([
        [-0.25, -0.46], [0.23, -0.40], [0.28, 0.30], [0.14, 0.48], [-0.23, 0.44]
      ], 0.13, 0.018), pearlWhiteMat, 'armor');
      sidePlate.rotation.y = Math.PI / 2;
      pw.add(sidePlate);
      const gkPanel = mk(extrudePoly([[-0.14, -0.32], [0.14, -0.28], [0.16, 0.22], [-0.14, 0.26]], 0.05, 0.010), mat, 'armor');
      gkPanel.rotation.y = Math.PI / 2;
      gkPanel.position.x = s * 0.065;
      pw.add(gkPanel);
      addSnapPeg(pw, mat, [-s, 0, 0], 0.11, 0.028);
    });
    makePartUnit(parts, 3, '3-4', 3, 'E4', s < 0 ? '2' : '3', [midForeX + s * 0.24, midForeY + 0.20, midForeZ + 0.11], [s * 2.05, 0.20, 0.85], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX, 0, foreRZ);
      pw.add(mk(extrudePoly([[-0.042, -0.11], [0.042, -0.11], [0.042, 0.11], [-0.042, 0.11]], 0.13, 0.008)));
    });

    // --- STEP 3-5: Inner Forearm Armor Shell & Elbow Clamp (x2) ---
    makePartUnit(parts, 3, '3-5', 1, 'A8', s < 0 ? '13' : '', [midForeX - s * 0.12, midForeY + 0.28, midForeZ - 0.08], [s * 0.70, 0.20, -1.10], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX, 0, foreRZ);
      const clamp = mk(extrudePoly([[-0.14, -0.15], [0.14, -0.15], [0.14, 0.15], [-0.14, 0.15]], 0.12, 0.014));
      clamp.rotation.y = Math.PI / 2;
      pw.add(clamp);
    });
    makePartUnit(parts, 3, '3-5', 2, 'A5', s < 0 ? '12' : '', [midForeX - s * 0.16, midForeY, midForeZ], [s * 0.60, 0, -1.25], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX, 0, foreRZ);
      const inPlate = mk(extrudePoly([[-0.22, -0.44], [0.22, -0.44], [0.24, 0.44], [-0.20, 0.44]], 0.12, 0.016));
      inPlate.rotation.y = Math.PI / 2;
      pw.add(inPlate);
    });

    // --- STEP 3-6: Stealth Charcoal Wrist Cuff Ring (x2) ---
    makePartUnit(parts, 3, '3-6', 1, 'A6', s < 0 ? '9' : '', [wrX, wrY, wrZ], [s * 1.00, -1.15, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX, 0, foreRZ);
      pw.add(mk(extrudePoly([[-0.21, -0.11], [0.21, -0.11], [0.24, 0.11], [-0.24, 0.11]], 0.46, 0.016)));
    });

    // --- STEP 3-11: Articulated 5-Finger Gundam Manipulator Hands (x2) ---
    makePartUnit(parts, 3, '3-11', 1, 'G4', s < 0 ? '13' : '', [wrX, wrY - 0.14, wrZ + 0.04], [s * 0.75, -1.25, 0.20], R, (g, mat, mk) => {
      g.add(mk(new THREE.SphereGeometry(0.088, 16, 14)));
    });
    makePartUnit(parts, 3, '3-11', 2, 'A9', s < 0 ? '1' : '15', [wrX, wrY - 0.34, wrZ + 0.09], [s * 0.85, -1.60, 0.35], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX * 0.6, 0, foreRZ);
      const palm = mk(extrudePoly([[-0.12, -0.11], [0.12, -0.11], [0.13, 0.12], [-0.13, 0.12]], 0.20, 0.016));
      palm.rotation.y = Math.PI / 2;
      pw.add(palm);
      for (let f = 0; f < 4; f++) {
        const fz = -0.075 + f * 0.05;
        const finger = mk(new THREE.CylinderGeometry(0.022, 0.018, 0.20, 10));
        finger.position.set(-s * 0.03, -0.16, fz);
        finger.rotation.z = s * 0.24;
        pw.add(finger);
      }
      const thumb = mk(new THREE.CylinderGeometry(0.025, 0.020, 0.16, 10));
      thumb.position.set(-s * 0.08, -0.05, 0.12);
      thumb.rotation.x = 0.55;
      pw.add(thumb);
    });
    makePartUnit(parts, 3, '3-11', 3, 'B2', s < 0 ? '5' : '', [wrX + s * 0.13, wrY - 0.30, wrZ + 0.10], [s * 1.45, -1.50, 0.55], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, foreRX * 0.6, 0, foreRZ);
      const guard = mk(extrudePoly([[-0.11, -0.11], [0.11, -0.11], [0.10, 0.12], [-0.10, 0.12]], 0.05, 0.012), pearlWhiteMat, 'armor');
      guard.rotation.y = Math.PI / 2;
      pw.add(guard);
    });

    // --- STEP 3-12: Proud High-Set Multi-Layered Fortune Meow Shoulder Pauldrons (x2) ---
    makePartUnit(parts, 3, '3-12', 1, 'A5', s < 0 ? '7' : '9', [s * 1.98, 7.98, 0], [s * 1.85, 0.90, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.12); // Proud +7° heroic upward pauldron flare!
      // Primary Pearl White sharp trapezoidal GK carapace
      const mainShell = mk(extrudePoly([
        [-0.48, -0.34], [0.54, -0.22], [0.64, 0.18], [0.24, 0.44], [-0.40, 0.38]
      ], 0.88, 0.026), pearlWhiteMat, 'armor');
      if (s < 0) mainShell.scale.x = -1;
      pw.add(mainShell);

      // Stepped Cool-Gray front/rear GK shoulder split armor plates
      for (const fz of [-0.46, 0.46]) {
        const panel = mk(extrudePoly([
          [-0.36, -0.22], [0.38, -0.14], [0.42, 0.16], [0.12, 0.30], [-0.30, 0.26]
        ], 0.06, 0.012), mat, 'armor');
        if (s < 0) panel.scale.x = -1;
        panel.position.z = fz;
        pw.add(panel);
      }

      // Iconic Shoulder Pauldron Water-Slide Decals (Left: Amuro "A" Crest, Right: E.F.S.F. AE-01)
      const shDecKind = s > 0 ? 'amuro_shoulder' : 'efsf_shoulder';
      addDecalMesh(pw, shDecKind, 0.44, 0.40, [s * 0.04, 0.04, 0.506], [0, 0, 0]);
      addDecalMesh(pw, shDecKind, 0.44, 0.40, [s * 0.04, 0.04, -0.506], [0, Math.PI, 0]);

      // Recessed Stealth-Charcoal front intake vent slit
      const slit = mk(extrudePoly([[-0.16, -0.04], [0.16, -0.04], [0.14, 0.04], [-0.14, 0.04]], 0.94, 0.006), charcoalMat, 'navy');
      slit.position.set(s * 0.06, 0.14, 0);
      pw.add(slit);
    });
    makePartUnit(parts, 3, '3-12', 2, 'A6', s < 0 ? '11' : '12', [s * 2.48, 7.82, 0], [s * 2.30, 0.65, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.14);
      const wing = mk(extrudePoly([[-0.18, -0.28], [0.26, -0.14], [0.20, 0.28], [-0.16, 0.30]], 0.78, 0.020));
      if (s < 0) wing.scale.x = -1;
      pw.add(wing);
      // Extended upper aero fin
      const fin = mk(extrudePoly([[-0.08, -0.06], [0.24, 0.16], [0.14, 0.26], [-0.12, 0.08]], 0.46, 0.012), pearlWhiteMat, 'armor');
      if (s < 0) fin.scale.x = -1;
      fin.position.set(s * 0.08, 0.32, 0);
      pw.add(fin);
    });
    makePartUnit(parts, 3, '3-12', 3, 'E5', s < 0 ? '9' : '3', [s * 2.66, 7.72, 0], [s * 2.60, 0.50, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.14);
      const noz = new THREE.Group();
      buildVernierBellMesh(noz, silverMat, mat, mk, 0.78);
      noz.rotation.z = s * (Math.PI / 2 + 0.22);
      pw.add(noz);
    });

    // --- STEP 3-13: Shoulder Inner Suspension Chassis & Micro-Thrusters (x2) ---
    makePartUnit(parts, 3, '3-13', 1, 'A8', s < 0 ? '15' : '', [s * 1.76, 7.86, 0], [s * 1.25, 0.65, -0.40], R, (g, mat, mk) => {
      g.add(mk(extrudePoly([[-0.28, -0.18], [0.28, -0.18], [0.26, 0.18], [-0.26, 0.18]], 0.52, 0.018)));
    });
    makePartUnit(parts, 3, '3-13', 2, 'G2', s < 0 ? '1' : '', [s * 2.24, 7.92, 0.34], [s * 1.95, 0.85, 0.90], R, (g, mat, mk) => {
      for (const my of [-0.075, 0.075]) {
        const mNoz = mk(new THREE.CylinderGeometry(0.044, 0.058, 0.10, 14));
        mNoz.rotation.x = Math.PI / 2;
        mNoz.position.y = my;
        g.add(mNoz);
      }
    });

    // --- STEP 3-14: Shoulder Joint Ring, Lock Bracket & Burnt-Orange Top Arch (x2) ---
    makePartUnit(parts, 3, '3-14', 1, 'A8', s < 0 ? '8' : '', [s * 1.66, 7.74, 0], [s * 1.10, 0.50, 0], R, (g, mat, mk) => {
      const ring = mk(new THREE.TorusGeometry(0.18, 0.048, 12, 20));
      ring.rotation.y = Math.PI / 2;
      g.add(ring);
    });
    makePartUnit(parts, 3, '3-14', 2, 'A8', s < 0 ? '6' : '', [s * 1.78, 8.04, 0], [s * 1.20, 1.00, 0], R, (g, mat, mk) => {
      g.add(mk(extrudePoly([[-0.18, -0.12], [0.18, -0.12], [0.20, 0.12], [-0.20, 0.12]], 0.44, 0.016)));
    });
    makePartUnit(parts, 3, '3-14', 3, 'G1', s < 0 ? '19' : '20', [s * 2.04, 8.38, 0], [s * 1.50, 1.45, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.12);
      pw.add(mk(extrudePoly([[-0.22, -0.06], [0.22, -0.06], [0.15, 0.12], [-0.15, 0.12]], 0.42, 0.014)));
    });
  }

  // --- STEP 3-7: Left Arm Stealth-Charcoal Beam Saber Holster Bay & Grooved Hilt ---
  makePartUnit(parts, 3, '3-7', 1, 'A3', '18', [2.06, 6.14, 0.06], [1.55, 0.15, -0.65], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, -0.283, 0, 0.072);
    pw.add(mk(extrudePoly([[-0.08, -0.36], [0.08, -0.36], [0.10, 0.36], [-0.10, 0.36]], 0.16, 0.012)));
  });
  makePartUnit(parts, 3, '3-7', 2, 'C5', '20', [2.14, 6.72, -0.09], [1.65, 1.45, -0.60], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, -0.283, 0, 0.072);
    const hilt = mk(latheCurve([[0.045, -0.26], [0.055, -0.10], [0.048, 0.18], [0.062, 0.22], [0.042, 0.27]], 20));
    pw.add(hilt);
  }, '#f4f6fa', 'armor');
  makePartUnit(parts, 3, '3-7', 3, 'A2', '14', [2.12, 6.14, 0.06], [1.95, 0.20, -0.85], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, -0.283, 0, 0.072);
    const bay = mk(extrudePoly([[-0.18, -0.46], [0.18, -0.46], [0.21, 0.46], [-0.16, 0.42]], 0.21, 0.018));
    bay.rotation.y = Math.PI / 2;
    pw.add(bay);
  });

  // --- STEP 3-8: Left Saber Bay Burnt-Orange End-Cap ---
  makePartUnit(parts, 3, '3-8', 1, 'G1', '35', [2.16, 5.66, 0.19], [1.85, -0.85, 0], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, -0.283, 0, 0.072);
    pw.add(mk(extrudePoly([[-0.09, -0.085], [0.09, -0.085], [0.08, 0.085], [-0.08, 0.085]], 0.26, 0.012)));
  });

  // --- STEP 3-9: Right Arm Layered Pearl-White Gauntlet & Burnt-Orange Trim ---
  makePartUnit(parts, 3, '3-9', 1, 'A9', '19', [-2.04, 6.12, 0.14], [-1.65, 0.10, 0.70], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, -0.283, 0, -0.072);
    const sub = mk(extrudePoly([[-0.17, -0.38], [0.17, -0.38], [0.18, 0.38], [-0.16, 0.38]], 0.11, 0.014));
    sub.rotation.y = Math.PI / 2;
    pw.add(sub);
  });
  makePartUnit(parts, 3, '3-9', 2, 'G1', '27', [-2.18, 6.10, 0.28], [-2.10, 0.20, 1.25], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, -0.283, 0, -0.072);
    pw.add(mk(extrudePoly([[-0.042, -0.17], [0.042, -0.17], [0.042, 0.17], [-0.042, 0.17]], 0.11, 0.008)));
  });
  makePartUnit(parts, 3, '3-9', 3, 'A1', '15', [-2.10, 6.12, 0.14], [-1.95, 0.20, 0.85], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, -0.283, 0, -0.072);
    const rGaunt = mk(extrudePoly([[-0.22, -0.44], [0.22, -0.44], [0.24, 0.44], [-0.20, 0.44]], 0.16, 0.018));
    rGaunt.rotation.y = Math.PI / 2;
    pw.add(rGaunt);
  });

  // --- STEP 3-10 & 3-15: Pure combine steps (in COMBINE_ANIMATIONS) ---

  // --- STEP 3-16: Shoulder Axle Connector Collars A6(2)/(3), B3(11), C6(2) + Upper Body Combine! ---
  for (const s of [-1, 1]) {
    makePartUnit(parts, 3, '3-16', 1, 'A6', s < 0 ? '3' : '2', [s * 1.38, 7.74, 0], [s * 1.45, 0.45, 0], R, (g, mat, mk) => {
      const collar = mk(new THREE.CylinderGeometry(0.20, 0.20, 0.22, 20));
      collar.rotation.z = Math.PI / 2;
      g.add(collar);
    });
    makePartUnit(parts, 3, '3-16', 1, 'B3', s < 0 ? '11' : '', [s * 1.26, 7.74, 0], [s * 1.15, 0.25, 0.45], R, (g, mat, mk) => {
      const washer = mk(new THREE.TorusGeometry(0.145, 0.038, 10, 20));
      washer.rotation.y = Math.PI / 2;
      g.add(washer);
    });
  }
  makePartUnit(parts, 3, '3-16', 1, 'C6', '2', [0, 8.20, 0], [0, 1.15, 0], R, (g, mat, mk) => {
    g.add(mk(new THREE.CylinderGeometry(0.16, 0.18, 0.10, 18)));
  });

  // =========================================================================
  // SEC 4: SHARP ANGULAR GK WAIST & MULTI-TIER SKIRTS (Steps 4-1 .. 4-10)
  // =========================================================================

  // --- STEP 4-1: Hip Axle Swing Arms & Upper/Lower Waist Deck Plates ---
  makePartUnit(parts, 4, '4-1', 1, 'G4', '12', [0, 5.28, 0], [0, -1.05, 0], R, (g, mat, mk) => {
    const axle = mk(new THREE.CylinderGeometry(0.115, 0.115, 1.48, 20));
    axle.rotation.z = Math.PI / 2;
    g.add(axle);
    for (const s of [-1, 1]) {
      const drum = mk(new THREE.CylinderGeometry(0.195, 0.195, 0.18, 20));
      drum.rotation.z = Math.PI / 2;
      drum.position.x = s * 0.36;
      g.add(drum);
    }
  });
  for (const s of [-1, 1]) {
    makePartUnit(parts, 4, '4-1', 2, 'G3', s < 0 ? '6' : '9', [s * 0.36, 5.36, 0], [s * 1.10, -0.35, 0], R, (g, mat, mk) => {
      g.add(mk(extrudePoly([[-0.14, -0.10], [0.14, -0.10], [0.14, 0.10], [-0.14, 0.10]], 0.28, 0.014)));
    });
  }
  makePartUnit(parts, 4, '4-1', 3, 'A4', '11', [0, 5.64, 0], [0, 1.10, 0], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.47, -0.15], [0.47, -0.15], [0.43, 0.17], [-0.43, 0.17]], 0.58, 0.020)));
    // Recessed chamfered waist ball-socket collar cup receiving G3(7) seamlessly
    const socketCup = mk(new THREE.CylinderGeometry(0.32, 0.37, 0.18, 24), frameMat, 'frame');
    socketCup.position.set(0, 0.19, 0.02);
    g.add(socketCup);
    const frontApron = mk(extrudePoly([[-0.30, -0.06], [0.30, -0.06], [0.26, 0.10], [-0.26, 0.10]], 0.42, 0.014), mat, 'navy');
    frontApron.position.set(0, 0.16, 0.04);
    g.add(frontApron);
  });
  makePartUnit(parts, 4, '4-1', 3, 'A4', '8', [0, 5.14, 0], [0, -1.25, 0], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.38, -0.10], [0.38, -0.10], [0.36, 0.10], [-0.36, 0.10]], 0.50, 0.018)));
  });

  // --- STEP 4-2: Pelvis Clamshell Halves & Skirt Pivot Axles ---
  makePartUnit(parts, 4, '4-2', 1, 'A4', '9', [-0.13, 5.44, 0.08], [-1.25, 0.10, 0.40], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.13, -0.40], [0.13, -0.40], [0.15, 0.38], [-0.15, 0.38]], 0.76, 0.020)));
  });
  makePartUnit(parts, 4, '4-2', 2, 'G4', '11', [0, 5.42, 0.12], [0, 0.70, 1.15], R, (g, mat, mk) => {
    const bar = mk(new THREE.CylinderGeometry(0.055, 0.055, 0.78, 16));
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
  });
  makePartUnit(parts, 4, '4-2', 3, 'A4', '10', [0.13, 5.44, 0.08], [1.25, 0.10, 0.40], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.13, -0.40], [0.13, -0.40], [0.15, 0.38], [-0.15, 0.38]], 0.76, 0.020)));
  });

  // --- STEP 4-3: Pure combine (in COMBINE_ANIMATIONS['4-3']) ---

  // --- STEP 4-4: Forward-Raked Center Crotch Armor, Crimson Jewel & Burnt-Orange Victory-V ---
  makePartUnit(parts, 4, '4-4', 1, 'A1', '20', [0, 4.98, 0.12], [0, -1.35, 0.35], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.16, -0.09], [0.16, -0.09], [0.21, 0.10], [-0.21, 0.10]], 0.44, 0.016)));
  });
  makePartUnit(parts, 4, '4-4', 2, 'A1', '10', [0, 5.52, 0.56], [0, 0.20, 1.85], R, (g, mat, mk) => {
    const frontCrotch = mk(extrudePoly([
      [-0.20, 0.36], [0.20, 0.36], [0.23, -0.06], [0.09, -0.44], [-0.09, -0.44], [-0.23, -0.06]
    ], 0.22, 0.020));
    frontCrotch.rotation.x = -0.14;
    g.add(frontCrotch);
    // Crimson waist center jewel + dark recessed lower vent
    const jewel = mk(extrudePoly([[-0.065, -0.07], [0.065, -0.07], [0.075, 0.06], [0, 0.10], [-0.075, 0.06]], 0.06, 0.008), crimsonRedMat, 'accent');
    jewel.position.set(0, -0.14, 0.13);
    jewel.rotation.x = -0.14;
    g.add(jewel);
    addSnapPeg(g, mat, [0, 0, -1], 0.13, 0.036);
  });
  makePartUnit(parts, 4, '4-4', 2, 'A1', '22', [0, 5.54, -0.44], [0, 0.20, -1.65], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.22, -0.28], [0.22, -0.28], [0.20, 0.30], [-0.20, 0.30]], 0.18, 0.018)));
  });
  makePartUnit(parts, 4, '4-4', 3, 'G5', '5', [0, 5.74, 0.68], [0, 0.40, 2.15], R, (g, mat, mk) => {
    const vEmblem = mk(extrudePoly([
      [0, -0.10], [0.125, 0.075], [0.065, 0.095], [0, -0.01], [-0.065, 0.095], [-0.125, 0.075]
    ], 0.055, 0.008));
    g.add(vEmblem);
  }, '#eb7a1c', 'gold');
  makePartUnit(parts, 4, '4-4', 3, 'G3', '8', [0, 5.62, -0.34], [0, 0.90, -1.25], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([
      [-0.28, -0.08], [0.28, -0.08], [0.28, 0.12], [0.20, 0.12], [0.20, 0.0], [-0.20, 0.0], [-0.20, 0.12], [-0.28, 0.12]
    ], 0.08, 0.010)));
  });

  // --- STEP 4-5 (RIGHT) & STEP 4-6 (LEFT): Long Swept Layered Rear Skirts ---
  for (const s of [-1, 1]) {
    const stCode = s < 0 ? '4-5' : '4-6';
    makePartUnit(parts, 4, stCode, 1, 'A4', s < 0 ? '15' : '16', [s * 0.56, 5.20, -0.56], [s * 0.85, 0, -1.80], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0.24, -s * 0.10, s * 0.06);
      const rSkirt = mk(extrudePoly([
        [-0.29, 0.60], [0.29, 0.60], [0.42, -0.38], [0.12, -0.72], [-0.30, -0.52]
      ], 0.14, 0.020));
      if (s < 0) rSkirt.scale.x = -1;
      pw.add(rSkirt);
    });
    makePartUnit(parts, 4, stCode, 2, 'A1', s < 0 ? '18' : '17', [s * 0.56, 5.52, -0.64], [s * 0.90, 0.30, -2.10], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0.24, -s * 0.10, s * 0.06);
      const sub = mk(extrudePoly([[-0.24, 0.28], [0.24, 0.28], [0.30, -0.28], [-0.20, -0.22]], 0.09, 0.014));
      if (s < 0) sub.scale.x = -1;
      pw.add(sub);
    });
    makePartUnit(parts, 4, stCode, 3, 'G1', s < 0 ? '17' : '18', [s * 0.56, 5.30, -0.68], [s * 0.95, 0.10, -2.25], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0.24, -s * 0.10, s * 0.06);
      pw.add(mk(extrudePoly([[-0.15, -0.055], [0.15, -0.055], [0.13, 0.055], [-0.13, 0.055]], 0.06, 0.008)));
    });
  }

  // --- STEP 4-7: Dual Rear Skirt Lower Burnt-Orange Exhaust Louvers ---
  for (const s of [-1, 1]) {
    makePartUnit(parts, 4, '4-7', s < 0 ? 1 : 2, 'G1', s < 0 ? '9' : '8', [s * 0.56, 4.92, -0.72], [s * 0.90, -0.40, -2.25], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0.24, -s * 0.10, s * 0.06);
      pw.add(mk(extrudePoly([[-0.18, -0.07], [0.18, -0.07], [0.16, 0.07], [-0.16, 0.07]], 0.08, 0.010)));
    });
  }

  // --- STEP 4-8: Razor-Faceted Asymmetric RX-93 Front Skirts (L/R) ---
  for (const s of [-1, 1]) {
    makePartUnit(parts, 4, '4-8', 1, 'A1', s < 0 ? '11' : '12', [s * 0.55, 5.26, 0.56], [s * 0.85, 0, 1.75], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, -0.22, s * 0.10, s * 0.08);
      const fSkirt = mk(extrudePoly([
        [-0.27, 0.50], [0.27, 0.50], [0.35, -0.26], [0.06, -0.62], [-0.28, -0.44]
      ], 0.12, 0.018));
      if (s < 0) fSkirt.scale.x = -1;
      pw.add(fSkirt);
      // Cool-Gray GK inner layered panel split
      const splitPanel = mk(extrudePoly([[-0.18, 0.34], [0.18, 0.34], [0.20, -0.18], [-0.16, -0.24]], 0.05, 0.010), coolGrayMat, 'armor');
      if (s < 0) splitPanel.scale.x = -1;
      splitPanel.position.z = 0.06;
      pw.add(splitPanel);
      // Front Skirt Water-Slide Marking (Left: Amuro Crest, Right: RX-93 E.F.S.F.)
      addDecalMesh(pw, s > 0 ? 'front_skirt_L' : 'front_skirt_R', 0.30, 0.34, [0, 0.08, 0.105], [0, 0, 0]);
      const ball = mk(new THREE.SphereGeometry(0.06, 12, 10), frameMat, 'frame');
      ball.position.set(-s * 0.12, 0.48, -0.06);
      pw.add(ball);
    });
  }
  makePartUnit(parts, 4, '4-8', 2, 'G1', '6', [-0.55, 5.02, 0.67], [-0.85, -0.20, 2.05], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, -0.22, -0.10, -0.08);
    pw.add(mk(extrudePoly([[-0.17, -0.075], [0.17, -0.075], [0.15, 0.075], [-0.15, 0.075]], 0.07, 0.010)));
  });
  makePartUnit(parts, 4, '4-8', 2, 'A4', '5', [0.58, 5.42, 0.66], [0.95, 0.20, 2.05], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, -0.22, 0.10, 0.08);
    pw.add(mk(extrudePoly([[-0.13, -0.19], [0.13, -0.19], [0.11, 0.19], [-0.11, 0.19]], 0.11, 0.014)));
  });

  // --- STEP 4-9: Sweeping Layered Wing Side Skirts & Burnt-Orange Thrusters (x2) ---
  for (const s of [-1, 1]) {
    makePartUnit(parts, 4, '4-9', 1, 'B3', s < 0 ? '5' : '', [s * 0.94, 5.46, 0], [s * 1.50, 0.10, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.22);
      const strut = mk(extrudePoly([[-0.24, -0.32], [0.24, -0.32], [0.20, 0.30], [-0.20, 0.30]], 0.10, 0.014));
      strut.rotation.y = Math.PI / 2;
      pw.add(strut);
    });
    makePartUnit(parts, 4, '4-9', 2, 'A5', s < 0 ? '13' : '', [s * 1.04, 5.44, 0], [s * 1.85, 0.20, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.24);
      const sSkirt = mk(extrudePoly([[-0.36, 0.38], [0.36, 0.38], [0.42, -0.32], [0, -0.52], [-0.38, -0.32]], 0.15, 0.018), pearlWhiteMat, 'armor');
      sSkirt.rotation.y = Math.PI / 2;
      pw.add(sSkirt);
      const coolWing = mk(extrudePoly([[-0.24, 0.20], [0.24, 0.20], [0.28, -0.26], [-0.24, -0.26]], 0.06, 0.010), mat, 'armor');
      coolWing.rotation.y = Math.PI / 2;
      coolWing.position.x = s * 0.08;
      pw.add(coolWing);
      // Side Skirt Thruster Caution Water-Slide Decal
      addDecalMesh(pw, 'side_skirt', 0.34, 0.34, [s * 0.128, -0.02, 0], [0, s * Math.PI / 2, 0]);
    });
    makePartUnit(parts, 4, '4-9', 3, 'E5', s < 0 ? '2' : '', [s * 1.18, 5.56, 0.12], [s * 2.15, 0.30, 0.30], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.24);
      pw.add(mk(extrudePoly([[-0.055, -0.13], [0.055, -0.13], [0.055, 0.13], [-0.055, 0.13]], 0.28, 0.010)));
    });
  }

  // --- STEP 4-10: Pure combine (in COMBINE_ANIMATIONS['4-10']) ---

  // =========================================================================
  // SEC 5: HEROIC KATOKI A-STANCE LEGS, TOWERING KNEE SPIRES & WINGED CALVES
  // Matches sec5_13_14.webp & p35_cover.png!
  // Hip [±0.70, 5.10, 0] -> Knee [±0.88, 3.28, 0.08] -> Ankle [±1.04, 1.02, -0.02] -> Toed-out Boot y=0.08
  // =========================================================================
  for (const s of [-1, 1]) {
    const hipX = s * 0.70, hipY = 5.10, hipZ = 0.0;
    const thX = s * 0.79,  thY = 4.19,  thZ = 0.04;
    const thRX = -0.044,   thRZ = s * 0.098;

    const knX = s * 0.88,  knY = 3.28,  knZ = 0.08;

    const shX = s * 0.96,  shY = 2.16,  shZ = 0.03;
    const shRX = 0.045,    shRZ = s * 0.071;

    const ankX = s * 1.04, ankY = 1.02, ankZ = -0.01;
    const footRY = s * 0.24; // Heroic ±13.8° toed-out Katoki stance!

    // --- STEP 5-1: Double-Joint Knee Frame & Chrome Hydraulic Link (x2) ---
    makePartUnit(parts, 5, '5-1', 1, 'B3', s < 0 ? '12' : '', [knX, knY, knZ], [s * 0.85, 0, -0.95], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.08);
      for (const ky of [0.24, -0.22]) {
        const kDrum = mk(new THREE.CylinderGeometry(0.225, 0.225, 0.40, 20));
        kDrum.rotation.z = Math.PI / 2;
        kDrum.position.y = ky;
        pw.add(kDrum);
      }
    });
    makePartUnit(parts, 5, '5-1', 2, 'B3', s < 0 ? '2' : '', [knX, knY - 0.04, knZ - 0.18], [s * 0.85, -0.20, -1.35], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.08);
      pw.add(mk(new THREE.CylinderGeometry(0.055, 0.055, 0.76, 14), silverMat, 'metal'));
    });
    makePartUnit(parts, 5, '5-1', 3, 'B2', s < 0 ? '2' : '', [knX, knY + 0.18, knZ + 0.18], [s * 0.75, 0.30, 1.15], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, s * 0.08);
      pw.add(mk(extrudePoly([[-0.15, -0.10], [0.15, -0.10], [0.14, 0.10], [-0.14, 0.10]], 0.12, 0.014)));
    });

    // --- STEP 5-2: Hip Swivel Drum, Thigh Core & Glowing Emerald Psycho Strip (x2) ---
    makePartUnit(parts, 5, '5-2', 1, 'B1', s < 0 ? '16' : '', [hipX, hipY, hipZ], [s * 0.80, 1.25, 0], R, (g, mat, mk) => {
      const hipCup = mk(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 20), frameMat, 'frame');
      hipCup.rotation.z = Math.PI / 2;
      g.add(hipCup);
      g.add(mk(new THREE.SphereGeometry(0.21, 18, 16), frameMat, 'frame'));
    });
    makePartUnit(parts, 5, '5-2', 2, 'B1', s < 0 ? '3' : '', [thX, thY, thZ], [s * 0.85, 0.85, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, thRX, 0, thRZ);
      pw.add(mk(new THREE.CylinderGeometry(0.235, 0.215, 1.48, 20), frameMat, 'frame'));
    });
    makePartUnit(parts, 5, '5-2', 3, 'G5', s < 0 ? '7' : '', [thX, thY + 0.04, thZ + 0.30], [s * 0.85, 0.90, 1.25], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, thRX, 0, thRZ);
      pw.add(mk(extrudePoly([[-0.068, -0.28], [0.068, -0.28], [0.048, 0.28], [-0.048, 0.28]], 0.06, 0.006)));
    });

    // --- STEP 5-3: Layered Pearl-White/Cool-Gray GK Thigh Armor & Towering Angular Knee Spire (x2) ---
    makePartUnit(parts, 5, '5-3', 1, 'B2', s < 0 ? '14' : '', [thX, thY, thZ + 0.03], [s * 1.55, 0.40, 0.80], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, thRX, 0, thRZ);
      // Sleek tapered Pearl White + Cool Gray Fortune Meow thigh armor carapace
      for (const fSide of [-1, 1]) {
        const wing = mk(extrudePoly([
          [0, -0.72], [fSide * 0.33, -0.66], [fSide * 0.38, 0.42], [fSide * 0.24, 0.72], [0, 0.75]
        ], 0.56, 0.022), pearlWhiteMat, 'armor');
        wing.rotation.y = -fSide * 0.24;
        wing.position.set(fSide * 0.015, 0, 0.04);
        pw.add(wing);
      }
      // Cool-gray GK stepped outer thigh armor panel
      const gkThighSplit = mk(extrudePoly([[-0.22, -0.44], [0.22, -0.40], [0.25, 0.34], [-0.18, 0.42]], 0.08, 0.012), mat, 'armor');
      gkThighSplit.rotation.y = Math.PI / 2;
      gkThighSplit.position.set(s * 0.35, 0.04, 0.02);
      pw.add(gkThighSplit);
      // Raised central V-keel ridge
      const keel = mk(extrudePoly([[-0.068, -0.64], [0.068, -0.64], [0.085, 0.66], [-0.085, 0.66]], 0.64, 0.014), mat, 'armor');
      keel.position.z = 0.06;
      pw.add(keel);
    });
    makePartUnit(parts, 5, '5-3', 2, 'B4', s < 0 ? '5' : '', [knX + s * 0.01, knY + 0.16, knZ + 0.38], [s * 0.60, 0.35, 1.85], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, -0.24, 0, s * 0.08);
      // Towering sharp Stealth-Charcoal angular knee spire housing!
      const kneeCowl = mk(extrudePoly([
        [-0.22, -0.42], [0.22, -0.42], [0.24, 0.22], [0, 0.62], [-0.24, 0.22]
      ], 0.30, 0.020));
      pw.add(kneeCowl);
      // Prominent Burnt-Orange mechanical knee vent insert
      const vent = mk(extrudePoly([[-0.12, -0.075], [0.12, -0.075], [0.10, 0.075], [-0.10, 0.075]], 0.14, 0.008), orangeGoldMat, 'gold');
      vent.position.set(0, -0.24, 0.13);
      pw.add(vent);
    });
    makePartUnit(parts, 5, '5-3', 3, 'B2', s < 0 ? '16' : '', [knX + s * 0.01, knY + 0.36, knZ + 0.54], [s * 0.60, 0.55, 2.15], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, -0.24, 0, s * 0.08);
      // Soaring sharp Pearl-White / Cool-Gray knee poleyn blade spire
      const kneeCap = mk(extrudePoly([[-0.14, -0.22], [0.14, -0.22], [0.11, 0.32], [0, 0.46], [-0.11, 0.32]], 0.16, 0.016), pearlWhiteMat, 'armor');
      pw.add(kneeCap);
    });

    // --- STEP 5-4: Rear Knee Linkage Truss & Chrome Hydraulic Damper (x2) ---
    makePartUnit(parts, 5, '5-4', 1, 'B3', s < 0 ? '9' : '', [knX + s * 0.02, knY - 0.32, knZ - 0.30], [s * 0.80, -0.10, -1.45], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, shRX, 0, shRZ);
      pw.add(mk(extrudePoly([[-0.18, -0.28], [0.18, -0.28], [0.16, 0.28], [-0.16, 0.28]], 0.18, 0.016)));
    });
    makePartUnit(parts, 5, '5-4', 2, 'B4', s < 0 ? '6' : '', [knX + s * 0.02, knY - 0.28, knZ - 0.44], [s * 0.85, 0, -1.85], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0.26, 0, shRZ);
      pw.add(mk(extrudePoly([[-0.22, -0.24], [0.22, -0.24], [0.18, 0.24], [-0.18, 0.24]], 0.12, 0.016)));
      const damper = mk(new THREE.CylinderGeometry(0.038, 0.038, 0.38, 12), silverMat, 'metal');
      damper.position.set(0, -0.06, 0.08);
      pw.add(damper);
    });

    // --- STEP 5-5: Mechanical Tibia Skeleton & Dual Chrome Parabolic Calf Vernier Bells (x2) ---
    makePartUnit(parts, 5, '5-5', 1, 'B3', s < 0 ? '10' : '', [shX, shY, shZ - 0.06], [s * 1.00, 0, -1.20], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, shRX, 0, shRZ);
      const truss = mk(extrudePoly([
        [-0.18, -0.82], [0.18, -0.82], [0.26, -0.10], [0.22, 0.80], [-0.22, 0.80], [-0.26, -0.10]
      ], 0.48, 0.020));
      pw.add(truss);
      for (const ps of [-1, 1]) {
        const pist = mk(new THREE.CylinderGeometry(0.040, 0.040, 1.05, 12), silverMat, 'metal');
        pist.position.set(ps * 0.15, -0.12, 0.22);
        pw.add(pist);
      }
    });
    makePartUnit(parts, 5, '5-5', 2, 'G2', s < 0 ? '15' : '', [shX, shY + 0.12, shZ - 0.56], [s * 0.90, -0.30, -1.85], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, shRZ);
      const bell = new THREE.Group();
      buildVernierBellMesh(bell, mat, orangeGoldMat, mk, 0.86);
      bell.rotation.x = -0.58;
      pw.add(bell);
    });
    makePartUnit(parts, 5, '5-5', 3, 'G2', s < 0 ? '5' : '', [shX, shY + 0.54, shZ - 0.48], [s * 0.90, 0.10, -1.75], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, 0, shRZ);
      const micro = new THREE.Group();
      buildVernierBellMesh(micro, mat, orangeGoldMat, mk, 0.54);
      micro.rotation.x = -0.72;
      pw.add(micro);
    });

    // --- STEP 5-6: Ankle Guard Cuffs & Machined Chrome Ankle Discs (x2) ---
    makePartUnit(parts, 5, '5-6', 1, 'B4', s < 0 ? '12' : '', [ankX - s * 0.02, ankY + 0.36, ankZ + 0.02], [s * 1.15, -0.30, 0.40], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, shRX, 0, shRZ);
      pw.add(mk(extrudePoly([[-0.26, -0.16], [0.26, -0.16], [0.24, 0.18], [-0.24, 0.18]], 0.46, 0.018)));
    });
    makePartUnit(parts, 5, '5-6', 2, 'A6', s < 0 ? '1' : '', [ankX + s * 0.38, ankY + 0.40, ankZ + 0.04], [s * 1.85, -0.20, 0], R, (g, mat, mk) => {
      const ring = mk(latheCurve([[0.08, -0.07], [0.19, -0.07], [0.20, 0.07], [0.08, 0.07]], 22));
      ring.rotation.z = Math.PI / 2;
      g.add(ring);
    });
    makePartUnit(parts, 5, '5-6', 3, 'G2', s < 0 ? '10' : '', [ankX + s * 0.44, ankY + 0.40, ankZ + 0.04], [s * 2.15, -0.20, 0], R, (g, mat, mk) => {
      const hub = mk(new THREE.CylinderGeometry(0.088, 0.088, 0.065, 18));
      hub.rotation.z = Math.PI / 2;
      g.add(hub);
    });

    // --- STEP 5-7: Sweeping Winged Bezier-Curved Bell-Bottom RX-93 Calf Cowls (x2) ---
    for (const sideFlank of [-1, 1]) {
      const isOuter = sideFlank === s;
      makePartUnit(parts, 5, '5-7', isOuter ? 2 : 1, 'B1', (s < 0 && isOuter) ? '11' : (s < 0 ? '10' : ''), [shX + sideFlank * 0.24, shY - 0.04, shZ + 0.02], [sideFlank * 1.75, 0, isOuter ? 0.30 : -1.30], R, (g, mat, mk) => {
        const pw = makePoseWrap(g, shRX, 0, shRZ);
        // Sweeping Bezier winged GK calf flare curving dramatically backward & outward (matching sec5_13_14.webp!)
        const flare = mk(extrudePoly([
          [-0.36, 0.84], [0.36, 0.78],
          [0.48, 0.15, 0.68, -0.68],
          [0.24, -0.92], [-0.54, -0.78],
          [-0.48, -0.05, -0.36, 0.84]
        ], 0.22, 0.022));
        flare.rotation.y = Math.PI / 2 - sideFlank * 0.18;
        flare.rotation.z = -sideFlank * 0.10;
        pw.add(flare);
        // Cool-gray layered lower flank armor insert
        const splitInsert = mk(extrudePoly([[-0.22, -0.42], [0.34, -0.52], [0.24, 0.26], [-0.20, 0.34]], 0.06, 0.010), coolGrayMat, 'armor');
        splitInsert.rotation.y = Math.PI / 2 - sideFlank * 0.18;
        splitInsert.position.set(sideFlank * 0.11, -0.18, -0.06);
        pw.add(splitInsert);
        // Outer Calf GK Water-Slide Stencil ("RX-93 • LOND BELL • NO STEP")
        if (isOuter) {
          addDecalMesh(
            pw,
            'calf_mark',
            0.34,
            0.52,
            [sideFlank * 0.165, -0.14, -0.04],
            [0, sideFlank * (Math.PI / 2 - 0.18), -sideFlank * 0.10]
          );
        }
      });
    }
    makePartUnit(parts, 5, '5-7', 3, 'E5', s < 0 ? '8' : '', [shX + s * 0.44, shY + 0.32, shZ - 0.12], [s * 2.15, 0.20, -0.35], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, shRX, 0, shRZ);
      const sideVent = mk(extrudePoly([[-0.13, -0.16], [0.13, -0.16], [0.11, 0.16], [-0.11, 0.16]], 0.09, 0.012));
      sideVent.rotation.y = Math.PI / 2;
      pw.add(sideVent);
    });

    // --- STEP 5-8: Sweeping Rear Calf Aero-Wings, Burnt-Orange Ankle Vanes & Heel Flap (x2) ---
    makePartUnit(parts, 5, '5-8', 1, 'E5', s < 0 ? '5' : '', [ankX + s * 0.46, ankY + 0.68, ankZ - 0.08], [s * 2.35, -0.20, 0], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, shRX, 0, shRZ);
      const vane = mk(extrudePoly([[-0.20, -0.26], [0.22, -0.18], [0.15, 0.26], [-0.15, 0.22]], 0.12, 0.014));
      vane.rotation.y = Math.PI / 2;
      vane.rotation.z = -s * 0.30;
      pw.add(vane);
    });
    makePartUnit(parts, 5, '5-8', 2, 'B4', s < 0 ? '11' : '', [ankX - s * 0.02, ankY + 0.46, ankZ - 0.56], [s * 0.80, -0.40, -1.85], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0.42, 0, shRZ);
      // Dramatic backward-sweeping winged calf thruster shroud (like sec5_13_14.webp!)
      const heelFlap = mk(extrudePoly([
        [-0.28, 0.46], [0.28, 0.46], [0.34, -0.16], [0.12, -0.56], [-0.12, -0.56], [-0.34, -0.16]
      ], 0.24, 0.018));
      pw.add(heelFlap);
    });
    makePartUnit(parts, 5, '5-8', 3, 'B2', s < 0 ? '7' : '', [ankX + s * 0.34, ankY + 0.62, ankZ - 0.42], [s * 1.95, -0.30, -1.25], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0.36, 0, shRZ);
      const fin = mk(extrudePoly([[-0.14, -0.34], [0.16, -0.26], [0.10, 0.34], [-0.10, 0.28]], 0.09, 0.012), pearlWhiteMat, 'armor');
      fin.rotation.y = Math.PI / 2 - s * 0.35;
      pw.add(fin);
    });

    // --- STEP 5-9: Sharp V-Keel Front Shin Guard & Signature Burnt-Orange Mid-Shin Insert (x2) ---
    makePartUnit(parts, 5, '5-9', 1, 'B2', s < 0 ? '15' : '', [shX, shY + 0.06, shZ + 0.40], [s * 0.60, 0.10, 1.75], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, shRX - 0.08, 0, shRZ);
      for (const fSide of [-1, 1]) {
        const halfShin = mk(extrudePoly([
          [0, -0.76], [fSide * 0.24, -0.68], [fSide * 0.16, 0.72], [0, 0.78]
        ], 0.18, 0.016), pearlWhiteMat, 'armor');
        halfShin.rotation.y = -fSide * 0.28;
        pw.add(halfShin);
      }
      // Iconic Burnt-Orange mechanical front shin armor insert (matching p35_cover.png!)
      const orangeInsert = mk(extrudePoly([[-0.085, -0.18], [0.085, -0.18], [0.065, 0.18], [-0.065, 0.18]], 0.10, 0.010), orangeGoldMat, 'gold');
      orangeInsert.position.set(0, -0.08, 0.11);
      pw.add(orangeInsert);
      const darkRim = mk(extrudePoly([[-0.115, -0.22], [0.115, -0.22], [0.095, 0.22], [-0.095, 0.22]], 0.07, 0.008), charcoalMat, 'navy');
      darkRim.position.set(0, -0.08, 0.09);
      pw.add(darkRim);
      // Front Shin Upper Water-Slide Decal ("ν-93 • PSYCHO FRAME")
      addDecalMesh(pw, 'shin_mark', 0.24, 0.24, [0, 0.42, 0.125], [0, 0, 0]);
    });
    makePartUnit(parts, 5, '5-9', 2, 'B2', s < 0 ? '8' : '', [shX, shY + 0.48, shZ + 0.44], [s * 0.65, 0.35, 2.05], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, shRX - 0.08, 0, shRZ);
      for (const fSide of [-1, 1]) {
        const fin = mk(extrudePoly([[0, -0.18], [fSide * 0.14, -0.12], [fSide * 0.09, 0.22], [0, 0.24]], 0.08, 0.010));
        fin.position.x = fSide * 0.10;
        pw.add(fin);
      }
    });

    // --- STEP 5-10: Heroic Toed-Out Treaded Charcoal Mecha Boot Sole (Flat at y = 0.08!) (x2) ---
    makePartUnit(parts, 5, '5-10', 1, 'B3', s < 0 ? '6' : '', [ankX + s * 0.04, 0.38, 0.14], [s * 0.60, -1.00, 0.20], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, footRY, 0);
      const fFrame = mk(extrudePoly([[-0.22, -0.46], [0.22, -0.46], [0.18, 0.50], [-0.18, 0.50]], 0.18, 0.015));
      fFrame.rotation.x = Math.PI / 2;
      pw.add(fFrame);
    });
    makePartUnit(parts, 5, '5-10', 2, 'B4', s < 0 ? '3' : '', [ankX + s * 0.05, 0.20, 0.18], [s * 0.60, -1.45, 0.40], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, footRY, 0);
      // Sleek pointed hexagonal mecha sole resting solidly at y = 0.08!
      const sole = mk(extrudePoly([
        [-0.31, -0.58], [0.31, -0.58], [0.33, 0.26], [0.19, 0.80], [-0.19, 0.80], [-0.33, 0.26]
      ], 0.20, 0.018));
      sole.rotation.x = Math.PI / 2;
      pw.add(sole);
    });

    // --- STEP 5-11: Sloped Instep Armor Collar & Signature Burnt-Orange Toe-Cap Vent (x2) ---
    makePartUnit(parts, 5, '5-11', 1, 'B1', s < 0 ? '7' : '', [ankX + s * 0.02, 0.80, 0.10], [s * 0.80, 0.50, 1.25], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, footRY, 0);
      const ankleArmor = mk(extrudePoly([[-0.26, -0.16], [0.26, -0.16], [0.21, 0.20], [-0.21, 0.20]], 0.50, 0.020));
      ankleArmor.rotation.x = -0.26;
      pw.add(ankleArmor);
    });
    makePartUnit(parts, 5, '5-11', 2, 'G1', s < 0 ? '24' : '', [ankX + s * 0.16, 0.52, 0.66], [s * 0.60, 0.20, 1.85], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, footRY, 0);
      // Iconic Burnt-Orange beveled toe-cap insert matching p35_cover.png!
      const toeCap = mk(extrudePoly([[-0.13, -0.075], [0.13, -0.075], [0.10, 0.085], [-0.10, 0.085]], 0.18, 0.012));
      toeCap.rotation.x = 0.28;
      pw.add(toeCap);
    });

    // --- STEP 5-12: Sleek Pointed Pearl-White Toe Carapace & Rear Heel Spur (x2) ---
    makePartUnit(parts, 5, '5-12', 1, 'B1', s < 0 ? '19' : '', [ankX + s * 0.10, 0.46, 0.44], [s * 0.60, -0.80, 1.45], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, footRY, 0);
      const toe = mk(extrudePoly([
        [-0.27, -0.38], [0.27, -0.38], [0.24, 0.18], [0.13, 0.54], [-0.13, 0.54], [-0.24, 0.18]
      ], 0.26, 0.022));
      toe.rotation.x = Math.PI / 2 + 0.18;
      pw.add(toe);
      const toeSplit = mk(extrudePoly([[-0.15, -0.24], [0.15, -0.24], [0.11, 0.26], [-0.11, 0.26]], 0.08, 0.010), coolGrayMat, 'armor');
      toeSplit.rotation.x = Math.PI / 2 + 0.18;
      toeSplit.position.set(0, 0.14, 0.02);
      pw.add(toeSplit);
    });
    makePartUnit(parts, 5, '5-12', 2, 'B1', s < 0 ? '1' : '', [ankX - s * 0.05, 0.44, -0.24], [s * 0.60, -0.70, -1.35], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, 0, footRY, 0);
      pw.add(mk(extrudePoly([[-0.24, -0.18], [0.24, -0.18], [0.20, 0.20], [-0.20, 0.20]], 0.36, 0.018)));
      const heelAccent = mk(extrudePoly([[-0.12, -0.055], [0.12, -0.055], [0.10, 0.055], [-0.10, 0.055]], 0.08, 0.008), orangeGoldMat, 'gold');
      heelAccent.position.set(0, -0.04, -0.19);
      pw.add(heelAccent);
    });

    // --- STEP 5-13: Ball-and-Socket Ankle Joint Assembly (x2) ---
    makePartUnit(parts, 5, '5-13', 1, 'G4', s < 0 ? '5' : '', [ankX, ankY - 0.12, ankZ + 0.04], [s * 0.65, 0.85, 0], R, (g, mat, mk) => {
      g.add(mk(new THREE.SphereGeometry(0.15, 18, 14)));
      const stem = mk(new THREE.CylinderGeometry(0.09, 0.105, 0.42, 16), frameMat, 'frame');
      stem.position.y = 0.22;
      g.add(stem);
      const lowerStem = mk(new THREE.CylinderGeometry(0.10, 0.12, 0.34, 16), frameMat, 'frame');
      lowerStem.position.y = -0.22;
      g.add(lowerStem);
    });
    makePartUnit(parts, 5, '5-13', 2, 'B2', s < 0 ? '20' : '', [ankX + s * 0.04, ankY + 0.06, ankZ + 0.26], [s * 0.65, 0.75, 1.35], R, (g, mat, mk) => {
      const pw = makePoseWrap(g, -0.28, footRY, 0);
      pw.add(mk(extrudePoly([[-0.19, -0.14], [0.19, -0.14], [0.15, 0.16], [-0.15, 0.16]], 0.12, 0.014)));
    });
  }

  // --- STEP 5-14: Pure combine (in COMBINE_ANIMATIONS['5-14']) ---

  // =========================================================================
  // SEC 6: SCULPTED BACKPACK & 4 PARABOLIC CHROME/ORANGE VERNIER BELLS
  // Steps 6-1 .. 6-12 (12 distinct steps!)
  // =========================================================================

  makePartUnit(parts, 6, '6-1', 1, 'A7', '10', [0, 7.56, -0.90], [0, 0.40, -1.85], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([
      [-0.64, -0.60], [0.64, -0.60], [0.60, 0.50], [0.36, 0.68], [-0.36, 0.68], [-0.60, 0.50]
    ], 0.58, 0.024)));
  });
  makePartUnit(parts, 6, '6-1', 2, 'A9', '10', [0, 7.58, -0.66], [0, 0.30, -1.25], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.38, -0.34], [0.38, -0.34], [0.34, 0.34], [-0.34, 0.34]], 0.18, 0.016)));
    for (const s of [-1, 1]) {
      addSnapPeg(g, mat, [0, 0, 1], 0.18, 0.055, [s * 0.30, 0.02, 0.08]);
    }
  });
  for (const s of [-1, 1]) {
    makePartUnit(parts, 6, '6-1', 3, 'G1', s < 0 ? '2' : '3', [s * 0.28, 8.08, -0.94], [s * 0.60, 1.15, -1.60], R, (g, mat, mk) => {
      g.add(mk(extrudePoly([[-0.13, -0.055], [0.13, -0.055], [0.11, 0.065], [-0.11, 0.065]], 0.24, 0.010)));
    });
  }

  for (const s of [-1, 1]) {
    makePartUnit(parts, 6, s < 0 ? '6-2' : '6-3', 1, 'C4', s < 0 ? '4' : '3', [s * 0.46, 7.36, -1.06], [s * 1.15, 0.10, -1.85], R, (g, mat, mk) => {
      g.add(mk(extrudePoly([[-0.18, -0.44], [0.18, -0.44], [0.16, 0.44], [-0.16, 0.44]], 0.28, 0.018)));
    });
    makePartUnit(parts, 6, s < 0 ? '6-2' : '6-3', 2, 'C5', s < 0 ? '10' : '11', [s * 0.46, 7.16, -1.18], [s * 1.25, -0.25, -2.05], R, (g, mat, mk) => {
      const nozzleMount = mk(new THREE.CylinderGeometry(0.13, 0.15, 0.22, 16));
      nozzleMount.rotation.x = -0.46;
      g.add(nozzleMount);
    });
  }

  for (const s of [-1, 1]) {
    makePartUnit(parts, 6, s < 0 ? '6-4' : '6-5', 1, 'C4', s < 0 ? '19' : '15', [s * 0.46, 7.36, -1.16], [s * 1.35, 0, -2.10], R, (g, mat, mk) => {
      const pod = mk(extrudePoly([[-0.25, -0.60], [0.25, -0.60], [0.22, 0.60], [-0.22, 0.60]], 0.46, 0.022));
      pod.rotation.x = 0.12;
      g.add(pod);
    });
    makePartUnit(parts, 6, s < 0 ? '6-4' : '6-5', 2, 'G2', s < 0 ? '12' : '9', [s * 0.68, 7.42, -1.12], [s * 1.85, 0.10, -1.80], R, (g, mat, mk) => {
      const fin = mk(extrudePoly([[-0.16, -0.18], [0.16, -0.18], [0.14, 0.18], [-0.14, 0.18]], 0.08, 0.010));
      fin.rotation.y = Math.PI / 2;
      g.add(fin);
    });
  }

  makePartUnit(parts, 6, '6-6', 1, 'A7', '6', [-0.58, 7.64, -1.24], [-1.55, 0.50, -2.05], R, (g, mat, mk) => {
    const fTop = mk(extrudePoly([[-0.16, -0.22], [0.16, -0.22], [0.14, 0.24], [-0.14, 0.24]], 0.26, 0.018));
    fTop.rotation.x = 0.14;
    g.add(fTop);
  });
  makePartUnit(parts, 6, '6-6', 2, 'A7', '7', [-0.58, 7.06, -1.26], [-1.55, -0.40, -2.05], R, (g, mat, mk) => {
    const fBot = mk(extrudePoly([[-0.16, -0.22], [0.16, -0.22], [0.14, 0.22], [-0.14, 0.22]], 0.26, 0.018));
    fBot.rotation.x = 0.14;
    g.add(fBot);
  });

  makePartUnit(parts, 6, '6-7', 1, 'A7', '9', [0.58, 7.36, -1.25], [1.55, 0.10, -2.05], R, (g, mat, mk) => {
    const fLeft = mk(extrudePoly([[-0.16, -0.46], [0.16, -0.46], [0.14, 0.46], [-0.14, 0.46]], 0.26, 0.018));
    fLeft.rotation.x = 0.14;
    g.add(fLeft);
  });
  for (const s of [-1, 1]) {
    makePartUnit(parts, 6, '6-7', 2, 'G2', s < 0 ? '6' : '', [s * 0.46, 6.56, -1.28], [s * 0.85, -1.45, -1.85], R, (g, mat, mk) => {
      const b1 = new THREE.Group();
      buildVernierBellMesh(b1, mat, orangeGoldMat, mk, 1.12);
      b1.rotation.x = -0.46;
      g.add(b1);
      const b2 = new THREE.Group();
      buildVernierBellMesh(b2, mat, orangeGoldMat, mk, 0.98);
      b2.position.set(0, 0.48, -0.14);
      b2.rotation.x = -0.56;
      g.add(b2);
    });
    makePartUnit(parts, 6, '6-7', 3, 'E4', s < 0 ? '1' : '', [s * 0.46, 6.50, -1.32], [s * 0.85, -1.85, -2.10], R, (g, mat, mk) => {
      const cone = mk(new THREE.ConeGeometry(0.115, 0.21, 20));
      cone.rotation.x = Math.PI - 0.46;
      g.add(cone);
    });
  }

  for (const s of [-1, 1]) {
    makePartUnit(parts, 6, '6-8', s < 0 ? 1 : 2, 'A7', s < 0 ? '18' : '17', [s * 0.54, 6.70, -1.06], [s * 1.35, -0.85, -1.55], R, (g, mat, mk) => {
      const shield = mk(extrudePoly([[-0.18, -0.42], [0.18, -0.42], [0.14, 0.36], [-0.14, 0.36]], 0.12, 0.016));
      shield.rotation.x = 0.28;
      shield.rotation.y = s * 0.22;
      g.add(shield);
    });
  }

  for (const s of [-1, 1]) {
    makePartUnit(parts, 6, '6-9', s < 0 ? 1 : 2, 'D2', s < 0 ? '4' : '5', [s * 0.46, 6.46, -0.90], [s * 0.85, -1.25, -1.45], R, (g, mat, mk) => {
      const strut = mk(new THREE.CylinderGeometry(0.055, 0.055, 0.78, 16));
      strut.rotation.x = 0.26;
      g.add(strut);
      const tip = mk(extrudePoly([[-0.07, -0.08], [0.07, -0.08], [0.05, 0.08], [-0.05, 0.08]], 0.09, 0.010), orangeGoldMat, 'gold');
      tip.position.set(0, -0.38, -0.10);
      g.add(tip);
    });
  }

  for (const s of [-1, 1]) {
    makePartUnit(parts, 6, '6-10', s < 0 ? 1 : 2, 'A6', s < 0 ? '13' : '', [s * 0.62, 8.38, -0.98], [s * 1.05, 1.60, -1.25], R, (g, mat, mk) => {
      const uClamp = mk(extrudePoly([
        [-0.19, -0.22], [0.19, -0.22], [0.19, 0.24], [0.09, 0.24], [0.09, -0.06], [-0.09, -0.06], [-0.09, 0.24], [-0.19, 0.24]
      ], 0.42, 0.016));
      g.add(uClamp);
    });
  }

  makePartUnit(parts, 6, '6-11', 1, 'A7', '2', [-0.34, 8.28, -0.94], [-1.10, 1.15, -1.30], R, (g, mat, mk) => {
    const holder = mk(new THREE.CylinderGeometry(0.08, 0.095, 0.24, 16), frameMat, 'frame');
    holder.rotation.z = 0.22;
    g.add(holder);
  });
  makePartUnit(parts, 6, '6-11', 2, 'C5', '21', [-0.36, 8.48, -0.94], [-1.25, 1.45, -1.20], R, (g, mat, mk) => {
    const hilt = mk(latheCurve([[0.048, -0.28], [0.058, 0], [0.048, 0.24], [0.068, 0.28], [0.045, 0.32]], 20));
    hilt.rotation.z = 0.22;
    g.add(hilt);
  }, '#f4f6fa', 'armor');

  for (const s of [-1, 1]) {
    makePartUnit(parts, 6, '6-12', 1, 'C4', s < 0 ? '2' : '', [s * 0.28, 8.28, -0.90], [s * 0.50, 1.45, -1.10], R, (g, mat, mk) => {
      g.add(mk(extrudePoly([[-0.11, -0.07], [0.11, -0.07], [0.09, 0.07], [-0.09, 0.07]], 0.18, 0.012)));
    });
    makePartUnit(parts, 6, '6-12', 2, 'C4', s < 0 ? '11' : '', [s * 0.30, 7.62, -1.24], [s * 0.60, 0.20, -1.95], R, (g, mat, mk) => {
      g.add(mk(extrudePoly([[-0.12, -0.14], [0.12, -0.14], [0.10, 0.14], [-0.10, 0.14]], 0.08, 0.010)));
    });
  }

  // =========================================================================
  // SEC 7: NEW HYPER BAZOOKA (Steps 7-1 .. 7-8, 8 distinct steps!)
  // =========================================================================
  makePartUnit(parts, 7, '7-1', 1, 'D3', '4', [0, 7.95, -1.62], [0, 0.80, -2.25], R, (g, mat, mk) => {
    g.add(mk(new THREE.CylinderGeometry(0.18, 0.19, 2.75, 26)));
    for (const cy of [-0.9, -0.2, 0.6, 1.1]) {
      const ring = mk(new THREE.CylinderGeometry(0.215, 0.215, 0.12, 24));
      ring.position.y = cy;
      g.add(ring);
    }
  });
  makePartUnit(parts, 7, '7-1', 2, 'D2', '15', [0, 8.35, -1.46], [0, 1.00, -1.55], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.09, -0.58], [0.09, -0.58], [0.08, 0.58], [-0.08, 0.58]], 0.14, 0.014)));
  });

  makePartUnit(parts, 7, '7-2', 1, 'D1', '5', [0, 7.65, -1.58], [0.95, 0.30, -2.25], R, (g, mat, mk) => {
    const rec = mk(extrudePoly([[-0.18, -0.62], [0.26, -0.52], [0.28, 0.38], [0.16, 0.62], [-0.18, 0.62]], 0.34, 0.020));
    rec.rotation.y = Math.PI / 2;
    g.add(rec);
  });
  makePartUnit(parts, 7, '7-2', 2, 'G1', '22', [0.16, 8.15, -1.46], [0.90, 0.50, -1.20], R, (g, mat, mk) => {
    g.add(mk(new THREE.CylinderGeometry(0.065, 0.065, 0.28, 18)));
  });

  makePartUnit(parts, 7, '7-3', 1, 'D3', '6', [0, 6.95, -1.70], [0, -0.80, -2.35], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.16, -0.42], [0.16, -0.42], [0.14, 0.42], [-0.14, 0.42]], 0.32, 0.018)));
  });
  makePartUnit(parts, 7, '7-3', 2, 'E4', '11', [0, 7.10, -1.48], [0.75, -0.50, -1.40], R, (g, mat, mk) => {
    for (const s of [-1, 1]) {
      const latch = mk(extrudePoly([[-0.04, -0.10], [0.04, -0.10], [0.04, 0.10], [-0.04, 0.10]], 0.10, 0.008));
      latch.position.x = s * 0.16;
      g.add(latch);
    }
  });

  makePartUnit(parts, 7, '7-4', 1, 'D3', '7', [0, 7.45, -1.28], [0, -0.20, -0.85], R, (g, mat, mk) => {
    const grip = mk(extrudePoly([[-0.06, -0.22], [0.06, -0.22], [0.08, 0.18], [-0.08, 0.18]], 0.22, 0.014));
    grip.rotation.x = 0.28;
    g.add(grip);
  });
  makePartUnit(parts, 7, '7-4', 2, 'G2', '2', [0, 7.56, -1.40], [0.95, 0, -1.20], R, (g, mat, mk) => {
    const pin = mk(new THREE.CylinderGeometry(0.045, 0.045, 0.38, 16));
    pin.rotation.z = Math.PI / 2;
    g.add(pin);
  });

  makePartUnit(parts, 7, '7-5', 1, 'D3', '1', [0, 6.26, -1.62], [0, -1.85, -1.85], R, (g, mat, mk) => {
    g.add(mk(latheCurve([[0.18, 0.32], [0.21, 0.12], [0.15, -0.02], [0.27, -0.28], [0.23, -0.28]], 26)));
  });
  makePartUnit(parts, 7, '7-5', 2, 'G1', '4', [0, 6.46, -1.62], [0.85, -1.55, -1.95], R, (g, mat, mk) => {
    g.add(mk(new THREE.CylinderGeometry(0.22, 0.23, 0.10, 22)));
  });

  makePartUnit(parts, 7, '7-6', 1, 'D2', '6', [0, 8.65, -1.62], [-0.95, 0.90, -2.05], R, (g, mat, mk) => {
    for (const s of [-1, 1]) {
      const cowl = mk(extrudePoly([[-0.10, -0.46], [0.10, -0.46], [0.08, 0.46], [-0.08, 0.46]], 0.28, 0.014));
      cowl.position.x = s * 0.18;
      g.add(cowl);
    }
  });

  makePartUnit(parts, 7, '7-7', 1, 'D2', '14', [0, 9.95, -1.62], [0, 2.25, -1.85], R, (g, mat, mk) => {
    g.add(mk(new THREE.CylinderGeometry(0.145, 0.155, 1.55, 24)));
    g.add(mk(latheCurve([[0.12, 0.65], [0.18, 0.72], [0.18, 0.84], [0.13, 0.86]], 24), frameMat, 'frame'));
  });

  makePartUnit(parts, 7, '7-8', 1, 'D1', '8', [0, 7.65, -1.32], [0, 0, -1.45], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.12, -0.16], [0.12, -0.16], [0.12, 0.16], [-0.12, 0.16]], 0.30, 0.015)));
  });

  // =========================================================================
  // SEC 8: SLEEK STEALTH-CHARCOAL BEAM RIFLE (SEATED IN BENT RIGHT HAND)
  // Steps 8-1 .. 8-6 (angled outward-forward in menacing combat carry!)
  // =========================================================================
  const rRX = 0.08, rRY = -0.10;
  makePartUnit(parts, 8, '8-1', 1, 'C1', '2', [-1.90, 5.26, 0.72], [-1.45, 0, 1.85], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    const rifleBody = mk(extrudePoly([
      [-0.92, -0.15], [-0.48, -0.16], [-0.36, -0.44], [-0.20, -0.44], [-0.12, -0.18],
      [0.94, -0.16], [1.08, 0.06], [0.84, 0.24], [-0.84, 0.22]
    ], 0.16, 0.018), charcoalMat, 'navy');
    rifleBody.rotation.y = -Math.PI / 2;
    pw.add(rifleBody);
  });
  makePartUnit(parts, 8, '8-1', 2, 'C5', '13', [-1.89, 5.10, 0.64], [-1.15, -0.70, 1.25], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    const guard = mk(extrudePoly([[-0.22, -0.06], [0.22, -0.06], [0.18, 0.06], [-0.18, 0.06]], 0.11, 0.010));
    guard.rotation.y = -Math.PI / 2;
    pw.add(guard);
  });

  makePartUnit(parts, 8, '8-2', 1, 'C5', '3', [-1.93, 5.04, 1.08], [-1.35, -0.85, 1.75], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    const tube = mk(new THREE.CylinderGeometry(0.065, 0.065, 0.74, 16));
    tube.rotation.x = Math.PI / 2;
    pw.add(tube);
  });
  makePartUnit(parts, 8, '8-2', 2, 'G1', '1', [-1.91, 5.08, 0.86], [-1.55, -0.60, 1.45], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    pw.add(mk(extrudePoly([[-0.08, -0.05], [0.08, -0.05], [0.07, 0.05], [-0.07, 0.05]], 0.16, 0.008)));
  });

  makePartUnit(parts, 8, '8-3', 1, 'A2', '18', [-1.91, 5.52, 0.88], [-1.20, 1.20, 1.65], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    const shroud = mk(extrudePoly([
      [-0.70, -0.06], [0.80, -0.04], [0.66, 0.13], [-0.58, 0.15]
    ], 0.18, 0.016));
    shroud.rotation.y = -Math.PI / 2;
    pw.add(shroud);
  }, '#f4f6fa', 'armor');
  makePartUnit(parts, 8, '8-3', 2, 'G1', '29', [-1.95, 5.12, 1.36], [-1.20, -0.50, 2.15], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    const ring = mk(new THREE.CylinderGeometry(0.088, 0.088, 0.16, 18));
    ring.rotation.x = Math.PI / 2;
    pw.add(ring);
  });

  makePartUnit(parts, 8, '8-4', 1, 'C5', '1', [-1.92, 5.26, 1.04], [-1.85, 0.20, 1.35], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    for (const s of [-1, 1]) {
      const rail = mk(extrudePoly([[-0.48, -0.055], [0.48, -0.055], [0.44, 0.055], [-0.44, 0.055]], 0.045, 0.008), coolGrayMat, 'armor');
      rail.rotation.y = -Math.PI / 2;
      rail.position.x = s * 0.105;
      pw.add(rail);
    }
  });

  makePartUnit(parts, 8, '8-5', 1, 'C5', '7', [-2.03, 5.20, 2.18], [-0.80, 0, 2.45], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    const barrel = mk(latheCurve([
      [0.056, -0.56], [0.056, 0.28], [0.082, 0.34], [0.074, 0.56], [0.042, 0.60]
    ], 22));
    barrel.rotation.x = Math.PI / 2;
    pw.add(barrel);
  });
  makePartUnit(parts, 8, '8-5', 2, 'G2', '3', [-1.86, 5.56, 0.48], [-1.20, 0.90, 0.85], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    const sight = mk(extrudePoly([[-0.12, -0.05], [0.12, -0.05], [0.08, 0.09], [-0.08, 0.09]], 0.09, 0.008));
    sight.rotation.y = -Math.PI / 2;
    pw.add(sight);
  });

  makePartUnit(parts, 8, '8-6', 1, 'A9', '7', [-1.88, 5.08, 0.42], [-1.55, -0.80, 0.65], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, rRX, rRY, 0);
    pw.add(mk(extrudePoly([[-0.09, -0.10], [0.09, -0.10], [0.09, 0.10], [-0.09, 0.10]], 0.16, 0.012)));
  });

  // =========================================================================
  // SEC 9: IGNITED BACKPACK BEAM SABER BLADE (Step 9-1)
  // =========================================================================
  makePartUnit(parts, 9, '9-1', 1, 'G6', '1', [-0.66, 9.82, -0.94], [-1.45, 2.05, -0.90], R, (g, mat, mk) => {
    const blade = mk(latheCurve([
      [0.038, -1.08], [0.058, -0.72], [0.048, 0.42], [0.022, 0.98], [0.002, 1.18]
    ], 20));
    blade.rotation.z = 0.22;
    g.add(blade);
  });

  // =========================================================================
  // SEC 10: MASSIVE RAZOR-TAPERED FORTUNE MEOW VER.CMM SHIELD (Steps 10-1 .. 10-7)
  // Matches p35_cover.png: Towering 4.4-unit razor-pointed layered GK shield!
  // =========================================================================
  const shdX = 2.42, shdY = 5.62, shdZ = 0.44;
  const shdRX = -0.14, shdRY = 0.26, shdRZ = -0.12;

  makePartUnit(parts, 10, '10-1', 1, 'C4', '13', [shdX - 0.08, shdY, shdZ], [1.85, 0.20, 0.65], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    const spine = mk(extrudePoly([
      [-0.44, 1.92], [0.44, 1.92], [0.56, 1.15], [0.42, -0.70], [0.16, -2.05], [-0.16, -2.05], [-0.42, -0.70], [-0.56, 1.15]
    ], 0.09, 0.018));
    spine.rotation.y = Math.PI / 2;
    pw.add(spine);
  });
  makePartUnit(parts, 10, '10-1', 2, 'G1', '5', [shdX + 0.14, shdY - 0.85, shdZ + 0.18], [2.75, -0.20, 1.30], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    const chevron = mk(extrudePoly([
      [0, -0.24], [0.22, 0.14], [0.12, 0.18], [0, -0.04], [-0.12, 0.18], [-0.22, 0.14]
    ], 0.055, 0.010));
    chevron.rotation.y = Math.PI / 2;
    pw.add(chevron);
  });

  makePartUnit(parts, 10, '10-2', 1, 'C2', '16', [shdX, shdY, shdZ], [2.15, 0.30, 1.00], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    // Massive razor-tapered Fortune Meow Pearl-White shield face
    const shieldFace = mk(extrudePoly([
      [-0.50, 2.12], [0.50, 2.12], [0.68, 1.24], [0.52, -0.68],
      [0.20, -2.26], [0, -2.42], [-0.20, -2.26], [-0.52, -0.68], [-0.68, 1.24]
    ], 0.11, 0.024));
    shieldFace.rotation.y = Math.PI / 2;
    pw.add(shieldFace);
    // Cool-Gray GK layered upper shield cheek armor splits
    const upperSplit = mk(extrudePoly([
      [-0.42, 1.98], [0.42, 1.98], [0.52, 1.18], [0.36, 0.42], [-0.36, 0.42], [-0.52, 1.18]
    ], 0.06, 0.014), coolGrayMat, 'armor');
    upperSplit.rotation.y = Math.PI / 2;
    upperSplit.position.x = 0.07;
    pw.add(upperSplit);
    // Legendary oversized Shield Amuro Ray "A" Water-Slide Crest!
    addDecalMesh(pw, 'amuro_shield', 0.86, 0.86, [0.118, 1.38, 0], [0, Math.PI / 2, 0]);
  });
  makePartUnit(parts, 10, '10-2', 2, 'C3', '2', [shdX + 0.10, shdY + 0.24, shdZ + 0.04], [2.55, 0.40, 1.20], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    const darkCenter = mk(extrudePoly([
      [-0.28, 1.18], [0.28, 1.18], [0.36, 0.42], [0.16, -1.16], [-0.16, -1.16], [-0.36, 0.42]
    ], 0.08, 0.016));
    darkCenter.rotation.y = Math.PI / 2;
    pw.add(darkCenter);
    // Crisp White-on-Charcoal E.F.S.F. / LOND BELL Center Shield Stencil
    addDecalMesh(pw, 'shield_efsf', 0.42, 0.62, [0.064, 0.16, 0], [0, Math.PI / 2, 0]);
  });

  makePartUnit(parts, 10, '10-3', 1, 'C2', '12', [shdX + 0.06, shdY - 1.18, shdZ + 0.16], [2.40, -0.50, 1.05], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    for (const s of [-1, 1]) {
      const wing = mk(extrudePoly([[0, -0.78], [s * 0.24, -0.22], [s * 0.28, 0.68], [0, 0.58]], 0.08, 0.014), coolGrayMat, 'armor');
      wing.rotation.y = Math.PI / 2;
      wing.position.z = s * 0.20;
      pw.add(wing);
    }
  });
  makePartUnit(parts, 10, '10-3', 2, 'C3', '5', [shdX + 0.10, shdY - 1.48, shdZ + 0.20], [2.60, -0.65, 1.15], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    // Razor-sharp Stealth Charcoal lower nose cone + subtle crimson sensor slit
    const nose = mk(extrudePoly([[-0.22, 0.54], [0.22, 0.54], [0.14, -0.68], [0, -0.84], [-0.14, -0.68]], 0.08, 0.012));
    nose.rotation.y = Math.PI / 2;
    pw.add(nose);
    const redSlit = mk(extrudePoly([[-0.024, -0.075], [0.024, -0.075], [0.018, 0.075], [-0.018, 0.075]], 0.064, 0.005), crimsonRedMat, 'accent');
    redSlit.position.set(0.05, -0.22, 0);
    pw.add(redSlit);
  });

  makePartUnit(parts, 10, '10-4', 1, 'C5', '15', [shdX - 0.16, shdY + 0.12, shdZ - 0.04], [1.30, 0, -0.80], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    pw.add(mk(extrudePoly([[-0.12, -0.95], [0.12, -0.95], [0.14, 0.95], [-0.14, 0.95]], 0.44, 0.018)));
    const cannon = mk(new THREE.CylinderGeometry(0.042, 0.052, 1.15, 16));
    cannon.position.set(0.05, -1.25, 0.06);
    pw.add(cannon);
  });
  makePartUnit(parts, 10, '10-4', 2, 'G1', '25', [shdX - 0.10, shdY - 1.75, shdZ + 0.22], [1.55, -1.25, 0.80], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    pw.add(mk(new THREE.CylinderGeometry(0.055, 0.072, 0.20, 16)));
  });

  makePartUnit(parts, 10, '10-5', 1, 'C4', '18', [shdX - 0.10, shdY - 0.10, shdZ], [1.55, -0.20, -0.65], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    for (const s of [-1, 1]) {
      const rib = mk(extrudePoly([[-0.06, -0.78], [0.06, -0.78], [0.06, 0.78], [-0.06, 0.78]], 0.07, 0.010));
      rib.rotation.y = Math.PI / 2;
      rib.position.z = s * 0.24;
      pw.add(rib);
    }
  });
  makePartUnit(parts, 10, '10-5', 2, 'G5', '2', [shdX - 0.04, shdY - 0.55, shdZ + 0.12], [1.85, -0.40, 1.10], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    pw.add(mk(extrudePoly([[-0.04, -0.12], [0.04, -0.12], [0.04, 0.12], [-0.04, 0.12]], 0.14, 0.006)));
  });

  makePartUnit(parts, 10, '10-6', 1, 'C2', '2', [shdX - 0.20, shdY + 0.34, shdZ + 0.16], [1.45, 0.30, 1.25], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    pw.add(mk(extrudePoly([[-0.08, -0.48], [0.08, -0.48], [0.08, 0.48], [-0.08, 0.48]], 0.14, 0.012)));
  });
  makePartUnit(parts, 10, '10-6', 2, 'G5', '9', [shdX - 0.18, shdY + 0.34, shdZ + 0.24], [1.65, 0.30, 1.75], R, (g, mat, mk) => {
    const pw = makePoseWrap(g, shdRX, shdRY, shdRZ);
    for (let m = 0; m < 4; m++) {
      const warhead = mk(latheCurve([[0.038, -0.14], [0.044, 0.04], [0.025, 0.12], [0.002, 0.16]], 16), crimsonRedMat, 'accent');
      warhead.rotation.x = Math.PI / 2;
      warhead.position.y = 0.33 - m * 0.22;
      pw.add(warhead);
    }
  });

  makePartUnit(parts, 10, '10-7', 1, 'G4', '6', [2.14, 6.02, 0.22], [1.05, 0, -0.45], R, (g, mat, mk) => {
    const arm = mk(extrudePoly([[-0.22, -0.14], [0.22, -0.14], [0.18, 0.14], [-0.18, 0.14]], 0.24, 0.014));
    g.add(arm);
    addSnapPeg(g, mat, [-1, 0, 0], 0.18, 0.045);
  });

  // =========================================================================
  // SEC 11: CATHEDRAL ANGEL-WING 6+6 DOUBLE FIN FUNNELS (THE SHOWSTOPPER!)
  // Matches p35_cover.png & sec12_03.webp:
  // - Razor-tapered needle-spear wings (Pure Pearl White + Cool Gray + Stealth Charcoal vents)
  // - Iconic clustered Burnt-Tangerine Orange-Gold mechanical hinge cascade across shoulders
  // - Organ-pipe ascending cathedral staircase + soaring UNFOLDED inner (#1) & outer (#6) spears!
  // =========================================================================
  const funnelUnits = [];
  const FIN_FUNNEL_ATTACK_SLOTS = [
    // slot 0 (#01 R / #07 L): High inner crown above shoulders
    { ax: 2.15, ay: 10.55, az: -0.45, rx:  0.05, ry: 1.35, rz:  0.02, cFold: 1.14 },
    // slot 1 (#02 R / #08 L): High upper-mid crescent
    { ax: 3.00, ay:  9.75, az:  0.00, rx:  0.07, ry: 1.32, rz:  0.01, cFold: 1.12 },
    // slot 2 (#03 R / #09 L): Upper-outer wing arc
    { ax: 3.85, ay:  8.85, az: -0.35, rx:  0.04, ry: 1.29, rz:  0.00, cFold: 1.12 },
    // slot 3 (#04 R / #10 L): Mid-level vanguard flank
    { ax: 4.70, ay:  7.80, az:  0.10, rx:  0.00, ry: 1.26, rz: -0.01, cFold: 1.12 },
    // slot 4 (#05 R / #11 L): Lower-mid flank
    { ax: 5.55, ay:  6.70, az: -0.25, rx: -0.04, ry: 1.23, rz: -0.02, cFold: 1.12 },
    // slot 5 (#06 R / #12 L): Outer sovereign long spear
    { ax: 6.45, ay:  5.80, az:  0.15, rx: -0.03, ry: 1.22, rz: -0.03, cFold: 1.16 }
  ];

  makePartUnit(parts, 11, '11-1', 1, 'C6', '3', [3.65, 0.78, -1.25], [1.55, 1.25, -0.50], R, (g, mat, mk) => {
    for (let k = -2; k <= 2; k++) {
      const cradle = mk(extrudePoly([[-0.08, -0.07], [0.08, -0.07], [0.08, 0.11], [0.04, 0.11], [0.04, 0], [-0.04, 0], [-0.04, 0.11], [-0.08, 0.11]], 0.16, 0.008));
      cradle.position.x = k * 0.22;
      g.add(cradle);
    }
  });
  makePartUnit(parts, 11, '11-2', 1, 'B1', '5', [3.65, 0.64, -1.25], [1.45, 0.95, -0.50], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.68, -0.10], [0.68, -0.10], [0.64, 0.10], [-0.64, 0.10]], 0.22, 0.015)));
  });
  makePartUnit(parts, 11, '11-3', 1, 'B1', '13', [3.65, 0.64, -1.47], [1.65, 0.85, -1.15], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.56, -0.08], [0.56, -0.08], [0.52, 0.08], [-0.52, 0.08]], 0.14, 0.012)));
  });
  makePartUnit(parts, 11, '11-4', 1, 'F2', '1', [3.65, 0.10, -1.25], [1.40, 0.35, -0.50], R, (g, mat, mk) => {
    const dockBase = mk(extrudePoly([[-0.55, -0.40], [0.55, -0.40], [0.48, 0.40], [-0.48, 0.40]], 0.14, 0.020));
    dockBase.rotation.x = Math.PI / 2;
    g.add(dockBase);
  });
  makePartUnit(parts, 11, '11-4', 2, 'F2', '3', [3.65, 0.36, -1.25], [1.40, 0.65, -0.50], R, (g, mat, mk) => {
    g.add(mk(new THREE.CylinderGeometry(0.14, 0.18, 0.46, 16)));
  });

  // Exact Fortune Meow / sec12_03.webp Cathedral Organ-Pipe Wing Lengths!
  const UPPER_SPEAR_LEN = [3.35, 3.72, 4.10, 4.50, 4.92, 5.45];
  const LOWER_SPEAR_LEN = [3.60, 1.92, 1.80, 1.68, 1.56, 5.65];

  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const fx = s * (0.98 + i * 0.41);
      const fy = 8.10 + i * 0.164; // Iconic ascending Burnt-Orange hinge chevron!
      const fz = -1.28 - i * 0.14; // Rearward V-wing angel sweep!
      const wingRY = -s * (0.14 + i * 0.024);
      const wingRZ = -s * (0.042 + i * 0.014);
      const upLen = UPPER_SPEAR_LEN[i];
      const dnLen = LOWER_SPEAR_LEN[i];

      // STEP 11-5: 24 Razor-Tapered Cathedral Needle-Spear Fin Funnel Wing Blades!
      const bladeGroup = makePartUnit(parts, 11, '11-5', 1, 'E2', (s < 0 && i === 0) ? '2' : '', [fx, fy, fz], [s * (1.2 + i * 0.22), 1.65, -1.05], R, (g, mat, mk) => {
        const pw = makePoseWrap(g, 0, wingRY, wingRZ);
        const upperPivot = new THREE.Group();
        const lowerPivot = new THREE.Group();

        const makeSpearBlade = (dirY, len) => {
          const bWrap = new THREE.Group();
          const baseY = 0.24 * dirY;
          const midY = (0.24 + len * 0.46) * dirY;
          const shoulderY = (0.24 + len * 0.86) * dirY;
          const tipY = (0.24 + len) * dirY;

          // Razor-tapered Pure Pearl White outer blade hull
          const whiteSpear = mk(extrudePoly([
            [-0.17, baseY], [0.17, baseY],
            [0.145, midY], [0.095, shoulderY],
            [0.032, tipY], [-0.032, tipY],
            [-0.095, shoulderY], [-0.145, midY]
          ], 0.10, 0.014));
          bWrap.add(whiteSpear);

          // Layered Cool-Gray GK mid-panel armor plate
          const coolLayer = mk(extrudePoly([
            [-0.135, (0.36) * dirY], [0.135, (0.36) * dirY],
            [0.105, (0.36 + len * 0.56) * dirY], [-0.105, (0.36 + len * 0.56) * dirY]
          ], 0.125, 0.010), coolGrayMat, 'armor');
          bWrap.add(coolLayer);

          // Recessed Stealth-Charcoal psycho-emitter inner spine channel (tapered chamfer!)
          const coreLen = Math.max(0.65, len * 0.78);
          const coreStrip = mk(extrudePoly([
            [-0.044, -coreLen * 0.5], [0.044, -coreLen * 0.5], [0.032, coreLen * 0.5], [-0.032, coreLen * 0.5]
          ], 0.122, 0.006), e1Mat, 'navy');
          coreStrip.position.y = dirY * (0.34 + coreLen * 0.5);
          bWrap.add(coreStrip);

          // Stepped dark cooling louvers along the spear face
          const slotCount = len > 3.2 ? 3 : 2;
          for (let k = 0; k < slotCount; k++) {
            const sy = dirY * (0.85 + k * (len * 0.24));
            const louver = mk(extrudePoly([
              [-0.078, -0.036], [0.078, -0.036], [0.068, 0.036], [-0.068, 0.036]
            ], 0.128, 0.006), charcoalMat, 'navy');
            louver.position.y = sy;
            bWrap.add(louver);
          }

          // Signature Burnt-Tangerine Orange-Gold mechanical emitter collar band near hinge
          const orangeBand = mk(extrudePoly([
            [-0.16, -0.11], [0.16, -0.11], [0.15, 0.11], [-0.15, 0.11]
          ], 0.135, 0.010), e5Mat, 'gold');
          orangeBand.position.y = dirY * 0.52;
          bWrap.add(orangeBand);

          // Authentic Water-Slide Decals on upper Fin Funnel blades (numbered 01..12, front + rear!)
          if (dirY > 0) {
            const funnelNum = String(s < 0 ? (i + 1) : (i + 7)).padStart(2, '0');
            const decY = 0.24 + len * 0.36;
            const decW = 0.24;
            const decH = Math.min(0.68, len * 0.18);
            addDecalMesh(bWrap, 'funnel_blade', decW, decH, [0, decY, 0.076], [0, 0, 0], funnelNum);
            addDecalMesh(bWrap, 'funnel_blade', decW, decH, [0, decY, -0.076], [0, Math.PI, 0], funnelNum);
          }

          return bWrap;
        };

        upperPivot.add(makeSpearBlade(1, upLen));
        lowerPivot.add(makeSpearBlade(-1, dnLen));
        pw.add(upperPivot);
        pw.add(lowerPivot);
        g.userData.upperPivot = upperPivot;
        g.userData.lowerPivot = lowerPivot;
      });

      // STEP 11-6: 12 Clustered Burnt-Orange & Mid-Gray Articulated Central Mechanical Hinges!
      const hingeGroup = makePartUnit(parts, 11, '11-6', 1, 'E3', (s < 0 && i === 0) ? '3' : '', [fx, fy, fz], [s * 1.65, 0, -1.45], R, (g, mat, mk) => {
        const pw = makePoseWrap(g, 0, wingRY, wingRZ);
        // Technical Mid-Gray mechanical outer housing
        const cHinge = mk(extrudePoly([
          [-0.185, -0.28], [0.185, -0.28], [0.21, 0], [0.185, 0.28], [-0.185, 0.28]
        ], 0.20, 0.016));
        pw.add(cHinge);
        // Vibrant Burnt-Tangerine Orange-Gold dual articulated pivot drums & core (icon of p35_cover.png!)
        const orangeCore = mk(extrudePoly([
          [-0.135, -0.20], [0.135, -0.20], [0.15, 0], [0.135, 0.20], [-0.135, 0.20]
        ], 0.24, 0.012), orangeGoldMat, 'gold');
        pw.add(orangeCore);
        for (const py of [-0.14, 0.14]) {
          const drum = mk(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 14), orangeGoldMat, 'gold');
          drum.rotation.z = Math.PI / 2;
          drum.position.y = py;
          pw.add(drum);
        }
      });

      // STEP 11-7: Stealth-Charcoal Hinge End-Locks E6(1) & Inter-Funnel Coupling Clips G4(1)/(2)
      let endLockGroup = null;
      let clipGroup = null;
      if (i === 0 || i === 5) {
        endLockGroup = makePartUnit(parts, 11, '11-7', 1, 'E6', (s < 0 && i === 0) ? '1' : '', [fx, fy, fz - 0.12], [s * 1.45, 0.15, -1.65], R, (g, mat, mk) => {
          const pw = makePoseWrap(g, 0, wingRY, wingRZ);
          pw.add(mk(extrudePoly([[-0.13, -0.16], [0.13, -0.16], [0.13, 0.16], [-0.13, 0.16]], 0.09, 0.010)));
        });
      }
      if (i < 5) {
        clipGroup = makePartUnit(parts, 11, '11-7', 2, 'G4', (s < 0 && i === 0) ? '1' : ((s > 0 && i === 0) ? '2' : ''), [fx + s * 0.205, fy + 0.082, fz - 0.07], [s * 1.85, 0, -1.85], R, (g, mat, mk) => {
          const pw = makePoseWrap(g, 0, wingRY, wingRZ);
          pw.add(mk(extrudePoly([[-0.11, -0.09], [0.11, -0.09], [0.11, 0.09], [-0.11, 0.09]], 0.12, 0.010)));
        });
      }

      const bladeIndex = (s < 0 ? 0 : 6) + i;
      const slotCfg = FIN_FUNNEL_ATTACK_SLOTS[i];
      const restPos = new THREE.Vector3(fx, fy, fz);
      const attackPos = new THREE.Vector3(s * slotCfg.ax, slotCfg.ay, slotCfg.az);
      const restRot = new THREE.Euler(0, 0, 0);
      const attackRot = new THREE.Euler(slotCfg.rx, -s * slotCfg.ry, -s * slotCfg.rz);

      funnelUnits.push({
        bladeIndex,
        funnelNumber: String(bladeIndex + 1).padStart(2, '0'),
        side: s < 0 ? 'R' : 'L',
        sideSign: s,
        slotIndex: i,
        group: bladeGroup,
        bladeGroup,
        hingeGroup,
        endLockGroup,
        clipGroup,
        upperBlade: bladeGroup.userData.upperPivot,
        lowerBlade: bladeGroup.userData.lowerPivot,
        upperPivot: bladeGroup.userData.upperPivot,
        lowerPivot: bladeGroup.userData.lowerPivot,
        home: restPos.clone(),
        restPos,
        restRot,
        attackPos,
        attackOffset: new THREE.Vector3(),
        attackRot,
        cFoldAngle: slotCfg.cFold,
        hoverPhase: +(i * 0.68 + (s > 0 ? 0.85 : 0.0)).toFixed(3)
      });
    }
  }

  // =========================================================================
  // SEC 12: COLLECTOR'S STEPPED OCTAGONAL ACTION BASE & FLIGHT RODS
  // Steps 12-1, 12-2, 12-3 (3 distinct steps!)
  // =========================================================================
  makePartUnit(parts, 12, '12-1', 1, 'F1', '8', [0, 0.06, -0.22], [0, -1.65, 0], R, (g, mat, mk) => {
    const oct = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      oct.push([Math.cos(a) * 2.85, Math.sin(a) * 2.45]);
    }
    const base = mk(extrudePoly(oct, 0.12, 0.030));
    base.rotation.x = Math.PI / 2;
    g.add(base);
    // Stepped inner gunmetal collector deck plate
    const deckOct = oct.map(([ox, oy]) => [ox * 0.78, oy * 0.78]);
    const deck = mk(extrudePoly(deckOct, 0.05, 0.012), frameMat, 'frame');
    deck.rotation.x = Math.PI / 2;
    deck.position.y = 0.07;
    g.add(deck);
  });
  makePartUnit(parts, 12, '12-1', 2, 'F1', '1', [0, 2.95, -1.62], [0, -1.20, -2.00], R, (g, mat, mk) => {
    const pillar = mk(extrudePoly([[-0.17, -2.84], [0.17, -2.84], [0.13, 2.84], [-0.13, 2.84]], 0.34, 0.020));
    pillar.rotation.x = 0.20;
    g.add(pillar);
  });
  makePartUnit(parts, 12, '12-1', 3, 'F2', '6', [0, 1.55, -1.22], [0, -0.80, -1.40], R, (g, mat, mk) => {
    const strut = mk(new THREE.CylinderGeometry(0.085, 0.10, 2.52, 16));
    strut.rotation.x = -0.35;
    g.add(strut);
  });

  makePartUnit(parts, 12, '12-2', 1, 'A3', '5', [0, 5.55, -0.88], [0, 0, -1.85], R, (g, mat, mk) => {
    g.add(mk(extrudePoly([[-0.15, -0.20], [0.15, -0.20], [0.15, 0.20], [-0.15, 0.20]], 0.68, 0.018)));
    addSnapPeg(g, mat, [0, 0, 1], 0.18, 0.050, [0, 0, 0.34]);
  });

  for (const s of [-1, 1]) {
    makePartUnit(parts, 12, '12-3', 1, 'G4', s < 0 ? '4' : '', [s * 0.80, 8.32, -1.16], [s * 1.45, 0.80, -1.45], R, (g, mat, mk) => {
      g.add(mk(extrudePoly([[-0.20, -0.15], [0.20, -0.15], [0.20, 0.15], [-0.20, 0.15]], 0.34, 0.015)));
    });
    makePartUnit(parts, 12, '12-3', 2, 'F3', s < 0 ? '1' : '2', [s * 3.10, 2.55, -1.25], [s * 2.05, 0, 0.80], R, (g, mat, mk) => {
      // Articulated 2-segment angled crystal-clear flight support rod (matching sec12_03b / p34b_flight_rods!)
      const lowerRod = mk(new THREE.CylinderGeometry(0.042, 0.048, 2.75, 16));
      lowerRod.position.set(-s * 0.35, -1.10, 0.22);
      lowerRod.rotation.z = -s * 0.28;
      g.add(lowerRod);
      const elbow = mk(new THREE.SphereGeometry(0.062, 12, 10));
      elbow.position.set(s * 0.02, 0.15, 0.22);
      g.add(elbow);
      const upperRod = mk(new THREE.CylinderGeometry(0.036, 0.042, 2.60, 16));
      upperRod.position.set(-s * 0.12, 1.38, -0.15);
      upperRod.rotation.z = s * 0.14;
      upperRod.rotation.x = -0.26;
      g.add(upperRod);
    });
  }

  // Flush-seat the entire upper body (Head, Torso, Arms, Backpack, Weapons, 12 Fin Funnels & Funnel Hangers)
  // down onto the Pelvis waist socket cup so the abdomen plugs 100% into the waist with ZERO exposed peg gap,
  // while keeping floor-mounted Mục 11 Charging Base steps (11-1..11-4) flush on the hangar floor!
  const WAIST_SEAT_DY = -0.34;
  const UPPER_BODY_SECS = new Set([1, 2, 3, 6, 7, 8, 9, 10, 11]);
  const FLOOR_CHARGING_BASE_STEPS = new Set(['11-1', '11-2', '11-3', '11-4']);
  for (const p of parts) {
    if (FLOOR_CHARGING_BASE_STEPS.has(p.step)) continue;
    const isFunnelHanger = p.secId === 12 && p.step === '12-3' && p.runner === 'G4';
    if (UPPER_BODY_SECS.has(p.secId) || isFunnelHanger) {
      p.homePos.y += WAIST_SEAT_DY;
      p.group.position.y += WAIST_SEAT_DY;
    }
  }
  for (const fu of funnelUnits) {
    fu.restPos.y += WAIST_SEAT_DY;
    fu.home.copy(fu.restPos);
    fu.attackOffset.copy(fu.attackPos).sub(fu.restPos);
  }

  for (const p of parts) {
    sceneRoot.add(p.group);
  }

  return { parts, funnelUnits };
}

// ============================================================================
// ZERO-LEAK POOLED 3D SPRUE GEOMETRIES, MATERIAL CACHES & TRANSIENT DISPOSAL
// ============================================================================
function markShared(resource) {
  if (resource) {
    resource.userData = { ...(resource.userData || {}), isShared: true };
  }
  return resource;
}

export const SHARED_SPRUE_GEOS = (() => {
  const cylX10 = new THREE.CylinderGeometry(1, 1, 1, 10);
  cylX10.rotateZ(Math.PI / 2);
  const cylX8 = new THREE.CylinderGeometry(1, 1, 1, 8);
  cylX8.rotateZ(Math.PI / 2);
  return Object.freeze({
    plane: markShared(new THREE.PlaneGeometry(1, 1)),
    box: markShared(new THREE.BoxGeometry(1, 1, 1)),
    cylY10: markShared(new THREE.CylinderGeometry(1, 1, 1, 10)),
    cylX10: markShared(cylX10),
    cylY8: markShared(new THREE.CylinderGeometry(1, 1, 1, 8)),
    cylX8: markShared(cylX8),
    gateNub: markShared(new THREE.CylinderGeometry(0.015, 0.024, 0.12, 8)),
    cutRing: markShared(new THREE.TorusGeometry(0.058, 0.015, 8, 18)),
    cornerSphere: markShared(new THREE.SphereGeometry(1, 10, 8))
  });
})();

function getSharedSprueGeos() {
  return SHARED_SPRUE_GEOS;
}

const TRANSIENT_TEX_SLOTS = [
  'map', 'emissiveMap', 'alphaMap', 'bumpMap', 'normalMap',
  'roughnessMap', 'metalnessMap', 'aoMap', 'lightMap', 'envMap', 'specularMap'
];

/**
 * Safely disposes all non-shared geometries, materials, and texture maps inside a transient Three.js group
 * (such as `stepSprueRoot` or `guideArrowsRoot`) and removes all children without touching `isShared` pools.
 */
export function disposeTransientGroup(group) {
  if (!group || typeof group.traverse !== 'function') return;

  const geosToDispose = new Set();
  const matsToDispose = new Set();
  const texsToDispose = new Set();

  group.traverse((obj) => {
    if (obj === group) return;
    const geo = obj.geometry;
    if (geo && !geo.userData?.isShared && typeof geo.dispose === 'function') {
      geosToDispose.add(geo);
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || mat.userData?.isShared) continue;
        if (typeof mat.dispose === 'function') matsToDispose.add(mat);
        for (const slot of TRANSIENT_TEX_SLOTS) {
          const tex = mat[slot];
          if (tex && tex.isTexture && !tex.userData?.isShared && typeof tex.dispose === 'function') {
            texsToDispose.add(tex);
          }
        }
      }
    }
  });

  for (const tex of texsToDispose) tex.dispose();
  for (const mat of matsToDispose) mat.dispose();
  for (const geo of geosToDispose) geo.dispose();

  while (group.children && group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

/**
 * Leak-free kit-switching disposer for `gundamRoot`:
 * - Collects all non-shared geometries, non-shared materials on `obj.material`, `obj.userData._verifiedMat`,
 *   and `obj.userData._verifiedLineMat`, plus non-shared textures across all 11 standard texture slots.
 * - Cleans up any per-model `GHOST_XRAY_MAT_CACHE` entry keyed by a non-shared `baseMat` (e.g., RX-93 `domeMat`).
 * - NEVER disposes any `isShared: true` geometry, material, or texture!
 */
export function disposeModelRoot(gundamRoot) {
  if (!gundamRoot || typeof gundamRoot.traverse !== 'function') {
    return { geometries: 0, materials: 0, textures: 0 };
  }

  const geosToDispose = new Set();
  const matsToDispose = new Set();
  const texsToDispose = new Set();

  const collectNonSharedMat = (mat) => {
    if (!mat || mat.userData?.isShared) return;
    if (typeof mat.dispose === 'function') matsToDispose.add(mat);
    for (const slot of TRANSIENT_TEX_SLOTS) {
      const tex = mat[slot];
      if (tex && tex.isTexture && !tex.userData?.isShared && typeof tex.dispose === 'function') {
        texsToDispose.add(tex);
      }
    }
    const ghostClone = GHOST_XRAY_MAT_CACHE.get(mat);
    if (ghostClone) {
      GHOST_XRAY_MAT_CACHE.delete(mat);
      if (typeof ghostClone.dispose === 'function') matsToDispose.add(ghostClone);
    }
  };

  gundamRoot.traverse((obj) => {
    if (obj === gundamRoot) return;
    const geo = obj.geometry;
    if (geo && !geo.userData?.isShared && typeof geo.dispose === 'function') {
      geosToDispose.add(geo);
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) collectNonSharedMat(m);
    }
    if (obj.userData) {
      const vm = obj.userData._verifiedMat;
      if (vm) {
        const vMats = Array.isArray(vm) ? vm : [vm];
        for (const m of vMats) collectNonSharedMat(m);
      }
      if (obj.userData._verifiedLineMat) {
        collectNonSharedMat(obj.userData._verifiedLineMat);
      }
    }
  });

  for (const tex of texsToDispose) tex.dispose();
  for (const mat of matsToDispose) mat.dispose();
  for (const geo of geosToDispose) geo.dispose();

  while (gundamRoot.children && gundamRoot.children.length > 0) {
    gundamRoot.remove(gundamRoot.children[0]);
  }
  if (gundamRoot.userData) {
    delete gundamRoot.userData.colorMode;
    delete gundamRoot.userData.xrayMode;
    delete gundamRoot.userData.decalMode;
    delete gundamRoot.userData.decalInMasterPass;
    delete gundamRoot.userData.activeDecalZoneId;
    delete gundamRoot.userData.kitId;
  }

  return {
    geometries: geosToDispose.size,
    materials: matsToDispose.size,
    textures: texsToDispose.size
  };
}

// ============================================================================
// HIGH-CONTRAST 3D RUNNER CODE SIGN TEXTURE (SAFE IN BROWSER & NODE.JS!)
// ============================================================================
const SIGN_TEX_CACHE = new Map();
const SIGN_MAT_CACHE = new Map();

function makeRunnerSignTexture(runnerCode, hexColor, partTags = [], theme = 'light') {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const resolvedTheme = theme === 'dark' ? 'dark' : 'light';
  const hexNorm = String(hexColor || '#cbd5e1').toLowerCase();
  const subText = partTags.length ? partTags.slice(0, 3).join(' ') : 'RUNNER';
  const key = `${resolvedTheme}_${runnerCode}_${hexNorm}_${subText}`;
  if (SIGN_TEX_CACHE.has(key)) return SIGN_TEX_CACHE.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx) return null;

  const isDark = resolvedTheme === 'dark';

  // Dual-theme industrial CAD badge card (Titanium Matte Light #FFFFFF vs Graphite Dark #161A22)
  ctx.fillStyle = isDark ? '#161A22' : '#FFFFFF';
  ctx.fillRect(0, 0, 256, 144);

  // Colored runner swatch band along top edge
  ctx.fillStyle = hexColor || '#cbd5e1';
  ctx.fillRect(0, 0, 256, 18);

  // Crisp Signal Vermilion (#E5482B) architectural border
  ctx.strokeStyle = '#E5482B';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 140);

  // Dynamic font size so multi-kit codes (A, A1, SB-13, FA-CORE) never clip on 256px canvas
  const codeStr = String(runnerCode || '');
  const codeLen = codeStr.length;
  const codeFontPx = codeLen <= 2 ? 72 : (codeLen <= 4 ? 56 : (codeLen <= 6 ? 44 : 36));
  ctx.fillStyle = isDark ? '#EEF0F4' : '#14171C';
  ctx.font = `800 ${codeFontPx}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(codeStr, 128, 72, 232);

  // Signal Vermilion subtitle showing active part numbers
  ctx.fillStyle = '#E5482B';
  ctx.font = '700 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(partTags.length ? `PART ${subText}` : `RUNNER ${codeStr}`, 128, 122, 236);

  const tex = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  markShared(tex);
  tex.userData.theme = resolvedTheme;
  SIGN_TEX_CACHE.set(key, tex);
  return tex;
}

function getRunnerSignMaterial(runnerCode, hexColor, partTags = [], theme = 'light') {
  const resolvedTheme = theme === 'dark' ? 'dark' : 'light';
  const hexNorm = String(hexColor || '#cbd5e1').toLowerCase();
  const subText = partTags.length ? partTags.slice(0, 3).join(' ') : 'RUNNER';
  const tex = makeRunnerSignTexture(runnerCode, hexColor, partTags, resolvedTheme);
  const key = tex
    ? `tex_${resolvedTheme}_${runnerCode}_${hexNorm}_${subText}`
    : `flat_${resolvedTheme}_${hexNorm || '#e2e8f0'}`;
  if (SIGN_MAT_CACHE.has(key)) return SIGN_MAT_CACHE.get(key);
  const mat = markShared(
    tex
      ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
      : new THREE.MeshBasicMaterial({ color: hexColor || '#e2e8f0', side: THREE.DoubleSide })
  );
  mat.userData.theme = resolvedTheme;
  SIGN_MAT_CACHE.set(key, mat);
  return mat;
}

function createRunnerSignMesh(runnerCode, hexColor, w, h, partTags = [], theme = 'light') {
  const geos = getSharedSprueGeos();
  const signMat = getRunnerSignMaterial(runnerCode, hexColor, partTags, theme);
  const sign = new THREE.Mesh(geos.plane, signMat);
  sign.scale.set(w, h, 1);
  sign.userData.skipColorMode = true;
  return sign;
}

/**
 * Builds realistic 3D Molded Cylindrical Plastic Runner Sprues + High-Contrast 3D Runner Sign Tags
 * + Beveled Sorting Trays for Wave Batch-Cut Steps
 */
export function build3DRunnerWorkbench(workbenchRoot, waveInfo, KIT, opts = {}) {
  while (workbenchRoot.children.length) {
    workbenchRoot.remove(workbenchRoot.children[0]);
  }
  const resolvedOpts = (opts && typeof opts === 'object') ? opts : {};
  const theme = resolvedOpts.theme === 'dark' ? 'dark' : 'light';
  const useLegacyRx93 = shouldUseLegacyRx93Overrides(KIT, resolvedOpts);
  const runnerOpts = { ...resolvedOpts, kitData: KIT, useLegacyRx93Overrides: useLegacyRx93 };

  const R = KIT.runners;
  const runners = Object.keys(R).filter(r =>
    KIT.sections.some(sec => sec.wave === waveInfo.wave && sec.steps.some(st => st.parts.some(p => p[0] === r)))
  );
  const cols = Math.min(6, Math.ceil(Math.sqrt(Math.max(1, runners.length) * 1.5)));
  const trayMat = new THREE.MeshPhysicalMaterial({ color: 0x1e293b, roughness: 0.4, clearcoat: 0.2 });

  const trayCenters = [];
  waveInfo.trays.forEach((tName, idx) => {
    const tx = (idx - (waveInfo.trays.length - 1) * 0.5) * 2.15;
    const trayGroup = new THREE.Group();
    trayGroup.position.set(tx, 0.16, 2.75);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 1.25), trayMat);
    trayGroup.add(base);
    for (const [wx, wz, sx, sz] of [[0, -0.60, 1.78, 0.08], [0, 0.60, 1.78, 0.08], [-0.86, 0, 0.08, 1.26], [0.86, 0, 0.08, 1.26]]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.30, sz), trayMat);
      wall.position.set(wx, 0.12, wz);
      trayGroup.add(wall);
    }
    workbenchRoot.add(trayGroup);
    trayCenters.push({ name: tName, pos: new THREE.Vector3(tx, 0.45, 2.75) });
  });

  const sprueEntries = [];
  runners.forEach((r, idx) => {
    const col = idx % cols, row = Math.floor(idx / cols);
    const rx = (col - (cols - 1) * 0.5) * 1.68;
    const rz = -2.35 + row * 1.48;
    const isRetiring = waveInfo.retire.includes(r);
    const rMeta = resolveRunnerMeta(r, R, runnerOpts);
    const mat = getRunnerMaterial(r, R, null, null, runnerOpts);
    const hex = rMeta.color || '#cbd5e1';

    const sprueGroup = new THREE.Group();
    sprueGroup.position.set(rx, 0.10, rz);

    const fw = 0.62, fd = 0.50, rad = 0.028;
    const barZ = new THREE.CylinderGeometry(rad, rad, fd * 2, 12);
    barZ.rotateX(Math.PI / 2);
    const barX = new THREE.CylinderGeometry(rad, rad, fw * 2, 12);
    barX.rotateZ(Math.PI / 2);

    for (const ox of [-fw, fw]) {
      const m = new THREE.Mesh(barZ, mat);
      m.position.x = ox;
      sprueGroup.add(m);
    }
    for (const oz of [-fd, 0, fd]) {
      const m = new THREE.Mesh(barX, mat);
      m.position.z = oz;
      sprueGroup.add(m);
    }

    // Molded runner code tab plate + crisp tilted 3D CanvasTexture Runner Code Sign!
    const tagPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.24), mat);
    tagPlate.position.set(-fw + 0.24, 0.02, -fd + 0.14);
    sprueGroup.add(tagPlate);

    const sign = createRunnerSignMesh(r, hex, 0.56, 0.32, [], theme);
    sign.position.set(0, 0.26, -fd + 0.02);
    sign.rotation.x = -Math.PI / 4.2;
    sprueGroup.add(sign);

    const trayDest = trayCenters[idx % Math.max(1, trayCenters.length)].pos;
    const flyingParts = [];
    const shapes = [
      extrudePoly([[-0.11, -0.08], [0.11, -0.08], [0.08, 0.10], [-0.08, 0.10]], 0.07, 0.012),
      latheCurve([[0.03, 0.08], [0.09, -0.06], [0.07, -0.06]], 16),
      extrudePoly([[-0.10, 0.09], [0.10, 0.09], [0.13, -0.06], [0, -0.11], [-0.13, -0.06]], 0.06, 0.012),
      new THREE.SphereGeometry(0.085, 14, 12)
    ];

    for (let p = 0; p < 4; p++) {
      const sx0 = rx + (p % 2 === 0 ? -0.28 : 0.28);
      const sz0 = rz + (p < 2 ? -0.24 : 0.24);
      const pMesh = decorateMesh(new THREE.Mesh(shapes[p], mat), rMeta.mat);
      pMesh.rotation.x = -Math.PI / 2;
      pMesh.position.set(sx0, 0.12, sz0);
      workbenchRoot.add(pMesh);
      flyingParts.push({
        mesh: pMesh,
        start: new THREE.Vector3(sx0, 0.12, sz0),
        dest: new THREE.Vector3(trayDest.x + (p - 1.5) * 0.20, 0.28, trayDest.z + (p % 2 - 0.5) * 0.24),
        delay: p * 0.11
      });
    }

    workbenchRoot.add(sprueGroup);
    sprueEntries.push({ code: r, isRetiring, sprueGroup, basePos: new THREE.Vector3(rx, 0.10, rz), flyingParts });
  });

  return { trayCenters, sprueEntries };
}

const RUNNER_CATALOG_CACHE = new WeakMap();
const GHOST_MAT_CACHE = new Map();
const BAY_NUM_TEX_CACHE = new Map();
const BAY_TAG_MAT_CACHE = new Map();
const SPRUE_PLASTIC_MAT_CACHE = new Map();
let SILHOUETTE_GEOS = null;
const SPRUE_STATIC_MATS_BY_THEME = {};

function getSprueStaticMats(theme = 'light') {
  const resolvedTheme = theme === 'dark' ? 'dark' : 'light';
  if (!SPRUE_STATIC_MATS_BY_THEME[resolvedTheme]) {
    const isDark = resolvedTheme === 'dark';
    SPRUE_STATIC_MATS_BY_THEME[resolvedTheme] = {
      cutRing: markShared(new THREE.MeshStandardMaterial({
        color: 0xe5482b,
        emissive: isDark ? 0xd9381e : 0xc22f18,
        emissiveIntensity: isDark ? 1.35 : 1.15,
        roughness: 0.22,
        transparent: true,
        opacity: 0.96
      })),
      activeBayHighlight: markShared(new THREE.MeshBasicMaterial({
        color: 0xe5482b,
        transparent: true,
        opacity: isDark ? 0.22 : 0.16,
        side: THREE.DoubleSide
      })),
      activeBorder: markShared(new THREE.MeshBasicMaterial({
        color: 0xe5482b
      }))
    };
    SPRUE_STATIC_MATS_BY_THEME[resolvedTheme].cutRing.userData.theme = resolvedTheme;
    SPRUE_STATIC_MATS_BY_THEME[resolvedTheme].activeBayHighlight.userData.theme = resolvedTheme;
    SPRUE_STATIC_MATS_BY_THEME[resolvedTheme].activeBorder.userData.theme = resolvedTheme;
  }
  const mats = SPRUE_STATIC_MATS_BY_THEME[resolvedTheme];
  mats.cutRing.opacity = 0.96;
  mats.activeBayHighlight.opacity = resolvedTheme === 'dark' ? 0.22 : 0.16;
  return mats;
}

function getSpruePlasticMaterial(runnerCode, runnersMeta, opts = null) {
  const meta = resolveRunnerMeta(runnerCode, runnersMeta, opts);
  const hexNorm = String(meta.color || '#dce3ec').toLowerCase();
  const key = `${runnerCode}_${hexNorm}_${meta.mat}`;
  if (SPRUE_PLASTIC_MAT_CACHE.has(key)) return SPRUE_PLASTIC_MAT_CACHE.get(key);
  const baseMat = getRunnerMaterial(runnerCode, runnersMeta, null, null, opts);
  const sprueMat = markShared(baseMat.clone());
  SPRUE_PLASTIC_MAT_CACHE.set(key, sprueMat);
  return sprueMat;
}

function getRunnerPartCatalog(KIT) {
  if (!KIT || !Array.isArray(KIT.sections)) return new Map();
  if (RUNNER_CATALOG_CACHE.has(KIT)) return RUNNER_CATALOG_CACHE.get(KIT);
  const map = new Map();
  for (const sec of KIT.sections) {
    for (const st of sec.steps || []) {
      for (const p of st.parts || []) {
        const r = p[0];
        const num = String(p[1]);
        if (!map.has(r)) map.set(r, new Set());
        map.get(r).add(num);
      }
    }
  }
  const sorted = new Map();
  for (const [r, set] of map.entries()) {
    const arr = [...set].sort((a, b) => {
      const na = parseInt(a, 10), nb = parseInt(b, 10);
      if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
      return a.localeCompare(b);
    });
    sorted.set(r, arr);
  }
  RUNNER_CATALOG_CACHE.set(KIT, sorted);
  return sorted;
}

function getGhostRunnerMaterial(runnerCode, hexColor, theme = 'light') {
  const resolvedTheme = theme === 'dark' ? 'dark' : 'light';
  const hexNorm = String(hexColor || '#cbd5e1').toLowerCase();
  const key = `${resolvedTheme}_${runnerCode}_${hexNorm}`;
  if (GHOST_MAT_CACHE.has(key)) return GHOST_MAT_CACHE.get(key);
  const c = new THREE.Color(hexColor || '#cbd5e1');
  if (resolvedTheme === 'dark') {
    c.lerp(new THREE.Color('#2a3242'), 0.34);
  } else {
    c.lerp(new THREE.Color('#64748b'), 0.22);
  }
  const mat = markShared(new THREE.MeshStandardMaterial({
    color: c,
    roughness: 0.56,
    metalness: 0.14,
    transparent: true,
    opacity: resolvedTheme === 'dark' ? 0.52 : 0.56
  }));
  mat.userData.theme = resolvedTheme;
  GHOST_MAT_CACHE.set(key, mat);
  return mat;
}

function getBayNumTexture(numStr, theme = 'light') {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const resolvedTheme = theme === 'dark' ? 'dark' : 'light';
  const rawNum = String(numStr);
  const key = `${resolvedTheme}_${rawNum}`;
  if (BAY_NUM_TEX_CACHE.has(key)) return BAY_NUM_TEX_CACHE.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx) return null;
  ctx.fillStyle = '#E5482B';
  ctx.fillRect(0, 0, 96, 64);
  ctx.strokeStyle = resolvedTheme === 'dark' ? '#161A22' : '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 92, 60);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rawNum, 48, 34, 84);
  const tex = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  markShared(tex);
  tex.userData.theme = resolvedTheme;
  BAY_NUM_TEX_CACHE.set(key, tex);
  return tex;
}

function getBayTagMaterial(numStr, theme = 'light') {
  const resolvedTheme = theme === 'dark' ? 'dark' : 'light';
  const tex = getBayNumTexture(numStr, resolvedTheme);
  if (!tex) return null;
  const key = `${resolvedTheme}_${String(numStr)}`;
  if (BAY_TAG_MAT_CACHE.has(key)) return BAY_TAG_MAT_CACHE.get(key);
  const mat = markShared(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  mat.userData.theme = resolvedTheme;
  BAY_TAG_MAT_CACHE.set(key, mat);
  return mat;
}

function getMoldedSilhouetteGeos() {
  if (SILHOUETTE_GEOS) return SILHOUETTE_GEOS;
  // 6 lightweight deterministic Gunpla molded part silhouettes (scaled dynamically per runner bay)
  const g0 = markShared(new THREE.BoxGeometry(0.58, 0.42, 0.10));
  const g1 = new THREE.CylinderGeometry(0.24, 0.28, 0.12, 12);
  g1.rotateX(Math.PI / 2);
  markShared(g1);
  const g2 = markShared(new THREE.BoxGeometry(0.64, 0.24, 0.10));
  const g3 = new THREE.OctahedronGeometry(0.26, 0);
  g3.scale(1.1, 0.85, 0.42);
  markShared(g3);
  const g4 = markShared(new THREE.TorusGeometry(0.20, 0.065, 8, 14));
  const g5 = markShared(new THREE.CylinderGeometry(0.11, 0.15, 0.56, 10));
  SILHOUETTE_GEOS = [g0, g1, g2, g3, g4, g5];
  return SILHOUETTE_GEOS;
}

// Static RX-93 subassembly bounding envelopes (post-F6 floor seating) for obstacle-free Hangar Side-Rack framing
export const GUNDAM_SIDE_RACK_OBSTACLES = [
  new THREE.Box3(new THREE.Vector3(-1.70, 0.00, -1.95), new THREE.Vector3(1.70, 10.75, 1.15)),  // Core Head+Torso+Legs+Backpack+Bazooka+Saber
  new THREE.Box3(new THREE.Vector3(-2.95, 4.50, -0.60), new THREE.Vector3(2.95, 8.30, 0.65)),   // Shoulders & Arms
  new THREE.Box3(new THREE.Vector3(-2.25, 4.30, -0.35), new THREE.Vector3(-1.65, 5.50, 2.85)),  // Beam Rifle (-X)
  new THREE.Box3(new THREE.Vector3(1.80, 2.70, -0.70), new THREE.Vector3(3.00, 7.55, 1.62)),    // GK Shield (+X)
  new THREE.Box3(new THREE.Vector3(-3.92, 1.95, -2.35), new THREE.Vector3(3.92, 14.35, -0.78)), // 12 Double Fin Funnels (-Z)
  new THREE.Box3(new THREE.Vector3(2.90, 0.00, -1.80), new THREE.Vector3(4.42, 1.35, -0.78)),   // Charging Base (+X floor)
  new THREE.Box3(new THREE.Vector3(-3.26, -0.10, -2.56), new THREE.Vector3(3.26, 0.65, 2.12)),  // Action Base plate
  new THREE.Box3(new THREE.Vector3(-3.26, 0.60, -1.55), new THREE.Vector3(3.26, 5.65, -0.65))   // Flight support rods
];

function toSprueVec3(val, fallback) {
  if (!val) return fallback.clone();
  if (val.isVector3 || (typeof val.x === 'number' && typeof val.y === 'number' && typeof val.z === 'number')) {
    return new THREE.Vector3(val.x, val.y, val.z);
  }
  if (Array.isArray(val) && val.length >= 3) {
    return new THREE.Vector3(Number(val[0]) || 0, Number(val[1]) || 0, Number(val[2]) || 0);
  }
  return fallback.clone();
}

function getFullCinemaFallbackPreset(secId) {
  if (secId <= 1) return { target: [0, 8.34, 0.08], camPos: [1.85, 8.88, 3.05] };
  if (secId <= 2) return { target: [0, 7.25, 0.08], camPos: [3.25, 8.05, 5.25] };
  if (secId <= 3) return { target: [0, 6.95, 0.12], camPos: [5.45, 7.95, 7.85] };
  if (secId <= 4) return { target: [0, 6.25, 0.08], camPos: [5.95, 7.25, 9.65] };
  if (secId <= 10) return { target: [0, 5.10, -0.15], camPos: [7.65, 6.85, 16.40] };
  return SECTION_WORKBENCH_CENTERS[12];
}

/**
 * Builds AUTHENTIC FULL-SHEET 3D INJECTION-MOLDED RUNNER TREES behind/beside the active assembly:
 * - Zero-leak pooled unit geometries (`SHARED_SPRUE_GEOS`) & theme-keyed cached materials/textures
 * - Automatically disposes any non-shared transient resources on `stepSprueRoot` at entry
 * - Supports `opts = { isFullCinema, activeCamPos, activeTarget, sectionCenters, obstacles, minTorsoRadius, theme, useLegacyRx93Overrides, useRx93Overrides }`
 *   so ALL multi-brand kits & both Light/Dark themes frame cleanly with 0 torso/part collisions.
 */
export function buildStepSprueFrame(stepSprueRoot, stepParts, KIT, alreadyCutKeys = new Set(), opts = {}) {
  if (stepSprueRoot) {
    disposeTransientGroup(stepSprueRoot);
  }

  const frameGroup = new THREE.Group();
  const runnerFrames = [];
  const cutRings = [];

  if (!stepParts || stepParts.length === 0) {
    return { frameGroup, runnerFrames, cutRings };
  }

  const resolvedOpts = (opts && typeof opts === 'object') ? opts : {};
  const theme = resolvedOpts.theme === 'dark' ? 'dark' : 'light';
  const useLegacyRx93 = shouldUseLegacyRx93Overrides(KIT, resolvedOpts);
  const runnerOpts = { ...resolvedOpts, kitData: KIT, useLegacyRx93Overrides: useLegacyRx93 };

  const catalog = getRunnerPartCatalog(KIT);
  const silGeos = getMoldedSilhouetteGeos();
  const sharedGeos = getSharedSprueGeos();
  const staticMats = getSprueStaticMats(theme);

  // Group step parts by runner code preserving manual encounter order
  const grouped = new Map();
  for (const p of stepParts) {
    const r = p.runner || 'A1';
    if (!grouped.has(r)) grouped.set(r, []);
    grouped.get(r).push(p);
  }
  const runnerList = [...grouped.entries()];
  const numRunners = runnerList.length;

  // Compute step assembly centroid & camera-relative basis
  const center = new THREE.Vector3();
  stepParts.forEach((p) => center.add(p.homePos));
  center.divideScalar(stepParts.length);

  const secId = stepParts[0].secId || 1;
  const centersMap = resolvedOpts.sectionCenters || (KIT && KIT.workbenchCenters) || SECTION_WORKBENCH_CENTERS;
  const fallbackCenterEntry = centersMap.full || centersMap[12] || Object.values(centersMap).at(-1) || SECTION_WORKBENCH_CENTERS[12];
  const preset = centersMap[secId] || centersMap[String(secId)] || fallbackCenterEntry;
  const worldUp = new THREE.Vector3(0, 1, 0);
  const useSideRack = Boolean(resolvedOpts.isFullCinema || resolvedOpts.activeCamPos);

  let refCam;
  let refTarget;
  if (useSideRack) {
    const useRx93CinemaFallback = useLegacyRx93 && !resolvedOpts.sectionCenters && resolvedOpts.isFullCinema;
    const fb = useRx93CinemaFallback ? getFullCinemaFallbackPreset(secId) : preset;
    refCam = toSprueVec3(resolvedOpts.activeCamPos, new THREE.Vector3(...fb.camPos));
    refTarget = toSprueVec3(resolvedOpts.activeTarget, new THREE.Vector3(...fb.target));
  } else {
    const isRx93Step11 = useLegacyRx93 && !resolvedOpts.sectionCenters && secId === 1 && stepParts[0].step === '1-1';
    refCam = isRx93Step11
      ? new THREE.Vector3(1.25, 8.74, 2.05)
      : new THREE.Vector3(...preset.camPos);
    refTarget = isRx93Step11
      ? new THREE.Vector3(0, 8.32, 0.08)
      : new THREE.Vector3(...preset.target);
  }

  const viewDir = refCam.clone().sub(refTarget);
  if (viewDir.lengthSq() < 1e-6) viewDir.set(0, 0.2, 1);
  const camDist = Math.max(1.8, viewDir.length());
  viewDir.normalize();
  const rightVec = new THREE.Vector3().crossVectors(worldUp, viewDir);
  if (rightVec.lengthSq() < 1e-5) rightVec.set(1, 0, 0);
  else rightVec.normalize();

  // Scale full runner sheets neatly so 1..5 real full-size runner trees frame cleanly without overlapping
  const isMacroHead = secId === 1;
  const baseScale = useSideRack
    ? THREE.MathUtils.clamp(camDist * (numRunners >= 4 ? 0.040 : (numRunners >= 3 ? 0.044 : 0.048)), 0.20, 0.74)
    : (isMacroHead
      ? (numRunners >= 4 ? 0.25 : 0.30)
      : THREE.MathUtils.clamp(camDist * (numRunners >= 4 ? 0.095 : 0.115), 0.36, 1.05));

  // Pre-calculate grid & physical extents of every full runner sheet so spacing is mathematically collision-free!
  const specs = runnerList.map(([runnerCode, rParts]) => {
    const activeNums = rParts.map((p, i) => {
      const m = p.label ? p.label.match(/\(([^)]+)\)/) : null;
      return m ? m[1] : String(i + 1);
    });
    const allCatalog = catalog.get(runnerCode) || activeNums;
    // Build authentic full-sheet bay list (minimum 9 bays = 3×3, up to 20 bays = 5×4!)
    const maxBays = 20;
    let displayNums = [...allCatalog];
    if (displayNums.length > maxBays) {
      const keep = new Set(activeNums);
      const stride = displayNums.length / maxBays;
      for (let k = 0; k < maxBays && keep.size < maxBays; k++) {
        keep.add(displayNums[Math.min(displayNums.length - 1, Math.floor(k * stride))]);
      }
      displayNums = displayNums.filter((n) => keep.has(n)).slice(0, maxBays);
    }
    const minBays = Math.min(maxBays, Math.max(9, rParts.length));
    while (displayNums.length < minBays) {
      displayNums.push(`_${displayNums.length + 1}`);
    }

    const cols = displayNums.length >= 16 ? 5 : (displayNums.length >= 12 ? 4 : 3);
    const rows = Math.ceil(displayNums.length / cols);
    const cellW = baseScale * 0.42;
    const cellH = baseScale * 0.36;
    const halfW = cols * cellW * 0.5 + baseScale * 0.14;
    const halfH = rows * cellH * 0.5 + baseScale * 0.14;
    const signW = Math.min(halfW * 1.45, Math.max(baseScale * 0.92, halfW * 0.95));
    const signH = signW * 0.52;
    const tagX = -halfW + signW * 0.5 + baseScale * 0.04;
    const tagY = halfH + signH * 0.52;
    const extHalfW = Math.max(halfW + baseScale * 0.06, Math.abs(tagX) + signW * 0.5 + baseScale * 0.04);
    const topExt = halfH + signH * 1.05 + baseScale * 0.05;
    const botExt = halfH + baseScale * 0.07;
    return {
      runnerCode,
      rParts,
      activeNums,
      displayNums,
      cols,
      rows,
      cellW,
      cellH,
      halfW,
      halfH,
      signW,
      signH,
      tagX,
      tagY,
      extHalfW,
      topExt,
      botExt
    };
  });

  let rackOrigin;
  let rackCols = numRunners;
  let colCenters = [];
  let rowCenters = [];
  let cursorX = 0;
  const gap = baseScale * 0.26;
  const arcDepth = baseScale * 0.55;

  if (useSideRack) {
    rackCols = numRunners <= 2 ? 1 : 2;
    const rackRows = Math.ceil(numRunners / rackCols);
    const colGap = baseScale * 0.24;
    const rowGap = baseScale * 0.22;

    const colHalfW = new Array(rackCols).fill(0);
    const rowTops = new Array(rackRows).fill(0);
    const rowBots = new Array(rackRows).fill(0);
    specs.forEach((s, idx) => {
      const c = idx % rackCols;
      const r = Math.floor(idx / rackCols);
      colHalfW[c] = Math.max(colHalfW[c], s.extHalfW);
      rowTops[r] = Math.max(rowTops[r], s.topExt);
      rowBots[r] = Math.max(rowBots[r], s.botExt);
    });
    const colWidths = colHalfW.map((hw) => hw * 2);
    const rowHeights = rowTops.map((t, r) => t + rowBots[r]);
    const totalRackW = colWidths.reduce((a, b) => a + b, 0) + Math.max(0, rackCols - 1) * colGap;
    const totalRackH = rowHeights.reduce((a, b) => a + b, 0) + Math.max(0, rackRows - 1) * rowGap;

    colCenters = new Array(rackCols).fill(0);
    let cx = -totalRackW * 0.5;
    for (let c = 0; c < rackCols; c++) {
      colCenters[c] = cx + colHalfW[c];
      cx += colWidths[c] + colGap;
    }

    rowCenters = new Array(rackRows).fill(0);
    let cy = totalRackH * 0.5;
    for (let r = 0; r < rackRows; r++) {
      rowCenters[r] = cy - rowTops[r];
      cy -= rowHeights[r] + rowGap;
    }

    const backShift = Math.max(0.0, 7.2 - camDist);
    const viewHoriz = new THREE.Vector3(viewDir.x, 0, viewDir.z);
    if (viewHoriz.lengthSq() < 1e-5) viewHoriz.set(0, 0, 1);
    else viewHoriz.normalize();

    const rayCenterAtDepth = refCam.clone().addScaledVector(viewDir, -(camDist + backShift));
    const maxVertOffset = Math.max(0.35, (camDist + backShift) * 0.22 - totalRackH * 0.5);
    const blendedY = THREE.MathUtils.lerp(refTarget.y, center.y, 0.45);
    const minCenterY = 0.26 + totalRackH * 0.5;
    const desiredY = Math.max(
      minCenterY,
      THREE.MathUtils.clamp(blendedY, rayCenterAtDepth.y - maxVertOffset, rayCenterAtDepth.y + maxVertOffset)
    );

    const baseAnchor = new THREE.Vector3(
      rayCenterAtDepth.x * 0.35,
      desiredY,
      rayCenterAtDepth.z * 0.35
    ).addScaledVector(viewHoriz, -backShift * 0.65);
    baseAnchor.y = desiredY;

    const obstacles = Array.isArray(resolvedOpts.obstacles)
      ? resolvedOpts.obstacles
      : (useLegacyRx93 ? GUNDAM_SIDE_RACK_OBSTACLES : []);
    const minTorsoRadius = Number.isFinite(resolvedOpts.minTorsoRadius)
      ? resolvedOpts.minTorsoRadius
      : (useLegacyRx93 ? 2.45 : 1.85);

    // Deterministic collision-free lateral search outside torso cylinder & all active kit subassembly envelopes
    const sidePref = rightVec.z >= 0 ? 1 : -1;
    const sides = [sidePref, -sidePref];
    const startDist = (minTorsoRadius + 0.05) + totalRackW * 0.5;
    const maxSearchDist = Math.max(9.2, startDist + 6.8);
    const rotMat = new THREE.Matrix4();
    const cornerVec = new THREE.Vector3();
    const specBox = new THREE.Box3();
    const rWorldPos = new THREE.Vector3();

    const isRackOriginClear = (candidateOrigin) => {
      for (let idx = 0; idx < specs.length; idx++) {
        const s = specs[idx];
        const c = idx % rackCols;
        const r = Math.floor(idx / rackCols);
        rWorldPos.copy(candidateOrigin)
          .addScaledVector(rightVec, colCenters[c])
          .addScaledVector(worldUp, rowCenters[r]);
        rotMat.lookAt(refCam, rWorldPos, worldUp);

        specBox.makeEmpty();
        const xBounds = [-s.extHalfW, s.extHalfW];
        const yBounds = [-s.botExt, s.topExt];
        const zBounds = [-baseScale * 0.12, baseScale * 0.18];
        for (let xi = 0; xi < 2; xi++) {
          for (let yi = 0; yi < 2; yi++) {
            for (let zi = 0; zi < 2; zi++) {
              cornerVec.set(xBounds[xi], yBounds[yi], zBounds[zi]).applyMatrix4(rotMat).add(rWorldPos);
              specBox.expandByPoint(cornerVec);
            }
          }
        }

        if (specBox.min.y < 0.20) return false;
        const clampedX = THREE.MathUtils.clamp(0, specBox.min.x, specBox.max.x);
        const clampedZ = THREE.MathUtils.clamp(0, specBox.min.z, specBox.max.z);
        if (Math.hypot(clampedX, clampedZ) < minTorsoRadius) return false;

        for (let obIdx = 0; obIdx < obstacles.length; obIdx++) {
          if (specBox.intersectsBox(obstacles[obIdx])) return false;
        }
      }
      return true;
    };

    let chosenOrigin = null;
    for (const yLift of [0, 1.15, 2.30]) {
      for (let dist = startDist; dist <= maxSearchDist; dist += 0.22) {
        for (const sideSign of sides) {
          const cand = baseAnchor.clone().addScaledVector(rightVec, sideSign * dist);
          cand.y = Math.max(minCenterY, baseAnchor.y + yLift);
          if (isRackOriginClear(cand)) {
            chosenOrigin = cand;
            break;
          }
        }
        if (chosenOrigin) break;
      }
      if (chosenOrigin) break;
    }

    rackOrigin = chosenOrigin || baseAnchor.clone().addScaledVector(rightVec, sidePref * (4.35 + totalRackW * 0.5));
    rackOrigin.y = Math.max(minCenterY, rackOrigin.y);
    frameGroup.position.copy(rackOrigin);
  } else {
    const backDist = isMacroHead ? 0.92 : Math.min(3.35, camDist * 0.30);
    const liftY = isMacroHead ? 0.34 : Math.min(1.65, camDist * 0.14);
    rackOrigin = center.clone()
      .addScaledVector(viewDir, -backDist)
      .addScaledVector(worldUp, liftY);
    const totalWidth = specs.reduce((acc, s) => acc + s.halfW * 2, 0) + Math.max(0, numRunners - 1) * gap;
    cursorX = -totalWidth * 0.5;
  }

  if (stepSprueRoot) {
    stepSprueRoot.add(frameGroup);
  }

  const radOuter = baseScale * 0.044;
  const radInner = baseScale * 0.024;
  const borderThick = baseScale * 0.026;

  specs.forEach((spec, rIdx) => {
    const {
      runnerCode, rParts, activeNums, displayNums, cols, rows,
      cellW, cellH, halfW, halfH, signW, signH, tagX, tagY
    } = spec;

    const rGroup = new THREE.Group();
    if (useSideRack) {
      const localOffset = new THREE.Vector3()
        .addScaledVector(rightVec, colCenters[rIdx % rackCols])
        .addScaledVector(worldUp, rowCenters[Math.floor(rIdx / rackCols)]);
      rGroup.position.copy(localOffset);
    } else {
      const lateral = cursorX + halfW;
      cursorX += halfW * 2 + gap;
      const tNorm = numRunners === 1 ? 0 : (rIdx / (numRunners - 1)) * 2 - 1;
      const curveForward = (1 - tNorm * tNorm) * (-arcDepth);
      const rPos = rackOrigin.clone()
        .addScaledVector(rightVec, lateral)
        .addScaledVector(viewDir, curveForward);
      rGroup.position.copy(rPos);
    }

    const runnerMeta = resolveRunnerMeta(runnerCode, KIT && KIT.runners, runnerOpts);
    const hex = runnerMeta.color || '#cbd5e1';
    const sprueMat = getSpruePlasticMaterial(runnerCode, KIT && KIT.runners, runnerOpts);
    const ghostMat = getGhostRunnerMaterial(runnerCode, hex, theme);
    const runnerHash = runnerCode.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7);

    // 1. Thick Outer Molded Plastic Perimeter Frame + Corner Elbows (using pooled unit geometries!)
    for (const bx of [-halfW, halfW]) {
      const m = new THREE.Mesh(sharedGeos.cylY10, sprueMat);
      m.scale.set(radOuter, halfH * 2, radOuter);
      m.position.x = bx;
      m.userData.skipColorMode = true;
      rGroup.add(m);
    }
    for (const by of [-halfH, halfH]) {
      const m = new THREE.Mesh(sharedGeos.cylX10, sprueMat);
      m.scale.set(halfW * 2, radOuter, radOuter);
      m.position.y = by;
      m.userData.skipColorMode = true;
      rGroup.add(m);
    }
    for (const bx of [-halfW, halfW]) {
      for (const by of [-halfH, halfH]) {
        const c = new THREE.Mesh(sharedGeos.cornerSphere, sprueMat);
        c.scale.setScalar(radOuter * 1.15);
        c.position.set(bx, by, 0);
        c.userData.skipColorMode = true;
        rGroup.add(c);
      }
    }

    // 2. Internal Cross-Lattice Sub-Runners (Real Full Injection Grid!)
    for (let cc = 1; cc < cols; cc++) {
      const bx = -halfW + baseScale * 0.14 + cc * cellW;
      const m = new THREE.Mesh(sharedGeos.cylY8, sprueMat);
      m.scale.set(radInner, halfH * 2, radInner);
      m.position.x = bx;
      m.userData.skipColorMode = true;
      rGroup.add(m);
    }
    for (let rr = 1; rr < rows; rr++) {
      const by = halfH - baseScale * 0.14 - rr * cellH;
      const m = new THREE.Mesh(sharedGeos.cylX8, sprueMat);
      m.scale.set(halfW * 2, radInner, radInner);
      m.position.y = by;
      m.userData.skipColorMode = true;
      rGroup.add(m);
    }

    // 3. Bandai-Style Embossed Top-Left Molded Runner Code Header Tag
    const backingPlate = new THREE.Mesh(sharedGeos.box, sprueMat);
    backingPlate.scale.set(signW + baseScale * 0.06, signH + baseScale * 0.06, baseScale * 0.05);
    backingPlate.position.set(tagX, tagY, -baseScale * 0.03);
    backingPlate.userData.skipColorMode = true;
    rGroup.add(backingPlate);

    const signMesh = createRunnerSignMesh(runnerCode, hex, signW, signH, activeNums, theme);
    signMesh.position.set(tagX, tagY, baseScale * 0.01);
    rGroup.add(signMesh);

    frameGroup.add(rGroup);
    frameGroup.updateMatrixWorld(true);
    rGroup.lookAt(refCam);
    rGroup.updateMatrixWorld(true);

    const tagPos = new THREE.Vector3(tagX, tagY, 0).applyMatrix4(rGroup.matrixWorld);

    // Map active step parts to their exact bay index on the full runner sheet!
    const activeByBay = new Map();
    const usedBayIndices = new Set();
    rParts.forEach((p, i) => {
      const targetNum = activeNums[i];
      let bayIdx = displayNums.findIndex((dn, idx) => dn === targetNum && !usedBayIndices.has(idx));
      if (bayIdx < 0) bayIdx = displayNums.findIndex((_, idx) => !usedBayIndices.has(idx));
      if (bayIdx < 0) bayIdx = i % displayNums.length;
      usedBayIndices.add(bayIdx);
      activeByBay.set(bayIdx, { part: p, num: targetNum });
    });

    // 4. Populate EVERY Bay on the Full Runner Sheet!
    displayNums.forEach((numStr, bayIdx) => {
      const col = bayIdx % cols;
      const row = Math.floor(bayIdx / cols);
      const lx = -((cols - 1) * 0.5) * cellW + col * cellW;
      const ly = ((rows - 1) * 0.5) * cellH - row * cellH;
      const activeEntry = activeByBay.get(bayIdx);

      if (activeEntry) {
        // === ACTIVE BAY: Highlighted Signal Vermilion frame + Dual Nipper-Cut Rings + Number Badge ===
        const glow = new THREE.Mesh(sharedGeos.plane, staticMats.activeBayHighlight);
        glow.scale.set(cellW * 0.88, cellH * 0.86, 1);
        glow.position.set(lx, ly, -baseScale * 0.01);
        glow.userData.skipColorMode = true;
        rGroup.add(glow);

        for (const oy of [-cellH * 0.44, cellH * 0.44]) {
          const b = new THREE.Mesh(sharedGeos.box, staticMats.activeBorder);
          b.scale.set(cellW * 0.92, borderThick, borderThick);
          b.position.set(lx, ly + oy, baseScale * 0.015);
          b.userData.skipColorMode = true;
          rGroup.add(b);
        }
        for (const ox of [-cellW * 0.45, cellW * 0.45]) {
          const b = new THREE.Mesh(sharedGeos.box, staticMats.activeBorder);
          b.scale.set(borderThick, cellH * 0.90, borderThick);
          b.position.set(lx + ox, ly, baseScale * 0.015);
          b.userData.skipColorMode = true;
          rGroup.add(b);
        }

        // Top & Bottom Molded Gates + Glowing Nipper-Cut Rings (wrapped in ringHolder to protect scale!)
        for (const gy of [1, -1]) {
          const nub = new THREE.Mesh(sharedGeos.gateNub, sprueMat);
          nub.scale.setScalar(baseScale);
          nub.position.set(lx, ly + gy * cellH * 0.36, 0.0);
          nub.userData.skipColorMode = true;
          rGroup.add(nub);

          const ringHolder = new THREE.Group();
          ringHolder.position.set(lx, ly + gy * cellH * 0.28, baseScale * 0.025);
          ringHolder.scale.setScalar(baseScale);

          const cutRing = new THREE.Mesh(sharedGeos.cutRing, staticMats.cutRing);
          cutRing.userData.skipColorMode = true;
          ringHolder.add(cutRing);
          rGroup.add(ringHolder);
          cutRings.push({ mesh: cutRing, part: activeEntry.part });
        }

        // Crisp embossed part-number tag inside active bay corner
        const tagMat = getBayTagMaterial(activeEntry.num, theme);
        if (tagMat) {
          const tagMesh = new THREE.Mesh(sharedGeos.plane, tagMat);
          tagMesh.scale.set(cellW * 0.40, cellH * 0.30, 1);
          tagMesh.position.set(lx - cellW * 0.24, ly + cellH * 0.26, baseScale * 0.04);
          tagMesh.userData.skipColorMode = true;
          rGroup.add(tagMesh);
        }

        // Exact world slot on this full runner sheet where the REAL 3D sculpted part nips off!
        activeEntry.part.sprueSlotPos = new THREE.Vector3(lx, ly, baseScale * 0.16).applyMatrix4(rGroup.matrixWorld);
      } else {
        const isAlreadyCut = !numStr.startsWith('_') && alreadyCutKeys.has(`${runnerCode}:${numStr}`);
        // Clipped gate stubs always remain on the rail
        const topStub = new THREE.Mesh(sharedGeos.gateNub, sprueMat);
        topStub.scale.set(baseScale * 0.75, baseScale * (isAlreadyCut ? 0.45 : 0.85), baseScale * 0.75);
        topStub.position.set(lx, ly + cellH * 0.40, 0);
        topStub.userData.skipColorMode = true;
        rGroup.add(topStub);

        if (!isAlreadyCut) {
          // === REMAINING FUTURE PART: Molded Plastic Silhouette Attached to Full Runner Tree ===
          const botStub = new THREE.Mesh(sharedGeos.gateNub, sprueMat);
          botStub.scale.set(baseScale * 0.75, baseScale * 0.85, baseScale * 0.75);
          botStub.position.set(lx, ly - cellH * 0.40, 0);
          botStub.userData.skipColorMode = true;
          rGroup.add(botStub);

          const numVal = parseInt(numStr.replace(/\D/g, ''), 10) || (bayIdx + 1);
          const geo = silGeos[(runnerHash + numVal) % silGeos.length];
          const sil = new THREE.Mesh(geo, ghostMat);
          const sc = cellW * 0.92;
          sil.scale.set(sc * (0.82 + ((numVal * 7) % 5) * 0.06), sc * (0.78 + ((numVal * 11) % 5) * 0.06), sc * 0.85);
          sil.rotation.z = (((numVal * 13) % 5) - 2) * 0.18;
          sil.position.set(lx, ly, 0);
          sil.userData.skipColorMode = true;
          rGroup.add(sil);
        }
      }
    });

    rGroup.updateMatrixWorld(true);
    runnerFrames.push({ runner: runnerCode, group: rGroup, tagPos });
  });

  return { frameGroup, runnerFrames, cutRings };
}
