/* What every surface of the church is made of, one px at a time: unlit albedo, and beside it what the light needs (normal, occlusion, plane, glow).
   Blueprint: plans/dungeon-mage/proto/paint.mjs. World px everywhere, 16 to a tile. Nothing here allocates while it paints:
   a wall or a stone writes the one shared `px`, a thing calls put(). Never paint a shadow or a shine: layer.ts does the light. */
import { hash } from '../../polt/gfx/hall-paint.ts';
export { hash };

export type RGB = readonly [number, number, number];
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export { mix };

/* ── the church's one set of materials ── */
export const INK: RGB = [7, 5, 12], INK_JOINT: RGB = [4, 3, 7], MORTAR: RGB = [30, 22, 48], VOUS: RGB = [104, 90, 130], BONE: RGB = [176, 164, 144], BONE_D: RGB = [118, 108, 100], IRON: RGB = [112, 108, 140], HOLE: RGB = [20, 14, 32];
export const WOOD: readonly RGB[] = [[74, 54, 58], [88, 64, 64], [62, 46, 54], [100, 74, 70]], BRONZE: readonly RGB[] = [[92, 84, 70], [124, 110, 82], [70, 78, 74], [150, 134, 98]], WAX: readonly RGB[] = [[150, 138, 118], [184, 172, 148], [206, 196, 172], [120, 106, 98]];
const STONE: readonly RGB[] = [[68, 58, 98], [76, 66, 108], [62, 54, 94], [82, 70, 112]], DEEP: readonly RGB[] = [[50, 42, 78], [56, 48, 86], [46, 40, 72], [60, 50, 90]];
/** one floor's stone: the crypt's violet moved k of the way to the floor's own colour. v = cut stone (arches, lips, capitals) */
export interface Tone { stone: readonly RGB[]; deep: readonly RGB[]; v: RGB; column: RGB; /** a worn lip's top px, and the two paint sets under it */ lip: RGB; }
export function tone(tint: RGB, k: number): Tone {
  const v = mix(VOUS, [Math.min(150, tint[0] * 1.35), Math.min(150, tint[1] * 1.35), Math.min(150, tint[2] * 1.35)], k);
  return { stone: STONE.map((c) => mix(c, tint, k)), deep: DEEP.map((c) => mix(c, [tint[0] * 0.72, tint[1] * 0.72, tint[2] * 0.72], k)), v, column: [v[0] * 0.88, v[1] * 0.88, v[2] * 0.88], lip: mix(BONE, v, 0.35) };
}

/* ── the px in hand ── */
/** nx, ny -1..1 (y down), ao 0..1, glow = share of its colour that shows with no lamp near */
export const px = { r: 0, g: 0, b: 0, nx: 0, ny: 0, ao: 1, glow: 0 };
export function lay(c: RGB, nx = 0, ny = 0, ao = 1, glow = 0): void { px.r = c[0]; px.g = c[1]; px.b = c[2]; px.nx = nx; px.ny = ny; px.ao = ao; px.glow = glow; }
/** moves the colour in hand k of the way to c; form and occlusion stay */
export function toward(c: RGB, k: number): void { px.r += (c[0] - px.r) * k; px.g += (c[1] - px.g) * k; px.b += (c[2] - px.b) * k; }
/** always 0..n-1, also left of the world's edge */
export const mod = (a: number, n: number): number => ((a % n) + n) % n;

