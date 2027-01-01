/* Bake Polterghast's poses from his own parts into img/act4/polt/body{0,1,2}.png (codixel: P.Rig on the sprite, never a drawn creature).
   node scripts/polt/rig.mjs [previewDir]   one atlas per phase, a row per pose in the order of POSES in js/polt/gfx/rig-atlas.ts, cells 100x100 with his centre at 50,50.
   Parts turn on an 8x scale2x copy and each frame is shrunk back by mode, so the small sprite is never rotated (codixel 2.3).
   CODIXEL=/path/to/codixel/core/pixel.js if it is not at the usual place. */
import { createRequire } from 'node:module';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs'; import path from 'node:path';
import { CELL, POSES } from '../../js/polt/gfx/rig-atlas.ts';
const ROOT = path.resolve(import.meta.dirname, '../..'), P = createRequire(import.meta.url)(process.env.CODIXEL || '/home/neu/git/tools/codixel/core/pixel.js');
const OUT = ROOT + '/img/act4/polt', VIEW = process.argv[2] || '/tmp/polt-rig', K = 8, W = 45, H = 75;
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(VIEW, { recursive: true });

const sheet = P.load(ROOT + '/img/act4/calamity/Polterghast.png');
/* the source is exact 2x art: every second pixel is the picture */
const frames = Array.from({ length: 12 }, (_, f) => { const o = new P.Buf(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o.px[y * W + x] = sheet.px[(f * 150 + y * 2) * sheet.w + x * 2]; return o; });

/* ── parts: [parent, joint, tip, z, polygon]. thorax is the root; later polygons win ── */
const mir = (p) => p.map(([x, y]) => [W - x, y]);
const HORN = [[-1, -1], [22.4, -1], [22.4, 20], [15, 23], [13.5, 26], [11, 31], [11, 36], [9.5, 40], [9.5, 45], [6, 44], [6, 37], [3, 34], [-1, 27]];
const LEG = [[-1, 50], [13, 50], [13, 53], [11, 57], [9, 63], [10.5, 67], [12, 75.5], [-1, 75.5]];
const ARM = [[-1, 37], [6, 37], [6, 44], [9.5, 45], [10.5, 50], [-1, 50]];
const HORN3 = [[-1, -1], [22.4, -1], [22.4, 20], [15, 22], [14, 26], [12.5, 33], [11, 38], [7, 40], [3, 34], [-1, 27]];
const LEG3 = [[-1, 50], [14, 50], [13, 56], [12, 63], [13, 75.5], [-1, 75.5]];
function parts(red) {
  const horn = red ? HORN3 : HORN, leg = red ? LEG3 : LEG;
  const out = {
    thorax: [null, [22.5, 44], [22.5, 32], 3, [[0, 0], [45, 0], [45, 50], [0, 50]]],
    tail: ['thorax', [22.5, 51], [22.5, 70], 2, [[0, 50], [45, 50], [45, 75.5], [0, 75.5]]],
    hornL: ['thorax', [11, 37], [14, 3], 0, horn], hornR: ['thorax', [34, 37], [31, 3], 0, mir(horn)],
    legL: ['thorax', [12, 52], [6, 62], 1, leg], legR: ['thorax', [33, 52], [39, 62], 1, mir(leg)],
    footL: ['legL', [6, 62], [6, 74], 1, [[-1, 62], [12, 62], [12, 75.5], [-1, 75.5]]], footR: ['legR', [39, 62], [39, 74], 1, mir([[-1, 62], [12, 62], [12, 75.5], [-1, 75.5]])],
    core: ['thorax', [22.5, red ? 43 : 40], [22.5, red ? 39 : 36], 4, red ? [[18, 38], [27, 38], [27, 49], [18, 49]] : [[18, 34], [27, 34], [27, 46], [18, 46]]]
  };
  if (!red) Object.assign(out, { armL: ['thorax', [10, 45], [2, 43], 1, ARM], armR: ['thorax', [35, 45], [43, 43], 1, mir(ARM)] });
  return out;
}
function rigOf(buf, red, k) {
  const rig = new P.Rig(buf), def = parts(red), paint = {};
  for (const [n, [par, j, t, z, poly]] of Object.entries(def)) { rig.bone(n, par, j[0] * k, j[1] * k, t[0] * k, t[1] * k, z); paint[n] = poly.map(([x, y]) => [x * k, y * k]); }
  const J = Math.round(1.5 * k);
  rig.bind({ joint: J, paint });
  /* a seam is carried by the parent only where the two really meet, or a child's seam is left behind as a ghost line */
  const { w, h } = buf, own = rig.owner;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!rig.joint[i]) continue;
    const par = rig.bones[own[i]].parent; let meets = false;
    for (let v = Math.max(0, y - J); v <= Math.min(h - 1, y + J) && !meets; v++) for (let u = Math.max(0, x - J); u <= Math.min(w - 1, x + J); u++) if (own[v * w + u] === par) { meets = true; break; }
    if (!meets) rig.joint[i] = 0;
  }
  return rig;
}

