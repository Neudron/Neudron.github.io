/* Thanatos, alone. Lane B1. Closed plates shrug hits off; open vents and the open jaw do not.
   The worm is the star: it is either laid along a pose (s = px behind the head) or it flies and its body follows the head's own path. */
import type { Attack, Hz, Mech, Script } from '../types.ts';
import { BOX, W } from '../types.ts';
import type { Ctx } from '../sim.ts';
import { scaleOf } from '../mech.ts';

type P = [number, number];
type Pose = (s: number) => P;

const PI = Math.PI;
const io = (u: number): number => u < 0.5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 3 / 2;
const out = (u: number): number => 1 - (1 - u) ** 3;
const inn = (u: number): number => u * u;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/* poses */
const line = (x: number, y: number, a: number): Pose => (s) => [x - Math.cos(a) * s, y - Math.sin(a) * s];
/** one turn round a point, head at angle th, winding the way `dir` turns. Short of a full circle the rest leaves on the
    tangent, so there is a clear gap between head and tail and the ring reads as one animal */
const spiral = (cx: number, cy: number, R: number, th: number, dir: number): Pose => (s) => {
  const s1 = R * PI * 2 * 0.84, t = th - dir * Math.min(s, s1) / R, far = Math.max(0, s - s1), r = R + far * far / 900;
  return [cx + Math.cos(t) * r + dir * Math.sin(t) * far, cy + Math.sin(t) * r - dir * Math.cos(t) * far];
};
/** a neck hanging from above with its head at x,y, the rest swaying away up and out of frame */
const neck = (x: number, y: number, side = 1, sway = 0): Pose => (s) => [x + side * 330 * (1 - Math.cos(Math.min(PI, s / 420))) / 2 + Math.sin(s / 130) * sway, y - Math.min(s, 70) - Math.max(0, s - 70) * 0.22];
/** a run of straight and curved pieces, joined: how a path leaves the screen and comes back */
const arc = (cx: number, cy: number, R: number, a0: number, a1: number) => (u: number): P => [cx + Math.cos(a0 + (a1 - a0) * u) * R, cy + Math.sin(a0 + (a1 - a0) * u) * R];

class Worm {
  c: Ctx; m: Mech;
  private path: number[] = [];
  constructor(c: Ctx) { this.c = c; this.m = c.m('thanatos'); this.m.stiff = 0; this.sync(); }
  get g(): number { return this.m.gap * scaleOf(this.m); }
  sync(): void { this.path = [this.m.x, this.m.y]; for (const s of this.m.segs) this.path.push(s.x, s.y); }
  /** lay the body along a pose; the head gets there this tick, and its velocity says so (the bot reads it) */
  set(f: Pose, a?: number): void {
    const m = this.m, [x, y] = f(0), b = f(12), g = this.g;
    m.vx = x - m.x; m.vy = y - m.y; m.a = a ?? Math.atan2(y - b[1], x - b[0]);
    m.segs.forEach((s, i) => { [s.x, s.y] = f((i + 1) * g); });
  }
  /** fly the head to x,y; every link goes where the head has been */
  go(x: number, y: number): void {
    const m = this.m, dx = x - m.x, dy = y - m.y, T = this.path, g = this.g;
    if (dx * dx + dy * dy > 0.04) m.a = Math.atan2(dy, dx);
    m.vx = dx; m.vy = dy; T.unshift(x, y);
    let i = 0, acc = 0, want = g, k = 2;
    for (; k < T.length && i < m.segs.length; k += 2) {
      const px = T[k - 2], py = T[k - 1], d = Math.hypot(T[k] - px, T[k + 1] - py);
      for (; i < m.segs.length && d > 0 && acc + d >= want; i++, want += g) { const u = (want - acc) / d; m.segs[i].x = px + (T[k] - px) * u; m.segs[i].y = py + (T[k + 1] - py) * u; }
      acc += d;
    }
    T.length = Math.min(T.length, k + 40);
  }
  /** jump there, out of sight, body straight behind */
  put(x: number, y: number, a: number): void { this.c.put(this.m, x, y, a); this.sync(); }
  halt(): void { this.m.vx = this.m.vy = 0; }
  restore(): void { const m = this.m; m.stiff = 1; m.tz = 0; m.touch = false; m.jaw = 0; m.heat = 0; this.halt(); this.c.pose(m, 'idle'); }

  /** sweep round BEHIND the box into a pose: small, harmless, then he surfaces */
  *form(f: Pose, n = 50, a?: number): Script {
    const m = this.m, from: P[] = [[m.x, m.y], ...m.segs.map((s): P => [s.x, s.y])];
    m.touch = false; m.tz = 1.3; this.c.sfx('thanatos/charge', 0.4);
    for (let i = 1; i <= n; i++) {
      const u = io(i / n), g = m.gap;
      if (i > n * 0.6) m.tz = 0;
      this.set((s) => { const p = from[Math.min(from.length - 1, Math.round(s / this.g))] || from[0], q = f(s / this.g * g); return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; }, a);
      yield;
    }
    for (let i = 0; i < 24 && m.z > 0.02; i++) { this.set(f, a); yield; }
    this.set(f, a); yield; this.halt(); m.touch = true; this.sync();
  }
  /** hold or move a pose for n ticks */
  *hold(n: number, f: (i: number) => Pose, a?: number): Script { for (let i = 1; i <= n; i++) { this.set(f(i), a); yield; } this.halt(); }
  /** straight on at v px a tick for `dist` px */
  *run(a: number, v: number, dist: number, each?: () => void): Script {
    for (let d = v; d < dist + v; d += v) { this.go(this.m.x + Math.cos(a) * v, this.m.y + Math.sin(a) * v); if (each) each(); yield; }
    this.halt();
  }
  /** follow a path u = 0..1 in n ticks */
  *fly(f: (u: number) => P, n: number, ease: (u: number) => number = (u) => u): Script { for (let i = 1; i <= n; i++) { const [x, y] = f(ease(i / n)); this.go(x, y); yield; } this.halt(); }
}

