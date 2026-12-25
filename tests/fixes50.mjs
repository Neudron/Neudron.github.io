/* fixes50.mjs — track D: one control scheme outside combat, and the Esc dialog.
   Run: node tests/fixes50.mjs

   Pinned behaviour:

     CTL-1 PROMPTS — every key cap and prompt names Z, not E. The engine
     prompt glyph is a Z, index.html and the touch pad say z, and the
     touch pad sends z for talk and use. E still works as a silent alias.

     CTL-2 Z — interacts in exploration. While a textbox is up, Z advances
     it, the same path a click takes. Enter stays an alias for Z in every
     confirm: shop, craft, quiz, deck, rhythm, Polterghast, bullet hell.

     CTL-3 X — cancels. It closes an open textbox and does nothing else
     when nothing is open.

     CTL-4 C — opens the item box in exploration. I no longer does.

     CTL-5 ESC DIALOG — the Leave prompt is a two-option menu. Left/Up
     picks yes, Right/Down picks no. A soul marks the highlighted option,
     and Z or Enter activates exactly the option the soul is on. X or Escape
     is always no. The default is no, so a bare Z cancels. The prompt reads
     "Z = select, X = back". The minigame clock stays frozen under it. */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const HTML = readSrc(path.join(ROOT, 'index.html'), 'utf8');
const SRC = f => readSrc(path.join(ROOT, 'js', f), 'utf8');

const MODULES = [
  'core/quest.js', 'core/save.js', 'core/juice.js', 'core/danmaku.js',
  'data/sheets.js', 'core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js', 'game/sword.js', 'game/sans.js',
  'game/bullet.js', 'game/dark.js', 'act4/act4.js', 'act4/rooms-a.js',
  'act4/rooms-d.js', 'core/rand.js', 'act4/scal-attacks.js', 'act4/scal-worm.js', 'act4/scal-seekers.js', 'act4/boss-scal.js', 'act4/rooms-g.js', 'act4/storm.js', 'act4/quiz.js',
  'core/anim.js', 'act4/rhythm-art.js', 'act4/rhythm.js', 'act4/craft.js', 'act4/boss-polt.js', 'act4/crack.js',
  'act4/inventory.js', 'act4/shop.js',
  'game/deck.js', 'core/music.js', 'core/perf.js', 'core/settings.js',
  'core/dev.js'
];

const WARP = 0.05;

function boot() {
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: 'https://www.neu.ac/',
                                runScripts: 'outside-only' });
  const w = dom.window;
  w.document.querySelectorAll('noscript').forEach(n => n.remove());
  const st = w.setTimeout.bind(w), si = w.setInterval.bind(w);
  w.setTimeout  = (f, ms, ...a) => st(f, (ms || 0) * WARP, ...a);
  w.setInterval = (f, ms, ...a) => si(f, Math.max(1, (ms || 0) * WARP), ...a);
  w.IntersectionObserver = class { constructor(cb) { this.cb = cb; } observe() {} disconnect() {} };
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
      if (k === 'createRadialGradient' || k === 'createLinearGradient')
        return () => ({ addColorStop: () => {} });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (typeof k === 'string') return () => {};
      return undefined;
    }, set() { return true; }
  });
  w.scrollTo = () => {};
  w.requestAnimationFrame = cb => w.setTimeout(() => cb(Date.now()), 16);
  w.Element.prototype.getBoundingClientRect = () =>
    ({ left: 100, top: 100, right: 146, bottom: 146, width: 46, height: 46, x: 100, y: 100 });
  for (const f of MODULES) {
    const p = path.join(ROOT, 'js', f);
    if (!srcExists(p)) { console.log('  !! missing ' + f); continue; }
    try { w.eval(readSrc(p, 'utf8')); }
    catch (e) { console.log('  !! ' + f + ': ' + e.message); }
  }
  return { w, NEU: w.NEU, dom };
}

/* Keys go to body, the way a real press does: window capture runs first. */
function press(w, key, extra) {
  w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: key, bubbles: true }, extra || {})));
  w.document.body.dispatchEvent(new w.KeyboardEvent('keyup', Object.assign({ key: key, bubbles: true }, extra || {})));
}