/* Scale2x, on whole colours */
function scale2x(src) {
  const { w, h, px } = src, o = new P.Buf(w * 2, h * 2), at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : px[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = px[y * w + x], b = at(x, y - 1), d = at(x - 1, y), f = at(x + 1, y), g = at(x, y + 1), i = y * 2 * o.w + x * 2, ok = b !== g && d !== f;
    o.px[i] = ok && d === b ? d : e; o.px[i + 1] = ok && b === f ? f : e; o.px[i + o.w] = ok && d === g ? d : e; o.px[i + o.w + 1] = ok && g === f ? f : e;
  }
  return o;
}

/* ── the core: brighter for a wind-up, dim when spent; steps along his own colours ── */
const col = (r, g, b) => P.col([r, g, b, 255]);
const CYAN = [col(33, 36, 53), col(53, 57, 74), col(6, 106, 255), col(0, 140, 244), col(35, 200, 254), col(140, 238, 255), col(196, 247, 255), col(223, 255, 249), col(246, 249, 249)];
const RED = [col(28, 12, 38), col(92, 34, 62), col(175, 97, 131), col(255, 86, 118), col(255, 123, 158), col(255, 203, 214), col(255, 229, 234), col(246, 249, 249)];
const DARK = [col(19, 21, 32), col(33, 36, 53), col(53, 57, 74), col(69, 78, 99), col(86, 105, 120), col(106, 130, 149), col(35, 200, 254)];
const REDS = new Set([col(175, 97, 131), col(255, 86, 118), col(255, 123, 158), col(255, 203, 214), col(255, 229, 234)]);
function core(buf, level, red) {
  if (!level) return buf;
  const o = new P.Buf(W, H), cx = 22.5, cy = red ? 43 : 40;
  o.px.set(buf.px);
  for (let y = cy - 9; y < cy + 9; y++) for (let x = 13; x < 32; x++) {
    const i = y * W + x, v = o.px[i], d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (!(v >>> 24)) continue;
    const ramp = red ? (REDS.has(v) ? RED : null) : CYAN, n = ramp ? ramp.indexOf(v) : -1;
    if (n >= 0 && d < 5.6) o.px[i] = ramp[Math.max(0, Math.min(ramp.length - 1, n + level * (level < 0 ? 1 : red ? 1 : 2)))];
    else if (level > 0 && !red && d >= 5 && d < 5 + level * 1.6) { const m = DARK.indexOf(v); if (m >= 0) o.px[i] = level > 1 && d < 6.6 ? DARK[6] : DARK[Math.min(5, m + level)]; }
    else if (level > 1 && red && d < 6.5 && v !== o.px[0]) o.px[i] = d < 2.5 ? RED[6] : d < 4.5 ? RED[3] : RED[2];
  }
  return o;
}

