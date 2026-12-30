import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { setEdgeLineTheme } from '../sculptParts.js';

function isThreeNamespace(v) {
  return Boolean(
    v &&
    typeof v === 'object' &&
    typeof v.CircleGeometry === 'function' &&
    typeof v.Mesh === 'function'
  );
}

function normalizeTheme(theme) {
  return theme === 'dark' ? 'dark' : 'light';
}

function normalizeColorMode(colorMode) {
  return colorMode === 'gray_cad' ? 'gray_cad' : 'verified';
}

// ============================================================================
// ROUND 6 DUAL-THEME 3D STUDIO PRESETS (TITANIUM MATTE LIGHT <-> GRAPHITE DARK)
// ============================================================================
export const STUDIO_THEME_PRESETS = Object.freeze({
  light: Object.freeze({
    exposure: 0.94,
    grid: Object.freeze({ centerLine: 0x9aa3b2, gridLines: 0xc8ced8, opacity: 0.34 }),
    guide: Object.freeze({
      lineColor: 0x64748b,
      lineOpacity: 0.78,
      coneColor: 0xe5482b,
      coneOpacity: 0.94
    }),
    floorFallback: Object.freeze({ color: 0xcbd2dc, opacity: 0.24, texturedOpacity: 0.92 }),
    verified: Object.freeze({
      envIntensity: 0.58,
      hemiColorHex: 0xffffff,
      hemiGroundHex: 0xcbd2dc,
      hemiIntensityIBL: 0.78,
      hemiIntensityNoIBL: 0.90,
      keyColorHex: 0xfffcf7,
      keyIntensity: 2.08,
      rimColorHex: 0x9bb8e8,
      rimIntensity: 1.15,
      warmRimColorHex: 0xffd6b5,
      warmRimIntensity: 0.32
    }),
    // Optically compensated neutral 5500K booth rig canceling cool blue-slate primer albedos (#d6dce5/#94a0b2/#4c5564)
    gray_cad: Object.freeze({
      envIntensity: 0.26,
      hemiColorLinear: Object.freeze([1.0, 0.895, 0.778]),
      hemiGroundLinear: Object.freeze([0.44, 0.394, 0.345]),
      hemiIntensityIBL: 0.86,
      hemiIntensityNoIBL: 0.92,
      dirColorLinear: Object.freeze([1.0, 0.885, 0.758]),
      keyIntensity: 1.92,
      rimIntensity: 1.14,
      warmRimIntensity: 0.32
    })
  }),
  dark: Object.freeze({
    exposure: 0.98,
    grid: Object.freeze({ centerLine: 0x3b4458, gridLines: 0x202633, opacity: 0.22 }),
    guide: Object.freeze({
      lineColor: 0x94a3b8,
      lineOpacity: 0.72,
      coneColor: 0xe5482b,
      coneOpacity: 0.92
    }),
    floorFallback: Object.freeze({ color: 0x0b0f18, opacity: 0.72, texturedOpacity: 0.94 }),
    verified: Object.freeze({
      envIntensity: 0.55,
      hemiColorHex: 0xeaf0fa,
      hemiGroundHex: 0x1e2638,
      hemiIntensityIBL: 0.82,
      hemiIntensityNoIBL: 0.96,
      keyColorHex: 0xfffaf0,
      keyIntensity: 2.02,
      rimColorHex: 0xc7dcff,
      rimIntensity: 1.30,
      warmRimColorHex: 0xf6a964,
      warmRimIntensity: 0.48
    }),
    gray_cad: Object.freeze({
      envIntensity: 0.28,
      hemiColorLinear: Object.freeze([1.0, 0.895, 0.778]),
      hemiGroundLinear: Object.freeze([0.24, 0.215, 0.19]),
      hemiIntensityIBL: 0.90,
      hemiIntensityNoIBL: 0.96,
      dirColorLinear: Object.freeze([1.0, 0.885, 0.758]),
      keyIntensity: 1.96,
      rimIntensity: 1.18,
      warmRimIntensity: 0.34
    })
  })
});

