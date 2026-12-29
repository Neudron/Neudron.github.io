/* The dungeon's foes, painted and posed in code: no picture is traced, no sprite of another game is used.
     node scripts/dungeon/build-foes.mjs                 writes img/act4/church/*.png and prints their lines for js/data/sheets.ts
     node scripts/dungeon/build-foes.mjs --sheets <dir>  also contact sheets there: every clip at 1x and 4x, plain, in the dungeon's dark, by a candle
     --only skull,bones                                  some of them
   How a figure is made: parts (balls, limbs, cloth, small hand-placed stamps) stand on joints; each px gets a normal, one light from above picks a step of the
   part's ramp (hard bands, hue goes violet to warm), a part cuts a 1 px ink line into what lies behind it, the whole gets a 1 px ink outline.
   A sheet: one row per frame, four columns: the figure | its lamp-side rim, front | the same, back | what glows (drawn unlit). Everyone faces RIGHT. */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const P = createRequire(import.meta.url)(process.env.CODIXEL || process.env.HOME + '/git/tools/codixel/core/pixel.js');
const ROOT = path.resolve(import.meta.dirname, '../..'), OUT = ROOT + '/img/act4/church/';
const { PI, sin, cos, abs, min, max, hypot, round, floor, sqrt, atan2 } = Math;

/* ── colour ───────────────────────────────────────────────────────────── */
const ramp = (s) => s.split(' ').map((h) => parseInt(h, 16));
const INK = 0x07050c;
const BONE = ramp('2c2138 564859 87766f b6a58d dccdae f6ecd0');
const ASH = ramp('15101c 2b2132 493a4b 6b586a 917c88 bba8ac');      /* grey linen: off the walls' violet and off the hero's */
const NIGHT = ramp('0b0814 141022 1f1932 2e2546 43375e 5f5080');
const WINE = ramp('17081a 2d0e24 4a1730 6d2540 933c50 bd6a68');
const BRONZE = ramp('1b1722 363029 5a4f3c 847350 b39c68 dec88e');
const VERD = ramp('16201f 24362f 38544a 54786a 7a9f8b a5c4ab');     /* where the bronze has gone green */
const IRON = ramp('12101e 272338 423d56 666180 9691ac c9c5d4');
const WAX = ramp('43333c 77645a a8957a cdbc9a e9dcbe fbf4de');
const WOOD = ramp('150f1a 2a1d28 463038 64474a 86645c a88874');
const EMBER = ramp('5c1c22 a03a28 dc7238 f8b660 fff0c4');
const RAMPS = [BONE, ASH, NIGHT, WINE, BRONZE, VERD, IRON, WAX, WOOD, EMBER];

/* ── one light, from above and a little in front ──────────────────────── */
const L = (() => { const v = [0.3, -0.78, 0.55], n = hypot(...v); return v.map((q) => q / n); })();
function tone(r, nx, ny, nz, bias = 0) {
  const n = hypot(nx, ny, nz) || 1, d = (nx * L[0] + ny * L[1] + nz * L[2]) / n;
  return r[max(0, min(r.length - 1, floor(max(0, (d + 0.3) / 1.3) * r.length * 0.999) + bias))];
}
const hash = (x, y = 0, s = 0) => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 2147001325)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const lerp = (a, b, k) => a + (b - a) * k;

/* ── a layer of px, a place on it, and what can be painted there ──────── */
class Layer {
  constructor(w, h) { this.w = w; this.h = h; this.c = new Int32Array(w * h).fill(-1); this.g = new Uint8Array(w * h); }
  at(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.c[y * this.w + x]; }
  put(x, y, c, glow = 0) { x = round(x); y = round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.c[y * this.w + x] = c; this.g[y * this.w + x] = glow; }
}
/** a place: origin, turn, and mirrored or not */
const at = (x, y, a = 0, s = 1) => ({ x, y, a, s });   /* k, when set: a scale */
/** a point of a place's own space on the layer */
const pt = (T, u, v) => { const z = T.k || 1, c = cos(T.a) * z, s = sin(T.a) * z; u *= T.s; return [T.x + u * c - v * s, T.y + u * s + v * c]; };
/** run f(u, v) over every px of the box in T's own space; f gives a colour, or a ramp with a normal in that space */
function fill(l, T, u0, v0, u1, v1, f) {
  const q = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]].map(([u, v]) => pt(T, u, v)), c = cos(T.a), s = sin(T.a);
  const x0 = floor(min(...q.map((p) => p[0]))) - 1, x1 = Math.ceil(max(...q.map((p) => p[0]))) + 1, y0 = floor(min(...q.map((p) => p[1]))) - 1, y1 = Math.ceil(max(...q.map((p) => p[1]))) + 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = (x + 0.5 - T.x) / (T.k || 1), dy = (y + 0.5 - T.y) / (T.k || 1), u = (dx * c + dy * s) * T.s, v = -dx * s + dy * c;
    if (u < u0 || u > u1 || v < v0 || v > v1) continue;
    const r = f(u, v, x, y); if (r === undefined || r === null || r === false) continue;
    if (typeof r === 'number') l.put(x, y, r);
    else if (r.glow !== undefined) l.put(x, y, r.glow, 1);
    else { const nx = r.n[0] * T.s; l.put(x, y, tone(r.r, nx * c - r.n[1] * s, nx * s + r.n[1] * c, r.n[2], r.b || 0)); }
  }
}
const ball = (l, T, u, v, ru, rv, r, b = 0) => fill(l, T, u - ru, v - rv, u + ru, v + rv, (p, q) => { const a = (p - u) / ru, d = (q - v) / rv, k = a * a + d * d; return k <= 1 ? { r, n: [a, d, sqrt(1 - k)], b } : null; });
/** a flat patch: one colour inside an ellipse */
const spot = (l, T, u, v, ru, rv, c) => fill(l, T, u - ru, v - rv, u + ru, v + rv, (p, q) => ((p - u) / ru) ** 2 + ((q - v) / rv) ** 2 <= 1 ? c : null);
/** a round bar between two points, r0 wide at the first */
function limb(l, T, u0, v0, u1, v1, r0, r1, r, b = 0) {
  const du = u1 - u0, dv = v1 - v0, len = hypot(du, dv) || 1, m = max(r0, r1);
  fill(l, T, min(u0, u1) - m, min(v0, v1) - m, max(u0, u1) + m, max(v0, v1) + m, (p, q) => {
    const k = max(0, min(1, ((p - u0) * du + (q - v0) * dv) / (len * len))), R = lerp(r0, r1, k), a = p - u0 - du * k, d = q - v0 - dv * k, h = hypot(a, d);
    return h <= R ? { r, n: [a / R, d / R, sqrt(max(0, 1 - (h / R) ** 2))], b } : null;
  });
}
const inside = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [d, e] = pts[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
const edge = (pts, x, y) => { let best = 1e9, n = [0, 0]; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[j], du = pts[i][0] - a, dv = pts[i][1] - b, k = max(0, min(1, ((x - a) * du + (y - b) * dv) / (du * du + dv * dv || 1))), p = x - a - du * k, q = y - b - dv * k, h = hypot(p, q); if (h < best) { best = h; n = h ? [-p / h, -q / h] : [0, 0]; } } return [best, n]; };
/** a plate: flat face (nz), its edge turned over w px wide; or tint(u, v) says the ramp step */
function plate(l, T, pts, r, { w = 1.6, b = 0, lean = [0, 0], step } = {}) {
  const us = pts.map((p) => p[0]), vs = pts.map((p) => p[1]);
  fill(l, T, min(...us), min(...vs), max(...us), max(...vs), (u, v) => {
    if (!inside(pts, u, v)) return null;
    if (step) { const s = step(u, v); if (s !== undefined) return r[max(0, min(r.length - 1, s))]; }
    const [d, n] = edge(pts, u, v), k = d < w ? 0.85 * (1 - d / w) + 0.15 : 0;
    return { r, n: [n[0] * -k + lean[0], n[1] * -k + lean[1], 0.75], b };
  });
}
/** hand-placed px. '.' nothing, '#' ink, 0-5 steps of the ramp, a-e steps of the ember (they glow), others from the map */
function stamp(l, T, u, v, rows, r, map = {}) {
  const w = max(...rows.map((s) => s.length));
  fill(l, T, u, v, u + w, v + rows.length, (p, q) => {
    const ch = (rows[floor(q - v)] || '')[floor(p - u)]; if (!ch || ch === '.' || ch === ' ') return null;
    if (map[ch] !== undefined) return map[ch];
    if (ch === '#') return INK;
    if (ch >= '0' && ch <= '5') return r[+ch];
    return { glow: EMBER['abcde'.indexOf(ch)] };
  });
}
const px = (l, T, u, v, c, glow) => { const [x, y] = pt(T, u, v); l.put(floor(x), floor(y), c, glow ? 1 : 0); };
/** cloth hanging along a spine: c(k) its middle x, h(k) its half width, k 0 (y0) to 1 (y1). Folds run down it; the hem is torn */
function cloth(l, y0, y1, c, h, r, { folds = 3, teeth = folds * 2, ph = 0, deep = 0.75, torn = 0, seed = 0, b = 0, step } = {}) {
  for (let y = floor(y0); y <= Math.ceil(y1 + torn); y++) {
    const k = max(0, min(1, (y + 0.5 - y0) / (y1 - y0))), m = c(k), w = h(k);
    for (let x = floor(m - w); x <= Math.ceil(m + w); x++) {
      const u = (x + 0.5 - m) / w; if (abs(u) > 1) continue;
      const f = (u + 1) / 2 * folds * 2;
      if (torn) { const q = (u + 1) / 2 * teeth + ph * 0.3 + 40, j = floor(q), tooth = abs(q - j - 0.5) * 2, cut = y1 + torn * (0.95 - tooth * 1.0) * (0.45 + hash(j, seed) * 0.75) - torn * 0.25; if (y + 0.5 > cut) continue; }
      if (step) { const s = step(u, k, x, y); if (s !== undefined && s !== null) { if (s >= 0) l.put(x, y, s); continue; } }
      const wave = cos(f * PI + ph + k * 1.1) * deep * (0.25 + k * 0.75);
      l.put(x, y, tone(r, u * 0.8 + wave, -0.12 - (1 - k) * 0.15, 0.62, b));
    }
  }
}
/** two bones from a to b, the joint on side s */
function joint(ax, ay, bx, by, l1, l2, s = 1) {
  const dx = bx - ax, dy = by - ay, d = max(0.01, min(l1 + l2 - 0.01, hypot(dx, dy))), a = Math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))), t = atan2(dy, dx) + a * s;
  return [ax + cos(t) * l1, ay + sin(t) * l1];
}

/* ── a frame: parts laid over each other ──────────────────────────────── */
class Frame extends Layer {
  /** f(layer) paints a part; it cuts a line (ink, or the colour sep) into what it covers. dim: steps down, for the far side */
  part(f, { sep = true, dim = 0 } = {}) {
    const l = new Layer(this.w, this.h); f(l);
    if (dim) for (let i = 0; i < l.c.length; i++) if (l.c[i] >= 0 && !l.g[i]) for (const r of RAMPS) { const n = r.indexOf(l.c[i]); if (n >= 0) { l.c[i] = r[max(0, n - dim)]; break; } }
    if (sep !== false) for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.at(x, y) >= 0 && l.at(x, y) < 0 && (l.at(x - 1, y) >= 0 || l.at(x + 1, y) >= 0 || l.at(x, y - 1) >= 0 || l.at(x, y + 1) >= 0)) this.put(x, y, sep === true ? INK : sep);
    for (let i = 0; i < l.c.length; i++) if (l.c[i] >= 0) { this.c[i] = l.c[i]; this.g[i] = l.g[i]; }
    return this;
  }
  /** single px of a step between two equal neighbours: noise, taken out */
  clean() {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.at(x, y); if (c < 0 || c === INK || this.g[y * this.w + x]) continue;
      const n = [this.at(x - 1, y), this.at(x + 1, y), this.at(x, y - 1), this.at(x, y + 1)]; if (n.includes(c)) continue;
      const best = n.find((q, i) => q >= 0 && q !== INK && n.indexOf(q) !== i); if (best !== undefined) this.put(x, y, best);
    }
    return this;
  }
  outline() {
    const o = []; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.at(x, y) < 0 && (this.at(x - 1, y) >= 0 || this.at(x + 1, y) >= 0 || this.at(x, y - 1) >= 0 || this.at(x, y + 1) >= 0)) o.push([x, y]);
    for (const [x, y] of o) this.put(x, y, INK);
    return this;
  }
  /** the px just inside the outline on one side (d 1 front, -1 back), runs of two and more */
  rim(d) {
    const m = new Uint8Array(this.w * this.h), lit = (x, y) => { const c = this.at(x, y); return c >= 0 && c !== INK && this.at(x + d, y) === INK && this.at(x + d * 2, y) < 0; };
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (lit(x, y) && [-1, 0, 1].some((q) => lit(x + q, y - 1) || lit(x + q, y + 1))) m[y * this.w + x] = 1;
    return m;
  }
}

