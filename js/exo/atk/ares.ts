/* Ares, alone. Lane B2. His weapons must come to you: hit the hands.
   Every shot: the arm pulls back while arm.charge fills, snaps, recoils (arm.kick). Where a hand is, is where you cut.
   Numbers start from Infernum AresBodyBehaviorOverride.cs (Javyz, MIT) and WotM AresBodyEternity.*.cs (Lucille Karma, MIT).
   Blades: the rig draws one (about 320 px) whenever arm.swing >= 0, so swing is only >= 0 while that blade is winding or cutting:
   a drawn blade is always a threat, and every threat is as big as what is drawn. */
import type { Arm, Attack, Gun, Hz, Mech, Script, Tone } from '../types.ts';
import { TAU } from '../types.ts';
import { Ctx } from '../sim.ts';
import { scaleOf } from '../mech.ts';

const HX = 640, HY = 100, MUZZLE = 62;
type Pt = [number, number];
/** where the body and the four hands are wanted, in stage px; a side thread makes it so every tick */
interface Puppet { x: number; y: number; k: number; h: Pt[]; off: Pt[]; on: boolean; }

const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const mech = (c: Ctx): Mech => c.m('ares');
const muzzle = (r: Arm, a = r.a): Pt => [r.x + Math.cos(a) * MUZZLE, r.y + Math.sin(a) * MUZZLE];
const box = (c: Ctx) => { const R = c.s.rect; return { l: R.AX, t: R.AY, r: R.AX + R.AW, b: R.AY + R.AH, cx: R.AX + R.AW / 2, cy: R.AY + R.AH / 2, w: R.AW, h: R.AH }; };

/** set up the machine for an attack: weapons, pose, and the puppet thread */
function puppet(c: Ctx, guns: Gun | Gun[], hands: Pt[]): Puppet {
  const m = mech(c);
  m.a = 0; m.tz = 0; c.pose(m, 'idle');
  m.arms.forEach((r, i) => { r.gun = typeof guns === 'string' ? guns : guns[i]; r.swing = -1; r.charge = 0; r.glow = 1; r.k = 0.12; r.turn = 0.14; });
  const P: Puppet = { x: HX, y: HY, k: 0.07, h: hands.map((p) => [p[0], p[1]] as Pt), off: [[0, 0], [0, 0], [0, 0], [0, 0]], on: true };
  c.go((function* (): Script {
    /* hit the hands: the core is armoured while he attacks, and cracks open again however the attack ends */
    m.soft = 0;
    try {
      for (;;) {
        if (P.on) {
          c.near(m, P.x, P.y + Math.sin(c.s.t / 37) * 5, P.k);
          const k = scaleOf(m);
          m.arms.forEach((r, i) => { r.tx = (P.h[i][0] + P.off[i][0] - m.x) / k; r.ty = (P.h[i][1] + P.off[i][1] + Math.sin(c.s.t / 23 + i * 1.7) * 3 - m.y) / k; });
        }
        yield;
      }
    } finally { m.soft = 0.6; }
  })());
  return P;
}
/** the punish window: he sags, his hands hang inside the box */
function hang(c: Ctx, P: Puppet): void {
  const b = box(c), m = mech(c);
  P.on = true; P.x = HX; P.y = HY + 14; m.tz = 0; c.pose(m, 'open');
  P.h = [[b.cx - 220, b.t + 50], [b.cx - 110, b.cy + 10], [b.cx + 110, b.cy + 10], [b.cx + 220, b.t + 50]];
  P.off.forEach((o) => { o[0] = o[1] = 0; });
  m.arms.forEach((r) => { r.ta = Math.PI / 2; r.charge = 0; r.glow = 0.25; if (r.gun === 'katana') r.swing = -1; c.burst(r.x, r.y, 8, 'smoke'); });
  c.sfx('ares/vent');
}
/** pull back and charge for n ticks, aiming along a */
function* wind(c: Ctx, P: Puppet, i: number, a: number, n: number, pull = 34): Script {
  const r = mech(c).arms[i];
  r.ta = a; c.sfx('ares/charge', 0.4);
  yield* c.over(n, (u) => { r.charge = u; P.off[i] = [-Math.cos(a) * pull * u * u, -Math.sin(a) * pull * u * u]; });
}
/** fire: kick, recoil, muzzle star */
function snap(c: Ctx, P: Puppet, i: number, sfx: string, power = 1): void {
  const r = mech(c).arms[i], [x, y] = muzzle(r);
  r.kick = 1; r.charge = 0; r.vx -= Math.cos(r.a) * 14 * power; r.vy -= Math.sin(r.a) * 14 * power; P.off[i] = [0, 0];
  c.sfx(sfx); c.shake(0.1 * power, r.a); c.burst(x, y, 6 * power, 'muzzle', r.a);
}
/** a thin line that only warns */
const sight = (c: Ctx, x: number, y: number, a: number, warn: number, w = 8, len = 800): Hz => c.hz({ k: 'beam', skin: 'light', x, y, a, len, w, warn, on: 0 });
const bolt = (c: Ctx, x: number, y: number, a: number, v: number, o: Partial<Hz> = {}): Hz => c.hz({ k: 'orb', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 6, a, ...o });
function laugh(c: Ctx): void { const m = mech(c); c.pose(m, 'laugh'); c.sfx('ares/laugh'); c.ring(m.x, m.y - 40, 260, 'violet'); c.warp(m.x, m.y, 300, 36); c.shake(0.25); }

