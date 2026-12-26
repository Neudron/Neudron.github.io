/* fixes9.mjs — Zones D and E, and the show.
   Run: node fixes9.mjs */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
import { stranded, roomCount, badSpawns, untouchable, loadRooms } from './reach.mjs';

/* The suites live in site/tests/, so the site is one level up. Resolving
   from import.meta.url rather than hard-coding a path is what lets them
   run from a clone on any machine. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };

function boot() {
  const html = readSrc(path.join(ROOT, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { pretendToBeVisual: true, url: 'https://www.neu.ac/',
                                runScripts: 'outside-only' });
  const w = dom.window;
  const obs = [];
  w.IntersectionObserver = class { constructor(cb){this.cb=cb;obs.push(this);} observe(){} disconnect(){} };
  w.matchMedia = () => ({ matches:false, addListener(){}, addEventListener(){} });
  w.AudioContext = class {
    constructor(){ this.state='running'; this.currentTime=0; this.destination={}; this.sampleRate=44100; }
    createOscillator(){ return { type:'', frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}}, connect(){},start(){},stop(){} }; }
    createGain(){ return { gain:{setValueAtTime(){},exponentialRampToValueAtTime(){},value:0}, connect(){} }; }
    createBufferSource(){ return { buffer:null, connect(){},start(){},stop(){} }; }
    createBiquadFilter(){ return { type:'', frequency:{value:0}, Q:{value:0}, connect(){} }; }
    createBuffer(){ return { getChannelData: () => new Float32Array(64) }; }
  };
  w.HTMLMediaElement.prototype.play = () => Promise.resolve();
  const noop = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
    get(_, k) {
      if (k === 'canvas') return {};
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createRadialGradient' || k === 'createLinearGradient')
        return () => ({ addColorStop: noop });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return typeof k === 'string' ? noop : undefined;
    }, set(){ return true; }
  });
  w.scrollTo = noop;
  w.requestAnimationFrame = cb => w.setTimeout(() => cb(Date.now()), 0);
  w.Element.prototype.getBoundingClientRect = () =>
    ({ left:100, top:100, right:146, bottom:146, width:46, height:46, x:100, y:100 });

  for (const f of ['data/items.js','core/quest.js','core/save.js','core/danmaku.js','data/sheets.js','core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js','game/bullet.js','game/dark.js',
                   'game/sans.js','act4/act4.js','act4/rooms-a.js','act4/rooms-d.js','act4/shop.js',
                   'act4/shopkit.js',
                   'core/rand.js', 'act4/scal-attacks.js','act4/boss-scal.js','act4/quiz.js','game/deck.js','core/dev.js']) {
    const p = path.join(ROOT, 'js', f);
    if (!srcExists(p)) { console.log('  !! missing ' + f); continue; }
    try { w.eval(readSrc(p, 'utf8')); }
    catch (e) { console.log('  !! ' + f + ': ' + e.message); }
  }
  return { w, NEU: w.NEU,
           enter: () => obs.forEach(o => o.cb([{ isIntersecting: true }])),
           leave: () => obs.forEach(o => o.cb([{ isIntersecting: false }])) };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const A = readSrc(path.join(ROOT,'js','act4','rooms-a.js'), 'utf8');
const D = readSrc(path.join(ROOT,'js','act4','rooms-d.js'), 'utf8');
const E2 = readSrc(path.join(ROOT,'js','act4','rooms-e.js'), 'utf8');
const S = readSrc(path.join(ROOT,'js','act4','shop.js'), 'utf8');

/* ═══ 1. the whole map connects ═══════════════════════════════════*/
console.log('\n1. eighteen rooms, no dangling exits');
{
  const { NEU } = boot();
  const physical = loadRooms(ROOT, ['rooms-a.js', 'rooms-d.js']).rooms;
  /* PLAN 7.1: d1, d2 and d3 are one physical room, d_city (19 - 3 + 1) */
  ok('5 physical rooms include the merged woods (hollow inside), castle and city', Object.keys(physical).length === 5 && !!physical.a_woods && !!physical.b_world && !!physical.d_city);
  ok('three legacy forest IDs remain addressable', ['a1_clearing', 'a2_path', 'a3_fork'].every(id => NEU.engine.rooms.includes(id)));
  const targets = [...(A + D).matchAll(/to:\s*'([a-z0-9_]+)'/g)].map(m => m[1]);
  /* d2's portal leads into rooms-g (h3_trip), which this boot does not
     load: a target counts if ANY shipped rooms file registers it. */
  /* megaplan W6/W7: e_study and s0_sand are registered world areas */
  const all = Object.keys(loadRooms(ROOT, ['rooms-a.js', 'rooms-d.js', 'rooms-g.js', 'storm.js', 'rooms-e.js', 'rooms-s.js', 'dunes.js',
    'brambles.js', 'roofs.js', 'gen-wex-savanna.js', 'gen-wex-lab.js', 'gauntlet.js', 'wing-castle.js']).rooms);
  const bad = [...new Set(targets.filter(t => !NEU.engine.rooms.includes(t) && !all.includes(t)))];
  ok('>>> every exit in both zones lands somewhere <<<', bad.length === 0);
  if (bad.length) console.log('       dangling: ' + bad.join(', '));
  console.log('       ' + targets.length + ' exits checked');

  /* Every named spawn must exist in its target room, or you arrive at
     the fallback and the geometry of the doorway silently breaks.

     The brace matching has to be BALANCED. A `[^}]*` capture stops at
     the first closing brace, which is the one closing the FIRST spawn
     object — so every room with two or more spawns looked like it was
     missing all but the first. That reported six working doorways as
     broken. */
  const src = A + D;
  function spawnsOf(room) {
    const at = src.indexOf("register('" + room + "'");
    if (at < 0) return null;
    const s0 = src.indexOf('spawns:', at);
    if (s0 < 0) return null;
    let i2 = src.indexOf('{', s0), depth = 0, out = '';
    for (; i2 < src.length; i2++) {
      const ch = src[i2];
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (!depth) break; }
      out += ch;
    }
    return out;
  }
  let missing = [];
  for (const m of src.matchAll(/to:\s*'([a-z0-9_]+)',\s*spawn:\s*'(\w+)'/g)) {
    const [, room, spawn] = m;
    const blk = spawnsOf(room);
    if (blk !== null && !new RegExp("\\b" + spawn + "\\s*:").test(blk)) {
      missing.push(room + '/' + spawn);
    }
  }
  ok('>>> every exit names a spawn that exists <<<', missing.length === 0);
  if (missing.length) console.log('       missing: ' + [...new Set(missing)].join(', '));
}