/* ══ the foes ═══════════════════════════════════════════════════════════ */
const FOES = {};
/** clips: { name: [frames, f(frame, i 0..n-1)] } */
const foe = (key, fw, fh, hit, clips, more = {}) => { FOES[key] = { key, fw, fh, hit, clips, ...more }; };

/* the skull out of a reliquary: a saint's iron halo still nailed to it, a stub of candle melted onto the crown, embers where the eyes were.
   x, y: its middle. a: tilt. jaw: how far open (rad). halo: turn of its spikes. eye 0..3 */
function skull(f, { x, y, a = 0, jaw = 0.1, halo = 0, eye = 1, tail = 0, lag = 0, crack = 0, noHalo, noJaw }) {
  const T = at(x, y, a);
  /* what is left of the neck, trailing */
  f.part((l) => { for (let i = 3; i >= 0; i--) { const [bx, by] = pt(T, -6 - i * 2.6 - lag * i * 0.9, 9.5 + i * 2.2 + sin(tail - i * 0.9) * (0.5 + i * 0.4) - lag * i * 0.8); ball(l, at(bx, by, a), 0, 0, 2.6 - i * 0.35, 1.9 - i * 0.2, BONE, -1); } });
  if (!noHalo) f.part((l) => {   /* the halo: a flat iron ring behind him, spikes, one piece gone */
    const H = at(...pt(T, -3.5 - lag, -4), a);
    fill(l, H, -19, -19, 19, 19, (u, v) => { const d = hypot(u, v), t = atan2(v, u); if (d > 13.6 && d < 16.4 && !(t > 0.55 && t < 1.35)) return { r: BRONZE, n: [u / d * (d - 15) * 0.7, v / d * (d - 15) * 0.7 - 0.25, 0.6], b: -1 }; });
    for (let i = 0; i < 8; i++) { const t = halo + i * PI / 4; if (((t % (2 * PI)) + 2 * PI) % (2 * PI) > 0.5 && ((t % (2 * PI)) + 2 * PI) % (2 * PI) < 1.4) continue; limb(l, H, cos(t) * 15.5, sin(t) * 15.5, cos(t) * 19, sin(t) * 19, 1.3, 0.5, BRONZE); }
  });
  /* jaw, on its hinge */
  if (!noJaw) f.part((l) => { const J = at(...pt(T, -2.5, 5.5), a + jaw * 0.9);
    limb(l, J, -0.5, -1.5, 0.5, 5, 2.2, 2.2, BONE, -1); limb(l, J, 1, 5.2, 9.5, 5.6, 2.3, 2.0, BONE, -1); limb(l, J, 8.4, 4, 10.4, 5, 1.6, 1.4, BONE);
    for (let i = 0; i < 4; i++) { px(l, J, 3 + i * 2, 2.6, BONE[4]); px(l, J, 3 + i * 2, 3.4, BONE[3]); } });
  /* the mouth's dark */
  f.part((l) => { fill(l, T, 0, 5, 9.5, 8, () => INK); }, { sep: false });
  f.part((l) => {
    ball(l, T, -2.5, -4, 11.5, 10, BONE);
    ball(l, T, 4.2, 1.5, 6.6, 6.6, BONE);
    limb(l, T, 2.4, 6.2, 8.4, 6.4, 2.6, 2.4, BONE);                      /* upper jaw */
    limb(l, T, -4, 4.4, 5, 4.6, 1.7, 1.9, BONE, 1);                      /* cheekbone */
    limb(l, T, 1, -4.6, 9.2, -3.4, 1.7, 1.5, BONE, 1);                   /* brow */
    fill(l, T, -9, 5.6, -1, 8, (u, v) => (hypot((u + 5) / 4.5, (v - 5) / 3) < 1 ? BONE[1] : null));
    /* sockets, nose, teeth */
    spot(l, T, 3.4, 0.4, 3.6, 3.5, INK); spot(l, T, 9.8, 0.2, 1.7, 2.8, INK);
    stamp(l, T, 7, 3, ['##', '##', '.#'], BONE);
    for (let i = 0; i < 5; i++) { px(l, T, 1.6 + i * 2, 7.6, BONE[5]); px(l, T, 1.6 + i * 2, 8.6, BONE[4]); px(l, T, 2.6 + i * 2, 7.6, BONE[1]); px(l, T, 2.6 + i * 2, 8.6, INK); }
    /* cracks: temple, and one that opens when he is struck */
    for (const [u, v] of [[-7, -9], [-6, -8], [-6, -7], [-5, -6], [-6, -5], [-5, -4]]) px(l, T, u, v, BONE[1]);
    if (crack) for (const [u, v] of [[-1, -13], [0, -12], [0, -11], [1, -10], [0, -9], [1, -8], [2, -8], [2, -7], [1, -6]]) px(l, T, u, v, INK);
  });
  /* candle, and what ran down from it */
  f.part((l) => { limb(l, T, -4, -18, -4, -13, 2.1, 2.4, WAX); fill(l, T, -10, -15.5, 3, -4, (u, v) => { const d = [[-9, 3], [-7, 6], [-5, 4], [-2, 8], [0, 3]].find(([q]) => abs(u - q) < 0.95); const top = -13.2 + (u + 3) ** 2 * 0.05; return v > top && v < top + 2.2 + (d ? d[1] * 0.75 : 0) ? { r: WAX, n: [(u + 3) * 0.05, -0.35, 0.7], b: v > top + 2.6 ? -1 : 0 } : null; }); }, { sep: BONE[2] });
  f.part((l) => { px(l, T, -4, -20.6, INK); px(l, T, -4, -21.4, eye > 1 ? EMBER[3] : EMBER[2], 1); if (eye > 1) { px(l, T, -4, -22.4, EMBER[4], 1); px(l, T, -5, -21.4, EMBER[2], 1); } }, { sep: false });
  if (eye) f.part((l) => { const e = [null, ['.b.', 'bcb', '.b.'], ['.c.', 'cdc', 'bcb'], ['bcb', 'cec', 'cdc', '.b.']][eye]; stamp(l, T, 2.4, -1, e, EMBER); stamp(l, T, 9.2, -0.5, eye > 1 ? ['c', 'd', 'b'] : ['b', 'b'], EMBER); }, { sep: false });
}
/** the wake of something fast: wedges that thin out to the back, hard edged. rows: [v, from, to, half height, step] */
function wake(f, x, y, a, rows, r) { f.part((l) => { const T = at(x, y, a); for (const [v, u0, u1, h, s] of rows) fill(l, T, u0, v - h, u1, v + h, (u, q) => { const k = (u - u0) / (u1 - u0); return abs(q - v) <= h * k ? r[k > 0.55 ? s : s - 1] : null; }); }, { sep: false }); }
/** he bursts: k 0..1. The cap splits in two, the ring in four, the jaw and the candle go their own way */
function skullBurst(f, k) {
  const X = 32, Y = 29, go = (vx, vy, spin) => at(X + vx * k, Y + vy * k + 15 * k * k, spin * k);
  for (let i = 0; i < 4; i++) f.part((l) => { const t = i * PI / 2 + 0.3, G = go(cos(t) * 19, sin(t) * 16 - 10, 2.4 * (i & 1 ? 1 : -1)); fill(l, G, -19, -19, 19, 19, (u, v) => { const d = hypot(u + 3.5, v + 4), q = ((atan2(v + 4, u + 3.5) - t) % (2 * PI) + 3 * PI) % (2 * PI) - PI; return d > 13.6 && d < 16.4 && abs(q) < 0.62 - k * 0.3 ? { r: BRONZE, n: [0, -0.4, 0.6] } : null; }); });
  f.part((l) => { const J = go(9, 4, 2.2); limb(l, J, 0, 9, 9, 10, 2.2, 2, BONE, -1); for (let i = 0; i < 4; i++) px(l, J, 2 + i * 2, 7, BONE[5]); });
  const zig = (v) => 1 + ((floor(v / 2) & 1) ? 1.4 : -1.2), cap = (l, G, s, n) => { const C = new Layer(l.w, l.h); ball(C, G, -2.5, -4, 11.5, 10, BONE); ball(C, G, 4.2, 1.5, 6.6, 6.6, BONE); spot(C, G, 3.4, 0.4, 3.6, 3.5, INK); spot(C, G, 9.8, 0.2, 1.7, 2.8, INK); fill(l, G, -16, -16, 16, 16, (u, v, x, y) => ((u > zig(v)) === s && C.at(x, y) >= 0 && hypot(u - n, v) < 13 - k * 5 ? C.at(x, y) : null)); };
  f.part((l) => cap(l, go(-13, -12, -1.3), false, -5)); f.part((l) => cap(l, go(12, -9, 1.1), true, 6));
  f.part((l) => { const C = go(-3, -24, 3.5); limb(l, C, -4, -18, -4, -12, 2.1, 2.4, WAX); });
  for (let i = 0; i < 7; i++) f.part((l) => { const t = i * 0.9 + 0.4, G = go(cos(t) * (20 + hash(i) * 8), sin(t) * 17 - 8, 3); ball(l, G, 0, 0, 1.8 - k * 0.5, 1.4, i % 3 ? BONE : WAX); });
  if (k < 0.3) f.part((l) => { for (let i = 0; i < 8; i++) { const t = i * PI / 4 + 0.2; limb(l, at(X, Y), cos(t) * 5, sin(t) * 5, cos(t) * (14 + k * 30), sin(t) * (14 + k * 30), 1.2, 0.5, [0, 0, 0, 0, 0, 0].map(() => BONE[5])); } }, { sep: false });
}
foe('skull', 64, 56, [26, 28], {
  idle: [4, (f, i) => { const t = i / 4 * 2 * PI; skull(f, { x: 32, y: 29 + round(sin(t) * 1.4), jaw: [0.06, 0.2, 0.08, 0.26][i], halo: i * PI / 16, eye: 1, tail: t, a: [0, 0.03, 0, -0.03][i] }); }],
  warn: [3, (f, i) => { skull(f, { x: 32 - [2, 4, 6][i], y: 29 - [0, 1, 2][i], a: [-0.12, -0.26, -0.38][i], jaw: [0.3, 0.55, 0.8][i], halo: 0.2 + i * 0.2, eye: [2, 2, 3][i], tail: 1 + i, lag: -0.4 }); }],
  hit: [3, (f, i) => { wake(f, 32, 29, 0, [[-9, -26 + i * 3, -9, 2.4, 2], [0, -31 + i * 4, -9, 4, 3], [9, -24 + i * 2, -8, 2, 2]], WINE); skull(f, { x: 35, y: 29, a: [0.1, 0.16, 0.06][i], jaw: [0.85, 0.6, 0.02][i], halo: 0.7 + i * 0.3, eye: 3, tail: i * 2, lag: 1.1 }); }],
  hurt: [1, (f) => skull(f, { x: 30, y: 29, a: -0.3, jaw: 0.5, halo: 0.1, eye: 1, tail: 2, crack: 1, lag: -0.6 })],
  die: [5, (f, i) => skullBurst(f, [0.06, 0.28, 0.52, 0.76, 1][i])]
});

/* Bell-guard: what is left of a choir knight. Iron cap and shoulders, a torn surplice, the guard's axe on a pole, dragged behind him.
   near, far: a foot [x, lift, tip]; hip, head are offsets; hand: the near hand; aim: the pole's angle (0 = level, blade ahead); grip: how far down it the far hand holds */
