/* check-world.mjs — static gate for the nonvisual world-graph seam work.
   Checks module syntax/ES5, index.html wiring without reordering existing
   tags, hard graph problems, and that the module itself is a pure, disabled
   advisory API over the real room data. Run: node scripts/check-world.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import { buildGraph, validate, reachability } from './worldgraph.mjs';
import { listSources, readSource } from './lib/source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/* tests/ is local-only: fail with a clear, single line instead of a
   module-resolution stack when the checkout has no reach.mjs. */
if (!fs.existsSync(path.join(ROOT, 'tests', 'reach.mjs'))) {
  console.log('BLOCKED: local-only tests/reach.mjs absent');
  process.exit(2);
}
const { loadRooms } = await import('../tests/reach.mjs');
let pass = 0, fail = 0;
const check = (name, cond, detail) => {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail) : '')); }
};

/* 1. module exists and is strict ES5 (same parser the repo gate uses). */
const modPath = path.join(ROOT, 'js', 'core', 'world-graph.js');
let src = '';
try { src = readSource(modPath); } catch (e) { check('world-graph.js exists', false, e.message); }
if (src) {
  check('world-graph.js exists', true);
  let es5 = true;
  try { parse(src, { ecmaVersion: 5 }); } catch (e) { es5 = false; check('world-graph.js parses as ES5', false, e.message); }
  if (es5) check('world-graph.js parses as ES5', true);
}

/* 2. wiring: one tag, inserted between two existing core tags. */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const tags = [...html.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
const hits = tags.filter(t => t === 'js/core/world-graph.js');
const at = tags.indexOf('js/core/world-graph.js');
check('exactly one world-graph script tag', hits.length === 1, hits);
check('inserted after engine-doors.js and before engine-kinds.js',
  at > 0 && tags[at - 1] === 'js/core/engine-doors.js' && tags[at + 1] === 'js/core/engine-kinds.js',
  { at, before: tags[at - 1], after: tags[at + 1] });

/* The deploy build has its own explicit bundle list. This checker cannot
   edit it (out of scope), so it reports the gap as an advisory note. */
const buildSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'build.mjs'), 'utf8');
if (!/['"]js\/core\/world-graph\.js['"]/.test(buildSrc))
  console.log('  note build: add js/core/world-graph.js to GAME in scripts/build.mjs (fixes160 / npm run build)');

/* 3. real graph: hard problems fail, known advisory findings are listed. */
const graph = buildGraph(ROOT);
const problems = validate(graph, ROOT);
const HARD = /^(missing-target|missing-spawn|alias-|unresolved-alias|solid-or-missing-spawn|missing-source|missing-or-invalid-via|area-overlap)/;
const hard = problems.filter(p => HARD.test(p));
const advisory = problems.filter(p => !HARD.test(p));
check('no hard graph problems (' + graph.roomIds.length + ' rooms, ' + graph.edges.length + ' edges)',
  hard.length === 0, hard);
/* every room and level has a way in from a new game; one that only the dev console opens does not ship */
const found = new Set(reachability(graph, [graph.roomAliases.a1_clearing.id]).reached);
const lost = graph.roomIds.concat(graph.levelIds).filter(id => !found.has(id));
check('every room and level is reachable from the start', lost.length === 0, lost);
if (advisory.length) console.log('  note advisory: ' + advisory.join('; '));

/* 4. the shipped module itself: pure, disabled, API-complete. */
if (src) {
  const fakeWindow = {};
  new Function('window', src)(fakeWindow);
  const WG = fakeWindow.NEU && fakeWindow.NEU.worldGraph;
  check('module publishes NEU.worldGraph', !!WG);
  if (WG) {
    check('module exposes the four required APIs',
      ['get', 'resolveExit', 'isSeamEligible', 'validate'].every(k => typeof WG[k] === 'function'));
    check('module disabled by default', WG.enabled === false, WG.enabled);
    const roomFiles = listSources(path.join(ROOT, 'js', 'act4'))
      .filter(f => /^rooms-.*\.js$/.test(f));
    const { rooms } = loadRooms(ROOT, roomFiles);
    const snap = JSON.stringify(rooms);
    const found = WG.validate(rooms);
    check('validate(real rooms) returns an array', Array.isArray(found));
    check('validate(real rooms) does not mutate input', JSON.stringify(rooms) === snap);

    /* The seven named world-graph cases (WG.validate above built the index). */
    const open = { flagged() { return true; } }, shut = { flagged() { return false; } };
    const r1 = WG.resolveExit('d_city', { to: 'nowhere' }, open);
    check('case 1 missing target falls back', r1.ok === false && r1.fallback === true && r1.reason === 'missing-target', r1);
    const r2 = WG.resolveExit('d_city', { to: 'e_home', spawn: 'nope' }, open);
    check('case 2 missing spawn falls back', r2.reason === 'missing-spawn' && r2.fallback === true, r2);
    const gate = { to: 'e_home', spawn: 'study', locked: 'study_open' };
    const g1 = WG.resolveExit('d_city', gate, shut), g2 = WG.resolveExit('d_city', gate, open);
    check('case 3 locked gate holds then opens', g1.reason === 'locked-gate' && g2.ok === true, [g1.reason, g2.reason]);
    const d1 = WG.resolveExit('e_home', { to: 'd3_square', spawn: 'north' }, open);
    const d2 = WG.resolveExit('e_home', { to: 'd_city', spawn: 'fire' }, open);
    check('case 4 a declared exit is static, other targets dynamic', d1.dynamic === false && d2.dynamic === true, [d1.dynamic, d2.dynamic]);
    const o1 = WG.resolveExit('d_city', gate, {});
    check('case 5 old save without flagged() does not throw and stays closed', o1.reason === 'locked-gate' && o1.fallback === true, o1);
    let frozen = null;
    try { frozen = WG.resolveExit('d_city', Object.freeze({ to: 'e_home', spawn: 'study', locked: 'study_open' }), Object.freeze({ flagged() { return true; } })); } catch (e) { frozen = e.message; }
    check('case 6 inputs are not mutated', !!frozen && frozen.ok === true, frozen);
    const o7 = WG.resolveExit('d_city', gate, shut);
    check('case 7 no console bypass', !/NEU\.dev|console\.|\.go\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')) && WG.enabled === false && o7.fallback === true,
      { enabled: WG.enabled, fallback: o7.fallback });
    const gaps = [];
    for (const rid of ['a_woods', 'd_city', 'b_world']) {
      const as = graph.rooms[rid].areas;
      const touches = (a, b) =>
        ((a.x0 === b.x1 + 1 || b.x0 === a.x1 + 1) && a.y0 <= b.y1 && b.y0 <= a.y1) ||
        ((a.y0 === b.y1 + 1 || b.y0 === a.y1 + 1) && a.x0 <= b.x1 && b.x0 <= a.x1);
      for (let i = 0; i < as.length; i++)
        if (i > 0 && !as.slice(0, i).some(pr => touches(as[i], pr))) gaps.push(rid + ':' + as[i].id);
      for (const a of as) {
        const al = graph.roomAliases[a.id];
        if (!al || al.id !== rid) gaps.push('noalias:' + a.id);
        else for (const sp of Object.keys(al.spawns || {})) if (!(al.spawns[sp] in graph.rooms[rid].spawns)) gaps.push('spawn:' + a.id + ':' + sp);
      }
    }
    check('merged areas are contiguous and alias spawns resolve', gaps.length === 0, gaps);
  }
}

console.log('\ncheck-world: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
