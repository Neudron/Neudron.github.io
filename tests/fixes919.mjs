/* fixes919.mjs — VIP-12 visual research application.
   Run: node tests/fixes919.mjs   (needs jsdom)

   Proves, against the real danmaku.js + bullet.js in a real DOM:
     1. contrast maths — WCAG ratios for body/HUD text, indicators, bullets;
     2. bullet look — dark plate + hue body + pale core via the shared draw;
     3. hitbox honesty — tiny centred focus core, thin wider graze ring,
        bullets wiped and ~2 s shared i-frames at a phase boundary;
     4. z-order — decorative particles under bullets, small/fast on top;
     5. bar — segmented dividers, plated-gold invulnerable fill, percent.
   Local-only suite: tests/ is gitignored. */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installGfxStub } from './lib/gfx-stub.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const read = f => readSrc(path.join(ROOT, f), 'utf8');
const DAN = read('js/core/danmaku.js');
const BUL = read('js/game/bullet.js');

/* WCAG 2.x relative luminance and contrast ratio, hex only. */
const lum = hex => {
  const c = String(hex).replace('#', '').match(/../g).map(h => parseInt(h, 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const cr = (a, b) => {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const wait = ms => new Promise(r => setTimeout(r, ms));

const wins = [];
function boot() {
  const dom = new JSDOM(
    '<!doctype html><body><div id="bh"><canvas id="bhCanvas"></canvas>' +
    '<div id="bhMsg"></div><div id="bhLive"></div>' +
    '<button id="bhStart"></button><button id="bhQuit"></button></div></body>',
    { pretendToBeVisual: true, runScripts: 'outside-only', url: 'https://www.neu.ac/' });
  const w = dom.window;
  wins.push(w);
  w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.AudioContext = class {
    constructor() { this.state = 'running'; this.destination = {}; this.sampleRate = 44100; }
    get currentTime() { return 0; }
    createOscillator() { return { frequency: {}, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { value: 0 }, connect() {} }; }
    createBufferSource() { return { connect() {}, start() {}, stop() {} }; }
    createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; }
    createBuffer() { return { getChannelData: () => new Float32Array(64) }; }
  };
  w.HTMLMediaElement.prototype.play = () => Promise.resolve();
  w.innerWidth = 900; w.innerHeight = 640;
  w.requestAnimationFrame = cb => w.setTimeout(() => cb(w.performance.now()), 4);
  w.cancelAnimationFrame = id => w.clearTimeout(id);
  w.scrollTo = () => {};
  w.Element.prototype.getBoundingClientRect = () =>
    ({ left: 100, top: 100, right: 146, bottom: 146, width: 46, height: 46, x: 100, y: 100 });

  /* Recording 2D stub. It must NOT return null: bullet.js skips its whole
     module without a context. Fill/stroke/text are logged with their paint
     so draw order and bar colours can be read back. */
  const rec = [];
  w.__rec = rec;
  const state = { fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1,
                  lineWidth: 1, globalCompositeOperation: 'source-over', font: '' };
  const noop = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy(state, {
    get(t, k) {
      if (k === 'canvas') return {};
      if (['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth',
           'globalCompositeOperation', 'font'].indexOf(k) >= 0) return t[k];
      if (k === 'fillRect') return (x, y, ww, hh) =>
        rec.push({ op: 'fill', x, y, w: ww, h: hh, fill: t.fillStyle, alpha: t.globalAlpha });
      if (k === 'strokeRect') return (x, y, ww, hh) =>
        rec.push({ op: 'strokeRect', x, y, w: ww, h: hh, stroke: t.strokeStyle });
      if (k === 'arc') return (x, y, r) =>
        rec.push({ op: 'arc', x, y, r, stroke: t.strokeStyle, paint: t.fillStyle, alpha: t.globalAlpha });
      if (k === 'stroke') return () => rec.push({ op: 'stroke', stroke: t.strokeStyle });
      if (k === 'fillText') return (txt, x, y) =>
        rec.push({ op: 'text', text: String(txt), fill: t.fillStyle });
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createRadialGradient' || k === 'createLinearGradient')
        return () => ({ addColorStop: noop });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return typeof k === 'string' ? noop : undefined;
    },
    set(t, k, v) { t[k] = v; return true; }
  });

  installGfxStub(w);
  const errs = [];
  for (const f of ['core/danmaku.js', 'game/bullet.js']) {
    try { w.eval(read('js/' + f)); } catch (e) { errs.push(f + ': ' + e.message); }
  }
  return { w, NEU: w.NEU, errs };
}

console.log('\n1. contrast maths (WCAG 2.2, hex palettes)');
{
  ok('contrast helper: white on black is 21:1', Math.abs(cr('#FFFFFF', '#000000') - 21) < 0.01);
  const { w, NEU, errs } = boot();
  ok('danmaku + bullet load clean', errs.length === 0);
  if (errs.length) console.log('       ' + errs.join(' | '));
  const dm = NEU.danmaku, B = NEU.bullet;
  ok('one hitbox/graze authority exposed', typeof dm.soul.R === 'number' && typeof dm.GRAZE_R === 'number');

  for (const variant of [false, true]) {
    B.open({ variant: variant });
    const p = Object.assign({}, B.pal || {});
    const tag = variant ? 'III' : 'II';
    for (const k of ['lilac', 'blood', 'dim', 'bone', 'blaster', 'elec', 'elecCore', 'ui']) {
      const c = cr(p[k], p.inner);
      ok(tag + ' bullet ' + k + ' on interior AA (' + c.toFixed(2) + ':1)', c >= 4.5);
    }
    /* pixel-font body text: aim at the 7:1 stretch goal on the solid
       You-panel backing plate; never accept the bare 4.5:1 floor. */
    const body = cr(p.ui, '#000000');
    ok(tag + ' pixel body text on backing plate >= 7:1 (' + body.toFixed(2) + ':1)', body >= 7);
    for (const plate of ['panel', 'slot']) {
      const c = cr(p.ui, p[plate]);
      ok(tag + ' HUD text on ' + plate + ' >= 4.5:1 (' + c.toFixed(2) + ':1)', c >= 4.5);
    }
    /* gameplay indicators >=3:1 against their immediate background */
    const heart = cr(dm.soul.COL, '#08080B');
    ok(tag + ' soul/hitbox colour on arena >= 3:1 (' + heart.toFixed(2) + ':1)', heart >= 3);
    const border = cr(p.bone, '#08080B');
    ok(tag + ' pale core over dark bullet plate >= 3:1 (' + border.toFixed(2) + ':1)', border >= 3);
    for (const g of [dm.BAR_GOLD, dm.BAR_GOLD_LIT]) {
      const c = cr(g, '#1A0A0E');
      ok(tag + ' plated-gold bar ' + g + ' on track >= 3:1 (' + c.toFixed(2) + ':1)', c >= 3);
    }
    B.close();
  }
  w.close();
}

console.log('\n2. bullet look: dark plate, hue body, pale core');
{
  const { w, NEU } = boot();
  const dm = NEU.danmaku;
  w.__rec.length = 0;
  dm.drawBullet(w.document.createElement('canvas').getContext('2d'),
                { x: 40, y: 40, r: 4, c: '#B892FF', vx: 0, vy: 0 });
  const fills = w.__rec.filter(e => e.op === 'fill' && typeof e.fill === 'string');
  ok('shared drawBullet exists', typeof dm.drawBullet === 'function');
  ok('dark plate drawn first', fills.some(e => e.fill === '#08080B'));
  ok('hue body drawn', fills.some(e => e.fill === '#B892FF'));
  ok('pale core drawn', fills.some(e => e.fill === '#FFFFFF'));
  const idxDark = fills.findIndex(e => e.fill === '#08080B');
  const idxBody = fills.findIndex(e => e.fill === '#B892FF');
  const idxCore = fills.findIndex(e => e.fill === '#FFFFFF');
  ok('paint order plate -> body -> core', idxDark < idxBody && idxBody < idxCore);
  ok('plate is larger than the body', fills[idxDark].w > fills[idxBody].w);
  ok('bullet.js uses the shared drawBullet', /dm\.syncPool\(bulletLayer,/.test(BUL));
  w.close();
}

console.log('\n3. hitbox honesty: focus core, graze ring, phase wipe + i-frames');
{
  const { w, NEU, errs } = boot();
  const dm = NEU.danmaku, B = NEU.bullet;
  ok('boot clean', errs.length === 0);
  const F = B.soul;
  ok('true hitbox is the tiny shared radius', dm.soul.R === 3.2 && B.phases.length === 4);
  ok('graze radius is one shared value beyond the hitbox', dm.GRAZE_R === 8 && dm.GRAZE_R > dm.soul.R);
  ok('shared i-frames: hit 1.1 s, phase 2 s', dm.IFRAMES === 1.1 && dm.PHASE_IFRAMES === 2);

  /* focus core: 3px pale square on a 5px dark plate, ring outside both */
  w.__rec.length = 0;
  F.focus = true;
  dm.drawFX(w.document.createElement('canvas').getContext('2d'), F, 0);
  let fills = w.__rec.filter(e => e.op === 'fill' && typeof e.fill === 'string');
  let arcs = w.__rec.filter(e => e.op === 'arc');
  const plate = fills.find(e => e.fill === '#08080B' && e.w === 9 && e.h === 9);
  const core = arcs.find(e => e.paint === '#EDE7DE' && Math.abs(e.r - dm.soul.R) < 0.01);
  ok('focus: dark 9x9 backing plate drawn (P0-16)', !!plate);
  ok('focus: pale core arc at true r=SOUL_R drawn (P0-16)', !!core);
  ok('focus: core centred on the soul', !!core && Math.abs(core.x - F.x) < 1.5 &&
     Math.abs(core.y - F.y) < 1.5);
  const ring = arcs.find(e => e.stroke === '#EDE7DE' && e.r > dm.soul.R);
  ok('focus: thin graze ring radius > hitbox (' + (ring && ring.r) + ')', !!ring && ring.r > dm.soul.R);
  ok('graze ring is the single shared band', !!ring && Math.abs(ring.r - (dm.soul.R + dm.GRAZE_R)) < 0.001);

  w.__rec.length = 0;
  F.focus = false;
  dm.drawFX(w.document.createElement('canvas').getContext('2d'), F, 0);
  arcs = w.__rec.filter(e => e.op === 'arc');
  ok('no focus ring when Shift is not held', !arcs.some(e => e.stroke === '#EDE7DE'));

  /* phase boundary wipes hostile bullets and grants the shared ~2 s window */
  B.open({ variant: false });
  ok('run starts clean: no lingering i-frames or hostile bullets',
     B.inv === 0 && B.bullets.length === 0);
  const bx = B.box;
  B.bullets.push({ x: bx.AX + 40, y: bx.AY + 40, vx: 0, vy: 0, r: 4, c: '#B892FF', k: 0, age: 0 });
  ok('injected hostile bullet present', B.bullets.length === 1);
  B.t = 8.98;                                  // phase 2 fires at 9 s
  await wait(60);
  ok('phase 2 entered', B.phase === 2);
  ok('no hostile bullet survives the boundary', B.bullets.length === 0);
  ok('phase change re-grants ~2 s i-frames (' + B.inv.toFixed(2) + ' s)', B.inv >= 1.85 && B.inv <= 2.01);

  /* ≥56 px wall gap: the warning and the wall share one width formula */
  ok('wall gap target is in the shared formula', /Math\.ceil\(56 \/ step\)/.test(BUL));
  const cell = B.box.AW / 16, span = Math.max(1, Math.ceil(56 / cell));
  ok('wall gap is >= 56 px at this arena (' + (cell * span).toFixed(1) + ' px)', cell * span >= 56);
  B.close();
  w.close();
}

console.log('\n4. z-order: particles under bullets, small/fast above large/slow');
{
  const drawBody = BUL.slice(BUL.indexOf('function drawPixi() {'), BUL.indexOf('/* ── start / finish'));
  const iParts = drawBody.indexOf('drawJuicePartsPixi(shakeRoot');
  const iGraze = drawBody.indexOf('drawGrazeSparksPixi(shakeRoot);');
  const iBullets = drawBody.indexOf('dm.syncPool(bulletLayer');
  const iFX = drawBody.indexOf('dm.drawFXPixi(shakeRoot');
  ok('drawParts appears in draw()', iParts >= 0);
  ok('graze sparks drawn before bullets', iGraze >= 0 && iGraze < iBullets);
  ok('particles drawn before bullets', iParts >= 0 && iParts < iBullets);
  ok('bullets drawn before the soul', iBullets >= 0 && iBullets < iFX);
  ok('sort pass present', /bulletDraw\.sort\(bulletZ\)/.test(BUL));

  const { w, NEU } = boot();
  const B = NEU.bullet;
  const g = NEU.gfx, texFn = g.texture;
  g.texture = (k, b) => { const t = texFn(k, b); t.key = k; return t; };
  B.open({ variant: false });
  const bx = B.box;
  /* four static bullets with distinct body colours; x/y inside the box but
     far from the soul, so no hit/graze mutates them. */
  const mk = (dx, r, vx, c) => ({ x: bx.AX + 40 + dx, y: bx.AY + 40,
                                  vx: vx, vy: 0, r: r, c: c, k: 0, age: 0 });
  B.bullets.push(mk(0, 8, 0, '#110000'));    // large, slow
  B.bullets.push(mk(16, 8, 100, '#220000')); // large, fast
  B.bullets.push(mk(32, 3, 0, '#330000'));   // small, slow
  B.bullets.push(mk(48, 3, 100, '#440000')); // small, fast
  const want = ['#110000', '#220000', '#330000', '#440000'];
  let order = [];
  for (let i = 0; i < 6 && order.length < 4; i++) {
    await wait(8);
    await wait(8);
    const keys = [];
    (function walk(n) { if (n.texture && n.texture.key) keys.push(n.texture.key); (n.children || []).forEach(walk); })(g.root('bullet'));
    order = want.filter(c => keys.some(k => k.endsWith('/' + c)))
      .map(c => ({ c, i: keys.findIndex(k => k.endsWith('/' + c)) }))
      .sort((a, b) => a.i - b.i).map(o => o.c);
  }
  ok('runtime paint order large/slow -> large/fast -> small/slow -> small/fast',
     order.length === 4 && want.every((c, i) => order[i] === c));
  B.close();
  w.close();
}

console.log('\n5. shared boss bar: segments, plated gold, percent');
{
  const { w, NEU } = boot();
  const dm = NEU.danmaku;
  const F = dm.fight(0, 0);
  F.chip = 0.85;
  const base = { w: 900, h: 640, AY: 100, AH: 360, name: 'boss', hp: 60, max: 100,
                 ticks: [0.5, 0.2], php: 3, pmax: 3, phase: 2 };

  w.__rec.length = 0;
  dm.hud(w.document.createElement('canvas').getContext('2d'), F,
         Object.assign({}, base, { invuln: true }));
  let fills = w.__rec.filter(e => e.op === 'fill' && typeof e.fill === 'string');
  let texts = w.__rec.filter(e => e.op === 'text');
  const segs = fills.filter(e => e.fill === '#05050A' && e.w === 2 && e.h === 16);
  ok('two phase segment dividers cut the bar', segs.length === 2);
  ok('plated gold frame when invulnerable', fills.some(e => e.fill === dm.BAR_GOLD_DARK));
  ok('plated gold fill when invulnerable', fills.some(e => e.fill === dm.BAR_GOLD));
  ok('bright gold caps when invulnerable', fills.some(e => e.fill === dm.BAR_GOLD_LIT));
  ok('percent is still drawn', texts.some(e => /%$/.test(e.text)));

  w.__rec.length = 0;
  dm.hud(w.document.createElement('canvas').getContext('2d'), F,
         Object.assign({}, base, { invuln: false }));
  fills = w.__rec.filter(e => e.op === 'fill' && typeof e.fill === 'string');
  ok('vulnerable fill is red, not gold', fills.some(e => e.fill === '#C8202E') &&
     !fills.some(e => e.fill === dm.BAR_GOLD));
  ok('segment dividers survive the vulnerable state',
     fills.filter(e => e.fill === '#05050A' && e.w === 2 && e.h === 16).length === 2);
  ok('one hud authority in danmaku, reused by bullet.js',
     (DAN.match(/function hud\(/g) || []).length === 1 && /dm\.hudPixi\(stage, F,/.test(BUL));
  w.close();
}

console.log('');
wins.forEach(w => { try { w.close(); } catch (e) {} });
if (fail) { console.log(fail + ' FAILED (' + pass + ' passed)'); process.exit(1); }
console.log('ALL PASS (' + pass + ')');
process.exit(0);
