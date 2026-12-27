/* The mage's art in real Chromium, against the running dev server.  node scripts/mage/shot.mjs <outdir> [port] */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { build } from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core');
const out = path.resolve(process.argv[2] || ROOT + '/plans/dungeon-mage/shots/mage'), port = process.argv[3] || 4512;
fs.mkdirSync(out, { recursive: true });
const code = (await build({ entryPoints: [ROOT + '/scripts/mage/preview.ts'], bundle: true, format: 'iife', write: false, target: 'es2022', logLevel: 'warning' })).outputFiles[0].text;
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 300)); });
await p.route('**/__mage', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0;background:#000">' }));
await p.goto(`http://127.0.0.1:${port}/__mage`);
await p.addScriptTag({ content: code });
await p.waitForFunction(() => window.m, null, { timeout: 20000 }).catch(() => { console.log(errors.join('\n')); process.exit(1); });
const run = (fn, arg) => p.evaluate(fn, arg);
const snap = (name) => p.screenshot({ path: `${out}/${name}.png` });
const WARES = [['bread', 5], ['tea', 12], ['elixir', 40], ['wisp', 70], ['needles', 50], ['bolt', 85], ['knuckle', 45], ['scythe', 60], ['lance', 90], ['nova', 80], ['mend', 65]].map(([id, price]) => ({ id, price }));

await run((w) => { window.m.wares = w; window.m.art.shop(w, 2); window.m.set({}, 130); }, WARES);
await snap('shop');
await run(() => { window.m.art.slide(2, 'buy'); window.m.step(7); });
await snap('shop-buy');
await run(() => { window.m.art.shop(window.m.wares, 10); window.m.step(40); });
await snap('shop-right');
/* the duel: seven of his are out, he leans high */
await run(() => { window.m.art.shop(null, 0); window.m.art.stake(3); window.m.set({ him: 11, you: 9, look: 1 }, 90); });
await snap('duel');
await run(() => { window.m.art.stake(2); window.m.set({ him: 2, you: 3, look: 0 }, 90); });
await snap('dark-duel');
await run(() => { window.m.set({ him: 1, you: 1 }, 90); });
await snap('one');
/* 18 to 0 in seven */
await run(() => { window.m.art.stake(null); window.m.set({ him: 18, you: 15 }, 30); });
const strip = [];
for (const him of [18, 15, 12, 9, 6, 3, 0]) {
  await run((h) => window.m.set({ him: h }, 80), him); /* his candles only; yours stay 15 */
  strip.push(await run(() => document.querySelector('canvas').toDataURL()));
}
/* the moves: hands, hat, drop, smoke, eyes out, black */
const moves = [];
const move = async (label, fn) => { await run(fn); moves.push([label, await run(() => document.querySelector('canvas').toDataURL())]); };
await move('rest', () => window.m.set({ him: 18, you: 15, hand: 'rest' }, 100));
await move('tap', () => window.m.set({ hand: 'tap' }, 3));
await move('push', () => window.m.set({ hand: 'push' }, 30));
await move('take', () => window.m.set({ hand: 'take' }, 30));
await move('open', () => window.m.set({ hand: 'open' }, 30));
await move('hat slip', () => window.m.set({ hand: 'rest', hat: 3 }, 30));
await move('lie: the drop', () => { window.m.set({ hat: 0, look: -1 }, 40); window.m.set({ wax: 1 }, 9); });
await move('snuffed, smoke', () => window.m.set({ him: 14 }, 14));
await move('lean right', () => window.m.set({ look: 1 }, 30));
await move('hurt: eyes out', () => window.m.set({ mood: 'hurt' }, 8));
await move('dark', () => window.m.set({ mood: 'dark' }, 30));
await move('match', () => { window.m.set({ him: 0 }, 40); window.m.set({ mood: 'still', him: 1 }, 3); });

const sheet = async (name, items, cols, crop) => {
  const url = await run(async ([list, n, [sx, sy, sw, sh]]) => {
    const c = document.createElement('canvas'), rows = Math.ceil(list.length / n); c.width = sw * n; c.height = (sh + 14) * rows;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = list[i][1]; await im.decode(); const x = i % n * sw, y = (i / n | 0) * (sh + 14); g.drawImage(im, sx, sy, sw, sh, x, y + 14, sw, sh); g.fillStyle = '#ddd'; g.font = '12px monospace'; g.fillText(list[i][0], x + 4, y + 11); }
    return c.toDataURL();
  }, [items, cols, crop]);
  fs.writeFileSync(`${out}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
};
await sheet('strip', strip.map((u, i) => [String([18, 15, 12, 9, 6, 3, 0][i]) + ' candles', u]), 7, [130, 0, 380, 300]);
await sheet('moves', moves, 4, [130, 0, 380, 300]);

/* paths the shop does not show by default: your things (more than eleven, some with only a 16 px icon), reduced motion, coming back */
await run(() => { window.m.art.shop(null, 0); window.m.set({ him: 18, you: 16, look: 0, mood: 'still' }, 40); window.mine = ['blade', 'soulfire', 'brimstone', 'soulshield', 'bread', 'tea', 'elixir', 'wisp', 'needles', 'bolt', 'knuckle', 'scythe', 'lance'].map((id) => ({ id, price: id === 'blade' ? 0 : 20 })); window.m.art.shop(window.mine, 12); window.m.set({}, 40); });
await snap('sell-row');
console.log(await run(() => 'hit: first slot -> ' + window.m.art.hit(110, 262) + ', last slot -> ' + window.m.art.hit(530, 262) + ', off the row -> ' + window.m.art.hit(110, 100)));
/* gone for a while, back with other candles: no smoke, no match */
await run(() => { window.m.art.shop(window.wares, 0); window.m.set({ him: 1, you: 15 }, 60); window.m.again(); window.m.set({ him: 18 }, 3); });
await snap('reentry');
await run(() => { window.reduced = true; window.m.again(); window.m.set({ him: 9, you: 7, hand: 'push', hat: 3 }, 3); window.m.art.slide(0, 'buy'); window.m.step(7); });
await snap('reduced');
await run(() => { window.reduced = false; window.m.set({ hand: 'rest', hat: 0, him: 18, you: 15 }, 30); });

/* the man in the room */
await run(() => window.m.scene(true));
const room = [];
for (const [label, near, wait] of [['rest', false, 1], ['breath', false, 48], ['eyes on you', true, 30]]) {
  await run(([n, w]) => { window.m.scene(true, n); window.m.step(w); }, [near, wait]);
  room.push([label, await run(() => document.querySelector('canvas').toDataURL())]);
}
/* the cut: five poses, 6 f each, once in 7 s */
for (let k = 0; k < 5; k++) { await run((i) => { const f = window.m.now() * 0.06; window.m.step((Math.ceil(f / 420) * 420 - f + i * 6 + 2) | 0); }, k); room.push(['cut ' + k, await run(() => document.querySelector('canvas').toDataURL())]); }
await sheet('room', room, 4, [260, 130, 120, 130]);
/* cost of a frame: draw() on the CPU, and draw + render + GPU finish */
await run(() => { window.m.scene(false); window.m.set({ him: 18, you: 15, mood: 'still' }, 30); });
console.log(await run(() => { const gl = document.querySelector('canvas').getContext('webgl2'), px = new Uint8Array(4), N = 300; const t = performance.now(); for (let i = 0; i < N; i++) { window.m.step(1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return 'frame with GPU sync: ' + ((performance.now() - t) / N).toFixed(2) + ' ms'; }));
/* the same art in the running game */
for (const [name, id, keys, reducedMotion] of [['game-shop', 'mage', [], 'no-preference'], ['game-sell', 'mage', ['ArrowDown'], 'no-preference'], ['game-reduced', 'mage', [], 'reduce'], ['game-duel', 'cards', [], 'no-preference']]) {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion }), g = await c.newPage();
  g.on('pageerror', (e) => errors.push(name + ': ' + String(e).slice(0, 200)));
  await g.goto(`http://127.0.0.1:${port}/?dev=${encodeURIComponent('tp ' + id)}`, { waitUntil: 'load' });
  await g.waitForFunction((d) => window.NEU?.activeMinigame === d, id, { timeout: 15000 }).catch(() => errors.push(name + ': scene did not open'));
  await g.evaluate(() => { document.querySelectorAll('.sett__btn,.sans,#neuStudio').forEach((e) => { e.style.visibility = 'hidden'; }); });
  await g.waitForTimeout(2000);
  for (const k of keys) { await g.keyboard.press(k); await g.waitForTimeout(800); }
  await g.screenshot({ path: `${out}/${name}.png` });
  await c.close();
}
console.log(errors.length ? errors.join('\n') : 'no page errors');
await b.close();
