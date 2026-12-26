/* Infernum's GhostlyVortex: it hangs where it was shed, leaves slowly and gathers speed. */
import type { Ctx } from '../sim.ts';

export function whirl(c: Ctx, x: number, y: number, a: number, warn: number, v = 1.5, max = c.d(3.6, 6), on = 260): void {
  c.hz({ k: 'orb', look: 'vortex', x, y, r: 10, warn, on, off: 8, hold: true, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.045, max });
}
