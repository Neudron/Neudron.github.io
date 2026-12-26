/* His four legs of ectoplasm and the claws they end in. A leg is three petals bent at two joints, after Infernum Mode's
   PolterghastLeg (Copyright (c) 2025 Javyz, MIT). Gold only while the axe can cut it. Lane G2.
   Nothing is allocated per frame: every list below is made once. */
import type { View } from './draw.ts';
import type { Hook } from '../types.ts';
import { R } from '../types.ts';
import { ROUTE } from '../climb.ts';
import { makeEcto, type Ecto } from '../../render/polt-ecto.ts';
import { GEAR, pic } from './rig-atlas.ts';

const G = GEAR.cell, T = GEAR.turns, KEEP = 10;
/** per claw: where its four joints were the last KEEP ticks, how it is bent, how red it is, and how it looked when cut */
const legs = [0, 1, 2, 3].map(() => ({ t: -1, at: 0, n: 0, hist: new Float32Array(KEEP * 8), bend: 0, up: 1, loud: 0, hot: 0, born: -1e9, cut: new Float32Array(8), dx: 0, dy: -1 }));
const J = new Float32Array(8);
let ecto: Ecto | null = null;

function gear(c: any, im: any, row: number, col: number, x: number, y: number): void { c.drawImage(im, col * G, row * G, G, G, Math.round(x) - G / 2, Math.round(y) - G / 2, G, G); }
/** the step of a claw that points along (dx, dy); its drawing points up */
const claw = (dx: number, dy: number): number => (Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI * 2) * T) + T * 2) % T;

/** the direction from a claw into the nearest stone */
let wx = 0, wy = -1, wd = 0;
function wall(x: number, y: number): void {
  wx = 0; wy = -1; wd = y - R.y0;
  if (R.y1 - y < wd) { wd = R.y1 - y; wy = 1; }
  if (x - R.x0 < wd) { wd = x - R.x0; wx = -1; wy = 0; }
  if (R.x1 - x < wd) { wd = R.x1 - x; wx = 1; wy = 0; }
}

/* where a joint may be: inside the walls (the room's, or the shaft's) and under the boss bar */
let jx0 = 0, jx1 = 0, jy0 = 0, jy1 = 0;
function bounds(s: View['s']): void {
  const up = s.phase > 2;
  jx0 = up ? ROUTE.x * 16 + 8 : R.x0 + 8; jx1 = up ? (ROUTE.x + ROUTE.w) * 16 - 8 : R.x1 - 8;
  jy0 = up ? s.camY + 32 : Math.max(R.y0 + 8, s.camY + 32); jy1 = up ? s.camY + 356 : R.y1 - 6;
}
const inX = (x: number): number => Math.max(jx0, Math.min(jx1, x)), inY = (y: number): number => Math.max(jy0, Math.min(jy1, y));
/** a bone for a leg from hip to claw; `least` keeps a short leg arched */
const bone = (d: number, least: number): number => Math.max(d / 2.55, Math.min(d, 66), least, 1);

/** the joints of a leg from (rx, ry) to (tx, ty) into J: an arc of three equal bones, bowed like a spider's */
function solve(rx: number, ry: number, tx: number, ty: number, bend: number, least: number): void {
  const d = Math.hypot(tx - rx, ty - ry), L = bone(d, least);
  const th = Math.acos(Math.max(0, Math.min(1, (d / L - 1) / 2))) * bend, base = Math.atan2(ty - ry, tx - rx);
  J[0] = rx; J[1] = ry; J[6] = tx; J[7] = ty;
  J[2] = rx + L * Math.cos(base - th); J[3] = ry + L * Math.sin(base - th);
  J[4] = tx - L * Math.cos(base + th); J[5] = ty - L * Math.sin(base + th);
}

