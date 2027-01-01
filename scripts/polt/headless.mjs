/* Run the Polterghast fight without a browser, on the real Celeste movement.
   node scripts/polt/headless.mjs                         every attack in its phase: good, human and still bots, 10 seeds, medium
   node scripts/polt/headless.mjs slam 20 0.46 0          one attack: seeds, difficulty 0..1 (0 .2 .46 .62 .75 .88 1), phase 0..2 (default: where it is in ORDER)
   node scripts/polt/headless.mjs climb 10 0.46           the end alone with the tier's hearts: cutscene, three stretches, the last blow
   node scripts/polt/headless.mjs despair 10 0.46         the closing dark before the climb
   node scripts/polt/headless.mjs jumps                  every ledge of the climb can be reached from the one before
   node scripts/polt/headless.mjs fight 10 0.46           the whole fight with the hearts and boss health the game gives that tier, up to the first death; HEARTS=n changes them, RETRY=1 goes on after a death
   Columns: hits a run takes, doomed = share of decisions where every choice of keys gets hit, reach = share of time something can be struck, dealt = damage done.
   Runs are spread over the machine's cores (PAR=n). PARTS=4 plays the good bot as the live game does, a decision spread over 4 ticks. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const ROOT = path.resolve(import.meta.dirname, '../..'), G = globalThis, T = 16, imp = (f) => import(pathToFileURL(path.join(ROOT, f)).href);

/* the room as the game builds it: read from dungeon.ts, not copied */
function chamber(name = 'CH') { const s = fs.readFileSync(path.join(ROOT, 'js/act4/dungeon.ts'), 'utf8'), at = 'var ' + name + ' = ', i = s.indexOf(at), j = s.indexOf('};', i); return Function('return ' + s.slice(i + at.length, j + 1))(); }
export async function load() {
  if (G.NEU && G.NEU.cel) return G.NEU;
  Object.assign(G, { window: G, addEventListener() {}, document: { addEventListener() {}, createElement: () => ({ style: {}, getContext: () => null }), getElementById: () => null } });
  await imp('js/core/cel.ts'); return G.NEU;
}
/* the room and the climb's shaft over it, up = negative y, as dungeon.ts carves them */
function map(CH, UP) {
  const rows = [], ents = [], up = 1 - UP.top, inShaft = (x, y) => x >= UP.x && x < UP.x + UP.w && y >= UP.top;
  for (let y = -up; y < CH.h; y++) rows.push(Array.from({ length: CH.w }, (_, x) => (x < 2 || y < 2 || x >= CH.w - 2 || y >= CH.h - 2) && !(y < 2 && inShaft(x, y)) ? 'A' : '0').join(''));
  /* Merge contiguous shelf/ledge tiles and shaft plug into single entities so cel physics loops 10x fewer bodies. */
  for (const [x, y, n] of [...CH.shelves, ...UP.ledges]) ents.push({ t: 'jumpThru', x: x * 8, y: y * 8, w: n * 8 });
  ents.push({ t: 'puppet', plug: 1, x: UP.x * 8, y: 0, w: UP.w * 8, h: 16 });
  for (const [x, y, n] of UP.crumbles) ents.push({ t: 'crumble', x: x * 8, y: y * 8, w: n * 8, h: 8 });
  ents.push({ t: 'water', polt: 1, x: 16, y: (CH.h - 2) * 8, w: (CH.w - 4) * 8, h: 0 });
  for (const [x, y] of [...CH.crystals, ...UP.crystals]) ents.push({ t: 'refill', x: x * 8 + 4, y: y * 8 + 4 });
  return { id: 'polt', rooms: [{ name: 'polt', x: 0, y: -up * 8, w: CH.w * 8, h: (CH.h + up) * 8, fg: rows, bg: [], dark: false, down: false, spawns: [[44, 168]], ents, trig: [] }] };
}
/* what the game gives each tier (boss.ts pick, diff.ts bossHp): hearts and his health */
const TIERS = [[0, 12, 1], [0.2, 9, 1], [0.46, 6, 1], [0.62, 5, 1], [0.75, 4, 1.25], [0.88, 3, 1.5], [1, 1, 1.5]], rules = (hard) => TIERS.reduce((a, b) => Math.abs(b[0] - hard) < Math.abs(a[0] - hard) ? b : a);
export async function run(id, { seed = 1, hard = 0.46, phase, skill = 'good', hearts = 0, max = 60 * 60 } = {}) {
  const NEU = await load(), CH = chamber(), { Sim, Ctx, TUNE } = await imp('js/polt/sim.ts'), { fight, turn, enter, ORDER } = await imp('js/polt/flow.ts'), { byId } = await imp('js/polt/atk/index.ts');
  const { makeBot, reach } = await imp('js/polt/bot.ts'), { roomTo, pushHero } = await imp('js/polt/hero.ts'), { climb, unstick, ROUTE } = await imp('js/polt/climb.ts'), { despair } = await imp('js/polt/atk/last.ts');
  const UP = chamber('CLIMB'); if (JSON.stringify(UP) !== JSON.stringify(ROUTE)) throw new Error('CLIMB in dungeon.ts and ROUTE in climb.ts differ');
  const life = Math.round(TUNE.hp * rules(hard)[2]); let s = new Sim({ seed, hard, hp: life }), hp = hearts, deaths = 0, tEnd = 0; const cel = NEU.cel, up = id === 'climb' || id === 'despair', whole = id === 'fight' || up, c0 = map(CH, UP);
  if (up) hp = hearts = hearts || rules(hard)[1];
  const start = (ph) => { cel.start(c0, { intro: false, spawn: [seed % 2 ? 60 : 230, 168] }); cel.put({ dashes: 1 }); s.spawn(up ? top(new Ctx(s)) : whole ? fight(new Ctx(s), ph) : one(new Ctx(s)), 'flow'); };
  function* top(c) { if (id === 'despair') { s.phase = 3; s.act = 'despair'; s.red = 1; s.water = s.waterTo = 48; s.ledges = [false, false, true]; s.b.hp = 0; yield* despair(c); s.over = true; return; } if (process.env.STRETCH) s.stretch = +process.env.STRETCH; else yield 3; s.act = 'climb'; s.phase = 3; s.b.hp = 0; yield* climb(c); s.over = true; }   /* from the last blow of phase 3, cutscene and all. STRETCH=0..2: as a death comes back, at that checkpoint */
  const ph = phase ?? Math.max(0, ['phase1', 'phase2', 'phase3'].findIndex((k) => ORDER[k].includes(id)));
  function* one(c) { const a = byId(id); if (!a) throw new Error('no attack ' + id); yield* enter(c, ph); s.b.max = 1e6; s.b.hp = 1e6; s.stats.hits = 0; s.t0 = s.t; yield* turn(c, a); s.over = true; }
  start(whole ? 0 : ph);
  const bot = makeBot(cel, skill, seed, skill === 'good' ? +(process.env.PARTS || 1) : 1); const legs = [[0, 0], [0, 0], [0, 0], [0, 0]]; let inv = 0, face = 0, reachT = 0, peak = 0, cool = 0, minutes = 0, seen = 0, asked0 = 0, doomed0 = 0; const by = {};
  if (whole) max = 60 * 60 * (up ? 1.5 : 15);
  for (; !s.over && s.t < max; minutes++) {
    roomTo(cel, s); if (s.act === 'climb') unstick(cel); for (const e of cel.ents) if (e.plug) e.coll = s.plug; const m = bot.move(s), q = cel.player, st0 = q.st, d0 = q.dashes; cel.step(s.lock ? {} : m.keys);
    if (q.st === 2 && (st0 !== 2 || q.dashes < d0)) inv = Math.max(inv, 15); if (inv > 0) inv--;
    const px = q.x * 2, py = q.y * 2; s.tick({ x: px, y: py - 10, vx: q.sx / 30, vy: q.sy / 30, ground: !!q.onGround, inv });
    if (m.swing) { const b = reach(px, py, q.facing, m.down); s.axe(...b, false, m.down); }
    pushHero(cel, s); if (s.b.soft > 0 && (s.b.open || Math.hypot(s.b.x - px, s.b.y - py + 10) < 90) || s.hooks.some((k) => k.st === 'stuck')) reachT++;
    for (const e of s.ev) if (e.k === 'cue' && e.s === 'heart') hp = Math.min(hearts, hp + e.n);
    if (s.warp) { cel.put({ x: s.warp.x / 2, y: s.warp.y / 2, sx: 0, sy: 0 }); s.warp = null; }
    if (s.hit) { s.hit = 0; inv = TUNE.hurtInv; hp--; if (whole && hearts && hp <= 0) { deaths++; tEnd += s.t; const was = Math.min(3, s.phase), at = s.stretch, past = s.past, st = s.stats; if (deaths >= 1 && !process.env.RETRY) break; s = new Sim({ seed: seed + deaths * 97, hard, hp: life }); s.stats = st; hp = hearts; inv = 0; start(was); s.stretch = at; s.past = was === 3 && past; } }
    { const d = bot.doom; if (d.asked !== asked0) { const q = by[s.cur ? s.cur.id : s.act] ||= [0, 0]; q[0] += d.asked - asked0; q[1] += d.doomed - doomed0; asked0 = d.asked; doomed0 = d.doomed; } }
    const leg = legs[Math.min(3, s.phase)]; leg[0]++; leg[1] += Math.max(0, s.stats.hits - seen); seen = s.stats.hits;
    peak = Math.max(peak, s.hz.length); s.ev.length = 0;
  }
  const n = s.t - (s.t0 || 0);
  return { hits: s.stats.hits, by: s.stats.by, dealt: s.stats.dealt, cuts: s.stats.cuts, falls: s.stats.falls, doomed: bot.doom.asked ? bot.doom.doomed / bot.doom.asked : 0, reach: reachT / minutes, secs: (n + tEnd) / 60, peak, deaths, legs, doomBy: by, won: s.over, phase: s.phase, stuck: s.t >= max };
}
/* the climb's route with nothing to hurt: from a stand on each ledge, can the next one be stood on */
async function jumps() {
  const NEU = await load(), { Sim } = await imp('js/polt/sim.ts'), { makeBot } = await imp('js/polt/bot.ts'), { pushHero } = await imp('js/polt/hero.ts'), { WAY, DRAFTS, unstick } = await imp('js/polt/climb.ts');
  const cel = NEU.cel, c0 = map(chamber(), chamber('CLIMB')), stands = WAY.map((w, i) => [w, i]).filter(([w]) => w.stand);
  for (let n = 1; n < stands.length; n++) {
    const [a] = stands[n - 1], [b, j] = stands[n], via = WAY[j - 1].stand ? null : WAY[j - 1], s = new Sim({ seed: 1 }), bot = makeBot(cel, 'good', 1);
    cel.start(c0, { intro: false, spawn: [a.x / 2, a.y / 2] }); cel.put({ dashes: 1 }); for (const e of cel.ents) if (e.plug) e.coll = false;
    let t = 0, passed = !via, ok = false;
    for (; t < 600 && !ok; t++) {
      unstick(cel); const q = cel.player, x = q.x * 2, y = q.y * 2 - 10;
      if (via && Math.hypot(x - via.x, y - via.y) < 34) passed = true;
      s.aim = passed ? { x: Math.max(b.x - b.half + 14, Math.min(b.x + b.half - 14, x)), y: b.y - 16, r: 0 } : { x: via.x, y: via.y - 16, r: 0 };
      if (t % 60 === 0) s.drafts = DRAFTS.map((d) => ({ ...d, t: 0, life: 100 }));
      cel.step(bot.move(s).keys); s.tick({ x: q.x * 2, y: q.y * 2 - 10, vx: q.sx / 30, vy: q.sy / 30, ground: !!q.onGround, inv: 0 }); pushHero(cel, s);
      ok = !!q.onGround && Math.abs(q.y * 2 - b.y) < 4 && Math.abs(q.x * 2 - b.x) < b.half + 8;
    }
    console.log((ok ? 'ok   ' : 'FAIL ') + '(' + a.x + ',' + a.y + ') -> (' + b.x + ',' + b.y + ')' + (via ? ' through the air at (' + via.x + ',' + via.y + ')' : ''), (t / 60).toFixed(1) + 's');
    if (!ok) process.exitCode = 1;
  }
}
const AV = (R, k) => R.reduce((x, y) => x + +y[k], 0) / R.length;
if (!isMainThread && workerData?.poltWorker) {
  await load();
  parentPort.on('message', async (j) => {
    try {
      const out = [];
      for (const seed of j.seeds) out.push(await run(j.a, { seed, hard: j.hard, phase: j.phase, skill: j.skill, hearts: j.hearts }));
      parentPort.postMessage({ idx: j.idx, out });
    } catch (e) { parentPort.postMessage({ idx: j.idx, err: String(e?.stack || e).slice(0, 600) }); }
  });
} else if (isMainThread && process.argv[1] === import.meta.filename) {
  const [id = 'all', n = '10', hard = '0.46', phase] = process.argv.slice(2);
  if (id === 'jumps') { await jumps(); process.exit(); }
  const phNum = phase === undefined ? undefined : +phase;
  const heartsFor = (a) => +(process.env.HEARTS || (a === 'fight' || a === 'climb' || a === 'despair' ? rules(+hard)[1] : 0));
  if (process.env.JOB) { const { skill, seeds } = JSON.parse(process.env.JOB), out = []; for (const seed of seeds) out.push(await run(id, { seed, hard: +hard, phase: phNum, skill, hearts: heartsFor(id) })); console.log(JSON.stringify(out)); process.exit(0); }
  await load(); const { ATTACKS } = await imp('js/polt/atk/index.ts'), ids = id === 'all' ? ATTACKS.map((a) => a.id) : [id], jobs = [], seeds = Array.from({ length: +n }, (_, i) => i + 1), res = {};
  for (const a of ids) for (const skill of ['good', 'human', 'still']) { if (a === 'fight' && skill === 'still') continue; res[a + '/' + skill] = new Array(seeds.length); const k = a === 'fight' ? 1 : 2; for (let i = 0; i < seeds.length; i += k) jobs.push({ idx: jobs.length, a, skill, start: i, seeds: seeds.slice(i, i + k), hard: +hard, phase: phNum, hearts: heartsFor(a) }); }
  const par = Math.min(jobs.length, +(process.env.PAR || Math.max(2, Math.min(12, os.availableParallelism() - 2))));   /* past 12 on the 20-thread box: same wall, ~20% more CPU */
  if (par <= 1) {
    for (const j of jobs) for (let k = 0; k < j.seeds.length; k++) res[j.a + '/' + j.skill][j.start + k] = await run(j.a, { seed: j.seeds[k], hard: j.hard, phase: j.phase, skill: j.skill, hearts: j.hearts });
  } else {
    /* Persistent worker pool: each worker imports cel/sim/flow/bot once instead of spawning a cold node per 2 seeds. */
    let next = 0;
    await Promise.all(Array.from({ length: par }, () => new Promise((done) => {
      let ended = false, closing = false;
      const fin = () => { if (!ended) { ended = true; done(); } };
      const w = new Worker(new URL(import.meta.url), { workerData: { poltWorker: true } });
      const send = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { closing = true; w.terminate().then(fin); } };
      w.on('message', (m) => { const j = jobs[m.idx]; if (m.err) { console.error(j.a, j.skill, m.err); process.exitCode = 1; } else for (let k = 0; k < m.out.length; k++) res[j.a + '/' + j.skill][j.start + k] = m.out[k]; send(); });
      w.on('error', (e) => { console.error(String(e)); process.exitCode = 1; fin(); });
      w.on('exit', (code) => { if (!closing && code) process.exitCode = 1; fin(); });
      send();
    })));
  }
  for (const [k, raw] of Object.entries(res)) { const R0 = raw.filter(Boolean); if (R0.length) console.log(k.padEnd(18), 'hits', AV(R0, 'hits').toFixed(2), '(' + R0.map((r) => r.hits).join(' ') + ')', '| doomed', (100 * AV(R0, 'doomed')).toFixed(1) + '%', '| reach', (100 * AV(R0, 'reach')).toFixed(0) + '%', '| dealt', AV(R0, 'dealt').toFixed(0), '| cuts', AV(R0, 'cuts').toFixed(1), '| falls', AV(R0, 'falls').toFixed(1), '| secs', AV(R0, 'secs').toFixed(1), '| peak', Math.max(...R0.map((r) => r.peak)), /^(fight|climb|despair)/.test(k) ? '| won ' + R0.filter((r) => r.won).length + '/' + R0.length + ' lost in phase ' + R0.filter((r) => !r.won).map((r) => r.phase + 1).join(' ') + ' | secs/hits by phase ' + [0, 1, 2, 3].map((i) => { const W = R0.filter((r) => r.phase >= i); return W.length ? (W.reduce((x, r) => x + r.legs[i][0], 0) / W.length / 60).toFixed(0) + '/' + (W.reduce((x, r) => x + r.legs[i][1], 0) / W.length).toFixed(1) : '-'; }).join('  ') + ' | by ' + Object.entries(R0.reduce((o, r) => { for (const q in r.by) o[q] = (o[q] || 0) + r.by[q]; return o; }, {})).sort((x, y) => y[1] - x[1]).map((x) => x[0] + ' ' + x[1]).join(', ') + ' | doomed ' + Object.entries(R0.reduce((o, r) => { for (const q in r.doomBy) { const z = o[q] ||= [0, 0]; z[0] += r.doomBy[q][0]; z[1] += r.doomBy[q][1]; } return o; }, {})).map(([q, z]) => [q, 100 * z[1] / z[0]]).filter((x) => x[1] >= 0.5).sort((x, y) => y[1] - x[1]).map((x) => x[0] + ' ' + x[1].toFixed(1) + '%').join(', ') : '', R0.some((r) => r.stuck) ? 'NEVER ENDS' : ''); }
}
