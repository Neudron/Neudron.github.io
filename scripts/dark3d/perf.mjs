/* node scripts/dark3d/perf.mjs [nv]  ms per frame without a cap, on the integrated card or the NVIDIA one. Needs PORT=4522 node scripts/dev.mjs */
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../tests/package.json', import.meta.url))('playwright-core');
const nv = process.argv[2] === 'nv';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', env: { ...process.env, ...(nv ? { __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json', __NV_PRIME_RENDER_OFFLOAD: '1' } : { __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' }) }, args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.goto(`http://127.0.0.1:${process.env.PORT || 4522}/`); await p.waitForFunction(() => window.NEU && NEU.dev && NEU.keys);
const r = await p.evaluate(async () => {
  const m = await import('/js/dark/index.js'); const d = await m.open({ driven: true }), s = d.sim, out = { gpu: (() => { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); })() };
  const at = async (n, x, z, yaw, f) => { s.you.x = x * 2.4; s.you.z = z * 2.4; d.input.yaw = yaw; f && f(); await new Promise((r) => setTimeout(r, 900)); const t = []; let l = performance.now(); await new Promise((ok) => { const k = (q) => { t.push(q - l); l = q; t.length < 200 ? requestAnimationFrame(k) : ok(); }; requestAnimationFrame(k); }); t.shift(); t.sort((a, b) => a - b); out[n] = (t.reduce((a, b) => a + b) / t.length).toFixed(1) + ' ms mean, ' + t[Math.floor(t.length * 0.95)].toFixed(1) + ' p95'; };
  await at('corridor', 17, 10.5, -1.57); await at('switch room', 39.5, 5.5, 1.4, () => { d.scene.ripple(); s.place('stand', 35 * 2.4, 5.5 * 2.4); }); await at('over the water', 12.5, 21.5, 2.1); await at('door open, two shadow lights', 38, 15.5, 1.57, () => { s.thrown.fill(true); s.open = 1; });
  return out;
});
console.log(JSON.stringify(r, null, 1)); await b.close();
