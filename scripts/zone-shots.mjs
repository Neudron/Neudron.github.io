#!/usr/bin/env node
/* scripts/zone-shots.mjs — dev-only shot + look-metric harness for the visual-polish plan.
 *
 *   node scripts/zone-shots.mjs [--run name] [--only a,b] [--size 1280x720] [--ref city,woods]
 *                               [--compare run] [--jobs 3] [--url http://host:port/] [--no-shoot] [--list]
 *
 * Every scene is a `?dev=<console line>` job (js/core/dev.ts). A job may carry more lines; the first goes in
 * the URL, the rest run through NEU.dev.run once the first has landed. Each job gets a fresh browser context.
 * Output: <PLAN_SHOTS or ~/git/Neudron.github.io/plans/polish/shots>/<run>/{<scene>.png,<scene>.crop.png,
 * contact.png,metrics.json}. Metrics come from pixelcore look.mjs ($PIXELCORE, default
 * ~/git/tools/pixelcore/skills/pixelcore) on the void-trimmed crop; void % is dead 8x8 blocks on the full frame.
 * The renderer string is spoofed so NEU.lowEnd stays false on SwiftShader (judge only low-end-defeated shots).
 * A shot with "graphics failed", the low-end banner, an open dialogue or a blank frame is INVALID in metrics.json.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = os.homedir();
const PIXELCORE = process.env.PIXELCORE || path.join(HOME, 'git/tools/pixelcore/skills/pixelcore');
const SHOTS = process.env.PLAN_SHOTS || path.join(HOME, 'git/Neudron.github.io/plans/polish/shots');

/* ── jobs ────────────────────────────────────────────────────────────────────────────────────────────
   id, dev (console line or lines), size (default --size), ready (JS expression polled in the page; default
   "the dev line ran"), settle (rAF frames waited once before the shot, default 30). */
const room = (id, extra = {}) => ({ dev: 'tp ' + id, ready: `NEU.engine.running`, ...extra });
const level = (id) => ({ dev: 'tp ' + id, ready: `NEU.activeMinigame === 'plat'` });
const mode = (id, extra = {}) => ({ dev: 'tp ' + id, ...extra });
export const JOBS = {
  /* the nine zones of the old shoot list */
  castle: room('b_world'), city: room('d_city'), woods: room('a_woods'), home: room('e_home'),
  home_1080: room('e_home', { size: '1920x1080' }), savanna: room('s_village'), prize: room('g_hall'),
  exo: room('x2_arena'), mountain: room('h1_storm'),
  /* dungeon depths */
  dungeon: level('d0'), dungeon_d3: level('d3'), dungeon_d6: level('d6'), dungeon_d10: level('d10'),
  /* one extra area per merged region */
  x_woods: room('wex_woods_08'), x_city: room('wex_lantern_arcade'), x_savanna: room('wex_split_baobab'),
  x_lab: room('wex_humming_vessel'), x_hollow: room('wex_hollow_trunk'), x_forest: room('f_cave'),
  x_castle: room('b1_throne'), x_home: room('e_study'), x_town: room('d3_square'),
  x_exo: room('x1_spiral'), x_mountain: room('h2_machine'), x_market: room('s3_market'),
  /* modes */
  mode_cards: mode('cards'), mode_cart: mode('cart'), mode_mage: mode('mage'), mode_finale: mode('finale'),
  mode_photo: mode('photo'), mode_quiz: mode('quiz'), mode_rhythm: mode('rhythm'), mode_crack: mode('crack'),
  /* the storm's door line is still open when the lift takes over, and the lift swallows Enter/Z: clear it first */
  mode_elevator: { dev: ['tp h1_storm', '@dismiss', 'tp elevator'], ready: `NEU.activeMinigame === 'elevator'` },
  /* bosses and stages (skip <section>: applies every earlier step, then reloads once into the target) */
  /* cold open: the fight alone on the kernel stack. 'tp b8_arena' then 'reset scal' leaves the engine running
     under the boss and the frame reads "graphics failed: b8_arena" (see task-2-report.md). The real route leaves first. */
  mode_scal: { dev: 'reset scal', ready: `NEU.activeMinigame === 'scal'` },
  mode_polt: { dev: 'reset polt', ready: `NEU.activeMinigame === 'polt'` },
  /* chase = savanna lockdown; merchant = the song-3 duel (rhythm opens song 3 once the axe is owned) */
  mode_chase: { dev: ['flag s_lockdown 1', 'tp s1_gate'], ready: `NEU.engine.running` },
  mode_merchant: { dev: ['give axe', 'tp rhythm'], ready: `NEU.activeMinigame === 'rhythm'` }
};