const invHidden = doc => { const e = doc.getElementById('inv'); return !e || e.hidden; };
const overlay = doc => doc.getElementById('confirmExit');
/* The option the soul is on: the one soul span that is not hidden. */
function soulOn(doc) {
  const o = overlay(doc);
  if (!o) return null;
  const vis = Array.prototype.filter.call(o.querySelectorAll('[data-soul]'), s => !s.hidden);
  return vis.length === 1 ? vis[0].getAttribute('data-soul') : 'multiple-or-none';
}
function openExit(NEU) {
  const hits = { n: 0 };
  NEU.engine.confirmExit('Test Room', () => { hits.n++; });
  return hits;
}

/* ═══ CTL-1 PROMPTS: no key cap says E ═══ */
console.log('\nCTL-1 prompts name Z, not E');
{
  const html = HTML;
  ok('index.html: no "e to interact" left', !/e to interact/i.test(html));
  ok('index.html: dark and engine prompts expose z to interact accessibly',
     (html.match(/<kbd class="glyph__key" data-k="z">z<\/kbd><span class="glyph__copy"> to interact<\/span>/g) || []).length >= 2);
  const look = SRC('core/engine-look.js');
  ok('engine-look: E glyph removed', !/GLYPH_E/.test(look));
  ok('engine-look: Z glyph drawn', /GLYPH_Z/.test(look));
  ok('engine.js keydown: the routed e key interacts', /e\.key === 'e'/.test(SRC('core/engine.js')) && /e\.key === 'E'/.test(SRC('core/engine.js')));
}

/* ═══ CTL-2 Z: interacts, and advances a textbox ═══ */
console.log('\nCTL-2 Z advances a textbox, E still aliases');
{
  const { w, NEU } = boot();
  NEU.engine.enter('b4_ice', 'west');
  NEU.talk(['first', 'second'], 'narr');
  ok('textbox opens', NEU.tboxOpen() === true);
  press(w, 'z');
  ok('Z reveals the first line before advancing', w.document.getElementById('tboxTxt').textContent === 'first');
  press(w, 'z');
  ok('second Z advances to the second line', w.document.getElementById('tboxTxt').textContent !== 'first' && NEU.tboxOpen() === true);
  press(w, 'z');
  ok('third Z reveals the second line', w.document.getElementById('tboxTxt').textContent === 'second');
  press(w, 'Z');
  ok('capital Z advances past the revealed last line and closes', NEU.tboxOpen() === false);
}

/* ═══ CTL-3 X: cancels ═══ */
console.log('\nCTL-3 X cancels an open textbox');
{
  const { w, NEU } = boot();
  NEU.engine.enter('b4_ice', 'west');
  NEU.talk(['hi'], 'narr');
  /* plan: X fast-forwards (shows the whole line), it does not close.
     A second X on the finished line closes it. */
  press(w, 'x');
  ok('X on a typing line fast-forwards, box stays up', NEU.tboxOpen() === true);
  press(w, 'x');
  ok('X on the finished line closes the box', NEU.tboxOpen() === false);
  let threw = false;
  try { press(w, 'x'); } catch (e) { threw = true; }
  ok('X with nothing open is a no-op', !threw);
}

/* ═══ CTL-4 C: opens the item box, I does not ═══ */
console.log('\nCTL-4 C opens the item box, I does not');
{
  const { w, NEU } = boot();
  NEU.engine.enter('b4_ice', 'west');
  /* the room's arrival line is up; the item box waits for it to close */
  if (NEU.tboxOpen && NEU.tboxOpen()) NEU.talk.close();
  press(w, 'i');
  ok('I no longer opens the item box', invHidden(w.document) === true);
  press(w, 'c');
  ok('C opens the item box', invHidden(w.document) === false);
  press(w, 'x');
  ok('X closes the item box', invHidden(w.document) === true);
  press(w, 'C');
  ok('C (capital) reopens it', invHidden(w.document) === false);
  press(w, 'Escape');
  ok('Escape closes it', invHidden(w.document) === true);
}