/* ── poses. Positive turns clockwise; open(k) spreads the horns, out(k) spreads the legs, up(k) lifts the arms ── */
const open = (k, dy = 0, dx = 0) => ({ hornL: { a: -k, dy, dx: -dx }, hornR: { a: k, dy, dx } });
const legs = (l, f, r = l, g = f) => ({ legL: l, legR: -r, footL: f, footR: -g });
const up = (k, r = k) => ({ armL: k, armR: -r });
const S = Math.sin, TAU = Math.PI * 2;
/* one entry per frame: [source frame 0..3, core level, pose, extra] */
const BAKE = {
  hang: (i) => { const t = i / 8 * TAU, b = Math.round(S(t)); return [i % 4, i === 2 || i === 3 ? 1 : 0, { thorax: { dy: b }, tail: { a: 0.04 * S(t - 1.4), dy: b > 0 ? 1 : 0 }, ...open(0.03 + 0.09 * S(t)), ...legs(0.08 * S(t - 1), 0.16 * S(t - 2), 0.08 * S(t - 1.6), 0.16 * S(t - 2.6)), ...up(0.08 * S(t - 0.6)) }]; },
  wind: (i) => { const u = (i + 1) / 4; return [i, i < 1 ? 0 : i < 3 ? 1 : 2, { thorax: { dy: -5 * u }, tail: { dy: -2 * u }, ...open(0.46 * u, 2 * u, 1 * u), legL: { a: 0.42 * u, dx: -2 * u, dy: -2 * u }, legR: { a: -0.42 * u, dx: 2 * u, dy: -2 * u }, footL: -0.3 * u, footR: 0.3 * u, ...up(0.55 * u) }]; },
  lunge: (i) => { const j = i ? 1 : -1; return [i, 1, { thorax: { dy: -3 }, tail: { dy: 1, a: 0.04 * j }, ...open(-0.2, -2), legL: { a: -0.12 + 0.05 * j, dy: 1 }, legR: { a: 0.12 + 0.05 * j, dy: 1 }, footL: -0.12 + 0.08 * j, footR: 0.12 + 0.08 * j, ...up(-0.25) }]; },
  cling: (i) => { const t = i / 4 * TAU, w = 0.09 * S(t); return [i, 0, { thorax: { dy: Math.round(S(t) * 0.6) }, tail: { a: 0.07 * S(t) }, ...open(0.14 + 0.03 * S(t)), legL: { a: 1.75 + w, dx: -3, dy: -1 }, legR: { a: -1.75 + w, dx: 3, dy: -1 }, footL: 0.9, footR: -0.9, ...up(0.75) }, null, 0, { legL: 4, legR: 4, footL: 4, footR: 4, core: 5 }]; },
  stuck: (i) => { const t = i / 6 * TAU; return [i % 4, i % 3 === 0 ? 1 : 0, { thorax: { dy: Math.round(S(t * 2)), a: 0.05 * S(t) }, tail: { a: 0.22 * S(t + 1) }, ...open(0.12, -1), ...legs(0.3 + 0.45 * S(t), 0.4 * S(t + 1.2), 0.3 - 0.45 * S(t), -0.4 * S(t + 1.2)), ...up(0.45 * S(t), -0.45 * S(t)) }]; },
  fallen: (i) => [i % 2, [-1, -2, 0, -3][i], { thorax: { a: Math.PI / 2 }, tail: { a: 0.16 }, ...open(0.34, 1), hornR: { a: 0.52, dy: 1 }, ...legs(0.5, -0.5, -0.22, 0.45 + (i === 2 ? 0.2 : 0)), ...up(-0.45, 0.2) }, 'floor'],
  bud: (i) => { const u = [0.3, 0.65, 0.95, 1][i]; return [i % 2, i < 3 ? 0 : 1, { tail: { dy: -5 * u }, ...open(-0.25 * u, 11 * u), legL: { a: -2.35 * u, dx: -2 * u, dy: 1 * u }, legR: { a: 2.35 * u, dx: 2 * u, dy: 1 * u }, footL: -0.55 * u, footR: 0.55 * u, ...up(-0.9 * u) }, null, 0, { legL: 4, legR: 4, footL: 4, footR: 4, hornL: u > 0.5 ? 4 : 0, hornR: u > 0.5 ? 4 : 0, core: 5 }]; },
  spent: (i) => { const t = i / 4 * TAU, b = 2 + Math.round(S(t) * 0.7); return [i, i === 2 ? -2 : -1, { thorax: { dy: b }, tail: { a: 0.05 * S(t - 1), dy: 1 }, ...open(0.5 + 0.03 * S(t), 4), ...legs(-0.1, 0.24 + 0.05 * S(t - 1)), ...up(-0.55) }]; },
  dying: (i) => { const u = (i + 0.5) / 8; return [i % 4, i < 2 ? 2 : i < 5 ? 0 : -2, { ...open(0.3 * u, -5 * u, 9 * u), legL: { a: 0.3 * u, dx: -7 * u, dy: 2 * u }, legR: { a: -0.3 * u, dx: 7 * u, dy: 2 * u }, tail: { dy: 2 * u }, armL: { a: 0, dx: -9 * u }, armR: { a: 0, dx: 9 * u } }, 'souls', u]; }
};

