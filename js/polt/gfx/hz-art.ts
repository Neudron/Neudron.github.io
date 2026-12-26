/* Every small picture of the hazards and effects, baked once per (shape, size, colours, turn). Lane G3.
   1 pixel = 1 room px; the face of a thing fills its hurt radius r, flames and trails may stick out of it.
   Souls and vortices are Infernum Mode's sprites (Copyright (c) 2025 Javyz, MIT: see img/act4/CREDITS.md) at half size. */
import { scale2x } from '../../exo/rig/atlas.ts';
export type Cv = HTMLCanvasElement;

export const INK = '#0B0A12';
export const PURPLE = 0, CYAN = 1, GOLD = 2, PINK = 3;
/** how many turns a mask is baked in */
export const TURNS = 24;

const cache = new Map<number, Cv>();
type Px = (x: number, y: number) => string | 0;
/** an odd square around (0, 0), kept for good: the plat layer keys its texture on the canvas, so a new one each fight would pile up */
function bake(key: number, half: number, px: Px): Cv {
  let cv = cache.get(key); if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = cv.height = half * 2 + 1; (cv as any).__neuStatic = true;
  const g = cv.getContext && cv.getContext('2d');
  if (g) for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) { const col = px(x, y); if (col) { g.fillStyle = col; g.fillRect(x + half, y + half, 1, 1); } }
  cache.set(key, cv); return cv;
}