/* ── what a chunk is painted on ── */
/** planes: 0 the back wall, 1 things in the room, 2 what you stand on or must not touch, 3 its own colour, no light at all */
export interface Plate { x: number; y: number; w: number; h: number; /** rgb + coverage */ alb: Uint8Array; /** nx, ny, plane * 64 + ao * 60, glow */ dat: Uint8Array; }
let A: Uint8Array, D: Uint8Array, A32: Uint32Array | null = null, D32: Uint32Array | null = null, X0 = 0, Y0 = 0, W = 0, H = 0;
export const plate = { x0: 0, y0: 0, w: 0, h: 0 };
const isLE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const pack32 = (r: number, g: number, b: number, a: number): number => isLE ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
const INK_U32 = pack32(7, 5, 12, 255), INK_JOINT_U32 = pack32(4, 3, 7, 255), DEEP_DAT_U32 = pack32(128, 128, 252, 0);
/** every put() from here on lands on this plate; world px outside it are dropped. null: nowhere (used to collect flames) */
export function onto(p: Plate | null): void {
  if (!p) { W = H = plate.w = plate.h = 0; A32 = D32 = null; return; }
  A = p.alb; D = p.dat; X0 = plate.x0 = p.x; Y0 = plate.y0 = p.y; W = plate.w = p.w; H = plate.h = p.h;
  A32 = (A.byteOffset & 3) === 0 ? new Uint32Array(A.buffer, A.byteOffset, A.byteLength >> 2) : null;
  D32 = (D.byteOffset & 3) === 0 ? new Uint32Array(D.buffer, D.byteOffset, D.byteLength >> 2) : null;
}
/** fast bit-exact fill for a 16x16 deep-rock tile (c=2, !near) or out-of-bounds ink tile */
export function fillInkTile(x0: number, y0: number, jointed: boolean): void {
  const lx0 = x0 - X0, ly0 = y0 - Y0;
  if (!A32 || !D32 || lx0 < 0 || ly0 < 0 || lx0 + 16 > W || ly0 + 16 > H) {
    if (!jointed) { lay(INK); for (let y = y0; y < y0 + 16; y++) for (let x = x0; x < x0 + 16; x++) drop(x, y, 3); }
    else { for (let y = y0; y < y0 + 16; y++) for (let x = x0; x < x0 + 16; x++) { ink(x, y); drop(x, y, 3); } }
    return;
  }
  if (!jointed) {
    for (let j = 0; j < 16; j++) {
      const o = (ly0 + j) * W + lx0;
      A32.fill(INK_U32, o, o + 16); D32.fill(DEEP_DAT_U32, o, o + 16);
    }
    return;
  }
  const row = Math.floor(y0 / 32), uOff = ((row & 1) * 32) + ((hash(row, 5) * 7) | 0), nBase = y0 - row * 32;
  for (let j = 0; j < 16; j++) {
    const o = (ly0 + j) * W + lx0, n = nBase + j;
    D32.fill(DEEP_DAT_U32, o, o + 16);
    if (n === 0) { A32.fill(INK_JOINT_U32, o, o + 16); continue; }
    A32.fill(INK_U32, o, o + 16);
    const chipRow = n > 28;
    for (let i = 0; i < 16; i++) {
      const u = x0 + i + uOff, col = Math.floor(u / 64), m = u - col * 64;
      if (m === 0 || (chipRow && m < 5 && m + (32 - n) < 7 && hash(col, row, 3) > 0.87)) A32[o + i] = INK_JOINT_U32;
    }
  }
}
const store = (i: number, r: number, g: number, b: number, nx: number, ny: number, ao: number, plane: number, glow: number, a: number): void => {
  A[i] = r + 0.5; A[i + 1] = g + 0.5; A[i + 2] = b + 0.5; A[i + 3] = a;
  D[i] = 128.5 + (nx > 1 ? 1 : nx < -1 ? -1 : nx) * 120; D[i + 1] = 128.5 + (ny > 1 ? 1 : ny < -1 ? -1 : ny) * 120; D[i + 2] = plane * 64 + (ao > 1 ? 1 : ao < 0 ? 0 : ao) * 60 + 0.5; D[i + 3] = glow * 255 + 0.5;
};
export function put(wx: number, wy: number, c: RGB, nx = 0, ny = 0, ao = 1, plane = 1, glow = 0): void {
  const x = Math.round(wx) - X0, y = Math.round(wy) - Y0; if (x < 0 || y < 0 || x >= W || y >= H) return;
  store((y * W + x) * 4, c[0], c[1], c[2], nx, ny, ao, plane, glow, 255);
}
/** the px in hand, onto the plate */
export function drop(wx: number, wy: number, plane: number): void {
  const x = wx - X0, y = wy - Y0; if (x < 0 || y < 0 || x >= W || y >= H) return;
  store((y * W + x) * 4, px.r, px.g, px.b, px.nx, px.ny, px.ao, plane, px.glow, 255);
}
/** does this box of world px touch the plate at all */
export const touches = (x0: number, y0: number, x1: number, y1: number): boolean => x1 > X0 && y1 > Y0 && x0 < X0 + W && y0 < Y0 + H;
/** no picture here: a hole in a skin, the night sky in a chunk */
export function wipe(wx: number, wy: number): void { const x = wx - X0, y = wy - Y0; if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; A[i] = A[i + 1] = A[i + 2] = A[i + 3] = 0; }
/** a see-through px of plain colour (a flame's halo): plane 3 */
export function veil(wx: number, wy: number, c: RGB, a: number): void { const x = wx - X0, y = wy - Y0; if (x < 0 || y < 0 || x >= W || y >= H) return; store((y * W + x) * 4, c[0], c[1], c[2], 0, 0, 1, 3, 0, Math.round(a * 255)); }

