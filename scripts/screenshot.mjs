#!/usr/bin/env node
/* scripts/screenshot.mjs — real-WebGL page screenshot.
 *
 * Obscura headless has no WebGL context (landing falls back to the
 * recovery screen); this uses Playwright Chromium + SwiftShader so
 * WebGL2 actually renders. playwright-core is resolved from the root
 * install first, then tests/node_modules (where the suites keep it).
 * Browsers: PW registry cache (~/.cache/ms-playwright) or PW_CHROME env.
 *
 *   npm run shot -- http://127.0.0.1:3101/ out.png --wait 6000
 *   node scripts/screenshot.mjs [url] [out] [--wait ms] [--w px] [--h px]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

async function loadChromium() {
  try { return (await import('playwright-core')).chromium; }
  catch {}
  const p = path.join(process.cwd(), 'tests/node_modules/playwright-core/index.mjs');
  return (await import(pathToFileURL(p).href)).chromium;
}

function cachedChrome() {
  if (process.env.PW_CHROME) return process.env.PW_CHROME;
  const base = path.join(process.env.HOME || '', '.cache/ms-playwright');
  try {
    for (const d of fs.readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort().reverse()) {
      const exe = path.join(base, d, 'chrome-linux/chrome');
      if (fs.existsSync(exe)) return exe;
    }
  } catch {}
  return undefined;
}

const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
const bare = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const url = bare[0] || 'http://127.0.0.1:3101/';
const out = bare[1] || 'shot.png';
const waitMs = parseInt(opt('--wait', '6000'), 10) || 0;
const width = parseInt(opt('--w', '1280'), 10) || 1280;
const height = parseInt(opt('--h', '800'), 10) || 800;

const chromium = await loadChromium();
const args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
if (argv.includes('--no-webgl')) args.push('--disable-webgl', '--disable-webgl2');
let browser;
try { browser = await chromium.launch({ args }); }
catch { browser = await chromium.launch({ executablePath: cachedChrome(), args }); }
const page = await browser.newPage({ viewport: { width, height } });
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await page.goto(url, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(waitMs);
const gl = await page.evaluate(() => {
  const c = document.createElement('canvas');
  const g2 = c.getContext('webgl2');
  return { webgl2: !!g2, webgl: !!c.getContext('webgl') };
});
await page.screenshot({ path: out });
await browser.close();
console.log(JSON.stringify({ url, out, gl, pageErrors: errors.slice(0, 5) }));
if (!gl.webgl2 && !gl.webgl) { console.error('shot: no WebGL context — image shows fallback UI'); process.exit(2); }