const BG = 77;
function poleaxe(f, W) {
  f.part((l) => limb(l, W, -17, 0, 20, 0, 1.15, 1.15, WOOD, 1));
  f.part((l) => { plate(l, W, [[13, 1], [12, 6], [9.5, 10], [15, 11.6], [21, 10.4], [25.5, 7], [21, 5.6], [20, 1]], IRON, { w: 2.2, step: (u, v) => (v > 9.6 - abs(u - 17) * 0.12 ? 5 : hash(floor(u / 2), floor(v / 2), 7) > 0.8 ? 1 : undefined) });
    plate(l, W, [[14, -1], [15, -5], [19, -7], [17.4, -1]], IRON); limb(l, W, 19, 0, 28.5, 0, 1.7, 0.4, IRON, 1); });
  f.part((l) => { limb(l, W, 12.4, 0, 20, 0, 1.8, 1.8, BRONZE); limb(l, W, -17.5, 0, -15.5, 0, 1.7, 1.5, BRONZE); });
}
function guardSkull(f, T, jaw, eye) {
  f.part((l) => { const J = at(...pt(T, -1, 2.8), T.a + jaw, T.s); limb(l, J, 0, 1, 5.6, 2.6, 1.7, 1.5, BONE, -1); for (const u of [2, 4, 6]) px(l, J, u, 0.4, BONE[4]); });
  f.part((l) => { ball(l, T, -0.6, -1.6, 6.6, 6, BONE); ball(l, T, 2.8, 1, 4, 3.8, BONE); limb(l, T, 1.8, 3.6, 5.4, 3.6, 1.5, 1.3, BONE); limb(l, T, -1.6, 2.2, 3, 2.4, 1, 1, BONE, 1); spot(l, T, 2, 0, 2.1, 2.1, INK); spot(l, T, 6, 0, 1.05, 1.8, INK); px(l, T, 4.6, 2.6, INK); for (const u of [1.5, 3.5, 5.5]) px(l, T, u, 4.8, INK); });
  if (eye) f.part((l) => { stamp(l, T, 1.2, -0.8, eye > 1 ? ['cd', 'de'] : ['bc', 'c.'], EMBER); if (eye > 1) stamp(l, T, 5.6, -0.6, ['c', 'b'], EMBER); }, { sep: false });
}
const guardCap = (f, T) => { f.part((l) => { fill(l, T, -8, -10, 8, -1.6, (u, v) => { const a = (u + 0.6) / 7.6, d = (v + 1.6) / 7.6, k = a * a + d * d; return k <= 1 && v < -2.8 - u * 0.06 ? { r: IRON, n: [a, d, sqrt(1 - k)] } : null; }); limb(l, T, -8.2, -2.4, 7.6, -3.2, 1.1, 1, IRON, 1); fill(l, T, -8.4, -2, -5, 3.6, (u, v) => (u > -7.8 + v * 0.5 ? { r: IRON, n: [-0.7, 0, 0.6] } : null)); }); f.part((l) => limb(l, T, -1, -8.6, -2, -12.5, 1.4, 0.5, IRON, 1)); };
function bones(f, p) {
  const X = 48, hip = [X + (p.hip?.[0] || 0), BG - 23 + (p.hip?.[1] || 0)], nk = [hip[0] + (p.lean || 0), hip[1] - 19 + (p.breath || 0)];
  const hd = [nk[0] + 1.5 + (p.head?.[0] || 0), nk[1] - 6 + (p.head?.[1] || 0)], sw = p.sway || 0, O = at(0, 0);
  const leg = (l, [fx, up = 0, tip = 0], hx) => {
    const A = [X + fx, BG - 3.2 - up], K = joint(hip[0] + hx, hip[1], A[0] - 0.5, A[1], 11, 11.4, -1);
    limb(l, O, hip[0] + hx, hip[1], K[0], K[1], 1.9, 1.5, BONE); limb(l, O, K[0], K[1] + 1.4, A[0] - 0.4, A[1] - 0.6, 2.5, 1.7, IRON); ball(l, O, K[0] + 0.4, K[1], 2.5, 2.3, IRON, 1);
    plate(l, at(A[0], A[1], tip), [[-2.6, 0], [0.4, -1.4], [3, 0.6], [6, 1.8], [6, 3.2], [-2.6, 3.2]], IRON);
  };
  const arm = (l, sh, h, s) => { const E = joint(sh[0], sh[1], h[0], h[1], 8.6, 8.6, s); limb(l, O, sh[0], sh[1], E[0], E[1], 1.7, 1.4, BONE); limb(l, O, E[0], E[1], h[0], h[1], 1.6, 1.3, BONE); ball(l, O, E[0], E[1], 1.7, 1.7, BONE); ball(l, O, h[0], h[1], 2.3, 2.1, BONE, 1); };
  const H = [X + p.hand[0], BG + p.hand[1]], W = at(H[0], H[1], p.aim), S = [nk[0] - 2.4, nk[1] + 4.4], S2 = [nk[0] + 3, nk[1] + 5], far = p.far2 ? [X + p.far2[0], BG + p.far2[1]] : pt(W, -(p.grip ?? 9), 0);
  const nearArm = () => f.part((l) => arm(l, S, H, p.elbow || 1));
  if (p.behind) { poleaxe(f, W); nearArm(); }
  if (p.far2) f.part((l) => arm(l, S2, far, p.elbow2 || 1), { dim: 1 });
  f.part((l) => leg(l, p.far, 1.4), { dim: 1 });
  f.part((l) => leg(l, p.near, -1.4));
  if (p.swoosh) p.swoosh(f, X, BG);
  /* the surplice: to the shins, held by a belt; ribs where it is torn open */
  f.part((l) => cloth(l, hip[1] - 2, hip[1] + 13, (k) => hip[0] - sw * k * k * 5 - k, (k) => 5.2 + k * 3, ASH, { folds: 3, ph: p.ph || 0, torn: 9, seed: 3 }));
  f.part((l) => cloth(l, nk[1] + 2, hip[1] + 0.5, (k) => lerp(nk[0], hip[0], k) + sin(k * PI) * 1.4, (k) => 6.6 - k * 1.8 + sin(k * PI) * 1, ASH, { folds: 1.5, deep: 0.3, ph: 0.6, step: (u, k, x, y) => { if (u < -0.22 + abs(k - 0.42) * 0.9 || k > 0.92) return; const q = y - floor(nk[1]) + floor(u * 1.4); return u < 0.02 + abs(k - 0.42) * 0.9 ? BONE[2] : q % 3 !== 0 ? BONE[u > 0.75 ? 3 : q % 3 === 1 ? 5 : 3] : INK; } }));
  f.part((l) => { limb(l, O, hip[0] - 5.2, hip[1] - 1.4, hip[0] + 5, hip[1] - 0.8, 1.5, 1.5, WOOD); ball(l, O, hip[0] + 3, hip[1] - 0.9, 1.9, 1.9, BRONZE, 1); });
  f.part((l) => { for (let i = 0; i < 3; i++) ball(l, O, lerp(nk[0], hd[0] - 1.5, i / 2), nk[1] + 2 - i * 2, 1.9, 1.5, BONE, -1); });
  const T = at(hd[0], hd[1], p.nod || 0); guardSkull(f, T, p.jaw || 0, p.eye); guardCap(f, T);
  if (!p.behind) { if (!p.far2) f.part((l) => arm(l, S2, far, p.elbow || 1), { dim: 1 }); poleaxe(f, W); nearArm(); }
  /* the shoulder: two lames and one spike */
  const A = at(S[0], S[1], p.shrug || 0);
  f.part((l) => limb(l, A, -3.4, -2.4, -6.6, -7, 1.7, 0.4, IRON, 1));
  f.part((l) => fill(l, A, -6.4, 0, 5.4, 6.4, (u, v) => (abs(u + 0.5) < 5.6 - max(0, v - 3) * 0.9 ? { r: IRON, n: [(u + 0.5) * 0.14, 0.1, 0.6], b: -1 } : null)));
  f.part((l) => { ball(l, A, -0.5, 0.2, 5.4, 4.2, IRON); limb(l, A, -5.4, 2.4, 4.4, 2.4, 0.9, 0.9, BRONZE); });
}
/** he comes apart where he stands: k 0..1 */
function bonesFall(f, k) {
  const X = 48, O = at(0, 0), q = min(1, k * 1.1), y = (a, b) => lerp(a, b, q * q);
  poleaxe(f, at(X + lerp(6, 14, q), BG - y(34, 4.5), lerp(-PI / 2, 0.05, q * q)));
  f.part((l) => { limb(l, O, X - 5, BG - y(20, 3), X - lerp(4, 17, q), BG - 3, 1.8, 1.4, BONE, -1); limb(l, O, X + 3, BG - y(20, 3), X + lerp(5, 15, q), BG - 2.6, 2.4, 1.7, IRON, -1); });
  f.part((l) => cloth(l, BG - y(38, 9), BG - 2.5, () => X - 1, (j) => lerp(6, 11, q) * (0.55 + j * 0.45), ASH, { folds: 3.5, ph: 1 + k, torn: 3, seed: 5 }));
  f.part((l) => { const R = at(X + 3 * q, BG - y(33, 9), -0.5 * q); for (let i = 0; i < 4; i++) limb(l, R, -4 + i * 0.4, i * 2.4 - 3, 5 - i * 0.4, i * 2.4 - 2, 0.9, 0.9, BONE); });
  f.part((l) => ball(l, at(X - lerp(3, 14, q), BG - y(38, 5) - sin(q * PI) * 4, -q * 2), 0, 0, 5.2, 4, IRON));
  const T = at(X + lerp(2, 11, q), BG - y(48, 6) - sin(q * PI) * 5, q * 1.1); guardSkull(f, T, 0.5, k < 0.5 ? 1 : 0);
  guardCap(f, at(X + lerp(2, 21, q), BG - y(48, 4) - sin(q * PI) * 11, q * 2.9));
}
/** the path of a blade: a crescent round (x, y), from angle a to b, thick in its middle; the leading edge is bone */
function crescent(f, x, y, r, a, b, w, r1 = WINE) { f.part((l) => fill(l, at(x, y), -r - 1, -r - 1, r + 1, r + 1, (u, v) => { const d = hypot(u, v), t = atan2(v, u), k = (t - a) / (b - a); if (k < 0 || k > 1) return null; const th = w * sin(PI * min(1, k * 0.62 + 0.02)) ; if (d > r || d < r - th) return null; return d > r - 1.3 && k > 0.25 ? BONE[k > 0.6 ? 5 : 4] : r1[k > 0.75 ? 4 : k > 0.45 ? 3 : 2]; }), { sep: false }); }
const stride = (p, half, up) => { p = ((p % 1) + 1) % 1; return p < 0.5 ? [half - half * 4 * p, 0, 0] : [-half + half * 4 * (p - 0.5), sin((p - 0.5) * 2 * PI) * up, (0.75 - p) * 1.2]; };
/** falls in a heap: k 0..1. what: [ramp or painter, x, y (from the ground), end x, end y, turns] */
const drop = (k, x0, y0, x1, y1, hop = 6) => [lerp(x0, x1, min(1, k * 1.15)), min(y1, lerp(y0, y1, min(1, k * k * 1.35)) - sin(min(1, k * 1.2) * PI) * hop)];
foe('bones', 96, 80, [18, 40], {
  idle: [3, (f, i) => bones(f, { far: [6], near: [-5], breath: [0, 0.6, 1][i], hand: [13, -29 + [0, 0, 1][i]], aim: -PI / 2 + 0.04, far2: [-3, -20], elbow2: -1, sway: [0.1, 0.25, 0.4][i], ph: i * 0.5, eye: 1 })],
  walk: [6, (f, i) => { const p = i / 6; bones(f, { behind: 1, near: stride(p, 11, 4), far: stride(p + 0.5, 11, 4), hip: [0, [1.4, 0.4, -0.4, 1.4, 0.4, -0.4][i]], lean: 3.4, hand: [-9 - cos(p * 2 * PI), -22 + cos(p * 4 * PI) * 0.8], aim: PI - 0.5 + cos(p * 4 * PI) * 0.03, elbow: 1, far2: [7 - cos(p * 2 * PI) * 4, -27], elbow2: -1, sway: 0.8 + sin(p * 4 * PI) * 0.35, ph: p * 2 * PI, eye: 1, nod: 0.08, jaw: i % 3 === 0 ? 0.12 : 0 }); }],
  warn: [3, (f, i) => bones(f, { near: [[-6], [-8], [-9]][i], far: [[5], [6], [8, 2, -0.3]][i], hip: [[-1, 0.6], [-2, 1], [-3, 0.6]][i], lean: [-1, -2.6, -4][i], hand: [[-1, -42], [-3, -47], [-6, -48]][i], aim: [-PI / 2 - 0.55, -PI / 2 - 0.95, -PI / 2 - 1.25][i], grip: [8, 8, 8][i], elbow: -1, shrug: [-0.2, -0.45, -0.6][i], sway: -0.3, ph: 1 + i, jaw: [0.1, 0.3, 0.45][i], nod: [-0.05, -0.1, -0.14][i], eye: 2 })],
  hit: [3, (f, i) => bones(f, { near: [-9], far: [[9], [11], [11]][i], hip: [[1, 1], [3, 3], [3, 4]][i], lean: [3, 6, 6.5][i], hand: [[9, -40], [11, -27], [11, -22]][i], aim: [-0.62, 0.42, 0.68][i], grip: [8, 9, 9][i], elbow: 1, shrug: [0.1, 0.4, 0.5][i], sway: [0.9, 1.3, 0.9][i], ph: 2 + i, jaw: [0.5, 0.4, 0.2][i], nod: [0.1, 0.24, 0.28][i], eye: 2, swoosh: [(g, x, y) => crescent(g, x + 4, y - 30, 33, -2.5, -0.35, 13), (g, x, y) => crescent(g, x + 4, y - 27, 31, -1.35, 0.72, 10), (g, x, y) => crescent(g, x + 4, y - 27, 31, -0.2, 0.85, 4)][i] })],
  rest: [2, (f, i) => bones(f, { near: [-8], far: [8], hip: [0, 5 + i * 0.8], lean: 6, breath: i, head: [1, 1.5], hand: [15, -24 + i], aim: -PI / 2 + 0.2, far2: [13, -17 + i], elbow: 1, shrug: 0.3, sway: 0.2, ph: 3 + i * 0.6, nod: 0.36 + i * 0.05, jaw: 0.3, eye: 1 })],
  hurt: [1, (f) => bones(f, { near: [-7], far: [7, 3, -0.4], hip: [-3, 1], lean: -5, head: [-2, 1], hand: [10, -33], aim: -PI / 2 + 0.6, far2: [6, -40], elbow2: -1, shrug: -0.4, sway: -0.9, ph: 4, nod: -0.4, jaw: 0.6, eye: 1 })],
  die: [5, (f, i) => bonesFall(f, [0.2, 0.45, 0.68, 0.86, 1][i])]
}, { floor: 1 });
/** a thing that goes: k 0..1 eats it from the foot up in 2 px flakes, their edge still burning. keep(x, y): px that stay to the last */
function dissolve(f, k, { r = EMBER, keep, down } = {}) {
  let y0 = 1e9, y1 = 0; for (let i = 0; i < f.c.length; i++) if (f.c[i] >= 0) { const y = floor(i / f.w); y0 = min(y0, y); y1 = max(y1, y); }
  for (let y = y0; y <= y1; y++) for (let x = 0; x < f.w; x++) {
    if (f.at(x, y) < 0 || (keep && keep(x, y))) continue;
    const t = (y - y0) / (y1 - y0), v = (down ? t : 1 - t) * 0.6 + hash(x >> 1, y >> 1, 17) * 0.4;
    if (v < k * 1.08) f.c[y * f.w + x] = -1; else if (v < k * 1.08 + 0.05 && k > 0.02) f.put(x, y, r[hash(x >> 1, y >> 1, 5) > 0.5 ? 2 : 1], 1);
  }
  for (let y = y0; y <= y1; y++) for (let x = 0; x < f.w; x++) { const i = y * f.w + x; if (f.c[i] >= 0 && f.at(x - 1, y) < 0 && f.at(x + 1, y) < 0 && f.at(x, y - 1) < 0 && f.at(x, y + 1) < 0) f.c[i] = -1; }
}
/** flakes going up, or falling: n of them round (x, y) */
const flakes = (f, x, y, w, h, n, r, seed, glow) => f.part((l) => { for (let i = 0; i < n; i++) { const X = round(x + (hash(i, seed) - 0.5) * w), Y = round(y - hash(i, seed, 1) * h), c = r[1 + floor(hash(i, seed, 2) * (r.length - 2))]; for (const [a, b] of i % 3 ? [[0, 0], [1, 0]] : [[0, 0], [1, 0], [0, 1]]) l.put(X + a, Y + b, c, glow); } }, { sep: false });
/** a ring of sound: broken, 1 px, in held pieces */
const ring = (f, x, y, r, c, ph = 0, gap = 0.3) => f.part((l) => fill(l, at(x, y), -r - 1, -r - 1, r + 1, r + 1, (u, v) => { const d = hypot(u, v), t = ((atan2(v, u) / (2 * PI) + 1 + ph) * 3) % 1; return d <= r && d > r - 1.15 && t > gap ? { glow: c } : null; }), { sep: false });
/** a bony hand, fingers along u */
const hand = (l, x, y, a = 0, b = 0) => { const T = at(x, y, a); ball(l, T, 0, 0, 2.1, 1.9, BONE, 1 + b); limb(l, T, 1, -0.8, 3.4, -0.9, 0.7, 0.5, BONE, 1 + b); limb(l, T, 1, 0.9, 3.2, 1.2, 0.7, 0.5, BONE, b); };
function handbell(l, B, big = 1) {   /* hangs from the hand at its origin */
  limb(l, B, 0, -3, 0, 2.4, 1.1, 1.1, WOOD, 1);
  fill(l, B, -7, 2, 7, 12.6, (u, v) => { const k = (v - 2) / 9, w = (2 + k * 1.6 + k ** 4 * 2.4) * big; return k <= 1 && abs(u) <= w ? { r: BRONZE, n: [u / w * 0.95, k > 0.86 ? 0.5 : -0.12, 0.55], b: v > 8.2 && v < 9.3 ? -1 : 0 } : null; });
  ball(l, B, 0, 12, 1.3, 1.3, IRON);
}

