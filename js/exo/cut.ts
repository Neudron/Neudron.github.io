/* Entrances, exits, interludes: the little scenes between the attacks. Deaths and the end: cut-die.ts. Lane F4 owns cut*.ts.
   An entrance is <= 110 ticks (first meeting) or 60 (return), an exit <= 45, an interlude <= 120. */
import type { Script, TeamId } from './types.ts';
import { BOX } from './types.ts';
import type { Ctx, Sim, Thread } from './sim.ts';
import type { Cuts } from './flow.ts';
import { ARM_REST } from './mech.ts';
import { bez, clamp, depth, face, floorLight, holoOff, holoOn, lerp, mechs, out, reset, smooth, to, type Pt } from './cut-kit.ts';
import { lines } from './cut-lines.ts';
import { die, win } from './cut-die.ts';

/** what outlives a retry: the lines react to it */
export const memo = { sim: null as Sim | null, act: 0, tries: 0, first: 'thanatos' as TeamId, teams: [] as TeamId[], last: 'thanatos' as TeamId, threads: [] as Thread[] };
export const record = (c: Ctx) => ({ first: memo.first, teams: memo.teams, dead: (['thanatos', 'ares', 'twins'] as TeamId[]).filter((t) => c.s.teams[t].dead), hits: c.s.stats.hits, graze: c.s.stats.graze, tries: memo.tries });

/** One cut per team, called in a row. All but the last run beside the next one; the last waits for all of them. */
function* overlap(c: Ctx, t: TeamId, g: Script, stagger: number): Script {
  if (memo.sim === c.s && t !== memo.teams[memo.teams.length - 1]) { memo.threads.push(c.s.spawn(g, 'cut')); yield stagger; return; }
  yield* g;
  yield* c.join(...memo.threads); memo.threads = [];
}

/* ------------------------------------------------------------------ Draedon speaks */
function* before(c: Ctx, act: number, teams: TeamId[]): Script {
  if (memo.sim !== c.s) { memo.tries = act === memo.act ? memo.tries + 1 : act === 1 ? 0 : memo.tries; memo.sim = c.s; }
  memo.act = act; memo.teams = teams.slice(); memo.threads = [];
  if (act === 1) memo.first = teams[0];
  c.s.kill('holo');
  const l = lines(act, record(c)), line = l[c.r.int(l.length)], long = act === 5;
  if (act === 7) { c.s.emit('sky', { s: 'red' }); c.shake(0.25); }
  holoOn(c);
  c.s.spawn((function* () {
    const d = c.m('draedon');
    yield 8; c.pose(d, 'holo-talk'); c.say(line, long ? 190 : 160);
    if (!long) c.sfx('draedon/talk', 0.8);       /* act 5: the sound lane already voices it */
    yield long ? 120 : 90; c.pose(d, 'holo'); yield 50; yield* holoOff(c);
  })(), 'holo');
  yield act === 1 ? 62 : long ? 100 : 70;
}

