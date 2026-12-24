/* Look at the exo fight. One browser, a dev server on PORT (default 4501), everything stepped by hand so frames are exact.
   node scripts/exo/shot.mjs thanatos.charge                        a contact sheet: 12 frames, 20 ticks apart, bot playing
   node scripts/exo/shot.mjs ares.nuke --at 40,80,120 --lv 1 --seed 3 --hard .5 --size 1920x1080 --zoom 3@640,300 --out /tmp/x.png
   node scripts/exo/shot.mjs fight:ares --act 4 --every 60 --n 20   the fight itself
   --one = full frames in separate files instead of a sheet; --eval "js" runs in the page first; --gif = an animated webp */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const ROOT = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core');
const A = process.argv.slice(2), id = A[0], o = {}; for (let i = 1; i < A.length; i++) if (A[i].startsWith('--')) o[A[i].slice(2)] = A[i + 1] && !A[i + 1].startsWith('--') ? A[++i] : '1';
const [W, H] = (o.size || '1280x720').split('x').map(Number), port = o.port || process.env.PORT || 4501;
const at = o.at ? o.at.split(',').map(Number) : Array.from({ length: +(o.n || 12) }, (_, i) => +(o.from || 60) + i * +(o.every || 20));
const out = o.out || '/tmp/exo-' + id.replace(/\W/g, '-') + '.png';
const b = await chromium.launch({ executablePath: process.env.CHROME || process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H } }); let bad = 0;
await p.addInitScript(() => { window.EventSource = class { addEventListener() {} close() {} }; });
p.on('pageerror', (e) => { bad++; if (bad < 6) console.log('PAGE ERROR', String(e.stack || e).slice(0, 400)); });
p.on('console', (m) => { if (m.type() === 'error' && bad++ < 6) console.log('CONSOLE', m.text().slice(0, 300)); });
const q = new URLSearchParams({ dev: 'reset ' + (o.scene || 'exo'), bot: '1', god: '1', seed: o.seed || '1', lv: o.lv || '0', hard: o.hard || '0.33' }); if (id !== 'select') q.set('exo', id); if (o.act) q.set('act', o.act); if (o.nobot) q.delete('bot');
await p.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: 'load' });
await p.waitForFunction((n) => window.NEU && NEU.gfx && NEU.gfx[n] && NEU.gfx[n].host().mode !== 'off', o.scene || 'exo', { timeout: 20000 });
await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});   /* every sheet is in before frame 1 */
/* take the clock: the page's own loop stops, we step */
await p.evaluate(async (n) => { await document.fonts.ready; const h = NEU.gfx[n].host(); window.__h = h; window.__step = h.step.bind(h); h.step = () => {}; document.querySelectorAll('.sett__btn,.sans,#neuStudio').forEach((e) => { e.style.visibility = 'hidden'; }); }, o.scene || 'exo');
for (let i = 0; i < 150 && await p.evaluate(() => { __step(1 / 60); return !!__h.sim && __h.sim.t === 0; }); i++) await p.waitForTimeout(100);   /* the host holds the fight until its sheets are in */
if (o.eval) await p.evaluate(o.eval);
const shots = []; let t = 0;
const clip = o.zoom ? (() => { const [z, c] = o.zoom.split('@'), [cx, cy] = (c || `${W / 2},${H / 2}`).split(',').map(Number), w = W / z, h = H / z; return { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: Math.max(0, Math.min(H - h, cy - h / 2)), width: w, height: h }; })() : undefined;
const dir = fs.mkdtempSync('/tmp/exo-shot-');
for (const T of at) {
  const info = await p.evaluate(([n]) => { for (let i = 0; i < n; i++) window.__step(1 / 60); const s = __h.sim; return s ? { t: s.t, a: s.cur && s.cur.id, ph: s.phase, hz: s.hz.length, hits: s.stats.hits } : {}; }, [T - t]); t = T;
  const f = path.join(dir, String(T).padStart(5, '0') + '.png'); await p.screenshot({ path: f, clip }); shots.push(f);
  if (o.v) console.log(T, JSON.stringify(info));
}
await b.close();
if (o.one) console.log(shots.join('\n'));
else if (o.gif) { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(60 / +(o.every || 20)), '-pattern_type', 'glob', '-i', dir + '/*.png', '-loop', '0', out.replace(/\.png$/, '.webp')]); console.log(out.replace(/\.png$/, '.webp')); }
else { const c = +(o.cols || (shots.length > 6 ? 3 : shots.length > 1 ? 2 : 1)); execFileSync('montage', [...shots, '-tile', c + 'x', '-geometry', (shots.length > 1 ? Math.round(1920 / c) + 'x' : '') + '+4+4', '-background', '#222', out]); console.log(out); }
if (bad) { console.log(bad + ' page errors'); process.exitCode = 1; }
