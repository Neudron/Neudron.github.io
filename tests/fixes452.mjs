/* B3-08: interpolation remains render-only on both fixed-step paths. */
import { addGyms } from './fixtures/mtn-gyms.mjs';
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boot } from './lib/page.mjs';
const engine = readSrc(new URL('../js/core/engine.js', import.meta.url), 'utf8');
const plat = readSrc(new URL('../js/core/plat.js', import.meta.url), 'utf8');
assert.match(engine, /prevPX = px; prevPY = py; prevCamX = camX; prevCamY = camY;/);
assert.match(engine, /if \(selected && selected\.onEnter\) \{ engLog\('room\.hook', 'onEnter area ' \+ selected\.id \+ ' in ' \+ room\.id\); selected\.onEnter\(API\); \}\n    prevPX = px; prevPY = py; prevCamX = camX; prevCamY = camY;/);
assert.match(engine, /drawPX = prevPX \+ \(px - prevPX\) \* alpha/);
assert.match(engine, /drawCamX = prevCamX \+ \(camX - prevCamX\) \* alpha/);
assert.match(engine, /prevCamX = camX; prevCamY = camY; return;/);
assert.match(engine, /alpha = reduced \|\| hideTransitionPlayer \? 1 : acc \/ STEP/);
assert.match(plat, /prevX = player\.x; prevY = player\.y; prevCamX = camera\.x; prevCamY = camera\.y;/);
assert.match(plat, /placeCamera\(reduced \? -2 : \(current\.view === 'terraria' && \(Math\.abs\(player\.x - prevX\) > 48/);   /* v4 J3: -2 = locked follow, a jump over 48 px is a hard cut */
assert.match(plat, /prevX \+ \(player\.x - prevX\) \* Math\.min\(1, accumulator \/ STEP\)/);
assert.match(plat, /prevCamX \+ \(camera\.x - prevCamX\) \* \(reduced \? 1 : Math\.min\(1, accumulator \/ STEP\)\)/);
assert.match(plat, /prevX = player\.x; prevY = player\.y; prevCamX = camera\.x; prevCamY = camera\.y; player\.hitStop/);
assert.match(plat, /if \(current\.onOpen\) current\.onOpen\(opts\);\n    prevX = player\.x; prevY = player\.y; prevCamX = camera\.x; prevCamY = camera\.y;/);
for (const hz of [60, 120, 144]) {
  let acc = 0, sim = 0;
  for (let frame = 0; frame < hz; frame++) {
    acc += 1 / hz;
    while (acc + 1e-12 >= 1 / 60) { sim++; acc -= 1 / 60; }
  }
  assert.equal(sim, 60, hz + ' Hz schedule keeps 60 fixed updates');
}
function runEngine(hz) {
  const b = boot(), E = b.NEU.engine;
  E.enter('a1_clearing', 'default'); b.key('ArrowRight');
  for (let i = 0; i < hz; i++) b.pump(1, 1000 / hz);
  b.pump(1, 0.1);
  b.key('ArrowRight', false);
  const state = { x: E.api.player.x, y: E.api.player.y, camX: E.debug.cam.x, camY: E.debug.cam.y };
  E.leave(); b.w.close(); return state;
}
const engine60 = runEngine(60);
for (const hz of [120, 144]) {
  const state = runEngine(hz);
  assert.ok(Math.abs(state.x - engine60.x) < 0.01 && Math.abs(state.y - engine60.y) < 0.01 &&
    Math.abs(state.camX - engine60.camX) < 0.01 && Math.abs(state.camY - engine60.camY) < 0.01,
    'engine simulation state matches at ' + hz + ' Hz');
}
{
  const b = boot(), E = b.NEU.engine, draws = [], look = b.NEU.engineLook;
  const realDraw = look.drawPlayerPixi;
  look.drawPlayerPixi = function (root, x, y) { draws.push({ x, y }); return realDraw.apply(this, arguments); };
  E.enter('a1_clearing', 'default');
  if (b.NEU.tboxOpen && b.NEU.tboxOpen()) b.NEU.talk.close();   /* the arrival line is modal */
  E.api.cam.hold();
  b.pump(15, 16);
  const start = draws[draws.length - 1].x;
  b.key('ArrowRight');
  b.pump(1, 1000 / 60);
  const afterStep = E.api.player.x;
  const beforeFraction = draws[draws.length - 1].x;
  b.pump(1, 1000 / 120);
  const interpolated = draws[draws.length - 1].x;
  assert.equal(E.api.player.x, afterStep, 'render frame does not advance engine simulation');
  assert.ok(interpolated > beforeFraction && interpolated > start,
    'engineLook.drawPlayer receives an actually interpolated sprite coordinate: ' + JSON.stringify({ start, beforeFraction, interpolated, draws: draws.slice(-4) }));
  E.leave(); b.w.close();
}
function runPlat(hz) {
  const b = boot(), P = b.NEU.plat; addGyms(b.NEU);
  assert.equal(P.open('mtest_easy'), true);
  b.key('ArrowRight');
  for (let i = 0; i < hz; i++) P.tick(1000 / hz);
  P.tick(0.1);
  b.key('ArrowRight', false);
  const state = { x: P.state.x, y: P.state.y, cam: P.cam() };
  P.close(); b.w.close(); return state;
}
const plat60 = runPlat(60);
for (const hz of [120, 144]) {
  const state = runPlat(hz);
  assert.ok(Math.abs(state.x - plat60.x) < 0.01 && Math.abs(state.y - plat60.y) < 0.01 &&
    Math.abs(state.cam.x - plat60.cam.x) < 0.01 && Math.abs(state.cam.y - plat60.cam.y) < 0.01,
    'platform simulation state matches at ' + hz + ' Hz');
}
console.log('B3-08 interpolation assertions passed');