/* Cantor: a choir robe with nobody in it but the song. A mask of bone, a brass bell, the hymnal; no feet, the hem swims.
   up: how high he hangs; bell: [x, y, angle] of the hand that holds it; book: [x, y, angle]; high: the far arm lifts the bell, so the mask stays clear */
const CG = 77;
function cantor(f, p) {
  const X = 44, y = CG - (p.up ?? 3), nk = [X + (p.lean || 0), y - 38 + (p.bow || 0)], O = at(0, 0), sw = p.sway || 0;
  const hd = [nk[0] + 1.5 + (p.head?.[0] || 0), nk[1] - 5 + (p.head?.[1] || 0)], T = at(hd[0], hd[1], p.nod || 0);
  /* tail of the hood, thrown back */
  f.part((l) => limb(l, O, nk[0] - 5, nk[1] - 1, nk[0] - 11 - sw * 2, nk[1] + 9 + (p.lift || 0), 4, 1, WINE, -1));
  const bk = [X + p.book[0], y + p.book[1]], B = at(bk[0], bk[1], p.book[2] || 0), h = [X + p.bell[0], y + p.bell[1]];
  const ringer = (S, dim) => { const E = joint(S[0], S[1], h[0], h[1], 10, 10.5, p.elbow || 1), a = atan2(h[1] - E[1], h[0] - E[0]), Q = at(E[0], E[1], a), n = hypot(h[0] - E[0], h[1] - E[1]) - 1.4;
    f.part((l) => handbell(l, at(h[0], h[1], p.bell[2] || 0))); f.part((l) => hand(l, h[0], h[1], a));
    f.part((l) => { limb(l, O, S[0], S[1], E[0], E[1], 3.6, 4, WINE, 1); limb(l, Q, 0, 0, n - 2, 1, 3.6, 4.4, WINE, 1); plate(l, Q, [[n - 5, 3], [n + 0.4, 2], [n - 1.6, 10 - abs(a) * 1.5], [n - 6, 7]], WINE, { w: 2 }); limb(l, Q, n - 0.4, -3.4, n - 0.4, 4.6, 0.7, 0.7, BRONZE, 0); }, { dim }); };
  if (p.high) { ringer([nk[0] + 3, nk[1] + 6], 1); p.rings(f, h[0], h[1]); }
  /* the open hymnal, on the other sleeve */
  if (!p.high) f.part((l) => limb(l, O, nk[0] + 3, nk[1] + 6, bk[0] - 3, bk[1] + 2, 3, 4, WINE, -1));
  f.part((l) => { plate(l, B, [[-5.5, -3.5], [0, -1.6], [6.5, -4.5], [6.5, 4], [0, 6.4], [-5.5, 4.6]], WOOD); });
  f.part((l) => { plate(l, B, [[-4.6, -4.2], [-0.4, -2.4], [-0.4, 4.6], [-4.6, 3.2]], BONE, { w: 0.6 }); plate(l, B, [[0.6, -2.4], [5.6, -5], [5.6, 2.6], [0.6, 4.6]], BONE, { w: 0.6, b: 1 }); for (let i = 0; i < 3; i++) { limb(l, B, 1.8, -1.6 + i * 2, 4.4, -2.8 + i * 2, 0.45, 0.45, WINE, -1); px(l, B, -3, -2 + i * 2, WINE[3]); px(l, B, -2, -1.6 + i * 2, WINE[3]); } }, { sep: BONE[1] });
  /* the robe, a stole down its front */
  const mid = (k) => lerp(nk[0], X, min(1, k * 1.5)) - sw * k * k * 6 + sin(k * 4 + (p.ph || 0)) * k * 1.3;
  f.part((l) => cloth(l, nk[1] + 3, y - 5, mid, (k) => 5.6 + k * 2.6 + k ** 3 * 5, WINE, { folds: 3.5, ph: p.ph || 0, torn: 9, seed: 11, step: (u, k, x, Y) => { if (k > 0.86 || u < 0.3 - k * 0.12 || u > 0.68 - k * 0.12) return; const q = Y - floor(nk[1]), e = u < 0.36 - k * 0.12 || u > 0.61 - k * 0.12; return e ? BRONZE[2] : q % 9 === 4 || (q % 9 === 3 && abs(u - 0.49 + k * 0.12) < 0.09) || (q % 9 === 5 && abs(u - 0.49 + k * 0.12) < 0.09) ? WINE[2] : ASH[4]; } }));
  /* the choir cape */
  f.part((l) => cloth(l, nk[1] + 0.5, nk[1] + 13, (k) => nk[0] - k * 1.2 - sw * k, (k) => 4.6 + sin(k * PI / 2) * 5, ASH, { folds: 3, ph: 0.5 + (p.ph || 0) * 0.25, torn: 3, seed: 4, deep: 0.55 }));
  /* the hood, the mask, the mouth that does not close */
  f.part((l) => { ball(l, T, -1.5, -1, 8.4, 9, WINE); plate(l, T, [[-4, -9.4], [-11, -8.6], [-9, -1], [-5, 4]], WINE, { b: -1, w: 2.4 }); });
  f.part((l) => fill(l, T, -4, -7, 7, 8, (u, v) => (hypot((u - 2) / 5.4, (v - 0.6) / 7.2) < 1 ? INK : null)), { sep: WINE[4] });
  f.part((l) => { ball(l, T, 2.8, 0.4, 4.4, 6.2, BONE, 0); const m = p.mouth ?? 0.4; spot(l, T, 1.2, -1.6, 1.3, 1.7, INK); spot(l, T, 5.2, -1.6, 1, 1.6, INK); px(l, T, 0.2, -3.8, BONE[1]); px(l, T, 6, -3.8, BONE[1]); spot(l, T, 3.5, 3 + m * 0.5, 1 + m * 0.9, 1 + m * 1.9, INK); for (const [u, n] of [[1.2, 3], [5.4, 2]]) for (let i = 0; i < n; i++) px(l, T, u, 0.6 + i, WINE[3]); }, { sep: false });
  if (p.glow) f.part((l) => { px(l, T, 1.2, -1.6, EMBER[p.glow], 1); px(l, T, 5.2, -1.6, EMBER[p.glow], 1); }, { sep: false });
  if (p.high) f.part((l) => { limb(l, O, nk[0] - 2, nk[1] + 6, nk[0] - 1, nk[1] + 14, 3.6, 4, WINE, 1); limb(l, O, nk[0] - 1, nk[1] + 14, bk[0] - 4, bk[1] + 2, 4, 4.2, WINE, 1); });
  else ringer([nk[0] - 2, nk[1] + 6], 0);
  if (p.rings && !p.high) p.rings(f, h[0], h[1]);
}
function cantorFall(f, k) {
  const X = 44, q = min(1, k * 1.1), e = q * q;
  f.part((l) => cloth(l, CG - lerp(40, 9, e), CG - 2.5, (j) => X - 1 + sin(j * 3 + k * 4) * 1.5, (j) => lerp(7, 15, e) * (0.35 + j * 0.65), WINE, { folds: 4, ph: 1 + k * 2, torn: 3, seed: 11 }));
  f.part((l) => cloth(l, CG - lerp(42, 11, e), CG - lerp(28, 5, e), () => X - 2, (j) => lerp(6, 8, e) * (0.5 + j * 0.5), ASH, { folds: 3, ph: 0.5, torn: 2, seed: 4 }));
  const B = at(X + lerp(8, 20, q), CG - lerp(30, 5.2, e) - sin(q * PI) * 5, -1.45 * q); f.part((l) => handbell(l, at(...pt(B, 0, -7), B.a)));
  const T = at(X + lerp(3, -13, q), CG - lerp(42, 5, e) - sin(q * PI) * 8, -q * 1.9);
  f.part((l) => { ball(l, T, 0, 0, 4.4, 6.2, BONE); spot(l, T, -1.6, -2, 1.3, 1.7, INK); spot(l, T, 2.2, -2, 1, 1.6, INK); spot(l, T, 0.6, 3, 1.5, 2, INK); });
  if (k < 0.8) flakes(f, X, CG - 20 - k * 22, 26, 20, 9 - round(k * 8), WINE, 3 + round(k * 9), 0);
}
foe('cantor', 88, 80, [18, 40], {
  idle: [4, (f, i) => { const t = i / 4 * 2 * PI; cantor(f, { up: 3 + [0, 1, 2, 1][i], ph: t, sway: 0.3 + sin(t) * 0.25, lean: sin(t) * 0.8, bell: [10, -20, sin(t + 1) * 0.16], book: [13, -30, -0.1], mouth: [0.3, 0.45, 0.6, 0.45][i], nod: sin(t) * 0.05 }); }],
  warn: [3, (f, i) => cantor(f, { up: [4, 6, 7][i], ph: 1 + i * 1.6, sway: -0.2 - i * 0.2, lean: [-0.5, -1.5, -2.5][i], high: 1, bell: [[14, -36, 2.75], [16, -40, 3.65], [15, -43, 2.6]][i], elbow: 1, book: [[11, -23, -0.1], [11, -22, 0], [11, -21, 0.05]][i], mouth: [0.8, 1.2, 1.6][i], glow: [1, 2, 3][i], nod: [-0.08, -0.16, -0.22][i], rings: (g, x, y) => { const c = pt(at(x, y, [2.75, 3.65, 2.6][i]), 0, 7); ring(g, c[0], c[1], 9 + i * 1.5, WINE[5], i * 0.07, 0.35); if (i) ring(g, c[0], c[1], 13 + i * 1.5, i > 1 ? WAX[4] : WINE[4], 0.5 + i * 0.05, 0.55); } })],
  hit: [2, (f, i) => cantor(f, { up: 5 - i, ph: 5 + i, sway: 1 + i * 0.2, lean: 3.5, bell: [[17, -32, -1.15], [18, -28, -0.75]][i], elbow: 1, book: [10, -22, 0.2], mouth: 1.9 - i * 0.4, glow: 4 - i, nod: 0.12, lift: -5, rings: (g, x, y) => { const c = pt(at(x, y, -1), 0, 9); ring(g, c[0], c[1], 9 + i * 5, WAX[4 - i], 0.1, 0.45); } })],
  rest: [2, (f, i) => cantor(f, { up: 1 + i, ph: 2 + i * 0.8, sway: 0.1, lean: 3, bow: 4 + i, bell: [11, -12 + i, 0.1 - i * 0.2], book: [9, -18 + i, 0.5], mouth: 0.2, nod: 0.42 + i * 0.05, head: [2, 2] })],
  hurt: [1, (f) => cantor(f, { up: 5, ph: 3, sway: -0.9, lean: -5, bell: [11, -24, 1.1], book: [16, -38, -0.9], mouth: 1.7, nod: -0.4, head: [-2, 0], lift: 3 })],
  die: [5, (f, i) => cantorFall(f, [0.18, 0.42, 0.66, 0.86, 1][i])]
}, { floor: 1 });