type Body = (c: Ctx, w: Worm) => Script;
function def(o: Omit<Attack, 'run' | 'who'>, body: Body): Attack {
  return { ...o, who: ['thanatos'], *run(c) { const w = new Worm(c); try { yield* body(c, w); } finally { w.restore(); } } };
}
/** the plates that take a cut along the box: every nth link */
const plates = (w: Worm, n: number, off: number, v = 1): void => { w.m.segs.forEach((s, i) => { s.want = n && i % n === off ? v : 0; }); };
const rattle = (w: Worm, v: number): void => { for (const s of w.m.segs) s.plateV += v; };
const vent = (c: Ctx, w: Worm, i: number, open = 1): void => {
  const s = w.m.segs[i];
  if (open && !s.want) { c.sfx('thanatos/vent', 0.4); c.burst(s.x, s.y, 6, 'smoke'); }
  s.want = open;
};

/* ---------------------------------------------------------------- aggressive charge ---------------- */

/** a lane of light: what he is about to fill. Harmless; it thins to his own width as it arms. */
function lane(c: Ctx, x: number, y: number, a: number, warn: number, len = 1900): Hz {
  const h = c.hz({ k: 'beam', skin: 'light', x, y, a, len, w: 150, warn, on: 0, off: 6 });
  c.go((function* () { for (let i = 1; i <= warn; i++) { h.w = 150 - 86 * out(i / warn); yield; } })());
  return h;
}

const charge = def({ id: 'thanatos.charge', name: 'Aggressive Charge', cue: 'dash', tone: 'red', rest: 70, ref: 'infernum ThanatosHeadBehaviorOverride.cs:1022-1097' }, function* (c, w) {
  const m = w.m, v = c.d(27, 36), warn = Math.round(c.d(52, 36)), R = 940;
  /* leave upward before the first lane: nothing may cross the box unannounced */
  m.touch = false; m.tz = 1.6;
  yield* w.fly((u) => [m.x + (W / 2 - m.x) * u * 0.1, m.y - 26 * u], 30, inn);
  /* side passes, then from above; each lane goes through where you are when it lights */
  const passes: number[] = [0, PI, PI / 2];
  if (c.d(0, 1) + c.lv > 0.5) passes.splice(2, 0, 0);
  if (c.lv > 0) passes.push(PI / 2);
  for (const a of passes) {
    const vert = a === PI / 2, x = vert ? clamp(c.p.x, BOX.x - 270, BOX.x + 270) : W / 2 - Math.cos(a) * 820,
      y = vert ? -170 : clamp(c.p.y + c.r.range(-24, 24), 200, 540);
    lane(c, x, y, a, warn);
    plates(w, 0, 0); m.jaw = 0; c.pose(m, 'charge');
    yield Math.round(warn * 0.45);
    /* he takes the start of the lane out of sight, opens his mouth, and holds */
    w.put(x, y, a); m.tz = m.z = 0; m.touch = true; m.jaw = 1; c.sfx('thanatos/roar', 0.8); c.shake(0.15);
    yield warn - Math.round(warn * 0.45) + 1;
    c.sfx('thanatos/dash'); c.shake(0.55, a); c.warp(x + Math.cos(a) * 200, y + Math.sin(a) * 200, 180, 16); plates(w, 4, 1);
    /* he streaks across; the open third vent streams by, one blade-length off the lane */
    yield* w.run(a, v, (vert ? 900 : 1500) + 1500);
  }
  /* the cross: two diagonals through you, drawn together, and one unbroken body draws them */
  const px = clamp(c.p.x, BOX.x - 160, BOX.x + 160), py = clamp(c.p.y, BOX.y - 80, BOX.y + 80), a1 = 0.62, a2 = PI - 0.62, loop = 34;
  const L1 = Math.round(R / v), at = (a: number, d: number): P => [px + Math.cos(a) * d, py + Math.sin(a) * d];
  lane(c, ...at(a1, -R), a1, warn + 10); lane(c, ...at(a2, -R), a2, warn + 10 + L1 * 2 + loop - 12);
  plates(w, 0, 0); m.jaw = 0;
  yield 10;
  w.put(...at(a1, -R), a1); m.jaw = 1; c.sfx('thanatos/roar', 1);
  yield warn + 1;
  c.sfx('thanatos/dash'); c.shake(0.6, a1); plates(w, 3, 1);
  yield* w.run(a1, R * 2 / (L1 * 2), R * 2);
  /* the hairpin, far outside the frame */
  const e = at(a1, R), s = at(a2, -R), k = 420;
  yield* w.fly((u) => {
    const q = 1 - u, c1: P = [e[0] + Math.cos(a1) * k, e[1] + Math.sin(a1) * k], c2: P = [s[0] - Math.cos(a2) * k, s[1] - Math.sin(a2) * k];
    return [q * q * q * e[0] + 3 * q * q * u * c1[0] + 3 * q * u * u * c2[0] + u * u * u * s[0], q * q * q * e[1] + 3 * q * q * u * c1[1] + 3 * q * u * u * c2[1] + u * u * u * s[1]];
  }, loop);
  c.sfx('thanatos/dash', 1); c.shake(0.6, a2);
  yield* w.run(a2, R * 2 / (L1 * 2), R * 2);
  /* spent: he hangs under the roof, vented, within a blade of the top edge */
  m.jaw = 0; w.put(-200, 140, 0); plates(w, 5, 1);
  yield* w.fly((u) => [-200 + 1500 * u, 138 - Math.sin(u * PI) * 6], 96, out);
});

