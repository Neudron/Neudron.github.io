/* The dark, without a picture: you, the maze, and what was left in the bulb.
   Pure: no DOM, no clock, no three.js. The renderer reads the state and the events.

   It follows you. Its steps come from behind, and stop a step after yours. In your beam it hangs still, and the lamp overheats
   while you hold it there; look away and it comes on, a little closer every time. It cannot enter a duct. After it has been near
   for long enough it goes, and what you hear behind you then is nothing. Why: plans/dark-3d/research/fear.md */
import { BREAKERS, C, CHAIR, DOOR, PATROL, PILLAR, SEATS, START, at, cellOf, isDuct, mid, open, route, sees, zone } from './map.ts';
import type { Spot } from './map.ts';

export const TUNE = {
  walk: 2.7, run: 4.7, duck: 1.9, body: 0.34, eye: 1.62, duckEye: 0.72, use: 2,
  follow: 3.3, hunt: 4.1, reach: 1.1, wait: 4.5,
  sight: 18, dark: 3,                       /* m a hunting one sees you at: lamp lit, lamp out */
  loud: 16, soft: 5, crawl: 1.5,            /* m your steps carry: running, walking, in a duct */
  beam: 0.5, far: 12,                       /* the part of the light that holds it: half angle, m */
  heat: 4.5, cool: 9, dead: 5.5,            /* s of holding until the lamp dies, s to cool, s it stays out */
  late: 16, shy: 5, mercy: 30,              /* s until it wakes by itself, s from waking to the first time it comes, and to the first time it rushes you */
  gap: 7, rush: 3,                          /* m it keeps behind you at first, and the gap at which it stops keeping it */
  creep: 0.16, chase: 0.5, blind: 0.9,      /* m/s the gap shrinks: you walk, you run, your lamp is out */
  shove: 2.2, calm: 1.6,                    /* m/s the gap grows while you hold it, s of holding that end a hunt */
  stare: 1.1, close: 5,                     /* when it stands in your way: s in your light, or m, until the lamp blinks */
  gone: [8, 11, 10, 9, 7],                  /* s of quiet after it leaves, by breakers thrown */
  honest: 3,                                /* from this many breakers on it makes no hum */
  /* endless: the lamp heats twice as fast after `hotter` m walked (never past `hottest` times), a thrown breaker stays on `lapse` s */
  hotter: 250, hottest: 4, lapse: 60
};
export type Mood = 'off' | 'gone' | /** in your way, waiting */ 'stand' | 'stalk' | 'hunt' | 'peer';
export type Ev = 'step' | 'foestep' | 'breaker' | 'dead' | 'found' | 'wake' | 'held' | 'peer' | 'lampout' | 'lampin' | 'sign' | 'breath' | 'blink' | 'left' | 'caught' | 'back' | 'locked' | 'open' | 'through';
export interface Input { /** -1..1, in the camera's own axes */ fwd: number; side: number; run: boolean; yaw: number; use?: boolean; /** lamp on or off */ lamp?: boolean; }
export interface Foe { mood: Mood; x: number; z: number; yaw: number; d: number; walked: number; /** in your light: it does not move */ held: boolean; t: number; }

