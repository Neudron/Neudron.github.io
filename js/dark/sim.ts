/* The dark, without a picture: you, the maze, and what was left in the bulb.
   Pure: no DOM, no clock, no three.js. The renderer reads the state and the events.

   It walks only where there is no light. In your beam it hangs still, and the lamp overheats while you hold it there.
   It never knows where you are: it hears, it sees a lit lamp, it searches. A director only says roughly where to look,
   and sends it away when it has been close for long enough. Why: plans/dark-3d/research/fear.md */
import { BREAKERS, C, CHAIR, DOOR, PATROL, PILLAR, SEATS, START, at, cellOf, isDuct, mid, open, route, sees } from './map.ts';
import type { Spot } from './map.ts';

export const TUNE = {
  walk: 2.7, run: 4.7, duck: 1.9, body: 0.34, eye: 1.62, duckEye: 0.72, use: 2,
  roam: 1.3, hunt: 4.1, reach: 1.1, wait: 4.5,
  sight: 18, dark: 3,                       /* m it sees you at: lamp lit, lamp out */
  loud: 16, soft: 5, crawl: 1.5,            /* m your steps carry: running, walking, in a duct */
  beam: 0.5, far: 13,                       /* the part of the light that holds it: half angle, m */
  heat: 4.5, cool: 9, dead: 5.5,            /* s of holding until the lamp dies, s to cool, s it stays out */
  shy: 80,                                  /* s after it wakes in which there are only signs of it */
  gone: [30, 30, 25, 18, 10],               /* s of quiet after it leaves, by breakers thrown */
  honest: 3,                                /* from this many breakers on it makes no hum */
  /* endless: the lamp heats twice as fast after `hotter` m walked (never past `hottest` times), a thrown breaker stays on `lapse` s */
  hotter: 250, hottest: 4, lapse: 60
};
export type Mood = 'off' | 'gone' | 'roam' | 'hunt' | 'peer';
export type Ev = 'step' | 'foestep' | 'breaker' | 'dead' | 'found' | 'wake' | 'held' | 'peer' | 'lampout' | 'lampin' | 'knock' | 'creak' | 'left' | 'caught' | 'back' | 'locked' | 'open' | 'through';
export interface Input { /** -1..1, in the camera's own axes */ fwd: number; side: number; run: boolean; yaw: number; use?: boolean; /** lamp on or off */ lamp?: boolean; }
export interface Foe { mood: Mood; x: number; z: number; yaw: number; d: number; walked: number; /** in your light: it does not move */ held: boolean; /** false while there are only signs of it */ shown: boolean; t: number; }

