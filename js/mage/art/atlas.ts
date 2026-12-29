/* The baked sheets (scripts/mage/build.mjs) and their JSON. */
import { ImageSource, Texture, Rectangle } from 'pixi.js';

export interface Point { x: number; y: number }
export interface Atlas {
  sheet: number;
  /** name -> sheet x, y, w, h, and the scene px (or anchor offset) of its top left */
  frames: Record<string, [number, number, number, number, number, number]>;
  /** his eighteen candles, the first is the last to go out */
  flames: (Point & { part: string })[];
  eyes: Point[];
  mine: (Point & { h: number })[];
  beard: Point;
  room: { w: number; h: number; frames: number; anchor: Point; flames: (Point & { up: boolean })[]; eye: Point; drip: Point };
}
export interface Sheets { data: Atlas; albedo(name: string): Texture; normal(name: string): Texture; scene: Texture; sceneNormal: Texture; room: Texture }

export const BASE = 'img/act4/mage/';

export async function image(url: string): Promise<Texture> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return new Texture({ source: new ImageSource({ resource: img, scaleMode: 'nearest' }) });
}
export async function atlas(base: string): Promise<Atlas> {
  const res = await fetch(base + 'him.json');
  if (!res.ok) throw new Error('mage art: ' + res.status);
  return res.json();
}
export const cut = (tex: Texture, x: number, y: number, w: number, h: number): Texture => new Texture({ source: tex.source, frame: new Rectangle(x, y, w, h) });

/** desaturate and bevel-shade ware_bolt to match the parchment/wax palette instead of bright orange clipart */
function restyleBolt(him: Texture, f: [number, number, number, number, number, number]): Texture {
  const [sx, sy, w, h] = f;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const src = him.source.resource as CanvasImageSource | undefined;
  if (!g || !src) return cut(him, sx, sy, w, h);
  g.drawImage(src, sx, sy, w, h, 0, 0, w, h);
  const im = g.getImageData(0, 0, w, h), d = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (d[o + 3] < 128) continue;
    const r = d[o], gr = d[o + 1], b = d[o + 2];
    /* keep dark outline untouched */
    if (r < 48 && gr < 48 && b < 48) continue;
    const lum = (r * 0.3 + gr * 0.59 + b * 0.11) / 255;
    const t = y / (h - 1), edgeX = x / (w - 1);
    const shade = lum * 0.65 + (1 - t) * 0.25 + (1 - edgeX) * 0.1;
    /* muted parchment / tallow / dusky bronze ramp */
    let nr: number, ng: number, nb: number;
    if (shade > 0.78) { nr = 200; ng = 182; nb = 148; }
    else if (shade > 0.58) { nr = 162; ng = 140; nb = 108; }
    else if (shade > 0.42) { nr = 128; ng = 106; nb = 84; }
    else { nr = 94; ng = 76; nb = 66; }
    /* crisp 1 px spine glint down the upper bend, subtle wear lower tip */
    if (x + Math.round(y * 0.3) === 11 && y < 14) { nr += 18; ng += 16; nb += 12; }
    else if ((x + y) % 5 === 0 && t > 0.55) { nr -= 12; ng -= 10; nb -= 8; }
    d[o] = Math.max(0, Math.min(255, nr)); d[o + 1] = Math.max(0, Math.min(255, ng)); d[o + 2] = Math.max(0, Math.min(255, nb));
  }
  g.putImageData(im, 0, 0);
  return new Texture({ source: new ImageSource({ resource: cv, scaleMode: 'nearest' }) });
}

/** add subtle spine/highlight/tone variation to the back-shelf columns in scene.png without touching bricks or mortar */
function restyleShelves(scene: Texture): Texture {
  const src = scene.source.resource as HTMLImageElement | undefined;
  if (!src || !src.width) return scene;
  const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
  const g = cv.getContext('2d');
  if (!g) return scene;
  g.drawImage(src, 0, 0);
  const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, W = cv.width;
  const TINTS: [number, number, number][] = [
    [1.0, 0.94, 0.88],
    [0.86, 0.78, 0.82],
    [0.78, 0.8, 0.88],
    [0.94, 0.86, 0.74],
    [0.82, 0.74, 0.72],
  ];
  for (const sy of [92, 170]) {
    const y0 = Math.max(0, sy - 34), y1 = sy;
    for (let y = y0; y < y1; y++) for (let x = 132; x < 508; x++) {
      const o = (y * W + x) * 4;
      const r = d[o], gr = d[o + 1], b = d[o + 2];
      /* isolate shelf items strictly: warm R > B columns against cool purple-grey brick (B > R) */
      if (r - b < 14 || r < 70) continue;
      const k = Math.floor(x / 13), m = x - k * 13;
      const tint = TINTS[Math.floor(hash(k, sy, 13) * TINTS.length)];
      const leftWarm = m > 0 && d[(y * W + x - 1) * 4] - d[(y * W + x - 1) * 4 + 2] >= 14;
      const rightWarm = m < 12 && d[(y * W + x + 1) * 4] - d[(y * W + x + 1) * 4 + 2] >= 14;
      const topWarm = y > y0 && d[((y - 1) * W + x) * 4] - d[((y - 1) * W + x) * 4 + 2] >= 14;
      let mul = 0.84 + hash(k, sy, 29) * 0.24;
      if (!leftWarm) mul *= x < 320 ? 1.06 : 1.16;       /* soft inner highlight facing alcove center */
      else if (!rightWarm) mul *= x < 320 ? 1.14 : 0.82;  /* subtle opposite edge shadow */
      if (!topWarm) mul *= 1.08;
      /* faint book/wax horizontal band tick on taller columns */
      const rel = sy - y;
      if (rel > 4 && (rel === 6 || rel === 14) && hash(k, sy, 41) > 0.45) mul *= 0.78;
      d[o] = Math.max(0, Math.min(255, Math.round(r * tint[0] * mul)));
      d[o + 1] = Math.max(0, Math.min(255, Math.round(gr * tint[1] * mul)));
      d[o + 2] = Math.max(0, Math.min(255, Math.round(b * tint[2] * mul)));
    }
  }
  g.putImageData(im, 0, 0);
  return new Texture({ source: new ImageSource({ resource: cv, scaleMode: 'nearest' }) });
}

export async function sheets(base: string): Promise<Sheets> {
  const [data, him, himN, sceneRaw, sceneNormal, room] = await Promise.all([atlas(base), image(base + 'him.png'), image(base + 'him-normal.png'),
    image(base + 'scene.png'), image(base + 'scene-normal.png'), image(base + 'room.png')]);
  const a = new Map<string, Texture>(), n = new Map<string, Texture>();
  for (const [name, f] of Object.entries(data.frames)) {
    const [x, y, w, h] = f;
    a.set(name, name === 'ware_bolt' ? restyleBolt(him, f) : cut(him, x, y, w, h));
    n.set(name, cut(himN, x, y, w, h));
  }
  const scene = restyleShelves(sceneRaw);
  const get = (m: Map<string, Texture>, name: string): Texture => { const t = m.get(name); if (!t) throw new Error('mage art: no frame ' + name); return t; };
  return { data, albedo: (name) => get(a, name), normal: (name) => get(n, name), scene, sceneNormal, room };
}

/** same hash as the painters: seeded, never Math.random */
export const hash = (x: number, y = 0, s = 0): number => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 2147001325)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
