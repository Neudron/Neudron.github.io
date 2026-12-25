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
  const S = read('data/sheets.js');
  ok('sepulBody registered', /sepulBody:\s*\{[^}]*SepulcherBody\.png/.test(S));
  ok('sepulBodyAlt registered', /sepulBodyAlt:\s*\{[^}]*SepulcherBodyAlt\.png/.test(S));
  ok('sepulTail registered', /sepulTail:\s*\{[^}]*SepulcherTail\.png/.test(S));
  const [bw, bh] = pngDims('img/act4/calamity/SepulcherBody.png');
  const [aw, ah] = pngDims('img/act4/calamity/SepulcherBodyAlt.png');
  const [tw, th] = pngDims('img/act4/calamity/SepulcherTail.png');
  ok('Body file is 45x40', bw === 45 && bh === 40);
  ok('BodyAlt file is 47x45', aw === 47 && ah === 45);
  ok('Tail file is 30x30', tw === 30 && th === 30);

  const B = read('act4/boss-scal.js');
  const WORM = read('act4/scal-worm.js');
  ok('spawn seeds an initial straight spine of trail',
     /for \(var d = SEG_COUNT \* SEG_SPACING; d > 0; d -= TRAIL_STEP\)/.test(WORM));
  ok('trail samples by distance travelled, capped at 400',
     /dx \* dx \+ dy \* dy >= TRAIL_STEP \* TRAIL_STEP/.test(WORM) &&
     /var TRAIL_MAX\s*=\s*400;/.test(WORM));
  ok('beads walk the recorded arc at 34px spacing',
     /for \(i = trail\.length - 2; i >= 0 && k < SEG_COUNT; i--\)/.test(WORM) &&
     /var SEG_SPACING\s*=\s*34;/.test(WORM));
  ok('beads recomputed every tick',
     /function tick\(dt\)/.test(WORM) && /recordTrail\(\);\s+rebuildBeads\(\);/.test(WORM));
  ok('draw renders alternating body sprites',
     /if \(i % 4 === 3\)\s*\{[^}]*key = 'sepulBodyAlt';[\s\S]{0,120}?key = \(i % 2\) \? 'sepulHeart' : 'sepulBody';/.test(WORM));
  ok('tail drawn at the trail end', /spritePixi\(root, 'sepulTail'/.test(WORM));
}

/* ═══ 2. hearts on the body, not the head ═════════════════════════*/
console.log('\n2. hearts orbit a body segment');
{
  const B = read('act4/boss-scal.js');
  ok('hearts anchor to the arena\'s upper corners, not the worm',
     /\(left \? AX \+ 44 : AX \+ AW - 44\)/.test(B) && /AY \+ 46 \+ idx \* 28/.test(B));
  ok('>>> hearts never referenced the head or body position <<<',
     !/h\.x = sep\.x \+ Math\.cos\(hang\) \* hrad/.test(B) && !/si = Math\.min\(4, 2 \+/.test(B));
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
  ok('the wallN indexing is gone', !/\]\[wallN\]/.test(B));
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

/* ═══ 8. Calamitas charges with contact damage; the worm never does ═*/
console.log('\n8. charge + contact damage');
{
  const B = read('act4/boss-scal.js');
  const WORM = read('act4/scal-worm.js');
  ok('sepulcher telegraphs before dashing',
     WORM.indexOf("act: 'telegraph'") > -1 &&
     WORM.indexOf("act: 'telegraph'") < WORM.indexOf("act: 'dash'"));
  ok('the dash is a lunge, not a drift',
     /DASH_SPEED\s*=\s*420/.test(WORM) || /dashDirX \* DASH_SPEED/.test(WORM));
  ok('>>> a shared hitPlayer exists <<<', /function hitPlayer\(\)/.test(B));
  ok('bullets route through hitPlayer', /rr \* rr && hitPlayer\(\)\) return;/.test(B));
  /* 902cf05: her body only hurts inside an attack that moves her (the
     charge lunge, the dash), and those live in scal-attacks.js now. The
     frame loop in boss-scal has no standing contact check of its own. */
  const ATK = read('act4/scal-attacks.js');
  ok('>>> SC contact damage only while she lunges/dashes <<<',
     /A\.anim\('charging'\)[\s\S]{0,400}Math\.hypot\(A\.px - A\.bx, A\.py - A\.by\) < 26\) A\.hit\(\)/.test(ATK) &&
     !/Math\.hypot\(px - bx, py - by\) < \d+\)\s*hitPlayer/.test(B));
  ok('>>> the sepulcher itself deals no contact damage at all <<<',
     /deals no contact damage \(SepulcherHead\.cs sets NPC\.damage = 0\)/.test(B) && !/hypot\(px - sep\.x, py - sep\.y\)/.test(B));
  ok('>>> no contact damage while idle: the touch radius check is guarded <<<',
     !/&& \|\| true/.test(B));
}

