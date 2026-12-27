/* A candle stand. Touch, axe or soul shot lights it, and it burns for ever (flag dgn_lit_<c>). Its flame is at (x, y), its foot on the floor below.
   Its light is safe: 5 tiles, as far as the flame can see. After the Polterghast is dead all 23 burn. */
import type { Dgn, Kind, Lamp, Live } from '../types.ts';

const T = 16, SAFE = 5 * T, GROW = 18;
function light(e: Live, d: Dgn): boolean {
  if (e.on) return false;
  e.on = true; e.f = d.reduced() ? GROW : 0; d.setFlag('dgn_lit_' + e.c); d.sound('stand/light', e); return true;
}
/** its light, 0 to 1 over 18 ticks, 8% too bright on the way */
export const glow = (f: number): number => { if (f >= GROW) return 1; const u = f / 13; return u < 1 ? 1.08 * u * (2 - u) : 1.08 - 0.08 * (f - 13) / (GROW - 13); };
export const stand: Kind = {
  reach: 8,   /* its arms, not only its foot */
  init(e, d) {
    let y = e.y; while (y < d.NEU.dgnMap.H && !d.P.solid(e.x, y) && d.P.cell(e.x, y) !== '=') y++;
    e.h = y - e.y; e.on = !!e.lit || d.flag('dgn_lit_' + e.c) || d.flag('polt_dead'); e.f = GROW;
    e.lamp ??= { x: e.x, y: e.y, kind: 'stand', r: e.r, z: e.z, c: e.c, lit: true } satisfies Lamp;
  },
  tick(e) { if (e.on && e.f! < GROW) e.f!++; },
  touch(e, d) { light(e, d); },
  target: (e) => !e.on,
  shot: (e, d) => light(e, d),
  lights(e, out) { if (!e.on) return; e.lamp.r = e.r * glow(e.f!); out.push(e.lamp); },
  draw(c, px, py, e, now, d) {
    const h = (e.h || 3) * T, x = px + 8, box = (col: string, a: number, b: number, w: number, k: number): void => { c.fillStyle = col; c.fillRect(x + a, py + b, w, k); };
    box('#07050C', -2, 14, 4, h - 15); box('#706C8C', -1, 14, 2, h - 16); box('#07050C', -9, 13, 18, 3); box('#706C8C', -8, 13, 16, 1); box('#07050C', -7, h - 3, 14, 3); box('#706C8C', -6, h - 3, 12, 1);
    for (let i = -1; i < 2; i++) {
      const top = i ? 7 : 3; box('#07050C', i * 6 - 2, top, 4, 10 - top + 3); box('#B8AC94', i * 6 - 1, top, 2, 10 - top + 3);
      if (!e.on) continue;
      const p = d.reduced() ? 0 : ((now / 133 | 0) + e.x + i + 3) % 3, k = Math.max(2, Math.round(7 * glow(e.f!)));
      box('#C66842', i * 6 - 2 + (p === 1 ? 1 : 0), top - k, 3, k); box('#F6E0B8', i * 6 - 1, top - k + 2 + (p === 2 ? 1 : 0), 1, k - 2);
    }
  }
};
/** world px: is this place in the light of a stand that burns? */
export function litBy(d: Dgn, x: number, y: number): boolean {
  for (const e of d.all('stand')) {
    if (!e.on) continue;
    const fx = (e.x + 0.5) * T, fy = (e.y + 0.5) * T, dx = x - fx, dy = y - fy, r = Math.hypot(dx, dy);
    if (r > SAFE) continue;
    let clear = true; for (let s = 8; s < r && clear; s += 8) clear = !d.stone(fx + dx * s / r, fy + dy * s / r);
    if (clear) return true;
  }
  return false;
}
