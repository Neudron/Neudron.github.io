/* Bakes the mage's art from the reference pictures (codixel: reference -> pixels -> parts).
     node scripts/mage/build.mjs [--debug <dir>]
   writes img/act4/mage/{him,him-normal,scene,scene-normal,room}.png and him.json.
   Normal sheets: R,G = normal, B = 50 * light mode (0 stone, 1 him, 2 table, 3 self lit, 4 ware). */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const P = createRequire(import.meta.url)(process.env.CODIXEL || process.env.HOME + '/git/tools/codixel/core/pixel.js');
const ROOT = path.resolve(import.meta.dirname, '../..'), REF = ROOT + '/plans/dungeon-mage/ref/', OUT = ROOT + '/img/act4/mage/';
const DBG = process.argv.includes('--debug') ? process.argv[process.argv.indexOf('--debug') + 1] : null;
fs.mkdirSync(OUT, { recursive: true });

const buf = (w, h) => new P.Buf(w, h);
const hash = (x, y, s = 0) => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 2147001325)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const R = (p) => p & 255, G = (p) => (p >>> 8) & 255, B = (p) => (p >>> 16) & 255, A = (p) => p >>> 24;
const rgb = (c, a = 255) => ((a << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
const WAX = [[150, 138, 118], [184, 172, 148], [206, 196, 172], [120, 106, 98]], MORTAR = [30, 22, 48];

/* ── polygons ─────────────────────────────────────────────── */
const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

/* ── him, full size ───────────────────────────────────────── */
/* the eighteen candles he wears, at the flame (ref px). Order = the order they stay lit: the first is the last to go out,
   so the two under the brim come first and the face still reads with one. */
const FLAMES = [[619, 222], [573, 217], [486, 331], [845, 321], [777, 541], [535, 455], [533, 68], [709, 98], [523, 344], [812, 346], [504, 386], [828, 404], [651, 128], [715, 190], [441, 399], [902, 405], [758, 188], [870, 380]];
const EYES = [[641, 320], [703, 320]], K = 0.345, OX = Math.round(320 - 672 * K), OY = -10, TABLE = 664;
const HAT = [[470, 30], [770, 30], [775, 300], [720, 300], [690, 278], [655, 266], [622, 276], [592, 298], [560, 322], [470, 322]];
const HOOD = [[560, 300], [592, 298], [655, 266], [720, 300], [775, 300], [815, 330], [800, 470], [760, 540], [700, 480], [640, 480], [590, 520], [545, 450], [535, 370]];
const BEARD = [[572, 345], [612, 318], [640, 345], [672, 362], [706, 345], [735, 318], [772, 378], [768, 440], [785, 500], [772, 560], [748, 600], [728, 640], [730, 690], [610, 690], [598, 640], [574, 600], [540, 562], [562, 470], [568, 400]];
const HAND_L = [[456, 652], [470, 630], [495, 627], [530, 631], [568, 640], [592, 653], [615, 668], [630, 680], [631, 700], [626, 716], [616, 730], [600, 734], [587, 736], [575, 722], [566, 737], [548, 735], [539, 706], [525, 682], [500, 670], [468, 668]];
const HAND_R = [[890, 620], [872, 632], [840, 631], [815, 638], [798, 648], [774, 664], [748, 678], [728, 694], [727, 709], [745, 713], [766, 695], [792, 681], [784, 700], [776, 724], [774, 742], [794, 745], [808, 722], [822, 727], [834, 714], [846, 701], [862, 692], [888, 682], [902, 666], [896, 640]];
const DECK = [[690, 708], [698, 694], [758, 668], [802, 682], [800, 702], [752, 740], [698, 726]];
/* index and middle finger lie over the deck: these px of the deck's box are hand */
const OVER = [[[745, 676], [776, 660], [802, 646], [818, 662], [794, 682], [766, 699], [746, 716], [725, 711], [727, 693]], [[786, 690], [806, 698], [798, 746], [772, 746], [776, 722]]];
const overDeck = (x, y) => OVER.some((q) => inside(q, x, y));
const onDeck = (x, y) => inside(DECK, x, y) && !overDeck(x, y);
const SLEEVE_L = [[296, 720], [345, 640], [480, 636], [472, 668], [458, 692], [352, 720]];
const SLEEVE_R = [[868, 636], [1000, 640], [1056, 708], [990, 718], [884, 670]];
/* fingers of the left hand: knuckle y, tip y */
const FINGERS = [
  { poly: [[534, 666], [557, 668], [578, 712], [574, 740], [548, 740], [536, 710]], y0: 668, y1: 734 },
  { poly: [[558, 658], [582, 654], [604, 700], [602, 736], [580, 738], [566, 702]], y0: 658, y1: 732 },
  { poly: [[579, 650], [604, 648], [630, 700], [628, 732], [606, 732], [592, 694]], y0: 650, y1: 726 }];

const src = P.load(REF + 'mage-a-wax.png'), W = src.w, H = src.h;

/* the hat's crown, inside its edge: warm candlelight on the cloth must not be taken for glow */
const CROWN = [[600, 66], [646, 82], [686, 124], [722, 172], [742, 242], [770, 318], [570, 318], [592, 225], [596, 140], [572, 108]];
function keyed() {
  const bg = src.px[0], near = (p, t) => Math.abs(R(p) - R(bg)) <= t && Math.abs(G(p) - G(bg)) <= t && Math.abs(B(p) - B(bg)) <= t;
  const out = new Uint8Array(W * H), q = [];
  for (let x = 0; x < W; x++) q.push(x);
  for (let y = 0; y < H; y++) q.push(y * W, y * W + W - 1);
  while (q.length) { const i = q.pop(); if (i < 0 || i >= W * H || out[i] || !near(src.px[i], 6)) continue; out[i] = 1; q.push(i + 1, i - 1, i + W, i - W); }
  /* the glow round each flame is warm on a cool ground: eat it from the background inwards */
  const lights = FLAMES.concat(EYES.slice(0, 0));
  const inGlow = (x, y) => lights.some(([fx, fy]) => Math.hypot(x - fx, y - fy + 6) < 40 && y < fy + 32);
  const q2 = [];
  for (let i = 0; i < W * H; i++) if (out[i]) q2.push(i + 1, i - 1, i + W, i - W);
  while (q2.length) {
    const i = q2.pop(); if (i < 0 || i >= W * H || out[i]) continue;
    const p = src.px[i], x = i % W, y = (i / W) | 0;
    const stem = lights.some(([fx, fy]) => Math.abs(x - fx) < 15 && y > fy + 8 && y < fy + 48);
    if (!inGlow(x, y) || inside(CROWN, x, y) || !(near(p, 16) || !stem && (R(p) >= B(p) - 1 && Math.max(R(p), G(p), B(p)) < 150))) continue;
    out[i] = 1; q2.push(i + 1, i - 1, i + W, i - W);
  }
  return out;
}

/** him, cut out, flames taken off (they are drawn live, so they can go out) */
function cutFull() {
  const bgm = keyed(), b = new P.Buf(W, H); b.px.set(src.px);
  for (let i = 0; i < W * H; i++) if (bgm[i]) b.px[i] = 0;
  const lum = (p) => (R(p) * 3 + G(p) * 6 + B(p)) / 10;
  for (let y = TABLE; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, p = b.px[i];
    if (!p) continue;
    const keep = inside(DECK, x, y) || inside(SLEEVE_L, x, y) && B(p) >= R(p) - 9 || inside(SLEEVE_R, x, y) && B(p) >= R(p) - 9
      || (inside(HAND_L, x, y) || inside(HAND_R, x, y)) || inside(BEARD, x, y) && lum(p) > 105;
    if (!keep) b.px[i] = 0;
  }
  const hole = [];
  for (const [fx, fy] of FLAMES) for (let y = fy - 34; y <= fy + 14; y++) for (let x = fx - 14; x <= fx + 14; x++) {
    const i = y * W + x, p = b.px[i];
    if (!p || Math.hypot((x - fx) / 10, (y - fy + 8) / 22) > 1) continue;
    if (R(p) > 110 && R(p) - B(p) > 52 || R(p) > 225 && G(p) > 200 && y < fy + 6) { b.px[i] = 0; hole.push(i); }
  }
  for (const [ex, ey] of EYES) for (let y = ey - 26; y <= ey + 18; y++) for (let x = ex - 18; x <= ex + 18; x++) if (Math.hypot((x - ex) / 18, (y - ey + 4) / 22) <= 1) b.px[y * W + x] = rgb([9, 6, 11]);
  /* a flame that stood against him left a hole: fill from the rim. One that stood against the dark stays clear. */
  const open = new Set(hole);
  for (let n = 0; n < 40 && open.size; n++) {
    const add = [];
    for (const i of open) {
      const nb = [i + 1, i - 1, i + W, i - W].filter((j) => b.px[j]);
      if (nb.length >= 3) add.push([i, b.px[nb[n % nb.length]]]);
    }
    if (!add.length) break;
    for (const [i, p] of add) { b.px[i] = p; open.delete(i); }
  }
  return b;
}

/* ── pose edits, at full size ─────────────────────────────── */
const handMask = (b, poly) => { const o = new P.Buf(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inside(poly, x, y)) { const p = b.px[y * W + x]; if (p) o.px[y * W + x] = p; } return o; };
/** bend fingers of a hand: lift > 0 raises the tip, < 0 curls it under */
function fingers(hand, list, lift) {
  const o = new P.Buf(W, H); o.px.set(hand.px);
  for (const f of list) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inside(f.poly, x, y)) o.px[y * W + x] = 0;
    for (let y = 600; y < H - 1; y++) for (let x = 440; x < 660; x++) {
      if (!inside(f.poly, x, y) || !hand.px[y * W + x]) continue;
      const t = Math.max(0, Math.min(1, (y - f.y0) / (f.y1 - f.y0))), ny = y - Math.round(lift * t * t);
      o.px[ny * W + x] = hand.px[y * W + x];
      if (lift < 0) o.px[(ny - 1) * W + x] = hand.px[y * W + x];
    }
  }
  return o;
}
/* his left hand, seen in a mirror, sits on the right cuff: one whole hand with nothing under it */
const mirrored = (hand) => { const o = new P.Buf(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o.px[y * W + x] = hand.px[y * W + W - 1 - x]; return o; };
/** turn about a point, squash the height: the open hand, palm to you */
function turned(hand, cx, cy, a, sy) {
  const o = new P.Buf(W, H), c = Math.cos(a), s = Math.sin(a);
  for (let y = 540; y < H; y++) for (let x = 660; x < 960; x++) {
    const dx = x - cx, dy = (y - cy) / sy, u = Math.round(cx + c * dx + s * dy), v = Math.round(cy - s * dx + c * dy);
    if (u >= 0 && v >= 0 && u < W && v < H && hand.px[v * W + u]) o.px[y * W + x] = hand.px[v * W + u];
  }
  return o;
}

/* ── him, pixels ──────────────────────────────────────────── */
const SW = Math.round(W * K), SH = Math.round(H * K);
let PALETTE = null;
function pixels(full) {
  const small = P.resize(full, SW, SH);
  const q = P.quantize(small, 26, PALETTE ? { palette: PALETTE, dither: true } : { dither: true });
  if (!PALETTE) PALETTE = q.palette;
  return P.cleanup(q.buf, { tol: 20 });
}
function dropIslands(b, min) {
  const seen = new Uint8Array(b.w * b.h);
  for (let s = 0; s < b.w * b.h; s++) {
    if (seen[s] || !b.px[s]) continue;
    const q = [s], got = []; seen[s] = 1;
    while (q.length) { const i = q.pop(); got.push(i); const x = i % b.w; for (const j of [x && i - 1, x < b.w - 1 && i + 1, i - b.w, i + b.w, i - b.w - 1, i - b.w + 1, i + b.w - 1, i + b.w + 1]) if (j !== false && j >= 0 && j < b.w * b.h && !seen[j] && b.px[j]) { seen[j] = 1; q.push(j); } }
    if (got.length < min) for (const i of got) b.px[i] = 0;
  }
  return b;
}

const full = cutFull();
const body = dropIslands(pixels(full), 24);
/* a candle with no flame still has a wick, in the nearest of his own colours */
const WICK = PALETTE.map((c) => (Array.isArray(c) ? rgb(c) : (c | 0xff000000) >>> 0)).sort((p, q) => Math.hypot(R(p) - 100, G(p) - 72, B(p) - 66) - Math.hypot(R(q) - 100, G(q) - 72, B(q) - 66))[0];
for (const [fx, fy] of FLAMES) {
  const x = Math.round(fx * K);
  for (let y = Math.round(fy * K); y < Math.round(fy * K) + 14; y++) if (body.px[y * SW + x]) { body.px[(y - 1) * SW + x] = body.px[(y - 2) * SW + x] = WICK; body.px[y * SW + x - 1] = body.px[y * SW + x + 1] || body.px[y * SW + x]; break; }
}
/* owner of every final px */
const PARTS = ['cloakL', 'cloakR', 'hood', 'hat', 'beard', 'beardTip', 'handL', 'handR', 'deck'];
const own = new Int8Array(SW * SH).fill(-1);
for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
  const i = y * SW + x; if (!body.px[i]) continue;
  const fx = (x + 0.5) / K, fy = (y + 0.5) / K, p = body.px[i];
  let part = fx < 672 ? 'cloakL' : 'cloakR';
  if (inside(HOOD, fx, fy)) part = 'hood';
  if (inside(HAT, fx, fy)) part = 'hat';
  if (inside(BEARD, fx, fy) && (R(p) > 92 || (inside([[600, 370], [745, 370], [740, 560], [610, 560]], fx, fy)))) part = fy > 560 ? 'beardTip' : 'beard';
  if (inside(HAND_L, fx, fy)) part = 'handL';
  if (inside(HAND_R, fx, fy)) part = 'handR';
  if (onDeck(fx, fy)) part = 'deck';
  own[i] = PARTS.indexOf(part);
}

