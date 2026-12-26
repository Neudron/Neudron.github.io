/* Breathing rings, after Infernum's AsgoreRingSoulAttack, in the open room: a ring of soul light closes on him and opens again. */
import type { Attack, Script } from '../types.ts';
import { R } from '../types.ts';
import type { Ctx } from '../sim.ts';

/* he hangs a little high, so that nowhere on the bridge is inside the smallest ring */
const X = R.cx, Y = 150, FAR = 318, NEAR = 40, HALF = 28 * Math.PI / 180, PACE = [1.8, 2, 2.2, 2.4];

/** the claw he leans on slips off its ring and sticks by the bridge, on the hero's side */
export function* slip(c: Ctx, n = 96): Script {
  const i = c.claw(c.p.x); if (i < 0) return;
  const k = c.s.hooks[i], x0 = k.x, y0 = k.y, x1 = c.p.x < X ? 236 : 404; k.st = 'free';
  yield* c.over(14, (u) => { k.x = x0 + (x1 - x0) * u; k.y = y0 + (188 - y0) * u * u; });
  c.stick(i, n);
}

export const RINGS: Attack[] = [{
  id: 'rings', name: 'Breathing rings', idea: 'stand in the gap of the ring or dash through it, in and out', tone: 'cyan', ref: 'PolterghastBehaviorOverride.cs AsgoreRingSoulAttack :703', rest: 60,
  *run(c: Ctx): Script {
    const s = c.s, b = c.b, two = s.hard > 0.9;
    s.pose('wind'); yield* c.fly(X, Y, 24);
    let side = c.p.x < X ? -1 : 1;
    /* a breath is one way: in, out, in, out. Eight would run past twenty seconds */
    for (let i = 0; i < PACE.length; i++) {
      const inward = i % 2 === 0, n = Math.round((FAR - NEAR) / (PACE[i] * c.d(0.9, 1.12))), warn = c.warn(i ? 30 : 45);
      /* the gap sits low on one side, where floor, water or a ledge reach it, and creeps downward */
      const ring = (w: number, at: number): void => { c.hz({ k: 'ring', look: 'ring', x: X, y: Y, r: inward ? FAR : NEAR, gr: (inward ? NEAR - FAR : FAR - NEAR) / n, w: 12, gaps: [at > 0 ? 0.4 : Math.PI - 0.4, HALF], va: at * 0.003, warn: w, on: n, hold: true }); };
      s.pose(inward ? 'wind' : 'hang'); ring(warn, side); if (two) ring(warn + (n >> 1), -side);
      if (i === 2) c.go(slip(c));
      yield warn; c.sfx(inward ? 'rings/in' : 'rings/out');
      yield n; side = -side;
    }
    if (two) yield Math.round((FAR - NEAR) / PACE[3] / 2);
    s.pose('spent'); c.sfx('rings/spent'); c.go(slip(c)); yield* c.fly(X, 154, 12);
    yield* c.over(98, (_, i) => { b.y = 154 + Math.sin(i / 14) * 2; if (i % 24 === 0) c.burst(b.x, b.y + 26, 2, 'soul', Math.PI / 2); });
    s.pose('hang');
  }
}];
