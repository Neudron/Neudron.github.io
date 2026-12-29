/* d4 (the scriptorium) and the crossing under the belfry. No two bays equal on screen:
   i=2 scroll pigeonholes with red wax seals; i=3 sparse half-emptied working shelves;
   i=4 LANDMARK: tall chained-folio index case with gothic pediment & central open illuminated codex niche;
   i=5 collapsed/broken shelf with tumbled angled books & damp seepage; i=6 apothecary ink & scroll cabinet with panelled oak doors;
   i=7..8 torn apart around the bell hole via shared tornEdge(); i=9 crossing ledger-chest bay. Unlit colours only. */
import { HOLE, IRON, MORTAR, WOOD, deep, hash, lay, mix, mod, px, tornEdge, toward, type Bay, type RGB, type Wall } from '../paint.ts';

const SPINE: readonly RGB[] = [[72, 48, 56], [62, 54, 76], [78, 66, 58], [52, 60, 68], [84, 74, 66]];
const PARCHMENT: RGB = [98, 90, 78];
const RUBRIC: RGB = [94, 48, 50];
const BRASS: RGB = [96, 82, 64];
const GLASS_INK: RGB = [42, 64, 72];
const SOOT: RGB = [18, 15, 24];
const DAMP: RGB = [30, 24, 34];
const HAZE: RGB = [34, 28, 42];
const SHAFT_DARK: RGB = [26, 22, 34];
const SHAFT_SLATE: RGB = [38, 32, 44];

/** pushes background arch bookshelves into atmospheric haze so walkable foreground ledges pop cleanly in greyscale */
function recede(amt = 0.44, aoCap = 0.66): void {
  toward(HAZE, amt);
  px.ao = Math.min(px.ao, aoCap);
  px.nx *= 0.5;
  px.ny *= 0.5;
}

function shaftStrata(x: number, y: number, k: Bay): void {
  const b = Math.floor(y / 12), n = y - b * 12;
  const step = 26, sx = x + ((b & 1) * 13) + ((hash(b, 81) * 7) | 0), col = Math.floor(sx / step), m = sx - col * step;
  const q = hash(col, b, 83);
  if (n === 0 || m === 0) { lay(MORTAR, 0, 0, 0.48); return; }
  lay(q > 0.45 ? SHAFT_SLATE : SHAFT_DARK, m === 1 ? -0.45 : m === step - 1 ? 0.45 : 0, n === 1 ? -0.65 : n === 11 ? 0.5 : 0, n > 10 ? 0.52 : 0.72);
  toward(k.tone.deep[(q * 4) | 0], 0.28);
  if (hash(x >> 2, 84) > 0.86) px.ao *= 0.8;
  else if (hash(x >> 1, y >> 1, 85) > 0.97) px.ao *= 0.56;
}

/** exact shared tear around x 58..71 so belfry, crossing and cistern align */
function holeTear(x: number, y: number, k: Bay): boolean {
  if (x < 920 || x > 1160) return false;
  const e = tornEdge(x, y);
  if (e < -11) return false;
  if (e >= 0) {
    shaftStrata(x, y, k);
    px.ao *= e < 6 ? 0.42 : Math.max(0.46, 0.78 - Math.min(48, e) * 0.0055);
    return true;
  }
  if (hash(x >> 2, y >> 2, 86) > 0.72 - e * 0.02) {
    lay(MORTAR, 0, 0, 0.72);
    return true;
  }
  if (e > -4) { px.nx = x < 1040 ? 0.8 : -0.8; px.ny = -0.25; }
  else px.ao *= 0.86;
  return false;
}

function chip(x: number, y: number): void {
  const h = hash(x >> 1, y >> 1, 401);
  if (h > 0.988) { toward(MORTAR, 0.72); px.ny = 0.45; px.ao *= 0.8; }
  else if (hash(x >> 1, (y >> 1) - 1, 401) > 0.988) px.ny = -0.6;
}

