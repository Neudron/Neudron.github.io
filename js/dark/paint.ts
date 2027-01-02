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
function age(g: G, w: number, h: number, n: number, tint = '#d8ccff') {
  for (let i = 0; i < w * h * 0.16; i++) { g.globalAlpha = 0.05 + rnd() * 0.12; R(g, rnd() < 0.65 ? '#000' : tint, rnd() * w, rnd() * h, 1, 1); }
  for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h * 0.55; g.globalAlpha = 0.12 + rnd() * 0.18; R(g, '#04020a', x, y, 1 + rnd() * 2, h * (0.18 + rnd() * 0.52)); }
  for (let i = 0; i < n; i++) { g.globalAlpha = 0.5; R(g, '#090710', rnd() * w, rnd() * h, 2 + rnd() * 3, 1 + rnd() * 2); }
  g.globalAlpha = 1;
}
/** top and bottom grime/shadow bands so walls seat into the floor and ceiling */
function seamAO(g: G, w: number, h: number, top = 7, bot = 10) {
  for (let i = 0; i < top; i++) { g.globalAlpha = (1 - i / top) * 0.36; R(g, '#05030b', 0, i, w, 1); }
  for (let i = 0; i < bot; i++) { g.globalAlpha = (1 - i / bot) * 0.48; R(g, '#040209', 0, h - 1 - i, w, 1); }
  g.globalAlpha = 1;
}
/** a plate with a lit top-left edge and a dark bottom-right one */
function plate(g: G, c: string, x: number, y: number, w: number, h: number) {
  R(g, '#161220', x, y, w, h); R(g, c, x + 1, y + 1, w - 2, h - 2);
  g.globalAlpha = 0.24; R(g, '#f0e8ff', x + 1, y + 1, w - 2, 1); R(g, '#f0e8ff', x + 1, y + 1, 1, h - 2);
  g.globalAlpha = 0.5; R(g, '#000', x + 1, y + h - 2, w - 2, 1); R(g, '#000', x + w - 2, y + 1, 1, h - 2); g.globalAlpha = 1;
}
const rivet = (g: G, x: number, y: number) => { R(g, '#0a0710', x, y, 2, 2); R(g, '#beb2d4', x, y, 1, 1); };

