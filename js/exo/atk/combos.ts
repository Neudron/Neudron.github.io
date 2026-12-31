/* Lane B4: two or three machines on one stage. One attacks, one shapes the room.
   After Wrath of the Machines ComboAttacks/*.cs (Lucille Karma, MIT) and Infernum *ComboAttacks.cs (Javyz, MIT).
   Thanatos = WotM's Hades. The worm here runs on its own trail (stiff -1: mech.ts leaves the links where they are laid),
   so a portal is one cut in that trail: links go in one side and come out the other. */
import type { Attack, Gun, Hz, Mech, MechId, Script, Tone } from '../types.ts';
import { BOX, TAU } from '../types.ts';
import { turnTo } from '../hz.ts';
import { CLOSE_RATE, OPEN_RATE, scaleOf } from '../mech.ts';
import type { Ctx } from '../sim.ts';

type P = [number, number];
type Pose = (s: number) => P;
type Eye = 'artemis' | 'apollo';

const PI = Math.PI;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const io = (u: number): number => u < 0.5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 3 / 2;
const rect = (c: Ctx) => { const R = c.s.rect; return { l: R.AX, t: R.AY, r: R.AX + R.AW, b: R.AY + R.AH, cx: R.AX + R.AW / 2, cy: R.AY + R.AH / 2 }; };
const VOID = -4000;

/* ---------------------------------------------------------------- the worm ------------------------- */

/** a loose spiral: head at angle th on radius R, each turn lying outside the last */
const spiral = (cx: number, cy: number, R: number, th: number, dir: number): Pose => (s) => {
  const r = R + s * 0.045, t = th - dir * Math.log(r / R) / 0.045;
  return [cx + Math.cos(t) * r, cy + Math.sin(t) * r];
};
const line = (x: number, y: number, a: number): Pose => (s) => [x - Math.cos(a) * s, y - Math.sin(a) * s];

class Worm {
  c: Ctx; m: Mech;
  /** x, y, cut triplets, newest first; cut = no distance to the next (older) point: a portal */
  private T: number[] = [];
  constructor(c: Ctx) {
    this.c = c; const m = this.m = c.m('thanatos'); m.stiff = -1; this.sync();
    /* mech.ts leaves a cut worm alone, vents and plates too: tick them here */
    c.go((function* (): Script {
      for (;;) {
        for (const s of m.segs) {
          s.open = s.want > s.open ? Math.min(s.want, s.open + OPEN_RATE) : Math.max(s.want, s.open - CLOSE_RATE);
          s.plate += s.plateV; s.plateV += (-s.plate - s.plateV) * 0.15;
        }
        yield;
      }
    })());
  }
  sync(): void { this.T = [this.m.x, this.m.y, 0]; for (const s of this.m.segs) this.T.push(s.x, s.y, 0); }
  private links(): void {
    const T = this.T, S = this.m.segs, g = this.m.gap * scaleOf(this.m);
    let i = 0, acc = 0, want = g, k = 3;
    for (; k < T.length && i < S.length; k += 3) {
      const px = T[k - 3], py = T[k - 2], d = T[k - 1] ? 0 : Math.hypot(T[k] - px, T[k + 1] - py);
      while (i < S.length && d > 0 && acc + d >= want) {
        const u = (want - acc) / d, s = S[i++];
        s.x = px + (T[k] - px) * u; s.y = py + (T[k + 1] - py) * u; s.a = Math.atan2(py - T[k + 1], px - T[k]); want += g;
      }
      acc += d;
    }
    T.length = Math.min(T.length, k + 120);
  }
  /** fly the head to x,y this tick */
  go(x: number, y: number): void {
    const m = this.m, dx = x - m.x, dy = y - m.y;
    if (dx * dx + dy * dy > 0.04) m.a = Math.atan2(dy, dx);
    m.vx = dx; m.vy = dy; this.T.unshift(x, y, 0); this.links();
  }
  /** through a portal: the head is there now, the body follows the old way in and comes out here */
  jump(x: number, y: number, a: number): void {
    const m = this.m;
    m.x = x; m.y = y; m.a = a; m.vx = m.vy = 0; this.T.unshift(x, y, 1); this.links();
  }
  /** the whole body is nowhere; it will pour out of x,y */
  hide(x: number, y: number, a: number): void {
    const m = this.m;
    m.x = x; m.y = y; m.a = a; m.vx = m.vy = 0; this.T = [x, y, 1, VOID, VOID, 0, VOID - 3000, VOID, 0]; this.links();
  }
  /** lay the body along a pose */
  set(f: Pose, a?: number): void {
    const m = this.m, [x, y] = f(0), b = f(12), g = m.gap * scaleOf(m);
    m.vx = x - m.x; m.vy = y - m.y; m.a = a ?? Math.atan2(y - b[1], x - b[0]);
    m.segs.forEach((s, i) => { [s.x, s.y] = f((i + 1) * g); const q = f((i + 1) * g - 12); s.a = Math.atan2(q[1] - s.y, q[0] - s.x); });
    this.T = [x, y, 0]; for (const s of m.segs) this.T.push(s.x, s.y, 0);
  }
  halt(): void { this.m.vx = this.m.vy = 0; }
  /** jump out of sight with the body straight behind */
  put(x: number, y: number, a: number): void { this.c.put(this.m, x, y, a); this.sync(); }
  /** sweep round BEHIND the box into a pose: small and harmless until it surfaces */
  *form(f: Pose, n = 50, a?: number, z = 0): Script {
    const m = this.m, from: P[] = [[m.x, m.y], ...m.segs.map((s): P => [s.x, s.y])];
    m.touch = false; m.tz = 1.3; this.c.sfx('thanatos/charge', 0.4);
    for (let i = 1; i <= n; i++) {
      const u = io(i / n), g = m.gap * scaleOf(m);
      if (i > n * 0.6) m.tz = z;
      this.set((s) => { const p = from[Math.min(from.length - 1, Math.round(s / g))], q = f(s / g * m.gap); return [lerp(p[0], q[0], u), lerp(p[1], q[1], u)]; }, a);
      yield;
    }
    for (let i = 0; i < 40 && Math.abs(m.z - z) > 0.02; i++) { this.set(f, a); yield; }
    this.set(f, a); this.halt(); m.touch = z === 0;
  }
  /** one thread drives the head from leg to leg, so two passes never fight over it and the old body keeps pouring.
      `out` = the leg ends in a portal: the head leaves the world there. */
  drive(v: number, out: boolean, enter: (q: Leg) => void) {
    const route: Leg[] = [];
    let x = 0, y = 0, a = 0, left = 0, live = false;
    const th = this.c.go((function* (w: Worm): Script {
      for (;;) {
        const q = route.shift();
        if (q) { w.jump(q.x, q.y, q.a); x = q.x; y = q.y; a = q.a; left = q.d; live = true; enter(q); }
        else if (live) {
          x += Math.cos(a) * v; y += Math.sin(a) * v; left -= v; w.go(x, y);
          if (out && left <= 0) { w.c.sfx('portal/pass', 0.5); w.jump(VOID, VOID, 0); x = y = VOID; a = 0; left = 1e9; }
        }
        yield;
      }
    })(this));
    return { route, stop: (): void => { th.done = true; } };
  }
  /** every nth link open (0 = shut) */
  plates(n: number, off = 0): void { this.m.segs.forEach((s, i) => { s.want = n && i % n === off ? 1 : 0; }); }
}

interface Leg { x: number; y: number; a: number; d: number; }

/* ---------------------------------------------------------------- Ares' hands ----------------------- */

interface Rig { x: number; y: number; h: P[]; off: P[]; }