/* ═══ 9-11. the old dart / fireblast / brothers code ═════════════
   902cf05 deleted the hand-rolled dart bursts, the paused fireblast and
   the brothers' volley/pause/swap loop, and ported Infernum's instead.
   The rules these sections pinned carry over to the port; each check
   below reads the code that now carries it. */
const ATK18 = read('act4/scal-attacks.js');
console.log('\n9. dart pattern is no longer stand-still-safe');
{
  /* DartBurstFans: 4 bursts a set (5 from phase 2), three sets */
  ok('>>> 4-5 bursts per set, three sets <<<',
     /nb = L >= 1 \? 5 : 4/.test(ATK18) && /if \(s >= 3\) return true;/.test(ATK18));
  ok('bursts are spaced 20 frames (~333 ms) apart', /\(lf - 30\) % 20 === 0/.test(ATK18));
  ok('>>> the gap moves deterministically between bursts <<<',
     /hole = \(k \* 3 \+ s \* 2\) % n/.test(ATK18));
  ok('the random-hole version is gone',
     !/if \(i === \(Math\.random\(\) \* n\) \| 0\) continue/.test(read('act4/boss-scal.js') + ATK18));
}

console.log('\n10. fireblast holds the beat');
{
  /* the V5 fireblast homes with inertia instead of pausing, then
     bursts into a ring on proximity or when its fuse runs out */
  ok('>>> fireblast homes with inertia <<<',
     /b\.vx = \(b\.vx \* \(m\.in - 1\) \+ Math\.cos\(a\) \* sp\) \/ m\.in/.test(ATK18));
  ok('>>> and bursts within 78 px of the soul <<<',
     /Math\.hypot\(A\.px - b\.x, A\.py - b\.y\) < 78\) b\.fuse = 0\.001/.test(ATK18));
  ok('gigablast bursts the same way, a bigger ring',
     /ringRamp\(q\.x, q\.y, giga \? 16 : 12/.test(ATK18));
}

console.log('\n11. brothers take a breath');
{
  const B = read('act4/boss-scal.js');
  ok('>>> volleys alternate on a clock: one brother every 1.1 s <<<',
     /broT = bros\.length === 1 \? 0\.7 : 1\.1;/.test(B));
  ok('>>> every third volley both fire together <<<', /bros\.length === 2 && broStep % 3 === 0/.test(B));
  ok('>>> the blade dashes to the far side <<<', /b\.dashTo = broX\(b\.kind, b\.x < AX \+ AW \/ 2 \? 1 : -1\)/.test(B));
  ok('brothers still enrage', /bros\[0\]\.enraged = true/.test(B));
  ok('>>> phase 2 still arrives after they fall <<<', /phase = 2; mode = 'fight'/.test(B));
  ok('>>> and she laughs when they are gone <<<', /she laughs\. that is the first noise she has made/.test(B));
}

