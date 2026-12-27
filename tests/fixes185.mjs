import { installGfxStub } from './lib/gfx-stub.mjs';
/* fixes185.mjs: final-finish batch 1 and 3, the Calamitas bar review.
   Run: node tests/fixes185.mjs

   Behavioural, jsdom. Boots the real modules and drives the fight:
   1. (the telegraph rubric over every attack lives in fixes186.)
   2. The review upgrades, read off a recording context: laser and rend
      telegraphs draw the real hurt band under a 3 px core; spiral and
      arc attacks show their arms; bomb drops, portals and the shadow
      demon's arrival show a filled ring; pillars and bolts read.
   3. Her sheets start loading at open(), so the first frames are not a
      magenta box.
   4. Batch 3 verified in the running fight: Esc menu arrows, 783 HP,
      heal 30 s, admin god / dmgMul / skip, combos in the pools, melee
      and fireball damage, rebound keys, save round-trip (sans, console,
      broken hero key), the 65 % zoom scale (the summoning hall is fixes48's). */
import { readSrc, srcExists } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedRandom } from './lib/seed.mjs';
import { makeClock } from './lib/vclock.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const HTML = readSrc(path.join(ROOT, 'index.html'), 'utf8');
const MODULES = [
  'core/quest.js', 'core/save.js', 'core/keys.js', 'core/juice.js', 'core/perf.js', 'core/danmaku.js',
  'data/sheets.js', 'core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js',
  'act4/act4.js', 'core/rand.js', 'act4/scal-attacks.js', 'act4/boss-scal.js', 'act4/scal-worm.js',
  'act4/scal-seekers.js', 'core/settings.js', 'core/keys.js'
];
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
/* virtual clock (lib/vclock.mjs) of the window booted last: a wait runs that window's timers only,
   so the fights left open by earlier sections no longer loop beside it and starve its polls */
let CLK;
function boot(store, url, modules) {
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: url || 'https://www.neu.ac/', runScripts: 'outside-only' });
  const w = dom.window;
  w.document.querySelectorAll('noscript').forEach(n => n.remove());
  CLK = makeClock(w, { warp: 0.05, frameMs: 1 });   // rAF was warped too: 16 * 0.05 -> 1 ms
  w.__io = []; w.IntersectionObserver = class { constructor(cb) { this.cb = cb; w.__io.push(this); } observe() {} disconnect() {} };
  w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  w.AudioContext = class {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; }
    resume() {}
    createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, detune: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} }, connect() {} }; }
    createBufferSource() { return { buffer: null, connect() {}, start() {}, stop() {} }; }
    createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; }
    createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
  };
  w.webkitAudioContext = w.AudioContext;
  w.HTMLMediaElement.prototype.play = () => Promise.resolve();
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
    get(_, k) {
      if (k === 'canvas') return {};
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop: () => {} });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (typeof k === 'string') return () => {};
      return undefined;
    }, set() { return true; }
  });
  w.scrollTo = () => {};
  w.Element.prototype.getBoundingClientRect = () =>
    ({ left: 100, top: 100, right: 146, bottom: 146, width: 46, height: 46, x: 100, y: 100 });
  seedRandom(w, 185);
  if (store) for (const k of Object.keys(store)) w.localStorage.setItem(k, store[k]);
  installGfxStub(w);
  for (const f of (modules || MODULES)) {
    const p = path.join(ROOT, 'js', f);
    if (!srcExists(p)) { console.log('  !! missing ' + f); continue; }
    try { w.eval(readSrc(p, 'utf8')); }
    catch (e) { console.log('  !! ' + f + ': ' + e.message); }
  }
  w.NEU.__w = w;
  return w.NEU;
}


/* ArenaShrinkFlameWalls: no telegraphs, spec 3B. The summons and the transition are invulnerable set pieces with their own checks (fixes45/47/51).
   ShadowDemon_ReleaseExplodingShadowBlasts: each flame is itself the telegraph, a visible 32 f flight to its ringed burst point. */
function fresh(store) {
  const NEU = boot(store);
  NEU.scal.invincible(true);
  NEU.scal.open();
  NEU.scal.simulate(3.0);
  return NEU;
}
/* a recording 2d context: every stroke() and fillRect() with the width / colour in force */
function rec(NEU, A) {
  const lanes = [], rays = [], bolts = [], cuts = [], pillars = [];
  const sc = {
    marks: {
      lane(x0, y0, x1, y1, half, k, safe) { lanes.push({ x0, y0, x1, y1, half, k, safe }); },
      ring() {}, rect() {}, fan() {}, curve() {}, scar() {}, seal() {}, eye() {}, bone() {}, ledge() {}, blue() {}
    },
    beams: {
      ray(x0, y0, x1, y1, half, o) { rays.push({ x0, y0, x1, y1, half, o }); },
      giant() {},
      pillar(x, y0, y1, half, k, fade) { pillars.push({ x, y0, y1, half, k, fade }); },
      bolt(segs, half, fade) { bolts.push({ segs, half, fade }); },
      cut(x0, y0, x1, y1, half, k) { cuts.push({ x0, y0, x1, y1, half, k }); },
      lava() {}, ceiling() {}, veil() {}
    }
  };
  A.drawPixi(sc);
  return { lanes, rays, bolts, cuts, pillars };
}

console.log('\n2. the review upgrades, read off a recording context');
{
  const NEU = fresh(), S = NEU.scal, A = NEU.scalAtk;
  const to = (name, L, frames) => { S.open(); S.simulate(3.0); S.force(name); A.setLevel(L); S.force(name); S.simulate(frames / 60); };
  let r;
  /* EyeLockBeams: the lock line has half-width 7 matching laserHit (< 7) */
  to('EyeLockBeams', 2, 28); r = rec(NEU, A);
  ok('eye lock: the hurt band is outlined (half === 7) before the beam fires',
     A.lasers().some(l => A.frame() < l.at) && r.lanes.some(l => l.half === 7) && r.rays.length === 0);
  /* CalamitousRend: half-width 12 matching hurtCheck (< 12) */
  to('CalamitousRend', 2, 16); r = rec(NEU, A);
  ok('rend: telegraph outlines its hurt band (half === 12)',
     A.rend().some(x => x.phase === 'tele') && r.lanes.some(l => l.half === 12) && r.cuts.length === 0);
  /* BrimstoneLightning: hurtCheck uses segDist < 7; assert telegraph matches half === 7 */
  to('BrimstoneLightning', 2, 20); r = rec(NEU, A);
  ok('lightning: its telegraph rays match hurt half-width 7 (' + A.bolts().length + ' bolts, got half=' + (r.lanes[0] ? r.lanes[0].half : 'none') + ')',
     A.bolts().some(b => A.frame() < b.at) && r.lanes.some(l => l.half === 7) && r.bolts.length === 0);
  /* ConvergingSkulls: arm spokes and the first cyan gap at f 0 */
  to('ConvergingSkulls', 2, 3);
  let w = A.debug.warns;
  ok('converging skulls: three arm spokes and a safe gap sector shown up front',
     w.filter(x => x.a !== undefined && x.len === 330).length === 3 && w.some(x => x.kind === 'fan' && x.safe));
  to('ConvergingSkulls', 0, 3); w = A.debug.warns;
  ok('converging skulls at phase 0: two arm spokes', w.filter(x => x.a !== undefined && x.len === 330).length === 2);
  /* ArcingEyeStarbursts: ring + four arc headings per eye */
  to('ArcingEyeStarbursts', 2, 33); w = A.debug.warns;
  ok('arcing eyes: a filled ring and four arc headings for the first eye',
     w.filter(x => x.r === 34 && x.rFill).length === 1 && w.filter(x => x.a !== undefined && x.len > 100).length === 4);
  /* DarkMagicBombWalls: a filled ring where each bomb will drop */
  to('DarkMagicBombWalls', 1, 150); w = A.debug.warns;
  ok('bomb walls: every bomb drop has a filled ring (' + A.teles().length + ' lines, ' + w.filter(x => x.rFill && x.r === 30).length + ' rings)',
     A.teles().length > 0 && w.filter(x => x.rFill && x.r === 30).length > 0);
  /* PortalLaserbeams: portal ring is twice the portal, filled */
  to('PortalLaserbeams', 2, 1);
  let seen = false;
  for (let i = 0; i < 400 && !seen; i++) { S.simulate(1 / 60); seen = A.debug.warns.some(x => x.rFill && x.r > 1 && x.w === 3); }
  ok('portal beams: the portal ring is filled (a disc, not a hairline circle)', seen);
  /* SummonShadowDemon: the arrival ring */
  to('SummonShadowDemon', 1, 150); w = A.debug.warns;
  ok('shadow demon: the arrival ring is 96 px and filled', w.some(x => x.r === 96 && x.rFill));
  /* FlamePillars: the strip telegraph uses b.w matching boneHit */
  to('FlamePillars', 4, 10); r = rec(NEU, A);
  const pendingBone = A.bones().find(b => A.frame() < b.at);
  ok('pillars: the strip telegraph matches b.w before rising',
     !!pendingBone && r.lanes.some(l => l.half === pendingBone.w) && r.pillars.length === 0);
}

console.log('\n3. her sheets start loading when the fight opens');
{
  const NEU = boot(), asked = [];
  const orig = NEU.sheetReady;
  NEU.sheetReady = function (sh) { asked.push(sh && sh.src); return orig(sh); };
  NEU.scal.open();
  const want = k => asked.indexOf(NEU.sheets[k].src) >= 0;
  ok('open() asks for scal, scalHood, scalShield, the darts and the worm', ['scal', 'scalHood', 'scalShield', 'dart', 'hellblast', 'sepulBody', 'soulSeeker'].every(want));
}