/* ── shapes ── */
export function box(x: number, y: number, bw: number, bh: number, c: RGB, ao = 1, pl = 1): void {
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) put(x + i, y + j, c, bw > 2 ? (i === 0 ? -0.6 : i === bw - 1 ? 0.6 : 0) : 0, j === 0 ? -0.7 : j === bh - 1 ? 0.6 : 0, ao, pl);
}
/** an upright cylinder: cols run from its left side to its right */
export function round(cx: number, y: number, hw: number, bh: number, cols: readonly RGB[], ao = 1, pl = 1): void {
  for (let j = 0; j < bh; j++) for (let i = -hw; i <= hw; i++) put(cx + i, y + j, cols[Math.min(cols.length - 1, ((i + hw) / (hw * 2 + 1) * cols.length) | 0)], i / (hw + 0.6), j === 0 ? -0.6 : 0, ao, pl);
}
/** a small drawing, one letter a px; letters the palette lacks stay open. It bulges a little toward its middle */
export function pic(rows: readonly string[], x: number, y: number, pal: Record<string, RGB>, pl = 1, ao = 0.9): void {
  for (let j = 0; j < rows.length; j++) { const r = rows[j]; for (let i = 0; i < r.length; i++) { const c = pal[r[i]]; if (c) put(x + i, y + j, c, (i - r.length / 2) / r.length * 1.4, (j - rows.length / 2) / rows.length, ao, pl); } }
}
export const SKULL = ['..bbbbb..', '.bbbbbbb.', 'bbbbbbbbb', 'bkkbbbkkb', 'bkkbbbkkb', '.bbbkbbb.', '..bbbbb..', '..bkbkb..'] as const;
const SKULL_PAL = { b: BONE, k: HOLE };
export function skull(x: number, y: number, pl = 0, ao = 0.85): void { pic(SKULL, x, y, SKULL_PAL, pl, ao); }

/** a course of bricks into `px`: bevelled, each its own tone, some chipped. True on a joint */
export function brick(x: number, y: number, tones: readonly RGB[], bw: number, bh: number): boolean {
  const row = Math.floor(y / bh), u = x + ((row & 1) * bw >> 1) + ((hash(row, 5) * 7) | 0), col = Math.floor(u / bw), m = u - col * bw, n = y - row * bh;
  if (m === 0 || n === 0) { lay(MORTAR, 0, 0, 0.8); return true; }
  const k = hash(col, row, 3);
  if (k > 0.87 && m < 5 && n > bh - 4 && m + (bh - n) < 7) { lay(MORTAR); return true; }
  lay(tones[(k * tones.length) | 0], m === 1 ? -0.45 : m === bw - 1 ? 0.45 : 0, n === 1 ? -0.6 : n === bh - 1 ? 0.5 : 0);
  return false;
}
/** inside a pointed arch: px to its edge, negative outside */
export function lancet(x: number, y: number, cx: number, spring: number, half: number, r: number): number {
  const dx = Math.abs(x - cx); if (y >= spring) return half - dx;
  const a = dx + (r - half), b = y - spring; return r - Math.sqrt(a * a + b * b);
}
/** the edge the bell tore: px inside the hole (x 60 to 69), negative in the wall beside it. Both neighbours of the hole paint up to this line, so the tear is one tear */
export function tornEdge(x: number, y: number): number {
  const l = 960 - hash(y >> 4, 71) * 14 - hash(y >> 2, 72) * 5, r = 1120 + hash(y >> 4, 73) * 14 + hash(y >> 2, 74) * 5;
  return Math.min(x - l, r - x);
}

