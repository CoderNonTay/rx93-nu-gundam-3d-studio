import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';

import { parseStaticGlbToThree } from '../../src/kit3dRegistry.js';

const ROOT = path.resolve(import.meta.dir, '../..');
const KIT_JSON_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/kit.json');
const BLENDER_SCRIPTS_DIR = path.join(ROOT, 'scripts/blender');

const REQUIRED_15_KEYS = [
  'rx93_step',
  'rx93_section',
  'rx93_sub',
  'rx93_side',
  'rx93_runner',
  'rx93_part_id',
  'rx93_part_code',
  'rx93_instance',
  'rx93_mat_role',
  'rx93_is_outer_armor',
  'rx93_is_curved',
  'rx93_pivot_pos',
  'rx93_from_dir',
  'rx93_funnel_slot',
  'rx93_funnel_part'
];

function parseGlbJsonChunk(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  expect(dv.getUint32(0, true)).toBe(0x46546c67); // "glTF"
  expect(dv.getUint32(4, true)).toBe(2);
  expect(dv.getUint32(8, true)).toBe(arrayBuffer.byteLength);

  const jsonLen = dv.getUint32(12, true);
  const jsonType = dv.getUint32(16, true);
  expect(jsonType).toBe(0x4e4f534a); // "JSON"
  const jsonText = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer, 20, jsonLen));
  return JSON.parse(jsonText);
}