const press = (w, k, type, o) => w.dispatchEvent(new w.KeyboardEvent(type || 'keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));

console.log('\n4a. the Esc menu is arrow-navigable and pauses the fight');
{
  const NEU = fresh(), w = NEU.__w, doc = w.document, S = NEU.scal;
  const ce = () => doc.getElementById('confirmExit');
  const sel = () => { const b = ce() && ce().querySelector('[aria-pressed="true"]'); return b ? b.getAttribute('data-ans') : ''; };
  press(w, 'Escape');
  ok('Esc opens the leave menu, default NO, fight frozen', !!ce() && sel() === 'no' && NEU.juice.frozen());
  press(w, 'ArrowLeft');
  ok('ArrowLeft moves the soul to YES', sel() === 'yes' && !!ce().querySelector('[data-soul="yes"]:not([hidden])'));
  press(w, 'ArrowRight');
  ok('ArrowRight moves it back to NO', sel() === 'no');
  press(w, 'ArrowDown'); press(w, 'ArrowUp');
  ok('Down and Up navigate too', sel() === 'yes');
  press(w, 'x');
  ok('X closes the menu and the fight runs on', !ce() && S.active && !NEU.juice.frozen());
  press(w, 'Escape'); press(w, 'z');
  ok('Z on the default NO resumes', !ce() && S.active);
  press(w, 'Escape'); press(w, 'ArrowLeft'); press(w, 'z');
  ok('Z on YES leaves the fight', !S.active);
}

console.log('\n4b. HP, heal cooldown, TP, admin cheats');
{
  const NEU = fresh(), w = NEU.__w, S = NEU.scal;
  ok('boss HP is 783', S.bossMax() === 783 && S.hp === 783);
  S.setHp(5);
  press(w, 'c');
  ok('C opens the strip', S.stripOpen === true);
  press(w, 'z');
  ok('HEAL gives +1 HP and starts a 30 s cooldown', S.soulHP === 6 && Math.abs(S.healCd - 30) < 1e-6);
  press(w, 'c'); press(w, 'z');
  ok('HEAL is refused while it cools down', S.soulHP === 6);
  press(w, 'x');
  S.setTp(40);
  ok('TP meter reads what was set (0..1)', Math.abs(S.tp - 0.4) < 1e-9);
  S.simulate(31);
  ok('HEAL is ready after 30 s of fight time', S.healCd === 0);
  /* admin: dmgMul, god, startFrac, all through NEU.cheat as dev.js sets it */
  S.arm(S.px, S.py, S.bx, S.by);
  const h0 = S.hp; S.hurtBoss(10); const d1 = h0 - S.hp;
  NEU.cheat = { god: false, dmgMul: 5, startFrac: 0 };
  const h1 = S.hp; S.hurtBoss(10); const d5 = h1 - S.hp;
  ok('dmgMul multiplies damage (' + d1 + ' -> ' + d5 + ')', d1 > 0 && Math.abs(d5 - 5 * d1) < 1e-6);
  S.invincible(false);
  NEU.cheat = { god: true, dmgMul: 1, startFrac: 0 };
  S.setHp(8); S.shotAt(S.px, S.py, 8); S.simulate(0.2);
  ok('god: a bullet on the soul does nothing', S.soulHP === 8);
  NEU.cheat = { god: false, dmgMul: 1, startFrac: 0 };
  S.shotAt(S.px, S.py, 8); S.simulate(0.2);
  ok('without god the same bullet hurts', S.soulHP < 8);
  NEU.cheat = { god: false, dmgMul: 1, startFrac: 0.3 };
  S.open();
  ok('skip: startFrac starts the boss at that share of HP, once', Math.abs(S.hp - 783 * 0.3) < 1 && NEU.cheat.startFrac === 0);
  S.open();
  ok('the next fight starts full again', S.hp === 783);
}

console.log('\n4c. bigger pools with combos, no pool entry without a body');
{
  const NEU = fresh(), A = NEU.scalAtk, names = A.names();
  ok('pool sizes grew (' + A.pools.map(p => p.length).join('/') + ')', A.pools[0].length >= 12 && A.pools[1].length >= 23 && A.pools[2].length >= 28);
  ok('every phase has a combo attack', ['ComboSkullRain', 'ComboEyeHex', 'ComboLaserHell'].every((c, i) => A.pools[Math.min(i, 2)].indexOf(c) >= 0 || A.pools[2].indexOf(c) >= 0));
  ok('every pooled attack has a body', [].concat.apply([], A.pools).every(n => names.indexOf(n) >= 0));
  ok('blue-soul attacks are in the pools (GravityOfRuin, GravityBoneRush)', A.pools[1].indexOf('GravityOfRuin') >= 0 && A.pools[1].indexOf('GravityBoneRush') >= 0);
}

console.log('\n4d. melee and fireball do distinct damage, with a visible swing');
{
  const NEU = fresh(), w = NEU.__w, S = NEU.scal;
  S.arm(S.px, S.py, S.px, S.py - 24);
  press(w, 'z'); S.simulate(0.05); press(w, 'z', 'keyup');
  ok('a Z tap swings the blade (arc on screen)', S.swings.length > 0);
  S.simulate(1);
  S.arm(S.px, S.py, S.px, S.py - 150);
  press(w, 'z'); S.simulate(0.7); press(w, 'z', 'keyup');
  const seen = {};
  for (let i = 0; i < 90; i++) { S.simulate(1 / 60); for (const x of S.myShots) seen[x.kind] = x.dmg; }
  ok('a held Z throws a fireball (4) that bursts into minis (1): ' + JSON.stringify(seen), seen.fireball === 4 && seen.mini === 1);
}

console.log('\n4e. every fight key goes through the rebinding table');
{
  const NEU = fresh(), S = NEU.scal, doc = NEU.__w.document;
  NEU.keys.set('z', 'k'); NEU.keys.set('x', 'l'); NEU.keys.set('c', 'v');
  ok('K now reaches the fight as Z, L as X, V as C',
     NEU.keys.route('k').to === 'z' && NEU.keys.route('l').to === 'x' && NEU.keys.route('v').to === 'c');
  ok('the old Z is swallowed, so it does nothing', NEU.keys.route('z').swallow === true);
  S.open();
  const hint = doc.querySelector('#bh .bh__keys').innerHTML;
  ok('the fight hint names the new keys (' + hint.replace(/&middot;/g, '|').slice(0, 80) + ')', /\bk slash/.test(hint) && /\bl dash/.test(hint) && /\bv menu/.test(hint));
  NEU.keys.reset();
}

console.log('\n4e3. keybind rows always labelled; Tab free only in landing scroll mode');
{
  const NEU = boot({}), w = NEU.__w, doc = w.document;
  const rows = NEU.keys.rows();
  ok('every keybind row is labelled by function on a fresh save (no ???)',
     rows.every(r => r.label && r.label !== '???'));
  const byDef = {};
  rows.forEach(r => { if (r.def) byDef[r.def] = r.label; });
  ok('focus / fight menu / reset room / items rows name their verb',
     byDef.Shift === 'focus · sprint (walk)' && byDef.c === 'fight menu' && byDef.r === 'reset / respawn' && byDef.i === 'items' && byDef.v === 'slow walk toggle');
  ok('the answer row names its verb', rows.some(r => r.fixed && r.label === 'answer'));

  const tabPrevented = (win) => {
    const ev = new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    win.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  doc.body.classList.remove('is-playing');
  ok('Tab keeps native focus movement in landing scroll mode (panel closed)', tabPrevented(w) === false);
  doc.body.classList.add('is-playing');
  ok('Tab is swallowed while playing', tabPrevented(w) === true);
  doc.body.classList.remove('is-playing');
  NEU.quest.open();
  ok('Tab is swallowed while the objectives panel is open', tabPrevented(w) === true);
  NEU.quest.hide();
  ok('Tab is free again once the panel closes', tabPrevented(w) === false);

  const F = fresh();
  ok('Tab is swallowed mid-fight', tabPrevented(F.__w) === true);
}

console.log('\n4e4. keys debugger emit (stub NEU.debugger.log)');
{
  const NEU = boot({}), w = NEU.__w, doc = w.document;
  const seen = [];
  NEU.debugger = { log: (k, m) => seen.push(k + ':' + m) };
  const has = s => seen.some(x => x === s);
  press(w, 'a');
  ok('debugger: first keyboard source logged', has('input:source none -> keyboard'), seen);
  const pev = new w.Event('pointerdown', { bubbles: true });
  Object.defineProperty(pev, 'pointerType', { value: 'touch' });
  w.dispatchEvent(pev);
  ok('debugger: touch glyph source switch logged', has('input:source keyboard -> touch'), seen);
  const gev = new w.Event('gamepadconnected'); gev.gamepad = { id: 'Test Pad' };
  w.dispatchEvent(gev);
  ok('debugger: gamepad connect + source logged',
     has('input:gamepad connected Test Pad') && has('input:source touch -> gamepad'), seen);
  const dev = new w.Event('gamepaddisconnected'); dev.gamepad = { id: 'Test Pad' };
  w.dispatchEvent(dev);
  ok('debugger: gamepad disconnect logged', has('input:gamepad disconnected Test Pad'), seen);
  seen.length = 0;
  doc.body.classList.remove('is-playing');
  press(w, 'Tab');
  const tabs1 = seen.filter(x => x.indexOf('tab free') >= 0).length;
  press(w, 'Tab');
  const tabs2 = seen.filter(x => x.indexOf('tab free') >= 0).length;
  ok('debugger: Tab free logged once per ctx (throttled), landing',
     tabs1 >= 1 && tabs2 === tabs1 && seen.some(x => /tab free.*ctx=landing/.test(x)), seen);
  seen.length = 0;
  const inp = doc.createElement('input'); doc.body.appendChild(inp);
  inp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  ok('debugger: Tab in a text field is not logged', !seen.some(x => x.indexOf('tab free') >= 0), seen);
  let got = 'unset';
  NEU.keys.capture(k => { got = k; });
  ok('debugger: capture start logged', has('input:capture start'), seen);
  press(w, 'Escape');
  ok('debugger: capture Escape logs cancel, cb gets null', got === null && has('input:capture cancel'), seen);
  NEU.keys.capture(k => { got = k; if (k) NEU.keys.set('z', k); });
  press(w, 'k');
  ok('debugger: capture accept + rebind result logged',
     got === 'k' && has('input:capture accepted') && has('input:rebind z -> k'), seen);
  seen.length = 0;
  const bad = NEU.keys.set('x', 'Escape');
  ok('debugger: reserved rebind rejected logged', !bad.ok && has('input:rebind x rejected reserved'), seen);
  NEU.keys.reset();
  ok('debugger: rebind reset logged', has('input:rebind reset'), seen);
}

console.log('\n4e2. her body stays framed, and seekers wear no circles');
{
  const NEU = fresh(), S = NEU.scal, b = S.box;
  S.arm(b.x + b.w / 2, b.y + b.h - 60, b.x - 500, b.y - 500);
  ok('past the top-left wall her centre clamps inside her drawn body (60x62 + breathing room)', S.bx >= b.x + 60 && S.by >= b.y + 62);
  S.arm(b.x + b.w / 2, b.y + b.h - 60, b.x + b.w + 500, b.y + b.h + 500);
  ok('past the bottom-right wall it clamps too', S.bx <= b.x + b.w - 60 && S.by <= b.y + b.h - 62);
  S.open();
  ok('the intro rest is inside the frame, not above it', S.by >= b.y + 62 && S.bx >= b.x + 60 && S.bx <= b.x + b.w - 60);
  NEU.scalSeekers.init({ AX: b.x, AY: b.y, AW: b.w, AH: b.h, target: () => ({ x: S.bx, y: S.by }) });
  NEU.scalSeekers.spawn();
  ok('seeker spawn leaves no warn ring on any slot', (NEU.scalAtk.warns || []).length === 0);
  const skSrc = fs.readFileSync(path.join(ROOT, 'js/act4/scal-seekers.ts'), 'utf8');
  ok('no rim circle is drawn around a seeker', skSrc.indexOf('rim.circle') < 0 && skSrc.indexOf('#FF8AA0') < 0);
}

console.log('\n4f. progress survives a reload: sans, console, broken hero key');
{
  const A = fresh(), wa = A.__w;
  A.quest.mark('sans'); A.quest.mark('break'); A.quest.mark('console');
  A.save.flag('console_charge', 100);
  A.save.flush();
  const store = {};
  for (let i = 0; i < wa.localStorage.length; i++) { const k = wa.localStorage.key(i); store[k] = wa.localStorage.getItem(k); }
  const B = boot(store);
  ok('the save reached storage (' + Object.keys(store).length + ' keys)', Object.keys(store).length > 0);
  ok('after a reload the sword, the key and the console steps are still done',
     B.quest.has('sans') && B.quest.has('break') && B.quest.has('console'));
  ok('the console charge is still 100', B.save.flag('console_charge') === 100);
}

console.log('\n4g. the combat view fills a zoomed-out (65 %) window');
{
  const NEU = fresh(), S = NEU.scal;
  ok('1969 x 1231 css px (65 % zoom) scales the fight to a whole 1x device px (P1-22 integer)', S.scaleFor(1969, 1231, 1) === 1);
  ok('a phone and a laptop keep 1x', S.scaleFor(390, 844, 1) === 1 && S.scaleFor(1280, 720, 1) === 1);
}

console.log('\n4h. original checklist: 360 lightning keeps a gap, the snake circles the soul, brothers have 90 HP');
{
  const NEU = fresh(), S = NEU.scal, A = NEU.scalAtk;
  const gapOf = n => {
    const a = A.bolts().map(b => ((b.a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).sort((x, y) => x - y);
    let m = 0;
    for (let i = 0; i < a.length; i++) m = Math.max(m, (i ? a[i] - a[i - 1] : a[0] + 2 * Math.PI - a[a.length - 1]));
    return { n: a.length, gap: m, slot: 2 * Math.PI / n };
  };
  S.force('BrimstoneLightning'); A.setLevel(2); S.force('BrimstoneLightning');
  S.simulate(2 / 60);
  let g = gapOf(16);
  /* 16 less the two of the gap; the fork on the soul is left out when the soul already stands in the gap */
  ok('wave 1: the ring has an open gap of at least 1.5 slots (' + g.n + ' bolts, gap ' + g.gap.toFixed(2) + ' rad)', g.n >= 14 && g.gap >= 1.5 * g.slot);
  S.simulate(1.6);
  g = gapOf(22);
  ok('wave 2: still a gap (' + g.n + ' bolts, gap ' + g.gap.toFixed(2) + ' rad)', g.n >= 20 && g.gap >= 1.5 * g.slot);
  /* the snake */
  S.open(); S.simulate(3.0);
  S.force('SummonSepulcher');
  let moved = 0, prev = null, chase = 0;
  for (let i = 0; i < 2400 && S.running; i++) {
    S.simulate(1 / 60);
    if (S.wormAct !== 'chase' || !S.wormPos) { prev = null; continue; }
    chase++;
    const an = Math.atan2(S.wormPos.y - S.py, S.wormPos.x - S.px);
    if (prev !== null) { let d = an - prev; d = Math.atan2(Math.sin(d), Math.cos(d)); moved += Math.abs(d); }
    prev = an;
  }
  ok('the worm circles the soul while it chases (' + chase + ' chase frames, ' + moved.toFixed(1) + ' rad swept)', chase > 60 && moved > 1);
  /* brothers */
  S.open(); S.simulate(3.0);
  S.force('SummonBrothers');
  for (let i = 0; i < 1500 && S.bros < 2 && S.running; i++) S.simulate(1 / 60);
  ok('the brothers arrive with 90 HP each (' + S.broHp.join('/') + ')', S.bros === 2 && S.broHp.every(h => h === 90));
}

console.log('\n2b. DarknessLightSlashes: the lane band is as wide as what hurts');
{
  const NEU = fresh(), S = NEU.scal, A = NEU.scalAtk;
  S.force('DarknessLightSlashes'); A.setLevel(2); S.force('DarknessLightSlashes');
  S.simulate(62 / 60);
  const lanes = A.debug.warns.filter(w => w.bw !== undefined);
  ok('the first volley shows its lanes (' + lanes.length + ', some fall outside the box) with an 8 px half-band', lanes.length >= 1 && lanes.every(w => w.bw === 8));
  let max = 0;
  for (let i = 0; i < 120; i++) { S.simulate(1 / 60); for (const l of A.lasers()) if (A.frame() >= l.at) max = Math.max(max, 1); }
  ok('the light bands do fire after the warning', max === 1);
}

console.log('\n3. win card: soul + CONTINUE, Z/Esc close');
{
  const NEU = fresh(), S = NEU.scal, w = NEU.__w;
  const sleep = ms => CLK.advance(ms);
  const key = k => w.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  async function toCard() {
    S.win();
    for (let i = 0; i < 500 && w.document.getElementById('bhMsg').hidden; i++) await sleep(20);
  }
  await toCard();
  const html = w.document.getElementById('bhMsg').innerHTML;
  ok('win card shows the soul and CONTINUE', /bh__soul/.test(html) && html.includes('CONTINUE') && /to continue/.test(html), html);
  key('z');
  ok('Z takes CONTINUE and closes the fight', !S.active && NEU.activeMinigame === null);
  S.open(); S.simulate(0.5);
  await toCard();
  key('Escape');
  ok('Esc still closes the win card', !S.active && NEU.activeMinigame === null);
}

console.log('\n3b. P2-1 MERCY: MAX TP + vulnerable spares her (scal_spared only), kill path intact');
{
  const NEU = fresh(), w = NEU.__w, S = NEU.scal;
  const save = NEU.save;
  const sleep = ms => CLK.advance(ms);
  const key = k => w.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const toMercy = () => { key('c'); for (let i = 0; i < 4; i++) key('ArrowDown'); };
  S.arm(S.px, S.py, S.bx, S.by);
  S.setTp(50);
  toMercy();
  ok('strip selection reaches MERCY (5th row)', S.stripSel === 4);
  key('z');
  ok('MERCY at 50% TP is refused (fight runs on)', !save.flagged('scal_spared') && S.active && S.mode === 'fight');
  key('x');
  S.arm(S.px, S.py, S.bx, S.by);
  S.setTp(100);
  S.setInvuln(true);
  toMercy();
  key('z');
  ok('MERCY while she is invulnerable is refused', !save.flagged('scal_spared') && S.mode === 'fight');
  S.setInvuln(false);
  key('z');   /* strip stays open after a refusal */
  ok('MERCY at MAX TP on vulnerable Scal spares her', save.flagged('scal_spared') === true && S.mode === 'won' && S.spared === true);
  ok('spare stamps neither scal_dead nor ashes', !save.flagged('scal_dead') && !save.has('ashes'));
  ok('spare marks a4_scal but not a4_ashes', NEU.quest.has('a4_scal') && !NEU.quest.has('a4_ashes'));
  for (let i = 0; i < 500 && w.document.getElementById('bhMsg').hidden; i++) await sleep(20);
  const html = w.document.getElementById('bhMsg').innerHTML;
  ok('spare card differs from kill card (no handful of ash)', /did not/.test(html) && !html.includes('handful of ash') && html.includes('CONTINUE'), html);
  key('z');
  ok('Z closes the spare card', !S.active && NEU.activeMinigame === null);
  const K = fresh(), KS = K.scal;
  KS.win();
  ok('kill still stamps scal_dead + ashes, no scal_spared', K.save.flagged('scal_dead') === true && K.save.has('ashes') && !K.save.flagged('scal_spared'));
  ok('the kill leaves a4_ashes open: the bowl closes it', !K.quest.has('a4_ashes'));
}

console.log('\n4i. corrupt, future and pre-v4 saves: migrate without crashing, quarantine without stripping');
{
  const J = o => JSON.stringify(o);
  const KEY = 'neu.save.v1', BAK = 'neu.save.bak', BAD = 'neu.save.bad';
  const base4 = (over = {}) => Object.assign({ v: 4, act: 3, room: 'e_home', spawn: 'bed', flags: {}, items: [], coins: 0, counts: {}, equip: { melee: 'blade', ranged: 'soulfire', spell1: 'brimstone', spell2: 'soulshield' }, quest: { done: {}, counts: {} }, quiz: null, best: {}, stamp: 1000 }, over);
  const A = boot({ [KEY]: J({ v: 3, room: 'e6_room', items: {}, flags: {}, coins: 9 }) });
  ok('a v3 save with non-array items still migrates to e_home (boot did not throw mid-migrate)', A.save.data.room === 'e_home' && A.save.data.v === 4 && A.save.coins() === 9);
  const F = boot({ [KEY]: J(base4({ v: 99, coins: 42, future_new_field: { x: 1 } })) });
  ok('a newer-version save is quarantined whole, not loaded with future fields stripped', F.save.data.v === 4 && F.save.coins() === 0 && (F.__w.localStorage.getItem(BAD) || '').includes('"v":99'));
  const C = boot({ [KEY]: '{broken', [BAK]: J({ v: 3, room: 'e6_room', items: {}, flags: {}, coins: 66 }) });
  ok('a corrupt main file falls back to a backup that itself needs migrating', C.save.coins() === 66 && C.save.data.room === 'e_home');
  const I = boot({});
  let res = null, threw = false;
  try { res = I.save.importJSON(J({ v: 3, room: 'e6_room', items: {}, flags: {} })); } catch (e) { threw = true; }
  ok('importing a v3 save with non-array items does not throw (the menu caller has no try/catch)', !threw && !!(res && res.ok));
  const D = boot({ [KEY]: J(base4({ coins: 55 })) });
  const out = D.save.deserialise('[]');
  ok('deserialise rejects garbage instead of wiping the live save', out === null && D.save.coins() === 55);
  const S = boot({ [KEY]: '{"v":4,"room":"e_home","flags":{},"items":[],"coins":1,"counts":{},"equip":{},"quest":{"done":{},"counts":{}},"quiz":null,"best":{},"stamp":1e999}' });
  let st = null; try { st = JSON.parse(S.__w.localStorage.getItem(KEY)).stamp; } catch (e) {}
  ok('an infinite stamp normalises finite instead of persisting as null', typeof st === 'number' && isFinite(st));
  const N = boot({ [KEY]: J(base4({ flags: { bossIndicators: 0, opt_hints: 0 } })) });
  N.save.newGame();
  ok('new game keeps the bossIndicators option beside the opt_ ones', N.save.data.flags.bossIndicators === 0 && N.save.data.flags.opt_hints === 0);
  const W = boot({ [KEY]: J(base4({ coins: 111 })), [BAK]: J(base4({ coins: 222 })) });
  W.save.wipe();
  ok('wipe removes the backup copy too, so wiped progress cannot resurrect', W.__w.localStorage.getItem(KEY) === null && W.__w.localStorage.getItem(BAK) === null);
  const K = boot({ [KEY]: J(base4({ coins: 10, stamp: 1000 })) }), kw = K.__w;
  kw.localStorage.setItem(KEY, J(base4({ coins: 999, stamp: K.save.data.stamp + 100000 })));
  K.save.flag('probe_abort', 1); K.save.flush();
  ok('a newer other-tab save is not overwritten', JSON.parse(kw.localStorage.getItem(KEY)).coins === 999);
  kw.localStorage.setItem(KEY, J(base4({ coins: 10, stamp: 1 })));
  K.save.flush();
  const kk = JSON.parse(kw.localStorage.getItem(KEY));
  ok('the aborted change retries on the next flush without needing a new write', !!(kk.flags && kk.flags.probe_abort === 1));
}

console.log('\n4j. the debugger sees save events, counts only');
{
  const J = o => JSON.stringify(o);
  const KEY = 'neu.save.v1';
  const base4 = (over = {}) => Object.assign({ v: 4, act: 3, room: 'e_home', spawn: 'bed', flags: {}, items: [], coins: 0, counts: {}, equip: { melee: 'blade', ranged: 'soulfire', spell1: 'brimstone', spell2: 'soulshield' }, quest: { done: {}, counts: {} }, quiz: null, best: {}, stamp: 1000 }, over);
  const A = boot({ [KEY]: J(base4({ flags: { secret_token: 'hunter2' }, items: ['bread'] })) });
  const logs = [], trans = [];
  A.debugger = { log: (k, m) => logs.push(k + ' ' + m), transition: w => trans.push(w) };
  A.save.flag('secret_token', 'hunter2');
  A.save.flush();
  A.save.capture();
  const imp = A.save.importJSON(J(base4({ flags: { another_secret: 'abc123' }, items: ['bread', 'dust'], equip: { melee: 'blade' } })));
  A.save.exportJSON();
  A.save.newGame();
  A.save.saveSlot(1);
  A.save.loadSlot(1);
  ok('save events reach NEU.debugger.log', imp.ok && logs.length > 0 && logs.every(l => l.indexOf('save ') === 0));
  ok('flush, apply and slot load emit transitions', ['save-flush', 'save-apply', 'save-slot-load'].every(t => trans.indexOf(t) >= 0));
  ok('logs carry counts, never flag values', logs.some(l => /flags=\d+/.test(l)) && !logs.join(' ').includes('hunter2') && !logs.join(' ').includes('abc123'));
  ok('import validation reports changed room/spawn/equip counts', logs.some(l => /validationChanges=\d+ room=\d+ spawn=\d+ equip=\d+/.test(l)));
  ok('equip repairs count each missing slot', logs.some(l => /equip=[1-9]/.test(l)));
  A.debugger = { log: () => { throw new Error('boom'); }, transition: () => { throw new Error('boom'); } };
  ok('a throwing debugger never breaks the save', (A.save.flag('probe_throw', 1), A.save.flush(), A.save.data.flags.probe_throw === 1));
  A.debugger = { log: (k, m) => logs.push(k + ' ' + m), transition: w => trans.push(w) };
  ok('import logs dropped item/flag counts, not contents', logs.some(l => /droppedItems=\d+ droppedFlags=\d+/.test(l)));
  ok('slot save stamps the completion percentage', logs.some(l => /pct=\d+/.test(l)));
  A.__w.localStorage.setItem(KEY, J(base4({ stamp: A.save.data.stamp + 100000 })));
  A.save.flag('probe', 1); A.save.flush();
  ok('the stale-tab block is a transition, not an overwrite', trans.indexOf('save-stale-tab') >= 0);
}

console.log('\n5. fast darts cannot step over the soul');
{
  const NEU = fresh(), S = NEU.scal;
  const trial = (vx, dy) => {
    S.open(); S.invincible(true); S.simulate(2.5); S.invincible(false);
    const box = S.box, sx = box.x + box.w / 2, sy = box.y + box.h / 2;
    S.arm(sx, sy, box.x + 90, box.y + 90); S.placeSoul(sx, sy);
    const php0 = S.php, step = vx / 60;
    S.shotAt(sx - step / 2 - 3 * step, sy + dy, 4, vx, 0);
    for (let f = 0; f < 10; f++) S.simulate(1 / 60);
    return S.php === php0 - 1;
  };
  ok('a 547px/s dart passing 6.5px from the soul centre hits (swept)', trial(547, 6.5));
  ok('a 547px/s dart through the centre hits', trial(547, 0));
  ok('a slow dart passing 6.5px from the centre still hits', trial(120, 6.5));
}

console.log('\n6. BOSS-FEEL P0: dash buffer, retry intro, death beat + offer, pause keeps charge');
{
  /* dash buffer (danmaku): press 0.05s before CD end fires when CD hits 0 */
  const NEU0 = fresh(), D = NEU0.danmaku;
  const F = D.fight(100, 100, {});
  const box0 = { AX: 0, AY: 0, AW: 400, AH: 400 };
  D.dash(F, 1, 0);
  F.dashCd = 0.05;
  const firedEarly = D.dash(F, 1, 0);
  let fired = false;
  for (let i = 0; i < 12 && !fired; i++) { D.move(F, {}, 1 / 60, box0); fired = F.dashT > 0; }
  ok('dash buffer: press during CD fires at CD 0 (no early dash)', firedEarly === false && fired);
  ok('keyChip is lowercase bordered [z]', D.keyChip('Z').indexOf('[z]') >= 0);

  const NEU = boot(null, null, ['core/diff.js', 'core/boss.js', ...MODULES]), S = NEU.scal, w = NEU.__w, doc = w.document;
  S.invincible(true); S.open(); S.simulate(3.0);
  S.open();
  ok('retry intro: second entry introDur is 0.3s (first was TUNE.intro)', S.introDur === 0.3);
  S.simulate(2.0);
  /* pause keeps charge: hold z, blur-pause, charge must survive */
  press(w, 'z');
  S.simulate(0.3);
  const cf = S.playerChargeF;
  w.dispatchEvent(new w.Event('blur'));
  ok('auto-pause keeps the charge (P0-41)', S.paused === true && S.playerCharging === true && S.playerChargeF === cf && cf > 0.2);
  /* death beat + fail offer (first death, stepped via poll on msg) */
  const msgEl = doc.getElementById('bhMsg');
  const poll = async (cond, ms) => { const t0 = CLK.now(); while (!cond()) { if (CLK.now() - t0 > ms) return false; await CLK.advance(10); } return true; };
  S.invincible(false);
  /* resume the pause panel-ish state by clearing paused via a fresh fight death path: close+open */
  S.close(); S.open(); S.simulate(2.0); S.setHp(1);
  S.hurtSoul();
  const firstShown = await poll(() => S.dying === false && !msgEl.hidden, 3000);
  const small = () => msgEl.querySelector('small').textContent, sel = () => msgEl.querySelector('.is-sel').dataset.row;
  ok('first death: the menu is up after the <=0.8s beat, on TRY AGAIN, with the [z] chip',
     firstShown && S.deathFirst === true && sel() === '0' && /press \[z\] to try again/.test(small()));
  /* the menu does what it says: the tier changes here and the retry plays it; Final Breath needs its word, so it is not on offer */
  await CLK.advance(300);
  const was = NEU.diff.id(), ids = NEU.diff.list();
  press(w, 'ArrowDown'); press(w, 'ArrowLeft');
  ok('death menu: left on DIFFICULTY saves the next easier tier', sel() === '1' && NEU.diff.id() === ids[ids.indexOf(was) - 1], NEU.diff.id());
  for (let i = 0; i < 9; i++) press(w, 'ArrowRight');
  ok('death menu: Final Breath cannot be reached from here', NEU.diff.id() === 'ultrakill', NEU.diff.id());
  NEU.diff.set('easy'); press(w, 'z');
  ok('death menu: Z on DIFFICULTY retries on the tier it shows', S.running === true && NEU.diff.fid() === 'easy' && msgEl.hidden === true);
  NEU.diff.set(was);
  /* repeat death: fast path; how far she got is kept, a click on LEAVE closes */
  S.open(); S.simulate(2.0); NEU.boss.dev.scal.hp(0.4); S.setHp(1); S.hurtSoul();
  const tR = CLK.now();
  const repShown = await poll(() => S.dying === false && !msgEl.hidden, 3000);
  ok('repeat death: menu within ~0.5s beat, deathFirst false', repShown && S.deathFirst === false && (CLK.now() - tR) < 2000);
  ok('death menu: shows and keeps the lowest health she was brought to', /40%/.test(msgEl.textContent) && NEU.save.flag('meta_scal_best_left') === 40);
  msgEl.querySelector('[data-row="2"]').click();
  ok('death menu: LEAVE closes the fight', S.active === false && msgEl.hidden === true);
  /* buffered retry press during the beat reopens */
  S.open(); S.simulate(2.0); S.setHp(1); S.hurtSoul();
  press(w, 'z');
  const reopened = await poll(() => S.running === true, 3000);
  ok('death beat buffers a Z press and reopens the fight', reopened);
  /* Polt P0-52: open() must not pulsePhase (no white flash on entry) */
  try {
    for (const f of ['act4/polt-fx.js', 'act4/polt-attacks.js', 'act4/boss-polt.js']) {
      const p = path.join(ROOT, 'js', f);
      if (srcExists(p)) { try { w.eval(readSrc(p, 'utf8')); } catch (e) { console.log('  !! polt load ' + f + ': ' + e.message); } }
    }
    if (NEU.polt && NEU.polt.open) {
      const dbgLog = [], dbgTr = [];
      NEU.debugger = { log: (k, m) => dbgLog.push(k + ' ' + m), transition: (m) => dbgTr.push(String(m)) };
      NEU.polt.open();
      ok('polt open(): no phase pulse flash on entry (P0-52)', NEU.polt.state && NEU.polt.state.flashes === 0);
      ok('polt debugger: open log (P0-52 no-pulse)', dbgLog.some(x => x.indexOf('polt.open') >= 0 && x.indexOf('P0-52') >= 0));
      NEU.polt.cine = false;
      NEU.polt.hurtBoss(400);
      ok('polt debugger: phase log', dbgLog.some(x => x.indexOf('polt.phase') >= 0 && x.indexOf('phase=2') >= 0 && x.indexOf('palette=ECTO') >= 0 && x.indexOf('music=polt:2') >= 0));
      ok('polt debugger: phase transition', dbgTr.some(x => x.indexOf('polt phase=2') >= 0));
      NEU.polt.win();
      ok('polt debugger: win log names flags only', dbgLog.some(x => x.indexOf('polt.win') >= 0 && x.indexOf('polt_dead') >= 0 && x.indexOf('tv_restored') >= 0));
    } else ok('polt open(): module loaded', false);
  } catch (e) { ok('polt open(): threw ' + e.message, false); }
}


/* P0-17: ?seed=N makes Scal patterns and the quiz deal reproducible.
   Same seed => same attack-history hash over two independent boots;
   no seed => history still runs (fresh random seed as before). */
{
  const runScal = (url) => {
    const NEU = boot(null, url);
    NEU.scal.invincible(true);
    NEU.scal.open();
    NEU.scal.simulate(3);
    const shots = [];
    for (const name of NEU.scalAtk.pools[0].slice(0, 6)) {
      NEU.scal.force(name); NEU.scal.simulate(2);
      for (const b of NEU.scal.bullets.slice(0, 40)) shots.push(Math.round((b.vx || 0) * 100) + ',' + Math.round((b.vy || 0) * 100));
    }
    return NEU.scalAtk.debug.history.map((h) => h.name + '@' + h.f + ':' + h.lvl).join(',') + '|' + shots.join(';');
  };
  const h1 = runScal('https://www.neu.ac/?seed=777');
  const h2 = runScal('https://www.neu.ac/?seed=777');
  ok('seed=777: Scal pattern hash identical over two runs (' + h1.split('|')[0].split(',').length + ' attacks)', h1.length > 100 && h1 === h2);
  ok('seed=778: Scal pattern hash differs from seed=777', runScal('https://www.neu.ac/?seed=778') !== h1);
  const hNs = runScal('https://www.neu.ac/');
  ok('no seed: Scal fight still produces a pattern history', hNs.length > 0);
  /* quiz: load quiz module(es) not in this suite boot, then compare deals */
  const quizDeal = (url) => {
    const NEU = boot(null, url);
    const w = NEU.__w;
    for (const f of ['core/rand.js', 'act4/quiz.js']) {
      const pp = path.join(ROOT, 'js', f);
      if (srcExists(pp)) { try { w.eval(readSrc(pp, 'utf8')); } catch (e) { console.log('  !! quiz seed boot ' + f + ': ' + e.message); } }
    }
    return JSON.stringify(NEU.quiz.questions);
  };
  const q1 = quizDeal('https://www.neu.ac/?seed=42');
  const q2 = quizDeal('https://www.neu.ac/?seed=42');
  ok('seed=42: quiz initial deal identical over two boots', q1.length > 10 && q1 === q2);
}

/* dbg09: danmaku NEU.debugger summaries, stub capture, summary-on-close */
{
  const NEU = boot(null);
  const logs = [];
  NEU.debugger = { log: (k, m) => logs.push(k + ' ' + m) };
  const dm = NEU.danmaku;
  const F = dm.fight(100, 100);
  const box = { AX: 50, AY: 50, AW: 200, AH: 200 };
  dm.hurt(F, F.x, F.y); dm.hurt(F, F.x, F.y);
  for (let i = 0; i < 26; i++) F.grazes.push({});
  dm.tick(F, 0.016, null);
  dm.move(F, { focus: true }, 0.016, box, []);
  dm.dash(F, 1, 0);
  dm.move(F, { focus: false }, 0.2, box, []);
  F.dashCd = 0.05; dm.dash(F, 1, 0);
  dm.move(F, {}, 0.06, box, []);
  const ctx = { fillStyle: '', globalAlpha: 1, fillRect() {} };
  dm.death(ctx, F.x, F.y, 10); dm.death(ctx, F.x, F.y, 20);
  const list = []; dm.shot(list, 0, 0, 0, 0, 4, '#fff', 0, 1); dm.shot(list, 0, 0, 0, 0, 4, '#fff', 0, 1);
  const preClose = logs.length;
  ok('danmaku: no hurt=/deaths= summary before close', !logs.some((l) => l.includes('hurt=')));
  dm.closeFight(F, 'test');
  const sum = logs[logs.length - 1] || '';
  ok('danmaku: summary-on-close counts hurt/deaths/grazes/dashBuf/cap',
    sum.startsWith('danmaku fight-close test') && /hurt=2 /.test(sum) && /deaths=1 /.test(sum) && /grazes=26 /.test(sum) && /dashBuf=1 /.test(sum) && /capHits=1 /.test(sum));
  const j = logs.join('\n');
  ok('danmaku: start/focus/tint/graze-threshold/bullet-cap kinds logged',
    /fight-start/.test(j) && /focus on/.test(j) && /focus off/.test(j) && /tint dash/.test(j) && /tint normal/.test(j) && /graze-threshold 25/.test(j) && /bullet-cap hits=1/.test(j));
  dm.closeFight(F, 'again');
  ok('danmaku: closeFight idempotent', logs.length === preClose + 1);
}

/* engine debugger logs: enter a room -> the report carries the room entry.
   NEU.debugger is wired to settings.debug here, as the parallel lane will
   expose it; engine calls are guarded, so unwired boots stay silent. */
{
  const NEU = boot(null);
  NEU.settings.set('opt_debugger', true);
  NEU.debugger = NEU.settings.debug;
  let hookIn = 0;
  NEU.engine.tileset('dbgtest', { solid: '#', colours: { '#': '#101010', '.': '#202020', ',': '#303030' } });
  NEU.engine.register('dbg_test', {
    tileset: 'dbgtest',
    tiles: '#####\n#...#\n#...#\n#####',
    spawns: { default: { x: 1, y: 1, face: 'down' } },
    entities: [],
    onEnter: function () { hookIn++; }
  });
  const entered = NEU.engine.enter('dbg_test', 'default');
  const rep = NEU.settings.debug.report();
  ok('engine enter logs room into debugger report', entered === true && /room\.enter/.test(rep) && /dbg_test/.test(rep), rep.split('\n').slice(0, 12).join(' | '));
  ok('engine room onEnter hook fired', hookIn === 1, hookIn);
  ok('engine missing room logs lost_room', NEU.engine.enter('dbg_nope', 'default') === false && NEU.settings.debug.entries.some(e => e.k === 'lost_room' && /dbg_nope/.test(e.m)));
  NEU.engine.register('dbg_nodefault', { tileset: 'dbgtest', tiles: '#####\n#...#\n#...#\n#####', spawns: { only: { x: 2, y: 1, face: 'down' } }, entities: [] });
  ok('engine missing spawn logs lost_room fallback', NEU.engine.enter('dbg_nodefault', 'no_such_spawn') === true && NEU.settings.debug.entries.some(e => e.k === 'lost_room' && /dbg_nodefault/.test(e.m) && /no_such_spawn/.test(e.m)));
}
/* P1-A: records (P1-2), save validation + dropped report (P1-4),
   stale-tab banner (P1-5), completion denominators (P1-1). */
{
  const sleep = ms => CLK.advance(ms);
  const until = async (fn, ms = 4000) => { const t0 = CLK.now(); while (CLK.now() - t0 < ms) { if (fn()) return true; await sleep(20); } return !!fn(); };
  const load = (NEU, files) => {
    const w = NEU.__w;
    for (const f of files) {
      const p = path.join(ROOT, 'js', f);
      if (!srcExists(p)) { console.log('  !! missing ' + f); continue; }
      try { w.eval(readSrc(p, 'utf8')); } catch (e) { console.log('  !! ' + f + ': ' + e.message); }
    }
  };
  console.log('\n7. P1-2 records: hits funnel, best/attempts, clear stamp, meta_ survives newGame');
  {
    const NEU = boot({});
    const S = NEU.scal;
    S.invincible(false);
    S.open(); S.simulate(0.3);
    S.setHp(99);
    for (let i = 0; i < 3; i++) S.hurtSoul();
    ok('3 real hits funnel to hitsTaken=3 (shield/dash never counted)', S.hitsTaken === 3 && S.records().hits === 3, String(S.hitsTaken));
    S.win();
    const card = await until(() => !NEU.__w.document.getElementById('bhMsg').hidden);
    const html = NEU.__w.document.getElementById('bhMsg').innerHTML;
    ok('win card shows HITS 3', card && html.includes('HITS 3'), html);
    ok('win stamps best-hits and clear:<tier>', NEU.save.flag('meta_scal_best_hits') === 3 && NEU.save.flagged('clear:medium'), JSON.stringify(NEU.save.data.flags));
    ok('open counts an attempt', NEU.save.flag('meta_scal_attempts') === 1);
    S.open();
    ok('reopen counts attempt 2 and resets hits', NEU.save.flag('meta_scal_attempts') === 2 && S.hitsTaken === 0);
    NEU.save.newGame();
    ok('meta_* and clear:<tier> survive newGame', NEU.save.flag('meta_scal_attempts') === 2 && NEU.save.flag('meta_scal_best_hits') === 3 && NEU.save.flagged('clear:medium'));
  }
  console.log('\n8. P1-4 fuzz fixtures: bogus room/spawn/equip/items dropped with a count');
  {
    const KEY = 'neu.save.v1';
    const J = o => JSON.stringify(o);
    const NEU = boot({});
    load(NEU, ['data/items.js', 'core/diff.js']);
    const tile = ['#####', '#...#', '#...#', '#...#', '#####'].join('\n');
    NEU.engine.register('e_home', { tiles: tile, tileset: 'woods', spawns: { bed: { x: 1, y: 1 } } });
    NEU.engine.register('e_bed', { tiles: tile, tileset: 'woods', spawns: { default: { x: 1, y: 1 } } });
    const base = { v: 4, act: 3, room: 'no_such_room', spawn: 'bed', flags: {}, items: ['blade', 'bogus_item', 'blade'], coins: 7, counts: { bogus_item: 2, bread: 1 }, equip: { melee: 'bogus_item', ranged: 'scythe', spell1: 'brimstone', spell2: 'soulshield' }, quest: { done: {}, counts: {} }, quiz: null, best: {}, stamp: 5 };
    const res = NEU.save.importJSON(J(base));
    ok('import of fuzz save succeeds and reports drops', !!(res && res.ok && res.dropped), JSON.stringify(res));
    ok('bogus room dropped to null (act4 falls back to HOME/default)', NEU.save.data.room === null && res.dropped.room === 1, JSON.stringify(res.dropped));
    ok('bogus/duplicate items dropped, known items kept', NEU.save.data.items.includes('blade') && !NEU.save.data.items.includes('bogus_item') && res.dropped.items >= 2);
    ok('bad equip slots reset to defaults', NEU.save.data.equip.melee === 'blade' && res.dropped.equip >= 1);
    ok('dropped() agrees with the import report', NEU.save.dropped().total === res.dropped.total && res.dropped.total >= 4, JSON.stringify(res.dropped));
    const res2 = NEU.save.importJSON(J({ ...base, room: 'e_home', spawn: 'nowhere', items: ['blade'], counts: {}, equip: { melee: 'blade', ranged: 'soulfire', spell1: 'brimstone', spell2: 'soulshield' } }));
    ok('bogus spawn in a real room dropped', NEU.save.data.room === 'e_home' && NEU.save.data.spawn === null && res2.dropped.spawn === 1, JSON.stringify(res2.dropped));
  }
  console.log('\n9. P1-5 stale tab: persistent banner + reload, re-warned on transition');
  {
    const KEY = 'neu.save.v1';
    const J = o => JSON.stringify(o);
    const NEU = boot({ [KEY]: J({ v: 4, act: 3, room: 'e_home', spawn: 'bed', flags: {}, items: [], coins: 10, counts: {}, equip: { melee: 'blade', ranged: 'soulfire', spell1: 'brimstone', spell2: 'soulshield' }, quest: { done: {}, counts: {} }, quiz: null, best: {}, stamp: 1000 }) });
    const w = NEU.__w;
    w.localStorage.setItem(KEY, J({ v: 4, act: 3, room: 'e_home', spawn: 'bed', flags: {}, items: [], coins: 999, counts: {}, equip: {}, quest: { done: {}, counts: {} }, quiz: null, best: {}, stamp: NEU.save.data.stamp + 100000 }));
    NEU.save.flag('probe_stale', 1); NEU.save.flush();
    const banner = () => w.document.getElementById('saveStale');
    ok('newer other-tab save shows the persistent banner, not a scrolled-away line', !!banner() && /another tab/.test(banner().textContent), banner() ? banner().textContent : 'none');
    ok('banner carries a reload button', !!banner() && [...banner().querySelectorAll('button')].some(b => b.textContent === 'reload'));
    ok('other-tab coins untouched by the stale flush', JSON.parse(w.localStorage.getItem(KEY)).coins === 999);
    banner().remove();
    NEU.save.capture(); NEU.save.flush();
    ok('a later transition re-warns with the banner again', !!banner());
  }
  console.log('\n10. P1-1 completion screen: per-category n/total, names veiled');
  {
    const KEY = 'neu.save.v1';
    const J = o => JSON.stringify(o);
    const NEU = boot({ [KEY]: J({ v: 4, act: 3, room: 'e_home', spawn: 'bed', flags: { 'rank:T': 1, 'rank:S': 1, dgn_heart_1: 1, dgn_bell: 1, secret_h1: 1, 'clear:medium': 1, cel_route: { i: 4 } }, items: ['blade', 'tea'], coins: 3, counts: {}, equip: { melee: 'blade', ranged: 'soulfire', spell1: 'brimstone', spell2: 'soulshield' }, quest: { done: { sans: 1 }, counts: {} }, quiz: null, best: {}, stamp: 1000 }) });
    load(NEU, ['data/items.js', 'core/diff.js', 'core/menu.js']);
    NEU.menu.open();
    const w = NEU.__w;
    const clickText = async (txt) => {
      const t0 = CLK.now();
      while (CLK.now() - t0 < 4000) {
        const b = [...w.document.querySelectorAll('button')].find(x => x.textContent.trim() === txt);
        if (b) { b.click(); return true; }
        await sleep(20);
      }
      return false;
    };
    const toSave = await clickText('Save');
    const toProg = await clickText('Progress');
    const text = await until(() => w.document.body.textContent.includes('items:')) ? w.document.body.textContent : '';
    ok('completion screen reached via Save > Progress', toSave && toProg);
    ok('per-category totals shown (items /38, doors /9, chambers /8, cel /11, tiers /7)',
      text.includes('items: 2/38') && text.includes('doors: 2/9') && text.includes('chambers: 1/8') && text.includes('cel maps: 4/11') && text.includes('tiers: 1/7'), text.slice(0, 400));
    ok('hearts and veiled secrets are counts only', text.includes('hearts: 1/4') && text.includes('secrets: 1/5') && !text.includes('secret_h1'));
  }
  console.log('\n11. P2-5 cel rooms menu route: title menu -> cel-mode -> back to title menu');
  {
    const NEU = boot({});
    load(NEU, ['data/items.js', 'core/diff.js', 'core/menu.js', 'act4/cel-mode.js']);
    let started = null;
    NEU.cel = { room: { name: 'gate' }, start: (id) => { started = id; } };
    NEU.celView = { attach() {} };
    NEU.celMaps = { 'forest-path': {} };
    const w = NEU.__w;
    NEU.menu.open();
    const b = [...w.document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Cel rooms');
    ok('title menu carries a Cel rooms entry', !!b);
    if (b) b.click();
    ok('Cel rooms opens cel-mode at the route start, menu closed', NEU.celMode.running === true && started === 'forest-path' && !NEU.menu.active, String(started));
    NEU.celMode.close();
    ok('closing cel-mode returns to the title menu', NEU.celMode.running === false && NEU.menu.active === true && [...w.document.querySelectorAll('button')].some(x => x.textContent.trim() === 'Cel rooms'));
  }
}
console.log('\n4h. P1-15/P1-16: space bindable, latch toggle, gamepad at the door, one-hand presets');
{
  const NEU = boot({}), w = NEU.__w;
  ok('Space can be bound to a verb (P1-16)', NEU.keys.set('z', ' ').ok === true && NEU.keys.route(' ').to === 'z' && NEU.keys.label('z') === 'space');
  NEU.keys.reset();
  /* jsdom events are never trusted, so the latch is driven through the
     synth door (the pad), which is the same code path a real press takes
     after the trust gate. */
  let downs = 0, ups = 0, padShift = false;
  w.addEventListener('keydown', (e) => { if (e.key === 'Shift') downs++; });
  w.addEventListener('keyup', (e) => { if (e.key === 'Shift') ups++; });
  const shiftPad = (on) => { padShift = on; w.navigator.getGamepads = () => [{ connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 4 && padShift, value: i === 4 && padShift ? 1 : 0 })) }]; NEU.keys.padPoll(); };
  NEU.keys.setLatchMode('Shift', 'toggle');
  ok('latch mode persists in the save flag', (NEU.save.flag('opt_latch') || {}).Shift === 'toggle');
  shiftPad(true);
  ok('toggle Shift: first press latches down', NEU.keys.isLatched('Shift') === true && downs === 1, downs + '/' + ups);
  shiftPad(false);
  ok('toggle Shift: release swallowed, verb stays down', NEU.keys.isLatched('Shift') === true && ups === 0, downs + '/' + ups);
  shiftPad(true);
  ok('toggle Shift: second press releases, keyup reaches listeners', NEU.keys.isLatched('Shift') === false && ups === 1, downs + '/' + ups);
  shiftPad(false);
  NEU.keys.setLatchMode('Shift', 'hold');
  /* gamepad: stub the platform, drive the door poll by hand */
  let padA = false;
  w.navigator.getGamepads = () => [{ connected: true, axes: [0.9, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 0 && padA, value: i === 0 && padA ? 1 : 0 })) }];
  const heard = [];
  w.addEventListener('keydown', (e) => heard.push('+' + e.key));
  w.addEventListener('keyup', (e) => heard.push('-' + e.key));
  padA = true; NEU.keys.padPoll();
  ok('pad A (past deadzone stick too) synthesizes def keydowns', heard.includes('+z') && heard.includes('+d'), heard.join(','));
  ok('pad use flips glyphs to the pad device', NEU.keys.device() === 'pad' && NEU.keys.label('z') === 'A', NEU.keys.label('z'));
  padA = false; w.navigator.getGamepads = () => [{ connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }];
  NEU.keys.padPoll();
  ok('pad release synthesizes keyups once', heard.includes('-z') && heard.filter((k) => k === '-z').length === 1, heard.join(','));
  NEU.keys.preset('righthand');
  ok('righthand preset moves the cluster to , . /', NEU.keys.get('z') === ',' && NEU.keys.get('x') === '.' && NEU.keys.get('e') === '/', NEU.keys.get('z') + NEU.keys.get('x') + NEU.keys.get('e'));
  NEU.keys.reset();
  ok('reset restores defaults after a preset', NEU.keys.get('z') === 'z');
}

console.log('\n4i. P1-3: backlog ring + seen journal, ESC-dropped lines kept');
{
  const NEU = boot({}), w = NEU.__w;
  const pp = path.join(ROOT, 'js', 'game', 'sans.ts');
  try { w.eval(readSrc(pp, 'utf8')); } catch (e) { console.log('  !! sans boot: ' + e.message); }
  if (!NEU.talk || !NEU.talk.backlog) { ok('sans talk booted with backlog API', false); }
  else {
    NEU.save.flag('opt_textSpeed', 'instant');
    NEU.talk(['line one', 'line two', 'line three'], 'narr');
    ok('a started line is in the backlog', NEU.talk.backlog().some((l) => l.text === 'line one'), JSON.stringify(NEU.talk.backlog()));
    NEU.talk.close();   /* the ESC path */
    const after = NEU.talk.backlog();
    ok('ESC-dropped queued lines land in the backlog', after.some((l) => l.text === 'line two') && after.some((l) => l.text === 'line three'), JSON.stringify(after));
    ok('seen journal recorded the dropped lines', NEU.talk.seen('line two') === true);
    NEU.talk(Array.from({ length: 35 }, (_, i) => 'ring ' + i), 'narr');
    NEU.talk.close();
    const ring = NEU.talk.backlog();
    ok('backlog ring caps at 30 lines, newest kept', ring.length === 30 && ring[ring.length - 1].text === 'ring 34' && !ring.some((l) => l.text === 'ring 0') && !ring.some((l) => l.text === 'line one'), ring.length + ' first=' + (ring[0] && ring[0].text));
  }
}
/* P1-9/P1-11: graze unification + fixed-step pattern identity. The Scal
   simulate() hash below is recorded on the pre-P1-11 tree; the same
   fights driven through the rAF loop at 60 Hz and 240 Hz cadence must
   land on the same state hash (fixed 1/60 steps, draw-only interp). */
{
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); };
  const r3 = (v) => Math.round((v || 0) * 1000);
  const scalHash = (NEU) => fnv(NEU.scal.bullets.map((b) => [b.x, b.y, b.vx, b.vy, b.r].map(r3).join(',')).join(';') + '|' + NEU.scalAtk.debug.history.map((h) => h.name + '@' + h.f).join(',') + '|' + r3(NEU.scal.bx) + ',' + r3(NEU.scal.by) + ',' + r3(NEU.scal.px) + ',' + r3(NEU.scal.py));
  const D0 = boot(null, 'https://www.neu.ac/?seed=777').danmaku;
  ok('P1-9 hitR: r>=8 bullet kills at 0.55x visual, smaller at true r', Math.abs(D0.hitR({ r: 12 }) - 6.6) < 1e-9 && D0.hitR({ r: 4 }) === 4 && Math.abs(D0.hitR({ r: 8 }) - 4.4) < 1e-9);
  const gb = { x: 114, y: 100, r: 4 };
  ok('P1-9 graze: 1 on band entry, 2 while inside, 0 outside', D0.graze(gb, 100, 100) === 1 && D0.graze(gb, 100, 100) === 2 && D0.graze({ x: 140, y: 100, r: 4, grazed: true }, 100, 100) === 0);
  ok('P1-9 drawOrder: biggest first so the smallest draws on top', D0.drawOrder([{ r: 3 }, { r: 12 }, { r: 5 }]).join(',') === '1,2,0');
  const runScalSim = () => {
    const NEU = boot(null, 'https://www.neu.ac/?seed=777');
    NEU.scal.invincible(true); NEU.scal.open(); NEU.scal.hold(true); NEU.scal.simulate(3);
    for (const name of NEU.scalAtk.pools[0].slice(0, 3)) { NEU.scal.force(name); NEU.scal.simulate(2); }
    return scalHash(NEU);
  };
  const simHash = runScalSim();
  console.log('  P1-11 probe scalSimHash=' + simHash);
  ok('P1-11 scal simulate() pattern hash unchanged (' + simHash + ')', simHash === '54021d78');
  const scalCadence = (hz) => {
    const NEU = boot(null, 'https://www.neu.ac/?seed=777'), w = NEU.__w;
    let raf = null; w.requestAnimationFrame = (cb) => { raf = cb; return 1; };
    NEU.scal.invincible(true); NEU.scal.open();
    const base = w.performance.now(), stepMs = 1000 / hz;
    for (let i = 1; i <= hz * 3; i++) { const cb = raf; raf = null; if (cb) cb(base + i * stepMs); }
    return scalHash(NEU);
  };
  const sc60 = scalCadence(60), sc240 = scalCadence(240);
  console.log('  P1-11 probe scalCadence60=' + sc60 + ' scalCadence240=' + sc240);
  ok('P1-11 scal: 60 Hz and 240 Hz cadence land on identical state', sc60 === sc240);
  const poltHash = (NEU) => fnv(NEU.polt.bullets.map((b) => [b.x, b.y, b.vx, b.vy, b.r, b.k || 0].map(r3).join(',')).join(';') + '|' + NEU.polt.phase + '|' + (NEU.polt.state.attack || '') + '|' + NEU.polt.bullets.length);
  const poltCadence = (hz) => {
    const NEU = boot(null, 'https://www.neu.ac/?seed=777'), w = NEU.__w;
    for (const f of ['act4/polt-fx.js', 'act4/polt-attacks.js', 'act4/boss-polt.js']) {
      const p = path.join(ROOT, 'js', f);
      if (srcExists(p)) { try { w.eval(readSrc(p, 'utf8')); } catch (e) { console.log('  !! polt load ' + f + ': ' + e.message); } }
    }
    let raf = null; w.requestAnimationFrame = (cb) => { raf = cb; return 1; };
    NEU.cheat = { god: true };   /* no soul hits: hit-stop runs on the wall clock and would flake the cadence */
    NEU.polt.open();
    const base = w.performance.now(), stepMs = 1000 / hz, samples = [];
    for (let i = 1; i <= hz * 3; i++) { const cb = raf; raf = null; if (cb) cb(base + i * stepMs); if (i % (hz / 2) === 0) samples.push(poltHash(NEU)); }
    return fnv(samples.join('|'));
  };
  const pc60 = poltCadence(60), pc240 = poltCadence(240);
