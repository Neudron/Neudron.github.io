/* d2: the organ loft. Five bays visible, no two alike:
   i=12 plain intact small choir pipes in V-profile; i=13 broken/collapsed rank exposing bellows behind snapped pipes;
   i=14 LANDMARK: the grand cathedral organ case with gilt-bronze crown tracery, wide bass pipes, labium mouths & console manual;
   i=15 exposed wooden pleated bellows & vertical tracker rods; i=16 square-section dark oak stopped bourdon pipes. Unlit colours only. */
import { HOLE, IRON, MORTAR, WOOD, deep, hash, lay, mix, mod, px, toward, type Bay, type RGB, type Wall } from '../paint.ts';

const TIN: readonly RGB[] = [[84, 82, 98], [108, 104, 122], [96, 92, 110], [72, 70, 86]];
const TIN_EDGE: RGB = [118, 114, 130];
const BRASS: RGB = [116, 98, 72];
const LEATHER: RGB = [74, 58, 52];
const SOOT: RGB = [18, 15, 24];
const DAMP: RGB = [28, 24, 34];

function chip(x: number, y: number): void {
  const h = hash(x >> 1, y >> 1, 301);
  if (h > 0.9985) { toward(MORTAR, 0.72); px.ny = 0.45; px.ao *= 0.8; }
  else if (hash(x >> 1, (y >> 1) - 1, 301) > 0.9985) px.ny = -0.6;
}

function soot(x: number, y: number): void {
  /* stands at (1400, 680) & (1864, 680); candles at (1608, 440), (1720, 440), (1464, 504) */
  if (y < 680 && 680 - y < 90) {
    const h = 680 - y, s = Math.min(Math.abs(x - 1400), Math.abs(x - 1864));
    if (s < 8 + h * 0.13 + hash(x >> 2, y >> 3, 302) * 5) { toward(SOOT, 0.35 * (1 - h / 100)); return; }
  }
  const c1 = Math.abs(x - 1608), hc1 = 436 - y;
  const c2 = Math.abs(x - 1720), hc2 = 436 - y;
  const c3 = Math.abs(x - 1464), hc3 = 500 - y;
  if (hc1 > 0 && hc1 < 64 && c1 < 6 + hc1 * 0.12) toward(SOOT, 0.32 * (1 - hc1 / 72));
  else if (hc2 > 0 && hc2 < 68 && c2 < 6 + hc2 * 0.12) toward(SOOT, 0.32 * (1 - hc2 / 78));
  else if (hc3 > 0 && hc3 < 64 && c3 < 6 + hc3 * 0.12) toward(SOOT, 0.32 * (1 - hc3 / 72));
}

/** paints one cylindrical tin pipe with bevelled labium mouth, ears and tuning band */
function tinPipe(u: number, y: number, w: number, foot: number, top: number): void {
  const m = mod(u + (w >> 1), w) - (w >> 1);
  if (y < top || y > foot) { lay(HOLE, 0, 0, 0.58); return; }
  if (Math.abs(m) >= (w >> 1)) { lay(HOLE, 0, 0, 0.62); return; }
  /* labium V-mouth near pipe foot */
  const mouthY = foot - 14;
  if (y > mouthY - 8 && y < mouthY + 6) {
    const hw = Math.max(1, (w >> 1) - 1);
    if (y >= mouthY && y < mouthY + 4 && Math.abs(m) < hw) { lay(HOLE, 0, 0.45, 0.55); return; }
    if (y >= mouthY - 5 && y < mouthY && Math.abs(m) <= (y - (mouthY - 5)) * 0.7) {
      lay(TIN[3], 0, -0.5, 0.86);
      return;
    }
    if (y === mouthY + 4 && Math.abs(m) < hw) { lay(TIN_EDGE, 0, -0.6, 0.92); return; }
  }
  /* decorative brass tuning band */
  if (Math.abs(y - (top + 28)) < 2 || Math.abs(y - (foot - 44)) < 2) {
    lay(BRASS, m / (w * 0.5), -0.3, 0.94);
    return;
  }
  const n = m / ((w >> 1) + 0.4);
  const ti = n < -0.3 ? 1 : n > 0.3 ? 3 : 2;
  lay(TIN[ti], n, 0, 0.94);
}

/** moulded oak windchest cornice across the pipe foot */
function chestBar(x: number, y: number, top: number): boolean {
  if (y < top || y > top + 12) return false;
  const dy = y - top;
  if (dy === 0 || dy === 1) lay(WOOD[3], 0, -0.75, 0.94);
  else if (dy === 11 || dy === 12) lay(WOOD[2], 0, 0.6, 0.78);
  else if (dy === 5 && mod(x, 12) < 2) lay(BRASS, 0, 0, 0.92);
  else lay(WOOD[1], 0, 0, 0.88);
  return true;
}

