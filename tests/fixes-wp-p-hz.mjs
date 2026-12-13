/* fixes-wp-p-hz.mjs — WP-P row 37: frame-time matrix at 60/120/144/240 Hz (SYNTHETIC).
   Run: timeout 5 node tests/fixes-wp-p-hz.mjs
   Feeds perfect rAF timestamps (0.1 ms coarsened, like the browser) into NEU.perf.paced and
   NEU.perf._push, then reads stats(). This proves the meter and pace cap behave as specified at
   each rate. It is NOT a real-panel result: the matrix says so in hz-matrix.json.
   Not measured here: the <=8 ms figure (no source constant defines it; perf.js judges frame time
   against TARGET 16.7 ms), and any real vsync. Those live in scripts/v3/out/wp-p/PERF-BLOCKED.md. */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c, why) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + (why ? ' (' + why + ')' : ''))); };
const read = f => readSrc(path.join(ROOT, f), 'utf8');
const STEP = 1 / 60, SECONDS = 3, HZS = [60, 120, 144, 240];
const matrix = { label: 'SYNTHETIC rAF feed in jsdom. Not a real-panel measurement.', seconds: SECONDS, rows: {} };

for (const hz of HZS) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
  dom.window.eval(read('js/core/perf.js'));
  const P = dom.window.NEU.perf;
  const period = 1000 / hz, frames = Math.round(SECONDS * hz);
  let draws = 0, acc = 0, steps = 0, last = 0, lastTs = -1;
  for (let k = 0; k < frames; k++) {
    const ts = Math.round(k * period * 10) / 10;          /* rAF stamps, 0.1 ms coarsened */
    if (k) P._push(ts - last);
    last = ts;
    if (P.paced(ts)) draws++;
    acc += (k ? (ts - lastTs) : 0) / 1000; lastTs = ts;
    while (acc >= STEP) { acc -= STEP; steps++; }
  }
  const s = P.stats();
  const row = { hz, frames, draws, simSteps: steps, p50: +s.p50.toFixed(3), p95: +s.p95.toFixed(3),
                p99: +s.p99.toFixed(3), worst: +s.worst.toFixed(3), fpsMean: +s.fps.toFixed(2), verdict: s.verdict,
                line: P.line() };
  matrix.rows[hz] = row;
  ok(hz + ' Hz: every rAF frame draws (pace cap does not throttle)', draws === frames, draws + '/' + frames);
  ok(hz + ' Hz: sim steps track 60 Hz, not the render rate', Math.abs(steps - (frames - 1) * 60 / hz) <= 1, 'steps ' + steps);
  ok(hz + ' Hz: p50 and p99 sit on the frame period', Math.abs(s.p50 - period) < 0.2 && Math.abs(s.p99 - period) < 0.2,
     'p50 ' + s.p50 + ' p99 ' + s.p99 + ' period ' + period.toFixed(2));
  ok(hz + ' Hz: order p50 <= p95 <= p99 <= worst', s.p50 <= s.p95 && s.p95 <= s.p99 && s.p99 <= s.worst);
  ok(hz + ' Hz: verdict ok against the 16.7 ms target', s.verdict === 'ok', s.verdict);
  ok(hz + ' Hz: line() reports p95', / p95 [0-9.]+ms /.test(row.line), row.line);
}


/* Debugger emit points (juice+perf): stub NEU.debugger.log capture. */
{
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const W = dom.window;
  W.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  W.eval(read('js/core/juice.js'));
  W.eval(read('js/core/perf.js'));
  const J = W.NEU.juice, P = W.NEU.perf;
  let threw = false;
  try { J.setDegrade(1); J.setDegrade(0); J.setParticleCap(160); J.setParticleCap(500); J.hit('huge'); P.paced(1); } catch (e) { threw = true; }
  ok('debugger absent: emits are guarded no-ops', !threw);
  const logs = [];
  W.NEU.debugger = { log: (k, m) => logs.push(k + ':' + m) };
  const has = re => logs.some(s => re.test(s));
  J._reset(); J.setDegrade(0); J.setParticleCap(500); logs.length = 0;
  J.setParticleCap(160);
  ok('perf-cap: particleCap change logged once', has(/^perf-cap:.*particleCap.*-> 160/), logs.join('|'));
  J.setParticleCap(160);
  ok('perf-cap: same value does not re-log', logs.filter(s => s.indexOf('perf-cap:') === 0).length === 1, logs.join('|'));
  J.setDegrade(1);
  ok('perf-degrade: degrade 0 -> 1 logged', has(/^perf-degrade:.*degrade 0 -> 1/), logs.join('|'));
  J.hit('huge');
  ok('juice-freeze: >100ms hit-stop logged with magnitude', has(/^juice-freeze:.*freeze 160\.0ms/), logs.join('|'));
  logs.length = 0;
  J.burst(0, 0, 500, '#fff', 100, 'impact'); J.burst(0, 0, 500, '#fff', 100, 'impact'); J.burst(0, 0, 500, '#fff', 100, 'impact');
  ok('juice-particle-cap: cap hit logged, throttled to 1/10s', logs.filter(s => s.indexOf('juice-particle-cap:') === 0).length === 1 && has(/family=impact/), logs.join('|'));
  logs.length = 0; J._reset();
  for (let i = 0; i < 9; i++) J.boom(0, 0, 'large');
  ok('juice-boom: slot exhaustion count summary', has(/^juice-boom:.*boom slot exhaustion.*total=1/), logs.join('|'));
  logs.length = 0;
  P._adaptOn(true); P._pacedReset();
  for (let i = 0; i < 60; i++) P._push(16.7);
  P.paced(1000); P.paced(1016.7);
  ok('perf-pace: PACE cadence mode logged once', logs.filter(s => /^perf-pace:.*PACE cadence mode=/.test(s)).length === 1, logs.join('|'));
  P.paced(1150);
  ok('perf-hitch: >100ms frame logged with magnitude', has(/^perf-hitch:.*hitch 133\.3ms/), logs.join('|'));
  P.paced(11150);
  ok('perf-rollup: 10s p95 rollup from perf stats', has(/^perf-rollup:.*p95 16\.7ms/), logs.join('|'));
  logs.length = 0; J.setDegrade(0); P._adaptOn(true); P._pacedReset();
  let now = 0;
  for (let i = 0; i < 50; i++) { now += 30; P.paced(now); }
  ok('perf degrade via adapt: slow frames raise level and log', logs.filter(s => /^perf-degrade:.*degrade 0 -> 1/.test(s)).length === 1, logs.join('|'));
  ok('perf degrade via adapt: NEU.perf.adaptLevel === 1', P.adaptLevel === 1, String(P.adaptLevel));
}


const dir = path.join(ROOT, 'scripts', 'v3', 'out', 'wp-p');
fs.mkdirSync(dir, { recursive: true });
matrix.le8ms = { measured: false, why: 'no source constant defines <=8ms; perf.js TARGET is 16.7 ms (perf.js:46). Only work-time targets exist (AUDIT-PLANS-DESIGN.md:354, AUDIT-REPORTS.md:362).' };
fs.writeFileSync(path.join(dir, 'hz-matrix.json'), JSON.stringify(matrix, null, 2) + '\n');
console.log('\n' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
