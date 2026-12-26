/* The way a held hazard will fly, as dots, computed once from its own data with the sim's stepper. Lane G3. */
import { cloneP, stepP } from '../hz.ts';
import { R, type PHz } from '../types.ts';
import { PALS } from './hz-art.ts';

const GAP = 11, SOON = 60;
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
/** a dashed line, so a path reads as a path and not as dust. It shows for the last second before the flight; the far end is dimmer */
export function dots(c: any, h: PHz, pal: number): void {
  if (h.warn - h.t > SOON) return;
  const p = path(h); if (!p.length) return;
  const col = PALS[pal], a = c.globalAlpha, half = p.length >> 1;
  for (let i = 0; i < p.length; i += 4) {
    if (i === 0 || (i >= half && i - 4 < half)) { c.globalAlpha = a * (i ? 0.65 : 1); c.fillStyle = col.edge; }
    const x = p[i] - 1, y = p[i + 1] - 1;
    c.fillRect(Math.round(x), Math.round(y), 2, 2); c.fillRect(Math.round(x + p[i + 2] * 2), Math.round(y + p[i + 3] * 2), 2, 2); c.fillRect(Math.round(x + p[i + 2] * 4), Math.round(y + p[i + 3] * 4), 2, 2);
  }
  c.globalAlpha = a;
}
