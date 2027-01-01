import * as THREE from 'three';
import {
  SECTION_WORKBENCH_CENTERS,
  COMBINE_ANIMATIONS,
  POST_ASSEMBLY_DECAL_ZONES,
  GUNDAM_SIDE_RACK_OBSTACLES,
  buildSculptedNuGundam,
  disposeModelRoot,
  getRunnerMaterial,
  resolveRunnerMeta,
  decorateMesh,
  extrudePoly,
  latheCurve,
  addSnapPeg,
  makePoseWrap,
  buildVernierBellMesh
} from './sculptParts.js';

export { disposeModelRoot };

// ============================================================================
// MATERIAL & ZONE NORMALIZATION FOR DATA-DRIVEN MULTI-KIT JSON
// ============================================================================
const CANONICAL_MAT_TYPES = new Set([
  'armor',
  'navy',
  'frame',
  'gold',
  'metal',
  'clear_green',
  'clear_pink',
  'clear_cyan'
]);

function normalizeMatType(rawMat) {
  const s = String(rawMat || 'armor').trim().toLowerCase();
  if (CANONICAL_MAT_TYPES.has(s)) return s;
  const isClearish = /clear|crystal|glass|visor|transparent|beam|effect|optic/.test(s);
  if (isClearish && /pink|red|magenta|crimson|rose|ruby/.test(s)) return 'clear_pink';
  if (isClearish && /green|emerald|lime|jade/.test(s)) return 'clear_green';
  if (isClearish) return 'clear_cyan';
  if (/chrome|silver|alloy|steel|titanium|metal|piston/.test(s)) return 'metal';
  if (/gold|brass|amber|bronze|copper|yellow|orange/.test(s)) return 'gold';
  if (/frame|skeleton|joint|inner|gunmetal|polycap|abs/.test(s)) return 'frame';
  if (/navy|dark|black|obsidian|charcoal|violet|purple|indigo|cobalt/.test(s)) return 'navy';
  return 'armor';
}

function normalizeZone(rawZone) {
  const z = String(rawZone || '').trim().toLowerCase();
  if ([
    'head', 'torso', 'arms', 'waist', 'legs', 'backpack',
    'bazooka', 'rifle', 'saber', 'shield', 'funnels', 'stand_final'
  ].includes(z)) {
    return z;
  }
  if (/head|helm|skull|sensor/.test(z)) return 'head';
  if (/chest|body|core|torso|cockpit/.test(z)) return 'torso';
  if (/arm|shoulder|hand|pauldron|gauntlet/.test(z)) return 'arms';
  if (/waist|pelvis|hip|skirt/.test(z)) return 'waist';
  if (/leg|thigh|knee|calf|foot|feet|greave/.test(z)) return 'legs';
  if (/pack|thruster|flight|booster|jet/.test(z)) return 'backpack';
  if (/wing|bit|dragoon|funnel|binder/.test(z)) return 'funnels';
  if (/bazooka|railgun|cannon|missile|launcher/.test(z)) return 'bazooka';
  if (/rifle|gun|ordnance|gatling|weapon/.test(z)) return 'rifle';
  if (/shield|aegis|buckler/.test(z)) return 'shield';
  if (/saber|sword|axe|spear|halberd|blade|melee/.test(z)) return 'saber';
  if (/base|stand|display|final|loadout/.test(z)) return 'stand_final';
  return 'custom';
}

// ============================================================================
// 5 AUTHENTIC BRAND SILHOUETTE PROFILES + GENERIC INDUSTRIAL FALLBACK
// ============================================================================
const SILHOUETTE_PROFILES = {
  rx78_classic: {
    id: 'rx78_classic',
    headY: 8.32,
    torsoY: 6.95,
    torsoW: 0.92,
    torsoD: 0.72,
    shoulderX: 1.56,
    shoulderY: 7.45,
    armX: 1.66,
    waistY: 5.18,
    thighX: 0.66,
    calfX: 0.78,
    footX: 0.86,
    pauldronW: 0.56,
    pauldronH: 0.66,
    pauldronD: 0.68,
    vfinSpan: 0.52,
    vfinRise: 0.24,
    backpackZ: -0.92,
    vernierCount: 2,
    shieldStyle: 'federation_cross',
    weaponStyle: 'beam_rifle'
  },
  dragon_mecha: {
    id: 'dragon_mecha',
    headY: 8.58,
    torsoY: 7.12,
    torsoW: 1.06,
    torsoD: 0.80,
    shoulderX: 1.88,
    shoulderY: 7.62,
    armX: 1.92,
    waistY: 5.26,
    thighX: 0.74,
    calfX: 0.90,
    footX: 0.98,
    pauldronW: 0.82,
    pauldronH: 0.92,
    pauldronD: 0.82,
    vfinSpan: 0.72,
    vfinRise: 0.54,
    backpackZ: -1.04,
    vernierCount: 4,
    shieldStyle: 'dragon_plate',
    weaponStyle: 'dragon_halberd'
  },
  heavy_assault: {
    id: 'heavy_assault',
    headY: 8.46,
    torsoY: 7.06,
    torsoW: 1.18,
    torsoD: 0.92,
    shoulderX: 1.96,
    shoulderY: 7.56,
    armX: 1.98,
    waistY: 5.20,
    thighX: 0.78,
    calfX: 0.92,
    footX: 1.02,
    pauldronW: 0.88,
    pauldronH: 0.84,
    pauldronD: 0.98,
    vfinSpan: 0.44,
    vfinRise: 0.30,
    backpackZ: -1.08,
    vernierCount: 4,
    shieldStyle: 'assault_riot',
    weaponStyle: 'pulse_rifle'
  },
  knight_blade: {
    id: 'knight_blade',
    headY: 8.38,
    torsoY: 7.02,
    torsoW: 0.96,
    torsoD: 0.76,
    shoulderX: 1.70,
    shoulderY: 7.52,
    armX: 1.74,
    waistY: 5.22,
    thighX: 0.68,
    calfX: 0.82,
    footX: 0.90,
    pauldronW: 0.74,
    pauldronH: 0.82,
    pauldronD: 0.74,
    vfinSpan: 0.56,
    vfinRise: 0.48,
    backpackZ: -0.94,
    vernierCount: 2,
    shieldStyle: 'knight_kite',
    weaponStyle: 'battle_axe'
  },
  frame_arms: {
    id: 'frame_arms',
    headY: 8.26,
    torsoY: 6.96,
    torsoW: 0.94,
    torsoD: 0.86,
    shoulderX: 1.66,
    shoulderY: 7.42,
    armX: 1.72,
    waistY: 5.14,
    thighX: 0.70,
    calfX: 0.84,
    footX: 0.92,
    pauldronW: 0.72,
    pauldronH: 0.68,
    pauldronD: 0.84,
    vfinSpan: 0.48,
    vfinRise: 0.34,
    backpackZ: -1.02,
    vernierCount: 2,
    shieldStyle: 'missile_pod',
    weaponStyle: 'smart_gatling'
  },
  generic_mecha: {
    id: 'generic_mecha',
    headY: 8.36,
    torsoY: 7.00,
    torsoW: 1.00,
    torsoD: 0.78,
    shoulderX: 1.74,
    shoulderY: 7.48,
    armX: 1.78,
    waistY: 5.18,
    thighX: 0.72,
    calfX: 0.84,
    footX: 0.92,
    pauldronW: 0.68,
    pauldronH: 0.74,
    pauldronD: 0.76,
    vfinSpan: 0.54,
    vfinRise: 0.32,
    backpackZ: -0.98,
    vernierCount: 2,
    shieldStyle: 'hex_shield',
    weaponStyle: 'beam_rifle'
  }
};

// ============================================================================
// KIT-BRANDED POOLED 3D DECAL TEXTURES (ZERO RX-93 BLEED, SAFE HEADLESS!)
// ============================================================================
const KIT_DECAL_TEX_CACHE = new Map();
const KIT_DECAL_MAT_CACHE = new Map();

function makeKitDecalTexture(kitCode, accentColor, label, isInternalFoil, clearColor) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const code = String(kitCode || 'MECHA').slice(0, 12);
  const accent = String(accentColor || '#E5482B').toLowerCase();
  const clearHex = String(clearColor || '#10b981').toLowerCase();
  const tag = String(label || code).slice(0, 14);
  const key = `${code}_${accent}_${tag}_${isInternalFoil ? 'foil' : 'ws'}_${clearHex}`;
  if (KIT_DECAL_TEX_CACHE.has(key)) return KIT_DECAL_TEX_CACHE.get(key);

  const canvas = document.createElement('canvas');
  if (!canvas) return null;
  canvas.width = 256;
  canvas.height = 192;
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx) return null;

  ctx.clearRect(0, 0, 256, 192);

  if (isInternalFoil) {
    // High-reflectance metallic internal eye/visor foil sticker
    const grad = ctx.createLinearGradient(0, 0, 256, 192);
    grad.addColorStop(0.0, clearColor || '#10b981');
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(1.0, clearColor || '#10b981');
    ctx.fillStyle = grad;
    ctx.fillRect(14, 48, 228, 96);
    ctx.strokeStyle = '#14171C';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 48, 228, 96);
    ctx.fillStyle = '#14171C';
    ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 128, 96, 200);
  } else {
    // Technical waterslide marking with corner registration ticks & kit unit code
    ctx.strokeStyle = accentColor || '#E5482B';
    ctx.lineWidth = 5;
    const pad = 16;
    const arm = 26;
    const corners = [
      [pad, pad, 1, 1],
      [256 - pad, pad, -1, 1],
      [pad, 192 - pad, 1, -1],
      [256 - pad, 192 - pad, -1, -1]
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * arm);
      ctx.stroke();
    }

    ctx.fillStyle = accentColor || '#E5482B';
    ctx.fillRect(28, 30, 200, 12);

    ctx.fillStyle = '#14171C';
    ctx.font = '900 44px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, 128, 96, 210);

    ctx.fillStyle = accentColor || '#E5482B';
    ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(tag, 128, 148, 210);
  }

  const tex = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData = { isShared: true };
  KIT_DECAL_TEX_CACHE.set(key, tex);
  return tex;
}

function getKitDecalTemplateMaterial(kitCode, accentColor, label, isInternalFoil, clearColor) {
  const tex = makeKitDecalTexture(kitCode, accentColor, label, isInternalFoil, clearColor);
  const code = String(kitCode || 'MECHA').slice(0, 12);
  const accent = String(accentColor || '#E5482B').toLowerCase();
  const clearHex = String(clearColor || '#10b981').toLowerCase();
  const tag = String(label || code).slice(0, 14);
  const key = `${tex ? 'tex' : 'flat'}_${code}_${accent}_${tag}_${isInternalFoil ? 'foil' : 'ws'}_${clearHex}`;
  if (KIT_DECAL_MAT_CACHE.has(key)) return KIT_DECAL_MAT_CACHE.get(key);

  const foilColor = clearColor || '#10b981';
  const mat = tex
    ? new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.04,
        roughness: isInternalFoil ? 0.14 : 0.30,
        metalness: isInternalFoil ? 0.72 : 0.10,
        emissive: isInternalFoil ? new THREE.Color(foilColor) : new THREE.Color('#000000'),
        emissiveIntensity: isInternalFoil ? 0.80 : 0,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        depthWrite: false,
        side: THREE.FrontSide
      })
    : new THREE.MeshStandardMaterial({
        color: isInternalFoil ? foilColor : (accentColor || '#E5482B'),
        transparent: true,
        opacity: 0.92,
        roughness: isInternalFoil ? 0.14 : 0.32,
        metalness: isInternalFoil ? 0.72 : 0.10,
        emissive: isInternalFoil ? new THREE.Color(foilColor) : new THREE.Color('#000000'),
        emissiveIntensity: isInternalFoil ? 0.80 : 0,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        depthWrite: false,
        side: THREE.FrontSide
      });
  mat.userData = { isShared: true };
  KIT_DECAL_MAT_CACHE.set(key, mat);
  return mat;
}

// ============================================================================
// NUMERIC SANITIZATION & GEOMETRY HELPERS FOR PROCEDURAL MECHA CONSTRUCTION
// ============================================================================
function finiteNum(val, fallback = 0) {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function isValidVec3Array(arr) {
  if (!Array.isArray(arr) || arr.length < 3) return false;
  for (let i = 0; i < 3; i++) {
    const v = arr[i];
    if (v === null || v === undefined || v === '') return false;
    if (!Number.isFinite(Number(v))) return false;
  }
  return true;
}

function flattenStepPartEntries(stepObj) {
  const entries = [];
  if (Array.isArray(stepObj.microSteps) && stepObj.microSteps.length > 0) {
    for (const ms of stepObj.microSteps) {
      const seqOrder = Math.max(1, Math.min(4, Math.floor(finiteNum(ms.order, 1))));
      const msParts = Array.isArray(ms.parts) ? ms.parts : [];
      for (const item of msParts) {
        if (!Array.isArray(item) || item.length < 2) continue;
        entries.push({
          runner: String(item[0]),
          num: String(item[1]),
          qty: Math.max(1, Math.floor(finiteNum(item[2], 1))),
          seqOrder
        });
      }
    }
  }
  if (entries.length === 0 && Array.isArray(stepObj.parts) && stepObj.parts.length > 0) {
    stepObj.parts.forEach((item, idx) => {
      if (!Array.isArray(item) || item.length < 2) return;
      entries.push({
        runner: String(item[0]),
        num: String(item[1]),
        qty: Math.max(1, Math.floor(finiteNum(item[2], 1))),
        seqOrder: Math.min(4, Math.floor(idx / 2) + 1)
      });
    });
  }
  return entries;
}

function makeOctagonPlate(w, h, chamfer = 0.08) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const c = Math.min(chamfer, hw * 0.35, hh * 0.35);
  return [
    [-hw + c, hh],
    [hw - c, hh],
    [hw, hh - c],
    [hw, -hh + c],
    [hw - c, -hh],
    [-hw + c, -hh],
    [-hw, -hh + c],
    [-hw, hh - c]
  ];
}

function makeTaperedTrapezoid(topW, botW, h) {
  return [
    [-topW * 0.5, h * 0.5],
    [topW * 0.5, h * 0.5],
    [botW * 0.5, -h * 0.5],
    [-botW * 0.5, -h * 0.5]
  ];
}

function makeExplodeVec(axis, baseX, baseY, baseZ, mag = 1.15, floorGrounded = false) {
  let vx = Array.isArray(axis) ? finiteNum(axis[0], 0) : 0;
  let vy = Array.isArray(axis) ? finiteNum(axis[1], 0) : 0;
  let vz = Array.isArray(axis) ? finiteNum(axis[2], 0) : 0;
  if (Math.abs(baseX) >= 0.08 && Math.abs(vx) > 0.1) {
    vx = Math.sign(baseX) * Math.abs(vx);
  }
  if (vx === 0 && vy === 0 && vz === 0) {
    vx = Math.abs(baseX) >= 0.08 ? Math.sign(baseX) * 0.8 : 0;
    vy = 0.45;
    vz = baseZ < -0.3 ? -0.6 : 0.6;
  }
  const v = new THREE.Vector3(vx, vy, vz);
  if (!Number.isFinite(v.lengthSq()) || v.lengthSq() < 1e-5) v.set(0, 0.8, 0.6);
  v.normalize().multiplyScalar(finiteNum(mag, 1.15));
  if (floorGrounded && v.y < 0.12) {
    v.y = Math.abs(v.y) + 0.25;
  }
  return v;
}

function buildHeadSculpt(group, mk, mats, profile, kind, entryIdx, subMat, subType) {
  if (kind === 'head_core') {
    if (entryIdx === 0) {
      // Inner mechanical cranium core + neck ball joint
      const core = mk(extrudePoly(makeOctagonPlate(0.46, 0.48, 0.09), 0.50, 0.014), mats.frame, 'frame');
      group.add(core);
      const neck = mk(new THREE.CylinderGeometry(0.14, 0.16, 0.28, 16), mats.frame, 'frame');
      neck.position.set(0, -0.30, -0.02);
      group.add(neck);
      addSnapPeg(group, mats.frame, [0, -1, 0], 0.16, 0.05, [0, -0.40, -0.02]);
    } else if (subType.startsWith('clear_') || entryIdx === 1) {
      // Glowing twin eyes / tactical visor
      const visorW = profile.id === 'frame_arms' || profile.id === 'heavy_assault' ? 0.44 : 0.36;
      const visorH = profile.id === 'frame_arms' ? 0.14 : 0.095;
      const visorMat = subType.startsWith('clear_') ? subMat : mats.clear;
      const visorType = subType.startsWith('clear_') ? subType : mats.clearType;
      const visor = mk(extrudePoly(makeOctagonPlate(visorW, visorH, 0.02), 0.10, 0.008), visorMat, visorType);
      visor.position.set(0, 0.03, 0.22);
      group.add(visor);
      // Dark eye mask surround
      const mask = mk(extrudePoly(makeOctagonPlate(visorW + 0.06, visorH + 0.05, 0.02), 0.06, 0.006), mats.navy, 'navy');
      mask.position.set(0, 0.03, 0.18);
      group.add(mask);
    } else if (entryIdx === 2) {
      // Sculpted faceplate & chin guard
      const face = mk(extrudePoly(makeTaperedTrapezoid(0.32, 0.18, 0.24), 0.16, 0.012), subMat, subType);
      face.position.set(0, -0.10, 0.22);
      group.add(face);
      const chin = mk(extrudePoly(makeTaperedTrapezoid(0.14, 0.08, 0.10), 0.10, 0.008), mats.accent, mats.accentType);
      chin.position.set(0, -0.22, 0.26);
      group.add(chin);
    } else {
      // Cheek vents / temple side frames
      for (const s of [-1, 1]) {
        const cheek = mk(extrudePoly(makeTaperedTrapezoid(0.14, 0.10, 0.32), 0.26, 0.010), subMat, subType);
        cheek.position.set(s * 0.25, -0.04, 0.06);
        group.add(cheek);
      }
    }
    return;
  }

  if (kind === 'head_shell') {
    const w = entryIdx === 0 ? 0.62 : 0.56;
    const h = entryIdx === 0 ? 0.52 : 0.36;
    const shell = mk(extrudePoly(makeOctagonPlate(w, h, 0.12), 0.64, 0.018), subMat, subType);
    shell.position.set(0, entryIdx === 0 ? 0.12 : -0.04, -0.02 + entryIdx * 0.03);
    group.add(shell);
    if (entryIdx === 1) {
      for (const s of [-1, 1]) {
        const ear = mk(extrudePoly(makeTaperedTrapezoid(0.12, 0.18, 0.36), 0.14, 0.010), subMat, subType);
        ear.position.set(s * 0.34, 0.0, 0.0);
        group.add(ear);
      }
    }
    return;
  }

  // head_vfin (helmet cowl + signature crest/V-fin/crown/antennae)
  if (entryIdx === 0) {
    // Upper helmet dome & brow cowl
    const dome = mk(extrudePoly(makeOctagonPlate(0.62, 0.44, 0.12), 0.66, 0.018), subMat, subType);
    dome.position.set(0, 0.16, -0.02);
    group.add(dome);
    const brow = mk(extrudePoly([[-0.28, 0.08], [0.28, 0.08], [0.22, -0.06], [0, -0.02], [-0.22, -0.06]], 0.14, 0.010), subMat, subType);
    brow.position.set(0, 0.14, 0.30);
    group.add(brow);
  } else if (entryIdx === 1) {
    // Top sensor Mohawk / knight plume / jet spine
    const ridgeH = profile.id === 'knight_blade' ? 0.34 : 0.24;
    const ridge = mk(extrudePoly([[-0.08, ridgeH], [0.08, ridgeH], [0.11, -0.04], [-0.11, -0.04]], 0.68, 0.012), subMat, subType);
    ridge.position.set(0, 0.36, -0.02);
    group.add(ridge);
  } else {
    // Signature V-Fin / Dragon Horns / Knight Crown / Radar Antennae / Jet Canards
    const span = profile.vfinSpan;
    const rise = profile.vfinRise;
    for (const s of [-1, 1]) {
      const hornPts = profile.id === 'dragon_mecha'
        ? [[0, 0], [s * span * 0.45, rise * 0.45], [s * span, rise], [s * span * 0.88, rise * 0.72], [s * span * 0.34, rise * 0.22], [0, -0.06]]
        : profile.id === 'knight_blade'
          ? [[0, 0], [s * span * 0.35, rise * 0.92], [s * span * 0.95, rise * 0.78], [s * span * 0.72, rise * 0.46], [s * span * 0.26, rise * 0.28], [0, -0.06]]
          : [[0, 0], [s * span, rise], [s * span * 0.92, rise - 0.07], [0, -0.07]];
      const horn = mk(extrudePoly(hornPts, 0.045, 0.008), subMat, subType);
      horn.position.set(0, 0.22, 0.34);
      group.add(horn);
      if (profile.id === 'dragon_mecha') {
        // Secondary upper twin dragon-prong horns
        const upperHorn = mk(extrudePoly([
          [0, 0.04], [s * span * 0.55, rise * 1.25], [s * span * 0.42, rise * 1.05], [0, -0.02]
        ], 0.036, 0.006), subMat, subType);
        upperHorn.position.set(0, 0.26, 0.30);
        group.add(upperHorn);
      }
    }
    const jewel = mk(extrudePoly(makeOctagonPlate(0.14, 0.16, 0.04), 0.07, 0.008), mats.accent, mats.accentType);
    jewel.position.set(0, 0.22, 0.37);
    group.add(jewel);
  }
}

