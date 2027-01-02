/* The dark, without a picture: you, the maze, and what was left in the bulb.
   Pure: no DOM, no clock, no three.js. The renderer reads the state and the events.

   It follows you. Its steps come from behind, and stop a step after yours. In your beam it hangs still, and the lamp overheats
   while you hold it there; look away and it comes on, a little closer every time. It wades through the water but does not climb.
   It cannot enter a vent: it walks along outside, bangs on it, waits at the end and reaches in. From the second breaker on it can.
   Once you have met it, the light only holds it between two blinks of the lamp, and with every breaker they come sooner: at each one it is a step nearer, and it does not go away by itself.
   Walk right at it and the lamp goes out: you are past it, and it is behind you. You are slow. Nothing you climb or hop needs quick fingers. Why: plans/dark-3d/research/fear.md */
import { BREAKERS, C, CHAIR, DOOR, GRILLES, H, PATROL, PILLAR, POOL, SEATS, START, STONES, W, at, bolted, cellOf, floorAt, grille, isDuct, key, mid, open, reach, roof, route, sees, trace, zone } from './map.ts';
import type { Spot, Walker } from './map.ts';

export const TUNE = {
  walk: 1.9, run: 3.2, duck: 1.2, wade: 1.05, body: 0.34, eye: 1.62, duckEye: 0.72, use: 2,
  hop: 4.1, pull: 9.5, step: 0.45, ledge: 1.75, lift: 1.3,   /* m/s up, m/s² down, m you step over, m you can climb, m/s climbing */
  follow: 2.5, hunt: 3, squeeze: 1, reach: 1.1, wait: 4.5,   /* squeeze: it in a vent */
  grab: 2, slowgrab: 1.8,                   /* m its arm reaches into a vent, s it takes */
  sight: 18, dark: 3,                       /* m a hunting one sees you at: lamp lit, lamp out */
  loud: 16, soft: 5, crawl: 1.5,            /* m your steps carry: running, walking, in a vent */
  beam: 0.5, far: 12,                       /* the part of the light that holds it: half angle, m */
  heat: 4.5, cool: 9, dead: 5.5,            /* s of holding until the lamp dies, s to cool, s it stays out */
  late: 16, shy: 5, mercy: 30, spare: 25,              /* s until it wakes by itself, s from waking to the first time it comes, and to the first time it rushes you, s after a catch in which it only blinks behind you */
  gap: 6.5, rush: 2.8,                      /* m it keeps behind you at first, and the gap at which it stops keeping it */
  creep: 0.13, chase: 0.42, blind: 0.75,    /* m/s the gap shrinks: you walk, you run, your lamp is out */
  shove: 1.9, calm: 1.6,                    /* m/s the gap grows while you hold it, s of holding that end a hunt */
  stare: 1.1, close: 5,                     /* when it stands in your way: s in your light, or m, until the lamp blinks */
  gone: [8, 10, 9, 8, 7],                   /* s of quiet after it leaves, by breakers thrown */
  honest: 3, vents: 2,                      /* from this many breakers on it makes no hum; from this many on it follows you into vents */
  twitch: [2.6, 2.1, 1.7, 1.35, 1.1], stride: 0.75, past: 2.6,   /* s in your light between two of its steps, by breakers thrown, m of one step, m from which you walk through it */
  drag: 2.6, caught: 1.1,                   /* s it has you: the first time it drags you off, later only this */
  /* endless: the lamp heats twice as fast after `hotter` m walked (never past `hottest` times), a thrown breaker stays on `lapse` s */
  hotter: 250, hottest: 4, lapse: 120
};
export type Mood = /** far ahead, across your way, on all fours */ 'cross' | 'off' | 'gone' | /** in your way, waiting */ 'stand' | 'stalk' | 'hunt' | 'peer';
export type Ev = 'step' | 'foestep' | 'breaker' | 'dead' | 'found' | 'wake' | 'held' | 'peer' | 'lampout' | 'lampin' | 'sign' | 'breath' | 'bang' | 'blink' | 'left' | 'caught' | 'back' | 'locked' | 'open' | 'through'
  | 'twitch' | 'shake' | 'growl' | 'drop' | 'hop' | 'climb' | 'land' | 'splash' | 'grille' | 'bolted';
export interface Input { /** -1..1, in the camera's own axes */ fwd: number; side: number; run: boolean; yaw: number; use?: boolean; /** lamp on or off */ lamp?: boolean; jump?: boolean; }
export interface Foe { mood: Mood; x: number; y: number; z: number; yaw: number; d: number; walked: number; /** in your light: it does not move */ held: boolean; /** from the ceiling, head down */ hang: boolean; /** on its belly in a vent */ flat: boolean; /** about to move in your light */ shake: boolean; t: number; }

