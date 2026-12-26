/* His claws and chains: links of his own chain along a sagging curve, taut when pulled; gold only while the axe can cut it. Lane G2.
   Nothing is allocated per frame: every list below is made once. */
import type { View } from './draw.ts';
import type { Hook } from '../types.ts';
import { R } from '../types.ts';
import { GEAR, pic } from './rig-atlas.ts';

const G = GEAR.cell, T = GEAR.turns, LINK = 10, N = 24, MAX = 90;
const bx = new Float32Array(N + 1), by = new Float32Array(N + 1), bl = new Float32Array(N + 1);
/** per claw: where the chain ran when it was cut, and which way the claw last flew */
const snap = [0, 1, 2, 3].map(() => ({ at: -1e9, x: 0, y: 0 })), was = [0, 1, 2, 3].map(() => ({ t: -1, x: 0, y: 0, dx: 0, dy: -1 }));

function gear(c: any, im: any, row: number, col: number, x: number, y: number): void { c.drawImage(im, col * G, row * G, G, G, Math.round(x) - G / 2, Math.round(y) - G / 2, G, G); }
/** the step of a claw that points along (dx, dy); its drawing points up */
const claw = (dx: number, dy: number): number => (Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI * 2) * T) + T * 2) % T;

/** a curve from a to b hanging `sag` px low, as N segments with their running length */
function curve(ax: number, ay: number, ex: number, ey: number, sag: number): void {
  const mx = (ax + ex) / 2, my = (ay + ey) / 2 + sag * 2;
  for (let i = 0; i <= N; i++) {
    const u = i / N, v = 1 - u;
    bx[i] = v * v * ax + 2 * v * u * mx + u * u * ex;
    by[i] = Math.min(R.y1 - 4, v * v * ay + 2 * v * u * my + u * u * ey);
    bl[i] = i ? bl[i - 1] + Math.hypot(bx[i] - bx[i - 1], by[i] - by[i - 1]) : 0;
  }
}
let px = 0, py = 0, pa = 0;
/** the point s px along the curve, and its slope */
function along(s: number): void {
  let i = 1; while (i < N && bl[i] < s) i++;
  const d = bl[i] - bl[i - 1], u = d ? (s - bl[i - 1]) / d : 0;
  px = bx[i - 1] + (bx[i] - bx[i - 1]) * u; py = by[i - 1] + (by[i] - by[i - 1]) * u; pa = Math.atan2(by[i] - by[i - 1], bx[i] - bx[i - 1]);
}
/** a link's drawing stands upright, and it looks the same turned half way round */
const link = (a: number): number => (Math.round((a - Math.PI / 2) / Math.PI * T) + T * 4) % T;
const sagOf = (d: number): number => Math.max(0, Math.min(40, (250 - d) * 0.2));

/** the direction from a claw into the nearest stone */
let wx = 0, wy = -1, wd = 0;
function wall(x: number, y: number): void {
  wx = 0; wy = -1; wd = y - R.y0;
  if (R.y1 - y < wd) { wd = R.y1 - y; wy = 1; }
  if (x - R.x0 < wd) { wd = x - R.x0; wx = -1; wy = 0; }
  if (R.x1 - x < wd) { wd = R.x1 - x; wx = 1; wy = 0; }
}