/* ---------------------------------------------------------------- the coil ------------------------- */

const coil = def({ id: 'thanatos.coil', name: 'Constriction', cue: 'strike', tone: 'red', rest: 50, ref: 'wotm HadesBodyEternity.ContinuousLaserBarrage.cs' }, function* (c, w) {
  const m = w.m, cx = BOX.x, cy = BOX.y, warn = Math.round(c.d(52, 36)), step = Math.round(c.d(11, 5)) + (c.lv === 1 ? 3 : 0);
  const VENTS = [1, 4, 7, 10, 13, 16];
  const dir = c.r.sign(), rot = c.r.int(VENTS.length), seq = VENTS.map((_, k) => VENTS[(k + rot) % VENTS.length]);
  let th = c.r.range(0, PI * 2), R = 258;
  const pose = () => spiral(cx, cy, R, th, dir), face = () => th + dir * PI / 2;
  c.frame({ w: 384, h: 384, shape: 'CIRCLE', ticks: 40 });
  yield* w.form(spiral(cx, cy, R, th, dir), 54, face());
  c.sfx('thanatos/roar', 0.8); c.shake(0.3); c.pose(m, 'fire');
  const bolt = function* (i: number, lead: number): Script {
    vent(c, w, i);
    const s = m.segs[i], a = Math.atan2(cy - s.y, cx - s.x), x = s.x + Math.cos(a) * 26, y = s.y + Math.sin(a) * 26, to = c.aim(x, y, lead);
    /* wounded, a vent spits a fork: one through you, one either side, so a sidestep is not enough */
    const fork = c.lv > 1 ? 0.24 : c.lv && VENTS.indexOf(i) % 2 ? 0.32 : 0;
    const h = (fork ? [0, -fork, fork] : [0]).map((o) => c.hz({ k: 'beam', skin: 'laser', x, y, a: to + o, len: 560, w: c.d(10, 15), warn, on: c.by(7, 12, 16), off: 8 }))[0];
    yield warn;
    if (h.dead) return;
    c.sfx('thanatos/laser', 0.5); c.burst(x, y, 5, 'spark', to); s.plateV += 4;
    /* wounded, the vent coughs a slow ember after the bolt: the floor you just left is not free */
    if (c.lv) c.hz({ k: 'orb', skin: 'spark', x: s.x, y: s.y, vx: Math.cos(c.aim(s.x, s.y)) * c.d(1.4, 2.7), vy: Math.sin(c.aim(s.x, s.y)) * c.d(1.4, 2.7), r: 8 });
  };
  /* the body brakes, the vents ripple, the bolts leave, and only then does it ratchet round */
  function* ripple(order: number[][], gap: number): Script {
    for (let k = 0; k < order.length; k++) { for (const i of order[k]) c.go(bolt(i, c.lv && k % 2 ? c.d(0, 0.25) : 0)); yield* w.hold(gap, pose, face()); }
    yield* w.hold(warn - 6, pose, face());
  }
  function* ratchet(turn: number, n: number): Script {
    const from = th;
    c.sfx('thanatos/charge', 0.6);
    yield* w.hold(n, (i) => { th = from + turn * io(i / n); return pose(); }, face());
    c.shake(0.2); rattle(w, 2);
  }
  yield* ripple(seq.map((i) => [i]), step);
  plates(w, 3, 1);
  yield* ratchet(dir * 0.95, Math.round(c.d(64, 48)));
  yield* ripple([[seq[0], seq[5]], [seq[1], seq[4]], [seq[2], seq[3]]], step + 4);
  yield* ratchet(dir * 0.95, Math.round(c.d(64, 48)));
  /* it tightens, the box with it, and winds back the other way */
  c.frame({ w: 312, h: 312, shape: 'CIRCLE' }); c.sfx('thanatos/brake'); c.shake(0.4);
  yield* w.hold(36, (i) => { R = 258 - 42 * io(i / 36); return pose(); }, face());
  yield* ratchet(-dir * 1.5, 56);
  yield* ripple(seq.map((i, k) => k % 2 ? [seq[(k + 3) % 6]] : [i]), step);
  /* slack: every third plate stays open while he unwinds */
  plates(w, 3, 1); c.sfx('thanatos/vent');
  yield* w.hold(110, (i) => { th += dir * 0.004; R = 216 + 26 * out(i / 110); return pose(); }, face());
});

/* ---------------------------------------------------------------- the comb ------------------------- */