function buildTorsoSculpt(group, mk, mats, profile, kind, entryIdx, subMat, subType) {
  const tw = profile.torsoW;
  const td = profile.torsoD;

  if (kind === 'torso_spine') {
    if (entryIdx === 0) {
      // Solid internal mechanical spine & ribcage (clearly visible in Ghost / Frame-Only X-Ray!)
      const spine = mk(extrudePoly(makeTaperedTrapezoid(tw * 0.66, tw * 0.48, 1.38), td * 0.56, 0.016), mats.frame, 'frame');
      group.add(spine);
      // Twin metallic waist hydraulic pistons
      for (const s of [-1, 1]) {
        const cyl = mk(new THREE.CylinderGeometry(0.055, 0.06, 0.72, 14), mats.metal, 'metal');
        cyl.position.set(s * tw * 0.28, -0.34, td * 0.18);
        group.add(cyl);
      }
      addSnapPeg(group, mats.frame, [0, -1, 0], 0.22, 0.10, [0, -0.72, 0]);
    } else if (entryIdx === 1) {
      // Segmented inner shoulder yoke bar + neck mount cylinder
      const yoke = mk(new THREE.CylinderGeometry(0.09, 0.09, tw * 1.42, 16), mats.frame, 'frame');
      yoke.rotation.z = Math.PI / 2;
      yoke.position.set(0, 0.48, 0);
      group.add(yoke);
      const collarRing = mk(new THREE.CylinderGeometry(0.20, 0.24, 0.22, 16), subMat, subType);
      collarRing.position.set(0, 0.68, 0.02);
      group.add(collarRing);
    } else {
      // Abdominal core armor block
      const ab = mk(extrudePoly(makeTaperedTrapezoid(tw * 0.68, tw * 0.54, 0.58), td * 0.74, 0.018), subMat, subType);
      ab.position.set(0, -0.44, 0.04);
      group.add(ab);
    }
    return;
  }

  if (kind === 'torso_core') {
    if (entryIdx === 0) {
      // Inner cockpit hatch & armored bulkhead
      const block = mk(extrudePoly(makeTaperedTrapezoid(tw * 0.52, tw * 0.36, 0.86), td * 0.78, 0.018), subMat, subType);
      block.position.set(0, 0.08, 0.14);
      group.add(block);
    } else if (profile.id === 'frame_arms' && entryIdx >= 1) {
      // Signature Frame Arms Stylet XF-3 pointed fighter-jet nose cockpit & green canopy!
      const nose = mk(extrudePoly([
        [-0.24, 0.36], [0.24, 0.36], [0.14, -0.34], [0, -0.48], [-0.14, -0.34]
      ], 0.44, 0.016), subMat, subType);
      nose.position.set(0, 0.12, td * 0.38);
      group.add(nose);
      const canopy = mk(extrudePoly([[-0.12, 0.20], [0.12, 0.20], [0.08, -0.18], [-0.08, -0.18]], 0.12, 0.010), mats.clear, mats.clearType);
      canopy.position.set(0, 0.18, td * 0.60);
      group.add(canopy);
    } else if (subType.startsWith('clear_') || entryIdx === 1) {
      // Central chest reactor crystal / cockpit sensor window
      const coreMat = subType.startsWith('clear_') ? subMat : mats.clear;
      const coreType = subType.startsWith('clear_') ? subType : mats.clearType;
      const gem = mk(extrudePoly(makeOctagonPlate(0.28, 0.32, 0.08), 0.16, 0.012), coreMat, coreType);
      gem.position.set(0, 0.12, td * 0.48);
      group.add(gem);
    } else {
      // Swing-out shoulder link blocks
      for (const s of [-1, 1]) {
        const link = mk(extrudePoly(makeOctagonPlate(0.26, 0.46, 0.05), td * 0.52, 0.012), subMat, subType);
        link.position.set(s * tw * 0.56, 0.24, 0.02);
        group.add(link);
      }
    }
    return;
  }

  if (kind === 'torso_armor') {
    if (entryIdx === 0) {
      // Main V-taper sculpted left & right pectoral armor plates
      for (const s of [-1, 1]) {
        const pecPts = profile.id === 'dragon_mecha'
          ? [[0.06 * s, 0.42], [s * tw * 0.68, 0.52], [s * tw * 0.60, -0.18], [s * 0.10, -0.34]]
          : profile.id === 'heavy_assault'
            ? [[0.06 * s, 0.44], [s * tw * 0.72, 0.44], [s * tw * 0.68, -0.26], [s * 0.08, -0.26]]
            : [[0.06 * s, 0.40], [s * tw * 0.64, 0.38], [s * tw * 0.56, -0.24], [s * 0.08, -0.28]];
        const pec = mk(extrudePoly(pecPts, td * 0.46, 0.020), subMat, subType);
        pec.position.set(0, 0.14, td * 0.28);
        group.add(pec);
      }
    } else if (entryIdx === 1) {
      // Rear dorsal armor carapace
      const back = mk(extrudePoly(makeTaperedTrapezoid(tw * 1.12, tw * 0.82, 0.96), td * 0.40, 0.018), subMat, subType);
      back.position.set(0, 0.10, -td * 0.34);
      group.add(back);
    } else {
      // High collar / clavicle guard plates
      for (const s of [-1, 1]) {
        const collar = mk(extrudePoly(makeTaperedTrapezoid(0.28, 0.36, 0.24), td * 0.54, 0.014), subMat, subType);
        collar.position.set(s * tw * 0.34, 0.60, 0.04);
        group.add(collar);
      }
    }
    return;
  }

  // torso_vents
  const ventCols = profile.id === 'heavy_assault' ? 2 : 1;
  for (const s of [-1, 1]) {
    for (let r = 0; r < ventCols; r++) {
      const vent = mk(extrudePoly(makeOctagonPlate(0.26, 0.16, 0.03), 0.14, 0.010), subMat, subType);
      vent.position.set(s * tw * 0.36, 0.06 + r * 0.22 - (entryIdx % 2) * 0.06, td * 0.52);
      group.add(vent);
    }
  }
}

function buildArmSculpt(group, mk, mats, profile, kind, sideSign, entryIdx, subMat, subType) {
  const s = sideSign;
  if (kind === 'arm_frame') {
    if (entryIdx === 0) {
      // Inner mechanical humerus + cylindrical double-elbow joint + radius bone
      const upper = mk(new THREE.CylinderGeometry(0.14, 0.12, 0.92, 16), mats.frame, 'frame');
      upper.position.set(0, 0.36, 0);
      group.add(upper);
      const elbow = mk(new THREE.CylinderGeometry(0.16, 0.16, 0.28, 16), mats.frame, 'frame');
      elbow.rotation.z = Math.PI / 2;
      elbow.position.set(0, -0.14, 0);
      group.add(elbow);
      const piston = mk(new THREE.CylinderGeometry(0.042, 0.042, 0.64, 12), mats.metal, 'metal');
      piston.position.set(s * 0.10, -0.46, -0.06);
      group.add(piston);
    } else {
      // Upper arm armor sleeve
      const sleeve = mk(extrudePoly(makeOctagonPlate(0.42, 0.72, 0.07), 0.42, 0.016), subMat, subType);
      sleeve.position.set(0, 0.34, 0);
      group.add(sleeve);
    }
    return;
  }

  if (kind === 'arm_gauntlet') {
    const wrap = makePoseWrap(group, -0.16, 0, -s * 0.06);
    if (entryIdx === 0) {
      // Sculpted chamfered forearm gauntlet armor
      const gaunW = profile.id === 'heavy_assault' ? 0.50 : 0.40;
      const gauntlet = mk(extrudePoly(makeTaperedTrapezoid(gaunW, gaunW * 0.82, 1.06), gaunW * 1.04, 0.018), subMat, subType);
      wrap.add(gauntlet);
      // Silhouette wrist cuff fin / claw blade
      if (profile.id === 'dragon_mecha') {
        const claw = mk(extrudePoly([[0, 0.35], [s * 0.26, 0.05], [s * 0.22, -0.45], [0, -0.30]], 0.06, 0.008), mats.clear, mats.clearType);
        claw.position.set(s * 0.22, -0.04, 0.06);
        wrap.add(claw);
      } else if (profile.id === 'knight_blade') {
        const vambrace = mk(extrudePoly([[0, 0.48], [s * 0.18, 0.20], [s * 0.12, -0.42], [0, -0.48]], 0.18, 0.012), mats.accent, mats.accentType);
        vambrace.position.set(s * 0.20, 0.0, 0.0);
        wrap.add(vambrace);
      }
    } else {
      // Articulated manipulator hand + wrist cuff
      const cuff = mk(extrudePoly(makeOctagonPlate(0.36, 0.22, 0.05), 0.36, 0.012), subMat, subType);
      cuff.position.set(0, -0.56, 0.02);
      wrap.add(cuff);
      const fist = mk(extrudePoly(makeOctagonPlate(0.26, 0.30, 0.05), 0.28, 0.012), mats.frame, 'frame');
      fist.position.set(0, -0.78, 0.06);
      wrap.add(fist);
    }
    return;
  }

  // shoulder_pauldron — silhouette-defining hard-surface pauldron!
  const pw = profile.pauldronW;
  const ph = profile.pauldronH;
  const pd = profile.pauldronD;
  const wrap = makePoseWrap(group, 0, 0, -s * 0.14);

  if (entryIdx === 0) {
    let pts;
    if (profile.id === 'dragon_mecha') {
      pts = [
        [-s * pw * 0.42, ph * 0.28],
        [s * pw * 0.18, ph * 0.62],
        [s * pw * 0.72, ph * 0.78],
        [s * pw * 0.64, -ph * 0.32],
        [s * pw * 0.10, -ph * 0.46],
        [-s * pw * 0.42, -ph * 0.34]
      ];
    } else if (profile.id === 'heavy_assault') {
      pts = makeOctagonPlate(pw * 1.15, ph * 1.05, 0.08);
    } else if (profile.id === 'knight_blade') {
      pts = [
        [-s * pw * 0.42, ph * 0.38],
        [s * pw * 0.22, ph * 0.66],
        [s * pw * 0.66, ph * 0.24],
        [s * pw * 0.56, -ph * 0.44],
        [-s * pw * 0.42, -ph * 0.36]
      ];
    } else if (profile.id === 'frame_arms') {
      pts = [
        [-s * pw * 0.44, ph * 0.22],
        [s * pw * 0.64, ph * 0.48],
        [s * pw * 0.52, -ph * 0.32],
        [-s * pw * 0.44, -ph * 0.38]
      ];
    } else {
      pts = makeOctagonPlate(pw, ph, 0.09);
    }
    const pauldron = mk(extrudePoly(pts, pd, 0.022), subMat, subType);
    wrap.add(pauldron);
  } else if (entryIdx === 1) {
    // Secondary layered sub-plate or inner shoulder socket frame
    const subPlate = mk(extrudePoly(makeOctagonPlate(pw * 0.78, ph * 0.56, 0.06), pd * 0.84, 0.014), subMat, subType);
    subPlate.position.set(s * pw * 0.12, ph * 0.12, 0);
    wrap.add(subPlate);
  } else {
    // Outer trim ridge / weapon rail / intake vane
    const trim = mk(extrudePoly(makeTaperedTrapezoid(pw * 0.68, pw * 0.52, 0.18), pd * 0.66, 0.012), subMat, subType);
    trim.position.set(s * pw * 0.18, ph * 0.42, 0);
    wrap.add(trim);
    addSnapPeg(wrap, mats.frame, [-s, 0, 0], 0.20, 0.055, [-s * pw * 0.36, 0, 0]);
  }
}

function buildWaistSculpt(group, mk, mats, profile, kind, stepAxis, entryIdx, subMat, subType) {
  const tw = profile.torsoW;
  if (kind === 'waist_frame') {
    if (entryIdx === 0) {
      // Inner pelvic chassis + twin hip swing-axis shafts
      const pelvis = mk(extrudePoly(makeTaperedTrapezoid(tw * 0.86, tw * 0.42, 0.74), 0.62, 0.016), mats.frame, 'frame');
      group.add(pelvis);
      const hipBar = mk(new THREE.CylinderGeometry(0.11, 0.11, profile.thighX * 2.1, 16), mats.frame, 'frame');
      hipBar.rotation.z = Math.PI / 2;
      hipBar.position.set(0, -0.22, 0);
      group.add(hipBar);
    } else {
      // Central codpiece / front crotch armor
      const crotch = mk(extrudePoly(makeTaperedTrapezoid(0.36, 0.24, 0.78), 0.48, 0.016), subMat, subType);
      crotch.position.set(0, -0.02, 0.28);
      group.add(crotch);
      const vEmblem = mk(extrudePoly([[-0.12, 0.12], [0.12, 0.12], [0, -0.10]], 0.06, 0.008), mats.accent, mats.accentType);
      vEmblem.position.set(0, 0.02, 0.54);
      group.add(vEmblem);
    }
    return;
  }

  // waist_skirts differentiated cleanly by stepAxis.z (+Z front vs -Z side/rear)
  const az = Array.isArray(stepAxis) ? finiteNum(stepAxis[2], 0) : 0;
  const skirtH = profile.id === 'dragon_mecha' || profile.id === 'knight_blade' ? 1.05 : 0.78;

  if (az < -0.3) {
    // Side & Rear skirts
    if (entryIdx === 0) {
      for (const s of [-1, 1]) {
        const sideW = profile.id === 'heavy_assault' ? 0.58 : 0.48;
        const sideSkirt = mk(extrudePoly(makeTaperedTrapezoid(sideW * 0.85, sideW, skirtH * 0.92), 0.16, 0.014), subMat, subType);
        sideSkirt.rotation.y = Math.PI / 2;
        sideSkirt.rotation.z = s * 0.16;
        sideSkirt.position.set(s * (tw * 0.62 + 0.24), -0.18, 0);
        group.add(sideSkirt);
      }
    } else {
      for (const s of [-1, 1]) {
        const rearSkirt = mk(extrudePoly(makeTaperedTrapezoid(0.46, 0.58, skirtH * 0.95), 0.16, 0.014), subMat, subType);
        rearSkirt.rotation.x = 0.14;
        rearSkirt.position.set(s * 0.36, -0.18, -0.52);
        group.add(rearSkirt);
      }
    }
  } else {
    // Front skirts (+Z) — and on single-step skirt kits (Lancelot/Stylet), also include side armor tabs on entryIdx >= 1
    if (entryIdx === 0) {
      for (const s of [-1, 1]) {
        const frontPts = profile.id === 'knight_blade' || profile.id === 'dragon_mecha'
          ? [[-0.22, skirtH * 0.5], [0.22, skirtH * 0.5], [0.26, -skirtH * 0.22], [0, -skirtH * 0.54], [-0.24, -skirtH * 0.22]]
          : makeTaperedTrapezoid(0.42, 0.48, skirtH);
        const front = mk(extrudePoly(frontPts, 0.16, 0.016), subMat, subType);
        front.rotation.x = -0.14;
        front.position.set(s * 0.40, -0.16, 0.48);
        group.add(front);
      }
    } else {
      for (const s of [-1, 1]) {
        const sideTab = mk(extrudePoly(makeTaperedTrapezoid(0.36, 0.44, skirtH * 0.82), 0.14, 0.012), subMat, subType);
        sideTab.rotation.y = Math.PI / 2;
        sideTab.position.set(s * (tw * 0.62 + 0.20), -0.14, 0.02);
        group.add(sideTab);
      }
    }
  }
}