export function makeSim(seed = 11, endless = false) {
  const you = { x: START.x, z: START.z, yaw: 0, eye: TUNE.eye, walked: 0, speed: 0, duct: false };
  const foe: Foe = { mood: 'off', x: 0, z: 0, yaw: 0, d: 99, walked: 0, held: false, shown: false, t: 0 };
  const S = {
    t: 0, you, foe, thrown: [false, false, false, false], found: false, open: 0, through: false,
    lamp: { on: true, heat: 0, dead: 0 }, menace: 0, /** s since it woke */ awake: 0, /** how often it had you: the maze changes with it */ times: 0,
    /** seconds left of being caught; you wake at `wake` */ caught: 0, wake: START as Spot, ev: [] as { k: Ev; n: number }[],
    step, done, place, lit, hums, hear, restore, warp
  };
  const since = [0, 0, 0, 0];
  let path: Spot[] = [], think = 0, last: Spot = START, foot = 0, foeFoot = 0, rest = 0, sign = 20, creakAt = 34;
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
    if (done() && foe.mood === 'off') enter();
  }
  /** dev: every breaker on, at the door */
  function warp() { restore([true, true, true, true]); you.x = DOOR.x - TUNE.use; you.z = DOOR.z; leave(); }
  function find() { if (!S.found) { S.found = true; say('found'); } }

  function place(mood: Mood, x: number, z: number) { foe.mood = mood; foe.x = x; foe.z = z; foe.t = 0; foe.d = Math.hypot(x - you.x, z - you.z); path = []; think = 0; }
  function leave() { foe.mood = 'gone'; foe.held = false; rest = TUNE.gone[done()]; S.menace = 0; say('left'); }
  /** back into the maze at the far end of it, never in sight, looking roughly your way */
  function enter() {
    const p = PATROL.filter((q) => !sees(q.x, q.z, you.x, you.z)).sort((a, b) => Math.hypot(b.x - you.x, b.z - you.z) - Math.hypot(a.x - you.x, a.z - you.z))[0] || PATROL[0];
    place('roam', p.x, p.z); hint();
  }
  /** the director: a cell some way off from you, never your own */
  function hint() {
    const [yi, yj] = cellOf(you.x, you.z);
    for (let k = 0; k < 40; k++) {
      const i = yi + Math.round((rnd() - 0.5) * 10), j = yj + Math.round((rnd() - 0.5) * 10), n = Math.abs(i - yi) + Math.abs(j - yj);
      if (n >= 2 && open(i, j) && !isDuct(i, j) && at(i, j) !== 'I' && at(i, j) !== 'c') { last = mid(i, j); return; }
    }
    last = PATROL[Math.floor(rnd() * PATROL.length)];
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
    if (foot > (run ? 1.25 : 0.85)) { foot = 0; say('step', run ? 1 : 0); if (foe.d < (you.duct ? TUNE.crawl : run ? TUNE.loud : TUNE.soft)) notice(); }
  }

  function use() {
    for (let k = 0; k < 4; k++) {
      const b = BREAKERS[k];
      if (S.thrown[k] || Math.hypot(you.x - b.wx, you.z - b.wz) > TUNE.use) continue;
      S.thrown[k] = true; S.wake = b; since[k] = S.t; say('breaker', k);
      if (foe.mood === 'off') { enter(); say('wake'); }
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
    if (foe.mood === 'off' || foe.mood === 'gone' || !foe.shown) return;
    const [i, j] = cellOf(you.x, you.z); last = mid(i, j); think = 0;
    if (foe.mood !== 'hunt') { foe.mood = 'hunt'; foe.t = 0; }
  }

  function thing(dt: number) {
    if (foe.mood === 'off') return;
    S.awake += dt; foe.t += dt;
    const shown = S.awake > TUNE.shy || done() > 1;
    if (!shown) {
      sign -= dt; if (sign <= 0) { sign = 16 + rnd() * 14; say('knock', Math.floor(rnd() * 3)); }
      creakAt -= dt; if (creakAt <= 0) { creakAt = 26 + rnd() * 20; say('creak', Math.floor(rnd() * 3)); }
    }
    if (foe.mood === 'gone') { foe.d = 99; rest -= dt; if (rest <= 0) enter(); return; }
    foe.d = Math.hypot(foe.x - you.x, foe.z - you.z);
    const see = foe.d < TUNE.sight && sees(foe.x, foe.z, you.x, you.z);
    if (shown && !foe.shown && !see) foe.shown = true;            /* never popping up before your eyes */
    const ahead = (-Math.sin(you.yaw) * (foe.x - you.x) - Math.cos(you.yaw) * (foe.z - you.z)) / (foe.d || 1);
    const held = see && lit() && foe.d < TUNE.far && ahead > Math.cos(TUNE.beam);
    if (held && !foe.held && foe.shown) say('held');
    foe.held = held;
    S.menace = Math.max(0, S.menace + dt * (!foe.shown ? 0 : foe.mood === 'peer' ? 0.065 : foe.d < 6 ? 0.05 : foe.d < 10 && see ? 0.035 : -0.008));
    if (S.menace >= 1 && (!see || (foe.mood === 'peer' && foe.t > TUNE.wait * 0.7))) return leave();
    if (held) return;
    if (see && !you.duct && foe.d < (lit() ? TUNE.sight : TUNE.dark)) notice();
    if (foe.d < TUNE.reach && see && !you.duct && foe.mood === 'hunt' && foe.shown) { S.caught = 1.1; foe.yaw = Math.atan2(-(you.x - foe.x), -(you.z - foe.z)); say('caught', S.times++); return; }
    const [fi, fj] = cellOf(foe.x, foe.z);
    think -= dt;
    if (think <= 0) {
      think = 0.3;
      const to = isDuct(last.i, last.j) ? mouth(last, fi, fj) : last;   /* too tall for the duct: the nearest end of it */
      path = route(fi, fj, to.i, to.j, true); if (path.length > 1) path.shift();
      if (foe.mood !== 'peer' && Math.hypot(foe.x - to.x, foe.z - to.z) < 0.5) {
        const wasHunt = foe.mood === 'hunt';
        foe.mood = wasHunt ? 'peer' : 'roam'; foe.t = 0;
        if (wasHunt && foe.shown) say('peer');
        if (foe.mood === 'roam') hint();
      }
    }
    if (foe.mood === 'peer') { if (foe.t > TUNE.wait) { foe.mood = 'roam'; foe.t = 0; hint(); } return; }
    const p = foe.mood === 'hunt' && see && foe.d < C * 1.2 && !you.duct ? you : path[0];
    if (!p) return;
    const dx = p.x - foe.x, dz = p.z - foe.z, d = Math.hypot(dx, dz);
    if (d < 0.25 && path.length > 1) { path.shift(); return; }
    if (d < 0.02) return;
    const v = Math.min(d, (foe.mood === 'hunt' ? TUNE.hunt : TUNE.roam) * dt);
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
    thing(dt);
  }
  if (endless) enter();   /* nothing to start it but you */
  return S;
}
export type Sim = ReturnType<typeof makeSim>;