const comb = def({ id: 'thanatos.comb', name: 'Perpendicular Blasts', cue: 'gap', tone: 'violet', rest: 50, ref: 'wotm HadesBodyEternity.PerpendicularBodyLaserBlasts.cs' }, function* (c, w) {
  const m = w.m, warn = Math.round(c.d(54, 36)), beat = Math.round(c.d(46, 32)), thick = c.d(14, 40), G = m.gap;
  c.frame({ w: 540, h: 330, y: 380 });
  const L = BOX.x - 270, T = 380 - 165, top = T - 50, side = L - 52;
  /* stretched along the roof of the box: he arrives fast and stops dead */
  yield* w.form(line(W + 700, top, PI), 40, PI);
  yield* w.hold(26, (i) => line(W + 700 - (W + 700 - 240) * out(i / 26), top, PI), PI);
  c.sfx('thanatos/brake'); c.shake(0.55, PI); rattle(w, 4);
  const tooth = (x: number, y: number, a: number, len: number): void => { c.hz({ k: 'beam', skin: 'laser', x, y, a, len, w: thick, warn, on: 9, off: 8 }); };
  const fireSound = () => c.go((function* () { yield warn; c.sfx('thanatos/laser'); c.shake(0.18); })());
  /* wounded: the jaw adds one aimed line a volley, so you also slide along your gap */
  const jaw = () => { if (!c.lv) return; m.jaw = 1; c.hz({ k: 'beam', skin: 'exolaser', x: m.x, y: m.y, a: c.aim(m.x, m.y), len: 800, w: c.d(14, 24), warn: warn + 8, on: 9, off: 8 }); };
  const shift = G / 3;
  /* three volleys down, the comb creeping a third of a tooth each time: walk with it */
  let x0 = 240;
  for (let k = 0; k < 3; k++) {
    const f = line(x0, top, PI);
    yield* w.hold(12, (i) => line(x0 - shift * (1 - io(i / 12)) * (k ? 1 : 0), top, PI), PI);
    for (let i = 0; i < m.segs.length; i++) {
      const [x] = f((i + 1) * G), on = x > L + 8 && x < BOX.x + 262;
      m.segs[i].want = on ? 1 : 0;
      if (on) tooth(x, top + 30, PI / 2, 420);
    }
    c.sfx('thanatos/vent', 0.6); fireSound(); jaw();
    yield* w.hold(beat - 12, () => f, PI);
    x0 += shift;
  }
  yield* w.hold(warn - 6, () => line(x0 - shift, top, PI), PI);
  /* he bends round the corner: two combs at once, one drifting grid */
  plates(w, 0, 0);
  const foot = T + 318;
  const ell = (d: number): Pose => (s) => { const up = foot - d - top; return s < up ? [side, foot - d - s] : [side + (s - up), top]; };
  yield* w.form(ell(0), 44, PI / 2 * 3);
  c.sfx('thanatos/roar', 0.7); c.shake(0.35);
  for (let k = 0; k < 3; k++) {
    yield* w.hold(12, (i) => ell(shift * (k - 1 + io(i / 12)) * (k ? 1 : 0)), -PI / 2);
    const d = shift * k, f = ell(d);
    for (let i = 0; i < m.segs.length; i++) {
      const [x, y] = f((i + 1) * G), down = y <= top + 1 && x > L + 8 && x < BOX.x + 262, across = x <= side + 1 && y > T + 8 && y < T + 322;
      m.segs[i].want = down || across ? 1 : 0;
      if (down) tooth(x, top + 30, PI / 2, 420);
      if (across) tooth(side + 30, y, 0, 600);
    }
    c.sfx('thanatos/vent', 0.6); fireSound(); jaw();
    yield* w.hold(beat - 6, () => f, -PI / 2);
  }
  yield* w.hold(warn - 6, () => ell(shift * 2), -PI / 2);
  /* slack along the roof and the side, open: cut him */
  c.sfx('thanatos/vent'); plates(w, 1, 0); m.jaw = 1; m.touch = false;   /* spent: he lies outside the box, only there to be cut */
  yield* w.hold(180, (i) => ell(shift * 2 - i * 0.36), -PI / 2);
});

/* ---------------------------------------------------------------- refraction rotors ---------------- */

interface Rotor { h: Hz; x: number; y: number; spin: number; }

const rotor = def({ id: 'thanatos.rotor', name: 'Refraction Rotors', cue: 'circle', tone: 'gold', rest: 60, ref: 'infernum ThanatosHeadBehaviorOverride.cs:599-731' }, function* (c, w) {
  const m = w.m, hx = BOX.x, hy = 128, warn = Math.round(c.d(54, 36)), turn = c.d(0.0085, 0.019), rays = c.by(5, 6, 6), N = c.by(2, 3, 3);
  c.frame({ w: 640, h: 390, y: 377, shape: 'OCT', ticks: 30 });
  yield* w.form(neck(hx, hy, 1), 48, PI / 2);
  const home = () => neck(hx + Math.sin(c.s.t / 40) * 10, hy + Math.sin(c.s.t / 27) * 4, 1);
  const spots: P[] = N === 2 ? [[478, 350], [802, 430]] : [[470, 330], [810, 330], [640, 476]];
  const R: Rotor[] = [];
  m.jaw = 0.5;   /* half open: it fires, but the rotors are the thing to cut */
  for (let k = 0; k < N; k++) {
    const [x, y] = spots[k], d = 0.9, q = (1 - d) / d;
    const h = c.hz({ k: 'orb', skin: 'rotor', x: hx, y: hy + 40, vx: (x - hx) * q, vy: (y - hy - 40) * q, drag: d, r: 17, warn: 44, bat: true });
    R.push({ h, x, y, spin: k % 2 ? -1 : 1 });
    c.sfx('thanatos/spit'); c.shake(0.2, Math.atan2(y - hy, x - hx));
    yield* w.hold(10, home, PI / 2);
  }
  yield* w.hold(36, home, PI / 2);
  for (const r of R) { c.sfx('thanatos/brake', 0.4); c.ring(r.x, r.y, 50); }
  /* one rotor is lit at a time: the jaw feeds it, it fans, and the next one is already drawing its own */
  const period = Math.round(c.d(132, 104));
  const fan = function* (r: Rotor, k: number): Script {
    const on = period + c.by(0, 34, 44), a = Math.atan2(r.y - hy - 40, r.x - hx), a0 = c.aim(r.x, r.y) + PI / rays, parts: Hz[] = [];
    parts.push(c.hz({ k: 'beam', skin: 'exolaser', x: hx, y: hy + 40, a, len: Math.hypot(r.x - hx, r.y - hy - 40), w: 16, warn, on, off: 8 }));
    for (let i = 0; i < rays; i++) parts.push(c.hz({ k: 'beam', skin: 'laser', x: r.x, y: r.y, a: a0 + i * PI * 2 / rays, va: turn * r.spin, len: 760, w: c.d(10, 14), warn, on, off: 8 }));
    c.sfx('thanatos/charge', 0.8);
    for (let t = 0; t < warn + on + 8; t++) {
      if (r.h.batted || r.h.dead) { for (const h of parts) h.dead = true; if (k >= 0) { c.sfx('beam/end'); c.ring(r.x, r.y, 110); } return; }
      if (t === warn) { c.sfx('beam/start'); c.shake(0.3); c.warp(r.x, r.y, 120, 18); }
      yield;
    }
    c.sfx('beam/end', 0.6);
  };
  const live = () => R.filter((r) => !r.h.batted && !r.h.dead);
  for (let k = 0; k < c.by(4, 5, 5); k++) {
    const l = live();
    if (!l.length) break;
    c.go(fan(l[k % l.length], k));
    /* the laser swings visibly: he tracks the lit rotor with his head */
    const t = l[k % l.length];
    yield* w.hold(period, () => neck(hx + (t.x - hx) * 0.08, hy + Math.sin(c.s.t / 27) * 4, 1), PI / 2);
  }
  yield* w.hold(warn + 10, home, PI / 2);
  for (const r of R) if (!r.h.batted) { r.h.on = r.h.t - r.h.warn; r.h.off = 14; }
  /* spent: the head sags onto the lid of the box, jaws slack, plates up */
  m.jaw = 1; m.touch = false; plates(w, 2, 1); c.pose(m, 'stunned'); c.sfx('thanatos/vent'); c.shake(0.3, PI / 2);
  yield* w.hold(64, (i) => neck(hx, hy + 30 * io(Math.min(1, i / 30)), 1, 3 * Math.sin(i / 5)), PI / 2);
  m.jaw = 0; w.sync();
  yield* w.fly((u) => [hx + 900 * u, hy + 30 * (1 - u)], 90, io);
});