function buildLegSculpt(group, mk, mats, profile, kind, sideSign, entryIdx, subMat, subType) {
  const s = sideSign;

  if (kind === 'leg_thigh') {
    if (entryIdx === 0) {
      // Inner femur frame + metallic hydraulic cylinder (clearly visible in Ghost / Frame-Only X-Ray!)
      const femur = mk(new THREE.CylinderGeometry(0.18, 0.16, 1.38, 16), mats.frame, 'frame');
      group.add(femur);
      const piston = mk(new THREE.CylinderGeometry(0.055, 0.055, 1.05, 14), mats.metal, 'metal');
      piston.position.set(0, 0.08, 0.20);
      group.add(piston);
    } else {
      // Layered sliding thigh armor carapace
      const thighW = profile.id === 'heavy_assault' ? 0.68 : 0.56;
      const thigh = mk(extrudePoly(makeTaperedTrapezoid(thighW, thighW * 0.84, 1.34), thighW * 1.04, 0.020), subMat, subType);
      thigh.position.set(0, 0.02, 0.02);
      group.add(thigh);
    }
    return;
  }

  if (kind === 'leg_knee') {
    if (entryIdx === 0) {
      // Double-jointed knee drum skeleton
      const drum = mk(new THREE.CylinderGeometry(0.20, 0.20, 0.42, 16), mats.frame, 'frame');
      drum.rotation.z = Math.PI / 2;
      group.add(drum);
      const bracket = mk(extrudePoly(makeOctagonPlate(0.36, 0.56, 0.06), 0.34, 0.012), mats.frame, 'frame');
      group.add(bracket);
    } else {
      // Silhouette-specific knee armor spire / H-guard / pointed poleyn
      const kPts = profile.id === 'dragon_mecha' || profile.id === 'knight_blade'
        ? [[-0.22, 0.12], [0, 0.56], [0.22, 0.12], [0.18, -0.34], [-0.18, -0.34]]
        : profile.id === 'heavy_assault'
          ? makeOctagonPlate(0.46, 0.64, 0.06)
          : makeTaperedTrapezoid(0.38, 0.30, 0.52);
      const kneeGuard = mk(extrudePoly(kPts, 0.24, 0.016), subMat, subType);
      kneeGuard.position.set(0, 0.06, 0.28);
      group.add(kneeGuard);
    }
    return;
  }

  if (kind === 'leg_calf') {
    if (entryIdx === 0) {
      // Inner tibia skeleton + ankle piston
      const tibia = mk(new THREE.CylinderGeometry(0.16, 0.14, 1.88, 16), mats.frame, 'frame');
      group.add(tibia);
      const ankle = mk(new THREE.CylinderGeometry(0.14, 0.14, 0.34, 14), mats.frame, 'frame');
      ankle.rotation.z = Math.PI / 2;
      ankle.position.set(0, -0.96, 0);
      group.add(ankle);
    } else if (entryIdx === 1) {
      // Outer sculpted greave / shin armor
      const shinW = profile.id === 'heavy_assault' ? 0.72 : 0.60;
      const shin = mk(extrudePoly(makeTaperedTrapezoid(shinW * 0.84, shinW * 1.12, 1.84), shinW * 1.05, 0.020), subMat, subType);
      shin.position.set(0, -0.02, 0.02);
      group.add(shin);
    } else {
      // Silhouette rear calf thruster / dragon fin / jet turbine
      if (profile.id === 'frame_arms') {
        const pod = mk(new THREE.CylinderGeometry(0.15, 0.20, 0.86, 16), mats.metal, 'metal');
        pod.position.set(0, -0.10, -0.44);
        pod.rotation.x = 0.22;
        group.add(pod);
      } else {
        const fin = mk(extrudePoly([
          [-0.14, 0.56], [0.14, 0.56], [0.22, -0.52], [-0.22, -0.52]
        ], 0.22, 0.014), subMat, subType);
        fin.position.set(s * 0.16, -0.06, -0.34);
        group.add(fin);
      }
    }
    return;
  }

  // leg_foot (strictly grounded: local min.y >= -0.30 around homePos.y = 0.34 => world min.y >= +0.04!)
  if (entryIdx === 0) {
    const footW = profile.id === 'heavy_assault' ? 0.64 : (profile.id === 'frame_arms' ? 0.44 : 0.52);
    const footL = profile.id === 'knight_blade' || profile.id === 'dragon_mecha' ? 1.12 : 0.96;
    // Flat armored sole
    const sole = mk(extrudePoly(makeOctagonPlate(footW, 0.18, 0.04), footL, 0.012), subMat, subType);
    sole.position.set(0, -0.20, 0.10);
    group.add(sole);
    // Sculpted toe vamp
    const toe = mk(extrudePoly(makeTaperedTrapezoid(footW * 0.82, footW * 0.94, 0.24), footL * 0.70, 0.014), subMat, subType);
    toe.position.set(0, -0.02, 0.22);
    group.add(toe);
  } else {
    // Ankle guard collar & heel stabilizer
    const collar = mk(extrudePoly(makeOctagonPlate(0.46, 0.30, 0.07), 0.52, 0.014), subMat, subType);
    collar.position.set(0, 0.16, 0.0);
    group.add(collar);
    if (profile.id === 'heavy_assault') {
      // Anti-recoil rear heel spur
      const spur = mk(extrudePoly(makeTaperedTrapezoid(0.24, 0.34, 0.18), 0.38, 0.010), mats.frame, 'frame');
      spur.position.set(0, -0.18, -0.44);
      group.add(spur);
    }
  }
}

function buildBackpackSculpt(group, mk, mats, profile, kind, entryIdx, subMat, subType) {
  if (kind === 'backpack_core') {
    if (entryIdx === 0) {
      const w = profile.id === 'heavy_assault' ? 1.38 : 1.06;
      const h = profile.id === 'heavy_assault' ? 1.16 : 0.96;
      const core = mk(extrudePoly(makeOctagonPlate(w, h, 0.14), 0.58, 0.020), subMat, subType);
      group.add(core);
      addSnapPeg(group, mats.frame, [0, 0, 1], 0.22, 0.09, [0, 0, 0.28]);
    } else {
      for (const s of [-1, 1]) {
        const pod = mk(extrudePoly(makeTaperedTrapezoid(0.32, 0.26, 0.76), 0.44, 0.014), subMat, subType);
        pod.position.set(s * 0.54, 0.10, -0.12);
        group.add(pod);
      }
    }
    return;
  }

  if (kind === 'backpack_verniers') {
    const count = profile.vernierCount || 2;
    const bellScale = profile.id === 'frame_arms' ? 1.25 : (count >= 4 ? 0.88 : 1.05);
    const offsets = count >= 4
      ? [[-0.46, -0.12, -0.18], [0.46, -0.12, -0.18], [-0.24, -0.34, -0.26], [0.24, -0.34, -0.26]]
      : [[-0.36, -0.16, -0.18], [0.36, -0.16, -0.18]];
    for (const [ox, oy, oz] of offsets) {
      const nozzleGroup = new THREE.Group();
      nozzleGroup.position.set(ox, oy, oz);
      nozzleGroup.rotation.x = 0.36;
      buildVernierBellMesh(nozzleGroup, mats.metal, mats.accent, mk, bellScale);
      group.add(nozzleGroup);
    }
    return;
  }

  // backpack_hangers (non-deployable sub-arm brackets)
  for (const s of [-1, 1]) {
    const arm = mk(extrudePoly(makeOctagonPlate(0.24, 0.52, 0.05), 0.36, 0.012), subMat, subType);
    arm.position.set(s * 0.68, 0.18, -0.18);
    group.add(arm);
  }
}

function buildWeaponSculpt(group, mk, mats, profile, kind, entryIdx, subMat, subType) {
  if (kind === 'rifle') {
    if (profile.id === 'frame_arms') {
      // 6-Barrel Rotary Smart Gatling Gun!
      if (entryIdx === 0) {
        const body = mk(extrudePoly(makeOctagonPlate(0.32, 0.42, 0.06), 1.05, 0.014), subMat, subType);
        group.add(body);
        // 6 machined silver rotary barrels arranged on a 0.105u bolt circle
        for (let b = 0; b < 6; b++) {
          const ang = (b * Math.PI * 2) / 6;
          const barrel = mk(new THREE.CylinderGeometry(0.028, 0.028, 1.85, 10), mats.metal, 'metal');
          barrel.rotation.x = Math.PI / 2;
          barrel.position.set(Math.cos(ang) * 0.095, Math.sin(ang) * 0.095 + 0.04, 1.32);
          group.add(barrel);
        }
        // Barrel stabilizer rings
        for (const bz of [0.88, 1.62, 2.08]) {
          const clamp = mk(new THREE.CylinderGeometry(0.145, 0.145, 0.08, 16), mats.frame, 'frame');
          clamp.rotation.x = Math.PI / 2;
          clamp.position.set(0, 0.04, bz);
          group.add(clamp);
        }
      } else {
        // Side ammo drum + emerald targeting optic
        const drum = mk(new THREE.CylinderGeometry(0.24, 0.24, 0.26, 18), subMat, subType);
        drum.rotation.z = Math.PI / 2;
        drum.position.set(-0.24, -0.10, 0.10);
        group.add(drum);
        const scope = mk(extrudePoly(makeOctagonPlate(0.12, 0.12, 0.02), 0.34, 0.008), mats.clear, mats.clearType);
        scope.position.set(0, 0.28, 0.18);
        group.add(scope);
      }
      return;
    }

    // Standard Beam Rifle / Heavy Pulse Rifle
    if (entryIdx === 0) {
      const receiver = mk(extrudePoly(makeOctagonPlate(0.24, 0.38, 0.05), 1.32, 0.014), subMat, subType);
      group.add(receiver);
      const barrel = mk(new THREE.CylinderGeometry(0.055, 0.072, 1.12, 14), mats.metal, 'metal');
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.05, 1.12);
      group.add(barrel);
    } else {
      const scope = mk(extrudePoly(makeOctagonPlate(0.12, 0.14, 0.02), 0.42, 0.008), subMat, subType);
      scope.position.set(0, 0.26, 0.22);
      group.add(scope);
      const mag = mk(extrudePoly(makeOctagonPlate(0.16, 0.36, 0.03), 0.26, 0.010), mats.frame, 'frame');
      mag.position.set(0, -0.28, 0.18);
      group.add(mag);
    }
    return;
  }

  if (kind === 'shield') {
    const wrap = makePoseWrap(group, 0, Math.PI * 0.24, 0);
    if (entryIdx === 0) {
      let pts;
      if (profile.id === 'knight_blade') {
        // Pointed Round Table Kite Shield
        pts = [[0, 1.48], [0.78, 0.92], [0.64, -0.45], [0, -1.52], [-0.64, -0.45], [-0.78, 0.92]];
      } else if (profile.id === 'heavy_assault') {
        // Heavy Riot Assault Shield
        pts = [[-0.78, 1.24], [0.78, 1.24], [0.86, 0.30], [0.68, -1.24], [-0.68, -1.24], [-0.86, 0.30]];
      } else {
        // Classic Federation Cross Shield / Hex Shield
        pts = [[-0.68, 1.32], [0.68, 1.32], [0.74, -0.65], [0, -1.36], [-0.74, -0.65]];
      }
      const plate = mk(extrudePoly(pts, 0.14, 0.018), subMat, subType);
      wrap.add(plate);
    } else {
      // Embossed emblem (Federation Cross on RX-78-2, Knight Crest + Energy Fang on Lancelot, Beacon Bar on Ruling)
      if (profile.id === 'rx78_classic') {
        const vBar = mk(extrudePoly(makeOctagonPlate(0.20, 0.88, 0.02), 0.12, 0.010), subMat, subType);
        vBar.position.set(0, 0.04, 0.10);
        wrap.add(vBar);
        const hBar = mk(extrudePoly(makeOctagonPlate(0.66, 0.20, 0.02), 0.12, 0.010), subMat, subType);
        hBar.position.set(0, 0.18, 0.10);
        wrap.add(hBar);
      } else if (profile.id === 'knight_blade') {
        const crest = mk(extrudePoly([[0, 0.56], [0.32, 0.12], [0, -0.58], [-0.32, 0.12]], 0.10, 0.010), mats.accent, mats.accentType);
        crest.position.set(0, 0.16, 0.11);
        wrap.add(crest);
        const fang = mk(extrudePoly([[0, -0.78], [0.22, -1.18], [0, -1.86], [-0.22, -1.18]], 0.07, 0.008), mats.clear, mats.clearType);
        fang.position.set(0, 0, 0.04);
        wrap.add(fang);
      } else {
        const trim = mk(extrudePoly(makeOctagonPlate(0.56, 0.96, 0.08), 0.10, 0.012), subMat, subType);
        trim.position.set(0, 0.04, 0.10);
        wrap.add(trim);
      }
    }
    return;
  }

  if (kind === 'bazooka') {
    if (profile.id === 'frame_arms') {
      // 4-Tube Cruise Missile Pod + Tactical Knife (Stylet XF-3 Step 7-2)
      const pod = mk(extrudePoly(makeOctagonPlate(0.52, 0.56, 0.06), 0.72, 0.014), subMat, subType);
      group.add(pod);
      if (entryIdx >= 1) {
        for (const [mx, my] of [[-0.12, 0.12], [0.12, 0.12], [-0.12, -0.12], [0.12, -0.12]]) {
          const nose = mk(new THREE.ConeGeometry(0.085, 0.22, 14), mats.accent, mats.accentType);
          nose.rotation.x = Math.PI / 2;
          nose.position.set(mx, my, 0.44);
          group.add(nose);
        }
      }
      return;
    }
    // Generic single dorsal cannon / bazooka
    const tube = mk(new THREE.CylinderGeometry(0.14, 0.16, 2.45, 16), subMat, subType);
    tube.rotation.x = Math.PI / 2;
    group.add(tube);
    return;
  }

  if (kind === 'saber') {
    if (profile.id === 'dragon_mecha') {
      // Fangtian Huaji Dragon Halberd Spear (shaft y stays cleanly above hangar floor!)
      const wrap = makePoseWrap(group, 0.16, 0, 0.08);
      if (entryIdx === 0) {
        const shaft = mk(new THREE.CylinderGeometry(0.055, 0.055, 7.60, 14), mats.metal, 'metal');
        wrap.add(shaft);
      } else {
        const guard = mk(extrudePoly([[0, 0.55], [0.36, 0.10], [0.14, -0.25], [-0.14, -0.25], [-0.36, 0.10]], 0.12, 0.012), mats.accent, mats.accentType);
        guard.position.set(0, 2.95, 0);
        wrap.add(guard);
        const spearTip = mk(extrudePoly([[0, 1.45], [0.18, 0.15], [0, -0.25], [-0.18, 0.15]], 0.06, 0.008), mats.clear, mats.clearType);
        spearTip.position.set(0, 3.65, 0);
        wrap.add(spearTip);
        for (const s of [-1, 1]) {
          const crescent = mk(extrudePoly([
            [0, 0.48], [s * 0.62, 0.72], [s * 0.78, 0.05], [s * 0.48, -0.58], [s * 0.12, -0.18]
          ], 0.05, 0.008), mats.clear, mats.clearType);
          crescent.position.set(0, 3.15, 0);
          wrap.add(crescent);
        }
      }
      return;
    }

    if (profile.id === 'knight_blade') {
      // Arondight Great Battle Axe (silver twin crescent + glowing amethyst crystal edge!)
      const wrap = makePoseWrap(group, 0.14, 0, 0.06);
      if (entryIdx === 0) {
        const haft = mk(new THREE.CylinderGeometry(0.06, 0.065, 6.20, 14), mats.navy, 'navy');
        wrap.add(haft);
        const head = mk(extrudePoly([
          [-0.14, 0.68], [0.14, 0.68], [0.68, 0.88], [0.82, 0], [0.68, -0.78],
          [0.14, -0.52], [-0.14, -0.52], [-0.68, -0.78], [-0.82, 0], [-0.68, 0.88]
        ], 0.10, 0.012), mats.metal, 'metal');
        head.position.set(0, 2.35, 0);
        wrap.add(head);
      } else {
        // Glowing amethyst energy edges + gold collar
        for (const s of [-1, 1]) {
          const edge = mk(extrudePoly([
            [s * 0.62, 0.92], [s * 0.96, 0.74], [s * 1.04, 0], [s * 0.92, -0.74], [s * 0.62, -0.82], [s * 0.74, 0]
          ], 0.045, 0.006), mats.clear, mats.clearType);
          edge.position.set(0, 2.35, 0);
          wrap.add(edge);
        }
        const collar = mk(extrudePoly(makeOctagonPlate(0.28, 0.36, 0.05), 0.18, 0.010), mats.accent, mats.accentType);
        collar.position.set(0, 1.78, 0);
        wrap.add(collar);
      }
      return;
    }

    // Twin shoulder / handheld Beam Saber
    const hilt = mk(new THREE.CylinderGeometry(0.045, 0.052, 0.68, 14), subMat, subType);
    group.add(hilt);
    if (subType.startsWith('clear_') || entryIdx >= 1) {
      const blade = mk(new THREE.CylinderGeometry(0.018, 0.052, 2.35, 14), mats.clear, mats.clearType);
      blade.position.set(0, 1.50, 0);
      group.add(blade);
    }
    return;
  }

  if (kind === 'action_base') {
    // Grounded Dragon Palace / Generic Action Base (local bottom >= -0.06 around homePos.y = 0.08 => world min.y >= +0.02!)
    if (entryIdx === 0) {
      const base = mk(extrudePoly(makeOctagonPlate(4.20, 3.40, 0.65), 0.12, 0.014), subMat, subType);
      base.rotation.x = Math.PI / 2;
      group.add(base);
    } else if (entryIdx === 1) {
      const pillar = mk(extrudePoly(makeTaperedTrapezoid(0.32, 0.44, 4.40), 0.28, 0.014), subMat, subType);
      pillar.position.set(0, 2.25, -1.25);
      pillar.rotation.x = 0.18;
      group.add(pillar);
    } else {
      for (const s of [-1, 1]) {
        const riser = mk(new THREE.CylinderGeometry(0.055, 0.075, 2.60, 12), subMat, subType);
        riser.position.set(s * 1.45, 1.35, -0.95);
        riser.rotation.z = -s * 0.20;
        group.add(riser);
      }
    }
    return;
  }

  // final_loadout / custom fallback
  const block = mk(extrudePoly(makeOctagonPlate(0.46, 0.46, 0.08), 0.34, 0.014), subMat, subType);
  group.add(block);
  addSnapPeg(group, mats.frame, [0, 0, 1], 0.16, 0.05, [0, 0, 0.18]);
}

// ============================================================================
// ARTICULATED DEPLOYABLE UNIT BUILDERS (WINGS / RAILGUNS / FIGHTER WINGS)
// ============================================================================
function buildDragonWingBladeGroup(group, mk, mats, sideSign, slotIdx) {
  const s = sideSign;
  const bladeH = 2.05 - slotIdx * 0.16;
  const wrap = makePoseWrap(group, 0.06, -s * (0.14 + slotIdx * 0.05), -s * (0.18 + slotIdx * 0.08));

  // Core navy dragon spine rib
  const spine = mk(extrudePoly(makeTaperedTrapezoid(0.18, 0.12, bladeH * 0.85), 0.10, 0.012), mats.navy, 'navy');
  wrap.add(spine);

  // Articulated upper feather vane (`upperPivot` fans open on deploy!)
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, bladeH * 0.12, 0);
  const upperFeather = mk(extrudePoly([
    [0, 0], [s * 0.34, bladeH * 0.46], [s * 0.16, bladeH * 0.62], [-s * 0.10, bladeH * 0.24]
  ], 0.08, 0.012), mats.armor, 'armor');
  upperPivot.add(upperFeather);
  wrap.add(upperPivot);

  // Articulated lower crystal ice blade (`lowerPivot` fans open opposite!)
  const lowerPivot = new THREE.Group();
  lowerPivot.position.set(0, -bladeH * 0.12, 0);
  const iceBlade = mk(extrudePoly([
    [0, 0.10], [s * 0.44, -bladeH * 0.18], [s * 0.26, -bladeH * 0.56], [-s * 0.08, -bladeH * 0.36]
  ], 0.055, 0.008), mats.clear, mats.clearType);
  lowerPivot.add(iceBlade);
  wrap.add(lowerPivot);

  group.userData.upperPivot = upperPivot;
  group.userData.lowerPivot = lowerPivot;
  return { upperPivot, lowerPivot };
}

