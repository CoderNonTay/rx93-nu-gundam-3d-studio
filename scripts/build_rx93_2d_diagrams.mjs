#!/usr/bin/env bun
/**
 * Strict 2D CAD Blueprint Validator & Bundle Compiler for RX-93 Nu Gundam Ver.Ka (Round 8 Option C)
 *
 * Validates per-section CAD vector packs (`sec01.json..sec12.json`) across 7 hard gates:
 *   Gate 1: Schema, prototype-pollution safety, section membership & sourceScan existence
 *   Gate 2: 100% part-code bijection against kit.json + pure combine enforcement + bay invariants
 *   Gate 3: SVG path geometry validation, CAD multi-layer richness & 20x20 normalized anti-cloning hashing
 *   Gate 4: Live src/manual2d.js render audit (3 decal modes x 2 showFooterPills = 6N renders),
 *           0.0 px^2 pairwise AABB overlap, 12 canonical --bp-* tokens, 0 forbidden hexes, rx <= 6,
 *           unique <defs> IDs, #180 rear-head inset target & #181 internal trap checks
 *   Gate 5: Python xml.etree.ElementTree.fromstring strict XML parsing across all 6N SVGs
 *   Gate 6: Minimal-vs-Full step object <g> byte-identity check
 *   Gate 7: Deterministic atomic compilation to bundle.json (gzip telemetry)
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import {
  registerKit2DArtwork,
  render2DAssemblyDiagramSVG,
} from '../src/manual2d.js';

const ROOT = '/home/antigravity';
const DEFAULT_DIR = path.join(ROOT, 'public/kits/rx93-nu-verka/diagrams');
const DEFAULT_KIT = path.join(ROOT, 'public/kits/rx93-nu-verka/kit.json');
const DEFAULT_OUT = path.join(DEFAULT_DIR, 'bundle.json');
const RAW_SCANS_DIR = path.join(ROOT, 'manual_pages_screenshots');
const ALT_UNOBSTRUCTED_P08B =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/eddf24d5-0f3e-4176-aabc-b8e564cd0217/scratch/pages/p08b_unobstructed.png';

const PURE_COMBINE_STEPS = new Set(['3-10', '3-15', '4-3', '4-10', '5-14', '8-6']);
const FORBIDDEN_PHANTOM_RUNNERS = new Set(['BASE', 'PE', 'PE_A47', 'DECAL']);
const PROTO_FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_LAYER_TYPES = new Set(['p', 'h', 'l']);
const VALID_SHADES = new Set(['top', 'front', 'side', 'recess', 'seam', 'accent', 'clear']);
const CANONICAL_BP_TOKENS = new Set([
  '--bp-canvas', '--bp-surface', '--bp-surface-alt', '--bp-ink',
  '--bp-muted', '--bp-grid', '--bp-border', '--bp-accent',
  '--bp-amber-bg', '--bp-amber-ink', '--bp-emerald', '--bp-tray',
]);
const FORBIDDEN_LIGHT_HEX = new Set([
  '#ffffff', '#fff', '#f8fafc', '#fcfbf9', '#fff1f2', '#fffbeb',
  '#ecfdf5', '#f0f9ff', '#f1f5f9', '#fff7ed', '#f8f7f4',
]);
const FORBIDDEN_LIGHT_NAMES = new Set([
  'white', 'snow', 'ivory', 'ghostwhite', 'whitesmoke',
  'floralwhite', 'seashell', 'mintcream', 'azure', 'aliceblue',
]);
const RE_SAFE_DASH = /^[0-9.,\s]+$/;
const RX93_DECAL_STEPS = new Set([
  '1-1', '1-3', '2-9', '3-12', '4-8', '4-9', '5-7', '5-9', '7-4', '7-5', '8-4', '10-2', '11-5',
]);

function isForbiddenLightColorStr(raw) {
  if (typeof raw !== 'string') return false;
  const lo = raw.trim().toLowerCase();
  if (!lo || lo.startsWith('var(') || lo === 'none') return false;
  if (FORBIDDEN_LIGHT_HEX.has(lo) || FORBIDDEN_LIGHT_NAMES.has(lo)) return true;
  if (lo[0] === '#') {
    let clean = lo.slice(1);
    if (/^[0-9a-f]{3,4}$/.test(clean)) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    } else if (/^[0-9a-f]{8}$/.test(clean)) {
      clean = clean.slice(0, 6);
    }
    if (/^[0-9a-f]{6}$/.test(clean)) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return 0.299 * r + 0.587 * g + 0.114 * b >= 245;
    }
    return false;
  }
  const rgbM = lo.match(/^rgba?\(\s*([\d.]+%?)[,\s]+([\d.]+%?)[,\s]+([\d.]+%?)/);
  if (rgbM) {
    const ch = rgbM.slice(1, 4).map((v) => (v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v)));
    return 0.299 * ch[0] + 0.587 * ch[1] + 0.114 * ch[2] >= 245;
  }
  const hslM = lo.match(/^hsla?\(\s*[\d.]+(?:deg|rad|grad|turn)?[,\s]+[\d.]+%[,\s]+([\d.]+)%/);
  return Boolean(hslM && parseFloat(hslM[1]) >= 96);
}

// ---------------------------------------------------------------------------
// Text-width mirror (matches src/manual2d.js measureCalloutPill)
// ---------------------------------------------------------------------------
function estimateTextPx(str, fontSize = 9) {
  let units = 0;
  for (const ch of String(str || '')) {
    if (ch === ' ') units += 0.34;
    else if (/[ilI1.,:;|!']/.test(ch)) units += 0.36;
    else if (/[mwMW@]/.test(ch)) units += 0.88;
    else if (/[A-Z0-9]/.test(ch)) units += 0.64;
    else if (/[\u2460-\u2473\u3251-\u32BF]/.test(ch)) units += 0.92;
    else units += 0.58;
  }
  return units * fontSize;
}

function measureCalloutWidth(runner, partNum, qty) {
  const codeDisp = String(runner || '').slice(0, 10);
  const pStr = String(partNum || '').slice(0, 5);
  const q = Number(qty) > 1 ? Math.round(Number(qty)) : 1;
  const qtyStr = q > 1 ? `×${q}` : '';
  const codePx = Math.max(14, Math.ceil(estimateTextPx(codeDisp, 9)));
  const pChipW = Math.max(14, Math.ceil(estimateTextPx(pStr, 8.5)) + 6);
  const qtyPx = qtyStr ? Math.ceil(estimateTextPx(qtyStr, 8.4)) + 4 : 0;
  return 15 + codePx + 5 + pChipW + qtyPx + 4;
}

// ---------------------------------------------------------------------------
// SVG Path Parser & Geometry / Anti-Cloning Engine (Gate 3)
// ---------------------------------------------------------------------------
function sampleCubic(p0, p1, p2, p3, steps = 4) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x = mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0];
    const y = mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

function sampleQuad(p0, p1, p2, steps = 4) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0];
    const y = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1];
    pts.push([x, y]);
  }
  return pts;
}

function sampleArc(p0, rxIn, ryIn, xRotDeg, largeArc, sweep, p1, steps = 4) {
  const [x1, y1] = p0;
  const [x2, y2] = p1;
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-6 || ry < 1e-6 || (Math.abs(x1 - x2) < 1e-6 && Math.abs(y1 - y2) < 1e-6)) {
    return [[x2, y2]];
  }
  const phi = (xRotDeg * Math.PI) / 180;
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosP * dx2 + sinP * dy2;
  const y1p = -sinP * dx2 + cosP * dy2;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }
  const sign = largeArc === sweep ? -1 : 1;
  const num = Math.max(0, rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p);
  const den = Math.max(1e-9, rx * rx * y1p * y1p + ry * ry * x1p * x1p);
  const coef = sign * Math.sqrt(num / den);
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;
  const cx = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
  const cy = sinP * cxp + cosP * cyp + (y1 + y2) / 2;

  const angle = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy;
    const len = Math.max(1e-9, Math.hypot(ux, uy) * Math.hypot(vx, vy));
    const a = Math.acos(Math.max(-1, Math.min(1, dot / len)));
    return ux * vy - uy * vx < 0 ? -a : a;
  };
  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;
  const theta1 = angle(1, 0, ux, uy);
  let dTheta = angle(ux, uy, vx, vy);
  if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweep && dTheta < 0) dTheta += Math.PI * 2;

  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const th = theta1 + (dTheta * i) / steps;
    const px = rx * Math.cos(th);
    const py = ry * Math.sin(th);
    pts.push([cosP * px - sinP * py + cx, sinP * px + cosP * py + cy]);
  }
  return pts;
}

export function parseSvgPathSubpaths(dRaw) {
  if (typeof dRaw !== 'string' || !dRaw.trim()) {
    throw new Error('Empty SVG path d');
  }
  const d = dRaw.trim();
  if (!/^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/.test(d)) {
    throw new Error(`Invalid characters in path d: "${d.slice(0, 60)}"`);
  }
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g);
  if (!tokens || tokens.length === 0) {
    throw new Error(`Unparseable SVG path d: "${d.slice(0, 60)}"`);
  }

  let idx = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCtrl = null;
  let lastCmd = '';
  const subpaths = [];
  let current = null;

  const nextNum = () => {
    if (idx >= tokens.length) throw new Error(`Unexpected end of path after command "${cmd}"`);
    const v = Number(tokens[idx++]);
    if (!Number.isFinite(v)) throw new Error(`Non-finite coordinate in path command "${cmd}"`);
    return v;
  };
  const hasNum = () => idx < tokens.length && !/^[A-Za-z]$/.test(tokens[idx]);

  while (idx < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[idx])) {
      cmd = tokens[idx++];
    } else if (!cmd) {
      throw new Error(`Path must start with a command, got "${tokens[idx]}"`);
    }

    const rel = cmd === cmd.toLowerCase();
    const uc = cmd.toUpperCase();

    if (uc === 'M') {
      let first = true;
      do {
        const nx = nextNum() + (rel ? cx : 0);
        const ny = nextNum() + (rel ? cy : 0);
        cx = nx;
        cy = ny;
        if (first) {
          sx = nx;
          sy = ny;
          current = { points: [[nx, ny]], closed: false };
          subpaths.push(current);
          first = false;
        } else {
          current.points.push([nx, ny]);
        }
        lastCtrl = null;
        lastCmd = cmd;
      } while (hasNum());
      cmd = rel ? 'l' : 'L';
    } else if (uc === 'L') {
      if (!current) throw new Error('L before M');
      do {
        cx = nextNum() + (rel ? cx : 0);
        cy = nextNum() + (rel ? cy : 0);
        current.points.push([cx, cy]);
        lastCtrl = null;
        lastCmd = cmd;
      } while (hasNum());
    } else if (uc === 'H') {
      if (!current) throw new Error('H before M');
      do {
        cx = nextNum() + (rel ? cx : 0);
        current.points.push([cx, cy]);
        lastCtrl = null;
        lastCmd = cmd;
      } while (hasNum());
    } else if (uc === 'V') {
      if (!current) throw new Error('V before M');
      do {
        cy = nextNum() + (rel ? cy : 0);
        current.points.push([cx, cy]);
        lastCtrl = null;
        lastCmd = cmd;
      } while (hasNum());
    } else if (uc === 'C') {
      if (!current) throw new Error('C before M');
      do {
        const x1 = nextNum() + (rel ? cx : 0);
        const y1 = nextNum() + (rel ? cy : 0);
        const x2 = nextNum() + (rel ? cx : 0);
        const y2 = nextNum() + (rel ? cy : 0);
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        current.points.push(...sampleCubic([cx, cy], [x1, y1], [x2, y2], [x, y], 4));
        cx = x;
        cy = y;
        lastCtrl = [x2, y2];
        lastCmd = cmd;
      } while (hasNum());
    } else if (uc === 'S') {
      if (!current) throw new Error('S before M');
      do {
        const prevUc = lastCmd.toUpperCase();
        const x1 = (prevUc === 'C' || prevUc === 'S') && lastCtrl ? 2 * cx - lastCtrl[0] : cx;
        const y1 = (prevUc === 'C' || prevUc === 'S') && lastCtrl ? 2 * cy - lastCtrl[1] : cy;
        const x2 = nextNum() + (rel ? cx : 0);
        const y2 = nextNum() + (rel ? cy : 0);
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        current.points.push(...sampleCubic([cx, cy], [x1, y1], [x2, y2], [x, y], 4));
        cx = x;
        cy = y;
        lastCtrl = [x2, y2];
        lastCmd = cmd;
      } while (hasNum());
    } else if (uc === 'Q') {
      if (!current) throw new Error('Q before M');
      do {
        const x1 = nextNum() + (rel ? cx : 0);
        const y1 = nextNum() + (rel ? cy : 0);
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        current.points.push(...sampleQuad([cx, cy], [x1, y1], [x, y], 4));
        cx = x;
        cy = y;
        lastCtrl = [x1, y1];
        lastCmd = cmd;
      } while (hasNum());
    } else if (uc === 'T') {
      if (!current) throw new Error('T before M');
      do {
        const prevUc = lastCmd.toUpperCase();
        const x1 = (prevUc === 'Q' || prevUc === 'T') && lastCtrl ? 2 * cx - lastCtrl[0] : cx;
        const y1 = (prevUc === 'Q' || prevUc === 'T') && lastCtrl ? 2 * cy - lastCtrl[1] : cy;
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        current.points.push(...sampleQuad([cx, cy], [x1, y1], [x, y], 4));
        cx = x;
        cy = y;
        lastCtrl = [x1, y1];
        lastCmd = cmd;
      } while (hasNum());
    } else if (uc === 'A') {
      if (!current) throw new Error('A before M');
      do {
        const rx = nextNum();
        const ry = nextNum();
        const rot = nextNum();
        const large = nextNum() ? 1 : 0;
        const sweep = nextNum() ? 1 : 0;
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        current.points.push(...sampleArc([cx, cy], rx, ry, rot, large, sweep, [x, y], 4));
        cx = x;
        cy = y;
        lastCtrl = null;
        lastCmd = cmd;
      } while (hasNum());
    } else if (uc === 'Z') {
      if (current) {
        current.closed = true;
        cx = sx;
        cy = sy;
      }
      lastCtrl = null;
      lastCmd = cmd;
    } else {
      throw new Error(`Unsupported SVG path command "${cmd}"`);
    }
  }

  return subpaths;
}

function shoelaceArea(pts) {
  if (!pts || pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

function polylineLength(pts) {
  if (!pts || pts.length < 2) return 0;
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  return len;
}

function distinctVertexCount(pts, eps = 0.25) {
  const uniq = [];
  for (const p of pts) {
    if (!uniq.some((u) => Math.hypot(u[0] - p[0], u[1] - p[1]) < eps)) {
      uniq.push(p);
    }
  }
  return uniq.length;
}

function computePointsBBox(ptsList) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pts of ptsList) {
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

function canonicalizeQuantizedRing(pts, minX, minY, w, h) {
  const ring = [];
  const safeW = Math.max(1e-3, w);
  const safeH = Math.max(1e-3, h);
  for (const [x, y] of pts) {
    const nx = Math.round(((x - minX) / safeW) * 20);
    const ny = Math.round(((y - minY) / safeH) * 20);
    const key = `${nx},${ny}`;
    if (ring.length === 0 || ring[ring.length - 1] !== key) {
      ring.push(key);
    }
  }
  if (ring.length > 1 && ring[0] === ring[ring.length - 1]) {
    ring.pop();
  }
  if (ring.length === 0) return '';

  const bestCyclic = (arr) => {
    let best = null;
    for (let i = 0; i < arr.length; i++) {
      const rot = arr.slice(i).concat(arr.slice(0, i)).join(';');
      if (best === null || rot < best) best = rot;
    }
    return best;
  };
  const fwd = bestCyclic(ring);
  const rev = bestCyclic([...ring].reverse());
  return fwd < rev ? fwd : rev;
}

function resampleClosedRing(pts, n = 32) {
  if (!Array.isArray(pts) || pts.length < 3) return null;
  const bb = computePointsBBox([pts]);
  const safeW = Math.max(1e-3, bb.w);
  const safeH = Math.max(1e-3, bb.h);
  const norm = pts.map(([x, y]) => [(x - bb.minX) / safeW, (y - bb.minY) / safeH]);
  const first = norm[0];
  const last = norm[norm.length - 1];
  const closed = Math.hypot(last[0] - first[0], last[1] - first[1]) > 1e-6 ? [...norm, first] : norm;

  const cum = [0];
  let totalLen = 0;
  for (let i = 1; i < closed.length; i++) {
    totalLen += Math.hypot(closed[i][0] - closed[i - 1][0], closed[i][1] - closed[i - 1][1]);
    cum.push(totalLen);
  }
  if (totalLen < 1e-6) return null;

  const resampled = [];
  let seg = 0;
  for (let k = 0; k < n; k++) {
    const target = (k / n) * totalLen;
    while (seg < cum.length - 2 && cum[seg + 1] < target) {
      seg++;
    }
    const segStart = cum[seg];
    const segEnd = cum[seg + 1];
    const segLen = segEnd - segStart;
    const t = segLen > 1e-9 ? Math.max(0, Math.min(1, (target - segStart) / segLen)) : 0;
    const [x0, y0] = closed[seg];
    const [x1, y1] = closed[seg + 1];
    resampled.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
  }
  return resampled;
}

function cyclicContourRMS(ringA, ringB) {
  if (!Array.isArray(ringA) || !Array.isArray(ringB) || ringA.length === 0 || ringA.length !== ringB.length) {
    return Infinity;
  }
  const n = ringA.length;
  let bestSq = Infinity;
  for (let s = 0; s < n; s++) {
    let sumFwd = 0;
    let sumRev = 0;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = ringA[i];
      const [bfx, bfy] = ringB[(i + s) % n];
      const dxF = ax - bfx;
      const dyF = ay - bfy;
      sumFwd += dxF * dxF + dyF * dyF;

      const [brx, bry] = ringB[(s - i + n) % n];
      const dxR = ax - brx;
      const dyR = ay - bry;
      sumRev += dxR * dxR + dyR * dyR;
    }
    if (sumFwd < bestSq) bestSq = sumFwd;
    if (sumRev < bestSq) bestSq = sumRev;
  }
  return Math.sqrt(bestSq / n);
}

function computePartSilhouetteHashes(pSubpaths) {
  const allPts = pSubpaths.map((sp) => sp.points);
  const bbox = computePointsBBox(allPts);
  const ar = Math.max(1e-3, bbox.w) / Math.max(1e-3, bbox.h);

  let largest = pSubpaths[0];
  let maxArea = -1;
  const spAreas = pSubpaths.map((sp) => {
    const a = shoelaceArea(sp.points);
    if (a > maxArea) {
      maxArea = a;
      largest = sp;
    }
    return { sp, area: a };
  });

  // Scale-invariant micro-subpath cutoff so uniform scaling never flips silhouetteHash membership
  const sigSubpaths = spAreas
    .filter(({ area }) => area >= 0.05 * maxArea && area >= 4)
    .map(({ sp }) => sp);
  const activeSubpaths = sigSubpaths.length > 0 ? sigSubpaths : pSubpaths;
  const sigBbox = computePointsBBox(activeSubpaths.map((sp) => sp.points));

  const canonAll = activeSubpaths
    .map((sp) => canonicalizeQuantizedRing(sp.points, sigBbox.minX, sigBbox.minY, sigBbox.w, sigBbox.h))
    .filter(Boolean)
    .sort();
  const silhouetteHash = canonAll.join('|');

  const pBbox = computePointsBBox([largest.points]);
  const primaryContourHash = canonicalizeQuantizedRing(
    largest.points,
    pBbox.minX,
    pBbox.minY,
    pBbox.w,
    pBbox.h
  );
  const primaryRingVertices = primaryContourHash ? primaryContourHash.split(';').length : 0;
  const resampledPrimary = resampleClosedRing(largest.points, 32);
  const primaryAr = Math.max(1e-3, pBbox.w) / Math.max(1e-3, pBbox.h);
  return { silhouetteHash, primaryContourHash, primaryRingVertices, resampledPrimary, ar, primaryAr, bbox };
}

// ---------------------------------------------------------------------------
// Semantic UI AABB Extractor (covers callouts, headers, tags, decals, insets, symbols)
// ---------------------------------------------------------------------------
export function extractSemanticUiBoxes(svg) {
  const boxes = [];
  const gRe = /<g\s+class="([^"]*)"[^>]*>([\s\S]*?)<\/g>/g;
  let gm;
  while ((gm = gRe.exec(svg)) !== null) {
    const cls = gm[1];
    const kind = /\bbp-callout\b/.test(cls)
      ? 'callout'
      : /\bbp-bay-header\b/.test(cls)
        ? 'bay-header'
        : /\bbp-module-tag\b/.test(cls)
          ? 'module-tag'
          : /\bsvg-decal-callout\b/.test(cls)
            ? 'decal'
            : /\bbp-inset\b/.test(cls)
              ? 'inset'
              : /\bbp-sym-pe\b/.test(cls)
                ? 'sym-pe'
                : /\bbp-sym-mirror\b/.test(cls)
                  ? 'sym-mirror'
                  : /\bbp-sym-fit\b/.test(cls)
                    ? 'sym-fit'
                    : null;
    if (!kind) continue;
    const inner = gm[2];
    const rm = inner.match(/<rect\b([^>]*)\/>/);
    if (!rm) continue;
    const attrs = rm[1];
    const num = (name) => {
      const m = attrs.match(new RegExp(`\\b${name}="([+-]?\\d+(?:\\.\\d+)?)"`));
      return m ? parseFloat(m[1]) : NaN;
    };
    const x = num('x');
    const y = num('y');
    const w = num('width');
    const h = num('height');
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h)) {
      boxes.push({ kind, x, y, x2: x + w, y2: y + h, w, h });
    }
  }
  return boxes;
}

function checkProtoSafety(obj, filePath, errs, trail = '$') {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      checkProtoSafety(obj[i], filePath, errs, `${trail}[${i}]`);
    }
    return;
  }
  for (const k of Object.keys(obj)) {
    if (PROTO_FORBIDDEN.has(k)) {
      errs.push(`[Gate1][PROTO_KEY] ${filePath} ${trail} contains forbidden key "${k}"`);
    }
    checkProtoSafety(obj[k], filePath, errs, `${trail}.${k}`);
  }
}

function resolveSourceScanExists(scanName) {
  if (typeof scanName !== 'string' || !scanName.trim()) return false;
  const clean = scanName.trim();
  if (clean.includes('..') || clean.includes('/') || clean.includes('\\')) return false;
  if (fs.existsSync(path.join(RAW_SCANS_DIR, clean))) return true;
  if (clean === 'p08b_unobstructed.png' && fs.existsSync(ALT_UNOBSTRUCTED_P08B)) return true;
  return false;
}

function parseMicroStepFirstBay(kitStep) {
  const map = new Map();
  const msList = Array.isArray(kitStep.microSteps) ? kitStep.microSteps : [];
  for (let i = 0; i < msList.length; i++) {
    const ms = msList[i];
    const order = Number(ms?.order ?? i + 1);
    const parts = Array.isArray(ms?.parts) ? ms.parts : [];
    for (const p of parts) {
      let code = '';
      if (Array.isArray(p) && p.length >= 2) {
        code = `${String(p[0]).trim().toUpperCase()}(${String(p[1]).trim()})`;
      } else if (typeof p === 'string') {
        const m = p.match(/^([A-Z0-9_]+)\s*\(([^)]+)\)/i);
        if (m) code = `${m[1].toUpperCase()}(${m[2].trim()})`;
      }
      if (code && !map.has(code)) map.set(code, order);
    }
  }
  return map;
}

// ---------------------------------------------------------------------------
// Core Validation & Compilation Pipeline
// ---------------------------------------------------------------------------
export function validateAndCompileDiagrams(options = {}) {
  const dir = options.dir || DEFAULT_DIR;
  const kitPath = options.kit || DEFAULT_KIT;
  const outPath = options.out || DEFAULT_OUT;
  const strictAll = Boolean(options.strictAll);
  const checkOnly = Boolean(options.checkOnly);
  const requestedSections = Array.isArray(options.sections) ? options.sections : [];
  const runAll = Boolean(options.all) || strictAll || requestedSections.length === 0;

  const errs = [];
  const warnings = [];

  const kit = JSON.parse(fs.readFileSync(kitPath, 'utf8'));
  const kitStepMap = new Map();
  const kitSectionSteps = new Map();
  const kitStepOrder = [];
  let totalKitTuples = 0;
  let totalKitPieces = 0;

  for (let sIdx = 0; sIdx < kit.sections.length; sIdx++) {
    const secNum = sIdx + 1;
    const sec = kit.sections[sIdx];
    const ids = [];
    for (const st of sec.steps) {
      kitStepMap.set(st.step, { secNum, step: st });
      ids.push(st.step);
      kitStepOrder.push(st.step);
      totalKitTuples += st.parts.length;
      for (const [, , q] of st.parts) totalKitPieces += Number(q || 1);
    }
    kitSectionSteps.set(secNum, ids);
  }

  // Determine section files to load
  let sectionNums = [];
  if (strictAll) {
    sectionNums = Array.from({ length: 12 }, (_, i) => i + 1);
  } else if (requestedSections.length > 0) {
    for (const raw of requestedSections) {
      const m = String(raw).trim().match(/^sec?0?(\d{1,2})(?:\.json)?$/i);
      if (!m) {
        errs.push(`[Gate1][CLI] Invalid section specifier "${raw}" (expected sec01..sec12)`);
        continue;
      }
      const n = parseInt(m[1], 10);
      if (n < 1 || n > 12) {
        errs.push(`[Gate1][CLI] Section number out of range 1..12: ${n}`);
        continue;
      }
      if (!sectionNums.includes(n)) sectionNums.push(n);
    }
    sectionNums.sort((a, b) => a - b);
  } else if (runAll) {
    for (let n = 1; n <= 12; n++) {
      const fp = path.join(dir, `sec${String(n).padStart(2, '0')}.json`);
      if (fs.existsSync(fp)) sectionNums.push(n);
    }
  }

  if (sectionNums.length === 0) {
    errs.push(`[Gate1][NO_FILES] No sec01.json..sec12.json files found in ${dir}`);
  }

  const mergedSteps = {};
  const seenStepIds = new Set();
  const globalContourUses = new Map(); // primaryContourHash -> Map<secNum, Set<step:code>>
  let totalPartsValidated = 0;
  let totalPiecesValidated = 0;
  let totalLayers = 0;

  // GATE 1, 2, 3 per section file
  for (const secNum of sectionNums) {
    const secTag = `sec${String(secNum).padStart(2, '0')}`;
    const fp = path.join(dir, `${secTag}.json`);
    if (!fs.existsSync(fp)) {
      errs.push(`[Gate1][MISSING_FILE] Required section file missing: ${fp}`);
      continue;
    }

    const rawText = fs.readFileSync(fp, 'utf8');
    if (/"(?:__proto__|constructor|prototype)"\s*:/.test(rawText)) {
      errs.push(`[Gate1][PROTO_KEY] ${fp} raw JSON contains forbidden prototype property key`);
    }
    let data;
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      errs.push(`[Gate1][JSON_PARSE] ${fp}: ${e.message}`);
      continue;
    }

    checkProtoSafety(data, fp, errs);

    if (data.schemaVersion !== '1.0') {
      errs.push(`[Gate1][SCHEMA] ${secTag}: schemaVersion must be "1.0", got ${JSON.stringify(data.schemaVersion)}`);
    }
    if (data.kitId !== 'rx93-nu-verka') {
      errs.push(`[Gate1][SCHEMA] ${secTag}: kitId must be "rx93-nu-verka", got ${JSON.stringify(data.kitId)}`);
    }
    if (data.viewBox !== '0 0 680 270') {
      errs.push(`[Gate1][SCHEMA] ${secTag}: viewBox must be "0 0 680 270", got ${JSON.stringify(data.viewBox)}`);
    }
    if (!data.steps || typeof data.steps !== 'object' || Array.isArray(data.steps)) {
      errs.push(`[Gate1][SCHEMA] ${secTag}: steps must be a plain object`);
      continue;
    }

    const expectedSecSteps = new Set(kitSectionSteps.get(secNum) || []);
    const presentSecSteps = new Set(Object.keys(data.steps));

    for (const expId of expectedSecSteps) {
      if (!presentSecSteps.has(expId)) {
        errs.push(`[Gate1][MISSING_STEP] ${secTag}: missing required kit.json step "${expId}"`);
      }
    }

    for (const [stepId, entry] of Object.entries(data.steps)) {
      if (!expectedSecSteps.has(stepId)) {
        errs.push(`[Gate1][WRONG_SECTION] ${secTag}: step "${stepId}" does not belong to Section ${secNum}`);
        continue;
      }
      if (seenStepIds.has(stepId)) {
        errs.push(`[Gate1][DUP_STEP] Duplicate step "${stepId}" across section files`);
        continue;
      }
      seenStepIds.add(stepId);

      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        errs.push(`[Gate1][SCHEMA] ${secTag}/${stepId}: entry must be an object`);
        continue;
      }
      if (entry.step !== stepId) {
        errs.push(`[Gate1][SCHEMA] ${secTag}/${stepId}: entry.step (${entry.step}) !== key (${stepId})`);
      }
      if (entry.section !== secNum) {
        errs.push(`[Gate1][SCHEMA] ${secTag}/${stepId}: entry.section (${entry.section}) !== ${secNum}`);
      }
      if (!resolveSourceScanExists(entry.sourceScan)) {
        errs.push(`[Gate1][SOURCE_SCAN] ${secTag}/${stepId}: sourceScan "${entry.sourceScan}" not found in ${RAW_SCANS_DIR}`);
      }

      const kitInfo = kitStepMap.get(stepId);
      const kitStep = kitInfo.step;
      const isPureCombine = PURE_COMBINE_STEPS.has(stepId) || kitStep.parts.length === 0;

      // Validate bays
      const bays = Array.isArray(entry.bays) ? entry.bays : [];
      const expectedBayCount = Array.isArray(kitStep.microSteps) ? kitStep.microSteps.length : 0;
      if (expectedBayCount > 0 && bays.length !== expectedBayCount) {
        errs.push(`[Gate2][BAYS] ${stepId}: bays.length (${bays.length}) !== kitStep.microSteps.length (${expectedBayCount})`);
      }
      const sortedBays = [...bays].sort((a, b) => Number(a.x) - Number(b.x));
      for (let bi = 0; bi < sortedBays.length; bi++) {
        const b = sortedBays[bi];
        const bx = Number(b.x);
        const bw = Number(b.w);
        if (!Number.isFinite(bx) || !Number.isFinite(bw) || bx < 14 || bx + bw > 666 || bw < 20) {
          errs.push(`[Gate2][BAYS] ${stepId}: bay ${bi + 1} out of [14, 666] bounds (x=${b.x}, w=${b.w})`);
        }
        if (bi > 0) {
          const prev = sortedBays[bi - 1];
          if (Number(prev.x) + Number(prev.w) > bx) {
            errs.push(`[Gate2][BAYS] ${stepId}: bay ${bi} overlaps bay ${bi + 1}`);
          }
        }
      }

      // Validate host and inset path bounds, colors & dash tokens
      const hosts = Array.isArray(entry.hosts) ? entry.hosts : [];
      for (let hi = 0; hi < hosts.length; hi++) {
        const h = hosts[hi];
        const hLayers = Array.isArray(h?.layers) ? h.layers : [h];
        for (let hli = 0; hli < hLayers.length; hli++) {
          const hl = hLayers[hli];
          if (hl?.color && isForbiddenLightColorStr(hl.color)) {
            errs.push(`[Gate3][FORBIDDEN_COLOR] ${stepId} host[${hi}][${hli}] uses forbidden light color "${hl.color}"`);
          }
          if (hl?.dash !== undefined && hl?.dash !== '' && (!RE_SAFE_DASH.test(String(hl.dash)) || !/\d/.test(String(hl.dash)))) {
            errs.push(`[Gate3][INVALID_DASH] ${stepId} host[${hi}][${hli}] has invalid dash "${hl.dash}"`);
          }
          const dStr = hl?.d;
          if (!dStr) continue;
          try {
            const sps = parseSvgPathSubpaths(dStr);
            const bb = computePointsBBox(sps.map((s) => s.points));
            if (bb.minX < 4 || bb.maxX > 676 || bb.minY < 34 || bb.maxY > 266) {
              errs.push(`[Gate3][HOST_BOUNDS] ${stepId} host[${hi}] exceeds [4,676]x[34,266]: (${bb.minX.toFixed(1)},${bb.minY.toFixed(1)})..(${bb.maxX.toFixed(1)},${bb.maxY.toFixed(1)})`);
            }
          } catch (e) {
            errs.push(`[Gate3][HOST_PATH] ${stepId} host[${hi}]: ${e.message}`);
          }
        }
      }

      const insets = Array.isArray(entry.insets) ? entry.insets : [];
      for (let ii = 0; ii < insets.length; ii++) {
        const ins = insets[ii];
        const ix = Number(ins?.x);
        const iy = Number(ins?.y);
        const iw = Number(ins?.w);
        const ih = Number(ins?.h);
        if (!Number.isFinite(ix) || !Number.isFinite(iy) || !Number.isFinite(iw) || !Number.isFinite(ih) || iw < 24 || ih < 24 || iy < 55 || iy + ih > 254 || ix < 14 || ix + iw > 666) {
          errs.push(`[Gate2][INSET_RECT] ${stepId} inset[${ii}] has invalid rect (x=${ins?.x}, y=${ins?.y}, w=${ins?.w}, h=${ins?.h})`);
        }
        const iPaths = Array.isArray(ins?.paths) ? ins.paths : [];
        for (let pi = 0; pi < iPaths.length; pi++) {
          if (iPaths[pi]?.color && isForbiddenLightColorStr(iPaths[pi].color)) {
            errs.push(`[Gate3][FORBIDDEN_COLOR] ${stepId} inset[${ii}].paths[${pi}] uses forbidden light color "${iPaths[pi].color}"`);
          }
          if (iPaths[pi]?.dash !== undefined && iPaths[pi]?.dash !== '' && (!RE_SAFE_DASH.test(String(iPaths[pi].dash)) || !/\d/.test(String(iPaths[pi].dash)))) {
            errs.push(`[Gate3][INVALID_DASH] ${stepId} inset[${ii}].paths[${pi}] has invalid dash "${iPaths[pi].dash}"`);
          }
          try {
            const sps = parseSvgPathSubpaths(iPaths[pi]?.d);
            const bb = computePointsBBox(sps.map((s) => s.points));
            if (bb.minX < 4 || bb.maxX > 676 || bb.minY < 34 || bb.maxY > 266) {
              errs.push(`[Gate3][INSET_BOUNDS] ${stepId} inset[${ii}].paths[${pi}] exceeds canvas bounds`);
            }
          } catch (e) {
            errs.push(`[Gate3][INSET_PATH] ${stepId} inset[${ii}].paths[${pi}]: ${e.message}`);
          }
        }
      }

      const entryParts = Array.isArray(entry.parts) ? entry.parts : [];
      const arrows = Array.isArray(entry.arrows) ? entry.arrows : [];
      const symbols = Array.isArray(entry.symbols) ? entry.symbols : [];
      const decalAnchors = Array.isArray(entry.decalAnchors) ? entry.decalAnchors : [];

      // Gate 2 Authored UI AABB Overlap Guard (prevents runtime auto-nudge from hiding colliding authored layouts!)
      const authoredUiBoxes = [];
      const authoredBatchTrapBoxes = [];
      for (const b of sortedBays) {
        const bx = Number(b.x);
        const bw = Number(b.w);
        if (!Number.isFinite(bx) || !Number.isFinite(bw)) continue;
        const title = String(b.title || '').trim();
        if (typeof b.order === 'number' && Number.isFinite(b.order)) {
          const hw = Math.max(46, Math.min(bw - 4, Math.ceil(estimateTextPx(title, 8)) + 25));
          authoredUiBoxes.push({ kind: `bay-header#${b.order}`, x: bx + 2, y: 39, x2: bx + 2 + hw, y2: 54 });
        } else if (title) {
          const hw = Math.max(54, Math.min(bw - 4, Math.ceil(estimateTextPx(title, 7.9)) + 14));
          authoredUiBoxes.push({ kind: `bay-header:${title}`, x: bx + 2, y: 39, x2: bx + 2 + hw, y2: 54 });
        }
      }
      for (let ii = 0; ii < insets.length; ii++) {
        const ins = insets[ii];
        const ix = Number(ins?.x), iy = Number(ins?.y), iw = Number(ins?.w), ih = Number(ins?.h);
        if (Number.isFinite(ix) && Number.isFinite(iy) && iw > 0 && ih > 0) {
          authoredUiBoxes.push({ kind: `inset:${ins?.title || ii}`, x: ix, y: iy, x2: ix + iw, y2: iy + ih });
        }
      }
      for (let si = 0; si < symbols.length; si++) {
        const sym = symbols[si];
        if (!sym || typeof sym !== 'object') continue;
        const text = String(sym.text || '').trim();
        if (!text) continue;
        const kind = String(sym.kind || 'subref').trim().toLowerCase();
        const sx = Math.max(22, Math.min(658, Number(sym.x ?? 120)));
        const sy = Math.max(58, Math.min(250, Number(sym.y ?? 90)));
        if (kind === 'pe') {
          const w = Math.max(30, Math.min(96, Math.ceil(estimateTextPx(text, 7.6)) + 10));
          const rx = Math.max(14, Math.min(666 - w, sx - w / 2));
          const ry = Math.max(56, Math.min(240, sy - 7));
          authoredUiBoxes.push({ kind: `sym-pe:${text}`, x: rx, y: ry, x2: rx + w, y2: ry + 14 });
        } else if (kind === 'mirror' || kind === 'fit') {
          const glyph = kind === 'mirror' ? '◪' : '⊗';
          const lbl = text.includes(glyph) ? text : `${glyph} ${text}`;
          const w = Math.max(34, Math.min(110, Math.ceil(estimateTextPx(lbl, 7.5)) + 10));
          const rx = Math.max(14, Math.min(666 - w, sx - w / 2));
          const ry = Math.max(56, Math.min(240, sy - 7));
          authoredUiBoxes.push({ kind: `sym-${kind}:${text}`, x: rx, y: ry, x2: rx + w, y2: ry + 14 });
        } else if (sym.bare || sym.splitRef) {
          const w = estimateTextPx(text, 7.5) + 4;
          authoredUiBoxes.push({
            kind: `sym-${sym.splitRef ? 'splitref' : 'bare'}:${text}`,
            x: sx - w / 2,
            y: sy - 8,
            x2: sx + w / 2,
            y2: sy + 2,
          });
        } else {
          const maxW = Math.max(46, Math.min(200, Number(sym.maxW ?? 124)));
          const w = Math.max(40, Math.min(maxW, Math.ceil(estimateTextPx(text, 7.5)) + 12));
          const rx = Math.max(14, Math.min(666 - w, sx - w / 2));
          const cy = Math.max(63.5, Math.min(246.5, sy));
          authoredUiBoxes.push({ kind: `sym-subref:${text}`, x: rx, y: cy - 7.5, x2: rx + w, y2: cy + 7.5 });
        }
      }
      for (let di = 0; di < decalAnchors.length; di++) {
        const da = decalAnchors[di];
        if (!da || typeof da !== 'object') continue;
        const codeStr = String(da.code || '').trim().slice(0, 18);
        const labelStr = String(da.label || '').trim().slice(0, 26);
        const bx = Number(da.bx ?? 340);
        const by = Number(da.by ?? 72);
        if (da.internal) {
          const dispId = codeStr.startsWith('#') ? codeStr : `#${codeStr || '181'}`;
          const chipW = Math.max(36, Math.ceil(estimateTextPx(dispId, 8.2) + 12));
          const boxW = Math.min(152, Math.max(114, chipW + Math.ceil(estimateTextPx(labelStr || 'Foil mắt kép', 8)) + 12));
          const rx = Math.max(14, Math.min(666 - boxW, bx - boxW / 2));
          const ry = Math.max(57, Math.min(254 - 18, by - 9));
          authoredUiBoxes.push({ kind: `decal:${dispId}`, x: rx, y: ry, x2: rx + boxW, y2: ry + 18 });
          const bRx = Math.max(14, Math.min(666 - 142, bx - 71));
          const bRy = Math.max(58, Math.min(254 - 32, by - 16));
          authoredBatchTrapBoxes.push({ kind: `decal-batch:${dispId}`, x: bRx, y: bRy, x2: bRx + 142, y2: bRy + 32 });
        } else {
          const chipW = Math.max(36, Math.ceil(estimateTextPx(codeStr, 8) + 12));
          const totalW = Math.min(260, Math.max(84, chipW + Math.ceil(estimateTextPx(labelStr, 8)) + 14));
          const rx = Math.max(12, Math.min(668 - totalW, bx - totalW / 2));
          const ry = Math.max(38, Math.min(252 - 18, by - 9));
          authoredUiBoxes.push({ kind: `decal:${codeStr || di}`, x: rx, y: ry, x2: rx + totalW, y2: ry + 18 });
        }
      }

      // Gate 2: Pure combine vs Physical bijection
      if (isPureCombine) {
        if (entryParts.length !== 0) {
          errs.push(`[Gate2][PURE_COMBINE] ${stepId}: pure combine must have parts.length === 0, got ${entryParts.length}`);
        }
        if (hosts.length < 2) {
          errs.push(`[Gate2][PURE_COMBINE] ${stepId}: pure combine must have hosts.length >= 2, got ${hosts.length}`);
        }
        if (arrows.length < 1) {
          errs.push(`[Gate2][PURE_COMBINE] ${stepId}: pure combine must have arrows.length >= 1, got ${arrows.length}`);
        }
      } else {
        const expectedParts = new Map();
        for (const [r, p, q] of kitStep.parts) {
          const code = `${String(r).trim().toUpperCase()}(${String(p).trim()})`;
          expectedParts.set(code, { runner: String(r).trim().toUpperCase(), part: String(p).trim(), qty: Number(q) });
        }
        const firstBayMap = parseMicroStepFirstBay(kitStep);
        const seenCodes = new Set();
        const stepHashes = [];

        for (let pi = 0; pi < entryParts.length; pi++) {
          const ep = entryParts[pi];
          const r = String(ep?.runner || '').trim().toUpperCase();
          const pid = String(ep?.part ?? '').trim();
          const code = `${r}(${pid})`;
          if (FORBIDDEN_PHANTOM_RUNNERS.has(r)) {
            errs.push(`[Gate2][PHANTOM_PART] ${stepId}: forbidden phantom runner "${r}" in parts[]`);
            continue;
          }
          if (ep?.code !== code) {
            errs.push(`[Gate2][PART_CODE] ${stepId}: part[${pi}].code (${ep?.code}) !== "${code}"`);
          }
          if (seenCodes.has(code)) {
            errs.push(`[Gate2][DUP_PART] ${stepId}: duplicate part "${code}"`);
            continue;
          }
          seenCodes.add(code);
          const exp = expectedParts.get(code);
          if (!exp) {
            errs.push(`[Gate2][EXTRA_PART] ${stepId}: phantom part "${code}" not present in kit.json`);
            continue;
          }
          if (Number(ep?.qty) !== exp.qty) {
            errs.push(`[Gate2][QTY_MISMATCH] ${stepId} ${code}: qty ${ep?.qty} !== kit.json ${exp.qty}`);
          }

          // Check sub-step bay membership, callout ly >= 56 & callout pill center inside bay
          const expSub = firstBayMap.get(code);
          const sub = Number(ep?.sub);
          if (expSub !== undefined && sub !== expSub) {
            errs.push(`[Gate2][SUB_MISMATCH] ${stepId} ${code}: sub=${sub} !== first microStep order ${expSub}`);
          }
          const lx = Number(ep?.lx);
          const ly = Number(ep?.ly);
          const cw = measureCalloutWidth(r, pid, exp.qty);
          if (!Number.isFinite(lx) || !Number.isFinite(ly) || ly < 56) {
            errs.push(`[Gate2][AUTHORED_UI_OVERLAP] ${stepId} ${code}: authored callout ly=${ep?.ly} < 56 (collides with bay header band)`);
          } else {
            authoredUiBoxes.push({ kind: `callout:${code}`, x: lx, y: ly, x2: lx + cw, y2: ly + 16 });
          }
          const bay = bays.find((b) => Number(b.order) === sub) || bays[sub - 1];
          if (bay) {
            const cx = lx + cw / 2;
            if (!Number.isFinite(cx) || cx < Number(bay.x) || cx > Number(bay.x) + Number(bay.w)) {
              errs.push(`[Gate2][CALLOUT_BAY] ${stepId} ${code}: callout center cx=${cx.toFixed(1)} outside bay ${sub} [${bay.x}, ${Number(bay.x) + Number(bay.w)}]`);
            }
          }

          totalPartsValidated += 1;
          totalPiecesValidated += exp.qty;

          // Gate 3: Multi-layer CAD richness & anti-cloning hashes
          const layers = Array.isArray(ep?.layers) ? ep.layers : [];
          totalLayers += layers.length;
          if (layers.length < 2) {
            errs.push(`[Gate3][RICHNESS] ${stepId} ${code}: layers.length (${layers.length}) < 2`);
            continue;
          }

          const pSubpaths = [];
          const pShades = new Set();
          let hasQualifyingPrimaryP = false;
          let hasAdditionalDepth = false;

          for (let li = 0; li < layers.length; li++) {
            const lyObj = layers[li];
            const lt = String(lyObj?.t || '').trim().toLowerCase();
            const lsh = String(lyObj?.shade || '').trim().toLowerCase();
            if (!VALID_LAYER_TYPES.has(lt)) {
              errs.push(`[Gate3][LAYER_TYPE] ${stepId} ${code} layer[${li}]: invalid t="${lyObj?.t}"`);
              continue;
            }
            if (!VALID_SHADES.has(lsh)) {
              errs.push(`[Gate3][LAYER_SHADE] ${stepId} ${code} layer[${li}]: invalid shade="${lyObj?.shade}"`);
            }
            if (lyObj?.color && isForbiddenLightColorStr(lyObj.color)) {
              errs.push(`[Gate3][FORBIDDEN_COLOR] ${stepId} ${code} layer[${li}]: forbidden light color "${lyObj.color}"`);
            }
            if (lyObj?.dash !== undefined && lyObj?.dash !== '' && (!RE_SAFE_DASH.test(String(lyObj.dash)) || !/\d/.test(String(lyObj.dash)))) {
              errs.push(`[Gate3][INVALID_DASH] ${stepId} ${code} layer[${li}]: invalid dash "${lyObj.dash}"`);
            }
            let sps;
            try {
              sps = parseSvgPathSubpaths(lyObj?.d);
            } catch (e) {
              errs.push(`[Gate3][PATH_SYNTAX] ${stepId} ${code} layer[${li}]: ${e.message}`);
              continue;
            }
            const bb = computePointsBBox(sps.map((s) => s.points));
            if (bb.minX < 4 || bb.maxX > 676 || bb.minY < 34 || bb.maxY > 266) {
              errs.push(`[Gate3][PART_BOUNDS] ${stepId} ${code} layer[${li}] out of [4,676]x[34,266]: (${bb.minX.toFixed(1)},${bb.minY.toFixed(1)})..(${bb.maxX.toFixed(1)},${bb.maxY.toFixed(1)})`);
            }

            if (lt === 'p') {
              pShades.add(lsh);
              for (const sp of sps) {
                pSubpaths.push(sp);
                const spBb = computePointsBBox([sp.points]);
                const dv = distinctVertexCount(sp.points);
                const area = shoelaceArea(sp.points);
                if (dv >= 4 && spBb.w >= 5 && spBb.h >= 5 && spBb.w * spBb.h >= 25 && area >= 15) {
                  hasQualifyingPrimaryP = true;
                }
              }
            } else if (lt === 'h') {
              if (sps.some((sp) => distinctVertexCount(sp.points) >= 3)) {
                hasAdditionalDepth = true;
              }
            } else if (lt === 'l') {
              if (sps.some((sp) => distinctVertexCount(sp.points) >= 2 && polylineLength(sp.points) >= 4)) {
                hasAdditionalDepth = true;
              }
            }
          }

          if (pShades.size >= 2) hasAdditionalDepth = true;
          if (!hasQualifyingPrimaryP) {
            errs.push(`[Gate3][PRIMARY_POLY] ${stepId} ${code}: lacks qualifying t="p" polygon (>=4 vertices, w>=5, h>=5, area>=15px²)`);
          }
          if (!hasAdditionalDepth) {
            errs.push(`[Gate3][DEPTH_LAYER] ${stepId} ${code}: lacks secondary plane shade, t="h" recess (>=3 verts), or t="l" seam (>=4px)`);
          }

          if (pSubpaths.length > 0) {
            const hashes = computePartSilhouetteHashes(pSubpaths);
            stepHashes.push({ code, ...hashes });

            if (!globalContourUses.has(hashes.primaryContourHash)) {
              globalContourUses.set(hashes.primaryContourHash, { sections: new Set(), parts: new Set() });
            }
            const gEntry = globalContourUses.get(hashes.primaryContourHash);
            gEntry.sections.add(secNum);
            gEntry.parts.add(`${stepId}:${code}`);
          }
        }

        for (const expCode of expectedParts.keys()) {
          if (!seenCodes.has(expCode)) {
            errs.push(`[Gate2][MISSING_PART] ${stepId}: missing kit.json part "${expCode}"`);
          }
        }

        // Intra-step anti-cloning check:
        // 1) Exact normalized 20x20 full silhouette hash match
        // 2) Normalized primary contour hash OR 32-pt arc-length cyclicContourRMS < 0.035
        //    - Complex contours (>=6 vertices): unbounded AR (blocks 2.5x+ stretch + dummy triangles)
        //    - Simple 4-5 vertex polygons: |ln(arA / arB)| < 0.20
        for (let i = 0; i < stepHashes.length; i++) {
          for (let j = i + 1; j < stepHashes.length; j++) {
            const a = stepHashes[i];
            const b = stepHashes[j];
            const isComplex = Math.min(a.primaryRingVertices || 0, b.primaryRingVertices || 0) >= 6;
            const arDiff = Math.abs(Math.log(Math.max(1e-3, a.primaryAr) / Math.max(1e-3, b.primaryAr)));
            const arMatches = isComplex || arDiff < 0.20;
            const rms = cyclicContourRMS(a.resampledPrimary, b.resampledPrimary);
            if (a.silhouetteHash && a.silhouetteHash === b.silhouetteHash) {
              errs.push(`[Gate3][CLONED_SILHOUETTE] ${stepId}: parts ${a.code} and ${b.code} have identical normalized 20x20 full silhouette`);
            } else if (
              arMatches &&
              ((a.primaryContourHash && a.primaryContourHash === b.primaryContourHash) || rms < 0.035)
            ) {
              errs.push(
                `[Gate3][CLONED_PRIMARY_CONTOUR] ${stepId}: parts ${a.code} and ${b.code} share cloned normalized primary contour (rms=${rms.toFixed(4)}, ar=${a.primaryAr.toFixed(2)} vs ${b.primaryAr.toFixed(2)})`
              );
            }
          }
        }
      }

      // Gate 2 Pairwise Authored UI AABB Overlap Check (strict 0.0 px² BEFORE runtime auto-nudge)
      for (let i = 0; i < authoredUiBoxes.length; i++) {
        for (let j = i + 1; j < authoredUiBoxes.length; j++) {
          const a = authoredUiBoxes[i];
          const b = authoredUiBoxes[j];
          const ox = Math.min(a.x2, b.x2) - Math.max(a.x, b.x);
          const oy = Math.min(a.y2, b.y2) - Math.max(a.y, b.y);
          if (ox > 0 && oy > 0) {
            errs.push(`[Gate2][AUTHORED_UI_OVERLAP] ${stepId}: authored ${a.kind} [${a.x.toFixed(1)},${a.y.toFixed(1)}..${a.x2.toFixed(1)},${a.y2.toFixed(1)}] overlaps ${b.kind} [${b.x.toFixed(1)},${b.y.toFixed(1)}..${b.x2.toFixed(1)},${b.y2.toFixed(1)}] by ${(ox * oy).toFixed(2)} px²`);
          }
        }
      }
      for (const tb of authoredBatchTrapBoxes) {
        for (const ub of authoredUiBoxes) {
          if (ub.kind.startsWith('decal:')) continue;
          const ox = Math.min(tb.x2, ub.x2) - Math.max(tb.x, ub.x);
          const oy = Math.min(tb.y2, ub.y2) - Math.max(tb.y, ub.y);
          if (ox > 0 && oy > 0) {
            errs.push(`[Gate2][AUTHORED_UI_OVERLAP] ${stepId}: authored ${tb.kind} overlaps ${ub.kind} by ${(ox * oy).toFixed(2)} px²`);
          }
        }
      }

      mergedSteps[stepId] = entry;
    }
  }

  // Cross-step global clipart spam check (--all / --strict-all)
  if (runAll && sectionNums.length >= 3) {
    for (const [hash, usage] of globalContourUses.entries()) {
      if (usage.parts.size >= 6 && usage.sections.size >= 3) {
        errs.push(
          `[Gate3][GLOBAL_CLIPART_REUSE] Primary contour "${hash.slice(0, 48)}..." reused across ${usage.parts.size} parts in ${usage.sections.size} sections (${Array.from(usage.parts).slice(0, 8).join(', ')})`
        );
      }
    }
  }

  // Strict-all completeness check
  if (strictAll) {
    const stepCount = Object.keys(mergedSteps).length;
    if (sectionNums.length !== 12) {
      errs.push(`[Gate1][STRICT_ALL] Expected 12 sections, found ${sectionNums.length}`);
    }
    if (stepCount !== 96) {
      errs.push(`[Gate1][STRICT_ALL] Expected 96 steps, found ${stepCount}`);
    }
    if (totalPartsValidated !== totalKitTuples) {
      errs.push(`[Gate2][STRICT_ALL] Expected ${totalKitTuples} part tuples, found ${totalPartsValidated}`);
    }
    if (totalPiecesValidated !== totalKitPieces) {
      errs.push(`[Gate2][STRICT_ALL] Expected ${totalKitPieces} pieces, found ${totalPiecesValidated}`);
    }
  }

  // Order bundle steps deterministically by kit.json order
  const orderedSteps = {};
  for (const sid of kitStepOrder) {
    if (Object.prototype.hasOwnProperty.call(mergedSteps, sid)) {
      orderedSteps[sid] = mergedSteps[sid];
    }
  }

  const bundle = {
    schemaVersion: '1.0',
    kitId: 'rx93-nu-verka',
    viewBox: '0 0 680 270',
    steps: orderedSteps,
  };

  // GATE 4, 5, 6: Live render audit across 3 decal modes x 2 showFooterPills
  const stepIdsToRender = Object.keys(orderedSteps);
  const allRenderedSvgs = [];
  let maxOverlapPx2 = 0;

  registerKit2DArtwork('rx93-nu-verka', bundle);
  try {
    const globalDefsIds = new Set();

    for (const stepId of stepIdsToRender) {
      const { step: kitStep } = kitStepMap.get(stepId);
      const isPureCombine = PURE_COMBINE_STEPS.has(stepId) || kitStep.parts.length === 0;

      for (const decalMode of ['step', 'none', 'batch_end']) {
        for (const showFooterPills of [false, true]) {
          const svg = render2DAssemblyDiagramSVG(kitStep, kit.runners, {
            kitId: 'rx93-nu-verka',
            decalMode,
            showFooterPills,
            brandBadge: "FARMER'S CREATION 2D BLUEPRINT",
            stepDecalOverlays: kit.stepDecalOverlays,
            stepDecalNotes: kit.stepDecalNotes,
            internalDecalTraps: kit.internalDecalTraps,
          });
          allRenderedSvgs.push({ stepId, decalMode, showFooterPills, svg });

          if (!svg.includes('viewBox="0 0 680 270"')) {
            errs.push(`[Gate4][VIEWBOX] ${stepId} (${decalMode}, footer=${showFooterPills}) missing viewBox="0 0 680 270"`);
          }
          if (/\bNaN\b|\bundefined\b|\[object Object\]/.test(svg)) {
            errs.push(`[Gate4][CORRUPT] ${stepId} (${decalMode}, footer=${showFooterPills}) contains NaN/undefined/[object Object]`);
          }
          if (!svg.includes('class="bp-crosshairs"')) {
            errs.push(`[Gate4][CROSSHAIRS] ${stepId} missing bp-crosshairs`);
          }

          // Canonical 12 --bp-* tokens only
          const bpVars = svg.match(/--bp-[a-z-]+/g) || [];
          for (const v of bpVars) {
            if (!CANONICAL_BP_TOKENS.has(v)) {
              errs.push(`[Gate4][BP_TOKEN] ${stepId}: non-canonical CSS variable "${v}"`);
            }
          }

          // Body checks after </defs>
          const bodyIdx = svg.indexOf('</defs>');
          const body = bodyIdx >= 0 ? svg.slice(bodyIdx + 7) : svg;

          // Zero rx="9|10|11"
          if (/\brx="(?:9|10|11)"/.test(body)) {
            errs.push(`[Gate4][RX_FORBIDDEN] ${stepId} (${decalMode}, footer=${showFooterPills}) contains forbidden rx="9|10|11"`);
          }

          // Check every <rect> for rx <= 6, and every <rect>/<path>/<polygon> for zero forbidden light-white fills
          const rectRe = /<rect\b([^>]*)\/?>/g;
          let rm;
          while ((rm = rectRe.exec(body)) !== null) {
            const attrs = rm[1];
            const rxM = attrs.match(/\brx="([+-]?\d+(?:\.\d+)?)"/);
            if (rxM && parseFloat(rxM[1]) > 6.001) {
              errs.push(`[Gate4][RECT_RX] ${stepId}: <rect rx="${rxM[1]}"> exceeds 6`);
            }
          }
          const shapeRe = /<(rect|path|polygon)\b([^>]*)\/?>/g;
          let sm;
          while ((sm = shapeRe.exec(body)) !== null) {
            const fillM = sm[2].match(/\bfill="([^"]+)"/);
            if (fillM && isForbiddenLightColorStr(fillM[1])) {
              errs.push(`[Gate4][FORBIDDEN_HEX] ${stepId}: <${sm[1]} fill="${fillM[1]}"> uses forbidden light/white color`);
            }
          }

          // Part callout bijection
          const callouts = [];
          const calloutRe = /<g class="bp-callout" data-part-code="([^"]+)">([\s\S]*?)<\/g>/g;
          let cm;
          while ((cm = calloutRe.exec(svg)) !== null) {
            callouts.push({ code: cm[1], inner: cm[2] });
          }

          if (isPureCombine) {
            if (callouts.length !== 0 || svg.includes('data-part-code=')) {
              errs.push(`[Gate4][PURE_COMBINE_SVG] ${stepId}: expected 0 callouts, got ${callouts.length}`);
            }
            if (!svg.includes('class="bp-module-tag"') || !svg.includes(`✓ HỢP THỂ ${stepId}`)) {
              errs.push(`[Gate4][PURE_COMBINE_TAG] ${stepId}: missing .bp-module-tag or ✓ HỢP THỂ ${stepId}`);
            }
          } else {
            const expCodes = kitStep.parts.map(([r, p, q]) => ({
              code: `${r}(${p})`,
              runner: r,
              part: String(p),
              qty: Number(q),
              color: kit.runners[r]?.color,
            }));
            if (callouts.length !== expCodes.length) {
              errs.push(`[Gate4][CALLOUT_COUNT] ${stepId} (${decalMode}, footer=${showFooterPills}): rendered ${callouts.length} callouts, expected ${expCodes.length}`);
            }
            const renderedMap = new Map(callouts.map((c) => [c.code, c.inner]));
            for (const exp of expCodes) {
              const inner = renderedMap.get(exp.code);
              if (!inner) {
                errs.push(`[Gate4][CALLOUT_MISSING] ${stepId}: missing rendered callout "${exp.code}"`);
                continue;
              }
              if (!inner.includes('<polyline points=')) {
                errs.push(`[Gate4][CALLOUT_LEADER] ${stepId} ${exp.code}: missing <polyline points=...>`);
              }
              if (!inner.includes('r="2"')) {
                errs.push(`[Gate4][CALLOUT_DOT] ${stepId} ${exp.code}: missing anchor dot r="2"`);
              }
              if (exp.color && !inner.includes(`r="3.8" fill="${exp.color}"`)) {
                errs.push(`[Gate4][CALLOUT_SWATCH] ${stepId} ${exp.code}: swatch mismatch (expected ${exp.color})`);
              }
              if (!inner.includes(`>${exp.part}</text>`)) {
                errs.push(`[Gate4][CALLOUT_TEXT] ${stepId} ${exp.code}: missing part text >${exp.part}</text>`);
              }
              if (exp.qty > 1 && !inner.includes(`>×${exp.qty}</text>`)) {
                errs.push(`[Gate4][CALLOUT_QTY] ${stepId} ${exp.code}: missing >×${exp.qty}</text>`);
              }
            }
          }

          // Decal mode semantics
          const decalCalloutCount = (svg.match(/class="svg-decal-callout/g) || []).length;
          if (decalMode === 'none') {
            if (decalCalloutCount !== 0) {
              errs.push(`[Gate4][DECAL_NONE] ${stepId}: decalMode=none emitted ${decalCalloutCount} decal callouts`);
            }
            if (stepId === '1-1' && /#181|data-internal-decal-warning/i.test(svg)) {
              errs.push(`[Gate4][DECAL_NONE_181] 1-1 decalMode=none leaked #181 warning`);
            }
          } else if (decalMode === 'batch_end') {
            if (stepId === '1-1') {
              if (!svg.includes('is-internal-warning') || !svg.includes('data-internal-decal-warning="181"')) {
                errs.push(`[Gate4][DECAL_BATCH_181] 1-1 decalMode=batch_end missing is-internal-warning 181`);
              }
            } else if (decalCalloutCount !== 0) {
              errs.push(`[Gate4][DECAL_BATCH] ${stepId}: decalMode=batch_end emitted unexpected decal callout`);
            }
          } else if (decalMode === 'step') {
            if (RX93_DECAL_STEPS.has(stepId) && decalCalloutCount === 0) {
              errs.push(`[Gate4][DECAL_STEP] ${stepId}: decalMode=step missing decal callout`);
            }
            if (!RX93_DECAL_STEPS.has(stepId) && decalCalloutCount !== 0) {
              errs.push(`[Gate4][DECAL_STEP_EXTRA] ${stepId}: non-decal step emitted ${decalCalloutCount} decal callouts`);
            }
            if (stepId === '1-1' && !showFooterPills) {
              const g5Part = (orderedSteps['1-1']?.parts || []).find((p) => p?.code === 'G5(6)');
              const m181 = svg.match(/<g class="svg-decal-callout"[^>]*data-decal-ids="181">([\s\S]*?)<\/g>/);
              if (g5Part && m181) {
                const g5Pts = [];
                for (const ly of g5Part.layers || []) {
                  try {
                    for (const sp of parseSvgPathSubpaths(ly.d)) g5Pts.push(sp.points);
                  } catch { /* already caught in Gate 3 */ }
                }
                const g5Bb = g5Pts.length ? computePointsBBox(g5Pts) : null;
                const c181 = m181[1].match(/<circle cx="([0-9.]+)" cy="([0-9.]+)" r="1\.9"/);
                if (!c181) {
                  errs.push(`[Gate4][DECAL_181_TARGET] 1-1 #181 missing target dot`);
                } else if (g5Bb) {
                  const tx = parseFloat(c181[1]);
                  const ty = parseFloat(c181[2]);
                  if (tx < g5Bb.minX - 2 || tx > g5Bb.maxX + 2 || ty < g5Bb.minY - 2 || ty > g5Bb.maxY + 2) {
                    errs.push(`[Gate4][DECAL_181_TARGET] 1-1 #181 target (${tx},${ty}) outside G5(6) bbox [${g5Bb.minX.toFixed(1)}..${g5Bb.maxX.toFixed(1)}, ${g5Bb.minY.toFixed(1)}..${g5Bb.maxY.toFixed(1)}]`);
                  }
                }
              }
            }
            if (stepId === '1-3') {
              const m179 = svg.match(/<g class="svg-decal-callout" data-decal-step="1-3" data-decal-ids="#179">([\s\S]*?)<\/g>/);
              const m180 = svg.match(/<g class="svg-decal-callout" data-decal-step="1-3" data-decal-ids="#180">([\s\S]*?)<\/g>/);
              if (!m179 || !m180) {
                errs.push(`[Gate4][DECAL_13] 1-3 missing #179 or #180 decal callout`);
              } else {
                const c179 = m179[1].match(/<circle cx="([0-9.]+)" cy="([0-9.]+)" r="2"/);
                if (!c179) {
                  errs.push(`[Gate4][DECAL_179_TARGET] 1-3 #179 missing target dot`);
                } else {
                  const tx = parseFloat(c179[1]);
                  const ty = parseFloat(c179[2]);
                  if (tx < 18 || tx > 78 || ty < 58 || ty > 134) {
                    errs.push(`[Gate4][DECAL_179_FRONT_INSET] 1-3 #179 target (${tx},${ty}) outside Front Head inset [18..78, 58..134]`);
                  }
                }
                const c180 = m180[1].match(/<circle cx="([0-9.]+)" cy="([0-9.]+)" r="2"/);
                if (!c180) {
                  errs.push(`[Gate4][DECAL_180_TARGET] 1-3 #180 missing target dot`);
                } else {
                  const tx = parseFloat(c180[1]);
                  const ty = parseFloat(c180[2]);
                  if (tx < 18 || tx > 78 || ty < 142 || ty > 224) {
                    errs.push(`[Gate4][DECAL_180_REAR_INSET] 1-3 #180 target (${tx},${ty}) outside Rear Head inset [18..78, 142..224]`);
                  }
                }
              }
            }
          }

          // Exact 0.0 px² pairwise AABB overlap check
          const boxes = extractSemanticUiBoxes(svg);
          for (const b of boxes) {
            if (b.x < 4 || b.x2 > 676 || b.y < 38 || b.y2 > 266) {
              errs.push(`[Gate4][UI_BOUNDS] ${stepId} (${decalMode}, footer=${showFooterPills}) ${b.kind} out of bounds: [${b.x},${b.y}..${b.x2},${b.y2}]`);
            }
            if (showFooterPills && b.y < 234 && b.y2 > 233.5) {
              errs.push(`[Gate4][FOOTER_CLIP] ${stepId} (${decalMode}) ${b.kind} clips footer (y2=${b.y2.toFixed(1)} > 233.5)`);
            }
          }
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              const a = boxes[i];
              const b = boxes[j];
              const ox = Math.min(a.x2, b.x2) - Math.max(a.x, b.x);
              const oy = Math.min(a.y2, b.y2) - Math.max(a.y, b.y);
              if (ox > 0 && oy > 0) {
                const area = ox * oy;
                if (area > maxOverlapPx2) maxOverlapPx2 = area;
                errs.push(`[Gate4][AABB_OVERLAP] ${stepId} (${decalMode}, footer=${showFooterPills}): ${a.kind} [${a.x},${a.y}..${a.x2},${a.y2}] overlaps ${b.kind} [${b.x},${b.y}..${b.x2},${b.y2}] by ${area.toFixed(2)} px²`);
              }
            }
          }

          // Global <defs> ID uniqueness across all 3N non-footer renders
          if (!showFooterPills) {
            const defsM = svg.match(/<defs>([\s\S]*?)<\/defs>/);
            if (defsM) {
              const idRe = /\bid="([^"]+)"/g;
              let im;
              while ((im = idRe.exec(defsM[1])) !== null) {
                if (globalDefsIds.has(im[1])) {
                  errs.push(`[Gate4][DUP_DEFS_ID] Duplicate <defs> id "${im[1]}" on ${stepId} (${decalMode})`);
                }
                globalDefsIds.add(im[1]);
              }
            }
          }
        }
      }

      // Gate 6: Minimal-vs-Full <g> byte identity (decalMode: 'none')
      const minSvg = render2DAssemblyDiagramSVG(
        { step: kitStep.step, parts: kitStep.parts, title: kitStep.title },
        kit.runners,
        { kitId: 'rx93-nu-verka', decalMode: 'none' }
      );
      const fullSvg = render2DAssemblyDiagramSVG(
        kitStep,
        kit.runners,
        { kitId: 'rx93-nu-verka', decalMode: 'none' }
      );
      const extractSceneG = (s) => {
        const marker = '<!-- 2D Isometric Exploded Illustration -->';
        const idx = s.indexOf(marker);
        return idx >= 0 ? s.slice(idx).replace(/asm_[a-z_0-9]+/g, 'UID') : s;
      };
      if (extractSceneG(minSvg) !== extractSceneG(fullSvg)) {
        errs.push(`[Gate6][MIN_FULL_MISMATCH] ${stepId}: minimal {step,parts,title} <g> differs from full kit.json step`);
      }
    }
  } finally {
    registerKit2DArtwork('rx93-nu-verka', null);
  }

  // Gate 5: Strict Python xml.etree.ElementTree.fromstring across ALL 6N SVGs
  let xmlChecked = 0;
  if (allRenderedSvgs.length > 0) {
    const pyPayload = JSON.stringify(allRenderedSvgs.map((r) => [r.stepId, r.decalMode, r.showFooterPills, r.svg]));
    const pyRes = spawnSync(
      'python3',
      [
        '-c',
        `import json, sys, xml.etree.ElementTree as ET
items = json.loads(sys.stdin.read())
bad = []
for sid, dm, fp, svg in items:
    try:
        ET.fromstring(svg)
    except Exception as e:
        bad.append(f"{sid}({dm},footer={fp}): {e}")
if bad:
    print("XML_FAIL:" + "; ".join(bad[:10]))
    sys.exit(2)
print(f"XML_OK:{len(items)}")`,
      ],
      { input: pyPayload, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
    );
    const outStr = (pyRes.stdout || '').trim();
    if (pyRes.status !== 0 || !outStr.startsWith('XML_OK:')) {
      errs.push(`[Gate5][XML_PARSE] Python ElementTree failed: ${outStr || pyRes.stderr}`);
    } else {
      xmlChecked = parseInt(outStr.split(':')[1], 10);
    }
  }

  // Gate 7: Atomic bundle compilation (only if 0 errors and !checkOnly)
  const serialized = JSON.stringify(bundle);
  const rawBytes = Buffer.byteLength(serialized, 'utf8');
  const gzipBytes = zlib.gzipSync(serialized, { level: 9 }).length;

  if (errs.length === 0 && !checkOnly) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const tmpPath = `${outPath}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, outPath);
  }

  const report = {
    ok: errs.length === 0,
    sections: sectionNums.map((n) => `sec${String(n).padStart(2, '0')}`),
    steps: stepIdsToRender.length,
    parts: totalPartsValidated,
    pieces: totalPiecesValidated,
    avgLayersPerPart: totalPartsValidated > 0 ? Number((totalLayers / totalPartsValidated).toFixed(2)) : 0,
    rawBytes,
    gzipBytes,
    xmlChecked,
    maxOverlapPx2: Number(maxOverlapPx2.toFixed(3)),
    written: errs.length === 0 && !checkOnly ? outPath : null,
    errors: errs,
    warnings,
  };

  if (options.jsonReport) {
    fs.mkdirSync(path.dirname(options.jsonReport), { recursive: true });
    fs.writeFileSync(options.jsonReport, JSON.stringify(report, null, 2), 'utf8');
  }

  return report;
}

// ---------------------------------------------------------------------------
// CLI Entrypoint
// ---------------------------------------------------------------------------
if (import.meta.main) {
  const args = process.argv.slice(2);
  const opts = { sections: [], all: false, strictAll: false, checkOnly: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--section' && args[i + 1]) {
      for (const tok of args[++i].split(',')) if (tok.trim()) opts.sections.push(tok.trim());
    } else if (a === '--all') {
      opts.all = true;
    } else if (a === '--strict-all') {
      opts.strictAll = true;
    } else if (a === '--check-only') {
      opts.checkOnly = true;
    } else if (a === '--dir' && args[i + 1]) {
      opts.dir = path.resolve(args[++i]);
    } else if (a === '--kit' && args[i + 1]) {
      opts.kit = path.resolve(args[++i]);
    } else if (a === '--out' && args[i + 1]) {
      opts.out = path.resolve(args[++i]);
    } else if (a === '--json-report' && args[i + 1]) {
      opts.jsonReport = path.resolve(args[++i]);
    } else {
      console.error(`Unknown argument: ${a}`);
      process.exit(2);
    }
  }

  const report = validateAndCompileDiagrams(opts);
  if (report.ok) {
    console.log(
      `[2D-CAD-BUILD] PASS sections=${report.sections.join(',')} steps=${report.steps} parts=${report.parts} pieces=${report.pieces} avgLayers=${report.avgLayersPerPart} rawBytes=${report.rawBytes} gzipBytes=${report.gzipBytes} xmlChecked=${report.xmlChecked} maxOverlapPx2=${report.maxOverlapPx2}${report.written ? ` out=${report.written}` : ' (check-only)'}`
    );
    process.exit(0);
  } else {
    console.error(`[2D-CAD-BUILD] FAIL (${report.errors.length} error(s)):`);
    for (const e of report.errors.slice(0, 40)) {
      console.error(`  - ${e}`);
    }
    if (report.errors.length > 40) {
      console.error(`  ... and ${report.errors.length - 40} more error(s)`);
    }
    process.exit(1);
  }
}
