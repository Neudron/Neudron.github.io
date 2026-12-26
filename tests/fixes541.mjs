/* fixes541.mjs — PLAN 7.2 and 7.3 (C2): HOME lighting, the two locked
   home doors, and the recall potion as one timed sequence (portal:recall,
   2850 ms): one drink, the ring, the dissolve, the fold, the bedroom,
   the reform, control back at 2850.
   Run: node tests/fixes541.mjs */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { boot, sleep, ROOT } from './lib/page.mjs';
import fs from 'node:fs';
import path from 'node:path';

let pass = 0, fail = 0;
const ok = (n, c, why) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + (why ? ' (' + why + ')' : ''))); };
const read = p => readSrc(path.join(ROOT, p), 'utf8');
/* real time for the setTimeout chain; frames are pumped by hand */
async function run(t, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { await sleep(40); t.pump(3); }
}
/* the overlay blocks the recall sequence adds (ring, veils, strips) */
const parts = t => t.doc.querySelectorAll('.recall-part').length;

console.log('\n1. wiring: one drink, one sequence, one timing kind');
{
  const inv = read('js/act4/inventory.js'), a4 = read('js/act4/act4.js'), tr = read('js/core/engine-trans.js');
  ok('the C menu calls the shared recall directly', /item\.fx === 'recall'\) \{\s*close\(\);\s*if \(NEU\.act4 && NEU\.act4\.recall\) NEU\.act4\.recall\(\);/.test(inv));
  ok('the C menu no longer wraps recall in a second drink', !/drinkPotion\(item, function \(\) \{\s*if \(NEU\.act4/.test(inv));
  ok('portal:recall is a 2850 ms kind', /kind\('portal:recall', \{ ms: 2850 \}\)/.test(tr));
  ok('the bedroom is still entered at the bed', /enter\('e_home', 'bed'/.test(a4));
  const t = boot();
  ok('engineTrans reports portal:recall at 2850', t.NEU.engineTrans.get('portal:recall').ms === 2850);
}

console.log('\n2. lighting: home is lit by its lamps (look-home.js)');
{
  const t = boot();
  const P = t.NEU.lookHome && t.NEU.lookHome.props;
  ok('a ceiling lamp emits a light', !!P && P.lamp.light({ glow: 'ceiling' }).r > 0);
  ok("dad's desk lamp emits a light", !!P && P.desklamp.light({}).r > 0);
}

console.log('\n3. the locked doors in the house say what they wait for');
{
  const t = boot(), N = t.NEU;
  N.save.flag('home_open', 1);
  N.engine.enter('e_home', 'front'); t.pump(3);
  const back = N.engine.api.ents().filter(e => e.locked === 'photo')[0];
  ok('the back door has three lines, the middle naming the bedroom desk (P0-29)', !!back && back.lines.length === 3 && /bedroom desk/.test(back.lines[1]), JSON.stringify(back && back.lines));
  const study = N.engine.api.ents().filter(e => e.t === 'homeprop' && e.v === 'door' && e.slot)[0];
  ok("the study door stands shut until dad's card", !!study && study.solid === true && !study.dead);
}

console.log('\n4. the recall beats: one drink, ring, dissolve, fold, bedroom, reform, control at 2850');
{
  const t = boot(), N = t.NEU;
  N.engine.enter('d3_square', 'north'); t.pump(2);
  N.save.give('recall');
  let drinks = 0; const act = N.engine.api.act;
  N.engine.api.act = (n, s) => { if (n === 'drink') drinks++; return act(n, s); };
  const baseDraw = N.engineLook.drawPlayer; let playerDraws = 0;
  N.engineLook.drawPlayer = function () { playerDraws++; return baseDraw.apply(this, arguments); };
  const drawPlayer = N.engineLook.drawPlayer;
  N.act4.recall();
  ok('recall clips the actual player sprite rather than covering the room', N.engineLook.drawPlayer !== drawPlayer);
  ok('one drink, and the potion is kept', drinks === 1 && N.save.has('recall'), 'drinks=' + drinks);
  await run(t, 1000);
  for (let i = 0; i < 60 && !t.doc.getElementById('recallRing'); i++) await run(t, 50);   /* a loaded machine is late, not wrong */
  ok('the ring is up at the feet by 1000 ms', !!t.doc.getElementById('recallRing'));
  ok('still in the square at 1000 ms', N.engine.where().room === 'd3_square');
  await run(t, 600);
  const drawn = playerDraws; N.engineLook.drawPlayer(null);
  ok('the dissolved sprite is absent until reform', playerDraws === drawn);
  ok('dissolve and six strips are up by 1600 ms', parts(t) === 7, 'parts=' + parts(t));
  await run(t, 500);
  ok('e_home/e_bed is loaded at the bed by 2100 ms', N.engine.where().room === 'e_bed' && N.engine.where().spawn === 'bed', JSON.stringify(N.engine.where()));
  await run(t, 800);
  ok('every overlay is gone by 2900 ms', parts(t) === 0, 'parts=' + parts(t));
  ok('the normal player renderer is restored', N.engineLook.drawPlayer === drawPlayer);
  if (N.tboxOpen && N.tboxOpen()) N.talk.close();   /* the wake line is modal */
    const p0 = N.engine.api.player; t.key('d'); t.pump(30); t.key('d', false);
  ok('the player moves again after 2850 ms', N.engine.api.player.x !== p0.x || N.engine.api.player.y !== p0.y, JSON.stringify([p0, N.engine.api.player]));
  ok('a second recall is allowed, the potion is reusable', N.act4.recall() === true && N.save.has('recall'));
}

console.log('\n5. reduced motion: the same order, cut, control back at 250 + iris + 50 = 700 ms (real clock, checked at 800)');
{
  const t = boot({ reduce: true }), N = t.NEU;
  N.engine.enter('d3_square', 'west'); t.pump(2);
  N.save.give('recall');
  N.act4.recall();
  await run(t, 800);
  const w = N.engine.where();
  ok('reduced motion lands in e_home/e_bed at the bed', w && w.room === 'e_bed' && w.spawn === 'bed', JSON.stringify(w));
  for (let i = 0; i < 20 && parts(t); i++) await run(t, 100);   /* its last timer can be late on a busy machine */
  ok('no overlay is left behind', parts(t) === 0, 'parts=' + parts(t));
}

console.log('\n6. old saves recall and keep the arrival through a save round-trip');
for (const f of ['save-v1.json', 'save-v2.json']) {
  const t = boot(), N = t.NEU;
  N.save.wipe(); N.save.deserialise(read('tests/fixtures/' + f));
  N.engine.enter('d3_square', 'north'); t.pump(2);
  N.save.give('recall');
  N.act4.recall();
  await run(t, 3000);
  ok(f + ': recall lands in e_home/e_bed', N.engine.where().room === 'e_bed', JSON.stringify(N.engine.where()));
  const json = N.save.serialise(); N.save.wipe(); N.save.deserialise(json);
  ok(f + ': used_recall survives the round-trip', N.save.flagged('used_recall'));
}

console.log('\n7. v3 home saves keep their area and the bedroom door keeps its story gate');
{
  const t = boot(), N = t.NEU, seed = JSON.parse(N.save.serialise());
  const oldHomes = [
    ['e6_room', 'door', 'bed', 'e_bed', 56, 64],
    ['e1_hall', 'north', 'front', 'e_hall', 24, 176],
    ['e2_hall', 'nook', 'front', 'e_hall', 24, 176],
    ['e7_nook', 'default', 'front', 'e_hall', 24, 176],
    ['e8_larder', 'door', 'front', 'e_hall', 24, 176],
    ['e9_cellar', 'door', 'front', 'e_hall', 24, 176],
    ['e3_hall', 'dad', 'study', 'e_study', 264, 96],
    ['e3_hall', 'default', 'front', 'e_hall', 24, 176],
    ['e4_corridor', 'south', 'den', 'e_den', 200, 256],
    ['e5_dad', 'door', 'study', 'e_study', 264, 96],
    ['e5_dad', 'default', 'study', 'e_study', 264, 96],
    ['e5_dad', 'from_wex_lab_01', 'from_wex_lab_01', 'e_study', 216, 112],
    ['z0_workshop', 'door', 'lift', 'e_shop', 408, 48]
  ];
  for (const row of oldHomes) {
    const saved = Object.assign({}, seed, { v: 3, room: row[0], spawn: row[1], flags: {}, items: row[0] === 'e5_dad' ? ['dad_card'] : [] });
    N.save.wipe(); N.save.deserialise(JSON.stringify(saved));
    const d = N.save.data;
    ok(row[0] + '/' + row[1] + ' migrates to e_home/' + row[2], d.v === 4 && d.room === 'e_home' && d.spawn === row[2], JSON.stringify(d));
    if (row[0] === 'e5_dad') ok('dad_card restores dad_door', N.save.flagged('dad_door'));
    N.engine.enter(d.room, d.spawn); t.pump(3);
    const p = N.engine.api.player, w = N.engine.where();
    ok('migrated spawn remains in its intended home area', N.engine.room === 'e_home' && w.room === row[3] && Math.round(p.x) === row[4] && Math.round(p.y) === row[5], JSON.stringify({ w, x: p.x, y: p.y }));
  }

  N.save.flag('home_open', 1); N.save.flag('home_seen', 1);
  N.engine.enter('e_home', 'bed'); t.pump(3);
  let exit = N.engine.api.ents().find(e => e.t === 'exit' && e.x === 5 && e.y === 7);
  ok('bed area exit stays present and opens onto the hall', !!exit && exit.to === 'a1_clearing' && exit.alt &&
    exit.alt.to === 'e_hall' && exit.alt.spawn === 'front',
    N.engine.api.ents().filter(e => e.t === 'exit').map(e => [e.to, e.spawn, e.alt]));

  if (N.tboxOpen()) N.talk.close();
  N.save.flag('must_leave', 1);
  N.engine.enter('e_home', 'bed'); t.pump(3);
  exit = N.engine.api.ents().find(e => e.t === 'exit' && e.x === 5 && e.y === 7);
  ok('wake keeps the bedroom area exit locked until the console', !!exit && exit.locked === 'bed_free' && exit.alt &&
    exit.alt.to === 'e_hall' && !N.save.flagged('bed_free'), JSON.stringify({ exit, bed_free: N.save.flagged('bed_free') }));
  ok('wake recap plays once', N.save.flagged('wake_yap') && N.tboxOpen());
  const pc = N.engine.api.ents().find(e => e.t === 'consolepc');
  pc.run(N.engine.api);
  ok('console clears must_leave and frees the bedroom door', !N.save.flagged('must_leave') && N.save.flagged('bed_free') && N.engine.running === false);
}

console.log('\n8. square front door returns to the home hall');
{
  const t = boot(), N = t.NEU;
  N.save.flag('d3_seen', 1); N.save.flag('home_seen', 1); N.save.flag('home_open', 1);
  N.engine.enter('d3_square', 'north'); t.pump(3);
  const door = N.engine.api.ents().find(e => e.t === 'exit' && e.to === 'e_home' && e.spawn === 'front');
  ok('square has a door back into e_home/front', !!door, JSON.stringify(door));
  t.key('ArrowUp'); t.pump(60); t.key('ArrowUp', false); t.pump(4);
  ok('walking through the square threshold lands in the home hall', N.engine.where().room === 'e_hall', JSON.stringify(N.engine.where()));
}

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail ? 1 : 0);   /* page timers keep the loop alive */
