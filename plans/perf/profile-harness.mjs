
/* profile-harness.mjs — scout-10 frame-time baseline (plans/perf).
   Rerun: node plans/perf/profile-harness.mjs
   Env: PERF_RUNS (default 3), PERF_MS (default 4000), PERF_WARM (default 3000).
   PERF_HZ=60|120|144|240 forces a fake-rAF cadence (P0-20/C1).
   PERF_PACE=1 runs the C1 matrix (walk/ScalP3/PoltP3/rhythm-encore x
   60/120/144/240 uncapped + 240 capped at 2 draws/sim-step = fake 120 Hz)
   and writes pace-c1-report.md next to this file. PACE default untouched.
   Prints a JSON baseline + one table line per scene.
   Browser: full Chrome + Vulkan ANGLE (bench/renderers.mjs precedent) so
   WebGL cost is real-GPU, not SwiftShader. Falls back to the Playwright
   headless shell if the Puppeteer Chrome binary is absent.
   Every run is a fresh page boot; medians are over PERF_RUNS runs.
   Machine load (/proc/loadavg) is stamped on every run: parallel lanes
   inflate absolute frame times, so compare medians and load, not vibes. */
import fs from 'node:fs';
import { chromium } from '../../tests/node_modules/playwright-core/index.mjs';
import { startServer } from '../../tests/lib/serve.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const RUNS = +(process.env.PERF_RUNS || 3);
const MS = +(process.env.PERF_MS || 4000);
const WARM = +(process.env.PERF_WARM || 3000);
const PERF_HZ = +(process.env.PERF_HZ || 0);
const PACE_MODE = process.env.PERF_PACE === '1';
const PACE_RUNS = process.env.PERF_RUNS ? RUNS : 1;
/* fake-rAF: synthetic timestamps at a fixed cadence, installed before page
   scripts run (addInitScript). Frame INTERVALS in pace mode are therefore
   synthetic; CPU work per frame (CDP profiler, NEU.perf.work) stays real. */
const FAKE_RAF = (hz) => {
  if (!hz) return;
  const interval = 1000 / hz; let q = new Map(), id = 0, n = 0;
  const t0 = performance.now();
  window.requestAnimationFrame = (cb) => { const i = ++id; q.set(i, cb); return i; };
  window.cancelAnimationFrame = (i) => { q.delete(i); };
  setInterval(() => { n++; const ts = t0 + n * interval; const due = [...q.values()]; q.clear(); for (const cb of due) { try { cb(ts); } catch (e) {} } }, interval);
};
const CHROME_CANDIDATES = [
  '/home/neu/.cache/puppeteer/chrome/linux-131.0.6778.204/chrome-linux64/chrome',
  '/home/neu/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell',
  '/home/neu/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
];
const EXE = process.env.NEU_CHROME || CHROME_CANDIDATES.find(p => fs.existsSync(p));
const ARGS = EXE.includes('headless_shell')
  ? ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--autoplay-policy=no-user-gesture-required']
  : ['--use-angle=vulkan', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-dev-shm-usage', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'];

const load1m = () => { try { return +fs.readFileSync('/proc/loadavg', 'utf8').split(' ')[0]; } catch { return -1; } };
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const r2 = x => +(+x).toFixed(2);

function summarize(ds) {
  const a = [...ds].sort((x, y) => x - y); const n = a.length;
  if (!n) return { n: 0, p50: 0, p95: 0, p99: 0, worst: 0, over25: 0, over50: 0 };
  const q = p => a[Math.min(n - 1, (n * p) | 0)];
  return { n, p50: r2(q(.5)), p95: r2(q(.95)), p99: r2(q(.99)), worst: r2(a[n - 1]),
    over25: a.filter(x => x > 25).length, over50: a.filter(x => x >= 50).length };
}