/* the pose given to the 8x rig: offsets are in his own pixels */
const big = (pose, red) => Object.fromEntries(Object.entries(pose).filter(([n]) => !(red && n.startsWith('arm'))).map(([n, v]) => [n, typeof v === 'number' ? v : { a: v.a || 0, dx: Math.round(v.dx || 0) * K, dy: Math.round(v.dy || 0) * K }]));
const hash = (x, y) => { let n = x * 374761393 + y * 668265263; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

const SHR_K = new Uint32Array(36), SHR_N = new Uint8Array(36);
function shrink(src) {
  const o = new P.Buf(src.w / K, src.h / K), sw = src.w, spx = src.px, opx = o.px, half = ((K - 2) * (K - 2)) >> 1;
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    let solid = 0, best = 0, bn = 0, len = 0;
    const y0 = y * K, x0 = x * K;
    for (let j = 1; j < K - 1; j++) {
      const row = (y0 + j) * sw + x0;
      for (let i = 1; i < K - 1; i++) {
        const v = spx[row + i]; if (!(v >>> 24)) continue;
        solid++;
        let k = 0; while (k < len && SHR_K[k] !== v) k++;
        if (k === len) { SHR_K[len] = v; SHR_N[len++] = 1; if (1 > bn) { bn = 1; best = v; } }
        else { const c = ++SHR_N[k]; if (c > bn) { bn = c; best = v; } }
      }
    }
    if (solid >= half) opx[y * o.w + x] = best;
  }
  return o;
}
/* nothing floats: an island under `min` pixels goes, a one-pixel hole is filled */
function tidy(b, min = 7) {
  const { w, h, px } = b, seen = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || !(px[i] >>> 24)) continue;
    const isle = [i]; seen[i] = 1;
    for (let k = 0; k < isle.length; k++) { const x = isle[k] % w, y = (isle[k] / w) | 0; for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) { const j = v * w + u; if (!seen[j] && px[j] >>> 24) { seen[j] = 1; isle.push(j); } } }
    if (isle.length < min) for (const j of isle) px[j] = 0;
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!(px[i] >>> 24) && px[i - 1] >>> 24 && px[i + 1] >>> 24 && px[i - w] >>> 24 && px[i + w] >>> 24) px[i] = px[i - 1]; }
  return b;
}
function shift(b, dx, dy) { const o = new P.Buf(b.w, b.h); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.px[y * b.w + x]) o.pset(x + dx, y + dy, b.px[y * b.w + x]); return o; }
/* he comes apart: eaten in patches from the top, and what goes leaves as souls with tails */
const patch = (x, y, s) => { const i = Math.floor(x / s), j = Math.floor(y / s), f = x / s - i, g = y / s - j, m = (a, b, t) => a + (b - a) * t; return m(m(hash(i, j), hash(i + 1, j), f), m(hash(i, j + 1), hash(i + 1, j + 1), f), g); };
const SOUL = [['.66.', '6776', '4664', '.44.', '.3..', '..3.'], ['.66.', '6776', '4664', '.44.', '..3.', '.3..']];
function souls(b, u) {
  const o = new P.Buf(b.w, b.h);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const v = b.px[y * b.w + x]; if (!(v >>> 24)) continue;
    const left = patch(x, y, 7) * 0.65 + (y / b.h) * 0.5 - u * 1.3 + 0.22;
    if (left > 0) o.px[y * b.w + x] = left < 0.04 ? CYAN[5] : v;
  }
  tidy(o, 14);
  for (let n = 0; n < 16; n++) {
    const born = 0.08 + hash(n, 3) * 0.55, age = u - born; if (age < 0 || age > 0.5) continue;
    const x = Math.round(CELL / 2 + (hash(n, 7) - 0.5) * 36 + S(age * 11 + n) * 3), y = Math.round(CELL / 2 + (hash(n, 11) - 0.5) * 44 - age * 70);
    SOUL[n & 1].slice(0, age > 0.36 ? 4 : 6).forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') o.pset(x + i - 2, y + j - 2, CYAN[+c]); }));
  }
  return o;
}

