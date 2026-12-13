/* merchant-transport.mjs — PCM onset accuracy & Web Audio transport tests.
   Run: node tests/merchant-transport.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build as esbuild } from 'esbuild';
import { startServer } from './lib/serve.mjs';
import { readSrc } from './lib/src.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const { chromium } = req(path.join(ROOT, 'tests', 'node_modules', 'playwright-core'));
const CHROME = process.env.NEU_CHROME ||
  '/home/neu/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';

let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : '')); }
}

/* ── Part A: Node PCM onset accuracy ─────────────────────────────── */
console.log('\nA. Node PCM score synthesis & 2 ms onset gate');
const scorePath = path.join(ROOT, 'js/act4/merchant-score.ts');
let scoreMod = null;
if (fs.existsSync(scorePath)) {
  const sandbox = { window: { NEU: {} }, globalThis: null, Math, Float32Array, Array, Object, Number, isFinite };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(readSrc(scorePath, 'utf8'), sandbox);
  scoreMod = sandbox.window.NEU.merchantScore || sandbox.NEU?.merchantScore;
}
ok('js/act4/merchant-score.ts exists and exposes buildScore', !!(scoreMod && typeof scoreMod.buildScore === 'function'));

function measureOnsetOffset(pcm, sr, p0, tEv) {
  const idx = Math.round((tEv - p0) * sr);
  const win = Math.ceil(0.015 * sr); // +-15 ms search window
  const pre0 = Math.max(0, idx - Math.ceil(0.012 * sr));
  const pre1 = Math.max(0, idx - 2);
  let basePeak = 0;
  for (let i = pre0; i < pre1; i++) {
    const a = Math.abs(pcm[i]);
    if (a > basePeak) basePeak = a;
  }
  const hi = Math.min(pcm.length - 1, idx + win);
  const lo = Math.max(0, idx - Math.ceil(0.005 * sr));
  /* Find first sample where instantaneous slope or amplitude jumps sharply above local pre-onset floor */
  const thresh = Math.max(0.03, basePeak + 0.025);
  for (let i = lo; i <= hi; i++) {
    const prev = i > 0 ? pcm[i - 1] : 0;
    if (Math.abs(pcm[i] - prev) >= thresh || Math.abs(pcm[i]) >= thresh) {
      return (i - idx) / sr * 1000;
    }
  }
  return Infinity;
}

if (scoreMod && typeof scoreMod.buildScore === 'function') {
  const sr = 44100;
  const chartTiming = { bpm: [104, 122, 140], sections: [0, 26, 52, 78],
    breaks: [13.846153846, 39.770491803, 65.714285714, 91.714285714],
    returns: [23.076923077, 48.622950820, 74.285714286, 100.285714286], duration: 104, intro: 2.4 };
  const notes = [{ t: 1.231, end: 1.231, lane: 3, mine: false },
    { t: 3.11, end: 3.11, lane: 0, mine: true, kind: 'coin' }];
  const altered = { ...chartTiming, sections: [0, 24, 53, 78], breaks: [12], returns: [22] };
  const alteredEvents = scoreMod.eventsForRound(0, altered, notes, 8);
  ok('score follows supplied section seams, break cues and authored notes',
    alteredEvents.beats.some(b => b.secStart && b.t === 24) &&
    alteredEvents.cues.some(b => b.kind === 'entry' && b.t === 12) &&
    alteredEvents.calls.some(c => c.t === 1.231 && c.lane === 3) &&
    alteredEvents.items.some(n => n.t === 3.11 && n.kind === 'coin'));
  for (const round of [0, 1, 2]) {
    const ev = scoreMod.eventsForRound(round, chartTiming, notes);
    const res = scoreMod.buildScore(sr, ev);
    const tolMs = Math.ceil(0.002 * sr) / sr * 1000;
    const allTimes = [];
    if (ev) {
      for (const b of ev.beats || []) allTimes.push({ kind: 'beat', t: b.t });
      for (const c of ev.calls || []) allTimes.push({ kind: 'call', t: c.t });
      for (const q of ev.cues || []) allTimes.push({ kind: 'cue', t: q.t });
      for (const it of ev.items || []) allTimes.push({ kind: 'item', t: it.t });
    }
    let worstMs = 0, misses = 0;
    for (const item of allTimes) {
      const err = Math.abs(measureOnsetOffset(res.pcm, sr, res.p0, item.t));
      if (err > worstMs) worstMs = err;
      if (!(err <= tolMs)) misses++;
    }
    ok(`round ${round}: all ${allTimes.length} PCM onsets within 2 ms (worst=${worstMs.toFixed(3)}ms, misses=${misses})`,
      allTimes.length > 0 && misses === 0, { worstMs, misses, count: allTimes.length });

    /* +3 ms shifted fixture MUST fail */
    let shiftedMisses = 0;
    for (const item of allTimes.slice(0, 20)) {
      const err = Math.abs(measureOnsetOffset(res.pcm, sr, res.p0, item.t + 0.003));
      if (!(err <= tolMs)) shiftedMisses++;
    }
    ok(`round ${round}: +3 ms shifted fixture fails the 2 ms gate (${shiftedMisses}/20 failed)`, shiftedMisses > 0);
  }
}