/* In-page measure: rAF deltas + longtask observer + NEU.perf window. */
const MEASURE_FN = (dur) => new Promise(res => {
  const deltas = []; const long = [];
  let obs = null;
  try { obs = new PerformanceObserver(l => { for (const e of l.getEntries()) long.push(e.duration); }); obs.observe({ entryTypes: ['longtask'] }); } catch (e) {}
  if (window.NEU && NEU.perf) NEU.perf.start();
  const t0 = performance.now(); let last = 0, start = 0;
  (function f(t) {
    if (!start) start = t;
    if (last) deltas.push(t - last);
    last = t;
    if (t - start >= dur) {
      if (obs) obs.disconnect();
      let perf = null, work = null;
      if (window.NEU && NEU.perf) { perf = NEU.perf.stats(); work = NEU.perf.workStats(); NEU.perf.stop(); }
      res({ deltas: deltas, long: long, wallMs: performance.now() - t0, perf: perf, work: work });
    } else requestAnimationFrame(f);
  })(performance.now());
});

const SETUP = {
  home: async (page) => { await page.waitForTimeout(2000); return 'page idle (CDN three.js route-locked, see report)'; },
  a1: async (page) => {
    await page.evaluate(() => { window.NEU.act4.install(); return window.NEU.engine.enter('a1_clearing', 'default'); });
    await page.waitForTimeout(WARM);
    return 'engine.enter a1_clearing/default; drive(1,0) cine walk, flip at half-window';
  },
  b1: async (page) => {
    await page.evaluate(() => { window.NEU.act4.install(); return window.NEU.engine.enter('b1_throne', 'south'); });
    await page.waitForTimeout(WARM);
    return 'engine.enter b1_throne/south; drive walk';
  },
  d1: async (page) => {
    await page.evaluate(() => { window.NEU.act4.install(); return window.NEU.engine.enter('d1_street', 'stall'); });
    await page.waitForTimeout(WARM);
    return 'engine.enter d1_street/stall; drive walk';
  },
  scal: async (page) => {
    const st = await page.evaluate(() => {
      const N = window.NEU;
      N.diff.set('finalbreath'); N.cheat.startFrac = 0.2;
      N.scal.open();
      if (N.talk && N.talk.close) N.talk.close();
      N.scal.invincible(true); N.scal.simulate(2.2);
      const f = N.scal.force('SummonSeekers'); N.scal.simulate(0.5);
      return { forced: f, attack: N.scal.attack, phase: N.scal.phase, hp: N.scal.hp, seekers: N.scal.seekers, bullets: N.scal.bullets.length, mode: N.scal.mode };
    });
    await page.waitForTimeout(800);
    return 'finalbreath startFrac=0.2 simulate(2.2)+force(SummonSeekers)+simulate(0.5) state=' + JSON.stringify(st);
  },
  scal3: async (page) => {
    const st = await page.evaluate(() => {
      const N = window.NEU;
      N.diff.set('finalbreath'); N.cheat.startFrac = 0.4;
      N.scal.open();
      if (N.talk && N.talk.close) N.talk.close();
      N.scal.invincible(true); N.scal.simulate(2.2);
      const f = N.scal.force('SummonSeekers'); N.scal.simulate(0.5);
      return { forced: f, attack: N.scal.attack, phase: N.scal.phase, hp: N.scal.hp, bullets: N.scal.bullets.length };
    });
    await page.waitForTimeout(800);
    return 'finalbreath startFrac=0.4 (P3: >25% gate, <=45%) simulate(2.2)+force(SummonSeekers)+simulate(0.5) state=' + JSON.stringify(st);
  },
  polt: async (page) => {
    await page.evaluate(() => {
      const N = window.NEU; N.diff.set('finalbreath');
      N.cheat = { god: true, dmgMul: 80, startFrac: 0 };
      N.polt.open();
      if (N.talk && N.talk.close) N.talk.close();
    });
    await page.waitForFunction(() => {
      const N = window.NEU;
      if (!N.polt.running) return false;
      try { N.polt.hurtBoss(1); } catch (e) {}
      return N.polt.phase >= 3;
    }, null, { timeout: 12000, polling: 200 }).catch(() => {});
    const st = await page.evaluate(() => { const N = window.NEU; N.cheat = { god: true, dmgMul: 1, startFrac: 0 }; return { phase: N.polt.phase, hp: N.polt.hp, running: N.polt.running, bullets: N.polt.bullets.length }; });
    await page.waitForTimeout(600);
    return 'finalbreath dmgMul=80 hurtBoss until P3, then god+dmgMul=1 state=' + JSON.stringify(st);
  },
  rhythm: async (page) => {
    const st = await page.evaluate(() => {
      const N = window.NEU; N.diff.set('finalbreath'); N.rhythm.open({ song: 3 });
      return { song: N.rhythm.songIndex, tier: N.diff.fi(), pos: +N.rhythm.songPos().toFixed(2), notes: (N.rhythm.notes || []).length };
    });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { window.NEU.rhythm.setSongRate(4); });
    return 'finalbreath song3(ENCORE) setSongRate(4) start=' + JSON.stringify(st);
  },
};
const SCENE_MS = { rhythm: 3000 };
const playerPos = page => page.evaluate(() => { const p = NEU.engine.api.player; return [Math.round(p.x), Math.round(p.y)]; }).catch(() => null);