/** the machine and where each of its four hands should be, in stage px; a side thread holds it there */
function rig(c: Ctx, gun: Gun, h: P[], x = 640, y = 100): Rig {
  const m = c.m('ares'), A: Rig = { x, y, h: h.map((p): P => [p[0], p[1]]), off: [[0, 0], [0, 0], [0, 0], [0, 0]] };
  m.a = 0; m.tz = 0; c.pose(m, 'idle');
  for (const r of m.arms) { r.gun = gun; r.swing = -1; r.charge = 0; r.glow = 1; r.turn = 0.14; r.k = 0.12; }
  c.go((function* (): Script {
    for (;;) {
      c.near(m, A.x, A.y + Math.sin(c.s.t / 37) * 5, 0.07);
      const k = scaleOf(m);
      m.arms.forEach((r, i) => { r.tx = (A.h[i][0] + A.off[i][0] - m.x) / k; r.ty = (A.h[i][1] + A.off[i][1] + Math.sin(c.s.t / 23 + i * 1.7) * 3 - m.y) / k; });
      yield;
    }
  })());
  return A;
}
/** pull back and charge for n ticks, aiming along a */
function* wind(c: Ctx, A: Rig, i: number, a: number, n: number, pull = 30): Script {
  const r = c.m('ares').arms[i];
  r.ta = a; c.sfx('ares/charge', 0.4);
  yield* c.over(n, (u) => { r.charge = u; A.off[i] = [-Math.cos(a) * pull * u * u, -Math.sin(a) * pull * u * u]; });
}
function snap(c: Ctx, A: Rig, i: number, sfx: string, power = 1): P {
  const r = c.m('ares').arms[i], x = r.x + Math.cos(r.a) * 62, y = r.y + Math.sin(r.a) * 62;
  r.kick = 1; r.charge = 0; r.vx -= Math.cos(r.a) * 14 * power; r.vy -= Math.sin(r.a) * 14 * power; A.off[i] = [0, 0];
  c.sfx(sfx); c.shake(0.12 * power, r.a); c.burst(x, y, 6 * power, 'muzzle', r.a);
  return [x, y];
}
/** the punish window: he sags and his hands hang inside the box */
function slump(c: Ctx, A: Rig, which: number[] = [0, 1, 2, 3]): void {
  const b = rect(c), m = c.m('ares'), at: P[] = [[b.l + 70, b.t + 40], [b.cx - 90, b.cy], [b.cx + 90, b.cy], [b.r - 70, b.t + 40]];
  c.pose(m, 'open'); c.sfx('ares/vent');
  for (const i of which) { A.h[i] = at[i]; A.off[i] = [0, 0]; const r = m.arms[i]; r.ta = PI / 2; r.charge = 0; r.glow = 0.25; c.burst(r.x, r.y, 8, 'smoke'); }
}
/** a live cable between a hand and whatever it feeds */
function* feed(c: Ctx, hand: number, to: () => P, n: number): Script {
  const r = c.m('ares').arms[hand], [x, y] = to();
  const h = c.hz({ k: 'arc', skin: 'tesla', tone: 'cyan', own: 'ares', x: r.x, y: r.y, x2: x, y2: y, w: 6, warn: 16, on: n, off: 10, driven: true });
  c.sfx('duo/feed');
  yield* c.over(16 + n, (_u, i) => {
    const [tx, ty] = to();
    h.x = r.x; h.y = r.y; h.x2 = tx; h.y2 = ty; r.ta = Math.atan2(ty - r.y, tx - r.x); r.charge = i % 10 / 10;
    if (i % 6 === 0) c.burst(tx, ty, 4, 'spark', c.r.range(0, TAU), 'cyan');
  });
  r.charge = 0;
}

/* ---------------------------------------------------------------- the eyes -------------------------- */

const eyeTone = (id: Eye): Tone => id === 'artemis' ? 'orange' : 'green';
function fly(c: Ctx, m: Mech, x: number, y: number, k = 0.07, look?: number): void {
  const ox = m.vx, oy = m.vy;
  c.near(m, x, y, k);
  m.flame = Math.min(1, Math.hypot(m.vx - ox, m.vy - oy) * 0.4 + Math.hypot(m.vx, m.vy) * 0.05);
  m.a = turnTo(m.a, look ?? c.aim(m.x, m.y), 0.12);
}
/** both eyes hold their posts until the thread is stopped */
function hover(c: Ctx, at: (id: Eye) => P, k = 0.08) {
  return c.go((function* (): Script { for (;;) { for (const id of ['artemis', 'apollo'] as Eye[]) fly(c, c.m(id), ...at(id), k); yield; } })());
}
function* glint(c: Ctx, id: Eye): Script {
  const m = c.m(id);
  c.sfx('twins/glint-' + eyeTone(id));
  yield* c.over(10, (u) => { m.lens = u; });
  const x = m.x + Math.cos(m.a) * 62, y = m.y + Math.sin(m.a) * 62;
  c.ring(x, y, 80, eyeTone(id)); c.burst(x, y, 8, 'glint', m.a, eyeTone(id));
  yield* c.over(24, (u) => { m.lens = 1 - u * u; });
}
/** A lane, shown; the eye reels back, crosses it in n ticks, skids. `shed` is called along the way. The lane is what hurts. */
function* dash(c: Ctx, id: Eye, x0: number, y0: number, x1: number, y1: number, warn: number, o: { n?: number; w?: number; shed?: (x: number, y: number, i: number) => void } = {}): Script {
  const m = c.m(id), len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len, a = Math.atan2(uy, ux), n = o.n ?? 14;
  c.hz({ k: 'beam', skin: 'light', tone: 'red', own: id, x: x0, y: y0, a, len, w: o.w ?? 64, warn, on: n + 2, off: 6 });
  c.pose(m, 'charge'); c.sfx('twins/charge', 0.6);
  yield* c.over(warn, (u) => { fly(c, m, x0 - ux * 50 * u * u * u, y0 - uy * 50 * u * u * u, 0.16, a); m.lens = u * 0.6; });
  c.pose(m, 'fire'); c.sfx('twins/dash'); c.shake(0.3, a); c.warp(m.x, m.y, 150, 16);
  m.flame = 1; m.a = a; m.lens = 0;
  const vx = (x1 - m.x) / n, vy = (y1 - m.y) / n;
  yield* c.over(n, (_u, i) => { m.vx = vx; m.vy = vy; c.burst(m.x - ux * 50, m.y - uy * 50, 2, 'spark', a + PI, eyeTone(id)); if (o.shed) o.shed(m.x + vx, m.y + vy, i); });
  c.sfx('twins/skid', 0.6);
  m.vx = ux * 4; m.vy = uy * 4;
  yield* c.over(14, () => { c.stop(m, 0.7); m.flame = 0.4; });
  c.stop(m, 0); c.pose(m, 'open');
}
/** where a line from x,y at angle a leaves the box, plus a margin: a dash stops there, a blade can reach */
function exit(c: Ctx, x: number, y: number, a: number, extra = 44): P {
  const b = rect(c), dx = Math.cos(a), dy = Math.sin(a);
  const tx = Math.abs(dx) < 1e-3 ? 1e9 : ((dx > 0 ? b.r : b.l) - x) / dx, ty = Math.abs(dy) < 1e-3 ? 1e9 : ((dy > 0 ? b.b : b.t) - y) / dy;
  const d = Math.max(tx, ty) === 1e9 ? Math.min(tx, ty) : Math.min(tx, ty);
  return [x + dx * (d + extra), clamp(y + dy * (d + extra), 80, 620)];
}
/** an orange or green sheet of light crossing the box */
function* sheet(c: Ctx, id: Eye, side: 'l' | 'r' | 't', v: number, warn: number): Script {
  c.go(glint(c, id));
  const b = rect(c), down = side !== 't', dir = side === 'r' ? -1 : 1, span = down ? b.r - b.l : b.b - b.t;
  const h = c.hz({ k: 'beam', skin: 'light', tone: eyeTone(id), rule: id === 'artemis' ? 'move' : 'still', own: id,
    x: side === 't' ? b.l - 10 : side === 'l' ? b.l + 4 : b.r - 4, y: side === 't' ? b.t + 4 : b.t - 10,
    a: down ? PI / 2 : 0, len: (down ? b.b - b.t : b.r - b.l) + 20, w: 34, warn, on: Math.ceil((span - 8) / v), off: 8 });
  yield warn;
  if (down) h.vx = v * dir; else h.vy = v;
  c.sfx(id === 'artemis' ? 'twins/laser' : 'twins/plasma');
}

/** a ring in the air. It burns, so it only ever opens outside the box. */
function portal(c: Ctx, x: number, y: number, warn: number, on: number, own: MechId = 'apollo'): Hz {
  c.sfx('portal/open', 0.7); c.ring(x, y, 130, 'violet'); c.warp(x, y, 110, 20);
  return c.hz({ k: 'blast', skin: 'portal', tone: 'violet', own, x, y, r: 46, warn, on, off: 12 });
}
const lane = (c: Ctx, x: number, y: number, a: number, len: number, w: number, warn: number, on = 0, own: MechId = 'thanatos', tone: Tone = 'red'): Hz =>
  c.hz({ k: 'beam', skin: tone === 'cyan' ? 'holo' : 'light', tone, own, x, y, a, len, w, warn, on, off: 6 });