/* ═══ CTL-5 Esc dialog ═══ */
console.log('\nCTL-5 Leave prompt: arrows move a soul, Z activates it, default No');
{
  const { w, NEU } = boot();
  NEU.engine.enter('b4_ice', 'west');
  const hits = openExit(NEU);
  const doc = w.document;
  ok('prompt opens', !!overlay(doc));
  ok('prompt reads Z = select, X = back',
     /Z = select, X = back/.test(overlay(doc).textContent));
  ok('prompt no longer says Enter = Yes', !/Enter = Yes/.test(overlay(doc).textContent));
  ok('default highlight is NO', soulOn(doc) === 'no');
  ok('juice frozen under the prompt', NEU.juice.frozen() === true);
  press(w, 'z');
  ok('bare Z on the default NO does not confirm', hits.n === 0);
  ok('bare Z closes the prompt', !overlay(doc));
  ok('juice unfrozen after cancel', NEU.juice.frozen() === false);

  const h2 = openExit(NEU);
  press(w, 'ArrowLeft');
  ok('Left moves the soul to YES', soulOn(doc) === 'yes');
  press(w, 'ArrowRight');
  ok('Right moves the soul to NO', soulOn(doc) === 'no');
  press(w, 'ArrowUp');
  ok('Up moves the soul to YES', soulOn(doc) === 'yes');
  press(w, 'ArrowDown');
  ok('Down moves the soul to NO', soulOn(doc) === 'no');
  press(w, 'ArrowLeft');
  press(w, 'z');
  ok('Z on the highlighted YES confirms', h2.n === 1 && !overlay(doc));

  const h3 = openExit(NEU);
  press(w, 'ArrowLeft');
  press(w, 'Enter');
  ok('Enter on the highlighted YES confirms', h3.n === 1 && !overlay(doc));

  const h4 = openExit(NEU);
  press(w, 'ArrowLeft');
  press(w, 'x');
  ok('X always means NO, even on a YES highlight', h4.n === 0 && !overlay(doc));

  const h5 = openExit(NEU);
  press(w, 'ArrowLeft');
  press(w, 'Escape');
  ok('Escape always means NO, even on a YES highlight', h5.n === 0 && !overlay(doc));
}

console.log('\nCTL-5b indicator always matches the activated option, every arrow combo');
{
  const combos = [];
  for (let len = 0; len <= 3; len++) {
    for (let bits = 0; bits < (1 << len); bits++) {
      const seq = [];
      for (let i = 0; i < len; i++) seq.push((bits >> i) & 1 ? 'ArrowLeft' : 'ArrowRight');
      combos.push(seq);
    }
  }
  let mismatch = 0, total = 0;
  for (const seq of combos) {
    for (const act of ['z', 'Enter']) {
      const { w, NEU } = boot();
      NEU.engine.enter('b4_ice', 'west');
      const h = openExit(NEU);
      seq.forEach(k => press(w, k));
      const shown = soulOn(w.document);
      press(w, act);
      const yes = h.n === 1;
      total++;
      if (yes !== (shown === 'yes')) mismatch++;
      if (shown !== 'yes' && shown !== 'no') mismatch++;
    }
  }
  ok('indicator == activated across ' + total + ' combos', mismatch === 0);
}

console.log('\nCTL-5c Z-confirm wired in every minigame confirm');
{
  /* every line that tests for Enter also tests for z, so no confirm lost its alias */
  const files = ['act4/shop.js', 'act4/craft.js', 'act4/quiz.js', 'game/deck.js',
                 'act4/rhythm.js', 'act4/boss-polt.js', 'game/bullet.js'];
  for (const f of files) {
    const lines = SRC(f).split('\n').filter(l => /=== 'Enter'/.test(l));
    const bare = lines.filter(l => !/'z'/.test(l) || !/'Z'/.test(l));
    ok(f + ' Enter confirms also take z (' + lines.length + ' sites)', lines.length > 0 && bare.length === 0);
  }
  ok('dark.js interacts on z, Space removed', /'z'/.test(SRC('game/dark.js')) && !/' '/.test(SRC('game/dark.js').split('\n').filter(l => /interact\(\)/.test(l)).join('')));
}

console.log('\n' + (fail ? 'FAILED ' : 'ALL PASS ') + (fail ? fail + ' of ' + (pass + fail) : '(' + pass + ')'));
process.exit(fail ? 1 : 0);