/**
 * Procedural Studio Image-Based Lighting (IBL) for three@0.173.0.
 * Single-allocation PMREMGenerator + RoomEnvironment (zero network bytes).
 * Caller assigns `scene.environment = envRT.texture` and disposes `envRT` on retry/teardown.
 */
export function createStudioEnvironment(renderer) {
  if (!renderer) return null;
  let pmrem = null;
  let roomEnv = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    if (envRT && envRT.texture) {
      envRT.texture.userData = { ...(envRT.texture.userData || {}), isShared: true };
    }
    return envRT;
  } catch {
    return null;
  } finally {
    try { roomEnv?.dispose(); } catch { /* ignore */ }
    try { pmrem?.dispose(); } catch { /* ignore */ }
  }
}

export const initStudioEnvironmentIBL = createStudioEnvironment;

/**
 * Calibrates scene-wide IBL intensity in three@0.173.0:
 * - Preserves 2-arg backward compatibility (`theme = 'dark'`: 0.55 verified / 0.28 gray_cad).
 * - Light theme (`theme = 'light'`): 0.58 verified / 0.26 gray_cad.
 * Returns the applied numeric intensity.
 */
export function applyStudioEnvironmentIntensity(scene, mode = 'verified', theme = 'dark') {
  const resolvedTheme = normalizeTheme(theme);
  const resolvedMode = normalizeColorMode(mode);
  const intensity = STUDIO_THEME_PRESETS[resolvedTheme][resolvedMode].envIntensity;
  if (scene) {
    scene.environmentIntensity = intensity;
  }
  return intensity;
}

// ============================================================================
// DUAL-CACHED CONTACT-AO TURNTABLE FLOOR DISC (ZERO GPU LEAKS / ZERO RECOMPILE)
// ============================================================================
const CONTACT_AO_TEX_CACHE = new WeakMap();
const CONTACT_AO_GEO_CACHE = new WeakMap();

function getCachedCircleGeo(T, radius, segments) {
  let geoMap = CONTACT_AO_GEO_CACHE.get(T.CircleGeometry);
  if (!geoMap) {
    geoMap = new Map();
    CONTACT_AO_GEO_CACHE.set(T.CircleGeometry, geoMap);
  }
  const key = `${radius}_${segments}`;
  if (geoMap.has(key)) return geoMap.get(key);
  const geo = new T.CircleGeometry(radius, segments);
  geo.userData = { isShared: true };
  geoMap.set(key, geo);
  return geo;
}

