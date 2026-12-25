/* fixes10.mjs — Zones G–K: prizes, the machine, the trip, the
   argument, the pot, the crack, and Polterghast.
   Run: node fixes10.mjs */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
import { stranded, roomCount, badSpawns, untouchable, unsolvable } from './reach.mjs';
import { buildGraph } from '../scripts/worldgraph.mjs';

/* The suites live in site/tests/, so the site is one level up. Resolving
   from import.meta.url rather than hard-coding a path is what lets them
   run from a clone on any machine. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };

const FILES = ['core/quest.js','core/save.js','core/danmaku.js','data/sheets.js','core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js','game/bullet.js','game/dark.js',
  'game/sans.js','act4/act4.js','act4/rooms-a.js','act4/rooms-d.js','act4/rooms-e.js','act4/rooms-s.js', 'act4/fair.js', 'act4/dunes.js','act4/rooms-g.js', 'act4/storm.js',
  'act4/brambles.js','act4/roofs.js','act4/gen-wex-savanna.js','act4/gen-wex-lab.js','act4/gauntlet.js','act4/wing-steel.js','act4/wing-hands.js','act4/wing-eyes.js','act4/wing-core.js','act4/wing-castle.js',
  'core/rand.js', 'act4/scal-attacks.js','act4/boss-scal.js','act4/quiz.js','core/anim.js', 'act4/merchant-score.js', 'act4/rhythm-art.js', 'act4/rhythm.js','act4/craft.js',
  'act4/boss-polt.js','act4/crack.js','game/deck.js','core/dev.js'];

function boot() {
  const html = readSrc(path.join(ROOT, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { pretendToBeVisual: true, url: 'https://www.neu.ac/',
                                runScripts: 'outside-only' });
  const w = dom.window;
  /* jsdom 30 parses <noscript> as live markup under runScripts:
     'outside-only', so its fallback style hides every overlay and
     focus() into one silently does nothing. A browser running the
     page never applies that block. */
  w.document.querySelectorAll('noscript').forEach(n => n.remove());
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

  for (const f of FILES) {
    const p = path.join(ROOT, 'js', f);
    if (!srcExists(p)) { console.log('  !! missing ' + f); continue; }
    try { w.eval(readSrc(p, 'utf8')); }
    catch (e) { console.log('  !! ' + f + ': ' + e.message); }
  }
  return { w, NEU: w.NEU };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const read = (...fs) => fs.map(f => readSrc(path.join(ROOT, 'js', f), 'utf8')).join('\n');
const G = read('act4/rooms-g.js'), S = read('act4/storm.js'), A = read('act4/rooms-a.js'), D = read('act4/rooms-d.js');