/* ── Part A2: song book, charts and arrangements (work order A) ── */
console.log('\nA2. Song book, chartForSong x 4 songs x 7 tiers, arrangements');
if (scoreMod && scoreMod.SONGS) {
  const SG = scoreMod.SONGS;
  const BPMS = [104, 122, 140, 156], BARS = [32, 40, 48, 48], BOXN = [2, 3, 4, 4];
  const BOXBAR = [[8, 20], [8, 20, 32], [8, 20, 32, 40], [8, 20, 32, 40]];
  ok('four songs: tempo, bars, box counts and bar numbers match the plan',
    SG.length === 4 && SG.every((s, i) => s.bpm === BPMS[i] && s.bars === BARS[i] &&
      JSON.stringify(scoreMod.songTiming(i).boxes.map(b => b.bar)) === JSON.stringify(BOXBAR[i])));
  const durs = [0, 1, 2, 3].map(i => scoreMod.songTiming(i).duration);
  ok('song lengths 73.85 / 78.69 / 82.29 / 73.85 s',
    [73.85, 78.69, 82.29, 73.85].every((d, i) => Math.abs(durs[i] - d) < 0.006), durs);
  const timingOk = [0, 1, 2, 3].every(i => {
    const tm = scoreMod.songTiming(i), bar = 240 / BPMS[i], bl = 60 / BPMS[i];
    return tm.boxes.every(b => Math.abs(b.at - b.bar * bar) < 1e-9 && Math.abs(b.ret - (b.bar + 4) * bar) < 1e-9 &&
      Math.abs(b.dodge - 15 * bl) < 1e-9 && Math.abs(b.at + b.dodge + bl - b.ret) < 1e-9) &&
      JSON.stringify(tm.breaks) === JSON.stringify(tm.boxes.map(b => b.at)) &&
      JSON.stringify(tm.returns) === JSON.stringify(tm.boxes.map(b => b.ret));
  });
  ok('box active time = 15 beats, RETURN_AT is exactly the downbeat 4 bars after the box', timingOk);

  const sig = (c) => JSON.stringify(c.notes.map(n => [n.t, n.end, n.lane, n.mine ? 1 : 0, n.kind || '']));
  const seen = new Set();
  let det = true, subset = true, lanes = true, boxes = true, items = true, bot = true, chords = true, ends = true;
  for (let si = 0; si < 4; si++) {
    const tm = scoreMod.songTiming(si);
    let prevKeys = null;
    for (let ti = 0; ti < 7; ti++) {
      const a = scoreMod.chartForSong(si, ti, 7), b = scoreMod.chartForSong(si, ti, 7);
      if (sig(a) !== sig(b)) det = false;
      seen.add(sig(a));
      const keys = new Set(a.notes.filter(n => !n.kind).map(n => [n.t.toFixed(6), n.lane, n.mine ? 1 : 0].join('|')));
      if (prevKeys) for (const k of prevKeys) if (!keys.has(k)) subset = false;
      prevKeys = keys;
      const mine = a.notes.filter(n => n.mine);
      /* same-lane notes (and holds) of one player leave >= 0.3 s */
      for (let L = 0; L < 4; L++) {
        const ln = mine.filter(n => n.lane === L).sort((x, y) => x.t - y.t);
        for (let k = 1; k < ln.length; k++) if (ln[k].t - ln[k - 1].end < 0.3 - 1e-9) lanes = false;
      }
      for (const n of a.notes) {
        if (n.end < n.t || n.end > tm.duration - 0.5 || n.t < 0) ends = false;
        for (const bx of tm.boxes) {
          const lo = bx.at - 0.9;
          if ((n.t >= lo - 1e-9 && n.t < bx.ret - 1e-9) || (n.end > lo && n.t < lo)) boxes = false;
        }
      }
      if (mine.filter(n => n.kind !== 'bomb').length !== a.heads) boxes = false;
      const stamped = a.notes.filter(n => n.mine && n.kind).length;
      if (stamped !== SG[si].items.length) items = false;
      if (ti === 0 && a.heads < 64) bot = false;
      const chordN = mine.filter(n => mine.some(m => m !== n && Math.abs(m.t - n.t) < 1e-9)).length;
      if (chordN > 0 && !(si >= 2 && ti >= 2)) chords = false;
      if (si >= 2 && ti >= 2 && ti >= 4 && chordN === 0) chords = false;
    }
  }
  ok('28 charts: deterministic per seed', det);
  ok('28 charts: 28 distinct rhythmic signatures', seen.size === 28, seen.size);
  ok('higher tiers keep every lower-tier note (anchors always, optional subsets grow)', subset);
  ok('no same-lane overlap or hold crossing an occupied lane (< 0.3 s)', lanes);
  ok('no note, call or hold inside any box window; everything ends before the song', boxes && ends);
  ok('every authored item lands on a note head, once', items);
  ok('Bot mode keeps >= 64 valid heads per song', bot);
  ok('chords only from Hard song on globally Medium and above', chords);
  const s2 = scoreMod.chartForSong(1, 4, 7), s3 = scoreMod.chartForSong(1, 4, 99);
  ok('a different seed varies optional subdivisions', sig(s2) !== sig(s3));

  /* arrangements: bass, percussion and call voices differ beyond tempo, onsets stay sample-exact */
  const evs = [0, 1, 2, 3].map(i => scoreMod.eventsForSong(i, scoreMod.chartForSong(i, 2, 0).notes, 0));
  const uniq = (f) => new Set(evs.map(e => JSON.stringify(f(e)))).size === 4;
  const rel = (list, bl) => list.slice(0, 40).map(p => +(p.t / bl).toFixed(3));
  ok('each song has its own bass line, percussion phrase and call voice',
    uniq(e => e.bass.slice(0, 12).map(b => [b.f, b.d])) &&
    uniq(e => e.perc.slice(0, 12).map(p => [p.f, p.kind])) &&
    uniq(e => e.voice.callHz));
  const sr44 = 44100;
  const tolMs2 = Math.ceil(0.002 * sr44) / sr44 * 1000;
  const rms = [];
  for (let i = 0; i < 4; i++) {
    const res = scoreMod.buildScore(sr44, evs[i]);
    let acc = 0; for (let k = 0; k < res.pcm.length; k += 7) acc += res.pcm[k] * res.pcm[k];
    rms.push(+(acc / (res.pcm.length / 7)).toFixed(6));
    const times = [...evs[i].beats.filter(b => !b.countIn).slice(0, 60), ...evs[i].calls.slice(0, 60), ...evs[i].perc.slice(0, 60), ...evs[i].cues].map(e => e.t);
    let miss = 0;
    for (const t of times) if (!(Math.abs(measureOnsetOffset(res.pcm, sr44, res.p0, t)) <= tolMs2)) miss++;
    ok(`song ${i}: beat, call, percussion and box cue onsets stay within 2 ms (misses=${miss}/${times.length})`, miss === 0 && times.length > 40);
    ok(`song ${i}: score covers the song`, Math.abs(res.songLen - scoreMod.songTiming(i).duration) < 1e-9 && res.pcm.length > (res.songLen - res.p0) * sr44);
    let peak = 0; for (let k = 0; k < res.pcm.length; k += 3) peak = Math.max(peak, Math.abs(res.pcm[k]));
    ok(`song ${i}: peak is bounded`, peak <= 0.95 + 1e-9, peak);
  }
  ok('the four rendered mixes are not the same signal', new Set(rms).size === 4, rms);

  /* content memo: a rebuilt notes array for the same chart must reuse the events and PCM */
  const memoNotes = scoreMod.chartForSong(0, 2, 0).notes;
  const memoEv = scoreMod.eventsForSong(0, memoNotes, 0);
  const memoPcm = scoreMod.buildScore(8000, memoEv).pcm;
  const freshNotes = scoreMod.chartForSong(0, 2, 0).notes;
  const freshEv = scoreMod.eventsForSong(0, freshNotes, 0);
  ok('equal chart from a rebuilt notes array reuses the events object', freshEv === memoEv);
  ok('equal chart from a rebuilt notes array reuses the rendered PCM', scoreMod.buildScore(8000, freshEv).pcm === memoPcm);
  ok('repeated eventsForSong for the same chart is memoised', scoreMod.eventsForSong(0, freshNotes, 0) === freshEv);
} else {
  ok('merchant-score exposes the SONGS book, songTiming, chartForSong, eventsForSong', false);
}

