/* fixes161.mjs — end-to-end handoffs from the PR #6 blockers.
   Run: node tests/fixes161.mjs */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mountPolt } from '../js/polt/host.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n)); };
const dt = 1 / 60;
const MODULES = [
  'core/save.js', 'core/keys.js', 'core/juice.js', 'core/kernel.js', 'core/danmaku.js',
  'core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js', 'core/kit.js', 'core/cel.js', 'core/cel-view.js', 'core/plat.js',
  'act4/act4.js', 'dungeon/map-data.js', 'act4/look-dungeon.js', 'act4/dungeon.js', 'act4/dgn-foes.js', 'act4/polt-fx.js', 'act4/boss-polt.js',
  'act4/look-mountain.js', 'act4/mountain.js', 'act4/rooms-a.js', 'act4/rooms-p.js',
  'act4/cart.js', 'act4/elevator.js', 'act4/note.js', 'act4/photo.js',
  'act4/rooms-d.js', 'act4/rooms-s.js', 'act4/fair.js', 'act4/dunes.js'
];

function boot() {
  const dom = new JSDOM(readSrc(path.join(ROOT, 'index.html'), 'utf8'), {
    pretendToBeVisual: true, runScripts: 'outside-only', url: 'https://www.neu.ac/'
  });
  const w = dom.window;
  const q = [];
  let clock = 0;
  w.document.querySelectorAll('noscript').forEach(n => n.remove());
  w.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  w.cancelAnimationFrame = () => {};
  w.performance.now = () => clock;
  w.innerWidth = 1280; w.innerHeight = 720; w.devicePixelRatio = 1;
  w.matchMedia = (query) => ({
    matches: String(query).indexOf('reduce') >= 0,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}
  });
  const noop = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({
    fillStyle: '', globalAlpha: 1, imageSmoothingEnabled: true, canvas: { width: 160, height: 96 },
    fillRect() {}, drawImage() {}, setTransform() {}, save() {}, restore() {},
    translate() {}, scale() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillText() {}, getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }, putImageData() {}, measureText() { return { width: 40 }; }, clearRect() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  }, { get(t, k) { return k in t ? t[k] : (typeof k === 'string' ? noop : undefined); }, set(t, k, v) { t[k] = v; return true; } });
  for (const f of MODULES) w.eval(readSrc(path.join(ROOT, 'js', f), 'utf8'));
  mountPolt(w.NEU);   /* the page gets it with the renderer bundle */
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  if (w.NEU.kernel && !w.NEU.kernel.rafId) w.NEU.kernel.start();
  function pump(n) {
    for (let i = 0; i < n; i++) {
      const cb = q.shift();
      if (!cb) break;
      clock += 16;
      cb(clock);
    }
  }
  return { w, NEU: w.NEU, doc: w.document, pump };
}

