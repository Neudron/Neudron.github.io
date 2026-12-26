/* Returning souls, after Infernum's ArcingSouls: every soul flies a shown arc from his core past the hero, then comes home along it. */
import type { Attack, PHz } from '../types.ts';
import { R } from '../types.ts';
import type { Ctx } from '../sim.ts';

const TAU = Math.PI * 2, mod = (a: number): number => ((a % TAU) + TAU) % TAU;
interface Pt { x: number; y: number; }

/** a held soul that flies the circle round o from angle a0 through `sweep` radians, at about `speed` px a tick */
function leg(c: Ctx, o: Pt, rad: number, a0: number, sweep: number, speed: number, warn: number, look: 'soul' | 'bright'): { h: PHz; n: number } {
  const n = Math.max(1, Math.round(Math.abs(sweep) * rad / speed)), curl = sweep / n, v = 2 * rad * Math.sin(Math.abs(curl) / 2);
  const dir = a0 + Math.sign(sweep) * Math.PI / 2 + curl / 2 - curl, bright = look === 'bright';
  const h = c.hz({ k: 'orb', look, x: o.x + Math.cos(a0) * rad, y: o.y + Math.sin(a0) * rad, r: bright ? 10 : 8, warn, on: n, off: 0, hold: true, curl, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, bat: bright, tone: bright ? 'gold' : c.s.tone });
  return { h, n };
}
/** the circle from the core to (x, y): flat = arrives level there, else it dives in from above */
function arc(core: Pt, x: number, y: number, flat: boolean): { o: Pt; rad: number; a0: number; a1: number; sweep: number } {
  const dx = Math.abs(core.x - x) < 4 ? 4 : core.x - x, dy = core.y - y;
  const o = flat ? { x, y: (dx * dx + core.y * core.y - y * y) / (2 * dy) } : { x: x + (dx * dx + dy * dy) / (2 * dx), y };
  const rad = flat ? Math.abs(y - o.y) : Math.abs(o.x - x), a0 = Math.atan2(core.y - o.y, core.x - o.x), a1 = Math.atan2(y - o.y, x - o.x), sign = flat ? Math.sign(dx) : -Math.sign(dx);
  return { o, rad, a0, a1, sweep: sign * mod(sign * (a1 - a0)) };
}
/** out and home again. A dim one dives into the floor and skims home along it (jump it); a bright one comes level to the chest and goes back the way it came */
function soul(c: Ctx, core: Pt, x: number, y: number, speed: number, warn: number, bright: boolean): void {
  const look = bright ? 'bright' : 'soul', d = arc(core, x, y, bright), e = bright ? d : arc(core, x, y, true);
  const out = leg(c, d.o, d.rad, d.a0, d.sweep, speed, warn, look), back = leg(c, e.o, e.rad, e.a1, -e.sweep, c.d(2.7, 3), warn + out.n, look);
  if (bright) c.go(c.over(warn + out.n, () => { if (out.h.batted) back.h.dead = true; }));
}
/** one fan: the gap is beside the hero, so he has to step into it, and the bright one comes to him there */
function volley(c: Ctx, side: number, step: number, warn: number): void {
  const p = c.p, half = c.d(46, 34), n = c.ph > 1 || c.s.hard > 0.7 ? 5 : 4;
  const dir = p.x + step * half < R.x0 + 30 || p.x + step * half > R.x1 - 30 ? -step : step, g = p.x + dir * half;
  const core = { x: R.cx + side * 200, y: 110 }, xs: number[] = [];
  for (let i = 0; xs.length < n - 1 && i < 8; i++) for (const s of [-dir, dir]) { const x = g + s * (half + i * 76); if (x > R.x0 + 10 && x < R.x1 - 10 && xs.length < n - 1) xs.push(x); }
  for (const x of xs) soul(c, core, x, R.y1 - 4, c.d(2.6, 3), warn, false);
  soul(c, core, g, p.ground ? p.y : R.y1 - 10, c.d(2, 2.4), warn, true);
  if (c.ph > 1) soul(c, core, g, p.ground ? p.y : R.y1 - 10, c.d(1.6, 1.9), warn, true);
  c.sfx('soul/loose'); c.burst(core.x, core.y, 10, 'soul');
}

export const SOULS: Attack[] = [{
  id: 'souls', name: 'Returning souls', idea: 'stand between the dotted arcs and knock the bright soul back into him', tone: 'cyan', ref: 'PolterghastBehaviorOverride.cs ArcingSouls :938', rest: 90,
  *run(c) {
    let side = c.p.x < R.cx ? 1 : -1;
    c.s.pose('wind'); yield* c.fly(R.cx + side * 200, 110, 36);
    volley(c, side, 1, c.warn(45));
    yield Math.round(c.d(96, 64));
    volley(c, side, -1, c.warn(40));
    yield c.warn(40) + Math.round(c.d(250, 220));
    side = -side; c.s.pose('lunge'); yield* c.fly(R.cx + side * 200, 110, 36); c.s.pose('wind');
    const w = c.warn(45); volley(c, side, c.p.x < R.cx ? 1 : -1, w);
    yield w + Math.round(c.d(290, 250)); c.s.pose('hang');
  }
}];
