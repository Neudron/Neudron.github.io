/* Run the exo fight without a browser. node scripts/exo/headless.mjs                     every attack, 10 seeds, medium
   node scripts/exo/headless.mjs thanatos.charge 20 0.33 1     one attack: seeds, difficulty 0..1, act level 0..2
   node scripts/exo/headless.mjs fight:ares 3                  the whole fight, first pick Ares (fight:draedon: his own) */
import { pathToFileURL } from 'node:url';
import path from 'node:path';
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
if (process.argv[1] === import.meta.filename) {
  await load(); const { ATTACKS } = await import('../../js/exo/atk/index.ts');
  const [id, n = '10', hard = '0.33', lv = '0'] = process.argv.slice(2), list = id && id !== 'all' ? [id] : ATTACKS.map((a) => a.id);
  for (const a of list) {
    const R = []; for (let i = 1; i <= +n; i++) R.push(await run(a, { seed: i, hard: +hard, lv: +lv, god: !a.startsWith('fight') || !process.env.MORTAL }));
    const av = (k) => (R.reduce((x, y) => x + y[k], 0) / R.length).toFixed(1);
    console.log(a.padEnd(26), 'hits', R.map((r) => r.hits).join(' '), '| avg', av('hits'), '| dealt', av('dealt'), '| graze', av('graze'), '| secs', av('secs'), '| peak', Math.max(...R.map((r) => r.peak)), R.some((r) => r.over) ? 'TIMEOUT' : '');
    if (a.startsWith('fight')) console.log(R[0].acts.map(([k, t]) => 'act' + k + '@' + (t / 60).toFixed(0) + 's').join(' '), JSON.stringify(R[0].by));
  }
}