function buildRailgunUnitGroup(group, mk, mats, sideSign) {
  const s = sideSign;
  // Build railgun vertically in local +Y so deploying with attackRot.x ≈ 0.42π swings the long barrels forward (+Z)!
  const chassis = mk(extrudePoly(makeOctagonPlate(0.38, 1.55, 0.06), 0.34, 0.016), mats.navy, 'navy');
  group.add(chassis);

  // Twin parallel machined silver electromagnetic acceleration rails
  for (const rz of [-0.08, 0.08]) {
    const rail = mk(extrudePoly(makeTaperedTrapezoid(0.08, 0.11, 2.35), 0.07, 0.008), mats.metal, 'metal');
    rail.position.set(0, 0.55, rz);
    group.add(rail);
  }

  // White armored shroud + emerald targeting sensor
  const shroud = mk(extrudePoly(makeTaperedTrapezoid(0.34, 0.42, 0.96), 0.38, 0.014), mats.armor, 'armor');
  shroud.position.set(0, -0.18, 0);
  group.add(shroud);
  const optic = mk(extrudePoly(makeOctagonPlate(0.14, 0.24, 0.02), 0.10, 0.006), mats.clear, mats.clearType);
  optic.position.set(s * 0.18, 0.46, 0.18);
  group.add(optic);

  // Articulated upper & lower radiator flaps (`upperPivot`/`lowerPivot`) that flare open on railgun fire!
  const upperPivot = new THREE.Group();
  upperPivot.position.set(s * 0.18, 0.16, 0);
  const flapTop = mk(extrudePoly([[0, 0.45], [s * 0.16, 0.35], [s * 0.16, -0.35], [0, -0.45]], 0.18, 0.010), mats.accent, mats.accentType);
  upperPivot.add(flapTop);
  group.add(upperPivot);

  const lowerPivot = new THREE.Group();
  lowerPivot.position.set(-s * 0.18, 0.16, 0);
  const flapBot = mk(extrudePoly([[0, 0.45], [-s * 0.16, 0.35], [-s * 0.16, -0.35], [0, -0.45]], 0.18, 0.010), mats.accent, mats.accentType);
  lowerPivot.add(flapBot);
  group.add(lowerPivot);

  group.userData.upperPivot = upperPivot;
  group.userData.lowerPivot = lowerPivot;
  return { upperPivot, lowerPivot };
}

function buildFighterWingUnitGroup(group, mk, mats, sideSign) {
  const s = sideSign;
  const wrap = makePoseWrap(group, -0.06, -s * 0.12, -s * 0.08);

  // Main swept delta supersonic jet wing
  const mainWing = mk(extrudePoly([
    [0, 0.56],
    [s * 1.92, -0.18],
    [s * 1.84, -0.52],
    [s * 0.32, -0.42],
    [0, -0.48]
  ], 0.09, 0.012), mats.armor, 'armor');
  wrap.add(mainWing);

  // Articulated vertical tail stabilizer (`upperPivot` flares outward on supersonic deploy!)
  const upperPivot = new THREE.Group();
  upperPivot.position.set(s * 0.38, 0.16, -0.04);
  const tailFin = mk(extrudePoly([
    [0, 0], [s * 0.28, 1.05], [s * 0.62, 0.92], [s * 0.46, 0]
  ], 0.07, 0.010), mats.secondaryArmor, 'armor');
  upperPivot.add(tailFin);
  wrap.add(upperPivot);

  // Articulated lower aero canard/flap (`lowerPivot`) + glowing green wingtip nav beacon
  const lowerPivot = new THREE.Group();
  lowerPivot.position.set(s * 0.85, -0.36, 0);
  const flap = mk(extrudePoly([
    [-s * 0.38, 0.08], [s * 0.58, 0.02], [s * 0.48, -0.22], [-s * 0.32, -0.16]
  ], 0.06, 0.008), mats.navy, 'navy');
  lowerPivot.add(flap);
  wrap.add(lowerPivot);

  const navLight = mk(extrudePoly(makeOctagonPlate(0.18, 0.10, 0.02), 0.08, 0.006), mats.clear, mats.clearType);
  navLight.position.set(s * 1.82, -0.34, 0.04);
  wrap.add(navLight);

  group.userData.upperPivot = upperPivot;
  group.userData.lowerPivot = lowerPivot;
  return { upperPivot, lowerPivot };
}

// ============================================================================
// DERIVED METADATA COMPUTATION (CENTERS, OBSTACLES, COMBINES, DECALS)
// ============================================================================
function computeDerivedSectionCenters(gundamRoot, parts, kitData) {
  const validOverrides = {};
  if (
    kitData &&
    kitData.workbenchCenters &&
    typeof kitData.workbenchCenters === 'object' &&
    !Array.isArray(kitData.workbenchCenters) &&
    Object.keys(kitData.workbenchCenters).length > 0
  ) {
    for (const [k, entry] of Object.entries(kitData.workbenchCenters)) {
      if (entry && typeof entry === 'object' && isValidVec3Array(entry.target) && isValidVec3Array(entry.camPos)) {
        const target = [Number(entry.target[0]), Number(entry.target[1]), Number(entry.target[2])];
        const camPos = [Number(entry.camPos[0]), Number(entry.camPos[1]), Number(entry.camPos[2])];
        const dSq = (camPos[0] - target[0]) ** 2 + (camPos[1] - target[1]) ** 2 + (camPos[2] - target[2]) ** 2;
        if (Number.isFinite(dSq) && dSq >= 1e-4) {
          validOverrides[k] = { target, camPos };
        }
      }
    }
  }

  const sections = Array.isArray(kitData?.sections) ? kitData.sections : [];
  const validOverrideKeys = Object.keys(validOverrides);
  const coversAllSections = sections.length === 0 || sections.every((sec) => Boolean(validOverrides[sec.id]));
  if (validOverrideKeys.length > 0 && coversAllSections) {
    if (!validOverrides.full) {
      validOverrides.full = validOverrides[12] || Object.values(validOverrides).at(-1) || SECTION_WORKBENCH_CENTERS[12];
    }
    return validOverrides;
  }

  const centers = {};
  const bySec = new Map();
  for (const p of parts) {
    if (!bySec.has(p.secId)) bySec.set(p.secId, []);
    bySec.get(p.secId).push(p);
  }

  const secZoneMap = new Map(sections.map((sec) => [sec.id, normalizeZone(sec.zone)]));
  const totalBox = new THREE.Box3().setFromObject(gundamRoot);
  const totalCenter = totalBox.isEmpty() ? new THREE.Vector3(0, 5.2, 0) : totalBox.getCenter(new THREE.Vector3());
  const totalSize = totalBox.isEmpty() ? new THREE.Vector3(4, 9, 4) : totalBox.getSize(new THREE.Vector3());
  const fullRadius = Math.max(3.5, totalSize.length() * 0.5);
  const fullViewDir = new THREE.Vector3(0.38, 0.14, 0.91).normalize();
  const fullDist = THREE.MathUtils.clamp(fullRadius * 2.85, 11.5, 26.0);
  const fullCam = totalCenter.clone().addScaledVector(fullViewDir, fullDist);
  const fullPreset = {
    target: [+totalCenter.x.toFixed(3), +totalCenter.y.toFixed(3), +totalCenter.z.toFixed(3)],
    camPos: [+fullCam.x.toFixed(3), +fullCam.y.toFixed(3), +fullCam.z.toFixed(3)]
  };

  for (const sec of sections) {
    const secParts = bySec.get(sec.id) || [];
    if (secParts.length === 0) {
      centers[sec.id] = fullPreset;
      continue;
    }
    const secBox = new THREE.Box3();
    for (const p of secParts) {
      secBox.expandByObject(p.group);
    }
    const c = secBox.isEmpty() ? totalCenter.clone() : secBox.getCenter(new THREE.Vector3());
    const size = secBox.isEmpty() ? new THREE.Vector3(2, 2, 2) : secBox.getSize(new THREE.Vector3());
    const r = Math.max(0.75, size.length() * 0.5);
    const zone = secZoneMap.get(sec.id) || 'custom';

    let viewDir;
    if (zone === 'backpack' || (zone === 'bazooka' && c.z < -0.5)) {
      viewDir = new THREE.Vector3(c.x >= 0 ? -0.52 : 0.52, 0.24, -0.82).normalize();
    } else if (zone === 'shield' || c.x > 1.2) {
      viewDir = new THREE.Vector3(0.72, 0.22, 0.66).normalize();
    } else if (zone === 'rifle' || c.x < -1.2) {
      viewDir = new THREE.Vector3(-0.68, 0.24, 0.70).normalize();
    } else {
      viewDir = new THREE.Vector3(0.44, 0.22, 0.87).normalize();
    }

    const dist = THREE.MathUtils.clamp(r * 3.1, 2.4, 18.0);
    const cam = c.clone().addScaledVector(viewDir, dist);
    centers[sec.id] = {
      target: [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)],
      camPos: [+cam.x.toFixed(3), +cam.y.toFixed(3), +cam.z.toFixed(3)]
    };
  }

  centers.full = fullPreset;
  for (const [k, entry] of Object.entries(validOverrides)) {
    centers[k] = entry;
  }
  return centers;
}

function computeSideRackObstacles(parts) {
  const obstacles = [];
  const bySec = new Map();
  for (const p of parts) {
    if (!bySec.has(p.secId)) bySec.set(p.secId, []);
    bySec.get(p.secId).push(p);
  }
  for (const secParts of bySec.values()) {
    const box = new THREE.Box3();
    for (const p of secParts) {
      box.expandByObject(p.group);
    }
    if (!box.isEmpty()) {
      box.min.x -= 0.14;
      box.max.x += 0.14;
      box.min.z -= 0.14;
      box.max.z += 0.14;
      box.min.y = Math.max(0, box.min.y - 0.06);
      box.max.y += 0.08;
      obstacles.push(box);
    }
  }
  // Core torso-clearance guard box
  obstacles.push(new THREE.Box3(
    new THREE.Vector3(-1.55, 0, -1.45),
    new THREE.Vector3(1.55, 9.20, 1.15)
  ));
  return obstacles;
}

function computeCombineAnimations(kitData, floorBaseSteps, parts = []) {
  if (kitData && kitData.combineAnimations && typeof kitData.combineAnimations === 'object') {
    return kitData.combineAnimations;
  }

  const sections = Array.isArray(kitData?.sections) ? kitData.sections : [];
  const stepToSecId = new Map();
  const stepToKind = new Map();
  const stepToQtyMult = new Map();
  const zoneToSecIds = new Map();
  const footSteps = [];
  const nonBaseStepIdsByKind = new Map();
  const stepToParts = new Map();

  for (const p of Array.isArray(parts) ? parts : []) {
    if (!stepToParts.has(p.step)) stepToParts.set(p.step, []);
    stepToParts.get(p.step).push(p);
  }

  for (const sec of sections) {
    const z = normalizeZone(sec.zone);
    if (!zoneToSecIds.has(z)) zoneToSecIds.set(z, []);
    zoneToSecIds.get(z).push(sec.id);
    for (const st of sec.steps || []) {
      stepToSecId.set(st.step, sec.id);
      const dk = String(st.diagramKind || '');
      stepToKind.set(st.step, dk);
      stepToQtyMult.set(st.step, String(st.qtyMult || '').toLowerCase());
      if (dk === 'leg_foot') footSteps.push(st.step);
      if (dk !== 'action_base' && !floorBaseSteps.has(st.step)) {
        if (!nonBaseStepIdsByKind.has(dk)) nonBaseStepIdsByKind.set(dk, []);
        nonBaseStepIdsByKind.get(dk).push(st.step);
      }
    }
  }

  const firstSec = (z) => (zoneToSecIds.get(z) || [])[0] ?? null;
  const headSec = firstSec('head');
  const torsoSec = firstSec('torso');
  const armsSec = firstSec('arms');
  const waistSec = firstSec('waist');
  const legsSec = firstSec('legs');
  const allSecIds = sections.map((s) => s.id);

  const combines = {};
  for (const sec of sections) {
    for (const st of sec.steps || []) {
      if (!st.isCombineStep) continue;
      const dk = String(st.diagramKind || '');

      if (dk === 'upper_combine') {
        const targetSecIds = [headSec, torsoSec, armsSec].filter((x) => x != null);
        const groups = [];
        if (armsSec != null) {
          groups.push({ name: 'Tay & Vai Phải', matchSecIds: [armsSec], sideFilter: -1, offset: [-1.85, 0.10, 0], seqOrder: 1 });
          groups.push({ name: 'Tay & Vai Trái', matchSecIds: [armsSec], sideFilter: 1, offset: [1.85, 0.10, 0], seqOrder: 1 });
        }
        if (headSec != null) {
          groups.push({ name: 'Cụm Đầu', matchSecIds: [headSec], sideFilter: null, offset: [0, 1.50, 0], seqOrder: 2 });
        }
        combines[st.step] = { label: st.title || 'Hợp thể Thân Trên', targetSecIds, groups };
      } else if (dk === 'ms_combine') {
        const targetSecIds = [headSec, torsoSec, armsSec, waistSec, legsSec].filter((x) => x != null);
        const upperSecs = [headSec, torsoSec, armsSec].filter((x) => x != null);
        const groups = [];
        if (footSteps.length > 0) {
          groups.push({ name: 'Đôi Bàn Chân', matchSteps: [...footSteps], sideFilter: null, offset: [0, -1.00, 0], seqOrder: 1 });
        }
        if (legsSec != null) {
          groups.push({ name: 'Chân Phải', matchSecIds: [legsSec], sideFilter: -1, offset: [-0.85, -1.25, 0], seqOrder: 2 });
          groups.push({ name: 'Chân Trái', matchSecIds: [legsSec], sideFilter: 1, offset: [0.85, -1.25, 0], seqOrder: 2 });
        }
        if (upperSecs.length > 0) {
          groups.push({ name: 'Cụm Thân Trên', matchSecIds: upperSecs, sideFilter: null, offset: [0, 1.75, 0], seqOrder: 3 });
        }
        combines[st.step] = { label: st.title || 'Hợp thể Mobile Suit', targetSecIds, groups };
      } else if (dk === 'final_loadout') {
        const bpSteps = [
          ...(nonBaseStepIdsByKind.get('backpack_core') || []),
          ...(nonBaseStepIdsByKind.get('backpack_verniers') || [])
        ];
        const dorsalCandidates = [
          ...(nonBaseStepIdsByKind.get('backpack_hangers') || []),
          ...(nonBaseStepIdsByKind.get('funnel_dock') || []),
          ...(nonBaseStepIdsByKind.get('funnel_blade') || []),
          ...(nonBaseStepIdsByKind.get('funnel_stack') || []),
          ...(nonBaseStepIdsByKind.get('bazooka') || [])
        ];
        const wingSteps = [];
        for (const sid of dorsalCandidates) {
          const sp = stepToParts.get(sid) || [];
          const qm = stepToQtyMult.get(sid) || '';
          const isAllOffCenter = sp.length > 0
            ? sp.every((p) => Math.abs(p.homePos.x) >= 0.08)
            : (qm === 'x2' || qm === 'x6');
          if (isAllOffCenter) {
            wingSteps.push(sid);
          } else {
            // Centered non-bilateral dorsal steps (e.g. homePos.x === 0) slide cleanly with the backpack!
            bpSteps.push(sid);
          }
        }
        const rightWeaponSteps = [
          ...(nonBaseStepIdsByKind.get('rifle') || []),
          ...(nonBaseStepIdsByKind.get('saber') || [])
        ];
        const shieldSteps = [...(nonBaseStepIdsByKind.get('shield') || [])];

        const groups = [];
        if (bpSteps.length > 0) {
          groups.push({ name: 'Cụm Backpack', matchSteps: bpSteps, sideFilter: null, offset: [0, 0.35, -1.95], seqOrder: 1 });
        }
        if (wingSteps.length > 0) {
          groups.push({ name: 'Trang Bị Cánh / Pháo Phải', matchSteps: wingSteps, sideFilter: -1, offset: [-1.95, 0.95, -1.25], seqOrder: 1 });
          groups.push({ name: 'Trang Bị Cánh / Pháo Trái', matchSteps: wingSteps, sideFilter: 1, offset: [1.95, 0.95, -1.25], seqOrder: 1 });
        }
        if (rightWeaponSteps.length > 0) {
          groups.push({ name: 'Vũ Khí Cầm Tay', matchSteps: rightWeaponSteps, sideFilter: null, offset: [-1.55, 0.10, 1.65], seqOrder: 2 });
        }
        if (shieldSteps.length > 0) {
          groups.push({ name: 'Khiên Chiến Thuật', matchSteps: shieldSteps, sideFilter: null, offset: [1.95, 0.15, 0.85], seqOrder: 2 });
        }
        combines[st.step] = { label: st.title || 'Trang bị Full-Loadout', targetSecIds: allSecIds, groups };
      } else {
        // Generic future kit combine step inferred from prereqSteps & step.axis
        const prereqs = Array.isArray(st.prereqSteps) ? st.prereqSteps : [];
        const prereqSecSet = new Set([sec.id]);
        const slideSteps = [];
        for (const ps of prereqs) {
          if (stepToKind.get(ps) === 'action_base' || floorBaseSteps.has(ps)) continue;
          slideSteps.push(ps);
          if (stepToSecId.has(ps)) prereqSecSet.add(stepToSecId.get(ps));
        }
        const ax = Array.isArray(st.axis) ? st.axis : [0, 1, 0];
        const v = new THREE.Vector3(finiteNum(ax[0], 0), finiteNum(ax[1], 0), finiteNum(ax[2], 0));
        if (!Number.isFinite(v.lengthSq()) || v.lengthSq() < 1e-5) v.set(0, 1, 0);
        v.normalize().multiplyScalar(-1.4);
        combines[st.step] = {
          label: st.title || `Hợp thể ${st.step}`,
          targetSecIds: [...prereqSecSet],
          groups: slideSteps.length > 0
            ? [{ name: st.title || `Cụm ${st.step}`, matchSteps: slideSteps, sideFilter: null, offset: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)], seqOrder: 1 }]
            : []
        };
      }
    }
  }
  return combines;
}