/** his side of a leg: its joints this tick, and the claw's own facing */
function pose(v: View, k: Hook, tied: boolean): void {
  const s = v.s, b = s.b, q = legs[k.i];
  if (q.t === s.t) return;
  const jump = Math.abs(s.t - q.t) > 4; q.t = s.t;
  /* in the shaft two claws carry him: close by him they are how he climbs, not an attack */
  const climbing = s.phase > 2, carry = climbing ? Math.max(0, Math.min(1, (130 - Math.hypot(k.x - b.x, k.y - b.y)) / 50)) : 0;
  const ridden = carry < 0.5 && (k.st === 'free' || (k.st !== 'stuck' && s.hz.some((h) => h.hook === k.i && !h.dead)));
  q.hot = jump ? +ridden : q.hot + Math.max(-0.07, Math.min(0.12, +ridden - q.hot));
  const least = climbing ? 58 : 0, hx = inX(b.x), hy = inY(b.y + 4), cx = inX(k.x), cy = inY(k.y);
  const side = cx - hx, up = side > 24 ? 1 : side < -24 ? -1 : q.up;
  q.up = up;
  /* a leg at rest is scenery: up to the ceiling, along it, down the wall. One that attacks or is stuck stands out on its own arc */
  const loud = +(ridden || k.st === 'stuck');
  q.loud = jump ? loud : q.loud + Math.max(-0.08, Math.min(0.15, loud - q.loud));
  q.bend = jump ? up : q.bend + Math.max(-0.12, Math.min(0.12, up - q.bend));
  solve(hx, hy, cx, cy, q.bend, least);
  const side_ = cx < jx0 + 24 || cx > jx1 - 24, rest = 1 - q.loud;
  if (rest > 0 && !climbing) {
    const top = jy0 + (side_ ? 24 : 2);   /* the two on the walls run under the two on the ceiling */
    for (let j = 2, u = 0.3; j < 6; j += 2, u = side_ ? 0.86 : 0.7) {
      /* never under the line from him to the claw */
      J[j] += (hx + (cx - hx) * u - J[j]) * rest; J[j + 1] += (Math.min(hy + (cy - hy) * u, top) - J[j + 1]) * rest;
    }
  }
  /* braced like a spider in a chimney: out from him, up high, and down into the claw */
  if (carry) {
    const way = k.i & 1 ? 1 : -1, step = v.reduced ? 0 : Math.sin(s.t / 9 + k.i * Math.PI) * 6;
    J[2] += (hx + way * 58 - J[2]) * carry; J[3] += (cy - 34 + step - J[3]) * carry; J[4] += (cx + way * 40 - J[4]) * carry; J[5] += (cy - 58 - step - J[5]) * carry;
  }
  if (!v.reduced) for (let j = 2; j < 6; j += 2) { J[j] += Math.sin(s.t / 23 + k.i * 1.9 + j) * 3; J[j + 1] -= (1 + Math.cos(s.t / 17 + k.i * 2.7 + j)) * 2.5; }
  if (k.st === 'stuck' && !v.reduced && k.left < 50) { const a = (k.left < 24 ? 3 : 1.5) * ((s.t >> 1) & 1 ? 1 : -1); J[2] += a; J[5] -= a; }
  for (let j = 0; j < 8; j += 2) { J[j] = inX(J[j]); J[j + 1] = inY(J[j + 1]); }
  /* the last petal stops short, so the claw itself stays clear */
  const ex = J[6] - J[4], ey = J[7] - J[5], m = Math.hypot(ex, ey) || 1; J[6] -= ex / m * 7; J[7] -= ey / m * 7;
  q.at = jump ? 0 : (q.at + 1) % KEEP; q.n = jump ? 1 : Math.min(KEEP, q.n + 1);
  q.hist.set(J, q.at * 8);
}

/** three petals along the joints at `o` of `p` */
function limb(p: Float32Array, o: number, half: number, r: number, g: number, b: number, a: number, seed: number): void {
  for (let j = 0; j < 3; j++) {
    const i = o + j * 2, ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3], ex = (bx - ax) * 0.035, ey = (by - ay) * 0.035;
    ecto!.petal(ax - ex, ay - ey, bx + ex, by + ey, half * (1 - j * 0.07), r, g, b, a, seed + j * 0.31);
  }
}

