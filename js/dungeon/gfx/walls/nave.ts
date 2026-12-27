import { HOLE, IRON, MORTAR, WOOD, deep, hash, lay, mod, px, type Bay, type RGB, type Wall } from '../paint.ts';
/* d3, the finished example for the other walls. Five windows, no two alike: the middle one is the room's landmark, an angel with a bell in its hands; the one left of it was knocked out,
   the one right of it somebody nailed shut. All of it unlit: what shines at night is `glow` (the last number of lay), nothing else. */
const GLASS: readonly RGB[] = [[44, 84, 100], [82, 132, 134], [36, 60, 92], [84, 48, 76]];
const SKIN: RGB = [150, 134, 124], ROBE: readonly RGB[] = [[104, 52, 78], [82, 42, 74], [62, 44, 88]], WING: readonly RGB[] = [[96, 118, 142], [70, 92, 124]], GOLD: RGB = [150, 124, 70], NIGHT: RGB = [14, 11, 26];

/** which piece of glass: 0 the ground, 1 the halo, 2 face and hands, 3 hair, 4..6 the robe's folds, 7 and 8 the wings' feathers, 9 the bell */
function angel(u: number, v: number): number {
  v -= 24;   /* its face stays under the chandelier that swings before it */
  const a = Math.abs(u), head = Math.hypot(u, v + 9);
  if (v > 26 && v < 47) { const q = (v - 27) / 19; if (v < 45 ? a < 4 + q * q * 6 : a < 11) return 9; }
  if (v > 21 && v <= 27 && a < 7) return 2;
  if (head < 7) return v < -12 ? 3 : 2;
  if (head < 10 && v < 0) return 3;
  if (v >= -1 && a < 8 + v * 0.21 + (v > 14 && v < 34 ? (10 - Math.abs(v - 24)) * 0.5 : 0)) return a < 5 + v * 0.05 ? 4 : u < 0 ? 5 : 6;
  if (Math.hypot(u, v + 8) < 23) return 1;
  const w = Math.hypot((a - 24) / 15, (v - 30) / 44); if (w < 1 && a > 9) return 7 + (Math.floor((v + a * 0.7) / 11) & 1);
  return 0;
}
function pane(x: number, y: number, u: number, v: number, k: Bay, id: number): void {
  const far = Math.sqrt(u * u + v * v * 0.3025), glow = 0.62 * Math.max(0.16, 1 - far / (k.half * 2.1)), p = x + y, q = x - y + 9000;
  if (id > 1) { lay(id === 2 ? SKIN : id === 3 ? ROBE[2] : id < 7 ? ROBE[id - 4] : id < 9 ? WING[id - 7] : GOLD, 0, 0, 1, id > 6 && id < 9 ? glow * 0.8 : glow); return; }
  const t = hash((p / 27) | 0, (q / 27) | 0, k.i + 3); lay(GLASS[id ? 1 : t > 0.82 ? 3 : t > 0.45 ? 2 : 0], 0, 0, 1, glow);
}
/** px inside the hole somebody (or something) made, by a ragged edge */
const hole = (u: number, v: number): number => { const a = Math.atan2(v - 46, u + 6); return 27 + hash(Math.floor(a * 2.6), 41) * 15 + hash(Math.floor(a * 7), 42) * 5 - Math.hypot(u + 6, (v - 46) * 0.8); };
/** the boards over the fourth window: which one, or -1; each leans its own way */
function board(u: number, v: number): number { for (let n = 0; n < 3; n++) { const w = v - 30 - n * 23 - Math.round(u * [0.09, -0.05, 0.12][n]); if (w >= 0 && w < 12 && Math.abs(u - [3, -2, 1][n]) < 47 + hash(n, w >> 2, 43) * 5) return n * 16 + w; } return -1; }

