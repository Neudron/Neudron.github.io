/* the running game next to the prototype, by numbers: same place, same camera, no actors, all stands lit, no flicker, before the page grade.
   node scripts/dungeon/compare.mjs [d3,d6] [outdir]   writes <zone>-game.png, <zone>-proto.png, <zone>-diff.png (x4), prints the mean difference per channel of 255 */
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { frame, P } from '../../plans/dungeon-mage/proto/frame.mjs'; import { ZONES } from '../../plans/dungeon-mage/proto/map.mjs'; import { FLAGS_OPEN } from './flags.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..'), { chromium } = createRequire(ROOT + '/tests/package.json')('playwright-core'), only = process.argv[2]?.split(','), out = path.resolve(process.argv[3] || '/tmp/church-compare'); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 300)));
await p.goto(`http://127.0.0.1:${process.env.PORT || 4512}/?dev=tp%20d0`); await p.waitForFunction(() => window.NEU && NEU.gfx && NEU.plat?.running() && NEU.dungeon.targets && NEU.plat.level0().scene);
await p.evaluate((f) => { for (const k of f) NEU.save.flag(k, 1); }, FLAGS_OPEN.filter((k) => /lit/.test(k)));
for (const [id, name, x, y] of ZONES) { if (only && !only.includes(id)) continue;
  if (id === 'd9') await p.evaluate(() => { for (const k of ['dgn_lift_3', 'dgn_lift_6', 'dgn_lift_9']) NEU.save.flag(k, 1); });   /* the moon comes down the hole */
  const url = await p.evaluate(({ id, x, y }) => { NEU.plat.open(id); NEU.plat.step(1 / 60, {}); const G = NEU.gfx, S = NEU.plat.level0().scene, h = NEU.plat.hero(), d = h.dead, root = new G.pixi.Container(); h.dead = 1; S.draw(root, { x: x * 16, y: y * 16 }, { w: 640, h: 360, scale: 1 }, 0); h.dead = d; const c = G.renderer.extract.canvas({ target: root, frame: new G.pixi.Rectangle(0, 0, 640, 360), resolution: 1 }); return c.toDataURL(); }, { id, x, y });
  const file = `${out}/${id}-game.png`; fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  const g = P.load(file), q = frame(x * 16, y * 16, { empty: true, water: id === 'd6' ? 82 : 0 }), D = new P.Buf(640, 360), sum = [0, 0, 0]; P.save(q, `${out}/${id}-proto.png`); let far = 0;
  for (let i = 0; i < 640 * 360; i++) { let m = 0, v = 0; for (let k = 0; k < 3; k++) { const e = Math.abs((g.px[i] >>> 8 * k & 255) - (q.px[i] >>> 8 * k & 255)); sum[k] += e; m = Math.max(m, e); v |= Math.min(255, e * 4) << 8 * k; } if (m > 40) far++; D.px[i] = (v | 255 << 24) >>> 0; }
  P.save(D, `${out}/${id}-diff.png`); console.log(id.padEnd(4), name.padEnd(17), sum.map((s) => (s / 230400).toFixed(2)).join(' / '), ' px off by more than 40:', (far / 2304).toFixed(2) + '%'); }
await b.close();