/* Necromancer: the bishop of the bell tower. A crooked mitre, wax run down from the candles he wears, a crozier with an ember caged in its crook.
   staff: [x, y, angle] of the hand on it; orb 0..3: what burns before his chest, where the beam starts; near: that hand */
const NG = 93;
function crozier(f, W, hot = 1) {
  f.part((l) => { limb(l, W, 0, 26, 0.6, 8, 1.2, 1.3, WOOD, 1); limb(l, W, 0.6, 8, -0.4, -14, 1.3, 1.3, WOOD, 1); });
  f.part((l) => { let a = [-0.4, -14]; for (let i = 0; i <= 22; i++) { const t = -PI + i / 22 * 4.9, r = 6.6 - i * 0.16, b = [6.2 + cos(t) * r, -18 + sin(t) * r * 1.05]; limb(l, W, a[0], a[1], b[0], b[1], 1.55 - i * 0.02, 1.5 - i * 0.02, BRONZE, 1); a = b; } for (const v of [-13, 3]) limb(l, W, -1.8, v, 1.8, v, 1.2, 1.2, BRONZE); limb(l, W, -1.4, 26.4, 1.4, 26.4, 1, 1, BRONZE); });
  f.part((l) => stamp(l, W, 4, -20.5, hot > 1 ? ['.bcb.', 'bcdcb', 'cdedc', 'bcdcb', '.bcb.'] : ['.....', '..b..', '.bcb.', '..b..'], EMBER), { sep: false });
}
function necro(f, p) {
  const X = 52, y = NG, nk = [X + (p.lean || 0), y - 45 + (p.bow || 0)], O = at(0, 0), sw = p.sway || 0;
  const hd = [nk[0] + 2 + (p.head?.[0] || 0), nk[1] - 5 + (p.head?.[1] || 0)], T = at(hd[0], hd[1], p.nod || 0), W = at(X + p.staff[0], y + p.staff[1], p.staff[2] || 0);
  const sleeve = (l, S, h, s, r, b) => { const E = joint(S[0], S[1], h[0], h[1], 10, 10.5, s), a = atan2(h[1] - E[1], h[0] - E[0]), n = hypot(h[0] - E[0], h[1] - E[1]) - 1.2, Q = at(E[0], E[1], a); limb(l, O, S[0], S[1], E[0], E[1], 3.6, 3.8, r, b); limb(l, Q, 0, 0, n - 2, 0.6, 3.4, 4, r, b); plate(l, Q, [[n - 5, 3], [n, 2], [n - 2, 11 - abs(a) * 2], [n - 6.4, 8]], r, { w: 2, b }); limb(l, Q, n - 0.6, -3, n - 0.6, 4, 0.8, 0.8, BRONZE); return a; };
  crozier(f, W, p.hot || 1);
  f.part((l) => { const a = sleeve(l, [nk[0] + 3, nk[1] + 7], [W.x - 0.5, W.y], p.elbow2 || 1, NIGHT, 0); hand(l, W.x, W.y, a); });
  /* the cope, open over a wine alb */
  f.part((l) => cloth(l, nk[1] + 4, y - 3, (k) => lerp(nk[0], X, min(1, k * 1.4)) - sw * k * k * 5, (k) => 6.4 + k * 3 + k ** 3 * 5, NIGHT, { folds: 3.5, ph: p.ph || 0, torn: 4, seed: 21, step: (u, k, x, Y) => { const a = 0.14 - k * 0.22, b = 0.6 + k * 0.06; if (u < a - 0.13 || u > b + 0.12) return; if (u < a || u > b) return BRONZE[(Y + floor(u * 2)) % 5 === 0 ? 4 : u < a ? 2 : 3]; const w = cos((u - a) / (b - a) * PI * 3 + (p.ph || 0)); return WINE[w > 0.4 ? 3 : w > -0.4 ? 2 : 1]; } }));
  /* wax over his shoulders, still running */
  f.part((l) => fill(l, O, nk[0] - 16, nk[1] - 2, nk[0] + 14, nk[1] + 34, (u, v) => { const a = (u - nk[0] + 0.8) / 10.6, top = nk[1] + 0.5 + a * a * 5.5; if (abs(a) > 1 || v < top) return null; const c = floor((u + 200) / 2), len = 5 + hash(c, 31) * 6 + (hash(c, 32) > 0.72 ? 8 : 0) + (1 - a * a) * 3 + (hash(c, 33) > 0.5 ? (p.run || 0) : 0); return v < top + len ? { r: WAX, n: [a * 0.85 + (((u + 200) % 2) - 1) * 0.35, v < top + 4 ? -0.5 : 0.02, 0.6], b: v > top + len - 1.6 ? 1 : v > top + 6 ? -1 : 0 } : null; }));
  for (const [u, v, n] of [[-10.4, 4, 4], [8.4, 2.6, 3]]) { f.part((l) => limb(l, O, nk[0] + u, nk[1] + v + 2, nk[0] + u, nk[1] + v - n, 1.5, 1.3, WAX, 0)); f.part((l) => stamp(l, O, floor(nk[0] + u) - 1, floor(nk[1] + v - n) - 5, (p.fl || 0) % 2 ? ['.c.', '.d.', 'cec', '.d.'] : ['c..', '.d.', '.ed', '.d.'], EMBER), { sep: false }); }
  /* hood, the dark in it, two embers; the mitre has slipped */
  const M = at(...pt(T, -1.5, -6), (p.nod || 0) - 0.16);
  f.part((l) => { plate(l, M, [[-7, 1], [-8.4, -7], [-3, -19], [-0.4, -14], [0, 0]], BONE, { b: -2, w: 2 }); });
  f.part((l) => { plate(l, M, [[-5.6, 2], [-6.6, -8], [1.2, -21], [7.4, -8], [6.6, 1.4]], BONE, { w: 2.2, step: (u, v) => (abs(u - 0.6) < 0.9 && v < -4 || (abs(v + 9) < 0.9 && abs(u - 0.6) < 4) ? -9 : undefined) }); });
  f.part((l) => { limb(l, M, 0.6, -18, 0.6, -2, 0.95, 0.95, WINE, 0); limb(l, M, -3, -9.4, 4.4, -9.4, 0.95, 0.95, WINE, 0); }, { sep: BONE[2] });
  f.part((l) => { ball(l, T, -1.4, 0.4, 8, 8.4, NIGHT, 0); limb(l, T, -6, 5, 5, 6.6, 2.4, 2, NIGHT, 0); });
  f.part((l) => limb(l, M, -6.8, 1.4, 7.2, 0.6, 1.4, 1.4, BRONZE, 0));
  f.part((l) => fill(l, T, -2, -4.6, 8, 7, (u, v) => (hypot((u - 2.4) / 4.6, (v - 1) / 5.4) < 1 ? INK : null)), { sep: NIGHT[5] });
  f.part((l) => { limb(l, T, 1.4, 5, 5.6, 4.6, 1.3, 1, BONE, -1); }, { sep: false });
  f.part((l) => { stamp(l, T, 0.4, -0.4, p.eye > 1 ? ['cde', '.c.'] : ['bcd'], EMBER); stamp(l, T, 5, -0.4, p.eye > 1 ? ['ed', 'c.'] : ['c'], EMBER); }, { sep: false });
  /* the hand before his chest and what it holds */
  const h = [X + p.near[0], y + p.near[1]]; f.part((l) => { const a = sleeve(l, [nk[0] - 2, nk[1] + 8], h, p.elbow || 1, NIGHT, 1); hand(l, h[0], h[1], a - 0.3); });
  if (p.orb) f.part((l) => { const c = [X + (p.at?.[0] ?? 9), y - 28 + (p.at?.[1] || 0)], r = [0, 2.2, 3.4, 5][p.orb]; fill(l, at(c[0], c[1]), -r - 4, -r - 4, r + 4, r + 4, (u, v) => { const d = hypot(u, v); if (d < r * 0.45) return { glow: BONE[5] }; if (d < r * 0.8) return { glow: WINE[5] }; if (d < r) return { glow: WINE[4] }; return (abs(u) < 0.6 || abs(v) < 0.6) && d < r + 3 && p.orb > 1 ? { glow: WINE[4] } : null; }); }, { sep: false });
}
function necroFall(f, k) {
  const X = 52, q = min(1, k * 1.1), e = q * q;
  crozier(f, at(X + lerp(12, 17, q), NG - lerp(34, 4, e), lerp(0.05, 1.5, e)));
  f.part((l) => cloth(l, NG - lerp(46, 9, e), NG - 2.5, () => X - 2, (j) => lerp(8, 17, e) * (0.35 + j * 0.65), NIGHT, { folds: 4, ph: 1 + k * 2, torn: 3, seed: 21 }));
  f.part((l) => cloth(l, NG - lerp(46, 11, e), NG - lerp(30, 3, e), () => X - 3, (j) => lerp(8, 12, e) * (0.4 + j * 0.6), WAX, { folds: 4, ph: 0.4, torn: 4, seed: 8, deep: 0.5 }));
  const M = at(X + lerp(2, -15, q), NG - lerp(56, 4, e) - sin(q * PI) * 7, -lerp(0.2, 1.75, q));
  f.part((l) => plate(l, M, [[-5.6, 2], [-6.6, -8], [1.2, -21], [7.4, -8], [6.6, 1.4]], BONE, { w: 2.2 })); f.part((l) => { limb(l, M, 0.6, -18, 0.6, -2, 0.95, 0.95, WINE); limb(l, M, -3, -9.4, 4.4, -9.4, 0.95, 0.95, WINE); }, { sep: BONE[2] }); f.part((l) => limb(l, M, -6.8, 1.4, 7.2, 0.6, 1.4, 1.4, BRONZE));
  if (k < 0.85) flakes(f, X, NG - 22 - k * 26, 26, 22, 10 - round(k * 8), EMBER, 5 + round(k * 9), 1);
}
const NIDLE = (i) => { const t = i / 4 * 2 * PI; return { lean: 0, ph: t * 0.5, sway: 0.15 + sin(t) * 0.15, staff: [14, -33 + [0, 0, 1, 1][i], 0.04], near: [6, -27 + [0, 0, 1, 1][i]], nod: 0.06 + sin(t) * 0.03, bow: [0, 0, 1, 1][i], fl: i, run: i, eye: 1 }; };
foe('necro', 104, 96, [18, 40], {
  idle: [4, (f, i) => necro(f, NIDLE(i))],
  warn: [3, (f, i) => necro(f, { lean: [-0.5, -1.5, -2.5][i], ph: 1 + i, sway: -0.2 * i, staff: [[14, -40, -0.02], [13, -48, -0.1], [11, -53, -0.16]][i], hot: 2, near: [[8, -28], [9, -27], [8, -26]][i], orb: i + 1, nod: [-0.02, -0.08, -0.12][i], fl: i, run: 2, eye: 2 })],
  hit: [3, (f, i) => necro(f, { lean: [3.5, -1, -3][i], ph: 4 + i * 0.7, sway: [1.2, 0.8, 0.4][i], staff: [[17, -40, 0.42], [15, -39, 0.3], [13, -37, 0.16]][i], hot: 2, near: [[14, -28], [12, -29], [10, -30]][i], at: [[17, 0], [15, 0], [13, -1]][i], orb: [3, 3, 2][i], nod: [0.12, -0.06, -0.12][i], fl: i, run: 3, eye: 2 })],
  blink: [4, (f, i) => { necro(f, { ...NIDLE(0), near: [4, -34], nod: 0.2, staff: [12, -33, 0] }); dissolve(f, [0.14, 0.36, 0.6, 0.84][i], { down: 0 }); flakes(f, 52, 78 - i * 14, 30, 22, 5 + i * 2, EMBER, i + 40, 1); }],
  rest: [2, (f, i) => necro(f, { lean: 4, bow: 4 + i, ph: 2 + i * 0.5, sway: 0.1, staff: [15, -27 + i, -0.06], near: [13, -33 + i], elbow: 1, nod: 0.34 + i * 0.04, head: [2, 2], fl: i, run: 1 + i, eye: 1 })],
  hurt: [1, (f) => necro(f, { lean: -5, ph: 3, sway: -0.9, staff: [11, -38, -0.4], near: [3, -27], elbow: 1, nod: -0.36, head: [-2, 1], fl: 1, run: 2, eye: 2 })],
  die: [5, (f, i) => necroFall(f, [0.18, 0.42, 0.66, 0.86, 1][i])]
}, { floor: 1 });