function cellOf(NEU) {
  const p = NEU.engine.api.player;
  return { x: Math.floor(p.x / 16), y: Math.floor((p.y - 1) / 16) };
}
function walkTo(b, tx, ty) {
  let held = null;
  for (let i = 0; i < 500; i++) {
    const c = cellOf(b.NEU);
    if (c.x === tx && c.y === ty) {
      if (held) b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key: held, bubbles: true }));
      b.pump(4);
      return cellOf(b.NEU);
    }
    const k = c.y > ty ? 'ArrowUp' : c.y < ty ? 'ArrowDown' : c.x < tx ? 'ArrowRight' : 'ArrowLeft';
    if (held && held !== k) b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key: held, bubbles: true }));
    held = k;
    b.w.dispatchEvent(new b.w.KeyboardEvent('keydown', { key: k, bubbles: true }));
    b.pump(3);
  }
  if (held) b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key: held, bubbles: true }));
  return cellOf(b.NEU);
}
function press(b, key) {
  b.w.dispatchEvent(new b.w.KeyboardEvent('keydown', { key, bubbles: true }));
  b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key, bubbles: true }));
}
function hold(b, key, n) {
  b.w.dispatchEvent(new b.w.KeyboardEvent('keydown', { key, bubbles: true }));
  b.pump(n);
  b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key, bubbles: true }));
  b.pump(8);
}
/* B3: the dungeon is one map; stand the hero on the prop's tile */
function platTo(p, t) {
  const e = p.level0().entities.find(x => x.t === t), h = p.hero();
  h.x = (e.x + 0.5) * 16; h.y = (e.y + 1) * 16; h.vx = 0; h.vy = 0;
  p.step(dt, '');
}
function playMountain(NEU, id) {
  const rec = NEU.mountain.recordings[id];
  let i, k;
  /* D4's slideOpen calls plat's internal open(), bypassing mountain's P.open
     wrapper, so mountain.here() lags one room behind. Follow the real level. */
  const here = () => NEU.plat.levelId ? NEU.plat.levelId() : NEU.mountain.here();
  for (i = 0; i < rec.length; i++) {
    for (k = 0; k < rec[i][0]; k++) {
      if (here() !== id) return;
      NEU.plat.step(dt, rec[i][1]);
    }
  }
}

const said = [];
const b = boot();
const { NEU, doc } = b;
NEU.talk = (lines, who) => { said.push((who || '') + ':' + lines.join(' ')); };
function release() {
  b.w.dispatchEvent(new b.w.Event('blur'));
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])
    b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key: k, bubbles: true }));
  b.w.dispatchEvent(new b.w.Event('focus'));   /* P0-40: blur freezes the world until focus returns */
  b.w.dispatchEvent(new b.w.Event('focus'));   /* P0-40: blur freezes the world until focus returns */
}
function holdKey(key, n) {
  b.w.dispatchEvent(new b.w.KeyboardEvent('keydown', { key, bubbles: true }));
  b.pump(n);
  b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key, bubbles: true }));
  b.pump(2);
}
const opens = [];
const platOpen = NEU.plat.open;
NEU.plat.open = function (id, opts) { opens.push(id); return platOpen.call(NEU.plat, id, opts); };

console.log('\n1. boss door to polterghast');
NEU.save.give('boss_key');
NEU.plat.open('d10');
platTo(NEU.plat, 'bossdoor');
NEU.plat.step(dt, 'melee');
ok('the bone door opens in the world, no separate polterghast screen',
  NEU.dungeon.bossOpen === true && NEU.plat.running() === true && NEU.plat.levelId() === 'dgn' && NEU.dungeon.gate.state() !== 'closed');
NEU.plat.close();
NEU.polt.win();
ok('the win sets tv_restored', NEU.save.flagged('tv_restored') === true && NEU.save.flagged('polt_dead') === true);
NEU.polt.close();
ok('closing the win does not end the act', NEU.save.flagged('act4_done') === false && NEU.act4.done === false);

{   /* a won door game counts toward 'open the doors you earned' */
  b.w.eval(readSrc(path.join(ROOT, 'js', 'act4/backstage.js'), 'utf8'));
  const wasQuest = NEU.quest, wasFrozen = NEU.juice.frozen, bumps = [];
  NEU.juice.frozen = () => false;   /* hit-stop runs on the clock, which stands still here */
  NEU.quest = { bump: (id, k) => bumps.push(id + ':' + k), mark() {} };
  NEU.backstage.open({ only: 3 }); NEU.backstage.auto(true);
  for (let i = 0; i < 1500 && NEU.backstage.state().score < 1; i++) NEU.kernel.scenes.backstage.step();
  for (let i = 0; i < 3; i++) NEU.kernel.scenes.backstage.step();
  ok('one door game won is one door counted', bumps.join() === 'a4_prizes:1', bumps.join());
  NEU.backstage.close(); NEU.quest = wasQuest; NEU.juice.frozen = wasFrozen;
}

