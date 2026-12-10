/* merchant-fairness.mjs — Fairness gate & SCal parity for the Merchant duel.
   Run: node tests/merchant-fairness.mjs */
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
  console.log('\n1. Hit-radius probe at 292 / 392 / 560');
  for (const [vw, vh, wantSide] of [[960, 540, 292], [1280, 720, 392], [1920, 1080, 560]]) {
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
  console.log('\n3. Zero-hit escape replays across 292 / 392 / 560 and medium / finalbreath');
  const report = [];
  for (const [vw, vh, wantSide] of [[960, 540, 292], [1280, 720, 392], [1920, 1080, 560]]) {
    await page.setViewportSize({ width: vw, height: vh });
    for (const tier of ['medium', 'finalbreath']) {
      for (const [song, box, recipe] of [[0, 0, 'coin'], [1, 0, 'bottle'], [2, 1, 'ring'], [2, 3, 'wall']]) {
        const pat = recipe;
        const res = await page.evaluate(([t, sg, bx, rc]) => {
          const N = NEU, R = N.rhythm, D = N.danmaku;
          N.diff.set(t);
          R.open({ song: sg });
          const b = R.breaks[bx];
          for (const n of R.notes) if (n.t < R.returnAt[bx]) { n.done = true; n.hit = true; }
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
            for (let f = 0; f < Math.ceil(60 * R.dodge) + 40; f++) {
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
            boxSize: g.boxSize, tier: t, pat: rc, hits,
            firstWarn: firstWarn !== null ? +firstWarn.toFixed(3) : null,
            firstEnter: firstEnter !== null ? +firstEnter.toFixed(3) : null,
            maxConcurrent,
            minClearCss: minClearCss < 1e8 ? +minClearCss.toFixed(2) : null
          };
        }, [tier, song, box, recipe]);
        report.push(res);
        ok(`${wantSide}px ${tier} pat ${pat}: zero hits (minClear=${res.minClearCss}px, concurrent=${res.maxConcurrent})`,
          res.boxSize === wantSide && res.hits === 0 && res.firstWarn !== null && res.firstEnter !== null, res);
      }
    }
  }

  /* ── 4+. Merchant actions (WO-E): records, lure, dash, hook, tether physics ── */
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => {
    const N = NEU, R = N.rhythm;
    window.__W = {
      open(song, box, tier, pre) {
        N.diff.set(tier); R.open({ song });
        const b = R.breaks[box];
        for (const n of R.notes) if (n.t < R.returnAt[box]) { n.done = true; n.hit = true; }
        window.__clk = window.__clk - R.songPos() + (b - pre);
        N.kernel.scenes.rhythm.tick(1 / 60);
        R.state.health = 1;
        return b;
      },
      step(dt) { window.__clk += dt; N.kernel.scenes.rhythm.tick(dt); },
      put(x, y) { const sf = R.soul(); if (sf) { sf.x = x; sf.y = y; } },
      key(k, on) { window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k, bubbles: true })); },
      /* run the box to its end, calling fn(view, sp, f) before every tick; returns last snapshot of every record by id */
      run(hz, secs, fn) {
        const dt = 1 / hz, recs = {}, gfx = N.gfx; N.gfx = null;
        try {
          for (let f = 0; f < Math.ceil(secs * hz); f++) {
            const v = R.state.breakView, sp = R.songPos();
            if (v && R.state.mode === 'break') for (const a of v.attacks) recs[a.id] = JSON.parse(JSON.stringify(a));
            if (fn) fn(v, sp, f, recs);
            window.__clk += dt; N.kernel.scenes.rhythm.tick(dt);
          }
        } finally { N.gfx = gfx; }
        return recs;
      }
    };
  });

  /* 4. corner lure: seeded success / failure / swept hit, 20 / 30 / 60 / 120 Hz */
  console.log('\n4. Corner lure and swept dash at 20 / 30 / 60 / 120 Hz');
  for (const hz of [20, 30, 60, 120]) {
    for (const mode of ['bait', 'unbaited', 'stay']) {
      const res = await page.evaluate(([hz, mode]) => {
        const W = __W, R = NEU.rhythm, b = W.open(1, 2, 'medium', 0.65);
        const recs = W.run(hz, R.dodge + 0.7, (v, sp) => {
          const d = v && v.attacks.find(a => a.kind === 'dash');
          if (R.state.health <= 0) R.state.health = 0.5;
          if (mode === 'stay') { W.put(270, 260); return; }
          if (d && d.locked) W.put(60, 200);                    /* step aside after the aim is frozen */
          else W.put(mode === 'bait' ? 270 : 160, mode === 'bait' ? 260 : 160);
        });
        const d0 = Object.values(recs).filter(r => r.kind === 'dash')[0];
        const out = { d0, health: R.state.health, n: Object.values(recs).filter(r => r.kind === 'dash').length };
        R.close(); return out;
      }, [hz, mode]);
      const d = res.d0;
      if (mode === 'bait') ok(`${hz} Hz bait: stumble rewarded once, +0.16 health, no hit`,
        d && d.rewarded && d.stumbled && !d.hit && Math.abs(res.health - 1.16) < 1e-6, { d, h: res.health });
      if (mode === 'unbaited') ok(`${hz} Hz unbaited dodge: no reward, no damage`,
        d && !d.rewarded && !d.hit && Math.abs(res.health - 1) < 1e-6, { d, h: res.health });
      if (mode === 'stay') ok(`${hz} Hz swept dash hit lands once, no reward`,
        d && d.hit && !d.rewarded && res.health < 1, { d, h: res.health });
      if (mode === 'bait' && hz === 60) ok('dash record: tell >= 0.60 s, 0.48 s run, 0.55 s recovery, aim frozen at tellAt',
        d && d.releaseAt - d.tellAt >= 0.6 - 1e-9 && Math.abs(d.endsAt - d.releaseAt - 1.03) < 1e-6 && d.locked, d);
    }
  }
  {
    const miss = await page.evaluate(() => {          /* soul at 5 points along the committed dash segment, dt cap 0.05 */
      const W = __W, R = NEU.rhythm, res = [];
      for (const u of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        W.open(1, 2, 'medium', 0.65);
        W.run(20, R.dodge + 0.7, (v) => {
          const d = v && v.attacks.find(a => a.kind === 'dash');
          if (d && d.locked) W.put(d.origin.x + (d.target.x - d.origin.x) * u, d.origin.y + (d.target.y - d.origin.y) * u);
          else W.put(160, 160);
          if (R.state.health < 1) { res.push(u); R.state.health = 1.5; }
        });
        R.close();
      }
      return res;
    });
    ok('20 Hz sweep hits at every sampled point of the dash segment', miss.length === 5, miss);
  }

  /* 5. hook: avoid, attach (no damage), steer, dash keeps rope, expiry */
  console.log('\n5. Hook');
  for (const hz of [30, 60, 120]) {
    const av = await page.evaluate((hz) => {
      const W = __W, R = NEU.rhythm; W.open(1, 1, 'medium', 0.65);
      const recs = W.run(hz, 3.2, (v) => {
        const h = v && v.attacks.find(a => a.kind === 'hook');
        if (h && h.state === 'tell') {                      /* leave the line */
          const dx = h.target.x - h.origin.x, dy = h.target.y - h.origin.y, l = Math.hypot(dx, dy);
          const sf = R.soul(), nx = -dy / l, ny = dx / l, side = (sf.x - h.origin.x) * nx + (sf.y - h.origin.y) * ny >= 0 ? 1 : -1;
          W.put(Math.max(20, Math.min(300, sf.x + side * nx * 90)), Math.max(20, Math.min(300, sf.y + side * ny * 90)));
        } else if (!h) W.put(160, 160);
      });
      const h0 = Object.values(recs).filter(r => r.kind === 'hook')[0];
      const o = { h0, health: R.state.health, rope: R.state.breakView.anchors.rope }; R.close(); return o;
    }, hz);
    ok(`${hz} Hz hook avoided: retracts, no tether, no damage`,
      av.h0 && av.h0.state !== 'attached' && !av.h0.hitAt && av.rope === null && av.health === 1, av);
  }
  {
    const at = await page.evaluate(() => {
      const W = __W, R = NEU.rhythm, N = NEU; W.open(1, 1, 'medium', 0.65);
      const log = { ropeSeen: 0, dashKept: null, bottle: null, healthAtAttach: null, dist: [], afterExpiry: null };
      let attachSp = null, dashed = false;
      const recs = W.run(60, 4.6, (v, sp) => {
        const h = v && v.attacks.find(a => a.kind === 'hook');
        const rope = v && v.anchors.rope;
        if (!rope && (!h || h.state === 'tell')) W.put(150, 160);   /* stand still on the line */
        if (rope) {
          log.ropeSeen++;
          if (attachSp === null) { attachSp = sp; log.healthAtAttach = R.state.health; log.until = rope.until; }
          log.dist.push(Math.hypot(rope.x - rope.ax, rope.y - rope.ay));
          if (!dashed && sp > attachSp + 0.3) { dashed = true; const away = rope.ax < 0 ? 'ArrowRight' : 'ArrowLeft'; W.key(away, true); W.key('x', true); W.key('x', false); }
          if (dashed && sp > attachSp + 0.45) { W.key('ArrowRight', false); W.key('ArrowLeft', false); }
          if (dashed && sp > attachSp + 0.35 && log.dashKept === null) log.dashKept = !!R.state.breakView.anchors.rope;
        } else if (attachSp !== null && log.afterExpiry === null) log.afterExpiry = sp;
        if (R.state.health < 1) R.state.health = 1.5;
      });
      const h0 = Object.values(recs).filter(r => r.kind === 'hook')[0];
      log.h0 = h0; log.bottle = Object.values(recs).filter(r => r.kind === 'bottle')[0] || null; log.attachSp = attachSp;
      log.ropeAfter = R.state.breakView.anchors.rope; R.close(); return log;
    });
    ok('hook attach: tether recorded, deals no impact damage', at.h0 && at.h0.state && at.h0.hitAt > 0 && at.healthAtAttach === 1, at);
    ok('hook attach lasts exactly 1.5 s song time and rope clears on expiry', at.h0 && Math.abs(at.h0.endsAt - at.h0.hitAt - 1.5) < 1e-6 && at.ropeAfter === null && at.afterExpiry !== null && at.afterExpiry >= at.h0.endsAt - 1 / 60 - 1e-6, at);
    ok('dash while tethered still moves the soul and does not break the rope', at.dashKept === true, at.dashKept);
    ok('tethered Merchant throws a separately telegraphed bottle ~0.65 s into the attachment',
      at.bottle && at.bottle.releaseAt - at.h0.hitAt >= 0.65 - 1e-6 && at.bottle.releaseAt - at.h0.hitAt < 0.9 && at.bottle.releaseAt - at.bottle.tellAt >= 0.35 - 1e-9 && at.bottle.tellAt >= at.h0.hitAt - 1e-9, at.bottle);
  }
  {
    const pull = await page.evaluate(() => {
      const R = NEU.rhythm, D = NEU.danmaku, g = R.geom(), bs = g.boxScale, out = {};
      const run = (hz, steer, focus, x0, ax) => {
        const f = { x: x0, y: 160 }, a = { tether: { ax: ax, ay: 160, v: 0 } }, dt = 1 / hz;
        let vmax = 0;
        for (let i = 0; i < hz; i++) {
          if (steer) f.x += (focus ? D.FOCUS : D.SPEED) * dt / bs * steer;
          R.tetherPull(a, f, dt, g, focus); vmax = Math.max(vmax, a.tether.v);
        }
        return { x: f.x, vmax };
      };
      out.free = [30, 60, 120].map(hz => run(hz, 0, false, 200, -16));
      out.steer = run(60, 1, false, 100, -16); out.steerFocus = run(60, 1, true, 100, -16);
      out.slack = run(60, 0, false, 50 + 40 / bs, 50); out.same = run(60, 0, false, 50, 50);
      out.bs = bs; out.SPEED = D.SPEED; out.FOCUS = D.FOCUS; return out;
    });
    const fx = pull.free.map(r => r.x);
    ok('tether pull identical at 30 / 60 / 120 Hz (<=0.05 u) and moves toward the anchor', Math.max(...fx) - Math.min(...fx) < 0.05 && fx[0] < 200 - 5, pull.free);
    ok('rope speed capped at 0.35 x move speed', pull.free.every(r => r.vmax <= 0.35 * pull.SPEED / 1 + 1e-6) && pull.steerFocus.vmax <= 0.35 * pull.FOCUS + 1e-6, pull);
    ok('steering away beats the maximum pull, also while focused', pull.steer.x > 100 + 5 && pull.steerFocus.x > 100 + 5, pull);
    ok('slack rope and coincident endpoints give zero displacement', Math.abs(pull.slack.x - (50 + 40 / pull.bs)) < 1e-9 && pull.same.x === 50, pull);
  }

  /* 6. every tier x every recipe: record sanity and minimum tells */
  console.log('\n6. Tier extremes and minimum tells');
  for (const tier of ['bot', 'easy', 'medium', 'hard', 'vhard', 'ultrakill', 'finalbreath']) {
    const rep = await page.evaluate((tier) => {
      const W = __W, R = NEU.rhythm, out = [];
      for (const [sg, bx, rc] of [[0, 0, 'coin'], [1, 0, 'bottle'], [1, 1, 'hook'], [1, 2, 'corner'], [2, 1, 'ring'], [2, 3, 'wall'], [3, 3, 'corner-alt'], [3, 1, 'hook']]) {
        const b = W.open(sg, bx, tier, 0.65);
        const recs = Object.values(W.run(60, R.dodge + 0.4, () => { R.state.health = 2; W.put(160, 160); }));
        out.push({ rc, b, end: b + R.dodge, recs: recs.map(r => ({ kind: r.kind, tell: r.releaseAt - r.tellAt, tellAt: r.tellAt, releaseAt: r.releaseAt, endsAt: r.endsAt, rewarded: r.rewarded })) });
        R.close();
      }
      return out;
    }, tier);
    const floor = { coin: 0.35, bottle: 0.35, ring: 0.35, wall: 0.35, hook: 0.55, dash: 0.6 };
    const bad = [];
    for (const r of rep) {
      if (!r.recs.length) bad.push(r.rc + ':none');
      for (const a of r.recs) {
        if (a.tell < floor[a.kind] - 1e-6) bad.push(r.rc + ':tell ' + a.kind + ' ' + a.tell.toFixed(3));
        if (a.tellAt < r.b - 1e-6 || !(a.endsAt >= a.releaseAt))   /* no upper bound: an open objective loops the song, so soul time runs past the box length */
           bad.push(r.rc + ':window ' + a.kind);
        if (typeof a.rewarded !== 'boolean') bad.push('rewarded type');
      }
    }
    ok(`${tier}: all 8 recipe boxes commit records with tells >= 0.35 s throws / 0.55 s hook / 0.60 s dash, inside the box`, bad.length === 0, bad);
  }

  /* 7. one playable route per recipe, real key events only */
  console.log('\n7. Key-driven routes: hook, lure');
  for (const hz of [30, 60, 120]) {
    for (const [sg, bx, rc, tier] of [[1, 1, 'hook', 'medium'], [1, 2, 'corner', 'medium'], [2, 2, 'corner', 'finalbreath'], [2, 0, 'hook', 'finalbreath']]) {
      const res = await page.evaluate(([hz, sg, bx, rc, tier]) => {
        const W = __W, R = NEU.rhythm, held = {}, sides = {};
        const set = (k, on) => { if (!!held[k] === on) return; held[k] = on; W.key(k, on); };
        W.open(sg, bx, tier, 0.65);
        const bait = { x: 270, y: 260 };
        const recs = W.run(hz, R.dodge + 0.4, (v) => {
          const sf = R.soul(), a = v && v.attacks.find(x => x.kind === 'hook' || x.kind === 'dash');
          if (!sf) return;
          let want = null;
          if (a && (a.state === 'tell' || a.state === 'tip' || a.state === 'dash')) {
            const dx = a.target.x - a.origin.x, dy = a.target.y - a.origin.y, l = Math.hypot(dx, dy) || 1;
            const nx = -dy / l, ny = dx / l, room = (s) => { const px = sf.x + s * nx * 90, py = sf.y + s * ny * 90; return Math.min(px, 320 - px, py, 320 - py); };
            const side = (sides[a.id] ??= room(1) >= room(-1) ? 1 : -1);   /* latch: re-picking every frame flip-flops at the tie */
            want = [side * nx, side * ny];
          } else if (rc === 'corner') want = [Math.sign(bait.x - sf.x) * (Math.abs(bait.x - sf.x) > 8 ? 1 : 0), Math.sign(bait.y - sf.y) * (Math.abs(bait.y - sf.y) > 8 ? 1 : 0)];
          if (rc === 'corner' && a && a.kind === 'dash' && !a.locked) want = [Math.sign(bait.x - sf.x) * (Math.abs(bait.x - sf.x) > 8 ? 1 : 0), Math.sign(bait.y - sf.y) * (Math.abs(bait.y - sf.y) > 8 ? 1 : 0)];
          const w = want || [0, 0];
          set('ArrowLeft', w[0] < -0.4); set('ArrowRight', w[0] > 0.4); set('ArrowUp', w[1] < -0.4); set('ArrowDown', w[1] > 0.4);
        });
        for (const k of Object.keys(held)) set(k, false);
        const all = Object.values(recs), o = { health: R.state.health, kinds: all.map(r => r.kind + ':' + r.state + (r.rewarded ? '+' : '')), attached: all.some(r => r.hitAt) };
        R.close(); return o;
      }, [hz, sg, bx, rc, tier]);
      if (rc === 'hook') ok(`${hz} Hz ${tier} hook route by keys: avoided, no damage`, !res.attached && res.health === 1, res);
      else ok(`${hz} Hz ${tier} lure route by keys: no damage`, res.health >= 1 - 1e-9, res);
    }
  }

  /* 8. Arrow speed and difficulty scaling by tier (approach-time model, tier windows, Bot plays your notes) */
  console.log('\n8. Approach time, tier windows, note density, Bot autoplay');
  await page.evaluate(() => {
    window.seek = (sp) => { window.__clk = window.__clk - NEU.rhythm.songPos() + sp; };
    window.tick = (n = 1, d = 1 / 60) => { for (let i = 0; i < n; i++) { window.__clk += d; NEU.kernel.scenes.rhythm.tick(d); } };
    window.KEYS = ['a', 's', 'w', 'd'];
    window.K = (key, down = true) => document.body.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key, bubbles: true }));
  });
  const TIERS = ['bot', 'easy', 'medium', 'hard', 'vhard', 'ultrakill', 'finalbreath'];
  for (const [vw, vh] of [[1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width: vw, height: vh });
    const sc = await page.evaluate((TIERS) => {
      const R = NEU.rhythm, out = [];
      for (let song = 0; song < 4; song++) {
        const rows = [];
        for (const t of TIERS) {
          NEU.diff.set(t); R.open({ song });
          const g = R.geom(), P = g.P || g.s, half = (17 * P) >> 1, rec = g.strumY + half;
          const up = { t: 10, mine: true }, dn = { t: 10, mine: true, kind: 'mushroom' };
          const app = (g.h - g.strumY) / g.K, appDn = (g.strumY + 17 * P) / g.Kd;
          const spawnUp = R.noteY(up, 10 - app, g), spawnDn = R.noteY(dn, 10 - appDn, g);
          rows.push({ K: g.K, app, appDn, upPx: spawnUp - g.h - half, dnPx: spawnDn + half, recPx: R.noteY(up, 10, g) - rec });
          R.close();
        }
        out.push(rows);
      }
      return out;
    }, TIERS);
    sc.forEach((rows, song) => {
      ok(`${vw}x${vh} song ${song}: K strictly increases bot -> finalbreath`, rows.every((r, i) => i === 0 || r.K > rows[i - 1].K), rows.map(r => r.K));
      ok(`${vw}x${vh} song ${song}: approach >= 0.8 s at every tier (both scroll directions)`, rows.every(r => r.app >= 0.8 - 1e-9 && r.appDn >= 0.8 - 1e-9), rows.map(r => [r.app, r.appDn]));
      ok(`${vw}x${vh} song ${song}: notes spawn on the edge (+-1 px) and land on the receptor`, rows.every(r => Math.abs(r.upPx) <= 1 && Math.abs(r.dnPx) <= 1 && r.recPx === 0), rows.map(r => [r.upPx, r.dnPx, r.recPx]));
    });
    ok(`${vw}x${vh}: song 0 approach is 1.70 s at Bot and 0.80 s at Final Breath`, Math.abs(sc[0][0].app - 1.7) < 1e-6 && Math.abs(sc[0][6].app - 0.8) < 1e-6, [sc[0][0].app, sc[0][6].app]);
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  const dens = await page.evaluate((TIERS) => {
    const R = NEU.rhythm, out = [];
    for (let song = 0; song < 4; song++) for (const seed of [0, 1, 7]) {
      const rows = TIERS.map((t, ti) => {
        const c = R.chart(song, ti, seed), mine = c.notes.filter(n => n.mine);
        const times = mine.map(n => n.t.toFixed(4)), dup = times.length - new Set(times).size;
        return { n: mine.length, holds: mine.filter(n => n.end > n.t).length, off: mine.filter(n => Math.abs((n.t / c.timing.beat) % 1 - 0.5) < 1e-6).length, chords: dup };
      });
      const mono = (f) => rows.every((r, i) => i === 0 || f(r) >= f(rows[i - 1]));
      out.push({ song, seed, counts: rows.map(r => r.n), mono: mono(r => r.n), monoHolds: mono(r => r.holds), monoOff: mono(r => r.off), monoChords: mono(r => r.chords),
        botBare: rows[0].holds === 0 && rows[0].off === 0 && rows[0].chords === 0, tier1NoChords: rows[1].chords === 0, grows: rows[6].n > rows[0].n });
    }
    return out;
  }, TIERS);
  /* strict note superset is not required: chords enter from Medium and their clash can re-lane one note
     (merchant-score.ts chartForSong); density, holds, offbeats and chords only ever grow */
  const densBad = dens.filter(d => !(d.mono && d.monoHolds && d.monoOff && d.monoChords));
  ok('note count, holds, offbeats and chords are non-decreasing bot -> finalbreath for every song and seed', densBad.length === 0, densBad);
  ok('Bot charts are the bare anchors (no holds, offbeats or chords) and Final Breath is denser', dens.every(d => d.botBare && d.grows), dens.filter(d => !(d.botBare && d.grows)));
  ok('no chords on Easy', dens.every(d => d.tier1NoChords), dens);

  /* windows: step the clock early of a note and press the real key; Bot ignores keys */
  const win = await page.evaluate((TIERS) => {
    const R = NEU.rhythm, S = R.state, out = [];
    for (let ti = 1; ti < 7; ti++) {
      NEU.diff.set(TIERS[ti]); R.open({ song: 2 }); R.startSong(2, false);
      const ws = R.WIN_SCALE[ti];
      /* tap notes clear of every soul box (input is ignored inside one) and isolated in their lane
         (a nearer note in the same lane would take the press) */
      const boxes = R.chart(2, ti, 0).timing.boxes;
      const taps = R.notes.filter(n => n.mine && n.end === n.t && !n.kind &&
        boxes.every(b => n.t < b.at - 0.8 || n.t > b.ret + 0.3) &&
        R.notes.every(m => m === n || m.lane !== n.lane || Math.abs(m.t - n.t) > 0.35));
      const probe = (idx, ms) => {
        const n = taps[idx];
        if (!n) return { hit: false, j: '', judged: 0 };
        R.notes.forEach(m => { if (m.t < n.t - 0.4) m.done = m.hit = true; });
        window.seek(n.t - ms / 1000); window.tick(1, 0);
        const before = S.judged; window.K(window.KEYS[n.lane]); window.K(window.KEYS[n.lane], false);
        return { hit: n.hit, j: S.judgement, judged: S.judged - before };
      };
      const sick = probe(10, 45 * ws - 3), good = probe(20, 45 * ws + 3), shit = probe(30, 160 * ws - 3), out4 = probe(40, 160 * ws + 3);
      /* the miss sweep fires at the tier's own window, in wall time */
      const m = taps[60] || taps[taps.length - 1];
      R.notes.forEach(x => { if (x.t < m.t - 0.4) x.done = x.hit = true; });
      window.seek(m.t + 0.9 * 0.160 * ws); window.tick(1, 0); const early = m.done;
      window.seek(m.t + 1.1 * 0.160 * ws); window.tick(1, 0); const late = m.done;
      out.push({ ti, ws, sick: sick.j === 'SICK!!', good: good.j === 'GOOD', shit: shit.hit && shit.j === 'SHIT', beyond: !out4.hit && out4.j !== 'SICK!!', sweep: !early && late });
      R.close();
    }
    NEU.diff.set('bot'); R.open({ song: 2 }); R.startSong(2, false);
    const n = R.notes.filter(x => x.mine && x.end === x.t && !x.kind)[5];
    R.notes.forEach(m => { if (m.t < n.t - 0.4) m.done = m.hit = true; });
    window.seek(n.t - 0.01); window.tick(1, 0);
    window.K(window.KEYS[n.lane]); window.K(window.KEYS[n.lane], false);
    const botKeys = { hit: n.hit, judged: S.judged, misses: S.misses };
    R.close();
    return { out, botKeys, scales: R.WIN_SCALE };
  }, TIERS);
  win.out.forEach(w => ok(`${TIERS[w.ti]} (x${w.ws}): SICK edge 45*x, GOOD past it, SHIT to 160*x, nothing beyond, miss sweep at 160*x`, w.sick && w.good && w.shit && w.beyond && w.sweep, w));
  ok('windows widen on easier tiers and tighten on harder ones', win.scales.every((v, i) => i === 0 || v < win.scales[i - 1]) && win.scales[2] === 1, win.scales);
  ok('Bot ignores real key presses on notes (no double hit, no stray miss)', !win.botKeys.hit && win.botKeys.misses === 0, win.botKeys);

  /* hold-release tolerance scales with the window */
  const drop = await page.evaluate((TIERS) => {
    const R = NEU.rhythm, S = R.state, out = [];
    for (const ti of [3, 6]) {
      NEU.diff.set(TIERS[ti]);
      const ws = R.WIN_SCALE[ti];
      /* the song with the most clean long holds, clear of any soul box (input is ignored there) */
      let holds = [];
      for (let song = 0; song < 4 && holds.length < 2; song++) {
        if (song) R.close();
        R.open({ song }); R.startSong(song, false);
        const boxes = R.chart(song, ti, 0).timing.boxes;
        holds = R.notes.filter(n => n.mine && n.end - n.t > 0.5 && !n.kind &&
          boxes.every(b => n.end < b.at - 0.8 || n.t > b.ret + 0.3) &&
          R.notes.every(m => m === n || m.lane !== n.lane || Math.abs(m.t - n.t) > 0.35));
      }
      const rel = (h, owed) => {
        R.notes.forEach(m => { if (m.t < h.t - 0.4) m.done = m.hit = true; });
        window.seek(h.t - 0.005); window.tick(1, 0);
        window.K(window.KEYS[h.lane]);
        window.seek(h.end - owed); window.tick(1, 0);
        const s0 = S.score; window.K(window.KEYS[h.lane], false);
        return S.score - s0;
      };
      out.push({ ti, n: holds.length, over: holds[0] ? rel(holds[0], 0.16 * ws + 0.01) : NaN, under: holds[1] ? rel(holds[1], 0.16 * ws - 0.01) : NaN });
      R.close();
    }
    return out;
  }, TIERS);
  drop.forEach(d => ok(`${TIERS[d.ti]}: a hold released more than 0.16*scale early loses score, inside it does not`, d.n >= 2 && d.over < -10 && d.under > -1, d));

  /* Bot: every song is cleared by autoplay alone, nothing missed */
  for (const song of [0, 1, 2, 3]) {
    const pre = pageErrs.length;
    const bot = await page.evaluate((song) => {
      const R = NEU.rhythm, S = R.state, gfx = NEU.gfx; NEU.gfx = null;
      NEU.diff.set('bot'); R.open({ song });
      const heads = R.notes.filter(n => n.mine && n.kind !== 'bomb').length, bombs = R.notes.filter(n => n.kind === 'bomb');
      let f = 0, lost = false;
      try { while (!R.done && f < 30 * 400) { window.__clk += 1 / 30; NEU.kernel.scenes.rhythm.tick(1 / 30); f++; if (!R.running && !R.done) { lost = true; break; } } }
      finally { NEU.gfx = gfx; }
      return { done: !!R.done, lost, secs: f / 30, heads, judged: S.judged, sick: S.sick, good: S.good, misses: S.misses, acc: S.acc,
               bombsHit: bombs.filter(b => b.hit).length, style: S.stylePct };
    }, song);
    ok(`Bot clears song ${song} by itself: every head SICK, 0 misses, 0 good/bad/shit, 100% accuracy, bombs untouched`,
      bot.done && !bot.lost && bot.sick === bot.heads && bot.judged === bot.heads && bot.good === 0 && bot.misses === 0 && bot.acc === 1 && bot.bombsHit === 0, bot);
    ok(`Bot song ${song}: no console errors`, pageErrs.length === pre, pageErrs.slice(pre));
    await page.evaluate(() => NEU.rhythm.close());
  }

  /* Bot carries a hold to its end: tier 0 charts hold none, so stretch three taps into 2-beat holds and let autoplay run */
  {
    const pre = pageErrs.length;
    const hold = await page.evaluate(() => {
      const R = NEU.rhythm, S = R.state, gfx = NEU.gfx; NEU.gfx = null;
      NEU.diff.set('bot'); R.open({ song: 0 });
      const bl = 60 / 104, hs = R.notes.filter(n => n.mine && !n.kind && n.t > 10 && n.end === n.t).filter((n, i) => i % 20 === 0).slice(0, 3);
      hs.forEach(n => { n.end = n.t + 2 * bl; });
      const last = hs[hs.length - 1]; let f = 0;
      try { while (!last.done && f < 30 * 120) { window.__clk += 1 / 30; NEU.kernel.scenes.rhythm.tick(1 / 30); f++; } }
      finally { NEU.gfx = gfx; }
      const o = { n: hs.length, held: hs.map(n => n.hb), done: hs.map(n => n.done), misses: S.misses, running: R.running };
      R.close(); return o;
    });
    ok('Bot carries every hold to its end (2 beats held, no miss)', hold.n === 3 && hold.done.every(Boolean) && hold.held.every(b => Math.abs(b - 2) < 0.1) && hold.misses === 0, hold);
    ok('Bot hold: no console errors', pageErrs.length === pre, pageErrs.slice(pre));
  }

  /* what the painter actually draws: a note's on-screen travel (spawn edge -> receptor) is approachS, it starts off-screen
     (no pop-in) and a hold tail scales with K. Pixi sprites are read as they are added; the clock is stepped. */
  for (const [vw, vh] of [[1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width: vw, height: vh });
    const trav = await page.evaluate((TIERS) => {
      const R = NEU.rhythm, out = [], px = NEU.gfx.pixi, CP = px.Container.prototype, orig = CP.addChild, present = NEU.gfx.present;
      let rec = null;
      CP.addChild = function (...ch) { if (rec) for (const c of ch) if (c instanceof px.Sprite) rec.push([c.position.x, c.position.y, c.width, c.height]); return orig.apply(this, ch); };
      NEU.gfx.present = () => {};
      try {
        for (const song of [0, 1, 2, 3]) for (const ti of [0, 2, 6]) {
          NEU.diff.set(TIERS[ti]); R.open({ song }); R.startSong(song, false);
          const g = R.geom(), P = g.P, half = (17 * P) >> 1, recY = g.strumY + half, dt = 1 / 60;
          const boxes = R.chart(song, ti, 0).timing.boxes;
          /* clear of every soul box and its ease-in, so the arrows are on screen for the whole approach */
          const clear = (m, a) => boxes.every(b => m.t < b.at - 0.6 - 0.05 || m.t - a - 0.3 > b.ret);
          for (const kind of ['reg', 'mush']) {
            const a0 = kind === 'mush' ? (g.strumY + 17 * P) / g.Kd : (g.h - g.strumY) / g.K;
            const n = R.notes.find(m => m.mine && m.t > 3 && m.end === m.t && (kind === 'mush' ? m.kind === 'mushroom' : !m.kind) && clear(m, a0));
            if (!n) { out.push({ song, ti, kind, none: true }); continue; }
            R.notes.forEach(m => { if (m !== n && (m.t < n.t - 0.5 || (m.lane === n.lane && m.t < n.t + 3))) m.done = m.hit = true; });
            const dn = R.dirOf(n), app = dn < 0 ? (g.strumY + 17 * P) / g.Kd : (g.h - g.strumY) / g.K, x = g.mineX + n.lane * g.pitch;
            window.__clk = window.__clk - R.songPos() + (n.t - app - 0.25); NEU.kernel.scenes.rhythm.tick(0);
            const s = [];
            for (let i = 0; i < Math.round((app + 0.5) / dt); i++) {
              rec = []; window.__clk += dt; NEU.kernel.scenes.rhythm.tick(dt);
              const sp = R.songPos(), hs = rec.filter(r => Math.abs(r[0] + r[2] / 2 - (x + 17 * P / 2)) < 2).map(r => r[1] + r[3] / 2).filter(c => Math.abs(c - recY) > 3 * P);
              rec = null; if (hs.length) s.push([sp, hs[0]]);
            }
            const mid = s.slice(Math.floor(s.length * 0.3), Math.floor(s.length * 0.6));
            const slope = (mid[mid.length - 1][1] - mid[0][1]) / (mid[mid.length - 1][0] - mid[0][0]), edge = dn < 0 ? -half : g.h + half;
            const obs = (recY - edge) / slope;
            out.push({ song, ti, kind, app, obs, rel: obs / app - 1, offscreen: dn < 0 ? s[0][1] <= edge + Math.abs(slope) * dt : s[0][1] >= edge - Math.abs(slope) * dt });
          }
          /* a hold, whole on screen at sp = end - 0.95 approach: the drawn head-top -> cap-bottom extent is hold time x K + half a head */
          R.close(); R.open({ song }); R.startSong(song, false);   /* the reg / mushroom probes marked earlier notes done */
          const hd = R.notes.find(m => m.mine && !m.kind && m.end > m.t && clear(m, (g.h - g.strumY) / g.K));
          if (!hd) out.push({ song, ti, kind: 'tail', none: true });
          else {
            R.notes.forEach(m => { if (m !== hd && (m.t < hd.t - 0.5 || (m.lane === hd.lane && m.t < hd.end + 3))) m.done = m.hit = true; });
            const ap = (g.h - g.strumY) / g.K, x = g.mineX + hd.lane * g.pitch;
            window.__clk = window.__clk - R.songPos() + (hd.end - 0.95 * ap); NEU.kernel.scenes.rhythm.tick(0);
            rec = []; window.__clk += 1 / 60; NEU.kernel.scenes.rhythm.tick(1 / 60); const col = rec.filter(r => Math.abs(r[0] + r[2] / 2 - (x + 17 * P / 2)) < 2 && !(r[3] === 17 * P && r[1] === g.strumY)); rec = null;
            const drawn = col.length ? Math.max(...col.map(r => r[1] + r[3])) - Math.min(...col.map(r => r[1])) : 0;
            out.push({ song, ti, kind: 'tail', drawn, want: (hd.end - hd.t) * g.K + half, P, sprites: col.length });
          }
          R.close();
        }
      } finally { CP.addChild = orig; NEU.gfx.present = present; }
      return out;
    }, TIERS);
    const live = trav.filter(r => !r.none);
    ok(`${vw}x${vh}: drawn notes travel spawn edge -> receptor in approachS (+-3%), regular and mushroom, every song at Bot / Medium / Final Breath`, live.filter(r => r.kind === 'reg').length === 12 && live.filter(r => r.kind === 'mush').length === 9 && live.every(r => r.kind === 'tail' || Math.abs(r.rel) < 0.03), live.filter(r => r.kind !== 'tail' && !(Math.abs(r.rel) < 0.03)));
    ok(`${vw}x${vh}: drawn notes first appear off-screen (no pop-in)`, live.every(r => r.kind === 'tail' || r.offscreen), live.filter(r => r.kind !== 'tail' && !r.offscreen));
    ok(`${vw}x${vh}: the drawn hold tail scales with K (head top -> cap bottom = hold time x K + half a head, +-1 head px)`, live.filter(r => r.kind === 'tail').length >= 4 && live.filter(r => r.kind === 'tail').every(r => Math.abs(r.drawn - r.want) <= r.P), live.filter(r => r.kind === 'tail'));
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  /* one frame at Bot and at Hard (evidence; tests/evidence is gitignored) */
  fs.mkdirSync(path.join(ROOT, 'tests', 'evidence', 'speed'), { recursive: true });
  for (const [t, name] of [[0, 'bot'], [3, 'hard']]) {
    await page.evaluate(([tier]) => {
      const R = NEU.rhythm; NEU.diff.set(tier); R.open({ song: 2 }); R.startSong(2, false);
      const n = R.notes.find(m => m.mine && m.t > 20);
      R.notes.forEach(m => { if (m.t < n.t - 0.3) m.done = m.hit = true; });
      window.seek(n.t - 0.45); window.tick(2, 0);
    }, [TIERS[t]]);
    await page.screenshot({ path: path.join(ROOT, 'tests', 'evidence', 'speed', name + '.png') });
    await page.evaluate(() => NEU.rhythm.close());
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
