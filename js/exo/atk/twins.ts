/* Artemis (orange, the laser) and Apollo (green, the plasma). Lane B3. Two eyes, one mind.
   Colour is law: orange spares what moves, green spares what stands, red hurts either way. */
import type { Attack, Hz, Mech, Script, Tone } from '../types.ts';
import type { Ctx } from '../sim.ts';
import { BOX, TAU } from '../types.ts';
import { turnTo } from '../hz.ts';

const L = BOX.x - BOX.w / 2, R = BOX.x + BOX.w / 2, T = BOX.y - BOX.h / 2, B = BOX.y + BOX.h / 2;
type Eye = 'artemis' | 'apollo';
export const toneOf = (id: Eye): Tone => id === 'artemis' ? 'orange' : 'green';
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lensAt = (m: Mech): [number, number] => [m.x + Math.cos(m.a) * 62, m.y + Math.sin(m.a) * 62];

/** one tick of thruster flight: inertia toward a point, eye on the soul unless told otherwise */
export function fly(c: Ctx, m: Mech, x: number, y: number, k = 0.07, look?: number): void {
  const ox = m.vx, oy = m.vy;
  c.near(m, x, y, k);
  m.flame = Math.min(1, Math.hypot(m.vx - ox, m.vy - oy) * 0.4 + Math.hypot(m.vx, m.vy) * 0.05);
  m.a = turnTo(m.a, look ?? c.aim(m.x, m.y), 0.12);
}

/** both eyes, mirrored, to their posts */
function* posts(c: Ctx, ax: number, ay: number, px: number, py: number, n: number, k = 0.09): Script {
  const a = c.m('artemis'), p = c.m('apollo');
  yield* c.over(n, () => { fly(c, a, ax, ay, k); fly(c, p, px, py, k); });
  c.stop(a, 0); c.stop(p, 0); a.flame = p.flame = 0.15;
}

/** the lens glint: the word before the sentence */
function* glint(c: Ctx, id: Eye): Script {
  const m = c.m(id);
  c.sfx('twins/glint-' + toneOf(id));
  yield* c.over(12, (u) => { m.lens = u; });
  const [x, y] = lensAt(m);
  c.ring(x, y, 70, toneOf(id)); c.burst(x, y, 6, 'glint', m.a, toneOf(id));
  yield* c.over(24, (u) => { m.lens = 1 - u * u; });
}

/** A dash along a lane shown beforehand: reel back, go, skid to a stop at x1,y1. The lane is what hurts. */
function* dash(c: Ctx, m: Mech, x0: number, y0: number, x1: number, y1: number, warn: number, w = 76): Script {
  const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len, a = Math.atan2(uy, ux), n = 10;
  c.hz({ k: 'beam', skin: 'light', tone: 'red', own: m.id, x: x0, y: y0, a, len, w, warn, on: n + 3, off: 6 });
  c.pose(m, 'charge'); c.sfx('twins/charge');
  yield* c.over(warn, (u) => { fly(c, m, x0 - ux * 70 * u * u * u, y0 - uy * 70 * u * u * u, 0.14, a); });
  c.pose(m, 'fire'); c.sfx('twins/dash'); c.shake(0.35, a); c.warp(m.x, m.y, 150, 18);
  m.touch = true; m.flame = 1; m.a = a;
  const vx = (x1 - m.x) / n, vy = (y1 - m.y) / n;
  yield* c.over(n, () => { m.vx = vx; m.vy = vy; c.burst(m.x - ux * 50, m.y - uy * 50, 2, 'spark', a + Math.PI, toneOf(m.id as Eye)); });
  m.touch = false; m.x = x1; m.y = y1; m.vx = ux * 5; m.vy = uy * 5;
  c.sfx('twins/skid'); c.burst(x1, y1, 14, 'spark', a);
  yield* c.over(14, () => { c.stop(m, 0.72); m.flame = 0.5; m.a = turnTo(m.a, c.aim(m.x, m.y), 0.2); });
  c.stop(m, 0); c.pose(m, 'open');
}

/** thin aim lines from the eye, then the shots that follow them */
function* volley(c: Ctx, m: Mech, angles: number[], warn: number, speed: number, shots = 1, r = 6): Script {
  const [x, y] = lensAt(m);
  for (const a of angles) c.hz({ k: 'beam', skin: 'light', tone: 'red', own: m.id, x, y, a, len: 520, w: 3, warn, on: 0 });
  c.sfx('twins/charge', 0.5);
  yield* c.over(warn, (u) => { m.lens = u; });
  for (let s = 0; s < shots; s++) {
    c.pose(m, 'fire'); c.sfx(m.id === 'artemis' ? 'twins/laser' : 'twins/plasma'); c.burst(x, y, 5, 'muzzle', m.a);
    for (const a of angles) c.hz({ k: 'orb', skin: m.id === 'artemis' ? 'laser' : 'plasma', tone: 'red', own: m.id, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, warn: 6 });
    if (s + 1 < shots) yield 7;
  }
  m.lens = 0; c.pose(m, 'idle');
}

/** Every attack starts both eyes on the box's plane, and leaves them harmless and still however it ends. */
function* pair(c: Ctx, soft: number, body: Script): Script {
  const M = [c.m('artemis'), c.m('apollo')];
  for (const m of M) { m.z = m.tz = 0; m.alpha = 1; m.soft = soft; m.touch = false; }
  try { yield* body; }
  finally { for (const m of M) { m.soft = 1; m.touch = false; m.lens = 0; m.vx = m.vy = 0; m.flame = 0.15; } }
}