console.log('\n2. woods crack');
NEU.engine.enter('a1_clearing', 'default');
b.pump(4);
const atCrack = walkTo(b, 13, 7);
ok('stepping the crack opens d0', atCrack.x === 13 && atCrack.y === 7 && NEU.plat.running() === true && NEU.dungeon.here() === 'd0');
const opened = opens.filter(id => id === 'd0').length;
press(b, 'Escape');
ok('escape closes the dungeon', NEU.plat.running() === false);
release();
holdKey('ArrowLeft', 2);
ok('a step still on the cell does not reopen it',
  cellOf(NEU).x === 13 && cellOf(NEU).y === 7 && NEU.plat.running() === false &&
  opens.filter(id => id === 'd0').length === opened);
release();
b.w.dispatchEvent(new b.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
let steps = 0;
while (cellOf(NEU).x > 12 && steps < 250 && !NEU.plat.running()) { b.pump(2); steps++; }
b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key: 'ArrowLeft', bubbles: true }));
ok('walking off the cell stays out of the dungeon',
  cellOf(NEU).x <= 12 && NEU.plat.running() === false &&
  opens.filter(id => id === 'd0').length === opened);
release();
b.w.dispatchEvent(new b.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
steps = 0;
while (!NEU.plat.running() && steps < 250) { b.pump(2); steps++; }
b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true }));
ok('stepping back onto the cell opens d0 again',
  NEU.plat.running() === true && NEU.dungeon.here() === 'd0' &&
  opens.filter(id => id === 'd0').length === opened + 1);
press(b, 'Escape');

console.log('\n3. figure, painting, cart, elevator, mountain');
release();
const fig = walkTo(b, 13, 6);   /* the figure is solid: talk from the cell south of it */
press(b, 'z');
b.pump(2);
ok('the figure is there and names the painting',
  fig.x === 13 && fig.y === 6 && said.some(s => s.indexOf('behind a painting') >= 0));
