/* merchant-fight.mjs — focused regression & visual verification for the
   side-on Merchant rhythm + soul duel rework.
   Run: node tests/merchant-fight.mjs [--shots]

   Uses tests/lib/serve.mjs (source build) + esbuild-bundled js/render/gfx.ts
   so real PixiJS WebGL + Pixi mask run in headless Chromium against the
   worktree sources. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build as esbuild } from 'esbuild';
import { startServer } from './lib/serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const { chromium } = req(path.join(ROOT, 'tests', 'node_modules', 'playwright-core'));
const CHROME = process.env.NEU_CHROME ||
  '/home/neu/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const SHOTS_DIR = path.join(ROOT, 'tests', 'evidence', 'merchant-rework');
const DO_SHOTS = process.argv.includes('--shots');

let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : '')); }
}

/* Bundle js/render/gfx.ts once in memory so source-served pages mount real Pixi WebGL */
const gfxBuild = await esbuild({
  absWorkingDir: ROOT,
  entryPoints: [path.join(ROOT, 'js/render/gfx.ts')],
  bundle: true, format: 'iife', target: 'es2020', minify: false, write: false, logLevel: 'silent'
});
const GFX_JS = gfxBuild.outputFiles[0].text;

const srv = await startServer(ROOT);
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox']
});

async function openPage(opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 720 },
    reducedMotion: opts.reduced ? 'reduce' : 'no-preference'
  });
  const page = await ctx.newPage();
  const pageErrs = [];
  page.on('pageerror', e => pageErrs.push(String(e.message || e)));
  page.on('console', m => { if (m.type() === 'error') pageErrs.push('console: ' + m.text()); });

  await page.addInitScript(() => {
    window.__clk = 0;
    const Real = window.AudioContext || window.webkitAudioContext;
    function Shim() {
      const a = new Real();
      Object.defineProperty(a, 'currentTime', { configurable: true, get: () => window.__clk });
      a.getOutputTimestamp = () => ({ contextTime: 0, performanceTime: 0 });
      return a;
    }
    window.AudioContext = window.webkitAudioContext = Shim;
  });

  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.NEU && NEU.rhythm && NEU.rhythm.open && NEU.kernel);
  await page.addScriptTag({ content: GFX_JS });
  await page.waitForFunction(() => window.NEU && NEU.gfx && NEU.gfx.pixi);
  await page.evaluate((r) => {
    if (NEU.motion && NEU.motion.once) NEU.motion.once('flash');
    if (NEU.motion && NEU.motion.once) NEU.motion.once('device');
    if (NEU.juice && NEU.juice.setNoHitstop) NEU.juice.setNoHitstop(true);
    if (NEU.perf) NEU.perf.paced = () => true;
    if (r && NEU.motion && NEU.motion.set) NEU.motion.set('reduced', null);
    if (NEU.settings) NEU.settings.reduced = !!r;
  }, !!opts.reduced);

  const seek = async (sp) => {
    await page.evaluate((target) => {
      window.__clk = window.__clk - NEU.rhythm.songPos() + target;
    }, sp);
  };
  const tick = async (frames = 1, dt = 1 / 60) => {
    await page.evaluate(([n, d]) => {
      for (let i = 0; i < n; i++) {
        window.__clk += d;
        NEU.kernel.scenes.rhythm.tick(d);
      }
    }, [frames, dt]);
  };
  return { ctx, page, pageErrs, seek, tick };
}