/* ---------------------------------------------------------------- tail snap ------------------------ */

const tailsnap = def({ id: 'thanatos.tailsnap', name: 'Tail Snap', cue: 'gap', tone: 'orange', rest: 60, ref: 'wotm MissileTailSnaps.cs, MineBarrages.cs' }, function* (c, w) {
  const m = w.m, G = m.gap, Y = 572, BY = 338, BW = 620, BH = 350, L = BOX.x - BW / 2, T = BY - BH / 2;
  c.frame({ w: BW, h: BH, y: BY });
  let hx = 150;
  const flat = (s: number): P => [hx + s, Y];
  yield* w.form(flat, 50, PI);
  const snaps = c.by(2, 3, 3), blink = Math.round(c.d(62, 46)), stagger = Math.round(c.d(17, 9) * (c.s.hard > 0.7 ? 0.8 : 1)), R = c.d(76, 94);
  let last = -1;
  for (let n = 0; n < snaps; n++) {
    const fromRight = n % 2 === 0;
    /* brake, coil the tail back, one beat of nothing */
    plates(w, 0, 0); c.sfx('thanatos/charge', 0.8);
    const S = 1450, wave = (at: number, amp: number): Pose => (s) => { const [x] = flat(s); return [x, Y - amp * Math.exp(-(((s - at) / 170) ** 2))]; };
    const tail = fromRight ? S : 0, head = fromRight ? 0 : S;
    yield* w.hold(30, (i) => wave(tail, -34 * io(i / 30)), PI);
    yield* w.hold(7, () => wave(tail, -34), PI);
    /* crack */
    c.sfx('thanatos/whip'); c.shake(0.6, fromRight ? PI : 0); rattle(w, 5);
    let pocket = c.r.int(12); while (pocket === last || Math.abs(pocket % 4 - last % 4) > 2) pocket = c.r.int(12);
    last = pocket;
    const thrown: boolean[] = [];
    const mine = function* (col: number, row: number, sx: number): Script {
      const x = L + BW * (col + 0.5) / 4, y = T + BH * (row + 0.5) / 3, d = 0.9, q = (1 - d) / d, order = fromRight ? 3 - col : col;
      const fuse = 22 + blink + order * stagger;
      const orb = c.hz({ k: 'orb', skin: 'mine', x: sx, y: Y - 40, vx: (x - sx) * q, vy: (y - Y + 40) * q, drag: d, r: 8, warn: 34, on: 1e6 });
      yield 22;
      /* the ring is the blast: it lights when the mine settles */
      const boom = c.hz({ k: 'blast', skin: 'mine', x, y, r: R, warn: blink + order * stagger, on: 9, off: 10 });
      yield Math.max(1, fuse - 22 - 22);
      c.sfx('mine/beep', 0.5);
      yield 22;
      if (!boom.dead) { orb.dead = true; if (!row) { c.sfx('mine/boom'); c.shake(0.3); } c.burst(x, y, 10, 'boom'); c.ring(x, y, R); }
    };
    for (let i = 1; i <= 24; i++) {
      const at = tail + (head - tail) * io(i / 24);
      w.set(wave(at, 66), PI);
      const [wx] = flat(at);
      for (let col = 0; col < 4; col++) {
        const x = L + BW * (col + 0.5) / 4;
        if (!thrown[col] && (fromRight ? wx <= x : wx >= x)) {
          thrown[col] = true; c.sfx('thanatos/spit', 0.6);
          for (let row = 0; row < 3; row++) if (col + row * 4 !== pocket) c.go(mine(col, row, x));
        }
      }
      yield;
    }
    for (let col = 0; col < 4; col++) if (!thrown[col]) for (let row = 0; row < 3; row++) if (col + row * 4 !== pocket) c.go(mine(col, row, L + BW * (col + 0.5) / 4));
    /* his back stays open while the lattice burns down; he creeps along under you */
    plates(w, 3, 1); c.sfx('thanatos/vent');
    const h0 = hx;
    yield* w.hold(22 + blink + 3 * stagger + 12, (i) => { hx = h0 + (fromRight ? 34 : -34) * io(Math.min(1, i / 90)); return flat; }, PI);
  }
  const h0 = hx;
  plates(w, 3, 0); m.touch = false; c.sfx('thanatos/vent');   /* spent, under the floor of the box: cut him */
  yield* w.hold(64, (i) => { hx = h0 - 90 * io(i / 64); return flat; }, PI);
});

