/* Him: body, claws, chains, ghosts. Lane G2. Base version: his sprite at half size and dotted chains. */
import type { View } from './draw.ts';

const BONE = '#F6F0E2', GOLD = '#FFD36A', TAU = Math.PI * 2;

function body(c: any, v: View, x: number, y: number, a: number, alpha: number, flip = 1): void {
  const N = v.NEU, ph = Math.min(2, v.s.phase), fr = v.reduced ? 0 : Math.floor(v.s.t / 7) % 4;
  if (alpha > 0.02 && c.__pixi && N.sheetDrawPixi) N.sheetDrawPixi(c.__pixi, 'polter', Math.round(x), Math.round(y), { scale: 0.5 * flip, rot: a, frame: ph * 4 + fr, alpha, glowKeys: ['polterG1', 'polterG2'], now: 0 });
}
function chain(c: any, x0: number, y0: number, x1: number, y1: number, hot: boolean): void {
  const sag = Math.max(0, 40 - Math.hypot(x1 - x0, y1 - y0) * 0.08), n = 14; c.fillStyle = hot ? GOLD : '#5E7F92';
  for (let i = 1; i < n; i++) { const u = i / n; c.fillRect(Math.round(x0 + (x1 - x0) * u) - 1, Math.round(y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag) - 1, 3, 3); }
}
export function drawHooks(c: any, v: View): void {
  const s = v.s, b = s.b, N = v.NEU;
  for (const k of s.hooks) if (k.st !== 'cut') {
    chain(c, b.x, b.y, k.x, k.y, k.st === 'stuck');
    if (c.__pixi && N.sheetDrawPixi) N.sheetDrawPixi(c.__pixi, 'hook', Math.round(k.x), Math.round(k.y), { scale: 0.5, frame: k.st === 'hold' ? 1 : 0, rot: k.st === 'hold' ? 0 : Math.atan2(k.y - b.y, k.x - b.x) + Math.PI / 2, now: 0 });
    if (k.st === 'stuck') { c.strokeStyle = GOLD; c.lineWidth = 2; c.beginPath(); c.arc(k.x, k.y, 15 + Math.sin(s.t / 4) * 2, 0, TAU); c.stroke(); }
  }
}
export function drawBoss(c: any, v: View): void {
  const s = v.s, b = s.b;
  for (const g of s.ghosts) body(c, v, g.x, g.y, g.a, g.alpha);
  body(c, v, b.x, b.y, b.pose === 'fallen' ? Math.PI * 0.5 : b.a, b.alpha);
  if (b.open > 0) { c.strokeStyle = GOLD; c.lineWidth = 2; c.beginPath(); c.arc(b.x, b.y, 44, 0, TAU * b.open / 180); c.stroke(); }
  if (b.hurt > 0.4) { c.globalAlpha = b.hurt * 0.5; c.fillStyle = BONE; c.beginPath(); c.arc(b.x, b.y, 26, 0, TAU); c.fill(); c.globalAlpha = 1; }
}
/** drop what this file holds in Pixi */
export function releaseRig(_NEU: any): void {}