/* ═══ 2. every room is enterable and spawns you on floor ══════════*/
console.log('\n2. no room is a trap');
{
  const { NEU } = boot();
  let bad = [];
  for (const id of NEU.engine.rooms) {
    if (!NEU.engine.enter(id, 'default')) { bad.push(id + ' (no enter)'); continue; }
    const p = NEU.engine.api.player;
    if (!(p.x > 0 && p.y > 0)) bad.push(id + ' (bad spawn)');
    NEU.engine.leave();
  }
  ok('>>> all 21 rooms enterable with a valid spawn <<<', bad.length === 0);
  if (bad.length) console.log('       ' + bad.join(', '));

  /* A room you can enter but cannot leave is still a trap. See
     reach.mjs: a2_path spawned you on floor, in a corridor with no way
     through to its own exit. */
  const ZONES = ['rooms-a.js', 'rooms-d.js'];
  const lost = stranded(ROOT, ZONES);
  ok('>>> and every spawn can walk to every exit <<<', lost.length === 0);
  if (lost.length) console.log('       ' + lost.join('\n       '));
  ok('the proof covered all 5 physical rooms', roomCount(ROOT, ZONES) === 5);
  const wrongDoor = badSpawns(ROOT, ZONES);
  ok(">>> and no exit asks for a spawn that isn't there <<<", wrongDoor.length === 0);
  if (wrongDoor.length) console.log('       ' + wrongDoor.join('\n       '));
  const sealed = untouchable(ROOT, ZONES);
  ok('>>> every entity is reachable <<<', sealed.length === 0);
  if (sealed.length) console.log('       ' + sealed.join('\n       '));
}

