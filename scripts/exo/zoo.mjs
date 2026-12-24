/* Hazard Painter Zoo: renders every kind x skin x state (warn, live, fading) + ?plain=1 overlay + 120-hazard CPU benchmark.
   Saves 1x contact sheet (/tmp/exo-zoo-1x.png) and 3x art-pixel zoom sheet (/tmp/exo-zoo-3x.png).
   Usage: node scripts/exo/zoo.mjs [--port 4501] [--out /tmp/exo-zoo] */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');
const { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core');
const A = process.argv.slice(2), o = {};
for (let i = 0; i < A.length; i++) if (A[i].startsWith('--')) o[A[i].slice(2)] = A[i + 1] && !A[i + 1].startsWith('--') ? A[++i] : '1';
let port = Number(o.port || process.env.PORT || 4501);
const outPrefix = o.out || '/tmp/exo-zoo';
const W = 1280, H = 720;

let tempSrv = null;
async function ensureServer() {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/`);
    if (r.ok) return;
  } catch { /* fallback to ephemeral dev server */ }
  port = 4587;
  tempSrv = spawn(process.execPath, [path.join(ROOT, 'scripts/dev.mjs')], {
    env: { ...process.env, PORT: String(port), NEU_NO_RELOAD: '1' },
    stdio: 'ignore'
  });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.ok) return; } catch {}
  }
  throw new Error('Could not reach dev server');
}
await ensureServer();

const browser = await chromium.launch({
  executablePath: process.env.CHROME || process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist']
});

async function openPage(plain = false) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errors = [];
  await page.addInitScript(() => { window.EventSource = class { addEventListener() {} close() {} }; });
  page.on('pageerror', (e) => errors.push('PAGE ERROR: ' + String(e.stack || e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text().slice(0, 300)); });
  const q = new URLSearchParams({ dev: 'reset exo', exo: 'thanatos.charge', god: '1', seed: '1', lv: '0', hard: '0.33' });
  if (plain) q.set('plain', '1');
  await page.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.NEU && NEU.gfx && NEU.gfx.exo && NEU.gfx.exo.host().mode !== 'off', null, { timeout: 20000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const h = NEU.gfx.exo.host();
    window.__h = h;
    h.step = () => {};
    document.querySelectorAll('.sett__btn,.sans,#neuStudio').forEach((e) => { e.style.visibility = 'hidden'; });
    /* Hide HUD & mechs so only stage/box + hazards show */
    if (h.stage) h.stage.ui.visible = false;
    const s = h.sim;
    s.threads.length = 0;
    for (const id in s.mechs) { s.mechs[id].on = false; s.mechs[id].alpha = 0; s.mechs[id].touch = false; }
    s.hz.length = 0;
    s.ev.length = 0;
    /* Trigger one draw so sprite sheets start loading, then wait for images */
    window.__draw = () => {
      const st = h.stage;
      st.draw(s, 1 / 60);
      st.present();
      NEU.gfx.present(h.kind, document.getElementById(h.kind + 'Canvas'));
    };
    window.__draw();
    await new Promise((r) => setTimeout(r, 450));
    window.__draw();
  });
  return { page, errors };
}

const dir = fs.mkdtempSync('/tmp/exo-zoo-');
const pages1x = [];
const zoomCrops = [];

async function renderScene(page, name, setupFn, crops = []) {
  await page.evaluate(setupFn);
  const f = path.join(dir, name + '.png');
  await page.screenshot({ path: f });
  pages1x.push({ name, file: f });
  for (let i = 0; i < crops.length; i++) {
    const c = crops[i];
    const cf = path.join(dir, `${name}-z${i}.png`);
    const cw = Math.round(W / 3), ch = Math.round(H / 3);
    const clip = {
      x: Math.max(0, Math.min(W - cw, Math.round(c.x - cw / 2))),
      y: Math.max(0, Math.min(H - ch, Math.round(c.y - ch / 2))),
      width: cw, height: ch
    };
    await page.screenshot({ path: cf, clip });
    /* Nearest-neighbor 3x upscale so art pixels are razor sharp */
    const zf = path.join(dir, `${name}-z${i}-3x.png`);
    execFileSync('magick', [cf, '-filter', 'point', '-resize', '200%', zf]);
    zoomCrops.push({ label: c.label, file: zf });
  }
}

const { page, errors } = await openPage(false);

/* PAGE 1: BEAMS (all beam families x warn / live / fading + rule move/still + box-exit splash) */
await renderScene(page, '01-beams', () => {
  const h = window.__h, s = h.sim;
  s.hz.length = 0; s.t = 120;
  const rows = [
    { skin: 'laser', tone: 'red', w: 18 },
    { skin: 'exolaser', tone: 'orange', w: 24 },
    { skin: 'deathray', tone: 'white', w: 46 },
    { skin: 'overdrive', tone: 'cyan', w: 38, late: false },
    { skin: 'overdrive', tone: 'red', w: 38, late: true },
    { skin: 'light', tone: 'white', w: 20 },
    { skin: 'fire', tone: 'green', w: 34 },
    { skin: 'pulse', tone: 'violet', w: 24 },
    { skin: 'tesla', tone: 'cyan', w: 22 },
    { skin: 'katana', tone: 'red', w: 26 },
    { skin: 'laser', tone: 'orange', w: 22, rule: 'move' },
    { skin: 'laser', tone: 'green', w: 22, rule: 'still' }
  ];
  rows.forEach((cfg, i) => {
    const y = 52 + i * 54;
    /* Col 1: warn (telegraph u=0.65) */
    s.add({ k: 'beam', skin: cfg.skin, tone: cfg.tone, rule: cfg.rule || 'any', x: 40, y, a: 0, len: 310, w: cfg.w, warn: 40, on: 60, off: 20, t: 26 });
    /* Col 2: live (crossing box border so box-exit splash triggers!) */
    const liveT = cfg.late ? 88 : 54;
    s.add({ k: 'beam', skin: cfg.skin, tone: cfg.tone, rule: cfg.rule || 'any', x: 400, y, a: 0, len: 600, w: cfg.w, warn: 40, on: 60, off: 20, t: liveT });
    /* Col 3: fading (fadeU = 0.45) */
    s.add({ k: 'beam', skin: cfg.skin, tone: cfg.tone, rule: cfg.rule || 'any', x: 1030, y, a: 0, len: 220, w: cfg.w, warn: 40, on: 60, off: 20, t: 111 });
  });
  window.__draw();
}, [
  { x: 540, y: 215, label: 'beams-deathray-overdrive-live' },
  { x: 950, y: 270, label: 'beams-box-exit-splash' },
  { x: 560, y: 635, label: 'beams-rule-move-still' }
]);

/* PAGE 2: ORBS (all 24 skins: warn / live / fading + batted nuke trail + bat reticle + urgent mine) */
await renderScene(page, '02-orbs', () => {
  const h = window.__h, s = h.sim;
  s.hz.length = 0; s.t = 180;
  const skins = [
    ['laser', 'red', 14], ['exolaser', 'orange', 18], ['plasma', 'green', 18], ['tesla', 'cyan', 14],
    ['tesla', 'cyan', 36], ['pulse', 'violet', 16], ['gauss', 'gold', 18], ['missile', 'orange', 16],
    ['missile', 'green', 16], ['mine', 'red', 18], ['nuke', 'orange', 28], ['spark', 'gold', 14],
    ['gas', 'green', 28], ['lens', 'cyan', 24], ['rotor', 'red', 28], ['light', 'white', 18],
    ['overdrive', 'cyan', 32], ['katana', 'red', 28], ['slash', 'red', 26], ['portal', 'violet', 34],
    ['fire', 'orange', 22], ['holo', 'cyan', 24], ['field', 'orange', 22], ['field', 'green', 22]
  ];
  skins.forEach(([skin, tone, r], idx) => {
    const col = idx % 6, row = Math.floor(idx / 6);
    const x = 110 + col * 210, y = 95 + row * 165;
    const rule = idx === 22 ? 'move' : idx === 23 ? 'still' : 'any';
    const own = skin === 'missile' && tone === 'green' ? 'apollo' : skin === 'portal' ? 'artemis' : 'ares';
    /* Warn on left */
    s.add({ k: 'orb', skin, tone, rule, own, x: x - 62, y, vx: 3, vy: -1, r, warn: 40, on: 80, off: 20, t: 28 });
    /* Live in center */
    const live = s.add({ k: 'orb', skin, tone, rule, own, x, y, vx: 4, vy: -1.5, r, warn: 40, on: 80, off: 20, t: skin === 'mine' ? 112 : 68, bat: skin === 'nuke' });
    /* Fading on right */
    s.add({ k: 'orb', skin, tone, rule, own, x: x + 62, y, vx: 3, vy: -1, r, warn: 40, on: 80, off: 20, t: 130 });
    void live;
  });
  /* Batted Nuke with inverted trail across bottom-center! */
  const bn = s.add({ k: 'orb', skin: 'nuke', tone: 'orange', x: 460, y: 650, vx: 14, vy: -2, r: 26, warn: 0, on: 120, off: 20, t: 20, bat: true, batted: true });
  for (let k = 0; k < 12; k++) { bn.x += 12; bn.y -= 1.2; bn.t++; window.__draw(); }
}, [
  { x: 950, y: 100, label: 'orbs-large-tesla-gauss' },
  { x: 530, y: 260, label: 'orbs-mine-nuke-bat' },
  { x: 550, y: 625, label: 'orbs-batted-nuke-trail' },
  { x: 530, y: 420, label: 'orbs-lens-rotor-portal' }
]);

/* PAGE 3: ARCS, BLASTS & RINGS (warn / live / fading) */
await renderScene(page, '03-arcs-blasts-rings', () => {
  const h = window.__h, s = h.sim;
  s.hz.length = 0; s.t = 240;
  /* Top band: Arcs (warn, live, fading across skins & rules) */
  const arcs = [
    ['tesla', 'cyan', 'any'], ['chain', 'violet', 'any'], ['exolaser', 'orange', 'move'], ['tesla', 'green', 'still']
  ];
  arcs.forEach(([skin, tone, rule], i) => {
    const y = 55 + i * 44;
    s.add({ k: 'arc', skin, tone, rule, x: 50, y, x2: 340, y2: y + 12, w: 14, warn: 40, on: 60, off: 20, t: 26 });
    s.add({ k: 'arc', skin, tone, rule, x: 400, y, x2: 860, y2: y - 14, w: 16, warn: 40, on: 60, off: 20, t: 60 });
    s.add({ k: 'arc', skin, tone, rule, x: 920, y, x2: 1220, y2: y + 10, w: 14, warn: 40, on: 60, off: 20, t: 112 });
  });
  /* Middle band: Blasts */
  const blasts = [
    ['nuke', 'orange', 68], ['tesla', 'cyan', 58], ['fire', 'red', 56], ['gas', 'green', 54], ['portal', 'violet', 58], ['worm', 'red', 52]
  ];
  blasts.forEach(([skin, tone, r], i) => {
    const x = 115 + i * 210, y = 310;
    s.add({ k: 'blast', skin, tone, x, y: y - 55, r: r * 0.65, warn: 40, on: 50, off: 20, t: 28 });
    s.add({ k: 'blast', skin, tone, x, y: y + 32, r, warn: 40, on: 50, off: 20, t: 62 });
  });
  /* Bottom band: Gap-respecting Rings (warn, live, fading, move, still) */
  const rings = [
    ['laser', 'red', 'any', 28], ['tesla', 'cyan', 'any', 60], ['overdrive', 'orange', 'move', 60],
    ['field', 'green', 'still', 60], ['nuke', 'gold', 'any', 110]
  ];
  rings.forEach(([skin, tone, rule, t], i) => {
    const x = 135 + i * 250, y = 560;
    s.add({ k: 'ring', skin, tone, rule, x, y, r: 78, w: 18, a: 0.4, gaps: [0, 0.45, Math.PI, 0.45], warn: 40, on: 60, off: 20, t });
  });
  window.__draw();
}, [
  { x: 630, y: 120, label: 'arcs-tesla-chain' },
  { x: 160, y: 340, label: 'blasts-nuke-explosion' },
  { x: 750, y: 560, label: 'rings-gaps-rules' }
]);

/* PAGE 4: ZONES, CONES & BODY (warn / live / fading) */
await renderScene(page, '04-zones-cones-body', () => {
  const h = window.__h, s = h.sim;
  s.hz.length = 0; s.t = 300;
  /* Top 2 rows: Zones */
  const zones = [
    ['katana', 'red', 'any', 200, 96], ['slash', 'red', 'any', 200, 88],
    ['portal', 'violet', 'any', 160, 100], ['holo', 'cyan', 'any', 170, 84],
    ['fire', 'orange', 'any', 170, 84], ['gas', 'green', 'any', 170, 84],
    ['field', 'orange', 'move', 190, 84], ['field', 'green', 'still', 190, 84]
  ];
  zones.forEach(([skin, tone, rule, w, hh], i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 175 + col * 310, y = 95 + row * 150;
    s.add({ k: 'zone', skin, tone, rule, x: x - 55, y, w: w * 0.45, h: hh * 0.7, a: -0.1, warn: 40, on: 60, off: 20, t: 28 });
    s.add({ k: 'zone', skin, tone, rule, x: x + 45, y, w: w * 0.72, h: hh * 0.85, a: 0.08, warn: 40, on: 60, off: 20, t: 62 });
  });
  /* Row 3: Cones (warn + live: fire, light, gas, move, still) */
  const cones = [
    ['fire', 'green', 'any', 60], ['fire', 'orange', 'any', 28],
    ['light', 'white', 'any', 60], ['gas', 'green', 'any', 60],
    ['field', 'orange', 'move', 60], ['field', 'green', 'still', 60]
  ];
  cones.forEach(([skin, tone, rule, t], i) => {
    const x = 55 + i * 205, y = 455;
    s.add({ k: 'cone', skin, tone, rule, x, y, a: 0.05, len: 175, spread: 0.38, warn: 40, on: 60, off: 20, t });
  });
  /* Bottom: Body (non-worm chain + holo) + worm body (must be SKIPPED!) */
  s.add({ k: 'body', skin: 'chain', tone: 'cyan', pts: [120, 620, 20, 175, 610, 18, 230, 625, 18, 285, 615, 16, 340, 620, 14], warn: 0, on: 100, off: 20, t: 20 });
  s.add({ k: 'body', skin: 'holo', tone: 'violet', pts: [520, 620, 22, 575, 608, 20, 630, 622, 18, 685, 612, 16], warn: 0, on: 100, off: 20, t: 20 });
  /* Worm body at right side: MUST NOT DRAW anything! */
  s.add({ k: 'body', skin: 'worm', tone: 'red', pts: [960, 620, 34, 1020, 620, 30, 1080, 620, 30], warn: 0, on: 100, off: 20, t: 20 });
  window.__draw();
}, [
  { x: 350, y: 100, label: 'zones-katana-slash' },
  { x: 460, y: 455, label: 'cones-fire-light' }
]);

/* PAGE 5: 120-HAZARD STRESS BENCHMARK (< 3 ms CPU target at 1080p-equiv) */
const bench = await page.evaluate(() => {
  const h = window.__h, s = h.sim;
  s.hz.length = 0; s.t = 400;
  const skins = ['laser', 'exolaser', 'plasma', 'tesla', 'pulse', 'gauss', 'missile', 'mine', 'nuke', 'spark', 'gas', 'lens', 'rotor', 'light', 'deathray', 'overdrive', 'katana', 'slash', 'portal', 'fire', 'chain', 'holo', 'field'];
  const tones = ['red', 'orange', 'green', 'cyan', 'violet', 'gold', 'white'];
  for (let i = 0; i < 120; i++) {
    const skin = skins[i % skins.length], tone = tones[i % tones.length];
    const col = i % 15, row = Math.floor(i / 15);
    const x = 60 + col * 82, y = 60 + row * 80;
    const mod = i % 10;
    if (mod === 0) s.add({ k: 'beam', skin, tone, x, y, a: (i * 0.37) % 6.28, len: 260, w: 18, warn: 10, on: 200, off: 20, t: 30 });
    else if (mod === 1) s.add({ k: 'arc', skin: 'tesla', tone, x, y, x2: x + 90, y2: y + 40, w: 10, warn: 10, on: 200, off: 20, t: 30 });
    else if (mod === 2) s.add({ k: 'blast', skin, tone, x, y, r: 34, warn: 10, on: 200, off: 20, t: 30 });
    else if (mod === 3) s.add({ k: 'ring', skin, tone, x, y, r: 38, w: 10, gaps: [0, 0.5], warn: 10, on: 200, off: 20, t: 30 });
    else if (mod === 4) s.add({ k: 'zone', skin, tone, x, y, w: 68, h: 40, a: 0.2, warn: 10, on: 200, off: 20, t: 30 });
    else if (mod === 5) s.add({ k: 'cone', skin, tone, x, y, a: 0.4, len: 90, spread: 0.35, warn: 10, on: 200, off: 20, t: 30 });
    else s.add({ k: 'orb', skin, tone, x, y, vx: 2, vy: -1, r: 16, warn: 10, on: 200, off: 20, t: 30 });
  }
  /* Warm up pools (20 frames) */
  for (let f = 0; f < 20; f++) { s.t++; window.__draw(); }
  /* Measure 60 steady-state frames of stage.draw() CPU time */
  const times = [];
  for (let f = 0; f < 60; f++) {
    s.t++;
    for (let j = 0; j < s.hz.length; j++) s.hz[j].t++;
    const t0 = performance.now();
    h.stage.draw(s, 1 / 60);
    const t1 = performance.now();
    times.push(t1 - t0);
    h.stage.present();
  }
  window.__draw();
  times.sort((a, b) => a - b);
  return {
    count: s.hz.length,
    avgMs: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(3),
    p50Ms: +times[Math.floor(times.length * 0.5)].toFixed(3),
    p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(3),
    maxMs: +times[times.length - 1].toFixed(3)
  };
});
const fBench = path.join(dir, '05-stress-120.png');
await page.screenshot({ path: fBench });
pages1x.push({ name: '05-stress-120', file: fBench });
await page.close();

/* PAGE 6: ?plain=1 HURT-SHAPE OVERLAY VERIFICATION */
const { page: plainPage, errors: plainErrors } = await openPage(true);
await renderScene(plainPage, '06-plain-overlay', () => {
  const h = window.__h, s = h.sim;
  s.hz.length = 0; s.t = 120;
  s.add({ k: 'beam', skin: 'exolaser', tone: 'orange', x: 100, y: 120, a: 0.1, len: 520, w: 32, warn: 40, on: 60, off: 20, t: 60 });
  s.add({ k: 'beam', skin: 'deathray', tone: 'white', x: 100, y: 240, a: -0.05, len: 520, w: 50, warn: 40, on: 60, off: 20, t: 60 });
  s.add({ k: 'arc', skin: 'tesla', tone: 'cyan', x: 700, y: 110, x2: 1160, y2: 180, w: 18, warn: 40, on: 60, off: 20, t: 60 });
  s.add({ k: 'orb', skin: 'tesla', tone: 'cyan', x: 220, y: 420, r: 46, warn: 40, on: 60, off: 20, t: 60 });
  s.add({ k: 'orb', skin: 'nuke', tone: 'orange', x: 380, y: 420, r: 28, warn: 40, on: 60, off: 20, t: 60, bat: true });
  s.add({ k: 'blast', skin: 'nuke', tone: 'orange', x: 560, y: 420, r: 72, warn: 40, on: 60, off: 20, t: 60 });
  s.add({ k: 'ring', skin: 'overdrive', tone: 'orange', rule: 'move', x: 820, y: 420, r: 80, w: 20, a: 0.3, gaps: [0, 0.5, Math.PI, 0.5], warn: 40, on: 60, off: 20, t: 60 });
  s.add({ k: 'zone', skin: 'slash', tone: 'red', x: 260, y: 600, w: 240, h: 90, a: 0.12, warn: 40, on: 60, off: 20, t: 60 });
  s.add({ k: 'cone', skin: 'fire', tone: 'green', x: 520, y: 600, a: -0.1, len: 220, spread: 0.42, warn: 40, on: 60, off: 20, t: 60 });
  s.add({ k: 'body', skin: 'worm', tone: 'red', pts: [960, 600, 32, 1020, 600, 28], warn: 0, on: 60, off: 20, t: 20 });
  window.__draw();
}, [
  { x: 760, y: 430, label: 'plain-ring-blast-match' }
]);
await plainPage.close();
await browser.close();
if (tempSrv) tempSrv.kill();

/* Stitch 1x contact sheet (2x3) and 3x zoom sheet (3x4) */
const out1x = outPrefix + '-1x.png';
const out3x = outPrefix + '-3x.png';
execFileSync('montage', [...pages1x.map((p) => p.file), '-tile', '2x3', '-geometry', '960x540+6+6', '-background', '#12131c', out1x]);
execFileSync('montage', [...zoomCrops.map((c) => c.file), '-tile', '3x', '-geometry', '640x360+6+6', '-background', '#12131c', out3x]);

console.log('1x sheet:', out1x);
console.log('3x sheet:', out3x);
console.log('120-hazard benchmark:', JSON.stringify(bench));
const allErr = [...errors, ...plainErrors];
if (allErr.length) {
  console.log('ERRORS (' + allErr.length + '):\n' + allErr.join('\n'));
  process.exitCode = 1;
}