/** the leg bursts: its petals fall apart and drip away; a dying stump hangs from the claw */
function burst(v: View, k: Hook): void {
  const q = legs[k.i], s = v.s, born = s.t - k.t;
  if (Math.abs(born - q.born) > 2) { q.born = born; q.cut.set(q.hist.subarray(q.at * 8, q.at * 8 + 8)); if (!q.n) q.cut.fill(-99); }
  const t = k.t, p = q.cut, fade = Math.max(0, 1 - t / 60);
  if (fade > 0 && q.n) {
    for (let j = 0; j < 3; j++) {
      const i = j * 2, fall = 0.075 * t * t, drift = (j - 1) * t * 0.5, wide = (t < 6 ? 12 : 7 * fade + 2);
      const sag = v.reduced ? 0 : Math.sin(t / 7 + j * 2) * t * 0.12, hot = Math.min(1, t / 20);
      const ax = p[i] + drift - sag, ay = Math.min(R.y1 - 6, p[i + 1] + fall), bx = p[i + 2] + drift + sag, by = Math.min(R.y1 - 6, p[i + 3] + fall * 1.25);
      const sh = 1 - t / 90;
      ecto!.petal((ax + bx) / 2 + (ax - bx) / 2 * sh, (ay + by) / 2 + (ay - by) / 2 * sh, (ax + bx) / 2 + (bx - ax) / 2 * sh, (ay + by) / 2 + (by - ay) / 2 * sh, wide, 0.15 + hot * 0.85, 0.9 - hot * 0.55, 1 - hot * 0.35, fade, j * 0.4);
      for (let n = 0; n < 4; n++) {
        const u = (n + 0.5) / 4, x = p[i] + (p[i + 2] - p[i]) * u + drift * 1.4 + (n - 1.5) * t * 0.45, y = Math.min(R.y1 - 4, p[i + 1] + (p[i + 3] - p[i + 1]) * u + 0.11 * t * t * (0.6 + u * 0.7) - t * (1.4 - u));
        ecto!.petal(x, y - 4 - fade * 5, x, y + 3, 3.5, 0.25, 0.9, 1, fade, n * 0.23 + j);
      }
    }
  }
  /* what is left on the claw: a short rag of it, swinging down and dripping */
  const swing = v.reduced ? 0 : Math.sin(t / 9) * Math.max(0.15, 1 - t / 90) * 9, len = Math.min(30, R.y1 - 6 - k.y);
  if (len > 6) {
    const mx = k.x + swing * 0.4, my = k.y + 6 + len * 0.55;
    ecto!.petal(k.x, k.y + 4, mx, my + 3, 5, 0.15, 0.55, 0.7, 0.75, k.i * 0.3);
    ecto!.petal(mx, my - 3, k.x + swing, k.y + 6 + len, 3.5, 0.15, 0.55, 0.7, 0.55, k.i * 0.6);
    const d = v.reduced ? 0 : (s.t + k.i * 13) % 40, y = k.y + 8 + len + d * d * 0.05;
    if (d && y < R.y1 - 5) ecto!.petal(k.x + swing, y - 3, k.x + swing, y + 3, 2.5, 0.25, 0.8, 0.9, 0.7 * (1 - d / 40), 0.5);
  }
}

/** all legs, one draw, over the light: they are their own light. c = the front layer, room px */
export function drawLegs(c: any, v: View): void {
  const s = v.s, b = s.b, renderer = v.NEU.gfx?.renderer; if (!c.__pixi || !renderer) return;
  if (b.pose === 'dying' && b.alpha < 0.3) return;
  ecto ||= makeEcto(renderer);
  ecto.begin();
  bounds(s);
  ecto.clip(s.phase > 2 ? ROUTE.x * 16 : R.x0 - 4, s.camY + 26, s.phase > 2 ? (ROUTE.x + ROUTE.w) * 16 : R.x1 + 4, s.phase > 2 ? s.camY + 368 : R.y1);
  const tied = isTied(v), still = v.reduced;
  /* down or catching breath the legs keep well off him: his gold must be all there is */
  const low = b.pose === 'fallen' || b.open > 0 || b.soft > 1;
  if (tied) ecto.hole(0, b.x, b.y - 2, low ? 46 : 22, low ? 34 : 33);
  ecto.hole(1, s.p.x, s.p.y - 3, 13, 19);
  const beat = still ? 0 : Math.sin(s.t / 60 * 4.6);
  for (let h = 0; h < s.hooks.length; h++) {
    const k = s.hooks[h], q = legs[k.i];
    pose(v, k, tied);
    if (k.st === 'cut') { burst(v, k); continue; }
    const gold = k.st === 'stuck', hot = q.hot, loud = gold ? 1 : q.loud, seed = k.i * 0.37;
    /* cyan at rest; pink going to red as he swings it; gold while the axe can cut it */
    const r = gold ? 1 : hot, g = gold ? 0.68 : 0.92 - hot * 0.7, bl = gold ? 0.06 : 0.95 - hot * 0.56;
    const a = gold ? (k.left < 40 && !still && (k.left >> 2) & 1 ? 0.6 : 1) : (0.33 + loud * 0.67) * (tied ? Math.min(1, b.alpha * 1.3) : 1);
    const half = (10 + beat * 0.8 + hot) * (0.67 + loud * 0.33);
    if (!tied && !gold) {   /* he hides or is gone: no leg may point at him; only a rag hangs from the claw */
      const sway = still ? 0 : Math.sin(s.t / 19 + k.i * 2) * 5, y1 = Math.min(R.y1 - 6, k.y + 52);
      ecto.petal(k.x, k.y + 4, k.x + sway * 0.4, (k.y + y1) / 2 + 4, 4, r, g, bl, 0.33, seed);
      ecto.petal(k.x + sway * 0.4, (k.y + y1) / 2 - 4, k.x + sway, y1, 3, r, g, bl, 0.25, seed + 0.3);
      continue;
    }
    if (!tied) { const dy = Math.min(44, R.y1 - 8 - k.y), dx = k.x < R.cx ? 14 : -14; ecto.petal(inX(k.x + dx), inY(k.y + dy), k.x, k.y, half, r, g, bl, a, seed); continue; }
    /* after-images of where the leg was, only while it moves */
    if (!still) for (let j = 4; j >= 1; j--) {
      const back = j * 2; if (back >= q.n) continue;
      const o = ((q.at - back + KEEP) % KEEP) * 8;
      if (Math.abs(q.hist[o + 6] - q.hist[q.at * 8 + 6]) + Math.abs(q.hist[o + 7] - q.hist[q.at * 8 + 7]) < 5 * j) continue;
      limb(q.hist, o, half, r, g, bl, a * [0, 0.46, 0.28, 0.16, 0.08][j], seed);
    }
    limb(q.hist, q.at * 8, half, r, g, bl, a, seed);
  }
  ecto.end(c.__pixi, Math.floor(s.camY) - 16, still ? 0 : s.t / 60);
}

