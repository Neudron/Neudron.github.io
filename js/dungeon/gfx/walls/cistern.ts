/* d6: the water stood here for a hundred years. Three tide lines on every stone (rows 82, 86 and 91, where the valves leave it), round cutwaters between the arches, a corbel table
   under the vault. No two bays alike; the landmark is the lion's head over the middle one, that fed the cistern, and the depth gauge beside it. */
import { BONE_D, HOLE, INK, IRON, MORTAR, WOOD, deep, hash, lay, mod, px, toward, type Bay, type RGB, type Wall } from '../paint.ts';
import { chips, gouge } from './bell.ts';

const SCALE: RGB = [86, 100, 98], ALGAE: RGB = [24, 52, 48], SILT: RGB = [24, 34, 36], SUB_DEEP: RGB = [16, 28, 38], SUB_MID: RGB = [28, 44, 54], RUST: RGB = [68, 48, 44], MANE: RGB = [72, 90, 96];
/** px above the floor where the water stood */
const TIDE = [176, 112, 32];
/* by bay from 3: plain, grille (half behind a pillar), plain (the bell went through it), walled up, sluice, the lion's mouth (under the cool shaft, clear of pillars), fallen, sluice */
const KIND = [0, 1, 0, 5, 2, 3, 4, 2];
const kindOf = (i: number): number => i >= 3 && i <= 10 ? KIND[i - 3] : (hash(i, 5) * 6) | 0;