NEU.engine.leave();
ok('the engine is stopped before the dungeon route', NEU.engine.running === false);
NEU.plat.open('d0');
platTo(NEU.plat, 'painting');
NEU.plat.step(dt, 'melee');
ok('the painting opens the cart', NEU.save.flagged('painting_found') === true && NEU.cart.running === true && NEU.kernel.current() === 'cart');
const rideProof = NEU.cart.proof();
ok('the shipped ride is completable: both fork sides, the bell, a quick restart', rideProof.ok, rideProof.note);
NEU.cart.skip(158);
for (let i = 0; i < 100 && NEU.cart.running; i++) b.pump(10, 50);   /* the kernel drives it: juice freezes need the clock to move */
ok('the cart win opens the elevator', NEU.save.flagged('cart_done') === true && NEU.elevator.running === true);
let guard = 0;
NEU.elevator.step(0.05, '?');
while (NEU.mountain.here() !== 'm0' && guard < 400) { NEU.elevator.step(0.05); guard++; }
ok('the elevator opens the mountain', NEU.mountain.here() === 'm0' && NEU.save.flagged('elevator_out') === true);
for (const id of ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']) playMountain(NEU, id);
b.pump(4);
ok('the summit lands in the tavern with the engine running',
  NEU.save.flagged('mtn_summit') === true && NEU.engine.room === 'p1_tavern' && NEU.engine.running === true);

console.log('\n4. tavern exit and the garage');
walkTo(b, 11, 2);
hold(b, 'ArrowUp', 40);
ok('the tavern door returns to the physical woods and legacy clearing area',
  NEU.engine.room === 'a_woods' && NEU.engine.where().room === 'a1_clearing' && NEU.engine.running === true);
ok('the note earns dad_note', NEU.note.open() === true && NEU.save.flagged('dad_note') === true);
NEU.note.close();
ok('taking the photograph sets the flag', NEU.photo.take() === true && NEU.save.flagged('photo') === true && NEU.save.has('photo') === true);
NEU.photo.close();
NEU.engine.enter('d2_alley', 'garage');
b.pump(40);
release();
holdKey('ArrowUp', 80);
ok('the photograph opens the garage', NEU.engine.room === 's0_sand' && NEU.save.flagged('photo') === true);

console.log('\n4b. photo mode freeze + bounded look (P2-8)');
{
  b.w.eval(readSrc(path.join(ROOT, 'js/core/tphud.js'), 'utf8')); /* late: its own rAF loop must not compete with pumps above */
  release();
  const pAt = () => NEU.engine.api.player;
  NEU.plat.open('d0');
  const h0 = NEU.plat.hero().x, t0 = NEU.plat.time();
  ok('photo mode enters frozen on the kernel top', NEU.tphud.setUIHidden(true) === true && NEU.tphud.photoFrozen === true && NEU.kernel.current() === 'photoMode');
  b.pump(30);
  ok('plat sim frozen in photo mode', NEU.plat.time() === t0 && NEU.plat.hero().x === h0);
  NEU.tphud.pan(100000, 100000);
  const camA = NEU.plat.cam(), lv = NEU.plat.level0(), vw = NEU.plat.view();
  NEU.tphud.pan(100000, 100000);
  const camB = NEU.plat.cam();
  ok('plat look clamps at the level bound', camA.x === camB.x && camA.y === camB.y && camA.x <= Math.max(0, lv.w * 16 - vw.w) && camA.y <= Math.max(0, lv.h * 16 - vw.h));
  NEU.plat.close();
  NEU.tphud.setUIHidden(false);
  ok('exit pops the photo scene', NEU.tphud.photoFrozen === false && NEU.kernel.current() !== 'photoMode');
  const e0 = pAt();
  NEU.tphud.setUIHidden(true);
  b.w.dispatchEvent(new b.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  b.pump(30);
  ok('engine player frozen for look keys', pAt().x === e0.x && pAt().y === e0.y);
  const ec0 = NEU.engine.debug.cam;
  NEU.tphud.pan(100000, 100000); b.pump(2);
  const ecA = NEU.engine.debug.cam;
  NEU.tphud.pan(100000, 100000); b.pump(2);
  const ecB = NEU.engine.debug.cam;
  ok('engine look moved and clamps at the bound', (ecA.x !== ec0.x || ecA.y !== ec0.y) && ecA.x === ecB.x && ecA.y === ecB.y);
  for (let i = 0; i < 9; i++) NEU.tphud.zoomStep(1);
  ok('zoom clamps at max', NEU.tphud.photoLook.zoom === 2);
  NEU.tphud.setUIHidden(false);
  const e1 = pAt(); b.pump(2); const e2 = pAt();
  ok('resume carries no dt debt', Math.abs(e2.x - e1.x) < 20 && Math.abs(e2.y - e1.y) < 20);
  holdKey('ArrowRight', 6);
  ok('game moves again after photo exit', pAt().x !== e2.x || pAt().y !== e2.y);
}

console.log('\n5. post-tenna leave + reload stays playable');
{
  const MODULES_PAGE = [
    'core/motion.js', 'data/data.js', 'data/items.js', 'core/quest.js', 'core/save.js', 'core/keys.js',
    'core/juice.js', 'core/rand.js', 'core/kernel.js', 'core/danmaku.js', 'core/kit.js', 'data/sheets.js',
    'core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js', 'core/plat.js',
    'dungeon/map-data.js', 'act4/look-dungeon.js', 'act4/dungeon.js', 'game/sword.js', 'game/sans.js',
    'game/bullet.js', 'game/dark.js', 'act4/act4.js', 'act4/rooms-a.js', 'act4/rooms-d.js', 'act4/rooms-e.js',
    'act4/shop.js', 'act4/scal-attacks.js', 'act4/boss-scal.js', 'act4/scal-worm.js',
    'act4/scal-seekers.js', 'act4/rooms-g.js', 'act4/storm.js', 'act4/quiz.js', 'core/anim.js', 'act4/merchant-score.js', 'act4/rhythm-art.js', 'act4/rhythm.js', 'act4/craft.js',
    'act4/boss-polt.js', 'act4/crack.js', 'act4/inventory.js', 'game/deck.js', 'core/music.js',
    'core/perf.js', 'core/settings.js', 'core/dev.js'
  ];
  function bootPage(seed, url, pre) {
    const dom = new JSDOM(readSrc(path.join(ROOT, 'index.html'), 'utf8'), { pretendToBeVisual: true, runScripts: 'outside-only', url: url || 'https://www.neu.ac/' });
    const w = dom.window;
    if (pre) pre(w);
    if (seed) w.localStorage.setItem('neu.save.v1', seed);
    w.HTMLMediaElement.prototype.load = () => {};
    w.HTMLMediaElement.prototype.play = () => Promise.resolve();
    w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {}, removeEventListener() {} });
    w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
      get(_, k) { if (k === 'measureText') return () => ({ width: 10 });
        if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
        if (k === 'getImageData' || k === 'createImageData') return () => ({ data: new Uint8ClampedArray(4) });
        if (typeof k === 'string') return () => {}; return undefined; }, set() { return true; }
    });
    w.requestAnimationFrame = cb => w.setTimeout(() => cb(Date.now()), 16);
    w.Element.prototype.getBoundingClientRect = () => ({ left: 100, top: 100, right: 146, bottom: 146, width: 46, height: 46, x: 100, y: 100 });
    for (const f of MODULES_PAGE) w.eval(readSrc(path.join(ROOT, 'js', f), 'utf8'));
    const lines = [];
    w.NEU.talk = (text, who) => lines.push({ text, who });
    w.NEU.talk.close = () => {};
    if (w.NEU.act4 && w.NEU.act4.install) w.NEU.act4.install();
    return { w, NEU: w.NEU, doc: w.document, lines, close: () => dom.window.close() };
  }
  /* Post-Tenna save: docked, rank T reached, set smashed (tv_broken) and
     never clicked since; saved room inside Act IV. Leaving and reloading
     used to softlock: the rank-T TV click restores the set (tv_fixed),
     and the deck lock read tv_fixed alone, sealing the deck — the only
     route back into the Act IV rooms (woods tile -> act4.open). */
  const mk = bootPage();
  mk.NEU.save.wipe();
  ['sleep', 'console', 'docked'].forEach(id => mk.NEU.quest.mark(id));
  mk.NEU.save.flag('console_charge', 100);
  mk.NEU.save.flag('tv_breakable', 1);
  mk.NEU.save.flag('tv_broken', 1);
  mk.NEU.save.flag('rank:T', 1);
  mk.NEU.save.flag('quiz_rank', 'T');
  mk.NEU.save.data.room = 'a1_clearing';
  mk.NEU.save.data.spawn = 'default';
  const seed = mk.NEU.save.serialise();
  mk.close();

  const h = bootPage(seed), { NEU, doc } = h;
  ok('reload boots the broken set (tv_broken)', NEU.sans.tvBroken === true && NEU.save.flagged('tv_broken'));
  doc.getElementById('tv').click();
  ok('rank T, machine not used: the broken set leads backstage, or the potion strands you at home', NEU.engine.running === true && NEU.engine.where().room === 'g_hall' && NEU.save.flagged('tv_broken'), JSON.stringify(NEU.engine.where()));
  NEU.save.flag('vend_pick', 1);
  NEU.engine.enter('a1_clearing', 'default');
  NEU.engine.leave();
  doc.getElementById('tv').click();
  ok('rank-T TV click fixes the set', NEU.save.flagged('tv_fixed') && !NEU.save.flagged('tv_broken') && NEU.sans.tvBroken === false);
  const shelfOpen = NEU.deck.open({ shelf: true });
  ok('post-tenna reload: shelf deck stays open after the fix click', shelfOpen !== false && NEU.deck.running === true);
  if (NEU.deck.running) NEU.deck.close();
  ok('act4 resume lands back in the saved woods room',
    NEU.act4.open() === true && NEU.engine.running === true && NEU.engine.where().room === 'a1_clearing', JSON.stringify([NEU.save.data.room, NEU.engine.running, NEU.engine.where()]));
  NEU.engine.leave();
  NEU.save.flag('crack_armed', 1);   /* the soup-wake window now */
  ok('wake window still locks the deck', NEU.deck.open({ shelf: true }) === false && !NEU.deck.running);
  NEU.save.flag('tv_restored', 1);
  NEU.deck.open({ shelf: true });
  ok('tv_restored reopens the deck', NEU.deck.running === true);
  if (NEU.deck.running) NEU.deck.close();
  NEU.save.flag('must_leave', 1);
  NEU.save.flag('wake_yap', 0);
  NEU.save.flag('scal_spared', 1);
  h.lines.length = 0;
  NEU.engine.enter('e_home', 'bed');
  ok('wake yap reads scal_spared (let her live, no ashes)', h.lines.some(l => /let her live/.test(String(l.text))) && !h.lines.some(l => /took her ashes/.test(String(l.text))), JSON.stringify(h.lines.slice(0, 2)));
  h.lines.length = 0;
  NEU.save.flag('wake_yap', 0);
  NEU.save.flag('scal_spared', 0);
  NEU.save.flag('scal_dead', 1);
  NEU.engine.enter('e_home', 'bed');
  ok('wake yap on scal_dead keeps the ashes line', h.lines.some(l => /took her ashes/.test(String(l.text))), JSON.stringify(h.lines.slice(0, 2)));
  h.close();

  /* ?dev=<line> runs one console line after boot, on local origins only. */
  console.log('\n5b. ?dev= deep link');
  function devLink(url, line) {
    const spy = { enter: [], open: [], search: null };
    const q = [];
    const h = bootPage(null, url + (line === undefined ? '' : '?dev=' + line + '&x=1'), w => { w.NEU = { _q: q, onReady(fn) { q.push(fn); } }; });
    const N = h.NEU;
    N.engine.enter = (id, sp) => { spy.enter.push([id, sp]); spy.search = h.w.location.search; return true; };
    for (const m of ['cards', 'cart', 'mage', 'finale', 'photo', 'quiz', 'rhythm', 'elevator']) N[m] = { open: () => spy.open.push(m) };
    N.crack = { arm: () => spy.open.push('crack') };
    let threw = null;
    try { q.splice(0).forEach(f => f()); } catch (e) { threw = e; }
    return { spy, h, threw };
  }
  let r = devLink('http://192.168.1.5:3000/', 'tp%20e_home');
  ok('?dev=tp e_home enters e_home', r.spy.enter.length === 1 && r.spy.enter[0][0] === 'e_home', JSON.stringify(r.spy.enter));
  ok('the dev param is gone before run (no skip reload loop), other params stay', r.spy.search === '?x=1', r.spy.search);
  r.h.close();
  for (const m of ['cards', 'cart', 'mage', 'finale', 'photo', 'quiz', 'rhythm', 'crack']) {
    r = devLink('http://localhost:3000/', 'tp%20' + m);
    ok('?dev=tp ' + m + ' opens ' + m, r.spy.open.join() === m && r.spy.enter.length === 0, JSON.stringify(r.spy));
    r.h.close();
  }
  r = devLink('http://127.0.0.1:3000/', 'tp%20elevator');
  ok('?dev=tp elevator: h1_storm, then the elevator', r.spy.enter[0] && r.spy.enter[0][0] === 'h1_storm' && r.spy.open.join() === 'elevator', JSON.stringify(r.spy));
  r.h.close();
  r = devLink('http://10.0.0.7/', 'skip%20x');
  ok('?dev=skip x clears the param, no throw', !r.threw && r.h.w.location.search === '?x=1', String(r.threw));
  r.h.close();
  for (const u of ['http://localhost/', 'http://127.0.0.1/', 'http://10.1.2.3/', 'http://172.16.0.1/', 'http://172.31.9.9/', 'http://192.168.0.9/']) {
    r = devLink(u, 'tp%20e_home');
    ok(u + ' is local: link runs', r.spy.enter.length === 1);
    r.h.close();
  }
  for (const u of ['https://www.neu.ac/', 'http://172.32.0.1/', 'http://172.15.0.1/', 'http://11.0.0.1/', 'http://192.169.0.1/', 'http://10.evil.com/']) {
    r = devLink(u, 'tp%20e_home');
    ok(u + ' is not local: link ignored', r.spy.enter.length === 0);
    r.h.close();
  }
  for (const line of ['', 'nope', 'tp%20nowhere']) {
    r = devLink('http://localhost/', line);
    ok('?dev=' + line + ' throws nothing', !r.threw, String(r.threw));
    r.h.close();
  }
}

