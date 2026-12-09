/* merchant-fairness.mjs — Fairness gate & SCal parity for the Merchant duel.
   Run: node tests/merchant-fairness.mjs */
import assert from 'node:assert/strict';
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

let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : '')); }
}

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

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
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
  await page.waitForFunction(() => window.NEU && NEU.rhythm && NEU.rhythm.open && NEU.kernel && NEU.danmaku);
  await page.addScriptTag({ content: GFX_JS });
  await page.waitForFunction(() => window.NEU && NEU.gfx && NEU.gfx.pixi);
  await page.evaluate(() => {
    if (NEU.motion && NEU.motion.once) { NEU.motion.once('flash'); NEU.motion.once('device'); }
    if (NEU.juice && NEU.juice.setNoHitstop) NEU.juice.setNoHitstop(true);
    if (NEU.perf) NEU.perf.paced = () => true;
  });

  /* ── 1. Hit-radius probe (±0.5 px around s*r + 3.2 CSS px) ──────── */
  console.log('\n1. Hit-radius probe at 292 / 392 / 588');
  for (const [vw, vh, wantSide] of [[960, 540, 292], [1280, 720, 392], [1920, 1080, 588]]) {
    await page.setViewportSize({ width: vw, height: vh });
    for (const [kind, rLocal] of [['coin', 12], ['axe', 12], ['bottle', 10], ['wisp', 9]]) {
      const res = await page.evaluate(([k, rl]) => {
        const R = NEU.rhythm;
        R.open({ song: 2 });
        const b0 = R.breaks[0];
        for (const n of R.notes) if (n.t < b0 + 8.5) { n.done = true; n.hit = true; }
        window.__clk = window.__clk - R.songPos() + (b0 + 0.1);
        NEU.kernel.scenes.rhythm.tick(1 / 60);
        const g = R.geom(), st = R.state, sf = R.soul();
        const thrCss = g.boxScale * rl + 3.2;
        const probe = (distCss) => {
          st.health = 1; st.soulInv = 0; sf.dashI = 0; sf.dashT = 0;
          sf.x = 160; sf.y = 160; st.soulx = 160; st.souly = 160;
          st.hazards = [{ kind: k, x: 160 + distCss / g.boxScale, y: 160, vx: 0, vy: 0, grav: false, broke: false, entered: true, age: 0, spin: 0 }];
          window.__clk += 1 / 1000;
          NEU.kernel.scenes.rhythm.tick(1 / 1000);
          return st.health < 1;
        };
        const hitIn = probe(thrCss - 0.5);
        const missOut = !probe(thrCss + 0.5);
        R.close();
        return { boxSize: g.boxSize, hitIn, missOut, thrCss: +thrCss.toFixed(2) };
      }, [kind, rLocal]);
      ok(`hit-radius ${wantSide}px ${kind} (${res.thrCss} CSS px ±0.5): hits inside & misses outside`,
        res.boxSize === wantSide && res.hitIn && res.missOut, res);
    }
  }

  /* ── 2. SCal constants & dash parity ───────────────────────────── */
  console.log('\n2. SCal constants & dash parity');
  await page.setViewportSize({ width: 1280, height: 720 });
  const scalParity = await page.evaluate(() => {
    const R = NEU.rhythm, D = NEU.danmaku;
    R.open({ song: 2 });
    const b0 = R.breaks[0];
    for (const n of R.notes) if (n.t < b0 + 8.5) { n.done = true; n.hit = true; }
    window.__clk = window.__clk - R.songPos() + (b0 + 0.05);
    NEU.kernel.scenes.rhythm.tick(1 / 60);
    const g = R.geom(), f = R.soul(), dt = 1 / 60;
    const scalF = D.fight(160, 160, { dashCd: D.BOSS_DASH_CD });
    f.x = 160; f.y = 160; f.dashCd = 0; f.dashT = 0; f.dashI = 0;
    const keys = { left: false, right: true, up: false, down: false, focus: false };
    D.key(f, { key: 'x' }, keys);
    D.key(scalF, { key: 'x' }, keys);
    const merchTrace = [], scalTrace = [];
    for (let i = 0; i < 12; i++) {
      D.move(f, keys, dt, { AX: 0, AY: 0, AW: 320, AH: 320 }, null, g.boxScale);
      D.move(scalF, keys, dt, { AX: 0, AY: 0, AW: 600, AH: 600 }, null, 1);
      merchTrace.push((f.x - 160) * g.boxScale);
      scalTrace.push(scalF.x - 160);
    }
    const maxDiff = Math.max(...merchTrace.map((v, i) => Math.abs(v - scalTrace[i])));
    const totalIdeal = 640 * 0.12;
    R.close();
    return {
      speed: D.SPEED, focus: D.FOCUS, dashCd: D.BOSS_DASH_CD,
      maxDiff: +maxDiff.toFixed(4), totalMerch: +merchTrace[11].toFixed(2),
      totalScal: +scalTrace[11].toFixed(2), ideal: +totalIdeal.toFixed(2)
    };
  });
  ok('SCal dash trace parity in CSS px across 12 ticks (<=0.01 px diff)',
    scalParity.speed === 250 && scalParity.focus === 108 && scalParity.dashCd === 0.8 && scalParity.maxDiff <= 0.01, scalParity);

  /* ── 3. Deterministic zero-hit escape replays: 4 patterns x 2 tiers x 3 sizes */
  console.log('\n3. Zero-hit escape replays across 292 / 392 / 588 and medium / finalbreath');
  const report = [];
  for (const [vw, vh, wantSide] of [[960, 540, 292], [1280, 720, 392], [1920, 1080, 588]]) {
    await page.setViewportSize({ width: vw, height: vh });
    for (const tier of ['medium', 'finalbreath']) {
      for (let pat = 0; pat < 4; pat++) {
        const res = await page.evaluate(([t, p]) => {
          const N = NEU, R = N.rhythm, D = N.danmaku;
          N.diff.set(t);
          R.open({ song: 2 });
          const b = R.breaks[p];
          for (const n of R.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; }
          window.__clk = window.__clk - R.songPos() + (b - 0.65);
          N.kernel.scenes.rhythm.tick(1 / 60);
          const g = R.geom();
          const projScale = R.projStepScale ? R.projStepScale() : 1;
          const bMul = N.boss ? N.boss.mul('bulletSpeed') : 1;
          const hScale = projScale * bMul;
          const playerR = D.soul.R / g.boxScale;
          const radOf = { coin: 12, axe: 12, bottle: 10, wisp: 9 };
          const setKey = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k, bubbles: true }));
          const held = {};
          const set = (k, on) => { if (!!held[k] === on) return; held[k] = on; setKey(k, on); };
          const edge = 7 / g.boxScale;
          const SPD = D.SPEED / g.boxScale;

          let firstWarn = null, firstEnter = null, maxConcurrent = 0, minClearCss = 1e9, hits = 0;
          const prevHp = () => R.state.health;
          const dt = 1 / 60;
          let lastHealth = 1;
          const gfx = N.gfx;
          N.gfx = null;
          try {
            for (let f = 0; f < 60 * 8.3; f++) {
              const st = R.state, sf = R.soul();
              if (st.mode === 'break' && st.brk === 'dodge') {
                const tb = R.songPos() - b;
                if (firstWarn === null && st.telegraphs && st.telegraphs.length > 0) firstWarn = tb;
                const activeIn = st.hazards.filter(h => !h.broke && h.entered);
                if (firstEnter === null && activeIn.length > 0) firstEnter = tb;
                const waves = new Set(activeIn.map(h => h.wave));
                if (waves.size > maxConcurrent) maxConcurrent = waves.size;

                for (const h of activeIn) {
                  const clr = (Math.hypot(sf.x - h.x, sf.y - h.y) - (radOf[h.kind] + playerR)) * g.boxScale;
                  if (clr < minClearCss) minClearCss = clr;
                }

                /* Deterministic lookahead planner over 9 headings + dash */
                const pw = R.pendingWave ? R.pendingWave() : null;
                const allHaz = st.hazards.filter(h => !h.broke).concat(pw ? pw.hazards : []);
                let best = [0, 0, false], bs = -1e9;
                for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
                  const norm = dx && dy ? Math.SQRT2 : 1;
                  let worstClr = 1e9;
                  for (let k = 1; k <= 14; k++) {
                    const rt = k * 0.05;
                    const px = Math.min(Math.max(st.soulx + (dx / norm) * SPD * rt, edge), 320 - edge);
                    const py = Math.min(Math.max(st.souly + (dy / norm) * SPD * rt, edge), 320 - edge);
                    const ht = rt * hScale;
                    for (const h of allHaz) {
                      const hx = h.x + h.vx * ht;
                      const hy = h.y + h.vy * ht + (h.grav ? 140 * ht * ht : 0);
                      if (h.kind === 'bottle' && hy >= 292) continue;
                      if (hx < -24 || hx > 344 || hy < -24 || hy > 344) continue;
                      const clr = (Math.hypot(px - hx, py - hy) - (radOf[h.kind] + playerR)) * g.boxScale;
                      if (clr < worstClr) worstClr = clr;
                    }
                  }
                  const centerBias = Math.hypot(st.soulx + dx * 4 - 160, st.souly + dy * 4 - 160) * 0.02;
                  const score = Math.min(worstClr, 60) - centerBias;
                  if (score > bs) { bs = score; best = [dx, dy, worstClr < 3 && sf.dashCd <= 0]; }
                }
                set('ArrowLeft', best[0] < 0); set('ArrowRight', best[0] > 0);
                set('ArrowUp', best[1] < 0); set('ArrowDown', best[1] > 0);
                if (best[2] && (best[0] || best[1])) {
                  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
                }
              }
              window.__clk += dt;
              N.kernel.scenes.rhythm.tick(dt);
              if (R.state.health < lastHealth) { hits++; lastHealth = R.state.health; }
            }
          } finally {
            N.gfx = gfx;
            for (const k of Object.keys(held)) set(k, false);
            R.close();
          }
          return {
            boxSize: g.boxSize, tier: t, pat: p, hits,
            firstWarn: firstWarn !== null ? +firstWarn.toFixed(3) : null,
            firstEnter: firstEnter !== null ? +firstEnter.toFixed(3) : null,
            maxConcurrent,
            minClearCss: minClearCss < 1e8 ? +minClearCss.toFixed(2) : null
          };
        }, [tier, pat]);
        report.push(res);
        ok(`${wantSide}px ${tier} pat ${pat}: zero hits (minClear=${res.minClearCss}px, concurrent=${res.maxConcurrent})`,
          res.boxSize === wantSide && res.hits === 0 && res.firstWarn !== null && res.firstEnter !== null, res);
      }
    }
  }
  console.log('\nFairness summary:', JSON.stringify(report));
  ok('zero page errors in fairness suite', pageErrs.length === 0, pageErrs);
  await ctx.close();
} finally {
  await browser.close();
  await srv.close();
}

console.log('\nmerchant-fairness: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