/** a mine the spine lobbed: the ring is the blast, and it is the warning */
function mine(c: Ctx, x: number, y: number, r: number, warn: number): void {
  const h = c.hz({ k: 'blast', skin: 'mine', tone: 'red', own: 'thanatos', x, y, r, warn, on: 8, off: 10 });
  c.sfx('mine/beep', 0.4);
  c.go((function* () { yield warn; if (!h.dead) { c.sfx('mine/boom', 0.6); c.burst(x, y, 10, 'boom'); } })());
}

type Body = (c: Ctx) => Script;
/** what a hit is worth while they stand together (Infernum halves it): a combo gives up 100-200 in all, not a whole bar */
const SHARE: Record<string, number> = { 'duo.cage': 0.65, 'duo.turbo': 0.3, 'duo.supercharge': 0.4, 'duo.furnace': 0.8, 'duo.portals': 0.75, 'duo.holo': 0.85, 'trio.flurry': 0.3, 'trio.stage': 0.25 };
/** every machine leaves as it was found, however the attack ends */
function def(o: Omit<Attack, 'run'>, body: Body): Attack {
  return { ...o, *run(c) {
    for (const id of o.who) { const m = c.m(id); if (id === 'artemis' || id === 'apollo') { m.tz = 0; m.alpha = 1; m.touch = false; } }
    for (const id of o.who) c.m(id).take = SHARE[o.id];
    try { yield* body(c); } finally {
      for (const id of o.who) {
        const m = c.m(id);
        m.vx = m.vy = 0; m.lens = 0; m.jaw = 0; m.heat = 0; m.dark = 0; m.flame = 0.15; m.tz = 0; m.alpha = 1; m.touch = false; m.take = 1; m.stiff = 1; m.soft = id === 'ares' ? 0.6 : id === 'thanatos' ? 0.3 : 1;
        for (const r of m.arms) { r.charge = 0; r.swing = -1; r.turn = 0.12; }
      }
    }
  } };
}

/* ---------------------------------------------------------------- duo.cage: he coils, Ares shoves --- */

const cage = def({ id: 'duo.cage', name: 'Pulse Cannon Cage', who: ['thanatos', 'ares'], cue: 'weave', tone: 'violet', rest: 70, ref: 'wotm AresAndHades/PulseCannonCage.cs' }, function* (c) {
  const w = new Worm(c), cx = BOX.x, cy = 398, warn = Math.round(c.d(54, 36));
  const posts: P[] = [[284, 450], [330, 130], [950, 130], [996, 450]];
  const A = rig(c, 'pulse', posts, cx, 84);
  let th = -PI / 2, R = 204, dir = 1, om = 0;
  const coil = (): Pose => (s) => {
    const L = TAU * R * 0.86, t = th - dir * Math.min(s, L) / R, over = Math.max(0, s - L);
    return [cx + Math.cos(t) * R + Math.sin(t) * dir * over, cy + Math.sin(t) * R - Math.cos(t) * dir * over];
  };
  c.frame({ y: cy, w: 360, h: 360, shape: 'CIRCLE', ticks: 40 });
  yield* w.form(coil(), 56, th + dir * PI / 2);
  c.sfx('thanatos/roar', 0.8); c.shake(0.3); w.plates(3, 1); c.sfx('thanatos/vent');
  c.go((function* (): Script { for (;;) { th += dir * om; w.set(coil(), th + dir * PI / 2); yield; } })());
  om = 0.006;
  /* a pulse: the cannon draws a wedge, the wedge's wind shoves you toward the coil, then it goes off */
  function* pulse(i: number, lead = 0): Script {
    const hand = c.m('ares').arms[i], a = c.aim(hand.x, hand.y, lead);
    const x = hand.x + Math.cos(a) * 62, y = hand.y + Math.sin(a) * 62;
    c.hz({ k: 'cone', skin: 'pulse', own: 'ares', x, y, a, len: 1500, spread: c.d(0.15, 0.2) + (c.s.hard > 0.7 ? 0.06 : 0), warn, on: 14, off: 10 });
    c.go(wind(c, A, i, a, warn));
    for (let t = 1; t < warn; t++) {
      /* the shove: never strong, never into the wedge's own hit */
      if (t > 14) { c.s.F.x += Math.cos(a) * 0.9; c.s.F.y += Math.sin(a) * 0.9; }
      if (t % 9 === 0) c.burst(c.p.x - Math.cos(a) * 34, c.p.y - Math.sin(a) * 34, 3, 'spark', a, 'violet');
      yield;
    }
    yield;
    snap(c, A, i, 'pulse/push', 2); c.warp(x, y, 240, 22); c.ring(x, y, 190);
  }
  /* small: one cannon at a time */
  for (const i of [0, 3, 1]) { c.go(pulse(i)); yield Math.round(c.d(78, 62)); }
  yield 30;
  /* full: the coil turns the other way and the cannons answer round the clock */
  dir = -dir; om = 0.008; c.sfx('thanatos/brake'); c.shake(0.35);
  /* one wedge at a time: the next is drawn when the last has gone out, so the way out of one is never inside another */
  for (const i of [2, 1, 3, 0]) { c.go(pulse(i, 6)); yield warn + (c.s.hard > 0.7 ? 4 : 15); }
  yield warn;
  /* twist: the cage tightens, and they fire from both sides at once */
  c.frame({ y: cy, w: 312, h: 312, shape: 'CIRCLE', ticks: 46 }); c.sfx('thanatos/brake'); c.shake(0.45); om = 0.005;
  yield* c.over(46, (u) => { R = lerp(204, 180, io(u)); });
  for (const [i, j] of [[0, 3], [1, 2]]) { c.go(pulse(i)); c.go((function* () { yield warn + (c.s.hard > 0.7 ? 0 : 15); yield* pulse(j); })()); yield 2 * warn + (c.s.hard > 0.7 ? 12 : 30); }
  /* spent: his hands fall inside, the coil goes slack with every other plate up */
  om = 0.002; w.plates(2, 0); slump(c, A);
  yield* c.over(50, (u) => { R = lerp(180, 188, u); });
  yield 50;
});

/* ---------------------------------------------------------------- duo.turbo: charged, he runs ------- */