/** bay i=12 (plain): tidy choir pipes in clean V-profile */
function bayPlain(x: number, y: number, u: number, k: Bay): void {
  const foot = k.fl - 62;
  if (chestBar(x, y, foot)) return;
  if (y > foot + 12) { deep(x, y, k); chip(x, y); soot(x, y); return; }
  const idx = Math.floor((u + 44) / 8);
  const drop = Math.abs(idx - 5) * 6;
  tinPipe(u, y, 8, foot, k.ce + 42 + drop);
}

/** bay i=13 (broken): snapped & bent pipes leaving gaps showing the wooden chest slats behind */
function bayBroken(x: number, y: number, u: number, k: Bay): void {
  const foot = k.fl - 62;
  if (chestBar(x, y, foot)) return;
  if (y > foot + 12) {
    deep(x, y, k);
    /* a fallen tin pipe leaning on the lower brick dado */
    if (Math.abs((y - foot - 34) - u * 0.45) < 4 && Math.abs(u) < 24) {
      lay(TIN[1], 0, -0.5, 0.9);
      return;
    }
    chip(x, y);
    return;
  }
  const idx = Math.floor((u + 44) / 10);
  /* two middle pipes completely missing: snapped wooden rack stubs over recessed stone */
  if (idx === 3 || idx === 4) {
    const sh = mod(y, 38);
    if (sh < 3 && (u < -8 + hash(y >> 4, 320) * 6 || u > 6 - hash(y >> 4, 321) * 6)) lay(WOOD[2], 0, -0.4, 0.74);
    else lay(HOLE, 0, 0, 0.56);
    return;
  }
  /* cracked wooden pipe-rack bar sagging across the arch */
  const rackY = 562 + Math.round(u * 0.12);
  if (Math.abs(y - rackY) < 3) {
    lay(WOOD[y < rackY ? 3 : 2], 0, y < rackY ? -0.6 : 0.4, 0.88);
    return;
  }
  const tilt = idx === 2 ? Math.round((foot - y) * 0.08) : 0;
  const top = idx === 5 ? 548 : k.ce + 36 + Math.abs(idx - 4) * 5;
  tinPipe(u + tilt, y, 10, foot, top);
}

/** bay i=14 (LANDMARK): grand cathedral organ case with gilt crown tracery, wide bass tower & console manual */
function bayLandmark(x: number, y: number, u: number, k: Bay): void {
  const foot = k.fl - 68;
  const a = Math.abs(u);
  if (chestBar(x, y, foot)) return;
  if (y > foot + 12) {
    /* carved organ console manual / keyboard desk on the dado */
    if (a < 28 && y >= foot + 18 && y < foot + 48) {
      if (a >= 25 || y === foot + 18) { lay(WOOD[3], u < 0 ? -0.5 : 0.5, -0.5, 0.92); return; }
      if (y > foot + 24 && y < foot + 31) {
        /* ivory & ebony key stripe pattern */
        const km = mod(u + 24, 4);
        lay(km === 0 ? HOLE : km === 2 && y < foot + 28 ? HOLE : mix(TIN_EDGE, BRASS, 0.25), 0, -0.4, 0.92);
        return;
      }
      if (y > foot + 34 && y < foot + 40 && mod(u + 22, 6) < 2) { lay(BRASS, 0, 0, 0.94); return; }
      lay(WOOD[0], 0, 0, 0.86);
      return;
    }
    deep(x, y, k);
    chip(x, y);
    return;
  }
  /* ornate gilt-bronze gothic crown frieze across the upper tower (visible above foreground pipes) */
  if (y >= k.ce + 30 && y < k.ce + 48 && a < 38) {
    const trefoil = mod(a, 10);
    if (y === k.ce + 30 || y === k.ce + 47 || trefoil < 2 || (y > k.ce + 35 && trefoil > 3 && trefoil < 7)) {
      lay(BRASS, u < 0 ? -0.35 : 0.35, y === k.ce + 30 ? -0.7 : 0, 0.96);
      return;
    }
    lay(HOLE, 0, 0, 0.55);
    return;
  }
  /* central rose crest finial rising toward the arch apex */
  const roseD = Math.hypot(u, y - (k.ce + 56));
  if (roseD > 6 && roseD < 10) {
    lay(BRASS, u / 10, (y - (k.ce + 56)) / 10, 0.96);
    return;
  }
  /* grand center bass pipe + symmetric stepped wings */
  if (a < 7) {
    tinPipe(u, y, 14, foot, k.ce + 48);
  } else if (a < 18) {
    tinPipe(u < 0 ? u + 12 : u - 12, y, 10, foot, k.ce + 56);
  } else {
    tinPipe(u < 0 ? u + 24 : u - 24, y, 11, foot, k.ce + 68);
  }
}

