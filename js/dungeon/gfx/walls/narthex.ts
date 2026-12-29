/* d10 (and the tutorial): the saints' porch. A quiet recessed pointed niche per bay with narrow gaunt gothic relief effigies:
   one hooded & whole, the tall winged seraph (landmark), one headless with its broken head at its feet, one gone (ghost scar + pins + stumps),
   one veiled with gospel book. A blind arcade above. Everything counts from the floor, so the tutorial's low room takes it too. */
import { BONE, BONE_D, HOLE, MORTAR, deep, hash, lay, mix, mod, px, toward, type Bay, type RGB, type Wall } from '../paint.ts';
import { chips } from './bell.ts';

const STATUE: RGB = mix([118, 108, 136], BONE_D, 0.34), PALE: RGB = mix(STATUE, BONE, 0.34), FOLD_D: RGB = mix(STATUE, MORTAR, 0.52), GILT: RGB = [132, 112, 82], STAIN: RGB = [26, 20, 40];
const D9_EDGE: RGB = [82, 80, 92];
/* by bay from 9: whole, winged (landmark), headless, gone (clean ghost + pins + stumps), veiled/book (so bay 9 and bay 13 never match on a wide screen) */
const KIND = [0, 1, 2, 3, 4];
/* below the dungeon's bays lies only the tutorial: its candles stand in the middle of bays 0 and 3, so those two niches are empty */
const kindOf = (i: number): number => i >= 9 && i <= 13 ? KIND[i - 9] : i === 0 || i === 3 ? 3 : (hash(i, 3) * 5) | 0;

/** tall, narrow gaunt gothic effigy, h = px above plinth 0..80. Returns 0 outside, 1 robe, 2 face/hands, 3 nimbus, 4 hood/veil, 5 book */
function saint(u: number, h: number, kind: number): number {
  const headless = kind === 2;
  /* faint gothic S-sway along the torso so effigies feel hand-carved, not stamped cylinders */
  const sway = h > 16 && h < 58 ? (kind === 1 ? 0 : (kind & 1 ? 1 : -1) * (h > 36 ? 0.6 : -0.4)) : 0;
  const su = u - sway, a = Math.abs(su);
  if (h < 0 || h > 80) return 0;
  if (!headless) {
    /* elongated narrow skull/face under a pointed gothic cowl */
    const face = Math.hypot(su * 1.38, (h - 65) * 0.88);
    const hoodTop = 79 - a * 1.15;
    if (face < 4.9 && h >= 59 && h < 70) return 2;
    if (h >= 56 && h < hoodTop && a < 8.4 - Math.max(0, h - 66) * 0.35) return 4;
  } else if (h >= 56 && h < 62 && a < 3.8 && h < 56 + hash((u + 20) >> 1, 4) * 5.5) {
    return 1;   /* jagged snapped neck stump */
  }
  if (kind === 4 && h >= 39 && h < 51 && a < 5.6) return 5;   /* narrow closed gospel book */
  if (kind !== 4 && h >= 41 && h < 52 && a < 4.4 && h < 54 - a * 1.2) return 2;   /* narrow clasped prayer hands */
  if (h < 58) {
    /* gaunt sloping shoulders, pinched waist, tall fluted skirt tapering slightly to the plinth */
    const hw = h > 51 ? 13 - (h - 51) * 1.2
      : h > 34 ? 13 - (51 - h) * 0.24
      : h > 18 ? 9.1 + (34 - h) * 0.08
      : 10.4 + (18 - h) * 0.06;
    if (a < hw) return 1;
  }
  /* nimbus strictly BEHIND head and shoulders like real gothic iconography */
  if (!headless && kind === 1 && h >= 58) {
    const nr = Math.hypot(su, (h - 68) * 0.96);
    if (nr < 13.6 && nr > 11.4) return 3;
  }
  return 0;
}

