import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import KIT from '../../src/kit_complete.json';
import {
  VERIFIED_RUNNER_OVERRIDES,
  VERIFIED_RUNNER_HEX,
  SECTION_WORKBENCH_CENTERS,
  COMBINE_ANIMATIONS,
  SHARED_SPRUE_GEOS,
  POST_ASSEMBLY_DECAL_ZONES,
  getRunnerMaterial,
  buildSculptedNuGundam,
  build3DRunnerWorkbench,
  buildStepSprueFrame,
  disposeTransientGroup,
  applyModelColorMode,
  applyModelDecalMode
} from '../../src/sculptParts.js';

function createMockCanvas2DDocument() {
  return {
    createElement(tag) {
      if (String(tag).toLowerCase() !== 'canvas') {
        return {};
      }
      const canvas = {
        width: 256,
        height: 256,
        getContext(type) {
          if (type !== '2d') return null;
          return {
            canvas,
            fillStyle: '#000',
            strokeStyle: '#000',
            lineWidth: 1,
            font: '12px sans-serif',
            textAlign: 'left',
            textBaseline: 'alphabetic',
            globalAlpha: 1,
            save() {},
            restore() {},
            clearRect() {},
            fillRect() {},
            strokeRect() {},
            beginPath() {},
            closePath() {},
            moveTo() {},
            lineTo() {},
            quadraticCurveTo() {},
            bezierCurveTo() {},
            arc() {},
            ellipse() {},
            rect() {},
            fill() {},
            stroke() {},
            clip() {},
            translate() {},
            rotate() {},
            scale() {},
            setTransform() {},
            fillText() {},
            strokeText() {},
            measureText(str) {
              return { width: String(str || '').length * 8 };
            },
            createLinearGradient() {
              return { addColorStop() {} };
            },
            createRadialGradient() {
              return { addColorStop() {} };
            }
          };
        }
      };
      return canvas;
    }
  };
}

function collectAll96Steps() {
  const steps = [];
  for (const sec of KIT.sections) {
    for (const st of sec.steps) {
      steps.push({ secId: sec.id, step: st.step, rawParts: st.parts || [] });
    }
  }
  return steps;
}

function matchesCombineGroup(part, grp) {
  const matchSec = Array.isArray(grp.matchSecIds) && grp.matchSecIds.includes(part.secId);
  const matchSt = Array.isArray(grp.matchSteps) && grp.matchSteps.includes(part.step);
  if (!matchSec && !matchSt) return false;
  if (grp.sideFilter === -1 && part.homePos.x > -0.05) return false;
  if (grp.sideFilter === 1 && part.homePos.x < 0.05) return false;
  return true;
}

