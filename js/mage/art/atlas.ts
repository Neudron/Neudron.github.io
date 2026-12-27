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

export async function sheets(base: string): Promise<Sheets> {
  const [data, him, himN, scene, sceneNormal, room] = await Promise.all([atlas(base), image(base + 'him.png'), image(base + 'him-normal.png'),
    image(base + 'scene.png'), image(base + 'scene-normal.png'), image(base + 'room.png')]);
  const a = new Map<string, Texture>(), n = new Map<string, Texture>();
  for (const [name, [x, y, w, h]] of Object.entries(data.frames)) { a.set(name, cut(him, x, y, w, h)); n.set(name, cut(himN, x, y, w, h)); }
  const get = (m: Map<string, Texture>, name: string): Texture => { const t = m.get(name); if (!t) throw new Error('mage art: no frame ' + name); return t; };
  return { data, albedo: (name) => get(a, name), normal: (name) => get(n, name), scene, sceneNormal, room };
}

/** same hash as the painters: seeded, never Math.random */
export const hash = (x: number, y = 0, s = 0): number => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 2147001325)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
