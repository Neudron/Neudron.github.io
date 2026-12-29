/* What moves or changes: bell, gate, pipe, chandelier, cage, raft, valve, rope, the dash walls, the great bell, the bone door, and what you find.
   A skin is a small picture with a form, like the walls: painted once, then lit px by px in the same pass as the stone, shadows included. No tint, no sprite over the light.
   SHOW[kind] runs for every live thing on the screen, once a frame: it says which picture goes where, in whole world px.
   What you stand on is the collision box: its top edge is one px that glows .3, and the picture is as wide as the box. */
import { BONE, BONE_D, BRONZE, HOLE, INK, IRON, WAX, WOOD, box, brick, drop, hash, mix, put, px, round, skull, veil, type RGB } from './paint.ts';
import { candle, chain, rope } from './things.ts';
import { TONES } from './bake.ts';
import { bellDust, drawFx, FLAME_DISC, landDust, submergedAt, watchBreak, waterClear, waterLine } from './fx.ts';
export { FLAME_DISC as HALO };
import { circle, sway } from '../kinds/bell.ts';
import type { Kind, Live } from '../types.ts';

/** w x h px, its origin (ox, oy) px in from the top left; paint() draws round (0, 0) with the calls of paint.ts */
export interface Skin { w: number; h: number; ox: number; oy: number; paint(): void; /** where it lies on the sheet, once it was shown */ u?: number; v?: number; }
export const skin = (w: number, h: number, ox: number, oy: number, paint: () => void): Skin => ({ w, h, ox, oy, paint });
/** what a SHOW gets to draw with (layer.ts) */
export interface Stage {
  /** the skin with its origin at (x, y); y0..y1 = only these rows of it, counted from its origin */
  put(s: Skin, x: number, y: number, y0?: number, y1?: number): void;
  /** the same, hung by its top: its lowest row stands dx px aside, the rows between follow in whole px */
  lean(s: Skin, x: number, y: number, dx: number): void;
  /** a burning wick with its foot at (x, y); size 0..1 */ flame(x: number, y: number, size?: number): void;
  /** a lamp it carries, world px (light.ts LOOK) */ light(kind: string, x: number, y: number, r: number): void;
  /** px, the under side of the stone over this tile */ ceiling(tx: number, ty: number): number;
  /** whose stone a tile is */ zone?(tx: number, ty: number): number;
  /** the kernel's own body of a thing that has one: js/core/cel.ts */ body(e: Live): any;
  /** ticks, 60 a second; stands still for reduced motion */ readonly t: number;
}
type Show = (e: Live, x: number, y: number, s: Stage) => void;
/* a picture that depends on a number or a place, made once for each */
function each(make: (n: number) => Skin): (n: number) => Skin { const m = new Map<number, Skin>(); return (n) => { let s = m.get(n); if (!s) m.set(n, s = make(n)); return s; }; }
/** the edge a foot stands on */
const lip = (x: number, y: number, w: number, c: RGB = BONE): void => { for (let i = 0; i < w; i++) { put(x + i, y, c, 0, -0.85, 1, 2, 0.55); put(x + i, y + 1, c, 0, -0.6, 1, 2, 0.25); } };
/** the one draught every hanging thing shares, px: a·sin(2πt/280 + x/90) */
export const draught = (x: number, t: number, a = 2): number => t ? Math.round(a * Math.sin(2 * Math.PI * t / 280 + x / 90)) : 0;

/* chain and rope in lengths of 192 (chain() repeats every 12 px, rope() every 6), so the sheet keeps room */
const LINK = 192, CHAIN = skin(8, LINK, 3, 0, () => chain(0, 0, LINK - 4)), ROPE = skin(4, LINK, 0, 0, () => rope(0, 0, LINK));
/** from y0 down to y1, its foot dx px aside */
function strand(s: Stage, k: Skin, x: number, y0: number, y1: number, dx = 0): void {
  const n = y1 - y0; if (n <= 0) return;
  for (let a = 0; a < n;) { const at = Math.round(dx * a / n); let b = a + 1; while (b < n && b % LINK && Math.round(dx * b / n) === at) b++; s.put(k, x + at, y0 + a - a % LINK, a % LINK, a % LINK + b - a); a = b; }
}
/** a chain from the stone overhead down to y */
function hang(s: Stage, x: number, y: number, tx: number, ty: number, dx = 0): void { strand(s, CHAIN, x, s.ceiling(tx, ty), y, dx); }

/* a bell of 14 k px, its mouth 22 k wide. top = where it hangs */
function bellShape(k: number): void {
  const hh = Math.round(14 * k), top = 5 * k, bot = 11 * k; box(-2 * k, -3 * k, 4 * k, 3 * k, IRON);
  for (let j = 0; j < hh; j++) {
    const q = j / hh, hw = Math.round(top + (bot - top) * (q < 0.75 ? q * q * 0.9 : 0.5 + (q - 0.75) * 2)), bead = j === hh - ((3 * k) | 0) || j === (3 * k | 0);
    for (let i = -hw; i <= hw; i++) put(i, j, BRONZE[bead || j === hh - 1 ? 3 : i < -hw * 0.3 ? 1 : 0], i / (hw + 0.5), j === 0 || bead ? -0.7 : j === hh - ((3 * k) | 0) + 1 ? 0.6 : 0);
  }
  box(-k, hh, 2 * k, 3 * k, IRON);
}
const BELL = skin(34, 32, 17, 6, () => bellShape(1.4)), BELL2 = skin(48, 44, 24, 8, () => bellShape(2));

