/* The desperation, after Infernum's DesperationAttack: he has no body left. His dark closes round you: four arms of vortices, rings, then bursts of souls, faster and faster. */
import type { Script } from '../types.ts';
import { R } from '../types.ts';
import type { Ctx } from '../sim.ts';
import { whirl } from './whirl.ts';

const TAU = Math.PI * 2, HALF = 27.5 * Math.PI / 180, Y = 226;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function* despair(c: Ctx): Script {
  const s = c.s, b = c.b;
  s.clear(); b.soft = b.open = 0; b.vx = b.vy = 0; for (const k of s.hooks) { k.st = 'cut'; k.t = 0; }
  s.pose('dying'); c.sfx('phase/3'); c.flash(0.8, 'cyan'); c.shake(1); c.wave();
  s.emit('cue', { s: 'heart', n: s.tier > 0.46 ? 1 : 2 });
  for (let i = 0; i < 60; i++) { b.alpha = 1 - i / 60; if (i % 6 === 0) c.burst(b.x + c.r.range(-20, 20), b.y, 3, 'skull', -Math.PI / 2); yield; }
  b.alpha = 0; s.pose('gone');

  /* the circle: it does not move, and outside it everything hurts */
  const x = clamp(c.p.x, 210, 430), r = c.d(200, 180), wall = c.hz({ k: 'ring', look: 'dark', x, y: Y, r: r + 214, w: 400, warn: 84, on: 1e6 });
  const dark = s.shroud = { x, y: Y, r: 420, a: 0 }; c.sfx('desp/close');
  yield* c.over(70, (u) => { const e = 1 - (1 - u) ** 3; dark.a = Math.min(1, u * 2); dark.r = 420 + (r - 420) * e; });
  yield 24;

  /* four arms of vortices, from the rim inward */
  const gap = Math.round(c.d(38, 32)), spin = c.r() < 0.5 ? -1 : 1, off = c.r() * TAU, arms = s.hard < 0.4 ? 3 : 4;
  for (let t = 0; t < 270; t += gap) {
    for (let i = 0; i < arms; i++) { const a = off + i * TAU / arms + spin * t / 270 * Math.PI * 1.6; whirl(c, x + Math.cos(a) * (r - 8), Y + Math.sin(a) * (r - 8), a + Math.PI, 46, 1.3, c.d(2.3, 3), 130); }
    c.sfx('vortex/shoot'); yield gap;
  }
  yield 70;

  s.act = 'despair rings';
  /* his rings, quicker than before: the gap is always low, where feet can reach it */
  for (let i = 0, side = c.p.x < x ? -1 : 1; i < 3; i++, side = -side) {
    const n = Math.round(c.d(88, 72)), warn = Math.max(32, c.warn(40));
    c.hz({ k: 'ring', look: 'ring', x, y: Y, r: r - 6, gr: -(r - 34) / n, w: 12, gaps: [side > 0 ? 0.5 : Math.PI - 0.5, HALF], va: side * 0.003, warn, on: n, hold: true });
    c.sfx('rings/in'); yield warn + n + 4;   /* time to cross to the other gap */
  }
  yield 30;

  s.act = 'despair bursts';
  /* bursts of souls down a shown line, at a rising pace */
  for (let i = 0, n = Math.round(c.d(8, 13)), wait = 34; i < n; i++, wait = Math.max(c.d(22, 15), wait - 1.6)) {
    const from = Math.PI / 2 + (c.r() < 0.5 ? -1 : 1) * c.r.range(0.5, 1.5), tx = c.p.x + c.r.range(-36, 36), ty = c.p.y + c.r.range(-20, 20), warn = c.warn(38);
    const dx = -Math.cos(from), dy = -Math.sin(from), x0 = tx - dx * 330, y0 = ty - dy * 330;
    c.hz({ k: 'zone', look: 'lane', x: tx, y: ty, a: Math.atan2(dy, dx), w: 900, h: 26, warn, on: 0, hold: true });
    for (let j = 0; j < 6; j++) c.hz({ k: 'orb', look: 'soul', x: x0 - dx * j * 30, y: y0 - dy * j * 30, r: 8, warn, on: 64, hold: true, vx: dx * 13, vy: dy * 13, cull: 900 });
    c.sfx('desp/beam'); c.go((function* () { yield warn; c.sfx('desp/burst'); c.shake(0.3); })());
    yield Math.round(wait);
  }
  yield c.warn(38) + 40;

  /* it falls in on itself, and lets go */
  wall.dead = true; s.clear();
  yield* c.over(26, (u) => { dark.r = r * (1 - u * 0.86); });
  c.wave(x, Y); c.flash(1, 'cyan'); c.shake(1); c.sfx('roar'); c.burst(x, Y, 40, 'soul');
  yield* c.over(24, (u) => { dark.r = r * 0.14 + 700 * u * u; dark.a = 1 - u; });
  s.shroud = null; b.x = R.cx; b.y = 110;
}
