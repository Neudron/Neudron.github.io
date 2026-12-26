/* Warnings (a pale cyan beam with two bright edges, hot pink at the last, after Infernum's SoulTelegraphLine), rings of souls,
   and the plain shapes (beam, blast, live zone). Lane G3. */
import type { PHz } from '../types.ts';
import { R } from '../types.ts';
import { beamW, blastR, fadeU, warnU } from '../hz.ts';
import * as A from './hz-art.ts';
import type { View } from './draw.ts';

const RED = '#E0402E', DIM = '#B62E28', DARK = '#4E141C', BONE = '#F6F0E2', INK = A.INK, TAU = Math.PI * 2, HOT = 10;
/* the warnings: [the faint fill, the bright edge], first pale cyan, then hot */
const COOL = ['#3FC8E8', '#D4FCFF'], WARM = ['#F0286A', '#FF9ABE'];
const R4 = Math.round;

/** one claw scratch: slanted, thin at both ends, cut as far as `grown` (0..1) */
function scratch(c: any, x: number, top: number, h: number, grown: number, wide: number): void {
  const n = R4(h * grown);
  for (let j = 0; j < n; j += 2) {
    const t = (j + 1) / h, w = 1 + R4(Math.sin(Math.PI * t) * wide);
    c.fillRect(x + R4((h - j) * 0.55 + Math.sin(t * 5 + x) * 0.7), top + j, w, Math.min(2, h - j));
  }
}
/** a beam along w, ht across, from (x0, y0); `up` = the long side is vertical and streaks climb it. Faint, two bright edges */
function beam(c: any, x0: number, y0: number, w: number, ht: number, u: number, hot: boolean, t: number, up = false): void {
  const [fill, edge] = hot ? WARM : COOL, long = up ? ht : w, wide = up ? w : ht, a = c.globalAlpha;
  const bar = (at: number, across: number, len: number, th: number): void => { if (up) c.fillRect(x0 + across, y0 + ht - at - len, th, len); else c.fillRect(x0 + at, y0 + across, len, th); };
  c.globalAlpha = 1; c.fillStyle = INK; bar(0, -1, long, 1); bar(0, wide, long, 1);
  c.globalCompositeOperation = 'lighter'; c.fillStyle = fill;
  c.globalAlpha = hot ? 0.24 : 0.09 + 0.1 * u; bar(0, 0, long, wide);
  c.globalAlpha *= 0.8; const soft = Math.min(5, wide >> 2); bar(0, 0, long, soft); bar(0, wide - soft, long, soft);   /* the light leans on the edges */
  c.fillStyle = edge; c.globalAlpha = 0.2 + 0.3 * u;
  for (let i = 0, n = Math.max(3, long / 36 | 0); i < n; i++) {     /* streaks running along it */
    const len = 8 + (i * 13) % 18, at = (i * 89 + t * (5 + i % 4)) % long, across = 3 + (i * 31) % Math.max(1, wide - 6);
    bar(at, across, Math.min(len, long - at), 1);
  }
  c.globalCompositeOperation = 'source-over'; c.fillStyle = edge; c.globalAlpha = hot ? 1 : 0.75 + 0.25 * u;
  const th = hot || u > 0.45 ? 2 : 1; bar(0, 0, long, th); bar(0, wide - th, long, th);
  c.globalAlpha = a;
}
/** a new path with just this arc. The plat context begins a path where the last one ended, so without the moveTo a stray line joins them */
export function ringOf(c: any, x: number, y: number, r: number, a0: number, a1: number): void { c.beginPath(); c.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r); c.arc(x, y, r, a0, a1); }
/** an arc of an orbit, broken where it leaves the room */
function arc(c: any, h: PHz, r: number, a0: number, a1: number, col: string, wide: number): void {
  c.strokeStyle = col; c.lineWidth = wide; c.beginPath();
  const step = (a1 > a0 ? 7 : -7) / r, n = Math.max(1, Math.ceil((a1 - a0) / step));
  for (let i = 0, pen = false; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n, x = h.ox + Math.cos(a) * r, y = h.oy + Math.sin(a) * r;
    if (x < R.x0 || x > R.x1 || y < R.y0 || y > R.y1) pen = false; else if (pen) c.lineTo(x, y); else { c.moveTo(x, y); pen = true; }
  }
  c.stroke();
}
/** the same beam bent along a claw's swipe: what the circle will pass over, from where it cocks back to where it ends */
export function drawSwipe(c: any, h: PHz, v: View): void {
  const hot = h.warn - h.t <= HOT, [fill, edge] = hot ? WARM : COOL, u = warnU(h), half = h.r, way = Math.sign(h.ow), t = v.reduced ? 0 : h.t;
  const from = h.oa, to = h.oa + h.ow * h.on, sweep = Math.abs(to - from);
  arc(c, h, h.or + half + 0.5, from, to, INK, 1); arc(c, h, h.or - half - 0.5, from, to, INK, 1);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = hot ? 0.2 : 0.05 + 0.09 * u; arc(c, h, h.or, from, to, fill, half * 2);
  c.globalAlpha *= 0.8; arc(c, h, h.or + half - 2.5, from, to, fill, 5); arc(c, h, h.or - half + 2.5, from, to, fill, 5);
  c.globalAlpha = 0.2 + 0.3 * u;
  for (let i = 0; i < 8; i++) {                                     /* streaks running round it, the way the claw will go */
    const at = ((i * 0.618 + t * (0.02 + (i % 3) * 0.006)) % 1) * sweep, len = Math.min(sweep - at, 0.12 + (i % 4) * 0.05), r = h.or - half + 3 + (i * 7) % Math.max(1, half * 2 - 6);
    arc(c, h, r, from + way * at, from + way * (at + len), edge, 1);
  }
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = hot ? 1 : 0.75 + 0.25 * u;
  const th = hot || u > 0.45 ? 2 : 1;
  arc(c, h, h.or + half - th / 2, from, to, edge, th); arc(c, h, h.or - half + th / 2, from, to, edge, th);
  for (const [a, d] of [[from, -way], [to, way]]) {                  /* rounded ends: the claw's own circle */
    const x = h.ox + Math.cos(a) * h.or, y = h.oy + Math.sin(a) * h.or, mid = a + d * Math.PI / 2;
    if (x > R.x0 && x < R.x1 && y > R.y0 && y < R.y1) { c.strokeStyle = edge; c.lineWidth = th; ringOf(c, x, y, half - th / 2, mid - Math.PI / 2, mid + Math.PI / 2); c.stroke(); }
  }
}
/** what a swinging claw leaves in the air: three pink rakes bent along its arc */
export function drawRake(c: any, h: PHz): void {
  const way = Math.sign(h.ow), back = Math.min(h.oa - h.ow * (h.t - h.warn), h.oa - h.ow * 9), len = Math.min(Math.abs(h.oa - back), Math.abs(h.ow) * 9);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    c.globalAlpha = 0.75 - i * 0.17;
    const a0 = h.oa - way * len * i / 4, a1 = h.oa - way * len * (i + 1) / 4;
    for (let k = -1; k <= 1; k++) arc(c, h, h.or + k * 8 * (1 - i * 0.12), a0, a1, k ? '#B81E62' : '#FF5AA0', 4 - i);
  }
  c.globalCompositeOperation = 'source-over';
}
/** a crack in the stone: a jagged line that runs as far as u */
function crack(c: any, x: number, y: number, dx: number, dy: number, len: number, u: number, seed: number): void {
  let px = x, py = y;
  for (let i = 0; i < len * u; i += 3) {
    const j = ((seed + i * 7) % 5) - 2;
    px += dx * 3 + (dy ? j * 0.9 : 0); py += dy * 3 + (dx ? j * 0.6 : 0);
    c.fillRect(R4(px), R4(py), dx ? 3 : 2, dy ? 3 : 2);
  }
}
/** light coming up through the floor (or out of both walls): where he will burst through */
function column(c: any, h: PHz, v: View): void {
  const up = h.h > h.w, u = warnU(h), hot = h.warn - h.t <= HOT, t = v.reduced ? 0 : h.t;
  const w = R4(h.w) - (up ? 2 : 0), ht = R4(h.h) - (up ? 0 : 2), x0 = R4(h.x - w / 2), y0 = R4(h.y - ht / 2);
  if (h.warn <= 3) { c.fillStyle = COOL[1]; c.globalAlpha = 0.65; if (up) { c.fillRect(x0, y0, 1, ht); c.fillRect(x0 + w - 1, y0, 1, ht); } else { c.fillRect(x0, y0, w, 1); c.fillRect(x0, y0 + ht - 1, w, 1); } return; }   /* the line that still follows you: edges only */
  beam(c, x0, y0, w, ht, u, hot, t, up);
  const [fill, edge] = hot ? WARM : COOL;
  if (up) {                                                       /* the floor itself splits: a lit lip and cracks running down into the stone */
    const half = R4((w / 2) * Math.min(1, 0.35 + u)), mid = x0 + (w >> 1), fy = R4(R.y1);
    c.fillStyle = INK; c.fillRect(mid - half, fy, half * 2, 4); c.fillStyle = u > 0.6 ? '#FFFFFF' : edge; c.fillRect(mid - half + 1, fy + 1, half * 2 - 2, 2);
    for (let i = 0; i < 4; i++) { const at = x0 + 5 + R4(i * (w - 12) / 3); c.fillStyle = INK; crack(c, at - 1, fy + 2, 0, 1, 10 + (i % 2) * 7, u, i * 3 + 1); c.fillStyle = fill; crack(c, at, fy + 3, 0, 1, 10 + (i % 2) * 7, u, i * 3 + 1); }
  } else for (let i = 0; i < 4; i++) {
    const at = R4(3 + i * (ht - 8) / 3), len = 18 + (i % 2) * 16;
    c.fillStyle = u > 0.5 ? edge : fill; crack(c, x0 + 1, y0 + at, 1, 0, len, u, i * 3 + 1); crack(c, x0 + w - 4, y0 + at, -1, 0, len, u, i * 5 + 2);
  }
}
/** where a drop will land */
function spot(c: any, h: PHz): void {
  const u = warnU(h), hot = h.warn - h.t <= HOT, x = R4(h.x), y = R4(h.y + h.h / 2);
  c.fillStyle = hot ? WARM[1] : COOL[1];
  c.fillRect(x - 10, y - 6, 2, 6); c.fillRect(x + 8, y - 6, 2, 6); c.fillRect(x - 8, y - 2, 4, 2); c.fillRect(x + 4, y - 2, 4, 2);
  const n = 1 + R4(u * 6); c.fillRect(x - n, y - 1, n * 2, 1);
  c.globalCompositeOperation = 'lighter'; c.fillStyle = hot ? WARM[0] : COOL[0]; const a = c.globalAlpha;
  c.globalAlpha = a * (0.15 + 0.3 * u); c.fillRect(x - n, y - 14, n * 2, 13); c.fillRect(x - (n >> 1), y - 24, n, 10);   /* light standing up off the mark */
  c.globalAlpha = a; c.globalCompositeOperation = 'source-over';
}
/** the claw as it lands on a marked strip: three bone rakes per step, red at the edges */
function rake(c: any, x0: number, y0: number, w: number, h: number): void {
  c.fillStyle = RED; c.fillRect(x0, y0, w, 1); c.fillRect(x0, y0 + h - 1, w, 1);
  for (let pass = 0; pass < 3; pass++) {
    c.fillStyle = pass === 0 ? INK : pass === 1 ? RED : BONE;
    for (let x = 4; x < w - h * 0.6 - 8; x += 26) for (let k = 0; k < 3; k++) scratch(c, x0 + x + k * 7 + (pass === 2 ? 1 : 0), y0 + 2 + (pass === 2 ? 3 : 0), h - 4 - (pass === 2 ? 6 : 0), 1, pass === 0 ? 4 : pass === 1 ? 2 : 0);
  }
}
/** the red water of the climb: everything from its torn lip down */
function tide(c: any, h: PHz, v: View): void {
  const w = R4(h.w), x0 = R4(h.x - w / 2), y0 = R4(h.y - h.h / 2), t = v.reduced ? 0 : h.id;
  c.globalAlpha = 0.66; c.fillStyle = DARK; c.fillRect(x0, y0 + 2, w, R4(h.h) - 2); c.globalAlpha = 1;
  const wave = (x: number): number => R4(Math.sin((x + v.s.t * (v.reduced ? 0 : 2)) / 17) * 1.4 + Math.sin((x - v.s.t) / 7) * 0.8);
  for (let x = 0; x < w; x += 6) { const j = wave(x), n = Math.min(6, w - x); c.fillStyle = INK; c.fillRect(x0 + x, y0 + j - 1, n, 1); c.fillStyle = RED; c.fillRect(x0 + x, y0 + j, n, 3); c.fillStyle = DIM; c.fillRect(x0 + x, y0 + j + 3, n, 4); }
  c.fillStyle = BONE; for (let x = (v.reduced || !t ? 0 : (v.s.t >> 1)) % 46; x < w - 10; x += 46) c.fillRect(x0 + x, y0 + wave(x) , 9, 1);
}
export function drawZone(c: any, h: PHz, v: View): void {
  const warn = h.t < h.warn, water = h.look === 'lane' && h.w >= 200 && h.h >= 100;
  c.globalAlpha = warn ? 0.92 + 0.08 * warnU(h) : fadeU(h);
  if (water) { if (!warn) tide(c, h, v); return; }                  /* its preview is for the bot: the water itself is the warning */
  if (warn && h.look === 'column') return column(c, h, v);
  if (warn && h.look === 'drop') return spot(c, h);
  /* a lane runs along its long side: a level one stops at the walls, a turned or upright one is drawn turned */
  const up = Math.abs(h.a) < 0.001 && h.h > h.w, a = up ? Math.PI / 2 : h.a, turned = Math.abs(a) > 0.001;
  let w = R4(up ? h.h : h.w), ht = R4(up ? h.w : h.h), x0 = -R4(w / 2), y0 = -R4(ht / 2);
  if (turned) {                                                     /* stop at the walls: a long one must not run over the frame */
    const dx = Math.cos(a), dy = Math.sin(a), px = R4(h.x), py = R4(h.y);
    let lo = x0, hi = x0 + w;
    for (const [p, d, min, max] of [[px, dx, R.x0, R.x1], [py, dy, R.y0, R.y1]]) if (Math.abs(d) > 1e-3) { const s = (min - p) / d, e = (max - p) / d; lo = Math.max(lo, Math.min(s, e)); hi = Math.min(hi, Math.max(s, e)); }
    x0 = R4(lo); w = R4(hi - lo); if (w < 2) return;
    c.save(); c.translate(px, py); c.rotate(a);
  } else { const l = Math.max(R.x0, R4(h.x - w / 2)), r = Math.min(R.x1, R4(h.x + w / 2)); x0 = l; w = r - l; y0 += R4(h.y); }
  if (warn) beam(c, x0, y0 + 1, w, ht - 2, warnU(h), h.warn - h.t <= HOT, v.reduced ? 0 : h.t);
  else rake(c, x0, y0, w, ht);
  if (turned) c.restore();
}

