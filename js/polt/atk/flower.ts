/* Spirit petals, after Infernum's SpiritPetal: he fades into a bud and lets his souls go in six streams that open and close like petals. */
import type { Attack, Script } from '../types.ts';
import { R } from '../types.ts';
import type { Ctx } from '../sim.ts';
import { slip } from './rings.ts';

const X = R.cx, Y = 150, TAU = Math.PI * 2, PETAL = 128;

export const FLOWER: Attack[] = [{
  id: 'flower', name: 'Spirit petals', idea: 'stand inside the petal while it opens, step through it as it folds', tone: 'cyan', ref: 'PolterghastBehaviorOverride.cs SpiritPetal :994', rest: 60,
  *run(c: Ctx): Script {
    const s = c.s, b = c.b;
    s.pose('wind'); yield* c.fly(X, Y, 30); s.pose('bud'); b.soft = 0;
    const lead = c.warn(40), every = Math.round(c.d(13, 11)), speed = c.d(2.3, 2.9), base = Math.atan2(c.p.y - Y, c.p.x - X), way = c.p.x < X ? 1 : -1, long = PETAL * (s.hard > 0.7 ? 2.25 : 1.75);
    c.sfx('flower/bloom'); c.go(c.over(30, (u) => { b.alpha = 1 - 0.65 * u; }));
    c.go((function* () { yield lead + PETAL; yield* slip(c, 110); })());   /* holding all that costs him a grip: something to cut among the petals */
    let n = 0;
    for (let t = 0; t < long; t += every, n++) {
      const open = Math.sin(TAU * t / PETAL) * Math.PI / 3 * way;
      /* three pairs, the first one at you. A pair folds together at the middle of its swing, so each soul leaves a little beside its twin */
      for (let i = 0; i < 3; i++) for (const m of [-1, 1]) {
        const a = base + i * TAU / 3 + m * (open + 0.05), dx = Math.cos(a), dy = Math.sin(a);
        c.hz({ k: 'orb', look: 'soul', x: X + dx * 34, y: Y + dy * 34, r: 8, warn: lead, on: 260, hold: true, vx: dx * speed, vy: dy * speed });
      }
      if (n % 2 === 0) c.sfx('soul/loose');
      yield every;
    }
    yield lead + 80;
    b.soft = 1; b.alpha = 1; c.sfx('flower/open'); c.burst(X, Y, 14, 'soul');
    yield* slip(c, 136);
    yield 136; s.pose('hang');
  }
}];
