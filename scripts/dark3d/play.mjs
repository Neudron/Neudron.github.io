/* node scripts/dark3d/play.mjs [url]  the 3D dark by hand: keys, mouse lock, Escape pause, reopening, 4 breakers, door, walk mode, switch (x2). Defaults to http://127.0.0.1:4522 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../tests/package.json', import.meta.url))('playwright-core');
const BASE = process.argv[2] || 'http://127.0.0.1:4522';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
const st = () => p.evaluate(() => { const d = NEU.dark3d; return d && { x: +d.sim.you.x.toFixed(2), z: +d.sim.you.z.toFixed(2), yaw: +d.input.yaw.toFixed(2), lit: d.sim.lit(), lock: !!document.pointerLockElement, paused: d.paused }; });
const go = async () => { await p.waitForFunction(() => window.NEU && NEU.dark3d, null, { timeout: 15000 }); await p.waitForTimeout(400); };
await p.goto(BASE + '/'); await p.waitForTimeout(1500);
console.log('before', await p.evaluate(() => document.body.className));
await p.evaluate(() => NEU.dev.run('dark')); await go();
console.log('open', await st());
await p.keyboard.down('w'); await p.waitForTimeout(500); await p.keyboard.up('w'); console.log('w', await st());
await p.keyboard.down('ArrowRight'); await p.waitForTimeout(400); await p.keyboard.up('ArrowRight'); console.log('turn', await st());
await p.keyboard.press('x'); await p.waitForTimeout(100); console.log('x', await st());
await p.mouse.click(640, 300); await p.waitForTimeout(250); console.log('click', await st());
await p.screenshot({ path: '/tmp/dark3d-play.png' });
/* Escape pauses once (even when pointer locked); resuming keeps the room open; Escape -> exit closes cleanly */
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
console.log('paused', await st(), await p.evaluate(() => [NEU.dark.paused, !!NEU.menu?.active]));
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
console.log('resumed', await st(), await p.evaluate(() => [NEU.dark.paused, !!NEU.menu?.active]));
await p.evaluate(() => NEU.dark.close()); await p.waitForTimeout(200);
console.log('closed', await p.evaluate(() => [!!NEU.dark3d, !!document.querySelector('#dk3'), document.body.className]));
/* Full story loop twice in a row */
for (const run of [1, 2]) {
  await p.evaluate(() => { NEU.dark.reset(); NEU.dark.open(); }); await go();
  await p.evaluate(() => { const s = NEU.dark3d.sim; s.place('off', 0, 0); s.restore([true, true, true, false]); s.foe.mood = 'gone'; s.you.x = 1.3 * 2.4; s.you.z = 8.5 * 2.4; NEU.dark3d.input.yaw = Math.PI / 2; });
  for (let i = 0; i < 6 && await p.evaluate(() => !!NEU.tboxOpen?.()); i++) { await p.keyboard.press('z'); await p.waitForTimeout(150); }
  await p.keyboard.press('z'); await p.waitForTimeout(350);
  console.log('run' + run + ' b4', await p.evaluate(() => [NEU.dark3d.sim.done(), document.querySelector('#dk3 .dk3__sub')?.textContent, document.querySelector('#dk3 .dk3__cue')?.textContent]));
  await p.evaluate(() => { const s = NEU.dark3d.sim; s.foe.mood = 'off'; s.you.x = 21.4 * 2.4; s.you.z = 14.5 * 2.4; NEU.dark3d.input.yaw = -Math.PI / 2; });
  await p.keyboard.press('z'); await p.waitForTimeout(2300);
  await p.keyboard.down('w'); await p.waitForTimeout(2500); await p.keyboard.up('w');
  await p.waitForFunction(() => NEU.dark.mode === 'walk', null, { timeout: 6000 });
  await p.evaluate(() => NEU.dark.warpSw());
  for (let i = 0; i < 6 && await p.evaluate(() => !!NEU.tboxOpen?.()); i++) { await p.keyboard.press('z'); await p.waitForTimeout(150); }
  await p.keyboard.press('z'); await p.waitForTimeout(250);
  console.log('run' + run + ' fixed', await p.evaluate(() => [NEU.dark.mode, NEU.dark.fixed, NEU.dark.through, document.body.className]));
  await p.evaluate(() => NEU.dark.close());
}
console.log('errors', errs); await b.close();
