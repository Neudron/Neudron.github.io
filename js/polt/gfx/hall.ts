/* The crypt nave behind the fight, the flood and what it mirrors, the grille, the ledges that break, the light. Lane G1. */
import { Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { R } from '../types.ts';
import { ROUTE } from '../climb.ts';
import type { Sim } from '../sim.ts';
import type { View } from './draw.ts';
import { HallLayer } from './hall-layer.ts';
import { nearArch, mirrored, hash, DEPTH, W, STANDS, STAND_TOP } from './hall-paint.ts';

const INK = '#0B0A12', TAG = 'poltHall', TEETH = [50, 88, 128, 494, 546, 578], GRILLE = [280, 304, 326];
let lid: HTMLCanvasElement | null = null;
let layer: HallLayer | null = null, arch: HTMLCanvasElement | null = null, archR: HTMLCanvasElement | null = null, wash: any = null, red = 0, redAt = 0, cut = 0, cleared = false;
/* the frame's own numbers, shared by the two calls */
const at = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };

const time = (v: View): number => v.reduced ? 0 : v.s.t;

/** where the room's px land in the plat root (into `at`); returns the world layer they sit in and leaves the root in `rootAt` */
let rootAt: any = null;
function locate(node: any): any {
  let n = node, view: any = null; at.a = at.d = 1; at.b = at.c = at.tx = at.ty = 0;
  while (n && !n.__neuFrameRoot) {
    n.updateLocalTransform(); const m = n.localTransform, a = at.a, b = at.b, c = at.c, d = at.d, x = at.tx, y = at.ty;
    at.a = m.a * a + m.c * b; at.b = m.b * a + m.d * b; at.c = m.a * c + m.c * d; at.d = m.b * c + m.d * d;
    at.tx = m.a * x + m.c * y + m.tx; at.ty = m.b * x + m.d * y + m.ty; view = n; n = n.parent;
  }
  rootAt = n; return n ? view : null;
}

/* plat bakes the shelves (and a faded brick course along the floor) into its chunks. The course would hide the nave's foot,
   and a ledge that is gone must go: both are knocked out of the chunk's picture, a broken stump left on the wall. */
function cutChunks(v: View, node: any, view: any): void {
  const s = v.s, gone = (s.ledges[0] ? 0 : 1) | (s.ledges[1] ? 0 : 2), mark = gone + 1;
  if (cut & ~gone) { cut = 0; const P = v.NEU.plat; queueMicrotask(() => P.dropChunks?.()); return; }   /* it empties the whole plat root: only once this frame is out */
  /* a shaking screen nests the world deeper: the chunks sit beside one of the room's ancestors. (x, y) = the room's origin in that level */
  for (let n = node, x = 0, y = 0; n !== view && n.parent; n = n.parent) {
    const m = n.localTransform, px = m.a * x + m.c * y + m.tx, py = m.b * x + m.d * y + m.ty; x = px; y = py;
    for (const sp of n.parent.children) {
      const cv = sp.texture?.source?.resource as any;
      if (cv && cv.width === 512 && cv.height === 512 && cv.getContext && cv.__poltCut !== mark) { knock(cv, Math.round(sp.x - x), Math.round(sp.y - y), gone); cv.__poltCut = mark; cut = gone; cleared = true; sp.texture.source.update(); }
    }
  }
}
/** one chunk canvas, its corner at (x0, y0) in room px */
function knock(cv: HTMLCanvasElement, x0: number, y0: number, gone: number): void {
  const g = cv.getContext('2d')!;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);   /* the painter leaves its own shift on the canvas */
  const clear = (x: number, y: number, w: number, h: number): void => g.clearRect(x - x0, y - y0, w, h);
  clear(148, 248, 344, R.y1 - 248); clear(R.x0, 300, 116, R.y1 - 300); clear(492, 300, 116, R.y1 - 300);
  /* the ceiling's stone, for the lid over the shaft; then the shaft's plain brick goes, the nave stands behind it */
  if (!lid && 464 >= x0 && 560 <= x0 + 512 && y0 <= 0 && y0 + 512 >= 32) { lid = document.createElement('canvas'); lid.width = 96; lid.height = 32; (lid as any).__neuStatic = true; lid.getContext('2d')!.drawImage(cv, 464 - x0, -y0, 96, 32, 0, 0, 96, 32); }
  clear(ROUTE.x * 16, ROUTE.top * 16, ROUTE.w * 16, 32 - ROUTE.top * 16);
  for (let side = 0; side < 2; side++) if (gone & (1 << side)) for (let i = 0; i < 116; i++) {
    const stump = 7 + Math.floor(hash(i >> 2, side, 41) * 3) * 3, x = side ? R.x1 - 1 - i : R.x0 + i;
    if (i >= stump) clear(x, 260, 1, 40);
    else clear(x, 276 + Math.floor((stump - i) * 1.1) + Math.floor(hash(x >> 1, side, 42) * 3), 1, 28);
  }
  g.restore();
}

