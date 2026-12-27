/* A bell. Rings on the axe, on a soul shot and when he dashes through it. It swings for 48 ticks and sends out one ring of sound; what it opens or swaps listens to d.open and d.ring. */
import type { Kind } from '../types.ts';

const REST = 20, SWING = 48, RING = 24, SWAY = [18, 11, 6, 2];
/** px its mouth is off the middle, t ticks after the blow: out to one side, then the other, less each time */
export const sway = (t: number): number => { if (t < 0 || t >= SWING) return 0; const q = t / (SWING / 4), n = Math.floor(q); return Math.round(Math.sin((q - n) * Math.PI) * SWAY[n]) * (n & 1 ? -1 : 1); };
/** the organ loft's three are low, middle, high by where they hang */
const NOTE: Record<number, 'bell/low' | 'bell/mid' | 'bell/high'> = { 88: 'bell/low', 94: 'bell/mid', 104: 'bell/high' };
export const bell: Kind = {
  cue: 'z', reach: 0,
  init(e) { e.f = 999; },
  tick(e) { e.f!++; },
  shot(e, d) {
    if (e.f! < REST) return false;
    e.f = 0; e.dir = d.hero().x < (e.x + (e.w || 1) / 2) * 16 ? 1 : -1;
    d.sound(e.swap ? NOTE[e.x] || 'bell/mid' : e.size === 2 ? 'bell/nave' : 'bell/belfry', e);
    d.open(e.opens, e.keep);
    if (e.coins && !d.flag('dgn_rung_' + e.x)) { d.setFlag('dgn_rung_' + e.x); if (!d.P.replaying()) d.NEU.save?.addCoins?.(e.coins); d.NEU.juice?.burst?.((e.x + 0.5) * 16, (e.y + 1) * 16, 6, '#B0A490', 90); }
    d.ring(e);
    return true;
  },
  draw(c, px, py, e, _now, d) {
    const s = e.size || 1, w = 16 * s, h = 14 * s, off = d.reduced() ? 0 : sway(e.f!) * (e.dir || 1), cx = px + w / 2;
    const row = (y: number, half: number, col: string): void => { c.fillStyle = col; const x = Math.round(cx + off * (y + 6) / (h + 6)); c.fillRect(x - half, py + y, half * 2, 1); };
    c.fillStyle = '#4A363A'; c.fillRect(cx - w / 2 - 4, py - 8, w + 8, 4); c.fillStyle = '#706C8C'; c.fillRect(cx - 1, py - 4, 2, 6);
    for (let y = 0; y < h; y++) {
      const u = y / h, half = Math.round((u < 0.15 ? 0.25 + u * 1.6 : u < 0.8 ? 0.49 + (u - 0.15) * 0.3 : 0.69 + (u - 0.8) * 1.55) * w / 2);
      row(y, half + 1, '#07050C'); row(y, half, y > h - 3 ? '#968662' : '#5C5446');
      c.fillStyle = '#7C6E52'; const x = Math.round(cx + off * (y + 6) / (h + 6)); c.fillRect(x - half + 1, py + y, Math.max(1, half >> 1), 1);
    }
    c.fillStyle = '#706C8C'; c.fillRect(Math.round(cx + off * 1.25) - s, py + h, 2 * s, 2 * s);
    if (e.f! < RING && !d.reduced()) circle(c, cx, py + h / 2, 8 + 56 * e.f! / RING, e.f! < RING / 2 ? '#B0A490' : '#766C64');
  }
};
/** a one-px circle, whole px, no allocation */
export function circle(c: any, x: number, y: number, r: number, col: string): void {
  c.fillStyle = col; const R = Math.round(r);
  for (let i = 0, j = R, q = 1 - R; i <= j; i++) {
    c.fillRect(x + i, y - j, 1, 1); c.fillRect(x - i, y - j, 1, 1); c.fillRect(x + i, y + j, 1, 1); c.fillRect(x - i, y + j, 1, 1);
    c.fillRect(x + j, y - i, 1, 1); c.fillRect(x - j, y - i, 1, 1); c.fillRect(x + j, y + i, 1, 1); c.fillRect(x - j, y + i, 1, 1);
    if (q < 0) q += 2 * i + 3; else { q += 2 * (i - j) + 5; j--; }
  }
}
