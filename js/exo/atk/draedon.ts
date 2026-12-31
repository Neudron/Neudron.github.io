/* Draedon, from his chair. Lane B5. He has no weapon of his own: he measures, he proves, he throws the wrecks back.
   Every attack is one question with one answer, and ends with the chair sunk into the box: that is the punish window.
   Laser lead: Calamity Draedon / Infernum DraedonBehaviorOverride.cs:111-123, AresPrecisionBlast.cs:57 (27 ticks). */
import type { Attack, Hz, Mech, MechId, Script, Tone } from '../types.ts';
import type { Ctx } from '../sim.ts';
import { scaleOf } from '../mech.ts';

const PI = Math.PI, TAU = PI * 2;
/** where he works from, and where the chair sinks to when a question is over */
export const SEAT: [number, number] = [640, 112], LOW: [number, number] = [640, 262];
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const smooth = (u: number): number => u * u * (3 - 2 * u);
const chair = (c: Ctx): Mech => c.m('draedon');
const box = (c: Ctx) => { const R = c.s.rect; return { l: R.AX, t: R.AY, r: R.AX + R.AW, b: R.AY + R.AH, cx: R.AX + R.AW / 2, cy: R.AY + R.AH / 2, w: R.AW, h: R.AH }; };

export function* glide(c: Ctx, x: number, y: number, n: number): Script {
  const d = chair(c), x0 = d.x, y0 = d.y;
  yield* c.over(n, (u) => { d.x = lerp(x0, x, smooth(u)); d.y = lerp(y0, y, smooth(u)); d.vx = d.vy = 0; });
}
/** to the desk: armoured while he writes */
function* work(c: Ctx): Script {
  const d = chair(c);
  d.soft = 0.2; d.heat = 0; c.pose(d, 'type');
  yield* glide(c, SEAT[0], SEAT[1], 32);
}
/** the answer was found: the chair sinks into the box and stays there, open */
function* concede(c: Ctx): Script {
  const d = chair(c);
  c.pose(d, 'idle'); c.sfx('ares/vent', 0.5);
  yield* glide(c, LOW[0], LOW[1], 34);
  d.soft = 1; c.burst(d.x, d.y + 34, 14, 'smoke', PI / 2, 'white'); c.ring(d.x, d.y, 70, 'violet');
}
/** a line that only shows: kept a telegraph for as long as it lives (warn runs ahead of t) */
function guide(c: Ctx, x: number, y: number, a: number, len: number, w: number, tone: Tone = 'violet'): Hz {
  const h = c.hz({ k: 'beam', skin: 'light', tone, x, y, a, len, w, warn: 40, on: 0, own: '' });
  c.go((function* (): Script { while (!h.dead) { h.warn = h.t + (h.t >> 2) + 2; yield; } })());
  return h;
}
/** the soul's own speed, px a tick, smoothed: what he predicts from */
function watch(c: Ctx): { x: number; y: number } {
  const v = { x: 0, y: 0 };
  c.go((function* (): Script { let x = c.p.x, y = c.p.y; for (;;) { v.x += (c.p.x - x - v.x) * 0.25; v.y += (c.p.y - y - v.y) * 0.25; x = c.p.x; y = c.p.y; yield; } })());
  return v;
}