/* ── args ─────────────────────────────────────────────────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const flag = (n) => argv.includes('--' + n);
const RUN = opt('run', 'run');
const SIZE = opt('size', '1280x720');
const REFS = (opt('ref', '') || '').split(',').filter(Boolean);
const COMPARE = opt('compare', '');
const JOBN = Math.max(1, Number(opt('jobs', '3')) || 3);
const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const OUT = path.join(SHOTS, RUN);
const px = (s) => s.split('x').map(Number);

if (flag('list')) { console.log(Object.keys(JOBS).join('\n')); process.exit(0); }
const unknown = ONLY.filter((n) => !JOBS[n]);
if (unknown.length) { console.error('unknown scene(s): ' + unknown.join(', ') + '. try --list'); process.exit(2); }
const names = ONLY.length ? ONLY : Object.keys(JOBS);

const IMG = await import(pathToFileURL(path.join(PIXELCORE, 'scripts/lib/image.mjs')).href);

/* ── dev server: --url, else our own on a free port (the worktree's source, never someone else's) ──── */
async function freePort() {
  return new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); s.on('error', rej); });
}
async function startServer() {
  if (opt('url', '')) return { url: opt('url'), stop() {} };
  const port = await freePort();
  const child = spawn(process.execPath, ['scripts/dev.mjs'], { cwd: REPO, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  process.once('exit', () => child.kill()); // never leak the server if launch or a job throws
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url)).ok) return { url, stop() { child.kill(); } }; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill(); throw new Error('dev server did not come up');
}

/* ── capture ──────────────────────────────────────────────────────────────────────────────────────── */
const require = createRequire(path.join(REPO, 'tests/package.json'));
const SPOOF = () => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...a) {
    const c = orig.call(this, t, ...a);
    if (c && (t === 'webgl' || t === 'webgl2') && !c.__fakeGpu) {
      c.__fakeGpu = 1;
      const gp = c.getParameter.bind(c);
      c.getParameter = (p) => { const v = gp(p); return typeof v === 'string' && /swiftshader|llvmpipe|software rasterizer/i.test(v) ? 'ANGLE (NVIDIA, GeForce RTX 4070 Direct3D11)' : v; };
    }
    return c;
  };
  /* engine.ts draws "graphics failed: <room>" on a 2D canvas when Pixi is down: the only trace is the fillText call */
  const ft = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t, ...a) {
    if (/graphics failed/i.test(String(t))) { window.__gfxFailed = String(t); window.__gfxCanvas = this.canvas; }
    return ft.call(this, t, ...a);
  };
  /* dev.mjs live reload would navigate the page under a shot */
  window.EventSource = class { addEventListener() {} close() {} };
};
const frames = (page, n) => page.evaluate((n) => new Promise((r) => { let i = 0; (function f() { if (++i >= n) r(); else requestAnimationFrame(f); })(); }), n);
/* a skip reloads the page mid-poll: retry across the navigation */
async function until(page, expr, ms = 60000) {
  const end = Date.now() + ms;
  for (;;) {
    try { await page.waitForFunction(`(() => { try { return !!(${expr}); } catch (e) { return false; } })()`, null, { timeout: Math.max(1000, end - Date.now()), polling: 'raf' }); return true; }
    catch (e) { if (Date.now() >= end || !/context was destroyed|navigation/i.test(String(e))) return false; }
  }
}