const BARS = each((h) => skin(16, h, 0, 0, () => {
  for (let i = 0; i < 3; i++) box(1 + i * 6, 0, 3, h - 5, IRON, 1, 2);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) box(2 + i * 6 - (j < 2 ? 1 : 0), h - 5 + j, j < 2 ? 3 : 1, 1, IRON, 1, 2);
  for (let j = 6; j < h - 6; j += 18) { box(0, j, 16, 3, IRON, 1, 2); for (let i = 0; i < 3; i++) put(2 + i * 6, j + 1, BONE_D, 0, -0.5, 1, 2); }
}));
/* the lid of the shaft, in 8 px pieces so it can slide under the lintel */
const GRATE = skin(8, 14, 0, 0, () => { box(0, 0, 8, 4, IRON, 1, 2); box(2, 4, 3, 10, IRON, 1, 2); lip(0, 0, 8); });

const TIN: readonly RGB[] = [[84, 82, 100], [150, 146, 160], [116, 112, 132], [92, 90, 110]];
const pipes = (h: number, mouth: boolean): Skin => skin(48, h, 0, 0, () => {
  for (let k = 0; k < 3; k++) {
    const x = 8 + k * 16; round(x, 4, 7, h - 4, TIN, 1, 2);
    if (mouth) { for (let j = 0; j < 9; j++) for (let i = (-4 + j / 3) | 0; i <= 4 - j / 3; i++) put(x + i, 27 - j, HOLE, 0, 0.6, 1, 2); box(x - 5, 28, 11, 2, TIN[1], 1, 2); }
  }
  box(0, 1, 48, 4, BRONZE[0], 1, 2); box(0, 5, 48, 1, INK, 0.6, 2); lip(0, 0, 48);
});
const PIPE = pipes(192, true), STUB = pipes(48, false);