/* ---------------------------------------------------------------- callipers: the frame he draws is the place that burns */
/** four jaws close to a frame; one beat later its inside burns */
export function calliper(c: Ctx, x: number, y: number, w: number, h: number, warn: number, a = 0): void {
  const b = box(c);
  x = clamp(x, b.l + w / 2 - 24, b.r - w / 2 + 24); y = clamp(y, b.t + h / 2 - 24, b.b - h / 2 + 24);
  c.hz({ k: 'zone', skin: 'field', x, y, w, h, a, warn, on: 14, off: 12 });
  jaws(c, () => [x, y], w, h, warn, a);
  c.sfx('holo/in', 0.35);
}
/** the measuring arms alone: they close on whatever at() says, and never hurt */
export function jaws(c: Ctx, at: () => [number, number], w: number, h: number, n: number, a = 0): void {
  const arms = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([ux, uy]) => {
    const half = ux ? w / 2 : h / 2, len = (ux ? h : w) + 40;
    const nx = ux * Math.cos(a) - uy * Math.sin(a), ny = ux * Math.sin(a) + uy * Math.cos(a);
    const beam = c.hz({ k: 'beam', skin: 'light', x: -999, y: -999, a: a + (ux ? PI / 2 : 0), len, w: 4, warn: n, on: 0 });
    return { beam, nx, ny, half, len };
  });
  c.go(c.over(n, (u) => {
    const [x, y] = at(), gap = (1 - u) ** 3 * 110;
    for (const j of arms) {
      j.beam.x = x + j.nx * (j.half + gap) - Math.cos(j.beam.a) * j.len / 2;
      j.beam.y = y + j.ny * (j.half + gap) - Math.sin(j.beam.a) * j.len / 2;
    }
  }));
}
const calipers: Attack = {
  id: 'draedon.calipers', name: 'Measurement', who: ['draedon'], cue: 'move', tone: 'violet', rest: 120, ref: 'own',
  *run(c) {
    const v = watch(c), spin = c.r.sign(), p0 = c.r.int(2);
    yield* work(c);
    /* small: one frame, where you are */
    for (let i = 0; i < 3; i++) { calliper(c, c.p.x + c.r.range(-18, 18), c.p.y + c.r.range(-18, 18), 156, 156, Math.round(c.d(58, 40)), c.r.range(-0.18, 0.18)); yield Math.round(c.d(48, 34)); }
    yield 24;
    /* full: where you are, then where you are going */
    for (let i = 0; i < 8; i++) {
      const lead = i % 2 === p0 ? c.d(24, 36) : 0;
      const warn = Math.round(c.d(54, 36)), x = c.p.x + v.x * lead + c.r.range(-16, 16), y = c.p.y + v.y * lead + c.r.range(-16, 16), z = c.d(134, 178), a = c.r.range(-0.16, 0.16);
      calliper(c, x, y, z, z, warn, a);
      if (lead && c.s.hard > 0.7) calliper(c, c.p.x, c.p.y, z, z, warn + 12, -a);
      /* correcting harder: the same frame again, on the far side of the room */
      if (c.s.hard > 0.7) { const b = box(c); calliper(c, b.cx * 2 - x, b.cy * 2 - y, 150, 150, warn, a); }
      yield Math.round(c.d(32, 15));
    }
    yield 30;
    /* twist: the frames turn on their corners, and the last one is the size of a room */
    c.pose(chair(c), 'talk');
    for (let i = 0; i < 3; i++) { calliper(c, c.p.x + v.x * 20 + c.r.range(-14, 14), c.p.y + v.y * 20 + c.r.range(-14, 14), 160, 160, Math.round(c.d(54, 38)), spin * PI / 4 + c.r.range(-0.14, 0.14)); yield Math.round(c.d(36, 24)); }
    yield 26;
    const warn = Math.round(c.d(80, 58));
    calliper(c, c.p.x + c.r.range(-20, 20), c.p.y + c.r.range(-16, 16), 300, 230, warn, c.r.range(-0.1, 0.1)); c.sfx('ares/lock', 0.6);
    yield warn + 18;
    yield* concede(c);
  }
};

