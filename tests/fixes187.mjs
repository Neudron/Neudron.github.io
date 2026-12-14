/* fixes187.mjs: Phase 0 batch (W1 W3 W4 W5A W6 W7-revert) settled.
   Run: node tests/fixes187.mjs */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n)); };
const r = (...ps) => ps.map(p => readSrc(path.join(ROOT, p), 'utf8')).join('\n');
const S = r('css/style.css'), G = r('css/game.css'), RH = r('js/act4/rhythm-art.js', 'js/act4/rhythm.js'), K = r('js/core/engine-kinds.js');
ok('W1 inside chip is no longer display:none', !/#insideChip\s*\{[^}]*display:\s*none/.test(G));
ok('W7 reverted: quiz stage keeps the 3ef697f fit-on-screen width', /\.quiz__stage \{[^}]*calc\(\(100vh - 260px\) \* 1\.7778\)/.test(S));
ok('W7 reverted: no broken merged line', !/\.png\); \}i\[data-s/.test(S));
ok('W4 bottom hints hidden by default', /\.bh__keys \{[^}]*display: none/.test(S));
ok('W6 takeAxe matches the cityprop, not a sheet', /e\.t === 'cityprop' && e\.v === 'axe'/.test(RH));
ok('W5A win() does not open the shop itself', !/function win\(\)[\s\S]{0,400}handover\(/.test(RH));
ok('W3 mushPose needs the tripping flag', /tripping/.test(K.slice(K.indexOf('mushPose'), K.indexOf('mushPose') + 600)));
console.log(fail ? fail + ' FAILED (' + pass + ' passed)' : 'ALL PASS (' + pass + ')');
process.exit(fail ? 1 : 0);
