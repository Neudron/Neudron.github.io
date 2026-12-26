/* The crypt hall behind the fight, the flood, the grille, the ledges that break, the light. Lane G1. Base version: flat water and bars. */
import { R } from '../types.ts';
import type { View } from './draw.ts';

const INK = '#0B0A12';

/** behind him and the hazards */
export function drawHall(c: any, _v: View): void {
  for (let i = 0; i < 4; i++) { c.fillStyle = '#4C4A5E'; c.fillRect(16, 272 + i * 16, 16, 16); c.fillStyle = INK; for (let k = 2; k < 16; k += 5) c.fillRect(16 + k, 272 + i * 16, 2, 16); }   /* the grille across the mouth */
}
/** over him, under the hazards */
export function drawWater(c: any, v: View): void {
  const s = v.s; if (s.water <= 0) return;
  const y = Math.round(R.y1 - s.water), w = R.x1 - R.x0; c.globalAlpha = 0.45; c.fillStyle = s.red ? '#4A1420' : '#1D3A44'; c.fillRect(R.x0, y, w, R.y1 - y); c.globalAlpha = 0.8; c.fillStyle = s.red ? '#C05A72' : '#8FC6C0'; c.fillRect(R.x0, y, w, 1); c.globalAlpha = 1;
}
/** the dungeon's light map: x, y in tiles, radius factor */
export function lamps(list: number[], v: View): void {
  const X = v.ox / 16, Y = v.oy / 16, b = v.s.b;
  for (let y = 4; y < 22; y += 6) for (let x = 5; x < 40; x += 6) list.push(X + x, Y + y, 1.1);
  list.push(X + b.x / 16, Y + b.y / 16, 1.5 * b.alpha);
}
export function releaseHall(_NEU: any): void {}
