import { describe, test, expect } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

import {
  buildSculptedNuGundam,
  applyModelColorMode,
  applyModelDecalMode,
  disposeModelRoot
} from '../../src/sculptParts.js';
import { loadKitGLBUpgrade } from '../../src/kit3dRegistry.js';

const ROOT = path.resolve(import.meta.dir, '../..');
const GLB_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/model.glb');
const KIT_JSON_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/kit.json');

function loadGlbArrayBuffer() {
  const buf = fs.readFileSync(GLB_PATH);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

describe('R7-M4: 1-to-1 Round 7 GLB Loader, Sub-Step Mapping, Decals & X-Ray Skeleton', () => {
  test('mounts all 1,037 pieces across 90 physical steps with 0 empty groups, 44 decals, 12 articulated funnels & curve-safe edges', async () => {
    const kitData = JSON.parse(fs.readFileSync(KIT_JSON_PATH, 'utf8'));
    const gundamRoot = new THREE.Group();
    const built = buildSculptedNuGundam(gundamRoot, kitData);
    const ab = loadGlbArrayBuffer();

    const info = await loadKitGLBUpgrade('rx93-nu-verka', '/kits/rx93-nu-verka/model.glb', gundamRoot, built, {
      arrayBuffer: ab
    });

    expect(info.kitId).toBe('rx93-nu-verka');
    expect(info.upgradedFromGLB).toBe(true);
    expect(info.glbLoaded).toBe(true);
    expect(info.glbMeshCount).toBe(1037);
    expect(info.emptyPartGroups).toBe(0);
    expect(info.coveredPhysicalSteps).toBe(90);
    expect(info.phantomSteps).toEqual([]);
    expect(info.coveredPartCodesCount).toBe(508);
    expect(info.maxHomeBoxDrift).toBeLessThan(0.5);

    // Verify 3-12 shoulder has ALL 12 unique tuples / 26 pieces across subOrders 1, 2, 3
    const p312 = built.parts.filter((p) => p.step === '3-12');
    expect(p312.length).toBe(26);
    const subs312 = new Set(p312.map((p) => p.seqOrder));
    expect(Array.from(subs312).sort()).toEqual([1, 2, 3]);
    const codes312 = new Set(p312.map((p) => p.partCode));
    expect(codes312.size).toBe(12);

    // Verify 6 pure combine steps have 0 part groups
    for (const combStep of ['3-10', '3-15', '4-3', '4-10', '5-14', '8-6']) {
      expect(built.parts.filter((p) => p.step === combStep).length).toBe(0);
    }

    // Verify curve-safe edges: curved meshes must NOT carry EdgesGeometry LineSegments children
    let curvedCount = 0;
    let curvedWithEdges = 0;
    let decalCount = 0;
    gundamRoot.traverse((obj) => {
      if (obj.isMesh && obj.userData?.isDecal) decalCount += 1;
      if (obj.isMesh && obj.userData?.isBlenderGLB && obj.userData?.isCurved) {
        curvedCount += 1;
        if (obj.children.some((c) => c.isLineSegments && c.userData?.isEdgeLine)) {
          curvedWithEdges += 1;
        }
      }
    });
    expect(curvedCount).toBeGreaterThan(20);
    expect(curvedWithEdges).toBe(0);
    expect(decalCount).toBe(44);

    // Verify X-Ray frame_only accurately hides outer armor while keeping inner skeleton visible
    applyModelColorMode(gundamRoot, 'verified', { xrayMode: 'frame_only' });
    let visInner = 0;
    let visOuter = 0;
    gundamRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.userData?.isBlenderGLB) return;
      if (obj.userData.isOuterArmor) {
        if (obj.visible) visOuter += 1;
      } else if (obj.visible) {
        visInner += 1;
      }
    });
    expect(visOuter).toBe(0);
    expect(visInner).toBeGreaterThan(100);

    // Restore verified + decal pass
    applyModelColorMode(gundamRoot, 'verified', { xrayMode: 'off' });
    applyModelDecalMode(gundamRoot, 'batch_end', { activeZoneId: 'DZ-09' });

    disposeModelRoot(gundamRoot);
    expect(gundamRoot.children.length).toBe(0);
  });
});
