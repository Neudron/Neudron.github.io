/* The real level, walked: js/act4/dungeon.ts with its things and foes running (jsdom, no picture). For each stage it finds the keys on the live kernel, then presses them through
   NEU.plat.step, strikes what has to be struck, and checks what the game says afterwards. The hero cannot be hurt here; route.mjs proves the ways, this proves the rules.
   node scripts/dungeon/walk.mjs [stage ...]    all stages at once on several cores, about a minute */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { distances, search } from './route.mjs';

const T = 16, KEY = { L: 'left', R: 'right', U: 'up', D: 'down', J: 'jump', X: 'dash', G: 'grab' };
let liveWin = null;
/** a page with the game in it: open(zone or tile) and what a stage may do there */
async function game(flags = []) {
  liveWin?.close?.();
  const { boot } = await import('../../tests/lib/dgnpolt.mjs'), w = liveWin = boot(), NEU = w.NEU, P = NEU.plat, C = NEU.cel, said = [];
  NEU.talk = (l) => said.push(...[].concat(l)); NEU.cheat = { god: true }; for (const f of flags) NEU.save.flag(f, 1);
  const step = (n, k = {}) => { for (let i = 0; i < n; i++) P.step(1 / 60, k); }, things = () => P.level0().entities, by = (t, id) => things().find((e) => e.t === t && (id === undefined || e.id === id || e.x === id));
  const g = {
    NEU, P, said, step, by, tile: () => [Math.floor(P.hero().x / T), Math.floor((P.hero().y - 1) / T)], flag: (k) => !!NEU.save.flagged(k),
    open(at) { P.open(typeof at === 'string' ? at : 'd0'); if (typeof at !== 'string') { const h = P.hero(); h.x = (at[0] + 0.5) * T; h.y = (at[1] + 1) * T; h.vx = h.vy = 0; } step(4); },
    /** walk there with the keys the search finds on the kernel as it is now */
    to(x, y, near = 1) {
      step(20); const lids = things().filter((e) => e.t === 'gate' || e.t === 'plug' || e.t === 'bossbar'), at = (e, a, b) => !e.dead && a >= Math.floor(e.x) && b >= Math.floor(e.y) && a < e.x + (e.w || 1) && b < e.y + (e.h || 1);
      const [hx, hy] = g.tile(), shut = (a, b) => P.solid(a, b) || P.cell(a, b) === '^' || lids.some((e) => at(e, a, b));
      const box = [Math.min(hx, x) - 24, Math.min(hy, y) - 24, Math.max(hx, x) + 24, Math.max(hy, y) + 12], body = (e) => (e.t === 'puppet' && !e.coll ? false : (e.x + (e.w || 8)) / 8 > box[0] && e.x / 8 < box[2] && (e.y + (e.h || 8)) / 8 > box[1] && e.y / 8 < box[3]);
      const r = search(C, { far: distances([x, y], shut), spike: (a, b) => P.cell(a, b) === '^', near }, C.ents.filter(body));
      if (!r.ticks) return `no way from ${hx},${hy} to ${x},${y}: ${r.best >= 1e6 ? 'walled in' : 'closest ' + r.best + ' tiles'}`;
      for (const [n, k] of r.keys) step(n, Object.fromEntries(Object.entries(KEY).map(([a, b]) => [b, k[a]])));
      const [ex, ey] = g.tile(); return Math.abs(ex - x) + Math.abs(ey - y) <= near + 1 ? '' : `the keys led to ${ex},${ey}, not to ${x},${y}`;
    },
    /** stand still, turn to tile x, swing once */
    hit(x, wait = 24) { step(16); step(2, { [P.hero().x < (x + 0.5) * T ? 'right' : 'left']: true }); step(8); step(1, { melee: true }); step(wait); },
    lit: () => things().filter((e) => e.t === 'stand' && e.on).map((e) => e.c)
  };
  return g;
}
/* each: start flags, then what happens. Return '' when all is well, else what went wrong */
const all = (...c) => c.filter(Boolean).join('; '), must = (ok, what) => ok ? '' : what;
const STAGES = {
  async 'bed to belfry, bell, gate, organ loft'() {
    const g = await game(); g.open([22, 14]); const a = g.to(57, 43); const shut = !!g.by('gate', 'g1') && !g.by('gate', 'g1').go, b = g.to(77, 43); g.hit(79, 40);
    return all(a, b, must(shut, 'g1 was open before the bell'), must(g.by('gate', 'g1').go && g.flag('dgn_g1'), 'the bell did not open g1'), g.to(87, 43), must(g.P.levelId() === 'dgn' && g.NEU.dungeon.here() === 'd2', 'not in d2 but ' + g.NEU.dungeon.here()));
  },
  async 'organ loft to nave'() { const g = await game(); g.open('d2'); return all(g.to(118, 55), must(g.NEU.dungeon.here() === 'd3', 'not in d3')); },
  async 'nave, its bell, floor 1, crossing'() {
    const g = await game(); g.open('d3'); const a = g.to(90, 68) && g.to(90, 68); g.hit(88, 40);   /* the way is found with the chandeliers standing still: when one carried him off, look again */
    return all(a, must(g.flag('dgn_lift_3') && g.P.level0().entities.filter((e) => e.id === 'P1').every((e) => e.dead), 'floor 1 still stands'), g.to(80, 68), g.to(57, 68), must(g.NEU.dungeon.here() === 'd4', 'not in d4'));
  },
  async 'scriptorium to vestry'() { const g = await game(); g.open('d4'); return all(g.to(10, 92), must(g.NEU.dungeon.here() === 'd5', 'not in d5')); },
  async 'vestry to cistern, both valves, floor 2, lid'() {
    const g = await game(); g.open('d5'); const a = g.to(52, 80), b = g.to(74, 80, 0); const at1 = g.tile(); g.hit(75, 150);
    const c = must(Math.abs(g.by('water').line - 86 * T) < 1, 'valve 1: line at ' + g.by('water').line / T + ', he at ' + at1), d = g.to(96, 84, 0); g.hit(97, 200);
    return all(a, b, c, d, must(g.flag('dgn_drain') && g.flag('dgn_lift_6'), 'valve 2 did not pull the plug'), must(g.by('gate', 'g6').go, 'the lid is shut'), g.to(119, 116), must(g.NEU.dungeon.here() === 'd7', 'not in d7'));
  },
  async 'ossuary to oubliette'() { const g = await game(); g.open('d7'); return all(g.to(76, 116), g.to(55, 116), must(g.NEU.dungeon.here() === 'd8', 'not in d8')); },
  async 'oubliette, dash wall, the bell room'() { const g = await game(); g.open('d8'); return all(g.to(21, 140), must(g.flag('dgn_w_22') && g.by('dashwall', 'dashwall:22,113').dead, 'the wall still stands'), must(g.NEU.dungeon.here() === 'd9', 'not in d9')); },
  async 'great bell, three blows, last floors, gate, bone door'() {
    const g = await game(['dgn_sexton']); g.open('d9'); const shut = !g.by('gate', 'g9').go, a = g.to(56, 140); g.hit(60, 30); g.hit(60, 30); const two = g.flag('dgn_lift_9'); g.hit(60, 60);
    return all(a, must(shut, 'g9 was open'), must(!two, 'two blows were enough'), must(g.flag('dgn_lift_9') && g.flag('dgn_bell'), 'the third blow did nothing'), must(g.by('gate', 'g9').go, 'g9 is shut'), g.to(86, 140), g.to(112, 140), must(g.NEU.dungeon.here() === 'd10', 'not in d10'));
  },
  async 'the shut hole holds, the gates hold'() { const g = await game(); g.open([64, 43]); return all(must(/no way/.test(g.to(64, 60)), 'he fell through floor 1'), must(/no way/.test(g.to(87, 43)), 'he passed g1')); },
  async 'old save: floors open, spire to bell'() {
    const g = await game(['dgn_lift_3', 'dgn_lift_6', 'dgn_lift_9', 'dgn_heart_1', 'dgn_book', 'dgn_w_31']); g.open([59, 14]); let n = 0;
    while (g.P.hero().x < 1032 && n < 300) { g.step(1, { right: true }); n++; }
    while (g.tile()[1] < 131 && n < 1500) { const x = g.P.hero().x; g.step(1, { down: true, left: x > 1040, right: x < 1024 }); n++; }
    return all(must(g.tile()[1] === 131, 'stopped at ' + g.tile()), must(g.P.level0().hp === 7 || g.P.level0().hp === 8, 'heart 1 lost: ' + g.P.level0().hp), must(g.by('gate', 'g9').go && g.by('gate', 'g6').go, 'gates shut'), g.to(76, 140), g.to(86, 140), must(n < 60 * 20, 'slow: ' + n), must(g.flag('dgn_drain'), 'the cistern still stands in the open hole'),
      g.to(56, 140), (g.hit(60, 30), g.hit(60, 30), g.hit(60, 60), must(g.flag('dgn_bell'), 'the great bell cannot be rung')), (g.open([30, 68]), g.hit(29), must(g.flag('dgn_heart_2'), 'the book keeps its heart')));
  },
  async 'death, stands, map, tutorial'() {
    const g = await game(); g.open('d1'); const a = g.to(48, 41, 0), lit = g.lit().includes(1) && g.flag('dgn_lit_1'); g.P.die(); g.step(60); const bed = g.tile();
    g.open('d1'); const again = g.lit().includes(1), near = g.NEU.dungeon.lit(50 * T, 41 * T), far = g.NEU.dungeon.lit(60 * T, 41 * T);
    g.open([31, 14]); g.hit(31, 4); const t0 = g.P.levelId();
    return all(a, must(lit, 'the stand is dark'), must(Math.abs(bed[0] - 22) < 2 && bed[1] === 14, 'woke at ' + bed), must(again, 'dark after a death'), must(near && !far, 'lit(): ' + near + far), must(t0 === 't0', 'the hut door leads to ' + t0));
  },
  async 'spawns d0..d10'() { const g = await game(), bad = []; for (let i = 0; i < 11; i++) { g.open('d' + i); g.step(20); const s = g.NEU.dungeon.zones[i].spawn, t = g.tile(); if (g.NEU.dungeon.here() !== 'd' + i || Math.abs(t[0] - s.x) > 3 || t[1] !== s.y || !g.P.hero().onGround) bad.push('d' + i + ' at ' + t); } return bad.join(', '); }
};
export const stages = Object.keys(STAGES);
/** [{ name, bad, secs }], bad = '' when it passed */
export async function walk(names = stages) {
  const jobs = names.map((name, idx) => ({ idx, name })), out = new Array(jobs.length);
  if (!jobs.length) return out;
  /* Always isolate JSDOM stages inside pooled workers so w.terminate() tears down page timers cleanly. */
  const par = Math.min(jobs.length, Math.max(1, +(process.env.PAR || Math.max(2, Math.min(8, os.availableParallelism() - 2)))));
  let next = 0;
  await Promise.all(Array.from({ length: par }, () => new Promise((done) => {
    let ended = false, closing = false;
    const fin = () => { if (!ended) { ended = true; done(); } };
    const w = new Worker(new URL(import.meta.url), { workerData: { dgnWalkWorker: true } });
    const send = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { closing = true; w.terminate().then(fin); } };
    w.on('message', (m) => { out[m.idx] = m.r; send(); });
    w.on('error', (e) => { console.error(String(e)); fin(); });
    w.on('exit', (code) => { if (!closing && code) console.error('dungeon walk worker exited with ' + code); fin(); });
    send();
  })));
  return out;
}
if (!isMainThread && workerData?.dgnWalkWorker) {
  parentPort.on('message', async (j) => {
    const t = Date.now();
    try { parentPort.postMessage({ idx: j.idx, r: { name: j.name, bad: await STAGES[j.name](), secs: (Date.now() - t) / 1000 } }); }
    catch (e) { parentPort.postMessage({ idx: j.idx, r: { name: j.name, bad: 'crashed: ' + String(e?.stack || e).slice(-600), secs: (Date.now() - t) / 1000 } }); }
    finally { liveWin?.close?.(); liveWin = null; }
  });
} else if (isMainThread && process.argv[1] === import.meta.filename) {
  if (process.env.STAGE) { const bad = await STAGES[process.env.STAGE](); console.log(JSON.stringify(bad)); process.exit(0); }
  const pick = process.argv.slice(2), R = await walk(pick.length ? stages.filter((s) => pick.some((p) => s.includes(p))) : stages);
  for (const r of R) console.log(r.bad ? 'FAIL' : 'ok  ', r.name, r.bad ? ': ' + r.bad : '', r.secs.toFixed(0) + ' s');
  process.exitCode = R.some((r) => r.bad) ? 1 : 0;
}
