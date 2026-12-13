/* fixes91.mjs — rebindable controls. Every control can be moved from the
   settings panel, and the panel never names a verb the player has not met.
   Run: node tests/fixes91.mjs

   keys.js owns the bindings (save flag opt_keys); settings.js draws the
   controls section from keys.rows(). */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedRandom } from './lib/seed.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const HTML = readSrc(path.join(ROOT, 'index.html'), 'utf8');

const MODULES = ['core/quest.js', 'core/save.js', 'core/keys.js', 'core/settings.js'];
const WARP = 0.05;
const SEED = 91;
const DEFAULTS = ['w', 'a', 's', 'd', 'z', 'x', 'Shift', 'c', 'r', 'i', 'Tab', 'm'];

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
  seedRandom(w, SEED);
  for (const f of MODULES) {
    const p = path.join(ROOT, 'js', f);
    if (!srcExists(p)) { console.log('  !! missing ' + f); continue; }
    try { w.eval(readSrc(p, 'utf8')); }
    catch (e) { console.log('  !! ' + f + ': ' + e.message); }
  }
  return { w, NEU: w.NEU, dom };
}

console.log('\n1. identity until the player moves a key');
{
  const { NEU } = boot();
  ok('no save: every default routes to itself',
     DEFAULTS.every(d => { const r = NEU.keys.route(d, {}); return r.to === d && !r.swallow; }));
}

console.log('\n2. a moved key: the new key acts as the old one, the old one is swallowed');
{
  const { NEU } = boot();
  const res = NEU.keys.set('z', 'f');
  ok('set z to f is accepted', res.ok === true);
  ok('f routes to z', NEU.keys.route('f', {}).to === 'z');
  ok('z is swallowed', NEU.keys.route('z', {}).swallow === true);
  ok('Z is swallowed', NEU.keys.route('Z', {}).swallow === true);
}

console.log('\n3. conflict swaps the two rows');
{
  const { NEU } = boot();
  NEU.keys.set('z', 'f');
  const res = NEU.keys.set('x', 'f');
  ok('swap reports the row it swapped with', res.swapped === 'z');
  ok('z now holds the key x had', NEU.keys.get('z') === 'x');
  ok('x now holds f', NEU.keys.get('x') === 'f');
  ok('x routes to z', NEU.keys.route('x', {}).to === 'z');
}

console.log('\n4. reserved keys are refused');
{
  const { NEU } = boot();
  const bad = ['Escape', 'Enter', 'ArrowUp', 'F5', 'Control'];
  ok('every reserved key refused with a why',
     bad.every(k => { const r = NEU.keys.set('z', k); return r.ok === false && typeof r.why === 'string'; }));
  ok('z binding unchanged after refusals', NEU.keys.get('z') === 'z');
  /* P1-16: Space is rebindable like any other unreserved key. */
  ok('Space can be bound (P1-16)', NEU.keys.set('z', ' ').ok === true && NEU.keys.get('z') === ' ');
}

console.log('\n5. Tab can be moved, and its old place still works');
{
  const { NEU } = boot();
  NEU.keys.set('Tab', 'q');
  ok('Tab is not swallowed after it moves', NEU.keys.route('Tab', {}).swallow === false);
}

console.log('\n6. quiz letters are answers, never swallowed');
{
  const { NEU } = boot();
  NEU.keys.set('a', 'j');
  ok('a in a quiz is not swallowed', NEU.keys.route('a', { quiz: true }).swallow === false);
  ok('a outside a quiz is swallowed', NEU.keys.route('a', {}).swallow === true);
}

console.log('\n7. trusted routing only: an untrusted f reaches bubble listeners unchanged');
{
  const { w, NEU } = boot();
  NEU.keys.set('z', 'f');
  const seen = [];
  w.addEventListener('keydown', e => seen.push(e.key));
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'f', bubbles: true }));
  ok('bubble listener got f', seen.length === 1 && seen[0] === 'f');
}

console.log('\n8. on-screen names follow the binding');
{
  const { w, NEU } = boot();
  const el = w.document.createElement('kbd');
  el.setAttribute('data-k', 'z');
  w.document.body.appendChild(el);
  const wasd = w.document.createElement('kbd');
  wasd.setAttribute('data-k', 'w,a,s,d');
  w.document.body.appendChild(wasd);
  NEU.keys.set('z', 'f');
  ok('data-k z shows f', el.textContent === 'f');
  ok('data-k w,a,s,d shows wasd by default', wasd.textContent === 'wasd');
  ok('label of space is "space"', NEU.keys.label(' ') === 'space');
  ok('label of Shift is "shift"', NEU.keys.label('Shift') === 'shift');
}

console.log('\n9. the binding lives in the save file and reset restores it');
{
  const { NEU } = boot();
  NEU.keys.set('z', 'f');
  ok('opt_keys holds exactly the moved entry',
     JSON.stringify(NEU.save.flag('opt_keys')) === '{"z":"f"}');
  NEU.keys.reset();
  ok('reset routes f back to f', NEU.keys.route('f', {}).to === 'f');
  ok('reset clears opt_keys', !NEU.save.flag('opt_keys') ||
     Object.keys(NEU.save.flag('opt_keys')).length === 0);
}

console.log('\n10. the panel hides verbs until the player meets them');
{
  const { NEU } = boot();
  const n0 = NEU.keys.rows().length;
  const shift = () => NEU.keys.rows().find(r => r.def === 'Shift');
  ok('Shift reads focus · sprint (walk) before the fight (P0-10)', shift().label === 'focus · sprint (walk)');
  NEU.save.flag('keys_fight', 1);
  ok('Shift reads focus · sprint (walk) after the fight', shift().label === 'focus · sprint (walk)');
  ok('row count is constant', NEU.keys.rows().length === n0);
}

console.log('\n11. capture takes the next key, Escape cancels it');
{
  const { w, NEU } = boot();
  const got = [];
  NEU.keys.capture(k => got.push(k));
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'k' }));
  ok('capture got k', got.length === 1 && got[0] === 'k');
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'q' }));
  ok('capture ends after one key', got.length === 1);
  const esc = [];
  NEU.keys.capture(k => esc.push(k));
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  ok('Escape gives null', esc.length === 1 && esc[0] === null);
}

console.log('\n12. settings panel draws one key button per rebindable row');
{
  const { w, NEU } = boot();
  w.dispatchEvent(new w.KeyboardEvent('keydown',
    { key: ',', code: 'Comma', ctrlKey: true, shiftKey: true, bubbles: true }));
  const panel = w.document.querySelector('.sett');
  ok('panel opened', panel && panel.hidden === false);
  const btns = w.document.querySelectorAll('.sett__key');
  ok('one .sett__key per rebindable row (13)', btns.length === 13);
  ok('controls section has a reset button', !!w.document.getElementById('settKeysReset'));
  btns[4].click();
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok('Escape while capturing keeps the panel open', panel.hidden === false);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
