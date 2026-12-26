/* Geyser, after Infernum's EctoplasmUppercutCharges: he sinks, a column locks on you, he bursts up it and his wake carries you to him; then down it, then across. */
import type { Attack, Script } from '../types.ts';
import { R } from '../types.ts';
import type { Ctx } from '../sim.ts';

const W = 48, V = 14, FLOOR = R.y1 - 24, TOP = R.y0 + 45, CLING = 70, FOLLOW = 20;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/* from x,y to a spot on the floor, `at` ticks from now; T is long enough that it never passes 3 px a tick */
function arc(x: number, y: number, to: number, at: number): { x: number; y: number; to: number; at: number; T: number; vx: number; ay: number } {
  const fall = R.y1 - 7 - y, T = Math.max(50, Math.ceil(fall / 1.5));
  return { x, y, to, at, T, vx: (to - x) / T, ay: 2 * fall / (T * (T + 1)) };
}
type Drop = ReturnType<typeof arc>;
const mark = (c: Ctx, drops: Drop[], lead: number): void => { for (const d of drops) c.hz({ k: 'zone', look: 'drop', x: d.to, y: R.y1 - 3, w: 18, h: 6, warn: lead + d.at + d.T, on: 0, hold: true }); };
const shed = (c: Ctx, drops: Drop[]): void => { for (const d of drops) c.hz({ k: 'orb', look: 'drop', x: d.x, y: d.y, vx: d.vx, ay: d.ay, r: 7, warn: d.at, on: d.T + 1, hold: true }); };

/** through the floor or a wall: harmless and out of reach */
function* sink(c: Ctx, x: number, y: number, n = 22): Script {
  const b = c.b, a0 = b.alpha; b.soft = 0; c.s.pose('gone'); c.sfx('geyser/sink');
  c.go(c.over(n, (u) => { b.alpha = a0 * (1 - u); })); yield* c.fly(x, y, n);
}
/** where he waits: dust at the mouth, and under water his dark shape. A false column has neither */
function* lurk(c: Ctx, x: number, y: number, n: number, dx: number, dy: number): Script {
  const b = c.b, wet = c.s.water > 4; b.x = x; b.y = y;
  yield* c.over(n - 1, (_, i) => { b.alpha = wet ? 0.45 : 0; if (i % 6 === 1) c.burst(dx, dy, 5, 'shard', -Math.PI / 2); });
}
/** a claw stuck beside him, then he hangs there, open */
function* cling(c: Ctx, kx: number, ky: number, spouts = 0): Script {
  const b = c.b; b.alpha = 1; b.soft = 1; c.s.pose('cling'); c.shake(0.4);
  const i = c.claw(kx);
  if (i >= 0) { const k = c.s.hooks[i]; k.st = 'free'; k.x = kx; k.y = ky; c.stick(i); }
  /* the hard tiers' extra layer, from the second geyser on: while you strike, the floor spouts again under you */
  if (spouts && c.s.hard > 0.7) c.go((function* () {
    for (let j = 0; j < spouts; j++) {
      yield j ? 24 : 10;
      const x = clamp(c.p.x, R.x0 + W / 2, R.x1 - W / 2), warn = c.warn(36);
      column(c, x, warn, 8); c.sfx('geyser/lock');
      c.go((function* () { yield warn; c.burst(x, R.y1 - c.s.water, 14, 'shard', -Math.PI / 2); })());
    }
  })());
  yield CLING;
}