/* ------------------------------------------------------------------ Thanatos */
/** the floor trembles, his length streams by far behind, then the head breaks out in front of the glass */
function* thanatosFirst(c: Ctx): Script {
  const m = c.m('thanatos'), floor = BOX.y + BOX.h / 2;
  depth(m, 5); c.put(m, -900, 250, 0);
  c.sfx('thanatos/charge', 0.5);
  yield* c.over(28, (u, i) => {
    if (i % 4 === 1) { c.shake(0.1 + u * 0.2); c.burst(c.r.range(340, 940), floor, 3, 'smoke', -Math.PI / 2, 'white'); c.burst(c.r.range(120, 1160), c.r.range(30, 90), 3, 'shard', Math.PI / 2, 'white'); }
    if (i === 14) c.ring(BOX.x, floor, 180, 'red');
  });
  c.sfx('thanatos/dash', 0.6); m.x = -260;
  yield* c.over(42, (u) => { depth(m, lerp(5, 2, u)); to(m, lerp(-260, 1900, u), 190 - Math.sin(u * Math.PI) * 100, true); });
  const p: [Pt, Pt, Pt, Pt] = [[200, 900], [230, -60], [640, -70], [640, 120]];
  c.put(m, p[0][0], p[0][1], -Math.PI / 2);
  yield* c.over(36, (u, i) => {
    const q = bez(...p, out(u));
    depth(m, u < 0.6 ? -0.65 : -0.65 * (1 - (u - 0.6) / 0.4)); to(m, q[0], q[1], true); m.jaw = u > 0.1 ? 1 : 0.3;
    if (i === 5) { c.title('THANATOS'); c.sfx('thanatos/roar', 1.2); c.shake(0.85); c.ring(q[0], q[1], 260, 'red'); c.warp(q[0], q[1], 340, 34); c.burst(q[0], q[1], 30, 'spark', -Math.PI / 2, 'red'); c.flash(0.25, 'red'); }
  });
  yield* c.over(4, () => { m.jaw *= 0.5; });
}
/** damaged, he forces his way back: stutters, coughs, roars */
function* thanatosBack(c: Ctx, hot: boolean): Script {
  const m = c.m('thanatos'), p: [Pt, Pt, Pt, Pt] = [[1500, 430], [1190, -80], [640, -70], [640, 120]];
  c.put(m, p[0][0], p[0][1], Math.PI); c.sfx('thanatos/dash', 0.5);
  let at = 0;
  yield* c.over(52, (_u, i) => {
    const stall = i % 17 > 12;           /* the drive catches, dies, catches */
    if (!stall) at = Math.min(1, at + 1 / 40);
    const q = bez(...p, out(at)); to(m, q[0], q[1], at < 1);
    m.unstable = hot ? 0.3 : stall ? 0.45 : 0.1; m.heat = hot ? 1 : 0; c.vents(i > 8 && i < 46 ? (hot ? 2 : 4) : 0);
    if (i % (hot ? 3 : 8) === 0) { const s = m.segs[c.r.int(10)]; c.burst(s.x, s.y, hot ? 4 : 2, 'smoke', -Math.PI / 2, 'white'); c.burst(s.x, s.y, 5, 'spark', 0, hot ? 'white' : 'gold'); }
    if (i % 17 === 13) c.shake(0.3);
    if (i === 36) { m.jaw = 1; c.sfx('thanatos/roar', 1); c.shake(0.6); c.ring(q[0], q[1], 200, 'red'); }
  });
  yield* c.over(8, (u) => { m.jaw = 1 - u; });
  c.vents(0); m.unstable = 0; m.heat = hot ? 0.3 : 0;
}

