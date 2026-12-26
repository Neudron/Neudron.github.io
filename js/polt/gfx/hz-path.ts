/* The way a held hazard will fly, as a thin pale dashed line, computed once from its own data with the sim's stepper. Lane G3. */
import { cloneP, stepP } from '../hz.ts';
import { R, type PHz } from '../types.ts';

const GAP = 9, SOON = 60;
const cache = new WeakMap<PHz, number[]>();

/** [x, y, dx, dy, ...]: where it will be, and which way it is heading there */
function path(h: PHz): number[] {
  let p = cache.get(h); if (p) return p;
  p = []; cache.set(h, p);
  const q = cloneP(h), curved = !!(h.curl || h.or), n = Math.min(h.on, h.or ? 40 : curved ? 200 : 34);
  q.t = q.warn;
  let x = q.x, y = q.y, far = 0;
  for (let i = 0; i < n && !q.dead; i++) {
    stepP(q, 0, 0); const d = Math.hypot(q.x - x, q.y - y); far += d;
    const dx = d ? (q.x - x) / d : 0, dy = d ? (q.y - y) / d : 0; x = q.x; y = q.y;
    if (far >= GAP && x > R.x0 && x < R.x1 && y > R.y0 && y < R.y1) { far -= GAP; p.push(x, y, dx, dy); }
  }
  return p;
}
/** it shows for the last second before the flight; the far end is dimmer. Gold: it can be batted */
export function dots(c: any, h: PHz, gold: boolean, hot: boolean): void {
  if (h.warn - h.t > SOON) return;
  const p = path(h); if (!p.length) return;
  const a = c.globalAlpha, half = p.length >> 1;
  c.fillStyle = gold ? '#FFD36A' : hot ? '#FF6A98' : '#A8DCE8';
  for (let i = 0; i < p.length; i += 4) {
    c.globalAlpha = a * (gold ? 0.9 : 0.6) * (i >= half ? 0.6 : 1);
    for (let k = 0; k < 5; k++) c.fillRect(Math.round(p[i] + p[i + 2] * k - 0.5), Math.round(p[i + 1] + p[i + 3] * k - 0.5), gold ? 2 : 1, gold ? 2 : 1);
  }
  c.globalAlpha = a;
}
