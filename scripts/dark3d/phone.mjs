/* node scripts/dark3d/phone.mjs [url] [out dir]  the dark on a phone, upright and on its side, with real touches: stick and look at once,
   the edge of the stick runs, HIT on a breaker, LAMP, pause and back, the door, then walk mode onto the switch. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../tests/package.json', import.meta.url))('playwright-core');
const URL_ = process.argv[2] || 'http://127.0.0.1:4522', out = process.argv[3] || '/tmp/dk3d/phone', bad = []; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
async function phone(name, width, height) {
  const c = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage(), cdp = await c.newCDPSession(p);
  const want = (what, yes) => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${name}: ${what}`); if (!yes) bad.push(name + ': ' + what); };
  p.on('pageerror', (e) => bad.push(name + ' ' + String(e.stack).slice(0, 300)));
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
  const mid = (sel) => p.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height] : null; }, sel);
  const tap = async (sel) => { const [x, y] = await mid(sel); await touch('touchStart', [9, x, y]); await p.waitForTimeout(90); await touch('touchEnd'); await p.waitForTimeout(250); };
  const st = () => p.evaluate(() => { const d = NEU.dark3d; return { x: d.sim.you.x, z: d.sim.you.z, yaw: d.input.yaw, pitch: d.pitch, v: d.sim.you.speed, lit: d.sim.lit(), done: d.sim.done(), paused: d.paused, ctx: NEU.touch.context() }; });
  const hush = () => p.evaluate(() => { for (let i = 0; i < 12 && NEU.tboxOpen(); i++) NEU.talk.close ? NEU.talk.close() : NEU.talk.ff(); });
  const shot = (n) => p.screenshot({ path: `${out}/${name}-${n}.png` });
  await p.goto(URL_ + '/'); await p.waitForFunction(() => window.NEU && NEU.dev && NEU.dark && NEU.touch); await p.waitForTimeout(1200);
  await p.evaluate(() => { NEU.dark.reset(); NEU.dark.open(); }); await p.waitForFunction(() => NEU.dark3d); await p.waitForTimeout(600); await hush(); await p.waitForTimeout(300);
  let a = await st(); want('the controls of the dark are up', a.ctx === 'dark' && !!(await mid('.nt__stick')));
  for (const s of ['.nt__btn--a', '.nt__btn--b', '.nt__btn--x']) { const m = await mid(s); want(s + ' is 48 px or more and on the screen', m && m[2] >= 48 && m[3] >= 48 && m[0] + m[2] / 2 <= width && m[1] + m[3] / 2 <= height); }
  await shot('room');
  const [sx, sy, sw] = await mid('.nt__stick'), lx = width * 0.62, ly = height * 0.45;
  /* in the long corridor, so a wall does not stop it */
  const long = () => p.evaluate(() => { const d = NEU.dark3d; d.sim.you.x = 17 * 2.4; d.sim.you.z = 10.5 * 2.4; d.input.yaw = -Math.PI / 2; });
  await long(); await p.waitForTimeout(60); a = await st();
  await touch('touchStart', [1, sx, sy]); await touch('touchStart', [1, sx, sy], [2, lx, ly]);
  for (let k = 1; k <= 12; k++) { await touch('touchMove', [1, sx, sy - sw * 0.3 * Math.min(1, k / 3)], [2, lx - k * 4, ly + k]); await p.waitForTimeout(40); }
  let s = await st(); want('stick and look at the same time', Math.hypot(s.x - a.x, s.z - a.z) > 0.5 && s.yaw > a.yaw + 0.2 && s.pitch < a.pitch); want('inside the ring it walks', s.v > 1 && s.v < 2.4);
  await long();
  await touch('touchMove', [1, sx, sy - sw * 0.5], [2, lx - 48, ly + 12]); await p.waitForTimeout(350); s = await st(); want('at the edge it runs', s.v > 2.8);
  await touch('touchEnd'); await p.waitForTimeout(250); a = await st(); await p.waitForTimeout(250); s = await st(); want('let go: it stands', Math.hypot(s.x - a.x, s.z - a.z) < 0.05);
  await tap('.nt__btn--b'); s = await st(); want('LAMP puts it out', !s.lit); await shot('dark'); await tap('.nt__btn--b'); want('and on', (await st()).lit);
  await long(); const J = '.nt__btn--x', [jx, jy] = await mid(J); await touch('touchStart', [9, jx, jy]); await p.waitForTimeout(200); want('JUMP leaves the floor', await p.evaluate(() => NEU.dark3d.sim.you.y > 0.1)); await touch('touchEnd');
  await p.evaluate(() => { const s = NEU.dark3d.sim; s.place('off', 0, 0); s.you.x = 7.6 * 2.4; s.you.z = 5.5 * 2.4; s.you.y = 0.8; NEU.dark3d.input.yaw = 0; }); await p.waitForTimeout(500); await shot('crates');
  await p.evaluate(() => { const s = NEU.dark3d.sim; s.place('off', 0, 0); s.you.x = 40.3 * 2.4; s.you.z = 5.5 * 2.4; s.you.y = 0; NEU.dark3d.input.yaw = -Math.PI / 2; NEU.dark3d.pitch = 0; }); await p.waitForTimeout(300); await shot('breaker');
  await tap('.nt__btn--a'); want('HIT breaks the wax', (await st()).done === 1); await shot('hit');
  await tap('.nt__top .nt__chip'); s = await st(); want('pause opens the menu', s.paused && await p.evaluate(() => !!NEU.menu.active)); await shot('pause');
  await p.getByRole('button', { name: /continue|resume/i }).first().tap(); await p.waitForTimeout(500); await hush(); want('and back', !(await st()).paused);
  await p.evaluate(() => { const s = NEU.dark3d.sim; s.restore([true, true, true, true]); s.place('stand', 39.5 * 2.4, 15.5 * 2.4); s.you.x = 35.8 * 2.4; s.you.z = 15.5 * 2.4; NEU.dark3d.input.yaw = -Math.PI / 2; }); await p.waitForTimeout(700); await shot('stand');
  await p.evaluate(() => { const s = NEU.dark3d.sim; s.place('off', 0, 0); s.lamp.dead = 0; s.you.x = 40.3 * 2.4; s.you.z = 15.5 * 2.4; }); await p.waitForTimeout(200);
  await tap('.nt__btn--a'); await p.waitForTimeout(2300); await shot('door'); await touch('touchStart', [1, sx, sy - sw * 0.3]); await p.waitForFunction(() => NEU.dark.mode === 'walk', null, { timeout: 9000 }); await touch('touchEnd');
  await p.waitForTimeout(700); await hush(); await p.waitForTimeout(400); await shot('walk'); want('out on the page with the walking pad', await p.evaluate(() => NEU.touch.context() === 'walk'));
  /* to the switch by thumb: aim the stick at it until it is reached */
  const to = await mid('#lightsToggle'), [wx, wy, ww] = await mid('.nt__stick'), at = [width / 2, height * 0.46];
  const go = async (dx, dy, px) => { if (px < 8) return; await touch('touchStart', [1, wx + dx * ww * 0.3, wy + dy * ww * 0.3]); await p.waitForTimeout(px / 210 * 1000); await touch('touchEnd'); await p.waitForTimeout(80); };
  await go(Math.sign(to[0] - at[0]), 0, Math.abs(to[0] - at[0])); await go(0, Math.sign(to[1] - at[1]), Math.abs(to[1] - at[1])); await shot('switch');
  await tap('.nt__btn--a'); want('the switch takes the clicker', await p.evaluate(() => NEU.dark.fixed));
  await c.close();
}
await Promise.all([phone('upright', 390, 844), phone('side', 844, 390)]);
console.log('\nproblems', bad); await b.close(); process.exit(bad.length ? 1 : 0);