/* ---------------------------------------------------------------- recital: the three machines, from memory, small */
/** a machine as he remembers it: far behind the glass, half size, nothing can touch it */
function recall(c: Ctx, id: MechId, x: number, y: number, a: number, z: number): Mech {
  const m = c.m(id);
  Object.assign(m, { on: true, alive: false, touch: false, z, tz: z, alpha: 0.85, dark: 0.3, heat: 0, jaw: 0, lens: 0, pose: 'idle', poseT: 0 });
  c.put(m, x, y, a); c.sfx('holo/in', 0.8); c.burst(x, y, 20, 'pixel', -PI / 2, 'cyan'); c.ring(x, y, 110, 'cyan');
  return m;
}
function forget(c: Ctx, ...ids: MechId[]): void {
  for (const id of ids) { const m = c.m(id); if (!m.on) continue; m.on = false; c.burst(clamp(m.x, 60, 1220), m.y, 24, 'pixel', 0, 'cyan'); }
}
const recital: Attack = {
  id: 'draedon.recital', name: 'Recital', who: ['draedon'], cue: 'gap', tone: 'cyan', rest: 76, ref: 'own',
  *run(c) {
    try {
      yield* work(c);
      /* I: the vent ripple. Stand between two columns; then half a step. */
      const d0 = c.r.sign(), worm = recall(c, 'thanatos', d0 > 0 ? 1180 : 100, 150, d0 > 0 ? PI : 0, 2.6);
      c.go(c.over(300, (u) => { worm.x = (d0 > 0 ? 1180 : 100) - d0 * u * 1500; worm.y = 150 + Math.sin(u * 9) * 22; }));
      const b = box(c), warn = Math.round(c.d(58, 40)), step = Math.round(c.d(10, 7));
      const passes: [number, number][] = c.r() < 0.5 ? [[40, d0], [85, -d0]] : [[85, d0], [40, -d0]];
      for (const [off, dir] of passes) {
        const n = off > 40 ? 5 : 6;
        for (let i = 0; i < n; i++) {
          const k = dir > 0 ? i : n - 1 - i, x = b.l + off + k * 90;
          c.hz({ k: 'beam', skin: 'holo', x, y: b.t - 40, a: PI / 2, len: b.h + 80, w: c.d(20, 40), warn, on: 10, off: 8 });
          worm.segs.forEach((s, j) => { if (j % 4 === i % 4) s.want = 1 - s.want; });
          if (i % 2 === 0) c.sfx('thanatos/vent', 0.35);
          yield step;
        }
        yield Math.round(c.d(24, 20));
      }
      yield 2; forget(c, 'thanatos');
      /* II: four hands, one count */
      const spot: [number, number][] = [[372, 142], [300, 500], [980, 500], [908, 142]];
      const ares = recall(c, 'ares', 640, 150, 0, 2.4), k = scaleOf(ares);
      ares.arms.forEach((r, i) => { r.on = true; r.tx = (spot[i][0] - ares.x) / k; r.ty = (spot[i][1] - ares.y) / k; r.charge = 0; r.glow = 1; });
      yield 36;
      const wait = Math.round(c.d(50, 36)), beat = Math.round(c.d(34, 14));
      const hand = (i: number): void => {
        const r = ares.arms[i], [x, y] = spot[i], aim = c.aim(x, y), fan = c.s.hard > 0.6 ? [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6] : [-0.28, 0, 0.28];
        r.ta = aim;
        for (const d of fan) c.hz({ k: 'beam', skin: 'light', x, y, a: aim + d, len: 420, w: 8, warn: wait, on: 0 });
        c.sfx('ares/charge', 0.3);
        c.go((function* (): Script {
          yield* c.over(wait, (u) => { r.charge = u; });
          r.charge = 0; r.kick = 1; c.sfx('ares/laser', 0.6); c.burst(x, y, 6, 'muzzle', aim);
          const v = c.d(5.5, 9.5);
          const volley = (a0: number): void => { for (const d of fan) c.hz({ k: 'orb', skin: 'holo', x, y, vx: Math.cos(a0 + d) * v, vy: Math.sin(a0 + d) * v, r: 9, a: a0 + d }); };
          volley(aim);
          if (c.s.hard > 0.7) for (const o of [0.1, -0.1, 0]) { yield 8; volley(c.aim(x, y) + o); }
        })());
      };
      /* one, two, three, four: then the same count together */
      let count = 0;
      const ord = c.r.shuffle([0, 1, 2, 3]);
      for (const hands of [[ord[0]], [ord[1]], [ord[2]], [ord[3]], ord]) { c.title(String(count++ % 4 + 1), 24); hands.forEach(hand); yield beat; }
      yield wait; forget(c, 'ares');
      /* III: orange spares what moves, green spares what stands */
      const eyes = [recall(c, 'artemis', 190, 300, 0, 2), recall(c, 'apollo', 1090, 300, PI, 2)];
      yield 12;
      const V = c.d(8, 10);
      const sheet = (green: number, from: number): void => {
        const b2 = box(c), x = from < 0 ? b2.l - 16 : b2.r + 16, w = Math.round(c.d(54, 40)), m = eyes[green];
        const h = c.hz({ k: 'beam', skin: 'light', tone: green ? 'green' : 'orange', rule: green ? 'still' : 'move', x, y: b2.cy - b2.h / 2 - 10, a: PI / 2, len: b2.h + 20, w: 28, warn: w, on: Math.ceil((b2.w + 40) / V), off: 10 });
        c.sfx(green ? 'twins/glint-green' : 'twins/glint-orange');
        c.go((function* (): Script { yield* c.over(w, (u) => { m.lens = Math.sin(u * PI); }); h.vx = -from * V; })());
      };
      const gap = Math.round(c.d(58, 44)), g0 = c.r() < 0.5 ? 0 : 1, s0 = c.r.sign();
      sheet(g0, s0); yield gap; sheet(1 - g0, s0); yield gap + Math.round(c.d(36, 40));
      sheet(1 - g0, -s0); yield gap; sheet(g0, -s0);
      yield Math.round(c.d(44, 40)) + Math.ceil((box(c).w + 40) / V);
      forget(c, 'artemis', 'apollo');
      yield* concede(c);
    } finally { forget(c, 'thanatos', 'ares', 'artemis', 'apollo'); }
  }
};

