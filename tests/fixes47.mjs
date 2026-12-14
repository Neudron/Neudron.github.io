/* fixes47.mjs — Calamitas: the look (track V).
   Run: node tests/fixes47.mjs

   jsdom has no raster canvas, so every check reads a canvas SPY: a 2D
   context that records each fillRect / arc / drawImage with the style
   that was live when it ran, under the translate stack.

     1. HEART   nothing that is not red is painted within 3 px of the
                heart's top half (the old dash pip was a pale-blue 2x6
                bar at (x+9, y-11), drawn on every frame).
     2. SCALE   NEU.scal.scaleFor(vw, vh, dpr): 1 when the arena has to
                shrink, otherwise the largest quarter-step (in device
                px) that still fits the arena and its HUD.
     3. SHOTS   the player's shots never draw one of SCal's sheets.
     4. BROS    each brother is drawn at least 150 px tall, with his
                own HP bar. */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import { installGfxStub } from './lib/gfx-stub.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const HTML = readSrc(path.join(ROOT, 'index.html'), 'utf8');
const MODULES = [
  'core/quest.js', 'core/save.js', 'core/juice.js', 'core/danmaku.js',
  'data/sheets.js', 'core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js',
  'game/sword.js', 'game/sans.js', 'game/bullet.js', 'game/dark.js',
  'act4/act4.js', 'act4/rooms-a.js', 'act4/rooms-d.js', 'core/rand.js', 'act4/scal-attacks.js',
  'act4/boss-scal.js', 'act4/scal-worm.js', 'act4/scal-seekers.js',
  'core/settings.js'
];

/* the spy: one shared op log; state per context with a save stack */
const OPS = [];
function spyCtx() {
  const st = { fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1, tx: 0, ty: 0 };
  const stack = [];
  let path_ = [];
  const api = {
    canvas: {},
    save() { stack.push(Object.assign({}, st)); },
    restore() { if (stack.length) Object.assign(st, stack.pop()); },
    translate(x, y) { st.tx += x; st.ty += y; },
    setTransform() { st.tx = 0; st.ty = 0; },
    fillRect(x, y, w, h) { OPS.push({ op: 'rect', x: x + st.tx, y: y + st.ty, w, h, c: st.fillStyle, a: st.globalAlpha }); },
    beginPath() { path_ = []; },
    arc(x, y, r) { path_.push({ x: x + st.tx, y: y + st.ty, r }); },
    fill() { path_.forEach(p => OPS.push({ op: 'arc', x: p.x, y: p.y, r: p.r, c: st.fillStyle, a: st.globalAlpha, fill: true })); },
    stroke() { path_.forEach(p => OPS.push({ op: 'arc', x: p.x, y: p.y, r: p.r, c: st.strokeStyle, a: st.globalAlpha, lw: st.lineWidth })); },
    drawImage(im, ...a) { const n = a.length; OPS.push({ op: 'img', w: a[n - 2], h: a[n - 1], x: a[n - 4] + st.tx, y: a[n - 3] + st.ty }); },
    measureText() { return { width: 10 }; },
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
    getImageData() { return { data: new Uint8ClampedArray(4) }; },
    createPattern() { return null; }
  };
  return new Proxy(api, {
    get(t, k) {
      if (k in t) return t[k];
      if (k in st) return st[k];
      if (typeof k === 'string') return () => {};
      return undefined;
    },
    set(t, k, v) { st[k] = v; return true; }
  });
}