/** bay i=15 (something left in it): exposed leather-pleated bellows, wooden wind-frame & vertical iron tracker rods */
function bayBellows(x: number, y: number, u: number, k: Bay): void {
  const foot = k.fl - 62;
  if (chestBar(x, y, foot)) return;
  if (y > foot + 12) { deep(x, y, k); chip(x, y); return; }
  /* left half: angled wedge bellows with timber lid, iron lever & deep diagonal leather folds */
  if (u < 6 && u > -34 && y > 518) {
    const edge = u < -31 || u > 3;
    const lidY = 532 + Math.round((u + 31) * 0.25);
    if (edge) { lay(WOOD[2], u < -31 ? -0.6 : 0.6, 0, 0.9); return; }
    /* iron pump-lever arm rising above lid */
    if (Math.abs((y - 522) - (u + 26) * 0.3) < 2 && u > -28 && u < 2) {
      lay(IRON, 0, -0.5, 0.94);
      return;
    }
    if (y < lidY - 2) { deep(x, y, k); return; }
    if (y < lidY + 5) { lay(WOOD[y < lidY ? 3 : 1], 0, -0.6, 0.94); return; }
    if (y > foot - 14) { lay(WOOD[2], 0, 0.4, 0.88); return; }
    const pleat = mod((y - lidY) + ((u + 34) >> 3), 10);
    lay(pleat < 4 ? LEATHER : mix(LEATHER, HOLE, 0.56), pleat < 4 ? -0.15 : 0.15, pleat < 4 ? -0.6 : 0.6, pleat === 4 ? 0.58 : 0.88);
    return;
  }
  /* vertical iron tracker rods & brass pressure block */
  if (u >= 6 && u < 18) {
    if (Math.abs(u - 10) < 1.5 || Math.abs(u - 15) < 1.5) { lay(IRON, u === 10 || u === 15 ? 0.5 : -0.5, 0, 0.9); return; }
    if (y > 576 && y < 588 && u > 7 && u < 18) { lay(BRASS, 0, y === 576 ? -0.6 : 0, 0.92); return; }
    deep(x, y, k);
    return;
  }
  /* slim choir pipes along the right edge */
  tinPipe(u - 22, y, 9, foot, k.ce + 56);
}

/** bay i=16: heavy square-section dark oak stopped bourdon pipes with stopper handles */
function bayWoodPipes(x: number, y: number, u: number, k: Bay): void {
  const foot = k.fl - 62;
  if (chestBar(x, y, foot)) return;
  if (y > foot + 12) { deep(x, y, k); chip(x, y); soot(x, y); return; }
  const idx = Math.floor((u + 42) / 14);
  const px0 = mod(u + 42, 14);
  const top = k.ce + 48 + Math.abs(idx - 2) * 14;
  if (y < top - 10) { deep(x, y, k); return; }
  /* wooden stopper handle sticking out the top of each bourdon pipe */
  if (y < top) {
    if (px0 >= 5 && px0 <= 8) lay(WOOD[3], px0 === 5 ? -0.5 : 0.5, y === top - 10 ? -0.7 : 0, 0.92);
    else deep(x, y, k);
    return;
  }
  if (px0 === 0 || px0 === 13) { lay(HOLE, 0, 0, 0.6); return; }
  /* flat square wood mouth */
  if (y > foot - 16 && y < foot - 8 && px0 > 2 && px0 < 11) {
    lay(y > foot - 12 ? HOLE : WOOD[2], 0, -0.5, 0.65);
    return;
  }
  if (y === top || y === top + 1) { lay(BRASS, 0, -0.6, 0.92); return; }
  lay(WOOD[px0 < 4 ? 3 : px0 > 9 ? 2 : 1], px0 === 1 ? -0.55 : px0 === 12 ? 0.55 : 0, 0, 0.92);
}

export const wall: Wall = {
  tint: [112, 94, 104], k: 0.5, brick: [22, 11], bay: 7, half: 2.6, floor: 44, ceil: 27,
  inside(x, y, u, _d, k) {
    if (k.i === 14) bayLandmark(x, y, u, k);
    else if (k.i === 13) bayBroken(x, y, u, k);
    else if (k.i === 15) bayBellows(x, y, u, k);
    else if (k.i === 16) bayWoodPipes(x, y, u, k);
    else bayPlain(x, y, u, k);
  },
  outside(x, y, _u, d, k) {
    /* acoustic oak string-course across upper spandrels */
    if (y >= k.ce + 18 && y < k.ce + 22 && d < -9) {
      lay(WOOD[y === k.ce + 18 ? 3 : 1], 0, y === k.ce + 18 ? -0.7 : 0.4, 0.9);
      return;
    }
    /* crack climbing from broken bay i=13 into the vault */
    if (k.i === 13 && y < k.spring - 10) {
      const c = 1522 + Math.round((k.spring - y) * 0.28) + ((hash(y >> 3, 310) * 5) | 0);
      if (Math.abs(x - c) < 1.3) { lay(MORTAR, 0, 0, 0.56); return; }
    }
    /* damp streaks on the right side near the shaft drop */
    if (x > 1860 && d < -7 && hash(x >> 2, 311) > 0.72 && y < k.ce + 140) toward(DAMP, 0.28);
    chip(x, y);
    soot(x, y);
  }
};
