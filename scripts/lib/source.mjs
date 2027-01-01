/* readSource(abs): text of a listed js/ source for build, dev and check.
   `x.js` missing + `x.ts` present (renamed file) → the .ts with types stripped.
   Lets index.html and the build lists keep `.js` names through a TS rename. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';
import { threadId } from 'node:worker_threads';

/* Share the content-addressed strip cache with tests/lib/src.mjs so check,
   build, verify and suites strip each unchanged .ts file once per Node version. */
const STRIP_DIR = path.join(process.env.NEU_GATE_DIR || path.join(os.homedir(), '.cache', 'neu-gate'), 'strip-' + process.version);
let stripDirReady = false;
function stripCached(src) {
  const out = path.join(STRIP_DIR, crypto.createHash('sha1').update(src).digest('hex') + '.js');
  try { const c = fs.readFileSync(out, 'utf8'); if (c.length === src.length) return c; } catch {}
  const js = stripTypeScriptTypes(src);
  try {
    if (!stripDirReady) { fs.mkdirSync(STRIP_DIR, { recursive: true }); stripDirReady = true; }
    const tmp = out + '.' + process.pid + '.' + threadId;
    fs.writeFileSync(tmp, js);
    fs.renameSync(tmp, out);
  } catch {}
  return js;
}

export function tsTwin(abs) {
  if (abs.endsWith('.ts')) return abs;
  const ts = abs.replace(/\.js$/, '.ts');
  return abs.endsWith('.js') && !fs.existsSync(abs) && fs.existsSync(ts) ? ts : null;
}

export function readSource(abs) {
  const ts = tsTwin(abs);
  return ts ? stripCached(fs.readFileSync(ts, 'utf8')) : fs.readFileSync(abs, 'utf8');
}

export function listSources(dir) {
  return fs.readdirSync(dir, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith('.js') || (name.endsWith('.ts') && !name.endsWith('.d.ts') && !fs.existsSync(path.join(dir, name.slice(0, -3) + '.js'))))
    .map((name) => name.endsWith('.ts') ? name.slice(0, -3) + '.js' : name)
    .sort();
}
