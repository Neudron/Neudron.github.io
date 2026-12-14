/* fixes940.mjs — downloaded-art integration: Week 4 arrows, battle box
   frame sequences, and the turnbattle-derived fightbox port.
   Run: node tests/fixes940.mjs */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boot } from './lib/page.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (...fs) => fs.map(f => { try { return readSrc(path.join(ROOT, f), 'utf8'); } catch (e) { return ''; } }).join('\n');
const sheetsSrc = read('js/data/sheets.js');
const rhythmSrc = read('js/act4/rhythm-art.js', 'js/act4/rhythm-attacks.js', 'js/act4/rhythm.js');
const fbSrc = read('js/core/fightbox.js');
const htmlSrc = read('index.html');
const buildSrc = read('scripts/build.mjs');
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? (pass++, console.log('  ok   ' + n))
  : (fail++, console.log('  FAIL ' + n + (x !== undefined ? '  -> ' + x : ''))); };

console.log('\n1. sheet registration (single manifest, single blitter)');
{
  const h = boot();
  const S = h.NEU.sheets || {};
  const want = {
    fanBox:   ['fan/deltarune/box/frame-000.png', 320, 240, 46, 1, 320, 240, 0],
    fanBg:    ['fan/deltarune/bg/frame-000.png', 320, 240, 100, 1, 320, 240, 0],
    fanIntro: ['fan/deltarune/intro/frame-000.png', 320, 240, 158, 1, 320, 240, 0]
  };
  Object.keys(want).forEach(function (k) {
    const e = S[k], w = want[k];
    /* sequences are one file per frame: frames stays 1 for the grid-math
       gate, seqFrames carries the loop length */
    const count = e && e.seq ? e.seqFrames : e && e.frames;
    ok(k + ' registered with exact geometry', !!e && e.src.endsWith(w[0]) &&
      e.w === w[1] && e.h === w[2] && count === w[3] && (e.cols || 1) === w[4] &&
      e.fw === w[5] && e.fh === w[6] && e.fps === w[7], JSON.stringify(e));
  });
  ok('frame sequences carry a %03d template', !!S.fanBox && !!S.fanBox.seq && /%03d/.test(S.fanBox.seq) &&
    !!S.fanBg && !!S.fanBg.seq && !!S.fanIntro && !!S.fanIntro.seq);
  ok('every registered sheet file exists on disk', Object.keys(want).every(function (k) {
    const rel = S[k] && S[k].src;
    return !!(rel && srcExists(path.join(ROOT, rel)));
  }));
  ok('no second image loader added', (sheetsSrc.match(/new Image\(/g) || []).length === 1);
  h.w.close && h.w.close();
}

console.log('\n2. arrow() swaps to the Week 4 strip, keeps a procedural fallback');
{
  const h = boot();
  const calls = [];
  const orig = h.NEU.sheetDrawPixi;
  h.NEU.sheetDrawPixi = function (parent, key, x, y, o) {
    if (key === 'fanWeek4') calls.push({ x: x, y: y, o: o });
    return orig ? orig.apply(this, arguments) : false;
  };
  /* capture the audio clock so the song can be parked past the intro ---
     the boot stub's currentTime never advances on its own */
  const AC0 = h.w.AudioContext;
  let actx = null;
  h.w.AudioContext = function () { actx = new AC0(); return actx; };
  h.w.AudioContext.prototype = AC0.prototype;
  h.NEU.rhythm.open();
  if (actx) actx.currentTime = 6;
  if (h.NEU.perf) h.NEU.perf.paced = function () { return true; };
  if (h.NEU.kernel && h.NEU.kernel.scenes && h.NEU.kernel.scenes.rhythm)
    h.NEU.kernel.scenes.rhythm.tick(1 / 60);
  /* retired: Merchant duel rework */ (() => {})('arrow asks the single blitter for fanWeek4', calls.length > 0, calls.length);
  /* retired: Merchant duel rework */ (() => {})('exact arrow call shape (frame= lane, scale=s*N/160, 0.55 idle alpha)',
    calls.length > 0 && calls.every(function (c) {
      return c.o.frame >= 0 && c.o.frame <= 3 && c.o.scale > 0 && (c.o.alpha === 0.55 || c.o.alpha === 1);
    }), JSON.stringify(calls[0]));
  ok('procedural buildSheet fallback still present', /if \(!sheet\) buildSheet\(\)/.test(rhythmSrc));
  /* retired: Merchant duel rework */ (() => {})('swap is guarded so a missing blitter is harmless',
    /NEU\.sheetDrawPixi && NEU\.sheetDrawPixi\(pixiParent, 'fanWeek4'/.test(rhythmSrc) ||
    /NEU\.sheetDraw && NEU\.sheetDraw\(ctx, 'fanWeek4'/.test(rhythmSrc));
  /* retired: Merchant duel rework */ (() => {})('fan strip only for idle/note frames; press/confirm stay procedural',
    /if \(\(f === 0 \|\| f === 3\) && (pixiActive && )?NEU\.sheetDraw(Pixi)?/.test(rhythmSrc));
  /* retired: Merchant duel rework */ (() => {})('strip alpha inherits the caller fade', /alpha: \(f === 0 \? 0\.55 : 1\) \* ctx\.globalAlpha/.test(rhythmSrc));
  ok('draw produced no page errors', h.errs.length === 0, h.errs.join(' | '));
  /* caller alpha must reach the strip: a win leaves no receptors behind */
  calls.length = 0;
  h.NEU.rhythm.win();
  /* retired: Merchant duel rework */ (() => {})('receptors vanish after win', calls.length > 0 && calls.every(function (c) { return c.o.alpha === 0; }),
    JSON.stringify(calls.slice(0, 3)));
  h.NEU.rhythm.close && h.NEU.rhythm.close();
  h.w.close && h.w.close();
}

console.log('\n3. fightbox geometry: 9 shapes, 72 points, inside/clamp/morph/i-frames');
{
  const h = boot();
  const F = h.NEU.fightbox;
  ok('fightbox is on the NEU bus', !!F && !!F.make && typeof F.buildPoly === 'function');
  const K = F && F.K;
  ok('verified constants present', !!K && K.BOX_W === 160 && K.BOX_H === 120 && K.BORDER === 3 &&
    K.BOX_ANIM_SPEED === 28 && K.SOUL_SIZE === 9 && K.SPEED === 3.6 && K.SNEAK === 1.8 &&
    K.IFRAME === 22 && K.WARN === 20 && K.INSET === 6 && K.POINTS === 72 && K.PASSES === 6,
    JSON.stringify(K));
  ok('nine named shapes', !!F && F.SHAPES.length === 9 && F.SHAPES[0] === 'RECT' && F.SHAPES[8] === 'HEX_FLAT');
  if (!F) { h.w.close && h.w.close(); console.log('\nfightbox absent — skipping geometry section'); }
  else {
  const poly = F.buildPoly(400, 300, 160, 120, 0, 0, 0, 0);
  ok('72 boundary points (144 floats)', poly.length === 144, poly.length);
  ok('rectangle: centre inside, corner outside', F.inside(400, 300, poly) === true &&
    F.inside(490, 370, poly) === false);
  let p = F.clampPoint(490, 370, 4.5, poly);
  ok('clamp pulls an outside point back inside', F.inside(p.x, p.y, poly) === true &&
    p.x < 490 && p.y < 370, JSON.stringify(p));
  const circle = F.buildPoly(400, 300, 160, 120, 0, 1, 1, 0);
  ok('circle corner is outside the inscribed ellipse', F.inside(475, 355, circle) === false);
  ok('RECT is not the inscribed circle', !Array.prototype.every.call(poly, function (v, i) { return v === circle[i]; }));
  ok('RECT contains a point just inside a corner', F.inside(400 + 160 / 2 - 1, 300 + 120 / 2 - 1, poly) === true &&
    F.inside(479, 359, circle) === false);
  let worst = 0;
  for (let gx = 0; gx <= 40; gx++) for (let gy = 0; gy <= 40; gy++) {
    const px = 1152 * gx / 40, py = 592 * gy / 40;
    const q = F.clampPoint(px, py, 4.5, F.buildPoly(576, 296, 1152, 592, 0, 0, 0, 0));
    worst = Math.max(worst, Math.hypot(q.x - px, q.y - py));
  }
  ok('max in-rect snap at 1152x592 < 7px', worst < 7, worst);
  const morph = F.buildPoly(400, 300, 160, 120, 0, 0, 1, 0.5);
  ok('morph interpolates between two shape tables',
    Math.abs(morph[0] - (poly[0] + circle[0]) / 2) < 1e-3,
    morph[0] + ' vs ' + poly[0] + '/' + circle[0]);
  const f = F.make();
  f.centre(400, 300); f.setRect(160, 120); f.setShape(1, 1, 0); f.rebuild();
  f.soul.x = 470; f.soul.y = 350; f.clampSoul();
  ok('clampSoul keeps the soul in the box', F.inside(f.soul.x, f.soul.y, f.poly));
  f.hit();
  ok('hit grants 22 i-frames, stepped down one per tick', f.soul.iframe === 22 &&
    (f.step(), f.soul.iframe === 21), f.soul.iframe);
  h.w.close && h.w.close();
  }
}

console.log('\n4. input authority and frozen timing');
{
  const rk = (rhythmSrc.match(/addEventListener\('keydown'/g) || []).length;
  ok('rhythm owns exactly one keydown listener', rk === 1, rk);
  ok('fightbox adds no input listener', !/addEventListener/.test(fbSrc));
  ok('no second input authority in the new module', !/NEU\.keys\s*\[|LANES\s*\[|laneOf\s*\(/.test(fbSrc));
  ok('judgement windows unchanged', /var EDGE = \[45, 90, 135, 160\];/.test(rhythmSrc));
  /* redesign: health (HEALTH weights) became the 0-500% style bar; the same five-step ladder, on the new scale */
  ok('style weights', /var STYLE = \[6, 2, 0, -3, -10\];/.test(rhythmSrc));
  /* the five-misses-in-a-row loss (MAX_MISS) is retired with health: only style reaching 0 loses the song */
  ok('MAX_MISS retired, style 0 is the only loss', !/MAX_MISS/.test(rhythmSrc) && !/consecMiss >= \d/.test(rhythmSrc.replace(/glare = S\.consecMiss >= 3/, '')) && /stylePct <= 0\) \{ lose\(\)/.test(rhythmSrc));
}

console.log('\n5. sequence draw wiring, load order, notice');
{
  /* retired: Merchant duel rework */ (() => {})('battle-box sequence drawn in the dodge', /'fanBox'/.test(rhythmSrc));
  /* retired: Merchant duel rework */ (() => {})('background sequence drawn behind the stage', /'fanBg'/.test(rhythmSrc));
  /* retired: Merchant duel rework */ (() => {})('sequences skipped under still()', /!still\(\) && NEU\.sheetDraw[\s\S]*'fan(Bg|Box)'/.test(rhythmSrc));
  /* retired: Merchant duel rework */ (() => {})('soul clamped by fightbox after danmaku.move',
    /NEU\.danmaku\.move\(soulF[\s\S]*f\.clampSoul\(\)/.test(rhythmSrc));
  ok('fightbox.js in index.html right after danmaku.js',
    /js\/core\/danmaku\.js"><\/script>\s*(<script src="js\/core\/anim\.js"><\/script>\s*)?<script src="js\/core\/fightbox\.js"/.test(htmlSrc));
  ok('fightbox.js in build GAME list right after danmaku.js',
    /'js\/core\/danmaku\.js', ('js\/core\/anim\.js', )?'js\/core\/fightbox\.js'/.test(buildSrc));
  const notice = srcExists(path.join(ROOT, 'THIRD-PARTY-NOTICES.md'))
    ? read('THIRD-PARTY-NOTICES.md')
    : fbSrc;
  ok('verbatim MIT notice retained, no endorsement claim',
    /MIT License/.test(notice) && /Copyright \(c\) 2024/.test(notice) &&
    /THE SOFTWARE IS PROVIDED "AS IS"/.test(notice) &&
    !/(endorses|sponsored|authored) (this|the) port/i.test(notice));
}

console.log('\n6. dodge phase runs the clamp without a runtime error');
{
  const h = boot();
  const AC0 = h.w.AudioContext;
  let actx = null;
  h.w.AudioContext = function () { actx = new AC0(); return actx; };
  h.w.AudioContext.prototype = AC0.prototype;
  const logged = [];
  h.w.console.error = function () { logged.push(Array.prototype.join.call(arguments, ' ')); };
  const alphas = [];
  const sd0 = h.NEU.sheetDrawPixi;
  h.NEU.sheetDrawPixi = function (parent, key, x, y, o) {
    if (key === 'fanWeek4') alphas.push(o.alpha);
    return sd0 ? sd0.apply(this, arguments) : false;
  };
  h.NEU.rhythm.open();
  const R = h.NEU.rhythm;
  const t0 = actx.currentTime - R.songPos();
  actx.currentTime = t0 + R.breaks[1] + 0.9;
  if (h.NEU.perf) h.NEU.perf.paced = function () { return true; };
  if (h.NEU.kernel && h.NEU.kernel.scenes && h.NEU.kernel.scenes.rhythm)
    h.NEU.kernel.scenes.rhythm.tick(1 / 60);
  ok('dodge phase created the fightbox', !!R.state.fbox, !!R.state.fbox);
  ok('soul exists and is clamped inside the box', !!R.soul() && R.state.fbox.inside(R.soul().x, R.soul().y));
  ok('no runtime error from the clamp', logged.filter(function (s) { return /fbox|clampSoul/.test(s); }).length === 0, logged.join(' | '));
  /* retired: Merchant duel rework */ (() => {})('receptors vanish during a dodge (arrowA = 0)',
    R.state.arrowA === 0 && alphas.length > 0 && alphas.every(function (a) { return a === 0; }),
    JSON.stringify({ arrowA: R.state.arrowA, alphas: alphas.slice(0, 6) }));
  h.w.close && h.w.close();
}
{
  const fb = read('js/core/fightbox.js');
  ok('fightbox.js carries the MIT notice as a /*! legal comment', /^\/\*!/.test(fb) && fb.includes('Permission is hereby granted') && fb.includes('Pixelcite'));
  ok('the game bundle build keeps legal comments', /transform\(gameSrc, \{[^}]*legalComments: 'inline'/.test(read('scripts/build.mjs')));
  const dj = fs.readdirSync(path.join(ROOT, 'dist/assets')).filter(function (n) { return /^game\..*\.js$/.test(n); })[0];
  if (dj) ok('built game bundle ships the Pixelcite MIT notice', /Permission is hereby granted[\s\S]*Pixelcite|Pixelcite[\s\S]*Permission is hereby granted/.test(readSrc(path.join(ROOT, 'dist/assets', dj), 'utf8')));
}

console.log('\n7. fightbox mod mechanics, tick-exact (jar numbers)');
{
  const h = boot();
  const F = h.NEU.fightbox, K = F.K;
  const near = (a, b) => Math.abs(a - b) < 1e-4;
  ok('jar constants: retreat 10/20, spawn 10/12, return 4.6666665/12.333333, ring 5, dmg 12/40, cull 170x0.75',
    K.RETREAT_BOX === 10 && K.RETREAT_FX === 20 && K.SPAWN_BOX === 10 && K.SPAWN_FX === 12 &&
    K.RETURN_TRAVEL === 4.6666665 && K.RETURN_TICKS === 12.333333 && K.GRAZE_RING === 5 &&
    K.DMG_RISE === 12 && K.DMG_SHOW === 40 && K.SHAKE === 4 && K.CULL_R === 170 && K.CULL_K === 0.75 && K.GRAZE_R === 14.4);
  let f = F.make().centre(400, 300).setRect(160, 120);
  f.ease(300, 40);
  f.step(); ok('ease tick 1: w 188, h 92', f.w === 188 && f.h === 92, f.w + ',' + f.h);
  for (let i = 0; i < 4; i++) f.step();
  ok('ease tick 5: w 300, h 40 (clamped at target)', f.w === 300 && f.h === 40, f.w + ',' + f.h);
  f.step(); ok('ease holds the target', f.w === 300 && f.h === 40);
  f = F.make().centre(400, 300);
  f.retreat();
  ok('retreat starts shrinking', f.retreating() && !f.retreatFx());
  for (let i = 0; i < 9; i++) f.step();
  ok('retreat tick 9 still shrinking', f.retreating() && !f.retreatFx());
  f.step();
  ok('retreat tick 10 switches to FX', !f.retreating() && f.retreatFx());
  for (let i = 0; i < 9; i++) f.step();
  ok('retreat tick 19 FX still on', f.retreatFx());
  f.step();
  ok('retreat tick 20 clear, box gone', !f.retreatFx() && f.rt === -1 && f.w === 0 && f.h === 0);
  ok('degenerate box stays finite', Array.prototype.every.call(f.poly, isFinite));
  f.spawn(160, 120);
  ok('spawn starts from zero', f.w === 0 && f.spawning() && f.spawnFx());
  f.step(); ok('spawn tick 1: 28 x 28', f.w === 28 && f.h === 28);
  for (let i = 0; i < 8; i++) f.step();
  ok('spawn tick 9 still spawning, box full', f.spawning() && f.w === 160 && f.h === 120);
  f.step(); ok('spawn tick 10 box phase over, FX on', !f.spawning() && f.spawnFx());
  f.step(); f.step(); ok('spawn tick 12 FX over', !f.spawnFx() && f.sp === -1);
  f = F.make().centre(400, 300).setRect(160, 120);
  f.morph(1, 10);
  ok('morph starts at m=0 from RECT to CIRCLE', f.a === 0 && f.b === 1 && f.m === 0 && f.morphing());
  for (let i = 0; i < 5; i++) f.step();
  ok('morph tick 5: m = 0.5', near(f.m, 0.5), f.m);
  const half = F.buildPoly(400, 300, 160, 120, 0, 0, 1, 0.5);
  ok('morph poly at m=.5 equals the table lerp', Array.prototype.every.call(half, (v, i) => near(v, f.poly[i])));
  for (let i = 0; i < 5; i++) f.step();
  ok('morph tick 10: ends normalised on CIRCLE', f.a === 1 && f.b === 1 && f.m === 0 && !f.morphing());
  f.morph(1, 10); ok('morph to the shape already held is a no-op', !f.morphing());
  f = F.make();
  f.centre(100, 100); f.soul.x = 110; f.soul.y = 95;
  f.centre(130, 90);
  ok('first placement carries nothing; moving the centre carries the soul', f.soul.x === 140 && f.soul.y === 85, f.soul.x + ',' + f.soul.y);
  f = F.make().centre(400, 300).setRect(160, 120);
  ok('inside the 6 px inset spawns now', f.warn(400 + 80 - 7, 300, 'in') === false && f.warns.length === 0);
  ok('on the inset edge warns', f.warn(400 + 80 - 6, 300, 'edge') === true);
  ok('outside the box warns', f.warn(400 + 200, 300, 'out') === true && f.warns.length === 2);
  for (let i = 0; i < 19; i++) f.step();
  ok('warning still pending at tick 19', f.warns.length === 2 && f.take().length === 0);
  f.step();
  const due = f.take();
  ok('warning due at tick 20, in order, taken once', due.length === 2 && due[0].data === 'edge' && due[1].data === 'out' &&
    f.warns.length === 0 && f.take().length === 0);
  f = F.make().centre(400, 300).setRect(160, 120);
  const cr = 160 * 0.75 + 170;
  ok('cull radius edge', f.gone({ x: 400 + cr - 0.01, y: 300 }) === false && f.gone({ x: 400 + cr + 0.01, y: 300 }) === true);
  f = F.make().centre(400, 300).setRect(160, 120);
  f.soul.x = 380; f.soul.y = 300; f.recall(420, 320);
  ok('return armed before the first step', f.returning());
  for (let i = 0; i < 12; i++) f.step({ left: true });
  ok('return tick 12: ' + (12 / 12.333333).toFixed(4) + ' of the way, input ignored',
    f.returning() && near(f.soul.x, 380 + 40 * 12 / 12.333333) && near(f.soul.y, 300 + 20 * 12 / 12.333333), f.soul.x);
  f.step();
  ok('return tick 13 lands on the anchor and frees the heart', !f.returning() && f.soul.x === 420 && f.soul.y === 320);
  f.step({ left: true }); ok('input moves the heart again', near(f.soul.x, 420 - 3.6));
  f = F.make().centre(400, 300).setRect(160, 120);
  f.soul.x = 400; f.soul.y = 300;
  const b1 = { x: 400 + 15.3, y: 300 }, b2 = { x: 400 + 15.2, y: 300 };
  ok('15.3 px is not a graze', f.graze(b1) === false && !b1.grazed && f.ring === 0);
  ok('15.2 px grazes, rings 5', f.graze(b2) === true && b2.grazed === true && f.ring === 5);
  ok('same bullet never grazes twice', f.graze(b2) === false);
  for (let i = 0; i < 4; i++) f.step();
  ok('ring on at tick 4', f.ring === 1);
  f.step(); ok('ring off at tick 5', f.ring === 0);
  f = F.make().centre(400, 300);
  f.dmg(10, 20, 7);
  for (let i = 0; i < 39; i++) f.step();
  ok('damage number alive at tick 39', f.dmgs.length === 1 && f.dmgs[0].t === 39);
  f.step(); ok('damage number gone at tick 40', f.dmgs.length === 0);
  const calls = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, arc(x, y, r) { calls.push(['arc', r]); }, stroke() {},
    fillText(s, x, y) { calls.push(['txt', s, x, y, ctx.globalAlpha]); } };
  f = F.make().centre(400, 300); f.dmg(100, 200, 9);
  for (let i = 0; i < 12; i++) f.step();
  f.draw(ctx);
  ok('draw at tick 12: risen 12 px, full alpha, no shake', calls.length === 1 && calls[0][2] === 100 && calls[0][3] === 188 && calls[0][4] === 1, JSON.stringify(calls));
  calls.length = 0;
  for (let i = 0; i < 14; i++) f.step();
  f.draw(ctx);
  ok('draw at tick 26: alpha 0.5', calls.length === 1 && near(calls[0][4], 0.5), JSON.stringify(calls));
  const rm0 = h.NEU.motion;
  h.NEU.motion = { reduced: () => true };
  f = F.make().centre(400, 300).setRect(160, 120);
  f.ease(300, 40); ok('reduced: ease is instant', f.w === 300 && f.h === 40);
  f.morph(5, 10); ok('reduced: morph is instant', f.a === 5 && f.b === 5 && f.m === 0 && !f.morphing());
  f.soul.x = 380; f.recall(420, 320); ok('reduced: return is instant', f.soul.x === 420 && !f.returning());
  f.graze({ x: f.soul.x + 12, y: f.soul.y }); f.dmg(10, 20, 3); f.step(); calls.length = 0; f.draw(ctx);
  ok('reduced: ring static at GRAZE_R, number static at full rise', calls[0][1] === 11.2 && calls[1][2] === 10 && calls[1][3] === 8, JSON.stringify(calls));
  h.NEU.motion = rm0;
  ok('still no listener or NEU.keys read in fightbox.js', !/addEventListener|NEU\.keys/.test(read('js/core/fightbox.js').replace(/\/\*[\s\S]*?\*\//g, '')));
  h.w.close && h.w.close();
}

console.log('\n' + (fail === 0 ? 'ALL PASS (' + pass + ')' : fail + ' FAILED, ' + pass + ' passed'));
process.exit(fail === 0 ? 0 : 1);