/* ---------------------------------------------------------------- volley: four hands, one rhythm */
const VOLLEY_GUNS: Gun[] = ['laser', 'tesla', 'plasma', 'gauss'];
/** what each arm glows in (rig WPN): its lines and its shots wear the same */
const VOLLEY_TONES: Tone[] = ['red', 'cyan', 'green', 'gold'];
/** ticks from the call until that hand's last telegraph has gone */
function tell(c: Ctx, i: number, wait: number): number {
  const hard = c.s.hard > 0.7;
  return wait + [hard ? 16 : 0, 36, 26, hard ? 44 : 8][i];      /* second fan, the arc's flicker, the lob, second slug */
}
/** each gun has its own shape: fan, linked slow pair, lobbed cross, one fat slug */
function* shoot(base: Ctx, P: Puppet, i: number, wait: number): Script {
  const c = new Ctx(base.s, base.tag); c.own = base.own; c.tone = VOLLEY_TONES[i];
  const r = mech(c).arms[i], gun = r.gun;
  let [x, y] = [P.h[i][0], P.h[i][1]];
  const aim = c.aim(x, y);
  x += Math.cos(aim) * MUZZLE; y += Math.sin(aim) * MUZZLE;
  if (gun === 'laser') {
    const fan = c.s.hard > 0.7 ? [-0.44, -0.22, 0, 0.22, 0.44] : [-0.3, 0, 0.3];
    for (const d of fan) sight(c, x, y, aim + d, wait);
    yield* wind(c, P, i, aim, wait);
    snap(c, P, i, 'ares/laser');
    for (const d of fan) bolt(c, x, y, aim + d, c.d(7.5, 16), { skin: 'laser' });
    if (c.s.hard > 0.7) {
      for (const d of fan) sight(c, x, y, aim + d + 0.11, 16);
      yield 16; snap(c, P, i, 'ares/laser', 0.6);
      for (const d of fan) bolt(c, x, y, aim + d + 0.11, c.d(7.5, 16), { skin: 'laser' });
    }
  } else if (gun === 'tesla') {
    for (const d of [-0.34, 0.34]) sight(c, x, y, aim + d, wait, 22, 360);
    yield* wind(c, P, i, aim, wait);
    snap(c, P, i, 'ares/tesla');
    const [a, b] = [-0.34, 0.34].map((d) => bolt(c, x, y, aim + d, c.d(2.5, 3.3), { skin: 'tesla', r: 12, on: 170, off: 10 }));
    c.hz({ k: 'arc', skin: 'tesla', x: a.x, y: a.y, x2: b.x, y2: b.y, from: a.id, to: b.id, w: 7, warn: 36 });
  } else if (gun === 'plasma') {
    /* the ball is lobbed and harmless; the cross under it is the threat */
    const b = box(c), tx = clamp(c.p.x, b.l + 30, b.r - 30), ty = clamp(c.p.y, b.t + 30, b.b - 30), tilt = c.r() < 0.5 ? 0 : Math.PI / 4;
    const arms = c.s.hard > 0.7 ? 8 : 4;
    for (let k = 0; k < arms; k++) sight(c, tx, ty, tilt + k * TAU / arms, wait + 26, 16, 420);
    c.hz({ k: 'blast', skin: 'plasma', x: tx, y: ty, r: 34, warn: wait + 26, on: 6, off: 10 });
    yield* wind(c, P, i, Math.atan2(ty - y, tx - x) - (tx > x ? 0.7 : -0.7), wait);
    snap(c, P, i, 'ares/plasma');
    const [mx, my] = muzzle(r), F = 26, g = 0.55;
    c.hz({ k: 'orb', skin: 'plasma', x: mx, y: my, vx: (tx - mx) / F, vy: (ty - my - g * F * (F + 1) / 2) / F, ay: g, r: 14, warn: F, on: 0 });
    yield F;
    c.sfx('ares/plasma-burst'); c.burst(tx, ty, 16, 'plasma'); c.shake(0.2);
    for (let k = 0; k < arms; k++) bolt(c, tx, ty, tilt + k * TAU / arms, c.d(4, 9.5), { skin: 'plasma', r: c.d(8, 10) });
  } else {
    const fat = Math.round(c.d(21, 34));
    sight(c, x, y, aim, wait + 8, fat * 2, 900);
    yield* wind(c, P, i, aim, wait + 8, 58);
    snap(c, P, i, 'ares/gauss', 2.4);
    bolt(c, x, y, aim, c.d(13, 26), { skin: 'gauss', r: fat });
    if (c.s.hard > 0.7) {
      const again = c.aim(x, y);
      sight(c, x, y, again, 36, fat * 2, 900);
      yield* wind(c, P, i, again, 36, 40);
      snap(c, P, i, 'ares/gauss', 2);
      bolt(c, x, y, again, c.d(13, 26), { skin: 'gauss', r: fat });
    }
    /* the recoil jams it: for a moment the hand hangs inside the box */
    const home = P.h[i], b = box(c);
    P.h[i] = [clamp(home[0], b.l + 40, b.r - 40), home[1]]; c.burst(x, y, 10, 'smoke');
    yield 46;
    P.h[i] = home;
  }
}
const volley: Attack = {
  id: 'ares.volley', name: 'Four Hands', who: ['ares'], cue: 'weave', tone: 'red', rest: 75,
  ref: 'infernum AresLaserCannon/TeslaCannon/PlasmaCannon/PulseCannon BehaviorOverride.cs',
  *run(c) {
    const b = box(c), P = puppet(c, VOLLEY_GUNS, [[b.l - 70, 82], [b.l - 90, b.b - 40], [b.r + 90, b.b - 40], [b.r + 70, 82]]);
    const wait = Math.round(c.d(48, 36)), beat = Math.round(wait * 0.7);
    /* the caller: the next hand starts at 0.7 of a warning, and never while two telegraphs are still up */
    const up: number[] = []; let last = -beat;
    function* call(...hands: number[]): Script {
      while (c.s.t < last + beat || up.filter((t) => t > c.s.t).length + hands.length > 2) yield;
      last = c.s.t;
      for (const i of hands) { up.push(c.s.t + tell(c, i, wait)); c.go(shoot(c, P, i, wait)); }
    }
    yield 24;
    /* show it small: one count each, twice round */
    for (const i of [0, 3, 1, 2, 0, 3]) yield* call(i);
    yield 20;
    /* show it full: the same counts in pairs */
    for (const [i, j] of [[0, 2], [3, 1], [0, 3], [1, 2]]) yield* call(i, j);
    /* twist: the hands squeeze the box, then fire one after another, round it; harder, round again */
    yield wait; laugh(c); c.frame({ w: 490, h: 320, k: 0.08 }); c.sfx('ares/grab'); c.shake(0.35); yield 50;
    for (let k = 0, n = c.s.hard > 0.7 ? 2 : 1; k < n; k++) for (const i of [0, 1, 2, 3]) yield* call(i);
    yield wait + 60;
    c.frame({});
    hang(c, P); yield 20;
  }
};

/* ---------------------------------------------------------------- spin: turn with the star */
const spin: Attack = {
  id: 'ares.spin', name: 'Exo Star', who: ['ares'], cue: 'circle', tone: 'violet', rest: 110,
  ref: 'infernum AresBodyBehaviorOverride.cs:624-798',
  *run(c) {
    const P = puppet(c, 'laser', [[300, 230], [320, 500], [960, 500], [980, 230]]), m = mech(c);
    const cx = 640, cy = 372, N = Math.round(c.d(6, 9.4));
    /* he drops behind the box, core at its heart; the box becomes a dial */
    c.frame({ shape: 'CIRCLE', w: 420, h: 400, ticks: 40 });
    P.x = cx; P.y = cy; m.tz = 0.5; P.h = [[cx - 330, cy - 130], [cx - 320, cy + 140], [cx + 320, cy + 140], [cx + 330, cy - 130]];
    m.arms.forEach((r, i) => { r.ta = [Math.PI, 2.4, 0.74, 0][i]; });
    yield 34; laugh(c);
    const a0 = c.aim(cx, cy) + Math.PI / N;                      /* you start between two rays */
    let a = a0, va = 0, dir = c.r.sign();
    const W = Math.round(c.d(58, 44));
    const rays = Array.from({ length: N }, (_, i) => c.hz({ k: 'beam', skin: 'exolaser', x: cx, y: cy, a: a0 + i * TAU / N, len: 760, w: 12, warn: W, driven: true }));
    /* chevrons at the rim show which way it will turn */
    const arrows = (d: number, warn: number) => { for (let i = 0; i < N; i++) sight(c, cx + Math.cos(a + i * TAU / N + d * 0.16) * 150, cy + Math.sin(a + i * TAU / N + d * 0.16) * 150, a + i * TAU / N + d * (TAU / 4 + 0.16), warn, 3, 34); };
    arrows(dir, W);
    yield* c.over(W, (u) => { m.arms.forEach((r) => { r.charge = u; r.glow = 1; }); });
    c.sfx('beam/start'); c.shake(0.6); c.warp(cx, cy, 260, 30); c.flash(0.25, 'violet');
    const top = c.d(0.012, 0.027);
    const turn = (n: number, to: number) => c.over(n, () => {
      va += clamp(to - va, -top / 45, top / 45); a += va;
      rays.forEach((h, i) => { h.a = a + i * TAU / N; });
    });
    /* sparks: the side hands spit at you while the star turns, so you cannot park */
    const spit = c.go((function* (): Script {
      yield 70;
      for (let k = 0; ; k++) {
        const i = [1, 2, 0, 3][k % 4], r = m.arms[i], aim = c.aim(r.x, r.y);
        yield* wind(c, P, i, aim, 30, 18);
        snap(c, P, i, 'ares/laser', 0.6);
        const [x, y] = muzzle(r, aim);
        for (const d of c.s.hard > 0.7 ? [-0.32, 0, 0.32] : [0]) bolt(c, x, y, aim + d, c.d(2.8, 5), { skin: 'spark', r: 7 });
        yield Math.round(c.d(26, 4));
      }
    })());
    let shed = true;
    c.go((function* (): Script {
      yield 60;
      for (let n = 0; spit.done === false; n++) {
        if (shed) for (let k = n % 2; k < N; k += 2) bolt(c, cx, cy, a + (k + 0.5) * TAU / N, c.d(1.5, 3.4), { skin: 'spark', r: c.d(7, 10), warn: 16 });
        yield Math.round(c.d(84, 26));
      }
    })());
    for (let pass = 0; pass < 3; pass++) {
      yield* turn(pass === 2 ? 130 : 190, dir * top * (pass === 2 ? 1.2 : 1));
      if (pass === 2) break;
      yield* turn(45, 0);                                       /* the stall is the cue */
      spit.wait = 80; shed = false; m.soft = 0.6; c.pose(m, 'open'); c.sfx('ares/vent');      /* and the core opens: cut it at the hub */
      c.sfx('ares/reverse'); c.s.emit('cue', { s: 'circle', tone: 'violet', t: 40 }); c.flash(0.18, 'violet'); laugh(c);
      dir = -dir; arrows(dir, 34);
      yield 34;
      m.soft = 0; shed = true; c.pose(m, 'fire');
    }
    spit.done = true;
    rays.forEach((h) => { h.driven = false; h.on = h.t - h.warn; h.off = 16; });
    c.sfx('beam/end');
    yield 24; c.frame({}); yield 24;
    hang(c, P); yield 20;
  }
};

