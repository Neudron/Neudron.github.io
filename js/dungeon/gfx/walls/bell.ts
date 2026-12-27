/* d9: the bell's own room. Big masonry torn open onto the strata, five bays, no two alike: the casting niche, the rack of old bells (the landmark), the breach, the fallen beam,
   the plain one behind the great bell, the ringing wheel. raw(), gouge() and chips() are the tear the other low floors share. */
import { HOLE, IRON, MORTAR, WOOD, BRONZE, hash, lay, mod, px, toward, tornEdge, type Bay, type RGB, type Wall } from '../paint.ts';

const EARTH: RGB = [52, 44, 50], OCHRE: RGB = [84, 70, 64], ROPE: RGB = [112, 94, 76], SOOT: RGB = [16, 13, 22];

/** the living rock behind the masonry: bedded strata, each with a lit top and fissures of its own */
export function raw(x: number, y: number, k: Bay): void {
  const yy = y + Math.round(Math.sin(x / 31) * 5 + Math.sin(x / 11 + 2) * 2), b = Math.floor(yy / 14), n = yy - b * 14, m = mod(x + ((hash(b, 81) * 60) | 0), 28 + ((hash(b, 82) * 18) | 0));
  lay(k.tone.deep[(hash(b, 83) * 4) | 0], m < 4 ? -0.5 : m > 24 ? 0.4 : 0, n < 3 ? -0.78 : n > 10 ? 0.55 : 0, n > 11 ? 0.58 : 0.88);
  toward(hash(b, 84) > 0.5 ? OCHRE : EARTH, 0.45);
  if (m < 2 && n > 1) { lay(MORTAR, 0, 0, 0.68); return; }
  if (hash(x >> 1, y >> 1, 85) > 0.975) px.ao *= 0.6;
}
/** the edge the falling bell tore, for any wall beside the hole. True: this px is the shaft or its broken lip */
export function gouge(x: number, y: number, k: Bay): boolean {
  const e = tornEdge(x, y); if (e < -11) return false;
  if (e >= 0) { raw(x, y, k); if (e < 6) px.ao *= 0.52; else px.ao *= 0.84; return true; }
  if (hash(x >> 2, y >> 2, 86) > 0.72 + e * -0.02) { lay(MORTAR, 0, 0, 0.72); return true; }
  if (e > -4) { px.nx = x < 1040 ? 0.85 : -0.85; px.ny = e > -2 ? -0.35 : 0; px.ao *= 0.94; } else px.ao *= 0.84;
  return false;
}
/** broken stone dress: breaks up large uniform ashlar blocks with irregular lengths, course drift, chisel striations, and broad damp staining */
function ashlar(x: number, y: number, k: Bay, inside: boolean): void {
  const bh = inside ? 15 : 17, row = Math.floor(y / bh), n = y - row * bh;
  const jitter = (hash(row, 96) * 14) | 0, step = (inside ? 26 : 30) + ((hash(row, 97) * 18) | 0);
  const u = x + jitter + (row & 1) * (step >> 1), col = Math.floor(u / step), m = u - col * step;
  const tk = hash(col, row, 98), tones = inside ? k.tone.deep : k.tone.stone;
  /* wider, weathered mortar joints and occasional chipped stone corner */
  const eroded = n === 0 || (n === 1 && hash(x >> 3, row, 99) > 0.78) || m === 0 || (m === 1 && hash(col, y >> 2, 100) > 0.82);
  if (eroded) { lay(MORTAR, 0, 0, inside ? 0.68 : 0.76); return; }
  if (tk > 0.84 && m < 6 && n > bh - 5 && m + (bh - n) < 8) { lay(MORTAR, 0, 0, 0.65); return; }
  /* varied dressed block tone, subtle chisel drag horizontally, faint vertical moisture wash */
  lay(tones[(tk * tones.length) | 0], m === 1 ? -0.45 : m === step - 1 ? 0.42 : (hash(x >> 3, y >> 2, 101) - 0.5) * 0.25, n === 1 ? -0.62 : n === bh - 1 ? 0.48 : 0, inside ? k.inn * k.ao0 : k.ao0 * 0.94);
  if (hash(col, row, 102) > 0.55) toward(EARTH, 0.16 + hash(col, row, 103) * 0.18);
  if (hash(x >> 4, row >> 1, 104) > 0.72) px.ao *= 0.88;
  /* subtle 2px dressing line inside tall stones so they read as hand-hewn masonry, not flat boxes */
  if (n > 4 && n < bh - 4 && hash(x >> 3, y >> 1, 105) > 0.93) toward(MORTAR, 0.22);
}
/** the smallest detail: stones with a corner or a pock out of them */
export function chips(x: number, y: number): void {
  const h = hash(x >> 1, y >> 1, 60);
  if (h > 0.988) { toward(MORTAR, 0.75); px.ny = 0.5; } else if (hash(x >> 1, (y >> 1) - 1, 60) > 0.988) px.ny = -0.65;
}
/** masonry gone, stone by stone with chipped 3px fracture notches so the breach isn't stair-stepped rectangles */
function gone(x: number, y: number, u: number, v: number, rx: number, ry: number): boolean {
  const row = Math.floor(y / 9), s = (row & 1) * 9, col = Math.floor((x + s) / 19);
  const notch = (hash(x >> 2, y >> 2, 106) - 0.5) * 7 + (hash(x >> 1, y >> 1, 107) - 0.5) * 2.5;
  const du = (u - (x - col * 19 + s - 9) + notch) / rx, dv = (v - (y - row * 9 - 4) + notch * 0.6) / ry;
  return du * du + dv * dv + hash(col, row, 87) * 0.72 < 1.12;
}
/** a soot plume over a flame at (cx, cy) */
function soot(x: number, y: number, cx: number, cy: number): void { const h = cy - y, s = Math.abs(x - cx); if (h > 0 && h < 110 && s < 7 + h * 0.14 + hash(x >> 2, y >> 3, 53) * 6) toward(SOOT, 0.42 - h * 0.003); }
/** an old bell, its crown at (u, v) = (0, 0), h px high */
function bell(u: number, v: number, h: number, crack: boolean): boolean {
  if (v < 0 || v > h) return false;
  const t = v / h, hw = h * (0.22 + 0.2 * (t < 0.75 ? t * t * 0.9 : 0.5 + (t - 0.75) * 2)) | 0;
  if (Math.abs(u) > hw) return false;
  if (crack && Math.abs(u - 3 - Math.sin(v / 5) * 3) < 0.5 + t * 2) { lay(HOLE, 0, 0, 0.6); return true; }
  const band = v >= h - 3 || (v > h * 0.3 && v < h * 0.3 + 3);
  lay(BRONZE[band ? 1 : u < -hw * 0.3 ? 2 : 0], u / (hw + 1), band ? -0.5 : v < 2 ? -0.7 : 0, 0.95); return true;
}
/* bay 1: an oak frame with what is left of the old peal */
function peal(u: number, up: number): boolean {
  const a = Math.abs(u);
  if (up >= 150 && up < 162) { lay(WOOD[up > 157 ? 3 : 1], 0, up > 158 ? -0.7 : up < 153 ? 0.6 : 0, 0.95); if (mod(u, 41) < 4) lay(IRON, 0, 0, 0.8); return true; }
  if (a >= 60 && a < 68 && up < 162) { lay(WOOD[a < 63 ? 1 : 2], u < 0 ? -0.5 : 0.5, 0, 0.9); return true; }
  if (up > 112 && up < 150 && a < 60 && a > 36 && Math.abs(a - 62 + (150 - up) * 0.6) < 3) { lay(WOOD[2], 0, -0.4, 0.85); return true; }
  if (up >= 138 && up < 150 && (Math.abs(u + 34) < 4 || Math.abs(u - 6) < 5 || (Math.abs(u - 42) < 3 && up > 144))) { lay(IRON, 0, 0, 0.85); return true; }
  if (bell(u + 34, 138 - up, 42, false) || bell(u - 6, 138 - up, 62, true)) return true;
  if ((Math.abs(u + 34) < 2 && up > 88 && up < 96) || (Math.abs(u + 34) < 4 && up > 82 && up <= 88)) { lay(IRON, 0, 0, 0.75); return true; }
  if (Math.abs(u - 42) < 1 + 0 && up > 62 && up < 144) { lay(ROPE, 0, 0, (up & 3) < 2 ? 0.9 : 0.65); return true; }   /* the third one's rope, and nothing on it */
  if (bell(u - 40, 17 - up, 26, true)) return true;                                                                   /* it lies where it fell */
  return false;
}
/* bay 5: the great ringing wheel, taken down and leaned here */
function wheel(u: number, up: number): boolean {
  const v = up - 62, r = Math.sqrt(u * u * 1.15 + v * v), a = Math.atan2(v, u);
  if (r > 60) return false;
  if (r > 50) { lay(WOOD[r > 56 ? 1 : 3], u / 64, -v / 64, mod(a * 7, 1) < 0.06 ? 0.6 : 0.95); return true; }
  if (r < 9) { lay(IRON, u / 10, -v / 10, 0.9); return true; }
  const s = Math.abs(mod(a + 0.4, Math.PI / 4) - Math.PI / 8) * r;
  if (s < 3.2 && !(u > 0 && v > 0 && r > 24 && a < 0.9)) { lay(WOOD[2], 0, s < 1.2 ? -0.5 : 0.3, 0.85); return true; }   /* one spoke is broken off */
  return false;
}
/* bay 3: a beam came down and took the arch's filling with it */
function fallen(x: number, y: number, u: number, up: number): boolean {
  const d = up - (96 - u * 0.95);
  if (d >= 0 && d < 13 && u > -52 && u < 70) { lay(WOOD[d > 9 ? 3 : (x >> 4) & 1], 0, d > 10 ? -0.75 : d < 3 ? 0.6 : 0, 0.95); if (mod(u + d, 17) === 0 || (u < -47 && hash(y >> 1, 88) > 0.5)) lay(MORTAR); return true; }
  const top = 30 - Math.abs(u - 34) * 0.55 + hash(x >> 3, 89) * 9;
  if (up < top) { const q = hash((x + (y >> 3 & 1) * 5) >> 3, y >> 3, 90); lay(VOUSS[(q * 3) | 0], q > 0.6 ? 0.5 : -0.4, mod(y, 8) < 2 ? -0.7 : 0.2, mod(y, 8) > 5 || mod(x + (y >> 3 & 1) * 5, 8) === 0 ? 0.55 : 0.9); return true; }
  return false;
}
const VOUSS: readonly RGB[] = [[70, 66, 76], [84, 80, 86], [58, 54, 68]];
/* bay 0: the niche the bell's core was cast on, ropes and a ladle left behind */
function mould(u: number, up: number, k: Bay): boolean {
  if (up >= 58 && up < 64 && Math.abs(u) < 52) { lay(k.tone.v, 0, up === 63 ? -0.7 : 0.4, 0.9); return true; }
  if (up >= 64 && bell(u + 22, 104 - up, 40, false)) { toward(EARTH, 0.55); return true; }
  const r = Math.hypot(u - 24, (up - 76) * 1.3);
  if (up >= 64 && r < 15 && r > 6) { lay(ROPE, 0, -0.3, mod(r, 3) < 1 ? 0.6 : 0.9); return true; }
  if (up < 58 && Math.abs(u - 24) < 1 + (up < 12 ? 6 : 0) && up > 4) { lay(IRON, 0, 0, 0.8); return true; }
  return false;
}