/** cut: the half on the claw swings down and hangs, the half on him falls and is gone */
function broken(c: any, im: any, v: View, k: Hook): void {
  const s = v.s, q = snap[k.i], born = s.t - k.t;
  if (Math.abs(born - q.at) > 2) { q.at = born; q.x = s.b.x; q.y = s.b.y; }
  curve(k.x, k.y, q.x, q.y, sagOf(Math.hypot(q.x - k.x, q.y - k.y)));
  const n = Math.min(MAX, Math.floor(bl[N] / LINK)), stub = Math.min(6, n >> 1), e = Math.min(1, k.t / 26), ease = e * e;
  const swing = v.reduced ? 0 : Math.sin(k.t / 9) * Math.max(0, 1 - k.t / 110) * 7;
  for (let i = 1; i < n; i++) {
    along(i * LINK);
    if (i <= stub) {
      const hx = k.x + swing * i / stub, hy = Math.min(R.y1 - 5, k.y + i * (LINK - 2));
      gear(c, im, GEAR.dead, link(pa + (Math.PI / 2 - pa) * ease), px + (hx - px) * ease, py + (hy - py) * ease);
      continue;
    }
    if (k.t > 54) continue;
    const t = Math.max(0, k.t - (i - stub)), y = Math.min(R.y1 - 5, py + 0.17 * t * t);
    c.globalAlpha = Math.max(0, 1 - Math.max(0, k.t - 24) / 30);
    gear(c, im, GEAR.loose, (link(pa) + (y < R.y1 - 5 ? (t >> 1) * (i & 1 ? 1 : -1) : 0) + T * 64) % T, px + (i - n * 0.7) * t * 0.035, y);
    c.globalAlpha = 1;
  }
}

export function drawChains(c: any, v: View): void {
  const s = v.s, b = s.b, im = pic('gear'); if (!im) return;
  /* a chain must never point at him while he is unseen or hiding among his ghosts */
  const tied = b.alpha > 0.05 && b.pose !== 'gone' && b.pose !== 'dying' && !s.ghosts.length;
  for (let h = 0; h < s.hooks.length; h++) {
    const k = s.hooks[h], w = was[h];
    if (w.t !== s.t) { const dx = k.x - w.x, dy = k.y - w.y; if (dx * dx + dy * dy > 1) { w.dx = dx; w.dy = dy; } w.x = k.x; w.y = k.y; w.t = s.t; }
    if (k.st === 'cut') { broken(c, im, v, k); wall(k.x, k.y); gear(c, im, GEAR.cut, claw(wx, wy), k.x, k.y); continue; }
    let ox = 0, oy = 0, dx = 0, dy = 0, shake = 0;
    if (k.st === 'free') { const moving = Math.abs(w.dx) + Math.abs(w.dy) > 1; dx = moving ? w.dx : k.x - b.x; dy = moving ? w.dy : k.y - b.y; }
    else {
      wall(k.x, k.y);
      if (wd < 40) { dx = wx; dy = wy; if (k.st === 'stuck') { const dig = Math.max(0, Math.min(3, wd - 8)); ox = wx * dig; oy = wy * dig; } }
      else { dx = k.x - b.x; dy = k.y - b.y; }
      /* it works loose: the tremble grows as its time runs out */
      if (k.st === 'stuck' && !v.reduced) shake = k.left < 24 ? 2 : k.left < 50 ? 1 : 0;
    }
    const jx = shake && (s.t >> 1) & 1 ? shake : 0, jy = shake && (s.t >> 1) & 1 ? 0 : -(shake >> 1), x = k.x + ox + jx, y = k.y + oy + jy, m = Math.hypot(dx, dy) || 1;
    const hot = k.st === 'stuck', tx = x - dx / m * 8, ty = y - dy / m * 8;
    const ex = tied ? b.x : tx, ey = tied ? b.y : Math.min(R.y1 - 5, ty + 58);
    const d = Math.hypot(ex - tx, ey - ty);
    /* he pulls (flying, or wrenching a stuck one): taut; otherwise it has weight */
    curve(tx, ty, ex, ey, !tied || hot ? 0 : k.st === 'free' ? sagOf(d) * 0.2 : Math.max(sagOf(d), Math.min(34, d * 0.075)));
    const n = Math.min(MAX, Math.floor(bl[N] / LINK));
    c.globalAlpha = hot ? 1 : 0.5;   /* an idle chain is scenery: darker than anything that matters */
    for (let i = 0; i <= n; i += 2) { along(i * LINK + LINK / 2); gear(c, im, hot ? GEAR.gold : GEAR.iron, link(pa), px, py + (hot && shake && ((i >> 1) + (s.t >> 1)) & 1 ? 1 : 0)); }
    c.globalAlpha = 1;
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