/* normals from the shape: each part is a rounded cushion, its own light and dark add a little relief */
function normals(buf, mode, maskOf, round = 7) {
  const w = buf.w, h = buf.h, n = new P.Buf(w, h), d = new Float32Array(w * h);
  const id = (x, y) => (x < 0 || y < 0 || x >= w || y >= h || !buf.px[y * w + x]) ? -1 : maskOf ? maskOf(x, y) : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = id(x, y); d[y * w + x] = k < 0 ? 0 : (id(x - 1, y) !== k || id(x + 1, y) !== k || id(x, y - 1) !== k || id(x, y + 1) !== k) ? 1 : 99; }
  const relax = (i, j, c) => { if (d[j] + c < d[i]) d[i] = d[j] + c; };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; relax(i, i - 1, 1); relax(i, i - w, 1); relax(i, i - w - 1, 1.4); relax(i, i - w + 1, 1.4); }
  for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; relax(i, i + 1, 1); relax(i, i + w, 1); relax(i, i + w + 1, 1.4); relax(i, i + w - 1, 1.4); }
  const hgt = (x, y, k, own_) => { if (id(x, y) !== k) return own_ * 0.3; const t = Math.min(round, d[y * w + x]), p = buf.px[y * w + x]; return Math.sqrt(t * (2 * round - t)) + (R(p) * 3 + G(p) * 6 + B(p)) / 1800; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = id(x, y); if (k < 0) continue;
    const c = hgt(x, y, k, 0), nx = (hgt(x - 1, y, k, c) - hgt(x + 1, y, k, c)) / 2, ny = (hgt(x, y - 1, k, c) - hgt(x, y + 1, k, c)) / 2;
    const l = Math.max(1, Math.hypot(nx, ny) / 0.9);
    n.px[y * w + x] = rgb([Math.round(127.5 + nx / l * 127), Math.round(127.5 + ny / l * 127), mode * 50]);
  }
  return n;
}
const flatNormal = (buf, mode, nx = 0, ny = 0) => { const n = new P.Buf(buf.w, buf.h); for (let i = 0; i < buf.w * buf.h; i++) if (buf.px[i]) n.px[i] = rgb([Math.round(127.5 + nx * 127), Math.round(127.5 + ny * 127), mode * 50]); return n; };