const turbo = def({ id: 'duo.turbo', name: 'Supercharged Turbo Dashes', who: ['thanatos', 'ares'], cue: 'gap', tone: 'cyan', rest: 70, ref: 'wotm AresAndHades/SuperchargedTurbodashes.cs' }, function* (c) {
  const w = new Worm(c), m = w.m, warn = Math.round(c.d(54, 38)), v = c.d(33, 40), far = 1000;
  const A = rig(c, 'tesla', [[330, 130], [500, 160], [780, 160], [950, 130]]);
  c.frame({ w: 600, h: 390 });
  /* the feed: he hangs under Ares with his mouth open and two cables pour into it */
  yield* w.form(line(690, 138, 0), 50, 0);
  m.jaw = 1; c.pose(m, 'charge');
  c.go(feed(c, 1, () => [m.x, m.y], 40)); c.go(feed(c, 2, () => [m.segs[1].x, m.segs[1].y], 40));
  yield* c.over(44, (u) => { m.heat = u; if (u > 0.5) w.plates(2, 0); });
  c.sfx('thanatos/roar'); c.shake(0.5); c.flash(0.25, 'cyan'); c.ring(m.x, m.y, 200);
  w.plates(0); m.touch = false;
  yield* c.over(30, (u, i) => { if (i === 8) m.tz = 1.6; w.go(690 + 700 * u * u, 138 - 60 * u); });
  w.hide(VOID, VOID, 0);
  let charged: Hz[] = [];
  const head = w.drive(v, false, (q) => {
    m.tz = m.z = 0; m.touch = true; m.jaw = 1; m.heat = 1; w.plates(4, 1);
    c.sfx('thanatos/dash'); c.shake(0.55, q.a); c.warp(q.x + Math.cos(q.a) * far, q.y + Math.sin(q.a) * far, 200, 18);
  });
  /* one run: the lane, the worm, and the lane stays live behind him */
  function* run(x: number, y: number, a: number, drift = 0): Script {
    const sx = x - Math.cos(a) * far, sy = y - Math.sin(a) * far;
    lane(c, sx, sy, a, far * 2, 74, warn);
    const h = c.hz({ k: 'beam', skin: 'tesla', own: 'thanatos', x: sx, y: sy, a, len: far * 2, w: 20, warn: warn + Math.round(far / v) + 12, on: 1e6, off: 8 });
    h.vx = Math.sin(a) * drift; h.vy = -Math.cos(a) * drift; charged.push(h);
    yield warn - 1;
    head.route.push({ x: sx, y: sy, a, d: 1e9 });
  }
  const ground = (): void => { for (const h of charged) { h.on = h.t - h.warn; h.off = 12; h.vx = h.vy = 0; } charged = []; c.sfx('beam/end'); };
  /* a hand comes down to steer him: it fires nothing, it is the one to cut */
  const reach = (i: number): void => {
    const b = rect(c);
    A.h = [[330, 130], [500, 160], [780, 160], [950, 130]];
    A.h[i] = [i < 2 ? b.l + 56 : b.r - 56, b.t + 34];
    /* hardest only: the same hand marks your seat, in the open, well ahead */
    if (c.s.hard > 0.5) c.go((function* () {
      yield warn + 8;
      const x = c.p.x, y = c.p.y, h = c.hz({ k: 'blast', skin: 'tesla', tone: 'cyan', own: 'ares', x, y, r: 70, warn, on: 8, off: 10 });
      yield warn;
      if (!h.dead) { c.sfx('ares/tesla', 0.7); c.burst(x, y, 12, 'spark', 0, 'cyan'); }
    })());
  };
  /* a pass is over before the next head arrives: its whole body has left the room */
  const gap = Math.ceil(3600 / v);
  const row = (y: number): number => clamp(y, BOX.y - 170, BOX.y + 170);
  /* small: two level runs, two live wires */
  const y1 = row(c.p.y), y2 = y1 > BOX.y ? y1 - 150 : y1 + 150;
  reach(1); c.go(run(BOX.x, y1, 0)); yield gap;
  reach(2); c.go(run(BOX.x, y2, PI)); yield gap + 30;
  ground(); yield 10;
  /* full: a grid. one down, one across, and you live in a corner */
  const x1 = clamp(c.p.x, BOX.x - 180, BOX.x + 180);
  reach(0); c.go(run(x1, BOX.y, PI / 2)); yield gap;
  reach(3); c.go(run(BOX.x, row(c.p.y), 0)); yield gap + 30;
  ground(); yield 10;
  /* twist: the wires creep. walk with them */
  const s = c.p.y < BOX.y ? 1 : -1;
  reach(c.r() < 0.5 ? 1 : 2);
  /* both creep the same way, into open floor: the room between them never closes */
  c.go(run(BOX.x, BOX.y - s * 150, 0.12 * s, -0.55 * s)); yield gap + (c.s.hard > 0.7 ? 0 : warn);
  c.go(run(BOX.x, row(c.p.y + Math.tan(0.12 * s) * (c.p.x - BOX.x)), PI - 0.12 * s, 0.55 * s)); yield gap + 20;
  ground(); head.stop();
  /* overheated: he drags along the roof, everything open, the hands drooping */
  yield 20;
  lane(c, -200, BOX.y - 170, 0, 1400, 60, warn); yield warn;
  w.put(-60, BOX.y - 170, 0); m.touch = false; m.jaw = 0; w.plates(2, 0); c.pose(m, 'stunned'); c.sfx('thanatos/vent'); slump(c, A);
  yield* c.over(80, (u) => { m.heat = 1 - u; w.go(-60 + 1150 * (1 - (1 - u) ** 2), rect(c).t + 4 + Math.sin(u * 12) * 4 * (1 - u)); });
  w.halt(); yield 20;
});

/* ---------------------------------------------------------------- duo.supercharge: Ares feeds eyes -- */

const supercharge = def({ id: 'duo.supercharge', name: 'Electric Supercharge', who: ['ares', 'artemis', 'apollo'], cue: 'dash', tone: 'cyan', rest: 70, ref: 'wotm AresAndTwins/ElectricSupercharge.cs' }, function* (c) {
  const home: Record<Eye, P> = { artemis: [300, 140], apollo: [980, 140] };
  const hands: P[] = [[388, 120], [520, 150], [760, 150], [892, 120]];
  const A = rig(c, 'tesla', hands, 640, 92);
  c.frame({ w: 600, h: 370, y: 388 });
  const warn = Math.round(c.d(52, 36)), sp = c.d(1.4, 2.8);
  function* charge(n: number): Script {
    const th = hover(c, (id) => home[id], 0.1);
    A.h = hands.map((p): P => [p[0], p[1]]);
    c.go(feed(c, 0, () => [c.m('artemis').x, c.m('artemis').y], n)); c.go(feed(c, 3, () => [c.m('apollo').x, c.m('apollo').y], n));
    yield* c.over(n + 16, (u) => { c.m('artemis').heat = c.m('apollo').heat = u; });
    th.done = true; c.ring(c.m('artemis').x, c.m('artemis').y, 90, 'cyan'); c.ring(c.m('apollo').x, c.m('apollo').y, 90, 'cyan');
  }
  /* a charged dash sheds sparks that wander off the lane, up and down */
  const shed = (id: Eye, horizontal: boolean) => (x: number, y: number, i: number): void => {
    const b = rect(c);
    if (i % 3 !== 1 || x < b.l || x > b.r || y < b.t || y > b.b) return;
    const s = i % 2 ? 1 : -1;
    c.hz({ k: 'orb', skin: 'spark', tone: 'cyan', own: id, x, y, vx: horizontal ? 0 : s * sp, vy: horizontal ? s * sp : 0, r: 7, warn: 16, on: 240 });
  };
  const sweep = (id: Eye, from: number, y: number): Script => dash(c, id, BOX.x - from * 440, y, BOX.x + from * 346, y, warn, { shed: shed(id, true) });
  const drop = (id: Eye, x: number): Script => dash(c, id, x, 84, x, rect(c).b + 36, warn, { shed: shed(id, false) });
  /* a sphere of the same current, to keep the rest honest */
  function* sphere(): Script {
    const x = c.p.x, y = c.p.y, i = x < BOX.x ? 1 : 2, r = c.m('ares').arms[i];
    const h = c.hz({ k: 'blast', skin: 'tesla', tone: 'cyan', own: 'ares', x, y, r: c.d(76, 96), warn: warn + 8, on: 10, off: 12 });
    yield* wind(c, A, i, Math.atan2(y - r.y, x - r.x), warn + 6);
    if (!h.dead) { snap(c, A, i, 'ares/tesla', 1.6); c.shake(0.3); c.warp(x, y, 160, 18); }
  }
  /* small: one eye, one line, sparks */
  yield* charge(30);
  const y1 = clamp(c.p.y, BOX.y - 100, BOX.y + 120), first = c.r.sign();
  c.go(sweep('artemis', first, y1));
  yield warn + 50;
  c.go(sphere()); yield Math.round(c.d(70, 56));
  c.go(sweep('apollo', -first, clamp(c.p.y, BOX.y - 100, BOX.y + 120)));
  yield warn + 60;
  /* full: both, one beat apart, from opposite sides */
  yield* charge(30);
  c.go(sweep('artemis', 1, BOX.y - 70)); yield 26;
  if (c.lv) c.go(sphere());
  c.go(sweep('apollo', -1, BOX.y + 90)); yield warn + 40;
  c.go(sphere()); yield Math.round(c.d(76, 60));
  /* twist: they come down instead */
  yield* charge(30);
  for (let k = 0; k < c.by(3, 4, 4); k++) {
    const id: Eye = k % 2 ? 'apollo' : 'artemis';
    c.go(drop(id, clamp(c.p.x + (k < 2 ? 0 : c.r.range(-60, 60)), BOX.x - 250, BOX.x + 250)));
    if (c.lv && k % 2) c.go(sphere());
    yield Math.round(c.d(54, 40));
  }
  yield warn + 20;
  c.go(sphere()); yield warn + 30;
  /* drained: both stall on the glass, his hands hang */
  c.frame({}); slump(c, A);
  c.m('artemis').heat = c.m('apollo').heat = 0;
  hover(c, (id) => [BOX.x + (id === 'artemis' ? -1 : 1) * 290, BOX.y + 40], 0.05);
  c.pose(c.m('artemis'), 'open'); c.pose(c.m('apollo'), 'open');
  yield 120;
});

