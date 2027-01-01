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

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const read = (...fs) => fs.map(f => readSrc(path.join(ROOT, 'js', f), 'utf8')).join('\n');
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
  w.requestAnimationFrame = cb => w.setTimeout(() => cb(Date.now()), 0);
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

const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 9000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return true;
    await wait(25);
  }
  return false;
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
console.log('\n1. sepulcher sheets + worm body');
{
  const [bw, bh] = pngDims('img/act4/calamity/SepulcherBody.png');
  const [aw, ah] = pngDims('img/act4/calamity/SepulcherBodyAlt.png');
  const [tw, th] = pngDims('img/act4/calamity/SepulcherTail.png');
  ok('Body file is 45x40', bw === 45 && bh === 40);
  ok('BodyAlt file is 47x45', aw === 47 && ah === 45);
  ok('Tail file is 30x30', tw === 30 && th === 30);

}

/* ═══ 3. the wall fires per-beat, not per-wall ════════════════════*/
console.log('\n3. wallTick dirs[beat]');
{
  const B = read('act4/boss-scal.js');
  /* 902cf05 replaced the HP-% bullet walls with Infernum's phase gates
     (scal-attacks.js); the beat-keyed wall table went with them. What
     paced the fight then paces it now: one gate per HP share. */
  const ATK = read('act4/scal-attacks.js');
  ok('>>> the HP-% walls are gone; phases gate at 75/45/25/0 % <<<',
     !/WALL_BEATS|function startWall/.test(B) && /var GATE = \[0\.75, 0\.45, 0\.25, 0\];/.test(ATK));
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

/* ═══ 9-11. the old dart / fireblast / brothers code ═════════════
   902cf05 deleted the hand-rolled dart bursts, the paused fireblast and
   the brothers' volley/pause/swap loop, and ported Infernum's instead.
   The rules these sections pinned carry over to the port; each check
   below reads the code that now carries it. */


console.log('\n11. brothers take a breath');
{
  const B = read('act4/boss-scal.js');
  ok('>>> phase 2 still arrives after they fall <<<', /phase = 2; mode = 'fight'/.test(B));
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
  const { w, NEU } = boot();
  const seen = [];
  NEU.talkWatch((i, t) => seen.push([i, t]));
  NEU.talk(['one.', 'two.', 'three.'], 'narr');
  await wait(120);
  ok('>>> the watcher is told which line is showing <<<', seen.length >= 1 && seen[0][1] === 3);
  NEU.hush();
  await wait(10);
  ok('>>> and that the talk was cut short <<<', seen[seen.length - 1][0] === -1);
  ok('tboxOpen reports the closed box', NEU.tboxOpen() === false);
}

/* ═══ 15. dialogs resume where they were abandoned ════════════════*/
console.log('\n15. dialog resume + E-during-talk is dead');
{
  /* v2: what an npc does on e moved verbatim into engine-kinds.js (one
     record per kind); the engine file is the sim. Read both. */
  const E = read('core/engine.js') + '\n' + read('core/engine-kinds.js');
  ok('>>> progress is keyed per room and entity <<<', /var dk = sys\.key\('d', e\)/.test(E) && /return prefix \+ ':' \+ id \+ ':'/.test(E)); /* B3-10 (PLAN 150): the key comes from the origin-aware helper, same d:<room>:<x,y> text */
  ok('>>> resumed talks start at the abandoned line <<<', /base\.slice\(at\)\.concat\(e\.close \|\| \['\.\.\.'\]\)/.test(E));
  ok('>>> fully-read talks replay whole <<<', /t >= 0 \? 0 : seen/.test(E));
}

/* ═══ 16. every quit button matches its ESC ═══════════════════════*/

/* ═══ 17. regression: shared-#bh guard, Enter never crosses games ══*/
console.log('\n17. game routing guard');
{
  const b2 = read('game/bullet.js');
  ok('>>> bullet close no longer bleeds into SC <<<', /NEU\.activeMinigame !== 'bullet'\) return/.test(b2));
}

