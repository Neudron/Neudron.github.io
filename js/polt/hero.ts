/* What the fight does to the hero and his room, on the Celeste kernel. The game and the bots share it. */
import { R } from './types.ts';
import type { Sim } from './sim.ts';

/** the flood and the ledges, before the kernel steps. ox, oy = the room's origin in kernel px */
export function roomTo(cel: any, s: Sim, ox = 0, oy = 0): void {
  for (const e of cel.ents) {
    if (e.t === 'water' && e.polt) { e.h = Math.round(s.water / 2); e.y = oy + R.y1 / 2 - e.h; }
    else if (e.t === 'jumpThru' && e.x >= ox && e.x < ox + R.w / 2 && e.y >= oy && e.y < oy + R.h / 2) { const x = (e.x - ox) * 2; e.coll = s.ledges[x < 200 ? 0 : x > 440 ? 1 : 2]; }
  }
}
/** throws, pushes and the dash that comes back, after the tick. Speeds are world px a second; the kernel's are half */
export function pushHero(cel: any, s: Sim): void {
  const p = cel.player, o: any = {}; let any = false;
  if (s.lift) { o.sy = -s.lift / 2; o.free = true; o.jumpOff = true; any = true; }
  if (s.push.x || s.push.y) { o.sx = p.sx + s.push.x / 2; o.sy = (o.sy ?? p.sy) + s.push.y / 2; any = true; }
  if (s.dash && p.dashes < 1) { o.dashes = 1; any = true; }
  if (any) cel.put(o); s.lift = 0; s.dash = false;
}
