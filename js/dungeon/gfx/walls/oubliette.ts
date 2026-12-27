/* d8 (and the crossing under the cistern): every arch is a cell, and no cell like the next. The landmark is the breaking wheel. */
import { BONE_D, HOLE, INK, IRON, MORTAR, WOOD, deep, hash, lay, mod, px, toward, type Bay, type RGB, type Wall } from '../paint.ts';
import { chips, gouge } from './bell.ts';
import { skeleton } from './ossuary.ts';

const RUST: RGB = [96, 56, 46], STRAW: RGB = [104, 86, 58], DRY: RGB = [70, 30, 38];
/* by bay from 0: bars, forced bars, the hanged one, walled up, the iron door, tallies, the wheel, bars, the shaft, bars bare, forced */
const KIND = [0, 1, 2, 3, 4, 5, 6, 2, 0, 3, 1];
const kindOf = (i: number): number => i >= 0 && i <= 10 ? KIND[i] : (hash(i, 31) * 6) | 0;

function iron(nx: number, ny: number, x: number, y: number, ao = 0.9): void { lay(IRON, nx, ny, ao); if (hash(x >> 1, y >> 2, 32) > 0.62) toward(RUST, 0.65); }
/** a chain down the back of a cell, from y0 to y1; w = px from its middle */
function chain(w: number, y: number, y0: number, y1: number): boolean {
  if (y < y0 || y > y1 || w < -2 || w > 2) return false;
  const m = mod(y - y0, 10);
  if (m < 6 ? Math.abs(w) < 1.5 : Math.abs(w) >= 1) { lay(IRON, w * 0.4, 0, 0.75); return true; }
  return false;
}
/** the back of a cell: darker stone, straw on its floor */
function back(x: number, y: number, k: Bay): void {
  deep(x, y, k); px.ao *= 0.62;
  if (y > k.fl - 24 + hash(x >> 2, 33) * 7) { if (hash((x + (y >> 1)) >> 2, y >> 1, 34) > 0.55) lay(STRAW, 0, -0.4, 0.7); }
}
/** the bars over a cell; true where there is iron */
function bars(x: number, y: number, u: number, k: Bay, forced: boolean): boolean {
  const up = k.fl - y;
  let w = u;
  if (forced && up > 14 && up < 96) { const bend = Math.sin((up - 14) / 82 * Math.PI) * 17; if (Math.abs(u) < 25) w = u > 0 ? u - bend : u + bend; if (Math.abs(u) < bend) return false; }
  const m = mod(Math.round(w) + 1, 11), h = mod(y - k.ce, 44);
  if (m < 3) { if (forced && Math.abs(u) < 12 && up > 110 && up < 128) return false; iron((m - 1) * 0.7, 0, x, y); return true; }
  if (h < 3 && !(forced && Math.abs(u) < 26 && up < 96)) { iron(0, (h - 1) * -0.6, x, y, 0.85); return true; }
  return false;
}
export const wall: Wall = {
  tint: [102, 58, 74], k: 0.6, brick: [34, 15], bay: 8, half: 2.8, floor: 117, ceil: 99,
  inside(x, y, u, d, k) {
    if (gouge(x, y, k)) return;
    const up = k.fl - y, a = Math.abs(u), kind = kindOf(k.i);
    if (kind === 3) {   /* walled up, a slot left to push bread through */
      if (a < 14 && up > 62 && up < 82) { if (mod(u, 9) < 2) iron(0, 0, x, y); else lay(INK, 0, 0, 0.5); return; }
      if (a < 18 && up > 57 && up < 87) { lay(k.tone.v, 0, up > 82 ? -0.7 : 0.4, 0.9); return; }
      const row = y >> 3, m = mod(x + (row & 1) * 8, 17), n = y & 7;
      if (m === 0 || n === 0) lay(MORTAR, 0, 0, 0.7); else lay(k.tone.stone[(hash((x + (row & 1) * 8) / 17 | 0, row, 35) * 4) | 0], m === 1 ? -0.4 : m === 16 ? 0.4 : 0, n === 1 ? -0.6 : 0, hash(x >> 3, y >> 3, 36) > 0.86 ? 0.7 : 0.9);
      return;
    }
    if (kind === 4) {   /* the iron-bound door */
      if (a < 29 && up < 108 + Math.sqrt(Math.max(0, 841 - u * u)) * 0.6) {
        const m = mod(u + 29, 12);
        if (mod(up, 40) > 30 && mod(up, 40) < 36) { iron(0, mod(up, 40) === 35 ? -0.7 : 0.3, x, y); if (mod(x, 11) < 2 && mod(up, 40) === 33) lay(BONE_D, 0, -0.5); return; }
        if (a < 11 && up > 90 && up < 106) { if (mod(u, 7) < 2) iron(0, 0, x, y); else lay(INK, 0, 0, 0.5); return; }
        const ring = Math.hypot(u - 17, up - 56); if (ring < 6 && ring > 3) { iron((u - 17) / 7, (56 - up) / 7, x, y); return; }
        lay(WOOD[((u + 29) / 12 | 0) & 3], m === 1 ? -0.5 : m === 11 ? 0.5 : 0, 0, m === 0 ? 0.5 : 0.92); return;
      }
      back(x, y, k); return;
    }
    if (kind === 6) {   /* the wheel they broke men on, raised on its post (landmark: slightly crisper rim/hub separation so it reads with lamps off) */
      const v = up - 92, r = Math.hypot(u, v);
      if (r < 39) {
        if (r > 31) { lay(WOOD[r > 35 ? 3 : 1], u / 42, -v / 42, 0.98); if (mod(Math.atan2(v, u) * 16 / 6.2832, 1) < 0.14) iron(u / 40, -v / 40, x, y, 0.96); return; }
        if (r < 8) { iron(u / 9, -v / 9, x, y, 0.96); return; }
        const ang = mod(Math.atan2(v, u), Math.PI / 4) - Math.PI / 8; if (Math.abs(ang) * r < 2.8) { lay(WOOD[3], 0, ang > 0 ? 0.4 : -0.5, 0.9); return; }
      }
      if (r >= 39 && r < 45 && mod(Math.atan2(v, u) * 8 / 6.2832 + 0.5, 1) < 0.12) { iron(u / 46, -v / 46, x, y, 0.96); return; }
      if (a < 5 && v < 0) { lay(WOOD[u < 0 ? 3 : 2], u / 6, 0, 0.92); return; }
      if (chain(u - 15 - Math.round(Math.sin(up / 17) * 2), y, k.fl - 62, k.fl - 8)) return;
      back(x, y, k); if (up < 26 && hash(x >> 2, y >> 1, 37) > 0.6 && a < 30) toward(DRY, 0.55); return;
    }
    if (bars(x, y, u, k, kind === 1)) return;
    if (kind === 0) { const sh = hash(k.i, 38) > 0.5 ? 16 : -18; if (up < 40 && up > 33 && Math.abs(u - sh) < 20) { lay(WOOD[1], 0, up > 37 ? -0.7 : 0.4, 0.8); return; } if (up <= 33 && Math.abs(Math.abs(u - sh) - 16) < 2) { lay(WOOD[0], 0, 0, 0.6); return; } if (up > 40 && up < 47 && Math.abs(u - sh - 6) < 3) { lay(k.tone.v, 0, -0.4, 0.55); return; } if (chain(u + sh, y, k.ce + 40, k.fl - 84)) return; }
    if (kind === 2) {   /* still hanging by the wrists */
      if (skeleton(u - ((up < 70 ? 70 - up : 0) >> 4), 96 - up, 0.35)) { px.ao *= 0.88; return; }
      if (chain(a - 11, y, k.ce + 30, k.fl - 98)) return;
      if (a >= 9 && a < 14 && up >= 94 && up < 98) { iron(0, -0.5, x, y); return; }
    }
    if (kind === 5) {   /* somebody counted, then stopped counting */
      const row = Math.floor((up - 30) / 16), col = Math.floor((u + 36) / 18), m = mod(u + 36, 18), h = mod(up - 30, 16);
      if (row >= 0 && row < 5 && col >= 0 && col < 4 && h > 2 && h < 13 && !(row === 0 && col > 1) && (m % 3 < 1 && m < 12 || Math.abs(h - 3 - m * 0.75) < 1 && m < 12)) { back(x, y, k); toward(BONE_D, 0.55); px.ao = 0.9; return; }
    }
    back(x, y, k);
    if (d < 6) px.ao *= 0.8;
  },
  outside(x, y, u, d, k) {
    if (gouge(x, y, k)) return;
    chips(x, y);
    const a = Math.abs(u), side = hash(k.i + (u > 0 ? 1 : 0), 39), v = y - k.spring;
    if (64 - a < 9 && side > 0.35) {   /* a ring in the pier, sometimes with its chain */
      const r = Math.hypot(64 - a, v - 10); if (r < 7 && r > 3.5) { iron(0, (v - 10) / -8, x, y); return; }
      if (side > 0.65 && chain(64 - a, y, k.spring + 16, k.spring + 30 + ((side * 60) | 0))) return;
    }
    if (d < -9 && y < k.spring + 60 && y > k.ce + 6 && hash(x >> 2, 40) > 0.88 && y > k.ce + hash(x >> 2, 41) * 90) toward(RUST, 0.3);
    if (k.i === 1 && u > 46 && u < 62 && v > 20 && v < 62) { const w = mod(u - (v >> 2), 6); if (w < 2) { lay(MORTAR, 0, 0, 0.6); return; } if (w === 2) px.nx = -0.7; }   /* what got out scratched its way past */
    if (y > k.fl - 30 && hash(x >> 2, y >> 2, 42) > 0.86) toward(DRY, 0.25);
  }
};
