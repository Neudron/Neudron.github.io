/* The picture of the fight, over the dungeon's own: the order of the layers and nothing else. c = the plat layer's 2D-like context (it lands in Pixi; c.__pixi is the container). */
import type { Sim } from '../sim.ts';
import { armed, fadeU } from '../hz.ts';
import { drawHall, drawWater, lamps, releaseHall } from './hall.ts';
import { drawBoss, drawHooks, releaseRig } from './rig.ts';
import { drawHazard } from './hazards.ts';
import { drawFx, onEvent, releaseFx } from './fx.ts';
export { lamps, onEvent };

export interface View { NEU: any; s: Sim; ox: number; oy: number; bar: any; names: string[]; tier: number; reduced: boolean; }

export function drawWorld(c: any, _cx: number, _cy: number, v: View): void {
  const s = v.s;
  c.save(); c.translate(v.ox, v.oy);
  drawHall(c, v);
  for (const h of s.hz) if (h.t < h.warn) drawHazard(c, h, v);
  drawHooks(c, v); drawBoss(c, v); drawWater(c, v);
  for (const h of s.hz) if (h.t >= h.warn && (armed(h) || h.batted || fadeU(h) > 0)) drawHazard(c, h, v);
  drawFx(c, v);
  c.restore();
}
export function drawScreen(c: any, v: View): void {
  const N = v.NEU, P = N.plat.view(), s = v.s, dm = N.danmaku;
  if (c.__pixi && N.poltFx?.drawCardPixi) N.poltFx.drawCardPixi(c.__pixi, (P.w / 2) | 0, 70, { reduced: v.reduced });
  if (s.over || !c.__pixi || !dm?.bossBarPixi) return;
  const hs = N.tphud?.scale ? N.tphud.scale() : 1; c.save(); c.scale(hs / P.scale, hs / P.scale);
  dm.bossBarPixi(c.__pixi, v.bar, { w: Math.round(P.w * P.scale / hs), name: v.names[Math.min(2, s.phase)], hp: s.b.hp, max: s.b.max, ticks: [0.65, 0.35], invuln: s.b.soft <= 0 }); c.restore();
}
export function release(NEU: any): void { releaseHall(NEU); releaseRig(NEU); releaseFx(NEU); }
