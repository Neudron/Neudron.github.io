/* Every hazard: what is drawn is what hurts. Lane G3.
   warning = hollow, dim, thin; live = a bone core inside a dark rim; fading. Marks on stone are hz-marks.ts, sprites hz-art.ts. */
import type { PHz } from '../types.ts';
import { R } from '../types.ts';
import { fadeU, warnU } from '../hz.ts';
import * as A from './hz-art.ts';
import { drawBeam, drawBlast, drawRing, drawZone } from './hz-marks.ts';
import { dots } from './hz-path.ts';
import type { View } from './draw.ts';

const TAU = Math.PI * 2, HOT = 10;
const put = (c: any, cv: A.Cv, x: number, y: number): void => { const h = cv.width >> 1; c.drawImage(cv, Math.round(x) - h, Math.round(y) - h); };
const dir16 = (vx: number, vy: number): number => (Math.round(Math.atan2(vy, vx) / TAU * 16) + 16) % 16;

/** the trail of a flying skull, walked back along its own curve: broken and dim, so it never reads as what hurts */
function tail(c: any, h: PHz, pal: number, a: number): void {
  const sp = h.or ? Math.abs(h.ow) * h.or : Math.hypot(h.vx, h.vy); if (sp < 0.5) return;
  const r = Math.round(h.r), head = h.or ? 0 : Math.atan2(h.vy, h.vx), n = h.batted ? 8 : 4;
  for (let i = n; i > 0; i--) {
    const d = r + i * (h.batted ? 6 : 4) - 5, k = d / sp;
    let x: number, y: number;
    if (h.or) { const oa = h.oa - h.ow * k; x = h.ox + Math.cos(oa) * h.or; y = h.oy + Math.sin(oa) * h.or; }
    else { const back = head - h.curl * k / 2; x = h.x - Math.cos(back) * d; y = h.y - Math.sin(back) * d; }
    c.globalAlpha = a * (1 - (i - 1) / n * 0.65);
    put(c, A.tail(Math.max(1, Math.round(r * 0.6 * (1 - (i - 1) / (n + 0.5)))), pal), x, y);
  }
  c.globalAlpha = a;
}
/** his dash and his claw are drawn by the rig: here only what they leave behind and the edge that cuts */
function rush(c: any, h: PHz, v: View): void {
  const sp = Math.hypot(h.vx, h.vy); if (sp < 1) return;
  const r = Math.round(h.r), d = dir16(h.vx, h.vy), ux = h.vx / sp, uy = h.vy / sp, gone = Math.min(1, (h.t - h.warn) / 4);
  if (h.hook >= 0) put(c, A.tear(d), h.x, h.y);
  else if (c.__pixi && v.NEU.sheetDrawPixi) {                /* afterimages of himself, fainter the older they are */
    const s = v.s, frame = Math.min(2, s.phase) * 4;
    for (let i = 3; i > 0; i--) v.NEU.sheetDrawPixi(c.__pixi, 'polter', Math.round(h.x - ux * i * 22), Math.round(h.y - uy * i * 22), { scale: 0.5, rot: s.b.a, frame, alpha: gone * (0.42 - i * 0.11), now: 0 });
  }
  c.globalAlpha = 1; put(c, A.crescent(r, d), h.x, h.y);
}

function orb(c: any, h: PHz, v: View, warn: boolean): void {
  if (h.boss || h.hook >= 0 || h.look === 'body' || h.look === 'claw') { if (!warn && h.t < h.warn + h.on) rush(c, h, v); return; }
  const r = Math.round(h.r), pal = h.bat || h.look === 'bright' ? A.GOLD : A.RED, f = v.reduced ? 0 : ((h.t >> 3) + h.id) % 3;
  if (warn) {
    if (h.look === 'drop') return;                                 /* the floor marks are its warning */
    const u = warnU(h), hot = u > 0.55 || h.warn - h.t <= HOT;   /* dim at first, red once it is close */
    c.globalAlpha = 0.9 + 0.1 * u;
    dots(c, h, pal);
    put(c, h.look === 'wisp' ? A.wispOutline(r, hot) : h.look === 'vortex' ? A.vortexOutline(r, hot) : A.outline(r, pal, hot), h.x, h.y);
    return;
  }
  const a = h.batted ? 1 : fadeU(h); c.globalAlpha = a;
  if (h.look === 'wisp') { tail(c, h, A.RED, a); put(c, A.wisp(r, v.reduced ? 0 : ((h.t >> 3) + h.id) % 4), h.x, h.y); return; }
  if (h.look === 'vortex') { put(c, A.vortex(r, v.reduced ? 0 : (h.t >> 2) % 4), h.x, h.y); return; }
  if (h.look === 'drop') { if (h.vy > 0.5) { c.globalAlpha = a * 0.6; put(c, A.tail(2, A.RED), h.x - h.vx * 7, h.y - h.vy * 4 - r); c.globalAlpha = a; } put(c, A.drop(r), h.x, h.y); return; }
  tail(c, h, pal, a);
  put(c, A.soul(r, pal, f), h.x, h.y);
}

export function drawHazard(c: any, h: PHz, v: View): void {
  const warn = h.t < h.warn;
  if (h.k === 'orb') orb(c, h, v, warn);
  else if (h.k === 'zone') drawZone(c, h, v);
  else if (h.k === 'ring') drawRing(c, h, v);
  else if (h.k === 'beam') drawBeam(c, h);
  else if (h.k === 'blast') drawBlast(c, h);
  c.globalAlpha = 1;
}