/** tide lines, what grows under them, what settled; cools and darkens everything submerged below the waterline */
function wet(x: number, y: number, k: Bay, metal = false): void {
  const up = k.fl - y;
  if (up < TIDE[0]) {
    const depth = Math.min(1, (TIDE[0] - up) / TIDE[0]);
    /* cool/submerge stone, wood, bone and iron below W82 waterline so nothing warm or fiery glows underwater */
    toward(depth > 0.45 ? SUB_DEEP : SUB_MID, metal ? 0.28 + depth * 0.34 : 0.24 + depth * 0.36);
    toward(ALGAE, up < TIDE[2] ? (metal ? 0.22 : 0.38) : up < TIDE[1] ? (metal ? 0.16 : 0.28) : (metal ? 0.10 : 0.18));
    /* clamp warm red excess underwater so rust/wood never looks lit or flame-tinted */
    if (px.r > px.b * 0.92) px.r = px.b * 0.92;
    px.ao *= metal ? (0.86 - depth * 0.26) : (0.84 - depth * 0.28);
  }
  for (let n = 0; n < 3; n++) {
    const e = up - TIDE[n] + ((hash(x >> 3, n, 61) * 3) | 0);
    if (metal) {
      if (e >= 0 && e < 2 && hash(x >> 1, n, 63) > 0.5) toward(SCALE, n === 0 ? 0.28 : 0.18);
    } else if (e >= 0 && e < 3) {
      toward(SCALE, n === 0 ? (e === 2 ? 0.46 : 0.28) : (e === 2 ? 0.26 : 0.16));
      px.ny = e === 2 ? -0.5 : px.ny;
    } else if (e < 0 && e > -5 - hash(x >> 1, n, 62) * 16 && hash(x >> 1, n, 63) > 0.76) {
      toward(SCALE, n === 0 ? 0.18 : 0.11);
    }
  }
  /* subtle submerged mineral streaking & silt shelves so deep water reads textured, not flat */
  if (up < TIDE[1] && !metal) {
    const seam = hash(x >> 4, nRow(y), 79);
    if (seam > 0.84) px.ao *= 0.84;
    if (hash(x >> 2, 80) > 0.82 && up < 88 + hash(x >> 2, 81) * 28) toward(ALGAE, 0.24);
  }
  if (up < 22 + hash(x >> 3, 64) * 10 + hash(x >> 5, 65) * 14) {
    toward(SILT, metal ? 0.46 : 0.72);
    px.nx = metal ? px.nx : (hash(x >> 3, y >> 2, 66) - 0.5) * 0.4;
    px.ny = hash(x >> 2, y >> 1, 66) > 0.68 ? -0.55 : px.ny * 0.3;
  }
}
const nRow = (y: number): number => y >> 3;
/** weathered gothic gargoyle/lion spout set in an angular keystone escutcheon: heavy furrowed brow, sunken shadowed sockets, fluted snout and iron-lined spout pipe */
function lion(u: number, v: number): boolean {
  const a = Math.abs(u);
  /* angular carved stone escutcheon shield (narrower, taller, gothic crest — not a round sun disc) */
  const maxW = v < -18 ? 14 + (v + 28) * 1.1 : v < 6 ? 25 - Math.abs(v + 6) * 0.18 : 23 - (v - 6) * 0.85;
  if (v < -28 || v > 25 || a > maxW) return false;
  /* chamfered stone frame & side mane locks swept downward and back */
  const rim = maxW - a;
  if (rim < 3 || v < -25 || v > 21) {
    const chip = hash((u + 40) >> 2, (v + 40) >> 2, 65) > 0.84;
    lay(chip ? MORTAR : MANE, u < 0 ? -0.55 : 0.55, v < -24 ? -0.7 : v > 20 ? 0.6 : 0.1, chip ? 0.56 : 0.78);
    if (v > 6 && hash((u + 30) >> 1, 66) > 0.55) toward(ALGAE, 0.34);
    return true;
  }
  /* swept carved stone mane locks (staggered diagonal ridges, no uniform vertical comb stripes) */
  if (a > 13 || v < -15) {
    const diag = v < -15 ? Math.round(a * 0.65 - (v + 20) * 0.45) : Math.round(a * 0.75 - Math.max(0, v) * 0.4);
    const lock = mod(diag + ((hash(a >> 2, 68) * 2) | 0), 6);
    const groove = lock === 0 && (v < -18 || a > 15) && hash((u + 30) >> 1, (v + 30) >> 2, 69) > 0.2;
    lay(groove ? MORTAR : lock === 1 ? SCALE : MANE, u < 0 ? -0.5 : 0.5, groove ? 0.45 : -0.25, groove ? 0.56 : 0.84);
    if (v > -6 && hash((u + 50) >> 2, (v + 40) >> 2, 67) > 0.64) toward(ALGAE, 0.28);
    return true;
  }
  /* recessed carved gothic arched spout mouth under heavy overhanging upper lip */
  const mouthW = v < 11 ? 7 : 6.5 - Math.max(0, v - 14) * 0.9;
  if (v >= 8 && v <= 19 && a < mouthW) {
    const inArch = v >= 10 && Math.hypot(u * 1.1, (v - 13.5) * 1.15) < 4.5;
    if (inArch) { lay(INK, 0, 0.35, 0.38); return true; }
    if (v < 11 && (a === 4 || a === 5)) { lay(SCALE, 0, 0.4, 0.72); return true; }   /* worn stone fangs */
    if (v >= 9 && Math.hypot(u, v - 13.5) < 6.2) { lay(IRON, u / 8, (v - 13) / 8, 0.64); toward(ALGAE, 0.34); return true; }
    lay(HOLE, 0, 0.4, 0.5); return true;
  }
  /* overhanging heavy upper lip & snout cheeks framing the spout */
  if (v >= 5 && v < 8 && a < 11) {
    lay(v === 5 ? SCALE : MANE, u / 16, v === 5 ? -0.6 : 0.65, v === 7 ? 0.52 : 0.88);
    return true;
  }
  /* V-furrowed gothic brow ridge sloping sharply downward to the nose bridge */
  const browY = -12 + Math.max(0, 8 - a) * 0.68;
  if (v >= browY - 3 && v <= browY + 1 && a < 13) {
    lay(v < browY ? SCALE : MANE, u / 18, v < browY ? -0.82 : 0.5, v > browY ? 0.62 : 0.92);
    return true;
  }
  /* deeply sunken shadowed eye slits tucked tightly beneath the brow */
  if (v > browY + 1 && v <= browY + 4 && a >= 3 && a <= 9) {
    lay(v === browY + 2 ? INK : HOLE, u < 0 ? 0.3 : -0.3, 0.55, v === browY + 2 ? 0.42 : 0.54);
    return true;
  }
  /* broad sculpted nose bridge and flared leonine muzzle with shadowed nostril creases */
  if (v > browY + 1 && v < 5) {
    const snoutHW = v < -2 ? 3.4 : 3.4 + (v + 2) * 0.95;
    if (a < snoutHW) {
      if (v === 3 && (a >= 3 && a <= 5)) { lay(HOLE, 0, 0.45, 0.48); return true; }   /* thin nostril slits */
      const ridge = a < 1.8;
      lay(ridge ? SCALE : MANE, u / (snoutHW + 1), v > 3 ? 0.65 : -0.25, ridge ? 0.92 : 0.82);
      return true;
    }
    const tear = a === 7;
    lay(MANE, u < 0 ? -0.65 : 0.65, 0.25, tear ? 0.62 : 0.78);
    if (tear) toward(ALGAE, 0.4);
    return true;
  }
  /* recessed stone cheek/chin backing inside frame */
  lay(MORTAR, u / 18, v / 22, v > 15 ? 0.52 : 0.66);
  if (v > 14 && a < 8) toward(ALGAE, 0.4);
  return true;
}
/* what stands over the arches: the corbel table, the head, the wet trough beneath it */
function upper(x: number, y: number, u: number, k: Bay): boolean {
  const v = y - k.ce;
  if (kindOf(k.i) === 3) {
    if (lion(u, v - 86)) { wet(x, y, k); return true; }
    /* carved vertical stone trough and dark wet algae trail descending from the gargoyle mouth */
    if (v > 106 && v < 304) {
      const a = Math.abs(u), dripW = 6 + (v > 130 ? Math.min(10, (v - 130) * 0.06) : 0) + hash(y >> 3, 67) * 3;
      if (a < 4 && v < 190) { lay(MORTAR, u / 5, 0, 0.66); toward(ALGAE, 0.55); wet(x, y, k); return true; }
      if (a < dripW && v >= 106 && v < 190 && hash(x >> 1, y >> 2, 67) > 0.35) { toward(ALGAE, 0.48); px.ao *= 0.8; }
    }
  }
  if (v < 8) {
    lay(k.tone.v, 0, v === 0 ? -0.7 : v === 7 ? 0.6 : 0, v === 7 ? 0.72 : 0.9);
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
      if (up > 100) { if (a < 4) { lay(IRON, u / 5, mod(up, 6) < 2 ? -0.7 : 0.3, 0.9); wet(x, y, k, true); return; } if (up < 112 && a < 52) { lay(WOOD[1], 0, up > 108 ? -0.7 : 0.5, 0.9); wet(x, y, k); return; } }
      else if (a < 46) {
        const isIron = a > 41 || mod(up, 36) < 4;
        if (isIron) { lay(IRON, a > 41 ? (u < 0 ? -0.6 : 0.6) : 0, mod(up, 36) === 3 ? -0.6 : 0, 0.85); if (mod(x, 9) < 2 && mod(up, 36) > 0 && mod(up, 36) < 3) lay(BONE_D, 0, -0.5); else toward(RUST, hash(x >> 2, y >> 2, 69) * 0.5); }
        else if (up < 34 - hash((u + 45) / 15 | 0, 70) * 24 && m > 6) lay(HOLE, 0, 0, 0.55);   /* rotted through at the foot */
        else lay(WOOD[((u + 45) / 15 | 0) & 3], m === 1 ? -0.5 : m === 14 ? 0.5 : 0, 0, m === 0 ? 0.5 : 0.95);
        wet(x, y, k, isIron); return;
      }
    }
    if (kind === 4) {   /* the arch gave way: its stones in a heap, the earth behind, roots */
      const top = 118 - a * 0.9 - u * 0.25 + hash(x >> 3, 71) * 14, ru = mod(u + ((y >> 4 & 1) * 9), 17), rv = y & 15;
      if (up < top) { const q = hash((x + (y >> 4 & 1) * 9) / 17 | 0, y >> 4, 72); if (ru < 2 || rv < 2) lay(MORTAR, 0, 0, 0.6); else lay(k.tone.stone[(q * 4) | 0], ru < 5 ? -0.6 : ru > 12 ? 0.6 : (q - 0.5), rv < 5 ? -0.75 : rv > 12 ? 0.5 : 0, 0.95); wet(x, y, k); return; }
      if (up > 130) { const rootJ = ((hash(y >> 4, 74) * 5) | 0) - 2; const w = u - 10 - rootJ - (y - 1340) * 0.08; if ((w > 0 && w < 3) || (w > -22 && w < -20 && up > 158)) { lay(WOOD[2], 0, 0, 0.72); wet(x, y, k); return; } if (hash(x >> 3, y >> 3, 73) > 0.5) { lay(HOLE, hash(x >> 2, y >> 2, 74) - 0.5, -0.4, 0.8); toward(SILT, 0.6); wet(x, y, k); return; } }
    }
    if (kind === 5 && a < 58) {   /* bricked up with smaller stone, one drain left in it (skip drain when hidden behind bay 6's rock pillar) */
      const dr = k.i === 6 ? 999 : Math.hypot(u, up - 196);
      if (dr < 9) { lay(dr < 6 ? INK : k.tone.v, u / 11, (up - 196) / -11, dr < 6 ? 0.5 : 0.95); wet(x, y, k); return; }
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
