/* What stands in the rooms and never moves: painted once into the chunks. One painter per thing, in world px, x = its middle, y = the floor line under it.
   Unlit colours only. A thing with no painter here is simply not there yet. */
import { BONE_D, HOLE, IRON, MORTAR, WAX, WOOD, box, cellAt, hash, mix, mod, put, round, skull, solid, type RGB, type Tone } from './paint.ts';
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

const SLATE: RGB = [78, 74, 98], SLATE_L: RGB = [92, 88, 112], YEW: RGB = [38, 32, 48], YEW_D: RGB = [30, 24, 40], PAPER: RGB = [176, 160, 132], CLOTH: readonly RGB[] = [[58, 50, 82], [70, 40, 58]];
const heap = (p: Prop, x: number, y: number, one: (a: number, up: number, s: number, i: number) => void): void => {
  for (let i = 0; i < 22; i++) { const a = hash(i, p.x) * 96 - 48; one(x + a, y - Math.max(0, 1 - Math.abs(a) / 52) * 16 * hash(i, p.y), (4 + hash(i, 5) * 8) | 0, i); }
};
type Painter = (p: Prop, x: number, y: number, t: Tone) => void;
export const THINGS: Record<string, Painter> = {
  column(p, x, y, t) {
    const hh = p.h! * 16;
    for (let j = 0; j < hh; j++) for (let i = -10; i <= 10; i++) { const groove = i === -5 || i === 1 || i === 6, drum = j % 44 === 0; put(x + i, y - j, drum ? MORTAR : t.column, i / 10.5 + (groove ? 0.4 : 0), 0, drum ? 0.6 : groove ? 0.7 : 1); }
    box(x - 14, y - 6, 29, 6, t.v); box(x - 17, y - hh, 35, 5, t.v); box(x - 13, y - hh + 5, 27, 5, t.v, 0.8);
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
  grave(p, x, y) { box(x - 6, y - 18, 13, 18, SLATE); box(x - 4, y - 21, 9, 3, SLATE_L); if (p.v! & 1) { box(x - 2, y - 30, 4, 12, SLATE_L); box(x - 6, y - 26, 12, 4, SLATE_L); } },
  yew(_p, x, y) {
    for (let j = 0; j < 58; j++) {
      const wide = Math.max(2, 5 - j / 14) | 0, sx = Math.round(Math.sin(j / 11) * 4);
      for (let i = 0; i < wide; i++) put(x + sx + i, y - j, YEW, i ? 0.5 : -0.5);
      if (j > 20 && j % 9 === 0) for (let k = 0; k < 20 - j / 5; k++) for (let s = -1; s < 2; s += 2) { put(x + sx + s * k, y - j - (k >> 1), YEW, 0, -0.4); put(x + sx + s * k, y - j - (k >> 1) + 1, YEW_D, 0, 0.4); }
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
  altar(_p, x, y, t) { box(x - 18, y - 22, 40, 5, t.v); box(x - 14, y - 17, 32, 17, t.stone[0]); },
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
    let c = l.y; while (!solid(l.x, c) && c > l.y - 12) c--;
    chain(x, c * 16 + 16, y - 10);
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