export const wall: Wall = {
  tint: [92, 94, 88], k: 0.6, brick: [38, 17], bay: 14, half: 5, floor: 141, ceil: 124,
  inside(x, y, u, d, k) {
    if (gouge(x, y, k)) return;
    const up = k.fl - y;
    if (k.i === 1 && peal(u, up)) return;
    if (k.i === 5 && wheel(u - 8, up)) return;
    if (k.i === 3 && fallen(x, y, u, up)) return;
    if (k.i === 0 && mould(u, up, k)) return;
    /* the breach: bay 2 is torn wide, the others have lost a few stones */
    const wide = k.i === 2, cu = wide ? -8 : (hash(k.i, 91) * 90 - 45) | 0, cv = wide ? 112 : 30 + hash(k.i, 92) * 180, rx = wide ? 62 : k.i === 3 ? 50 : 22, ry = wide ? 92 : k.i === 3 ? 60 : 18;
    if (gone(x, y, u - cu, up - cv, rx, ry)) {
      raw(x, y, k); px.ao *= k.ao0;
      if (!gone(x, y - 6, u - cu, up - cv + 6, rx, ry)) px.ao *= 0.46;
      else if (!gone(x - 4, y, u - cu + 4, up - cv, rx, ry) || !gone(x + 4, y, u - cu - 4, up - cv, rx, ry)) px.ao *= 0.68;
      if (wide && Math.abs(u - cu - Math.sin(up / 13) * 7 - 14) < 1.5 && up > 70) lay(ROPE, 0, 0, 0.6);   /* a root through the rock */
      return;
    }
    ashlar(x, y, k, true); chips(x, y);
    if (d < 4) px.ao *= 0.8;
  },
  outside(x, y, u, d, k) {
    if (gouge(x, y, k)) return;
    if (d <= -8) ashlar(x, y, k, false);
    chips(x, y);
    const q = 112 - Math.abs(u);   /* px to the pier's middle: a round shaft up each, a capital where the arches spring */
    if (q < 11) {
      const side = u > 0 ? -q : q, cap = y - k.spring;
      if (cap >= -10 && cap < 0) lay(k.tone.v, side / 14, cap < -7 ? -0.7 : 0.4, 0.95);
      else if (q < 8) { lay(k.tone.v, side / 9, 0, mod(y, 34) === 0 ? 0.55 : 0.92); toward(EARTH, 0.25); }
      else px.ao *= 0.72;
    }
    if (k.i === 2) { const c = 92 - Math.round((k.spring - y) * 0.45) + ((hash(y >> 3, 93) * 8) | 0); if (y < k.spring + 40 && u - c >= 0 && u - c < 2) lay(MORTAR, 0, 0, 0.6); else if (u - c === 2) px.nx = -0.7; if (y > k.spring && u - c > -9 && u - c < 7 && hash(x >> 1, 94) > 0.5) px.ao *= 0.74; }
    soot(x, y, 232, k.fl - 60); soot(x, y, 1224, k.fl - 60); soot(x, y, 488, k.fl - 170); soot(x, y, 792, k.fl - 170);
    if (y > k.fl - 40 && hash(x >> 3, y >> 2, 95) > 0.8) toward(EARTH, 0.4);
  }
};
