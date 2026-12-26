/* Carousel, after Infernum's WispCircleCharges: a wheel of wisps turns in the room, he lunges across it and waits in reach. */
import type { Attack, PHz, Script } from '../types.ts';
import { R } from '../types.ts';
import type { Ctx } from '../sim.ts';

const WHEEL = [{ r: 88, n: 10, dir: 1 }, { r: 150, n: 14, dir: -1 }];
/* PAD = a lunge's time on the wheel's clock */
const LUNGE = 11, PAD = 46, REST = 60, LEFT = 96, RIGHT = 544, HIGH = R.y0 + 70;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** he flinches and a claw flies in beside you, into whatever you stand over */
function* flinch(c: Ctx): Script {
  const p = c.p, over = p.y < 192 && Math.abs(p.x - R.cx) < 96 ? 192 : p.y < 272 && (p.x < 144 || p.x > 496) ? 272 : R.y1;
  const x = clamp(p.x + (p.x < R.cx ? 44 : -44), R.x0 + 20, R.x1 - 20), i = c.claw(x);
  if (i < 0) return;
  const k = c.s.hooks[i], x0 = k.x, y0 = k.y; k.st = 'free';
  yield* c.over(12, (u) => { k.x = x0 + (x - x0) * u; k.y = y0 + (over - 10 - y0) * u * u; });
  c.stick(i, 96);
}

function* lunge(c: Ctx, warn: number): Script {
  const b = c.b, sx = c.p.x < R.cx ? RIGHT : LEFT, far = sx === RIGHT ? LEFT : RIGHT;
  /* dive through the hero to the far side; a line that would bury him stops at the floor, just past them */
  const tx = c.p.x, ty = Math.min(c.p.y - 8, 306), k = (ty - HIGH) / Math.max(40, Math.abs(tx - sx));
  const run = Math.abs(far - sx), low = HIGH + k * run, reach = low > 312 ? (312 - HIGH) / k : run;
  const ex = sx + Math.sign(far - sx) * reach, ey = clamp(low, 200, 312);
  const len = Math.hypot(ex - sx, ey - HIGH), a = Math.atan2(ey - HIGH, ex - sx), n = Math.round(len / LUNGE), v = len / n;
  b.soft = 1; c.s.pose('wind'); c.go(c.fly(sx, HIGH, 20));
  c.hz({ k: 'zone', look: 'lane', x: (sx + ex) / 2, y: (HIGH + ey) / 2, a, w: len + 44, h: 44, warn, on: 0, hold: true });
  c.hz({ k: 'orb', look: 'body', boss: true, hold: true, warn, on: n + 1, x: sx, y: HIGH, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 22 });
  c.sfx('carousel/aim');
  yield warn;
  c.s.pose('lunge'); c.sfx('carousel/lunge'); c.shake(0.35);
  yield n + 1;
  c.s.pose('spent');
  c.go(c.fly(b.x, Math.min(b.y, 296), 16));   /* up out of the floor, so all of him can be struck */
  yield Math.max(0, PAD - n - 1) + REST;
}

export const CAROUSEL: Attack[] = [{
  id: 'carousel', name: 'Carousel', idea: 'move with the gaps, bounce off a wisp with a down-swing', tone: 'cyan', ref: 'PolterghastBehaviorOverride.cs WispCircleCharges :612', rest: 90,
  *run(c) {
    const fade = c.warn(50), warns = [c.warn(45), c.warn(36), c.warn(36), c.warn(36)];
    const life = warns.reduce((t, w) => t + w + PAD + REST, 0) - 30;   /* the wheel breathes in during his last rest */
    const drift = c.ph === 2 || c.s.hard > 0.7, turn = c.r() * Math.PI * 2, wheel: PHz[] = [];
    /* px along the circle between the two wisps at a gap's edges. Up to medium the inner wheel teaches alone, the outer one joins with the third lunge */
    const gap = c.d(136, 100), late = c.s.hard > 0.5 ? 0 : warns[0] + warns[1] + 2 * (PAD + REST);
    const spin = (w: typeof WHEEL[0], q: number, at: number): void => {
      const g = gap / w.r, m = w.n / 2;
      for (let h = 0; h < 2; h++) for (let j = 0; j < m; j++) wheel.push(c.hz({
        k: 'orb', look: 'wisp', pop: true, r: 8, ox: R.cx, oy: R.cy, or: w.r, oa: turn + q * 1.3 + h * Math.PI + g / 2 + j * (Math.PI - g) / (m - 1),
        ow: w.dir * c.d(0.75, 1.35) / w.r * (drift && h ? 1.06 : 1), warn: fade, on: life - at, hold: true    /* drift: one half runs faster, so one gap widens as the other closes */
      }));
      c.sfx('carousel/wheel');
    };
    spin(WHEEL[0], 0, 0); if (late) c.go((function* () { yield late; spin(WHEEL[1], 1, late); })()); else spin(WHEEL[1], 1, 0);
    c.go((function* () { yield fade; for (let i = 0; i < 4; i++) { yield* lunge(c, warns[i]); if (i % 2) c.go(flinch(c)); } })());   /* every second lunge costs him a claw, popped wisps or not */
    let flinched = 0;
    for (let t = 0; t < fade + life; t++) {
      const popped = wheel.filter((h) => h.dead && h.t < h.warn + h.on).length;
      if (popped >= flinched + 5) { flinched += 5; c.go(flinch(c)); }
      yield;
    }
    /* in, a held breath, then out along its own spokes: the gaps stay gaps */
    const left = wheel.filter((h) => h.t >= h.warn + h.on);
    for (const h of left) c.hz({ k: 'orb', look: 'wisp', pop: true, r: 8, ox: R.cx, oy: R.cy, or: h.or, oa: h.oa, ow: h.ow, ogr: -1, on: 20 });
    c.sfx('carousel/breathe');
    yield 20;
    for (const h of left) c.hz({ k: 'orb', look: 'wisp', pop: true, r: 8, ox: R.cx, oy: R.cy, or: h.or - 20, oa: h.oa + h.ow * 20, ogr: 3, warn: 20, on: 75, hold: true });
    yield 20;
    c.sfx('carousel/burst'); c.shake(0.4);
    yield 75;
  }
}];