/* ═══ 12. getScalAnim uses the real row bands ═════════════════════*/
console.log('\n12. frame mapping follows the mod source');
{
  const B = read('act4/boss-scal.js');
  ok('>>> bands table carries all seven FrameTypes <<<',
     /idle:.*\{ t: 0 \}/.test(B) &&
     /idle_fast:.*\{ t: 1 \}/.test(B) &&
     /casting:.*\{ t: 2 \}/.test(B) &&
     /gigablast:.*\{ t: 3 \}/.test(B) &&
     /gigablast_p2:.*\{ t: 4 \}/.test(B) &&
     /hellblast:.*\{ t: 5 \}/.test(B) &&
     /hellblast_p2:.*\{ t: 6 \}/.test(B));
  ok('>>> band 3 wraps into column 1 (frame.Y 21-41) <<<',
     /var fy = b\.t \* 6 \+ c;\s*var fy = b\.t \* 6 \+ c/.test(B) ||
     /return \{ frame: fy % 21, col: \(fy \/ 21\) \| 0 \}/.test(B));
  ok('the invented switch mapping is gone', !/f = 4 \+ \(\(scalAnimTimer \* fps\) % 4\); col = 1/.test(B));
  /* attacks live in scal-attacks.js (902cf05) and name their pose
     through the adapter's anim(), which sets scalAnimState */
  ok('the adapter sets the pose', /anim: function \(s\) \{ scalAnimState = s; \}/.test(B));
  ok('attacks name their pose: charging', /A\.anim\('charging'\)/.test(ATK18));
  ok('attacks name their pose: hellblast', /A\.anim\('hellblast'\)/.test(ATK18));
  ok('attacks name their pose: casting', /A\.anim\('casting'\)/.test(ATK18));
  ok('phase 2 swaps to the punch poses', /st === 'gigablast' && phase === 2/.test(B));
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
  ok('FACE knows the witch', /witch: 'img\/act4\/(?:original\/)?witch-face\.png'/.test(read('game/sans.js')));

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
  ok('>>> re-interacting mid-talk is a no-op <<<', /(NEU\.tboxOpen && NEU\.tboxOpen\(\)|tboxOpen\(\))\) return/.test(E));
  ok('>>> progress is keyed per room and entity <<<', /var dk = sys\.key\('d', e\)/.test(E) && /return prefix \+ ':' \+ id \+ ':'/.test(E)); /* B3-10 (PLAN 150): the key comes from the origin-aware helper, same d:<room>:<x,y> text */
  ok('>>> resumed talks start at the abandoned line <<<', /base\.slice\(at\)\.concat\(e\.close \|\| \['\.\.\.'\]\)/.test(E));
  ok('>>> fully-read talks replay whole <<<', /t >= 0 \? 0 : seen/.test(E));
}

/* ═══ 16. every quit button matches its ESC ═══════════════════════*/
console.log('\n16. quit buttons agree with ESC');
{
  const bullet = read('game/bullet.js');
  ok('>>> bullet: bhQuit confirms like ESC <<<', /confirmExit\('Bullet Hell', close\)/.test(bullet));
  const polt = read('act4/boss-polt.js');
  ok('>>> polt: poltQuit confirms like ESC <<<', /confirmExit\('Polterghast', close\)/.test(polt));
  const quiz = read('act4/quiz.js');
  ok('>>> quiz: quizQuit confirms like ESC <<<', /confirmExit\('Quiz', close\)/.test(quiz));
  const rhythm = read('act4/rhythm-art.js', 'act4/rhythm.js');
  ok('>>> rhythm: fnfQuit confirms like ESC <<<', /confirmExit\('Rhythm Game', close\)/.test(rhythm));
  const craft = read('act4/craft.js');
  ok('craft stays direct (nothing lost)', /engine\.enter\('h3_trip'/.test(craft) && !/confirmExit/.test(craft));
  const dark = read('game/dark.js');
  ok('dark stays direct (nothing lost)', !/confirmExit/.test(dark));
  const deck = read('game/deck.js');
  ok('deck stays direct (nothing lost)', !/confirmExit/.test(deck));
}

/* ═══ 17. regression: shared-#bh guard, Enter never crosses games ══*/
console.log('\n17. game routing guard');
{
  const B = read('act4/boss-scal.js');
  ok('>>> SC listens only while it is the active minigame <<<',
     /NEU\.activeMinigame !== 'scal'\) return/.test(B));
  const b2 = read('game/bullet.js');
  ok('>>> bullet close no longer bleeds into SC <<<', /NEU\.activeMinigame !== 'bullet'\) return/.test(b2));
}

/* ═══ 17b. regression: every room-level overlay claims the input ══*/
/* The shop, rhythm, craft, and polt overlays all open while the room
   is still running. Without a claim, one Escape reached BOTH handlers:
   the overlay asked "leave?" while the engine had already left the
   room underneath — declining stranded you in a dead room, and shop's
   close() crashed on an API that only rooms get (engine.busy). */