const rigs = new Map();
function frame(phase, pose, i) {
  const red = phase === 2, [src, level, p, mode, u, z = {}] = BAKE[pose](i), key = phase + ':' + src + ':' + level;
  let rig = rigs.get(key);
  if (!rig) rigs.set(key, rig = rigOf(scale2x(scale2x(scale2x(core(frames[phase * 4 + src], level, red)))), red, K));
  for (const b of rig.bones) { b.z0 ??= b.z; b.z = z[b.name] ?? b.z0; }
  const canvas = new P.Buf(CELL * K, CELL * K);
  rig.draw(canvas, CELL / 2 * K - 22 * K, CELL / 2 * K - 37 * K, big(p, red));
  let out = tidy(shrink(canvas));
  if (mode === 'floor') { const bb = P.bounds(out), x1 = bb.x + bb.w, y1 = bb.y + bb.h; out = shift(out, Math.round(CELL / 2 - (bb.x + x1) / 2), CELL / 2 + 30 - y1); }
  if (mode === 'souls') out = souls(out, u);
  return out;
}

/* ── bake helpers (shared by main thread and phase/gear workers) ── */
const names = Object.keys(POSES);
const bg = (b) => { const o = new P.Buf(b.w, b.h); o.clear([9, 8, 14]); for (let i = 0; i < b.px.length; i++) if (b.px[i] >>> 24) o.px[i] = b.px[i]; return o; };
const orig = (f) => { const o = new P.Buf(CELL, CELL); o.clear([9, 8, 14]); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (frames[f].px[y * W + x] >>> 24) o.pset(CELL / 2 - 22 + x, CELL / 2 - 37 + y, frames[f].px[y * W + x]); return o; };

function bakePhase(ph) {
  const at = new P.Buf(CELL * 8, CELL * names.length), phaseCells = {};
  names.forEach((pose, row) => {
    phaseCells[pose] = Array.from({ length: POSES[pose] }, (_, i) => frame(ph, pose, i));
    phaseCells[pose].forEach((b, i) => { for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) at.px[(row * CELL + y) * at.w + i * CELL + x] = b.px[y * CELL + x]; });
  });
  P.save(at, `${OUT}/body${ph}.png`);
  for (const [part, list] of [['a', names.slice(0, 4)], ['b', names.slice(4)]]) {
    const items = [];
    for (const pose of list) { items.push({ label: 'ORIG', buf: orig(ph * 4) }); for (let i = 0; i < 8; i++) { const b = phaseCells[pose][i]; items.push({ label: i ? '' : pose.toUpperCase(), buf: b ? bg(b) : new P.Buf(CELL, CELL) }); } }
    P.save(P.sheet(items, { cols: 9, scale: 3, gap: 4 }), `${VIEW}/poses${ph}${part}.png`);
  }
  return names.map((pose) => phaseCells[pose][Math.min(POSES[pose] - 1, pose === 'dying' || pose === 'hang' ? 2 : 3)].px);
}

