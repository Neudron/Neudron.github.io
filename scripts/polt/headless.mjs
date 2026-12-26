/* Run the Polterghast fight without a browser, on the real Celeste movement.
   node scripts/polt/headless.mjs                         every attack in its phase: good, human and still bots, 10 seeds, medium
   node scripts/polt/headless.mjs slam 20 0.46 0          one attack: seeds, difficulty 0..1 (0 .2 .46 .62 .75 .88 1), phase 0..2 (default: where it is in ORDER)
   node scripts/polt/headless.mjs fight 10 0.46           the whole fight with 6 hearts; HEARTS=n changes them; death goes back to the phase, as in the game
   Columns: hits a run takes, doomed = share of decisions where every choice of keys gets hit, reach = share of time something can be struck, dealt = damage done.
   Runs are spread over the machine's cores (PAR=n). */
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const ROOT = path.resolve(import.meta.dirname, '../..'), G = globalThis, T = 16, imp = (f) => import(pathToFileURL(path.join(ROOT, f)).href);

/* the room as the game builds it: read from dungeon.ts, not copied */
function chamber() { const s = fs.readFileSync(path.join(ROOT, 'js/act4/dungeon.ts'), 'utf8'), i = s.indexOf('var CH = {'), j = s.indexOf('};', i); return Function('return ' + s.slice(i + 9, j + 1))(); }
export async function load() {
  if (G.NEU && G.NEU.cel) return G.NEU;
  Object.assign(G, { window: G, addEventListener() {}, document: { addEventListener() {}, createElement: () => ({ style: {}, getContext: () => null }), getElementById: () => null } });
  await imp('js/core/cel.ts'); return G.NEU;
}
function map(CH) {
  const rows = [], ents = [];
  for (let y = 0; y < CH.h; y++) rows.push(Array.from({ length: CH.w }, (_, x) => x < 2 || y < 2 || x >= CH.w - 2 || y >= CH.h - 2 ? 'A' : '0').join(''));
  for (const [x, y, n] of CH.shelves) for (let i = 0; i < n; i++) ents.push({ t: 'jumpThru', x: (x + i) * 8, y: y * 8, w: 8 });
  ents.push({ t: 'water', polt: 1, x: 16, y: (CH.h - 2) * 8, w: (CH.w - 4) * 8, h: 0 });
  for (const [x, y] of CH.crystals) ents.push({ t: 'refill', x: x * 8 + 4, y: y * 8 + 4 });
  return { id: 'polt', rooms: [{ name: 'polt', x: 0, y: 0, w: CH.w * 8, h: CH.h * 8, fg: rows, bg: [], dark: false, down: false, spawns: [[44, 168]], ents, trig: [] }] };
}
export async function run(id, { seed = 1, hard = 0.46, phase, skill = 'good', hearts = 0, max = 60 * 60 } = {}) {
  const NEU = await load(), CH = chamber(), { Sim, Ctx, TUNE } = await imp('js/polt/sim.ts'), { fight, turn, enter, ORDER } = await imp('js/polt/flow.ts'), { byId } = await imp('js/polt/atk/index.ts');
  const { makeBot, reach } = await imp('js/polt/bot.ts'), { roomTo, pushHero } = await imp('js/polt/hero.ts');
  let s = new Sim({ seed, hard }), hp = hearts, deaths = 0, tEnd = 0; const cel = NEU.cel, whole = id === 'fight', c0 = map(CH);
  const start = (ph) => { cel.start(c0, { intro: false, spawn: [seed % 2 ? 60 : 230, 168] }); cel.put({ dashes: 1 }); s.spawn(whole ? fight(new Ctx(s), ph) : one(new Ctx(s)), 'flow'); };
  const ph = phase ?? Math.max(0, ['phase1', 'phase2', 'phase3'].findIndex((k) => ORDER[k].includes(id)));
  function* one(c) { const a = byId(id); if (!a) throw new Error('no attack ' + id); yield* enter(c, ph); s.b.max = 1e6; s.b.hp = 1e6; s.stats.hits = 0; s.t0 = s.t; yield* turn(c, a); s.over = true; }
  start(whole ? 0 : ph);
  const bot = makeBot(cel, skill, seed); let inv = 0, face = 0, reachT = 0, peak = 0, cool = 0, minutes = 0;
  if (whole) max = 60 * 60 * 15;
  for (; !s.over && s.t < max; minutes++) {
    roomTo(cel, s); const m = bot.move(s), q = cel.player, st0 = q.st, d0 = q.dashes; cel.step(s.lock ? {} : m.keys);
    if (q.st === 2 && (st0 !== 2 || q.dashes < d0)) inv = Math.max(inv, 15); if (inv > 0) inv--;
    const px = q.x * 2, py = q.y * 2; s.tick({ x: px, y: py - 10, vx: q.sx / 30, vy: q.sy / 30, ground: !!q.onGround, inv });
    if (m.swing) { const b = reach(px, py, q.facing, m.down); s.axe(...b, false, m.down); }
    pushHero(cel, s); if (s.b.soft > 0 && (s.b.open || Math.hypot(s.b.x - px, s.b.y - py + 10) < 90) || s.hooks.some((k) => k.st === 'stuck')) reachT++;
    for (const e of s.ev) if (e.k === 'cue' && e.s === 'heart') hp = Math.min(hearts, hp + e.n);
    if (s.hit) { s.hit = 0; inv = TUNE.hurtInv; hp--; if (whole && hearts && hp <= 0) { deaths++; tEnd += s.t; const was = Math.min(2, s.phase), st = s.stats; if (deaths >= 1 && !process.env.RETRY) break; s = new Sim({ seed: seed + deaths * 97, hard }); s.stats = st; hp = hearts; inv = 0; start(was); } }
    peak = Math.max(peak, s.hz.length); s.ev.length = 0;
  }
  const n = s.t - (s.t0 || 0);
  return { hits: s.stats.hits, by: s.stats.by, dealt: s.stats.dealt, cuts: s.stats.cuts, falls: s.stats.falls, doomed: bot.doom.asked ? bot.doom.doomed / bot.doom.asked : 0, reach: reachT / minutes, secs: (n + tEnd) / 60, peak, deaths, won: s.over, phase: s.phase, stuck: s.t >= max };
}
const AV = (R, k) => R.reduce((x, y) => x + +y[k], 0) / R.length;
if (process.argv[1] === import.meta.filename) {
  const [id = 'all', n = '10', hard = '0.46', phase] = process.argv.slice(2);
  if (process.env.JOB) { const { skill, seeds } = JSON.parse(process.env.JOB), out = []; for (const seed of seeds) out.push(await run(id, { seed, hard: +hard, phase: phase === undefined ? undefined : +phase, skill, hearts: +(process.env.HEARTS || (id === 'fight' ? 6 : 0)) })); console.log(JSON.stringify(out)); process.exit(0); }
  await load(); const { ATTACKS } = await imp('js/polt/atk/index.ts'), ids = id === 'all' ? ATTACKS.map((a) => a.id) : [id], jobs = [], seeds = Array.from({ length: +n }, (_, i) => i + 1), res = {};
  for (const a of ids) for (const skill of ['good', 'human', 'still']) { if (a === 'fight' && skill === 'still') continue; res[a + '/' + skill] = []; for (let i = 0; i < seeds.length; i += 2) jobs.push({ a, skill, seeds: seeds.slice(i, i + 2) }); }
  const go = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await new Promise((ok) => execFile(process.execPath, ['--no-warnings', import.meta.filename, j.a, '1', hard, ...(phase === undefined ? [] : [phase])], { env: { ...process.env, JOB: JSON.stringify(j) }, maxBuffer: 1e8 }, (e, out, err) => { if (e) { console.error(j.a, j.skill, String(err).slice(0, 600)); process.exitCode = 1; } else res[j.a + '/' + j.skill].push(...JSON.parse(out.trim().split('\n').pop())); ok(); })); };
  await Promise.all(Array.from({ length: +(process.env.PAR || Math.max(2, os.availableParallelism() - 2)) }, go));
  for (const [k, R0] of Object.entries(res)) if (R0.length) console.log(k.padEnd(18), 'hits', AV(R0, 'hits').toFixed(2), '(' + R0.map((r) => r.hits).join(' ') + ')', '| doomed', (100 * AV(R0, 'doomed')).toFixed(1) + '%', '| reach', (100 * AV(R0, 'reach')).toFixed(0) + '%', '| dealt', AV(R0, 'dealt').toFixed(0), '| cuts', AV(R0, 'cuts').toFixed(1), '| falls', AV(R0, 'falls').toFixed(1), '| secs', AV(R0, 'secs').toFixed(1), '| peak', Math.max(...R0.map((r) => r.peak)), k.startsWith('fight') ? '| won ' + R0.filter((r) => r.won).length + '/' + R0.length + ' lost in phase ' + R0.filter((r) => !r.won).map((r) => r.phase + 1).join(' ') : '', R0.some((r) => r.stuck) ? 'NEVER ENDS' : '');
}