function soot(x: number, y: number): void {
  /* candles (776,936), (456,952), (360,856); stands (616,1064), (232,1064), (1240,1064) */
  const hS = 1060 - y, sS = Math.min(Math.abs(x - 616), Math.abs(x - 232), Math.abs(x - 1240));
  if (hS > 0 && hS < 96 && sS < 8 + hS * 0.13 + hash(x >> 2, y >> 3, 402) * 5) { toward(SOOT, 0.36 * (1 - hS / 108)); return; }
  const h1 = 932 - y, s1 = Math.abs(x - 776);
  const h2 = 948 - y, s2 = Math.abs(x - 456);
  if (h1 > 0 && h1 < 64 && s1 < 6 + h1 * 0.12) toward(SOOT, 0.32 * (1 - h1 / 74));
  else if (h2 > 0 && h2 < 64 && s2 < 6 + h2 * 0.12) toward(SOOT, 0.32 * (1 - h2 / 74));
}

function bookRow(x: number, v: number, sh: number, density: number, k: Bay, seed: number): void {
  const row = Math.floor(v / 21), col = Math.floor(x / 5), m = mod(x, 5);
  const kk = hash(col, row, seed);
  if (kk > density || sh < 4 + kk * 6) { lay(HOLE, 0, 0, 0.56); toward(HAZE, 0.4); return; }
  if (m === 0) { lay(HOLE, 0, 0, 0.62); toward(HAZE, 0.52); return; }
  const sp = SPINE[((kk * 53) % 5) | 0];
  lay(sp, m === 1 ? -0.35 : m === 4 ? 0.35 : 0, 0, 0.58 * k.inn + 0.14);
  /* raised spine cord bands on thicker volumes */
  if (kk > 0.35 && (sh === 9 || sh === 16)) toward(BRASS, 0.22);
  recede(0.46, 0.64);
}

/** diamond scroll pigeonholes with parchment rolls and wax seals (hazed into background) */
function scrollRack(x: number, y: number, k: Bay): void {
  const sx = mod(x, 12) - 6, sy = mod(y, 12) - 6;
  if (Math.abs(sx) + Math.abs(sy) > 5) { lay(WOOD[1], sx > 0 ? 0.3 : -0.3, sy > 0 ? 0.3 : -0.3, 0.68); recede(0.44, 0.64); return; }
  const r = Math.hypot(sx, sy), kk = hash(Math.floor(x / 12), Math.floor(y / 12), 411);
  if (kk < 0.25) { lay(HOLE, 0, 0, 0.56); toward(HAZE, 0.38); return; }
  if (r < 4) {
    lay(r < 1.3 && kk > 0.68 ? RUBRIC : PARCHMENT, sx / 5, sy / 5, 0.64 * k.inn + 0.1);
    recede(0.44, 0.64);
    return;
  }
  lay(HOLE, 0, 0, 0.58); toward(HAZE, 0.38);
}

/** bay i=2: parchment scroll alcove */
function bayScrolls(x: number, y: number, u: number, k: Bay): void {
  const v = y - k.ce;
  if (y > k.fl - 66) { deep(x, y, k); chip(x, y); return; }
  if (Math.abs(u) < 2) { lay(WOOD[0], u < 0 ? -0.4 : 0.4, 0, 0.68); recede(0.44, 0.66); return; }
  if (mod(v, 21) < 3) { lay(WOOD[1], 0, -0.35, 0.7); recede(0.46, 0.66); return; }
  scrollRack(x, y, k);
}

/** bay i=3: sparse half-emptied working shelves, exposed peg holes & stacked flat folios */
function baySparse(x: number, y: number, u: number, k: Bay): void {
  const v = y - k.ce, sh = mod(v, 21), row = Math.floor(v / 21), a = Math.abs(u);
  if (a < 2 || Math.abs(a - k.half * 0.52) < 1.5) { lay(WOOD[0], u < 0 ? -0.4 : 0.4, 0, 0.68); recede(0.44, 0.66); return; }
  if (sh < 3) { lay(WOOD[1], 0, sh === 0 ? -0.5 : 0.3, 0.7); recede(0.46, 0.66); return; }
  /* top shelves stripped bare revealing dark stone and peg holes */
  if (row < 4) {
    deep(x, y, k);
    if (mod(x, 10) === 4 && (sh === 6 || sh === 14)) lay(HOLE, 0, 0, 0.55);
    return;
  }
  /* a couple neat flat-lying stacks on row 5 */
  if (row === 5 && u > -22 && u < 14 && sh > 10) {
    lay(SPINE[(sh >> 2) % 5], 0, -0.3, 0.68);
    if (mod(sh, 3) === 0) lay(PARCHMENT, 0, 0, 0.66);
    recede(0.42, 0.64);
    return;
  }
  bookRow(x, v, sh, 0.56, k, 412);
}

