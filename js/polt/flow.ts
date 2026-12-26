/* The shape of the fight: which attack comes, what ends it, the fall, the phases. */
import type { Attack, Script } from './types.ts';
import { R } from './types.ts';
import { TUNE, type Ctx } from './sim.ts';
import { byId } from './atk/index.ts';
import { climb } from './climb.ts';
import { harry } from './atk/slam.ts';
import { despair } from './atk/last.ts';

/** fixed, fast then precise, so it can be learned; the studio edits it */
export const ORDER: Record<string, string[]> = {
  phase1: ['slam', 'geyser', 'souls', 'slam'],
  phase2: ['bull', 'carousel', 'slam', 'flower', 'geyser'],
  phase3: ['choir', 'rings', 'bull', 'souls', 'carousel', 'geyser', 'flower']
};

/** cut loose: he drops, lies open, then climbs back up. On the flood he floats, where a swimmer can reach him */
export function* fall(c: Ctx): Script {
  const s = c.s, b = c.b; s.stats.falls++; s.act = 'fall'; s.pose('fallen'); b.soft = 1; b.alpha = 1;
  for (const k of s.hooks) { k.st = 'cut'; k.t = 0; }
  s.emit('impact', { s: 'fall', n: 2, tone: 'gold' });
  const rest = (): number => R.y1 - 30 - Math.max(0, s.water - 22);
  for (let v = 0; b.y < rest();) { v = Math.min(11, v + 0.55); b.y = Math.min(rest(), b.y + v); yield; }
  b.y = rest();
  c.shake(0.8); c.ring(b.x, b.y + 30, 160); c.burst(b.x, b.y + 30, 18, s.water > 0 ? 'water' : 'shard', -Math.PI / 2); c.sfx('fall');
  b.open = TUNE.fall;
  while (b.open > 0 && b.hp > s.floor) yield;
  b.open = 0; s.cuts = 0; if (s.tier < 0.46) s.emit('cue', { s: 'heart', n: 1 });   /* below medium only: ten falls were ten hearts */
  if (b.hp > s.floor) yield* rise(c);
}
function* rise(c: Ctx, n = 50): Script {
  c.s.pose('hang'); for (const k of c.s.hooks) { k.st = 'hold'; k.x = c.b.x; k.y = c.b.y; }
  c.sfx('rise'); yield* c.fly(R.cx, 110, n);
}
/** the breath after an attack: he sags where an axe reaches him from the floor, a ledge or the water, does nothing, and feels every blow. The last claw cut now brings him down now */
export function* breathe(c: Ctx, n: number): Script {
  const s = c.s, b = c.b, x0 = b.x, y0 = b.y; s.pose('spent'); b.soft = TUNE.tired; b.alpha = 1; b.vx = b.vy = 0;
  const x = Math.max(90, Math.min(550, c.p.x + (c.p.x < R.cx ? 110 : -110))), y = R.y1 - 68, lean = x < c.p.x ? 1 : -1, end = Math.max(50, Math.round(n * c.d(1.25, 0.72)));
  for (let i = 1; i <= end && !s.broken && b.hp > s.floor; i++) {
    if (i <= 30) { const u = i / 30, e = u * u * (3 - 2 * u); b.x = x0 + (x - x0) * e; b.y = y0 + (y - y0) * e; b.a *= 0.9; }
    else { const t = i - 31, e = Math.min(1, t / 24); b.y = y + 6 * e + Math.sin(t / 20) * 3; b.a = lean * e * (0.3 + Math.sin(t / 20) * 0.05); if (t % 22 === 0) c.burst(b.x + lean * 8, b.y + 26, 2, 'soul', Math.PI / 2); }
    yield;
  }
  b.soft = 1; b.a = 0; s.pose('hang');
}
/** one attack from its first warning to the end of its breath */
export function* turn(c: Ctx, a: Attack): Script {
  const s = c.s, b = c.b; s.cur = a; s.act = a.id; s.tone = a.tone; b.soft = 1; s.emit('cue', { s: a.id });
  const th = c.go(a.run(c)); if (s.phase === 2 && (a.id === 'flower' || a.id === 'souls' || a.id === 'rings' && s.hard <= 1)) c.go(harry(c));   /* not with two rings: that left no way out */
  while (!th.done && !s.broken && b.hp > s.floor) yield;
  s.kill('atk'); s.clear(); b.vx = b.vy = 0; b.alpha = 1; b.a = 0;
  for (const k of s.hooks) if (k.st === 'free') k.st = 'hold';
  if (!s.broken && b.hp > s.floor) yield* breathe(c, a.rest ?? TUNE.rest);
  if (s.broken) yield* fall(c);
  s.cur = null;
}
/** where the sluice is in the right wall: the hall paints the grate there */
export const SLUICE = { x: R.x1, y: 236 };
/** he tears the sluice open and the crypt floods */
function* flood(c: Ctx): Script {
  const s = c.s, b = c.b, k = s.hooks[1];
  s.pose('wind'); yield* c.fly(SLUICE.x - 82, SLUICE.y - 44, 26);
  k.st = 'free'; const x0 = k.x, y0 = k.y;
  yield* c.over(10, (u) => { k.x = x0 + (SLUICE.x - 4 - x0) * u; k.y = y0 + (SLUICE.y - y0) * u; });
  c.sfx('stick'); s.emit('cue', { s: 'sluice', x: SLUICE.x, y: SLUICE.y });
  yield* c.over(20, (u, i) => { b.x = SLUICE.x - 82 - u * u * 22; b.a = -0.3 * u; if (i % 5 === 0) { c.shake(0.3); c.burst(SLUICE.x - 2, SLUICE.y, 3, 'water', Math.PI); } });
  s.waterTo = TUNE.water; c.shake(1); c.flash(0.4, 'cyan'); c.sfx('flood'); c.burst(SLUICE.x - 2, SLUICE.y, 20, 'shard', Math.PI);
  const bx = b.x;
  yield* c.over(44, (u, i) => { const e = Math.min(1, u * 3); b.x = bx - 40 * e; k.x = SLUICE.x - 4 - 90 * e; k.y = SLUICE.y + 40 * e; if (i % 3 === 0) c.burst(SLUICE.x - 2, SLUICE.y, 4, 'water', Math.PI); });
  k.st = 'hold'; b.a = 0; s.pose('hang'); yield* c.fly(R.cx, 110, 26);
}
/** two claws rip the side ledges down and the light turns red */
function* tear(c: Ctx): Script {
  const s = c.s, two = [s.hooks[2], s.hooks[3]], at = [[104, 278], [536, 278]], from = two.map((k) => [k.x, k.y]);
  const put = (x: (i: number) => number, y: (i: number) => number): void => two.forEach((k, i) => { k.x = x(i); k.y = y(i); });
  s.pose('wind'); for (const k of two) k.st = 'free';
  yield* c.over(20, (u) => put((i) => from[i][0] + (at[i][0] - from[i][0]) * u * u, (i) => from[i][1] + (at[i][1] - from[i][1]) * u));
  c.sfx('stick'); c.shake(0.4);
  yield* c.over(24, (u, i) => { put((j) => at[j][0] + (i % 4 < 2 ? 2 : -2), (j) => at[j][1] - 6 * u); if (i % 6 === 0) for (const p of at) c.burst(p[0], p[1], 4, 'shard', -Math.PI / 2); });
  s.ledges = [false, false, true]; c.shake(1); c.flash(0.6, 'red'); c.sfx('crumble'); for (const p of at) { c.burst(p[0], p[1], 24, 'shard', Math.PI / 2); c.ring(p[0], p[1], 90); }
  yield* c.over(36, (u) => { s.red = u; const e = Math.min(1, u * 3); put((i) => at[i][0], (i) => at[i][1] + 48 * e); });
  const low = two.map((k) => [k.x, k.y]);                     /* home before the next attack starts, not left lying on the floor */
  yield* c.over(18, (u) => put((i) => low[i][0] + (two[i].hx - low[i][0]) * u, (i) => low[i][1] + (two[i].hy - low[i][1]) * u));
  for (const k of two) k.st = 'hold'; s.pose('hang');
}
/** what a new phase does to the room before its first attack: a set piece of 3 s at most in which nothing hurts */
export function* enter(c: Ctx, ph: number): Script {
  const s = c.s, b = c.b, show = s.t > 2; s.clear();
  s.phase = ph; s.act = 'phase' + ph; s.cuts = 0; s.floor = b.max * (TUNE.gates[ph] ?? 0);
  s.emit('music', { n: ph }); s.emit('title', { n: ph });
  if (!show) {                                                 /* the start, or a death: the room is already that way */
    s.water = s.waterTo = ph === 1 || ph === 2 ? TUNE.water : 0; s.red = ph === 2 ? 1 : 0; s.ledges = [ph < 2, ph < 2, true];
    yield 40; return;
  }
  b.soft = 0; s.emit('cue', { s: 'heart', n: s.tier > 0.46 ? 1 : 2 }); c.shake(0.7); c.sfx('phase/' + (ph + 1)); c.wave();
  yield* rise(c, 36);
  if (ph === 1) yield* flood(c); else if (ph === 2) yield* tear(c);
  b.soft = 1;
}
/** the whole fight from a phase on (a death comes back to the phase it was in) */
export function* fight(c: Ctx, from = 0): Script {
  const s = c.s, b = c.b;
  if (from > 0) b.hp = b.max * TUNE.gates[from - 1];
  for (let ph = from; ph < 3; ph++) {
    yield* enter(c, ph);
    for (let i = 0; b.hp > s.floor; i++) {
      const l = ORDER['phase' + (ph + 1)].map(byId).filter(Boolean) as Attack[], a = s.next || l[i % l.length]; s.next = null;
      yield* turn(c, a);
    }
  }
  s.phase = 3; s.emit('music', { n: 3 });
  if (!s.past) { s.act = 'despair'; yield* despair(c); s.past = true; }
  s.act = 'climb'; yield* climb(c);
  s.act = 'won'; s.over = true; s.emit('music', { s: 'won', n: -1 });
}
