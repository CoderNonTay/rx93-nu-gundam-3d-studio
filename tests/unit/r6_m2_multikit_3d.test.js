import { afterAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';

import LEGACY_RX93_KIT from '../../src/kit_complete.json';
import {
  VERIFIED_RUNNER_OVERRIDES,
  shouldUseLegacyRx93Overrides,
  resolveRunnerMeta,
  getRunnerMaterial,
  setEdgeLineTheme,
  getEdgeLineThemeState,
  applyModelColorMode,
  applyModelDecalMode,
  buildStepSprueFrame,
  disposeModelRoot
} from '../../src/sculptParts.js';
import {
  buildKit3DModel,
  buildProceduralMechaKit,
  disposeModelRoot as registryDisposeModelRoot
} from '../../src/kit3dRegistry.js';
import {
  STUDIO_THEME_PRESETS,
  createStudioEnvironment,
  initStudioEnvironmentIBL,
  applyStudioEnvironmentIntensity,
  createContactAOFloorDisc,
  createThemeAwareHangarGrid,
  applyStudioThemeToScene,
  attachViewportResizeObserver,
  setupSidebarResizeObserver,
  initWebGLFallbackRetry
} from '../../src/ui/shell3dEnhancements.js';

const ROOT_DIR = join(import.meta.dir, '..', '..');
const CATALOG = JSON.parse(readFileSync(join(ROOT_DIR, 'public/kits/index.json'), 'utf8'));
const KITS_BY_ID = Object.fromEntries(
  CATALOG.kits.map((entry) => {
    const absPath = join(ROOT_DIR, 'public', entry.dataPath.replace(/^\//, ''));
    return [entry.id, JSON.parse(readFileSync(absPath, 'utf8'))];
  })
);
const ALL_KIT_IDS = CATALOG.kits.map((k) => k.id);

function createRecordingMockCanvas2DDocument() {
  const drawLog = [];
  const doc = {
    drawLog,
    createElement(tag) {
      if (String(tag).toLowerCase() !== 'canvas') return {};
      const canvas = {
        width: 256,
        height: 256,
        _ops: [],
        getContext(type) {
          if (type !== '2d') return null;
          const ctx = {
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
            fillRect(x, y, w, h) {
              const rec = { op: 'fillRect', fillStyle: this.fillStyle, x, y, w, h };
              canvas._ops.push(rec);
              drawLog.push(rec);
            },
            strokeRect(x, y, w, h) {
              const rec = { op: 'strokeRect', strokeStyle: this.strokeStyle, x, y, w, h };
              canvas._ops.push(rec);
              drawLog.push(rec);
            },
            beginPath() {},
            closePath() {},
            moveTo() {},
            lineTo() {},
            quadraticCurveTo() {},
            bezierCurveTo() {},
            arc() {},
            ellipse() {},
            rect() {},
            fill() {
              const rec = { op: 'fill', fillStyle: this.fillStyle };
              canvas._ops.push(rec);
              drawLog.push(rec);
            },
            stroke() {
              const rec = { op: 'stroke', strokeStyle: this.strokeStyle, lineWidth: this.lineWidth };
              canvas._ops.push(rec);
              drawLog.push(rec);
            },
            clip() {},
            translate() {},
            rotate() {},
            scale() {},
            setTransform() {},
            fillText(text, x, y, maxWidth) {
              const rec = { op: 'fillText', text: String(text), fillStyle: this.fillStyle, font: this.font, x, y, maxWidth };
              canvas._ops.push(rec);
              drawLog.push(rec);
            },
            strokeText() {},
            measureText(str) {
              return { width: String(str || '').length * 8 };
            },
            createLinearGradient() {
              const stops = [];
              return {
                _stops: stops,
                addColorStop(offset, color) { stops.push([offset, color]); }
              };
            },
            createRadialGradient() {
              const stops = [];
              return {
                _stops: stops,
                addColorStop(offset, color) { stops.push([offset, color]); }
              };
            }
          };
          return ctx;
        }
      };
      return canvas;
    }
  };
  return doc;
}

function collectKitSteps(kitData) {
  const steps = [];
  for (const sec of kitData.sections || []) {
    for (const st of sec.steps || []) {
      steps.push({ secId: sec.id, step: st.step, rawParts: st.parts || [], isCombineStep: Boolean(st.isCombineStep) });
    }
  }
  return steps;
}

function computeSrgbChromaUnderLinearLight(albedoHex, lightLinearRgb) {
  const albedo = new THREE.Color(albedoHex); // converts sRGB hex -> linear
  const lit = new THREE.Color(
    Math.min(1, albedo.r * lightLinearRgb[0]),
    Math.min(1, albedo.g * lightLinearRgb[1]),
    Math.min(1, albedo.b * lightLinearRgb[2])
  );
  const srgb = {};
  lit.getRGB(srgb, THREE.SRGBColorSpace);
  const r = srgb.r * 255;
  const g = srgb.g * 255;
  const b = srgb.b * 255;
  return Math.max(r, g, b) - Math.min(r, g, b);
}

// Restore default dark edge-line theme so global LINE_DARK/LINE_LIGHT state stays clean for other suites!
afterAll(() => {
  setEdgeLineTheme('dark');
});

describe('R6-M2 — 1. All 6 Real Brand Kits Build Valid, Grounded, Layered & Distinct 3D Models', () => {
  test('buildKit3DModel builds all 6 catalog kits cleanly with grounded bounds, inner+outer layers & distinct silhouettes', () => {
    expect(ALL_KIT_IDS).toEqual([
      'rx93-nu-verka',
      'rx78-beyond-global',
      'mnq-xh05-aobing',
      'inera-ruling-type01',
      'snaa-yr04-lancelot',
      'koto-fa001-stylet-xf3'
    ]);
    expect(registryDisposeModelRoot).toBe(disposeModelRoot);

    const silhouetteFingerprints = new Map();

    for (const kitId of ALL_KIT_IDS) {
      const kitData = KITS_BY_ID[kitId];
      const root = new THREE.Group();
      const bundle = buildKit3DModel(kitId, root, kitData);
      root.updateMatrixWorld(true);

      expect(bundle.kitId).toBe(kitId);
      expect(Array.isArray(bundle.parts)).toBe(true);
      expect(bundle.parts.length).toBeGreaterThan(20);
      expect(bundle.sectionCenters).toBeDefined();
      expect(bundle.sectionCenters.full).toBeDefined();
      expect(bundle.combineAnimations).toBeDefined();
      expect(Array.isArray(bundle.decalZones)).toBe(true);
      expect(bundle.floorBaseSteps).toBeInstanceOf(Set);
      expect(Array.isArray(bundle.sideRackObstacles)).toBe(true);
      expect(bundle.sideRackObstacles.length).toBeGreaterThan(0);

      for (const sec of kitData.sections) {
        const sc = bundle.sectionCenters[sec.id];
        expect(sc).toBeDefined();
        expect(sc.target.every(Number.isFinite)).toBe(true);
        expect(sc.camPos.every(Number.isFinite)).toBe(true);
      }

      let outerCount = 0;
      let innerCount = 0;
      let totalVerts = 0;

      for (const p of bundle.parts) {
        expect(typeof p.step).toBe('string');
        expect(Number.isFinite(p.secId)).toBe(true);
        expect(p.seqOrder).toBeGreaterThanOrEqual(1);
        expect(p.seqOrder).toBeLessThanOrEqual(4);
        expect(p.homePos).toBeInstanceOf(THREE.Vector3);
        expect(p.explodeVec).toBeInstanceOf(THREE.Vector3);
        expect(Number.isFinite(p.homePos.x) && Number.isFinite(p.homePos.y) && Number.isFinite(p.homePos.z)).toBe(true);
        expect(Number.isFinite(p.explodeVec.x) && Number.isFinite(p.explodeVec.y) && Number.isFinite(p.explodeVec.z)).toBe(true);
        expect(p.explodeVec.length()).toBeGreaterThan(0.05);
        // Group root rotation must stay (0,0,0) because client.js resets p.group.rotation
        expect(p.group.rotation.x).toBe(0);
        expect(p.group.rotation.y).toBe(0);
        expect(p.group.rotation.z).toBe(0);

        let nonDecalMeshes = 0;
        p.group.traverse((obj) => {
          if (obj.isMesh && !obj.userData?.isDecal) {
            nonDecalMeshes += 1;
            const posAttr = obj.geometry?.attributes?.position;
            expect(posAttr && posAttr.count > 0).toBe(true);
            totalVerts += posAttr.count;
            const mt = obj.userData?._matType || obj.material?.userData?.matType;
            if (mt === 'armor' || mt === 'navy') outerCount += 1;
            else innerCount += 1;
          }
        });
        expect(nonDecalMeshes).toBeGreaterThanOrEqual(1);
      }

      // Distinct outer + inner layers for X-Ray ghost & frame_only
      expect(outerCount).toBeGreaterThan(10);
      expect(innerCount).toBeGreaterThan(10);

      // Model grounded cleanly on or above the hangar floor
      const modelBox = new THREE.Box3().setFromObject(root);
      expect(modelBox.isEmpty()).toBe(false);
      expect(modelBox.min.y).toBeGreaterThanOrEqual(-0.04);
      expect(modelBox.max.y).toBeGreaterThan(8.2);

      const size = modelBox.getSize(new THREE.Vector3());
      silhouetteFingerprints.set(kitId, {
        w: +size.x.toFixed(2),
        h: +size.y.toFixed(2),
        d: +size.z.toFixed(2),
        parts: bundle.parts.length,
        verts: totalVerts
      });

      disposeModelRoot(root);
    }

    // Verify all 6 kits produce distinct geometric fingerprints (not cloned placeholders!)
    const uniqueGeoms = new Set([...silhouetteFingerprints.values()].map((f) => `${f.w}_${f.h}_${f.d}_${f.verts}`));
    expect(uniqueGeoms.size).toBe(6);
  });
});

describe('R6-M2 — 2. Airtight RX-93 Override Decoupling & Custom Clear Hex Integrity', () => {
  test('shouldUseLegacyRx93Overrides gates strictly to RX-93 and never bleeds into other 5 brand kits', () => {
    expect(shouldUseLegacyRx93Overrides(LEGACY_RX93_KIT)).toBe(true);
    expect(shouldUseLegacyRx93Overrides(KITS_BY_ID['rx93-nu-verka'])).toBe(true);
    expect(shouldUseLegacyRx93Overrides(null)).toBe(true);
    expect(shouldUseLegacyRx93Overrides(LEGACY_RX93_KIT.runners)).toBe(true);

    // Explicit flag override always wins
    expect(shouldUseLegacyRx93Overrides(KITS_BY_ID['rx93-nu-verka'], { useLegacyRx93Overrides: false })).toBe(false);
    expect(shouldUseLegacyRx93Overrides(KITS_BY_ID['rx78-beyond-global'], { useRx93Overrides: true })).toBe(true);

    for (const kitId of ALL_KIT_IDS.filter((id) => id !== 'rx93-nu-verka')) {
      expect(shouldUseLegacyRx93Overrides(KITS_BY_ID[kitId])).toBe(false);
      expect(shouldUseLegacyRx93Overrides(KITS_BY_ID[kitId].runners)).toBe(false);
    }

    // Synthetic future 37-runner kit with distinct id MUST NOT receive RX-93 overrides
    const fake37 = { id: 'custom-37-kit', runners: { ...VERIFIED_RUNNER_OVERRIDES } };
    expect(shouldUseLegacyRx93Overrides(fake37)).toBe(false);
  });

  test('non-RX-93 runners render true kit colors across bare getRunnerMaterial, buildKit3DModel, and buildStepSprueFrame', () => {
    const checks = [
      { kitId: 'rx78-beyond-global', runner: 'A2', expectedHex: '#dc2626', expectedMat: 'armor' },
      { kitId: 'rx78-beyond-global', runner: 'B1', expectedHex: '#1d4ed8', expectedMat: 'navy' },
      { kitId: 'rx78-beyond-global', runner: 'SB-13', expectedHex: '#fb7185', expectedMat: 'clear_pink' },
      { kitId: 'mnq-xh05-aobing', runner: 'D1', expectedHex: '#eab308', expectedMat: 'gold' },
      { kitId: 'mnq-xh05-aobing', runner: 'G1', expectedHex: '#0369a1', expectedMat: 'navy' },
      { kitId: 'mnq-xh05-aobing', runner: 'H1', expectedHex: '#38bdf8', expectedMat: 'clear_cyan' },
      { kitId: 'inera-ruling-type01', runner: 'A2', expectedHex: '#94a3b8', expectedMat: 'armor' },
      { kitId: 'inera-ruling-type01', runner: 'D1', expectedHex: '#d97706', expectedMat: 'gold' },
      { kitId: 'inera-ruling-type01', runner: 'E1', expectedHex: '#cbd5e1', expectedMat: 'metal' },
      { kitId: 'snaa-yr04-lancelot', runner: 'H', expectedHex: '#a78bfa', expectedMat: 'clear_cyan' },
      { kitId: 'koto-fa001-stylet-xf3', runner: 'FA-CORE', expectedHex: '#3b4252', expectedMat: 'frame' },
      { kitId: 'koto-fa001-stylet-xf3', runner: 'K', expectedHex: '#22c55e', expectedMat: 'clear_green' }
    ];

    for (const c of checks) {
      const kitData = KITS_BY_ID[c.kitId];
      // 1. Bare resolveRunnerMeta & getRunnerMaterial (no opts!)
      const meta = resolveRunnerMeta(c.runner, kitData.runners);
      expect(meta.color.toLowerCase()).toBe(c.expectedHex);
      expect(meta.mat).toBe(c.expectedMat);

      const mat = getRunnerMaterial(c.runner, kitData.runners);
      expect(`#${mat.color.getHexString()}`).toBe(c.expectedHex);
      expect(mat.userData.matType).toBe(c.expectedMat);

      // 2. Inside buildKit3DModel & buildStepSprueFrame
      const root = new THREE.Group();
      const bundle = buildKit3DModel(c.kitId, root, kitData);
      const matchingPart = bundle.parts.find((p) => p.runner === c.runner);
      expect(matchingPart).toBeDefined();
      expect(matchingPart.matType).toBe(c.expectedMat);

      const stepParts = bundle.parts.filter((p) => p.step === matchingPart.step);
      const sprueRoot = new THREE.Group();
      const sprueRes = buildStepSprueFrame(sprueRoot, stepParts, kitData, new Set(), {
        isFullCinema: true,
        sectionCenters: bundle.sectionCenters,
        obstacles: bundle.sideRackObstacles,
        theme: 'light'
      });
      const rf = sprueRes.runnerFrames.find((f) => f.runner === c.runner);
      expect(rf).toBeDefined();

      // Verify outer perimeter sprue bar uses the true kit runner color, NOT RX-93's override!
      const barMesh = rf.group.children.find((ch) => ch.isMesh && ch.material?.userData?.baseColor);
      expect(barMesh).toBeDefined();
      expect(`#${barMesh.material.color.getHexString()}`).toBe(c.expectedHex);

      disposeModelRoot(root);
    }

    // Confirm RX-93 clear materials stay bit-exact
    const rxG5 = getRunnerMaterial('G5', LEGACY_RX93_KIT.runners);
    const rxG6 = getRunnerMaterial('G6', LEGACY_RX93_KIT.runners);
    const rxF3 = getRunnerMaterial('F3', LEGACY_RX93_KIT.runners);
    expect(`#${rxG5.color.getHexString()}`).toBe('#10b981');
    expect(`#${rxG5.emissive.getHexString()}`).toBe('#059669');
    expect(`#${rxG6.color.getHexString()}`).toBe('#fb7185');
    expect(`#${rxG6.emissive.getHexString()}`).toBe('#f43f5e');
    expect(`#${rxF3.color.getHexString()}`).toBe('#bae6fd');
    expect(`#${rxF3.emissive.getHexString()}`).toBe('#000000');
  });
});

describe('R6-M2 — 3. Special Deployables (funnelUnits) Zero-Collision Contract Across All 6 Kits', () => {
  test('registers exact deployable counts with non-null hingeGroup and 0 inter-unit / body collisions', () => {
    const expectedCounts = {
      'rx93-nu-verka': { count: 12, readyStep: '11-7' },
      'rx78-beyond-global': { count: 0, readyStep: null },
      'mnq-xh05-aobing': { count: 6, readyStep: '7-2' },
      'inera-ruling-type01': { count: 2, readyStep: '6-3' },
      'snaa-yr04-lancelot': { count: 0, readyStep: null },
      'koto-fa001-stylet-xf3': { count: 2, readyStep: '6-3' }
    };

    for (const [kitId, expected] of Object.entries(expectedCounts)) {
      const root = new THREE.Group();
      const bundle = buildKit3DModel(kitId, root, KITS_BY_ID[kitId]);
      expect(bundle.funnelUnits.length).toBe(expected.count);
      expect(bundle.capabilities.specialDeployReadyStep).toBe(expected.readyStep);
      expect(bundle.capabilities.hasSpecialDeploy).toBe(expected.count > 0);

      if (expected.count > 0) {
        const deployedGroups = new Set(bundle.funnelUnits.map((fu) => fu.bladeGroup));
        const bodyParts = bundle.parts.filter(
          (p) => !deployedGroups.has(p.group) && p.secId <= 5
        );
        root.updateMatrixWorld(true);
        const bodyBoxes = bodyParts.map((p) => new THREE.Box3().setFromObject(p.group));

        // Deploy every unit exactly as client.js updateFunnelUnitsPose does
        const unitBoxes = [];
        for (const fu of bundle.funnelUnits) {
          expect(fu.hingeGroup).toBeTruthy();
          expect(fu.group).toBe(fu.bladeGroup);
          expect(fu.home).toBeInstanceOf(THREE.Vector3);
          expect(fu.restPos).toBeInstanceOf(THREE.Vector3);
          expect(fu.attackPos).toBeInstanceOf(THREE.Vector3);
          expect(fu.attackOffset).toBeInstanceOf(THREE.Vector3);
          expect(fu.restRot).toBeInstanceOf(THREE.Euler);
          expect(fu.attackRot).toBeInstanceOf(THREE.Euler);
          expect(Number.isFinite(fu.cFoldAngle)).toBe(true);
          expect(fu.cFoldAngle).toBeGreaterThan(0);

          fu.bladeGroup.position.copy(fu.restPos).add(fu.attackOffset);
          fu.hingeGroup.position.copy(fu.bladeGroup.position);
          fu.bladeGroup.rotation.copy(fu.attackRot);
          fu.hingeGroup.rotation.copy(fu.attackRot);
          const up = fu.upperPivot || fu.upperBlade || fu.bladeGroup.userData?.upperPivot;
          const dn = fu.lowerPivot || fu.lowerBlade || fu.bladeGroup.userData?.lowerPivot;
          if (up && dn) {
            up.rotation.z = -fu.sideSign * fu.cFoldAngle;
            dn.rotation.z = fu.sideSign * fu.cFoldAngle;
          }
          if (fu.endLockGroup) {
            const lockOff = new THREE.Vector3(0, 0, -0.12).applyEuler(fu.attackRot);
            fu.endLockGroup.position.copy(fu.bladeGroup.position).add(lockOff);
            fu.endLockGroup.rotation.copy(fu.attackRot);
          }
          if (fu.clipGroup) fu.clipGroup.visible = false;
        }
        root.updateMatrixWorld(true);

        for (const fu of bundle.funnelUnits) {
          const box = new THREE.Box3().setFromObject(fu.bladeGroup);
          expect(box.isEmpty()).toBe(false);
          expect(box.min.y).toBeGreaterThan(1.5);
          unitBoxes.push(box);

          for (const bb of bodyBoxes) {
            expect(box.intersectsBox(bb)).toBe(false);
          }
        }
        // Check 0 inter-unit collisions
        for (let i = 0; i < unitBoxes.length; i++) {
          for (let j = i + 1; j < unitBoxes.length; j++) {
            expect(unitBoxes[i].intersectsBox(unitBoxes[j])).toBe(false);
          }
        }
      }

      disposeModelRoot(root);
    }
  });
});

describe('R6-M2 — 4. Dual-Theme Multi-Kit Sprue Rack (Zero Collisions, Zero Leaks, Signal Vermilion #E5482B)', () => {
  test('renders Signal Vermilion cut rings, Light vs Dark sign cards, 0 collisions, and 0 steady-state leaks across all 6 kits', () => {
    const prevDoc = globalThis.document;
    const mockDoc = createRecordingMockCanvas2DDocument();
    globalThis.document = mockDoc;

    try {
      const sprueRoot = new THREE.Group();

      for (const kitId of ALL_KIT_IDS) {
        const kitData = KITS_BY_ID[kitId];
        const root = new THREE.Group();
        const bundle = buildKit3DModel(kitId, root, kitData);
        root.updateMatrixWorld(true);
        const allPartBoxes = bundle.parts.map((p) => new THREE.Box3().setFromObject(p.group));
        const steps = collectKitSteps(kitData);

        const pass1Geos = new Set();
        const pass1Mats = new Set();
        const pass1Texs = new Set();

        const record = (grp, gSet, mSet, tSet) => {
          grp.traverse((obj) => {
            if (obj === grp) return;
            if (obj.geometry) {
              expect(obj.geometry.userData?.isShared).toBe(true);
              gSet.add(obj.geometry.uuid);
            }
            if (obj.material) {
              const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of ms) {
                expect(m.userData?.isShared).toBe(true);
                mSet.add(m.uuid);
                if (m.map) {
                  expect(m.map.userData?.isShared).toBe(true);
                  tSet.add(m.map.uuid);
                }
              }
            }
          });
        };

        // Pass 1 across BOTH 'light' and 'dark' themes
        for (const theme of ['light', 'dark']) {
          const cutSet = new Set();
          for (const st of steps) {
            const stepParts = bundle.parts.filter((p) => p.step === st.step);
            const res = buildStepSprueFrame(sprueRoot, stepParts, kitData, cutSet, {
              isFullCinema: true,
              sectionCenters: bundle.sectionCenters,
              obstacles: bundle.sideRackObstacles,
              theme
            });
            sprueRoot.updateMatrixWorld(true);

            if (stepParts.length > 0) {
              expect(res.runnerFrames.length).toBeGreaterThan(0);
              expect(res.cutRings.length).toBe(stepParts.length * 2);

              // Signal Vermilion #E5482B cut rings
              for (const cr of res.cutRings) {
                expect(cr.mesh.material.color.getHex()).toBe(0xe5482b);
              }

              // Zero Box3 collisions against obstacles AND actual built part meshes
              for (const rf of res.runnerFrames) {
                const rBox = new THREE.Box3().setFromObject(rf.group);
                expect(rBox.min.y).toBeGreaterThanOrEqual(0.15);
                for (const ob of bundle.sideRackObstacles) {
                  expect(rBox.intersectsBox(ob)).toBe(false);
                }
                for (const pb of allPartBoxes) {
                  expect(rBox.intersectsBox(pb)).toBe(false);
                }
              }

              record(sprueRoot, pass1Geos, pass1Mats, pass1Texs);
            }
            for (const rp of st.rawParts) cutSet.add(`${rp[0]}:${rp[1]}`);
          }
        }

        // Pass 2 alternating light <-> dark: ZERO new geometries, materials, or textures!
        const pass2Geos = new Set();
        const pass2Mats = new Set();
        const pass2Texs = new Set();
        const cutPass2 = new Set();
        steps.forEach((st, idx) => {
          const stepParts = bundle.parts.filter((p) => p.step === st.step);
          const theme = idx % 2 === 0 ? 'light' : 'dark';
          buildStepSprueFrame(sprueRoot, stepParts, kitData, cutPass2, {
            isFullCinema: true,
            sectionCenters: bundle.sectionCenters,
            obstacles: bundle.sideRackObstacles,
            theme
          });
          if (stepParts.length > 0) {
            record(sprueRoot, pass2Geos, pass2Mats, pass2Texs);
          }
          for (const rp of st.rawParts) cutPass2.add(`${rp[0]}:${rp[1]}`);
        });

        expect([...pass2Geos].filter((id) => !pass1Geos.has(id)).length).toBe(0);
        expect([...pass2Mats].filter((id) => !pass1Mats.has(id)).length).toBe(0);
        expect([...pass2Texs].filter((id) => !pass1Texs.has(id)).length).toBe(0);

        disposeModelRoot(root);
      }

      // Confirm Light & Dark sign cards, Signal Vermilion border/bay-tag, and dynamic font sizing for FA-CORE & SB-13
      const fills = new Set(mockDoc.drawLog.filter((o) => o.op === 'fillRect').map((o) => o.fillStyle));
      const strokes = new Set(mockDoc.drawLog.filter((o) => o.op === 'strokeRect').map((o) => o.strokeStyle));
      expect(fills.has('#FFFFFF')).toBe(true);
      expect(fills.has('#161A22')).toBe(true);
      expect(fills.has('#E5482B')).toBe(true);
      expect(strokes.has('#E5482B')).toBe(true);

      const faCoreText = mockDoc.drawLog.find((o) => o.op === 'fillText' && o.text === 'FA-CORE');
      const sb13Text = mockDoc.drawLog.find((o) => o.op === 'fillText' && o.text === 'SB-13');
      expect(faCoreText).toBeDefined();
      expect(faCoreText.font).toContain('36px');
      expect(faCoreText.maxWidth).toBe(232);
      expect(sb13Text).toBeDefined();
      expect(sb13Text.font).toContain('44px');
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
    }
  });
});

describe('R6-M2 — 5. Color/X-Ray Modes & Kit-Branded 3D Decal Modes Across All 6 Kits', () => {
  test('applyModelColorMode & applyModelDecalMode work accurately across all 6 kits with front-facing decals', () => {
    const prevDoc = globalThis.document;
    const mockDoc = createRecordingMockCanvas2DDocument();
    globalThis.document = mockDoc;

    const expectedDecals = {
      'rx93-nu-verka': 44,
      'rx78-beyond-global': 10,
      'mnq-xh05-aobing': 20,
      'inera-ruling-type01': 16,
      'snaa-yr04-lancelot': 12,
      'koto-fa001-stylet-xf3': 14
    };

    try {
      for (const kitId of ALL_KIT_IDS) {
        const kitData = KITS_BY_ID[kitId];
        mockDoc.drawLog.length = 0;

        const root = new THREE.Group();
        const bundle = buildKit3DModel(kitId, root, kitData);
        root.updateMatrixWorld(true);

        // Non-RX-93 kits must NEVER stamp "RX-93" or "LOND BELL" onto their 3D decals!
        if (kitId !== 'rx93-nu-verka') {
          const texts = mockDoc.drawLog.filter((o) => o.op === 'fillText').map((o) => o.text);
          expect(texts.some((t) => t.includes('RX-93') || t.includes('LOND BELL'))).toBe(false);
        }

        // Verify color + X-Ray modes
        const outer = [];
        const inner = [];
        const decals = [];
        root.traverse((obj) => {
          if (!obj.isMesh) return;
          if (obj.userData?.isDecal) {
            decals.push(obj);
          } else if (!obj.userData?.skipColorMode) {
            const mt = obj.userData?._matType;
            if (mt === 'armor' || mt === 'navy') outer.push(obj);
            else inner.push(obj);
          }
        });

        expect(decals.length).toBe(expectedDecals[kitId]);
        expect(bundle.capabilities.decalMeshCount).toBe(expectedDecals[kitId]);

        // 1. gray_cad
        applyModelColorMode(root, 'gray_cad', { xrayMode: 'off' });
        expect(outer.every((m) => m.material.userData?.isGrayCad === true)).toBe(true);

        // 2. ghost X-Ray
        applyModelColorMode(root, 'verified', { xrayMode: 'ghost' });
        expect(outer.every((m) => m.visible && m.material.opacity === 0.16 && m.material.transparent === true && m.material.depthWrite === false)).toBe(true);
        expect(inner.every((m) => m.visible && m.material.userData?.isGhostXray !== true)).toBe(true);

        // 3. frame_only X-Ray
        applyModelColorMode(root, 'verified', { xrayMode: 'frame_only' });
        expect(outer.every((m) => m.visible === false)).toBe(true);
        expect(inner.every((m) => m.visible === true)).toBe(true);

        // 4. verified restore
        applyModelColorMode(root, 'verified', { xrayMode: 'off' });
        expect(outer.every((m) => m.visible === true && m.material === m.userData._verifiedMat)).toBe(true);

        // 5. Decal modes: none / step / batch_end snap-build / batch_end Master Pass
        applyModelDecalMode(root, 'none');
        expect(decals.filter((d) => d.visible).length).toBe(0);

        applyModelDecalMode(root, 'step');
        expect(decals.filter((d) => d.visible).length).toBe(expectedDecals[kitId]);

        applyModelDecalMode(root, 'batch_end', { inMasterPass: false });
        const snapVisible = decals.filter((d) => d.visible);
        expect(snapVisible.length).toBeGreaterThan(0);
        expect(snapVisible.length).toBeLessThan(expectedDecals[kitId]);
        expect(snapVisible.every((d) => d.userData.isInternalFoil === true)).toBe(true);

        // Master Pass per-zone highlight + front-facing normal check
        const rotMat = new THREE.Matrix4();
        const worldPos = new THREE.Vector3();
        for (const z of bundle.decalZones) {
          applyModelDecalMode(root, 'batch_end', { inMasterPass: true, activeZoneId: z.id, pulsePhase: Math.PI / 2 });
          const hi = decals.filter((d) => d.userData.isZoneHighlighted);
          expect(hi.length).toBe(z.meshCount);

          if (z.meshCount > 0) {
            const camPos = new THREE.Vector3(...z.camPos);
            if (kitId === 'rx93-nu-verka') {
              // RX-93 includes bilateral/double-sided decals (e.g. 24 Fin Funnel front+back decals); every zone camera must see front-facing decals
              let frontCount = 0;
              for (const d of hi) {
                rotMat.extractRotation(d.matrixWorld);
                const worldNormal = new THREE.Vector3(0, 0, 1).applyMatrix4(rotMat).normalize();
                d.getWorldPosition(worldPos);
                const toCam = camPos.clone().sub(worldPos).normalize();
                if (worldNormal.dot(toCam) > 0.25) frontCount += 1;
              }
              expect(frontCount).toBeGreaterThan(0);
            } else {
              // Every procedural kit decal must directly face its zone camera (> 0.5)
              for (const d of hi) {
                rotMat.extractRotation(d.matrixWorld);
                const worldNormal = new THREE.Vector3(0, 0, 1).applyMatrix4(rotMat).normalize();
                d.getWorldPosition(worldPos);
                const toCam = camPos.clone().sub(worldPos).normalize();
                expect(worldNormal.dot(toCam)).toBeGreaterThan(0.5);
              }
            }
          }
        }

        disposeModelRoot(root);
      }
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
    }
  });
});

describe('R6-M2 — 6. disposeModelRoot Zero-Leak Kit Switching (Including gray_cad & ghost Modes)', () => {
  test('disposes all non-shared geometries, decal mats, and domeMat/ghost clones while never disposing isShared pools', () => {
    const gundamRoot = new THREE.Group();
    const sharedResources = new Set();
    const sharedDisposeCalls = [];

    const spyShared = (res) => {
      if (!res || !res.userData?.isShared || sharedResources.has(res)) return;
      sharedResources.add(res);
      const orig = res.dispose?.bind(res);
      res.dispose = () => {
        sharedDisposeCalls.push(res.uuid);
        if (orig) orig();
      };
    };

    // Switch sequentially through all 6 kits + back to RX-93, testing switching OUT of gray_cad + ghost!
    const switchOrder = [
      { kitId: 'rx93-nu-verka', mode: 'verified', xray: 'ghost' }, // exposes RX-93 domeMat ghost clone!
      { kitId: 'rx78-beyond-global', mode: 'gray_cad', xray: 'ghost' },
      { kitId: 'mnq-xh05-aobing', mode: 'gray_cad', xray: 'off' },
      { kitId: 'inera-ruling-type01', mode: 'verified', xray: 'frame_only' },
      { kitId: 'snaa-yr04-lancelot', mode: 'verified', xray: 'ghost' },
      { kitId: 'koto-fa001-stylet-xf3', mode: 'gray_cad', xray: 'ghost' },
      { kitId: 'rx93-nu-verka', mode: 'gray_cad', xray: 'off' }
    ];

    for (const step of switchOrder) {
      buildKit3DModel(step.kitId, gundamRoot, KITS_BY_ID[step.kitId]);
      applyModelColorMode(gundamRoot, step.mode, { xrayMode: step.xray });

      const expectedNonSharedGeos = new Set();
      const expectedNonSharedMats = new Set();

      gundamRoot.traverse((obj) => {
        if (obj === gundamRoot) return;
        if (obj.geometry) {
          if (obj.geometry.userData?.isShared) spyShared(obj.geometry);
          else expectedNonSharedGeos.add(obj.geometry);
        }
        const inspectMat = (m) => {
          if (!m) return;
          if (m.userData?.isShared) {
            spyShared(m);
            if (m.map?.userData?.isShared) spyShared(m.map);
          } else {
            expectedNonSharedMats.add(m);
            if (m.map?.userData?.isShared) spyShared(m.map);
          }
        };
        if (obj.material) {
          (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(inspectMat);
        }
        if (obj.userData?._verifiedMat) {
          (Array.isArray(obj.userData._verifiedMat) ? obj.userData._verifiedMat : [obj.userData._verifiedMat]).forEach(inspectMat);
        }
      });

      const stats = disposeModelRoot(gundamRoot);
      expect(gundamRoot.children.length).toBe(0);
      expect(stats.geometries).toBe(expectedNonSharedGeos.size);
      expect(stats.materials).toBeGreaterThanOrEqual(expectedNonSharedMats.size);
      expect(gundamRoot.userData.colorMode).toBeUndefined();
      expect(gundamRoot.userData.kitId).toBeUndefined();

      // For RX-93 in verified+ghost: 44 decal mats + 2 domeMats + 2 ghost domeMat clones = 48 non-shared materials disposed!
      if (step.kitId === 'rx93-nu-verka' && step.mode === 'verified' && step.xray === 'ghost') {
        expect(stats.materials).toBe(48);
      }
    }

    expect(sharedResources.size).toBeGreaterThan(20);
    expect(sharedDisposeCalls.length).toBe(0);
  });
});

describe('R6-M2 — 7. Dual-Theme Floor Disc, Hangar Grid, Studio Theme Matrix & Optical 5500K gray_cad Proof', () => {
  test('createContactAOFloorDisc supports polymorphic signatures, headless fallback, Signal Vermilion +Z tick, and 0 leaks over 20 toggles', () => {
    const prevDoc = globalThis.document;
    // 1. Headless mode first (verify null is NEVER cached!)
    delete globalThis.document;
    try {
      const headlessLegacy = createContactAOFloorDisc(6.8, 64);
      expect(headlessLegacy.userData.theme).toBe('light');
      expect(headlessLegacy.material.map).toBeNull();
      expect(headlessLegacy.material.color.getHex()).toBe(0xcbd2dc);
      expect(headlessLegacy.material.opacity).toBe(0.24);

      headlessLegacy.setTheme('dark');
      expect(headlessLegacy.userData.theme).toBe('dark');
      expect(headlessLegacy.material.color.getHex()).toBe(0x0b0f18);
      expect(headlessLegacy.material.opacity).toBe(0.72);
    } finally {
      if (prevDoc !== undefined) globalThis.document = prevDoc;
    }

    // 2. DOM Canvas2D mode: verify real CanvasTextures build after headless run, use Signal Vermilion, and cache cleanly
    const mockDoc = createRecordingMockCanvas2DDocument();
    globalThis.document = mockDoc;
    try {
      const disc = createContactAOFloorDisc(THREE, { radius: 6.8, segments: 64, theme: 'light' });
      const lightTex = disc.material.map;
      expect(lightTex).toBeTruthy();
      expect(lightTex.userData.isShared).toBe(true);
      expect(lightTex.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(disc.userData.isStudioFloor).toBe(true);
      expect(disc.userData.isShared).toBe(true);

      disc.setTheme('dark');
      const darkTex = disc.material.map;
      expect(darkTex).toBeTruthy();
      expect(darkTex).not.toBe(lightTex);
      expect(darkTex.userData.isShared).toBe(true);
      expect(darkTex.colorSpace).toBe(THREE.SRGBColorSpace);

      // Signal Vermilion #E5482B (`rgba(229, 72, 43, ...)`) used on +Z front tick in both Light and Dark
      const vermilionStrokes = mockDoc.drawLog.filter(
        (o) => o.op === 'stroke' && typeof o.strokeStyle === 'string' && o.strokeStyle.includes('229, 72, 43')
      );
      expect(vermilionStrokes.length).toBeGreaterThanOrEqual(2);

      // 20 toggles must reuse exact cached textures with ZERO new allocations!
      const seenTexIds = new Set([lightTex.uuid, darkTex.uuid]);
      for (let i = 0; i < 20; i++) {
        const t = i % 2 === 0 ? 'light' : 'dark';
        disc.setTheme(t);
        expect(disc.material.map.uuid).toBe(t === 'light' ? lightTex.uuid : darkTex.uuid);
        seenTexIds.add(disc.material.map.uuid);
      }
      expect(seenTexIds.size).toBe(2);
    } finally {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
    }
  });

  test('createThemeAwareHangarGrid rewrites color buffer bit-exact in-place with 0 reallocations', () => {
    const grid = createThemeAwareHangarGrid(THREE, { size: 18, divisions: 36, theme: 'light' });
    const origGeo = grid.geometry;
    const origMat = grid.material;
    const origArray = grid.geometry.attributes.color.array;

    expect(grid.geometry.userData.isShared).toBe(true);
    expect(grid.material.userData.isShared).toBe(true);
    expect(grid.material.depthWrite).toBe(false);
    expect(grid.material.opacity).toBe(0.34);

    const refLight = new THREE.GridHelper(18, 36, 0x9aa3b2, 0xc8ced8);
    const refDark = new THREE.GridHelper(18, 36, 0x3b4458, 0x202633);

    for (let i = 0; i < 10; i++) {
      grid.setTheme('dark');
      expect(grid.geometry).toBe(origGeo);
      expect(grid.material).toBe(origMat);
      expect(grid.geometry.attributes.color.array).toBe(origArray);
      expect(grid.material.opacity).toBe(0.22);
      for (let k = 0; k < origArray.length; k++) {
        expect(Math.abs(origArray[k] - refDark.geometry.attributes.color.array[k])).toBeLessThan(1e-6);
      }

      grid.setTheme('light');
      expect(grid.material.opacity).toBe(0.34);
      for (let k = 0; k < origArray.length; k++) {
        expect(Math.abs(origArray[k] - refLight.geometry.attributes.color.array[k])).toBeLessThan(1e-6);
      }
    }
  });

  test('applyStudioThemeToScene calibrates all 4 combos, preserves LINE_CAD_CHARCOAL=0.24, and passes optical 5500K gray_cad chroma proof', () => {
    const scene = new THREE.Scene();
    scene.environment = new THREE.Texture();
    const renderer = { toneMappingExposure: 1.0 };
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x222222, 1.0);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.0);
    const rimLight = new THREE.DirectionalLight(0xffffff, 1.0);
    const warmRim = new THREE.DirectionalLight(0xffffff, 1.0);
    const floorDisc = createContactAOFloorDisc(THREE, { theme: 'light' });
    const hangarGrid = createThemeAwareHangarGrid(THREE, { theme: 'light' });
    const guideLineMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.72 });
    const guideConeMat = new THREE.MeshBasicMaterial({ color: 0xf08224, transparent: true, opacity: 0.92 });

    const ctx = {
      scene,
      renderer,
      hemiLight,
      keyLight,
      rimLight,
      warmRim,
      floorDisc,
      hangarGrid,
      guideLineMat,
      guideConeMat
    };

    // Backward-compatible 2-arg applyStudioEnvironmentIntensity
    expect(applyStudioEnvironmentIntensity(scene, 'verified')).toBe(0.55);
    expect(applyStudioEnvironmentIntensity(scene, 'gray_cad')).toBe(0.28);
    expect(applyStudioEnvironmentIntensity(scene, 'verified', 'light')).toBe(0.58);
    expect(applyStudioEnvironmentIntensity(scene, 'gray_cad', 'light')).toBe(0.26);

    // 1. ('light', 'verified') with IBL vs without IBL
    const lv = applyStudioThemeToScene(ctx, 'light', 'verified');
    expect(lv.theme).toBe('light');
    expect(lv.colorMode).toBe('verified');
    expect(lv.hasIBL).toBe(true);
    expect(scene.environmentIntensity).toBe(0.58);
    expect(renderer.toneMappingExposure).toBe(0.94);
    expect(hemiLight.intensity).toBe(0.78);
    expect(guideLineMat.color.getHex()).toBe(0x64748b);
    expect(guideConeMat.color.getHex()).toBe(0xe5482b);
    expect(getEdgeLineThemeState().darkOpacity).toBe(0.22);
    expect(getEdgeLineThemeState().cadOpacity).toBe(0.24);

    const lvNoIbl = applyStudioThemeToScene({ ...ctx, hasIBL: false }, 'light', 'verified');
    expect(lvNoIbl.hasIBL).toBe(false);
    expect(hemiLight.intensity).toBe(0.90);

    // 2. ('light', 'gray_cad') & ('dark', 'gray_cad') optical 5500K neutral white-balance proof
    for (const theme of ['light', 'dark']) {
      const snap = applyStudioThemeToScene(ctx, theme, 'gray_cad');
      expect(snap.lights.neutralCalibrated).toBe(true);
      expect(getEdgeLineThemeState().cadOpacity).toBe(0.24);
      expect(getEdgeLineThemeState().darkOpacity).toBe(theme === 'light' ? 0.22 : 0.14);

      // All 3 directional lights MUST share identical monochromatic calibrated color (zero colored rim split)
      expect(keyLight.color.equals(rimLight.color)).toBe(true);
      expect(keyLight.color.equals(warmRim.color)).toBe(true);

      const dirRgb = {};
      keyLight.color.getRGB(dirRgb, THREE.LinearSRGBColorSpace);
      expect(dirRgb.r).toBeCloseTo(1.0, 3);
      expect(dirRgb.g).toBeCloseTo(0.885, 3);
      expect(dirRgb.b).toBeCloseTo(0.758, 3);

      const groundRgb = {};
      hemiLight.groundColor.getRGB(groundRgb, THREE.LinearSRGBColorSpace);
      if (theme === 'light') {
        expect(groundRgb.r).toBeCloseTo(0.44, 3);
        expect(groundRgb.g).toBeCloseTo(0.394, 3);
        expect(groundRgb.b).toBeCloseTo(0.345, 3);
      } else {
        expect(groundRgb.r).toBeCloseTo(0.24, 3);
        expect(groundRgb.g).toBeCloseTo(0.215, 3);
        expect(groundRgb.b).toBeCloseTo(0.19, 3);
      }

      // Optical Proof: calibrated linear light yields strictly lower sRGB chroma on ALL 3 cool primer buckets than pure white (1,1,1)!
      for (const primerHex of ['#d6dce5', '#94a0b2', '#4c5564']) {
        const chromaUncomp = computeSrgbChromaUnderLinearLight(primerHex, [1, 1, 1]);
        const chromaCalib = computeSrgbChromaUnderLinearLight(primerHex, [dirRgb.r, dirRgb.g, dirRgb.b]);
        expect(chromaCalib).toBeLessThan(chromaUncomp);
      }
    }

    // 3. ('dark', 'verified')
    const dv = applyStudioThemeToScene(ctx, 'dark', 'verified');
    expect(dv.environmentIntensity).toBe(0.55);
    expect(renderer.toneMappingExposure).toBe(0.98);
    expect(guideLineMat.color.getHex()).toBe(0x94a3b8);
    expect(guideConeMat.color.getHex()).toBe(0xe5482b);
    expect(getEdgeLineThemeState().darkOpacity).toBe(0.14);
    expect(getEdgeLineThemeState().cadOpacity).toBe(0.24);

    // 4. Partial/empty/null ctx defensiveness + PROJECT.md aliases
    expect(() => applyStudioThemeToScene(null, 'light', 'verified')).not.toThrow();
    expect(() => applyStudioThemeToScene({}, 'dark', 'gray_cad')).not.toThrow();
    expect(STUDIO_THEME_PRESETS.light.guide.coneColor).toBe(0xe5482b);
    expect(initStudioEnvironmentIBL).toBe(createStudioEnvironment);
    expect(setupSidebarResizeObserver).toBe(attachViewportResizeObserver);

    let clicks = 0;
    const listeners = {};
    const fakeBtn = {
      addEventListener(ev, fn) { listeners[ev] = fn; },
      removeEventListener(ev, fn) { if (listeners[ev] === fn) delete listeners[ev]; }
    };
    const cleanup = initWebGLFallbackRetry(fakeBtn, () => { clicks += 1; });
    listeners.click({ preventDefault() {} });
    expect(clicks).toBe(1);
    cleanup();
    expect(listeners.click).toBeUndefined();
  });
});

