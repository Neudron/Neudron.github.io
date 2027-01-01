/* d1: the belfry (and the shaft dropping from the spire above). Four bays visible, no two alike:
   i=5 intact weathered oak louvres with rope cleat & guideboard; i=6 slats sagging & torn into the bell hole (tornEdge);
   i=7 LANDMARK: the great cross-braced timber bell-frame headstock, bearing blocks & curved brake-frame behind snapped louvres;
   i=8 paired fine-pitched oak louvres with iron wind-rod. Unlit colours only: never paint a night glow between slats. */
import { HOLE, IRON, MORTAR, WOOD, deep, hash, lay, mod, px, tornEdge, toward, type Bay, type RGB, type Wall } from '../paint.ts';

const SLAT_DARK: RGB = [24, 24, 38];
const SOOT: RGB = [18, 15, 24];
const DAMP: RGB = [32, 24, 34];
const SHAFT_DARK: RGB = [26, 22, 34];
const SHAFT_SLATE: RGB = [38, 32, 44];
const TIMBER: readonly RGB[] = [[80, 62, 64], [98, 76, 74], [64, 50, 56], [116, 90, 84]];
const CHALK: RGB = [132, 124, 118];

/** straight coursed dark interior shaft masonry seen inside the torn bell shaft (y < 27*16), darkened by depth */
export function shaftStrata(x: number, y: number, k: Bay): void {
  const b = Math.floor(y / 12), n = y - b * 12;
  const step = 26, sx = x + ((b & 1) * 13) + ((hash(b, 81) * 7) | 0), col = Math.floor(sx / step), m = sx - col * step;
  const q = hash(col, b, 83);
  if (n === 0 || m === 0) { lay(MORTAR, 0, 0, 0.48); return; }
  lay(q > 0.45 ? SHAFT_SLATE : SHAFT_DARK, m === 1 ? -0.45 : m === step - 1 ? 0.45 : 0, n === 1 ? -0.65 : n === 11 ? 0.5 : 0, n > 10 ? 0.52 : 0.72);
  toward(k.tone.deep[(q * 4) | 0], 0.28);
  if (hash(x >> 2, 84) > 0.86) px.ao *= 0.8;
  else if (hash(x >> 1, y >> 1, 85) > 0.97) px.ao *= 0.56;
}

/** shared tornEdge lip so the spire shaft, belfry, and crossing agree on the exact same tear */
function holeTear(x: number, y: number, k: Bay, lipOnly = false): boolean {
  if (x < 920 || x > 1160) return false;
  const e = tornEdge(x, y);
  if (e < -11) return false;
  if (lipOnly) {
    /* inside the belfry room keep the landmark open; only draw the torn masonry rim */
    if (e >= -1 && e <= 9) {
      lay(hash(x >> 2, y >> 2, 86) > 0.5 ? MORTAR : k.tone.stone[(hash(x >> 3, y >> 3, 87) * 4) | 0], x < 1040 ? 0.8 : -0.8, -0.2, 0.65);
      return true;
    }
    if (e > -11 && e < -1) px.ao *= 0.82;
    return false;
  }
  if (e >= 0) {
    shaftStrata(x, y, k);
    px.ao *= e < 7 ? 0.42 : Math.max(0.46, 0.78 - Math.min(48, e) * 0.0055);
    return true;
  }
  if (hash(x >> 2, y >> 2, 86) > 0.72 - e * 0.02) {
    lay(MORTAR, 0, 0, 0.66);
    return true;
  }
  if (e > -4) { px.nx = x < 1040 ? 0.8 : -0.8; px.ny = -0.25; }
  else px.ao *= 0.82;
  return false;
}

function chip(x: number, y: number): void {
  const h = hash(x >> 1, y >> 1, 201);
  if (h > 0.9985) { toward(MORTAR, 0.72); px.ny = 0.45; px.ao *= 0.8; }
  else if (hash(x >> 1, (y >> 1) - 1, 201) > 0.9985) px.ny = -0.6;
}

