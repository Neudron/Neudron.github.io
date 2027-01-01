/* Look at the Calamitas fight in a real browser, frame-exact. It starts its own dev server unless this tree's runs on PORT (4522)
   node scripts/scal/shot.mjs FlamePillars,RayCage            contact sheet: per attack 6 frames, 20 ticks apart
   node scripts/scal/shot.mjs RayCage --at 40,80 --phase 2 --level 2 --zoom 3@960,400 --one --out /tmp/x.png     zoom = factor @ screen px
   --port 4522   --calm = reduced motion   --size 1280x720   --eval "js" runs after the fight has started   --fps = draw cost per attack */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { ensureDevServer, contactSheet } from '../lib/shot.mjs';
const HERE = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(HERE + '/tests/package.json')('playwright-core');
const A = process.argv.slice(2), o = {}; for (let i = 0; i < A.length; i++) if (A[i].startsWith('--')) o[A[i].slice(2)] = A[i + 1] && !A[i + 1].startsWith('--') ? A[++i] : '1';
const srv = await ensureDevServer(o.port || process.env.PORT || 4522), port = srv.port, [W, H] = (o.size || '1920x1080').split('x').map(Number), out = o.out || '/tmp/scal.png';
const at = o.at ? o.at.split(',').map(Number) : Array.from({ length: +(o.n || 6) }, (_, i) => +(o.from || 30) + i * +(o.every || 20));
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
let bad = 0; const dir = fs.mkdtempSync('/tmp/scal-shot-'), shots = [];
let listedOnly = false;
try {
  const p = await b.newPage({ viewport: { width: W, height: H }, reducedMotion: o.calm ? 'reduce' : 'no-preference' });
  await p.addInitScript(() => { window.EventSource = class { addEventListener() {} close() {} }; const n = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window); performance.now = () => window.__hold ?? n(); window.requestAnimationFrame = (f) => raf((t) => f(window.__hold ?? t)); });
  p.on('console', (m) => { if (m.type() === 'error' && /ERROR:|shader/i.test(m.text()) && bad++ < 5) console.log('SHADER', m.text().slice(0, 300)); });
  p.on('pageerror', (e) => { if (bad++ < 5) console.log('PAGE ERROR', String(e.stack || e).slice(0, 400)); });
  await p.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load', timeout: 30000 });
  await p.waitForFunction(() => document.body.classList.contains('is-ready') && window.NEU && NEU.scal, undefined, { timeout: 30000 });
  await p.addStyleTag({ content: '#tbox,.errline,.rmnote,.sett__btn,.sans,#neuStudio{display:none!important}' });
  const names = await p.evaluate(async () => { await document.fonts.ready; NEU.scal.open({ practice: true }); return NEU.scal.attacks; });
  await p.waitForFunction(() => NEU.gfx, undefined, { timeout: 20000 }); await p.waitForTimeout(700);   /* the renderer loads with the first fight; her sheets decode */
  const want = A[0] && !A[0].startsWith('--') ? A[0].split(',') : null;
  if (!want) { console.log(names.join(' ')); listedOnly = true; }
  else {
    const clip = o.zoom ? (() => { const [z, c] = o.zoom.split('@'), [cx, cy] = (c || `${W / 2},${H / 2}`).split(',').map(Number), w = W / z, h = H / z; return { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: Math.max(0, Math.min(H - h, cy - h / 2)), width: w, height: h }; })() : undefined;
    for (const name of want) {
      await p.evaluate(([name, ph, L, ev]) => { const S = NEU.scal, D = NEU.boss && NEU.boss.dev && NEU.boss.dev.scal; S.open({ practice: true }); if (D) D.phase(ph); S.hold(true); S.invincible(true); S.force(name); if (L >= 0) { NEU.scalAtk.setLevel(L); S.force(name); } window.__hold = performance.now(); if (ev) (0, eval)(ev); }, [name, +(o.phase || 0), +(o.level ?? -1), o.eval || '']);
      let t = 0;
      for (const T of at) {
        const c = await p.evaluate(([n]) => new Promise((r) => { let ms = 0; for (let i = 0; i < n; i++) { NEU.scal.simulate(1 / 60); window.__hold += 1000 / 60; } const h = window.__hold; window.__hold = undefined; const a = performance.now(); NEU.scal.drawFrame(); ms = performance.now() - a; window.__hold = h; requestAnimationFrame(() => requestAnimationFrame(() => r([NEU.scal.attack, ms]))); }), [T - t]); t = T;
        const f = path.join(dir, String(shots.length).padStart(4, '0') + '.png'); await p.screenshot({ path: f, clip }); shots.push(f); if (o.v || o.fps) console.log(name, T, c[0], c[1].toFixed(2) + ' ms');
      }
    }
  }
} finally { await b.close(); srv.stop(); }
if (listedOnly) { fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); }
if (o.one || shots.length === 1) { if (shots.length === 1) { fs.copyFileSync(shots[0], out); fs.rmSync(dir, { recursive: true, force: true }); console.log(out); } else console.log(shots.join('\n')); }
else { const c = +(o.cols || (shots.length > 4 ? 3 : 2)); contactSheet(shots, c, out); fs.rmSync(dir, { recursive: true, force: true }); console.log(out); }
if (bad) { console.log(bad + ' page errors'); process.exitCode = 1; }
