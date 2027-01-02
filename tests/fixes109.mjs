/* fixes109.mjs — the dark: the room's rules (js/dark sim) and what NEU.dark keeps around it.
   Run: node tests/fixes109.mjs

   The room itself is three.js and never loads here: the sim is driven directly,
   and NEU.dark gets a stand-in module. Walk mode is drawn with a Pixi stub. */

import * as map from '../js/dark/map.ts';
import * as sim from '../js/dark/sim.ts';
import { play } from '../scripts/dark3d/bot.mjs';
import { readSrc } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import { installGfxStub } from './lib/gfx-stub.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const until = async (cond) => { for (let t = Date.now(); !cond(); await new Promise((r) => setTimeout(r, 5))) if (Date.now() - t > 20000) return false; return true; };

/* ── the sim ── */
const M = { ...map, ...sim }, { BREAKERS, C, DOOR, PATROL, START, TUNE, makeSim, route } = M, DT = 1 / 60;
const STILL = { fwd: 0, side: 0, run: false, yaw: 0 };
const run = (S, s, I = STILL) => { const ev = []; for (let t = 0; t < s; t += DT) { S.step(DT, I); ev.push(...S.ev.splice(0).map((e) => e.k)); } return ev; };
ok('every breaker and the door can be reached, by you and by it', [...BREAKERS, { i: DOOR.i - 1, j: DOOR.j }].every((b) => route(START.i, START.j, b.i, b.j, false).length && route(PATROL[0].i, PATROL[0].j, b.i, b.j, true).length));
{
  const r = play(M, 2934);
  ok('a run can be won', r.won);
  ok('and it follows you there: seen soon, close, heard at your back', r.seen > 0 && r.seen < 40 && r.min < 5 && r.held >= 3 && r.behind >= 15);
}
{
  const S = makeSim(); S.restore([true, false, true, false]);
  ok('breakers left on come back on, and it is already up', S.done() === 2 && S.foe.mood !== 'off' && S.wake === BREAKERS[2]);
  S.awake = 999; S.lamp.dead = 9; S.place('stalk', S.you.x + 0.6, S.you.z);
  const ev = run(S, 1.5);
  ok('a catch never loses a breaker', ev.includes('caught') && ev.includes('back') && S.done() === 2 && S.you.x === BREAKERS[2].x);
}
{
  const S = makeSim(), E = makeSim(11, true);
  ok('in endless it is up from the start', S.foe.mood === 'off' && E.foe.mood !== 'off');
  for (const x of [S, E]) { x.awake = 999; x.you.x = 2.5 * C; x.you.z = 12.5 * C; x.you.walked = TUNE.hotter; x.place('hunt', 2.5 * C, 9.5 * C); }
  run(S, TUNE.heat * 0.6); run(E, TUNE.heat * 0.6);
  ok('in endless the walked metres make the lamp die sooner', S.lamp.dead === 0 && E.lamp.dead > 0);
  const L = makeSim(11, true); L.foe.mood = 'off';
  L.you.x = BREAKERS[0].wx; L.you.z = BREAKERS[0].wz; run(L, DT, { ...STILL, use: true });
  ok('a breaker goes on', L.done() === 1);
  ok('and in endless it goes dead again', run(L, TUNE.lapse + 1).includes('dead') && L.done() === 0);
  L.restore([true, true, true, true]); L.you.x = DOOR.x - TUNE.use; L.you.z = DOOR.z;
  ok('the endless door stays shut', run(L, DT, { ...STILL, use: true }).includes('locked') && !L.open);
}
{
  const H = makeSim(); H.awake = 999; H.you.x = PATROL[0].x; H.you.z = PATROL[0].z;
  H.place('stalk', H.you.x + 12, H.you.z); H.hear(8);
  ok('hammer noise beyond earshot never alerts it', H.foe.mood === 'stalk');
  H.hear(14);
  ok('hammer noise within earshot draws it to hunt', H.foe.mood === 'hunt');
  H.place('hunt', H.you.x, H.you.z); H.foe.x = H.you.x + 0.1; H.foe.z = H.you.z; H.you.x += 9; H.foe.d = 9;
  const ev = run(H, 0.5);
  ok('reaching a hunt spot transitions to peer and emits peer', H.foe.mood === 'peer' && ev.includes('peer'));
}