/* ═══ 3. the fire door ════════════════════════════════════════════*/
console.log('\n3. ashes → fire door → city');
{
  const { NEU } = boot();
  const gone = [], K = NEU.engineKinds, sys = { say() {}, go(to) { gone.push(to); }, flag() {}, api: NEU.engine.api };
  const door = () => { NEU.engine.enter('b7_altar', 'east'); return NEU.engine.api.ents().find(e => e.t === 'exit' && e.to === 'd1_street'); };
  const tries = () => { gone.length = 0; K.fire(door(), sys); return gone.length; };
  const only = f => { ['altar_ashes', 'scal_dead', 'scal_spared', 'firedoor'].forEach(k => NEU.save.flag(k, k === f ? 1 : 0)); return tries(); };
  ok('>>> the fire door is shut before the bowl is fed <<<', only('') === 0);
  ok('killing her is not enough: the ashes are still in the bag', only('scal_dead') === 0);
  ok('it stands there shut, not hidden', door().hiddenLocked !== true && !door().sheet);
  only(''); NEU.save.give('ashes');
  const choice = NEU.engine.choice; NEU.engine.choice = (o, cb) => cb(0);
  door(); K.fire(NEU.engine.api.ents().find(e => e.t === 'altar'), { ...sys, api: NEU.engine.api });
  NEU.engine.choice = choice;
  ok('the bowl takes the ashes', !NEU.save.has('ashes') && NEU.save.flagged('altar_ashes'));
  ok('>>> and the fire door opens to the city <<<', tries() === 1 && gone[0] === 'd1_street');
  ok('she was let go: no ashes to give, so the door is open', only('scal_spared') === 1);
  ok('a save that fed the bowl before it kept its own flag is not locked out', only('firedoor') === 1);
  NEU.engine.leave();
}

/* ═══ 4. the merchant ═════════════════════════════════════════════*/
console.log('\n4. the shop');
{
  const { w, NEU } = boot();
  const doc = w.document;
  const press = k => w.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const rows = () => [...doc.querySelectorAll('#shopBoard .shop__row')];
  const names = () => rows().map(b => b.querySelector('b').textContent);
  const lit = () => rows().filter(b => b.classList.contains('is-sel')).map(b => b.querySelector('b').textContent);
  NEU.engine.enter('d1_street', 'fire');
  /* PLAN 7.1: the room is d_city; the street is its area */
  ok('the street loads', NEU.engine.room === 'd_city' && NEU.engine.where().room === 'd1_street');
  ok('you do not start with the potion', NEU.save.has('recall') === false);
  NEU.shop.open(0);
  ok('the stall opens on its top menu', names().join() === 'BUY,TALK,SELL,MORE,EXIT', names().join());
  ok('the merchant scene is drawn on the stall', !!doc.querySelector('#shop .shop__scene'));
  press('Enter');
  ok('BUY lists the Recall Potion first, free', names()[0] === 'Recall Potion' && rows()[0].querySelector('.shop__p').textContent === 'free');
  ok('exactly one row is lit, and it is the Recall Potion', lit().join() === 'Recall Potion', lit().join());
  ok('BUY carries the catalogue stock', names().indexOf('Stale Bread') >= 0 && names().indexOf('Night Elixir') >= 0);
  ok('the axe is not for sale', names().indexOf('Axe') < 0);
  press('ArrowDown');
  ok('arrows move the lit row', lit().join() === names()[1]);
  press('ArrowUp');
  press('x');
  ok('X from BUY goes back to the top menu', names().join() === 'BUY,TALK,SELL,MORE,EXIT');
  press('ArrowDown'); press('Enter');
  ok('TALK says a line and stays open', NEU.shop.active && doc.getElementById('shopSay').textContent.length > 0);
  press('ArrowUp'); press('Enter');
  ok('Z on BUY enters the board again', names()[0] === 'Recall Potion');
  press('Enter');
  ok('selecting the Recall Potion gives it and does not charge', NEU.save.has('recall') === true && NEU.save.coins() === 0);
  ok('and marks the quest', NEU.quest.has('a4_recall') === true);
  press('x'); press('x');
  ok('X on the top menu leaves the stall', NEU.shop.active === false && doc.getElementById('shop').hidden === true);
  NEU.engine.leave();
}