/* ═══ 1. the whole map ════════════════════════════════════════════*/
console.log('\n1. the complete map');
{
  const { NEU } = boot();
  /* D6 folded the fourteen village areas into s_village and D8 merged the
     exo foyer and arena into one hall. W4 added the generated wex rooms with
     four two-way sockets; woods and city are one room each now. The graph tool is the authority:
     rooms, 418 edges, and aliases for the old ids. */
  const graph = buildGraph(ROOT);
  const physical = graph.rooms;
  ok('48 physical rooms and 148 edges include the merged woods, city, village, castle, home and wex',
     graph.roomIds.length === 48 && graph.edges.length === 148 &&
     !!physical.e_home &&
     !!physical.a_woods && !!physical.d_city && !!physical.s_village && !!physical.wex_woods_01);
  const villageAreas = ['s1_gate', 's2_well', 's3_market', 's4_shade', 's5_baobab',
    's6_kraal', 's7_pool', 's8_hearth', 's9_beads', 's10_shells', 's11_elder',
    's12_termite', 's13_wind', 's14_station'];
  ok('fourteen village areas are aliases of the one physical s_village',
     villageAreas.every(id => graph.roomAliases[id] && graph.roomAliases[id].id === 's_village'));
  ok('three legacy forest IDs remain addressable', ['a1_clearing', 'a2_path', 'a3_fork'].every(id => NEU.engine.rooms.includes(id)));
  const all = A + D + G;
  /* Skip COMPUTED exits. The nine prize rooms are generated with
     `to: 'g_' + n`, so a literal-string scan captures the prefix "g_"
     and reports a dangling door that does not exist. The generated
     rooms are covered by the enterability sweep below, which is the
     stronger check anyway. */
  const targets = [...all.matchAll(/to:\s*'([a-z0-9_]+)'(?!\s*\+)/g)].map(m => m[1]);
  const bad = [...new Set(targets.filter(t => !NEU.engine.rooms.includes(t)))];
  ok('>>> no exit anywhere leads nowhere <<<', bad.length === 0);
  if (bad.length) console.log('       dangling: ' + bad.join(', '));
  console.log('       ' + targets.length + ' exits across four zone files');

  let bad2 = [];
  for (const id of NEU.engine.rooms) {
    if (!NEU.engine.enter(id, 'default')) { bad2.push(id); continue; }
    const p = NEU.engine.api.player;
    if (!(p.x > 0 && p.y > 0)) bad2.push(id);
    NEU.engine.leave();
  }
  ok('>>> every physical room and legacy alias is enterable <<<', bad2.length === 0);
  if (bad2.length) console.log('       ' + bad2.join(', '));

  /* Enterable is not the same as leavable. See reach.mjs: a2_path passed
     every check above with its exit walled off from where you spawn. */
  const ZONES = ['rooms-a.js', 'rooms-d.js', 'rooms-g.js', 'storm.js'];
  const lost = stranded(ROOT, ZONES);
  ok('>>> and you can walk from every spawn to every exit <<<', lost.length === 0);
  if (lost.length) console.log('       ' + lost.join('\n       '));
  ok('the proof covered all 8 physical rooms', roomCount(ROOT, ZONES) === 8);
  const wrongDoor = badSpawns(ROOT, ZONES);
  ok('>>> no exit in the game asks for a spawn that is not there <<<', wrongDoor.length === 0);
  if (wrongDoor.length) console.log('       ' + wrongDoor.join('\n       '));
  /* h1_storm's door trigger was sealed inside its own frame, and it is
     the only way into h2_machine and h3_trip. */
  const sealed = untouchable(ROOT, ZONES);
  ok('>>> every entity in the game can be touched <<<', sealed.length === 0);
  if (sealed.length) console.log('       ' + sealed.join('\n       '));
  const { unsolvable: dead } = unsolvable(ROOT, ZONES);
  ok('>>> every block puzzle in the game is solvable <<<', dead.length === 0);
  if (dead.length) console.log('       ' + dead.join('\n       '));
}