/* ---------------------------------------------------------------- rule: a sheet of light crosses the box */
type Side = 'l' | 'r' | 't';
/** where an eye rides on the ring around the box; lean 1 = bowed in to blade reach to make its call */
interface Seat { th: number; lean: number; }
function* ride(c: Ctx, m: Mech, s: Seat): Script {
  let lean = 0;
  for (;;) {
    lean += (s.lean - lean) * 0.14;
    fly(c, m, BOX.x + Math.cos(s.th) * (400 - 70 * lean), BOX.y + Math.sin(s.th) * (250 - 48 * lean), 0.16);
    yield;
  }
}
/** both eyes swing round the box to new seats, one over and one under */
function* swing(c: Ctx, A: Seat, P: Seat, ta: number, tp: number, n: number): Script {
  const a0 = A.th, p0 = P.th;
  c.sfx('twins/dash', 0.5); c.m('artemis').flame = c.m('apollo').flame = 1;
  yield* c.over(n, (u) => { const e = u * u * (3 - 2 * u); A.th = a0 + (ta - a0) * e; P.th = p0 + (tp - p0) * e; });
}
function* call(c: Ctx, id: Eye, seat: Seat): Script {
  seat.lean = 1;
  yield* glint(c, id);
  seat.lean = 0;
}
function* sheet(c: Ctx, id: Eye, seat: Seat, side: Side, v: number, warn: number): Script {
  const m = c.m(id);
  seat.lean = 1;
  c.go(glint(c, id));
  yield 12;
  const down = side !== 't', out = 30, dir = side === 'r' ? -1 : 1, on = Math.ceil(((down ? BOX.w : BOX.h) + out * 2) / v);
  const h = c.hz({ k: 'beam', skin: 'light', tone: toneOf(id), rule: id === 'artemis' ? 'move' : 'still', own: id,
    x: side === 't' ? L - 10 : side === 'l' ? L - out : R + out, y: side === 't' ? T - out : T - 10,
    a: down ? Math.PI / 2 : 0, len: (down ? BOX.h : BOX.w) + 20, w: 28, warn, on, off: 8 });
  yield warn;
  seat.lean = 0;
  if (down) h.vx = v * dir; else h.vy = v;
  c.pose(m, 'fire'); c.sfx(id === 'artemis' ? 'twins/laser' : 'twins/plasma');
  yield 20;
  c.pose(m, 'idle');
}

function* ruleBody(c: Ctx): Script {
  const a = c.m('artemis'), p = c.m('apollo'), warn = Math.round(c.d(55, 36)), v = c.d(5.6, 8), gap = Math.round(c.d(46, 34));
  const PI = Math.PI, A: Seat = { th: PI - 0.3, lean: 0 }, P: Seat = { th: 0.3, lean: 0 };
  const ticks = (s: number, sp: number): number => Math.ceil((s + 60) / sp);
  c.go(ride(c, a, A)); c.go(ride(c, p, P));
  /* berserk only: the eye that is not calling spits a fan between the colours */
  const spit = (m: Mech): void => { if (c.lv >= 2) { const b = c.aim(...lensAt(m)); c.go(volley(c, m, [b - 0.34, b, b + 0.34], 32, 5.5)); } };
  yield 24;
  /* small: green alone; then they trade places and she shows orange from the same wall */
  c.go(sheet(c, 'apollo', P, 'r', v * 0.85, warn));
  yield 24;
  yield* swing(c, A, P, 2 * PI - 0.3, PI + 0.3, gap + 20);
  c.go(sheet(c, 'artemis', A, 'r', v * 0.85, warn));
  spit(p);
  yield 12 + warn + ticks(BOX.w, v * 0.85) - 66;
  /* full: both take the other wall and trade colours one beat apart, each bowing in for its own */
  yield* swing(c, A, P, PI + 0.42, PI - 0.42, 34);
  const first: Eye = c.r() < 0.5 ? 'artemis' : 'apollo', other: Eye = first === 'artemis' ? 'apollo' : 'artemis';
  const n = 3 + c.lv;
  for (let i = 0; i < n; i++) {
    const id = i % 2 ? other : first;
    c.go(sheet(c, id, id === 'artemis' ? A : P, 'l', v, warn));
    if (i % 2 === 0) spit(id === 'artemis' ? p : a);
    yield gap;
  }
  yield 12 + warn + ticks(BOX.w, v) - gap - 54;
  /* twisted: from the roof, they call three colours and then drop them in that order */
  yield* swing(c, A, P, PI + 0.95, 2 * PI - 0.95, 34);
  const order: Eye[] = c.r.pick([['artemis', 'artemis', 'apollo'], ['apollo', 'artemis', 'apollo'], ['apollo', 'apollo', 'artemis'], ['artemis', 'apollo', 'apollo']] as Eye[][]);
  for (const id of order) { c.go(call(c, id, id === 'artemis' ? A : P)); yield 19; }
  yield 12;
  for (const id of order) { c.go(sheet(c, id, id === 'artemis' ? A : P, 't', v * 0.8, warn)); spit(id === 'artemis' ? p : a); yield gap + 4; }
  yield 12 + warn + ticks(BOX.h, v * 0.8) - gap;
  /* spent: both sag to the walls */
  yield* swing(c, A, P, PI - 0.12, 2 * PI + 0.12, 30);
  A.lean = P.lean = 1; c.pose(a, 'open'); c.pose(p, 'open');
  yield 12;
}

