/* run-all.mjs — pre-pass gate, then every suite under a hard per-suite timeout.
   ────────────────────────────────────────────────────────────────
   Pre-pass (a hit fails the run): the ES5 gate now lives in
   scripts/check.mjs (acorn ecmaVersion 5, exact syntax; this file only
   spawns it and re-prints the line _scripts/badges.mjs greps):
       gate: N js files checked, no ES5 or duplicate hits
   One gate, not two (plan 5b): the hand-rolled regex scanner here is gone,
   so local pre-commit and CI cannot disagree about ES5.
   fixes5 and fixes18 legitimately take ~30s (they boot most of the game
   into jsdom), so a bare `node suite.mjs | grep` pipeline kept getting
   killed by shell timeouts. This runner gives every suite 60 seconds and
   kills anything that wedges (boot-check once did).
   Suites run up to 16 at a time (NEU_JOBS overrides); NEU_JOBS=1 forces sequential.
   NEU_SERIAL suites run in a quiet lane after the parallel work; each suite
   gets an isolated fixture dir.
   Every run appends its timings to tests/.timings.json (last 20 runs). A
   suite slower than 2x its median over earlier runs gets a WARN, never a
   failure.
     node tests/run-all.mjs          stale suites only (pre-commit hook)
     node tests/run-all.mjs --all    every suite, no cache (pre-push hook)
     node tests/run-all.mjs fixes9   named suites (exact), always run
   Stale = no cached PASS, or a file it read last time (traced by
   lib/trace.mjs), its own text, tests/lib, fixtures, Node or env changed.
   Every PASS refreshes the cache; a FAIL or timeout stays stale.
   Parallel lane runs longest-first by median time (shortest makespan).
   ──────────────────────────────────────────────────────────────── */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isFresh, loadCache, keyFor, record } from './affected.mjs';

/* gate-100x: the machine-wide content-addressed store (tests/gate/store.mjs) decides what is stale and
   records every PASS. NEU_GATE=legacy (or a tripped canary, or a missing store) runs today's per-worktree
   cache exactly as before; the old cache is still written so a rollback resumes warm. */
let G = null;
if (process.env.NEU_GATE !== 'legacy') { try { G = await import('./gate/store.mjs'); if (G.legacyFlag()) G = null; } catch { G = null; } }
const GATE_START = Date.now();
const GATE_T0 = process.hrtime.bigint();

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const TIMEOUT_MS = 120_000;
/* Per-suite overrides. fixes5 now stands in the real-time pulse gauntlet at
   the door (dark WO3: pulses resolve on wall-clock, fixes5 boots the real
   handoff), which pushed it past the generic cap. */
const SUITE_TIMEOUT = {
  'fixes5.mjs': 180_000,
  /* fixes168 (58 s standalone) and fixes170 (124 s standalone) rasterise
     jsdom sprites; 16-way load roughly doubles them. Caps raised, never lowered. */
  'fixes168.mjs': 300_000,
  'fixes170.mjs': 420_000,
  /* fixes451 (109 s solo) and fixes693 (49 s solo) rasterise three
     Chromium viewports; under 16-way pre-push load both pass 240 s. */
  'fixes451.mjs': 480_000,
  'fixes693.mjs': 480_000,
  'fixes900.mjs': 240_000,
  /* fixes40: quiz phases run real-time on the rAF accumulator since P1-11 (16 s of phases per show, three shows). */
  'fixes40.mjs': 240_000,
  'fixes21.mjs': 300_000,
  'fixes185.mjs': 300_000,
};
/* Real-browser (Chromium) and >100 s suites: they set the commit gate's floor
   (110-150 s each under load) and fixes693 is flaky, so the stale (commit)
   run skips them and the pre-push --all run owns them. Named runs still run them. */
const PUSH_ONLY = new Set(['fixes451.mjs', 'fixes689.mjs', 'fixes693.mjs', 'fixes900.mjs']);
const timeoutFor = f => SUITE_TIMEOUT[f] || TIMEOUT_MS;
const JOBS = Math.max(1, parseInt(process.env.NEU_JOBS, 10) || 16);
/* Wall-clock-sensitive suites flake beside 16 busy workers; they run in a
   quiet serial lane AFTER the parallel lane instead of forcing NEU_JOBS=1
   globally. Comma list via NEU_SERIAL. */