/* ---------------------------------------------------------------- light barrage -------------------- */

const lightbarrage = def({ id: 'thanatos.lightbarrage', name: 'Exo Light Barrage', cue: 'gap', tone: 'red', rest: 60, ref: 'infernum ThanatosHeadBehaviorOverride.cs:733-863' }, function* (c, w) {
  const m = w.m, hx = BOX.x, hy = 132, warn = Math.round(c.d(55, 38)), thick = c.d(22, 27), STEP = 0.34;
  c.frame({ w: 580, h: 360, y: 388 });
  yield* w.form(neck(hx, hy, -1), 46, PI / 2);
  const mouth = hy + 26;
  const fan = (off: number, n: number, on: number, va = 0, step = STEP): void => {
    for (let i = 0; i < n; i++) c.hz({ k: 'beam', skin: 'light', tone: 'red', x: hx, y: mouth, a: PI / 2 + off + (i - (n - 1) / 2) * step, len: 640, w: thick, warn, on, off: 8, va });
  };
  /* wounded: slow shots from the open mouth, so standing in a gap is not enough */
  const spit = function* (n: number): Script {
    for (let k = 0; k < n; k++) {
      const a = c.aim(hx, mouth), v = c.d(2.6, 4.2);
      for (let j = c.by(0, 0, 1); j >= -c.by(0, 0, 1); j--) c.hz({ k: 'orb', skin: 'plasma', x: hx, y: mouth, vx: Math.cos(a + j * 0.3) * v, vy: Math.sin(a + j * 0.3) * v, r: 8 });
      c.sfx('thanatos/spit', 0.4);
      yield c.by(16, 16, 11);
    }
  };
  const rear = function* (i: number): Script {
    /* head draws back as the lines appear and drives forward as they turn solid */
    m.jaw = 1; c.sfx('thanatos/charge');
    yield* w.hold(warn, (t) => neck(hx, hy - 18 * io(t / warn), -1, 4 * Math.sin(t / 3)), PI / 2);
    c.sfx('beam/start'); c.shake(0.45, PI / 2); c.warp(hx, mouth, 170, 20); rattle(w, 3);
    if (c.lv) c.go(spit(Math.ceil(i / 24)));
    yield* w.hold(i, (t) => neck(hx, hy - 18 * (1 - out(Math.min(1, t / 6))), -1), PI / 2);
  };
  /* two fans, each half a step off the last, then again wider, then the sweep */
  const aim = () => clamp(c.aim(hx, mouth) - PI / 2, -0.2, 0.2) * 0.5;
  let off = aim();
  for (let k = 0; k < c.by(3, 4, 4); k++) {
    const n = k % 2 ? 8 : 9;
    fan(off + (k % 2 ? 0 : 0), n, 20);
    plates(w, 4, k % 4);
    yield* rear(26);
    c.sfx('beam/end', 0.5);
    if (k % 2) off = aim();
  }
  const dir = c.r.sign();
  c.sfx('thanatos/roar');
  /* wounded, the sweep is two combs turning against each other: the pockets close, dash through */
  const sweep = dir * c.d(0.0026, 0.0058);
  if (c.lv) { fan(0, 5, 110, sweep, STEP * 2); fan(0, 4, 110, -sweep, STEP * 2); } else fan(0, 9, 110, sweep);
  yield* rear(108);
  c.sfx('beam/end'); m.jaw = 0; plates(w, 2, 0); c.sfx('thanatos/vent');
  /* jaws shut, head sags to the roof of the box: a blade reaches it */
  yield* w.hold(100, (t) => neck(hx, hy + 14 * io(Math.min(1, t / 40)), -1, 2), PI / 2);
});

/* ---------------------------------------------------------------- exo blast (signature) ------------ */

