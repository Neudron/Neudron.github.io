/* d0: the spire, the only part above ground. Three bays, no two alike: a cracked north lancet (i=4), the open bell-chamber arch beneath the far slope of the broken roof (i=5, landmark),
   and an iron-strapped shutter door with coiled rope (i=6). Below the torn roofline runs the far side of the pitched slate roof with exposed rafters and battens; along the floor lie fallen
   slates, chipped stone and moss. Unlit colours only: moon and candles do the lighting. */
import { HOLE, IRON, MORTAR, WOOD, deep, hash, lay, mix, mod, px, toward, type Bay, type RGB, type Wall } from '../paint.ts';

const SLATE: readonly RGB[] = [[44, 48, 66], [54, 58, 78], [38, 42, 60], [62, 66, 86]];
const SLATE_EDGE: RGB = [66, 70, 88];
const MOSS: readonly RGB[] = [[44, 58, 52], [54, 68, 56], [36, 48, 44]];
const HEMP: RGB = [110, 92, 74];
const SOOT: RGB = [18, 15, 24];
const DAMP: RGB = [26, 26, 40];
const SKY_SLIT: RGB = [12, 14, 24];
const CHIP_S = 60;

/** smallest scale: weathered stone corner chips and shallow pockmarks */
function chip(x: number, y: number): void {
  const h = hash(x >> 1, y >> 1, CHIP_S);
  if (h > 0.9985) { toward(MORTAR, 0.72); px.ny = 0.45; px.ao *= 0.8; }
  else if (hash(x >> 1, (y >> 1) - 1, CHIP_S) > 0.9985) px.ny = -0.6;
}

/** rain streaks falling from the open top and damp/moss climbing off the floor */
function weather(x: number, y: number, k: Bay): void {
  const col = x >> 2, h1 = hash(col, 101);
  if (h1 > 0.68 && y > 82 && y < 120 + hash(col, 102) * 106) {
    const fade = Math.max(0.18, 1 - (y - 82) / 150);
    toward(DAMP, 0.34 * fade);
    px.ao *= 0.86 + (1 - fade) * 0.1;
  }
  const mh = hash(x >> 1, 103) * 11 + hash(x >> 3, 104) * 10;
  if (y > k.fl - 14 - mh && y < k.fl - 14 && hash(x >> 1, y >> 1, 105) > 0.28) {
    const m = MOSS[(hash(x >> 2, y >> 2, 106) * 3) | 0];
    toward(m, 0.62);
    px.ny = -0.35;
  }
}

/** soot plume over either candle on the spire floor (x 888 and 1192, y 200) */
function soot(x: number, y: number): void {
  const s = Math.min(Math.abs(x - 888), Math.abs(x - 1192)), h = 196 - y;
  if (h > 0 && h < 86 && s < 7 + h * 0.12 + hash(x >> 2, y >> 3, 107) * 5) {
    toward(SOOT, 0.36 * (1 - h / 100));
    px.ao *= 0.72 + h * 0.0028;
  }
}

/** fallen roof slates, chipped stone blocks and scattered debris resting right above the plinth (y 204..226) */
function fallenGround(x: number, y: number, k: Bay): boolean {
  const gy = k.fl - 14 - y;
  if (gy < 0 || gy > 24) return false;
  const slot = Math.floor(x / 18), lx = mod(x, 18), h = hash(slot, 111);
  if (h < 0.24) return false;
  const tilt = (hash(slot, 112) - 0.5) * 0.55;
  const w = 7 + ((hash(slot, 113) * 7) | 0);
  const top = 3 + ((hash(slot, 114) * (h > 0.72 ? 12 : 6)) | 0);
  const localTop = Math.round(top + (lx - 9) * tilt);
  if (gy < localTop && lx >= 2 && lx < 2 + w) {
    if (h > 0.78 && lx > 3 && lx < w && gy < localTop - 1) {
      /* chipped stone block */
      lay(k.tone.stone[(hash(slot, 115) * 4) | 0], lx === 4 ? -0.6 : lx === w - 1 ? 0.6 : 0, gy === localTop - 2 ? -0.7 : 0, 0.9);
      if (gy > localTop - 4 && hash(x >> 1, 116) > 0.45) toward(MOSS[0], 0.5);
    } else {
      /* tilted slate shingle */
      const si = (hash(slot, 117) * 4) | 0;
      lay(gy === localTop - 1 ? SLATE_EDGE : SLATE[si], tilt > 0 ? 0.35 : -0.35, gy === localTop - 1 ? -0.85 : -0.25, gy === 0 ? 0.65 : 0.94);
    }
    return true;
  }
  return false;
}