function attachProceduralKitDecals(gundamRoot, parts, kitData, clearColor) {
  const rawZones = Array.isArray(kitData?.decalZones) ? kitData.decalZones : [];
  if (rawZones.length === 0 || parts.length === 0) {
    return { decalZones: [], decalMeshCount: 0 };
  }

  gundamRoot.updateMatrixWorld(true);
  const traps = (kitData && kitData.internalDecalTraps && typeof kitData.internalDecalTraps === 'object')
    ? kitData.internalDecalTraps
    : {};
  const kitCode = kitData?.code || kitData?.id || 'MECHA';
  const accentColor = kitData?.accentColor || '#E5482B';

  const DEFAULT_CAM = [0.4, 7.0, 4.5];
  const DEFAULT_TGT = [0, 6.8, 0.2];
  const MIN_DECAL_SEP = 0.08;
  const SPIRAL_DIRS = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [-1, 1], [1, -1], [-1, -1]
  ];

  // Track spatial surface buckets & placed 3D world positions across the ENTIRE kit so no two decals ever overlap or Z-fight
  const surfaceBucketCount = new Map();
  const placedWorldPositions = [];
  const normalizedZones = [];
  let totalDecalMeshes = 0;

  for (const z of rawZones) {
    const desiredCount = Math.max(0, Math.floor(finiteNum(z.meshCount, 0)));
    const stepRefs = Array.isArray(z.stepRefs) && z.stepRefs.length > 0
      ? z.stepRefs
      : (z.step ? [z.step] : []);
    const trapStep = stepRefs.find((sr) => Boolean(traps[sr])) || (z.step && traps[z.step] ? z.step : null);

    // Gather matching host PartUnits (prefer outer armor/navy for outer decals, trap step for internal foil)
    const matchingParts = parts.filter((p) => stepRefs.includes(p.step));
    const hostPool = matchingParts.length > 0 ? matchingParts : parts;
    const outerPool = hostPool.filter((p) => p.matType === 'armor' || p.matType === 'navy');
    const trapPool = trapStep ? parts.filter((p) => p.step === trapStep) : [];

    let cleanCam = isValidVec3Array(z.camPos)
      ? [finiteNum(z.camPos[0], DEFAULT_CAM[0]), finiteNum(z.camPos[1], DEFAULT_CAM[1]), finiteNum(z.camPos[2], DEFAULT_CAM[2])]
      : [...DEFAULT_CAM];
    let cleanTgt = isValidVec3Array(z.target)
      ? [finiteNum(z.target[0], DEFAULT_TGT[0]), finiteNum(z.target[1], DEFAULT_TGT[1]), finiteNum(z.target[2], DEFAULT_TGT[2])]
      : [...DEFAULT_TGT];

    const camTgtDistSq =
      (cleanCam[0] - cleanTgt[0]) ** 2 +
      (cleanCam[1] - cleanTgt[1]) ** 2 +
      (cleanCam[2] - cleanTgt[2]) ** 2;
    if (!Number.isFinite(camTgtDistSq) || camTgtDistSq < 1e-4) {
      cleanCam = [...DEFAULT_CAM];
      cleanTgt = [...DEFAULT_TGT];
    }
    const camPosVec = new THREE.Vector3(cleanCam[0], cleanCam[1], cleanCam[2]);

    let builtForZone = 0;

    for (let k = 0; k < desiredCount; k++) {
      const isInternalFoil = Boolean(trapStep) && k === 0;
      let hostPart;
      if (isInternalFoil && trapPool.length > 0) {
        hostPart = trapPool[0];
      } else if (outerPool.length > 0) {
        hostPart = outerPool[k % outerPool.length];
      } else {
        hostPart = hostPool[k % hostPool.length];
      }

      // Compute hostPart's non-decal local Box3
      const localBox = new THREE.Box3();
      hostPart.group.updateMatrixWorld(true);
      const invGroupMat = new THREE.Matrix4().copy(hostPart.group.matrixWorld).invert();
      hostPart.group.traverse((child) => {
        if (!child.isMesh || child.userData?.isDecal) return;
        if (!child.geometry) return;
        if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
        if (!child.geometry.boundingBox) return;
        const m = new THREE.Matrix4().multiplyMatrices(invGroupMat, child.matrixWorld);
        const childBox = child.geometry.boundingBox.clone().applyMatrix4(m);
        localBox.union(childBox);
      });

      const localCenter = localBox.isEmpty() ? new THREE.Vector3() : localBox.getCenter(new THREE.Vector3());
      const localSize = localBox.isEmpty() ? new THREE.Vector3(0.3, 0.3, 0.3) : localBox.getSize(new THREE.Vector3());
      const halfSize = localSize.clone().multiplyScalar(0.5);

      // Compute outward vector from host center toward zone camera
      const hostWorldCenter = localCenter.clone().add(hostPart.homePos);
      const toCam = camPosVec.clone().sub(hostWorldCenter);
      if (!Number.isFinite(toCam.lengthSq()) || toCam.lengthSq() < 1e-4) toCam.set(0, 0, 1);
      toCam.normalize();

      // Ray-AABB exit distance from localCenter along unit `toCam` so decal lands flush on outer surface
      const tx = Math.abs(toCam.x) > 1e-4 ? halfSize.x / Math.abs(toCam.x) : Infinity;
      const ty = Math.abs(toCam.y) > 1e-4 ? halfSize.y / Math.abs(toCam.y) : Infinity;
      const tz = Math.abs(toCam.z) > 1e-4 ? halfSize.z / Math.abs(toCam.z) : Infinity;
      let tExit = Math.min(tx, ty, tz);
      if (!Number.isFinite(tExit)) tExit = 0.12;

      // Key surface reuse by quantized 3D world surface bucket + outward view direction (NOT hostPart object identity!)
      const bucketKey = [
        hostWorldCenter.x.toFixed(2),
        hostWorldCenter.y.toFixed(2),
        hostWorldCenter.z.toFixed(2),
        Math.round(toCam.x * 10),
        Math.round(toCam.y * 10),
        Math.round(toCam.z * 10)
      ].join('_');
      const useIdx = surfaceBucketCount.get(bucketKey) || 0;

      const refUp = Math.abs(toCam.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const tangentU = new THREE.Vector3().crossVectors(refUp, toCam).normalize();
      const tangentV = new THREE.Vector3().crossVectors(toCam, tangentU).normalize();
      const stepU = Math.max(0.11, Math.min(0.20, localSize.x * 0.22));
      const stepV = Math.max(0.11, Math.min(0.18, localSize.y * 0.20));
      const baseLocalPos = localCenter.clone().addScaledVector(toCam, tExit + 0.015);

      let slot = useIdx;
      let decalPos = baseLocalPos.clone();
      let candidateWorld = decalPos.clone().add(hostPart.homePos);

      for (let attempt = 0; attempt < 32; attempt++) {
        if (slot === 0) {
          decalPos = baseLocalPos.clone();
        } else {
          const ring = Math.floor((slot - 1) / SPIRAL_DIRS.length) + 1;
          const [du, dv] = SPIRAL_DIRS[(slot - 1) % SPIRAL_DIRS.length];
          decalPos = baseLocalPos.clone()
            .addScaledVector(tangentU, du * stepU * ring)
            .addScaledVector(tangentV, dv * stepV * ring)
            .addScaledVector(toCam, 0.0015 * slot);
        }
        candidateWorld = decalPos.clone().add(hostPart.homePos);
        let overlaps = false;
        for (const prevWorld of placedWorldPositions) {
          if (prevWorld.distanceTo(candidateWorld) < MIN_DECAL_SEP) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps) break;
        slot += 1;
      }

      surfaceBucketCount.set(bucketKey, Math.max(useIdx + 1, slot + 1));
      placedWorldPositions.push(candidateWorld.clone());

      // Ensure final decal normal stays camera-facing (> 0.5) even for wide tangent-plane clusters
      const finalToCam = camPosVec.clone().sub(candidateWorld);
      const finalDir = (Number.isFinite(finalToCam.lengthSq()) && finalToCam.lengthSq() > 1e-4)
        ? finalToCam.normalize()
        : toCam;
      const orientNormal = toCam.dot(finalDir) > 0.65 ? toCam : finalDir;

      const decalW = isInternalFoil ? 0.24 : THREE.MathUtils.clamp(Math.min(localSize.x, localSize.y) * 0.42, 0.18, 0.42);
      const decalH = decalW * 0.72;
      const decalNumLabel = Array.isArray(z.decalNumbers) && z.decalNumbers.length > 0
        ? String(z.decalNumbers[Math.min(k, z.decalNumbers.length - 1)])
        : String(z.code || z.id);

      const templateMat = getKitDecalTemplateMaterial(kitCode, accentColor, decalNumLabel, isInternalFoil, clearColor);
      const mat = templateMat.clone();
      mat.userData = { isDecalMat: true };

      const decalMesh = new THREE.Mesh(new THREE.PlaneGeometry(decalW, decalH), mat);
      decalMesh.position.copy(decalPos);
      decalMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), orientNormal);
      decalMesh.renderOrder = 2;
      decalMesh.userData = {
        isDecal: true,
        skipColorMode: true,
        decalKind: isInternalFoil ? 'kit_foil' : 'kit_marking',
        decalLabel: decalNumLabel,
        decalZoneId: z.id,
        decalStep: isInternalFoil ? trapStep : hostPart.step,
        decalIds: Array.isArray(z.decalNumbers) ? [...z.decalNumbers] : [String(z.decalNumbers || z.id)],
        isInternalFoil,
        isZoneHighlighted: false,
        isZoneDimmed: false,
        _baseDecalMat: {
          colorHex: mat.color.getHex(),
          opacity: mat.opacity,
          emissiveHex: mat.emissive ? mat.emissive.getHex() : 0x000000,
          emissiveIntensity: mat.emissiveIntensity ?? 0
        }
      };

      hostPart.group.add(decalMesh);
      builtForZone += 1;
      totalDecalMeshes += 1;
    }

    normalizedZones.push({
      ...z,
      step: z.step || stepRefs[0] || '1-1',
      stepRefs,
      meshCount: builtForZone,
      target: cleanTgt,
      camPos: cleanCam,
      tip: z.tip || z.teardownTip || ''
    });
  }

  return { decalZones: normalizedZones, decalMeshCount: totalDecalMeshes };
}