describe('M2 — Core 329-Part Sculpt Engine & F6 (Mục 11 Floor Seating + 12 Fin Funnel Attack)', () => {
  test('exports all legacy & M2 required symbols', () => {
    expect(typeof VERIFIED_RUNNER_OVERRIDES).toBe('object');
    expect(Object.keys(VERIFIED_RUNNER_OVERRIDES).length).toBe(37);
    expect(typeof VERIFIED_RUNNER_HEX).toBe('object');
    expect(typeof SECTION_WORKBENCH_CENTERS).toBe('object');
    expect(typeof COMBINE_ANIMATIONS).toBe('object');
    expect(typeof SHARED_SPRUE_GEOS).toBe('object');
    expect(Array.isArray(POST_ASSEMBLY_DECAL_ZONES)).toBe(true);
    expect(typeof getRunnerMaterial).toBe('function');
    expect(typeof buildSculptedNuGundam).toBe('function');
    expect(typeof build3DRunnerWorkbench).toBe('function');
    expect(typeof buildStepSprueFrame).toBe('function');
    expect(typeof disposeTransientGroup).toBe('function');
    expect(typeof applyModelColorMode).toBe('function');
    expect(typeof applyModelDecalMode).toBe('function');
  });

  test('builds exact 329 sculpted part assemblies with non-empty BufferGeometries', () => {
    const gundamRoot = new THREE.Group();
    const { parts, funnelUnits } = buildSculptedNuGundam(gundamRoot, KIT);
    gundamRoot.updateMatrixWorld(true);

    expect(parts.length).toBe(329);
    expect(funnelUnits.length).toBe(12);

    for (const p of parts) {
      expect(p.group).toBeInstanceOf(THREE.Group);
      expect(p.secId).toBeGreaterThanOrEqual(1);
      expect(p.secId).toBeLessThanOrEqual(12);
      expect(typeof p.step).toBe('string');
      expect(Number.isFinite(p.homePos.x)).toBe(true);
      expect(Number.isFinite(p.homePos.y)).toBe(true);
      expect(Number.isFinite(p.homePos.z)).toBe(true);
      expect(Number.isFinite(p.explodeVec.x)).toBe(true);
      expect(Number.isFinite(p.explodeVec.y)).toBe(true);
      expect(Number.isFinite(p.explodeVec.z)).toBe(true);

      let meshCount = 0;
      let vertexCount = 0;
      p.group.traverse((obj) => {
        if (obj.isMesh && !obj.userData?.isDecal) {
          meshCount++;
          vertexCount += obj.geometry?.attributes?.position?.count || 0;
        }
      });
      expect(meshCount).toBeGreaterThan(0);
      expect(vertexCount).toBeGreaterThan(0);
    }
  });

  test('F6: Mục 11 charging base (11-1..11-4) sits flush on hangar floor while 11-5..11-7 stay docked on backpack & 12-3 keeps base planted', () => {
    const gundamRoot = new THREE.Group();
    const { parts } = buildSculptedNuGundam(gundamRoot, KIT);
    gundamRoot.updateMatrixWorld(true);

    const baseSteps = new Set(['11-1', '11-2', '11-3', '11-4']);
    const wingSteps = new Set(['11-5', '11-6', '11-7']);

    const baseParts = parts.filter((p) => baseSteps.has(p.step));
    const wingParts = parts.filter((p) => wingSteps.has(p.step));

    expect(baseParts.length).toBe(5);
    expect(wingParts.length).toBe(38);

    let f2PlateChecked = false;
    for (const p of baseParts) {
      const box = new THREE.Box3().setFromObject(p.group);
      expect(box.min.y).toBeGreaterThanOrEqual(-0.02);
      expect(box.max.y).toBeLessThan(1.5);

      if (p.step === '11-4' && p.label === 'F2(1)') {
        f2PlateChecked = true;
        expect(box.min.y).toBeGreaterThanOrEqual(0.0);
        expect(box.min.y).toBeLessThan(0.03);
        expect(p.explodeVec.y).toBeGreaterThanOrEqual(0.0);
      }
    }
    expect(f2PlateChecked).toBe(true);

    for (const p of wingParts) {
      expect(p.homePos.y).toBeGreaterThan(7.0);
    }

    // COMBINE_ANIMATIONS['12-3'] must NOT lift floor charging stand parts 11-1..11-4
    const combine12_3 = COMBINE_ANIMATIONS['12-3'];
    expect(combine12_3).toBeDefined();
    for (const p of baseParts) {
      const matched = combine12_3.groups.some((grp) => matchesCombineGroup(p, grp));
      expect(matched).toBe(false);
    }
    for (const p of wingParts) {
      const matched = combine12_3.groups.some((grp) => matchesCombineGroup(p, grp));
      expect(matched).toBe(true);
    }
  });

  test('F6: funnelUnits registers all 12 blades (6 R + 6 L) and deploys into a zero-collision double-wing battle arc', () => {
    const gundamRoot = new THREE.Group();
    const { parts, funnelUnits } = buildSculptedNuGundam(gundamRoot, KIT);
    gundamRoot.updateMatrixWorld(true);

    expect(funnelUnits.length).toBe(12);
    expect(funnelUnits.map((u) => u.bladeIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

    const rightUnits = funnelUnits.filter((u) => u.side === 'R');
    const leftUnits = funnelUnits.filter((u) => u.side === 'L');
    expect(rightUnits.length).toBe(6);
    expect(leftUnits.length).toBe(6);
    expect(rightUnits.every((u) => u.sideSign === -1)).toBe(true);
    expect(leftUnits.every((u) => u.sideSign === 1)).toBe(true);
    expect(rightUnits.map((u) => u.slotIndex)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(leftUnits.map((u) => u.slotIndex)).toEqual([0, 1, 2, 3, 4, 5]);

    for (const fu of funnelUnits) {
      expect(fu.group).toBe(fu.bladeGroup);
      expect(fu.bladeGroup).toBeInstanceOf(THREE.Group);
      expect(fu.hingeGroup).toBeInstanceOf(THREE.Group);
      expect(fu.upperBlade).toBeInstanceOf(THREE.Group);
      expect(fu.lowerBlade).toBeInstanceOf(THREE.Group);
      expect(fu.upperPivot).toBe(fu.upperBlade);
      expect(fu.lowerPivot).toBe(fu.lowerBlade);
      expect(fu.restPos).toBeInstanceOf(THREE.Vector3);
      expect(fu.home).toBeInstanceOf(THREE.Vector3);
      expect(fu.attackOffset).toBeInstanceOf(THREE.Vector3);
      expect(fu.attackPos).toBeInstanceOf(THREE.Vector3);
      expect(fu.restRot).toBeInstanceOf(THREE.Euler);
      expect(fu.attackRot).toBeInstanceOf(THREE.Euler);
      expect(fu.home.distanceTo(fu.restPos)).toBeLessThan(1e-9);
      expect(fu.restPos.clone().add(fu.attackOffset).distanceTo(fu.attackPos)).toBeLessThan(1e-9);
      expect(fu.cFoldAngle).toBeGreaterThan(1.0);
      if (fu.slotIndex === 0 || fu.slotIndex === 5) {
        expect(fu.endLockGroup).toBeInstanceOf(THREE.Group);
      } else {
        expect(fu.endLockGroup).toBeNull();
      }
      if (fu.slotIndex < 5) {
        expect(fu.clipGroup).toBeInstanceOf(THREE.Group);
      } else {
        expect(fu.clipGroup).toBeNull();
      }
    }

    // Deploy all 12 Fin Funnels into C-folded aerial attack formation
    for (const fu of funnelUnits) {
      const targetPos = fu.restPos.clone().add(fu.attackOffset);
      fu.bladeGroup.position.copy(targetPos);
      fu.hingeGroup.position.copy(targetPos);
      fu.bladeGroup.rotation.copy(fu.attackRot);
      fu.hingeGroup.rotation.copy(fu.attackRot);
      fu.upperBlade.rotation.z = -fu.sideSign * fu.cFoldAngle;
      fu.lowerBlade.rotation.z = fu.sideSign * fu.cFoldAngle;
      if (fu.endLockGroup) {
        const lockOff = new THREE.Vector3(0, 0, -0.12).applyEuler(fu.attackRot);
        fu.endLockGroup.position.copy(targetPos).add(lockOff);
        fu.endLockGroup.rotation.copy(fu.attackRot);
      }
      if (fu.clipGroup) fu.clipGroup.visible = false;
    }
    gundamRoot.updateMatrixWorld(true);

    const deployedBoxes = funnelUnits.map((fu) => {
      const box = new THREE.Box3().setFromObject(fu.bladeGroup).expandByObject(fu.hingeGroup);
      if (fu.endLockGroup) box.expandByObject(fu.endLockGroup);
      return box;
    });

    // 0 / 66 inter-funnel Box3 overlaps and all 12 well above hangar floor (min.y > 2.0)
    let interFunnelCollisions = 0;
    for (let a = 0; a < deployedBoxes.length; a++) {
      expect(deployedBoxes[a].min.y).toBeGreaterThan(2.0);
      for (let b = a + 1; b < deployedBoxes.length; b++) {
        if (deployedBoxes[a].intersectsBox(deployedBoxes[b])) {
          interFunnelCollisions++;
        }
      }
    }
    expect(interFunnelCollisions).toBe(0);

    // 0 overlaps against all non-wing RX-93 parts (Sec 1..10, 12, and 11-1..11-4)
    const nonWingParts = parts.filter((p) => !['11-5', '11-6', '11-7'].includes(p.step));
    const bodyBoxes = nonWingParts.map((p) => new THREE.Box3().setFromObject(p.group));
    let bodyCollisions = 0;
    for (const fBox of deployedBoxes) {
      for (const bBox of bodyBoxes) {
        if (fBox.intersectsBox(bBox)) bodyCollisions++;
      }
    }
    expect(bodyCollisions).toBe(0);
  });
});

describe('M2 — F8: 10-Zone 44-Mesh Decal Metadata & applyModelDecalMode Engine', () => {
  test('POST_ASSEMBLY_DECAL_ZONES matches canonical DZ-01..DZ-10 contract and raycast camera geometry', () => {
    expect(POST_ASSEMBLY_DECAL_ZONES.length).toBe(10);
    expect(POST_ASSEMBLY_DECAL_ZONES.map((z) => z.id)).toEqual([
      'DZ-01', 'DZ-02', 'DZ-03', 'DZ-04', 'DZ-05',
      'DZ-06', 'DZ-07', 'DZ-08', 'DZ-09', 'DZ-10'
    ]);
    expect(POST_ASSEMBLY_DECAL_ZONES.map((z) => z.meshCount)).toEqual([4, 2, 4, 2, 2, 2, 2, 0, 2, 24]);

    const totalMeshes = POST_ASSEMBLY_DECAL_ZONES.reduce((sum, z) => sum + z.meshCount, 0);
    expect(totalMeshes).toBe(44);

    // Verify canonical DZ-06 (5-9 Shin) vs DZ-07 (5-7 Outer Calf) ordering
    expect(POST_ASSEMBLY_DECAL_ZONES[5].id).toBe('DZ-06');
    expect(POST_ASSEMBLY_DECAL_ZONES[5].step).toBe('5-9');
    expect(POST_ASSEMBLY_DECAL_ZONES[6].id).toBe('DZ-07');
    expect(POST_ASSEMBLY_DECAL_ZONES[6].step).toBe('5-7');

    for (const z of POST_ASSEMBLY_DECAL_ZONES) {
      expect(typeof z.title).toBe('string');
      expect(z.title.length).toBeGreaterThan(5);
      expect(typeof z.tip).toBe('string');
      expect(z.tip.length).toBeGreaterThan(20);
      expect(typeof z.decalNumbers).toBe('string');
      expect(z.decalNumbers.length).toBeGreaterThan(0);
      expect(Array.isArray(z.stepRefs)).toBe(true);
      expect(z.stepRefs.length).toBeGreaterThan(0);
      expect(Array.isArray(z.target) && z.target.length === 3).toBe(true);
      expect(Array.isArray(z.camPos) && z.camPos.length === 3).toBe(true);
      expect(z.target.every(Number.isFinite)).toBe(true);
      expect(z.camPos.every(Number.isFinite)).toBe(true);

      const tVec = new THREE.Vector3(...z.target);
      const cVec = new THREE.Vector3(...z.camPos);
      expect(cVec.distanceTo(tVec)).toBeGreaterThan(1.0);
    }
  });

  test('tags all 44 decal meshes with DZ-01..DZ-10 metadata, 2 internal #181 foils, and 44 isolated MeshStandardMaterials', () => {
    const gundamRoot = new THREE.Group();
    buildSculptedNuGundam(gundamRoot, KIT);

    const decalMeshes = [];
    gundamRoot.traverse((obj) => {
      if (obj.isMesh && obj.userData?.isDecal) {
        decalMeshes.push(obj);
      }
    });

    expect(decalMeshes.length).toBe(44);

    const matSet = new Set();
    const countsByZone = Object.fromEntries(POST_ASSEMBLY_DECAL_ZONES.map((z) => [z.id, 0]));
    const internalFoils = [];

    for (const m of decalMeshes) {
      expect(m.userData.skipColorMode).toBe(true);
      expect(typeof m.userData.decalZoneId).toBe('string');
      expect(countsByZone[m.userData.decalZoneId]).toBeDefined();
      countsByZone[m.userData.decalZoneId]++;

      expect(typeof m.userData.decalStep).toBe('string');
      expect(m.userData.decalStep.length).toBeGreaterThan(0);
      expect(Array.isArray(m.userData.decalIds)).toBe(true);
      expect(m.userData.decalIds.length).toBeGreaterThan(0);
      expect(typeof m.userData.isInternalFoil).toBe('boolean');
      if (m.userData.isInternalFoil) internalFoils.push(m);

      expect(m.material).toBeInstanceOf(THREE.MeshStandardMaterial);
      matSet.add(m.material);
    }

    // 44 distinct per-mesh material instances so active-zone highlight never cross-bleeds
    expect(matSet.size).toBe(44);

    for (const z of POST_ASSEMBLY_DECAL_ZONES) {
      expect(countsByZone[z.id]).toBe(z.meshCount);
    }

    expect(internalFoils.length).toBe(2);
    for (const foil of internalFoils) {
      expect(foil.userData.decalZoneId).toBe('DZ-01');
      expect(foil.userData.decalStep).toBe('1-1');
      expect(foil.userData.decalIds).toContain('181');
    }

    // Verify camera presets face the front normal of each zone's target decals
    gundamRoot.updateMatrixWorld(true);
    for (const zone of POST_ASSEMBLY_DECAL_ZONES) {
      if (zone.meshCount === 0) continue;
      const zoneMeshes = decalMeshes.filter((m) => m.userData.decalZoneId === zone.id);
      const camVec = new THREE.Vector3(...zone.camPos);
      let frontFacingCount = 0;
      for (const zm of zoneMeshes) {
        const worldPos = new THREE.Vector3().setFromMatrixPosition(zm.matrixWorld);
        const rotMat = new THREE.Matrix4().extractRotation(zm.matrixWorld);
        const worldNormal = new THREE.Vector3(0, 0, 1).applyMatrix4(rotMat).normalize();
        const toCam = camVec.clone().sub(worldPos).normalize();
        if (worldNormal.dot(toCam) > 0.25) {
          frontFacingCount++;
        }
      }
      // Every non-empty zone camera must directly see front-facing decals of that zone
      expect(frontFacingCount).toBeGreaterThan(0);
    }
  });

  test('shares pooled CanvasTextures across 44 per-mesh materials in DOM mode without cross-model highlight bleed', () => {
    const prevDoc = globalThis.document;
    globalThis.document = createMockCanvas2DDocument();
    try {
      const rootA = new THREE.Group();
      const rootB = new THREE.Group();
      buildSculptedNuGundam(rootA, KIT);
      buildSculptedNuGundam(rootB, KIT);

      const decalsA = [];
      const decalsB = [];
      rootA.traverse((o) => { if (o.isMesh && o.userData?.isDecal) decalsA.push(o); });
      rootB.traverse((o) => { if (o.isMesh && o.userData?.isDecal) decalsB.push(o); });

      const texSetA = new Set(decalsA.map((m) => m.material.map));
      const texSetAB = new Set();
      const matSetAB = new Set();
      for (const m of [...decalsA, ...decalsB]) {
        expect(m.material.map).toBeInstanceOf(THREE.CanvasTexture);
        expect(m.material.map.userData?.isShared).toBe(true);
        texSetAB.add(m.material.map);
        matSetAB.add(m.material);
      }
      // 14 body/head/shield decal keys + 12 numbered funnel_blade_01..12 keys = exact 26 pooled textures, 0 extra on rootB!
      expect(texSetA.size).toBe(26);
      expect(texSetAB.size).toBe(26);
      expect(matSetAB.size).toBe(88);

      // Highlight DZ-10 on rootA and verify rootB's DZ-10 materials remain untouched
      applyModelDecalMode(rootA, 'batch_end', { inMasterPass: true, activeZoneId: 'DZ-10', pulsePhase: Math.PI / 2 });
      const bDz10 = decalsB.filter((m) => m.userData.decalZoneId === 'DZ-10');
      expect(bDz10.length).toBe(24);
      expect(bDz10.every((m) => !m.userData.isZoneHighlighted && m.material.emissiveIntensity === 0)).toBe(true);
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
    }
  });

  test('applyModelDecalMode handles boolean/step/none/batch_end, activeZoneId pulse highlight, and lossless baseline restoration', () => {
    const gundamRoot = new THREE.Group();
    buildSculptedNuGundam(gundamRoot, KIT);

    const decals = [];
    gundamRoot.traverse((obj) => {
      if (obj.isMesh && obj.userData?.isDecal) decals.push(obj);
    });
    expect(decals.length).toBe(44);

    const baselineSnap = decals.map((m) => ({
      mesh: m,
      colorHex: m.material.color.getHex(),
      opacity: m.material.opacity,
      emissiveHex: m.material.emissive.getHex(),
      emissiveIntensity: m.material.emissiveIntensity,
      scaleX: m.scale.x,
      scaleY: m.scale.y,
      scaleZ: m.scale.z
    }));

    // 1. Boolean false & 'none' -> 0 visible
    applyModelDecalMode(gundamRoot, false);
    expect(decals.filter((m) => m.visible).length).toBe(0);

    applyModelDecalMode(gundamRoot, 'none');
    expect(decals.filter((m) => m.visible).length).toBe(0);

    // 2. Boolean true & 'step' -> 44 visible
    applyModelDecalMode(gundamRoot, true);
    expect(decals.filter((m) => m.visible).length).toBe(44);

    applyModelDecalMode(gundamRoot, 'step');
    expect(decals.filter((m) => m.visible).length).toBe(44);

    // 3. 'batch_end' during assembly (!inMasterPass) -> ONLY 2 internal #181 foil meshes visible
    applyModelDecalMode(gundamRoot, 'batch_end', { inMasterPass: false });
    const snapBuildVisible = decals.filter((m) => m.visible);
    expect(snapBuildVisible.length).toBe(2);
    expect(snapBuildVisible.every((m) => m.userData.isInternalFoil === true)).toBe(true);

    // 4. 'batch_end' in Master Pass without activeZoneId -> all 44 visible
    applyModelDecalMode(gundamRoot, 'batch_end', { inMasterPass: true });
    expect(decals.filter((m) => m.visible).length).toBe(44);
    expect(decals.every((m) => !m.userData.isZoneHighlighted && !m.userData.isZoneDimmed)).toBe(true);

    // 5. Active zone pulse highlight across all 10 zones DZ-01..DZ-10
    for (const zone of POST_ASSEMBLY_DECAL_ZONES) {
      applyModelDecalMode(gundamRoot, 'batch_end', {
        inMasterPass: true,
        activeZoneId: zone.id,
        pulsePhase: Math.PI * 0.5 // wave = 1.0 peak
      });

      expect(decals.filter((m) => m.visible).length).toBe(44);
      const highlighted = decals.filter((m) => m.userData.isZoneHighlighted);
      const dimmed = decals.filter((m) => m.userData.isZoneDimmed);
      expect(highlighted.length).toBe(zone.meshCount);
      expect(dimmed.length).toBe(44 - zone.meshCount);

      for (const hm of highlighted) {
        expect(hm.userData.decalZoneId).toBe(zone.id);
        expect(hm.material.opacity).toBe(1.0);
        expect(hm.material.emissiveIntensity).toBeGreaterThan(1.0);
        expect(hm.scale.x).toBeGreaterThan(1.02);
      }
      for (const dm of dimmed) {
        expect(dm.userData.decalZoneId).not.toBe(zone.id);
        expect(dm.material.opacity).toBeLessThan(0.40);
        expect(dm.scale.x).toBe(1);
      }
    }

    // 2nd-arg options object form + pulse wave modulation check on DZ-03
    applyModelDecalMode(gundamRoot, { mode: 'batch_end', inMasterPass: true, activeZoneId: 'DZ-03', pulsePhase: -Math.PI / 2 });
    const dz3Low = decals.find((m) => m.userData.decalZoneId === 'DZ-03').material.emissiveIntensity;
    applyModelDecalMode(gundamRoot, { mode: 'batch_end', inMasterPass: true, activeZoneId: 'DZ-03', pulsePhase: Math.PI / 2 });
    const dz3High = decals.find((m) => m.userData.decalZoneId === 'DZ-03').material.emissiveIntensity;
    expect(dz3High).toBeGreaterThan(dz3Low + 0.5);

    // 6. Lossless restoration on activeZoneId: null and 'step'
    applyModelDecalMode(gundamRoot, 'batch_end', { inMasterPass: true, activeZoneId: null });
    applyModelDecalMode(gundamRoot, 'step');

    for (const snap of baselineSnap) {
      const m = snap.mesh;
      expect(m.visible).toBe(true);
      expect(m.userData.isZoneHighlighted).toBe(false);
      expect(m.userData.isZoneDimmed).toBe(false);
      expect(m.material.color.getHex()).toBe(snap.colorHex);
      expect(m.material.opacity).toBe(snap.opacity);
      expect(m.material.emissive.getHex()).toBe(snap.emissiveHex);
      expect(m.material.emissiveIntensity).toBe(snap.emissiveIntensity);
      expect(m.scale.x).toBe(snap.scaleX);
      expect(m.scale.y).toBe(snap.scaleY);
      expect(m.scale.z).toBe(snap.scaleZ);
    }
  });
});

describe('M2 — F7: Surface/Color & Ghost X-Ray Engine (applyModelColorMode)', () => {
  test('switches verified <-> gray_cad and ghost / frame_only X-Ray without cross-bleeding gold/accent, Group.visible, decals, or sprues', () => {
    const gundamRoot = new THREE.Group();
    const { parts } = buildSculptedNuGundam(gundamRoot, KIT);

    const modelMeshes = [];
    const edgeLines = [];
    gundamRoot.traverse((obj) => {
      if (obj.isMesh && !obj.userData?.skipColorMode) {
        modelMeshes.push(obj);
      } else if (obj.isLineSegments && obj.userData?.isEdgeLine) {
        edgeLines.push(obj);
      }
    });

    expect(modelMeshes.length).toBe(741);
    expect(edgeLines.length).toBe(508);

    const outerMeshes = modelMeshes.filter((m) => m.userData._matType === 'armor' || m.userData._matType === 'navy');
    const innerMeshes = modelMeshes.filter((m) => m.userData._matType !== 'armor' && m.userData._matType !== 'navy');
    expect(outerMeshes.length).toBe(382);
    expect(innerMeshes.length).toBe(359);

    // Snapshot initial verified state for bit-exact round-trip check
    const initialMeshSnap = modelMeshes.map((m) => ({
      mesh: m,
      mat: m.material,
      opacity: m.material.opacity,
      transparent: m.material.transparent,
      depthWrite: m.material.depthWrite,
      visible: m.visible,
      renderOrder: m.renderOrder
    }));
    const initialLineSnap = edgeLines.map((l) => ({
      line: l,
      mat: l.material,
      opacity: l.material.opacity,
      visible: l.visible
    }));

    // Pre-hide a part group and put decals in snap-build batch_end mode (2 visible, 42 hidden)
    parts[0].group.visible = false;
    parts[15].group.visible = false;
    applyModelDecalMode(gundamRoot, 'batch_end', { inMasterPass: false });

    // Build a sprue frame to ensure sprue plastic materials are 100% isolated from X-Ray ghosting
    const sprueRoot = new THREE.Group();
    const step1Parts = parts.filter((p) => p.step === '1-1');
    buildStepSprueFrame(sprueRoot, step1Parts, KIT, new Set());

    // 1. gray_cad + off: 4-tone primer CAD & 48° charcoal edge contrast (opacity 0.24)
    applyModelColorMode(gundamRoot, 'gray_cad', { xrayMode: 'off' });
    expect(edgeLines.every((l) => l.visible && l.material.opacity === 0.24)).toBe(true);
    expect(outerMeshes.every((m) => m.visible && m.material.userData?.isGrayCad === true && m.material.opacity === 1)).toBe(true);

    // 2. verified + ghost: outer 382 at opacity 0.16, inner 359 non-ghosted
    applyModelColorMode(gundamRoot, 'verified', { xrayMode: 'ghost' });
    for (const m of outerMeshes) {
      expect(m.visible).toBe(true);
      expect(m.material.transparent).toBe(true);
      expect(m.material.opacity).toBe(0.16);
      expect(m.material.depthWrite).toBe(false);
      expect(m.renderOrder).toBe(1);
    }
    for (const m of innerMeshes) {
      expect(m.visible).toBe(true);
      expect(m.material.userData?.isGhostXray).not.toBe(true);
      if (!String(m.userData._matType).startsWith('clear_')) {
        expect(m.material.opacity).toBe(1);
        expect(m.material.transparent).toBe(false);
      }
    }

    // 3. gray_cad + ghost (via 2nd-arg options object): gold & accent MUST remain solid opaque (NOT ghosted via CAD mid_fs!)
    applyModelColorMode(gundamRoot, { mode: 'gray_cad', xrayMode: 'ghost' });
    const goldAndAccentMeshes = innerMeshes.filter((m) => m.userData._matType === 'gold' || m.userData._matType === 'accent');
    expect(goldAndAccentMeshes.length).toBe(143);
    for (const m of goldAndAccentMeshes) {
      expect(m.visible).toBe(true);
      expect(m.material.opacity).toBe(1);
      expect(m.material.transparent).toBe(false);
      expect(m.material.depthWrite).toBe(true);
    }
    for (const m of outerMeshes) {
      expect(m.visible).toBe(true);
      expect(m.material.opacity).toBe(0.16);
      expect(m.material.transparent).toBe(true);
      expect(m.material.depthWrite).toBe(false);
    }

    // Mixed-material Step 5-2 B1(16) / B1(3) (runner B1 'armor', child meshes '_matType === frame') must stay solid!
    const thighCoreParts = parts.filter((p) => p.step === '5-2' && p.runner === 'B1');
    expect(thighCoreParts.length).toBe(4);
    for (const tp of thighCoreParts) {
      tp.group.traverse((obj) => {
        if (obj.isMesh && !obj.userData?.skipColorMode) {
          expect(obj.visible).toBe(true);
          expect(obj.material.opacity).toBe(1);
          expect(obj.material.transparent).toBe(false);
        }
      });
    }

    // 4. frame_only: outer 382 meshes & their edge lines hidden; inner 359 meshes visible
    applyModelColorMode(gundamRoot, 'verified', { xrayMode: 'frame_only' });
    expect(outerMeshes.every((m) => m.visible === false)).toBe(true);
    expect(innerMeshes.every((m) => m.visible === true)).toBe(true);
    for (const l of edgeLines) {
      const pType = l.parent?.userData?._matType;
      if (pType === 'armor' || pType === 'navy') {
        expect(l.visible).toBe(false);
      } else {
        expect(l.visible).toBe(true);
      }
    }

    // Check orthogonality: Group.visible untouched, decals untouched, sprue plastic untouched
    expect(parts[0].group.visible).toBe(false);
    expect(parts[15].group.visible).toBe(false);
    let visibleDecals = 0;
    gundamRoot.traverse((obj) => {
      if (obj.isMesh && obj.userData?.isDecal && obj.visible) visibleDecals++;
    });
    expect(visibleDecals).toBe(2);

    sprueRoot.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material.userData?.matType === 'armor') {
        expect(obj.material.opacity).toBe(1);
        expect(obj.material.transparent).toBe(false);
      }
    });

    // 5. Return to verified + off -> bit-exact restoration of all 741 meshes & 508 edge lines
    applyModelColorMode(gundamRoot, 'verified');
    for (const snap of initialMeshSnap) {
      expect(snap.mesh.material).toBe(snap.mat);
      expect(snap.mesh.material.opacity).toBe(snap.opacity);
      expect(snap.mesh.material.transparent).toBe(snap.transparent);
      expect(snap.mesh.material.depthWrite).toBe(snap.depthWrite);
      expect(snap.mesh.visible).toBe(snap.visible);
      expect(snap.mesh.renderOrder).toBe(snap.renderOrder);
    }
    for (const snap of initialLineSnap) {
      expect(snap.line.material).toBe(snap.mat);
      expect(snap.line.material.opacity).toBe(snap.opacity);
      expect(snap.line.visible).toBe(snap.visible);
    }
  });
});

