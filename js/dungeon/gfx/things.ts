/* What stands in the rooms and never moves: painted once into the chunks. One painter per thing, in world px, x = its middle, y = the floor line under it.
   Unlit colours only. A thing with no painter here is simply not there yet. */
import { BONE_D, HOLE, INK, IRON, MORTAR, WAX, WOOD, box, brick, cellAt, drop, hash, ink, lancet, lay, mass, mix, mod, plate, put, px, round, skull, solid, touches, toward, type RGB, type Tone } from './paint.ts';
import type { Lamp, LampKind, Prop } from '../types.ts';

const GLASS: readonly RGB[] = [[44, 68, 76], [70, 102, 114], [108, 138, 146]];
/** where a candle burns: x, y of the flame's foot, world px. layer.ts collects them once and draws the flame while its lamp is lit */
export const wicks: number[] = [];
export function candle(x: number, y: number, n = 7, wide = 3, lit = true): void {
  for (let j = 0; j < n; j++) for (let i = 0; i < wide; i++) put(x + i, y - 1 - j, WAX[i === 0 ? 2 : i === wide - 1 ? 0 : 1], (i - 1) * 0.6, j === n - 1 ? -0.6 : 0);
  if (lit) wicks.push(x + (wide >> 1), y - n - 1);
  else put(x + (wide >> 1), y - n - 1, HOLE, 0, -0.5, 0.7, 1);
}
export function chain(x: number, y0: number, y1: number, pl = 1): void {
  for (let y = y0, n = 0; y < y1; y += 6, n++) if (n & 1) box(x, y - 1, 2, 8, IRON, 0.8, pl);
  else { for (let j = 0; j < 6; j++) { put(x - 2, y + j, IRON, -0.6, 0, 0.9, pl); put(x + 3, y + j, IRON, 0.6, 0, 0.9, pl); } box(x - 1, y - 1, 4, 2, IRON, 0.9, pl); box(x - 1, y + 5, 4, 2, IRON, 0.9, pl); }
}
const HEMP: RGB = [128, 108, 88];
export function rope(x: number, y0: number, y1: number): void { for (let y = y0; y < y1; y++) for (let i = 0; i < 3; i++) put(x + i, y, (y + i * 2) % 6 < 2 ? WOOD[2] : HEMP, i - 1); }

