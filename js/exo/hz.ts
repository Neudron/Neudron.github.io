/* Hazards: make, step, hurt. Pure: no globals, no Math.random. */
import type { Hz } from './types.ts';

const BASE: Hz = {
  id: 0, k: 'orb', skin: 'laser', tone: 'red', rule: 'any', t: 0, warn: 0, on: 1e9, off: 0,
  x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, drag: 1, max: 0, turn: 0, home: 0, r: 6, gr: 0, a: 0, va: 0,
  len: 0, w: 0, h: 0, spread: 0, x2: 0, y2: 0, from: 0, to: 0, gaps: [], pts: [], own: '', bat: false, batted: false,
  driven: false, px: 0, py: 0, pa: 0, cull: 160, seed: 0, dead: false
};
export function makeHz(o: Partial<Hz>): Hz {
  const h = { ...BASE, gaps: [], pts: [], ...o };
  h.px = h.x; h.py = h.y; h.pa = h.a;
  return h;
}
export const cloneHz = (h: Hz): Hz => ({ ...h });

export const armed = (h: Hz): boolean => !h.dead && !h.batted && h.t >= h.warn && h.t < h.warn + h.on;
/** 0..1 over the telegraph, 1 once it is live */
export const warnU = (h: Hz): number => h.warn <= 0 ? 1 : Math.min(1, h.t / h.warn);
/** 1 while live, falling to 0 over `off` */
export const fadeU = (h: Hz): number => h.t < h.warn + h.on ? 1 : h.off > 0 ? Math.max(0, 1 - (h.t - h.warn - h.on) / h.off) : 0;
/** the live width of a beam: it snaps open over 5 ticks and thins out over `off`; the hurt width is the same number */
export function beamW(h: Hz): number {
  if (h.t < h.warn) return 0;
  const u = Math.min(1, (h.t - h.warn + 1) / 5);
  return h.w * u * (h.t < h.warn + h.on ? 1 : fadeU(h));
}
/** the live radius of a blast: out fast, then held */
export function blastR(h: Hz): number {
  const u = Math.min(1, (h.t - h.warn + 1) / Math.max(1, Math.min(12, h.on)));
  return h.t < h.warn ? 0 : h.r * (1 - (1 - u) * (1 - u));
}

export function wrap(a: number): number { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
export function turnTo(a: number, to: number, max: number): number { const d = wrap(to - a); return a + Math.max(-max, Math.min(max, d)); }
export function segDistSq(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy;
  const u = l ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l)) : 0;
  const rx = px - x0 - dx * u, ry = py - y0 - dy * u;
  return rx * rx + ry * ry;
}
export function segDist(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
  return Math.sqrt(segDistSq(px, py, x0, y0, x1, y1));
}

/** One tick. px,py = the player (homing). find = look up a hazard by id (arcs). */
export function stepHz(h: Hz, px: number, py: number, find?: (id: number) => Hz | undefined): void {
  h.t++;
  if (h.driven) { return; }
  if (h.turn && h.t >= h.warn && h.t < h.warn + h.home && !h.batted) {
    const v = Math.sqrt(h.vx * h.vx + h.vy * h.vy), a = turnTo(Math.atan2(h.vy, h.vx), Math.atan2(py - h.y, px - h.x), h.turn);
    h.vx = Math.cos(a) * v; h.vy = Math.sin(a) * v;
  }
  h.vx = (h.vx + h.ax) * h.drag; h.vy = (h.vy + h.ay) * h.drag;
  if (h.max) { const v2 = h.vx * h.vx + h.vy * h.vy; if (v2 > h.max * h.max) { const s = h.max / Math.sqrt(v2); h.vx *= s; h.vy *= s; } }
  h.x += h.vx; h.y += h.vy;
  if (h.t >= h.warn) { h.a += h.va; h.r += h.gr; }
  if (h.k === 'arc') {
    const f = h.from && find ? find(h.from) : undefined, g = h.to && find ? find(h.to) : undefined;
    if (f) { h.x = f.x; h.y = f.y; } else { h.x2 += h.vx; h.y2 += h.vy; }
    if (g) { h.x2 = g.x; h.y2 = g.y; }
    if (find && ((h.from && !f) || (h.to && !g))) h.dead = true;
  }
  if (h.t >= h.warn + h.on + h.off) h.dead = true;
}

/** Does it touch a soul of radius r at x,y? Pure geometry, live or not. */
export function touches(h: Hz, x: number, y: number, r: number): boolean {
  const dx = x - h.x, dy = y - h.y;
  switch (h.k) {
    case 'orb': { const R = h.r + r; return dx * dx + dy * dy <= R * R; }
    case 'blast': { const R = blastR(h) + r; return dx * dx + dy * dy <= R * R; }
    case 'beam': { const R = beamW(h) / 2 + r; return segDistSq(x, y, h.x, h.y, h.x + Math.cos(h.a) * h.len, h.y + Math.sin(h.a) * h.len) <= R * R; }
    case 'arc': { const R = h.w / 2 + r; return segDistSq(x, y, h.x, h.y, h.x2, h.y2) <= R * R; }
    case 'ring': {
      const d = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(d - h.r) > h.w / 2 + r) return false;
      const a = Math.atan2(dy, dx), pad = r / Math.max(8, d);
      for (let i = 0; i + 1 < h.gaps.length; i += 2) if (Math.abs(wrap(a - h.gaps[i] - h.a)) < h.gaps[i + 1] - pad) return false;
      return true;
    }
    case 'zone': {
      const c = Math.cos(h.a), s = Math.sin(h.a), u = dx * c + dy * s, v = -dx * s + dy * c;
      return Math.abs(u) <= h.w / 2 + r && Math.abs(v) <= h.h / 2 + r;
    }
    case 'cone': {
      const d2 = dx * dx + dy * dy, R = h.len + r;
      if (d2 > R * R) return false;
      const d = Math.sqrt(d2);
      return d < r + 4 || Math.abs(wrap(Math.atan2(dy, dx) - h.a)) <= h.spread + Math.asin(Math.min(1, r / Math.max(r, d)));
    }
    case 'body':
      for (let i = 0; i + 2 < h.pts.length; i += 3) { const R = h.pts[i + 2] + r, rx = x - h.pts[i], ry = y - h.pts[i + 1]; if (rx * rx + ry * ry <= R * R) return true; }
      return false;
  }
}
export function hurts(h: Hz, x: number, y: number, r: number, moving: boolean): boolean {
  if (!armed(h) || (h.rule === 'move' && moving) || (h.rule === 'still' && !moving)) return false;
  return touches(h, x, y, r);
}