/* 64 px wide, its candles on the box's top */
const CHANDELIER = skin(64, 36, 32, 26, () => {
  for (let s = -1; s < 2; s += 2) for (let i = 0; i < 26; i++) box(s * i - (s < 0 ? 1 : 0), -18 + i * 0.6, 2, 2, IRON);
  box(-2, -22, 4, 5, IRON);
  box(-32, 0, 64, 4, BONE_D, 1, 2); box(-28, 4, 56, 3, IRON, 1, 2); lip(-32, 0, 64);
  for (let i = -24; i <= 24; i += 12) { box(i, 7, 1, 2, IRON); put(i, 9, BONE, 0, -0.4); }
  for (const i of ARMS) { box(i - 1, -1, 5, 1, BRONZE[1]); candle(i, 0, 5); }
}), ARMS = [-30, -15, 14, 29];
const CAGE = skin(48, 40, 0, 34, () => {
  for (let i = 0; i < 6; i++) box(2 + i * 8.4, -29, 2, 29, IRON);
  box(0, -32, 48, 3, IRON); box(8, -34, 32, 2, IRON); box(21, -34, 6, 2, BRONZE[1]);
  box(0, 0, 48, 5, WOOD[3], 1, 2); for (let i = 3; i < 48; i += 9) put(i, 2, IRON, 0, -0.6, 1, 2); box(0, 5, 48, 1, IRON, 0.7, 2); lip(0, 0, 48);
});
/* 16 px tall so deck lip stays at e.y * 16 (collision top, hero's feet planted) while timber logs sit down in the waterline at (e.y + 1) * 16 */
const RAFT = each((w) => skin(w * 16, 16, 0, 0, () => {
  const pw = w * 16;
  box(0, 0, pw, 4, WOOD[3], 1, 2);
  box(0, 4, pw, 3, WOOD[0], 0.9, 2);
  for (let i = 0; i < w * 2; i++) {
    const lx = i * 8 + 1, c = i & 1 ? WOOD[1] : WOOD[0];
    box(lx, 7, 6, 7, c, 0.95, 2);
    box(lx, 14, 6, 2, WOOD[2], 0.75, 2);
    put(lx, 7, WOOD[3], -0.5, -0.5, 1, 2);
  }
  for (let i = 6; i < pw; i += pw - 15) for (let j = 0; j < 14; j++) box(i, j, 3, 1, j & 1 ? BONE_D : WOOD[2], 1, 2);
  lip(0, 0, pw);
}));
const SPINE: readonly RGB[] = [[104, 56, 62], [118, 100, 80], [82, 72, 108]];
const CRUMB = each((w) => skin(w * 16, 9, 0, 0, () => { for (let i = 0; i < w * 16; i++) for (let j = 0; j < 8; j++) { const n = (i / 11) | 0; put(i, j + (n & 1), i % 11 ? SPINE[n % 3] : HOLE, 0, j === 0 ? -0.8 : 0, 1, 2, j === 0 ? 0.3 : 0); } }));
const VALVE_D: RGB = [76, 48, 46], VALVE_M: RGB = [112, 56, 52], VALVE_L: RGB = [146, 108, 86];
/* n = 0..6 steps of 15 degrees; recessed oxidized bronze-red rim, tapered spokes, collared hub and turned bone grip */
const VALVE = each((n) => skin(32, 48, 16, 16, () => {
  /* pedestal post with recessed shadow side, bronze collar under hub, and riveted base flange */
  box(-2, 2, 4, 27, IRON);
  for (let j = 2; j < 28; j++) put(1, j, mix(IRON, HOLE, 0.38), 0.7, 0, 0.85);
  box(-3, 4, 6, 3, BRONZE[0]); box(-3, 4, 6, 1, BRONZE[3]);
  box(-6, 28, 12, 3, IRON); box(-5, 27, 10, 1, BRONZE[0]);
  put(-4, 29, BONE_D, 0, -0.5); put(3, 29, BONE_D, 0, -0.5);
  const turn = n * 15;
  /* tapered iron/bronze spokes under the rim */
  for (let a = 45; a < 360; a += 90) {
    const c = Math.cos((a + turn) / 57.3), s = Math.sin((a + turn) / 57.3);
    for (let r = 3; r <= 10; r++) {
      const sx = c * r, sy = s * r;
      put(sx, sy, r < 6 ? BRONZE[0] : IRON, -s * 0.4, c * 0.4, 0.9);
      put(sx + (-s * 0.6), sy + (c * 0.6), mix(IRON, HOLE, 0.3), s * 0.4, -c * 0.4, 0.72);
    }
  }
  /* recessed wheel rim: dark inner bevel, muted crimson-bronze body, subtle upper-left catchlight */
  for (let a = 0; a < 360; a += 3) {
    const c = Math.cos((a + turn) / 57.3), s = Math.sin((a + turn) / 57.3), topLeft = c + s < -0.2;
    put(c * 9.5, s * 9.5, VALVE_D, -c * 0.8, -s * 0.8, 0.68);
    put(c * 11, s * 11, topLeft ? mix(VALVE_M, VALVE_L, 0.25) : VALVE_M, c * 0.3, s * 0.3, 0.95);
    put(c * 12.4, s * 12.4, topLeft ? VALVE_L : VALVE_D, c * 0.8, s * 0.8, topLeft ? 1 : 0.76);
  }
  /* recessed center hub: outer bronze collar, dark dish, bone-bronze nut */
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    const d = Math.hypot(i, j);
    if (d <= 3.5) put(i, j, d > 2.4 ? BRONZE[i + j < 0 ? 3 : 0] : d > 1.2 ? mix(IRON, HOLE, 0.42) : BONE_D, i / 3.5, j / 3.5, d > 2.4 ? 0.95 : 0.72);
  }
  /* turned chamfered bone grip with bronze stem collar */
  const gc = Math.cos((turn - 90) / 57.3), gs = Math.sin((turn - 90) / 57.3);
  put(Math.round(gc * 12), Math.round(gs * 12), BRONZE[1], gc * 0.6, gs * 0.6);
  const hx = Math.round(gc * 13.5), hy = Math.round(gs * 13.5);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    if (Math.abs(i) === 1 && Math.abs(j) === 1) continue;
    put(hx + i, hy + j, j < 0 || i < 0 ? BONE : j > 0 ? BRONZE[0] : BONE_D, i * 0.7, j * 0.7, j > 0 ? 0.75 : 1);
  }
}));
/* cracked stone or a cracked bookcase, by its tile */
const dashwalls = new Map<string, Skin>();
function dashwall(e: Live): Skin {
  const id = e.x + ',' + e.y; let s = dashwalls.get(id); if (s) return s;
  const w = (e.w || 1) * 16, h = (e.h || 1) * 16, X = e.x * 16, Y = e.y * 16, t = TONES[Math.min(10, e.z)], books = e.tile === 'b';
  dashwalls.set(id, s = skin(w, h, 0, 0, () => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      brick(X + i, Y + j, books ? WOOD : t.stone, 16, 10);
      const course = Math.floor((Y + j) / 10);
      const cx = Math.floor(w / 2) + (((course * 5 + (e.x & 7)) % 5) - 2) * 3;
      const onMortar = (Y + j) % 10 === 0 && Math.abs(i - cx) <= 4;
      const onStep = Math.abs(i - cx) < 1 && (Y + j) % 10 < 9;
      const spur = Math.abs((i + j) % 23) < 1 && hash(i >> 2, j >> 2) > 0.55;
      if (onStep || onMortar || spur) { px.r = BONE[0]; px.g = BONE[1]; px.b = BONE[2]; }
      if (j === 0) { px.ny = -0.85; px.glow = 0.3; }
      drop(i, j, 2);
    }
  }));
  return s;
}
const BENCH = skin(38, 14, 18, 0, () => { box(-18, 0, 36, 4, WOOD[3]); box(-14, 4, 4, 8, WOOD[0]); box(10, 4, 4, 8, WOOD[0]); box(-10, 8, 20, 2, WOOD[2]); lip(-18, 0, 36, BONE_D); });