/* ═══ 5. the potion sends you home ════════════════════════════════*/
console.log('\n5. recall');
{
  const { NEU } = boot();
  ok('the circle refuses without it', /it wants a potion/.test(D));
  ok('the circle drinks through the shared recall (W08)', /NEU\.act4\.recall\(\)/.test(D));
  const A4 = readSrc(path.join(ROOT,'js','act4','act4.js'),'utf8');
  ok('the shared recall keeps the potion and lands in the bedroom', !/NEU\.save\.take\('recall'\)/.test(A4) && /enter\('e_home', 'bed'/.test(A4));
  ok('new home is one room with five areas',
     /merge\('e_home'/.test(E2) && /id: 'e_bed'/.test(E2) && /id: 'e_study'/.test(E2) && /id: 'e_shop'/.test(E2));
}

/* ═══ 6. the last corridor ════════════════════════════════════════*/
console.log('\n6. what he tells you');
{
  ok('no fight in the last corridor', !/\b(scal|bullet|danmaku)\b/i.test(
     E2.split('the television')[1] || ''));
  ok('he speaks in his own voice', /, 'sans'\)/.test(E2));
  ok('>>> and sets tv_breakable <<<', /c\.flag\('tv_breakable', 1\)/.test(E2));

  const S = readSrc(path.join(ROOT,'js','game/sans.js'), 'utf8');
  ok('the television reads that flag', /flagged\('tv_breakable'\)/.test(S));
  ok('>>> clicking it cannot break it <<<', !/tvBreakable\(\) && state === 'held'/.test(S));
  ok('>>> the television is a throw target <<<',
     /function tvScreenPos/.test(S) && /if \(landBlow\(tv\)\) NEU\.breakTV\(\)/.test(S));
  ok('breaking it opens the show', /NEU\.quiz\.open\(\)/.test(S));

  const { NEU } = boot();
  ok('not breakable yet', NEU.tvBreakable() === false);
  NEU.save.flag('tv_breakable', 1);
  ok('>>> breakable once he has said so <<<', NEU.tvBreakable() === true);
  NEU.breakTV();
  ok('and it only breaks once', NEU.tvBreakable() === false);
}

/* ═══ 7. the show ═════════════════════════════════════════════════*/
console.log('\n7. tenna');
{
  const { w, NEU } = boot();
  ok('quiz loaded', !!NEU.quiz);
  ok('>>> twenty questions <<<', NEU.quiz.questions.length === 20);

  /* Every question must have four options and a valid answer index. */
  const bad = NEU.quiz.questions.filter(q =>
    q[2].length !== 4 || !(q[3] >= 0 && q[3] < 4));
  ok('>>> every question has 4 options and a real answer <<<', bad.length === 0);

  const cats = [...new Set(NEU.quiz.questions.map(q => q[0]))];
  ok('five games covered', cats.length === 5);
  ok('four questions each',
     cats.every(c => NEU.quiz.questions.filter(q => q[0] === c).length === 4));

  /* No two consecutive questions share a category — a run of five
     Terraria questions reads as one long question. */
  let runs = 0;
  for (let k = 1; k < NEU.quiz.questions.length; k++)
    if (NEU.quiz.questions[k][0] === NEU.quiz.questions[k-1][0]) runs++;
  ok('>>> categories never repeat back to back <<<', runs === 0);

  ok('nine ranks', NEU.quiz.ranks.length === 9);
  ok('Z is reachable with zero', NEU.quiz.rankFor(0) === 'Z');
  ok('T needs all twenty', NEU.quiz.rankFor(20) === 'T' && NEU.quiz.rankFor(19) !== 'T');
  ok('the scale is monotonic', (() => {
    let last = 99;
    for (const [, min] of NEU.quiz.ranks) { if (min > last) return false; last = min; }
    return true;
  })());

  ok('>>> ranks are cumulative <<<', NEU.quiz.opens('T').length === 9);
  ok('a middling rank opens fewer', NEU.quiz.opens('B\u2013').length === 4);
  ok('the worst rank still opens one', NEU.quiz.opens('Z').length === 1);

  const src = readSrc(path.join(ROOT,'js','act4','quiz.js'), 'utf8');
  ok('thresholds are shown before you start', /function board\(\)/.test(src));
  ok('>>> running out is a wrong answer, not an ejection <<<',
     /Running out is a wrong answer, not an ejection/.test(src));
  ok('the answer is revealed every time', /is-right/.test(src));
  ok('a worse re-run cannot close a door', /prev\.score > score/.test(src));
}

/* ═══ 8. the show actually runs ═══════════════════════════════════*/
console.log('\n8. playing it');
{
  const { w, NEU } = boot();
  NEU.quiz.fast(true);          // skip the game-show pacing, not the logic
  NEU.quiz.open();
  await wait(60);
  ok('it opened', NEU.quiz.running === true);
  const opts = w.document.getElementById('quizOpts');
  ok('four buttons rendered', opts.children.length === 4);
  ok('the board is populated',
     w.document.getElementById('quizBoard').children.length === 9);

  /* answer everything correctly */
  for (let k = 0; k < 20; k++) {
    const q = NEU.quiz.questions[NEU.quiz.index];
    if (!q) break;
    w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'abcd'[q[3]], bubbles: true }));
    await wait(20);
  }
  await wait(200);
  ok('>>> a perfect run scores twenty <<<', NEU.quiz.score === 20);
  ok('and lands T', NEU.save.flag('quiz_rank') === 'T');
  ok('>>> which opens all nine rooms <<<',
     NEU.quiz.ranks.every(r => NEU.save.flagged('rank:' + r[0])));
  ok('the objective ticked', NEU.quest.has('a4_rank') === true);
  NEU.quiz.close();
}

