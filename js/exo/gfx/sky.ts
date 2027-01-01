/* Behind everything: a storm, far towers, the broken roof of a cathedral hangar, chains, rain, and two haze bands.
   Silhouettes are baked in art px (one texel = one art px); only offsets move. Lane F1. */
import { Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import type { Tone } from '../types.ts';
import { rng } from '../sim.ts';
import type { Sim } from '../sim.ts';
import { pix, quad, quadSrc, type Quad } from './post.ts';
import { INK } from './stage.ts';

const CLOUD = `uniform sampler2D uNoise;
uniform vec2 uCam, uView; uniform float uTime, uMood; uniform vec3 uTone;
uniform vec4 uBolt[3], uBeam[2];
vec3 ramp(float i, float m){
  vec3 a = i < 1.0 ? vec3(5,6,11) : i < 2.0 ? vec3(9,10,18) : i < 3.0 ? vec3(16,17,28) : i < 4.0 ? vec3(25,26,42) : i < 5.0 ? vec3(38,39,60) : i < 6.0 ? vec3(58,59,85) : i < 7.0 ? vec3(91,82,128) : vec3(172,160,204);
  /* Act 7 stays dark violet-black at the base and caps cloud red at #3E1018 / #8E1F22 so red telegraphs pop; bright crimson lives in the lightning. */
  vec3 b = i < 1.0 ? vec3(5,6,11) : i < 2.0 ? vec3(10,8,16) : i < 3.0 ? vec3(18,12,24) : i < 4.0 ? vec3(34,13,22) : i < 5.0 ? vec3(50,15,24) : i < 6.0 ? vec3(62,16,24) : i < 7.0 ? vec3(110,25,30) : vec3(142,31,34);
  return mix(a, b, m) / 255.0;
}
void main(){
  vec2 art = floor(vUV * uView) + 0.5, p = art + uCam;
  /* two decks of cloud, the near one faster; both warped by a slow third read */
  vec2 w = texture(uNoise, p / 610.0 + vec2(uTime * 0.006, 0.0)).gb - 0.5;
  float far = texture(uNoise, p / vec2(520.0, 270.0) + w * 0.12 + vec2(uTime * 0.0045, 0.0)).r;
  float near = texture(uNoise, p / vec2(330.0, 170.0) + w * 0.2 + vec2(uTime * 0.011, 0.13)).r;
  float fine = texture(uNoise, p / vec2(120.0, 80.0) + vec2(uTime * 0.02, 0.4)).g;
  float h = art.y / uView.y;
  float cover = smoothstep(0.86, 0.2, h);
  float dFar = smoothstep(0.38, 0.75, far + fine * 0.14 - 0.07), dNear = smoothstep(0.5, 0.72, near + fine * 0.22 - 0.11);
  float lv = 0.7 + dFar * 2.1 * cover;
  /* the near deck reads as bellies: lit rim underneath, dark mass above */
  float below = texture(uNoise, (p + vec2(0.0, 5.0)) / vec2(330.0, 170.0) + w * 0.2 + vec2(uTime * 0.011, 0.13)).r;
  lv = mix(lv, 1.15 + smoothstep(0.004, 0.03, near - below) * 2.3, dNear * cover);
  /* the far glow under the storm: it is what the towers and piers stand against */
  lv = max(lv, 0.6 + smoothstep(0.3, 0.78, h) * (3.9 + (far - 0.5) * 3.0 + (fine - 0.5) * 0.8));
  float bolt = 0.0;
  for (int i = 0; i < 3; i++) { vec4 b = uBolt[i]; if (b.z <= 0.0) continue;
    float d = length((art - b.xy) * vec2(0.8, 1.25)) + (fine - 0.5) * 80.0;
    bolt = max(bolt, b.z * clamp(1.0 - d / b.w, 0.0, 1.0)); }
  lv += bolt * (dNear * 6.5 + dFar * 4.0 + 1.2);
  /* sheets of rain crossing the hall, brighter when the sky fires behind them */
  float sx = art.x + art.y * 0.34, col = floor(sx / 2.0), hs = fract(sin(col * 12.9898) * 43758.5453);
  float sheet = smoothstep(0.46, 0.7, texture(uNoise, vec2(sx / 300.0 + uTime * 0.055, 0.62)).g);
  float drop = step(fract((art.y - uTime * (170.0 + hs * 90.0)) / 46.0 + hs * 7.0), 0.24) * step(hs, 0.45);
  lv += sheet * (0.3 + drop * (0.9 + bolt * 2.5));
  /* two searchlights of the machines below, sweeping the cloud */
  for (int i = 0; i < 2; i++) { vec4 s = uBeam[i]; vec2 d = art - s.xy;
    float off = abs(atan(d.x, -d.y) - s.z), k = 1.0 - off / s.w;
    if (k > 0.0) lv += (0.55 + min(k * 2.0, 1.0) * 0.8) * clamp(1.0 - length(d) / (uView.y * 1.15), 0.0, 1.0) * 1.5; }
  lv = clamp(floor(lv + bayer(art) * 0.9), 0.0, 7.0);
  vec3 c = ramp(lv, uMood * (1.0 - smoothstep(0.55, 0.92, h)));
  /* put Act 7's crimson into the lightning flashes instead of washing the sky */
  if (bolt > 0.04 && uMood > 0.01) {
    float bf = clamp(floor(bolt * 4.0 + bayer(art)) / 4.0, 0.0, 1.0);
    c = mix(c, vec3(0.88, 0.25, 0.18), bf * uMood * 0.72);
  }
  float horizon = smoothstep(0.45, 0.95, h);
  c = mix(c, uTone * 0.55, floor(horizon * 3.0 + bayer(art)) / 3.0 * 0.15);
  frag = vec4(c, 1.0);
}`;

/* the silhouettes, rim-lit from wherever the lightning or a lamp is: the edge that faces the light catches it */
const RIM = `uniform sampler2D uTex;
uniform vec2 uSize, uOff; uniform float uMood; uniform vec4 uBolt[3], uLamp[3];
float open(vec2 p){ return 1.0 - step(0.5, texture(uTex, p / uSize).a); }
float rim(vec2 art, vec2 to){ float len = length(to); if (len < 1e-4) return 0.05; vec2 d = to / len;
  return open(art + floor(d * 1.45 + 0.5)) > 0.5 ? 1.0 : open(art + floor(d * 2.9 + 0.5)) > 0.5 ? 0.4 : 0.05; }
void main(){
  vec2 art = floor(vUV * uSize) + 0.5, at = art + uOff;
  vec4 c = texture(uTex, art / uSize);
  if (c.a < 0.5) discard;
  float b4 = bayer(at), lit = 0.0, warm = 0.0;
  for (int i = 0; i < 3; i++) { vec4 b = uBolt[i]; if (b.z <= 0.0) continue;
    float k = clamp(1.3 - length((b.xy - at) * vec2(0.7, 1.0)) / (b.w * 1.9), 0.0, 1.0);
    if (k > 0.0) lit = max(lit, b.z * k * rim(art, b.xy - at)); }
  for (int i = 0; i < 3; i++) { vec4 l = uLamp[i]; if (l.w <= 0.0 || l.z <= 0.5) continue; float k = 1.0 - length((l.xy - at) * vec2(1.0, 0.75)) / l.z;
    if (k > 0.0) warm = max(warm, l.w * k * (rim(art, l.xy - at) * 0.8 + 0.2)); }
  vec3 boltCol = mix(vec3(0.46, 0.43, 0.70), vec3(0.84, 0.24, 0.20), uMood);
  vec3 col = c.rgb + boltCol * floor(lit * 5.0 + b4) / 5.0 + vec3(0.42, 0.27, 0.10) * floor(warm * 4.0 + b4) / 4.0;
  frag = vec4(col, 1.0);
}`;
export const SRC = [quadSrc('exoCloud', CLOUD), quadSrc('exoRim', RIM)];

/* overscan of every view-pinned layer, art px: parallax and shake never show an edge */
const OX = 24, OY = 20;

const noise = (): Texture => pix(256, 256, (g) => {
  const im = g.createImageData(256, 256), r = rng(91);
  const layer = (cells: number) => { const v = Array.from({ length: cells * cells }, () => r()); return (x: number, y: number) => {
    const fx = x / 256 * cells, fy = y / 256 * cells, ix = fx | 0, iy = fy | 0, sm = (t: number) => t * t * (3 - 2 * t), tx = sm(fx - ix), ty = sm(fy - iy);
    const at = (i: number, j: number) => v[((j % cells) * cells) + (i % cells)];
    return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
  }; };
  const fbm = (base: number) => { const l = [layer(base), layer(base * 2), layer(base * 4), layer(base * 8)]; return (x: number, y: number) => l[0](x, y) * 0.53 + l[1](x, y) * 0.27 + l[2](x, y) * 0.13 + l[3](x, y) * 0.07; };
  const a = fbm(4), b = fbm(8), c = fbm(3);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = (y * 256 + x) * 4; im.data[i] = a(x, y) * 255; im.data[i + 1] = b(x, y) * 255; im.data[i + 2] = c(x, y) * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
}, true, true);

type G = CanvasRenderingContext2D;
const box = (g: G, c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
/* a pointed window or spire cap, one column at a time */
function lancet(g: G, c: string, x: number, y: number, w: number, h: number): void {
  const half = w / 2;
  for (let i = 0; i < w; i++) { const d = Math.abs(i + 0.5 - half) / half, top = y + Math.round(d * d * w * 0.9); box(g, c, x + i, top, 1, y + h - top); }
}

/** far towers: a pale back row for air, then black ones with a few windows awake */
function towers(g: G, W: number, H: number): void {
  const r = rng(5), base = H * 0.86;
  /* the back row: no detail, one step off the sky, so no gap reads as a bright post */
  for (let x = -6; x < W; ) {
    const w = 9 + r.int(20), h = 26 + r.int(62), y = base - h;
    box(g, '#141524', x, y, w, H - y);
    for (let i = 0; i < w >> 1; i++) box(g, '#141524', x + i, y - i * 2, w - i * 2, 2);
    box(g, '#141524', x + (w >> 1), y - w - 9, 1, 10);
    x += w - r.int(5);
  }
  for (let x = -10; x < W; ) {
    const w = 14 + r.int(26), mid = Math.abs(x + w / 2 - W / 2) / (W / 2), h = (40 + r.int(70)) * (0.45 + mid * 1.1), y = base - h, cap = r.int(3), B = '#090A13';
    box(g, B, x, y, w, H - y); box(g, '#34355A', x, y, 1, H - y);
    if (cap === 0) { lancet(g, B, x + 3, y - w * 0.9, w - 6, w * 0.9 + 2); box(g, B, x + (w >> 1) - 1, y - w * 0.9 - 10, 1, 12); }
    else if (cap === 1) { for (let i = 0; i < (w - 4) / 2; i++) { box(g, B, x + 2 + i, y - i * 3 - 3, w - 4 - i * 2, 3); box(g, '#34355A', x + 2 + i, y - i * 3 - 3, 1, 3); } box(g, B, x + (w >> 1), y - w * 1.5 - 10, 1, 14); box(g, B, x + (w >> 1) - 2, y - w * 1.5 - 6, 5, 1); }
    else { box(g, B, x - 1, y - 3, w + 2, 3); box(g, '#34355A', x - 1, y - 3, w + 2, 1); for (let i = 0; i < w - 2; i += 5) box(g, B, x + i, y - 8, 3, 5); }
    for (const bx of [x - 3, x + w]) { box(g, B, bx, y + 8, 3, H); box(g, B, bx + 1, y + 2, 1, 6); }
    for (let wy = y + 8; wy < base - 8; wy += 13) for (let wx = x + 4; wx < x + w - 4; wx += 6) if (r() < 0.09) { const c = r() < 0.72 ? '#6E5422' : '#53409C'; lancet(g, c, wx, wy, 3, 6); box(g, B, wx + 1, wy + 3, 1, 1); }
    x += w + 2 + r.int(16);
  }
}

/** the hangar: piers, broken pointed ribs, trusses, a rose window with a hole in it, gantries at the floor */
function hall(g: G, W: number, H: number): void {
  const cx = Math.round(W / 2), r = rng(17), BODY = '#04050A', EDGE = '#232438', LIT = '#33344E';
  const spring = Math.round(H * 0.46);
  /* a rib: an arc of blocks from a pier towards the crown; `cut` leaves it broken */
  const rib = (side: number, foot: number, span: number, rise: number, th: number, cut: number) => {
    const n = 260; let jag = 0;
    for (let i = 0; i <= n * cut; i++) {
      const u = i / n, a = u * Math.PI / 2.25, x = cx + side * (foot - span * (1 - Math.cos(a)) / (1 - Math.cos(Math.PI / 2.25))), y = spring - rise * Math.sin(a) / Math.sin(Math.PI / 2.25);
      const t = Math.round(th * (1 - u * 0.45));
      if (u > cut - 0.04) jag = r.int(5) - 2;
      box(g, BODY, x - t / 2, y - t / 2 + jag, t, t); box(g, EDGE, x - t / 2, y - t / 2 + jag, t, 1);
      if (i % 22 === 0 && u < cut - 0.05) { box(g, EDGE, x - t / 2 - 1, y - t / 2 - 1, t + 2, 3); box(g, LIT, x - 1, y - 1, 2, 2); }
    }
  };
  const P = Math.max(214, Math.min(W / 2 - 26, 270));
  for (const s of [-1, 1]) {
    rib(s, P, P - 6, spring + 26, 11, s < 0 ? 1 : 0.62);
    rib(s, P - 34, P - 74, spring - 22, 7, s < 0 ? 0.48 : 0.9);
    rib(s, P + 44, 190, spring + 60, 8, 0.8);
  }
  /* the rose window, high and mostly gone */
  const ry = Math.round(H * 0.17), R = 40;
  for (let a = 0; a < 360; a += 1) {
    const rad = a * Math.PI / 180, gone = a > 20 && a < 118;
    if (!gone) { box(g, BODY, cx + Math.cos(rad) * R - 2, ry + Math.sin(rad) * R - 2, 5, 5); box(g, EDGE, cx + Math.cos(rad) * (R + 2), ry + Math.sin(rad) * (R + 2), 1, 1); box(g, EDGE, cx + Math.cos(rad) * 14, ry + Math.sin(rad) * 14, 1, 1); }
    if (a % 30 === 0 && !gone) for (let d = 14; d < R; d++) box(g, BODY, cx + Math.cos(rad) * d - 1, ry + Math.sin(rad) * d - 1, 2, 2);
  }
  /* what glass is left in it */
  for (let a = 0; a < 12; a++) {
    if (a >= 1 && a <= 4) continue;
    for (let d = 17; d < R - 4; d += 1) for (let q = 5; q < 26; q += 1) {
      const rad = (a * 30 + q) * Math.PI / 180;
      if (r() < 0.5 && (a % 3 === 0 || d % 7 > 2)) box(g, a % 3 === 0 ? '#2C2358' : '#151433', cx + Math.cos(rad) * d, ry + Math.sin(rad) * d, 1, 1);
    }
  }
  /* trusses across the top, snapped in the middle */
  for (const [y, gap] of [[26, 66], [9, 30]] as const) for (const s of [-1, 1]) {
    const from = gap + r.int(16), to = W / 2 + 12;
    box(g, BODY, cx + (s < 0 ? -to : from), y, to - from, 4); box(g, BODY, cx + (s < 0 ? -to : from), y + 11, to - from - 14, 3);
    box(g, EDGE, cx + (s < 0 ? -to : from), y, to - from, 1);
    for (let d = from + 4; d < to; d += 13) for (let k = 0; k < 11; k++) box(g, BODY, cx + s * (d + (d % 26 < 13 ? k : 11 - k)), y + 2 + k, 2, 1);
  }
  /* piers, and the arcades beyond them: a band of lancets on columns, the city seen through underneath */
  for (const s of [-1, 1]) {
    const px = cx + s * P, wall = s < 0 ? [0, px - 14] : [px + 14, W], sill = spring + 70;
    box(g, BODY, wall[0], spring - 40, wall[1] - wall[0], sill - spring + 40); box(g, EDGE, wall[0], sill, wall[1] - wall[0], 1);
    for (let x = s < 0 ? px - 48 : px + 14, i = 0; x > -40 && x < W + 6; x += s * 34, i++) {
      /* the arch under the band: spandrels eating into the gap from both columns */
      for (let k = 0; k < 13; k++) { const d = Math.round(22 * (1 - k / 13) ** 2) + 2; box(g, BODY, x, sill + k, Math.min(13, d), 1); box(g, BODY, x + 34 - Math.min(13, d), sill + k, Math.min(13, d), 1); }
      /* a column, or what is left of one */
      const gone = i % 5 === 3;
      box(g, BODY, x - 3, sill, 7, gone ? 22 + r.int(14) : H); if (!gone) { box(g, EDGE, x - 3, sill + 14, 1, H); box(g, BODY, x - 5, sill + 12, 11, 4); box(g, EDGE, x - 5, sill + 12, 11, 1); }
    }
    for (let x = s < 0 ? px - 40 : px + 26, i = 0; x > -20 && x < W + 6; x += s * 34, i++) {
      const top = spring - 16 - (i % 4 === 2 ? 12 : 0), h = sill - 8 - top;
      if (i % 4 === 3) { box(g, BODY, x - 3, spring - 78, 20, 80); lancet(g, BODY, x - 3, spring - 98, 20, 22); box(g, EDGE, x - 3, spring - 78, 1, 90); continue; }
      lancet(g, EDGE, x - 1, top - 1, 16, h + 2); lancet(g, i % 4 === 1 ? '#181332' : '#0E0F1C', x, top, 14, h);
      box(g, BODY, x + 6, top + 4, 2, h); for (let y = top + 22; y < top + h - 6; y += 18) box(g, BODY, x, y, 14, 2);
      if (i % 4 === 1) for (let k = 0; k < 9; k++) box(g, r() < 0.5 ? '#453684' : '#2C2358', x + 1 + r.int(12), top + 12 + r.int(h - 18), 1 + r.int(2), 1 + r.int(3));
      box(g, BODY, x - 12, spring - 58 + (i % 2) * 8, 8, 20);
    }
    box(g, BODY, px - 14, spring - 62, 28, H); box(g, BODY, px - 9, spring - 90, 18, 30); lancet(g, BODY, px - 9, spring - 112, 18, 24); box(g, BODY, px - 1, spring - 128, 2, 18);
    for (const dx of [-14, -5, 4]) { box(g, EDGE, px + dx, spring - 60, 1, H); }
    for (let y = spring - 62; y < H; y += 44) { box(g, BODY, px - 17, y, 34, 7); box(g, EDGE, px - 17, y, 34, 1); box(g, '#05060B', px - 17, y + 7, 34, 2); }
    /* a machine lamp on each pier, and a cable looping to it */
    box(g, EDGE, px - s * 19 - 3, spring + 6, 7, 10); box(g, '#8E1F22', px - s * 19 - 1, spring + 9, 3, 4); box(g, '#E0402E', px - s * 19, spring + 10, 1, 2);
    for (let i = 0; i < 70; i++) { const u = i / 70; box(g, BODY, px - s * (19 + u * 74), spring - 34 + Math.sin(u * Math.PI) * 30 + (1 - u) * 40 - u * 30, 2, 2); }
  }
  /* the floor: gantry rail, posts, grating, broken plates */
  const fy = Math.min(H - 26, Math.round(H * 0.9));
  box(g, BODY, 0, fy + 8, W, H); box(g, EDGE, 0, fy + 8, W, 1); box(g, EDGE, 0, fy - 4, W, 1); box(g, BODY, 0, fy - 3, W, 2);
  for (let x = 3; x < W; x += 17) { box(g, BODY, x, fy - 6, 3, 15); box(g, EDGE, x, fy - 6, 3, 1); }
  for (let x = 0; x < W; x += 5) box(g, '#10111C', x, fy + 11, 2, 3);
  for (let i = 0; i < 60; i++) { const x = r.int(W), w = 3 + r.int(14); box(g, BODY, x, fy + 5 - r.int(4), w, 6); box(g, EDGE, x, fy + 5 - r.int(4), w >> 1, 1); }
}

export class Sky {
  private root = new Container(); private haze = new Container();
  private noise = noise(); private cloud: Quad;
  private far: Quad; private near: Quad; private farTex: Texture | null = null; private nearTex: Texture | null = null;
  private trolley = pix(11, 9, (g) => { box(g, '#05060B', 0, 0, 11, 3); box(g, '#26273C', 0, 0, 11, 1); box(g, '#05060B', 4, 3, 3, 3); box(g, '#2A323E', 3, 5, 5, 2); box(g, '#E6C15A', 4, 7, 3, 1); box(g, '#FFF1B0', 5, 7, 1, 1); });
  private cone = pix(41, 46, (g) => {
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < 46; y++) for (let x = 0; x < 41; x++) if (Math.abs(x - 20) <= 1 + y * 0.42 && (1 - y / 46) * 0.62 > (B[(y % 4) * 4 + (x % 4)] + 0.5) / 16) box(g, '#96702A', x, y, 1, 1);
  });
  private cranes: { s: Sprite; c: Sprite; y: number; w: number; ph: number }[] = [];
  private dot = pix(1, 1, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1); });
  private link = pix(5, 6, (g) => { box(g, '#05060B', 0, 0, 5, 6); g.clearRect(0, 0, 1, 1); g.clearRect(4, 0, 1, 1); g.clearRect(0, 5, 1, 1); g.clearRect(4, 5, 1, 1); g.clearRect(2, 2, 1, 2); box(g, '#26273C', 0, 1, 1, 4); box(g, '#26273C', 1, 0, 3, 1); });
  private drop = pix(3, 9, (g) => { for (let i = 0; i < 9; i++) box(g, i > 5 ? '#5F7188' : '#414D5E', 2 - (i / 3 | 0), i, 1, 1); });
  private band = pix(256, 48, (g, w, h) => {
    const r = rng(33), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
      const t = x / w * Math.PI * 2, mid = h / 2 + Math.sin(t * 2) * 3 + Math.sin(t * 5 + 2), k = 1 - Math.abs(y - mid) / (18 + 5 * Math.sin(t * 3 + 1));
      if (k * 0.42 > (B[(y % 4) * 4 + (x % 4)] + 0.5) / 16 && r() < 0.98) box(g, '#23243A', x, y, 1, 1);
    }
  }, false, true);
  private hazeA: TilingSprite; private hazeB: TilingSprite;
  private chains: { x: number; y: number; n: number; phase: number; links: Sprite[] }[] = [];
  private rain: Sprite[] = []; private rx = new Float32Array(130); private ry = new Float32Array(130);
  private bolts = [{ x: 0, y: 0, t: 99, p: 0, r: 0 }, { x: 0, y: 0, t: 99, p: 0, r: 0 }, { x: 0, y: 0, t: 99, p: 0, r: 0 }];
  private nextBolt = 90; private bi = 0; private redT = 0; private calmT = 0; private mood = 0; private time = 0;
  private aw = 0; private ah = 0;

  constructor(sky: Container, haze: Container) {
    this.cloud = quad('exoCloud', CLOUD, {
      uCam: { value: new Float32Array(2), type: 'vec2<f32>' }, uView: { value: new Float32Array(2), type: 'vec2<f32>' }, uTime: { value: 0, type: 'f32' }, uMood: { value: 0, type: 'f32' },
      uTone: { value: new Float32Array(3), type: 'vec3<f32>' }, uBolt: { value: new Float32Array(12), type: 'vec4<f32>', size: 3 }, uBeam: { value: new Float32Array(8), type: 'vec4<f32>', size: 2 }
    }, { uNoise: this.noise.source });
    const rim = () => quad('exoRim', RIM, {
      uSize: { value: new Float32Array(2), type: 'vec2<f32>' }, uOff: { value: new Float32Array(2), type: 'vec2<f32>' }, uMood: { value: 0, type: 'f32' },
      uBolt: { value: new Float32Array(12), type: 'vec4<f32>', size: 3 }, uLamp: { value: new Float32Array(12), type: 'vec4<f32>', size: 3 }
    }, { uTex: this.dot.source });
    this.far = rim(); this.near = rim();
    this.hazeA = new TilingSprite({ texture: this.band, width: 8, height: 48 }); this.hazeB = new TilingSprite({ texture: this.band, width: 8, height: 48 });
    this.hazeA.scale.set(2); this.hazeB.scale.set(2); this.hazeA.alpha = 0.55; this.hazeB.alpha = 0.55;
    this.root.addChild(this.cloud.view, this.far.view);
    for (let i = 0; i < this.rx.length; i++) { const s = new Sprite(this.drop); s.scale.set(2); s.alpha = i % 3 ? 0.22 : 0.4; this.rain.push(s); this.root.addChild(s); this.rx[i] = Math.random(); this.ry[i] = Math.random(); }
    this.root.addChild(this.near.view);
    const r = rng(8);
    for (let c = 0; c < 6; c++) {
      const n = 14 + r.int(20), links = Array.from({ length: n }, () => { const s = new Sprite(this.link); s.scale.set(2); this.root.addChild(s); return s; });
      this.chains.push({ x: [-236, -168, -96, 120, 196, 248][c], y: -6, n, phase: r() * 7, links });
    }
    for (const [y, w, ph] of [[31, 0.11, 0.4], [14, -0.07, 2.6], [31, 0.053, 4.4]]) {
      const s = new Sprite(this.trolley), c = new Sprite(this.cone); s.scale.set(2); c.scale.set(2); c.alpha = 0.5; this.root.addChild(c, s); this.cranes.push({ s, c, y, w, ph });
    }
    sky.addChild(this.root); this.haze.addChild(this.hazeA, this.hazeB); haze.addChild(this.haze);
  }
  private resize(aw: number, ah: number): void {
    this.aw = aw; this.ah = ah;
    const W = aw + OX * 2, H = ah + OY * 2, old = [this.farTex, this.nearTex];
    this.farTex = pix(W, H, towers); this.nearTex = pix(W, H, hall);
    for (const [q, t] of [[this.far, this.farTex], [this.near, this.nearTex]] as const) { q.mesh.shader!.resources.uTex = t.source; q.u.uSize[0] = W; q.u.uSize[1] = H; }
    for (const t of old) t?.destroy(true);
    this.hazeA.width = this.hazeB.width = W;
    this.cloud.u.uView[0] = W; this.cloud.u.uView[1] = H;
  }
  event(s: string): void { if (s === 'flash') this.strike(1, 340); else if (s === 'red') { this.redT = 600; this.strike(1, 280); } else if (s === 'calm') { this.redT = 0; this.calmT = 300; } }
  private strike(p: number, r: number): void {
    const b = this.bolts[this.bi++ % 3]; b.t = 0; b.p = p; b.r = r;
    b.x = this.aw * (0.08 + Math.random() * 0.84); b.y = this.ah * (0.06 + Math.random() * 0.34);
  }
  /** ox,oy: where logical 0,0 lands in the art target. cx,cy: the camera's drift in art px (whole) */
  draw(s: Sim, aw: number, ah: number, ox: number, oy: number, cx: number, cy: number, ticks: number, still: boolean, calm: boolean): void {
    if (aw !== this.aw || ah !== this.ah) this.resize(aw, ah);
    this.time += ticks / 60; this.redT -= ticks; this.calmT -= ticks;
    this.mood += (Math.min(1, s.mood + (this.redT > 0 ? 0.7 : 0)) - this.mood) * Math.min(1, 0.02 * ticks);
    /* top-left of a layer that moves by k of the camera, in logical px */
    const W = aw + OX * 2, H = ah + OY * 2;
    const lx = (k: number) => (-ox - OX - Math.round(cx * k)) * 2, ly = (k: number) => (-oy - OY - Math.round(cy * k)) * 2;
    this.cloud.rect(lx(0.15), ly(0.15), W * 2, H * 2);
    const u = this.cloud.u; u.uTime = still ? 3 : this.time; u.uMood = this.mood;
    const tn = INK[s.tone as Tone] ?? INK.violet; u.uTone[0] = (tn >> 16 & 255) / 255; u.uTone[1] = (tn >> 8 & 255) / 255; u.uTone[2] = (tn & 255) / 255;
    if ((this.nextBolt -= ticks) <= 0) { if (this.calmT <= 0) this.strike(0.55 + Math.random() * 0.45, 160 + Math.random() * 190); this.nextBolt = (45 + Math.random() * 120) * (1 - this.mood * 0.5); }
    for (let i = 0; i < 3; i++) {
      const b = this.bolts[i]; b.t += ticks;
      /* two flickers and a tail, stepped */
      const e = calm ? Math.max(0, 1 - Math.floor(b.t / 8) / 6) : b.t < 3 ? 1 : b.t < 6 ? 0.25 : b.t < 12 ? 0.9 : b.t < 20 ? 0.6 : b.t < 32 ? 0.38 : b.t < 46 ? 0.2 : b.t < 62 ? 0.08 : 0;
      u.uBolt[i * 4] = b.x; u.uBolt[i * 4 + 1] = b.y; u.uBolt[i * 4 + 2] = e * b.p * (calm ? 0.35 : 1); u.uBolt[i * 4 + 3] = b.r;
    }
    const t = still ? 3 : this.time;
    /* searchlights from the floor, one each side */
    for (let i = 0; i < 2; i++) { const a = i * 4; u.uBeam[a] = W * (i ? 0.84 : 0.16); u.uBeam[a + 1] = H * 0.94; u.uBeam[a + 2] = (i ? -1 : 1) * (0.28 + 0.34 * Math.sin(t * (i ? 0.23 : 0.31) + i * 2)); u.uBeam[a + 3] = 0.075; }
    /* cranes on the trusses, lamps down */
    const lamps = this.near.u.uLamp;
    for (let i = 0; i < 3; i++) {
      const c = this.cranes[i], x = Math.round(aw / 2 + Math.sin(t * c.w + c.ph) * aw * 0.46), y = c.y - Math.round(cy * 0.55), blink = Math.sin(t * 3 + i * 2) > -0.7;
      c.s.position.set((x - ox - 5) * 2, (y - oy) * 2); c.c.position.set((x - ox - 20) * 2, (y + 8 - oy) * 2); c.c.visible = blink;
      lamps[i * 4] = x + OX; lamps[i * 4 + 1] = y + 12 + OY; lamps[i * 4 + 2] = 92; lamps[i * 4 + 3] = blink ? 0.7 : 0.2;
    }
    this.far.u.uLamp.fill(0); for (let i = 0; i < 3; i++) this.far.u.uLamp[i * 4 + 2] = 1;
    for (const [q, k, ky] of [[this.far, 0.35, 0.3], [this.near, 0.7, 0.55]] as const) {
      q.rect(lx(k), ly(ky), W * 2, H * 2);
      q.u.uOff[0] = (lx(k) - lx(0.15)) / 2; q.u.uOff[1] = (ly(ky) - ly(0.15)) / 2; q.u.uMood = this.mood; q.u.uBolt.set(u.uBolt);
    }
    const X = lx(0.5), Y = ly(0.4);
    for (let i = 0; i < this.rain.length; i++) {
      const sp = i % 3 ? 7 : 10;
      if (!still) { this.ry[i] += sp * ticks / H; this.rx[i] -= sp * ticks / 3 / W; if (this.ry[i] > 1) { this.ry[i] -= 1; this.rx[i] = Math.random() * 1.1; } if (this.rx[i] < 0) this.rx[i] += 1; }
      this.rain[i].position.set(X + Math.round(this.rx[i] * W) * 2, Y + Math.round(this.ry[i] * H) * 2);
    }
    /* chains hang from the roof, so they ride with the view like it does */
    const mid = (Math.round(aw / 2 - cx * 0.85) - ox) * 2;
    for (const c of this.chains) for (let i = 0; i < c.n; i++) {
      const sway = still ? 0 : Math.round(Math.sin(this.time * 0.9 + c.phase + i * 0.05) * (i / c.n) * (2 + this.mood * 3));
      c.links[i].position.set(mid + (c.x + sway - 2) * 2, (c.y - oy + i * 5 - Math.round(cy * 0.6)) * 2);
    }
    this.hazeA.position.set(lx(0.6), (Math.round(ah * 0.3) - oy - Math.round(cy * 0.5)) * 2); this.hazeB.position.set(lx(0.9), (Math.round(ah * 0.74) - oy - Math.round(cy * 0.8)) * 2);
    this.hazeA.tilePosition.x = still ? 0 : Math.floor(this.time * 3); this.hazeB.tilePosition.x = still ? 90 : 90 - Math.floor(this.time * 5);
  }
  release(): void {
    this.cloud.destroy(); this.far.destroy(); this.near.destroy(); this.root.destroy({ children: true }); this.haze.destroy({ children: true });
    for (const t of [this.noise, this.farTex, this.nearTex, this.dot, this.link, this.drop, this.band, this.trolley, this.cone]) t?.destroy(true);
  }
}