/* ── the bell that fell. Its mouth is the width of its collision box, its shoulders are the top of it; the joists of the floors it broke lie across the corners ── */
const VERD: RGB = [74, 116, 100], VERD_D: RGB = [58, 92, 84], EDGE: RGB = [176, 158, 112];
const BH = 144;
const bellHalf = (j: number): number => {
  const k = j / BH;
  if (k < 0.09) return 44 + Math.sqrt(k / 0.09) * 20;
  if (k < 0.62) return 64 + (k - 0.09) * 22;
  if (k < 0.95) return 76 + ((k - 0.62) / 0.33) ** 1.7 * 34;
  return 112;
};
/** one worn letter of 7 x 12: two or three strokes, their serifs, and what the years took */
function letter(n: number, x: number, y: number): boolean {
  if (n % 7 === 5 || x < 0 || x > 6 || y < 0 || y > 11) return false;
  if (hash((x >> 1) + n * 7, y >> 1, 17) > 0.8) return false;
  const a = hash(n, 1, 11), b = hash(n, 2, 11);
  if (x < 2) return y > (a > 0.8 ? 4 : 0);
  if (x > 4) return b > 0.25 && y < (b > 0.75 ? 7 : 11);
  return y < 2 ? a > 0.35 : y > 9 ? b > 0.6 : (y === 5 || y === 6) ? hash(n, 3, 11) > 0.5 : a * b > 0.55 && x === 3;
}
const MOULD = [10, 16, 34, 54, 104, 128, 134];
const GREAT = skin(232, 172, 116, 26, () => {
  /* the crown: three loops it hung from */
  for (const [cx, r] of [[-22, 11], [0, 15], [22, 11]]) for (let a = 180; a <= 360; a += 2) { const c = Math.cos(a / 57.3), s = Math.sin(a / 57.3); for (let q = r - 5; q <= r; q++) put(cx + c * q, 2 + s * q * 1.3, BRONZE[q === r ? 3 : 1], c * 0.8, s * 0.8, 1, 2); }
  for (let j = 0; j < BH; j++) {
    const hw = Math.round(bellHalf(j)), slope = bellHalf(j + 2) - bellHalf(Math.max(0, j - 2));
    let mould = 9; for (const m of MOULD) if (j >= m && j < m + 4) mould = j - m;
    for (let i = -hw; i <= hw; i++) {
      const u = i / (hw + 1), round_ = Math.asin(u) * hw;   /* px along the bronze, so letters narrow toward the sides */
      let c: RGB = BRONZE[u < -0.72 ? 0 : u < -0.3 ? 1 : u < 0.45 ? 0 : 2], ny = j < 6 ? -0.75 + j * 0.1 : -Math.min(0.55, slope * 0.11), ao = 1, glow = 0;
      if (hash((i + 400) >> 2, j >> 2, 13) > 0.86) c = mix(c, BRONZE[2], 0.45);   /* cast skin, not paint */
      if (mould < 4) { c = BRONZE[mould === 0 ? 3 : mould === 3 ? 2 : 1]; ny = mould === 0 ? -0.85 : mould === 3 ? 0.75 : 0; ao = mould === 3 ? 0.7 : 1; }
      if (j >= 20 && j < 34) {
        const g = Math.floor((round_ + 500) / 10), x = Math.floor(round_ + 500) - g * 10, y = j - 21;
        if (letter(g, x, y)) { c = mix(c, HOLE, 0.55); ny = 0.35; ao = 0.72; }
        else if (letter(g, x, y - 1)) { c = EDGE; ny = -0.8; }
      }
      /* green only where water ran: down from under a moulding, in a few places */
      for (let q = 1; q < 6; q += 2) {
        const top = MOULD[q] + 4, col = Math.floor((round_ + 500) / 3), h = hash(col, q, 31);
        if (h > 0.8 && j >= top && j < top + (h - 0.8) * 190 && mould > 3) c = j - top < 3 || h > 0.91 ? VERD : mix(c, VERD_D, 0.8);
      }
      if (j === 0) { c = EDGE; ny = -0.85; glow = 0.3; }
      put(i, j, c, u * 0.93, ny, ao, 2, glow);
    }
  }
  /* the crack: bevelled dark bronze inner walls, shadowed bronze core (no pure #000 cutout), worn lip highlight */
  const CRACK_CORE = mix(BRONZE[0], INK, 0.72), CRACK_WALL = mix(BRONZE[0], HOLE, 0.45), CRACK_RIM = mix(BRONZE[1], EDGE, 0.35);
  for (let j = 6; j < BH; j++) {
    const k = (j - 6) / (BH - 6), mid = 36 - k * 22 + Math.sin(j / 8.5) * 5 + (hash(j >> 2, 5, 33) - 0.5) * 7, wide = k < 0.25 ? 1 : Math.round(1 + ((k - 0.25) / 0.75) ** 1.4 * 14 + hash(j >> 1, 6, 33) * 2);
    const xL = Math.round(mid - wide / 2);
    if (k <= 0.25) {
      put(xL, j, CRACK_WALL, 0.5, 0, 0.45, 2);
      put(xL - 1, j, BRONZE[0], -0.6, 0, 0.78, 2);
      put(xL + 1, j, mix(BRONZE[1], BRONZE[0], 0.5), 0.6, 0, 0.85, 2);
    } else {
      for (let i = 0; i < wide; i++) {
        const edgeL = i === 0 || (wide > 5 && i === 1), edgeR = i === wide - 1 || (wide > 7 && i === wide - 2);
        const wall = edgeL || edgeR;
        const innerC: RGB = edgeL ? (i === 0 ? CRACK_WALL : BRONZE[2]) : edgeR ? (i === wide - 1 ? mix(BRONZE[0], CRACK_WALL, 0.55) : CRACK_WALL) : CRACK_CORE;
        put(xL + i, j, innerC, edgeL ? 0.75 : edgeR ? -0.75 : 0, wall ? 0.15 : 0, i === 0 ? 0.62 : i === 1 ? 0.48 : edgeR ? 0.52 : 0.28, 2);
      }
      /* subtle stepped outer bronze lip bevels instead of stark 1 px contrast */
      put(xL - 1, j, CRACK_RIM, -0.82, -0.25, 0.96, 2);
      put(xL - 2, j, BRONZE[1], -0.4, -0.1, 0.9, 2);
      put(xL + wide, j, BRONZE[3], 0.82, -0.15, 0.94, 2);
      put(xL + wide + 1, j, BRONZE[0], 0.45, 0, 0.86, 2);
    }
  }
  /* continuous connected hairline fracture branching left from the main crack (no stray floating dots) */
  let bx = Math.round(36 - ((64 - 6) / (BH - 6)) * 22 + Math.sin(64 / 8.5) * 5 + (hash(64 >> 2, 5, 33) - 0.5) * 7) - 3;
  for (let by = 64; by < 86; by++) {
    const step = by % 3 === 0 ? 2 : 1;
    for (let s = 0; s < step; s++) {
      put(bx - s, by, CRACK_WALL, 0.3, 0.2, 0.48, 2);
      put(bx - s, by - 1, BRONZE[0], -0.4, -0.5, 0.78, 2);
    }
    bx -= step;
  }
  /* the joists it took with it, lying from shoulder to the box's edge */
  for (let s = -1; s < 2; s += 2) {
    for (let x = 46; x < 112; x++) { const end = x < 46 + hash(s + 2, 3) * 8; for (let j = end ? 2 : 0; j < (end ? 5 : 8); j++) put(s * x - (s < 0 ? 1 : 0), j, j === 0 ? BONE_D : WOOD[j === 3 && hash(x >> 4, s + 2) > 0.3 ? 2 : j < 3 ? 3 : 1], 0, j === 0 ? -0.85 : j === 7 ? 0.6 : 0, 1, 2, j === 0 ? 0.3 : 0); }
    for (let j = 8; j < 44; j++) box(s * (104 - (j - 8) * 1.1) - 3, j, 6, 1, WOOD[j % 11 === 0 ? 2 : 0], 0.9, 1);   /* a broken strut under it */
  }
  /* what it stands in */
  for (let i = 0; i < 70; i++) { const x = hash(i, 21) * 224 - 112, w = 3 + hash(i, 22) * 8, h = 2 + hash(i, 23) * (Math.abs(x) > 80 ? 7 : 3); box(x, BH - h, Math.min(w, 112 - x), h, i % 3 ? TONES[9].stone[i & 3] : BONE_D, 0.9, 1); }
});

