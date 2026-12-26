/* The end: he floods the crypt and comes up after you. PLAN.md section 6. Until its lane lands he just comes apart. */
import type { Script } from './types.ts';
import type { Ctx } from './sim.ts';

export function* climb(c: Ctx): Script {
  c.s.pose('dying'); c.b.soft = 0; c.flash(0.8);
  yield* c.over(120, (u) => { c.b.alpha = 1 - u; if (c.s.t % 6 === 0) c.burst(c.b.x + c.r.range(-20, 20), c.b.y + c.r.range(-30, 30), 6, 'soul'); });
}