/* ---------------------------------------------------------------- fence: thread the chain */
const fence: Attack = {
  id: 'ares.fence', name: 'Tesla Net', who: ['ares'], cue: 'gap', tone: 'cyan', rest: 88,
  ref: 'infernum AresTeslaOrb.cs:13-192',
  *run(c) {
    const b0 = box(c), P = puppet(c, 'tesla', [[b0.l - 120, b0.t + 90], [b0.l - 120, b0.cy + 70], [b0.r + 120, b0.cy + 70], [b0.r + 120, b0.t + 90]]), m = mech(c);
    const chains: { orbs: Hz[]; door: number }[] = [], v = c.d(1.6, 2.7);
    const orb = (x: number, y: number, vx: number, vy: number, life: number): Hz => c.hz({ k: 'orb', skin: 'tesla', x, y, vx, vy, r: 10, warn: 34, on: life, off: 12 });
    /* the net: one beat for every chain, one door in each, never the same door twice */
    const hard = c.s.hard > 0.7, haste = hard ? 0.68 : 1, BEAT = Math.round(c.d(98, 84) * haste), FLICK = Math.round(c.d(48, 30)), BITE = Math.round(c.d(44, 62));
    c.go((function* (): Script {
      for (;;) {
        for (const ch of chains) {
          if (ch.orbs[0].dead) continue;
          const n = ch.orbs.length - 1;
          ch.door = (ch.door + 1 + c.r.int(n - 1)) % n;
          for (let i = 0; i < n; i++) if (i !== ch.door) c.hz({ k: 'arc', skin: 'tesla', x: ch.orbs[i].x, y: ch.orbs[i].y, x2: ch.orbs[i + 1].x, y2: ch.orbs[i + 1].y, from: ch.orbs[i].id, to: ch.orbs[i + 1].id, w: 8, warn: FLICK, on: BITE, off: 6 });
          /* one node of each net spits at you while it arms */
          for (let k = 0, q = hard ? 4 : Math.round(c.d(0.7, 2)); k < q; k++) {
            const o = ch.orbs[c.r.int(ch.orbs.length)];
            if (Math.hypot(o.x - c.p.x, o.y - c.p.y) > 90) bolt(c, o.x, o.y, c.aim(o.x, o.y) + (k ? c.r.range(-0.24, 0.24) : 0), c.d(2.2, 6.2), { skin: 'spark', r: 7, warn: hard ? 18 : 24 });
          }
        }
        c.sfx('ares/tesla');
        yield BEAT;
      }
    })());
    function* weave(side: number): Script {
      const hand = side < 0 ? 1 : 2, b = box(c), x = side < 0 ? b.l - 20 : b.r + 20, a = side < 0 ? 0 : Math.PI;
      yield* wind(c, P, hand, a, 40);
      snap(c, P, hand, 'ares/tesla');
      const home = P.h[hand];
      c.go((function* (): Script { P.h[hand] = [side < 0 ? b.l + 24 : b.r - 24, home[1]]; yield 44; P.h[hand] = home; })());
      const ys = hard ? [-186, -124, -62, 0, 62, 124, 186] : [-184, -62, 62, 184];
      chains.push({ orbs: ys.map((dy, i) => orb(x + (i % 2) * 34 * side, b.cy + dy, -side * v, 0, Math.round((b.w + 70) / v))), door: c.r.int(ys.length - 1) });
    }
    yield 20;
    const first = c.r.sign();
    for (let n = 0; n < (hard ? 5 : 4); n++) { c.go(weave(n % 2 ? -first : first)); yield Math.round(c.d(122, 82) * haste); }
    /* twist: he tips the box and drops a chain from above */
    c.frame({ a: 0.1 * first, k: 0.06 }); c.sfx('ares/grab'); c.shake(0.35);
    P.h[0] = [b0.l - 40, 88]; P.h[3] = [b0.r + 40, 88];
    c.go(wind(c, P, 0, Math.PI / 2, 40)); yield* wind(c, P, 3, Math.PI / 2, 40);
    snap(c, P, 0, 'ares/tesla'); snap(c, P, 3, 'ares/tesla');
    {
      const b = box(c), xs = hard ? [-290, -206, -122, -38, 46, 130, 214, 290] : [-290, -174, -58, 58, 174, 290];
      chains.push({ orbs: xs.map((dx, i) => orb(b.cx + dx, b.t - 6 - (i % 2) * 34, 0, v * 0.8, Math.round((b.h + 40) / (v * 0.8)))), door: c.r.int(xs.length - 1) });
    }
    yield 250;
    c.frame({});
    hang(c, P); m.arms.forEach((r) => { r.glow = 0.3; }); yield 30;
  }
};