/* ---------------------------------------------------------------- duo.furnace: walls of fire -------- */

const furnace = def({ id: 'duo.furnace', name: 'Plasma Chase', who: ['ares', 'artemis', 'apollo'], cue: 'dash', tone: 'red', rest: 70, ref: 'wotm AresAndTwins/PlasmaChaseSequence.cs' }, function* (c) {
  const warn = Math.round(c.d(52, 36)), JW = 46, top = 132, halfEnd = c.d(150, 112);
  let mid = BOX.x, half = 350;
  const A = rig(c, 'plasma', [[mid - half, top], [470, 110], [810, 110], [mid + half, top]], 640, 80);
  c.frame({ w: 600, h: 370, y: 388 });
  const eyes = hover(c, (id) => [id === 'artemis' ? 190 : 1090, 120], 0.07);
  yield 24;
  /* the two back hands light and hang their flames over the edges of the box (stop cleanly at box bottom, above HUD) */
  const jets = [-1, 1].map((s) => c.hz({ k: 'beam', skin: 'fire', own: 'ares', x: mid + s * half, y: top + 30, a: PI / 2, len: 416, w: JW, warn, on: 1e6, off: 0, driven: true }));
  c.m('ares').arms[0].ta = c.m('ares').arms[3].ta = PI / 2;
  c.sfx('ares/inhale');
  c.go((function* (): Script {
    for (let i = 0; ; i++) {
      jets.forEach((h, k) => { const s = k ? 1 : -1, x = mid + s * half; h.x = x; A.h[k * 3] = [x, top - 26]; });
      if (i > warn && i % 14 === 0) c.sfx('twins/flame', 0.25);
      yield;
    }
  })());
  yield warn; eyes.done = true;
  c.sfx('beam/start'); c.shake(0.5);
  c.go(c.over(200, (u) => { half = lerp(350, halfEnd + 40, io(u)); }));
  /* a dash through two rings: in at one side of the room, out of the other */
  let from = c.r.sign();
  function* through(id: Eye, side: number, y: number): Script {
    const m = c.m(id), x0 = BOX.x + side * 500, x1 = BOX.x - side * 500;
    yield* c.over(14, (u) => { fly(c, m, x0, y, 0.2); m.alpha = 1 - u; });
    m.x = x0; m.y = y; m.vx = m.vy = 0; m.a = side > 0 ? PI : 0;
    /* a ring shows only when it is about to be used: 20 ticks before the eye leaves one, or reaches the other */
    c.go((function* () { yield warn - 20; portal(c, x0, y, 10, 24, id); yield 16; portal(c, x1, y, 10, 20, id); })());
    /* hardest only: the plasma cannon marks your seat as the lane lights, so you leave both */
    if (c.s.hard > 0.5) c.go((function* () {
      yield 20;
      const px = c.p.x, py = c.p.y, h = c.hz({ k: 'blast', skin: 'plasma', own: 'ares', x: px, y: py, r: c.s.hard > 0.7 ? 76 : 56, warn: warn - 4, on: 14, off: 10 });
      yield h.warn;
      if (!h.dead) { c.sfx('ares/plasma-burst', 0.6); c.burst(px, py, 12, 'plasma'); }
    })());
    const veil = c.go((function* (): Script { for (;;) { m.alpha = clamp((500 - Math.abs(m.x - BOX.x) - 40) / 90, 0, 1); yield; } })());
    yield* dash(c, id, x0, y, x1, y, warn, { n: 16, w: 60 });
    veil.done = true;
    c.sfx('portal/pass'); c.burst(x1, y, 14, 'spark');
    m.x = x1; m.y = -200; m.alpha = 1; m.vx = m.vy = 0;
  }
  const row = (): number => clamp(c.p.y, BOX.y - 120, BOX.y + 140);
  /* small */
  for (let k = 0; k < 2; k++) { c.go(through(k ? 'apollo' : 'artemis', from, row())); from = -from; yield Math.round(c.d(96, 80)); }
  /* full: the walls close further, the eyes come in pairs */
  c.go(c.over(90, (u) => { half = lerp(halfEnd + 40, halfEnd, io(u)); }));
  c.sfx('ares/grab'); c.shake(0.35);
  for (let k = 0; k < 3; k++) {
    const y = row(), dy = c.lv ? 100 : 140, y2 = y > BOX.y + 10 ? y - dy : y + dy;
    c.go(through('artemis', from, y)); yield c.lv ? 12 : 30;
    c.go(through('apollo', -from, y2)); from = -from;
    yield Math.round(c.d(96, 78));
  }
  /* twist: the corridor itself walks, and the dashes keep coming */
  const s = c.r.sign();
  c.frame({ w: 600, h: 370, y: 388, a: 0 });
  c.go((function* (): Script { for (let i = 1; i <= 250; i++) { mid = BOX.x + s * Math.sin(i / 250 * TAU) * 130; yield; } })());
  c.sfx('ares/reverse'); c.sfx('ares/laugh'); c.pose(c.m('ares'), 'laugh');
  for (let k = 0; k < 3; k++) { const y = row();
    c.go(through(k % 2 ? 'apollo' : 'artemis', from, y));
    if (c.lv) c.go((function* () { yield 16; yield* through(k % 2 ? 'artemis' : 'apollo', -from, y > BOX.y + 10 ? y - 96 : y + 96); })());
    from = -from; yield Math.round(c.d(80, 58)) + (c.lv ? 30 : 0); }
  yield 30;
  /* the fuel is gone */
  for (const h of jets) { h.on = h.t - h.warn; h.off = 16; }
  c.sfx('beam/end'); slump(c, A);
  c.m('artemis').x = 190; c.m('apollo').x = 1090; c.m('artemis').y = c.m('apollo').y = -120;
  hover(c, (id) => [BOX.x + (id === 'artemis' ? -1 : 1) * 290, BOX.y + 50], 0.06);
  c.pose(c.m('artemis'), 'open'); c.pose(c.m('apollo'), 'open');
  yield 130;
});

/* ---------------------------------------------------------------- duo.portals: thread the air ------- */