/* the last phase: the stone of the room itself goes to deep wine */
function redden(node: any, k: number): void {
  if (k <= 0) return;
  if (!wash || wash.destroyed) {
    wash = new Graphics(); wash.__neuPlatPoolKind = TAG; wash.blendMode = 'multiply';
    wash.rect(0, 0, R.w, R.y0 + 8).rect(0, R.y1, R.w, R.h - R.y1).rect(0, R.y0 + 8, R.x0 + 8, R.y1 - R.y0 - 8).rect(R.x1 - 8, R.y0 + 8, R.w - R.x1 + 8, R.y1 - R.y0 - 8).fill(0xffffff);
  }
  wash.tint = (255 - Math.round(k * 40) << 16) | (255 - Math.round(k * 92) << 8) | (255 - Math.round(k * 84));   /* wine, not red: red is for what hurts */
  node.addChild(wash);
}

/* the kernel draws a bar for every shelf, standing or not: a broken one must not look like footing */
let skinWas: any = null, skinNow: any = null;
function hideGone(P: any): void {
  if (skinNow && P.celSkin === skinNow) return;
  skinWas = P.celSkin;
  P.celSkin = skinNow = function (this: any, c: any, e: any, x: number, y: number): boolean { return e.t === 'jumpThru' && e.coll === false ? true : !!skinWas?.call(this, c, e, x, y); };
}

