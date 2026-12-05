#!/usr/bin/env node
/* tests-readsrc.mjs <testsDir> — rerunnable, idempotent test codemod (P0-3/T0).
 *
 *   1. writes <testsDir>/lib/src.mjs: readSrc(p, enc). A .js path that is
 *      missing but has a .ts sibling (renamed file) returns that .ts with
 *      types stripped; everything else is plain fs.readFileSync.
 *      srcExists(p) / srcStat(p) / srcPath(p): existsSync / statSync / the path
 *      itself, but a missing .js with a .ts sibling resolves to that .ts.
 *   2. in every other *.mjs under <testsDir> that calls readFileSync,
 *      existsSync or statSync, rewrites them to readSrc( / srcExists( /
 *      srcStat( and adds `import { readSrc, srcExists, srcStat } from
 *      '<rel>/lib/src.mjs';`. Each is a superset of the fs call, so non-js
 *      paths behave the same.
 *   3. tests/affected.mjs blobHashes: git hash-object of a renamed x.js hashes
 *      its x.ts sibling (one exact-text patch, skipped once applied).
 *   4. listSrc(dir) returns logical .js names for .js files and .ts twins.
 *
 * Second run changes nothing. Run on the worktree's gitignored tests/ copy.
 */
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(dir)) { console.error('usage: tests-readsrc.mjs <testsDir>'); process.exit(2); }

const SRC = `/* Read a js/ source for a test. A TypeScript source (.ts, or a .js path that
   only exists as its .ts sibling after the rename) is read as its
   type-stripped JavaScript, so the tests keep matching the runtime text.
   Same return type as fs.readFileSync. */
import fs from 'node:fs';
import path from 'node:path';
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
    const js = stripTypeScriptTypes(fs.readFileSync(tsFile, 'utf8'));
    return enc ? js : Buffer.from(js, 'utf8');
  }
  return fs.readFileSync(p, enc);
}
`;
const libFile = path.join(dir, 'lib', 'src.mjs');
fs.mkdirSync(path.dirname(libFile), { recursive: true });
if (!fs.existsSync(libFile) || fs.readFileSync(libFile, 'utf8') !== SRC) fs.writeFileSync(libFile, SRC);

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  if (e.name === 'node_modules') return [];
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : e.name.endsWith('.mjs') ? [p] : [];
});