const LINTEL = skin(32, 6, 0, 6, () => box(0, -6, 32, 6, TONES[10].v)), DOOR = skin(32, 48, 0, 0, () => {
  for (let i = 0; i < 6; i++) box(1 + i * 5, 0, 3, 48, i & 1 ? BONE_D : BONE, 1, 2);
  for (let j = 8; j < 48; j += 16) { box(0, j, 32, 3, IRON, 1, 2); for (let i = 3; i < 32; i += 10) put(i, j + 1, BONE, 0, -0.5, 1, 2); }
  skull(12, 18, 2, 1);
});

/* ── what you find: faceted wine-garnet reliquary heart in a recessed bronze-trimmed case ── */
const HEART_D: RGB = [72, 26, 38], HEART_M: RGB = [128, 42, 54], HEART_L: RGB = [178, 124, 116];
const HEART_ROWS = ['.bb.....bb.', '.lmma.mmma.', 'lmmmaammmdd', 'lmmmmmmmmdd', '.mmmmmmmdd.', '..mmmmmdd..', '...mmmdd...', '....mmd....', '.....b.....'];
const HEART_PAL: Record<string, RGB> = { b: BRONZE[1], d: HEART_D, m: HEART_M, a: mix(HEART_M, HEART_D, 0.5), l: HEART_L };
const CRYSTAL = skin(11, 10, 5, 5, () => HEART_ROWS.forEach((r, j) => {
  for (let i = 0; i < 11; i++) {
    const ch = r[i]; if (ch === '.') continue;
    const gl = ch === 'l' ? 0.38 : ch === 'b' ? 0.26 : ch === 'd' ? 0.1 : 0.22;
    const nx = ch === 'l' ? -0.65 : ch === 'd' ? 0.65 : (i - 5) / 8;
    put(i - 5, j - 4, HEART_PAL[ch], nx, (j - 4) / 7, ch === 'd' ? 0.68 : ch === 'a' ? 0.82 : 1, 2, gl);
  }
}));
/* the organ's little reliquary case: molded bronze frame, recessed cavity with stepped shadow & cradle, hinged doors with straps */
const SHUT = skin(24, 26, 12, 13, () => {
  box(-12, -13, 24, 26, WOOD[2]);
  /* recessed door panels */
  box(-11, -11, 10, 22, WOOD[1]); box(-10, -10, 8, 20, WOOD[3]); box(-9, -9, 6, 18, WOOD[0], 0.85);
  box(1, -11, 10, 22, WOOD[1]); box(2, -10, 8, 20, WOOD[3]); box(3, -9, 6, 18, WOOD[0], 0.85);
  /* center bronze lockplate + seam + corner hinges */
  box(-1, -11, 2, 22, BRONZE[0], 0.72);
  box(-2, -2, 4, 5, BRONZE[1]); put(0, 0, HOLE, 0, 0, 0.5);
  for (const hy of [-8, 6]) { box(-12, hy, 3, 2, IRON); box(9, hy, 3, 2, IRON); }
  /* stepped bronze cornice */
  box(-13, -15, 26, 2, BRONZE[3]); box(-12, -13, 24, 2, BRONZE[0], 0.82);
  for (let i = -1; i < 2; i++) box(i * 6 - 1, -3 - i * 3, 3, 3, BRONZE[3]);
});
const OPENED = skin(30, 26, 15, 13, () => {
  /* deep recessed cavity with inner wall bevel and dark backplate */
  box(-11, -13, 22, 26, mix(BRONZE[0], HOLE, 0.78), 0.42);
  box(-10, -11, 20, 22, mix(WOOD[2], HOLE, 0.65), 0.5);
  /* inner left/right wall thickness and top shadow overhang */
  box(-11, -12, 2, 24, mix(BRONZE[0], HOLE, 0.45), 0.58);
  box(9, -12, 2, 24, mix(WOOD[0], HOLE, 0.55), 0.52);
  box(-9, -12, 18, 2, INK, 0.35);
  /* recessed back molding frame + subtle bronze cradle below crystal */
  box(-8, -9, 16, 1, BRONZE[0], 0.48); box(-8, -9, 1, 18, BRONZE[0], 0.48); box(7, -9, 1, 18, BRONZE[0], 0.44);
  box(-5, 9, 10, 2, BRONZE[0], 0.78); box(-4, 8, 8, 1, BRONZE[3], 0.9);
  /* stepped bronze cornice + lower sill */
  box(-13, -15, 26, 2, BRONZE[3]); box(-12, -13, 24, 2, BRONZE[0], 0.82);
  box(-12, 11, 24, 2, WOOD[2], 0.88); box(-11, 10, 22, 1, BRONZE[0], 0.78);
  /* hinged doors with bronze straps and bone rivets */
  box(-15, -11, 4, 22, WOOD[3]); box(-15, -11, 1, 22, BRONZE[0], 0.85);
  box(11, -11, 4, 22, WOOD[1]); box(14, -11, 1, 22, BRONZE[0], 0.8);
  for (const hy of [-8, 6]) { box(-15, hy, 4, 2, IRON); box(11, hy, 4, 2, IRON); put(-13, hy, BONE_D, 0, -0.5); put(12, hy, BONE_D, 0, -0.5); }
});
const chest = (open: boolean): Skin => skin(30, 26, 15, 22, () => {
  box(-12, -10, 24, 10, WOOD[1], 1, 1); box(-12, -10, 24, 1, BRONZE[1]); box(-9, -10, 2, 10, IRON); box(7, -10, 2, 10, IRON);
  if (open) { box(-12, -20, 24, 8, WOOD[0], 0.8); box(-12, -21, 24, 2, WOOD[3]); box(-11, -13, 22, 3, HOLE, 0.5); for (let i = -9; i < 10; i += 3) put(i, -11 - (hash(i, 4) > 0.5 ? 1 : 0), [214, 170, 90], 0, -0.6, 1, 2, 0.4); }
  else { box(-12, -16, 24, 6, WOOD[3]); box(-10, -17, 20, 1, WOOD[3]); box(-9, -17, 2, 7, IRON); box(7, -17, 2, 7, IRON); box(-2, -12, 5, 5, BRONZE[1]); put(0, -10, HOLE); }
});
const CHEST = chest(false), CHEST_OPEN = chest(true);
const sitter = (up: boolean): Skin => skin(28, 30, 14, 30, () => {
  const R: RGB = [88, 76, 96], S: RGB = [156, 140, 128], hy = up ? -26 : -23, hx = up ? -1 : 1;
  for (let j = 0; j < 15; j++) box(-6 - (j >> 2), -17 + j, 11 + (j >> 1), 1, R);
  box(-2, -5, 13, 4, R); box(7, -4, 4, 4, S);   /* knees up */
  box(hx - 4, hy, 8, 8, S); box(hx - 5, hy - 1, 9, 3, [70, 66, 80]); box(hx + 2, hy + 6, 2, up ? 3 : 6, [170, 164, 158]);
  put(hx + 2, hy + 3, up ? BONE : HOLE, 0, 0, 1, up ? 3 : 1);
  for (let j = -12; j < -2; j += 2) put(-12 + (j & 3 ? 1 : 0), j, IRON, -0.5); box(-13, -2, 4, 2, IRON);
});
const SIT = sitter(false), SIT_UP = sitter(true);
/* one book of the shelf the wrong way up; taken, a gap */
const book = (there: boolean): Skin => skin(22, 18, 11, 18, () => {
  box(-11, -3, 22, 3, WOOD[3]); for (const [x, h, c] of [[-10, 12, 0], [-6, 13, 2], [7, 11, 1]]) { box(x, -3 - h, 3, h, SPINE[c]); box(x, -h, 3, 1, BRONZE[3]); }
  if (there) { box(-1, -15, 5, 12, [66, 110, 100], 1, 1); box(-1, -13, 5, 1, BONE); box(-1, -11, 5, 1, BONE); box(-1, -4, 5, 1, WAX[2]); } else box(-2, -14, 7, 11, HOLE, 0.5);
});
const BOOK = book(true), NOBOOK = book(false);
const casket = (open: boolean): Skin => skin(24, 24, 12, 24, () => {
  box(-9, -10, 18, 8, BRONZE[0]); box(-9, -10, 18, 1, BRONZE[3]); box(-8, -2, 3, 2, BRONZE[1]); box(5, -2, 3, 2, BRONZE[1]); box(-1, -8, 2, 4, IRON);
  if (open) { box(-9, -20, 18, 7, BRONZE[2], 0.8); box(-8, -12, 16, 2, HOLE, 0.4); } else { box(-9, -14, 18, 4, BRONZE[1]); box(-6, -16, 12, 2, BRONZE[1]); box(-1, -20, 2, 4, BRONZE[3]); box(-3, -19, 6, 1, BRONZE[3]); }
});
const CASKET = casket(false), CASKET_OPEN = casket(true);
/* a rope nobody can climb yet: coiled on its hook */
const COIL = skin(14, 22, 7, 0, () => { rope(-1, 0, 6); box(-3, 5, 6, 3, IRON); for (let k = 0; k < 3; k++) for (let a = 0; a < 360; a += 6) { const c = Math.cos(a / 57.3), s = Math.sin(a / 57.3); for (let r = 0; r < 2; r++) put(c * (5 - r) + k - 1, 14 + s * (7 - r), (a / 12 | 0) & 1 ? WOOD[2] : [128, 108, 88], c * 0.6, s * 0.6); } });