function boot() {
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: 'https://www.neu.ac/', runScripts: 'outside-only' });
  const w = dom.window;
  w.document.querySelectorAll('noscript').forEach(n => n.remove());
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {}, removeEventListener() {} });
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
  w.HTMLCanvasElement.prototype.getContext = function () { return this.__spy || (this.__spy = spyCtx()); };
  w.scrollTo = () => {};
  w.requestAnimationFrame = () => 0;
  for (const f of MODULES) {
    const p = path.join(ROOT, 'js', f);
    if (!srcExists(p)) continue;
    try { w.eval(readSrc(p, 'utf8')); }
    catch (e) { console.log('  !! ' + f + ': ' + e.message); }
  }
  gfx = installGfxStub(w);
  return { w, NEU: w.NEU };
}
function fight() {
  const b = boot(), S = b.NEU.scal;
  S.open(); S.hold(true); S.invincible(true);
  S.embers.length = 0;               /* random cinders would make this flaky */
  return { w: b.w, N: b.NEU, S };
}
function rgb(c) {
  c = String(c).trim();
  let m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) return [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16));
  m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) return [0, 1, 2].map(i => parseInt(m[1][i] + m[1][i], 16));
  m = /rgba?\(([^)]+)\)/.exec(c);
  if (m) return m[1].split(',').slice(0, 3).map(Number);
  return null;
}
const isRed = c => { const v = rgb(c); return !!v && v[0] >= 150 && v[1] <= 110 && v[2] <= 120; };
let gfx;
const draw = S => {
  S.drawFrame();
  const ops = [];
  const visit = n => {
    if (n.texture && typeof n.tint === 'string') ops.push({ op: 'rect', x: n.x, y: n.y, w: n.width, h: n.height, c: n.tint, a: n.alpha });
    let shapes = [];
    for (const o of n._ops || []) {
      if (o[0] === 'rect') shapes.push({ op: 'rect', x: o[1], y: o[2], w: o[3], h: o[4] });
      if (o[0] === 'circle') shapes.push({ op: 'arc', x: o[1], y: o[2], r: o[3] });
      if (o[0] === 'fill') { for (const shape of shapes) ops.push({ ...shape, c: o[1], a: n.alpha, fill: true }); shapes = []; }
    }
    for (const c of n.children || []) visit(c);
  };
  visit(gfx.root('scal'));
  return ops;
};

/* ═══ 1. the heart's top half is clean ═══ */
console.log('\n1. nothing but red within 3 px of the heart\'s upper half');
{
  const { S } = fight();
  S.arm(400, 380, 400, 120);
  ok('a test frame can be drawn (NEU.scal.drawFrame)', typeof S.drawFrame === 'function');
  if (typeof S.drawFrame === 'function') {
    for (const pos of [[400, 380], [401.5, 380.5], [333.3, 300.7]]) {
      S.placeSoul(pos[0], pos[1]); S.feel.x = pos[0]; S.feel.y = pos[1];
      const ops = draw(S);
      const x0 = (pos[0] - 7) | 0, y0 = (pos[1] - 7) | 0;
      const R = { l: x0 - 3, t: y0 - 3, r: x0 + 14 + 3, b: y0 + 7 };
      ok('soul is drawn', ops.some(o => o.op === 'rect' && isRed(o.c) && Math.abs(o.x - pos[0]) < 12 && Math.abs(o.y - pos[1]) < 12));
      const bad = ops.filter(o => {
        if (!(o.a > 0) || isRed(o.c)) return false;
        if (o.op === 'rect') {
          if (o.w * o.h > 4000) return false;      /* the void, the field */
          return o.x < R.r && o.x + o.w > R.l && o.y < R.b && o.y + o.h > R.t;
        }
        if (o.op === 'arc') {
          if (o.fill && o.r <= 1.6 && Math.hypot(o.x - pos[0], o.y - pos[1]) < 2) return false;   /* P0-16 faint centre dot */
          const cx = Math.max(R.l, Math.min(o.x, R.r)), cy = Math.max(R.t, Math.min(o.y, R.b));
          const dIn = Math.hypot(o.x - cx, o.y - cy);
          if (o.fill) return dIn < o.r;
          /* a ring: does its circle pass through the box? */
          const far = Math.max(...[[R.l, R.t], [R.r, R.t], [R.l, R.b], [R.r, R.b]].map(p => Math.hypot(o.x - p[0], o.y - p[1])));
          return dIn <= o.r + (o.lw || 1) && far >= o.r - (o.lw || 1);
        }
        return false;
      });
      ok('soul at ' + pos.join(',') + ': no non-red paint by the heart'
         + (bad.length ? ' (found ' + JSON.stringify(bad[0]) + ')' : ''), bad.length === 0);
    }
  }
}

