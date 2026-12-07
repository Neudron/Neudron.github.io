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
        firstHold: mine.find(n => !n.kind && n.end > n.t),
        firstMush: mine.find(n => n.kind === 'mushroom')
      };
    });
    ok('first soul break timestamp preserved (~13.846s)', Math.abs(ctrl.breaks[0] - 13.846153846153845) < 1e-6, ctrl.breaks[0]);
    ok('first tap timestamp preserved (~1.1538s, lane 3)', Math.abs(ctrl.firstTap.t - 1.1538461538461537) < 1e-6 && ctrl.firstTap.lane === 3, ctrl.firstTap);
    ok('first hold timestamps preserved (~31.9016..32.6393s, lane 1)', Math.abs(ctrl.firstHold.t - 31.901639344262293) < 1e-6 && Math.abs(ctrl.firstHold.end - 32.63934426229508) < 1e-6 && ctrl.firstHold.lane === 1, ctrl.firstHold);
    ok('first mushroom timestamp preserved (10.6s, lane 0)', Math.abs(ctrl.firstMush.t - 10.6) < 1e-6 && ctrl.firstMush.lane === 0, ctrl.firstMush);
    ok('chart maxGap preserved (<= 1.78s)', ctrl.stats.maxGap <= 1.781 && ctrl.stats.count === 202, ctrl.stats);

    /* Judge tap, hold, and mushroom on the step clock */
    await seek(ctrl.firstTap.t);
    await tick(1, 0);
    await page.keyboard.press('ArrowRight');
    const tapRes = await page.evaluate(() => {
      const n = NEU.rhythm.notes.find(x => x.mine && !x.kind && x.end === x.t);
      return { hit: n.hit, done: n.done, score: NEU.rhythm.state.score, judged: NEU.rhythm.state.judged };
    });
    ok('tap note judged on step clock', tapRes.hit === true && tapRes.done === true && tapRes.score > 0, tapRes);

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

    /* Hit the mushroom note at 10.6s */
    await page.evaluate(() => {
      for (const n of NEU.rhythm.notes) if (n.mine && n.t < 10.5) { n.done = true; n.hit = true; }
    });
    await seek(10.6);
    await tick(1, 0);
    await page.keyboard.press('ArrowLeft');
    const mushHit = await page.evaluate(() => {
      const m = NEU.rhythm.notes.find(x => x.kind === 'mushroom');
      return { hit: m.hit, swayUntil: NEU.rhythm.state.swayUntil };
    });
    ok('mushroom note judged on step clock', mushHit.hit === true && mushHit.swayUntil > 10.6, mushHit);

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
          mineX: g.mineX, strumY: g.strumY, head: g.head, pitch: g.pitch,
          by: g.by, scoreY: g.scoreY, stage: g.stage,
          boxX: g.boxX, boxY: g.boxY, boxSize: g.boxSize,
          msgTop: msgRect ? msgRect.top : g.h
        };
      });
      ok(`${vw}x${vh}: Merchant left (20%), Player right (80%)`,
        Math.abs(lay.who[0] - vw * 0.2) <= 2 && Math.abs(lay.who[1] - vw * 0.8) <= 2, lay.who);
      ok(`${vw}x${vh}: arrow row centered on Player`,
        Math.abs((lay.mineX + 2 * lay.pitch) - lay.who[1]) <= 1, { mineX: lay.mineX, pitch: lay.pitch, px: lay.who[1] });
      ok(`${vw}x${vh}: 16px gap between arrows and tallest player pose`,
        Math.abs((lay.head - (lay.strumY + 17 * lay.s)) - 16) <= 1, { strumY: lay.strumY, s: lay.s, head: lay.head });
      ok(`${vw}x${vh}: integer arrow & sprite scales within 16px outer margin`,
        Number.isInteger(lay.s) && Number.isInteger(lay.cs) &&
        lay.mineX >= 16 && lay.mineX + 4 * lay.pitch <= vw - 16 &&
        lay.strumY >= 16 && lay.scoreY + 16 <= lay.msgTop - 16 + 1, lay);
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

    await seek(b0 + 8.1);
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
    await page.keyboard.press('ArrowUp');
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
    await page.evaluate((t) => { NEU.diff.set(t); NEU.rhythm.open(); }, tier);
    const breaks = await page.evaluate(() => NEU.rhythm.breaks);

    for (let pat = 0; pat < 4; pat++) {
      /* Survival path with simple reactive movement across 8s dodge */
      const surv = await page.evaluate(([b, p]) => {
        const R = NEU.rhythm;
        R.open();
        for (const n of R.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; }
        window.__clk = window.__clk - R.songPos() + (b - 0.65);
        NEU.kernel.scenes.rhythm.tick(1 / 60);
        const setKey = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k, bubbles: true }));
        const held = {};
        const set = (k, on) => { if (!!held[k] === on) return; held[k] = on; setKey(k, on); };
        let sawTele = false, sawHaz = false;
        const SPD = NEU.danmaku.SPEED / R.geom().boxScale;
        for (let f = 0; f < 30 * 8.3; f++) {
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
      const hitRes = await page.evaluate(([b, p]) => {
        const R = NEU.rhythm;
        R.open();
        for (const n of R.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; }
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
    const gateChk = await page.evaluate((b) => {
      const R = NEU.rhythm;
      R.open();
      for (const n of R.notes) if (n.t < b + 8.5) { n.done = true; n.hit = true; }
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
    await seek(4.615);
    await tick(1, 0);
    await page.keyboard.press('ArrowRight');
    const preLossScore = await page.evaluate(() => NEU.rhythm.state.score);
    await page.evaluate(() => { NEU.rhythm.state.health = 0; });
    await tick(2);
    const lost = await page.evaluate(() => ({ running: NEU.rhythm.running, score: NEU.rhythm.state.score }));
    ok('loss stops round and resets score', lost.running === false && lost.score === 0 && preLossScore > 0, { preLossScore, lost });
    await page.keyboard.press('z');
    const retried = await page.evaluate(() => ({ running: NEU.rhythm.running, health: NEU.rhythm.state.health }));
    ok('Z on loss screen retries cleanly', retried.running === true && retried.health === 1, retried);

    /* ESC -> X opens Leave dialog; ArrowLeft + Z confirms quit without axe */
    await page.keyboard.press('Escape');
    await page.keyboard.press('x');
    await page.waitForSelector('#confirmExit', { timeout: 3000 });
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('z');
    await page.waitForFunction(() => !NEU.rhythm.running && document.getElementById('fnf').hidden, null, { timeout: 5000 });
    const afterQuit = await page.evaluate(() => ({ axe: NEU.save.has('axe'), q: NEU.quest.has('a4_axe') }));
    ok('quit leaves without granting the axe', !afterQuit.axe && !afterQuit.q, afterQuit);

    /* Win into axe handover */
    await page.evaluate(() => { NEU.rhythm.open(); NEU.rhythm.win(); });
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

  /* ── 5. Optional desktop captures (normal + reduced motion) ─────── */
  if (DO_SHOTS) {
    console.log('\n5. Capturing desktop screenshots (normal + reduced motion)');
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    for (const red of [false, true]) {
      const tag = red ? 'reduced' : 'normal';
      const { ctx, page, seek, tick } = await openPage({ viewport: { width: 1280, height: 720 }, reduced: red });
      await page.evaluate(() => { NEU.rhythm.open(); });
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