/* Shade: what the candles did not reach. A cowl and a train of dark with a violet edge, two bone eyes, and wax for tears.
   claws: two hands [x, y]; train: how far the hem lags */
const SG = 61;
function shade(f, p) {
  const X = 36, O = at(0, 0), nk = [X + (p.lean || 0), SG - 30 + (p.sink || 0)], hd = [nk[0] + 1 + (p.head?.[0] || 0), nk[1] - 5 + (p.head?.[1] || 0)], T = at(hd[0], hd[1], p.nod || 0), thin = p.thin || 1;
  const claw = (l, S, h, b) => { const E = joint(S[0], S[1], h[0], h[1], 10, 11, p.elbow || 1), a = atan2(h[1] - E[1], h[0] - E[0]); limb(l, O, S[0], S[1], E[0], E[1], 2.2, 1.6, NIGHT, 1 + b); limb(l, O, E[0], E[1], h[0], h[1], 1.6, 1.2, NIGHT, 1 + b); for (const q of [-0.5, 0, 0.5]) limb(l, at(h[0], h[1], a + q + (p.curl || 0.2)), 0, 0, 5.6 - abs(q) * 2, 0.6, 0.9, 0.35, BONE, b); };
  if (p.claws) f.part((l) => claw(l, [nk[0] + 3, nk[1] + 7], [X + p.claws[1][0], SG + p.claws[1][1]], -2));
  f.part((l) => cloth(l, nk[1] + 1, SG - 8, (k) => lerp(nk[0] - 0.5, X, min(1, k * 1.2)) - (p.train || 0) * k * k + sin(k * 5 + (p.ph || 0)) * k * 1.6, (k) => (6.8 + sin(k * PI) * 1.8 + k * 0.6) * thin, NIGHT, { folds: 3, teeth: 4.2, ph: p.ph || 0, torn: 14, seed: 9 }));
  f.part((l) => { ball(l, T, -1, 0, 7.6 * (thin * 0.5 + 0.5), 8.6, NIGHT, 0); plate(l, T, [[-3, -8.6], [-10 - (p.train || 0) * 0.3, -6], [-7, 1], [-4, 5]], NIGHT, { w: 2, b: 0 }); });
  f.part((l) => fill(l, T, -4, -6, 7, 9, (u, v) => (hypot((u - 1.6) / 4.9 / (thin * 0.4 + 0.6), (v - 1) / 7) < 1 ? INK : null)), { sep: NIGHT[5] });
  /* tears of wax, to the chest */
  const run = p.run || 0; f.part((l) => { for (const [u, n, w] of [[-0.4, 13, 2], [4.4, 9, 1]]) for (let i = 0; i < n + (run + (u > 0 ? 2 : 0)) % 4; i++) { const [x, y] = pt(T, u, 2 + i), bend = i > 7 ? -(i - 7) * (p.nod || 0) : 0; for (let q = 0; q < (i > 6 ? 1 : w); q++) l.put(floor(x + bend) + q, floor(y), WAX[q ? 1 : i < 2 ? 4 : i % 5 === 4 ? 4 : 3]); } }, { sep: false });
  f.part((l) => { const e = { 1: ['.e', 'ee', 'ee', 'e.'], 2: ['ee', 'ee'], 3: ['ee.', 'eee', '.ee', '..e'] }[p.eye || 1]; for (const [u, k] of [[-1.4, 0], [3.6, 1]]) e.forEach((r, j) => [...r].forEach((c, i) => c === 'e' && !(k && i > 1) && px(l, T, u + i, -2 + j, BONE[j ? 5 : 4], 1))); }, { sep: false });
  if (p.claws) f.part((l) => claw(l, [nk[0] - 2, nk[1] + 8], [X + p.claws[0][0], SG + p.claws[0][1]], 0));
  /* its edge: the one thing the dark gives away */
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const c = f.at(x, y), n = NIGHT.indexOf(c); if (n < 0) continue; if (f.at(x - 1, y) < 0 || f.at(x, y - 1) < 0) f.put(x, y, NIGHT[5]); else if (f.at(x + 1, y) < 0) f.put(x, y, NIGHT[4]); }
}
foe('shade', 72, 64, [19, 44], {
  idle: [4, (f, i) => { const t = i / 4 * 2 * PI; shade(f, { lean: 3, train: 7 + sin(t) * 1.5, ph: t, sink: sin(t) * 1, claws: [[9 + cos(t), -17 + sin(t)], [13 - cos(t), -20]], nod: 0.1, run: i }); }],
  cower: [2, (f, i) => shade(f, { lean: -5, train: -3 - i, ph: 1 + i * 1.4, sink: 4 + i, thin: 0.86, claws: [[7, -33 + i], [9, -28 + i]], elbow: 1, curl: -0.9, nod: -0.28, head: [-1, 1], eye: 2, run: 1 + i })],
  warn: [2, (f, i) => shade(f, { lean: [-2, -4.5][i], train: [2, 0][i], ph: 2 + i, sink: [1, 2][i], thin: 0.84, claws: [[[-10, -36], [-14, -41]][i], [[8, -38], [5, -46]][i]], elbow: -1, curl: -0.6, nod: [-0.12, -0.26][i], eye: 3, run: 2 + i })],
  hit: [2, (f, i) => { shade(f, { lean: [8, 7][i], train: [15, 12][i], ph: 4 + i, sink: 3, thin: 0.8, claws: [[[18, -26], [16, -16]][i], [[20, -32], [19, -22]][i]], elbow: 1, curl: 0.3, nod: 0.26, eye: 3, run: 3 }); crescent(f, 40, 36, [23, 22][i], [-1.3, -0.7][i], [0.35, 1.1][i], [6, 4][i]); }],
  rest: [2, (f, i) => shade(f, { lean: 4, train: 3 + i, ph: 5 + i, sink: 6 + i, claws: [[7, -9 + i], [11, -10 + i]], elbow: 1, nod: 0.4, head: [1, 2], eye: 2, run: i * 2 })],
  die: [4, (f, i) => { shade(f, { lean: 1, train: 2, ph: 6 + i, sink: 3 - i, thin: [0.9, 0.75, 0.6, 0.45][i], nod: -0.2, eye: [3, 3, 2, 2][i], run: 3 }); dissolve(f, [0.18, 0.45, 0.7, 0.9][i], { r: WAX.slice(1), keep: (x, y) => f.g[y * f.w + x] }); flakes(f, 36, 48 - i * 7, 20, 22, 6 + i, ASH, 60 + i, 0); }]
});

/* Censer: a thurible the size of a man's chest, bronze gone green, coals behind its windows. sw 0..6: how far it hangs over */
foe('censer', 56, 56, [28, 28], {
  swing: [21, (f, i) => {
    const a = (floor(i / 3) - 3) / 3 * 0.62, T = at(28, 28, -a), g = i % 3, old = (u, v) => hash(floor(u / 3 + 20), floor(v / 2 + 20), 3) > 0.64 ? VERD : BRONZE;
    f.part((l) => { for (const u of [-10.5, 10.5]) limb(l, T, 0, -21, u, -2, 0.75, 0.75, IRON, 1); limb(l, T, 0, -22, 0, -18.5, 2, 1.6, IRON, 1); });
    f.part((l) => { limb(l, T, 0, 12, 0, 14.4, 3, 2.6, BRONZE); limb(l, T, -4.4, 15, 4.4, 15, 1.1, 1.1, BRONZE); });
    f.part((l) => fill(l, T, -13, -1, 13, 13.5, (u, v) => { const w = 12.6 * sqrt(max(0, 1 - (max(0, v + 0.5) / 13.4) ** 2)); return abs(u) <= w ? { r: old(u, v), n: [u / 12.6 * 0.95, v / 13 * 0.9 - 0.05, 0.55] } : null; }));
    /* lid: three gables and a spire */
    f.part((l) => { limb(l, T, 0, -8, 0, -17, 2.6, 1.2, BRONZE, 1); fill(l, T, -12, -13.5, 12, -1, (u, v) => { const w = 11 * (1 - ((-v - 1) / 12.5) ** 1.5); return abs(u) <= w ? { r: old(u + 50, v), n: [u / 12, -0.25, 0.6], b: 0 } : null; }); });
    for (const u of [-7.4, 7.4, 0]) f.part((l) => plate(l, T, [[u - 3.6, -1], [u - 3.6, -6], [u, -11 - (u ? 0 : 1.5)], [u + 3.6, -6], [u + 3.6, -1]], BRONZE, { w: 0.9, b: u ? 0 : 1 }));
    f.part((l) => limb(l, T, -12.4, 0, 12.4, 0, 1.6, 1.6, BRONZE, 1));
    f.part((l) => { for (const u of [-8, -4, 0, 4, 8]) px(l, T, u, 0.2, BRONZE[1]); }, { sep: false });
    const hot = [[2, 3, 1], [3, 4, 2], [2, 4, 1]][g];
    f.part((l) => { for (const u of [-7.4, 0, 7.4]) fill(l, T, u - 1.2, -7.6, u + 1.2, -2.4, (p, q) => { const d = abs(p - u), w = q < -5.6 ? 0.6 : 1.15; return d <= w ? { glow: EMBER[q > -4 ? hot[1] : q > -6 ? hot[0] : hot[2]] } : null; }); }, { sep: BRONZE[1] });
    f.part((l) => { for (const u of [-6, 0, 6]) fill(l, T, u - 1.6, 3.6, u + 1.6, 7, (p, q) => (hypot(p - u, q - 5.5 + abs(u) * 0.12) < 1.5 ? { glow: EMBER[(g + (u > 0) + (u < 0)) % 3 ? 2 : 1] } : null)); }, { sep: BRONZE[1] });
  }]
});
/* The Sexton: bell-ringer's armour with no man in it. The breast is cast like a bell, the helm carries a bell's crown, the hammer is the clapper of the great one.
   near, far: feet [x, lift, tip], or a knee on the floor: { k, f }. hn, hf: hands. maul: [x, y, aim] where the near hand holds it, or nothing: it is in the air */
