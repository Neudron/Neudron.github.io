/* A gate: iron, 4 tiles of it. Opened, it climbs into the stone in 4 ratchets of 7 ticks. A wide one (the lid of the cistern's shaft) goes sideways.
   It stands open from the start when its own flag, the flag it waits for, or the flag of what opened it is set. */
import type { Dgn, Kind, Live } from '../types.ts';

const STEP = 7, TEETH = 4;
const wide = (e: Live): boolean => (e.w || 1) > (e.h || 1);
/** how far it is gone, 0..1: each ratchet jerks up in 4 ticks and rests for 3 */
export const rise = (f: number): number => { const n = Math.min(TEETH, Math.floor(f / STEP)); return n >= TEETH ? 1 : (n + Math.min(1, (f - n * STEP) / 4)) / TEETH; };
function put(e: Live, k: number): void { if (wide(e)) e.x = e.hx + (e.w || 1) * k; else e.y = e.hy - (e.h || 1) * k; }
function opened(e: Live, d: Dgn): boolean {
  if (e.id === 'g9' && d.flag('polt_dead')) return true;
  if (d.flag('dgn_' + e.id) || (typeof e.opens === 'string' && d.flag(e.opens))) return true;
  return !!d.level.entities.some((o: Live) => o.t !== 'gate' && o.flag && (o.opens === e.id || (Array.isArray(o.opens) && o.opens.includes(e.id!))) && d.flag(o.flag));
}
export const gate: Kind = {
  init(e, d) { e.hx ??= e.x; e.hy ??= e.y; e.go = opened(e, d); e.f = e.go ? STEP * TEETH : 0; put(e, rise(e.f)); if (e.go) free(e, d); },
  open(e, d) { if (!e.go) { e.go = true; if (d.reduced()) e.f = STEP * TEETH - 1; } },
  tick(e, d) {
    if (!e.go || e.f! >= STEP * TEETH) return;
    if (e.f! % STEP === 0) d.sound('gate/ratchet', e);
    e.f!++; put(e, rise(e.f!));
    if (e.f! >= STEP * TEETH) free(e, d);
  },
  draw(c, px, py, e) {
    const w = (e.w || 1) * 16, h = (e.h || 1) * 16, cut = Math.round((e.hy - e.y) * 16), cutX = Math.round((e.x - e.hx) * 16);
    if (cut >= h - 6 || cutX >= w - 6) return;   /* its foot stays in the lintel */
    const y = py + cut, H = h - cut, W = w - cutX;
    c.fillStyle = '#07050C'; for (let x = 1; x < W; x += 8) c.fillRect(px + x, y, 6, H);
    c.fillStyle = '#706C8C'; for (let x = 2; x < W; x += 8) c.fillRect(px + x, y, 3, H - 2);
    c.fillStyle = '#453E5E'; for (let q = 6; q < h; q += 16) if (q >= cut) c.fillRect(px, py + q, W, 3);
    c.fillStyle = '#B0A490'; for (let x = 2; x < W; x += 8) c.fillRect(px + x, y + H - 3, 3, 1);
  }
};
/** the tiles it stood in are air for the light too */
function free(e: Live, d: Dgn): void { d.scene.open(e.hx, e.hy, e.hx + (e.w || 1) - 1, e.hy + (e.h || 1) - 1); }
