/* The drowned nave, painted once: albedo (unlit) and data (normal, occlusion, plane) for hall-layer's light,
   and the few small pictures that move. Air coordinates: 0,0 = the top left of the room's air, 1 px = 1 room px. */

export const W = 576, H = 304;
/** where the four candle stands stand (air x), and the two censers' chains */
export const STANDS = [130, 238, 338, 446], CENSERS = [110, 466], STAND_TOP = 236;
export const WINDOWS = [144, 288, 432];
const PIERS = [72, 216, 360, 504], SPRING = 116, AR = 110, HALF = 60;

type RGB = [number, number, number];
const STONE: RGB[] = [[68, 58, 98], [76, 66, 108], [62, 54, 94], [82, 70, 112]], DEEP: RGB[] = [[50, 42, 78], [56, 48, 86], [46, 40, 72], [60, 50, 90]];
const MORTAR: RGB = [30, 22, 48], VOUS: RGB = [104, 90, 130], COL: RGB = [92, 80, 118], BONE: RGB = [176, 164, 144], BONE_D: RGB = [118, 108, 100], IRON: RGB = [112, 108, 140], HOLE: RGB = [20, 14, 32];
const GLASS: RGB[] = [[52, 100, 112], [78, 138, 136], [42, 74, 108], [66, 88, 132]];

export const hash = (x: number, y: number, s = 0): number => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 2147001325)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')!];
}

