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
const VISUAL_ONLY = process.argv.includes('--visual-only');
const OBJECTIVES_ONLY = process.argv.includes('--objectives-only');
const SKIP_CORE = VISUAL_ONLY || OBJECTIVES_ONLY;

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
    deviceScaleFactor: 1,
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
  if (!SKIP_CORE || OBJECTIVES_ONLY) {
  /* ── Objective gates: every authored box at Bot / Easy / Medium / Hard ─ */
  console.log('\nObjective exit matrix: every song box at Bot / Easy / Medium / Hard');
  {
    const { ctx, page, pageErrs } = await openPage();
    const tiers = ['bot', 'easy', 'medium', 'hard'];
    const boxCounts = await page.evaluate(() => {
      const R = NEU.rhythm, counts = [];
      for (let song = 0; song < 4; song++) { R.close(); R.open({ song }); counts[song] = R.boxes.length; }
      R.close(); return counts;
    });
    let actual = 0;
    for (const tier of tiers) for (let song = 0; song < 4; song++) for (let box = 0; box < boxCounts[song]; box++) {
      const r = await page.evaluate(([tier, song, box]) => {
        const R = NEU.rhythm, S = R.state;
        R.close(); NEU.diff.set(tier); R.open({ song }); R.startSong(song, false);
        const b = R.breaks[box], beat = 60 / R.bpm[0], recipe = R.boxes[box].recipe || 'coin';
        for (const n of R.notes) if (n.mine && n.t < R.returnAt[box]) { n.done = true; n.hit = true; }
        const seekTo = target => { window.__clk = window.__clk - R.songPos() + target; };
        const stepFrames = n => { for (let k = 0; k < n; k++) { window.__clk += 1 / 60; NEU.kernel.scenes.rhythm.tick(1 / 60); } };
        seekTo(b + 0.05); stepFrames(2);
        let objective = null;
        for (let tries = 0; tries < 8; tries++) {
          seekTo(b + 14 * beat + 0.02); stepFrames(2);
          const o = S.breakView && S.breakView.objective;
          if (o) objective = { label: o.label, got: o.got, need: o.need, done: o.done, forced: o.forced, loops: o.loops };
          if (objective && objective.done) break;
        }
        const row = { tier, song, recipe, objective, out: false, returned: false, hazards: -1, telegraphs: -1 };
        seekTo(b + R.dodge + 0.1); stepFrames(2);
        row.out = S.brk === 'out' && S.hazards.length === 0 && S.telegraphs.length === 0;
        seekTo(R.returnAt[box] + 0.03); stepFrames(2);
        row.returned = S.mode === 'chart' && S.boxA === 0 && !S.fbox && !R.soul();
        row.hazards = S.hazards.length; row.telegraphs = S.telegraphs.length;
        R.close(); return row;
      }, [tier, song, box]);
      actual++;
      const o = r.objective;
      const resolved = o && o.done && (o.forced ? o.loops === 6 : o.got >= o.need);
      ok(`${r.tier}/song ${r.song}/${r.recipe}: objective resolves and box returns cleanly`, resolved && r.out && r.returned && r.hazards === 0 && r.telegraphs === 0, r);
    }
    const expected = boxCounts.reduce((sum, n) => sum + n, 0) * tiers.length;
    ok('matrix covers every authored song box at all four tiers', actual === expected && expected > 0, { actual, expected });
    ok('zero page errors in objective matrix', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }
  }

  if (!SKIP_CORE) {
  {
    const { ctx, page, seek, tick } = await openPage();
    const at = await page.evaluate(() => {
      NEU.rhythm.open();
      return NEU.rhythm.breaks[0] + 0.06;
    });
    await seek(at);
    await tick(1, 0);
    const parity = await page.evaluate(() => {
      const R = NEU.rhythm, D = NEU.danmaku, f = R.soul(), S = R.state;
      const scale = R.geom().boxScale, dt = 1 / 60;
      const send = (key, down, repeat = false) => window.dispatchEvent(new KeyboardEvent(
        down ? 'keydown' : 'keyup', { key, repeat, bubbles: true }));
      const step = () => { window.__clk += dt; NEU.kernel.scenes.rhythm.tick(dt); };
      const near = (a, b) => Math.abs(a - b) < 0.01;

      send('ArrowRight', true);
      const x = f.x;
      step();
      const normal = near((f.x - x) * scale, D.SPEED * dt);
      send('Shift', true);
      const focusedX = f.x;
      step();
      const focus = near((f.x - focusedX) * scale, D.FOCUS * dt);
      send('Shift', false);
      send('ArrowRight', false);

      f.x = -1;
      step();
      const edge = near(f.x * scale, 7);
      f.x = 160;
      send('ArrowUp', true);
      send('x', true, true);
      const ignoresRepeat = f.dashCd === 0;
      send('x', true);
      const cooldown = near(f.dashCd, 0.8);
      const y = f.y;
      step();
      const heldDash = near((y - f.y) * scale, 640 * dt);
      send('ArrowUp', false);

      f.dashT = 0;
      f.dashI = 0;
      const coin = (x, y, vx = 0) => ({ kind: 'coin', x, y, vx, vy: 0, entered: true });
      S.hazards = [coin(f.x, f.y), coin(319.5, 200, 120)];
      const hp = S.health;
      step();
      const exitCull = S.hazards.length === 1;
      const tookHit = S.health < hp && near(S.soulInv, NEU.boss.iframes(D.IFRAMES)) && f.dashI === 0;
      const postHit = S.health;
      step();
      return { normal, focus, edge, ignoresRepeat, cooldown, heldDash, exitCull, tookHit,
        protectedAfterHit: S.health === postHit };
    });
    assert.deepEqual(parity, { normal: true, focus: true, edge: true, ignoresRepeat: true, cooldown: true,
      heldDash: true, exitCull: true, tookHit: true, protectedAfterHit: true });
    ok('Merchant shares SCal movement, focus, wall inset, dash, hit immunity and projectile exit rules', true);
    await ctx.close();
  }

  /* ── 1. Preserved song, chart timestamps, controls & viewports ───── */
  console.log('\n1. Preserved chart timing controls & desktop layout at 960x540, 1280x720, 2560x1080');
  {
    const { ctx, page, pageErrs, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
    await page.evaluate(() => { NEU.rhythm.open(); });
    const ctrl = await page.evaluate(() => {
      const R = NEU.rhythm;
      const mine = R.notes.filter(n => n.mine);
      return {
        breaks: R.breaks,
        returnAt: R.returnAt,
        stats: R.stats(),
        firstTap: mine.find(n => !n.kind && n.end === n.t),
        firstCoin: mine.find(n => n.kind === 'coin')
      };
    });
    const bar0 = 240 / 104;
    ok('first soul break at bar 8 of Small Change (18.46 s), return on the downbeat 4 bars on', Math.abs(ctrl.breaks[0] - 8 * bar0) < 1e-6 && Math.abs(ctrl.returnAt[0] - 12 * bar0) < 1e-6 && ctrl.breaks.length === 2, ctrl.breaks);
    ok('first tap is the lane-0 answer to the opening call, four beats in', Math.abs(ctrl.firstTap.t - 4 * 60 / 104) < 1e-6 && ctrl.firstTap.lane === 0, ctrl.firstTap);
    ok('first coin rides an answer note', !!ctrl.firstCoin && ctrl.firstCoin.lane >= 0, ctrl.firstCoin);
    ok('chart maxGap preserved (<= 1.78s)', ctrl.stats.maxGap <= 1.781 && ctrl.stats.count >= 64, ctrl.stats);

    /* Judge tap, hold, and mushroom on the step clock */
    await seek(ctrl.firstTap.t);
    await tick(1, 0);
    await page.keyboard.press('ArrowLeft');
    const tapRes = await page.evaluate(() => {
      const n = NEU.rhythm.notes.find(x => x.mine && !x.kind && x.end === x.t);
      return { hit: n.hit, done: n.done, score: NEU.rhythm.state.score, judged: NEU.rhythm.state.judged };
    });
    ok('tap note judged on step clock', tapRes.hit === true && tapRes.done === true && tapRes.score > 0, tapRes);

    /* Pulling Strings introduces the reverse mushroom */
    await page.evaluate(() => { NEU.rhythm.startSong(1, false); });
    /* Reverse-scroll mushroom check via noteY / dirOf */
    const scrollChk = await page.evaluate(() => {
      const R = NEU.rhythm, g = R.geom(), rec = g.strumY + (17 * g.s >> 1);
      const m = R.notes.find(x => x.kind === 'mushroom');
      const r = R.notes.find(x => x.mine && !x.kind && x.t > m.t);
      return {
        dirM: R.dirOf(m), dirR: R.dirOf(r),
        mAbove: R.noteY(m, m.t - 0.5, g) < rec,
        rBelow: R.noteY(r, r.t - 0.5, g) > rec
      };
    });
    ok('mushroom falls from above, regular note rises from below', scrollChk.dirM === -1 && scrollChk.dirR === 1 && scrollChk.mAbove && scrollChk.rBelow, scrollChk);

    /* Hit the first mushroom note */
    const mush = await page.evaluate(() => {
      const m = NEU.rhythm.notes.find(x => x.kind === 'mushroom');
      for (const n of NEU.rhythm.notes) if (n.mine && n.t < m.t - 0.1) { n.done = true; n.hit = true; }
      return { t: m.t, lane: m.lane };
    });
    await seek(mush.t);
    await tick(1, 0);
    await page.keyboard.press(['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'][mush.lane]);
    const mushHit = await page.evaluate(() => {
      const m = NEU.rhythm.notes.find(x => x.kind === 'mushroom');
      return { hit: m.hit, swayUntil: NEU.rhythm.state.swayUntil };
    });
    ok('mushroom note judged on step clock', mushHit.hit === true && mushHit.swayUntil > mush.t, mushHit);

    /* Rebound key works for both rhythm lane 0 and soul left movement */
    await page.evaluate(() => { NEU.keys.reset(); NEU.keys.set('a', 'j'); });
    const lane0Note = await page.evaluate(() => {
      for (const n of NEU.rhythm.notes) if (n.mine && n.t < 4.5) { n.done = true; n.hit = true; }
      return NEU.rhythm.notes.find(n => n.mine && !n.kind && n.lane === 0 && n.t > 5 && n.t < 10);
    });
    await seek(lane0Note.t);
    await tick(1, 0);
    await page.keyboard.press('j');
    const reboundHit = await page.evaluate((t) => {
      const n = NEU.rhythm.notes.find(x => x.mine && !x.kind && x.lane === 0 && Math.abs(x.t - t) < 0.001);
      return !!(n && n.hit);
    }, lane0Note.t);
    ok('rebound lane key (a->j) hits canonical lane 0 note', reboundHit);
    await page.evaluate(() => { NEU.keys.reset(); });

    /* Pause + blur in chart mode */
    await page.keyboard.press('Escape');
    const pChart0 = await page.evaluate(() => ({ paused: NEU.rhythm.state.paused, sp: NEU.rhythm.songPos() }));
    await page.evaluate(() => { window.__clk += 1.5; });
    const pChart1 = await page.evaluate(() => ({ paused: NEU.rhythm.state.paused, sp: NEU.rhythm.songPos() }));
    ok('pause in chart mode freezes songPos', pChart0.paused && pChart1.paused && Math.abs(pChart1.sp - pChart0.sp) < 0.01);
    await page.keyboard.press('Escape');

    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    const blurPaused = await page.evaluate(() => NEU.rhythm.state.paused);
    ok('keyboard/window focus loss pauses round', blurPaused === true);
    await page.keyboard.press('Escape');

    /* Viewport layout checks */
    for (const [vw, vh] of [[960, 540], [1280, 720], [2560, 1080]]) {
      await page.setViewportSize({ width: vw, height: vh });
      await seek(4.6);
      await tick(2);
      const lay = await page.evaluate(() => {
        const R = NEU.rhythm, g = R.geom();
        const msg = document.getElementById('fnfMsg');
        const msgRect = msg && !msg.hidden ? msg.getBoundingClientRect() : null;
        return {
          w: g.w, h: g.h, s: g.s, cs: g.cs, who: g.who,
          mineX: g.mineX, colLeft: g.colLeft, strumY: g.strumY, head: g.head, pitch: g.pitch,
          by: g.by, statusH: g.statusH, scoreY: g.scoreY, stage: g.stage,
          bar: g.bar, tp: g.tp, ctr: g.ctr, k: g.k, dlgY: g.dlgY, dlgH: g.dlgH, hudX: g.hudX, hudW: g.hudW, boxCx: g.boxCx, boxCy: g.boxCy, playerY: g.playerY,
          boxX: g.boxX, boxY: g.boxY, boxSize: g.boxSize,
          msgTop: msgRect ? msgRect.top : g.h
        };
      });
      ok(`${vw}x${vh}: Merchant left & Player right of the tray, tray centred on the design box`,
        lay.who[0] + 16 <= lay.boxX && lay.who[1] - 16 >= lay.boxX + lay.boxSize && Math.abs(lay.boxCx - (lay.boxX + (lay.boxSize >> 1))) <= 1, lay);
      ok(`${vw}x${vh}: arrow column centered on Player`,
        Math.abs((lay.colLeft + 2 * lay.pitch) - lay.who[1]) <= 1, { colLeft: lay.colLeft, pitch: lay.pitch, px: lay.who[1] });
      ok(`${vw}x${vh}: receptors sit above the Player's feet`,
        lay.strumY + 17 * lay.s <= lay.playerY, { strumY: lay.strumY, s: lay.s, playerY: lay.playerY });
      ok(`${vw}x${vh}: integer arrow & sprite scales, column inside the screen`,
        Number.isInteger(lay.s) && Number.isInteger(lay.cs) &&
        lay.mineX >= 16 && lay.mineX + 4 * lay.pitch <= vw - 16 && lay.strumY >= 16, lay);
      ok(`${vw}x${vh}: TP gauge far left, style bar bottom, counter top right, all on screen and apart`,
        lay.tp.x >= 0 && lay.tp.x + lay.tp.w < lay.mineX - 40 && lay.tp.x < lay.who[0] - 60 &&
        lay.bar.y + lay.bar.h <= vh && lay.bar.y > lay.boxY + lay.boxSize &&
        lay.ctr.x + lay.ctr.w <= vw && lay.ctr.y >= 0 && lay.ctr.y + lay.ctr.h <= lay.strumY &&
        lay.dlgY + lay.dlgH < lay.tp.y, lay);
    }

    ok('zero page errors in section 1', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  /* ── 2. Break boundaries, Pixi mask, resize, pause & reduced motion ─ */
  console.log('\n2. Phase boundaries, center square, Pixi mask, resize & reduced motion');
  {
    const { ctx, page, pageErrs, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
    const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
    const ret0 = await page.evaluate(() => NEU.rhythm.returnAt[0]);
    await page.evaluate((b) => {
      NEU.rhythm.open();
      for (const n of NEU.rhythm.notes) if (n.mine && n.t < b + 8.5) { n.done = true; n.hit = true; }
    }, b0);

    /* Pre-entry: box, heart, attack layer absent */
    await seek(b0 - 0.75);
    await tick(2);
    const pre = await page.evaluate(() => {
      const R = NEU.rhythm, st = R.state, g = R.geom();
      return { mode: st.mode, boxA: st.boxA, fbox: !!st.fbox, hazards: st.hazards.length, who: g.who, by: g.by, scoreY: g.scoreY };
    });
    ok('pre-entry: box, heart and attack layer absent', pre.mode === 'chart' && pre.boxA === 0 && !pre.fbox && pre.hazards === 0, pre);

    /* Entry: heart leaves chest, arrows fold, square opens */
    await seek(b0 - 0.35);
    await tick(2);
    const midIn = await page.evaluate(() => {
      const R = NEU.rhythm, st = R.state;
      return { mode: st.mode, brk: st.brk, boxA: st.boxA, arrowA: st.arrowA, soulx: st.soulx, souly: st.souly };
    });
    ok('entry: break=in, box opening, arrows folding', midIn.mode === 'break' && midIn.brk === 'in' && midIn.boxA > 0 && midIn.arrowA < 1, midIn);

    /* Dash gated to active dodge only */
    await seek(b0 - 0.35);
    await tick(1);
    await page.keyboard.press('x');
    const dashInEntry = await page.evaluate(() => NEU.rhythm.soul().dashT);
    ok('dash X gated off during entry transition', dashInEntry === 0, dashInEntry);

    /* Start of dodge: square fully open, heart inside, Pixi mask matches square, anchors unchanged */
    await seek(b0 + 0.05);
    await tick(2);
    const dodgeStart = await page.evaluate(() => {
      const R = NEU.rhythm, st = R.state, g = R.geom();
      const root = NEU.gfx.root('rhythm');
      function findMasked(node) {
        if (!node) return null;
        if (node.mask) return node;
        for (const c of (node.children || [])) { const f = findMasked(c); if (f) return f; }
        return null;
      }
      const m = findMasked(root);
      return {
        mode: st.mode, brk: st.brk, boxA: st.boxA,
        fw: st.fbox ? st.fbox.w : 0, fh: st.fbox ? st.fbox.h : 0,
        soulx: st.soulx, souly: st.souly,
        who: g.who, by: g.by, scoreY: g.scoreY,
        boxX: g.boxX, boxY: g.boxY, boxSize: g.boxSize,
        hasMask: !!m,
        leftActorMax: g.who[0] + Math.ceil(9.5 * g.cs),
        rightActorMin: g.who[1] - Math.ceil(9.5 * g.cs)
      };
    });
    ok('dodge start: square fully open (320x320 arena) & heart inside',
      dodgeStart.brk === 'dodge' && dodgeStart.boxA === 1 && dodgeStart.fw === 320 && dodgeStart.fh === 320 &&
      dodgeStart.soulx >= 0 && dodgeStart.soulx <= 320 && dodgeStart.souly >= 0 && dodgeStart.souly <= 320, dodgeStart);
    ok('dodge start: square clears widest actor poses by >=16px',
      dodgeStart.boxX >= dodgeStart.leftActorMax + 16 && dodgeStart.boxX + dodgeStart.boxSize <= dodgeStart.rightActorMin - 16, dodgeStart);
    ok('dodge start: actor anchors & HUD unchanged across break',
      dodgeStart.who[0] === pre.who[0] && dodgeStart.who[1] === pre.who[1] && dodgeStart.by === pre.by && dodgeStart.scoreY === pre.scoreY, { pre, dodgeStart });
    ok('dodge start: Pixi mask present on attack container', dodgeStart.hasMask === true, dodgeStart);

    /* Advance into wave 1, resize during dodge, verify state preserved & projection updated */
    await seek(b0 + 0.6);
    await tick(4);
    const beforeResize = await page.evaluate(() => {
      const R = NEU.rhythm, st = R.state, g = R.geom();
      return { spawnN: st.spawnN, haz: st.hazards.length, soulx: st.soulx, souly: st.souly,
               scrX: g.boxX + st.soulx * g.boxScale, scrY: g.boxY + st.souly * g.boxScale, boxSize: g.boxSize };
    });
    await page.setViewportSize({ width: 960, height: 540 });
    await tick(1, 0);
    const afterResize = await page.evaluate(() => {
      const R = NEU.rhythm, st = R.state, g = R.geom();
      return { spawnN: st.spawnN, haz: st.hazards.length, soulx: st.soulx, souly: st.souly,
               scrX: g.boxX + st.soulx * g.boxScale, scrY: g.boxY + st.souly * g.boxScale, boxSize: g.boxSize };
    });
    ok('resize during dodge preserves arena soul/wave while updating screen projection',
      afterResize.spawnN === beforeResize.spawnN && afterResize.soulx === beforeResize.soulx &&
      afterResize.souly === beforeResize.souly && afterResize.boxSize !== beforeResize.boxSize &&
      afterResize.scrX !== beforeResize.scrX, { beforeResize, afterResize });

    /* Pause and resize while paused */
    await page.keyboard.press('Escape');
    const pausedSp0 = await page.evaluate(() => ({ paused: NEU.rhythm.state.paused, sp: NEU.rhythm.songPos() }));
    await page.evaluate(() => { window.__clk += 2.5; });
    await page.setViewportSize({ width: 1280, height: 720 });
    const pausedAfter = await page.evaluate(() => ({ paused: NEU.rhythm.state.paused, sp: NEU.rhythm.songPos(), boxSize: NEU.rhythm.geom().boxSize }));
    ok('resize while paused keeps songPos frozen and updates box projection',
      pausedSp0.paused && pausedAfter.paused && Math.abs(pausedAfter.sp - pausedSp0.sp) < 0.01 && pausedAfter.boxSize > afterResize.boxSize, { pausedSp0, pausedAfter });
    await page.keyboard.press('Escape');

    /* Return & handoff: held direction continues moving soul, does not fire stale chart hit */
    const preLeftX = await page.evaluate(() => NEU.rhythm.state.soulx);
    await page.keyboard.down('ArrowLeft');
    await tick(10);
    const movedLeft = await page.evaluate(() => ({
      soulx: NEU.rhythm.state.soulx, paused: NEU.rhythm.state.paused,
      brk: NEU.rhythm.state.brk, frozen: NEU.juice.frozen()
    }));
    ok('held ArrowLeft moves soul left during dodge', movedLeft.soulx < preLeftX - 5, { preLeftX, movedLeft });

    /* Boxes end on their objective, not the timer: run the song loop out to the forced finish first. */
    const loopBeat = await page.evaluate(() => 60 / NEU.rhythm.bpm[0]);
    for (let n = 0; n < 8; n++) {
      if (await page.evaluate(() => { const o = NEU.rhythm.state.breakView && NEU.rhythm.state.breakView.objective; return !!(o && o.done); })) break;
      await seek(b0 + 14 * loopBeat + 0.02);
      await tick(2);
    }
    ok('objective finishes (forced) after the loop budget', await page.evaluate(() => NEU.rhythm.state.breakView.objective.done), null);
    const dodge0 = await page.evaluate(() => NEU.rhythm.dodge);
    await seek(b0 + dodge0 + 0.1);
    await tick(2);
    const inOut = await page.evaluate(() => ({ brk: NEU.rhythm.state.brk, haz: NEU.rhythm.state.hazards.length }));
    ok('return phase clears hazards immediately', inOut.brk === 'out' && inOut.haz === 0, inOut);

    await seek(ret0 + 0.03);
    await tick(2);
    const returned = await page.evaluate(() => {
      const st = NEU.rhythm.state, R = NEU.rhythm;
      const retNote = R.notes.find(x => x.mine && Math.abs(x.t - R.returnAt[0]) < 0.01);
      return {
        mode: st.mode, boxA: st.boxA, fbox: !!st.fbox, arrowA: st.arrowA,
        soul: !!R.soul(), retNoteHit: retNote ? retNote.hit : null, judged: st.judged
      };
    });
    ok('on RETURN_AT: box/heart/attack absent, chart restored, held key did NOT auto-hit',
      returned.mode === 'chart' && returned.boxA === 0 && !returned.fbox && returned.arrowA === 1 && !returned.soul && returned.retNoteHit === false, returned);
    await page.keyboard.up('ArrowLeft');

    /* Fresh press hits return note */
    const retLane = await page.evaluate(() => { const R = NEU.rhythm; return R.notes.find(x => x.mine && Math.abs(x.t - R.returnAt[0]) < 0.01).lane; });
    await page.keyboard.press(['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'][retLane]);
    const freshHit = await page.evaluate(() => {
      const R = NEU.rhythm;
      const retNote = R.notes.find(x => x.mine && Math.abs(x.t - R.returnAt[0]) < 0.01);
      return retNote ? retNote.hit : false;
    });
    ok('fresh press after release hits return downbeat note', freshHit === true, freshHit);

    ok('zero page errors in section 2', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  /* Reduced motion snaps transitions with no heart arc */
  {
    const { ctx, page, pageErrs, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 }, reduced: true });
    const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
    await page.evaluate((b) => {
      NEU.rhythm.open();
      for (const n of NEU.rhythm.notes) if (n.mine && n.t < b + 8.5) { n.done = true; n.hit = true; }
    }, b0);
    await seek(b0 - 0.5);
    await tick(1);
    const rmIn = await page.evaluate(() => ({ mode: NEU.rhythm.state.mode, boxA: NEU.rhythm.state.boxA, sx: NEU.rhythm.state.soulx, sy: NEU.rhythm.state.souly }));
    ok('reduced motion snaps square open and heart to center with no arc', rmIn.boxA === 1 && rmIn.sx === 160 && rmIn.sy === 160, rmIn);
    ok('zero page errors in reduced motion check', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  /* ── 3. Four seeded attacks at medium & finalbreath, hit/graze gates ─ */
  console.log('\n3. Four attacks (survival + hit + pre-entry culling + i-frames + wall reachability)');
  for (const tier of ['medium', 'finalbreath']) {
    const { ctx, page, pageErrs, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
    await page.evaluate((t) => { NEU.diff.set(t); NEU.rhythm.open({ song: 2 }); }, tier);
    /* the four thrown vocabularies: coin (song 0 box 0), bottle (1/0), ring (2/1), wall (2/3); hook and dash live in merchant-fairness */
    const PATS = [[0, 0], [1, 0], [2, 1], [2, 3]];
    const breaks = await page.evaluate((ps) => { const R = NEU.rhythm, out = []; for (const [sg, bx] of ps) { R.open({ song: sg }); out.push([R.breaks[bx], R.returnAt[bx], sg]); } return out; }, PATS);

    for (let pat = 0; pat < 4; pat++) {
      /* Survival path with simple reactive movement across 8s dodge */
      const surv = await page.evaluate(([[b, ret, sg], p]) => {
        const R = NEU.rhythm;
        R.open({ song: sg });
        for (const n of R.notes) if (n.t < ret) { n.done = true; n.hit = true; }
        window.__clk = window.__clk - R.songPos() + (b - 0.65);
        NEU.kernel.scenes.rhythm.tick(1 / 60);
        const setKey = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k, bubbles: true }));
        const held = {};
        const set = (k, on) => { if (!!held[k] === on) return; held[k] = on; setKey(k, on); };
        let sawTele = false, sawHaz = false;
        const SPD = NEU.danmaku.SPEED / R.geom().boxScale;
        for (let f = 0; f < 30 * (ret - b); f++) {
          window.__clk += 1 / 30;
          const st = R.state;
          if (st.telegraphs && st.telegraphs.length > 0) sawTele = true;
          if (st.hazards && st.hazards.length > 0) sawHaz = true;
          if (st.mode === 'break' && st.brk === 'dodge') {
            const hz = st.hazards.filter(h => !h.broke);
            let best = [0, 0], bs = -1e9;
            for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
              const norm = dx && dy ? 0.7071 : 1;
              let sc = 1e9;
              for (let t = 0.08; t <= 0.48; t += 0.08) {
                const px = Math.min(Math.max(st.soulx + dx * norm * SPD * t, 7), 313);
                const py = Math.min(Math.max(st.souly + dy * norm * SPD * t, 7), 313);
                for (const h of hz) {
                  sc = Math.min(sc, Math.hypot(px - (h.x + h.vx * t), py - (h.y + h.vy * t + (h.grav ? 140 * t * t : 0))));
                }
              }
              sc = Math.min(sc, 80) - Math.hypot(st.soulx + dx * 6 - 160, st.souly + dy * 6 - 160) * 0.02;
              if (sc > bs) { bs = sc; best = [dx, dy]; }
            }
            set('ArrowLeft', best[0] < 0); set('ArrowRight', best[0] > 0);
            set('ArrowUp', best[1] < 0); set('ArrowDown', best[1] > 0);
          }
          NEU.kernel.scenes.rhythm.tick(1 / 30);
        }
        for (const k of Object.keys(held)) set(k, false);
        const h = R.state.health;
        R.close();
        return { health: h, sawTele, sawHaz, running: R.running };
      }, [breaks[pat], pat]);

      ok(`${tier} pattern ${pat}: telegraphed & survived (${surv.health.toFixed(2)} hp)`,
        surv.sawTele && surv.sawHaz && surv.health >= 0.4, surv);

      /* Intentional hit check using same pattern */
      const hitRes = await page.evaluate(([[b, ret, sg], p]) => {
        const R = NEU.rhythm;
        R.open({ song: sg });
        for (const n of R.notes) if (n.t < ret) { n.done = true; n.hit = true; }
        window.__clk = window.__clk - R.songPos() + (b + 0.05);
        NEU.kernel.scenes.rhythm.tick(1 / 60);
        const h0 = R.state.health;
        for (let f = 0; f < 240; f++) {
          window.__clk += 1 / 30;
          const st = R.state;
          if (st.mode === 'break' && st.brk === 'dodge' && st.hazards.length) {
            const hz = st.hazards.find(x => !x.broke && x.x >= 20 && x.x <= 300 && x.y >= 20 && x.y <= 300);
            if (hz && R.soul()) {
              R.soul().dashI = 0;
              const dx = hz.x - R.soul().x, dy = hz.y - R.soul().y;
              const d = Math.hypot(dx, dy) || 1;
              if (d > 4) {
                R.soul().x += (dx / d) * Math.min(d, 5);
                R.soul().y += (dy / d) * Math.min(d, 5);
              }
            }
          }
          NEU.kernel.scenes.rhythm.tick(1 / 30);
          if (R.state.health < h0) break;
        }
        const h1 = R.state.health, drained = R.state.drainFrom !== R.state.drainTo;
        R.close();
        return { h0, h1, drained };
      }, [breaks[pat], pat]);
      ok(`${tier} pattern ${pat}: intentional hit takes damage`, hitRes.h1 < hitRes.h0 && hitRes.drained, hitRes);
    }

    /* Wall reachability check: every consecutive gap transition is reachable at the shared move speed */
    const wallReach = await page.evaluate((t) => {
      const R = NEU.rhythm;
      const gapMul = NEU.diff.table().gap[NEU.diff.list().indexOf(t)];
      const dt = 1.5 * gapMul;
      const maxReach = NEU.danmaku.SPEED / R.geom().boxScale * dt;
      const sh = R.arenaSize / R.wallSlots;
      const gaps = R.wallGaps.map(f => Math.round(f * (R.wallSlots - 2)));
      let worst = 0;
      for (let i = 1; i < gaps.length; i++) worst = Math.max(worst, Math.abs(gaps[i] - gaps[i - 1]) * sh);
      return { maxReach, worst, dt };
    }, tier);
    ok(`${tier}: normal speed reaches every wall opening (${wallReach.worst.toFixed(1)} <= ${wallReach.maxReach.toFixed(1)})`,
      wallReach.worst <= wallReach.maxReach, wallReach);

    /* Outside-box hit/graze rejection, pre-entry unreachable culling & dash i-frame check */
    const gateChk = await page.evaluate(([b, ret, sg]) => {
      const R = NEU.rhythm;
      R.open({ song: sg });
      for (const n of R.notes) if (n.t < ret) { n.done = true; n.hit = true; }
      window.__clk = window.__clk - R.songPos() + (b + 0.1);
      NEU.kernel.scenes.rhythm.tick(1 / 60);
      const st = R.state, sf = R.soul();
      sf.x = 7; sf.y = 7; st.soulx = 7; st.souly = 7;
      const h0 = st.health;
      /* Outside-box hazard right next to soul: x = -2, dist = 9 < 14, MUST NOT hit or graze */
      st.hazards = [{ kind: 'coin', x: -2, y: 7, vx: 100, vy: 0, grav: false, broke: false, entered: false },
                    { kind: 'coin', x: -20, y: 7, vx: -50, vy: 0, grav: false, broke: false, entered: false }];
      window.__clk += 1 / 1000;
      NEU.kernel.scenes.rhythm.tick(1 / 1000);
      const afterOut = st.health;
      const culledUnreachable = st.hazards.length === 1;
      /* Dash i-frames over an overlapping inside hazard */
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
      st.hazards = [{ kind: 'coin', x: sf.x, y: sf.y, vx: 0, vy: 0, grav: false, broke: false, entered: true }];
      window.__clk += 1 / 60;
      NEU.kernel.scenes.rhythm.tick(1 / 60);
      const afterDash = st.health;
      /* Wait past i-frames and take an intentional hit */
      sf.dashI = 0; sf.dashT = 0;
      st.hazards = [{ kind: 'coin', x: sf.x, y: sf.y, vx: 0, vy: 0, grav: false, broke: false, entered: true }];
      window.__clk += 1 / 60;
      NEU.kernel.scenes.rhythm.tick(1 / 60);
      const afterHit = st.health;
      const drainVisible = st.drainFrom !== st.drainTo;
      R.close();
      return { h0, afterOut, culledUnreachable, afterDash, afterHit, drainVisible };
    }, breaks[0]);

    ok(`${tier}: hazard center outside box cannot hit; unreachable pre-entry culled; dash i-frames block hit; intentional hit drops HP`,
      gateChk.afterOut === gateChk.h0 && gateChk.culledUnreachable && gateChk.afterDash === gateChk.h0 && gateChk.afterHit < gateChk.h0 && gateChk.drainVisible, gateChk);

    ok(`zero page errors in tier ${tier}`, pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  /* ── 4. Real Zone D stall entry -> failure/retry -> quit -> win -> axe handover ─ */
  console.log('\n4. Real Zone D stall entry, remap, failure/retry, quit, win -> axe handover & reload');
  {
    const { ctx, page, pageErrs, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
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

    /* Skip intro, test failure -> retry */
    await page.keyboard.press('z');
    await seek(2.3077);
    await tick(1, 0);
    await page.keyboard.press('ArrowLeft');
    const preLossScore = await page.evaluate(() => NEU.rhythm.state.score);
    await seek(1);
    await tick(1);
    await seek(1);
    await tick(1);
    await page.evaluate(() => { NEU.rhythm.state.health = 0; });
    await tick(2);
    const lost = await page.evaluate(() => ({ running: NEU.rhythm.running, score: NEU.rhythm.state.score }));
    ok('loss stops round and resets score', lost.running === false && lost.score === 0 && preLossScore > 0, { preLossScore, lost });
    await page.keyboard.press('z');
    const retried = await page.evaluate(() => ({ running: NEU.rhythm.running, health: NEU.rhythm.state.health }));
    ok('Z on loss screen retries cleanly', retried.running === true && retried.health === 1, retried);

    /* ESC opens the shared pause panel; EXIT raises the Leave dialog; ArrowLeft + Z confirms quit without axe */
    await page.keyboard.press('Escape');
    await page.click('.menu.is-console .menu__act:has-text("EXIT")');
    await page.waitForSelector('#confirmExit', { timeout: 3000 });
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('z');
    await page.waitForFunction(() => !NEU.rhythm.running && document.getElementById('fnf').hidden, null, { timeout: 5000 });
    const afterQuit = await page.evaluate(() => ({ axe: NEU.save.has('axe'), q: NEU.quest.has('a4_axe') }));
    ok('quit leaves without granting the axe', !afterQuit.axe && !afterQuit.q, afterQuit);

    /* Win into axe handover */
    await page.evaluate(() => { NEU.save.flag('merchant_songs_cleared', 2); NEU.rhythm.open(); window.__cs = NEU.rhythm.clearSong('natural'); });
    await page.waitForTimeout(700);
    await page.keyboard.press('z');
    await page.waitForFunction(() => NEU.shop && NEU.shop.active, null, { timeout: 6000 });
    await page.waitForFunction(() => NEU.save.has('axe') && NEU.quest.has('a4_axe'), null, { timeout: 40000 });
    ok('win hands over axe and marks a4_axe', true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => NEU.shop && !NEU.shop.active, null, { timeout: 5000 });
    const clearedAfterAxe = await page.evaluate(() => ({ n: NEU.save.flag('merchant_songs_cleared'), c: NEU.rhythm.cleared() }));
    ok('third required clear persisted 3 cleared before the hand-over', clearedAfterAxe.n === 3 && clearedAfterAxe.c === 3, clearedAfterAxe);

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

  /* ── 4b. Campaign: songs, clear causes, checkpoints (work order A) ─ */
  console.log('\n4b. Campaign: three required songs + encore, clearSong(natural|overcharge), checkpoint');
  {
    const { ctx, page, pageErrs, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
    const info = () => page.evaluate(() => { const R = NEU.rhythm; return { song: R.songIndex, bpm: R.bpm[0], breaks: R.breaks.length, running: R.running,
      cleared: NEU.save.flag('merchant_songs_cleared') || 0, done: R.done && R.done.cause, doneSong: R.done && R.done.song, score: R.state.score, health: R.state.health, len: R.length }; });
    const enter = async () => { await page.waitForTimeout(650); await page.keyboard.press('Enter'); await page.waitForTimeout(50); };
    await page.evaluate(() => { NEU.save.wipe(); NEU.rhythm.open(); });
    let i0 = await info();
    ok('fresh save opens song 1 (Small Change): 104 BPM, 2 boxes, 73.85 s', i0.song === 0 && i0.bpm === 104 && i0.breaks === 2 && Math.abs(i0.len - 73.846) < 0.01 && i0.cleared === 0, i0);
    const gate = await page.evaluate(() => {
      const R = NEU.rhythm;
      R.state.score = 1234;
      const a = R.clearSong('overcharge'), b = R.clearSong('natural'), c = R.clearSong('overcharge');
      return { a, b, c, running: R.running, cause: R.done.cause };
    });
    i0 = await info();
    ok('500% style clears the current song once; later natural/overcharge calls are ignored', gate.a === true && gate.b === false && gate.c === false && gate.running === false && gate.cause === 'overcharge' && i0.cleared === 1, { gate, i0 });
    await page.keyboard.press('Enter');
    ok('result confirm is ignored for the first 600 ms (no skip)', (await info()).song === 0);
    await enter();
    let i1 = await info();
    ok('overcharge advanced exactly one song: Pulling Strings 122 BPM, 3 boxes, fresh score and health', i1.song === 1 && i1.bpm === 122 && i1.breaks === 3 && i1.running && i1.score === 0 && i1.health === 1 && i1.cleared === 1 && Math.abs(i1.len - 78.689) < 0.01, i1);
    /* natural finish and overcharge on the same tick: still one advance */
    const same = await page.evaluate(() => {
      const R = NEU.rhythm;
      for (const n of R.notes) { n.done = true; n.hit = true; }
      window.__clk = window.__clk - R.songPos() + R.length + 0.02;
      const early = R.clearSong('overcharge');
      NEU.kernel.scenes.rhythm.tick(1 / 60);
      return { early, cause: R.done.cause, song: R.done.song };
    });
    await enter();
    const i2 = await info();
    ok('early clear then natural finish on the same tick advances once (song 3 next, cleared 2)', same.early === true && same.cause === 'overcharge' && i2.song === 2 && i2.cleared === 2 && i2.bpm === 140 && i2.breaks === 4, { same, i2 });
    /* a loss retries the song that was lost */
    await seek(1);
    await tick(1);
    await page.evaluate(() => { NEU.rhythm.state.health = 0; });
    await tick(2);
    await page.waitForTimeout(1500);
    await page.keyboard.press('z');
    await page.waitForTimeout(100);
    const i4 = await info();
    ok('losing song 3 retries song 3, never an earlier one', i4.song === 2 && i4.running && i4.health === 1 && i4.cleared === 2, i4);
    /* natural finish of the third required song persists 3 and settles the axe */
    const nat = await page.evaluate(() => {
      const R = NEU.rhythm;
      for (const n of R.notes) { n.done = true; n.hit = true; }
      window.__clk = window.__clk - R.songPos() + R.length + 0.02;
      NEU.kernel.scenes.rhythm.tick(1 / 60);
      return { cause: R.done && R.done.cause, cleared: NEU.save.flag('merchant_songs_cleared') };
    });
    ok('natural finish requires the authored end and clears with cause natural; cleared = 3', nat.cause === 'natural' && nat.cleared === 3, nat);
    const early = await page.evaluate(() => {
      const R = NEU.rhythm; R.close(); R.open({ song: 0 });
      for (const n of R.notes) { n.done = true; n.hit = true; }
      window.__clk = window.__clk - R.songPos() + R.length - 1;
      NEU.kernel.scenes.rhythm.tick(1 / 60);
      return { done: !!R.done, running: R.running };
    });
    ok('all notes resolved before the authored end does not finish the song early', early.done === false && early.running === true, early);
    /* reload resumes the first uncleared required song */
    await page.evaluate(() => NEU.save.flag('merchant_songs_cleared', 2));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.NEU && NEU.rhythm && NEU.rhythm.open && NEU.kernel);
    await page.addScriptTag({ content: GFX_JS });
    await page.waitForFunction(() => window.NEU && NEU.gfx && NEU.gfx.pixi);
    await page.evaluate(() => { if (NEU.motion && NEU.motion.once) { NEU.motion.once('flash'); NEU.motion.once('device'); } if (NEU.juice && NEU.juice.setNoHitstop) NEU.juice.setNoHitstop(true); if (NEU.perf) NEU.perf.paced = () => true; NEU.rhythm.open(); });
    const i3 = await info();
    ok('reload after song 2 starts song 3 at its count-in', i3.song === 2 && i3.bpm === 140 && i3.cleared === 2 && i3.running, i3);
    const enc = await page.evaluate(() => { NEU.save.flag('merchant_songs_cleared', 3); const R = NEU.rhythm; R.startSong(3, false); const o = { song: R.songIndex, bpm: R.bpm[0], boxes: R.breaks.length }; R.clearSong('natural'); o.cleared = NEU.save.flag('merchant_songs_cleared'); o.due = R.done.song; return o; });
    ok('encore (song 4): 156 BPM, 4 boxes, a clear never raises the required count', enc.song === 3 && enc.bpm === 156 && enc.boxes === 4 && enc.cleared === 3 && enc.due === 3, enc);
    ok('zero page errors in campaign checks', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }
  } /* end !SKIP_CORE */

  if (!OBJECTIVES_ONLY) {
  /* ── 6. Visual overhaul gates V1-V10 (decoded from real screenshots) ─ */
  console.log('\n6. Visual overhaul gates V1-V10');
  {
    const decodeShot = async (page) => {
      const b64 = (await page.screenshot()).toString('base64');
      return page.evaluate((src) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const cv = document.createElement('canvas');
          cv.width = img.width; cv.height = img.height;
          const g = cv.getContext('2d');
          g.drawImage(img, 0, 0);
          const id = g.getImageData(0, 0, cv.width, cv.height);
          window.__pix = { w: cv.width, h: cv.height, data: id.data };
          resolve({ w: cv.width, h: cv.height });
        };
        img.onerror = reject;
        img.src = 'data:image/png;base64,' + src;
      }), b64);
    };

    /* V1: Tray play-field side from pixels at 960x540, 1280x720, 1920x1080, 2560x1080 */
    {
      const expected = [[960, 540, 292], [1280, 720, 392], [1920, 1080, 560], [2560, 1080, 560]];
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
      await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; } }, b0);
      await seek(b0 + 0.05);
      for (const [vw, vh, wantSide] of expected) {
        await page.setViewportSize({ width: vw, height: vh });
        await tick(1, 0);
        await decodeShot(page);
        const m = await page.evaluate(() => {
          const p = window.__pix, d = p.data, g = NEU.rhythm.geom();
          const isFelt = (x, y) => {
            if (x < 0 || y < 0 || x >= p.w || y >= p.h) return false;
            const i = (y * p.w + x) * 4;
            return Math.abs(d[i] - 14) <= 2 && Math.abs(d[i + 1] - 11) <= 2 && Math.abs(d[i + 2] - 18) <= 2;
          };
          /* Find widest horizontal and tallest vertical contiguous felt spans inside the tray */
          let bestW = 0, bestH = 0, bestLx = 0, bestRx = 0, bestTy = 0, bestBy = 0;
          const x0 = Math.max(0, g.boxX - 4), x1 = Math.min(p.w - 1, g.boxX + g.boxSize + 4);
          const y0 = Math.max(0, g.boxY - 4), y1 = Math.min(p.h - 1, g.boxY + g.boxSize + 4);
          for (let y = y0; y <= y1; y += 3) {
            let run = 0, s = 0;
            for (let x = x0; x <= x1; x++) {
              if (isFelt(x, y)) { if (!run) s = x; run++; if (run > bestW) { bestW = run; bestLx = s; bestRx = x; } }
              else run = 0;
            }
          }
          for (let x = x0; x <= x1; x += 3) {
            let run = 0, s = 0;
            for (let y = y0; y <= y1; y++) {
              if (isFelt(x, y)) { if (!run) s = y; run++; if (run > bestH) { bestH = run; bestTy = s; bestBy = y; } }
              else run = 0;
            }
          }
          return {
            w: bestW, h: bestH,
            lx: bestLx, rx: bestRx, ty: bestTy, by: bestBy, boxX: g.boxX, boxY: g.boxY, boxSize: g.boxSize
          };
        });
        ok(`V1 ${vw}x${vh}: felt play-field side ${wantSide}px (got ${m.w}x${m.h})`,
          Math.abs(m.w - wantSide) <= 1 && Math.abs(m.h - wantSide) <= 1, m);
      }
      await ctx.close();
    }

    /* V2: Static stage pixels under exclusion mask over 16 frames spanning 4 beats and both handoffs */
    {
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
      await page.evaluate(() => { window.__NEU_GRID_T = 0; /* grid drift is wall-clock; freeze it so phase handoffs are the only variable */ NEU.rhythm.open({ song: 2 }); });
      const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
      const ret0 = await page.evaluate(() => NEU.rhythm.returnAt[0]);
      await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 12) { n.done = true; n.hit = true; } }, b0);
      const hashes = [];
      const times = [];
      for (let i = 0; i < 6; i++) times.push(b0 - 1.2 + i * 0.25);
      for (let i = 0; i < 5; i++) times.push(b0 + 0.1 + i * 0.4);
      for (let i = 0; i < 5; i++) times.push(ret0 - 0.5 + i * 0.25);
      for (const tm of times) {
        await seek(tm); await tick(1, 0);
        await decodeShot(page);
        const h = await page.evaluate(() => {
          const p = window.__pix, d = p.data, g = NEU.rhythm.geom();
          const P = g.P || 4;
          const colL = g.colLeft !== undefined ? g.colLeft : (g.mineX - 16);
          const colR = g.colRight !== undefined ? g.colRight : (g.mineX + 4 * g.pitch + 16);
          const excl = (x, y) => {
            /* Exclude dynamic Merchant + wide arm reach, Player + arm, Tray + rim + corners, Answer column + pops, Status + Dialogue, countdown */
            if (x >= g.who[0] - 36 * P && x <= g.who[0] + 36 * P && y >= (g.head || 200) - 120 && y <= (g.stage || 520) + 16) return true;
            if (x >= g.who[1] - 32 * P && x <= g.who[1] + 32 * P && y >= (g.head || 200) - 120 && y <= (g.stage || 520) + 16) return true;
            /* the rim Merchant hangs ~22 art px outside the rim and his arm reaches the origin: a wide margin */
            if (x >= g.boxX - 110 && x <= g.boxX + g.boxSize + 110 && y >= g.boxY - 110 && y <= g.boxY + g.boxSize + 110) return true;
            if (x >= colL - 24 && x <= colR + 24) return true;
            if (y >= (g.by || 580) - 24) return true;
            if (y <= 120 && x >= g.boxX - 120 && x <= colR) return true;
            return false;
          };
          let hash = 2166136261 >>> 0;
          for (let y = 0; y < p.h; y += 2) for (let x = 0; x < p.w; x += 2) {
            if (excl(x, y)) continue;
            const i = (y * p.w + x) * 4;
            hash = Math.imul(hash ^ d[i], 16777619) >>> 0;
            hash = Math.imul(hash ^ d[i + 1], 16777619) >>> 0;
            hash = Math.imul(hash ^ d[i + 2], 16777619) >>> 0;
          }
          return hash;
        });
        const boxA = await page.evaluate(() => NEU.rhythm.state.boxA);
        if (boxA === 0 || boxA === 1) hashes.push(boxA + ':' + h);   /* the 68% wash is the one allowed change, and only with the box */
      }
      const unique = new Set(hashes).size;
      ok('V2: static stage pixels identical across the frames at rest, closed and open (wash is box-only)',
        unique <= 2 && hashes.length >= 8 && new Set(hashes.map((x) => x.split(':')[0])).size === unique, { unique, n: hashes.length, hashes: hashes.slice(0, 6) });
      await ctx.close();
    }

    /* V3: Rim bbox across all 8 transitions, actor foot anchors across poses, identity camera */
    {
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      const info = await page.evaluate(() => ({ breaks: NEU.rhythm.breaks, ret: NEU.rhythm.returnAt }));
      await page.evaluate(() => { for (const n of NEU.rhythm.notes) { n.done = true; n.hit = true; } });
      let rimOk = true, rimDetail = null;
      let camOk = true, camDetail = null;
      for (let bi = 0; bi < 4; bi++) {
        const b = info.breaks[bi], r = info.ret[bi];
        const samples = [b - 0.55, b - 0.45, b - 0.15, b + 0.05, r - 0.4, r - 0.12, r - 0.02];
        for (const tm of samples) {
          await seek(tm); await tick(1, 0);
          const st = await page.evaluate(() => {
            const R = NEU.rhythm, g = R.geom(), root = NEU.gfx && NEU.gfx.root('rhythm');
            const m = root ? root.localTransform : null;
            let id = !!(m && Math.abs(m.a - 1) < 1e-4 && Math.abs(m.d - 1) < 1e-4 && Math.abs(m.b) < 1e-4 && Math.abs(m.c) < 1e-4 && Math.abs(m.tx) < 1e-4 && Math.abs(m.ty) < 1e-4);
            if (root && id) {
              for (const c of (root.children || [])) {
                if (c.scale && (Math.abs(c.scale.x - 1) > 1e-3 || Math.abs(c.scale.y - 1) > 1e-3) && !c.texture) id = false;
              }
            }
            return {
              boxA: R.state.boxA, fw: R.state.fbox ? R.state.fbox.w : 0, fh: R.state.fbox ? R.state.fbox.h : 0,
              boxX: g.boxX, boxY: g.boxY, boxSize: g.boxSize, id,
              m: m ? [m.a, m.b, m.c, m.d, m.tx, m.ty] : null
            };
          });
          if (!st.id) { camOk = false; camDetail = st; }
          if (st.boxA >= 0.05 && (st.fw !== 320 || st.fh !== 320)) { rimOk = false; rimDetail = st; }
        }
      }
      const poseCheck = await page.evaluate(() => {
        const R = NEU.rhythm;
        if (!R.poseAnchors) return { hasPoseAnchors: false };
        return R.poseAnchors();
      });
      ok('V3a: rim bbox invariant across usable-opacity frames of all 8 transitions', rimOk, rimDetail);
      ok('V3b: camera transform is strict identity across all frames', camOk, camDetail);
      ok('V3c: actor foot anchors invariant across all authored poses',
        !!(poseCheck.hasPoseAnchors && poseCheck.maxDisp === 0), poseCheck);
      await ctx.close();
    }

    /* V4: Solid projectile cores & zero additive blend modes */
    {
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
      await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; } }, b0);
      await seek(b0 + 1.1); await tick(2);
      const blendCheck = await page.evaluate(() => {
        const root = NEU.gfx.root('rhythm');
        let addCount = 0, pulseAlpha = 0;
        function walk(n) {
          if (!n) return;
          if (n.blendMode && n.blendMode !== 'normal' && n.blendMode !== 'inherit') addCount++;
          if (n.alpha !== undefined && n.alpha > 0.01 && n.alpha < 0.99 && n.isHazardOrTele) pulseAlpha++;
          for (const c of (n.children || [])) walk(c);
        }
        walk(root);
        return { addCount, pulseAlpha };
      });
      ok('V4: zero additive blend modes in Pixi scene graph', blendCheck.addCount === 0, blendCheck);
      await ctx.close();
    }

    /* V5: Integer P/C texel runs in source sprites & screen samples across desktop sizes */
    {
      const v5Sizes = [[960, 540], [1280, 720], [1920, 1080]];
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
      await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; } }, b0);
      await seek(b0 + 0.05); await tick(60, 1 / 60);
      /* beat-driven throws: run on until a hazard is in the box */
      await page.evaluate(() => { const R = NEU.rhythm; for (let i = 0; i < 1200 && !R.state.hazards.some(h => !h.broke && h.x > 40 && h.x < 280 && h.y > 40 && h.y < 280); i++) { window.__clk += 1 / 60; NEU.kernel.scenes.rhythm.tick(1 / 60); } });
      for (const [vw, vh] of v5Sizes) {
        await page.setViewportSize({ width: vw, height: vh });
        await tick(1, 0);
        await decodeShot(page);
        const v5 = await page.evaluate(() => {
          const R = NEU.rhythm, g = R.geom(), C = g.C || 0, P = g.P || 0;
          if (!C || !P) return { ok: false, reason: 'missing P/C pitches', P, C };
          /* Source sprites: crisp opaque/transparent texels (0 intermediate alpha on unrotated sources) */
          const A = R.art ? R.art(C, g.boxScale) : null;
          let srcSoftAlpha = 0;
          if (A) {
            const checkCv = (cv) => {
              if (!cv || !cv.getContext) return;
              const d0 = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
              for (let k = 3; k < d0.length; k += 4) if (d0[k] > 0 && d0[k] < 255) srcSoftAlpha++;
            };
            checkCv(A.coin); checkCv(A.bottle); checkCv(A.wisp); checkCv(A.sheet);
            if (A.player) checkCv(A.player.idle);
          }
          const p = window.__pix, d = p.data;
          const hz = R.state.hazards.find(h => !h.broke && h.x > 40 && h.x < 280 && h.y > 40 && h.y < 280);
          if (!hz) return { ok: false, reason: 'no hazard', srcSoftAlpha };
          const hx = Math.round(g.boxX + hz.x * g.boxScale), hy = Math.round(g.boxY + hz.y * g.boxScale);
          /* Scan wide (-32..+32) inside felt so sprite+outline is never edge-clipped */
          let cViol = 0;
          for (let y = hy - 24; y <= hy + 24; y++) {
            let run = 0, prev = '';
            for (let x = hx - 32; x <= hx + 32; x++) {
              const i = (y * p.w + x) * 4;
              const col = d[i] + ',' + d[i + 1] + ',' + d[i + 2];
              if (col === prev) run++;
              else {
                if (prev && prev !== '14,11,18' && (run % C) !== 0) cViol++;
                prev = col; run = 1;
              }
            }
          }
          /* Sample P-aligned runs on Merchant waist/coat strip (unoccluded stage backdrop) */
          let pViol = 0;
          const mx = g.who[0], base = g.baseline || g.stage;
          for (let y = base - 14 * P; y < base - 8 * P; y++) {
            let run = 0, prev = '';
            for (let x = mx - 14 * P; x <= mx + 14 * P; x++) {
              const i = (y * p.w + x) * 4;
              const col = d[i] + ',' + d[i + 1] + ',' + d[i + 2];
              if (col === prev) run++;
              else {
                const dark = prev.split(',').every((v) => +v < 24);   /* the 68% stage wash flattens the dark backdrop shades into near-black */
                if (prev && !dark && prev !== '22,19,29' && prev !== '26,22,34' && prev !== '18,15,24' && prev !== '23,19,30' && prev !== '0,0,0' && prev !== '58,20,69' && prev !== '33,10,41' && (run % P) !== 0) pViol++;
                prev = col; run = 1;
              }
            }
          }
          return { ok: srcSoftAlpha === 0 && cViol === 0 && pViol === 0, srcSoftAlpha, cViol, pViol, P, C, boxScale: g.boxScale };
        });
        ok(`V5 ${vw}x${vh}: source & screen P(${v5.P})/C(${v5.C}) integer texel runs`, v5.ok, v5);
      }
      await ctx.close();
    }

    /* V6: Core minus projected hit radius within -1..+2 px for coin, axe, bottle, wisp at 292, 392, 560 */
    {
      const sizes = [[960, 540, 292], [1280, 720, 392], [1920, 1080, 560]];
      const kinds = [['coin', 12], ['axe', 12], ['bottle', 10], ['wisp', 9]];
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
      await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; } }, b0);
      /* Seek into the calm post-wave-0 gap [0.35..0.54] where spawnHazards neither holds pendingWave nor re-arms wave 1 */
      await seek(b0 + 0.35); await tick(1, 0);
      for (const [vw, vh, wantSide] of sizes) {
        await page.setViewportSize({ width: vw, height: vh });
        await page.evaluate((b) => { window.__clk = window.__clk - NEU.rhythm.songPos() + (b + 0.35); }, b0);
        await tick(1, 0);
        for (const [kind, rLocal] of kinds) {
          await page.evaluate((k) => {
            const R = NEU.rhythm;
            if (R.clearTele) R.clearTele();
            R.state.telegraphs = [];
            R.state.soulInv = 0;
            if (R.soul()) { R.soul().x = 24; R.soul().y = 24; }
            R.state.soulx = 24; R.state.souly = 24;
            R.state.hazards = [{ kind: k, x: 160, y: 160, vx: 0, vy: 0, grav: false, broke: false, entered: true, spin: 0, age: 0 }];
            R.drawNow && R.drawNow();
          }, kind);
          if (!(await page.evaluate(() => !!NEU.rhythm.drawNow))) {
            await tick(1, 0);
          }
          await decodeShot(page);
          const m = await page.evaluate(([k, rl]) => {
            const p = window.__pix, d = p.data, g = NEU.rhythm.geom();
            const cx = Math.round(g.boxX + 160 * g.boxScale), cy = Math.round(g.boxY + 160 * g.boxScale);
            const R = 48, x0 = Math.max(0, cx - R), y0 = Math.max(0, cy - R), W = Math.min(p.w - x0, R * 2 + 1), H = Math.min(p.h - y0, R * 2 + 1);
            const isFelt = (r, g0, b) => Math.abs(r - 14) <= 3 && Math.abs(g0 - 11) <= 3 && Math.abs(b - 18) <= 3;
            const isInk = (r, g0, b) => r <= 24 && g0 <= 16 && b <= 36;
            const body = new Uint8Array(W * H);
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
              const i = ((y0 + y) * p.w + (x0 + x)) * 4;
              if (!isFelt(d[i], d[i + 1], d[i + 2]) && !isInk(d[i], d[i + 1], d[i + 2])) body[y * W + x] = 1;
            }
            /* Flood-fill outside background so interior decorative holes (e.g. coin center slit) don't split the body silhouette */
            const ext = new Uint8Array(W * H);
            const q = [];
            for (let x = 0; x < W; x++) {
              if (!body[x]) { ext[x] = 1; q.push(x); }
              const bIdx = (H - 1) * W + x;
              if (!body[bIdx]) { ext[bIdx] = 1; q.push(bIdx); }
            }
            for (let y = 1; y < H - 1; y++) {
              const lIdx = y * W, rIdx = y * W + W - 1;
              if (!body[lIdx]) { ext[lIdx] = 1; q.push(lIdx); }
              if (!body[rIdx]) { ext[rIdx] = 1; q.push(rIdx); }
            }
            for (let qi = 0; qi < q.length; qi++) {
              const cur = q[qi], qx = cur % W, qy = (cur / W) | 0;
              const nbs = [];
              if (qx > 0) nbs.push(cur - 1);
              if (qx < W - 1) nbs.push(cur + 1);
              if (qy > 0) nbs.push(cur - W);
              if (qy < H - 1) nbs.push(cur + W);
              for (let ni = 0; ni < nbs.length; ni++) {
                const nb = nbs[ni];
                if (!body[nb] && !ext[nb]) { ext[nb] = 1; q.push(nb); }
              }
            }
            for (let idx = 0; idx < body.length; idx++) if (!ext[idx]) body[idx] = 1;
            let core = 0;
            if (k === 'axe') {
              for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
                if (body[y * W + x]) core = Math.max(core, Math.hypot((x0 + x) - cx, (y0 + y) - cy));
              }
            } else {
              /* largest inscribed disc radius inside non-contour body (boundary-only distance) */
              const boundary = [];
              for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
                if (body[y * W + x]) continue;
                if ((x > 0 && body[y * W + x - 1]) || (x < W - 1 && body[y * W + x + 1]) ||
                    (y > 0 && body[(y - 1) * W + x]) || (y < H - 1 && body[(y + 1) * W + x])) {
                  boundary.push([x, y]);
                }
              }
              for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
                if (!body[y * W + x]) continue;
                let minD2 = 1e9;
                for (let bi = 0; bi < boundary.length; bi++) {
                  const dx = boundary[bi][0] - x, dy = boundary[bi][1] - y;
                  const d2 = dx * dx + dy * dy;
                  if (d2 < minD2) minD2 = d2;
                }
                const dist = Math.sqrt(minD2);
                if (dist > core) core = dist;
              }
            }
            const proj = g.boxScale * rl;
            return { core: +core.toFixed(2), proj: +proj.toFixed(2), diff: +(core - proj).toFixed(2), boxScale: g.boxScale };
          }, [kind, rLocal]);
          ok(`V6 ${wantSide}px ${kind}: core(${m.core}) - s*r(${m.proj}) = ${m.diff} in [-1, 2]`,
            m.diff >= -1.05 && m.diff <= 2.05, m);
        }
      }
      await ctx.close();
    }

    /* V7: Drawn cue landmarks vs committed pendingWave.hazards across all 4 patterns */
    {
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
      const V7 = [[0, 0], [1, 0], [2, 1], [2, 3]];   /* recipe coin / bottle / ring / wall: [song, box] */
      for (let pat = 0; pat < 4; pat++) {
        const bk = await page.evaluate(([sg, bx]) => {
          NEU.rhythm.open({ song: sg });
          for (const n of NEU.rhythm.notes) { n.done = true; n.hit = true; }
          return NEU.rhythm.breaks[bx];
        }, V7[pat]);
        await seek(bk + 0.05);
        /* step to the first committed throw's telegraph (st===1) */
        await page.evaluate(() => { const R = NEU.rhythm; for (let i = 0; i < 1200 && !R.pendingWave(); i++) { window.__clk += 1 / 60; NEU.kernel.scenes.rhythm.tick(1 / 60); } });
        await tick(1, 0);
        await decodeShot(page);
        const res = await page.evaluate((pIdx) => {
          const R = NEU.rhythm, g = R.geom(), px = window.__pix, d = px.data;
          const isLit = (x, y) => {
            const ix = Math.round(x), iy = Math.round(y);
            if (ix < g.boxX || iy < g.boxY || ix >= g.boxX + g.boxSize || iy >= g.boxY + g.boxSize) return false;
            const i = (iy * px.w + ix) * 4;
            return (d[i] + d[i + 1] + d[i + 2]) > 80;
          };
          const anyNear = (x, y, rad) => {
            for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (isLit(x + dx, y + dy)) return true;
            return false;
          };
          const pw = R.pendingWave ? R.pendingWave() : null;
          if (!pw) return { ok: false, reason: 'no pendingWave API' };
          const C = g.C || 3;
          if (pIdx === 0) {
            const tl = R.state.telegraphs.find(t => t.kind === 'aim');   /* hand-thrown coin: dashed aim line */
            if (!tl) return { ok: false, reason: 'no aim telegraph' };
            let hits = 0;
            for (let u = 0.05; u < 1; u += 0.05) if (anyNear(g.boxX + (tl.x0 + (tl.x1 - tl.x0) * u) * g.boxScale, g.boxY + (tl.y0 + (tl.y1 - tl.y0) * u) * g.boxScale, C)) hits++;
            return { ok: hits >= 6, hits };
          } else if (pIdx === 1) {
            const b = pw.hazards.find(h => h.kind === 'bottle');
            /* step through exact integrator to BOTTLE_FLOOR = 292 */
            let x = b.x, y = b.y, vx = b.vx, vy = b.vy;
            const hdt = (1 / 60) * (R.projStepScale ? R.projStepScale() : 1);
            for (let s = 0; s < 600 && y < 292; s++) { x += vx * hdt; y += vy * hdt; vy += 280 * hdt; }
            const lx = g.boxX + x * g.boxScale, ly = g.boxY + 292 * g.boxScale;
            return { ok: anyNear(lx, ly, C * 2), lx, ly };
          } else if (pIdx === 2) {
            const tl = R.state.telegraphs.find(t => t.kind === 'ring');
            const ox = g.boxX + tl.x * g.boxScale, oy = g.boxY + tl.y * g.boxScale;
            let spokes = 0;
            for (const ax of pw.hazards.filter(h => h.kind === 'axe')) {
              const ang = Math.atan2(ax.vy, ax.vx), spd = Math.hypot(ax.vx, ax.vy);
              const rTest = spd > 120 ? 38 : 26;
              if (anyNear(ox + Math.cos(ang) * rTest * g.boxScale, oy + Math.sin(ang) * rTest * g.boxScale, C * 2)) spokes++;
            }
            return { ok: spokes === 8, spokes };
          } else {
            const tl = R.state.telegraphs.find(t => t.kind === 'wall');
            const gy0 = g.boxY + tl.gap * tl.sh * g.boxScale + 4;
            const gy1 = g.boxY + (tl.gap + 2) * tl.sh * g.boxScale - 4;
            const leftMark = anyNear(g.boxX + 3, gy0, C) && anyNear(g.boxX + 3, gy1, C);
            const rightMark = anyNear(g.boxX + g.boxSize - 4, gy0, C) && anyNear(g.boxX + g.boxSize - 4, gy1, C);
            return { ok: leftMark && rightMark, leftMark, rightMark };
          }
        }, pat);
        ok(`V7 pattern ${pat}: drawn cue landmarks match committed simulation`, res.ok, res);
      }
      await ctx.close();
    }

    /* V8: Note lead in px and s vs base [197, 286, 448, 448] */
    {
      const baseLeads = [[960, 540, 197], [1280, 720, 286], [1920, 1080, 448], [2560, 1080, 448]];
      const { ctx, page } = await openPage({ viewport: { width: 1280, height: 720 } });
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      for (const [vw, vh, basePx] of baseLeads) {
        await page.setViewportSize({ width: vw, height: vh });
        const m = await page.evaluate(() => {
          const g = NEU.rhythm.geom(), P = g.P || g.s;
          const recY = g.strumY + ((17 * P) >> 1);
          const leadPx = (g.noteStartY || g.h) - recY;
          return { leadPx, leadS: leadPx / g.K };
        });
        ok(`V8 ${vw}x${vh}: note lead ${m.leadPx}px (${m.leadS.toFixed(2)}s) >= base ${basePx}px`,
          m.leadPx >= basePx, m);
      }
      await ctx.close();
    }

    /* V9: Contrast >=4.5:1 text, >=3:1 soul/hazards/telegraphs in grayscale, <=1.5:1 stage vs coal */
    {
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      await page.evaluate(() => { for (const n of NEU.rhythm.notes) if (n.t < 5) { n.done = true; n.hit = true; } });
      await seek(4.6); await tick(2);
      await decodeShot(page);
      const stageV9 = await page.evaluate(() => {
        const px = window.__pix, d = px.data, g = NEU.rhythm.geom();
        const lum = (r, g0, b) => {
          const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
          return 0.2126 * f(r) + 0.7152 * f(g0) + 0.0722 * f(b);
        };
        const coalL = lum(18, 15, 24);
        let maxStageCR = 0;
        const P = g.P || 4;
        for (let y = 0; y < (g.by || 590); y += 4) for (let x = 0; x < px.w; x += 4) {
          if (x >= g.who[0] - 32 * P && x <= g.who[0] + 32 * P && y >= 160) continue;
          if (x >= g.who[1] - 28 * P && x <= g.who[1] + 28 * P && y >= 160) continue;
          if (x >= g.boxX - 20 && x <= g.boxX + g.boxSize + 20 && y >= g.boxY - 20 && y <= g.boxY + g.boxSize + 20) continue;
          if (x >= g.mineX - 24 && x <= g.mineX + 4 * g.pitch + 24) continue;
          if (x <= g.tp.x + g.tp.w + 90 && y >= g.tp.y - 40 && y <= g.tp.y + g.tp.h + 40) continue;   /* TP gauge + readout */
          if (x >= g.hudX - 4 && x <= g.hudX + g.hudW + 4 && y >= g.dlgY - 4 && y <= g.dlgY + g.dlgH + 4) continue;   /* dialogue lozenge */
          if (x >= g.ctr.x - 4 && x <= g.ctr.x + g.ctr.w + 4 && y >= g.ctr.y - 4 && y <= g.ctr.y + g.ctr.h + 4) continue;   /* song counter */
          const i = (y * px.w + x) * 4;
          const L = lum(d[i], d[i + 1], d[i + 2]);
          const cr = (Math.max(L, coalL) + 0.05) / (Math.min(L, coalL) + 0.05);
          if (cr > maxStageCR) maxStageCR = cr;
        }
        return { maxStageCR: +maxStageCR.toFixed(3) };
      });
      ok('V9a: stage background <= 1.5:1 against coal #120F18', stageV9.maxStageCR <= 1.52, stageV9);

      const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
      await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; } }, b0);
      await seek(b0 + 0.05); await tick(55, 1 / 60);
      await page.evaluate(() => { const R = NEU.rhythm; for (let i = 0; i < 1200 && !R.state.hazards.some(h => !h.broke && h.x > 40 && h.x < 280 && h.y > 40 && h.y < 280); i++) { window.__clk += 1 / 60; NEU.kernel.scenes.rhythm.tick(1 / 60); } });
      await tick(1, 0);
      await decodeShot(page);
      const soulV9 = await page.evaluate(() => {
        const px = window.__pix, d = px.data, g = NEU.rhythm.geom();
        const lum = (r, g0, b) => {
          const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
          return 0.2126 * f(r) + 0.7152 * f(g0) + 0.0722 * f(b);
        };
        const feltL = lum(14, 11, 18);
        const hx = Math.round(g.boxX + NEU.rhythm.state.soulx * g.boxScale);
        const hy = Math.round(g.boxY + NEU.rhythm.state.souly * g.boxScale);
        let heartMaxCR = 0;
        for (let y = hy - 8; y <= hy + 8; y++) for (let x = hx - 8; x <= hx + 8; x++) {
          const i = (y * px.w + x) * 4;
          const cr = (lum(d[i], d[i + 1], d[i + 2]) + 0.05) / (feltL + 0.05);
          if (cr > heartMaxCR) heartMaxCR = cr;
        }
        /* Hazard grayscale contrast against felt */
        const hz = NEU.rhythm.state.hazards.find(h => !h.broke && h.x > 40 && h.x < 280 && h.y > 40 && h.y < 280);
        let hazMaxCR = 0;
        if (hz) {
          const sx = Math.round(g.boxX + hz.x * g.boxScale), sy = Math.round(g.boxY + hz.y * g.boxScale);
          for (let y = sy - 16; y <= sy + 16; y++) for (let x = sx - 16; x <= sx + 16; x++) {
            const i = (y * px.w + x) * 4;
            const cr = (lum(d[i], d[i + 1], d[i + 2]) + 0.05) / (feltL + 0.05);
            if (cr > hazMaxCR) hazMaxCR = cr;
          }
        }
        /* Status + dialogue HUD text colors against panel #0E0B12 */
        const textCols = [[245, 233, 224], [215, 200, 223], [230, 213, 240]];
        let minTextCR = 99;
        for (const [r, g0, b] of textCols) {
          const cr = (lum(r, g0, b) + 0.05) / (feltL + 0.05);
          if (cr < minTextCR) minTextCR = cr;
        }
        return { heartMaxCR: +heartMaxCR.toFixed(2), hazMaxCR: +hazMaxCR.toFixed(2), minTextCR: +minTextCR.toFixed(2) };
      });
      ok('V9b: text >=4.5:1 & grayscale soul/hazard >=3.0:1 against #0E0B12',
        soulV9.heartMaxCR >= 3.0 && soulV9.hazMaxCR >= 3.0 && soulV9.minTextCR >= 4.5, soulV9);
      await ctx.close();
    }

    /* V10: Merchant features & quarter-size (320x180) legibility */
    {
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      await seek(1.2); await tick(1, 0);
      await decodeShot(page);
      const v10 = await page.evaluate(() => {
        const px = window.__pix, d = px.data, g = NEU.rhythm.geom(), P = g.P || 4;
        const mx = g.who[0], base = g.baseline || g.stage;
        const fy = base - 16 * P;
        const hasBand = (() => {
          let hits = 0;
          for (let y = fy - 52 * P; y < fy - 49 * P; y++) for (let x = mx - 10 * P; x <= mx + 10 * P; x++) {
            const i = (y * px.w + x) * 4;
            if (d[i] > 120 && d[i + 1] < 80) hits++;
          }
          return hits > 0;
        })();
        const hasBuckle = (() => {
          let hits = 0;
          for (let y = fy - 52 * P; y < fy - 49 * P; y++) for (let x = mx - 2 * P; x <= mx + 2 * P; x++) {
            const i = (y * px.w + x) * 4;
            if (d[i] > 200 && d[i + 1] > 170) hits++;
          }
          return hits > 0;
        })();
        const hasWagerAxe = (() => {
          let distinct = 0;
          const ax = mx - 28 * P, ay = base - 64 * P;
          for (let y = Math.max(0, ay); y < Math.max(0, ay + 40 * P); y += P) {
            for (let x = Math.max(0, ax); x < Math.max(0, ax + 24 * P); x += P) {
              const i = (y * px.w + x) * 4;
              if (Math.abs(d[i] - 18) > 8 || Math.abs(d[i + 1] - 15) > 8 || Math.abs(d[i + 2] - 24) > 8) distinct++;
            }
          }
          return distinct >= 20;
        })();
        /* Downscale to 320x180 and confirm actors, counter, wager axe and tray rim remain distinct */
        const src = document.createElement('canvas');
        src.width = px.w; src.height = px.h;
        src.getContext('2d').putImageData(new ImageData(d, px.w, px.h), 0, 0);
        const q = document.createElement('canvas');
        q.width = 320; q.height = 180;
        q.getContext('2d').drawImage(src, 0, 0, 320, 180);
        const qd = q.getContext('2d').getImageData(0, 0, 320, 180).data;
        let qMerch = 0, qPlayer = 0, qAxe = 0;
        const mCx = Math.round((mx / px.w) * 320), pCx = Math.round((g.who[1] / px.w) * 320);
        for (let y = 50; y < 120; y++) for (let x = mCx - 12; x <= mCx + 12; x++) {
          const i = (y * 320 + x) * 4;
          if (qd[i] > 45 || qd[i + 2] > 45) qMerch++;
        }
        for (let y = 55; y < 125; y++) for (let x = pCx - 10; x <= pCx + 10; x++) {
          const i = (y * 320 + x) * 4;
          if (qd[i] > 60 || qd[i + 2] > 80) qPlayer++;
        }
        for (let y = 50; y < 100; y++) for (let x = mCx - 28; x < mCx - 12; x++) {
          const i = (y * 320 + x) * 4;
          if (qd[i] > 50 || qd[i + 1] > 50 || qd[i + 2] > 60) qAxe++;
        }
        return { hasBand, hasBuckle, hasWagerAxe, qMerch, qPlayer, qAxe };
      });
      ok('V10: Merchant band, buckle, wager axe & quarter-size legibility read',
        v10.hasBand && v10.hasBuckle && v10.hasWagerAxe && v10.qMerch >= 80 && v10.qPlayer >= 40 && v10.qAxe >= 20, v10);
      await ctx.close();
    }
  }

  /* ── 7. Merchant HUD: TP gauge, style bar, counter, box reveal, countdown, laugh, overcharge ─ */
  console.log('\n7. Merchant HUD, box reveal, laugh and overcharge');
  {
    const { ctx, page, pageErrs, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 } });
    const shot = async (name) => {
      const b64 = (await page.screenshot(DO_SHOTS && name ? { path: path.join(SHOTS_DIR, `hud-${name}.png`) } : undefined)).toString('base64');
      await page.evaluate((src) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
          const c = cv.getContext('2d'); c.drawImage(img, 0, 0);
          window.__pix = { w: img.width, h: img.height, data: c.getImageData(0, 0, img.width, img.height).data };
          resolve();
        };
        img.onerror = reject; img.src = 'data:image/png;base64,' + src;
      }), b64);
    };
    if (DO_SHOTS) fs.mkdirSync(SHOTS_DIR, { recursive: true });
    /* count pixels in a rect matching a predicate source (r,g,b) => bool */
    const count = (rect, pred) => page.evaluate(([r, src]) => {
      const f = new Function('r', 'g', 'b', 'return ' + src), p = window.__pix;
      let n = 0;
      for (let y = Math.max(0, r.y); y < Math.min(p.h, r.y + r.h); y++) for (let x = Math.max(0, r.x); x < Math.min(p.w, r.x + r.w); x++) {
        const i = (y * p.w + x) * 4;
        if (f(p.data[i], p.data[i + 1], p.data[i + 2])) n++;
      }
      return n;
    }, [rect, pred]);
    await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
    const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
    await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; } }, b0);
    await seek(4.6); await tick(2);
    const g = await page.evaluate(() => { const G = NEU.rhythm.geom(); return { P: G.P, k: G.k, tp: G.tp, bar: G.bar, ctr: G.ctr, strumY: G.strumY, mineX: G.mineX, pitch: G.pitch, boxCx: G.boxCx, boxCy: G.boxCy, boxX: G.boxX, boxY: G.boxY, boxSize: G.boxSize, who: G.who, baseline: G.baseline }; });

    /* the atlas decodes, and the key frames are gone while the lane layout stays */
    await page.waitForFunction(() => NEU.rhythm.atlasReady(), null, { timeout: 8000 });
    ok('FNF Week 6 arrow atlas + hold ends decode', await page.evaluate(() => NEU.rhythm.atlasReady()));
    await shot('01-chart');
    const leftOfBank = { x: g.mineX - 3 * g.P - 8, y: g.strumY + 4 * g.P, w: 3 * g.P + 6, h: 8 * g.P };
    ok('no framed rail or tempo jewel left of the receptors (frames removed)', (await count(leftOfBank, '(r+g+b)>330')) < 6, leftOfBank);
    const between = { x: g.mineX, y: g.strumY + 13 * g.P, w: 4 * g.pitch, h: 3 * g.P };
    ok('receptor lanes still sit on four 17P columns', await page.evaluate(() => { const G = NEU.rhythm.geom(); return G.pitch === 17 * G.P && G.colLeft === G.mineX; }));

    /* TP gauge: fills upward from the base, orange over maroon */
    await page.evaluate(() => { NEU.rhythm.state.tp = 50; NEU.rhythm.drawNow(); });
    await shot('02-tp50');
    const tpLow = { x: g.tp.x + 2, y: g.tp.y + Math.round(g.tp.h * 0.7), w: Math.max(4, g.tp.w - 8), h: Math.round(g.tp.h * 0.2) };
    const tpHigh = { x: g.tp.x + 2, y: g.tp.y + 4, w: Math.max(4, g.tp.w - 8), h: Math.round(g.tp.h * 0.2) };
    ok('TP gauge at 50: lower half orange, upper half maroon', (await count(tpLow, 'r>220&&g>130&&g<210&&b<130')) > 20 && (await count(tpHigh, 'r>70&&r<120&&g<40&&b<50')) > 20,
       { low: await count(tpLow, 'r>220&&g>130&&g<210&&b<130'), high: await count(tpHigh, 'r>70&&r<120&&g<40&&b<50') });
    ok('TP gauge is far left of the Merchant', g.tp.x + g.tp.w < g.who[0] - 60, g.tp);

    /* style bar: the grade colour fills, five notches, the counter shows 3/3 for the third song */
    await page.evaluate(() => { NEU.rhythm.state.stylePct = 250; NEU.rhythm.drawNow(); });
    await shot('03-style250');
    ok('style bar at 250 paints the A-grade fill', (await count(g.bar, 'g>200&&r>100&&r<150&&b>110&&b<160')) > 200);
    const ctrN = await count(g.ctr, '(r+g+b)>650');
    ok('song counter diamond top-right has its numeral', ctrN > 12, ctrN);

    /* judgement text: one small pop, never a pile */
    await page.keyboard.press('ArrowLeft');
    ok('judgement popups never stack (<= 1 live)', await page.evaluate(() => NEU.rhythm.pops.length <= 1));

    /* the grid drifts in chart mode */
    const row = { x: 0, y: 40, w: 300, h: 1 };
    await tick(2, 0); await shot(); const a1 = await count(row, 'r>50&&b>50&&g<40');
    await page.evaluate(() => { window.__NEU_GRID_T = undefined; });
    const sig = async () => page.evaluate(() => { const p = window.__pix; let s = ''; for (let x = 0; x < 300; x++) { const i = (40 * p.w + x) * 4; s += p.data[i + 2] > 30 ? 1 : 0; } return s; });
    const sA = await sig();
    await page.waitForTimeout(500); await tick(2, 0); await shot(); const sB = await sig();
    ok('grid drifts in chart mode', sA !== sB, { a1 });

    /* box reveal: open from a line, stage darkens 68%, grid freezes, close reverses */
    await page.evaluate(() => NEU.rhythm.state.tp = 0);
    /* the counter, not the Merchant: he leaves the stall for the rim while the box is open */
    const merchSample = { x: g.who[0] - 8 * g.P, y: g.baseline - 18 * g.P, w: 6 * g.P, h: 6 * g.P };
    const lum = (rect) => page.evaluate((r) => { const p = window.__pix; let t = 0, n = 0; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const i = (y * p.w + x) * 4; t += p.data[i] + p.data[i + 1] + p.data[i + 2]; n++; } return t / n; }, rect);
    await shot(); const lum0 = await lum(merchSample);
    const revs = [];
    await seek(b0 + 0.02); await tick(1, 0);
    for (const dt of [0.12, 0.12, 0.12, 0.12, 0.12]) {
      await tick(Math.round(dt * 60));
      revs.push(await page.evaluate(() => ({ r: NEU.rhythm.boxReveal(), A: NEU.rhythm.state.boxA, simBox: NEU.rhythm.geom().boxSize })));
    }
    ok('boxReveal rises monotonically 0 -> 1 across the open, simulation rect untouched',
      revs.every((v, i) => i === 0 || v.r >= revs[i - 1].r) && revs[0].r > 0 && revs.every((v) => v.simBox === g.boxSize), revs);
    await seek(b0 + 0.6); await tick(2);
    await shot('04-open-dark'); const lum1 = await lum(merchSample);
    ok('stage darkens to about 32% while the box is open', lum0 > 60 && lum1 / lum0 > 0.22 && lum1 / lum0 < 0.42, { lum0, lum1 });
    const boxMid = { x: g.boxX + 4, y: g.boxY + 4, w: g.boxSize - 8, h: g.boxSize - 8 };
    ok('box paints its full square once open', (await count({ x: g.boxX, y: g.boxY, w: 6, h: g.boxSize }, 'r>5||g>5||b>5')) > g.boxSize * 3);
    const gsig = async () => page.evaluate(() => { const p = window.__pix; let s = ''; for (let x = 0; x < 150; x++) { const i = (40 * p.w + x) * 4; s += p.data[i + 2] > 12 ? 1 : 0; } return s; });
    const gA = await gsig();
    await page.waitForTimeout(500); await tick(30); await shot(); const gB = await gsig();
    ok('grid is frozen while the box is open', gA === gB, { gA: gA.length, gB: gB.length });

    /* soul hit: the Merchant laughs once, the bar glints white then red */
    await page.evaluate(() => { window.__chuckles = 0; NEU.rhythm.playChuckle = () => { window.__chuckles++; }; NEU.rhythm.state.stylePct = 300; });
    await tick(1, 0);
    await page.evaluate(() => { NEU.rhythm.state.stylePct = 290; NEU.rhythm.soulHit(); });
    await tick(1, 0);
    await shot('05-hit-white');
    const whiteN = await count(g.bar, 'r>245&&g>245&&b>245');
    await tick(5);
    await shot('06-hit-red');
    const redN = await count(g.bar, 'r>230&&g<90&&b<110');
    ok('bar flashes white then red on a soul hit', whiteN > 20 && redN > 20, { whiteN, redN });
    await tick(30);
    ok('Merchant laughs once per accepted hit (playChuckle)', await page.evaluate(() => window.__chuckles === 1), await page.evaluate(() => window.__chuckles));
    ok('laugh pose resolves with both hands on the belly', await page.evaluate(() => { const m = NEU.merchantDuel.merchantPose({ pose: 'laugh' }); return !!m.secondArm; }));
    ok('poseAnchors still passes with the laugh pose', await page.evaluate(() => { const a = NEU.rhythm.poseAnchors(); return a.hasPoseAnchors && a.maxDisp === 0; }));

    /* overcharge: 499 -> 500 bursts */
    await page.evaluate(() => { NEU.rhythm.state.stylePct = 499; NEU.rhythm.drawNow(); NEU.rhythm.state.stylePct = 500; });
    await tick(8);
    await shot('07-overcharge');
    const gold = await count({ x: 0, y: 0, w: 1280, h: 720 }, 'r>235&&g>180&&b<150&&g<235');   /* the 500% flash washes the gold toward white for a few frames */
    ok('500% overcharge bursts gold above and around the bar', gold > 100, gold);

    /* intro countdown is a bare numeral: no card pixels */
    await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
    const blen = await page.evaluate(() => 60 / (typeof NEU.rhythm.bpm === 'number' ? NEU.rhythm.bpm : NEU.rhythm.bpm[0]));
    await seek(-3.5 * blen); await tick(1, 0);
    ok('countdown label is 3 before the first beat', await page.evaluate(() => NEU.rhythm.state.countdown === '3'), await page.evaluate(() => NEU.rhythm.state.countdown));
    await shot('08-countdown');
    const numeral = await count({ x: g.boxCx - 6 * g.P, y: g.boxCy - 10 * g.P, w: 12 * g.P, h: 20 * g.P }, 'r>235&&g>225&&b>215');
    const cardEdge = { x: g.boxCx - 34 * g.P, y: g.boxCy - 15 * g.P, w: 4 * g.P, h: 30 * g.P };
    ok('countdown draws a bare numeral and no frame', numeral > 40 && (await count(cardEdge, '(r>150&&b>150&&g<170)||(r>200&&g>150&&b<100)')) < 8, numeral);

    if (DO_SHOTS) {   /* reveal frames at 25/50/75% (open and close), sizes and the 150% text class */
      const ret0 = await page.evaluate(() => NEU.rhythm.returnAt[0]);
      await page.evaluate((b) => { NEU.rhythm.open({ song: 2 }); for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; } }, b0);
      await seek(b0 - 0.3); await tick(2);
      await seek(b0 - 0.75); await tick(1, 0);
      for (const th of [0.25, 0.5, 0.75]) {
        for (let i = 0; i < 90 && (await page.evaluate(() => NEU.rhythm.state.boxA)) < th; i++) await tick(1);
        await shot(`09-open-${Math.round(th * 100)}`);
      }
      await seek(ret0 - 0.9); await tick(1, 0);
      for (const th of [0.75, 0.5, 0.25]) {
        for (let i = 0; i < 120 && (await page.evaluate(() => NEU.rhythm.state.boxA)) > th; i++) await tick(1);
        await shot(`10-close-${Math.round(th * 100)}`);
      }
      await seek(4.6); await tick(3);
      for (const [vw, vh] of [[960, 540], [2560, 1080]]) {
        await page.setViewportSize({ width: vw, height: vh }); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await tick(4); await shot(`11-${vw}x${vh}`);
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.evaluate(() => { window.dispatchEvent(new Event('resize')); document.documentElement.classList.add('text-xl'); }); await tick(4); await shot('12-text-xl');
      await page.evaluate(() => document.documentElement.classList.remove('text-xl'));
      /* a hold on a fresh run: head, tiled body and the 9 px cap, then the confirm frame while it is held */
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      const hold = await page.evaluate(() => { const n = NEU.rhythm.notes.find((x) => x.mine && x.end > x.t && x.t > 3); return n ? { t: n.t, end: n.end, lane: n.lane } : null; });
      if (hold) {
        await seek(hold.t - 0.3); await tick(2); await shot('13-hold-approach');
        await seek(hold.end - 0.15); await tick(2); await shot('13-hold-cap');
      }
    }
    ok('zero page errors in section 7', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  /* ── 7b. WO-H: rim Merchant, attack art, cast beam, pause panel ─────── */
  console.log('\n7b. Rim Merchant, hook/dash art, cast beam, pause panel');
  for (const reduced of [false, true]) {
    const tag = reduced ? 'reduced' : 'normal';
    const { ctx, page, pageErrs, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 }, reduced });
    if (DO_SHOTS) fs.mkdirSync(SHOTS_DIR, { recursive: true });
    const grab = async (name) => {
      const b64 = (await page.screenshot(DO_SHOTS && name ? { path: path.join(SHOTS_DIR, `rim-${tag}-${name}.png`) } : undefined)).toString('base64');
      await page.evaluate((src) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
          const c = cv.getContext('2d'); c.drawImage(img, 0, 0);
          window.__pix = { w: img.width, h: img.height, data: c.getImageData(0, 0, img.width, img.height).data };
          resolve();
        };
        img.onerror = reject; img.src = 'data:image/png;base64,' + src;
      }), b64);
    };
    /* pixels within +-3 of a hex colour inside a rect */
    const near = (rect, hex) => page.evaluate(([r, h]) => {
      const p = window.__pix, c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      let n = 0;
      for (let y = Math.max(0, r.y | 0); y < Math.min(p.h, (r.y + r.h) | 0); y++) for (let x = Math.max(0, r.x | 0); x < Math.min(p.w, (r.x + r.w) | 0); x++) {
        const i = (y * p.w + x) * 4;
        if (Math.abs(p.data[i] - c[0]) <= 3 && Math.abs(p.data[i + 1] - c[1]) <= 3 && Math.abs(p.data[i + 2] - c[2]) <= 3) n++;
      }
      return n;
    }, [rect, hex]);
    await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
    const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
    await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = n.hit = true; } }, b0);
    const hat = await page.evaluate(() => NEU.merchantDuel.MERCHANT_PAL.hat);
    await seek(4.6); await tick(2); await grab('00-stall');
    const stall = await page.evaluate(() => { const g = NEU.rhythm.geom(); return { x: g.who[0] - 30 * g.P, y: g.baseline - 80 * g.P, w: 60 * g.P, h: 70 * g.P }; });
    const stallHat = await near(stall, hat);
    ok(`${tag}: the stall Merchant is drawn in the chart phase`, stallHat > 100, stallHat);
    /* the box opens: the one Merchant leaves the stall and stands on the rim */
    await seek(b0 - 0.3); await tick(2);
    await seek(b0 + 0.1); await tick(1, 0); await seek(b0 + 0.5); await tick(2); await grab('01-open');
    let hook = null;
    for (let t = 0.6; t < 5 && !hook; t += 0.1) {
      await seek(b0 + t); await tick(3, 1 / 60);
      hook = await page.evaluate(() => {
        const v = NEU.rhythm.state.breakView, a = v && v.attacks.find((r) => r.kind === 'hook');
        return a ? { state: a.state, tip: a.tip, origin: a.origin } : null;
      });
    }
    ok(`${tag}: a hook attack shows up in the break view`, !!hook, hook);
    await tick(1, 0); await grab('02-hook');
    const view = await page.evaluate(() => {
      const R = NEU.rhythm, g = R.geom(), v = R.state.breakView, m = v.anchors.merchant;
      return { g: { boxX: g.boxX, boxY: g.boxY, sc: g.boxScale, k: g.k, who: g.who, baseline: g.baseline, P: g.P, C: g.C }, m, hand: v.anchors.hand, tip: v.anchors.tip };
    });
    const Pm = Math.max(1, Math.round(1.143 * view.g.k)), mx = view.g.boxX + view.m.x * view.g.sc, my = view.g.boxY + view.m.y * view.g.sc;
    const ox = view.m.x - 160, oy = view.m.y - 160, ol = Math.hypot(ox, oy) || 1;
    const sprite = { x: mx + ox / ol * 22 * Pm - 24 * Pm, y: my + oy / ol * 22 * Pm - 32 * Pm, w: 48 * Pm, h: 64 * Pm };
    ok(`${tag}: the Merchant stands on the rim (travel 1)`, view.m.travel === 1, view.m);
    ok(`${tag}: rim sprite pixels sit at the rim`, (await near(sprite, hat)) > 20, { sprite, n: await near(sprite, hat) });
    ok(`${tag}: the stall Merchant is gone while he is out`, (await near(stall, hat)) < 20, await near(stall, hat));
    if (view.hand) ok(`${tag}: his hand is on the throw origin`, Math.abs(view.hand.x - (hook ? hook.origin.x : view.hand.x)) < 40, view.hand);
    if (view.tip) {
      const ts = { x: view.g.boxX + view.tip.x * view.g.sc - 10 * view.g.C, y: view.g.boxY + view.tip.y * view.g.sc - 10 * view.g.C, w: 20 * view.g.C, h: 20 * view.g.C };
      ok(`${tag}: the hook tip paints brass`, (await near(ts, '#E4C46A')) > 3, await near(ts, '#E4C46A'));
    }
    /* the cast: a beam leaves the player and ends on his current shoulder; the DOM popup stays */
    await page.evaluate(() => { const R = NEU.rhythm; R.state.tp = 100; R.cast.open(); R.cast.confirm(); });
    await tick(1, 0.02);
    const beam = await page.evaluate(() => { const b = NEU.rhythm.state.beam, p = document.querySelector('.cast-dmg'); return { b: !!b, pop: p && p.textContent, rec: NEU.rhythm.state.mercRecoil !== 9 }; });
    await grab('03-beam');
    ok(`${tag}: a cast leaves S.beam, the DOM popup and a recoil stamp`, beam.b && beam.pop === '70 DMG' && beam.rec, beam);
    const bm = await page.evaluate(() => { const b = NEU.rhythm.state.beam; return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; });
    const beamPx = await page.evaluate((c) => { const p = window.__pix; let n = 0;
      for (let y = c.y - 14 | 0; y < c.y + 14; y++) for (let x = c.x - 14 | 0; x < c.x + 14; x++) { const i = (y * p.w + x) * 4; if (p.data[i] > 200 && p.data[i + 1] > 90 && p.data[i + 2] < 140) n++; } return n; }, bm);
    ok(`${tag}: the beam is painted along its line`, beamPx > 4, beamPx);
    /* pause panel over the box */
    await page.evaluate(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    await tick(2); await grab('04-pause');
    ok(`${tag}: Escape opens the pause panel`, await page.evaluate(() => !!NEU.menu && NEU.menu.active));
    /* the corner dash on song 1's second box: striped corner target and a rail-edged corridor */
    await page.evaluate(() => { if (NEU.menu && NEU.menu.active) NEU.menu.close(); NEU.rhythm.open({ song: 0 }); });
    const b1 = await page.evaluate(() => NEU.rhythm.breaks[1]);
    await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = n.hit = true; } }, b1);
    await seek(b1 - 0.3); await tick(2);
    let dash = null;
    for (let t = 0.2; t < 5 && !(dash && dash.corner); t += 0.1) {
      await seek(b1 + t); await tick(3, 1 / 60);
      dash = await page.evaluate(() => { const v = NEU.rhythm.state.breakView, d = v && v.attacks.find((r) => r.kind === 'dash' && (r.locked || r.state === 'tell')); return d ? { corner: v.anchors.corner, o: d.origin, t: d.target } : null; });
    }
    ok(`${tag}: a corner dash is telegraphed with a corner target`, !!(dash && dash.corner), dash);
    if (dash && dash.corner) {
      await tick(1, 0); await grab('05-dash');
      const gg = await page.evaluate(() => { const g = NEU.rhythm.geom(); return { x: g.boxX, y: g.boxY, sc: g.boxScale, C: g.C }; });
      const mid = { x: gg.x + (dash.o.x + dash.t.x) / 2 * gg.sc, y: gg.y + (dash.o.y + dash.t.y) / 2 * gg.sc };
      const rails = await near({ x: mid.x - 40, y: mid.y - 40, w: 80, h: 80 }, '#FFD34E');
      const post = await near({ x: gg.x + dash.corner.x * gg.sc - 14 * gg.C, y: gg.y + dash.corner.y * gg.sc - 14 * gg.C, w: 28 * gg.C, h: 28 * gg.C }, '#FFD34E');
      ok(`${tag}: the dash corridor has brass rails and the corner target is striped`, rails > 6 && post > 12, { rails, post });
    }
    ok(`${tag}: zero page errors`, pageErrs.length === 0, pageErrs);
    await ctx.close();
  }
  }

  /* ── 5. Optional desktop captures (normal + reduced motion) ─────── */
  if (DO_SHOTS && !OBJECTIVES_ONLY) {
    console.log('\n5. Capturing desktop screenshots (normal + reduced motion)');
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    for (const red of [false, true]) {
      const tag = red ? 'reduced' : 'normal';
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 }, reduced: red });
      await page.evaluate(() => { NEU.rhythm.open({ song: 2 }); });
      const b0 = await page.evaluate(() => NEU.rhythm.breaks[0]);
      const ret0 = await page.evaluate(() => NEU.rhythm.returnAt[0]);

      await seek(4.6); await tick(2);
      await page.screenshot({ path: path.join(SHOTS_DIR, `${tag}-01-chart.png`) });

      await page.evaluate((b) => { for (const n of NEU.rhythm.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; } }, b0);
      await seek(b0 + 0.1); await tick(2);
      await page.screenshot({ path: path.join(SHOTS_DIR, `${tag}-02-telegraph.png`) });

      await seek(b0 + 1.0); await tick(2);
      await page.screenshot({ path: path.join(SHOTS_DIR, `${tag}-03-dodge.png`) });

      await seek(ret0 + 0.03); await tick(2);
      await page.screenshot({ path: path.join(SHOTS_DIR, `${tag}-04-return.png`) });

      await ctx.close();
    }
    console.log('  screenshots saved to ' + SHOTS_DIR);
  }

} finally {
  await browser.close();
  await srv.close();
}

console.log('\nmerchant-fight: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