/* ── the ring: a band of joined souls with gaps ── */
const span: number[] = [], cut: number[] = [];   /* scratch: the solid arcs, and the gaps' starts and ends */
/** the solid arcs as [from, to, from, to, ...]: everything but the gaps */
function arcs(h: PHz): number[] {
  span.length = 0; cut.length = 0;
  for (let i = 0; i + 1 < h.gaps.length; i += 2) {                  /* insert each gap in order of its start */
    const half = h.gaps[i + 1], a = ((h.gaps[i] + h.a - half) % TAU + TAU) % TAU;
    let k = cut.length; cut.push(0, 0);
    for (; k > 0 && cut[k - 2] > a; k -= 2) { cut[k] = cut[k - 2]; cut[k + 1] = cut[k - 1]; }
    cut[k] = a; cut[k + 1] = a + half * 2;
  }
  if (!cut.length) { span.push(0, TAU); return span; }
  for (let i = 0; i < cut.length; i += 2) { const from = cut[i + 1], to = i + 2 < cut.length ? cut[i + 2] : cut[0] + TAU; if (to > from) span.push(from, to); }
  return span;
}
let shaft = false;   /* the climb: no ceiling to stop at, the shaft's own walls */
const inside = (x: number, y: number): boolean => shaft ? x > 181 && x < 459 && y < R.y1 : x > R.x0 + 5 && x < R.x1 - 5 && y > R.y0 + 6 && y < R.y1 - 5;
/** stroke the solid arcs at radius r, only where the room is */
function band(c: any, h: PHz, s: number[], r: number, col: string, wide: number, dash = 0): void {
  if (r < 2) return;
  c.strokeStyle = col; c.lineWidth = wide; c.beginPath();
  const step = 7 / r;
  for (let i = 0; i < s.length; i += 2) {
    let pen = false, n = 0;
    for (let a = s[i]; ; a += step, n++) {
      const q = Math.min(a, s[i + 1]), x = h.x + Math.cos(q) * r, y = h.y + Math.sin(q) * r;
      if (!inside(x, y) || (dash && n % 3 === 2)) pen = false;
      else if (pen) c.lineTo(x, y); else { c.moveTo(x, y); pen = true; }
      if (a >= s[i + 1]) break;
    }
  }
  c.stroke();
}
/** an angle as one of the baked turns, the chin pointing along it */
const turnAt = (a: number): number => ((Math.round((a / TAU - 0.25) * A.TURNS) % A.TURNS) + A.TURNS) % A.TURNS;
/** a soul standing in the band at angle a, looking the way the ring travels */
function bead(c: any, h: PHz, a: number, hue: number, col = ''): void {
  const x = h.x + Math.cos(a) * h.r, y = h.y + Math.sin(a) * h.r; if (!inside(x, y)) return;
  const cv = A.small(hue, turnAt(h.gr < 0 ? a + Math.PI : a), col), half = cv.width >> 1;
  c.drawImage(cv, R4(x) - half, R4(y) - half);
}
/** a bone bar across the band at angle q */
function cap(c: any, h: PHz, q: number): void {
  const cx = Math.cos(q), cy = Math.sin(q), in_ = h.r - h.w / 2, out = h.r + h.w / 2; if (!inside(h.x + cx * h.r, h.y + cy * h.r)) return;
  c.moveTo(h.x + cx * in_, h.y + cy * in_); c.lineTo(h.x + cx * out, h.y + cy * out);
}
export function drawRing(c: any, h: PHz, v: View): void {
  shaft = v.s.phase > 2;
  const warn = h.t < h.warn, r = h.r, half = h.w / 2, s = arcs(h);
  const pad = 6 / Math.max(8, r);
  if (warn) {
    const hot = h.warn - h.t <= HOT, [fill, edge] = hot ? WARM : COOL, u = warnU(h);
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.13 + 0.2 * u; band(c, h, s, r, fill, h.w);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.65 + 0.35 * u;
    band(c, h, s, r + half - 0.5, edge, 1); band(c, h, s, r - half + 0.5, edge, 1);
    for (let i = 0; i < s.length; i += 2) if (s.length > 2 || s[1] - s[0] < TAU) { bead(c, h, s[i] + pad, 2, edge); bead(c, h, s[i + 1] - pad, 2, edge); }
    /* it starts outside the picture or right at him: a thin copy half way shows the whole ring, its gap where it will be by then */
    const at = 172, n = Math.abs(at - r) / Math.max(0.1, Math.abs(h.gr));
    if (h.gr && n > 20 && n < h.on && !shaft) {
      const q = { ...h, r: at, a: h.a + h.va * n, x: h.x, y: h.y } as PHz, g = arcs(q); c.globalAlpha = 0.85;
      band(c, q, g, at, edge, 2, 1);
      for (let i = 0; i < g.length; i += 2) { bead(c, q, g[i] + 6 / at, 2, edge); bead(c, q, g[i + 1] - 6 / at, 2, edge); }
    }
    return;
  }
  const a = fadeU(h); c.globalAlpha = a;
  band(c, h, s, r, INK, h.w + 2); band(c, h, s, r, '#38185A', h.w); band(c, h, s, r, '#1C0E36', h.w - 6);
  for (let i = 0; i < s.length; i += 2) {
    const from = s[i] + pad, to = s[i + 1] - pad, whole = s[i + 1] - s[i] >= TAU, n = Math.max(1, R4((to - from) * r / 12));
    for (let k = whole ? 0 : 1; k < n; k++) bead(c, h, from + (to - from) * k / n, k & 1 ? A.CYAN : A.PURPLE);
    if (!whole) {                                                   /* the edges of the gap: a white soul and a bone cap across the band */
      bead(c, h, from, 2); bead(c, h, to, 2);
      c.strokeStyle = BONE; c.lineWidth = 2; c.beginPath();
      cap(c, h, s[i] + 1 / r); cap(c, h, s[i + 1] - 1 / r);
      c.stroke();
    }
  }
}

