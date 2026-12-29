/* d5: the vestry. "The room keeps quiet, he is the picture." Calm, warm, uncluttered behind the candle-crowned mage (x 480..620),
   with five distinct bays across the room: i=1 relic cupboard with folded altar linens & brass chalice;
   i=2 plain stone bay with wooden peg rail & faded burgundy stole; i=3 cracked bay with settled shelf & flaking limewash;
   i=4 quiet sanctuary niche behind the mage with faded ochre arch border & thick wax-crust shelf drips;
   i=5 beeswax taper bundles & carved stone piscina basin. Unlit colours only. */
import { HOLE, IRON, MORTAR, WOOD, deep, hash, lay, mix, mod, px, toward, type Bay, type RGB, type Wall } from '../paint.ts';

const LINEN: RGB = [126, 116, 106];
const WALL_WAX: readonly RGB[] = [[98, 88, 78], [116, 104, 92], [128, 116, 102]];
const STOLE: RGB = [104, 52, 58];
const BRASS: RGB = [116, 98, 72];
const OCHRE: RGB = [98, 78, 66];
const LIME: RGB = [94, 84, 82];
const SOOT: RGB = [18, 15, 24];
const DAMP: RGB = [32, 24, 30];

function chip(x: number, y: number): void {
  const h = hash(x >> 1, y >> 1, 501);
  if (h > 0.9985) { toward(MORTAR, 0.7); px.ny = 0.45; px.ao *= 0.82; }
  else if (hash(x >> 1, (y >> 1) - 1, 501) > 0.9985) px.ny = -0.6;
}

function soot(x: number, y: number): void {
  /* candle at (200, 1352), warm cluster behind the mage at (488, 1416), (552, 1400), (616, 1416) */
  const hL = 1348 - y, sL = Math.abs(x - 200);
  if (hL > 0 && hL < 58 && sL < 6 + hL * 0.12) { toward(SOOT, 0.3 * (1 - hL / 68)); return; }
  if (x > 460 && x < 646 && y < 1404) {
    const h = 1404 - y;
    const s = Math.min(Math.abs(x - 488), Math.abs(x - 552), Math.abs(x - 616));
    if (h > 0 && h < 92 && s < 14 + h * 0.16 + hash(x >> 2, y >> 3, 502) * 6) {
      toward(SOOT, 0.28 * (1 - h / 106));
    }
  }
}

/** continuous calm stone shelf with optional dripping wax stalactites */
function shelfLedge(x: number, y: number, sy: number, wax: boolean, k: Bay): boolean {
  if (y >= sy && y < sy + 4) {
    lay(k.tone.v, 0, y === sy ? -0.75 : 0.45, 0.92);
    if (wax && hash(x >> 1, 503) > 0.56) lay(WALL_WAX[y === sy ? 2 : 1], 0, -0.5, 0.92);
    return true;
  }
  if (wax && y >= sy + 4 && y < sy + 18) {
    const col = x >> 1, h = hash(col, 504);
    if (h > 0.62 && y < sy + 5 + (h - 0.62) * 32) {
      lay(WALL_WAX[y === sy + 4 ? 2 : 0], (x & 1) ? 0.35 : -0.35, 0.25, 0.88);
      return true;
    }
  }
  return false;
}

/** bay i=1: relic cupboard with folded altar linens & brass chalice */
function bayCupboard(x: number, y: number, u: number, k: Bay): void {
  const sy = k.ce + 62;
  if (shelfLedge(x, y, sy, false, k)) return;
  /* folded white altar linens stacked cleanly on upper shelf */
  if (u > -24 && u < -2 && y >= sy - 14 && y < sy) {
    const fold = mod(sy - y, 4);
    lay(fold === 0 ? mix(LINEN, HOLE, 0.32) : LINEN, 0, fold === 3 ? -0.6 : 0, 0.9);
    return;
  }
  /* brass chalice / reliquary vessel */
  if (y >= sy - 22 && y < sy && u > 6 && u < 20) {
    const cu = u - 13, cy = sy - y;
    const hw = cy < 3 ? 6 : cy < 9 ? 2 : cy < 19 ? 5 : 4;
    if (Math.abs(cu) < hw) { lay(BRASS, cu / (hw + 0.5), cy === 1 ? -0.5 : 0, 0.92); return; }
  }
  /* lower panelled oak vestment press */
  if (y >= k.ce + 118 && y < k.fl - 14 && Math.abs(u) < 30) {
    if (Math.abs(u) > 27 || y < k.ce + 122) { lay(WOOD[2], 0, -0.5, 0.88); return; }
    if (Math.abs(u) < 2) { lay(HOLE, 0, 0, 0.6); return; }
    if (Math.abs(Math.abs(u) - 24) < 3 && (y === k.ce + 132 || y === k.ce + 150)) { lay(IRON, 0, 0, 0.9); return; }
    lay(WOOD[Math.abs(u) % 14 > 3 && Math.abs(u) % 14 < 11 ? 1 : 0], 0, 0, 0.86);
    return;
  }
  deep(x, y, k);
  chip(x, y);
  soot(x, y);
}