console.log('  P1-11 probe poltCadence60=' + pc60 + ' poltCadence240=' + pc240);
  ok('P1-11 polt: 60 Hz and 240 Hz cadence land on identical state', pc60 === pc240);
}

/* P1-11 quiz: the dodge phase steps on the kernel accumulator. Drive a
   real show to DODGE FIRE (poll + answer, never sleep-assert), then
   step the kernel tick clock by hand and watch the soul move. */
{
  const NEU = boot(null, 'https://www.neu.ac/?seed=42'), w = NEU.__w, doc = w.document;
  for (const f of ['core/kernel.js', 'core/rand.js', 'act4/quiz.js']) {
    const p = path.join(ROOT, 'js', f);
    if (srcExists(p)) { try { w.eval(readSrc(p, 'utf8')); } catch (e) { console.log('  !! quiz load ' + f + ': ' + e.message); } }
  }
  const qpoll = async (cond, ms) => { const t0 = CLK.now(); while (!cond()) { if (CLK.now() - t0 > ms) return false; await CLK.advance(10); } return true; };
  const answerAsked = () => {
    const q = NEU.quiz.questions[NEU.quiz.index];
    const opts = doc.querySelectorAll('#quizOpts .quiz__o');
    if (!q || opts.length !== 4 || [...opts].some(b => b.classList.contains('is-right'))) return false;
    press(w, 'abcd'[q[3]]); return true;
  };
  NEU.quiz.open();
  const reached = await qpoll(() => NEU.quiz.phase === 'dodge' || (answerAsked(), false), 20000);
  ok('P1-11 quiz: DODGE FIRE reached on the kernel step', reached && NEU.quiz.phase === 'dodge');
  if (NEU.quiz.phase === 'dodge') {
    press(w, 'ArrowLeft');
    const x0 = NEU.quiz.soul.x;
    for (let i = 0; i < 10; i++) NEU.kernel.scenes.quiz.tick(34);
    const moved = x0 - NEU.quiz.soul.x;
    ok('P1-11 quiz: 10 stepped kernel ticks move the dodge soul (' + Math.round(moved) + ' px)', moved > 60);
    press(w, 'ArrowLeft', 'keyup');
  }
  NEU.quiz.close();
}
/* P1-18..21: vision scale + contrast, captions, colour presets, photosensitive routing. */
console.log('\n5. P1 accessibility batch (18-21)');
{
  /* P1-18: textScale reaches canvas HUD pops */
  {
    const NEU = boot(), w = NEU.__w;
    NEU.save.flag('opt_textSize', 150); NEU.settings.apply();
    ok('P1-18: textScale() is 1.5 at 150% (settings + danmaku agree)', NEU.settings.textScale() === 1.5 && NEU.danmaku.textScale() === 1.5);
    const fonts = [], ctx = { fillStyle:'', globalAlpha:1, textAlign:'', textBaseline:'',
      fillRect(){}, fillText(){}, beginPath(){}, arc(){}, fill(){}, stroke(){}, moveTo(){}, lineTo(){}, closePath(){} };
    Object.defineProperty(ctx, 'font', { set(v){ fonts.push(v); }, get(){ return fonts[fonts.length-1]; } });
    const F = NEU.danmaku.fight(100, 100);
    F.pops.push({ x:100, y:100, n:7, age:0.01, c:'#fff', big:true });
    NEU.danmaku.drawFX(ctx, F, 0);
    ok('P1-18: big pop draws at 48px under 150% text', fonts.some(f => f.indexOf('72px') >= 0));
    NEU.save.flag('opt_textSize', 100); NEU.settings.apply();
    ok('P1-18: textScale back to 1 at 100%', NEU.danmaku.textScale() === 1);
  }
  /* P1-18 contrast + P1-20 presets */
  {
    const NEU = boot(), w = NEU.__w, doc = w.document;
    NEU.save.flag('opt_contrast', 1); NEU.settings.apply();
    ok('P1-18: high contrast flag paints html.neu-contrast', NEU.settings.contrast === true && doc.documentElement.classList.contains('neu-contrast'));
    const baseSoul = NEU.danmaku.cols().soul;
    NEU.save.flag('opt_colorPreset', 'deuteranopia'); NEU.settings.apply();
    ok('P1-20: deuteranopia preset reaches danmaku cols', NEU.settings.colourPreset === 'deuteranopia' && NEU.danmaku.cols().soul !== baseSoul);
    const red = NEU.danmaku.remapCol('#FF2030'), grn = NEU.danmaku.remapCol('#28C840');
    ok('P1-20: deuteranopia remap keeps red/green bullets apart', red !== grn && red !== '#FF2030');
    NEU.save.flag('opt_colorPreset', 'mono'); NEU.settings.apply();
    const mono = NEU.danmaku.remapCol('#FF2030');
    ok('P1-20: mono remap is a true grey', mono[1] === mono[3] && mono[3] === mono[5] && NEU.danmaku.cols().soul === '#F2F2F2');
    const shapes = [0,1,2,3].map(k => NEU.danmaku.shapeOf(k));
    ok('P1-20: bullet kinds 0-3 have four distinct shapes', new Set(shapes).size === 4);
    NEU.save.flag('opt_colorPreset', 'standard'); NEU.settings.apply();
    ok('P1-20: standard preset passes bullet colours through', NEU.danmaku.remapCol('#FF2030') === '#FF2030' && NEU.danmaku.cols().soul === baseSoul);
  }
  /* P1-19 captions funnel (sans) */
  {
    const NEU = boot(), w = NEU.__w, doc = w.document;
    const p = path.join(ROOT, 'js', 'game/sans.js');
    if (srcExists(p)) { try { w.eval(readSrc(p, 'utf8')); } catch (e) { console.log('  !! sans load ' + e.message); } }
    NEU.sfx.stinger(2);
    ok('P1-19: no caption element while sound cues are off', !doc.getElementById('cueCaption'));
    NEU.save.flag('opt_soundCues', 1);
    NEU.sfx.stinger(2);
    const cap = doc.getElementById('cueCaption');
    ok('P1-19: stinger captions [phase change] when cues on', NEU.settings.soundCues === true && !!cap && cap.textContent === '[phase change]' && cap.classList.contains('is-on'));
    NEU.save.flag('opt_mute', 1); NEU.settings.apply();
    NEU.sfx.heart();
    ok('P1-19: muted heartbeat still captions (funnel before hush)', cap.textContent === '[heartbeat]');
  }
  /* P1-21 photosensitive routing: one helper, zero flash under the calm set */
  {
    const NEU = boot(), w = NEU.__w;
    NEU.scal.invincible(true); NEU.scal.open(); NEU.scal.simulate(3.0);
    NEU.scalAtk.setLevel(2);
    const hot = NEU.scal.flashA;
    ok('P1-21: Scal phase flash is live at full settings', hot > 0);
    NEU.juice.setPhotosensitive(true);
    ok('P1-21: juice.flashCalm follows the photosensitive switch', NEU.juice.flashCalm === true);
    ok('P1-21: Scal flashAlpha is zero under the calm set (same flash)', NEU.scal.flashA === 0);
    ok('P1-21: blink is steady under the calm set, toggles at full', NEU.juice.blink(0.05, 10) === true && NEU.juice.blink(0.17, 10) === true);
    NEU.juice.setPhotosensitive(false);
    ok('P1-21: blink toggles again at full settings', NEU.juice.blink(0.05, 10) !== NEU.juice.blink(0.17, 10));
    const cv = w.document.createElement('canvas'); cv.width = 64; cv.height = 64;
    NEU.juice.setPhotosensitive(true);
    const sh = NEU.juice.shatter({ canvas: cv });
    ok('P1-21: shatter under the calm set is the black cut (0 shards)', sh && sh.shards === 0);
    if (sh && sh.skip) sh.skip();
  }
}
/* P1-22/P1-23: display width, integer boss scale, low-end preset. */
{
  const NEU = boot(null);
  const w = NEU.__w;
  ok('P1-22: displayMode defaults Locked', NEU.settings.displayMode === 'locked');
  ok('P1-23: effects defaults full, render scale 100% unset', NEU.settings.effects === 'full' && NEU.settings.renderScale === 1 && !NEU.settings.renderScaleSet);
  NEU.save.flag('opt_displayMode', 'wider');
  ok('P1-22: Wider flag reads back', NEU.settings.displayMode === 'wider');
  NEU.save.flag('opt_displayMode', 'locked');
  Object.defineProperty(w, 'innerWidth', { value: 2560, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 1080, configurable: true });
  const fr = NEU.engine.frame;
  ok('P1-22: Locked caps 2560x1080 to a 1920-wide 16:9 frame', fr.locked === true && fr.w === 1920 && fr.h === 1080 && fr.insetX === 320);
  w.matchMedia = () => ({ matches: true, addListener() {}, addEventListener() {} });
  NEU.save.flag('opt_displayMode', 'wider');
  const fr2 = NEU.engine.frame;
  ok('P1-22: Wider on desktop fills 2560x1080', fr2.locked === false && fr2.w === 2560);
  NEU.save.flag('opt_displayMode', 'locked');
  const sf = NEU.scal.scaleFor;
  const intCases = [[2560, 1080, 2], [1920, 1080, 1.25], [3440, 1440, 1], [1920, 1080, 2]];
  ok('P1-22: boss scale is a whole device pixel', intCases.every(([vw, vh, d]) => { const v = sf(vw, vh, d); return Math.abs(v * Math.min(d, 2) - Math.round(v * Math.min(d, 2))) < 1e-9 && v >= 1; }));
  ok('P1-23: low-end preset applies and announces', NEU.perf.applyLowEnd() === true && NEU.perf.lowEnd === true && NEU.perf.fxFloor >= 1 && NEU.juice.degrade >= 1 && !!w.document.getElementById('lowEndNotice'));
  ok('P1-23: low-end render scale 75% when user unset', NEU.perf.renderScale() === 0.75);
  NEU.save.flag('opt_renderScale', 100);
  ok('P1-23: explicit render scale wins over low-end', NEU.perf.renderScale() === 1);
  NEU.perf.setEffects(0);
  ok('P1-23: effects row Full clears the floor', NEU.perf.fxFloor === 0);
}
console.log('\nP1-I probes: music ids, kit heal-on-action, quiz read-first, ending, dark toggle');
{
  const NEU = fresh(), w = NEU.__w;
  const load = (f) => { const pp = path.join(ROOT, 'js', f); if (srcExists(pp)) { try { w.eval(readSrc(pp, 'utf8')); } catch (e) { console.log('  !! probe boot ' + f + ': ' + e.message); } } };
  load('core/music.js');
  const T = NEU.music && NEU.music.tracks;
  ok('P1-26: exo track exists, 8 chords, pat8 variation', !!(T && T.exo && T.exo.boss === 'exo' && T.exo.chords.length === 8 && T.exo.lead.pat8.length === 16 && T.exo.bass.pat8.length === 16));
  ok('P1-26: draedon track exists, 8 chords, pat8 variation', !!(T && T.draedon && T.draedon.boss === 'draedon' && T.draedon.chords.length === 8 && T.draedon.lead.pat8.length === 16));
  NEU.music.bossPhase('exo', 2);
  NEU.exo = { get running() { return true; } };
  NEU.scal = { get running() { return false; } };
  ok('P1-26: director picks exo.2 while exo runs', NEU.music._pick() === 'exo.2');
  NEU.music.bossPhase('exo', -1);
  NEU.music.bossPhase('exo', 6);
  ok('P1-26: exo.6 derives +36 bpm off the base track', !!(NEU.music.tracks['exo.6'] && NEU.music.tracks['exo.6'].bpm === NEU.music.tracks.exo.bpm + 36));
  NEU.music.bossPhase('exo', -1);
  NEU.exo = { get running() { return false; } };
  NEU.draedon = { get running() { return true; } };
  NEU.music.bossPhase('draedon', 3);
  ok('P1-26: director picks draedon.3 while draedon runs', NEU.music._pick() === 'draedon.3');
  NEU.music.bossPhase('draedon', -1);
  NEU.draedon = { get running() { return false; } };
  load('core/diff.js');
  NEU.save.flag('opt_diff', 'finalbreath'); NEU.diff.begin();
  ok('P1-31/C9: finalbreath heals row is 0', NEU.diff.f('heals') === 0);
  load('core/kit.js');
  let ph = 1;
  const kit = NEU.kit.create({ maxHp: 6, healCd: 30, F: { x: 0, y: 0, fx: 0, fy: -1, swings: [] }, box: { AX: 0, AY: 0, AW: 800, AH: 600 }, adapter: { phase: function () { return ph; } } });
  kit.hp = 3;
  kit.keydown('c'); kit.keydown('z');
  ok('P1-31: free HEAL works and locks (cd frac 1)', kit.hp === 5 && kit.cooldowns().heal === 1);
  kit.tick(60);
  ok('P1-31: waiting alone does not recharge the heal', kit.cooldowns().heal === 1);
  ph = 2; kit.tick(0.016);
  ok('P1-31: boss phase turn pays half the heal', Math.abs(kit.cooldowns().heal - 0.5) < 1e-6);
  kit.graze({ x: 10, y: 0, r: 4, grazed: false }); kit.graze({ x: 10, y: 0, r: 4, grazed: false });
  ok('P1-31: two grazes pay a fifth each', Math.abs(kit.cooldowns().heal - 0.1) < 1e-6);
  kit.graze({ x: 10, y: 0, r: 4, grazed: false });
  ok('P1-31: graze chain reopens HEAL', kit.cooldowns().heal === 0);
  kit.keydown('c'); kit.keydown('z');
  ok('P1-31: HEAL usable again after action chain', kit.hp === 6);
  const kitNH = NEU.kit.create({ maxHp: 6, healCd: 30, noHeal: true, F: { x: 0, y: 0, fx: 0, fy: -1, swings: [] }, box: { AX: 0, AY: 0, AW: 800, AH: 600 }, adapter: {} });
  kitNH.hp = 3; kitNH.keydown('c'); kitNH.keydown('z');
  ok('P1-31: noHeal (heals:0) kit never heals', kitNH.hp === 3);
  /* ending slice: same function, different saves, different lines */
  const lowLines = NEU.act4.endingLines();
  ok('P1-28: low-progress ending names its % and the rest still out there', /\d+%/.test(lowLines.join(' ')) && lowLines.join(' ').includes('still out there'));
  NEU.save.flag('exo_won', 1); NEU.save.flag('draedon_won', 1);
  NEU.act4.install();
  NEU.act4.steps.forEach(s => NEU.quest.mark(s.id));
  ['sans','break','door','survive','dog','hammer','smash','greydoor','answers','clicker','fixed','sleep','console','charge','docked','deck'].forEach(id => NEU.quest.mark(id));
  const hiLines = NEU.act4.endingLines();
  ok('P1-28: boss flags add their lines', hiLines.join(' ').includes('machines') && hiLines.join(' ').includes('built them'));
  ok('P1-28: high-progress ending differs from low', hiLines.join(' ') !== lowLines.join(' ') && hiLines.join(' ').includes('thank you'));
  ok('P1-28: credits line present', hiLines.join(' ').includes('credits'));
  ok('P1-33: brighterDark defaults off, flag turns it on', NEU.settings.brighterDark === false && (NEU.save.flag('opt_brighterDark', 1), NEU.settings.brighterDark === true));
  /* P1-32 L2 fixture: the first thing Sans says about the sword is the instruction itself */
  const roomSrc = readSrc(path.join(ROOT, 'js', 'act4/rooms-e.ts'), 'utf8');
  ok('P1-32: sword instruction reads first (literal, joke second)', roomSrc.includes("var SWORD_TALK = ['put the broken sword hilt through the television screen.',"));
}
{
  const NEU = fresh(), w = NEU.__w;
  const pp = path.join(ROOT, 'js', 'act4/quiz.js');
  try { w.eval(readSrc(pp, 'utf8')); } catch (e) { console.log('  !! quiz probe boot: ' + e.message); }
  if (NEU.quiz) {
    NEU.quiz.fast(false);
    NEU.quiz.open();
    let asked = false;
    for (let k = 0; k < 100 && !asked; k++) { await CLK.advance(50); asked = NEU.quiz.state === 'ask'; }
    ok('P1-32: quiz reaches ask state', asked);
    ok('P1-32: clock is off while reading (read-first)', asked && NEU.quiz.clockOn === false);
    if (asked) {
      w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      ok('P1-32: first input starts the clock', NEU.quiz.clockOn === true);
    }
  } else ok('P1-32: quiz module loaded', false);
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
console.log('\n5. sans/talk debugger logs: counts and ids only, never line text');
{
  const sleep = (ms) => CLK.advance(ms);
  const until = async (fn, ms = 5000) => { const t0 = CLK.now(); while (!fn()) { if (CLK.now() - t0 > ms) return false; await sleep(10); } return true; };
  const logs = [], ever = [];
  const NEU = boot(null, 'https://www.neu.ac/', ['game/sans.js']);
  const w = NEU.__w, doc = w.document;
  NEU.debugger = { log: (k, m) => { logs.push(k + ' ' + m); ever.push(k + ' ' + m); } };
  const has = (s) => logs.some(l => l.indexOf(s) >= 0);
  ok('sans-only boot defines NEU.talk/deathQuip', typeof NEU.talk === 'function' && !!(NEU.sans && typeof NEU.sans.deathQuip === 'function'));
  const SECRET = 'SECRETLINE zzalpha zzbeta';
  NEU.talk([SECRET, 'SECRETLINE zzgamma', 'SECRETLINE zzdelta'], 'narr');
  ok('debugger: talk.open lines=3', has('talk.open lines=3'), logs.join('|'));
  ok('setup: first line fully typed', await until(() => doc.getElementById('tboxTxt').textContent === SECRET));
  NEU.talk.ff();
  ok('debugger: seen-line skip counted idx=1/3', has('talk.skip skips=1 idx=1/3'), logs.join('|'));
  NEU.talk.close();
  ok('debugger: backlog dump on close lines=1', has('talk.backlog lines=1'), logs.join('|'));
  ok('debugger: talk.close lines=3 on close()', has('talk.close lines=3'), logs.join('|'));
  NEU.talk(['SECRETLINE zzone', 'SECRETLINE zztwo'], 'narr');
  NEU.talk(['SECRETLINE zzthree'], 'narr');
  ok('debugger: backlog dump on replace', logs.filter(l => l === 'talk.backlog lines=1').length >= 2, logs.join('|'));
  ok('debugger: talk.open lines=1 on replace', has('talk.open lines=1'), logs.join('|'));
  NEU.talk.holdStart();
  ok('debugger: hold-X activation logged', await until(() => has('talk.holdx')), logs.join('|'));
  NEU.talk.holdEnd();
  NEU.talk.close();
  NEU.talk(['SECRETLINE zzend'], 'narr');
  ok('setup: end line fully typed', await until(() => doc.getElementById('tboxTxt').textContent === 'SECRETLINE zzend'));
  NEU.talk.ff();
  ok('debugger: natural talk.close lines=1', has('talk.close lines=1'), logs.join('|'));
  logs.length = 0;
  NEU.sans.deathQuip();
  NEU.sans.deathQuip();
  ok('debugger: death quips by id only', has('talk.deathquip id=0') && has('talk.deathquip id=1'), logs.join('|'));
  NEU.talk.close();
  logs.length = 0;
  NEU.devSkip();
  ok('debugger: kstate/sword.state transitions logged', await until(() => has('key.kstate') && has('sword.state')), logs.join('|'));
  ok('debugger: sword.state -> broken', has('-> broken'), logs.join('|'));
  doc.getElementById('sansBtn').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok('debugger: idle rotation idx=0', has('talk.idle idx=0'), logs.join('|'));
  class FakeGfx { clear(){return this} beginPath(){return this} circle(){return this} stroke(){return this} rect(){return this} fill(){return this} moveTo(){return this} lineTo(){return this} arc(){return this} closePath(){return this} }
  const fakeStage = { removeChildren() {}, addChild(c) { c.parent = this; } };
  NEU.pageGfx = () => ({ stage: () => fakeStage, render() {}, pixi: { Texture: class {}, CanvasSource: class {}, Sprite: class { constructor() { this.anchor = { set() {} }; this.position = { set() {} }; } }, Graphics: FakeGfx } });
  const fxStage = { removeChildren() {}, addChild(c) { c.parent = this; } };
  const Chain = class { clear() { return this; } beginPath() { return this; } circle() { return this; } stroke() { return this; } rect() { return this; } fill() { return this; } moveTo() { return this; } lineTo() { return this; } arc() { return this; } closePath() { return this; } };
  NEU.pageGfx = {
    stage: () => fxStage, render() {},
    pixi: {
      Texture: class {}, CanvasSource: class {},
      Sprite: class { constructor() { this.anchor = { set() {} }; this.position = { set() {} }; } },
      Graphics: Chain
    }
  };
  doc.getElementById('keyObj').dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }));
  ok('debugger: keyfx on when key held', await until(() => has('keyfx on')), logs.join('|'));
  doc.body.classList.add('is-playing');
  ok('debugger: keyfx off when scene mounted', await until(() => has('keyfx off')), logs.join('|'));
  doc.body.classList.remove('is-playing');
  const joined = ever.join('\n');
  ok('debugger: no line text leaks', joined.indexOf('SECRETLINE') < 0 && joined.indexOf('zzalpha') < 0 && joined.indexOf('zzend') < 0, joined.slice(0, 400));
}

