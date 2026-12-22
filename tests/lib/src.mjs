/* Read a js/ source for a test. A TypeScript source (.ts, or a .js path that
   only exists as its .ts sibling after the rename) is read as its
   type-stripped JavaScript, so the tests keep matching the runtime text.
   Same return type as fs.readFileSync. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import crypto from 'node:crypto';
import os from 'node:os';

/* Stripping is ~20% of a page-boot suite's CPU and every suite strips the
   same files, so the output is cached on disk by source content hash. */
const STRIP_DIR = path.join(os.homedir(), '.cache', 'neu-gate', 'strip-' + process.version);
function strip(src) {
  const out = path.join(STRIP_DIR, crypto.createHash('sha1').update(src).digest('hex') + '.js');
  try { const c = fs.readFileSync(out, 'utf8'); if (c.length === src.length) return c; } catch {} // stripping keeps the length; a power-off can leave the file empty
  const js = stripTypeScriptTypes(src);
  try {
    fs.mkdirSync(STRIP_DIR, { recursive: true });
    const tmp = out + '.' + process.pid;
    fs.writeFileSync(tmp, js);
    fs.renameSync(tmp, out);
  } catch {}
  return js;
}

const tsSibling = (file) => (file.endsWith('.js') && !fs.existsSync(file) && fs.existsSync(file.slice(0, -3) + '.ts') ? file.slice(0, -3) + '.ts' : file);
export function srcExists(p) {
  const file = p instanceof URL ? fileURLToPath(p) : String(p);
  return fs.existsSync(tsSibling(file));
}
export function srcPath(p) {
  const file = p instanceof URL ? fileURLToPath(p) : String(p);
  return tsSibling(file);
}
export function srcStat(p) {
  const file = p instanceof URL ? fileURLToPath(p) : String(p);
  return fs.statSync(tsSibling(file));
}

export function listSrc(dir) {
  return fs.readdirSync(dir, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith('.js') || (name.endsWith('.ts') && !name.endsWith('.d.ts') && !fs.existsSync(path.join(dir, name.slice(0, -3) + '.js'))))
    .map((name) => name.endsWith('.ts') ? name.slice(0, -3) + '.js' : name)
    .sort();
}

export function readSrc(p, enc) {
  const file = p instanceof URL ? fileURLToPath(p) : String(p);
  const tsFile = file.endsWith('.ts') ? file
    : file.endsWith('.js') && !fs.existsSync(file) && fs.existsSync(file.slice(0, -3) + '.ts') ? file.slice(0, -3) + '.ts'
    : null;
  if (tsFile) {
    const js = strip(fs.readFileSync(tsFile, 'utf8'));
    return enc ? js : Buffer.from(js, 'utf8');
  }
  return fs.readFileSync(p, enc);
}
