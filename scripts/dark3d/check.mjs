#!/usr/bin/env node
/* node scripts/dark3d/check.mjs  plays the 3D dark without a picture, on ten seeds: every breaker and the door can be reached and a run
   can be won, whatever the order; in every one of them it comes: seen soon after it wakes, heard at your back, close, more than once; it is never in a vent before the second breaker,
   moves in your light only in steps, when the lamp blinks, and never gets you in the first seconds; holding it kills the lamp; being caught never loses a breaker. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { play } from './bot.mjs';
const r = await build({ stdin: { contents: "export * from './js/dark/map.ts'; export * from './js/dark/sim.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', write: false });
const M = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
const { BREAKERS, C, DOOR, PATROL, START, W, D, TUNE, at, cellOf, isDuct, makeSim, route } = M, DT = 1 / 60;
for (const b of [...BREAKERS, { i: DOOR.i - 1, j: DOOR.j }]) {
  assert(route(START.i, START.j, b.i, b.j, 'you').length, 'you reach ' + b.i + ',' + b.j);
  assert(route(PATROL[0].i, PATROL[0].j, b.i, b.j, 'crawl').length, 'it reaches ' + b.i + ',' + b.j);
}
let back = 0; const watch = (S, ev, was, at0) => {
  const f = S.foe; if (S.t < 1) back = 0;
  if (ev.some((e) => e.k === 'caught')) assert(!back || S.t - back > TUNE.spare, 'caught again ' + (S.t - back) + ' s after the last time');
  if (ev.some((e) => e.k === 'back')) back = S.t;
  if (ev.some((e) => e.k === 'caught')) assert(S.awake > TUNE.mercy / 2, 'caught at ' + S.awake + ' s, before you know what it is');
  assert(S.done() >= was, 'a breaker never goes back');
  const moved = f.held && f.mood !== 'cross' && f.mood === at0.mood && Math.hypot(f.x - at0.x, f.z - at0.z);
  if (moved) assert(S.awake >= TUNE.mercy && ev.some((e) => e.k === 'twitch') && moved <= TUNE.stride + 1e-6, 'it moved in the light at ' + S.t);
  if (f.mood !== 'off' && f.mood !== 'gone' && f.mood !== 'cross' && !S.crawls()) assert(!isDuct(...cellOf(f.x, f.z)), 'it is in a duct at ' + S.t);
};
const runs = Array.from({ length: 10 }, (_, k) => play(M, 3 + k * 977, watch, [[0, 1, 2, 3], [3, 0, 2, 1], [1, 2, 0, 3], [2, 1, 3, 0]][k % 4])); console.table(runs);
assert(runs.every((x) => x.won), 'every seed can be won');
for (const x of runs) assert(x.seen > 0 && x.seen < 40 && x.min < 5 && x.held >= 3 && x.behind >= 15 && x.caught <= 5, 'seed ' + x.seed + ': it has to come near, and not too often: ' + JSON.stringify(x));
const S = makeSim(); S.awake = 999; S.you.x = 21.5 * C; S.you.z = 13.5 * C; S.place('hunt', 21.5 * C, 10.5 * C); let out = 0;
for (let t = 0; t < TUNE.heat + 0.5; t += DT) { S.step(DT, { fwd: 0, side: 0, run: false, yaw: 0 }); for (const e of S.ev.splice(0)) if (e.k === 'lampout') out = S.t; }
assert(Math.abs(out - TUNE.heat) < 0.2, 'the lamp dies after ' + TUNE.heat + ' s, not ' + out);
/* one breaker on, then you hide in the duct by it and wait: first only sounds at your back, then it comes, looks in, and leaves by itself */
const A = makeSim(7), STILL = { fwd: 0, side: 0, run: false, yaw: 0 }; let signs = 0, came = 0, peers = 0, left = 0; A.you.x = BREAKERS[0].wx - 1; A.you.z = BREAKERS[0].wz; A.step(DT, { ...STILL, use: true }); A.you.x = 12.5 * C; A.you.z = 15.5 * C;
for (let t = 0; t < 120 && !left; t += DT) {
  A.step(DT, STILL);
  for (const e of A.ev.splice(0)) { if (e.k === 'sign') signs++; if (e.k === 'peer') peers++; if (e.k === 'left') left = t; }
  if (!came && A.foe.mood !== 'gone') came = t;
}
assert(signs >= 1 && came >= TUNE.shy - 1, 'only sounds for ' + TUNE.shy + ' s: ' + signs + ', it came at ' + came);
assert(peers >= 1 && left > came && A.times === 0, 'it looks into the duct and goes away by itself'); console.log('hiding: it came after ' + Math.round(came) + ' s, looked in ' + peers + ' time(s), gone ' + Math.round(left - came) + ' s later');
const Q = makeSim(); Q.awake = 1; Q.place('stalk', Q.you.x, Q.you.z - 1); let blinked = 0; for (let t = 0; t < 3; t += DT) { Q.step(DT, { ...STILL, yaw: 3 }); blinked += Q.ev.splice(0).filter((e) => e.k === 'blink').length; }
assert(!Q.times && blinked, 'the first time you run into it the lamp blinks and it is gone');
/* four on, into the hall: it stands before the door, and you can still get there */
const H = makeSim(); H.restore([true, true, true, true]); H.t = H.awake = 999; H.you.x = 29.5 * C; H.you.z = 15.5 * C; H.step(DT, { ...STILL, yaw: -Math.PI / 2 });
assert(H.foe.mood === 'stand' && DOOR.x - H.foe.x < 2 * C, 'it stands before the door');
for (let t = 0; t < 12 && H.foe.mood === 'stand'; t += DT) H.step(DT, { ...STILL, fwd: 1, yaw: -Math.PI / 2 });
assert(H.foe.mood === 'hunt', 'it does not go away: it comes');
for (let t = 0; t < 12 && H.foe.x > H.you.x; t += DT) H.step(DT, { ...STILL, fwd: 1, yaw: -Math.PI / 2 });
assert(!H.times && H.foe.x < H.you.x, 'walk right at it: the lamp goes out and it is behind you');
const B = makeSim(); B.awake = 999; B.lamp.dead = 9; B.place('stalk', B.you.x + 0.6, B.you.z); B.step(DT, STILL);
assert.equal(B.times, 1, 'in the dark, an arm away in your own cell, it has you');
console.log('ok  ' + W + 'x' + D);
