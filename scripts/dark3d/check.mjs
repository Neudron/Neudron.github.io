#!/usr/bin/env node
/* node scripts/dark3d/check.mjs  plays the 3D dark without a picture, on ten seeds: every breaker and the door can be reached and a run
   can be won; it is never in a duct, never moves in your light, is not shown before its time and never catches you before that;
   holding it kills the lamp; being caught never loses a breaker. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { play } from './bot.mjs';
const r = await build({ stdin: { contents: "export * from './js/dark/map.ts'; export * from './js/dark/sim.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', write: false });
const M = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
const { BREAKERS, DOOR, PATROL, START, W, D, TUNE, at, cellOf, isDuct, makeSim, route } = M, DT = 1 / 60;
for (const b of [...BREAKERS, { i: DOOR.i - 1, j: DOOR.j }]) {
  assert(route(START.i, START.j, b.i, b.j, false).length, 'you reach ' + b.i + ',' + b.j);
  assert(route(PATROL[0].i, PATROL[0].j, b.i, b.j, true).length, 'it reaches ' + b.i + ',' + b.j);
}
const watch = (S, ev, was, at0) => {
  const f = S.foe;
  if (ev.some((e) => e.k === 'caught')) assert(f.shown, 'caught by something not there yet');
  assert(S.done() >= was, 'a breaker never goes back');
  if (f.held && f.mood === at0.mood) assert(f.x === at0.x && f.z === at0.z, 'it moved in the light at ' + S.t);
  if (f.mood !== 'off' && f.mood !== 'gone') assert(!isDuct(...cellOf(f.x, f.z)), 'it is in a duct at ' + S.t);
};
const runs = Array.from({ length: 10 }, (_, k) => play(M, 3 + k * 977, watch)); console.table(runs);
assert(runs.every((x) => x.won), 'every seed can be won');
const S = makeSim(); S.awake = 999; S.foe.shown = true; S.you.x = PATROL[2].x; S.you.z = PATROL[2].z; S.place('hunt', S.you.x, S.you.z - 2.4); let out = 0;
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
