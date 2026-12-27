/* d10 (and the tutorial): the saints' porch. A niche a bay with a shell hood: one whole and hooded, the great winged one (the landmark), one with no head, one gone and only
   its shape left clean on the stone. A blind arcade above. Everything counts from the floor, so the tutorial's low room takes it too. */
import { BONE, BONE_D, HOLE, MORTAR, deep, hash, lay, mix, mod, px, toward, type Bay, type RGB, type Wall } from '../paint.ts';
import { chips } from './bell.ts';

const STATUE: RGB = mix([112, 100, 124], BONE_D, 0.36), PALE: RGB = mix(STATUE, BONE, 0.24), FOLD_D: RGB = mix(STATUE, MORTAR, 0.42), GILT: RGB = [126, 106, 76], STAIN: RGB = [30, 24, 46];
/* by bay from 9: whole, winged (landmark), headless, gone (clean ghost + pins + stumps), veiled/book (so bay 9 and bay 13 never match on a wide screen) */
const KIND = [0, 1, 2, 3, 4];
const kindOf = (i: number): number => i >= 9 && i <= 13 ? KIND[i - 9] : (hash(i, 3) * 5) | 0;

/** a robed figure, h = px above its plinth, 0..74. Returns 0 outside it, 1 robe, 2 face/hands, 3 halo, 4 hood/veil, 5 book */
function saint(u: number, h: number, kind: number): number {
  const a = Math.abs(u), headless = kind === 2;
  if (h < 0) return 0;
  if (!headless) {
    const face = Math.hypot(u * 1.15, h - 61), hood = Math.hypot(u, (h - 60) * 0.92);
    if (face < 6.4 && h < 66) return 2;
    if (hood < 10.2 && h < 72 && h >= 51) return 4;
    if (kind === 1 && h >= 51 && hood < 17 && hood > 13.5) return 3;
  } else if (h > 53 && h < 58 && a < 5 && h < 53 + hash((u + 20) >> 1, 4) * 6) return 1;   /* the broken neck */
  if (kind === 4 && h >= 36 && h < 48 && a < 7) return 5;   /* closed stone gospel book held against the chest */
  if (kind !== 4 && h >= 37 && h < 49 && a < (h - 36) * 0.42 && h < 48 - a * 0.48) return 2;   /* folded hands in prayer */
  if (h < 54) {
    const hw = h > 47 ? 15 - (h - 47) * 1.1 : h > 30 ? 15.5 - (47 - h) * 0.14 : 12 + (30 - h) * 0.12;
    if (a < hw) return 1;
  }
  return 0;
}
function figure(x: number, y: number, u: number, h: number, kind: number): boolean {
  const s = saint(u, h, kind);
  if (!s) {
    if (kind === 1) {   /* great wings folded up behind the landmark saint */
      const a = Math.abs(u), t = (h - 8) / 66;
      if (t > 0 && t < 1 && a > 11 && a < 15 + 12 * Math.sin(t * 2.6) && h < 76) {
        const rib = mod(h + a, 7);
        lay(rib < 2 ? FOLD_D : STATUE, u > 0 ? 0.35 : -0.35, rib < 2 ? 0.6 : -0.2, rib < 2 ? 0.64 : 0.86);
        toward(STAIN, 0.2); return true;
      }
    }
    return false;
  }
  if (s === 3) { lay(GILT, u / 20, -0.3, 0.95); return true; }
  if (s === 5) {
    const edge = Math.abs(u) >= 6 || h === 36 || h === 47;
    lay(edge ? GILT : FOLD_D, u / 8, h > 45 ? -0.5 : 0, edge ? 0.88 : 0.82);
    if (Math.abs(u) < 2 && h > 39 && h < 45 || (h === 42 && Math.abs(u) < 4)) toward(GILT, 0.5);   /* embossed cross */
    return true;
  }
  if (s === 2) {
    if (h >= 54) {
      /* carved stone face: soft brow shadow, tiny 1-2px recessed eyes (not skull sockets!), nose ridge */
      lay(PALE, u / 8, h > 64 ? -0.55 : h < 57 ? 0.45 : 0, 0.92);
      if (h === 63 && Math.abs(u) < 5) { toward(STATUE, 0.55); px.ny = 0.4; px.ao = 0.78; }
      else if ((h === 61 || h === 62) && (u === -3 || u === -2 || u === 2 || u === 3)) { toward(FOLD_D, 0.78); px.ao = 0.68; }
      else if (h === 58 && Math.abs(u) < 2) { toward(STATUE, 0.45); px.ao = 0.8; }
      else if (h < 56) { toward(FOLD_D, 0.4); px.ao = 0.72; }
    } else {
      /* folded hands in prayer: clear center seam between palms and cuffs framing them */
      lay(PALE, u / 6, h > 46 ? -0.5 : 0, u === 0 ? 0.66 : 0.92);
      if (u === 0) toward(FOLD_D, 0.45);
      if (h < 39) toward(STATUE, 0.35);
    }
    return true;
  }
  if (s === 4) {
    const nearFace = saint(u, h - 1, kind) === 2 || saint(u - 1, h, kind) === 2 || saint(u + 1, h, kind) === 2;
    const rim = Math.hypot(u, (h - 60) * 0.92) > 8.6;
    lay(rim ? STATUE : nearFace ? FOLD_D : STATUE, u / 10, h > 66 ? -0.7 : 0, nearFace ? 0.62 : 0.94);
    if (kind === 4 && h > 56 && h < 66 && Math.abs(u) < 6) toward(FOLD_D, 0.28);   /* draped veil across upper brow */
    return true;
  }
  /* carved drapery folds visible in BOTH albedo and normals, plus cinched girdle */
  const fold = mod(u + (h > 30 ? 0 : (u > 0 ? 1 : -1) * ((30 - h) >> 3)), 6);
  const sleeve = h > 34 && h < 48 && Math.abs(u) > 4 + (48 - h) * 0.45;
  const groove = fold === 5 || h < 2 || (sleeve && h < 36) || (h === 51 && Math.abs(u) < 7);
  lay(groove ? FOLD_D : fold < 2 ? mix(STATUE, PALE, 0.28) : STATUE, u / 17 + (fold < 2 ? -0.45 : fold > 3 ? 0.45 : 0), h === 30 || h === 31 ? -0.6 : sleeve && h < 36 ? 0.6 : 0, groove ? 0.66 : 0.93);
  if (h >= 29 && h < 32) toward(GILT, 0.45);
  if (h >= 50 && h <= 53 && Math.abs(u) < 8) toward(FOLD_D, 0.4);   /* collar shadow under hood */
  if (hash(x >> 3, y >> 2, 6) > 0.95 && groove) toward(MORTAR, 0.35);
  return true;
}
/* the niche: its recess, shell hood and plinth */
function niche(x: number, y: number, u: number, k: Bay): void {
  const up = k.fl - y, a = Math.abs(u), kind = kindOf(k.i), big = kind === 1, half = big ? 31 : 24, spring = big ? 118 : 112, h = up - 46;
  if (up >= 38 && up < 46 && a < half + 4) { lay(k.tone.v, 0, up > 43 ? -0.75 : 0.4, 0.95); return; }
  if (up < 38) {   /* the plinth: a shaft with a carved panel */
    if (a < 15) { lay(k.tone.v, u / 30, up < 4 ? 0.5 : 0, a < 10 && up > 8 && up < 30 ? (a > 7 || up < 11 || up > 27 ? 0.55 : 0.8) : 0.92); toward(STAIN, 0.2); return; }
    deep(x, y, k); return;
  }
  if (up >= 46 && a < half + 4) {
    const r = up < spring ? a : Math.hypot(u, up - spring);
    if (r < half) {
      if (big && a < 6 && h >= 76 && h < 79) { lay(GILT, 0, -0.5); return; }
      if (kind !== 3 && figure(x, y, u, h, kind)) return;
      if (kind === 2 && h < 12 && Math.hypot(u - 14, (h - 6) * 1.1) < 6.5) { lay(PALE, (u - 14) / 8, (6 - h) / 8, 0.9); if (h > 4 && h < 7 && (u === 11 || u === 12 || u === 16)) toward(FOLD_D, 0.72); return; }   /* its head, at its feet */
      if (up >= spring) {   /* the scallop shell hood with distinct carved ribs */
        const rib = mod(Math.atan2(up - spring, u) * 9 / Math.PI, 1);
        lay(rib < 0.18 ? k.tone.deep[0] : k.tone.deep[2], Math.cos(Math.atan2(up - spring, u)) * (rib < 0.5 ? 0.35 : -0.35), rib < 0.5 ? -0.35 : 0.4, rib < 0.18 ? 0.52 : 0.95); toward(STATUE, r < 6 ? 0.5 : rib < 0.18 ? 0.08 : 0.28); return;
      }
      deep(x, y, k); px.ao *= r > half - 5 ? 0.55 : 0.72;
      if (kind === 3) {   /* where it stood: the stone it covered is clean, two iron pins, the stumps of its feet */
        if (saint(u, h, 0)) { px.ao /= 0.72; toward(STATUE, 0.3); }
        if (h >= 0 && h < 5 && (Math.abs(u + 6) < 4 || Math.abs(u - 5) < 3) && h < 2 + hash((u + 20) >> 1, 7) * 4) lay(STATUE, u / 10, -0.6);
        if (Math.abs(a - 9) < 1 && h > 36 && h < 40) lay(MORTAR, 0, 0, 0.6);
      }
      return;
    }
    lay(k.tone.v, u < 0 ? 0.6 : -0.6, up > spring ? -0.4 : 0, r < half + 2 ? 0.95 : 0.8); return;
  }
  deep(x, y, k); chips(x, y);
}
export const wall: Wall = {
  tint: [74, 62, 112], k: 0.3, brick: [24, 11], bay: 9, half: 3.2, floor: 141, ceil: 129,
  inside(x, y, u, d, k) { niche(x, y, u, k); if (d < 2) px.ao *= 0.7; },
  outside(x, y, u, d, k) {
    chips(x, y);
    const v = y - k.ce;
    if (v >= 2 && v < 26 && d < -12) {   /* the blind arcade: little pointed arches, sunk */
      const m = mod(x, 24) - 12, top = 8 + Math.abs(m) * Math.abs(m) * 0.09;
      if (v > top && Math.abs(m) < 8) lay(hash(x / 24 | 0, 8) > 0.82 ? HOLE : k.tone.deep[0], m / 30, 0, v < top + 3 ? 0.5 : 0.7); else if (v > top - 3 && Math.abs(m) < 10) lay(k.tone.v, m / 12, -0.4, 0.9);
    }
    if (v >= 26 && v < 30 && d < -8) lay(k.tone.v, 0, v === 26 ? -0.75 : 0.5, 0.9);
    if (y > k.fl - 44 && y < k.fl - 36 && d < 0 && mod(u, 18) > 3) lay(k.tone.v, 0, y < k.fl - 41 ? -0.6 : 0.4, 0.85);
    if (hash(k.i, 9) > 0.45) { const c = 58 - ((y - k.ce) >> 2) + ((hash(y >> 3, 10) * 6) | 0); if (v > 30 && v < 100 && u - c >= 0 && u - c < 2 && d < -9) lay(MORTAR, 0, 0, 0.6); }
  }
};