console.log('\nP2-2 boss rush chain');
{
  const NEU = boot(null, 'https://www.neu.ac/', ['core/save.js', 'act4/boss-rush.js']);
  const store = { scal_dead: 1, polt_dead: 1 };
  const writes = [];
  NEU.save = { flagged: k => !!store[k], flag: (k, v) => { if (v === undefined) return store[k]; writes.push(k); store[k] = v; }, flush() {} };
  const opened = [];
  const stub = (name, php) => ({ php, state: { playerHp: php, pmax: php }, open(o) { opened.push([name, !!(o && o.practice), !!(o && o.rush)]); this.php = php; this.state.playerHp = php; } });
  NEU.polt = stub('polt', 6); NEU.scal = stub('scal', 8); NEU.exo = stub('exo', 6); NEU.draedon = stub('draedon', 6);
  NEU.boss = { playerHp: n => n };
  const talks = []; NEU.talk = lines => talks.push(lines.join('|'));
  let choiceOpts = null, choiceCb = null;
  NEU.engine = { choice: (o, cb) => { choiceOpts = o; choiceCb = cb; } };
  let left = 0;
  const ctx = { flagged: k => !!store[k], leave: () => left++ };
  ok('rush: start filters unavailable exo, keeps picked order', NEU.rush.start(['exo', 'polt', 'scal'], ctx) && NEU.rush.order.join('>') === 'polt>scal', NEU.rush.order.join('>'));
  ok('rush: first fight opens practice+rush after leaving hub room', left === 1 && opened.length === 1 && opened[0][0] === 'polt' && opened[0][1] && opened[0][2], JSON.stringify(opened));
  NEU.polt.php = 4;
  ok('rush: win recorded for armed boss only', NEU.rush.noteWin('scal') === false && NEU.rush.noteWin('polt') === true);
  ok('rush: win close advances to bench, next fight not yet open', NEU.rush.afterClose('polt') && opened.length === 1 && choiceCb && /bench/.test(choiceOpts.prompt), choiceOpts && choiceOpts.prompt);
  choiceCb(0);
  ok('rush: bench choice opens next boss practice+rush', opened.length === 2 && opened[1][0] === 'scal' && opened[1][1] && opened[1][2], JSON.stringify(opened));
  NEU.scal.php = 5;
  NEU.rush.noteWin('scal'); NEU.rush.afterClose('scal');
  ok('rush: finished chain stamps best hits/time/chain only', !NEU.rush.active && store.meta_rush_best_hits === 5 && typeof store.meta_rush_best_time === 'number' && store.meta_rush_best_chain === 'polt>scal' && store.meta_rush_attempts === 1, JSON.stringify(store));
  ok('rush: no story flags written by chain', writes.filter(k => k.indexOf('meta_rush_') !== 0).length === 0 && !store.exo_won && !store.draedon_won, writes.join(','));
  NEU.rush.start(['polt'], ctx); NEU.polt.php = 0; NEU.rush.noteWin('polt'); NEU.rush.afterClose('polt');
  ok('rush: worse chain does not overwrite best hits', store.meta_rush_best_hits === 5 && store.meta_rush_attempts === 2, JSON.stringify(store));
  NEU.rush.start(['polt', 'scal'], ctx);
  ok('rush: close without win aborts chain', NEU.rush.afterClose('polt') && !NEU.rush.active && store.meta_rush_best_hits === 5);
  NEU.rush.start(['polt', 'scal'], ctx);
  ok('rush: death ends chain', NEU.rush.noteDeath('polt') === true && !NEU.rush.active);
  ok('rush: post-death retry stays armed practice, wins nothing', NEU.rush.armedFor('polt') === true && NEU.rush.noteWin('polt') === false);
  ok('rush: retry close disarms', NEU.rush.afterClose('polt') === false && NEU.rush.armedFor('polt') === false);
  NEU.rush.fromHub(ctx);
  const firstOpts = choiceOpts, firstCb = choiceCb;
  firstCb(0);
  choiceCb(1);
  ok('rush: hub select picks order then starts chain', firstOpts.options.indexOf('polterghast') >= 0 && NEU.rush.active && NEU.rush.armed === 'scal', JSON.stringify(firstOpts.options));
  NEU.rush.afterClose('polt');
}

