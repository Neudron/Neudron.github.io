#!/usr/bin/env node
/* node scripts/dark3d/check.mjs  plays the 3D dark without a picture, on ten seeds: every breaker and the door can be reached and a run
   can be won; it is never in a duct, never moves in your light, is not shown before its time and never catches you before that;
   holding it kills the lamp; being caught never loses a breaker. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const r = await build({ stdin: { contents: "export * from './js/dark/map.ts'; export * from './js/dark/sim.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', write: false });
const M = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
const { BREAKERS, DOOR, PATROL, START, W, D, TUNE, at, cellOf, isDuct, makeSim, route } = M, DT = 1 / 60;
for (const b of [...BREAKERS, { i: DOOR.i - 1, j: DOOR.j }]) {
  assert(route(START.i, START.j, b.i, b.j, false).length, 'you reach ' + b.i + ',' + b.j);
  assert(route(PATROL[0].i, PATROL[0].j, b.i, b.j, true).length, 'it reaches ' + b.i + ',' + b.j);
}
/** knows the way, walks, dawdles by seed, looks round when it is close, backs off while it is held */
function play(seed) {
  const S = makeSim(seed), goals = [...BREAKERS, { i: DOOR.i - 1, j: DOOR.j }], n = {}; let yaw = 0, k = 0, near = 0, idle = 0, r = seed; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  while (!S.through && S.t < 1200) {
    const y = S.you, f = S.foe, [i, j] = cellOf(y.x, y.z), g = goals[k], p = route(i, j, g.i, g.j, false);
    const to = k === 4 && S.open >= 1 ? DOOR : p[1] || (k < 4 ? { x: g.wx, z: g.wz } : DOOR), want = Math.atan2(-(to.x - y.x), -(to.z - y.z));
    const scared = f.shown && f.mood === 'hunt' && f.d < 7 && S.lamp.dead <= 0 && S.lamp.heat < 0.7;
    yaw = scared ? Math.atan2(-(f.x - y.x), -(f.z - y.z)) : want;
    if (idle > 0) idle -= DT; else if (rnd() < 0.0012) idle = 2 + rnd() * 14;
    const still = idle > 0 && f.mood !== 'hunt' ? 0 : 1, was = S.done(), fx = f.x, fz = f.z, mood = f.mood;
    S.step(DT, { fwd: still * Math.cos(want - yaw), side: still * -Math.sin(want - yaw), run: S.lamp.dead > 0 || (f.mood === 'hunt' && f.d < 7 && !scared), yaw, use: p.length < 2 });
    for (const e of S.ev.splice(0)) { n[e.k] = (n[e.k] || 0) + 1; if (e.k === 'caught') assert(f.shown, 'caught by something not there yet'); }
    assert(S.done() >= was, 'a breaker never goes back');
    if (f.held && f.mood === mood) assert(f.x === fx && f.z === fz, 'it moved in the light at ' + S.t);
    if (f.mood !== 'off' && f.mood !== 'gone') assert(!isDuct(...cellOf(f.x, f.z)), 'it is in a duct at ' + S.t);
    if (f.shown && f.d < 8) near += DT;
    while (k < 4 && S.thrown[k]) k++;
  }
  return { seed, won: S.through, t: Math.round(S.t), near: Math.round(near), caught: n.caught || 0, held: n.held || 0, lampout: n.lampout || 0, left: n.left || 0, knock: n.knock || 0 };
}
const runs = Array.from({ length: 10 }, (_, k) => play(3 + k * 977)); console.table(runs);
assert(runs.every((x) => x.won), 'every seed can be won');
const S = makeSim(); S.awake = 999; S.foe.shown = true; S.place('hunt', S.you.x, S.you.z - 4); let out = 0;
for (let t = 0; t < TUNE.heat + 0.5; t += DT) { S.step(DT, { fwd: 0, side: 0, run: false, yaw: 0 }); for (const e of S.ev.splice(0)) if (e.k === 'lampout') out = S.t; }
assert(Math.abs(out - TUNE.heat) < 0.2, 'the lamp dies after ' + TUNE.heat + ' s, not ' + out);
/* one breaker on, then you hide in the duct by it and wait: first only knocks, later it comes, stays a while, and leaves by itself */
const A = makeSim(7), duct = { x: 12.5 * 2.4, z: 11.5 * 2.4 }; let knocks = 0, seenAt = 0, left = 0; A.you.x = BREAKERS[0].wx - 1; A.you.z = BREAKERS[0].wz; A.step(DT, { fwd: 0, side: 0, run: false, yaw: 0, use: true }); A.you.x = duct.x; A.you.z = duct.z;
for (let t = 0; t < 600 && !left; t += DT) {
  A.step(DT, { fwd: 0, side: 0, run: false, yaw: 0 });
  for (const e of A.ev.splice(0)) { if (e.k === 'knock') knocks++; if (e.k === 'left') left = t; }
  if (A.foe.shown && !seenAt) seenAt = t;
  if (seenAt && A.foe.mood === 'roam' && A.foe.d > 9) A.place('hunt', 14.5 * 2.4, 11.5 * 2.4);      /* bring it to the mouth, the rest is its own */
}
assert(knocks >= 3 && seenAt >= TUNE.shy - 1, 'signs only for ' + TUNE.shy + ' s: ' + knocks + ' knocks, shown at ' + seenAt);
assert(left > seenAt && A.times === 0, 'it goes away by itself'); console.log('signs: ' + knocks + ' knocks, shown after ' + Math.round(seenAt) + ' s, gone again ' + Math.round(left - seenAt) + ' s later');
const Q = makeSim(); Q.foe.shown = false; Q.place('roam', Q.you.x, Q.you.z - 1); for (let t = 0; t < 5; t += DT) Q.step(DT, { fwd: 0, side: 0, run: true, yaw: 3 });
assert(!Q.caught && !Q.times, 'signs only: it cannot catch you yet');
const B = makeSim(); B.awake = 999; B.foe.shown = true; B.lamp.dead = 9; B.place('roam', B.you.x + 0.6, B.you.z); B.step(DT, { fwd: 0, side: 0, run: false, yaw: 0 });
assert.equal(B.times, 1, 'in the dark, an arm away in your own cell, it has you');
console.log('ok  ' + W + 'x' + D);