/** bay i=2: quiet plain bay with wooden peg rail & single faded burgundy stole */
function bayPlain(x: number, y: number, u: number, k: Bay): void {
  const sy = k.ce + 62;
  if (shelfLedge(x, y, sy, false, k)) return;
  const ry = k.ce + 90;
  if (y >= ry && y < ry + 4 && Math.abs(u) < 32) {
    lay(WOOD[y === ry ? 3 : 1], 0, -0.6, 0.9);
    return;
  }
  /* hanging pegs */
  if (y >= ry + 3 && y < ry + 7 && (Math.abs(u + 16) < 2 || Math.abs(u) < 2 || Math.abs(u - 16) < 2)) {
    lay(WOOD[2], 0, 0.4, 0.86);
    return;
  }
  /* single faded burgundy stole hanging cleanly from center peg */
  if (y >= ry + 3 && y < k.fl - 26 && Math.abs(u) < 6 + ((y - ry) >> 4)) {
    const fold = mod(u, 4);
    lay(STOLE, fold === 0 ? -0.6 : fold === 3 ? 0.6 : 0, 0, fold === 0 ? 0.78 : 0.94);
    if (y > k.fl - 34 && y < k.fl - 28) toward(BRASS, 0.6);
    return;
  }
  deep(x, y, k);
  if (y >= ry + 4 && y < ry + 8 && Math.abs(u) < 32) px.ao *= 0.76;
  chip(x, y);
}

/** bay i=3: cracked bay with settled tilted shelf & flaking pale limewash */
function bayCracked(x: number, y: number, u: number, k: Bay): void {
  const sy = k.ce + 62 + Math.round(u * 0.08);
  if (shelfLedge(x, y, sy, false, k)) return;
  deep(x, y, k);
  /* flaking limewash patch on mid-wall */
  const n = hash(x >> 3, y >> 3, 510);
  if (y > k.ce + 22 && y < k.ce + 114 && Math.hypot(u - 6, (y - k.ce - 68) * 0.8) < 22 + n * 10) {
    toward(LIME, 0.36);
  }
  /* diagonal settlement crack running right through shelf */
  const c = -6 + Math.round((y - k.ce) * 0.2) + ((hash(y >> 3, 511) * 4) | 0);
  if (y > k.ce + 14 && y < k.fl - 20 && Math.abs(u - c) < 1.3) {
    lay(MORTAR, 0, 0, 0.56);
    return;
  }
  if (hash(x >> 2, 512) > 0.78 && y < k.ce + 96) toward(DAMP, 0.26);
  chip(x, y);
}

/** bay i=4: quiet sanctuary niche directly behind the mage — muted ochre arch band & thick wax runs on shelf */
function baySanctuary(x: number, y: number, u: number, d: number, k: Bay): void {
  const sy = k.ce + 62;
  if (shelfLedge(x, y, sy, true, k)) return;
  deep(x, y, k);
  /* quiet subtle ochre arch border framing down to the shelf ledge, clear of his silhouette */
  if (d >= 4 && d < 9 && y < k.ce + 62) toward(OCHRE, 0.34);
  /* small quiet quatrefoil rosette at apex */
  const ry = y - (k.ce + 30);
  const rq = Math.hypot(u, ry);
  if (rq > 4 && rq < 8 && (Math.abs(u) < 4 || Math.abs(ry) < 4)) toward(OCHRE, 0.28);
  chip(x, y);
  soot(x, y);
}

/** bay i=5: wax-maker's recess — bundled beeswax tapers & carved stone piscina wash-basin */
function bayWax(x: number, y: number, u: number, k: Bay): void {
  const sy = k.ce + 62;
  if (shelfLedge(x, y, sy, true, k)) return;
  /* stacked unlit beeswax taper bundles on upper shelf */
  if (y >= sy - 22 && y < sy && u > -24 && u < 20 && Math.abs(u + 2) > 4) {
    const bm = mod(u + 24, 4);
    if (bm !== 0) {
      lay(y === sy - 10 ? HEMP_OR_WOOD : WALL_WAX[bm === 1 ? 2 : 0], (bm - 2) * 0.4, 0, 0.88);
      return;
    }
  }
  /* carved stone piscina basin recessed into lower wall */
  if (y >= k.ce + 114 && y < k.fl - 26 && Math.abs(u) < 18) {
    if (y >= k.ce + 114 && y < k.ce + 120) {
      lay(k.tone.v, 0, y === k.ce + 114 ? -0.75 : 0.4, 0.92);
      return;
    }
    if (y >= k.ce + 120 && y < k.ce + 126 && Math.abs(u) < 12) {
      lay(HOLE, 0, 0, 0.56);
      return;
    }
    lay(k.tone.stone[1], u / 20, 0.2, 0.88);
    return;
  }
  deep(x, y, k);
  chip(x, y);
  soot(x, y);
}

const HEMP_OR_WOOD: RGB = [98, 82, 66];

export const wall: Wall = {
  tint: [122, 98, 92], k: 0.55, brick: [24, 11], bay: 7, half: 2.6, floor: 91, ceil: 80,
  inside(x, y, u, d, k) {
    if (k.i === 1) bayCupboard(x, y, u, k);
    else if (k.i === 2) bayPlain(x, y, u, k);
    else if (k.i === 3) bayCracked(x, y, u, k);
    else if (k.i === 4) baySanctuary(x, y, u, d, k);
    else bayWax(x, y, u, k);
  },
  outside(x, y, _u, d, k) {
    /* quiet continuous dado string-course unifying the room */
    if (y >= k.fl - 34 && y < k.fl - 30 && d < -8) {
      lay(k.tone.v, 0, y === k.fl - 34 ? -0.75 : 0.4, 0.9);
      return;
    }
    chip(x, y);
    soot(x, y);
  }
};