/* ── the sheet ────────────────────────────────────────────── */
const frames = [];
/** name, albedo, normal, origin in scene px of the buffer's 0,0 */
function add(name, a, n, x = 0, y = 0) {
  const bb = P.bounds(a);
  if (!bb) throw new Error('empty frame ' + name);
  const bx = bb.x, by = bb.y, bw = bb.w, bh = bb.h;
  frames.push({ name, a: P.crop(a, bx, by, bw, bh), n: P.crop(n, bx, by, bw, bh), x: x + bx, y: y + by });
}
const SURF = [0, 0, 0, 0, 1, 1, 2, 3, 4];
const bodyNormal = normals(body, 1, (x, y) => SURF[own[y * SW + x]]);
const pick = (b, keep) => { const o = new P.Buf(b.w, b.h); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (keep(x, y)) o.px[y * b.w + x] = b.px[y * b.w + x]; return o; };
const HANDS = new Set([PARTS.indexOf('handL'), PARTS.indexOf('handR'), PARTS.indexOf('deck')]);
/* base = what shows when a part moves: everything that is not a hand, minus each part's free edge (so no ghost outline) */
const seam = (x, y) => { const k = own[y * SW + x]; if (k < 0 || HANDS.has(k)) return false; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const o = own[(y + j) * SW + x + i]; if (o !== undefined && o >= 0 && o !== k && !HANDS.has(o)) return true; } return false; };
const interior = (x, y) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (own[(y + j) * SW + x + i] === -1) return false; return true; };
add('base', pick(body, (x, y) => !HANDS.has(own[y * SW + x]) && (seam(x, y) && interior(x, y))), pick(bodyNormal, (x, y) => !HANDS.has(own[y * SW + x]) && (seam(x, y) && interior(x, y))), OX, OY);
for (const part of PARTS.filter((n) => n !== 'deck')) {
  const k = PARTS.indexOf(part);
  add(part, pick(body, (x, y) => own[y * SW + x] === k), pick(bodyNormal, (x, y) => own[y * SW + x] === k), OX, OY);
}
/* hand poses, cut and bent at full size, same palette */
const lh = handMask(full, HAND_L), rh = handMask(full, HAND_R);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (onDeck(x, y)) rh.px[y * W + x] = 0;
const poses = {
  handL_tap1: fingers(lh, [FINGERS[0]], 34), handL_tap2: fingers(lh, [FINGERS[1]], 34), handL_tap3: fingers(lh, [FINGERS[2]], 34),
  handL_take: fingers(lh, FINGERS, -16), handR_open: turned(mirrored(lh), 874, 652, 0.5, 0.7)
};
for (const [name, b] of Object.entries(poses)) { const s = dropIslands(pixels(b), 8); add(name, s, normals(s, 1), OX, OY); }