/* ---------------------------------------------------------------- proof: line, mirror, rotation; only the inside is safe */
interface Figure { x: number; y: number; r: number; a: number; n: number; }
/** side k of the figure: the middle of the side, its outward normal */
const side = (f: Figure, k: number) => { const t = f.a + k * TAU / f.n; return { x: f.x + Math.cos(t) * f.r, y: f.y + Math.sin(t) * f.r, t }; };
const HALF = 430;
/** he writes one side: the pen runs along it, the line stays, and the ink burns once */
function* write(c: Ctx, f: Figure, k: number, ink: Hz[]): Script {
  const s = side(f, k), a = s.t + PI / 2, x = s.x - Math.cos(a) * HALF, y = s.y - Math.sin(a) * HALF, g = guide(c, x, y, a, 2, 6);
  const pen = c.hz({ k: 'orb', skin: 'light', x, y, r: 9, warn: 1e6, own: '' });
  ink.push(g); c.sfx('beam/start', 0.25);
  yield* c.over(10, (u) => { g.len = u * HALF * 2; pen.x = x + Math.cos(a) * g.len; pen.y = y + Math.sin(a) * g.len; });
  pen.dead = true;
  c.hz({ k: 'beam', skin: 'light', x, y, a, len: HALF * 2, w: 12, warn: Math.round(c.d(48, 36)), on: 8, off: 8 });
}
/** everything outside the figure, one half plane per side */
function solve(c: Ctx, f: Figure, warn: number): void {
  for (let k = 0; k < f.n; k++) {
    const s = side(f, k);
    c.hz({ k: 'zone', skin: 'field', x: s.x + Math.cos(s.t) * 452, y: s.y + Math.sin(s.t) * 452, w: HALF * 2 + 1400, h: 904, a: s.t + PI / 2, warn, on: 14, off: 14 });
  }
  c.sfx('ares/inhale', 0.5);
  c.go((function* (): Script { yield warn; c.sfx('nuke/boom', 0.45); c.shake(0.4); c.ring(f.x, f.y, f.r * 2.4, 'violet'); })());
}
const ORDER_OF: Record<number, number[]> = { 3: [0, 1, 2], 4: [0, 2, 1, 3], 6: [0, 3, 1, 4, 2, 5] };
const proof: Attack = {
  id: 'draedon.proof', name: 'Proof', who: ['draedon'], cue: 'hide', tone: 'violet', rest: 120, ref: 'own',
  *run(c) {
    yield* work(c);
    const place = (n: number, r: number, a: number): Figure => {
      /* the pocket is never where you already stand: one walk away, inside the box */
      const b = box(c), side = c.p.x < b.cx ? 1 : -1, walk = r + c.d(46, 90);
      return { n, r, a, x: clamp(c.p.x + side * walk, b.l + r * 1.4, b.r - r * 1.4), y: clamp(c.p.y + c.r.range(-70, 70), b.t + r * 1.3, b.b - r * 1.3) };
    };
    const beat = Math.round(c.d(19, 11)), warn = Math.round(c.d(68, 38));
    const figures: [number, number, number][] = [[4, c.d(90, 66), 0], [3, c.d(78, 56), c.r.sign() * PI / 2], [6, c.d(92, 66), 0]];
    for (let i = 0; i < figures.length; i++) {
      const [n, r, a] = figures[i], f = place(n, r, a), ink: Hz[] = [];
      for (const k of ORDER_OF[n]) { c.go(write(c, f, k, ink)); yield beat; }
      solve(c, f, warn);
      yield warn + 16;
      if (i === 2) {
        /* twist: "rotate it". The same lines turn and slide; the pocket goes with them */
        c.pose(chair(c), 'talk'); c.sfx('beam/charge', 0.4);
        const g: Figure = { ...f, a: f.a + PI / 6, x: clamp(f.x + c.r.sign() * 110, box(c).l + r * 1.4, box(c).r - r * 1.4) };
        yield* c.over(30, (u) => {
          const e = smooth(u), m: Figure = { ...f, a: lerp(f.a, g.a, e), x: lerp(f.x, g.x, e) };
          ORDER_OF[n].forEach((k, j) => { const s = side(m, k), t = s.t + PI / 2, l = ink[j]; l.a = t; l.x = s.x - Math.cos(t) * HALF; l.y = s.y - Math.sin(t) * HALF; });
        });
        solve(c, g, warn);
        yield warn + 16;
      }
      for (const l of ink) l.dead = true;
      yield 18;
    }
    yield* concede(c);
  }
};

