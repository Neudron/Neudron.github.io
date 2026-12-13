/* kernel.js — Phase 2 scaffold: one rAF owner, scene stack, sim clock.
   ────────────────────────────────────────────────────────────────
   SCAFFOLD ONLY in this slice: it sets up NEU.kernel and starts the single
   rAF loop, but no scene has migrated yet — every scene still drives its own
   loop and opens/closes itself. Migration happens one scene per slice
   (dark, bullet, deck, rhythm/craft/crack, quiz, boss-polt, boss-scal,
   engine, sans last). The `k.legacy` adapter is what keeps music.js,
   which polls scene `.running`, working while a scene migrates.

   Public surface (stable; slices add to it, never rename):
     NEU.kernel.register(name, api)   api = { tick(dt), open(), close(), running() }
     NEU.kernel.unregister(name)
     NEU.kernel.stack                 array of active scene names (top = current)
     NEU.kernel.current()             top of stack or null
     NEU.kernel.push(name) / pop() / replace(name)
     NEU.kernel.after(ms, fn)         sim-clock callback (wall clock for now)
     NEU.kernel.legacy(scene)         adapter for an unmigrated scene object
     NEU.kernel.start() / stop()
     NEU.kernel.rafId                 0 when stopped
     NEU.kernel.createStepper(opts)   fixed-step accumulator {advance(dtMs,fn), alpha, acc, steps, reset()}; opts={step,maxSteps,maxDt} defaults 1/60s, 8, 0.25s
     NEU.kernel.STEP / STEP_MS        the fixed 60 Hz step (s / ms)
     NEU.kernel.alpha                 interpolation alpha from the last stepper advance
     NEU.kernel.lerp(a, b, t)         prev/cur lerp for scenes that keep both states
     Fixed scenes: register {fixed:true, step(dtSec), render?(alpha), stepper?} —
     the kernel loop accumulates real dt, calls step(STEP) N times, then render(alpha)
     once. Scenes without `fixed` keep the legacy variable tick(dtMs) untouched.

   Sim clock vs wall clock: `after` uses performance.now() today; dark pulses
   stay on wall clock until fixes5 moves to the sim clock (plan caveat). */