const blast = def({ id: 'thanatos.blast', name: 'Exo Energy Blast', cue: 'hide', tone: 'cyan', rest: 60, sig: true, ref: 'wotm HadesBodyEternity.ExoEnergyBlast.cs' }, function* (c, w) {
  const m = w.m, hx = 312, hy = BOX.y, PX = 650, PR = c.d(50, 42), mx = hx + 42;
  c.frame({ w: 430, h: 410, x: 660, shape: 'CIRCLE', ticks: 40 });
  /* head in from the left, body running out of frame behind it */
  const stance = (y: number, k = 0): Pose => (s) => [hx - s * 0.86 - k, y + Math.sin(Math.min(PI, s / 260)) * 120];
  yield* w.form(stance(hy), 52, 0);
  /* the pylon he leaves: a dead rotor. It is solid to the ray and nothing else. */
  const pylon = c.hz({ k: 'orb', skin: 'rotor', x: mx, y: hy, r: PR, warn: 1e6, driven: true });
  c.sfx('thanatos/spit');
  yield* w.hold(30, (i) => { const u = out(i / 30); pylon.x = mx + (PX - mx) * u; pylon.y = hy; return stance(hy); }, 0);
  c.ring(PX, hy, 90); c.sfx('thanatos/brake', 0.6);
  /* jaws snap wide, the orb swells, the box leans in */
  m.jaw = 1; c.pose(m, 'fire'); c.sfx('thanatos/charge'); c.sfx('thanatos/roar');
  const orb = c.hz({ k: 'orb', skin: 'plasma', x: mx + 10, y: hy, r: 4, warn: 1e6, driven: true });
  /* where the ray will first stand, drawn thin from the start of the charge */
  let dir = c.p.y < hy ? 1 : -1, a = -dir * 0.74;
  const charge = Math.round(c.d(96, 76));
  const W4 = [-33, -11, 11, 33];
  const ray = W4.map((o) => c.hz({ k: 'beam', skin: 'deathray', x: mx - Math.sin(a) * o, y: hy + Math.cos(a) * o, a, len: 700, w: 24, warn: charge, on: 1e6, off: 0, driven: true }));
  /* a ray strip stops where it meets the pylon: the shadow behind it is real */
  const lay = (y: number) => {
    W4.forEach((o, i) => {
      const h = ray[i], x0 = mx - Math.sin(a) * o, y0 = y + Math.cos(a) * o, c0 = Math.cos(a), s0 = Math.sin(a);
      const along = (PX - x0) * c0 + (hy - y0) * s0, off = Math.abs(-(PX - x0) * s0 + (hy - y0) * c0), rr = PR + 6;
      h.x = x0; h.y = y0; h.a = a; h.len = along > 0 && off < rr ? along - Math.sqrt(rr * rr - off * off) : 760;
    });
  };
  yield* c.over(charge, (u, i) => {
    orb.r = 4 + 30 * u * u; orb.x = mx + 10; m.heat = u * 0.4;
    w.set(stance(hy, 16 * io(u)), 0); c.s.box.a = -0.05 * io(u); c.s.box.x = 660 - 22 * io(u);
    if (i % 12 === 1) { c.warp(mx, hy, 90 + 90 * u, 14); c.ring(mx, hy, 140 * (1 - u) + 30); c.shake(0.08 + 0.2 * u); }
    lay(hy);
  });
  orb.dead = true; c.sfx('beam/start'); c.shake(0.8); c.flash(0.35, 'cyan'); c.warp(mx, hy, 260, 24); w.halt();
  /* the figure: down and up and down, the head riding with it, heating from cyan to red */
  const sweeps = c.by(3, 4, 4), per = Math.round(c.d(176, 126));
  for (let k = 0; k < sweeps; k++) {
    const from = a, to = dir * 0.74, hot = k >= sweeps - 2;
    if (hot) { c.sfx('thanatos/roar', 0.6); for (const h of ray) h.tone = 'red'; plates(w, 2, 0); }
    for (let i = 1; i <= per; i++) {
      const u = i / per, e = u * u * (3 - 2 * u), y = hy + Math.sin((k + u) * PI) * 26;
      a = from + (to - from) * e; m.heat = hot ? 1 : 0.4;
      w.set(stance(y, 16), a * 0.5); lay(y);
      if (i % 9 === 0) c.shake(0.12);
      /* the spine lobs a mine into the water behind the ray */
      if (i % Math.round(c.d(52, 34)) === 20 && u > 0.2) {
        const back = a - dir * c.r.range(0.55, 0.8), d = c.r.range(150, 420), x = clamp(mx + Math.cos(back) * d, 480, 850), my = clamp(y + Math.sin(back) * d, 210, 535);
        const b = c.hz({ k: 'blast', skin: 'mine', x, y: my, r: c.d(40, 52), warn: Math.round(c.d(50, 38)), on: 8, off: 10, tone: 'orange' });
        c.sfx('mine/beep', 0.4);
        c.go((function* () { yield b.warn; if (!b.dead) { c.sfx('mine/boom', 0.6); c.burst(b.x, b.y, 8, 'boom'); } })());
      }
      yield;
    }
    w.halt(); dir = -dir; c.sfx('thanatos/brake', 0.7); c.shake(0.25);
    /* the turn: it hangs a beat at each end */
    for (let i = 0; i < 16; i++) { lay(hy + Math.sin((k + 1) * PI) * 26); yield; }
  }
  for (const h of ray) { h.on = h.t - h.warn; h.off = 14; }
  pylon.dead = true; c.burst(PX, hy, 24, 'boom'); c.sfx('beam/end'); c.sfx('thanatos/vent');
  m.jaw = 0; c.frame({}); plates(w, 2, 0);
  /* burnt out: the head drifts to the edge of the box and hangs there, open */
  const h0 = m.y;
  yield* w.hold(130, (i) => { const u = io(Math.min(1, i / 50)); m.heat = 1 - i / 130; return (s) => { const p = stance(h0 + (hy - h0) * u, 16 - 16 * u)(s); return [p[0] - 26 * u, p[1] + Math.sin(i / 14 + s / 90) * 5]; }; }, 0);
});

/* ---------------------------------------------------------------- maximum overdrive (signature) ---- */