function buildContactAOTexture(T, theme) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const canvas = document.createElement('canvas');
  if (!canvas) return null;
  const size = 512;
  canvas.width = size;
  canvas.height = size;
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx) return null;

  const isDark = theme === 'dark';
  const cx = size * 0.5;
  const cy = size * 0.5;
  const rMax = size * 0.49;

  ctx.clearRect(0, 0, size, size);

  // 1. Soft studio contact ambient-occlusion pool fading smoothly to transparent edges
  const aoGrad = ctx.createRadialGradient(cx, cy, rMax * 0.04, cx, cy, rMax);
  if (isDark) {
    aoGrad.addColorStop(0.0, 'rgba(3, 5, 9, 0.80)');
    aoGrad.addColorStop(0.24, 'rgba(6, 9, 15, 0.64)');
    aoGrad.addColorStop(0.52, 'rgba(12, 16, 26, 0.38)');
    aoGrad.addColorStop(0.80, 'rgba(14, 19, 30, 0.12)');
    aoGrad.addColorStop(1.0, 'rgba(14, 19, 30, 0.0)');
  } else {
    aoGrad.addColorStop(0.0, 'rgba(20, 23, 28, 0.24)');
    aoGrad.addColorStop(0.24, 'rgba(20, 23, 28, 0.16)');
    aoGrad.addColorStop(0.52, 'rgba(20, 23, 28, 0.08)');
    aoGrad.addColorStop(0.80, 'rgba(20, 23, 28, 0.025)');
    aoGrad.addColorStop(1.0, 'rgba(20, 23, 28, 0.0)');
  }
  ctx.fillStyle = aoGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, rMax, 0, Math.PI * 2);
  ctx.fill();

  // 2. Concentric precision caliper turntable rings
  const drawRing = (normR, strokeStyle, lineWidth) => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(cx, cy, rMax * normR, 0, Math.PI * 2);
    ctx.stroke();
  };
  if (isDark) {
    drawRing(0.32, 'rgba(148, 163, 184, 0.11)', 1.0);
    drawRing(0.58, 'rgba(148, 163, 184, 0.15)', 1.2);
    drawRing(0.82, 'rgba(148, 163, 184, 0.10)', 1.0);
  } else {
    drawRing(0.32, 'rgba(20, 23, 28, 0.12)', 1.0);
    drawRing(0.58, 'rgba(20, 23, 28, 0.17)', 1.25);
    drawRing(0.82, 'rgba(20, 23, 28, 0.13)', 1.0);
  }

  // 3. Radial degree graduation ticks on outer calibration ring (+Z front tick = Signal Vermilion #E5482B)
  const tickOuter = rMax * 0.82;
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const isCardinal = deg % 90 === 0;
    const isFront = deg === 90; // +Z front orientation after -PI/2 X rotation
    const tickLen = isFront ? 13 : (isCardinal ? 11 : 5);
    if (isFront) {
      ctx.strokeStyle = isDark ? 'rgba(229, 72, 43, 0.68)' : 'rgba(229, 72, 43, 0.78)';
      ctx.lineWidth = 2.0;
    } else if (isCardinal) {
      ctx.strokeStyle = isDark ? 'rgba(186, 200, 224, 0.24)' : 'rgba(20, 23, 28, 0.30)';
      ctx.lineWidth = 1.5;
    } else {
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.11)' : 'rgba(20, 23, 28, 0.14)';
      ctx.lineWidth = 1.0;
    }
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * (tickOuter - tickLen), cy + Math.sin(rad) * (tickOuter - tickLen));
    ctx.lineTo(cx + Math.cos(rad) * tickOuter, cy + Math.sin(rad) * tickOuter);
    ctx.stroke();
  }

  // 4. Precision center crosshair tucked inside AO core
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(20, 23, 28, 0.12)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(cx - rMax * 0.14, cy);
  ctx.lineTo(cx + rMax * 0.14, cy);
  ctx.moveTo(cx, cy - rMax * 0.14);
  ctx.lineTo(cx, cy + rMax * 0.14);
  ctx.stroke();

  const tex = new T.CanvasTexture(canvas);
  if ('colorSpace' in tex && T.SRGBColorSpace) {
    tex.colorSpace = T.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData = { isShared: true, theme };
  return tex;
}

function getContactAOTexture(T, theme) {
  const resolved = normalizeTheme(theme);
  let pair = CONTACT_AO_TEX_CACHE.get(T.CanvasTexture);
  if (!pair) {
    pair = { light: null, dark: null };
    CONTACT_AO_TEX_CACHE.set(T.CanvasTexture, pair);
  }
  if (pair[resolved]) return pair[resolved];
  // Never cache `null` when headless document is absent so later DOM-mock tests still create real textures!
  const tex = buildContactAOTexture(T, resolved);
  if (tex) pair[resolved] = tex;
  return tex;
}

/**
 * Builds a grounded dual-theme Contact-AO turntable floor disc with precision caliper markings
 * and Signal Vermilion (#E5482B) front +Z orientation tick.
 *
 * Polymorphic signatures supported:
 * - `createContactAOFloorDisc(THREE, opts)` / `createContactAOFloorDisc(THREE)`
 * - `createContactAOFloorDisc(opts)`
 * - `createContactAOFloorDisc(radius = 6.8, segments = 64, themeOrOpts)`
 * - `createContactAOFloorDisc()`
 */