/* ------------------------------------------------------------------ Ares */
const FOLD: Pt[] = [[-140, 20], [-80, 100], [80, 100], [140, 20]];
const thrust = (c: Ctx, x: number, y: number): void => { for (const dx of [-150, -60, 60, 150]) c.burst(x + dx, y + 80, 2, 'ember', Math.PI / 2, 'orange'); };
function unfold(c: Ctx, i: number): void {
  const m = c.m('ares'), a = m.arms[i];
  a.tx = ARM_REST[i][0]; a.ty = ARM_REST[i][1]; a.k = 0.14; a.glow = 1; a.kick = 1;
  c.sfx('ares/unsheathe', 0.7); c.shake(0.25); c.burst(a.x, a.y, 10, 'spark', 0, 'gold');
}
/** down on four braking thrusters, the box rings like a bell, four counts, then the core */
function* aresFirst(c: Ctx): Script {
  const m = c.m('ares');
  c.put(m, 640, -420, 0); m.dark = 0.55; m.arms.forEach((a, i) => { a.tx = FOLD[i][0]; a.ty = FOLD[i][1]; a.glow = 0; a.x = 640 + a.tx; a.y = -420 + a.ty; });
  c.sfx('ares/whoosh', 1);
  yield* c.over(40, (u, i) => {
    to(m, 640, lerp(-420, 128, 1 - (1 - u) ** 2));
    if (i % 3 === 0) { thrust(c, 640, m.y); c.shake(0.08 + u * 0.1); }
    if (i % 8 === 0) c.warp(640, m.y + 140, 180, 16);
  });
  c.ring(640, BOX.y - BOX.h / 2, 300, 'white'); c.shake(0.75); c.sfx('twins/box', 1.2); c.sfx('thanatos/slam', 0.8);
  c.burst(420, BOX.y - BOX.h / 2, 8, 'smoke', Math.PI, 'white'); c.burst(860, BOX.y - BOX.h / 2, 8, 'smoke', 0, 'white');
  yield* c.over(10, (u) => { to(m, 640, 128 + Math.sin(u * Math.PI) * 18); m.dark = 0.55 - u * 0.15; });
  let step = 0;
  for (const i of [1, 2, 0, 3]) { unfold(c, i); m.dark = Math.max(0, 0.36 - step++ * 0.12); yield 10; }
  yield 4;
  m.dark = 0; c.title('ARES'); c.flash(0.3, 'violet'); c.ring(640, 150, 170, 'violet'); c.sfx('ares/charge', 1); c.shake(0.4);
  yield 16;
}
/** crooked, one thruster gone, slams to a stop and snaps its arms out two at a time */
function* aresBack(c: Ctx, hot: boolean): Script {
  const m = c.m('ares');
  c.put(m, 840, -340, -0.4); m.arms.forEach((a, i) => { a.tx = FOLD[i][0]; a.ty = FOLD[i][1] + 90; a.x = 840 + a.tx; a.y = -340 + a.ty; });
  c.sfx('ares/whoosh', 0.8);
  yield* c.over(24, (u, i) => {
    to(m, lerp(840, 640, u), lerp(-340, 140, u * u)); m.a = -0.4 + Math.sin(i * 0.7) * 0.06; m.unstable = 0.4;
    if (i % 3 === 0) { c.burst(m.x - 120, m.y + 70, 4, 'ember', Math.PI / 2, 'orange'); c.burst(m.x + 130, m.y + 40, 2, 'smoke', -Math.PI / 2, 'white'); }
  });
  c.shake(0.8); c.sfx('thanatos/slam', 1); c.ring(640, BOX.y - BOX.h / 2, 260, 'white'); c.burst(640, 220, 26, 'spark', Math.PI / 2, 'gold');
  yield* c.over(30, (u, i) => {
    to(m, 640, 140 - Math.sin(clamp(u * 2) * Math.PI) * 22); m.a = -0.4 * Math.cos(u * 9) * (1 - u); m.unstable = 0.4 * (1 - u); m.heat = hot ? 1 - u * 0.5 : 0;
    if (i === 8) { unfold(c, 1); unfold(c, 2); }
    if (i === 17) { unfold(c, 0); unfold(c, 3); }
    if (hot && i % 4 === 0) { c.burst(560, 80, 3, 'smoke', -Math.PI / 2, 'white'); c.burst(720, 80, 3, 'smoke', -Math.PI / 2, 'white'); }
  });
  m.a = 0; m.unstable = 0; c.sfx('ares/charge', 0.9); c.ring(640, 160, 150, hot ? 'gold' : 'violet');
  yield 6;
}

