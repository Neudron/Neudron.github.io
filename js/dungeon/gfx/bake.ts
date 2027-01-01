/* Paints one 512 px chunk of a place, a few tile rows at a time, so a new room never costs a frame. No Pixi in here: node can run it. */
import { INK, away, beam, bayOf, cellAt, drop, lay, look, mass, onto, rock, spikes, tone, wallAt, wipe, within, hash, type Bay, type Place, type Plate, type Tone, fillInkTile } from './paint.ts';
import { WALLS } from './walls/index.ts';
import { LAMPS, THINGS, wicks } from './things.ts';
import type { Lamp, Prop } from '../types.ts';

export const TILES = 32, SIZE = TILES * 16;
export const TONES: readonly Tone[] = WALLS.map((w) => tone(w.tint, w.k));
/** everything a chunk is painted from. zone < 0 = rock nobody owns: the nearest zone's stone */
export interface Site extends Place { props: readonly Prop[]; lamps: readonly Lamp[]; /** sky over the roofline of the spire */ torn?: (tx: number, x: number, y: number) => boolean; /** where water can stand, tiles; y1 = the floor under it */ pool?: { x0: number; x1: number; y1: number }; }
const BAYS: Bay[] = WALLS.map(() => ({ i: 1e9 } as Bay));

const zoneAt = (s: Site, tx: number, ty: number): number => tx < 0 || ty < 0 || tx >= s.w || ty >= s.h ? -1 : s.zone[ty * s.w + tx];
const ownerCache = new WeakMap<Site, Uint8Array>();
/** the zone whose stone this tile is made of */
export function owner(s: Site, tx: number, ty: number): number {
  let z = zoneAt(s, tx, ty); if (z >= 0) return z;
  const inB = tx >= 0 && ty >= 0 && tx < s.w && ty < s.h;
  let cache: Uint8Array | undefined;
  let idx = 0;
  if (inB) {
    cache = ownerCache.get(s);
    if (!cache) ownerCache.set(s, cache = new Uint8Array(s.w * s.h));
    idx = ty * s.w + tx;
    const hit = cache[idx];
    if (hit) return hit - 1;
  }
  let best = 99;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const q = zoneAt(s, tx + i, ty + j), d = Math.abs(i) + Math.abs(j); if (q >= 0 && d < best) { best = d; z = q; } }
  const out = z < 0 ? 10 : z;
  if (cache) cache[idx] = out + 1;
  return out;
}
function tile(s: Site, tx: number, ty: number, skipSky = false): void {
  const x0 = tx * 16, y0 = ty * 16, c = cellAt(tx, ty); let x, y;
  if (tx >= s.w || ty >= s.h) { fillInkTile(x0, y0, false); return; }
  if (c === 0) { if (!skipSky) for (y = y0; y < y0 + 16; y++) for (x = x0; x < x0 + 16; x++) wipe(x, y); return; }
  if (mass(tx, ty)) {
    const near = look(tx, ty, c === 3 ? 3 : 2);
    if (!near && c === 2) { fillInkTile(x0, y0, true); return; }
    const t = TONES[owner(s, tx, ty)];
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) drop(x0 + x, y0 + y, rock(x0 + x, y0 + y, c, t, near ? away(x, y) : 999) ? 3 : 2);
    return;
  }
  const z = owner(s, tx, ty), w = WALLS[z], b = BAYS[z], near = look(tx, ty, 1), i0 = Math.floor(x0 / (w.bay * 16));
  if (b.i !== i0) bayOf(w, TONES[z], b, i0);
  for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
    if (s.torn && s.torn(tx, x0 + x, y0 + y)) { if (!skipSky) wipe(x0 + x, y0 + y); continue; }
    wallAt(x0 + x, y0 + y, w, b, near ? away(x, y) : 999); drop(x0 + x, y0 + y, 0);
  }
}

