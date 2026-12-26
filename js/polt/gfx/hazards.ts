/* Every hazard: what is drawn is what hurts. Lane G3. Base version: plain shapes. */
import type { PHz } from '../types.ts';
import { beamW, blastR, fadeU, warnU } from '../hz.ts';
import type { View } from './draw.ts';

const RED = '#E0402E', DIM = '#8E1F22', BONE = '#F6F0E2', GOLD = '#FFD36A', TEAL = '#7FE3C4', INK = '#0B0A12', TAU = Math.PI * 2;

export function drawHazard(c: any, h: PHz, _v: View): void {
  const warn = h.t < h.warn, u = warnU(h), a = warn ? 0.35 + 0.5 * u : fadeU(h), x = Math.round(h.x), y = Math.round(h.y);
  c.globalAlpha = a;
  if (h.k === 'zone') { const l = Math.round(h.x - h.w / 2), t = Math.round(h.y - h.h / 2); c.fillStyle = DIM; c.globalAlpha = a * (warn ? 0.3 : 0.9); c.fillRect(l, t, h.w, h.h); c.globalAlpha = a; c.fillStyle = RED; c.fillRect(l, t, h.w, 2); c.fillRect(l, t + h.h - 2, h.w, 2); c.fillRect(l, t, 2, h.h); c.fillRect(l + h.w - 2, t, 2, h.h); }
  else if (h.k === 'beam') { c.save(); c.translate(x, y); c.rotate(h.a); const w = warn ? 2 : beamW(h); c.fillStyle = RED; c.fillRect(0, -w / 2, h.len, w); if (!warn) { c.fillStyle = BONE; c.fillRect(0, -w / 4, h.len, w / 2); } c.restore(); }
  else if (h.k === 'ring') { c.strokeStyle = warn ? DIM : RED; c.lineWidth = Math.max(2, warn ? 2 : h.w); const g = h.gaps, n = 48; for (let i = 0; i < n; i++) { const m = (i + 0.5) / n * TAU; let gap = false; for (let k = 0; k + 1 < g.length; k += 2) { let d = m - g[k] - h.a; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < g[k + 1]) gap = true; } if (gap) continue; c.beginPath(); c.arc(h.x, h.y, Math.max(1, h.r), i / n * TAU, (i + 1) / n * TAU); c.stroke(); } }
  else if (h.k === 'orb' || h.k === 'blast') {
    if (h.boss || h.hook >= 0) { c.globalAlpha = 1; return; }   /* his body or a claw: drawn as itself */
    const r = h.k === 'blast' ? (warn ? h.r : blastR(h)) : h.r, col = h.bat ? GOLD : h.pop ? TEAL : RED;
    if (warn) { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
    else { c.fillStyle = INK; c.beginPath(); c.arc(x, y, r + 1, 0, TAU); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.fillStyle = BONE; c.beginPath(); c.arc(x, y, r * 0.55, 0, TAU); c.fill(); }
  }
  c.globalAlpha = 1;
}
