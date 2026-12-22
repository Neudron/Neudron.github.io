/* vclock.mjs — a virtual wall clock for the jsdom show suites (fixes21, fixes40).
   Those suites time-warped the page's timers but still polled with real setTimeout and read the real Date.now,
   so they spent ~105 s / ~61 s idle (171 s wall vs 66 s CPU). Here the window's setTimeout / setInterval /
   requestAnimationFrame / Date.now / performance.now all run on ONE virtual clock that moves only when the
   suite calls advance() (via wait / until). Semantics are unchanged — virtual time == the wall time the suite
   used to wait — but no real time is spent idle, and a callback runs at exactly its virtual instant.
   `warp` keeps the old per-suite "page delays x WARP" scaling so the beats keep the same relative spacing.
   moved() lets a suite assert the clock really ran, so a timer that never fires fails instead of hanging. */
export function makeClock(w, { warp = 1, frameMs = 16, stamp = 'date' } = {}) {
  let now = 0, seq = 0, fired = 0;
  const q = [];                                   // {id, t, f, a, every}
  const t0 = Date.now();
  const sched = (f, ms, a, every) => {
    const id = ++seq; const d = Math.max(1, Math.trunc(+ms || 0));   // node/jsdom timers truncate the delay and floor it at 1 ms (so every warped page timer < 1/warp ms fired at 1 ms)
    q.push({ id, t: now + d, f, a, every: every ? d : 0, seq: id });
    return id;
  };
  w.setTimeout = (f, ms, ...a) => sched(f, (ms || 0) * warp, a, false);
  w.setInterval = (f, ms, ...a) => sched(f, Math.max(1, (ms || 0) * warp), a, true);   // old: si(f, Math.max(1, ms*WARP)); sched truncates
  w.clearTimeout = w.clearInterval = id => { const i = q.findIndex(x => x.id === id); if (i >= 0) q.splice(i, 1); };
  w.requestAnimationFrame = cb => sched(() => cb(stamp === 'perf' ? now : t0 + now), frameMs, [], false);   // UNWARPED, like the old st(cb, 16)
  w.cancelAnimationFrame = w.clearTimeout;
  w.Date.now = () => t0 + now;
  w.performance.now = () => now;
  const next = limit => {
    let best = -1;
    for (let i = 0; i < q.length; i++) if (q[i].t <= limit && (best < 0 || q[i].t < q[best].t || (q[i].t === q[best].t && q[i].seq < q[best].seq))) best = i;
    return best;
  };
  return {
    now: () => now,
    fired: () => fired,
    moved: () => now > 0 && fired > 0,
    /* run every timer due within the next `ms` virtual ms, in order, flushing microtasks between callbacks */
    async advance(ms) {
      const target = now + Math.max(0, ms);
      for (let i = next(target); i >= 0; i = next(target)) {
        const e = q[i]; now = Math.max(now, e.t);
        if (e.every) { e.t = now + e.every; e.seq = ++seq; } else q.splice(i, 1);
        fired++;
        try { e.f(...e.a); } catch (err) { console.error('[vclock] timer callback threw: ' + (err && err.stack || err)); }
        await new Promise(r => setImmediate(r));
      }
      now = target;
      await new Promise(r => setImmediate(r));
    },
  };
}