/** where the climb's red water stands, or nowhere */
const tideOf = (s: Sim): number => { if (s.phase < 3) return 1e4; const h = s.hz.find((q) => q.k === 'zone' && q.w >= 200 && q.h >= 100); return h ? h.y - h.h / 2 : 1e4; };
/** over the room: its lid while it holds; in the climb the shaft's ledges, cut from the same stone as the room's */
function shaft(c: any, s: Sim): void {
  const x0 = ROUTE.x * 16, w = ROUTE.w * 16;
  if (s.plug && lid) { for (let i = 0; i < 3; i++) c.drawImage(lid, x0 + i * 96, 0); return; }
  if (s.plug || s.phase < 3) return;
  for (const [lx, ly, n] of ROUTE.ledges) {
    const x = lx * 16, y = ly * 16, wide = n * 16; if (y < s.camY - 30 || y > s.camY + 370) continue;
    c.fillStyle = INK; c.fillRect(x - 1, y - 1, wide + 2, 19);
    c.fillStyle = '#8E8AA8'; c.fillRect(x, y, wide, 1); c.fillStyle = '#D9C9B4'; c.fillRect(x, y + 1, wide, 3);
    for (let i = 0; i < wide; i += 16) { const t = hash(lx + i, ly, 77); c.fillStyle = t < 0.5 ? '#55406E' : '#4A3764'; c.fillRect(x + i, y + 5, 15, 6); c.fillStyle = '#6E568C'; c.fillRect(x + i, y + 5, 15, 1); c.fillStyle = '#3A2A52'; c.fillRect(x + i + (t < 0.3 ? 3 : 0), y + 12, 13, 5); }
  }
}
/** the drain in the right wall: barred and dripping, then torn open and pouring as long as the flood stands */
function sluice(c: any, v: View): void {
  const s = v.s, x = R.x1 - 24, y = 216, open = s.water > 0 || s.waterTo > 0, box = (col: string, a: number, b: number, w: number, h: number): void => { c.fillStyle = col; c.fillRect(x + a, y + b, w, h); };
  box(INK, -3, -3, 27, 44); box('#4A4260', -2, -2, 26, 42); box('#6E6488', -2, -2, 26, 1); box('#2A2438', -2, 38, 26, 2); box('#030308', 1, 1, 23, 36);
  for (let i = 0; i < 4; i++) {
    const a = 3 + i * 6, up = open ? [5, 3, 8, 4][i] : 36, low = open ? [4, 7, 3, 6][i] : 0;
    box('#5A5672', a, 1, 2, up); box('#9A96B0', a, 1, 1, up); if (low) { box('#5A5672', a, 37 - low, 2, low); box('#9A96B0', a, 37 - low, 1, low); }
  }
  if (!open) { box('#5A5672', 1, 12, 23, 2); box('#5A5672', 1, 25, 23, 2); }
  const t = time(v) >> 2, top = y + 30, end = open ? R.y1 - s.water : R.y1, pour = open && s.water < s.waterTo - 0.5, ink = s.red > 0.5 ? ['#3A1A28', '#6A3044', '#A86A78'] : ['#22304C', '#4A6488', '#9DB6CE'];
  if (!open) { const d = (time(v) * 1.6) % 150; if (d < end - top) { c.fillStyle = ink[2]; c.fillRect(x + 10, Math.round(top + d), 1, 3); } return; }
  const w = pour ? 18 : 5, x0 = x + 12 - (w >> 1);
  c.fillStyle = ink[0]; c.fillRect(x0, top, w, end - top);
  for (let i = 0; i < w; i += 2) for (let r = (t * 3 + i * 7) % 11; r < end - top; r += 11) { c.fillStyle = ink[(i >> 1) % 2 + 1]; c.fillRect(x0 + i, Math.round(top + r), 1, Math.min(5, end - top - r)); }
  c.fillStyle = ink[2]; for (let i = 0; i < (pour ? 7 : 3); i++) c.fillRect(x0 - 4 + ((i * 11 + t * 3) % (w + 8)), Math.round(end) - 1 - (i + t) % 3, 2, 1);
}

/** behind him and the hazards */
export function drawHall(c: any, v: View): void {
  const s = v.s, gfx = v.NEU.gfx;
  /* red arrives in eight steps over half a second */
  if (s.t < redAt) red = s.red;
  red += Math.sign(s.red - red) * Math.min(Math.abs(s.red - red), Math.max(0, s.t - redAt) / 32); redAt = s.t;
  const k = Math.round(red * 8) / 8;
  hideGone(v.NEU.plat);
  const view = c.__pixi && gfx?.pixi ? locate(c.__pixi) : null;
  if (view) {
    if (!layer || layer.dead) layer = new HallLayer(gfx);
    layer.show(rootAt, view, at, time(v), s.b, s.water, k, s.dim, tideOf(s));
    cutChunks(v, c.__pixi, view);
    redden(c.__pixi, k);
  }
  /* the flood's body lies under him: black, then the room upside down in it. It also covers the kernel's own blue water */
  if (s.water > 0) {
    const y = Math.round(R.y1 - s.water);
    c.fillStyle = s.red ? '#0C0307' : '#04060C'; c.fillRect(R.x0, y, R.x1 - R.x0, R.y1 - y);
    if (c.__pixi) { used = 0; nave(c.__pixi, v, y); }
  }
  /* near plane: two broken arches in ink, the top corners only */
  if (!arch) {
    arch = nearArch(); archR = document.createElement('canvas'); archR.width = arch.width; archR.height = arch.height;
    const g = archR.getContext('2d')!; g.scale(-1, 1); g.drawImage(arch, -arch.width, 0);
    (arch as any).__neuStatic = (archR as any).__neuStatic = true;
  }
  c.drawImage(arch, 14, 16); c.drawImage(archR, R.w - 14 - archR!.width, 16);
  sluice(c, v); shaft(c, s);
  /* the iron grille across the mouth */
  c.fillStyle = INK; c.fillRect(16, 270, 16, 66);
  for (let x = 18; x < 30; x += 5) { c.fillStyle = '#4C4A62'; c.fillRect(x, 272, 2, 64); c.fillStyle = '#8A88A4'; c.fillRect(x, 272, 1, 64); c.fillStyle = '#B8B0A0'; c.fillRect(x, 268, 2, 4); }
  for (const y of GRILLE) { c.fillStyle = '#5A5672'; c.fillRect(16, y, 16, 3); c.fillStyle = '#9A96B0'; c.fillRect(16, y, 16, 1); c.fillStyle = INK; c.fillRect(16, y + 3, 16, 1); }
}