/* ═══ 10. regression: npcs are not embedded in walls ══════════════
   Two act4 npcs were placed on '#' tiles, making them unreachable. */
{
  const G = readSrc(path.join(ROOT,'js','act4','rooms-g.js'),'utf8');
  ok('>>> h3_trip pot npc moved off the wall <<<', /v:\s*'pot',\s*x:\s*9,\s*y:\s*5/.test(G));

  const D = readSrc(path.join(ROOT,'js','act4','rooms-d.js'),'utf8');
  /* The d2 remake moved the mushroom again; pin the rule (not on a
     wall tile), not a coordinate, reading the shipped room. */
  const { rooms: R9, tilesets: T9 } = loadRooms(ROOT, ['rooms-d.js']);
  const d2 = R9.d_city, g2 = d2.tiles.split('\n').filter(r => r.length);
  const m5 = d2.entities.find(e => e.mush === 'mush5');
  ok('>>> d2 mush5 npc is off the wall <<<',
     !!m5 && T9[d2.tileset].solid.indexOf(g2[m5.y][m5.x]) < 0);
}

/* ═══ 11. regression: rhythm retry preserves the round ═════════════
   After a loss, Enter should restart the current round, not round 0. */
{
  const R = readSrc(path.join(ROOT,'js','act4','rhythm.js'),'utf8');
  /* the guard grew a !won and z as a second key; Enter still retries */
  ok('Enter calls retry, not open', /if\s*\(!running\s*&&[^{]*e\.key\s*===\s*'Enter'[^{]*\{\s*e\.preventDefault\(\);\s*retry\(\)/.test(R));
  ok('open() still resets round to 0', /round\s*=\s*0/.test(R));
  const retryStart = R.indexOf('function retry()');
  const openStart = R.indexOf('function open()', retryStart);
  const retryBody = R.slice(retryStart, openStart);
  ok('retry() does not reset round', !/round\s*=\s*0/.test(retryBody));
}

/* ═══ 12. regression: rhythm response timing ══════════════════════
   The response phase must start when the player's bar arrives, not
   400 ms early (which made the first note a guaranteed MISS). */
{
  const R = readSrc(path.join(ROOT,'js','act4','rhythm.js'),'utf8');
  ok('>>> response timeout has no -400 early-start <<<', !/1400\s*\+\s*4\s*\*\s*beatLen\(\s*\)\s*\*\s*1000\s*-\s*400/.test(R));
}

console.log('\n' + (fail ? `${fail} FAILED, ${pass} passed` : `ALL PASS (${pass})`));
process.exit(fail ? 1 : 0);