/* ---------------------------------------------------------------- blades */
/** one cut: the sector is outlined while the arm winds back against it, then the blade crosses it; the sector bites while it does */
function* slash(c: Ctx, P: Puppet, i: number, to: number, dir: number, warn: number, spread: number, len: number): Script {
  const r = mech(c).arms[i], [px, py] = P.h[i];
  c.hz({ k: 'cone', skin: 'slash', x: px, y: py, a: to, spread, len, warn, on: 14, off: 8 });
  r.swing = 0;
  const from = to - dir * spread, back = from - dir * 1.1, a0 = r.a;
  yield* c.over(warn, (u) => { const e = 1 - (1 - u) ** 3; r.a = r.ta = a0 + (back - a0) * e; r.charge = u; P.off[i] = [-Math.cos(to) * 30 * e, -Math.sin(to) * 30 * e]; });
  c.sfx('ares/katana'); c.shake(0.3, to); r.charge = 0;
  yield* c.over(14, (u) => { r.a = r.ta = back + (to + dir * spread - back) * (1 - (1 - u) ** 6); r.swing = u; P.off[i] = [Math.cos(to) * 60 * u, Math.sin(to) * 60 * u]; });
  c.burst(px + Math.cos(to) * len * 0.6, py + Math.sin(to) * len * 0.6, 10, 'slash', to);
  r.swing = 1;
  /* the wave off the edge */
  const tip = Math.min(150, len * 0.4), x = px + Math.cos(to) * tip, y = py + Math.sin(to) * tip, n = Math.round(c.d(1, 2.6)) * 2 - 1;
  if (Math.hypot(x - c.p.x, y - c.p.y) > 70) for (let k = 0; k < n; k++) bolt(c, x, y, to + (k - (n - 1) / 2) * 0.3, c.d(2.6, 8), { skin: 'spark', r: c.d(7, 11) });
  /* and the arm stays out, stuck, for whoever dares */
  const home = P.h[i], b = box(c);
  P.h[i] = [clamp(px + Math.cos(to) * 120, b.l + 30, b.r - 30), clamp(py + Math.sin(to) * 120, b.t + 20, b.b - 30)];
  P.off[i] = [0, 0];
  yield 4;
  r.swing = -1;                                                 /* a lit blade must never hang there doing nothing */
  yield Math.round(c.d(20, 14));
  P.h[i] = home;
}
const katana: Attack = {
  id: 'ares.katana', name: 'Four Blades', who: ['ares'], cue: 'dash', tone: 'red', rest: 75,
  ref: 'wotm AresBodyEternity.KatanaSlashes.cs:1-211',
  *run(c) {
    const b = box(c), high: Pt[] = [[b.cx - 290, 86], [b.cx - 100, 86], [b.cx + 100, 86], [b.cx + 290, 86]];
    const P = puppet(c, 'katana', high), m = mech(c);
    /* unsheathe */
    m.arms.forEach((r) => { r.ta = -Math.PI / 2; });
    yield 24; c.sfx('ares/unsheathe'); m.arms.forEach((r) => { r.swing = 0; c.burst(r.x, r.y, 8, 'spark'); });
    yield 20;
    const warn = Math.round(c.d(52, 38)), half = c.d(74, 144), late = Math.round(c.d(26, 8));
    const flip = c.r() < 0.5, H = (i: number): number => flip ? 3 - i : i;
    function* cut(i: number, wait: number): Script {
      yield wait;
      const [x, y] = P.h[i], to = c.aim(x, y) + c.r.range(-0.04, 0.04), d = Math.hypot(c.p.x - x, c.p.y - y);
      yield* slash(c, P, i, to, x < 640 ? 1 : -1, warn, Math.min(0.5, Math.atan2(half, d)), clamp(d + 130, 340, 640));
    }
    /* small: one blade each side; full: pairs; then the hands come down the sides and cut level */
    for (const i of [H(0), H(3)]) { c.go(cut(i, 0)); yield warn + Math.round(c.d(30, 10)); }
    const topPairs = c.r.shuffle([[H(0), H(3)], [H(1), H(2)], [H(3), H(0)]]);
    for (const [i, j] of topPairs) { c.go(cut(i, 0)); c.go(cut(j, late)); if (c.s.hard > 0.7) c.go(cut(i === 1 || i === 2 ? H(3) : H(1), 22)); yield warn + Math.round(c.d(48, 30)); }
    P.h = [[b.l - 104, b.cy - 60], [b.l - 104, b.cy + 80], [b.r + 104, b.cy + 80], [b.r + 104, b.cy - 60]];
    yield 34;
    for (const [i, j] of c.r.shuffle([[H(0), H(2)], [H(3), H(1)]])) { c.go(cut(i, 0)); c.go(cut(j, late)); yield warn + Math.round(c.d(50, 32)); }
    /* twist: the outer hands seize the box and squeeze it; the inner two cross it and leave the cuts burning */
    c.frame({ w: 500, h: 360, k: 0.08 }); c.sfx('ares/grab'); c.shake(0.4); laugh(c);
    P.h = [[386, b.cy], [398, b.t + 8], [882, b.t + 8], [894, b.cy]];
    yield 40;
    const n = box(c), lines = [[1, n.l, n.t, n.r, n.b], [2, n.r, n.t, n.l, n.b]];
    for (const [i, x, y, x2, y2] of lines) {
      const a = Math.atan2(y2 - y, x2 - x), len = Math.hypot(x2 - x, y2 - y), dir = i === 1 ? 1 : -1;
      P.h[i] = [x, y];
      c.hz({ k: 'beam', skin: 'katana', x, y, a, len, w: 22, warn: warn + 8, on: 6, off: 0 });
      c.hz({ k: 'beam', skin: 'fire', x, y, a, len, w: 12, warn: warn + 14, on: Math.round(c.d(100, 150)), off: 20 });
      const r = m.arms[i];
      c.go((function* (): Script {
        r.swing = 0;
        yield* c.over(warn + 8, (u) => { r.a = r.ta = a - dir * 1.2 * u; r.charge = u; });
        yield* c.over(6, (u) => { r.a = r.ta = a - dir * 1.2 * (1 - u); r.swing = u; });
        r.charge = 0;
      })());
    }
    yield warn + 8;
    c.sfx('ares/katana'); c.shake(0.6); c.flash(0.3, 'red');
    /* blades away, the lines burn on: cut the hands between them */
    yield 6; m.arms.forEach((r) => { r.swing = -1; });
    P.h = [[386, n.cy - 20], [n.cx - 100, n.t + 30], [n.cx + 100, n.t + 30], [894, n.cy - 20]];
    yield Math.round(c.d(44, 50));
    c.frame({});
    hang(c, P); yield 20;
  }
};

