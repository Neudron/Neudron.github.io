/* Film the real page in real time, picture and sound: node scripts/exo/film.mjs <out.webm> <WxH> <seconds> "<url query>" ["js run once the scene is up"] ["js run every 200 ms, may return 'stop'"]
   The picture is the tab itself, DOM text boxes and all (CANVAS=1: only the game's Pixi canvas); the sound is every AudioContext the page opens, mixed. */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const ROOT = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core');
const [out, size, secs, query, once, every] = process.argv.slice(2), [W, H] = size.split('x').map(Number), port = process.env.PORT || 4501;
const b = await chromium.launch({ executablePath: process.env.CHROME || process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--auto-accept-this-tab-capture'] });
const p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', (e) => console.log('PAGE ERROR', String(e.stack || e).slice(0, 300)));
await p.addInitScript(() => {
  window.EventSource = class { addEventListener() {} close() {} };
  const C = AudioNode.prototype.connect, taps = window.__taps = [], tap = new WeakMap();
  AudioNode.prototype.connect = function (to, ...a) {
    if (to instanceof AudioDestinationNode && !window.__mixing) { let d = tap.get(this.context); if (!d) { d = this.context.createMediaStreamDestination(); tap.set(this.context, d); taps.push(d.stream); window.__addTap && window.__addTap(d.stream); } C.call(this, d); }
    return C.call(this, to, ...a);
  };
});
await p.goto(`http://127.0.0.1:${port}/?${query}`, { waitUntil: 'load' });
for (let i = 0; i < 80; i++) { if (await p.evaluate(() => !!(window.NEU && NEU.gfx && NEU.gfx.mounted)).catch(() => false)) break; await p.waitForTimeout(150); }
await p.mouse.click(5, 5); await p.waitForTimeout(400);
if (once) await p.evaluate(once);
const fd = fs.openSync(out, 'w'); await p.exposeFunction('__chunk', (s) => { fs.writeSync(fd, Buffer.from(s, 'base64')); });
await p.evaluate(async (canvas) => {
  const M = new AudioContext(), dest = M.createMediaStreamDestination(); window.__mixing = false;
  window.__addTap = (s) => M.createMediaStreamSource(s).connect(dest); window.__taps.forEach(window.__addTap);
  const hush = M.createConstantSource(), g = M.createGain(); g.gain.value = 0; hush.connect(g); g.connect(dest); hush.start();   /* keeps the track running through silence */
  const v = canvas ? NEU.gfx.renderer.canvas.captureStream(60) : await navigator.mediaDevices.getDisplayMedia({ preferCurrentTab: true, audio: false, video: { frameRate: 60, width: innerWidth, height: innerHeight } }), st = new MediaStream([...v.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const r = window.__rec = new MediaRecorder(st, { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 24e6, audioBitsPerSecond: 192e3 });
  let q = Promise.resolve(); window.__done = new Promise((ok) => { r.onstop = () => q.then(ok); });
  r.ondataavailable = (e) => { q = q.then(async () => { const u = new Uint8Array(await e.data.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); await window.__chunk(btoa(s)); }); };
  r.start(1000);
}, !!process.env.CANVAS);
const t0 = Date.now(); while (Date.now() - t0 < +secs * 1000) { if (every && await p.evaluate(every) === 'stop') break; await p.waitForTimeout(200); }
await p.evaluate(async () => { window.__rec.stop(); await window.__done; });
fs.closeSync(fd); await b.close(); console.log(out, ((Date.now() - t0) / 1000).toFixed(1) + 's', (fs.statSync(out).size / 1e6).toFixed(1) + 'MB');