/* ── the files ── */
const FILES = ['soul-medium', 'soul-medium-cyan', 'soul-large', 'soul-large-cyan', 'vortex', 'light'];
const images: Record<string, HTMLImageElement> = {};
function pic(name: string): HTMLImageElement | null {
  let im = images[name];
  if (!im) { im = images[name] = new Image(); im.src = 'img/act4/polt/infernum/' + name + '.png'; }
  return im.complete && im.naturalWidth ? im : null;
}
/** ask for everything before the first soul needs it */
export function preload(): void { for (const f of FILES) pic(f); }
interface Data { d: Uint8ClampedArray; w: number; k: number; }
const datas: Record<string, Data> = {};
/** a file's pixels, doubled twice when it is going to be turned (RotSprite) */
function data(name: string, big: boolean): Data | null {
  const key = name + +big; if (datas[key]) return datas[key];
  const im = pic(name); if (!im) return null;
  const w = im.naturalWidth, h = im.naturalHeight, k = big ? 4 : 1;
  let cv: any;
  if (big) cv = scale2x(scale2x(im, w, h), w * 2, h * 2);
  else { cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d')?.drawImage(im, 0, 0); }
  const g = cv.getContext('2d'); if (!g) return null;
  return (datas[key] = { d: g.getImageData(0, 0, w * k, h * k).data, w: w * k, k });
}

/* ── the masks ── */
const FH = 24, PX = 8, PY = 14, HALF = 18;   /* a frame is 16 x 24; (PX, PY) is the middle of the face */
/* the cyan sheet's five colours, and gold for each: a soul the axe can bat back */
const GOLDEN: Record<number, string> = { 0x034474: '#5A3808', 0xbfffff: '#FFE489', 0xfbffed: '#FFFDF0', 0x23c8fe: '#FFC23C', 0x066aff: '#D08A14' };

/** the soul's colour at (x, y) px from the middle of its face, turned by `turn` of TURNS; 0 = nothing there */
function masker(large: number, hue: number, f: number, turn: number): Px | null {
  const d = data('soul-' + (large ? 'large' : 'medium') + (hue === PURPLE ? '' : '-cyan'), true); if (!d) return null;
  const a = turn / TURNS * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  return (x, y) => {
    const X = x + 0.5, Y = y + 0.5, u = X * c + Y * s + PX, v = Y * c - X * s + PY;
    if (u < 0 || u >= 16 || v < 0 || v >= FH) return 0;
    const i = (Math.floor((v + f * FH) * 4) * d.w + Math.floor(u * 4)) * 4; if (d.d[i + 3] < 128) return 0;
    const rgb = (d.d[i] << 16) | (d.d[i + 1] << 8) | d.d[i + 2];
    return hue === GOLD ? GOLDEN[rgb] || '#FFD36A' : '#' + (0x1000000 + rgb).toString(16).slice(1);
  };
}
const near = (m: Px, x: number, y: number): boolean => !!(m(x - 1, y) || m(x + 1, y) || m(x, y - 1) || m(x, y + 1));
/** a live soul: a dark rim so it holds on lit stone; a gold one wears a gold band out to radius 10 */
export function mask(large: number, hue: number, f: number, turn = 0): Cv | null {
  const key = 1e6 + large * 1e4 + hue * 1e3 + f * 100 + turn;
  const got = cache.get(key); if (got) return got;
  const m = masker(large, hue, f, turn); if (!m) return null;
  if (hue !== GOLD) return bake(key, HALF, (x, y) => m(x, y) || (near(m, x, y) ? INK : 0));
  const wide = (x: number, y: number): boolean => !!m(x, y) || near(m, x, y);
  const ring = (x: number, y: number): boolean => wide(x, y) || wide(x - 1, y) || wide(x + 1, y) || wide(x, y - 1) || wide(x, y + 1);
  return bake(key, HALF, (x, y) => m(x, y) || (wide(x, y) ? '#FFD36A' : ring(x, y) ? '#C98A1E' : ring(x - 1, y) || ring(x + 1, y) || ring(x, y - 1) || ring(x, y + 1) ? INK : 0));
}
/** the warning: only the mask's edge and the sockets, hollow; broken until it is hot */
export function maskOutline(large: number, turn: number, col: string, hot: boolean): Cv | null {
  const key = 2e6 + large * 1e5 + turn * 1e3 + parseInt(col.slice(1), 16) * 1e7 + +hot;
  const got = cache.get(key); if (got) return got;
  const m = masker(large, CYAN, 0, turn); if (!m) return null;
  return bake(key, HALF, (x, y) => {
    const c = m(x, y);
    if (!c) return near(m, x, y) ? INK : 0;
    if (m(x - 1, y) && m(x + 1, y) && m(x, y - 1) && m(x, y + 1)) return 0;
    return hot || (x + y) % 3 ? col : 0;
  });
}
/** the wisp: a mask with a flat crown of bone where the boot goes */
export function wisp(hue: number, f: number): Cv | null {
  const key = 3e6 + hue * 100 + f, got = cache.get(key); if (got) return got;
  const m = masker(0, hue, f, 0); if (!m) return null;
  const cut: Px = (x, y) => y < -6 ? 0 : m(x, y);
  return bake(key, HALF, (x, y) => {
    const ax = Math.abs(x + 0.5);
    if (y >= -10 && y <= -7 && ax < 9) return y === -10 ? '#FFFCF0' : y === -9 ? (ax > 7 ? '#FFFCF0' : '#EDE6D4') : y === -8 ? '#C2B8A0' : INK;
    if (y >= -12 && y <= -11 && ax > 6 && ax < 9) return '#FFFCF0';          /* the crown's two horns */
    if (y >= -12 && y <= -10 && ax < 10) return INK;
    return cut(x, y) || (near(cut, x, y) ? INK : 0);
  });
}
export function wispOutline(col: string, hot: boolean): Cv {
  return bake(3.5e6 + parseInt(col.slice(1), 16) * 10 + +hot, HALF, (x, y) => {
    const ax = Math.abs(x + 0.5);
    if (y === -9 && ax < 9) return '#C2B8A0';
    const d = Math.hypot(x + 0.5, y + 0.5);
    return y > -7 && d <= 8.4 && d > 7.2 && (hot || (x + y) % 3) ? col : 0;
  });
}

/* ── a ring's souls: a mask cut to the band's own width ── */
const SMALL = [
  'e.........e', 'e..e.e.e..e', 'e.efefefe.e', 'efffffffffe', 'eddfffffdde', 'edddfffddde', 'eddfffffdde',
  'effffdffffe', 'edfffffffde', '.efdfffdfe.', '.effdddffe.', '..efffffe..', '...eeeee...'];
const SKINS: Record<string, string>[] = [{ e: '#AE51B9', f: '#CAC3FF', d: '#933B91' }, { e: '#23C8FE', f: '#BFFFFF', d: '#034474' }, { e: '#FFFFFF', f: '#FFFFFF', d: '#23C8FE' }];
/** chin toward `turn` (of TURNS; 0 = down). hue 2 = white, the two that stand at a gap */
export function small(hue: number, turn: number, col = ''): Cv {
  const a = turn / TURNS * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), skin = SKINS[hue];
  const m: Px = (x, y) => {
    const u = Math.floor(x * c + y * s + 5.5), v = Math.floor(y * c - x * s + 6.5);
    return v >= 0 && v < SMALL.length && u >= 0 && u < 11 ? skin[SMALL[v][u]] || 0 : 0;
  };
  if (col) return bake(6e6 + turn * 100 + parseInt(col.slice(1), 16) * 1e4, 9, (x, y) => m(x, y) ? (m(x - 1, y) && m(x + 1, y) && m(x, y - 1) && m(x, y + 1) ? 0 : col) : near(m, x, y) ? INK : 0);
  return bake(6.5e6 + hue * 1000 + turn, 9, (x, y) => m(x, y) || (near(m, x, y) ? INK : 0));
}

