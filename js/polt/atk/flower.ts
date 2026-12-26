/* Flower, after Infernum's SpiritPetal: a bud grows five curved arms of souls that turn, stop, turn back and drop. */
import type { Attack, Script } from '../types.ts';
import { R } from '../types.ts';
import type { Ctx } from '../sim.ts';

const X = R.cx, Y = 150, DEG = Math.PI / 180;

export const FLOWER: Attack[] = [{
  id: 'flower', name: 'Flower', idea: 'keep pace with a gap between the petals, then turn back with them', tone: 'cyan', ref: 'PolterghastBehaviorOverride.cs SpiritPetal :994', rest: 60,
  *run(c: Ctx): Script {
    const s = c.s, b = c.b;
    s.pose('wind'); yield* c.fly(X, Y, 30); s.pose('bud'); b.soft = 0;
    const dir = c.p.x < X ? -1 : 1, w = dir * 0.35 * DEG * c.d(0.86, 1.16), a0 = Math.atan2(c.p.y - Y, c.p.x - X) + 36 * DEG;
    /* [souls, first radius, spacing, way]. Wider than 30 px apart so the arm reaches the corners; the inner layer keeps a 46 px clear band so the two never close on anyone */
    const layers = c.ph === 2 || s.hard > 0.7 ? [[6, 130, 36, 1], [2, 40, 28, -1]] : [[8, 52, 37, 1]];
    const souls: { r: number; a: number; way: number }[] = [];
    for (const [n, r0, step, way] of layers) for (let arm = 0; arm < 5; arm++) for (let k = 0; k < n; k++) souls.push({ r: r0 + step * k, a: a0 + arm * 72 * DEG + dir * way * 0.3 * Math.sin(Math.PI * k / n), way });
    const petals = (speed: number, warn: number, on: number): void => { for (const q of souls) c.hz({ k: 'orb', look: 'soul', ox: X, oy: Y, or: q.r, oa: q.a, ow: speed * q.way, r: 8, warn, on, hold: true }); };
    const turned = (speed: number, n: number): void => { for (const q of souls) q.a += speed * q.way * n; };

    const warn = c.warn(50); petals(w, warn, 200); c.sfx('flower/bloom');
    yield warn + 200; turned(w, 199);
    /* the breath in: they stand still, harmless and brightening, with the way back already in the data */
    const hold = c.warn(30), back = -w * 1.2;
    petals(back, hold, 150); c.sfx('flower/breath'); c.ring(X, Y, 110); c.flash(0.2, 'cyan');
    yield hold; c.sfx('flower/turn'); c.shake(0.2);
    yield 150; turned(back, 149);
    for (const q of souls) { const cos = Math.cos(q.a), sin = Math.sin(q.a); c.hz({ k: 'orb', look: 'soul', x: X + cos * q.r, y: Y + sin * q.r, vx: cos * 1.4, vy: sin * 1.4, ay: 0.08, r: 8, on: 0, off: 36 }); }
    b.soft = 1; c.sfx('flower/open'); c.burst(X, Y, 14, 'soul');
    const i = c.claw(c.p.x);
    if (i >= 0) {
      const k = s.hooks[i], x0 = k.x, y0 = k.y, x1 = c.p.x < X ? 248 : 392; k.st = 'free';
      yield* c.over(14, (u) => { k.x = x0 + (x1 - x0) * u; k.y = y0 + (188 - y0) * u * u; });
      c.stick(i, 136);
    } else yield 14;
    yield 136; s.pose('hang');
  }
}];