async function shoot(browser, base, name) {
  const job = JOBS[name], [w, h] = px(job.size || SIZE), lines = [].concat(job.dev);
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  await page.addInitScript(SPOOF);
  const notes = [];
  try {
    await page.goto(`${base}?dev=${encodeURIComponent(lines[0])}`, { waitUntil: 'load', timeout: 30000 });
    /* the link strips ?dev= before it runs (and a skip reloads once), so an empty query means the line ran */
    if (!await until(page, `!/[?&]dev=/.test(location.search) && window.NEU && NEU.dev && NEU.engine`, 60000)) notes.push('dev line never ran');
    let presses = 0;
    /* dismiss dialogue: Enter/Z while the textbox is open, at most 20 presses, polling the state each time */
    const dismiss = async () => {
      let n = 0;
      for (; n < 20 && await page.evaluate(() => !!(NEU.tboxOpen && NEU.tboxOpen())); n++) {
        await page.keyboard.press(n % 2 ? 'z' : 'Enter');
        await frames(page, 6);
      }
      presses += n;
    };
    for (const l of lines.slice(1)) {
      if (l === '@dismiss') { await frames(page, job.settle || 30); await dismiss(); } else await page.evaluate((l) => NEU.dev.run(l), l);
    }
    if (job.ready && !await until(page, job.ready, 60000)) {
      const lg = await page.evaluate(() => (document.getElementById('devOut') || {}).innerText || '').catch(() => '');
      notes.push('not ready: ' + job.ready + ' [dev log: ' + lg.slice(-120).replace(/\s+/g, ' ') + ']');
    }
    await frames(page, job.settle || 30);
    await dismiss();
    if (presses) { await frames(page, job.settle || 30); notes.push(presses + ' presses'); }
    const st = await page.evaluate(() => ({
      dialogue: !!(NEU.tboxOpen && NEU.tboxOpen()), banner: !!document.getElementById('lowEndNotice'), lowEnd: !!NEU.lowEnd,
      /* the text is drawn under overlays too (x1_spiral, elevator): count it only where it is the topmost element */
      failed: window.__gfxFailed && window.__gfxCanvas && document.elementFromPoint(40, 18) === window.__gfxCanvas ? window.__gfxFailed : '',
      failedHidden: !!window.__gfxFailed, room: (NEU.engine && NEU.engine.where && NEU.engine.where() && NEU.engine.where().room) || '', mini: NEU.activeMinigame || '',
      scene: (NEU.kernel && NEU.kernel.current && NEU.kernel.current()) || ''
    }));
    if (st.failedHidden && !st.failed) notes.push('graphics-failed text is drawn under an overlay (not visible)');
    if (!st.room && !st.mini) notes.push('no room or minigame');
    const file = path.join(OUT, name + '.png');
    await page.screenshot({ path: file });
    /* sky mask (ART-BIBLE: sky pixels count as void): a second frame with the sky off; main() measures that one when it differs */
    let skyFile = '';
    if (st.room && !st.mini) {
      await page.evaluate(() => { NEU.engineLook.skyOff = true; });
      await frames(page, 6);
      skyFile = path.join(OUT, name + '.nosky.png');
      await page.screenshot({ path: skyFile });
    }
    const invalid = [];
    if (st.failed) invalid.push(st.failed);
    if (st.banner) invalid.push('low-end banner');
    if (st.lowEnd) invalid.push('NEU.lowEnd');
    if (st.dialogue) invalid.push('dialogue still open after ' + presses + ' presses');
    if (notes.some((n) => /^(dev line never ran|not ready)/.test(n))) invalid.push(notes.filter((n) => /^(dev line never ran|not ready)/.test(n)).join('; '));
    return { name, file, skyFile, size: [w, h], state: st, notes, errs: errs.slice(0, 3), invalid };
  } finally { await ctx.close(); }
}

/* ── metrics ──────────────────────────────────────────────────────────────────────────────────────── */
const luma = (d, i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
/* a block is void when it is flat near-black (range < .02, mean < .045): the empty night around a small room */
function voidInfo(img) {
  const { width: W, height: H, data: d } = img, bw = Math.floor(W / 8), bh = Math.floor(H / 8);
  let dead = 0, x0 = bw, x1 = -1, y0 = bh, y1 = -1;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let mn = 1, mx = 0, s = 0;
    for (let y = by * 8; y < by * 8 + 8; y++) for (let x = bx * 8; x < bx * 8 + 8; x++) { const l = luma(d, (y * W + x) * 4); if (l < mn) mn = l; if (l > mx) mx = l; s += l; }
    if (mx - mn < 0.02 && s / 64 < 0.045) { dead++; continue; }
    if (bx < x0) x0 = bx; if (bx > x1) x1 = bx; if (by < y0) y0 = by; if (by > y1) y1 = by;
  }
  const live = x1 >= 0;
  return { voidPct: 100 * dead / (bw * bh), box: live ? [x0 * 8, y0 * 8, Math.min(W, x1 * 8 + 8) - x0 * 8, Math.min(H, y1 * 8 + 8) - y0 * 8] : null };
}

function lookMetrics(files, refs) {
  const args = [path.join(PIXELCORE, 'scripts/look.mjs'), ...files];
  if (refs.length) args.push('--ref', refs.join(','));
  /* a file, not stdout: look.mjs exits before a big piped JSON is flushed */
  const jf = path.join(OUT, '.look.json');
  args.push('--json', jf, '--no-fail');
  execFileSync(process.execPath, args, { maxBuffer: 1 << 28, stdio: ['ignore', 'ignore', 'inherit'] });
  const res = JSON.parse(fs.readFileSync(jf, 'utf8')).results;
  fs.rmSync(jf);
  return res;
}
const rowOf = (res, id) => res.rows.find((r) => r.id === id);