/* ── a zone's back wall ── */
/** the bay the px lies in. One object per zone, refilled: never keep it */
export interface Bay { /** counts bays from the world's left edge */ i: number; /** its middle, px */ cx: number; /** floor and ceiling line, px */ fl: number; ce: number; tall: number; /** where the arch springs, half its width, px */ spring: number; half: number; tone: Tone; brick: readonly [number, number]; /** occlusion from the stone round the room */ ao0: number; /** the recess's own shade: darker by its edge */ inn: number; }
export interface Wall {
  /** the floor's own colour, and how far the stone goes to it (0..1) */ tint: RGB; k: number;
  /** px */ brick: readonly [number, number];
  /** tiles from one arch to the next, half an arch */ bay: number; half: number;
  /** the tile rows the bays hang between */ floor: number; ceil: number;
  /** where the arch springs, share of the height (.42), and its radius in halves (1.75) */ spring?: number; radius?: number;
  /** a px in the recess: u from its middle, d from its edge. Writes `px` */
  inside(x: number, y: number, u: number, d: number, k: Bay): void;
  /** after the common stone round the arch is in `px`: damp, soot, wear. d < 0 there */ outside?(x: number, y: number, u: number, d: number, k: Bay): void;
}
/** brick for the wall behind: the same courses with their joints half closed, so the wall is one quiet value and what stands before it reads */
function calm(x: number, y: number, tones: readonly RGB[], bw: number, bh: number): void { if (brick(x, y, tones, bw, bh)) toward(tones[0], 0.55); px.nx *= 0.6; px.ny *= 0.6; }
export function deep(x: number, y: number, k: Bay): void { calm(x, y, k.tone.deep, k.brick[0] - 4, k.brick[1] - 2); px.ao *= k.inn * k.ao0; }
export function bayOf(w: Wall, t: Tone, b: Bay, i: number): void {
  const bw = w.bay * 16; b.i = i; b.cx = i * bw + bw / 2; b.fl = w.floor * 16; b.ce = w.ceil * 16; b.tall = b.fl - b.ce; b.spring = b.ce + b.tall * (w.spring ?? 0.42); b.half = w.half * 16; b.tone = t; b.brick = w.brick;
}
/** one px of the wall behind a room into `px`: plinth, arch ring, stone, or whatever the zone keeps in its arches. near = px to the nearest stone you can touch */
export function wallAt(x: number, y: number, w: Wall, b: Bay, near: number): void {
  const t = b.tone, fl = b.fl, half = b.half, r = half * (w.radius ?? 1.75), ao0 = near > 15 ? 1 : Math.min(1, 0.42 + near / 26); b.ao0 = ao0;
  if (y >= fl - 14 && y < fl) { const top = y === fl - 14; lay(top ? t.v : t.stone[(hash((x + (y > fl - 8 ? 13 : 0)) >> 5, 9) * 4) | 0], 0, top ? -0.75 : 0, ao0 * (y === fl - 13 ? 0.6 : 0.85)); return; }
  const u = x - b.cx, d = lancet(x, y, b.cx, b.spring, half, r);
  if (d < 0 && d > -8) {   /* the ring: its inner edge turns in, its outer edge out */
    const seg = y >= b.spring ? y / 14 : Math.atan2(y - b.spring, Math.abs(u) + (r - half)) * r / 14, joint = seg - Math.floor(seg) < 0.09, q = -d, sx = u < 0 ? 1 : -1;
    lay(joint ? MORTAR : t.v, q < 2.5 ? sx * 0.6 : q > 6 ? -sx * 0.5 : 0, q < 2.5 ? 0.4 : q > 6 ? -0.5 : 0, ao0 * (joint ? 0.65 : 1));
  } else if (d <= -8) { calm(x, y, t.stone, w.brick[0], w.brick[1]); px.ao *= ao0 * (d > -11 ? 0.62 : 0.94); }
  else { b.inn = d < 3 ? 0.4 : d < 9 && y < b.spring + 8 ? 0.6 : 0.85; w.inside(x, y, u, d, b); return; }
  if (w.outside) w.outside(x, y, u, d, b);
}

