/* The bull, after Infernum's VortexCharge: he draws level, shows the lane, and runs it into the wall. */
import type { Attack, Script } from '../types.ts';
import { R } from '../types.ts';
import { TUNE, type Ctx } from '../sim.ts';
import { whirl } from './whirl.ts';

const BEDGE = 40, HIT = 22, SPEED = 13;
/** floor, ledge, bridge. The flood is opaque, so there the low row rides the surface, wider, to stay seen and still reach the floor */
const rows = (c: Ctx): number[] => c.s.water > 20 ? [R.y1 - TUNE.water, 178] : [R.y1 - 20, 256, 178];
const half = (c: Ctx, y: number): number => c.s.water > 20 && y === R.y1 - TUNE.water ? HIT + 10 : HIT;
const nearest = (ys: number[], y: number): number => ys.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a);

function lane(c: Ctx, y: number, warn: number): void {
  c.hz({ k: 'zone', look: 'lane', x: R.cx, y, w: R.x1 - R.x0, h: half(c, y) * 2, warn, on: 0, hold: true });
  c.sfx('claw/wind');
}
/** the hardest tiers' extra layer: the crash shakes stones loose, each down its own shown column */
function rubble(c: Ctx): void {
  const warn = c.warn(36), x = Math.max(R.x0 + 90, Math.min(R.x1 - 90, c.p.x));
  for (const dx of [-70, 0, 70]) {
    c.hz({ k: 'zone', look: 'column', x: x + dx, y: (R.y0 + R.y1) / 2, w: 20, h: R.y1 - R.y0, warn, on: 0, hold: true });
    c.hz({ k: 'orb', look: 'drop', x: x + dx, y: R.y0 + 10, r: 10, warn, on: 33, vy: 9, hold: true });
  }
}
/** from where he is to the far wall, after `warn` ticks of reeling back */
function* charge(c: Ctx, dir: number, y: number, warn: number): Script {
  const b = c.b, x0 = b.x, x1 = dir > 0 ? R.x1 - BEDGE : R.x0 + BEDGE, n = Math.ceil(Math.abs(x1 - x0) / SPEED);
  c.s.pose('wind');
  c.hz({ k: 'orb', look: 'body', boss: true, x: x0 - dir * 18, y, r: half(c, y), warn, on: n, hold: true, vx: (x1 - x0 + dir * 18) / n });
  yield* c.over(warn, (u) => { b.x = x0 - dir * 18 * u * u; b.y = y; b.a = dir * 1.2 * u; });
  c.s.pose('lunge'); c.sfx('claw/sweep'); c.shake(0.3);
  /* he sheds vortices in pairs, off to both sides of his line, and none near the wall he hits: that is where his claw comes loose */
  const every = Math.round(c.d(9, 6));
  for (let i = 1; i <= n; i++) {
    yield;
    if (i % every === 2 && Math.abs(x1 - b.x) > 120) for (const v of [-1, 1]) { const w = y + v * (half(c, y) + 8); if (w > R.y0 + 10 && w < R.y1 - 10) whirl(c, b.x - dir * 10, w, v * Math.PI / 2, 16, 1.15, c.d(3, 5)); }
    if (i % every === 2) c.sfx('vortex/shoot');
  }
  b.x = x1; b.vx = b.vy = 0; b.a = dir * 1.5;
}

export const BULL: Attack[] = [{
  id: 'bull', name: 'Vortex charge', idea: 'get off his line, stand between the vortices he sheds, then cut what the crash shakes loose', tone: 'red', ref: 'PolterghastBehaviorOverride.cs VortexCharge :1069', rest: 90,
  *run(c) {
    const runs = c.ph > 0 ? 2 : 1, double = c.ph > 1 || c.s.hard > 0.7;
    let dir = c.p.x < R.cx ? -1 : 1;                      /* he starts on the far side: the lane crosses you */
    for (let i = 0; i < runs; i++) {
      const ys = rows(c), y = nearest(ys, c.p.y), warn = c.warn(i ? 36 : 45);
      yield* c.fly(dir > 0 ? R.x0 + BEDGE + 18 : R.x1 - BEDGE - 18, y, 50);
      lane(c, y, warn);
      if (double) {
        /* the second lane shows early, on another row, and runs back from the wall he is about to hit */
        const others = ys.filter((v) => v !== y), y2 = others[Math.floor(c.r() * others.length)];
        const n = Math.ceil((R.x1 - R.x0 - BEDGE * 2 - 18) / SPEED), turn = 16, w2 = warn + n + turn + c.warn(30) - 25;
        c.go((function* () { yield 25; lane(c, y2, w2); })());
        yield* charge(c, dir, y, warn);
        c.shake(0.6); c.sfx('fall');
        yield* c.fly(c.b.x, y2, turn);
        dir = -dir;
        yield* charge(c, dir, y2, Math.max(22, c.warn(30)));
      } else yield* charge(c, dir, y, warn);
      /* crash: horns in the stone, a claw shaken out beside him */
      const b = c.b;
      c.s.pose('stuck'); c.shake(0.9); c.sfx('fall'); c.burst(b.x + dir * 24, b.y, 16, 'shard', dir > 0 ? Math.PI : 0); c.ring(b.x + dir * 24, b.y, 80);
      const k = c.claw(b.x);
      if (k >= 0) { const h = c.s.hooks[k]; h.x = b.x - dir * 52; h.y = Math.min(b.y, R.y1 - 24); c.stick(k, c.s.hard > 0.7 ? 104 : 130); }   /* long enough to come from the middle */
      if (c.s.hard > 0.7) { yield 30; rubble(c); yield 60; } else yield 90;
      c.s.pose('hang'); b.a = 0; dir = -dir;
      yield 20;
    }
  }
}];