function figure(x: number, y: number, u: number, h: number, kind: number): boolean {
  const s = saint(u, h, kind);
  if (!s) {
    if (kind === 1) {   /* tall narrow folded gothic seraphim wings rising tightly into the apex */
      const a = Math.abs(u), t = (h - 14) / 68;
      if (t > 0 && t < 1 && a > 8.5 && a < 11.5 + 8.5 * Math.pow(t, 0.75) * (1 - t * 0.55) && h < 82) {
        const tier = mod(h + Math.round(a * 0.8), 6);
        const ridge = tier === 1;
        lay(tier === 0 ? FOLD_D : ridge ? PALE : STATUE, u > 0 ? 0.42 : -0.42, tier === 0 ? 0.6 : -0.25, tier === 0 ? 0.58 : 0.88);
        toward(STAIN, 0.2); return true;
      }
    }
    return false;
  }
  if (s === 3) {
    /* slender weathered gilt nimbus, chipped gently so it never looks like a neon donut */
    if (hash(x >> 1, y >> 1, 13) > 0.84) return false;
    lay(GILT, u / 16, -0.35, 0.94); return true;
  }
  if (s === 5) {
    const edge = Math.abs(u) >= 4.5 || h === 39 || h === 50;
    lay(edge ? GILT : FOLD_D, u / 6, h > 48 ? -0.5 : 0, edge ? 0.9 : 0.78);
    if ((Math.abs(u) < 1.2 && h > 42 && h < 48) || (h === 45 && Math.abs(u) < 3)) toward(GILT, 0.65);
    return true;
  }
  if (s === 2) {
    if (h >= 59) {
      /* austere gaunt stone face: heavy shadowed brow cavity, thin vertical lit nose ridge, sunken cheeks, zero dot eyes */
      const su = u - (kind === 1 ? 0 : (kind & 1 ? 0.6 : -0.6));
      lay(STATUE, su / 5.5, h > 67 ? -0.6 : h < 61 ? 0.55 : 0, 0.88);
      if (h >= 66) { toward(FOLD_D, 0.68); px.ny = 0.45; px.ao = 0.56; }               /* deep hood overhang shadow */
      else if (h === 64 || h === 65) {
        if (Math.abs(su) < 1.1) { lay(PALE, 0, -0.2, 0.96); }                   /* thin nose bridge */
        else { lay(FOLD_D, su < 0 ? 0.3 : -0.3, 0.5, 0.48); }                         /* continuous shadowed eye hollow */
      } else if (Math.abs(su) < 1.1 && h >= 62) {
        lay(PALE, su < 0 ? -0.3 : 0.3, -0.1, 0.94);                             /* lower nose ridge */
      } else if (Math.abs(su) >= 2.1 && h < 64) {
        toward(FOLD_D, 0.58); px.ao = 0.62;                                           /* gaunt sunken cheeks */
      } else if (h < 61) {
        toward(FOLD_D, 0.48); px.ao = 0.66;                                           /* stern veiled chin shadow */
      }
    } else {
      /* narrow elongated clasped hands with dark center seam */
      const seam = Math.abs(u) < 0.7;
      lay(seam ? FOLD_D : PALE, u / 4, h > 49 ? -0.55 : 0, seam ? 0.62 : 0.92);
    }
    return true;
  }
  if (s === 4) {
    const rim = Math.abs(u) > 6.5 || h > 73;
    const nearFace = saint(u, h - 1, kind) === 2 || saint(u - 1, h, kind) === 2 || saint(u + 1, h, kind) === 2;
    lay(nearFace ? FOLD_D : rim ? PALE : STATUE, u / 9, h > 71 ? -0.7 : 0.1, nearFace ? 0.52 : 0.94);
    if (kind === 4 && h > 62 && h < 70 && Math.abs(u) < 5) toward(FOLD_D, 0.34);
    return true;
  }
  const arm = h - (33 + (12 - Math.abs(u)) * 1.1), au = Math.abs(u);
  if (h > 33 && au < 13 && au > 2) {   /* the forearms, up from the elbows to the hands, and the shadow they throw */
    if (arm >= -2 && arm < 4) { lay(PALE, u / 16, arm >= 2 ? -0.7 : arm < 0 ? 0.6 : 0, 0.96); return true; }
    if (arm >= -5 && arm < -2) { lay(FOLD_D, 0, 0.5, 0.5); return true; }
  }
  /* carved pipe-folds below the girdle, a smooth breast above it */
  const fold = h > 34 ? 1 : mod(Math.round(u + (u > 0 ? 1 : -1) * ((34 - h) >> 3)), 6);
  const sleeve = h > 38 && h < 53 && Math.abs(u) > 3.5 + (53 - h) * 0.25;
  const groove = fold >= 5 || h < 2 || (sleeve && h < 40) || (h === 55 && Math.abs(u) < 5.5);
  const crest = fold === 0 && !groove;
  lay(groove ? FOLD_D : crest ? PALE : STATUE, u / 12 + (crest ? -0.45 : fold === 4 ? 0.45 : 0), h === 34 || h === 35 ? -0.65 : sleeve && h < 40 ? 0.6 : 0, groove ? 0.56 : 0.92);
  if (h >= 33 && h < 36) { toward(GILT, 0.46); }
  if (h >= 54 && h <= 57 && Math.abs(u) < 6) toward(FOLD_D, 0.45);
  if (hash(x >> 3, y >> 2, 6) > 0.95 && groove) toward(MORTAR, 0.4);
  return true;
}