console.log('\n6. P2-9 keyboard aim: sword aim+swing, key aim+throw');
{
  const until = async (fn, ms = 8000) => { const t0 = CLK.now(); while (!fn()) { if (CLK.now() - t0 > ms) return false; await CLK.advance(10); } return true; };
  const key = (w, k) => new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
  const toFoot = w => w.__io.forEach(o => o.cb([{ isIntersecting: true }]));   /* he only stands at the foot of the page */
  {
    const NEU = boot(null, 'https://www.neu.ac/', ['game/sans.js']);
    const w = NEU.__w, doc = w.document;
    let lastPos = null, pose = '', swung = false;
    NEU.sword = { setScreenPos(x, y) { lastPos = { x, y }; }, setPose(p) { pose = p; }, setBoost() {}, show() {}, hide() {}, materialise() {}, setHilt() {}, swing(hit, done) { swung = true; hit(); done(); }, breakApart() {} };
    toFoot(w);
    doc.getElementById('sansBtn').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    ok('P2-9 sword: spawn lands stuck', await until(() => pose === 'stuck'));
    const swordEl = doc.getElementById('sword');
    swordEl.dispatchEvent(key(w, 'Enter'));
    ok('P2-9 sword: Enter pickup rides the hand', await until(() => lastPos && lastPos.x === w.innerWidth / 2 && lastPos.y === w.innerHeight - 76));
    for (let i = 0; i < 17; i++) w.dispatchEvent(key(w, 'ArrowLeft'));
    for (let i = 0; i < 25; i++) w.dispatchEvent(key(w, 'ArrowUp'));
    ok('P2-9 sword: arrows move the aim point onto sans', await until(() => lastPos && lastPos.x < 200 && lastPos.y < 200));
    swordEl.dispatchEvent(key(w, 'Enter'));
    ok('P2-9 sword: Enter swings at the aim (lands)', await until(() => swung));
  }
  {
    const NEU = boot(null, 'https://www.neu.ac/', ['game/sans.js']), w = NEU.__w, doc = w.document, H = 5000;
    for (const el of [doc.documentElement, doc.body]) Object.defineProperty(el, 'scrollHeight', { value: H, configurable: true });
    for (const k of ['scrollY', 'pageYOffset']) Object.defineProperty(w, k, { value: H - w.innerHeight, configurable: true });
    let pos = null, pose = '';
    NEU.sword = { setScreenPos(x, y) { pos = { x, y }; }, setPose(p) { pose = p; }, setBoost() {}, show() {}, hide() {}, materialise() {}, setHilt() {}, swing() {}, breakApart() {} };
    toFoot(w);
    doc.getElementById('sansBtn').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await until(() => pose === 'stuck');
    const swordEl = doc.getElementById('sword');
    swordEl.dispatchEvent(key(w, 'Enter')); await until(() => pose === 'held');
    swordEl.dispatchEvent(key(w, 'Enter'));
    ok('sword: a miss at the foot of the page lands on the page, not past its end', await until(() => pose === 'stuck') && pos.y > 0 && pos.y < w.innerHeight, JSON.stringify(pos));
  }
  {
    const NEU = boot(null, 'https://www.neu.ac/', ['game/sans.js']);
    const w = NEU.__w, doc = w.document;
    Object.defineProperty(w.document.documentElement, 'scrollHeight', { value: 5000, configurable: true });
    Object.defineProperty(w.document.body, 'scrollHeight', { value: 5000, configurable: true });
    NEU.doorScreenPos = () => ({ x: w.innerWidth / 2, y: 200, r: 40 });
    NEU.tvBreakable = () => false;
    NEU.devSkip();
    await until(() => !doc.getElementById('keyObj').hidden);
    const kel = doc.getElementById('keyObj');
    kel.dispatchEvent(key(w, 'Enter'));
    for (let i = 0; i < 20; i++) w.dispatchEvent(key(w, 'ArrowUp'));
    ok('P2-9 key: arrows aim the carried key upward', await until(() => { const m = /translate3d\(\s*(-?\d+)px,\s*(-?\d+)px/.exec(kel.style.transform); return m && +m[2] < 300; }));
    kel.dispatchEvent(key(w, 'Enter'));
    ok('P2-9 key: Enter throws the aimed key into the door (panel opens)', await until(() => !doc.getElementById('panel').hidden));
  }
}

console.log('\n7. Mobile virtual touch controller (NEU.touch)');
{
  const NEU = boot(null, 'https://www.neu.ac/', ['core/quest.js', 'core/save.js', 'core/keys.js', 'core/kernel.js', 'core/touch.js', 'core/settings.js']);
  const w = NEU.__w, doc = w.document;
  const pe = (type, init) => {
    const ev = new w.Event(type, { bubbles: true, cancelable: true });
    Object.assign(ev, init || {});
    return ev;
  };
  ok('touch: hidden on non-touch desktop in auto mode', !NEU.touch.isEnabled() && !NEU.touch.isVisible());

  /* First real touch event activates auto mode cleanly */
  w.dispatchEvent(pe('pointerdown', { pointerType: 'touch' }));
  const root = doc.getElementById('neuTouch');
  ok('touch: auto-enables on first touch and starts collapsed on landing', !!root && NEU.touch.isEnabled() && NEU.touch.isVisible() && root.getAttribute('data-state') === 'dock' && NEU.touch.context() === 'landing');

  /* Scene context adaptation (plat, boss, rhythm lanes -> break dodge -> cast menu, quiz, photo) */
  NEU.kernel.push('plat'); NEU.touch.refresh();
  const aBtn = root.querySelector('.nt__btn--a');
  const bBtn = root.querySelector('.nt__btn--b');
  const xBtn = root.querySelector('.nt__btn--x');
  ok('touch: plat expands pad with JUMP/DASH/GRAB slots', root.getAttribute('data-state') === 'full' && NEU.touch.context() === 'plat' && aBtn.querySelector('.nt__btn-lbl').textContent === 'JUMP' && bBtn.querySelector('.nt__btn-lbl').textContent === 'DASH' && xBtn.querySelector('.nt__btn-lbl').textContent === 'GRAB');

  NEU.kernel.replace('scal'); NEU.touch.refresh();
  ok('touch: boss scene switches to FIRE/DASH/FOCUS/MENU', NEU.touch.context() === 'boss' && aBtn.querySelector('.nt__btn-lbl').textContent === 'FIRE');

  /* Synthetic dispatch works even with custom keybinds (rebind z -> k) */
  const seen = [];
  const onDown = e => seen.push('+' + e.key);
  const onUp = e => seen.push('-' + e.key);
  w.addEventListener('keydown', onDown);
  w.addEventListener('keyup', onUp);
  NEU.keys.set('z', 'k');
  aBtn.dispatchEvent(pe('pointerdown', { pointerId: 11, clientX: 120, clientY: 120 }));
  aBtn.dispatchEvent(pe('pointerup', { pointerId: 11 }));
  ok('touch: FIRE button routes through NEU.keys rebinds to emit z down+up', seen.includes('+z') && seen.includes('-z'), JSON.stringify(seen));
  NEU.keys.reset();

  /* Shift lock holds Shift until toggled off or released by non-shift scene / blur */
  seen.length = 0;
  NEU.touch.toggleShiftLock(true);
  ok('touch: Shift lock presses and holds Shift', seen.includes('+Shift') && NEU.touch.held().includes('Shift'));
  NEU.kernel.replace('deck'); NEU.touch.refresh();
  ok('touch: switching to menu scene auto-releases Shift lock', seen.includes('-Shift') && !NEU.touch.held().includes('Shift') && NEU.touch.context() === 'menu');

  /* Rhythm 4-lane simultaneous multi-touch chord + automatic break-dodge switch */
  NEU.rhythm = { state: { mode: 'play', brk: '' }, cast: { isOpen: false } };
  NEU.kernel.replace('rhythm'); NEU.touch.refresh();
  ok('touch: rhythm defaults to 4-lane multi-touch mode', NEU.touch.context() === 'rhythm-lanes');
  const bar = root.querySelector('.nt__lanes');
  const laneL = root.querySelector('.nt__lane--0');
  const laneR = root.querySelector('.nt__lane--3');
  const origEfp = doc.elementFromPoint;
  doc.elementFromPoint = x => (x < 200 ? laneL : laneR);
  seen.length = 0;
  bar.dispatchEvent(pe('pointerdown', { pointerId: 21, clientX: 50, clientY: 10 }));
  bar.dispatchEvent(pe('pointerdown', { pointerId: 22, clientX: 300, clientY: 10 }));
  ok('touch: rhythm 4-lane supports simultaneous multi-touch chords (Left + Right)', NEU.touch.held().includes('ArrowLeft') && NEU.touch.held().includes('ArrowRight'));
  bar.dispatchEvent(pe('pointerup', { pointerId: 21 }));
  ok('touch: releasing one chord finger keeps the other lane held', !NEU.touch.held().includes('ArrowLeft') && NEU.touch.held().includes('ArrowRight'));
  NEU.rhythm.state = { mode: 'break', brk: 'dodge' };
  NEU.touch.refresh();
  ok('touch: rhythm break-dodge releases lane holds and morphs to dodge stick', NEU.touch.context() === 'rhythm-dodge' && NEU.touch.held().length === 0);
  NEU.rhythm.cast.isOpen = true;
  NEU.touch.refresh();
  ok('touch: rhythm cast menu morphs to menu pad', NEU.touch.context() === 'menu');
  doc.elementFromPoint = origEfp;

  /* Quiz + photoMode contexts (auto-detected by poll timer without manual refresh) */
  NEU.kernel.replace('quiz');
  await CLK.advance(160);
  ok('touch: poll auto-switches to quiz A/B/C/D buttons', NEU.touch.context() === 'quiz' && aBtn.querySelector('.nt__btn-lbl').textContent === 'A');
  NEU.kernel.replace('photoMode'); NEU.touch.refresh();
  ok('touch: photoMode maps pan/zoom/save controls', NEU.touch.context() === 'photo' && aBtn.querySelector('.nt__btn-lbl').textContent === 'SAVE');

  /* Modal suppression + blur safety + Settings prefs */
  NEU.kernel.replace('engine'); NEU.touch.refresh();
  NEU.touch.toggleShiftLock(true);
  NEU.settings.open(); NEU.touch.refresh();
  ok('touch: opening Settings hides touch pad and releases held keys', !NEU.touch.isVisible() && NEU.touch.held().length === 0);
  NEU.settings.close(); NEU.touch.refresh();
  ok('touch: closing Settings restores touch pad', NEU.touch.isVisible());
  NEU.touch.setLayout('dpad'); NEU.touch.setSize('l'); NEU.touch.setOpacity('low'); NEU.touch.setMode('on');
  ok('touch: layout/size/opacity/mode persist and reflect on DOM',
     root.getAttribute('data-layout') === 'dpad' && root.getAttribute('data-size') === 'l' && root.getAttribute('data-op') === 'low' &&
     NEU.save.flag('opt_touchLayout') === 'dpad' && NEU.save.flag('opt_touch') === 'on');

  /* QoL: haptics toggle, L/R swap, double-tap Shift lock, swipe drawer, draggable positions */
  let vibCount = 0;
  w.navigator.vibrate = () => { vibCount++; return true; };
  NEU.touch.setHaptics(false);
  aBtn.dispatchEvent(pe('pointerdown', { pointerId: 31 }));
  aBtn.dispatchEvent(pe('pointerup', { pointerId: 31 }));
  ok('touch QoL: haptics off suppresses vibrate', vibCount === 0 && NEU.save.flag('opt_touchHaptics') === 'off');
  NEU.touch.setHaptics(true);
  aBtn.dispatchEvent(pe('pointerdown', { pointerId: 32 }));
  aBtn.dispatchEvent(pe('pointerup', { pointerId: 32 }));
  ok('touch QoL: haptics on vibrates on press', vibCount > 0 && NEU.save.flag('opt_touchHaptics') === 'on');

  NEU.touch.setSwap(true);
  ok('touch QoL: side swap sets data-swap=1 and persists', root.getAttribute('data-swap') === '1' && NEU.save.flag('opt_touchSwap') === 'swap');
  NEU.touch.setSwap(false);

  /* Double-tap Shift button toggles Shift lock hands-free */
  NEU.kernel.replace('boss' in NEU ? 'scal' : 'plat'); NEU.touch.refresh();
  const shiftBtn = root.querySelector('.nt__btn--x');
  shiftBtn.dispatchEvent(pe('pointerdown', { pointerId: 41 }));
  shiftBtn.dispatchEvent(pe('pointerup', { pointerId: 41 }));
  shiftBtn.dispatchEvent(pe('pointerdown', { pointerId: 42 }));
  shiftBtn.dispatchEvent(pe('pointerup', { pointerId: 42 }));
  ok('touch QoL: double-tap Shift button locks Shift', NEU.touch.held().includes('Shift'));
  NEU.touch.toggleShiftLock(false);

  /* Swipe down on top bar opens drawer; swipe up on drawer closes it */
  const topBar = root.querySelector('.nt__top');
  const drawer = root.querySelector('.nt__drawer');
  topBar.dispatchEvent(pe('pointerdown', { pointerId: 51, clientX: 180, clientY: 16 }));
  topBar.dispatchEvent(pe('pointermove', { pointerId: 51, clientX: 180, clientY: 60 }));
  topBar.dispatchEvent(pe('pointerup', { pointerId: 51 }));
  ok('touch QoL: swipe down on top bar opens More drawer', !drawer.hidden);
  drawer.dispatchEvent(pe('pointerdown', { pointerId: 52, clientX: 180, clientY: 100 }));
  drawer.dispatchEvent(pe('pointermove', { pointerId: 52, clientX: 180, clientY: 50 }));
  drawer.dispatchEvent(pe('pointerup', { pointerId: 52 }));
  ok('touch QoL: swipe up on drawer closes it', drawer.hidden);

  /* Draggable edit mode saves cluster offset and blocks game keys while editing */
  const leftZone = root.querySelector('.nt__left');
  NEU.touch.setEditMode(true);
  seen.length = 0;
  aBtn.dispatchEvent(pe('pointerdown', { pointerId: 61 }));
  ok('touch QoL: edit mode suppresses game key emissions', seen.length === 0 && root.getAttribute('data-edit') === '1');
  leftZone.dispatchEvent(pe('pointerdown', { pointerId: 62, clientX: 100, clientY: 100 }));
  leftZone.dispatchEvent(pe('pointermove', { pointerId: 62, clientX: 130, clientY: 85 }));
  leftZone.dispatchEvent(pe('pointerup', { pointerId: 62 }));
  const savedPos = NEU.save.flag('opt_touchPos');
  const okKey = w.innerWidth > w.innerHeight ? 'l' : 'p';
  ok('touch QoL: dragging left pad persists offset for current orientation', !!(savedPos && savedPos[okKey] && (savedPos[okKey].lx !== 0 || savedPos[okKey].ly !== 0)), JSON.stringify(savedPos));
  NEU.touch.resetPositions();
  const rstPos = NEU.save.flag('opt_touchPos');
  ok('touch QoL: resetPositions zeroes saved offsets', !!(rstPos && rstPos[okKey] && rstPos[okKey].lx === 0 && rstPos[okKey].ly === 0));
  NEU.touch.setEditMode(false);

  NEU.touch.setMode('off');
  ok('touch: off mode hides pad even on touch devices', !NEU.touch.isEnabled() && !NEU.touch.isVisible());
  w.removeEventListener('keydown', onDown);
  w.removeEventListener('keyup', onUp);
}
ok('the virtual clock really ran', CLK.moved());
console.log(fail ? 'SOME FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