/* the wrist end of each hand, drawn half way under it so a hand that moves stays on its sleeve */
for (const [name, x0, x1] of [['wristL', 0, 480], ['wristR', 858, W]]) { const src_ = name === 'wristL' ? lh : rh; const w = new P.Buf(W, H); for (let y = 0; y < H; y++) for (let x = x0; x < x1; x++) w.px[y * W + x] = src_.px[y * W + x]; const s = dropIslands(pixels(w), 6); add(name, s, normals(s, 1), OX, OY); }
/* small things, drawn in code */
const fill = (b, x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) b.pset(x + i, y + j, rgb(c)); };
{ const b = buf(SW, SH), at = (q) => q.map(([x, y]) => [x * K, y * K]), top = at([[684, 700], [752, 664], [810, 684], [742, 724]]), side = at([[684, 700], [742, 724], [810, 684], [810, 694], [742, 740], [684, 714]]), inner = at([[699, 700], [752, 672], [795, 685], [742, 716]]);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const X = x + 0.5, Y = y + 0.5; if (inside(side, X, Y)) b.pset(x, y, rgb(y % 2 ? [120, 102, 90] : [74, 56, 56])); if (inside(top, X, Y)) b.pset(x, y, rgb(inside(inner, X, Y) ? ((x + y) % 4 && (x - y + 400) % 4 ? [96, 38, 50] : [150, 82, 74]) : [190, 176, 152])); }
  add('deck', b, flatNormal(b, 1, 0, -0.5), OX, OY); } /* wine backs: not one of his colours */
/* a candle standing on the table: lit (self lit) and put out (lit by the room) */
for (let n = 8; n <= 14; n++) {
  const make = (tone) => { const b = buf(9, n + 3); for (let j = 0; j < n; j++) for (let i = -2; i <= 2; i++) b.pset(4 + i, n + 1 - j, rgb(tone(WAX[i < 0 ? 2 : i > 1 ? 0 : 1]))); b.pset(3, 2, rgb(tone(WAX[1]))); b.pset(4, 1, rgb(tone([60, 46, 50]))); b.pset(4, 0, rgb(tone([60, 46, 50]))); b.pset(2, 4, rgb(tone(WAX[2]))); b.pset(2, 5, rgb(tone(WAX[2]))); for (let i = -4; i <= 4; i++) b.pset(4 + i, n + 2, rgb(tone(WAX[0].map((v) => v * 0.8)))); return b; };
  const self = make((c) => [c[0] * 1.06, c[1] * 0.73, c[2] * 0.66].map((v) => Math.min(255, Math.round(v))));
  add('candle' + n, self, flatNormal(self, 3), -4, -(n + 2));
  const out = make((c) => c);
  add('wick' + n, out, flatNormal(out, 0, 0, -0.3), -4, -(n + 2));
}
{ const b = buf(53, 15); for (let j = -7; j <= 7; j++) for (let i = -26; i <= 26; i++) { const d = Math.hypot(i / 26, j / 7); if (d < 1) b.pset(26 + i, 7 + j, rgb(d > 0.82 ? [150, 134, 98] : [92, 84, 70])); } add('dish', b, flatNormal(b, 2, 0, -0.5), -26, -7); }
/* flame poses (hot core w, body c) */
const FL = [['..c..', '..c..', '..cc.', '.cwc.', '.cwwc', 'cwwwc', '.cwc.', '..c..'], ['.....', '..c..', '.cc..', '.cwc.', 'cwwc.', 'cwwwc', '.cwc.', '..c..'], ['.....', '...c.', '..c..', '..cc.', '.cwc.', 'cwwwc', '.cwc.', '..c..']];
const pic = (rows, pal) => { const b = buf(rows[0].length, rows.length); rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (pal[r[i]]) b.pset(i, j, rgb(pal[r[i]])); }); return b; };
FL.forEach((r, i) => { const b = pic(r, { w: [252, 232, 190], c: [220, 120, 68] }); add('flame' + i, b, flatNormal(b, 3), -2, -4); });
{ const b = buf(23, 23); for (let j = -11; j <= 11; j++) for (let i = -11; i <= 11; i++) { const d = Math.hypot(i, j); if (d < 11) b.px[(j + 11) * 23 + i + 11] = rgb([206, 112, 66], Math.round(255 * (d < 6 ? 0.19 : 0.12))); } add('glow', b, flatNormal(b, 3), -11, -11); }
/* two small flames for eyes: a teardrop whose tip leans */
{ const b = buf(13, 13); for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const d = Math.hypot(i, j); if (d < 6) b.px[(j + 6) * 13 + i + 6] = rgb([206, 112, 66], Math.round(255 * (d < 3 ? 0.14 : 0.08))); } add('halo', b, flatNormal(b, 3), -6, -6); }
[-1, 0, 1].forEach((look, k) => { const b = buf(7, 7), rows = ['.c.', '.c.', 'ccc', 'cwc', 'cwc', '.c.']; rows.forEach((r, j) => { for (let i = 0; i < 3; i++) if (r[i] !== '.') b.pset(2 + i + (j < 2 ? look : 0), j, rgb(r[i] === 'w' ? [252, 236, 200] : [222, 130, 72])); }); add('eye' + k, b, flatNormal(b, 3), -3, -3); });
{ const b = pic(['.a.', '.a.', 'aba', 'abb', '.a.'], { a: [206, 196, 172], b: [240, 232, 210] }); add('drop', b, flatNormal(b, 3), -1, -4); }
{ const b = pic(['.gg.', 'gGGg', 'gGgg', '.gg.'], { g: [196, 150, 84], G: [240, 214, 140] }); add('coin', b, flatNormal(b, 3), -2, -2); }
{ const b = buf(30, 36); for (let i = 0; i < 30; i++) for (let j = 0; j < 36; j++) if ((i === 0 || j === 0 || i === 29 || j === 35) && (i < 7 || i > 22) && (j < 7 || j > 28)) b.pset(i, j, rgb([240, 214, 170])); add('corners', b, flatNormal(b, 3), -15, -18); }
/* prices: 3x5 digits */
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001011001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
DIG.forEach((s, n) => { const b = buf(3, 5); for (let i = 0; i < 15; i++) if (s[i] === '1') b.px[i] = rgb([196, 150, 84]); add('d' + n, b, flatNormal(b, 3)); });