/** the far side of the pitched slate roof seen across the open top behind the torn front edge. Returns true if painted */
function farRoof(x: number, y: number): boolean {
  /* stays strictly behind the torn opening and slightly behind the side walls */
  if (x < 864 || x > 1216) return false;
  const cx = 1044;
  const ax = Math.abs(x - cx);
  /* far gable ridge dips slightly lower at center where the ridge broke */
  const gap = Math.max(0, 1 - ax / 76);
  const top = Math.round(78 + ax * 0.08 + gap * 16 - hash(x >> 3, 121) * 5);
  const eave = 126 + (hash(x >> 4, 127) > 0.72 ? 1 : 0);
  if (y < top || y > eave) return false;

  /* broken central notch where sky peeks straight through behind the bellframe */
  const notchW = 34 + ((hash(y >> 2, 122) * 8) | 0);
  if (ax < notchW && y < 104 + ((hash(x >> 2, 123) * 8) | 0)) {
    /* exposed horizontal purlin batten spanning part of the break */
    if (y >= 92 && y <= 96 && ax < 46) {
      lay(WOOD[y === 92 ? 3 : y === 96 ? 2 : 1], 0, y === 92 ? -0.75 : y === 96 ? 0.6 : 0, 0.85);
      return true;
    }
    return false;
  }

  /* eave stone coping / weathered gutter lip at the base of the far roof slope */
  if (y >= eave - 5) {
    const j = mod(x + 7, 22) === 0;
    if (y === eave - 5) lay(j ? MORTAR : SLATE_EDGE, 0, -0.8, 0.92);
    else if (y === eave) lay(MORTAR, 0, 0.6, 0.65);
    else lay(j ? MORTAR : SLATE[2], j ? -0.4 : 0, y === eave - 1 ? 0.5 : 0.1, j ? 0.68 : 0.88);
    if (hash(x >> 2, 124) > 0.72 && y <= eave - 2) toward(MOSS[1], 0.45);
    return true;
  }

  /* diagonal timber rafters poking out around the torn edge */
  const rStep = 44;
  const rm = mod(x - cx + 220, rStep);
  if (y < top + 14 && (rm < 5)) {
    lay(WOOD[rm === 0 ? 3 : rm === 4 ? 2 : 0], rm === 0 ? -0.6 : rm === 4 ? 0.6 : 0, -0.25, 0.88);
    return true;
  }

  /* pitched slate shingle courses: rows slightly compressed near the ridge for slope depth */
  const row = Math.floor((y - 76) / 7);
  const ry = (y - 76) - row * 7;
  const sx = x + ((row & 1) * 7);
  const col = Math.floor(sx / 14);
  const rx = sx - col * 14;
  const kh = hash(col, row, 125);

  /* missing slates exposing horizontal timber roof lath underneath */
  if (kh > 0.84 && y < eave - 8) {
    if (ry >= 2 && ry <= 4) lay(WOOD[2], 0, ry === 2 ? -0.5 : 0.4, 0.72);
    else lay(HOLE, 0, 0, 0.55);
    return true;
  }

  /* shingle face with angled upper-lip normal and overlapped bottom bevel */
  if (rx === 0) {
    lay(MORTAR, 0, 0, 0.65);
  } else if (ry === 6) {
    lay(MORTAR, 0, 0.55, 0.62);
  } else {
    const tone = SLATE[(kh * 4) | 0];
    lay(ry === 0 ? SLATE_EDGE : tone, rx === 1 ? -0.4 : rx === 13 ? 0.4 : 0, ry === 0 ? -0.65 : -0.35, ry === 5 ? 0.74 : 0.92);
    if (hash(col, row, 126) > 0.76 && ry > 2) toward(MOSS[(col + row) % 3], 0.42);
  }
  return true;
}

