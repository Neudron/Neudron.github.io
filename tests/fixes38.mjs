/* fixes38.mjs — the pace cap: renders stop outrunning the logic they draw.
   Run: node tests/fixes38.mjs

   The engine's logic is a fixed 60 Hz step, and every scene's sim moves
   on a dt. On a 240 Hz panel an uncapped draw() used to run four times
   between two logic steps — four full redraws of the same state — and
   the per-vsync budget there (4.16 ms) is smaller than one arena draw
   (~9 ms), so the browser missed vsyncs at random: the stutter, and a
   pegged core. The cap lives once in perf.js (`paced`) and every rAF
   loop — the engine's and each boss/minigame's — takes it.

   60 Hz panels are untouched: their rAF spacing (16.6 ms) already
   clears the cap, so paced() is always true there and nothing below
   changes behaviour on them.                                   */

import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n))
                         : (fail++, console.log('  FAIL ' + n)); };
const read = (...fs) => fs.map(f => readSrc(path.join(ROOT, f), 'utf8')).join('\n');

/* ── perf.js: paced() gates on ~8.33 ms ─────────────────────────── */
const dom = new JSDOM('<!doctype html><html><body></body></html>',
                      { runScripts: 'outside-only', pretendToBeVisual: true });
dom.window.eval(read('js/core/perf.js'));
const P = dom.window.NEU.perf;

ok('perf.js exposes paced/PACE with no hard 120 Hz cap',
   typeof P.paced === 'function' &&
   P.PACE === 0 &&                            /* no artificial 120 Hz cap */
   P.paced(1000) === true &&
   P.paced(1016.67) === true);               /* 16.6 ms apart: no gate on a 60 Hz panel */

P._pacedReset();
const t1 = P.paced(1000), t2 = P.paced(1004.16), t3 = P.paced(1008.34), t4 = P.paced(1012.48);
ok('paced() no longer throttles a 240 Hz rAF feed',
   t1 === true && t2 === true && t3 === true && t4 === true);

const E = read('js/core/engine.js');
ok('engine.js draws behind the cap',
   /if \(!NEU\.perf \|\| NEU\.perf\.paced\(now\)\) \{? ?draw\(now\);/.test(E));

const SC = read('js/act4/boss-scal.js');
ok('boss-scal.js: stepFn and deathStep take the cap',
   /if \(held\) return;[\s\S]{0,400}?if \(NEU\.perf && !NEU\.perf\.paced\(now\)\) return;/.test(SC) &&
   /function deathStep\(now\) \{\s*\n\s*var ms = now - dying;\s*\n\s*if \(!NEU\.perf \|\| NEU\.perf\.paced\(now\)\) \{/.test(SC));

const PT = read('js/act4/boss-polt.js');
ok('boss-polt.js: stepFn and deathStep take the cap',
   /requestAnimationFrame\(stepFn\);[\s\S]{0,180}?if \(NEU\.perf && !NEU\.perf\.paced\(nowMs\)\) return;/.test(PT) &&
   /function deathStep\(nowMs\) \{[\s\S]{0,180}?if \(NEU\.perf && !NEU\.perf\.paced\(nowMs\)\) \{ requestAnimationFrame\(deathStep\); return; \}/.test(PT));

const RH = read('js/act4/rhythm-art.js', 'js/act4/rhythm.js');
ok('rhythm.js: its step takes the cap (Batch 5: param renamed ts)',
   /function step\(ts\) \{\s*\n\s*if \(!running\) return;\s*\n\s*(?:if \(!NEU\.kernel\) )?requestAnimationFrame\(step\);[\s\S]{0,160}?if \(NEU\.perf && !NEU\.perf\.paced\(ts\)\) return;/.test(RH));

const SU = read('js/act4/summon.js');
ok('summon.js: its frame takes the cap',
   /raf = requestAnimationFrame\(frame\);[\s\S]{0,160}?if \(NEU\.perf && !NEU\.perf\.paced\(now\)\) return;/.test(SU));

console.log('\n' + (fail ? 'FAILED ' : 'passed ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