/* ── the eleven wares, 26 px, after the item icons in js/act4/inventory.ts ── */
const OUTC = [22, 14, 26];
function ware(name, draw) {
  const b = buf(26, 26);
  const g = {
    set: (x, y, c) => b.pset(Math.round(x), Math.round(y), rgb(c)),
    rect: (x, y, w, h, c) => fill(b, x, y, w, h, c),
    disc: (cx, cy, rx, ry, c) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (Math.hypot((x - cx) / rx, (y - cy) / ry) <= 1.04) b.pset(x, y, rgb(typeof c === 'function' ? c(x, y) : c)); },
    poly: (pts, c) => { for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) if (inside(pts, x + 0.5, y + 0.5)) b.pset(x, y, rgb(typeof c === 'function' ? c(x, y) : c)); },
    line: (x0, y0, x1, y1, c, t = 1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); for (let k = 0; k < t; k++) b.pset(x + k, y, rgb(c)); } }
  };
  draw(g);
  /* one dark edge, so it sits on the wine cloth */
  const o = buf(26, 26); o.px.set(b.px);
  for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) if (!b.px[y * 26 + x]) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + i >= 0 && x + i < 26 && y + j >= 0 && y + j < 26 && b.px[(y + j) * 26 + x + i]) { o.px[y * 26 + x] = rgb(OUTC); break; }
  add('ware_' + name, o, normals(o, 4, null, 5), -13, -25);
}
const CR = [[176, 122, 74], [148, 96, 60], [112, 68, 50], [208, 164, 110]], IR = [[132, 128, 148], [100, 96, 118], [70, 66, 90], [184, 180, 196]], BONE = [[196, 186, 170], [164, 150, 140], [224, 216, 198]], WD = [[110, 76, 60], [78, 52, 46], [140, 100, 74]];
ware('bread', (g) => { g.disc(12.5, 21, 12, 9, (x, y) => y > 21 ? CR[2] : y < 16 || x < 7 ? CR[3] : CR[0]); g.rect(1, 22, 24, 3, CR[1]); for (const x of [6, 12, 18]) { g.line(x, 17, x + 3, 13, CR[2]); g.line(x + 1, 17, x + 4, 13, CR[3]); } });
ware('tea', (g) => { g.disc(12, 23, 11, 2, IR[1]); g.poly([[4, 11], [20, 11], [18, 22], [6, 22]], (x) => x < 8 ? BONE[2] : x > 16 ? BONE[1] : BONE[0]); g.rect(4, 11, 16, 2, [120, 168, 170]); g.rect(5, 11, 14, 1, [168, 214, 208]); g.line(20, 13, 23, 14, BONE[0], 2); g.line(23, 15, 23, 17, BONE[0]); g.line(19, 19, 23, 17, BONE[1], 2); g.rect(8, 16, 2, 2, [132, 96, 140]); g.rect(13, 16, 2, 2, [132, 96, 140]); for (const [x, y] of [[10, 8], [11, 6], [10, 4], [14, 7], [15, 5]]) g.set(x, y, [150, 190, 190]); });
ware('elixir', (g) => { g.disc(12.5, 17, 7.5, 8, (x, y) => y < 14 ? [112, 70, 140] : x < 9 ? [150, 100, 176] : x > 17 ? [66, 38, 92] : [92, 54, 122]); g.rect(10, 5, 6, 6, [140, 130, 156]); g.rect(10, 5, 2, 6, [186, 176, 200]); g.rect(9, 3, 8, 3, WD[2]); g.rect(9, 1, 6, 2, WD[0]); g.rect(8, 14, 9, 6, BONE[0]); g.rect(11, 16, 3, 2, [140, 52, 64]); g.rect(8, 12, 2, 2, [214, 190, 230]); });
ware('wisp', (g) => { g.disc(12.5, 11, 9, 9, (x, y) => Math.hypot(x - 9, y - 8) < 3 ? [216, 240, 236] : Math.hypot(x - 12.5, y - 11) > 7 ? [70, 100, 118] : [112, 156, 164]); g.disc(13, 13, 3, 3, [176, 220, 214]); g.rect(9, 19, 8, 3, IR[0]); g.rect(6, 22, 14, 3, IR[1]); g.rect(6, 22, 14, 1, IR[3]); });
ware('needles', (g) => { for (const [x0, x1] of [[4, 9], [10, 13], [17, 16], [22, 19]]) { g.line(x0, 2, x1, 21, BONE[0], 2); g.line(x0, 2, x1 - 1, 7, [150, 46, 56], 2); g.line(x1, 21, x1, 24, IR[3]); } g.rect(7, 17, 15, 3, [112, 48, 70]); g.rect(7, 17, 15, 1, [160, 84, 96]); });
ware('bolt', (g) => { g.poly([[16, 0], [5, 14], [11, 14], [7, 26], [21, 10], [14, 10], [20, 0]], (x, y) => x + y * 0.5 < 16 ? [252, 236, 176] : y > 13 ? [176, 124, 68] : [222, 178, 90]); });
ware('knuckle', (g) => { g.poly([[1, 14], [25, 14], [24, 19], [18, 24], [8, 24], [2, 19]], (x, y) => y < 17 ? IR[1] : IR[2]); g.poly([[7, 18], [19, 18], [16, 21], [10, 21]], OUTC); for (let q = 0; q < 4; q++) { g.disc(4 + q * 6, 10, 2.9, 4.6, q < 2 ? IR[0] : IR[1]); g.disc(4 + q * 6, 11, 1.1, 2.2, OUTC); g.rect(3 + q * 6, 5, 3, 1, IR[3]); } g.rect(3, 15, 20, 1, IR[3]); });
ware('scythe', (g) => { g.line(20, 2, 7, 24, WD[0], 3); g.line(20, 2, 7, 24, WD[2]); g.poly([[21, 1], [9, 1], [3, 6], [1, 14], [6, 9], [12, 6], [20, 6]], (x, y) => y < 4 ? [206, 200, 224] : [128, 116, 164]); g.rect(17, 2, 5, 4, IR[1]); g.line(11, 17, 8, 15, WD[2], 2); });
ware('lance', (g) => { g.line(2, 23, 18, 8, BONE[1], 3); g.line(3, 22, 18, 8, BONE[2]); g.disc(3, 23, 3, 2.5, BONE[0]); g.poly([[25, 0], [15, 6], [17, 9], [20, 11]], (x, y) => x + y < 24 ? BONE[2] : BONE[1]); g.rect(9, 14, 5, 3, [140, 50, 58]); g.line(10, 17, 8, 22, [140, 50, 58]); });
ware('nova', (g) => { for (let a = 0; a < 12; a++) { const c = Math.cos(a * Math.PI / 6), s = Math.sin(a * Math.PI / 6); g.line(Math.round(12.5 + c * 7), Math.round(12.5 + s * 7), Math.round(12.5 + c * 12), Math.round(12.5 + s * 12), a % 2 ? [110, 96, 146] : [164, 148, 196]); } g.disc(12.5, 12.5, 7, 7, (x, y) => Math.hypot(x - 10, y - 10) < 3 ? [210, 196, 232] : [92, 72, 128]); g.disc(12.5, 13, 3, 3, [30, 18, 44]); g.rect(12, 12, 2, 2, [236, 220, 244]); });
ware('mend', (g) => { g.rect(5, 3, 16, 3, WD[2]); g.rect(5, 21, 16, 3, WD[0]); g.rect(7, 6, 12, 15, [70, 118, 92]); for (let y = 7; y < 21; y += 2) g.rect(7, y, 12, 1, [104, 160, 120]); g.rect(7, 6, 2, 15, [132, 188, 144]); g.line(2, 24, 23, 5, IR[3]); g.line(23, 5, 24, 2, IR[0], 2); g.line(22, 7, 25, 14, [104, 160, 120]); });