let made: { alb: HTMLCanvasElement; dat: HTMLCanvasElement } | null = null;
export function planes(): { alb: HTMLCanvasElement; dat: HTMLCanvasElement } {
  if (made) return made;
  const A = new Uint8ClampedArray(W * H * 4), D = new Uint8ClampedArray(W * H * 4);
  let mid = false;
  /* nx, ny -1..1 (y down); ao 0..1; glow = lit from within */
  const put = (x: number, y: number, c: RGB, nx = 0, ny = 0, ao = 1, glow = false): void => {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4; A[i] = c[0]; A[i + 1] = c[1]; A[i + 2] = c[2]; A[i + 3] = 255;
    D[i] = glow ? 0 : Math.max(8, 128 + nx * 120); D[i + 1] = 128 + ny * 120; D[i + 2] = (mid ? 136 : 0) + Math.max(0, Math.min(1, ao)) * 118; D[i + 3] = 255;
  };
  const box = (x: number, y: number, w: number, h: number, c: RGB, ao = 1): void => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c, i === 0 ? -0.55 : i === w - 1 ? 0.55 : 0, j === 0 ? -0.6 : j === h - 1 ? 0.6 : 0, ao); };
  /* a course of bricks: bevelled, each with its own tone, some chipped */
  const brick = (x: number, y: number, tones: RGB[], bw: number, bh: number, ao: number): void => {
    const row = Math.floor(y / bh), u = x + (row & 1) * (bw >> 1), col = Math.floor(u / bw), m = u - col * bw, n = y - row * bh, k = hash(col, row, 3);
    if (m === 0 || n === 0) { put(x, y, MORTAR, 0, 0, ao * 0.8); return; }
    if (k > 0.86 && m < 4 && n > bh - 4 && m + (bh - n) < 6) { put(x, y, MORTAR, 0, 0, ao); return; }
    put(x, y, tones[(k * tones.length) | 0], m === 1 ? -0.45 : m === bw - 1 ? 0.45 : 0, n === 1 ? -0.55 : n === bh - 1 ? 0.5 : 0, ao);
  };
  /* a pointed arch's inside: two circles; negative = outside, else px to the edge */
  const lancet = (x: number, y: number, cx: number, spring: number, half: number, r: number): number => {
    const dx = Math.abs(x - cx);
    if (y >= spring) return half - dx;
    return r - Math.hypot(dx + (r - half), y - spring);
  };

  /* ── far wall: spandrel stone, five bays, voussoirs, recesses ── */
  const bays = [0, 144, 288, 432, 576];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const bi = Math.max(0, Math.min(4, Math.round(x / 144))), cx = bays[bi], d = lancet(x, y, cx, SPRING, HALF, AR);
    if (d >= 0) brick(x, y, DEEP, 20, 9, d < 3 ? 0.42 : d < 9 && y < SPRING ? 0.62 : y > 248 ? 0.7 : 0.86);
    else if (d > -9) {
      const ang = Math.atan2(y - SPRING, Math.abs(x - cx) + (AR - HALF)), seg = y >= SPRING ? y / 12 : ang * AR / 12, joint = seg - Math.floor(seg) < 0.1;
      const sx = x < cx ? 1 : -1, q = -d;   /* the ring bevels: inner edge turns in, outer edge turns out */
      put(x, y, joint ? MORTAR : VOUS, q < 2.5 ? sx * 0.6 : q > 6.5 ? -sx * 0.5 : 0, q < 2.5 ? 0.45 : q > 6.5 ? -0.55 : 0, joint ? 0.6 : 0.95);
    } else brick(x, y, STONE, 24, 11, d > -13 ? 0.6 : 0.92);
  }
  /* a string course and the plinth tie the bays together */
  for (let x = 0; x < W; x++) {
    for (let j = 0; j < 5; j++) if (lancet(x, 0, bays[Math.max(0, Math.min(4, Math.round(x / 144)))], SPRING, HALF, AR) < 0) put(x, 168 + j, j === 4 ? MORTAR : VOUS, 0, j === 0 ? -0.7 : j === 3 ? 0.6 : 0, j === 4 ? 0.5 : 0.9);
    for (let j = 0; j < 14; j++) put(x, 290 + j, j === 0 ? VOUS : STONE[(hash(x / 32 | 0, 9) * 4) | 0], 0, j === 0 ? -0.75 : 0, j === 1 || x % 32 === 0 ? 0.55 : 0.75);
  }

  /* ── three windows: a stone frame, leaded cold glass, a foil over two lights ── */
  for (let w = 0; w < 3; w++) {
    const cx = WINDOWS[w], top = w === 1 ? 34 : 52, spring = top + 34, bot = 156, half = w === 1 ? 19 : 15, r = half * 1.7;
    const apex = spring - Math.sqrt(r * r - (r - half) * (r - half));
    for (let y = Math.floor(apex) - 5; y <= bot + 6; y++) for (let x = cx - half - 6; x <= cx + half + 6; x++) {
      const d = y > bot ? Math.min(bot - y, half - Math.abs(x - cx)) : lancet(x, y, cx, spring, half, r), sx = x < cx ? 1 : -1;
      if (y > bot) continue;
      if (d < -4) continue;
      if (d < 0) { put(x, y, VOUS, d > -2 ? sx * 0.65 : -sx * 0.5, d > -2 ? 0.5 : -0.5, 0.95); continue; }
      const ax = Math.abs(x - cx), foil = Math.hypot(ax, y - (spring - 6)), sub = lancet(ax, y, half / 2 - 0.5, spring + 16, half / 2 - 1.5, half * 0.75);
      const lead = d < 2 || ax < 1.5 || Math.abs(foil - half * 0.46) < 1.2 || (y > spring + 8 && Math.abs(sub) < 1.1) || (y > spring + 16 && (y - spring - 16) % 17 === 0);
      if (lead) { put(x, y, MORTAR, 0, 0, 0.9); continue; }
      /* panes: diamond quarries, a few broken out to the dark */
      const u = (x + y) >> 3, v2 = (x - y + 512) >> 3, k = hash(u, v2, w);
      if ((x + y) % 8 === 0 || (x - y + 512) % 8 === 0) put(x, y, MORTAR, 0, 0, 0.9);
      else if (k > 0.93) put(x, y, HOLE, 0, 0, 0.5);
      else put(x, y, GLASS[foil < half * 0.46 ? 1 : (k * 4) | 0], 0, 0, 1, true);
    }
    box(cx - half - 7, bot + 1, half * 2 + 15, 4, VOUS);
    for (let x = cx - half - 6; x <= cx + half + 6; x++) for (let j = 0; j < 3; j++) put(x, bot + 5 + j, MORTAR, 0, 0, 0.55);
  }

  /* ── burial niches: an arched hole, a sill, and what was left in it ── */
  const SKULL = ['..bbbbb..', '.bbbbbbb.', 'bbbbbbbbb', 'bkkbbbkkb', 'bkkbbbkkb', '.bbbkbbb.', '..bbbbb..', '..bkbkb..'];
  const URN = ['..ddd..', '...b...', '..bbb..', '.bbbbd.', 'bbbbbdd', 'bbbbbdd', '.bbbbd.', '.bbbdd.', '..bbd..', '.ddddd.'];
  const pic = (rows: string[], x: number, y: number): void => rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') put(x + i, y + j, row[i] === 'b' ? BONE : row[i] === 'd' ? BONE_D : HOLE, (i - row.length / 2) / row.length * 1.3, (j - rows.length / 2) / rows.length, row[i] === 'k' ? 0.5 : 0.82); });
  const niche = (cx: number, y: number, seed: number): void => {
    for (let j = -2; j <= 27; j++) for (let i = -13; i <= 13; i++) {
      const d = j > 26 ? -9 : lancet(i, j, 0, 10, 10, 13);
      if (j > 26) continue;
      if (d >= 0) put(cx + i, y + j, HOLE, 0, 0, d < 2 || j < 6 ? 0.45 : 0.8);
      else if (d > -3) put(cx + i, y + j, VOUS, i < 0 ? 0.55 : -0.55, j < 8 ? 0.45 : 0, 0.9);
    }
    box(cx - 13, y + 27, 27, 3, VOUS);
    for (let i = -12; i <= 12; i++) put(cx + i, y + 30, MORTAR, 0, 0, 0.5);
    const k = hash(seed, 77);
    if (k < 0.45) pic(SKULL, cx - 4, y + 19); else if (k < 0.62) pic(URN, cx - 3, y + 17); else if (k < 0.75) { pic(SKULL, cx - 8, y + 19); pic(URN, cx + 2, y + 17); } else if (k < 0.86) for (let i = -8; i < 8; i++) { put(cx + i, y + 25, BONE_D, 0, -0.4, 0.8); put(cx + i, y + 26, BONE_D, 0, 0.5, 0.6); if (Math.abs(i) > 5) put(cx + i, y + 24, BONE, 0, -0.6, 0.8); }
  };
  WINDOWS.forEach((cx, w) => { for (let k = -1; k <= 1; k++) { niche(cx + k * 31, 182, w * 7 + k + 2); niche(cx + k * 31, 226, w * 7 + k + 40); } });
  for (const cx of [27, 549]) for (let k = 0; k < 4; k++) niche(cx, 96 + k * 46, cx + k);

  /* damp: long dark runs down the stone */
  for (let s = 0; s < 26; s++) {
    let x = (hash(s, 1) * W) | 0; const y0 = (hash(s, 2) * 170) | 0, len = 20 + hash(s, 3) * 70, wd = 2 + ((hash(s, 4) * 3) | 0);
    for (let j = 0; j < len; j++) { if (hash(s, j >> 3, 5) > 0.72 && j % 8 === 0) x += hash(s, j, 6) > 0.5 ? 1 : -1; const w = Math.max(2, Math.round(wd * (1 - j / len * 0.6))); for (let i = 0; i < w; i++) { const o = ((y0 + j) * W + x + i) * 4; if (D[o] && D[o + 2] <= 118) D[o + 2] *= 0.72; } }
  }

  /* ── middle plane: columns, their ribs into the vault, candle stands ── */
  mid = true;
  PIERS.forEach((cx, p) => {
    /* ribs first: the capital sits over their feet */
    for (const side of [-1, 1]) for (let y = 0; y < 104; y++) {
      const R = 150, dy = 104 - y, x = cx + side * (R - Math.sqrt(R * R - dy * dy)), t = 7 - dy / 40;
      for (let i = 0; i < t; i++) { const q = i / (t - 1) * 2 - 1; put(Math.round(x - t / 2) + i, y, i === (t | 0) - 1 && side > 0 || i === 0 && side < 0 ? VOUS : COL, q * 0.8, 0.2, dy < 8 ? 0.7 : 0.95); }
    }
    for (let y = 114; y < 290; y++) for (let i = -10; i <= 10; i++) {
      const groove = i === -5 || i === 1 || i === 6, drum = (y - 114) % 44 === 0;
      put(cx + i, y, drum ? MORTAR : COL, Math.max(-0.92, Math.min(0.92, i / 10.5 + (groove ? 0.45 : i === -4 || i === 2 || i === 7 ? -0.4 : 0))), drum ? 0 : (y - 115) % 44 === 0 ? -0.6 : 0, drum ? 0.6 : groove ? 0.72 : y < 120 ? 0.6 : 1);
    }
    box(cx - 17, 100, 35, 5, VOUS); box(cx - 14, 105, 29, 4, COL); box(cx - 12, 109, 25, 5, COL, 0.8);
    for (let i = -10; i <= 9; i += 5) box(cx + i, 110, 3, 3, BONE_D, 0.7);
    box(cx - 13, 278, 27, 6, COL); box(cx - 16, 284, 33, 7, VOUS); box(cx - 19, 291, 39, 13, COL, 0.85);
    /* one crack per column, never the same */
    let x = cx - 6 + ((hash(p, 8) * 12) | 0); const y0 = 130 + ((hash(p, 9) * 90) | 0);
    for (let j = 0; j < 30 + hash(p, 10) * 30; j++) { if (j % 4 === 0) x += hash(p, j, 11) > 0.5 ? 1 : -1; if (Math.abs(x - cx) < 9) { put(x, y0 + j, MORTAR, 0, 0, 0.7); put(x + 1, y0 + j, COL, -0.7, 0, 1); } }
  });
  STANDS.forEach((cx) => {
    const T = STAND_TOP;
    box(cx - 1, T + 6, 3, 292 - T - 6, IRON); for (let y = T + 8; y < 292; y++) put(cx - 1, y, BONE_D, -0.6, 0, 1);
    for (const y of [T + 22, T + 46]) box(cx - 2, y, 5, 3, IRON);
    for (let j = 0; j < 12; j++) for (const sx of [-1, 1]) box(cx + sx * (1 + j * 0.8 | 0) - (sx < 0 ? 1 : 0), 292 + j, 2, 2, IRON, 0.9);
    for (let i = -11; i <= 11; i++) box(cx + i, T + 8 + Math.round(3 * (1 - (i / 11) ** 2)), 1, 2, IRON);
    for (const [dx, up] of [[-10, 0], [0, 4], [10, 0]]) {
      box(cx + dx - 3, T + 6 - up, 7, 2, IRON); for (let i = -3; i <= 3; i++) put(cx + dx + i, T + 6 - up, BONE_D, 0, -0.7, 1); if (up) box(cx - 1, T + 4, 3, 5, IRON);
      for (let j = 0; j < 7 + up / 2; j++) for (let i = -1; i <= 1; i++) put(cx + dx + i, T + 5 - up - j, i > 0 ? BONE_D : BONE, i * 0.7, j === 0 ? 0.4 : 0, 0.75);
    }
  });

  const out = (b: Uint8ClampedArray): HTMLCanvasElement => { const [cv, g] = canvas(W, H); const im = g.createImageData(W, H); im.data.set(b); g.putImageData(im, 0, 0); return cv; };
  return made = { alb: out(A), dat: out(D) };
}