const portals = def({ id: 'duo.portals', name: 'Exoelectric Portal Dashes', who: ['thanatos', 'artemis', 'apollo'], cue: 'gap', tone: 'violet', rest: 70, ref: 'wotm HadesAndTwins/ExoelectricPortalDashes.cs' }, function* (c) {
  const w = new Worm(c), m = w.m, warn = Math.round(c.d(54, 38)), v = c.d(31, 37), apollo = c.m('apollo');
  /* first meeting: the train has left a lane before the next one lights. Wounded on, the next lights over its tail */
  const beat = Math.ceil(3150 / v) + (c.s.hard > 0.5 ? 10 : warn);
  c.frame({ w: 600, h: 370, y: 388 });
  /* high in the corners, clear of the plates: 170 px or more from every ring this attack opens */
  const post: Record<Eye, P> = { artemis: [330, 86], apollo: [1080, 90] };
  const head = w.drive(v, true, (q) => {
    m.tz = m.z = 0; m.jaw = 1; m.touch = true;
    c.sfx('portal/pass'); c.sfx('thanatos/dash', 0.8); c.shake(0.4, q.a); c.warp(q.x, q.y, 150, 16); c.burst(q.x, q.y, 16, 'spark', q.a);
  });
  /* a ring swallows an eye at its rim: nothing is left to draw under the disc */
  let ring: P = [VOID, VOID];
  const veil = c.go((function* (): Script { for (;;) { apollo.alpha = clamp((Math.hypot(apollo.x - ring[0], apollo.y - ring[1]) - 40) / 90, 0, 1); yield; } })());
  /* leave upward */
  m.touch = false;
  yield* c.over(34, (u) => { m.tz = 1.4; w.go(lerp(640, 520, u), 110 - 330 * u * u); });
  w.jump(VOID, VOID, 0); w.plates(4, 2);
  /* the trick, shown whole: Apollo dives into one ring, and HE comes out of the other */
  const eyes = hover(c, (id) => post[id], 0.09);
  yield 12;
  /* the dive is on Apollo's own side, inboard of their post; the head comes out on the far one */
  const s = 1, ix = BOX.x + 300, ox = BOX.x - 436, ya = clamp(c.p.y, BOX.y - 100, BOX.y + 120);
  portal(c, ix, 140, 30, 60); portal(c, ox, ya, 30, warn + 110, 'thanatos');
  portal(c, ox + (s > 0 ? 872 : -872), ya, 30, warn + 110, 'thanatos');
  lane(c, ox, ya, s > 0 ? 0 : PI, 872, 70, warn + 24, 16);
  eyes.done = true;
  c.go((function* () { for (;;) { fly(c, c.m('artemis'), ...post.artemis, 0.08); yield; } })());
  ring = [ix, 140];
  yield* c.over(34, () => fly(c, apollo, ix, 140, 0.13, Math.atan2(140 - apollo.y, ix - apollo.x)));
  c.sfx('portal/pass'); c.burst(ix, 140, 24, 'spark', 0, 'green'); c.warp(ix, 140, 180, 20);
  veil.done = true; apollo.alpha = 0; apollo.x = -300; apollo.y = -300; apollo.vx = apollo.vy = 0;
  yield warn - 10;
  w.hide(ox, ya, s > 0 ? 0 : PI);
  head.route.push({ x: ox, y: ya, a: s > 0 ? 0 : PI, d: 872 });
  yield Math.ceil(3150 / v);
  apollo.x = post.apollo[0]; apollo.y = -100;
  c.go(c.over(30, (u) => { apollo.alpha = u; }));
  const eyes2 = c.go((function* () { for (;;) { fly(c, apollo, ...post.apollo, 0.07); yield; } })());
  /* one thread: ring, lane, then the head out of it */
  function* cross(x: number, y: number, a: number, len: number): Script {
    portal(c, x, y, 30, warn + 90, 'thanatos');
    portal(c, x + Math.cos(a) * len, y + Math.sin(a) * len, 30, warn + 90, 'thanatos');
    lane(c, x, y, a, len, 70, warn, 16);
    yield warn - 1;
    head.route.push({ x, y, a, d: len });
  }
  const shot = function* (id: Eye): Script {
    const e = c.m(id), a = c.aim(e.x, e.y);
    lane(c, e.x, e.y, a, 640, 4, 34, 0, id);
    yield* c.over(34, (u) => { e.lens = u; });
    e.lens = 0; c.sfx(id === 'artemis' ? 'twins/laser' : 'twins/plasma');
    for (const o of c.lv ? [-0.2, 0, 0.2] : [0]) c.hz({ k: 'orb', skin: id === 'artemis' ? 'laser' : 'plasma', own: id, x: e.x, y: e.y, vx: Math.cos(a + o) * 6.5, vy: Math.sin(a + o) * 6.5, r: 7 });
  };
  const level = (side: number): Script => { const y = clamp(c.p.y, BOX.y - 110, BOX.y + 130); return cross(BOX.x + side * 436, y, side > 0 ? PI : 0, 872); };
  const plumb = (down: boolean): Script => { const x = clamp(c.p.x, BOX.x - 220, BOX.x + 220); return cross(x, down ? 108 : 626, down ? PI / 2 : -PI / 2, 518); };
  /* level and upright strictly take turns (the trick was level), so the way off a new lane runs along the old train, never into it */
  c.go(plumb(true)); yield beat;
  c.go(shot('artemis')); c.go(level(-s)); yield beat;
  c.go(shot('apollo')); c.go(plumb(false)); yield beat;
  /* twist: slants, steep first */
  {
    const side = c.r.sign(), px = clamp(c.p.x, BOX.x - 130, BOX.x + 130), py = clamp(c.p.y, BOX.y - 60, BOX.y + 90);
    const a = PI / 2 + side * 0.34, d = 260 / Math.abs(Math.sin(a));
    c.go(shot('artemis'));
    c.go(cross(px - Math.cos(a) * d, clamp(py - Math.sin(a) * d, 90, 626), a, d * 2));
    yield beat;
  }
  yield 90;
  /* stuck: his head sags out of a ring into the room, open to the blade */
  const sy = BOX.y - 20, rx = BOX.x - 436;
  portal(c, rx, sy, 30, 200, 'thanatos'); lane(c, rx, sy, 0, 260, 70, warn);
  yield warn;
  head.stop(); w.hide(rx, sy, 0); m.touch = false; m.jaw = 0; w.plates(2, 0); c.pose(m, 'stunned'); c.sfx('thanatos/vent'); c.sfx('thanatos/slam');
  eyes2.done = true;
  hover(c, (id) => [BOX.x + (id === 'artemis' ? 130 : 296), BOX.y + (id === 'artemis' ? -200 : 60)], 0.05);
  c.pose(c.m('artemis'), 'open'); c.pose(apollo, 'open');
  yield* c.over(110, (u) => { const e = 1 - (1 - Math.min(1, u * 3)) ** 3; w.go(rx + 200 * e, sy + Math.sin(u * 14) * 5); if (c.r() < 0.06) c.burst(m.x, m.y, 6, 'smoke'); });
  w.halt();
});

/* ---------------------------------------------------------------- duo.holo: which pair is real ------ */

const holo = def({ id: 'duo.holo', name: 'Holographic Rush', who: ['thanatos', 'artemis', 'apollo'], cue: 'dash', tone: 'white', rest: 70, ref: 'wotm HadesAndTwins/HolographicRush.cs' }, function* (c) {
  const w = new Worm(c), m = w.m, RX = 430, RY = 250, art = c.m('artemis'), apo = c.m('apollo');
  c.frame({ w: 520, h: 350, y: 376, shape: 'OCT', ticks: 30 });
  const lock = Math.round(c.d(66, 48));
  const beat = (n: number): number => Math.round(c.s.hard > 0.7 ? n * 0.8 : n);
  /* the worm circles far behind, a slow wheel in the dark, and seeds the floor */
  let th = -PI / 2;
  yield* w.form(spiral(BOX.x, BOX.y, 300, th, 1), 40, 0);
  m.touch = false; m.tz = 1.1;
  const wheel = c.go((function* (): Script { for (;;) { th += 0.011; m.tz = 1.1; m.touch = false; w.set(spiral(BOX.x, BOX.y, 300, th, 1), th + PI / 2); yield; } })());
  /** a decoy: a hologram of one twin (len: 0 Artemis, 1 Apollo), looking where the real one would */
  const ghost = (x: number, y: number, a: number, i: number): Hz => c.hz({ k: 'orb', skin: 'holo', tone: 'cyan', own: '', x, y, a, len: i, r: 34, batted: true, driven: true, on: 1e6 });
  let base = c.r.range(0, TAU), turn = c.r.sign();
  function* round(n: number, real: number[]): Script {
    base += turn * 0.39;
    const px = c.p.x, py = c.p.y, ghosts: Hz[] = [], fakes: Hz[] = [], rows: { at: P[]; to: P[]; a: number[] }[] = [];
    for (let k = 0; k < 4; k++) {
      const q = base + k * PI / 4, at: P[] = [q, q + PI].map((t): P => [BOX.x + Math.cos(t) * RX, clamp(BOX.y + Math.sin(t) * RY, 90, 622)]);
      const a = at.map(([x, y]) => Math.atan2(py - y, px - x)), to = at.map(([x, y], i) => exit(c, x, y, a[i]));
      rows.push({ at, to, a });
    }
    c.sfx('holo/in'); c.flash(0.12, 'white');
    for (let k = 0; k < 4; k++) if (!real.includes(k)) rows[k].at.forEach(([x, y], i) => {
      ghosts.push(ghost(x, y, rows[k].a[i], i)); c.ring(x, y, 70, 'cyan');
      fakes.push(lane(c, x, y, rows[k].a[i], Math.hypot(rows[k].to[i][0] - x, rows[k].to[i][1] - y), 56, lock + 14, 0, 'apollo', 'cyan'));
    });
    /* the real pair takes its posts and glints; its lanes are the ones that will burn */
    real.forEach((k, j) => {
      const R = rows[k];
      [art, apo].forEach((e, i) => {
        if (real.length > 1 && i !== j) return;
        const id = e.id as Eye, [x0, y0] = R.at[i], [x1, y1] = R.to[i];
        e.x = x0; e.y = y0; e.vx = e.vy = 0; e.a = R.a[i];
        c.go(c.over(10, (u) => { e.alpha = u; }));
        c.go((function* () { yield 8; yield* glint(c, id); })());
        const nx = -Math.sin(R.a[i]), ny = Math.cos(R.a[i]), sp = c.d(1.2, 2.8);
        c.go(dash(c, id, x0, y0, x1, y1, lock + j * 26, { n: 16, w: 56, shed: (x, y, t) => {
          const b = rect(c);
          if (!c.lv || t % 3 !== 1 || x < b.l || x > b.r || y < b.t || y > b.b) return;
          for (const way of [-1, 1]) c.hz({ k: 'orb', skin: 'spark', own: id, x, y, vx: nx * sp * way, vy: ny * sp * way, r: 7, warn: 14, on: 200 });
        } }));
      });
    });
    /* the seeded floor, never on the lanes' crossing */
    if (n) for (let i = 0; i < n; i++) {
      const b = rect(c), t = base + PI / 8 + i * TAU / n;
      c.go((function* () { yield 14 + i * 8; mine(c, clamp(px + Math.cos(t) * 150, b.l + 40, b.r - 40), clamp(py + Math.sin(t) * 130, b.t + 40, b.b - 40), c.d(42, 54), lock); })());
    }
    for (let i = 0; i < lock - 16; i++) { ghosts.forEach((h, k) => { h.x += Math.sin(i / 3 + k) * 0.7; }); yield; }
    c.sfx('holo/break');
    for (const h of ghosts) { h.dead = true; c.burst(h.x, h.y, 22, 'pixel', 0, 'cyan'); }
    for (const h of fakes) h.dead = true;
  }
  const others = (): number[] => c.r.shuffle([0, 1, 2, 3]);
  yield* round(0, [others()[0]]); yield beat(66);
  yield* round(2, [others()[0]]); yield beat(58);
  turn = -turn;
  /* hardest: the second pair turns real two rounds early */
  const real = (): number[] => others().slice(0, c.s.hard > 0.7 ? 2 : 1);
  yield* round(2, real()); yield beat(52);
  yield* round(3, real()); yield beat(52);
  /* twist: one real eye in each of two pairs, a beat apart */
  c.sfx('thanatos/roar', 0.5);
  const d = others();
  yield* round(2, [d[0], d[1]]); yield beat(76);
  const e = others();
  yield* round(3, [e[0], e[1]]); yield beat(80);
  /* the worm surfaces along the roof, open; the eyes hang on the glass */
  wheel.done = true;
  c.frame({});
  yield* w.form(line(820, rect(c).t + 6, 0), 46, 0);
  m.touch = false; w.plates(2, 0); c.pose(m, 'stunned'); c.sfx('thanatos/vent');
  art.alpha = apo.alpha = 1;
  hover(c, (id) => [BOX.x + (id === 'artemis' ? -1 : 1) * 296, BOX.y + 70], 0.06);
  c.pose(art, 'open'); c.pose(apo, 'open');
  yield 110;
});