/** 2.4 m x 3 m: bruised-violet corridors — skirting, lower plates, trim at waist, ribbed lath, cornice */
export const wall = () => tex(64, 80, (g) => {
  R(g, '#5a516c', 0, 0, 64, 80);
  plate(g, '#665d7a', 0, 10, 32, 32); plate(g, '#5b526e', 32, 10, 32, 32);
  for (let y = 13; y < 40; y += 4) { g.globalAlpha = 0.28; R(g, '#080510', 2, y, 60, 1); } g.globalAlpha = 1;
  R(g, '#1c1628', 0, 42, 64, 6); R(g, '#8f84a8', 0, 43, 64, 2); R(g, '#3d354c', 0, 45, 64, 2);
  plate(g, '#514964', 0, 48, 21, 25); plate(g, '#58506b', 21, 48, 22, 25); plate(g, '#4e4660', 43, 48, 21, 25);
  for (const x of [3, 17, 24, 39, 46, 60]) { rivet(g, x, 51); rivet(g, x, 69); }
  R(g, '#130e1c', 0, 73, 64, 7); R(g, '#362e46', 0, 74, 64, 2);
  R(g, '#130e1c', 0, 0, 64, 9); R(g, '#443c54', 0, 2, 64, 4);
  age(g, 64, 80, 16); seamAO(g, 64, 80, 8, 11);
});
/** 2.4 m x 5.2 m, for the pillar halls and waiting room: deeper mortar contrast so pillars sculpt out of black */
export const tallWall = () => tex(64, 136, (g) => {
  R(g, '#4d4660', 0, 0, 64, 136);
  for (let y = 0; y < 128; y += 32) {
    const o = (y / 32) % 2 ? 0 : 16;
    plate(g, y % 64 ? '#564e6a' : '#5e5673', o, y, 48, 32);
    plate(g, '#49425b', (o + 48) % 64, y, 16, 32);
    rivet(g, o + 3, y + 3); rivet(g, o + 43, y + 3); rivet(g, o + 3, y + 27); rivet(g, o + 43, y + 27);
  }
  R(g, '#1c1628', 0, 98, 64, 6); R(g, '#8c81a4', 0, 99, 64, 2); R(g, '#130e1c', 0, 129, 64, 7); R(g, '#342c44', 0, 130, 64, 2);
  age(g, 64, 136, 24); seamAO(g, 64, 136, 12, 14);
});
export const ceiling = () => tex(64, 64, (g) => {
  R(g, '#2e283c', 0, 0, 64, 64);
  for (let x = 0; x < 64; x += 16) { R(g, '#120d1a', x, 0, 3, 64); R(g, '#4e4660', x + 3, 0, 1, 64); }
  for (let y = 0; y < 64; y += 32) { R(g, '#15101e', 0, y, 64, 2); }
  age(g, 64, 64, 9);
});
/** sheet-metal duct: joints across the way you crawl, rust running down from them, nothing to read distance by but those joints */
export const ductSkin = () => tex(64, 64, (g) => {
  R(g, '#3a3b42', 0, 0, 64, 64);
  for (const y of [0, 32]) { R(g, '#0c0c10', 0, y, 64, 2); R(g, '#5d5e66', 0, y + 2, 64, 2); R(g, '#1c1c22', 0, y + 4, 64, 1); for (let x = 5; x < 64; x += 9) rivet(g, x, y + 2); }
  for (let i = 0; i < 26; i++) { const y = rnd() < 0.5 ? 5 : 37; g.globalAlpha = 0.1 + rnd() * 0.25; R(g, rnd() < 0.5 ? '#3a1f12' : '#08070a', rnd() * 64, y, 1 + rnd() * 2, 4 + rnd() * 22); }
  g.globalAlpha = 1; age(g, 64, 64, 5, '#b8c4d4');
});
/** the floor of the old dark room, one and the same picture, worn down with darker seams */
export const floor = (img: HTMLImageElement) => tex(80, 80, (g) => {
  for (const [x, y] of [[0, 0], [40, 0], [0, 40], [40, 40]]) g.drawImage(img, x, y);
  g.globalAlpha = 0.4; R(g, '#221c30', 0, 0, 80, 80); g.globalAlpha = 1;
  g.globalAlpha = 0.35; for (const k of [0, 40]) { R(g, '#08060e', k, 0, 1, 80); R(g, '#08060e', 0, k, 80, 1); } g.globalAlpha = 1;
  age(g, 80, 80, 18);
});
/** relay room (breaker 4): cold industrial blue-steel switchgear and a crisp worn amber hazard chevron band */
export const relayWall = () => tex(64, 96, (g) => {
  R(g, '#404e62', 0, 0, 64, 96);
  plate(g, '#4c5c72', 0, 8, 32, 46); plate(g, '#3e4c60', 32, 8, 32, 46);
  for (let y = 14; y < 48; y += 6) for (let x = 4; x < 60; x += 6) { g.globalAlpha = 0.48; R(g, '#0a0e16', x, y, 2, 3); }
  g.globalAlpha = 1;
  /* diagonal worn amber/ochre caution stripe */
  R(g, '#181a24', 0, 55, 64, 10);
  g.save(); g.beginPath(); g.rect(0, 56, 64, 8); g.clip();
  g.fillStyle = '#c28c32';
  for (let x = -12; x < 76; x += 12) {
    g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 6, 64); g.lineTo(x + 11, 56); g.lineTo(x + 5, 56); g.closePath(); g.fill();
  }
  g.restore();
  g.globalAlpha = 0.28; R(g, '#100c14', 0, 56, 64, 8); g.globalAlpha = 1;
  plate(g, '#3a4658', 0, 65, 64, 23);
  for (let x = 6; x < 60; x += 14) { rivet(g, x, 69); rivet(g, x, 83); }
  R(g, '#121620', 0, 88, 64, 8); R(g, '#121620', 0, 0, 64, 8);
  age(g, 64, 96, 18, '#b8d4ee'); seamAO(g, 64, 96, 8, 10);
});
/** east hall (breaker 2): vertical conduit channels, tarnished brass clamps, deep shadow recesses */
export const eastWall = () => tex(64, 136, (g) => {
  R(g, '#4b455f', 0, 0, 64, 136);
  for (let x = 0; x < 64; x += 16) { R(g, '#1b1626', x + 1, 0, 3, 136); R(g, '#7f7499', x + 4, 0, 2, 136); R(g, '#322b42', x + 6, 0, 1, 136); }
  for (const y of [24, 68, 106]) {
    plate(g, '#5d5370', 0, y, 64, 10);
    for (let x = 2; x < 64; x += 16) R(g, '#8c724c', x, y + 2, 5, 6);
    rivet(g, 11, y + 4); rivet(g, 27, y + 4); rivet(g, 59, y + 4);
  }
  R(g, '#130e1c', 0, 129, 64, 7); R(g, '#383049', 0, 130, 64, 2);
  age(g, 64, 136, 22); seamAO(g, 64, 136, 10, 12);
});
/** door hall: cool pale plaster with a clearer faded magenta band & dark floor grounding */
export const doorWall = () => tex(64, 136, (g) => {
  R(g, '#5c556e', 0, 0, 64, 136);
  for (let y = 0; y < 128; y += 64) plate(g, '#645c78', 0, y, 64, 64);
  g.globalAlpha = 0.42; R(g, '#b83c98', 0, 90, 64, 7); R(g, '#221429', 0, 97, 64, 2); g.globalAlpha = 1;
  R(g, '#140f1e', 0, 129, 64, 7); R(g, '#413752', 0, 130, 64, 2);
  age(g, 64, 136, 18); seamAO(g, 64, 136, 12, 13);
});
/** painted zone/breaker/corridor stencil sign */
export const stencil = (label: string, accent = '#ece5f8') => tex(48, 24, (g) => {
  R(g, '#161220', 0, 0, 48, 24);
  g.strokeStyle = '#6f6588'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, 47, 23);
  g.fillStyle = accent; g.font = 'bold 14px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 24, 13);
  age(g, 48, 24, 4);
}, false);
/** switchgear cabinet front for the relay room: plinth, door seam, louvers, latch, and cyan+amber LEDs */
export const cabinet = () => tex(32, 64, (g) => {
  R(g, '#343e4e', 0, 0, 32, 64);
  plate(g, '#445166', 2, 2, 28, 54);
  R(g, '#121620', 15, 4, 2, 50);
  for (let y = 10; y < 28; y += 3) { R(g, '#111520', 5, y, 8, 1); R(g, '#111520', 19, y, 8, 1); }
  for (let y = 40; y < 50; y += 3) { R(g, '#111520', 5, y, 8, 1); R(g, '#111520', 19, y, 8, 1); }
  R(g, '#8896ac', 12, 31, 2, 6);
  R(g, '#5ff2ff', 22, 33, 2, 2); R(g, '#ffb84d', 19, 33, 2, 2);
  R(g, '#181c26', 0, 56, 32, 8);
  age(g, 32, 64, 6, '#b8d4ee');
}, false);
/** perforated dark steel floor trench grate */
export const grateTex = () => tex(32, 32, (g) => {
  R(g, '#12151e', 0, 0, 32, 32);
  for (let y = 0; y < 32; y += 4) R(g, '#465062', 0, y, 32, 1);
  for (let x = 0; x < 32; x += 8) R(g, '#546074', x, 0, 2, 32);
  R(g, '#282e3a', 0, 0, 32, 2); R(g, '#282e3a', 0, 30, 32, 2);
  age(g, 32, 32, 5, '#a8b8cc');
});
/** hickory wood grain with dark rubber lower grip for Toby's claw hammer */
export const woodTex = () => tex(16, 64, (g) => {
  R(g, '#7e593d', 0, 0, 16, 64);
  for (let x = 0; x < 16; x += 2) { g.globalAlpha = 0.14 + rnd() * 0.16; R(g, x % 4 ? '#4a311e' : '#a87d59', x, 0, 1, 64); }
  g.globalAlpha = 1;
  /* dark taped lower grip band */
  R(g, '#1d1a24', 0, 38, 16, 22);
  for (let y = 40; y < 58; y += 4) R(g, '#312c3c', 0, y, 16, 1);
  age(g, 16, 64, 4, '#d4b494');
}, false);
/** dark recessed bezel for waiting-room wall switches so they read as physical hardware */
export const switchPlate = () => tex(16, 24, (g) => {
  plate(g, '#4d465e', 0, 0, 16, 24);
  R(g, '#1b1624', 5, 7, 6, 10);
  rivet(g, 7, 2); rivet(g, 7, 20);
}, false);
/** open doorway portal blaze: blazing white-cyan core radiating into cyan-magenta frame */
export const doorBlaze = () => tex(64, 96, (g) => {
  const rad = g.createRadialGradient(32, 46, 3, 32, 48, 52);
  rad.addColorStop(0, '#ffffff');
  rad.addColorStop(0.28, '#cdfcff');
  rad.addColorStop(0.62, '#62e8ff');
  rad.addColorStop(0.88, '#9a6aff');
  rad.addColorStop(1, '#d83cc0');
  g.fillStyle = rad; g.fillRect(0, 0, 64, 96);
  /* soft horizontal scan glow bands for retro depth */
  for (let y = 0; y < 96; y += 4) { g.globalAlpha = 0.08; R(g, '#ffffff', 0, y, 64, 1); }
  g.globalAlpha = 1;
}, false);
/** soft warm radial halo sprite for the held work lamp bulb (pure warm tungsten, zero lavender clash) */
export const haloTex = () => tex(32, 32, (g) => {
  const rad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  rad.addColorStop(0, 'rgba(255,246,222,0.95)');
  rad.addColorStop(0.38, 'rgba(255,212,146,0.44)');
  rad.addColorStop(0.74, 'rgba(235,168,94,0.14)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 32, 32);
}, false);
/** soft radial contact shadow decal for chairs and props */
export const shadowTex = () => tex(32, 32, (g) => {
  const rad = g.createRadialGradient(16, 16, 2, 16, 16, 15);
  rad.addColorStop(0, 'rgba(3,2,6,0.88)');
  rad.addColorStop(0.58, 'rgba(4,2,8,0.58)');
  rad.addColorStop(1, 'rgba(4,2,8,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 32, 32);
}, false);
/** faint night-site aperture seen above the smashed Cosmolight hole */
export const aboveTex = () => tex(32, 32, (g) => {
  const rad = g.createRadialGradient(16, 16, 2, 16, 16, 20);
  rad.addColorStop(0, '#a892dc');
  rad.addColorStop(0.55, '#685598');
  rad.addColorStop(1, '#261e3a');
  g.fillStyle = rad; g.fillRect(0, 0, 32, 32);
  g.globalAlpha = 0.2;
  for (let y = 0; y < 32; y += 4) R(g, '#0a0714', 0, y, 32, 1);
  g.globalAlpha = 1;
}, false);
/** damp dark floor sheen puddle decal */
export const puddleTex = () => tex(32, 32, (g) => {
  g.clearRect(0, 0, 32, 32);
  g.fillStyle = 'rgba(18, 22, 34, 0.72)';
  g.beginPath(); g.ellipse(16, 16, 13, 9, 0.25, 0, 6.28); g.fill();
  g.fillStyle = 'rgba(10, 12, 20, 0.55)';
  g.beginPath(); g.ellipse(18, 15, 8, 5, -0.2, 0, 6.28); g.fill();
}, false);
/** post-catch burnt-wire & wax drag scuff mark */
export const scuffTex = () => tex(32, 32, (g) => {
  g.clearRect(0, 0, 32, 32);
  for (let i = 0; i < 6; i++) {
    g.strokeStyle = i % 2 ? 'rgba(18,12,24,0.82)' : 'rgba(120,86,34,0.42)';
    g.lineWidth = 1 + (i % 2);
    g.beginPath(); g.moveTo(3 + i * 2, 4 + i * 3); g.lineTo(26 - i, 14 + i * 2.4); g.stroke();
  }
}, false);
/** crumpled circuit paper scrap for environmental storytelling */
export const paperTex = () => tex(16, 20, (g) => {
  R(g, '#c4b89c', 0, 0, 16, 20);
  R(g, '#8e826a', 0, 0, 16, 1); R(g, '#8e826a', 0, 19, 16, 1);
  for (const y of [4, 7, 11, 14]) R(g, '#4a4338', 3, y, 7 + ((y * 3) % 4), 1);
  R(g, '#3e6a7c', 10, 13, 3, 3);
}, false);
export const rough = (c: string) => tex(32, 32, (g) => { R(g, c, 0, 0, 32, 32); age(g, 32, 32, 5); });
/** planks nailed into a box somebody never came back for */
export const crateTex = () => tex(48, 48, (g) => {
  R(g, '#3a2c20', 0, 0, 48, 48);
  for (let y = 0; y < 48; y += 12) { R(g, ['#4a3828', '#433223', '#503d2b', '#3f2f22'][y / 12], 0, y, 48, 11); R(g, '#0d0806', 0, y + 11, 48, 1); g.globalAlpha = 0.25; for (let k = 0; k < 5; k++) R(g, '#150d08', rnd() * 40, y + 1 + rnd() * 9, 6 + rnd() * 18, 1); g.globalAlpha = 1; }
  for (const x of [0, 42]) { R(g, '#2b2018', x, 0, 6, 48); for (let y = 5; y < 48; y += 12) rivet(g, x + 2, y); }
  age(g, 48, 48, 8, '#c8b090');
});
/** a hand that was burnt when it held on to the wall, and what the fingers did on the way down */
export const soot = () => tex(48, 48, (g) => {
  const x = 15, y = 8; g.globalAlpha = 0.8;
  for (let k = 0; k < 5; k++) { const fx = x + k * 4 - (k === 0 ? 3 : 0), top = [9, 3, 0, 1, 5][k]; R(g, '#030204', fx, y + top, 2, 14 - top); for (let d = 0; d < 26 - k * 3; d++) { g.globalAlpha = 0.5 * (1 - d / 28); R(g, '#050307', fx + (d % 7 ? 0 : 1), y + 14 + d, 2, 1); } g.globalAlpha = 0.8; }
  R(g, '#030204', x - 1, y + 12, 18, 9); R(g, '#030204', x + 1, y + 21, 13, 3);
}, false);
/** what comes out of the seams when nobody has opened a window for forty years: black, and it runs */
export const rot = () => tex(64, 64, (g) => {
  for (let k = 0; k < 26; k++) { const x = 8 + rnd() * 48, y = rnd() * rnd() * 34, r = 3 + rnd() * 9; g.globalAlpha = 0.3 + rnd() * 0.5; R(g, '#040305', x - r, y - r * 0.6, r * 2, r * 1.2); R(g, '#040305', x - r * 0.6, y - r, r * 1.2, r * 2); }
  for (let k = 0; k < 15; k++) { const x = 6 + rnd() * 52, n = 12 + rnd() * 40; for (let y = 0; y < n; y++) { g.globalAlpha = 0.95 * (1 - y / n); R(g, '#030204', x + (Math.sin(y * 0.3 + k) > 0.7 ? 1 : 0), 8 + y, k % 3 ? 1 : 2, 1); } }
}, false);
/** the skin of the water */
export const ripple = () => tex(96, 96, (g) => { R(g, '#06080c', 0, 0, 96, 96); for (let k = 0; k < 150; k++) { g.globalAlpha = 0.2 + rnd() * 0.6; R(g, rnd() < 0.2 ? '#46566c' : '#1a2230', rnd() * 96, Math.floor(rnd() * 96), 3 + rnd() * 16, 1); } });
