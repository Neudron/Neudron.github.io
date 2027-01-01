/* Run the exo fight without a browser. node scripts/exo/headless.mjs                     every attack, 10 seeds, medium
   node scripts/exo/headless.mjs thanatos.charge 20 0.33 1     one attack: seeds, difficulty 0..1, act level 0..2
   node scripts/exo/headless.mjs fight:ares 3                  the whole fight, first pick Ares (fight:draedon: his own) */
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const ROOT = path.resolve(import.meta.dirname, '../..'), G = globalThis;
export async function load() {
  if (G.NEU && G.NEU.kit) return G.NEU;
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, appendChild() {}, getContext: () => null });
  Object.assign(G, { window: G, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), location: { search: '', href: '' },
    document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, createElement: el, documentElement: el(), body: el() } });
  for (const f of ['core/fightbox', 'core/danmaku', 'core/kit', 'data/items']) await import(pathToFileURL(path.join(ROOT, 'js', f + '.ts')).href);
  return G.NEU;
}
export async function run(id, { seed = 1, hard = 0.33, lv = 0, hearts = 6, god = true, max = 60 * 60, skill = 1 } = {}) {
  const NEU = await load(), { Sim, Ctx, TEAM } = await import('../../js/exo/sim.ts'), { play, fight } = await import('../../js/exo/flow.ts');
  const { byId } = await import('../../js/exo/atk/index.ts'), { makeBot, press } = await import('../../js/exo/bot.ts');
  const cuts = (await import('../../js/exo/cut.ts')).CUTS;
  const s = new Sim(NEU, { seed, hard, hearts, god }), bot = makeBot(skill), acts = []; let z = false;
  if (id === 'fight:draedon') { const d = await import('../../js/exo/draedon.ts'); s.spawn(d.fightDraedon(s, d.newEnd(), {}, (v) => acts.push([v.act, s.t])), 'flow'); max = 60 * 60 * 20; }
  else if (id.startsWith('fight')) { s.spawn(fight(s, cuts, { first: id.split(':')[1] || 'thanatos' }, (v) => acts.push([v.act, s.t])), 'flow'); max = 60 * 60 * 20; }
  else {
    const a = byId(id); if (!a) throw new Error('no attack ' + id);
    s.lv = lv; for (const w of a.who) { const m = s.mechs[w]; m.alive = m.on = true; }
    s.spawn((function* () { const c = new Ctx(s, 'flow'); for (const t of ['thanatos', 'ares', 'twins']) if (TEAM[t].some((x) => a.who.includes(x))) yield* cuts.enter(c, t, 1); s.phase = 'fight'; s.stats.hits = 0; s.stats.dealt = 0; acts.push([0, s.t]); yield* play(c, a); s.won = true; })(), 'flow');
  }
  let peak = 0;
  while (!s.won && !s.dead && s.t < max) { const o = bot(s); press(s, z, o.z); z = o.z; s.tick(o); peak = Math.max(peak, s.hz.length); s.ev.length = 0; }
  return { s, acts, peak, hits: s.stats.hits, by: s.stats.by, dealt: Math.round(s.stats.dealt), graze: s.stats.graze, secs: (s.t - (acts[0] ? acts[0][1] : 0)) / 60, over: s.t >= max };
}
if (!isMainThread && workerData?.exoWorker) {
  await load();
  parentPort.on('message', async (j) => {
    try {
      const r = await run(j.a, { seed: j.seed, hard: j.hard, lv: j.lv, god: j.god });
      parentPort.postMessage({ idx: j.idx, r: { hits: r.hits, dealt: r.dealt, graze: r.graze, secs: r.secs, peak: r.peak, over: r.over, acts: j.keepActs ? r.acts : null, by: j.keepActs ? r.by : null } });
    } catch (e) { parentPort.postMessage({ idx: j.idx, err: String(e?.stack || e).slice(0, 600) }); }
  });
} else if (isMainThread && process.argv[1] === import.meta.filename) {
  await load(); const { ATTACKS } = await import('../../js/exo/atk/index.ts');
  const [id, n = '10', hard = '0.33', lv = '0'] = process.argv.slice(2), list = id && id !== 'all' ? [id] : ATTACKS.map((a) => a.id);
  const jobs = [], byAtk = new Map(list.map((a) => [a, new Array(+n)]));
  for (const a of list) for (let i = 1; i <= +n; i++) jobs.push({ idx: jobs.length, a, seed: i, hard: +hard, lv: +lv, god: !a.startsWith('fight') || !process.env.MORTAL, keepActs: i === 1 && a.startsWith('fight') });
  const par = Math.min(jobs.length, +(process.env.PAR || Math.max(1, Math.min(12, os.availableParallelism() - 2))));   /* past 12 on the 20-thread box: same wall, ~20% more CPU */;
  if (par <= 1) {
    for (const j of jobs) byAtk.get(j.a)[j.seed - 1] = await run(j.a, { seed: j.seed, hard: j.hard, lv: j.lv, god: j.god });
  } else {
    let next = 0;
    await Promise.all(Array.from({ length: par }, () => new Promise((done) => {
      let ended = false, closing = false;
      const fin = () => { if (!ended) { ended = true; done(); } };
      const w = new Worker(new URL(import.meta.url), { workerData: { exoWorker: true } });
      const send = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { closing = true; w.terminate().then(fin); } };
      w.on('message', (m) => { const j = jobs[m.idx]; if (m.err) { console.error(j.a, m.err); process.exitCode = 1; } else byAtk.get(j.a)[j.seed - 1] = m.r; send(); });
      w.on('error', (e) => { console.error(String(e)); process.exitCode = 1; fin(); });
      w.on('exit', (code) => { if (!closing && code) process.exitCode = 1; fin(); });
      send();
    })));
  }
  for (const a of list) {
    const R = byAtk.get(a).filter(Boolean); if (!R.length) continue;
    const av = (k) => (R.reduce((x, y) => x + y[k], 0) / R.length).toFixed(1);
    console.log(a.padEnd(26), 'hits', R.map((r) => r.hits).join(' '), '| avg', av('hits'), '| dealt', av('dealt'), '| graze', av('graze'), '| secs', av('secs'), '| peak', Math.max(...R.map((r) => r.peak)), R.some((r) => r.over) ? 'TIMEOUT' : '');
    if (a.startsWith('fight')) console.log(R[0].acts.map(([k, t]) => 'act' + k + '@' + (t / 60).toFixed(0) + 's').join(' '), JSON.stringify(R[0].by));
  }
}
