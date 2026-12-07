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
  var PAT_GAP = [0.55, 1.0, 1.4, 1.5];   /* seconds between hazard spawns, per pattern */
  var PAT_NAME = ['COIN VOLLEY', 'LOBS', 'RING', 'THE WALL'];
  var PAT_COL = ['#E04A6B', '#4AC2E0', '#C24AE0', '#FFD34E'];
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

  var actx = null;
  var running = false, round = 0, notes = [], t0 = 0, lastSp = 0, phase = -1;
  var judgedT = 0;
  var keys: any = {};
  var S: any = { brk: '', score: 0, combo: 0, health: 1, judgement: '', countdown: '', round: 0,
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
  var introOn = false, boomed = false, crowdCache = null;
  var pausedAt = 0, msgCentered = false;
  var confirmAt = [[-9, -9, -9, -9], [-9, -9, -9, -9]];   /* [his, mine][lane], audio time */
  var singAt = [-9, -9], singLane = [0, 0];

  function audio() {
    actx = actx || new (window.AudioContext || (window as any).webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function now() { return audio().currentTime; }
  /* one flag, owned by save.js; the clock itself stays the single time source */
  function offset() {
    var v = NEU.save && NEU.save.flag ? NEU.save.flag('opt_rhythm_offset') : 0;
    v = +v;
    return isFinite(v) ? Math.max(-0.25, Math.min(0.25, v)) : 0;
  }
  /* while paused the song clock stands still at the pause point */
  function songPos() { return (S.paused ? pausedAt : now()) - t0 - offset(); }
  function beatLen() { return 60 / BPM[round]; }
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
  }
  /* the score, the streak and the judgement counts start from nothing */
  function resetScore() {
    S.score = 0; S.combo = 0; S.misses = 0; S.judged = 0; S.weight = 0; S.acc = 1; S.sick = 0; S.good = 0;
    S.consecMiss = 0; S.glare = false; pops.length = 0;
  }
  /* the backing beat: round 0 changes tempo with its sections, later rounds keep their own */
  function tempoAt(sp) { return round === 0 ? BPM[Math.min(sectionOf(Math.max(sp, 0)), 2)] : BPM[round]; }
  var backSec = -1;                  /* the section the loop was started in (round 0) */
  function backing() {
    if (NEU.settings && NEU.settings.muted) return;
    try {
      var a = audio(), spB = songPos(), bl = 60 / tempoAt(spB), sr = a.sampleRate || 44100;
      var frames = (sr * bl) | 0;
      if (frames < 8) frames = 8;
      var buf = a.createBuffer(1, frames, sr);
      var data = buf.getChannelData(0);
      var i, t;
      for (i = 0; i < data.length; i++) {
        t = i / sr;
        data[i] = (t < 0.03 ? 0.45 : 0) + Math.sin(2 * Math.PI * 110 * t) * 0.18;
      }
      if (loopSrc && loopSrc.stop) { try { loopSrc.stop(); } catch (e1) {} }
      var g = a.createGain(), sp = spB;
      g.gain.setValueAtTime(0.08, a.currentTime);
      loopSrc = a.createBufferSource();
      loopSrc.buffer = buf;
      loopSrc.loop = true;
      loopSrc.connect(g); g.connect(a.destination);
      /* from the top at beat 0, or mid-loop when resuming from a pause */
      var sec = sectionOf(Math.max(sp, 0)), from = round === 0 ? SEC[sec] : 0;
      if (sp < 0) loopSrc.start(t0); else loopSrc.start(now(), ((sp - from) % bl + bl) % bl);
      backSec = sec;
      loopSrc.stop(t0 + SONG);
    } catch (e2) {}
  }
  /* lead: the first round of a fight, which opens with the intro */
  function startRound(lead?) {
    introOn = !!lead; boomed = false;
    t0 = now() + (introOn ? INTRO : 0) + 4 * beatLen();   // then 3-2-1-GO before beat 0
    if (round === 0) { notes = []; appendSong(); }
    else notes = build(false).concat(build(true));
    lastSp = 0; phase = 0; S.round = round; S.judgement = '';
    resetFeel();
    if (introOn) S.fx.set('intro');
    say(TAUNT[round][0]);
    backing();
  }

  function countLabel(sp) {
    if (sp >= 0) return '';
    var i = Math.floor((sp + 4 * beatLen()) / beatLen());
    return ['3', '2', '1', 'GO!'][i] || '';
  }

  /* the Deltarune box at the bottom; the loss popup takes the centre instead */
  function placeMsg(centre) {
    if (!msg) return;
    msgCentered = !!centre;
    if (!centre) { msg.style.cssText = ''; return; }
    msg.style.left = '50%'; msg.style.right = 'auto';
    msg.style.top = '50%'; msg.style.bottom = 'auto';
    msg.style.transform = 'translate(-50%, -50%)';
    msg.style.width = 'min(640px, calc(100% - 32px))';
    msg.style.textAlign = 'center';
  }
  function say(s) { if (msg) { placeMsg(false); msg.hidden = false; msg.textContent = s; } }

  function blip(lane, mine) {
    if (NEU.settings && NEU.settings.muted) return;       /* the Sound switch; timing still runs on the clock */
    try {
      var a = audio(), tt = a.currentTime;
      var o = a.createOscillator(), g = a.createGain();
      o.type = mine ? 'square' : 'triangle';
      o.frequency.setValueAtTime([220, 294, 370, 440][lane] * (mine ? 2 : 1), tt);
      g.gain.setValueAtTime(mine ? 0.09 : 0.06, tt);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.14);
      o.connect(g); g.connect(a.destination);
      o.start(tt); o.stop(tt + 0.15);
    } catch (e) {}
  }

  function addHealth(d) { S.health = Math.min(HEALTH_MAX, Math.max(0, S.health + d)); }

  /* Getting hit has to read on the bar at a glance: the green you lost is a
     white-hot draining strip that cools down (healthBar), the icons jump,
     the screen takes a medium shake and sparks burst at the soul. */
  function soulHit() {
    S.drainFrom = S.health / HEALTH_MAX;
    addHealth(-0.12);
    S.drainTo = S.health / HEALTH_MAX;
    S.drainT = performance.now();
    S.mercHit = now();                     /* he flinches when the soul connects */
    var hitInv = NEU.danmaku ? NEU.danmaku.IFRAMES : 1.1;
    S.soulInv = NEU.boss ? NEU.boss.iframes(hitInv) : hitInv;
    var g = geom();
    var sx = g.boxX + (soulF ? soulF.x : 160) * g.boxScale;
    var sy = g.boxY + (soulF ? soulF.y : 160) * g.boxScale;
    if (NEU.juice) {
      NEU.juice.hit('medium');
      NEU.juice.boom(sx, sy - 6, 'medium', { col: '#E04A6B' });
    }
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
    judgedT = now();
    S.judged++; S.weight += ACC[r]; S.acc = S.weight / S.judged;
    if (r === 0) S.sick++; else if (r === 1) S.good++;
    /* only a note that went by counts toward the five-in-a-row; a stray tap or a bomb neither adds nor clears */
    if (r === 4) { S.misses++; if (!free) S.consecMiss++; } else S.consecMiss = 0;
    S.glare = S.consecMiss >= 3;           /* the merchant stops smiling */
    /* Funkin pops the rating and, from a combo of 10, the digits. Ours
       pop beside the player strumline, keeping the approach above clear. */
    var g = geom(), px = g.popX, py = g.popY;
    pops.push({ text: NAMES[r], x: px, y: py, t: judgedT, col: POPCOL[r], size: 48 });
    if (S.combo >= 10) {
      pops.push({ text: ('00' + S.combo).slice(-Math.max(3, String(S.combo).length)),
                  x: px, y: py + 56, t: judgedT, col: '#FFFFFF', size: 32 });
    }
    if (pops.length > 8) pops.splice(0, pops.length - 8);
  }

  /* Hold gains for the stretch since the last tick, while the key is down. */
  function tick(sp) {
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n.mine || !n.hit || n.done || !keys[LANES[n.lane]]) continue;
      var d = Math.min(sp, n.end) - Math.max(lastSp, n.t);
      if (d > 0) { addHealth(0.12 * d); S.score += 250 * d; }
    }
    lastSp = sp;
  }

  function applyKind(n, sp) {
    if (n.kind === 'coin') S.score += 200;
    else if (n.kind === 'potion') addHealth(0.3);
    else if (n.kind === 'axe') { S.blockLane = n.lane; S.blockUntil = sp + 2 * blOf(sp); }
    else if (n.kind === 'mushroom') { S.sway = still() ? 0 : 12; S.swayUntil = sp + 2; }
    else if (n.kind === 'recall') { S.consecMiss = 0; addHealth(0.15); }   /* the potion calls you back: the streak and some health */
    if (n.kind && NEU.juice) NEU.juice.hit('small');
  }
  /* mushroom notes fall from the top; every other note rises from the bottom */
  function dirOf(n) { return n.kind === 'mushroom' ? -1 : 1; }
  function press(lane) {
    if (!running || S.paused) return;
    var sp = songPos();
    if (breakPhase(sp) || (introOn && sp < -4 * beatLen())) return;      /* the mic intro has nothing to hit */
    if (lane === S.blockLane && sp < S.blockUntil) return;
    var best = null, bm = WINDOW_MS + 1;
    tick(sp);
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n.mine || n.hit || n.done || n.lane !== lane) continue;
      var m = ms(Math.abs(n.t - sp));
      if (m <= WINDOW_MS && m < bm) { bm = m; best = n; }
    }
    if (!best) { judge(4, 0, true); return; } /* ghost tap: a miss, so mashing cannot farm health */
    best.hit = true;
    confirmAt[1][lane] = singAt[1] = now(); singLane[1] = lane;
    if (best.kind === 'bomb') {
      best.done = true;
      judge(4, bm, true);
      if (NEU.juice) NEU.juice.burst(S.soulx || 80, S.souly || 80, 8, '#E04A6B', 1);
      return;
    }
    if (bm <= EDGE[0] && !still()) splashes.push({ l: lane, t: now() });
    if (best.end === best.t) best.done = true;
    judge(bm <= EDGE[0] ? 0 : bm <= EDGE[1] ? 1 : bm <= EDGE[2] ? 2 : 3, bm);
    if (best.kind) applyKind(best, sp);
    blip(lane, true);
  }

  /* Key up: a hold released early loses 125 per second still owed past 160 ms. */
  function release(lane) {
    if (!running) return;
    var sp = songPos();
    tick(sp);
    notes.forEach(function (n) {
      if (!n.mine || n.lane !== lane || !n.hit || n.done) return;
      n.done = true;
      var rem = n.end - sp;
      if (rem > DROP_AFTER) S.score -= 125 * rem;
    });
  }

  /* the one rAF handle: a second open() replaces the loop instead of
     doubling it, and close() cancels it */
  function loop() {
    if (raf && window.cancelAnimationFrame) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(step);
  }
  function stopBacking() {
    if (loopSrc && loopSrc.stop) { try { loopSrc.stop(); } catch (e3) {} }
    loopSrc = null;
  }
  function step(ts) {
    if (!running) return;
    if (!NEU.kernel) requestAnimationFrame(step);
    /* the pace cap (perf.js): note judgment runs on the audio clock,
       so a skipped draw costs no timing */
    if (NEU.perf && !NEU.perf.paced(ts)) return;
    /* ESC: the song clock is frozen, so draw the held frame and nothing else */
    if (S.paused) { draw(songPos()); return; }
    var sp = songPos();
    S.countdown = countLabel(sp);
    S.section = sectionOf(sp);
    if (round === 0 && sp >= 0 && S.section !== backSec) backing();   /* the beat changes with the section */
    /* Leave prompt up: hold the frame. Notes that pass meanwhile are judged on resume. */
    if (NEU.juice && NEU.juice.frozen()) { lastSp = sp; draw(sp); return; }
    if (introOn) {
      if (sp < -4 * beatLen()) {       /* the intro: mics, explosion, disco sphere */
        S.mode = 'intro'; S.brk = '';
        S.introT = sp + 4 * beatLen() + INTRO;
        fxSync('intro', sp, S.introT);
        draw(sp);
        return;
      }
      introOn = false;
    }
    var bp = breakPhase(sp);
    /* the talk box would hide the soul and the hazards low on the screen, so it steps aside
       (visibility, not hidden: the stage layout above it must not jump) */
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

    var ph = ms(sp - 4 * beatLen()) >= 0 ? 1 : 0;
    if (ph !== phase) { phase = ph; say(TAUNT[round][ph] || 'go.'); }
    tick(sp);

    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n.done) continue;
      if (!n.mine) {
        if (sp >= n.t) {
          n.hit = n.done = true; blip(n.lane, false);
          confirmAt[0][n.lane] = singAt[0] = now(); singLane[0] = n.lane;
        }
      } else if (!n.hit && ms(sp - n.t) > WINDOW_MS) {
        n.done = true;
        if (n.kind === 'bomb') S.score += 50;
        else judge(4, 0);
      } else if (n.hit && sp >= n.end) {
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
    if (!introOn || S.paused || sp >= lead) return false;
    t0 -= lead - sp;
    introOn = false;
    backing();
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
        var bSide = (n & 2) ? 1 : 0, bx0 = bSide ? ARENA_SIZE + 12 : -12;
        out.push({ kind: 'bottle', x: bx0, y: 144, vx: bSide ? -145 : 145, vy: -210, grav: true, broke: false, age: 0 });
        tele.push({ kind: 'edge', side: bSide, y: 144, col: '#7BE38A', born: tb || 0, ttl: WIND_UP + 0.28 });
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
        out.push({ kind: 'bottle', x: x0, y: y0, vx: lobVx(x0, y0, vy0, syT, tx), vy: vy0, grav: true, broke: false, age: 0 });
        tele.push({ kind: 'lob', side: from, y: y0, tx: tx, ty: syT, col: '#4AC2E0', born: tb || 0, ttl: WIND_UP + 0.34 });
      }
      if (n % 3 === 2) {
        var wx = sx < 160 ? 232 : 88;
        out.push({ kind: 'wisp', x: wx, y: -12, vx: 0, vy: 65, grav: false, broke: false, age: 0, spin: 0 });
        tele.push({ kind: 'col', x: wx, dir: 1, col: '#C24AE0', born: tb || 0, ttl: WIND_UP + 0.34 });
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
      tele.push({ kind: 'ring', x: ox, y: oy, aim: aim, col: '#C24AE0', born: tb || 0, ttl: WIND_UP + 0.18 });
      for (k = 0; k < 8; k++) {
        a = aim + (k - 1) * Math.PI / 4;
        var sp2 = k & 1 ? 145 : 95;
        out.push({ kind: 'axe', x: ox, y: oy, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, grav: false, broke: false, spin: 0 });
      }
      if (n % 4 === 3) out.push({ kind: 'wisp', x: ox, y: oy, vx: Math.cos(aim + 1.9) * 42, vy: Math.sin(aim + 1.9) * 42 + 20, grav: false, broke: false, age: 0, spin: 0 });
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
    var g = geom(), u, e, dur, enter, f;
    var chestAx = (g.chestX - g.boxX) / g.boxScale;
    var chestAy = (g.chestY - g.boxY) / g.boxScale;
    var dt = Math.max(0, Math.min(0.05, sp - lastBrk));
    lastBrk = sp;
    S.mode = 'break'; S.brk = bp.name; S.brkI = bp.i;
    var b0 = BREAK_AT[bp.i];
    if (bp.name === 'out') FXCFG.states.out.dur = RETURN_AT[bp.i] - b0 - DODGE;   /* the bar-snapped window */
    enter = fxSync(bp.name, sp, sp - (bp.name === 'in' ? b0 - EASE_IN : bp.name === 'dodge' ? b0 : b0 + DODGE));
    dur = FXCFG.states[bp.name].dur;
    u = easeU(S.fx.u); e = S.fx.u * dur;
    var dm = NEU.danmaku;
    if (!soulF && dm) soulF = dm.fight(chestAx, chestAy, { dashCd: dm.BOSS_DASH_CD });
    if (!soulF) soulF = { x: chestAx, y: chestAy, dashI: 0 };
    var box = ARENA_BOX, have = NEU.fightbox && NEU.fightbox.make;
    if (have && !S.fbox) S.fbox = newBox(box);
    f = S.fbox;
    if (bp.name === 'in') {
      /* arrows fold away, heart arcs from player chest to square center (160, 160), square opens */
      S.hazards = []; S.telegraphs = []; pendingWave = null; S.wind = 0;
      S.arrowA = 1 - u; S.soulA = still() ? 1 : Math.min(1, u * 4); S.boxA = u;
      laneFx(e, dur, false);
      soulF.x = chestAx + (160 - chestAx) * u;
      soulF.y = chestAy + (160 - chestAy) * u - (still() ? 0 : Math.sin(u * Math.PI) * (34 / g.boxScale));
      if (f) {
        f.cx = 160; f.cy = 160;
        f.setRect(Math.max(2, ARENA_SIZE * u), Math.max(2, ARENA_SIZE * u)).setShape(0, 0, 0);
        f.rebuild();
      }
    } else if (bp.name === 'out') {
      /* hazards clear at once, square closes, heart recalls to current chest anchor */
      S.hazards = []; S.telegraphs = []; pendingWave = null; S.wind = 0;
      if (enter) { retFromX = soulF.x; retFromY = soulF.y; }
      S.arrowA = u; S.boxA = 1 - u;
      S.soulA = still() ? 0 : 1 - Math.max(0, Math.min(1, (u - 0.72) / 0.28));
      laneFx(e, dur, true);
      soulF.x = retFromX + (chestAx - retFromX) * u;
      soulF.y = retFromY + (chestAy - retFromY) * u - (still() ? 0 : Math.sin(u * Math.PI) * (24 / g.boxScale));
      if (f) {
        f.cx = 160; f.cy = 160;
        f.setRect(Math.max(1, ARENA_SIZE * (1 - u)), Math.max(1, ARENA_SIZE * (1 - u))).setShape(0, 0, 0);
        f.rebuild();
      }
    } else {
      /* active dodge: stable 320x320 square, heart inside, hits & dash active */
      S.arrowA = 0; S.soulA = 1; S.boxA = 1;
      S.la = [0, 0, 0, 0]; S.lf = [FALL, FALL, FALL, FALL];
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
        if (f.w !== ARENA_SIZE || f.h !== ARENA_SIZE || f.a !== 0 || f.b !== 0) f.setRect(ARENA_SIZE, ARENA_SIZE).setShape(0, 0, 0);
        fbTicks(dt);
        f.soul.x = soulF.x; f.soul.y = soulF.y;
        f.rebuild();
      }
      var playerR = (dm ? dm.soul.R : 3.2) / g.boxScale;
      var hi, hdt = dt * (NEU.boss ? NEU.boss.mul('bulletSpeed') : 1);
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
          if (NEU.juice) NEU.juice.burst(g.boxX + h.x * g.boxScale, g.boxY + h.y * g.boxScale, 10, '#C8E8FF', 1);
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
        if (distSq < hr * hr && !(soulF.dashI > 0)) soulHit();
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
    if (NEU.juice) NEU.juice.hit('large');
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
      if (NEU.juice) NEU.juice.boom(f.cx, f.cy, 'large', { col: '#FFD34E' });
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
    return '<span style="display:inline-block;border:2px solid #fff;padding:0 8px;margin:0 4px">' + k + '</span>';
  }
  function lose() {
    running = false;
    stopBacking();                       /* the track is cut with the round */
    resetScore();                        /* a death wipes the score */
    /* forced cut: no easing out of whatever phase it was, the arena and the soul are gone, then the shake */
    S.fx.set('fail', true); S.hazards = []; S.telegraphs = []; pendingWave = null; S.boxA = 0; S.soulA = 0; S.fbox = null; soulF = null;
    if (NEU.juice) NEU.juice.hit('medium');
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
  }
  /* layout() clears the canvas: redraw held frames (paused or finished) with updated projection */
  addEventListener('resize', function () { layout(); if (!wrap.hidden && (!running || S.paused)) draw(songPos()); });

  /* The arrows are our own pixel art (Funkin's are not licensed), built
     once into a 4x4 sheet of 17px cells: a 15px arrow, its ink outline,
     and room for the confirm halo. Columns: idle, press, confirm, note.
     Rows: left, down, up, right. Lit from the top in every direction. */
  var N = 17, sheet = null;
  function arrowAt(x, y) {             /* the left arrow: a head and a stem */
    var dy = Math.abs(y - 8);
    return (x >= 2 + dy && x <= 8 && dy <= 6) || (x >= 8 && x <= 14 && dy <= 2);
  }
  function inArrow(l, x, y) {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    return l === 0 ? arrowAt(x, y) : l === 3 ? arrowAt(N - 1 - x, y)
         : l === 2 ? arrowAt(y, x) : arrowAt(N - 1 - y, x);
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
    for (var l = 0; l < 4; l++) {
      var FR = [
        ['#65527C', '#B4A0C4', '#463452', null],     /* idle: Deltarune grey-violet */
        [DARK[l], LANECOL[l], '#1A1028', null],      /* press */
        [LIGHT[l], '#FFFFFF', LANECOL[l], '#FFFFFF'],/* confirm, with a halo */
        [LANECOL[l], LIGHT[l], DARK[l], null]        /* the note */
      ];
      for (var f = 0; f < 4; f++) {
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
          var c = null;
          if (inArrow(l, x, y)) {
            c = !inArrow(l, x, y - 1) ? FR[f][1] : !inArrow(l, x, y + 1) ? FR[f][2] : FR[f][0];
          } else if (near8(l, x, y)) c = INK;
          else if (FR[f][3]) {
            for (var j = -1; j <= 1 && !c; j++) for (var i = -1; i <= 1; i++)
              if (!inArrow(l, x + i, y + j) && near8(l, x + i, y + j) && (i || j)) { c = FR[f][3]; break; }
          }
          if (c) { g.fillStyle = c; g.fillRect(f * N + x, l * N + y, 1, 1); }
        }
      }
    }
  }
  function arrow(f, l, x, y, s) {
    if (!sheet) buildSheet();
    ctx.drawImage(sheet, f * N, l * N, N, N, x, y, N * s, N * s);
  }

  /* Side-on duel layout: Merchant left (20%), Player right (80%) with the four
     pixel arrow receptors centered directly above the player's head (16 CSS px
     gap above tallest player pose). Integer scales fit inside the battle area
     above the HUD/dialogue with a 16 CSS px outer margin. A 320x320 local arena
     maps to one pixel-rounded center square inside the actor gutter. */
  function geom() {
    var w = innerWidth, h = innerHeight, tall = h > w, M = 16;
    var floor = h - M;
    if (msg && !msg.hidden && !msgCentered && msg.getBoundingClientRect) {
      var mt = Math.round(msg.getBoundingClientRect().top);
      if (mt > 0) floor = Math.min(floor, mt - M);     /* 0 = no layout yet: keep the window floor */
    }
    /* an open dialogue box covers the bottom: the stage floor sits above it */
    if (NEU.tboxOpen && NEU.tboxOpen()) {
      var tb = document.getElementById('tbox'), tt = tb && tb.getBoundingClientRect ? Math.round(tb.getBoundingClientRect().top) : 0;
      if (tt > 0 && tt - M < floor) floor = tt - M;
    }
    var by = floor - 56;               /* the health bar, with the score line under it */
    var scoreY = by + (w < 600 ? 40 : 32);
    var battleTop = M;
    var battleBottom = Math.max(battleTop + 120, by - 24);
    var usableH = battleBottom - battleTop;

    var leftX = Math.round(w * 0.20), rightX = Math.round(w * 0.80);
    var who = [leftX, rightX];
    var halfOuter = Math.max(36, Math.min(leftX - M, w - M - rightX));
    var topReserve = Math.min(Math.round(usableH * 0.34), Math.max(64, Math.round(usableH * 0.24)));
    var availForStack = Math.max(N * 2 + 16 + 13 * 3, usableH - topReserve);

    var csMaxW = Math.max(3, Math.floor(halfOuter / 9.5));
    var cs = Math.max(3, Math.min(24, csMaxW, Math.floor(usableH * 0.36 / 13)));
    if (13 * cs + 16 + N * 2 > availForStack) {
      cs = Math.max(3, Math.floor((availForStack - 16 - N * 2) / 13));
    }

    var sMaxW = Math.max(2, Math.floor(Math.min(w - M - rightX, rightX - w * 0.5) / (2 * N)));
    var sMaxH = Math.max(2, Math.floor((availForStack - 16 - 13 * cs) / N));
    var s = Math.max(2, Math.min(8, sMaxW, sMaxH, Math.max(2, Math.floor(cs * 0.45))));

    var pitch = N * s;
    var stage = battleBottom - Math.ceil(1.5 * cs);
    var head = stage - 13 * cs;        /* tallest player pose top Y */
    var strumY = head - N * s - 16;    /* exact 16 CSS px gap above tallest player pose */
    var mineX = Math.round(who[1] - 2 * pitch);
    var cx = mineX + 2 * pitch;
    var popX = mineX > w * 0.5 + 140 ? Math.round(mineX - 84) : cx;
    var popY = mineX > w * 0.5 + 140 ? Math.round(strumY + (N * s) / 2) : Math.max(battleTop + 28, strumY - 56);

    var actorHalfMax = Math.ceil(9.5 * cs);
    var leftMax = who[0] + actorHalfMax;
    var rightMin = who[1] - actorHalfMax;
    var gutter = Math.max(64, (rightMin - leftMax) - 2 * M);
    var boxSize = Math.round(Math.max(64, Math.min(usableH * 0.48, gutter)));
    var boxCx = Math.round((leftMax + rightMin) / 2);
    var boxCy = Math.round(Math.min(battleBottom - boxSize / 2 - 16, stage - 8.5 * cs));
    var boxX = Math.round(boxCx - boxSize / 2);
    var boxY = Math.round(boxCy - boxSize / 2);
    var boxScale = boxSize / ARENA_SIZE;

    var chestX = who[1];
    var chestY = Math.round(stage - 5.5 * cs);

    return {
      w: w, h: h, s: s, hs: s, pitch: pitch, pitchH: pitch,
      hisX: who[0] - 2 * pitch, hisY: strumY, mineX: mineX, cx: cx, strumY: strumY,
      by: by, scoreY: scoreY, floor: floor, battleTop: battleTop, battleBottom: battleBottom, usableH: usableH,
      stage: stage, tall: tall, who: who, cs: cs, head: head, popX: popX, popY: popY,
      chestX: chestX, chestY: chestY,
      boxX: boxX, boxY: boxY, boxSize: boxSize, boxCx: boxCx, boxCy: boxCy, boxScale: boxScale,
      arenaSize: ARENA_SIZE,
      K: 1000 * PIXELS_PER_MS * SPEED[Math.min(round, SPEED.length - 1)]
    };
  }

  function text(str, x, y, size, col, align?) {
    ctx.font = size + 'px "Determination Sans","Pixelify Sans",monospace';
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    var o = size >= 48 ? 4 : 2;
    ctx.fillStyle = INK;
    ctx.fillText(str, x - o, y); ctx.fillText(str, x + o, y);
    ctx.fillText(str, x, y - o); ctx.fillText(str, x, y + o);
    ctx.fillStyle = col; ctx.fillText(str, x, y);
  }

  /* ── the art ────────────────────────────────────────────────────
     Everything static is baked once into an offscreen canvas (keyed by
     size) and costs one drawImage a frame; only the woofers, the beam
     swing and the singers are drawn live. */
  function mkc(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }
  /* a stepped pixel ellipse in 2px rows */
  function ellP(g, cx, cy, rx, ry, col, a) {
    g.globalAlpha = a; g.fillStyle = col;
    for (var y = -ry; y < ry; y += 2) {
      var k = 1 - ((y + 1) * (y + 1)) / (ry * ry), hw = k > 0 ? Math.round(rx * Math.sqrt(k)) : 0;
      if (hw > 0) g.fillRect((cx - hw) | 0, (cy + y) | 0, hw * 2, 2);
    }
    g.globalAlpha = 1;
  }
  function peopleCs(g) {
    if (g && g.cs) return g.cs;
    var cs = Math.ceil(g.h * 0.30 / 13);
    if (g.tall) cs = Math.min(cs, Math.floor(g.w * 0.28 / 9));
    return Math.max(3, cs);
  }
  function beatFrac(sp) { var b = sp / beatLen(); return b - Math.floor(b); }

  /* The console's counter-scrolling grid and SCal's sparse embers. */
  function stage(g, sp) {
    ctx.fillStyle = '#09060D';
    ctx.fillRect(0, 0, g.w, g.h);
    var step = 32, tick = still() ? 0 : Math.floor(Math.max(0, sp) * 30);
    for (var layer = 0; layer < 2; layer++) {
      var offset = Math.round(tick * (layer ? -0.5 : 0.25));
      var ox = ((g.boxCx + offset) % step + step) % step;
      var oy = ((g.boxCy + offset) % step + step) % step;
      ctx.fillStyle = layer ? '#2E1630' : '#1E1228';
      for (var x = ox; x < g.w; x += step) ctx.fillRect(x, 0, 1, g.h);
      for (var y = oy; y < g.h; y += step) ctx.fillRect(0, y, g.w, 1);
    }
    ctx.fillStyle = '#170D1D';
    ctx.fillRect(0, g.stage + 3, g.w, 10);
    ctx.fillStyle = '#372039';
    ctx.fillRect(0, g.stage + 4, g.w, 1);
    for (var i = 0; i < 16; i++) {
      var ex = ((i * 197 + 67) % 941) / 941 * g.w;
      var ey = ((i * 71 + 40 + 480 - tick * 0.22 % 480) % 480) / 480 * g.battleBottom;
      ctx.globalAlpha = i % 4 === 0 ? 0.76 : 0.33;
      ctx.fillStyle = i % 4 === 0 ? '#FFC46A' : '#A25A72';
      ctx.fillRect(Math.round(ex), Math.round(ey), i % 4 === 0 ? 3 : 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  /* Merchant on the left (facing right), Player on the right (facing left).
     Both keep their anchors across rhythm and break phases; singing poses,
     Merchant wind-up, flinch and glare remain active. */
  var INKC = '#12081E';
  function limb(x, y, w, h, cloth, light, ink) {
    ctx.fillStyle = INKC; ctx.fillRect(x - ink, y - ink, w + 2 * ink, h + 2 * ink);
    ctx.fillStyle = cloth; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = light; ctx.fillRect(x, y, w, Math.max(2, h >> 2));
  }
  function people(g, sp, t) {
    var L = NEU.engineLook;
    if (!L) {
      ctx.fillStyle = '#FF00FF';
      ctx.fillRect(g.who[0] - 24, g.stage - 64, 48, 64);
      ctx.fillRect(g.who[1] - 24, g.stage - 64, 48, 64);
      return;
    }
    var cs = g.cs || peopleCs(g), ink = Math.max(2, cs >> 3);
    var bob = still() ? 0 : beatFrac(sp) < 0.25 ? (cs >> 1) : 0;
    var who = g.who;
    var CLOTH = [['#986239', '#E4A759'], ['#6F5FA6', '#B3A1DE']];
    for (var side0 = 0; side0 < 2; side0++) {
      ellP(ctx, who[side0], g.stage + 7, cs * 7, Math.max(4, cs >> 1), '#040205', 0.85);
      ctx.fillStyle = side0 ? '#6A4D85' : '#9A5E3B';
      ctx.fillRect(who[side0] - cs * 4, g.stage + 7, cs * 8, 2);
    }
    var mercHitA = S.mercHit === undefined ? 9 : t - S.mercHit;
    var flinch = mercHitA < 0.3 ? (mercHitA < 0.15 ? 1 : -1) : 0;
    var hop = (!still() && sp >= 0 && sp < 0.9) ? Math.round(Math.sin(sp / 0.9 * Math.PI) * 1.5 * cs) : 0;
    for (var side = 0; side < 2; side++) {
      var age = t - singAt[side], sing = age < 0.18 && age >= 0, pose = singLane[side];
      var x = who[side], y = g.stage + bob + ((sing && pose === 1 && !still()) ? cs : 0);
      if (won && !side) y += 3 * cs;
      if (!side) { x += flinch * cs; y -= hop; }
      if (!side && S.wind > 0) { x -= Math.round(2 * S.wind * cs); y -= Math.round(3 * S.wind * cs); }
      var x0 = Math.round(x - 4.5 * cs), y0 = y - 13 * cs, shY = y0 + (side ? 7 : 8) * cs;
      if (side) L.drawPlayer(ctx, x, y, 'left', 0, false, cs, performance.now());
      else L.drawProp(ctx, 'merchant', '#D4A55C', x, y, cs, 0, 0, true);
      if (sing && !still()) {
        var cl = CLOTH[side][0], li = CLOTH[side][1];
        if (pose === 0) { limb(x0 - 4 * cs, shY, 5 * cs, cs, cl, li, ink); ctx.fillStyle = '#E8DCC8'; ctx.fillRect(x0 - 5 * cs, shY, cs, cs); }
        else if (pose === 3) { limb(x0 + 8 * cs, shY, 5 * cs, cs, cl, li, ink); ctx.fillStyle = '#E8DCC8'; ctx.fillRect(x0 + 13 * cs, shY, cs, cs); }
        else if (pose === 2) { limb(x0 + 8 * cs, shY - 5 * cs, cs, 6 * cs, cl, li, ink); ctx.fillStyle = '#E8DCC8'; ctx.fillRect(x0 + 8 * cs, shY - 6 * cs, cs, cs); }
        if (((age * 1000 / 90) | 0) % 2 === 0) {
          ctx.fillStyle = '#2A1020';
          ctx.fillRect(x0 + (side ? 2 : 4) * cs, y0 + (side ? 4 : 5) * cs, 2 * cs, cs);
        }
      }
      if (!side) {
        var u = Math.max(1, cs >> 2), mx = sing ? x0 + 6 * cs : x0 + 9 * cs + cs, my = sing ? y0 + 4 * cs : shY - 2 * u;
        if (S.wind > 0) { my -= Math.round(2 * S.wind * cs); mx += Math.round(S.wind * cs); }
        ctx.fillStyle = INKC; ctx.fillRect(mx - 1, my - 3 * u - 1, 2 * u + 2, 9 * u + 2);
        ctx.fillStyle = '#3A3A4A'; ctx.fillRect(mx, my, 2 * u, 6 * u);
        ctx.fillStyle = '#8A8A9A'; ctx.fillRect(mx - (u >> 1), my - 3 * u, 3 * u, 3 * u);
        ctx.fillStyle = '#C4C4D4'; ctx.fillRect(mx - (u >> 1), my - 3 * u, u, u);
      }
      if (!side && S.glare) {
        ctx.fillStyle = '#2A1E14';
        ctx.fillRect(Math.round(x - 2 * cs), Math.round(y - 10.5 * cs), Math.round(1.5 * cs), cs);
        ctx.fillRect(Math.round(x - 0.5 * cs), Math.round(y - 9.5 * cs), Math.round(1.5 * cs), cs);
        ctx.fillRect(Math.round(x + 0.5 * cs), Math.round(y - 9.5 * cs), Math.round(1.5 * cs), cs);
        ctx.fillRect(Math.round(x + 2 * cs), Math.round(y - 10.5 * cs), Math.round(1.5 * cs), cs);
      }
      if (!side && flinch) {
        ctx.fillStyle = '#FFE35A';
        ctx.fillRect(Math.round(x - 6 * cs), Math.round(y - 12 * cs), cs, cs);
        ctx.fillRect(Math.round(x + 5 * cs), Math.round(y - 12 * cs), cs, cs);
        ctx.fillRect(Math.round(x - 6 * cs), Math.round(y - 9 * cs), cs, cs);
        ctx.fillRect(Math.round(x + 5 * cs), Math.round(y - 9 * cs), cs, cs);
      }
    }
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
  function flaskG(body, lite, dark) {
    var G = gMk(14, 16);
    gRect(G, 5, 0, 4, 2, '#8A6040'); gRect(G, 5, 2, 4, 4, '#C8E0F0'); gRect(G, 5, 2, 1, 4, '#FFFFFF');
    gDisc(G, 6.5, 10, 5.5, function (dx, dy, d) { return d > 4.4 ? ((dx + dy < 0) ? lite : dark) : (dx + dy < -3 ? lite : body); });
    gSet(G, 4, 8, '#FFFFFF'); gSet(G, 4, 9, '#FFFFFF');
    return G;
  }
  var hzArt = null;
  function art() {
    if (hzArt) return hzArt;
    var G, i, A: any = {};
    /* coin 12x12: dark rim #6A4A08, gold #C89A1A, light #FFE35A, glint #FFF6C0 */
    G = gMk(12, 12);
    gDisc(G, 5.5, 5.5, 6, function (dx, dy, d) {
      if (d > 4.9) return dx + dy < 0 ? '#FFE35A' : '#6A4A08';
      if (d > 2.6 && d < 3.7) return dx + dy < 0 ? '#6A4A08' : '#FFE35A';
      return '#C89A1A';
    });
    gSet(G, 2, 2, '#FFF6C0'); gSet(G, 3, 2, '#FFF6C0'); gSet(G, 2, 3, '#FFF6C0');
    A.coin = gBake(gInk(G));
    /* bottle 8x20: glass #2A5A3A #4A8A5A #8AC8A0, label #E8DCC0, cork #8A6040 */
    G = gMk(8, 20);
    gRect(G, 2, 0, 4, 2, '#8A6040'); gRect(G, 2, 0, 4, 1, '#B08A60');
    gRect(G, 2, 2, 4, 5, '#4A8A5A'); gRect(G, 2, 2, 1, 5, '#8AC8A0'); gRect(G, 5, 2, 1, 5, '#2A5A3A');
    gRect(G, 1, 7, 6, 2, '#4A8A5A'); gRect(G, 1, 7, 1, 2, '#8AC8A0'); gRect(G, 6, 7, 1, 2, '#2A5A3A');
    gRect(G, 0, 9, 8, 11, '#4A8A5A'); gRect(G, 1, 9, 2, 10, '#8AC8A0'); gRect(G, 7, 9, 1, 11, '#2A5A3A'); gRect(G, 0, 19, 8, 1, '#2A5A3A');
    gRect(G, 1, 12, 6, 5, '#E8DCC0'); gRect(G, 2, 14, 4, 1, '#8A7A5A'); gRect(G, 1, 16, 6, 1, '#B8AC90');
    A.bottle = gBake(gInk(G));
    /* axe 20x20: head #5A6470 #9AA0A8, edge #E4E4EC, handle #5A3418 #8A5A32; 8 frames */
    G = gMk(20, 20);
    gRect(G, 9, 4, 1, 16, '#8A5A32'); gRect(G, 10, 4, 1, 16, '#5A3418');
    gRect(G, 9, 14, 2, 1, '#3A200E'); gRect(G, 9, 17, 2, 1, '#3A200E');
    gRect(G, 5, 3, 5, 6, '#5A6470'); gRect(G, 5, 3, 5, 2, '#9AA0A8');
    for (i = 2; i < 10; i++) {
      var ext = Math.round(7 * Math.sin((i - 2 + 0.5) / 8 * Math.PI)), ex = 10 + ext;
      gRect(G, 10, i, ext + 1, 1, i > 6 ? '#5A6470' : '#9AA0A8');
      gSet(G, ex, i, '#E4E4EC'); gSet(G, ex - 1, i, '#E4E4EC');
    }
    A.axe = [];
    for (i = 0; i < 8; i++) A.axe.push(gBake(gInk(gRot(G, i * Math.PI / 4, 28))));
    /* chart items: 14-16px sprites */
    G = gMk(14, 16); gDisc(G, 6.5, 9.5, 5.5, function (dx, dy, d) { return dx + dy < -4 ? '#4A3A66' : '#1A1020'; });
    gRect(G, 6, 2, 2, 3, '#8A6040'); gSet(G, 8, 1, '#FFD34E'); gSet(G, 9, 0, '#E04A6B'); gSet(G, 7, 0, '#FFD34E');
    A.bomb = gBake(gInk(G));
    A.potion = gBake(gInk(flaskG('#E04A6B', '#F7A0B0', '#751C33')));
    A.recall = gBake(gInk(flaskG('#4AC2E0', '#B0EBF7', '#1C5E75')));
    G = gMk(14, 16);
    gDisc(G, 6.5, 8, 6.5, function (dx, dy, d) { return dy > 0 ? null : (dx + dy < -5 ? '#F7A0B0' : (dx + dy > 3 ? '#751C33' : '#E04A6B')); });
    gSet(G, 4, 4, '#EDE7DE'); gSet(G, 5, 4, '#EDE7DE'); gSet(G, 9, 5, '#EDE7DE'); gSet(G, 8, 3, '#EDE7DE'); gSet(G, 3, 6, '#EDE7DE');
    gRect(G, 5, 9, 4, 6, '#EDE7DE'); gRect(G, 8, 9, 1, 6, '#C9B9A2'); gRect(G, 5, 9, 4, 1, '#C9B9A2');
    A.mushroom = gBake(gInk(G));
    /* wisp 10x10: a slow soul-ember, magenta with a pale heart */
    G = gMk(10, 10);
    gDisc(G, 4.5, 4.5, 4.6, function (dx, dy, d) {
      if (d > 3.6) return dx + dy < 0 ? '#D08AF0' : '#3A1050';
      return dx + dy < -1 ? '#C24AE0' : '#7A2A9E';
    });
    gSet(G, 3, 3, '#F4D8FF'); gSet(G, 4, 3, '#F4D8FF');
    A.wisp = gBake(gInk(G));
    return (hzArt = A);
  }
  function itemIcon(kind, lane, x, y, s) {
    var A = art(), u = Math.max(3, (s * 2 / 3 + 0.5) | 0), spr = kind === 'axe' ? A.axe[0] : A[kind];
    if (!spr) { ctx.fillStyle = '#FF00FF'; ctx.fillRect(x, y, 16 * u, 16 * u); return; }
    var w = spr.width * u, h = spr.height * u;
    /* a lane-coloured halo under it, so an item reads as a note and not as scenery */
    var hr = (N * s) >> 1, hx = x + hr, hy = y + hr;
    ellP(ctx, hx, hy, hr, hr, DARK[lane], 0.85); ellP(ctx, hx, hy, hr - 4, hr - 4, LANECOL[lane], 0.45);
    ctx.drawImage(spr, Math.round(x + N * s / 2 - w / 2), Math.round(y + N * s / 2 - h / 2), w, h);
  }
  /* Hazard sprites and telegraphs inside the 320x320 local arena (scaled to
     screen by the caller's single boxX/boxY/boxScale projection). */
  function chevron(x, y, dx, dy, sz, col) {
    ctx.fillStyle = col;
    if (dy > 0) {
      ctx.fillRect((x - sz) | 0, (y - sz) | 0, sz * 2, 2);
      ctx.fillRect((x - sz + 2) | 0, (y - sz + 2) | 0, Math.max(2, sz * 2 - 4), 2);
      ctx.fillRect((x - 2) | 0, (y - sz + 4) | 0, 4, 3);
    } else if (dx !== 0) {
      var s = dx > 0 ? 1 : -1;
      ctx.fillRect((x - s * 4) | 0, (y - sz) | 0, 2, sz * 2);
      ctx.fillRect((x - s * 2) | 0, (y - sz + 2) | 0, 2, Math.max(2, sz * 2 - 4));
      ctx.fillRect(x | 0, (y - 2) | 0, 3, 4);
    }
  }
  function drawTelegraphs(sp) {
    var tls = S.telegraphs, i, tl, a = still() ? 0.78 : (0.55 + 0.30 * Math.sin(sp * 10));
    if (!tls || !tls.length) return;
    for (i = 0; i < tls.length; i++) {
      tl = tls[i];
      if (tl.kind === 'col') {
        ctx.globalAlpha = 0.42 * a;
        ctx.fillStyle = tl.col;
        for (var y = 16; y < ARENA_SIZE - 8; y += 16) ctx.fillRect((tl.x - 1) | 0, y, 2, 8);
        ctx.globalAlpha = 0.9 * a;
        chevron(tl.x, 12, 0, 1, 6, tl.col);
      } else if (tl.kind === 'axeCol') {
        ctx.globalAlpha = 0.36 * a;
        ctx.fillStyle = tl.col;
        for (var y2 = 18; y2 < ARENA_SIZE - 8; y2 += 18) ctx.fillRect((tl.x - 1) | 0, y2, 2, 7);
        ctx.globalAlpha = 0.9 * a;
        ctx.fillStyle = tl.col;
        ctx.fillRect((tl.x - 5) | 0, 8, 10, 2);
        ctx.fillRect((tl.x - 2) | 0, 5, 4, 8);
      } else if (tl.kind === 'row') {
        ctx.globalAlpha = 0.42 * a;
        ctx.fillStyle = tl.col;
        for (var x = 16; x < ARENA_SIZE - 8; x += 16) ctx.fillRect(x, (tl.y - 1) | 0, 8, 2);
        ctx.globalAlpha = 0.9 * a;
        chevron(tl.side ? ARENA_SIZE - 12 : 12, tl.y, tl.side ? -1 : 1, 0, 6, tl.col);
      } else if (tl.kind === 'edge') {
        ctx.globalAlpha = 0.9 * a;
        chevron(tl.side ? ARENA_SIZE - 12 : 12, tl.y, tl.side ? -1 : 1, 0, 6, tl.col);
      } else if (tl.kind === 'lob') {
        ctx.globalAlpha = 0.85 * a;
        chevron(tl.side ? ARENA_SIZE - 12 : 12, tl.y, tl.side ? -1 : 1, 0, 5, tl.col);
        ctx.globalAlpha = 0.65 * a;
        ctx.strokeStyle = tl.col; ctx.lineWidth = 2;
        ctx.strokeRect((tl.tx - 8) | 0, (tl.ty - 8) | 0, 16, 16);
        ctx.fillStyle = '#EDE7DE';
        ctx.fillRect((tl.tx - 4) | 0, (tl.ty - 1) | 0, 8, 2);
        ctx.fillRect((tl.tx - 1) | 0, (tl.ty - 4) | 0, 2, 8);
      } else if (tl.kind === 'ring') {
        ctx.globalAlpha = 0.9 * a;
        ctx.strokeStyle = '#FFD34E'; ctx.lineWidth = 2;
        ctx.strokeRect((tl.x - 10) | 0, (tl.y - 10) | 0, 20, 20);
        ctx.fillStyle = tl.col;
        ctx.fillRect((tl.x - 6) | 0, (tl.y - 1) | 0, 12, 2);
        ctx.fillRect((tl.x - 1) | 0, (tl.y - 6) | 0, 2, 12);
        for (var k = 0; k < 8; k++) {
          var ang = tl.aim + (k - 1) * Math.PI / 4, r0 = 14, r1 = (k & 1) ? 34 : 24;
          ctx.beginPath();
          ctx.moveTo(tl.x + Math.cos(ang) * r0, tl.y + Math.sin(ang) * r0);
          ctx.lineTo(tl.x + Math.cos(ang) * r1, tl.y + Math.sin(ang) * r1);
          ctx.strokeStyle = (k & 1) ? '#FFD34E' : tl.col;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      } else if (tl.kind === 'wall') {
        var ex = tl.side ? ARENA_SIZE - 6 : 2, k2;
        for (k2 = 0; k2 < tl.ns; k2++) {
          var sy0 = Math.round(k2 * tl.sh);
          if (k2 === tl.gap || k2 === tl.gap + 1) continue;
          ctx.globalAlpha = 0.78 * a;
          ctx.fillStyle = '#E04A6B';
          ctx.fillRect(ex, sy0 + 2, 4, Math.max(2, Math.round(tl.sh) - 4));
          chevron(tl.side ? ARENA_SIZE - 14 : 14, sy0 + tl.sh * 0.5, tl.side ? -1 : 1, 0, 4, '#FFE35A');
        }
        var gy0 = Math.round(tl.gap * tl.sh), gy1 = Math.round((tl.gap + 2) * tl.sh);
        var gx0 = tl.side ? ARENA_SIZE - 44 : 2;
        ctx.globalAlpha = 0.9 * a;
        ctx.fillStyle = '#7BE38A';
        ctx.fillRect(gx0, gy0, 42, 2);
        ctx.fillRect(gx0, gy1 - 2, 42, 2);
        ctx.fillRect(tl.side ? ARENA_SIZE - 5 : 2, gy0, 3, gy1 - gy0);
      }
    }
    ctx.globalAlpha = 1;
  }
  function drawHazards() {
    var A = art(), hi, hz, spr, u;
    for (hi = 0; hi < S.hazards.length; hi++) {
      hz = S.hazards[hi];
      if (!hz.broke && NEU.danmaku && pixiActive && !(NEU.settings && NEU.settings.particles)) {
        var light = hz.kind === 'coin' ? '#FFBE58' : hz.kind === 'bottle' ? '#67DCFF' :
          hz.kind === 'axe' ? '#FF6288' : '#D396FF';
        pixiFlush();
        NEU.danmaku.glowPixi(pixiParent, hz.x, hz.y, hitRadius(hz) * 3, light, 0.55);
      }
      if (hz.kind === 'coin') { spr = A.coin; u = HZ_SCALE; }
      else if (hz.kind === 'axe') { spr = A.axe[((hz.spin / (Math.PI / 4)) | 0) & 7]; u = AXE_SCALE; }
      else if (hz.kind === 'wisp') { spr = A.wisp; u = HZ_SCALE; }
      else { spr = A.bottle; u = HZ_SCALE; }
      if (hz.broke) {                          /* harmless glass on the bottom edge */
        ctx.fillStyle = INKC; ctx.fillRect((hz.x - 8) | 0, (hz.y - 2) | 0, 16, 4);
        ctx.fillStyle = '#4A8A5A'; ctx.fillRect((hz.x - 6) | 0, hz.y | 0, 5, 2);
        ctx.fillStyle = '#8AC8A0'; ctx.fillRect((hz.x + 2) | 0, (hz.y - 1) | 0, 3, 2);
        continue;
      }
      ctx.drawImage(spr, Math.round(hz.x - spr.width * u / 2), Math.round(hz.y - spr.height * u / 2), spr.width * u, spr.height * u);
    }
  }

  /* Head icons on the health bar: each sprite stamped once at 1x into a
     24x13 strip (his at 6, yours at 18), then its head rows copied out. */
  var heads = null;
  function icon(side, cx, cy, is) {
    var L = NEU.engineLook;
    if (!L) return;
    if (!heads) {
      heads = document.createElement('canvas'); heads.width = 24; heads.height = 13;
      var hg = heads.getContext && heads.getContext('2d');
      if (hg) { L.drawProp(hg, 'merchant', '#D4A55C', 6, 13, 1, 0, 0); L.drawPlayer(hg, 18, 13, 'left', 0, false, 1, 1000); }
    }
    var rows = side ? 6 : 7;
    ctx.drawImage(heads, side * 12, 0, 12, rows, Math.round(cx - 6 * is), Math.round(cy - rows * is / 2), 12 * is, rows * is);
  }

  function healthBar(g) {
    var pw = Math.min(600, g.w - 48), bx = Math.round((g.w - pw) / 2), by = g.by;
    var x = bx + 74, bw = pw - 156, hp = S.health / HEALTH_MAX;
    var art = NEU.kit && NEU.kit.art;
    if (art) art.frame(ctx, bx, by - 7, pw, 56, PANEL);
    else { ctx.fillStyle = '#050104'; ctx.fillRect(bx, by - 7, pw, 56); }
    icon(1, bx + 26, by + 11, 2);
    text('HP', bx + 47, by + 10, 16, '#F5E9E0', 'left');
    ctx.fillStyle = '#492031'; ctx.fillRect(x, by + 5, bw, 10);
    var fill = Math.round(bw * hp);
    ctx.fillStyle = '#E5A829'; ctx.fillRect(x, by + 5, fill, 10);
    ctx.fillStyle = '#FFE5A2'; ctx.fillRect(x, by + 5, fill, 2);
    if (S.drainFrom !== S.drainTo) {
      var chip = Math.max(0, 1 - (performance.now() - S.drainT) / (DRAIN_T * 1000));
      if (chip === 0) S.drainFrom = S.drainTo;
      ctx.globalAlpha = chip;
      ctx.fillStyle = '#FFF1D6';
      ctx.fillRect(x + fill, by + 5, Math.max(0, Math.round(bw * S.drainFrom) - fill), 10);
      ctx.globalAlpha = 1;
    }
    text(Math.round(hp * 100) + '%', bx + pw - 17, by + 10, 16, '#F5E9E0', 'right');
    text(scoreLine(), bx + 18, g.scoreY, 16, '#D7C8DF', 'left');
    if (S.brk === 'dodge' && soulF && pw >= 450) {
      var ready = 1 - Math.max(0, soulF.dashCd) / soulF.dashCdMax, dx = bx + pw - 67;
      text('DASH', dx - 10, g.scoreY, 16, ready >= 1 ? '#B8E6FF' : '#BAADC5', 'right');
      ctx.fillStyle = '#27273A'; ctx.fillRect(dx, g.scoreY - 4, 48, 8);
      ctx.fillStyle = ready >= 1 ? '#B8E6FF' : '#6E80A2';
      ctx.fillRect(dx, g.scoreY - 4, Math.round(ready * 48), 8);
    }
  }

  /* Only round 0 is ever played, so "ROUND 2/3" was a lie. The changing
     number is the four-section split of the one song. */
  function scoreLine() {
    return 'SCORE ' + Math.floor(S.score) + ' · MISSES ' + S.misses + ' · ' +
           (S.acc * 100).toFixed(1) + '% · ROUND 1/3 · SECTION ' +
           (S.section + 1) + '/' + SECTIONS;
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

  /* the intro: two mics slide in and meet, a ring blast, then a disco sphere
     drops above with rainbow light. el: seconds into the intro (0..INTRO). */
  var RAINBOW = ['#E04A6B', '#FFD34E', '#7BE38A', '#4AC2E0', '#C24AE0', '#FFFFFF'];
  /* a round-head stage mic, 8x16 cells: mesh ball, gold collar, tapering handle, ink outline.
     flip mirrors the map so each mic is lit from the side that faces the other. */
  var MIC = ['..OOOO..', '.OHhgdO.', 'OHgkgkdO', 'OhkgkgdO', 'OgkgkgdO', '.OgkgdO.', '.OCcccO.', '.OccdcO.',
             '.OBbssO.', '.OBbssO.', '.OCccdO.', '.OBbssO.', '..OBsO..', '..OBsO..', '..OBsO..', '..OOOO..'];
  var MICC = { O: INKC, H: '#F4F6FF', h: '#D8DCE8', g: '#9AA0B0', k: '#6A7088', d: '#4A4E62', C: '#FFF6C0', c: '#E4C46A',
               B: '#7A7A8E', b: '#4A4A5A', s: '#2A2A3A' };
  function mic(x, y, u, flip) {
    for (var r = 0; r < 16; r++) for (var c = 0; c < 8; c++) {
      var ch = MIC[r].charAt(flip ? 7 - c : c);
      if (ch === '.') continue;
      ctx.fillStyle = MICC[ch]; ctx.fillRect(x + (c - 4) * u, y + (r - 8) * u, u, u);
    }
  }
  /* a pixel ring: square dabs spaced one square apart, so it reads as solid */
  function ring(cx, cy, r, sz, col) {
    var n = Math.max(24, Math.round(2 * Math.PI * r / sz)), q, an;
    ctx.fillStyle = col;
    for (q = 0; q < n; q++) {
      an = q * 2 * Math.PI / n;
      ctx.fillRect(Math.round(cx + Math.cos(an) * r - sz / 2), Math.round(cy + Math.sin(an) * r - sz / 2), sz, sz);
    }
  }
  /* The one disco ball. The intro drops it; sections 3 and 4 keep it lit so
     the last half of the song still reads as the same stage. */
  function discoBall(g, cx, sy, rr, t, d, mv) {
    var i, ang, cell, gx, gy, ddx, ddy, dist, cellN, sw, gl;
    ctx.globalAlpha = 0.3 * d;
    for (i = 0; i < 6; i++) {                       /* rainbow beams fanning from the ball */
      ang = Math.PI / 2 + (i - 2.5) * 0.22 + (mv ? Math.sin(t) * 0.05 : 0);
      ctx.fillStyle = RAINBOW[i];
      ctx.beginPath(); ctx.moveTo(cx, sy);
      ctx.lineTo(cx + Math.cos(ang - 0.08) * g.h, sy + Math.sin(ang - 0.08) * g.h);
      ctx.lineTo(cx + Math.cos(ang + 0.08) * g.h, sy + Math.sin(ang + 0.08) * g.h);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
    /* a rod from the truss, then an 8px mirror grid clipped to a disc */
    cell = Math.max(4, (rr / 4) | 0); sw = (Math.floor(t * 3) + 7) % 11;
    ctx.fillStyle = INKC; ctx.fillRect(cx - 2, 0, 4, Math.max(0, sy - rr));
    ctx.fillStyle = '#5A5A6A'; ctx.fillRect(cx - 1, 0, 2, Math.max(0, sy - rr));
    ellP(ctx, cx, sy, rr + 3, rr + 3, INKC, 1);
    for (gy = -rr; gy < rr; gy += cell) for (gx = -rr; gx < rr; gx += cell) {
      ddx = gx + cell / 2; ddy = gy + cell / 2; dist = Math.sqrt(ddx * ddx + ddy * ddy);
      if (dist > rr - 1) continue;
      cellN = ((gx / cell) | 0) * 7 + ((gy / cell) | 0) * 3;
      ctx.fillStyle = (cellN + 99) % 11 === sw ? RAINBOW[((cellN + 99) >> 1) % 6]
                    : (ddx + ddy < -rr * 0.5) ? '#F4F4FF' : dist > rr * 0.7 ? ((ddx + ddy > 0) ? '#5A5A78' : '#8A8AA8') : ((gx / cell + gy / cell) & 1 ? '#C8C8DC' : '#9A9AB8');
      ctx.fillRect(cx + gx, sy + gy, cell - 1, cell - 1);
    }
    ctx.fillStyle = '#FFFFFF';
    if (still() || Math.floor(t) % 2 === 0) {   /* t runs 3/s: 1.5 Hz, under the 3 Hz flash rule */
      gl = (rr * 0.55) | 0;
      ctx.fillRect(cx - gl - 1, sy - gl - 10, 3, 21); ctx.fillRect(cx - gl - 10, sy - gl - 1, 21, 3);
    }
  }
  function ballLit(section) { return section >= 2; }   /* 0-based: sections 3 and 4 */

  function introFx(g, el) {
    var mv = still() ? 0 : 1, cx = g.w / 2, cs = peopleCs(g), u = Math.max(7, cs * 0.5 | 0);
    /* the mics meet above the speakers at head height: clear curtain behind them, and on a
       phone, above the two close singers rather than on their faces */
    var my = g.tall ? g.head - 9 * u : g.head + 3 * cs;
    var ease = function (v) { v = Math.max(0, Math.min(1, v)); return 1 - (1 - v) * (1 - v); };
    var k = mv ? ease(el / 0.8) : 1;
    var mx0 = g.who[0] + 4 * cs, mx1 = g.who[1] - 4 * cs;
    if (el < 0.8 || still()) {                      /* until the hit they glint; the blast hides them for a beat */
      mic(mx0 + (cx - 3 * u - mx0) * k, my, u, 0);  /* his mic comes in from the left */
      mic(mx1 + (cx + 3 * u - mx1) * k, my, u, 1);  /* yours from the right */
    } else {
      var rec = mv ? Math.min(1, (el - 0.8) / 0.15) * 2 * u : 0;   /* both recoil from the hit */
      mic(cx - 3 * u - rec, my, u, 0);
      mic(cx + 3 * u + rec, my, u, 1);
    }
    if (el >= 0.8 && !boomed) {
      boomed = true;
      if (NEU.juice) NEU.juice.burst(cx, my, 14, '#FFD34E', 1);
    }
    if (el >= 0.8 && el < 1.4 && mv) {             /* the blast: a flash, a pixel ring that grows and thins, spokes */
      var a = (el - 0.8) / 0.6, r = 16 + a * 170, q;
      if (a < 0.3) { ctx.globalAlpha = 0.5 * (1 - a / 0.3); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1; }
      ring(cx, my, r, u + 2, a < 0.5 ? '#FFFFFF' : '#FFD34E');
      ring(cx, my, r * 0.7, 3, '#FFD34E');
      ctx.fillStyle = '#FFF6C0';
      for (q = 0; q < 8; q++) {                    /* eight spokes of square sparks thrown past the ring */
        var an = q * Math.PI / 4 + 0.2, dd;
        for (dd = 0; dd < 3; dd++) {
          var rd = r * (0.5 + dd * 0.28);
          ctx.fillRect(Math.round(cx + Math.cos(an) * rd - u / 2), Math.round(my + Math.sin(an) * rd - u / 2), u, u);
        }
      }
    }
    if (el >= 1.2) {                                /* the disco sphere drops, then its light spreads */
      var d = mv ? ease((el - 1.2) / 1.2) : 1, sy = Math.round(-40 + (g.stage * 0.2 + 40) * d), rr = Math.max(24, (cs * 1.6) | 0);
      discoBall(g, cx, sy, rr, el * 3, d, mv);
    }
  }

  function outCubicK(x) { return NEU.juice && NEU.juice.outCubic ? NEU.juice.outCubic(x) : x; }
  /* the intro's silent letterbox: two black bars and an original title card on the top one.
     a = 0..1 is how far they are in (S.lbA), driven by the animator and by introT */
  function letterbox(g, a) {
    var h = Math.round(Math.max(56, g.h * 0.12) * a);
    if (h < 1) return;
    ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, g.w, h); ctx.fillRect(0, g.h - h, g.w, h);
    ctx.fillStyle = '#FFD34E'; ctx.globalAlpha = 0.6; ctx.fillRect(0, h - 2, g.w, 2); ctx.fillRect(0, g.h - h, g.w, 2);
    ctx.globalAlpha = a;
    text('THE MERCHANT', g.w / 2, Math.round(h / 2), g.w < 600 ? 20 : 32, '#FFD34E');
    ctx.globalAlpha = 1;
  }

  /* The arrows fold up (a vertical squash) while four border segments slide
     in from off-screen to the soul arena. One progress value, u, drives both:
     the same 0.6s ease the fight already used for the crossfade. */
  function arrowFold(u) { return 1 - Math.max(0, Math.min(1, u)); }
  function boxSegments(u, g) {
    g = g || geom();
    u = Math.max(0, Math.min(1, u));
    var bsz = Math.max(2, Math.round(g.boxSize * u));
    var bx = Math.round(g.boxCx - bsz / 2), by = Math.round(g.boxCy - bsz / 2);
    var bw = Math.max(3, Math.min(6, Math.round(g.boxSize / 60)));
    return [
      { x: bx, y: by, w: bsz, h: bw, outside: u < 0.999 },
      { x: bx, y: by + bsz - bw, w: bsz, h: bw, outside: u < 0.999 },
      { x: bx, y: by, w: bw, h: bsz, outside: u < 0.999 },
      { x: bx + bsz - bw, y: by, w: bw, h: bsz, outside: u < 0.999 }
    ];
  }

  /* compact pause: bars for PAUSED, then play / restart / exit glyph (2x, 28-32px) beside each key chip */
  function pauseGlyphs(g) {
    var cx = g.w / 2, cy = g.h / 2, i, y, rows = [['Esc', 0, '#FFFFFF'], [NEU.glyph.key('r'), 'reset', '#FF8A8A'], [NEU.glyph.key('x'), 'door', '#EDE7DE']];
    ctx.fillStyle = '#000000'; ctx.fillRect(cx - 100, cy - 100, 200, 200);
    ctx.strokeStyle = '#EDE7DE'; ctx.lineWidth = 2; ctx.strokeRect(cx - 99, cy - 99, 198, 198);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(cx - 22, cy - 84, 16, 44); ctx.fillRect(cx + 6, cy - 84, 16, 44);
    for (i = 0; i < 3; i++) {
      y = cy - 16 + i * 40;
      ctx.fillStyle = rows[i][2];
      if (rows[i][1]) { ctx.save(); ctx.translate(cx - 70, y); ctx.scale(2, 2); NEU.glyph.draw(ctx, rows[i][1], 0, 0); ctx.restore(); }
      else { ctx.beginPath(); ctx.moveTo(cx - 68, y); ctx.lineTo(cx - 68, y + 32); ctx.lineTo(cx - 42, y + 16); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#3A3A44'; ctx.fillRect(cx + 8, y + 2, 64, 28);
      text(rows[i][0], cx + 40, y + 16, 16, '#EDE7DE');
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
  function drawCanvas(sp) {
    var g = geom(), t = now(), s = g.s, half = (N * s) >> 1;
    var recY = g.strumY + half;        /* receptor centre line (yours) */
    var shook = false, sway = 0;
    if (!still() && sp < S.swayUntil) sway = Math.round(Math.sin(sp * 6) * S.sway);
    if (NEU.juice && NEU.juice.begin) shook = NEU.juice.begin(ctx, g.w, g.h);
    ctx.save();
    ctx.translate(sway, 0);
    var zb = (!still() && S.mode !== 'break' && beatFrac(sp) < 0.12) ? 1.015 : 1;   /* 1.5% downbeat bop, off during soul mode */
    if (zb !== 1) {
      ctx.translate(g.w / 2, g.h / 2);
      ctx.scale(zb, zb);
      ctx.translate(-g.w / 2, -g.h / 2);
    }
    stage(g, sp);
    people(g, sp, t);
    if (S.mode === 'intro') {
      introFx(g, S.introT);
      S.lbA = still() ? (S.introT < 0.6 ? 1 : 0) : outCubicK(Math.min(1, S.introT / 0.35));
      letterbox(g, S.lbA);
      ctx.restore();
      if (NEU.juice && NEU.juice.end) NEU.juice.end(ctx, shook);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      return;
    }
    if (S.mode === 'break') {
      var dim = 0.42 * (1 - S.arrowA);
      if (dim > 0.01) { ctx.globalAlpha = dim; ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1; }
    }
    healthBar(g);                   /* stays crisp and readable along the bottom */
    if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(ctx, 1 / 60);

    /* Player arrow receptors only (Merchant's notes stay hidden while he still sings and reacts) */
    if (!won && S.arrowA > 0.001) {
      var rail = NEU.kit && NEU.kit.art;
      ctx.globalAlpha = S.arrowA * 0.92;
      if (rail) rail.frame(ctx, g.mineX - 7, g.strumY - 6, 4 * g.pitch + 14, N * s + 12, PANEL);
      else {
        ctx.fillStyle = '#0E0818';
        ctx.fillRect(g.mineX - 4, g.strumY - 4, 4 * g.pitch + 8, N * s + 8);
      }
      ctx.fillStyle = '#38263F';
      for (var lane = 1; lane < 4; lane++) ctx.fillRect(g.mineX + lane * g.pitch, g.strumY + 9, 1, N * s - 18);
      ctx.globalAlpha = 1;
    }

    var held = [0, 0, 0, 0];
    notes.forEach(function (n) {
      if (n.mine && n.end > n.t && n.hit && sp < n.end && !n.done) held[n.lane] = 1;
    });
    for (var l = 0; l < 4; l++) {
      var f = (t - confirmAt[1][l] < 0.15 || held[l]) ? 2 : keys[LANES[l]] ? 1 : 0;
      if (l === S.blockLane && sp < S.blockUntil) f = 1;
      ctx.globalAlpha = won ? 0 : S.la[l];
      ctx.save();
      ctx.translate(0, g.strumY + S.lf[l]);
      var pulse = still() ? 1 : 1 - 0.1 * Math.max(0, 1 - (t - confirmAt[1][l]) / 0.15);
      ctx.scale(1, Math.max(0.02, arrowFold(1 - S.la[l])) * pulse);
      ctx.translate(0, -g.strumY);
      arrow(f, l, g.mineX + l * g.pitch, g.strumY, s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    var lim = g.by - 8;
    if (!won && S.arrowA > 0.001) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, g.w, lim);
      ctx.clip();
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (!n.mine) continue;
        var x = g.mineX + n.lane * g.pitch;
        var dn = dirOf(n), y = yAt(n.t, true, sp, g, dn), ye = yAt(n.end, true, sp, g, dn);
        if (ye < -64 || y > g.floor + 64) continue;
        if (n.end > n.t && !n.done) {
          tail(x, y, n.hit ? Math.max(y, recY) : y, Math.min(ye, lim), n.lane, s);
        }
        if (!n.hit && !n.done) {
          ctx.globalAlpha = n.kind ? 1 : S.arrowA;
          if (n.kind) itemIcon(n.kind, n.lane, x, y - half, s);
          else arrow(3, n.lane, x, y - half, s);
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }

    /* the splash: eight pixels thrown off a SICK, gone in a quarter second */
    for (var j = splashes.length - 1; j >= 0; j--) {
      var p = splashes[j], a = t - p.t;
      if (a > 0.25) { splashes.splice(j, 1); continue; }
      var cx = g.mineX + p.l * g.pitch + half, r = s * 8 + a * 240, sz = Math.max(s, Math.round(s * 3 * (1 - a * 4)));
      ctx.fillStyle = LIGHT[p.l];
      for (var q = 0; q < 8; q++) {
        ctx.fillRect(Math.round(cx + Math.cos(q * Math.PI / 4) * r - sz / 2),
                     Math.round(recY + Math.sin(q * Math.PI / 4) * r - sz / 2), sz, sz);
      }
    }

    if (won) {
      ctx.globalAlpha = still() ? 1 : Math.min(1, (performance.now() - winAt) / 300);
      var resultW = Math.min(556, g.w - 48);
      if (NEU.kit && NEU.kit.art) NEU.kit.art.frame(ctx, (g.w - resultW) >> 1, g.boxCy - 80, resultW, 160, PANEL);
      if (NEU.glyph && NEU.glyph.compact()) { ctx.fillStyle = '#FFD34E'; NEU.glyph.draw(ctx, 'check', g.w / 2 - 7, g.boxCy - 16); }
      else text('SONG CLEAR', g.w / 2, Math.round(g.boxCy - 32), g.w < 600 ? 48 : 80, '#FFD34E');
      text(rankOf(), g.w / 2, Math.round(g.boxCy + 48), 32, '#FFD34E');
      ctx.globalAlpha = 1;
    }
    /* 3-2-1-GO above your lane, fading through each beat */
    if (S.countdown) {
      ctx.globalAlpha = still() ? 1 : 1 - beatFrac(sp) * 0.7;
      text(S.countdown, g.cx, Math.max(40, g.strumY - 56), 96, S.countdown === 'GO!' ? '#FFD34E' : '#FFFFFF');
      if (round === CHARTS.length - 1) text('FINAL ROUND', g.w / 2, Math.round(g.boxCy), 32, '#E04A6B');
      ctx.globalAlpha = 1;
    }

    /* ratings and combo beside the player row */
    for (var k = pops.length - 1; k >= 0; k--) {
      var o = pops[k], age = t - o.t, life = beatLen();
      if (age > life + 0.2) { pops.splice(k, 1); continue; }
      var dy = still() ? 0 : Math.round(-160 * age + 275 * age * age);
      ctx.globalAlpha = age < life ? 1 : 1 - (age - life) / 0.2;
      var sz2 = g.w < 600 ? o.size - 16 : o.size;
      ctx.font = sz2 + 'px "Determination Sans","Pixelify Sans",monospace';
      var hw = Math.ceil(ctx.measureText(o.text).width / 2) || 0;
      text(o.text, Math.min(o.x, g.w - 12 - hw), o.y + dy, sz2, o.col);
    }
    ctx.globalAlpha = 1;

    if (S.mode === 'break' && soulF) {
      var fb = S.fbox, dm = NEU.danmaku, dodging = S.brk === 'dodge';
      var rim = PAT_COL[Math.max(0, S.brkI)];
      if (S.boxA > 0.001) {
        var bsz = dodging ? g.boxSize : Math.max(2, Math.round(g.boxSize * S.boxA));
        var bx = dodging ? g.boxX : Math.round(g.boxCx - bsz / 2);
        var byBox = dodging ? g.boxY : Math.round(g.boxCy - bsz / 2);
        /* Field, collision bounds and projectile mask share the same visible edge. */
        ctx.fillStyle = '#100813';
        ctx.fillRect(bx, byBox, bsz, bsz);
        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, byBox, bsz, bsz);
        ctx.clip();
        ctx.save();
        ctx.translate(g.boxX, g.boxY);
        ctx.scale(g.boxScale, g.boxScale);
        if (dodging) {
          drawTelegraphs(sp);
          drawHazards();
        }
        if (fb) {
          if (pixiActive && fb.drawPixi) { pixiFlush(); fb.drawPixi(pixiParent); }
          else fb.draw(ctx);
        }
        ctx.restore();
        ctx.restore();
        if (pixiActive && dm && dm.arenaRimPixi) {
          pixiFlush();
          var frame = new NEU.gfx.pixi.Graphics();
          dm.arenaRimPixi(frame, bx, byBox, bsz, bsz, rim, '#FFECCF',
            still() ? 0.5 : 0.5 + 0.5 * Math.sin(sp * 1.9));
          pixiParent.addChild(frame);
        }
      }
      if (S.brkI >= 0 && S.brk !== 'out' && S.boxA > 0.1) {
        var labelW = 188, labelX = g.boxCx - labelW / 2, labelY = g.boxY - 36;
        if (NEU.kit && NEU.kit.art) NEU.kit.art.tab(ctx, labelX, labelY, labelW, { rim: rim, acc: '#FFC90E' });
        text(PAT_NAME[S.brkI], g.boxCx, labelY + 15, 20, '#FFF3DC');
      }
      var hx = g.boxX + soulF.x * g.boxScale, hy = g.boxY + soulF.y * g.boxScale;
      if (dodging && pixiActive && dm && dm.drawFXPixi) {
        pixiFlush();
        dm.drawFXPixi(pixiParent, {
          ...soulF, x: hx, y: hy,
          trail: still() ? [] : soulF.trail.map(function (p) {
            return { x: g.boxX + p.x * g.boxScale, y: g.boxY + p.y * g.boxScale };
          })
        }, S.soulInv);
      } else if (S.soulA > 0.001 && dm && dm.soul) {
        ctx.globalAlpha = S.soulA;
        dm.soul.draw(ctx, hx, hy, 0);
        ctx.globalAlpha = 1;
      }
    }
    if (S.fx.state === 'fail' && !still()) {   /* the cut: one red veil that fades out once, no flicker */
      ctx.globalAlpha = 0.28 * (1 - S.fx.u); ctx.fillStyle = '#7A0A1E'; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1;
    }
    var lb = S.fx.prev === 'intro' ? S.lbA * (1 - S.fx.k) : 0;   /* the bars ease out into the countdown */
    if (lb > 0.002) letterbox(g, lb);
    if (S.paused) {                     /* ESC pauses: the held frame under a veil */
      ctx.globalAlpha = 0.6; ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1;
      if (NEU.glyph && NEU.glyph.compact()) pauseGlyphs(g);
      else {
        if (NEU.kit && NEU.kit.art) NEU.kit.art.frame(ctx, (g.w >> 1) - 154, (g.h >> 1) - 54, 308, 158, PANEL);
        text('PAUSED', g.w / 2, g.h / 2 - 16, 48, '#FFE5A2');
        text('ESC to resume', g.w / 2, g.h / 2 + 32, 16, '#EDE7DE');
        text('R to restart', g.w / 2, g.h / 2 + 56, 16, '#EDE7DE');
        text('X to leave', g.w / 2, g.h / 2 + 80, 16, '#EDE7DE');
      }
    }
    ctx.restore();
    if (NEU.juice && NEU.juice.end) NEU.juice.end(ctx, shook);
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
    if (wrap.hidden) return;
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
    if (l >= 0) { e.preventDefault(); if (!keys[LANES[l]]) press(l); keys[LANES[l]] = true; }
  });
  addEventListener('keyup', function (e) {
    var l = laneOf(e);
    if (e.key === 'Shift') keys.focus = false;
    if (l >= 0) { release(l); keys[LANES[l]] = false; }
  });

  /* the window lost focus or the page hid: no key stays held, and a live round pauses */
  var refocusClick = false;
  function letGo() {
    keys = {};
    if (!running || wrap.hidden) return;
    refocusClick = true;
    if (!S.paused) togglePause();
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
    S.health = 1; S.paused = false; keys = {};
    S.drainFrom = 1; S.drainTo = 1;       /* the win bar starts at rest */
    resetScore();
    running = true;
    startRound(false);
    if (!NEU.kernel) loop();
    if (NEU.kernel) NEU.kernel.push('rhythm');
  }
  /* ESC: the song clock stops at the pause point and the music restarts at it */
  function togglePause() {
    if (!running) return;
    if (!S.paused) {
      S.paused = true; pausedAt = now(); stopBacking();
    } else {
      refocusClick = false;
      S.paused = false; t0 += now() - pausedAt; backing();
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
    round = 0; S.health = 1; S.paused = false; keys = {};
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
    if (raf && window.cancelAnimationFrame) cancelAnimationFrame(raf);
    raf = 0;
    stopBacking();                      /* the backing loop must not outlive the overlay */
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
    tick: function (dt) { if (running) step(performance.now()); },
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
                 sec: SEC, barOf: barOf, scoreLine: scoreLine, ballLit: ballLit,
                 soul: function () { return soulF; }, WIND_UP: WIND_UP, returnAt: RETURN_AT,
                 boxSegments: boxSegments, arrowFold: arrowFold,
                 arenaSize: ARENA_SIZE, wallGaps: WALL_GAPS, wallSlots: WALL_SLOTS,
                 hazards: { wave: spawnHazards, wind: function () { return { t: S.wind, n: S.windN }; } } };
})();