/* ---------------------------------------------------------------- superslash: step out of the outline */
/** a crescent out of the depth: the outline shrinks onto exactly where it will cut */
function* crescent(c: Ctx, lx: number, ly: number, dir: number, warn: number, R: number): Script {
  const h = c.hz({ k: 'ring', skin: 'slash', x: lx - Math.cos(dir) * R, y: ly - Math.sin(dir) * R, r: R, w: c.d(26, 34), gaps: [dir + Math.PI, Math.PI - 0.8], warn, on: 7, off: 9, driven: true });
  c.sfx('ares/whoosh', 0.5);
  yield* c.over(warn - 1, (u) => { const s = 1 + 1.4 * (1 - u) ** 2; h.r = R * s; h.x = lx - Math.cos(dir) * h.r; h.y = ly - Math.sin(dir) * h.r; });
  h.r = R; h.x = lx - Math.cos(dir) * R; h.y = ly - Math.sin(dir) * R; h.driven = false; h.vx = h.vy = 0;
  yield;
  c.sfx('ares/katana'); c.shake(0.3, dir); c.burst(lx, ly, 10, 'slash', dir);
}
const superslash: Attack = {
  id: 'ares.superslash', name: 'Depth Slashes', who: ['ares'], cue: 'move', tone: 'orange', rest: 100,
  ref: 'infernum AresBodyBehaviorOverride.cs:878-950',
  *run(c) {
    const b = box(c), far: Pt[] = [[500, 190], [560, 300], [720, 300], [780, 190]];
    const P = puppet(c, 'katana', far), m = mech(c);
    const warn = Math.round(c.d(52, 38)), haste = c.s.hard > 0.7 ? 0.8 : 1;
    const recede = () => { m.tz = 2.4; P.y = 190; P.h = far; m.arms.forEach((r) => { r.swing = 0; r.ta = -Math.PI / 2; }); };
    const flick = (k: number) => { const r = m.arms[[0, 3, 1, 2][k % 4]]; r.kick = 1; r.swing = (k % 2); r.a = r.ta = Math.PI / 2 + (k % 2 ? 0.9 : -0.9); };
    recede(); laugh(c);
    yield 46;
    /* five, on your heels */
    let dir = c.r.range(0, TAU);
    for (let k = 0, n = Math.round(c.d(5, 8)); k < n; k++) {
      dir += TAU * 0.4;
      c.go(crescent(c, clamp(c.p.x, b.l + 20, b.r - 20), clamp(c.p.y, b.t + 20, b.b - 20), dir, warn, 150));
      flick(k);
      yield Math.round(c.d(30, 22) * haste);
    }
    yield warn + 6;
    /* he lunges through to the glass with both blades: take them */
    m.tz = 0; P.y = HY + 20; c.sfx('ares/lunge'); c.shake(0.5); c.warp(640, 200, 360, 30);
    P.h = [[b.l + 60, b.t + 70], [b.cx - 90, b.cy], [b.cx + 90, b.cy], [b.r - 60, b.t + 70]];
    m.arms.forEach((r) => { r.ta = Math.PI / 2; r.swing = -1; });
    yield 112;
    recede(); laugh(c);
    c.frame({ a: 0.11 * c.r.sign(), k: 0.06 });
    yield 36;
    /* seven, drawing a star you can stand inside */
    const spin0 = c.r.range(0, TAU), way = c.r.sign();
    for (let k = 0; k < 7; k++) {
      const a = spin0 + way * k * TAU * (2 / 6), n = box(c);
      if (k < 6) c.go(crescent(c, n.cx + Math.cos(a) * 140, n.cy + Math.sin(a) * 110, a, warn, 120));
      else c.go(crescent(c, c.p.x, c.p.y, a + Math.PI / 2, warn + 10, 170));
      flick(k);
      yield Math.round(c.d(22, 15) * haste);
    }
    yield warn + 30;
    c.frame({});
    hang(c, P);
    const n = box(c);
    P.h = [[n.cx - 130, n.cy + 30], [n.cx - 46, n.cy + 70], [n.cx + 46, n.cy + 70], [n.cx + 130, n.cy + 30]];
    c.sfx('ares/jam'); c.shake(0.4);
    yield 80;
  }
};

/* ---------------------------------------------------------------- orb: leave before it bursts */
const sphere: Attack = {
  id: 'ares.orb', name: 'Tesla Sphere', who: ['ares'], cue: 'move', tone: 'cyan', rest: 110,
  ref: 'wotm AresBodyEternity.LargeTeslaOrbBlast.cs:1-216',
  *run(c) {
    const ox = 640, oy = 226, P = puppet(c, 'tesla', [[ox - 200, oy - 30], [ox - 150, oy + 70], [ox + 150, oy + 70], [ox + 200, oy - 30]]), m = mech(c);
    P.y = 84;
    m.arms.forEach((r) => { r.ta = Math.atan2(oy - (r.y), ox - r.x); });
    yield 30;
    const orb = c.hz({ k: 'orb', skin: 'tesla', x: ox, y: oy, r: 18, warn: 40 }), R = c.d(92, 116);
    let dip = -1;
    const feed = c.go((function* (): Script {
      for (let t = 0; ; t++) {
        m.arms.forEach((r, i) => { r.ta = Math.atan2(orb.y - r.y, orb.x - r.x); r.charge = 0.5 + 0.5 * Math.sin(t / 9 + i); P.h[i] = dip === i ? [ox + (i < 2 ? -1 : 1) * (orb.r + 62), oy + (i === 0 || i === 3 ? -20 : 90)] : [ox + (i < 2 ? -1 : 1) * (i === 0 || i === 3 ? 410 : 250), i === 0 || i === 3 ? 84 : 70]; });
        if (t % 26 === 0) { c.sfx('ares/tesla', 0.4); c.burst(orb.x, orb.y, 8, 'spark'); }
        yield;
      }
    })());
    yield* c.over(90, (u) => { orb.r = lerp(18, R * 0.55, u); });
    /* throws on the beat, and it drinks the air: a pull, never into the sphere */
    const beat = Math.round(c.d(44, 32)), T = beat * 8;
    c.sfx('ares/inhale'); c.warp(ox, oy, 340, 60);
    for (let i = 0; i < T; i++) {
      orb.r = lerp(R * 0.55, R, i / T);
      const dx = ox - c.p.x, dy = oy - c.p.y, d = Math.hypot(dx, dy);
      if (d > orb.r + 90) { c.p.x += dx / d * 0.7; c.p.y += dy / d * 0.7; }
      if (i % beat === 0) {
        dip = (i / beat) % 2 ? [1, 2, 0, 3][((i / beat) >> 1) % 4] : -1;
        const a = c.aim(ox, oy), k = (i / beat) % 2 ? 1 : -1;
        for (const off of i / beat < 3 ? [k * 0.5] : [-0.6, 0.6]) {
          const q = a + off, v = c.d(2.6, 3.8);
          c.hz({ k: 'orb', skin: 'tesla', x: ox + Math.cos(q) * orb.r, y: oy + Math.sin(q) * orb.r, vx: Math.cos(q) * 0.3, vy: Math.sin(q) * 0.3, ax: Math.cos(q) * 0.13, ay: Math.sin(q) * 0.13, max: v, r: 9, turn: 0.022, home: 34, warn: 20 });
        }
        c.sfx('ares/tesla'); c.warp(ox, oy, orb.r + 90, 18);
      }
      yield;
    }
    /* collapse, then three rings; the lines show where the holes will travel */
    const g = Math.PI / 2, way = c.r.sign(), hw = c.d(0.27, 0.2), gaps = [0, 1, 2].map((k) => [g + way * (0.62 - k * 0.42), g - way * (1.0 - k * 0.42)]);
    c.frame({ w: 720, k: 0.1 }); c.sfx('ares/charge'); c.s.emit('cue', { s: 'gap', tone: 'cyan', t: 40 });
    for (const q of gaps[0]) sight(c, ox, oy, q, 55, 40, 460);
    yield* c.over(55, (u) => { orb.r = lerp(R, 20, u * u); m.arms.forEach((r) => { r.charge = u; }); });
    orb.on = orb.t - orb.warn; orb.off = 6;
    feed.done = true; dip = -1;
    for (let k = 0; k < 3; k++) {
      c.hz({ k: 'ring', skin: 'tesla', x: ox, y: oy, r: 24, gr: c.d(2.8, 3.8), w: 14, va: k === 2 ? -way * 0.004 : 0, gaps: [gaps[k][0], hw, gaps[k][1], hw], warn: 0, on: 150, off: 10 });
      if (k < 2) for (const q of gaps[k + 1]) sight(c, ox, oy, q, 34, 30, 460);
      c.sfx('ares/burst'); c.shake(0.5); c.flash(0.25, 'cyan'); c.warp(ox, oy, 480, 30); c.burst(ox, oy, 30, 'spark');
      m.arms.forEach((r, i) => { r.kick = 1; r.vx += (i < 2 ? -1 : 1) * 20; r.vy -= 14; r.charge = 0; });
      yield 34;
    }
    yield 90;
    c.frame({});
    hang(c, P); yield 30;
  }
};