/** left bay (i=4): broken narrow lancet slit, diagonal masonry fissure, stub of fallen rafter */
function leftBay(x: number, y: number, u: number, d: number, k: Bay): void {
  if (fallenGround(x, y, k)) return;
  const v = y - k.spring;
  /* narrow broken north slit */
  if (Math.abs(u) < 12 && v > -6 && y < k.fl - 66) {
    if (Math.abs(u) >= 9 || v < -2) {
      lay(k.tone.v, u < 0 ? 0.6 : -0.6, v < -2 ? 0.5 : 0, 0.9);
      return;
    }
    /* cracked wood shutter remnants & dark opening */
    if ((y > 142 && y < 149 && u > -9 && u < 5) || (y > 162 && y < 168 && u > -4 && u < 9)) {
      lay(WOOD[(y & 1) ? 0 : 2], 0, -0.4, 0.85);
      return;
    }
    lay(SKY_SLIT, 0, 0, 0.7);
    return;
  }
  /* weathered sill under the north slit */
  if (y >= k.fl - 66 && y < k.fl - 59 && Math.abs(u) < 16) {
    lay(y === k.fl - 66 ? k.tone.v : k.tone.stone[1], 0, y === k.fl - 66 ? -0.75 : 0.35, 0.92);
    return;
  }
  deep(x, y, k);
  /* stepped masonry crack from roof break following 26x12 brick mortar joints */
  if (y > 108 && y < k.fl - 22) {
    const row = Math.floor(y / 12), ry = mod(y, 12);
    const cr = 6 + (row - 9) * 3 + ((hash(row, 130) * 3) | 0) * 2;
    const crPrev = 6 + (row - 10) * 3 + ((hash(row - 1, 130) * 3) | 0) * 2;
    const onVert = u >= cr && u < cr + 2;
    const onHoriz = ry === 0 && u >= Math.min(cr, crPrev) && u <= Math.max(cr, crPrev) + 1;
    if (onVert || onHoriz) { lay(MORTAR, 0, 0, 0.54); return; }
  }
  if (d < 4) px.ao *= 0.72;
  weather(x, y, k);
  chip(x, y);
  soot(x, y);
}

/** center bay (i=5, LANDMARK): empty bell-chamber arch with paired tall pointed wind-slits, heavy empty yoke-beam and iron bell-hook sockets */
function centerBay(x: number, y: number, u: number, d: number, k: Bay): void {
  if (fallenGround(x, y, k)) return;
  const a = Math.abs(u);

  /* heavy empty oak yoke-beam spanning the bell chamber */
  if (y >= 134 && y < 146) {
    const gy = y - 134;
    /* iron mounting plates & empty center hanger socket */
    if (a < 7 && gy >= 2 && gy <= 11) {
      lay(a < 3 ? HOLE : IRON, a < 3 ? 0 : (u < 0 ? -0.5 : 0.5), 0, a < 3 ? 0.5 : 0.92);
      return;
    }
    if ((Math.abs(a - 36) < 3) && (gy === 2 || gy === 3 || gy === 8 || gy === 9)) {
      lay(IRON, 0, -0.3, 0.92);
      return;
    }
    lay(WOOD[gy === 0 ? 3 : gy > 9 ? 2 : (hash(x >> 4, 132) > 0.5 ? 1 : 0)], 0, gy === 0 ? -0.75 : gy === 11 ? 0.6 : 0, gy > 9 ? 0.78 : 0.92);
    return;
  }

  /* empty tall pointed twin lancet wind-slits flanking the hanging rope */
  const slitX = a - 28;
  if (Math.abs(slitX) < 10 && y >= 148 && y < k.fl - 44) {
    const archTop = 148 + Math.abs(slitX) * Math.abs(slitX) * 0.14;
    if (y > archTop) {
      if (Math.abs(slitX) >= 7 || y < archTop + 3) {
        lay(k.tone.v, slitX < 0 ? 0.6 : -0.6, y < archTop + 3 ? 0.45 : 0, 0.88);
        return;
      }
      /* iron louver bars across the far tower slit */
      if (mod(y, 12) < 2) {
        lay(IRON, 0, -0.5, 0.82);
        return;
      }
      lay(SKY_SLIT, 0, 0, 0.75);
      return;
    }
  }

  /* continuous carved weathering sill under the twin slits */
  if (y >= k.fl - 44 && y < k.fl - 38 && a < 44) {
    lay(y === k.fl - 44 ? k.tone.v : k.tone.stone[2], 0, y === k.fl - 44 ? -0.8 : 0.4, 0.9);
    return;
  }

  /* recessed stone wall between and below the slits */
  deep(x, y, k);
  if (d < 5) px.ao *= 0.7;
  /* dark vertical drip stain under the broken yoke-beam socket */
  if (a < 9 && y >= 146 && y < 196 + hash(x >> 2, 134) * 20) toward(DAMP, 0.3);
  weather(x, y, k);
  chip(x, y);
}