async function profileTop(page, frames) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await cdp.send('Profiler.start');
  return cdp;
}
async function profileStop(cdp, frames) {
  const { profile } = await cdp.send('Profiler.stop');
  const byId = {}; profile.nodes.forEach(n => byId[n.id] = n);
  const self = {};
  profile.samples.forEach((id, i) => {
    const n = byId[id]; if (!n) return; const cf = n.callFrame;
    const k = cf.functionName + ' ' + cf.url.split('/').slice(-1)[0] + ':' + (cf.lineNumber + 1);
    self[k] = (self[k] || 0) + (profile.timeDeltas[i] || 0);
  });
  let js = 0, native = 0, gc = 0; const top = [];
  for (const [k, v] of Object.entries(self)) {
    const msf = v / 1000 / Math.max(1, frames);
    if (k.startsWith('(program)')) native += msf;
    else if (k.startsWith('(garbage collector)')) gc += msf;
    else if (k.startsWith('(idle)')) continue;
    else { js += msf; top.push([r2(msf), k]); }
  }
  top.sort((a, b) => b[0] - a[0]);
  return { jsMsPerFrame: r2(js), nativeMsPerFrame: r2(native), gcMsPerFrame: r2(gc), topJs: top.slice(0, 8) };
}

const server = await startServer(ROOT);
const base = server.url;
const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ARGS });
const results = { exe: EXE, runs: RUNS, ms: MS, warmMs: WARM, loadStart: load1m(), scenes: {} };

async function oneRun(scene, cfg) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.protocol === 'data:' || u.protocol === 'blob:' || u.hostname === '127.0.0.1') return r.continue();
    return r.abort();
  });
  const page = await ctx.newPage();
  const hz = cfg && cfg.hz ? cfg.hz : PERF_HZ;
  if (hz) await page.addInitScript(FAKE_RAF, hz);
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  const load = load1m();
  try {
    await page.goto(base + '/', { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => document.body.classList.contains('is-ready') && window.NEU && NEU.engine, null, { timeout: 90000 });
    if (!results.ua) {
      results.ua = await page.evaluate(() => navigator.userAgent);
      results.gl = await page.evaluate(() => { try { const c = document.createElement('canvas'); const g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return 'no-webgl'; const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; } catch (err) { return 'err:' + err; } });
    }
    const note = await SETUP[scene](page);
    const dur = SCENE_MS[scene] || MS;
    const isRoom = ['a1', 'b1', 'd1'].includes(scene);
    let pBefore = null, pAfter = null;
    if (isRoom) {
      pBefore = await playerPos(page);
      await page.evaluate(() => { const A = NEU.engine.api; A.cine(true); A.drive(1, 0); });
    }
    const cdp = await profileTop(page, 1);
    const flip = isRoom ? setTimeout(() => { page.evaluate(() => { NEU.engine.api.drive(-1, 0); }).catch(() => {}); }, dur / 2) : null;
    const m = await page.evaluate(MEASURE_FN, dur);
    if (flip) clearTimeout(flip);
    const prof = await profileStop(cdp, m.deltas.length);
    if (isRoom) {
      pAfter = await playerPos(page);
      await page.evaluate(() => { const A = NEU.engine.api; A.drive(0, 0); A.cine(false); }).catch(() => {});
    }
    let endNote = note;
    if (scene === 'scal' || scene === 'scal3') endNote += ' end=' + JSON.stringify(await page.evaluate(() => ({ attack: NEU.scal.attack, seekers: NEU.scal.seekers, bullets: NEU.scal.bullets.length, hp: NEU.scal.hp, running: NEU.scal.running })).catch(() => ({})));
    if (scene === 'polt') endNote += ' end=' + JSON.stringify(await page.evaluate(() => ({ phase: NEU.polt.phase, hp: NEU.polt.hp, running: NEU.polt.running, bullets: NEU.polt.bullets.length, state: NEU.polt.state })).catch(() => ({})));
    if (scene === 'rhythm') endNote += ' end=' + JSON.stringify(await page.evaluate(() => ({ pos: +NEU.rhythm.songPos().toFixed(1), running: NEU.rhythm.running })).catch(() => ({})));
    const s = summarize(m.deltas);
    const wallSec = Math.max(0.001, (m.wallMs || dur) / 1000);
    const cpuMs = (prof.jsMsPerFrame || 0) + (prof.nativeMsPerFrame || 0) + (prof.gcMsPerFrame || 0);
    return { load, cfg: cfg ? cfg.label : (hz ? 'fake' + hz : 'native'), hz: hz || null, drawsPerSec: r2(s.n / wallSec), cpuMsPerSec: r2(cpuMs * s.n / wallSec), wallMs: Math.round(m.wallMs || 0), perfFps: m.perf ? r2(m.perf.fps) : null, ...s, over25pct: s.n ? r2(100 * s.over25 / s.n) : 0,
      longCount: m.long.length, longMs: r2(m.long.reduce((a, b) => a + b, 0)),
      workP99: m.work ? r2(m.work.p99) : null, workMean: m.work ? r2(m.work.mean) : null,
      ...prof, errs: errs.length, note: endNote, player: (pBefore || pAfter) ? [pBefore, pAfter] : null };
  } catch (e) {
    return { load, error: String(e).slice(0, 300), errs: errs.length };
  } finally { await ctx.close().catch(() => {}); }
}