export const wall: Wall = {
  tint: [66, 58, 116], k: 0.45, brick: [28, 13], bay: 9, half: 3.4, floor: 69, ceil: 50,
  inside(x, y, u, d, k) {
    const v = Math.round(y - k.spring), sill = k.fl - 78, kind = k.i === 11 ? 1 : k.i === 10 ? 2 : k.i === 12 ? 3 : 0;
    if (y > sill + 4) { deep(x, y, k); if (y < sill + 9) px.ao *= 0.7; else if (hash(x >> 2, k.i, 44) > 0.8 && y < sill + 12 + hash(x >> 2, k.i, 45) * 40) px.ao *= 0.74; return; }   /* the sill's shade, and what ran down from it */
    if (y > sill) { lay(k.tone.v, 0, y === sill + 1 ? -0.7 : 0.3, 0.9); return; }
    if (kind === 3) { const b = board(u, v); if (b >= 0) { const w = b & 15, n = b >> 4, nail = Math.abs(Math.abs(u) - 41) < 1 && (w === 3 || w === 4 || w === 8 || w === 9); lay(nail ? IRON : WOOD[(n + 1) & 3], nail ? -0.5 : 0, w === 0 ? -0.75 : w > 10 ? 0.6 : (w === 5 && hash(x >> 4, n, 46) > 0.35) ? 0.4 : 0, w === 5 ? 0.8 : 0.95); return; } }
    if (kind === 2) {
      const h = hole(u, v);
      if (h > 0) {   /* the night, bent lead at its rim, splinters still standing in the sill */
        const lead = mod(x + y, 9) === 0 || mod(x - y, 9) === 0, up = sill - y, tooth = 3 + hash(x >> 3, 47) * 13 - Math.abs(mod(x, 8) - 4) * 2.4;
        if (h < 9 && lead && hash((x + y) >> 4, (x - y) >> 4, 48) > 0.35) lay(MORTAR, 0.3, 0.2, 0.9); else if (up < tooth) lay(GLASS[(x >> 3) & 1 ? 0 : 2], 0, 0, 1, 0.42); else lay(h < 3 ? HOLE : NIGHT, 0, 0, 0.8); return;
      }
    }
    if (d < 2) { lay(MORTAR, 0, 0, 0.9); return; }
    const foil = Math.hypot(u, v + 8), id = kind === 1 ? angel(u, v) : foil < k.half * 0.42 ? 1 : 0;
    /* lead: round every piece, and the net over the plain ground */
    if (kind === 1 ? angel(u + 1, v) !== id || angel(u, v + 1) !== id : Math.abs(foil - k.half * 0.42) < 1.4) { lay(MORTAR, 0, 0, 0.9); return; }
    if (id < 2 && (Math.abs(u) < 1.5 || (x + y) % 9 === 0 || (x - y + 9000) % 9 === 0) || v % 34 === 33) { lay(MORTAR, 0, 0, 0.9); return; }
    if (hash(((x + y) / 9) | 0, ((x - y + 9000) / 9) | 0, k.i) > (id > 1 ? 0.985 : 0.95)) { lay(HOLE, 0, 0, 0.5); return; }
    pane(x, y, u, v, k, id);
  },
  /* damage with a cause: a crack from the broken window up into the vault, damp down the piers, soot over the two stands */
  outside(x, y, u, d, k) {
    if (k.i === 10 && y < k.spring - 20) { const c = 20 + Math.round((k.spring - y) * 0.32) + ((hash(y >> 3, 49) * 7) | 0), w = u - c; if (w >= 0 && w < 2) { lay(MORTAR, 0, 0, 0.6); return; } if (w === 2) px.nx = -0.7; }
    if (d < -7 && hash(x >> 2, 50) > 0.72 && y > k.ce + hash(x >> 2, 51) * 120 && y < k.ce + 90 + hash(x >> 2, 52) * 190) px.ao *= 0.76;
    const s = Math.min(Math.abs(x - 1464), Math.abs(x - 1912)), h = 1058 - y; if (h > 0 && h < 96 && s < 9 + h * 0.13 + hash(x >> 2, y >> 3, 53) * 6) px.ao *= 0.62 + h * 0.003;
  }
};