describe('M2 — F5: Zero-Leak Pooled 3D Sprue & Hangar Side-Rack Framing', () => {
  test('SHARED_SPRUE_GEOS and disposeTransientGroup dispose transient resources once while protecting shared pools', () => {
    const geoKeys = Object.keys(SHARED_SPRUE_GEOS);
    expect(geoKeys).toEqual(['plane', 'box', 'cylY10', 'cylX10', 'cylY8', 'cylX8', 'gateNub', 'cutRing', 'cornerSphere']);
    for (const k of geoKeys) {
      expect(SHARED_SPRUE_GEOS[k]).toBeInstanceOf(THREE.BufferGeometry);
      expect(SHARED_SPRUE_GEOS[k].userData.isShared).toBe(true);
    }

    let sharedGeoDisposed = 0;
    let transientGeoDisposed = 0;
    let sharedMatDisposed = 0;
    let transientMat1Disposed = 0;
    let transientMat2Disposed = 0;
    let sharedTexDisposed = 0;
    let transientMapDisposed = 0;
    let transientAlphaDisposed = 0;

    const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
    sharedGeo.userData.isShared = true;
    sharedGeo.dispose = () => { sharedGeoDisposed++; };

    const transientGeo = new THREE.BoxGeometry(1, 1, 1);
    transientGeo.dispose = () => { transientGeoDisposed++; };

    const sharedTex = new THREE.Texture();
    sharedTex.userData.isShared = true;
    sharedTex.dispose = () => { sharedTexDisposed++; };

    const transientMap = new THREE.Texture();
    transientMap.dispose = () => { transientMapDisposed++; };

    const transientAlpha = new THREE.Texture();
    transientAlpha.dispose = () => { transientAlphaDisposed++; };

    const sharedMat = new THREE.MeshBasicMaterial({ map: sharedTex });
    sharedMat.userData.isShared = true;
    sharedMat.dispose = () => { sharedMatDisposed++; };

    const transientMat1 = new THREE.MeshStandardMaterial({
      map: transientMap,
      emissiveMap: sharedTex,
      alphaMap: transientAlpha
    });
    transientMat1.dispose = () => { transientMat1Disposed++; };

    const transientMat2 = new THREE.LineBasicMaterial();
    transientMat2.dispose = () => { transientMat2Disposed++; };

    const root = new THREE.Group();
    // Duplicate references across multiple children to verify Set deduplication (disposed once, not twice!)
    root.add(new THREE.Mesh(sharedGeo, sharedMat));
    root.add(new THREE.Mesh(transientGeo, [sharedMat, transientMat1]));
    root.add(new THREE.Mesh(transientGeo, transientMat1));
    root.add(new THREE.LineSegments(transientGeo, transientMat2));

    disposeTransientGroup(root);

    expect(root.children.length).toBe(0);
    expect(sharedGeoDisposed).toBe(0);
    expect(sharedMatDisposed).toBe(0);
    expect(sharedTexDisposed).toBe(0);
    expect(transientGeoDisposed).toBe(1);
    expect(transientMat1Disposed).toBe(1);
    expect(transientMat2Disposed).toBe(1);
    expect(transientMapDisposed).toBe(1);
    expect(transientAlphaDisposed).toBe(1);
  });

  test('2 full 96-step passes with DOM CanvasTexture context allocate 0 new Geometries, Materials, or Textures on steady-state Pass 2', () => {
    const prevDoc = globalThis.document;
    globalThis.document = createMockCanvas2DDocument();

    try {
      const gundamRoot = new THREE.Group();
      const { parts } = buildSculptedNuGundam(gundamRoot, KIT);
      const stepSprueRoot = new THREE.Group();
      const allSteps = collectAll96Steps();
      expect(allSteps.length).toBe(96);

      const pass1Geos = new Set();
      const pass1Mats = new Set();
      const pass1Texs = new Set();

      const recordTreeResources = (root, geoSet, matSet, texSet) => {
        root.traverse((obj) => {
          if (obj === root) return;
          if (obj.geometry) {
            expect(obj.geometry.userData?.isShared).toBe(true);
            geoSet.add(obj.geometry.uuid);
          }
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              expect(mat.userData?.isShared).toBe(true);
              matSet.add(mat.uuid);
              if (mat.map) {
                expect(mat.map.userData?.isShared).toBe(true);
                texSet.add(mat.map.uuid);
              }
            }
          }
        });
      };

      // Pass 1: Warm-up across all 96 steps
      const cutPass1 = new Set();
      for (const st of allSteps) {
        const stepParts = parts.filter((p) => p.step === st.step);
        buildStepSprueFrame(stepSprueRoot, stepParts, KIT, cutPass1, { isFullCinema: true });
        if (stepParts.length > 0) {
          expect(stepSprueRoot.children.length).toBe(1);
        } else {
          expect(stepSprueRoot.children.length).toBe(0);
        }
        recordTreeResources(stepSprueRoot, pass1Geos, pass1Mats, pass1Texs);
        for (const rp of st.rawParts) {
          cutPass1.add(`${rp[0]}:${rp[1]}`);
        }
      }

      // Pass 1 must have generated real CanvasTextures via our mocked 2D canvas and <= 15 pooled geometries
      expect(pass1Geos.size).toBeLessThanOrEqual(15);
      expect(pass1Texs.size).toBeGreaterThan(150);

      // Pass 2: Steady-state replay across all 96 steps — ZERO new UUIDs allowed!
      const pass2Geos = new Set();
      const pass2Mats = new Set();
      const pass2Texs = new Set();
      const cutPass2 = new Set();

      for (const st of allSteps) {
        const stepParts = parts.filter((p) => p.step === st.step);
        buildStepSprueFrame(stepSprueRoot, stepParts, KIT, cutPass2, { isFullCinema: true });
        recordTreeResources(stepSprueRoot, pass2Geos, pass2Mats, pass2Texs);
        for (const rp of st.rawParts) {
          cutPass2.add(`${rp[0]}:${rp[1]}`);
        }
      }

      const newGeos = [...pass2Geos].filter((id) => !pass1Geos.has(id));
      const newMats = [...pass2Mats].filter((id) => !pass1Mats.has(id));
      const newTexs = [...pass2Texs].filter((id) => !pass1Texs.has(id));

      expect(newGeos.length).toBe(0);
      expect(newMats.length).toBe(0);
      expect(newTexs.length).toBe(0);
    } finally {
      if (prevDoc === undefined) {
        delete globalThis.document;
      } else {
        globalThis.document = prevDoc;
      }
    }
  });

  test('cutRing scale is isolated inside ringHolder and omitted-opts default framing remains backward-compatible', () => {
    const gundamRoot = new THREE.Group();
    const { parts } = buildSculptedNuGundam(gundamRoot, KIT);
    const stepParts = parts.filter((p) => p.step === '1-1');

    const sprueRoot = new THREE.Group();
    const res = buildStepSprueFrame(sprueRoot, stepParts, KIT, new Set());

    expect(res.frameGroup.position.length()).toBe(0);
    expect(res.runnerFrames.length).toBe(5);
    expect(res.cutRings.length).toBe(stepParts.length * 2);

    for (const p of stepParts) {
      expect(p.sprueSlotPos).toBeInstanceOf(THREE.Vector3);
      expect(Number.isFinite(p.sprueSlotPos.x)).toBe(true);
    }

    for (const cr of res.cutRings) {
      expect(cr.mesh.scale.x).toBe(1);
      expect(cr.mesh.scale.y).toBe(1);
      expect(cr.mesh.scale.z).toBe(1);
      const holderScale = cr.mesh.parent.scale.x;
      expect(holderScale).toBeGreaterThan(0.15);
      expect(holderScale).toBeLessThan(0.45);

      // Simulate client.js per-frame pulse overwrite: cr.mesh.scale.setScalar(1.25)
      cr.mesh.scale.setScalar(1.25);
      cr.mesh.parent.updateMatrixWorld(true);
      const worldScale = new THREE.Vector3();
      cr.mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), worldScale);
      expect(worldScale.x).toBeCloseTo(holderScale * 1.25, 6);
    }
  });

  test('Hangar Side-Rack Framing across all 96 steps avoids floor, clears RX-93 torso/parts, and keeps runner signs front-facing', () => {
    const gundamRoot = new THREE.Group();
    const { parts } = buildSculptedNuGundam(gundamRoot, KIT);
    gundamRoot.updateMatrixWorld(true);

    // Precompute world Box3 for all 329 sculpted RX-93 parts (including core torso Sec 1, 2, 4, 5, 6, 7, 9)
    const allPartBoxes = parts.map((p) => ({
      part: p,
      box: new THREE.Box3().setFromObject(p.group)
    }));

    const allSteps = collectAll96Steps();
    const sprueRoot = new THREE.Group();

    const getFallbackCinemaCam = (secId) => {
      if (secId <= 1) return new THREE.Vector3(1.85, 8.88, 3.05);
      if (secId <= 2) return new THREE.Vector3(3.25, 8.05, 5.25);
      if (secId <= 3) return new THREE.Vector3(5.45, 7.95, 7.85);
      if (secId <= 4) return new THREE.Vector3(5.95, 7.25, 9.65);
      if (secId <= 10) return new THREE.Vector3(7.65, 6.85, 16.40);
      return new THREE.Vector3(...SECTION_WORKBENCH_CENTERS[12].camPos);
    };

    const cameraModes = [
      {
        name: 'default isFullCinema',
        makeOpts: () => ({ isFullCinema: true }),
        getCam: (secId) => getFallbackCinemaCam(secId)
      },
      {
        name: 'front wide cinema camera',
        makeOpts: () => ({ isFullCinema: true, activeCamPos: [7.65, 6.85, 16.40], activeTarget: [0, 5.10, -0.15] }),
        getCam: () => new THREE.Vector3(7.65, 6.85, 16.40)
      },
      {
        name: 'rear-quarter director camera (Mục 6/7/9)',
        makeOpts: () => ({ isFullCinema: true, activeCamPos: [-5.60, 7.50, -8.20], activeTarget: [0, 7.10, -1.05] }),
        getCam: () => new THREE.Vector3(-5.60, 7.50, -8.20)
      }
    ];

    for (const mode of cameraModes) {
      const cutSet = new Set();
      for (const st of allSteps) {
        const stepParts = parts.filter((p) => p.step === st.step);
        const res = buildStepSprueFrame(sprueRoot, stepParts, KIT, cutSet, mode.makeOpts());
        sprueRoot.updateMatrixWorld(true);

        if (stepParts.length > 0) {
          const camPos = mode.getCam(st.secId);
          expect(res.runnerFrames.length).toBeGreaterThan(0);

          for (const rf of res.runnerFrames) {
            const rBox = new THREE.Box3().setFromObject(rf.group);

            // 1. Floor clearance: min.y >= 0.15
            expect(rBox.min.y).toBeGreaterThanOrEqual(0.15);

            // 2. Torso cylinder radial XZ clearance >= 2.40 across the ENTIRE runner Box3
            const clampedX = THREE.MathUtils.clamp(0, rBox.min.x, rBox.max.x);
            const clampedZ = THREE.MathUtils.clamp(0, rBox.min.z, rBox.max.z);
            expect(Math.hypot(clampedX, clampedZ)).toBeGreaterThanOrEqual(2.40);

            // 3. Zero intersections against ALL 329 RX-93 parts (including Sec 1, 2, 4, 5, 6, 7, 9 torso/backpack/weapons)
            for (const pb of allPartBoxes) {
              expect(rBox.intersectsBox(pb.box)).toBe(false);
            }

            // 4. Unmirrored front-facing runner header sign (world +Z normal dot toCam > 0.5)
            const rotMat = new THREE.Matrix4().extractRotation(rf.group.matrixWorld);
            const signNormal = new THREE.Vector3(0, 0, 1).applyMatrix4(rotMat).normalize();
            const toCam = camPos.clone().sub(rf.tagPos).normalize();
            expect(signNormal.dot(toCam)).toBeGreaterThan(0.5);
          }

          // 5. Simulate client.js fade-out shrink (frameGroup.scale.setScalar(0.84)) and confirm rack stays outside torso
          res.frameGroup.scale.setScalar(0.84);
          sprueRoot.updateMatrixWorld(true);
          for (const rf of res.runnerFrames) {
            const shrunkBox = new THREE.Box3().setFromObject(rf.group);
            const cx = THREE.MathUtils.clamp(0, shrunkBox.min.x, shrunkBox.max.x);
            const cz = THREE.MathUtils.clamp(0, shrunkBox.min.z, shrunkBox.max.z);
            expect(Math.hypot(cx, cz)).toBeGreaterThanOrEqual(2.40);
          }
        }

        for (const rp of st.rawParts) {
          cutSet.add(`${rp[0]}:${rp[1]}`);
        }
      }
    }
  });
});