function paceReport() {
  const F = (x) => x == null ? 'n/a' : r2(x);
  let md = '# PACE C1 measurement (P0-20)\n\n';
  md += 'Same-machine A/B. Uncapped = fake-rAF at panel cadence. Capped = 240 panel, fake-rAF at 120 Hz (2 draws per 60 Hz sim step); perf.ts PACE default NOT changed by this harness.\n\n';
  md += '- exe: ' + results.exe + '\n- UA: ' + (results.ua || '?') + '\n- GL: ' + (results.gl || '?') + '\n- load start/end: ' + results.loadStart + ' / ' + results.loadEnd + '\n- runs/config: ' + results.paceRuns + ', measure ms: ' + results.ms + '\n\n';
  md += 'Frame p95/p99 under fake-rAF are synthetic (= cadence interval); CPU ms/s (CDP profiler total/wall) and NEU.perf work are the real cost. Long tasks real. SwiftShader = relative only.\n\n';
  const ratios = [];
  for (const [scene, byCfg] of Object.entries(results.pace)) {
    md += '## ' + scene + '\n\n| config | draws/s | CPU ms/s | p95 ms | p99 ms | workMean ms | workP99 ms | long tasks (n/ms) | note |\n|---|---:|---:|---:|---:|---:|---:|---|---|\n';
    for (const r of byCfg) md += '| ' + r.cfg + ' | ' + F(r.drawsPerSec) + ' | ' + F(r.cpuMsPerSec) + ' | ' + F(r.p95) + ' | ' + F(r.p99) + ' | ' + F(r.workMean) + ' | ' + F(r.workP99) + ' | ' + (r.longCount||0) + '/' + F(r.longMs) + ' | ' + String(r.note||r.error||'').replace(/\|/g,'/').slice(0,180) + ' |\n';
    const u = byCfg.find(r => r.cfg === '240 uncapped'), c = byCfg.find(r => r.cfg === '240 cap2x(120)');
    if (u && c && c.cpuMsPerSec) { const ratio = u.cpuMsPerSec / c.cpuMsPerSec; ratios.push(ratio); md += '\n240 A/B CPU ms/s ratio uncapped/capped: **' + r2(ratio) + 'x** (gate >2x).\n'; }
    md += '\n';
  }
  const medRatio = ratios.length ? med(ratios) : null;
  md += '## Verdict (C1 gate)\n\n';
  md += medRatio == null ? 'No complete 240 A/B pair; gate undecided from this run.\n'
    : medRatio > 2 ? 'Median 240 CPU ratio **' + r2(medRatio) + 'x > 2x**: C1 gate met on cost. Visible-gain/judder still UNVERIFIED (SwiftShader, no real high-Hz panel in this run). Recommendation per C1: ship cap only with owner real-panel verdict; P1-12 cap row decides. perf default unchanged here.\n'
    : 'Median 240 CPU ratio **' + r2(medRatio) + 'x <= 2x**: C1 gate NOT met. Keep uncapped default.\n';
  fs.writeFileSync(new URL('./pace-c1-report.md', import.meta.url), md);
  console.log(md);
}
try {
  if (PACE_MODE) {
    results.paceRuns = PACE_RUNS; results.pace = {};
    const cfgs = [{ label: '60 uncapped', hz: 60 }, { label: '120 uncapped', hz: 120 }, { label: '144 uncapped', hz: 144 }, { label: '240 uncapped', hz: 240 }, { label: '240 cap2x(120)', hz: 120 }];
    for (const scene of ['a1', 'scal3', 'polt', 'rhythm']) {
      results.pace[scene] = [];
      for (const cfg of cfgs) {
        const runs = [];
        for (let i = 0; i < PACE_RUNS; i++) runs.push(await oneRun(scene, cfg));
        const ok = runs.filter(r => !r.error);
        const m = ok.length ? { cfg: cfg.label, hz: cfg.hz, drawsPerSec: med(ok.map(r => r.drawsPerSec||0)), cpuMsPerSec: med(ok.map(r => r.cpuMsPerSec||0)), p95: med(ok.map(r => r.p95||0)), p99: med(ok.map(r => r.p99||0)), workMean: med(ok.map(r => r.workMean||0)), workP99: med(ok.map(r => r.workP99||0)), longCount: med(ok.map(r => r.longCount||0)), longMs: med(ok.map(r => r.longMs||0)), note: ok[0].note } : { cfg: cfg.label, hz: cfg.hz, error: runs[0] && runs[0].error };
        results.pace[scene].push(m);
        console.log(scene.padEnd(7), cfg.label.padEnd(16), m.error ? 'FAILED ' + m.error : 'draws/s ' + m.drawsPerSec + ' cpuMs/s ' + m.cpuMsPerSec + ' p95 ' + m.p95 + ' p99 ' + m.p99 + ' work ' + m.workMean + '/' + m.workP99 + ' long ' + m.longCount + '/' + m.longMs);
      }
    }
  } else for (const scene of ['home', 'a1', 'b1', 'd1', 'scal', 'rhythm']) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await oneRun(scene));
    const ok = runs.filter(r => !r.error);
    const m = ok.length ? {
      n: med(ok.map(r => r.n)), p50: med(ok.map(r => r.p50)), p95: med(ok.map(r => r.p95)),
      p99: med(ok.map(r => r.p99)), worst: med(ok.map(r => r.worst)),
      over25pct: med(ok.map(r => r.over25pct)), longCount: med(ok.map(r => r.longCount)),
      longMs: med(ok.map(r => r.longMs)), workP99: med(ok.map(r => r.workP99 || 0)),
      jsMsPerFrame: med(ok.map(r => r.jsMsPerFrame)), nativeMsPerFrame: med(ok.map(r => r.nativeMsPerFrame)),
    } : null;
    results.scenes[scene] = { runs, median: m };
    console.log(scene.padEnd(7), m ? 'p50 ' + m.p50 + ' p95 ' + m.p95 + ' p99 ' + m.p99 + ' worst ' + m.worst + ' over25% ' + m.over25pct + ' long ' + m.longCount + '/' + m.longMs + 'ms js ' + m.jsMsPerFrame + 'ms/f native ' + m.nativeMsPerFrame + 'ms/f workP99 ' + m.workP99 : 'ALL RUNS FAILED ' + JSON.stringify(runs[0]));
  }
} finally {
  results.loadEnd = load1m();
  await browser.close().catch(() => {});
  await server.close().catch(() => {});
}
if (PACE_MODE) paceReport();
console.log(JSON.stringify(results, null, 1));
