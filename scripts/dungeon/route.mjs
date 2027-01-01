/* Can the dungeon be walked? The game's own movement kernel searches a way through the shipped map (js/dungeon/map.ts), leg by leg.
   node scripts/dungeon/route.mjs              every leg, floors of the hole shut and open
   node scripts/dungeon/route.mjs 2 3 --open   some legs, one state (--shut or --open)
   Movers stand still where they can be reached (pipes up, cages at their stops), the water is at the line that leg has, spikes kill, gates count as opened.
   Prints seconds of perfect play; exit 1 when a leg fails, or when he gets out of the belfry with floor 1 and its gate shut. scripts/dungeon/walk.mjs is the same on the running game. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { H, SPAWN, W, ents, foes, g, lamps, plugs, solid } from '../../js/dungeon/map.ts';
import { load } from '../polt/headless.mjs';

/* name, from, to (tiles, the feet on the bottom of it), water row, pipe set that stands up */
const LEGS = [
  ['bed to the hole', [18, 14], [64, 43]], ['belfry to organ', [64, 43], [87, 43]], ['organ to nave', [87, 43], [118, 55], 0, 'A'], ['nave to crossing', [118, 55], [80, 68]],
  ['crossing to scriptorium', [80, 68], [57, 68]], ['scriptorium to vestry', [57, 68], [10, 92]], ['vestry to cistern', [10, 92], [52, 80]], ['cistern, high, to valve 1', [52, 80], [75, 80], 82],
  ['valve 1 to valve 2', [75, 80], [97, 84], 86], ['valve 2 to ossuary', [97, 84], [119, 116], 91], ['ossuary to crossing', [119, 116], [76, 116]], ['crossing to oubliette', [76, 116], [57, 116]],
  ['oubliette to bell', [57, 116], [21, 140]], ['bell to narthex', [21, 140], [86, 140]], ['narthex to bone door', [86, 140], [113, 140]],
];
const SHUT = LEGS.length, DROP = SHUT + 1;   /* two more: the shut hole must hold, and the open one is the way back after a death */
const MOVES = ['d', 'a', 'space d', 'space a', 'space', 'dash d', 'dash a', 'dash w', 'dash w d', 'dash w a', 'dash s d', 'dash s a', 'shift w', 'shift d', 'shift a', 'space shift d', 'space shift a', 's', '']
  .map((m) => { const t = m.split(' '), h = (x) => t.includes(x); return { L: h('a'), R: h('d'), U: h('w'), D: h('s'), J: h('space'), X: h('dash'), G: h('shift') }; });
const HOLD = 4, WIDTH = 220, MAX_ROUNDS = 450, LIMIT = 180000;   /* ticks a move is held, states kept per round, deterministic round cap, safety ms */

/** walking distance in tiles from everywhere to the goal; shut(x, y) = no way through */
export function distances(to, shut) {
  const far = new Int32Array(W * H).fill(1e6), q = [to[0], to[1]]; far[to[1] * W + to[0]] = 0;
  for (let k = 0; k < q.length; k += 2) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const a = q[k] + dx, b = q[k + 1] + dy; if (a >= 0 && b >= 0 && a < W && b < H && !shut(a, b) && far[b * W + a] === 1e6) { far[b * W + a] = far[q[k + 1] * W + q[k]] + 1; q.push(a, b); }
  }
  return far;
}
/** the level as the kernel gets it */
export function world(from, to, water, set, open, lock) {
  const G = g.map((r) => r.slice()), E = [];
  if (lock) for (const e of ents) if (e.t === 'gate') for (let y = 0; y < (e.h || 1); y++) for (let x = 0; x < (e.w || 1); x++) G[e.y + y][e.x + x] = '#';
  if (open) for (const p of plugs) for (let y = p.y0; y <= p.y1; y++) for (let x = p.x0; x <= p.x1; x++) G[y][x] = '.';
  const near = (x, y) => x > Math.min(from[0], to[0]) - 24 && x < Math.max(from[0], to[0]) + 24 && y > Math.min(from[1], to[1]) - 24 && y < Math.max(from[1], to[1]) + 12;
  const block = (x, y, w, h) => E.push({ t: 'barrier', x: x * 8, y: y * 8, w: w * 8, h: h * 8 });
  /* Merge contiguous horizontal '=' tiles into single jumpThru bodies so cel physics loops far fewer entities. */
  for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
    if (G[y][x] === '=' && near(x, y)) {
      const x0 = x;
      while (x < W && G[y][x] === '=' && near(x, y)) x++;
      E.push({ t: 'jumpThru', x: x0 * 8, y: y * 8, w: (x - x0) * 8 });
    } else x++;
  }
  for (const e of ents) {
    if (!near(e.x, e.y)) continue;
    if (e.t === 'pipe') { const top = (e.set === 'A') === (set === 'A') ? e.hi : e.lo; block(e.x, top, 3, 45 - top); }
    if (e.t === 'chandelier') block(e.x, e.y, 4, 1);
    if (e.t === 'crumb') block(e.x, e.y, e.w, 1);
    if (e.t === 'cage') block(e.x, e.up ? e.hi : e.lo, 3, 1);
    if (e.t === 'raft' && water === 82) block(e.x, e.y - 1, 4, 1);
    if (e.t === 'dashwall') E.push({ t: 'dashBlock', x: e.x * 8, y: e.y * 8, w: e.w * 8, h: e.h * 8, canDash: true });
    if (e.t === 'water' && water) E.push({ t: 'water', x: e.x0 * 8, y: water * 8, w: (e.x1 - e.x0 + 1) * 8, h: (93 - water) * 8 });
  }
  const map = { id: 'route', rooms: [{ name: 'route', x: 0, y: 0, w: W * 8, h: H * 8, fg: G.map((r) => r.map((c) => (solid(c) ? 'A' : '0')).join('')), bg: [], dark: false, down: false, spawns: [[from[0] * 8 + 4, from[1] * 8 + 8]], ents: E, trig: [] }] };
  return { map, far: distances(to, (x, y) => solid(G[y][x]) || G[y][x] === '^'), spike: (x, y) => G[y]?.[x] === '^' };
}
/** what is there to find: every stand, bell, valve, heart, rope and hidden thing, from the spawn of its zone: [name, from, to, water row, pipe set] */
export const FINDS = [...lamps.filter((l) => l.kind === 'stand').map((l) => ({ ...l, t: 'stand ' + l.c })), ...ents.filter((e) => ['bell', 'valve', 'heart', 'secret', 'mimic', 'prisoner', 'rope', 'bench', 'greatbell'].includes(e.t))]
  .map((e) => [e.t + ' ' + e.x + ',' + e.y, SPAWN['d' + e.z], [e.x, e.y], e.z !== 6 ? 0 : e.t === 'heart' || e.t === 'rope' ? 91 : 82, 'A']);