try {
  {
    const { ctx, page, pageErrs } = await openPage();
    await page.evaluate(() => {
      NEU.save.wipe();
      NEU.save.flag('tripping', 1);
      NEU.save.flag('d1_seen', 1);
      NEU.engine.enter('d1_street', 'stall');
    });
    await page.waitForFunction(() => NEU.engine && NEU.engine.running && NEU.engine.where && NEU.engine.where().room === 'd1_street');
    await page.waitForTimeout(100);
    /* Interact with the merchant across the counter */
    await page.keyboard.press('z');
    await page.waitForFunction(() => NEU.tboxOpen && NEU.tboxOpen(), null, { timeout: 5000 });
    /* Advance the 3 dialogue lines until the talk box closes cleanly */
    for (let i = 0; i < 10; i++) {
      const open = await page.evaluate(() => !!(NEU.tboxOpen && NEU.tboxOpen()));
      if (!open) break;
      await page.keyboard.press('z');
      await page.waitForTimeout(120);
    }
    await page.waitForFunction(() => NEU.rhythm && NEU.rhythm.running, null, { timeout: 8000 });
    ok('Zone D stall talk launches real rhythm fight', true);


    await page.keyboard.press('z');
    const playSong = () => page.evaluate(() => {
      const N = NEU, R = N.rhythm, S = R.state;
      const tickSize = 1 / 60, keys = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];
      const held = [false, false, false, false];
      const patterns = new Set();
      const set = (lane, down) => {
        if (held[lane] === down) return;
        held[lane] = down;
        window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: keys[lane], bubbles: true }));
      };
      const gfx = N.gfx, soulSpeed = N.danmaku.SPEED / R.geom().boxScale;
      N.gfx = null; // Fast-forward simulation only. The stall and axe handoff retain normal rendering.
      try {
        for (let frame = 0; frame < 60 * 125 && R.running; frame++) {
          const sp = R.songPos(), pattern = R.breaks.findIndex((b, i) => sp >= b - 0.6 && sp < R.returnAt[i]);
          const dodge = pattern >= 0 && sp >= R.breaks[pattern] && sp < R.breaks[pattern] + R.dodge;
          if (dodge) {
            patterns.add(pattern);
            const hazards = S.hazards.filter(h => !h.broke);
            let bestX = 0, bestY = 0, best = -Infinity;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              const speed = soulSpeed / (dx && dy ? Math.SQRT2 : 1);
              let clearance = 80;
              for (let t = 0.08; t < 0.5; t += 0.08) {
                const px = Math.max(7, Math.min(313, S.soulx + speed * dx * t));
                const py = Math.max(7, Math.min(313, S.souly + speed * dy * t));
                for (const h of hazards) {
                  clearance = Math.min(clearance, Math.hypot(px - h.x - h.vx * t,
                    py - h.y - h.vy * t - (h.grav ? 140 * t * t : 0)));
                }
              }
              clearance -= 0.02 * Math.hypot(S.soulx + dx * 6 - 160, S.souly + dy * 6 - 160);
              if (clearance > best) { best = clearance; bestX = dx; bestY = dy; }
            }
            set(0, bestX < 0); set(1, bestY > 0); set(2, bestY < 0); set(3, bestX > 0);
          } else {
            for (let lane = 0; lane < keys.length; lane++) {
              const holding = pattern < 0 && R.notes.some(n =>
                n.mine && n.hit && !n.done && n.lane === lane && n.end > sp);
              if (!holding) set(lane, false);
              if (pattern >= 0 || held[lane]) continue;
              const n = R.notes.find(n => n.mine && !n.done && !n.hit && n.lane === lane &&
                n.t <= sp + 0.001 && n.t >= sp - tickSize * 2 && n.kind !== 'bomb' && n.kind !== 'axe');
              if (!n) continue;
              set(lane, true);
              if (n.end === n.t) set(lane, false);
            }
          }
          window.__clk += tickSize;
          N.kernel.scenes.rhythm.tick(tickSize);
        }
      } finally {
        N.gfx = gfx;
        keys.forEach((_, lane) => set(lane, false));
      }
      return { song: R.songIndex, mode: S.mode, health: S.health, rank: R.rank(), score: S.score,
        misses: S.misses, patterns: [...patterns], boxes: R.breaks.length, songPos: R.songPos() };
    });
    const results = [];
    for (let song = 0; song < 3; song++) {
      const result = await playSong();
      console.log(JSON.stringify(result));
      results.push(result);
      ok(`keyboard replay earns song ${song + 1} clear through all ${result.boxes} soul boxes`,
        result.song === song && result.mode === 'clear' && (result.patterns.length === result.boxes || result.health >= 10 /* overcharge cleared it first */) && result.score > 0, result);
      assert.equal(result.mode, 'clear');
      if (song < 2) {
        await page.waitForTimeout(700);
        await page.keyboard.press('z');          /* confirm: the next song's count-in */
        await page.waitForFunction((n) => NEU.rhythm.running && NEU.rhythm.songIndex === n, song + 1, { timeout: 5000 });
        ok(`confirm after song ${song + 1} starts song ${song + 2} with nothing carried over`,
          await page.evaluate(() => NEU.rhythm.state.score === 0 && !NEU.save.has('axe')));
      }
    }
    await page.waitForTimeout(700);
    await page.keyboard.press('z');
    await page.waitForFunction(() => NEU.shop && NEU.shop.active, null, { timeout: 6000 });
    await page.waitForFunction(() => NEU.save.has('axe') && NEU.quest.has('a4_axe'), null, { timeout: 10000 });
    ok('win hands over axe and marks a4_axe', true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => NEU.shop && !NEU.shop.active, null, { timeout: 5000 });

    /* Reload keeps save and opens stall normally */
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.NEU && NEU.shop && NEU.save);
    const afterReload = await page.evaluate(() => {
      const hasAxe = NEU.save.has('axe');
      NEU.shop.open(1);
      return { hasAxe, shopOpen: NEU.shop.active };
    });
    ok('after reload axe stays owned and stall opens normally', afterReload.hasAxe && afterReload.shopOpen, afterReload);

    ok('zero page errors in section 4', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

} finally {
  await browser.close();
  await srv.close();
}
console.log('earned win: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