const XG = 101, XX = 72;
function maulHead(l, T) {   /* the clapper: a pear of iron in two bronze hoops; its middle at the origin, the shaft leaves to -u */
  fill(l, T, -9, -9.5, 15, 9.5, (u, v) => { const w = u < 2 ? 8.6 * sqrt(max(0, 1 - ((u - 2) / 10.5) ** 2)) : u < 9 ? 8.6 * sqrt(max(0, 1 - ((u - 2) / 9) ** 2)) : 0; return abs(v) <= w ? { r: IRON, n: [(u - 2) / 10, v / 8.8, 0.5], b: hash(floor(u / 3 + 30), floor(v / 2 + 30), 2) > 0.85 ? -1 : 0 } : null; });
  ball(l, T, 11, 0, 3.8, 3.8, IRON);
}
function maulHoops(l, T) { for (const [u, w] of [[-4.4, 7], [5.6, 7.9]]) fill(l, T, u - 1.3, -w - 0.6, u + 1.3, w + 0.6, (p, v) => ({ r: BRONZE, n: [0, v / (w + 0.4), 0.55] })); }
function maul(f, T, len = 40) {   /* T: the middle of the head */
  f.part((l) => { limb(l, T, -len, 0, -7, 0, 1.6, 1.8, WOOD, 1); }); f.part((l) => { limb(l, T, -len - 1, 0, -len + 2, 0, 2.2, 2, IRON); for (const u of [-len + 11, -len + 13.5, -len + 16]) limb(l, T, u, -1.4, u - 1, 1.4, 0.7, 0.7, WAX, -1); });
  f.part((l) => maulHead(l, T)); f.part((l) => maulHoops(l, T));
}
/** green runs down from under each band, as on the great bell */
const patina = (u, v) => { const c = floor(u / 2 + 40), top = v > 5 ? 5 : v > -7 ? -7 : -13; return hash(c, top, 23) > 0.45 && v < top + 2 + hash(c, top, 24) * 8 ? VERD : BRONZE; };
function helm(f, T0, lit = 1) {
  const T = { ...T0, k: 0.88 };
  /* a bell's crown on his head */
  f.part((l) => { for (const [u, r] of [[-4.6, 2.8], [4.4, 2.8], [0, 3.8]]) fill(l, T, u - r, -9 - r * 1.7, u + r, -7, (p, q) => { const d = hypot(p - u, (q + 9) / 1.35); return d <= r && d > r - 1.7 ? { r: BRONZE, n: [(p - u) / r, -0.4, 0.5] } : null; }); });
  f.part((l) => fill(l, T, -9, -9.5, 9.5, 10, (u, v) => { const w = v < -6 ? 8 * sqrt(max(0, 1 - ((-6 - v) / 3.8) ** 2)) : 8 + (v + 6) * 0.05, c = v > 6 ? (v - 6) * 0.9 : 0; return u >= -w && u <= w + 0.8 - c * 0.8 ? { r: IRON, n: [u / 9, v < -6 ? -0.8 : 0.02, 0.6] } : null; }));
  f.part((l) => { limb(l, T, -7.8, -6, 8, -6, 1.1, 1.1, BRONZE); limb(l, T, 4, -6, 3.4, 9, 1.2, 1, BRONZE, 1); });
  f.part((l) => { fill(l, T, -2.6, -2.6, 9.4, 0.4, (u) => (abs(u - 3.9) < 1.2 ? null : INK)); for (const [u, v] of [[-2, 3], [0, 3], [-2, 5], [0, 5], [6.6, 3], [6.6, 5]]) px(l, T, u, v, INK); }, { sep: IRON[4] });
  if (lit) f.part((l) => { for (const u of lit > 1 ? [-1, 0, 1, 6, 7] : [0, 6]) px(l, T, u, -1.2, EMBER[lit > 1 ? (u === 0 || u === 6 ? 4 : 3) : 1], 1); if (lit > 1) for (const u of [0, 6]) px(l, T, u, -0.2, EMBER[2], 1); }, { sep: false });
}
const pauldron = (f, T, s = 1) => { f.part((l) => fill(l, T, -10 * s, 0, 9 * s, 10 * s, (u, v) => (abs(u) < (9.6 - max(0, v - 5) * 1.1) * s ? { r: IRON, n: [u / 11, v / 14, 0.6], b: -1 } : null))); f.part((l) => limb(l, T, -2 * s, -6 * s, -4 * s, -13 * s, 2.2 * s, 0.5, IRON, 1)); f.part((l) => { ball(l, T, 0, 0, 10 * s, 7.8 * s, IRON); }); f.part((l) => { limb(l, T, -9.4 * s, 3.4 * s, 9.2 * s, 3.4 * s, 1.35, 1.35, BRONZE); for (const u of [-6, 0, 6]) px(l, T, u * s, 3 * s, BRONZE[5]); }); };
const gaunt = (l, x0, y0, x1, y1) => { limb(l, at(0, 0), x0, y0, x1, y1, 3.2, 3.9, IRON); const a = atan2(y1 - y0, x1 - x0), n = hypot(x1 - x0, y1 - y0), Q = at(x0, y0, a); limb(l, Q, 1.6, -3.6, 1.6, 3.6, 1.2, 1.2, BRONZE); limb(l, Q, n - 1, -2, n + 1.8, 0.6, 2.8, 2.7, IRON, 1); };
function greave(l, K, A, tip = 0) {
  limb(l, at(0, 0), K[0], K[1] + 1.5, A[0], A[1] - 1, 4.4, 3.2, IRON); ball(l, at(0, 0), K[0] + 0.6, K[1], 4.1, 3.9, BRONZE, 0);
  plate(l, at(A[0], A[1], tip), [[-4.4, -1.6], [0.6, -2.6], [5, 0], [9.4, 2.4], [9.4, 4.4], [-4.4, 4.4]], IRON, { w: 2 });
}
const cuirass = (l, T) => {
  fill(l, T, -15, -13, 15, 15, (u, v) => { const k = (v + 13) / 28, w = 8.4 + sin(min(1, k * 1.4) * PI / 2) * 2.6 + max(0, k - 0.66) ** 2 * 32; return abs(u) <= w ? { r: patina(u, v), n: [u / w * 0.95, k > 0.88 ? 0.45 : -0.14 + k * 0.1, 0.55], b: abs(v - 4.4) < 1 || abs(v + 7.4) < 0.6 || abs(v - 11) < 0.6 ? -2 : 0 } : null; });
};
function sexton(f, p) {
  const X = XX, O = at(0, 0), hip = [X + (p.hip?.[0] || 0), XG - 30 + (p.hip?.[1] || 0)], nk = [hip[0] + (p.lean || 0), hip[1] - (p.tall ?? 26) + (p.breath || 0)], a = atan2(nk[0] - hip[0], hip[1] - nk[1]) * 0.75, sw = p.sway || 0;
  const hd = [nk[0] + 3 + (p.head?.[0] || 0), nk[1] - 6.5 + (p.head?.[1] || 0)];
  const leg = (l, q, hx) => { const h = [hip[0] + hx, hip[1] + 1]; let K, A, tip = 0; if (q.k) { K = [X + q.k[0], XG + q.k[1]]; A = [X + q.f[0], XG + q.f[1]]; tip = q.f[2] || 0; } else { A = [X + q[0], XG - 4.2 - (q[1] || 0)]; tip = q[2] || 0; K = joint(h[0], h[1], A[0], A[1], 14, 14.4, -1); } limb(l, O, h[0], h[1], K[0], K[1], 4.6, 3.8, IRON, -1); greave(l, K, A, tip); };
  const arm = (l, S, h, s) => { const E = joint(S[0], S[1], h[0], h[1], 12, 12.5, s); limb(l, O, S[0], S[1], E[0], E[1], 3, 2.8, IRON, -1); ball(l, O, E[0], E[1], 3.2, 3.2, IRON); gaunt(l, E[0], E[1], h[0], h[1]); };
  const C = at(lerp(hip[0], nk[0], 0.46), lerp(hip[1], nk[1], 0.46) - 0.5, a), S = pt(C, -7.5, -8.4), S2 = pt(C, 8, -8), hn = [X + p.hn[0], XG + p.hn[1]], hf = p.hf ? [X + p.hf[0], XG + p.hf[1]] : null;
  const M = p.maul && pt(at(hn[0], hn[1], p.maul[0]), p.maul[1] ?? 24, 0), MT = M && at(M[0], M[1], p.maul[0]), hit = () => maul(f, MT, p.maul[2] || 38);
  /* what is left of a cloak */
  f.part((l) => cloth(l, nk[1] + 4, min(XG - 9, nk[1] + 46), (k) => nk[0] - 8 - k * (3 + sw * 6) - sin(k * PI) * 2, (k) => 5 + k * 5, ASH, { folds: 2.5, ph: p.ph || 0, torn: 10, seed: 41, b: -1 }));
  if (p.maul && p.mback) hit();
  if (hf) f.part((l) => arm(l, S2, hf, p.e2 || 1), { dim: 1 });
  f.part((l) => leg(l, p.far, 4), { dim: 1 });
  pauldron(f, at(S2[0] + 1, S2[1] + 1, a), 0.72);
  f.part((l) => leg(l, p.near, -4));
  if (p.under) p.under(f);
  /* tabard: wine, an ash border, the bell on it worn away */
  f.part((l) => cloth(l, hip[1] - 1, min(XG - 7, hip[1] + 19), (k) => hip[0] + 2 - sw * k * k * 6, (k) => 8 + k * 1.6, WINE, { folds: 2, ph: 0.8 + (p.ph || 0), torn: 6, seed: 44, step: (u, k) => (abs(u) > 0.8 && k < 0.94 ? ASH[u < 0 ? 3 : 4] : k > 0.24 && k < 0.6 && hypot(u - 0.05, (k - 0.42) * 2.4) < 0.36 - (k < 0.4 ? 0.1 : 0) ? BRONZE[3] : undefined) }));
  f.part((l) => cuirass(l, C));
  f.part((l) => { for (const [u, v] of [[2, -5], [3, -4], [3, -3], [4, -2], [3, -1], [4, 0], [5, 1], [5, 2], [6, 3], [5, 6], [6, 7]]) px(l, C, u, v, INK); if (p.lit > 1) for (const [u, v] of [[4, -1], [5, 2]]) px(l, C, u, v, EMBER[2], 1); }, { sep: false });
  /* a belt of chain with two small bells on it */
  f.part((l) => { for (let i = 0; i < 8; i++) { const [x, y] = pt(C, -12 + i * 3.4, 14.4 + sin(i / 7 * PI) * 2.4); ball(l, O, x, y, 1.6, 1.3, IRON, i & 1 ? 1 : -1); } });
  f.part((l) => { for (const i of [0, 1]) { const [x, y] = pt(C, -8 + i * 5.4, 18.4 + i); fill(l, at(x, y, -sw * 0.3 + sin((p.ph || 0) + i) * 0.12), -2.4, -2, 2.4, 2.2, (u, v) => (abs(u) < 0.9 + (v + 2) * 0.34 ? { r: BRONZE, n: [u / 2.4, 0.1, 0.6] } : null)); } });
  helm(f, at(hd[0], hd[1], p.nod || 0), p.lit ?? 2);
  if (p.maul && !p.mback) hit();
  f.part((l) => arm(l, S, hn, p.e1 || 1));
  pauldron(f, at(S[0] - 0.5, S[1] + 1, a + (p.shrug || 0)));
  if (p.over) p.over(f);
}
const burst = (f, x, y, n, k, r) => f.part((l) => { for (let i = 0; i < n; i++) { const t = -PI * (0.08 + 0.84 * i / (n - 1)), d = 8 + k * (10 + hash(i, 51) * 12), X = x + cos(t) * d * 1.6, Y = min(XG - 1, y + sin(t) * d * 0.7); ball(l, at(X, Y), 0, 0, 2.6 - k * 1.2, 2.2 - k, r, 0); } });
const KNEEL = { near: { k: [-2, -4.4], f: [-15, -5, 0.5] }, far: [12] };
foe('sexton', 144, 104, [32, 44], {
  idle: [4, (f, i) => { const t = i / 4 * 2 * PI; sexton(f, { ...KNEEL, hip: [-2, 14], lean: 5, tall: 25, breath: [0, 0, 1, 1][i], ph: t * 0.5, sway: 0.08 + sin(t) * 0.1, hn: [16, -33 + [0, 0, 1, 1][i]], hf: [17, -30 + [0, 0, 1, 1][i]], maul: [PI / 2, 24, 34], nod: 0.34 + [0, 0.02, 0.04, 0.02][i], head: [1, 1.5], lit: 0 }); }],
  guard: [4, (f, i) => { const t = i / 4 * 2 * PI; sexton(f, { near: [-9], far: [9], hip: [0, 1], lean: 1.5, breath: [0, 0.6, 1.2, 0.6][i], ph: t * 0.5, sway: 0.15 + sin(t) * 0.12, hn: [10, -33 + [0, 0, 1, 1][i]], hf: [15, -26], maul: [-PI + 0.62, 31, 36], mback: 1, e1: -1, e2: -1, nod: 0.03, lit: 2 }); }],
  walk: [6, (f, i) => { const p = i / 6; sexton(f, { near: stride(p, 13, 5), far: stride(p + 0.5, 13, 5), hip: [0, [2.4, 1, -0.6, 2.4, 1, -0.6][i]], lean: 4, ph: p * 2 * PI, sway: 0.5 + sin(p * 4 * PI) * 0.3, hn: [10, -31 + [1, 0, -1, 1, 0, -1][i]], hf: [14 + cos(p * 2 * PI) * 5, -24], maul: [-PI + 0.62 + [0.04, 0, -0.04, 0.04, 0, -0.04][i], 31, 36], mback: 1, e1: -1, e2: -1, nod: 0.06, lit: 2, under: i % 3 === 0 ? (g) => burst(g, XX + 14, XG - 1, 4, 0.1, ASH) : null }); }],
  /* the throw: the hammer itself is in the air behind him, so his hands are empty from the first frame */
  hammer: [5, (f, i) => sexton(f, [
    { near: [-11], far: [11], hip: [-1, 3], lean: -2, hn: [-20, -36], e1: -1, hf: [17, -38], e2: 1, shrug: -0.3, nod: 0.04, sway: -0.2 },
    { near: [-13], far: [13, 3, -0.3], hip: [-4, 4], lean: -6, hn: [-25, -40], e1: -1, hf: [18, -42], e2: 1, shrug: -0.5, nod: -0.06, sway: -0.6 },
    { near: [-14], far: [15], hip: [4, 5], lean: 10, hn: [26, -33], e1: 1, hf: [2, -28], e2: 1, shrug: 0.45, nod: 0.14, sway: 1.2 },
    { near: [-13], far: [13], hip: [2, 4], lean: 5, hn: [24, -36], e1: 1, hf: [12, -24], e2: 1, shrug: 0.2, nod: 0.06, sway: 0.4 },
    { near: [-13], far: [12], hip: [-2, 5], lean: -3, hn: [14, -34], e1: 1, hf: [17, -32], e2: 1, shrug: -0.1, nod: 0, sway: -0.7 }][i])],
  charge: [6, (f, i) => { const r = (i - 2) / 4; sexton(f, i < 2 ? { near: [-16], far: [11], hip: [-6 - i * 2, 13 + i * 2], lean: 13 + i, tall: 16, hn: [-14 - i * 2, -15], e1: 1, hf: [16, -18], e2: 1, maul: [PI - 0.32, 22, 36], mback: 1, shrug: 0.5, nod: 0.3, head: [2, 3], sway: -0.1, ph: i, lit: 2, under: i ? (g) => burst(g, XX - 18, XG - 1, 5, 0.2, ASH) : null }
    : { near: stride(r, 17, 6), far: stride(r + 0.5, 17, 6), hip: [-4, 14 + (i % 2)], lean: 17, tall: 15, hn: [-14, -17], e1: 1, hf: [18, -20], e2: 1, maul: [PI - 0.14 + (i % 2) * 0.06, 22, 36], mback: 1, shrug: 0.7, nod: 0.4, head: [3, 4], sway: 1.5 + (i % 2) * 0.3, ph: i * 1.6, lit: 2, under: (g) => { wake(g, XX, XG - 26, 0, [[-9, -58 + (i % 2) * 5, -12, 2.4, 2], [2, -64 + (i % 2) * 8, -12, 3.4, 3], [13, -52, -14, 2.4, 2]], ASH); burst(g, XX - 22, XG - 1, 5, 0.25 * (i % 3), ASH); } }); }],
  toll: [5, (f, i) => sexton(f, [
    { near: [-10], far: [11], hip: [-1, 2], lean: -1, hn: [3, -50], e1: -1, hf: [9, -44], e2: 1, maul: [-PI / 2 - 0.5, 20, 34], shrug: -0.4, nod: -0.08, sway: -0.2 },
    { near: [-12], far: [13, 3, -0.25], hip: [-3, 1], lean: -4, hn: [-3, -58], e1: -1, hf: [6, -52], e2: 1, maul: [-PI / 2 - 0.12, 22, 32], shrug: -0.7, nod: -0.22, sway: -0.4 },
    { near: [-14], far: [16], hip: [4, 7], lean: 9, hn: [21, -34], e1: 1, hf: [23, -31], e2: 1, maul: [0.55, 20, 34], shrug: 0.4, nod: 0.16, sway: 1.4, under: (g) => crescent(g, XX + 10, XG - 34, 46, -1.9, 0.7, 16, BRONZE) },
    { near: [-14], far: [17], hip: [4, 10], lean: 12, tall: 21, hn: [21, -21], e1: 1, hf: [24, -18], e2: 1, maul: [0.62, 19, 34], shrug: 0.6, nod: 0.34, head: [1, 2], sway: 0.6, over: (g) => { burst(g, XX + 38, XG - 2, 9, 0.35, ASH); } },
    { near: [-14], far: [17], hip: [4, 10], lean: 12, tall: 21, breath: 1, hn: [21, -21], e1: 1, hf: [24, -18], e2: 1, maul: [0.62, 19, 34], shrug: 0.6, nod: 0.38, head: [1, 2], sway: 0.15, over: (g) => { burst(g, XX + 38, XG - 2, 7, 0.95, ASH); } }][i])],
  stagger: [3, (f, i) => { if (i) maul(f, at(XX - 26, XG - 9.4, PI + 0.06), 34); sexton(f, [
    { near: [-12], far: [10, 7, -0.5], hip: [-6, 1], lean: -10, hn: [-24, -52], e1: 1, hf: [16, -56], e2: -1, shrug: -0.5, nod: -0.42, head: [-3, 1], sway: -1.1, lit: 1 },
    { ...KNEEL, hip: [-3, 12], lean: 2, hn: [-14, -24], e1: -1, hf: [15, -26], e2: 1, nod: 0.1, sway: 0.5, lit: 1, over: (g) => burst(g, XX - 2, XG - 1, 6, 0.25, ASH) },
    { ...KNEEL, hip: [-3, 14.5], lean: 9, tall: 22, hn: [10, -7], e1: -1, hf: [17, -14], e2: 1, nod: 0.62, head: [2, 3], sway: 0.05, lit: 1 }][i]); }],
  hurt: [1, (f) => sexton(f, { near: [-11], far: [10, 3, -0.3], hip: [-4, 3], lean: -8, hn: [-14, -34], e1: -1, hf: [18, -36], e2: 1, shrug: -0.3, nod: -0.3, head: [-2, 0], sway: -0.8, lit: 1 })]
}, { floor: 1 });
/* the hammer in the air: eighths of a turn, the hurt circle round its head */
foe('maul', 72, 72, [22, 22], { spin: [8, (f, i) => { const T = at(36, 36, i * PI / 4); f.part((l) => fill(l, at(36, 36), -36, -36, 36, 36, (u, v) => { const d = hypot(u, v), k = (((i * PI / 4 + PI - atan2(v, u)) % (2 * PI)) + 2 * PI) % (2 * PI); return d < 30 && d > 30 - 5 * (1 - k / 1.5) && k > 0.12 && k < 1.5 ? BRONZE[k < 0.6 ? 4 : 3] : null; }), { sep: false }); maul(f, at(...pt(T, 1, 0), T.a), 28); }] });
/* and what he leaves: seven kinds of piece, each in eighths of a turn. The order is ArmorPiece.shape in js/dungeon/sexton.ts */
const PIECES = [
  (f, T) => helm(f, T, 0), (f, T) => pauldron(f, T, 0.9), (f, T) => { f.part((l) => cuirass(l, T)); f.part((l) => fill(l, T, -7, -13.6, 7, -10.6, (u, v) => (hypot(u / 6.6, (v + 12) / 1.6) < 1 ? INK : null)), { sep: BRONZE[4] }); f.part((l) => { for (const [u, v] of [[2, -5], [3, -4], [3, -3], [4, -2], [3, -1], [4, 0], [5, 1], [5, 2], [6, 3], [5, 6], [6, 7]]) px(l, T, u, v, INK); }, { sep: false }); },
  (f, T) => maul(f, at(...pt(T, 9, 0), T.a), 30), (f, T) => f.part((l) => { const Q = (u, v) => pt(T, u, v); gaunt(l, ...Q(-6, 0), ...Q(4, 0)); }),
  (f, T) => { f.part((l) => limb(l, T, 0, -6, 0, 5, 4.4, 3.3, IRON)); f.part((l) => ball(l, T, 0.6, -6, 4.2, 4, BRONZE)); f.part((l) => plate(l, T, [[-4.4, 4], [0.6, 3], [5, 5.6], [9, 8], [9, 10], [-4.4, 10]], IRON, { w: 2 })); },
  (f) => f.part((l) => cloth(l, 24, 33, () => 32, (k) => 6 + sin(k * PI / 2) * 11, WINE, { folds: 4, ph: 0.7, torn: 3, seed: 44, deep: 0.9 }))
];
foe('armour', 64, 64, [16, 16], Object.fromEntries(['helm', 'pauldron', 'cuirass', 'maul', 'gauntlet', 'greave', 'tabard'].map((k, n) => [k, [n === 6 ? 1 : 8, (f, i) => PIECES[n](f, at(32, 32, i * PI / 4))]])));