function bakeGear() {
  /* ── claws and chain links: 32px cells, 32 columns of angle. Rows are GEAR in js/polt/gfx/rig-atlas.ts ── */
  const load = (f, w, h, oy = 0) => { const s = P.load(`${ROOT}/img/act4/calamity/${f}.png`), o = new P.Buf(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.px[y * w + x] = s.px[(oy + y * 2) * s.w + x * 2]; return o; };
  const link = load('PolterghastChain', 10, 13), pair = new P.Buf(10, 23), claws = [load('PolterghastHook', 22, 22), load('PolterghastHook', 22, 22, 44)];
  /* two links in one piece: half the sprites a chain costs */
  for (const y0 of [0, 10]) for (let y = 0; y < 13; y++) for (let x = 0; x < 10; x++) if (link.px[y * 10 + x] >>> 24) pair.px[(y0 + y) * 10 + x] = link.px[y * 10 + x];
  const HIS = [col(6, 106, 255), col(0, 140, 244), col(35, 200, 254), col(140, 238, 255), col(196, 247, 255), col(223, 255, 249)];
  /* idle chains are bone-teal ghost iron so they never compete with what hurts; gold is only for what the axe cuts */
  const TINT = {
    iron: [col(22, 34, 48), col(30, 48, 62), col(44, 70, 86), col(66, 102, 116), col(96, 136, 146), col(122, 162, 168)],
    gold: [col(122, 70, 18), col(176, 112, 26), col(230, 166, 52), col(255, 211, 106), col(255, 232, 160), col(255, 244, 204)],
    dead: [col(24, 34, 46), col(32, 48, 62), col(46, 68, 82), col(66, 94, 106), col(90, 120, 130), col(112, 142, 150)]
  };
  const tint = (b, t) => { const o = new P.Buf(b.w, b.h); b.px.forEach((v, i) => { const n = HIS.indexOf(v); o.px[i] = t && n >= 0 ? t[n] : v; }); return o; };
  const rim = (b, c) => { const o = new P.Buf(b.w, b.h); o.px.set(b.px); for (let y = 1; y < b.h - 1; y++) for (let x = 1; x < b.w - 1; x++) { const i = y * b.w + x; if (!(b.px[i] >>> 24) && [i - 1, i + 1, i - b.w, i + b.w].some((j) => b.px[j] >>> 24)) o.px[i] = c; } return o; };
  const GEARS = [[pair, TINT.iron, Math.PI], [pair, TINT.gold, Math.PI], [link, TINT.dead, Math.PI], [claws[1], null, TAU], [claws[0], null, TAU], [claws[0], TINT.gold, TAU], [claws[0], TINT.dead, TAU], [link, TINT.iron, Math.PI]];
  const gear = new P.Buf(32 * 32, 32 * GEARS.length);
  /* Hoist tint + 3x scale2x + Rig.bind once per gear row (8 binds instead of 256). */
  GEARS.forEach(([src, t, turn], row) => {
    const up = scale2x(scale2x(scale2x(tint(src, t)))), rig = new P.Rig(up).bone('all', null, up.w / 2, up.h / 2, up.w / 2, 0).bind({ joint: 0 });
    const c = new P.Buf(32 * K, 32 * K);
    for (let i = 0; i < 32; i++) {
      c.px.fill(0);
      rig.draw(c, 16 * K - up.w / 2, 16 * K - up.h / 2, { all: turn * i / 32 });
      let b = tidy(shrink(c), 4);
      if (row === 5) b = rim(b, TINT.gold[3]);
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) gear.px[(row * 32 + y) * gear.w + i * 32 + x] = b.px[y * 32 + x];
    }
  });
  P.save(gear, OUT + '/gear.png');
  P.save(P.sheet([bg(gear)], { scale: 4 }), VIEW + '/gear.png');
}

if (!isMainThread && workerData?.rigJob) {
  if (workerData.rigJob === 'gear') { bakeGear(); parentPort.postMessage({ ok: true }); }
  else { const pxList = bakePhase(workerData.rigJob.ph); parentPort.postMessage({ ph: workerData.rigJob.ph, pxList }); }
} else {
  const runJob = (rigJob) => new Promise((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { rigJob }, argv: process.argv.slice(2) });
    let got = null;
    w.on('message', (m) => { got = m; });
    w.on('error', rej);
    w.on('exit', (code) => code ? rej(new Error('rig worker exited ' + code)) : res(got));
  });
  const jobs = [runJob({ ph: 0 }), runJob({ ph: 1 }), runJob({ ph: 2 }), runJob('gear')];
  const owners = [];
  for (const f of [0, 4, 8]) {
    const rig = rigOf(frames[f], f === 8, 1), own = P.ruler(rig.ownerMap(), 8, { step: 5 });
    rig.drawBones(own, 0, 0, {}, { scale: 8 }); owners.push({ label: 'F' + f, buf: own }); if (f === 0) owners.push(rig.legend());
  }
  P.save(P.sheet(owners, { cols: 4 }), VIEW + '/owners.png');
  const done = await Promise.all(jobs);
  const one = [];
  for (let ph = 0; ph < 3; ph++) {
    one.push(orig(ph * 4));
    for (const px of done[ph].pxList) { const b = new P.Buf(CELL, CELL); b.px.set(px); one.push(bg(b)); }
  }
  P.save(P.sheet(one, { cols: names.length + 1, scale: 1, gap: 4 }), VIEW + '/poses-1x.png');
  console.log('baked', OUT, 'sheets in', VIEW);
}
