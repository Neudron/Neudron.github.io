/* pause-console.mjs — Work Order F: shared left-docked pause/settings console.
   Run: node tests/pause-console.mjs   (NEU_CHROME overrides the browser) */
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from './lib/serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)(path.join(ROOT, 'tests', 'node_modules', 'playwright-core'));
const CHROME = process.env.NEU_CHROME ||
  '/home/neu/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';

let pass = 0, fail = 0;
const ok = (n, c, d) => c ? (pass++, console.log('  ok   ' + n))
  : (fail++, console.log('  FAIL ' + n + (d !== undefined ? ' -> ' + JSON.stringify(d) : '')));

const srv = await startServer(ROOT);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

async function open(vp, reduced) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message || e)));
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.NEU && NEU.menu && NEU.settings && NEU.engine && NEU.engine.confirmExit);
  await page.waitForFunction(() => document.body.classList.contains('is-ready'));   /* the boot opens the alpha notice; it would swallow the clicks */
  await page.evaluate(() => NEU.alphaWarn.close());
  /* a stand-in scene surface with a 16:9 box, as a Merchant wrap would be */
  await page.evaluate(() => {
    const v = document.createElement('div');
    v.id = 'fakeView';
    v.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;background:#123;z-index:5';
    document.body.appendChild(v);
    window.__host = { resumed: 0, exited: 0, resume() { this.resumed++; }, exit() { this.exited++; } };
    window.__host.view = v;
  });
  return { ctx, page, errs };
}
const rect = (page, sel) => page.evaluate(s => {
  const n = document.querySelector(s); if (!n) return null;
  const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom };
}, sel);

