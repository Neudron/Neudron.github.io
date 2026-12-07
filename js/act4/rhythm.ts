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
      BAD ≤135, SHIT ≤160. Past 160 is a miss.
   2. CALL AND RESPONSE. His notes and yours share one song. Yours sit
      four beats after his, so you are asked to repeat, not sightread.
   3. YOU CANNOT LOSE PERMANENTLY. Health runs out, the round restarts,
      and he gets a better line. A press in an empty lane costs nothing. */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};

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
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) { reduced = r; });
  function still() { return reduced || !!(NEU.settings && NEU.settings.reduced); }

  var WINDOW_MS = 160;                // PBOT1 shit edge. Past it, a miss.
  var PIXELS_PER_MS = 0.45;           // Funkin Constants.PIXELS_PER_MS, times the round's speed
  var SPEED = [1.6, 1.9, 2.2];
  var DROP_AFTER = 0.16;              // a hold released with more than this still owed loses score

  /* Judgement table, in PBOT1 order: sick, good, bad, shit, miss. */
  var NAMES = ['SICK!!', 'GOOD', 'BAD', 'SHIT', 'MISS'];
  var POPCOL = ['#FFD34E', '#7BE38A', '#4AC2E0', '#EBB0F7', '#F7708E'];
  var ACC = [1, 0.75, 0.5, 0.25, 0];  /* accuracy weight per judgement */
  var EDGE = [45, 90, 135, 160];
  var HEALTH = [0.03, 0.015, 0, -0.02, -0.08];
  var BREAK = [false, false, true, true, true];
  var HEALTH_MAX = 2;
  var DRAIN_T = 0.55;                   /* s: how long a soul hit reads on the bar */

  /* Three rounds. Each is a list of [beat, lane, holdBeats?]; his notes
     play on their beats and yours on the same beats four bars later. */
  var BPM = [104, 122, 140];
  var CHARTS = [
    [[0,0],[1,1],[2,2],[3,3],[4,0,2],[6,1],[6,2],[7,3]],
    [[0,3],[0.5,2],[1,1],[2,0,1],[2.5,3],[3,2],[4,3],[4.5,3],[5,1],[6,2],[7,0]],
    [[0,0],[0.5,1],[1,2],[1.5,3],[2,3],[2.5,2],[3,1],[3.5,0],
     [4,0],[4.5,2],[5,1],[5.5,3],[6,2],[6.5,0,1.5],[7,3],[7.5,1]]
  ];
  /* Four sections of one song, beat 0 through SONG. Breaks are the dodge
     start; the arrows ease out before that and back after (see EASE_*). */
  var SECTIONS = 4, SONG = 104, DODGE = 8;
  var EASE_IN = 0.6;                 /* the arrows fade out before the soul moves */
  var EASE_OUT = 0.45;               /* and are back a beat later: this is the return */
  var INTRO = 2.4;                   /* mics collide, explode, the disco sphere drops */
  var MAX_MISS = 5;                  /* five notes in a row missed and the fight is lost */
  var SEC = [0, 26, 52, 78];
  var BREAK_AT = [14, 40, 66, 92];   /* four soul sections, four attack patterns */
  var WIND_UP = 0.3;                 /* s: the merchant's tell before each throw wave */
  /* A dodge begins ON a bar line of its section's tempo; the authored seconds
     stay in BREAK_RAW. The way back is a downbeat too: the box opens and the
     arrows return on the next bar line after the dodge. */
  var BREAK_RAW = BREAK_AT.slice();
  function barOf(s) { return 4 * 60 / BPM[Math.min(s, BPM.length - 1)]; }
  for (var bs = 0; bs < BREAK_AT.length; bs++) {
    BREAK_AT[bs] = SEC[bs] + Math.round((BREAK_RAW[bs] - SEC[bs]) / barOf(bs)) * barOf(bs);
  }
  var RETURN_AT = [];
  for (var ri = 0; ri < BREAK_AT.length; ri++) {
    var rend = BREAK_AT[ri] + DODGE + EASE_OUT;
    RETURN_AT[ri] = SEC[ri] + Math.ceil((rend - SEC[ri]) / barOf(ri)) * barOf(ri);
  }
  var SCORE_TIMING = { bpm: BPM, sections: SEC, breaks: BREAK_AT, returns: RETURN_AT, duration: SONG, intro: INTRO };
  var PAT_GAP = [0.55, 1.0, 1.4, 2.75];   /* seconds between hazard spawns, per pattern (wall tuned for projection normalization) */
  var PAT_NAME = ['Coin volley', 'Lobs', 'Ring', 'The wall'];
  var PAT_COL = ['#E04A6B', '#4AC2E0', '#C24AE0', '#FFD34E'];
  var REF_SIDE_720 = 246;
  var REF_PROJ = REF_SIDE_720 / 320;
  function projStepScale(g?) { g = g || geom(); return REF_PROJ / g.boxScale; }
  var MAX_GAP = 1.78;                /* s: the bar-snapped chart never waits longer than this */
  var ITEMS = [
    [0.55, 1, 'bomb'], [7, 0, 'coin'], [8.2, 2, 'potion'], [9.4, 3, 'axe'],
    [10.6, 0, 'mushroom'], [11.8, 1, 'recall'],
    [33, 0, 'coin'], [34.2, 1, 'bomb'], [35.4, 2, 'potion'], [36.6, 3, 'axe'],
    [59, 1, 'mushroom'], [60.5, 2, 'recall'], [62, 0, 'coin'],
    [85, 3, 'axe'], [86.5, 1, 'bomb'], [88, 0, 'potion'], [103.6, 0, 'coin'],
    /* more mushrooms from above, one every ~7 s, clear of the dodge windows */
    [24.5, 3, 'mushroom'], [31, 1, 'mushroom'], [38, 2, 'mushroom'],
    [53.5, 0, 'mushroom'], [80, 2, 'mushroom'], [89.5, 1, 'mushroom']
  ];
  var TAUNT = [
    ["you want the axe.", "the axe wants a reason."],
    ["not bad. i've heard worse from a kettle.", "again. faster."],
    ["last one. if you land this i'll feel something."]
  ];

  var actx = null, masterGain = null, scoreCache = null;
  var running = false, round = 0, notes = [], t0 = 0, lastSp = 0, lastJudgeSp = 0, phase = -1;
  var transportGen = 0, unlocked = false, heldSp = 0, resumePlayAt = -1;
  var holdReasons = new Set();
  var syncCtx = 0, syncPerf = 0;
  var judgedT = 0;
  var keys: any = {};
  var S: any = { brk: '', score: 0, combo: 0, health: 1, judgement: '', lastJudgeR: -1, taunt: '', countdown: '', round: 0,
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
  var lastFx = null, tAcc = 0, clearBoomed = false, failing = false, failSp = 0, failPrev = 0;
  function makeFx() { var a = NEU.anim.make(FXCFG); a.set('chart'); return a; }
  S.fx = makeFx();
  var pops = [], splashes = [];
  var raf = 0, soulF = null, hazBreak = -1, lastBrk = 0, loopSrc = null;
  var pendingWave = null, retFromX = 160, retFromY = 160;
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
  function ensureGain(a) {
    if (!masterGain || masterGain._ctx !== a) {
      masterGain = a.createGain();
      masterGain._ctx = a;
      masterGain.connect(a.destination);
    }
    syncMute();
  }
  function syncMute() {
    if (!actx || !masterGain) return;
    masterGain.gain.setValueAtTime((NEU.settings && NEU.settings.muted) ? 0 : 0.35, actx.currentTime);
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
  /* Validated getOutputTimestamp anchor with paired (currentTime, performance.now) fallback */
  function ctxAt(perfMs?) {
    var a = audio();
    var ct = a.currentTime;
    var given = typeof perfMs === 'number' && isFinite(perfMs) && perfMs > 0;
    if (!given) perfMs = performance.now(); /* unstamped callers still ride the output anchor */
    try {
      if (typeof a.getOutputTimestamp === 'function') {
        var tsOut = a.getOutputTimestamp();
        if (tsOut && isFinite(tsOut.contextTime) && isFinite(tsOut.performanceTime) &&
            tsOut.contextTime > 0 && tsOut.performanceTime > 0) {
          var pNow = performance.now();
          var ageMs = pNow - tsOut.performanceTime;
          var estNow = tsOut.contextTime + ageMs / 1000;
          if (Math.abs(ageMs) <= 250 && tsOut.contextTime <= ct && estNow <= ct + 0.02) {
            return tsOut.contextTime + (perfMs - tsOut.performanceTime) / 1000;
          }
        }
      }
    } catch (e0) {}
    if (!given) { syncCtx = ct; syncPerf = performance.now(); return ct; }
    if (ct === syncCtx) return ct;
    var pNow2 = performance.now();
    var d = (perfMs - pNow2) / 1000;
    syncCtx = ct; syncPerf = pNow2;
    if (!isFinite(d) || Math.abs(d) > 0.05 || d < -0.02) return ct;
    return ct + d;
  }
  function now(perfMs?) { return ctxAt(perfMs); }
  /* Signed calibration offset (applied once to judgements/holds/misses; songPos stays uncalibrated) */
  function offset() {
    var v = NEU.save && NEU.save.flag ? NEU.save.flag('opt_rhythm_offset') : 0;
    v = +v;
    return isFinite(v) ? Math.max(-0.25, Math.min(0.25, v)) : 0;
  }
  function songPos(perfMs?) {
    if (!unlocked || holdReasons.size > 0 || S.paused) return heldSp;
    var ct = ctxAt(perfMs);
    if (resumePlayAt >= 0 && ct < resumePlayAt) return heldSp;
    if (resumePlayAt >= 0 && ct >= resumePlayAt) resumePlayAt = -1;
    return ct - t0;
  }
  function judgePos(perfMs?) { return songPos(perfMs) - offset(); }
  function beatLen(sp?) { return 60 / tempoAt(sp === undefined ? (running ? songPos() : 0) : sp); }
  function blOf(sp) { return 60 / BPM[Math.min(sectionOf(sp), BPM.length - 1)]; }
  function ms(d) { return Math.floor(d * 1000 + 1e-6); }
  function sectionOf(sp) {
    var s = 0, i;
    for (i = 0; i < SEC.length; i++) if (sp >= SEC[i]) s = i;
    return s;
  }
  function breakPhase(sp) {
    var i, b, u;
    for (i = 0; i < BREAK_AT.length; i++) {
      b = BREAK_AT[i];
      if (sp >= b - EASE_IN && sp < b) { u = (sp - (b - EASE_IN)) / EASE_IN; return { i: i, name: 'in', u: u }; }
      if (sp >= b && sp < b + DODGE) return { i: i, name: 'dodge', u: 1 };
      if (sp >= b + DODGE && sp < RETURN_AT[i]) {
        u = (sp - (b + DODGE)) / (RETURN_AT[i] - (b + DODGE)); return { i: i, name: 'out', u: u };
      }
    }
    return null;
  }
  function songHasTail() {
    var i;
    for (i = 0; i < notes.length; i++) if (notes[i].t > 20) return true;
    return false;
  }

  function build(forYou) {
    var bl = beatLen(), off = forYou ? 4 : 0;
    return CHARTS[round].map(function (n) {
      var t = (off + n[0]) * bl;
      return { t: t, end: t + (n[2] || 0) * bl, lane: n[1], mine: forYou, hit: false, done: false };
    });
  }

  /* The song's four sections are generated, not hand-listed: each fills its
     whole 26 s with a call-and-response stream (his note, your echo four
     beats later), thins for the fill after the dodge, and never leaves more
     than MAX_GAP seconds of nothing outside the break windows. */
  function songChart(s) {
    var bl = 60 / BPM[Math.min(s, 2)];
    var span = (s === SECTIONS - 1 ? SONG : SEC[s + 1]) - SEC[s];
    var total = Math.floor(span / bl + 1e-6);
    var rel = BREAK_AT[s] - SEC[s];
    var d0 = (rel - EASE_IN - 0.3) / bl;      /* last beat still hittable before the ease-in */
    var d1 = (RETURN_AT[s] - SEC[s] + 0.3) / bl;  /* first beat after the bar-line return */
    var grid = s === 0 ? 1 : 0.5;
    var gapLim = Math.max(grid, Math.floor((MAX_GAP - 0.5) / bl / grid) * grid);
    var sameLim = Math.ceil(0.3 / bl / grid) * grid;
    /* a saved run seed varies charts without breaking replay determinism */
    var base = NEU.save && NEU.save.flag ? NEU.save.flag('rhythm_seed') : 0;
    base = +base; if (!isFinite(base)) base = 0;
    var out = [], seed = (977 + s * 131 + (base * 131 | 0)) & 0x7fffffff;
    var laneLast = [-99, -99, -99, -99];
    var lane = s & 3, lastM = -99, b;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    function free(bb) { return bb < d0 || bb > d1; }
    for (b = 0; b <= total - 2; b += grid) {
      /* the echo is four beats out, except the downbeat and the post-dodge
         fill, where a two-beat answer keeps the line moving. e only ever
         shrinks after the pickup, so must-gaps can't overshoot upward */
      var e = (b === 0 || b > d1) ? 2 : 4;
      if (b + e > total || SEC[s] + (b + e) * bl > SONG - 0.4) continue;
      var must = b < 3 * grid || (b + e) - lastM >= gapLim;
      var p = 0.5 + s * 0.13 + (b / total) * 0.3;
      if (b > d1) p = Math.max(p, 0.85);    /* the post-dodge fill breathes, but not dead */
      if (!must && rnd() > p) continue;
      if (!free(b) || !free(b + e)) continue; /* his beat and your echo both clear the dodge */
      var nl = lane, r = rnd();
      if (r < 0.68) nl = (lane + (rnd() < 0.5 ? -1 : 1) + 4) % 4;
      else nl = (lane + 2) % 4;
      if (nl === lane && rnd() < 0.6) nl = (nl + 1) % 4;
      if (b - laneLast[nl] < sameLim && !(must && (b + e) - lastM >= gapLim)) continue;
      var hold = 0;
      if (b % 4 === 0 && rnd() < 0.3 + s * 0.1 && b + e + 1.5 <= total && free(b + e + 1.5)) hold = 1.5;
      lane = nl; laneLast[nl] = b; lastM = b + e;
      out.push([b, nl, hold, e]);
    }
    return out;
  }
  function appendSong() {
    var i, s, chart, n, t, bl;
    for (s = 0; s < SECTIONS; s++) {
      bl = 60 / BPM[Math.min(s, 2)];
      chart = songChart(s);
      for (i = 0; i < chart.length; i++) {
        n = chart[i];
        t = SEC[s] + n[0] * bl;
        notes.push({ t: t, end: t + (n[2] || 0) * bl, lane: n[1], mine: false, hit: false, done: false });
        t = SEC[s] + ((n[3] || 4) + n[0]) * bl;
        notes.push({ t: t, end: t + (n[2] || 0) * bl, lane: n[1], mine: true, hit: false, done: false });
      }
    }
    /* The box opens on a downbeat and a chart note lands exactly on it: the
       dodge-to-chart hand-off is on the bar line, never mid-bar. */
    for (s = 0; s < SECTIONS; s++) {
      t = RETURN_AT[s];
      notes.push({ t: t, end: t, lane: (s + 2) % 4, mine: true, hit: false, done: false });
    }
    /* A pickup after the dodge keeps the longest wait inside MAX_GAP
       whatever the bar snapping does. */
    for (s = 0; s < SECTIONS; s++) {
      t = RETURN_AT[s] + 60 / BPM[Math.min(s, 2)];
      notes.push({ t: t, end: t, lane: (s + 1) % 4, mine: true, hit: false, done: false });
    }
    for (i = 0; i < ITEMS.length; i++) {
      notes.push({ t: ITEMS[i][0], end: ITEMS[i][0], lane: ITEMS[i][1], mine: true,
        hit: false, done: false, kind: ITEMS[i][2] });
    }
    /* an item and a chart note in one lane under 0.3 s would leave one of
       them unhittable: the item stays, the chart note is spent */
    var mn = [];
    for (i = 0; i < notes.length; i++) if (notes[i].mine) mn.push(notes[i]);
    mn.sort(function (a, b) { return a.t - b.t; });
    for (i = 1; i < mn.length; i++) {
      var p = mn[i - 1], c = mn[i];
      if (p.lane === c.lane && c.t - p.t < 0.3 && p.kind && !c.kind) c.done = true;
    }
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
    soulF = null; hazBreak = -1; lastBrk = 0; S.fbox = null; pendingWave = null;
    strike = null; releaseAt = -9; releaseAimAngle = 0;
  }
  /* the score, the streak and the judgement counts start from nothing */
  function resetScore() {
    S.score = 0; S.combo = 0; S.misses = 0; S.judged = 0; S.weight = 0; S.acc = 1; S.sick = 0; S.good = 0;
    S.consecMiss = 0; S.glare = false; S.lastJudgeR = -1; pops.length = 0;
  }
  /* Pre-rendered mono PCM buffer per round anchored to AudioContext clock after unlock */
  function tempoAt(sp) { return round === 0 ? BPM[Math.min(sectionOf(Math.max(sp, 0)), 2)] : BPM[round]; }
  function stopScore() {
    if (loopSrc) {
      if (loopSrc.stop) { try { loopSrc.stop(); } catch (e1) {} }
      if (loopSrc.disconnect) { try { loopSrc.disconnect(); } catch (e2) {} }
    }
    loopSrc = null;
  }
  function startScore(fromSp, leadSec?) {
    var gen = transportGen;
    stopScore();
    try {
      var a = audio();
      if (gen !== transportGen || !running || won) return;
      if (!unlocked) {
        heldSp = fromSp; t0 = a.currentTime - heldSp;
        return;
      }
      ensureGain(a);
      var sr = a.sampleRate || 44100;
      var scoreMod = NEU.merchantScore;
      var buf = null, p0 = p0Of(round);
      if (scoreMod) {
        var ev = scoreMod.eventsForRound(round, SCORE_TIMING, notes, getSeed());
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
      t0 = aStart - (p0 + bufOff);
      heldSp = fromSp;
      resumePlayAt = lead > 0 ? aStart : -1;
      var src = a.createBufferSource();
      src.buffer = buf;
      src.connect(masterGain);
      loopSrc = src;
      src.start(aStart, bufOff);
    } catch (e3) {}
  }
  function addHold(reason) {
    var wasHeld = holdReasons.size > 0 || S.paused;
    if (!wasHeld) heldSp = songPos();
    holdReasons.add(reason);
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
    resumePlayAt = -1;
    keys = {};
    stopScore();
  }
  /* lead: the first round of a fight, which opens with the intro */
  function startRound(lead?) {
    transportGen++;
    holdReasons.clear(); resumePlayAt = -1;
    introOn = !!lead; boomed = false;
    if (round === 0) { notes = []; appendSong(); }
    else notes = build(false).concat(build(true));
    var startAt = introOn ? p0Of(round) : (-4 * 60 / BPM[Math.min(round, BPM.length - 1)]);
    heldSp = startAt; lastSp = startAt; lastJudgeSp = startAt - offset();
    phase = 0; S.round = round; S.judgement = ''; S.paused = false;
    resetFeel();
    if (introOn) S.fx.set('intro');
    say(TAUNT[round][0]);
    var a = audio();
    unlocked = (a.state === 'running');
    t0 = a.currentTime - startAt;
    if (unlocked) startScore(startAt, 0);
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

  function addHealth(d) { S.health = Math.min(HEALTH_MAX, Math.max(0, S.health + d)); }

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
  function soulHit(haz?) {
    S.drainFrom = S.health / HEALTH_MAX;
    addHealth(-0.12);
    S.drainTo = S.health / HEALTH_MAX;
    S.drainT = performance.now();
    S.mercHit = now();                     /* he flinches when the soul connects */
    var hitInv = NEU.danmaku ? NEU.danmaku.IFRAMES : 1.1;
    S.soulInv = NEU.boss ? NEU.boss.iframes(hitInv) : hitInv;
    var sx = soulF ? soulF.x : 160, sy = soulF ? soulF.y : 160;
    impact('soul', sx, sy, haz);
    if (S.fbox && soulF) S.fbox.dmg(soulF.x, soulF.y - 14, '-' + Math.round((S.drainFrom - S.drainTo) * 100));
  }

  /* FNF's completion rank: (sick + good - misses) / judged */
  function rankOf() {
    if (!S.judged) return '';
    var c = (S.sick + S.good - S.misses) / S.judged;
    if (c >= 1) return S.sick === S.judged ? 'PERFECT!' : 'PERFECT';
    if (c >= 0.9) return 'EXCELLENT';
    if (c >= 0.8) return 'GREAT';
    if (c >= 0.6) return 'GOOD';
    return 'SHIT';
  }
  /* r: 0 sick, 1 good, 2 bad, 3 shit, 4 miss. ms: the timing error. */
  function judge(r, m, free?) {
    /* PBOT1 score curve: flat 500 inside 5 ms, then a sigmoid that floors at 9 */
    var curve = m < 5 ? 500 : Math.floor(500 * (1 - 1 / (1 + Math.exp(-0.08 * (m - 54.99)))) + 9);
    S.score += r === 4 ? -100 : curve;
    addHealth(HEALTH[r]);
    S.combo = BREAK[r] ? 0 : S.combo + 1;
    S.judgement = NAMES[r];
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
    pops.push({
      text: NAMES[r], x: g.popX, y: g.popY, t: judgedT, col: POPCOL[r],
      size: Math.max(24, 9 * g.P), r: r, combo: S.combo, missStreak: S.consecMiss
    });
  }

  /* Hold gains for the stretch since the last tick, in calibrated song time, while key is down. */
  function tick(jsp) {
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n.mine || !n.hit || n.done || !keys[LANES[n.lane]]) continue;
      var d = Math.min(jsp, n.end) - Math.max(lastJudgeSp, n.t);
      if (d > 0) { addHealth(0.12 * d); S.score += 250 * d; }
    }
    lastJudgeSp = jsp;
    lastSp = jsp + offset();
  }

  function applyKind(n, sp) {
    if (n.kind === 'coin') S.score += 200;
    else if (n.kind === 'potion') addHealth(0.3);
    else if (n.kind === 'axe') { S.blockLane = n.lane; S.blockUntil = sp + 2 * blOf(sp); }
    else if (n.kind === 'mushroom') { S.sway = still() ? 0 : 12; S.swayUntil = sp + 2; }
    else if (n.kind === 'recall') { S.consecMiss = 0; addHealth(0.15); }   /* the potion calls you back: the streak and some health */
    if (n.kind) impact('pickup');
  }
  /* mushroom notes fall from the top; every other note rises from the bottom */
  function dirOf(n) { return n.kind === 'mushroom' ? -1 : 1; }
  function press(lane, ev?) {
    if (!running || S.paused || holdReasons.size > 0 || !unlocked) return;
    var perf = ev && typeof ev.timeStamp === 'number' ? ev.timeStamp : undefined;
    var jsp = judgePos(perf), sp = jsp + offset();
    if (breakPhase(sp) || (introOn && sp < -4 * beatLen(sp))) return;      /* the mic intro has nothing to hit */
    if (lane === S.blockLane && sp < S.blockUntil) return;
    var best = null, bm = WINDOW_MS + 1;
    tick(jsp);
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n.mine || n.hit || n.done || n.lane !== lane) continue;
      var m = ms(Math.abs(n.t - jsp));
      if (m <= WINDOW_MS && m < bm) { bm = m; best = n; }
    }
    if (!best) {
      /* A release during pause clears the physical key. A hold can be picked up on resume. */
      if (notes.some(function (n) { return n.mine && n.lane === lane && n.hit && !n.done && jsp < n.end; })) return;
      judge(4, 0, true); return;
    }
    best.hit = true;
    confirmAt[1][lane] = singAt[1] = now(perf); singLane[1] = lane;
    if (best.kind === 'bomb') {
      best.done = true;
      judge(4, bm, true);
      return;
    }
    if (best.end === best.t) best.done = true;
    judge(bm <= EDGE[0] ? 0 : bm <= EDGE[1] ? 1 : bm <= EDGE[2] ? 2 : 3, bm);
    if (best.kind) applyKind(best, sp);
    blip(lane, true);
  }

  /* Key up: a hold released early loses 125 per second still owed past 160 ms. */
  function release(lane, ev?) {
    if (!running || S.paused || holdReasons.size > 0) return;
    var perf = ev && typeof ev.timeStamp === 'number' ? ev.timeStamp : undefined;
    var jsp = judgePos(perf);
    tick(jsp);
    notes.forEach(function (n) {
      if (!n.mine || n.lane !== lane || !n.hit || n.done) return;
      n.done = true;
      var rem = n.end - jsp;
      if (rem > DROP_AFTER) S.score -= 125 * rem;
    });
  }

  /* the one rAF handle: a second open() replaces the loop instead of
     doubling it, and close() cancels it */
  function loop() {
    if (raf && window.cancelAnimationFrame) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(step);
  }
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
      draw(songPos(ts)); return;
    }
    var sp = songPos(ts), jsp = sp - offset();
    S.countdown = countLabel(sp);
    S.section = sectionOf(sp);
    if (introOn) {
      if (sp < -4 * beatLen(sp)) {       /* the intro: mics, explosion, disco sphere */
        S.mode = 'intro'; S.brk = '';
        S.introT = sp + 4 * beatLen(sp) + INTRO;
        fxSync('intro', sp, S.introT);
        draw(sp);
        return;
      }
      introOn = false;
    }
    var bp = breakPhase(sp);
    if (msg && msg.style.visibility !== (bp ? 'hidden' : '')) msg.style.visibility = bp ? 'hidden' : '';
    if (bp) {
      runBreak(sp, bp);
      if (S.health <= 0) { lose(); return; }
      draw(sp);
      return;
    }
    S.mode = 'chart'; S.brk = ''; S.brkI = -1;
    fxSync('chart', sp, 0);
    S.arrowA = 1; S.la = [1, 1, 1, 1]; S.lf = [0, 0, 0, 0]; S.boxA = 0; S.fbox = null;
    S.hazards = []; S.telegraphs = []; pendingWave = null; soulF = null; S.soulInv = 0; S.wind = 0;

    var ph = ms(sp - 4 * beatLen(sp)) >= 0 ? 1 : 0;
    if (ph !== phase) { phase = ph; say(TAUNT[round][ph] || 'go.'); }
    tick(jsp);

    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n.done) continue;
      if (!n.mine) {
        if (sp >= n.t) {
          n.hit = n.done = true; blip(n.lane, false);
          confirmAt[0][n.lane] = singAt[0] = now(ts); singLane[0] = n.lane;
        }
      } else if (!n.hit && ms(jsp - n.t) > WINDOW_MS) {
        n.done = true;
        if (n.kind === 'bomb') S.score += 50;
        else judge(4, 0);
      } else if (n.hit && jsp >= n.end) {
        n.done = true;
      }
    }

    if (S.health <= 0 || S.consecMiss >= MAX_MISS) { lose(); return; }
    if (notes.every(function (n) { return n.done; })) {
      if (songHasTail()) { win(); return; }
      nextRound(); return;
    }
    draw(sp);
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
    if (unlocked) startScore(lead, 0); else t0 = now() - lead;
    return true;
  }
  function easeU(u) {
    if (u < 0) u = 0;
    if (u > 1) u = 1;
    if (still()) return 1;
    if (NEU.juice && NEU.juice.outCubic) return NEU.juice.outCubic(u);
    return u;
  }
  /* Four soul attacks, one per break, inside a fixed 320x320 local arena
     centered at (160, 160), each telegraphed inside the square before contact:
     0 volley: telegraphs sampled soul column, drops coins + off-lane axe (+ side coin / bottle)
       while keeping a second lane open;
     1 lobs: throws bottles from opposite edges through readable arcs, second aimed toward
       escape route, harmless bottom-edge glass, wisp leaves an exit lane;
     2 ring: flashes burst origin inside square away from heart, 8-axe fan with alternating speeds;
     3 wall: sweeps coin walls from alternating sides with moving 2-slot opening, marking sending
       edge and opening corridor. */
  var ARENA_SIZE = 320;
  var ARENA_BOX = { AX: 0, AY: 0, AW: ARENA_SIZE, AH: ARENA_SIZE };
  var WALL_SLOTS = 12;
  var WALL_GAPS = [0.2, 0.42, 0.7, 0.95, 0.7, 0.45, 0.2, 0.0, 0.24, 0.5, 0.28, 0.05];
  var BOTTLE_FLOOR = 292;
  var HZ_SCALE = 1.5, AXE_SCALE = 1.35;
  var HAZARD_RADIUS = { coin: 12, axe: 12, bottle: 10, wisp: 9 };
  function hitRadius(h) { return HAZARD_RADIUS[h.kind]; }
  function wallSlots(_g?) { return WALL_SLOTS; }
  /* x of a lobbed bottle thrown from x0 so that it is at row y with x equal tx (descending root) */
  function lobVx(x0, y0, vy, sy, tx) {
    var D = vy * vy - 560 * (y0 - sy), t = D > 0 ? (-vy + Math.sqrt(D)) / 280 : -vy / 280;
    return Math.max(-280, Math.min(280, (tx - x0) / Math.max(0.3, t)));
  }
  function planWave(pat, n, so, tb) {
    var side = n & 1, out = [], tele = [], k, a;
    var sx = Math.max(24, Math.min(ARENA_SIZE - 24, so ? so.x : ARENA_SIZE / 2));
    var sy = Math.max(24, Math.min(ARENA_SIZE - 24, so ? so.y : ARENA_SIZE / 2));
    if (pat === 0) {
      out.push({ kind: 'coin', x: sx, y: -14, vx: 0, vy: 190, grav: false, broke: false });
      tele.push({ kind: 'col', x: sx, dir: 1, col: '#FFE35A', born: tb || 0, ttl: WIND_UP + 0.28 });
      var ax = 160 - 115 * Math.sin(n * 1.7);
      if (Math.abs(ax - sx) < 64) ax = sx < 160 ? Math.min(290, sx + 72) : Math.max(30, sx - 72);
      out.push({ kind: 'axe', x: ax, y: -18, vx: 0, vy: 145, grav: false, broke: false, spin: 0 });
      tele.push({ kind: 'axeCol', x: ax, col: '#E04A6B', born: tb || 0, ttl: WIND_UP + 0.28 });
      if (!side) {
        var bSide = (n & 2) ? 1 : 0, bx0 = bSide ? ARENA_SIZE + 12 : -12, bvx = bSide ? -145 : 145;
        out.push({ kind: 'bottle', x: bx0, y: 144, vx: bvx, vy: -210, grav: true, broke: false, age: 0 });
        tele.push({ kind: 'lob', side: bSide, y: 144, x0: bx0, y0: 144, vx: bvx, vy: -210, col: '#7BE38A', born: tb || 0, ttl: WIND_UP + 0.28 });
      }
      if (n % 3 === 2) {
        out.push({ kind: 'coin', x: side ? ARENA_SIZE + 16 : -16, y: sy, vx: side ? -250 : 250, vy: 0, grav: false, broke: false });
        tele.push({ kind: 'row', y: sy, side: side, col: '#FFE35A', born: tb || 0, ttl: WIND_UP + 0.28 });
      }
    } else if (pat === 1) {
      var syT = Math.max(80, Math.min(268, sy));
      for (k = 0; k < 2; k++) {
        var from = (n + k) & 1, x0 = from ? ARENA_SIZE + 12 : -12, y0 = 144, vy0 = -210 - k * 35;
        var tx = k ? Math.max(32, Math.min(ARENA_SIZE - 32, sx + (sx < 160 ? 96 : -96))) : sx;
        var lvx = lobVx(x0, y0, vy0, syT, tx);
        out.push({ kind: 'bottle', x: x0, y: y0, vx: lvx, vy: vy0, grav: true, broke: false, age: 0 });
        tele.push({ kind: 'lob', side: from, y: y0, x0: x0, y0: y0, vx: lvx, vy: vy0, tx: tx, ty: syT, col: '#4AC2E0', born: tb || 0, ttl: WIND_UP + 0.34 });
      }
      if (n % 3 === 2) {
        var wx = sx < 160 ? 232 : 88;
        out.push({ kind: 'wisp', x: wx, y: -12, vx: 0, vy: 65, grav: false, broke: false, age: 0, spin: 0 });
        tele.push({ kind: 'zigzag', x: wx, dir: 1, col: '#C24AE0', born: tb || 0, ttl: WIND_UP + 0.34 });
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
      var ringTl: any = { kind: 'ring', x: ox, y: oy, aim: aim, col: '#C24AE0', born: tb || 0, ttl: WIND_UP + 0.18 };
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
      var ns = WALL_SLOTS, sh = ARENA_SIZE / ns, gap = Math.round(WALL_GAPS[n % WALL_GAPS.length] * (ns - 2)), v2 = ARENA_SIZE / 2.9;
      tele.push({ kind: 'wall', side: side, gap: gap, ns: ns, sh: sh, col: '#FFD34E', born: tb || 0, ttl: WIND_UP + 0.38 });
      for (k = 0; k < ns; k++) {
        if (k === gap || k === gap + 1) continue;
        out.push({ kind: 'coin', x: side ? ARENA_SIZE + 14 : -14, y: sh * (k + 0.5), vx: side ? -v2 : v2, vy: 0, grav: false, broke: false });
      }
    }
    for (k = 0; k < out.length; k++) { out[k].wave = n; out[k].entered = false; }
    return { i: pat, n: n, hazards: out, telegraphs: tele };
  }
  function spawnAt(pat, n, _g, so) { return planWave(pat, n, so, 0).hazards; }
  /* the dodge's spawns: plan telegraph at the start of the 0.30s wind-up, drop the wave at wt */
  function spawnHazards(i, tb, _g) {
    if (hazBreak !== i) {
      hazBreak = i; S.pattern = i; S.spawnN = 0; S.hazards = []; S.telegraphs = [];
      S.wind = 0; S.windN = 0; pendingWave = null;
    }
    var n = S.spawnN, wt = WIND_UP + n * PAT_GAP[i] * (NEU.boss ? NEU.boss.mul('gap') : 1);
    if (tb >= wt - WIND_UP && tb < wt) {
      /* he leans back and raises a hand before every wave — the tell is the
         same length as the arrows' fold, so the player can read it */
      S.wind = Math.max(0, Math.min(1, (tb - (wt - WIND_UP)) / WIND_UP));
      if (!pendingWave || pendingWave.i !== i || pendingWave.n !== n) {
        pendingWave = planWave(i, n, soulF, tb);
        S.telegraphs = pendingWave.telegraphs.slice();
      }
    } else if (tb >= wt) {
      S.wind = 0; S.windN++;
      var wave = (pendingWave && pendingWave.i === i && pendingWave.n === n) ? pendingWave : planWave(i, n, soulF, tb);
      pendingWave = null;
      releaseAt = now();
      if (i === 2 && wave.telegraphs && wave.telegraphs[0]) {
        var rtl = wave.telegraphs[0];
        releaseAimAngle = Math.atan2(rtl.y - 160, rtl.x + 80);
      }
      S.hazards = S.hazards.concat(wave.hazards);
      S.telegraphs = wave.telegraphs.slice();
      S.spawnN++;
    }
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
    var dt = Math.max(0, Math.min(0.05, sp - lastBrk));
    lastBrk = sp;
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
      S.hazards = []; S.telegraphs = []; pendingWave = null; S.wind = 0; strike = null;
      var revU = still() ? 1 : Math.max(0, Math.min(1, e / 0.15));
      S.arrowA = 1 - revU; S.soulA = revU; S.boxA = revU;
      soulF.x = 160; soulF.y = 160;
    } else if (bp.name === 'out') {
      /* hazards clear at once, reverse 150 ms opacity reveal onto the bar line */
      S.hazards = []; S.telegraphs = []; pendingWave = null; S.wind = 0; strike = null;
      var rem = RETURN_AT[bp.i] - sp;
      var outU = still() ? 0 : Math.max(0, Math.min(1, 1 - rem / 0.15));
      S.arrowA = outU; S.boxA = 1 - outU; S.soulA = 1 - outU;
    } else {
      /* active dodge: stable 320x320 square, heart inside, hits & dash active */
      S.arrowA = 0; S.soulA = 1; S.boxA = 1;
      if (enter) { soulF.x = 160; soulF.y = 160; }
      spawnHazards(bp.i, sp - b0, g);
      var mk = {
        left: !!keys[LANES[0]], down: !!keys[LANES[1]],
        up: !!keys[LANES[2]], right: !!keys[LANES[3]], focus: !!keys.focus
      };
      if (dm) {
        dm.move(soulF, mk, dt, box, null, g.boxScale);
        dm.tick(soulF, dt, null);
      }
      S.soulInv = Math.max(0, S.soulInv - dt);
      if (f) {
        f.cx = 160; f.cy = 160;
        fbTicks(dt);
        f.soul.x = soulF.x; f.soul.y = soulF.y;
        f.rebuild();
      }
      var playerR = (dm ? dm.soul.R : 3.2) / g.boxScale;
      var hi, hdt = dt * (NEU.boss ? NEU.boss.mul('bulletSpeed') : 1) * projStepScale(g);
      var keep = [];
      for (hi = 0; hi < S.hazards.length; hi++) {
        var h = S.hazards[hi];
        h.x += h.vx * hdt; h.y += h.vy * hdt;
        if (h.grav) h.vy += 280 * hdt;
        if (h.kind === 'axe') h.spin += hdt * 4;
        if (h.kind === 'wisp') {
          h.age += hdt;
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
        if (S.soulInv > 0) continue;
        var dx = soulF.x - h.x, dy = soulF.y - h.y, hr = hitRadius(h) + playerR;
        var distSq = dx * dx + dy * dy, graze = hr + 8 / g.boxScale;
        if (!h.grazed && distSq < graze * graze) {
          h.grazed = true;
          if (!still() && soulF.clock - soulF.grazeAt >= 0.34) {
            soulF.grazeAt = soulF.clock;
            soulF.grazeFlashT = 0.12;
            if (NEU.sfx && NEU.sfx.tick) NEU.sfx.tick();
          }
        }
        if (distSq < hr * hr && !(soulF.dashI > 0)) soulHit(h);
      }
      S.hazards = keep;
    }
    S.soulx = soulF.x; S.souly = soulF.y;
  }

  function nextRound() {
    round++;
    if (round >= CHARTS.length) { win(); return; }
    startRound();
  }

  function win() {
    running = false;
    won = true;
    winAt = performance.now();
    releaseTransport();
    S.fx.set('clear');
    S.mode = 'clear'; S.brk = ''; S.brkI = -1; S.boxA = 0; S.hazards = []; S.telegraphs = []; pendingWave = null; soulF = null;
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
    running = false;
    releaseTransport();
    resetScore();                        /* a death wipes the score */
    /* forced cut: no easing out of whatever phase it was, the arena and the soul are gone, then the shake */
    S.fx.set('fail', true); S.hazards = []; S.telegraphs = []; pendingWave = null; S.boxA = 0; S.soulA = 0; S.fbox = null; soulF = null;
    impact('fail');
    failSp = songPos(); failing = true; failPrev = performance.now();
    if (msg) {
      placeMsg(true);
      msg.style.visibility = '';
      msg.hidden = false;
      msg.innerHTML = 'he stops, mid-bar. "no."' +
        '<br><small>' + keycap('Z') + '<span class="glyph__copy">enter to go again</span>' + keycap('X') + '<span class="glyph__copy">dash</span>' +
        keycap('← ↓ ↑ →') + '<span class="glyph__copy">soul</span>' + keycap('ESC') + '<span class="glyph__copy">leave</span></small>';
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
  addEventListener('resize', function () { layout(); if (!wrap.hidden && (!running || S.paused)) draw(songPos()); });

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
  function geom() {
    var w = innerWidth, h = innerHeight, tall = h > w;
    var P = Math.max(3, Math.min(6, Math.floor(h / 180)));
    var baseline = h - 52 * P;
    var boxSize = floor4(Math.max(64, Math.min(560, (2 * h) / 3, baseline - 8 - 6 * P)));
    var boxX = Math.round((w - boxSize) / 2);
    var boxY = Math.round(Math.max(6 * P, Math.min(baseline - 8 - boxSize, (6 * P + (baseline - 8 - boxSize)) / 2)));
    var boxCx = boxX + (boxSize >> 1), boxCy = boxY + (boxSize >> 1);
    var boxScale = boxSize / ARENA_SIZE;
    var C = Math.max(2, Math.round(2 * boxScale));

    var who = [boxX - 46 * P, boxX + boxSize + 46 * P];
    var pitch = 18 * P;
    var colLeft = who[1] - 2 * pitch;
    var colRight = who[1] + 2 * pitch;
    var mineX = colLeft + (P >> 1);
    var head = baseline - 52 * P;
    var strumY = head - N * P - 16;
    var noteStartY = h;

    var bayX = mineX - P;
    var bayW = 3 * pitch + N * P + 2 * P;
    var dlgH = 20 * P;
    var dlgBottom = 4 * P;
    var dlgY = h - dlgBottom - dlgH;
    var statusH = 18 * P;
    var by = dlgY - 2 * P - statusH;
    var hudX = Math.max(16, who[0] - 30 * P);
    var hudRight = Math.max(hudX + 240, bayX - 3 * P);
    var hudW = hudRight - hudX;
    var scoreY = by + Math.round(statusH * 0.68);

    var popX = who[1];
    var popY = Math.max(11 * P, strumY - 14 * P);
    var chestX = who[1], chestY = baseline - 22 * P;

    return {
      w: w, h: h, P: P, C: C, s: P, hs: P, pitch: pitch, pitchH: pitch,
      colLeft: colLeft, colRight: colRight, noteStartY: noteStartY,
      hisX: who[0] - 2 * pitch, hisY: strumY, mineX: mineX, cx: who[1], strumY: strumY,
      baseline: baseline, stage: baseline, by: by, statusH: statusH, scoreY: scoreY,
      hudX: hudX, hudW: hudW, dlgY: dlgY, dlgH: dlgH, bayX: bayX, bayW: bayW,
      floor: h, battleTop: 6 * P, battleBottom: baseline, usableH: baseline - 6 * P,
      tall: tall, who: who, cs: P, head: head, popX: popX, popY: popY,
      chestX: chestX, chestY: chestY,
      boxX: boxX, boxY: boxY, boxSize: boxSize, boxCx: boxCx, boxCy: boxCy, boxScale: boxScale,
      arenaSize: ARENA_SIZE,
      K: 1000 * PIXELS_PER_MS * SPEED[Math.min(round, SPEED.length - 1)]
    };
  }

  function text(str, x, y, size, col, align?) {
    var rx = Math.round(x), ry = Math.round(y), sz = Math.round(size);
    ctx.font = sz + 'px "Determination Mono","Determination Sans","Pixelify Sans",monospace';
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
  var stageCache: any = { key: '', wall: null, counter: null };
  function ensureStageBake(g) {
    var key = g.w + '|' + g.h + '|' + g.P + '|' + (won ? 1 : 0);
    if (stageCache.key === key && stageCache.wall && stageCache.counter) return stageCache;
    var P = g.P, mx = g.who[0], base = g.baseline;
    var wall = mkc(g.w, g.h), wg = wall.getContext('2d');
    var counter = mkc(60 * P, 24 * P), cg = counter.getContext('2d');
    if (wg) {
      var R = function (lx, ly, lw, lh, col) {
        wg.fillStyle = col;
        wg.fillRect(mx + lx * P, base + ly * P, lw * P, lh * P);
      };
      /* Flat coal wall and quiet floor */
      wg.fillStyle = '#120F18';
      wg.fillRect(0, 0, g.w, g.h);
      wg.fillStyle = '#14111A';
      wg.fillRect(0, base, g.w, g.h - base);

      /* Brick courses anchored to (mx, base) on P at <= 1.15:1 against coal */
      var bricks = ['#17131E', '#191521', '#15111B'];
      var bx0 = Math.floor(-mx / (10 * P)) - 1, bx1 = Math.ceil((g.w - mx) / (10 * P)) + 1;
      for (var row = 0; base - (row + 1) * 4 * P > -4 * P; row++) {
        var stagger = (row & 1) ? 5 : 0;
        var ly = -4 * (row + 1);
        for (var col = bx0; col <= bx1; col++) {
          var lx = col * 10 + stagger;
          R(lx, ly, 9, 3, bricks[(row * 2 + ((col + 99) % 3)) % 3]);
        }
      }

      /* Baseline 4P plank band in muted counter-top tones (<= 1.4:1 against coal) */
      var pStart = Math.floor(-mx / (12 * P)) - 1, pEnd = Math.ceil((g.w - mx) / (12 * P)) + 1;
      R(pStart * 12, 0, (pEnd - pStart + 1) * 12, 1, '#261B15');
      for (var pi = pStart; pi <= pEnd; pi++) {
        R(pi * 12, 1, 11, 3, (pi & 1) ? '#1E1511' : '#221813');
        R(pi * 12 + 11, 1, 1, 3, '#140E0C');
      }

      /* 76-logical slatted plum shutter behind Merchant (x -38..+38, y -76..-18) */
      R(-38, -76, 76, 58, '#160F1C');
      for (var sy = -73; sy < -18; sy += 4) {
        R(-36, sy, 72, 3, '#1E1426');
        R(-36, sy + 3, 72, 1, '#120F18');
      }
      /* Stepped oxblood valance above shutter */
      for (var vx = -38; vx < 38; vx += 8) {
        R(vx, -79, 8, 2, '#35151E');
        R(vx + 6, -79, 2, 2, '#250E15');
        R(vx + 2, -77, 4, 1, '#35151E');
      }

      /* Pendant lamp over till + three static two-tone dither rings <= 1.3:1 */
      var lx0 = 18, ly0 = -64;
      R(lx0, -140, 1, 74, '#241B16');
      R(lx0 - 4, ly0 - 2, 8, 2, '#2B1F17');
      R(lx0 - 3, ly0, 6, 1, '#36271C');
      R(lx0 - 1, ly0 + 1, 2, 1, '#403220');
      var rings = [
        { r: 8, col: '#251D1B' },
        { r: 15, col: '#1E1719' },
        { r: 23, col: '#181317' }
      ];
      for (var dy = -23; dy <= 23; dy++) {
        for (var dx = -23; dx <= 23; dx++) {
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > 23 || dist < 3) continue;
          if (((dx + dy) & 1) !== 0) continue;
          var rcol = dist <= 8 ? rings[0].col : dist <= 15 ? rings[1].col : rings[2].col;
          R(lx0 + dx, ly0 + 2 + dy, 1, 1, rcol);
        }
      }

      /* Wager axe (24x40 logical on two brass pegs, up-left) — omitted after win */
      if (!won) {
        var ax = -34, ay = -66;
        /* Two brass pegs */
        R(ax + 5, ay + 10, 3, 2, '#3E3219');
        R(ax + 15, ay + 10, 3, 2, '#3E3219');
        /* Vertical-tilted oversized axe silhouette (<= 1.5:1 against coal) */
        R(ax + 10, ay + 4, 3, 34, '#261C15'); /* walnut haft */
        R(ax + 11, ay + 4, 1, 34, '#2E2219');
        R(ax + 10, ay + 34, 3, 3, '#382B18'); /* pommel cap */
        /* Broad steel head & dull steel edge */
        R(ax + 4, ay + 4, 7, 12, '#272B33');
        R(ax + 3, ay + 6, 2, 8, '#2C303A');
        R(ax + 2, ay + 7, 1, 6, '#323741');  /* dull steel edge */
        R(ax + 13, ay + 6, 4, 7, '#272B33');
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
    stageCache = { key: key, wall: wall, counter: counter };
    return stageCache;
  }

  function stage(g) {
    var b = ensureStageBake(g);
    if (b.wall) ctx.drawImage(b.wall, 0, 0, g.w, g.h);
  }
  function counterFront(g) {
    var b = ensureStageBake(g);
    if (b.counter) ctx.drawImage(b.counter, g.who[0] - 30 * g.P, g.baseline - 24 * g.P, 60 * g.P, 24 * g.P);
  }

  /* Merchant on the left (behind counter), Player on the right (facing left). */
  var INKC = '#12081E';
  function merchantState(sp, t) {
    var mercHitA = S.mercHit === undefined ? 9 : t - S.mercHit;
    var flinch = mercHitA < 0.3;
    var age = t - singAt[0], sing = age >= 0 && age < 0.18;
    var breath = !still() && beatFrac(sp) < 0.25 ? 1 : 0;
    var pose = 'idle', aimX = 0, aimY = 0;
    if (won) pose = 'slump';
    else if (flinch) pose = 'flinch';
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
      flinch: flinch, slump: won, glare: S.glare,
      pattern: S.brkI, aimAngle: releaseAimAngle, aimX: aimX, aimY: aimY
    };
  }
  function drawMerchantLayer(g, sp, t) {
    var MD = NEU.merchantDuel;
    if (!MD) return;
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
      slump: mst.slump, glare: mst.glare, pupilX: mp.px, pupilY: mp.py
    });
  }
  function drawPlayerLayer(g, t) {
    var A = art(), P = g.P, MD = NEU.merchantDuel;
    var px = g.who[1], py = g.baseline;
    var mercHitA = S.mercHit === undefined ? 9 : t - S.mercHit;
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
    var poses = ['idle', 'call0', 'call1', 'call2', 'call3', 'raise0', 'raise1', 'raise2', 'raise3', 'release', 'flinch', 'slump'];
    var maxDisp = 0;
    for (var i = 0; i < poses.length; i++) {
      var mp = MD.merchantPose({ pose: poses[i], breath: 0, pattern: 0 });
      if (!mp) maxDisp = 999;
    }
    var pFrames = ['idle', 'guard', 'hurt', 'victory'];
    for (var j = 0; j < pFrames.length; j++) {
      if (!A.player || !A.player[pFrames[j]] || A.player[pFrames[j]].height !== 52) maxDisp = 999;
    }
    return { hasPoseAnchors: true, maxDisp: maxDisp, merchantY: g.baseline, playerY: g.baseline };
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
        var lx0 = tl.x0 !== undefined ? tl.x0 : (tl.side ? ARENA_SIZE + 12 : -12);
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
      sm: P <= 3 ? 12 : P === 4 ? 14 : 20,
      md: P <= 3 ? 14 : P === 4 ? 18 : 26,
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

  /* Top Status Console: 3 structured Deltarune zones (Portrait + HP | Round & Sec Pips | Score, Acc & Streak). */
  function healthBar(g, t?) {
    var bx = g.hudX, by = g.by, pw = g.hudW, ph = g.statusH, P = g.P;
    var F = hudFonts(P), u = F.u;
    var A = art(), hp = Math.max(0, Math.min(1, S.health / HEALTH_MAX));
    var nowT = t === undefined ? now() : t;
    var hurt = S.mercHit !== undefined && (nowT - S.mercHit) >= 0 && (nowT - S.mercHit) < 0.3;
    var lowHp = hp <= 0.25;

    battlePanel(bx, by, pw, ph, {
      u: u,
      brass: true,
      topCol: hurt ? '#E04A6B' : '#A88EC2',
      botCol: hurt ? '#8A2038' : '#685082'
    });

    var z1W = Math.round(pw * 0.45);
    var z2W = Math.round(pw * 0.27);
    var z2X = bx + z1W;
    var z3X = z2X + z2W;
    var z3W = pw - z1W - z2W;

    pxHudDivider(z2X, by + 3 * P, by + ph - 3 * P, u);
    pxHudDivider(z3X, by + 3 * P, by + ph - 3 * P, u);

    var pad = 3 * P;
    var row1Y = by + Math.round(ph * 0.33);
    var row2Y = by + Math.round(ph * 0.70);

    /* Zone 1: Framed player portrait + beveled HP bar */
    var slotW = 13 * P, slotH = 12 * P;
    var slotX = bx + pad, slotY = by + ((ph - slotH) >> 1);
    var headScale = Math.max(1, P - (P >= 6 ? 1 : 0));
    if (A.head && A.head.width * P <= slotW - 2 * u) headScale = P;
    pxPortraitSlot(
      slotX, slotY, slotW, slotH, u, A.head, headScale,
      hurt ? '#FF8CA3' : lowHp ? '#E4C46A' : '#967CB2',
      hurt ? '#8A2038' : '#4E3B66',
      hurt ? '#2B101C' : '#171122'
    );

    var barX = slotX + slotW + 3 * P;
    var barW = Math.max(72, z2X - pad - barX);
    var barH = 4 * P;
    var barY = row2Y - (barH >> 1);

    text('HP', barX, row1Y, F.sm, '#FFE35A', 'left');
    if (lowHp) {
      pxPill(barX + 7 * P, row1Y - Math.round(2.2 * P), 13 * P, Math.round(4.4 * P), '#3B1120', '#E04A6B', 'LOW!', '#FFB0C0', F.sm);
    }
    text(Math.round(hp * 100) + '%', barX + barW, row1Y, F.lg, lowHp ? '#FF8CA3' : '#F5E9E0', 'right');

    /* Outer HP casing + recessed track + quarter ticks */
    ctx.fillStyle = '#07050A';
    ctx.fillRect(barX - u, barY - u, barW + 2 * u, barH + 2 * u);
    ctx.fillStyle = lowHp ? '#8A3048' : '#6A5284';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#20122C';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = '#352046';
    for (var qt = 1; qt <= 3; qt++) {
      ctx.fillRect(barX + Math.round((barW * qt) / 4), barY + barH - Math.max(2, P), u, Math.max(2, P));
    }

    var fill = Math.round(barW * hp);
    if (fill > 0) {
      var hiH = Math.max(2, P);
      var shH = Math.max(2, P >> 1);
      ctx.fillStyle = lowHp ? '#E04A6B' : '#A85CC8';
      ctx.fillRect(barX, barY, fill, barH);
      ctx.fillStyle = lowHp ? '#FFA3B5' : '#DEA6F7';
      ctx.fillRect(barX, barY, fill, hiH);
      ctx.fillStyle = lowHp ? '#8A1E38' : '#692F85';
      ctx.fillRect(barX, barY + barH - shH, fill, shH);
      if (fill >= u) {
        ctx.fillStyle = lowHp ? '#FFD6DF' : '#F5DEFF';
        ctx.fillRect(barX + fill - u, barY, u, barH - shH);
      }
    }
    if (S.drainFrom !== S.drainTo) {
      var chip = Math.max(0, 1 - (performance.now() - S.drainT) / (DRAIN_T * 1000));
      if (chip === 0) S.drainFrom = S.drainTo;
      var drainW = Math.max(0, Math.round(barW * S.drainFrom) - fill);
      if (drainW > 0) {
        ctx.globalAlpha = chip;
        ctx.fillStyle = '#FFF1D6';
        ctx.fillRect(barX + fill, barY, drainW, barH);
        ctx.globalAlpha = 1;
      }
    }

    /* Zone 2: Round & Section / Wave tracker with pixel pips */
    var z2L = z2X + pad, z2R = z3X - pad;
    var rndTitle = (z2W < 185 ? 'RND ' : 'ROUND ') + (round + 1) + '/' + CHARTS.length;
    text(rndTitle, z2L, row1Y, F.sm, round === CHARTS.length - 1 ? '#FFE35A' : '#F5E9E0', 'left');

    var pipS = 3 * P, pipGap = Math.max(3, P + 1);
    var rndTotalW = CHARTS.length * pipS + (CHARTS.length - 1) * pipGap;
    var rpX0 = z2R - rndTotalW;
    for (var ri2 = 0; ri2 < CHARTS.length; ri2++) {
      var rpx = rpX0 + ri2 * (pipS + pipGap), rpy = row1Y - (pipS >> 1);
      ctx.fillStyle = '#07050A';
      ctx.fillRect(rpx - 1, rpy - 1, pipS + 2, pipS + 2);
      if (ri2 < round) {
        ctx.fillStyle = '#B88D38'; ctx.fillRect(rpx, rpy, pipS, pipS);
        ctx.fillStyle = '#E4C46A'; ctx.fillRect(rpx, rpy, pipS, u);
      } else if (ri2 === round) {
        ctx.fillStyle = '#E4C46A'; ctx.fillRect(rpx, rpy, pipS, pipS);
        ctx.fillStyle = '#FFF3B8'; ctx.fillRect(rpx, rpy, pipS, u);
      } else {
        ctx.fillStyle = '#21182E'; ctx.fillRect(rpx, rpy, pipS, pipS);
        ctx.fillStyle = '#5B4672'; ctx.fillRect(rpx, rpy, pipS, 1);
      }
    }

    var inSoul = S.mode === 'break' && S.brkI >= 0;
    var activeSec = inSoul ? S.brkI : S.section;
    var secTitle = (inSoul ? 'ATK ' : 'SEC ') + (activeSec + 1) + '/' + SECTIONS;
    text(secTitle, z2L, row2Y, F.sm, inSoul ? '#FFE35A' : '#D7C8DF', 'left');

    var spW = Math.max(6, Math.round(2.5 * P)), spH = Math.max(6, Math.round(2.5 * P)), spGap = Math.max(2, P);
    var secTotalW = SECTIONS * spW + (SECTIONS - 1) * spGap;
    var spX0 = z2R - secTotalW;
    for (var si = 0; si < SECTIONS; si++) {
      var spx = spX0 + si * (spW + spGap), spy = row2Y - (spH >> 1);
      ctx.fillStyle = '#07050A';
      ctx.fillRect(spx - 1, spy - 1, spW + 2, spH + 2);
      if (si < activeSec) {
        ctx.fillStyle = '#7E5296'; ctx.fillRect(spx, spy, spW, spH);
      } else if (si === activeSec) {
        ctx.fillStyle = inSoul ? '#FFE35A' : '#D59BF0'; ctx.fillRect(spx, spy, spW, spH);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(spx, spy, spW, Math.max(1, u - 1));
      } else {
        ctx.fillStyle = '#21182E'; ctx.fillRect(spx, spy, spW, spH);
        ctx.fillStyle = '#5B4672'; ctx.fillRect(spx, spy, spW, 1);
      }
    }

    /* Zone 3: Score, Accuracy & Streak / Danger badge */
    var z3L = z3X + pad, z3R = bx + pw - pad;
    text('SCORE', z3L, row1Y, F.sm, '#C8B6D8', 'left');
    text(String(Math.floor(S.score)), z3R, row1Y, F.lg, S.combo >= 10 ? '#FFE35A' : '#F5E9E0', 'right');

    var accText = (z3W < 190 ? '' : 'ACC ') + (S.acc * 100).toFixed(1) + '%';
    text(accText, z3L, row2Y, F.sm, '#D7C8DF', 'left');

    var pillW = Math.min(Math.round(z3W * 0.44), 22 * P), pillH = Math.round(4.6 * P);
    var pillX = z3R - pillW, pillY = row2Y - (pillH >> 1);
    if (S.consecMiss >= 2) {
      pxPill(pillX, pillY, pillW, pillH, '#3B1120', '#E04A6B', 'MISS ' + S.consecMiss + '/5', '#FFB0C0', F.sm);
    } else if (S.combo >= 10) {
      pxPill(pillX, pillY, pillW, pillH, '#2E2210', '#E4C46A', 'x' + S.combo, '#FFE35A', F.sm);
    } else if (S.combo >= 2) {
      pxPill(pillX, pillY, pillW, pillH, '#13291E', '#7BE38A', 'x' + S.combo, '#C9F7D0', F.sm);
    } else {
      var idleBadge = S.judged ? (rankOf() || 'x0') : 'READY';
      pxPill(pillX, pillY, pillW, pillH, '#1B1426', '#5E4874', idleBadge, '#D7C8DF', F.sm);
    }
  }

  /* Bottom Battle Box: Merchant Portrait + Taunt + Call/Echo Metronome (Rhythm)
     OR Soul Crest + Attack Pattern Banner + Segmented Wave Timer (Soul). */
  function dialogueAndTactics(g, sp, t) {
    var bx = g.hudX, dy = g.dlgY, pw = g.hudW, ph = g.dlgH, P = g.P;
    var F = hudFonts(P), u = F.u;
    var A = art();
    var pad = 3 * P;
    var slotW = 13 * P, slotH = 14 * P;
    var slotX = bx + pad, slotY = dy + ((ph - slotH) >> 1);
    var contentX = slotX + slotW + 3 * P;
    var rightX = bx + pw - pad;
    var row1Y = dy + Math.round(ph * 0.30);
    var row2Y = dy + Math.round(ph * 0.69);

    if (S.mode === 'break') {
      var idx = Math.max(0, Math.min(PAT_NAME.length - 1, S.brkI >= 0 ? S.brkI : 0));
      var patCol = PAT_COL[idx];
      battlePanel(bx, dy, pw, ph, {
        u: u,
        brass: true,
        topCol: '#D6B25E',
        botCol: '#8A6828',
        headerH: Math.round(ph * 0.44),
        headerCol: '#17121E'
      });

      var heartScale = Math.max(1, P - (P >= 6 ? 1 : 0));
      if (A.soulIcon && A.soulIcon.width * P <= slotW - 2 * u) heartScale = P;
      pxPortraitSlot(slotX, slotY, slotW, slotH, u, A.soulIcon, heartScale, patCol, '#6A3852', '#1C101A');

      pxDiamond(contentX + u, row1Y, u, patCol);
      var titleStr = (pw < 660 ? 'ATTACK: ' : 'SOUL ATTACK  ·  ') + PAT_NAME[idx].toUpperCase();
      text(titleStr, contentX + 4 * u + 4, row1Y, F.sm, '#FFE35A', 'left');

      /* Segmented 10-pip wave survival timer on top-right */
      var elapsed = S.brk === 'in' ? 0 : S.brk === 'out' ? DODGE : Math.max(0, Math.min(DODGE, sp - BREAK_AT[idx]));
      var remFrac = Math.max(0, Math.min(1, 1 - elapsed / DODGE));
      var timeTag = S.brk === 'in' ? 'BRACE' : S.brk === 'out' ? 'CLEAR' : Math.max(1, Math.ceil(DODGE - elapsed)) + 'S';
      text(timeTag, rightX, row1Y, F.sm, '#F5E9E0', 'right');

      var segN = 10, segW = 2 * P, segH = Math.round(2.4 * P), segGap = Math.max(2, P >> 1);
      var segTotalW = segN * segW + (segN - 1) * segGap;
      var segX0 = rightX - Math.round(F.sm * 3.8) - segTotalW;
      var litSegs = Math.ceil(remFrac * segN);
      for (var k = 0; k < segN; k++) {
        var sx = segX0 + k * (segW + segGap), sy = row1Y - (segH >> 1);
        ctx.fillStyle = '#07050A';
        ctx.fillRect(sx - 1, sy - 1, segW + 2, segH + 2);
        if (k < litSegs) {
          ctx.fillStyle = patCol; ctx.fillRect(sx, sy, segW, segH);
          ctx.fillStyle = '#FFF3DC'; ctx.fillRect(sx, sy, segW, Math.max(1, u - 1));
        } else {
          ctx.fillStyle = '#20182C'; ctx.fillRect(sx, sy, segW, segH);
        }
      }

      pxAsterisk(contentX + 2 * u, row2Y, Math.max(1, u - 1), '#FFE35A');
      var hint = pw < 680 ? SOUL_HINTS_SHORT[idx] : SOUL_HINTS[idx];
      text(hint, contentX + 5 * u + 6, row2Y, F.md, '#F5E9E0', 'left');
      return;
    }

    /* Rhythm phase dialogue box */
    var merchSing = (t - singAt[0]) >= 0 && (t - singAt[0]) < 0.24;
    battlePanel(bx, dy, pw, ph, {
      u: u,
      brass: true,
      topCol: S.glare ? '#E04A6B' : '#A88EC2',
      botCol: S.glare ? '#8A2038' : '#685082',
      headerH: Math.round(ph * 0.44),
      headerCol: '#140F1D'
    });

    var mSpr = S.glare ? A.merchGlare : A.merchHead;
    var mScale = Math.max(1, P - 1);
    if (mSpr && mSpr.width * P <= slotW - 2 * u && mSpr.height * P <= slotH - 2 * u) mScale = P;
    pxPortraitSlot(
      slotX, slotY, slotW, slotH, u, mSpr, mScale,
      S.glare ? '#FF8CA3' : merchSing ? '#FFE35A' : '#C8A04A',
      S.glare ? '#8A2038' : '#5E4622',
      S.glare ? '#26101B' : '#181222'
    );

    pxDiamond(contentX + u, row1Y, u, S.glare ? '#FF8CA3' : '#E4C46A');
    text(S.glare ? 'MERCHANT  ·  GLARING' : 'MERCHANT', contentX + 4 * u + 4, row1Y, F.sm, S.glare ? '#FF8CA3' : '#E4C46A', 'left');

    /* 4-beat pixel metronome + call/echo turn cue on top-right */
    var mPipS = Math.max(5, 2 * P), mGap = Math.max(3, P);
    var mTotalW = 4 * mPipS + 3 * mGap;
    var mX0 = rightX - mTotalW;
    var curBeat = sp >= -4 * beatLen(sp) ? (((Math.floor(beatNum(sp) + 1e-6) % 4) + 4) % 4) : -1;
    for (var bi = 0; bi < 4; bi++) {
      var mx2 = mX0 + bi * (mPipS + mGap), my2 = row1Y - (mPipS >> 1);
      ctx.fillStyle = '#07050A';
      ctx.fillRect(mx2 - 1, my2 - 1, mPipS + 2, mPipS + 2);
      if (bi === curBeat && !S.paused) {
        ctx.fillStyle = bi === 0 ? '#FFE35A' : '#D59BF0';
        ctx.fillRect(mx2, my2, mPipS, mPipS);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(mx2, my2, mPipS, 1);
      } else {
        ctx.fillStyle = '#221930';
        ctx.fillRect(mx2, my2, mPipS, mPipS);
      }
    }

    var bl = beatLen(sp);
    var yourTurn = false;
    if (sp >= 0) {
      for (var ni = 0; ni < notes.length; ni++) {
        var nn = notes[ni];
        if (nn.mine && !nn.done && !nn.kind && nn.t >= sp - 0.16 && nn.t <= sp + 1.8 * bl) { yourTurn = true; break; }
      }
    }
    var cueStr = S.mode === 'intro' ? 'PRELUDE · [Z] SKIP'
      : sp < 0 ? 'GET READY'
      : yourTurn ? 'YOUR ECHO'
      : (t - singAt[0] >= 0 && t - singAt[0] < 0.55) ? 'HIS CALL'
      : 'CALL & ECHO';
    var cueCol = yourTurn ? '#DEA6F7' : (cueStr === 'HIS CALL' || sp < 0) ? '#FFE35A' : '#C8B6D8';
    text(cueStr, mX0 - 3 * P, row1Y, F.sm, cueCol, 'right');

    pxAsterisk(contentX + 2 * u, row2Y, Math.max(1, u - 1), '#FFE35A');
    var lineStr = S.taunt || (TAUNT[round] && TAUNT[round][0]) || '';
    text(lineStr, contentX + 5 * u + 6, row2Y, F.md, '#F5E9E0', 'left');
  }

  /* Right-hand bay in Rhythm Phase: recessed 4-lane note chute aligned under the 4 receptors,
     drawn BEFORE scrolling notes so notes glide over the tracks with 100% visibility. */
  function drawRhythmLaneWell(g, t, held) {
    if (won || S.arrowA <= 0.001) return;
    var bx = g.bayX, by = g.by, bw = g.bayW, bh = (g.dlgY + g.dlgH) - g.by, P = g.P;
    var F = hudFonts(P), u = F.u;
    var KEY_LET = ['A', 'S', 'W', 'D'];

    ctx.globalAlpha = S.arrowA;
    ctx.fillStyle = '#0A080F';
    ctx.fillRect(bx, by, bw, bh);

    /* Subtle top threshold rule (open chute entry) + solid side & bottom rails */
    ctx.fillStyle = '#241B33';
    ctx.fillRect(bx, by, bw, u);
    ctx.fillStyle = '#9A7FB4';
    ctx.fillRect(bx, by, u, bh);
    ctx.fillRect(bx, by, 4 * P, u);
    ctx.fillRect(bx + bw - 4 * P, by, 4 * P, u);
    ctx.fillStyle = '#685082';
    ctx.fillRect(bx + bw - u, by, u, bh);
    ctx.fillRect(bx, by + bh - u, bw, u);

    /* Brass top & bottom clasps aligning horizon with Status Console */
    var cl = 3 * u;
    ctx.fillStyle = '#E4C46A';
    ctx.fillRect(bx, by, cl, u); ctx.fillRect(bx, by, u, cl);
    ctx.fillRect(bx + bw - cl, by, cl, u); ctx.fillRect(bx + bw - u, by, u, cl);
    ctx.fillRect(bx, by + bh - u, cl, u); ctx.fillRect(bx, by + bh - cl, u, cl);
    ctx.fillRect(bx + bw - cl, by + bh - u, cl, u); ctx.fillRect(bx + bw - u, by + bh - cl, u, cl);
    ctx.fillStyle = '#FFE88A';
    ctx.fillRect(bx, by, u, u);
    ctx.fillRect(bx + bw - u, by, u, u);
    ctx.fillRect(bx, by + bh - u, u, u);
    ctx.fillRect(bx + bw - u, by + bh - u, u, u);

    /* Four recessed lane guides + fretboard ticks + reactive bottom keycap sockets */
    var keyH = 6 * P, keyY = by + bh - keyH - 2 * P;
    for (var l = 0; l < 4; l++) {
      var lx = g.mineX + l * g.pitch, lw = N * P, lcx = lx + (lw >> 1);
      var active = !!((t - confirmAt[1][l] >= 0 && t - confirmAt[1][l] < 0.1) || held[l] || keys[LANES[l]]);

      ctx.fillStyle = active ? '#1C132A' : '#110D19';
      ctx.fillRect(lx + P, by + u + 2, lw - 2 * P, keyY - (by + u + 4));
      ctx.fillStyle = active ? LANECOL[l] : '#241B34';
      ctx.fillRect(lcx - (u >> 1), by + 2 * P, u, keyY - (by + 3 * P));
      for (var ty2 = by + 5 * P; ty2 < keyY - 3 * P; ty2 += 6 * P) {
        ctx.fillStyle = active ? DARK[l] : '#1D152B';
        ctx.fillRect(lcx - 2 * P, ty2, 4 * P, 1);
      }

      if (l > 0) {
        var sepX = lx - ((g.pitch - lw) >> 1);
        ctx.fillStyle = '#1E162B';
        ctx.fillRect(sepX, by + 2 * P, 1, bh - 4 * P);
      }

      var kw = lw - 2 * P, kx = lx + P;
      ctx.fillStyle = '#07050A';
      ctx.fillRect(kx - 1, keyY - 1, kw + 2, keyH + 2);
      ctx.fillStyle = active ? DARK[l] : '#181224';
      ctx.fillRect(kx, keyY, kw, keyH);
      ctx.fillStyle = active ? LIGHT[l] : '#6E578A';
      ctx.fillRect(kx, keyY, kw, u);
      ctx.fillRect(kx, keyY, u, keyH);
      ctx.fillStyle = active ? LANECOL[l] : '#3F2F54';
      ctx.fillRect(kx, keyY + keyH - u, kw, u);
      ctx.fillRect(kx + kw - u, keyY, u, keyH);

      var arrU = P >= 6 ? 2 : 1;
      pxMiniArrow(l, kx + Math.round(kw * 0.31), keyY + (keyH >> 1), arrU, active ? '#FFFFFF' : LANECOL[l]);
      text(KEY_LET[l], kx + Math.round(kw * 0.70), keyY + (keyH >> 1), F.sm, active ? '#FFFFFF' : '#D7C8DF');
    }
    ctx.globalAlpha = 1;
  }

  /* Right-hand bay in Soul Phase: 2 stacked modules (Dash Charge Meter + Soul Focus/Dodge Controls)
     aligned identically to the top Status Console and bottom Attack Banner. */
  function drawSoulBay(g) {
    if (!(S.mode === 'break' && soulF && S.boxA > 0.001)) return;
    var bx = g.bayX, bw = g.bayW, P = g.P;
    var F = hudFonts(P), u = F.u;
    var A = art();
    var pad = 3 * P;
    var ready = soulF && soulF.dashCdMax ? (1 - Math.max(0, soulF.dashCd) / soulF.dashCdMax) : 1;
    ready = Math.max(0, Math.min(1, ready));
    var isReady = ready >= 0.999;

    ctx.globalAlpha = S.boxA;

    /* Top Card: Dash Charge Module */
    var ty = g.by, th = g.statusH;
    battlePanel(bx, ty, bw, th, {
      u: u,
      brass: true,
      topCol: isReady ? '#B8E6FF' : '#A88EC2',
      botCol: isReady ? '#4B7EA6' : '#685082'
    });
    var tRow1 = ty + Math.round(th * 0.33);
    var tRow2 = ty + Math.round(th * 0.70);
    var boltScale = Math.max(1, P >> 1);
    if (A.boltIcon) {
      var bsw = A.boltIcon.width * boltScale, bsh = A.boltIcon.height * boltScale;
      ctx.drawImage(A.boltIcon, bx + pad, tRow1 - (bsh >> 1), bsw, bsh);
      text('DASH', bx + pad + bsw + 2 * P, tRow1, F.md, isReady ? '#E6F7FF' : '#D7C8DF', 'left');
    } else {
      text('DASH', bx + pad, tRow1, F.md, isReady ? '#E6F7FF' : '#D7C8DF', 'left');
    }

    var stateLbl = isReady ? 'READY!' : Math.round(ready * 100) + '%';
    text(stateLbl, bx + bw - pad, tRow1, F.sm, isReady ? '#FFE35A' : '#C8B6D8', 'right');
    var xCapW = Math.max(24, 6 * P), xCapH = Math.max(16, Math.round(4.6 * P));
    pxKeycap(bx + bw - pad - Math.round(F.sm * 4.5) - xCapW, tRow1 - (xCapH >> 1), xCapW, xCapH, u, 'X', isReady, '#B8E6FF', F.sm);

    /* 8-segment beveled Dash bar */
    var segs = 8, sGap = Math.max(2, P >> 1);
    var meterW = bw - 2 * pad, meterH = 4 * P, meterY = tRow2 - (meterH >> 1);
    var segW = Math.floor((meterW - (segs - 1) * sGap) / segs);
    var actualW = segs * segW + (segs - 1) * sGap;
    var mX0 = bx + ((bw - actualW) >> 1);

    ctx.fillStyle = '#07050A';
    ctx.fillRect(mX0 - u, meterY - u, actualW + 2 * u, meterH + 2 * u);
    for (var si = 0; si < segs; si++) {
      var sx = mX0 + si * (segW + sGap);
      var segThresh = (si + 1) / segs;
      var segPart = Math.max(0, Math.min(1, (ready - si / segs) * segs));
      ctx.fillStyle = '#1B1829';
      ctx.fillRect(sx, meterY, segW, meterH);
      if (segPart > 0) {
        var fw = ready >= segThresh ? segW : Math.max(1, Math.round(segW * segPart));
        ctx.fillStyle = isReady ? '#8AD4FF' : '#5688B2';
        ctx.fillRect(sx, meterY, fw, meterH);
        ctx.fillStyle = isReady ? '#E8F9FF' : '#8AB8DC';
        ctx.fillRect(sx, meterY, fw, Math.max(2, P));
        ctx.fillStyle = isReady ? '#447EA8' : '#335370';
        ctx.fillRect(sx, meterY + meterH - Math.max(1, P >> 1), fw, Math.max(1, P >> 1));
      }
    }

    /* Bottom Card: Focus & Soul Stance Module */
    var dy = g.dlgY, dh = g.dlgH;
    battlePanel(bx, dy, bw, dh, { u: u, brass: true });
    var dRow1 = dy + Math.round(dh * 0.30);
    var dRow2 = dy + Math.round(dh * 0.71);
    ctx.fillStyle = '#241A33';
    ctx.fillRect(bx + pad, dy + (dh >> 1), bw - 2 * pad, 1);

    var shCapW = Math.max(48, 14 * P), shCapH = Math.max(16, Math.round(4.6 * P));
    var focusOn = !!keys.focus;
    pxKeycap(bx + pad, dRow1 - (shCapH >> 1), shCapW, shCapH, u, 'SHIFT', focusOn, '#7BE38A', F.sm);
    text('FOCUS', bx + pad + shCapW + 2 * P, dRow1, F.sm, focusOn ? '#C9F7D0' : '#F5E9E0', 'left');
    text(focusOn ? 'ACTIVE' : 'SLOW', bx + bw - pad, dRow1, F.sm, focusOn ? '#7BE38A' : '#C8B6D8', 'right');

    var mvCapW = Math.max(48, 14 * P), mvCapH = Math.max(16, Math.round(4.6 * P));
    var moving = !!(keys[LANES[0]] || keys[LANES[1]] || keys[LANES[2]] || keys[LANES[3]]);
    pxKeycap(bx + pad, dRow2 - (mvCapH >> 1), mvCapW, mvCapH, u, '', moving, '#FFE35A', F.sm);
    var miniU = P >= 6 ? 2 : 1;
    var mPad = 4, mInner = mvCapW - 2 * mPad;
    for (var ml = 0; ml < 4; ml++) {
      pxMiniArrow(ml, bx + pad + mPad + Math.round(((ml + 0.5) * mInner) / 4), dRow2, miniU, keys[LANES[ml]] ? '#FFE35A' : '#D7C8DF');
    }
    text('SOUL', bx + pad + mvCapW + 2 * P, dRow2, F.sm, '#F5E9E0', 'left');
    var soulTag = S.soulInv > 0 ? 'INVULN' : (soulF && soulF.grazeFlashT > 0) ? 'GRAZE!' : 'DODGE';
    var soulCol = S.soulInv > 0 ? '#FFE35A' : (soulF && soulF.grazeFlashT > 0) ? '#B8E6FF' : '#D7C8DF';
    text(soulTag, bx + bw - pad, dRow2, F.sm, soulCol, 'right');

    ctx.globalAlpha = 1;
  }

  /* Framed Strumline Receptor Bar, Tempo Jewel, Merchant Call Pips, Hit Sparks & Axe Block Cross.
     Strictly bounded inside [g.mineX - 3*P - 2 .. g.mineX + 3*g.pitch + N*P + 2*P] for V2/V9a invariance. */
  function drawStrumline(g, sp, t, held, downbeatLit) {
    if (won || S.arrowA <= 0.001) return;
    var P = g.P, u = P >= 6 ? 3 : 2;
    var bankX = g.mineX - P, bankW = 3 * g.pitch + N * P + 2 * P;
    var railY = g.strumY + 5 * P, railH = 7 * P;

    ctx.globalAlpha = S.arrowA;

    /* Connecting horizontal receptor rail */
    ctx.fillStyle = '#09060E';
    ctx.fillRect(bankX - 1, railY - 1, bankW + 2, railH + 2);
    ctx.fillStyle = '#171122';
    ctx.fillRect(bankX, railY, bankW, railH);
    ctx.fillStyle = '#5B4672';
    ctx.fillRect(bankX, railY, bankW, u);
    ctx.fillRect(bankX, railY + railH - u, bankW, u);

    /* Left framed brass tempo jewel (stays within g.mineX - 3*P - 2 >= g.mineX - 20) */
    var jx = g.mineX - 3 * P, jy = g.strumY + 2 * P, jw = 2 * P - 2, jh = (N - 4) * P;
    var beatPulse = !still() && beatFrac(sp) < 0.18;
    ctx.fillStyle = '#09060E';
    ctx.fillRect(jx - 2, jy - 2, jw + 4, jh + 4);
    ctx.fillStyle = downbeatLit ? '#FFE88A' : beatPulse ? '#C89A3C' : '#584424';
    ctx.fillRect(jx, jy, jw, jh);
    ctx.fillStyle = downbeatLit ? '#FFFFFF' : '#E4C46A';
    ctx.fillRect(jx, jy, jw, u);

    /* Receptors + per-lane feedback */
    for (var l = 0; l < 4; l++) {
      var ax = g.mineX + l * g.pitch, ay = g.strumY, aw = N * P;
      var hitRecent = (t - confirmAt[1][l] >= 0 && t - confirmAt[1][l] < 0.11);
      var isHeld = !!held[l];
      var blocked = (l === S.blockLane && sp < S.blockUntil);
      var f = (hitRecent || isHeld) ? 2 : (keys[LANES[l]] || blocked) ? 1 : 0;

      arrow(f, l, ax, ay, P);

      /* Merchant call echo pip above receptor when Merchant plays this lane */
      if (t - confirmAt[0][l] >= 0 && t - confirmAt[0][l] < 0.24) {
        var pipW = 5 * P, pipH = P + (P >= 4 ? 2 : 1);
        var px0 = ax + ((aw - pipW) >> 1), py0 = ay - 2 * P - 2;
        ctx.fillStyle = INK;
        ctx.fillRect(px0 - 1, py0 - 1, pipW + 2, pipH + 2);
        ctx.fillStyle = LANECOL[l];
        ctx.fillRect(px0, py0, pipW, pipH);
        ctx.fillStyle = LIGHT[l];
        ctx.fillRect(px0 + P, py0, pipW - 2 * P, Math.max(1, P >> 1));
      }

      /* Crisp pixel hit-confirm corner sparks */
      if (hitRecent || isHeld) {
        var spCol = (S.lastJudgeR === 0 && hitRecent) ? '#FFE88A' : LIGHT[l];
        var cs = 2 * P;
        ctx.fillStyle = spCol;
        ctx.fillRect(ax, ay, cs, P); ctx.fillRect(ax, ay, P, cs);
        ctx.fillRect(ax + aw - cs, ay, cs, P); ctx.fillRect(ax + aw - P, ay, P, cs);
        ctx.fillRect(ax, ay + aw - P, cs, P); ctx.fillRect(ax, ay + aw - cs, P, cs);
        ctx.fillRect(ax + aw - cs, ay + aw - P, cs, P); ctx.fillRect(ax + aw - P, ay + aw - cs, P, cs);
      }

      /* Axe-blocked lane crimson pixel lock cross */
      if (blocked) {
        var cx = ax + (aw >> 1), cy = ay + (aw >> 1);
        for (var d = -3; d <= 3; d++) {
          ctx.fillStyle = INK;
          ctx.fillRect(cx + d * P - (P >> 1) - 1, cy + d * P - (P >> 1) - 1, P + 2, P + 2);
          ctx.fillRect(cx + d * P - (P >> 1) - 1, cy - d * P - (P >> 1) - 1, P + 2, P + 2);
        }
        for (var d2 = -3; d2 <= 3; d2++) {
          ctx.fillStyle = d2 === 0 ? '#FFD6DF' : '#E04A6B';
          ctx.fillRect(cx + d2 * P - (P >> 1), cy + d2 * P - (P >> 1), P, P);
          ctx.fillRect(cx + d2 * P - (P >> 1), cy - d2 * P - (P >> 1), P, P);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /* Center Duel Countdown Placard (3, 2, 1, GO! + round subtitle + 4-beat countdown pips). */
  function drawCountdownCard(g, sp) {
    if (!S.countdown) return;
    var P = g.P, F = hudFonts(P), u = F.u;
    var isGo = S.countdown === 'GO!';
    var isFinal = round === CHARTS.length - 1;
    var cw = Math.min(g.w - 48, 68 * P), ch = 30 * P;
    var cx = g.boxCx, cy = Math.max(ch >> 1, g.boxCy - 4 * P);
    var x0 = cx - (cw >> 1), y0 = cy - (ch >> 1);

    ctx.globalAlpha = still() ? 1 : Math.max(0.35, 1 - beatFrac(sp) * 0.65);
    battlePanel(x0, y0, cw, ch, {
      u: u,
      brass: true,
      topCol: isGo ? '#FFE35A' : isFinal ? '#E04A6B' : '#A88EC2',
      botCol: isGo ? '#9A7424' : isFinal ? '#8A2038' : '#685082',
      headerH: 7 * P,
      headerCol: '#171122'
    });

    var sub = isFinal ? 'FINAL ROUND  ·  FOR THE AXE'
      : round === 1 ? 'ROUND 2  ·  FASTER'
      : 'ROUND 1  ·  REPEAT HIS CALL';
    text(sub, cx, y0 + Math.round(3.6 * P), F.sm, isFinal ? '#FF8CA3' : '#E4C46A');

    var numY = y0 + Math.round(16.5 * P);
    var numSz = 12 * P;
    if (isGo) {
      pxDiamond(cx - 16 * P, numY, u + 1, '#FFE35A');
      pxDiamond(cx + 16 * P, numY, u + 1, '#FFE35A');
    }
    text(S.countdown, cx, numY, numSz, isGo ? '#FFD34E' : '#F5E9E0');

    /* 4 countdown beat blocks along bottom */
    var idx = ['3', '2', '1', 'GO!'].indexOf(S.countdown);
    var bw2 = 5 * P, bh2 = 2 * P, bg2 = 2 * P;
    var bTotal = 4 * bw2 + 3 * bg2, bx0 = cx - (bTotal >> 1), by0 = y0 + ch - 4 * P - bh2;
    for (var i = 0; i < 4; i++) {
      var px = bx0 + i * (bw2 + bg2);
      ctx.fillStyle = '#07050A';
      ctx.fillRect(px - 1, by0 - 1, bw2 + 2, bh2 + 2);
      ctx.fillStyle = i < idx ? '#8A6E2F' : i === idx ? (i === 3 ? '#FFE35A' : '#D59BF0') : '#221930';
      ctx.fillRect(px, by0, bw2, bh2);
    }
    ctx.globalAlpha = 1;
  }

  /* Crisp Pixel Judgement & Combo Popup above the strumline (never occluding receptors or echo pips). */
  function drawJudgementPops(g, sp, t) {
    var P = g.P, F = hudFonts(P), u = F.u;
    for (var k = pops.length - 1; k >= 0; k--) {
      var o = pops[k], age = t - o.t, life = beatLen(sp);
      if (age > life + 0.2) { pops.splice(k, 1); continue; }
      var rawDy = still() ? 0 : (-96 * age + 180 * age * age);
      var dy = Math.round(rawDy / u) * u;
      ctx.globalAlpha = age < life ? 1 : Math.max(0, 1 - (age - life) / 0.2);

      var sz2 = g.w < 600 ? Math.max(18, o.size - 8) : o.size;
      ctx.font = sz2 + 'px "Determination Mono","Determination Sans","Pixelify Sans",monospace';
      var tw = Math.ceil(ctx.measureText(o.text).width) || (sz2 * 3);
      var padX = 4 * P;
      var cardW = tw + padX * 2 + (o.r === 0 ? 6 * P : 0);
      var cx = Math.min(o.x, g.w - 16 - (cardW >> 1));
      var hasSub = (o.combo >= 2) || (o.missStreak >= 2);
      var plateH = Math.round(sz2 + 3 * P);
      var subH = hasSub ? Math.round(F.sm + 2.2 * P) : 0;
      var maxCy = g.strumY - 4 * P - subH - (plateH >> 1);
      var cy = Math.max(7 * P, Math.min(maxCy, o.y + dy));

      /* Crisp dark backing plate with rating-colored pixel accents */
      var px0 = cx - (cardW >> 1), py0 = cy - (plateH >> 1);
      ctx.fillStyle = '#09060E';
      ctx.fillRect(px0 - 1, py0 - 1, cardW + 2, plateH + 2);
      ctx.fillStyle = '#161022';
      ctx.fillRect(px0, py0, cardW, plateH);
      ctx.fillStyle = o.col;
      ctx.fillRect(px0, py0, cardW, u);
      ctx.fillRect(px0, py0 + plateH - u, cardW, u);
      ctx.fillRect(px0, py0, u, plateH);
      ctx.fillRect(px0 + cardW - u, py0, u, plateH);

      if (o.r === 0) {
        pxDiamond(px0 + 3 * P, cy, u, '#FFE35A');
        pxDiamond(px0 + cardW - 3 * P, cy, u, '#FFE35A');
      }
      text(o.text, cx, cy, sz2, o.col);

      /* Framed combo / danger sub-pill docked directly beneath plate, clear of strumline & echo pips */
      if (hasSub) {
        var subStr = o.combo >= 2 ? ('COMBO x' + o.combo) : ('DANGER ' + o.missStreak + '/5');
        var subCol = o.combo >= 10 ? '#FFE35A' : o.combo >= 2 ? '#C9F7D0' : '#FF8CA3';
        var subRim = o.combo >= 10 ? '#E4C46A' : o.combo >= 2 ? '#5C966C' : '#E04A6B';
        var subBg  = o.combo >= 10 ? '#241B0E' : o.combo >= 2 ? '#12241B' : '#2E101C';
        var subW = Math.min(cardW, Math.max(24 * P, Math.round(F.sm * subStr.length * 0.72) + 4 * P));
        pxPill(cx - (subW >> 1), py0 + plateH + 2, subW, subH, subBg, subRim, subStr, subCol, F.sm);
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
    return Math.round(rec + (tm - sp) * g.K * dn);
  }
  function noteY(n, sp, g) { return yAt(n.t, n.mine, sp, g || geom(), dirOf(n)); }

  /* compact pause: beveled duel modal with pixel pause bars, icons and beveled keycaps */
  function pauseGlyphs(g) {
    var P = g.P, F = hudFonts(P), u = F.u;
    var cx = g.w >> 1, cy = g.h >> 1, i, y;
    var mw = 236, mh = 220;
    var rows = [['Esc', 0, '#F5E9E0'], [NEU.glyph.key('r'), 'reset', '#FF8CA3'], [NEU.glyph.key('x'), 'door', '#E4C46A']];
    battlePanel(cx - (mw >> 1), cy - (mh >> 1), mw, mh, { u: u, brass: true, headerH: 60, headerCol: '#171122' });
    /* Crisp pixel pause bars */
    ctx.fillStyle = INK;
    ctx.fillRect(cx - 21, cy - 93, 16, 38); ctx.fillRect(cx + 5, cy - 93, 16, 38);
    ctx.fillStyle = '#FFE35A';
    ctx.fillRect(cx - 19, cy - 91, 12, 34); ctx.fillRect(cx + 7, cy - 91, 12, 34);
    ctx.fillStyle = '#FFF6C4';
    ctx.fillRect(cx - 19, cy - 91, 12, 4); ctx.fillRect(cx + 7, cy - 91, 12, 4);
    for (i = 0; i < 3; i++) {
      y = cy - 26 + i * 44;
      ctx.fillStyle = rows[i][2];
      if (rows[i][1]) { ctx.save(); ctx.translate(cx - 68, y); ctx.scale(2, 2); NEU.glyph.draw(ctx, rows[i][1], 0, 0); ctx.restore(); }
      else {
        /* Crisp pixel play triangle */
        for (var py = 0; py < 14; py++) {
          var len = (7 - Math.abs(py - 6.5)) * 3;
          ctx.fillRect(cx - 66, y + 2 + py * 2, Math.max(2, Math.round(len)), 2);
        }
      }
      pxKeycap(cx + 4, y + 1, 74, 30, 2, rows[i][0], i === 0, '#FFE35A', 16);
    }
  }
  var pixiActive = false, pixiParent: any = null, pixiFlush = function () {};
  var pixiImgIds = new WeakMap(), pixiImgNext = 0, pixiTxtCache = new Map();
  function clearPixiTextCache() {
    pixiTxtCache.forEach(function (entry) { if (entry && entry.texture) entry.texture.destroy(true); });
    pixiTxtCache.clear();
  }
  function drawPixi(sp) {
    var gfx = NEU.gfx, pixi = gfx.pixi, root = gfx.root('rhythm'), old = ctx;
    var stack = [], pathOps = [], curX = 0, curY = 0, batchG = null, batchParent = null;
    root.removeChildren().forEach(function (child) { child.destroy({ children: true }); });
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
      beginPath: function () { pathOps = []; },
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
        return old.measureText(s);
      },
      fillText: function (s, x, y) {
        var str = String(s), font = paint.font, align = paint.textAlign || 'left', base = paint.textBaseline || 'alphabetic', fill = paint.fillStyle;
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
    try { drawCanvas(sp); } finally { pixiActive = false; pixiParent = null; pixiFlush(); ctx = old; }
    gfx.present('rhythm', cv);
  }
  function draw(sp) {
    if (!ctx) return;
    if (!NEU.gfx) return;
    drawPixi(sp);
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

  function drawCanvas(sp) {
    var g = geom(), t = now(), P = g.P, half = (N * P) >> 1;
    var recY = g.strumY + half;
    var downbeatLit = isBarDownbeat(sp);

    /* 1. Stall */
    stage(g);

    /* 2. Merchant, arm and prop */
    drawMerchantLayer(g, sp, t);

    /* 3. Counter front */
    counterFront(g);

    /* 4. Player */
    drawPlayerLayer(g, t);

    /* 5. Tray: felt (#0E0B12), 2 px walnut rim, 1 px ink, 12x12 (3P) brass corner Ls */
    var inBreak = S.mode === 'break' && soulF && S.boxA > 0.001;
    var bx = g.boxX, byBox = g.boxY, bs = g.boxSize;
    if (inBreak) {
      ctx.globalAlpha = S.boxA;
      ctx.fillStyle = '#120F18';
      ctx.fillRect(bx - 3, byBox - 3, bs + 6, bs + 6);
      ctx.fillStyle = '#7A5230';
      ctx.fillRect(bx - 2, byBox - 2, bs + 4, bs + 4);
      ctx.fillStyle = '#0E0B12';
      ctx.fillRect(bx, byBox, bs, bs);

      var cornerLen = 3 * P, cornerThick = P;
      var cornerCol = downbeatLit ? '#FFE88A' : '#E4C46A';
      ctx.fillStyle = cornerCol;
      /* Top-left */
      ctx.fillRect(bx - 3 - cornerThick, byBox - 3 - cornerThick, cornerLen, cornerThick);
      ctx.fillRect(bx - 3 - cornerThick, byBox - 3 - cornerThick, cornerThick, cornerLen);
      /* Top-right */
      ctx.fillRect(bx + bs + 3 + cornerThick - cornerLen, byBox - 3 - cornerThick, cornerLen, cornerThick);
      ctx.fillRect(bx + bs + 3, byBox - 3 - cornerThick, cornerThick, cornerLen);
      /* Bottom-left */
      ctx.fillRect(bx - 3 - cornerThick, byBox + bs + 3, cornerLen, cornerThick);
      ctx.fillRect(bx - 3 - cornerThick, byBox + bs + 3 + cornerThick - cornerLen, cornerThick, cornerLen);
      /* Bottom-right */
      ctx.fillRect(bx + bs + 3 + cornerThick - cornerLen, byBox + bs + 3, cornerLen, cornerThick);
      ctx.fillRect(bx + bs + 3, byBox + bs + 3 + cornerThick - cornerLen, cornerThick, cornerLen);
      ctx.globalAlpha = 1;

      var dodging = S.brk === 'dodge';
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, byBox, bs, bs);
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
      }

      /* 8. Promoted committed telegraph (only during its 0.30 s raise) */
      if (dodging && S.wind > 0 && pendingWave && pendingWave.telegraphs) {
        drawTelegraphs(g, pendingWave.telegraphs);
      }

      /* 9. Heart (7x7 at C), focus dot and SCal short dash trail */
      var hx = bx + soulF.x * g.boxScale, hy = byBox + soulF.y * g.boxScale;
      drawMerchantHeart(g, hx, hy, S.soulA, dodging ? S.soulInv : 0, dodging ? soulF : null);

      /* 10. Promoted striking hazard + 5x5 impact star for 120 ms after a hit */
      if (dodging && strike && t < strike.until) {
        drawHazardOne(g, strike.haz);
        drawImpactStar(g, strike.x, strike.y);
      }

      ctx.restore();
    }

    /* 11. Answer column, recessed rhythm lane well, strumline bar & scrolling notes */
    var held = [0, 0, 0, 0];
    notes.forEach(function (n) {
      if (n.mine && n.end > n.t && n.hit && sp < n.end && !n.done) held[n.lane] = 1;
    });

    drawRhythmLaneWell(g, t, held);
    drawStrumline(g, sp, t, held, downbeatLit);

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
          tail(x, y, n.hit ? Math.max(y, recY) : y, Math.min(ye, g.h), n.lane, P);
        }
        if (!n.hit && !n.done) {
          ctx.globalAlpha = n.kind ? 1 : S.arrowA;
          if (n.kind) itemIcon(n.kind, n.lane, x, y - half, P);
          else arrow(3, n.lane, x, y - half, P);
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }

    /* 12. Battle HUD Console (Top Status, Bottom Dialogue/Tactics, Right Soul Bay) & Modals */
    if (msg && !msgCentered && !msg.hidden) {
      var dKey = g.hudX + '|' + g.dlgY + '|' + g.hudW + '|' + g.dlgH + '|' + g.P;
      if (dKey !== lastDlgKey) placeMsg(false);
    }
    drawSoulBay(g);
    healthBar(g, t);
    if (!won) dialogueAndTactics(g, sp, t);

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
      text('[Z / ENTER]  CLAIM THE AXE', g.w >> 1, ry0 + 39 * P, Fw.sm, '#E4C46A');
      ctx.globalAlpha = 1;
    }

    drawCountdownCard(g, sp);
    drawJudgementPops(g, sp, t);

    if (S.fx.state === 'fail' && !still()) {
      ctx.globalAlpha = 0.28 * (1 - S.fx.u); ctx.fillStyle = '#7A0A1E'; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1;
    }
    if (S.paused) {
      ctx.globalAlpha = 0.65; ctx.fillStyle = '#07050A'; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1;
      if (NEU.glyph && NEU.glyph.compact()) pauseGlyphs(g);
      else {
        var Fp = hudFonts(P), pw2 = 340, ph2 = 196;
        var px2 = (g.w - pw2) >> 1, py2 = (g.h - ph2) >> 1;
        battlePanel(px2, py2, pw2, ph2, { u: Fp.u, brass: true, headerH: 52, headerCol: '#171122' });
        text('PAUSED', g.w >> 1, py2 + 27, 28, '#FFE35A');
        pxKeycap(px2 + 34, py2 + 68, 64, 28, 2, 'ESC', true, '#FFE35A', 15);
        text('Resume duel', px2 + 116, py2 + 82, 16, '#F5E9E0', 'left');
        pxKeycap(px2 + 34, py2 + 108, 64, 28, 2, 'R', false, '#FF8CA3', 15);
        text('Restart round', px2 + 116, py2 + 122, 16, '#D7C8DF', 'left');
        pxKeycap(px2 + 34, py2 + 148, 64, 28, 2, 'X', false, '#E4C46A', 15);
        text('Leave stall', px2 + 116, py2 + 162, 16, '#D7C8DF', 'left');
      }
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
  addEventListener('keydown', function (e) {
    if (wrap.hidden || document.getElementById('confirmExit')) return;
    /* a held key repeats: pause, restart and exit fire once per press */
    if (e.repeat && (e.key === 'Escape' || e.key === 'Enter' || e.key === 'z' || e.key === 'Z' || e.key === 'r' || e.key === 'R' || (S.paused && (e.key === 'x' || e.key === 'X')))) { e.preventDefault(); return; }
    if (won && (e.key === 'Escape' || e.key === 'Enter' || e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      if (performance.now() - winAt > 600) close();
      return;
    }
    if (S.paused && (e.key === 'r' || e.key === 'R')) { e.preventDefault(); retry(); return; }
    if (S.paused && (e.key === 'x' || e.key === 'X')) { e.preventDefault(); leavePrompt(); return; }
    if (introOn && !e.repeat && (e.key === 'Enter' || e.key === 'z' || e.key === 'Z' || e.key === 'x' || e.key === 'X') && skipIntro()) {
      e.preventDefault(); return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (running) { togglePause(); return; }   /* ESC pauses and resumes; Quit leaves */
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
  var refocusClick = false;
  function letGo() {
    keys = {};
    if (!running || wrap.hidden) return;
    refocusClick = true;
    addHold('blur');
    if (!S.paused) { S.paused = true; draw(songPos()); }
  }
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', function () { if (document.hidden) letGo(); });

  /* the paused song's way out (the esc button is gone): X, or a tap */
  function leavePrompt() {
    if (NEU.engine && NEU.engine.confirmExit) NEU.engine.confirmExit('Rhythm Game', close);
    else close();
  }
  wrap.addEventListener('click', function () {
    if (refocusClick) { refocusClick = false; return; }
    if (S.paused) leavePrompt();
  });

  function retry() {
    refocusClick = false;
    wrap.hidden = false;
    document.body.classList.add('is-playing');
    if (NEU.quest) NEU.quest.lock(true);
    if (msg) { msg.hidden = true; placeMsg(false); }
    layout();
    S.health = 1; S.paused = false; releaseTransport();
    S.drainFrom = 1; S.drainTo = 1;       /* the win bar starts at rest */
    resetScore();
    running = true;
    startRound(false);
    if (!NEU.kernel) loop();
    if (NEU.kernel) NEU.kernel.push('rhythm');
  }
  /* ESC: the song clock stops at the pause point and restarts with 50 ms lead on resume */
  function togglePause() {
    if (!running) return;
    if (!S.paused) {
      addHold('esc'); S.paused = true;
    } else {
      refocusClick = false;
      S.paused = false;
      holdReasons.delete('esc'); holdReasons.delete('blur');
      if (holdReasons.size === 0) resumeFromHold();
    }
    draw(songPos());
  }
  function open() {
    if (NEU.boss) NEU.boss.open('rhythm');   /* latch the tier once per song (diff.js owns it) */
    refocusClick = false;
    wrap.hidden = false;
    NEU.activeMinigame = 'rhythm';      /* the room underneath must not move or take Escape */
    document.body.classList.add('is-playing');
    if (NEU.quest) NEU.quest.lock(true);
    if (msg) { msg.hidden = true; placeMsg(false); }
    layout();
    round = 0; S.health = 1; S.paused = false; releaseTransport();
    S.drainFrom = 1; S.drainTo = 1;       /* the win bar starts at rest */
    resetScore(); splashes.length = 0;
    won = false;
    running = true;
    startRound(true);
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
    running = false; failing = false;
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
    if (NEU.engine) NEU.engine.enter('d1_street', 'stall');
    /* the stall opens only when the hand-over lands: the band is gone first,
       the counter axe is gone, and only then does he come around the till */
    if (won) {
      won = false;
      takeAxe();
      NEU.shop.handover('axe', function () { if (NEU.quest) NEU.quest.mark('a4_axe'); });
    }
  }

  if (NEU.kernel) NEU.kernel.register('rhythm', {
    tick: function (dt) { if (running) step(undefined); },
    open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'rhythm' ? NEU.gfx.snapshot() : cv; },
    running: function () { return running; }
  });

  NEU.rhythm = { open: open, close: close, win: win, songPos: songPos,
                 get running() { return running; }, get notes() { return notes; },
                 state: S, pops: pops, geom: geom, noteY: noteY, dirOf: dirOf,
                 charts: CHARTS, chart: songChart, rank: rankOf, offset: offset, bpm: BPM, WINDOW: WINDOW_MS / 1000,
                 sections: SECTIONS, length: SONG, soulHit: soulHit,
                 stats: chartStats, MAX_GAP: MAX_GAP, breaks: BREAK_AT, breakRaw: BREAK_RAW,
                 sec: SEC, barOf: barOf, scoreLine: scoreLine,
                 soul: function () { return soulF; }, WIND_UP: WIND_UP, returnAt: RETURN_AT,
                 pendingWave: function () { return pendingWave; }, projStepScale: projStepScale,
                 clearTele: function () { S.telegraphs = []; pendingWave = null; S.wind = 0; },
                 poseAnchors: poseAnchors, drawNow: function () { draw(songPos()); }, art: art,
                 arenaSize: ARENA_SIZE, wallGaps: WALL_GAPS, wallSlots: WALL_SLOTS,
                 hazards: { wave: spawnHazards, wind: function () { return { t: S.wind, n: S.windN }; } } };
})();
