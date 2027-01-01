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
  const pt = { x: 0, y: 0 };
  function plan(s: Sim): BotOut {
    const F = s.F, R = s.dm.soul.R, V = s.dm.SPEED / 60, Vf = s.dm.FOCUS / 60;
    const fb = s.fb, clamp = fb._clampTo ? (x: number, y: number, r: number) => fb._clampTo(x, y, r, pt) : (x: number, y: number, r: number) => fb.clampPoint(x, y, r);
    /* the near future of every hazard, once, shared by all candidates */
    const near: Hz[] = [];
    let hasArc = false;
    for (const h of s.hz) {
      if (h.k === 'orb') { const dx = h.x - F.x, dy = h.y - F.y; if (dx * dx + dy * dy >= 420 * 420) continue; }
      if (h.k === 'arc') hasArc = true;
      near.push(h);
    }
    const sim = near.map(cloneHz), frames: Hz[][] = [], soon: Hz[][] = [];
    let find: ((id: number) => Hz | undefined) | undefined;
    if (hasArc) { const map = new Map(sim.map((h) => [h.id, h])); find = (id: number) => map.get(id); }
    for (let i = 1; i <= LOOK; i++) {
      for (const h of sim) {
        if (h.driven && h.k !== 'body') { h.driven = false; }
        if (h.k !== 'body') stepHz(h, F.x, F.y, find);
      }
      if (i <= SOON) {
        const arr: Hz[] = [];
        for (const h of sim) if (h.rule !== 'any' && armed(h)) arr.push({ ...h });
        soon.push(arr);
      }
      if (i % STEP === 0) {
        const arr: Hz[] = [];
        for (const h of sim) if (h.rule === 'any' && h.k !== 'body' && !h.dead && !h.batted && h.t < h.warn + h.on && (h.t >= h.warn || h.k !== 'orb')) arr.push({ ...h });
        frames.push(arr);
      }
    }
    const worm = s.mechs.thanatos, wormHot = !!(worm.on && worm.touch && Math.abs(worm.z) < 0.4);
    let wormSegs: { x: number; y: number; vx: number; vy: number }[] | null = null;
    if (wormHot) {
      const sv = Math.sqrt(worm.vx * worm.vx + worm.vy * worm.vy);
      wormSegs = worm.segs.map((g: any) => ({ x: g.x, y: g.y, vx: Math.cos(g.a) * sv, vy: Math.sin(g.a) * sv }));
    }
    let best = cur, bs = 1e18;
    /* prefer the middle, then a target in reach */
    let gx = fb.cx, gy = fb.cy + s.rect.AH * 0.12;
    if (s.inv < 20) { let bd = 1e9; for (const t of s.targets()) { const p = clamp(t.x, t.y, 16), d = Math.sqrt((p.x - t.x) ** 2 + (p.y - t.y) ** 2); if (d < t.r + 50) { const fd = Math.sqrt((p.x - F.x) ** 2 + (p.y - F.y) ** 2); if (fd < bd) { bd = fd; gx = p.x; gy = p.y; } } } }
    for (const [ix, iy] of DIRS) for (const mode of ix || iy ? [0, 1, 2] : [0]) {
      if (mode === 2 && (F.dashCd > 0 || s.inv > 0)) continue;
      const l = ix && iy ? Math.SQRT2 : 1, dx0 = ix / l, dy0 = iy / l;
      let x = F.x, y = F.y, cost = mode === 2 ? 60 : 0;
      for (let k = 0, ax = x, ay = y; k < soon.length; k++) {
        const sp = mode === 2 ? 640 / 60 : mode === 1 ? Vf : V, c = clamp(ax + dx0 * sp, ay + dy0 * sp, 7);
        const mx = c.x - ax, my = c.y - ay, moving = mx * mx + my * my > 0.16;   /* pushing into a wall is standing still */
        ax = c.x; ay = c.y;
        if (k + 1 <= s.inv || mode === 2) continue;
        for (const h of soon[k]) if (hurts(h, ax, ay, R + 1, moving)) cost += 4000;
      }
      const movingDir = !!(ix || iy);
      for (let k = 0; k < frames.length; k++) {
        const tick = (k + 1) * STEP, v = mode === 1 ? Vf : V, dashing = mode === 2 && tick <= 8, sp = dashing ? 640 / 60 : v;
        x += dx0 * sp * STEP; y += dy0 * sp * STEP;
        const c = clamp(x, y, 7); x = c.x; y = c.y;
        if (tick <= s.inv || (mode === 2 && tick <= 11)) continue;
        const w = 1 - k / frames.length * 0.55;
        for (const h of frames[k]) {
          if (hurts(h, x, y, R + 1, movingDir)) cost += 4000 * w;
          else if (armed(h) && hurts(h, x, y, R + 13, true)) cost += 170 * w;
          else if (h.t < h.warn) { const t = h.t, r = h.r; h.t = h.warn + 12; if (hurts(h, x, y, R + 8, true)) cost += 60 * w; h.t = t; h.r = r; }
        }
        if (wormHot) {
          const rHeadHit = 34 + R + 4, rHeadNear = 34 + 34;
          const hdx = worm.x + worm.vx * tick - x, hdy = worm.y + worm.vy * tick - y, hd2 = hdx * hdx + hdy * hdy;
          if (hd2 < rHeadHit * rHeadHit) cost += 4000 * w; else if (hd2 < rHeadNear * rHeadNear) cost += 150 * w;
          const rSegHit = 29 + R + 4, rSegNear = 29 + 34;
          for (const g of wormSegs!) {
            if (Math.abs(g.x - x) < 200 && Math.abs(g.y - y) < 200) {
              const sdx = g.x + g.vx * tick - x, sdy = g.y + g.vy * tick - y, sd2 = sdx * sdx + sdy * sdy;
              if (sd2 < rSegHit * rSegHit) cost += 4000 * w; else if (sd2 < rSegNear * rSegNear) cost += 150 * w;
            }
          }
        }
      }
      cost += Math.sqrt((x - gx) ** 2 + (y - gy) ** 2) * 0.35 + (mode === 1 ? 4 : 0) + (skill < 1 ? s.r() * 200 * (1 - skill) : 0);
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
