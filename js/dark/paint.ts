/* The maze's surfaces, painted once into small canvases: chunky texels, nearest-sampled, lit by the lamp. */
import * as THREE from 'three';
let seed = 7;
export const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
type G = CanvasRenderingContext2D;
export function tex(w: number, h: number, fn: (g: G) => void, tile = true): any {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!; fn(g);   /* kept in memory: a canvas on the graphics card can reach three.js empty */
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace;
  if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const R = (g: G, c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, Math.max(1, w | 0), Math.max(1, h | 0)); };
/** grain, damp streaks and chipped spots over a finished surface */
function age(g: G, w: number, h: number, n: number) {
  for (let i = 0; i < w * h * 0.16; i++) { g.globalAlpha = 0.05 + rnd() * 0.12; R(g, rnd() < 0.62 ? '#000' : '#d8ccff', rnd() * w, rnd() * h, 1, 1); }
  for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h * 0.6; g.globalAlpha = 0.1 + rnd() * 0.16; R(g, '#05030a', x, y, 1 + rnd() * 2, h * (0.15 + rnd() * 0.5)); }
  for (let i = 0; i < n; i++) { g.globalAlpha = 0.5; R(g, '#0b0812', rnd() * w, rnd() * h, 2 + rnd() * 3, 1 + rnd() * 2); }
  g.globalAlpha = 1;
}
/** a plate with a lit top-left edge and a dark bottom-right one */
function plate(g: G, c: string, x: number, y: number, w: number, h: number) {
  R(g, '#1a1524', x, y, w, h); R(g, c, x + 1, y + 1, w - 2, h - 2);
  g.globalAlpha = 0.22; R(g, '#fff', x + 1, y + 1, w - 2, 1); R(g, '#fff', x + 1, y + 1, 1, h - 2);
  g.globalAlpha = 0.45; R(g, '#000', x + 1, y + h - 2, w - 2, 1); R(g, '#000', x + w - 2, y + 1, 1, h - 2); g.globalAlpha = 1;
}
const rivet = (g: G, x: number, y: number) => { R(g, '#0c0912', x, y, 2, 2); R(g, '#b6abc9', x, y, 1, 1); };

/** 2.4 m x 3 m: skirting, lower plates, the trim at the waist, lath with conduit, cornice */
export const wall = () => tex(64, 80, (g) => {
  R(g, '#6d6680', 0, 0, 64, 80);
  plate(g, '#756e88', 0, 10, 32, 32); plate(g, '#6a637c', 32, 10, 32, 32);
  for (let y = 13; y < 40; y += 4) { g.globalAlpha = 0.25; R(g, '#000', 2, y, 60, 1); } g.globalAlpha = 1;
  R(g, '#221c2e', 0, 42, 64, 6); R(g, '#938aa8', 0, 43, 64, 2); R(g, '#4b4459', 0, 45, 64, 2);
  plate(g, '#5d566f', 0, 48, 21, 25); plate(g, '#645d76', 21, 48, 22, 25); plate(g, '#5a536b', 43, 48, 21, 25);
  for (const x of [3, 17, 24, 39, 46, 60]) { rivet(g, x, 51); rivet(g, x, 69); }
  R(g, '#17121f', 0, 73, 64, 7); R(g, '#3c364a', 0, 74, 64, 2);
  R(g, '#17121f', 0, 0, 64, 9); R(g, '#4d465c', 0, 2, 64, 4);
  age(g, 64, 80, 14);
});
/** 2.4 m x 5.2 m, for the halls */
export const tallWall = () => tex(64, 136, (g) => {
  R(g, '#5f5872', 0, 0, 64, 136);
  for (let y = 0; y < 128; y += 32) { const o = (y / 32) % 2 ? 0 : 16; plate(g, y % 64 ? '#625b75' : '#6a637d', o, y, 48, 32); plate(g, '#575069', (o + 48) % 64, y, 16, 32); rivet(g, o + 3, y + 3); rivet(g, o + 43, y + 3); rivet(g, o + 3, y + 27); rivet(g, o + 43, y + 27); }
  R(g, '#221c2e', 0, 98, 64, 6); R(g, '#938aa8', 0, 99, 64, 2); R(g, '#17121f', 0, 129, 64, 7); R(g, '#3c364a', 0, 130, 64, 2);
  age(g, 64, 136, 22);
});
export const ceiling = () => tex(64, 64, (g) => {
  R(g, '#3b3548', 0, 0, 64, 64); for (let x = 0; x < 64; x += 16) { R(g, '#16111e', x, 0, 3, 64); R(g, '#575068', x + 3, 0, 1, 64); } age(g, 64, 64, 8);
});
export const ductSkin = () => tex(32, 32, (g) => {
  R(g, '#7f7892', 0, 0, 32, 32); for (let x = 0; x < 32; x += 8) { R(g, '#2a2436', x, 0, 2, 32); R(g, '#b7aecb', x + 2, 0, 1, 32); } age(g, 32, 32, 7);
});
/** the floor of the old dark room, one and the same picture, worn down */
export const floor = (img: HTMLImageElement) => tex(80, 80, (g) => {
  for (const [x, y] of [[0, 0], [40, 0], [0, 40], [40, 40]]) g.drawImage(img, x, y);
  g.globalAlpha = 0.35; R(g, '#2a2338', 0, 0, 80, 80); g.globalAlpha = 1; age(g, 80, 80, 16);
});
export const rough = (c: string) => tex(32, 32, (g) => { R(g, c, 0, 0, 32, 32); age(g, 32, 32, 5); });
