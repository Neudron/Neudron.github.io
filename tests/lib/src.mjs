/* Read a js/ source for a test. A TypeScript source (.ts, or a .js path that
   only exists as its .ts sibling after the rename) is read as its
   type-stripped JavaScript, so the tests keep matching the runtime text.
   Same return type as fs.readFileSync. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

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

export function readSrc(p, enc) {
  const file = p instanceof URL ? fileURLToPath(p) : String(p);
  const tsFile = file.endsWith('.ts') ? file
    : file.endsWith('.js') && !fs.existsSync(file) && fs.existsSync(file.slice(0, -3) + '.ts') ? file.slice(0, -3) + '.ts'
    : null;
  if (tsFile) {
    const js = stripTypeScriptTypes(fs.readFileSync(tsFile, 'utf8'));
    return enc ? js : Buffer.from(js, 'utf8');
  }
  return fs.readFileSync(p, enc);
}
