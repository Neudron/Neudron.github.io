/* Every hazard: what is drawn is what hurts. Lane G3.
   warning = hollow, dim, thin; live = a whole bright thing; fading. Marks on stone are hz-marks.ts, sprites hz-art.ts.
   Souls, streaks and vortices after Infernum Mode's ArcingSoul, EctoplasmShot and GhostlyVortex (MIT). */
import type { PHz } from '../types.ts';
import { fadeU, warnU } from '../hz.ts';
import * as A from './hz-art.ts';
import { drawBeam, drawBlast, drawRake, drawRing, drawSwipe, drawZone, ringOf } from './hz-marks.ts';
import { dots } from './hz-path.ts';
import type { View } from './draw.ts';

const TAU = Math.PI * 2, HOT = 10;
const PALE = '#A8E4F0', PINK = '#FF5A8A', GOLD = '#FFD36A';
const put = (c: any, cv: A.Cv | null, x: number, y: number): void => { if (!cv) return; const h = cv.width >> 1; c.drawImage(cv, Math.round(x) - h, Math.round(y) - h); };
const dir16 = (vx: number, vy: number): number => (Math.round(Math.atan2(vy, vx) / TAU * 16) + 16) % 16;
/** a mask leads with its chin; a slow one stands upright */
const turnOf = (h: PHz): number => Math.hypot(h.vx, h.vy) < 1.2 || h.or ? 0 : (Math.round((Math.atan2(h.vy, h.vx) / TAU - 0.25) * A.TURNS) + A.TURNS * 2) % A.TURNS;
/** as Infernum picks them: the arcing ones are cyan, the rest take turns; the face by id */
const hueOf = (h: PHz, v: View): number => h.bat || h.look === 'bright' ? A.GOLD : (v.s.act === 'souls' && h.look === 'soul') || (h.id >> 1) & 1 ? A.CYAN : A.PURPLE;

const spot = { x: 0, y: 0 };
/** where it was k ticks ago, from its own data: circle, curve or fall */
function back(h: PHz, k: number): void {
  if (h.or) { const a = h.oa - h.ow * k, r = h.or - h.ogr * k; spot.x = h.ox + Math.cos(a) * r; spot.y = h.oy + Math.sin(a) * r; return; }
  if (h.curl) {
    const c = Math.cos(h.curl), s = -Math.sin(h.curl);
    let x = h.x, y = h.y, vx = h.vx, vy = h.vy;
    for (let i = 0; i < k; i++) { x -= vx; y -= vy; const t = vx * c - vy * s; vy = vx * s + vy * c; vx = t; }
    spot.x = x; spot.y = y; return;
  }
  if (h.drag !== 1) {                                              /* one that gathers speed: undo the gathering step by step */
    let x = h.x, y = h.y, vx = h.vx, vy = h.vy;
    const grown = !h.max || Math.hypot(vx, vy) < h.max - 0.01 ? h.drag : 1;
    for (let i = 0; i < k; i++) { x -= vx; y -= vy; vx /= grown; vy /= grown; }
    spot.x = x; spot.y = y; return;
  }
  spot.x = h.x - h.vx * k; spot.y = h.y - h.vy * k + h.ay * k * k / 2;
}
const speed = (h: PHz): number => h.or ? Math.abs(h.ow) * h.or : Math.hypot(h.vx, h.vy);
/** after-images along the real path, additive and fading, oldest first: light, not something that hurts */
function trail(c: any, h: PHz, cv: A.Cv | null, a: number, n: number, gap: number, peak: number): void {
  const sp = speed(h); if (sp < 0.5 || !cv) return;
  const step = Math.min(10, Math.max(1, Math.round(gap / sp))), age = h.batted ? n * step : h.t - h.warn;
  c.globalCompositeOperation = 'lighter';
  for (let i = n; i > 0; i--) {
    if (i * step > age) continue;
    back(h, i * step); c.globalAlpha = a * peak * (n - i + 1) / (n + 1); put(c, cv, spot.x, spot.y);
  }
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = a;
}

/** his dash and his claw are drawn by the rig (and his ghosts too): here only the rakes they leave and the edge that cuts */
function rush(c: any, h: PHz): void {
  /* a swiping claw has no speed of its own: it goes along its circle */
  const vx = h.or ? -Math.sin(h.oa) * h.ow * h.or : h.vx, vy = h.or ? Math.cos(h.oa) * h.ow * h.or : h.vy;
  if (Math.hypot(vx, vy) < 1) return;
  const d = dir16(vx, vy);
  if (h.or) drawRake(c, h);
  else if (h.hook >= 0) put(c, A.tear(d), h.x, h.y);
  c.globalAlpha = 1; put(c, A.crescent(Math.round(h.r), d), h.x, h.y);
}