/* ── the place: tiles and zones, and how far a px is from stone or air ── */
/** cell: 0 sky, 1 air, 2 stone, 3 turf, 4 beam, 5 bookcase, 6 spikes, 7 bronze */
export interface Place { w: number; h: number; cell: Uint8Array; zone: Int8Array; }
export const CODE: Record<string, number> = { ' ': 0, '.': 1, '#': 2, g: 3, '=': 4, b: 5, '^': 6, o: 7 };
const BLOCK = [0, 0, 1, 1, 0, 1, 0, 1];
let L: Place;
export function within(p: Place): void { L = p; }
export const cellAt = (tx: number, ty: number): number => tx < 0 || ty < 0 || tx >= L.w || ty >= L.h ? 2 : L.cell[ty * L.w + tx];
/** stone, turf, books or bronze: a foot can stand on it */
export const solid = (tx: number, ty: number): boolean => BLOCK[cellAt(tx, ty)] === 1;
/** the same without the bronze: what is masonry, and what keeps light out */
export const mass = (tx: number, ty: number): boolean => { const c = cellAt(tx, ty); return c !== 7 && BLOCK[c] === 1; };
/* the tiles that can matter to a px of this one, nearest first; a tile hidden behind a nearer one is dropped */
const cand = new Int16Array(64); let cands = 0, best = 0;
/** looks round tile (tx, ty) for the other kind (stone from air, air from stone), n tiles out. False: nothing in reach */
export function look(tx: number, ty: number, n: number): boolean {
  const me = mass(tx, ty); cands = 0;
  for (let ring = 1; ring <= n; ring++) for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i += j === -ring || j === ring ? 1 : ring * 2) {
    if (mass(tx + i, ty + j) === me) continue;
    let hid = false;
    for (let q = 0; q < cands && !hid; q += 2) { const a = cand[q], b = cand[q + 1]; hid = (a === 0 || (a > 0 ? i >= a : i <= a)) && (b === 0 || (b > 0 ? j >= b : j <= b)); }
    if (!hid) { cand[cands++] = i; cand[cands++] = j; }
  }
  return cands > 0;
}
/** px from (ox, oy) inside that tile to the nearest of them: 1 a step, 1.4 a corner */
export function away(ox: number, oy: number): number {
  best = 999;
  for (let q = 0; q < cands; q += 2) {
    const i = cand[q], j = cand[q + 1], dx = i < 0 ? ox - 15 - i * 16 : i > 0 ? i * 16 - ox : 0, dy = j < 0 ? oy - 15 - j * 16 : j > 0 ? j * 16 - oy : 0, d = dx > dy ? dx + dy * 0.4 : dy + dx * 0.4;
    if (d < best) best = d;
  }
  return best;
}
const isS = (x: number, y: number): boolean => mass(x >> 4, y >> 4);

