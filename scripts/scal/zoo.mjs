/* Look at one part of the Calamitas picture without the fight: your calls, drawn frame-exact by the real pipeline on a 960x540 world at 2x.
   node scripts/scal/zoo.mjs --draw "s.beams.ray(200,120,760,420,12,{grow:Math.min(1,n/16),mouth:true,splash:true})" --at 4,16,40,90 --out /tmp/x.png
   In --draw (or --file x.js, the same body): s = the renderer (s.beams, s.marks, s.shots, s.witch, s.cast, s.fx, s.event(name,x,y,n)), n = tick, t = seconds, f = the look (set f.ph, f.rage, f.dark, f.still...), sheets = NEU-free.
   --zoom 4@480,270 (factor @ world px)   --ph 0..3   --one   --cols 2   --ms = JS cost per frame   the box is x 130..830, y 40..500. Needs the dev server on 4530 (--port). */
import path from 'node:path'; import fs from 'node:fs'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { build } from 'esbuild';
const ROOT = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core');
const A = process.argv.slice(2), o = {}; for (let i = 0; i < A.length; i++) if (A[i].startsWith('--')) o[A[i].slice(2)] = A[i + 1] && !A[i + 1].startsWith('--') ? A[++i] : '1';
const at = o.at ? o.at.split(',').map(Number) : [10, 30, 60, 90], out = o.out || '/tmp/scal-zoo.png', body = o.file ? fs.readFileSync(o.file, 'utf8') : o.draw || '';
const js = await build({ stdin: { contents: `import { Application, TextureStyle } from 'pixi.js'; import { attachScal } from './js/scal/gfx/index.ts'; window.__zoo = { Application, TextureStyle, attachScal };`, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2022', logLevel: 'error' });
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); let bad = 0;
p.on('pageerror', (e) => { if (bad++ < 5) console.log('PAGE ERROR', String(e.stack || e).slice(0, 600)); }); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text()) && bad++ < 5) console.log('CONSOLE', m.text().slice(0, 600)); });
await p.goto(`http://127.0.0.1:${o.port || 4530}/package.json`); await p.setContent('<base href="/"><style>body{margin:0;background:#000}canvas{display:block}</style>');
await p.addScriptTag({ content: js.outputFiles[0].text });
await p.evaluate(async ([body, ph]) => {
  const Z = window.__zoo; Z.TextureStyle.defaultOptions.scaleMode = 'nearest';
  const app = new Z.Application(); await app.init({ width: 1920, height: 1080, autoStart: false, antialias: false, roundPixels: true, preference: ['webgl'], background: 0 }); document.body.append(app.canvas);
  const NEU = { settings: { muted: true } }, s = Z.attachScal(app, NEU), draw = new Function('s', 'n', 't', 'f', body), f = { t: 0, box: { x: 130, y: 40, w: 700, h: 460 }, ph, rage: 0, still: false, calm: false, tele: true, dark: 0 }; let n = 0;
  window.__go = (to) => { let ms = 0, c = 0; for (; n < to; n++) { f.t = n / 60; const a = performance.now(); s.detach(); s.begin(f, { x: 0, y: 0, z: 2 }, 1920, 1080); draw(s, n, n / 60, f); s.end(app.stage); ms += performance.now() - a; c++; } app.render(); return c ? ms / c : 0; };
  window.__go(1); await new Promise((r) => setTimeout(r, 900)); n = 0;   /* the images decode */
}, [body, +(o.ph || 0)]);
const dir = fs.mkdtempSync('/tmp/scal-zoo-'), shots = [], clip = o.zoom ? (() => { const [z, c] = o.zoom.split('@'), [cx, cy] = (c || '480,270').split(',').map((v) => v * 2), w = 1920 / z, h = 1080 / z; return { x: Math.max(0, Math.min(1920 - w, cx - w / 2)), y: Math.max(0, Math.min(1080 - h, cy - h / 2)), width: w, height: h }; })() : undefined;
for (const T of at) { const ms = await p.evaluate((T) => window.__go(T), T); const f = path.join(dir, String(T).padStart(5, '0') + '.png'); await p.screenshot({ path: f, clip }); shots.push(f); if (o.ms) console.log(T, ms.toFixed(2) + ' ms'); }
await b.close();
if (shots.length === 1) { fs.copyFileSync(shots[0], out); console.log(out); } else if (o.one) console.log(shots.join('\n'));
else { const c = +(o.cols || (shots.length > 4 ? 3 : 2)); execFileSync('montage', [...shots, '-tile', c + 'x', '-filter', 'point', '-geometry', Math.round(1920 / c) + 'x+4+4', '-background', '#222', out]); console.log(out); }
if (bad) { console.log(bad + ' page errors'); process.exitCode = 1; }