function soot(x: number, y: number): void {
  /* stands at (776, 648) and (1144, 664), candle at (1288, 568) */
  const s1 = Math.abs(x - 776), h1 = 644 - y;
  const s2 = Math.abs(x - 1144), h2 = 660 - y;
  const s3 = Math.abs(x - 1288), h3 = 564 - y;
  if (h1 > 0 && h1 < 98 && s1 < 8 + h1 * 0.13 + hash(x >> 2, y >> 3, 202) * 5) toward(SOOT, 0.36 * (1 - h1 / 110));
  else if (h2 > 0 && h2 < 98 && s2 < 8 + h2 * 0.13 + hash(x >> 2, y >> 3, 203) * 5) toward(SOOT, 0.36 * (1 - h2 / 110));
  else if (h3 > 0 && h3 < 72 && s3 < 6 + h3 * 0.11 + hash(x >> 2, y >> 3, 204) * 4) toward(SOOT, 0.32 * (1 - h3 / 82));
}

function louvreSlat(x: number, y: number, pitch: number, openGap: number, seed: number): void {
  const m = mod(y, pitch), row = Math.floor(y / pitch);
  if (m < pitch - openGap) {
    lay(TIMBER[(hash(row, seed) * 4) | 0], 0, m === 0 ? -0.75 : m === pitch - openGap - 1 ? 0.65 : -0.25, m === pitch - openGap - 1 ? 0.72 : 0.94, m === 0 ? 0.07 : 0);
    /* subtle horizontal bevel & bolt edge */
    if (hash(x >> 3, row, seed + 1) > 0.92 && m === 2) toward(IRON, 0.55);
  } else {
    lay(SLAT_DARK, 0, 0, 0.68);
  }
}

/** bay i=5: intact wide oak louvres + rope cleat & numbered guideboard on lower dado */
function bayIntact(x: number, y: number, u: number, k: Bay): void {
  const sill = k.fl - 60;
  if (y > sill) {
    deep(x, y, k);
    /* wooden rope cleat & wall-mounted oak guideboard */
    if (Math.abs(u - 12) < 16 && y > sill + 12 && y < sill + 34) {
      if (y === sill + 13 || y === sill + 33 || Math.abs(u - 12) === 15) lay(WOOD[2], 0, -0.4, 0.8);
      else lay(WOOD[1], 0, 0, 0.9);
      /* three vertical rope-slot marks in chalk */
      if (y > sill + 18 && y < sill + 28 && (u === 5 || u === 12 || u === 19)) lay(CHALK, 0, 0, 0.85);
      return;
    }
    if (y < sill + 6) px.ao *= 0.7;
    chip(x, y);
    soot(x, y);
    return;
  }
  if (y > sill - 5) { lay(k.tone.v, 0, y === sill - 4 ? -0.75 : 0.4, 0.9); return; }
  if (Math.abs(u) < 3) { lay(WOOD[2], u < 0 ? -0.6 : 0.6, 0, 0.92); return; }
  /* wrought iron bracing strap across middle */
  if (y >= 554 && y <= 557) { lay(IRON, 0, y === 554 ? -0.6 : 0.4, 0.9); return; }
  louvreSlat(x, y, 12, 4, k.i);
}

/** bay i=6: louvres broken and sagging toward the bell drop; diagonal timber bracing visible behind missing slats */
function bayBroken(x: number, y: number, u: number, k: Bay): void {
  const sill = k.fl - 60;
  if (holeTear(x, y, k, true)) return;
  if (y > sill) {
    deep(x, y, k);
    /* fallen snapped louver planks leaning against the dado */
    if (u > -14 && u < 18 && y > sill + 18) {
      const slope = (u + 14) * 0.6;
      if (Math.abs((y - sill - 44) + slope) < 4) { lay(WOOD[0], -0.4, -0.5, 0.9); return; }
    }
    if (y < sill + 6) px.ao *= 0.7;
    chip(x, y);
    return;
  }
  if (y > sill - 5) { lay(k.tone.v, 0, y === sill - 4 ? -0.75 : 0.4, 0.9); return; }
  /* central mullion cracked slightly off-axis near top */
  if (Math.abs(u) < 3 && y > 498) { lay(WOOD[2], u < 0 ? -0.6 : 0.6, 0, 0.9); return; }

  /* diagonal timber bell-frame strut revealed inside the broken right half */
  const row = Math.floor(y / 12);
  const gapRight = u > -10 + hash(row, 211) * 16;
  const missing = gapRight && (y < 596 || row % 3 === 0);
  if (missing) {
    const strut = Math.abs((y - 486) - (u + 8) * 1.45);
    if (strut < 8) {
      lay(WOOD[strut < 2 ? 3 : strut > 6 ? 2 : 1], strut < 4 ? -0.5 : 0.5, -0.3, 0.88);
      if (Math.abs(y - 548) < 3 && Math.abs(u - 16) < 4) lay(IRON, 0, 0, 0.95);
      return;
    }
    lay(HOLE, 0, 0, 0.58);
    return;
  }
  /* slats stay horizontal per snapped course (discrete break steps instead of diagonal warp stripes) */
  const drop = u > 0 ? 3 : 0;
  louvreSlat(x, y - drop, 12, 4, k.i + 2);
}