function measure(results) {
  const ok = results.filter((r) => r.crop);
  const refCrops = REFS.map((n) => path.join(OUT, n + '.crop.png')).filter((f) => fs.existsSync(f));
  if (REFS.length && refCrops.length !== REFS.length) console.error('warning: some --ref scenes have no crop; bands use ' + refCrops.length);
  const looks = ok.length ? lookMetrics(ok.map((r) => r.crop), refCrops) : [];
  for (const res of looks) {
    const r = ok.find((o) => o.crop === res.file);
    if (!r) continue;
    const v = (id) => { const row = rowOf(res, id); return row ? row.value : null; };
    r.m = { void: r.voidPct, dark: v('planeDark'), mid: v('planeMid'), light: v('planeLight'), black: v('black'), hueEntropy: v('hueEntropy'), satP50: v('satP50') };
    r.rows = res.rows.map((x) => ({ id: x.id, value: x.value, band: x.band, status: x.status }));
  }
  const first = looks[0];
  return first && refCrops.length ? Object.fromEntries(['planeDark', 'planeMid', 'planeLight', 'black', 'hueEntropy', 'satP50'].map((id) => [id, (rowOf(first, id) || {}).band])) : null;
}

/* ── contact sheet ────────────────────────────────────────────────────────────────────────────────── */
function contact(results) {
  const TW = 400, TH = 225, COLS = 4, rows = Math.ceil(results.length / COLS);
  const sheet = IMG.createImage(COLS * TW, rows * TH, [16, 16, 24, 255]);
  results.forEach((r, i) => {
    const t = IMG.fitImage(IMG.loadImage(r.file), TW - 4, TH - 4, { upscale: false });
    const x = (i % COLS) * TW, y = Math.floor(i / COLS) * TH;
    IMG.blit(sheet, t, x + 2, y + 2);
    IMG.drawLabel(sheet, x + 6, y + 6, r.name + (r.invalid.length ? ' INVALID' : ''), r.invalid.length ? [255, 80, 80, 255] : [255, 255, 255, 255], 1);
  });
  IMG.saveImage(path.join(OUT, 'contact.png'), sheet);
}

/* ── table ────────────────────────────────────────────────────────────────────────────────────────── */
const COLS = [['void', 'void'], ['dark', 'dark'], ['mid', 'mid'], ['light', 'light'], ['black', 'black'], ['hueEntropy', 'hue entropy'], ['satP50', 'sat p50']];
const fmt = (k, v) => v == null ? '-' : k === 'hueEntropy' || k === 'satP50' ? v.toFixed(2) : v.toFixed(0);
function table(cur, prev) {
  const prevBy = new Map(((prev && prev.scenes) || []).map((s) => [s.scene, s]));
  const out = [`| scene | ${COLS.map((c) => c[1]).join(' | ')} |`, `|${' --- |'.repeat(COLS.length + 1)}`];
  const bands = cur.bands;
  if (bands) {
    const b = (id, k) => { const x = bands[id]; return x ? `${x[0] == null ? '' : fmt(k, x[0])}-${x[1] == null ? '' : fmt(k, x[1])}` : '-'; };
    out.push(`| **ref band** | ≤ 15 | ${b('planeDark', 'dark')} | ${b('planeMid', 'mid')} | ${b('planeLight', 'light')} | ${b('black', 'black')} | ${b('hueEntropy', 'hueEntropy')} | ${b('satP50', 'satP50')} |`);
  }
  for (const s of cur.scenes) {
    const p = prevBy.get(s.scene);
    const cells = COLS.map(([k]) => {
      const v = s.metrics && s.metrics[k];
      if (v == null) return '-';
      if (!prev) return fmt(k, v);
      const pv = p && !p.invalid.length && p.metrics ? p.metrics[k] : null;
      if (s.invalid.length) return fmt(k, v);
      if (pv == null) return fmt(k, v) + ' (new)';
      const dv = v - pv, ds = (k === 'hueEntropy' || k === 'satP50' ? dv.toFixed(2) : dv.toFixed(0)).replace(/^(\d)/, '+$1');
      return `${fmt(k, v)} (${/^-?0(\.0+)?$/.test(ds.replace('+', '')) ? '±0' : ds})`;
    });
    out.push(`| ${s.scene}${s.invalid.length ? ' **INVALID** (' + s.invalid.join('; ') + ')' : ''} | ${cells.join(' | ')} |`);
  }
  return out.join('\n');
}

