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
/** relay room (breaker 4): perforated switchgear steel and a worn ochre warning band */
export const relayWall = () => tex(64, 96, (g) => {
  R(g, '#4e485c', 0, 0, 64, 96);
  plate(g, '#5a5268', 0, 8, 32, 46); plate(g, '#4b4557', 32, 8, 32, 46);
  for (let y = 14; y < 48; y += 6) for (let x = 4; x < 60; x += 6) { g.globalAlpha = 0.42; R(g, '#100c18', x, y, 2, 3); }
  g.globalAlpha = 1;
  R(g, '#201a2a', 0, 56, 64, 8);
  for (let x = -8; x < 72; x += 12) { g.fillStyle = '#8b6f3d'; g.fillRect(x, 57, 6, 5); }
  g.globalAlpha = 0.45; R(g, '#120e18', 0, 57, 64, 5); g.globalAlpha = 1;
  plate(g, '#464054', 0, 64, 64, 24);
  for (let x = 6; x < 60; x += 14) { rivet(g, x, 68); rivet(g, x, 83); }
  R(g, '#16111e', 0, 88, 64, 8); R(g, '#17121f', 0, 0, 64, 8);
  age(g, 64, 96, 18);
});
/** east hall (breaker 2): vertical conduit channels and dark tarnished plates */
export const eastWall = () => tex(64, 136, (g) => {
  R(g, '#564d68', 0, 0, 64, 136);
  for (let x = 0; x < 64; x += 16) { R(g, '#221c2e', x + 1, 0, 3, 136); R(g, '#84789c', x + 4, 0, 2, 136); }
  for (const y of [24, 68, 106]) { plate(g, '#665b78', 0, y, 64, 10); rivet(g, 6, y + 4); rivet(g, 28, y + 4); rivet(g, 56, y + 4); }
  R(g, '#17121f', 0, 129, 64, 7); R(g, '#3d344e', 0, 130, 64, 2);
  age(g, 64, 136, 20);
});
/** door hall: pale worn plaster with a faint faded magenta stripe */
export const doorWall = () => tex(64, 136, (g) => {
  R(g, '#665f76', 0, 0, 64, 136);
  for (let y = 0; y < 128; y += 64) { plate(g, '#6b647d', 0, y, 64, 64); }
  g.globalAlpha = 0.28; R(g, '#a83c8e', 0, 92, 64, 6); R(g, '#221629', 0, 98, 64, 2); g.globalAlpha = 1;
  R(g, '#17121f', 0, 129, 64, 7); R(g, '#453b54', 0, 130, 64, 2);
  age(g, 64, 136, 18);
});
/** painted zone/breaker stencil sign above each breaker */
export const stencil = (label: string) => tex(48, 24, (g) => {
  R(g, '#181322', 0, 0, 48, 24);
  g.strokeStyle = '#7e7394'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, 47, 23);
  g.fillStyle = '#ece5f8'; g.font = 'bold 16px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 24, 13);
  age(g, 48, 24, 4);
}, false);
/** switchgear cabinet front for the relay room: plinth, door seam, louvers and a tiny status pixel */
export const cabinet = () => tex(32, 64, (g) => {
  R(g, '#3f394c', 0, 0, 32, 64);
  plate(g, '#4f485e', 2, 2, 28, 54);
  R(g, '#181322', 15, 4, 2, 50);
  for (let y = 10; y < 28; y += 3) { R(g, '#181322', 5, y, 8, 1); R(g, '#181322', 19, y, 8, 1); }
  for (let y = 40; y < 50; y += 3) { R(g, '#181322', 5, y, 8, 1); R(g, '#181322', 19, y, 8, 1); }
  R(g, '#5ff2ff', 22, 34, 2, 2);
  R(g, '#201a2a', 0, 56, 32, 8);
  age(g, 32, 64, 6);
}, false);
export const rough = (c: string) => tex(32, 32, (g) => { R(g, c, 0, 0, 32, 32); age(g, 32, 32, 5); });