/** where he can come into a room, tiles: the spawns, and both ends of every passage */
export const WAYS = [...Object.values(SPAWN), [64, 43], [82, 43], [86, 43], [118, 50], [86, 68], [81, 68], [64, 68], [59, 68], [10, 69], [45, 90], [48, 80], [118, 99], [86, 116], [81, 116], [64, 116], [59, 116], [22, 116], [10, 124], [81, 140], [84, 140]];
/** foes that wait closer than 6 tiles to a way in, in stone, or with nothing to stand on */
export const badFoes = () => foes.filter((f) => {
  let y = f.y + 1; while (y < H && !solid(g[y][f.x]) && g[y][f.x] !== '=') y++;
  return g[f.y][f.x] !== '.' || (['bones', 'cantor', 'necro'].includes(f.k) && y !== f.y + 1) || WAYS.some(([x, w]) => Math.hypot(f.x - x, f.y - w) < 6);
}).map((f) => f.k + ' ' + f.x + ',' + f.y);
/** beam search on the kernel as it stands, over the bodies in `list`: ticks of the way found, 0 = none; best = the nearest he came, in tiles; keys = [ticks, keys] to press. The kernel is put back */
export function search(C, w, list = C.ents) {
  const left = () => { const p = C.player, x = p.x >> 3, y = (p.y - 5) >> 3; return x < 0 || y < 0 || x >= W || y >= H ? 1e6 : w.far[y * W + x]; };
  C.ahead.begin(list);
  if (left() >= 1e6) { C.ahead.end(); return { ticks: 0, best: 1e6 }; }   /* stone all round: no search needed */
  const first = C.ahead.save(); let round = [{ s: first, h: left(), f: 0 }], best = 1e6, rounds = 0; const seen = new Set(), t0 = Date.now();
  try {
    while (round.length && rounds++ < MAX_ROUNDS && Date.now() - t0 < LIMIT) {
      const next = [];
      for (const n of round) for (const k of MOVES) {
        C.ahead.restore(n.s); let dead = false; const p = C.player;
        for (let f = 0; f < HOLD && !dead; f++) { C.step(k); dead = p.dead || w.spike(p.x >> 3, (p.y - 1) >> 3); }
        if (dead) continue;
        const id = `${p.x >> 1},${p.y >> 1},${Math.round(p.sx / 30)},${Math.round(p.sy / 30)},${p.dashes},${p.onGround ? 1 : 0},${p.st}`; if (seen.has(id)) continue; seen.add(id);
        const h = left(); best = Math.min(best, h); if (h <= (w.near ?? 2)) { const keys = [k]; for (let m = n; m.k; m = m.from) keys.unshift(m.k); return { ticks: n.f + HOLD, best, keys: keys.map((q) => [HOLD, q]) }; }
        next.push({ s: C.ahead.save(), h, f: n.f + HOLD, k, from: n });
      }
      round = next.sort((a, b) => a.h - b.h || a.f - b.f).slice(0, WIDTH);
    }
    return { ticks: 0, best };
  } finally { C.ahead.restore(first); C.ahead.end(); }
}
/** after a death, every floor open: from the spire he only steps in and falls onto the bell */
function drop(C) {
  const w = world([59, 14], [64, 131], 0, '', true), key = (k) => ({ L: false, R: false, U: false, D: false, J: false, X: false, G: false, ...k }); let n = 0;
  C.start(w.map, { intro: false });
  while (C.player.x < 516 && n < 200) { C.step(key({ R: true })); n++; }
  while (C.player.y < 131 * 8 + 7 && n < 1500 && !C.player.dead) { C.step(key({ D: true, L: C.player.x > 520, R: C.player.x < 512 })); n++; }
  return { ticks: n < 1500 && !C.player.dead ? n : 0, best: 131 - (C.player.y >> 3) };
}
/** one leg in this process: { ok, ticks, best, name } */
export async function leg(i, open) {
  const C = (await load()).cel, go = (...a) => { const w = world(...a); C.start(w.map, { intro: false }); const { ticks, best } = search(C, w); return { ticks, best }; };
  if (i === SHUT) { const r = go([64, 43], [64, 60], 0, '', false, true); return { ...r, ok: !r.ticks, name: 'is the shut hole shut?' }; }
  if (i === DROP) { const r = drop(C); return { ...r, ok: !!r.ticks, name: 'after a death: spire to bell' }; }
  const [name, from, to, water, set] = i > DROP ? FINDS[i - DROP - 1] : LEGS[i], r = go(from, to, water, set, open); return { ...r, ok: !!r.ticks, name };
}
/** every leg asked for, spread over the cores: [{ i, open, ok, ticks, best, name }] */
export async function prove(only = [], states = [false, true]) {
  const jobs = [];
  for (const open of states) for (let i = 0; i <= DROP + FINDS.length; i++) if ((!only.length || only.includes(i)) && (i < SHUT || (i === SHUT || i > DROP) === !open)) jobs.push({ idx: jobs.length, i, open });
  const par = Math.min(jobs.length, +(process.env.PAR || Math.max(2, Math.min(8, os.availableParallelism() - 2))));
  const out = new Array(jobs.length);
  if (par <= 1) {
    for (const j of jobs) out[j.idx] = { i: j.i, open: j.open, ...(await leg(j.i, j.open)) };
  } else {
    /* Persistent worker pool: each worker imports map.ts and cel.ts once instead of cold-spawning node per leg. */
    let next = 0, firstErr = null;
    await Promise.all(Array.from({ length: par }, () => new Promise((done) => {
      let ended = false, closing = false;
      const fin = () => { if (!ended) { ended = true; done(); } };
      const w = new Worker(new URL(import.meta.url), { workerData: { routeWorker: true } });
      const send = () => { if (!firstErr && next < jobs.length) w.postMessage(jobs[next++]); else { closing = true; w.terminate().then(fin); } };
      w.on('message', (m) => { if (m.err) { firstErr ||= new Error('leg ' + jobs[m.idx].i + ': ' + m.err); closing = true; w.terminate().then(fin); return; } out[m.idx] = m.r; send(); });
      w.on('error', (e) => { firstErr ||= e; fin(); });
      w.on('exit', (code) => { if (!closing && code) firstErr ||= new Error('route worker exited with ' + code); fin(); });
      send();
    })));
    if (firstErr) throw firstErr;
  }
  return out.sort((a, b) => +a.open - +b.open || a.i - b.i);
}
if (!isMainThread && workerData?.routeWorker) {
  await load();
  parentPort.on('message', async (j) => {
    try { parentPort.postMessage({ idx: j.idx, r: { i: j.i, open: j.open, ...(await leg(j.i, j.open)) } }); }
    catch (e) { parentPort.postMessage({ idx: j.idx, err: String(e?.stack || e).slice(0, 400) }); }
  });
} else if (isMainThread && process.argv[1] === import.meta.filename) {
  if (process.env.LEG) { const { i, open } = JSON.parse(process.env.LEG); console.log(JSON.stringify(await leg(i, open))); process.exit(0); }
  const a = process.argv.slice(2), R = await prove(a.filter((x) => /^\d+$/.test(x)).map(Number), a.includes('--open') ? [true] : a.includes('--shut') ? [false] : [false, true]);
  for (const r of R) console.log(r.ok ? 'ok  ' : 'FAIL', r.open ? 'open' : 'shut', String(r.i).padStart(2), r.name.padEnd(30), r.ticks ? (r.ticks / 60).toFixed(1) + ' s' : r.best >= 1e6 ? 'walled in' : 'closest ' + r.best + ' tiles');
  for (const open of [false, true]) { const L = R.filter((r) => r.open === open && r.i < SHUT); if (L.length === SHUT) console.log('whole descent, floors ' + (open ? 'open' : 'shut') + ', perfect play:', (L.reduce((n, r) => n + r.ticks, 0) / 60).toFixed(0), 's'); }
  const bad = badFoes(); if (bad.length) console.log('FAIL foes too close to a way in, or in no place to stand:', bad.join('; '));
  process.exitCode = R.every((r) => r.ok) && !bad.length ? 0 : 1;
}
