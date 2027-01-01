/* The autopilot: reads hazards as data and looks half a second ahead. It proves an attack can be dodged, and it plays the video. */
import type { Hz, Input } from './types.ts';
import { armed, cloneHz, hurts, stepHz } from './hz.ts';
import type { Sim } from './sim.ts';

const DIRS: [number, number][] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export interface BotOut extends Input { z: boolean; }

export function makeBot(skill = 1) {
  let cur: BotOut = { z: false }, hold = 0, zT = 0;
  /* SOON: a colour (move/still) is obeyed at the last moment, so it only binds the next few ticks, each one checked */
  const LOOK = 42, STEP = 3, SOON = 4;
  function plan(s: Sim): BotOut {
    const F = s.F, R = s.dm.soul.R, V = s.dm.SPEED / 60, Vf = s.dm.FOCUS / 60;
    /* the near future of every hazard, once, shared by all candidates */
    const near: Hz[] = s.hz.filter((h) => h.k !== 'orb' || Math.hypot(h.x - F.x, h.y - F.y) < 420), sim = near.map(cloneHz), frames: Hz[][] = [], soon: Hz[][] = [];
    const map = new Map(sim.map((h) => [h.id, h])), find = (id: number) => map.get(id);
    for (let i = 1; i <= LOOK; i++) {
      for (const h of sim) {
        if (h.driven && h.k !== 'body') { h.driven = false; }
        if (h.k !== 'body') stepHz(h, F.x, F.y, find);
      }
      if (i <= SOON) soon.push(sim.filter((h) => h.rule !== 'any').map((h) => ({ ...h })));
      if (i % STEP === 0) frames.push(sim.filter((h) => h.rule === 'any').map((h) => ({ ...h })));
    }
    const worm = s.mechs.thanatos;
    let best = cur, bs = 1e18;
    /* prefer the middle, then a target in reach */
    let gx = s.fb.cx, gy = s.fb.cy + s.rect.AH * 0.12;
    if (s.inv < 20) { let bd = 1e9; for (const t of s.targets()) { const p = s.fb.clampPoint(t.x, t.y, 16), d = Math.hypot(p.x - t.x, p.y - t.y); if (d < t.r + 50 && Math.hypot(p.x - F.x, p.y - F.y) < bd) { bd = Math.hypot(p.x - F.x, p.y - F.y); gx = p.x; gy = p.y; } } }
    for (const [ix, iy] of DIRS) for (const mode of ix || iy ? [0, 1, 2] : [0]) {
      if (mode === 2 && (F.dashCd > 0 || s.inv > 0)) continue;
      const l = Math.hypot(ix, iy) || 1; let x = F.x, y = F.y, cost = mode === 2 ? 60 : 0;
      for (let k = 0, ax = x, ay = y; k < soon.length; k++) {
        const sp = mode === 2 ? 640 / 60 : mode === 1 ? Vf : V, c = s.fb.clampPoint(ax + ix / l * sp, ay + iy / l * sp, 7);
        const moving = Math.hypot(c.x - ax, c.y - ay) > 0.4;   /* pushing into a wall is standing still */
        ax = c.x; ay = c.y;
        if (k + 1 <= s.inv || mode === 2) continue;
        for (const h of soon[k]) if (hurts(h, ax, ay, R + 1, moving)) cost += 4000;
      }
      for (let k = 0; k < frames.length && cost < bs; k++) {   /* cost only grows: a plan already worse than the best is done */
        const tick = (k + 1) * STEP, v = mode === 1 ? Vf : V, dashing = mode === 2 && tick <= 8, sp = dashing ? 640 / 60 : v;
        x += ix / l * sp * STEP; y += iy / l * sp * STEP;
        const c = s.fb.clampPoint(x, y, 7); x = c.x; y = c.y;
        if (tick <= s.inv || (mode === 2 && tick <= 11)) continue;
        const w = 1 - k / frames.length * 0.55;
        for (const h of frames[k]) {
          if (h.k === 'body') continue;
          if (hurts(h, x, y, R + 1, !!(ix || iy))) cost += 4000 * w;
          else if (armed(h) && h.rule === 'any' && hurts(h, x, y, R + 13, true)) cost += 170 * w;
          else if (h.t < h.warn && h.k !== 'orb') { const t = h.t, r = h.r; h.t = h.warn + 12; if (hurts(h, x, y, R + 8, true)) cost += 60 * w; h.t = t; h.r = r; }
        }
        if (worm.on && worm.touch && Math.abs(worm.z) < 0.4) {
          const near1 = (a: number, b: number, vx: number, vy: number, r: number) => { const d = Math.hypot(a + vx * tick - x, b + vy * tick - y); if (d < r + R + 4) cost += 4000 * w; else if (d < r + 34) cost += 150 * w; };
          near1(worm.x, worm.y, worm.vx, worm.vy, 34);
          const sv = Math.hypot(worm.vx, worm.vy);
          for (const g of worm.segs) if (Math.abs(g.x - x) < 200 && Math.abs(g.y - y) < 200) near1(g.x, g.y, Math.cos(g.a) * sv, Math.sin(g.a) * sv, 29);
        }
      }
      cost += Math.hypot(x - gx, y - gy) * 0.35 + (mode === 1 ? 4 : 0) + (skill < 1 ? s.r() * 200 * (1 - skill) : 0);
      if (cost < bs) { bs = cost; best = { right: ix > 0, left: ix < 0, down: iy > 0, up: iy < 0, focus: mode === 1, dash: mode === 2, z: false }; }
    }
    return best;
  }
  return function (s: Sim): BotOut {
    if (hold-- <= 0) { cur = plan(s); hold = 2; } else cur = { ...cur, dash: false };
    /* Z: tap in reach, hold for the shot otherwise */
    const T = s.targets(), F = s.F, close = T.some((t) => Math.hypot(t.x - F.x, t.y - F.y) <= 54 + t.r);
    zT = zT > 0 ? zT - 1 : close ? 19 : T.length ? 74 : 0;
    cur.z = close ? zT > 15 : zT > 40;
    return cur;
  };
}
/** feed the bot's Z into the kit's own key handling */
export function press(s: Sim, was: boolean, now: boolean): void {
  if (s.hp <= s.maxHp - 2 && !s.kit.cooldowns().heal && !s.dead) { s.kit.keydown('c'); s.kit.keydown('z'); if (s.kit.stripOpen) s.kit.keydown('c'); }   /* the free heal, as a player would */
  if (now && !was) s.kit.keydown('z'); if (!now && was) s.kit.keyup('z');
}