export function drawBeam(c: any, h: PHz, v: View): void {
  const warn = h.t < h.warn;
  c.globalAlpha = warn ? 1 : fadeU(h);
  c.save(); c.translate(R4(h.x), R4(h.y)); c.rotate(h.a);
  if (warn) beam(c, 0, -R4(h.w / 2), R4(h.len), R4(h.w), warnU(h), h.warn - h.t <= HOT, v.reduced ? 0 : h.t);
  else { const w = R4(beamW(h)), lay = (col: string, k: number): void => { c.fillStyle = col; const n = Math.max(1, R4(w * k)); c.fillRect(0, -(n >> 1), h.len, n); }; c.fillStyle = INK; c.fillRect(0, -(w >> 1) - 1, h.len, w + 2); lay('#E8308C', 1); lay('#FF9AD0', 0.66); lay('#FFFFFF', 0.33); }
  c.restore();
}
function disc(c: any, x: number, y: number, r: number, col: string): void { if (r < 1) return; c.fillStyle = col; ringOf(c, x, y, r, 0, TAU); c.fill(); }
export function drawBlast(c: any, h: PHz): void {
  const x = R4(h.x), y = R4(h.y);
  if (h.t < h.warn) {
    const [fill, edge] = h.warn - h.t <= HOT ? WARM : COOL, u = warnU(h);
    c.globalAlpha = 0.45 + 0.55 * u; c.strokeStyle = edge; c.lineWidth = 1;
    ringOf(c, x, y, h.r - 0.5, 0, TAU); c.stroke();
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.1 + 0.15 * u; disc(c, x, y, h.r, fill); disc(c, x, y, 2 + h.r * 0.5 * u, fill);
    c.globalCompositeOperation = 'source-over'; return;
  }
  const r = blastR(h); c.globalAlpha = fadeU(h);
  disc(c, x, y, r + 1, INK); disc(c, x, y, r, '#E8308C'); disc(c, x, y, r * 0.78, '#FF6ABA'); disc(c, x, y, r * 0.52, '#FFC2E4'); disc(c, x, y, r * 0.3, '#FFFFFF');
}
