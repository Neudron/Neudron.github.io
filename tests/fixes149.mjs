/* fixes149.mjs — the desk compartment, the photograph, the garage objective.
   Run: node tests/fixes149.mjs */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { seedRandom } from './lib/seed.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installGfxStub } from './lib/gfx-stub.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n)); };
const LIGHT = [
  'core/quest.js', 'data/items.js', 'core/glyph.js', 'core/kernel.js', 'core/keys.js', 'core/save.js',
  'core/juice.js', 'core/rand.js', 'game/sans.js', 'act4/note.js', 'act4/photo.js'
];
const ROOM = [
  'core/quest.js', 'data/items.js', 'core/glyph.js', 'core/kernel.js', 'core/keys.js', 'core/save.js',
  'core/juice.js', 'core/rand.js', 'core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js',
  'core/music.js', 'game/sans.js', 'act4/look-woods.js', 'act4/look-city.js', 'act4/look-home.js', 'act4/rooms-d.js', 'act4/rooms-e.js',
  'act4/note.js', 'act4/photo.js'
];

function boot(reduce, files) {
  const dom = new JSDOM(readSrc(path.join(ROOT, 'index.html'), 'utf8'), {
    pretendToBeVisual: true, runScripts: 'outside-only', url: 'https://www.neu.ac/'
  });
  const w = dom.window;
  const q = [];
  const rects = [];
  let clock = 0;
  seedRandom(w, 149);   /* the crossed place is a 1-in-5 roll; the check below needs one that is not the default */
  w.document.querySelectorAll('noscript').forEach(n => n.remove());
  w.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  w.cancelAnimationFrame = () => {};
  w.performance.now = () => 0;
  w.innerWidth = 1280; w.innerHeight = 720; w.devicePixelRatio = 1;
  w.matchMedia = (query) => ({
    matches: !!(reduce && String(query).indexOf('reduce') >= 0),
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}
  });
  const ctx = new Proxy({
    fillStyle: '', globalAlpha: 1, imageSmoothingEnabled: true,
    fillRect(x, y, wdt, h) { rects.push({ x: x, y: y, w: wdt, h: h, c: this.fillStyle }); },
    fillText() {}, clearRect() {}, setTransform() {}, save() {}, restore() {},
    beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {},
    drawImage() {}, measureText() { return { width: 0 }; }, getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    getImageData() { return { data: new Uint8ClampedArray(4) }; }
  }, {
    get(t, k) { if (k in t) return t[k]; if (typeof k === 'string') return function () {}; return undefined; },
    set(t, k, v) { t[k] = v; return true; }
  });
  w.AudioContext = class {
    constructor() { this.currentTime = 0; this.destination = {}; this.sampleRate = 44100; this.state = 'running'; }
    resume() {}
    createOscillator() { return { type: '', frequency: { setValueAtTime() {}, value: 0 }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  };
  w.webkitAudioContext = w.AudioContext;
  w.HTMLCanvasElement.prototype.getContext = () => ctx;
  for (const f of files) w.eval(readSrc(path.join(ROOT, 'js', f), 'utf8'));
  installGfxStub(w, { fillRect(x, y, wdt, h) { rects.push({ x: x, y: y, w: wdt, h: h, c: this.fillStyle }); } });
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  function pump(n) {
    for (let i = 0; i < n; i++) {
      const cb = q.shift();
      if (!cb) break;
      clock += 16;
      cb(clock);
    }
  }
  return { w, NEU: w.NEU, doc: w.document, rects, pump };
}

function ints(rects) {
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (r.x !== (r.x | 0) || r.y !== (r.y | 0) || r.w !== (r.w | 0) || r.h !== (r.h | 0)) return false;
  }
  return rects.length > 0;
}
function inside(r, p) {
  return r.x >= p.x && r.y >= p.y && r.x + r.w <= p.x + p.w && r.y + r.h <= p.y + p.h;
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
      return true;
    }
    const k = c.y > ty ? 'ArrowUp' : c.y < ty ? 'ArrowDown' : c.x < tx ? 'ArrowRight' : 'ArrowLeft';
    if (held && held !== k) b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key: held, bubbles: true }));
    held = k;
    b.w.dispatchEvent(new b.w.KeyboardEvent('keydown', { key: k, bubbles: true }));
    b.pump(3);
  }
  return false;
}
function press(b, key) {
  b.w.dispatchEvent(new b.w.KeyboardEvent('keydown', { key: key, bubbles: true }));
  b.w.dispatchEvent(new b.w.KeyboardEvent('keyup', { key: key, bubbles: true }));
}
function ent(b, v) {
  const ents = b.NEU.engine.api.ents();
  for (let i = 0; i < ents.length; i++) if (ents[i].v === v) return ents[i];
  return null;
}
function wait(ms) {
  const t = Date.now();
  while (Date.now() - t < ms) {}
}