/** bay i=7 (LANDMARK): the giant timber bell-frame headstock, crossed A-truss, notched bearing blocks & curved wheel housing */
function bayLandmark(x: number, y: number, u: number, k: Bay): void {
  const sill = k.fl - 60;
  /* left side edge meets the bell tear rim (tornEdge), keeping the center landmark open */
  if (x < 1138 && y < 490 && holeTear(x, y, k, true)) return;
  if (y > sill) {
    deep(x, y, k);
    /* recessed timber maintenance tool rack on lower dado */
    if (u > -8 && u < 26 && y > sill + 10 && y < sill + 48) {
      lay(HOLE, 0, 0, 0.62);
      if (y === sill + 14 || y === sill + 15) { lay(WOOD[2], 0, -0.5, 0.9); return; }
      /* iron crowbar & mallet resting inside rack */
      if (Math.abs(u - 4) < 2 && y > sill + 15 && y < sill + 46) { lay(IRON, u < 4 ? -0.5 : 0.5, 0, 0.9); return; }
      if (Math.abs(u - 18) < 2 && y > sill + 20 && y < sill + 45) { lay(WOOD[1], 0, 0, 0.85); return; }
      if (y > sill + 16 && y < sill + 23 && Math.abs(u - 18) < 6) { lay(WOOD[3], 0, -0.5, 0.9); return; }
      return;
    }
    if (y < sill + 6) px.ao *= 0.7;
    chip(x, y);
    return;
  }
  if (y > sill - 5) { lay(k.tone.v, 0, y === sill - 4 ? -0.75 : 0.4, 0.9); return; }

  /* heavy horizontal oak headstock beam (y 510..532) with notched iron bearing straps */
  if (y >= 510 && y <= 532) {
    const by = y - 510;
    if ((Math.abs(u) < 7 && by > 2 && by < 19) || (Math.abs(Math.abs(u) - 24) < 3 && (by === 5 || by === 6 || by === 15 || by === 16))) {
      lay(IRON, u < 0 ? -0.4 : 0.4, by < 8 ? -0.5 : 0.3, 0.94, 0.06);
      return;
    }
    lay(WOOD[by === 0 ? 3 : by > 19 ? 2 : (by & 3) === 0 ? 0 : 1], 0, by === 0 ? -0.8 : by === 22 ? 0.65 : 0, 0.94, by <= 1 ? 0.12 : 0.05);
    return;
  }

  /* massive A-frame diagonal struts supporting the headstock down to the sill */
  const diagL = Math.abs((y - 532) - (-u - 6) * 2.2);
  const diagR = Math.abs((y - 532) - (u - 6) * 2.2);
  if (y > 532 && (diagL < 14 || diagR < 14)) {
    const edge = Math.min(diagL, diagR);
    lay(WOOD[edge < 3 ? 3 : edge > 11 ? 2 : 1], diagL < diagR ? -0.5 : 0.5, -0.25, edge > 11 ? 0.78 : 0.94, edge < 3 ? 0.11 : 0.04);
    return;
  }

  /* curved wooden brake-wheel arc in the upper arch behind the headstock */
  const wr = Math.hypot(u, y - 506);
  if (y < 510 && wr > 24 && wr < 32) {
    lay(WOOD[wr < 27 ? 2 : 3], u / 32, (y - 506) / 32, 0.92, wr > 29 ? 0.10 : 0.04);
    return;
  }
  if (y < 510 && wr < 25 && (Math.abs(u) < 3 || Math.abs(y - 506 + u) < 3 || Math.abs(y - 506 - u) < 3)) {
    lay(WOOD[0], 0, -0.2, 0.88, 0.05);
    return;
  }

  /* background fine broken louvres behind the giant frame */
  louvreSlat(x, y, 10, 4, k.i + 4);
}