/* ═══ 2. the view scale ═══ */
console.log('\n2. scaleFor(vw, vh, dpr)');
{
  const { S } = fight();
  ok('NEU.scal.scaleFor exists', typeof S.scaleFor === 'function');
  if (typeof S.scaleFor === 'function') {
    const cases = [[1920, 1080, 1], [2560, 1440, 1], [1280, 800, 1], [1366, 768, 1],
                   [2866, 1612, 0.67], [1280, 720, 1.5], [960, 540, 2], [390, 844, 3], [3840, 2160, 2]];
    for (const [vw, vh, dpr] of cases) {
      const s = S.scaleFor(vw, vh, dpr), d = Math.min(dpr, 2);
      const fits = s === 1 || (vw / s >= 860 - 1e-6 && vh / s >= 660 - 1e-6);
      const quarter = Math.abs(s * d - Math.round(s * d)) < 1e-6 || s === 1;
      ok(vw + 'x' + vh + '@' + dpr + ' -> ' + s.toFixed(3) + ': >= 1, fits arena + HUD, whole device px',
         s >= 1 && fits && quarter);
    }
    ok('a 1920x1080 window is drawn 1x (integer device px, P1-22)', S.scaleFor(1920, 1080, 1) === 1);
    ok('2560x1440 is drawn 2x', S.scaleFor(2560, 1440, 1) === 2);
    ok('ctrl- (67 %) on 1920x1080 keeps a whole device px (1 device px, P1-22)',
       Math.abs(S.scaleFor(2866, 1612, 0.67) * 0.67 - 1) < 1e-6);
    ok('a phone keeps 1 (the arena shrinks instead)', S.scaleFor(390, 844, 3) === 1);
    ok('ctrl+ (200 %) on 1920x1080 keeps 1, nothing clipped', S.scaleFor(960, 540, 2) === 1);
  }
}

/* ═══ 2b. the bullet box keeps its share of the screen (fight box bug) ═══ */
console.log('\n2b. dm.viewScale + the bullet box: same share of the screen at any resolution and zoom');
{
  const b = boot(), vs = b.NEU.danmaku.viewScale;
  /* device px per logical px on an sw x sh screen at browser zoom z (css px = device px / z) */
  const dev = (sw, sh, z) => vs(sw / z, sh / z, z, 1080, 640) * z;
  ok('a 1920x1080 window draws the box larger than 1x', vs(1920, 1080, 1, 1080, 640) > 1);
  ok('a 1366x620 laptop window keeps the box near 1x (not a 0.75 step)', vs(1366, 620, 1, 1080, 640) > 0.95);
  ok('2560x1440 at 67-200 % zoom: one device-px box', [0.67, 0.8, 1, 1.25, 1.5, 2].every(z => Math.abs(dev(2560, 1440, z) - dev(2560, 1440, 1)) < 1e-9));
  ok('box + HUD always fit, zoomed in too (no squashed arena)', [[640, 400, 2], [1280, 720, 1], [3840, 2160, 1.5], [390, 844, 3]]
    .every(([vw, vh, d]) => { const s = vs(vw, vh, d, 1080, 640); return vw / s >= 1080 - 1e-6 && vh / s >= 640 - 1e-6; }));
  const w = b.w;
  w.innerWidth = 2560; w.innerHeight = 1440; w.devicePixelRatio = 1;
  b.NEU.bullet.open();
  const B = b.NEU.bullet.box, V = b.NEU.bullet.view;
  ok('bullet at 2560x1440: the 640x360 box is drawn ' + V.s + 'x (over half the screen), 16:9 kept',
     V.s === 2.25 && B.AW === 640 && B.AH === 360 && B.AW * V.s / 2560 > 0.5);
  b.NEU.bullet.close();
}