try {
  const { ctx, page, errs } = await open({ width: 1280, height: 720 });

  console.log('\n1. pause console: layout, actions, read-only summary');
  await page.evaluate(() => NEU.menu.pause(window.__host));
  const labels = await page.$$eval('.menu__screen .menu__act', ns => ns.map(n => n.textContent));
  ok('actions are CONTINUE..., CONFIG, EXIT in order', JSON.stringify(labels) === '["CONTINUE...","CONFIG","HIDE UI","SAVE PNG","EXIT"]', labels);
  const win = await rect(page, '.menu__win');
  ok('panel docked at x=20, width 300', win && Math.abs(win.x - 20) < 1 && Math.abs(win.w - 300) < 1, win);
  ok('panel max height is viewport minus 48', win && win.h <= 720 - 48 + 0.5, win);
  const m = await rect(page, '.menu');
  ok('no full-screen backdrop: menu host narrower than half the screen', m && m.w < 640, m);
  const sum = await page.$$eval('.menu__sum > *', ns => ns.map(n => n.textContent.toLowerCase()));
  ok('summary lists difficulty, sound, motion, shake',
    ['difficulty', 'sound', 'motion', 'shake'].every((k, i) => (sum[i] || '').startsWith(k)), sum);
  ok('summary has no interactive controls', await page.$$eval('.menu__sum button, .menu__sum input, .menu__sum a, .menu__sum [tabindex]', n => n.length) === 0);
  /* the plate eases in (translate only); once settled nothing is transformed.
     A finished fill-mode animation serializes its end state as the identity matrix, so accept both spellings. */
  const flat = (t) => t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)';
  await page.waitForFunction(() => {
    const t = getComputedStyle(document.querySelector('.menu__win'), '::after').transform;
    return t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)';
  });
  const tilt = await page.evaluate(() => {
    const p = getComputedStyle(document.querySelector('.menu__win'), '::after').transform;
    const t = getComputedStyle(document.querySelector('.menu__act')).transform;
    return { plate: p, text: t };
  });
  ok('plate and text rows are untransformed (no skew)', flat(tilt.plate) && flat(tilt.text), tilt);
  const fit = await rect(page, '#fakeView');
  ok('scene view fits right of the panel, all corners visible, 16:9 kept',
    fit && fit.x >= win.r - 0.5 && fit.r <= 1280.5 && fit.y >= -0.5 && fit.b <= 720.5 &&
    Math.abs(fit.w / fit.h - 1280 / 720) < 0.01, fit);

  console.log('\n2. CONTINUE / Escape resume the host once');
  await page.click('.menu__act:has-text("CONTINUE")');
  let h = await page.evaluate(() => ({ r: __host.resumed, e: __host.exited, hid: document.querySelector('.menu').hidden }));
  ok('continue closes and resumes once', h.r === 1 && h.e === 0 && h.hid, h);
  ok('view transform is restored on close', (await rect(page, '#fakeView')).w === 1280);
  await page.evaluate(() => NEU.menu.pause(window.__host));
  await page.keyboard.press('Escape');
  h = await page.evaluate(() => ({ r: __host.resumed, hid: document.querySelector('.menu').hidden }));
  ok('Escape resumes (second call)', h.r === 2 && h.hid, h);

  console.log('\n3. EXIT: confirm styled left, defaults to No, host.exit only on Yes');
  await page.evaluate(() => NEU.menu.pause(window.__host));
  await page.click('.menu__act:has-text("EXIT")');
  const focusNo = await page.evaluate(() => {
    const c = document.getElementById('confirmExit');
    return !!c && c.contains(document.activeElement) || document.activeElement === c;
  });
  ok('confirmExit open with focus inside it', focusNo);
  const sel = await page.$eval('#confirmExit [data-ans][aria-pressed="true"]', n => n.dataset.ans);
  ok('initial selection is No', sel === 'no', sel);
  const ce = await rect(page, '#confirmExit .dr-ask__box');
  ok('confirmExit uses the left panel (x=20, w<=340)', ce && Math.abs(ce.x - 20) < 1 && ce.w <= 340, ce);
  const ceHost = await rect(page, '#confirmExit');
  ok('confirmExit host is not a full-screen backdrop', ceHost && ceHost.w < 640, ceHost);
  await page.keyboard.press('Enter');
  h = await page.evaluate(() => ({ r: __host.resumed, e: __host.exited, hid: document.querySelector('.menu').hidden, held: NEU.juice.held() }));
  ok('No keeps the pause open, nothing exited, holds balanced', h.e === 0 && h.r === 2 && !h.hid && !h.held, h);
  await page.click('.menu__act:has-text("EXIT")');
  await page.click('#confirmExit [data-ans="yes"]');
  h = await page.evaluate(() => ({ r: __host.resumed, e: __host.exited, hid: document.querySelector('.menu').hidden, held: NEU.juice.held() }));
  ok('Yes closes the menu and calls host.exit once (no resume)', h.e === 1 && h.r === 2 && h.hid && !h.held, h);

  console.log('\n4. CONFIG: settings, summary refresh, focus back');
  await page.evaluate(() => NEU.menu.pause(window.__host));
  await page.click('.menu__act:has-text("CONFIG")');
  await page.waitForFunction(() => !document.querySelector('.sett__box').getAnimations().length);
  const sb = await rect(page, '.sett__box');
  const sh = await rect(page, '.sett');
  ok('settings sit on the left, whole on screen, over a paused game', sb && sh && sb.x >= 0 && sb.x < 60 && sb.w < 640 && sb.y >= 0 && sb.b <= 720, { sb, sh });
  const sfit = await rect(page, '#fakeView');
  ok('scene keeps the pause strip fit, fully visible, while settings is open', sfit && sfit.x >= win.r - 0.5 && sfit.r <= 1280.5 && sfit.b <= 720.5, sfit);
  await page.evaluate(() => { NEU.save.flag('opt_shakePct', 40); });
  await page.keyboard.press('Escape');
  h = await page.evaluate(() => ({
    r: __host.resumed, menuHidden: document.querySelector('.menu').hidden, setOpen: NEU.settings.open_,
    focus: document.activeElement && document.activeElement.textContent,
    shake: [...document.querySelectorAll('.menu__sum > *')].map(n => n.textContent).find(t => /shake/i.test(t))
  }));
  ok('closing settings keeps the pause open, no resume', !h.menuHidden && !h.setOpen && h.r === 2, h);
  ok('focus returns to CONFIG', /CONFIG/.test(h.focus), h.focus);
  ok('summary refreshed to the new shake value', /40/.test(h.shake || ''), h.shake);
  /* text size changed inside settings: the pause panel widens and the page zooms, so the scene must refit on close */
  await page.evaluate(() => { NEU.menu.pause(window.__host); });
  await page.click('.menu__act:has-text("CONFIG")');
  await page.evaluate(() => { NEU.save.flag('opt_textSize', 150); NEU.settings.apply(); });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !NEU.settings.open_);
  const tw = await rect(page, '.menu__win'), tf = await rect(page, '#fakeView');
  ok('scene refits after a text-size change made in settings', tw && tf && tf.x >= tw.r - 0.5 && tf.r <= 1280.5 && tf.b <= 720.5 && tf.y >= -0.5, { tw, tf });
  await page.keyboard.press('Escape');
  await page.evaluate(() => { NEU.save.flag('opt_textSize', 100); NEU.settings.apply(); });

  console.log('\n5. settings events (direct open from gear/shortcut)');
  await page.evaluate(() => { NEU.menu.close(); window.__ev = []; });
  await page.evaluate(() => {
    addEventListener('neu:settings', e => __ev.push(e.detail.open));
    NEU.settings.open(); NEU.settings.close();
  });
  await page.evaluate(() => NEU.settings.open());
  await page.waitForFunction(() => !document.querySelector('.sett__box').getAnimations().length);
  const alone = await rect(page, '.sett__box');
  await page.evaluate(() => { NEU.settings.close(); __ev.splice(2); });
  ok('settings open in the same place and size without a pause under them', ['x', 'y', 'w', 'h'].every(k => Math.abs(alone[k] - sb[k]) < 1), { alone, sb });
  ok('open/close events fire once each', JSON.stringify(await page.evaluate(() => __ev)) === '[true,false]');

  console.log('\n6. room pause (no host) keeps room behaviour; title menu unchanged');
  await page.evaluate(() => { NEU.menu.pause(); });
  ok('room pause shows the console actions', JSON.stringify(await page.$$eval('.menu__screen .menu__act', ns => ns.map(n => n.textContent))) === '["CONTINUE...","CONFIG","HIDE UI","SAVE PNG","EXIT"]');
  await page.keyboard.press('Escape');
  await page.evaluate(() => NEU.menu.title());
  const tl = await page.$$eval('.menu__screen .menu__act', ns => ns.map(n => n.textContent));
  ok('title still offers Play', tl.includes('Play'), tl);
  await page.evaluate(() => NEU.menu.close());

  console.log('\n7b. Scal win card: Z/Esc close clean, no room pause behind it');
  const waitOk = async (fn, ms) => { try { await page.waitForFunction(fn, null, { timeout: ms || 10000 }); return true; } catch (e) { return false; } };
  /* the Z advance can land on the card itself under load and take CONTINUE;
     then the fight is closed and the next key is a room key, so retry */
  const toCard = async () => {
    for (let k = 0; k < 3; k++) {
      await page.evaluate(() => { NEU.scal.open(); NEU.scal.simulate(0.5); NEU.scal.win(); });
      for (let i = 0; i < 16; i++) {
        if (await page.evaluate(() => !document.getElementById('bhMsg').hidden)) break;
        await page.keyboard.press('z');
        await page.waitForTimeout(300);
      }
      await waitOk(() => !document.getElementById('bhMsg').hidden || !NEU.scal.active, 15000);
      if (await page.evaluate(() => NEU.scal.active && !document.getElementById('bhMsg').hidden)) return true;
      await waitOk(() => !NEU.menu.active || (NEU.menu.close(), false), 2000);
    }
    return false;
  };
  ok('win card arrives (Z path)', await toCard());
  const html1 = await page.$eval('#bhMsg', n => n.innerHTML);
  ok('win card shows SOUL + CONTINUE', /bh__soul/.test(html1) && html1.includes('CONTINUE'), html1);
  await page.keyboard.press('z');
  ok('Z CONTINUE returns to the altar court', await waitOk(() => NEU.engine.where() && NEU.engine.where().room === 'b7_altar'));
  ok('no pause menu opened behind the Z close', !(await page.evaluate(() => NEU.menu.active)));
  ok('arrival iris completes (castle lit, not frozen dark)', await waitOk(() => NEU.engine.debug.fade === 0));
  const py0 = await page.evaluate(() => NEU.engine.api.player.y);
  await page.keyboard.down('ArrowDown'); await page.waitForTimeout(600); await page.keyboard.up('ArrowDown');
  const py1 = await page.evaluate(() => NEU.engine.api.player.y);
  ok('player walks in the castle after the win', py1 > py0, { py0, py1 });
  ok('win card arrives (Esc path)', await toCard());
  await page.keyboard.press('Escape');
  ok('Esc closes the win card and returns to the altar court',
    await waitOk(() => !NEU.scal.active && NEU.engine.where() && NEU.engine.where().room === 'b7_altar'));
  ok('no pause menu opened behind the Esc close', !(await page.evaluate(() => NEU.menu.active)));
  ok('arrival iris completes after Esc too', await waitOk(() => NEU.engine.debug.fade === 0));
  console.log('\n6b. settings persistence: diff slider sync, per-tab resets, newGame keeps bossIndicators, defaults reach');
  {
    const r = await page.evaluate(() => {
      const S = NEU.settings, F = (k, v) => NEU.save.flag(k, v), V = id => document.getElementById(id);
      const clickReset = pane => {
        const b = [...document.querySelectorAll('#pane-' + pane + ' .sett__tabreset')].filter(x => x.textContent === 'reset this tab');
        b[b.length - 1].click();
      };
      const out = {};
      NEU.diff.set('hard'); S.open();
      out.diffSliderOnOpen = V('settDiff').value;
      F('opt_shakePct', 10); F('opt_overlay', 5); F('opt_consoleAnim', 0);
      clickReset('display');
      out.afterDisplay = { shake: S.shakePct, overlay: S.overlayIntensity, console: S.consoleAnim };
      NEU.motion.set('reduced', 'reduced'); F('opt_overlay', 5);
      clickReset('config');
      out.afterConfig = { shake: S.shakePct, overlay: S.overlayIntensity, motion: NEU.motion.pref, diff: V('settDiff').value };
      F('bossIndicators', false); NEU.save.newGame();
      out.afterNewGame = S.bossIndicators;
      NEU.diff.set('hard'); F('opt_master', 10); S.defaults();
      out.afterDefaults = { diff: NEU.diff.index(), masterValuetext: V('settMaster').getAttribute('aria-valuetext') };
      S.close();
      return out;
    });
    ok('diff slider follows tier set outside the panel', r.diffSliderOnOpen === '3', r.diffSliderOnOpen);
    ok('display tab reset: own overlay+console reset, config shake untouched',
      r.afterDisplay.overlay === 1 && r.afterDisplay.console === true && r.afterDisplay.shake === 10, r.afterDisplay);
    ok('config tab reset: shake+motion+diff reset, display overlay untouched',
      r.afterConfig.shake === 100 && r.afterConfig.motion === 'full' && r.afterConfig.diff === '2' && r.afterConfig.overlay === 0.05, r.afterConfig);
    ok('newGame keeps bossIndicators off', r.afterNewGame === false, r.afterNewGame);
    ok('global defaults: diff medium + slider valuetext follows',
      r.afterDefaults.diff === 2 && r.afterDefaults.masterValuetext === '100%', r.afterDefaults);
  }
  console.log('\n7. 960x540 + large text: wider panel, view still shows four corners');
  await ctx.close();
  const b = await open({ width: 960, height: 540 });
  await b.page.evaluate(() => { NEU.save.flag('opt_textSize', 150); NEU.settings.apply(); NEU.menu.pause(window.__host); });
  const w2 = await rect(b.page, '.menu__win'), f2 = await rect(b.page, '#fakeView');
  ok('panel wider than 300 yet leaves a view', w2 && w2.w >= 300 && f2 && f2.w > 200, { w2, f2 });
  ok('view inside viewport on all sides', f2 && f2.x >= w2.r - 0.5 && f2.r <= 960.5 && f2.y >= -0.5 && f2.b <= 540.5, f2);
  const scrolls = await b.page.$eval('.menu__win', n => n.scrollHeight <= n.clientHeight + 1 || getComputedStyle(n).overflowY !== 'visible' ||
    [...n.querySelectorAll('*')].some(c => ['auto', 'scroll'].includes(getComputedStyle(c).overflowY)));
  ok('overflow scrolls instead of clipping', scrolls);
  errs.push(...b.errs);
  ok('zero page errors', errs.length === 0, errs);
  await b.ctx.close();
} finally {
  await browser.close();
  await srv.close();
}
console.log(`\npause-console: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
