/* Sprite sheets. Files in img/act4/exo/ are half size (1 px = 1 art px); on load each is put through Scale2x, so a texture px is
   1 logical px again and every offset in the mods' source ports as written. Draw with scale 1 in world space, nearest, angles through snapA():
   the art target halves it back, and turned sprites keep clean edges (the RotSprite idea). */
import { CanvasSource, Rectangle, Sprite, Texture } from 'pixi.js';
import { TAU } from '../types.ts';

export interface Sheet { ready: boolean; w: number; h: number; frames: Texture[]; canvas: HTMLCanvasElement | null; pixels?: Uint8ClampedArray | null; }
const all = new Map<string, Sheet>();

/** Scale2x (EPX): doubles pixel art without blur */
export function scale2xPixels(img: CanvasImageSource, w: number, h: number): { canvas: HTMLCanvasElement; pixels: Uint8ClampedArray } {
  const a = document.createElement('canvas'); a.width = w; a.height = h;
  const g = a.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
  const S = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer), out = new ImageData(w * 2, h * 2), D = new Uint32Array(out.data.buffer);
  const w2 = w * 2;
  for (let y = 0; y < h; y++) {
    const rowS = y * w, rowD = (y * 2) * w2;
    const hasUp = y > 0, hasDn = y < h - 1;
    for (let x = 0; x < w; x++) {
      const i = rowS + x, p = S[i], A = hasUp ? S[i - w] : p, B = x < w - 1 ? S[i + 1] : p, C = x ? S[i - 1] : p, E = hasDn ? S[i + w] : p, o = rowD + x * 2;
      D[o] = C === A && C !== E && A !== B ? A : p; D[o + 1] = A === B && A !== C && B !== E ? B : p;
      D[o + w2] = E === C && E !== B && C !== A ? C : p; D[o + w2 + 1] = B === E && B !== A && E !== C ? E : p;
    }
  }
  const c = document.createElement('canvas'); c.width = w2; c.height = h * 2;
  c.getContext('2d', { willReadFrequently: true })!.putImageData(out, 0, 0);
  return { canvas: c, pixels: out.data };
}
export function scale2x(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  return scale2xPixels(img, w, h).canvas;
}
/** a sheet of cols x rows equal frames, read down the columns first (Terraria's ExoMech order) unless byRow. Frames are empty until it has loaded. */
export function sheet(name: string, cols = 1, rows = 1, byRow = false): Sheet {
  const key = name + '/' + cols + 'x' + rows, hit = all.get(key); if (hit) return hit;
  const s: Sheet = { ready: false, w: 0, h: 0, frames: Array.from({ length: cols * rows }, () => Texture.EMPTY), canvas: null, pixels: null }; all.set(key, s);
  const im = new Image();
  im.onload = () => {
    const res = scale2xPixels(im, im.width, im.height);
    const c = s.canvas = res.canvas, src = new CanvasSource({ resource: c, scaleMode: 'nearest' }), w = s.w = c.width / cols, h = s.h = c.height / rows;
    s.pixels = res.pixels;
    for (let i = 0; i < cols * rows; i++) { const x = byRow ? i % cols : Math.floor(i / rows), y = byRow ? Math.floor(i / cols) : i % rows; s.frames[i] = new Texture({ source: src, frame: new Rectangle(x * w, y * h, w, h) }); }
    s.ready = true;
  };
  im.src = 'img/act4/exo/' + name + '.png';
  return s;
}
let left = 5; const up = new Set<Sheet>(), extra: Sheet[] = [];
/** a repainted sheet that will be needed later: sent to the card in its turn */
export const warmLater = (s: Sheet): void => { extra.push(s); };
/** once a frame: a few ms of repainting allowed, and one more loaded sheet sent to the graphics card before anything needs it */
export function warmSheets(renderer: any): void {
  left = 5;
  for (const s of [...all.values(), ...extra]) if (s.ready && !up.has(s)) { up.add(s); renderer?.texture?.initSource?.(s.frames[0].source); return; }
}
const made = new WeakMap<Sheet, Map<string, Sheet>>();
/** a repainted copy with the same frames (palette swaps, rim masks), made once. The source itself until that has loaded, or for the frames in which there is no time left to paint: ask again next frame */
export function derive(src: Sheet, key: string, paint: (px: Uint8ClampedArray, w: number, h: number) => void): Sheet {
  if (!src.ready || !src.canvas) return src;
  let by = made.get(src); if (!by) made.set(src, by = new Map());
  const hit = by.get(key); if (hit) return hit;
  if (left <= 0) return src;
  const t0 = performance.now();
  const c = document.createElement('canvas'), w = c.width = src.canvas.width, h = c.height = src.canvas.height, g = c.getContext('2d')!;
  let d: ImageData;
  if (src.pixels && src.pixels.length === w * h * 4) {
    d = new ImageData(new Uint8ClampedArray(src.pixels), w, h);
  } else {
    g.drawImage(src.canvas, 0, 0);
    d = g.getImageData(0, 0, w, h);
  }
  paint(d.data, w, h); g.putImageData(d, 0, 0);
  const source = new CanvasSource({ resource: c, scaleMode: 'nearest' });
  const s: Sheet = { ready: true, w: src.w, h: src.h, canvas: c, pixels: d.data, frames: src.frames.map((f) => new Texture({ source, frame: f.frame.clone() })) };
  by.set(key, s); left -= performance.now() - t0; return s;
}
/** 64 headings */
export const snapA = (a: number): number => Math.round(a / TAU * 64) * TAU / 64;
/** whole art px */
export const snap = (v: number): number => Math.round(v / 2) * 2;
export function sprite(ax = 0.5, ay = 0.5): Sprite { const s = new Sprite(); s.anchor.set(ax, ay); return s; }
export function loaded(): boolean { for (const s of all.values()) if (!s.ready) return false; return true; }
