/* Claw slam, after Infernum's LegSwipes. The sample every other attack is measured against. */
import type { Attack, Script } from '../types.ts';
import { R } from '../types.ts';
import type { Ctx } from '../sim.ts';

const LOW = R.y1 - 14, HIGH = R.y1 - 72, BRIDGE = 178, SPEED = 16;

/** one claw rakes the room from its own wall. Low: jump it, it ends in the stone just past you. High: stay down, it ends in the far wall. `up`: he goes for the bridge, for you are on it */
function* sweep(c: Ctx, i: number, low: boolean, up: boolean, warn: number): Script {
  const k = c.s.hooks[i], dir = k.hx < R.cx ? 1 : -1, x0 = dir > 0 ? R.x0 + 26 : R.x1 - 26, y = up ? BRIDGE : low ? Math.min(LOW, R.y1 - c.s.water + 12) : HIGH;   /* in the flood the low one rides the surface, where you swim */
  const x1 = up ? Math.max(238, Math.min(402, c.p.x + dir * 74)) : low ? Math.max(R.x0 + 60, Math.min(R.x1 - 60, c.p.x + dir * 74)) : dir > 0 ? R.x1 - 8 : R.x0 + 8, len = Math.max(120, Math.abs(x1 - x0)), n = Math.ceil(len / SPEED);
  k.st = 'free'; const kx = k.x, ky = k.y;
  yield* c.over(12, (u) => { k.x = kx + (x0 - kx) * u; k.y = ky + (y - ky) * u; });
  c.hz({ k: 'zone', look: 'lane', x: x0 + dir * len / 2, y, w: len + 26, h: 30, warn, on: 0, hold: true });
  c.hz({ k: 'orb', look: 'claw', hook: i, x: x0, y, r: 13, warn, on: n, hold: true, vx: dir * SPEED });
  c.sfx('claw/wind');
  yield* c.over(warn, (u) => { k.x = x0 - dir * 14 * u * u; k.y = y; });
  c.sfx('claw/sweep'); c.shake(0.2);
  yield n;
  c.stick(i);
}

const onBridge = (c: Ctx): boolean => c.p.y < 205 && Math.abs(c.p.x - R.cx) < 116;
/** the last phase: whatever else he does, now and then a claw goes for you as well. It ends in the stone like any other: cut it */
export function* harry(c: Ctx): Script {
  for (;;) {
    yield Math.round(c.d(260, 170));
    const i = c.claw(c.p.x < R.cx ? R.x1 : R.x0); if (i >= 0) yield* sweep(c, i, true, onBridge(c), c.warn(56));
  }
}

export const SLAM: Attack[] = [{
  id: 'slam', name: 'Claw slam', idea: 'jump the low sweep, stay under the high one, then cut the claw that is stuck', tone: 'red', ref: 'PolterghastBehaviorOverride.cs LegSwipes :523', rest: 90,
  *run(c) {
    const low0 = c.r() < 0.5, seq = c.ph === 0 ? [[low0], [!low0], [true, false]] : c.ph === 1 ? [[true], [false, true], [true, true]] : [[true, false], [true, true], [false, true, true]];
    let first = true;
    for (const hand of seq) {
      const used: number[] = [], side = c.p.x < R.cx ? 1 : -1, up = onBridge(c);   /* the first claw comes from the far wall: you see it cross the room */
      for (let j = 0; j < hand.length; j++) {
        const i = c.claw(side * (j % 2 ? -1 : 1) > 0 ? R.x1 : R.x0); if (i < 0 || used.includes(i)) continue; used.push(i);
        c.go(sweep(c, i, hand[j], up && !j, c.warn(first ? 45 : 32) + j * 26));
      }
      if (!used.length) return;
      first = false; c.go(c.fly(Math.max(150, Math.min(490, c.p.x + side * 130)), 128, 44)); c.s.pose('wind');
      yield 12 + c.warn(45) + (hand.length - 1) * 26 + 34; c.s.pose('hang');
      yield Math.round(c.d(56, 34));
    }
  }
}];
