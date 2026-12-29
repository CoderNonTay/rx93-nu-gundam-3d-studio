import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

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

/**
 * Calibrates scene-wide IBL intensity in three@0.173.0:
 * - 'verified': 0.55 for crisp metallic highlights on G2 Chrome, Gunmetal frame & clearcoat GK armor.
 * - 'gray_cad': 0.28 to preserve matte Mr. Surfacer 1000 primer & strict low-chroma calibration.
 */
export function applyStudioEnvironmentIntensity(scene, mode = 'verified') {
  if (!scene) return;
  scene.environmentIntensity = mode === 'gray_cad' ? 0.28 : 0.55;
}

/**
 * Builds a grounded Spline/Shapr3D-style Contact-AO turntable floor disc with subtle
 * concentric caliper markings using a single shared CanvasTexture (zero shadow-map overhead).
 */
export function createContactAOFloorDisc(radius = 6.8, segments = 64) {
  const geo = new THREE.CircleGeometry(radius, segments);
  geo.userData = { isShared: true };

  let tex = null;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext ? canvas.getContext('2d') : null;
    if (ctx) {
      const cx = size * 0.5;
      const cy = size * 0.5;
      const rMax = size * 0.49;

      ctx.clearRect(0, 0, size, size);

      // 1. Soft dark studio contact ambient-occlusion pool fading smoothly to transparent edges
      const aoGrad = ctx.createRadialGradient(cx, cy, rMax * 0.04, cx, cy, rMax);
      aoGrad.addColorStop(0.0, 'rgba(3, 5, 9, 0.84)');
      aoGrad.addColorStop(0.24, 'rgba(6, 9, 15, 0.68)');
      aoGrad.addColorStop(0.52, 'rgba(12, 16, 26, 0.40)');
      aoGrad.addColorStop(0.80, 'rgba(14, 19, 30, 0.14)');
      aoGrad.addColorStop(1.0, 'rgba(14, 19, 30, 0.0)');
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
      drawRing(0.32, 'rgba(148, 163, 184, 0.11)', 1.0);
      drawRing(0.58, 'rgba(148, 163, 184, 0.15)', 1.2);
      drawRing(0.82, 'rgba(148, 163, 184, 0.10)', 1.0);

      // 3. Subtle radial degree graduation ticks on the outer calibration ring
      const tickOuter = rMax * 0.82;
      for (let deg = 0; deg < 360; deg += 15) {
        const rad = (deg * Math.PI) / 180;
        const isCardinal = deg % 90 === 0;
        const isFront = deg === 90; // +Z front orientation after -PI/2 X rotation
        const tickLen = isCardinal ? 11 : 5;
        ctx.strokeStyle = isFront
          ? 'rgba(240, 130, 36, 0.42)'
          : isCardinal
            ? 'rgba(186, 200, 224, 0.24)'
            : 'rgba(148, 163, 184, 0.11)';
        ctx.lineWidth = isCardinal ? 1.5 : 1.0;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * (tickOuter - tickLen), cy + Math.sin(rad) * (tickOuter - tickLen));
        ctx.lineTo(cx + Math.cos(rad) * tickOuter, cy + Math.sin(rad) * tickOuter);
        ctx.stroke();
      }

      // 4. Faint center crosshair tucked inside AO core
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(cx - rMax * 0.14, cy);
      ctx.lineTo(cx + rMax * 0.14, cy);
      ctx.moveTo(cx, cy - rMax * 0.14);
      ctx.lineTo(cx, cy + rMax * 0.14);
      ctx.stroke();

      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      tex.userData = { isShared: true };
    }
  }

  const mat = tex
    ? new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.94,
        depthWrite: false
      })
    : new THREE.MeshBasicMaterial({
        color: 0x0b0f18,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
  mat.userData = { isShared: true };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.002;
  mesh.renderOrder = -1;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.userData = { isStudioFloor: true, isShared: true };
  return mesh;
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