/* ═══ 3. player shots never use SCal sheets ═══ */
console.log('\n3. the soul\'s shots are drawn without any of SCal\'s sheets');
{
  const { w, N, S } = fight();
  S.arm(300, 300, 600, 200);
  const seen = [];
  const orig = N.sheetDrawPixi;
  N.sheetDrawPixi = function (ctx, key) { seen.push(key); return orig && orig.apply(this, arguments); };
  draw(S); const base = seen.splice(0);
  const press = (k, t) => w.document.body.dispatchEvent(new w.KeyboardEvent(t, { key: k, bubbles: true }));
  press('z', 'keydown'); for (let i = 0; i < 30; i++) S.simulate(1 / 60); press('z', 'keyup');
  S.setTp(100);   /* setTp takes percent, like dev 'tp 100' */
  press('c', 'keydown'); press('c', 'keyup');
  /* DEFEND left the strip (e61c991): BRIMSTONE BUSTER is the 2nd row now */
  for (let i = 0; i < 1; i++) { press('ArrowDown', 'keydown'); press('ArrowDown', 'keyup'); }
  press('z', 'keydown'); press('z', 'keyup');
  const kinds = S.myShots.map(s => s.kind).sort().join(',');
  ok('a fireball is in flight and the BRIMSTONE laser is up (' + kinds + ')', kinds === 'fireball' && !!S.myBeam);
  draw(S);
  const extra = seen.filter(k => base.indexOf(k) < 0);
  const scalish = extra.filter(k => /scal|gigablast|fireblast|hellblast|dart|cataclysm|catastrophe/i.test(k));
  ok('drawing them adds no SCal sheet (' + (scalish.join(',') || 'none') + ')', scalish.length === 0);
  draw(S);
  const s0 = S.myShots[0];
  const nodes = n => [n, ...(n.children || []).flatMap(nodes)];
  const shot = nodes(N.gfx.root('scal')).find(n => n._ops && n._ops.some(o => o[0] === 'poly' && Math.hypot(o[1][0] - s0.x, o[1][1] - s0.y) < 30));
  ok('the shot is painted in cyan-white (no brimstone red at its centre)',
     !!shot && shot._ops.some(o => o[0] === 'fill' && o[1] === '#7FE6FF') && shot._ops.some(o => o[0] === 'fill' && o[1] === '#FFFFFF'));
  N.sheetDrawPixi = orig;
}

/* ═══ 4. brothers are big and labelled ═══ */
console.log('\n4. the brothers: >= 150 px tall, each with a bar');
{
  const { S, N } = fight();
  S.force('SummonBrothers');
  S.simulate(0.2);
  ok('both brothers are up', S.bros === 2);
  ok('NEU.scal.broDrawH is at least 150', S.broDrawH >= 150);
  draw(S);
  const pos = S.broPos;
  const nodes = n => [n, ...(n.children || []).flatMap(nodes)];
  const tall = pos.map(p => nodes(N.gfx.root('scal')).some(n => n._ops && n._ops.some(o => o[0] === 'rect' && o[4] >= 150 && Math.abs(o[1] + o[3] / 2 - p.x) < 40 && Math.abs(o[2] + o[4] / 2 - p.y) < 40)));
  ok('each brother is drawn at least 150 px tall', tall.length === 2 && tall.every(Boolean));
  ok('the HUD names both brothers', S.broLabels && S.broLabels.join('|') === 'Supreme Catastrophe|Supreme Cataclysm');
}

/* ═══ 5. scale is applied and recomputed ═══ */
console.log('\n5. layout uses the scale');
{
  const { w, S } = fight();
  ok('NEU.scal.view reports the scale in use', S.view && typeof S.view.s === 'number' && S.view.s >= 1);
  ok('the logical width is the window over the scale', S.view && Math.abs(S.view.w - w.innerWidth / S.view.s) < 1);
}

/* ═══ 6. reduced motion: rend split and shake are off ═══ */
console.log('\n6. Calamitous Rend: a split, but none under reduced motion');
{
  const { N, S } = fight();
  ok('the split offset helper exists', typeof S.splitOffset === 'function');
  if (typeof S.splitOffset === 'function') {
    ok('a fresh rift splits the view by 6-10 px', S.splitOffset(0.05, false) >= 6 && S.splitOffset(0.05, false) <= 10);
    ok('the split is gone after 0.25 s', S.splitOffset(0.26, false) === 0);
    ok('reduced motion: no split', S.splitOffset(0.05, true) === 0);
  }
}

console.log('\nfixes47: ' + (fail ? fail + ' FAIL, ' + pass + ' ok' : 'ALL PASS (' + pass + ')'));
process.exit(fail ? 1 : 0);