const FIRE: RGB = [198, 104, 66], CORE: RGB = [246, 224, 184];
const flame = (rows: readonly string[]): Skin => skin(5, 8, 2, 7, () => rows.forEach((r, j) => { for (let i = 0; i < 5; i++) if (r[i] !== '.') veil(i - 2, j - 7, r[i] === 'w' ? CORE : FIRE, 1); }));
/** three held poses of a flame, and the one small disc of glow it is allowed */
export const FLAMES: readonly Skin[] = [
  flame(['..c..', '..c..', '..cc.', '.cwc.', '.cwwc', 'cwwwc', '.cwc.', '..c..']),
  flame(['...c.', '..c..', '..cc.', '.cwc.', '.cwwc', 'cwwwc', '.cwc.', '..c..']),
  flame(['.....', '..c..', '.cc..', '.cwc.', 'cwwc.', 'cwwwc', '.cwc.', '..c..'])];
/** snuffed wick & dim cold glass glint drawn instead of open fire when submerged below the cistern waterline */
const SUBMERGED_WICK = skin(5, 5, 2, 4, () => {
  put(0, -1, HOLE, 0, -0.5, 0.6, 1);
  put(0, 0, mix(IRON, HOLE, 0.4), 0, 0, 0.7, 1);
  put(-1, -2, [68, 104, 116], -0.4, -0.4, 0.5, 1);
  put(1, -3, [48, 76, 86], 0.4, -0.4, 0.4, 1);
});