export function createContactAOFloorDisc(arg1, arg2, arg3) {
  let T = THREE;
  let radius = 6.8;
  let segments = 64;
  let initialTheme = 'light';

  if (isThreeNamespace(arg1)) {
    T = arg1;
    const opts = (arg2 && typeof arg2 === 'object') ? arg2 : {};
    if (Number.isFinite(opts.radius)) radius = opts.radius;
    if (Number.isFinite(opts.segments)) segments = opts.segments;
    if (typeof opts.theme === 'string') initialTheme = opts.theme;
  } else if (arg1 && typeof arg1 === 'object') {
    if (Number.isFinite(arg1.radius)) radius = arg1.radius;
    if (Number.isFinite(arg1.segments)) segments = arg1.segments;
    if (typeof arg1.theme === 'string') initialTheme = arg1.theme;
  } else {
    if (Number.isFinite(arg1)) radius = arg1;
    if (Number.isFinite(arg2)) segments = arg2;
    if (typeof arg3 === 'string') initialTheme = arg3;
    else if (arg3 && typeof arg3 === 'object' && typeof arg3.theme === 'string') initialTheme = arg3.theme;
  }

  const geo = getCachedCircleGeo(T, radius, segments);
  const resolvedInitial = normalizeTheme(initialTheme);
  const initTex = getContactAOTexture(T, resolvedInitial);
  const initFallback = STUDIO_THEME_PRESETS[resolvedInitial].floorFallback;

  const mat = initTex
    ? new T.MeshBasicMaterial({
        map: initTex,
        color: 0xffffff,
        transparent: true,
        opacity: initFallback.texturedOpacity,
        depthWrite: false,
        toneMapped: false
      })
    : new T.MeshBasicMaterial({
        color: initFallback.color,
        transparent: true,
        opacity: initFallback.opacity,
        depthWrite: false,
        toneMapped: false
      });
  mat.userData = { isShared: true };

  const mesh = new T.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.002;
  mesh.renderOrder = -1;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();

  const setTheme = (nextTheme = 'light') => {
    const resolved = normalizeTheme(nextTheme);
    const cfg = STUDIO_THEME_PRESETS[resolved].floorFallback;
    const tex = getContactAOTexture(T, resolved);

    if (tex) {
      // Swapping CanvasTexture -> CanvasTexture requires ZERO shader recompilation!
      const mapSlotChanged = !mat.map;
      mat.map = tex;
      mat.color.setHex(0xffffff);
      mat.opacity = cfg.texturedOpacity;
      if (mapSlotChanged) mat.needsUpdate = true;
    } else {
      const mapSlotChanged = Boolean(mat.map);
      mat.map = null;
      mat.color.setHex(cfg.color);
      mat.opacity = cfg.opacity;
      if (mapSlotChanged) mat.needsUpdate = true;
    }
    mesh.userData.theme = resolved;
    return resolved;
  };

  mesh.setTheme = setTheme;
  mesh.userData = {
    isStudioFloor: true,
    isShared: true,
    theme: resolvedInitial,
    setTheme
  };
  return mesh;
}

// ============================================================================
// THEME-AWARE HANGAR GRID (SINGLE GridHelper, IN-PLACE COLOR BUFFER REWRITE)
// ============================================================================
/**
 * Builds a single zero-leak `THREE.GridHelper` whose vertex color buffer updates in-place
 * via `.setTheme('light' | 'dark')` with 0 geometry/material reallocations and 0 shader recompiles.
 */
export function createThemeAwareHangarGrid(threeOrOpts, maybeOpts) {
  let T = THREE;
  let opts = {};
  if (isThreeNamespace(threeOrOpts)) {
    T = threeOrOpts;
    opts = (maybeOpts && typeof maybeOpts === 'object') ? maybeOpts : {};
  } else if (threeOrOpts && typeof threeOrOpts === 'object') {
    opts = threeOrOpts;
  }

  const size = Number.isFinite(opts.size) ? opts.size : 18;
  const divisions = Number.isFinite(opts.divisions) ? opts.divisions : 36;
  const y = Number.isFinite(opts.y) ? opts.y : 0.01;
  const initialTheme = normalizeTheme(opts.theme);
  const initialPreset = STUDIO_THEME_PRESETS[initialTheme].grid;

  const grid = new T.GridHelper(size, divisions, initialPreset.centerLine, initialPreset.gridLines);
  grid.position.y = y;
  grid.material.transparent = true;
  grid.material.depthWrite = false;
  grid.material.opacity = initialPreset.opacity;
  grid.matrixAutoUpdate = false;
  grid.updateMatrix();
  grid.geometry.userData = { isShared: true };
  grid.material.userData = { isShared: true };

  const scratchC1 = new T.Color();
  const scratchC2 = new T.Color();
  const center = divisions / 2;

  const setTheme = (nextTheme = 'light') => {
    const resolved = normalizeTheme(nextTheme);
    const preset = STUDIO_THEME_PRESETS[resolved].grid;
    const colorAttr = grid.geometry && grid.geometry.attributes && grid.geometry.attributes.color;
    if (colorAttr && colorAttr.array) {
      scratchC1.setHex(preset.centerLine);
      scratchC2.setHex(preset.gridLines);
      const arr = colorAttr.array;
      for (let i = 0, j = 0; i <= divisions; i++) {
        const col = i === center ? scratchC1 : scratchC2;
        for (let v = 0; v < 4 && j + 2 < arr.length; v++, j += 3) {
          col.toArray(arr, j);
        }
      }
      colorAttr.needsUpdate = true;
    }
    if (grid.material) {
      grid.material.opacity = preset.opacity;
    }
    grid.userData.theme = resolved;
    grid.userData.colors = { centerLine: preset.centerLine, gridLines: preset.gridLines };
    return resolved;
  };

  grid.setTheme = setTheme;
  grid.userData = {
    isHangarGrid: true,
    isShared: true,
    theme: initialTheme,
    setTheme,
    colors: { centerLine: initialPreset.centerLine, gridLines: initialPreset.gridLines }
  };
  return grid;
}