console.log('\n17b. overlays claim activeMinigame');
{
  const S = read('act4/shop.js');
  ok('>>> shop claims input on open <<<', /NEU\.activeMinigame = 'shop'/.test(S));
  ok('shop releases its own claim on close',
     /NEU\.activeMinigame === 'shop'\) NEU\.activeMinigame = null/.test(S));
  ok('>>> shop close no longer calls the rooms-only busy() <<<', !/engine\.busy/.test(S));

  const R = read('act4/rhythm-art.js', 'act4/rhythm.js');
  ok('>>> rhythm claims input on open <<<', /NEU\.activeMinigame = 'rhythm'/.test(R));
  ok('rhythm releases before re-entering the room',
     R.indexOf("=== 'rhythm') NEU.activeMinigame = null") < R.indexOf("engine.enter('d1_street'"));

  const C = read('act4/craft.js');
  ok('>>> craft claims input on open <<<', /NEU\.activeMinigame = 'craft'/.test(C));
  ok('craft releases its own claim on close',
     /NEU\.activeMinigame === 'craft'\) NEU\.activeMinigame = null/.test(C));

  const P = read('act4/boss-polt.js');
  ok('>>> polt claims input on open <<<', /NEU\.activeMinigame = 'polt'/.test(P));
  ok('polt releases its own claim on close',
     /NEU\.activeMinigame === 'polt'\) NEU\.activeMinigame = null/.test(P));

  /* the two that already did it stay honest */
  ok('bullet still sets its claim', /NEU\.activeMinigame = 'bullet';/.test(read('game/bullet.js')));
  ok('scal still sets its claim', /NEU\.activeMinigame = 'scal';/.test(read('act4/boss-scal.js')));
}

/* ═══ 18. regression: the five already-fixed bugs stay fixed ══════*/
console.log('\n18. no regressions in the earlier fixes');
{
  const B = read('act4/boss-scal.js');
  ok('no-sprite: the blitter honours cols', /var col = \(\(o\.col \|\| 0\) % cols \+ cols\) % cols/.test(read('data/sheets.js')));
  /* 902cf05 / e61c991: the fixed cycle became Infernum's tables with
     no-repeat bags, and the charges became TwinCharge / PredictiveCharge */
  ok('homing: fireblast still homes', /function homers\(st\)/.test(ATK18) && /homers\(st\);/.test(ATK18));
  ok('multi-charge burst: TwinCharge lunges twice', /ATK\.TwinCharge = function/.test(ATK18) &&
     /A\.anim\('charge_telegraph'\)/.test(ATK18));
  ok('>>> the cycle is a no-repeat bag, never the same attack twice <<<',
     /function refill\(\)/.test(ATK18) && /function cycleNext\(\)/.test(ATK18));
}