/* shelf pack */
frames.sort((p, q) => q.a.h - p.a.h);
const SHEET = 512; let cx = 1, cy = 1, row = 0;
for (const f of frames) { if (cx + f.a.w + 1 > SHEET) { cx = 1; cy += row + 1; row = 0; } f.sx = cx; f.sy = cy; cx += f.a.w + 1; row = Math.max(row, f.a.h); }
const sheet = buf(SHEET, cy + row + 1), sheetN = buf(SHEET, cy + row + 1);
const blit = (dst, s, x, y) => { for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.px[j * s.w + i]) dst.px[(y + j) * dst.w + x + i] = s.px[j * s.w + i]; };
for (const f of frames) { blit(sheet, f.a, f.sx, f.sy); blit(sheetN, f.n, f.sx, f.sy); }
P.save(sheet, OUT + 'him.png'); P.save(sheetN, OUT + 'him-normal.png');

/* flames ride on the part under their candle */
const partAt = (x, y) => { for (let r = 0; r < 14; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const k = own[(y + j) * SW + x + i]; if (k >= 0 && !HANDS.has(k)) return PARTS[k]; } return 'base'; };
const flames = FLAMES.map(([x, y]) => { const sx = Math.round(x * K), sy = Math.round(y * K); return { x: OX + sx, y: OY + sy, part: partAt(sx, sy + 6) }; });
const eyes = EYES.map(([x, y]) => ({ x: OX + Math.round(x * K), y: OY + Math.round(y * K) }));
const mine = []; for (let i = 0; i < 16; i++) mine.push({ x: i < 8 ? 14 + i * 13 + (i & 1) * 2 : 528 + (i - 8) * 14 + (i & 1) * 2, y: 344 - (i % 3) * 5, h: 8 + (i * 5) % 7 });
const beard = { x: OX + Math.round(672 * K), y: OY + Math.round(655 * K) };

