/* Hazards of this fight: the Exo ones plus a held start, a curved flight and an orbit. Pure. */
import { makeHz, stepHz } from '../exo/hz.ts';
import type { PHz } from './types.ts';
export { armed, beamW, blastR, fadeU, hurts, touches, warnU, wrap } from '../exo/hz.ts';

const MORE = { hold: false, curl: 0, ox: 0, oy: 0, or: 0, oa: 0, ow: 0, ogr: 0, boss: false, hook: -1, pop: false, look: 'soul' as const };
export function makeP(o: Partial<PHz>): PHz {
  const h = Object.assign(makeHz(o), MORE, o) as PHz;
  if (h.or) { h.x = h.ox + Math.cos(h.oa) * h.or; h.y = h.oy + Math.sin(h.oa) * h.or; }
  h.px = h.x; h.py = h.y; return h;
}
export const cloneP = (h: PHz): PHz => ({ ...h });
export function stepP(h: PHz, px: number, py: number): void {
  if (h.hold && h.t < h.warn) { h.t++; if (h.t < h.warn || h.on > 0) return; h.dead = h.off <= 0; return; }
  if (h.curl) { const c = Math.cos(h.curl), s = Math.sin(h.curl), x = h.vx; h.vx = x * c - h.vy * s; h.vy = x * s + h.vy * c; }
  stepHz(h, px, py);
  if (h.or) { h.oa += h.ow; h.or = Math.max(1, h.or + h.ogr); h.x = h.ox + Math.cos(h.oa) * h.or; h.y = h.oy + Math.sin(h.oa) * h.or; }
}