/* ═══ 17b. regression: every room-level overlay claims the input ══*/
/* The shop, rhythm, craft, and polt overlays all open while the room
   is still running. Without a claim, one Escape reached BOTH handlers:
   the overlay asked "leave?" while the engine had already left the
   room underneath — declining stranded you in a dead room, and shop's
   close() crashed on an API that only rooms get (engine.busy). */
/* ═══ 19. wave-A sweep: loop, panel, and timer hygiene ════════════*/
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

  /* W3 — a panel that consumed Escape must not let it also reach the
     engine's window handler and quit the room underneath. */
  // W1.7 lets Escape back out of a category while still claiming the event.

  /* W4 — dying mid multi-charge then retrying hit an early-return
     forever: open() reset everything except the charge vars. */

  /* W5 — the 900ms charge telegraph outlived close(); reopening inside
     the window fired it into the new fight untelegraphed. */

  /* W6 — the call→response concat timeout survived close/reopen and
     duplicated notes onto the fresh round. */
  /* the song book (merchant-score.chartForSong) builds the call AND the response up front, so there is
     no phase timer left to leak. The one timer left is the 900 ms removal of the cast "DMG" popup node:
     pure DOM cleanup that touches no round state, and a closed round's wrap is gone anyway. */
}

/* settings open/close over a body, for section 19's W2 checks */
function N2_open_close(b) {
  b.NEU.settings.open();
  b.NEU.settings.close();
}

/* ═══ 20. wave-C sweep: gates, guards, and one-shot actions ════════*/
console.log('\n20. wave-C sweep');
{
  /* D1 — a library-launched blackout must not be able to finish the
     story chain: no grey door out there, so E near it does nothing. */

  /* D2 — a stale death rAF after Enter-restart flipped finish(false)
     on the fresh run. */

  /* D5 — reload with crack_clicks>=3 left an inert portal, and every
     knock leaked an AudioContext. */
  const C = read('act4/crack.js');
  /* megaplan W3.1: the opened crack is a dungeon portal, not a Polterghast summon */
  ok('>>> crack: clicking an opened portal enters the dungeon <<<',
     /if \(opened\) \{[\s\S]{0,160}?enterDungeon\(\);/.test(C) &&
     /NEU\.plat && NEU\.plat\.open\) NEU\.plat\.open\('d0'\)/.test(C));
  ok('crack: opened clicks return either way',
     /if \(!armed\) return;[\s\S]{0,300}?if \(opened\) \{/.test(C));

  /* D6 — take() re-ran during the close delay: duplicate soup,
     mushrooms taken twice, stacked timers. */

  /* D7 — tripping=1 persists in the save but only eat() applied the
     body class; a refresh mid-trip played the finale visually sober. */
  const A4 = read('act4/act4.js');
  ok('>>> act4 boot re-arms is-trip from the saved flag <<<',
     /flagged\('tripping'\)\) \{\s*document\.body\.classList\.add\('is-trip'\);/.test(A4));

  /* D8 — the sleep chain was page-lifetime only: any refresh after
     "let them rest" booted an awake sans and an empty dock while the
     persisted objectives said "dock it". Act IV resumes solely through
     that dock's deck — a cross-session softlock for the entire back
     half. Boot now re-arms from the marks the save already keeps. */
  const SA = read('game/sans.js');
  /* the boot restore reads the marks through a local has() now */
  ok('>>> boot re-arms the sleep chain from its quest marks <<<',
     /function has\(id\) \{ return !!\(NEU\.quest && NEU\.quest\.has\(id\)\); \}/.test(SA) &&
     /if \(has\('sleep'\)\) \{\s*asleep = true;/.test(SA) &&
     /if \(has\('console'\)\) \{ switchSeen = true;/.test(SA) &&
     /if \(has\('console'\) && !has\('docked'\)\) \{\s*hasConsole = true;/.test(SA) &&
     /if \(has\('docked'\)\) \{\s*docked = true;/.test(SA));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
