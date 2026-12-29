/* d7: the dead of a thousand parishes. Eight bays on a screen, each laid another way: shelves of skulls, a wall of long-bone ends, a man in his slot, the charnel rose (the
   landmark), a shelf that gave way, one standing, shelves nearly bare, two bones crossed. Over them a ledge of skulls with gaps. */
import { BONE, BONE_D, HOLE, INK, MORTAR, SKULL, WOOD, hash, lay, mod, px, toward, type Bay, type RGB, type Wall } from '../paint.ts';
import { chips } from './bell.ts';

const OLD: RGB = [88, 78, 74], PALE: RGB = [146, 136, 130];
/* by bay from 17: shelves, bone ends, laying men, charnel rose (clear above pillar), collapsed shelf, nearly bare (behind right pillar), standing skeleton (open beside lit stand), crossed bones */
const KIND = [0, 1, 2, 3, 4, 6, 5, 7];
const kindOf = (i: number): number => i >= 17 && i <= 24 ? KIND[i - 17] : (hash(i, 11) * 8) | 0;

/** bone of age q (0 pale .. 1 brown) */
function bone(q: number, nx: number, ny: number, ao = 0.9): void { lay(q > 0.66 ? OLD : q > 0.33 ? BONE_D : PALE, nx, ny, ao); }
/** a skull, its top left at (0, 0), s = px of the glyph a px */
export function cranium(u: number, v: number, q: number, s = 1): boolean {
  if (u < 0 || v < 0 || u >= 9 * s || v >= 8 * s) return false;
  const c = SKULL[(v / s) | 0][(u / s) | 0]; if (c === '.') return false;
  if (c === 'b') bone(q, (u / s - 4) / 7, (v / s - 4) / 6, 0.92); else lay(HOLE, 0, 0, 0.68);
  return true;
}
/** a whole one, standing or hung: u from the spine, v from the crown; 58 px */
export function skeleton(u: number, v: number, q: number): boolean {
  const a = Math.abs(u);
  if (cranium(u + 4, v, q)) return true;
  if (v < 8 || v >= 58) return false;
  if (a < 1 && v < 30) { bone(q, u * 0.6, 0, mod(v, 3) === 0 ? 0.55 : 0.9); return true; }
  if (v >= 10 && v < 25 && mod(v - 10, 4) < 2 && a < 9 - Math.abs(v - 15) * 0.3) { bone(q, u / 12, mod(v - 10, 4) ? 0.5 : -0.6, 0.85); return true; }
  if (v >= 29 && v < 35 && a < 7 - (v - 29) * 0.5 && !(a < 3 && v > 31)) { bone(q, u / 9, -0.3); return true; }
  if (v >= 35 && a >= 2 && a < 4) { bone(q, u > 0 ? 0.4 : -0.4, v === 46 ? -0.7 : 0, v === 45 ? 0.5 : 0.9); return true; }
  if (v >= 11 && v < 33 && Math.abs(a - (v < 22 ? 9 + (v - 11) * 0.15 : 10.6 - (v - 22) * 0.55)) < 1.2) { bone(q, u > 0 ? 0.5 : -0.5, 0, v === 22 ? 0.55 : 0.9); return true; }
  return false;
}
/** long bones laid end out, no two knuckles the same size; here and there a skull among them */
function ends(x: number, y: number): void {
  const row = Math.floor(y / 9), xx = x + (row & 1) * 5 + ((hash(row, 24) * 4) | 0), col = Math.floor(xx / 10), q = hash(col, row, 12);
  if (hash(col >> 1, row, 25) > 0.9) { if (!cranium(mod(xx, 20) - 5, y - row * 9, q)) lay(HOLE, 0, 0, 0.65); return; }
  const du = xx - col * 10 - 4.5 - (hash(col, row, 26) - 0.5) * 2, dv = y - row * 9 - 4, rr = 2.6 + hash(col, row, 27) * 2, r = Math.sqrt(du * du + dv * dv);
  if (r > rr || q > 0.93) { lay(HOLE, 0, 0, 0.7); return; }
  if (r < 1.2 && q > 0.4) { lay(MORTAR, 0, 0, 0.65); return; }
  bone(0.35 + q * 0.65, du / (rr + 1), dv / (rr + 1), dv > du * 0.4 + 1 ? 0.52 : 0.7);
}
/** shelves of skulls; `keep` = how many of the places are still taken */
function shelves(x: number, y: number, k: Bay, step: number, keep: number): void {
  const v = y - k.ce, s = mod(v, step), row = Math.floor(v / step);
  if (s < 4) { lay(k.tone.v, 0, s === 0 ? -0.75 : 0.4, 0.92); return; }
  const gap = mod(x + row * 5, 12), q = hash(Math.floor((x + row * 5) / 12), row, 9);
  if (q < keep && cranium(gap - 1, s - (step - 9), q / keep)) return;
  if (s >= step - 1) { lay(BONE_D, 0, -0.4, 0.58); return; }
  lay(HOLE, 0, 0, 0.78);
}
/* the landmark: positioned high at fl - 196 so the whole charnel rose sits cleanly above the middle rock pillar (fl - 144) */
function rose(x: number, y: number, u: number, k: Bay): void {
  const v = y - (k.fl - 196), r = Math.sqrt(u * u + v * v), a = Math.atan2(v, u);
  if (cranium(u + 9, v + 8, 0.02, 2)) return;
  if (r < 12) { lay(INK, 0, 0, 0.54); return; }
  if (r < 25) {
    const n = Math.round(a / 0.7854), ca = n * 0.7854;
    if (cranium(Math.round(u - Math.cos(ca) * 19 + 4), Math.round(v - Math.sin(ca) * 19 + 4), 0.12)) return;
    lay(INK, 0, 0, 0.62); return;
  }
  if (r < 39) {
    const s = Math.abs(mod(a, 0.5236) - 0.2618) * r;
    if (s < 2.2 || (r > 35 && s < 4.2)) { bone(0.10, Math.sin(a) * (mod(a, 0.5236) > 0.2618 ? -0.5 : 0.5), 0, 0.98); return; }
    lay(HOLE, 0, 0, 0.56); return;
  }
  if (r < 42) { bone(0.28, u / 48, v / 48, 0.92); return; }
  ends(x, y);
}
export const wall: Wall = {
  tint: [114, 104, 100], k: 0.50, brick: [16, 10], bay: 5, half: 1.7, floor: 117, ceil: 99,
  inside(x, y, u, _d, k) {
    const up = k.fl - y, a = Math.abs(u);
    switch (kindOf(k.i)) {
      case 0: shelves(x, y, k, 30, 0.8); return;
      case 1:   /* end out to the spring, then one course of heads, and again */
        if (mod(up, 56) < 11) { if (!cranium(mod(u + 33, 11), 9 - mod(up, 56), hash((u + 33) / 11 | 0, up / 56 | 0, 13))) lay(HOLE, 0, 0, 0.7); } else ends(x, y);
        return;
      case 2: {   /* slots cut for whole men, lying */
        const s = mod(up, 62), n = (up / 62) | 0;
        if (s < 8 || a > 24) { if (s >= 5 && s < 8 && a <= 24) lay(k.tone.v, 0, s === 7 ? -0.75 : 0.4, 0.9); else if (mod(y, 10) === 0 || mod(x + (y / 10 | 0) * 8, 16) === 0) lay(MORTAR, 0, 0, 0.8); else { lay(k.tone.deep[(hash(x >> 4, y / 10 | 0, 14) * 4) | 0]); chips(x, y); } return; }
        if (s < 36) { if (n < 3 && skeleton(19 - s, n & 1 ? 25 - u : u + 25, n * 0.4)) return; }
        lay(INK, 0, 0, 0.75); return;
      }
      case 3: rose(x, y, u, k); return;
      case 4: {   /* a shelf gave way at one end and everything on it came down */
        const heap = 30 - a * 0.7 + hash(x >> 2, 15) * 8, tilt = up - (158 - (u + 27) * 0.9), on = up - 84;
        if (on >= -4 && on < 0) { lay(k.tone.v, 0, on === -1 ? -0.75 : 0.4, 0.9); return; }
        if (tilt >= 0 && tilt < 4) { lay(WOOD[3], 0, tilt > 1 ? -0.7 : 0.4, 0.9); return; }
        if (on >= 0 && on < heap) { const s = on >> 3, m = mod(u + s * 7, 10), q = hash((u + s * 7 + 60) / 10 | 0, s, 16); if (!cranium(m, 8 - (on & 7), q)) { if (q > 0.5) bone(q, 0, -0.4, 0.6); else lay(HOLE, 0, 0, 0.7); } return; }
        if (tilt < 0 && tilt > -34) { lay(HOLE, 0, 0, 0.8); return; }
        shelves(x, y, k, 30, 0.55); return;
      }
      case 5:   /* one still stands, his own height, in a niche with a hood of stone */
        if (up < 24) { if (up > 17) lay(k.tone.v, 0, up === 23 ? -0.7 : 0.4, 0.9); else ends(x, y); return; }
        if (up < 100 && a < 17 || up >= 76 && u * u + (up - 84) * (up - 84) < 289) {
          if (skeleton(u, 82 - up, 0.2)) return;
          lay(INK, 0, 0, 0.7); return;
        }
        if (up < 106 && a < 21 || up >= 76 && u * u + (up - 84) * (up - 84) < 441) { lay(k.tone.v, u / 24, up > 84 ? -0.5 : 0, 0.9); return; }
        ends(x, y); return;
      case 6:   /* nearly bare: the names were taken too */
        if (up < 30) { shelves(x, y, k, 15, 0.9); return; }
        shelves(x, y, k, 40, 0.13);
        if (px.r < 40) { const w = u - 25 + (y - k.spring) * 0.5; if (w > 0 && w < 2 && y < k.spring + 36) lay(MORTAR, 0, 0, 0.7); }
        return;
      default: {   /* two great bones crossed over a packed wall, a skull on the cross */
        const v = up - 108;
        if (cranium(u + 9, 8 - v, 0.15, 2)) return;
        for (let s = -1; s < 2; s += 2) { const w = (v - s * u * 1.5) * 0.55, t = (v * s * 1.5 + u) * 0.55; if ((Math.abs(w) < 3 && Math.abs(t) < 36) || (Math.hypot(Math.abs(t) - 36, Math.abs(w) - 3.5) < 4.5)) { bone(0.1, w / -5, -0.3, 0.95); return; } }
        if (Math.abs(v) < 50 && a < 24) { lay(INK, 0, 0, 0.7); return; }
        ends(x, y);
      }
    }
  },
  outside(x, y, u, d, k) {
    chips(x, y);
    const v = y - k.ce;
    if (v >= 42 && v < 46) { lay(k.tone.v, 0, v === 42 ? -0.75 : 0.5, 0.9); return; }
    if (v >= 33 && v < 42) { const col = Math.floor(x / 11), q = hash(col, 17); if (q < 0.82 && cranium(x - col * 11 - 1, v - 34, q)) return; if (v > 35) px.ao *= 0.6; }
    if (d < -7 && v >= 46 && v < 56 + hash(x >> 2, 18) * 70 && hash(x >> 2, 19) > 0.87) toward(INK, 0.3);
    if (y > k.fl - 34 - hash(x >> 3, 20) * 12 && d < -9 && hash(x >> 2, y >> 2, 21) > 0.55) toward(OLD, 0.3);
    if (Math.abs(u) > 34 && hash(k.i + (u > 0 ? 1 : 0), 22) > 0.6 && mod(v - 90, 70) < 9) { if (!cranium(40 - Math.abs(u) + 4, mod(v - 90, 70), 0.45)) px.ao *= 0.8; }
    if (mod(x + 7, 160) < 2 && v > 46 && v < 100 + hash(y >> 3, 23) * 40) { lay(MORTAR, 0, 0, 0.65); }
  }
};
