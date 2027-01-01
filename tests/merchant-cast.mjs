/* merchant-cast.mjs — work order D: style meter, TP, graze, C spell strip, pause host.
   Run: node tests/merchant-cast.mjs   (shimmed audio clock window.__clk, real keyboard events) */
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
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

const srv = await startServer(ROOT);
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox']
});

async function openPage() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message || e)));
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
  await page.waitForFunction(() => window.NEU && NEU.rhythm && NEU.rhythm.open && NEU.kernel && NEU.menu);
  await page.evaluate(() => {
    if (NEU.juice && NEU.juice.setNoHitstop) NEU.juice.setNoHitstop(true);
    if (NEU.perf) NEU.perf.paced = () => true;
    if (NEU.menu.active) NEU.menu.close();   /* the title menu opens on a fresh page */
    NEU.save.wipe(); NEU.save.give('nova'); NEU.save.give('mend');
    window.K = (key, down = true, extra = {}) => document.body.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key, bubbles: true, ...extra }));
    window.seek = (sp) => { window.__clk = window.__clk - NEU.rhythm.songPos() + sp; };
    window.tick = (n = 1, d = 1 / 60) => { for (let i = 0; i < n; i++) { window.__clk += d; NEU.kernel.scenes.rhythm.tick(d); } };
    /* start a song past its intro with the first countdown behind it */
    window.begin = (song = 0) => {
      NEU.rhythm.startSong(song, false); NEU.rhythm.state.tp = 0;
      window.seek(-0.5); window.tick(1, 0);
    };
    /* jump ahead without the skipped notes counting as misses */
    window.jump = (sp) => { NEU.rhythm.notes.forEach(n => { if (n.t < sp - 0.3) n.done = n.hit = true; }); window.seek(sp); window.tick(2, 0); };
    window.firstMine = () => NEU.rhythm.notes.filter(n => n.mine && n.end === n.t && !n.kind)[0];
  });
  return { ctx, page, errs };
}
const ev = (page, fn, arg) => page.evaluate(fn, arg);