/* ── the alcove and the table ─────────────────────────────── */
{
  const s = buf(640, 360), n = buf(640, 360);
  const put = (x, y, c, nx = 0, ny = 0, mode = 0) => { s.px[y * 640 + x] = rgb(c.map((v) => Math.max(0, Math.min(255, Math.round(v))))); n.px[y * 640 + x] = rgb([Math.round(127.5 + nx * 127), Math.round(127.5 + ny * 127), mode * 50]); };
  const brickAt = (x, y, bw, bh) => { const row_ = Math.floor(y / bh), u = x + ((row_ & 1) * bw >> 1) + ((hash(row_, 5) * 9) | 0), col = Math.floor(u / bw), m = u - col * bw, k = y - row_ * bh; return m === 0 || k === 0 ? null : [hash(col, row_, 3), m === 1 ? -0.5 : m === bw - 1 ? 0.5 : 0, k === 1 ? -0.6 : k === bh - 1 ? 0.5 : 0]; };
  for (let y = 0; y < 236; y++) for (let x = 0; x < 640; x++) {
    const dx = Math.abs(x - 320), sp = 120, half = 196, r = 300, d = y >= sp ? half - dx : r - Math.hypot(dx + (r - half), y - sp);
    let c, nx = 0, ny = 0, ao = 1;
    if (d < 0 && d > -15) { const seg = y >= sp ? y / 22 : Math.atan2(y - sp, dx + 104) * r / 22, j = seg - Math.floor(seg) < 0.07; c = j ? MORTAR : [120, 102, 128]; nx = (x < 320 ? 1 : -1) * (d > -4 ? 0.6 : d < -11 ? -0.5 : 0); ny = d > -4 ? 0.4 : -0.2; }
    else {
      const deep = d >= 0, b = brickAt(x, y, deep ? 30 : 36, deep ? 13 : 16);
      ao = deep ? (d < 8 ? 0.45 : d < 20 ? 0.7 : 0.88) : 0.95;
      if (!b) c = MORTAR;
      else { c = (deep ? [[62, 48, 72], [70, 54, 78], [56, 44, 68]] : [[84, 70, 98], [92, 76, 104], [78, 64, 92]])[(b[0] * 3) | 0]; nx = b[1]; ny = b[2]; }
      if (deep && d > 6) for (const sy of [92, 170]) {
        if (y >= sy && y < sy + 6) { c = [104, 84, 82]; ny = y === sy ? -0.8 : 0.3; ao = 1; } else if (y >= sy + 6 && y < sy + 11) ao *= 0.55;
        /* old wax on the shelves: burnt down, run over the edge, a wick each */
        const k = Math.floor(x / 13), hh = 6 + Math.floor(hash(k, sy) * 26), m = x - k * 13, wd = 5 + Math.floor(hash(k, 4) * 5);
        if (hash(k, sy, 2) > 0.3) {
          if (y < sy && y >= sy - hh && m > 1 && m < 1 + wd) { c = WAX[m < 4 ? 1 : 0].map((v) => v * (y === sy - hh ? 1.0 : 0.8)); nx = m < 4 ? -0.5 : 0.5; ny = y === sy - hh ? -0.6 : 0; ao = 0.8; }
          if (y < sy - hh && y >= sy - hh - 2 && m === 2 + (wd >> 1)) { c = [34, 24, 34]; ao = 1; }
          if (y >= sy && y < sy + 2 + hash(k, sy, 7) * 12 && m === 2 + Math.floor(hash(k, sy, 9) * wd)) { c = WAX[0].map((v) => v * 0.75); nx = 0; ny = 0; ao = 0.85; }
        }
      }
    }
    put(x, y, c.map((v) => v * ao), nx, ny, 0);
  }
  /* boards running to you, one wine cloth with a dull gold hem */
  for (let y = 226; y < 360; y++) for (let x = 0; x < 640; x++) {
    const t = (y - 226) / 134, u = (x - 320) / (0.62 + t * 0.55), k = Math.floor((u + 900) / 58), m = (u + 900) - k * 58, edge = m < 1.4 / (0.6 + t), g = hash(((u + 900) / 9) | 0, (y / 3) | 0, k) > 0.86;
    let c = edge ? [26, 17, 24] : [[92, 64, 56], [84, 58, 54], [98, 70, 60]][((k % 3) + 3) % 3].map((v) => v * (g ? 0.86 : 1));
    if (Math.abs(u) < 232 && y > 238) { const hem = Math.abs(u) > 226 || y < 241; c = hem ? [150, 116, 84] : (Math.floor((u + 900) / 6) + Math.floor(y / 6)) % 2 ? [70, 34, 48] : [64, 31, 45]; }
    if (y < 228) c = [150, 112, 88];
    put(x, y, c, 0, -0.5, 2);
  }
  P.save(s, OUT + 'scene.png'); P.save(n, OUT + 'scene-normal.png');
}

