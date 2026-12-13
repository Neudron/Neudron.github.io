/* fixes186.mjs: final-finish batch 1, the telegraph rubric over every attack.
   Run: node tests/fixes186.mjs

   Every attack of every pool shows a telegraph at least 24 frames (0.4 s)
   before its first hurting thing, at phase 0 and phase 2. Excluded, with
   the reason: the final all-out has none by spec 3B; the summons and the
   transition are invulnerable set pieces with their own checks; the shadow
   flames fly a visible 32 f to their ringed burst point. */
import { readSrc, srcExists } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedRandom } from './lib/seed.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const HTML = readSrc(path.join(ROOT, 'index.html'), 'utf8');
const MODULES = [
  'core/quest.js', 'core/save.js', 'core/keys.js', 'core/juice.js', 'core/danmaku.js',
  'data/sheets.js', 'core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js',
  'act4/act4.js', 'core/rand.js', 'act4/scal-attacks.js', 'act4/boss-scal.js', 'act4/scal-worm.js',
  'act4/scal-seekers.js', 'core/settings.js', 'core/keys.js'
];
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
function boot(store) {
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: 'https://www.neu.ac/', runScripts: 'outside-only' });
  const w = dom.window;
  w.document.querySelectorAll('noscript').forEach(n => n.remove());
  const st = w.setTimeout.bind(w), si = w.setInterval.bind(w);
  w.setTimeout  = (f, ms, ...a) => st(f, (ms || 0) * 0.05, ...a);
  w.setInterval = (f, ms, ...a) => si(f, Math.max(1, (ms || 0) * 0.05), ...a);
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
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop: () => {} });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (typeof k === 'string') return () => {};
      return undefined;
    }, set() { return true; }
  });
  w.scrollTo = () => {};
  w.requestAnimationFrame = cb => w.setTimeout(() => cb(Date.now()), 16);
  w.Element.prototype.getBoundingClientRect = () =>
    ({ left: 100, top: 100, right: 146, bottom: 146, width: 46, height: 46, x: 100, y: 100 });
  seedRandom(w, 185);
  if (store) for (const k of Object.keys(store)) w.localStorage.setItem(k, store[k]);
  for (const f of MODULES) {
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
const SPECIAL = new Set(['ArenaShrinkFlameWalls', 'SummonSepulcher', 'SummonBrothers', 'SummonSeekers', 'PhaseTransition',
                         'ShadowDemon_ReleaseExplodingShadowBlasts']);
function fresh(store) {
  const NEU = boot(store);
  NEU.scal.invincible(true);
  NEU.scal.open();
  NEU.scal.simulate(3.0);
  return NEU;
}
console.log('\n1. every attack telegraphs at least 24 frames before it hurts');
{
  const NEU = fresh(), S = NEU.scal, A = NEU.scalAtk;
  const names = [].concat.apply([], A.pools).filter((n, i, a) => a.indexOf(n) === i && !SPECIAL.has(n));
  names.push('DesperationPhase');
  const bad = [];
  let checked = 0;
  for (const L of [0, 2]) for (const name of names) {
    S.open(); S.simulate(3.0);
    S.force(name); A.setLevel(L); S.force(name);
    let teleAt = -1, harmAt = -1;
    for (let f = 0; f < 900 && S.attack === name && harmAt < 0; f++) {
      S.simulate(1 / 60);
      const fr = A.frame();
      const bm = A.beam();
      const tele = A.debug.warns.length + A.teles().length + A.hexes().length + (A.lanes() ? 1 : 0) +
        A.lasers().filter(l => fr < l.at).length + A.rend().filter(r => r.phase === 'tele').length +
        A.bolts().filter(b => fr < b.at).length + A.bones().filter(b => fr < b.at).length +
        A.lava().filter(b => fr < b.at).length + (bm && bm.phase === 'charge' ? 1 : 0);
      const harm = S.bullets.length + A.lasers().filter(l => fr >= l.at).length + A.rend().filter(r => r.phase !== 'tele').length +
        A.bolts().filter(b => fr >= b.at).length + A.bones().filter(b => fr >= b.at).length +
        A.lava().filter(b => fr >= b.at).length + (bm && bm.phase !== 'charge' ? 1 : 0);
      if (teleAt < 0 && tele > 0) teleAt = f;
      if (harm > 0) harmAt = f;
    }
    checked++;
    const lead = harmAt < 0 ? 999 : (teleAt < 0 ? -1 : harmAt - teleAt);
    if (lead < 24) bad.push(name + '@L' + L + ' lead ' + lead);
  }
  ok('all ' + checked + ' attack runs show a telegraph >= 24 f ahead of their first hurt' + (bad.length ? ' (' + bad.join(', ') + ')' : ''), bad.length === 0);
}


console.log('\n2. scal fight debug logs (stub NEU.debugger capture)');
{
  const NEU = boot(), S = NEU.scal, A = NEU.scalAtk, w = NEU.__w;
  const seen = [];
  NEU.debugger = { log: (k, m) => seen.push(k + ' ' + m), transition: (t) => seen.push('transition ' + t) };
  const has = (re) => seen.some(s => re.test(s));
  S.invincible(true); S.open(); S.simulate(3.0);
  ok('debug log: open + intro end + transition captured', has(/open tier=/) && has(/mode -> wall/) && has(/^transition /));
  S.open();
  ok('debug log: shortened re-entry intro logged as intro skip', has(/intro skip/));
  S.simulate(3.0);
  A.gate(0.7);
  ok('debug log: gate pending carries hp frac and current attack', has(/gate pending lvl=1 hp=70% attack=\S+/));
  A.setLevel(2);
  ok('debug log: phase/setLevel carry hp frac and attack name', has(/phase 2 look .*hp=/) && has(/setLevel 2 attack=\S+/));
  if (NEU.scalWorm) NEU.scalWorm.spawn(200, 200);
  if (NEU.scalSeekers) NEU.scalSeekers.spawn();
  ok('debug log: worm spawn/act and seekers spawn captured', has(/worm spawn/) && has(/worm act ->/) && has(/seekers spawn n=10/));
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z' }));
  w.dispatchEvent(new w.KeyboardEvent('keyup', { key: 'z' }));
  ok('debug log: charge start/release captured', has(/charge start/) && has(/charge release held=/));
  w.dispatchEvent(new w.Event('blur'));
  w.dispatchEvent(new w.KeyboardEvent('keyup', { key: 'z' }));
  ok('debug log: pause keeps charge (release suppressed while paused)', has(/charge release suppressed \(paused, kept\)/) || has(/pause open charging=/));
  S.invincible(false);
  for (let i = 0; i < 40 && !S.dying; i++) S.hurtSoul();
  w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z' }));
  ok('debug log: deathFirst beat + buffered retry captured', has(/death beat first deathFirst=true/) && has(/death beat buffered retry/));
  S.close();
  ok('debug log: close captured', has(/close tier=/));
  const N2 = boot(), seen2 = [];
  N2.debugger = { log: (k, m) => seen2.push(k + ' ' + m), transition: (t) => seen2.push('transition ' + t) };
  N2.scal.invincible(true); N2.scal.open(); N2.scal.win();
  ok('debug log: win card carries tier (no hitsTaken field in fight)', seen2.some(s => /win card tier=/.test(s)));
  N2.scal.close();
  ok('debug log: win-path close captured', seen2.some(s => /close tier=/.test(s)));
}
console.log('\n3. P2-3 beat grid (music bpm drives break + telegraph lengths)');
{
  const NEU = boot(), A = NEU.scalAtk, S = NEU.scal;
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  NEU.music = { tracks: { scal: { bpm: 148 } }, track: 'scal' };
  ok('P2-3: break beat is a quarter note at 148 bpm (60/148)', near(S.gridBeat(), 60 / 148));
  ok('P2-3: teleT snaps to whole 16th steps (148 bpm: 30 f, 24 f)', A.kit.teleT(30) === 30 && A.kit.teleT(24) === 24);
  NEU.music = { tracks: { scal: { bpm: 100 } }, track: 'scal' };
  ok('P2-3: break beat follows the live track (100 bpm -> 0.6 s)', near(S.gridBeat(), 0.6));
  ok('P2-3: teleT quantises to 16ths at 100 bpm (3 steps = 27 f)', A.kit.teleT(24) === 27 && A.kit.teleT(30) === 27);
  delete NEU.music;
  ok('P2-3: no music -> scal 148 fallback', near(S.gridBeat(), 60 / 148) && A.kit.teleT(30) === 30);
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
console.log(fail ? 'SOME FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