/* ---------------------------------------------------------------- wreck: he throws what is left of them. Send it back. */
type Part = [skin: 'mine' | 'nuke' | 'lens', tone: Tone, r: number, speed: number];
const SEG: Part = ['mine', 'red', 21, 1], SHELL: Part = ['nuke', 'gold', 27, 0.9], EYE: Part = ['lens', 'orange', 22, 1.1], HULK: Part = ['nuke', 'gold', 38, 0.7];
function* toss(c: Ctx, part: Part, from: number): Script {
  const [skin, tone, r, speed] = part, b = box(c), d = chair(c);
  const x = from < 0 ? b.l - 70 : b.r + 70, y = clamp(c.p.y + c.r.range(-90, 90), b.t + 40, b.b - 30);
  /* the tractor hauls it up from below the floor */
  const held = c.hz({ k: 'orb', skin, tone, x, y: 760, r, warn: 1e6, own: '' });
  const beam = guide(c, d.x, d.y + 34, PI / 2, 10, 16, 'cyan');
  const tow = () => { beam.x = d.x; beam.y = d.y + 34; beam.a = Math.atan2(held.y - beam.y, held.x - beam.x); beam.len = Math.hypot(held.x - beam.x, held.y - beam.y); };
  c.sfx('duo/feed', 0.6); c.burst(x, 700, 12, 'ember', -PI / 2, 'orange');
  yield* c.over(30, (u) => { held.y = lerp(760, y, 1 - (1 - u) ** 3); tow(); });
  const a = c.aim(x, y), warn = Math.round(c.d(50, 36));
  c.hz({ k: 'beam', skin: 'light', tone, x, y, a, len: 760, w: r * 2, warn, on: 0 });
  c.sfx('ares/gauss-charge', 0.5);
  yield* c.over(warn, (u) => { held.x = x - Math.cos(a) * 26 * u * u; held.y = y - Math.sin(a) * 26 * u * u; tow(); });
  const v = c.d(6, 8.6) * speed;
  held.dead = true; beam.dead = true;
  const shot = c.hz({ k: 'orb', skin, tone, x: held.x, y: held.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r, a, bat: true, own: 'draedon', cull: 220 });
  c.sfx('ares/gauss', 0.7); c.shake(0.18, a); c.burst(shot.x, shot.y, 8, 'muzzle', a, tone);
  /* correcting harder: it sheds two plates that cannot be sent back */
  if (c.s.hard > 0.7) for (const k of [-0.2, 0.2]) c.hz({ k: 'orb', skin, tone, x: held.x, y: held.y, vx: Math.cos(a + k) * v, vy: Math.sin(a + k) * v, r: r * 0.55, a: a + k, cull: 220 });
  /* he does not wait to be answered: the chair is somewhere else by the time the part comes back */
  const to = d.x > 740 ? -1 : d.x < 540 ? 1 : c.r.sign();
  c.go(glide(c, clamp(d.x + to * 210, 400, 880), SEAT[1] + c.r.range(-8, 22), 24));
  /* missed: it dies on the far wall, and the wall says where first */
  let inside = false;
  while (!shot.dead && !shot.batted) {
    const q = box(c), in2 = shot.x > q.l && shot.x < q.r && shot.y > q.t && shot.y < q.b;
    if (inside && !in2) {
      shot.dead = true;
      const hx = clamp(shot.x, q.l, q.r), hy = clamp(shot.y, q.t, q.b), w = Math.round(c.d(44, 34));
      c.hz({ k: 'blast', skin: 'plasma', tone, x: hx, y: hy, r: r * c.d(3, 6), warn: w, on: 8, off: 10 });
      c.burst(hx, hy, 14, 'shard', 0, 'white'); c.sfx('mine/beep');
      yield w; c.sfx('mine/boom', 0.8); c.shake(0.3);
      if (c.s.hard > 0.7) for (let k = 0, a0 = c.aim(hx, hy); k < 14; k++) { const t = a0 + (k + 0.5) * TAU / 14; c.hz({ k: 'orb', skin: 'light', tone, x: hx, y: hy, vx: Math.cos(t) * 4.6, vy: Math.sin(t) * 4.6, r: 9 }); }
      return;
    }
    inside = inside || in2;
    yield;
  }
  if (shot.batted) { c.pose(d, 'talk'); yield 20; c.pose(d, 'type'); }
}
const wreck: Attack = {
  id: 'draedon.wreck', name: 'Salvage', who: ['draedon'], cue: 'bat', tone: 'gold', rest: 78, ref: 'own; batted warhead after WotM AresBodyEternity gauss nuke (MIT)',
  *run(c) {
    yield* work(c);
    const beat = Math.round(c.d(52, 34)), s = c.r.sign();
    /* small: one, slowly enough to think about */
    yield* toss(c, SHELL, s); yield 16;
    /* full: hand over hand */
    for (const [p, from] of [[SEG, -s], [EYE, s]] as [Part, number][]) { c.go(toss(c, p, from)); yield beat; }
    if (c.s.hard > 0.7) { for (const [p, from] of [[SEG, -s], [EYE, s], [SEG, -s], [SEG, s]] as [Part, number][]) { c.go(toss(c, p, from)); yield beat >> 1; } }
    yield 80;
    /* twist: the big one */
    if (c.s.hard > 0.7) c.go(toss(c, EYE, -s));
    yield* toss(c, HULK, s);
    yield 20;
    yield* concede(c);
  }
};