/* ── the flood ── */
const strips: any[] = [], frames = new Map<number, Texture>(), room: HTMLCanvasElement[] = [];
let used = 0, pool: HTMLCanvasElement | null = null, poolAt = -1, sheet: any = null;
function strip(node: any): any {
  let sp = strips[used];
  if (!sp || sp.destroyed) { sp = strips[used] = new Sprite(); sp.__neuPlatPoolKind = TAG; }
  used++; node.addChild(sp); return sp;
}
/* the nave in the water: held rows, each cut in four runs that shift on their own beat. One picture, redrawn only on a new step */
function nave(node: any, v: View, y: number): void {
  const wine = v.s.red > 0 ? 1 : 0, t = Math.floor(time(v) / 10), rows = Math.min(DEPTH, R.y1 - y - 2) >> 1;
  if (rows <= 0) return;
  if (!pool) { pool = document.createElement('canvas'); pool.width = W; pool.height = DEPTH; poolAt = -1; }
  const tex = v.NEU.gfx.texture('polthall/water', bakePool), key = t * 64 + rows * 2 + wine;
  if (key !== poolAt) {
    poolAt = key; const g = pool.getContext('2d')!, from = room[wine] || (room[wine] = mirrored(!!wine)), run = (W - 8) / 4;
    g.clearRect(0, 0, W, DEPTH);
    for (let row = 0; row < rows; row++) for (let q = 0; q < 4; q++) g.drawImage(from, 4 + q * run, row * 2, run, 2, 4 + q * run + Math.round(Math.sin(row * 2.1 + t * 0.9 + q * 2.3) * Math.min(4, 0.7 + row * 0.16)), row * 2, run, 2);
    tex.source.update();
  }
  const sp = strip(node); sp.texture = tex; sp.width = W; sp.height = DEPTH; sp.alpha = 1 - 0.45 * v.s.dim; sp.tint = 0xffffff; sp.position.set(R.x0, y + 2);
}
const bakePool = (): HTMLCanvasElement => pool!;

/* him upside down in the water: rows of his own sprite, each shoved sideways in held steps, squashed to fit the depth */
function mirror(node: any, v: View, x: number, y: number, alpha: number, surf: number, seed: number): void {
  const N = v.NEU, sh = N.sheets?.polter, im = sh && N.sheetReady(sh); if (!im || alpha < 0.05) return;
  const fr = Math.min(2, v.s.phase) * 4 + (v.reduced ? 0 : Math.floor(v.s.t / 7) % 4), t = Math.floor(time(v) / 10);
  if (!sheet || sheet.destroyed) sheet = N.gfx.texture('polthall/polter', () => im);
  const src = sheet.source, rows = 18, rh = Math.floor(sh.fh / rows), w = Math.round(sh.fw / 2);
  /* the higher he hangs the deeper his image sits and the fainter it is, so every height still shows */
  const high = Math.max(0, Math.min(1, (surf - y - 40) / 200)), top = surf + 3 + Math.round(high * 6);
  for (let i = 0; i < rows; i++) {
    const py = top + i * 2; if (py >= R.y1 - 1) break;
    const key = fr * rows + (rows - 1 - i);
    let tex = frames.get(key);
    if (!tex || tex.destroyed || tex.source !== src) { tex = new Texture({ source: src, frame: new Rectangle(0, fr * sh.fh + (rows - 1 - i) * rh, sh.fw, rh) }); frames.set(key, tex); }
    const sp = strip(node);
    sp.texture = tex; sp.width = w; sp.height = 2;
    sp.position.set(Math.round(x - w / 2 + Math.sin(i * 1.7 + t * 0.8 + seed) * (0.6 + i * 0.13)), py);
    sp.alpha = alpha * (1 - high * 0.12) * (1 - i / rows * 0.3); sp.tint = v.s.red ? 0xffd0dc : 0xd0fff8;
  }
}

