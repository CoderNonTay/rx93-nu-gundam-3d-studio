import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dir, '../..');
const GEN_SCRIPT = path.join(ROOT, 'scripts/ai3d/generate_3d_ai.py');
const BLENDER_SCRIPT = path.join(ROOT, 'scripts/ai3d/blender_normalize_and_render.py');
const GCLOUDIGNORE_PATH = path.join(ROOT, '.gcloudignore');
const PACKAGE_JSON_PATH = path.join(ROOT, 'package.json');
const HEAD_REF = path.join(ROOT, 'pilot_ai3d/refs/pilot_ref_head.jpg');
const SHOULDER_REF = path.join(ROOT, 'pilot_ai3d/refs/pilot_ref_shoulder.jpg');
const MODEL_GLB_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/model.glb');

const PYTHON_BIN = fs.existsSync('/opt/pyenv/shims/python3') ? '/opt/pyenv/shims/python3' : 'python3';
const BLENDER_BIN = '/usr/bin/blender';

const SECRET_KEYS = [
  'TRIPO_API_KEY',
  'FAL_KEY',
  'RODIN_API_KEY',
  'HYPER3D_API_KEY',
  'MESHY_API_KEY',
  'HF_SPACES_TOKEN',
  'HF_TOKEN',
  'HUGGINGFACE_HUB_TOKEN',
];

const decoder = new TextDecoder();

function runCmd(cmd, opts = {}) {
  const proc = Bun.spawnSync(cmd, {
    cwd: opts.cwd || ROOT,
    env: opts.env || process.env,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    exitCode: proc.exitCode,
    stdout: decoder.decode(proc.stdout),
    stderr: decoder.decode(proc.stderr),
  };
}

function cleanSecretEnv(overrides = {}) {
  const env = { ...process.env };
  for (const key of SECRET_KEYS) {
    delete env[key];
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined || v === null) {
      delete env[k];
    } else {
      env[k] = String(v);
    }
  }
  return env;
}

function createMinimalValidPng() {
  // Valid 1x1 RGB PNG (67 bytes)
  return Buffer.from(
    '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de' +
      '0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082',
    'hex',
  );
}

function createMinimalValidWebp() {
  // Minimal valid RIFF....WEBPVP8L 1x1 lossless WebP
  const vp8l = Buffer.from('2f0000000000000000000000', 'hex');
  const riffSize = 4 + 8 + vp8l.length;
  const buf = Buffer.alloc(12 + 8 + vp8l.length);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(riffSize, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8L', 12, 'ascii');
  buf.writeUInt32LE(vp8l.length, 16);
  vp8l.copy(buf, 20);
  return buf;
}

function createMinimalValidGlb(totalBytes = 2048, version = 2) {
  // Construct a real 4-byte-aligned GLB binary with JSON chunk 0 padded with spaces
  const alignedTotal = Math.ceil(totalBytes / 4) * 4;
  const jsonPayloadLen = alignedTotal - 20;
  const baseJson = '{"asset":{"version":"2.0"}}';
  const paddedJson = Buffer.from(baseJson.padEnd(jsonPayloadLen, ' '), 'utf8');
  const buf = Buffer.alloc(alignedTotal);
  buf.write('glTF', 0, 'ascii');
  buf.writeUInt32LE(version, 4);
  buf.writeUInt32LE(alignedTotal, 8);
  buf.writeUInt32LE(paddedJson.length, 12);
  buf.write('JSON', 16, 'ascii');
  paddedJson.copy(buf, 20);
  return buf;
}

/**
 * Pure-JS binary GLB v2 parser (zero dependency on three / node_modules).
 * Verifies GLB header, JSON & BIN chunks, unit node scales, identity matrices,
 * material names, exact triangle counts, and decoded float32 vertex Y-up AABB.
 */
function parseGlbFull(filePath) {
  const buf = fs.readFileSync(filePath);
  expect(buf.length).toBeGreaterThan(1024);

  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const magic = dv.getUint32(0, true);
  const version = dv.getUint32(4, true);
  const declaredLen = dv.getUint32(8, true);

  expect(magic).toBe(0x46546c67); // 'glTF'
  expect(version).toBe(2);
  expect(declaredLen).toBe(buf.byteLength);

  let offset = 12;
  let gltf = null;
  let binChunk = null;
  while (offset + 8 <= buf.byteLength) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    const chunkData = buf.subarray(offset + 8, offset + 8 + chunkLen);
    if (chunkType === 0x4e4f534a) {
      gltf = JSON.parse(chunkData.toString('utf8'));
    } else if (chunkType === 0x004e4942) {
      binChunk = chunkData;
    }
    offset += 8 + chunkLen;
  }

  expect(gltf).not.toBeNull();
  expect(binChunk).not.toBeNull();

  const identityMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const nodes = gltf.nodes || [];
  for (const node of nodes) {
    if (node.scale !== undefined) {
      expect(node.scale.length).toBe(3);
      for (const s of node.scale) {
        expect(Math.abs(s - 1.0)).toBeLessThan(1e-5);
      }
    }
    if (node.translation !== undefined) {
      expect(node.translation.length).toBe(3);
      for (const t of node.translation) {
        expect(Math.abs(t)).toBeLessThan(1e-5);
      }
    }
    if (node.rotation !== undefined) {
      expect(node.rotation.length).toBe(4);
      expect(Math.abs(node.rotation[0])).toBeLessThan(1e-5);
      expect(Math.abs(node.rotation[1])).toBeLessThan(1e-5);
      expect(Math.abs(node.rotation[2])).toBeLessThan(1e-5);
      expect(Math.abs(Math.abs(node.rotation[3]) - 1.0)).toBeLessThan(1e-5);
    }
    if (node.matrix !== undefined) {
      expect(node.matrix.length).toBe(16);
      for (let i = 0; i < 16; i += 1) {
        expect(Math.abs(node.matrix[i] - identityMatrix[i])).toBeLessThan(1e-5);
      }
    }
  }

  const accessors = gltf.accessors || [];
  const bufferViews = gltf.bufferViews || [];
  const binDv = new DataView(binChunk.buffer, binChunk.byteOffset, binChunk.byteLength);

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let totalVerts = 0;
  let totalTris = 0;

  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const posIdx = prim.attributes?.POSITION;
      expect(posIdx).toBeDefined();
      const acc = accessors[posIdx];
      expect(acc.componentType).toBe(5126); // FLOAT
      expect(acc.type).toBe('VEC3');
      expect(Array.isArray(acc.min)).toBe(true);
      expect(Array.isArray(acc.max)).toBe(true);

      const bv = bufferViews[acc.bufferView];
      const baseOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
      const stride = bv.byteStride || 12;

      for (let i = 0; i < acc.count; i += 1) {
        const pOff = baseOffset + i * stride;
        const x = binDv.getFloat32(pOff, true);
        const y = binDv.getFloat32(pOff + 4, true);
        const z = binDv.getFloat32(pOff + 8, true);
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (z < minZ) minZ = z;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (z > maxZ) maxZ = z;
      }
      totalVerts += acc.count;
      if (prim.indices !== undefined) {
        totalTris += Math.floor(accessors[prim.indices].count / 3);
      } else {
        totalTris += Math.floor(acc.count / 3);
      }
    }
  }

  return {
    bytes: buf.byteLength,
    gltf,
    nodes,
    materials: (gltf.materials || []).map((m) => m.name),
    extensionsUsed: gltf.extensionsUsed || [],
    extensionsRequired: gltf.extensionsRequired || [],
    totalVerts,
    totalTris,
    bounds: {
      minX,
      maxX,
      minY,
      maxY,
      minZ,
      maxZ,
      width: maxX - minX,
      height: maxY - minY,
      depth: maxZ - minZ,
      centerX: 0.5 * (minX + maxX),
      centerZ: 0.5 * (minZ + maxZ),
    },
  };
}

function parsePngHeader(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = Buffer.from('89504e470d0a1a0a', 'hex');
  expect(buf.subarray(0, 8).equals(sig)).toBe(true);
  expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return {
    bytes: buf.length,
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

let tmpDir;
let samplePngPath;
let sampleWebpPath;
let spoofedJpegAsPngPath;
let spoofedPngAsJpgPath;
let corruptHtmlAsJpgPath;
let truncatedFilePath;
let fakeWavAsWebpPath;
let syntheticGlbMeshPath;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'r8_m1_ai3d_'));
  fs.chmodSync(tmpDir, 0o700);

  samplePngPath = path.join(tmpDir, 'sample.png');
  fs.writeFileSync(samplePngPath, createMinimalValidPng());

  sampleWebpPath = path.join(tmpDir, 'sample.webp');
  fs.writeFileSync(sampleWebpPath, createMinimalValidWebp());

  spoofedJpegAsPngPath = path.join(tmpDir, 'spoofed_jpeg.png');
  fs.copyFileSync(HEAD_REF, spoofedJpegAsPngPath);

  spoofedPngAsJpgPath = path.join(tmpDir, 'spoofed_png.jpg');
  fs.writeFileSync(spoofedPngAsJpgPath, createMinimalValidPng());

  corruptHtmlAsJpgPath = path.join(tmpDir, 'not_an_image.jpg');
  fs.writeFileSync(corruptHtmlAsJpgPath, '<!DOCTYPE html><html><body>Error 502</body></html>');

  truncatedFilePath = path.join(tmpDir, 'truncated.jpg');
  fs.writeFileSync(truncatedFilePath, Buffer.from([0xff, 0xd8, 0xff, 0xe0]));

  fakeWavAsWebpPath = path.join(tmpDir, 'wav_pretending.webp');
  fs.writeFileSync(fakeWavAsWebpPath, Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt \x10\x00\x00\x00'));

  syntheticGlbMeshPath = path.join(tmpDir, 'dummy_mesh.glb');
  fs.writeFileSync(syntheticGlbMeshPath, createMinimalValidGlb(2048));
});

