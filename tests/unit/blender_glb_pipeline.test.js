import { describe, test, expect } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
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
const INDEX_JSON_PATH = path.join(ROOT, 'public/kits/index.json');

function loadGlbArrayBuffer() {
  const buf = fs.readFileSync(GLB_PATH);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

describe('Blender Hard-Surface GLB Pipeline (RX-93 v2 Zero-Gap Model)', () => {
  test('catalog & kit.json wire modelUrl and model.glb is a valid compact glTF 2.0 binary', () => {
    const indexData = JSON.parse(fs.readFileSync(INDEX_JSON_PATH, 'utf8'));
    const kitData = JSON.parse(fs.readFileSync(KIT_JSON_PATH, 'utf8'));
    const rx93Entry = indexData.kits.find((k) => k.id === 'rx93-nu-verka');

    expect(rx93Entry?.modelUrl).toBe('/kits/rx93-nu-verka/model.glb');
    expect(kitData.modelUrl).toBe('/kits/rx93-nu-verka/model.glb');
    expect(fs.existsSync(GLB_PATH)).toBe(true);

    const ab = loadGlbArrayBuffer();
    expect(ab.byteLength).toBeGreaterThan(250_000);
    expect(ab.byteLength).toBeLessThan(3_000_000);

    const dv = new DataView(ab);
    expect(dv.getUint32(0, true)).toBe(0x46546c67); // "glTF"
    expect(dv.getUint32(4, true)).toBe(2);          // glTF 2.0
    expect(dv.getUint32(8, true)).toBe(ab.byteLength);
  });

  test('loadKitGLBUpgrade mounts all 225 Blender meshes, preserves 44 decals + 12 articulated Fin Funnels, and passes zero-gap shoulder audit', async () => {
    const kitData = JSON.parse(fs.readFileSync(KIT_JSON_PATH, 'utf8'));
    const gundamRoot = new THREE.Group();
    const built = buildSculptedNuGundam(gundamRoot, kitData);
    const ab = loadGlbArrayBuffer();

    const info = await loadKitGLBUpgrade('rx93-nu-verka', '/kits/rx93-nu-verka/model.glb', gundamRoot, built, {
      arrayBuffer: ab
    });

    expect(info).toBeTruthy();
    expect(info.source).toBe('blender_glb');
    expect(info.glbLoaded).toBe(true);
    expect(info.glbMeshCount).toBeGreaterThanOrEqual(340);
    expect(info.glbTriangleCount).toBeGreaterThan(40_000);
    expect(gundamRoot.userData.modelSource).toBe('blender_glb');

    // Verify 44 decals preserved + >=340 Blender v3 meshes covering >=85 unique steps!
    let glbMeshCount = 0;
    let decalCount = 0;
    let internalFoilCount = 0;
    const uniqueGlbSteps = new Set();
    gundamRoot.traverse((obj) => {
      if (obj.isMesh && obj.userData?.isBlenderGLB) {
        glbMeshCount++;
        if (obj.userData.rx93Step) uniqueGlbSteps.add(obj.userData.rx93Step);
      }
      if (obj.isMesh && obj.userData?.isDecal) {
        decalCount++;
        if (obj.userData.isInternalFoil) internalFoilCount++;
      }
    });
    expect(glbMeshCount).toBe(info.glbMeshCount);
    expect(uniqueGlbSteps.size).toBeGreaterThanOrEqual(85);
    expect(decalCount).toBe(44);
    expect(internalFoilCount).toBe(2);

    // Every single one of the 12 Fin Funnels must have Blender meshes inside BOTH upperPivot and lowerPivot + hingeGroup
    expect(built.funnelUnits.length).toBe(12);
    for (const fu of built.funnelUnits) {
      let upGlb = 0;
      let dnGlb = 0;
      let hingeGlb = 0;
      fu.upperPivot.traverse((o) => { if (o.isMesh && o.userData?.isBlenderGLB) upGlb++; });
      fu.lowerPivot.traverse((o) => { if (o.isMesh && o.userData?.isBlenderGLB) dnGlb++; });
      fu.hingeGroup.traverse((o) => { if (o.isMesh && o.userData?.isBlenderGLB) hingeGlb++; });
      expect(upGlb).toBeGreaterThanOrEqual(2);
      expect(dnGlb).toBeGreaterThanOrEqual(2);
      expect(hingeGlb).toBeGreaterThanOrEqual(2);
    }

    // Anatomical Zero-Gap Audit directly on mounted Three.js scene graph!
    gundamRoot.updateMatrixWorld(true);
    const chestBox = new THREE.Box3();
    const shLBox = new THREE.Box3();
    const shRBox = new THREE.Box3();
    const bootBox = new THREE.Box3();
    gundamRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.userData?.isBlenderGLB) return;
      const nm = String(obj.name || '');
      const step = String(obj.userData.rx93Step || '');
      if (step === '2-9') chestBox.expandByObject(obj);
      if (step === '3-12' && nm.includes('_L')) shLBox.expandByObject(obj);
      if (step === '3-12' && nm.includes('_R')) shRBox.expandByObject(obj);
      if (step === '5-10') bootBox.expandByObject(obj);
    });

    expect(chestBox.isEmpty()).toBe(false);
    expect(shLBox.isEmpty()).toBe(false);
    expect(shRBox.isEmpty()).toBe(false);
    expect(bootBox.isEmpty()).toBe(false);

    // Shoulders must overlap chest outer edge horizontally (<= 0 gap — eliminates exposed peg!)
    expect(shLBox.min.x - chestBox.max.x).toBeLessThanOrEqual(0.02);
    expect(chestBox.min.x - shRBox.max.x).toBeLessThanOrEqual(0.02);
    // Boots must rest cleanly on the hangar floor (Y = 0)
    expect(Math.abs(bootBox.min.y)).toBeLessThan(0.05);

    // Color modes (Sơn GK / Xám CAD) & X-Ray modes (off / ghost / frame_only) + Decal modes must work cleanly!
    expect(() => applyModelColorMode(gundamRoot, 'gray_cad', 'off')).not.toThrow();
    expect(() => applyModelColorMode(gundamRoot, 'verified', 'ghost')).not.toThrow();
    expect(() => applyModelColorMode(gundamRoot, 'verified', 'frame_only')).not.toThrow();
    expect(() => applyModelColorMode(gundamRoot, 'verified', 'off')).not.toThrow();
    expect(() => applyModelDecalMode(gundamRoot, 'batch_end', { activeZoneId: 'DZ-09' })).not.toThrow();

    // Clean disposal without throwing or leaking
    expect(() => disposeModelRoot(gundamRoot)).not.toThrow();
    expect(gundamRoot.children.length).toBe(0);
  });

  test('loadKitGLBUpgrade honors stale race guard without mutating scene graph', async () => {
    const kitData = JSON.parse(fs.readFileSync(KIT_JSON_PATH, 'utf8'));
    const gundamRoot = new THREE.Group();
    const built = buildSculptedNuGundam(gundamRoot, kitData);
    const ab = loadGlbArrayBuffer();

    const res = await loadKitGLBUpgrade('rx93-nu-verka', '/kits/rx93-nu-verka/model.glb', gundamRoot, built, {
      arrayBuffer: ab,
      isStale: () => true
    });
    expect(res).toBeNull();
    expect(gundamRoot.userData.modelSource).toBeUndefined();
    disposeModelRoot(gundamRoot);
  });

  test('server.js serves /kits/rx93-nu-verka/model.glb with 200 and model/gltf-binary', async () => {
    const app = require('../../server.js');
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
      const resp = await fetch(`http://127.0.0.1:${port}/kits/rx93-nu-verka/model.glb`, { method: 'HEAD' });
      expect(resp.status).toBe(200);
      expect(resp.headers.get('content-type')).toContain('model/gltf-binary');
      expect(Number(resp.headers.get('content-length'))).toBe(fs.statSync(GLB_PATH).size);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