/* ---------------------------------------------------------------- nuke: hit it back */
/** the best hit in the fight: it went home */
function* cracked(c: Ctx, P: Puppet, last: boolean): Script {
  const m = mech(c);
  c.sfx('nuke/boom'); c.sfx('ares/hurt'); c.shake(1); c.flash(0.7, 'gold'); c.ring(m.x, m.y, 420, 'gold'); c.ring(m.x, m.y, 240, 'white'); c.warp(m.x, m.y, 520, 45);
  c.burst(m.x, m.y, 70, 'boom'); c.s.emit('debris', { x: m.x, y: m.y, n: 24, tone: 'gold' }); c.s.emit('impact', { x: m.x, y: m.y, n: 3, s: 'boom', tone: 'gold' });
  m.vy = -12; m.hurt = 1;
  c.pose(m, 'hurt'); if (last) hang(c, P);
  m.arms.forEach((r, i) => { r.vx = (i < 2 ? -1 : 1) * 24; r.vy = -16; r.kick = 1; });
  for (let i = 0; i < (last ? 3 : 6); i++) { c.burst(m.x + c.r.range(-70, 70), m.y + c.r.range(-30, 60), 10, 'boom'); c.shake(0.2); yield last ? 8 : 14; }
  c.pose(m, 'idle');
}
/** one warhead: it follows, it can be sent home; left alone it parks and takes the box with it */
function* warhead(c: Ctx, P: Puppet, x: number, y: number, speed: number, feint?: boolean, last = false): Script {
  const a = c.aim(x, y), warn = feint === undefined ? 26 : 52;
  const h = c.hz({ k: 'orb', skin: 'nuke', tone: 'gold', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 20, turn: 0.035, home: 9999, warn, bat: true, cull: 500, len: 30 });   /* len = what it deals when sent home */
  c.sfx('nuke/fly');
  if (feint) {                                                  /* the false one of the pair: it goes faint and drifts out */
    yield warn - 2;
    h.warn = 1e9; h.skin = 'holo'; h.bat = false; h.turn = 0; c.sfx('ares/feint');
    yield 90;
    h.dead = true; c.burst(h.x, h.y, 10, 'spark');
    return;
  }
  const fuse = Math.round(c.d(230, 190));
  const ring = c.hz({ k: 'ring', skin: 'light', tone: 'gold', x, y, r: 170, w: 2, warn: 1e9, driven: true });
  for (let i = 0; i < fuse && !h.batted; i++) {
    ring.t = ring.warn * 0.7; ring.x = h.x; ring.y = h.y; ring.r = lerp(170, h.r + 8, i / fuse);
    if (i % Math.max(6, Math.round(30 * (1 - i / fuse))) === 0) c.sfx('nuke/beep', 0.5);
    if (i % Math.round(c.d(120, 46)) === 40 && Math.hypot(h.x - c.p.x, h.y - c.p.y) > 110) for (let k = 0, q = Math.round(c.d(4, 10)), a0 = c.aim(h.x, h.y); k < q; k++) bolt(c, h.x, h.y, a0 + k * TAU / q, c.d(2, 4.2), { skin: 'spark', tone: 'gold', r: 7, warn: 16 });
    yield;
  }
  ring.dead = true;
  if (!h.batted) {
    /* it parks away from you; only the far corners are outside the circle */
    const b = box(c), side = c.p.x < b.cx ? -1 : 1, lx = b.cx - side * 100, ly = b.cy, W = Math.round(c.d(96, 74));
    h.turn = 0;
    const blast = c.hz({ k: 'blast', skin: 'nuke', tone: 'gold', x: lx, y: ly, r: c.d(345, 372), warn: W, on: 9, off: 22 });
    c.sfx('nuke/lock'); c.s.emit('cue', { s: 'hide', tone: 'gold', t: 40 });
    for (let i = 0; i < W - 1 && !h.batted; i++) { h.vx = (lx - h.x) * 0.12; h.vy = (ly - h.y) * 0.12; if (i % 8 === 0) c.warp(h.x, h.y, 80, 10); yield; }
    if (!h.batted) {
      h.dead = true;
      yield;
      c.sfx('nuke/boom'); c.shake(1); c.flash(0.8, 'gold'); c.warp(lx, ly, 520, 40); c.ring(lx, ly, blast.r * 2, 'gold'); c.burst(lx, ly, 60, 'boom');
      return;
    }
    blast.dead = true;
  }
  mech(c).pose = 'idle';
  yield* c.until(() => h.dead, 120);
  if (h.batted) yield* cracked(c, P, last);
}
const nuke: Attack = {
  id: 'ares.nuke', name: 'Gauss Nuke', who: ['ares'], cue: 'bat', tone: 'gold', rest: 75,
  ref: 'wotm AresBodyEternity.NukeAoEAndPlasmaBlasts.cs:1-215, GaussNuke.cs',
  *run(c) {
    const home: Pt[] = [[250, 80], [430, 76], [850, 76], [1030, 80]];
    const P = puppet(c, ['gauss', 'plasma', 'plasma', 'gauss'], home), m = mech(c);
    function* launch(i: number, speed: number, wait: number, feint?: boolean, last = false): Script {
      const [x, y] = [P.h[i][0], P.h[i][1]];
      c.sfx('ares/gauss-charge');
      yield* wind(c, P, i, c.aim(x, y), wait, 70);
      snap(c, P, i, 'ares/gauss', 2.6);
      const [mx, my] = muzzle(m.arms[i]);
      yield* warhead(c, P, mx, my, speed, feint, last);
    }
    /* the two plasma hands keep you honest, slowly */
    const nag = c.go((function* (): Script {
      yield 90;
      for (let k = 0; ; k++) {
        const i = 1 + k % 2, r = m.arms[i], a = c.aim(r.x, r.y);
        yield* wind(c, P, i, a, 34, 20);
        snap(c, P, i, 'ares/plasma', 0.6);
        const [x, y] = muzzle(r, a);
        const n = Math.round(c.d(0, 2.4));
        for (let j = -n; j <= n; j++) bolt(c, x, y, a + j * 0.26, c.d(2.4, 6.5), { skin: 'plasma', tone: 'gold', r: 10 });
        yield Math.round(c.d(54, 8));
      }
    })());
    yield 16;
    yield* c.join(c.go(launch(3, c.d(2.1, 2.9), 60)));
    P.h = home.map((p) => [p[0], p[1]] as Pt); yield 24;
    yield* c.join(c.go(launch(0, c.d(2.5, 3.5), 44)));
    P.h = home.map((p) => [p[0], p[1]] as Pt); yield 24;
    /* the feint pair: one of them is light and nothing else */
    nag.done = true; laugh(c); P.h[0] = [350, 80]; P.h[3] = [930, 80];
    yield 20;
    const real = c.r() < 0.5 ? 0 : 3;
    const s = c.d(2.2, 3);
    yield* c.join(c.go(launch(0, s, 56, real !== 0, real === 0)), c.go(launch(3, s, 56, real !== 3, real === 3)));
    hang(c, P); yield 20;
  }
};

