/* readSource(abs): text of a listed js/ source for build, dev and check.
   `x.js` missing + `x.ts` present (renamed file) → the .ts with types stripped.
   Lets index.html and the build lists keep `.js` names through a TS rename. */
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

export function tsTwin(abs) {
  if (abs.endsWith('.ts')) return abs;
  const ts = abs.replace(/\.js$/, '.ts');
  return abs.endsWith('.js') && !fs.existsSync(abs) && fs.existsSync(ts) ? ts : null;
}

export function readSource(abs) {
  const ts = tsTwin(abs);
  return ts ? stripTypeScriptTypes(fs.readFileSync(ts, 'utf8')) : fs.readFileSync(abs, 'utf8');
}

export function listSources(dir) {
  return fs.readdirSync(dir, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith('.js') || (name.endsWith('.ts') && !name.endsWith('.d.ts') && !fs.existsSync(path.join(dir, name.slice(0, -3) + '.js'))))
    .map((name) => name.endsWith('.ts') ? name.slice(0, -3) + '.js' : name)
    .sort();
}
