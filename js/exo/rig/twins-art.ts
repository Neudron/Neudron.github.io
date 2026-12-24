/* Small drawing tools shared by the twins rig and Draedon's: pooled line ink, silhouettes, art-px textures, the light rim. */
import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import { INK, type Stage } from '../gfx/stage.ts';
import { snap, warmLater, type Sheet } from './atlas.ts';

export const clamp = (v: number, lo = 0, hi = 1): number => v < lo ? lo : v > hi ? hi : v;
/** stable noise -1..1 */
export const noise = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
export const mix = (a: number, b: number, t: number, u = t < 0 ? 0 : t > 1 ? 1 : t): number =>
  ((((a >> 16) + ((b >> 16) - (a >> 16)) * u) | 0) << 16) | ((((a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * u) | 0) << 8) | (((a & 255) + ((b & 255) - (a & 255)) * u) | 0);
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** lines, blocks and diamonds out of white sprites: no allocation once warm */
export class Ink {
  c = new Container(); private a: Sprite[] = []; private n = 0; private add: boolean;
  constructor(add = false) { this.add = add; }
  private next(x: number, y: number, w: number, h: number, rot: number, ax: number, col: number, al: number): void {
    let s = this.a[this.n];
    if (!s) { s = new Sprite(Texture.WHITE); if (this.add) s.blendMode = 'add'; this.a.push(s); this.c.addChild(s); }
    this.n++; s.visible = true; s.anchor.set(ax, 0.5); s.position.set(x, y); s.scale.set(w / Texture.WHITE.width, h / Texture.WHITE.height); s.rotation = rot; s.tint = col; s.alpha = al;
  }
  begin(): void { this.n = 0; }
  block(x: number, y: number, size: number, col: number, al = 1): void { this.next(snap(x), snap(y), size, size, 0, 0.5, col, al); }
  dia(x: number, y: number, size: number, col: number, al = 1): void { this.next(snap(x), snap(y), size * 0.72, size * 0.72, Math.PI / 4, 0.5, col, al); }
  line(x0: number, y0: number, x1: number, y1: number, w: number, col: number, al = 1): void { this.next(x0, y0, Math.hypot(x1 - x0, y1 - y0), w, Math.atan2(y1 - y0, x1 - x0), 0, col, al); }
  end(): void { for (let i = this.n; i < this.a.length; i++) this.a[i].visible = false; }
}

const whites = new WeakMap<Sheet, Sheet>();
/** the sheet's white shape, for rims, flashes and afterimages; composited, so no pixel loop on a 4 Mpx sheet. The source until loaded. */
export function silhouette(s: Sheet): Sheet {
  const hit = whites.get(s); if (hit) return hit;
  if (!s.ready || !s.canvas) return s;
  const c = document.createElement('canvas'); c.width = s.canvas.width; c.height = s.canvas.height;
  const g = c.getContext('2d')!; g.drawImage(s.canvas, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  const source = new CanvasSource({ resource: c, scaleMode: 'nearest' });
  const w: Sheet = { ready: true, w: s.w, h: s.h, canvas: c, frames: s.frames.map((f) => new Texture({ source, frame: f.frame.clone() })) };
  whites.set(s, w); warmLater(w); return w;
}

/** a texture painted one texel = one art px: use it on a sprite at scale 2 */
export function artTex(w: number, h: number, paint: (px: (x: number, y: number, col: string) => void) => void): Texture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
  paint((x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); });
  return new Texture({ source: new CanvasSource({ resource: c, scaleMode: 'nearest' }) });
}

/** the nearest strong light as an art-px offset and ink; the storm's cold one from the upper left otherwise */
export const rimLight = { x: -2, y: -2, tone: 0x7c93b4, a: 0.6 };
export function rimFrom(st: Stage, x: number, y: number): void {
  let a = -2.2, tone = 0x7c93b4, al = 0.6;
  for (const l of st.lightsNear(x, y)) {
    const d = Math.hypot(l.x - x, l.y - y);
    if (d > l.r + 110 || l.p < 0.3 || d < 60) continue;   /* too near is its own muzzle */
    a = Math.atan2(l.y - y, l.x - x); tone = INK[l.tone]; al = Math.min(0.95, 0.4 + l.p * 0.55); break;
  }
  rimLight.x = Math.round(Math.cos(a) * 1.3) * 2; rimLight.y = Math.round(Math.sin(a) * 1.3) * 2; rimLight.tone = tone; rimLight.a = al;
}