/* ---------------------------------------------------------------- background: watch the shadow */
const background: Attack = {
  id: 'ares.background', name: 'Core Overload', who: ['ares'], cue: 'hide', tone: 'orange', rest: 110, sig: true, lv: 1,
  ref: 'wotm AresBodyEternity.BackgroundCoreLaserBeams.cs:1-146, AresMissile.cs',
  *run(c) {
    const far: Pt[] = [[540, 190], [590, 290], [690, 290], [740, 190]];
    const P = puppet(c, ['laser', 'pulse', 'pulse', 'laser'], far), m = mech(c);
    const retreat = () => { m.tz = 3.7; P.x = 640; P.y = 215; P.h = far.map((p) => [p[0], p[1]] as Pt); m.arms.forEach((r) => { r.ta = -Math.PI / 2; r.charge = 0; }); };
    retreat(); laugh(c); c.sfx('ares/retreat');
    yield 40;
    const BW = c.d(112, 164), GAP = c.d(98, 68), v = c.d(3.7, 5), D = Math.round(c.d(70, 52));
    /** vertical: the band walks sideways and leaves a corridor along the top or bottom; else it walks down */
    /** gapSide 0 = a corridor along both walls */
    function* sweep(vertical: boolean, way: number, gapSide: number): Script {
      const b = box(c);
      const span = vertical ? b.h : b.w, lo = vertical ? b.t : b.l;
      const len = gapSide ? span + 30 - GAP : span - 2 * GAP, mid = gapSide > 0 ? lo - 30 + len / 2 : gapSide < 0 ? lo + GAP + len / 2 : lo + span / 2;
      const along = vertical ? b.w : b.h, from = (vertical ? b.cx : b.cy) - way * (along / 2 + BW / 2 + 6), path = along + BW + 12, n = Math.ceil(path / v);
      const at = (i: number) => from + way * path * Math.min(1, i / n);
      const zone = (o: Partial<Hz>) => c.hz({ k: 'zone', x: vertical ? from : mid, y: vertical ? mid : from, w: vertical ? BW : len, h: vertical ? len : BW, driven: true, ...o });
      const shadow = zone({ skin: 'field', warn: 1e9 });
      let ray: Hz | null = null;
      c.sfx('beam/shadow');
      for (let i = 0; i <= n + D; i++) {
        if (i === D) { ray = zone({ skin: 'deathray', warn: 0 }); c.sfx('beam/start'); c.shake(0.4); c.flash(0.2, 'orange'); m.arms.forEach((r) => { r.kick = 1; }); }
        shadow.t = shadow.warn - 3;
        for (const [h, j] of [[shadow, i], [ray, i - D]] as [Hz | null, number][]) if (h && !h.dead) { if (vertical) h.x = at(j); else h.y = at(j); }
        if (i === n) shadow.dead = true;
        if (ray) c.shake(0.05);
        m.arms.forEach((r, k) => { r.charge = i < D ? i / D : 1; r.glow = 1; r.ta = -Math.PI / 2 + Math.sin(i / 30 + k) * 0.4; });
        yield;
      }
      if (ray) (ray as Hz).dead = true;
      c.sfx('beam/end');
    }
    /* missiles: a mark, then what falls on it */
    let rain = true;
    c.go((function* (): Script {
      for (let k = 0; ; k++) {
        if (rain) {
          const b = box(c), W = Math.round(c.d(54, 40)), near = k % 2 === 0;
          const x = clamp(near ? c.p.x + c.r.range(-24, 24) : c.r.range(b.l, b.r), b.l + 16, b.r - 16), y = clamp(near ? c.p.y + c.r.range(-24, 24) : c.r.range(b.t, b.b), b.t + 16, b.b - 16);
          c.hz({ k: 'blast', skin: 'missile', x, y, r: c.d(28, 44), warn: W, on: 6, off: 10 });
          const sx = x + c.r.range(-160, 160);
          c.hz({ k: 'orb', skin: 'missile', x: sx, y: -20, vx: (x - sx) / W, vy: (y + 20) / W, r: 8, a: Math.atan2(y + 20, x - sx), warn: W, on: 0 });
          c.sfx('ares/missile', 0.35);
        }
        yield Math.round(c.d(34, 6));
      }
    })());
    const way = c.r.sign(), side = c.r.sign();
    yield* sweep(true, way, side);
    yield* sweep(true, -way, -side);
    /* he comes forward to reload: the hands are yours */
    rain = false; m.tz = 0; P.y = HY + 16; c.sfx('ares/lunge'); c.shake(0.35);
    const b = box(c);
    P.h = [[b.l + 50, b.t + 40], [b.cx - 130, b.cy - 20], [b.cx + 130, b.cy - 20], [b.r - 50, b.t + 40]];
    m.arms.forEach((r) => { r.ta = Math.PI / 2; r.charge = 0; r.glow = 0.4; });
    yield 100;
    retreat(); laugh(c);
    yield 30;
    /* twist: it walks down the middle, the way out is along either wall */
    rain = true;
    yield* sweep(false, 1, 0);
    rain = false;
    yield 20;
    hang(c, P); yield 40;
  }
};

