/* The shape of the fight: which attack comes, what ends it, the fall, the phases. */
import type { Attack, Script } from './types.ts';
import { R } from './types.ts';
import { TUNE, type Ctx } from './sim.ts';
import { byId } from './atk/index.ts';
import { climb } from './climb.ts';

/** fixed, fast then precise, so it can be learned; the studio edits it */
export const ORDER: Record<string, string[]> = {
  phase1: ['slam', 'geyser', 'souls', 'slam'],
  phase2: ['bull', 'carousel', 'slam', 'flower', 'geyser'],
  phase3: ['choir', 'rings', 'bull', 'flower', 'slam']
};

/** cut loose: he drops, lies open, then climbs back up */
export function* fall(c: Ctx): Script {
  const s = c.s, b = c.b; s.stats.falls++; s.act = 'fall'; s.pose('fallen'); b.soft = 1; b.alpha = 1;
  for (const k of s.hooks) { k.st = 'cut'; k.t = 0; }
  s.emit('impact', { s: 'fall', n: 2, tone: 'gold' });
  for (let v = 0; b.y < R.y1 - 30;) { v = Math.min(11, v + 0.55); b.y = Math.min(R.y1 - 30, b.y + v); yield; }
  c.shake(0.8); c.ring(b.x, R.y1, 160); c.burst(b.x, R.y1, 18, 'shard', -Math.PI / 2); c.sfx('fall');
  b.open = TUNE.fall;
  while (b.open > 0 && b.hp > s.floor) yield;
  b.open = 0; s.cuts = 0; s.emit('cue', { s: 'heart', n: 1 });
  if (b.hp > s.floor) yield* rise(c);
}
function* rise(c: Ctx): Script {
  c.s.pose('hang'); for (const k of c.s.hooks) { k.st = 'hold'; k.x = c.b.x; k.y = c.b.y; }
  c.sfx('rise'); yield* c.fly(R.cx, 110, 50);
}
/** the breath after an attack: he hangs where the axe reaches him, and does nothing */
export function* breathe(c: Ctx, n: number): Script {
  const s = c.s, b = c.b; s.pose('spent'); b.soft = 1; b.alpha = 1;
  const x = Math.max(90, Math.min(550, c.p.x + (c.p.x < R.cx ? 110 : -110)));
  yield* c.fly(x, R.y1 - 74, 30); const y = b.y;
  yield* c.over(Math.max(20, Math.round(n * c.d(1.25, 0.72)) - 30), (_, i) => { b.y = y + Math.sin(i / 14) * 4; });
  s.pose('hang');
}
/** one attack from its first warning to the end of its breath */
export function* turn(c: Ctx, a: Attack): Script {
  const s = c.s, b = c.b; s.cur = a; s.act = a.id; s.tone = a.tone; b.soft = 1; s.emit('cue', { s: a.id });
  const th = c.go(a.run(c));
  while (!th.done && !s.broken && b.hp > s.floor) yield;
  s.kill('atk'); s.clear(); b.vx = b.vy = 0; b.alpha = 1; b.a = 0;
  for (const k of s.hooks) if (k.st === 'free') k.st = 'hold';
  if (s.broken) yield* fall(c); else if (b.hp > s.floor) yield* breathe(c, a.rest ?? TUNE.rest);
  s.cur = null;
}
/** what a new phase does to the room, before its first attack */
export function* enter(c: Ctx, ph: number): Script {
  const s = c.s, b = c.b; s.phase = ph; s.act = 'phase' + ph; s.cuts = 0; s.floor = b.max * (TUNE.gates[ph] ?? 0);
  s.waterTo = ph === 1 || ph === 2 ? TUNE.water : 0; if (s.t < 2) s.water = s.waterTo;
  s.red = ph === 2 ? 1 : 0; s.ledges = [ph < 2, ph < 2, true];
  s.emit('music', { n: ph }); s.emit('title', { n: ph });
  if (s.t > 2) { b.soft = 0; s.emit('cue', { s: 'heart', n: 2 }); c.flash(0.6, ph === 2 ? 'red' : 'cyan'); c.shake(1); c.sfx('roar'); yield* rise(c); yield 30; b.soft = 1; }
  else yield 40;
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
  s.phase = 3; s.act = 'climb'; s.emit('music', { n: 3 });
  yield* climb(c);
  s.act = 'won'; s.over = true; s.emit('music', { s: 'won', n: -1 });
}