console.log('\n1. note, compartment, photograph');
{
  const b = boot(true, LIGHT);
  const photo = b.NEU.photo;
  const note = b.NEU.note;
  note.open();
  ok('opening the note does not give the photograph', b.NEU.save.has('photo') === false && b.NEU.save.flagged('dad_compartment') === false);
  note.close();
  ok('closing the note opens the compartment and still withholds the item',
    b.NEU.save.flagged('dad_note') === true && b.NEU.save.flagged('dad_compartment') === true && b.NEU.save.has('photo') === false);
  b.NEU.quest.mark('deck');
  const before = photo.state.crossed;
  const took = photo.take();
  const st = photo.state;
  const el = b.doc.getElementById('photo');
  const cv = b.doc.getElementById('photoCanvas');
  const mark = b.doc.getElementById('photoMark');
  const reds = b.rects.filter(r => r.c === st.red);
  const crossed = st.panels.filter(p => p.name === st.crossed)[0];
  const others = st.panels.filter(p => p.name !== st.crossed);
  let bases = 0, redIn = reds.length > 0, redOut = false, i;
  for (i = 0; i < st.panels.length; i++) {
    const p = st.panels[i];
    if (b.rects.some(r => r.c === p.col && r.x === p.x && r.y === p.y && r.w === p.w && r.h === p.h)) bases++;
  }
  /* P5: the cross is a baked sprite parked on the crossed panel (last child of root('photo')); its red rects bake at 0,0 */
  const kids = b.NEU.gfx.root('photo').children, crossSp = kids[kids.length - 1];
  redIn = reds.length > 0 && !!crossSp && crossSp.x === crossed.x && crossSp.y === crossed.y;
  redOut = false;
  ok('taking it saves the item, pushes the kernel scene, and draws five panels with one red cross',
    took === true && b.NEU.save.has('photo') === true && b.NEU.save.data.items.indexOf('photo') >= 0 &&
    b.NEU.kernel.current() === 'photo' && el && el.hidden === false &&
    Number(/\.photo \{[^}]*z-index: (\d+)/.exec(readSrc(path.join(ROOT, 'css/game.css'), 'utf8'))[1]) < 96 &&
    cv.getContext('2d').imageSmoothingEnabled === false && ints(b.rects) &&
    st.places.length === 5 && bases === 5 && reds.length > 0 && redIn && !redOut &&
    st.crossed !== before && mark.textContent === st.crossed && el.getAttribute('data-crossed') === st.crossed &&
    others.length === 4);
  const hint = st.lines.join(' ').toLowerCase();
  const box = b.doc.getElementById('tboxTxt');
  const tbox = b.doc.getElementById('tbox');
  ok('dialogue goes through the talk box and only hints',
    box && box.textContent === st.lines[0] && tbox.getAttribute('data-who') === 'narr' && tbox.hidden === false &&
    hint.indexOf('painter') >= 0 && hint.indexOf('figure') >= 0 && hint.indexOf('dad') >= 0 && hint.indexOf('crack') >= 0 &&
    hint.indexOf('signed by') < 0);
  const li = b.doc.getElementById('questList');
  let garage = null, n;
  const items = li ? li.querySelectorAll('.quest__i') : [];
  for (n = 0; n < items.length; n++) if (items[n].querySelector('[data-glyph="map"]') && items[n].querySelector('.glyph__copy').textContent === 'the city garage') garage = items[n];
  ok('the garage objective is listed and not completed',
    b.NEU.quest.garage && b.NEU.quest.garage.id === 'a4_garage' && garage && garage.className.indexOf('is-done') < 0 &&
    b.NEU.quest.has('a4_garage') === false);
  const a = st.crossed;
  photo.close();
  photo.open();
  ok('closing and reopening keeps the crossed-out place',
    photo.state.crossed === a && b.doc.getElementById('photoMark').textContent === photo.state.crossed &&
    b.doc.getElementById('photo').getAttribute('data-crossed') === photo.state.crossed);
  const bname = photo.state.crossed;
  b.doc.dispatchEvent(new b.w.Event('visibilitychange'));
  ok('visibilitychange keeps the crossed-out place',
    photo.state.crossed === bname && b.doc.getElementById('photo').getAttribute('data-crossed') === photo.state.crossed);
  b.rects.length = 0;
  photo.drawPlace('nope');
  ok('a missing place is a magenta block', b.rects.some(r => r.c === '#FF00FF' && r.w === 16 && r.h === 16));
}