const overdrive = def({ id: 'thanatos.overdrive', name: 'Maximum Overdrive', cue: 'dash', tone: 'cyan', rest: 40, lv: 2, sig: true, ref: 'infernum ThanatosHeadBehaviorOverride.cs:865-942' }, function* (c, w) {
  const m = w.m, V = c.s.hard <= 0.7 ? 34 : 38, R = 960, warn = Math.round(c.d(56, 40)), linger = 60, N = 6;
  c.frame({ w: 640, h: 390 });
  m.touch = false; m.tz = 1.4; c.sfx('thanatos/roar'); c.sfx('thanatos/charge');
  /* out of the top of the frame, plates going white */
  const x0 = m.x, y0 = m.y;
  yield* w.fly((u) => [x0 + Math.sin(u * PI * 2) * 180, y0 - (y0 + 330) * u], 44, inn);
  yield* c.over(16, (u) => { m.heat = u; });
  c.flash(0.3, 'cyan'); c.shake(0.4);
  let a = c.r.range(-0.2, 0.2), px = clamp(c.p.x, BOX.x - 220, BOX.x + 220), py = clamp(c.p.y, BOX.y - 120, BOX.y + 120);
  const at = (d: number): P => [px + Math.cos(a) * d, py + Math.sin(a) * d];
  const paint = (lead: number): void => {
    const [x, y] = at(-R), ux = Math.cos(a), uy = Math.sin(a), h = c.hz({ k: 'beam', skin: 'tesla', x, y, a, len: R * 2, w: 58, warn: lead + 6, on: Math.round(R / V) + linger, off: 10 });
    h.seed = c.r();
    lane(c, x, y, a, lead, R * 2);
    /* once live it grows out of his wake, so the head is never under it */
    c.go((function* () {
      yield lead + 5;
      h.w = 10;   /* the warning is as wide as he is; the trail he leaves is thin */
      for (let far = 0, t = 0; t < h.on && !h.dead; t++, yield) {
        if (Math.abs((m.y - y) * ux - (m.x - x) * uy) < 60) far = Math.max(far, (m.x - x) * ux + (m.y - y) * uy);
        h.len = clamp(far - 150, 1, R * 2);
      }
    })());
  };
  /* below the hardest tiers he never chains: the old lane is empty before the new one is lit */
  const calm = c.s.hard <= 0.7, held = warn + (calm ? 14 : 0), on = Math.round(R / V), drag = Math.round(1400 / V);
  paint(held);
  w.put(...at(-R), a); m.tz = m.z = 0; m.touch = true; m.jaw = 0.5;
  yield held;
  for (let k = 0; k < N; k++) {
    /* next lane is drawn while this one is being cut: the star turns the same way, hard */
    const prev = a, ppx = px, ppy = py, side = k % 2 ? 1 : -1;
    c.sfx('thanatos/dash'); c.shake(0.55, a);
    const [ex, ey] = [ppx + Math.cos(prev) * R, ppy + Math.sin(prev) * R];
    let next: { exit: number; entry: number } | null = null;
    yield* w.run(a, V, R);
    if (k < N - 1 && calm) {
      yield* w.run(prev, V, R);
      a = prev + PI + side * c.r.range(0.7, 1.35); px = clamp(c.p.x, BOX.x - 220, BOX.x + 220); py = clamp(c.p.y, BOX.y - 120, BOX.y + 120);
      paint(held);
      yield* w.run(prev, V, drag * V);   /* he drags his length out of the frame */
      yield Math.max(1, held - drag);
      w.put(...at(-R), a); c.sfx('thanatos/roar', 0.4);
    } else if (k < N - 1) {
      a = prev + PI + side * c.r.range(0.7, 1.35); px = clamp(c.p.x, BOX.x - 220, BOX.x + 220); py = clamp(c.p.y, BOX.y - 120, BOX.y + 120);
      next = { exit: prev, entry: a + PI };
      const swing = Math.abs(Math.atan2(Math.sin(next.entry - next.exit), Math.cos(next.entry - next.exit)));
      const loop = Math.max(14, Math.round(swing * R / V));
      paint(Math.max(warn, Math.round(R / V) + loop));
      yield* w.run(prev, V, R);
      const d = Math.atan2(Math.sin(next.entry - next.exit), Math.cos(next.entry - next.exit)), sx = px - ex, sy = py - ey;
      /* the hairpin outside the frame, from this lane's end to the next one's start */
      const ring = arc(ppx, ppy, R, prev, prev + d);
      yield* w.fly((u) => { const [x, y] = ring(u); return [x + (sx + ex - ppx) * u, y + (sy + ey - ppy) * u]; }, loop);
      c.sfx('thanatos/roar', 0.4);
      const pause = Math.max(0, warn - on * 2 - loop);
      if (pause) yield pause;
    } else yield* w.run(prev, V, R + 1600);
  }
  /* overheating: one last crash, slow enough to see, and he lies where he falls */
  plates(w, 0, 0); m.jaw = 0;
  const crashY = BOX.y - 120, fall = Math.round(c.d(58, 44));
  lane(c, -200, crashY, 0, fall, 1200);
  c.sfx('thanatos/charge');
  w.put(-260, crashY, 0);
  yield fall;
  c.sfx('thanatos/dash', 0.8);
  yield* w.fly((u) => [-260 + 1180 * u, crashY + Math.sin(u * PI * 2) * 14 * (1 - u)], 40, out);
  c.sfx('thanatos/slam'); c.shake(1); c.flash(0.25, 'white'); c.burst(m.x, m.y, 40, 'boom'); c.warp(m.x, m.y, 240, 24);
  /* inert: every vent open, his metal is only metal now */
  m.touch = false; rattle(w, 6); plates(w, 4, 1); c.pose(m, 'stunned');
  c.sfx('thanatos/vent');
  yield* c.over(180, (u, i) => { m.heat = 1 - u; if (i % 24 === 0) { const s = m.segs[c.r.int(10)]; c.burst(s.x, s.y, 8, 'smoke'); c.sfx('thanatos/vent', 0.3); } });
  c.sfx('thanatos/roar', 0.6);
  yield* w.fly((u) => [920 + 700 * u, crashY - 320 * u * u], 70, inn);
});

export const THANATOS: Attack[] = [charge, coil, comb, rotor, tailsnap, lightbarrage, blast, overdrive];
