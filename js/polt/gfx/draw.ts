/* The picture of the fight, over the dungeon's own: the order of the layers and nothing else. c = the plat layer's 2D-like context (it lands in Pixi; c.__pixi is the container). */
import type { Sim } from '../sim.ts';
import { R, type PHz } from '../types.ts';
import { armed, fadeU } from '../hz.ts';
import { drawHall, drawWater, lamps, releaseHall } from './hall.ts';
import { drawBoss, drawHooks, releaseRig } from './rig.ts';
import { drawLegs, drawShroud } from './rig-hooks.ts';
import { drawHazard } from './hazards.ts';
import { drawFx, onEvent, releaseFx } from './fx.ts';
export { lamps, onEvent };

export interface View { NEU: any; s: Sim; ox: number; oy: number; bar: any; names: string[]; tier: number; reduced: boolean; }

/** what has left the room is behind the wall, not over the frame and the health bar. The climb has no walls */
const seen = (h: PHz, s: Sim): boolean => h.k !== 'orb' || s.phase > 2 || (h.x > R.x0 - 2 && h.x < R.x1 + 2 && h.y > R.y0 + 3 && h.y < R.y1 + 4);
/** souls that turn together hang on one thin thread: a petal reads as a petal, a wheel as a wheel, and a gap as a gap */
function links(c: any, s: Sim): void {
  c.fillStyle = '#A8C8F0'; c.globalCompositeOperation = 'lighter';
  for (let i = 1; i < s.hz.length; i++) {
    const a = s.hz[i - 1], b = s.hz[i]; if (!a.or || !b.or || a.ow !== b.ow || a.dead || b.dead || a.t !== b.t || !seen(a, s) || !seen(b, s)) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d > 76 || d < 16) continue;
    c.globalAlpha = a.t < a.warn ? 0.2 : 0.4;
    for (let k = 11; k < d - 9; k += 4) c.fillRect(Math.round(a.x + dx * k / d), Math.round(a.y + dy * k / d), 1, 1);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
export function drawWorld(c: any, _cx: number, _cy: number, v: View): void {
  const s = v.s;
  c.save(); c.translate(v.ox, v.oy);
  drawHall(c, v);
  drawHooks(c, v); drawBoss(c, v); drawWater(c, v);
  c.save(); c.translate(-v.ox, -v.oy); v.NEU.plat.heroFront?.(c); c.restore();   /* over the boss, in the light: lamps() gives him his own */
  c.restore();
}
/** everything a player must read, over the light map: a warning in a dark corner is as red as any other */
export function drawFront(c: any, v: View): void {
  const s = v.s;
  c.save(); c.translate(v.ox, v.oy);
  drawLegs(c, v); drawShroud(c, v);
  links(c, s);
  for (const h of s.hz) if (h.t < h.warn && seen(h, s)) drawHazard(c, h, v);   /* a warning is never under a chain */
  for (const h of s.hz) if (h.t >= h.warn && seen(h, s) && (armed(h) || h.batted || fadeU(h) > 0)) drawHazard(c, h, v);
  drawFx(c, v);
  c.restore();
}
export function drawScreen(c: any, v: View): void {
  const N = v.NEU, P = N.plat.view(), s = v.s, dm = N.danmaku;
  if (c.__pixi && N.poltFx?.drawCardPixi) N.poltFx.drawCardPixi(c.__pixi, (P.w / 2) | 0, 70, { reduced: v.reduced });
  if (s.over || s.phase > 2 || !c.__pixi || !dm?.bossBarPixi) return;
  const hs = N.tphud?.scale ? N.tphud.scale() : 1; c.save(); c.scale(hs / P.scale, hs / P.scale);
  dm.bossBarPixi(c.__pixi, v.bar, { w: Math.round(P.w * P.scale / hs), name: v.names[Math.min(2, s.phase)], hp: s.b.hp, max: s.b.max, ticks: [0.65, 0.35] })   /* no gold bar while he hides: in this fight gold means strike */; c.restore();
}
export function release(NEU: any): void { releaseHall(NEU); releaseRig(NEU); releaseFx(NEU); }