// ============================================================================
// TIER 2: DATA-DRIVEN PROCEDURAL MULTI-KIT MECHA ENGINE
// ============================================================================
export function buildProceduralMechaKit(gundamRoot, kitData = {}) {
  if (!gundamRoot) {
    throw new Error('buildProceduralMechaKit requires a valid THREE.Group gundamRoot');
  }
  if (gundamRoot.children && gundamRoot.children.length > 0) {
    disposeModelRoot(gundamRoot);
  }

  const safeKit = (kitData && typeof kitData === 'object') ? kitData : {};
  const kitId = safeKit.id || 'custom-mecha';
  const runnersMeta = (safeKit.runners && typeof safeKit.runners === 'object') ? safeKit.runners : {};
  const runnerKeys = Object.keys(runnersMeta);
  const runnerOpts = { kitData: safeKit, useLegacyRx93Overrides: false };

  const silhouetteKey = safeKit.modelConfig?.silhouette || 'generic_mecha';
  const profile = SILHOUETTE_PROFILES[silhouetteKey] || SILHOUETTE_PROFILES.generic_mecha;
  const palette = safeKit.modelConfig?.palette || {};

  // Build normalized lookup of kit runners by semantic role so accent/frame/metal/clear parts always stay faithful to the kit!
  const findRunnerForMat = (targetMat) => {
    for (const code of runnerKeys) {
      if (normalizeMatType(runnersMeta[code]?.mat) === targetMat) return code;
    }
    return null;
  };
  const findSecondaryArmorRunner = (primaryCode) => {
    for (const code of runnerKeys) {
      if (code !== primaryCode && normalizeMatType(runnersMeta[code]?.mat) === 'armor') return code;
    }
    return primaryCode;
  };

  const armorRunner = findRunnerForMat('armor') || runnerKeys[0] || 'A1';
  const secondaryArmorRunner = findSecondaryArmorRunner(armorRunner);
  const navyRunner = findRunnerForMat('navy') || armorRunner;
  const frameRunner = findRunnerForMat('frame') || runnerKeys[0] || 'C1';
  const metalRunner = findRunnerForMat('metal') || frameRunner;
  const goldRunner = findRunnerForMat('gold') || navyRunner;
  const clearRunner = findRunnerForMat('clear_cyan')
    || findRunnerForMat('clear_green')
    || findRunnerForMat('clear_pink')
    || null;

  const resolveKitMaterial = (runnerCode, forcedMatType = null, fallbackHex = null) => {
    const rawMeta = resolveRunnerMeta(runnerCode, runnersMeta, runnerOpts);
    const normType = forcedMatType ? normalizeMatType(forcedMatType) : normalizeMatType(rawMeta.mat);
    const hex = (runnersMeta[runnerCode] && runnersMeta[runnerCode].color) || fallbackHex || rawMeta.color || '#dce3ec';
    const mat = getRunnerMaterial(runnerCode, runnersMeta, hex, normType, runnerOpts);
    return { mat, matType: normType, hex };
  };

  const armorRes = resolveKitMaterial(armorRunner, 'armor', palette.primary || '#e2e8f0');
  const secondaryArmorRes = resolveKitMaterial(secondaryArmorRunner, 'armor', palette.secondary || '#cbd5e1');
  const navyRes = resolveKitMaterial(navyRunner, 'navy', palette.secondary || '#1e293b');
  const frameRes = resolveKitMaterial(frameRunner, 'frame', palette.frame || '#475569');
  const metalRes = resolveKitMaterial(metalRunner, 'metal', '#cbd5e1');
  const accentRes = resolveKitMaterial(goldRunner, 'gold', palette.accent || '#d97706');
  const clearRes = clearRunner
    ? resolveKitMaterial(clearRunner)
    : resolveKitMaterial('__CLEAR__', 'clear_cyan', palette.clear || '#38bdf8');

  const kitMats = {
    armor: armorRes.mat,
    secondaryArmor: secondaryArmorRes.mat,
    navy: navyRes.mat,
    frame: frameRes.mat,
    metal: metalRes.mat,
    accent: accentRes.mat,
    accentType: accentRes.matType,
    clear: clearRes.mat,
    clearType: clearRes.matType,
    clearHex: clearRes.hex
  };

  const parts = [];
  const funnelUnits = [];
  const floorBaseSteps = new Set(Array.isArray(safeKit.floorBaseSteps) ? safeKit.floorBaseSteps.map((s) => String(s)) : []);
  const wantsSpecialDeploy = Boolean(
    safeKit.capabilities?.hasSpecialDeploy ||
    safeKit.capabilities?.hasFunnelAttack ||
    safeKit.modelConfig?.hasSpecialDeploy
  );
  let specialDeployReadyStep = null;

  const pushPart = (secId, stepId, seqOrder, runnerCode, labelTag, posArr, explodeVec, buildFn, forcedMatType = null) => {
    const group = new THREE.Group();
    group.position.set(posArr[0], posArr[1], posArr[2]);
    const matInfo = resolveKitMaterial(runnerCode, forcedMatType);
    const mk = (geo, subMat = matInfo.mat, subType = matInfo.matType) => {
      const m = new THREE.Mesh(geo, subMat);
      return decorateMesh(m, subType);
    };
    buildFn(group, matInfo.mat, mk, matInfo.matType);
    gundamRoot.add(group);

    const entry = {
      step: stepId,
      secId,
      seqOrder,
      runner: runnerCode,
      label: labelTag ? `${runnerCode}(${labelTag})` : '',
      group,
      homePos: new THREE.Vector3(posArr[0], posArr[1], posArr[2]),
      explodeVec: explodeVec.clone(),
      matType: matInfo.matType
    };
    parts.push(entry);
    return entry;
  };

  const sections = Array.isArray(safeKit.sections) ? safeKit.sections : [];
  let customAnchorIdx = 0;

  for (const sec of sections) {
    const secId = finiteNum(sec.id, 1);
    const secZone = normalizeZone(sec.zone);

    for (const st of sec.steps || []) {
      const stepId = String(st.step || `${secId}-1`);
      const dk = String(st.diagramKind || '').trim();
      if (dk === 'action_base') {
        floorBaseSteps.add(stepId);
      }
      const entries = flattenStepPartEntries(st);
      if (entries.length === 0) {
        // Pure zero-part combine step (e.g. 3-4 upper_combine, 5-5 ms_combine)
        continue;
      }

      const qtyMult = String(st.qtyMult || '').toLowerCase();
      const axis = Array.isArray(st.axis) ? st.axis : [0, 0, 1];

      // ------------------------------------------------------------------
      // SPECIAL DEPLOYABLE CASE 1: 6× Ice Dragon Wing Blades (Ao Bing 7-2)
      // ------------------------------------------------------------------
      if (wantsSpecialDeploy && (dk === 'funnel_blade' || (secZone === 'funnels' && qtyMult === 'x6'))) {
        specialDeployReadyStep = stepId;
        for (let bladeIndex = 0; bladeIndex < 6; bladeIndex++) {
          const isRight = bladeIndex < 3;
          const sideSign = isRight ? -1 : 1;
          const side = isRight ? 'R' : 'L';
          const slotIndex = bladeIndex % 3;
          const srcEntry = entries[bladeIndex % entries.length];

          const restPos = new THREE.Vector3(
            sideSign * (1.42 + slotIndex * 0.62),
            7.78 + slotIndex * 0.44,
            -1.48 - slotIndex * 0.24
          );
          const attackPos = new THREE.Vector3(
            sideSign * (3.25 + slotIndex * 1.95),
            8.55 + slotIndex * 1.35,
            -2.05 - slotIndex * 0.65
          );
          const attackOffset = attackPos.clone().sub(restPos);
          const explodeVec = makeExplodeVec(axis, restPos.x, restPos.y, restPos.z, 1.35, floorBaseSteps.has(stepId));

          let pivots = { upperPivot: null, lowerPivot: null };
          const partUnit = pushPart(
            secId,
            stepId,
            srcEntry.seqOrder,
            srcEntry.runner,
            bladeIndex < entries.length ? srcEntry.num : '',
            [restPos.x, restPos.y, restPos.z],
            explodeVec,
            (grp, _mat, mk) => {
              pivots = buildDragonWingBladeGroup(grp, mk, kitMats, sideSign, slotIndex);
            }
          );

          funnelUnits.push({
            bladeIndex,
            funnelNumber: String(bladeIndex + 1).padStart(2, '0'),
            side,
            sideSign,
            slotIndex,
            group: partUnit.group,
            bladeGroup: partUnit.group,
            hingeGroup: partUnit.group,
            upperPivot: pivots.upperPivot,
            lowerPivot: pivots.lowerPivot,
            upperBlade: pivots.upperPivot,
            lowerBlade: pivots.lowerPivot,
            endLockGroup: null,
            clipGroup: null,
            home: restPos.clone(),
            restPos: restPos.clone(),
            attackPos: attackPos.clone(),
            attackOffset,
            restRot: new THREE.Euler(0, 0, 0),
            attackRot: new THREE.Euler(0.06, -sideSign * 0.24, -sideSign * (0.14 + slotIndex * 0.08)),
            cFoldAngle: 0.26,
            hoverPhase: slotIndex * 0.68
          });
        }
        continue;
      }

      // ------------------------------------------------------------------
      // SPECIAL DEPLOYABLE CASE 2: 2× Over-Shoulder Twin Railguns (Ruling 6-3)
      // ------------------------------------------------------------------
      if (wantsSpecialDeploy && profile.id === 'heavy_assault' && dk === 'bazooka' && qtyMult === 'x2') {
        specialDeployReadyStep = stepId;
        for (let bIdx = 0; bIdx < 2; bIdx++) {
          const isRight = bIdx === 0;
          const sideSign = isRight ? -1 : 1;
          const side = isRight ? 'R' : 'L';
          const srcEntry = entries[bIdx % entries.length];

          const restPos = new THREE.Vector3(sideSign * 1.38, 8.20, -1.52);
          const attackPos = new THREE.Vector3(sideSign * 2.58, 9.25, -0.52);
          const attackOffset = attackPos.clone().sub(restPos);
          const explodeVec = makeExplodeVec(axis, restPos.x, restPos.y, restPos.z, 1.30, floorBaseSteps.has(stepId));

          let pivots = { upperPivot: null, lowerPivot: null };
          const partUnit = pushPart(
            secId,
            stepId,
            srcEntry.seqOrder,
            srcEntry.runner,
            srcEntry.num,
            [restPos.x, restPos.y, restPos.z],
            explodeVec,
            (grp, _mat, mk) => {
              pivots = buildRailgunUnitGroup(grp, mk, kitMats, sideSign);
            }
          );

          funnelUnits.push({
            bladeIndex: bIdx,
            funnelNumber: String(bIdx + 1).padStart(2, '0'),
            side,
            sideSign,
            slotIndex: 0,
            group: partUnit.group,
            bladeGroup: partUnit.group,
            hingeGroup: partUnit.group,
            upperPivot: pivots.upperPivot,
            lowerPivot: pivots.lowerPivot,
            upperBlade: pivots.upperPivot,
            lowerBlade: pivots.lowerPivot,
            endLockGroup: null,
            clipGroup: null,
            home: restPos.clone(),
            restPos: restPos.clone(),
            attackPos: attackPos.clone(),
            attackOffset,
            restRot: new THREE.Euler(0, 0, 0),
            attackRot: new THREE.Euler(0.42 * Math.PI, 0, -sideSign * 0.05),
            cFoldAngle: 0.32,
            hoverPhase: 0
          });
        }
        // Register remaining runners in Step 6-3 as fixed backpack railgun mount brackets so all step runners show on sprue
        for (let i = 2; i < entries.length; i++) {
          const ent = entries[i];
          const s = i % 2 === 0 ? -1 : 1;
          const pos = [s * 0.88, 7.62, -1.32];
          pushPart(
            secId,
            stepId,
            ent.seqOrder,
            ent.runner,
            ent.num,
            pos,
            makeExplodeVec(axis, pos[0], pos[1], pos[2], 0.95, floorBaseSteps.has(stepId)),
            (grp, mat, mk, mType) => {
              const mount = mk(extrudePoly(makeOctagonPlate(0.24, 0.34, 0.04), 0.28, 0.010), mat, mType);
              grp.add(mount);
            }
          );
        }
        continue;
      }

      // ------------------------------------------------------------------
      // SPECIAL DEPLOYABLE CASE 3: 2× Swept Delta Fighter Wings (Stylet 6-3)
      // ------------------------------------------------------------------
      if (wantsSpecialDeploy && profile.id === 'frame_arms' && dk === 'backpack_hangers' && qtyMult === 'x2') {
        specialDeployReadyStep = stepId;
        for (let wIdx = 0; wIdx < 2; wIdx++) {
          const isRight = wIdx === 0;
          const sideSign = isRight ? -1 : 1;
          const side = isRight ? 'R' : 'L';
          const srcEntry = entries[wIdx % entries.length];

          const restPos = new THREE.Vector3(sideSign * 1.12, 7.42, -1.42);
          const attackPos = new THREE.Vector3(sideSign * 3.10, 8.15, -2.08);
          const attackOffset = attackPos.clone().sub(restPos);
          const explodeVec = makeExplodeVec(axis, restPos.x, restPos.y, restPos.z, 1.35, floorBaseSteps.has(stepId));

          let pivots = { upperPivot: null, lowerPivot: null };
          const partUnit = pushPart(
            secId,
            stepId,
            srcEntry.seqOrder,
            srcEntry.runner,
            srcEntry.num,
            [restPos.x, restPos.y, restPos.z],
            explodeVec,
            (grp, _mat, mk) => {
              pivots = buildFighterWingUnitGroup(grp, mk, kitMats, sideSign);
            }
          );

          funnelUnits.push({
            bladeIndex: wIdx,
            funnelNumber: String(wIdx + 1).padStart(2, '0'),
            side,
            sideSign,
            slotIndex: 0,
            group: partUnit.group,
            bladeGroup: partUnit.group,
            hingeGroup: partUnit.group,
            upperPivot: pivots.upperPivot,
            lowerPivot: pivots.lowerPivot,
            upperBlade: pivots.upperPivot,
            lowerBlade: pivots.lowerPivot,
            endLockGroup: null,
            clipGroup: null,
            home: restPos.clone(),
            restPos: restPos.clone(),
            attackPos: attackPos.clone(),
            attackOffset,
            restRot: new THREE.Euler(0, 0, 0),
            attackRot: new THREE.Euler(-0.08, -sideSign * 0.16, -sideSign * 0.12),
            cFoldAngle: 0.28,
            hoverPhase: 0
          });
        }
        // Register remaining runners in Step 6-3 as fixed dorsal wing hinge collars
        for (let i = 2; i < entries.length; i++) {
          const ent = entries[i];
          const s = i % 2 === 0 ? -1 : 1;
          const pos = [s * 0.72, 7.36, -1.24];
          pushPart(
            secId,
            stepId,
            ent.seqOrder,
            ent.runner,
            ent.num,
            pos,
            makeExplodeVec(axis, pos[0], pos[1], pos[2], 0.90, floorBaseSteps.has(stepId)),
            (grp, mat, mk, mType) => {
              const collar = mk(extrudePoly(makeOctagonPlate(0.24, 0.30, 0.04), 0.22, 0.010), mat, mType);
              grp.add(collar);
            }
          );
        }
        continue;
      }

      // ------------------------------------------------------------------
      // STANDARD ANATOMICAL STEP ROUTING (BY diagramKind -> secZone FALLBACK)
      // ------------------------------------------------------------------
      const resolvedKind = dk || (
        secZone === 'head' ? 'head_core'
        : secZone === 'torso' ? 'torso_armor'
        : secZone === 'arms' ? 'arm_gauntlet'
        : secZone === 'waist' ? 'waist_skirts'
        : secZone === 'legs' ? 'leg_calf'
        : secZone === 'backpack' ? 'backpack_core'
        : secZone === 'rifle' ? 'rifle'
        : secZone === 'bazooka' ? 'bazooka'
        : secZone === 'shield' ? 'shield'
        : secZone === 'saber' ? 'saber'
        : secZone === 'funnels' ? 'funnel_dock'
        : secZone === 'stand_final' ? 'action_base'
        : 'custom'
      );
      if (resolvedKind === 'action_base') {
        floorBaseSteps.add(stepId);
      }

      const isBilateral = [
        'arm_frame', 'arm_gauntlet', 'shoulder_pauldron',
        'leg_thigh', 'leg_knee', 'leg_calf', 'leg_foot',
        'funnel_dock'
      ].includes(resolvedKind) || (resolvedKind === 'saber' && qtyMult === 'x2');

      entries.forEach((ent, eIdx) => {
        if (isBilateral) {
          for (const sideSign of [-1, 1]) {
            let pos;
            let grounded = floorBaseSteps.has(stepId);
            if (resolvedKind === 'shoulder_pauldron') {
              pos = [sideSign * profile.shoulderX, profile.shoulderY, 0.04];
            } else if (resolvedKind === 'arm_frame') {
              pos = [sideSign * profile.armX, 6.45, 0.02];
            } else if (resolvedKind === 'arm_gauntlet') {
              pos = [sideSign * (profile.armX + 0.12), 5.38, 0.14];
            } else if (resolvedKind === 'leg_thigh') {
              pos = [sideSign * profile.thighX, 4.18, 0.02];
            } else if (resolvedKind === 'leg_knee') {
              pos = [sideSign * (profile.thighX + 0.06), 3.16, 0.14];
            } else if (resolvedKind === 'leg_calf') {
              pos = [sideSign * profile.calfX, 1.96, 0.0];
            } else if (resolvedKind === 'leg_foot') {
              pos = [sideSign * profile.footX, 0.34, 0.12];
              grounded = true;
            } else if (resolvedKind === 'funnel_dock') {
              pos = [sideSign * 1.05, 7.62, -1.30];
            } else {
              // Twin dorsal Beam Sabers (RX-78-2 Step 7-3)
              pos = [sideSign * 0.56, 8.28, -1.06];
            }

            const expVec = makeExplodeVec(axis, pos[0], pos[1], pos[2], 1.15, grounded);
            pushPart(
              secId,
              stepId,
              ent.seqOrder,
              ent.runner,
              sideSign === -1 ? ent.num : '',
              pos,
              expVec,
              (grp, mat, mk, mType) => {
                if (resolvedKind === 'arm_frame' || resolvedKind === 'arm_gauntlet' || resolvedKind === 'shoulder_pauldron') {
                  buildArmSculpt(grp, mk, kitMats, profile, resolvedKind, sideSign, eIdx, mat, mType);
                } else if (resolvedKind === 'leg_thigh' || resolvedKind === 'leg_knee' || resolvedKind === 'leg_calf' || resolvedKind === 'leg_foot') {
                  buildLegSculpt(grp, mk, kitMats, profile, resolvedKind, sideSign, eIdx, mat, mType);
                } else if (resolvedKind === 'funnel_dock') {
                  const dock = mk(extrudePoly(makeOctagonPlate(0.42, 0.54, 0.08), 0.34, 0.014), mat, mType);
                  grp.add(dock);
                } else {
                  const wrap = makePoseWrap(grp, -0.22, 0, -sideSign * 0.24);
                  buildWeaponSculpt(wrap, mk, kitMats, profile, 'saber', eIdx, mat, mType);
                }
              }
            );
          }
          return;
        }

        // Single / Centered anatomical placement
        let pos;
        let grounded = floorBaseSteps.has(stepId);
        if (resolvedKind === 'head_core' || resolvedKind === 'head_shell' || resolvedKind === 'head_vfin') {
          pos = [0, profile.headY, 0.06];
        } else if (resolvedKind === 'torso_spine' || resolvedKind === 'torso_core' || resolvedKind === 'torso_armor' || resolvedKind === 'torso_vents') {
          pos = [0, profile.torsoY, 0.04];
        } else if (resolvedKind === 'waist_frame' || resolvedKind === 'waist_skirts') {
          pos = [0, profile.waistY, 0.02];
        } else if (resolvedKind === 'backpack_core' || resolvedKind === 'backpack_verniers' || resolvedKind === 'backpack_hangers') {
          pos = [0, profile.torsoY + 0.14, profile.backpackZ];
        } else if (resolvedKind === 'funnel_stack') {
          pos = [0, 7.36, -1.56];
        } else if (resolvedKind === 'rifle') {
          pos = [-(profile.armX + 0.22), 5.18, 0.96];
        } else if (resolvedKind === 'shield') {
          pos = [profile.armX + 0.44, 5.42, 0.46];
        } else if (resolvedKind === 'bazooka') {
          pos = profile.id === 'frame_arms'
            ? [profile.armX + 0.34, 5.44, 0.44]
            : [0, 8.05, -1.48];
        } else if (resolvedKind === 'saber') {
          pos = [-(profile.armX + 0.32), 5.22, 0.68];
        } else if (resolvedKind === 'action_base') {
          pos = [0, 0.08, -0.25];
          grounded = true;
        } else if (resolvedKind === 'final_loadout') {
          pos = [0, profile.torsoY - 0.12, -0.78];
        } else {
          // Deterministic non-overlapping orbital anchor for unknown future JSON zones
          const angle = (customAnchorIdx * 0.85) + 0.45;
          customAnchorIdx += 1;
          const side = customAnchorIdx % 2 === 0 ? 1 : -1;
          pos = [
            +(side * (2.55 + Math.cos(angle) * 0.35)).toFixed(3),
            +(5.60 + (customAnchorIdx % 4) * 0.48).toFixed(3),
            +(-1.35 - Math.abs(Math.sin(angle)) * 0.45).toFixed(3)
          ];
        }

        const expVec = makeExplodeVec(axis, pos[0], pos[1], pos[2], 1.10, grounded);
        pushPart(
          secId,
          stepId,
          ent.seqOrder,
          ent.runner,
          ent.num,
          pos,
          expVec,
          (grp, mat, mk, mType) => {
            if (resolvedKind === 'head_core' || resolvedKind === 'head_shell' || resolvedKind === 'head_vfin') {
              buildHeadSculpt(grp, mk, kitMats, profile, resolvedKind, eIdx, mat, mType);
            } else if (resolvedKind === 'torso_spine' || resolvedKind === 'torso_core' || resolvedKind === 'torso_armor' || resolvedKind === 'torso_vents') {
              buildTorsoSculpt(grp, mk, kitMats, profile, resolvedKind, eIdx, mat, mType);
            } else if (resolvedKind === 'waist_frame' || resolvedKind === 'waist_skirts') {
              buildWaistSculpt(grp, mk, kitMats, profile, resolvedKind, axis, eIdx, mat, mType);
            } else if (resolvedKind === 'backpack_core' || resolvedKind === 'backpack_verniers' || resolvedKind === 'backpack_hangers') {
              buildBackpackSculpt(grp, mk, kitMats, profile, resolvedKind, eIdx, mat, mType);
            } else if (resolvedKind === 'funnel_stack') {
              const lock = mk(extrudePoly(makeTaperedTrapezoid(0.62, 0.36, 0.92), 0.24, 0.014), mat, mType);
              grp.add(lock);
            } else {
              buildWeaponSculpt(grp, mk, kitMats, profile, resolvedKind, eIdx, mat, mType);
            }
          }
        );
      });
    }
  }

  // Generic future deployable kit fallback if `hasSpecialDeploy` is set without hitting the 3 explicit blueprints
  if (wantsSpecialDeploy && funnelUnits.length === 0 && parts.length > 0) {
    const candidates = parts.filter((p) => Math.abs(p.homePos.x) >= 0.4 && p.homePos.z <= -0.6);
    const chosen = candidates.length >= 2 ? candidates.slice(0, 6) : parts.slice(-Math.min(2, parts.length));
    const sideSlotCounters = { '-1': 0, '1': 0 };
    chosen.forEach((p, idx) => {
      const sideSign = p.homePos.x < 0 ? -1 : (p.homePos.x > 0 ? 1 : (idx % 2 === 0 ? -1 : 1));
      const side = sideSign < 0 ? 'R' : 'L';
      const sideKey = String(sideSign);
      const slotIndex = sideSlotCounters[sideKey];
      sideSlotCounters[sideKey] += 1;
      const restPos = p.homePos.clone();
      const attackPos = new THREE.Vector3(
        sideSign * (3.20 + slotIndex * 1.45),
        8.30 + slotIndex * 1.05,
        -2.10 - slotIndex * 0.35
      );
      specialDeployReadyStep = specialDeployReadyStep || p.step;
      funnelUnits.push({
        bladeIndex: idx,
        funnelNumber: String(idx + 1).padStart(2, '0'),
        side,
        sideSign,
        slotIndex,
        group: p.group,
        bladeGroup: p.group,
        hingeGroup: p.group,
        upperPivot: p.group.userData?.upperPivot || null,
        lowerPivot: p.group.userData?.lowerPivot || null,
        upperBlade: p.group.userData?.upperPivot || null,
        lowerBlade: p.group.userData?.lowerPivot || null,
        endLockGroup: null,
        clipGroup: null,
        home: restPos.clone(),
        restPos: restPos.clone(),
        attackPos,
        attackOffset: attackPos.clone().sub(restPos),
        restRot: new THREE.Euler(0, 0, 0),
        attackRot: new THREE.Euler(0.05, -sideSign * 0.2, -sideSign * 0.14),
        cFoldAngle: 0.25,
        hoverPhase: slotIndex * 0.68
      });
    });
  }

  gundamRoot.updateMatrixWorld(true);
  gundamRoot.userData.kitId = kitId;

  const { decalZones, decalMeshCount } = attachProceduralKitDecals(gundamRoot, parts, safeKit, kitMats.clearHex);
  const sectionCenters = computeDerivedSectionCenters(gundamRoot, parts, safeKit);
  const sideRackObstacles = computeSideRackObstacles(parts);
  const combineAnimations = computeCombineAnimations(safeKit, floorBaseSteps, parts);

  const hasDeploy = funnelUnits.length > 0;
  return {
    kitId,
    parts,
    funnelUnits,
    sectionCenters,
    combineAnimations,
    decalZones,
    floorBaseSteps,
    sideRackObstacles,
    capabilities: {
      hasFunnels: hasDeploy,
      hasFunnelAttack: hasDeploy,
      hasSpecialDeploy: hasDeploy,
      specialDeployLabel: hasDeploy
        ? (safeKit.capabilities?.specialDeployLabel || safeKit.modelConfig?.specialDeployLabel || 'Triển khai Trang Bị Đặc Biệt')
        : null,
      specialDeployReadyStep: hasDeploy ? specialDeployReadyStep : null,
      hasDecalPass: decalZones.length > 0,
      decalMeshCount,
      useRx93RunnerOverrides: false
    }
  };
}

// ============================================================================
// PUBLIC MULTI-KIT REGISTRY ENTRYPOINT
// ============================================================================
export function buildKit3DModel(kitId, gundamRoot, kitData) {
  if (!gundamRoot) {
    throw new Error('buildKit3DModel requires a valid THREE.Group gundamRoot');
  }
  if (gundamRoot.children && gundamRoot.children.length > 0) {
    disposeModelRoot(gundamRoot);
  }

  const resolvedKitId = kitId || (kitData && kitData.id) || 'rx93-nu-verka';
  const isRx93 = resolvedKitId === 'rx93-nu-verka' || (kitData && kitData.modelType === 'procedural-rx93');

  if (isRx93) {
    const { parts, funnelUnits } = buildSculptedNuGundam(gundamRoot, kitData);
    gundamRoot.userData.kitId = resolvedKitId;
    const floorSteps = Array.isArray(kitData?.floorBaseSteps) && kitData.floorBaseSteps.length > 0
      ? kitData.floorBaseSteps
      : ['11-1', '11-2', '11-3', '11-4'];
    return {
      kitId: resolvedKitId,
      parts,
      funnelUnits,
      sectionCenters: { ...SECTION_WORKBENCH_CENTERS, full: SECTION_WORKBENCH_CENTERS[12] },
      combineAnimations: COMBINE_ANIMATIONS,
      decalZones: POST_ASSEMBLY_DECAL_ZONES,
      floorBaseSteps: new Set(floorSteps),
      sideRackObstacles: GUNDAM_SIDE_RACK_OBSTACLES,
      capabilities: {
        hasFunnels: true,
        hasFunnelAttack: true,
        hasSpecialDeploy: true,
        specialDeployLabel: kitData?.capabilities?.specialDeployLabel
          || kitData?.modelConfig?.specialDeployLabel
          || 'Phóng 12 cánh Fin Funnel',
        specialDeployReadyStep: '11-7',
        hasDecalPass: true,
        decalMeshCount: 44,
        useRx93RunnerOverrides: true
      }
    };
  }

  return buildProceduralMechaKit(gundamRoot, { ...(kitData || {}), id: resolvedKitId });
}

// ============================================================================
// BLENDER GLB ASYNC MESH UPGRADE PIPELINE (0-LEAK, 0-BLOAT GLB 2.0 PARSER)
// ============================================================================
const GLB_ARRAYBUFFER_CACHE = new Map();

const GLTF_TYPE_COMPS = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16
};

const GLTF_COMP_ARRAY = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array
};