export function makeSim(seed = 11, endless = false) {
  const you = { x: START.x, y: 0, z: START.z, yaw: 0, eye: TUNE.eye, walked: 0, speed: 0, duct: false, wet: false, /** s in the water */ soaked: 0, vy: 0, air: false, climb: null as null | { x: number; z: number; top: number } };
  const foe: Foe = { mood: 'off', x: 0, y: 0, z: 0, yaw: 0, d: 99, walked: 0, held: false, hang: false, flat: false, shake: false, t: 0 };
  const S = {
    t: 0, you, foe, thrown: [false, false, false, false], /** by GRILLES */ broken: GRILLES.map(() => false), found: false, open: 0, through: false,
    lamp: { on: true, heat: 0, dead: 0 }, menace: 0, /** m it keeps behind you */ gap: TUNE.gap, /** s since it woke */ awake: 0, /** where the last sign was */ sign: { x: 0, z: 0 }, /** the way it drags you */ drag: [] as Spot[], /** how often it had you: the maze changes with it */ times: 0,
    /** seconds left of being caught; you wake at `wake`, some way back */ caught: 0, wake: START as Spot, ev: [] as { k: Ev; n: number }[],
    step, done, place, lit, hums, hear, restore, warp, way, crawls, dread
  };
  const since = [0, 0, 0, 0];
  let path: Spot[] = [], think = 0, last: Spot = START, foot = 0, foeFoot = 0, rest = 0, sign = 4, breath = 4, bang = 3, stare = 0, visits = 0, moving = false, atDoor = false, lastStep = false, asked = 0, spare = 0, jerk = 1, px = 0, pz = 0, across = 6, howl = 0, lane: Spot[] = [], was: Mood = 'off';
  const trail: Spot[] = [START];
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const say = (k: Ev, n = 0) => { S.ev.push({ k, n }); };
  function done() { return S.thrown.filter(Boolean).length; }
  function lit() { return S.lamp.on && S.lamp.dead <= 0; }
  /** its hum is a radar you learn to trust, and then it stops */
  function hums() { return foe.mood !== 'off' && foe.mood !== 'gone' && foe.mood !== 'cross' && done() < TUNE.honest; }
  /** the light is not enough any more */
  function bold() { return S.awake >= TUNE.mercy && S.t >= spare; }
  function crawls() { return done() >= TUNE.vents; }
  /** in a vent it cannot follow you into */
  function safe() { return you.duct && !(crawls() && you.y < 1); }
  const shut = (i: number, j: number) => { const k = grille(i, j); return k >= 0 && !S.broken[k]; };
  /** the way for you, with the grilles as they are now */
  function way(i: number, j: number, ti: number, tj: number): Spot[] { return route(i, j, ti, tj, 'you', (x, y, from) => shut(x, y) && bolted(x, y, from)); }
  /** noise made by the player (hammer clangs, a splash): it only comes if within earshot */
  function hear(range: number) { if (foe.d < range) notice(); }
  /** back in the same room: these stay thrown, and it is already up */
  function restore(thrown: boolean[]) {
    thrown.forEach((v, k) => { if (v) { S.thrown[k] = true; trail[0] = BREAKERS[k]; you.x = BREAKERS[k].x; you.z = BREAKERS[k].z; } });
    if (done() && foe.mood === 'off') wake();
  }
  /** dev: every breaker on, at the door */
  function warp() { restore([true, true, true, true]); you.x = DOOR.x - TUNE.use; you.z = DOOR.z; you.y = 0; atDoor = true; leave(); }
  function find() { if (!S.found) { S.found = true; say('found'); } }

  function place(mood: Mood, x: number, z: number) { foe.mood = mood; foe.x = x; foe.z = z; foe.y = floorAt(...cellOf(x, z)); foe.t = 0; foe.d = Math.hypot(x - you.x, z - you.z); foe.held = foe.hang = false; foe.flat = isDuct(...cellOf(x, z)); path = []; think = stare = 0; }
  function leave() { foe.mood = 'gone'; foe.held = false; rest = TUNE.gone[done()]; S.menace = 0; say('left'); }
  function wake() { foe.mood = 'gone'; rest = TUNE.shy; say('wake'); }
  const facing = (x: number, z: number) => (-Math.sin(you.yaw) * (x - you.x) - Math.cos(you.yaw) * (z - you.z)) / (Math.hypot(x - you.x, z - you.z) || 1);
  const stands = (i: number, j: number) => open(i, j) && '._rSabde'.includes(at(i, j));
  /** it comes back: every third time it is already where you are going, otherwise it is behind you */
  function enter() {
    S.menace = 0; S.gap = TUNE.gap;
    const p = visits % 3 ? null : ahead();
    if (!p && !visits && S.awake < 20) { rest = 0.5; return; }      /* the first time you see it, it is in your way: wait for a place */
    visits++;
    if (p) { place('stand', p.x, p.z); foe.hang = visits % 2 === 0 && roof(p.i, p.j) === H.mid; } else follow();
  }
  /** on your way to the nearest dead breaker, round a corner or behind the fog */
  function ahead(): Spot | undefined {
    const [i, j] = cellOf(you.x, you.z), ways = BREAKERS.filter((_, k) => !S.thrown[k]).map((b) => way(i, j, b.i, b.j)).sort((a, b) => a.length - b.length);
    for (const w of ways) { const p = w.find((p, k) => k > 2 && stands(p.i, p.j) && (!sees(p.x, p.z, you.x, you.z) || Math.hypot(p.x - you.x, p.z - you.z) > TUNE.far + 1)); if (p) return p; }
  }
  /** a few cells off, where you are not looking */
  function follow(lo = 4, hi = 9) {
    const [yi, yj] = cellOf(you.x, you.z), all: Spot[] = [], prev = reach(yi, yj, 'tall');
    for (let j = yj - 7; j <= yj + 7; j++) for (let i = yi - 7; i <= yi + 7; i++) {
      const p = mid(i, j); if (!stands(i, j) || (sees(p.x, p.z, you.x, you.z) && facing(p.x, p.z) > -0.3)) continue;
      const n = trace(prev, i, j).length; if (n > lo && n < hi) all.push(p);
    }
    /* you are where it cannot walk: as near as it gets, out of sight */
    if (!all.length) for (const k of reach(PATROL[0].i, PATROL[0].j, 'tall').keys()) { const p = mid(k % W, Math.floor(k / W)), d = Math.hypot(p.x - you.x, p.z - you.z); if (stands(p.i, p.j) && d > 5 && d < 17 && !sees(p.x, p.z, you.x, you.z)) all.push(p); }
    const p = all[Math.floor(rnd() * all.length)] || PATROL.slice().sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z))[1];
    place('stalk', p.x, p.z);
  }
  /** the lamp blinks. It is not there any more. It is behind you */
  function blink() {
    const near = bold() && foe.mood !== 'stand'; S.lamp.dead = Math.max(S.lamp.dead, near ? 1.4 : 0.7); say('blink'); follow(near ? 2 : 4, near ? 6 : 9);
    if (near) notice();
  }
  /** the lamp dips, and it is nearer */
  function twitch(dt: number) {
    jerk -= dt; if (!foe.shake && jerk < 0.34) { foe.shake = true; say('shake'); }
    if (jerk > 0) return;
    foe.shake = false;
    jerk = TUNE.twitch[done()] * (0.75 + rnd() * 0.5);
    const k = Math.min(TUNE.stride, foe.d - 0.6) / foe.d, x = foe.x + (you.x - foe.x) * k, z = foe.z + (you.z - foe.z) * k, [i, j] = cellOf(x, z);
    if (!open(i, j) || 'oqQ=cI'.includes(at(i, j)) || shut(i, j) || (isDuct(i, j) && !crawls())) return;
    foe.x = x; foe.z = z; foe.walked += 0.6; foe.d = Math.hypot(x - you.x, z - you.z); say('twitch');
  }
  /** while it is not there: one sound at your back, somewhere a body could stand. In a vent: on the roof of it */
  function signs(dt: number) {
    if (S.open || (sign -= dt) > 0) return;
    sign = 4 + rnd() * 4.5;
    if (you.duct) { S.sign.x = you.x + Math.sin(you.yaw) * 2; S.sign.z = you.z + Math.cos(you.yaw) * 2; say('sign', 4); return; }
    let best = 0;
    for (const a of [0, 0.5, -0.5, 1, -1]) {
      const dx = Math.sin(you.yaw + a), dz = Math.cos(you.yaw + a), want = 3.2 + rnd() * 3.5; let d = 0;
      while (d < want && open(...cellOf(you.x + dx * (d + 0.5), you.z + dz * (d + 0.5)))) d += 0.25;
      if (d > best + 0.6) { best = d; S.sign.x = you.x + dx * d; S.sign.z = you.z + dz * d; }
    }
    if (best > 1) say('sign', Math.floor(rnd() * 4));
  }

  /** the highest thing under your feet that you could be standing on */
  function ground(x: number, z: number, y: number): number {
    const r = 0.2; let top = -9;
    for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { const [i, j] = cellOf(x + a, z + b), f = open(i, j) ? floorAt(i, j) : -9; if (f <= y + TUNE.step) top = Math.max(top, f); }
    for (const s of STONES) if (Math.abs(x - s.x) < s.r + r && Math.abs(z - s.z) < s.r + r && s.top <= y + TUNE.step) top = Math.max(top, s.top);
    return top < -8 ? y : top;
  }
  function blocked(x: number, z: number, y: number): boolean {
    const r = TUNE.body;
    for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
      const [i, j] = cellOf(x + a, z + b);
      if (!open(i, j)) return !(at(i, j) === 'D' && S.open >= 1);
      if (floorAt(i, j) > y + TUNE.step || roof(i, j) < y + 1) return true;
      if (at(i, j) === 'I') { const m = mid(i, j); if (Math.abs(x - m.x) < PILLAR + r && Math.abs(z - m.z) < PILLAR + r) return true; }
      if (shut(i, j)) { const m = mid(i, j); if (Math.abs(open(i - 1, j) ? x - m.x : z - m.z) < r + 0.4) return true; }   /* an arm off: nearer, and the bars are in your eyes */
    }
    for (const s of SEATS) if (Math.abs(x - s.x) < CHAIR + r * 0.72 && Math.abs(z - s.z) < CHAIR + r * 0.72) return true;
    for (const s of STONES) if (s.top > y + TUNE.step && Math.abs(x - s.x) < s.r + r * 0.7 && Math.abs(z - s.z) < s.r + r * 0.7) return true;
    return false;
  }
  /** something to pull yourself up on, in the way you are going */
  function ledge(dx: number, dz: number, high: number): { x: number; z: number; top: number } | null {
    for (let d = 0.4; d < 1; d += 0.1) {
      const x = you.x + dx * d, z = you.z + dz * d, [i, j] = cellOf(x, z); if (!open(i, j)) return null;
      let top = floorAt(i, j); for (const s of STONES) if (Math.abs(x - s.x) < s.r && Math.abs(z - s.z) < s.r) top = Math.max(top, s.top);
      if (top > you.y + TUNE.step) return top - you.y <= high && roof(i, j) - top > 1 ? { x: you.x + dx * (d + 0.4), z: you.z + dz * (d + 0.4), top } : null;
    }
    return null;
  }

  function walk(dt: number, I: Input) {
    const [ci, cj] = cellOf(you.x, you.z);
    you.duct = isDuct(ci, cj); you.yaw = I.yaw; you.wet = you.y < POOL + 0.6; you.soaked = you.wet ? you.soaked + dt : 0;
    if (stands(ci, cj) && !you.air && (trail[trail.length - 1].i !== ci || trail[trail.length - 1].j !== cj)) { trail.push(mid(ci, cj)); if (trail.length > 7) trail.shift(); }
    if (you.climb) {                                              /* slow: hands first, then a knee */
      const c = you.climb, d = Math.hypot(c.x - you.x, c.z - you.z); you.speed = 0;
      if (you.y < c.top) you.y = Math.min(c.top, you.y + TUNE.lift * dt);
      else if (d > 0.05) { you.x += (c.x - you.x) / d * Math.min(d, 1.2 * dt); you.z += (c.z - you.z) / d * Math.min(d, 1.2 * dt); }
      if (you.y >= c.top && d < 0.12) { you.climb = null; you.vy = 0; }
      you.eye += ((roof(ci, cj) - you.y < 2 ? TUNE.duckEye : TUNE.eye) - you.eye) * Math.min(1, dt * 6);
      return;
    }
    const len = Math.hypot(I.fwd, I.side) || 1, run = I.run && !you.duct && !you.wet, v = (you.duct ? TUNE.duck : you.wet ? TUNE.wade : run ? TUNE.run : TUNE.walk) / Math.max(1, len);
    const s = Math.sin(I.yaw), c = Math.cos(I.yaw), ox = you.x, oz = you.z;
    const dx = (-s * I.fwd + c * I.side) * v * dt, dz = (-c * I.fwd - s * I.side) * v * dt, dl = Math.hypot(dx, dz);
    asked = I.jump ? 0.25 : Math.max(0, asked - dt);
    if (dl && (asked > 0 || you.air)) {
      const l = ledge(dx / dl, dz / dl, you.air && !asked ? 1.1 : TUNE.ledge); if (l) { you.climb = l; you.air = false; asked = 0; say('climb'); return; }
    }
    if (asked > 0 && !you.air && !you.duct) { you.vy = you.wet ? 2.2 : TUNE.hop; you.air = true; asked = 0; say('hop'); }
    /* walking, you do not step off into the water by accident */
    const dry = (x: number, z: number) => run || you.air || you.wet || ground(x, z, you.y) > you.y - 1;
    if (!blocked(you.x + dx, you.z, you.y) && dry(you.x + dx, you.z)) you.x += dx;
    if (!blocked(you.x, you.z + dz, you.y) && dry(you.x, you.z + dz)) you.z += dz;
    const g = ground(you.x, you.z, you.y);
    if (you.air || g < you.y - 0.02) {
      const fell = you.vy; you.air = true; you.vy -= TUNE.pull * dt; you.y += you.vy * dt;
      if (you.y <= g && fell <= 0) { you.y = g; you.air = false; you.vy = 0; if (g === POOL) { say('splash'); S.gap = Math.min(S.gap, 4.5); } else if (fell < -2) say('land', fell < -4.6 ? 1 : 0); }
    } else you.y = g;
    const m = Math.hypot(you.x - ox, you.z - oz);
    if (!you.air) you.walked += m;
    you.speed = m / dt;
    const low = you.duct || isDuct(...cellOf(you.x + (m ? (you.x - ox) / m : 0), you.z + (m ? (you.z - oz) / m : 0)));   /* duck before the lintel, not under it */
    you.eye += ((low && roof(...cellOf(you.x, you.z)) - you.y < 6 ? TUNE.duckEye : TUNE.eye) - you.eye) * Math.min(1, dt * 9); if (you.duct) you.eye = Math.min(you.eye, 0.9);
    if (you.air) return;
    foot += m;
    if (foot > (run ? 1.15 : you.duct ? 0.6 : 0.75)) { foot = 0; say('step', you.wet ? 2 : run ? 1 : 0); if (foe.mood === 'hunt' && foe.d < (you.duct ? TUNE.crawl : run ? TUNE.loud : TUNE.soft)) notice(); }
  }

  function use() {
    for (let k = 0; k < 4; k++) {
      const b = BREAKERS[k];
      if (S.thrown[k] || Math.hypot(you.x - b.wx, you.z - b.wz) > TUNE.use) continue;
      S.thrown[k] = true; since[k] = S.t; say('breaker', k);
      if (foe.mood === 'off') wake();
      S.gap = Math.min(S.gap, 4.5);                       /* it heard that */
      return;
    }
    for (let k = 0; k < GRILLES.length; k++) {
      const g = GRILLES[k]; if (S.broken[k] || Math.hypot(you.x - g.x, you.z - g.z) > 1.5 || facing(g.x, g.z) < 0.5) continue;
      if (bolted(g.i, g.j, cellOf(you.x, you.z + (you.z < g.z ? -0.3 : 0.3))[1])) say('bolted', k); else { S.broken[k] = true; say('grille', k); S.gap = Math.min(S.gap, 4.5); }
      return;
    }
    if (Math.hypot(you.x - DOOR.x, you.z - DOOR.z) < TUNE.use + C / 2) {
      find();
      if (endless || done() < 4) say('locked'); else if (!S.open) { S.open = 0.001; say('open'); }
    }
  }

  function lamp(dt: number) {
    const L = S.lamp;
    if (L.dead > 0) { L.dead -= dt; if (L.dead <= 0) { L.dead = 0; say('lampin'); } return; }
    const hot = endless ? Math.min(TUNE.hottest, 1 + you.walked / TUNE.hotter) : 1;
    L.heat = Math.max(0, L.heat + (foe.held ? dt * hot / TUNE.heat : -dt / TUNE.cool));
    if (L.heat >= 1) { L.heat = 0; L.dead = TUNE.dead; foe.held = false; say('lampout'); }
  }

  /** it heard or saw you: this is where it will look */
  function notice() {
    if (foe.mood === 'off' || foe.mood === 'gone' || foe.mood === 'stand' || foe.mood === 'cross') return;
    const [i, j] = cellOf(you.x, you.z); last = mid(i, j); think = 0;
    if (foe.mood !== 'hunt') { foe.mood = 'hunt'; foe.t = 0; if (S.t > howl) { howl = S.t + 9; say('growl'); } }
  }
  /** where it pulls you: through the place it stands in, and on, away from where you were */
  function off(): Spot[] {
    const [i, j] = cellOf(you.x, you.z), [a, b] = cellOf(foe.x, foe.z), here = (p: Spot) => p.i === i && p.j === j;
    const on = PATROL.map((p) => route(a, b, p.i, p.j, 'tall')).filter((w) => w.length > 2 && !w.some(here)).sort((p, q) => p.length - q.length)[0] || [];
    const all = [...route(i, j, a, b, 'crawl'), ...on.slice(1)].filter((p) => !here(p)), end = all.findIndex((p) => floorAt(p.i, p.j) !== 0);
    return end < 0 ? all : all.slice(0, end);
  }
  function take() { if (S.t < spare) return blink(); S.caught = S.times ? TUNE.caught : TUNE.drag; foe.yaw = Math.atan2(-(you.x - foe.x), -(you.z - foe.z)); you.climb = null; foe.held = false; S.wake = trail[0]; if (!S.times) { S.lamp.on = true; S.lamp.dead = 0; } S.drag = S.times ? [] : off(); trail.length = 1; say('caught', S.times++); }

  /** you look down a corridor, and something goes across the far end of it. Nothing comes of it */
  function crosses(dt: number): boolean {
    if ((across -= dt) > 0 || you.duct || you.wet || S.open) return false;
    const [i, j] = cellOf(you.x, you.z), s = -Math.sin(you.yaw), c = -Math.cos(you.yaw), [a, b] = Math.abs(s) > Math.abs(c) ? [Math.sign(s), 0] : [0, Math.sign(c)];
    if (Math.max(Math.abs(s), Math.abs(c)) < 0.93) return false;
    for (let k = 1; k < 7; k++) {
      const x = i + a * k, y = j + b * k; if (!stands(x, y)) return false;
      if (k < 3 || ![-1, 1].every((n) => stands(x + b * n, y + a * n))) continue;
      const n = rnd() < 0.5 ? 1 : -1; lane = [mid(x, y), mid(x - b * n, y - a * n)]; was = foe.mood; const p = mid(x + b * n, y + a * n);
      place('cross', p.x, p.z); across = 45 + rnd() * 30; return true;
    }
    return false;
  }
  function thing(dt: number) {
    if (foe.mood === 'cross') {
      const p = lane[0], dx = p.x - foe.x, dz = p.z - foe.z, d = Math.hypot(dx, dz), v = Math.min(d, 5.6 * dt); foe.flat = true; foe.d = Math.hypot(foe.x - you.x, foe.z - you.z);
      if (d > 0.01) { foe.x += dx / d * v; foe.z += dz / d * v; foe.yaw = Math.atan2(-dx, -dz); foe.walked += v; foeFoot += v; }
      if (foeFoot > 0.6) { foeFoot = 0; say('foestep', 3); }
      if (d < 0.1) { lane.shift(); if (!lane.length) { foe.mood = was; foe.flat = false; } }
      return;
    }
    if ((foe.mood === 'off' || foe.mood === 'gone') && crosses(dt)) return;
    if (foe.mood === 'off') { signs(dt); if (!S.awake && S.t > TUNE.late) wake(); return; }
    S.awake += dt; foe.t += dt;
    /* four on: it is between you and the door */
    if (!atDoor && !endless && done() === 4 && zone(...cellOf(you.x, you.z)) === 'door' && !(facing(foe.x, foe.z) > 0.3 && sees(foe.x, foe.z, you.x, you.z))) { atDoor = true; if (DOOR.x - you.x > 16) place('stand', DOOR.x - C * 1.5, DOOR.z); }
    if (foe.mood === 'gone') { foe.d = 99; signs(dt); rest -= dt; if (rest <= 0) enter(); return; }
    const [fi, fj] = cellOf(foe.x, foe.z), under = floorAt(fi, fj); foe.y += Math.sign(under - foe.y) * Math.min(Math.abs(under - foe.y), 3 * dt); foe.flat = isDuct(fi, fj);
    foe.d = Math.hypot(foe.x - you.x, foe.z - you.z);
    const see = foe.d < TUNE.sight && sees(foe.x, foe.z, you.x, you.z), front = facing(foe.x, foe.z), hid = safe(), level = you.y - foe.y < 1.2 && !(you.wet && you.soaked < 5);   /* fall in: you have time to climb out */
    const held = see && lit() && foe.d < TUNE.far && front > Math.cos(TUNE.beam + (foe.held ? 0.12 : 0));
    if (held && !foe.held) { say('held'); jerk = Math.max(jerk, 0.8); }
    const dares = bold(), at_ = ((foe.x - you.x) * (you.x - px) + (foe.z - you.z) * (you.z - pz)) / (foe.d || 1) / dt > 0.8; px = you.x; pz = you.z;
    foe.held = held; if (!held) foe.shake = false; stare = held ? stare + dt : 0;
    if (foe.mood === 'stand') {
      foe.yaw = Math.atan2(foe.x - you.x, foe.z - you.z);
      if (stare > TUNE.stare || (see && foe.d < TUNE.close)) { if (dares) { if (foe.hang) { foe.hang = false; say('drop'); } foe.mood = 'stalk'; notice(); } else blink(); } else if (!see && foe.t > 9 && !atDoor) { foe.mood = 'stalk'; foe.hang = false; }
      return;
    }
    if (foe.mood === 'peer' && hid && !held && foe.d < TUNE.grab && foe.t > TUNE.slowgrab) return take();      /* its arm is longer than you thought */
    if (!foe.flat && level && (dares ? at_ && see && foe.d < TUNE.past && front > 0.5 : foe.d < TUNE.close && stare > TUNE.calm)) return blink();                         /* it never bars your way: walk up to it and it is gone */
    if (!held && see && !hid && level && !dares && foe.d < TUNE.dark && S.awake < TUNE.mercy) return blink();
    S.menace += dt * (held && !dares ? 0.06 : foe.d < 6 ? 0.03 : 0.015);
    if (!level && S.menace >= 1) return leave();                                   /* you are up there, it is down here: it does not wait for ever */
    if (held && dares) { twitch(dt); S.gap = Math.max(TUNE.rush, Math.min(S.gap, foe.d)); if (foe.d < TUNE.reach && !hid && level) take(); return; }
    if (held) { S.gap = Math.min(TUNE.gap, S.gap + dt * TUNE.shove); if (foe.mood === 'hunt' && stare > TUNE.calm) foe.mood = 'stalk'; return; }
    if (S.menace >= 1 && foe.mood === 'stalk' && front < 0.3) return leave();      /* you turn round and there is nothing */
    if (see && !hid && foe.d < (foe.mood === 'hunt' && lit() ? TUNE.sight : TUNE.dark)) notice();
    if (foe.d < TUNE.reach && see && !hid && level && foe.mood === 'hunt') return take();
    const stalk = foe.mood === 'stalk';
    if (stalk) { const [i, j] = cellOf(you.x, you.z); last = mid(i, j); S.gap -= dt * (!lit() ? TUNE.blind : you.speed > 2.4 || you.wet ? TUNE.chase : TUNE.creep); if (S.awake < TUNE.mercy) S.gap = Math.max(S.gap, TUNE.rush); if (S.gap < TUNE.rush && !hid && level) { S.gap = TUNE.gap; notice(); return; } }
    think -= dt;
    if (think <= 0) {
      think = 0.3;
      const who: Walker = crawls() ? 'crawl' : 'tall', prev = reach(fi, fj, who, shut); let to = last;
      if (!prev.has(key(last.i, last.j))) { let n = 1e9; for (const k of prev.keys()) { const p = mid(k % W, Math.floor(k / W)), d = Math.hypot(p.x - last.x, p.z - last.z); if (d < n) { n = d; to = p; } } }   /* where it cannot go: as near as it can */
      path = trace(prev, to.i, to.j); if (path.length > 1) path.shift();
      if (foe.mood !== 'peer' && (hid || (!stalk && !see)) && Math.hypot(foe.x - to.x, foe.z - to.z) < 0.5) {
        if (hid && !see) { path = []; } else { foe.mood = 'peer'; foe.t = 0; say('peer'); }
      }
    }
    if (foe.mood === 'peer') { foe.yaw = Math.atan2(foe.x - you.x, foe.z - you.z); if (foe.t > TUNE.wait || (hid && !see)) { if (hid && foe.t > TUNE.wait) leave(); else { foe.mood = 'stalk'; foe.t = 0; } } return; }
    /* you are in the wall. It knows, and it hits the wall */
    if (hid && !see && foe.d < 15) { bang -= dt; if (bang <= 0) { bang = 2.4 + rnd() * 2.6; say('bang'); } }
    /* under you, in the water or at the foot of the crates: it stands there and looks up */
    if (!level && see && foe.d < 1.7) { foe.yaw = Math.atan2(foe.x - you.x, foe.z - you.z); S.menace += dt * 0.03; breath -= dt; if (breath <= 0) { breath = 3 + rnd() * 2; say('breath'); } return; }
    /* it walks up to its distance and stops there: a step or two after you do */
    if (stalk && !hid) {
      const off = see ? foe.d : path.length * C;
      moving = off > S.gap + (moving ? 0 : 1.2);
      if (!moving) { breath -= dt; if (breath <= 0) { breath = 3.5 + rnd() * 3; if (foe.d < 9) say('breath'); } return; }
    }
    const p = foe.mood === 'hunt' && see && foe.d < C * 1.2 && !hid ? you : path[0];
    if (!p) return;
    const dx = p.x - foe.x, dz = p.z - foe.z, d = Math.hypot(dx, dz);
    if (d < 0.25 && path.length > 1) { path.shift(); return; }
    if (d < 0.02) return;
    const v = Math.min(d, (foe.flat ? TUNE.squeeze : foe.y < -1 ? 1.5 : stalk && path.length * C < 14 ? TUNE.follow : TUNE.hunt) * dt);
    foe.x += dx / d * v; foe.z += dz / d * v; foe.walked += v; foeFoot += v;
    const turn = Math.atan2(-dx, -dz) - foe.yaw; foe.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8);
    if (foeFoot > (foe.flat ? 0.55 : 1.15)) { foeFoot = 0; say('foestep', foe.flat ? 1 : foe.y < -1 ? 2 : 0); }
  }

  /** the first time, it takes you by the foot and goes */
  function pulled(dt: number) {
    foe.hang = false; foe.flat = isDuct(...cellOf(foe.x, foe.z)) || isDuct(...cellOf(you.x, you.z));
    const p = S.drag[0]; if (!p) return;
    const dx = p.x - you.x, dz = p.z - you.z, d = Math.hypot(dx, dz);
    if (d < 0.1) { S.drag.shift(); return; }
    const v = Math.min(d, 2.4 * dt); you.x += dx / d * v; you.z += dz / d * v; you.y = 0; foe.walked += v; foeFoot += v;
    const k = Math.min(1, dt * 5); foe.x += (you.x + dx / d * 2 - foe.x) * k; foe.z += (you.z + dz / d * 2 - foe.z) * k; foe.y = 0; foe.yaw = Math.atan2(foe.x - you.x, foe.z - you.z);
    if (foeFoot > 1) { foeFoot = 0; say('foestep'); }
  }
  /** 0..1: how badly the place wants you gone */
  function dread() { return Math.min(1, (S.awake ? 0.3 : 0.12) + done() * 0.13 + (foe.mood === 'off' || foe.mood === 'gone' ? 0 : Math.max(0, 1 - foe.d / 11) * 0.35)); }

  function step(dt: number, I: Input) {
    S.t += dt;
    if (S.caught > 0) {
      S.caught -= dt; if (S.caught < TUNE.drag - 0.4) pulled(dt);
      if (S.caught <= 0) { S.caught = 0; you.x = S.wake.x; you.z = S.wake.z; you.y = you.vy = 0; you.air = false; S.lamp.heat = S.lamp.dead = 0; spare = S.t + TUNE.spare; leave(); say('back'); }
      return;
    }
    if (endless) for (let k = 0; k < 4; k++) if (S.thrown[k] && S.t - since[k] > TUNE.lapse) { S.thrown[k] = false; say('dead', k); }
    walk(dt, I);
    if (I.use) use();
    if (I.lamp) S.lamp.on = !S.lamp.on;
    lamp(dt);
    if (!S.found && Math.hypot(you.x - DOOR.x, you.z - DOOR.z) < 3 * C && sees(you.x, you.z, DOOR.x - C, DOOR.z)) find();
    if (S.open && S.open < 1) S.open = Math.min(1, S.open + dt / 2);
    if (S.open >= 1 && you.x > DOOR.x - C * 0.4) { if (!S.through) { S.through = true; foe.mood = 'off'; say('through'); } return; }
    if (S.open > 0.5 && !lastStep) { lastStep = true; foe.mood = 'off'; S.sign.x = you.x - 2.4; S.sign.z = you.z - 0.7; say('sign', 0); }   /* it does not walk in that light. One step behind you; its shadow is there: scene.ts */
    thing(dt);
  }
  if (endless) { S.awake = 20; enter(); }   /* nothing to start it but you */
  return S;
}
export type Sim = ReturnType<typeof makeSim>;