/** his whole height of the room in one rush: from below, or from above */
function* rush(c: Ctx, first: boolean, down: boolean): Script {
  const s = c.s, warn = c.warn(first ? 45 : 36), lo = R.x0 + W / 2, hi = R.x1 - W / 2;
  yield* sink(c, c.b.x, down ? R.y0 - 40 : R.y1 + 30);
  let x = 0;
  for (let i = 0; i < FOLLOW; i++) { x = clamp(c.p.x, lo, hi); column(c, x, 2); yield; }
  /* last phase: a second column that stays empty; the dice say which of the two is him */
  let fake = -1;
  if (c.ph === 2) { fake = clamp(x + (x < R.cx ? 128 : -128), lo, hi); if (c.r() < 0.5) [x, fake] = [fake, x]; column(c, fake, warn); }
  column(c, x, warn); c.sfx('geyser/lock');
  const y0 = down ? R.y0 - 14 : FLOOR, V1 = down ? V : -V, n = Math.ceil(Math.abs((down ? R.y1 - 46 : TOP) - y0) / V), count = s.hard > 0.7 ? 10 : 6;
  c.hz({ k: 'orb', look: 'body', boss: true, hold: true, warn, on: n + 1, x, y: y0, vy: V1, r: 22 });
  /* the drops he will shed: each falls along an arc to a spot */
  const drops = Array.from({ length: count }, (_, j) => {
    const at = 3 + Math.round(j * (n - 6) / (count - 1));
    return arc(x, y0 + V1 * at, clamp(x + (j % 2 ? -1 : 1) * (40 + Math.floor(j / 2) * 40), R.x0 + 10, R.x1 - 10), at);
  });
  if (fake < 0) mark(c, drops, warn);   /* with two columns the spots would give him away: they come with the burst */
  if (down) yield* lurk(c, x, R.y0 - 40, warn, x, R.y0 + 6); else yield* lurk(c, x, R.y1 - 14, warn, x, R.y1 - s.water);
  c.b.alpha = 1; c.s.pose('lunge'); c.sfx('geyser/burst'); c.shake(0.7); c.burst(x, down ? R.y0 + 6 : R.y1 - s.water, 18, 'shard', down ? Math.PI / 2 : -Math.PI / 2);
  if (fake >= 0) mark(c, drops, 0);
  shed(c, drops);
  yield n + 1;
  if (down) { c.shake(0.9); c.sfx('fall'); c.ring(x, R.y1 - 4, 130); c.burst(x, R.y1 - 6, 20, 'shard', -Math.PI / 2); }   /* he hits the floor beside you: no wake to ride, he is already down here */
  else { s.drafts.push({ x, w: W, y0: TOP, y1: R.y1, t: 0, life: 90 }); c.sfx('geyser/wake'); }
  yield* cling(c, clamp(x + (c.p.x < x ? -42 : 42), R.x0 + 20, R.x1 - 20), c.b.y - 6, first ? 0 : 3);
}
const column = (c: Ctx, x: number, warn: number, on = 0): void => { c.hz({ k: 'zone', look: 'column', x, y: (R.y0 + R.y1) / 2, w: W, h: R.y1 - R.y0, warn, on, hold: true }); };

/** the last one comes out of the far wall at your height, and drags you after him */
function* across(c: Ctx): Script {
  const s = c.s, warn = c.warn(36), dir = c.p.x < R.cx ? -1 : 1, x0 = dir > 0 ? R.x0 + 24 : R.x1 - 24;
  yield* sink(c, dir > 0 ? R.x0 - 30 : R.x1 + 30, clamp(c.p.y, R.y0 + 28, R.y1 - 24));
  const lane = (y: number, n: number): void => { c.hz({ k: 'zone', look: 'column', x: R.cx, y, w: R.x1 - R.x0, h: W, warn: n, on: 0, hold: true }); };
  let y = 0;
  for (let i = 0; i < FOLLOW; i++) { y = clamp(c.p.y, R.y0 + 28, R.y1 - 24); lane(y, 2); yield; }
  lane(y, warn); c.sfx('geyser/lock');
  const n = Math.ceil((R.x1 - R.x0 - 60) / V);
  c.hz({ k: 'orb', look: 'body', boss: true, hold: true, warn, on: n + 1, x: x0, y, vx: dir * V, r: 22 });
  yield* lurk(c, x0 - dir * 10, y, warn, x0 - dir * 18, y);
  c.b.alpha = 1; c.s.pose('lunge'); c.sfx('geyser/burst'); c.shake(0.7);
  yield n + 1;
  c.sfx('geyser/wake');
  c.go(c.over(90, (_, i) => {
    /* the push adds speed every tick: stop adding once it carries you at 6 px a tick */
    if (Math.abs(c.p.y - y) < W / 2 && c.p.vx * dir < 6) s.push.x = dir * 60;
    if (i % 5 === 1) c.burst(R.cx - dir * (260 - (i * 9) % 520), y + c.r.range(-18, 18), 3, 'spark', dir > 0 ? 0 : Math.PI);
  }));
  yield* cling(c, c.b.x - dir * 42, c.b.y - 6, 3);
}

export const GEYSER: Attack[] = [{
  id: 'geyser', name: 'Ectoplasm uppercuts', idea: 'step off the light, ride his wake up to him; the next one comes from above', tone: 'red', ref: 'PolterghastBehaviorOverride.cs EctoplasmUppercutCharges :815',
  *run(c) { yield* rush(c, true, false); yield* rush(c, false, true); yield* across(c); }
}];
