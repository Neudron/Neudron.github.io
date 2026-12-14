/* fixes116.mjs — Phase 2 slice 5a: rhythm scene migrated to NEU.kernel. */
import { readSrc, srcExists, srcStat, srcPath } from './lib/src.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = readSrc(path.join(ROOT, 'js/act4/rhythm-art.js'), 'utf8') + readSrc(path.join(ROOT, 'js/act4/rhythm.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n)); };
console.log('rhythm -> kernel migration');
ok('registers with NEU.kernel', /NEU\.kernel\)\s*NEU\.kernel\.register\(\s*['"]rhythm['"]/.test(src) || /NEU\.kernel\s+NEU\.kernel\.register\(\s*['"]rhythm['"]/.test(src));
ok('step self-schedules only without kernel', /if\s*\(!NEU\.kernel\)\s*requestAnimationFrame\(step\)/.test(src));
ok('open pushes to kernel stack', /NEU\.kernel\)\s*NEU\.kernel\.push\(\s*['"]rhythm['"]/.test(src) || /NEU\.kernel\s+NEU\.kernel\.push\(\s*['"]rhythm['"]/.test(src));
ok('close pops kernel stack', /NEU\.kernel\s*&&\s*NEU\.kernel\.current\(\)\s*===\s*['"]rhythm['"]/.test(src) && /NEU\.kernel\.pop\(\)/.test(src));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);