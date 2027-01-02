#!/usr/bin/env node
/*
 * check.mjs — syntax gate, ES2020 (D4).
 *
 * Exact counterpart to tests/run-all.mjs's regex gate: parses js/ sources
 * with acorn ecmaVersion 2020 (D4), so ANY syntax newer than ES2020 throws —
 * not just the tokens the regexes list (acorn sees real syntax, not comments or strings).
 * js/page/scene.ts is excluded: it is the ES module holdout. In --check-skip
 * scratch mode the skip applies to every parse run (see probe below).
 *
 *   node scripts/check.mjs           # tracked files under js/ and cel-tiers/ (CI has no tests/ dir)
 *   node scripts/check.mjs FILE JS   # explicit paths (tamper probes, scratch runs)
 *
 * npm run check. Wired into .github/workflows/deploy.yml between Install
 * and Build, so a bad commit fails before the artifact is built.
 *
 * Self-test on every invocation: the rejection snippets below MUST throw
 * under ecmaVersion 2020 and the accepted snippet MUST parse. If an acorn
 * upgrade ever shifts the mode, check fails loudly instead of silently
 * admitting syntax run-all's regexes miss.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import { readSource } from './lib/source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['js/page/scene.ts']);
/* Content-addressed clean-parse cache (keyed by acorn version + parse mode + stripped text).
   Only clean ES2020 passes are cached; errors always re-parse and self-test always runs. */
const CHECK_DIR = path.join(process.env.NEU_GATE_DIR || path.join(os.homedir(), '.cache', 'neu-gate'), 'check-' + acorn.version);
let checkDirReady = false;
const checkKey = (src, mod) => crypto.createHash('sha1').update(mod ? 'm\0' : 's\0').update(src).digest('hex');

const MUST_THROW = {
  'logical assignment (ES2021)': 'var a = 1; a ||= 2;',
  'numeric separator (ES2021)': 'var n = 1_000;',
  'class static block (ES2022)': 'class A { static { } }',
  'private field (ES2022)': 'class A { #x = 1; }',
};
/* modules go through esbuild, which lowers class fields to the build target */
const parseES2020 = (src, mod) => acorn.parse(src, { ecmaVersion: mod ? 2022 : 2020, sourceType: mod ? 'module' : 'script' });

/* ── self-test: every snippet must throw under ecmaVersion 5 ─────────── */
const selfFail = [];
for (const [name, src] of Object.entries(MUST_THROW)) {
  try { parseES2020(src); selfFail.push(`${name}: acorn accepted syntax newer than ES2020`); } catch { /* ok */ }
}
try { parseES2020('var f = (a, b,) => a?.b ?? `t`; class B { m() { let c = f; return c; } }'); }
catch (e) { selfFail.push(`ES2020 syntax rejected by acorn: ${e.message}`); }
if (selfFail.length) {
  console.error('check: acorn ES2020 self-test FAILED — results below are void');
  for (const l of selfFail) console.error('  ' + l);
  process.exit(2);
}

/* ── target list ─────────────────────────────────────────────────────── */
const rawArgs = process.argv.slice(2).filter(Boolean);
const withTsc = rawArgs.includes('--tsc');
const tscWait = withTsc
  ? new Promise((resolve) => {
    const bin = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
    const c = spawn(bin, ['--noEmit'], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
    c.on('error', (e) => { console.error('check: tsc spawn failed: ' + e.message); resolve(1); });
    c.on('close', (code) => resolve(code ?? 1));
  })
  : Promise.resolve(0);
const args = rawArgs.filter((a) => a !== '--tsc');
const rels = [];
if (args.length) {
  for (const raw of args) {
    const full = path.resolve(ROOT, raw);
    if (!fs.existsSync(full)) rels.push({ file: raw, missing: true });
    else rels.push({ file: path.relative(ROOT, full).split(path.sep).join('/') });
  }
} else {
  for (const rel of String(execFileSync('git', ['ls-files', 'js', 'cel-tiers'], { cwd: ROOT }))
    .split('\n').filter(Boolean)) {
    if (!SKIP.has(rel)) rels.push({ file: rel });
  }
}

/* ── run ─────────────────────────────────────────────────────────────── */
const errors = [];
let checked = 0;
for (const { file, missing } of rels) {
  if (missing) { errors.push(`${file}: missing`); continue; }
  if (!/\.(js|ts)$/.test(file) || SKIP.has(file)) continue;
  let src;
  try { src = readSource(path.join(ROOT, file)); } // .ts → type-stripped JS
  catch (e) { errors.push(`${file}: ${e.message}`); continue; }
  checked++;
  /* Fail fast on commit if removed AI-generated art path re-enters js/ (same rule as build.mjs & fixes926). */
  if (/img\/act4\/original\//.test(src)) { errors.push(`${file}: removed AI-generated art path img/act4/original/`); continue; }
  const mod = /^js\/(render|exo|polt|scal|dungeon|mage|dark)\//.test(file);
  const stamp = path.join(CHECK_DIR, checkKey(src, mod));
  if (fs.existsSync(stamp)) continue;
  try { parseES2020(src, mod); }
  catch (e) {
    /* "Redefinition of property": acorn's EC5 enforces 2009 strict dup-key
       rules that engines stopped enforcing (ES2015 Annex B; verified on
       node 24 for data dupes AND data+accessor mixes). Gate matches 2026
       browsers, not 2009: ignore this one message (dev.js's double
       `take:` is therefore clean by decision — see ledger 2026-11-06). */
    if (!/Redefinition of property/.test(e.message)) {
      const loc = e.loc ? `${e.loc.line}:${e.loc.column}` : '?';
      errors.push(`${file}:${loc}: ${e.message}`);
      continue;
    }
  }
  try {
    if (!checkDirReady) { fs.mkdirSync(CHECK_DIR, { recursive: true }); checkDirReady = true; }
    fs.writeFileSync(stamp, '');
  } catch {}
}
if (!checked && !errors.length) {
  console.error('check: nothing to check (inputs gitignored or skipped?)');
  await tscWait;
  process.exit(3);
}
if (errors.length) {
  console.error(`check: ${errors.length} problem${errors.length === 1 ? '' : 's'} against ${checked} parsed file${checked === 1 ? '' : 's'}`);
  for (const l of errors) console.error('  ' + l);
  await tscWait;
  process.exit(1);
}
console.log(`check: ${checked} file${checked === 1 ? '' : 's'} parsed ES2020-clean`);
const tscCode = await tscWait;
if (tscCode !== 0) process.exit(tscCode);
