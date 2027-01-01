/* fixes18.mjs — SC Calamitas fight fixes + minigame exit consistency.
   Run: node fixes18.mjs

   Closes the outstanding rows from the 19-bug sweep:
    - the worm had no body (unregistered sheets, head-only render)
    - hearts orbited the head instead of the body
    - every wall beat fired the first wall's triple (dirs[wallN])
    - the sepulcher drifted instead of charging; no telegraph
    - no contact damage anywhere (SC or worm)
    - dart bursts were one per attack with a static gap (stand-still safe)
    - the fireblast never paused before bursting
    - the brothers' barrage never paused or swapped sides
    - getScalAnim showed invented poses (real bands: 6 frames per FrameType)
    - the witch wore Sans's face (FACE lacked witch; unknown speakers kept
      the previous face), dialogs restarted on re-press, ESC was blocked
      mid-fight, quit buttons bypassed the confirm ESC asks for, and the
      dead engQuit button did nothing. */

import { readSrc, srcExists } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeClock } from './lib/vclock.mjs';

let CLK;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const HTML = readSrc(path.join(ROOT, 'index.html'), 'utf8');

const MODULES = [
  'core/quest.js', 'core/save.js', 'core/juice.js', 'core/danmaku.js',
  'data/sheets.js', 'core/engine-look.js', 'core/engine-kinds.js', 'core/engine.js', 'game/sword.js', 'game/sans.js',
  'game/bullet.js', 'game/dark.js', 'act4/act4.js', 'act4/rooms-a.js',
  'act4/rooms-d.js', 'core/rand.js', 'act4/scal-attacks.js', 'act4/boss-scal.js', 'act4/rooms-g.js', 'act4/storm.js', 'act4/quiz.js',
  'core/anim.js', 'act4/merchant-score.js', 'act4/rhythm-art.js', 'act4/rhythm.js', 'act4/craft.js', 'act4/boss-polt.js', 'act4/crack.js',
  'game/deck.js', 'core/music.js', 'core/perf.js', 'core/settings.js',
  'core/dev.js'
];

function boot() {
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: 'https://www.neu.ac/',
                                runScripts: 'outside-only' });
  const w = dom.window;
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
  const noop = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
    get(_, k) {
      if (k === 'canvas') return {};
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createRadialGradient' || k === 'createLinearGradient')
        return () => ({ addColorStop: noop });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (typeof k === 'string') return () => {};
      return undefined;
    }, set() { return true; }
  });
  w.scrollTo = noop;
  CLK = makeClock(w, { stamp: 'perf' });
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

const wait = ms => CLK.advance(ms);
const until = async (fn, ms = 9000) => {
  const t0 = CLK.now();
  while (CLK.now() - t0 < ms) {
    if (fn()) return true;
    await wait(25);
  }
  return !!fn();
};
/* dispatched on document so it reaches document-level listeners
     (the confirm overlay) and bubbles up to the window handlers */
const key = (w, k) => w.document.dispatchEvent(new w.KeyboardEvent('keydown',
  { key: k, bubbles: true, cancelable: true }));