/* ── stone you can touch: a bright worn edge and its trim, one dark course, then ink. The edge draws the room's outline, the dark is its frame: brick as light as the wall behind would hide both ── */
const SPINES: readonly RGB[] = [[104, 56, 62], [82, 72, 108], [118, 100, 80], [66, 80, 92], [146, 132, 110]], TURF: readonly RGB[] = [[54, 62, 66], [42, 48, 56], [40, 32, 46], [28, 22, 36]];
/** the bare ink deep in the rock, with the ghost of a joint. True there: it takes no light */
export function ink(x: number, y: number): boolean {
  const row = Math.floor(y / 32), u = x + ((row & 1) * 32) + ((hash(row, 5) * 7) | 0), col = Math.floor(u / 64), m = u - col * 64, n = y - row * 32;
  let j = m === 0 || n === 0; if (!j && m < 5 && n > 28 && m + (32 - n) < 7) j = hash(col, row, 3) > 0.87;
  lay(j ? INK_JOINT : INK); return true;
}
/** d = px to the nearest air. True when the px is ink */
export function rock(x: number, y: number, c: number, t: Tone, d: number): boolean {
  const up = d < 8 && !isS(x, y - Math.ceil(d));
  if (c === 5) {
    const sh = mod(y, 16);
    if (d < 2.2) {
      const side = !isS(x - 2, y) || !isS(x + 2, y);
      const nx = isS(x - 2, y) ? (isS(x + 2, y) ? 0 : 0.7) : -0.7;
      if (d <= 2 && up) lay(t.lip, nx, -0.85, 1, d <= 1 ? 0.55 : 0.3); else if (d <= 1 && side) lay(t.lip, nx, 0, 1, 0.2);
      else lay(WOOD[3], nx, up ? -0.8 : 0);
      return false;
    }
    if (sh < 3 || mod(x, 80) < 3) { lay(WOOD[1], sh < 3 ? 0 : mod(x, 80) - 1, sh === 0 ? -0.7 : 0.4, 0.95); return false; }
    const kk = hash(Math.floor(x / 4), y >> 4, 17);
    if (sh < 4 + kk * 5 || kk > 0.93 || mod(x, 4) === 0) { lay(HOLE, 0, 0, 0.7); return false; }
    lay(SPINES[((kk * 71) % 5) | 0], x % 4 === 1 ? -0.4 : 0.2, 0, 0.9); return false;
  }
  if (c === 3) { if (d < 4) lay(TURF[hash(x >> 1, 3) > 0.4 ? 0 : 1], 0, -0.7); else lay(TURF[d < 14 ? 2 : 3], 0, 0, Math.max(0.12, 1 - d / 46)); return false; }
  if (up) {
    const s = x + hash(y >> 4, 2) * 20, m = mod(s | 0, 26);
    if (m === 0 && d > 1) { lay(MORTAR, 0, 0, 0.9); return false; }
    if (d <= 2) lay(t.lip); else if (d < 7) { lay(t.v); toward(BONE_D, 0.25 + hash(Math.floor(s / 26), 7) * 0.25); } else lay(MORTAR);
    px.nx = m === 1 ? -0.4 : 0; px.ny = d <= 2 ? -0.85 : -0.2; px.ao = d < 7 ? 1 : 0.6; px.glow = d <= 1 ? 0.55 : d <= 2 ? 0.3 : d < 7 ? 0.08 : 0; return false;
  }
  if (d < 4) { lay(t.v, isS(x - 3, y) ? (isS(x + 3, y) ? 0 : 0.75) : -0.75, !isS(x, y + Math.ceil(d)) ? 0.7 : 0, d < 2 ? 1 : 0.7, d < 2 ? 0.12 : 0); return false; }
  const k = d < 10 ? 0.5 : d < 22 ? 0.5 * (1 - (d - 10) / 12) : 0;
  if (k <= 0.05) return ink(x, y);
  brick(x, y, t.stone, 32, 16); toward(INK, 1 - k); px.nx *= k; px.ny *= k; return false;
}
/* ── what hangs on the grid itself ── */
const BEAM_LIP = mix(BONE, WOOD[3], 0.35), SPIKE: readonly RGB[] = [[214, 204, 186], BONE_D, [236, 226, 210]];
/** a one-way beam, 7 px of wood over a bracket at each end */
export function beam(tx: number, ty: number): void {
  const x = tx * 16, y = ty * 16, l = cellAt(tx - 1, ty) !== 4, r = cellAt(tx + 1, ty) !== 4;
  for (let j = 0; j < 7; j++) for (let i = 0; i < 16; i++) put(x + i, y + j, j < 2 ? BEAM_LIP : j < 3 ? WOOD[3] : j === 3 ? MORTAR : WOOD[(hash(tx, ty) * 3) | 0], l && i < 2 ? -0.6 : r && i > 13 ? 0.6 : 0, j < 2 ? -0.85 : j > 5 ? 0.6 : 0, j > 3 ? 0.75 : 1, 2, j === 0 ? 0.6 : j === 1 ? 0.3 : 0);
  if (l || r) for (let j = 0; j < 9; j++) for (let i = 0; i < 9 - j; i++) put(l ? x + 2 + i : x + 13 - i, y + 7 + j, IRON, 0, 0.2, 0.7, 2);
}
export function spikes(tx: number, ty: number): void {
  for (let s = 0; s < 2; s++) {
    const hh = 11 + ((hash(tx, s, 3) * 4) | 0), cx = tx * 16 + 4 + s * 8, y = ty * 16 + 16 - hh;
    for (let j = 0; j < hh; j++) { const hw = Math.floor(j / hh * 3.6); for (let i = -hw; i <= hw; i++) put(cx + i, y + j, SPIKE[i < 0 || !hw ? 0 : 1], i / (hw + 1), -0.3, 1, 2, i <= 0 ? 0.42 : 0.2); }
    put(cx, y, SPIKE[2], 0, -1, 1, 2, 0.6);
  }
}