/** outside the circle only his dark */
export function drawShroud(c: any, v: View): void {
  const s = v.s, q = s.shroud, renderer = v.NEU.gfx?.renderer; if (!q || q.a <= 0.005 || !c.__pixi || !renderer) return;
  ecto ||= makeEcto(renderer);
  ecto.shroud(c.__pixi, q.x, q.y, q.r, Math.min(1, q.a), s.camY, v.reduced ? 0 : s.t / 60, s.p.x, s.p.y - 3);
}

/* a leg must never point at him while he is unseen or hiding among his ghosts */
const isTied = (v: View): boolean => { const b = v.s.b; return b.alpha > 0.05 && b.pose !== 'gone' && b.pose !== 'dying' && !v.s.ghosts.length; };

/** the claws, under him and under the light; their legs come over it (drawLegs) */
export function drawClaws(c: any, v: View): void {
  const s = v.s, b = s.b, im = pic('gear'); if (!im) return;
  for (let h = 0; h < s.hooks.length; h++) {
    const k = s.hooks[h], q = legs[k.i];
    if (k.st === 'cut') { wall(k.x, k.y); gear(c, im, GEAR.cut, claw(wx, wy), k.x, k.y); continue; }
    let ox = 0, oy = 0, dx = 0, dy = 0, shake = 0;
    /* a free claw points the way it flies */
    if (k.st === 'free') {
      const o = q.at * 8, p = ((q.at + KEEP - 1) % KEEP) * 8, mx = q.hist[o + 6] - q.hist[p + 6], my = q.hist[o + 7] - q.hist[p + 7];
      if (q.n > 1 && Math.abs(mx) + Math.abs(my) > 4) { q.dx = mx; q.dy = my; dx = mx; dy = my; } else { dx = k.x - b.x; dy = k.y - b.y; }
    } else {
      wall(k.x, k.y);
      if (wd < 40) { dx = wx; dy = wy; if (k.st === 'stuck') { const dig = Math.max(0, Math.min(3, wd - 8)); ox = wx * dig; oy = wy * dig; } }
      else { dx = k.x - b.x; dy = k.y - b.y; }
      /* it works loose: the tremble grows as its time runs out */
      if (k.st === 'stuck' && !v.reduced) shake = k.left < 24 ? 2 : k.left < 50 ? 1 : 0;
    }
    const jx = shake && (s.t >> 1) & 1 ? shake : 0, jy = shake && (s.t >> 1) & 1 ? 0 : -(shake >> 1), x = k.x + ox + jx, y = k.y + oy + jy, m = Math.hypot(dx, dy) || 1;
    const hot = k.st === 'stuck';
    gear(c, im, hot ? GEAR.hot : k.st === 'free' ? GEAR.open : GEAR.shut, claw(dx, dy), x, y);
    if (hot) dust(c, v, x + dx / m * 9, y + dy / m * 9, -dx / m, -dy / m);
  }
}
/** stone chips crawling out of the bite, 2 px and more */
function dust(c: any, v: View, x: number, y: number, nx: number, ny: number): void {
  const t = v.reduced ? 6 : v.s.t;
  for (let i = 0; i < 5; i++) {
    const age = (t + i * 7) % 26, u = age / 26, side = (i - 2) * 5, big = u < 0.4 ? 3 : 2;
    c.fillStyle = u < 0.5 ? '#B9AFC8' : '#6E6486';
    c.fillRect(Math.round(x - ny * side * (0.6 + u) + nx * u * 9) - 1, Math.round(y + nx * side * (0.6 + u) + ny * u * 9 + u * u * 10) - 1, big, big);
  }
}
export function releaseLegs(): void {
  ecto?.destroy(); ecto = null;
  for (const q of legs) { q.t = -1; q.n = 0; q.bend = 0; q.born = -1e9; }
}