/** right bay (i=6): iron-strapped belfry shutter door ajar + wall peg with coiled spare rope */
function rightBay(x: number, y: number, u: number, d: number, k: Bay): void {
  if (fallenGround(x, y, k)) return;
  /* door sits inside the left half of bay 6 (x 1196..1234 -> u -52..-14) */
  const du = u + 33;
  if (Math.abs(du) < 18 && y >= 138 && y < k.fl - 14) {
    /* stone door jambs */
    if (Math.abs(du) >= 15 || y < 143) {
      const joint = mod(y, 13) === 0;
      lay(joint ? MORTAR : k.tone.v, du < 0 ? 0.6 : -0.6, y < 143 ? 0.5 : 0, joint ? 0.65 : 0.92);
      return;
    }
    /* narrow dark crack where the shutter stands slightly ajar */
    if (du > 10) {
      lay(HOLE, 0, 0, 0.55);
      return;
    }
    /* planked oak shutter door with iron hinges and ring */
    const plank = mod(du + 15, 6);
    if (y === 156 || y === 157 || y === 158 || y === 198 || y === 199 || y === 200) {
      lay(IRON, du > 5 ? 0.5 : 0, y === 156 || y === 198 ? -0.6 : 0.4, 0.92);
      return;
    }
    if (Math.hypot(du - 6, y - 178) < 4 && Math.hypot(du - 6, y - 178) >= 2) {
      lay(IRON, (du - 6) / 4, (y - 178) / 4, 0.95);
      return;
    }
    lay(plank === 0 ? MORTAR : WOOD[(hash((du + 15) / 6 | 0, 136) * 4) | 0], plank === 1 ? -0.45 : plank === 5 ? 0.45 : 0, 0, plank === 0 ? 0.62 : 0.88);
    return;
  }

  /* coiled spare hemp rope hung on an iron peg (x ~ 1218..1234, y ~ 124..148) */
  if (Math.abs(u + 48) < 4 && y >= 158 && y < 162) {
    lay(IRON, 0, -0.5, 0.9);
    return;
  }
  const rc = Math.hypot((u + 48) * 1.15, y - 172);
  if (rc > 5 && rc < 11 && y >= 160) {
    const coil = mod(Math.round(rc * 1.2), 3);
    lay(coil === 0 ? WOOD[2] : HEMP, (u + 48) / 11, (y - 172) / 11, coil === 0 ? 0.72 : 0.92);
    return;
  }

  deep(x, y, k);
  if (d < 4) px.ao *= 0.74;
  weather(x, y, k);
  chip(x, y);
  soot(x, y);
}

export const wall: Wall = {
  tint: [86, 90, 122], k: 0.6, brick: [26, 12], bay: 12, half: 3.4, floor: 15, ceil: 2,
  inside(x, y, u, d, k) {
    if (farRoof(x, y)) return;
    if (k.i === 5) centerBay(x, y, u, d, k);
    else if (k.i === 4) leftBay(x, y, u, d, k);
    else rightBay(x, y, u, d, k);
  },
  outside(x, y, u, d, k) {
    if (farRoof(x, y)) return;
    if (fallenGround(x, y, k)) return;
    /* stepped masonry stress cracks fanning downward from torn roof corners along 26x12 mortar joints */
    if (y > 96 && y < 180 && d < -8) {
      const row = Math.floor(y / 12), ry = mod(y, 12);
      const cL = 918 - (row - 8) * 3 + ((hash(row, 140) * 3) | 0) * 2;
      const cLp = 918 - (row - 9) * 3 + ((hash(row - 1, 140) * 3) | 0) * 2;
      const cR = 1162 + (row - 8) * 3 + ((hash(row, 141) * 3) | 0) * 2;
      const cRp = 1162 + (row - 9) * 3 + ((hash(row - 1, 141) * 3) | 0) * 2;
      const onL = (x >= cL && x < cL + 2) || (ry === 0 && x >= Math.min(cL, cLp) && x <= Math.max(cL, cLp) + 1);
      const onR = (x >= cR && x < cR + 2) || (ry === 0 && x >= Math.min(cR, cRp) && x <= Math.max(cR, cRp) + 1);
      if (onL || onR) {
        lay(MORTAR, 0, 0, 0.55);
        return;
      }
    }
    /* stepped stone coping along top piers where the roof edge tore */
    if (y >= 92 && y < 98 && (x < 918 || x > 1162)) {
      lay(k.tone.v, 0, y === 92 ? -0.75 : 0.4, 0.9);
      return;
    }
    if (u !== 0 && d < -8) chip(x, y);
    weather(x, y, k);
    soot(x, y);
  }
};