/* ---------------------------------------------------------------- trio.flurry ----------------------- */

const flurry = def({ id: 'trio.flurry', name: 'Exo Flurry', who: ['thanatos', 'ares', 'artemis', 'apollo'], cue: 'bat', tone: 'red', rest: 70, ref: 'wotm Mayhem/ExoFlurry.cs' }, function* (c) {
  const w = new Worm(c), m = w.m, warn = Math.round(c.d(54, 38)), art = c.m('artemis'), apo = c.m('apollo'), ares = c.m('ares');
  const hands: P[] = [[330, 110], [500, 140], [780, 140], [950, 110]];
  const A = rig(c, 'gauss', hands, 640, 84);
  c.frame({ w: 560, h: 370, y: 388 });
  let spin = c.r.range(0, TAU), om = 0.012, way = c.r.sign();
  const at = (id: Eye): P => { const q = spin + (id === 'apollo' ? PI : 0); return [BOX.x + Math.cos(q) * 420, clamp(BOX.y + Math.sin(q) * 250, 90, 622)]; };
  const hold = { artemis: false, apollo: false };
  c.go((function* (): Script {
    for (;;) { spin += om * way; for (const id of ['artemis', 'apollo'] as Eye[]) if (!hold[id]) { const e = c.m(id); fly(c, e, ...at(id), 0.14); if (om > 0.03) c.burst(e.x - e.vx * 2, e.y - e.vy * 2, 1, 'spark', 0, eyeTone(id)); } yield; }
  })());
  /* he waits off the left edge, head at the glass */
  yield* w.form(line(230, BOX.y, 0), 50, 0);
  w.plates(3, 1); c.sfx('thanatos/vent');
  function* lunge(id: Eye): Script {
    hold[id] = true;
    const e = c.m(id), a = c.aim(e.x, e.y), [x1, y1] = exit(c, e.x, e.y, a);
    yield* dash(c, id, e.x, e.y, x1, y1, warn, { n: 16 });
    yield 26; hold[id] = false;
  }
  function* twins(k: number): Script {
    yield* c.over(40, (u) => { om = lerp(0.012, 0.055, u); });
    c.sfx('twins/brake'); om = 0.004;
    for (let i = 0; i < k; i++) { c.go(lunge(i % 2 ? 'apollo' : 'artemis')); yield Math.round(c.d(38, 26)); }
    yield warn + 36; om = 0.012; way = -way;
  }
  /* his ray: it walks through the room from the left; go where it has been */
  function* ray(a0: number, a1: number, n: number): Script {
    m.jaw = 1; c.pose(m, 'fire'); c.sfx('beam/charge');
    const x = m.x + 40, y = m.y;
    const h = c.hz({ k: 'beam', skin: 'deathray', tone: 'red', own: 'thanatos', x, y, a: a0, len: 900, w: c.d(34, 46), warn: warn + 8, on: n, off: 14, driven: true });
    lane(c, x, y, a1, 900, 3, warn + 8);
    yield* c.over(warn + 7, (u, i) => { if (i % 10 === 1) c.ring(x, y, 120 * (1 - u) + 30); m.heat = u; });
    yield; c.sfx('beam/start'); c.shake(0.6); c.warp(x, y, 220, 20);
    yield* c.over(n, (u, i) => { h.a = lerp(a0, a1, io(u)); w.set(line(230, BOX.y, h.a * 0.6), h.a * 0.6); if (i % 9 === 0) c.shake(0.1); });
    w.halt(); m.jaw = 0; m.heat = 0; c.sfx('beam/end');
  }
  /* one warhead; whoever it is nearest gets it back */
  function* nuke(): Script {
    const i = c.p.x < BOX.x ? 2 : 1, r = ares.arms[i];
    A.h[i] = [r.x, 130];
    yield* wind(c, A, i, c.aim(r.x, r.y), 34, 40);
    const [x, y] = snap(c, A, i, 'ares/gauss', 2), a = c.aim(x, y), sp = c.d(2.1, 2.9);
    const h = c.hz({ k: 'orb', skin: 'nuke', tone: 'gold', own: 'ares', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 19, turn: 0.035, home: 999, warn: 26, bat: true, cull: 500 });
    c.sfx('nuke/fly');
    const ring = c.hz({ k: 'ring', skin: 'light', tone: 'gold', own: 'ares', x, y, r: 160, w: 2, warn: 1e9, driven: true });
    const fuse = Math.round(c.d(196, 160));
    for (let t = 0; t < fuse && !h.batted && !h.dead; t++) {
      /* it goes home to the nearest machine */
      let bd = 1e9;
      for (const id of ['ares', 'artemis', 'apollo', 'thanatos'] as MechId[]) { const o = c.m(id), d = Math.hypot(o.x - h.x, o.y - h.y); if (o.alive && d < bd) { bd = d; h.own = id; } }
      ring.x = h.x; ring.y = h.y; ring.r = lerp(160, h.r + 8, t / fuse);
      if (t % Math.max(6, Math.round(28 * (1 - t / fuse))) === 0) c.sfx('nuke/beep', 0.4);
      yield;
    }
    ring.dead = true;
    if (h.batted || h.dead) return;
    h.turn = 0; h.vx = h.vy = 0; h.bat = false;
    const W = Math.round(c.d(64, 48)), blast = c.hz({ k: 'blast', skin: 'nuke', tone: 'gold', own: 'ares', x: h.x, y: h.y, r: c.d(130, 160), warn: W, on: 9, off: 18 });
    c.sfx('nuke/lock');
    yield W;
    h.dead = true;
    c.sfx('nuke/boom'); c.shake(0.8); c.flash(0.5, 'gold'); c.warp(blast.x, blast.y, 340, 30); c.ring(blast.x, blast.y, blast.r * 2, 'gold'); c.burst(blast.x, blast.y, 40, 'boom');
  }
  /* small: the eyes wind up and lunge; he only watches */
  yield* twins(2);
  /* full: his turn; Ares lobs while it walks */
  yield* c.join(c.go(ray(-0.52 * way, 0.52 * way, Math.round(c.d(116, 100)))), c.go((function* () { yield warn + 20; yield* nuke(); })()));
  A.h = hands.map((p): P => [p[0], p[1]]);
  yield* twins(2);
  /* twist: the ray stands still as a wall and the eyes hunt on either side of it */
  const wall = c.go(ray(c.p.y > BOX.y ? -0.3 : 0.3, 0, 150));
  yield warn + 40;
  c.go(nuke());
  yield* twins(c.by(2, 3, 3));
  yield* c.join(wall);
  /* everyone is out of breath, in reach */
  w.plates(2, 0); c.pose(m, 'stunned'); c.sfx('thanatos/vent'); slump(c, A);
  hold.artemis = hold.apollo = true;
  hover(c, (id) => [BOX.x + (id === 'artemis' ? -200 : 200), BOX.y + 190], 0.05);
  yield* c.over(40, (u) => { w.set(line(230 + 170 * io(u), BOX.y, 0), 0); });
  w.halt(); m.touch = false;
  c.pose(art, 'open'); c.pose(apo, 'open');
  yield 30;
});