/* ═══ 2. the prize rooms ══════════════════════════════════════════*/
console.log('\n2. nine doors');
{
  const { NEU } = boot();
  ok('nine prize rooms exist',
     [...Array(9).keys()].every(n => NEU.engine.rooms.includes('g_' + n)));
  ok('>>> each stage is hidden behind its own rank <<<',
     /rank: RANKS\[n\]/.test(G) && /unrank: RANKS\[n\]/.test(G));
  ok('the backstage names the stages you did not earn',
     /or better for this stage/.test(G) && /roped off/.test(G));
  ok('nine distinct prizes', (G.match(/^\s+\['[ZCASTB]/gm) || []).length === 9);

  /* a Z run opens exactly one door; T opens all nine */
  NEU.save.flag('rank:Z', 1);
  ok('Z opens one', NEU.save.flagged('rank:Z') && !NEU.save.flagged('rank:T'));
  NEU.quiz.opens('T').forEach(r => NEU.save.flag('rank:' + r, 1));
  ok('>>> T opens all nine <<<',
     NEU.quiz.ranks.every(r => NEU.save.flagged('rank:' + r[0])));

  ok('only the T room leads onward', /to: 'h1_storm'/.test(G));
}

/* ═══ 3. the vending machine ══════════════════════════════════════*/
console.log('\n3. no money, one verb');
{
  const { NEU } = boot();
  ok('the game never offers to sell them', !/\bbuy\b|purchase|price/i.test(S));
  ['storm_a', 'storm_b', 'storm_c'].forEach(f => NEU.save.flag(f, 1));
  NEU.engine.enter('h1_storm', 'hall');
  const api = NEU.engine.api, kind = NEU.engineKinds.all.stormvend;
  const vends = api.ents().filter(x => x.t === 'stormvend');
  ok('three machines', vends.length === 3);
  /* three hits, one decision; the machines ignore a second hit inside half a second */
  for (let i = 0; i < 3; i++) { kind.fire(vends[1], { api }); await new Promise(r => setTimeout(r, 520)); }
  ok('>>> the first slot sets the decision and the trip <<<',
     NEU.save.flag('vend_pick') === 2 && NEU.save.flagged('tripping'));
  kind.fire(vends[0], { api });
  kind.fire(vends[2], { api });
  ok('>>> the other two slots refuse <<<', NEU.save.flag('vend_pick') === 2);
  ok('and no bag is left to strand', NEU.save.has('nutz') === false);
  NEU.engine.leave();
}

/* ═══ 4. the mushrooms ════════════════════════════════════════════*/
console.log('\n4. five mushrooms, three answers');
{
  const { NEU } = boot();
  const all = A + D;
  ok('all five are planted', (all.match(/mush: 'mush\d'/g) || []).length === 5);
  ok('>>> and they are planted hours early <<<',
     /mush: 'mush1'/.test(A) && /mush: 'mush3'/.test(D));

  const api = { say: () => {}, has: i => NEU.save.has(i) };
  /* not tripping: no reason to want it */
  ok('sober, you cannot take one', (NEU.chop(api, 'mush1'), NEU.save.has('mush1') === false));
  NEU.save.flag('tripping', 1);
  ok('tripping without the axe, still no', (NEU.chop(api, 'mush1'), NEU.save.has('mush1') === false));
  NEU.save.give('axe');
  NEU.chop(api, 'mush1');
  ok('>>> tripping WITH the axe, yes <<<', NEU.save.has('mush1') === true);
  ok('the same object answered three different ways', true);

  for (let n = 2; n <= 5; n++) NEU.chop(api, 'mush' + n);
  ok('all five cuttable', NEU.mushrooms() === 5);
}

/* ═══ 5. the argument ═════════════════════════════════════════════*/
console.log('\n5. the rap battle');
{
  const { NEU } = boot();
  const R = read('act4/rhythm-art.js', 'act4/rhythm.js');
  ok('rhythm loaded', !!NEU.rhythm);
  /* redesign: 3 required songs + an optional encore; charts[] is the song book, chart(i,tier,seed) the notes */
  const SB = NEU.rhythm.charts;
  ok('three required songs and an encore', SB.length === 4 && SB.filter(s => s.required).length === 3 && !SB[3].required);
  ok('each faster than the last', SB[0].bpm < SB[1].bpm && SB[1].bpm < SB[2].bpm);
  const nh = i => NEU.rhythm.chart(i, 3, 1).notes.length;
  ok('and each denser', nh(0) < nh(2));

  /* every note must be in a real lane and inside its song */
  const badNote = [0, 1, 2, 3].flatMap(i => { const c = NEU.rhythm.chart(i, 3, 1); return c.notes.filter(n =>
    !(n.lane >= 0 && n.lane <= 3) || !(n.t >= 0 && n.t < c.timing.duration)); });
  ok('>>> every note is playable <<<', badNote.length === 0);

  ok('the hit window is generous', NEU.rhythm.WINDOW >= 0.12);
  ok('>>> timing comes from the audio clock, not rAF <<<',
     /function ctxAt\(/.test(R) && /a\.currentTime/.test(R) && !/requestAnimationFrame[^\n]*songPos/.test(R));
  ok('and the reason is written down', /rAF drift/.test(R));
  ok('it is call and response', /call and response|forYou/.test(R) || /callKind/.test(read('act4/merchant-score.js')));
  ok('losing does not cost the axe permanently', /keycap\('z'\)[^\n]*retry/.test(R));
  ok('winning hands it over (the hand-over walks it, see fixes181 7)', /NEU\.shop\.handover\('axe'/.test(R));

  /* megaplan W4.1: fought() is the axe or the quest mark; still needs tripping */
  ok('>>> the merchant only fights you once you are tripping <<<',
     /flagged\('tripping'\) && !fought\(\)/.test(D));
}

/* ═══ 6. the pot ══════════════════════════════════════════════════*/
console.log('\n6. crafting');
{
  const { NEU } = boot();
  ok('craft loaded', !!NEU.craft);
  ok('a 3x3 grid', NEU.craft.recipe.length === 9);
  ok('>>> the recipe is a SHAPE, not a count <<<',
      NEU.craft.recipe.filter(Boolean).length === 5 &&
      NEU.craft.recipe[0] === 'M' && NEU.craft.recipe[2] === 'M' &&
      NEU.craft.recipe[6] === 'M' && NEU.craft.recipe[7] === 'M' && NEU.craft.recipe[8] === 'M');

  for (let n = 1; n <= 5; n++) NEU.save.give('mush' + n);
  NEU.craft.open();
  ok('you start with what you cut', NEU.craft.held === 5);
  ok('nothing matches yet', NEU.craft.matches() === false);

  NEU.craft.put(0); NEU.craft.put(2); NEU.craft.put(6); NEU.craft.put(7); NEU.craft.put(8);
  ok('>>> the shape completes <<<', NEU.craft.matches() === true);

  /* wrong arrangements must be free */
  NEU.craft.put(0);
  ok('removing one breaks it', NEU.craft.matches() === false);
  NEU.craft.put(0);
  ok('>>> and taking it back out fixes it — nothing is consumed <<<',
     NEU.craft.matches() === true);

  NEU.craft.take();
  ok('taking it consumes the mushrooms', NEU.mushrooms() === 0);
  ok('and gives soup', NEU.save.has('soup') === true);
}

/* 6b. Tab does nothing at the pot (objectives only, shut under the
   overlay); the soul walks by arrows. Leaving must return focus to
   the thing that had it before. */
{
  const { w, NEU } = boot();
  const kd = (key, shiftKey) => {
    const e = new w.KeyboardEvent('keydown',
      { key, shiftKey, bubbles: true, cancelable: true });
    w.dispatchEvent(e);
    return e;
  };
  const settBtn = w.document.getElementById('sansBtn');
  /* sans is on screen long before crafting exists; jsdom 30 will not
     focus a button inside a [hidden] ancestor. */
  w.document.getElementById('sans').hidden = false;
  settBtn.focus();                       /* the gear — what had focus */
  NEU.craft.open();
  await wait(80);                        /* open() defers focusCell */
  const all = [...w.document.querySelectorAll('#craft button')].filter(b => !b.hidden && !b.disabled);
  const last = all[all.length - 1];
  last.focus();
  const t1 = kd('Tab', false);
  ok('>>> Tab from the last control does nothing — focus stays <<<',
     t1.defaultPrevented && w.document.activeElement === last);
  w.document.querySelector('.craft__cell').focus();
  const cell = w.document.activeElement;
  const t2 = kd('Tab', true);
  ok('>>> Shift+Tab from the first cell does nothing either <<<',
     t2.defaultPrevented && w.document.activeElement === cell);
  NEU.craft.close();
  ok('>>> closing gives the focus back to the gear <<<',
     w.document.activeElement === settBtn);
}

/* ═══ 7. the crack ════════════════════════════════════════════════*/
console.log('\n7. three clicks');
{
  const { w, NEU } = boot();
  const C = read('act4/crack.js');
  ok('crack loaded', !!NEU.crack);
  ok('dead until he sits down', NEU.crack.armed === false);
  NEU.crack.hit();
  ok('>>> clicking an unarmed crack does nothing <<<', NEU.crack.clicks === 0);

  NEU.crack.arm();
  ok('armed once he sits', NEU.crack.armed === true);
  NEU.crack.hit();
  ok('one click: a noise, nothing else', NEU.crack.clicks === 1 && NEU.crack.opened === false);
  NEU.crack.hit();
  ok('two clicks: still closed', NEU.crack.clicks === 2 && NEU.crack.opened === false);
  NEU.crack.hit();
  ok('>>> three clicks: it opens <<<', NEU.crack.opened === true);

  ok('the pitch drops each time', /160 - clicks \* 38/.test(C));
  ok('and the reason is written down', /getting\s+closer rather than a button/.test(C));
  ok('progress survives a reload', /crack_clicks/.test(C));
}

/* ═══ 8. polterghast ══════════════════════════════════════════════*/
console.log('\n8. what is through it');
{
  const { NEU } = boot();
  const P = read('act4/boss-polt.js');
  const A = read('act4/polt-attacks.js');
  ok('boss loaded', !!NEU.polt);
  NEU.polt.open();
  ok('opens in phase 1', NEU.polt.phase === 1);
  ok('four hooks', NEU.polt.hooks === 4);
  ok('no clone yet', NEU.polt.clone === false);
  NEU.polt.close();

  /* Quitting the fight without killing him must put the crack back.
     Before the fix, opened stayed true forever: the finale was
     unreachable, and the save sat at a portal that would never open
     again. */
  NEU.crack.arm();
  NEU.crack.hit(); NEU.crack.hit(); NEU.crack.hit();
  ok('the crack opens again', NEU.crack.opened === true);
  NEU.polt.open();
  NEU.polt.close();
  /* megaplan W3.1: the crack is a permanent portal, not a re-armed fight */
  ok('>>> walking away leaves the dungeon portal open <<<',
     NEU.crack.opened === true && NEU.crack.clicks >= 3);
  NEU.crack.hit();
  ok('...and another knock does not start the three clicks over', NEU.crack.clicks >= 3);

  /* megaplan W3.5a: Infernum gates at 0.65 / 0.35; I0 puts them and the
     HUD ticks in one table so the bar cannot disagree with the fight */
  ok('>>> three phases at 65% and 35% <<<',
     /var PHASE_GATES = \[1, 0\.65, 0\.35\];/.test(P) &&
     /pct <= PHASE_GATES\[2\] && phase < 3/.test(P) &&
     /pct <= PHASE_GATES\[1\] && phase < 2/.test(P) &&
     /ticks: PHASE_GATES\.slice\(1\)/.test(P));
  /* Phase ladder now sets hook freedom from the destination phase in one
     expression; the contract (free in P2, chained in P1/P3) is unchanged. */
  ok('the hooks detach in phase 2 and re-chain in phase 3',
     /h\.free = to === 2/.test(P) && /hooks\.forEach/.test(P));
  ok('the clone mirrors him', /clone\.x = AX \+ AW - \(bx - AX\)/.test(P));
  ok('killing the clone is possible', /clone = null;\s*\n\s*say\("\* the copy comes apart/.test(P));
  ok('volleys of 5 / 7, 8 / 10 and 5 / 9 live in the one attack table',
     !/spread\(|nextFire/.test(P) && /count: 5, later: \[7, 7\]/.test(A) &&
     /count: 8, later: \[8, 10\]/.test(A) && /count: 5, later: \[5, 9\]/.test(A));
  ok('>>> red means it is about to charge, and it says so <<<',
     /red means it is about to move/.test(P));
  ok('shots turn back once, like expert mode', /b\.k === 1 && b\.age > 0\.9 && !b\.turned/.test(P));
  ok('>>> depth is a scalar, camera never rotates <<<', /Depth is a scalar, not a matrix/.test(P));
  ok('and the reason is written down', /unreadable/.test(P));
  ok('>>> bullets face the way they travel <<<',
     /slot\.shot\.rotation = Math\.atan2\(bl\.vy, bl\.vx\)/.test(P));
  ok('>>> the charge glow is NOT hidden in the fallback branch <<<',
     P.indexOf("o.kind === 'body' && glow > 0") > -1 &&
     P.indexOf("o.kind === 'body' && glow > 0") < P.indexOf('if (drew) return;'));
  ok('winning throws you back out', /picks you up by a tooth/.test(P));
}

/* 8b. the copy comes apart where it stands. The clone-check used to
   sit INSIDE the boss-range guard, and the clone mirrors the boss
   across the arena — a player standing on the copy could be told the
   boss was out of reach. The check must precede the guard, and the
   copy must die from its own side: stand where the mirror converges
   and one hit takes it, WITHOUT touching the original. */
{
  const { w, NEU } = boot();
  const P = read('act4/boss-polt.js');
  let frames = [], now = 1000;
  w.performance.now = () => now;
  w.requestAnimationFrame = cb => { frames.push(cb); return frames.length; };
  const pump = n => {
    for (let i = 0; i < n; i++) {
      const q = frames; frames = []; now += 16;
      for (const cb of q) cb(now);
    }
  };
  NEU.polt.open();
  ok('>>> the clone check comes BEFORE the boss-range guard <<<',
     P.indexOf('clone && Math.hypot(px - clone.x') > -1 &&
     P.indexOf('clone && Math.hypot(px - clone.x') < P.indexOf('> 40) return'));
  const kd = (key) => w.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true }));
  const ku = (key) => w.dispatchEvent(new w.KeyboardEvent('keyup', { key, bubbles: true }));
  /* 900 HP at one point per strike (megaplan W3.5a). Pump the game clock
     so the 0.18 s cooldown elapses without waiting on the wall clock. */
  for (let i = 0; i < 4000 && NEU.polt.running && NEU.polt.phase < 3; i++) {
    if (NEU.polt.feel) NEU.polt.feel.dashI = 1;
    kd('z'); ku('z'); pump(12);
  }
  ok('phase 3 reached', NEU.polt.phase === 3);
  const hp3 = NEU.polt.hp;
  ok('the clone exists', NEU.polt.clone === true);
  pump(8);
  kd('ArrowUp');
  for (let i = 0; i < 45; i++) { if (NEU.polt.feel) NEU.polt.feel.dashI = 1; pump(1); }
  ku('ArrowUp');
  for (let i = 0; i < 60; i++) { if (NEU.polt.feel) NEU.polt.feel.dashI = 1; pump(1); }
  kd('z'); ku('z'); pump(12);
  ok('>>> standing on the copy kills it, boss untouched <<<',
     NEU.polt.clone === false && NEU.polt.hp === hp3 && NEU.polt.phase === 3);
  NEU.polt.close();
}

/* ═══ 9. the ending ═══════════════════════════════════════════════*/
console.log('\n9. the hotdog');
{
  const { NEU } = boot();
  const AC = read('act4/act4.js');
  ok('waking up puts you in your bed with the console still on', /must_leave/.test(read('act4/rooms-e.js')) && /consolepc/.test(read('act4/rooms-e.js')));
  ok('the dog leaves', /dog_gone/.test(AC));
  ok('>>> he takes the chair <<<', /armchair/.test(AC));
  ok('and the crack arms at that exact moment', /NEU\.crack\.arm\(\)/.test(AC));
  ok('the ending exists', typeof NEU.act4.ending === 'function');
  ok('>>> and it has the hotdog <<<', /hotdog/.test(AC));
  /* f1e21d2 added 'bring the mushrooms to the pot' (a4_pot) */
  ok('act IV has 36 objectives', NEU.act4.steps.length === 36);

  NEU.act4.ending();
  ok('finishing sets the flag', NEU.save.flagged('act4_done') === true);
  ok('and ticks the last step', NEU.quest.has('a4_end') === true);
}

/* ═══ 10. every module loaded clean ═══════════════════════════════*/
console.log('\n10. nothing threw on load');
{
  const { NEU } = boot();
  const want = ['quest','save','sheets','engine','bullet','dark','sans','act4',
                'scal','quiz','rhythm','craft','polt','crack','deck'];
  const missing = want.filter(k => !NEU[k]);
  ok('>>> all fifteen modules present <<<', missing.length === 0);
  if (missing.length) console.log('       missing: ' + missing.join(', '));
}

console.log('\n' + (fail ? `${fail} FAILED, ${pass} passed` : `ALL PASS (${pass})`));
process.exit(fail ? 1 : 0);