export function makeSim(seed = 11, endless = false) {
  const you = { x: START.x, z: START.z, yaw: 0, eye: TUNE.eye, walked: 0, speed: 0, duct: false };
  const foe: Foe = { mood: 'off', x: 0, z: 0, yaw: 0, d: 99, walked: 0, held: false, t: 0 };
  const S = {
    t: 0, you, foe, thrown: [false, false, false, false], found: false, open: 0, through: false,
    lamp: { on: true, heat: 0, dead: 0 }, menace: 0, /** m it keeps behind you */ gap: TUNE.gap, /** s since it woke */ awake: 0, /** where the last sign was */ sign: { x: 0, z: 0 }, /** how often it had you: the maze changes with it */ times: 0,
    /** seconds left of being caught; you wake at `wake` */ caught: 0, wake: START as Spot, ev: [] as { k: Ev; n: number }[],
    step, done, place, lit, hums, hear, restore, warp
  };
  const since = [0, 0, 0, 0];
  let path: Spot[] = [], think = 0, last: Spot = START, foot = 0, foeFoot = 0, rest = 0, sign = 4, breath = 4, stare = 0, visits = 0, moving = false, atDoor = false, lastStep = false;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const say = (k: Ev, n = 0) => { S.ev.push({ k, n }); };
  function done() { return S.thrown.filter(Boolean).length; }
  function lit() { return S.lamp.on && S.lamp.dead <= 0; }
  /** its hum is a radar you learn to trust, and then it stops */
  function hums() { return foe.mood !== 'off' && foe.mood !== 'gone' && done() < TUNE.honest; }
  /** noise made by the player (hammer clangs, rattles): it never cheats — it only investigates if within earshot */
  function hear(range: number) { if (foe.d < range) notice(); }
  /** back in the same room: these stay thrown, and it is already up */
  function restore(thrown: boolean[]) {
    thrown.forEach((v, k) => { if (v) { S.thrown[k] = true; S.wake = BREAKERS[k]; } });
    if (done() && foe.mood === 'off') wake();
  }
  /** dev: every breaker on, at the door */
  function warp() { restore([true, true, true, true]); you.x = DOOR.x - TUNE.use; you.z = DOOR.z; atDoor = true; leave(); }
  function find() { if (!S.found) { S.found = true; say('found'); } }

  function place(mood: Mood, x: number, z: number) { foe.mood = mood; foe.x = x; foe.z = z; foe.t = 0; foe.d = Math.hypot(x - you.x, z - you.z); foe.held = false; path = []; think = stare = 0; }
  function leave() { foe.mood = 'gone'; foe.held = false; rest = TUNE.gone[done()]; S.menace = 0; say('left'); }
  function wake() { foe.mood = 'gone'; rest = TUNE.shy; say('wake'); }
  const facing = (x: number, z: number) => (-Math.sin(you.yaw) * (x - you.x) - Math.cos(you.yaw) * (z - you.z)) / (Math.hypot(x - you.x, z - you.z) || 1);
  const stands = (i: number, j: number) => open(i, j) && !isDuct(i, j) && at(i, j) !== 'I' && at(i, j) !== 'c';
  /** it comes back: every third time it is already standing where you are going, otherwise it is behind you */
  function enter() {
    S.menace = 0; S.gap = TUNE.gap;
    const p = visits % 3 ? null : ahead();
    if (!p && !visits && S.awake < 20) { rest = 0.5; return; }      /* the first time you see it, it is in your way: wait for a place */
    visits++;
    if (p) place('stand', p.x, p.z); else follow();
  }
  /** on your way to the nearest dead breaker, round a corner or behind the fog */
  function ahead(): Spot | undefined {
    const [i, j] = cellOf(you.x, you.z), ways = BREAKERS.filter((_, k) => !S.thrown[k]).map((b) => route(i, j, b.i, b.j, false)).sort((a, b) => a.length - b.length);
    for (const w of ways) { const p = w.find((p, k) => k > 2 && stands(p.i, p.j) && (!sees(p.x, p.z, you.x, you.z) || Math.hypot(p.x - you.x, p.z - you.z) > TUNE.far + 1)); if (p) return p; }
  }
  /** a few cells off, where you are not looking */
  function follow() {
    const [yi, yj] = cellOf(you.x, you.z), all: Spot[] = [];
    for (let j = yj - 6; j <= yj + 6; j++) for (let i = yi - 6; i <= yi + 6; i++) {
      const p = mid(i, j);
      if (!stands(i, j) || (sees(p.x, p.z, you.x, you.z) && facing(p.x, p.z) > -0.3)) continue;
      const n = route(i, j, yi, yj, true).length || (isDuct(yi, yj) ? 6 : 0); if (n > 4 && n < 9) all.push(p);
    }
    const p = all[Math.floor(rnd() * all.length)] || PATROL.slice().sort((a, b) => Math.hypot(b.x - you.x, b.z - you.z) - Math.hypot(a.x - you.x, a.z - you.z))[0];
    place('stalk', p.x, p.z);
  }
  /** the lamp blinks. It is not there any more. It is behind you */
  function blink() { S.lamp.dead = Math.max(S.lamp.dead, 0.7); say('blink'); follow(); }
  /** while it is not there: one sound at your back, somewhere a body could stand */
  function signs(dt: number) {
    if (S.open || (sign -= dt) > 0) return;
    sign = 4.5 + rnd() * 5;
    let best = 0;
    for (const a of [0, 0.5, -0.5, 1, -1]) {
      const dx = Math.sin(you.yaw + a), dz = Math.cos(you.yaw + a), want = 3.2 + rnd() * 3.5; let d = 0;
      while (d < want && open(...cellOf(you.x + dx * (d + 0.5), you.z + dz * (d + 0.5)))) d += 0.25;
      if (d > best + 0.6) { best = d; S.sign.x = you.x + dx * d; S.sign.z = you.z + dz * d; }
    }
    if (best > 1) say('sign', Math.floor(rnd() * 4));
  }

  function blocked(x: number, z: number): boolean {
    const r = TUNE.body;
    for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
      const [i, j] = cellOf(x + a, z + b);
      if (!open(i, j)) return !(at(i, j) === 'D' && S.open >= 1);
      if (at(i, j) === 'I') { const m = mid(i, j); if (Math.abs(x - m.x) < PILLAR + r && Math.abs(z - m.z) < PILLAR + r) return true; }
    }
    for (const s of SEATS) if (Math.abs(x - s.x) < CHAIR + r * 0.72 && Math.abs(z - s.z) < CHAIR + r * 0.72) return true;
    return false;
  }

  function walk(dt: number, I: Input) {
    you.duct = isDuct(...cellOf(you.x, you.z)); you.yaw = I.yaw;
    const len = Math.hypot(I.fwd, I.side) || 1, run = I.run && !you.duct, v = (you.duct ? TUNE.duck : run ? TUNE.run : TUNE.walk) / Math.max(1, len);
    const s = Math.sin(I.yaw), c = Math.cos(I.yaw);
    const dx = (-s * I.fwd + c * I.side) * v * dt, dz = (-c * I.fwd - s * I.side) * v * dt, ox = you.x, oz = you.z;
    if (!blocked(you.x + dx, you.z)) you.x += dx;
    if (!blocked(you.x, you.z + dz)) you.z += dz;
    const m = Math.hypot(you.x - ox, you.z - oz);
    you.walked += m; you.speed = m / dt;
    const low = you.duct || isDuct(...cellOf(you.x + (m ? (you.x - ox) / m : 0), you.z + (m ? (you.z - oz) / m : 0)));   /* duck before the lintel, not under it */
    you.eye += ((low ? TUNE.duckEye : TUNE.eye) - you.eye) * Math.min(1, dt * 12); if (you.duct) you.eye = Math.min(you.eye, 0.9);
    foot += m;
    if (foot > (run ? 1.25 : 0.85)) { foot = 0; say('step', run ? 1 : 0); if (foe.mood === 'hunt' && foe.d < (you.duct ? TUNE.crawl : run ? TUNE.loud : TUNE.soft)) notice(); }
  }

  function use() {
    for (let k = 0; k < 4; k++) {
      const b = BREAKERS[k];
      if (S.thrown[k] || Math.hypot(you.x - b.wx, you.z - b.wz) > TUNE.use) continue;
      S.thrown[k] = true; S.wake = b; since[k] = S.t; say('breaker', k);
      if (foe.mood === 'off') wake();
      S.gap = Math.min(S.gap, 4.5);                       /* it heard that */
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
    if (foe.mood === 'off' || foe.mood === 'gone' || foe.mood === 'stand') return;
    const [i, j] = cellOf(you.x, you.z); last = mid(i, j); think = 0;
    if (foe.mood !== 'hunt') { foe.mood = 'hunt'; foe.t = 0; }
  }

  function thing(dt: number) {
    if (foe.mood === 'off') { signs(dt); if (!S.awake && S.t > TUNE.late) wake(); return; }
    S.awake += dt; foe.t += dt;
    /* four on: it is between you and the door */
    if (!atDoor && !endless && done() === 4 && zone(...cellOf(you.x, you.z)) === 'door' && !(facing(foe.x, foe.z) > 0.3 && sees(foe.x, foe.z, you.x, you.z))) { atDoor = true; if (DOOR.x - you.x > 16) place('stand', DOOR.x - C * 1.5, DOOR.z); }
    if (foe.mood === 'gone') { foe.d = 99; signs(dt); rest -= dt; if (rest <= 0) enter(); return; }
    foe.d = Math.hypot(foe.x - you.x, foe.z - you.z);
    const see = foe.d < TUNE.sight && sees(foe.x, foe.z, you.x, you.z), front = facing(foe.x, foe.z);
    const held = see && lit() && foe.d < TUNE.far && front > Math.cos(TUNE.beam + (foe.held ? 0.12 : 0));
    if (held && !foe.held) say('held');
    foe.held = held; stare = held ? stare + dt : 0;
    if (foe.mood === 'stand') {
      foe.yaw = Math.atan2(foe.x - you.x, foe.z - you.z);
      if (stare > TUNE.stare || (see && foe.d < TUNE.close)) blink(); else if (!see && foe.t > 9 && !atDoor) foe.mood = 'stalk';
      return;
    }
    if (foe.d < TUNE.close && stare > TUNE.calm) return blink();                    /* it never bars your way: walk up to it and it is gone */
    if (!held && see && !you.duct && foe.d < TUNE.dark && S.awake < TUNE.mercy) return blink();
    S.menace += dt * (held ? 0.07 : foe.d < 6 ? 0.035 : 0.018);
    if (held) { S.gap = Math.min(TUNE.gap, S.gap + dt * TUNE.shove); if (foe.mood === 'hunt' && stare > TUNE.calm) foe.mood = 'stalk'; return; }
    if (S.menace >= 1 && foe.mood === 'stalk' && front < 0.3) return leave();      /* you turn round and there is nothing */
    if (see && !you.duct && foe.d < (foe.mood === 'hunt' && lit() ? TUNE.sight : TUNE.dark)) notice();
    if (foe.d < TUNE.reach && see && !you.duct && foe.mood === 'hunt') { S.caught = 1.1; foe.yaw = Math.atan2(-(you.x - foe.x), -(you.z - foe.z)); say('caught', S.times++); return; }
    const stalk = foe.mood === 'stalk', [fi, fj] = cellOf(foe.x, foe.z);
    if (stalk) { const [i, j] = cellOf(you.x, you.z); last = mid(i, j); S.gap -= dt * (!lit() ? TUNE.blind : you.speed > 3.5 ? TUNE.chase : TUNE.creep); if (S.awake < TUNE.mercy) S.gap = Math.max(S.gap, TUNE.rush); if (S.gap < TUNE.rush && !you.duct) { S.gap = TUNE.gap; notice(); return; } }
    think -= dt;
    if (think <= 0) {
      think = 0.3;
      const to = isDuct(last.i, last.j) ? mouth(last, fi, fj) : last;   /* too tall for the duct: the nearest end of it */
      path = route(fi, fj, to.i, to.j, true); if (path.length > 1) path.shift();
      if (foe.mood !== 'peer' && (you.duct || (!stalk && !see)) && Math.hypot(foe.x - to.x, foe.z - to.z) < 0.5) { foe.mood = 'peer'; foe.t = 0; say('peer'); }
    }
    if (foe.mood === 'peer') { if (foe.t > TUNE.wait) { if (you.duct) leave(); else { foe.mood = 'stalk'; foe.t = 0; } } return; }
    /* it walks up to its distance and stops there: a step or two after you do */
    if (stalk && !you.duct) {
      const off = see ? foe.d : path.length * C;
      moving = off > S.gap + (moving ? 0 : 1.2);
      if (!moving) { breath -= dt; if (breath <= 0) { breath = 3.5 + rnd() * 3; if (foe.d < 9) say('breath'); } return; }
    }
    const p = foe.mood === 'hunt' && see && foe.d < C * 1.2 && !you.duct ? you : path[0];
    if (!p) return;
    const dx = p.x - foe.x, dz = p.z - foe.z, d = Math.hypot(dx, dz);
    if (d < 0.25 && path.length > 1) { path.shift(); return; }
    if (d < 0.02) return;
    const v = Math.min(d, (stalk && path.length * C < 14 ? TUNE.follow : TUNE.hunt) * dt);
    foe.x += dx / d * v; foe.z += dz / d * v; foe.walked += v; foeFoot += v;
    const turn = Math.atan2(-dx, -dz) - foe.yaw; foe.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8);
    if (foeFoot > 1.15) { foeFoot = 0; say('foestep'); }
  }
  /** the open end of a duct nearest to where it stands */
  function mouth(to: Spot, fi: number, fj: number): Spot {
    const seen = new Set<string>(), q: [number, number][] = [[to.i, to.j]], ends: Spot[] = [];
    while (q.length) {
      const [i, j] = q.pop()!;
      if (seen.has(i + ',' + j) || !open(i, j)) continue;
      seen.add(i + ',' + j);
      if (!isDuct(i, j)) { ends.push(mid(i, j)); continue; }
      q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    let best = ends[0], n = 1e9;
    for (const e of ends) { const l = route(fi, fj, e.i, e.j, true).length; if (l && l < n) { n = l; best = e; } }
    return best;
  }

  function step(dt: number, I: Input) {
    S.t += dt;
    if (S.caught > 0) {
      S.caught -= dt;
      if (S.caught <= 0) { S.caught = 0; you.x = S.wake.x; you.z = S.wake.z; S.lamp.heat = S.lamp.dead = 0; leave(); say('back'); }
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
  if (endless) enter();   /* nothing to start it but you */
  return S;
}
export type Sim = ReturnType<typeof makeSim>;