/* ---------------------------------------------------------------- trio.stage: he turns the room ----- */

const stage = def({ id: 'trio.stage', name: 'The Turning Stage', who: ['ares', 'thanatos', 'artemis', 'apollo'], cue: 'move', tone: 'violet', rest: 70, ref: 'own' }, function* (c) {
  const w = new Worm(c), m = w.m, fb = c.s.fb, warn = Math.round(c.d(54, 38)), art = c.m('artemis'), apo = c.m('apollo');
  const A = rig(c, 'none', [[300, 130], [360, 370], [920, 370], [980, 130]], 640, 76);
  const BY = 372;
  c.frame({ w: 420, h: 340, y: BY });
  const beat = (n: number): number => Math.round(c.s.hard > 0.7 ? n * 0.8 : n);
  /* the front hands take the box by its sides and do not let go: where the box goes, they go */
  let grip = false, ang = 0;
  c.go((function* (): Script {
    for (;;) {
      if (grip) {
        const ux = Math.cos(fb.ang), uy = Math.sin(fb.ang), r = fb.w / 2 + 24;
        /* the hands never trade places: the one on the left stays on the left side of the turn */
        A.h[1] = [fb.cx - ux * r, fb.cy - uy * r]; A.h[2] = [fb.cx + ux * r, fb.cy + uy * r];
        c.m('ares').arms[1].ta = fb.ang; c.m('ares').arms[2].ta = fb.ang + PI;
      }
      yield;
    }
  })());
  hover(c, (id) => [id === 'artemis' ? 190 : 1090, 190], 0.07);
  m.touch = false; m.tz = 1.5;
  yield 20;
  A.h[1] = [BOX.x - 234, BY]; A.h[2] = [BOX.x + 234, BY];
  yield 20; grip = true; c.sfx('ares/grab'); c.shake(0.5); c.burst(BOX.x - 210, BY, 14, 'spark'); c.burst(BOX.x + 210, BY, 14, 'spark');
  function* turn(to: number, n: number): Script {
    const from = ang; ang = to;
    c.sfx('twins/box'); c.sfx('ares/grab', 0.6); c.shake(0.25);
    yield* c.over(n, (u) => { c.frame({ w: 420, h: 340, y: BY, a: lerp(from, to, io(u)), k: 0.3 }); });
  }
  /* he combs from the back of the hangar: every other link opens and drops a line; `side` = he has moved to a side wall */
  const turnDir = c.r.sign(), wSide = c.r.sign(), rShift = c.r.sign();
  function* comb(side: boolean): Script {
    const b = rect(c);
    for (const q of m.segs) {
      if (q.want < 1 || (side ? q.y < b.t - 20 || q.y > b.b + 20 : q.x < b.l - 70 || q.x > b.r + 70)) continue;
      c.hz({ k: 'beam', skin: 'laser', tone: 'violet', own: 'thanatos', x: q.x, y: q.y, a: side ? (wSide < 0 ? 0 : PI) : PI / 2, len: side ? 900 : 560, w: c.d(20, 76), warn, on: 14, off: 8 });
    }
    if (c.lv || c.s.hard > 0.5) c.go(fan(side ? (wSide < 0 ? 'apollo' : 'artemis') : (c.r() < 0.5 ? 'artemis' : 'apollo')));
    /* hardest only: it also marks your gap, so you take the next one before the lines light */
    if (c.s.hard > 0.5) mine(c, c.p.x, c.p.y, c.s.hard > 0.7 ? 86 : 58, warn + 4);
    yield warn; c.sfx('thanatos/laser'); c.shake(0.2);
  }
  function* fan(id: Eye): Script {
    const e = c.m(id), a = c.aim(e.x, e.y);
    lane(c, e.x, e.y, a, 640, 4, warn, 0, id);
    yield warn;
    c.sfx(id === 'artemis' ? 'twins/laser' : 'twins/plasma');
    for (const o of [-0.16, 0, 0.16]) c.hz({ k: 'orb', skin: id === 'artemis' ? 'laser' : 'plasma', own: id, x: e.x, y: e.y, vx: Math.cos(a + o) * c.d(5, 8), vy: Math.sin(a + o) * c.d(5, 8), r: 7 });
  }
  const FAR = 0.55, roof = (shift: number): Pose => line(1060 + shift, 118, 0), wallA = wSide < 0 ? PI / 2 : -PI / 2;
  const wall = (shift: number): Pose => wSide < 0 ? line(128, 600 + shift, PI / 2) : line(1152, 120 - shift, -PI / 2);
  yield* w.form(roof(c.r.range(-24, 24)), 40, 0, FAR);
  m.dark = 0.15;
  c.go((function* () { yield 1; w.plates(2, c.r.int(2)); c.sfx('thanatos/vent'); })());
  /* small: a comb, then another half a tooth along */
  for (let k = 0; k < 2; k++) {
    yield* c.over(14, (u) => { w.set(roof(rShift * (k - 1 + u) * 62 * (k ? 1 : 0)), 0); });
    w.halt();
    c.go(comb(false));
    yield beat(c.d(64, 50));
  }
  /* full: he turns the room a quarter while the comb keeps coming */
  c.go(turn(turnDir * PI / 2, 110));
  for (let k = 0; k < 2; k++) { w.set(roof(rShift * k * 62), 0); w.halt(); c.go(comb(false)); yield beat(c.d(64, 48)); }
  yield 16;
  /* his turn is over: the eyes call colours across the tall room, while the worm slides round to a side wall */
  c.go(w.form(wall(0), 60, wallA, FAR));
  const call: Eye[] = c.r.pick([['artemis', 'apollo', 'artemis'], ['apollo', 'artemis', 'apollo'], ['artemis', 'artemis', 'apollo']] as Eye[][]);
  for (const id of call) { c.go(glint(c, id)); yield 14; }
  yield 10;
  for (const id of call) { c.go(sheet(c, id, 't', c.d(6, 9), warn)); yield beat(c.d(48, 30)); }
  yield warn + 10;
  /* twist: he swings it back the other way, and the comb comes in from the side */
  c.go(turn(0, 110)); c.sfx('ares/laugh');
  yield 20;
  for (let k = 0; k < 2; k++) { w.set(wall(rShift * k * 62), wallA); w.halt(); c.go(comb(true)); yield beat(c.d(68, 48)); }
  /* one last colour from the side, under the comb's tail */
  c.go(sheet(c, call[0], c.r() < 0.5 ? 'l' : 'r', c.d(6.4, 9), warn));
  yield warn + 70;
  /* he lets go: hands in the room, the worm laid along the roof, the eyes drooping */
  grip = false; slump(c, A); c.frame({});
  yield* w.form(line(820, BOX.y - 184, 0), 30, 0);
  m.touch = false; w.plates(2, 0); c.pose(m, 'stunned'); c.sfx('thanatos/vent');
  hover(c, (id) => [BOX.x + (id === 'artemis' ? -1 : 1) * 296, BOX.y + 80], 0.06);
  c.pose(art, 'open'); c.pose(apo, 'open');
  yield 80;
});

export const COMBOS: Attack[] = [cage, turbo, supercharge, furnace, portals, holo, flurry, stage];