/** bay i=4 (LANDMARK): grand chained-folio index case with gothic pediment & central open illuminated codex niche (below beam) */
function bayLandmark(x: number, y: number, u: number, k: Bay): void {
  const v = y - k.ce, sh = mod(v, 21), a = Math.abs(u);
  /* central arched reading niche holding open vellum codex (y 958..1040, clean under platform beam at 944) */
  if (a < 26 && y >= 956 && y < 1042) {
    if (a >= 22 || y < 962 || y > 1036) {
      lay(WOOD[3], u < 0 ? -0.5 : 0.5, y < 962 ? -0.6 : 0.45, 0.82);
      recede(0.24, 0.78);
      return;
    }
    /* brass header plaque */
    if (y >= 966 && y < 973 && a < 15) { lay(BRASS, 0, -0.35, 0.86); recede(0.2, 0.82); return; }
    /* angled wooden lectern & open two-page manuscript */
    if (y >= 984 && y < 1028 && a < 19) {
      if (a < 1) { lay(MORTAR, 0, 0, 0.58); return; }
      if (y >= 1022) { lay(WOOD[2], 0, 0.4, 0.8); recede(0.22, 0.76); return; }
      /* red rubric illuminated initial block on upper-left page */
      if (u < -8 && u > -16 && y >= 989 && y < 998) { lay(RUBRIC, 0, -0.3, 0.86); recede(0.18, 0.82); return; }
      /* ruled script lines across both vellum pages */
      const line = mod(y, 4) === 0 && a > 3 && a < 16;
      lay(line ? mix(PARCHMENT, HOLE, 0.52) : PARCHMENT, u < 0 ? -0.2 : 0.2, -0.2, 0.84);
      recede(0.22, 0.8);
      return;
    }
    deep(x, y, k);
    return;
  }

  /* carved oak cornice & gothic uprights */
  if (a < 2 || Math.abs(a - k.half * 0.52) < 2) { lay(WOOD[0], u < 0 ? -0.4 : 0.4, 0, 0.7); recede(0.42, 0.66); return; }
  if (sh < 3) {
    lay(WOOD[sh === 0 ? 3 : 1], 0, sh === 0 ? -0.55 : 0.3, 0.72);
    /* iron chaining bar across the tall folio rows */
    if (sh === 1 && y > 1018) lay(IRON, 0, -0.25, 0.74);
    recede(0.44, 0.66);
    return;
  }
  bookRow(x, v, sh, 0.94, k, 415);
  /* thin diagonal iron security chain across bottom folio row */
  if (y > 1044 && y < 1050 && mod(x + y, 7) < 2) { lay(IRON, 0, -0.2, 0.74); recede(0.36, 0.68); }
}

/** bay i=5 (broken): snapped diagonal shelf, tumbled angled books, damp seepage down back wall */
function bayBroken(x: number, y: number, u: number, k: Bay): void {
  const v = y - k.ce, row = Math.floor(v / 21), sh = mod(v, 21), a = Math.abs(u);
  if (a < 2) { lay(WOOD[0], u < 0 ? -0.4 : 0.4, 0, 0.68); recede(0.44, 0.66); return; }
  /* damp seepage stain running down the center of the collapsed case */
  const damp = Math.abs(u + 4) < 18 && y > k.ce + 50 && y < k.fl - 20;
  /* middle-upper shelves (row 3..5) collapsed diagonally, clearly visible left of bookcase & ladder */
  if (row >= 3 && row <= 5) {
    const breakLine = 918 + Math.round(u * 0.45);
    if (Math.abs(y - breakLine) < 3) { lay(WOOD[2], 0, -0.4, 0.7); recede(0.42, 0.66); return; }
    if (y > breakLine && y < breakLine + 20 && hash(x >> 2, y >> 2, 420) > 0.36) {
      /* tumbled heaped books */
      lay(SPINE[mod((x >> 2) + (y >> 1), 5)], 0, -0.25, 0.66);
      recede(0.44, 0.64);
      return;
    }
    deep(x, y, k);
    if (damp) toward(DAMP, 0.36);
    return;
  }
  if (sh < 3) { lay(WOOD[1], 0, sh === 0 ? -0.5 : 0.3, 0.7); recede(0.46, 0.66); return; }
  bookRow(x, v, sh, 0.72, k, 422);
  if (damp) toward(DAMP, 0.25);
}

