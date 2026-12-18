/* perf.js — frame time, and a budget to hold it against.
   ───────────────────────────────────────────────────────────────────
   Nothing in this project measured frame time. That was tolerable
   while the heaviest thing on screen was one canvas; it stopped being
   tolerable when `core/music.js` started running an audio scheduler
   every 40ms alongside three bullet-hell scenes, a particle pool and
   a three.js cube.

   AN FPS COUNTER THAT COSTS FPS IS A JOKE, so:

   - it samples nothing until you ask for it (`fps` in the dev console)
   - the rAF loop only exists while it is on
   - the DOM is written four times a second, not sixty. Writing a
     number into an element every frame is itself a layout every
     frame, which is enough to move the number you are reading

   WHY p99 AND NOT AVERAGE. Average frame time hides exactly the
   problem worth finding. A scene that runs at a steady 60 with one
   90ms hitch per second averages out near budget and feels broken,
   because the hitch is the thing you feel. The "1% low" and the worst
   frame in the window are what a stutter looks like in numbers.

   AND WHY NOT p95. This was written against p95 first, and the suite
   caught it: one hitch per second over a three-second window is three
   bad frames out of 180, which is 1.7% — inside p95's discard, so the
   meter reported a clean 15ms for a feed that was visibly stuttering
   by construction. p95 is the right statistic for "is this generally
   heavy" and the wrong one for "does this hitch". p99 keeps the top
   two frames of the window, which is what a hitch actually is.

   THE BUDGET
     16.7ms  target   60fps, one frame per refresh
     20.0ms  warn     50fps. Still smooth; something is getting heavy
     33.3ms  fail     30fps. Visibly stuttering on a phone

   These are per-frame totals for everything on screen, not per scene.
   Act IV is a pixel game on a canvas; if it cannot hold 60 there is
   headroom being wasted somewhere, and this says where.             */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};
  if (NEU.perf) return;
  /* Debugger emits (parallel NEU.debugger API; settings.debug fallback). Guarded: absent/off = no-op, returns whether emitted. */
  function dbgTarget() { try { var d = NEU.debugger || (NEU.settings && NEU.settings.debug); if (!d || typeof d.log !== 'function' || d.on === false) return null; return d; } catch (e) { return null; } }
  function dbgLog(kind, msg) { var d = dbgTarget(); if (!d) return false; try { d.log(kind, msg); return true; } catch (e) { return false; } }
  var rollupLast = 0, paceModeLogged = false, paceState = true;

  var TARGET = 1000 / 60;     /* 16.67 */
  var WARN   = 20;
  var FAIL   = 1000 / 30;     /* 33.33 */
  var WINDOW = 180;           /* ~3s at 60fps */
  var DRAW_EVERY = 250;       /* ms between DOM writes */
  var DROP = 25;               /* 1.5 x TARGET: a frame this long counts as dropped */
  var WORK_TARGET = 8;         /* informational engine update+draw budget, ms; not a gate */
  var wtimes = [], whead = 0, wn = 0;

  /* THE PACE CAP — why draws skip frames on fast panels.
     Everything on screen advances at 60 Hz (the engine's fixed step)
     or on a dt. On a 240 Hz panel an uncapped draw of that state runs
     four times between two logic steps — four full redraws of the
     same pixels — and the budget there (4.16 ms per vsync) is smaller
     than one arena draw (~9 ms), so the browser misses vsyncs at
     random: the stutter, on a core pinned at 100%+. Rendering at most
     twice per 60 Hz step (8.33 ms, an integer divisor of 240/144)
     halves the work and puts the misses back on the even grid. A 60 Hz
     panel clears PACE every frame and never notices.

     THE SLACK. rAF timestamps are coarsened to 0.1 ms, so some of the
     8.33 ms gaps on a 120 Hz panel read 8.3, fall short of PACE by a
     hair, and are skipped at random: the 60-120 fps stutter. One
     millisecond of slack keeps a 120 Hz panel on every vsync and a
     240 Hz one on every other one; 60, 144 and 165 Hz land where they
     did. */
  /* No artificial cap by default: render follows the display's rAF cadence.
     Simulation stays on its fixed 60 Hz step (engine STEP, boss dt cap);
     paced() only dedupes multiple callers sharing one vsync timestamp.
     P1-12: the player can opt into a cap (settings Display row:
     auto/60/120/display); auto stays uncapped — the C1 measurement
     (plans/perf/pace-c1-report.md) never cleared its 2x gate. */
  var PACE = 0;
  var SLACK = 1;   /* rAF stamps coarsened to 0.1 ms: a true period gap can read 8.3 < 8.33 */
  var capMode = 'auto';
  function setCap(mode) {
    capMode = (mode === '60' || mode === '120' || mode === 'display') ? mode : 'auto';
    PACE = capMode === '60' ? 1000 / 60 : capMode === '120' ? 1000 / 120 : capMode === 'display' ? 1000 / hz : 0;
    return PACE;
  }
  var pacedLast = 0, pacedNow = -1, pacedOk = true;
  /* ONE VERDICT PER VSYNC. Every rAF callback of a frame is handed the
     same `now`, and more than one loop asks (the engine's room draw and
     summon.js's overlay, both in b8_arena). The first call of a frame
     used to take the slot and every later one read "too soon" — so
     whichever loop was registered first drew every frame and the other
     NEVER drew: the room canvas stayed black behind the overlay, or the
     overlay's embers/vignette never painted over the room. The decision
     is made once per timestamp and shared by all callers of that frame. */
  /* AUTO DEGRADE. Fed once per distinct rAF timestamp from paced(). Enough
     consecutive slow frames raise the level (1: half the particle
     ceiling, 2: also drop decoration families and trails); enough good
     frames lower it. Thresholds and counts scale with the detected hz
     (see adapt). A gap over 250 ms (hidden tab) or a lone
     hitch resets nothing but the run, so it cannot flip the level. Off under
     jsdom, where the pump clock is arbitrary, unless a suite turns it on.
     shortcut: counters, not an EMA; revisit if flapping is seen. */
  var adaptOn = !/jsdom/i.test((window.navigator && navigator.userAgent) || '');
  var adaptPrev = 0, slow = 0, good = 0, level = 0;
  /* Hz DETECTION (P1-12). The panel rate is the floor the rAF gaps keep
     coming back to, so the estimate is the minimum gap in a 240-sample
     ring, snapped to a standard rate when close. Min, not median: slow
     frames must not drag the estimate down (that is the degrade's job),
     and a long ring keeps one slow stretch from re-teaching it. Runs
     even with adapt off (jsdom feeds), so suites can read perf.hz. */
  var HZ_STD = [30, 60, 75, 90, 120, 144, 165, 240, 360];
  var hz = 60, hzRing: number[] = [], hzHead = 0, hzN = 0;
  function sampleHz(dt) {
    if (!(dt > 0) || dt > 250) return;
    hzRing[hzHead] = dt; hzHead = (hzHead + 1) % 240; if (hzN < 240) hzN++;
    if (hzN < 10) return;
    var mn = Infinity, i;
    for (i = 0; i < hzN; i++) if (hzRing[i] < mn) mn = hzRing[i];
    var est = 1000 / mn, best = est;
    for (i = 0; i < HZ_STD.length; i++) if (Math.abs(est - HZ_STD[i]) / HZ_STD[i] <= 0.12) { best = HZ_STD[i]; break; }
    hz = Math.max(30, Math.min(360, Math.round(best)));
  }
  var fxFloor = 0, lowEnd = false;   /* P1-23: effects row / software-GL preset floor */
  function applyDegrade() { if (NEU.juice && NEU.juice.setDegrade) NEU.juice.setDegrade(Math.max(level, fxFloor)); }
  function renderScale() {
    if (!lowEnd && NEU.lowEnd) applyLowEnd();   /* gfx may flag software GL before perf loads */
    var s = NEU.settings && NEU.settings.renderScaleSet ? NEU.settings.renderScale : 1;
    if (lowEnd && !(NEU.settings && NEU.settings.renderScaleSet)) s = 0.75;
    return Math.max(0.5, Math.min(1, +s || 1));
  }
  function applyLowEnd() { if (!lowEnd) { lowEnd = true; announceLowEnd(); } fxFloor = Math.max(fxFloor, 1); applyDegrade(); return true; }
  function announceLowEnd() {
    if (!document.body || document.getElementById('lowEndNotice')) return;
    var el = document.createElement('div');
    el.id = 'lowEndNotice'; el.setAttribute('role', 'status');
    el.textContent = 'Low-end graphics detected: effects reduced and render scale 75% (Display settings).';
    el.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99998;' +
      'max-width:90vw;padding:8px 14px;background:#08080B;color:#EDE7DE;border:1px solid #8C2F4A;' +
      'font:400 16px/1.4 var(--font);pointer-events:none;text-align:center';
    document.body.appendChild(el);
  }
  function adapt(now) {
    var dt = adaptPrev ? now - adaptPrev : 0;
    adaptPrev = now;
    if (dt > 100 && dt <= 250) dbgLog('perf-hitch', 'hitch ' + dt.toFixed(1) + 'ms freeze>100ms scene=' + scene() + ' degrade=' + level);
    if (!dt) return;
    sampleHz(dt);
    if (!adaptOn) return;
    if (dt > 250) { slow = good = 0; return; }
    /* Hz-scaled thresholds: 28/22 ms at 60 Hz (1.68/1.32 periods), tightening
       with the period on faster panels, never looser than the 60 Hz budget —
       a 30 ms frame is slow on any panel. Frame counts scale with hz so the
       time-to-degrade (~0.75 s of slow frames, ~5 s good) holds at every rate. */
    var period = 1000 / hz;
    var slowMs = Math.min(28, Math.max(period * 1.68, period + 2));
    var goodMs = Math.min(22, Math.max(period * 1.32, period + 1));
    if (dt > slowMs) { slow++; good = 0; }
    else if (dt <= goodMs) { good++; slow = 0; }
    else return;
    var nl = level;
    if (slow >= Math.max(45, Math.round(hz * 0.75))) nl = Math.min(2, level + 1);
    else if (good >= Math.max(300, Math.round(hz * 5))) nl = Math.max(0, level - 1);
    else return;
    slow = good = 0;
    var lvlFrom = level;
    level = nl;
    applyDegrade();
    if (!(NEU.juice && NEU.juice.setDegrade)) dbgLog('perf-degrade', 'degrade ' + lvlFrom + ' -> ' + level);
  }
  function paced(now) {
    if (now === pacedNow) return pacedOk;
    pacedNow = now;
    adapt(now);
    if (capMode === 'display') PACE = 1000 / hz;
    var okNow = !(now - pacedLast < PACE - SLACK);
    if (!okNow) pacedOk = false; else { pacedLast = now; pacedOk = true; }
    /* Emit only: PACE cadence mode once, fps-cap (paced verdict) changes, 10s p95 rollup. */
    var paceMode = PACE > 0 ? 'capped ' + PACE.toFixed(1) + 'ms' : 'uncapped display-cadence (dedupe only)';
    if (!paceModeLogged && dbgLog('perf-pace', 'PACE cadence mode=' + paceMode + ' pace=' + PACE + 'ms fpsCap=' + (PACE > 0 ? (1000 / PACE).toFixed(0) : 'none'))) paceModeLogged = true;
    if (okNow !== paceState) { paceState = okNow; dbgLog('perf-pace', 'fps cap change paced=' + okNow + ' mode=' + paceMode + ' pace=' + PACE + 'ms'); }
    if (!rollupLast) rollupLast = now;
    else if (now - rollupLast >= 10000 && dbgTarget()) {
      var rs = stats();
      if (rs.n && dbgLog('perf-rollup', 'p95 ' + rs.p95.toFixed(1) + 'ms p99 ' + rs.p99.toFixed(1) + 'ms p50 ' + rs.p50.toFixed(1) + 'ms mean ' + rs.mean.toFixed(1) + 'ms fps ' + Math.round(rs.fps) + ' n=' + rs.n + ' worst=' + rs.worst.toFixed(1) + 'ms scene=' + scene() + ' degrade=' + level)) rollupLast = now;
    }
    return pacedOk;

  }

  var times = [], head = 0, n = 0;
  var running = false, raf = 0, last = 0, lastDraw = 0;
  var el = null, worstEver = 0;

  function push(dt) {
    /* A tab that was in the background reports one enormous frame on
       return. That is not a stutter, it is a gap, and letting it into
       the window poisons the worst-frame reading for three seconds. */
    if (dt > 250) return;
    times[head] = dt;
    head = (head + 1) % WINDOW;
    if (n < WINDOW) n++;
    if (dt > worstEver) worstEver = dt;
  }

  function work(ms) {
    if (!running) return;
    wtimes[whead] = ms;
    whead = (whead + 1) % WINDOW;
    if (wn < WINDOW) wn++;
  }

  function workStats() {
    if (!wn) return { n: 0, mean: 0, p99: 0 };
    var a = wtimes.slice(0, wn).sort(function (x, y) { return x - y; }), sum = 0, i;
    for (i = 0; i < wn; i++) sum += a[i];
    return { n: wn, mean: sum / wn, p99: a[Math.min(wn - 1, (wn * 0.99) | 0)] };
  }

  function stats() {
    if (!n) return { n: 0, fps: 0, dropped: 0, mean: 0, p50: 0, p95: 0, p99: 0, worst: 0, verdict: 'no data' };
    var a = times.slice(0, n).sort(function (x, y) { return x - y; });
    var sum = 0, i;
    var period = 1000 / hz;
    var dropMs = Math.min(DROP, period * 1.5);   /* 25 ms at 60 Hz; 6.25 ms (1.5 periods) at 240 Hz */
    var dropped = 0;
    for (i = 0; i < n; i++) { sum += a[i]; if (a[i] > dropMs) dropped++; }
    var mean = sum / n;
    var p50 = a[(n * 0.50) | 0];
    var p95 = a[Math.min(n - 1, (n * 0.95) | 0)];
    var p99 = a[Math.min(n - 1, (n * 0.99) | 0)];
    var worst = a[n - 1];
    /* Judged on the 1% low, not the mean and not p95. See the header.
       Hz-aware (P1-12): the budget is the detected panel's period, so a
       240 Hz panel running at 60 effective fps reports over, not a fake
       ok. Identical to the old fixed budget at 60 Hz (period+1 = 17.67,
       warn/fail capped at WARN/FAIL). +1 ms covers rAF jitter/coarsening. */
    var okMs = period + 1;
    var warnMs = Math.min(WARN, okMs + Math.max(2, period * 0.2));
    var failMs = Math.min(FAIL, period * 4 + 4);
    var verdict = p99 <= okMs ? 'ok' : p99 <= warnMs ? 'warn' : p99 <= failMs ? 'over' : 'fail';
    return { n: n, fps: mean ? 1000 / mean : 0, mean: mean, p50: p50, p95: p95, p99: p99, dropped: dropped,
             worst: worst, worstEver: worstEver, verdict: verdict, hz: hz, period: +period.toFixed(2) };
  }

  /* Which scene the number belongs to. Same polling idea as music.js
     and music.js — a frame time with no attribution tells you that
     something is slow and nothing about what. */
  function scene() {
    var S = [['scal', NEU.scal], ['polt', NEU.polt], ['bullet', NEU.bullet],
             ['rhythm', NEU.rhythm], ['quiz', NEU.quiz], ['craft', NEU.craft],
             ['deck', NEU.deck], ['dark', NEU.dark], ['engine', NEU.engine]];
    for (var i = 0; i < S.length; i++) {
      try { if (S[i][1] && S[i][1].running) return S[i][0]; } catch (e) {}
    }
    return 'page';
  }

  function build() {
    if (el) return el;
    el = document.createElement('div');
    el.className = 'fps';
    el.setAttribute('aria-hidden', 'true');   /* a dev readout, not content */
    el.hidden = true;
    document.body.appendChild(el);
    return el;
  }

  function paint() {
    var s = stats();
    if (!el) return;
    el.setAttribute('data-v', s.verdict);
    el.textContent =
      'mean ' + Math.round(s.fps) + ' fps   ' +
      s.p50.toFixed(1) + ' / ' + s.p99.toFixed(1) + ' / ' + s.worst.toFixed(1) + ' ms' +
      '   ' + hz + 'Hz · ' + scene() + '   degrade ' + level;
  }

  function frame(now) {
    if (!running) return;
    if (last) push(now - last);
    last = now;
    if (now - lastDraw >= DRAW_EVERY) { lastDraw = now; paint(); }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return true;
    running = true;
    times = []; head = 0; n = 0; worstEver = 0;
    wtimes = []; whead = 0; wn = 0;
    last = 0; lastDraw = 0;
    build();
    el.hidden = false;
    raf = requestAnimationFrame(frame);
    return true;
  }

  function stop() {
    if (!running) return false;
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (el) el.hidden = true;
    return true;
  }

  /* One line for the dev log, so `fps` can report without the overlay
     having to be watched. */
  function line() {
    var s = stats();
    if (!s.n) return 'no frames sampled yet';
    var w = workStats();
    return 'mean ' + Math.round(s.fps) + ' fps · p50 ' + s.p50.toFixed(1) +
           'ms · p95 ' + s.p95.toFixed(1) + 'ms · p99 ' + s.p99.toFixed(1) + 'ms · worst ' + s.worst.toFixed(1) +
           'ms · ' + s.n + ' frames · ' + scene() + ' · ' + s.verdict +
           ' (budget ' + TARGET.toFixed(1) + '/' + WARN.toFixed(1) + '/' + FAIL.toFixed(1) + ')' +
           ' · panel ~' + hz + 'Hz · degrade ' + level + ' · fx ' + fxFloor + (lowEnd ? ' · low-end' : '') +
           (w.n ? ' · work p99 ' + w.p99.toFixed(1) + 'ms (target ' + WORK_TARGET + ')' : '');
  }

  /* Backgrounding is not a stutter. Drop the stale timestamp so the
     first frame back is not measured against it. */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { last = 0; adaptPrev = 0; slow = good = 0; hzRing = []; hzHead = 0; hzN = 0; }
  });

  NEU.perf = {
    start: start, stop: stop, toggle: function () { return running ? (stop(), false) : (start(), true); },
    stats: stats, line: line, work: work, workStats: workStats, WORK_TARGET: WORK_TARGET, scene: scene, paced: paced, setCap: setCap,
    get PACE() { return PACE; },
    get capMode() { return capMode; },
    get hz() { return hz; },
    _pacedReset: function () { pacedLast = 0; pacedNow = -1; pacedOk = true; adaptPrev = 0; slow = good = 0; rollupLast = 0; paceModeLogged = false; paceState = true; hzRing = []; hzHead = 0; hzN = 0; hz = 60; },
    setEffects: function (n) { fxFloor = Math.max(0, Math.min(2, Math.floor(+n) || 0)); applyDegrade(); return fxFloor; },
    applyLowEnd: applyLowEnd,
    renderScale: renderScale,
    get fxFloor() { return fxFloor; },
    get lowEnd() { return lowEnd; },
    _adaptOn: function (on) { adaptOn = !!on; },
    get adaptLevel() { return level; },
    get running() { return running; },
    TARGET: TARGET, WARN: WARN, FAIL: FAIL, WINDOW: WINDOW,
    /* tests: feed frames without a real rAF loop */
    _push: push,
    _paint: paint,
    get el() { return el; }
  };
  /* a player link can ask for the meter: ?fps=1 (P0-18); the Display row toggles it too */
  try { if (new URLSearchParams(location.search).get('fps') === '1') start(); } catch (e) {}
})();