/* ---------------------------------------------------------------- laser: the old one. It looks, it locks, it fires. */
export const LEAD = 27;
function* ray(c: Ctx, track: number, w: number, sweep = 0): Script {
  const d = chair(c), x = d.x, y = d.y + 40;
  let a = c.aim(x, y);
  const eye = guide(c, x, y, a, 900, 6);
  const orb = c.hz({ k: 'orb', skin: 'deathray', x, y, r: 6, warn: 1e6, own: '' });
  c.sfx('beam/charge', 0.4);
  yield* c.over(track, (u) => {
    const to = c.aim(x, y);
    a += clamp(Math.atan2(Math.sin(to - a), Math.cos(to - a)), -0.07, 0.07);
    eye.a = a; orb.r = 6 + u * w * 0.32;
  });
  /* the lock: from here it does not look again */
  eye.dead = true; c.sfx('nuke/lock', 0.6);
  const hard = c.s.hard > 0.7, lead = hard ? 18 : LEAD;
  const on = sweep ? 84 : 14;
  c.hz({ k: 'beam', skin: 'deathray', x, y, a, len: 900, w, warn: lead, on, off: 12, va: sweep });
  /* correcting harder: the lock has two echo fans that close the standing lanes, plus a flanking cross-lock and impact sparks */
  if (hard && !sweep) for (const k of [-0.52, -0.24, 0.24, 0.52]) c.hz({ k: 'beam', skin: 'deathray', x, y, a: a + k, len: 900, w: w * 0.65, warn: lead, on, off: 10 });
  if (hard && !sweep) for (const k of [-0.38, -0.12, 0.12, 0.38]) c.hz({ k: 'beam', skin: 'deathray', x, y, a: a + k, len: 900, w: w * 0.65, warn: lead + on + 6, on, off: 10 });
  if (hard && !sweep) {
    const b = box(c), py = clamp(c.p.y, b.t + 36, b.b - 36);
    c.hz({ k: 'beam', skin: 'light', tone: 'violet', x: b.l - 40, y: py, a: 0, len: b.w + 80, w: 22, warn: lead + 4, on: 12, off: 8 });
  }
  /* a big one turns: the thin line shows where it will have got to */
  if (sweep) {
    c.hz({ k: 'beam', skin: 'light', x, y, a: a + sweep * on, len: 900, w: 6, warn: lead, on: 0 });
    if (hard) {
      c.hz({ k: 'beam', skin: 'deathray', x, y, a: a - sweep * 14, len: 900, w: w * 0.55, warn: lead + 14, on: on - 14, off: 10, va: -sweep * 0.7 });
      c.go((function* (): Script {
        const b = box(c);
        yield lead + 6;
        for (let i = 0; i < 5; i++) {
          const curA = a + sweep * (6 + i * 15);
          const hx = clamp(x + Math.cos(curA) * 320, b.l + 24, b.r - 24), hy = clamp(y + Math.sin(curA) * 320, b.t + 24, b.b - 24);
          for (let k = 0; k < 6; k++) { const t = curA + (k + 0.5) * TAU / 6; c.hz({ k: 'orb', skin: 'light', tone: 'violet', x: hx, y: hy, vx: Math.cos(t) * 5.0, vy: Math.sin(t) * 5.0, r: 8 }); }
          const py = clamp(c.p.y, b.t + 32, b.b - 32);
          c.hz({ k: 'beam', skin: 'light', tone: 'violet', x: b.l - 40, y: py, a: 0, len: b.w + 80, w: 24, warn: 20, on: 12, off: 8 });
          yield 15;
        }
      })());
    }
  }
  c.go((function* (): Script {
    yield lead; orb.dead = true; c.sfx('beam/start'); c.shake(0.3 + w / 200, a); c.flash(0.12, 'violet'); c.burst(x, y, 16, 'muzzle', a);
    if (hard && !sweep) {
      const b = box(c), hx = clamp(x + Math.cos(a) * 340, b.l + 30, b.r - 30), hy = clamp(y + Math.sin(a) * 340, b.t + 30, b.b - 30);
      for (let k = 0; k < 8; k++) { const t = a + (k + 0.5) * TAU / 8; c.hz({ k: 'orb', skin: 'light', tone: 'violet', x: hx, y: hy, vx: Math.cos(t) * 5.4, vy: Math.sin(t) * 5.4, r: 8 }); }
    }
    d.vy = -3; yield* c.over(10, () => { d.vy *= 0.6; d.y = lerp(d.y, y - 40, 0.2); }); d.vy = 0;
  })());
  yield lead + on + (hard && !sweep ? on + 6 : 0);
}
const laser: Attack = {
  id: 'draedon.laser', name: 'Precision Blast', who: ['draedon'], cue: 'still', tone: 'violet', rest: 110, sig: true,
  ref: 'infernum DraedonBehaviorOverride.cs:111-123, AresPrecisionBlast.cs:57',
  *run(c) {
    yield* work(c);
    const d = chair(c), W = Math.round(c.d(34, 46));
    c.pose(d, 'talk');
    /* three, each one quicker */
    for (const t of [c.d(46, 36), c.d(34, 24), c.d(26, 18)]) { yield* ray(c, Math.round(t), W); yield Math.round(c.d(12, 4)); }
    yield 16; c.pose(d, 'type');
    /* full: the chair slides, so every line comes from somewhere new */
    for (const [sx, t] of [[420, 30], [860, 22]]) {
      yield* glide(c, sx, SEAT[1], 12);
      yield* ray(c, Math.round(t * c.d(1.15, 0.8)), W);
    }
    /* twist: the wide one, and it follows through */
    c.pose(d, 'laugh'); c.warp(d.x, d.y + 40, 220, 40);
    yield* ray(c, Math.round(c.d(50, 36)), W * 2, c.r.sign() * c.d(0.0036, 0.014));
    d.heat = 1; c.sfx('ares/overheat', 0.7);
    yield* concede(c);
    yield* c.over(40, (u) => { d.heat = 1 - u; });
  }
};

export const DRAEDON: Attack[] = [calipers, recital, proof, wreck, laser];
