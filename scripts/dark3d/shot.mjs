#!/usr/bin/env node
/* node scripts/dark3d/shot.mjs <out dir> [names...]  stills of the 3D dark, each one a staged moment. PORT = a running dev server. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(path.resolve('tests/package.json'))('playwright-core'), out = process.argv[2] || '/tmp/dk3d/shots', only = process.argv.slice(3);
/* cell x, cell z, yaw in degrees (0 north, 90 west), pitch, extra set-up */
const SHOTS = {
  start: [1.5, 13.4, 0, 0.1], ring: [2.5, 10.5, 0, 0], cross: [5, 8.5, -90, 0], wait: [14.6, 9.5, -90, 0.08], breaker: [20.6, 8.5, -90, 0],
  relay: [3.2, 7.6, 108, 0.04],
  wax: [21.05, 8.45, -90, -0.1], pillars: [1.6, 2.5, -90, 0.1], duct: [6.5, 11, 180, 0], door: [17, 14.5, -90, 0.05], clicker: [21.3, 14.5, -90, -0.35, "s.open = 1; s.thrown = [true,true,true,true]"], hole: [1.5, 13.2, 180, 0.7],
  room: [20.9, 8.9, 70, 0.02, "d.scene.ripple(); d.scene.sit(21.9*2.4, 8.5*2.4)"],
  gap: [19.7, 9.5, 8, 0.1, "d.scene.ripple(); d.scene.sit(21.9*2.4, 8.5*2.4); s.lamp.dead = 9; d.scene.fx.lamp = 0; s.place('stalk', 19.5*2.4, 8.65*2.4); s.foe.yaw = -Math.PI/2"],
  foe: [5, 8.5, -90, 0, "s.place('stalk', 8.7*2.4, 8.5*2.4); s.foe.yaw = Math.PI/2"], near: [5, 8.5, -90, 0.2, "s.place('hunt', 6.3*2.4, 8.5*2.4); s.foe.yaw = Math.PI/2; s.foe.walked = 0.5"],
  peer: [12.6, 11.5, -90, 0, "s.place('peer', 14.15*2.4, 11.5*2.4); s.foe.yaw = Math.PI/2; s.foe.t = 2"],
  hall: [12, 14.5, -90, 0, "s.lamp.dead = 9; d.scene.fx.lamp = 0; s.place('stalk', 18.5*2.4, 14.5*2.4); s.foe.yaw = Math.PI/2"],
  swing: [20.9, 14.5, -90, 0, "d.scene.swing(51.9, 1.25, 34.8, 'door', -1, 0); for (let k = 0; k < 8; k++) d.scene.draw(1/60, { yaw: d.input.yaw, pitch: 0, calm: false, bright: false }); d.scene.draw = () => {}"],
  doorstep: [21.75, 14.5, 90, -0.12, "s.open = 1; s.thrown = [true,true,true,true]"], shadow: [21.2, 14.5, 90, -0.12, "s.open = 1; s.thrown = [true,true,true,true]"],
  stand: [17.9, 14.5, -90, 0.06, "s.thrown = [true,true,true,true]; s.place('stand', 21.2*2.4, 14.5*2.4); s.foe.yaw = Math.PI/2"],
  behind: [9, 8.5, 90, 0.05, "s.place('stalk', 5.6*2.4, 8.5*2.4); s.foe.yaw = -Math.PI/2"], rushed: [9, 8.5, 90, 0.08, "s.place('hunt', 7.9*2.4, 8.5*2.4); s.foe.yaw = -Math.PI/2; s.foe.walked = 0.5"],
  caught: [12, 14.5, -90, 0, "s.place('hunt', 12.25*2.4, 14.6*2.4); s.foe.yaw = Math.PI/2; s.caught = 0.8"]
};
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', env: { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json', __NV_PRIME_RENDER_OFFLOAD: '1' }, args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); fs.mkdirSync(out, { recursive: true });
p.on('pageerror', (e) => console.log('ERR', String(e.stack).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) console.log('LOG', m.text().slice(0, 900)); });
await p.goto(`http://127.0.0.1:${process.env.PORT || 4522}/`); await p.waitForFunction(() => window.NEU && NEU.dev && NEU.keys);
await p.evaluate(async () => { const m = await import('/js/dark/index.js'); await m.open({ driven: true }); });
for (const [n, [x, z, yaw, pitch, more]] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(n)) continue;
  await p.evaluate(async ([x, z, yaw, pitch, more]) => {
    const d = NEU.dark3d, s = d.sim; d.hold(false); s.place('off', 0, 0); s.open = 0; s.lamp.dead = 0; d.scene.fx.want = 1; s.thrown = [false, false, false, false];
    d.input.yaw = yaw * Math.PI / 180; d.pitch = pitch; d.input.fwd = 0; d.scene.fx.lamp = 1; s.you.x = x * 2.4; s.you.z = z * 2.4;
    await new Promise((r) => setTimeout(r, 500));
    d.hold(true); s.t = 1.2; s.caught = 0; if (more) new Function('d', 's', more)(d, s); s.foe.d = Math.hypot(s.foe.x - s.you.x, s.foe.z - s.you.z);
    for (let k = 0; k < 40; k++) { s.t += 0.1; s.foe.held = k > 37 && s.lit() && s.foe.d < 12; d.scene.draw(0.05, { yaw: d.input.yaw, pitch, calm: false, bright: false }); }
  }, [x, z, yaw, pitch, more]);
  await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${n}.png` });   /* the wait: or it is one of the 40 frames before the last */
}
console.log(JSON.stringify(await p.evaluate(() => NEU.dark3d.scene.info()))); await b.close();
