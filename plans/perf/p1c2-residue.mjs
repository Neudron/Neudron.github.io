/* p1c2-residue.mjs — P1-35 targeted timings (before/after). Run: node plans/perf/p1c2-residue.mjs
   Boots the real page once; medians over repeated in-page timings. */
import fs from 'node:fs';
import { chromium } from '../../tests/node_modules/playwright-core/index.mjs';
import { startServer } from '../../tests/lib/serve.mjs';
const ROOT = new URL('../..', import.meta.url).pathname;
const CAND = ['/home/neu/.cache/puppeteer/chrome/linux-131.0.6778.204/chrome-linux64/chrome','/home/neu/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell','/home/neu/.cache/ms-playwright/chromium-1148/chrome-linux/chrome'];
const EXE = process.env.NEU_CHROME || CAND.find(p => fs.existsSync(p));
const ARGS = EXE.includes('headless_shell') ? ['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader','--autoplay-policy=no-user-gesture-required'] : ['--use-angle=vulkan','--ignore-gpu-blocklist','--enable-gpu','--disable-dev-shm-usage','--no-sandbox','--autoplay-policy=no-user-gesture-required'];
const server = await startServer(ROOT);
const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ARGS });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.protocol === 'data:' || u.protocol === 'blob:' || u.hostname === '127.0.0.1') return r.continue(); return r.abort(); });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0,160)));
await page.goto(server.url + '/', { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => document.body.classList.contains('is-ready') && window.NEU && NEU.engine && NEU.danmaku, null, { timeout: 90000 });
const med = a => { const s=[...a].sort((x,y)=>x-y); return s.length ? +s[s.length>>1].toFixed(3) : null; };
const out = { load1m: +fs.readFileSync('/proc/loadavg','utf8').split(' ')[0] };
// 1. assist replan (danmaku.ts assist, forced replan every call, 200 bullets)
out.assist200 = await page.evaluate(() => {
  const dm = NEU.danmaku, box = { AX: 0, AY: 0, AW: 320, AH: 240 };
  let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const bullets = Array.from({length:200}, () => ({ x: rnd()*320, y: rnd()*240, vx: (rnd()-0.5)*120, vy: (rnd()-0.5)*120, r: 4 }));
  const F = { x: 160, y: 120, auto: null, dashCd: 0 };
  dm.assist(F, bullets, box);
  const ts = [];
  for (let i = 0; i < 120; i++) { F.auto.t = 99; const t0 = performance.now(); dm.assist(F, bullets, box); ts.push(performance.now() - t0); }
  return ts;
});
out.assist200MedianMs = med(out.assist200); out.assist200MaxMs = +Math.max(...out.assist200).toFixed(3); delete out.assist200;
// 2+3. room switches (destroyRootChildren path lives in enter/dropRoomTex), cold d1 chunk enter
await page.evaluate(() => { window.NEU.act4.install(); });
const sw = await page.evaluate(async () => {
  const E = NEU.engine, seq = [['a1_clearing','default'],['b1_throne','south'],['d1_street','stall']];
  const per = {};
  for (let k = 0; k < 6; k++) for (const [room, spawn] of seq) {
    const t0 = performance.now(); E.enter(room, spawn); const dt = performance.now() - t0;
    (per[room] = per[room] || []).push(dt);
    await new Promise(r => setTimeout(r, 120));
  }
  return per;
});
out.roomSwitchMedianMs = {}; for (const k in sw) out.roomSwitchMedianMs[k] = med(sw[k]);
// chunk bake longtasks after cold d1 enter
out.d1Long = await page.evaluate(() => new Promise(res => {
  const long = []; let obs = null;
  try { obs = new PerformanceObserver(l => { for (const e of l.getEntries()) long.push(+e.duration.toFixed(2)); }); obs.observe({ entryTypes: ['longtask'] }); } catch (e) {}
  NEU.engine.enter('a1_clearing', 'default');
  setTimeout(() => { NEU.engine.enter('d1_street', 'stall'); }, 300);
  setTimeout(() => { if (obs) obs.disconnect(); res(long); }, 3300);
}));
// 4. hero idle rAF cadence on home (back to top page state: leave engine)
await page.evaluate(() => { try { NEU.engine.leave(); } catch (e) {} });
await page.waitForTimeout(500);
out.heroIdle = await page.evaluate(() => new Promise(res => {
  let n = 0; const t0 = performance.now();
  (function f() { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res({ callbacks: n, perSec: +(n/3).toFixed(1) }); })();
}));
console.log(JSON.stringify(out, null, 1));
await browser.close().catch(() => {}); await server.close().catch(() => {});
