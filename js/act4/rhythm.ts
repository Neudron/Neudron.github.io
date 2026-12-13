/* rhythm.js — the argument with the merchant.
   ───────────────────────────────────────────────────────────────────
   He will not sell you the axe. He will, however, accept a challenge,
   because he is that kind of person.

   Gameplay timing and scoring ported from Friday Night Funkin' (FunkinCrew/Funkin @a87711a, Apache-2.0).

   TIMING COMES FROM AudioContext.currentTime, NEVER from rAF deltas or
   timers. One songPos (seconds since beat 0) drives the countdown, the
   taunt switch, his notes, your notes and hold gains. rAF drift is small
   per frame and ruinous over a minute, so a chart that starts in time
   stays in time.

   WHAT MAKES IT FAIR:
   1. PBOT1 judgement windows, named on screen: SICK!! ≤45ms, GOOD ≤90,
      BAD ≤135, OFF ≤160. Past 160 is a miss.
   2. CALL AND RESPONSE. His notes and yours share one song. Yours sit
      four beats after his, so you are asked to repeat, not sightread.
   3. YOU CANNOT LOSE PERMANENTLY. Health runs out, the round restarts,
      and he gets a better line. A press in an empty lane costs nothing. */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  function dbgLog(kind, msg) { try { var d = (NEU.debugger && NEU.debugger.log) ? NEU.debugger : (NEU.settings && NEU.settings.debug); if (d && d.log) d.log(kind, msg); } catch (e) {} }

  var wrap = document.getElementById('fnf');
  if (!wrap) { NEU.rhythm = { open: function () {} }; return; }
  var cv: any = document.getElementById('fnfCanvas');
  var ctx = cv && cv.getContext ? cv.getContext('2d') : null;
  if (!ctx) { NEU.rhythm = { open: function () {} }; return; }
  var msg = document.getElementById('fnfMsg');
  var hintEl: any = wrap.querySelector('.bh__keys');   /* the key hint: it rides the floor, off the valance */
  var won = false, winAt = 0;                    // set by win, cashed in by close

  var LANES = ['left', 'down', 'up', 'right'];
  var LANECOL = ['#C24AE0', '#4AC2E0', '#7BE38A', '#E04A6B'];
  var LIGHT   = ['#EBB0F7', '#B0EBF7', '#C9F7D0', '#F7B0C0'];
  var DARK    = ['#5E1C75', '#1C5E75', '#2A7038', '#751C33'];
  var INK = '#0E0818';
  var PANEL = { rim: '#775577', acc: '#FFC90E' };
  var reduced = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) { reduced = r; dbgLog('rhythm.pulse', 'reduced-motion=' + (r ? 'on' : 'off')); });
  function still() { return reduced || !!(NEU.settings && NEU.settings.reduced); }

  var WINDOW_MS = 160;                // PBOT1 shit edge at Medium. Past it, a miss.
  /* Scroll is an approach time, not a pixel rate: seconds a note is on screen from the spawn edge to the receptor.
     By tier (bot..finalbreath), then shortened a little per song; MIN_APPROACH keeps the late songs at the last tiers readable. */
  var APPROACH_S = [1.70, 1.55, 1.35, 1.15, 1.00, 0.90, 0.80];
  var SONG_APPROACH = [1, 0.96, 0.92, 0.90];
  var MIN_APPROACH = 0.8;
  /* Judgement windows, hold-release tolerance and the miss sweep all scale by tier (Medium = the PBOT1 numbers). */
  var WIN_SCALE = [1.30, 1.20, 1.00, 0.95, 0.90, 0.85, 0.80];
  var DROP_AFTER = 0.16;              // a hold released with more than this still owed loses score (Medium)

  /* Judgement table, in PBOT1 order: sick, good, bad, off, miss. */
  var NAMES = ['SICK!!', 'GOOD', 'BAD', 'OFF', 'MISS'];
  var POPCOL = ['#FFD34E', '#7BE38A', '#4AC2E0', '#EBB0F7', '#F7708E'];
  var ACC = [1, 0.75, 0.5, 0.25, 0];  /* accuracy weight per judgement */
  var EDGE = [45, 90, 135, 160];      /* sick, good, bad, shit edges at Medium; the last is WINDOW_MS */
  var REF_HEADS = 68, styleK = 1;
  var STYLE = [6, 2, 0, -3, -10];     /* style points per judgement: sick, good, bad, shit, miss */
  var TP_GAIN = [4, 2, 0, 0, 0];      /* TP per head: only a clean Good or Sick earns */
  var BREAK = [false, false, true, true, true];
  var HEALTH_MAX = 2;
  var DRAIN_T = 0.55;                   /* s: how long a soul hit reads on the bar */

  /* The song book lives in merchant-score.ts (SONGS, songTiming, chartForSong). BPM, SEC, BREAK_AT,
     BREAK_RAW, RETURN_AT, SONG, DODGE and SECTIONS are live views of the ACTIVE song: applySong()
     rewrites them in place, so older callers (NEU.rhythm.breaks, returnAt ...) keep working. */
  var MSC = NEU.merchantScore;
  var SONGS = MSC.SONGS;
  var CHARTS = SONGS;                /* one entry per song, 0..2 required, 3 the encore */
  var SECTIONS = 1, SONG = 0, DODGE = 8, BOXES = [];
  var EASE_IN = 0.6;                 /* the arrows fade out before the soul moves */
  var EASE_OUT = 0.45;               /* and are back a beat later: this is the return */
  var INTRO = 2.4;                   /* mics collide, explode, the disco sphere drops */
  var WIND_UP = 0.3;                 /* s: the merchant's tell before each throw wave */
  var BPM = [], SEC = [], BREAK_AT = [], BREAK_RAW = [], RETURN_AT = [];
  function barOf(s) { return 4 * 60 / BPM[Math.min(s, BPM.length - 1)]; }
  function setAll(dst, src) { dst.length = 0; for (var i = 0; i < src.length; i++) dst.push(src[i]); }
  /* A dodge begins ON a bar line; the box lasts 15 beats and the arrows return on the downbeat 4 bars on. */
  function applySong(i) {
    var tm = MSC.songTiming(i);
    setAll(BPM, tm.bpms); setAll(SEC, tm.sections); setAll(BREAK_AT, tm.breaks); setAll(BREAK_RAW, tm.breaks);
    setAll(RETURN_AT, tm.returns); BOXES = tm.boxes;
    SECTIONS = SEC.length; SONG = tm.duration; DODGE = tm.dodge;
  }
  applySong(0);
  var PAT_GAP = [0.55, 1.0, 1.4, 2.75];   /* seconds between hazard spawns, per pattern (wall tuned for projection normalization) */
  var PAT_NAME = ['Coin volley', 'Lobs', 'Ring', 'The wall'];
  var PAT_COL = ['#E04A6B', '#4AC2E0', '#C24AE0', '#FFD34E'];
  var REF_SIDE_720 = 246;
  var REF_PROJ = REF_SIDE_720 / 320;
  function projStepScale(g?) { g = g || geom(); return REF_PROJ / g.boxScale; }
  var MAX_GAP = 1.78;                /* s: the bar-snapped chart never waits longer than this */
  var TAUNT = [
    ["you want the axe.", "the axe wants a reason."],
    ["not bad. i've heard worse from a kettle.", "again. faster."],
    ["last one. if you land this i'll feel something."],
    ["one more. on the house. the house is a coat."]
  ];

  var actx = null, masterGain = null, scoreCache = null;
  /* Debugger hook: guarded, never a dependency. NEU.debugger is the API
     being built in parallel; settings.debug is the one live today. */
  function dbg(kind, msg, stack?) {
    try {
      var d: any = (NEU.debugger && NEU.debugger.log) ? NEU.debugger : (NEU.settings && NEU.settings.debug);
      if (d && d.log) d.log(kind, msg, stack);
    } catch (e) {}
  }
  var running = false, round = 0, notes = [], lastSp = 0, lastJudgeSp = 0, phase = -1;
  var transportGen = 0, unlocked = false, heldSp = 0, resumePlayAt = -1;
  /* rate-aware clock: songPosAt(t) = songStart + (t - ctxStart) * rate; recent segments stay for delayed, stamped input */
  var anchor = { ctxStart: 0, songStart: 0, rate: 1 }, anchors = [anchor], songRate = 1, practiceRate = 1;
  /* spoken count-in (beats -4..-1) and the Merchant chuckle: decoded once per audio context */
  var VOICE_NAMES = ['three', 'two', 'one', 'go', 'chuckle'], voiceCache = null, voiceNodes = [], voiced = {};
  var holdReasons = new Set();
  var syncCtx = 0, syncPerf = 0;
  var judgedT = 0;
  var keys: any = {};
  var S: any = { brk: '', score: 0, combo: 0, stylePct: 50, tp: 0, mercRecoil: 9, castArmed: true, cast: null, judgement: '', lastJudgeR: -1, taunt: '', countdown: '', round: 0,
            misses: 0, consecMiss: 0, acc: 1, judged: 0, weight: 0, sick: 0, good: 0,
            section: 0, mode: 'chart', arrowA: 1, sway: 0, swayUntil: 0,
            blockLane: -1, blockUntil: 0,
            soulx: 0, souly: 0, soulInv: 0, hazards: [], telegraphs: [], pattern: 0, spawnN: 0, paused: false, introT: 0,
            drainFrom: 1, drainTo: 1, drainT: 0,
            mercHit: 9, glare: false, soulA: 1, brkI: -1,
            wind: 0, windN: 0, boxA: 0, lbA: 0, la: [1, 1, 1, 1], lf: [0, 0, 0, 0] };
  /* One NEU.anim drives how every phase looks. The song still decides WHEN a
     state starts (breakPhase, BREAK_AT, introOn, win, lose); the animator only
     shapes the look, and its clock is stepped by songPos deltas so it never
     drifts from the chart. arrowA/boxA/soulA stay as its derived outputs. */
  var FXCFG = { states: { intro: { dur: INTRO }, chart: {}, 'in': { dur: EASE_IN }, dodge: { dur: DODGE },
                          out: { dur: EASE_OUT }, clear: { dur: 0.9 }, fail: { dur: 0.5 } },
                trans: { 'intro>chart': { dur: 0.35, ease: 'outCubic' } } };
  var LANE_STAG = 0.05, FALL = 36;    /* s between lanes; px a receptor drops */
  var lastFx = null, tAcc = 0, clearBoomed = false, failing = false, failSp = 0, failPrev = 0, failAt = 0, failArrowA = 1;
  var failBySong = {}; /* P0-3 rhythm hook: 3 fails on one song offers Bot/Easy */
  function makeFx() { var a = NEU.anim.make(FXCFG); a.set('chart'); return a; }
  S.fx = makeFx();
  /* the one survival number is stylePct (0..500); health is its legacy view, never a second meter */
  Object.defineProperty(S, 'health', { enumerable: true, get: function () { return S.stylePct / 50; }, set: function (v) { S.stylePct = v * 50; } });
  var pops = [], splashes = [];
  var raf = 0, soulF = null, hazBreak = -1, lastBrk = 0, loopSrc = null;
  var pendingWave = null, retFromX = 160, retFromY = 160, attempt = 0;
  var releaseAt = -9, releaseAimAngle = 0;
  var strike = null;
  var introOn = false, boomed = false, crowdCache = null;
  var pausedAt = 0, msgCentered = false, lastDlgKey = '';
  var confirmAt = [[-9, -9, -9, -9], [-9, -9, -9, -9]];   /* [his, mine][lane], audio time */
  var singAt = [-9, -9], singLane = [0, 0];

  function p0Of(r?) {
    var rr = r === undefined ? round : r;
    return -INTRO - 4 * 60 / BPM[Math.min(rr, BPM.length - 1)];
  }
  function getSeed() {
    var base = NEU.save && NEU.save.flag ? +NEU.save.flag('rhythm_seed') : 0;
    return isFinite(base) ? base : 0;
  }
  var muteSet = -1;
  function ensureGain(a) {
    if (!masterGain || masterGain._ctx !== a) {
      masterGain = a.createGain();
      masterGain._ctx = a;
      masterGain.connect(a.destination);
      dbgLog('rhythm.audio', 'master->destination direct (no compressor) sampleRate=' + a.sampleRate);
      muteSet = -1;
    }
    syncMute();
  }
  /* Rhythm rides the music channel plus its own slider (opt_rhythm), never the sfx bus. */
  function rhythmLevel() {
    var base = (NEU.settings && NEU.settings.gain) ? NEU.settings.gain('music') : ((NEU.settings && NEU.settings.muted) ? 0 : 1);
    var own = 100;
    if (NEU.save && NEU.save.flag) { var ov = +NEU.save.flag('opt_rhythm'); if (isFinite(ov)) own = Math.max(0, Math.min(100, ov)); }
    return base * own / 100;
  }
  /* setValueAtTime every frame is a needless audio-thread call: only write on a real change */
  function syncMute() {
    if (!actx || !masterGain) return;
    var v = 0.35 * rhythmLevel();
    if (muteSet === v) return;
    muteSet = v;
    dbg('rhythm-gain', v.toFixed(3));
    masterGain.gain.setValueAtTime(v, actx.currentTime);
  }
  function audio() {
    if (!actx) {
      actx = new (window.AudioContext || (window as any).webkitAudioContext)();
      unlocked = (actx.state === 'running');
    }
    ensureGain(actx);
    if (actx.state === 'suspended') {
      var gen = transportGen;
      try {
        var pr = actx.resume();
        if (pr && typeof pr.then === 'function') {
          pr.then(function () {
            if (gen !== transportGen || !running || won) return;
            unlocked = true;
            if (holdReasons.size === 0 && !S.paused && !loopSrc) startScore(heldSp, 0);
          }, function () {});
        }
      } catch (e) {}
    } else if (actx.state === 'running') {
      unlocked = true;
    }
    return actx;
  }
  /* Validated getOutputTimestamp anchor with paired (currentTime, performance.now) fallback.
     One read per frame timestamp: the same stamped instant answers songPos and judgePos. */
  var ctxMemoPerf = -1, ctxMemoCt = -1, ctxMemoVal = 0;
  function ctxAt(perfMs?) {
    var a = audio();
    var ct = a.currentTime;
    var given = typeof perfMs === 'number' && isFinite(perfMs) && perfMs > 0;
    if (!given) perfMs = performance.now(); /* unstamped callers still ride the output anchor */
    if (perfMs === ctxMemoPerf && ct === ctxMemoCt) return ctxMemoVal;
    var out;
    try {
      if (typeof a.getOutputTimestamp === 'function') {
        var tsOut = a.getOutputTimestamp();
        if (tsOut && isFinite(tsOut.contextTime) && isFinite(tsOut.performanceTime) &&
            tsOut.contextTime > 0 && tsOut.performanceTime > 0) {
          var pNow = performance.now();
          var ageMs = pNow - tsOut.performanceTime;
          var estNow = tsOut.contextTime + ageMs / 1000;
          if (Math.abs(ageMs) <= 250 && tsOut.contextTime <= ct && estNow <= ct + 0.02) {
            out = tsOut.contextTime + (perfMs - tsOut.performanceTime) / 1000;
            ctxMemoPerf = perfMs; ctxMemoCt = ct; ctxMemoVal = out; return out;
          }
        }
      }
    } catch (e0) {}
    if (!given) { syncCtx = ct; syncPerf = performance.now(); out = ct; ctxMemoPerf = perfMs; ctxMemoCt = ct; ctxMemoVal = out; return out; }
    if (ct === syncCtx) { ctxMemoPerf = perfMs; ctxMemoCt = ct; ctxMemoVal = ct; return ct; }
    var pNow2 = performance.now();
    var d = (perfMs - pNow2) / 1000;
    syncCtx = ct; syncPerf = pNow2;
    out = (!isFinite(d) || Math.abs(d) > 0.05 || d < -0.02) ? ct : ct + d;
    ctxMemoPerf = perfMs; ctxMemoCt = ct; ctxMemoVal = out;
    return out;
  }
  function now(perfMs?) { return ctxAt(perfMs); }
  /* Signed calibration offset (applied once to judgements/holds/misses; songPos stays uncalibrated) */
  var lastOffset = null;
  function offset() {
    var v = NEU.save && NEU.save.flag ? NEU.save.flag('opt_rhythm_offset') : 0;
    v = +v;
    v = isFinite(v) ? Math.max(-0.25, Math.min(0.25, v)) : 0;
    if (lastOffset !== null && v !== lastOffset) dbgLog('rhythm.offset', Math.round(lastOffset * 1000) + 'ms -> ' + Math.round(v * 1000) + 'ms');
    lastOffset = v;
    return v;
  }
  function songPos(perfMs?) {
    if (!unlocked || holdReasons.size > 0 || S.paused) return heldSp;
    var ct = ctxAt(perfMs);
    if (resumePlayAt >= 0 && ct < resumePlayAt) return heldSp;
    if (resumePlayAt >= 0 && ct >= resumePlayAt) resumePlayAt = -1;
    return songPosAt(ct);
  }
  function setAnchor(ctxStart, songStart, rate, keep?) {
    dirtyGeom(); ctxMemoPerf = -1;
    anchor = { ctxStart: ctxStart, songStart: songStart, rate: rate };
    anchors = keep ? anchors.concat(anchor).slice(-8) : [anchor];
  }
  function songPosAt(t) {
    var s = anchors[0];
    for (var i = anchors.length - 1; i >= 0; i--) if (anchors[i].ctxStart <= t) { s = anchors[i]; break; }
    return s.songStart + (t - s.ctxStart) * s.rate;
  }
  /* the calibrated offset is wall time: shift the context time, then map through the anchors */
  function judgePos(perfMs?) {
    if (!unlocked || holdReasons.size > 0 || S.paused || resumePlayAt >= 0) return songPos(perfMs) - offset();
    return songPosAt(ctxAt(perfMs) - offset());
  }
  /* the context time at which song position s plays, through the same anchors: judgement windows are wall time,
     so a slowed song (rate 0.25) does not widen them 4x */
  function ctxOfSong(s) {
    var a = anchors[0];
    for (var i = anchors.length - 1; i >= 0; i--) if (anchors[i].songStart <= s) { a = anchors[i]; break; }
    return a.ctxStart + (s - a.songStart) / a.rate;
  }
  function wallMs(songA, songB) { return ms(Math.abs(ctxOfSong(songA) - ctxOfSong(songB))); }
  /* 0.25 while casting, 1 live; held transport only stores it for the next startScore */
  function setSongRate(r) {
    r = +r;
    if (!(r > 0) || !isFinite(r) || r === songRate) return songRate;
    songRate = r;
    dbgLog('rhythm.rate', 'rate=' + r + ' song=' + round);
    dirtyGeom(); ctxMemoPerf = -1;
    if (!actx || !running || !unlocked || !loopSrc || holdReasons.size > 0 || S.paused) return songRate;
    var T = actx.currentTime;
    try { loopSrc.playbackRate.setValueAtTime(r, resumePlayAt >= 0 && T < resumePlayAt ? resumePlayAt : T); } catch (e) {}
    if (resumePlayAt >= 0 && T < resumePlayAt) setAnchor(anchor.ctxStart, anchor.songStart, r);
    else setAnchor(T, songPosAt(T), r, true);
    return songRate;
  }
  function beatLen(sp?) { return 60 / tempoAt(sp === undefined ? (running ? songPos() : 0) : sp); }
  function blOf(sp) { return 60 / BPM[Math.min(sectionOf(sp), BPM.length - 1)]; }
  function ms(d) { return Math.floor(d * 1000 + 1e-6); }
  function sectionOf(sp) {
    var s = 0, i;
    for (i = 0; i < SEC.length; i++) if (sp >= SEC[i]) s = i;
    return s;
  }
  /* box i is live and its objective is still open: the song loops, the arrows never come back */
  function boxHeld(i) {
    var a = soulF && soulF.atk;
    return !!(a && a.box === i && a.song === round && a.attempt === attempt && !a.obj.done);
  }
  function breakPhase(sp) {
    var i, b, u;
    for (i = 0; i < BREAK_AT.length; i++) {
      b = BREAK_AT[i];
      if (sp >= b - EASE_IN && sp < b) { u = (sp - (b - EASE_IN)) / EASE_IN; return { i: i, name: 'in', u: u }; }
      if (sp >= b && sp < b + DODGE) return { i: i, name: 'dodge', u: 1 };
      if (sp >= b + DODGE && sp < RETURN_AT[i]) {
        if (boxHeld(i)) return { i: i, name: 'dodge', u: 1 };        /* an unmet objective keeps the box open */
        u = (sp - (b + DODGE)) / (RETURN_AT[i] - (b + DODGE)); return { i: i, name: 'out', u: u };
      }
    }
    return null;
  }

  /* The active song's notes at the latched global tier: merchant-score.chartForSong is the one authority. */
  function tierIndex() { return NEU.diff && NEU.diff.fi ? NEU.diff.fi() : 2; }
  function winScale() { return WIN_SCALE[tierIndex()] || 1; }
  function windowMs() { return WINDOW_MS * winScale(); }
  /* Bot tier plays your notes for you, through the same hitLane() a key press uses */
  function botplay() { return tierIndex() === 0; }
  function approachS(round, tier) {
    var ti = Math.max(0, Math.min(APPROACH_S.length - 1, tier | 0 || 0));
    var ri = Math.max(0, Math.min(SONG_APPROACH.length - 1, round | 0 || 0));
    return Math.max(MIN_APPROACH, APPROACH_S[ti] * SONG_APPROACH[ri]) * approachScale();
  }
  function approachScale() {
    var v = NEU.save && NEU.save.flag ? +NEU.save.flag('opt_rhythm_approach') : 100;
    if (!isFinite(v)) v = 100;
    return Math.max(50, Math.min(150, v)) / 100;
  }
  /* Practice speed (100/75/50%): slows the song only, never the tier or the wall-time windows. */
  function practiceRateFromFlag() {
    var v = NEU.save && NEU.save.flag ? +NEU.save.flag('opt_rhythm_rate') : 100;
    return v === 50 ? 0.5 : v === 75 ? 0.75 : 1;
  }
  function setPracticeRate(r) {
    r = +r;
    if (r > 1) r = r / 100;
    if (r !== 0.5 && r !== 0.75 && r !== 1) return practiceRate;
    practiceRate = r;
    if (NEU.save && NEU.save.flag) NEU.save.flag('opt_rhythm_rate', Math.round(r * 100));
    if (running && !S.cast) setSongRate(rateAt(songPos()));
    else if (!S.cast) songRate = rateAt(0);
    return practiceRate;
  }
  /* Easy/Bot ease in: the first sixteen beats run at three-quarter speed, then the song takes its full rate. */
  function rampFactor(sp, tier?) {
    var ti = tier === undefined ? tierIndex() : (tier | 0);
    if (ti > 1) return 1;
    var end = Math.min(SEC.length > 1 ? SEC[1] : 1e9, 16 * 60 / (BPM[0] || 120));
    if (!(end > 0)) return 1;
    var u = sp / end;
    if (!(u > 0)) return 0.75;
    return u >= 1 ? 1 : 0.75 + 0.25 * u;
  }
  function rateAt(sp) { return Math.round(practiceRate * rampFactor(sp) * 20) / 20; }
  function loadChart() {
    var c = MSC.chartForSong(round, tierIndex(), getSeed());
    notes = c.notes.map(function (n) {
      var o: any = { t: n.t, end: n.end, lane: n.lane, mine: n.mine, hit: false, done: false };
      if (n.kind) o.kind = n.kind;
      return o;
    });
    /* the plan's 64-head route (+384 style, 5 casts) is padded to 68 so lures and grazes land perfect play at ~80-90%: every chart-volume gain/loss, and the cast bonus
       that TP per head buys, is scaled by 64/heads so a dense song or tier does not overcharge early.
       Soul hits (-12), the lure (+8) and TP stay as written. */
    var heads = notes.filter(function (n) { return n.mine && n.kind !== 'bomb'; }).length;
    styleK = Math.min(1, REF_HEADS / Math.max(1, heads));
  }
  /* the chart's longest wait, measured as the longest stretch of song time
     with no note due — break windows split a gap in two, they don't fill it */
  function chartStats() {
    var ts = [];
    for (var i: any = 0; i < notes.length; i++) if (notes[i].mine && !notes[i].done) ts.push(notes[i].t);
    ts.sort(function (a, b) { return a - b; });
    var wins = [];
    for (var j: any = 0; j < BREAK_AT.length; j++) wins.push([BREAK_AT[j] - EASE_IN, RETURN_AT[j]]);
    /* gaps are measured on the player's notes: split each pair at the break
       windows and take the longest free segment, not the window-subtracted
       total (which would merge two gaps into one) */
    var max = 0, over = [], i: any, j: any, k, pts, a, b, g;
    for (i = 1; i < ts.length; i++) {
      a = ts[i - 1]; b = ts[i]; pts = [];
      var cur = a;
      for (j = 0; j < wins.length; j++) {
        var ws = wins[j][0], we = wins[j][1];
        if (we <= a || ws >= b) continue;
        if (ws > cur) pts.push([cur, Math.min(ws, b)]);
        cur = Math.max(cur, we);
      }
      if (cur < b) pts.push([cur, b]);
      for (k = 0; k < pts.length; k++) {
        g = pts[k][1] - pts[k][0];
        if (g > max) max = g;
        if (g > MAX_GAP) over.push([pts[k][0], pts[k][1], g]);
      }
    }
    return { maxGap: max, count: ts.length, over: over, limit: MAX_GAP };
  }
  function resetFeel() {
    S.section = 0; S.mode = 'chart'; S.arrowA = 1; S.boxA = 0; S.wind = 0; S.windN = 0;
    S.fx = makeFx(); lastFx = null; tAcc = 0; clearBoomed = false; failing = false; S.lbA = 0;
    S.la = [1, 1, 1, 1]; S.lf = [0, 0, 0, 0];
    S.sway = 0; S.swayUntil = 0;
    S.blockLane = -1; S.blockUntil = 0; S.soulx = 0; S.souly = 0; S.soulInv = 0; S.hazards = []; S.telegraphs = [];
    soulF = null; hazBreak = -1; lastBrk = 0; S.fbox = null; pendingWave = null; S.breakView = null; lastObj = null;
    strike = null; releaseAt = -9; releaseAimAngle = 0;
  }
  /* the score, the streak and the judgement counts start from nothing */
  function resetScore() {
    S.score = 0; S.combo = 0; S.misses = 0; S.judged = 0; S.weight = 0; S.acc = 1; S.sick = 0; S.good = 0;
    S.consecMiss = 0; S.glare = false; S.lastJudgeR = -1; pops.length = 0;
  }
  /* Pre-rendered mono PCM buffer per round anchored to AudioContext clock after unlock */
  function tempoAt(sp) { return BPM[0]; }
  function loadVoices(a) {
    if (voiceCache && voiceCache.actx === a) return voiceCache;
    var vc: any = voiceCache = { actx: a, bufs: {} };
    VOICE_NAMES.forEach(function (n) {
      try {
        fetch('audio/act4/merchant/' + n + '.ogg').then(function (r) { return r.arrayBuffer(); })
          .then(function (ab) { return a.decodeAudioData(ab); })
          .then(function (b) {
            vc.bufs[n] = b;
            if (voiceCache === vc && running && unlocked && loopSrc && holdReasons.size === 0 && !S.paused) scheduleVoices(a);
          }, function () {});
      } catch (e) {}
    });
    return vc;
  }
  /* one word per count-in beat, on the score's own anchor; each cue speaks once per attempt */
  function scheduleVoices(a) {
    var vc = loadVoices(a), bl = 60 / BPM[0];
    for (var k = 0; k < 4; k++) {
      var buf = vc.bufs[VOICE_NAMES[k]];
      if (!buf || voiced[k] || voiceNodes[k]) continue;
      var at = anchor.ctxStart + ((k - 4) * bl - anchor.songStart) / anchor.rate;
      if (at < a.currentTime) continue;                    /* elapsed: skip */
      var v = a.createBufferSource();
      v.buffer = buf; v.connect(masterGain); v.start(at);
      voiceNodes[k] = v;
    }
  }
  function playChuckle() {
    try {
      var a = audio(), b = loadVoices(a).bufs.chuckle;
      if (!b || !unlocked || rhythmLevel() <= 0) return false;
      var v = a.createBufferSource();
      v.buffer = b; v.connect(masterGain); v.start();
      return true;
    } catch (e) { return false; }
  }
  function stopScore() {
    voiceNodes.forEach(function (v) {
      try { v.stop(); } catch (e0) {}
      try { v.disconnect(); } catch (e00) {}
    });
    voiceNodes = [];
    if (loopSrc) {
      if (loopSrc.stop) { try { loopSrc.stop(); } catch (e1) {} }
      if (loopSrc.disconnect) { try { loopSrc.disconnect(); } catch (e2) {} }
    }
    loopSrc = null;
  }
  function startScore(fromSp, leadSec?) {
    var gen = transportGen;
    dirtyGeom(); ctxMemoPerf = -1;
    stopScore();
    try {
      var a = audio();
      if (gen !== transportGen || !running || won) return;
      if (!unlocked) {
        heldSp = fromSp; setAnchor(a.currentTime, heldSp, songRate);
        return;
      }
      ensureGain(a);
      var sr = a.sampleRate || 44100;
      var scoreMod = NEU.merchantScore;
      var buf = null, p0 = p0Of(round);
      if (scoreMod) {
        var ev = scoreMod.eventsForSong(round, notes, getSeed(), INTRO);
        var res = scoreMod.buildScore(sr, ev);
        p0 = res.p0;
        if (scoreCache && scoreCache.pcm === res.pcm && scoreCache.sr === sr && scoreCache.actx === a) {
          buf = scoreCache.buf;
        } else {
          buf = a.createBuffer(1, res.pcm.length, sr);
          buf.getChannelData(0).set(res.pcm);
          scoreCache = { pcm: res.pcm, sr: sr, actx: a, buf: buf };
        }
      }
      if (!buf) return;
      var lead = leadSec || 0;
      var aStart = a.currentTime + lead;
      var bufOff = Math.max(0, fromSp - p0);
      setAnchor(aStart, p0 + bufOff, songRate);
      heldSp = fromSp;
      resumePlayAt = lead > 0 ? aStart : -1;
      var src = a.createBufferSource();
      src.buffer = buf;
      src.connect(masterGain);
      src.playbackRate.value = songRate;
      loopSrc = src;
      src.start(aStart, bufOff);
      scheduleVoices(a);
    } catch (e3) {}
  }
  function addHold(reason) {
    var wasHeld = holdReasons.size > 0 || S.paused;
    if (!wasHeld) heldSp = songPos();
    for (var k = 0; k < 4; k++) if ((k - 4) * 60 / BPM[0] <= heldSp + 1e-6) voiced[k] = true;   /* already heard */
    holdReasons.add(reason);
    if (reason !== 'leave') songRate = rateAt(heldSp);    /* a full pause restarts at the practice rate; only the hit-stop hold keeps the cast's slow time */
    stopScore();
  }
  function resumeFromHold() {
    var sp = heldSp;
    lastSp = sp; lastJudgeSp = sp - offset();
    startScore(sp, 0.05);
  }
  function releaseTransport() {
    transportGen++;
    holdReasons.clear();
    resumePlayAt = -1; songRate = 1;
    keys = {};
    stopScore();
  }
  /* Precompute rendered scores while the minigame is idle so the next start hits the
     content cache. One build per idle callback; builds never run during a song. */
  var warmQueue: number[] = [], warmBusy = false, warmTier = -1, warmSeed = -1;
  function warmOrder() {
    var first = round;
    try { if (typeof clearedCount === 'function') first = +clearedCount() || 0; } catch (e) {}
    first = Math.max(0, Math.min(3, first | 0));
    var out = [first];
    for (var k = 0; k < 4; k++) { var r = (first + k) % 4; if (out.indexOf(r) < 0) out.push(r); }
    return out;
  }
  function scheduleWarmStep(fn: () => void) {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 30000 });
    else fn();   /* no idle callback: build one score now; tick/win/exit call again */
  }
  function pumpWarm() {
    if (!actx || warmBusy) return;
    if (running) return;
    var key = tierIndex() + '|' + getSeed();
    if (key !== (warmTier + '|' + warmSeed)) { warmTier = tierIndex(); warmSeed = getSeed(); warmQueue = warmOrder(); }
    if (!warmQueue.length) return;
    warmBusy = true;
    var step = function () {
      warmBusy = false;
      if (!warmQueue.length) return;
      if (running) return;
      var si = warmQueue.shift();
      try { NEU.merchantScore.warmScore(si, tierIndex(), getSeed(), actx.sampleRate || 44100); } catch (e) {}
      if (warmQueue.length) scheduleWarmStep(step);
    };
    scheduleWarmStep(step);
  }
  /* Song start / retry. index: 0..2 the required songs, 3 the encore. lead: the first entry of a
     fight, which opens with the mic intro. Everything per-attempt resets here; only the cleared
     count outlives it. */
  function startSong(index, lead?) {
    dirtyGeom();
    transportGen++; attempt++;
    round = Math.max(0, Math.min(SONGS.length - 1, index | 0));
    applySong(round);
    FXCFG.states.dodge.dur = DODGE;
    if (NEU.boss) NEU.boss.open('rhythm');   /* latch the tier for this attempt (diff.js owns it) */
    songDone = null; won = false; handoverDue = false;
    S.stylePct = 50; S.peakStyle = 50; S.tp = 0; S.drainFrom = 1; S.drainTo = 1; S.settled = null;
    dropCast(); S.castArmed = true; S.mercRecoil = 9; S.dmgPop = null; S.beam = null;
    grazeSeen.clear(); lureSeen.clear(); castRows = resolveRows();
    resetScore(); splashes.length = 0;
    holdReasons.clear(); resumePlayAt = -1; voiced = {}; practiceRate = practiceRateFromFlag(); songRate = 1;
    introOn = !!lead; boomed = false;
    loadChart();
    var startAt = introOn ? p0Of(round) : (-4 * 60 / BPM[0]);
    songRate = rateAt(startAt);
    heldSp = startAt; lastSp = startAt; lastJudgeSp = startAt - offset();
    phase = 0; S.round = round; S.judgement = ''; S.paused = false;
    resetFeel();
    if (introOn) S.fx.set('intro');
    say(TAUNT[round][0]);
    var a = audio();
    unlocked = (a.state === 'running');
    setAnchor(a.currentTime, startAt, songRate);
    if (unlocked) startScore(startAt, 0);
    dbgLog('rhythm.song', 'song=' + round + ' rate=' + songRate + ' attempt=' + attempt + ' practice=' + !!practice);
  }

  /* Practice only: rewind to the current section's bar-line (with the usual four-beat count-in),
     same seed, fresh chart. Writes nothing to the save. */
  function restartSection() {
    if (!running || won || S.paused || holdReasons.size > 0) return -1;
    var sp = songPos(), s = sectionOf(sp), target = SEC[s];
    if (!(target >= 0)) return -1;
    dropCast();
    transportGen++; attempt++;
    songDone = null; handoverDue = false;
    S.stylePct = 50; S.peakStyle = 50; S.tp = 0; S.drainFrom = 1; S.drainTo = 1; S.settled = null;
    S.castArmed = true; S.mercRecoil = 9; S.dmgPop = null; S.beam = null;
    grazeSeen.clear(); lureSeen.clear(); castRows = resolveRows();
    resetScore(); splashes.length = 0;
    holdReasons.clear(); resumePlayAt = -1; voiced = {};
    introOn = false; boomed = false;
    loadChart();
    for (var i = 0; i < notes.length; i++) if (notes[i].t < target) notes[i].hit = notes[i].done = true;
    practiceRate = practiceRateFromFlag();
    var startAt = target - 4 * blOf(target);
    songRate = rateAt(startAt);
    heldSp = startAt; lastSp = startAt; lastJudgeSp = startAt - offset();
    phase = startAt >= 0 ? 1 : 0;
    resetFeel(); S.section = s; S.round = round;
    for (var k = 0; k < 4; k++) if ((k - 4) * 60 / BPM[0] <= startAt + 1e-6) voiced[k] = true;
    var a = audio();
    unlocked = (a.state === 'running');
    setAnchor(a.currentTime, startAt, songRate);
    if (unlocked) startScore(startAt, 0);
    return target;
  }

  /* ── campaign: one songIndex (= round), one clearSong with a terminal latch ──────────────
     Saved: only the number of required songs cleared (0..3). A legacy axe or finished quest counts as 3. */
  /* one owner: NEU.merchantRewards (shop.ts) reads and writes merchant_songs_cleared; this file only calls it */
  var songDone = null, handoverDue = false, playMode = 'score';
  function clearedCount() {
    var n = NEU.merchantRewards ? NEU.merchantRewards.songsCleared() : 0;
    if (!isFinite(n)) n = 0;
    var legacy = (NEU.quest && NEU.quest.has && NEU.quest.has('a4_axe')) || (NEU.save && NEU.save.has && NEU.save.has('axe'));
    return Math.max(0, Math.min(3, Math.max(n | 0, legacy ? 3 : 0)));
  }
  /* cause: 'natural' (authored end reached and the last window resolved) or 'overcharge' (500% style).
     Either way the current song only clears, once, and the terminal state is the same. */
  var practice = false;
  function clearSong(cause) {
    if (songDone || !running) return false;
    songDone = { song: round, cause: cause === 'overcharge' ? 'overcharge' : 'natural', at: performance.now() };
    /* persist before anything can be interrupted: reload resumes the first uncleared required song.
       A song a link opened ahead of progress is practice and writes nothing */
    var inOrder = !practice;
    if (round < 3 && inOrder && NEU.merchantRewards) NEU.merchantRewards.markSongCleared(round);
    /* the encore: a scored clear settles the receipt once; FREE PLAY writes nothing */
    if (round === 3 && NEU.merchantRewards) {
      S.settled = NEU.merchantRewards.settleEncore({ tier: NEU.diff && NEU.diff.list ? NEU.diff.list()[tierIndex()] : 'medium', peakStylePct: S.peakStyle, scored: playMode !== 'free' });
    }
    handoverDue = round === 2 && inOrder;    /* the third required song settles the axe hand-over on leave */
    dbgLog('rhythm.clear', 'song=' + round + ' cause=' + songDone.cause + ' rank=' + (rankOf() || '-') + ' score=' + Math.floor(S.score) + ' acc=' + (S.acc * 100).toFixed(1) + '% miss=' + S.misses + ' practice=' + practice);
    win();
    return true;
  }
  /* result confirmed on a required song 1..2: the next song's count-in, no intro, nothing carried over */
  function advanceSong() {
    if (!won || !songDone || songDone.song >= 2) return false;
    var next = songDone.song + 1;
    running = true; failing = false;
    startSong(next, false);
    if (!NEU.kernel) loop();
    return true;
  }

  function countLabel(sp) {
    if (sp >= 0) return '';
    var i = Math.floor((sp + 4 * beatLen()) / beatLen());
    return ['3', '2', '1', 'GO!'][i] || '';
  }

  /* the Deltarune box in the reserved dialogue strip (rendered crisp in Pixi; DOM element mirrors bounds & text for a11y/layout); loss popup takes centre */
  function placeMsg(centre) {
    if (!msg) return;
    msgCentered = !!centre;
    if (!centre) {
      var g = geom();
      var fs = Math.max(15, Math.round(4.5 * g.P));
      lastDlgKey = g.hudX + '|' + g.dlgY + '|' + g.hudW + '|' + g.dlgH + '|' + g.P;
      msg.style.cssText = 'left:' + g.hudX + 'px;top:' + g.dlgY + 'px;width:' + g.hudW +
        'px;height:' + g.dlgH + 'px;min-height:' + g.dlgH + 'px;right:auto;bottom:auto;transform:none;' +
        'font-size:' + fs + 'px;opacity:0;pointer-events:none;';
      return;
    }
    lastDlgKey = '';
    msg.style.cssText = 'left:50%;right:auto;top:50%;bottom:auto;height:auto;min-height:0;' +
      'transform:translate(-50%, -50%);width:min(620px, calc(100% - 32px));text-align:center;' +
      'background:#0E0B12;border:3px solid #9A7FB0;box-shadow:0 0 0 2px #09060E, inset 0 0 0 2px #2B1F3A;' +
      'padding:20px 24px;color:#F5E9E0;opacity:1;';
  }
  function say(s) {
    S.taunt = s || '';
    if (msg) { placeMsg(false); msg.hidden = false; msg.textContent = s; }
  }

  function blip(lane, mine) {
    try {
      var a = audio(), tt = a.currentTime;
      ensureGain(a);
      var o = a.createOscillator(), g = a.createGain();
      o.type = mine ? 'square' : 'triangle';
      o.frequency.setValueAtTime([220, 294, 370, 440][lane] * (mine ? 2 : 1), tt);
      g.gain.setValueAtTime(mine ? 0.25 : 0.17, tt);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.14);
      o.connect(g); g.connect(masterGain);
      o.start(tt); o.stop(tt + 0.15);
    } catch (e) {}
  }

  /* style: 0 loses (step), 500 clears the song as an overcharge; every mutation goes through here */
  function addStyle(d) {
    S.stylePct = Math.max(0, Math.min(500, S.stylePct + d));
    if (S.stylePct > S.peakStyle) S.peakStyle = S.stylePct;
    if (S.stylePct >= 500) clearSong('overcharge');
  }
  /* TP 0..100. Any earned point re-arms the C strip, even at the cap */
  function awardTp(n) { S.tp = Math.min(100, S.tp + n); S.castArmed = true; }
  /* E calls these once per classified event; the dash and hit i-frames never graze */
  var grazeSeen = new Set(), lureSeen = new Set();
  /* a forced objective is a free pass: nothing earned after it */
  function boxForced() { return !!(soulF && soulF.atk && soulF.atk.obj.forced); }
  function awardGraze(id) {
    if (!running || won || grazeSeen.has(id) || S.soulInv > 0 || (soulF && soulF.dashI > 0) || boxForced()) return false;
    grazeSeen.add(id); awardTp(3);
    return true;
  }
  function awardLure(id) {
    if (!running || won || lureSeen.has(id) || boxForced()) return false;
    lureSeen.add(id); addStyle(8);
    return true;
  }

  function impact(kind, hx?, hy?, haz?) {
    if (kind === 'soul' && haz) {
      strike = {
        haz: { kind: haz.kind, x: haz.x, y: haz.y, spin: haz.spin || 0, broke: false },
        x: hx, y: hy, until: now() + 0.12
      };
    }
    if (kind === 'soul' && NEU.sfx && NEU.sfx.hurt) NEU.sfx.hurt();
    else if (kind === 'pickup' && NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
  }

  /* Getting hit has to read on the bar at a glance: the green you lost is a
     white-hot draining strip that cools down (healthBar), the striker and
     contact star promote for 120 ms, and nothing else moves. */
  function acceptSoulHit(haz?) {
    if (soulF && soulF.atk) soulF.atk.hits++;       /* the objective's 'no hit since release' counter */
    var src = haz && typeof haz.x === 'number' ? haz : undefined;
    S.drainFrom = S.health / HEALTH_MAX;
    addStyle(-12);
    S.drainTo = S.health / HEALTH_MAX;
    S.drainT = performance.now();
    S.mercHit = now();                     /* the player's hurt frame; his recoil is mercRecoil (casts only) */
    var hitInv = NEU.danmaku ? NEU.danmaku.IFRAMES : 1.1;
    S.soulInv = NEU.boss ? NEU.boss.iframes(hitInv) : hitInv;
    var sx = soulF ? soulF.x : 160, sy = soulF ? soulF.y : 160;
    impact('soul', sx, sy, src);
    if (S.fbox && soulF) S.fbox.dmg(soulF.x, soulF.y - 14, '-' + Math.round((S.drainFrom - S.drainTo) * 100));
  }
  function soulHit(haz?) { return acceptSoulHit(haz); }

  /* ── C spell strip (work order D) ─────────────────────────────────────────────────────────
     Equipped damaging spells (beam, nova), resolved once at song start, deduped, Brimstone when none.
     Open = quarter-speed song with the left console panel; the song never waits for it. */
  var castRows = [], castPanel: any = null, CAST_SECS = 1.25;
  function castRow(it) {
    var st = it.stats || {}, nova = it.fx === 'nova';
    return { id: it.id, name: it.name, fx: it.fx, tp: st.tp || 0, style: nova ? 16 : 20, dmg: nova ? (st.n || 16) * (st.dmg || 4) : 70 };
  }
  function resolveRows() {
    var out = [], seen = {}, get = NEU.items && NEU.items.get ? NEU.items.get : function () { return null; };
    ['spell1', 'spell2'].forEach(function (slot) {
      var id = NEU.save && NEU.save.equipped ? NEU.save.equipped(slot) : null, it = id && get(id);
      if (it && it.kind === 'spell' && (it.fx === 'beam' || it.fx === 'nova') && !seen[id]) { seen[id] = 1; out.push(castRow(it)); }
    });
    if (!out.length) out.push(castRow(get('brimstone') || { id: 'brimstone', name: 'Brimstone', fx: 'beam', stats: { tp: 50 } }));
    return out;
  }
  /* a fresh press may open it only in a playable phrase or the live dodge, never in countdown, intro or a held song */
  function castLive(sp) {
    if (!running || won || S.paused || holdReasons.size > 0 || !unlocked || introOn || sp < 0) return false;
    var bp = breakPhase(sp);
    return bp ? bp.name === 'dodge' : true;
  }
  function castSync() {
    if (!castPanel) return;
    var c = S.cast;
    [].forEach.call(castPanel.querySelectorAll('.cast-row'), function (b: any, i) {
      var sel = i === c.sel, dim = S.tp < c.rows[i].tp;
      b.classList.toggle('is-sel', sel); b.classList.toggle('is-dim', dim);
      b.setAttribute('aria-selected', sel ? 'true' : 'false');
    });
  }
  function openCast() {
    var sp = songPos();
    if (S.cast || !S.castArmed || !castLive(sp)) return false;
    var first = -1;
    castRows.forEach(function (r, i) { if (first < 0 && S.tp >= r.tp) first = i; });
    if (first < 0) return false;
    S.cast = { rows: castRows, sel: first, sp0: sp };
    var dock = document.createElement('div'), pan = document.createElement('div');
    dock.className = 'cast-dock'; pan.className = 'console-panel cast-panel';
    pan.setAttribute('role', 'dialog'); pan.setAttribute('aria-label', 'spells');
    castRows.forEach(function (r, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'cast-row'; b.setAttribute('role', 'option');
      b.textContent = r.name + '  ' + r.tp + ' TP';
      b.addEventListener('click', function () { if (S.cast) { S.cast.sel = i; castConfirm(); } });
      pan.appendChild(b);
    });
    var f = document.createElement('p');
    f.className = 'cast-keys'; f.textContent = '↑↓ select · Z cast · C cancel';
    pan.appendChild(f); dock.appendChild(pan); document.body.appendChild(dock);
    castPanel = dock;
    castSync();
    if (NEU.menu && NEU.menu.fit) NEU.menu.fit(wrap);
    setSongRate(0.25);
    return true;
  }
  /* state and DOM only; the caller owns the song rate */
  function dropCast() {
    if (castPanel) { castPanel.remove(); castPanel = null; if (NEU.menu && NEU.menu.unfit) NEU.menu.unfit(); }
    S.cast = null;
  }
  /* rearm: a cancel or timeout waits for the next earned head or graze */
  function closeCast(rearm?) {
    if (!S.cast) return;
    dropCast();
    if (rearm === false) S.castArmed = false;
    setSongRate(rateAt(songPos()));
  }
  function castStep(sp) {
    if (!S.cast) return;
    if (!castLive(sp)) { closeCast(false); return; }
    if (sp - S.cast.sp0 >= CAST_SECS) closeCast(false);
  }
  function castPick(d) {
    var c = S.cast; if (!c) return;
    c.sel = (c.sel + d + c.rows.length) % c.rows.length;
    castSync();
  }
  function castConfirm() {
    var c = S.cast;
    if (!c) return false;
    var row = c.rows[c.sel];
    if (!castLive(songPos()) || !row || S.tp < row.tp) { closeCast(false); return false; }   /* revalidate: never a debit without TP */
    closeCast();
    S.tp -= row.tp;
    var g = geom(), P = g.P, t = now();
    var fx = g.chestX, fy = g.chestY;
    if (S.mode === 'break' && soulF) { fx = g.boxX + soulF.x * g.boxScale; fy = g.boxY + soulF.y * g.boxScale; }
    var sh = merchShoulder(g), sx = sh.x, sy = sh.y;           /* his shoulder, wherever he stands */
    S.mercRecoil = t;
    S.beam = { x0: fx, y0: fy, x1: sx, y1: sy, at: t, until: t + 0.45, fx: row.fx };
    S.dmgPop = { text: row.dmg + ' DMG', at: t, x: sx, y: sy };
    var d = document.createElement('div');
    d.className = 'cast-dmg'; d.textContent = row.dmg + ' DMG';
    d.style.cssText = 'left:' + Math.round(sx + 8 * P) + 'px;top:' + Math.round(sy - 14 * P) + 'px;font-size:' + Math.max(18, 6 * P) + 'px';
    wrap.appendChild(d);
    setTimeout(function () { d.remove(); }, 900);
    if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
    addStyle(row.style * styleK);
    return true;
  }
  /* keys while the strip is up: arrows choose, Z/Enter cast, C cancels.
     Tab does nothing (objectives only, and shut under this fight). */
  function castKey(e) {
    var k = e.key;
    if (k === 'Tab') { e.preventDefault(); return true; }
    if (k === 'ArrowDown' || k === 'ArrowRight') { e.preventDefault(); if (!e.repeat) castPick(1); return true; }
    if (k === 'ArrowUp' || k === 'ArrowLeft') { e.preventDefault(); if (!e.repeat) castPick(-1); return true; }
    if (k === 'Enter' || k === 'z' || k === 'Z') { e.preventDefault(); if (!e.repeat) castConfirm(); return true; }
    if (k === 'c' || k === 'C') { e.preventDefault(); if (!e.repeat) closeCast(false); return true; }
    return false;
  }

  /* FNF's completion rank: (sick + good - misses) / judged */
  function rankOf() {
    if (!S.judged) return '';
    var c = (S.sick + S.good - S.misses) / S.judged;
    if (c >= 1) return S.sick === S.judged ? 'PERFECT!' : 'PERFECT';
    if (c >= 0.9) return 'EXCELLENT';
    if (c >= 0.8) return 'GREAT';
    if (c >= 0.6) return 'GOOD';
    return 'KEEP GOING';
  }
  /* r: 0 sick, 1 good, 2 bad, 3 off, 4 miss. ms: |timing error|; errMs: signed (negative = EARLY). */
  function judge(r, m, free?, errMs?) {
    /* PBOT1 score curve: flat 500 inside 5 ms, then a sigmoid that floors at 9 */
    var curve = m < 5 ? 500 : Math.floor(500 * (1 - 1 / (1 + Math.exp(-0.08 * (m - 54.99)))) + 9);
    S.score += r === 4 ? -100 : curve;
    if (TP_GAIN[r]) awardTp(TP_GAIN[r]);
    S.combo = BREAK[r] ? 0 : S.combo + 1;
    S.judgement = NAMES[r]; S.lastErrMs = (errMs === null || errMs === undefined) ? null : Math.round(errMs);
    S.lastJudgeR = r;
    judgedT = now();
    S.judged++; S.weight += ACC[r]; S.acc = S.weight / S.judged;
    if (r === 0) S.sick++; else if (r === 1) S.good++;
    /* only a note that went by counts toward the five-in-a-row; a stray tap or a bomb neither adds nor clears */
    if (r === 4) { S.misses++; if (!free) S.consecMiss++; } else S.consecMiss = 0;
    S.glare = S.consecMiss >= 3;           /* the merchant stops smiling */
    /* Replace active popup cleanly above the strumline so judgements never pile over receptors. */
    var g = geom();
    pops.length = 0;
    var ptxt = NAMES[r];
    if (errMs !== null && errMs !== undefined && r !== 4) {
      var em = Math.round(errMs);
      ptxt += (em < 0 ? ' EARLY -' : ' LATE +') + Math.abs(em) + 'ms';
    }
    pops.push({
      text: ptxt, x: g.popX, y: g.popY, t: judgedT, col: POPCOL[r],
      size: Math.max(24, 9 * g.P), r: r, combo: S.combo, missStreak: S.consecMiss,
      err: (errMs === null || errMs === undefined) ? null : Math.round(errMs)
    });
    if (!(free && r === 4 && m === 0)) addStyle(STYLE[r] * styleK);   /* empty-lane taps are free; last: overcharge is terminal only after bookkeeping */
  }

  /* Hold gains for the stretch since the last tick, in calibrated song time, while key is down. */
  function tick(jsp) {
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n.mine || !n.hit || n.done || !(keys[LANES[n.lane]] || botplay())) continue;
      var d = Math.min(jsp, n.end) - Math.max(lastJudgeSp, n.t);
      if (d > 0) {
        /* +1 style per fully held beat, at most +2 a note; no TP from a hold */
        n.hb = (n.hb || 0) + d / blOf(n.t);
        var pay = Math.min(2, Math.floor(n.hb)) - (n.paid || 0);
        if (pay > 0) { n.paid = (n.paid || 0) + pay; addStyle(pay * styleK); }
        S.score += 250 * d;
      }
    }
    lastJudgeSp = jsp;
    lastSp = jsp + offset();
  }

  function applyKind(n, sp) {
    if (n.kind === 'coin') S.score += 200;
    else if (n.kind === 'potion') addStyle(6 * styleK);
    else if (n.kind === 'axe') { S.blockLane = n.lane; S.blockUntil = sp + 2 * blOf(sp); }
    else if (n.kind === 'mushroom') { S.sway = still() ? 0 : 12; S.swayUntil = sp + 2; }
    else if (n.kind === 'recall') { S.consecMiss = 0; addStyle(3 * styleK); }   /* the potion calls you back: the streak and some health */
    if (n.kind) impact('pickup');
  }
  /* mushroom notes fall from the top; every other note rises from the bottom */
  function dirOf(n) { return n.kind === 'mushroom' ? -1 : 1; }
  function press(lane, ev?) {
    if (!running || S.paused || holdReasons.size > 0 || !unlocked || botplay()) return;   /* Bot's notes are played by step(), never by keys */
    var perf = ev && typeof ev.timeStamp === 'number' ? ev.timeStamp : undefined;
    var jsp = judgePos(perf), sp = jsp + offset();
    if (breakPhase(sp) || (introOn && sp < -4 * beatLen(sp))) return;      /* the mic intro has nothing to hit */
    if (lane === S.blockLane && sp < S.blockUntil) return;
    tick(jsp);
    hitLane(lane, jsp, sp, perf);
  }
  /* The one judge path: the nearest live note of this lane inside the tier's window at calibrated song time jsp. */
  function hitLane(lane, jsp, sp, perf?) {
    var ws = winScale(), win = WINDOW_MS * ws;
    var best = null, bm = win + 1;
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n.mine || n.hit || n.done || n.lane !== lane) continue;
      var m = wallMs(n.t, jsp);
      if (m <= win && m < bm) { bm = m; best = n; }
    }
    if (!best) {
      /* A release during pause clears the physical key. A hold can be picked up on resume. */
      if (notes.some(function (n) { return n.mine && n.lane === lane && n.hit && !n.done && jsp < n.end; })) return;
      judge(4, 0, true); return;
    }
    best.hit = true;
    confirmAt[1][lane] = singAt[1] = now(perf); singLane[1] = lane;
    var sm = ms(ctxOfSong(jsp) - ctxOfSong(best.t));
    if (best.kind === 'bomb') {
      best.done = true;
      judge(4, bm, true, sm);
      return;
    }
    if (best.end === best.t) best.done = true;
    judge(bm <= EDGE[0] * ws ? 0 : bm <= EDGE[1] * ws ? 1 : bm <= EDGE[2] * ws ? 2 : 3, bm, undefined, sm);
    if (best.kind) applyKind(best, sp);
    blip(lane, true);
  }
  /* Bot: every live note of yours is struck at exactly n.t (a SICK), bombs are left alone, holds are carried to n.end by step(). */
  function botHits(jsp, ts) {
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n.mine || n.hit || n.done || n.kind === 'bomb' || jsp < n.t) continue;
      hitLane(n.lane, n.t, n.t + offset(), ts);
    }
  }

  /* Key up: a hold released early loses 125 per second still owed past 160 ms. */
  function release(lane, ev?) {
    if (!running || S.paused || holdReasons.size > 0 || botplay()) return;
    var perf = ev && typeof ev.timeStamp === 'number' ? ev.timeStamp : undefined;
    var jsp = judgePos(perf);
    tick(jsp);
    notes.forEach(function (n) {
      if (!n.mine || n.lane !== lane || !n.hit || n.done) return;
      n.done = true;
      var rem = n.end - jsp;
      if (rem > 0 && wallMs(n.end, jsp) / 1000 > DROP_AFTER * winScale()) S.score -= 125 * rem;
    });
  }

  /* the one rAF handle: a second open() replaces the loop instead of
     doubling it, and close() cancels it */
  function loop() {
    if (raf && window.cancelAnimationFrame) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(step);
  }
  var idleDrawKey = '';
  function step(ts) {
    if (!running) return;
    if (!NEU.kernel) requestAnimationFrame(step);
    if (NEU.perf && !NEU.perf.paced(ts)) return;
    syncMute();
    var jHeld = !!(NEU.juice && NEU.juice.held && NEU.juice.held());
    if (jHeld && !holdReasons.has('leave')) addHold('leave');
    else if (!jHeld && holdReasons.has('leave')) {
      holdReasons.delete('leave');
      if (holdReasons.size === 0 && !S.paused) resumeFromHold();
    }
    if (S.paused || holdReasons.size > 0 || !unlocked) {
      /* a pause, blur or settings hold drops the strip free; only the hit-stop hold keeps it */
      if (S.cast && (S.paused || holdReasons.size > (holdReasons.has('leave') ? 1 : 0))) closeCast(false);
      /* the held frame does not change: redraw once, not 60 times a second */
      var spHold = songPos(ts), idleKey = spHold + '|' + holdReasons.size + '|' + (S.paused ? 1 : 0);
      if (idleKey !== idleDrawKey) { idleDrawKey = idleKey; draw(spHold, ts); }
      return;
    }
    idleDrawKey = '';
    var sp = songPos(ts), jsp = judgePos(ts);
    castStep(sp);
    if (!S.cast && (practiceRate !== 1 || tierIndex() <= 1)) setSongRate(rateAt(sp));
    S.countdown = countLabel(sp);
    S.section = sectionOf(sp);
    if (introOn) {
      if (sp < -4 * beatLen(sp)) {       /* the intro: mics, explosion, disco sphere */
        S.mode = 'intro'; S.brk = '';
        S.introT = sp + 4 * beatLen(sp) + INTRO;
        fxSync('intro', sp, S.introT);
        draw(sp, ts);
        return;
      }
      introOn = false;
    }
    sp = loopBack(sp);
    var bp = breakPhase(sp);
    if (msg && msg.style.visibility !== (bp ? 'hidden' : '')) msg.style.visibility = bp ? 'hidden' : '';
    if (bp) {
      runBreak(sp, bp);
      if (won) return;   /* win() already drew the clear screen */
      if (S.stylePct <= 0) { lose(); return; }
      draw(sp, ts);
      return;
    }
    S.mode = 'chart'; S.brk = ''; S.brkI = -1;
    fxSync('chart', sp, 0);
    S.arrowA = 1; S.la = [1, 1, 1, 1]; S.lf = [0, 0, 0, 0]; S.boxA = 0; S.fbox = null;
    S.hazards = []; S.telegraphs = []; pendingWave = null; soulF = null; S.soulInv = 0; S.wind = 0;
    S.breakView = null; hazBreak = -1; lastBrk = 0; lastObj = null;

    var ph = ms(sp - 4 * beatLen(sp)) >= 0 ? 1 : 0;
    if (ph !== phase) { phase = ph; say(TAUNT[round][ph] || 'go.'); if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('fight', 'rhythm phase ' + ph + ' round ' + round); }
    if (botplay()) botHits(jsp, ts);
    tick(jsp);

    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n.done) continue;
      if (!n.mine) {
        if (sp >= n.t) {
          n.hit = n.done = true; blip(n.lane, false);
          confirmAt[0][n.lane] = singAt[0] = now(ts); singLane[0] = n.lane;
        }
      } else if (!n.hit && jsp > n.t && wallMs(jsp, n.t) > windowMs()) {
        n.done = true;
        if (n.kind === 'bomb') S.score += 50;
        else judge(4, 0);
      } else if (n.hit && jsp >= n.end) {
        n.done = true;
      }
    }

    if (S.stylePct <= 0) { lose(); return; }
    if (sp >= SONG && notes.every(function (n) { return n.done; })) { clearSong('natural'); return; }
    draw(sp, ts);
  }
  /* Song says which window it is in and how long it has run; the animator
     catches up to that on entry, then follows songPos deltas (a hit-stop or a
     hidden frame only makes the next step bigger, capped). Returns true on entry. */
  function fxSync(name, sp, since) {
    var d = lastFx === null ? 0 : sp - lastFx, enter = S.fx.state !== name;
    lastFx = sp;
    if (!(d > 0)) d = 0;
    if (d > 0.25) d = 0.25;
    if (enter) { S.fx.set(name); d = since > 0 ? since : 0; }
    S.fx.step(d);
    return enter;
  }
  /* the fightbox counts 60 Hz ticks; run the whole ones that dt owes it */
  function fbTicks(dt) {
    var f = S.fbox, n = 0;
    if (!f) return;
    tAcc += dt;
    while (tAcc >= 1 / 60 && n++ < 8) { tAcc -= 1 / 60; f.step(null); }
    if (tAcc >= 1 / 60) tAcc = 0;
    f.rebuild();
  }
  /* any confirm or cancel key (keys.js has already routed rebinds) or Escape
     ends the intro: the clock moves up to the countdown, so no timing changes
     after it and the bars ease out through the animator, not a cut */
  function skipIntro() {
    var sp = songPos(), lead = -4 * beatLen();
    if (!introOn || S.paused || holdReasons.size > 0 || sp >= lead) return false;
    introOn = false;
    heldSp = lead; lastSp = lead; lastJudgeSp = lead - offset();
    songRate = rateAt(lead);
    if (unlocked) startScore(lead, 0); else setAnchor(now(), lead, songRate);
    return true;
  }
  function easeU(u) {
    if (u < 0) u = 0;
    if (u > 1) u = 1;
    if (still()) return 1;
    if (NEU.juice && NEU.juice.outCubic) return NEU.juice.outCubic(u);
    return u;
  }
  /* ── WO-E · Merchant actions ───────────────────────────────────────────────
     One recipe per box (BOXES[i].recipe) schedules committed attack records:
       { id, kind, recipe, origin:{x,y}, target:{x,y}, tellAt, releaseAt, endsAt, rewarded, state, ... }
     Times are ABSOLUTE song seconds, positions 320-unit arena coordinates (the rim lies at -16 / 336).
     Throws (coin, bottle, ring, wall): releaseAt sits on the authored beat, tellAt = releaseAt - tell.
     Hook / dash: tellAt (dash: markAt) sits on the authored beat, later ones wait for the previous endsAt.
     coin   : one coin (two on Hard+) thrown from his hand on beats 2/6/10/13, aim locked at tellAt
     bottle : arcing bottle from alternating sides, same beats
     hook   : tip flies 0.30 s along the locked line; a hit tethers the soul 1.5 s (damped pull), no damage
     corner : mark far corner, he sprints in, freezes a straight aim through the soul, dashes 0.48 s
     ring/wall : marked-origin axe ring, two-slot wall that moves two lanes at a time
     S.breakView is valid only while S.mode === 'break' (see publishView). */
  var ARENA_SIZE = 320;
  var ARENA_BOX = { AX: 0, AY: 0, AW: ARENA_SIZE, AH: ARENA_SIZE };
  var WALL_SLOTS = 12;
  var WALL_GAPS = [0.2, 0.42, 0.7, 0.95, 0.7, 0.45, 0.2, 0.0, 0.24, 0.5, 0.28, 0.05];
  var BOTTLE_FLOOR = 292;
  var HAZARD_RADIUS = { coin: 12, axe: 12, bottle: 10, wisp: 9 };
  function hitRadius(h) { return HAZARD_RADIUS[h.kind]; }
  function wallSlots(_g?) { return WALL_SLOTS; }
  var RIM = 16, TIP_T = 0.30, TIP_R = 10, HOOK_T = 1.5, HOOK_BOTTLE = 0.65, RETRACT_T = 0.25;
  var DASH_APPROACH = 0.35, DASH_T = 0.48, DASH_REC = 0.55, DASH_R = 16, LURE_R = 42, ROPE_SLACK = 72;
  var TELL: any = { coin: [0.45, 0.35], bottle: [0.5, 0.35], ring: [0.5, 0.35], wall: [0.65, 0.35], hook: [0.7, 0.55], dash: [0.75, 0.6] };
  var PATOF: any = { coin: 0, bottle: 1, ring: 2, wall: 3 };
  var BEATS: any = { coin: [2, 6, 10, 13], bottle: [2, 6, 10, 13], ring: [2, 6, 10, 13], wall: [2, 8],
                     hook: [2, 6, 10], corner: [2, 9], 'corner-alt': [2, 8] };
  /* The objective: a box stays open (the song loops 8 beats back) until the soul has done what the recipe asks.
     need is per tier [bot, easy, medium, hard, vhard, ultrakill, finalbreath]; Bot counts every resolved attack. */
  var OBJ: any = {
    coin:   { label: 'DODGE VOLLEYS', need: [2, 3, 4, 5, 6, 7, 8] },
    bottle: { label: 'DODGE VOLLEYS', need: [2, 3, 4, 5, 6, 7, 8] },
    ring:   { label: 'DODGE VOLLEYS', need: [2, 3, 4, 5, 6, 7, 8] },
    wall:   { label: 'SLIP WALLS', need: [1, 2, 2, 3, 3, 4, 4] },
    hook:   { label: 'DODGE HOOKS', need: [3, 4, 5, 5, 6, 7, 8] },
    corner: { label: 'LURE HIM INTO THE CORNER', need: [1, 1, 1, 2, 2, 2, 3] }
  };
  OBJ['corner-alt'] = OBJ.corner;
  var MAX_LOOPS = 6, LOOP_BEATS = 8, LOOP_AT = 14;
  /* once the authored beats run out the recipe repeats on a grid: (first beat, period) and the least gap after the last */
  var GRID: any = { coin: [2, 4], bottle: [2, 4], ring: [2, 4], wall: [2, 8], hook: [2, 4], dash: [2, 8] };
  var MING: any = { coin: 2, bottle: 2, ring: 2, wall: 4, hook: 3, dash: 6 };
  var FORCED_LINE = "fine. i'll let that one go. don't get used to it.";
  var HAND_Y = [70, 250, 130, 200];
  /* tell = authored base scaled by the tier's 'tele' factor, never under the kind's floor */
  function tellOf(kind) { var t = TELL[kind]; return Math.max(t[1], t[0] * (NEU.boss ? NEU.boss.mul('tele') : 1)); }
  function clampN(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  /* x of a lobbed bottle thrown from x0 so that it is at row y with x equal tx (descending root) */
  function lobVx(x0, y0, vy, sy, tx) {
    var D = vy * vy - 560 * (y0 - sy), t = D > 0 ? (-vy + Math.sqrt(D)) / 280 : -vy / 280;
    return Math.max(-280, Math.min(280, (tx - x0) / Math.max(0.3, t)));
  }
  /* Hooks into the style/TP owner (WO-D, near judge): graze award, accepted soul contact, lure style. */
  var HOOKS = { awardGraze: awardGraze, acceptSoulHit: acceptSoulHit, awardLure: awardLure };

  /* planWave: the committed objects of one throw. o = { tell, hand:{x,y}, id, gap } */
  function planWave(pat, n, so, tb, o?) {
    var side = n & 1, out = [], tele = [], k, a, T = (o && o.tell) || WIND_UP;
    var sx = Math.max(24, Math.min(ARENA_SIZE - 24, so ? so.x : ARENA_SIZE / 2));
    var sy = Math.max(24, Math.min(ARENA_SIZE - 24, so ? so.y : ARENA_SIZE / 2));
    if (pat === 0) {
      var hd = (o && o.hand) || { x: side ? ARENA_SIZE + RIM : -RIM, y: HAND_Y[n & 3] };
      for (k = 0; k < (tierIndex() >= 3 ? 2 : 1); k++) {
        var cx = sx + (k ? (sx < 160 ? 70 : -70) : 0), cy = sy + (k ? (sy < 160 ? 70 : -70) : 0);
        a = Math.atan2(cy - hd.y, cx - hd.x);
        out.push({ kind: 'coin', x: hd.x, y: hd.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, grav: false, broke: false });
        tele.push({ kind: 'aim', x0: hd.x, y0: hd.y, x1: cx, y1: cy, col: '#FFE35A', born: tb || 0, ttl: T + 0.28 });
      }
    } else if (pat === 1) {
      var syT = Math.max(80, Math.min(268, sy));
      for (k = 0; k < (tierIndex() >= 2 ? 2 : 1); k++) {
        var from = (k === 0 && o && o.hand) ? (o.hand.x > 160 ? 1 : 0) : (n + k) & 1;
        var x0 = from ? ARENA_SIZE + RIM : -RIM, y0 = 144, vy0 = -210 - k * 35;
        var tx = k ? Math.max(32, Math.min(ARENA_SIZE - 32, sx + (sx < 160 ? 96 : -96))) : sx;
        var lvx = lobVx(x0, y0, vy0, syT, tx);
        out.push({ kind: 'bottle', x: x0, y: y0, vx: lvx, vy: vy0, grav: true, broke: false, age: 0 });
        tele.push({ kind: 'lob', side: from, y: y0, x0: x0, y0: y0, vx: lvx, vy: vy0, tx: tx, ty: syT, col: '#4AC2E0', born: tb || 0, ttl: T + 0.34 });
      }
    } else if (pat === 2) {
      var ph = n * 2.1;
      var ox = Math.max(42, Math.min(ARENA_SIZE - 42, sx + Math.cos(ph) * 108));
      var oy = Math.max(42, Math.min(ARENA_SIZE - 42, sy + Math.sin(ph) * 108));
      if (Math.hypot(ox - sx, oy - sy) < 84) {
        ox = sx < 160 ? 256 : 64;
        oy = sy < 160 ? 256 : 64;
      }
      var aim = Math.atan2(sy - oy, sx - ox);
      var ringTl: any = { kind: 'ring', x: ox, y: oy, aim: aim, col: '#C24AE0', born: tb || 0, ttl: T + 0.18 };
      for (k = 0; k < 8; k++) {
        a = aim + (k - 1) * Math.PI / 4;
        var sp2 = k & 1 ? 145 : 95;
        out.push({ kind: 'axe', x: ox, y: oy, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, grav: false, broke: false, spin: 0 });
      }
      if (n % 4 === 3) {
        var wvx = Math.cos(aim + 1.9) * 42, wvy = Math.sin(aim + 1.9) * 42 + 20;
        out.push({ kind: 'wisp', x: ox, y: oy, vx: wvx, vy: wvy, grav: false, broke: false, age: 0, spin: 0 });
        ringTl.wispAngle = Math.atan2(wvy, wvx);
      }
      tele.push(ringTl);
    } else {
      var ns = WALL_SLOTS, sh = ARENA_SIZE / ns, gap = o && o.gap !== undefined ? o.gap : Math.round(WALL_GAPS[n % WALL_GAPS.length] * (ns - 2)), v2 = ARENA_SIZE / 2.9;
      tele.push({ kind: 'wall', side: side, gap: gap, ns: ns, sh: sh, col: '#FFD34E', born: tb || 0, ttl: T + 0.38 });
      for (k = 0; k < ns; k++) {
        if (k === gap || k === gap + 1) continue;
        out.push({ kind: 'coin', x: side ? ARENA_SIZE + RIM : -RIM, y: sh * (k + 0.5), vx: side ? -v2 : v2, vy: 0, grav: false, broke: false });
      }
    }
    for (k = 0; k < out.length; k++) { out[k].wave = n; out[k].entered = false; if (o && o.id) out[k].id = o.id + ':' + k; }
    return { i: pat, n: n, hazards: out, telegraphs: tele };
  }
  function spawnAt(pat, n, _g, so) { return planWave(pat, n, so, 0).hazards; }

  /* rim path: the Merchant walks the perimeter, never across the box */
  function rimS(x, y) {
    var W = ARENA_SIZE + 2 * RIM, dT = Math.abs(y + RIM), dB = Math.abs(y - ARENA_SIZE - RIM), dL = Math.abs(x + RIM), dR = Math.abs(x - ARENA_SIZE - RIM);
    var m = Math.min(dT, dB, dL, dR);
    if (m === dT) return clampN((x + RIM) / W, 0, 1);
    if (m === dR) return 1 + clampN((y + RIM) / W, 0, 1);
    if (m === dB) return 3 - clampN((x + RIM) / W, 0, 1);
    return 4 - clampN((y + RIM) / W, 0, 1);
  }
  function rimPt(s) {
    var W = ARENA_SIZE + 2 * RIM, q = ((s % 4) + 4) % 4, u = q % 1, e = q | 0;
    if (e === 0) return { x: u * W - RIM, y: -RIM };
    if (e === 1) return { x: ARENA_SIZE + RIM, y: u * W - RIM };
    if (e === 2) return { x: ARENA_SIZE + RIM - u * W, y: ARENA_SIZE + RIM };
    return { x: -RIM, y: ARENA_SIZE + RIM - u * W };
  }
  function rimLerp(p, q, u) {
    var s0 = rimS(p.x, p.y), d = rimS(q.x, q.y) - s0;
    d = ((d + 6) % 4) - 2;
    return u >= 1 ? { x: q.x, y: q.y } : rimPt(s0 + d * u);
  }
  /* first arena-edge crossing of the ray from (px,py) along (dx,dy) */
  function rayExit(px, py, dx, dy) {
    var t = 1e9;
    if (dx > 1e-9) t = Math.min(t, (ARENA_SIZE - px) / dx); else if (dx < -1e-9) t = Math.min(t, -px / dx);
    if (dy > 1e-9) t = Math.min(t, (ARENA_SIZE - py) / dy); else if (dy < -1e-9) t = Math.min(t, -py / dy);
    return { x: px + dx * t, y: py + dy * t };
  }
  /* distance from point (px,py) to segment a-b */
  function segDist(ax, ay, bx, by, px, py) {
    var vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy, t = l2 > 1e-9 ? clampN(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1) : 0;
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }
  function mkRec(a, kind, org, tgt, tellAt, releaseAt, endsAt) {
    var r: any = { id: 's' + round + 'b' + a.box + 'a' + a.recs.length, kind: kind, recipe: a.recipe, box: a.box,
                   origin: { x: org.x, y: org.y }, target: { x: tgt.x, y: tgt.y },
                   tellAt: tellAt, releaseAt: releaseAt, endsAt: endsAt, rewarded: false, state: 'tell' };
    a.recs.push(r);
    return r;
  }
  function glideTo(a, to, sp, dur) {
    a.mFrom = { x: a.merch.x, y: a.merch.y }; a.mTo = rimPt(rimS(to.x, to.y)); a.mT0 = sp; a.mDur = Math.max(0.05, dur);
  }
  function tipT() { return TIP_T / (NEU.boss ? NEU.boss.mul('bulletSpeed') : 1); }
  function dashT() { return DASH_T / (NEU.boss ? NEU.boss.mul('bulletSpeed') : 1); }
  function boxAtk(i) {
    var a = soulF.atk;
    if (a && a.box === i && a.song === round && a.attempt === attempt) return a;
    var b0 = BREAK_AT[i], r = (BOXES[i] && BOXES[i].recipe) || 'coin', gm = NEU.boss ? NEU.boss.mul('gap') : 1, od = OBJ[r] || OBJ.coin;
    /* every time in here is on dsp, the soul clock: song position plus the loops' offset, so it never steps back */
    a = soulF.atk = { box: i, song: round, attempt: attempt, recipe: r, b0: b0, end: Infinity, beat: DODGE / 15, thr: [], seq: [], qi: 0, cur: null,
                      free: b0, recs: [], tether: null, merch: { x: lastMerch.x, y: lastMerch.y }, mFrom: null, mTo: null, mT0: 0, mDur: 0.3, nWall: 0, lastGap: 0, nB: 0,
                      loopOff: 0, loops: 0, hits: 0, lastAt: b0,
                      obj: { recipe: r, label: od.label, need: od.need[tierIndex()], got: 0, done: false, forced: false, loops: 0 } };
    var bt = BEATS[r] || BEATS.coin, k, at;
    for (k = 0; k < bt.length; k++) {
      at = b0 + (2 + (bt[k] - 2) * gm) * a.beat;
      if (PATOF[r] !== undefined) a.thr.push({ kind: r, rel: at, st: 0, n: k }); else a.seq.push({ kind: r === 'hook' ? 'hook' : 'dash', at: at });
      a.lastAt = Math.max(a.lastAt, at);
    }
    return a;
  }
  /* the objective moved: count it, and the moment it is met nothing new is scheduled and the box closes on its own bar line */
  function objCount(a) {
    var o = a.obj;
    if (o.done) return;
    if (++o.got >= o.need) objEnd(a, false);
  }
  function objEnd(a, forced) {
    var o = a.obj, k;
    o.done = true; o.forced = forced; o.loops = a.loops;
    a.end = a.b0 + DODGE + a.loopOff;
    for (k = 0; k < a.thr.length; k++) if (a.thr[k].st === 0) a.thr[k].st = 3;
    a.qi = a.seq.length;
    if (forced) say(FORCED_LINE); else impact('pickup');
  }
  /* unmet: keep the same recipe coming on its grid, gaps scaled by the tier and never under MING */
  function topUp(a, dsp) {
    var r = a.recipe, kd = PATOF[r] !== undefined ? r : r === 'hook' ? 'hook' : 'dash', G = GRID[kd], k, nb;
    if (a.obj.done) return;
    if (PATOF[r] !== undefined) { for (k = 0; k < a.thr.length; k++) if (a.thr[k].st === 0) return; }
    else if (a.qi < a.seq.length) return;
    nb = Math.max(MING[kd], Math.round(G[1] * (NEU.boss ? NEU.boss.mul('gap') : 1))) * a.beat;
    nb = Math.max(a.lastAt + nb, dsp + (PATOF[r] !== undefined ? tellOf(kd) + 0.1 : 0.1), a.b0 + G[0] * a.beat);
    nb = a.b0 + Math.ceil((nb - a.b0) / a.beat - 1e-6) * a.beat;
    a.lastAt = nb;
    if (PATOF[r] !== undefined) a.thr.push({ kind: r, rel: nb, st: 0, n: a.thr.length }); else a.seq.push({ kind: kd, at: nb });
  }
  /* a released wave counts once every hazard of it is gone and nothing hit the soul since; Bot counts every one that resolves */
  function objWaves(a, dsp) {
    var k, j, t, gone;
    for (k = 0; k < a.thr.length; k++) {
      t = a.thr[k];
      if (t.st !== 2 || t.res || t.hook || t.kind !== a.recipe) continue;
      gone = dsp - t.rel > 14;
      if (!gone) { gone = true; for (j = 0; j < t.wave.hazards.length; j++) if (S.hazards.indexOf(t.wave.hazards[j]) >= 0) { gone = false; break; } }
      if (!gone) continue;
      t.res = true;
      if (botplay() || a.hits === t.hits0) objCount(a);
    }
  }
  /* the song loops back 8 beats while the objective is open; returns the song position to carry on with */
  function loopBack(sp) {
    var a = soulF && soulF.atk, lb, from = sp;
    if (!a || a.song !== round || a.attempt !== attempt || a.obj.done) return sp;
    lb = a.b0 + LOOP_AT * a.beat;
    while (sp >= lb) {
      if (a.loops >= MAX_LOOPS) { objEnd(a, true); break; }
      sp -= LOOP_BEATS * a.beat; a.loopOff += LOOP_BEATS * a.beat; a.loops++; a.obj.loops = a.loops;
      if (S.cast) S.cast.sp0 -= LOOP_BEATS * a.beat;
    }
    if (sp < from) {
      startScore(sp, 0);
      heldSp = sp; lastSp = sp; lastJudgeSp = sp - offset();
    }
    return sp;
  }
  /* commit and release every throw whose time has come; a stall drops a threat, never catches it up */
  function stepThrows(a, sp) {
    var k, t, tell, w, hd, so = soulF;
    for (k = 0; k < a.thr.length; k++) {
      t = a.thr[k];
      if (t.st === 0) {
        tell = tellOf(t.kind);
        if (sp < t.rel - tell) continue;
        if (sp > t.rel - tell + 0.1 || t.rel + 0.35 > a.end) { t.st = 3; continue; }
        var n = t.n, pat = PATOF[t.kind], o: any = { tell: tell, id: null };
        if (pat === 0) o.hand = { x: (n & 1) ? ARENA_SIZE + RIM : -RIM, y: HAND_Y[n & 3] };
        if (pat === 1) o.hand = { x: (n & 1) ? ARENA_SIZE + RIM : -RIM, y: 144 };
        if (t.hook) o.hand = { x: t.hookX, y: t.hookY };
        if (pat === 3) {
          var ss = (so ? so.y : 160) / (ARENA_SIZE / WALL_SLOTS), gp = clampN(Math.round(ss - 1), 0, WALL_SLOTS - 2), c1 = a.lastGap + 2, c2 = a.lastGap - 2;
          if (a.nWall > 0) gp = c1 > WALL_SLOTS - 2 || (c2 >= 0 && Math.abs(c2 + 1 - ss) > Math.abs(c1 + 1 - ss)) ? c2 : c1;
          gp = clampN(gp, 0, WALL_SLOTS - 2); o.gap = gp; a.lastGap = gp; a.nWall++;
        }
        var rec = mkRec(a, t.kind, { x: 0, y: 0 }, { x: 0, y: 0 }, t.rel - tell, t.rel, t.rel + 0.25);
        o.id = rec.id;
        w = planWave(pat, n, so, t.rel - tell - a.b0, o);
        hd = o.hand || (w.hazards[0] ? { x: w.hazards[0].x, y: w.hazards[0].y } : { x: -RIM, y: 160 });
        rec.origin = { x: hd.x, y: hd.y };
        rec.target = { x: clampN(so ? so.x : 160, 24, 296), y: clampN(so ? so.y : 160, 24, 296) };
        t.rec = rec; t.wave = w; t.st = 1;
        S.telegraphs = (S.telegraphs || []).concat(w.telegraphs);
        glideTo(a, hd, sp, Math.min(0.35, tell * 0.7));
      }
      if (t.st === 1 && sp >= t.rel) {
        t.st = 2; t.hits0 = a.hits; S.wind = 0; S.windN++; S.spawnN++;
        releaseAt = now();
        if (t.kind === 'ring' && t.wave.telegraphs[0]) releaseAimAngle = Math.atan2(t.wave.telegraphs[0].y - 160, t.wave.telegraphs[0].x + 80);
        S.hazards = S.hazards.concat(t.wave.hazards);
        t.rec.state = 'released';
      }
    }
  }
  /* hook and dash run one at a time; the next waits for the last one's endsAt */
  function stepSeq(a, sp) {
    var it = a.seq[a.qi], so = soulF, r, org, tg, tell, need, dx, dy, side, T, M;
    if (a.cur || !it) return;
    var start = Math.max(it.at, a.free);
    if (sp < start) return;
    tell = tellOf(it.kind);
    need = start + (it.kind === 'dash' ? DASH_APPROACH + tell + dashT() + DASH_REC : tell + tipT() + RETRACT_T);
    if (sp > start + 0.1 || need > a.end - 0.05) { a.qi++; return; }
    if (it.kind === 'hook') {
      side = a.qi & 1;
      org = { x: side ? ARENA_SIZE + RIM : -RIM, y: clampN(so.y + (side ? -70 : 70), 30, 290) };
      dx = so.x - org.x; dy = so.y - org.y; T = Math.hypot(dx, dy) || 1;
      tg = rayExit(so.x, so.y, dx / T, dy / T);
      r = mkRec(a, 'hook', org, tg, start, start + tell, start + tell + tipT() + RETRACT_T);
      glideTo(a, org, sp, Math.min(0.35, tell * 0.7));
    } else {
      T = (a.recipe === 'corner-alt' ? [{ x: 320, y: 0 }, { x: 0, y: 320 }] : [{ x: 320, y: 320 }, { x: 0, y: 0 }])[a.qi & 1];
      M = { x: T.x ? 70 : 250, y: T.y ? -RIM : ARENA_SIZE + RIM };
      r = mkRec(a, 'dash', M, M, start + DASH_APPROACH, start + DASH_APPROACH + tell, start + DASH_APPROACH + tell + dashT() + DASH_REC);
      r.markAt = start; r.corner = { x: T.x, y: T.y }; r.locked = false; r.hit = false; r.stumbled = false; r.state = 'approach';
      glideTo(a, M, sp, DASH_APPROACH);
    }
    a.cur = r; a.qi++; r.u = 0;
  }
  /* hook tip, tether expiry, dash sweep: everything that needs the soul AFTER it moved */
  function simAttacks(a, sp, playerR) {
    var r = a.cur, so = soulF, pu, u, dx, dy;
    if (!r) return;
    if (r.kind === 'hook') {
      if (r.state === 'tell' && sp >= r.releaseAt) { r.state = 'tip'; r.tip = { x: r.origin.x, y: r.origin.y }; }
      if (r.state === 'tip') {
        u = clampN((sp - r.releaseAt) / tipT(), 0, 1);
        var nx = r.origin.x + (r.target.x - r.origin.x) * u, ny = r.origin.y + (r.target.y - r.origin.y) * u;
        if (so.dashI <= 0 && segDist(r.tip.x, r.tip.y, nx, ny, so.x, so.y) < TIP_R + playerR) {
          r.state = 'attached'; r.att = true; r.hitAt = sp; r.endsAt = sp + HOOK_T; r.tip = { x: nx, y: ny };
          a.tether = { ax: r.origin.x, ay: r.origin.y, until: r.endsAt, v: 0, id: r.id };
          a.thr.push({ kind: 'bottle', rel: sp + Math.max(HOOK_BOTTLE, tellOf('bottle') + 0.05), st: 0, n: a.nB++, hook: true, hookX: r.origin.x, hookY: r.origin.y });
        } else {
          r.tip = { x: nx, y: ny };
          if (u >= 1) r.state = 'retract';
        }
      } else if (r.state === 'retract') {
        u = clampN((sp - r.releaseAt - tipT()) / RETRACT_T, 0, 1);
        r.tip = { x: r.target.x + (r.origin.x - r.target.x) * u, y: r.target.y + (r.origin.y - r.target.y) * u };
      } else if (r.state === 'attached') {
        r.tip = { x: so.x, y: so.y };
      }
      if (sp >= r.endsAt) { r.state = 'done'; a.tether = null; a.cur = null; a.free = r.endsAt + 0.05; if (!r.att || botplay()) objCount(a); }
    } else {
      if (!r.locked) {
        dx = so.x - r.origin.x; dy = so.y - r.origin.y; pu = Math.hypot(dx, dy) || 1;
        r.target = rayExit(so.x, so.y, dx / pu, dy / pu);
        if (sp >= r.tellAt) { r.locked = true; r.state = 'tell'; }
      }
      if (r.locked && sp >= r.releaseAt && sp < r.endsAt) {
        u = clampN((sp - r.releaseAt) / dashT(), 0, 1);
        r.state = u < 1 ? 'dash' : 'recover';
        var cx = r.origin.x + (r.target.x - r.origin.x) * u, cy = r.origin.y + (r.target.y - r.origin.y) * u;
        var px = r.origin.x + (r.target.x - r.origin.x) * r.u, py = r.origin.y + (r.target.y - r.origin.y) * r.u;
        if (!r.hit && r.u < 1 && so.dashI <= 0 && S.soulInv <= 0 && segDist(px, py, cx, cy, so.x, so.y) < DASH_R + playerR) {
          r.hit = true; HOOKS.acceptSoulHit(r);
        }
        if (u >= 1 && r.u < 1 && !r.hit && !r.stumbled && Math.hypot(r.target.x - r.corner.x, r.target.y - r.corner.y) <= LURE_R) {
          r.stumbled = true; r.rewarded = true; if (HOOKS.awardLure(r.id) !== false || botplay()) objCount(a);
        }
        r.u = u; a.merch = { x: cx, y: cy }; a.mTo = null;
      }
      if (sp >= r.endsAt) {
        r.state = 'done'; a.cur = null; a.free = r.endsAt + 0.05;
        if (botplay() && !r.stumbled) objCount(a);
        glideTo(a, a.merch, sp, 0.25);                 /* back onto the rim after the sprint */
      }
    }
  }
  /* damped rope pull after the normal move: dv/dt = min(260, 6 ext) - 8 v, v in screen px/s */
  function tetherPull(a, f, dt, g, focus) {
    var t = a.tether, dm = NEU.danmaku;
    if (!t || !dm) return;
    var steps = Math.max(1, Math.ceil(dt * 120 - 1e-9)), h = dt / steps, bs = g.boxScale;
    var vmax = 0.35 * (focus ? dm.FOCUS : dm.SPEED), edge = 7 / bs, i;
    for (i = 0; i < steps; i++) {
      var dx = t.ax - f.x, dy = t.ay - f.y, d = Math.hypot(dx, dy), ext = Math.max(0, d * bs - ROPE_SLACK);
      t.v = clampN(t.v + (Math.min(260, 6 * ext) - 8 * t.v) * h, 0, vmax);
      if (ext > 0 && d > 1e-9) {
        var mv = Math.min(d, t.v * h / bs);
        f.x = clampN(f.x + dx / d * mv, edge, ARENA_SIZE - edge); f.y = clampN(f.y + dy / d * mv, edge, ARENA_SIZE - edge);
      }
    }
  }
  /* S.breakView = { phase:'in'|'dodge'|'out', phaseT:0..1, anchors, attacks }; anchors in arena units:
     merchant{x,y,travel 0 stall..1 rim}, hand{x,y}|null, corner{x,y}|null, tip{x,y}|null, rope{ax,ay,x,y,until}|null */
  var lastMerch = { x: -RIM, y: 160 }, lastObj: any = null;
  /* sp is the song position; ds (dsp) is the soul clock every recorded attack time lives on */
  function publishView(bp, sp, ds) {
    var a = soulF && soulF.atk, an: any = { merchant: null, hand: null, corner: null, tip: null, rope: null }, act = [], k, r;
    var travel = bp.name === 'in' ? bp.u : bp.name === 'out' ? 1 - bp.u : 1;
    if (a) {
      if (a.mTo) a.merch = rimLerp(a.mFrom, a.mTo, clampN((ds - a.mT0) / a.mDur, 0, 1));
      lastMerch = a.merch;
      for (k = 0; k < a.recs.length; k++) {
        r = a.recs[k];
        if (ds < (r.markAt !== undefined ? r.markAt : r.tellAt) || ds >= r.endsAt) continue;
        act.push(r);
        if (r.kind === 'dash') an.corner = { x: r.corner.x, y: r.corner.y };
        if (r.kind === 'hook' && r.tip) an.tip = { x: r.tip.x, y: r.tip.y };
        if (r.kind !== 'dash' || ds < r.releaseAt) an.hand = { x: r.origin.x, y: r.origin.y };
      }
      if (a.tether) an.rope = { ax: a.tether.ax, ay: a.tether.ay, x: soulF.x, y: soulF.y, until: a.tether.until };
      lastObj = Object.freeze({ recipe: a.obj.recipe, label: a.obj.label, need: a.obj.need, got: a.obj.got, done: a.obj.done, forced: a.obj.forced, loops: a.loops });
    }
    an.merchant = { x: lastMerch.x, y: lastMerch.y, travel: travel };
    S.breakView = { phase: bp.name, phaseT: bp.name === 'dodge' && a ? clampN((sp - a.b0) / DODGE, 0, 1) : bp.u, anchors: an, attacks: act, dsp: ds, objective: bp.name === 'in' ? null : lastObj };
  }
  /* ── attack art: pixel-stepped, in the game's ink / brass / wine palette ────────────────────────
     floor (inside the box clip): aim ticks, hook tell, dash corridor, striped corner marker.
     top (above the clip): hook rope + grapple tip, so the line reaches the hand on the rim. */
  function pxLine(x0, y0, x1, y1, sz, colA, colB, period) {
    var dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / sz)), i;
    for (i = 0; i <= n; i++) {
      ctx.fillStyle = colB && ((i / (period || 2)) | 0) % 2 ? colB : colA;
      ctx.fillRect(Math.round(x0 + dx * i / n - sz / 2), Math.round(y0 + dy * i / n - sz / 2), sz, sz);
    }
  }
  function atkXY(g) {
    return { X: function (v) { return Math.round(g.boxX + v * g.boxScale); }, Y: function (v) { return Math.round(g.boxY + v * g.boxScale); } };
  }
  function drawAttackFloor(g) {
    var bv = S.breakView, C = g.C, k, r, q = atkXY(g), X = q.X, Y = q.Y, march = still() ? 0 : Math.floor(now() * 8) & 1;
    if (!bv || !bv.attacks) return;
    for (k = 0; k < (S.telegraphs || []).length; k++) {
      var tl = S.telegraphs[k];
      if (tl.kind === 'aim') pxLine(X(tl.x0), Y(tl.y0), X(tl.x1), Y(tl.y1), C, tl.col, INKC, 3 + march);
    }
    for (k = 0; k < bv.attacks.length; k++) {
      r = bv.attacks[k];
      if (r.kind === 'hook' && r.state === 'tell') pxLine(X(r.origin.x), Y(r.origin.y), X(r.target.x), Y(r.target.y), C, '#9AD7FF', INKC, 3 + march);
      else if (r.kind === 'dash' && (r.locked || r.state === 'tell')) {
        /* locked corridor: a wine floor with brass-edged rails, the lane the Merchant will take */
        var ax = X(r.origin.x), ay = Y(r.origin.y), bx2 = X(r.target.x), by2 = Y(r.target.y), len = Math.hypot(bx2 - ax, by2 - ay) || 1;
        var nx = -(by2 - ay) / len, ny = (bx2 - ax) / len, hw = DASH_R * g.boxScale;
        ctx.strokeStyle = 'rgba(122,26,52,0.55)'; ctx.lineWidth = 2 * hw; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2); ctx.stroke();
        pxLine(ax + nx * hw, ay + ny * hw, bx2 + nx * hw, by2 + ny * hw, C, '#FFD34E', INKC, 3 + march);
        pxLine(ax - nx * hw, ay - ny * hw, bx2 - nx * hw, by2 - ny * hw, C, '#FFD34E', INKC, 3 + march);
      } else if (r.kind === 'dash') pxLine(X(r.origin.x), Y(r.origin.y), X(r.target.x), Y(r.target.y), C, '#EDE7DE', INKC, 3);
    }
    var an = bv.anchors;
    if (an.corner) {
      /* striped corner target: ink and brass bars with a wine post, the same stripes as the box corners */
      var cx = X(an.corner.x), cy = Y(an.corner.y), sz = 12 * C, c0 = an.corner.x ? -sz : 0, r0 = an.corner.y ? -sz : 0, q2;
      ctx.fillStyle = INKC; ctx.fillRect(cx + c0 - C, cy + r0 - C, sz + 2 * C, sz + 2 * C);
      for (q2 = 0; q2 < 6; q2++) { ctx.fillStyle = q2 & 1 ? '#4A1A2E' : '#FFD34E'; ctx.fillRect(cx + c0 + q2 * 2 * C, cy + r0, 2 * C, sz); }
      ctx.fillStyle = INKC; ctx.fillRect(cx + c0, cy + r0 + sz - C, sz, C);
    }
  }
  function drawAttackTop(g) {
    var bv = S.breakView, C = g.C, k, r, q = atkXY(g), X = q.X, Y = q.Y;
    if (!bv || !bv.attacks) return;
    function grapple(x, y, ang) {
      /* a 3-prong grapple head: ink body, brass prongs, a pale glint */
      var ca = Math.cos(ang), sa = Math.sin(ang), j;
      ctx.fillStyle = INKC; ctx.fillRect(Math.round(x - 3 * C), Math.round(y - 3 * C), 6 * C, 6 * C);
      ctx.fillStyle = '#E4C46A'; ctx.fillRect(Math.round(x - 2 * C), Math.round(y - 2 * C), 4 * C, 4 * C);
      for (j = -1; j <= 1; j += 2) {
        ctx.fillStyle = INKC; ctx.fillRect(Math.round(x + ca * 4 * C - sa * j * 3 * C - C), Math.round(y + sa * 4 * C + ca * j * 3 * C - C), 3 * C, 3 * C);
        ctx.fillStyle = '#FFE88A'; ctx.fillRect(Math.round(x + ca * 4 * C - sa * j * 3 * C), Math.round(y + sa * 4 * C + ca * j * 3 * C), C, C);
      }
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(Math.round(x - 2 * C), Math.round(y - 2 * C), C, C);
    }
    for (k = 0; k < bv.attacks.length; k++) {
      r = bv.attacks[k];
      if (r.kind === 'hook' && r.tip && r.state !== 'attached') {
        pxLine(X(r.origin.x), Y(r.origin.y), X(r.tip.x), Y(r.tip.y), C, '#D9C9A0', '#8A6040', 2);
        grapple(X(r.tip.x), Y(r.tip.y), Math.atan2(r.tip.y - r.origin.y, r.tip.x - r.origin.x));
      }
    }
    var an = bv.anchors;
    if (an.rope) {
      pxLine(X(an.rope.ax), Y(an.rope.ay), X(an.rope.x), Y(an.rope.y), C, '#D9C9A0', '#8A6040', 2);
      grapple(X(an.rope.ax), Y(an.rope.ay), Math.atan2(an.rope.y - an.rope.ay, an.rope.x - an.rope.ax) + Math.PI);
    }
  }

  /* ── the Merchant on the rim ─────────────────────────────────────────────────────────────────────
     One small sprite (48 x 72 px at 720p) travels the perimeter; his hand sits on the throw origin and
     the body hangs just outside the rim. While he is out the stall Merchant is not drawn. */
  function rimMerchant(g) {
    var bv = S.breakView, m = S.mode === 'break' && bv && bv.anchors && bv.anchors.merchant;
    if (!m) return null;
    var Pm = Math.max(1, Math.round(1.143 * g.k)), tr = clampN(m.travel, 0, 1), e = tr * tr * (3 - 2 * tr);
    var ax = g.boxX + m.x * g.boxScale, ay = g.boxY + m.y * g.boxScale;
    var ox = m.x - 160, oy = m.y - 160, ol = Math.hypot(ox, oy) || 1;
    var rx = ax + ox / ol * 22 * Pm, ry = ay + oy / ol * 22 * Pm;          /* body outside the rim, hand on it */
    var sx0 = g.who[0], sy0 = g.baseline - 16 * g.P - 30 * Pm;
    return { x: sx0 + (rx - sx0) * e, y: sy0 + (ry - sy0) * e, Pm: Pm, travel: tr, hand: bv.anchors.hand };
  }
  /* where a spell lands: his current shoulder, on the rim or at the stall */
  function merchShoulder(g) {
    var r = rimMerchant(g);
    if (r && r.travel > 0.02) return { x: r.x + 12 * r.Pm, y: r.y + 13 * r.Pm };
    return { x: g.who[0], y: g.baseline - 30 * g.P };
  }
  function drawRimMerchant(g, sp, t) {
    var MD = NEU.merchantDuel, r = rimMerchant(g);
    if (!MD || !r || r.travel <= 0.02 || won) return;
    var Pm = r.Pm, mst = merchantState(sp, t), mp = MD.merchantPose(mst), b = S.beam, kx = 0, ky = 0;
    /* a cast's 120 ms recoil: the sprite alone is knocked back along the beam (hand, hazards and schedule stay put) */
    var ra = S.mercRecoil === undefined ? 9 : t - S.mercRecoil;
    if (ra >= 0 && ra < 0.12 && b) {
      var bl = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) || 1, kk = (still() ? 0.5 : 1 - ra / 0.12) * 3 * Pm;
      kx = (b.x1 - b.x0) / bl * kk; ky = (b.y1 - b.y0) / bl * kk;
    }
    var cx = Math.round(r.x + kx), fy = Math.round(r.y + 30 * Pm + ky);
    var shx = cx / Pm + 12, shy = fy / Pm - 17;
    var hx = r.hand ? (g.boxX + r.hand.x * g.boxScale) / Pm : cx / Pm + mp.tx, hy = r.hand ? (g.boxY + r.hand.y * g.boxScale) / Pm : fy / Pm + mp.ty;
    MD.duelArm(ctx, shx, shy, hx, hy, Pm, '#B8923E', '#E4C46A', MD.INKC);
    MD.drawMerchant(ctx, cx, fy, Pm, {
      breath: mst.breath, sing: mst.sing, flinch: mst.flinch, slump: false, glare: mst.glare,
      laugh: mst.laugh || mst.pose === 'laugh', laughBob: mst.laughBob, pupilX: mp.px, pupilY: mp.py
    });
  }
  /* S.beam: the spell leaves the player and ends on his current shoulder. Reduced motion: one steady frame. */
  function drawBeam(g, t) {
    var b = S.beam;
    if (!b || t < b.at || t >= b.until) return;
    var u = (t - b.at) / (b.until - b.at), C = g.C, e = merchShoulder(g), calm = still(), soft = !!(NEU.juice && NEU.juice.noFlash);
    var x0 = b.x0, y0 = b.y0, x1 = e.x, y1 = e.y, a = calm ? 0.85 : 1 - u * u * 0.8, w = calm ? 1 : 1 - u * 0.5, j;
    ctx.globalAlpha = a * 0.35; ctx.strokeStyle = b.fx === 'nova' ? '#8A5BD6' : '#FF4A2A'; ctx.lineWidth = Math.max(2, 7 * C * w);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.globalAlpha = a; ctx.strokeStyle = b.fx === 'nova' ? '#C8A8FF' : '#FF9A3A'; ctx.lineWidth = Math.max(2, 3 * C * w);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = soft ? '#F5E9E0' : '#FFFFFF'; ctx.lineWidth = Math.max(1, C * w);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    if (b.fx === 'nova') {
      /* Grave Nova: 16 spokes from the player, the ring growing to the Merchant's distance */
      var rad = Math.hypot(x1 - x0, y1 - y0) * (calm ? 0.6 : Math.min(1, u * 2.2));
      for (j = 0; j < 16; j++) {
        var ang = j * Math.PI / 8;
        pxLine(x0 + Math.cos(ang) * rad * 0.7, y0 + Math.sin(ang) * rad * 0.7, x0 + Math.cos(ang) * rad, y0 + Math.sin(ang) * rad, Math.max(2, C), '#C8A8FF', '#8A5BD6', 2);
      }
    }
    ctx.globalAlpha = a;                                                   /* the hit flash on his shoulder */
    ctx.fillStyle = '#FFE88A'; ctx.fillRect(Math.round(x1 - 2 * C), Math.round(y1 - 2 * C), 4 * C, 4 * C);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(Math.round(x1 - C), Math.round(y1 - C), 2 * C, 2 * C);
    ctx.globalAlpha = 1;
  }

  /* the dodge's spawns: commit throws / hook / dash at their tell, release on their beat */
  function spawnHazards(i, tb, _g) {
    if (hazBreak !== i) {
      hazBreak = i; S.pattern = i; S.spawnN = 0; S.hazards = []; S.telegraphs = [];
      S.wind = 0; S.windN = 0; pendingWave = null;
    }
    var a = boxAtk(i), sp = a.b0 + tb, k, t, r, best = null;
    topUp(a, sp);
    stepSeq(a, sp);
    stepThrows(a, sp);
    /* S.wind ramps over the tell of the earliest committed, unreleased action */
    S.wind = 0; pendingWave = null;
    for (k = 0; k < a.thr.length; k++) {
      t = a.thr[k];
      if (t.st === 1 && (!best || t.rel < best.releaseAt)) { best = t.rec; pendingWave = t.wave; }
    }
    r = a.cur;
    if (r && (r.state === 'tell' || r.state === 'approach') && (!best || r.releaseAt < best.releaseAt)) { best = r; pendingWave = null; }
    if (best) S.wind = clampN((sp - best.tellAt) / Math.max(0.05, best.releaseAt - best.tellAt), 0, 1);
    S.telegraphs = (S.telegraphs || []).filter(function (tl) { return tb - tl.born <= tl.ttl; });
  }
  /* fixed 320x320 local arena; geom() maps it to the centered screen square */
  function arena(_g?) { return ARENA_BOX; }
  function newBox(box) {
    var f = NEU.fightbox.make();
    f.setRect(box.AW, box.AH).centre(box.AX + box.AW / 2, box.AY + box.AH / 2);
    f.rate = Math.max(NEU.fightbox.K.BOX_ANIM_SPEED, Math.ceil(box.AW / 24));
    return f;
  }
  /* receptor i of an 'in' or 'out' window: staggered by lane, falling as it fades.
     e = seconds into the window, dur = its length; rev starts from the last lane. */
  function laneFx(e, dur, rev) {
    var l, p, span = Math.max(0.1, dur - 3 * LANE_STAG);
    for (l = 0; l < 4; l++) {
      p = Math.max(0, Math.min(1, (e - (rev ? 3 - l : l) * LANE_STAG) / span));
      p = easeU(p);
      S.la[l] = rev ? p : 1 - p;
      S.lf[l] = FALL * (rev ? 1 - p : p);
    }
  }
  function runBreak(sp, bp) {
    var g = geom(), e, enter, f;
    var ak = bp.name === 'dodge' && soulF && soulF.atk && soulF.atk.box === bp.i && soulF.atk.attempt === attempt ? soulF.atk : null;
    var dsp = sp + (ak ? ak.loopOff : 0);                        /* the soul clock: never steps back, even when the song loops */
    var dt = Math.max(0, Math.min(0.05, dsp - lastBrk));
    lastBrk = dsp;
    S.mode = 'break'; S.brk = bp.name; S.brkI = bp.i;
    var b0 = BREAK_AT[bp.i];
    if (bp.name === 'out') FXCFG.states.out.dur = RETURN_AT[bp.i] - b0 - DODGE;   /* the bar-snapped window */
    enter = fxSync(bp.name, sp, sp - (bp.name === 'in' ? b0 - EASE_IN : bp.name === 'dodge' ? b0 : b0 + DODGE));
    e = S.fx.u * FXCFG.states[bp.name].dur;
    var dm = NEU.danmaku;
    if (!soulF && dm) soulF = dm.fight(160, 160, { dashCd: dm.BOSS_DASH_CD });
    if (!soulF) soulF = { x: 160, y: 160, dashI: 0 };
    var box = ARENA_BOX, have = NEU.fightbox && NEU.fightbox.make;
    if (have && !S.fbox) S.fbox = newBox(box);
    f = S.fbox;
    if (f && (f.w !== ARENA_SIZE || f.h !== ARENA_SIZE || f.a !== 0 || f.b !== 0)) {
      f.cx = 160; f.cy = 160;
      f.setRect(ARENA_SIZE, ARENA_SIZE).setShape(0, 0, 0);
      f.rebuild();
    }
    S.la = [1, 1, 1, 1]; S.lf = [0, 0, 0, 0];
    if (bp.name === 'in') {
      /* static 320x320 tray, 150 ms opacity reveal, heart fades in at (160, 160) */
      S.hazards = []; S.telegraphs = []; pendingWave = null; S.wind = 0; strike = null; soulF.atk = null;
      lastMerch = { x: -RIM, y: 160 }; lastObj = null;
      var revU = still() ? 1 : Math.max(0, Math.min(1, e / 0.15));
      S.arrowA = 1 - revU; S.soulA = revU; S.boxA = revU;
      soulF.x = 160; soulF.y = 160;
    } else if (bp.name === 'out') {
      /* hazards clear at once, reverse 150 ms opacity reveal onto the bar line */
      S.hazards = []; S.telegraphs = []; pendingWave = null; S.wind = 0; strike = null; soulF.atk = null;
      var rem = RETURN_AT[bp.i] - sp;
      var outU = still() ? 0 : Math.max(0, Math.min(1, 1 - rem / 0.15));
      S.arrowA = outU; S.boxA = 1 - outU; S.soulA = 1 - outU;
    } else {
      /* active dodge: stable 320x320 square, heart inside, hits & dash active */
      S.arrowA = 0; S.soulA = 1; S.boxA = 1;
      if (enter) { soulF.x = 160; soulF.y = 160; }
      var atk = boxAtk(bp.i);
      dsp = sp + atk.loopOff;
      spawnHazards(bp.i, dsp - b0, g);
      var mk = {
        left: !!keys[LANES[0]], down: !!keys[LANES[1]],
        up: !!keys[LANES[2]], right: !!keys[LANES[3]], focus: !!keys.focus
      };
      if (dm) {
        dm.move(soulF, mk, dt, box, null, g.boxScale);
        dm.tick(soulF, dt, null);
        tetherPull(soulF.atk, soulF, dt, g, mk.focus);
      }
      S.soulInv = Math.max(0, S.soulInv - dt);
      if (f) {
        f.cx = 160; f.cy = 160;
        fbTicks(dt);
        f.soul.x = soulF.x; f.soul.y = soulF.y;
        f.rebuild();
      }
      var playerR = (dm ? dm.soul.R : 3.2) / g.boxScale;
      simAttacks(atk, dsp, playerR);
      if (!soulF) return;   /* an overcharge win inside simAttacks (a lure) already cleared the stage */
      var hi, hdt = dt * (NEU.boss ? NEU.boss.mul('bulletSpeed') : 1) * projStepScale(g);
      var keep = [];
      for (hi = 0; hi < S.hazards.length; hi++) {
        var h = S.hazards[hi];
        h.x += h.vx * hdt; h.y += h.vy * hdt;
        if (h.grav) h.vy += 280 * hdt;
        if (h.kind === 'axe') h.spin += hdt * 4;
        if (h.kind === 'wisp') {
          h.age += hdt;
          if (h.age > 12) continue;                 /* a wisp that hovers still has to end */
          var want = Math.max(-42, Math.min(42, (soulF.x - h.x) * 0.35));
          h.vx += (want - h.vx) * Math.min(1, hdt * 3);
          h.x += Math.sin(h.age * 2.6) * 28 * hdt;
        }
        if (h.kind === 'bottle' && !h.broke && h.y >= BOTTLE_FLOOR) {
          h.y = BOTTLE_FLOOR; h.broke = true; h.vx = 0; h.vy = 0; h.age = 0;
        }
        if (h.broke) h.age += hdt;
        var inBox = h.x >= 0 && h.x <= ARENA_SIZE && h.y >= 0 && h.y <= ARENA_SIZE;
        if (h.broke) {
          if (h.age < 1.5 && inBox) keep.push(h);
          continue;
        }
        /* As in SCal, an entered projectile expires the instant it crosses the rim. */
        if (!inBox) {
          if (h.entered || h.x < -60 || h.x > ARENA_SIZE + 60 || h.y < -60 || h.y > ARENA_SIZE + 60) continue;
          if ((h.x < 0 && h.vx <= 0) || (h.x > ARENA_SIZE && h.vx >= 0) ||
              (h.y < 0 && h.vy <= 0 && !h.grav) || (h.y > ARENA_SIZE && h.vy >= 0)) continue;
          keep.push(h);
          continue;
        }
        h.entered = true;
        keep.push(h);
        var dx = soulF.x - h.x, dy = soulF.y - h.y, hr = hitRadius(h) + playerR;
        var distSq = dx * dx + dy * dy, graze = hr + 8 / g.boxScale;
        if (S.soulInv > 0) {                         /* i-frames absorb a touch, but it is still not a dodge for the objective */
          if (distSq < hr * hr && !(soulF.dashI > 0)) atk.hits++;
          continue;
        }
        if (distSq < hr * hr) {                      /* contact first; a dash passes through */
          if (!(soulF.dashI > 0)) HOOKS.acceptSoulHit(h);
        } else if (!h.grazed && !(soulF.dashI > 0) && distSq < graze * graze) {
          h.grazed = true;
          if (!still() && soulF.clock - soulF.grazeAt >= 0.34) {
            soulF.grazeAt = soulF.clock;
            soulF.grazeFlashT = 0.12;
            if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
          }
          HOOKS.awardGraze(h.id !== undefined ? h.id : h);   /* earning is separate from the flash: calm mode earns the same */
        }
      }
      S.hazards = keep;
      objWaves(atk, dsp);
    }
    publishView(bp, sp, dsp);
    S.soulx = soulF.x; S.souly = soulF.y;
  }

  function win() {
    running = false; dropCast();
    pumpWarm();
    won = true;
    winAt = performance.now();
    releaseTransport();
    S.fx.set('clear');
    S.mode = 'clear'; S.brk = ''; S.brkI = -1; S.boxA = 0; S.hazards = []; S.telegraphs = []; pendingWave = null; S.breakView = null; soulF = null;
    /* trigger the victory burst at the arena center while keeping the square hidden */
    tAcc = 0; clearBoomed = false; S.fbox = null;
    if (NEU.fightbox && NEU.fightbox.make) {
      var gWin = geom();
      S.fbox = NEU.fightbox.make();
      S.fbox.setRect(gWin.boxSize, gWin.boxSize).centre(gWin.boxCx, gWin.boxCy);
      S.fbox.rate = Math.max(NEU.fightbox.K.BOX_ANIM_SPEED, Math.ceil(gWin.boxSize / 24));
      S.fbox.retreat();
    }
    impact('win');
    clearFx(0);
    outroSp = songPos(); outroPrev = performance.now();
    outro();
    if (msg) { placeMsg(false); msg.hidden = true; }   /* the talk box says it; the stall carries the esc hint */
    /* The axe comes by hand-over, but only once the band is off the stage:
       the stall must wait for close(), not sit on top of the win screen. */
    draw(songPos());
  }
  /* SONG CLEAR: the stage keeps animating until the overlay closes — capped at 120 Hz. */
  var outroAt = 0, outroSp = 0, outroPrev = 0;
  function clearFx(dt) {
    var f = S.fbox;
    S.fx.step(dt); fbTicks(dt);
    if (f && !clearBoomed && f.w < 1 && f.h < 1) {
      clearBoomed = true;
    }
  }
  function outro(ts?) {
    if (!won || wrap.hidden) return;
    var t = ts || performance.now();
    var dt = (t - outroPrev) / 1000;
    outroPrev = t;
    if (dt > 0 && dt < 0.1) { outroSp += dt; clearFx(dt); }
    if (t - outroAt > 8) { outroAt = t; draw(outroSp); }
    requestAnimationFrame(outro);
  }
  /* the soul controls, as keycaps: Z retries, X dashes, the arrows move */
  function keycap(k) {
    return '<span style="display:inline-block;background:#221930;border-top:2px solid #A68BC0;border-left:2px solid #A68BC0;border-right:2px solid #584270;border-bottom:2px solid #584270;color:#FFE35A;padding:1px 8px;margin:0 5px;font-weight:bold">' + k + '</span>';
  }
  function lose() {
    running = false; dropCast();
    releaseTransport();
    resetScore();                        /* a death wipes the score */
    /* forced cut: no easing out of whatever phase it was, the arena and the soul are gone, then the shake */
    S.fx.set('fail', true); S.hazards = []; S.telegraphs = []; pendingWave = null; S.breakView = null; hazBreak = -1; S.boxA = 0; S.soulA = 0; S.fbox = null; soulF = null;
    impact('fail');
    failSp = songPos(); failing = true; failPrev = performance.now(); failAt = failPrev; failArrowA = S.arrowA;
    if (msg) {
      placeMsg(true);
      msg.style.visibility = '';
      msg.hidden = false;
      failBySong[round] = (failBySong[round] || 0) + 1;
      dbgLog('rhythm.fail', 'song=' + round + ' fails=' + failBySong[round] + ' offer=' + (!botplay() && failBySong[round] >= 3));
      var zChip = NEU.danmaku && NEU.danmaku.keyChip ? NEU.danmaku.keyChip('z') : keycap('z');
      var failOffer = (!botplay() && failBySong[round] >= 3) ? '<br>slower? ' + zChip + ' Bot &middot; Easy' : '';
      msg.innerHTML = 'he stops, mid-bar. "no."' +
        '<br><small>' + keycap('z') + '<span class="glyph__copy">retry</span> · ' + keycap('esc') + '<span class="glyph__copy">leave</span></small>' + failOffer;
    }
    failLoop();
  }
  /* the shake and the veil need frames after the round has stopped: a short loop, like the outro */
  function failLoop(ts?) {
    if (!failing || running || wrap.hidden) { failing = false; return; }
    var t = ts || performance.now(), dt = (t - failPrev) / 1000;
    failPrev = t;
    S.fx.step(dt > 0 && dt < 0.1 ? dt : 0);
    if (S.fx.u >= 1) failing = false;
    var fel = t - failAt;   /* notes fade over 250 ms, then the stage is empty */
    S.arrowA = fel < 250 ? failArrowA * Math.max(0, 1 - fel / 250) : 0;
    if (fel >= 250) pops.length = 0;
    draw(failSp);
    if (failing) requestAnimationFrame(failLoop);
  }

  /* ── draw ───────────────────────────────────────────────────────*/
  function layout() {
    var dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = (innerWidth * dpr) | 0; cv.height = (innerHeight * dpr) | 0;
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (msg && !msgCentered) placeMsg(false);
  }
  /* layout() clears the canvas: redraw held frames (paused or finished) with updated projection */
  addEventListener('resize', function () { dirtyGeom(); layout(); if (!wrap.hidden && (!running || S.paused)) draw(songPos()); });

  /* The arrows are our own pixel art (Funkin's are not licensed), built
     once into a 4x4 sheet of 17px cells: a 15px arrow and its ink outline.
     Columns: idle, press, confirm (solid lane color), note.
     Rows: left, down, up, right. Lit from the top in every direction. */
  var N = 17, sheet = null;
  function arrowAt(x, y) {             /* the left arrow: a head and a stem */
    var dy = Math.abs(y - 8);
    return (x >= 2 + dy && x <= 8 && dy <= 6) || (x >= 8 && x <= 14 && dy <= 2);
  }
  function coreAt(x, y) {              /* crisp inner chevron spine */
    var dy = Math.abs(y - 8);
    return (x >= 5 + dy && x <= 7 && dy <= 2) || (x >= 8 && x <= 11 && dy === 0);
  }
  function inArrow(l, x, y) {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    return l === 0 ? arrowAt(x, y) : l === 3 ? arrowAt(N - 1 - x, y)
         : l === 2 ? arrowAt(y, x) : arrowAt(N - 1 - y, x);
  }
  function inCore(l, x, y) {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    return l === 0 ? coreAt(x, y) : l === 3 ? coreAt(N - 1 - x, y)
         : l === 2 ? coreAt(y, x) : coreAt(N - 1 - y, x);
  }
  function near8(l, x, y) {
    for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) if (inArrow(l, x + i, y + j)) return true;
    return false;
  }
  function buildSheet() {
    sheet = document.createElement('canvas');
    sheet.width = sheet.height = 4 * N;
    var g = sheet.getContext && sheet.getContext('2d');
    if (!g) return;
    var IDLE_CORE = ['#8C58A8', '#4F88A4', '#5C966C', '#A4556E'];
    for (var l = 0; l < 4; l++) {
      var FR = [
        ['#6A5584', '#C8B4DE', '#3D2B50', IDLE_CORE[l]], /* idle: beveled socket + lane core */
        [DARK[l], '#241434', LANECOL[l], LANECOL[l]],    /* press: depressed bevel */
        [LIGHT[l], '#FFFFFF', LANECOL[l], '#FFFFFF'],    /* confirm: crisp arcade flash */
        [LANECOL[l], LIGHT[l], DARK[l], LIGHT[l]]        /* note: vivid body + chevron ridge */
      ];
      for (var f = 0; f < 4; f++) {
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
          var c = null;
          if (inArrow(l, x, y)) {
            c = !inArrow(l, x, y - 1) ? FR[f][1]
              : !inArrow(l, x, y + 1) ? FR[f][2]
              : inCore(l, x, y) ? FR[f][3]
              : FR[f][0];
          } else if (near8(l, x, y)) c = INK;
          if (c) { g.fillStyle = c; g.fillRect(f * N + x, l * N + y, 1, 1); }
        }
      }
    }
  }
  function arrow(f, l, x, y, s) {
    if (!sheet) buildSheet();
    ctx.drawImage(sheet, f * N, l * N, N, N, x, y, N * s, N * s);
  }

  /* Two-pitch duel layout:
     P = clamp(floor(h / 180), 3, 6) for stage, actors, receptors, rim corners, HUD.
     C = max(2, round(2 * boxScale)) for hazards, heart, telegraphs, impacts. */
  function floor4(v) { return Math.floor(v / 4) * 4; }
  /* One geometry object per layout: every painter reads the same anchors, and the cache is
     keyed on what can move them (viewport, song, tier) plus explicit dirtyGeom() from the
     transport and resize paths, so a mid-frame re-seek never reads stale K/Kd. */
  var geomCache: any = null;
  function dirtyGeom() { geomCache = null; }
  function geom() {
    var gw = innerWidth, gh = innerHeight, gr = round, gt = tierIndex(), ga = approachScale();
    if (geomCache && geomCache.gw === gw && geomCache.gh === gh && geomCache.gr === gr && geomCache.gt === gt && geomCache.ga === ga) return geomCache;
    /* Design surface 1280x720, centred, scaled by k. Every anchor is the design anchor x k; sprites keep an
       integer pitch P (~4k), so receptor pitch is 17P and the box side is floor4(392k). */
    var w = innerWidth, h = innerHeight, tall = h > w;
    var k = Math.min(w / 1280, h / 720);
    var ox = (w - 1280 * k) / 2, oy = (h - 720 * k) / 2;
    var X = function (v) { return Math.round(ox + v * k); }, Y = function (v) { return Math.round(oy + v * k); };
    var R = function (v) { return Math.round(v * k); };
    var P = Math.max(2, Math.min(6, Math.floor(4 * k + 1e-6)));
    var boxSize = floor4(Math.min(560, Math.max(64, 392 * k)));   /* 560 is the largest box the fairness replays are tuned for */
    var boxCx = X(650), boxCy = Y(348);
    var boxX = boxCx - (boxSize >> 1), boxY = boxCy - (boxSize >> 1);
    var boxScale = boxSize / ARENA_SIZE;
    var C = Math.max(2, Math.round(2 * boxScale));

    var who = [X(198), X(1070)];
    var pitch = 17 * P;
    var colLeft = who[1] - 2 * pitch;
    var colRight = who[1] + 2 * pitch;
    var mineX = colLeft;
    var strumY = Y(202) - ((N * P) >> 1);
    var playerY = Y(438);
    var baseline = Y(450) + 16 * P;             /* Merchant's feet are Y(450); the counter ends 16P below them */
    var head = playerY - 52 * P;
    var noteStartY = h;

    var dlgH = R(62), dlgY = Y(38), hudX = X(36), hudW = R(441);
    var statusH = R(62), by = Y(624);
    var bar = { x: X(34), y: by, w: R(672), h: statusH };
    var tp = { x: X(16), y: Y(224), w: R(23), h: R(208) };
    var ctr = { x: X(1190), y: Y(28), w: R(60), h: R(56) };
    var scoreY = by + Math.round(statusH * 0.68);

    var popX = X(1140), popY = Y(146);
    var chestX = who[1], chestY = playerY - 22 * P;

    geomCache = {
      gw: gw, gh: gh, gr: gr, gt: gt, ga: ga,
      w: w, h: h, P: P, C: C, k: k, ox: ox, oy: oy, s: P, hs: P, pitch: pitch, pitchH: pitch,
      colLeft: colLeft, colRight: colRight, noteStartY: noteStartY,
      hisX: who[0] - 2 * pitch, hisY: strumY, mineX: mineX, cx: who[1], strumY: strumY,
      baseline: baseline, stage: baseline, by: by, statusH: statusH, scoreY: scoreY,
      hudX: hudX, hudW: hudW, dlgY: dlgY, dlgH: dlgH, bar: bar, tp: tp, ctr: ctr, playerY: playerY,
      floor: h, battleTop: Y(0), battleBottom: baseline, usableH: baseline - Y(0),
      tall: tall, who: who, cs: P, head: head, popX: popX, popY: popY,
      chestX: chestX, chestY: chestY,
      boxX: boxX, boxY: boxY, boxSize: boxSize, boxCx: boxCx, boxCy: boxCy, boxScale: boxScale,
      arenaSize: ARENA_SIZE,
      /* px per song-second: the spawn edge (the screen bottom, a mushroom's top) to the receptor in approachS seconds */
      K: (h - strumY) / approachS(round, tierIndex()),
      Kd: (strumY + N * P) / approachS(round, tierIndex())
    };
    return geomCache;
  }

  var lastFontCtx: any = null, lastFont = '';
  function text(str, x, y, size, col, align?) {
    var rx = Math.round(x), ry = Math.round(y), sz = Math.round(size);
    var f = sz + 'px "Determination Mono","Determination Sans","Pixelify Sans",monospace';
    if (ctx !== lastFontCtx || f !== lastFont) { ctx.font = f; lastFontCtx = ctx; lastFont = f; }
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    var o = sz >= 48 ? 4 : 2;
    ctx.fillStyle = INK;
    ctx.fillText(str, rx - o, ry); ctx.fillText(str, rx + o, ry);
    ctx.fillText(str, rx, ry - o); ctx.fillText(str, rx, ry + o);
    ctx.fillStyle = col; ctx.fillText(str, rx, ry);
  }

  /* Cohesive beveled pixel battle panel with inner plum trim and brass corner clasps.
     Strictly bounded inside [x..x+w, y..y+h] so zero pixels leak outside panel bounds. */
  function battlePanel(x, y, w, h, opts?) {
    var ix = x | 0, iy = y | 0, iw = w | 0, ih = h | 0;
    var o = opts || {};
    var u = o.u || 2;
    var topCol = o.topCol || '#A88EC2';
    var botCol = o.botCol || '#685082';
    var bgCol = o.bgCol || '#0E0B12';
    var innerCol = o.innerCol || '#251B34';

    ctx.fillStyle = bgCol;
    ctx.fillRect(ix, iy, iw, ih);

    if (o.headerH && o.headerH > 0) {
      ctx.fillStyle = o.headerCol || '#161120';
      ctx.fillRect(ix + u + 1, iy + u + 1, Math.max(0, iw - 2 * u - 2), o.headerH);
      ctx.fillStyle = innerCol;
      ctx.fillRect(ix + u + 1, iy + u + 1 + o.headerH, Math.max(0, iw - 2 * u - 2), 1);
    }

    /* Directional pixel rim */
    ctx.fillStyle = topCol;
    ctx.fillRect(ix, iy, iw, u);
    ctx.fillRect(ix, iy, u, ih);
    ctx.fillStyle = botCol;
    ctx.fillRect(ix, iy + ih - u, iw, u);
    ctx.fillRect(ix + iw - u, iy, u, ih);

    /* 1px ink moat + 1px inner trim */
    if (iw > 2 * u + 4 && ih > 2 * u + 4) {
      ctx.fillStyle = '#07050A';
      ctx.fillRect(ix + u, iy + u, iw - 2 * u, 1);
      ctx.fillRect(ix + u, iy + ih - u - 1, iw - 2 * u, 1);
      ctx.fillRect(ix + u, iy + u, 1, ih - 2 * u);
      ctx.fillRect(ix + iw - u - 1, iy + u, 1, ih - 2 * u);

      ctx.fillStyle = innerCol;
      ctx.fillRect(ix + u + 1, iy + u + 1, iw - 2 * u - 2, 1);
      ctx.fillRect(ix + u + 1, iy + ih - u - 2, iw - 2 * u - 2, 1);
      ctx.fillRect(ix + u + 1, iy + u + 1, 1, ih - 2 * u - 2);
      ctx.fillRect(ix + iw - u - 2, iy + u + 1, 1, ih - 2 * u - 2);
    }

    /* Brass corner L-clasps + lit corner rivets */
    if (o.brass !== false) {
      var cl = 3 * u;
      var cMain = o.brassCol || '#E4C46A';
      var cLit = o.brassLit || '#FFE88A';
      ctx.fillStyle = cMain;
      ctx.fillRect(ix, iy, cl, u); ctx.fillRect(ix, iy, u, cl);
      ctx.fillRect(ix + iw - cl, iy, cl, u); ctx.fillRect(ix + iw - u, iy, u, cl);
      ctx.fillRect(ix, iy + ih - u, cl, u); ctx.fillRect(ix, iy + ih - cl, u, cl);
      ctx.fillRect(ix + iw - cl, iy + ih - u, cl, u); ctx.fillRect(ix + iw - u, iy + ih - cl, u, cl);
      ctx.fillStyle = cLit;
      ctx.fillRect(ix, iy, u, u);
      ctx.fillRect(ix + iw - u, iy, u, u);
      ctx.fillRect(ix, iy + ih - u, u, u);
      ctx.fillRect(ix + iw - u, iy + ih - u, u, u);
    }
  }

  function panel(x, y, w, h, rimCol?) {
    battlePanel(x, y, w, h, {
      u: 2,
      topCol: rimCol || '#A88EC2',
      botCol: rimCol ? '#685082' : '#685082',
      brass: true
    });
  }

  function pxHudDivider(x, y0, y1, u) {
    var ix = x | 0, top = y0 | 0, bot = y1 | 0, h = bot - top;
    if (h <= 4) return;
    ctx.fillStyle = '#07050A';
    ctx.fillRect(ix - 1, top, u + 2, h);
    ctx.fillStyle = '#36274C';
    ctx.fillRect(ix, top, u, h);
    ctx.fillStyle = '#8A729E';
    ctx.fillRect(ix - u, top, 3 * u, u);
    ctx.fillRect(ix - u, bot - u, 3 * u, u);
  }

  function pxDiamond(cx, cy, u, col) {
    var x = cx | 0, y = cy | 0;
    ctx.fillStyle = INK;
    ctx.fillRect(x - u - 1, y - u - 1, 2 * u + 3, 2 * u + 3);
    ctx.fillStyle = col;
    ctx.fillRect(x - u, y - (u >> 1), 2 * u + 1, u);
    ctx.fillRect(x - (u >> 1), y - u, u, 2 * u + 1);
  }

  function pxAsterisk(cx, cy, u, col) {
    var x = cx | 0, y = cy | 0;
    ctx.fillStyle = INK;
    ctx.fillRect(x - 2 * u, y - 2 * u, 4 * u + 1, 4 * u + 1);
    ctx.fillStyle = col;
    ctx.fillRect(x - (u >> 1), y - 2 * u + 1, u, 4 * u - 1);
    ctx.fillRect(x - 2 * u + 1, y - (u >> 1), 4 * u - 1, u);
    ctx.fillRect(x - u, y - u, 2 * u + 1, 2 * u + 1);
  }

  var MINI_ARR_7 = [
    '...#...',
    '..##...',
    '.######',
    '#######',
    '.######',
    '..##...',
    '...#...'
  ];
  function pxMiniArrow(dir, cx, cy, u, col) {
    var s = Math.max(1, u | 0);
    var x0 = Math.round(cx - (7 * s) / 2), y0 = Math.round(cy - (7 * s) / 2);
    for (var pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? INK : col;
      var off = pass === 0 ? 1 : 0;
      for (var r = 0; r < 7; r++) {
        for (var c = 0; c < 7; c++) {
          var sr = dir === 0 ? r : dir === 3 ? r : dir === 2 ? c : (6 - c);
          var sc = dir === 0 ? c : dir === 3 ? (6 - c) : dir === 2 ? r : r;
          if (MINI_ARR_7[sr].charAt(sc) === '#') {
            ctx.fillRect(x0 + c * s + off, y0 + r * s + off, s, s);
          }
        }
      }
    }
  }

  function pxKeycap(x, y, w, h, u, label, active, accent, fsz) {
    var ix = x | 0, iy = y | 0, iw = w | 0, ih = h | 0;
    var acc = accent || '#FFE35A';
    ctx.fillStyle = '#07050A';
    ctx.fillRect(ix - 1, iy - 1, iw + 2, ih + 2);
    ctx.fillStyle = active ? '#322348' : '#1D152B';
    ctx.fillRect(ix, iy, iw, ih);
    ctx.fillStyle = active ? acc : '#967CB2';
    ctx.fillRect(ix, iy, iw, u);
    ctx.fillRect(ix, iy, u, ih);
    ctx.fillStyle = active ? '#5C4478' : '#493762';
    ctx.fillRect(ix, iy + ih - u, iw, u);
    ctx.fillRect(ix + iw - u, iy, u, ih);
    if (label) {
      text(label, ix + (iw >> 1), iy + (ih >> 1), fsz, active ? acc : '#EDE4F5');
    }
  }

  function pxPill(x, y, w, h, bg, rim, label, col, fsz) {
    var ix = x | 0, iy = y | 0, iw = w | 0, ih = h | 0;
    ctx.fillStyle = '#07050A';
    ctx.fillRect(ix - 1, iy - 1, iw + 2, ih + 2);
    ctx.fillStyle = bg;
    ctx.fillRect(ix, iy, iw, ih);
    ctx.fillStyle = rim;
    ctx.fillRect(ix, iy, iw, 2);
    ctx.fillRect(ix, iy + ih - 2, iw, 2);
    ctx.fillRect(ix, iy, 2, ih);
    ctx.fillRect(ix + iw - 2, iy, 2, ih);
    text(label, ix + (iw >> 1), iy + (ih >> 1), fsz, col);
  }

  function pxPortraitSlot(x, y, w, h, u, spr, scale, rimTop, rimBot, bg) {
    var ix = x | 0, iy = y | 0, iw = w | 0, ih = h | 0;
    ctx.fillStyle = '#07050A';
    ctx.fillRect(ix - 1, iy - 1, iw + 2, ih + 2);
    ctx.fillStyle = bg || '#171122';
    ctx.fillRect(ix, iy, iw, ih);
    ctx.fillStyle = rimTop || '#8A70A4';
    ctx.fillRect(ix, iy, iw, u);
    ctx.fillRect(ix, iy, u, ih);
    ctx.fillStyle = rimBot || '#4E3B66';
    ctx.fillRect(ix, iy + ih - u, iw, u);
    ctx.fillRect(ix + iw - u, iy, u, ih);
    if (spr) {
      var sw = spr.width * scale, sh = spr.height * scale;
      ctx.drawImage(spr, ix + ((iw - sw) >> 1), iy + ((ih - sh) >> 1), sw, sh);
    }
  }

  /* ── the art ──────────────────────────────────────────────────── */
  function mkc(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }
  function beatNum(sp) {
    if (round > 0 || sp < 0) return sp / (60 / BPM[round]);
    var s = sectionOf(sp);
    return (sp - SEC[s]) / (60 / BPM[Math.min(s, 2)]);
  }
  function beatFrac(sp) { var b = beatNum(sp); return b - Math.floor(b); }
  function isBarDownbeat(sp) {
    if (sp < 0 && sp > -INTRO) return false;
    var b = beatNum(sp), bi = Math.floor(b + 1e-6);
    if (((bi % 4) + 4) % 4 !== 0) return false;
    var bl = 60 / tempoAt(sp);
    return (b - bi) * bl < 0.14;
  }

  /* Closed shop after hours: baked once per w|h|P|won.
     Layer 1 (wallBake): coal #120F18, subtle <=1.15:1 right bricks,
     76-logical slatted plum shutter + stepped oxblood valance, pendant lamp
     with 3 static <=1.3:1 two-tone dither rings, and 24x40 wager axe on
     two brass pegs (<=1.5:1 against coal, omitted after victory).
     Layer 3 (counterBake): 60x18 shop counter drawn over Merchant's arm root. */
  var GRID_CELL = 20;    /* logical px per grid cell */
  /* deltarunesim vZ: 50px cells, two layers drifting (t*0.9)%50 and (t*0.5)%50 +25 at 30 fps; scaled 480->180 logical rows */
  var GRID_DRIFT = [10, 5.6];  /* logical px/s per layer, same in rhythm and soul phases */
  var stageCache: any = { key: '', wall: null, counter: null };
  function ensureStageBake(g) {
    var key = g.w + '|' + g.h + '|' + g.P + '|' + g.baseline + '|' + g.who[0] + '|' + (won ? 1 : 0);
    if (stageCache.key === key && stageCache.wall && stageCache.counter) return stageCache;
    var P = g.P, mx = g.who[0], base = g.baseline;
    var wall = mkc(g.w, g.h), wg = wall.getContext('2d');
    var counter = mkc(60 * P, 24 * P), cg = counter.getContext('2d');
    if (wg) {
      var R = function (lx, ly, lw, lh, col) {
        wg.fillStyle = col;
        wg.fillRect(mx + lx * P, base + ly * P, lw * P, lh * P);
      };
      /* Black battle backdrop (the scrolling magenta grid is drawn per frame in stage()) */
      wg.fillStyle = '#000000';
      wg.fillRect(0, 0, g.w, g.h);
      wg.fillStyle = '#0A0710';
      wg.fillRect(0, base, g.w, g.h - base);

      /* Baseline 4P plank band in muted counter-top tones (<= 1.4:1 against coal) */
      var pStart = Math.floor(-mx / (12 * P)) - 1, pEnd = Math.ceil((g.w - mx) / (12 * P)) + 1;
      R(pStart * 12, 0, (pEnd - pStart + 1) * 12, 1, '#261B15');
      for (var pi = pStart; pi <= pEnd; pi++) {
        R(pi * 12, 1, 11, 3, (pi & 1) ? '#1E1511' : '#221813');
        R(pi * 12 + 11, 1, 1, 3, '#140E0C');
      }

    }
    if (cg) {
      var CR = function (x, y, w, h, col) {
        cg.fillStyle = col;
        cg.fillRect(x * P, y * P, w * P, h * P);
      };
      /* 60x18 shop counter (y = 6..24 inside 60x24 canvas; till sits on top at y = 2..6) */
      CR(0, 6, 60, 1, '#B07A4A');
      CR(0, 7, 60, 1, '#8A5A32');
      for (var vx2 = 0; vx2 < 60; vx2 += 8) {
        CR(vx2, 8, 8, 2, '#8A2E40');
        CR(vx2 + 6, 8, 2, 2, '#5E1E2C');
        CR(vx2 + 2, 10, 4, 1, '#8A2E40');
      }
      for (var px2 = 0; px2 < 60; px2 += 10) {
        CR(px2, 11, 9, 12, ((px2 / 10) & 1) ? '#5A3418' : '#4E2D14');
        CR(px2 + 9, 11, 1, 12, '#2E1A0C');
        CR(px2 + 1, 13, 1, 1, '#C8A04A');
        CR(px2 + 7, 13, 1, 1, '#C8A04A');
        CR(px2 + 3 + ((px2 / 10) % 2), 18, 2, 1, '#3E2410');
      }
      CR(0, 23, 60, 1, '#2E1A0C');
      /* Till on right corner of counter */
      CR(46, 2, 8, 4, '#5A3418');
      CR(47, 2, 6, 2, '#E4C46A');
      CR(49, 1, 2, 1, '#FFE080');
    }
    /* Magenta grid, one cell larger than the screen so a wrapped offset never shows an edge */
    stageCache = { key: key, wall: wall, counter: counter };
    return stageCache;
  }

  var gridT = 0, gridLast = -1;
  function stage(g, frozen?) {
    var b = ensureStageBake(g);
    if (b.wall) ctx.drawImage(b.wall, 0, 0, g.w, g.h);
    /* the wall clock only advances while the grid is moving: the box freezes it, then it resumes where it stopped */
    var wall = performance.now() / 1000;
    if (gridLast >= 0 && !frozen) gridT += Math.min(0.25, wall - gridLast);
    gridLast = wall;
    /* Wall-clock drift: never touches song time, so the backdrop cannot change at phase handoffs.
       Drawn as rects (no texture upload); two layers like deltarunesim's vZ, second one half a cell off. */
    var T = (window as any).__NEU_GRID_T != null ? (window as any).__NEU_GRID_T : gridT;
    var P = g.P, cell = GRID_CELL * P, i, k, o;
    for (k = 1; k >= 0; k--) {
      o = (Math.floor((T * GRID_DRIFT[k]) % GRID_CELL) + (k ? GRID_CELL / 2 : 0)) % GRID_CELL * P;
      ctx.fillStyle = k ? '#210A29' : '#3A1445';
      for (i = -cell + o; i < g.w; i += cell) ctx.fillRect(i, 0, P, g.baseline);
      for (i = -cell + o; i < g.baseline; i += cell) ctx.fillRect(0, i, g.w, P);
    }
  }
  function counterFront(g) {
    var b = ensureStageBake(g);
    if (b.counter) ctx.drawImage(b.counter, g.who[0] - 30 * g.P, g.baseline - 24 * g.P, 60 * g.P, 24 * g.P);
  }

  /* Merchant on the left (behind counter), Player on the right (facing left). */
  var INKC = '#12081E';
  function merchantState(sp, t) {
    var mercHitA = hitAge(t);
    var laugh = !won && mercHitA >= 0 && mercHitA < 0.75;
    var recoilA = S.mercRecoil === undefined ? 9 : t - S.mercRecoil;
    var flinch = recoilA >= 0 && recoilA < 0.12;   /* a cast lands: 120 ms sprite-only recoil */
    var age = t - singAt[0], sing = age >= 0 && age < 0.18;
    var breath = !still() && beatFrac(sp) < 0.25 ? 1 : 0;
    var pose = 'idle', aimX = 0, aimY = 0;
    if (won) pose = 'slump';
    else if (laugh) pose = 'laugh';
    else if (S.wind > 0) {
      pose = 'raise' + S.brkI;
      if (pendingWave && pendingWave.hazards && pendingWave.hazards.length) {
        var h0 = pendingWave.hazards[0];
        aimX = h0.x - 160; aimY = h0.y - 160;
      }
    } else if (t - releaseAt >= 0 && t - releaseAt < 0.25) {
      pose = 'release';
    } else if (sing) {
      pose = 'call' + singLane[0];
    }
    return {
      pose: pose, breath: breath, sing: sing && !still(),
      flinch: flinch, slump: won, glare: S.glare, laugh: laugh && !still(),
      laughBob: laugh && !still() ? (Math.floor(mercHitA / 0.09) & 1) : 0,
      pattern: S.brkI, aimAngle: releaseAimAngle, aimX: aimX, aimY: aimY
    };
  }
  function drawMerchantLayer(g, sp, t) {
    var MD = NEU.merchantDuel;
    if (!MD) return;
    var rm = rimMerchant(g);
    if (rm && rm.travel > 0.02 && !won) return;     /* he is out on the rim */
    var P = g.P, mx = g.who[0], fy = g.baseline - 16 * P;
    var mst = merchantState(sp, t);
    var mp = MD.merchantPose(mst);
    /* Arm & prop drawn BEFORE counterFront so the counter hides the arm root */
    if (mp.secondArm) {
      MD.duelArm(ctx, Math.round(mx / P) + mp.secondArm[0], Math.round(fy / P) + mp.secondArm[1],
        Math.round(mx / P) + mp.secondArm[2], Math.round(fy / P) + mp.secondArm[3], P, '#B8923E', '#E4C46A', MD.INKC);
    }
    MD.duelArm(ctx, Math.round(mx / P) + mp.shX, Math.round(fy / P) + mp.shY,
      Math.round(mx / P) + mp.tx, Math.round(fy / P) + mp.ty, P, '#B8923E', '#E4C46A', MD.INKC);
    if (mp.prop) {
      MD.drawMerchantProp(ctx, mp.prop, Math.round(mx / P) + mp.tx, Math.round(fy / P) + mp.ty, P);
    }
    MD.drawMerchant(ctx, mx, fy, P, {
      breath: mst.breath, sing: mst.sing, flinch: mst.flinch,
      slump: mst.slump, glare: mst.glare, laugh: mst.laugh || mst.pose === 'laugh', laughBob: mst.laughBob, pupilX: mp.px, pupilY: mp.py
    });
  }
  function drawPlayerLayer(g, t) {
    var A = art(), P = g.P, MD = NEU.merchantDuel;
    var px = g.who[1], py = g.playerY;
    var mercHitA = hitAge(t);
    var frameName = won ? 'victory' : mercHitA < 0.3 ? 'hurt' : S.mode === 'break' ? 'guard' : 'idle';
    var spr = A.player && A.player[frameName];
    if (spr) {
      ctx.drawImage(spr, px - 18 * P, py - 52 * P, 36 * P, 52 * P);
    }
    /* Player press arm pointing the active hit lane for 80 ms (or held) */
    if (MD && !won && S.mode !== 'break') {
      var activeLane = -1;
      for (var l = 0; l < 4; l++) {
        if ((t - confirmAt[1][l] >= 0 && t - confirmAt[1][l] < 0.08) || keys[LANES[l]]) { activeLane = l; break; }
      }
      if (activeLane >= 0) {
        var gx0 = Math.round(px / P) - 3, gy0 = Math.round(py / P) - 24;
        var tgt = activeLane === 0 ? [-14, -24] : activeLane === 1 ? [-10, -14] : activeLane === 2 ? [-10, -38] : [10, -24];
        MD.duelArm(ctx, gx0, gy0, Math.round(px / P) + tgt[0], Math.round(py / P) + tgt[1], P, '#6F5FA6', '#8a7bc4', MD.INKC);
      }
    }
  }
  function poseAnchors() {
    var g = geom(), MD = NEU.merchantDuel;
    if (!MD) return { hasPoseAnchors: false };
    var A = art();
    var poses = ['idle', 'call0', 'call1', 'call2', 'call3', 'raise0', 'raise1', 'raise2', 'raise3', 'release', 'flinch', 'laugh', 'slump'];
    var maxDisp = 0;
    for (var i = 0; i < poses.length; i++) {
      var mp = MD.merchantPose({ pose: poses[i], breath: 0, pattern: 0 });
      if (!mp) maxDisp = 999;
    }
    var pFrames = ['idle', 'guard', 'hurt', 'victory'];
    for (var j = 0; j < pFrames.length; j++) {
      if (!A.player || !A.player[pFrames[j]] || A.player[pFrames[j]].height !== 52) maxDisp = 999;
    }
    return { hasPoseAnchors: true, maxDisp: maxDisp, merchantY: g.baseline, playerY: g.playerY };
  }

  /* hazards and chart items are authored as grids, outlined with INK, and
     baked to canvases; the axe gets 8 pre-rotated frames (no ctx.rotate on
     pixel art). */
  function gMk(w, h) { var o = [], y, x; for (y = 0; y < h; y++) { o.push([]); for (x = 0; x < w; x++) o[y].push(null); } return o; }
  function gSet(G, x, y, c) { if (y >= 0 && y < G.length && x >= 0 && x < G[0].length) G[y][x] = c; }
  function gRect(G, x, y, w, h, c) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) gSet(G, x + i, y + j, c); }
  function gDisc(G, cx, cy, r, fn) {
    for (var y = 0; y < G.length; y++) for (var x = 0; x < G[0].length; x++) {
      var dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d <= r) gSet(G, x, y, fn(dx, dy, d));
    }
  }
  function gRot(G, a, n) {
    var O = gMk(n, n), cx = (G[0].length - 1) / 2, cy = (G.length - 1) / 2, o = (n - 1) / 2, c = Math.cos(a), s = Math.sin(a), x, y;
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      var dx = x - o, dy = y - o, sx = Math.round(cx + dx * c + dy * s), sy = Math.round(cy - dx * s + dy * c);
      if (sy >= 0 && sy < G.length && sx >= 0 && sx < G[0].length) O[y][x] = G[sy][sx];
    }
    return O;
  }
  function gInk(G) {
    var w = G[0].length, h = G.length, O = gMk(w + 2, h + 2), x, y, i, j;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) O[y + 1][x + 1] = G[y][x];
    var P = gMk(w + 2, h + 2);
    for (y = 0; y < h + 2; y++) for (x = 0; x < w + 2; x++) {
      if (O[y][x]) { P[y][x] = O[y][x]; continue; }
      for (j = -1; j <= 1 && !P[y][x]; j++) for (i = -1; i <= 1; i++)
        if (O[y + j] && O[y + j][x + i]) { P[y][x] = INKC; break; }
    }
    return P;
  }
  function gBake(G) {
    var c = mkc(G[0].length, G.length), g = c.getContext && c.getContext('2d'), x, y;
    if (!g) return c;
    for (y = 0; y < G.length; y++) for (x = 0; x < G[0].length; x++) if (G[y][x]) { g.fillStyle = G[y][x]; g.fillRect(x, y, 1, 1); }
    return c;
  }
  function gStrings(rows, pal) {
    var h = rows.length, w = rows[0].length, G = gMk(w, h), r, c, ch;
    for (r = 0; r < h; r++) for (c = 0; c < w; c++) {
      ch = rows[r].charAt(c);
      if (ch !== '.' && pal[ch]) G[r][c] = pal[ch];
    }
    return gBake(G);
  }
  function flaskG(body, lite, dark, capKind) {
    var G = gMk(14, 16);
    if (capKind === 't') {
      /* Potion: wide flanged gold-trimmed stopper */
      gRect(G, 3, 0, 8, 2, '#E4C46A'); gRect(G, 5, 2, 4, 1, '#8A6040');
      gRect(G, 5, 3, 4, 3, '#C8E0F0'); gRect(G, 5, 3, 1, 3, '#FFFFFF');
    } else {
      /* Recall: tall stepped crystal spire cap */
      gRect(G, 6, 0, 2, 2, '#EBB0F7'); gRect(G, 5, 2, 4, 2, '#B892FF');
      gRect(G, 5, 4, 4, 2, '#C8E0F0'); gRect(G, 5, 4, 1, 2, '#FFFFFF');
    }
    gDisc(G, 6.5, 10, 5.5, function (dx, dy, d) { return d > 4.4 ? ((dx + dy < 0) ? lite : dark) : (dx + dy < -3 ? lite : body); });
    gSet(G, 4, 8, '#FFFFFF'); gSet(G, 4, 9, '#FFFFFF');
    return G;
  }
  var artCache: any = {};
  function art(C?, boxScale?) {
    var g = geom();
    var cPitch = C || g.C || 3;
    var bScale = boxScale || g.boxScale || 1.5;
    var key = cPitch + '|' + Math.round(bScale * 1000);
    if (artCache[key]) return artCache[key];
    var G, i, A: any = {};

    /* Bake 36x52 Player frames & 10x8 HUD head icon from merchant-duel.ts */
    var MD = NEU.merchantDuel;
    if (MD) {
      A.player = {};
      var fNames = ['idle', 'guard', 'hurt', 'victory'];
      for (i = 0; i < fNames.length; i++) {
        A.player[fNames[i]] = gStrings(MD.PLAYER_FRAMES[fNames[i]], MD.PLAYER_PAL);
      }
    }
    A.head = gStrings([
      '..kkkkkk..',
      '.khHhhhhk.',
      '.khsssssk.',
      '.kewssssk.',
      '.keessssk.',
      '..kSSSSk..',
      '..kccCck..',
      '...kkkk...'
    ], MD ? MD.PLAYER_PAL : { k: INKC, h: '#241d2e', H: '#3a2f4a', s: '#E8DCC8', S: '#c9b9a2', e: '#241d2e', w: '#FFFFFF', c: '#6F5FA6', C: '#8a7bc4' });

    var mPal = {
      k: INKC, G: '#E4C46A', g: '#B8923E', r: '#8A2E40', R: '#5E1E2C', B: '#FFE080',
      s: '#E8DCC8', S: '#C9B9A2', e: '#241D2E', m: '#4E2D14', c: '#5A3418', F: '#FF6B7A'
    };
    A.merchHead = gStrings([
      '..kkkkkkkk..',
      '..kGGGGggk..',
      '..kGGGGggk..',
      '..krrBBrRk..',
      '.kGGGGGGGGk.',
      '..kkkkkkkk..',
      '..kssssssk..',
      '..keesssek..',
      '..ksSSSSsk..',
      '..kmmmmmmk..',
      '.kggccccggk.',
      '.kkkkkkkkkk.'
    ], mPal);
    A.merchGlare = gStrings([
      '..kkkkkkkk..',
      '..kGGGGggk..',
      '..kGGGGggk..',
      '..krrBBrRk..',
      '.kGGGGGGGGk.',
      '..kkkkkkkk..',
      '..kesSSsek..',
      '..kFesssFk..',
      '..ksSSSSsk..',
      '..kmmmmmmk..',
      '.kggccccggk.',
      '.kkkkkkkkkk.'
    ], mPal);
    A.soulIcon = gStrings([
      '.kkk...kkk.',
      'kRRRk.kRRRk',
      'kRWRkkkRRRk',
      'kRRRRRRRRRk',
      'kRRRRRRRRRk',
      '.kRRRRRRRk.',
      '..kRRRRRk..',
      '...kRRRk...',
      '....kRk....',
      '.....k.....'
    ], { k: INKC, R: '#E23B55', W: '#FFBAC6' });
    A.boltIcon = gStrings([
      '...kkkkk.',
      '..kBBBBk.',
      '.kBWBBk..',
      'kBBBBkkk.',
      'kBWBBBBBk',
      '.kkkkBBk.',
      '..kBBBk..',
      '.kBBkk...',
      'kBBk.....',
      'kkk......'
    ], { k: INKC, B: '#B8E6FF', W: '#FFFFFF' });

    /* Hit-core policy: bake each hazard per (C, boxScale) so its solid
       non-contour core lands within -1..+2 CSS px of s * HAZARD_RADIUS. */
    var coinD = Math.max(8, Math.ceil((2 * bScale * HAZARD_RADIUS.coin) / cPitch));
    var coinR = (coinD - 1) / 2;
    G = gMk(coinD, coinD);
    gDisc(G, coinR, coinR, coinR + (coinD === 12 ? 0.9 : 0.7), function (dx, dy, d) {
      if (d > coinR - 0.9) return dx + dy < 0 ? '#FFE35A' : '#6A4A08';
      return '#C89A1A';
    });
    var mid = Math.max(2, (coinD >> 1) - 1);
    gRect(G, mid, mid, 2, 2, INKC);
    gSet(G, 2, 2, '#FFF6C0'); gSet(G, 3, 2, '#FFF6C0');
    A.coin = gBake(gInk(G));

    /* Bottle: inscribed disc diameter = non-contour width */
    var botW = Math.max(8, Math.round((2 * bScale * HAZARD_RADIUS.bottle) / cPitch));
    var botH = Math.max(14, Math.round(botW * 1.8));
    G = gMk(botW, botH);
    var neckW = Math.max(4, Math.floor(botW * 0.45)), neckX = (botW - neckW) >> 1;
    gRect(G, neckX, 0, neckW, 2, '#8A6040'); gRect(G, neckX, 0, neckW, 1, '#B08A60');
    gRect(G, neckX, 2, neckW, 3, '#4A8A5A'); gRect(G, neckX, 2, 1, 3, '#8AC8A0');
    gRect(G, 1, 5, botW - 2, 2, '#4A8A5A');
    gRect(G, 0, 7, botW, botH - 7, '#4A8A5A');
    gRect(G, 1, 7, 2, botH - 8, '#8AC8A0');
    gRect(G, botW - 1, 7, 1, botH - 7, '#2A5A3A');
    gRect(G, 0, botH - 1, botW, 1, '#2A5A3A');
    gRect(G, 1, 9, botW - 2, Math.max(3, botH - 13), '#E8DCC0');
    gRect(G, 2, 10, Math.max(2, botW - 4), 1, '#8A7A5A');
    A.bottle = gBake(gInk(G));

    /* Axe: blade-tip reach from center = round(s * 12 / C), bounded within radius axeReach */
    var axeReach = Math.max(5, Math.round((bScale * HAZARD_RADIUS.axe) / cPitch));
    var axeBox = axeReach * 2 + 1;
    G = gMk(axeBox, axeBox);
    var ac = axeReach;
    gRect(G, ac - 1, ac - axeReach + 1, 2, axeReach * 2 - 2, '#8A5A32');
    gRect(G, ac, ac - axeReach + 1, 1, axeReach * 2 - 2, '#5A3418');
    gRect(G, ac - 2, ac - axeReach + 1, 3, 4, '#5A6470');
    for (var ay = ac - axeReach + 1; ay <= ac - 1; ay++) {
      var dyA = ac - ay;
      var maxCircleX = Math.floor(Math.sqrt(Math.max(0, axeReach * axeReach - dyA * dyA)));
      var curveX = Math.max(2, axeReach - Math.abs(ay - (ac - (axeReach >> 1))));
      var bx = Math.min(ac + maxCircleX, ac + curveX, axeBox - 1);
      gRect(G, ac, ay, bx - ac + 1, 1, ay > ac - 2 ? '#5A6470' : '#9AA0A8');
      gSet(G, bx, ay, '#E4E4EC');
    }
    A.axe = [];
    var rotBox = axeBox + 4;
    for (i = 0; i < 8; i++) A.axe.push(gBake(gInk(gRot(G, i * Math.PI / 4, rotBox))));

    /* Wisp: violet core with a pale 2-texel heart */
    var wispD = Math.max(9, Math.round((2 * bScale * HAZARD_RADIUS.wisp + 1.6) / cPitch));
    var wispR = (wispD - 1) / 2;
    G = gMk(wispD, wispD);
    gDisc(G, wispR, wispR, wispR + 0.7, function (dx, dy, d) {
      if (d > wispR - 0.9) return dx + dy < 0 ? '#D08AF0' : '#3A1050';
      return dx + dy < -1 ? '#C24AE0' : '#7A2A9E';
    });
    var wmid = Math.max(2, (wispD >> 1) - 1);
    gRect(G, wmid, wmid, 2, 2, '#F4D8FF');
    A.wisp = gBake(gInk(G));
    if (!sheet) buildSheet();
    A.sheet = sheet;

    /* Chart items */
    G = gMk(14, 16); gDisc(G, 6.5, 9.5, 5.5, function (dx, dy) { return dx + dy < -4 ? '#4A3A66' : '#1A1020'; });
    gRect(G, 6, 2, 2, 3, '#8A6040'); gSet(G, 8, 1, '#FFD34E'); gSet(G, 9, 0, '#E04A6B'); gSet(G, 7, 0, '#FFD34E');
    A.bomb = gBake(gInk(G));
    A.potion = gBake(gInk(flaskG('#E04A6B', '#F7A0B0', '#751C33', 't')));
    A.recall = gBake(gInk(flaskG('#4AC2E0', '#B0EBF7', '#1C5E75', 'spire')));
    G = gMk(14, 16);
    gDisc(G, 6.5, 8, 6.5, function (dx, dy) { return dy > 0 ? null : (dx + dy < -5 ? '#F7A0B0' : (dx + dy > 3 ? '#751C33' : '#E04A6B')); });
    gSet(G, 4, 4, '#EDE7DE'); gSet(G, 5, 4, '#EDE7DE'); gSet(G, 9, 5, '#EDE7DE'); gSet(G, 8, 3, '#EDE7DE'); gSet(G, 3, 6, '#EDE7DE');
    gRect(G, 5, 9, 4, 6, '#EDE7DE'); gRect(G, 8, 9, 1, 6, '#C9B9A2'); gRect(G, 5, 9, 4, 1, '#C9B9A2');
    A.mushroom = gBake(gInk(G));

    artCache[key] = A;
    return A;
  }
  function itemIcon(kind, lane, x, y, s) {
    var A = art(), spr = kind === 'axe' ? A.axe[0] : A[kind];
    if (!spr) { ctx.fillStyle = '#FF00FF'; ctx.fillRect(x, y, N * s, N * s); return; }
    var u = Math.max(1, Math.min(s, Math.floor((N * s) / Math.max(spr.width, spr.height))));
    var w = spr.width * u, h = spr.height * u;
    ctx.drawImage(spr, Math.round(x + (N * s - w) / 2), Math.round(y + (N * s - h) / 2), w, h);
  }
  /* Hazard sprites and telegraphs projected to screen and blitted at integer C. */
  function chevronC(sx, sy, dx, dy, sz, C, col) {
    ctx.fillStyle = col;
    if (dy > 0) {
      ctx.fillRect(sx - sz * C, sy - sz * C, sz * 2 * C, C);
      ctx.fillRect(sx - (sz - 1) * C, sy - (sz - 1) * C, Math.max(1, (sz - 1) * 2) * C, C);
      ctx.fillRect(sx - C, sy - (sz - 2) * C, 2 * C, C);
    } else if (dx !== 0) {
      var s = dx > 0 ? 1 : -1;
      ctx.fillRect(sx - s * 2 * C, sy - sz * C, C, sz * 2 * C);
      ctx.fillRect(sx - s * C, sy - (sz - 1) * C, C, Math.max(1, (sz - 1) * 2) * C);
      ctx.fillRect(sx, sy - C, C, 2 * C);
    }
  }
  function drawTelegraphs(g, list) {
    if (!list || !list.length) return;
    var C = g.C, bx = g.boxX, by = g.boxY, bs = g.boxSize, sc = g.boxScale;
    ctx.globalAlpha = 1;
    for (var i = 0; i < list.length; i++) {
      var tl = list[i];
      if (tl.kind === 'col') {
        var cx = Math.round(bx + tl.x * sc);
        ctx.fillStyle = tl.col;
        for (var y = by + 4 * C; y < by + bs - 4 * C; y += 6 * C) {
          ctx.fillRect(cx - (C >> 1), y, C, 4 * C);
        }
        chevronC(cx, by + 4 * C, 0, 1, 2, C, tl.col);
        chevronC(cx, by + 8 * C, 0, 1, 2, C, tl.col);
        chevronC(cx, by + 12 * C, 0, 1, 2, C, tl.col);
      } else if (tl.kind === 'axeCol') {
        var ax = Math.round(bx + tl.x * sc);
        ctx.fillStyle = tl.col;
        for (var y2 = by + 5 * C; y2 < by + bs - 4 * C; y2 += 4 * C) {
          ctx.fillRect(ax - (C >> 1), y2, C, 2 * C);
        }
        ctx.fillRect(ax - 2 * C, by + 2 * C, 5 * C, C);
        ctx.fillRect(ax - (C >> 1), by + 3 * C, C, 2 * C);
      } else if (tl.kind === 'row') {
        var ry = Math.round(by + tl.y * sc);
        ctx.fillStyle = tl.col;
        for (var x = bx + 4 * C; x < bx + bs - 4 * C; x += 6 * C) {
          ctx.fillRect(x, ry - (C >> 1), 4 * C, C);
        }
        chevronC(tl.side ? bx + bs - 4 * C : bx + 4 * C, ry, tl.side ? -1 : 1, 0, 2, C, tl.col);
      } else if (tl.kind === 'edge') {
        chevronC(tl.side ? bx + bs - 4 * C : bx + 4 * C, Math.round(by + tl.y * sc), tl.side ? -1 : 1, 0, 2, C, tl.col);
      } else if (tl.kind === 'lob') {
        chevronC(tl.side ? bx + bs - 4 * C : bx + 4 * C, Math.round(by + tl.y * sc), tl.side ? -1 : 1, 0, 2, C, tl.col);
        ctx.fillStyle = tl.col;
        var lx0 = tl.x0 !== undefined ? tl.x0 : (tl.side ? ARENA_SIZE + RIM : -RIM);
        var ly0 = tl.y0 !== undefined ? tl.y0 : tl.y;
        var lvx = tl.vx || 0, lvy = tl.vy || -210;
        var hdt = (1 / 60) * (NEU.boss ? NEU.boss.mul('bulletSpeed') : 1) * projStepScale(g);
        var sx = lx0, sy = ly0;
        for (var step = 1; step <= 600 && sy < BOTTLE_FLOOR; step++) {
          sx += lvx * hdt; sy += lvy * hdt; lvy += 280 * hdt;
          if (step % 6 === 0 && sy >= 0 && sy < BOTTLE_FLOOR) {
            ctx.fillRect(Math.round(bx + sx * sc) - C, Math.round(by + sy * sc) - C, 2 * C, 2 * C);
          }
        }
        /* 5x5-texel X at landing */
        var landX = Math.round(bx + sx * sc), landY = Math.round(by + BOTTLE_FLOOR * sc);
        ctx.fillStyle = '#EDE7DE';
        for (var xd = -2; xd <= 2; xd++) {
          ctx.fillRect(landX + xd * C - (C >> 1), landY + xd * C - (C >> 1), C, C);
          ctx.fillRect(landX + xd * C - (C >> 1), landY - xd * C - (C >> 1), C, C);
        }
      } else if (tl.kind === 'zigzag') {
        var zx = Math.round(bx + tl.x * sc);
        ctx.fillStyle = tl.col;
        for (var zi = 0; by + (zi + 1) * 4 * C < by + bs; zi++) {
          var zoff = (zi & 1) ? C : -C;
          ctx.fillRect(zx + zoff, by + zi * 4 * C, C, 3 * C);
        }
      } else if (tl.kind === 'ring') {
        var ox = Math.round(bx + tl.x * sc), oy = Math.round(by + tl.y * sc);
        /* Cream pixel ring of radius 14 local */
        ctx.fillStyle = '#FFF3DC';
        var rn = 32;
        for (var q = 0; q < rn; q++) {
          var qa = (q * Math.PI * 2) / rn;
          ctx.fillRect(Math.round(ox + Math.cos(qa) * 14 * sc - C / 2), Math.round(oy + Math.sin(qa) * 14 * sc - C / 2), C, C);
        }
        /* 8 spokes along committed axe velocities: 20 local at 95/s, 32 local at 145/s */
        for (var k = 0; k < 8; k++) {
          var ang = tl.aim + (k - 1) * Math.PI / 4;
          var len = (k & 1) ? 32 : 20;
          ctx.fillStyle = (k & 1) ? '#FFD34E' : tl.col;
          for (var rr = 14; rr <= 14 + len; rr += 2) {
            ctx.fillRect(Math.round(ox + Math.cos(ang) * rr * sc - C / 2), Math.round(oy + Math.sin(ang) * rr * sc - C / 2), C, C);
          }
        }
        if (tl.wispAngle !== undefined) {
          ctx.fillStyle = '#C24AE0';
          for (var wr = 14; wr <= 24; wr += 2) {
            ctx.fillRect(Math.round(ox + Math.cos(tl.wispAngle) * wr * sc - C / 2), Math.round(oy + Math.sin(tl.wispAngle) * wr * sc - C / 2), C, C);
          }
        }
      } else if (tl.kind === 'wall') {
        var sxEdge = tl.side ? bx + bs - 2 * C : bx;
        for (var k2 = 0; k2 < tl.ns; k2++) {
          var sy0 = Math.round(by + k2 * tl.sh * sc);
          var cellH = Math.max(2 * C, Math.round(tl.sh * sc) - 2);
          if (k2 === tl.gap || k2 === tl.gap + 1) {
            /* Hollow cells on BOTH edges */
            ctx.fillStyle = '#7BE38A';
            for (var exEdge = 0; exEdge < 2; exEdge++) {
              var hx0 = exEdge ? bx + bs - 3 * C : bx;
              ctx.fillRect(hx0, sy0 + 1, 3 * C, C);
              ctx.fillRect(hx0, sy0 + cellH - C, 3 * C, C);
              ctx.fillRect(exEdge ? bx + bs - C : bx, sy0 + 1, C, cellH);
            }
          } else {
            ctx.fillStyle = '#E04A6B';
            ctx.fillRect(sxEdge, sy0 + 1, 2 * C, cellH);
          }
        }
        /* 1-texel corridor guides on a 50% checker */
        var gy0 = Math.round(by + tl.gap * tl.sh * sc);
        var gy1 = Math.round(by + (tl.gap + 2) * tl.sh * sc) - C;
        ctx.fillStyle = '#7BE38A';
        for (var gx = bx + 3 * C; gx < bx + bs - 3 * C; gx += 2 * C) {
          ctx.fillRect(gx, gy0, C, C);
          ctx.fillRect(gx, gy1, C, C);
        }
      }
    }
  }
  function drawHazardOne(g, hz) {
    var A = art(), C = g.C, spr;
    var sx = Math.round(g.boxX + hz.x * g.boxScale), sy = Math.round(g.boxY + hz.y * g.boxScale);
    if (hz.broke) {
      ctx.fillStyle = INKC; ctx.fillRect(sx - 3 * C, sy - C, 6 * C, 2 * C);
      ctx.fillStyle = '#4A8A5A'; ctx.fillRect(sx - 2 * C, sy, 2 * C, C);
      ctx.fillStyle = '#8AC8A0'; ctx.fillRect(sx + C, sy - C, C, C);
      return;
    }
    if (hz.kind === 'coin') spr = A.coin;
    else if (hz.kind === 'axe') spr = A.axe[((hz.spin / (Math.PI / 4)) | 0) & 7];
    else if (hz.kind === 'wisp') spr = A.wisp;
    else spr = A.bottle;
    var w = spr.width * C, h = spr.height * C;
    ctx.drawImage(spr, Math.round(sx - w / 2), Math.round(sy - h / 2), w, h);
  }
  function drawHazards(g) {
    for (var hi = 0; hi < S.hazards.length; hi++) drawHazardOne(g, S.hazards[hi]);
  }
  function drawImpactStar(g, x, y) {
    var C = g.C, sx = Math.round(g.boxX + x * g.boxScale), sy = Math.round(g.boxY + y * g.boxScale);
    /* 5x5-texel impact star at C */
    ctx.fillStyle = '#FFE88A';
    ctx.fillRect(sx - 2 * C - (C >> 1), sy - (C >> 1), 5 * C, C);
    ctx.fillRect(sx - (C >> 1), sy - 2 * C - (C >> 1), C, 5 * C);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(sx - C, sy - C, 2 * C, 2 * C);
  }

  function hudFonts(P) {
    return {
      u: P >= 6 ? 3 : 2,
      sm: P <= 4 ? 16 : 20,
      md: P <= 3 ? 16 : P === 4 ? 18 : 26,
      lg: P <= 3 ? 16 : P === 4 ? 20 : 30
    };
  }

  var SOUL_HINTS = [
    'Read the overhead lanes — step into the open column.',
    'Watch the dotted bottle arcs — clear the landing X marks.',
    'Count the 8 axe spokes — weave between fast and slow blades.',
    'Spot the green gap on the rim — cross through the coin wall.'
  ];
  var SOUL_HINTS_SHORT = [
    'Step clear of the overhead drop lanes.',
    'Dodge bottle arcs & landing X marks.',
    'Weave between the 8 axe spokes.',
    'Cross through the green wall gap.'
  ];

  /* ── Merchant HUD: bare receptors, a TP strip, one style bar, a dialogue lozenge, the song counter ──
     Every painter reads a design-space rect from geom() (design 1280x720 x k), so nothing here moves with a shake. */
  var HIT_NONE = 9;                        /* S.mercHit's resting stamp: not a hit */
  var lossFx: any = null, lastPct = -1, fullUntil = -9, overAt = -9, hitSeen: any = null;
  var pressAt = [-1, -1, -1, -1], popShown: any = null, popSeen = -1;
  var GRADE_COL = { 'D': '#E04A6B', 'C': '#C8B6D8', 'B': '#4AC2E0', 'A': '#7BE38A', 'S': '#FFD34E', 'S+': '#FF9A3D' };
  var ATLAS_FRAME = 0.055;                 /* s per frame of the two-frame press and confirm actions */
  function stylePctNow() { return S.stylePct != null ? S.stylePct : Math.max(0, S.health * 50); }
  function tpNow() { return Math.max(0, Math.min(100, Math.round(S.tp || 0))); }
  function gradeOf(p) { return p >= 400 ? 'S+' : p >= 300 ? 'S' : p >= 200 ? 'A' : p >= 100 ? 'B' : p >= 50 ? 'C' : 'D'; }
  function clamp01(u) { return u < 0 ? 0 : u > 1 ? 1 : u; }
  function easeOut3(u) { return 1 - Math.pow(1 - clamp01(u), 3); }
  function easeIO(u) { u = clamp01(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  /* an accepted soul contact; D may publish S.hitAt, otherwise soulHit's stamp is the event */
  function hitStamp() { var h = S.hitAt !== undefined ? S.hitAt : S.mercHit; return h === undefined || h === HIT_NONE ? null : h; }
  function hitAge(t) { var h = hitStamp(); return h === null ? 9 : t - h; }
  /* one laugh per accepted contact; the first look at a run only records the stamp */
  function observeHit() {
    var h = hitStamp();
    if (hitSeen === null) { hitSeen = h === null ? -1 : h; return; }
    if (h !== null && h !== hitSeen) { hitSeen = h; if (NEU.rhythm && NEU.rhythm.playChuckle) NEU.rhythm.playChuckle(); }
  }
  function shakeScale() { var st = NEU.settings; return st && st.shake ? 0 : st && typeof st.shakePct === 'number' ? st.shakePct / 100 : 1; }
  function flashOff() { return !!((NEU.juice && NEU.juice.noFlash) || (NEU.settings && (NEU.settings.flash || NEU.settings.photosensitive))); }
  function textScale() { var c = document.documentElement.classList; return c.contains('text-xl') ? 1.5 : c.contains('text-lg') ? 1.25 : 1; }
  function gilt() { return !!(NEU.merchantRewards && NEU.merchantRewards.trim && NEU.merchantRewards.trim() === 'gilt'); }
  /* a row-sliced solid: left/right edge as a function of the row, for tapers and diamonds */
  function slab(x, y, h, step, edges, col) {
    ctx.fillStyle = col;
    for (var yy = 0; yy < h; yy += step) {
      var e = edges(yy + (step >> 1)), hh = Math.min(step, h - yy);
      if (e[1] > e[0]) ctx.fillRect(Math.round(x + e[0]), y + yy, Math.round(e[1] - e[0]), hh);
    }
  }
  function diamond(cx, cy, r, col) {
    var st = Math.max(2, r >> 3);
    slab(cx - r, cy - r, 2 * r, st, function (yy) { var d = Math.abs(yy - r); return [d, 2 * r - d]; }, col);
  }

  /* far-left TP strip: dark maroon track, orange fill growing up, pale edge at the boundary */
  function drawTP(g, t) {
    var T = g.tp, k = g.k, tp = tpNow(), st = Math.max(2, Math.round(2 * k)), b = Math.max(2, Math.round(2 * k));
    var wAt = function (yy) { return T.w * (1 - 0.22 * Math.max(0, Math.min(T.h, yy)) / T.h); };
    var fillH = Math.round(T.h * tp / 100), edgeY = T.h - fillH;
    slab(T.x - b, T.y - b, T.h + 2 * b, st, function (yy) { return [0, wAt(yy - b) + 2 * b]; }, '#1A0508');
    slab(T.x, T.y, T.h, st, function (yy) { return [0, wAt(yy)]; }, '#5C1018');
    if (fillH > 0) {
      slab(T.x, T.y + edgeY, fillH, st, function (yy) { return [0, wAt(edgeY + yy)]; }, '#F5A03C');
      slab(T.x + Math.round(2 * k), T.y + edgeY, fillH, st, function (yy) { return [0, Math.max(2, Math.round(4 * k))]; }, '#FFC775');
      slab(T.x, T.y + edgeY, Math.max(2, Math.round(2 * k)), 1, function (yy) { return [0, wAt(edgeY)]; }, '#FFE9C2');
    }
    var tx = T.x + T.w + Math.round(8 * k), amber = '#FFC775';
    text('TP', tx, T.y + Math.round(14 * k), Math.round(20 * k), amber, 'left');
    text(String(tp), tx, T.y + Math.round(48 * k), Math.round(34 * k), tp >= 100 ? '#FFE9C2' : '#F5E9E0', 'left');
    text('%', tx, T.y + Math.round(80 * k), Math.round(22 * k), amber, 'left');
    if (S.castReady) {            /* readiness is a marker AND words, and only while a cast is possible */
      diamond(T.x + (T.w >> 1), T.y - Math.round(18 * k), Math.max(4, Math.round(7 * k)), '#FFD34E');
      text('[' + (S.castKey || 'C') + '] CAST', T.x, T.y + T.h + Math.round(22 * k), Math.round(15 * k), '#FFD34E', 'left');
    }
  }

  /* bottom style bar: one track, the grade in the leading diamond, five banked notches */
  function drawStyleBar(g, t) {
    var B = g.bar, k = g.k, pct = Math.max(0, Math.min(500, stylePctNow()));
    var ha = hitAge(t), sx = 0, i;
    if (ha >= 0 && ha < 0.19) {
      var kick = ha < 0.04 ? 12 : ha < 0.085 ? -10 : ha < 0.135 ? 7 : -4;
      sx = Math.round(kick * k * shakeScale());
    }
    if (lastPct >= 0 && pct < lastPct - 0.001 && lastPct - pct <= 40) {
      lossFx = { from: lossFx && t - lossFx.at < 0.2 ? Math.max(lossFx.from, lastPct) : lastPct, to: pct, at: t, hit: ha < 0.2 };
    }
    if (pct % 100 === 0 && pct > 0 && pct > lastPct && lastPct >= 0) fullUntil = t + 0.12;
    lastPct = pct;
    var blast = t - overAt < 0.5;
    var shown = blast ? 500 : pct, tier = Math.min(5, Math.floor(shown / 100));
    var frac = (blast || t < fullUntil || shown >= 500) ? 1 : (shown - tier * 100) / 100;
    var grade = gradeOf(shown), col = GRADE_COL[grade], trim = gilt() ? '#E4C46A' : '#8A7BA8';
    var x0 = B.x + sx, y0 = B.y, w = B.w, h = B.h, c = Math.max(3, Math.round(6 * k));
    /* plate with chamfered corners */
    ctx.fillStyle = '#07050A'; ctx.fillRect(x0 + c, y0, w - 2 * c, h); ctx.fillRect(x0, y0 + c, w, h - 2 * c);
    ctx.fillStyle = trim; ctx.fillRect(x0 + c, y0 + 1, w - 2 * c, 2); ctx.fillRect(x0 + c, y0 + h - 3, w - 2 * c, 2);
    ctx.fillRect(x0 + 1, y0 + c, 2, h - 2 * c); ctx.fillRect(x0 + w - 3, y0 + c, 2, h - 2 * c);
    ctx.fillStyle = '#161022'; ctx.fillRect(x0 + c, y0 + 3, w - 2 * c, h - 6); ctx.fillRect(x0 + 3, y0 + c, w - 6, h - 2 * c);
    /* leading diamond: the live grade */
    var dr = Math.round(24 * k), dcx = x0 + Math.round(32 * k), dcy = y0 + (h >> 1);
    diamond(dcx, dcy, dr + 3, '#07050A'); diamond(dcx, dcy, dr, trim); diamond(dcx, dcy, dr - 3, '#1B1226'); diamond(dcx, dcy, dr - 6, col);
    if (gilt()) { var sd = Math.max(2, Math.round(3 * k)); ctx.fillStyle = '#FFF2C4'; ctx.fillRect(dcx - (sd >> 1), dcy - dr - sd, sd, sd); ctx.fillRect(dcx - (sd >> 1), dcy + dr, sd, sd); }
    text(grade, dcx, dcy, Math.round((grade === 'S+' ? 20 : 26) * k), '#120F18');
    /* label, absolute value */
    var lx = x0 + Math.round(68 * k), rx = x0 + w - Math.round(22 * k);
    text('STYLE', lx, y0 + Math.round(14 * k), Math.round(14 * k), '#C8B6D8', 'left');
    text(Math.round(shown) + '%', rx, y0 + Math.round(14 * k), Math.round(18 * k), '#F5E9E0', 'right');
    /* track */
    var tx = lx, ty = y0 + Math.round(25 * k), tw = rx - lx, th = Math.max(8, Math.round(18 * k));
    ctx.fillStyle = '#07050A'; ctx.fillRect(tx - 2, ty - 2, tw + 4, th + 4);
    ctx.fillStyle = '#2A1D3A'; ctx.fillRect(tx, ty, tw, th);
    var fw = Math.round(tw * frac);
    if (fw > 0) {
      ctx.fillStyle = col; ctx.fillRect(tx, ty, fw, th);
      ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = 0.35; ctx.fillRect(tx, ty, fw, Math.max(2, th >> 2)); ctx.globalAlpha = 1;
    }
    /* what was just lost: white glint 35 ms, red 100 ms, then the pale ghost settles by 550 ms */
    if (lossFx) {
      var la = t - lossFx.at;
      if (la > 0.55 || la < 0) lossFx = null;
      else {
        var tierTo = Math.min(5, Math.floor(lossFx.to / 100));
        var lo = (lossFx.to - tierTo * 100) / 100, hi = Math.floor(lossFx.from / 100) > tierTo ? 1 : (lossFx.from - tierTo * 100) / 100;
        var lxp = tx + Math.round(tw * lo), lwp = Math.max(3, Math.round(tw * (hi - lo)));
        if (la < 0.035) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(lxp, ty - 2, lwp, th + 4); }
        else if (la < 0.135) { ctx.fillStyle = '#FF3B4E'; ctx.fillRect(lxp, ty, lwp, th); }
        else { ctx.globalAlpha = 1 - (la - 0.135) / 0.415; ctx.fillStyle = '#FFF1D6'; ctx.fillRect(lxp, ty, lwp, th); ctx.globalAlpha = 1; }
        if ((flashOff() || shakeScale() === 0) && lossFx.hit) text('-' + Math.round(lossFx.from - lossFx.to), rx - Math.round(76 * k), y0 + Math.round(14 * k), Math.round(18 * k), '#FF8CA3', 'right');
      }
    }
    /* five fixed notches: one lights per completed 100-point tier */
    var ns = Math.max(4, Math.round(8 * k)), ny = y0 + Math.round(48 * k);
    for (i = 0; i < 5; i++) {
      var nx = tx + Math.round(tw * (i + 0.5) / 5) - (ns >> 1), lit = shown >= (i + 1) * 100 && !(t < fullUntil && shown === (i + 1) * 100);
      ctx.fillStyle = '#07050A'; ctx.fillRect(nx - 1, ny - 1, ns + 2, ns + 2);
      ctx.fillStyle = lit ? '#FFD34E' : '#2A1D3A'; ctx.fillRect(nx, ny, ns, ns);
    }
  }

  /* 500%: the bar bursts. Gated by the user's flash, particle and motion settings independently. */
  function drawOvercharge(g, t, pct) {
    if (overAt < 0 && pct >= 500) overAt = t;
    if (overAt < 0) return;
    var age = t - overAt;
    if (age > 1.2) { if (pct < 500) overAt = -9; return; }
    var B = g.bar, k = g.k, cx = B.x + (B.w >> 1), cy = B.y + (B.h >> 1), i;
    if (!still() && !(NEU.settings && NEU.settings.particles)) {
      var cap = NEU.settings && NEU.settings.particleCap ? NEU.settings.particleCap : 500, n = cap < 200 ? 12 : 28;
      for (i = 0; i < n; i++) {
        var a = i * 2.399963, d = Math.pow(age, 0.6) * (330 + (i % 5) * 60) * k, sz = Math.max(3, Math.round((5 + (i % 4) * 3) * k));
        ctx.globalAlpha = Math.max(0, 1 - age / 1.1);
        ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : i % 3 === 1 ? '#FFD34E' : '#FF9A3D';
        ctx.fillRect(Math.round(cx + Math.cos(a) * d * 1.6), Math.round(cy + Math.sin(a) * d * 0.9), sz, sz);
      }
      ctx.globalAlpha = 1;
    }
    if (!still() && !flashOff() && age < 0.25) { ctx.globalAlpha = 0.5 * (1 - age / 0.25); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1; }
    ctx.globalAlpha = Math.max(0, Math.min(1, (1.1 - age) / 0.3));
    var sc = still() ? 1 : 1 + 0.25 * (1 - easeOut3(age / 0.2));
    text('OVERCHARGE', g.boxCx, g.boxCy - Math.round(14 * k), Math.round(40 * k * sc), '#FFD34E');
    text('500%', g.boxCx, g.boxCy + Math.round(30 * k), Math.round(56 * k * sc), '#FFFFFF');
    ctx.globalAlpha = 1;
  }

  /* the Merchant's line, in a lozenge at the upper left (the DOM #fnfMsg mirrors the same text for screen readers) */
  function drawDialogue(g, sp, t) {
    var x = g.hudX, y = g.dlgY, w = g.hudW, h = g.dlgH, k = g.k, taper = Math.round(h * 0.34), st = 2, bw = 3;
    var edge = function (inset) { return function (yy) { var d = Math.abs(yy - h / 2) / (h / 2); return [taper * d + inset, w - taper * d - inset]; }; };
    slab(x, y, h, st, edge(0), S.glare ? '#E04A6B' : '#A88EC2');
    slab(x, y + bw, h - 2 * bw, st, function (yy) { return edge(bw)(yy + bw); }, '#140F1D');
    var str = S.mode === 'break' ? SOUL_HINTS_SHORT[Math.max(0, Math.min(3, S.brkI >= 0 ? S.brkI : 0))] : (S.taunt || (TAUNT[round] && TAUNT[round][0]) || '');
    if (!str) return;
    var fs = Math.round(17 * k * textScale()), innerW = w - 2 * taper - 2 * bw - Math.round(8 * k), lines, lh;
    for (;;) {
      var ff = fs + 'px "Determination Mono","Determination Sans","Pixelify Sans",monospace';
      ctx.font = ff; lastFontCtx = ctx; lastFont = ff;
      var words = str.split(' '), cur = '';
      lines = [];
      for (var wi = 0; wi < words.length; wi++) {
        var tryS = cur ? cur + ' ' + words[wi] : words[wi];
        if (cur && ctx.measureText(tryS).width > innerW) { lines.push(cur); cur = words[wi]; } else cur = tryS;
      }
      lines.push(cur);
      lh = Math.round(fs * 1.15);
      if (lines.length * lh <= h - 2 * bw - 4 || fs <= 11) break;
      fs--;
    }
    var ty0 = y + (h >> 1) - ((lines.length - 1) * lh) / 2;
    for (var li = 0; li < lines.length; li++) text(lines[li], x + (w >> 1), ty0 + li * lh, fs, S.glare ? '#FF8CA3' : '#F5E9E0');
  }

  /* top-right: which of the three required songs this is */
  function drawCounter(g) {
    var C = g.ctr, r = C.h >> 1, cx = C.x + (C.w >> 1), cy = C.y + r, k = g.k, trim = gilt() ? '#E4C46A' : '#8A7BA8';
    diamond(cx, cy, r + 2, '#07050A'); diamond(cx, cy, r, trim); diamond(cx, cy, r - 3, '#161022');
    text(round >= 3 ? 'ENC' : (round + 1) + '/3 · three songs, in order', cx, cy, Math.round((round >= 3 ? 14 : 11) * k), '#F5E9E0');
  }

  /* bare Week 6 glyphs: kind 0 static, 1 note, 2 press, 3 confirm; ph = seconds into a two-frame action */
  function atlasImg() { var sh = NEU.sheets && NEU.sheets.fnfArrows; return sh && NEU.sheetReady ? NEU.sheetReady(sh) : null; }
  function endsImg() { var sh = NEU.sheets && NEU.sheets.fnfEnds; return sh && NEU.sheetReady ? NEU.sheetReady(sh) : null; }
  function glyph(kind, l, x, y, s, ph?) {
    var im = atlasImg();
    if (!im) { arrow([0, 3, 1, 2][kind], l, x, y, s); return; }      /* the procedural sheet until the PNG decodes */
    var row = kind < 2 ? kind : (kind === 2 ? 1 : 3) + (Math.floor(Math.max(0, ph || 0) / ATLAS_FRAME) & 1);
    ctx.drawImage(im, l * N, row * N, N, N, x, y, N * s, N * s);
  }
  /* a hold's sustain: the 9 px body tiles under its head, one 9 px cap at the free end */
  function holdTail(x, head, from, to, ye, l, s) {
    var im = endsImg();
    if (!im) { tail(x, head, from, to, l, s); return; }
    var bw = 9 * s, bx = x + ((N * s - bw) >> 1), th = 6 * s, capY = ye - th, y1 = Math.min(to, capY);
    for (var k = Math.max(0, Math.floor((from - head) / th)); head + k * th < y1; k++) {
      var top = head + k * th, y0 = Math.max(from, top), yb = Math.min(y1, top + th);
      if (yb <= y0) continue;
      var sy = Math.floor((y0 - top) / s), sh = Math.min(6 - sy, Math.ceil((yb - y0) / s));
      ctx.drawImage(im, l * 18, sy, 9, sh, bx, top + sy * s, bw, sh * s);
    }
    if (to >= ye && capY + th > from) ctx.drawImage(im, l * 18 + 9, 0, 9, 6, bx, capY, bw, th);
  }

  function drawReceptors(g, sp, t, held) {
    if (won || S.arrowA <= 0.001) return;
    var P = g.P, aw = N * P;
    var pbl = beatLen(sp), page = sp - Math.floor(sp / pbl) * pbl;
    var psc = still() ? 1 : 1 + 0.08 * (1 - clamp01(page / 0.09));
    var pgs = Math.max(1, Math.round(P * psc)), poff = Math.round((N * P - N * pgs) / 2);
    ctx.globalAlpha = S.arrowA;
    for (var l = 0; l < 4; l++) {
      var ax = g.mineX + l * g.pitch, ay = g.strumY;
      var down = !!keys[LANES[l]];
      if (down && pressAt[l] < 0) pressAt[l] = t; else if (!down) pressAt[l] = -1;
      var hitRecent = t - confirmAt[1][l] >= 0 && t - confirmAt[1][l] < 0.11, isHeld = !!held[l];
      var blocked = l === S.blockLane && sp < S.blockUntil;
      if (hitRecent || isHeld) glyph(3, l, ax + poff, ay + poff, pgs, t - confirmAt[1][l]);
      else if (down || blocked) glyph(2, l, ax + poff, ay + poff, pgs, t - Math.max(0, pressAt[l]));
      else glyph(0, l, ax + poff, ay + poff, pgs);
      if (blocked) {            /* the axe lane's crimson lock cross, small and over the glyph only */
        var cx = ax + (aw >> 1), cy = ay + (aw >> 1);
        for (var d = -2; d <= 2; d++) {
          ctx.fillStyle = INK;
          ctx.fillRect(cx + d * P - (P >> 1) - 1, cy + d * P - (P >> 1) - 1, P + 2, P + 2);
          ctx.fillRect(cx + d * P - (P >> 1) - 1, cy - d * P - (P >> 1) - 1, P + 2, P + 2);
        }
        for (var d2 = -2; d2 <= 2; d2++) {
          ctx.fillStyle = d2 === 0 ? '#FFD6DF' : '#E04A6B';
          ctx.fillRect(cx + d2 * P - (P >> 1), cy + d2 * P - (P >> 1), P, P);
          ctx.fillRect(cx + d2 * P - (P >> 1), cy - d2 * P - (P >> 1), P, P);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /* 3, 2, 1, GO!: one bare glyph per beat at the box centre, no card, no pips */
  function drawCountdown(g, sp) {
    if (!S.countdown) return;
    var bl = beatLen(sp), u = sp + 4 * bl, age = u - Math.floor(u / bl) * bl, k = g.k;
    var sc = still() ? 1 : 1 + 0.08 * (1 - clamp01(age / 0.09));
    ctx.globalAlpha = still() ? 1 : clamp01((0.85 * bl - age) / (0.25 * bl));
    if (ctx.globalAlpha > 0) text(S.countdown, g.boxCx, g.boxCy, Math.round(96 * k * sc), S.countdown === 'GO!' ? '#FFD34E' : '#F5E9E0');
    ctx.globalAlpha = 1;
  }

  /* one small word above the right-hand bank, 210 ms, at most three flecks; a chord shows its worst judgement */
  function drawJudgementPops(g, sp, t) {
    var k = g.k, p = pops.length ? pops[pops.length - 1] : null;
    if (p && p.t !== popSeen) {
      var keepWorse = popShown && p.t - popShown.t >= 0 && p.t - popShown.t < 0.03 && popShown.r > p.r;
      popSeen = p.t;
      if (!keepWorse) popShown = p;
    }
    if (!popShown) return;
    var o = popShown, age = t - o.t;
    if (age < 0 || age > 0.21) { if (age > 0.21) popShown = null; return; }
    var rise = still() ? 0 : Math.round(5 * k * easeOut3(age / 0.08));
    var x = Math.min(o.x, g.w - Math.round(48 * k)), y = o.y - rise;
    ctx.globalAlpha = age < 0.12 ? 1 : 1 - (age - 0.12) / 0.09;
    text(o.text, x, y, Math.max(10, Math.round(18 * k)), o.col);
    if (!still()) {
      var nF = o.r === 4 ? 1 : 3, fz = Math.max(2, Math.round(2 * k)), ph = (o.t * 977) % 6.283;
      ctx.fillStyle = o.col;
      for (var fi = 0; fi < nF; fi++) {
        var a = ph + fi * 2.094, dd = (8 + 22 * easeOut3(age / 0.21)) * k;
        ctx.fillRect(Math.round(x + Math.cos(a) * dd * 1.6), Math.round(y + Math.sin(a) * dd * 0.8), fz, fz);
      }
    }
    ctx.globalAlpha = 1;
  }

  function scoreLine() {
    return 'Score ' + Math.floor(S.score) + ' · Misses ' + S.misses + ' · ' +
           (S.acc * 100).toFixed(1) + '% · Round ' + (round + 1) + '/' + CHARTS.length +
           ' · Section ' + (S.section + 1) + '/' + SECTIONS;
  }

  /* A hold's tail: a stepped trail of blocks that scrolls with its note. */
  function tail(x, head, from, to, l, s) {
    var step = 4 * s, k0 = Math.max(0, Math.floor((from - head) / step));
    for (var k = k0; head + k * step < to; k++) {
      var y0 = Math.max(from, head + k * step), y1 = Math.min(to, head + (k + 1) * step);
      if (y1 <= y0) continue;
      var tw = (k & 1 ? 3 : 5) * s, tx = x + ((N * s - tw) >> 1);
      ctx.fillStyle = INK; ctx.fillRect(tx - s, y0, tw + 2 * s, y1 - y0);
      ctx.fillStyle = k & 1 ? DARK[l] : LANECOL[l]; ctx.fillRect(tx, y0, tw, y1 - y0);
    }
  }

  /* the screen y of a note's time: its strumline's receptor centre plus the
     distance to go, up for a regular note, down for a mushroom */
  function yAt(tm, mine, sp, g, dn) {
    var sc = mine ? g.s : g.hs, rec = (mine ? g.strumY : g.hisY) + ((N * sc) >> 1);
    return Math.round(rec + (tm - sp) * (dn < 0 ? g.Kd : g.K) * dn);
  }
  function noteY(n, sp, g) { return yAt(n.t, n.mine, sp, g || geom(), dirOf(n)); }

  /* compact pause: beveled duel modal with pixel pause bars, icons and beveled keycaps */
  var pixiActive = false, pixiParent: any = null, pixiFlush = function () {};
  var pixiImgIds = new WeakMap(), pixiImgNext = 0, pixiTxtCache = new Map();
  function clearPixiTextCache() {
    pixiTxtCache.forEach(function (entry) { if (entry && entry.texture) entry.texture.destroy(true); });
    pixiTxtCache.clear();
  }
  function drawPixi(sp, perfMs?) {
    var gfx = NEU.gfx, pixi = gfx.pixi, root = gfx.root('rhythm'), old = ctx;
    var stack = [], pathOps = [], curX = 0, curY = 0, batchG = null, batchParent = null;
    root.removeChildren().forEach(function (child) { child.destroy({ children: true, context: true }); });
    pixiParent = root;
    pixiFlush = function () { batchG = null; batchParent = null; };
    function buildPath(shape) {
      for (var k = 0; k < pathOps.length; k++) {
        var o = pathOps[k];
        if (o.op === 'M') shape.moveTo(o.x, o.y);
        else if (o.op === 'L') shape.lineTo(o.x, o.y);
        else if (o.op === 'Z') shape.closePath();
        else if (o.op === 'A') shape.arc(o.x, o.y, o.r, o.a0, o.a1);
        else if (o.op === 'R') shape.rect(o.x, o.y, o.w, o.h);
      }
    }
    var paint: any = {
      fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1,
      lineJoin: 'miter', font: '16px "Determination Mono","Pixelify Sans",monospace',
      textAlign: 'left', textBaseline: 'alphabetic', imageSmoothingEnabled: false,
      save: function () {
        pixiFlush();
        stack.push({
          parent: pixiParent, alpha: paint.globalAlpha, fill: paint.fillStyle, stroke: paint.strokeStyle,
          lw: paint.lineWidth, lj: paint.lineJoin, font: paint.font, align: paint.textAlign, base: paint.textBaseline
        });
        var child = new pixi.Container();
        pixiParent.addChild(child);
        pixiParent = child;
      },
      restore: function () {
        pixiFlush();
        var st = stack.pop();
        if (!st) return;
        pixiParent = st.parent; paint.globalAlpha = st.alpha; paint.fillStyle = st.fill; paint.strokeStyle = st.stroke;
        paint.lineWidth = st.lw; paint.lineJoin = st.lj; paint.font = st.font; paint.textAlign = st.align; paint.textBaseline = st.base;
      },
      translate: function (x, y) {
        pixiFlush();
        var child = new pixi.Container();
        child.position.set(x, y);
        pixiParent.addChild(child);
        pixiParent = child;
      },
      rotate: function (a) {
        pixiFlush();
        var child = new pixi.Container();
        child.rotation = a;
        pixiParent.addChild(child);
        pixiParent = child;
      },
      scale: function (sx, sy) {
        pixiFlush();
        var child = new pixi.Container();
        child.scale.set(sx, sy);
        pixiParent.addChild(child);
        pixiParent = child;
      },
      fillRect: function (x, y, w, h) {
        if (!w || !h) return;
        if (!batchG || batchParent !== pixiParent) {
          batchG = new pixi.Graphics();
          batchParent = pixiParent;
          pixiParent.addChild(batchG);
        }
        batchG.rect(x, y, w, h).fill({ color: paint.fillStyle, alpha: paint.globalAlpha });
      },
      strokeRect: function (x, y, w, h) {
        if (!w || !h) return;
        pixiFlush();
        var shape = new pixi.Graphics().rect(x, y, w, h)
          .stroke({ color: paint.strokeStyle, width: paint.lineWidth, alpha: paint.globalAlpha, join: paint.lineJoin || 'miter' });
        pixiParent.addChild(shape);
      },
      beginPath: function () { pathOps.length = 0; },
      moveTo: function (x, y) { pathOps.push({ op: 'M', x: x, y: y }); curX = x; curY = y; },
      lineTo: function (x, y) { pathOps.push({ op: 'L', x: x, y: y }); curX = x; curY = y; },
      closePath: function () { pathOps.push({ op: 'Z' }); },
      rect: function (x, y, w, h) { pathOps.push({ op: 'R', x: x, y: y, w: w, h: h }); },
      clip: function () {
        if (!pathOps.length) return;
        pixiFlush();
        var maskG = new pixi.Graphics();
        buildPath(maskG);
        maskG.fill({ color: 0xffffff, alpha: 1 });
        var clipped = new pixi.Container();
        clipped.addChild(maskG);
        clipped.mask = maskG;
        pixiParent.addChild(clipped);
        pixiParent = clipped;
      },
      arc: function (x, y, r, a0, a1) { pathOps.push({ op: 'A', x: x, y: y, r: r, a0: a0 || 0, a1: a1 === undefined ? Math.PI * 2 : a1 }); },
      fill: function () {
        if (!pathOps.length) return;
        pixiFlush();
        var shape = new pixi.Graphics();
        buildPath(shape);
        shape.fill({ color: paint.fillStyle, alpha: paint.globalAlpha });
        pixiParent.addChild(shape);
      },
      stroke: function () {
        if (!pathOps.length) return;
        pixiFlush();
        var shape = new pixi.Graphics();
        buildPath(shape);
        shape.stroke({ color: paint.strokeStyle, width: paint.lineWidth, alpha: paint.globalAlpha, join: paint.lineJoin || 'miter' });
        pixiParent.addChild(shape);
      },
      drawImage: function (img) {
        var args = Array.prototype.slice.call(arguments, 1), sx = 0, sy = 0, sw = img.width || img.naturalWidth, sh = img.height || img.naturalHeight, x, y, w, h;
        if (!sw || !sh) return;
        pixiFlush();
        if (args.length === 2) { x = args[0]; y = args[1]; w = sw; h = sh; }
        else if (args.length === 4) { x = args[0]; y = args[1]; w = args[2]; h = args[3]; }
        else { sx = args[0]; sy = args[1]; sw = args[2]; sh = args[3]; x = args[4]; y = args[5]; w = args[6]; h = args[7]; }
        var id = pixiImgIds.get(img);
        if (!id) { id = ++pixiImgNext; pixiImgIds.set(img, id); }
        var key = 'rhythm/img/' + id + '/' + [sx, sy, sw, sh].join('/');
        var texture = gfx.texture(key, function () {
          var c = document.createElement('canvas'); c.width = sw; c.height = sh;
          c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
          return c;
        });
        texture.source.scaleMode = 'nearest';
        var sprite = new pixi.Sprite(texture);
        sprite.position.set(x, y); sprite.width = w; sprite.height = h; sprite.alpha = paint.globalAlpha;
        pixiParent.addChild(sprite);
      },
      measureText: function (s) {
        old.font = paint.font;
        return old.measureText(String(s).replace(/f(?=[fil])/gi, 'f\u200C'));
      },
      fillText: function (s, x, y) {
        var str = String(s).replace(/f(?=[fil])/gi, 'f\u200C'), font = paint.font, align = paint.textAlign || 'left', base = paint.textBaseline || 'alphabetic', fill = paint.fillStyle;
        var key = font + '|' + align + '|' + base + '|' + fill + '|' + str;
        pixiFlush();
        var entry = pixiTxtCache.get(key);
        if (entry) { pixiTxtCache.delete(key); pixiTxtCache.set(key, entry); }   /* LRU: a live string is never the eviction victim */
        else {
          old.font = font; old.textAlign = align; old.textBaseline = base;
          var m = old.measureText ? old.measureText(str) : null;
          var szMatch = /(\d+(?:\.\d+)?)px/.exec(font);
          var sz = szMatch ? parseFloat(szMatch[1]) : 16;
          var mw = (m && m.width) ? m.width : sz * str.length;
          var left = (m && typeof m.actualBoundingBoxLeft === 'number') ? Math.ceil(m.actualBoundingBoxLeft)
            : (align === 'center' ? Math.ceil(mw / 2) : align === 'right' ? Math.ceil(mw) : 0);
          var right = (m && typeof m.actualBoundingBoxRight === 'number') ? Math.ceil(m.actualBoundingBoxRight)
            : (align === 'center' ? Math.ceil(mw / 2) : align === 'right' ? 0 : Math.ceil(mw));
          var asc = (m && typeof m.actualBoundingBoxAscent === 'number') ? Math.ceil(m.actualBoundingBoxAscent)
            : (base === 'middle' ? Math.ceil(sz * 0.6) : base === 'top' ? 2 : Math.ceil(sz));
          var desc = (m && typeof m.actualBoundingBoxDescent === 'number') ? Math.ceil(m.actualBoundingBoxDescent)
            : (base === 'middle' ? Math.ceil(sz * 0.5) : base === 'top' ? Math.ceil(sz * 1.2) : Math.ceil(sz * 0.35));
          var cw = Math.max(1, left + right + 4), ch = Math.max(1, asc + desc + 4);
          var ox = left + 2, oy = asc + 2;
          var c = document.createElement('canvas'); c.width = cw; c.height = ch;
          var g2 = c.getContext('2d');
          if (g2) {
            g2.imageSmoothingEnabled = false;
            g2.font = font; g2.textAlign = align; g2.textBaseline = base; g2.fillStyle = fill;
            g2.fillText(str, ox, oy);
          }
          var texture = pixi.Texture.from(c);
          texture.source.scaleMode = 'nearest';
          entry = { texture: texture, ox: ox, oy: oy };
          if (pixiTxtCache.size >= 160) {
            var firstKey = pixiTxtCache.keys().next().value;
            var first = pixiTxtCache.get(firstKey);
            if (first && first.texture) first.texture.destroy(true);
            pixiTxtCache.delete(firstKey);
          }
          pixiTxtCache.set(key, entry);
        }
        var sprite = new pixi.Sprite(entry.texture);
        sprite.position.set(x - entry.ox, y - entry.oy);
        sprite.alpha = paint.globalAlpha;
        pixiParent.addChild(sprite);
      }
    };
    ctx = paint;
    pixiActive = true;
    try { drawCanvas(sp, perfMs); } finally { pixiActive = false; pixiParent = null; pixiFlush(); ctx = old; }
    gfx.present('rhythm', cv);
  }
  function draw(sp, perfMs?) {
    if (!ctx) return;
    if (!NEU.gfx) return;
    drawPixi(sp, perfMs);
  }
  var HEART_7 = [
    '.##.##.',
    '#######',
    '#######',
    '#######',
    '.#####.',
    '..###..',
    '...#...'
  ];
  function drawMerchantHeart(g, hx, hy, alpha, inv, F) {
    var dm = NEU.danmaku;
    if (!dm || !dm.soul || alpha <= 0.001) return;
    var C = g.C, col = '#E23B55';
    var dim = inv > 0 && ((NEU.juice && NEU.juice.noFlash) || ((inv * 14) | 0) % 2 !== 0);
    var heartA = dim ? (NEU.juice && NEU.juice.noFlash ? alpha * 0.45 : 0) : alpha;
    /* Short dash trail */
    if (!still() && F && F.trail && F.trail.length) {
      for (var ti = 0; ti < F.trail.length; ti++) {
        var tx = Math.round(g.boxX + F.trail[ti].x * g.boxScale);
        var ty = Math.round(g.boxY + F.trail[ti].y * g.boxScale);
        var ta = alpha * 0.12 * (ti + 1);
        if (pixiActive) { pixiFlush(); dm.soul.stampPixi(pixiParent, HEART_7, tx, ty, C, col, undefined, ta); }
        else { ctx.globalAlpha = ta; dm.soul.stamp(ctx, HEART_7, tx, ty, C, col); }
      }
      ctx.globalAlpha = 1;
    }
    var sx = Math.round(hx), sy = Math.round(hy);
    if (heartA > 0) {
      if (pixiActive) { pixiFlush(); dm.soul.stampPixi(pixiParent, HEART_7, sx, sy, C, col, undefined, heartA); }
      else { ctx.globalAlpha = heartA; dm.soul.stamp(ctx, HEART_7, sx, sy, C, col); ctx.globalAlpha = 1; }
    }
    if (F && F.focus) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#08080B'; ctx.fillRect(sx - C - (C >> 1), sy - C - (C >> 1), 3 * C, 3 * C);
      ctx.fillStyle = '#EDE7DE'; ctx.fillRect(sx - (C >> 1), sy - (C >> 1), C, C);
      ctx.globalAlpha = 0.55 * alpha;
      ctx.strokeStyle = '#EDE7DE'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(sx, sy, dm.soul.R + dm.GRAZE_R, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  /* render-only box reveal 0..1: the simulation rect never changes, only how much of it is painted.
     S.boxA already tracks the in/out phases; breakView (WO-E) covers a dodge phase it has not mirrored yet. */
  function boxReveal() {
    var v = S.breakView;
    return clamp01(S.boxA > 0 ? S.boxA : v && v.phase === 'dodge' ? 1 : 0);
  }
  function drawCanvas(sp, perfMs?) {
    var g = geom(), t = now(perfMs), P = g.P, half = (N * P) >> 1;
    var recY = g.strumY + half;
    var downbeatLit = isBarDownbeat(sp);
    var bu = boxReveal();
    observeHit();

    /* 1-4. Stall: the grid freezes while the box is open */
    stage(g, bu > 0.001);
    drawMerchantLayer(g, sp, t);
    counterFront(g);
    drawPlayerLayer(g, t);
    if (bu > 0.001 && !won) {
      ctx.globalAlpha = still() ? 0.68 * S.boxA : 0.68 * easeIO(bu);
      ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1;
    }

    /* 5. Tray: opens as a line, then up; closes the other way */
    var inBreak = S.mode === 'break' && soulF && S.boxA > 0.001;
    var bx = g.boxX, byBox = g.boxY, bs = g.boxSize, by0 = g.boxY;
    if (inBreak) {
      var rw = bs, rh = bs;
      if (!still()) {
        rw = Math.max(2 * P, Math.round(bs * easeOut3(bu / 0.5)));
        rh = Math.max(2 * P, Math.round(bs * easeOut3((bu - 0.4) / 0.6)));
        if (bu < 0.4) rh = 2 * P;
      }
      var rx = g.boxCx - (rw >> 1), ry = g.boxCy - (rh >> 1);
      ctx.globalAlpha = still() ? S.boxA : 1;
      ctx.fillStyle = '#120F18';
      ctx.fillRect(rx - 3, ry - 3, rw + 6, rh + 6);
      ctx.fillStyle = '#7A5230';
      ctx.fillRect(rx - 2, ry - 2, rw + 4, rh + 4);
      ctx.fillStyle = '#0E0B12';
      ctx.fillRect(rx, ry, rw, rh);

      var cornerLen = 3 * P, cornerThick = P;
      ctx.fillStyle = downbeatLit ? '#FFE88A' : '#E4C46A';
      ctx.fillRect(rx - 3 - cornerThick, ry - 3 - cornerThick, cornerLen, cornerThick);
      ctx.fillRect(rx - 3 - cornerThick, ry - 3 - cornerThick, cornerThick, cornerLen);
      ctx.fillRect(rx + rw + 3 + cornerThick - cornerLen, ry - 3 - cornerThick, cornerLen, cornerThick);
      ctx.fillRect(rx + rw + 3, ry - 3 - cornerThick, cornerThick, cornerLen);
      ctx.fillRect(rx - 3 - cornerThick, ry + rh + 3, cornerLen, cornerThick);
      ctx.fillRect(rx - 3 - cornerThick, ry + rh + 3 + cornerThick - cornerLen, cornerThick, cornerLen);
      ctx.fillRect(rx + rw + 3 + cornerThick - cornerLen, ry + rh + 3, cornerLen, cornerThick);
      ctx.fillRect(rx + rw + 3, ry + rh + 3 + cornerThick - cornerLen, cornerThick, cornerLen);
      ctx.globalAlpha = 1;

      var dodging = S.brk === 'dodge';
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.clip();

      /* 6. Settled telegraphs */
      if (dodging) {
        var settled = [];
        var committedList = (S.wind > 0 && pendingWave && pendingWave.telegraphs) ? pendingWave.telegraphs : [];
        for (var ti = 0; ti < (S.telegraphs ? S.telegraphs.length : 0); ti++) {
          if (committedList.indexOf(S.telegraphs[ti]) < 0) settled.push(S.telegraphs[ti]);
        }
        drawTelegraphs(g, settled);
      }

      /* 7. Hazards */
      if (dodging) {
        drawHazards(g);
        drawAttackFloor(g);
      }

      /* 8. Promoted committed telegraph (only during its 0.30 s raise) */
      if (dodging && S.wind > 0 && pendingWave && pendingWave.telegraphs) drawTelegraphs(g, pendingWave.telegraphs);

      /* 9. Heart (7x7 at C), focus dot and SCal short dash trail */
      var hx = bx + soulF.x * g.boxScale, hy = byBox + soulF.y * g.boxScale;
      drawMerchantHeart(g, hx, hy, S.soulA, dodging ? S.soulInv : 0, dodging ? soulF : null);

      /* 10. Promoted striking hazard + 5x5 impact star for 120 ms after a hit */
      if (dodging && strike && t < strike.until) {
        drawHazardOne(g, strike.haz);
        drawImpactStar(g, strike.x, strike.y);
      }

      ctx.restore();
      /* the objective, above the box the whole dodge: cream while open, brass once met */
      var ob = S.breakView && S.breakView.objective;
      if (dodging && ob) text(ob.label + ' ' + Math.min(ob.got, ob.need) + '/' + ob.need, g.boxCx, by0 - Math.round(14 * g.k), Math.max(14, Math.round(18 * g.k)), ob.done ? '#FFD34E' : '#EDE7DE');
    }
    /* exterior actors, above the clip: rope and tip to the hand, the rim Merchant, then a spell's beam */
    if (!won) { drawAttackTop(g); drawRimMerchant(g, sp, t); drawBeam(g, t); }

    /* 11. Bare receptors and scrolling notes: the lane layout stays, the frames are gone */
    var held = [0, 0, 0, 0];
    notes.forEach(function (n) {
      if (n.mine && n.end > n.t && n.hit && sp < n.end && !n.done) held[n.lane] = 1;
    });

    if (!won && S.arrowA > 0.001) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(g.colLeft - 8, 0, g.colRight - g.colLeft + 16, g.h);
      ctx.clip();
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (!n.mine) continue;
        var x = g.mineX + n.lane * g.pitch;
        var dn = dirOf(n), y = yAt(n.t, true, sp, g, dn), ye = yAt(n.end, true, sp, g, dn);
        if (ye < -64 || y > g.h + 64) continue;
        if (n.end > n.t && !n.done) {
          ctx.globalAlpha = S.arrowA;
          holdTail(x, y, n.hit ? Math.max(y, recY) : y, Math.min(ye, g.h), ye, n.lane, P);
          ctx.globalAlpha = 1;
        }
        if (!n.hit && !n.done) {
          ctx.globalAlpha = n.kind ? 1 : S.arrowA;
          if (n.kind) itemIcon(n.kind, n.lane, x, y - half, P);
          else glyph(1, n.lane, x, y - half, P);
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }
    drawReceptors(g, sp, t, held);

    /* 12. Battle HUD Console (Top Status, Bottom Dialogue/Tactics, Right Soul Bay) & Modals */
    if (msg && !msgCentered && !msg.hidden) {
      var dKey = g.hudX + '|' + g.dlgY + '|' + g.hudW + '|' + g.dlgH + '|' + g.P;
      if (dKey !== lastDlgKey) placeMsg(false);
    }
    drawTP(g, t);
    drawStyleBar(g, t);
    drawCounter(g);
    if (!won) drawDialogue(g, sp, t);

    if (won) {
      var Fw = hudFonts(P);
      ctx.globalAlpha = still() ? 1 : Math.min(1, (performance.now() - winAt) / 300);
      var resultW = Math.min(560, g.w - 48), resultH = 44 * P;
      var rx0 = (g.w - resultW) >> 1, ry0 = g.boxCy - (resultH >> 1);
      battlePanel(rx0, ry0, resultW, resultH, {
        u: Fw.u, brass: true, topCol: '#FFE35A', botCol: '#9A7424', headerH: 14 * P, headerCol: '#191322'
      });
      if (NEU.glyph && NEU.glyph.compact()) {
        ctx.fillStyle = '#FFD34E'; NEU.glyph.draw(ctx, 'check', (g.w >> 1) - 7, ry0 + 6 * P);
      } else {
        text('DUEL WON  ·  SONG CLEAR', g.w >> 1, ry0 + 7 * P, Fw.lg, '#FFE35A');
      }
      text(rankOf() || 'CLEAR', g.w >> 1, ry0 + 21 * P, g.w < 600 ? 32 : 10 * P, '#FFD34E');
      var winStats = 'SCORE ' + Math.floor(S.score) + '   ·   ACC ' + (S.acc * 100).toFixed(1) + '%   ·   MISS ' + S.misses;
      text(winStats, g.w >> 1, ry0 + 32 * P, Fw.sm, '#F5E9E0');
      if (round === 3) text((playMode === 'free' ? 'FREE PLAY  ·  NO RECORD' : S.settled && S.settled.scored ? 'BEST ' + S.settled.best + '%  ·  PEAK ' + S.settled.peak + '%' : 'PEAK ' + Math.round(S.peakStyle) + '%') + '   ·   [Z / ENTER]', g.w >> 1, ry0 + 39 * P, Fw.sm, '#E4C46A');
      else text('[Z / ENTER]  ' + (round === 2 ? 'CLAIM THE AXE' : 'NEXT SONG'), g.w >> 1, ry0 + 39 * P, Fw.sm, '#E4C46A');
      ctx.globalAlpha = 1;
    }

    drawCountdown(g, sp);
    drawJudgementPops(g, sp, t);
    drawOvercharge(g, t, Math.max(0, Math.min(500, stylePctNow())));

    if (S.fx.state === 'fail' && !still()) {
      ctx.globalAlpha = 0.28 * (1 - S.fx.u); ctx.fillStyle = '#7A0A1E'; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  /* ── input ──────────────────────────────────────────────────────*/
  /* FNF supports keyboard, gamepad and dance pad; NEU uses ONE authority.
     NEU.keys owns rebinding; laneOf is the only lane mapper. No second
     keydown/gamepad listener here, or a rebind would silently stop working. */
  function laneOf(e) {
    var k = e.key;
    /* keys.js has already turned a moved key back into its default name */
    function hit(def, arrow) {
      return k === arrow || k === def || (def.length === 1 && k === def.toUpperCase());
    }
    if (hit('a', 'ArrowLeft')) return 0;
    if (hit('s', 'ArrowDown')) return 1;
    if (hit('w', 'ArrowUp')) return 2;
    if (hit('d', 'ArrowRight')) return 3;
    return -1;
  }
  /* the result panel's one confirm, keyboard or pointer: songs 1-2 start the next, the rest leave */
  function confirmWin(leaveOnly) {
    if (performance.now() - winAt <= 600) return;
    if (!leaveOnly && songDone && songDone.song < 2 && advanceSong()) return;
    close();
  }
  wrap.addEventListener('pointerdown', function (e) {
    if (won && e.button === 0 && !document.getElementById('confirmExit')) { e.preventDefault(); confirmWin(false); }
  });
  addEventListener('keydown', function (e) {
    if (wrap.hidden || document.getElementById('confirmExit')) return;
    if (S.paused && ((NEU.menu && NEU.menu.active) || (NEU.settings && NEU.settings.open_))) return;   /* the pause panel owns the keys */
    if (S.cast && castKey(e)) return;
    if (!e.repeat && (e.key === 'c' || e.key === 'C') && openCast()) { e.preventDefault(); return; }
    /* a held key repeats: pause, restart and exit fire once per press */
    if (e.repeat && (e.key === 'Escape' || e.key === 'Enter' || e.key === 'z' || e.key === 'Z' || e.key === 'r' || e.key === 'R')) { e.preventDefault(); return; }
    if (!e.repeat && (e.key === 'r' || e.key === 'R') && running && !S.paused && !won && restartSection() >= 0) { e.preventDefault(); return; }
    if (won && (e.key === 'Escape' || e.key === 'Enter' || e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      confirmWin(e.key === 'Escape');
      return;
    }
    if (introOn && !e.repeat && (e.key === 'Enter' || e.key === 'z' || e.key === 'Z' || e.key === 'x' || e.key === 'X') && skipIntro()) {
      e.preventDefault(); return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (running) { pauseOpen(); return; }   /* ESC opens the shared pause panel; its EXIT leaves */
      if (NEU.engine && NEU.engine.confirmExit) {
        NEU.engine.confirmExit('Rhythm Game', close);
      } else { close(); }
      return;
    }
    if (!running && !won && (e.key === 'Enter' || e.key === 'z' || e.key === 'Z')) { e.preventDefault(); retry(); return; }
    if (e.key === 'Shift') { keys.focus = true; return; }
    if ((e.key === 'x' || e.key === 'X') && running && !S.paused && S.mode === 'break' && S.brk === 'dodge' && soulF && NEU.danmaku && NEU.danmaku.key) {
      if (!e.repeat) NEU.danmaku.key(soulF, e, keys);
      e.preventDefault(); return;
    }
    var l = laneOf(e);
    if (l >= 0) { e.preventDefault(); if (!keys[LANES[l]]) press(l, e); keys[LANES[l]] = true; }
  });
  addEventListener('keyup', function (e) {
    var l = laneOf(e);
    if (e.key === 'Shift') keys.focus = false;
    if (l >= 0) { release(l, e); keys[LANES[l]] = false; }
  });

  /* the window lost focus or the page hid: no key stays held, and a live round pauses */
  function letGo() {
    keys = {};
    if (!running || wrap.hidden) return;
    pauseOpen();                              /* a blur lands on the pause panel, never on a silent hold */
  }
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', function () { if (document.hidden) letGo(); });

  function retry() {
    wrap.hidden = false;
    document.body.classList.add('is-playing');
    if (NEU.quest) NEU.quest.lock(true);
    if (msg) { msg.hidden = true; placeMsg(false); }
    layout();
    S.paused = false; releaseTransport();
    running = true;
    dbgLog('rhythm.restart', 'song=' + round);
    startSong(round, false);              /* a loss replays the song that was lost, never the cleared ones */
    if (!NEU.kernel) loop();
    if (NEU.kernel) NEU.kernel.push('rhythm');
  }
  /* ESC or blur: hold the transport and raise NEU.menu's pause panel (CONTINUE... / CONFIG / EXIT) over the live fight */
  function pauseOpen() {
    if (!running || S.paused) return;
    closeCast(false); keys = {};
    addHold('esc'); S.paused = true;
    draw(songPos());
    if (NEU.menu && NEU.menu.pause) NEU.menu.pause({ name: 'Rhythm Game', view: wrap, nextSong: true, resume: pauseClose,
      exit: function () { S.paused = false; holdReasons.delete('esc'); close(); } });
  }
  function pauseClose() {
    if (!S.paused) return;
    S.paused = false;
    holdReasons.delete('esc'); holdReasons.delete('blur');
    if (holdReasons.size === 0) resumeFromHold();
    draw(songPos());
  }
  /* settings opened straight from the gear or a shortcut: hold the transport and release only this hold */
  addEventListener('neu:settings', function (e: any) {
    if (e.detail && e.detail.open) {
      if (running && !wrap.hidden) { closeCast(false); keys = {}; addHold('settings'); draw(songPos()); }
    } else if (holdReasons.delete('settings') && running && holdReasons.size === 0 && !S.paused) resumeFromHold();
  });
  /* open(): the first uncleared required song (the encore once all three are cleared). opts.song starts
     a specific song (the stall's encore entry); the mic intro plays only on entering the encounter. */
  function open(opts?) {
    wrap.hidden = false;
    NEU.activeMinigame = 'rhythm';      /* the room underneath must not move or take Escape */
    document.body.classList.add('is-playing');
    if (NEU.quest) NEU.quest.lock(true);
    if (msg) { msg.hidden = true; placeMsg(false); }
    layout();
    var first = opts && typeof opts.song === 'number' ? opts.song : clearedCount();
    /* a shared link may open songs 0..2 ahead (practice) but never skips ahead to the encore;
       the merchant and tools open song 3 directly */
    if (opts && opts.link && first > 2) first = Math.min(first, clearedCount());
    /* a link that opens past progress is practice until this stall closes */
    practice = first > clearedCount() && first < 3;
    if (practice) dbgLog('rhythm.practice', 'song=' + first + ' cleared=' + clearedCount());
    playMode = opts && opts.mode === 'free' && first === 3 ? 'free' : 'score';
    S.paused = false; releaseTransport();
    won = false;
    running = true;
    startSong(first, true);
    if (!NEU.kernel) loop();
    if (NEU.kernel) NEU.kernel.push('rhythm');
  }
  /* The counter axe leaves the room for good, and the line about it
     waits until the overlay is gone (see close). The axe is a cityprop
     carrying its kind in v; it has no sheet of its own. */
  function takeAxe() {
    var api = NEU.engine && NEU.engine.api;
    var axe = api && api.ents().filter(function (e) {
      return e.t === 'cityprop' && e.v === 'axe';
    })[0];
    if (!axe) return;
    axe.dead = true;
    if (NEU.save && api.key) NEU.save.flag(api.key('gone', axe), 1);
  }

  /* A win leaves through the stage curtain: it drops over the stage, the
     stall hand-over opens behind it, and it lifts onto the room. */
  var closing = false;
  function close() {
    if (closing) return;
    if (!won || !NEU.stageCurtain) { leave(); return; }
    closing = true; running = false;
    NEU.stageCurtain.through(function () { closing = false; leave(); }, 240);
  }
  function leave() {
    running = false; failing = false; dropCast();
    resetFeel();
    if (NEU.gfx) NEU.gfx.release('rhythm');
    clearPixiTextCache();
    if (NEU.boss) NEU.boss.close('rhythm');
    releaseTransport();
    if (raf && window.cancelAnimationFrame) cancelAnimationFrame(raf);
    raf = 0;
    if (NEU.kernel && NEU.kernel.current() === 'rhythm') NEU.kernel.pop();
    /* release the input claim before handing control back to the room */
    if (NEU.activeMinigame === 'rhythm') NEU.activeMinigame = null;
    wrap.hidden = true;
    /* the engine re-adds is-playing itself for the room it enters next */
    document.body.classList.remove('is-playing');
    if (NEU.quest) NEU.quest.lock(false);
    pumpWarm();
    if (NEU.engine) NEU.engine.enter('d1_street', 'stall');
    /* the stall opens only when the hand-over lands: the band is gone first,
       the counter axe is gone, and only then does he come around the till */
    var due = handoverDue;
    won = false; handoverDue = false; songDone = null;
    if (due) {
      takeAxe();
      NEU.shop.handover('axe', function () {
        if (NEU.quest) NEU.quest.mark('a4_axe');
        if (NEU.shop.offer) NEU.shop.offer();   /* the encore offer, once, as the hand-over lands */
      });
    }
  }

  if (NEU.kernel) NEU.kernel.register('rhythm', {
    tick: function (dt) { if (running) step(undefined); else pumpWarm(); },
    open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'rhythm' ? NEU.gfx.snapshot() : cv; },
    running: function () { return running; }
  });

  NEU.rhythm = { open: open, close: close, win: win, songPos: songPos, songPosAt: songPosAt,
                 setSongRate: setSongRate, get songRate() { return songRate; }, playChuckle: playChuckle,
                 setPracticeRate: setPracticeRate, get practiceRate() { return practiceRate; }, restartSection: restartSection, rampFactor: rampFactor, approachScale: approachScale,
                 awardGraze: awardGraze, acceptSoulHit: acceptSoulHit, awardLure: awardLure,
                 cast: { rows: function () { return castRows.slice(); }, get isOpen() { return !!S.cast; }, get sel() { return S.cast ? S.cast.sel : -1; },
                         open: openCast, close: closeCast, pick: castPick, confirm: castConfirm },
                 get styleScale() { return styleK; }, get running() { return running; }, get notes() { return notes; },
                 state: S, pops: pops, geom: geom, noteY: noteY, dirOf: dirOf,
                 charts: CHARTS, chart: function (i, tier, seed) { return MSC.chartForSong(i === undefined ? round : i, tier === undefined ? tierIndex() : tier, seed === undefined ? getSeed() : seed); }, rank: rankOf, offset: offset, bpm: BPM, get WINDOW() { return windowMs() / 1000; }, winScale: winScale, approachS: approachS, botplay: botplay, APPROACH_S: APPROACH_S, WIN_SCALE: WIN_SCALE,
                 get sections() { return SECTIONS; }, get length() { return SONG; }, soulHit: soulHit,
                 boxReveal: boxReveal, atlasReady: function () { return !!(atlasImg() && endsImg()); },
                 songs: SONGS, get songIndex() { return round; }, get dodge() { return DODGE; }, get boxes() { return BOXES; },
                 startSong: startSong, clearSong: clearSong, advanceSong: advanceSong, cleared: clearedCount,
                 get done() { return songDone; },
                 stats: chartStats, MAX_GAP: MAX_GAP, breaks: BREAK_AT, breakRaw: BREAK_RAW,
                 sec: SEC, barOf: barOf, scoreLine: scoreLine,
                 soul: function () { return soulF; }, WIND_UP: WIND_UP, returnAt: RETURN_AT,
                 pendingWave: function () { return pendingWave; }, projStepScale: projStepScale,
                 clearTele: function () { S.telegraphs = []; pendingWave = null; S.wind = 0; },
                 poseAnchors: poseAnchors, drawNow: function () { draw(songPos()); }, art: art,
                 arenaSize: ARENA_SIZE, wallGaps: WALL_GAPS, wallSlots: WALL_SLOTS,
                 hooks: HOOKS, tetherPull: tetherPull, hazards: { wave: spawnHazards, wind: function () { return { t: S.wind, n: S.windN }; } } };
})();
