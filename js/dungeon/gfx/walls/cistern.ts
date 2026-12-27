/* d6: the water stood here for a hundred years. Three tide lines on every stone (rows 82, 86 and 91, where the valves leave it), round cutwaters between the arches, a corbel table
   under the vault. No two bays alike; the landmark is the lion's head over the middle one, that fed the cistern, and the depth gauge beside it. */
import { BONE_D, HOLE, INK, IRON, MORTAR, WOOD, deep, hash, lay, mod, px, toward, type Bay, type RGB, type Wall } from '../paint.ts';
import { chips, gouge } from './bell.ts';

const SCALE: RGB = [108, 122, 118], ALGAE: RGB = [34, 68, 60], SILT: RGB = [40, 48, 46], RUST: RGB = [84, 56, 48], MANE: RGB = [88, 108, 110];
/** px above the floor where the water stood */
const TIDE = [176, 112, 32];
/* by bay from 3: grille, sluice, plain (the bell went through it), walled up, grille, the lion's mouth (under the cool shaft, clear of pillars), fallen, sluice */
const KIND = [1, 2, 0, 5, 1, 3, 4, 2];
const kindOf = (i: number): number => i >= 3 && i <= 10 ? KIND[i - 3] : (hash(i, 5) * 6) | 0;

/** tide lines, what grows under them, what settled */
function wet(x: number, y: number, k: Bay, metal = false): void {
  const up = k.fl - y;
  if (up < TIDE[0]) toward(ALGAE, up < TIDE[2] ? (metal ? 0.18 : 0.34) : up < TIDE[1] ? (metal ? 0.14 : 0.24) : (metal ? 0.08 : 0.13));
  for (let n = 0; n < 3; n++) {
    const e = up - TIDE[n] + ((hash(x >> 3, n, 61) * 3) | 0);
    if (metal) {
      if (e >= 0 && e < 2 && hash(x >> 1, n, 63) > 0.45) toward(SCALE, 0.32);
    } else if (e >= 0 && e < 3) {
      toward(SCALE, e === 2 ? 0.62 : 0.4); px.ny = e === 2 ? -0.55 : px.ny;
    } else if (e < 0 && e > -5 - hash(x >> 1, n, 62) * 18 && hash(x >> 1, n, 63) > 0.72) {
      toward(SCALE, 0.22);
    }
  }
  /* subtle submerged mineral streaking & silt shelves so deep water reads textured, not flat */
  if (up < TIDE[1] && !metal) {
    const seam = hash(x >> 4, nRow(y), 79);
    if (seam > 0.84) px.ao *= 0.86;
    if (hash(x >> 2, 80) > 0.82 && up < 88 + hash(x >> 2, 81) * 28) toward(ALGAE, 0.22);
  }
  if (up < 22 + hash(x >> 3, 64) * 10 + hash(x >> 5, 65) * 14) {
    toward(SILT, metal ? 0.38 : 0.68);
    px.nx = metal ? px.nx : (hash(x >> 3, y >> 2, 66) - 0.5) * 0.4;
    px.ny = hash(x >> 2, y >> 1, 66) > 0.68 ? -0.6 : px.ny * 0.3;
  }
}
const nRow = (y: number): number => y >> 3;
/** the lion's head spout: carved stone relief with layered mane, heavy brow, broad snout and open bronze-stained mouth */
function lion(u: number, v: number): boolean {
  const a = Math.abs(u), r = Math.hypot(u, v), ang = Math.atan2(v, u);
  const maneLobe = Math.abs(mod(ang * 10 / 6.2832 + 0.5, 1) - 0.5), innerLobe = Math.abs(mod(ang * 14 / 6.2832, 1) - 0.5);
  if (r > 32 - maneLobe * 8) return false;
  if (r > 21) {
    /* outer carved mane locks radiating around the head */
    lay(MANE, u / 34 + (maneLobe < 0.2 ? 0.2 : -0.2), v / 34, maneLobe > 0.38 ? 0.52 : r > 28 ? 0.78 : 0.94);
    if (r < 24 && innerLobe > 0.34) px.ao *= 0.68;
    return true;
  }
  const face = Math.hypot(u * 1.08, v - 1);
  if (face > 20) { lay(MORTAR, 0, 0, 0.66); return true; }
  /* open spout mouth with stone fangs & bronze stain inside */
  if (v > 7 && v < 17 && a < 8 - Math.max(0, v - 13) * 1.3) {
    if (v < 10 && a > 3 && a < 7 && mod(u, 3) < 2) { lay(BONE_D, 0, 0.3, 0.85); return true; }
    if (v > 12 && a < 5) { lay(INK, 0, 0, 0.5); return true; }
    lay(HOLE, 0, 0.4, 0.58); if (a < 4) toward(RUST, 0.35); return true;
  }
  /* round stone ears tucked into the mane */
  if (v > -17 && v < -9 && a > 10 && a < 16) { lay(MANE, u / 20, -0.5, v > -13 && a < 14 ? 0.58 : 0.92); return true; }
  /* brow ridge & carved eye slits */
  if (v > -11 && v <= -7 && a > 2 && a < 13) { lay(SCALE, u / 22, -0.75, 0.95); return true; }
  if (v > -7 && v < -3 && a > 4 && a < 10) { lay(v === -6 ? MORTAR : HOLE, 0, 0.3, 0.58); return true; }
  /* broad nose bridge & cheekbones + nostrils */
  if (v > 1 && v < 5 && a > 2 && a < 6) { lay(HOLE, 0, 0, 0.62); return true; }
  if (a < 3 + (v > -1 && v < 6 ? 2.5 : 0) && v > -8 && v < 6) { lay(SCALE, u / 6, v > 3 ? 0.65 : -0.1, 0.95); return true; }
  if (v > 3 && v < 8 && a >= 5 && a < 11) { lay(MANE, u / 16, 0.4, 0.92); toward(SCALE, 0.42); return true; }
  lay(MANE, u / 22, v / 22, face > 17 ? 0.72 : 0.93); toward(SCALE, 0.28); return true;
}
/* what stands over the arches: the corbel table, the head, the wet trough beneath it */
function upper(x: number, y: number, u: number, k: Bay): boolean {
  const v = y - k.ce;
  if (kindOf(k.i) === 3) {
    if (lion(u, v - 86)) return true;
    /* carved vertical stone trough and dark wet algae trail descending from the lion's mouth */
    if (v > 102 && v < 304) {
      const a = Math.abs(u), dripW = 6 + (v > 130 ? Math.min(10, (v - 130) * 0.06) : 0) + hash(y >> 3, 67) * 3;
      if (a < 4 && v < 190) { lay(MORTAR, u / 5, 0, 0.7); toward(ALGAE, 0.55); return true; }
      if (a < dripW && v >= 104 && v < 190 && hash(x >> 1, y >> 2, 67) > 0.35) { toward(ALGAE, 0.48); px.ao *= 0.82; }
    }
  }
  if (v < 16) {
    const m = mod(x, 16) - 8, under = v > 5 && m * m + (v - 16) * (v - 16) < 60;
    if (v < 5) lay(k.tone.v, 0, v === 0 ? -0.7 : v === 4 ? 0.5 : 0, 0.9); else if (under) lay(HOLE, 0, 0, 0.6); else if (Math.abs(m) > 5 || v < 9) lay(k.tone.v, m > 0 ? -0.3 : 0.3, 0.3, 0.85); else lay(MORTAR, 0, 0, 0.8);
    return true;
  }
  return false;
}
export const wall: Wall = {
  tint: [46, 82, 96], k: 0.78, brick: [18, 8], bay: 12, half: 4.6, floor: 93, ceil: 74, spring: 0.5, radius: 1.05,
  inside(x, y, u, d, k) {
    if (upper(x, y, u, k)) return;
    if (gouge(x, y, k)) { wet(x, y, k); return; }
    const kind = kindOf(k.i), up = k.fl - y, a = Math.abs(u);
    if (kind === 1) {   /* a grille over the dark of a culvert */
      const bu = mod(u + 1, 13), bv = mod(up, 34), bar = bu < 3 || bv < 3;
      if (bar) { lay(IRON, bu < 3 ? (bu - 1) * 0.7 : 0, bv < 3 ? (bv - 1) * -0.6 : 0, 0.9); if (hash(x >> 1, y >> 2, 68) > 0.55) toward(RUST, 0.7); }
      else if (d < 9) deep(x, y, k); else lay(INK, 0, 0, 0.7);
      wet(x, y, k, bar); return;
    }
    if (kind === 2 && up < 150) {   /* a sluice gate: planks in an iron frame, its screw above */
      const m = mod(u + 45, 15);
      if (up > 100) { if (a < 4) { lay(IRON, u / 5, mod(up, 6) < 2 ? -0.7 : 0.3, 0.9); return; } if (up < 112 && a < 52) { lay(WOOD[1], 0, up > 108 ? -0.7 : 0.5, 0.9); wet(x, y, k); return; } }
      else if (a < 46) {
        const isIron = a > 41 || mod(up, 36) < 4;
        if (isIron) { lay(IRON, a > 41 ? (u < 0 ? -0.6 : 0.6) : 0, mod(up, 36) === 3 ? -0.6 : 0, 0.85); if (mod(x, 9) < 2 && mod(up, 36) > 0 && mod(up, 36) < 3) lay(BONE_D, 0, -0.5); else toward(RUST, hash(x >> 2, y >> 2, 69) * 0.7); }
        else if (up < 34 - hash((u + 45) / 15 | 0, 70) * 24 && m > 6) lay(HOLE, 0, 0, 0.55);   /* rotted through at the foot */
        else lay(WOOD[((u + 45) / 15 | 0) & 3], m === 1 ? -0.5 : m === 14 ? 0.5 : 0, 0, m === 0 ? 0.5 : 0.95);
        wet(x, y, k, isIron); return;
      }
    }
    if (kind === 4) {   /* the arch gave way: its stones in a heap, the earth behind, roots */
      const top = 118 - a * 0.9 - u * 0.25 + hash(x >> 3, 71) * 14, ru = mod(u + ((y >> 4 & 1) * 9), 17), rv = y & 15;
      if (up < top) { const q = hash((x + (y >> 4 & 1) * 9) / 17 | 0, y >> 4, 72); if (ru < 2 || rv < 2) lay(MORTAR, 0, 0, 0.6); else lay(k.tone.stone[(q * 4) | 0], ru < 5 ? -0.6 : ru > 12 ? 0.6 : (q - 0.5), rv < 5 ? -0.75 : rv > 12 ? 0.5 : 0, 0.95); wet(x, y, k); return; }
      if (up > 130) { const w = u - 10 - Math.sin(y / 11) * 6; if ((w > 0 && w < 3) || (w > -22 && w < -20 && up > 158)) { lay(WOOD[2], 0, 0, 0.8); return; } if (hash(x >> 3, y >> 3, 73) > 0.5) { lay(HOLE, hash(x >> 2, y >> 2, 74) - 0.5, -0.4, 0.8); toward(SILT, 0.6); return; } }
    }
    if (kind === 5 && a < 58) {   /* bricked up with smaller stone, one drain left in it (skip drain when hidden behind bay 6's rock pillar) */
      const dr = k.i === 6 ? 999 : Math.hypot(u, up - 196);
      if (dr < 9) { lay(dr < 6 ? INK : k.tone.v, u / 11, (up - 196) / -11, dr < 6 ? 0.5 : 0.95); return; }
      const row = up >> 3, m = mod(u + (row & 1) * 7, 14), n = up & 7;
      if (m === 0 || n === 0) lay(MORTAR, 0, 0, 0.75); else lay(k.tone.stone[(hash((u + (row & 1) * 7 + 70) / 14 | 0, row, 75) * 4) | 0], m === 1 ? -0.4 : 0, n === 7 ? -0.6 : 0, 0.92);
      if (dr < 66 && up < 188 && a < 4 + hash(y >> 3, 76) * 5) { toward(ALGAE, 0.6); px.ao *= 0.8; }
      wet(x, y, k); return;
    }
    deep(x, y, k); chips(x, y);
    if (kind === 3 && up > 24 && up < 194) {
      /* subtle recessed spout channel behind the lion bay leading straight down to the water */
      const a = Math.abs(u);
      if (a < 10 && up > 32 && up < 188) {
        if (a > 7) { lay(k.tone.v, u < 0 ? 0.55 : -0.55, 0, 0.85); }
        else { toward(ALGAE, 0.45); px.ao *= 0.78; }
      }
    }
    wet(x, y, k);
  },
  outside(x, y, u, _d, k) {
    if (upper(x, y, u, k)) return;
    if (gouge(x, y, k)) { wet(x, y, k); return; }
    chips(x, y);
    const q = 96 - Math.abs(u), side = u > 0 ? -q : q, cap = y - k.spring;
    if (q < 13 && cap > -30) {   /* the cutwater */
      if (cap < -20) lay(k.tone.v, side / 16, cap < -27 ? -0.7 : 0.4, 0.95);
      else if (q < 10) lay(k.tone.v, side / 10, 0, mod(y, 27) === 0 ? 0.55 : 0.92);
      else px.ao *= 0.68;
    }
    if (Math.abs(x - 1344) < 4 && y > k.fl - 216 && y < k.fl - 14) { const up = k.fl - y, m = mod(up, 16), major = mod(up, 64) < 16; lay(x < 1344 - 2 ? IRON : WOOD[0], x < 1342 ? -0.6 : 0.3, 0, 0.95); if (m < 2 && x >= (major ? 1340 : 1344)) lay(BONE_D, 0, -0.5); }   /* the gauge */
    wet(x, y, k);
    if (y > k.ce + 16 && y < k.ce + 40 + hash(x >> 2, 77) * 90 && hash(x >> 2, 78) > 0.86) px.ao *= 0.66;
  }
};