/* ── the whirl ── */
const VHALF = 18;
/** GhostlyVortex, brighter than the file so it reads on black; six steps make its quarter turn. A broken red rim marks r */
export function vortex(r: number, f: number): Cv | null {
  const key = 5e6 + r * 100 + f, got = cache.get(key); if (got) return got;
  const d = data('vortex', true); if (!d) return null;
  const a = -f * Math.PI / 12, c = Math.cos(a), s = Math.sin(a);
  return bake(key, VHALF, (x, y) => {
    const X = x + 0.5, Y = y + 0.5, q = Math.hypot(X, Y), an = Math.atan2(Y, X) - a;
    if (q < 2.2) return '#FFD0D0';
    if (q < 4) return '#FF5A62';
    if (q <= r && q > r - 1.2) return ((an / (Math.PI / 2) % 1) + 1) % 1 < 0.7 ? '#FF2A3C' : '#8A0E1C';
    const u = X * c + Y * s + 15, v = Y * c - X * s + 15; if (u < 0 || u >= 30 || v < 0 || v >= 30) return q < r ? 'rgba(90,0,12,0.6)' : 0;
    const i = (Math.floor(v * 4) * d.w + Math.floor(u * 4)) * 4, al = d.d[i + 3] / 255;
    if (al < 0.05) return q < r ? 'rgba(90,0,12,0.6)' : 0;
    return 'rgba(' + Math.min(255, 40 + d.d[i] * 3) + ',' + Math.min(255, d.d[i + 1] * 3) + ',' + Math.min(255, 8 + d.d[i + 2] * 2) + ',' + Math.min(1, al * 2.2).toFixed(2) + ')';
  });
}

/* ── ectoplasm: the streak shot, its trail, loose blobs ── */
const turned16 = (d: number, x: number, y: number): [number, number] => { const a = d * Math.PI / 8, c = Math.cos(a), s = Math.sin(a); return [x * c + y * s, y * c - x * s]; };
const mixHex = (a: number, b: number, u: number): string => '#' + [16, 8, 0].map((k) => Math.round(((a >> k) & 255) * (1 - u) + ((b >> k) & 255) * u).toString(16).padStart(2, '0')).join('');
/** EctoplasmShot's head, flying toward d of 16: a round pink front that fills r, a white core, a tail drawn out behind */
export function streak(r: number, d: number, gold: boolean): Cv {
  return bake(7e6 + r * 1000 + d * 10 + +gold, Math.ceil(r * 2.6) + 2, (x, y) => {
    const sh = (x: number, y: number): boolean => { const [u, v] = turned16(d, x, y); return u >= 0 ? u * u + v * v <= (r + 0.4) * (r + 0.4) : Math.abs(v) <= r * (1 + u / (r * 2.6)) + 0.4; };
    if (!sh(x, y)) return sh(x - 1, y) || sh(x + 1, y) || sh(x, y - 1) || sh(x, y + 1) ? INK : 0;
    const [u, v] = turned16(d, x, y), core = Math.hypot(u / (u < 0 ? 2.2 : 1), v * 1.25);
    if (core < r * 0.48) return '#FFFFFF';
    if (core < r * 0.74) return gold ? '#FFF1B0' : '#FFD2EE';
    if (u < -r) return gold ? '#C98A1E' : '#C62C86';
    return gold ? '#FFC23C' : core < r * 0.95 ? '#FF78C4' : '#F0389A';
  });
}
/** one of the streak's seven after-images: smaller and colder the further back */
export function wake(r: number, d: number, i: number): Cv {
  const k = 1 - i / 10;
  return bake(7.5e6 + r * 1000 + d * 10 + i, Math.ceil(r * 1.8), (x, y) => {
    const [u, v] = turned16(d, x, y), q = Math.hypot(u / (r * 1.7 * k), v / (r * 0.75 * k));
    return q > 1 ? 0 : mixHex(0xff4fae, 0x35d8f0, (i - 1) / 6);
  });
}
const BLOBS = [['#35D6F0', '#D6FBFF'], ['#A84CD8', '#EBD0FF'], ['#9FE8F8', '#FFFFFF']];
/** a soft drop of ectoplasm: white, cyan or purple */
export function blob(r: number, hue: number): Cv {
  const [edge, core] = BLOBS[hue];
  return bake(8.5e6 + r * 10 + hue, r + 1, (x, y) => { const q = Math.hypot(x, y); return q > r + 0.3 ? 0 : q > r * 0.55 ? edge : core; });
}
/** a soul he lets go */
export const freed = (f: number): Cv | null => mask(0, CYAN, f);