function sink(c: any, x: number, at: number, alpha: number, y: number): void {
  if (alpha < 0.05 || at + 38 <= y) return;
  const top = Math.max(y, Math.round(at) - 38), h = Math.min(R.y1, Math.round(at) + 38) - top;
  if (h > 0) { c.globalAlpha = 0.55 * alpha; c.fillRect(Math.round(x) - 24, top, 48, h); c.globalAlpha = 1; }
}
function rings(c: any, x: number, alpha: number, y: number, t: number, wine: boolean): void {
  if (alpha < 0.3) return;
  c.fillStyle = wine ? '#E8C8D0' : '#E0F8F4';
  for (let k = 0; k < 2; k++) {
    const d = 22 + ((t + k * 3) % 6) * 3, n = 9 - ((t + k * 3) % 6);
    for (let side = -1; side <= 1; side += 2) { const px = Math.round(x + side * d - n / 2); if (px >= R.x0 && px + n <= R.x1) c.fillRect(px, y + k, n, 1); }
  }
}

/** over him, under the hazards */
export function drawWater(c: any, v: View): void {
  const s = v.s; if (s.water <= 0) return;
  const y = Math.round(R.y1 - s.water), w = R.x1 - R.x0, t = Math.floor(time(v) / 10), wine = s.red > 0;
  /* a veil only where a body of his hangs below the line: sunk, still readable. Never over the whole water: warnings and a gold claw lie in it */
  c.fillStyle = wine ? '#0C0307' : '#04060C';
  sink(c, s.b.x, s.b.y, s.b.alpha, y);
  for (let i = 0; i < s.ghosts.length; i++) sink(c, s.ghosts[i].x, s.ghosts[i].y, s.ghosts[i].alpha, y);
  const node = c.__pixi;
  if (node) {
    const b = s.b;
    if (b.mirror) mirror(node, v, b.x, b.y, b.alpha * (s.ghosts.length ? 0.9 : 0.32), y, 0);   /* bright only in the choir, where it is the answer */
    for (let i = 0; i < s.ghosts.length; i++) { const g = s.ghosts[i]; if (g.real) mirror(node, v, g.x, g.y, g.alpha, y, i + 1); }
  }
  /* the lit lip: a bright line with breaks that wander, a dim one under it, short ripples further down */
  const lip = wine ? '#8E5A6E' : '#6E9C9E', low = wine ? '#3A1A28' : '#1E3C48';
  c.fillStyle = lip; c.fillRect(R.x0, y, w, 1);
  c.fillStyle = low; c.fillRect(R.x0, y + 1, w, 1);
  for (let i = 0; i < 9; i++) {
    const x = R.x0 + ((hash(i, 51) * w + t * (i & 1 ? 3 : -3)) % (w - 26) + w - 26) % (w - 26), n = 4 + Math.floor(hash(i, t >> 2, 52) * 6);
    c.fillStyle = wine ? '#C898A4' : '#C4E4DE'; c.fillRect(Math.round(x), y, n, 1);
    const py = y + 5 + Math.floor(hash(i, 53) * Math.max(1, s.water - 10));
    if (py < R.y1 - 2) { c.fillStyle = low; c.fillRect(Math.round(R.x0 + hash(i, 54) * (w - 30) + ((t + i) % 4) * 2), py, 6 + (i % 3) * 4, 1); }
  }
  /* the water stirs over an image: rings part from it in held steps, so the one it shows is found at a glance */
  if (s.b.mirror) rings(c, s.b.x, s.b.alpha, y, t, wine);
  for (let i = 0; i < s.ghosts.length; i++) if (s.ghosts[i].real) rings(c, s.ghosts[i].x, s.ghosts[i].alpha, y, t, wine);
  /* the last phase: what is left of the side ledges pokes out of it, in jagged teeth: nothing flat, so none reads as footing */
  for (let i = 0; i < 6; i++) {
    if (s.ledges[i < 3 ? 0 : 1]) continue;
    const x = TEETH[i], n = 3 + (i % 3), bob = (t + i * 3) % 9 === 0 ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const h = 2 + Math.floor(hash(i, k, 61) * 6), px = x + k * 3, top = y - h + bob;
      c.fillStyle = INK; c.fillRect(px - 1, top - 1, 5, h + 1);
      c.fillStyle = '#6A3E52'; c.fillRect(px, top, 3, h); c.fillStyle = '#C08A96'; c.fillRect(px, top, 2, 1);
    }
    c.fillStyle = lip; c.fillRect(x - 3, y, n * 3 + 6, 1);
  }
}

