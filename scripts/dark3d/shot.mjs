#!/usr/bin/env node
/* node scripts/dark3d/shot.mjs <out dir> [names...]  stills of the 3D dark, each one a staged moment. PORT = a running dev server. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(path.resolve('tests/package.json'))('playwright-core'), out = process.argv[2] || '/tmp/dk3d/shots', only = process.argv.slice(3);
/* cell x, cell z, yaw in degrees (0 north, 90 west), pitch, extra set-up */
const FOE = (mood, x, z, yaw = 'Math.PI/2', more = '') => `s.place('${mood}', ${x}*2.4, ${z}*2.4); s.foe.yaw = ${yaw}; ${more}`, ALL = 's.thrown = [true,true,true,true];', DARK = 's.lamp.dead = 9; d.scene.fx.lamp = 0;';
const SHOTS = {
  start: [21.2, 15.5, 90, 0.1], hole: [20.8, 15.5, 90, 0.75], hall: [17.2, 10.5, -90, 0], grown: [17.2, 10.5, -90, 0.1, ALL], sign: [21.5, 12.6, 0, 0.05],
  wait: [31.4, 5.5, -90, 0.06], breaker: [39.6, 5.5, -90, 0], room: [39.4, 5.6, 78, 0.02, 'd.scene.ripple();'], chairs: [34.4, 3.9, -115, -0.1],
  crates: [10.5, 6.6, 62, 0], onto: [6.5, 4.5, 90, 0], high: [4.5, 6.9, 0, 0], cell: [3.9, 8.5, 130, 0], water: [12.6, 21.5, 122, -0.12], stones: [10.5, 24.5, 90, -0.3], island: [2.5, 26.6, -115, -0.05],
  relay: [35.5, 25.4, -90, 0.04], grille: [31.5, 9.5, 180, 0], vent: [13.6, 15.5, 90, 0], door: [30.5, 15.5, -90, 0.05], clicker: [40.3, 15.5, -90, -0.35, ALL + 's.open = 1;'], doorstep: [40.75, 15.5, 90, -0.12, ALL + 's.open = 1;'],
  foe: [17.4, 10.5, -90, 0, FOE('stalk', 21.2, 10.5)], near: [17.4, 10.5, -90, 0.2, FOE('hunt', 18.7, 10.5, 'Math.PI/2', 's.foe.walked = 0.5')], old: [17.4, 10.5, -90, 0.1, ALL + FOE('stalk', 19.6, 10.5)],
  hang: [21.5, 13.4, 0, 0, FOE('stand', 21.5, 11.5, '0', 's.foe.yaw = Math.PI; s.foe.hang = true')], crawl: [13.6, 15.5, 90, 0, FOE('hunt', 11.6, 15.5, '-Math.PI/2', 's.foe.flat = true; s.foe.walked = 0.4')],
  peer: [12.9, 15.5, -90, 0, FOE('peer', 15.25, 15.5, 'Math.PI/2', 's.foe.t = 2')], wade: [10.5, 24.5, 60, -0.25, FOE('stalk', 9.1, 23.5, '-Math.PI/2', 's.foe.y = -1.6')],
  lolls: [17.4, 10.5, -90, 0.1, FOE('stalk', 19.2, 10.5)], cross: [20.4, 15.5, 90, 0, FOE('cross', 15.6, 15.5, '0', 's.foe.flat = true; s.foe.walked = 0.4')],
  stand: [35, 15.5, -90, 0.06, ALL + FOE('stand', 39.5, 15.5)], behind: [20, 10.5, 90, 0.05, FOE('stalk', 17, 10.5, '-Math.PI/2')], lost: [30.5, 15.5, -90, 0, DARK + FOE('stalk', 36.5, 15.5)],
  caught: [17.5, 10.5, -90, 0, FOE('hunt', 17.8, 10.55, 'Math.PI/2', 's.caught = 0.8; d.scene.fx.face = true; d.scene.fx.drag = false')], drag: [17.5, 10.5, -90, 0, FOE('hunt', 18.33, 10.5, 'Math.PI/2', 's.caught = 1.5; d.scene.fx.face = false; d.scene.fx.drag = true')],
  pulled: [12.5, 15.5, 90, 0, FOE('hunt', 11.67, 15.5, '-Math.PI/2', 's.caught = 1.5; d.scene.fx.face = false; d.scene.fx.drag = true')],
  swing: [40.3, 15.5, -90, 0, "d.scene.swing(40.9*2.4, 1.25, 15.5*2.4, 'door', -1, 0); for (let k = 0; k < 8; k++) d.scene.draw(1/60, { yaw: d.input.yaw, pitch: 0, calm: false, bright: false }); d.scene.draw = () => {}"]
};
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', env: { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json', __NV_PRIME_RENDER_OFFLOAD: '1' }, args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); fs.mkdirSync(out, { recursive: true });
p.on('pageerror', (e) => console.log('ERR', String(e.stack).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) console.log('LOG', m.text().slice(0, 900)); });
await p.goto(`http://127.0.0.1:${process.env.PORT || 4522}/`); await p.waitForFunction(() => window.NEU && NEU.dev && NEU.keys);
await p.evaluate(async () => { const m = await import('/js/dark/index.js'); await m.open({ driven: true }); });
for (const [n, [x, z, yaw, pitch, more]] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(n)) continue;
  await p.evaluate(async ([x, z, yaw, pitch, more, high]) => {
    const d = NEU.dark3d, s = d.sim; d.hold(false); s.place('off', 0, 0); s.caught = 0; s.open = 0; s.broken.fill(false); d.scene.fx.fade = 0; d.scene.fx.drag = false; s.you.air = false; s.lamp.dead = 0; d.scene.fx.want = 1; s.thrown = [false, false, false, false];
    d.input.yaw = yaw * Math.PI / 180; d.pitch = pitch; d.input.fwd = 0; d.scene.fx.lamp = 1; s.you.x = x * 2.4; s.you.z = z * 2.4; s.you.y = high;
    await new Promise((r) => setTimeout(r, 500));
    d.hold(true); s.t = 1.2; s.caught = 0; if (more) new Function('d', 's', more)(d, s); s.foe.d = Math.hypot(s.foe.x - s.you.x, s.foe.z - s.you.z);
    for (let k = 0; k < 40; k++) { s.t += 0.1; s.foe.held = k > 37 && s.lit() && s.foe.d < 12; d.scene.draw(0.05, { yaw: d.input.yaw, pitch, calm: false, bright: false }); }
  }, [x, z, yaw, pitch, more, { high: 1.9, onto: 1.5, stones: 0.2, wade: 0.2 }[n] || 0]);
  await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${n}.png` });   /* the wait: or it is one of the 40 frames before the last */
}
console.log(JSON.stringify(await p.evaluate(() => NEU.dark3d.scene.info()))); await b.close();
