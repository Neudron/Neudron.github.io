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
const M = { ...map, ...sim }, { BREAKERS, C, DOOR, GRILLES, PATROL, START, TUNE, cellOf, isDuct, makeSim, mid, reach, route } = M, DT = 1 / 60;
const STILL = { fwd: 0, side: 0, run: false, yaw: 0 };
const run = (S, s, I = STILL) => { const ev = []; for (let t = 0; t < s; t += DT) { S.step(DT, I); ev.push(...S.ev.splice(0).map((e) => e.k)); } return ev; };
const GOALS = [...BREAKERS, { i: DOOR.i - 1, j: DOOR.j }];
ok('you get from every breaker to every other and to the door, through grilles that open from your side only', [START, ...BREAKERS].every((a) => GOALS.every((b) => route(a.i, a.j, b.i, b.j, 'you').length)));
ok('it gets to them too, once it crawls; upright it never enters a vent', GOALS.every((b) => route(PATROL[0].i, PATROL[0].j, b.i, b.j, 'crawl').length) && [...reach(PATROL[0].i, PATROL[0].j, 'tall').keys()].every((k) => !isDuct(k % M.W, Math.floor(k / M.W))));
{
  const r = play(M, 2934);
  ok('a run can be won', r.won);
  ok('hopping, climbing and breaking grilles on the way', r.hop >= 3 && r.climb >= 2 && r.grille >= 2);
  ok('and it follows you there: seen soon, close, heard at your back', r.seen > 0 && r.seen < 40 && r.min < 5 && r.held >= 3 && r.behind >= 15);
}
{
  const S = makeSim(); S.restore([true, false, true, false]);
  ok('breakers left on come back on, and it is already up', S.done() === 2 && S.foe.mood !== 'off' && S.you.x === BREAKERS[2].x);
  S.awake = S.t = 999; S.lamp.dead = 9; S.place('stalk', S.you.x + 0.6, S.you.z);
  const ev = run(S, TUNE.drag + 0.3);
  ok('a catch never loses a breaker, and you wake somewhere you can walk from', ev.includes('caught') && ev.includes('back') && S.done() === 2 && GOALS.every((b) => S.way(...cellOf(S.you.x, S.you.z), b.i, b.j).length));
}
{
  const S = makeSim(), E = makeSim(11, true);
  ok('in endless it is up from the start', S.foe.mood === 'off' && E.foe.mood !== 'off');
  for (const x of [S, E]) { x.awake = 999; x.you.x = 21.5 * C; x.you.z = 13.5 * C; x.you.walked = TUNE.hotter; x.place('hunt', 21.5 * C, 10.5 * C); }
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
{
  /* the one-way grille behind breaker 3, from both sides */
  const g = GRILLES.find((q) => M.at(q.i, q.j) === 'n'), k = GRILLES.indexOf(g), from = (dz) => { const S = makeSim(); S.you.x = g.x; S.you.z = g.z + dz; return { S, ev: run(S, DT, { ...STILL, yaw: dz < 0 ? Math.PI : 0, use: true }) }; }, a = from(-1), b = from(1);
  ok('a one-way grille breaks from its own side and holds from the other', a.ev.includes('grille') && a.S.broken[k] && b.ev.includes('bolted') && !b.S.broken[k]);
  const S = makeSim(); S.you.x = g.x; S.you.z = g.z - 1; run(S, 3, { ...STILL, fwd: 1, yaw: Math.PI }); const stop = S.you.z; run(S, DT, { ...STILL, yaw: Math.PI, use: true }); run(S, 3, { ...STILL, fwd: 1, yaw: Math.PI });
  ok('nobody walks through one that is still up', stop < g.z && S.you.z > g.z + 0.5);
}
{
  /* the edge of the water: a walk stops, a jump does not; you can always climb out again */
  const S = makeSim(); S.you.x = 13.5 * C; S.you.z = 22.5 * C; run(S, 6, { ...STILL, fwd: 1, yaw: Math.PI / 2 });
  ok('walking does not take you off the edge', !S.you.wet && S.you.y === 0 && Math.abs(S.you.x / C - 11) < 0.5);
  run(S, 3, { ...STILL, fwd: 1, run: true, yaw: Math.PI / 2 }); const wet = S.you.wet;
  const ev = []; for (let t = 0; t < 14 && !(S.you.y === 0 && !S.you.climb); t += DT) { S.step(DT, { ...STILL, fwd: 1, yaw: -Math.PI / 2, jump: Math.floor(t * 60) % 30 === 0 }); ev.push(...S.ev.splice(0).map((e) => e.k)); }
  ok('running does, and you climb out again', wet && ev.includes('climb') && S.you.y === 0);
}
{
  /* in a vent: before the second breaker it stays outside and hits it, after that it comes in */
  const into = (n) => { const S = makeSim(); S.restore([n > 0, n > 1, false, false]); S.awake = 999; const a = mid(11, 15), b = mid(15, 14); S.you.x = a.x; S.you.z = a.z; S.you.duct = true; S.place('stalk', b.x, b.z); S.broken.fill(true); let inside = false; const ev = []; for (let t = 0; t < 12; t += DT) { S.step(DT, STILL); inside ||= S.foe.mood !== 'gone' && isDuct(...cellOf(S.foe.x, S.foe.z)); ev.push(...S.ev.splice(0).map((e) => e.k)); } return { inside, ev }; }, one = into(1), two = into(2);
  ok('it waits outside your vent until the second breaker, then it crawls in after you', !one.inside && one.ev.some((k) => k === 'bang' || k === 'peer') && two.inside);
}
{
  /* the first catch, at the mouth of a vent: out of it, along the corridor, never through a wall */
  const S = makeSim(); S.awake = 999; S.lamp.dead = 9; S.broken.fill(true); S.you.x = 14.4 * C; S.you.z = 15.5 * C; S.you.duct = true; S.place('peer', 15.1 * C, 15.5 * C); S.foe.t = 5; run(S, DT);
  const x = S.you.x, z = S.you.z; let wall = !S.caught, far = 0; while (S.caught) { S.step(DT, STILL); if (S.caught) { far = Math.hypot(S.you.x - x, S.you.z - z); wall ||= !M.open(...cellOf(S.you.x, S.you.z)) || !M.open(...cellOf(S.foe.x, S.foe.z)); } }
  ok('the first time it has you it drags you along, never through a wall', far > 3 && !wall);
}
{
  /* in the light, 5 m down the corridor: still until the second breaker, then a step at a time until it is there */
  const lit = (n, awake = 999) => { const S = makeSim(); S.restore([n > 0, n > 1, n > 2, n > 3]); S.awake = awake; S.t = 999; S.you.x = 22.5 * C; S.you.z = 10.5 * C; S.place('stalk', 20.3 * C, 10.5 * C); const d = S.foe.d, ev = []; let least = d; for (let t = 0; t < 4; t += DT) { S.step(DT, { ...STILL, yaw: Math.PI / 2 }); ev.push(...S.ev.splice(0).map((e) => e.k)); if (S.foe.held) least = Math.min(least, S.foe.d); } return { came: d - least, n: ev.filter((k) => k === 'twitch').length }; }, one = lit(1, 5), two = lit(1), four = lit(4);
  ok('the light holds it still at first, and only between two steps once you have met it', one.came < 0.01 && !one.n && two.n >= 2 && two.came > 1 && four.n > two.n);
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