/* ── main ─────────────────────────────────────────────────────────────────────────────────────────── */
async function main() {
  if (!flag('no-shoot')) {
    fs.mkdirSync(OUT, { recursive: true });
    const exe = ['chromium-1148/chrome-linux/chrome', 'chromium_headless_shell-1148/chrome-headless-shell-linux64/chrome-headless-shell']
      .map((p) => path.join(HOME, '.cache/ms-playwright', p)).find((p) => fs.existsSync(p));
    const { chromium } = require('playwright-core');
    const server = await startServer();
    const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=swiftshader'] });
    const results = [];
    try {
      const queue = names.slice();
      await Promise.all(Array.from({ length: Math.min(JOBN, queue.length) }, async () => {
        for (let n = queue.shift(); n; n = queue.shift()) {
          let r;
          const flaky = (x) => x.invalid.some((i) => /^(capture failed|not ready|dev line never ran)/.test(i));
          for (let attempt = 0; attempt < 2 && (!r || flaky(r)); attempt++) try { r = await shoot(browser, server.url, n); } catch (e) { r = { name: n, file: '', size: [0, 0], notes: [], errs: [], state: {}, invalid: ['capture failed: ' + String(e).slice(0, 120)] }; }
          console.error(`${r.invalid.length ? 'INVALID' : 'ok     '} ${n}${r.invalid.length ? '  ' + r.invalid.join('; ') : ''}`);
          results.push(r);
        }
      }));
    } finally { await browser.close(); server.stop(); }
    results.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
    for (const r of results) {
      if (!r.file) continue;
      let img = IMG.loadImage(r.file);
      if (r.skyFile) {
        const off = IMG.loadImage(r.skyFile);
        let diff = 0;
        for (let i = 0; i < img.data.length; i += 4) if (Math.abs(img.data[i] - off.data[i]) + Math.abs(img.data[i + 1] - off.data[i + 1]) + Math.abs(img.data[i + 2] - off.data[i + 2]) > 6) diff++;
        r.skyPct = 100 * diff / (img.width * img.height);
        if (r.skyPct > 1) img = off; else { fs.rmSync(r.skyFile, { force: true }); r.skyFile = ''; r.skyPct = 0; }
      }
      const v = voidInfo(img);
      r.voidPct = v.voidPct;
      if (v.voidPct >= 99.5) r.invalid.push('blank frame');
      if (v.box) { r.crop = path.join(OUT, r.name + '.crop.png'); IMG.saveImage(r.crop, IMG.crop(img, ...v.box)); r.cropBox = v.box; }
    }
    const bands = measure(results);
    const shown = results.filter((r) => r.file);
    if (shown.length) contact(shown);
    const doc = {
      run: RUN, size: SIZE, refs: REFS, bands, when: new Date().toISOString(),
      scenes: results.map((r) => ({ scene: r.name, file: r.file && path.basename(r.file), invalid: r.invalid, metrics: r.m || null, voidPct: r.voidPct ?? null, skyPct: r.skyPct ?? null, cropBox: r.cropBox || null, state: r.state, notes: r.notes, errors: r.errs, rows: r.rows || null }))
    };
    /* a partial --only re-run merges into the old file so metrics.json stays whole */
    const mf = path.join(OUT, 'metrics.json');
    if (ONLY.length && fs.existsSync(mf)) {
      const old = JSON.parse(fs.readFileSync(mf, 'utf8'));
      const keep = old.scenes.filter((s) => !ONLY.includes(s.scene));
      doc.scenes = Object.keys(JOBS).map((n) => doc.scenes.find((s) => s.scene === n) || keep.find((s) => s.scene === n)).filter(Boolean);
      doc.bands = doc.bands || old.bands;
    }
    fs.writeFileSync(mf, JSON.stringify(doc, null, 1));
  }
  const cur = JSON.parse(fs.readFileSync(path.join(OUT, 'metrics.json'), 'utf8'));
  let prev = null;
  if (COMPARE) {
    const pf = path.join(SHOTS, COMPARE, 'metrics.json');
    if (!fs.existsSync(pf)) { console.error('no metrics for run "' + COMPARE + '" at ' + pf); process.exit(2); }
    prev = JSON.parse(fs.readFileSync(pf, 'utf8'));
  }
  console.log(table(cur, prev));
  console.log(`\nout: ${OUT}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
