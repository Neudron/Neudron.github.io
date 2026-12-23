#!/usr/bin/env node
/* Play a remake (or a shipped scene) in a real browser with real key presses.
 *   node scripts/remake-play.mjs <id> [--keys "d:800,z,wait:500,shot:a"] [--out dir] [--size 1280x720] [--eval js] [--proof]
 *   node scripts/remake-play.mjs "dev:tp cart" --keys ...
 * keys: `k` taps, `k:ms` holds, `k+j:ms` holds both, `wait:ms`, `talk` (closes open dialogue), `shot:name`, `js:<expr, no commas>`.
 * Prints page errors, NEU.remakeError and the --eval / --proof value. Exit 1 on any error or failed proof. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.join(REPO, 'tests/package.json'))('playwright-core');
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const id = argv[0], out = opt('out', path.join(os.tmpdir(), 'remakes', id.replace(/\W+/g, '_')));
const [width, height] = opt('size', '1280x720').split('x').map(Number);
const base = opt('url', 'http://127.0.0.1:4480/');
fs.mkdirSync(out, { recursive: true });
const pw = path.join(os.homedir(), '.cache/ms-playwright');
const exe = process.env.PW_CHROME || fs.readdirSync(pw).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()
  .flatMap((d) => ['chrome-linux/chrome', 'chrome-linux64/chrome'].map((b) => path.join(pw, d, b))).find((f) => fs.existsSync(f));
const gpu = fs.existsSync('/dev/dri/renderD128') ? 'gl-egl' : 'swiftshader';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=' + gpu, '--mute-audio'] });
const errs = [];
let bad = false;
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.EventSource = class { addEventListener() {} close() {} }; });
  const dev = id.startsWith('dev:');
  await page.goto(base + (dev ? '?dev=' + encodeURIComponent(id.slice(4)) : '?remake=' + id), { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(dev ? `!/[?&]dev=/.test(location.search) && window.NEU && NEU.gfx && NEU.kernel` : `window.NEU && (NEU.remakeOn || NEU.remakeError)`, null, { timeout: 40000 });
  await page.waitForTimeout(500);
  for (const tok of (opt('keys', 'wait:1000,shot:start')).split(',').map((t) => t.trim()).filter(Boolean)) {
    const at = tok.indexOf(':'), k = at < 0 ? tok : tok.slice(0, at), v = at < 0 ? '' : tok.slice(at + 1);
    if (k === 'wait') await page.waitForTimeout(+v);
    else if (k === 'shot') { const f = path.join(out, v + '.png'); await page.screenshot({ path: f }); console.log('shot ' + f); }
    else if (k === 'js') console.log('js ' + v + ' = ' + JSON.stringify(await page.evaluate(v)));
    else if (k === 'talk') { for (let i = 0; i < 24 && await page.evaluate(() => !!(NEU.tboxOpen && NEU.tboxOpen())); i++) { await page.keyboard.press('z'); await page.waitForTimeout(90); } }
    else { const ks = k.split('+'); for (const q of ks) await page.keyboard.down(q); await page.waitForTimeout(+v || 60); for (const q of ks.reverse()) await page.keyboard.up(q); }
  }
  const re = await page.evaluate(() => window.NEU.remakeError || ''); if (re) errs.push('remakeError: ' + re);
  if (opt('eval', '')) console.log('eval = ' + JSON.stringify(await page.evaluate(opt('eval', ''))));
  if (argv.includes('--proof')) {
    const p = await page.evaluate((i) => NEU.remakes[i].proof ? NEU.remakes[i].proof() : { ok: false, note: 'no proof()' }, id);
    console.log('proof = ' + JSON.stringify(p)); if (!p || !p.ok) bad = true;
  }
} catch (e) { errs.push(String(e).slice(0, 400)); }
finally { await browser.close(); }
for (const e of errs) console.log('ERROR ' + e);
process.exit(errs.length || bad ? 1 : 0);