/* ── Light.png: the column that stands up where he bursts out ── */
let lit: Cv | null = null;
export function light(): Cv | null {
  if (lit) return lit;
  const im = pic('light'); if (!im) return null;
  const cv = document.createElement('canvas'); cv.width = 156; cv.height = 156; (cv as any).__neuStatic = true;
  const g = cv.getContext('2d'); if (!g) return null;
  g.drawImage(im, 54, 20, 156, 156, 0, 0, 156, 156);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(205,109,155)'; g.fillRect(0, 0, 156, 156);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 54, 20, 156, 156, 0, 0, 156, 156);
  return (lit = cv);
}

/* ── what his body and claws leave: pink, for it cuts ── */
const angle = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const EDGE = '#FF3E8A', DEEP = '#8A1848', PALE = '#FFE8F4';
/** the leading edge of a moving hurt circle, toward direction d of 16 */
export function crescent(r: number, d: number): Cv {
  const dir = d * Math.PI / 8;
  return bake(9e6 + r * 100 + d, r + 2, (x, y) => {
    const q = Math.hypot(x, y), a = angle(Math.atan2(y, x), dir); if (a > 1.15) return 0;
    const th = 3.2 * (1 - a / 1.3);
    if (q <= r + 0.3 && q > r - th) return q > r - 1.2 ? EDGE : a < 0.45 ? PALE : DEEP;
    return q <= r + 1.3 && q > r + 0.3 && a < 1 ? INK : 0;
  });
}
/** three claw rakes left in the air behind a moving claw */
export function tear(d: number): Cv {
  const c = Math.cos(d * Math.PI / 8), s = Math.sin(d * Math.PI / 8), RAKES = [[-8, 6, 34], [0, 9, 50], [8, 6, 26]];
  return bake(1.1e7 + d, 62, (x, y) => {
    const u = -(x * c + y * s), v = -x * s + y * c;
    for (const [v0, from, len] of RAKES) {
      const t = (u - from) / len; if (t < 0 || t > 1) continue;
      const off = Math.abs(v - v0 - Math.sin(t * 2.4) * 2), w = (1 - t) * 1.9 + 0.35;
      if (off <= w) return t < 0.16 && off < 0.9 ? PALE : t < 0.55 ? EDGE : DEEP;
      if (off <= w + 0.9 && t < 0.7) return INK;
    }
    return 0;
  });
}
/** dust: a low clump of stone powder, dithered at its edge */
export function puff(r: number): Cv {
  const LOBES = [[-0.52, 0.16, 0.5], [-0.08, -0.3, 0.62], [0.5, -0.02, 0.5], [0.12, 0.34, 0.44]];
  return bake(1.2e7 + r, r + 1, (x, y) => {
    let d = 9, lit = 0;
    for (const [lx, ly, lr] of LOBES) { const q = Math.hypot(x - lx * r, y - ly * r) / (lr * r); if (q < d) { d = q; lit = (y - ly * r) / (lr * r) + (x - lx * r) / (lr * r) * 0.4; } }
    if (d > 1 || (d > 0.78 && ((x + y) & 1))) return 0;
    return lit < -0.45 ? '#E4DDEA' : lit < 0.35 ? '#ABA3BA' : '#706984';
  });
}
