import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'bun:test';

const ROOT = '/home/antigravity';
const GLB_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/model.glb');
const KIT_PATH = path.join(ROOT, 'public/kits/rx93-nu-verka/kit.json');

const REQUIRED_EXTRAS_KEYS = [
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
  'rx93_funnel_part',
];

function parseGlbJson(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', 'GLB magic header');
  const version = buf.readUInt32LE(4);
  assert.equal(version, 2, 'glTF version 2');
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a, 'JSON chunk type');
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  return { buf, json };
}

test('R7-M2 Full GLB binary contract: size < 2.8 MB, 90 physical steps, 0 combine/phantom steps, 508 tuples, 1,037 pieces', () => {
  assert.ok(fs.existsSync(GLB_PATH), `Expected GLB at ${GLB_PATH}`);
  const { buf, json } = parseGlbJson(GLB_PATH);
  assert.ok(
    buf.length < 2_800_000,
    `GLB size ${buf.length} bytes exceeds 2,800,000 byte budget`
  );

  const kit = JSON.parse(fs.readFileSync(KIT_PATH, 'utf8'));
  const expectedPhysical = new Set();
  const expectedCombine = new Set();
  const expectedTuples = new Map(); // step -> Map(code -> qty)
  let totalExpectedPieces = 0;

  for (const sec of kit.sections) {
    for (const s of sec.steps) {
      const parts = Array.isArray(s.parts) ? s.parts : [];
      if (parts.length === 0) {
        expectedCombine.add(s.step);
      } else {
        expectedPhysical.add(s.step);
        const m = new Map();
        for (const [r, p, q] of parts) {
          const code = `${r}(${p})`;
          m.set(code, (m.get(code) || 0) + q);
          totalExpectedPieces += q;
        }
        expectedTuples.set(s.step, m);
      }
    }
  }

  assert.equal(expectedPhysical.size, 90);
  assert.equal(expectedCombine.size, 6);
  assert.equal(totalExpectedPieces, 1037);

  const meshNodes = (json.nodes || []).filter((n) => n.mesh !== undefined);
  assert.equal(
    meshNodes.length,
    1037,
    `Expected exactly 1,037 discrete part mesh nodes, found ${meshNodes.length}`
  );

  const coveredSteps = new Set();
  const combineMeshes = [];
  const phantomSteps = [];
  const actualCounts = new Map(); // step -> Map(code -> count)
  const funnelSlotsSeen = new Set();

  for (const n of meshNodes) {
    const ex = n.extras || {};
    for (const k of REQUIRED_EXTRAS_KEYS) {
      assert.ok(k in ex, `Node ${n.name} missing required extras key ${k}`);
    }
    const step = String(ex.rx93_step);
    const code = String(ex.rx93_part_code);
    assert.equal(code, `${ex.rx93_runner}(${ex.rx93_part_id})`, `Part code mismatch on ${n.name}`);
    assert.ok(Array.isArray(ex.rx93_pivot_pos) && ex.rx93_pivot_pos.length === 3);
    assert.ok(Array.isArray(ex.rx93_from_dir) && ex.rx93_from_dir.length === 3);
    const fmag = Math.hypot(...ex.rx93_from_dir);
    assert.ok(fmag >= 0.34 && fmag <= 2.41, `from_dir norm ${fmag} out of [0.35, 2.40] on ${n.name}`);

    // Determinant check: no negative node scale
    if (Array.isArray(n.scale)) {
      const det = n.scale[0] * n.scale[1] * n.scale[2];
      assert.ok(det > 0, `Negative scale determinant on ${n.name}`);
    }

    if (expectedCombine.has(step)) {
      combineMeshes.push(`${step}:${n.name}`);
    } else if (!expectedPhysical.has(step)) {
      phantomSteps.push(`${step}:${n.name}`);
    } else {
      coveredSteps.add(step);
      if (!actualCounts.has(step)) actualCounts.set(step, new Map());
      const sm = actualCounts.get(step);
      sm.set(code, (sm.get(code) || 0) + 1);
    }

    if (step === '11-5' || step === '11-6' || step === '11-7') {
      assert.ok(
        Number.isInteger(ex.rx93_funnel_slot) && ex.rx93_funnel_slot >= 0 && ex.rx93_funnel_slot <= 11,
        `Invalid rx93_funnel_slot on ${n.name}: ${ex.rx93_funnel_slot}`
      );
      assert.ok(
        ['upper', 'lower', 'hinge', 'endlock', 'clip'].includes(ex.rx93_funnel_part),
        `Invalid rx93_funnel_part on ${n.name}: ${ex.rx93_funnel_part}`
      );
      funnelSlotsSeen.add(ex.rx93_funnel_slot);
    }
  }

  assert.deepEqual(combineMeshes, [], 'Pure combine steps must emit 0 meshes');
  assert.deepEqual(phantomSteps, [], 'GLB must emit 0 phantom steps');
  assert.equal(coveredSteps.size, 90, 'All 90 physical steps must be covered');
  assert.equal(funnelSlotsSeen.size, 12, 'All 12 Fin Funnel slots (0..11) must be present');

  let matchedTuples = 0;
  for (const [step, expMap] of expectedTuples.entries()) {
    const actMap = actualCounts.get(step) || new Map();
    for (const [code, qty] of expMap.entries()) {
      assert.equal(
        actMap.get(code) || 0,
        qty,
        `Piece count mismatch on step ${step} part ${code}`
      );
      matchedTuples += 1;
    }
  }
  assert.equal(matchedTuples, 508, 'All 508 kit.json part tuples must match exactly');
});