(function () {
  'use strict';
  if (!window.NEU) window.NEU = {};

  var scenes = {};          // name -> api
  var stack = [];           // active scene names, top = current
  var afterQueue = [];      // { due, fn }
  var rafId = 0;
  var last = 0;
  var running = false;
  var STEP = 1 / 60, STEP_MS = 1000 / 60;
  var kernelAlpha = 0;

  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }

  /* Fixed-step accumulator (P2-4). One implementation so scenes stop
     hand-rolling acc/while loops (cart, elevator, plat each had one).
     advance(dtMs, fn) clamps the frame dt, runs fn(STEP) per whole step
     up to maxSteps, keeps the sub-step remainder, and exposes it as
     alpha in [0,1] for render interpolation (lerp prev/cur by alpha).
     Leftover past maxSteps stays buffered, matching the old cart loop. */
  function createStepper(opts?) {
    opts = opts || {};
    var stepSec = opts.step || STEP;
    var maxSteps = opts.maxSteps || 8;
    var maxDtSec = opts.maxDt != null ? opts.maxDt : 0.25;
    var acc = 0, total = 0, alpha = 0;
    var st = {
      advance: function (dtMs, fn) {
        acc += Math.max(0, Math.min(maxDtSec, (dtMs || 0) / 1000));
        var n = 0;
        while (acc >= stepSec && n < maxSteps) { if (fn) fn(stepSec); acc -= stepSec; n++; total++; }
        alpha = Math.min(1, acc / stepSec);
        kernelAlpha = alpha;
        return n;
      },
      reset: function () { acc = 0; alpha = 0; kernelAlpha = 0; },
      get alpha() { return alpha; },
      get acc() { return acc; },
      set acc(v) { acc = Math.max(0, v || 0); alpha = Math.min(1, acc / stepSec); },
      get steps() { return total; },
      get step() { return stepSec; }
    };
    return st;
  }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function tick(ts) {
    if (!running) { rafId = 0; return; }
    if (!last) last = ts;
    var dt = ts - last;
    last = ts;
    // sim-clock callbacks
    var n = now();
    var i = 0;
    while (i < afterQueue.length) {
      if (afterQueue[i].due <= n) {
        var cb = afterQueue[i].fn;
        afterQueue.splice(i, 1);
        try { cb(); } catch (e) { if (window.console) console.error('kernel.after', e); }
      } else i++;
    }
    // tick active scenes (top of stack only for now; stacked scenes pause)
    var top = stack.length ? stack[stack.length - 1] : null;
    if (top && scenes[top] && isRunning(top)) {
      var sc = scenes[top];
      try {
        if (sc.fixed && typeof sc.step === 'function') {
          var stp = sc.stepper || (sc.stepper = createStepper());
          stp.advance(dt, function (s) { sc.step(s); });
          if (typeof sc.render === 'function') sc.render(stp.alpha);
        } else if (typeof sc.tick === 'function') sc.tick(dt);
      } catch (e) { if (window.console) console.error('kernel.tick ' + top, e); }
    }
    rafId = requestAnimationFrame(tick);
  }

  function isRunning(name) {
    var s = scenes[name];
    if (!s) return false;
    if (typeof s.running === 'function') return !!s.running();
    return !!s.running;
  }

  function register(name, api) {
    if (!name || !api) return;
    scenes[name] = api;
  }
  function unregister(name) { delete scenes[name]; var i = stack.indexOf(name); if (i >= 0) stack.splice(i, 1); }

  function push(name) { if (stack.indexOf(name) < 0) stack.push(name); }
  function pop() { return stack.pop() || null; }
  function replace(name) { stack.length = 0; if (name) stack.push(name); }

  function after(ms, fn) { afterQueue.push({ due: now() + (ms || 0), fn: fn }); }

  function bridge() {
    var name = stack.length ? stack[stack.length - 1] : null;
    var scene = name && scenes[name], source, copy, ctx;
    if (!scene) return null;
    try { source = typeof scene.snapshot === 'function' ? scene.snapshot() : scene.canvas; }
    catch (e) { return null; }
    if (!source || !source.width || !source.height || typeof document === 'undefined' || !document.createElement) return null;
    copy = document.createElement('canvas');
    copy.width = source.width; copy.height = source.height;
    try { ctx = copy.getContext && copy.getContext('2d'); } catch (e) { return null; }
    if (!ctx || !ctx.drawImage) return null;
    try { ctx.drawImage(source, 0, 0); } catch (e) { return null; }
    return copy;
  }

  // Adapter for an unmigrated scene: delegates open/close/running/tick to it
  // so music.js (which polls `.running`) keeps working.
  function legacy(scene) {
    if (!scene) return null;
    return {
      open: function () { if (typeof scene.open === 'function') scene.open(); push(scene.__name || ''); },
      close: function () { if (typeof scene.close === 'function') scene.close(); pop(); },
      running: function () { return !!scene.running; },
      tick: function (dt) { if (typeof scene.tick === 'function') scene.tick(dt); },
      __legacy: true
    };
  }

  function start() {
    if (running) return;
    running = true;
    last = 0;
    rafId = requestAnimationFrame(tick);
  }
  function stop() {
    running = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  var kernel = {
    register: register,
    unregister: unregister,
    stack: stack,
    current: function () { return stack.length ? stack[stack.length - 1] : null; },
    push: push,
    pop: pop,
    replace: replace,
    after: after,
    createStepper: createStepper,
    lerp: lerp,
    STEP: STEP,
    STEP_MS: STEP_MS,
    get alpha() { return kernelAlpha; },
    bridge: bridge,
    legacy: legacy,
    start: start,
    stop: stop,
    /* P2-8: drop the stale timestamp on photo exit (perf visibilitychange pattern) so resume dt is one frame, never the frozen span */
    resetClock: function () { last = 0; },
    get rafId() { return rafId; },
    scenes: scenes
  };

  window.NEU.kernel = kernel;

  // Auto-start on load; scenes that need the loop register later.
  if (document && document.readyState !== 'loading') start();
  else if (document) document.addEventListener('DOMContentLoaded', start);
  else start();
})();