afterAll(() => {
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe('R8-M1 Suite A — generate_3d_ai.py CLI, MIME, Multi-View, Priority, Redaction & Safe Download', () => {
  test(
    'A1: Real pilot JPEGs (head & shoulder) across tripo (v3.1/v3.0/v2.5 + v3), fal (all 4 models), rodin, and meshy via --dry-run',
    () => {
      const dummyOut = path.join(tmpDir, 'should_not_exist.glb');

      // Tripo default + all 3 model versions on both real pilot JPEGs
      for (const imgPath of [HEAD_REF, SHOULDER_REF]) {
        const resDefault = runCmd([
          PYTHON_BIN,
          GEN_SCRIPT,
          '--provider',
          'tripo',
          '--image',
          imgPath,
          '--out',
          dummyOut,
          '--dry-run',
        ]);
        expect(resDefault.exitCode).toBe(0);
        const plan = JSON.parse(resDefault.stdout);
        expect(plan.dry_run).toBe(true);
        expect(plan.provider).toBe('tripo');
        expect(plan.mode).toBe('single_view');
        expect(plan.images.front.mime).toBe('image/jpeg');
        expect(plan.images.front.format).toBe('jpg');
        expect(plan.images.front.ext).toBe('jpg');
        expect(plan.upload_content_type).toBe('image/jpeg');
        expect(plan.payload.type).toBe('image_to_model');
        expect(plan.payload.file.type).toBe('jpg');
        expect(plan.payload.file.type).not.toBe('png');
        expect(['v3.0-20250812', 'v3.1-20260211']).toContain(plan.payload.model_version);
        expect(fs.existsSync(dummyOut)).toBe(false);
      }

      for (const ver of ['v3.1-20260211', 'v3.0-20250812', 'v2.5-20250123']) {
        const res = runCmd([
          PYTHON_BIN,
          GEN_SCRIPT,
          '--provider',
          'tripo',
          '--model-version',
          ver,
          '--image',
          HEAD_REF,
          '--out',
          dummyOut,
          '--dry-run',
        ]);
        expect(res.exitCode).toBe(0);
        const plan = JSON.parse(res.stdout);
        expect(plan.payload.model_version).toBe(ver);
        expect(plan.upload_endpoint).toBe('https://api.tripo3d.ai/v2/openapi/upload');
        expect(plan.endpoint).toBe('https://api.tripo3d.ai/v2/openapi/task');
      }

      // Tripo optional v3 escape hatch
      const tripoV3 = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'tripo',
        '--tripo-api-version',
        'v3',
        '--model-version',
        'v3.1-20260211',
        '--image',
        HEAD_REF,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(tripoV3.exitCode).toBe(0);
      const tripoV3Plan = JSON.parse(tripoV3.stdout);
      expect(tripoV3Plan.upload_endpoint).toBe('https://openapi.tripo3d.ai/v3/files');
      expect(tripoV3Plan.endpoint).toBe('https://openapi.tripo3d.ai/v3/generation/image-to-model');
      expect(tripoV3Plan.payload.model).toBe('v3.1-20260211');

      // fal.ai across all 4 models
      const falExpectations = [
        {
          model: 'fal-ai/trellis-2',
          check: (p) => {
            expect(p.endpoint).toBe('https://queue.fal.run/fal-ai/trellis-2');
            expect(p.payload.image_url.startsWith('data:image/jpeg;base64,')).toBe(true);
            expect(p.payload.resolution).toBe(1024);
          },
        },
        {
          model: 'fal-ai/hunyuan3d/v2',
          check: (p) => {
            expect(p.endpoint).toBe('https://queue.fal.run/fal-ai/hunyuan3d/v2');
            expect(p.payload.input_image_url.startsWith('data:image/jpeg;base64,')).toBe(true);
            expect(p.payload.textured_mesh).toBe(true);
          },
        },
        {
          model: 'tripo3d/tripo/v2.5/image-to-3d',
          check: (p) => {
            expect(p.endpoint).toBe('https://queue.fal.run/tripo3d/tripo/v2.5/image-to-3d');
            expect(p.payload.image_url.startsWith('data:image/jpeg;base64,')).toBe(true);
            expect(p.payload.texture).toBe('standard');
            expect(p.payload.pbr).toBe(true);
          },
        },
        {
          model: 'fal-ai/hyper3d/rodin/v2.5',
          check: (p) => {
            expect(p.endpoint).toBe('https://queue.fal.run/fal-ai/hyper3d/rodin/v2.5');
            expect(Array.isArray(p.payload.image_urls)).toBe(true);
            expect(p.payload.image_urls[0].startsWith('data:image/jpeg;base64,')).toBe(true);
            expect(p.payload.seed).toBeLessThan(65536);
          },
        },
      ];
      for (const spec of falExpectations) {
        const res = runCmd([
          PYTHON_BIN,
          GEN_SCRIPT,
          '--provider',
          'fal',
          '--fal-model',
          spec.model,
          '--image',
          SHOULDER_REF,
          '--out',
          dummyOut,
          '--dry-run',
        ]);
        expect(res.exitCode).toBe(0);
        const plan = JSON.parse(res.stdout);
        expect(plan.provider).toBe('fal');
        expect(plan.auth_header_scheme).toBe('Key');
        expect(plan.headers.Authorization).toBe('Key <REDACTED>');
        spec.check(plan);
      }

      // Hyper3D Rodin direct v2
      const rodinRes = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'rodin',
        '--image',
        HEAD_REF,
        '--seed',
        '70000',
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(rodinRes.exitCode).toBe(0);
      const rodinPlan = JSON.parse(rodinRes.stdout);
      expect(rodinPlan.endpoint).toBe('https://api.hyper3d.com/api/v2/rodin');
      expect(rodinPlan.poll_endpoint).toBe('https://api.hyper3d.com/api/v2/status');
      expect(rodinPlan.download_endpoint).toBe('https://api.hyper3d.com/api/v2/download');
      expect(rodinPlan.payload.status_method).toBe('POST');
      expect(rodinPlan.payload.download_method).toBe('POST');
      expect(rodinPlan.payload.images[0].content_type).toBe('image/jpeg');
      expect(rodinPlan.payload.seed).toBe(70000 % 65536);

      // Meshy v1
      const meshyRes = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'meshy',
        '--image',
        SHOULDER_REF,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(meshyRes.exitCode).toBe(0);
      const meshyPlan = JSON.parse(meshyRes.stdout);
      expect(meshyPlan.endpoint).toBe('https://api.meshy.ai/openapi/v1/image-to-3d');
      expect(meshyPlan.payload.image_url.startsWith('data:image/jpeg;base64,')).toBe(true);
      expect(meshyPlan.payload.image_url.startsWith('data:image/png;')).toBe(false);
      expect(meshyPlan.payload.ai_model).toBe('latest');
      expect(meshyPlan.payload.target_formats).toEqual(['glb']);
    },
    30_000,
  );

  test(
    'A2: Magic-byte MIME detection overrides misleading extensions and cleanly rejects corrupt/non-image files',
    () => {
      const dummyOut = path.join(tmpDir, 'out_a2.glb');

      // Spoofed JPEG renamed .png MUST resolve to image/jpeg + jpg across all commercial providers
      for (const provider of ['tripo', 'fal', 'rodin', 'meshy']) {
        const res = runCmd([
          PYTHON_BIN,
          GEN_SCRIPT,
          '--provider',
          provider,
          '--image',
          spoofedJpegAsPngPath,
          '--out',
          dummyOut,
          '--dry-run',
        ]);
        expect(res.exitCode).toBe(0);
        const plan = JSON.parse(res.stdout);
        expect(plan.images.front.mime).toBe('image/jpeg');
        expect(plan.images.front.format).toBe('jpg');
        expect(plan.images.front.extension_matches).toBe(false);
        expect(plan.images.front.upload_filename).toBe('spoofed_jpeg.jpg');
        if (provider === 'tripo') {
          expect(plan.payload.file.type).toBe('jpg');
          expect(plan.upload_content_type).toBe('image/jpeg');
        } else if (provider === 'rodin') {
          expect(plan.payload.images[0].content_type).toBe('image/jpeg');
          expect(plan.payload.images[0].filename).toBe('spoofed_jpeg.jpg');
        } else if (provider === 'meshy') {
          expect(plan.payload.image_url.startsWith('data:image/jpeg;base64,')).toBe(true);
        } else if (provider === 'fal') {
          expect(plan.payload.image_url.startsWith('data:image/jpeg;base64,')).toBe(true);
        }
      }

      // Valid PNG, WebP, and spoofed PNG renamed .jpg
      const pngRes = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'tripo',
        '--image',
        samplePngPath,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(pngRes.exitCode).toBe(0);
      expect(JSON.parse(pngRes.stdout).images.front.mime).toBe('image/png');
      expect(JSON.parse(pngRes.stdout).payload.file.type).toBe('png');

      const spoofPngRes = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'tripo',
        '--image',
        spoofedPngAsJpgPath,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(spoofPngRes.exitCode).toBe(0);
      const spoofPngPlan = JSON.parse(spoofPngRes.stdout);
      expect(spoofPngPlan.images.front.mime).toBe('image/png');
      expect(spoofPngPlan.images.front.upload_filename).toBe('spoofed_png.png');

      const webpRes = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'tripo',
        '--image',
        sampleWebpPath,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(webpRes.exitCode).toBe(0);
      expect(JSON.parse(webpRes.stdout).images.front.mime).toBe('image/webp');
      expect(JSON.parse(webpRes.stdout).payload.file.type).toBe('webp');

      // Corrupt HTML, truncated file, and RIFF/WAVE masquerading as .webp MUST exit cleanly with code 2
      for (const badPath of [corruptHtmlAsJpgPath, truncatedFilePath, fakeWavAsWebpPath]) {
        const badRes = runCmd([
          PYTHON_BIN,
          GEN_SCRIPT,
          '--provider',
          'tripo',
          '--image',
          badPath,
          '--out',
          dummyOut,
          '--dry-run',
        ]);
        expect(badRes.exitCode).toBe(2);
        expect(badRes.stderr).toContain('ERROR:');
      }

      // Direct Python module import verification of detect_image_mime & zero gradio_client import
      const pyCheck = runCmd([
        PYTHON_BIN,
        '-c',
        `import sys, json; sys.path.insert(0, ${JSON.stringify(path.dirname(GEN_SCRIPT))}); ` +
          `import generate_3d_ai as g; ` +
          `out = {` +
          `'gradio_loaded': 'gradio_client' in sys.modules, ` +
          `'spoof': list(g.detect_image_mime(${JSON.stringify(spoofedJpegAsPngPath)})), ` +
          `'png': list(g.detect_image_mime(${JSON.stringify(samplePngPath)})), ` +
          `'webp': list(g.detect_image_mime(${JSON.stringify(sampleWebpPath)}))` +
          `}; print(json.dumps(out))`,
      ]);
      expect(pyCheck.exitCode).toBe(0);
      const pyObj = JSON.parse(pyCheck.stdout);
      expect(pyObj.gradio_loaded).toBe(false);
      expect(pyObj.spoof).toEqual(['image/jpeg', 'jpg']);
      expect(pyObj.png).toEqual(['image/png', 'png']);
      expect(pyObj.webp).toEqual(['image/webp', 'webp']);

      // Unreadable chmod 000 image file MUST exit cleanly with code 2 & ERROR: (zero Python traceback)
      const unreadableImgPath = path.join(tmpDir, 'unreadable_000.jpg');
      fs.copyFileSync(HEAD_REF, unreadableImgPath);
      fs.chmodSync(unreadableImgPath, 0o000);
      try {
        const permRes = runCmd([
          PYTHON_BIN,
          GEN_SCRIPT,
          '--provider',
          'tripo',
          '--image',
          unreadableImgPath,
          '--out',
          dummyOut,
          '--dry-run',
        ]);
        expect(permRes.exitCode).toBe(2);
        expect(permRes.stderr).toContain('ERROR:');
        expect(permRes.stderr).not.toContain('Traceback');
      } finally {
        fs.chmodSync(unreadableImgPath, 0o644);
      }

      // Non-positive --timeout (0 and -5) MUST exit cleanly with code 2 & ERROR:
      for (const badTimeout of ['0', '-5']) {
        const tRes = runCmd([
          PYTHON_BIN,
          GEN_SCRIPT,
          '--provider',
          'tripo',
          '--image',
          HEAD_REF,
          '--out',
          dummyOut,
          '--timeout',
          badTimeout,
          '--dry-run',
        ]);
        expect(tRes.exitCode).toBe(2);
        expect(tRes.stderr).toContain('ERROR:');
        expect(tRes.stderr).toContain('--timeout');
        expect(tRes.stderr).not.toContain('Traceback');
      }
    },
    30_000,
  );

  test(
    'A3: Multi-view (--front/--back/--left/--right) routing across tripo, fal, rodin, meshy, hunyuan3d2mv + hunyuan3d-part mesh guard',
    () => {
      const dummyOut = path.join(tmpDir, 'out_a3.glb');

      // Tripo 4-slot [front, left, back, right] ordering with mixed formats + partial omitted slot
      const tripoPartial = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'tripo',
        '--front',
        HEAD_REF,
        '--back',
        SHOULDER_REF,
        '--left',
        samplePngPath,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(tripoPartial.exitCode).toBe(0);
      const tp = JSON.parse(tripoPartial.stdout);
      expect(tp.mode).toBe('multi_view');
      expect(tp.payload.type).toBe('multiview_to_model');
      expect(tp.payload.files.length).toBe(4);
      expect(tp.payload.files[0].type).toBe('jpg'); // front
      expect(tp.payload.files[1].type).toBe('png'); // left (index 1!)
      expect(tp.payload.files[2].type).toBe('jpg'); // back (index 2!)
      expect(tp.payload.files[3]).toEqual({}); // right omitted -> {}

      // Rodin 4-view mixed MIME
      const rodinMv = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'rodin',
        '--front',
        HEAD_REF,
        '--back',
        SHOULDER_REF,
        '--left',
        samplePngPath,
        '--right',
        sampleWebpPath,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(rodinMv.exitCode).toBe(0);
      const rp = JSON.parse(rodinMv.stdout);
      expect(rp.mode).toBe('multi_view');
      expect(rp.payload.images.map((x) => x.content_type)).toEqual([
        'image/jpeg',
        'image/jpeg',
        'image/png',
        'image/webp',
      ]);

      // Meshy multi-image-to-3d (front first!)
      const meshyMv = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'meshy',
        '--front',
        HEAD_REF,
        '--back',
        SHOULDER_REF,
        '--left',
        samplePngPath,
        '--right',
        sampleWebpPath,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(meshyMv.exitCode).toBe(0);
      const mp = JSON.parse(meshyMv.stdout);
      expect(mp.endpoint).toBe('https://api.meshy.ai/openapi/v1/multi-image-to-3d');
      expect(mp.payload.ai_model).toBe('latest');
      expect(mp.payload.image_urls.length).toBe(4);
      expect(mp.payload.image_urls[0].startsWith('data:image/jpeg;base64,')).toBe(true);
      expect(mp.payload.image_urls[2].startsWith('data:image/png;base64,')).toBe(true);
      expect(mp.payload.image_urls[3].startsWith('data:image/webp;base64,')).toBe(true);

      // fal multi-view routing for Hunyuan3D-2, Tripo v2.5, Rodin v2.5
      const falHyMv = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'fal',
        '--fal-model',
        'fal-ai/hunyuan3d/v2',
        '--front',
        HEAD_REF,
        '--back',
        SHOULDER_REF,
        '--left',
        samplePngPath,
        '--right',
        sampleWebpPath,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(falHyMv.exitCode).toBe(0);
      const fhp = JSON.parse(falHyMv.stdout);
      expect(fhp.endpoint).toBe('https://queue.fal.run/fal-ai/hunyuan3d/v2/multi-view');
      expect(fhp.payload.front_image_url.startsWith('data:image/jpeg;base64,')).toBe(true);
      expect(fhp.payload.left_image_url.startsWith('data:image/png;base64,')).toBe(true);
      expect(fhp.ignored_views).toEqual(['right']);

      const falTripoMv = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'fal',
        '--fal-model',
        'tripo3d/tripo/v2.5/image-to-3d',
        '--front',
        HEAD_REF,
        '--back',
        SHOULDER_REF,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(falTripoMv.exitCode).toBe(0);
      const ftp = JSON.parse(falTripoMv.stdout);
      expect(ftp.endpoint).toBe('https://queue.fal.run/tripo3d/tripo/v2.5/multiview-to-3d');
      expect(ftp.payload.front_image_url.startsWith('data:image/jpeg;base64,')).toBe(true);
      expect(ftp.payload.back_image_url.startsWith('data:image/jpeg;base64,')).toBe(true);

      // hunyuan3d2mv: single-view MUST ALWAYS populate mv_image_front, multi-view populates all 4!
      const hy1 = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'hunyuan3d2mv',
        '--image',
        HEAD_REF,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(hy1.exitCode).toBe(0);
      const hy1Plan = JSON.parse(hy1.stdout);
      expect(hy1Plan.payload.mv_image_front).toBe(HEAD_REF);
      expect(hy1Plan.payload.mv_image_back).toBeNull();

      const hy4 = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'hunyuan3d2mv',
        '--front',
        HEAD_REF,
        '--back',
        SHOULDER_REF,
        '--left',
        samplePngPath,
        '--right',
        sampleWebpPath,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(hy4.exitCode).toBe(0);
      const hy4Plan = JSON.parse(hy4.stdout);
      expect(hy4Plan.payload.mv_image_front).toBe(HEAD_REF);
      expect(hy4Plan.payload.mv_image_back).toBe(SHOULDER_REF);
      expect(hy4Plan.payload.mv_image_left).toBe(samplePngPath);
      expect(hy4Plan.payload.mv_image_right).toBe(sampleWebpPath);

      // hunyuan3d-part: accepts 3D .glb via --mesh, rejects 2D .jpg cleanly with exit 2
      const partOk = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'hunyuan3d-part',
        '--mesh',
        syntheticGlbMeshPath,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(partOk.exitCode).toBe(0);
      const partPlan = JSON.parse(partOk.stdout);
      expect(partPlan.provider).toBe('hunyuan3d-part');
      expect(partPlan.mode).toBe('mesh_to_parts');
      expect(partPlan.payload.mesh_path).toBe(syntheticGlbMeshPath);

      const partReject2d = runCmd([
        PYTHON_BIN,
        GEN_SCRIPT,
        '--provider',
        'hunyuan3d-part',
        '--image',
        HEAD_REF,
        '--out',
        dummyOut,
        '--dry-run',
      ]);
      expect(partReject2d.exitCode).toBe(2);
      expect(partReject2d.stderr).toContain('3D mesh');
    },
    30_000,
  );

  test(
    'A4: Strict auto provider priority matrix & HF_TOKEN-only negative guard',
    () => {
      const dummyOut = path.join(tmpDir, 'out_a4.glb');

      const permutations = [
        {
          env: {
            TRIPO_API_KEY: 'dummy_tripo_key',
            FAL_KEY: 'dummy_fal_key',
            RODIN_API_KEY: 'dummy_rodin_key',
            MESHY_API_KEY: 'dummy_meshy_key',
            HF_SPACES_TOKEN: 'dummy_hfsp_key',
          },
          expected: 'tripo',
        },
        {
          env: {
            FAL_KEY: 'dummy_fal_key',
            RODIN_API_KEY: 'dummy_rodin_key',
            MESHY_API_KEY: 'dummy_meshy_key',
            HF_SPACES_TOKEN: 'dummy_hfsp_key',
          },
          expected: 'fal',
        },
        {
          env: {
            RODIN_API_KEY: 'dummy_rodin_key',
            MESHY_API_KEY: 'dummy_meshy_key',
            HF_SPACES_TOKEN: 'dummy_hfsp_key',
          },
          expected: 'rodin',
        },
        {
          env: {
            HYPER3D_API_KEY: 'dummy_hyper3d_alias_key',
            MESHY_API_KEY: 'dummy_meshy_key',
          },
          expected: 'rodin',
        },
        {
          env: {
            MESHY_API_KEY: 'dummy_meshy_key',
            HF_SPACES_TOKEN: 'dummy_hfsp_key',
          },
          expected: 'meshy',
        },
        {
          env: {
            HF_SPACES_TOKEN: 'dummy_hfsp_key',
          },
          expected: 'trellis2',
        },
      ];

      for (const perm of permutations) {
        const res = runCmd(
          [PYTHON_BIN, GEN_SCRIPT, '--provider', 'auto', '--image', HEAD_REF, '--out', dummyOut, '--dry-run'],
          { env: cleanSecretEnv(perm.env) },
        );
        expect(res.exitCode).toBe(0);
        const plan = JSON.parse(res.stdout);
        expect(plan.provider).toBe(perm.expected);
        expect(plan.credential_present).toBe(true);
      }

      // CRITICAL NEGATIVE GUARD: ONLY HF_TOKEN set -> MUST fail exit 2, NEVER pick trellis2!
      const hfOnlyRes = runCmd(
        [PYTHON_BIN, GEN_SCRIPT, '--provider', 'auto', '--image', HEAD_REF, '--out', dummyOut, '--dry-run'],
        { env: cleanSecretEnv({ HF_TOKEN: 'hf_only_scoped_token_99999' }) },
      );
      expect(hfOnlyRes.exitCode).toBe(2);
      expect(hfOnlyRes.stdout.trim()).toBe('');
      expect(hfOnlyRes.stderr).toContain('HF_TOKEN');
      expect(hfOnlyRes.stderr).toContain('hf.space');
      expect(hfOnlyRes.stderr).not.toContain('hf_only_scoped_token_99999');

      // None set -> exit 2 cleanly
      const noneRes = runCmd(
        [PYTHON_BIN, GEN_SCRIPT, '--provider', 'auto', '--image', HEAD_REF, '--out', dummyOut, '--dry-run'],
        { env: cleanSecretEnv({}) },
      );
      expect(noneRes.exitCode).toBe(2);
      expect(noneRes.stderr).toContain('ERROR:');

      // Whitespace-only env vars (>= 4 spaces) MUST be treated as unset AND MUST NOT corrupt JSON indentation!
      const wsRes = runCmd(
        [PYTHON_BIN, GEN_SCRIPT, '--provider', 'auto', '--image', HEAD_REF, '--out', dummyOut, '--dry-run'],
        {
          env: cleanSecretEnv({
            TRIPO_API_KEY: '    ',
            FAL_KEY: '      ',
            MESHY_API_KEY: 'DUMMY_MESHY_KEY_123456',
          }),
        },
      );
      expect(wsRes.exitCode).toBe(0);
      expect(wsRes.stdout).not.toContain('<REDACTED>"Authorization"');
      const wsPlan = JSON.parse(wsRes.stdout);
      expect(wsPlan.provider).toBe('meshy');
      expect(wsPlan.credential_present).toBe(true);
      expect(wsRes.stdout).not.toContain('DUMMY_MESHY_KEY_123456');
    },
    30_000,
  );

  test(
    'A5: Zero secret leakage across all 8 provider flags and error paths',
    () => {
      const dummyOut = path.join(tmpDir, 'out_a5.glb');
      const secretEnv = cleanSecretEnv({
        TRIPO_API_KEY: 'SECRET_TEST_DO_NOT_LEAK_TRIPO_XYZ',
        FAL_KEY: 'SECRET_TEST_DO_NOT_LEAK_FAL_XYZ',
        RODIN_API_KEY: 'SECRET_TEST_DO_NOT_LEAK_RODIN_XYZ',
        HYPER3D_API_KEY: 'SECRET_TEST_DO_NOT_LEAK_HYPER3D_XYZ',
        MESHY_API_KEY: 'SECRET_TEST_DO_NOT_LEAK_MESHY_XYZ',
        HF_SPACES_TOKEN: 'SECRET_TEST_DO_NOT_LEAK_HFSPACES_XYZ',
        HF_TOKEN: 'SECRET_TEST_DO_NOT_LEAK_HFTOKEN_XYZ',
      });

      const cases = [
        ['--provider', 'auto', '--image', HEAD_REF],
        ['--provider', 'tripo', '--image', HEAD_REF],
        ['--provider', 'fal', '--image', HEAD_REF],
        ['--provider', 'rodin', '--image', HEAD_REF],
        ['--provider', 'meshy', '--image', HEAD_REF],
        ['--provider', 'trellis2', '--image', HEAD_REF],
        ['--provider', 'hunyuan3d2mv', '--image', HEAD_REF],
        ['--provider', 'hunyuan3d-part', '--mesh', syntheticGlbMeshPath],
        // Error paths
        ['--provider', 'tripo', '--image', path.join(tmpDir, 'missing_file.jpg')],
        ['--provider', 'tripo', '--image', corruptHtmlAsJpgPath],
      ];

      for (const extraArgs of cases) {
        const res = runCmd(
          [PYTHON_BIN, GEN_SCRIPT, ...extraArgs, '--out', dummyOut, '--dry-run'],
          { env: secretEnv },
        );
        const combined = `${res.stdout}\n${res.stderr}`;
        expect(combined).not.toContain('SECRET_TEST_DO_NOT_LEAK');
      }

      // Also verify HF_TOKEN-only error path leaks zero secret
      const hfErr = runCmd(
        [PYTHON_BIN, GEN_SCRIPT, '--provider', 'auto', '--image', HEAD_REF, '--out', dummyOut, '--dry-run'],
        { env: cleanSecretEnv({ HF_TOKEN: 'SECRET_TEST_DO_NOT_LEAK_HFTOKEN_XYZ' }) },
      );
      expect(hfErr.exitCode).toBe(2);
      expect(`${hfErr.stdout}\n${hfErr.stderr}`).not.toContain('SECRET_TEST_DO_NOT_LEAK');

      // Whitespace-only keys alongside real key MUST NOT corrupt JSON indentation or leak secret
      const wsSecretRes = runCmd(
        [PYTHON_BIN, GEN_SCRIPT, '--provider', 'auto', '--image', HEAD_REF, '--out', dummyOut, '--dry-run'],
        {
          env: cleanSecretEnv({
            TRIPO_API_KEY: '    ',
            FAL_KEY: '      ',
            RODIN_API_KEY: '\t    \n',
            MESHY_API_KEY: 'SECRET_TEST_DO_NOT_LEAK_MESHY_WS',
          }),
        },
      );
      expect(wsSecretRes.exitCode).toBe(0);
      expect(`${wsSecretRes.stdout}\n${wsSecretRes.stderr}`).not.toContain('SECRET_TEST_DO_NOT_LEAK');
      expect(JSON.parse(wsSecretRes.stdout).provider).toBe('meshy');
    },
    30_000,
  );

  test(
    'A6: Safe GLB download validator (local 127.0.0.1 server: valid GLB, HTTPS & redirect guards, HTML, truncated, v1, HTTP 500 RuntimeError, timeout, zero .part leaks)',
    async () => {
      const observedHeaders = [];
      let forbiddenServerHits = 0;
      const validGlbBytes = createMinimalValidGlb(2048, 2);
      const badVerGlbBytes = createMinimalValidGlb(2048, 1);
      const truncatedGlbBytes = createMinimalValidGlb(512, 2);
      const htmlBytes = Buffer.from('<!DOCTYPE html><html><body>'.padEnd(2048, 'X'), 'utf8');

      // Secondary forbidden host (127.0.0.2) to prove redirect guard blocks BEFORE contacting it
      const forbiddenServer = http.createServer((req, res) => {
        forbiddenServerHits += 1;
        res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
        res.end(validGlbBytes);
      });
      await new Promise((resolve) => forbiddenServer.listen(0, '127.0.0.2', resolve));
      const { port: forbiddenPort } = forbiddenServer.address();

      const server = http.createServer((req, res) => {
        observedHeaders.push({
          url: req.url,
          ua: req.headers['user-agent'] || '',
          auth: req.headers['authorization'] || '',
        });
        if (req.url === '/valid.glb') {
          res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
          res.end(validGlbBytes);
        } else if (req.url === '/redirect_forbidden_host.glb') {
          res.writeHead(302, { Location: `http://127.0.0.2:${forbiddenPort}/valid.glb` });
          res.end('Redirecting to forbidden host');
        } else if (req.url === '/redirect_307_forbidden.glb') {
          res.writeHead(307, { Location: `http://127.0.0.2:${forbiddenPort}/valid.glb` });
          res.end('Redirecting 307 to forbidden host');
        } else if (req.url === '/redirect_file.glb') {
          res.writeHead(302, { Location: 'file:///etc/passwd' });
          res.end('Redirecting to file://');
        } else if (req.url === '/redirect_relative_ok.glb') {
          res.writeHead(302, { Location: '/valid.glb' });
          res.end('Redirecting to /valid.glb');
        } else if (req.url === '/redirect_loop.glb') {
          res.writeHead(302, { Location: '/redirect_loop.glb' });
          res.end('Loop');
        } else if (req.url === '/html_error.glb') {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(htmlBytes);
        } else if (req.url === '/truncated.glb') {
          res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
          res.end(truncatedGlbBytes);
        } else if (req.url === '/bad_version.glb') {
          res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
          res.end(badVerGlbBytes);
        } else if (req.url === '/http_500.glb') {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('Internal Server Error');
        } else if (req.url === '/slow.glb') {
          setTimeout(() => {
            if (!res.writableEnded) {
              res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
              res.end(validGlbBytes);
            }
          }, 2500);
        } else {
          res.writeHead(404);
          res.end('Not Found');
        }
      });

      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}`;
      const dlDir = path.join(tmpDir, 'dl_tests');
      fs.mkdirSync(dlDir, { recursive: true });

      try {
        const pyTest = `
import json, sys, time, urllib.error
from pathlib import Path
sys.path.insert(0, ${JSON.stringify(path.dirname(GEN_SCRIPT))})
import generate_3d_ai as g

base = ${JSON.stringify(baseUrl)}
dl_dir = Path(${JSON.stringify(dlDir)})
results = {}

# 1. Valid GLB with allow_http_localhost=True
out_valid = dl_dir / "valid.glb"
meta = g.download_glb(f"{base}/valid.glb", out_valid, timeout=5.0, allow_http_localhost=True)
results["valid"] = {"ok": True, "bytes": meta["bytes"], "exists": out_valid.is_file()}

# 2. Default allow_http_localhost=False MUST reject http://127.0.0.1
try:
    g.download_glb(f"{base}/valid.glb", dl_dir / "reject_default_http.glb", timeout=5.0)
    results["reject_default_http"] = "UNEXPECTED_OK"
except ValueError as e:
    results["reject_default_http"] = "REJECTED"

# 3. Non-localhost http://example.com MUST ALWAYS be rejected even with allow_http_localhost=True
try:
    g.download_glb("http://example.com/model.glb", dl_dir / "reject_remote_http.glb", timeout=5.0, allow_http_localhost=True)
    results["reject_remote_http"] = "UNEXPECTED_OK"
except ValueError as e:
    results["reject_remote_http"] = "REJECTED"

# 4. file:// scheme MUST be rejected
try:
    g.download_glb("file:///etc/hosts", dl_dir / "reject_file.glb", timeout=5.0, allow_http_localhost=True)
    results["reject_file"] = "UNEXPECTED_OK"
except ValueError as e:
    results["reject_file"] = "REJECTED"

# 5. HTTP 302/307 redirects to forbidden host (127.0.0.2) or file:// MUST be rejected with ValueError
for rname in ("redirect_forbidden_host", "redirect_307_forbidden", "redirect_file"):
    target = dl_dir / f"{rname}.glb"
    try:
        g.download_glb(f"{base}/{rname}.glb", target, timeout=5.0, allow_http_localhost=True)
        results[rname] = "UNEXPECTED_OK"
    except (ValueError, RuntimeError) as e:
        results[rname] = {"exc": type(e).__name__, "exists": target.exists()}

# 6. Safe same-origin localhost relative redirect MUST succeed
rel_target = dl_dir / "redirect_relative_ok.glb"
rel_meta = g.download_glb(f"{base}/redirect_relative_ok.glb", rel_target, timeout=5.0, allow_http_localhost=True)
results["redirect_relative_ok"] = {"ok": True, "bytes": rel_meta["bytes"], "exists": rel_target.is_file()}

# 7. Redirect loop MUST fail cleanly with RuntimeError
loop_target = dl_dir / "redirect_loop.glb"
try:
    g.download_glb(f"{base}/redirect_loop.glb", loop_target, timeout=5.0, allow_http_localhost=True)
    results["redirect_loop"] = "UNEXPECTED_OK"
except RuntimeError as e:
    results["redirect_loop"] = {"exc": type(e).__name__, "exists": loop_target.exists()}

# 8. HTML error, truncated <= 1024 B, glTF v1, HTTP 500 (MUST raise RuntimeError, NOT raw HTTPError!)
for name in ("html_error", "truncated", "bad_version", "http_500"):
    target = dl_dir / f"{name}.glb"
    try:
        g.download_and_validate_glb(f"{base}/{name}.glb", target, timeout=5.0, allow_http_localhost=True)
        results[name] = "UNEXPECTED_OK"
    except RuntimeError as e:
        results[name] = {
            "status": "REJECTED" if not target.exists() else "LEAKED_TARGET",
            "exc": type(e).__name__,
            "is_http_error": isinstance(e, urllib.error.HTTPError),
        }

# 9. Slow server timeout check
slow_target = dl_dir / "slow.glb"
t0 = time.monotonic()
try:
    g.download_and_validate_glb(f"{base}/slow.glb", slow_target, timeout=0.8, allow_http_localhost=True)
    results["slow"] = "UNEXPECTED_OK"
except Exception:
    elapsed = time.monotonic() - t0
    results["slow"] = {"status": "TIMEOUT_REJECTED", "elapsed": round(elapsed, 3), "exists": slow_target.exists()}

results["leftover_parts"] = [p.name for p in dl_dir.iterdir() if ".part." in p.name]
print(json.dumps(results))
`;
        const proc = Bun.spawn([PYTHON_BIN, '-c', pyTest], {
          cwd: ROOT,
          stdout: 'pipe',
          stderr: 'pipe',
        });
        const [stdoutBuf, stderrBuf, exitCode] = await Promise.all([
          new Response(proc.stdout).text(),
          new Response(proc.stderr).text(),
          proc.exited,
        ]);
        if (exitCode !== 0) {
          throw new Error(stderrBuf);
        }
        expect(exitCode).toBe(0);
        const results = JSON.parse(stdoutBuf);
        expect(results.valid).toEqual({ ok: true, bytes: 2048, exists: true });
        expect(results.reject_default_http).toBe('REJECTED');
        expect(results.reject_remote_http).toBe('REJECTED');
        expect(results.reject_file).toBe('REJECTED');
        expect(results.redirect_forbidden_host).toEqual({ exc: 'ValueError', exists: false });
        expect(results.redirect_307_forbidden).toEqual({ exc: 'ValueError', exists: false });
        expect(results.redirect_file).toEqual({ exc: 'ValueError', exists: false });
        expect(forbiddenServerHits).toBe(0);
        expect(results.redirect_relative_ok).toEqual({ ok: true, bytes: 2048, exists: true });
        expect(results.redirect_loop).toEqual({ exc: 'RuntimeError', exists: false });
        expect(results.html_error).toEqual({ status: 'REJECTED', exc: 'RuntimeError', is_http_error: false });
        expect(results.truncated).toEqual({ status: 'REJECTED', exc: 'RuntimeError', is_http_error: false });
        expect(results.bad_version).toEqual({ status: 'REJECTED', exc: 'RuntimeError', is_http_error: false });
        expect(results.http_500).toEqual({ status: 'REJECTED', exc: 'RuntimeError', is_http_error: false });
        expect(results.slow.status).toBe('TIMEOUT_REJECTED');
        expect(results.slow.elapsed).toBeLessThan(2.2);
        expect(results.slow.exists).toBe(false);
        expect(results.leftover_parts).toEqual([]);

        // Verify User-Agent sent and ZERO Authorization header ever sent to GLB host
        const validReq = observedHeaders.find((h) => h.url === '/valid.glb');
        expect(validReq).toBeDefined();
        expect(validReq.ua.length).toBeGreaterThan(5);
        expect(validReq.auth).toBe('');
      } finally {
        server.closeAllConnections?.();
        forbiddenServer.closeAllConnections?.();
        await Promise.all([
          new Promise((resolve) => server.close(resolve)),
          new Promise((resolve) => forbiddenServer.close(resolve)),
        ]);
      }
    },
    30_000,
  );
});

describe('R8-M1 Suite B — Global Persistent @gltf-transform/cli on PATH', () => {
  test(
    'B1: gltf-transform resolves globally outside workspace node_modules & npx cache, and package.json is untouched',
    () => {
      const whichRes = runCmd(['which', 'gltf-transform']);
      expect(whichRes.exitCode).toBe(0);
      const binPath = whichRes.stdout.trim();
      expect(binPath.length).toBeGreaterThan(0);
      const realBinPath = fs.realpathSync(binPath);

      expect(binPath.startsWith(path.join(ROOT, 'node_modules'))).toBe(false);
      expect(realBinPath.startsWith(path.join(ROOT, 'node_modules'))).toBe(false);
      expect(binPath).not.toContain('.npm/_npx');
      expect(realBinPath).not.toContain('.npm/_npx');

      const verRes = runCmd(['gltf-transform', '--version']);
      expect(verRes.exitCode).toBe(0);
      expect(verRes.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/m);

      const pkgRaw = fs.readFileSync(PACKAGE_JSON_PATH, 'utf8');
      expect(pkgRaw).not.toContain('@gltf-transform/cli');
      const pkgSha = crypto.createHash('sha256').update(pkgRaw).digest('hex');
      expect(pkgSha).toBe('888d233c15d70c65fa6d67aeb571ab0e6bc3ea8edb83ff38d518ef0af34b7c7a');
    },
    15_000,
  );
});

describe('R8-M1 Suite C — .gcloudignore Hygiene & Pre-Existing Rule Preservation', () => {
  test(
    'C1: .gcloudignore includes /pilot_ai3d/, /preview_audit/, /scripts/, preserves all pre-existing rules, avoids runtime excludes & duplicates',
    () => {
      const raw = fs.readFileSync(GCLOUDIGNORE_PATH, 'utf8');
      const lines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith('#'));
      const set = new Set(lines);

      // Zero duplicate entries
      expect(set.size).toBe(lines.length);

      // Required R8-F3 additions
      for (const req of ['/pilot_ai3d/', '/preview_audit/', '/scripts/']) {
        expect(set.has(req)).toBe(true);
      }

      // Required pre-existing rules preserved
      for (const existing of [
        '.git/',
        '/.gemini/',
        '/.agents/',
        '/tests/',
        '/upload/',
        '/PROJECT.md',
        '/TEST_INFRA.md',
        '/TEST_READY.md',
        '/DESIGN_SPEC.md',
        '/PLATFORM_ROADMAP.md',
        '*.blend',
        '*.blend1',
        '*.blend*',
        '/VID_20261226_211506.mp4',
        '/.config/',
        '/CoderNonTay/',
        '/manual_pages_screenshots/',
      ]) {
        expect(set.has(existing)).toBe(true);
      }

      // Runtime deploy paths MUST NEVER be ignored
      for (const forbidden of ['node_modules/', '/node_modules/', '/public/', 'public/', '/server.js', 'server.js', '/package.json', 'package.json']) {
        expect(set.has(forbidden)).toBe(false);
      }
    },
    5_000,
  );
});

describe('R8-M1 Suite D — End-to-End Blender Normalize, 3-Axis Level, Bake, Cycles Render & gltf-transform Optimize', () => {
  let syntheticTiltedGlb;

  beforeAll(() => {
    syntheticTiltedGlb = path.join(tmpDir, 'input_tilted_textured.glb');
    // Build a complex synthetic torture-test GLB inside headless Blender:
    // - 2 named materials: MAT_ARMOR_WHITE (packed PNG texture!) + MAT_CREST_NAVY (dark navy metallic)
    // - Nested scaled/rotated/translated parent empty
    // - Multi-user shared mesh data-block (2 objects sharing one mesh)
    // - Negative-determinant mirrored scale (-1, 1, 1) on one child
    // - Exported unbaked (export_apply=False) so transforms genuinely live in nodes
    const fixtureScript = `
import bpy, bmesh, math
from mathutils import Euler, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)

# Material 1: Matte White GK Armor with a real packed 64x64 PNG image texture (tests WebP compression!)
mat_white = bpy.data.materials.new("MAT_ARMOR_WHITE")
mat_white.use_nodes = True
nt = mat_white.node_tree
bsdf_w = nt.nodes.get("Principled BSDF")
img = bpy.data.images.new("ArmorWhiteTex", width=64, height=64, alpha=False)
pixels = []
for y in range(64):
    for x in range(64):
        # Subtle off-white GK armor panel variation (linear ~0.78-0.84)
        v = 0.82 if ((x // 16 + y // 16) % 2 == 0) else 0.76
        pixels.extend([v, v, v + 0.01, 1.0])
img.pixels = pixels
img.pack()
tex_node = nt.nodes.new("ShaderNodeTexImage")
tex_node.image = img
nt.links.new(tex_node.outputs["Color"], bsdf_w.inputs["Base Color"])
bsdf_w.inputs["Roughness"].default_value = 0.42

# Material 2: RX-93 Dark Navy Crest (#242C40 linear ~0.018, 0.025, 0.052)
mat_navy = bpy.data.materials.new("MAT_CREST_NAVY")
mat_navy.use_nodes = True
bsdf_n = mat_navy.node_tree.nodes.get("Principled BSDF")
bsdf_n.inputs["Base Color"].default_value = (0.018, 0.025, 0.052, 1.0)
bsdf_n.inputs["Roughness"].default_value = 0.35
bsdf_n.inputs["Metallic"].default_value = 0.25

# Nested tilted/scaled/offset root empty
root = bpy.data.objects.new("TiltedParentEmpty", None)
bpy.context.collection.objects.link(root)
root.location = (5.0, -3.0, 2.0)
root.rotation_euler = Euler((math.radians(25.0), math.radians(-15.0), math.radians(40.0)), "XYZ")
root.scale = (3.0, 2.0, 0.5)

# Subdivided quad mesh A (54 quads -> 108 tris), shared across 2 objects (multi-user + mirrored!)
bm_a = bmesh.new()
bmesh.ops.create_cube(bm_a, size=1.0)
bmesh.ops.subdivide_edges(bm_a, edges=list(bm_a.edges), cuts=2, use_grid_fill=True)
uv_layer = bm_a.loops.layers.uv.new("UVMap")
for face in bm_a.faces:
    for loop in face.loops:
        loop[uv_layer].uv = (0.5 + 0.4 * loop.vert.co.x, 0.5 + 0.4 * loop.vert.co.z)
mesh_a = bpy.data.meshes.new("ArmorBodyMesh")
bm_a.to_mesh(mesh_a)
bm_a.free()
mesh_a.materials.append(mat_white)

obj_a1 = bpy.data.objects.new("ArmorBody_L", mesh_a)
bpy.context.collection.objects.link(obj_a1)
obj_a1.parent = root
obj_a1.location = (-0.55, 0.0, 0.0)

# Second object shares mesh_a with negative X mirror scale!
obj_a2 = bpy.data.objects.new("ArmorBody_R", mesh_a)
bpy.context.collection.objects.link(obj_a2)
obj_a2.parent = root
obj_a2.location = (0.55, 0.0, 0.0)
obj_a2.scale = (-1.0, 1.0, 1.0)

# Subdivided quad mesh B (54 quads -> 108 tris) for Dark Navy Crest on top
bm_b = bmesh.new()
bmesh.ops.create_cube(bm_b, size=0.8)
bmesh.ops.subdivide_edges(bm_b, edges=list(bm_b.edges), cuts=2, use_grid_fill=True)
mesh_b = bpy.data.meshes.new("CrestNavyMesh")
bm_b.to_mesh(mesh_b)
bm_b.free()
mesh_b.materials.append(mat_navy)

obj_b = bpy.data.objects.new("CrestNavy", mesh_b)
bpy.context.collection.objects.link(obj_b)
obj_b.parent = root
obj_b.location = (0.0, -0.25, 0.85)

bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(
    filepath=${JSON.stringify(syntheticTiltedGlb)},
    export_format="GLB",
    export_apply=False,
    export_yup=True,
    export_image_format="AUTO",
)
`;
    const res = runCmd([
      BLENDER_BIN,
      '--background',
      '--factory-startup',
      '--python-exit-code',
      '1',
      '--python-expr',
      fixtureScript,
    ]);
    if (res.exitCode !== 0) {
      throw new Error(`Fixture generation failed:\n${res.stdout}\n${res.stderr}`);
    }
    expect(fs.existsSync(syntheticTiltedGlb)).toBe(true);
  }, 30_000);

  test(
    'D0: CLI defaults (--samples == 48, --res == 600) and white-box quad-mesh compute_mesh_stats() proves triangles > polygons',
    () => {
      const pyExpr = `
import json, sys, bpy, bmesh
sys.path.insert(0, ${JSON.stringify(path.dirname(BLENDER_SCRIPT))})
import blender_normalize_and_render as bnr

defaults = bnr.parse_args(["--in-glb", "in.glb", "--out-glb", "out.glb", "--out-png", "out.png"])

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=True)
mesh = bpy.data.meshes.new("QuadSubdiv54")
bm.to_mesh(mesh)
bm.free()
obj = bpy.data.objects.new("QuadSubdiv54Obj", mesh)
bpy.context.collection.objects.link(obj)
stats = bnr.compute_mesh_stats([obj])
print("D0_RESULT:", json.dumps({
    "default_samples": defaults.samples,
    "default_res": defaults.res,
    "stats": stats,
}))
`;
      const res = runCmd([
        BLENDER_BIN,
        '--background',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '--python-expr',
        pyExpr,
      ]);
      expect(res.exitCode).toBe(0);
      const line = res.stdout.split(/\r?\n/).find((l) => l.startsWith('D0_RESULT:'));
      expect(line).toBeDefined();
      const parsed = JSON.parse(line.replace('D0_RESULT:', '').trim());
      expect(parsed.default_samples).toBe(48);
      expect(parsed.default_res).toBe(600);
      expect(parsed.stats.meshes).toBe(1);
      expect(parsed.stats.polygons).toBe(54);
      expect(parsed.stats.triangles).toBe(108);
      expect(parsed.stats.triangles).toBeGreaterThan(parsed.stats.polygons);
    },
    30_000,
  );

  test(
    'D1: End-to-end 3-axis leveling, transform baking, gltf-transform optimize, binary GLB verification & 4-angle studio PNG separation check',
    () => {
      const outGlb = path.join(tmpDir, 'norm_d1.glb');
      const optGlb = path.join(tmpDir, 'opt_d1.glb');
      const outPng = path.join(tmpDir, 'sheet_d1.png');
      const statsJsonPath = path.join(tmpDir, 'stats_d1.json');

      const res = runCmd([
        BLENDER_BIN,
        '--background',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '--python',
        BLENDER_SCRIPT,
        '--',
        '--in-glb',
        syntheticTiltedGlb,
        '--out-glb',
        outGlb,
        '--opt-glb',
        optGlb,
        '--out-png',
        outPng,
        '--title',
        'R8-M1 Synthetic Torture Test',
        '--target-width',
        '0.72',
        '--yaw-deg',
        '-40',
        '--pitch-deg',
        '-25',
        '--roll-deg',
        '15',
        '--samples',
        '16',
        '--res',
        '600',
        '--stats-json',
        statsJsonPath,
      ]);
      if (res.exitCode !== 0) {
        throw new Error(`D1 blender run failed:\n${res.stdout}\n${res.stderr}`);
      }

      // Verify BOTH PILOT_STATS: line AND standalone Contract §2 {...} JSON line match --stats-json identically
      const stdoutLines = res.stdout.split(/\r?\n/).map((l) => l.trim());
      const statsLine = stdoutLines.find((l) => l.startsWith('PILOT_STATS:'));
      expect(statsLine).toBeDefined();
      const standaloneJsonLines = stdoutLines.filter((l) => l.startsWith('{') && l.endsWith('}'));
      expect(standaloneJsonLines.length).toBeGreaterThanOrEqual(1);
      const stats = JSON.parse(statsLine.replace('PILOT_STATS:', '').trim());
      const standaloneStats = JSON.parse(standaloneJsonLines[standaloneJsonLines.length - 1]);
      const fileStats = JSON.parse(fs.readFileSync(statsJsonPath, 'utf8'));
      expect(stats).toEqual(fileStats);
      expect(standaloneStats).toEqual(fileStats);
      expect(standaloneStats.triangles).toBe(324);
      expect(standaloneStats.polygons).toBe(324);
      expect(standaloneStats.dims_m).toBeDefined();
      expect(standaloneStats.baked_scale).toEqual([1.0, 1.0, 1.0]);
      expect(standaloneStats.opt_bytes).toBeGreaterThan(1024);

      // 3 meshes * 108 tris = 324 tris
      expect(stats.meshes).toBe(3);
      expect(stats.triangles).toBe(324);
      expect(stats.polygons).toBe(324);
      expect(stats.baked_scale).toEqual([1.0, 1.0, 1.0]);
      expect(stats.scale_factor_applied).toBeGreaterThan(0);
      expect(stats.gltf_unit_scale_verified).toBe(true);
      expect(Math.abs(stats.dims_m.width - 0.72)).toBeLessThan(2e-3);
      expect(stats.glb_bytes).toBeGreaterThan(1024);
      expect(stats.norm_bytes).toBe(stats.glb_bytes);
      expect(stats.opt_bytes).toBeGreaterThan(1024);
      expect(stats.opt_status).toBe('optimized');
      expect(typeof stats.oidn_available).toBe('boolean');
      expect(typeof stats.oidn_enabled).toBe('boolean');
      expect(stats.oidn_enabled).toBe(stats.oidn_available);
      expect(typeof stats.denoiser).toBe('string');
      expect(stats.samples).toBe(16);
      expect(stats.view_transform).toBe('AgX');
      expect(stats.euler_deg).toEqual({ yaw: -40, pitch: -25, roll: 15 });

      // Pure-JS binary GLB inspection on BOTH outGlb and optGlb
      const parsedNorm = parseGlbFull(outGlb);
      const parsedOpt = parseGlbFull(optGlb);

      for (const parsed of [parsedNorm, parsedOpt]) {
        expect(parsed.totalTris).toBe(324);
        expect(parsed.materials).toContain('MAT_ARMOR_WHITE');
        expect(parsed.materials).toContain('MAT_CREST_NAVY');
        expect(Math.abs(parsed.bounds.centerX)).toBeLessThan(1e-3);
        expect(Math.abs(parsed.bounds.centerZ)).toBeLessThan(1e-3);
        expect(Math.abs(parsed.bounds.minY)).toBeLessThan(1e-3);
        expect(Math.abs(parsed.bounds.width - 0.72)).toBeLessThan(2e-3);
      }

      // Confirm WebP texture compression actually ran on packed PNG texture in optGlb
      expect(parsedOpt.extensionsUsed).toContain('EXT_texture_webp');

      // Direct PNG signature + stitched 2x2 dimensions (2*600 + 3*12 = 1236, 70 + 2*600 + 3*12 = 1306)
      const pngInfo = parsePngHeader(outPng);
      expect(pngInfo.width).toBe(2 * 600 + 3 * 12);
      expect(pngInfo.height).toBe(70 + 2 * 600 + 3 * 12);
      expect(pngInfo.bytes).toBeGreaterThan(20_000);

      // Zero leaked _panels_* directories beside outPng
      const leakedPanels = fs
        .readdirSync(tmpDir)
        .filter((name) => name.startsWith('_panels_') || name.startsWith('pilot_panels_'));
      expect(leakedPanels).toEqual([]);

      // PIL 4-quadrant variance + calibrated studio backdrop separation check
      const pilCheck = runCmd([
        PYTHON_BIN,
        '-c',
        `
import json
from PIL import Image, ImageStat

im = Image.open(${JSON.stringify(outPng)}).convert("RGB")
pad, header_h, pw, ph = 12, 70, 600, 600
boxes = [
    (pad, header_h + pad, pad + pw, header_h + pad + ph),
    (2*pad + pw, header_h + pad, 2*pad + 2*pw, header_h + pad + ph),
    (pad, header_h + 2*pad + ph, pad + pw, header_h + 2*pad + 2*ph),
    (2*pad + pw, header_h + 2*pad + ph, 2*pad + 2*pw, header_h + 2*pad + 2*ph),
]
stddevs = []
for b in boxes:
    q = im.crop(b)
    st = ImageStat.Stat(q)
    stddevs.append(round(sum(st.stddev) / 3.0, 2))

# Inspect FRONT panel: backdrop corner vs dark navy vs matte white armor luminance
front = im.crop(boxes[0])
bg_px = front.getpixel((pw - 24, 24))
bg_lum = 0.2126 * bg_px[0] + 0.7152 * bg_px[1] + 0.0722 * bg_px[2]
# Scan central region excluding badge/border for min (dark navy) & max (white armor) luminance
lums = []
for y in range(60, ph - 20, 4):
    for x in range(40, pw - 40, 4):
        r, g, b = front.getpixel((x, y))
        lums.append(0.2126 * r + 0.7152 * g + 0.0722 * b)
lums.sort()
dark_p2 = lums[max(0, int(0.01 * len(lums)))]
light_p98 = lums[min(len(lums) - 1, int(0.99 * len(lums)))]
print(json.dumps({
    "stddevs": stddevs,
    "bg_rgb": list(bg_px),
    "bg_lum": round(bg_lum, 2),
    "dark_p1": round(dark_p2, 2),
    "light_p99": round(light_p98, 2),
    "dark_sep": round(bg_lum - dark_p2, 2),
    "light_sep": round(light_p98 - bg_lum, 2),
}))
`,
      ]);
      expect(pilCheck.exitCode).toBe(0);
      const qa = JSON.parse(pilCheck.stdout);
      expect(qa.stddevs.length).toBe(4);
      for (const sd of qa.stddevs) {
        expect(sd).toBeGreaterThan(8.0);
      }
      // Studio backdrop is calibrated neutral mid-gray separating BOTH dark navy and white armor
      expect(qa.bg_lum).toBeGreaterThan(100);
      expect(qa.bg_lum).toBeLessThan(165);
      expect(qa.dark_sep).toBeGreaterThan(45);
      expect(qa.light_sep).toBeGreaterThan(45);
    },
    120_000,
  );

  test(
    'D2: --target-height 1.20 + --skip-optimize skips opt_glb cleanly and grounds min_y = 0',
    () => {
      const outGlb = path.join(tmpDir, 'norm_d2.glb');
      const skippedOptGlb = path.join(tmpDir, 'skipped_opt_d2.glb');
      const outPng = path.join(tmpDir, 'sheet_d2.png');

      const res = runCmd([
        BLENDER_BIN,
        '--background',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '--python',
        BLENDER_SCRIPT,
        '--',
        '--in-glb',
        syntheticTiltedGlb,
        '--out-glb',
        outGlb,
        '--opt-glb',
        skippedOptGlb,
        '--skip-optimize',
        '--out-png',
        outPng,
        '--target-height',
        '1.20',
        '--samples',
        '8',
        '--res',
        '256',
      ]);
      if (res.exitCode !== 0) {
        throw new Error(`D2 blender run failed:\n${res.stdout}\n${res.stderr}`);
      }

      const stdoutLinesD2 = res.stdout.split(/\r?\n/).map((l) => l.trim());
      const statsLine = stdoutLinesD2.find((l) => l.startsWith('PILOT_STATS:'));
      expect(statsLine).toBeDefined();
      const standaloneD2Lines = stdoutLinesD2.filter((l) => l.startsWith('{') && l.endsWith('}'));
      expect(standaloneD2Lines.length).toBeGreaterThanOrEqual(1);
      const stats = JSON.parse(statsLine.replace('PILOT_STATS:', '').trim());
      const standaloneD2 = JSON.parse(standaloneD2Lines[standaloneD2Lines.length - 1]);
      expect(standaloneD2).toEqual(stats);
      expect(fs.existsSync(skippedOptGlb)).toBe(false);
      expect(stats.opt_bytes).toBe(0);
      expect(stats.opt_status).toBe('skipped');
      expect(Math.abs(stats.dims_m.height - 1.2)).toBeLessThan(2e-3);

      const parsed = parseGlbFull(outGlb);
      expect(Math.abs(parsed.bounds.height - 1.2)).toBeLessThan(2e-3);
      expect(Math.abs(parsed.bounds.minY)).toBeLessThan(1e-3);
      expect(Math.abs(parsed.bounds.centerX)).toBeLessThan(1e-3);
      expect(Math.abs(parsed.bounds.centerZ)).toBeLessThan(1e-3);

      const pngInfo = parsePngHeader(outPng);
      expect(pngInfo.width).toBe(2 * 256 + 3 * 12);
      expect(pngInfo.height).toBe(70 + 2 * 256 + 3 * 12);
    },
    90_000,
  );

  test(
    'D3: Frozen boundary check (pilot_ai3d/{raw,norm,opt} empty; pilot_ref_*.jpg & model.glb intact)',
    () => {
      for (const sub of ['raw', 'norm', 'opt']) {
        const dirPath = path.join(ROOT, 'pilot_ai3d', sub);
        expect(fs.existsSync(dirPath)).toBe(true);
        expect(fs.readdirSync(dirPath)).toEqual([]);
      }
      expect(fs.statSync(HEAD_REF).size).toBe(318699);
      expect(fs.statSync(SHOULDER_REF).size).toBe(332686);
      expect(fs.statSync(MODEL_GLB_PATH).size).toBe(2744540);
    },
    5_000,
  );

  test(
    'D4: Non-zero exit without --python-exit-code 1 on corrupt/empty/missing GLBs + zero border clipping on extreme 10:0.1:0.1 bar across all 4 panels & unclipped --res 400 subtitle',
    () => {
      // Part 1: Error exit codes WITHOUT --python-exit-code 1 (corrupt, empty-mesh, missing)
      const corruptGlb = path.join(tmpDir, 'corrupt_d4.glb');
      fs.writeFileSync(corruptGlb, 'THIS_IS_NOT_A_VALID_GLB_FILE_AT_ALL_000000');

      const emptyMeshGlb = path.join(tmpDir, 'empty_mesh_d4.glb');
      const makeEmptyScript = `
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
empty = bpy.data.objects.new("OnlyEmptyNode", None)
bpy.context.collection.objects.link(empty)
bpy.ops.export_scene.gltf(filepath=${JSON.stringify(emptyMeshGlb)}, export_format="GLB")
`;
      const mkEmpty = runCmd([
        BLENDER_BIN,
        '--background',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '--python-expr',
        makeEmptyScript,
      ]);
      expect(mkEmpty.exitCode).toBe(0);
      expect(fs.existsSync(emptyMeshGlb)).toBe(true);

      const missingGlb = path.join(tmpDir, 'does_not_exist_d4.glb');

      for (const [label, badIn] of [
        ['corrupt', corruptGlb],
        ['empty', emptyMeshGlb],
        ['missing', missingGlb],
      ]) {
        const failOutGlb = path.join(tmpDir, `fail_${label}_norm.glb`);
        const failOptGlb = path.join(tmpDir, `fail_${label}_opt.glb`);
        const failOutPng = path.join(tmpDir, `fail_${label}.png`);
        const failStats = path.join(tmpDir, `fail_${label}.json`);

        // Deliberately OMIT --python-exit-code 1!
        const res = runCmd([
          BLENDER_BIN,
          '--background',
          '--factory-startup',
          '--python',
          BLENDER_SCRIPT,
          '--',
          '--in-glb',
          badIn,
          '--out-glb',
          failOutGlb,
          '--opt-glb',
          failOptGlb,
          '--out-png',
          failOutPng,
          '--stats-json',
          failStats,
        ]);
        expect(res.exitCode).not.toBe(0);
        expect(res.stderr).toContain('ERROR:');
        expect(fs.existsSync(failOutGlb)).toBe(false);
        expect(fs.existsSync(failOptGlb)).toBe(false);
        expect(fs.existsSync(failOutPng)).toBe(false);
        expect(fs.existsSync(failStats)).toBe(false);
      }

      // Part 2: Extreme 10.0 x 0.1 x 0.1 horizontal bar -> --target-max-dim 0.5, --res 400 --samples 8
      // Proves analytical per-view camera framing has ZERO border clipping across ALL 4 panels
      // AND header subtitle stays unclipped at --res 400 (W = 836 px)!
      const barRawGlb = path.join(tmpDir, 'extreme_bar_raw.glb');
      const makeBarScript = `
import bpy, bmesh
bpy.ops.wm.read_factory_settings(use_empty=True)
mat = bpy.data.materials.new("MAT_SIGNAL_RED")
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Base Color"].default_value = (0.85, 0.04, 0.04, 1.0)
bsdf.inputs["Roughness"].default_value = 0.35
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
for v in bm.verts:
    v.co.x *= 10.0
    v.co.y *= 0.1
    v.co.z *= 0.1
mesh = bpy.data.meshes.new("ExtremeBarMesh")
bm.to_mesh(mesh)
bm.free()
mesh.materials.append(mat)
obj = bpy.data.objects.new("ExtremeBar", mesh)
bpy.context.collection.objects.link(obj)
bpy.ops.export_scene.gltf(filepath=${JSON.stringify(barRawGlb)}, export_format="GLB", export_yup=True)
`;
      const mkBar = runCmd([
        BLENDER_BIN,
        '--background',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '--python-expr',
        makeBarScript,
      ]);
      expect(mkBar.exitCode).toBe(0);

      const barNormGlb = path.join(tmpDir, 'extreme_bar_norm.glb');
      const barOutPng = path.join(tmpDir, 'extreme_bar_sheet.png');
      const barRes = runCmd([
        BLENDER_BIN,
        '--background',
        '--factory-startup',
        '--python',
        BLENDER_SCRIPT,
        '--',
        '--in-glb',
        barRawGlb,
        '--out-glb',
        barNormGlb,
        '--out-png',
        barOutPng,
        '--title',
        'Extreme 10:0.1:0.1 Bar Framing QA',
        '--target-max-dim',
        '0.5',
        '--skip-optimize',
        '--res',
        '400',
        '--samples',
        '8',
      ]);
      if (barRes.exitCode !== 0) {
        throw new Error(`D4 bar render failed:\n${barRes.stdout}\n${barRes.stderr}`);
      }
      expect(barRes.exitCode).toBe(0);

      const parsedBar = parseGlbFull(barNormGlb);
      expect(Math.abs(parsedBar.bounds.width - 0.5)).toBeLessThan(1e-3);
      expect(Math.abs(parsedBar.bounds.height - 0.005)).toBeLessThan(1e-3);
      expect(Math.abs(parsedBar.bounds.depth - 0.005)).toBeLessThan(1e-3);
      expect(Math.abs(parsedBar.bounds.minY)).toBeLessThan(1e-4);

      // PIL border clipping check across ALL 4 panels + subtitle right-edge clearance at --res 400
      const borderCheck = runCmd([
        PYTHON_BIN,
        '-c',
        `
import json
from PIL import Image

im = Image.open(${JSON.stringify(barOutPng)}).convert("RGB")
pad, header_h, pw, ph = 12, 70, 400, 400
W, H = im.size
boxes = [
    ("1_FRONT", (pad, header_h + pad, pad + pw, header_h + pad + ph)),
    ("2_3Q_FRONT", (2*pad + pw, header_h + pad, 2*pad + 2*pw, header_h + pad + ph)),
    ("3_SIDE", (pad, header_h + 2*pad + ph, pad + pw, header_h + 2*pad + 2*ph)),
    ("4_BACK_3Q", (2*pad + pw, header_h + 2*pad + ph, 2*pad + 2*pw, header_h + 2*pad + 2*ph)),
]

def is_subject_px(rgb):
    r, g, b = rgb
    return (r - max(g, b)) > 25

panel_reports = {}
for name, box in boxes:
    q = im.crop(box)
    px = q.load()
    border_hits = 0
    interior_hits = 0
    for y in range(ph):
        for x in range(pw):
            if is_subject_px(px[x, y]):
                if x < 3 or x >= pw - 3 or y < 3 or y >= ph - 3:
                    border_hits += 1
                else:
                    interior_hits += 1
    panel_reports[name] = {"border_hits": border_hits, "interior_hits": interior_hits}

# Check rightmost 6px of header subtitle row (y in [38, 66]) matches dark header bg (18, 21, 27)
im_px = im.load()
subtitle_right_clip_px = 0
for y in range(38, 66):
    for x in range(W - 6, W):
        r, g, b = im_px[x, y]
        if abs(r - 18) + abs(g - 21) + abs(b - 27) > 15:
            subtitle_right_clip_px += 1

print(json.dumps({
    "W": W,
    "H": H,
    "panels": panel_reports,
    "subtitle_right_clip_px": subtitle_right_clip_px,
}))
`,
      ]);
      expect(borderCheck.exitCode).toBe(0);
      const report = JSON.parse(borderCheck.stdout);
      expect(report.W).toBe(2 * 400 + 3 * 12);
      expect(report.H).toBe(70 + 2 * 400 + 3 * 12);
      expect(report.subtitle_right_clip_px).toBe(0);
      for (const panelName of ['1_FRONT', '2_3Q_FRONT', '3_SIDE', '4_BACK_3Q']) {
        expect(report.panels[panelName].border_hits).toBe(0);
        expect(report.panels[panelName].interior_hits).toBeGreaterThan(0);
      }
    },
    90_000,
  );
});
