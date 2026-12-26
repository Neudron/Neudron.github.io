/* Sparks, rings, sound: everything an event (s.ev) asks for. Lane G3. Base version: the updraft only. */
import type { Ev } from '../../exo/types.ts';
import type { View } from './draw.ts';

const TEAL = '#7FE3C4';

export function onEvent(_NEU: any, _e: Ev): void {}
export function drawFx(c: any, v: View): void {
  const s = v.s;
  for (const d of s.drafts) { c.globalAlpha = 0.25; c.fillStyle = TEAL; c.fillRect(d.x - d.w / 2, d.y0, d.w, d.y1 - d.y0); c.globalAlpha = 1; for (let y = d.y1 - (s.t * 4) % 40; y > d.y0; y -= 40) c.fillRect(d.x - 6, y, 12, 2); }
}
export function releaseFx(_NEU: any): void {}