// ============================================================================
// UNIFIED 4-STATE STUDIO THEME + LIGHTING + EDGE HARMONIZATION CONTROLLER
// ============================================================================
/**
 * Synchronizes the complete 3D studio lighting rig, IBL intensity, renderer exposure,
 * Contact-AO floor disc, Hangar Grid, guide arrows, and 48° edge lines across all 4
 * `(theme: 'light' | 'dark') × (colorMode: 'verified' | 'gray_cad')` states.
 *
 * Strictly preserves optically neutral 5500K `LinearSRGBColorSpace` white-balance compensation
 * in BOTH Light and Dark `gray_cad` modes so cool primer albedos render strictly low-chroma!
 */
export function applyStudioThemeToScene(ctx, theme = 'light', colorMode = 'verified') {
  const safeCtx = (ctx && typeof ctx === 'object') ? ctx : {};
  const resolvedTheme = normalizeTheme(theme);
  const resolvedColorMode = normalizeColorMode(colorMode);
  const themeCfg = STUDIO_THEME_PRESETS[resolvedTheme];
  const modeCfg = themeCfg[resolvedColorMode];
  const isCad = resolvedColorMode === 'gray_cad';

  const hasIBL = typeof safeCtx.hasIBL === 'boolean'
    ? safeCtx.hasIBL
    : (safeCtx.isSoftwareGpu ? false : Boolean(safeCtx.scene && safeCtx.scene.environment));

  const hemiIntensity = hasIBL ? modeCfg.hemiIntensityIBL : modeCfg.hemiIntensityNoIBL;

  // 1. Calibrate 4-light studio rig (never add/remove lights — zero shader recompiles!)
  const { hemiLight, keyLight, rimLight, warmRim } = safeCtx;
  if (isCad) {
    const [hr, hg, hb] = modeCfg.hemiColorLinear;
    const [gr, gg, gb] = modeCfg.hemiGroundLinear;
    const [dr, dg, db] = modeCfg.dirColorLinear;
    if (hemiLight) {
      if (hemiLight.color?.setRGB) hemiLight.color.setRGB(hr, hg, hb, THREE.LinearSRGBColorSpace);
      if (hemiLight.groundColor?.setRGB) hemiLight.groundColor.setRGB(gr, gg, gb, THREE.LinearSRGBColorSpace);
      hemiLight.intensity = hemiIntensity;
    }
    if (keyLight) {
      if (keyLight.color?.setRGB) keyLight.color.setRGB(dr, dg, db, THREE.LinearSRGBColorSpace);
      keyLight.intensity = modeCfg.keyIntensity;
    }
    if (rimLight) {
      if (rimLight.color?.setRGB) rimLight.color.setRGB(dr, dg, db, THREE.LinearSRGBColorSpace);
      rimLight.intensity = modeCfg.rimIntensity;
    }
    if (warmRim) {
      if (warmRim.color?.setRGB) warmRim.color.setRGB(dr, dg, db, THREE.LinearSRGBColorSpace);
      warmRim.intensity = modeCfg.warmRimIntensity;
    }
  } else {
    if (hemiLight) {
      if (hemiLight.color?.setHex) hemiLight.color.setHex(modeCfg.hemiColorHex);
      if (hemiLight.groundColor?.setHex) hemiLight.groundColor.setHex(modeCfg.hemiGroundHex);
      hemiLight.intensity = hemiIntensity;
    }
    if (keyLight) {
      if (keyLight.color?.setHex) keyLight.color.setHex(modeCfg.keyColorHex);
      keyLight.intensity = modeCfg.keyIntensity;
    }
    if (rimLight) {
      if (rimLight.color?.setHex) rimLight.color.setHex(modeCfg.rimColorHex);
      rimLight.intensity = modeCfg.rimIntensity;
    }
    if (warmRim) {
      if (warmRim.color?.setHex) warmRim.color.setHex(modeCfg.warmRimColorHex);
      warmRim.intensity = modeCfg.warmRimIntensity;
    }
  }

  // 2. Scene IBL environment intensity & renderer ACES tone-mapping exposure
  const environmentIntensity = applyStudioEnvironmentIntensity(safeCtx.scene, resolvedColorMode, resolvedTheme);
  if (safeCtx.renderer && typeof safeCtx.renderer.toneMappingExposure === 'number') {
    safeCtx.renderer.toneMappingExposure = themeCfg.exposure;
  }

  // 3. Dual-theme Contact-AO floor disc & Hangar Grid
  const floorDisc = safeCtx.floorDisc || safeCtx.disc || null;
  if (floorDisc) {
    if (typeof floorDisc.setTheme === 'function') {
      floorDisc.setTheme(resolvedTheme);
    } else if (floorDisc.userData && typeof floorDisc.userData.setTheme === 'function') {
      floorDisc.userData.setTheme(resolvedTheme);
    }
  }

  const hangarGrid = safeCtx.hangarGrid || safeCtx.grid || null;
  if (hangarGrid) {
    if (typeof hangarGrid.setTheme === 'function') {
      hangarGrid.setTheme(resolvedTheme);
    } else if (hangarGrid.userData && typeof hangarGrid.userData.setTheme === 'function') {
      hangarGrid.userData.setTheme(resolvedTheme);
    }
  }

  // 4. Exploded assembly guide arrows (neutral slate line + Signal Vermilion #E5482B cone)
  if (safeCtx.guideLineMat) {
    if (safeCtx.guideLineMat.color?.setHex) safeCtx.guideLineMat.color.setHex(themeCfg.guide.lineColor);
    if (typeof safeCtx.guideLineMat.opacity === 'number') safeCtx.guideLineMat.opacity = themeCfg.guide.lineOpacity;
  }
  if (safeCtx.guideConeMat) {
    if (safeCtx.guideConeMat.color?.setHex) safeCtx.guideConeMat.color.setHex(themeCfg.guide.coneColor);
    if (typeof safeCtx.guideConeMat.opacity === 'number') safeCtx.guideConeMat.opacity = themeCfg.guide.coneOpacity;
  }

  // 5. Synchronize 48° hard-surface edge lines (`LINE_CAD_CHARCOAL.opacity` remains locked at 0.24)
  const applyEdgeTheme = typeof safeCtx.setEdgeLineTheme === 'function'
    ? safeCtx.setEdgeLineTheme
    : setEdgeLineTheme;
  try {
    applyEdgeTheme(resolvedTheme);
  } catch { /* ignore */ }

  return {
    theme: resolvedTheme,
    colorMode: resolvedColorMode,
    hasIBL,
    environmentIntensity,
    toneMappingExposure: themeCfg.exposure,
    edgeLineTheme: resolvedTheme,
    guideLineHex: themeCfg.guide.lineColor,
    guideConeHex: themeCfg.guide.coneColor,
    lights: {
      hemiIntensity,
      keyIntensity: modeCfg.keyIntensity,
      rimIntensity: modeCfg.rimIntensity,
      warmRimIntensity: modeCfg.warmRimIntensity,
      neutralCalibrated: isCad
    }
  };
}

