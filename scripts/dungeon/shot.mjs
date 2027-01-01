/* A picture of the dungeon out of the real game, real browser, GPU on.
   node scripts/dungeon/shot.mjs d3 [d4 113,68 ...]     zones or tiles the hero stands on (feet on the bottom of it); "all" = d0..d10
     --open    every floor, valve and gate open, all stands lit    --fresh  a new save (the default)    --dead  after the Polterghast
     --grey    also a grey copy, to see whether hero, foe, hazard and footing keep apart without colour
     --size 1920x1080   --wait 1500 (ms before the picture)   --out dir   --port 4512 (this tree's dev server if it runs there, else one of its own)   --keep  leave the hero light, cues and HUD as they are
   Prints per picture: the file, the zone, where the hero stands, errors of the page, frame times (median, slowest 5%). */
import fs from 'node:fs';
import path from 'node:path';
import { FLAGS_OPEN } from './flags.mjs';
import { ensureDevServer } from '../lib/shot.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, has = (k) => a.includes('--' + k);
const valued = new Set(['size', 'wait', 'out', 'port']), spots = a.filter((s, i) => !s.startsWith('--') && !(a[i - 1]?.startsWith('--') && valued.has(a[i - 1].slice(2))));
const list = spots.flatMap((s) => (s === 'all' ? Array.from({ length: 11 }, (_, i) => 'd' + i) : [s])), [vw, vh] = opt('size', '1280x720').split('x').map(Number);
const out = path.resolve(opt('out', ROOT + '/plans/dungeon-mage/shots/game')); fs.mkdirSync(out, { recursive: true });
if (!list.length) { console.log('which zone? d0..d10, x,y or all'); process.exit(1); }
const srv = await ensureDevServer(opt('port', process.env.PORT || 4512)), base = `http://127.0.0.1:${srv.port}/`;

const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
const c = await b.newContext({ viewport: { width: vw, height: vh } }), p = await c.newPage(), errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
await p.goto(base + '?dev=' + encodeURIComponent('tp d0'), { waitUntil: 'load' });
await p.waitForFunction(() => window.NEU && NEU.gfx && NEU.plat && NEU.plat.running() && NEU.dungeon.targets, null, { timeout: 20000 });
await p.evaluate(({ flags, dead }) => {
  for (const k of flags) NEU.save.flag(k, 1);
  if (dead) { NEU.save.give('boss_key'); NEU.save.flag('polt_dead', 1); }
  document.querySelectorAll('.sett__btn,.sans,#neuStudio,.alpha').forEach((e) => { e.style.visibility = 'hidden'; });
}, { flags: has('open') || has('dead') ? FLAGS_OPEN : [], dead: has('dead') });
for (const id of list) {
  errs.length = 0;
  await p.evaluate((s) => {
    const P = NEU.plat, at = s.split(',').map(Number);
    P.open(at.length === 2 ? 'd0' : s);
    if (at.length === 2) { const h = P.hero(); h.x = (at[0] + 0.5) * 16; h.y = (at[1] + 1) * 16; h.vx = h.vy = 0; P.step(1 / 60, {}); P.snap(); }
    window.__ft = []; let last = performance.now(); const run = (t) => { __ft.push(t - last); last = t; if (__ft.length < 2000) requestAnimationFrame(run); }; requestAnimationFrame(run);
  }, id);
  await p.waitForTimeout(+opt('wait', 1500));
  const file = path.join(out, id.replace(',', '-') + (has('open') ? '-open' : has('dead') ? '-dead' : '') + '.png'); await p.screenshot({ path: file });
  if (has('grey')) { await p.evaluate(() => { document.documentElement.style.filter = 'grayscale(1)'; }); await p.screenshot({ path: file.replace('.png', '-grey.png') }); await p.evaluate(() => { document.documentElement.style.filter = ''; }); }
  const s = await p.evaluate(() => { const h = NEU.plat.hero(), f = __ft.slice(5).sort((x, y) => x - y); return { zone: NEU.dungeon.here(), tile: [+(h.x / 16).toFixed(1), +(h.y / 16).toFixed(1)], cam: NEU.plat.cam(), view: NEU.plat.view(), ms: [f[f.length >> 1], f[Math.floor(f.length * 0.95)]].map((v) => +(v || 0).toFixed(1)) }; });
  console.log(file, s.zone, 'hero', s.tile.join(','), 'cam', Math.round(s.cam.x / 16 * 10) / 10 + ',' + Math.round(s.cam.y / 16 * 10) / 10, s.view.scale + 'x', s.view.w + 'x' + s.view.h, 'ms', s.ms.join('/'), errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : '');
}
} finally { await b.close(); srv.stop(); }
