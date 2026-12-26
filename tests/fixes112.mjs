/* fixes112.mjs — SCal lasers respect the player's dash i-frames. */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import { installGfxStub } from './lib/gfx-stub.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedRandom } from './lib/seed.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (name, condition) => {
  if (condition) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
};
const HTML = readSrc(path.join(ROOT, 'index.html'), 'utf8');
const MODULES = [
  'core/quest.js', 'core/save.js', 'core/juice.js', 'core/danmaku.js',
  'data/sheets.js', 'core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js',
  'game/sword.js', 'game/sans.js', 'game/bullet.js', 'game/dark.js',
  'act4/act4.js', 'act4/rooms-a.js', 'act4/rooms-d.js', 'core/rand.js', 'act4/scal-attacks.js',
  'act4/boss-scal.js', 'act4/scal-worm.js', 'act4/scal-seekers.js', 'act4/rooms-g.js', 'act4/storm.js',
  'act4/quiz.js', 'core/anim.js', 'act4/merchant-score.js', 'act4/rhythm-art.js', 'act4/rhythm.js', 'act4/craft.js', 'act4/boss-polt.js',
  'act4/crack.js', 'game/deck.js', 'core/music.js', 'core/perf.js',
  'core/settings.js', 'core/dev.js'
];

function boot() {
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: 'https://www.neu.ac/',
                                runScripts: 'outside-only' });
  const w = dom.window;
  installGfxStub(w);
  w.document.querySelectorAll('noscript').forEach(n => n.remove());
  const st = w.setTimeout.bind(w), si = w.setInterval.bind(w);
  w.setTimeout = (f, ms, ...a) => st(f, (ms || 0) * 0.05, ...a);
  w.setInterval = (f, ms, ...a) => si(f, Math.max(1, (ms || 0) * 0.05), ...a);
  w.IntersectionObserver = class { constructor() {} observe() {} disconnect() {} };
  w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  w.AudioContext = class {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; }
    resume() {}
    createOscillator() { return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, detune: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} }, connect() {} }; }
    createBufferSource() { return { connect() {}, start() {}, stop() {} }; }
    createBiquadFilter() { return { frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; }
    createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
  };
  w.webkitAudioContext = w.AudioContext;
  w.HTMLMediaElement.prototype.play = () => Promise.resolve();
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
    get(_, k) {
      if (k === 'canvas') return {};
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (typeof k === 'string') return () => {};
      return undefined;
    },
    set() { return true; }
  });
  w.scrollTo = () => {};
  w.requestAnimationFrame = cb => w.setTimeout(() => cb(Date.now()), 16);
  w.Element.prototype.getBoundingClientRect = () =>
    ({ left: 100, top: 100, right: 146, bottom: 146, width: 46, height: 46, x: 100, y: 100 });
  seedRandom(w, 112);
  for (const f of MODULES) {
    const p = path.join(ROOT, 'js', f);
    if (srcExists(p)) w.eval(readSrc(p, 'utf8'));
  }
  return { w, NEU: w.NEU, dom };
}

function laserCase(dashI) {
  const { NEU, dom } = boot();
  NEU.scal.invincible(true);
  NEU.scal.open();
  NEU.scal.simulate(3);
  NEU.scal.arm(350, 300, 100, 100);
  NEU.scal.invincible(false);
  NEU.scal.setHp(3);
  NEU.scal.feel.dashI = dashI;
  NEU.scalAtk.lasers().length = 0;
  NEU.scalAtk.bolts().length = 0;
  NEU.scalAtk.rend().length = 0;
  NEU.scalAtk.bones().length = 0;
  NEU.scalAtk.lava().length = 0;
  const frame = NEU.scalAtk.frame();
  NEU.scalAtk.lasers().push({ x: 300, y: 300, a: 0, len: 100, at: frame, end: frame + 60 });
  NEU.scal.simulate(1 / 60);
  const hp = NEU.scal.soulHP;
  NEU.scal.close();
  dom.window.close();
  return hp;
}

console.log('SCal laser collision');
ok('active laser damages the soul outside a dash', laserCase(0) === 2);
ok('active laser does not damage during dash i-frames', laserCase(0.4) === 3);

const boss = readSrc(path.join(ROOT, 'js/act4/boss-scal.js'), 'utf8');
const attacks = readSrc(path.join(ROOT, 'js/act4/scal-attacks.js'), 'utf8');
ok('attack adapter exposes current dash i-frames', /dashI: function \(\) \{ return F\.dashI; \}/.test(boss));
/* hollow telegraph: marks.lane is called before the laser fires with half-width 7 (matching laserHit) */
{
  const { NEU, dom } = boot();
  NEU.scal.invincible(true);
  NEU.scal.open();
  NEU.scal.simulate(3);
  NEU.scal.arm(350, 300, 100, 100);
  NEU.scalAtk.lasers().length = 0;
  const frame = NEU.scalAtk.frame();
  NEU.scalAtk.lasers().push({ x: 300, y: 300, a: 0, len: 100, at: frame + 15, end: frame + 60 });
  const lanes = [], rays = [];
  const sc = {
    marks: {
      lane(x0, y0, x1, y1, half, k, safe) { lanes.push({ x0, y0, x1, y1, half, k, safe }); },
      ring() {}, rect() {}, fan() {}, curve() {}, scar() {}, seal() {}, eye() {}, bone() {}, ledge() {}, blue() {}
    },
    beams: {
      ray(x0, y0, x1, y1, half, o) { rays.push({ x0, y0, x1, y1, half, o }); },
      giant() {}, pillar() {}, bolt() {}, cut() {}, lava() {}, ceiling() {}, veil() {}
    }
  };
  NEU.scalAtk.drawPixi(sc);
  ok('the laser warning outlines the hurt band (half === 7) before firing',
     lanes.some(l => l.half === 7) && rays.length === 0);
  NEU.scal.close();
  dom.window.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