describe('R6-M2 — 8. Arbitrary Future Synthetic JSON Kit Plug-and-Play Compatibility', () => {
  test('handles unknown silhouette, unknown zone, custom mat strings, and missing optional metadata cleanly', () => {
    const syntheticKit = {
      id: 'future-valkyrie-09',
      code: 'VF-09',
      brand: 'Future Works',
      accentColor: '#14B8A6',
      modelType: 'procedural-mecha',
      modelConfig: {
        silhouette: 'orbital_valkyrie_unknown',
        hasSpecialDeploy: true
      },
      capabilities: {
        hasSpecialDeploy: true,
        specialDeployLabel: 'Deploy Orbital Tail Binders'
      },
      runners: {
        A2: { color: '#14b8a6', mat: 'armor' }, // collides with RX-93 A2!
        CHR: { color: '#f8fafc', mat: 'chrome' },
        OBS: { color: '#0f172a', mat: 'obsidian' },
        BRS: { color: '#ca8a04', mat: 'brass' },
        SKL: { color: '#475569', mat: 'skeleton' },
        VIS: { color: '#2dd4bf', mat: 'crystal_emerald' }
      },
      sections: [
        {
          id: 1,
          zone: 'head',
          steps: [
            { step: '1-1', title: 'Sensor Head', axis: [0, 0, 1], parts: [['SKL', '1', 2], ['VIS', '1', 1], ['A2', '1', 2]] }
          ]
        },
        {
          id: 2,
          zone: 'tail_binder', // completely unknown future zone!
          steps: [
            { step: '2-1', title: 'Orbital Tail Binder', axis: [1, 0, -1], parts: [['OBS', '1', 2], ['CHR', '1', 2], ['BRS', '1', 2]] },
            { step: '2-2', title: 'Dock Tail Binder', isCombineStep: true, prereqSteps: ['1-1', '2-1'], axis: [0, 1, 0], parts: [] }
          ]
        }
      ]
    };

    const root = new THREE.Group();
    const bundle = buildKit3DModel(syntheticKit.id, root, syntheticKit);
    root.updateMatrixWorld(true);

    expect(bundle.parts.length).toBeGreaterThanOrEqual(6);
    expect(bundle.sectionCenters[1]).toBeDefined();
    expect(bundle.sectionCenters[2]).toBeDefined();
    expect(bundle.sectionCenters.full).toBeDefined();
    expect(bundle.combineAnimations['2-2']).toBeDefined();
    expect(bundle.decalZones).toEqual([]);
    expect(bundle.capabilities.hasDecalPass).toBe(false);
    expect(bundle.capabilities.useRx93RunnerOverrides).toBe(false);
    expect(bundle.funnelUnits.length).toBeGreaterThanOrEqual(2);
    for (const fu of bundle.funnelUnits) {
      expect(fu.hingeGroup).toBeTruthy();
    }

    // Verify zero RX-93 override bleed on synthetic A2 (#14b8a6 teal, NOT #1e232c charcoal!)
    const a2Part = bundle.parts.find((p) => p.runner === 'A2');
    expect(a2Part).toBeDefined();
    expect(a2Part.matType).toBe('armor');
    const a2Mesh = a2Part.group.children.find((c) => c.isMesh);
    expect(`#${a2Mesh.material.color.getHexString()}`).toBe('#14b8a6');

    // Verify custom mat strings normalized cleanly for X-Ray & CAD
    expect(bundle.parts.find((p) => p.runner === 'CHR').matType).toBe('metal');
    expect(bundle.parts.find((p) => p.runner === 'OBS').matType).toBe('navy');
    expect(bundle.parts.find((p) => p.runner === 'BRS').matType).toBe('gold');
    expect(bundle.parts.find((p) => p.runner === 'SKL').matType).toBe('frame');
    expect(bundle.parts.find((p) => p.runner === 'VIS').matType).toBe('clear_green');

    // Color modes, decal modes, sprue rack & disposal all succeed without throwing
    expect(() => applyModelColorMode(root, 'gray_cad', { xrayMode: 'ghost' })).not.toThrow();
    expect(() => applyModelColorMode(root, 'verified', { xrayMode: 'frame_only' })).not.toThrow();
    expect(() => applyModelDecalMode(root, 'batch_end', { inMasterPass: true })).not.toThrow();

    const sprueRoot = new THREE.Group();
    const sprueRes = buildStepSprueFrame(sprueRoot, bundle.parts.filter((p) => p.step === '2-1'), syntheticKit, new Set(), {
      isFullCinema: true,
      sectionCenters: bundle.sectionCenters,
      obstacles: bundle.sideRackObstacles,
      theme: 'dark'
    });
    expect(sprueRes.runnerFrames.length).toBe(3);

    const disp = disposeModelRoot(root);
    expect(disp.geometries).toBeGreaterThan(0);
    expect(root.children.length).toBe(0);

    // Direct buildProceduralMechaKit export also works cleanly
    const directRoot = new THREE.Group();
    const directBundle = buildProceduralMechaKit(directRoot, syntheticKit);
    expect(directBundle.parts.length).toBe(bundle.parts.length);
    disposeModelRoot(directRoot);
  });
});

