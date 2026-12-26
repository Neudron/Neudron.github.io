/* Choir, after Infernum's CloneSplit: five of him, one the water shows. Strike that one and he drops; strike another and it bursts into souls. */
import type { Attack, Boss, Ghost, PHz, Script } from '../types.ts';
import { R } from '../types.ts';
import type { Ctx } from '../sim.ts';

const SEATS = [96, 208, 320, 432, 544], Y = 84, LOW = R.y1 - 18, SPEED = 12;
type Singer = Boss | Ghost;

const mix = <T>(c: Ctx, a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(c.r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const gone = (o: Singer): boolean => !!(o as Ghost).popped;
function souls(c: Ctx, x: number, y: number, n: number, a0: number, arc: number): void {
  for (let j = 0; j < n; j++) { const a = a0 + j * arc / n; c.hz({ k: 'orb', look: 'soul', x, y, r: 7, vx: Math.cos(a) * 1.2, vy: Math.sin(a) * 1.2, warn: c.warn(30), on: 170, off: 14, hold: true }); }
}
/** to their seats in the open, arcs apart (rightwards low, leftwards high) so the eye can hold one of them */
function* seat(c: Ctx, who: Singer[], to: number[], n: number): Script {
  const from = who.map((o) => [o.x, o.y]);
  yield* c.over(n, (u) => who.forEach((o, i) => {
    const e = u * u * (3 - 2 * u), d = SEATS[to[i]] - from[i][0], bow = d > 0 ? Math.min(92, d * 0.28) : -Math.min(40, -d * 0.12);
    o.x = from[i][0] + d * e; o.y = from[i][1] + (Y - from[i][1]) * e + Math.sin(Math.PI * e) * bow; o.a = Math.sin(Math.PI * u) * Math.sign(d) * 0.3;
    if (!gone(o)) o.alpha = 1;
  }));
}
/** one of the five down its lane through where you stood, then slowly back up */
function* lunge(c: Ctx, o: Singer): Script {
  if (gone(o)) return;
  const real = o === c.b, x0 = o.x, y0 = o.y, k = (LOW - y0) / Math.max(60, c.p.y - y0);
  const x1 = Math.max(R.x0 + 22, Math.min(R.x1 - 22, x0 + (c.p.x - x0) * k)), len = Math.hypot(x1 - x0, LOW - y0), a = Math.atan2(LOW - y0, x1 - x0), n = Math.ceil(len / SPEED), warn = c.warn(45);
  const lane: PHz = c.hz({ k: 'zone', look: 'lane', x: (x0 + x1) / 2, y: (y0 + LOW) / 2, a, w: len + 40, h: 40, warn, on: 0, hold: true });
  const h: PHz = c.hz({ k: 'orb', look: 'body', boss: real, x: x0, y: y0, r: real ? 22 : 20, vx: Math.cos(a) * len / n, vy: Math.sin(a) * len / n, warn, on: n, hold: true });
  c.sfx('choir/wind');
  for (let t = 1; t <= warn + n; t++) {
    if (gone(o)) { h.dead = lane.dead = true; return; }
    if (t < warn) { o.a = Math.cos(a) * 0.35 * t / warn; o.y = y0 - 8 * Math.sin(t / warn * Math.PI / 2); }
    else if (!real) { o.x = h.x; o.y = h.y; }
    if (t === warn) c.sfx('choir/lunge');
    yield;
  }
  if (!real) { o.x = h.x; o.y = h.y; }
  if (c.s.hard > 0.6) souls(c, o.x, o.y, c.s.hard > 0.85 ? 6 : 4, -Math.PI, Math.PI * 2);
  const bx = o.x, by = o.y;
  yield* c.over(40, (u) => { if (gone(o)) return; const e = u * u * (3 - 2 * u); o.x = bx + (x0 - bx) * e; o.y = by + (y0 - by) * e; o.a *= 0.9; });
}
/** the listener: a ghost struck bursts, he himself struck ends it */
function* listen(c: Ctx, ghosts: Ghost[]): Script {
  const s = c.s, since = s.t, done = new Set<Ghost>();
  for (;;) {
    if (s.struckAt >= since) {
      for (const g of ghosts) if (!g.popped) c.burst(g.x, g.y, 14, 'soul');
      c.burst(c.b.x, c.b.y, 20, 'spark'); c.flash(0.5, 'gold'); c.sfx('choir/found'); s.cuts = s.need; return;
    }
    for (const g of ghosts) if (g.popped && !done.has(g)) { done.add(g); souls(c, g.x, g.y, 6, c.r() * 7, Math.PI * 2); c.burst(g.x, g.y, 14, 'soul'); c.sfx('choir/pop'); }
    yield;
  }
}

export const CHOIR: Attack[] = [{
  id: 'choir', name: 'Choir', idea: 'only one of the five shows in the water: strike that one', tone: 'cyan', ref: 'PolterghastBehaviorOverride.cs CloneSplit :1163', rest: 100,
  *run(c) {
    const s = c.s, b = c.b, was = s.hooks.map((k) => k.st);
    const ghosts: Ghost[] = [0, 1, 2, 3].map(() => ({ x: b.x, y: b.y, a: 0, alpha: 0, real: false })), who: Singer[] = [b, ...ghosts];
    let at = mix(c, [0, 1, 2, 3, 4]);
    try {
      /* no chain may point at him while he is five */
      for (const k of s.hooks) k.st = 'cut';
      s.ghosts.push(...ghosts); s.pose('hang'); c.sfx('choir/split'); c.burst(b.x, b.y, 24, 'soul');
      c.go(c.over(30, (u) => { s.dim = u; }));
      /* nobody is found before the five have sat down: a blow at him as he splits was the end of it once */
      b.soft = 0; yield* seat(c, who, at, 44); b.soft = 1; c.go(listen(c, ghosts));
      for (let round = 0; round < 2; round++) {
        if (round) {
          let next = mix(c, [0, 1, 2, 3, 4]); if (next[0] === at[0]) next = next.map((n) => (n + 2) % 5);
          at = next; c.sfx('choir/shift'); yield* seat(c, who, at, 60);
        }
        const turns: ReturnType<Ctx['go']>[] = [];
        for (const o of mix(c, who.filter((q) => !gone(q)))) { turns.push(c.go(lunge(c, o))); yield Math.round(c.d(50, 22)); }
        yield* c.join(...turns);
      }
      const from = ghosts.map((g) => [g.x, g.y]);
      yield* c.over(30, (u) => ghosts.forEach((g, i) => { g.x = from[i][0] + (b.x - from[i][0]) * u; g.y = from[i][1] + (b.y - from[i][1]) * u; if (!g.popped) g.alpha = 1 - u; }));
    } finally {
      b.soft = 1; s.ghosts.length = 0; s.dim = 0; s.hooks.forEach((k, i) => { k.st = was[i]; });
    }
  }
}];