/** what the flood shows of the nave: upside down, rows from the surface down, lit once (the moving lights are laid on live) */
export const DEPTH = 48;
export function mirrored(red: boolean): HTMLCanvasElement {
  const p = planes(), A = p.alb.getContext('2d')!.getImageData(0, 0, W, H).data, D = p.dat.getContext('2d')!.getImageData(0, 0, W, H).data;
  const [cv, g] = canvas(W, DEPTH), im = g.createImageData(W, DEPTH), out = im.data;
  const amb = red ? [0.62, 0.17, 0.3] : [0.42, 0.42, 0.74], moon = red ? [0.55, 0.12, 0.2] : [0.28, 0.6, 0.7], base = red ? [9, 2, 6] : [3, 5, 11];
  for (let d = 0; d < DEPTH; d++) for (let x = 0; x < W; x++) {
    const y = Math.max(0, Math.round(H - 49 - d * 1.75)), i = (y * W + x) * 4, o = (d * W + x) * 4, glass = !D[i], mid = D[i + 2] > 127, ao = glass ? 1 : (D[i + 2] - (mid ? 136 : 0)) / 118;
    let warm = 0, cold = 0;
    for (const s of STANDS) warm += Math.max(0, 1 - Math.hypot(x - s, y - STAND_TOP + 10) / 70) ** 2 * 2.2;
    for (const w of WINDOWS) cold += Math.max(0, 1 - Math.hypot(x - w, y - 110) / 110) ** 2 * 1.6;
    const up = glass ? 0 : -(D[i + 1] - 128) / 120, fade = Math.max(0.15, 0.9 - d / 62);
    for (let k = 0; k < 3; k++) {
      const L = glass ? 1.5 : amb[k] * (1.15 + up * 0.5) + warm * [1.05, 0.64, 0.42][k] + cold * moon[k];
      out[o + k] = base[k] + Math.min(80, A[i + k] * L * ao * (mid ? 1.15 : 0.8)) * fade;
    }
    out[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); return cv;
}

/** a candle flame, 3 held shapes; drawn over the hall unlit */
export function flame(i: number): HTMLCanvasElement {
  const [cv, g] = canvas(5, 9), rows = [['..c..', '..c..', '.cc..', '.cwc.', 'cwwc.', 'cwwwc', '.cwc.', '..c..'], ['...c.', '..c..', '..cc.', '.cwc.', '.cwwc', 'cwwwc', '.cwc.', '..c..'], ['.....', '..c..', '..cc.', '..wc.', '.cwwc', '.cwwc', '.cwc.', '..c..']][i];
  rows.forEach((r, j) => { for (let x = 0; x < 5; x++) if (r[x] !== '.') { g.fillStyle = r[x] === 'w' ? '#E6CFAE' : '#A8604A'; g.fillRect(x, j + 1, 1, 1); } });
  return cv;
}

/** a censer on its chain, leaning k (-2..2) steps; 24 x 132, hung from its top middle */
export function censer(k: number): HTMLCanvasElement {
  const [cv, g] = canvas(24, 132), r = (x: number, y: number, w: number, h: number, c: string): void => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const off = (y: number): number => 11 + Math.round(k * 2 * y / 120);
  for (let y = 0, n = 0; y < 106; y += 5, n++) { const x = off(y); if (n & 1) { r(x, y, 2, 6, '#2C2840'); r(x, y + 1, 1, 4, '#4A5A6A'); } else { r(x - 1, y, 4, 2, '#2C2840'); r(x - 1, y + 4, 4, 2, '#2C2840'); r(x - 1, y, 1, 6, '#4A5A6A'); r(x + 2, y, 1, 6, '#2C2840'); } }
  const x = off(116);
  r(x - 1, 104, 4, 3, '#3A3450'); r(x - 4, 107, 10, 2, '#4A4464'); r(x - 6, 109, 14, 2, '#3A3450'); r(x - 8, 111, 18, 3, '#565070'); r(x - 8, 111, 18, 1, '#6E7C8C');
  for (let j = 0; j < 9; j++) { const w = 9 - Math.round(j * j / 12); r(x + 1 - w, 114 + j, w * 2, 1, j < 1 ? '#1C1830' : '#2E2946'); r(x + 1 - w, 114 + j, 2, 1, '#5A6878'); }
  for (const dx of [-5, -1, 3]) { r(x + dx, 115, 3, 4, '#0D0A16'); r(x + dx, 117, 3, 2, '#9A5844'); }
  r(x - 2, 123, 6, 2, '#3A3450'); r(x - 1, 125, 4, 2, '#2E2946'); r(x, 127, 2, 4, '#3A3450');
  return cv;
}

/** a broken arch in ink for a top corner (the left one; mirrored for the right): 80 x 112 */
export function nearArch(): HTMLCanvasElement {
  const [cv, g] = canvas(80, 112), cx = 98, cy = 102, inR = 72, outR = 89;
  const px = (x: number, y: number, c: string): void => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
  for (let y = 0; y < 112; y++) for (let x = 0; x < 80; x++) {
    const d = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx) + Math.PI;   /* 0 at the wall, up to the break */
    const stone = (a * 11 | 0), t = (a * 11) % 1, end = 0.98 + (d > 81 ? 0.09 : 0) + (hash(x >> 2, y >> 2, 21) > 0.6 ? 0.04 : 0);
    if (d >= inR && d < outR && a >= 0 && a < end && y < 102) {
      const joint = t < 0.09 || Math.abs(d - 83) < 0.6;
      px(x, y, d < inR + 1.5 ? (joint ? '#2A2242' : '#6A568E') : d < inR + 3 ? '#2A2242' : d > outR - 1.5 ? '#33294C' : joint ? '#1C1630' : hash(stone, d > 83 ? 1 : 0, 22) > 0.5 ? '#07050C' : '#040308');
    }
    /* the impost it springs from: a moulded block let into the wall, and a corbel under it */
    if (x >= 4 && x < 34 - (y > 106 ? 3 : 0) && y >= 102 && y < 110) px(x, y, y === 102 ? '#6A568E' : y === 105 ? '#1C1630' : y > 106 ? '#040308' : '#0A0812');
    if (x >= 8 && x < 24 - (y - 110) * 6 && y >= 110) px(x, y, '#040308');
  }
  /* two stones of it still hang on the last joint */
  for (const [x, y, w, h] of [[63, 30, 5, 4], [66, 38, 3, 3]]) { g.fillStyle = '#040308'; g.fillRect(x, y, w, h); g.fillStyle = '#6A568E'; g.fillRect(x, y + h - 1, w, 1); }
  return cv;
}