/* ---------------------------------------------------------------- cyclone: jump the blades */
const cyclone: Attack = {
  id: 'ares.cyclone', name: 'Blade Cyclone', who: ['ares'], cue: 'dash', tone: 'red', rest: 75, sig: true,
  ref: 'wotm AresBodyEternity.KatanaCycloneDashes.cs:1-202',
  *run(c) {
    const P = puppet(c, 'katana', [[360, 130], [470, 200], [810, 200], [920, 130]]), m = mech(c);
    const R = c.d(88, 100);
    m.arms.forEach((r) => { r.swing = 0; r.ta = -Math.PI / 2; });
    laugh(c); c.sfx('ares/unsheathe');
    yield 40;
    /* out through a portal */
    let spinA = 0;
    const wheelArms = () => m.arms.forEach((r, i) => {
      const q = spinA + i * TAU / 4, ax = Math.cos(q) * 26, ay = Math.sin(q) * 26;
      r.tx = ax; r.ty = ay; r.x = m.x + ax; r.y = m.y + ay; r.vx = r.vy = 0; r.a = r.ta = q + 0.5; r.swing = -1;
    });
    P.on = false; c.sfx('ares/portal'); c.warp(m.x, m.y, 320, 36); c.ring(m.x, m.y, 220, 'red');
    yield* c.over(24, (u) => { spinA += 0.4 * u; m.vx = -40 * u * u; m.vy = 0; wheelArms(); });
    c.put(m, -400, 372, 0); c.shake(0.5);
    m.soft = 0.4;                                               /* brave: the hub is open as it screams past */
    function* cross(n: number, from: number): Script {
      const b = box(c), u = n / 8, W = Math.round(lerp(c.d(54, 40), c.d(46, 34), u)), v = lerp(c.d(17, 23), c.d(22, 30), u);
      const tilt = n < 3 ? 0 : (n % 2 ? 1 : -1) * (n < 6 ? 0.3 : 0.5 * ((n % 3) - 1));
      const a = (from > 0 ? 0 : Math.PI) + tilt, ux = Math.cos(a), uy = Math.sin(a);
      const qx = clamp(c.p.x, b.l + 60, b.r - 60), qy = clamp(c.p.y, b.t + 40, b.b - 40);
      const sx = qx - ux * 820, sy = qy - uy * 820;
      sight(c, sx, sy, a, W, R * 2, 1700);
      c.ring(qx - ux * (b.w / 2 + 40), qy - uy * (b.w / 2 + 40), R * 2, 'red'); c.sfx('ares/portal', 0.6);
      yield W;
      c.put(m, sx, sy, 0);
      const wheel = c.hz({ k: 'orb', skin: 'katana', x: sx, y: sy, r: R, driven: true, cull: 2000 });
      const edges = [0, 1, 2, 3].map((k) => c.hz({ k: 'beam', skin: 'katana', x: sx, y: sy, a: k * TAU / 4, len: R, w: 14, driven: true }));
      c.sfx('ares/dash'); c.shake(0.35, a);
      yield* c.over(Math.ceil(1640 / v), (_u, i) => {
        m.vx = ux * v; m.vy = uy * v; wheel.x = m.x + m.vx; wheel.y = m.y + m.vy;
        spinA += 0.34 * from; wheelArms();
        edges.forEach((e, k) => { e.x = wheel.x; e.y = wheel.y; e.a = spinA + k * TAU / 4; });
        if (i % 11 === 0) c.sfx('ares/katana', 0.4);
        if (i % 3 === 0) c.burst(wheel.x - ux * R, wheel.y - uy * R, 3, 'slash', a + Math.PI);
      });
      wheel.dead = true; for (const e of edges) e.dead = true; m.vx = m.vy = 0;
    }
    let from = c.r.sign();
    for (let n = 0; n < 9; n++) {
      const th = c.go(cross(n, from));
      from = -from;
      /* the next lane shows while this wheel is still leaving */
      if (n < 8) yield Math.round(lerp(c.d(116, 86), c.d(98, 68), n / 8)); else yield* c.join(th);
    }
    /* back, dizzy, blades dragging in the box */
    c.put(m, 640, -260, 0); P.on = true; c.sfx('ares/portal'); c.warp(640, 120, 360, 40);
    m.arms.forEach((r) => { r.x = 640; r.y = -200; });
    hang(c, P); c.shake(0.6);
    yield 40;
  }
};

/* ---------------------------------------------------------------- precision: keep walking */
const precision: Attack = {
  id: 'ares.precision', name: 'Precision Blasts', who: ['ares'], cue: 'move', tone: 'red', rest: 180, sig: true, lv: 2,
  ref: 'infernum AresBodyBehaviorOverride.cs:952-1197, AresPrecisionBlast.cs',
  *run(c) {
    const b0 = box(c), corners: Pt[] = [[110, 84], [420, 70], [860, 70], [1170, 84]];
    const P = puppet(c, ['laser', 'tesla', 'plasma', 'gauss'], corners), m = mech(c);
    const tone: Tone = 'red';
    laugh(c); c.say('no more experiments.', 110);
    yield 60;
    const N = 11; let down = -1;
    for (let n = 0; n < N; n++) {
      const u = n / (N - 1), W = Math.round(lerp(c.d(48, 36), c.d(38, 30), u)), beat = Math.round(lerp(c.d(62, 44), c.d(38, 25), u));
      /* small: one diagonal pair; full: all four cross on you; twist: the other pair leads your step */
      const hands = (n < 3 ? (n % 2 ? [1, 3] : [0, 2]) : [0, 1, 2, 3]).filter((i) => i !== down);
      const lx = c.p.x, ly = c.p.y, lead = n >= 6 ? 16 : 0;
      for (const i of hands) {
        const [hx, hy] = P.h[i], ahead = lead && (i === 1 || i === 3);
        const tx = ahead ? lx + (c.p.x - lx + ((c.s.F.fx || 0) * (c.s.moving ? 1 : 0))) * lead * 3 : lx, ty = ahead ? ly + ((c.s.F.fy || 0) * (c.s.moving ? 1 : 0)) * lead * 3 : ly;
        const a = Math.atan2(ty - hy, tx - hx), x = hx + Math.cos(a) * MUZZLE, y = hy + Math.sin(a) * MUZZLE;
        const side = c.s.hard > 0.5 && n >= 3 && (i === 0 || i === 3) ? c.d(0.42, 0.2) : 0;
        for (const d of side ? [-side, 0, side] : [0]) c.hz({ k: 'beam', skin: 'deathray', tone, x, y, a: a + d, len: 1000, w: c.d(13, 20), warn: W, on: 6, off: 7 });
        const r = m.arms[i];
        r.ta = a;
        c.go((function* (): Script { yield* c.over(W, (k) => { r.charge = k; P.off[i] = [-Math.cos(a) * 26 * k, -Math.sin(a) * 26 * k]; }); snap(c, P, i, 'ares/' + r.gun, 0.8); })());
      }
      c.sfx('ares/lock', 0.6);
      /* molten metal where the lines meet */
      c.go((function* (): Script { yield W; c.shake(0.3); c.hz({ k: 'blast', skin: 'fire', tone: 'orange', x: lx, y: ly, r: c.d(22, 40), warn: 34, on: Math.round(c.d(120, 260)), off: 24 }); c.burst(lx, ly, 14, 'fire'); })());
      if (n === 7) { c.frame({ w: 560, h: 360, k: 0.05 }); c.sfx('ares/grab'); c.sfx('ares/vent'); m.soft = 0.6; c.pose(m, 'open'); }
      /* brave: after every third volley the hand nearest you jams and falls into the box */
      if (n % 3 === 2) {
        const i = [0, 1, 2, 3].reduce((a, k) => Math.abs(P.h[k][0] - lx) < Math.abs(P.h[a][0] - lx) ? k : a, 0);
        down = i;
        c.go((function* (): Script {
          yield W + 4;
          const home = P.h[i], b = box(c), r = m.arms[i];
          P.h[i] = [clamp(home[0], b.l + 70, b.r - 70), b.t + 84]; r.k = 0.22; r.glow = 0.3; c.sfx('ares/jam'); c.burst(home[0], home[1], 10, 'smoke');
          yield 58;                                             /* 18 to fall, 40 to cut */
          P.h[i] = home; r.k = 0.12; r.glow = 1; down = -1;
        })());
      }
      m.heat = u;
      /* overheating: slag off the core, up and then down on you */
      for (let k = 0, q = Math.round(c.d(0.6, 5.4)); k < q; k++) c.hz({ k: 'orb', skin: 'fire', tone: 'orange', x: m.x + c.r.range(-30, 30), y: m.y - 20, vx: c.r.range(-5, 5), vy: c.r.range(-7, -3), ay: 0.2, max: c.d(7, 11), r: c.d(8, 11) });
      yield beat;
    }
    yield 50;
    /* everything locks up, smoking, in the box */
    m.heat = 1; c.sfx('ares/overheat'); c.shake(0.7); c.flash(0.3, 'red'); c.frame({});
    hang(c, P); P.y = HY + 30;
    for (let i = 0; i < 4; i++) { yield 12; m.arms.forEach((r) => c.burst(r.x, r.y, 6, 'smoke')); }
    m.heat = 0.6;
  }
};

export const ARES: Attack[] = [volley, spin, fence, katana, superslash, sphere, nuke, background, cyclone, precision];
