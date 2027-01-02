/* node scripts/dark3d/play.mjs  the 3D dark by hand: keys, mouse lock, Escape, reopening, the door. Needs PORT=4522 node scripts/dev.mjs */
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../tests/package.json', import.meta.url))('playwright-core');
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
const st = () => p.evaluate(() => { const d = NEU.dark3d; return d && { x: +d.sim.you.x.toFixed(2), z: +d.sim.you.z.toFixed(2), yaw: +d.input.yaw.toFixed(2), lit: d.sim.lit(), lock: !!document.pointerLockElement }; });
const go = async () => { await p.waitForFunction(() => window.NEU && NEU.dark3d, null, { timeout: 15000 }); await p.waitForTimeout(500); };
await p.goto('http://127.0.0.1:4522/'); await p.waitForTimeout(2500); console.log('before', await p.evaluate(() => document.body.className)); await p.goto('http://127.0.0.1:4522/?dev=dark3d'); await go(); console.log('open', await st());
await p.keyboard.down('w'); await p.waitForTimeout(700); await p.keyboard.up('w'); console.log('w', await st());
await p.keyboard.down('ArrowRight'); await p.waitForTimeout(500); await p.keyboard.up('ArrowRight'); console.log('turn', await st());
await p.keyboard.press('x'); await p.waitForTimeout(100); console.log('x', await st());
await p.mouse.click(640, 300); await p.waitForTimeout(300); console.log('click', await st());
await p.screenshot({ path: '/tmp/dark3d-play.png' });
await p.keyboard.press('Escape'); await p.waitForTimeout(400); console.log('kernel', await p.evaluate(() => [NEU.kernel.current(), NEU.activeMinigame, [...document.querySelectorAll('body > div:not([hidden])')].filter((e) => getComputedStyle(e).position === 'fixed').map((e) => e.id || e.className).join()])); console.log('esc', await st(), await p.evaluate(() => [!!document.querySelector('#dk3'), document.body.classList.contains('is-playing')]));
await p.evaluate(() => NEU.dev.run('dark3d')); await go(); console.log('again', await st());
await p.evaluate(() => { const s = NEU.dark3d.sim; s.thrown = [true, true, true, false]; s.place('roam', 8, 8); s.foe.mood = 'gone'; s.you.x = 1.3 * 2.4; s.you.z = 8.5 * 2.4; NEU.dark3d.input.yaw = Math.PI / 2; }); await p.keyboard.press('z'); await p.waitForTimeout(300); console.log('breaker 4', await p.evaluate(() => [NEU.dark3d.sim.done(), document.querySelector('#dk3 p').textContent]));
await p.evaluate(() => { const s = NEU.dark3d.sim; s.place('off', 0, 0); s.you.x = 21.4 * 2.4; s.you.z = 14.5 * 2.4; NEU.dark3d.input.yaw = -Math.PI / 2; }); await p.keyboard.press('z'); await p.waitForTimeout(2300); await p.keyboard.down('w'); await p.waitForTimeout(2600); await p.keyboard.up('w'); console.log('through', await p.evaluate(() => [NEU.dark3d && 'still open', !!document.querySelector('#dk3'), document.body.className]));
console.log('errors', errs); await b.close();