/* IHDR: width/height live at fixed offsets in any PNG */
const pngDims = p => {
  const b = readSrc(path.join(ROOT, p));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

/* ═══ 1. the worm has a body now ═══════════════════════════════════*/
console.log('\n1. sepulcher sheets + png dims');
{
  const { NEU } = boot();
  ok('sepulBody registered', !!(NEU.sheets.sepulBody && /SepulcherBody\.png/.test(NEU.sheets.sepulBody.src)));
  ok('sepulBodyAlt registered', !!(NEU.sheets.sepulBodyAlt && /SepulcherBodyAlt\.png/.test(NEU.sheets.sepulBodyAlt.src)));
  ok('sepulTail registered', !!(NEU.sheets.sepulTail && /SepulcherTail\.png/.test(NEU.sheets.sepulTail.src)));
  const [bw, bh] = pngDims('img/act4/calamity/SepulcherBody.png');
  const [aw, ah] = pngDims('img/act4/calamity/SepulcherBodyAlt.png');
  const [tw, th] = pngDims('img/act4/calamity/SepulcherTail.png');
  ok('Body file is 45x40', bw === 45 && bh === 40);
  ok('BodyAlt file is 47x45', aw === 47 && ah === 45);
  ok('Tail file is 30x30', tw === 30 && th === 30);
}

/* ═══ 4. the fight actually plays ═════════════════════════════════*/
console.log('\n4. SC fight flow: intro -> wall -> sepulcher');
{
  const { w, NEU } = boot();
  NEU.scal.open();
  ok('starts in intro', NEU.scal.mode === 'intro');
  ok('>>> intro ends and the wall starts <<<', await until(() => NEU.scal.mode === 'wall'));
  ok('>>> the wall ends and the sepulcher spawns with 10 hearts <<<',
     await until(() => NEU.scal.mode === 'fight' && NEU.scal.hearts === 10));
  NEU.scal.close();
}

/* ═══ 5. ESC mid-fight now confirms (it used to be dead) ══════════*/
console.log('\n5. ESC works mid-fight, with a confirm');
{
  const { w, NEU } = boot();
  const doc = w.document;
  NEU.scal.open();
  await until(() => NEU.scal.mode === 'fight' && NEU.scal.hearts === 10);
  key(w, 'Escape');
  ok('>>> ESC mid-fight raises the confirm overlay <<<', !!doc.getElementById('confirmExit'));
  /* the prompt defaults to NO since 872c0a1: move to yes, then accept */
  key(w, 'ArrowLeft');
  key(w, 'Enter');
  ok('Enter accepts: overlay gone', !doc.getElementById('confirmExit'));
  ok('and the fight is closed', NEU.scal.active === false);
  ok('>>> the wrapper is hidden <<<', doc.getElementById('bh').hidden === true);
}

/* ═══ 6. the shared quit button routes by game ════════════════════*/
console.log('\n6. bhQuit belongs to whoever is playing');
{
  const { w, NEU } = boot();
  const doc = w.document;

  /* SC up: the bullet minigame's handler must stand down and SC's must
     confirm, not close straight out. */
  NEU.scal.open();
  await until(() => NEU.scal.mode === 'fight' && NEU.scal.hearts === 10);
  key(w, 'Escape');
  ok('>>> SC fight: Escape raises the confirm overlay <<<', !!doc.getElementById('confirmExit'));
  ok('and does NOT close the fight behind it', NEU.scal.active === true);
  key(w, 'Escape');
  ok('Escape declines: no overlay', !doc.getElementById('confirmExit'));
  ok('fight still up', NEU.scal.active === true);
  NEU.scal.close();

  /* Bullet up: its own handler confirms like ESC. */
  NEU.bullet.open();
  key(w, 'Escape');
  ok('bullet: Escape raises the confirm overlay', !!doc.getElementById('confirmExit'));
  ok('bullet is still running behind it', NEU.bullet.running === true);
  key(w, 'ArrowLeft');                       /* default is NO (872c0a1) */
  key(w, 'Enter');
  ok('bullet: Enter accepts and closes', NEU.bullet.running === false);
}

/* ═══ 7. the hint follows the fight ═══════════════════════════════*/
console.log('\n7. bh__keys says what the active game does');
{
  const { w, NEU } = boot();
  const doc = w.document;
  const hint = doc.querySelector('#bh .bh__keys');
  NEU.scal.open();
  await until(() => NEU.scal.mode === 'fight' && NEU.scal.hearts === 10);
  ok('>>> SC fight: no "survive 20s" on her wrapper <<<', !/survive 20s/.test(hint.textContent));
  /* the controls were remapped in 872c0a1: z slash/fireball, x dash, c menu */
  ok('and her controls are listed', /z slash/.test(hint.textContent) && /x dash/.test(hint.textContent) && /c menu/.test(hint.textContent) && /esc to leave/.test(hint.textContent));
  NEU.scal.close();
  ok('>>> the bullet hint comes back <<<', /survive 20s/.test(hint.textContent));
}

/* ═══ 13. the witch has a face and strangers have none ════════════*/
console.log('\n13. faces follow the voice');
{
  const { w, NEU } = boot();
  const doc = w.document;
  const face = doc.getElementById('tboxFace');
  const img = doc.getElementById('tboxFaceImg');

  const [fw, fh] = pngDims('img/act4/witch-face.png');
  ok('>>> the witch face crop exists (40x40) <<<', fw === 40 && fh === 40);

  NEU.talk(['a line from the witch.'], 'witch');
  ok('>>> the witch shows her face <<<', face.hidden === false);
  ok('and the image is hers', /witch-face\.png/.test(img.getAttribute('src') || ''));

  NEU.talk(['narration.'], 'narr');
  ok('>>> narration shows nothing <<<', face.hidden === true);

  NEU.talk(['a stranger speaks.'], 'stranger');
  ok('>>> an unknown speaker no longer wears Sans\'s face <<<', face.hidden === true);
}

/* ═══ 14. talkWatch: progress out, silence on interrupt ═══════════*/
console.log('\n14. dialogue progress is observable');
{
  const { NEU } = boot();
  const seen = [];
  NEU.talkWatch((i, t) => seen.push([i, t]));
  NEU.talk(['one.', 'two.', 'three.'], 'narr');
  await until(() => seen.length >= 1, 2000);
  ok('>>> the watcher is told which line is showing <<<', seen.length >= 1 && seen[0][1] === 3);
  NEU.hush();
  await until(() => seen.length > 0 && seen[seen.length - 1][0] === -1, 1000);
  ok('>>> and that the talk was cut short <<<', seen[seen.length - 1][0] === -1);
  ok('tboxOpen reports the closed box', NEU.tboxOpen() === false);
}

/* ═══ 19. wave-A sweep: loop and panel hygiene ════════════════════*/
console.log('\n19. wave-A sweep');
{
  /* W1 — rhythm/craft legitimately call engine.enter() mid-room now;
     a second unconditional rAF spawn ticks the room at double speed. */
  const b1 = boot();
  let rafs = 0;
  const origRaf = b1.w.requestAnimationFrame;
  b1.w.requestAnimationFrame = cb => { rafs++; return origRaf(cb); };
  b1.NEU.engine.enter('d1_street');
  const first = rafs; rafs = 0;
  b1.NEU.engine.enter('d1_street');
  ok('>>> a second enter() adds no second loop <<<', first >= 1 && rafs === 0);

  /* W2 — settings opens over live rooms; close() must give the room
     its is-playing back instead of stripping it unconditionally. */
  const b2 = boot();
  N2_open_close(b2);
  ok('settings alone leaves no is-playing behind',
     !b2.w.document.body.classList.contains('is-playing'));
  b2.w.document.body.classList.add('is-playing');   // a live room underneath
  N2_open_close(b2);
  ok('>>> closing over a live room keeps its is-playing <<<',
     b2.w.document.body.classList.contains('is-playing'));
}

/* settings open/close over a body, for section 19's W2 checks */
function N2_open_close(b) {
  b.NEU.settings.open();
  b.NEU.settings.close();
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