const SERIAL = new Set((process.env.NEU_SERIAL || 'fixes99.mjs,fixes145.mjs,fixes9944.mjs').split(',').map(s => s.trim()).filter(Boolean));
const SUITE_MS = /(\d+)\s*(?:passed|\/\d+|ok)|(\d+)\s*fail/i;
const TIMINGS = path.join(HERE, '.timings.json');
const TIMINGS_KEEP = 20;
const TRACER = pathToFileURL(path.join(HERE, 'lib', 'trace.mjs')).href;
const SLOW_MIN_RUNS = 3;
const SLOW_FACTOR = 2;

/* ── pre-pass: ES5 gate, spawned from scripts/check.mjs (plan 5b) ── */

/* Runs scripts/check.mjs once (acorn ES5 parse over git-tracked js/).
   Prints its failures verbatim as the pre-pass and exits 1 (local CI
   parity: same gate in the pre-commit hook and in deploy.yml). The
   badges.mjs grep line is printed by the caller with the parsed count. */
function runCheckGate() {
  const res = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check.mjs')], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (res.error) {
    console.log('ES5 GATE FAILED');
    console.log('  ' + res.error.message);
    process.exit(1);
  }
  if (res.status !== 0) {
    console.log('ES5 GATE FAILED');
    for (const l of ((res.stdout || '') + (res.stderr || '')).split(/\r?\n/)) {
      if (l.trim()) console.log('  ' + l);
    }
    process.exit(1);
  }
  const m = /check: (\d+) files?/.exec((res.stdout || ''));
  return m ? m[1] : '?';
}

/* ── timing history ───────────────────────────────────────────── */

function loadTimings() {
  try {
    const v = JSON.parse(readSrc(TIMINGS, 'utf8'));
    return Array.isArray(v) ? v.filter(e => e && typeof e === 'object') : [];
  } catch {
    return [];
  }
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/* A suite is slow when it takes more than SLOW_FACTOR x its median over
   at least SLOW_MIN_RUNS earlier runs. Warns only. */
function slowWarnings(history, current) {
  const out = [];
  for (const [suite, secs] of Object.entries(current)) {
    const prior = history.map(run => run[suite]).filter(v => typeof v === 'number');
    if (prior.length < SLOW_MIN_RUNS) continue;
    const m = median(prior);
    if (secs > SLOW_FACTOR * m) out.push(`WARN slow: ${suite} ${secs.toFixed(1)}s (median ${m.toFixed(1)}s)`);
  }
  return out;
}

function saveTimings(runs) {
  try {
    fs.writeFileSync(TIMINGS, JSON.stringify(runs.slice(-TIMINGS_KEEP), null, 1) + '\n');
  } catch (e) {
    console.log(`WARN could not write ${path.basename(TIMINGS)}: ${e.message}`);
  }
}

/* ── suites ───────────────────────────────────────────────────── */

/* Resolves with the suite's exit status and buffered output. Never rejects. */
function runSuite(f, workerId) {
  return new Promise(resolve => {
    const t0 = Date.now();
    /* per-worker fixture home: writers cannot collide across the 16 lanes */
    const fx = path.join(os.tmpdir(), 'neu-gate-' + process.pid + '-' + workerId);
    fs.mkdirSync(fx, { recursive: true });
    fs.cpSync(path.join(HERE, 'fixtures'), path.join(fx, 'fixtures'), { recursive: true, force: true });
    const trace = path.join(fx, 'trace.txt');
    const child = spawn(process.execPath, [path.join(HERE, f)], {
      cwd: ROOT,
      env: { ...process.env, NEU_FIXTURE_DIR: fx, NEU_TRACE: trace, NEU_ROOT: ROOT,
        NODE_OPTIONS: ((process.env.NODE_OPTIONS || '') + ' --import=' + TRACER).trim(),
        NODE_COMPILE_CACHE: process.env.NODE_COMPILE_CACHE || path.join(os.tmpdir(), 'neu-ccache') },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    kids.add(child);
    let stdout = '', stderr = '';
    let timedOut = false, settled = false;
    let timer = null, grace = null;
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    const finish = (status, error) => {
      if (settled) return;
      settled = true;
      kids.delete(child);
      clearTimeout(timer);
      clearTimeout(grace);
      let deps = [];
      try { deps = [...new Set(fs.readFileSync(trace, 'utf8').split('\n').filter(Boolean))].sort(); } catch {}
      fs.rmSync(fx, { recursive: true, force: true });
      if (error) stderr += `spawn error: ${error.message}\n`;
      resolve({
        f,
        secs: ((Date.now() - t0) / 1000).toFixed(1),
        timedOut,
        status,
        deps,
        out: stdout + stderr,
      });
    };
    timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
      /* a grandchild can hold the pipes open, so stop waiting after a grace period */
      grace = setTimeout(() => finish(null), 2000);
    }, timeoutFor(f));
    child.on('error', err => finish(null, err));
    child.on('close', code => finish(code));
  });
}

const failCount = out => [...out.matchAll(/(?:^|\s)(\d+)\s*(?:failed|fail\b)/ig)].reduce((m, x) => m + +x[1], 0);

/* PASSes are saved to the cache in batches as they land, so a gate cut off
   mid-run (tool timeout, Ctrl-C) resumes with only the remainder. */
let pendRes = {}, pendKeys = {}, nPend = 0;
function persist() {
  if (!nPend) return;
  try { record(pendRes, pendKeys); } catch (e) { console.log('WARN cache write: ' + e.message); }
  pendRes = {}; pendKeys = {}; nPend = 0;
}
const stored = new Set();
function gateRecord(r) {
  if (!G || stored.has(r.f)) return;
  const moved = G.stable(r.f, r.deps, GATE_START);
  if (moved) { console.log(`WARN ${r.f}: input ${moved} changed during the run; result not cached`); try { G.noteDeps(r.f, r.deps); } catch {} return; }
  try { G.record(r.f, r.deps, { secs: +r.secs }); stored.add(r.f); } catch (e) { console.log('WARN store write: ' + e.message); }
}
function landed(r) {
  if (r.timedOut || r.status !== 0 || failCount(r.out)) return;
  gateRecord(r);
  pendRes[r.f] = { ok: true, deps: r.deps };
  pendKeys[r.f] = keyFor(r.f, { deps: r.deps });
  if (++nPend >= 20) persist();
}
const kids = new Set();
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => {
  persist();
  for (const c of kids) c.kill('SIGKILL');
  process.exit(1);
});

