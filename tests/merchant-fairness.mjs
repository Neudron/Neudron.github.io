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
        if (a.tellAt < r.b - 1e-6 || a.releaseAt > r.end + 1e-6 || !(a.endsAt >= a.releaseAt)) bad.push(r.rc + ':window ' + a.kind);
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

  console.log('\nFairness summary:', JSON.stringify(report));
  ok('zero page errors in fairness suite', pageErrs.length === 0, pageErrs);
  await ctx.close();
} finally {
  await browser.close();
  await srv.close();
}

console.log('\nmerchant-fairness: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
