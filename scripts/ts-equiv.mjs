#!/usr/bin/env node
/* ts-equiv.mjs <file.ts> — prove a TypeScript rename changed no runtime text.
 *
 * Transforms the .ts with esbuild (loader ts) and the pre-rename .js from the
 * base commit (loader js) with the same options. Equal output = same code.
 * Exit 1 and print a unified diff when they differ.
 *
 *   node scripts/ts-equiv.mjs js/core/rand.ts
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'd8331e7'; // last commit with the .js sources
const OPTS = { format: 'esm', target: 'es2020' };

const tsRel = process.argv[2];
if (!tsRel || !tsRel.endsWith('.ts')) {
  console.error('usage: node scripts/ts-equiv.mjs <file.ts>');
  process.exit(2);
}
const jsRel = tsRel.slice(0, -3) + '.js';
const tsSrc = fs.readFileSync(path.join(ROOT, tsRel), 'utf8');
const jsSrc = execFileSync('git', ['show', `${BASE}:${jsRel}`], { cwd: ROOT, encoding: 'utf8' });

const a = (await transform(jsSrc, { ...OPTS, loader: 'js' })).code;
const b = (await transform(tsSrc, { ...OPTS, loader: 'ts' })).code;
if (a === b) {
  console.log(`ts-equiv: ${tsRel} == ${BASE}:${jsRel} (${a.length} bytes esbuild output)`);
  process.exit(0);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-equiv-'));
const fa = path.join(dir, 'js.out'), fb = path.join(dir, 'ts.out');
fs.writeFileSync(fa, a); fs.writeFileSync(fb, b);
const d = spawnSync('diff', ['-u', fa, fb], { encoding: 'utf8' });
console.error(`ts-equiv: DIFFERENT ${tsRel} vs ${BASE}:${jsRel}`);
console.error(d.stdout);
process.exit(1);