/** quiet deeply recessed pointed gothic niche with curved moulded archivolt (no flat slabs, no sunburst lines) */
function niche(x: number, y: number, u: number, k: Bay): void {
  const up = k.fl - y, a = Math.abs(u), kind = kindOf(k.i), big = kind === 1, half = big ? 26 : 21, spring = big ? 116 : 112, h = up - 46;
  const archR = half * 1.45;
  const dIn = up < spring ? a - half : Math.hypot(a + (archR - half), up - spring) - archR;
  if (up >= 38 && up < 46 && a < half + 3) {
    const top = up >= 44;
    lay(top ? PALE : k.tone.v, 0, top ? -0.78 : 0.42, 0.94);
    return;
  }
  if (up < 38) {   /* narrow moulded plinth shaft */
    if (a < 13) { lay(k.tone.v, u / 24, up < 4 ? 0.5 : 0, a < 8 && up > 8 && up < 30 ? (a > 5 || up < 11 || up > 27 ? 0.5 : 0.78) : 0.9); toward(STAIN, 0.24); return; }
    deep(x, y, k); return;
  }
  if (up >= 46 && dIn < 3.5) {
    if (dIn < 0) {
      if (big && a < 3 && h >= 79 && h < 85) { lay(GILT, 0, -0.5, 0.9); return; }   /* subtle finial tip */
      if (kind !== 3 && figure(x, y, u, h, kind)) return;
      if (kind === 2 && h >= 0 && h < 12 && Math.hypot((u - 12) * 1.2, (h - 5.5) * 0.95) < 5.5) {
        /* broken gaunt hooded head tilted at the statue's feet */
        const du = u - 12;
        lay(h > 7 || Math.abs(du) > 2.5 ? STATUE : FOLD_D, du / 6, (5.5 - h) / 6, 0.82);
        if (h === 5 && Math.abs(du) < 3) toward(HOLE, 0.65);
        return;
      }
      /* quiet deeply recessed stone niche interior: smooth concentric shadow under pointed hood, zero sunburst rays */
      const recess = up >= spring ? Math.min(1, (-dIn) / 8) : Math.min(1, (half - a) / 6);
      lay(k.tone.deep[0], up >= spring ? -u / 40 : 0, up >= spring ? 0.35 : 0, 0.42 + recess * 0.24);
      const dusk = up - spring + 30 + (hash(x >> 1, y >> 1, 18) * 10 | 0); if (dusk > 0) toward(HOLE, dusk > 34 ? 0.85 : dusk > 18 ? 0.55 : 0.28);   /* darker up into the hood, no line across */
      if (up >= spring && dIn > -6 && dIn < -4) toward(k.tone.deep[1], 0.4);   /* faint single recessed hood moulding */
      if (up >= spring && hash(x >> 2, 19) > 0.82 && up < spring + 18) toward(STAIN, 0.35);
      if (kind === 3) {   /* gone: faint clean pale silhouette scar, iron mounting pins, ankle stumps */
        if (saint(u, h, 0)) { toward(STATUE, 0.28); px.ao = Math.min(0.76, px.ao + 0.16); }
        if (h >= 0 && h < 5 && (Math.abs(u + 4) < 3 || Math.abs(u - 4) < 2.5) && h < 2 + hash((u + 20) >> 1, 7) * 4) lay(STATUE, u / 8, -0.6, 0.88);
        if (Math.abs(a - 6) < 1 && h > 40 && h < 44) lay(MORTAR, 0, 0, 0.55);
      }
      return;
    }
    /* curved 3.5 px moulded stone archivolt frame following the pointed arch (never a rectangular slab!) */
    const joint = up >= spring && mod(Math.round(Math.atan2(up - spring, a + (archR - half)) * 18), 5) === 0;
    const edge = dIn < 1.5;
    lay(joint ? MORTAR : edge ? PALE : k.tone.v, u < 0 ? 0.55 : -0.55, up > spring ? -0.45 : 0, edge ? 0.94 : 0.78);
    return;
  }
  deep(x, y, k); chips(x, y);
}