const SLATE: RGB = [78, 74, 98], SLATE_L: RGB = [92, 88, 112], YEW: RGB = [58, 48, 66], YEW_D: RGB = [36, 28, 46], TURF_L: RGB = [92, 102, 104], TURF_M: RGB = [54, 62, 66], TURF_D: RGB = [42, 44, 54], PAPER: RGB = [176, 160, 132], CLOTH: readonly RGB[] = [[58, 50, 82], [70, 40, 58]];
const EARTH: readonly RGB[] = [[44, 34, 44], [38, 29, 40], [50, 39, 46]], SUNK: readonly RGB[] = [[58, 58, 84], [66, 66, 92], [52, 52, 78], [72, 70, 96]];
const heap = (p: Prop, x: number, y: number, one: (a: number, up: number, s: number, i: number) => void): void => {
  for (let i = 0; i < 22; i++) { const a = hash(i, p.x) * 96 - 48; one(x + a, y - Math.max(0, 1 - Math.abs(a) / 52) * 16 * hash(i, p.y), (4 + hash(i, 5) * 8) | 0, i); }
};
type Painter = (p: Prop, x: number, y: number, t: Tone) => void;
const vaults: Prop[] = [];
/** px, the under side of the stone over tile (tx, ty): the tiles, or the curve a vault lays under them. Every chain hangs from it */
export function ceiling(tx: number, ty: number): number {
  let y = ty; while (y >= 0 && !mass(tx, y)) y--; y = y * 16 + 16;
  for (const p of vaults) { const u = Math.abs(tx - p.x) / p.n!, k = p.v!, foot = p.y * 16 + 16, at = foot - p.h! * 16 * Math.sqrt(Math.max(0, ((1 + k) ** 2 - (u + k) ** 2) / (1 + 2 * k))); if (u < 1 && y < foot && y > foot - p.h! * 16 - 16 && at > y) return Math.round(at); }
  return y;
}
export const THINGS: Record<string, Painter> = {
  column(p, x, y, t) {
    const hh = p.h! * 16;
    for (let j = 0; j < hh; j++) for (let i = -10; i <= 10; i++) { const groove = i === -5 || i === 1 || i === 6, drum = j % 44 === 0; put(x + i, y - j, drum ? MORTAR : t.column, i / 10.5 + (groove ? 0.4 : 0), 0, drum ? 0.6 : groove ? 0.7 : 1); }
    box(x - 14, y - 6, 29, 6, t.v); box(x - 17, y - hh, 35, 5, t.v); box(x - 13, y - hh + 5, 27, 5, t.v, 0.8);
  },
  /* the stone between a vault's curve and the tiles behind it (map-data.ts vault): the same worn edge, dark course and ink as rock(), bent. It also covers the edges of the tiles it hides */
  vault(p, x, y, t) {
    if (!vaults.includes(p)) vaults.push(p);
    const a = p.n! * 16, b = p.h! * 16, k = p.v!, R = (1 + k) ** 2, m = 1 + 2 * k, top = (y - b) >> 4, L0 = x - a, R0 = x + a, open = (wx: number, wy: number): boolean => wx >= L0 && wx < R0 && wy < y && (wy >> 4) >= top && !mass(wx >> 4, wy >> 4) && mass(wx >> 4, top - 1);   /* a shaft through the crown stays open */
    const openNear = (bx: number, by: number): boolean => {
      const tx0 = (bx - 20) >> 4, tx1 = (bx + 35) >> 4, ty0 = Math.max(top, by >> 4), ty1 = Math.min((y - 1) >> 4, (by + 35) >> 4);
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        if ((tx + 1) * 16 > L0 && tx * 16 < R0 && !mass(tx, ty) && mass(tx, top - 1)) return true;
      }
      return false;
    };
    const invA = 1 / a, invB = 1 / b, invR = 1 / R;
    for (let by = (y - b - 24) & ~15; by < y; by += 16) for (let bx = (L0 - 24) & ~15; bx < R0 + 24; bx += 16) {
      if (!touches(bx, by, bx + 16, by + 16)) continue;
      const stone = mass(bx >> 4, by >> 4);
      if (stone ? !openNear(bx, by) : !open(bx + 8, by + 8)) continue;
      for (let wy = by; wy < by + 16; wy++) {
        const v = (y - wy - 0.5) * invB, v2m = v * v * m, gy = v * m * invB, gy2 = gy * gy;
        for (let wx = bx; wx < bx + 16; wx++) {
          if (stone) { let hid = false; for (let q = 4; q <= 20 && !hid; q += 8) hid = open(wx - q, wy) || open(wx + q, wy) || open(wx, wy + q) || open(wx - q, wy + q) || open(wx + q, wy + q); if (!hid) continue; }
          const u = Math.abs(wx + 0.5 - x) * invA + k, F = Math.sqrt((u * u + v2m) * invR), gx = u * invA, gn = Math.sqrt(gx * gx + gy2), e = (F - 1) * F * R / gn;
          if (e < 0) continue;
          if (!stone && e >= 4) { const s = !mass((wx - 4) >> 4, top - 2) ? -1 : !mass((wx + 4) >> 4, top - 2) ? 1 : 0; if (s) { put(wx, wy, t.v, s * 0.75, 0, 0.8, 2, 0.1); continue; } }   /* its bare side toward a shaft */
          const nx = (wx < x ? 1 : -1) * gx / gn * 0.75, ny = gy / gn * 0.75;
          if (e < 4) { const seam = e > 1 && Math.floor((wx + wy * 0.6) / 17) !== Math.floor((wx - 1 + wy * 0.6) / 17); put(wx, wy, seam ? MORTAR : t.v, nx, ny, e < 2 ? 1 : 0.7, 2, e < 2 ? 0.12 : 0); continue; }
          const d = e < 10 ? 0.5 : e < 22 ? 0.5 * (1 - (e - 10) / 12) : 0;
          if (d <= 0.05) { ink(wx, wy); drop(wx, wy, 3); } else { brick(wx, wy, t.stone, 32, 16); toward(INK, 1 - d); px.nx *= d; px.ny *= d; drop(wx, wy, 2); }
        }
      }
    }
  },
  /* a small round window of old glass: every cold light has one */
  oculus(_p, x, y, t) {
    const cy = y - 8;
    for (let j = -22; j <= 22; j++) for (let i = -22; i <= 22; i++) {
      const r = Math.sqrt(i * i + j * j); if (r > 21.5) continue;
      if (r > 15.5) { const seam = Math.floor((Math.atan2(j, i) + 4) * 2.55) !== Math.floor((Math.atan2(j, i - 1) + 4) * 2.55); put(x + i, cy + j, seam ? MORTAR : t.v, i / 22 * (r > 18.5 ? 0.8 : -0.8), j / 22 * (r > 18.5 ? 0.8 : -0.8), 1, 1, 0.12); continue; }
      const lead = r > 14.5 || Math.abs(r - 6) < 0.6 || (r > 6 && (Math.abs(i) < 1 || Math.abs(j) < 1 || Math.abs(Math.abs(i) - Math.abs(j)) < 1)), k = hash(Math.floor((Math.atan2(j, i) + 4) * 1.273), r > 6 ? 1 : 0, 98);
      put(x + i, cy + j, lead ? HOLE : GLASS[k > 0.62 ? 2 : k > 0.15 ? 1 : 0], 0, 0, 1, lead ? 1 : 3);
    }
  },
  /* the dressed edge of an opening, at the right side of its tile */
  jamb(p, x, y, t) { for (let j = 0; j < p.h! * 16; j++) for (let i = 0; i < 10; i++) { const joint = j % 15 === 0; put(x - 2 + i, y - j, joint ? MORTAR : t.v, i < 3 ? -0.6 : i > 7 ? 0.6 : 0, joint ? 0 : j % 15 === 14 ? -0.5 : 0, joint ? 0.7 : 1); } },
  /* the hut he wakes up in: log walls and a shingled roof on the turf tiles that carry them, boards behind. p = the middle of its floor, w and h in tiles, roof and walls included */
  hut(p, x, y) {
    const x0 = x - p.n! * 8, x1 = x0 + p.n! * 16, y0 = y - p.h! * 16;
    for (let wy = y0; wy < y; wy++) for (let wx = x0 - 16; wx < x1 + 16; wx++) {
      const c = cellAt(wx >> 4, wy >> 4), j = wy - y0, i = wx - x0;
      if (c === 3 && j < 16) { const row = j >> 2, m = mod(i + (row & 1) * 5 + ((hash(row, 61) * 3) | 0), 11); put(wx, wy, j < 1 ? BONE_D : m ? WOOD[(hash(Math.floor((i + (row & 1) * 5) / 11), row, 62) * 3) | 0] : HOLE, m === 1 ? -0.4 : 0, j < 1 ? -0.8 : (j & 3) === 0 ? -0.6 : (j & 3) === 3 ? 0.5 : 0, m ? 1 : 0.6, 2, j < 1 ? 0.28 : 0); }
      else if (c === 3) { const k = j & 7; put(wx, wy, k === 7 ? HOLE : WOOD[(hash(j >> 3, i >> 6, 63) * 4) | 0], 0, (k - 3) / 4.5, k === 7 ? 0.6 : 1, 2); }
      else if (c === 0 && i >= 16 && i < x1 - x0 - 16) { const n = Math.floor(i / 9), m = mod(i, 9), nail = (j === 24 || j === 78) && m === 4; put(wx, wy, m === 0 || (hash(n, 64) > 0.6 && j === 30 + ((hash(n, 65) * 40) | 0)) ? HOLE : nail ? IRON : WOOD[hash(n, 66) > 0.5 ? 0 : 2], m === 1 ? -0.4 : m === 8 ? 0.4 : 0, 0, m === 0 ? 0.6 : Math.min(0.85, 0.4 + (j - 16) / 26), 0); }
    }
  },
  grave(p, x, y) {
    for (let j = 0; j < 14; j++) for (let i = -15; i <= 15; i++) if (Math.abs(i) < 15 - Math.abs(j - 4) * 0.7) put(x + i, y + 30 + j, j === 0 || j === 13 || Math.abs(i) > 12 ? WOOD[2] : WOOD[(j >> 2) & 1], i / 18, j < 2 ? -0.7 : 0, 1, 2, 0.4);   /* its coffin */
    box(x - 6, y - 18, 13, 18, SLATE); box(x - 4, y - 21, 9, 3, SLATE_L); if (p.v! & 1) { box(x - 2, y - 30, 4, 12, SLATE_L); box(x - 6, y - 26, 12, 4, SLATE_L); } },
  /* a dead yew: every limb forks into two thinner ones */
  yew(p, x, y) {
    const limb = (x0: number, y0: number, a: number, len: number, w: number, id: number): void => {
      let u = x0, v = y0; for (let i = 0; i < len; i++) { a += (hash(i >> 2, id, p.x) - 0.5) * 0.16; u += Math.cos(a); v += Math.sin(a); const ww = Math.max(1, w * (1 - i / len * 0.4)); for (let k = 0; k < ww; k++) put(u - ww / 2 + k, v, k < ww * 0.4 ? YEW : YEW_D, (k / ww - 0.5) * 1.4, 0, 1, 1, 0.25); }
      if (w > 1.4) for (let s = -1; s < 2; s += 2) limb(u, v, a + s * (0.35 + hash(id, s + 2, 7) * 0.45), len * (0.6 + hash(id, s + 2, 8) * 0.22), w * 0.62, id * 2 + (s > 0 ? 1 : 0));
    };
    limb(x, y, -Math.PI / 2 - 0.08, 30, 8, 1); limb(x - 3, y, Math.PI / 2 + 0.7, 26, 5, 3); limb(x + 3, y, Math.PI / 2 - 0.5, 24, 5, 2);   /* its roots go as deep */
  },
  /* what stood round the church: n arches of its cloister, the wall over them broken off. The sky shows through */
  ruin(p, x, y, t) {
    const step = 50, w = p.n! * step + 12, x0 = x - (w >> 1);
    for (let i = 0; i < w; i++) {
      const u = i % step, bay = Math.floor(i / step), cx = x0 + bay * step + 31, tall = 104 - Math.abs(i / w - (p.v ? 0.2 : 0.75)) * 96 - hash((x0 + i) >> 3, 91, p.x) * 14;
      for (let j = 0; j < tall; j++) {
        const wx = x0 + i, wy = y - 1 - j, d = u < 12 ? -99 : lancet(wx, wy, cx, y - 46, 19, 30); if (d >= 0) continue;
        if (d > -5) { const joint = (j % 11) === 0; put(wx, wy, joint ? MORTAR : t.v, wx < cx ? 0.5 : -0.5, 0.3, joint ? 0.7 : 1, 1, 0.1); }
        else { brick(wx, wy, t.stone, 20, 10); px.glow = j > tall - 2 ? 0.3 : 0.06; drop(wx, wy, 1); }
      }
    }
  },
  /* the ground cut open under the turf: beds of earth, stones, roots, a coffin under every grave, and the church's own walls going down */
  strata(_p, x, y) {
    const x0 = Math.max(x - 128, plate.x0), x1 = Math.min(x + 128, plate.x0 + plate.w);
    const y0 = Math.max(y - 64, plate.y0), y1 = Math.min(y + 112, plate.y0 + plate.h);
    if (x0 >= x1 || y0 >= y1) return;
    for (let wx = x0; wx < x1; wx++) {
      const tx = wx >> 4, church = (wx >= 736 && wx < 960) || (wx >= 1120 && wx < 1328);
      const h99 = hash(wx >> 3, 99) * 9, bedOff = Math.sin(wx / 37) * 5 + hash(wx >> 4, 92) * 4, gx = Math.floor(wx / 23);
      for (let wy = y0; wy < y1; wy++) {
        const c = cellAt(tx, wy >> 4);
        if (c < 2 || c === 4) continue;
        const v = Math.max(0, wy - y + 16); let up = 0; while (up < 9 && mass(tx, (wy - up) >> 4)) up++;
        if (up < 9) { put(wx, wy, up < 2 ? TURF_L : up < 5 ? TURF_M : TURF_D, 0, up < 2 ? -0.8 : 0, 1, 2, up < 2 ? 0.7 : 0.3); continue; }
        const dim = Math.max(0.16, 1 - Math.floor((v + h99) / 14) * 0.13);
        if (church) { const side = wx < 1000 ? wx - 736 : 1327 - wx, d = lancet(wx, wy, wx < 1000 ? 784 + 80 * Math.floor((wx - 744) / 80) : 1160 + 80 * Math.floor((wx - 1120) / 80), 312, 17, 28);
          if (d >= 0) lay(d < 2 ? MORTAR : HOLE, 0, 0, d < 5 ? 0.7 : 1); else if (d > -6) lay(Math.floor(wy / 9) & 1 ? SLATE : SLATE_L, wx & 1 ? 0.3 : -0.3, -0.4); else brick(wx, wy, SUNK, 26, 12);   /* its clerestory, blind now */
          if (side < 4) lay(side < 2 ? SLATE_L : SLATE, wx < 1000 ? -0.7 : 0.7); px.glow = 0.34 * dim; px.ao = dim; drop(wx, wy, 2); continue; }
        const bed = Math.floor((v + bedOff) / 19), gy = Math.floor(wy / 17), q = hash(gx, gy, 93);
        if (q > 0.84) {
          const dx = wx - gx * 23 - 6 - hash(gx, gy, 95) * 11, dy = (wy - gy * 17 - 5 - hash(gx, gy, 96) * 7) * (1.2 + hash(gx, gy, 97) * 0.9);
          if (dx * dx + dy * dy < (2 + (q - 0.84) * 34) ** 2) { put(wx, wy, SLATE, dx / 10, dy / 10, dim, 2, 0.3 * dim); continue; }
        }
        put(wx, wy, EARTH[((bed % 3) + 3) % 3], 0, hash(wx >> 2, wy >> 1, 94) > 0.9 ? -0.6 : 0, dim, 2, 0.62 * dim);
      }
    }
  },
  bellframe(_p, x, y) { box(x - 40, y - 12, 80, 5, WOOD[1]); for (let s = -1; s < 2; s += 2) for (let j = 0; j < 40; j++) box(x + s * ((30 + j / 4) | 0), y - 8 + j, 4, 1, WOOD[0]); },
  rope(p, x, y) { rope(x, y - 16, y + p.len! * 16); },
  bellropes(p, x, y) { for (let i = 0; i < p.n!; i++) rope(x + i * 22, y - 20, y + 60 + i * 34); },
  wheel(_p, x, y) {
    for (let a = 0; a < 360; a++) {
      const c = Math.cos(a / 57.3), s = Math.sin(a / 57.3);
      for (let r = 26; r < 31; r++) put(x + c * r, y + s * r, WOOD[r < 28 ? 0 : 3], c * 0.7, s * 0.7, 0.95);
      if (a % 45 === 0) for (let r = 4; r < 27; r++) { put(x + c * r, y + s * r, WOOD[1], 0, -0.4, 0.9); put(x + c * r + 1, y + s * r, WOOD[0], 0, 0.4, 0.9); }
    }
  },
  /* it lies on floors that break: a piece with nothing under it is gone */
  rubble(p, x, y, t) { heap(p, x, y, (a, b, s, i) => solid(Math.floor((a + s / 2) / 16), y >> 4) && box(a, b - s * 0.7, s + 4, s, i % 4 ? t.stone[i & 3] : WOOD[i & 3])); },
  bonepile(p, x, y) { heap(p, x, y, (a, b, s, i) => { if (i % 3) box(a, b - 3, s + 5, 3, BONE_D); else skull(a, b - 8, 1); }); },
  waxheap(p, x, y) { heap(p, x, y, (a, b) => round((x + (a - x) / 3) | 0, b - 4, 5, (5 + y - b) | 0, WAX)); },
  desk(_p, x, y) { box(x - 22, y - 16, 45, 4, WOOD[3]); box(x - 19, y - 12, 4, 12, WOOD[0]); box(x + 16, y - 12, 4, 12, WOOD[0]); box(x - 12, y - 19, 14, 3, PAPER); candle(x + 12, y - 16, 5); },
  ladder(p, x, y) { for (let j = 0; j < p.h! * 16; j++) { put(x - 5, y - j, WOOD[3], -0.5); put(x - 4, y - j, WOOD[1], 0.5); put(x + 5, y - j, WOOD[3], -0.5); put(x + 6, y - j, WOOD[1], 0.5); if (j % 10 === 4) box(x - 4, y - j, 10, 2, WOOD[1]); } },
  robes(p, x, y) {
    for (let j = 0; j < 54; j++) for (let i = -9; i <= 9; i++) if (Math.abs(i) <= 4 + j / 11) put(x + i, y - 70 + j, CLOTH[p.x & 1], Math.sin(i * 1.2 + j / 30) * 0.7, 0, 0.9, 0);
    box(x - 12, y - 72, 25, 3, IRON);
  },
  pews(_p, x, y) { for (let k = 0; k < 2; k++) { box(x - 40 + k * 44, y - 14, 34, 4, WOOD[1]); box(x - 40 + k * 44, y - 26, 4, 26, WOOD[2]); } },
  altar(_p, x, y, t) {
    box(x - 30, y - 5, 61, 5, t.v); box(x - 20, y - 22, 41, 17, t.stone[1]); box(x - 24, y - 27, 49, 5, t.v);
    for (let j = 0; j < 14; j++) for (let i = -9; i <= 9; i++) if (j < 11 || (i + 20) % 4 < 2) put(x + i, y - 27 + j, j > 8 && j < 11 ? BONE_D : CLOTH[1], Math.sin(i * 1.1) * 0.5, j ? 0 : -0.7);   /* a runner with a fringe */
    candle(x - 20, y - 27, 7); candle(x - 15, y - 27, 4); candle(x + 12, y - 27, 5); candle(x + 17, y - 27, 9);
  },
  chest(_p, x, y) { box(x - 14, y - 13, 28, 13, WOOD[1]); box(x - 14, y - 17, 28, 5, WOOD[3]); box(x - 2, y - 14, 5, 6, IRON); },
  saint(_p, x, y, t) {
    const c = mix(t.v, BONE_D, 0.3); box(x - 15, y - 10, 31, 10, t.v);
    for (let j = 0; j < 58; j++) { const hw = j < 9 ? 5 : (6 + j / 9) | 0; for (let i = -hw; i <= hw; i++) put(x + i, y - 68 + j, c, i / (hw + 0.5) + Math.sin(i * 1.4) * 0.2, j === 0 ? -0.7 : 0); }
  }
};