/* ══ writing them ═══════════════════════════════════════════════════════ */
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1]; };
const pack = (c) => (255 << 24 | (c & 255) << 16 | (c >> 8 & 255) << 8 | c >> 16) >>> 0;
const known = new Set([INK, ...RAMPS.flat()]);
function build(F) {
  const names = Object.keys(F.clips), n = names.reduce((s, k) => s + F.clips[k][0], 0), out = new P.Buf(F.fw * 4, F.fh * n), clips = {}, frames = [];
  let row = 0;
  for (const k of names) {
    clips[k] = [row, F.clips[k][0]];
    for (let i = 0; i < F.clips[k][0]; i++, row++) {
      const f = new Frame(F.fw, F.fh); F.clips[k][1](f, i); if (F.floor) f.c.fill(-1, (F.fh - 3) * F.fw); f.clean().outline(); frames.push([k, i, f]);
      const a = f.rim(1), b = f.rim(-1);
      for (let y = 0; y < F.fh; y++) for (let x = 0; x < F.fw; x++) {
        const j = y * F.fw + x, c = f.c[j], Y = row * F.fh + y; if (c < 0) continue;
        if (!known.has(c)) throw new Error(F.key + ' ' + k + i + ': colour off the palette ' + c.toString(16));
        out.px[Y * out.w + x] = pack(c);
        if (a[j]) out.px[Y * out.w + F.fw + x] = 0xffffffff;
        if (b[j]) out.px[Y * out.w + F.fw * 2 + x] = 0xffffffff;
        if (f.g[j]) out.px[Y * out.w + F.fw * 3 + x] = pack(c);
      }
      for (let q = 0; q < F.fw; q++) if (f.at(q, 0) >= 0) console.log('  !', F.key, k + i, 'touches the top');
      for (let q = 0; q < F.fh; q++) if (f.at(0, q) >= 0 || f.at(F.fw - 1, q) >= 0) { console.log('  !', F.key, k + i, 'touches a side'); break; }
    }
  }
  fs.mkdirSync(OUT, { recursive: true }); P.save(out, OUT + F.key + '.png');
  console.log(`    ch${F.key[0].toUpperCase() + F.key.slice(1)}: { src: IMG + 'church/${F.key}.png', w: ${out.w}, h: ${out.h}, frames: ${n}, cols: 4, fw: ${F.fw}, fh: ${F.fh}, hit: { w: ${F.hit[0]}, h: ${F.hit[1]} }, clips: { ${Object.entries(clips).map(([k, v]) => k + ': [' + v + ']').join(', ')} } },`);
  return frames;
}
/* the dungeon's light on it: its darkest tint, and a stand's (js/dungeon/gfx/light.ts probe) */
const LIGHTS = [['', [1, 1, 1], 0x3a3148], ['dark', [0.63, 0.58, 0.75], 0x1a1526], ['candle', [1, 0.76, 0.66], 0x4a3038]];
function contact(F, frames, dir) {
  const per = max(...Object.values(F.clips).map((c) => c[0])), names = Object.keys(F.clips), Z = 4, gw = F.fw * Z, gh = F.fh * Z + 14, W = max(per * gw, 640), one = Math.ceil(frames.length / floor(W / F.fw)) * F.fh;
  const b = new P.Buf(W, names.length * gh + (one + 12) * 3 + 8); b.px.fill(pack(0x241d30));
  const draw = (f, X, Y, z, m) => { for (let y = 0; y < F.fh; y++) for (let x = 0; x < F.fw; x++) { const c = f.at(x, y); if (c < 0) continue; const k = f.g[y * F.fw + x] ? [1, 1, 1] : m, v = pack(round((c >> 16) * k[0]) << 16 | round((c >> 8 & 255) * k[1]) << 8 | round((c & 255) * k[2])); for (let q = 0; q < z; q++) for (let p = 0; p < z; p++) b.pset(X + x * z + p, Y + y * z + q, v); } };
  names.forEach((k, r) => { P.text(b, 4, r * gh + 3, k + '  ' + F.clips[k][0] + 'f', pack(0xdccdae), 1); frames.filter((q) => q[0] === k).forEach(([, i, f]) => draw(f, i * gw, r * gh + 14, Z, [1, 1, 1])); });
  let Y = names.length * gh + 8; const cols = floor(W / F.fw);
  for (const [n, m, bg] of LIGHTS) { for (let y = 0; y < one + 12; y++) for (let x = 0; x < W; x++) b.pset(x, Y + y, pack(bg)); P.text(b, 4, Y + 3, '1x ' + n, pack(0xdccdae), 1); frames.forEach(([, , f], i) => draw(f, i % cols * F.fw, Y + 12 + floor(i / cols) * F.fh, 1, m)); Y += one + 12; }
  fs.mkdirSync(dir, { recursive: true }); P.save(b, path.join(dir, 'sheet-' + F.key + '.png'));
}
const only = opt('only')?.split(',');
for (const F of Object.values(FOES)) { if (only && !only.includes(F.key)) continue; const frames = build(F); if (opt('sheets')) contact(F, frames, path.resolve(opt('sheets'))); }