/* ── the man in the room, 78 px wide (as in proto/mage.mjs), from the side reference ── */
function room() {
  const s = P.load(REF + 'mage-a-side.png'), w = s.w, h = s.h;
  const SF = [[512, 105], [463, 123], [402, 150], [428, 162], [487, 142], [547, 152], [597, 190], [623, 230], [560, 230], [511, 245], [261, 412], [288, 372], [311, 315], [351, 305], [338, 355], [373, 328], [393, 310], [418, 318], [402, 380], [432, 375]], EYE = [585, 368];
  const bg = s.px[0], seen = new Uint8Array(w * h), q = [0, w - 1, w * (h - 1), w * h - 1];
  const near = (p) => Math.abs(R(p) - R(bg)) <= 6 && Math.abs(G(p) - G(bg)) <= 6 && Math.abs(B(p) - B(bg)) <= 6;
  while (q.length) { const i = q.pop(); if (i < 0 || i >= w * h || seen[i] || !near(s.px[i])) continue; seen[i] = 1; q.push(i + 1, i - 1, i + w, i - w); }
  for (let i = 0; i < w * h; i++) {
    const p = s.px[i], x = i % w, y = (i / w) | 0;
    if (seen[i] || near(p) && y > 500) { s.px[i] = 0; continue; }
    if (SF.some(([fx, fy]) => Math.hypot((x - fx) / 14, (y - fy + 8) / 24) <= 1) && (R(p) > 110 && R(p) - B(p) > 52 || R(p) < 120 && R(p) >= B(p))) s.px[i] = 0;
    if (Math.hypot((x - EYE[0]) / 14, (y - EYE[1]) / 18) <= 1) s.px[i] = rgb([9, 6, 11]);
  }
  const CARDS = [[558, 598], [665, 590], [720, 620], [760, 648], [756, 688], [640, 690], [600, 668], [556, 660]];
  const SHOULDER = (x, y) => y < 575 && !(x > 560 && y > 480 && y >= 590);
  dropIslands(s, 600); /* stray specks far from him would widen the trim and shrink him */
  const bb = P.bounds(s), sw = 78, k = sw / bb.w, tall = Math.round(bb.h * k);
  let pal = null;
  const small = (full_) => { const r = P.resize(P.crop(full_, bb.x, bb.y, bb.w, bb.h), sw, tall); const o = P.quantize(r, 20, pal ? { palette: pal, dither: true } : { dither: true }); if (!pal) pal = o.palette; return dropIslands(P.cleanup(o.buf, { tol: 20 }), 6); };
  const rest = small(s);
  const at = (x, y) => ({ x: Math.round((x - bb.x) * k), y: Math.round((y - bb.y) * k) });
  const cards = new Uint8Array(sw * tall), up = new Uint8Array(sw * tall);
  for (let y = 0; y < tall; y++) for (let x = 0; x < sw; x++) { const fx = bb.x + (x + 0.5) / k, fy = bb.y + (y + 0.5) / k; if (rest.px[y * sw + x]) { if (inside(CARDS, fx, fy)) cards[y * sw + x] = 1; else if (SHOULDER(fx, fy)) up[y * sw + x] = 1; } }
  /* breath: the shoulders and hat go up 1 px, the rest is drawn under them */
  const shift = (mask, dx, dy) => { const o = buf(sw, tall); for (let i = 0; i < sw * tall; i++) if (!mask[i] || !dx && !dy) o.px[i] = rest.px[i]; for (let y = 0; y < tall; y++) for (let x = 0; x < sw; x++) if (mask[y * sw + x]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < sw && Y < tall) o.px[Y * sw + X] = rest.px[y * sw + x]; } return o; };
  const breath = shift(up, 0, -1);
  for (let i = 0; i < sw * tall; i++) if (up[i] && !breath.px[i]) breath.px[i] = rest.px[i];
  /* cards: the upper hand lifts half the deck, carries it over, lays it back */
  const lift = [[0, 0], [0, -1], [0, -3], [2, -3], [1, -1]].map(([dx, dy]) => { const half = new Uint8Array(sw * tall), cy_ = at(0, 652).y; for (let i = 0; i < sw * tall; i++) half[i] = cards[i] && ((i / sw) | 0) <= cy_ ? 1 : 0; const o = shift(half, dx, dy); for (let i = 0; i < sw * tall; i++) if (half[i] && !o.px[i]) o.px[i] = rest.px[i]; return o; });
  const eye = at(EYE[0], EYE[1]);
  /* sheet: rest, breath, cards 0..4; he looks left (the way you come from), so every frame is mirrored */
  const list = [rest, breath, ...lift];
  const out = buf(sw * list.length, tall);
  list.forEach((f, n) => { for (let y = 0; y < tall; y++) for (let x = 0; x < sw; x++) out.px[y * out.w + n * sw + x] = f.px[y * sw + sw - 1 - x]; });
  P.save(out, OUT + 'room.png');
  const m = (p) => ({ x: sw - 1 - p.x, y: p.y });
  return { w: sw, h: tall, frames: list.length, anchor: { x: Math.round(sw / 2), y: tall }, flames: SF.map(([x, y]) => ({ ...m(at(x, y)), up: SHOULDER(x, y) })), eye: m(eye), drip: m(at(585, 540)) };
}

const json = { sheet: SHEET, frames: Object.fromEntries(frames.map((f) => [f.name, [f.sx, f.sy, f.a.w, f.a.h, f.x, f.y]])), flames, eyes, mine, beard, room: room() };
fs.writeFileSync(OUT + 'him.json', JSON.stringify(json) + '\n');

if (DBG) {
  fs.mkdirSync(DBG, { recursive: true });
  const TINT = [[80, 120, 255], [80, 220, 255], [80, 255, 120], [255, 220, 60], [255, 90, 200], [255, 140, 60], [255, 60, 60], [160, 90, 255], [255, 255, 255]];
  const o = buf(SW, SH); for (let i = 0; i < SW * SH; i++) if (body.px[i]) { const t = TINT[own[i]]; o.px[i] = rgb([R(body.px[i]) * 0.5 + t[0] * 0.5, G(body.px[i]) * 0.5 + t[1] * 0.5, B(body.px[i]) * 0.5 + t[2] * 0.5]); }
  P.save(P.sheet([{ buf: body, label: 'body' }, { buf: o, label: 'owners' }], { cols: 2, scale: 3 }), DBG + '/owners.png');
  P.save(P.sheet(['handL', 'handL_tap1', 'handL_tap2', 'handL_tap3', 'handL_take', 'handR', 'deck', 'handR_open'].map((n) => ({ buf: frames.find((f) => f.name === n).a, label: n })), { cols: 4, scale: 6 }), DBG + '/hands.png');
  P.save(P.sheet(frames.filter((f) => f.name.startsWith('ware_')).map((f) => ({ buf: f.a, label: f.name.slice(5) })), { cols: 6, scale: 6 }), DBG + '/wares.png');
  P.save(P.load(OUT + 'room.png').scaled(6), DBG + '/room.png');
  console.log('colors', P.colorCount(body).length);
}
const HIM = /^(base|cloak|hood|hat|beard|hand|wrist)/, all = new Set();
for (const f of frames) if (HIM.test(f.name)) for (const p of f.a.px) if (p) all.add(p);
console.log('him colours, every part and pose:', all.size);
console.log('him', SW + 'x' + SH, 'sheet', SHEET + 'x' + sheet.h, 'room', json.room.w + 'x' + json.room.h);