/** the dungeon's light map: x, y in tiles, radius factor. It lights the stone, the shelves and him; the nave lights itself */
export function lamps(list: number[], v: View): void {
  const X = v.ox / 16, Y = v.oy / 16, b = v.s.b;
  for (let y = 4; y < 22; y += 6) for (let x = 5; x < 40; x += 6) list.push(X + x, Y + y, 1.0 - 0.55 * v.s.dim);
  for (const x of STANDS) list.push(X + (R.x0 + x) / 16, Y + (R.y0 + STAND_TOP - 8) / 16, 0.55 * (1 - v.s.dim));
  if (v.s.phase > 2) {   /* the shaft: a little light on every ledge, more off the red water */
    for (let y = Math.floor(v.s.camY / 16) - 1; y < v.s.camY / 16 + 24; y += 6) for (const x of [13, 20, 27]) list.push(X + x, Y + y, 0.7 * (1 - v.s.dim));
    const t = tideOf(v.s); if (t < 9e3) for (const x of [12, 17, 23, 28]) list.push(X + x, Y + t / 16 - 0.5, 0.8);
  }
  list.push(X + v.s.p.x / 16, Y + v.s.p.y / 16, 0.75);
  /* his core lights him, not the room: more than this bleaches his iron. Every singer in the choir has the same lamp, or the light would name the true one */
  for (const q of [b, ...v.s.ghosts]) if (q.alpha > 0.1) list.push(X + q.x / 16, Y + q.y / 16, 0.6 * q.alpha);
  if (v.s.water > 8) {
    const y = Y + (R.y1 - v.s.water + 24) / 16;
    if (b.mirror && b.alpha > 0.3 && v.s.ghosts.length) list.push(X + b.x / 16, y, 0.8);
    for (const g of v.s.ghosts) if (g.real && g.alpha > 0.3) list.push(X + g.x / 16, y, 0.8);
  }
}
export function releaseHall(NEU: any): void {
  if (skinNow && NEU.plat?.celSkin === skinNow) NEU.plat.celSkin = skinWas; skinNow = skinWas = null;
  layer?.destroy(); layer = null; red = 0; redAt = 0;
  for (const s of strips) if (s && !s.destroyed) s.destroy(); strips.length = 0; frames.clear(); sheet = null; pool = null; poolAt = -1;
  if (wash && !wash.destroyed) wash.destroy(); wash = null;
  if (cleared) { cleared = false; cut = 0; NEU.plat?.dropChunks?.(); }
  NEU.gfx?.release?.('polthall');
}