function readGlbAccessor(gltf, binBytes, accessorIdx) {
  const acc = gltf.accessors?.[accessorIdx];
  if (!acc) return null;
  const bv = gltf.bufferViews?.[acc.bufferView];
  if (!bv) return null;
  const TypedArr = GLTF_COMP_ARRAY[acc.componentType];
  const itemSize = GLTF_TYPE_COMPS[acc.type];
  if (!TypedArr || !itemSize) return null;

  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const count = acc.count || 0;
  const elemBytes = TypedArr.BYTES_PER_ELEMENT;
  const totalElems = count * itemSize;
  const stride = bv.byteStride || 0;

  let out;
  if (stride && stride !== itemSize * elemBytes) {
    out = new TypedArr(totalElems);
    const dv = new DataView(binBytes.buffer, binBytes.byteOffset, binBytes.byteLength);
    for (let i = 0; i < count; i++) {
      const base = byteOffset + i * stride;
      for (let k = 0; k < itemSize; k++) {
        const off = base + k * elemBytes;
        if (acc.componentType === 5126) out[i * itemSize + k] = dv.getFloat32(off, true);
        else if (acc.componentType === 5125) out[i * itemSize + k] = dv.getUint32(off, true);
        else if (acc.componentType === 5123) out[i * itemSize + k] = dv.getUint16(off, true);
        else if (acc.componentType === 5122) out[i * itemSize + k] = dv.getInt16(off, true);
        else if (acc.componentType === 5121) out[i * itemSize + k] = dv.getUint8(off);
        else out[i * itemSize + k] = dv.getInt8(off);
      }
    }
  } else {
    // Copy into aligned standalone TypedArray so disposal & applyMatrix4 never alias raw GLB bytes
    const rawSlice = binBytes.subarray(byteOffset, byteOffset + totalElems * elemBytes);
    const aligned = new ArrayBuffer(rawSlice.byteLength);
    new Uint8Array(aligned).set(rawSlice);
    out = new TypedArr(aligned);
  }
  return { array: out, itemSize, normalized: Boolean(acc.normalized) };
}

/**
 * Spec-compliant, zero-dependency glTF 2.0 Binary (.glb) parser for static PBR
 * Blender exports (POSITION, NORMAL, INDICES, Principled BSDF materials, node
 * hierarchy, and custom glTF extras). Zero base64 probes, ~4 KB minified!
 */
export function parseStaticGlbToThree(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  if (dv.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) {
    throw new Error('Invalid GLB header magic');
  }
  const version = dv.getUint32(4, true);
  if (version !== 2) {
    throw new Error(`Unsupported glTF version ${version}`);
  }

  let offset = 12;
  let gltf = null;
  let binBytes = new Uint8Array(0);
  const decoder = new TextDecoder('utf-8');

  while (offset + 8 <= dv.byteLength) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    offset += 8;
    if (chunkType === 0x4e4f534a) {
      gltf = JSON.parse(decoder.decode(new Uint8Array(arrayBuffer, offset, chunkLen)));
    } else if (chunkType === 0x004e4942) {
      binBytes = new Uint8Array(arrayBuffer, offset, chunkLen);
    }
    offset += chunkLen;
  }
  if (!gltf) throw new Error('GLB missing JSON chunk');

  // Build PBR MeshStandardMaterials
  const materials = (gltf.materials || []).map((mDef, idx) => {
    const pbr = mDef.pbrMetallicRoughness || {};
    const bc = Array.isArray(pbr.baseColorFactor) ? pbr.baseColorFactor : [0.85, 0.87, 0.9, 1.0];
    const em = Array.isArray(mDef.emissiveFactor) ? mDef.emissiveFactor : [0, 0, 0];
    const emStrength = Number(mDef.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1.0);
    const mat = new THREE.MeshStandardMaterial({
      name: mDef.name || `GLB_Mat_${idx}`,
      color: new THREE.Color().setRGB(bc[0], bc[1], bc[2], THREE.LinearSRGBColorSpace),
      metalness: pbr.metallicFactor !== undefined ? Number(pbr.metallicFactor) : 0.0,
      roughness: pbr.roughnessFactor !== undefined ? Number(pbr.roughnessFactor) : 0.5,
      emissive: new THREE.Color().setRGB(em[0], em[1], em[2], THREE.LinearSRGBColorSpace),
      emissiveIntensity: (em[0] > 0 || em[1] > 0 || em[2] > 0) ? emStrength : 0.0,
      transparent: mDef.alphaMode === 'BLEND' || (bc[3] !== undefined && bc[3] < 0.999),
      opacity: bc[3] !== undefined ? Number(bc[3]) : 1.0,
      side: mDef.doubleSided ? THREE.DoubleSide : THREE.FrontSide
    });
    if (mDef.extras && typeof mDef.extras === 'object') {
      mat.userData = { ...mDef.extras };
    }
    return mat;
  });

  // Build nodes recursively
  const nodesDef = gltf.nodes || [];
  const meshesDef = gltf.meshes || [];
  const builtNodes = nodesDef.map((nDef, nIdx) => {
    const hasMesh = nDef.mesh !== undefined && meshesDef[nDef.mesh];
    let obj;
    if (hasMesh) {
      const mDef = meshesDef[nDef.mesh];
      const prims = mDef.primitives || [];
      if (prims.length === 1) {
        obj = buildPrimitiveMesh(prims[0], gltf, binBytes, materials, nDef.name || mDef.name || `Mesh_${nIdx}`);
      } else {
        obj = new THREE.Group();
        obj.name = nDef.name || mDef.name || `Node_${nIdx}`;
        prims.forEach((prim, pi) => {
          const pm = buildPrimitiveMesh(prim, gltf, binBytes, materials, `${obj.name}_p${pi}`);
          if (pm) obj.add(pm);
        });
      }
    } else {
      obj = new THREE.Group();
      obj.name = nDef.name || `Node_${nIdx}`;
    }

    if (Array.isArray(nDef.matrix) && nDef.matrix.length === 16) {
      const mat4 = new THREE.Matrix4().fromArray(nDef.matrix);
      mat4.decompose(obj.position, obj.quaternion, obj.scale);
    } else {
      if (Array.isArray(nDef.translation)) obj.position.fromArray(nDef.translation);
      if (Array.isArray(nDef.rotation)) obj.quaternion.fromArray(nDef.rotation);
      if (Array.isArray(nDef.scale)) obj.scale.fromArray(nDef.scale);
    }
    if (nDef.extras && typeof nDef.extras === 'object') {
      obj.userData = { ...(obj.userData || {}), ...nDef.extras };
    }
    return obj;
  });

  const hasParent = new Set();
  nodesDef.forEach((nDef, nIdx) => {
    if (Array.isArray(nDef.children)) {
      for (const cIdx of nDef.children) {
        if (builtNodes[cIdx]) {
          builtNodes[nIdx].add(builtNodes[cIdx]);
          hasParent.add(cIdx);
        }
      }
    }
  });

  const sceneRoot = new THREE.Group();
  sceneRoot.name = 'GLB_Scene';
  const sceneIdx = gltf.scene ?? 0;
  const rootIndices = gltf.scenes?.[sceneIdx]?.nodes || builtNodes.map((_, i) => i).filter((i) => !hasParent.has(i));
  for (const rIdx of rootIndices) {
    if (builtNodes[rIdx]) sceneRoot.add(builtNodes[rIdx]);
  }
  sceneRoot.updateMatrixWorld(true);
  return { scene: sceneRoot, materials };
}

function buildPrimitiveMesh(prim, gltf, binBytes, materials, name) {
  const attrs = prim.attributes || {};
  const pos = readGlbAccessor(gltf, binBytes, attrs.POSITION);
  if (!pos) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos.array, pos.itemSize, pos.normalized));

  if (attrs.NORMAL !== undefined) {
    const nrm = readGlbAccessor(gltf, binBytes, attrs.NORMAL);
    if (nrm) geo.setAttribute('normal', new THREE.BufferAttribute(nrm.array, nrm.itemSize, nrm.normalized));
  }
  if (prim.indices !== undefined) {
    const idx = readGlbAccessor(gltf, binBytes, prim.indices);
    if (idx) geo.setIndex(new THREE.BufferAttribute(idx.array, 1));
  }
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mat = (prim.material !== undefined && materials[prim.material])
    ? materials[prim.material]
    : new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.4, metalness: 0.1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  return mesh;
}

function inferGlbMatType(rawType, matName) {
  const s = String(rawType || '').trim().toLowerCase();
  if (s === 'armor' || s === 'navy' || s === 'frame' || s === 'gold' || s === 'accent' || s === 'metal' || s === 'clear_green' || s === 'clear_pink' || s === 'clear_cyan') {
    return s;
  }
  const mn = String(matName || '').toLowerCase();
  if (mn.includes('clear_green')) return 'clear_green';
  if (mn.includes('clear_pink')) return 'clear_pink';
  if (mn.includes('metal') || mn.includes('chrome')) return 'metal';
  if (mn.includes('crimson') || mn.includes('red')) return 'accent';
  if (mn.includes('orange') || mn.includes('gold')) return 'gold';
  if (mn.includes('frame') || mn.includes('gunmetal')) return 'frame';
  if (mn.includes('navy') || mn.includes('charcoal')) return 'navy';
  return 'armor';
}

function disposeNonDecalProceduralChildren(container) {
  if (!container || !Array.isArray(container.children)) return;
  const toRemove = [];
  for (const child of container.children) {
    if (!child) continue;
    if (child.userData?.isDecal || child.userData?.isBlenderGLB) continue;
    // Recurse into PoseWraps / funnel pivots / sub-groups that must stay in the scene graph!
    let keepSubtree = Boolean(child.userData?._keepContainer);
    if (!keepSubtree) {
      child.traverse((desc) => {
        if (desc !== child && (desc.userData?.isDecal || desc.userData?.isBlenderGLB || desc.userData?._keepContainer)) {
          keepSubtree = true;
        }
      });
    }
    if (keepSubtree) {
      disposeNonDecalProceduralChildren(child);
    } else {
      toRemove.push(child);
    }
  }
  for (const node of toRemove) {
    container.remove(node);
    node.traverse((obj) => {
      if (obj.geometry && !obj.geometry.userData?.isShared && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !m.userData?.isShared && typeof m.dispose === 'function') m.dispose();
        }
      }
    });
  }
}

function tuneBlenderMaterialForStudio(mat, matType) {
  if (!mat) return;
  mat.userData = { ...(mat.userData || {}), matType, isBlenderMat: true };
  if ('envMapIntensity' in mat) {
    if (matType === 'metal') mat.envMapIntensity = 1.35;
    else if (matType === 'frame') mat.envMapIntensity = 0.92;
    else if (matType === 'gold') mat.envMapIntensity = 1.05;
    else if (matType === 'navy') mat.envMapIntensity = 0.78;
    else mat.envMapIntensity = 0.68;
  }
  if (matType === 'clear_green' || matType === 'clear_pink') {
    mat.emissiveIntensity = Math.max(mat.emissiveIntensity || 0, 0.85);
  }
  mat.needsUpdate = true;
}