/**
 * Observes #viewport3d layout size changes (including smooth 200ms sidebar collapse transitions
 * and Quick-Peek split-view toggles) and invokes `onResize()` coalesced via requestAnimationFrame.
 */
export function attachViewportResizeObserver(viewportEl, onResize) {
  if (!viewportEl || typeof onResize !== 'function' || typeof ResizeObserver !== 'function') {
    return () => {};
  }
  let rafId = 0;
  let lastW = -1;
  let lastH = -1;

  const ro = new ResizeObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    const rect = entry.contentRect;
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w <= 0 || h <= 0 || (w === lastW && h === lastH)) return;
    lastW = w;
    lastH = h;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      onResize();
    });
  });

  ro.observe(viewportEl);
  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    ro.disconnect();
  };
}

export const setupSidebarResizeObserver = attachViewportResizeObserver;

/**
 * Guarded click listener helper for WebGL fallback retry button (`#btnRetryWebGL`).
 * Returns a clean teardown callback removing the listener.
 */
export function initWebGLFallbackRetry(retryBtn, onRetry) {
  if (!retryBtn || typeof retryBtn.addEventListener !== 'function' || typeof onRetry !== 'function') {
    return () => {};
  }
  const handleClick = (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    onRetry(e);
  };
  retryBtn.addEventListener('click', handleClick);
  return () => {
    if (typeof retryBtn.removeEventListener === 'function') {
      retryBtn.removeEventListener('click', handleClick);
    }
  };
}

