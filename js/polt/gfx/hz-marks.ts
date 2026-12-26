/* Warnings scratched on the stone, rings of joined souls, and the plain shapes (beam, blast, live zone). Lane G3. */
import type { PHz } from '../types.ts';
import { R } from '../types.ts';
import { beamW, blastR, fadeU, warnU } from '../hz.ts';
import * as A from './hz-art.ts';
import type { View } from './draw.ts';

const FLARE = '#FF4E3E', RED = '#E0402E', EDGE = '#E0402E', DIM = '#B62E28', DARK = '#4E141C', BONE = '#F6F0E2', TEAL = '#7FE3C4', DEEP = '#2F6E6C', INK = A.INK, TAU = Math.PI * 2, HOT = 10;
const R4 = Math.round;

/** dashes from (x, y) for len px; the dash grows toward a solid line as the warning runs out */
function dashes(c: any, x: number, y: number, len: number, u: number, flat: boolean, th = 1): void {
  const on = 5 + R4(u * 6);
  for (let i = 0; i < len; i += 12) { const n = Math.min(on, len - i); if (flat) c.fillRect(x + i, y, n, th); else c.fillRect(x, y + i, th, n); }
}
/** one claw scratch: slanted, thin at both ends, cut as far as `grown` (0..1) */
function scratch(c: any, x: number, top: number, h: number, grown: number, wide: number): void {
  const n = R4(h * grown);
  for (let j = 0; j < n; j += 2) {
    const t = (j + 1) / h, w = 1 + R4(Math.sin(Math.PI * t) * wide);
    c.fillRect(x + R4((h - j) * 0.55 + Math.sin(t * 5 + x) * 0.7), top + j, w, Math.min(2, h - j));
  }
}
/** the lane something will rush down: hollow, a dim red edge, scratches that deepen. Never a filled box */
function lane(c: any, x0: number, y0: number, w: number, h: number, u: number, hot: boolean, wine: boolean): void {
  const edge = wine ? FLARE : EDGE, live = wine ? FLARE : RED;          /* the red room of the last phase swallows the dim reds */
  c.fillStyle = INK; c.fillRect(x0, y0 - 1, w, 1); c.fillRect(x0, y0 + h, w, 1);
  c.fillStyle = hot ? live : edge;
  dashes(c, x0, y0, w, u, true, hot ? 2 : 1); dashes(c, x0, y0 + h - (hot ? 2 : 1), w, u, true, hot ? 2 : 1);
  for (let i = 0; i < 2; i++) {                                     /* corner brackets */
    const x = i ? x0 + w - 2 : x0;
    c.fillRect(x, y0, 2, 7); c.fillRect(x, y0 + h - 7, 2, 7); c.fillRect(i ? x - 5 : x + 2, y0, 5, 2); c.fillRect(i ? x - 5 : x + 2, y0 + h - 2, 5, 2);
  }
  const sh = h - 10, step = 62, n = Math.max(1, Math.floor((w - 16) / step)), pad = (w - (n - 1) * step - sh * 0.55 - 16) / 2;
  const grown = Math.min(1, 0.25 + u * 0.95), wide = u < 0.45 ? 0 : u < 0.8 ? 1 : 2;
  for (let pass = 0; pass < 2; pass++) {                            /* the dark of the groove, then its red floor */
    c.fillStyle = pass ? (hot ? live : u > 0.45 ? edge : wine ? EDGE : DIM) : INK;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) scratch(c, R4(x0 + pad + i * step + k * 8) + (pass ? 0 : 1), y0 + 5 + (pass ? 0 : 1) + (k === 1 ? 0 : 2), sh - (k === 1 ? 0 : 4), grown, wide);
  }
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
  c.fillStyle = hot ? RED : DIM;
  if (up) { dashes(c, x0, y0, ht, u, false, 2); dashes(c, x0 + w - 2, y0, ht, u, false, 2); }
  else { dashes(c, x0, y0, w, u, true, 2); dashes(c, x0, y0 + ht - 2, w, u, true, 2); }
  if (h.warn <= 3) return;                                          /* the line that still follows you: edges only */
  const span = up ? w : ht, long = up ? ht : w;
  for (let i = 0; i < 5; i++) {                                     /* rays climbing out of the cracks */
    const at = 6 + i * (span - 12) / 4, reach = long * (up ? 1 : 0.5) * u * (i % 2 ? 0.62 : 1);
    for (let d = (t * 2 + i * 17) % 22; d < reach; d += 22) {
      const n = Math.min(12, reach - d), head = d + n > reach - 10;
      c.fillStyle = head || hot ? TEAL : DEEP;
      if (up) c.fillRect(R4(x0 + at) - 1, R4(y0 + ht - d - n), i === 2 ? 3 : 2, R4(n));
      else { c.fillRect(R4(x0 + d), R4(y0 + at) - 1, R4(n), 2); c.fillRect(R4(x0 + w - d - n), R4(y0 + at) - 1, R4(n), 2); }
    }
  }
  if (up) {                                                       /* the floor itself splits: a lit lip and cracks running down into the stone */
    const half = R4((w / 2) * Math.min(1, 0.35 + u)), mid = x0 + (w >> 1), fy = R4(R.y1);
    c.fillStyle = INK; c.fillRect(mid - half, fy, half * 2, 4); c.fillStyle = u > 0.6 ? BONE : TEAL; c.fillRect(mid - half + 1, fy + 1, half * 2 - 2, 2);
    for (let i = 0; i < 4; i++) { const at = x0 + 5 + R4(i * (w - 12) / 3); c.fillStyle = INK; crack(c, at - 1, fy + 2, 0, 1, 10 + (i % 2) * 7, u, i * 3 + 1); c.fillStyle = TEAL; crack(c, at, fy + 3, 0, 1, 10 + (i % 2) * 7, u, i * 3 + 1); }
  } else for (let i = 0; i < 4; i++) {
    const at = R4(3 + i * (span - 8) / 3), len = 18 + (i % 2) * 16;
    c.fillStyle = u > 0.5 ? TEAL : DEEP; crack(c, x0 + 1, y0 + at, 1, 0, len, u, i * 3 + 1); crack(c, x0 + w - 4, y0 + at, -1, 0, len, u, i * 5 + 2);
  }
  c.fillStyle = hot ? RED : DIM;
  if (up) { c.fillRect(x0, y0 + ht - 2, 6, 2); c.fillRect(x0 + w - 6, y0 + ht - 2, 6, 2); } else { c.fillRect(x0, y0, 2, ht); c.fillRect(x0 + w - 2, y0, 2, ht); }
}
/** where a drop will land */
function spot(c: any, h: PHz): void {
  const u = warnU(h), hot = h.warn - h.t <= HOT, x = R4(h.x), y = R4(h.y + h.h / 2);
  c.fillStyle = hot ? RED : DIM;
  c.fillRect(x - 9, y - 5, 2, 5); c.fillRect(x + 7, y - 5, 2, 5); c.fillRect(x - 7, y - 2, 4, 2); c.fillRect(x + 3, y - 2, 4, 2);
  const n = 1 + R4(u * 5); c.fillRect(x - n, y - 1, n * 2, 1);
  if (u > 0.55) { c.fillRect(x - 3, y - 10, 2, 2); c.fillRect(x + 1, y - 10, 2, 2); c.fillRect(x - 1, y - 8, 2, 2); }   /* an arrow down at it */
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
  if (turned) { c.save(); c.translate(R4(h.x), R4(h.y)); c.rotate(a); }
  else { const l = Math.max(R.x0, R4(h.x - w / 2)), r = Math.min(R.x1, R4(h.x + w / 2)); x0 = l; w = r - l; y0 += R4(h.y); }
  if (warn) lane(c, x0, y0 + 1, w, ht - 2, warnU(h), h.warn - h.t <= HOT, v.s.red > 0.5);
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
function bead(c: any, h: PHz, a: number, cv: A.Cv): void { const x = h.x + Math.cos(a) * h.r, y = h.y + Math.sin(a) * h.r; if (inside(x, y)) c.drawImage(cv, R4(x) - (cv.width >> 1), R4(y) - (cv.width >> 1)); }
/** a bone bar across the band at angle q */
function cap(c: any, h: PHz, q: number): void {
  const cx = Math.cos(q), cy = Math.sin(q), in_ = h.r - h.w / 2, out = h.r + h.w / 2; if (!inside(h.x + cx * h.r, h.y + cy * h.r)) return;
  c.moveTo(h.x + cx * in_, h.y + cy * in_); c.lineTo(h.x + cx * out, h.y + cy * out);
}
export function drawRing(c: any, h: PHz, v: View): void {
  shaft = v.s.phase > 2;
  const warn = h.t < h.warn, r = h.r, half = h.w / 2, s = arcs(h), br = Math.max(4, Math.floor(half)), f = v.reduced ? 0 : (h.t >> 3) % 3;
  const pad = br / Math.max(8, r);
  if (warn) {
    const hot = h.warn - h.t <= HOT; c.globalAlpha = 0.45 + 0.55 * warnU(h);
    band(c, h, s, r + half - 0.5, hot ? RED : DIM, 1, 1); band(c, h, s, r - half + 0.5, hot ? RED : DIM, 1, 1);
    for (let i = 0; i < s.length; i += 2) if (s.length > 2 || s[1] - s[0] < TAU) { bead(c, h, s[i] + pad, A.outline(br, A.END, hot)); bead(c, h, s[i + 1] - pad, A.outline(br, A.END, hot)); }
    /* it starts outside the picture or right at him: a thin copy half way shows the whole ring, its gap where it will be by then */
    const at = 172, n = Math.abs(at - r) / Math.max(0.1, Math.abs(h.gr));
    if (h.gr && n > 20 && n < h.on && !shaft) {
      const q = { ...h, r: at, a: h.a + h.va * n, x: h.x, y: h.y } as PHz, g = arcs(q); c.globalAlpha = 0.85;
      band(c, q, g, at, hot ? RED : DIM, 2, 1);
      for (let i = 0; i < g.length; i += 2) { bead(c, q, g[i] + br / at, A.outline(br, A.END, true)); bead(c, q, g[i + 1] - br / at, A.outline(br, A.END, true)); }
    }
    return;
  }
  c.globalAlpha = fadeU(h);
  band(c, h, s, r, INK, h.w + 2); band(c, h, s, r, DIM, h.w); band(c, h, s, r, RED, h.w - 3); band(c, h, s, r, '#173B48', h.w - 6);
  for (let i = 0; i < s.length; i += 2) {
    const from = s[i] + pad, to = s[i + 1] - pad, whole = s[i + 1] - s[i] >= TAU, n = Math.max(1, R4((to - from) * r / 17));
    for (let k = whole ? 0 : 1; k < n; k++) bead(c, h, from + (to - from) * k / n, A.soul(br, A.RED, (f + k) % 3));
    if (!whole) {                                                   /* the edges of the gap: a brighter soul and a bone cap across the band */
      bead(c, h, from, A.soul(br, A.END, f)); bead(c, h, to, A.soul(br, A.END, f));
      c.strokeStyle = BONE; c.lineWidth = 2; c.beginPath();
      cap(c, h, s[i] + 1 / r); cap(c, h, s[i + 1] - 1 / r);
      c.stroke();
    }
  }
}

export function drawBeam(c: any, h: PHz): void {
  const warn = h.t < h.warn;
  c.globalAlpha = warn ? 0.5 + 0.5 * warnU(h) : fadeU(h);
  c.save(); c.translate(R4(h.x), R4(h.y)); c.rotate(h.a);
  if (warn) { c.fillStyle = h.warn - h.t <= HOT ? RED : DIM; dashes(c, 0, -R4(h.w / 2), R4(h.len), warnU(h), true); dashes(c, 0, R4(h.w / 2) - 1, R4(h.len), warnU(h), true); }
  else { const w = R4(beamW(h)); c.fillStyle = INK; c.fillRect(0, -R4(w / 2) - 1, h.len, w + 2); c.fillStyle = RED; c.fillRect(0, -R4(w / 2), h.len, w); c.fillStyle = BONE; c.fillRect(0, -R4(w / 6), h.len, Math.max(1, R4(w / 3))); }
  c.restore();
}
function disc(c: any, x: number, y: number, r: number, col: string): void { if (r < 1) return; c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
export function drawBlast(c: any, h: PHz): void {
  const x = R4(h.x), y = R4(h.y);
  if (h.t < h.warn) {
    c.globalAlpha = 0.45 + 0.55 * warnU(h); c.strokeStyle = h.warn - h.t <= HOT ? RED : DIM; c.lineWidth = 1;
    for (let i = 0; i < 24; i++) { c.beginPath(); c.arc(x, y, h.r - 0.5, i / 24 * TAU, (i + 0.6) / 24 * TAU); c.stroke(); }
    disc(c, x, y, 2 + h.r * 0.35 * warnU(h), DARK); return;
  }
  const r = blastR(h); c.globalAlpha = fadeU(h);
  disc(c, x, y, r + 1, INK); disc(c, x, y, r, RED); disc(c, x, y, r * 0.8, DIM); disc(c, x, y, r * 0.55, DEEP); disc(c, x, y, r * 0.3, BONE);
}