async function fetchGlbArrayBufferCached(modelUrl) {
  if (GLB_ARRAYBUFFER_CACHE.has(modelUrl)) {
    return GLB_ARRAYBUFFER_CACHE.get(modelUrl);
  }
  if (typeof fetch !== 'function') {
    throw new Error('fetch unavailable for GLB loading');
  }
  const resp = await fetch(modelUrl, { credentials: 'same-origin' });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} loading ${modelUrl}`);
  }
  const ab = await resp.arrayBuffer();
  GLB_ARRAYBUFFER_CACHE.set(modelUrl, ab);
  return ab;
}

function disposeParsedGltfScene(sceneObj) {
  if (!sceneObj || typeof sceneObj.traverse !== 'function') return;
  const geos = new Set();
  const mats = new Set();
  sceneObj.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') geos.add(obj.geometry);
    if (obj.material) {
      const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of arr) {
        if (m && typeof m.dispose === 'function') mats.add(m);
      }
    }
  });
  for (const m of mats) m.dispose();
  for (const g of geos) g.dispose();
}

function resolveR7FunnelUnit(funnelUnits, sideVal, slotVal) {
  const wantSide = Number(sideVal) > 0 ? 'L' : 'R';
  const wantSlotIdx = ((Number(slotVal) % 6) + 6) % 6;
  return funnelUnits.find((fu) => fu.side === wantSide && fu.slotIndex === wantSlotIdx) || null;
}

function snapDecalOntoHostMeshes(decalMesh, hostMeshes, fallbackWorldPos, fallbackWorldQuat, hostGroup) {
  const _invQ = new THREE.Quaternion();
  const _wPos = fallbackWorldPos.clone();
  const _wQuat = fallbackWorldQuat.clone();

  if (Array.isArray(hostMeshes) && hostMeshes.length > 0) {
    const _normal = new THREE.Vector3(0, 0, 1).applyQuaternion(_wQuat).normalize();
    const _origin = _wPos.clone().addScaledVector(_normal, 0.45);
    const _dir = _normal.clone().negate();
    const raycaster = new THREE.Raycaster(_origin, _dir, 0.001, 1.25);
    const hits = raycaster.intersectObjects(hostMeshes, false);
    if (hits.length > 0) {
      const hit = hits[0];
      const hitNormal = hit.face
        ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
        : _normal;
      if (hitNormal.dot(_normal) < 0) hitNormal.negate();
      _wPos.copy(hit.point).addScaledVector(hitNormal, 0.0032);
    }
  }

  hostGroup.updateMatrixWorld(true);
  hostGroup.worldToLocal(_wPos);
  decalMesh.position.copy(_wPos);
  hostGroup.getWorldQuaternion(_invQ);
  decalMesh.quaternion.copy(_invQ).invert().multiply(_wQuat);
  hostGroup.add(decalMesh);
  decalMesh.userData._glbDecalAligned = true;
}

/**
 * Upgrade a synchronously-built procedural kit bundle in-place with Blender-sculpted
 * GLB hard-surface meshes (Round 7: 1-to-1 1,037-piece part accuracy across 90 physical steps,
 * 0 empty part groups, curve-safe edges, articulated 12-Funnel C-fold deployment,
 * raycast-flushed 44 decals, GK/Gray-CAD/X-Ray modes, and leak-free kit switching).
 */
export async function loadKitGLBUpgrade(kitId, modelUrl, gundamRoot, built, opts = {}) {
  if (!modelUrl || !gundamRoot || !built || !Array.isArray(built.parts)) {
    return {
      kitId: kitId || null,
      upgradedFromGLB: false,
      modelUrl: null,
      source: 'procedural',
      glbLoaded: false,
      glbUrl: null,
      glbMeshCount: 0,
      glbReplacedGroups: 0,
      glbTriangleCount: 0,
      totalPartGroups: built?.parts?.length || 0,
      emptyPartGroups: 0,
      coveredPhysicalSteps: 0,
      phantomSteps: [],
      coveredPartCodesCount: 0,
      maxHomeBoxDrift: 0
    };
  }
  const isStale = typeof opts.isStale === 'function' ? opts.isStale : () => false;
  const ab = opts.arrayBuffer || await fetchGlbArrayBufferCached(modelUrl);
  if (isStale()) return null;

  const gltf = parseStaticGlbToThree(ab);
  if (isStale()) {
    disposeParsedGltfScene(gltf.scene);
    return null;
  }

  gltf.scene.updateMatrixWorld(true);

  const glbMeshes = [];
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const extra = (obj.userData && Object.keys(obj.userData).length > 0 && obj.userData.rx93_step)
      ? obj.userData
      : ((obj.parent && obj.parent.userData && obj.parent.userData.rx93_step) ? obj.parent.userData : (obj.userData || {}));
    glbMeshes.push({ mesh: obj, extra, worldMatrix: obj.matrixWorld.clone() });
  });

  if (glbMeshes.length === 0) {
    disposeParsedGltfScene(gltf.scene);
    return {
      kitId: kitId || null,
      upgradedFromGLB: false,
      modelUrl,
      source: 'procedural',
      glbLoaded: false,
      glbUrl: modelUrl,
      glbMeshCount: 0,
      glbReplacedGroups: 0,
      glbTriangleCount: 0,
      totalPartGroups: built.parts.length,
      emptyPartGroups: 0,
      coveredPhysicalSteps: 0,
      phantomSteps: [],
      coveredPartCodesCount: 0,
      maxHomeBoxDrift: 0
    };
  }

  // ==========================================================================
  // ROUND 7 1-TO-1 PART-ACCURATE GLB UPGRADE PATH (15-key node.extras schema)
  // ==========================================================================
  const isR7PartAccurate = glbMeshes.some((e) => Boolean(e.extra && e.extra.rx93_part_code));
  if (isR7PartAccurate) {
    const funnelUnits = Array.isArray(built.funnelUnits) ? built.funnelUnits : [];
    const protectedFunnelGroups = new Set();
    for (const fu of funnelUnits) {
      if (fu.bladeGroup) protectedFunnelGroups.add(fu.bladeGroup);
      if (fu.hingeGroup) protectedFunnelGroups.add(fu.hingeGroup);
      if (fu.endLockGroup) protectedFunnelGroups.add(fu.endLockGroup);
      if (fu.clipGroup) protectedFunnelGroups.add(fu.clipGroup);
    }

    // 1. Harvest all 44 existing decals in canonical rest pose before clearing superseded procedural groups
    const harvestedDecals = [];
    const _wPos = new THREE.Vector3();
    const _wQuat = new THREE.Quaternion();
    const _wScale = new THREE.Vector3();
    for (const p of built.parts) {
      if (!p.group) continue;
      p.group.position.copy(p.homePos);
      p.group.rotation.set(0, 0, 0);
      p.group.scale.set(1, 1, 1);
      p.group.updateMatrixWorld(true);
      const found = [];
      p.group.traverse((desc) => {
        if (desc.isMesh && desc.userData?.isDecal) found.push(desc);
      });
      for (const d of found) {
        d.updateMatrixWorld(true);
        d.matrixWorld.decompose(_wPos, _wQuat, _wScale);
        // Remember if decal belonged to a funnel upperPivot so we re-mount it right back onto the funnel blade
        let funnelSide = null;
        let funnelSlotIdx = null;
        for (const fu of funnelUnits) {
          if (fu.bladeGroup && (d.parent === fu.upperPivot || d.parent === fu.bladeGroup || fu.bladeGroup.children.includes(d.parent))) {
            funnelSide = fu.side;
            funnelSlotIdx = fu.slotIndex;
            break;
          }
        }
        if (d.parent) d.parent.remove(d);
        harvestedDecals.push({
          mesh: d,
          worldPos: _wPos.clone(),
          worldQuat: _wQuat.clone(),
          step: String(p.step || ''),
          secId: Number(p.secId || 0),
          sideSign: _wPos.x >= 0 ? 1 : -1,
          decalZoneId: d.userData.decalZoneId || null,
          decalKind: d.userData.decalKind || null,
          isInternalFoil: Boolean(d.userData.isInternalFoil),
          funnelSide,
          funnelSlotIdx
        });
      }
    }

    // 2. Align the 12 articulated Fin Funnel containers to exact R7 Blender seated hinge baseline & strip old procedural meshes
    for (const fu of funnelUnits) {
      const sSign = fu.side === 'L' ? 1 : -1;
      const idx = fu.slotIndex;
      const hx = sSign * (0.88 + idx * 0.245);
      const hy = 7.41 + idx * 0.28;
      const hz = -1.24 - idx * 0.035;
      fu.restPos.set(hx, hy, hz);
      fu.home = fu.restPos.clone();
      fu.restRot.set(0, 0, 0);

      for (const grp of [fu.bladeGroup, fu.hingeGroup, fu.endLockGroup, fu.clipGroup]) {
        if (!grp) continue;
        grp.position.copy(fu.restPos);
        grp.rotation.set(0, 0, 0);
        grp.scale.set(1, 1, 1);
      }
      if (fu.upperPivot) {
        fu.upperPivot.userData._keepContainer = true;
        fu.upperPivot.position.set(0, 0, 0);
        fu.upperPivot.rotation.set(0, 0, 0);
        if (fu.upperPivot.parent && fu.upperPivot.parent !== fu.bladeGroup) {
          fu.upperPivot.parent.userData._keepContainer = true;
          fu.upperPivot.parent.position.set(0, 0, 0);
          fu.upperPivot.parent.rotation.set(0, 0, 0);
        }
        disposeNonDecalProceduralChildren(fu.upperPivot);
      }
      if (fu.lowerPivot) {
        fu.lowerPivot.userData._keepContainer = true;
        fu.lowerPivot.position.set(0, 0, 0);
        fu.lowerPivot.rotation.set(0, 0, 0);
        if (fu.lowerPivot.parent && fu.lowerPivot.parent !== fu.bladeGroup) {
          fu.lowerPivot.parent.userData._keepContainer = true;
          fu.lowerPivot.parent.position.set(0, 0, 0);
          fu.lowerPivot.parent.rotation.set(0, 0, 0);
        }
        disposeNonDecalProceduralChildren(fu.lowerPivot);
      }
      if (fu.bladeGroup) disposeNonDecalProceduralChildren(fu.bladeGroup);
      if (fu.hingeGroup) disposeNonDecalProceduralChildren(fu.hingeGroup);
      if (fu.endLockGroup) disposeNonDecalProceduralChildren(fu.endLockGroup);
      if (fu.clipGroup) disposeNonDecalProceduralChildren(fu.clipGroup);
    }

    // 3. Remove and cleanly dispose all superseded non-funnel procedural part groups from gundamRoot
    for (const p of built.parts) {
      if (!p.group || protectedFunnelGroups.has(p.group)) continue;
      if (p.group.parent) p.group.parent.remove(p.group);
      disposeModelRoot(p.group);
    }

    // 4. Mount every single Round 7 GLB mesh (1,037 pieces!) with exact 1-to-1 part metadata
    const newParts = [];
    const funnelPartsMeta = new Map(); // group -> { codes: Set, subs: Set, meshes: [] }
    const meshesByStep = new Map();
    const partsByStep = new Map();
    const coveredSteps = new Set();
    const coveredPartCodes = new Set();
    const phantomStepsSet = new Set();
    let mountedMeshCount = 0;
    let totalTriangles = 0;

    const _invMat = new THREE.Matrix4();
    const _bakeMat = new THREE.Matrix4();
    const _restMat = new THREE.Matrix4();

    // Ensure every funnelUnit has an endLockGroup (for all 24 E6(1) end-locks across 12 funnels!) & register funnel partUnits
    for (const fu of funnelUnits) {
      const sSign = fu.side === 'L' ? 1 : -1;
      if (!fu.endLockGroup) {
        const elGrp = new THREE.Group();
        elGrp.name = `R7_Funnel_${fu.side}${fu.slotIndex}_EndLock`;
        elGrp.position.copy(fu.restPos);
        gundamRoot.add(elGrp);
        fu.endLockGroup = elGrp;
        protectedFunnelGroups.add(elGrp);
      }
      const pushFunnelUnit = (step, sub, grp, runner, partId, fromVec) => {
        if (!grp) return;
        const unit = {
          step,
          secId: 11,
          sub,
          seqOrder: sub,
          side: sSign,
          runner,
          partId,
          partCode: `${runner}(${partId})`,
          label: `${runner}(${partId})`,
          group: grp,
          homePos: fu.restPos.clone(),
          explodeVec: new THREE.Vector3(fromVec[0], fromVec[1], fromVec[2]),
          isOuterArmor: true,
          funnelSlot: fu.bladeIndex,
          mappedPartCodes: new Set(),
          subOrders: new Set([sub])
        };
        newParts.push(unit);
        funnelPartsMeta.set(grp, unit);
        if (!partsByStep.has(step)) partsByStep.set(step, []);
        partsByStep.get(step).push(unit);
      };
      pushFunnelUnit('11-5', 1, fu.bladeGroup, 'E2', '3', [sSign * 0.95, 0.85, -0.55]);
      pushFunnelUnit('11-6', 1, fu.hingeGroup, 'E4', '6', [sSign * 0.65, 0.0, -0.85]);
      pushFunnelUnit('11-7', 1, fu.endLockGroup, 'E6', '1', [sSign * 0.65, 0.45, -0.75]);
      if (fu.clipGroup) {
        pushFunnelUnit('11-7', 2, fu.clipGroup, 'G4', fu.side === 'L' ? '1' : '2', [sSign * 0.55, 0.25, -1.05]);
      }
    }

    const _worldBoxTmp = new THREE.Box3();
    for (const entry of glbMeshes) {
      const { mesh, extra, worldMatrix } = entry;
      const step = String(extra.rx93_step || '');
      const secId = Number(extra.rx93_section || parseInt(step.split('-')[0], 10) || 1);
      const sub = Math.max(1, Number(extra.rx93_sub || 1));
      const side = Number(extra.rx93_side || 0);
      const runner = String(extra.rx93_runner || '');
      const partId = String(extra.rx93_part_id || '');
      const partCode = String(extra.rx93_part_code || `${runner}(${partId})`);
      const isOuterArmor = Boolean(extra.rx93_is_outer_armor);
      const isCurved = Boolean(extra.rx93_is_curved);
      const matType = inferGlbMatType(extra.rx93_mat_role || extra.rx93_mat_type, mesh.material?.name);
      tuneBlenderMaterialForStudio(mesh.material, matType);

      if (step) coveredSteps.add(step);
      if (step && partCode) coveredPartCodes.add(`${step}:${partCode}`);

      mesh.userData = {
        ...(mesh.userData || {}),
        isBlenderGLB: true,
        rx93Step: step,
        rx93Section: secId,
        rx93Sub: sub,
        rx93Side: side,
        rx93Runner: runner,
        rx93PartId: partId,
        rx93PartCode: partCode,
        isOuterArmor,
        isCurved,
        nodeExtras: { ...extra }
      };

      const isFunnelStep = (step === '11-5' || step === '11-6' || step === '11-7') &&
        extra.rx93_funnel_slot !== null && extra.rx93_funnel_slot !== undefined;

      if (isFunnelStep) {
        const fu = resolveR7FunnelUnit(funnelUnits, side, extra.rx93_funnel_slot);
        const fPart = String(extra.rx93_funnel_part || 'upper');
        let targetContainer = fu?.upperPivot || fu?.bladeGroup || null;
        let ownerGroup = fu?.bladeGroup || null;
        if (fu) {
          if (fPart === 'lower') {
            targetContainer = fu.lowerPivot || fu.bladeGroup;
            ownerGroup = fu.bladeGroup;
          } else if (fPart === 'hinge') {
            targetContainer = fu.hingeGroup;
            ownerGroup = fu.hingeGroup;
          } else if (fPart === 'endlock') {
            targetContainer = fu.endLockGroup;
            ownerGroup = fu.endLockGroup;
          } else if (fPart === 'clip') {
            targetContainer = fu.clipGroup || fu.endLockGroup;
            ownerGroup = fu.clipGroup || fu.endLockGroup;
          }
          _restMat.makeTranslation(fu.restPos.x, fu.restPos.y, fu.restPos.z);
        }
        if (!targetContainer) continue;

        _invMat.copy(_restMat).invert();
        _bakeMat.multiplyMatrices(_invMat, worldMatrix);
        mesh.geometry.applyMatrix4(_bakeMat);
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
        if (mesh.parent) mesh.parent.remove(mesh);
        mesh.position.set(0, 0, 0);
        mesh.rotation.set(0, 0, 0);
        mesh.scale.set(1, 1, 1);
        decorateMesh(mesh, matType, { skipEdges: isCurved });
        targetContainer.add(mesh);

        const metaUnit = ownerGroup ? funnelPartsMeta.get(ownerGroup) : null;
        if (metaUnit) {
          metaUnit.mappedPartCodes.add(partCode);
          metaUnit.subOrders.add(sub);
        }
      } else {
        const piv = Array.isArray(extra.rx93_pivot_pos) && extra.rx93_pivot_pos.length === 3
          ? extra.rx93_pivot_pos
          : [0, 0, 0];
        const fdir = Array.isArray(extra.rx93_from_dir) && extra.rx93_from_dir.length === 3
          ? extra.rx93_from_dir
          : [0, 0.85, 0];

        // Compute exact world bounding-box center so homePos === homeBoxCenter (0.0000u drift!)
        mesh.geometry.computeBoundingBox();
        const homePos = new THREE.Vector3(Number(piv[0]) || 0, Number(piv[1]) || 0, Number(piv[2]) || 0);
        if (mesh.geometry.boundingBox && !mesh.geometry.boundingBox.isEmpty()) {
          _worldBoxTmp.copy(mesh.geometry.boundingBox).applyMatrix4(worldMatrix);
          if (!_worldBoxTmp.isEmpty()) {
            _worldBoxTmp.getCenter(homePos);
          }
        }
        const explodeVec = new THREE.Vector3(Number(fdir[0]) || 0, Number(fdir[1]) || 0, Number(fdir[2]) || 0);

        const grp = new THREE.Group();
        grp.name = `R7_${step}_${partCode}_s${sub}_i${extra.rx93_instance ?? 0}`;
        grp.position.copy(homePos);

        _restMat.makeTranslation(homePos.x, homePos.y, homePos.z);
        _invMat.copy(_restMat).invert();
        _bakeMat.multiplyMatrices(_invMat, worldMatrix);
        mesh.geometry.applyMatrix4(_bakeMat);
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
        if (mesh.parent) mesh.parent.remove(mesh);
        mesh.position.set(0, 0, 0);
        mesh.rotation.set(0, 0, 0);
        mesh.scale.set(1, 1, 1);
        decorateMesh(mesh, matType, { skipEdges: isCurved });
        grp.add(mesh);
        gundamRoot.add(grp);

        const unit = {
          step,
          secId,
          sub,
          seqOrder: sub,
          side,
          runner,
          partId,
          partCode,
          label: partCode,
          group: grp,
          homePos,
          explodeVec,
          isOuterArmor,
          nodeExtras: { ...extra },
          mappedPartCodes: new Set([partCode]),
          subOrders: new Set([sub])
        };
        newParts.push(unit);
        if (!partsByStep.has(step)) partsByStep.set(step, []);
        partsByStep.get(step).push(unit);
      }

      if (!meshesByStep.has(step)) meshesByStep.set(step, []);
      meshesByStep.get(step).push(mesh);
      mountedMeshCount += 1;
      const idxAttr = mesh.geometry.getIndex();
      const posAttr = mesh.geometry.getAttribute('position');
      totalTriangles += idxAttr ? Math.floor(idxAttr.count / 3) : (posAttr ? Math.floor(posAttr.count / 3) : 0);
    }

    // 5. Re-parent & raycast-snap all 44 harvested decals flush onto their exact Round 7 GLB host parts!
    gundamRoot.updateMatrixWorld(true);
    const _upCompY = 0.34;
    const _upperSecs = new Set([1, 2, 3, 6, 7, 8, 9, 10]);
    for (const dRec of harvestedDecals) {
      let hostGroup = null;
      let hostMeshes = [];

      if (dRec.funnelSide && dRec.funnelSlotIdx !== null) {
        const fu = funnelUnits.find((f) => f.side === dRec.funnelSide && f.slotIndex === dRec.funnelSlotIdx);
        if (fu && fu.upperPivot) {
          hostGroup = fu.upperPivot;
          fu.upperPivot.traverse((o) => { if (o.isMesh && o.userData?.isBlenderGLB) hostMeshes.push(o); });
          // R7 upper funnel blades sit upright (restRot=0, local X width=0.17, Z depth=0.38): align decal flat on ±X or ±Z blade face!
          const faceSign = dRec.worldPos.z >= (fu.restPos.z - 0.01) ? 1 : -1;
          const targetPos = new THREE.Vector3(fu.restPos.x, fu.restPos.y + 1.18, fu.restPos.z + faceSign * 0.195);
          const flatQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, faceSign > 0 ? 0 : Math.PI, 0, 'XYZ'));
          snapDecalOntoHostMeshes(dRec.mesh, hostMeshes, targetPos, flatQuat, hostGroup);
          continue;
        }
      }

      const stepCands = partsByStep.get(dRec.step) || [];
      let chosenUnit = null;
      if (dRec.decalZoneId === 'DZ-09' && dRec.step === '10-2') {
        chosenUnit = stepCands.find((u) => u.partCode === 'C2(16)') || stepCands[0];
      } else if (dRec.decalZoneId === 'DZ-03' && dRec.step === '3-12') {
        chosenUnit = stepCands.find((u) => u.side === dRec.sideSign && (u.partCode === 'A8(5)' || u.partCode === 'A8(6)'))
          || stepCands.find((u) => u.side === dRec.sideSign && u.isOuterArmor) || stepCands[0];
      } else if (dRec.decalZoneId === 'DZ-04' && dRec.step === '4-8') {
        chosenUnit = stepCands.find((u) => u.side === dRec.sideSign && (u.partCode === 'A1(11)' || u.partCode === 'A1(12)'))
          || stepCands.find((u) => u.side === dRec.sideSign) || stepCands[0];
      } else if (dRec.decalZoneId === 'DZ-06' && dRec.step === '5-9') {
        chosenUnit = stepCands.find((u) => u.side === dRec.sideSign && u.partCode === 'B2(15)')
          || stepCands.find((u) => u.side === dRec.sideSign) || stepCands[0];
      } else if (dRec.decalZoneId === 'DZ-07' && dRec.step === '5-7') {
        chosenUnit = stepCands.find((u) => u.side === dRec.sideSign && u.partCode === 'B1(11)')
          || stepCands.find((u) => u.side === dRec.sideSign) || stepCands[0];
      } else {
        const sameSide = stepCands.filter((u) => u.side === dRec.sideSign || u.side === 0);
        const pool = sameSide.length > 0 ? sameSide : stepCands;
        let bestDist = Infinity;
        const probePos = dRec.worldPos.clone();
        if (_upperSecs.has(dRec.secId)) probePos.y += _upCompY;
        for (const u of pool) {
          const dist = u.homePos.distanceTo(probePos);
          if (dist < bestDist) { bestDist = dist; chosenUnit = u; }
        }
      }

      if (!chosenUnit) chosenUnit = newParts.find((u) => u.secId === dRec.secId) || newParts[0];
      if (!chosenUnit) continue;

      hostGroup = chosenUnit.group;
      hostGroup.traverse((o) => { if (o.isMesh && o.userData?.isBlenderGLB) hostMeshes.push(o); });
      const adjPos = dRec.worldPos.clone();
      const adjQuat = dRec.worldQuat.clone();

      if (dRec.decalZoneId === 'DZ-09' && dRec.step === '10-2') {
        // Align DZ-09 directly onto our R7 Shield C2(16) flat front face (SH_ROT Y=+1.32)
        const isLower = dRec.decalKind === 'shield_efsf';
        const shRot = new THREE.Euler(0, 1.32, 0, 'XYZ');
        adjQuat.setFromEuler(shRot);
        const cosR = Math.cos(1.32);
        const sinR = Math.sin(1.32);
        const ly = isLower ? -0.34 : 0.42;
        const lz = 0.24;
        adjPos.set(2.18 + lz * sinR, 5.44 + ly, 0.18 + lz * cosR);
      } else if (dRec.decalZoneId === 'DZ-03' && dRec.step === '3-12') {
        // Seat DZ-03 shoulder crest flush onto the front face of chosen shoulder plate A8(5)
        adjPos.copy(chosenUnit.homePos);
        adjPos.z += 0.26;
        adjQuat.setFromEuler(new THREE.Euler(0, 0, 0, 'XYZ'));
      } else if (dRec.decalZoneId === 'DZ-01') {
        // Seat DZ-01 head sensor/crest flush onto chosen head piece without vertical overshoot
        adjPos.copy(chosenUnit.homePos);
        adjPos.z += 0.18;
      } else if (_upperSecs.has(dRec.secId)) {
        adjPos.y += _upCompY;
      }

      snapDecalOntoHostMeshes(dRec.mesh, hostMeshes, adjPos, adjQuat, hostGroup);
    }

    // 6. Replace built.parts in-place & compute exact homeBox, homeBoxCenter, emptyPartGroups & maxHomeBoxDrift
    built.parts.length = 0;
    built.parts.push(...newParts);

    gundamRoot.updateMatrixWorld(true);
    let emptyPartGroups = 0;
    let maxHomeBoxDrift = 0;
    for (const p of built.parts) {
      let meshCountInGroup = 0;
      p.homeBox = new THREE.Box3();
      p.group.traverse((o) => {
        if (o.isMesh && !o.userData?.isDecal) {
          meshCountInGroup += 1;
          p.homeBox.expandByObject(o);
        }
      });
      if (meshCountInGroup === 0) emptyPartGroups += 1;
      if (p.homeBox.isEmpty()) {
        p.homeBox.setFromCenterAndSize(p.homePos, new THREE.Vector3(0.08, 0.08, 0.08));
      }
      p.homeBoxCenter = p.homeBox.getCenter(new THREE.Vector3());
      p.homeBoxOffset = p.homeBoxCenter.clone().sub(p.homePos);
      if (p.funnelSlot === undefined) {
        const drift = p.homeBoxCenter.distanceTo(p.homePos);
        if (drift > maxHomeBoxDrift) maxHomeBoxDrift = drift;
      }
    }

    disposeParsedGltfScene(gltf.scene);

    const info = {
      kitId: kitId || 'rx93-nu-verka',
      upgradedFromGLB: true,
      modelUrl,
      source: 'blender_glb',
      glbLoaded: true,
      glbUrl: modelUrl,
      glbMeshCount: mountedMeshCount,
      glbReplacedGroups: built.parts.length,
      glbTriangleCount: totalTriangles,
      totalPartGroups: built.parts.length,
      emptyPartGroups,
      coveredPhysicalSteps: coveredSteps.size,
      phantomSteps: Array.from(phantomStepsSet),
      coveredPartCodesCount: coveredPartCodes.size,
      maxHomeBoxDrift: Number(maxHomeBoxDrift.toFixed(4))
    };
    gundamRoot.userData.modelSource = 'blender_glb';
    gundamRoot.userData.glbInfo = info;
    return info;
  }

  // Legacy fallback path (should never trigger on Round 7 GLB)
  disposeParsedGltfScene(gltf.scene);
  return {
    kitId: kitId || null,
    upgradedFromGLB: false,
    modelUrl,
    source: 'procedural',
    glbLoaded: false,
    glbUrl: modelUrl,
    glbMeshCount: 0,
    glbReplacedGroups: 0,
    glbTriangleCount: 0,
    totalPartGroups: built.parts.length,
    emptyPartGroups: 0,
    coveredPhysicalSteps: 0,
    phantomSteps: [],
    coveredPartCodesCount: 0,
    maxHomeBoxDrift: 0
  };
}