describe('R7-M1: Blender GK Core Library & Upper-Body Part-Accurate Sculpt (Sec 1–3)', () => {
  let tmpDir = '';
  let glbBuffer = null;
  let gltfJson = null;
  let blenderReport = null;
  let parsedScene = null;
  let meshObjects = [];
  let kitData = null;

  beforeAll(() => {
    kitData = JSON.parse(fs.readFileSync(KIT_JSON_PATH, 'utf8'));
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'r7_m1_upper_'));
    fs.chmodSync(tmpDir, 0o700);

    const driverPath = path.join(tmpDir, 'build_upper_probe.py');
    const outGlbPath = path.join(tmpDir, 'upper_sec01_03.glb');
    const outReportPath = path.join(tmpDir, 'upper_report.json');

    fs.writeFileSync(
      driverPath,
      [
        'import sys, json',
        `sys.path.insert(0, ${JSON.stringify(BLENDER_SCRIPTS_DIR)})`,
        'from rx93_lib import RX93BuildContext, validate_section_contract, export_ctx_glb',
        'from sec01_02_head_torso import build_sec01_02_head_torso',
        'from sec03_shoulders_arms import build_sec03_shoulders_arms',
        'ctx = RX93BuildContext()',
        'build_sec01_02_head_torso(ctx)',
        'build_sec03_shoulders_arms(ctx)',
        'report = validate_section_contract(ctx, [1, 2, 3])',
        `glb_info = export_ctx_glb(ctx, ${JSON.stringify(outGlbPath)})`,
        'report["glb_info"] = glb_info',
        `open(${JSON.stringify(outReportPath)}, "w", encoding="utf-8").write(json.dumps(report))`
      ].join('\n'),
      'utf8'
    );

    const proc = Bun.spawnSync(
      [
        '/usr/bin/blender',
        '--background',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '--python',
        driverPath
      ],
      {
        cwd: ROOT,
        env: { ...process.env, PYTHONHOME: '/usr' }
      }
    );

    if (proc.exitCode !== 0) {
      const stderr = new TextDecoder().decode(proc.stderr);
      const stdout = new TextDecoder().decode(proc.stdout);
      throw new Error(`Headless Blender failed (exit ${proc.exitCode}):\n${stdout}\n${stderr}`);
    }

    expect(fs.existsSync(outGlbPath)).toBe(true);
    expect(fs.existsSync(outReportPath)).toBe(true);

    blenderReport = JSON.parse(fs.readFileSync(outReportPath, 'utf8'));
    const rawBuf = fs.readFileSync(outGlbPath);
    glbBuffer = rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength);
    gltfJson = parseGlbJsonChunk(glbBuffer);

    const parsed = parseStaticGlbToThree(glbBuffer);
    parsedScene = parsed.scene;
    parsedScene.updateMatrixWorld(true);

    meshObjects = [];
    parsedScene.traverse((obj) => {
      if (obj.isMesh && obj.geometry) {
        meshObjects.push(obj);
      }
    });
  });

  afterAll(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('1. build hygiene: esbuild binary exists and .gitignore/.gcloudignore exclude *.blend*', () => {
    expect(fs.existsSync(path.join(ROOT, 'node_modules/.bin/esbuild'))).toBe(true);
    const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
    const gcloudignore = fs.readFileSync(path.join(ROOT, '.gcloudignore'), 'utf8');
    for (const pat of ['*.blend', '*.blend1', '*.blend*']) {
      expect(gitignore).toContain(pat);
      expect(gcloudignore).toContain(pat);
    }
  });

  test('2. exact kit.json step, tuple, piece & microSteps quota conservation (26 steps, 0 combine/phantom, 149 tuples, 213 pieces)', () => {
    expect(blenderReport.passed).toBe(true);
    expect(blenderReport.expected_physical_steps).toBe(26);
    expect(blenderReport.covered_physical_steps).toBe(26);
    expect(blenderReport.expected_combine_steps).toBe(2);
    expect(blenderReport.combine_step_meshes).toBe(0);
    expect(blenderReport.phantom_steps.length).toBe(0);
    expect(blenderReport.expected_tuples).toBe(149);
    expect(blenderReport.covered_tuples).toBe(149);
    expect(blenderReport.expected_pieces).toBe(213);
    expect(blenderReport.emitted_pieces).toBe(213);
    expect(meshObjects.length).toBe(213);

    // Build authoritative Sec 1-3 ledger from kit.json
    const upperSections = kitData.sections.filter((s) => [1, 2, 3].includes(Number(s.id)));
    const expectedPhysicalSteps = new Set();
    const pureCombineSteps = new Set();
    const expectedTupleQty = new Map();
    const expectedSubBucketQty = new Map();

    for (const sec of upperSections) {
      for (const st of sec.steps) {
        const parts = st.parts || [];
        if (parts.length === 0) {
          pureCombineSteps.add(st.step);
          continue;
        }
        expectedPhysicalSteps.add(st.step);
        for (const [runner, partId, qty] of parts) {
          expectedTupleQty.set(`${st.step}|${runner}|${partId}`, Number(qty));
        }
        for (const ms of st.microSteps || []) {
          for (const [runner, partId, subQty] of ms.parts || []) {
            const bKey = `${st.step}|${runner}|${partId}|${ms.order}`;
            expectedSubBucketQty.set(bKey, (expectedSubBucketQty.get(bKey) || 0) + Number(subQty));
          }
        }
      }
    }

    expect(expectedPhysicalSteps.size).toBe(26);
    expect(pureCombineSteps.has('3-10')).toBe(true);
    expect(pureCombineSteps.has('3-15')).toBe(true);
    expect(expectedTupleQty.size).toBe(149);

    const actualSteps = new Set();
    const actualTupleQty = new Map();
    const actualSubBucketQty = new Map();
    const instanceSets = new Map();

    for (const mesh of meshObjects) {
      const ex = mesh.userData;
      expect(pureCombineSteps.has(ex.rx93_step)).toBe(false);
      expect(['1-4', '1-5', '1-6', '3-1'].includes(ex.rx93_step)).toBe(false);
      expect(expectedPhysicalSteps.has(ex.rx93_step)).toBe(true);
      actualSteps.add(ex.rx93_step);

      const tKey = `${ex.rx93_step}|${ex.rx93_runner}|${ex.rx93_part_id}`;
      actualTupleQty.set(tKey, (actualTupleQty.get(tKey) || 0) + 1);

      const bKey = `${tKey}|${ex.rx93_sub}`;
      actualSubBucketQty.set(bKey, (actualSubBucketQty.get(bKey) || 0) + 1);

      if (!instanceSets.has(tKey)) instanceSets.set(tKey, new Set());
      instanceSets.get(tKey).add(ex.rx93_instance);
    }

    expect(actualSteps.size).toBe(26);
    expect(actualTupleQty.size).toBe(149);

    for (const [tKey, expQty] of expectedTupleQty.entries()) {
      expect(actualTupleQty.get(tKey)).toBe(expQty);
      const instSet = instanceSets.get(tKey);
      expect(instSet.size).toBe(expQty);
      for (let i = 0; i < expQty; i++) {
        expect(instSet.has(i)).toBe(true);
      }
    }

    for (const [bKey, expSubQty] of expectedSubBucketQty.entries()) {
      expect(actualSubBucketQty.get(bKey)).toBe(expSubQty);
    }

    // Explicitly verify multi-microStep split tuples & skipped-sub steps
    expect(actualSubBucketQty.get('3-11|G4|13|1')).toBe(2);
    expect(actualSubBucketQty.get('3-11|G4|13|2')).toBe(2);
    expect(actualSubBucketQty.get('3-11|B2|5|1')).toBe(2);
    expect(actualSubBucketQty.get('3-11|B2|5|2')).toBe(2);
    expect(actualSubBucketQty.get('3-12|G2|7|1')).toBe(2);
    expect(actualSubBucketQty.get('3-12|G2|7|2')).toBe(2);

    expect(actualSubBucketQty.get('1-2|G3|3|3')).toBe(1);
    expect(actualSubBucketQty.get('1-2|A1|14|3')).toBe(1);
    expect(actualSubBucketQty.get('2-5|A3|14|3')).toBe(1);
    expect(actualSubBucketQty.get('2-8|A3|28|2')).toBe(1);
    expect(actualSubBucketQty.get('2-8|G6|5|3')).toBe(1);
    expect(actualSubBucketQty.get('3-6|A6|9|2')).toBe(2);
    expect(actualSubBucketQty.get('3-8|G1|35|2')).toBe(1);
    expect(actualTupleQty.get('2-10|G1|10')).toBe(1);
    expect(actualTupleQty.get('2-10|G1|11')).toBe(1);
  });

  test('3. 15-field node.extras schema, 1-primitive shared meshes, true local pivots, det > 0 & 100% outward triangle winding', () => {
    const gltfMeshNodes = (gltfJson.nodes || []).filter((n) => n.mesh !== undefined);
    expect(gltfMeshNodes.length).toBe(213);

    // Shared bpy.data.meshes multi-node instancing MUST be active (< 213 mesh nodes)
    expect(gltfJson.meshes.length).toBeLessThan(213);
    expect(gltfJson.meshes.length).toBeLessThanOrEqual(195);

    // Strictly 1 primitive per glTF mesh datablock
    for (const mDef of gltfJson.meshes) {
      expect(Array.isArray(mDef.primitives)).toBe(true);
      expect(mDef.primitives.length).toBe(1);
    }

    let nonZeroPivots = 0;
    for (const nDef of gltfMeshNodes) {
      const ex = nDef.extras;
      expect(ex && typeof ex === 'object').toBe(true);
      const keys = Object.keys(ex);
      expect(keys.length).toBe(15);
      for (const reqKey of REQUIRED_15_KEYS) {
        expect(Object.prototype.hasOwnProperty.call(ex, reqKey)).toBe(true);
      }

      expect(typeof ex.rx93_step).toBe('string');
      expect(Number.isInteger(ex.rx93_section)).toBe(true);
      expect(Number.isInteger(ex.rx93_sub)).toBe(true);
      expect([-1, 0, 1].includes(ex.rx93_side)).toBe(true);
      expect(typeof ex.rx93_runner).toBe('string');
      expect(typeof ex.rx93_part_id).toBe('string');
      expect(ex.rx93_part_code).toBe(`${ex.rx93_runner}(${ex.rx93_part_id})`);
      expect(Number.isInteger(ex.rx93_instance)).toBe(true);
      expect(typeof ex.rx93_mat_role).toBe('string');
      expect(typeof ex.rx93_is_outer_armor).toBe('boolean');
      expect(typeof ex.rx93_is_curved).toBe('boolean');
      expect(ex.rx93_funnel_slot).toBeNull();
      expect(ex.rx93_funnel_part).toBeNull();

      expect(Array.isArray(ex.rx93_pivot_pos) && ex.rx93_pivot_pos.length === 3).toBe(true);
      expect(Array.isArray(ex.rx93_from_dir) && ex.rx93_from_dir.length === 3).toBe(true);
      const fLen = Math.hypot(ex.rx93_from_dir[0], ex.rx93_from_dir[1], ex.rx93_from_dir[2]);
      expect(fLen).toBeGreaterThanOrEqual(0.35);
      expect(fLen).toBeLessThanOrEqual(2.40);

      // Naming suffix compatibility (_L, _R, _C)
      const reqTag = ex.rx93_side > 0 ? '_L' : ex.rx93_side < 0 ? '_R' : '_C';
      expect(String(nDef.name || '').includes(reqTag)).toBe(true);

      // True local part pivot: node.translation matches rx93_pivot_pos
      const tr = nDef.translation || [0, 0, 0];
      expect(Math.abs(tr[0] - ex.rx93_pivot_pos[0])).toBeLessThan(1e-3);
      expect(Math.abs(tr[1] - ex.rx93_pivot_pos[1])).toBeLessThan(1e-3);
      expect(Math.abs(tr[2] - ex.rx93_pivot_pos[2])).toBeLessThan(1e-3);
      if (Math.hypot(tr[0], tr[1], tr[2]) > 0.1) nonZeroPivots++;
    }
    expect(nonZeroPivots).toBe(213);

    // Verify det(matrixWorld) > 0 and 100% outward triangle winding vs exported vertex normals
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const triN = new THREE.Vector3();
    const vN0 = new THREE.Vector3();
    const vN1 = new THREE.Vector3();
    const vN2 = new THREE.Vector3();
    const avgN = new THREE.Vector3();
    const nMat = new THREE.Matrix3();

    let checkedTriangles = 0;
    let invertedTriangles = 0;
    let nanOrZeroNormals = 0;

    for (const mesh of meshObjects) {
      const det = mesh.matrixWorld.determinant();
      expect(det).toBeGreaterThan(0.99);

      const geo = mesh.geometry;
      const posAttr = geo.getAttribute('position');
      const nrmAttr = geo.getAttribute('normal');
      const idxAttr = geo.getIndex();
      expect(posAttr).toBeTruthy();
      expect(nrmAttr).toBeTruthy();
      nMat.getNormalMatrix(mesh.matrixWorld);

      for (let i = 0; i < nrmAttr.count; i++) {
        const nx = nrmAttr.getX(i);
        const ny = nrmAttr.getY(i);
        const nz = nrmAttr.getZ(i);
        const nl = Math.hypot(nx, ny, nz);
        if (!Number.isFinite(nl) || nl < 0.5) nanOrZeroNormals++;
      }

      const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3;
      for (let t = 0; t < triCount; t++) {
        const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

        p0.fromBufferAttribute(posAttr, i0).applyMatrix4(mesh.matrixWorld);
        p1.fromBufferAttribute(posAttr, i1).applyMatrix4(mesh.matrixWorld);
        p2.fromBufferAttribute(posAttr, i2).applyMatrix4(mesh.matrixWorld);
        e1.subVectors(p1, p0);
        e2.subVectors(p2, p0);
        triN.crossVectors(e1, e2);
        const area2 = triN.length();
        expect(area2).toBeGreaterThan(1e-10);
        triN.divideScalar(area2);

        vN0.fromBufferAttribute(nrmAttr, i0).applyMatrix3(nMat);
        vN1.fromBufferAttribute(nrmAttr, i1).applyMatrix3(nMat);
        vN2.fromBufferAttribute(nrmAttr, i2).applyMatrix3(nMat);
        avgN.copy(vN0).add(vN1).add(vN2).normalize();

        if (triN.dot(avgN) <= 0.0) {
          invertedTriangles++;
        }
        checkedTriangles++;
      }
    }

    expect(nanOrZeroNormals).toBe(0);
    expect(invertedTriangles).toBe(0);
    expect(checkedTriangles).toBeGreaterThan(8000);
  });

  test('4. seated Y-up envelopes, asymmetric forearms (3-7/3-8 Left, 3-9 Right), 13-pc/side 3-12 shoulder layers, X-Ray skeleton & BVH contacts', () => {
    const headBox = new THREE.Box3();
    const torsoBox = new THREE.Box3();
    const shBox = new THREE.Box3();
    const chest29Box = new THREE.Box3();
    const sh312LBox = new THREE.Box3();
    const sh312RBox = new THREE.Box3();

    const byStep = new Map();
    for (const m of meshObjects) {
      const ex = m.userData;
      if (!byStep.has(ex.rx93_step)) byStep.set(ex.rx93_step, []);
      byStep.get(ex.rx93_step).push(m);

      if (ex.rx93_section === 1) headBox.expandByObject(m);
      if (ex.rx93_section === 2) torsoBox.expandByObject(m);
      if (['3-12', '3-13', '3-14'].includes(ex.rx93_step)) shBox.expandByObject(m);
      if (ex.rx93_step === '2-9') chest29Box.expandByObject(m);
      if (ex.rx93_step === '3-12' && m.name.includes('_L')) sh312LBox.expandByObject(m);
      if (ex.rx93_step === '3-12' && m.name.includes('_R')) sh312RBox.expandByObject(m);
    }

    const headCenter = headBox.getCenter(new THREE.Vector3());
    const shCenter = shBox.getCenter(new THREE.Vector3());
    expect(headCenter.y).toBeGreaterThan(8.20);
    expect(headCenter.y).toBeLessThan(8.58);
    expect(shCenter.y).toBeGreaterThan(7.42);
    expect(shCenter.y).toBeLessThan(7.76);
    expect(torsoBox.min.y).toBeGreaterThan(5.30);
    expect(torsoBox.min.y).toBeLessThan(5.55);

    // Chest to Pauldron X-overlap gate (compatibility with blender_glb_pipeline.test.js:118-119)
    expect(sh312LBox.min.x - chest29Box.max.x).toBeLessThanOrEqual(0.02);
    expect(chest29Box.min.x - sh312RBox.max.x).toBeLessThanOrEqual(0.02);

    // Asymmetric forearm purity: 3-7 (5 pcs) & 3-8 (1 pc) strictly Left (+1, X > +1.5); 3-9 (5 pcs) strictly Right (-1, X < -1.5)
    const leftSaberMeshes = [...(byStep.get('3-7') || []), ...(byStep.get('3-8') || [])];
    expect(leftSaberMeshes.length).toBe(6);
    for (const m of leftSaberMeshes) {
      const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
      expect(m.userData.rx93_side).toBe(1);
      expect(c.x).toBeGreaterThan(1.50);
    }

    const rightPodMeshes = byStep.get('3-9') || [];
    expect(rightPodMeshes.length).toBe(5);
    for (const m of rightPodMeshes) {
      const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
      expect(m.userData.rx93_side).toBe(-1);
      expect(c.x).toBeLessThan(-1.50);
    }

    // Step 3-12 13-piece/side multi-facet non-monolithic layered shoulder fidelity
    const sh312 = byStep.get('3-12') || [];
    expect(sh312.length).toBe(26);
    for (const side of [-1, 1]) {
      const sideMeshes = sh312.filter((m) => m.userData.rx93_side === side);
      expect(sideMeshes.length).toBe(13);
      expect(sideMeshes.filter((m) => m.userData.rx93_sub === 1).length).toBe(4);
      expect(sideMeshes.filter((m) => m.userData.rx93_sub === 2).length).toBe(4);
      expect(sideMeshes.filter((m) => m.userData.rx93_sub === 3).length).toBe(5);

      const codes = new Set(sideMeshes.map((m) => m.userData.rx93_part_code));
      expect(codes.size).toBe(12); // G2(7) appears twice per side (front sub=1 & rear sub=2) = 13 pieces across 12 codes

      const frontMain = sideMeshes.find((m) => m.userData.rx93_part_code === 'A5(7)');
      const rearMain = sideMeshes.find((m) => m.userData.rx93_part_code === 'A5(9)');
      const roofSpine = sideMeshes.find((m) => m.userData.rx93_part_code === 'A8(14)');
      expect(frontMain.geometry.getIndex().count / 3).toBeGreaterThan(20);
      expect(rearMain.geometry.getIndex().count / 3).toBeGreaterThan(20);

      const cFront = new THREE.Box3().setFromObject(frontMain).getCenter(new THREE.Vector3());
      const cRear = new THREE.Box3().setFromObject(rearMain).getCenter(new THREE.Vector3());
      const cRoof = new THREE.Box3().setFromObject(roofSpine).getCenter(new THREE.Vector3());
      expect(cFront.z).toBeGreaterThan(0.35);
      expect(cRear.z).toBeLessThan(-0.35);
      expect(cRoof.y).toBeGreaterThan(cFront.y + 0.20);
    }

    // X-Ray rx93_is_outer_armor inner skeleton vs outer armor separation
    const findByCode = (step, code) =>
      (byStep.get(step) || []).filter((m) => m.userData.rx93_part_code === code);

    for (const [st, code] of [
      ['1-1', 'G5(6)'],
      ['1-1', 'A2(6)'],
      ['1-1', 'A2(7)'],
      ['1-2', 'G3(3)'],
      ['2-1', 'G3(7)'],
      ['2-4', 'G5(4)'],
      ['2-5', 'A3(13)'],
      ['2-6', 'G4(7)'],
      ['3-12', 'A8(14)'],
      ['3-13', 'A8(15)'],
      ['3-14', 'A8(8)'],
      ['3-16', 'B3(11)'],
      ['3-16', 'C6(2)']
    ]) {
      const matches = findByCode(st, code);
      expect(matches.length).toBeGreaterThan(0);
      for (const m of matches) expect(m.userData.rx93_is_outer_armor).toBe(false);
    }

    for (const [st, code] of [
      ['1-1', 'A1(7)'],
      ['1-2', 'A1(13)'],
      ['1-3', 'G1(26)'],
      ['1-3', 'A2(5)'],
      ['2-4', 'A2(10)'],
      ['2-9', 'A2(15)'],
      ['2-10', 'G1(10)'],
      ['3-12', 'A5(7)'],
      ['3-12', 'E5(9)'],
      ['3-14', 'G1(20)'],
      ['3-16', 'A6(2)'],
      ['3-16', 'A6(3)']
    ]) {
      const matches = findByCode(st, code);
      expect(matches.length).toBeGreaterThan(0);
      for (const m of matches) expect(m.userData.rx93_is_outer_armor).toBe(true);
    }

    // Verify all 12 upper-body BVH surface-to-surface joint contact tolerances <= 0.02u
    expect(blenderReport.upper_body_bvh.passed).toBe(true);
    const dists = blenderReport.upper_body_bvh.distances;
    expect(Object.keys(dists).length).toBe(12);
    for (const [, gap] of Object.entries(dists)) {
      expect(gap).toBeLessThanOrEqual(0.02);
    }
  });

  test('5. THREE.Raycaster hits exact host parts with dot(hitNormal, decalNormal) >= 0.90 across all 10 upper-body decals (DZ-01..03)', () => {
    const UPPER_DECALS = [
      {
        label: 'DZ-01 #181 Right Eye',
        pos: [-0.086, 8.344, 0.278],
        normal: [0.2182, 0.0, 0.9759],
        step: '1-1',
        side: 0,
        code: 'G5(6)'
      },
      {
        label: 'DZ-01 #181 Left Eye',
        pos: [0.086, 8.344, 0.278],
        normal: [-0.2182, 0.0, 0.9759],
        step: '1-1',
        side: 0,
        code: 'G5(6)'
      },
      {
        label: 'DZ-01 #179 Front Crown Cam',
        pos: [0.0, 8.742, 0.342],
        normal: [0.0, 0.0, 1.0],
        step: '1-3',
        side: 0,
        code: 'A1(9)'
      },
      {
        label: 'DZ-01 #180 Rear Crown Cam',
        pos: [0.0, 8.738, -0.382],
        normal: [0.0, 0.0, -1.0],
        step: '1-3',
        side: 0,
        code: 'A1(9)'
      },
      {
        label: 'DZ-02 Right Chest E.F.S.F.',
        pos: [-0.67, 7.39, 0.625],
        normal: [-0.0799, 0.5463, 0.8338],
        step: '2-9',
        side: -1,
        code: 'A2(15)'
      },
      {
        label: 'DZ-02 Left Chest LOND BELL',
        pos: [0.67, 7.39, 0.625],
        normal: [0.0799, 0.5463, 0.8338],
        step: '2-9',
        side: 1,
        code: 'A2(16)'
      },
      {
        label: 'DZ-03 Right Shoulder Front',
        pos: [-1.5179, 7.5619, 0.502],
        normal: [0.0, 0.0, 1.0],
        step: '3-12',
        side: -1,
        code: 'A5(7)'
      },
      {
        label: 'DZ-03 Right Shoulder Rear',
        pos: [-1.5179, 7.5619, -0.502],
        normal: [0.0, 0.0, -1.0],
        step: '3-12',
        side: -1,
        code: 'A5(9)'
      },
      {
        label: 'DZ-03 Left Shoulder Front',
        pos: [1.5179, 7.5619, 0.502],
        normal: [0.0, 0.0, 1.0],
        step: '3-12',
        side: 1,
        code: 'A5(7)'
      },
      {
        label: 'DZ-03 Left Shoulder Rear',
        pos: [1.5179, 7.5619, -0.502],
        normal: [0.0, 0.0, -1.0],
        step: '3-12',
        side: 1,
        code: 'A5(9)'
      }
    ];

    const raycaster = new THREE.Raycaster();
    const nMat = new THREE.Matrix3();

    for (const d of UPPER_DECALS) {
      const decalN = new THREE.Vector3(...d.normal).normalize();
      const origin = new THREE.Vector3(...d.pos).addScaledVector(decalN, 0.25);
      const dir = decalN.clone().negate();
      raycaster.set(origin, dir);
      raycaster.near = 0.001;
      raycaster.far = 0.55;

      const hits = raycaster.intersectObjects(meshObjects, false);
      expect(hits.length).toBeGreaterThan(0);

      const firstHit = hits[0];
      const hitEx = firstHit.object.userData;
      expect(`${d.label}: ${hitEx.rx93_step} ${hitEx.rx93_part_code} side=${hitEx.rx93_side}`).toBe(
        `${d.label}: ${d.step} ${d.code} side=${d.side}`
      );

      nMat.getNormalMatrix(firstHit.object.matrixWorld);
      const worldHitN = firstHit.face.normal.clone().applyMatrix3(nMat).normalize();
      expect(worldHitN.dot(decalN)).toBeGreaterThanOrEqual(0.92);
    }
  });
});