/**
 * Controller for the Header Mini-Progress Popover (#btnHeaderProgress -> #headerProgressPopover).
 * Closes cleanly on outside click, Escape key, or explicit `close()`.
 */
export function initHeaderProgressPopover({ triggerBtn, popoverEl, onBeforeOpen } = {}) {
  const noop = { open() {}, close() {}, toggle() {}, isOpen: () => false, destroy() {} };
  if (!triggerBtn || !popoverEl) return noop;

  const isOpen = () => popoverEl.classList.contains('is-open');

  const close = ({ restoreFocus = false } = {}) => {
    if (!isOpen()) return;
    popoverEl.classList.remove('is-open');
    popoverEl.setAttribute('aria-hidden', 'true');
    triggerBtn.setAttribute('aria-expanded', 'false');
    if (restoreFocus && typeof triggerBtn.focus === 'function') {
      triggerBtn.focus();
    }
  };

  const open = () => {
    if (typeof onBeforeOpen === 'function') onBeforeOpen();
    popoverEl.classList.add('is-open');
    popoverEl.setAttribute('aria-hidden', 'false');
    triggerBtn.setAttribute('aria-expanded', 'true');
  };

  const toggle = () => {
    if (isOpen()) close();
    else open();
  };

  const onTriggerClick = (e) => {
    e.stopPropagation();
    toggle();
  };

  const onDocClick = (e) => {
    if (!isOpen()) return;
    if (!popoverEl.contains(e.target) && !triggerBtn.contains(e.target)) {
      close();
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && isOpen()) {
      const focusInside = popoverEl.contains(document.activeElement);
      close({ restoreFocus: focusInside });
    }
  };

  triggerBtn.addEventListener('click', onTriggerClick);
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onKeyDown);

  return {
    open,
    close,
    toggle,
    isOpen,
    destroy() {
      triggerBtn.removeEventListener('click', onTriggerClick);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    }
  };
}

/**
 * Animating-only visibility toggle for the floating #animPhaseHint glass badge.
 * Shown ONLY while actively animating in assemble mode (pct < 98) or during Cinema playback.
 */
export function syncFloatingPhaseBadge(badgeEl, { playing, stageMode, cinemaMode, pct } = {}) {
  if (!badgeEl) return false;
  const shouldShow =
    (Boolean(playing) && stageMode === 'assemble' && Number(pct) < 98) ||
    Boolean(cinemaMode);
  badgeEl.hidden = !shouldShow;
  badgeEl.classList.toggle('is-active', shouldShow);
  badgeEl.classList.toggle('is-cinema-lifted', Boolean(cinemaMode));
  return shouldShow;
}
