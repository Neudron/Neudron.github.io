/* What the fight costs in a real browser at 1080p: node scripts/polt/perf.mjs [phase=1] [seconds=8] [nobot]. Dev server: PORT=4511 node scripts/dev.mjs
   Prints the frame times of the running game with the Bot tier playing, and what one of its decisions takes. */
import { createRequire } from 'node:module';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core'), [ph = '1', secs = '8'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.addInitScript(() => { window.EventSource = class { addEventListener() {} close() {} }; });
await p.goto(`http://127.0.0.1:${process.env.PORT || 4511}/?dev=${encodeURIComponent('tp d10')}`, { waitUntil: 'load' });
await p.waitForFunction(() => window.NEU && NEU.activeMinigame === 'plat' && NEU.gfx && NEU.dgnPolt, null, { timeout: 20000 });
const r = await p.evaluate(async ([ph, secs, bot]) => {
  const N = NEU, L = N.plat.level0(), q = (a, f) => +([...a].sort((x, y) => x - y)[Math.floor(a.length * f)] ?? 0).toFixed(2), stat = (a) => ({ mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), p95: q(a, 0.95), max: q(a, 0.999) });
  N.save.give('boss_key'); N.cheat = { god: true }; N.talk = () => {}; N.dgnPolt.begin(ph); N.dgnPolt.autoplay = bot;
  const think = [], work = [], gap = [], D = N.dgnPolt, own = N.plat.level0(), was = own.assist, tick = N.plat.tick;
  own.assist = function (k) { const t = performance.now(), o = was.call(own, k); think.push(performance.now() - t); return o; };
  await new Promise((ok) => setTimeout(ok, 1500)); think.length = 0;
  let last = performance.now(); const end = last + secs * 1000;
  await new Promise((ok) => requestAnimationFrame(function f(t) { const n = performance.now(); gap.push(n - last); last = n; n < end ? requestAnimationFrame(f) : ok(); }));
  return { frames: gap.length, fps: +(1000 / (gap.reduce((x, y) => x + y, 0) / gap.length)).toFixed(1), frameMs: stat(gap), botMs: stat(think), decisions: think.length };
}, [+ph, +secs, process.argv[4] !== 'nobot']);
console.log(JSON.stringify(r)); await b.close();