/** the hollow shape of what is coming, a ghost of it gathering inside, and the way it will fly */
function coming(c: any, h: PHz, v: View): void {
  const u = warnU(h), hot = h.warn - h.t <= HOT, gold = h.bat || h.look === 'bright', col = gold ? GOLD : hot ? PINK : PALE;
  if (h.look === 'vortex') {                                        /* the small whirl fading in where it is shed: it leaves slowly, so it needs no path */
    const a = Math.min(1, 0.45 + 0.7 * u);
    c.globalAlpha = a; put(c, A.vortex(Math.round(h.r), v.reduced ? 0 : (h.t >> 1) % 6), h.x, h.y);
    c.strokeStyle = col; c.lineWidth = 1;                             /* and its reach, so the gap between two can be read */
    for (let i = 0; i < 4; i++) { ringOf(c, h.x, h.y, h.r + 1.5, i * TAU / 4 + 0.25, (i + 1) * TAU / 4 - 0.25); c.stroke(); }
    return;
  }
  c.globalAlpha = 0.75 + 0.25 * u;
  dots(c, h, gold, hot);
  const turn = turnOf(h), large = h.id & 1;
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.3 * u;
  put(c, h.look === 'wisp' ? A.wisp(hueOf(h, v), 0) : A.mask(large, hueOf(h, v), 0, turn), h.x, h.y);
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.75 + 0.25 * u;
  put(c, h.look === 'wisp' ? A.wispOutline(col, hot) : A.maskOutline(large, turn, col, hot || gold), h.x, h.y);
}

function orb(c: any, h: PHz, v: View, warn: boolean): void {
  if (h.boss || h.hook >= 0 || h.look === 'body' || h.look === 'claw') { if (warn && h.or) drawSwipe(c, h, v); else if (!warn && h.t < h.warn + h.on) rush(c, h); return; }
  if (warn) { if (h.look !== 'drop') coming(c, h, v); return; }     /* a drop's warning is the mark on the floor */
  const r = Math.round(h.r), a = h.batted ? 1 : fadeU(h); c.globalAlpha = a;
  const f = v.reduced ? 0 : (Math.floor(h.t / 5) + h.id) % 4;
  if (h.look === 'vortex') {
    const cv = A.vortex(r, v.reduced ? 0 : h.t % 6);
    trail(c, h, cv, a, 5, 9, 0.7); put(c, cv, h.x, h.y); return;
  }
  if (h.look === 'drop') {
    const d = dir16(h.vx, h.vy), sp = Math.hypot(h.vx, h.vy);
    if (sp > 0.3) {
      const step = Math.max(1, Math.round(5 / sp)), age = h.t - h.warn;
      c.globalCompositeOperation = 'lighter';
      for (let i = 7; i > 0; i--) { if (i * step > age) continue; back(h, i * step); c.globalAlpha = a * (1 - (i / 8) ** 2) * 0.85; put(c, A.wake(r, d, i), spot.x, spot.y); }
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = a;
    }
    put(c, A.streak(r, d, h.bat), h.x, h.y); return;
  }
  if (h.look === 'wisp') { const cv = A.wisp(hueOf(h, v), f); trail(c, h, cv, a, 4, 7, 0.45); put(c, cv, h.x, h.y); return; }
  const cv = A.mask(h.id & 1, hueOf(h, v), f, turnOf(h));
  trail(c, h, cv, a, h.batted ? 6 : v.s.hz.length > 40 ? 3 : 5, h.batted ? 10 : 9, 0.5);   /* a full room: fewer images, or 60 fps goes */
  put(c, cv, h.x, h.y);
}

export function drawHazard(c: any, h: PHz, v: View): void {
  if (h.look === 'dark') return;                                    /* felt, not drawn: the shroud is its picture */
  const warn = h.t < h.warn;
  if (h.k === 'orb') orb(c, h, v, warn);
  else if (h.k === 'zone') drawZone(c, h, v);
  else if (h.k === 'ring') drawRing(c, h, v);
  else if (h.k === 'beam') drawBeam(c, h, v);
  else if (h.k === 'blast') drawBlast(c, h);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