/** bay i=6 (something left in it): upper scroll pigeonholes, panelled oak ink cabinet & dark ink jars */
function bayCabinet(x: number, y: number, u: number, k: Bay): void {
  const v = y - k.ce, row = Math.floor(v / 21), sh = mod(v, 21), a = Math.abs(u);
  if (a < 2) { lay(WOOD[0], u < 0 ? -0.4 : 0.4, 0, 0.68); recede(0.44, 0.66); return; }
  if (row < 4) {
    if (sh < 3) { lay(WOOD[1], 0, -0.4, 0.7); recede(0.46, 0.66); return; }
    scrollRack(x, y, k);
    return;
  }
  /* oak panelled cabinet with brass lock (y 960..1038) */
  if (y >= 960 && y < 1038 && a < 36) {
    const inner = Math.abs(mod(u, 18) - 9);
    if (y < 965 || y > 1033 || a > 33) { lay(WOOD[3], 0, -0.45, 0.74); recede(0.38, 0.68); return; }
    if (a < 2) { lay(HOLE, 0, 0, 0.56); return; }
    if (Math.abs(a - 6) < 2 && y > 996 && y < 1003) { lay(BRASS, 0, 0, 0.78); recede(0.32, 0.72); return; }
    /* recessed raised panels */
    if (inner < 6 && y > 974 && y < 1024) lay(WOOD[1], inner === 5 ? 0.3 : 0, 0, 0.68);
    else lay(WOOD[0], 0, 0, 0.66);
    recede(0.4, 0.66);
    return;
  }
  /* dark glass ink jars on the shelf just above the cabinet */
  if (y >= 942 && y < 960) {
    const jm = mod(u + 30, 14);
    if (jm >= 4 && jm <= 9 && y >= 949) {
      lay(y < 952 ? WOOD[2] : GLASS_INK, (jm - 6.5) / 4, 0, 0.74);
      recede(0.34, 0.7);
      return;
    }
    deep(x, y, k);
    return;
  }
  if (sh < 3) { lay(WOOD[1], 0, -0.4, 0.7); recede(0.46, 0.66); return; }
  bookRow(x, v, sh, 0.88, k, 426);
}

/** bay i=9 (crossing archive): quiet stone vault recess with ledger rack */
function bayCrossing(x: number, y: number, u: number, k: Bay): void {
  const v = y - k.ce, sh = mod(v, 21);
  if (y > k.fl - 80 && Math.abs(u) < 34) {
    if (Math.abs(u) < 2 || Math.abs(Math.abs(u) - 32) < 2) { lay(WOOD[0], 0, 0, 0.68); recede(0.44, 0.66); return; }
    if (sh < 3) { lay(WOOD[1], 0, -0.4, 0.7); recede(0.46, 0.66); return; }
    bookRow(x, v, sh, 0.65, k, 430);
    return;
  }
  deep(x, y, k);
  chip(x, y);
  soot(x, y);
}

export const wall: Wall = {
  tint: [118, 88, 68], k: 0.6, brick: [20, 9], bay: 8, half: 3.1, floor: 69, ceil: 51,
  inside(x, y, u, _d, k) {
    if (holeTear(x, y, k)) return;
    if (k.i === 4) bayLandmark(x, y, u, k);
    else if (k.i === 3) baySparse(x, y, u, k);
    else if (k.i === 5) bayBroken(x, y, u, k);
    else if (k.i === 6) bayCabinet(x, y, u, k);
    else if (k.i === 2) bayScrolls(x, y, u, k);
    else if (k.i >= 9) bayCrossing(x, y, u, k);
    else { deep(x, y, k); chip(x, y); }
  },
  outside(x, y, _u, d, k) {
    if (holeTear(x, y, k)) return;
    /* wooden cornice frieze strip under the vault */
    if (y >= k.ce + 16 && y < k.ce + 20 && d < -9) {
      lay(WOOD[y === k.ce + 16 ? 3 : 1], 0, y === k.ce + 16 ? -0.7 : 0.4, 0.88);
      return;
    }
    if (x > 905 && x < 960 && d < -7 && hash(x >> 2, 431) > 0.72) toward(DAMP, 0.3);
    chip(x, y);
    soot(x, y);
  }
};