/* ------------------------------------------------------------------ the twins */
const MARK = { artemis: [260, 112] as Pt, apollo: [1020, 112] as Pt };
const EYE = { artemis: 'orange', apollo: 'green' } as const;
function trail(c: Ctx, t: TeamId): void { for (const m of mechs(c, t)) c.burst(m.x - Math.cos(m.a) * 50, m.y - Math.sin(m.a) * 50, 3, 'ember', m.a + Math.PI, EYE[m.id as 'artemis']); }
/** two glints in the dark, a crossing dash, a skid, and both look at you */
function* twinsFirst(c: Ctx): Script {
  const [A, P] = mechs(c, 'twins');
  for (const [m, x, y] of [[A, 350, 130], [P, 930, 96]] as const) { depth(m, 4); c.put(m, x, y, c.aim(x, y)); m.dark = 0.85; }
  yield* c.over(36, (_u, i) => {
    for (const [m, at] of [[A, 6], [P, 20]] as const) {
      m.lens = i >= at && i < at + 14 ? Math.sin((i - at) / 14 * Math.PI) : 0;
      if (i === at + 5) { c.burst(m.x, m.y, 1, 'star', 0, EYE[m.id as 'artemis']); c.ring(m.x, m.y, 46, EYE[m.id as 'artemis']); c.sfx(`twins/glint-${EYE[m.id as 'artemis']}`); }
    }
  });
  c.sfx('twins/dash', 1);
  for (const [m, x] of [[A, 1420], [P, -140]] as const) { depth(m, 0); m.dark = 0; c.put(m, x, 60, x > 640 ? Math.PI : 0); c.pose(m, 'charge'); m.flame = 1; }
  /* they cross over the box: Artemis high, Apollo low */
  yield* c.over(34, (u, i) => {
    const e = out(u);
    to(A, lerp(1420, MARK.artemis[0], e), lerp(60, MARK.artemis[1], e) - Math.sin(u * Math.PI) * 34, true);
    to(P, lerp(-140, MARK.apollo[0], e), lerp(60, MARK.apollo[1], e) + Math.sin(u * Math.PI) * 70, true);
    if (i % 2 === 0) trail(c, 'twins');
    if (i === 14) { c.shake(0.45); c.warp(640, 120, 380, 30); }
    if (i === 22) { c.sfx('twins/skid', 1); for (const m of [A, P]) c.burst(m.x, m.y + 30, 14, 'spark', m.a, 'gold'); }
  });
  for (const m of [A, P]) { c.pose(m, 'idle'); m.flame = 0.15; }
  yield* c.over(20, () => { face(c, A, 0.18); face(c, P, 0.18); });
  c.title('ARTEMIS AND APOLLO');
  yield* c.over(20, (u) => { A.lens = P.lens = Math.sin(u * Math.PI) * 0.8; face(c, A); face(c, P); });
}
function* twinsBack(c: Ctx, hot: boolean): Script {
  const [A, P] = mechs(c, 'twins');
  for (const [m, x] of [[A, -80], [P, 1360]] as const) { c.put(m, x, -160, c.aim(x, -160)); c.pose(m, 'charge'); m.flame = 1; }
  c.sfx('twins/dash', 0.9);
  yield* c.over(32, (u, i) => {
    for (const [m, x] of [[A, -80], [P, 1360]] as const) {
      const g = MARK[m.id as 'artemis'];
      to(m, lerp(x, g[0], out(u)), lerp(-160, g[1], out(u)) + Math.sin(u * Math.PI) * 60, true); m.unstable = 0.35; m.heat = hot ? 1 : 0;
      if (i % (hot ? 2 : 4) === 0) c.burst(m.x, m.y, 3, 'smoke', -Math.PI / 2, 'white');
    }
    trail(c, 'twins');
    if (i === 20) { c.sfx('twins/brake', 1); c.shake(0.5); for (const m of [A, P]) c.burst(m.x, m.y + 30, 18, 'spark', m.a, 'gold'); }
  });
  for (const m of [A, P]) { c.pose(m, 'idle'); m.flame = 0.15; }
  yield* c.over(28, (u, i) => {
    face(c, A, 0.2); face(c, P, 0.2); A.unstable = P.unstable = 0.35 * (1 - u); A.heat = P.heat = hot ? 1 - u * 0.6 : 0;
    A.lens = P.lens = i > 10 ? Math.sin(clamp((i - 10) / 16) * Math.PI) : 0;
    if (i === 12) { c.sfx('twins/lens', 0.9); c.ring(A.x, A.y, 60, 'orange'); c.ring(P.x, P.y, 60, 'green'); }
  });
}