/* P2-4: kernel fixed-step accumulator + interpolation alpha; cart migrated. */
{
  const kb = boot(), K = kb.NEU.kernel;
  ok('kernel exposes STEP + stepper factory', K.STEP === 1 / 60 && typeof K.createStepper === 'function' && K.lerp(0, 10, 0.25) === 2.5);
  const stp = K.createStepper();
  let c = 0; const inc = () => c++;
  stp.advance(8, inc);
  ok('stepper: sub-step frame runs 0 steps, alpha ~0.48', c === 0 && stp.alpha > 0.4 && stp.alpha < 0.55, 'c=' + c + ' alpha=' + stp.alpha);
  stp.advance(9, inc);
  ok('stepper: crossing STEP runs exactly 1 step', c === 1, 'c=' + c);
  stp.advance(100, inc);
  ok('stepper: irregular 100ms frame runs 6 steps', c === 7, 'c=' + c);
  stp.advance(5000, inc);   /* clamped to 250ms, capped at 8 steps/advance */
  ok('stepper: huge dt clamped to maxDt and maxSteps', c === 15 && stp.steps === 15, 'c=' + c + ' steps=' + stp.steps);
  ok('stepper: alpha stays in [0,1] and mirrors to kernel.alpha', stp.alpha <= 1 && K.alpha === stp.alpha, 'alpha=' + stp.alpha + ' kernel=' + K.alpha);
  stp.reset();
  ok('stepper: reset clears acc and alpha', stp.acc === 0 && stp.alpha === 0);
  let fs = 0, fr = 0, lastAlpha = -1;
  K.register('p24probe', { fixed: true, running: () => true, step: () => fs++, render: (a) => { fr++; lastAlpha = a; } });
  K.push('p24probe');
  kb.pump(40);
  ok('kernel loop drives fixed scene via accumulator + render(alpha)', fs > 0 && fr > 0 && lastAlpha >= 0 && lastAlpha <= 1, 'steps=' + fs + ' renders=' + fr);
  K.pop(); K.unregister('p24probe');
  const cartScene = K.scenes.cart;
  ok('cart registered as kernel fixed scene', !!(cartScene && cartScene.fixed && typeof cartScene.step === 'function' && cartScene.stepper));
  kb.NEU.cart.open();
  const f0 = kb.NEU.cart.state.frames;
  cartScene.tick(8);
  ok('cart tick: sub-step dt does not advance the sim', kb.NEU.cart.state.frames === f0);
  cartScene.tick(50);
  ok('cart tick: 50ms advances exactly 3 fixed steps', kb.NEU.cart.state.frames === f0 + 3, 'frames=' + kb.NEU.cart.state.frames);
  cartScene.tick(5000);
  ok('cart tick: huge dt capped at 8 steps by stepper', kb.NEU.cart.state.frames === f0 + 11, 'frames=' + kb.NEU.cart.state.frames);
  kb.NEU.cart.close();
}

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