try {
  /* ── 1. style + TP from judgements ─────────────────────────────────── */
  console.log('\n1. Style bar and TP from judgements');
  {
    const { ctx, page, errs } = await openPage();
    await ev(page, () => { NEU.rhythm.open(); window.begin(0); });
    const r = await ev(page, () => {
      const S = NEU.rhythm.state, out = {};
      out.start = [S.stylePct, S.tp, S.health]; out.k = NEU.rhythm.styleScale;
      const n = window.firstMine(), lane = ['left', 'down', 'up', 'right'][n.lane];
      const key = { left: 'a', down: 's', up: 'w', right: 'd' }[lane];
      S.tp = 48; window.seek(n.t + 0.065); window.tick(1, 0);       /* 65 ms late: GOOD */
      window.K(key); window.K(key, false);
      out.good = [S.judgement, S.stylePct, S.tp];
      const n2 = NEU.rhythm.notes.filter(m => m.mine && !m.hit && !m.kind && m.t > n.t + 0.3)[0];
      const key2 = { 0: 'a', 1: 's', 2: 'w', 3: 'd' }[n2.lane];
      window.seek(n2.t + 0.002); window.tick(1, 0);
      window.K(key2); window.K(key2, false);                          /* dead on: SICK */
      out.sick = [S.judgement, S.stylePct, S.tp];
      const before = [S.stylePct, S.tp];
      window.K('a'); window.K('a', false);                            /* nothing near: empty tap */
      window.seek(n2.t + 0.002); window.K('a'); window.K('a', false);
      out.empty = [before, [S.stylePct, S.tp]];
      return out;
    });
    ok('a fresh song starts at 50% style, 0 TP, health alias 1', r.start[0] === 50 && r.start[1] === 0 && r.start[2] === 1, r.start);
    ok('chart-volume style is scaled by 64-ish/heads (0 < k <= 1)', r.k > 0 && r.k <= 1, r.k);
    ok('GOOD: TP 48 -> 50 and style +2k', r.good[0] === 'GOOD' && Math.abs(r.good[1] - (50 + 2 * r.k)) < 1e-9 && r.good[2] === 50, r.good);
    ok('SICK: +6k style, +4 TP', r.sick[0] === 'SICK!!' && Math.abs(r.sick[1] - (50 + 8 * r.k)) < 1e-9 && r.sick[2] === 54, r.sick);
    ok('empty taps change neither style nor TP', r.empty[1][1] === r.empty[0][1] && r.empty[1][0] === r.empty[0][0], r.empty);
    const hold = await ev(page, () => {
      const R = NEU.rhythm, S = R.state;
      R.startSong(0, false); S.tp = 0; S.stylePct = 100;
      const h = R.notes.filter(n => n.mine && n.end - n.t > 0.8 && !n.kind)[0];
      if (!h) return { none: true };
      const key = ['a', 's', 'w', 'd'][h.lane];
      window.seek(h.t - 0.01); window.tick(1, 0); window.K(key); window.tick(1, 0);
      const tp1 = S.tp, st1 = S.stylePct;
      window.seek(h.t + 1.2 * 60 / R.bpm[0] * 4); window.tick(1, 0);
      window.tick(10);
      const held = [S.tp - tp1, S.stylePct - st1];
      return { held, tp1 };
    });
    ok('holding earns style (cap +2) but zero extra TP', hold.none || (hold.held[0] === 0 && hold.held[1] >= 1 && hold.held[1] <= 2), hold);
    ok('no page errors', errs.length === 0, errs);
    await ctx.close();
  }

  /* ── 2. graze and hit ───────────────────────────────────────────────── */
  console.log('\n2. Graze once, never on hit or dash');
  {
    const { ctx, page, errs } = await openPage();
    await ev(page, () => { NEU.rhythm.open(); window.begin(0); });
    const r = await ev(page, () => {
      const R = NEU.rhythm, S = R.state, out = {};
      window.seek(R.breaks[0] + 0.3); window.tick(2);
      const f = R.soul(), g = R.geom(), pr = 3.2 / g.boxScale;
      const mk = (dx) => ({ kind: 'coin', x: f.x + dx, y: f.y, vx: 0, vy: 0, grav: false, broke: false, entered: true, wave: 0 });
      /* outside graze band: nothing */
      S.hazards = [mk(12 + pr + 12 / g.boxScale + 20)]; S.tp = 0; S.soulInv = 0; window.tick(2);
      out.far = S.tp;
      /* inside the band, outside the hit radius */
      const haz = mk(12 + pr + 4 / g.boxScale); S.hazards = [haz]; window.tick(1); const a = S.tp;
      window.tick(5); out.graze = [a, S.tp, S.stylePct];
      /* contact: -12 style, no TP */
      S.tp = 0; S.stylePct = 100; S.soulInv = 0; S.hazards = [mk(2)]; window.tick(1);
      out.hit = [S.stylePct, S.tp];
      /* dash invulnerable: no hit, no graze */
      S.tp = 0; S.stylePct = 100; S.soulInv = 0; f.dashI = 0.3; S.hazards = [mk(12 + pr + 4 / g.boxScale)]; window.tick(1);
      out.dash = [S.stylePct, S.tp];
      f.dashI = 0;
      /* external API: same hazard id twice credits once */
      S.tp = 0; R.awardGraze('x1'); R.awardGraze('x1'); R.awardGraze('x2'); out.api = S.tp;
      S.stylePct = 100; R.acceptSoulHit('ext'); out.apiHit = S.stylePct;
      return out;
    });
    ok('a hazard beyond the graze band earns nothing', r.far === 0, r);
    ok('clean near-miss: +3 TP once, no style change', r.graze[0] === 3 && r.graze[1] === 3 && r.graze[2] === 50, r.graze);
    ok('real hit: -12 style, 0 TP', r.hit[0] === 88 && r.hit[1] === 0, r.hit);
    ok('dash: no hit and no graze', r.dash[0] === 100 && r.dash[1] === 0, r.dash);
    ok('awardGraze(id) credits each id once; acceptSoulHit -12', r.api === 6 && r.apiHit === 88, r);
    ok('no page errors', errs.length === 0, errs);
    await ctx.close();
  }

  /* ── 3. spell list from equipment ───────────────────────────────────── */
  console.log('\n3. Equipped damaging spells, dedupe, Brimstone fallback');
  {
    const { ctx, page, errs } = await openPage();
    const rows = (a, b) => ev(page, ([a, b]) => {
      NEU.save.equip('spell1', a); NEU.save.equip('spell2', b);
      NEU.rhythm.open(); window.begin(0);
      const out = NEU.rhythm.cast.rows().map(r => r.id);
      NEU.rhythm.close();
      return out;
    }, [a, b]);
    ok('defaults (Brimstone + Soul Shield) -> [brimstone]', JSON.stringify(await rows('brimstone', 'soulshield')) === '["brimstone"]');
    ok('Nova + Brimstone keep slot order', JSON.stringify(await rows('nova', 'brimstone')) === '["nova","brimstone"]');
    ok('same spell twice appears once', JSON.stringify(await rows('nova', 'nova')) === '["nova"]');
    ok('two support spells fall back to exactly one Brimstone', JSON.stringify(await rows('mend', 'soulshield')) === '["brimstone"]');
    ok('no page errors', errs.length === 0, errs);
    await ctx.close();
  }

  /* ── 4. C strip: open, slow time, cancel, timeout, cast ─────────────── */
  console.log('\n4. C strip in rhythm');
  {
    const { ctx, page, errs } = await openPage();
    await ev(page, () => { NEU.rhythm.open(); window.begin(0); window.jump(5); });
    const poor = await ev(page, () => { NEU.rhythm.state.tp = 49; window.K('c'); window.K('c', false);
      return [NEU.rhythm.cast.isOpen, NEU.rhythm.songRate]; });
    ok('C does nothing while no spell is affordable', poor[0] === false && poor[1] === 1, poor);
    const o = await ev(page, () => {
      const R = NEU.rhythm, S = R.state; S.tp = 100;
      window.K('c'); window.K('c', false);
      const panel = document.querySelector('.cast-panel');
      const rect = panel && panel.getBoundingClientRect();
      const w = document.getElementById('fnf').getBoundingClientRect();
      const t0 = R.songPos(); window.tick(60); const adv = R.songPos() - t0;   /* 1 real second */
      return { open: R.cast.isOpen, rate: R.songRate, panel: !!panel, left: rect && rect.left, adv,
               footer: panel && /select/i.test(panel.textContent) && /cancel/i.test(panel.textContent),
               wrapScaled: w.width < innerWidth * 0.9 };
    });
    ok('C opens the strip and slows the song to 0.25', o.open && Math.abs(o.rate - 0.25) < 1e-9, o);
    ok('panel is docked left with select/Z/C footer; fight is fitted to the right', o.panel && o.left === 20 && o.footer && o.wrapScaled, o);
    ok('1 real second advances 0.25 song seconds', Math.abs(o.adv - 0.25) < 0.02, o.adv);
    const c = await ev(page, () => {
      const R = NEU.rhythm, S = R.state;
      window.K('c'); window.K('c', false);
      return { open: R.cast.isOpen, rate: R.songRate, tp: S.tp, scaled: document.getElementById('fnf').style.transform };
    });
    ok('C cancels: speed back to 1, no TP spent, fight unscaled', !c.open && c.rate === 1 && c.tp === 100 && !c.scaled, c);
    const re = await ev(page, () => {
      window.K('c'); window.K('c', false);
      const reopened = NEU.rhythm.cast.isOpen;
      return reopened;
    });
    ok('after a cancel the strip stays disarmed until the next earned TP', re === false);
    const re2 = await ev(page, () => {
      NEU.rhythm.awardGraze('rearm'); window.K('c'); window.K('c', false);
      return NEU.rhythm.cast.isOpen;
    });
    ok('a graze re-arms it (even at the cap)', re2 === true);
    const to = await ev(page, () => {
      const R = NEU.rhythm, S = R.state, tp = S.tp;
      window.tick(5 * 60 + 6);                                   /* 5 real seconds at 0.25 */
      return { open: R.cast.isOpen, rate: R.songRate, spent: tp - S.tp };
    });
    ok('timeout after 1.25 song seconds (5 real s): closed, no spend', !to.open && to.rate === 1 && to.spent === 0, to);
    await ev(page, () => { NEU.rhythm.awardGraze('rearm2'); });
    const cast = await ev(page, () => {
      const R = NEU.rhythm, S = R.state; S.tp = 100; S.stylePct = 100;
      window.K('c'); window.K('c', false);
      const afterTab = (window.K('ArrowDown'), window.K('ArrowDown', false, {}), R.cast.sel);
      window.K('z'); window.K('z', false);
      const pop = document.querySelector('.cast-dmg');
      return { k: R.styleScale, open: R.cast.isOpen, rate: R.songRate, tp: S.tp, style: S.stylePct, running: R.running,
               pop: pop && pop.textContent, recoil: S.mercRecoil !== 9 && S.mercRecoil !== undefined, afterTab };
    });
    ok('Z casts Brimstone: -50 TP, +20 style, 70 DMG popup, recoil, song continues at speed 1',
      !cast.open && cast.rate === 1 && cast.tp === 50 && Math.abs(cast.style - (100 + 20 * cast.k)) < 1e-9 && cast.running && cast.pop === '70 DMG' && cast.recoil, cast);
    const nova = await ev(page, () => {
      const R = NEU.rhythm, S = R.state;
      NEU.save.equip('spell1', 'nova'); R.startSong(0, false); window.jump(5);
      S.tp = 100; S.stylePct = 100;
      window.K('c'); window.K('c', false); window.K('Enter'); window.K('Enter', false);
      const pop = document.querySelector('.cast-dmg:last-of-type');
      return { k: R.styleScale, tp: S.tp, style: S.stylePct, pop: pop && pop.textContent, rows: R.cast.rows().length };
    });
    ok('Grave Nova: -40 TP, +16 style, 64 DMG', nova.tp === 60 && Math.abs(nova.style - (100 + 16 * nova.k)) < 1e-9 && nova.pop === '64 DMG', nova);
    const fresh = await ev(page, () => {
      const R = NEU.rhythm, S = R.state;
      S.tp = 100; window.K('c'); window.K('c', false);
      S.tp = 0;                                                   /* the cost vanished before the confirm */
      window.K('z'); window.K('z', false);
      return { tp: S.tp, open: R.cast.isOpen };
    });
    ok('a confirm revalidates affordability: no spend, no negative TP', fresh.tp === 0 && !fresh.open, fresh);
    const over = await ev(page, () => {
      const R = NEU.rhythm, S = R.state; NEU.merchantRewards.markSongCleared(0); /* in order: song 1 is not practice */
      R.startSong(1, false); window.jump(5);
      S.tp = 100; S.stylePct = 499.5;
      window.K('c'); window.K('c', false); window.K('z', true); window.K('z', false);
      return { done: R.done && R.done.cause, song: R.done && R.done.song, cleared: NEU.save.flag('merchant_songs_cleared'), style: S.stylePct };
    });
    ok('crossing 500% by casting clears the song (overcharge) once', over.done === 'overcharge' && over.song === 1 && over.cleared === 2 && over.style === 500, over);
    ok('no page errors', errs.length === 0, errs);
    await ctx.close();
  }

  /* ── 5. C in the box; cast must not move the attack timeline ────────── */
  console.log('\n5. C in the dodge: the attack continues on the same timestamps');
  {
    const { ctx, page, errs } = await openPage();
    const run = (withCast, song) => ev(page, ([withCast, song]) => {
      const R = NEU.rhythm, S = R.state;
      if (!R.running) R.open();
      R.startSong(song, false); S.tp = 100; S.stylePct = 100;
      const b = R.breaks[0];
      window.jump(b - 0.65); window.jump(b + 0.05);
      let casted = false, atCast = null;
      for (let i = 0; i < 2000 && R.songPos() < b + 6 && R.soul().atk.loops === 0; i++) {   /* the box loops its song while its objective is open: stay in the first pass */
        if (withCast && !casted && R.songPos() > b + 0.3) {
          window.K('c'); window.K('c', false);
          casted = R.cast.isOpen;
          atCast = R.songPos();
          window.tick(30);                                           /* the strip stays open at quarter speed */
          window.K('z'); window.K('z', false);
        }
        window.tick(1);
      }
      /* committed attack records: every stamp is absolute song time */
      const recs = (R.soul().atk.recs || []).map(r => [r.kind, +r.tellAt.toFixed(3), +r.releaseAt.toFixed(3), +r.endsAt.toFixed(3)]);
      return { casted, atCast, mode: S.mode, stats: [S.tp, S.stylePct], recs, spawned: S.windN };
    }, [withCast, song]);
    for (const song of [0, 1, 2]) {
      const plain = await run(false, song);
      const cast = await run(true, song);
      ok(`song ${song + 1} box 1: C opens in the dodge and casts (50 TP spent; grazes may add a few back)`, cast.casted && cast.stats[0] >= 50 && cast.stats[0] < 60, cast);
      ok(`song ${song + 1} box 1: same committed attacks (tell, release, end; within one tick) with and without a cast`, plain.recs.length > 0 && plain.recs.length === cast.recs.length && plain.recs.every((r, i) => r[0] === cast.recs[i][0] && r.slice(1).every((t, j) => Math.abs(t - cast.recs[i][j + 1]) < 0.02)), { plain: plain.recs, cast: cast.recs });
    }
    ok('no page errors', errs.length === 0, errs);
    await ctx.close();
  }

  /* ── 6. pause host, settings holds, no click-exit ───────────────────── */
  console.log('\n6. Escape -> NEU.menu.pause host; settings event holds; preview click never exits');
  {
    const { ctx, page, errs } = await openPage();
    await ev(page, () => { NEU.rhythm.open(); window.begin(0); window.jump(5); NEU.rhythm.state.tp = 100; });
    await ev(page, () => { window.K('c'); window.K('c', false); });
    await ev(page, () => { window.K('Escape'); window.K('Escape', false); });
    const p = await ev(page, () => {
      const R = NEU.rhythm, S = R.state;
      const acts = [...document.querySelectorAll('.menu.is-console .menu__act')].map(b => b.textContent);
      return { menu: NEU.menu.active, paused: S.paused, castOpen: R.cast.isOpen, rate: R.songRate, tp: S.tp, acts,
               console: !!document.querySelector('.console-panel'), legacy: typeof R.togglePause };
    });
    ok('Escape in the strip closes it free and opens the normal pause host', p.menu && p.paused && !p.castOpen && p.rate === 1 && p.tp === 100, p);
    ok('pause panel: CONTINUE..., CONFIG, HIDE UI, SAVE PNG, EXIT', JSON.stringify(p.acts) === '["CONTINUE...","CONFIG","HIDE UI","SAVE PNG","EXIT"]', p.acts);
    const held = await ev(page, () => { const a = R_pos(); window.tick(30); return Math.abs(R_pos() - a) < 1e-9; function R_pos() { return NEU.rhythm.songPos(); } });
    ok('song position is frozen while the pause panel is up', held);
    await page.click('#fnf', { force: true, position: { x: 600, y: 300 } }).catch(() => {});
    const still = await ev(page, () => ({ running: NEU.rhythm.running, hidden: document.getElementById('fnf').hidden, confirm: !!document.getElementById('confirmExit') }));
    ok('clicking the live preview never exits', still.running && !still.hidden && !still.confirm, still);
    await ev(page, () => { [...document.querySelectorAll('.menu.is-console .menu__act')][0].click(); });
    const r = await ev(page, () => ({ menu: NEU.menu.active, paused: NEU.rhythm.state.paused, running: NEU.rhythm.running }));
    ok('CONTINUE releases the transport', !r.menu && !r.paused && r.running, r);
    const sp = await ev(page, () => { const a = NEU.rhythm.songPos(); window.tick(60); return NEU.rhythm.songPos() - a; });
    ok('song runs again after CONTINUE', sp > 0.5, sp);
    /* settings opened directly (gear/shortcut) holds, then releases only its own hold */
    const s1 = await ev(page, () => {
      window.dispatchEvent(new CustomEvent('neu:settings', { detail: { open: true } }));
      const a = NEU.rhythm.songPos(); window.tick(30);
      return Math.abs(NEU.rhythm.songPos() - a) < 1e-9;
    });
    ok('neu:settings open holds the transport', s1);
    const s2 = await ev(page, () => {
      window.dispatchEvent(new CustomEvent('neu:settings', { detail: { open: false } }));
      const a = NEU.rhythm.songPos(); window.tick(30);
      return NEU.rhythm.songPos() - a;
    });
    ok('neu:settings close resumes', s2 > 0.3, s2);
    await ev(page, () => { window.K('Escape'); window.K('Escape', false); window.dispatchEvent(new CustomEvent('neu:settings', { detail: { open: true } })); window.dispatchEvent(new CustomEvent('neu:settings', { detail: { open: false } })); });
    const s3 = await ev(page, () => { const a = NEU.rhythm.songPos(); window.tick(30); return { held: Math.abs(NEU.rhythm.songPos() - a) < 1e-9, menu: NEU.menu.active }; });
    ok('closing settings over the pause keeps the pause hold', s3.held && s3.menu, s3);
    ok('no page errors', errs.length === 0, errs);
    await ctx.close();
  }
  /* ── 7. WO-H integration: judgement windows in wall time, economy, encore + rewards wiring ── */
  console.log('\n7. Integration: wall-time windows, economy, encore settlement, one cleared-count owner');
  {
    const { ctx, page, errs } = await openPage();
    /* a press `dSong` song-seconds after a note, with the song slowed to `rate`; the clock is advanced in wall time */
    const press = (rate, dSong) => ev(page, ([rate, dSong]) => {
      const R = NEU.rhythm, S = R.state; R.open(); window.begin(0);
      const n = window.firstMine(); R.notes.forEach(m => { if (m !== n && m.t < n.t + 1) m.done = m.hit = true; });
      window.seek(n.t - 0.2); window.tick(1, 0);
      R.setSongRate(rate);
      window.__clk += (0.2 + dSong) / rate;                          /* wall seconds to reach n.t + dSong in song time */
      const key = ['a', 's', 'w', 'd'][n.lane], miss0 = S.misses, dbg = [R.songPos() - n.t, R.offset(), n.t];   /* the songPos() read also ends the 50 ms resume lead, as real input time does */
      window.K(key); window.K(key, false);
      const out = { hit: n.hit, j: S.judgement, misses: S.misses - miss0, rate: R.songRate, dbg };
      R.setSongRate(1); return out;
    }, [rate, dSong]);
    const c1 = await press(1, 0.05), q1 = await press(0.25, 0.03), q2 = await press(0.25, 0.05);
    ok('control, rate 1: 50 ms late is a GOOD hit', c1.hit && c1.j === 'GOOD', c1);
    ok('rate 0.25: 30 ms of song is 120 ms of wall, so only BAD (was SICK when the window was song time)', q1.hit && q1.j === 'BAD', q1);
    ok('rate 0.25: 50 ms of song is 200 ms of wall, past the 160 ms edge: no hit', !q2.hit && q2.misses >= 1, q2);
    /* the miss sweep in step() uses the same wall clock: at rate 0.25 a note stays hittable 160 ms of wall, not 640 */
    const sweep = await ev(page, () => {
      const R = NEU.rhythm; R.open(); window.begin(0);
      const n = window.firstMine(); R.notes.forEach(m => { if (m !== n && m.t < n.t + 1) m.done = m.hit = true; });
      window.seek(n.t - 0.2); window.tick(1, 0); R.setSongRate(0.25);
      window.__clk += (0.2 + 0.03) / 0.25; window.tick(1, 0); const early = n.done;      /* 120 ms of wall late: still open */
      window.__clk += 0.1; window.tick(1, 0); const late = n.done;                       /* 220 ms of wall late: missed */
      R.setSongRate(1); return { early, late };
    });
    ok('rate 0.25: the miss sweep fires at 160 ms of wall time, not before', !sweep.early && sweep.late, sweep);

    /* economy: perfect route (Sick heads, potions, holds, TP casts) crosses 500% at 75-95% of every song/tier;
       a typical route (70% sick / 20% good / 10% miss) and a Good-only route never do */
    const eco = await ev(page, () => {
      const R = NEU.rhythm, out = [];
      for (let song = 0; song < 4; song++) for (let tier = 0; tier < 7; tier++) {
        NEU.diff.set(['bot', 'easy', 'medium', 'hard', 'vhard', 'ultrakill', 'finalbreath'][tier]); R.startSong(song, false);
        const k = R.styleScale, bl = 60 / R.songs[song].bpm;
        const heads = R.notes.filter(n => n.mine && n.kind !== 'bomb').sort((a, b) => a.t - b.t), last = heads[heads.length - 1].t;
        const run = (sick, good, miss) => {
          let st = 50, tp = 0, cross = null;
          for (const n of heads) {
            st += (6 * sick + 2 * good - 10 * miss) * k; tp += 4 * sick + 2 * good;
            if (n.kind === 'potion') st += 6 * k * sick; if (n.kind === 'recall') st += 3 * k * sick;
            if (n.end > n.t) st += Math.min(2, Math.floor((n.end - n.t) / bl)) * k * sick;
            while (tp >= 50) { tp -= 50; st += 20 * k; }
            if (st >= 500 && cross === null) cross = n.t / last;
          }
          return { st, cross };
        };
        out.push({ song, tier, k, perfect: run(1, 0, 0), typical: run(0.7, 0.2, 0.1), good: run(0, 1, 0) });
      }
      return out;
    });
    const perfOk = eco.filter(e => e.perfect.cross !== null && e.perfect.cross >= 0.75 && e.perfect.cross <= 0.95);
    ok('perfect play reaches 500% between 75% and 95% of every song and tier', perfOk.length === eco.length, eco.filter(e => !perfOk.includes(e)).map(e => [e.song, e.tier, e.perfect.cross]));
    ok('typical good play and Good-only play do not overcharge, on any song or tier', eco.every(e => e.typical.cross === null && e.good.cross === null), eco.filter(e => e.typical.cross !== null || e.good.cross !== null).map(e => [e.song, e.tier]));
    ok('the old Sick-only overcharge (584% on song 0, 1430% on song 3) is gone: scale <= 1 and falls with head count', eco.every(e => e.k > 0 && e.k <= 1) && eco[0].k > eco[eco.length - 1].k, [eco[0].k, eco[eco.length - 1].k]);

    /* one owner of merchant_songs_cleared */
    const own = await ev(page, () => {
      const R = NEU.rhythm, MR = NEU.merchantRewards; NEU.save.wipe(); NEU.diff.set('medium'); R.open({ song: 0 });
      R.startSong(0, false); R.clearSong('natural');
      const a = [NEU.save.flag('merchant_songs_cleared'), MR.songsCleared(), R.cleared()];
      R.open({ song: 1 }); R.clearSong('overcharge');
      const b = [NEU.save.flag('merchant_songs_cleared'), MR.songsCleared(), R.cleared()];
      R.open({ song: 0 }); R.clearSong('natural');                    /* replaying an earlier song never lowers it */
      const c = [NEU.save.flag('merchant_songs_cleared'), MR.songsCleared(), R.cleared()];
      return { a, b, c };
    });
    ok('clearing songs 1, 2 and replaying 1: rhythm and rewards agree on 1, 2, 2', JSON.stringify(own) === JSON.stringify({ a: [1, 1, 1], b: [2, 2, 2], c: [2, 2, 2] }), own);

    /* required song 3: persist, then the axe hand-over, then the encore offer, each once */
    const req = await ev(page, async () => {
      const R = NEU.rhythm, calls = [], realH = NEU.shop.handover, realO = NEU.shop.offer;
      NEU.save.wipe(); NEU.stageCurtain = null;
      NEU.merchantRewards.markSongCleared(0); NEU.merchantRewards.markSongCleared(1); /* song 3 in order, not practice */
      NEU.shop.handover = (id, cb) => { calls.push(['handover', id, NEU.save.flag('merchant_songs_cleared')]); cb && cb(); };
      NEU.shop.offer = () => { calls.push(['offer']); return true; };
      R.open({ song: 2 }); window.begin(2); R.clearSong('natural'); const stored = NEU.save.flag('merchant_songs_cleared');
      R.close(); R.close();
      NEU.shop.handover = realH; NEU.shop.offer = realO;
      return { calls, stored };
    });
    ok('song 3 clear: songs_cleared = 3 before the hand-over, then offer(), once', req.stored === 3 && JSON.stringify(req.calls) === JSON.stringify([['handover', 'axe', 3], ['offer']]), req);

    /* encore: SCORE ATTACK settles one receipt; FREE PLAY writes nothing; the encore never touches the required count */
    const enc = await ev(page, (mode) => {
      const R = NEU.rhythm; NEU.save.wipe(); NEU.save.flag('merchant_songs_cleared', 3); NEU.diff.set('hard');
      R.open({ song: 3, mode }); window.begin(3); R.awardLure('l1');      /* +8 through the real addStyle */
      R.state.stylePct = 480; R.awardLure('l2'); R.clearSong('overcharge');
      const t = NEU.rhythm.state;
      return { song: R.songIndex, receipt: NEU.save.flag('merchant_encore_clear'), items: NEU.save.items().filter(x => x === 'counterfoil' || x === 'heart_of_credit').sort(),
        best: NEU.save.best('merchant_encore_style_hard'), cleared: NEU.save.flag('merchant_songs_cleared'), settled: t.settled, due: R.done && R.done.song };
    }, 'score');
    ok('SCORE ATTACK encore clear settles the receipt, both items and the monotonic best', enc.song === 3 && enc.receipt && enc.receipt.tier === 'hard' && enc.receipt.peak === 488 && enc.items.length === 2 && enc.best === 488 && enc.cleared === 3 && enc.settled && enc.settled.scored, enc);
    const free = await ev(page, (mode) => {
      const R = NEU.rhythm; NEU.save.wipe(); NEU.save.flag('merchant_songs_cleared', 3); NEU.diff.set('hard');
      R.open({ song: 3, mode }); window.begin(3); R.state.stylePct = 480; R.awardLure('l2'); R.clearSong('overcharge');
      return { receipt: NEU.save.flag('merchant_encore_clear') || null, items: NEU.save.items().filter(x => x === 'counterfoil' || x === 'heart_of_credit'), best: NEU.save.best('merchant_encore_style_hard') || 0, settled: R.state.settled };
    }, 'free');
    ok('FREE PLAY encore clear writes no receipt, item or best', !free.receipt && free.items.length === 0 && !free.best && free.settled && free.settled.scored === false, free);
    const again = await ev(page, () => {
      const R = NEU.rhythm; NEU.save.wipe(); NEU.save.flag('merchant_songs_cleared', 3); NEU.diff.set('hard');
      R.open({ song: 3, mode: 'score' }); window.begin(3); R.state.stylePct = 480; R.awardLure('a'); R.clearSong('overcharge');
      const snap = JSON.stringify([NEU.save.flag('merchant_encore_clear'), NEU.save.items().sort(), NEU.save.best('merchant_encore_style_hard')]);
      R.clearSong('natural');                                             /* the terminal latch: a second clear is ignored */
      R.open({ song: 3, mode: 'free' }); window.begin(3); R.state.stylePct = 499; R.awardLure('b'); R.clearSong('overcharge');
      return { snap, after: JSON.stringify([NEU.save.flag('merchant_encore_clear'), NEU.save.items().sort(), NEU.save.best('merchant_encore_style_hard')]) };
    });
    ok('a repeat clear and a later FREE PLAY leave the save byte-identical', again.snap === again.after, again);
    ok('no page errors', errs.length === 0, errs);
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.close && srv.close();
}
console.log(`\nmerchant-cast: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