export const SHOW: Record<string, Show> = {
  bell(e, x, y, s) {
    const cx = x + (e.w || 1) * 8, by = y - 8, ring = e.f ?? 999, air = draught(cx, s.t), dx = s.t && ring < 48 ? sway(ring) * (e.dir || 1) : air;
    hang(s, cx - 1, by - 4, Math.floor(cx / 16), Math.max(0, e.y - 1)); s.lean((e.size || 1) > 1 ? BELL2 : BELL, cx, by, dx);
    if (ring < 8) { if (!e.dusted) { e.dusted = true; bellDust(cx, s.ceiling(Math.floor(cx / 16), Math.max(0, e.y - 1))); } } else e.dusted = false;
  },
  /* opened, it slides into the stone: only what is left of it below the lintel shows */
  gate(e, x, y, s) {
    if ((e.w || 1) > (e.h || 1)) { const end = ((e.hx ?? e.x) + e.w!) * 16; for (let i = 0; x + i + 8 <= end; i += 8) s.put(GRATE, x + i, y); return; }
    const h = (e.h || 1) * 16, gone = Math.round(((e.hy ?? e.y) - e.y) * 16); if (gone < h - 6) s.put(BARS(h), x, y, gone, h);
  },
  pipe(_e, x, y, s) { const h = 45 * 16 + 8 - y; if (h > 0) s.put(h > 48 ? PIPE : STUB, x, y, 0, h); },
  chandelier(e, x, y, s) {
    const cx = x + 32;
    if (!e.cut) {
      const anchor = e.mode === 'creak' && e.cutX != null ? e.cutX : e.x0;
      const ax = anchor != null ? Math.round((anchor + 2) * 16) : cx - 1;
      const atx = anchor != null ? (anchor + 2) | 0 : (e.x + 2) | 0;
      hang(s, ax, y - 20, atx, Math.max(0, (e.y - 2) | 0), cx - 1 - ax);
    }
    if (e.mode === 'land') { if (!e.thud) { e.thud = true; landDust(cx - 24, y + 16, 9); landDust(cx + 24, y + 16, 9); } } else e.thud = false;
    s.light('chandelier', cx, y - 10, 96); s.put(CHANDELIER, cx, y); for (let i = 0; i < 4; i++) s.flame(cx + ARMS[i] + 1, y - 6);
  },
  cage(e, x, y, s) { const c = s.ceiling(e.x + 1 | 0, Math.max(0, e.y - 3 | 0)); strand(s, CHAIN, x + 24, c, y - 34); s.put(CAGE, x, y); },
  raft(e, x, y, s) { waterLine((e.y + 1 - (e.bob || 0)) * 16, undefined, undefined, s.t); s.put(RAFT(e.w || 1), x, y); },
  crumb(e, x, y, s) { const b = s.body(e); if (!(e.gone || b?.coll === false)) s.put(CRUMB(e.w || 1), x + ((e.shake || b?.cs === 1) && s.t ? ((s.t >> 1) & 1) * 2 - 1 : 0), y); },
  valve(e, x, y, s) { s.put(VALVE(e.on ? Math.round((e.turn ?? 1) * 6) : 0), x + 8, y - 14); },
  /* asleep until its floor is open (e.awake: SKINS below) */
  rope(e, x, y, s) {
    const c = s.ceiling(x >> 4, y >> 4), top = Math.max(c, y - 150), air = draught(x + 8, s.t);
    if (e.awake) strand(s, ROPE, x + 7, top, y + 8, air); else { strand(s, ROPE, x + 7, top, y - 56); s.lean(COIL, x + 8, y - 58, air); }
  },
  dashwall(e, x, y, s) { watchBreak(e); s.put(e.skin ||= dashwall(e), x, y); },
  plug(e) { watchBreak(e); },   /* standing it is stone, the scene paints it */
  stand() {},
  water(e, _x, _y, s) {
    if (e.dry || e.line == null) waterClear();
    else waterLine(e.line, (e.x0 ?? 49) * 16, ((e.x1 ?? 121) + 1) * 16, s.t);
  },
  bench(_e, x, y, s) { s.put(BENCH, x + 8, y + 4); },
  greatbell(e, _x, _y, s) { s.put(GREAT, 1040, 2112 + ((e.f ?? 99) < 12 && s.t ? (s.t >> 1) & 1 : 0)); },
  bossdoor(e, x, y, s) { const up = Math.min(42, e.rise || 0); s.put(DOOR, x, y - 32 - up, up, 48); s.put(LINTEL, x, y - 32); },
  heart(e, x, y, s) {
    const bob = draught(x * 9, s.t * 3);
    if (e.n === 4) s.put(e.shown ? OPENED : SHUT, x + 8, y + 3);
    if (e.shown) s.put(CRYSTAL, x + 8, y + 7 + (e.n === 4 ? 0 : bob));
  },
  mimic(e, x, y, s) { s.put(e.found ? CHEST_OPEN : CHEST, x + 8, y + 16); },
  prisoner(e, x, y, s) { s.put(e.found ? SIT_UP : SIT, x + 8, y + 16); },
  secret(e, x, y, s) { if (e.flag === 'dgn_book') s.put(e.found ? NOBOOK : BOOK, x + 8, y + 16); else s.put(e.found ? CASKET_OPEN : CASKET, x + 8, y + 16); }
};