const FIRST: Record<TeamId, (c: Ctx) => Script> = { thanatos: thanatosFirst, ares: aresFirst, twins: twinsFirst };
const BACK: Record<TeamId, (c: Ctx, hot: boolean) => Script> = { thanatos: thanatosBack, ares: aresBack, twins: twinsBack };

function* enter(c: Ctx, t: TeamId, act: number): Script {
  const first = act <= 2, M = mechs(c, t);
  for (const m of M) reset(m);
  yield* overlap(c, t, (function* () {
    if (act === 7) { c.s.emit('sky', { s: 'red' }); c.flash(0.35, 'red'); c.shake(0.5); }
    yield* first ? FIRST[t](c) : BACK[t](c, act === 7);
    for (const m of M) { m.alive = true; m.touch = m.id === 'thanatos'; m.lens = 0; depth(m, 0); }
  })(), act === 2 ? 70 : act === 3 ? 14 : 40);
}

/* ------------------------------------------------------------------ leaving */
/** he dives away into the depth; Ares climbs out on its thrusters; the eyes streak off two ways */
function* exit(c: Ctx, t: TeamId): Script {
  const M = mechs(c, t);
  for (const m of M) { m.alive = m.touch = false; m.lens = 0; m.vx = m.vy = 0; m.unstable = 0; }
  if (t === 'thanatos') {
    const m = M[0], side = m.x < 640 ? -1 : 1;
    let v = 14; m.tz = 5; m.jaw = 0; c.vents(0); c.pose(m, 'idle'); c.sfx('thanatos/dash', 0.8);
    yield* c.over(45, () => { v = Math.min(62, v + 1.6); c.steer(m, 640 + side * 900, 1300, v, 0.11); });
  } else if (t === 'ares') {
    const m = M[0], x = m.x, y = m.y;
    m.tz = 0; m.arms.forEach((a, i) => { a.tx = FOLD[i][0]; a.ty = FOLD[i][1]; a.k = 0.16; a.swing = -1; a.charge = 0; }); c.pose(m, 'idle'); c.sfx('ares/retreat', 1);
    yield* c.over(10, (u) => { to(m, x, y + Math.sin(u * Math.PI / 2) * 24); m.a *= 0.8; });
    m.tz = 1.6; c.sfx('ares/whoosh', 1); c.shake(0.45); c.ring(m.x, m.y + 90, 220, 'orange'); floorLight(c, m.x);
    yield* c.over(35, (u, i) => { to(m, x, y + 24 - u * u * (y + 620)); if (i % 2 === 0) thrust(c, m.x, m.y); });
  } else {
    const from = M.map((m) => [m.x, m.y] as Pt);
    for (const m of M) { m.tz = 0; c.pose(m, 'charge'); }
    c.sfx('twins/charge', 0.9);
    yield* c.over(12, (u) => M.forEach((m, k) => { const d = k ? -1 : 1; to(m, from[k][0] + d * 46 * smooth(u), from[k][1] + 14 * smooth(u)); m.a = Math.atan2(-600 - m.y, (k ? 1900 : -620) - m.x); m.flame = u; }));
    c.sfx('twins/dash', 1.1); c.shake(0.5); for (const m of M) c.ring(m.x, m.y, 110, EYE[m.id as 'artemis']);
    const go = M.map((m) => [m.x, m.y] as Pt);
    yield* c.over(33, (u) => { M.forEach((m, k) => to(m, lerp(go[k][0], k ? 1900 : -620, u * u), lerp(go[k][1], -600, u * u))); trail(c, t); });
  }
  for (const m of M) { m.on = false; m.vx = m.vy = 0; }
}
function* leave(c: Ctx, t: TeamId): Script { yield* overlap(c, t, exit(c, t), 8); }

export const CUTS: Cuts = { enter, leave, die, before, win };
