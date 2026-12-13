/* fixes641.mjs — v4 A4: the storm is entered only from the best stage (T) of g_hall.
   Run: node tests/fixes641.mjs */
import { boot } from './lib/page.mjs';
import { buildGraph } from '../scripts/worldgraph.mjs';
let pass = 0, fail = 0;
const ok = (n, c, why) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + (why ? ' (' + why + ')' : ''))); };

console.log('\n1. static graph');
{
  const g = buildGraph();
  const into = g.edges.filter(e => e.to === 'h1_storm' && e.kind === 'room' && e.from !== 'h2_machine').map(e => e.from);
  ok('only g_hall and the a_woods hatch lead into h1_storm (h2_machine is the way back from beyond it)', into.slice().sort().join(',') === 'a_woods,g_hall', into.join(','));
  ok('h1_storm leads back to g_hall', g.edges.some(e => e.from === 'h1_storm' && e.to === 'g_hall'));
  ok('the g_hall stairs down spawn at stage8', g.edges.some(e => e.from === 'g_hall' && e.to === 'h1_storm' && e.spawn === 'top'));
}

console.log('\n2. live rooms with every rank flag below T');
{
  const t = boot(), N = t.NEU;
  for (const r of ['Z', 'C', 'B', 'A', 'S']) N.save.flag('rank:' + r, 1);
  N.engine.enter('g_hall', 'default'); t.pump(3);
  const ex = N.engine.api.ents().filter(e => e.t === 'exit');
  ok('g_hall exits: the storm stairs and the trapdoor and nothing else', ex.length === 2 &&
     ex.some(e => e.to === 'h1_storm' && e.style === 'stairs') &&
     ex.some(e => e.to === 'a1_clearing' && e.style === 'hatch'), ex.map(e => e.to + ':' + e.style).join(','));
  ok('the T staircase is the only stairs exit', ex.filter(e => e.style === 'stairs').length === 1);
  ok('the T stage prize is rank-hidden below T', !!(N.ranks && !N.ranks.has('T')) &&
     N.engine.api.ents().some(e => e.t === 'prizenpc' && e.rank === 'T'));
  N.engine.enter('g_8', 'default'); t.pump(3);
  ok('g_8 alias lands in g_hall at stage8', N.engine.room === 'g_hall' && N.engine.where().spawn === 'stage8');
  ok('g_hall stairs lead to h1_storm', N.engine.api.ents().some(e => e.t === 'exit' && e.to === 'h1_storm'));
  N.engine.enter('h1_storm', 'top'); t.pump(3);
  ok('h1_storm back-exit goes to g_hall', N.engine.api.ents().some(e => e.t === 'exit' && e.to === 'g_hall'));
  ok('no page errors', t.errs.length === 0, t.errs.join(';'));
}
console.log('\n' + (fail ? fail + ' FAILED, ' + pass + ' passed' : 'ALL PASS (' + pass + ')'));
process.exit(fail ? 1 : 0);