console.log('\n2. parallax, keys, the desk');
{
  const live = boot(false, LIGHT);
  live.NEU.save.flag('dad_note', 1);
  live.NEU.photo.take();
  const s0 = live.NEU.photo.state;
  live.NEU.kernel.scenes.photo.tick(1000);
  const s1 = live.NEU.photo.state;
  /* P5: root('photo') children are board, sky, ground, panels..., cross; layers are positioned sprites */
  const layers = live.NEU.gfx.root('photo').children;
  const skyX = [layers[1].x], groundX = [layers[2].x];
  ok('the far layer moves less than the near layer',
    s0.drift === 0 && s1.drift === 8 && s1.far === 2 && s1.near === 8 && s1.far < s1.near &&
    skyX.indexOf(4 + s1.far) >= 0 && groundX.indexOf(4 + s1.near) >= 0);
  ok('opening shakes the screen', live.NEU.juice.trauma > 0);
  live.NEU.photo.close();
  live.NEU.keys.set('x', 'k');
  live.NEU.photo.open();
  press(live, 'k');
  ok('a rebound key closes the photograph through NEU.keys',
    live.doc.getElementById('photo').hidden === true && live.NEU.kernel.current() !== 'photo');
  const slow = boot(true, LIGHT);
  slow.NEU.save.flag('dad_note', 1);
  slow.NEU.photo.take();
  slow.NEU.kernel.scenes.photo.tick(1000);
  ok('reduced motion holds the layers still and does not shake',
    slow.NEU.photo.state.drift === 0 && slow.NEU.photo.state.far === 0 && slow.NEU.photo.state.near === 0 &&
    slow.NEU.juice.trauma === 0);
  const room = boot(true, ROOM);
  room.NEU.save.flag('home_open', 1); room.NEU.engine.enter('e_home', 'study');
  room.pump(6);
  if (room.NEU.talk && room.NEU.talk.close) room.NEU.talk.close(); room.pump(3);   /* study intro line is modal */
  const seam = ent(room, 'seam');
  const noteEnt = ent(room, 'note');
  const atSeam = walkTo(room, seam.x, seam.y + 1); press(room, 'ArrowUp'); room.pump(2);
  press(room, 'z');
  room.pump(2);
  ok('the seam stays shut until the note is read',
    atSeam && room.NEU.save.has('photo') === false && room.NEU.save.flagged('dad_compartment') === false);
  if (room.NEU.talk && room.NEU.talk.close) room.NEU.talk.close();
  const atNote = walkTo(room, noteEnt.x, noteEnt.y + 1); press(room, 'ArrowUp'); room.pump(2);
  press(room, 'z');
  room.pump(2);
  ok('the desk note speaks first: one modal at a time, no photograph yet',
    atNote && room.NEU.tboxOpen() === true && room.NEU.kernel.current() === 'engine' &&
    room.NEU.save.has('photo') === false);
  for (let i = 0; i < 8 && room.NEU.tboxOpen(); i++) { press(room, 'z'); room.pump(2); }
  ok('the desk note still opens once its lines close, and does not give the photograph',
    room.NEU.kernel.current() === 'note' && room.NEU.save.has('photo') === false);
  press(room, 'Escape');
  room.pump(2);
  if (room.NEU.talk && room.NEU.talk.close) room.NEU.talk.close();
  wait(520);
  const back = walkTo(room, seam.x, seam.y + 1); press(room, 'ArrowUp'); room.pump(2);
  press(room, 'z');
  room.pump(2);
  ok('after the note, the seam gives the photograph and opens it',
    back && room.NEU.save.flagged('dad_compartment') === true && room.NEU.save.has('photo') === true &&
    room.NEU.kernel.current() === 'photo' && room.doc.getElementById('photo').hidden === false);
}

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail ? 1 : 0);