/* Prints one table row (plus failing lines). Returns true on pass. */
function report(r) {
  const f = r.f;
  if (r.timedOut) {
    console.log(`${f.padEnd(16)}  ${r.secs}s >${(timeoutFor(f)) / 1000}s  TIMEOUT (killed)`);
    return false;
  }
  const out = r.out;
  /* Suites print their own totals in five different shapes. Trust the
     suite's own summary: use the last line that contains a number. */
  let summary = null;
  for (const line of out.split(/\r?\n/)) {
    const t = line.trim();
    if (t && /\d/.test(t) && !/^ok\b/i.test(t) && !/^\s*─/.test(t)) summary = t;
  }
  const bad = failCount(out);

  const ok = r.status === 0 && bad === 0;
  console.log(`${f.padEnd(16)}  ${r.secs}s  ${ok ? 'PASS' : 'FAIL'}${summary ? '  ' + summary : ''}`);
  if (!ok) {
    for (const line of out.split(/\r?\n/)) if (/FAIL|not ok|Error/i.test(line)) console.log('    ' + line.trim());
  }
  return ok;
}

/* ── main ─────────────────────────────────────────────────────── */

if (!process.env.NEU_SKIP_CHECK) {
  const gateCount = runCheckGate();
  console.log(`gate: ${gateCount} js files checked, no ES5 or duplicate hits`);
}

const argv = process.argv.slice(2);
const ALL = argv.includes('--all');
const names = argv.filter(a => !a.startsWith('--'));
let files = fs.readdirSync(HERE)
  .filter(f => /^fixes\d+\.mjs$|^playthrough\.mjs$/.test(f))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
if (names.length) files = files.filter(f => names.some(n => f === n || f === n + '.mjs'));
/* gate.mjs --changed passes an explicit suite list (content-hash selected). */
if (process.env.NEU_SUITES) {
  const want = new Set(process.env.NEU_SUITES.split(',').map(s => s.trim()).filter(Boolean));
  files = files.filter(f => want.has(f));
}