/* ── NEU.dark around it ── */
const dom = new JSDOM('<!doctype html><body><button id="lightsToggle"></button><div id="dk" hidden><canvas id="dkCanvas"></canvas></div></body>',
                      { runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
let queued = null;
w.requestAnimationFrame = (cb) => { queued = cb; return 1; };
w.cancelAnimationFrame = () => { queued = null; };
w.HTMLCanvasElement.prototype.getContext = function () {
  const st = { fillStyle: '', globalCompositeOperation: 'source-over' };
  return this._ctx || (this._ctx = new Proxy({}, {
    get: (t, k) => (k in st ? st[k] : k === 'getTransform' ? () => new w.DOMMatrix() : k === 'measureText' ? () => ({ width: 0 }) : () => {}),
    set: (t, k, v) => { st[k] = v; return true; },
  }));
};
const gfx = installGfxStub(w);
/* eval'd scripts cannot import() under jsdom: the one call goes through here */
w.eval(readSrc(path.join(ROOT, 'js', 'game', 'dark.js'), 'utf8').replace(/\bimport\(/, 'window.__dkImport('));

const rooms = [], marks = [], said = [], best = [];
let grants = 0, fitted = 0, hold = null;
const stub = { open: async (o) => {
  if (hold) await hold;
  const r = { o, sim: { you: { walked: 123 } }, closed: false, warped: false, close() { this.closed = true; }, warp() { this.warped = true; }, tick() {}, snapshot() {} };
  rooms.push(r); return r;
} };
w.__dkImport = () => Promise.resolve(stub);
const N = w.NEU, D = N.dark, dbgLogs = [];
N.debugger = { log: (k, m) => dbgLogs.push(k + ' ' + m) };
N.quest = { mark: (id) => marks.push(id), bump: (id, n) => marks.push(id + ' ' + n), lock() {} };
N.grantClicker = () => { grants++; };
N.fitClicker = () => { fitted++; };
N.talk = (lines) => said.push(lines[0]);
N.save = { best: (g, m) => best.push([g, m]) };
const next = async () => { const n = rooms.length; await until(() => rooms.length > n); await new Promise((r) => setTimeout(r, 0)); return rooms.at(-1); };
const key = (k) => { for (const t of ['keydown', 'keyup']) w.dispatchEvent(new w.KeyboardEvent(t, { key: k })); };

for (const round of ['first', 'second']) {
  D.reset(); marks.length = 0; const g = grants, f = fitted;
  let p = next(); D.open(); let r = await p;
  ok(round + ' errand: a fresh dark, all breakers dead', D.mode === 'dark' && D.running && marks.includes('smash') && r.o.thrown.every((x) => !x) && !r.o.endless);
  r.o.found(); r.o.breaker(1, [false, false, true, false]); r.o.breaker(2, [true, false, true, false]);
  ok(round + ' errand: the door and each breaker are marked', marks.join() === 'smash,greydoor,answers 1,answers 2');
  D.close(); ok(round + ' errand: closing closes the room', r.closed && !D.running && w.document.getElementById('dk').hidden);
  p = next(); D.open(); r = await p;
  ok(round + ' errand: breakers thrown stay thrown', r.o.thrown.join() === 'true,false,true,false');
  r.o.breaker(3, [true, true, true, false]); r.o.breaker(4, [true, true, true, true]); r.o.through();
  ok(round + ' errand: through the door hands over the clicker', marks.includes('answers 4') && marks.includes('clicker') && grants === g + 1);
  await until(() => D.mode === 'walk');
  ok(round + ' errand: and puts you on the page', D.mode === 'walk' && r.closed && D.through);
  D.warpSw(); key('z');
  ok(round + ' errand: the switch takes the clicker', D.fixed && fitted === f + 1);
  D.close();
}

/* walk mode is a Pixi frame that replaces itself */
D.reset(); D.open(); D.warpSw();
const frames = [];
for (let i = 0, t = 1000; i < 20 && queued; i++) { const fr = queued; queued = null; fr(t += 16); frames.push([...gfx.root('dark').children]); }
ok('walk mode keeps drawing and presenting', frames.length === 20 && gfx._trace.presents.filter((n) => n === 'dark').length >= 20);
ok('each walk frame replaces the previous one', frames.slice(1).every((frame, i) => frame.length && frames[i].every((c) => c.destroyed)));
D.close();
ok('guarded debugger captured start and end', dbgLogs.some((l) => l.includes('start scene=dark')) && dbgLogs.some((l) => l.includes('end scene=dark')));

/* never open twice, also when close() comes while it is still loading */
D.reset();
let release; hold = new Promise((r) => { release = r; });
let n = rooms.length;
D.open(); await new Promise((r) => setTimeout(r, 0)); D.close(); D.open(); await new Promise((r) => setTimeout(r, 0));
release(); hold = null;
await until(() => rooms.length === n + 2);
await new Promise((r) => setTimeout(r, 0));
ok('the load nobody waits for is closed at once', rooms[n].closed && !rooms[n + 1].closed);
D.close();
ok('and the other closes with the dark', rooms[n + 1].closed);

D.reset(); marks.length = 0;
let p = next(); D.warp(); let r = await p;
await until(() => r.warped);
ok('warp: all four breakers on, at the door', r.warped && D.thrown.every(Boolean) && marks.includes('answers 4'));
D.close();

n = best.length; D.reset(); marks.length = 0;
p = next(); D.open({ endless: true }); r = await p;
r.o.breaker(1, [true, false, false, false]); r.o.found();
ok('endless marks nothing and starts dead', r.o.endless && r.o.thrown === null && !marks.length && D.thrown.every((x) => !x));
D.close();
ok('endless saves the metres walked', best.length === n + 1 && best.at(-1)[0] === 'dark' && best.at(-1)[1] === 123);

/* no chunk, no WebGL: never a dead end */
w.__dkImport = () => Promise.reject(new Error('no chunk'));
D.reset(); marks.length = 0; const g = grants; said.length = 0;
D.open();
await until(() => D.mode === 'walk');
ok('a failing import ends on the page with the clicker', D.mode === 'walk' && D.running && grants === g + 1 && marks.includes('clicker') && said.length === 1);
D.close();
said.length = 0; D.open({ endless: true });
await until(() => !D.running);
ok('and endless just closes, with one line', !D.running && said.length === 1);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