if (process.argv.includes('--pure')) { console.log('\nmerchant-transport (pure only): ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }

/* ── Part B: Browser AudioContext transport, seams, stalls & interruptions ─ */
console.log('\nB. Browser transport, seams, stalls, calibration & interruptions');
const gfxBuild = await esbuild({
  absWorkingDir: ROOT,
  entryPoints: [path.join(ROOT, 'js/render/gfx.ts')],
  bundle: true, format: 'iife', target: 'es2020', minify: false, write: false, logLevel: 'silent'
});
const GFX_JS = gfxBuild.outputFiles[0].text;
const srv = await startServer(ROOT);
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox']
});

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const pageErrs = [];
  page.on('pageerror', e => pageErrs.push(String(e.message || e)));
  page.on('console', m => { if (m.type() === 'error') pageErrs.push('console: ' + m.text()); });

  await page.addInitScript(() => {
    window.__clk = 0;
    window.__suspendNext = false;
    window.__liveSources = new Set();
    window.__maxLiveSources = 0;
    window.__sourceStarts = [];
    window.__decodeGate = new Promise(r => { window.__openGate = r; });
    window.__outputLag = 0;
    const Real = window.AudioContext || window.webkitAudioContext;
    function Shim() {
      const a = new Real();
      let st = window.__suspendNext ? 'suspended' : 'running';
      Object.defineProperty(a, 'currentTime', { configurable: true, get: () => window.__clk });
      a.getOutputTimestamp = () => window.__outputLag
        ? { contextTime: window.__clk - window.__outputLag, performanceTime: performance.now() }
        : { contextTime: 0, performanceTime: 0 };
      Object.defineProperty(a, 'state', { configurable: true, get: () => st });
      a.resume = () => {
        if (window.__holdResume) {
          return new Promise(res => { window.__resolveResume = () => { st = 'running'; res(); }; });
        }
        st = 'running';
        return Promise.resolve();
      };
      /* decode can be held back so the late-decode path is observable */
      const rawDecode = a.decodeAudioData.bind(a);
      a.decodeAudioData = (ab) => rawDecode(ab).then(b => window.__decodeGate ? window.__decodeGate.then(() => b) : b);
      const origCreate = a.createBufferSource.bind(a);
      a.createBufferSource = () => {
        const s = origCreate();
        const rsv = s.playbackRate.setValueAtTime.bind(s.playbackRate);
        s.playbackRate.setValueAtTime = (v, t) => { (window.__rateCalls = window.__rateCalls || []).push({ v, t }); return rsv(v, t); };
        const origStart = s.start.bind(s);
        const origStop = s.stop.bind(s);
        const origDisc = s.disconnect.bind(s);
        s.start = (when = 0, off = 0) => {
          if (s.buffer && s.buffer.duration < 5) {   /* spoken clips: tracked apart from the one score source */
            (window.__voiceStarts = window.__voiceStarts || []).push({ when, dur: s.buffer.duration });
            (window.__liveVoices = window.__liveVoices || new Set()).add(s);
            return origStart(when, off);
          }
          window.__liveSources.add(s);
          window.__maxLiveSources = Math.max(window.__maxLiveSources, window.__liveSources.size);
          window.__sourceStarts.push({ when, off, len: s.buffer ? s.buffer.length : 0 });
          return origStart(when, off);
        };
        s.stop = (w) => { window.__liveSources.delete(s); if (window.__liveVoices) window.__liveVoices.delete(s); try { return origStop(w); } catch {} };
        s.disconnect = () => { window.__liveSources.delete(s); try { return origDisc(); } catch {} };
        return s;
      };
      return a;
    }
    window.AudioContext = window.webkitAudioContext = Shim;
  });

  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.NEU && NEU.rhythm && NEU.rhythm.open && NEU.kernel);
  await page.addScriptTag({ content: GFX_JS });
  await page.waitForFunction(() => window.NEU && NEU.gfx && NEU.gfx.pixi);
  await page.evaluate(() => {
    if (NEU.motion && NEU.motion.once) { NEU.motion.once('flash'); NEU.motion.once('device'); }
    if (NEU.perf) NEU.perf.paced = () => true;
  });

  /* 1. Single source + seams at 26/52/78 + render stall + calibration trim */
  const t1 = await page.evaluate(() => {
    const R = NEU.rhythm;
    R.open();
    const startsAtOpen = window.__sourceStarts.length;
    /* Advance across the section seams (the bar-line returns of the active song) */
    const seamCounts = [];
    for (const seam of R.returnAt.slice()) {
      for (const n of R.notes) if (n.t < seam + 1) { n.done = true; n.hit = true; }
      window.__clk = window.__clk - R.songPos() + (seam - 0.05);
      NEU.kernel.scenes.rhythm.tick(1 / 60);
      const before = window.__sourceStarts.length;
      window.__clk += 0.10;
      NEU.kernel.scenes.rhythm.tick(1 / 60);
      seamCounts.push(window.__sourceStarts.length - before);
    }
    /* Render stall 100ms: songPos presents current audio position within 1 frame without duplicated beat */
    const spBefore = R.songPos();
    window.__clk += 0.100;
    NEU.kernel.scenes.rhythm.tick(0.100);
    const spAfter = R.songPos();
    const stallErr = Math.abs((spAfter - spBefore) - 0.100);

    /* Calibration trim: +50ms trim with key 50ms late judges centred (500 score), songPos/noteY unchanged */
    R.close();
    R.open();
    const firstTap = R.notes.find(n => n.mine && !n.kind && n.end === n.t);
    const yBefore = R.noteY(firstTap, firstTap.t - 0.25, R.geom());
    const spPreTrim = R.songPos();
    NEU.save.flag('opt_rhythm_offset', 0.05);
    const yAfter = R.noteY(firstTap, firstTap.t - 0.25, R.geom());
    const spPostTrim = R.songPos();
    window.__clk = window.__clk - R.songPos() + (firstTap.t + 0.050);
    NEU.kernel.scenes.rhythm.tick(1 / 60);
    const laneKeys = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];
    const sc0 = R.state.score;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: laneKeys[firstTap.lane], bubbles: true }));
    const sc1 = R.state.score;
    NEU.save.flag('opt_rhythm_offset', 0);
    const maxLive = window.__maxLiveSources;
    R.close();
    return {
      startsAtOpen, seamCounts, stallErr,
      yUnchanged: yBefore === yAfter, spUnchanged: Math.abs(spPreTrim - spPostTrim) < 1e-6,
      trimmedScoreGain: sc1 - sc0, maxLive, liveAfterClose: window.__liveSources.size
    };
  });
  ok('one pre-rendered buffer across every section seam (0 re-cuts)', t1.seamCounts.length === 2 && t1.seamCounts.every(c => c === 0), t1);
  ok('100ms render stall preserves exact audio position (err <= 17ms)', t1.stallErr <= 0.017, t1);
  ok('+50ms trim with 50ms-late tap judges centred (500pts) without changing songPos or noteY',
    t1.trimmedScoreGain === 500 && t1.yUnchanged && t1.spUnchanged, t1);
  ok('at most 1 live audio source at any time and 0 after close', t1.maxLive <= 1 && t1.liveAfterClose === 0, t1);

  const outputClock = await page.evaluate(() => {
    const R = NEU.rhythm;
    R.open();
    const seam = R.returnAt[0];
    for (const n of R.notes) if (n.t < seam + 0.2) { n.done = n.hit = true; }
    window.__clk += seam + 0.08 - R.songPos();
    window.__outputLag = 0.12;
    NEU.kernel.scenes.rhythm.tick(1 / 60);
    const sectionBefore = R.state.section, positionBefore = R.songPos();
    window.__clk += 0.06;
    NEU.kernel.scenes.rhythm.tick(1 / 60);
    const sectionAfter = R.state.section;
    R.close();
    window.__outputLag = 0;
    return { sectionBefore, positionBefore, sectionAfter, seam };
  });
  ok('actual render tick uses the output anchor before changing tempo', outputClock.sectionBefore === 0 &&
    Math.abs(outputClock.positionBefore - (outputClock.seam - 0.04)) < 0.006 && outputClock.sectionAfter === 1, outputClock);

  /* 2. Pause in negative count-in, mid-hold, 6s hide, and cancelled modal */
  const t2 = await page.evaluate(() => {
    const R = NEU.rhythm;
    R.open();
    /* Pause in negative count-in */
    const spNeg0 = R.songPos();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.__clk += 2.0;
    const spNeg1 = R.songPos();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const negPausedOk = spNeg0 < 0 && Math.abs(spNeg1 - spNeg0) < 1e-6 && !R.state.paused;

    /* Pause mid-hold & cancelled confirmExit modal keeps prior pause state */
    const hold = R.notes.find(n => n.mine && !n.kind && n.end > n.t);
    for (const n of R.notes) if (n.mine && n.t < hold.t) { n.done = true; n.hit = true; }
    window.__clk = window.__clk - R.songPos() + hold.t;
    NEU.kernel.scenes.rhythm.tick(1 / 60);
    const laneKeys = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];
    window.dispatchEvent(new KeyboardEvent('keydown', { key: laneKeys[hold.lane], bubbles: true }));
    window.__clk += 0.15;
    NEU.kernel.scenes.rhythm.tick(1 / 60);
    const holdScoreMid = R.state.score;
    /* 6-second hide */
    window.dispatchEvent(new Event('blur'));
    window.__clk += 6.0;
    const pausedAfterBlur = R.state.paused;
    /* EXIT on the pause panel raises the confirm; cancelling it with Escape MUST leave the song paused */
    [...document.querySelectorAll('.menu.is-console .menu__act')].find(b => b.textContent === 'EXIT').click();
    const modalUp = !!document.getElementById('confirmExit');
    window.dispatchEvent(new KeyboardEvent('keyup', { key: laneKeys[hold.lane], bubbles: true }));
    const survivesPausedRelease = !hold.done && R.state.score === holdScoreMid;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const modalGone = !document.getElementById('confirmExit');
    const stillPausedAfterCancel = R.state.paused === true;
    const scorePreserved = R.state.score === holdScoreMid;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.__clk += 0.07;
    NEU.kernel.scenes.rhythm.tick(1 / 60);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: laneKeys[hold.lane], bubbles: true }));
    const noRepressPenalty = R.state.score === holdScoreMid;
    window.__clk += 0.035;
    NEU.kernel.scenes.rhythm.tick(1 / 60);
    const reheld = !hold.done && R.state.score > holdScoreMid;
    R.close();
    return { negPausedOk, pausedAfterBlur, modalUp, modalGone, stillPausedAfterCancel, scorePreserved,
      survivesPausedRelease, noRepressPenalty, reheld, liveAfter: window.__liveSources.size };
  });
  ok('pause in negative count-in, mid-hold, 6s blur, and cancelled modal preserve pause state & hold score',
    t2.negPausedOk && t2.pausedAfterBlur && t2.modalUp && t2.modalGone && t2.stillPausedAfterCancel && t2.scorePreserved && t2.liveAfter === 0, t2);

  ok('keyup in a paused modal preserves the hold, and a fresh press can resume it without a miss',
    t2.survivesPausedRelease && t2.noRepressPenalty && t2.reheld, t2);


  /* 2b. Rate-aware anchor: 2 real seconds at 0.25 are 0.50 song seconds; nested holds keep the rate */
  const QUANTUM = 128 / 44100;
  const t4 = await page.evaluate(() => {
    const R = NEU.rhythm, laneOk = [];
    R.open();
    window.__clk += 1;
    const sp0 = R.songPos(), T0 = window.__clk;
    R.setSongRate(0.25);
    window.__clk += 2;
    const sp1 = R.songPos();
    const oldMapped = R.songPosAt(T0 - 0.5);          /* the segment before the edge still answers delayed input */
    R.setSongRate(1);
    window.__clk += 1;
    const sp2 = R.songPos();
    R.setSongRate(0.25);
    window.__clk += 0.4;
    const spMid = R.songPos();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.__clk += 3;
    const heldDrift = Math.abs(R.songPos() - spMid);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.__clk += 0.05 + 1;
    const spResumed = R.songPos();
    const calls = (window.__rateCalls || []).map(c => c.v);
    R.close();
    return { sp0, sp1, sp2, oldMapped, spMid, heldDrift, spResumed, calls, rate: R.songRate };
  });
  ok('2 real seconds at rate 0.25 advance 0.50 song seconds within one audio quantum',
    Math.abs(t4.sp1 - t4.sp0 - 0.5) <= QUANTUM && Math.abs(t4.sp2 - t4.sp1 - 1) <= QUANTUM, t4);
  ok('songPosAt keeps the segment before a rate edge for delayed input', Math.abs(t4.oldMapped - (t4.sp0 - 0.5)) <= 1e-9, t4);
  ok('full pause holds exactly, then resumes at normal speed after the 50 ms lead',
    t4.heldDrift < 1e-9 && Math.abs(t4.spResumed - t4.spMid - 1) <= QUANTUM && t4.calls.join() === '0.25,1,0.25', t4);
  ok('closing the encounter resets the rate to live', t4.rate === 1, t4);

  /* 2b2. P1-10 practice: 0.5/0.75 rate (speed only, no tier change), approach scale, Easy/Bot ramp, R section restart writes nothing */
  const t4b = await page.evaluate(() => {
    const R = NEU.rhythm;
    NEU.diff.set('medium');
    NEU.save.flag('opt_rhythm_rate', 100); NEU.save.flag('opt_rhythm_approach', 100);
    R.open();
    const tier0 = NEU.diff.fi();
    const app100 = R.approachS(0, 2), k100 = R.geom().K;
    R.setPracticeRate(0.5);
    const sp0 = R.songPos(); window.__clk += 2; const d50 = R.songPos() - sp0;
    R.setPracticeRate(0.75);
    const sp1 = R.songPos(); window.__clk += 2; const d75 = R.songPos() - sp1;
    const tier1 = NEU.diff.fi();
    NEU.save.flag('opt_rhythm_approach', 150);
    const app150 = R.approachS(0, 2), k150 = R.geom().K;
    NEU.save.flag('opt_rhythm_approach', 100);
    const rampEnd = Math.min(R.sec[1], 16 * 60 / R.bpm[0]);
    const ramp = { bot0: R.rampFactor(0, 0), easy0: R.rampFactor(0, 1), easyMid: R.rampFactor(rampEnd / 2, 1), easyEnd: R.rampFactor(rampEnd, 1), med0: R.rampFactor(0, 2) };
    R.setPracticeRate(1);
    const target = R.sec[1];
    window.__clk = window.__clk - R.songPos() + target + 2;
    const flagsBefore = JSON.stringify(NEU.save.data.flags);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }));
    const flagsAfter = JSON.stringify(NEU.save.data.flags);
    const spAfter = R.songPos(), wantStart = target - 4 * (60 / R.bpm[0]);
    const beforeDone = R.notes.filter(n => n.t < target).every(n => n.done);
    const afterLive = R.notes.some(n => n.t >= target && !n.done);
    const rateAfter = R.songRate, practiceAfter = R.practiceRate;
    R.close(); R.setPracticeRate(1);
    NEU.save.flag('opt_rhythm_approach', 100);
    return { tier0, tier1, d50, d75, app100, app150, k100, k150, ramp, target, spAfter, wantStart, beforeDone, afterLive, flagsSame: flagsBefore === flagsAfter, rateAfter, practiceAfter };
  });
  ok('practice rate 0.5/0.75 advances song at that speed and never changes tier',
    Math.abs(t4b.d50 - 1) <= QUANTUM && Math.abs(t4b.d75 - 1.5) <= QUANTUM && t4b.tier0 === 2 && t4b.tier1 === 2, t4b);
  ok('approach flag 150% scales approach time and scroll speed by 1.5x', Math.abs(t4b.app150 / t4b.app100 - 1.5) < 1e-9 && Math.abs(t4b.k150 / t4b.k100 - 1 / 1.5) < 1e-9, t4b);
  ok('beginner ramp: Bot/Easy start at 0.75 rate, reach 1 by sixteen beats, Medium unscaled',
    t4b.ramp.bot0 === 0.75 && t4b.ramp.easy0 === 0.75 && Math.abs(t4b.ramp.easyMid - 0.875) < 1e-9 && t4b.ramp.easyEnd === 1 && t4b.ramp.med0 === 1, t4b);
  ok('R section restart returns to section start count-in, resets later notes, writes no save flag',
    Math.abs(t4b.spAfter - t4b.wantStart) <= QUANTUM && t4b.beforeDone && t4b.afterLive && t4b.flagsSame && t4b.practiceAfter === 1, t4b);

  /* 2c. Spoken count-in: four cues on the score anchor, one per cue across retry, skip, pause and late decode */
  const t5 = await page.evaluate(async () => {
    const R = NEU.rhythm, bl = 60 / 104, cue = k => (k - 4) * bl;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const waitVoices = async n => { for (let i = 0; i < 200 && (window.__voiceStarts || []).length < n; i++) await sleep(20); };
    const key = k => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    const out = {};
    window.__voiceStarts = [];
    R.open();
    const c0 = window.__clk, sp0 = R.songPos();
    /* late decode: two cues elapse before the clips arrive; only the two ahead are spoken */
    window.__clk += cue(1) - sp0 + 0.01;
    NEU.kernel.scenes.rhythm.tick(1 / 60);
    const noneBeforeDecode = window.__voiceStarts.length === 0;
    window.__openGate();
    await waitVoices(2); await sleep(150);
    out.late = { noneBeforeDecode, n: window.__voiceStarts.length,
      d: window.__voiceStarts.map(v => v.when - (c0 + cue(2) - sp0)).sort((x, y) => x - y) };
    R.close();
    out.liveAfterClose = window.__liveVoices.size;
    /* fresh attempt: all four on the anchor, spaced one beat apart */
    window.__voiceStarts = [];
    R.open();
    const c1 = window.__clk, p1 = R.songPos();
    out.fresh = { n: window.__voiceStarts.length, live: window.__liveVoices.size,
      err: window.__voiceStarts.map((v, k) => v.when - (c1 + cue(k) - p1)) };
    /* retry and intro skip replace the nodes, never stack them */
    const n0 = window.__voiceStarts.length;
    key('Enter');
    out.skipLive = window.__liveVoices.size; out.skipNew = window.__voiceStarts.length - n0;
    const n1 = window.__voiceStarts.length;
    R.startSong(R.songIndex, false);
    out.retryLive = window.__liveVoices.size; out.retryNew = window.__voiceStarts.length - n1;
    R.close();
    /* pause in the count-in: cues heard stay heard; resume exactly on a cue does not repeat it */
    window.__voiceStarts = [];
    R.open(); key('Enter');
    window.__voiceStarts = [];
    const c2 = window.__clk, p2 = R.songPos();
    window.__clk += cue(1) + 0.02 - p2;
    key('Escape'); window.__clk += 2;
    key('Escape');
    out.pause1 = window.__voiceStarts.map(v => Math.round((v.when - window.__clk) * 1000) / 1000);
    window.__clk += 0.05 + cue(2) - R.songPos();
    key('Escape'); window.__voiceStarts = [];
    key('Escape');
    out.onCue = window.__voiceStarts.length;
    R.close();
    return out;
  });
  ok('late decode speaks only the cues still ahead, none before the clips arrive',
    t5.late.noneBeforeDecode && t5.late.n === 2 && Math.abs(t5.late.d[0]) < 1e-6 && Math.abs(t5.late.d[1] - 60 / 104) < 1e-6, t5.late);
  ok('four spoken cues sit on the score anchor one beat apart', t5.fresh.n === 4 && t5.fresh.live === 4 &&
    t5.fresh.err.every(e => Math.abs(e) < 1e-6), t5.fresh);
  ok('retry and intro skip stop the old clips: never more than four live, none after close',
    t5.retryLive === 4 && t5.retryNew === 4 && t5.skipLive === 4 && t5.skipNew === 4 && t5.liveAfterClose === 0, t5);
  ok('pause past two cues speaks only the two ahead on resume; resuming on a cue does not repeat it',
    t5.pause1.length === 2 && t5.onCue === 1, t5);

  /* 3. Unlock generation guard on fresh page while suspended: retry drops stale unlock callback */
  const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page3 = await ctx3.newPage();
  page3.on('pageerror', e => pageErrs.push(String(e.message || e)));
  page3.on('console', m => { if (m.type() === 'error') pageErrs.push('console: ' + m.text()); });
  await page3.addInitScript(() => {
    window.__clk = 0;
    window.__suspendNext = true;
    window.__holdResume = true;
    window.__liveSources = new Set();
    window.__maxLiveSources = 0;
    window.__sourceStarts = [];
    const Real = window.AudioContext || window.webkitAudioContext;
    function Shim() {
      const a = new Real();
      let st = window.__suspendNext ? 'suspended' : 'running';
      Object.defineProperty(a, 'currentTime', { configurable: true, get: () => window.__clk });
      Object.defineProperty(a, 'state', { configurable: true, get: () => st });
      a.resume = () => {
        if (window.__holdResume) {
          return new Promise(res => { window.__resolveResume = () => { st = 'running'; res(); }; });
        }
        st = 'running';
        return Promise.resolve();
      };
      const origCreate = a.createBufferSource.bind(a);
      a.createBufferSource = () => {
        const s = origCreate();
        const origStart = s.start.bind(s);
        const origStop = s.stop.bind(s);
        const origDisc = s.disconnect.bind(s);
        s.start = (when = 0, off = 0) => {
          if (s.buffer && s.buffer.duration < 5) {   /* spoken clips: tracked apart from the one score source */
            (window.__voiceStarts = window.__voiceStarts || []).push({ when, dur: s.buffer.duration });
            (window.__liveVoices = window.__liveVoices || new Set()).add(s);
            return origStart(when, off);
          }
          window.__liveSources.add(s);
          window.__maxLiveSources = Math.max(window.__maxLiveSources, window.__liveSources.size);
          window.__sourceStarts.push({ when, off, len: s.buffer ? s.buffer.length : 0 });
          return origStart(when, off);
        };
        s.stop = (w) => { window.__liveSources.delete(s); if (window.__liveVoices) window.__liveVoices.delete(s); try { return origStop(w); } catch {} };
        s.disconnect = () => { window.__liveSources.delete(s); try { return origDisc(); } catch {} };
        return s;
      };
      return a;
    }
    window.AudioContext = window.webkitAudioContext = Shim;
  });
  await page3.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page3.waitForFunction(() => window.NEU && NEU.rhythm && NEU.rhythm.open && NEU.kernel);
  await page3.addScriptTag({ content: GFX_JS });
  await page3.waitForFunction(() => window.NEU && NEU.gfx && NEU.gfx.pixi);
  const t3 = await page3.evaluate(async () => {
    const R = NEU.rhythm;
    R.open();
    const spPreUnlock = R.songPos();
    window.__clk += 3.0;
    const noFastClockBeforeUnlock = Math.abs(R.songPos() - spPreUnlock) < 1e-6;
    /* Trigger retry while suspended, then resolve stale resume */
    const oldResolve = window.__resolveResume;
    window.__holdResume = false;
    window.__suspendNext = false;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    R.startSong(R.songIndex, false);
    if (oldResolve) oldResolve();
    await Promise.resolve();
    const liveCount = window.__liveSources.size;
    R.close();
    return { noFastClockBeforeUnlock, liveCount, liveAfter: window.__liveSources.size };
  });
  await ctx3.close();
  ok('no fast clock before unlock and stale unlock callback dropped on retry',
    t3.noFastClockBeforeUnlock && t3.liveCount <= 1 && t3.liveAfter === 0, t3);

  await ctx.close();

  /* Observe native scheduling and drawn frames without replacing the audio clock. */
  const nativeCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const nativePage = await nativeCtx.newPage();
  nativePage.on('pageerror', e => pageErrs.push(String(e.message || e)));
  await nativePage.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, offset) {
      if (this.buffer?.duration > 60) window.nativeScore = { context: this.context, when, offset };
      return start.apply(this, arguments);
    };
  });
  await nativePage.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await nativePage.waitForFunction(() => window.NEU?.rhythm?.open && NEU.kernel);
  await nativePage.addScriptTag({ content: GFX_JS });
  await nativePage.waitForFunction(() => NEU.gfx?.pixi);
  await nativePage.evaluate(() => {
    NEU.motion?.once('flash');
    NEU.motion?.once('device');
    const present = NEU.gfx.present;
    const trace = window.nativeTrace = { cues: [], frames: [], stallEnd: 0 };
    const startPos = -2.4 - 4 * (60 / 104);
    let queued = false, prevCue = '', sampleAt = 0, samplePos = 0;
    const scene = NEU.kernel.scenes.rhythm;
    const tick = scene.tick;
    scene.tick = function (dt) {
      sampleAt = performance.now();
      samplePos = NEU.rhythm.songPos(sampleAt);
      return tick(dt);
    };
    NEU.gfx.present = function (scene) {
      if (scene === 'rhythm' && window.nativeScore) {
        const { context, when, offset } = window.nativeScore;
        const now = performance.now();
        const ts = context.getOutputTimestamp();
        const audioTime = ts.contextTime > 0 && ts.performanceTime > 0
          ? ts.contextTime + (now - ts.performanceTime) / 1000 : context.currentTime;
        const pos = audioTime - when + startPos + offset;
        const cue = NEU.rhythm.state.countdown;
        const frame = { now, pos, cue, sampleAt, samplePos, hasOutput: ts.contextTime > 0 && ts.performanceTime > 0 };
        trace.frames.push(frame);
        if (cue && cue !== prevCue) trace.cues.push(frame);
        prevCue = cue;
        if (!queued && pos >= -0.080) {
          queued = true;
          setTimeout(() => {
            const end = performance.now() + 100;
            while (performance.now() < end) { /* deliberate event-loop stall */ }
            trace.stallEnd = performance.now();
          }, 0);
        }
      }
      return present.apply(this, arguments);
    };
    NEU.rhythm.open();
  });
  await nativePage.waitForFunction(() => {
    const trace = window.nativeTrace;
    return trace?.stallEnd && trace.frames.some(frame => frame.now > trace.stallEnd);
  }, null, { timeout: 10000 });
  const native = await nativePage.evaluate(() => {
    const { cues, frames, stallEnd } = window.nativeTrace;
    const beat = 60 / 104;
    const errors = cues.map((frame, i) => (frame.pos + (4 - i) * beat) * 1000);
    const nativeSamples = cues.map((frame, i) => {
      const expected = -(4 - i) * beat;
      const before = frames[frames.indexOf(frame) - 1];
      return { readMs: (frame.samplePos - expected) * 1000, beforePos: before?.samplePos,
        expected, frameMs: frame.sampleAt - (before?.sampleAt ?? frame.sampleAt), paintMs: frame.now - frame.sampleAt };
    });
    const recovery = frames.find(frame => frame.now > stallEnd);
    NEU.rhythm.close();
    return { labels: cues.map(frame => frame.cue), errors, nativeSamples, outputCount: cues.filter(frame => frame.hasOutput).length, recovery };
  });
  /* A cue can only show on the first frame after its time, so lateness is bounded by the previous frame interval (headless frames run 24-44 ms). */
  ok('native count-in shows each cue on the first frame after its scheduled audio time', native.labels.join(',') === '3,2,1,GO!' &&
    native.errors.every((error, i) => error >= -2 && error <= native.nativeSamples[i].frameMs + 2), native);
  ok('first native frame after 100 ms stall reflects the elapsed audio position', native.recovery.pos > 0 &&
    !native.recovery.cue && native.recovery.pos < 0.25, native.recovery);
  await nativeCtx.close();
  /* 3-song campaign: every song starts its own score buffer; confirm (key or pointer) advances 1 -> 2 -> 3 */
  const songCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const songPage = await songCtx.newPage();
  songPage.on('pageerror', e => pageErrs.push(String(e.message || e)));
  songPage.on('console', m => { if (m.type() === 'error') pageErrs.push('console: ' + m.text()); });
  await songPage.addInitScript(() => {
    window.__scores = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, offset) {
      if (this.buffer && this.buffer.duration > 20) {
        let h = 0; const d = this.buffer.getChannelData(0);
        for (let i = 0; i < d.length; i += 991) h = (Math.imul(h, 31) + Math.round(d[i] * 1e6)) | 0;
        window.__scores.push({ dur: this.buffer.duration, h });
      }
      return start.apply(this, arguments);
    };
  });
  await songPage.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await songPage.waitForFunction(() => window.NEU?.rhythm?.open && NEU.kernel);
  await songPage.addScriptTag({ content: GFX_JS });
  await songPage.waitForFunction(() => NEU.gfx?.pixi);
  const scoreLens = await songPage.evaluate(() => NEU.rhythm.songs.map(s => s.bars * 4 * 60 / s.bpm + 2.4 + 4 * 60 / s.bpm + 0.5));
  const lastScore = () => songPage.evaluate(() => ({ n: window.__scores.length, idx: NEU.rhythm.songIndex, run: NEU.rhythm.running, last: window.__scores[window.__scores.length - 1] }));
  const openSong = async (i) => {
    /* the encore opens only after the three clears */
    await songPage.evaluate((n) => { window.__scores.length = 0; if (n === 3) [0, 1, 2].forEach(k => NEU.merchantRewards.markSongCleared(k)); NEU.rhythm.open({ song: n }); }, i);
    await songPage.waitForFunction(() => window.__scores.length > 0);
    return lastScore();
  };
  const hashes = [];
  let openOk = true;
  for (let i = 0; i < 4; i++) {
    const r = await openSong(i);
    hashes.push(r.last.h);
    if (r.idx !== i || Math.abs(r.last.dur - scoreLens[i]) > 0.05) openOk = false;
    await songPage.evaluate(() => NEU.rhythm.close());
  }
  ok('open({song:i}) starts song i with its own score buffer (length and pcm hash) for all 4 songs',
    openOk && new Set(hashes).size === 4, { openOk, hashes, scoreLens });
  await songPage.evaluate(() => NEU.save.flag('merchant_songs_cleared', 0));
  const advance = async (how) => {
    await songPage.waitForFunction(() => NEU.rhythm.done && performance.now() - NEU.rhythm.done.at > 700);
    await songPage.evaluate(() => { window.__scores.length = 0; });
    if (how === 'key') await songPage.keyboard.press('Enter');
    else await songPage.mouse.click(640, 360);
    await songPage.waitForFunction(() => window.__scores.length > 0);
    return lastScore();
  };
  await openSong(0);
  await songPage.evaluate(() => NEU.rhythm.clearSong('natural'));
  const s1 = await advance('key');
  await songPage.evaluate(() => NEU.rhythm.clearSong('natural'));
  const s2 = await advance('pointer');
  ok('confirming a clear starts the next song with its own buffer: key 0->1, pointer 1->2',
    s1.idx === 1 && s2.idx === 2 && Math.abs(s1.last.dur - scoreLens[1]) < 0.05 && Math.abs(s2.last.dur - scoreLens[2]) < 0.05 &&
    s1.last.h !== s2.last.h && s1.last.h !== hashes[0], { s1, s2 });
  await songPage.evaluate(() => { NEU.rhythm.close(); NEU.save.flag('merchant_songs_cleared', 0); });
  /* a fresh open after clearing song k opens song k+1 */
  const fresh = [];
  for (let k = 0; k < 3; k++) {
    await songPage.evaluate((n) => { NEU.rhythm.open({ song: n }); NEU.rhythm.clearSong('natural'); NEU.rhythm.close(); }, k);
    await songPage.waitForFunction(() => !NEU.rhythm.running);
    await songPage.evaluate(() => { NEU.rhythm.open(); });
    fresh.push(await songPage.evaluate(() => NEU.rhythm.songIndex));
    await songPage.evaluate(() => NEU.rhythm.close());
  }
  ok('a fresh open after clearing song k opens song k+1', fresh.join() === '1,2,3', fresh);
  await songCtx.close();

  /* Direct link: ?encounter=rhythm&song=N opens that song on a fresh save (practice), and a
     practice clear writes no progress and never hands over the axe. Each page gets its own
     context so localStorage really starts empty. */
  const freshPage = async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const p = await c.newPage();
    p.on('pageerror', e => pageErrs.push(String(e.message || e)));
    await p.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
    return { c, p };
  };
  const linkSong = async (n) => {
    const { c, p } = await freshPage();
    await p.goto(srv.url + '/index.html?encounter=rhythm&song=' + n, { waitUntil: 'domcontentloaded' });
    /* the direct link opens 300 ms after load; a loaded host can push that past 10 s */
    await p.waitForFunction(() => window.NEU && NEU.rhythm && NEU.rhythm.running, null, { timeout: 45000 });
    return { c, p, idx: await p.evaluate(() => NEU.rhythm.songIndex) };
  };
  const l1 = await linkSong(1), l2 = await linkSong(2);
  ok('a fresh-save link song=1/2 opens song 1/2 instead of clamping to song 0', l1.idx === 1 && l2.idx === 2, { s1: l1.idx, s2: l2.idx });
  const l3 = await linkSong(3);
  ok('a fresh-save encore link (song=3) still opens song 0', l3.idx === 0, { s3: l3.idx });
  await l3.c.close();
  const practice = await l2.p.evaluate(() => {
    NEU.rhythm.clearSong('natural');
    const cleared = NEU.merchantRewards.songsCleared();
    const axeItem = !!(NEU.save && NEU.save.has && NEU.save.has('axe'));
    const axeQuest = !!(NEU.quest && NEU.quest.has && NEU.quest.has('a4_axe'));
    NEU.rhythm.close();
    return { cleared, axeItem, axeQuest, afterCloseItem: !!(NEU.save && NEU.save.has && NEU.save.has('axe')),
      afterCloseQuest: !!(NEU.quest && NEU.quest.has && NEU.quest.has('a4_axe')) };
  });
  ok('a practice clear of song 2 on a fresh save writes no progress and never hands over the axe',
    practice.cleared === 0 && !practice.axeItem && !practice.axeQuest && !practice.afterCloseItem && !practice.afterCloseQuest, practice);
  await l1.c.close(); await l2.c.close();

  ok('zero page errors in transport tests', pageErrs.length === 0, pageErrs);
} finally {
  await browser.close();
  await srv.close();
}

console.log('\nmerchant-transport: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