/* --proof (pre-push): every suite, push-only included, runs only if the store has no PASS for its current inputs. */
const PROOF = argv.includes('--proof');
let fresh = 0;
if (!ALL && !names.length && !process.env.NEU_SUITES) {
  const cache = G ? null : loadCache();
  const stale = files.filter(f => !(G ? G.lookup(f).hit : isFresh(f, cache)));
  fresh = files.length - stale.length;
  files = PROOF ? stale : stale.filter(f => !PUSH_ONLY.has(f));
  if (files.length < stale.length) console.log(`deferred to pre-push: ${stale.filter(f => PUSH_ONLY.has(f)).join(' ')}`);
}

const history = loadTimings();
/* Longest first: unknown (new) suites count as 30 s so they start early. */
const est = f => { const v = history.map(r => r[f]).filter(x => typeof x === 'number'); return v.length ? median(v) : 30; };
const rows = new Array(files.length);
const results = {};
let printed = 0, failed = 0;
const flush = () => {
  while (printed < files.length && rows[printed]) {
    const r = rows[printed++];
    results[r.f] = { ok: report(r), status: r.status, secs: +r.secs };
    if (!results[r.f].ok) failed++;
  }
};
const ids = files.map((_, i) => i);
const serial = ids.filter(i => SERIAL.has(files[i]));
const parallel = ids.filter(i => !SERIAL.has(files[i])).sort((a, b) => est(files[b]) - est(files[a]));
let p = 0;
const parallelLane = async () => {
  while (p < parallel.length) {
    const i = parallel[p++];
    rows[i] = await runSuite(files[i], i);
    landed(rows[i]);
    flush();
  }
};
const serialLane = async () => {
  for (const i of serial) {
    rows[i] = await runSuite(files[i], i);
    landed(rows[i]);
    flush();
  }
};

console.log('suite             time    result');
console.log('─'.repeat(46));
await Promise.all(Array.from({ length: Math.min(JOBS, parallel.length) }, parallelLane));
await serialLane();
flush();
/* One quiet retry for a failing suite (not a timeout): load-sensitive suites
   flake beside 16 busy workers. Pass on retry = FLAKY, gate stays green.
   More than 3 failures is a real break: no serial retries (they cost minutes). */
for (const r of failed <= 3 ? rows : []) {
  if (!r || r.timedOut || results[r.f].ok) continue;
  const again = await runSuite(r.f, rows.length);
  process.stdout.write('retry ');
  if (report(again)) {
    console.log(`FLAKY ${r.f}: failed under load, passed alone`);
    results[r.f].ok = true;
    r.deps = again.deps;
    gateRecord(again);
    failed--;
  }
}
console.log('─'.repeat(46));

const current = {};
for (const r of rows) if (!r.timedOut) current[r.f] = +r.secs;
if (files.length) {
  for (const w of slowWarnings(history, current)) console.log(w);
  if (Object.keys(current).length) saveTimings([...history, current]);
}
/* Refresh the cache: PASS stores the key over what the suite actually read.
   shortcut: keys hash files after the run, so an edit made mid-run is cached
   as passed; the pre-push --all run catches it. */
const keys = {};
for (const r of rows) {
  if (!r) continue;
  if (results[r.f]) results[r.f].deps = r.deps;
  if (results[r.f] && results[r.f].ok) keys[r.f] = keyFor(r.f, { deps: r.deps });
  else keys[r.f] = 'fail';
}
if (files.length) record(results, keys);
const cachedNote = fresh ? ` (${fresh} unchanged, skipped)` : '';
console.log(failed === 0 ? `ALL ${files.length} SUITES PASS${cachedNote}` : `${failed}/${files.length} SUITES FAILED${cachedNote}`);
if (G) { try { G.flushMemo(); G.logGate({ kind: PROOF ? 'run-proof' : ALL ? 'run-all' : 'run-stale', wall: +(Number(process.hrtime.bigint() - GATE_T0) / 1e9).toFixed(2), ran: files.length, hits: fresh, failed, store: 'v1' }); } catch {} }
if (process.env.NEU_RESULTS_FILE) {
  try { fs.writeFileSync(process.env.NEU_RESULTS_FILE, JSON.stringify(results)); } catch {}
}
process.exit(failed === 0 ? 0 : 1);