/* ---------------------------------------------------------------- loop: he loops and drops missiles, she aims */
function* loopOnce(c: Ctx, side: number, inward: boolean): Script {
  const m = c.m('apollo'), rad = 100, warn = Math.round(c.d(58, 42)), turn = Math.round(c.d(56, 40)), dir = side;
  const cx = clamp(c.p.x + c.r.range(-40, 40), L + rad + 24, R - rad - 24), cy = clamp(c.p.y, T + rad + 14, B - rad - 30);
  const hard = c.s.hard > 0.7;
  const x0 = cx - side * 460, y = cy + rad, fuse = Math.round(c.d(52, hard ? 28 : 36)), count = (hard ? 11 : 8) + c.lv;
  c.hz({ k: 'beam', skin: 'light', tone: 'red', own: 'apollo', x: x0, y, a: side > 0 ? 0 : Math.PI, len: 920, w: 40, warn, on: turn + 18, off: 6 });
  c.hz({ k: 'ring', skin: 'fire', tone: 'red', own: 'apollo', x: cx, y: cy, r: rad, w: 40, warn, on: turn + 18, off: 6 });
  c.pose(m, 'charge'); c.sfx('twins/charge');
  yield* c.over(warn, (u) => fly(c, m, x0 - side * 70 * u * u * u, y, 0.14, side > 0 ? 0 : Math.PI));
  c.pose(m, 'fire'); c.sfx('twins/dash'); c.shake(0.3); c.warp(m.x, m.y, 140, 18); m.flame = 1;
  const go = (x: number, yy: number): void => { m.vx = x - m.x; m.vy = yy - m.y; m.a = Math.atan2(m.vy, m.vx); };
  const sx = m.x;
  yield* c.over(9, (u) => go(sx + (cx - sx) * u, y));
  const shells: [Hz, number][] = [], shells2: [Hz, number][] = [];
  let k = 0;
  yield* c.over(turn, (u) => {
    const a = Math.PI / 2 - dir * TAU * u;
    go(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    while (k < count && u >= (k + 0.5) / count) {
      const b = Math.PI / 2 - dir * TAU * (k++ + 0.5) / count, x = cx + Math.cos(b) * rad, yy = cy + Math.sin(b) * rad;
      const aimA = inward ? b + Math.PI : b;
      shells.push([c.hz({ k: 'orb', skin: 'missile', tone: 'red', own: 'apollo', x, y: yy, a: aimA, r: 8, warn: fuse + Math.round(turn * (1 - u)) }), aimA]);
      if (inward) c.hz({ k: 'beam', skin: 'light', tone: 'red', own: 'apollo', x, y: yy, a: aimA, len: rad * 0.7, w: 3, warn: fuse + Math.round(turn * (1 - u)), on: 0 });
      /* hardest: a second offset missile row that cuts across the standing lanes right after the first */
      if (hard && k % 2 === 1) {
        const b2 = b + TAU / (count * 2), r2 = rad * 0.76, x2 = cx + Math.cos(b2) * r2, y2 = cy + Math.sin(b2) * r2;
        const aim2 = Math.atan2(c.p.y - y2, c.p.x - x2);
        shells2.push([c.hz({ k: 'orb', skin: 'missile', tone: 'red', own: 'apollo', x: x2, y: y2, a: aim2, r: 8, warn: fuse + 14 + Math.round(turn * (1 - u)) }), aim2]);
      }
      c.sfx('twins/missile', 0.5);
    }
  });
  const ex = cx + side * 420;
  yield* c.over(9, (u) => go(cx + (ex - cx) * u, y));
  c.stop(m, 0.15); c.pose(m, 'idle');
  c.go(function* (): Script {
    yield fuse;
    c.sfx('twins/launch'); c.shake(0.2);
    for (const [h, a] of shells) { h.ax = Math.cos(a) * 0.24; h.ay = Math.sin(a) * 0.24; h.max = c.d(5.5, 9.2); c.burst(h.x, h.y, 4, 'smoke', a + Math.PI); }
    if (shells2.length) {
      yield 14;
      c.sfx('twins/launch', 0.7);
      for (const [h, a] of shells2) { h.ax = Math.cos(a) * 0.26; h.ay = Math.sin(a) * 0.26; h.max = 9.5; c.burst(h.x, h.y, 3, 'smoke', a + Math.PI); }
    }
  }());
}

function* loopBody(c: Ctx): Script {
  const a = c.m('artemis'), p = c.m('apollo'), hard = c.s.hard > 0.7;
  const beat = (n: number): number => Math.round(hard ? n * 0.76 : n);
  const side = c.r.sign(), ax = (s: number): number => s > 0 ? R + 50 : L - 50;
  /* she keeps her wall and drifts with the soul, inside blade reach of it */
  let post = ax(side);
  const hover = c.go(function* (): Script { for (;;) { fly(c, a, post, T + 22 + Math.sin(c.s.t * 0.04) * 14, 0.035); yield; } }());
  yield* c.over(20, () => fly(c, p, BOX.x - side * 460, BOX.y, 0.1));
  /* berserk / hardest: she does not wait for him to finish */
  const press = (): void => {
    if (c.lv >= 2 || hard) c.go(function* (): Script {
      yield hard ? 52 : 70;
      const b = c.aim(...lensAt(a));
      const fan = hard ? [b - 0.36, b - 0.18, b, b + 0.18, b + 0.36] : [b - 0.32, b, b + 0.32];
      yield* volley(c, a, fan, hard ? 24 : 30, hard ? 10.6 : 8, 3);
    }());
  };
  const vWarn = Math.round(c.d(44, hard ? 24 : 30)), vSp = c.d(8, hard ? 11.2 : 10);
  press();
  yield* loopOnce(c, side, false);
  yield beat(50);
  { const b = c.aim(...lensAt(a)); c.go(volley(c, a, hard ? [b - 0.22, b, b + 0.22] : [b], vWarn, vSp, 3)); }
  press();
  yield* loopOnce(c, -side, false);
  post = ax(-side);
  yield beat(40);
  { const b = c.aim(...lensAt(a)); c.go(volley(c, a, hard ? [b - 0.32, b - 0.11, b + 0.11, b + 0.32] : [b - 0.3, b + 0.3], vWarn, vSp, 3)); }
  press();
  yield* loopOnce(c, side, true);
  yield beat(Math.round(c.d(52, hard ? 28 : 36)) + 30);
  { const b = c.aim(...lensAt(a)); c.go(volley(c, a, hard ? [b - 0.22, b, b + 0.22] : [b], vWarn, vSp, 3)); }
  yield beat(vWarn + 34);
  /* his loops cook him: both sag into the box, far apart, and stay there */
  hover.done = true;
  c.sfx('twins/brake'); c.pose(a, 'open'); c.pose(p, 'open'); a.lens = p.lens = 0;
  const hx = (m: Mech): number => BOX.x + (m.x < BOX.x ? -1 : 1) * (BOX.w / 2 - 46), right = a.x > BOX.x;
  p.x = BOX.x + (right ? -1 : 1) * (BOX.w / 2 + 120); p.y = BOX.y;
  const ha = hx(a), hp = hx(p);
  yield* c.over(100, (u, i) => {
    fly(c, a, ha, BOX.y + 40, 0.08); fly(c, p, hp, BOX.y + 40, 0.08); a.heat = p.heat = 1 - u * 0.5;
    if (i % 12 === 0) { c.burst(a.x, a.y - 30, 3, 'smoke', -Math.PI / 2); c.burst(p.x, p.y - 30, 3, 'smoke', -Math.PI / 2); }
  });
  a.heat = p.heat = 0;
}

/* ---------------------------------------------------------------- gatling: two eyes circle the box, opposite each other */
function* gatlingBody(c: Ctx): Script {
  const a = c.m('artemis'), p = c.m('apollo'), w = c.d(0.0095, 0.015), warn = Math.round(c.d(55, 38));
  const start = c.r() < 0.5 ? Math.PI : 0, rx = 372, ry = 232;
  let th = start, dir = c.r.sign();
  const at = (t: number): [number, number] => [BOX.x + Math.cos(t) * rx, BOX.y + Math.sin(t) * ry];
  yield* posts(c, ...at(th), ...at(th + Math.PI), 36, 0.14);
  for (let leg = 0; leg < 2; leg++) {
    const on = Math.round(230 + c.lv * 20), [ax, ay] = at(th + Math.PI);
    const to = (x: number, y: number): number => Math.atan2(BOX.y - y, BOX.x - x);
    /* the flame shows where it starts and, by a thinner second line, which way it will walk */
    const cone = c.hz({ k: 'cone', skin: 'fire', tone: 'red', own: 'apollo', x: ax, y: ay, a: to(ax, ay) - dir * 0.3, len: 430, spread: c.d(0.17, 0.3), warn, on, off: 10, driven: true });
    c.hz({ k: 'beam', skin: 'light', tone: 'red', own: 'apollo', x: ax, y: ay, a: cone.a + dir * 0.55, len: 300, w: 3, warn, on: 0 });
    c.pose(p, 'charge'); c.pose(a, 'charge'); c.sfx('twins/charge');
    yield* c.over(warn, (u) => { a.lens = u; p.lens = u; a.a = turnTo(a.a, to(a.x, a.y), 0.15); p.a = turnTo(p.a, cone.a, 0.15); });
    c.pose(p, 'fire'); c.pose(a, 'fire'); c.sfx('twins/flame'); c.sfx('twins/gatling-start'); c.shake(0.4);
    const every = Math.round(c.d(8, 4)), sp = c.d(5, 6.8), aimed = c.by(0, 4, 3);
    let shot = 0;
    yield* c.over(on, (u, i) => {
      th += dir * w * Math.min(1, i / 40);
      const [x1, y1] = at(th), [x2, y2] = at(th + Math.PI);
      fly(c, a, x1, y1, 0.18, to(a.x, a.y)); fly(c, p, x2, y2, 0.18, cone.a);
      cone.x = p.x; cone.y = p.y; cone.a = to(p.x, p.y) + dir * (-0.3 + 0.3 * u);
      if (i % 9 === 0) c.sfx('twins/flame', 0.3);
      /* bursts with a breath between: the stream walks across the box, gaps are real */
      if (i % every === 0 && i % 66 < c.by(42, 48, 54) && i < on - 30) {
        const [x, y] = lensAt(a), b = aimed && ++shot % aimed === 0 ? c.aim(x, y) : to(a.x, a.y) + Math.sin(i * 0.045) * 0.42;
        for (const d of c.lv >= 2 ? [-0.3, 0, 0.3] : [0]) c.hz({ k: 'orb', skin: 'laser', tone: 'red', own: 'artemis', x, y, vx: Math.cos(b + d) * sp, vy: Math.sin(b + d) * sp, r: 5, warn: 6 });
        a.lens = 1; c.sfx('twins/gatling', 0.5); c.burst(x, y, 2, 'muzzle', b);
      } else a.lens *= 0.85;
    });
    cone.dead = true;
    /* they brake, look at each other, and come back the other way */
    c.sfx('twins/brake'); c.pose(p, 'open'); c.pose(a, 'open'); p.lens = a.lens = 0;
    yield* c.over(28, () => { c.stop(a); c.stop(p); a.flame = p.flame = 0.3; });
    dir = -dir;
  }
  yield* posts(c, L - 26, BOX.y + 40, R + 26, BOX.y + 40, 34);
}

/* ---------------------------------------------------------------- close: dash the edge, skid, five point blank, go */
function* closePass(c: Ctx, id: Eye, x0: number, y0: number, x1: number, y1: number, leave: boolean): Script {
  const m = c.m(id), warn = Math.round(c.d(52, 36));
  yield* dash(c, m, x0, y0, x1, y1, warn);
  yield Math.round(c.d(26, 18));
  const sp = c.d(0.36, 0.27);
  for (let k = 0; k < c.by(1, 1, 2); k++) {
    const a = c.aim(...lensAt(m));
    yield* volley(c, m, [-2, -1, 0, 1, 2].map((i) => a + i * sp), Math.round(c.d(40, 30)), c.d(4.4, 6.4));
  }
  yield Math.round(c.d(30, 20));
  if (!leave) return;
  c.sfx('twins/flame', 0.6);
  const ox = x1 + Math.sign(x1 - BOX.x) * 200;
  yield* c.over(34, () => fly(c, m, ox, y1, 0.08));
  c.stop(m, 0);
}

function* closeBody(c: Ctx): Script {
  const a = c.m('artemis'), p = c.m('apollo'), s = c.r.sign();
  const top = T + 32, bot = B - 32, lx = (d: number): number => BOX.x - d * 500, ex = (d: number): number => BOX.x + d * (BOX.w / 2 + 26);
  yield* posts(c, lx(s), top, lx(-s), bot, 36, 0.14);
  /* small: one eye */
  yield* closePass(c, 'artemis', lx(s), top, ex(s), top, true);
  /* full: both, mirrored, half a beat apart */
  c.go(closePass(c, 'apollo', lx(-s), bot, ex(-s), bot, true));
  yield 30;
  const t2 = c.go(closePass(c, 'artemis', ex(s), top, BOX.x - s * (BOX.w / 2 + 26), top, true));
  yield* c.join(t2);
  /* twisted: down the walls */
  const xl = L + 32, xr = R - 32;
  yield* posts(c, xl, T - 130, xr, B + 70, 40, 0.14);
  const q = c.go(closePass(c, 'artemis', xl, T - 130, xl, B - 30, false));
  yield 46;
  const w = c.go(closePass(c, 'apollo', xr, B + 70, xr, T + 30, false));
  yield* c.join(q, w);
  c.pose(a, 'open'); c.pose(p, 'open'); a.heat = p.heat = 0.6;
  yield 20;
  a.heat = p.heat = 0;
}

/* ---------------------------------------------------------------- cross: X dashes through a corridor, the lines fire after */
function* crossDash(c: Ctx, id: Eye, x0: number, y0: number, x1: number, y1: number, warn: number): Script {
  yield* dash(c, c.m(id), x0, y0, x1, y1, warn);
  /* what the thrusters left behind fires one beat later */
  const beat = Math.round(c.d(44, 34)), len = Math.hypot(x1 - x0, y1 - y0);
  c.hz({ k: 'beam', skin: 'exolaser', tone: 'red', own: id, x: x0, y: y0, a: Math.atan2(y1 - y0, x1 - x0), len, w: 26, warn: beat, on: 9, off: 10 });
  yield beat;
  c.sfx('beam/start'); c.shake(0.3);
  const ux = (x1 - x0) / len, uy = (y1 - y0) / len, step = c.d(120, 78), push = c.d(0.07, 0.11);
  for (let d = step * c.r.range(0.3, 1); d < len; d += step) for (const s of [-1, 1])
    c.hz({ k: 'orb', skin: 'spark', tone: 'red', own: id, x: x0 + ux * d, y: y0 + uy * d, ax: -uy * s * push, ay: ux * s * push, max: c.d(3.2, 5), r: 6, warn: 12 });
  yield 9; c.sfx('beam/end', 0.6);
}

function* crossBody(c: Ctx): Script {
  const a = c.m('artemis'), p = c.m('apollo'), warn = Math.round(c.d(52, 36)), s = c.r.sign();
  const beat = (n: number): number => Math.round(c.s.hard > 0.7 ? n * 0.8 : n);
  const W2 = 760, H2 = 230;
  c.frame({ w: W2, h: H2, k: 0.1, ticks: 32 }); c.sfx('twins/box');
  const dx = 300, dy = 168, y = BOX.y;
  const at = (): number => clamp(c.p.x, BOX.x - 190, BOX.x + 190);
  let x = at();
  yield* posts(c, x - s * dx, y - dy, x + s * dx, y - dy, beat(36), 0.14);
  /* small: one diagonal */
  yield* crossDash(c, 'artemis', x - s * dx, y - dy, x + s * dx, y + dy, warn);
  /* full: the X */
  x = at();
  yield* posts(c, x + s * dx, y + dy, x + s * dx, y - dy, beat(26), 0.18);
  let q = c.go(crossDash(c, 'artemis', x + s * dx, y + dy, x - s * dx, y - dy, warn));
  let w = c.go(crossDash(c, 'apollo', x + s * dx, y - dy, x - s * dx, y + dy, warn));
  yield* c.join(q, w);
  /* again, the other way, a shade quicker */
  x = at();
  yield* posts(c, x - s * dx, y - dy, x - s * dx, y + dy, beat(20), 0.2);
  q = c.go(crossDash(c, 'artemis', x - s * dx, y - dy, x + s * dx, y + dy, warn - 6));
  yield beat(Math.round(c.d(24, 16)));
  w = c.go(crossDash(c, 'apollo', x - s * dx, y + dy, x + s * dx, y - dy, warn - 6));
  yield* c.join(q, w);
  /* twisted: head on, and they stop nose to nose in the middle */
  yield* posts(c, BOX.x - s * 470, y, BOX.x + s * 470, y, beat(34), 0.14);
  q = c.go(dash(c, a, BOX.x - s * 470, y, BOX.x - s * 66, y, warn));
  w = c.go(dash(c, p, BOX.x + s * 470, y, BOX.x + s * 66, y, warn));
  yield* c.join(q, w);
  c.flash(0.3); c.shake(0.7); c.ring(BOX.x, y, 160, 'white'); c.sfx('twins/clash');
  a.heat = p.heat = 1; c.pose(a, 'open'); c.pose(p, 'open');
  yield* c.over(30, (u) => { a.heat = p.heat = 1 - u * 0.4; });
}

/* ---------------------------------------------------------------- lens: the glass discs ricochet; cut one and it shatters */
function* disc(c: Ctx, id: Eye, speed: () => number, live: () => boolean): Script {
  const m = c.m(id), r = 20, warn = Math.round(c.d(55, 38));
  while (live()) {
    const rc = c.s.rect, side = m.x < BOX.x ? -1 : 1, x0 = side < 0 ? rc.AX + r + 2 : rc.AX + rc.AW - r - 2, y0 = clamp(m.y, rc.AY + 60, rc.AY + rc.AH - 60);
    const a0 = (side < 0 ? 0 : Math.PI) + c.r.sign() * c.r.range(0.55, 0.85);
    let ux = Math.cos(a0), uy = Math.sin(a0);
    const h = c.hz({ k: 'orb', skin: 'lens', tone: 'red', own: id, x: x0, y: y0, r, warn, bat: true });
    /* two thin lines: this leg, and what the wall will do to it */
    const line = [0, 1].map(() => c.hz({ k: 'beam', skin: 'light', tone: 'red', own: id, x: x0, y: y0, w: 2, warn: 1e6, driven: true }));
    const aim = (): void => {
      const x1 = rc.AX + r, x2 = rc.AX + rc.AW - r, y1 = rc.AY + r, y2 = rc.AY + rc.AH - r;
      const tx = ux > 0 ? (x2 - h.x) / ux : (x1 - h.x) / ux, ty = uy > 0 ? (y2 - h.y) / uy : (y1 - h.y) / uy, t = Math.max(0, Math.min(tx, ty));
      Object.assign(line[0], { x: h.x, y: h.y, a: Math.atan2(uy, ux), len: t });
      Object.assign(line[1], { x: h.x + ux * t, y: h.y + uy * t, a: Math.atan2(ty < tx ? -uy : uy, tx <= ty ? -ux : ux), len: 120 });
    };
    c.sfx('twins/lens'); c.burst(x0, y0, 8, 'glint');
    for (let i = 0; i < warn && !h.dead; i++) { aim(); yield; }
    while (live() && !h.dead && !h.batted) {
      const v = speed();
      if (h.x + ux * v < rc.AX + r) ux = Math.abs(ux); else if (h.x + ux * v > rc.AX + rc.AW - r) ux = -Math.abs(ux);
      const ny = h.y + uy * v;
      if (ny < rc.AY + r) uy = Math.abs(uy); else if (ny > rc.AY + rc.AH - r) uy = -Math.abs(uy);
      if (ux * h.vx < 0 || uy * h.vy < 0) {
        c.sfx('twins/bounce', 0.6); c.burst(h.x, h.y, 4, 'glint');
        const n = c.by(2, 2, 5), way = Math.atan2(uy, ux);
        for (let k = 0; k < n; k++) { const b = way + (k / (n - 1) - 0.5) * 1.9, sp = c.d(2.4, 3.6); c.hz({ k: 'orb', skin: 'spark', tone: 'red', own: id, x: h.x, y: h.y, vx: Math.cos(b) * sp, vy: Math.sin(b) * sp, r: 4, warn: 8 }); }
      }
      h.vx = ux * v; h.vy = uy * v;
      aim(); yield;
    }
    for (const l of line) l.dead = true;
    if (h.batted) { h.dead = true; c.sfx('twins/shatter'); c.burst(h.x, h.y, 30, 'glass', 0, 'white'); c.ring(h.x, h.y, 90, 'white'); c.shake(0.4); c.s.hurtTeam(m, 14, h.x, h.y); }
    else { h.dead = true; c.burst(h.x, h.y, 10, 'glint'); }
    if (live()) yield 80;
  }
}

function* lensBody(c: Ctx): Script {
  const a = c.m('artemis'), p = c.m('apollo'), s = c.r.sign();
  let ax = BOX.x + s * (BOX.w / 2 + 54), px = BOX.x - s * (BOX.w / 2 + 54), dashing = false;
  yield* posts(c, ax, BOX.y - 50, px, BOX.y + 50, 40, 0.13);
  let v = c.d(2.9, 5), live = true, ya = BOX.y - 50, yp = BOX.y + 50;
  c.go(function* (): Script { for (;;) { if (!dashing) { fly(c, a, ax, ya + Math.sin(c.s.t * 0.035) * 60, 0.05); fly(c, p, px, yp - Math.sin(c.s.t * 0.035) * 60, 0.05); } yield; } }());
  c.pose(a, 'phase2'); c.sfx('twins/lens-pop'); c.flash(0.2);
  c.go(disc(c, 'artemis', () => v, () => live));
  yield 160;
  c.pose(p, 'phase2'); c.sfx('twins/lens-pop'); c.flash(0.2);
  c.go(disc(c, 'apollo', () => v, () => live));
  if (c.lv >= 2) c.go(function* (): Script { yield 90; yield* disc(c, 'artemis', () => v, () => live); }());
  /* the bare eyes spit while the glass flies, taking turns */
  for (let i = 0; i < 4 + c.lv; i++) {
    yield Math.round(c.d(96, 56));
    if (i === 2) { v *= 1.25; c.sfx('twins/charge'); c.ring(BOX.x, BOX.y, 260, 'white'); }
    if (i === 2) {
      /* the parked soul has to move: one lane goes through where it stands, the other well clear of that */
      dashing = true;
      const y0 = clamp(c.p.y, T + 40, B - 40), y1 = y0 < BOX.y ? y0 + 176 : y0 - 176;
      yield* c.over(16, () => { fly(c, a, ax, y0, 0.2); fly(c, p, px, y1, 0.2); });
      const q = c.go(dash(c, a, a.x, y0, px, y0, 40)), w = c.go(dash(c, p, p.x, y1, ax, y1, 40));
      yield* c.join(q, w);
      [ax, px] = [px, ax]; ya = y0; yp = y1; dashing = false;
      c.pose(a, 'phase2'); c.pose(p, 'phase2');
      continue;
    }
    const m = i % 2 ? p : a, b = c.aim(...lensAt(m));
    c.go(volley(c, m, i < 2 && c.lv < 2 ? [b] : [b - 0.3, b, b + 0.3], Math.round(c.d(42, 30)), c.d(4.6, 7.2), c.by(1, 1, 3)));
  }
  yield 70;
  live = false;
  yield 12;
  ya = yp = BOX.y + 40;
  c.sfx('twins/lens'); c.pose(a, 'open'); c.pose(p, 'open');
  yield 20;
}

/* ---------------------------------------------------------------- overload: she burns in the middle and turns, he laps outside */
function* overloadBody(c: Ctx): Script {
  const a = c.m('artemis'), p = c.m('apollo'), warn = Math.round(c.d(70, 52)), x = BOX.x, y = BOX.y;
  let dir = c.r.sign(), lap = c.r() * TAU, lapDir = -dir;
  const om = c.d(0.011, 0.0165), away = Math.atan2(y - c.p.y, x - c.p.x);
  /* the furnace: her own hull, too hot to touch. Its outline is where she will sit. */
  const hull = c.hz({ k: 'orb', skin: 'fire', tone: 'red', own: 'artemis', x, y, r: 36, warn });
  c.hz({ k: 'blast', skin: 'light', tone: 'red', own: 'artemis', x, y, r: 36, warn, on: 0 });
  const orbit = (): void => { fly(c, p, x + Math.cos(lap) * 430, y + Math.sin(lap) * 232, 0.12); };
  c.pose(a, 'charge'); c.sfx('twins/charge'); c.frame({ w: 540, h: 340, a: dir * 0.4, k: 0.004 });
  yield* c.over(warn - 8, () => { fly(c, a, x, y, 0.1, away); orbit(); });
  const ray = c.hz({ k: 'beam', skin: 'deathray', tone: 'red', own: 'artemis', x, y, a: away, len: 460, w: c.d(40, 54), warn, on: 600, off: 14 });
  const hint = c.hz({ k: 'beam', skin: 'light', tone: 'red', own: 'artemis', x, y, a: away + dir * 0.4, len: 240, w: 3, warn, on: 0 });
  const back2 = c.hz({ k: 'beam', skin: 'deathray', tone: 'red', own: 'artemis', x, y, a: away + Math.PI, len: 460, w: ray.w, warn, on: 600, off: 14 });
  c.sfx('beam/charge'); c.warp(x, y, 220, warn);
  yield* c.over(warn, (u) => { fly(c, a, x, y, 0.2, away); orbit(); a.lens = u; a.heat = u; });
  c.sfx('beam/start'); c.shake(0.8); c.flash(0.35); c.pose(a, 'fire'); c.pose(p, 'fire'); hint.dead = true;
  const rate = Math.round(c.d(46, 22)), sp = c.d(2.8, 5), fan = c.lv >= 2 ? [-0.6, -0.3, 0, 0.3, 0.6] : [-0.34, 0, 0.34];
  function* burn(n: number): Script {
    yield* c.over(n, (u, i) => {
      ray.va = back2.va = dir * om * Math.min(1, i / 70);
      a.x = x; a.y = y; a.vx = a.vy = 0; a.a = ray.a + ray.va; a.lens = 1;
      lap += lapDir * 0.017; orbit();
      if (i % 12 === 0) c.shake(0.12);
      if (i % rate === 0 && u < 0.9) {
        /* every other cluster leads the soul round the circle: run into it or slow down */
        const [mx, my] = lensAt(p), lead = (i / rate) % 2 ? dir * 0.55 : 0, rr = Math.hypot(c.p.x - x, c.p.y - y), th = Math.atan2(c.p.y - y, c.p.x - x) + lead;
        const b = Math.atan2(y + Math.sin(th) * rr - my, x + Math.cos(th) * rr - mx);
        c.sfx('twins/plasma'); c.burst(mx, my, 6, 'muzzle', p.a);
        for (const d of fan) c.hz({ k: 'orb', skin: 'plasma', tone: 'red', own: 'apollo', x: mx, y: my, vx: Math.cos(b + d) * sp, vy: Math.sin(b + d) * sp, r: 8, warn: 6 });
      }
    });
  }
  yield* burn(250 + c.lv * 20);
  /* twist: the ray chokes, then runs the other way */
  ray.va = back2.va = 0; dir = -dir; c.sfx('twins/brake'); c.ring(x, y, 120, 'white');
  const back = c.hz({ k: 'beam', skin: 'light', tone: 'red', own: 'artemis', x, y, a: ray.a + dir * 0.5, len: 240, w: 3, warn: 42, on: 0 });
  yield* c.over(42, () => { lap += lapDir * 0.008; orbit(); a.a = ray.a; });
  back.dead = true;
  yield* burn(220 + c.lv * 20);
  ray.on = back2.on = ray.t - ray.warn; hull.dead = true; c.sfx('beam/end'); c.shake(0.5); c.burst(x, y, 40, 'smoke');
  /* overheated: both hang open */
  c.frame({ k: 0.05 }); c.pose(a, 'open'); c.pose(p, 'open'); a.lens = 0; p.heat = 1;
  yield* posts(c, x, y, R + 20, y + 30, 36, 0.08);
  yield* c.over(20, (u) => { a.heat = 1 - u * 0.3; });
}

/* ---------------------------------------------------------------- eclipse: two rays turn like clock hands in a round box, and trade colours */
/** let a hand-moved beam go: it stops where it is and fades */
function retire(h: Hz): void {
  h.driven = false; h.vx = h.vy = h.va = 0;
  if (h.t < h.warn) h.dead = true; else { h.on = h.t - h.warn; h.off = 14; }
}

function* eclipseBody(c: Ctx): Script {
  const M = [c.m('artemis'), c.m('apollo')], X = BOX.x, Y = BOX.y - 22, RAD = 220, PAST = 240, warn = Math.round(c.d(80, 56));
  const om = c.d(0.0105, 0.0165), dir = c.r.sign(), live: Hz[] = [];
  /* the soul starts in the middle of a quarter */
  const base = Math.atan2(c.p.y - Y, c.p.x - X) + Math.PI / 4;
  let turn = 0, t = 0;
  /* a quarter apart, one hurrying while the other lags; never closer than 55 degrees, so only the middle is ever both */
  const hand = (i: number): number => base + i * Math.PI / 2 + dir * turn + (i ? -0.3 : 0.3) * Math.sin(t * 0.019);
  /* how far out an eye rides along its own line */
  const rho = (a: number): number => 1 / Math.hypot(Math.cos(a) / 320, Math.sin(a) / 232);
  const seat = (a: number): [number, number] => [X - Math.cos(a) * rho(a), Y - Math.sin(a) * rho(a)];
  const hold = (i: number): number => { const a = hand(i), m = M[i]; [m.x, m.y] = seat(a); m.vx = m.vy = 0; m.a = a; return a; };
  /** a driven ray along hand a, from `from` to `to` px measured from the middle */
  const lay = (h: Hz, a: number, from: number, to: number): void => { h.x = X + Math.cos(a) * from; h.y = Y + Math.sin(a) * from; h.a = a; h.len = to - from; };
  const beam = (i: number, tone: Tone, rule: Hz['rule'], w: number, wn: number, on = 1e6): Hz => {
    const h = c.hz({ k: 'beam', skin: 'light', tone, rule, own: i ? 'apollo' : 'artemis', w, warn: wn, on, driven: true });
    live.push(h); return h;
  };
  const colour = (i: number, swapped: number): [Tone, Hz['rule']] => (i + swapped) % 2 ? ['green', 'still'] : ['orange', 'move'];
  try {
    c.frame({ shape: 'CIRCLE', y: Y, w: RAD * 2, h: RAD * 2, k: 0.1, ticks: 44 }); c.sfx('twins/box'); c.warp(X, Y, 300, 44);
    yield* c.over(48, () => { M.forEach((m, i) => fly(c, m, ...seat(hand(i)), 0.13, hand(i))); });
    const ray = [0, 1].map((i) => beam(i, ...colour(i, 0), 28, warn));
    const lines = (): void => { ray.forEach((h, i) => { const a = hold(i); lay(h, a, 62 - rho(a), PAST); }); };
    M.forEach((m) => { c.pose(m, 'charge'); }); c.sfx('beam/charge');
    lines();
    yield* c.over(warn, (u) => { lines(); M.forEach((m) => { m.lens = u; m.heat = u * 0.5; }); });
    c.sfx('beam/start'); c.flash(0.3); c.shake(0.7); M.forEach((m) => { c.pose(m, 'fire'); m.flame = 0.6; });

    let quarter = 1, swapped = 0, next: Hz[] = [], glinted = 0;
    const glintBoth = (): void => {
      M.forEach((m, i) => { const [x, y] = lensAt(m), tone = colour(i, swapped + 1)[0]; c.sfx('twins/glint-' + tone); c.ring(x, y, 130, tone); c.burst(x, y, 14, 'glint', m.a, tone); });
      glinted = 10;
    };
    while (turn < Math.PI * 2) {
      t++; turn += om * Math.min(1, t / 70);
      lines();
      glinted = Math.max(0, glinted - 1);
      M.forEach((m) => { m.lens = glinted ? 1 : 0.55 + 0.15 * Math.sin(t * 0.1); });
      if (t % 9 === 0) c.burst(X, Y, 3, 'spark', t * 0.7, 'white');
      const due = quarter * Math.PI / 2;
      if (quarter < 4 && !next.length && turn + om * 24 >= due) {
        /* the colours each ray is about to be, drawn on it, with the double glint */
        next = [0, 1].map((i) => beam(i, ...colour(i, swapped + 1), 46, 24, 0));
        glintBoth();
      }
      if (next.length) {
        next.forEach((h, i) => { const a = ray[i].a; lay(h, a, 62 - rho(a), PAST); });
        if (next[0].t === 12) glintBoth();
        if (turn >= due) {
          swapped++; quarter++;
          ray.forEach((h, i) => { [h.tone, h.rule] = colour(i, swapped); h.warn = h.t + Math.round(c.d(14, 8)); });
          next.forEach((h) => { h.dead = true; }); next = [];
          c.ring(X, Y, 250, 'white'); c.warp(X, Y, 260, 20); c.shake(0.45); c.sfx('twins/clash', 0.6);
        }
      }
      /* the crossing sheds rings of light: the one red thing */
      if (t % Math.round(c.d(130, 34)) === 24) {
        const n = Math.round(c.d(6, 12)), sp = c.d(2.1, 4.6), a0 = c.r() * TAU;
        c.ring(X, Y, 70, 'red'); c.sfx('twins/plasma', 0.6);
        /* hardest: a second, slower ring half a step round, so the two make a lattice to read */
        for (let j = 0; j < (c.s.hard > 0.7 ? 2 : 1); j++) for (let k = 0; k < n; k++) {
          const a = a0 + (k + j / 2) * TAU / n, v = sp * (j ? 0.6 : 1);
          c.hz({ k: 'orb', skin: 'spark', tone: 'red', own: 'artemis', x: X, y: Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 5, warn: 16 });
        }
      }
      yield;
    }

    /* the twist: both go white, each with a hole the width of a dash, and the whole clock runs */
    ray.forEach(retire);
    /* the holes of the two clocks part as it gets harder: one in close, one far out, and the soul hops between them */
    const beat = Math.round(c.d(60, 40)), wide = c.d(94, 60), part = c.d(0, 72);
    const cut: [number, number, number][] = [];
    for (let i = 0; i < 2; i++) { const g0 = c.d(78, 70) + i * part, g1 = g0 + wide; cut.push([i, -1, -g1], [i, -g0, g0], [i, g1, PAST]); }
    const white = cut.map(([i]) => beam(i, 'white', 'any', 26, beat));
    const spread = (): void => { white.forEach((h, k) => { const [i, from, to] = cut[k], a = M[i].a; lay(h, a, from === -1 ? 62 - rho(a) : from, to); }); };
    const hint = [0, 1].map((i) => beam(i, 'white', 'any', 3, beat, 0));
    spread();
    c.sfx('beam/charge'); c.sfx('twins/charge'); c.ring(X, Y, 300, 'white');
    yield* c.over(beat, (u) => {
      M.forEach((m, i) => { hold(i); m.lens = u; m.heat = 0.5 + u * 0.5; });
      spread(); hint.forEach((h, i) => { const a = M[i].a + dir * 0.34; lay(h, a, -RAD, RAD); });
    });
    hint.forEach((h) => { h.dead = true; });
    c.sfx('beam/start'); c.flash(0.6); c.shake(1); c.warp(X, Y, 340, 40);
    const run = Math.round(c.d(64, 92)), sweep = Math.PI * c.d(0.66, 1.25);
    let done = 0;
    yield* c.over(run, (u, i) => {
      const e = u * u * (3 - 2 * u), d = (e - done) * sweep; done = e;
      turn += d;
      M.forEach((m, k) => { hold(k); m.flame = 1; });
      spread();
      if (i % 4 === 0) c.burst(X, Y, 6, 'spark', i * 0.5, 'white');
    });
    white.forEach(retire);

    /* spent: they hang into the box, and they are yours */
    c.sfx('beam/end'); c.sfx('twins/brake'); c.shake(0.6);
    M.forEach((m) => { c.pose(m, 'open'); m.lens = 0; m.heat = 1; c.burst(m.x, m.y, 40, 'smoke'); });
    const [l, r] = M[0].x < M[1].x ? [M[0], M[1]] : [M[1], M[0]];
    yield* c.over(96, (u, i) => {
      fly(c, l, X - 138, Y + 22 + Math.sin(i * 0.06) * 8, 0.09, 0.5); fly(c, r, X + 138, Y + 22 - Math.sin(i * 0.06) * 8, 0.09, Math.PI - 0.5);
      M.forEach((m) => { m.heat = 1 - u * 0.5; m.flame = 0.15; if (i % 10 === 0) c.burst(m.x, m.y - 30, 3, 'smoke', -Math.PI / 2); });
    });
  } finally {
    for (const h of live) if (h.driven) retire(h);
    M.forEach((m) => { m.heat = 0; });
  }
}

export const TWINS: Attack[] = [
  { id: 'twins.rule', name: 'Orange Moves, Green Stands', who: ['artemis', 'apollo'], cue: 'still', tone: 'green', rest: 100, ref: 'own',
    *run(c) { yield* pair(c, 0.22, ruleBody(c)); } },
  { id: 'twins.loop', name: 'He Loops, She Aims', who: ['artemis', 'apollo'], cue: 'gap', tone: 'red', rest: 90, ref: 'wotm ExoTwins.LoopDashBombardment.cs, FocusedLaserBursts.cs',
    *run(c) { yield* pair(c, 0.7, loopBody(c)); } },
  { id: 'twins.gatling', name: 'Hug the Flame', who: ['artemis', 'apollo'], cue: 'circle', tone: 'red', rest: 90, ref: 'wotm ExoTwins.MachineGunLasers.cs, infernum ApolloBehaviorOverride.cs:765-950,1247-1389',
    *run(c) { yield* pair(c, 0.65, gatlingBody(c)); } },
  { id: 'twins.close', name: 'Close Shots', who: ['artemis', 'apollo'], cue: 'strike', tone: 'red', rest: 100, ref: 'wotm ExoTwins.CloseShots.cs',
    *run(c) { yield* pair(c, 0.7, closeBody(c)); } },
  { id: 'twins.cross', name: 'Meet in the Middle', who: ['artemis', 'apollo'], cue: 'dash', tone: 'red', rest: 110, ref: 'wotm ExoTwins.DashesAndLasers.cs',
    *run(c) { yield* pair(c, 0.7, crossBody(c)); } },
  { id: 'twins.lens', name: 'Mind the Bounce', who: ['artemis', 'apollo'], cue: 'bat', tone: 'red', rest: 90, lv: 1, ref: 'wotm ExoTwins.EnterSecondPhase.cs',
    *run(c) { yield* pair(c, 0.17, lensBody(c)); } },
  { id: 'twins.eclipse', name: 'Eclipse', who: ['artemis', 'apollo'], cue: 'circle', tone: 'orange', rest: 90, lv: 2, sig: true, ref: 'own',
    *run(c) { yield* pair(c, 0.38, eclipseBody(c)); } },
  { id: 'twins.overload', name: 'Exothermal Overload', who: ['artemis', 'apollo'], cue: 'circle', tone: 'red', rest: 120, sig: true, ref: 'wotm ExoTwins.ExothermalOverload.cs',
    *run(c) { yield* pair(c, 0.27, overloadBody(c)); } }
];