describe('R6-M2 — 9. Iteration 2 Surgical Regressions & Defensive Hardening', () => {
  test('auto-derives floorBaseSteps for action_base (Ao Bing 8-1) and forces grounded explodeVec.y >= 0 on all floorBaseSteps', () => {
    const proceduralIds = ALL_KIT_IDS.filter((id) => id !== 'rx93-nu-verka');

    for (const kitId of proceduralIds) {
      const kitData = KITS_BY_ID[kitId];
      const root = new THREE.Group();
      const bundle = buildKit3DModel(kitId, root, kitData);
      root.updateMatrixWorld(true);

      const actionBaseSteps = new Set();
      const legFootSteps = new Set();
      for (const sec of kitData.sections || []) {
        for (const st of sec.steps || []) {
          if (st.diagramKind === 'action_base') actionBaseSteps.add(st.step);
          if (st.diagramKind === 'leg_foot') legFootSteps.add(st.step);
        }
      }

      if (kitId === 'mnq-xh05-aobing') {
        expect(bundle.floorBaseSteps.has('8-1')).toBe(true);
        // Floor base step 8-1 must NOT be lifted in final_loadout combine 8-2
        const finalCombine = bundle.combineAnimations['8-2'];
        expect(finalCombine).toBeDefined();
        for (const grp of finalCombine.groups) {
          expect((grp.matchSteps || []).includes('8-1')).toBe(false);
        }
      }

      // Every action_base step must be auto-registered in floorBaseSteps
      for (const abs of actionBaseSteps) {
        expect(bundle.floorBaseSteps.has(abs)).toBe(true);
      }

      // Every part in floorBaseSteps, action_base, or leg_foot must sit on/above floor and explode upward (explodeVec.y >= 0)
      for (const p of bundle.parts) {
        if (bundle.floorBaseSteps.has(p.step) || actionBaseSteps.has(p.step) || legFootSteps.has(p.step)) {
          const pBox = new THREE.Box3().setFromObject(p.group);
          expect(pBox.isEmpty()).toBe(false);
          expect(pBox.min.y).toBeGreaterThanOrEqual(-0.02);
          expect(p.explodeVec.y).toBeGreaterThanOrEqual(0);
        }
      }

      disposeModelRoot(root);
    }

    // Synthetic kit with explicit floorBaseSteps, custom diagramKind & bilateral step, both with downward axis [0, -1, 0]
    const groundedSynth = {
      id: 'synth-grounded-base',
      code: 'GB-01',
      modelType: 'procedural-mecha',
      floorBaseSteps: ['1-1', '1-2'],
      runners: {
        B1: { color: '#475569', mat: 'frame' },
        B2: { color: '#e2e8f0', mat: 'armor' }
      },
      sections: [
        {
          id: 1,
          zone: 'custom_pedestal',
          steps: [
            { step: '1-1', title: 'Custom Grounded Pedestal', diagramKind: 'custom_pedestal', axis: [0, -1, 0], parts: [['B1', '1', 2]] },
            { step: '1-2', title: 'Bilateral Grounded Stabilizers', diagramKind: 'leg_thigh', qtyMult: 'x2', axis: [0, -1, 0], parts: [['B2', '1', 2]] }
          ]
        }
      ]
    };

    const sRoot = new THREE.Group();
    const sBundle = buildKit3DModel(groundedSynth.id, sRoot, groundedSynth);
    expect(sBundle.floorBaseSteps.has('1-1')).toBe(true);
    expect(sBundle.floorBaseSteps.has('1-2')).toBe(true);
    expect(sBundle.parts.length).toBeGreaterThanOrEqual(3);
    for (const p of sBundle.parts) {
      expect(p.explodeVec.y).toBeGreaterThanOrEqual(0);
    }
    disposeModelRoot(sRoot);
  });

  test('eliminates all exact-coordinate 3D decal overlaps (pairwise distance > 0.03) with outward normals (> 0.5) across all 5 procedural kits', () => {
    const proceduralIds = ALL_KIT_IDS.filter((id) => id !== 'rx93-nu-verka');
    const rotMat = new THREE.Matrix4();

    for (const kitId of proceduralIds) {
      const kitData = KITS_BY_ID[kitId];
      const root = new THREE.Group();
      const bundle = buildKit3DModel(kitId, root, kitData);
      root.updateMatrixWorld(true);

      const decals = [];
      root.traverse((obj) => {
        if (!obj.isMesh || !obj.userData?.isDecal) return;
        const worldPos = new THREE.Vector3();
        obj.getWorldPosition(worldPos);
        rotMat.extractRotation(obj.matrixWorld);
        const worldNormal = new THREE.Vector3(0, 0, 1).applyMatrix4(rotMat).normalize();
        const zone = bundle.decalZones.find((z) => z.id === obj.userData.decalZoneId);
        expect(zone).toBeDefined();
        const camPos = new THREE.Vector3(...zone.camPos);
        const toCam = camPos.clone().sub(worldPos).normalize();
        expect(worldNormal.dot(toCam)).toBeGreaterThan(0.5);
        decals.push({
          zoneId: obj.userData.decalZoneId,
          step: obj.userData.decalStep,
          worldPos
        });
      });

      expect(decals.length).toBeGreaterThan(0);

      // Every pair of 3D decals within the same kit must be separated by > 0.03u (0 WebGL Z-fighting!)
      for (let i = 0; i < decals.length; i++) {
        for (let j = i + 1; j < decals.length; j++) {
          const dist = decals[i].worldPos.distanceTo(decals[j].worldPos);
          expect(dist).toBeGreaterThan(0.03);
        }
      }

      // Explicitly verify previously overlapping zones (Ao Bing DZ-06 step 7-4 & Stylet DZ-02 step 2-3)
      if (kitId === 'mnq-xh05-aobing') {
        const dz06Step74 = decals.filter((d) => d.zoneId === 'DZ-06' && d.step === '7-4');
        expect(dz06Step74.length).toBe(2);
        expect(dz06Step74[0].worldPos.distanceTo(dz06Step74[1].worldPos)).toBeGreaterThan(0.05);
      }
      if (kitId === 'koto-fa001-stylet-xf3') {
        const dz02Step23 = decals.filter((d) => d.zoneId === 'DZ-02' && d.step === '2-3');
        expect(dz02Step23.length).toBeGreaterThanOrEqual(2);
        for (let i = 0; i < dz02Step23.length; i++) {
          for (let j = i + 1; j < dz02Step23.length; j++) {
            expect(dz02Step23[i].worldPos.distanceTo(dz02Step23[j].worldPos)).toBeGreaterThan(0.05);
          }
        }
      }

      disposeModelRoot(root);
    }
  });

  test('routes centered dorsal steps (Ao Bing 6-3 & 7-4) into backpack combine group with 0 orphaned parts under client.js sideFilter rules', () => {
    // Exact match semantics from src/client.js:625-638 (findCombineOffsetForPart)
    const matchCombineGroup = (part, combineCfg) => {
      if (!combineCfg || !Array.isArray(combineCfg.groups)) return null;
      for (const grp of combineCfg.groups) {
        const stepHit = Array.isArray(grp.matchSteps) && grp.matchSteps.includes(part.step);
        const secHit = Array.isArray(grp.matchSecIds) && grp.matchSecIds.includes(part.secId);
        if (!stepHit && !secHit) continue;
        if (grp.sideFilter != null) {
          if (grp.sideFilter < 0 && part.homePos.x > -0.05) continue;
          if (grp.sideFilter > 0 && part.homePos.x < 0.05) continue;
        }
        return grp;
      }
      return null;
    };

    const proceduralIds = ALL_KIT_IDS.filter((id) => id !== 'rx93-nu-verka');

    for (const kitId of proceduralIds) {
      const kitData = KITS_BY_ID[kitId];
      const root = new THREE.Group();
      const bundle = buildKit3DModel(kitId, root, kitData);

      for (const [, combineCfg] of Object.entries(bundle.combineAnimations)) {
        const referencedSteps = new Set();
        const referencedSecs = new Set();
        for (const grp of combineCfg.groups) {
          for (const st of grp.matchSteps || []) referencedSteps.add(st);
          for (const sid of grp.matchSecIds || []) referencedSecs.add(sid);
        }

        // Every part belonging to any referenced step/section must match a group under exact sideFilter rules
        for (const p of bundle.parts) {
          if (!referencedSteps.has(p.step) && !referencedSecs.has(p.secId)) continue;
          const matched = matchCombineGroup(p, combineCfg);
          expect(matched).not.toBeNull();
        }
      }

      // Explicitly verify Ao Bing 8-2 final_loadout routing
      if (kitId === 'mnq-xh05-aobing') {
        const cfg82 = bundle.combineAnimations['8-2'];
        expect(cfg82).toBeDefined();
        const bpGrp = cfg82.groups.find((g) => g.sideFilter === null && g.name === 'Cụm Backpack');
        expect(bpGrp).toBeDefined();
        expect(bpGrp.matchSteps).toContain('6-1');
        expect(bpGrp.matchSteps).toContain('6-2');
        expect(bpGrp.matchSteps).toContain('6-3');
        expect(bpGrp.matchSteps).toContain('7-4');

        const wingGrps = cfg82.groups.filter((g) => g.sideFilter === -1 || g.sideFilter === 1);
        expect(wingGrps.length).toBe(2);
        for (const wg of wingGrps) {
          expect(wg.matchSteps).toContain('7-1');
          expect(wg.matchSteps).toContain('7-2');
          expect(wg.matchSteps).not.toContain('6-3');
          expect(wg.matchSteps).not.toContain('7-4');
        }

        for (const stepId of ['6-3', '7-4']) {
          const stepParts = bundle.parts.filter((p) => p.step === stepId);
          expect(stepParts.length).toBeGreaterThan(0);
          for (const p of stepParts) {
            expect(matchCombineGroup(p, cfg82)).toBe(bpGrp);
          }
        }
      }

      disposeModelRoot(root);
    }
  });

  test('defensively handles Infinity axes/cameras, zero-distance decal cameras, empty/malformed workbenchCenters, and same-side generic deployables', () => {
    const hostileKit = {
      id: 'hostile-defensive-kit',
      code: 'HD-99',
      accentColor: '#E5482B',
      modelType: 'procedural-mecha',
      workbenchCenters: {}, // Empty object must NOT short-circuit section center derivation!
      capabilities: {
        hasSpecialDeploy: true
      },
      runners: {
        A1: { color: '#e2e8f0', mat: 'armor' },
        C1: { color: '#334155', mat: 'frame' }
      },
      decalZones: [
        {
          id: 'DZ-INF',
          code: 'INF-01',
          step: '1-1',
          stepRefs: ['1-1'],
          meshCount: 3,
          camPos: [Infinity, 7.0, 4.5],
          target: [0, 6.8, 0.2]
        },
        {
          id: 'DZ-NAN',
          code: 'NAN-02',
          step: '1-1',
          stepRefs: ['1-1'],
          meshCount: 2,
          camPos: [NaN, NaN, NaN],
          target: [NaN, NaN, NaN]
        },
        {
          id: 'DZ-ZERO',
          code: 'ZERO-03',
          step: '2-1',
          stepRefs: ['2-1'],
          meshCount: 2,
          camPos: [1.5, 5.0, 0.5],
          target: [1.5, 5.0, 0.5]
        }
      ],
      sections: [
        {
          id: 1,
          zone: 'head',
          steps: [
            { step: '1-1', title: 'Inf Axis Head', axis: [Infinity, -Infinity, 0], parts: [['C1', '1', 1], ['A1', '1', 2]] }
          ]
        },
        {
          id: 2,
          zone: 'shield',
          steps: [
            // Both parts share identical positive +X homePos so generic deployable fallback exercises same-side spacing!
            { step: '2-1', title: 'Twin Same-Side Shields', diagramKind: 'shield', axis: [0, Infinity, NaN], parts: [['A1', '2', 1], ['A1', '3', 1]] },
            { step: '2-2', title: 'Inf Combine', isCombineStep: true, prereqSteps: ['1-1', '2-1'], axis: [Infinity, -Infinity, Infinity], parts: [] }
          ]
        }
      ]
    };

    const root = new THREE.Group();
    const bundle = buildKit3DModel(hostileKit.id, root, hostileKit);
    root.updateMatrixWorld(true);

    // 1. Empty workbenchCenters: {} still derives finite centers for every section + full
    expect(bundle.sectionCenters[1]).toBeDefined();
    expect(bundle.sectionCenters[2]).toBeDefined();
    expect(bundle.sectionCenters.full).toBeDefined();
    for (const key of [1, 2, 'full']) {
      expect(bundle.sectionCenters[key].target.every(Number.isFinite)).toBe(true);
      expect(bundle.sectionCenters[key].camPos.every(Number.isFinite)).toBe(true);
    }

    // 2. Infinity step.axis & combine axis produce strictly finite vectors and bounding boxes
    for (const p of bundle.parts) {
      expect(Number.isFinite(p.explodeVec.x) && Number.isFinite(p.explodeVec.y) && Number.isFinite(p.explodeVec.z)).toBe(true);
      expect(p.explodeVec.length()).toBeGreaterThan(0.05);
    }
    const c22 = bundle.combineAnimations['2-2'];
    expect(c22).toBeDefined();
    expect(c22.groups[0].offset.every(Number.isFinite)).toBe(true);

    const modelBox = new THREE.Box3().setFromObject(root);
    expect(modelBox.isEmpty()).toBe(false);
    expect(modelBox.min.toArray().every(Number.isFinite)).toBe(true);
    expect(modelBox.max.toArray().every(Number.isFinite)).toBe(true);

    // 3. Infinity / NaN / zero-distance decal cameras fall back to safe non-zero [0.4, 7.0, 4.5] / [0, 6.8, 0.2] & 0 overlaps
    expect(bundle.decalZones.length).toBe(3);
    for (const z of bundle.decalZones) {
      expect(z.camPos.every(Number.isFinite)).toBe(true);
      expect(z.target.every(Number.isFinite)).toBe(true);
      const dist = new THREE.Vector3(...z.camPos).distanceTo(new THREE.Vector3(...z.target));
      expect(dist).toBeGreaterThan(1.0);
    }
    expect(bundle.decalZones[1].camPos).toEqual([0.4, 7.0, 4.5]);
    expect(bundle.decalZones[1].target).toEqual([0, 6.8, 0.2]);
    expect(bundle.decalZones[2].camPos).toEqual([0.4, 7.0, 4.5]);
    expect(bundle.decalZones[2].target).toEqual([0, 6.8, 0.2]);

    const decalPositions = [];
    root.traverse((obj) => {
      if (obj.isMesh && obj.userData?.isDecal) {
        const wp = new THREE.Vector3();
        obj.getWorldPosition(wp);
        expect(wp.toArray().every(Number.isFinite)).toBe(true);
        decalPositions.push(wp);
      }
    });
    expect(decalPositions.length).toBe(7);
    for (let i = 0; i < decalPositions.length; i++) {
      for (let j = i + 1; j < decalPositions.length; j++) {
        expect(decalPositions[i].distanceTo(decalPositions[j])).toBeGreaterThan(0.03);
      }
    }

    // 4. Same-side generic deployables receive distinct per-side slotIndex & > 0.5u attackPos separation
    expect(bundle.funnelUnits.length).toBe(2);
    expect(bundle.funnelUnits[0].sideSign).toBe(bundle.funnelUnits[1].sideSign);
    expect(bundle.funnelUnits[0].slotIndex).toBe(0);
    expect(bundle.funnelUnits[1].slotIndex).toBe(1);
    expect(bundle.funnelUnits[0].attackPos.distanceTo(bundle.funnelUnits[1].attackPos)).toBeGreaterThan(0.5);

    disposeModelRoot(root);

    // 5. Malformed workbenchCenters entries (null/non-finite/zero-distance) also fall back cleanly
    const malformedCentersKit = {
      ...hostileKit,
      id: 'malformed-centers-kit',
      workbenchCenters: {
        1: { camPos: null, target: null },
        2: { camPos: [1, 1, 1], target: [1, 1, 1] }
      }
    };
    const root2 = new THREE.Group();
    const bundle2 = buildKit3DModel(malformedCentersKit.id, root2, malformedCentersKit);
    expect(bundle2.sectionCenters[1].camPos.every(Number.isFinite)).toBe(true);
    expect(bundle2.sectionCenters[2].camPos.every(Number.isFinite)).toBe(true);
    expect(new THREE.Vector3(...bundle2.sectionCenters[2].camPos).distanceTo(new THREE.Vector3(...bundle2.sectionCenters[2].target))).toBeGreaterThan(0.5);
    disposeModelRoot(root2);
  });
});