/* ═══ 19. wave-A sweep: loop, panel, and timer hygiene ════════════*/
console.log('\n19. wave-A sweep');
{
  /* W1 — rhythm/craft legitimately call engine.enter() mid-room now;
     a second unconditional rAF spawn ticks the room at double speed. */
  const E = read('core/engine.js');
  ok('>>> enter() spawns its loop only when not already running <<<',
     /if \(!running\) \{\s*running = true; last = performance\.now\(\);\s*requestAnimationFrame\(step\);\s*\}/.test(E));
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
  const S = read('core/settings.js');
  ok('settings.open() captures the body state before claiming it',
     /wasPlaying = document\.body\.classList\.contains\('is-playing'\);\s*document\.body\.classList\.add\('is-playing'\)/.test(S));
  ok('>>> settings.close() only strips is-playing if it added it <<<',
     /if \(!wasPlaying\) document\.body\.classList\.remove\('is-playing'\)/.test(S));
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
  ok('>>> settings Escape claims the event <<<',
     /e\.key === 'Escape'\) \{\s*e\.preventDefault\(\);\s*e\.stopImmediatePropagation\(\);[\s\S]{0,400}?if \(inPanes\)[\s\S]{0,220}?close\(\);\s*\}\s*return;/.test(S));
  const D = read('core/dev.js');
  ok('>>> dev console Escape claims the event <<<',
     /e\.key === 'Escape'\) \{\s*e\.preventDefault\(\);\s*e\.stopImmediatePropagation\(\);[\s\S]{0,200}?hide\(\);/.test(D));

  /* W4 — dying mid multi-charge then retrying hit an early-return
     forever: open() reset everything except the charge vars. */
  const B = read('act4/boss-scal.js');
  /* the charge vars left boss-scal with 902cf05: the charge is an attack
     in scal-attacks.js, and open() re-attaches a fresh machine; what is
     left of the charge in boss-scal (the fireball hold) is zeroed */
  ok('>>> open() zeroes every remaining charge var (diveT is gone with dive()) <<<',
     /charging = false; chargeF = 0; shotCd = 0;/.test(B) && !/diveT|chargeBurstMax/.test(B));

  /* W5 — the 900ms charge telegraph outlived close(); reopening inside
     the window fired it into the new fight untelegraphed. */
  const P = read('act4/boss-polt.js');
  /* the charge is game-clock now (warnAt): a pause or a death holds it, so
     close() just zeroes warnAt, as C13 carry needs */
  ok('polt charge runs on the game clock (warnAt)', /warnAt = t \+ 0\.9;/.test(P) && !/setTimeout\(doCharge/.test(P));
  ok('>>> close() clears the pending charge <<<', /warnAt = 0; chargePath = null;/.test(P));

  /* W6 — the call→response concat timeout survived close/reopen and
     duplicated notes onto the fresh round. */
  const R = read('act4/rhythm-art.js', 'act4/rhythm.js');
  /* the song book (merchant-score.chartForSong) builds the call AND the response up front, so there is
     no phase timer left to leak. The one timer left is the 900 ms removal of the cast "DMG" popup node:
     pure DOM cleanup that touches no round state, and a closed round's wrap is gone anyway. */
  ok('rhythm builds both halves of a round up front',
     /MSC\.chartForSong\(round, tierIndex\(\), getSeed\(\)\)/.test(R));
  const timers = R.match(/(setTimeout|setInterval)\([^\n]*/g) || [];
  ok('>>> rhythm schedules no timers that could outlive a round <<<',
     timers.length === 1 && /^setTimeout\(function \(\) \{ d\.remove\(\); \}, 900\);$/.test(timers[0]) && !/setInterval/.test(R));
  ok('>>> close() stops the round <<<', /function leave\(\) \{\s*running = false;/.test(R));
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
  const D = read('game/dark.js');
  ok('>>> dark: interact() gates the door on endless <<<',
     /function interact\(\)[\s\S]{0,500}?if \(endless\) return;\s*if \(!near\(DOOR\)\) return;/.test(D));

  /* D2 — a stale death rAF after Enter-restart flipped finish(false)
     on the fresh run. */
  const B = read('game/bullet.js');
  ok('>>> bullet: deathStep stands down when not dying or hidden <<<',
     /function deathStep\(now\) \{[\s\S]{0,200}?if \(!dying \|\| wrap\.hidden\) return;/.test(B));
  ok('>>> bullet: begin() clears dying so the stale frame exits <<<',
     /function begin\(\) \{\s*dying = 0;[\s\S]{0,200}?won = false; (chargeWon = false; )?cheat = '';/.test(B));

  /* D3 — line 90's redeclaration silently reverted the beam width. */
  ok('>>> bullet: BL_HALF declared exactly once <<<',
     (B.match(/BL_HALF\s*=/g) || []).length === 1);
  ok('and it is the tuned 24', /var BL_HALF = 24;/.test(B));

  /* D4 — chip-spam or double-click started two step loops. */
  ok('>>> deck: open() re-entry guard <<<',
     /function open\((opts)?\) \{\s*if \(open_\) return;/.test(read('game/deck.js')));
  ok('>>> bullet: open() re-entry guard <<<',
     /function open\(opts\) \{[\s\S]{0,120}?if \(running\) return;/.test(B));
  ok('>>> dark: open() re-entry guard <<<',
     /function open\(opts\) \{\s*if \(running\) return;/.test(D));

  /* D5 — reload with crack_clicks>=3 left an inert portal, and every
     knock leaked an AudioContext. */
  const C = read('act4/crack.js');
  /* megaplan W3.1: the opened crack is a dungeon portal, not a Polterghast summon */
  ok('>>> crack: clicking an opened portal enters the dungeon <<<',
     /if \(opened\) \{[\s\S]{0,160}?enterDungeon\(\);/.test(C) &&
     /NEU\.plat && NEU\.plat\.open\) NEU\.plat\.open\('d0'\)/.test(C));
  ok('crack: opened clicks return either way',
     /if \(!armed\) return;[\s\S]{0,300}?if \(opened\) \{/.test(C));
  ok('>>> crack: exactly one AudioContext construction site <<<',
     (C.match(/new \(window\.AudioContext/g) || []).length === 1);
  ok('>>> crack: the context is lazily created once and reused <<<',
     /var [^\n]*\bactx = null/.test(C) && /if \(!actx\) actx = new \(window\.AudioContext/.test(C));

  /* D6 — take() re-ran during the close delay: duplicate soup,
     mushrooms taken twice, stacked timers. */
  const K = read('act4/craft.js');
  ok('>>> craft: module-level taken flag <<<', /var taken = false;/.test(K));
  ok('>>> craft: take() is one-shot per grid <<<',
     /if \(taken \|\| !matches\(\)\) return;\s*taken = true;/.test(K));
  ok('>>> craft: open() resets taken <<<', /taken = false;[\s\S]{0,900}?render\(\);/.test(K));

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
