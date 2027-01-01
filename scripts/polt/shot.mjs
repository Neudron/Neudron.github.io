/* Look at the Polterghast fight in a real browser, frame-exact, the bot playing. It starts its own dev server unless this tree's runs on PORT (4511)
   node scripts/polt/shot.mjs slam                              contact sheet: 12 frames, 15 ticks apart
   node scripts/polt/shot.mjs slam --at 40,60,80 --phase 2 --zoom 3@320,250 --out /tmp/x.png     zoom = factor @ room px
   node scripts/polt/shot.mjs fight --phase 1 --every 60 --n 20  the fight itself      --one = separate files   --still = nobody plays   --size 1280x720
   --gif = an animated webp   --calm = reduced motion   --eval "js" runs in the page after the fight has started */
import { createRequire } from 'node:module';
import path from 'node:path'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { ensureDevServer, contactSheet } from '../lib/shot.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core');
const A = process.argv.slice(2), id = A[0], o = {}; for (let i = 1; i < A.length; i++) if (A[i].startsWith('--')) o[A[i].slice(2)] = A[i + 1] && !A[i + 1].startsWith('--') ? A[++i] : '1';
const [W, H] = (o.size || '1920x1080').split('x').map(Number), srv = await ensureDevServer(o.port || process.env.PORT || 4511), port = srv.port, at = o.at ? o.at.split(',').map(Number) : Array.from({ length: +(o.n || 12) }, (_, i) => +(o.from || 15) + i * +(o.every || 15)), out = o.out || '/tmp/polt-' + id + '.png';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
let bad = 0; const shots = [], dir = fs.mkdtempSync('/tmp/polt-shot-');
try {
  const p = await b.newPage({ viewport: { width: W, height: H }, reducedMotion: o.calm ? 'reduce' : 'no-preference' });
  await p.addInitScript(() => { window.EventSource = class { addEventListener() {} close() {} }; const n = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window); performance.now = () => window.__hold ?? n(); window.requestAnimationFrame = (f) => raf((t) => f(window.__hold ?? t)); });
  p.on('pageerror', (e) => { if (bad++ < 5) console.log('PAGE ERROR', String(e.stack || e).slice(0, 500)); }); p.on('console', (m) => { if (m.type() === 'error' && bad++ < 5) console.log('CONSOLE', m.text().slice(0, 300)); });
  await p.goto(`http://127.0.0.1:${port}/?dev=${encodeURIComponent('tp d10')}`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.NEU && NEU.activeMinigame === 'plat' && NEU.gfx && NEU.dgnPolt, null, { timeout: 20000 });
  await p.evaluate(async ([id, ph, seed, ev]) => {
    await document.fonts.ready; const N = NEU; N.save.give('boss_key'); N.cheat = { god: true }; N.talk = () => {}; N.dgnPolt.seed(seed); for (const k of ['polter', 'polterG1', 'polterG2', 'hook', 'chain']) N.sheetReady(N.sheets[k]);
    if (!N.dgnPolt.begin(ph)) { const h = N.plat.hero(); throw new Error('the fight did not start: hero ' + (h.x / 16).toFixed(1) + ',' + (h.y / 16).toFixed(1) + ' gate ' + N.dungeon.gate.state() + ' dead ' + h.dead + ' cel ' + N.plat.celOn() + ' lvl ' + N.plat.levelId()); } document.querySelectorAll('.sett__btn,.sans,#neuStudio').forEach((e) => { e.style.visibility = 'hidden'; });
    window.__hold = performance.now(); const L = N.plat.level0();
    window.__go = (n, play) => { for (let i = 0; i < n; i++) { let k = {}; if (play) { N.dgnPolt.autoplay = true; k = L.assist({}) || {}; N.dgnPolt.autoplay = false; } N.plat.step(1 / 60, k); window.__hold += 1000 / 60; } const s = N.dgnPolt.sim; return s ? { t: s.t, a: s.act, hp: s.b.hp, hz: s.hz.length, hits: s.stats.hits } : {}; };
    if (+ph < 3) for (let i = 0; i < 400 && !/^(slam|geyser|souls|bull|carousel|flower|choir|rings)$/.test(N.dgnPolt.sim.act); i++) window.__go(1, false);
    if (id !== 'fight') { N.dgnPolt.set(id); for (let i = 0; i < 1500 && N.dgnPolt.sim.act !== id || N.dgnPolt.sim.next; i++) window.__go(1, false); }
    if (ev) (0, eval)(ev);
  }, [id, +(o.phase || 0), +(o.seed || 7), o.eval || '']);
  await p.evaluate(() => new Promise((r) => { const ks = ['polter', 'polterG1', 'polterG2', 'hook', 'chain'], t0 = Date.now(); (function w() { if (ks.every((k) => NEU.sheetReady(NEU.sheets[k])) || Date.now() - t0 > 500) requestAnimationFrame(() => requestAnimationFrame(r)); else setTimeout(w, 15); })(); }));
  let t = 0;
  const v = await p.evaluate(() => ({ v: NEU.plat.view(), c: NEU.plat.cam(), f: NEU.dgnPolt.frame() })), S = v.v.scale;
  const clip = o.zoom ? (() => { const [z, c] = o.zoom.split('@'), [cx, cy] = (c || '320,184').split(',').map(Number), w = W / z, h = H / z, X = (cx + v.f.x - v.c.x) * S, Y = (cy + v.f.y - 8 - v.c.y) * S; return { x: Math.max(0, Math.min(W - w, X - w / 2)), y: Math.max(0, Math.min(H - h, Y - h / 2)), width: w, height: h }; })() : undefined;
  for (const T of at) { const i = await p.evaluate(([n, play]) => new Promise((r) => { const res = window.__go(n, play); requestAnimationFrame(() => requestAnimationFrame(() => r(res))); }), [T - t, !o.still]); t = T; const f = path.join(dir, String(T).padStart(5, '0') + '.png'); await p.screenshot({ path: f, clip }); shots.push(f); if (o.v) console.log(T, JSON.stringify(i)); }
} finally { await b.close(); srv.stop(); }
if (o.one) console.log(shots.join('\n'));
else {
  if (o.gif) { const w = out.replace(/\.png$/, '.webp'); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(60 / +(o.every || 15)), '-pattern_type', 'glob', '-i', dir + '/*.png', '-loop', '0', w]); console.log(w); }
  else { const c = +(o.cols || (shots.length > 6 ? 3 : shots.length > 1 ? 2 : 1)); contactSheet(shots, c, out); console.log(out); }
  fs.rmSync(dir, { recursive: true, force: true });
}
if (bad) { console.log(bad + ' page errors'); process.exitCode = 1; }