/* ── what holds a light: every lamp has a body. x = its middle, y = the middle of its tile ── */
export const LAMPS: Partial<Record<LampKind, (l: Lamp, x: number, y: number) => void>> = {
  stand(l, x, y) {
    let f = l.y; while (f < l.y + 6 && !solid(l.x, f) && cellAt(l.x, f) !== 4) f++;
    const fy = f * 16;
    box(x - 1, y, 3, fy - y, IRON);
    for (let j = 0; j < 6; j++) for (let s = -1; s < 2; s += 2) box(x + s * ((2 + j * 1.3) | 0), fy - 6 + j, 2, 2, IRON);
    for (let i = -11; i <= 11; i++) box(x + i, y + 1 + Math.round(3 * (1 - (i / 11) ** 2)), 1, 2, IRON);
    candle(x - 11, y + 1, 6); candle(x - 1, y - 3, 8); candle(x + 9, y + 1, 6);
  },
  candle(_l, x, y) { box(x - 6, y + 8, 13, 3, WOOD[3]); candle(x - 4, y + 8, 5); candle(x, y + 8, 9); candle(x + 4, y + 8, 4); },
  lantern(l, x, y) {
    chain(x, ceiling(l.x, l.y), y - 10);
    /* dim muted glass dome enclosing the flame inside the iron cage */
    for (let j = -7; j <= 7; j++) for (let i = -4; i <= 4; i++) {
      const pane = i === -3 && j > -6 && j < 6 ? GLASS[2] : i === -2 || i === 3 ? GLASS[1] : GLASS[0];
      put(x + i, y + j, pane, i / 5, j / 10, i < 0 ? 0.85 : 0.7, 1);
    }
    box(x - 6, y - 10, 13, 3, IRON); box(x - 6, y + 8, 13, 3, IRON); box(x - 6, y - 8, 2, 17, IRON); box(x + 5, y - 8, 2, 17, IRON);
    candle(x, y + 8, 6);
  },
  wax(_l, x, y) { for (let i = 0; i < 9; i++) { const far = Math.abs(i - 4) >= 3; candle(x - 58 + i * 14 + ((hash(i, 3) * 5) | 0), y + (far ? 62 : 29), (5 + hash(i, 9) * 9) | 0, 4); } }
};