/** softens the vertical d9/d10 boundary at the left doorway edge (x = 1344..1360) into a carved shadowed reveal */
function leftSeam(x: number, k: Bay): void {
  if (k.fl === 2256 && x >= 1344 && x < 1362) {
    const t = 1 - (x - 1344) / 18;
    toward(D9_EDGE, t * 0.65);
    px.ao *= 0.68 + (1 - t) * 0.32;
  }
}

export const wall: Wall = {
  tint: [74, 62, 112], k: 0.3, brick: [24, 11], bay: 9, half: 3.2, floor: 141, ceil: 129,
  inside(x, y, u, d, k) { niche(x, y, u, k); if (d < 2) px.ao *= 0.68; leftSeam(x, k); },
  outside(x, y, u, d, k) {
    chips(x, y);
    const v = y - k.ce;
    if (v >= 2 && v < 26 && d < -12) {   /* the blind arcade: little pointed arches, sunk */
      const m = mod(x, 24) - 12, top = 8 + Math.abs(m) * Math.abs(m) * 0.09;
      if (v > top && Math.abs(m) < 8) lay(hash(x / 24 | 0, 8) > 0.82 ? HOLE : k.tone.deep[0], m / 30, 0, v < top + 3 ? 0.48 : 0.66); else if (v > top - 3 && Math.abs(m) < 10) lay(k.tone.v, m / 12, -0.4, 0.9);
    }
    if (v >= 26 && v < 30 && d < -8) lay(k.tone.v, 0, v === 26 ? -0.75 : 0.5, 0.9);
    if (y > k.fl - 44 && y < k.fl - 36 && d < 0 && mod(u, 18) > 3) lay(k.tone.v, 0, y < k.fl - 41 ? -0.6 : 0.4, 0.85);
    /* masonry crack stepping cleanly along real 24x11 brick courses */
    if (hash(k.i, 9) > 0.45 && v > 30 && v < 100 && d < -9) {
      const row = Math.floor(y / 11), ry = mod(y, 11);
      const stepX = 58 - row * 4 + ((hash(row, 10) * 3) | 0) * 4;
      const prevX = 58 - (row - 1) * 4 + ((hash(row - 1, 10) * 3) | 0) * 4;
      const onVert = u >= stepX && u < stepX + 2;
      const onHoriz = ry === 0 && u >= Math.min(stepX, prevX) && u <= Math.max(stepX, prevX) + 1;
      if (onVert || onHoriz) lay(MORTAR, 0, 0, 0.56);
    }
    leftSeam(x, k);
  }
};