/* over the wall, in this order: what hangs on the grid, the things, the lamps. A row and a column more than asked: brackets reach over */
function over(s: Site, tx: number, ty: number, tw: number, th: number): void {
  for (let y = ty - 1; y <= ty + th; y++) for (let x = tx - 1; x <= tx + tw; x++) { const c = cellAt(x, y); if (c === 4 && x >= 0 && y >= 0) beam(x, y); else if (c === 6) spikes(x, y); }
  const n = wicks.length;
  for (const q of s.props) if (THINGS[q.t] && near(q, tx, ty, tw, th)) THINGS[q.t](q, q.x * 16 + 8, q.y * 16 + 16, TONES[Math.max(0, q.z)]);
  for (const l of s.lamps) if (LAMPS[l.kind] && near(l, tx, ty, tw, th)) LAMPS[l.kind]!(l, l.x * 16 + 8, l.y * 16 + 8);
  wicks.length = n;   /* the scene knows them already */
}
/** tiles x0..x1, y0..y1 at once, on a plate of their own: a floor that broke */
export function patch(s: Site, x0: number, y0: number, x1: number, y1: number): Plate {
  const tw = x1 - x0 + 1, th = y1 - y0 + 1, n = tw * th * 1024, p: Plate = { x: x0 * 16, y: y0 * 16, w: tw * 16, h: th * 16, alb: new Uint8Array(n), dat: new Uint8Array(n) };
  within(s); onto(p); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tile(s, x, y); over(s, x0, y0, tw, th); return p;
}

/** one chunk on its way. step() until it says true */
export class Bake {
  private s!: Site; private p: Plate = { x: 0, y: 0, w: SIZE, h: SIZE, alb: null!, dat: null! };
  private row = 0; private col = 0; private phase = 0; private overRow = 0; private propIdx = 0; private lampIdx = 0;
  private tx = 0; private ty = 0;
  start(s: Site, cx: number, cy: number, alb: Uint8Array, dat: Uint8Array): void {
    this.s = s; this.tx = cx * TILES; this.ty = cy * TILES;
    this.row = 0; this.col = 0; this.phase = 0; this.overRow = 0; this.propIdx = 0; this.lampIdx = 0;
    const p = this.p; p.x = cx * SIZE; p.y = cy * SIZE; p.alb = alb; p.dat = dat;
    alb.fill(0); dat.fill(0);
  }
  /** paints until `until` (performance.now ms) has passed: checks budget every 8 tiles and budgets over() separately */
  step(until: number): boolean {
    const s = this.s, { tx, ty } = this; within(s); onto(this.p);
    if (this.phase === 0) {
      while (this.row < TILES) {
        const end = Math.min(TILES, this.col + 4);
        for (; this.col < end; this.col++) tile(s, tx + this.col, ty + this.row, true);
        if (this.col >= TILES) { this.col = 0; this.row++; }
        if (performance.now() >= until) return false;
      }
      this.phase = 1;
    }
    if (this.phase === 1) {
      const rows = TILES + 2;
      while (this.overRow < rows) {
        const y = ty - 1 + this.overRow++;
        for (let x = tx - 1; x <= tx + TILES; x++) { const c = cellAt(x, y); if (c === 4 && x >= 0 && y >= 0) beam(x, y); else if (c === 6) spikes(x, y); }
        if (performance.now() >= until) return false;
      }
      this.phase = 2;
    }
    const n = wicks.length;
    if (this.phase === 2) {
      const props = s.props;
      while (this.propIdx < props.length) {
        const q = props[this.propIdx++];
        if (THINGS[q.t] && near(q, tx, ty, TILES, TILES)) {
          THINGS[q.t](q, q.x * 16 + 8, q.y * 16 + 16, TONES[Math.max(0, q.z)]);
          wicks.length = n;   /* the scene knows them already */
          if (performance.now() >= until) return false;
        }
      }
      this.phase = 3;
    }
    if (this.phase === 3) {
      const lamps = s.lamps;
      while (this.lampIdx < lamps.length) {
        const l = lamps[this.lampIdx++];
        if (LAMPS[l.kind] && near(l, tx, ty, TILES, TILES)) {
          LAMPS[l.kind]!(l, l.x * 16 + 8, l.y * 16 + 8);
          wicks.length = n;
          if (performance.now() >= until) return false;
        }
      }
      this.phase = 4;
    }
    return true;
  }
}
/* the widest thing (the hut) reaches 9 tiles to a side, a vault its half width and the stone beside it, the tallest 20 up or 10 down */
const near = (q: { t?: string; n?: number; x: number; y: number }, tx: number, ty: number, tw: number, th: number, r = q.t === 'vault' ? q.n! + 3 : 10): boolean => q.x > tx - r && q.x < tx + tw + r && q.y > ty - 13 && q.y < ty + th + 21;
/** the spire's roof is gone between x 57 and 72: night down to a ragged line */
export const spireTorn = (tx: number, x: number, y: number): boolean => tx > 56 && tx < 73 && y < 80 + hash(x >> 3, 1) * 22;