/** bay i=8: intact paired fine-pitched oak louvres with central iron wind-rod & chalk dust on sill */
function bayPaired(x: number, y: number, u: number, k: Bay): void {
  const sill = k.fl - 60;
  if (y > sill) {
    deep(x, y, k);
    /* damp stain dripping under the wheel sill */
    if (hash(x >> 2, 215) > 0.76 && y < sill + 16 + hash(x >> 2, 216) * 32) toward(DAMP, 0.34);
    if (y < sill + 6) px.ao *= 0.7;
    chip(x, y);
    soot(x, y);
    return;
  }
  if (y > sill - 5) {
    lay(k.tone.v, 0, y === sill - 4 ? -0.75 : 0.4, 0.9);
    if (y === sill - 4 && hash(x >> 1, 217) > 0.65) toward(CHALK, 0.35);
    return;
  }
  /* paired vertical mullions dividing bay into 3 slim louvered lights */
  if (Math.abs(Math.abs(u) - 18) < 2) { lay(WOOD[2], u < 0 ? -0.6 : 0.6, 0, 0.92); return; }
  /* vertical iron wind-rod in the center */
  if (Math.abs(u) < 2) { lay(IRON, u < 0 ? -0.5 : 0.5, 0, 0.88); return; }
  louvreSlat(x, y, 8, 3, k.i + 6);
}

export const wall: Wall = {
  tint: [126, 94, 84], k: 0.56, brick: [30, 10], bay: 9, half: 3.2, floor: 44, ceil: 27,
  inside(x, y, u, _d, k) {
    if (y < k.ce) { if (!holeTear(x, y, k)) { deep(x, y, k); chip(x, y); } return; }
    if (k.i === 5) bayIntact(x, y, u, k);
    else if (k.i === 6) bayBroken(x, y, u, k);
    else if (k.i === 7) bayLandmark(x, y, u, k);
    else bayPaired(x, y, u, k);
  },
  outside(x, y, _u, d, k) {
    /* shaft above the belfry room (y 240..431): MUST match spire & script across tornEdge */
    if (y < k.ce) {
      if (holeTear(x, y, k)) return;
      chip(x, y);
      if (hash(x >> 2, 218) > 0.72) toward(DAMP, 0.28);
      return;
    }
    if (holeTear(x, y, k, true)) return;
    /* stepped masonry cracks fanning out from the bell-hole tear along 30x10 brick mortar joints */
    if (y < 520 && d < -7) {
      const row = Math.floor(y / 10), ry = mod(y, 10);
      const r0 = 43;
      const cL = 948 - (row - r0) * 4 + ((hash(row, 219) * 3) | 0) * 3;
      const cLp = 948 - (row - 1 - r0) * 4 + ((hash(row - 1, 219) * 3) | 0) * 3;
      const cR = 1134 + (row - r0) * 4 + ((hash(row, 220) * 3) | 0) * 3;
      const cRp = 1134 + (row - 1 - r0) * 4 + ((hash(row - 1, 220) * 3) | 0) * 3;
      const onL = (x >= cL && x < cL + 2) || (ry === 0 && x >= Math.min(cL, cLp) && x <= Math.max(cL, cLp) + 1);
      const onR = (x >= cR && x < cR + 2) || (ry === 0 && x >= Math.min(cR, cRp) && x <= Math.max(cR, cRp) + 1);
      if (onL || onR) { lay(MORTAR, 0, 0, 0.56); return; }
    }
    if (d < -7 && hash(x >> 2, 221) > 0.75 && y > k.ce + hash(x >> 2, 222) * 60 && y < k.ce + 130) px.ao *= 0.78;
    chip(x, y);
    soot(x, y);
  }
};