/* the effects, once a frame, with the first thing shown; also suppress open flames submerged below the active cistern waterline. */
let ran = -1;
const flameGuarded = new WeakSet<Stage>();
for (const k in SHOW) {
  const show = SHOW[k];
  SHOW[k] = (e, x, y, s) => {
    if (!flameGuarded.has(s)) {
      flameGuarded.add(s);
      const origFlame = s.flame.bind(s);
      s.flame = (fx, fy, size) => {
        if (submergedAt(fx, fy, s.t)) { s.put(SUBMERGED_WICK, fx, fy); return; }
        origFlame(fx, fy, size);
      };
    }
    if (s.t !== ran) { ran = s.t; drawFx(s); }
    show(e, x, y, s);
  };
}

/** what still goes over the light, through plat's 2D context: only what is not a thing. Kinds whose picture is in SHOW draw nothing else there.
    It is also where a flag a SHOW needs is copied onto its thing */
export const SKINS: Record<string, Kind['draw']> = {
  bell(c, x, y, e, _now, d) { const f = e.f!, w = (e.w || 1) * 8; if (f < 24 && !d.reduced()) circle(c, x + w, y + w, 8 + 56 * f / 24, f < 12 ? '#B0A490' : '#766C64'); },
  rope(_c, _x, _y, e, _now, d) { e.awake = !e.up || d.flag('dgn_lift_' + e.up); },
  heart(_c, _x, _y, e, _now, d) { e.shown = !e.req || d.flag(e.req); }
};
for (const k in SHOW) SKINS[k] ||= () => {};