const CALL = /(?<![\w$])(?:[\w$]+\.)?readFileSync\(|\(await import\('node:fs'\)\)\.readFileSync\(/g;
const EXISTS = /(?<![\w$])(?:[\w$]+\.)?existsSync\(/g;
const STAT = /(?<![\w$])(?:[\w$]+\.)?statSync\(/g;
const IMPORT = /^import \{[^}]*\} from '[^']*src\.mjs';\n/m;
let changed = 0;
for (const file of walk(dir)) {
  if (file === libFile) continue;
  const src = fs.readFileSync(file, 'utf8');
  if (!/(?:readFileSync|existsSync|statSync|readFile|readdirSync\(path\.join\(ROOT, 'js')/.test(src)) continue;
  let out = src.replace(CALL, 'readSrc(').replace(EXISTS, 'srcExists(').replace(STAT, 'srcStat(');
  out = out.replaceAll(`  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(data);
  });`,
    `  try { const data = readSrc(file); res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(data); }
  catch { res.writeHead(404); res.end(); }`)
    .replaceAll('fs.readFile(f,', 'fs.readFile(srcPath(f),');
  out = out
    .replaceAll("fs.readdirSync(path.join(ROOT, 'js', 'act4')).filter(f => /^rooms-.*\\.js$/.test(f))",
      "listSrc(path.join(ROOT, 'js', 'act4')).filter(f => /^rooms-.*\\.js$/.test(f))")
    .replaceAll("fs.readdirSync(path.join(ROOT, 'js', 'act4')).filter(f => f.endsWith('.js'))",
      "listSrc(path.join(ROOT, 'js', 'act4')).filter(f => f.endsWith('.js'))")
    .replaceAll("const js = fs.readdirSync(path.join(ROOT, 'js'), { recursive: true }).filter(f => f.endsWith('.js')).map(f => read('js/' + f)).join('\\n');",
      "const js = listSrc(path.join(ROOT, 'js')).map(f => read('js/' + f)).join('\\n');")
    .replaceAll("const roomFiles = fs.readdirSync(path.join(ROOT, 'js', 'act4')).filter(f => /^rooms-.*\\.js$/.test(f));",
      "const roomFiles = listSrc(path.join(ROOT, 'js', 'act4')).filter(f => /^rooms-.*\\.js$/.test(f));");
  out = out
    .replace("const jsFiles = walk(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).sort();",
      "const jsFiles = listSrc(path.join(ROOT, 'js')).map(f => path.join(ROOT, 'js', f)).sort();")
    .replace(/  const all = \[\];\n  \(function walk\(dir\) \{[\s\S]*?\n  \}\)\(path\.join\(ROOT, 'js'\)\);/,
      "  const all = listSrc(path.join(ROOT, 'js')).map(f => 'js/' + f);")
    .replace(/const core = fs\.readdirSync\(path\.join\(ROOT, 'js\/core'\)\)\.filter\(f => f\.endsWith\('\.js'\)\)\s*\.map\(f => 'js\/core\/' \+ f\);/,
      "const core = listSrc(path.join(ROOT, 'js/core')).map(f => 'js/core/' + f);")
    .replace(/const ALL_JS = [\s\S]*?;(?=\n\n\/\* `NEU\.sheetSources)/,
      "const ALL_JS = listSrc(path.join(ROOT, 'js')).map(f => ({ f, s: read(f) }));")
    .replace(/const jsFiles = \[\];\n\(function walk\(dir, rel\) \{[\s\S]*?\n\}\)\(path\.join\(ROOT, 'js'\), ''\);\njsFiles\.sort\(\);/,
      "const jsFiles = listSrc(path.join(ROOT, 'js'));")
    .replace(/function walk\(dir, out\) \{\n  for \(const e of fs\.readdirSync\(dir, \{ withFileTypes: true \}\)\) \{\n    const p = path\.join\(dir, e\.name\);\n    if \(e\.isDirectory\(\)\) walk\(p, out\);\n    else if \(e\.name\.endsWith\('\.js'\)\) out\.push\(p\);\n  \}\n  return out;\n\}\n/,
      '')
    .replace("const js = walk(path.join(ROOT, 'js'), []);",
      "const js = listSrc(path.join(ROOT, 'js')).map(f => path.join(ROOT, 'js', f));")
    .replace(/const walk = \(d, o = \[\]\) => \{[^\n]*\};\nconst setters = walk\(path\.join\(ROOT, 'js'\)\)([^\n]*);/,
      "const setters = listSrc(path.join(ROOT, 'js')).map(f => path.join(ROOT, 'js', f))$1;")
    .replace(/const walk = \(d, o = \[\]\) => \{[^\n]*\};\nconst hits = walk\(path\.join\(ROOT, 'js'\)\)([^\n]*);/,
      "const hits = listSrc(path.join(ROOT, 'js')).map(f => path.join(ROOT, 'js', f))$1;");
  let rel = path.relative(path.dirname(file), libFile).split(path.sep).join('/');
  if (!rel.startsWith('.')) rel = './' + rel;
  const names = out.includes('listSrc(') ? 'readSrc, srcExists, srcStat, srcPath, listSrc' : 'readSrc, srcExists, srcStat, srcPath';
  const line = `import { ${names} } from '${rel}';\n`;
  if (IMPORT.test(out)) {
    out = out.replace(IMPORT, line);
  } else if (out.startsWith('#!')) {
    const nl = out.indexOf('\n') + 1;
    out = out.slice(0, nl) + line + out.slice(nl);
  } else {
    const m = out.match(/^import\b/m);
    out = m ? out.slice(0, m.index) + line + out.slice(m.index) : line + out;
  }
  if (out !== src) { fs.writeFileSync(file, out); changed++; }
}
const AFF = path.join(dir, 'affected.mjs');
if (fs.existsSync(AFF)) {
  const a = fs.readFileSync(AFF, 'utf8');
  const from = "['hash-object', '--', ...files]";
  const to = "['hash-object', '--', ...files.map((f) => path.relative(ROOT, srcPath(path.join(ROOT, f))))]";
  if (a.includes(from)) { fs.writeFileSync(AFF, a.replace(from, to)); changed++; }
}
console.log(`tests-readsrc: ${changed} file(s) rewritten under ${dir}`);
