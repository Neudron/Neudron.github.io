/* merchant-objectives.mjs - objective-gated soul boxes, every recipe.
   Run: node tests/merchant-objectives.mjs
   Drives each box with the stepped AudioContext clock (no sleeping): a SKILLED scripted soul must complete the
   objective honestly, an IDLE one must either complete (Bot) or be let through by the softlock escape after
   exactly MAX_LOOPS loops. Also checks the exit cleanup, dsp monotonicity, spawn fairness, telegraph alignment,
   rim-only Merchant movement and tier scaling. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from './lib/serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const { chromium } = req(path.join(ROOT, 'tests', 'node_modules', 'playwright-core'));
const CHROME = process.env.NEU_CHROME ||
  '/home/neu/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const SHOTS = '/tmp/soul-shots';
const T0 = Date.now();

let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : '')); }
}

/* recipe -> [song, box index]: every recipe has a box in the song book */
const BOXES = {
  coin: [0, 0], bottle: [1, 0], ring: [2, 1], wall: [2, 3], hook: [1, 1], corner: [0, 1], 'corner-alt': [3, 3]
};
const TIERS = ['bot', 'medium', 'finalbreath'];

/* the in-page harness: setup(args) arms one box, step(n) runs frames of the stepped clock, result() reports */
function installHarness() {
  const R = NEU.rhythm, S = R.state, D = NEU.danmaku, RIM = 16, DT = 1 / 30;
  const HR = { coin: 12, axe: 12, bottle: 10, wisp: 9 };
  const H = window.__H = { c: null };
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rate = () => NEU.boss.mul('bulletSpeed') * R.projStepScale();
  const posAt = (h, t, r) => ({ x: h.x + h.vx * r * t, y: h.y + h.vy * r * t + (h.grav ? 0.5 * 280 * r * r * t * t : 0) });
  function moveTo(so, tx, ty) {
    const sp = D.SPEED / R.geom().boxScale * DT * 0.98, dx = tx - so.x, dy = ty - so.y, d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    const k = Math.min(1, sp / d);
    so.x = clampN(so.x + dx * k, 7, 313); so.y = clampN(so.y + dy * k, 7, 313);
  }
  function distLine(ax, ay, bx, by, px, py) {
    const vx = bx - ax, vy = by - ay, l = Math.hypot(vx, vy) || 1;
    return ((px - ax) * vy - (py - ay) * vx) / l;            /* signed */
  }
  /* throws: the grid point with the most clearance from every live and committed hazard over the next 1.6 s */
  function skilledThrow(so) {
    const r = rate(), pw = R.pendingWave(), hz = S.hazards.filter(h => !h.broke).map(h => ({ h, d: 0 }));
    if (pw && pw.hazards) for (const h of pw.hazards) hz.push({ h, d: Math.max(0, (1 - S.wind) * 0.5) });
    for (const t of S.telegraphs || []) if (t.kind === 'lob' || t.kind === 'aim' || t.kind === 'ring' || t.kind === 'wall') { /* committed waves are in pendingWave */ }
    let best = null, bs = -1e9;
    for (let gx = 20; gx <= 300; gx += 20) for (let gy = 20; gy <= 300; gy += 20) {
      let clear = 1e9;
      for (const e of hz) for (let t = 0; t <= 1.6; t += 0.1) {
        const p = posAt(e.h, Math.max(0, t - e.d), r);
        if (t < e.d) continue;
        clear = Math.min(clear, Math.hypot(gx - p.x, gy - p.y) - (HR[e.h.kind] || 12));
      }
      const sc = Math.min(clear, 60) - Math.hypot(gx - so.x, gy - so.y) * 0.08;
      if (sc > bs) { bs = sc; best = [gx, gy]; }
    }
    if (best) moveTo(so, best[0], best[1]);
  }
  function skilledHook(so) {
    const bv = S.breakView, rec = bv && bv.attacks.find(a => a.kind === 'hook' && a.state !== 'done');
    if (!rec) return;
    const d = distLine(rec.origin.x, rec.origin.y, rec.target.x, rec.target.y, so.x, so.y), want = 34;
    if (Math.abs(d) >= want) return;
    const l = Math.hypot(rec.target.x - rec.origin.x, rec.target.y - rec.origin.y) || 1;
    const nx = (rec.target.y - rec.origin.y) / l, ny = -(rec.target.x - rec.origin.x) / l, sgn = d >= 0 ? 1 : -1;
    /* step to the roomier side */
    let s2 = sgn;
    if (clampN(so.x + nx * s2 * want, 7, 313) === 7 || clampN(so.x + nx * s2 * want, 7, 313) === 313 ||
        clampN(so.y + ny * s2 * want, 7, 313) === 7 || clampN(so.y + ny * s2 * want, 7, 313) === 313) s2 = -sgn;
    moveTo(so, so.x + nx * s2 * want, so.y + ny * s2 * want);
  }
  function skilledCorner(so) {
    const a = so.atk, rec = a && a.cur;
    let M, C;
    if (rec && rec.kind === 'dash') {
      if (rec.state === 'dash' || rec.state === 'recover') return;
      M = rec.origin; C = rec.corner;
      if (rec.locked) {                                       /* locked: leave the corridor */
        const d = distLine(rec.origin.x, rec.origin.y, rec.target.x, rec.target.y, so.x, so.y);
        if (Math.abs(d) < 36) {
          const l = Math.hypot(rec.target.x - rec.origin.x, rec.target.y - rec.origin.y) || 1;
          const nx = (rec.target.y - rec.origin.y) / l, ny = -(rec.target.x - rec.origin.x) / l, sg = d >= 0 ? 1 : -1;
          moveTo(so, so.x + nx * sg * 40, so.y + ny * sg * 40);
        }
        return;
      }
    } else {
      const T = (a.recipe === 'corner-alt' ? [{ x: 320, y: 0 }, { x: 0, y: 320 }] : [{ x: 320, y: 320 }, { x: 0, y: 0 }])[a.qi & 1];
      C = T; M = { x: T.x ? 70 : 250, y: T.y ? -RIM : 320 + RIM };
    }
    moveTo(so, M.x + (C.x - M.x) * 0.7, M.y + (C.y - M.y) * 0.7);
  }

  H.setup = function (o) {
    NEU.diff.set(o.tier);
    R.open({ song: o.sg });
    R.startSong(o.sg, false);
    const b0 = R.breaks[o.bx], ret = R.returnAt[o.bx];
    for (const n of R.notes) if (n.t < ret) { n.done = true; n.hit = true; }
    window.__clk += (b0 - 0.65) - R.songPos();
    H.c = Object.assign({}, o, {
      b0, ret, f: 0, seenDodge: false, exited: false, brk: [], dspLast: -1, dspBad: 0, nan: 0, glitch: new Set(), seenH: new WeakSet(),
      prevTele: [], spawnInside: 0, spawned: 0, teleBad: 0, teleChecked: 0, cutAcross: 0, outUnmet: 0, obj: null, clean: null,
      auth: null, tell: [], hspeed: [], lobs: [], loopsSeen: 0, firstSpawn: {}, spans: [], rels: [], floorBad: 0, handBad: 0
    });
    H.step(1);
  };
  H.step = function (n) {
    const c = H.c;
    for (let i = 0; i < n && !c.exited; i++) {
      c.f++;
      const so = R.soul(), bv0 = S.breakView;
      if (c.pin !== false) S.stylePct = 250;
      if (so && S.mode === 'break' && S.brk === 'dodge' && c.policy === 'skilled') {
        if (c.recipe === 'hook') skilledHook(so);
        else if (c.recipe === 'corner' || c.recipe === 'corner-alt') skilledCorner(so);
        else skilledThrow(so);
      }
      c.prevTele = (S.telegraphs || []).map(t => Object.assign({}, t));
      const prevPos = so ? { x: so.x, y: so.y } : null;
      window.__clk += DT;
      NEU.kernel.scenes.rhythm.tick(DT);
      observe(c, prevPos);
      if (c.f > 9000) { c.glitch.add('frame cap'); c.exited = true; }
    }
    return c.exited;
  };
  /* poll a condition on the stepped clock (never a sleep) */
  H.until = function (fn, max) { let n = 0; while (!fn() && n++ < (max || 3000)) H.step(1); return n < (max || 3000); };
  function observe(c, prevPos) {
    const so = R.soul(), bv = S.breakView;
    if (S.mode === 'break') {
      if (c.brk[c.brk.length - 1] !== S.brk) c.brk.push(S.brk);
      if (S.brk === 'dodge' && so && bv) {
        c.seenDodge = true;
        if (bv.dsp < c.dspLast - 1e-9) c.dspBad++;
        c.dspLast = bv.dsp;
        if (bv.objective) c.obj = bv.objective;
        if (!isFinite(so.x) || !isFinite(so.y)) c.nan++;
        const m = bv.anchors.merchant;
        if (!m || !isFinite(m.x) || !isFinite(m.y)) c.nan++;
        else if (!(c.recipe === 'corner' || c.recipe === 'corner-alt') && m.x > 0.5 && m.x < 319.5 && m.y > 0.5 && m.y < 319.5) c.cutAcross++;
        else if ((c.recipe === 'corner' || c.recipe === 'corner-alt') && m.x > 0.5 && m.x < 319.5 && m.y > 0.5 && m.y < 319.5 &&
                 !bv.attacks.some(r => r.kind === 'dash' && (r.state === 'dash' || r.state === 'recover'))) c.cutAcross++;
        const pr = so.atk ? so.atk : null;
        if (pr) c.loopsSeen = pr.loops;
        if (pr && !c.auth) c.auth = pr.thr.map(t => t.rel).concat(pr.seq.map(t => t.at)).sort((x, y) => x - y);
        const bsc = R.geom().boxScale, pR = D.soul.R / bsc;
        for (const h of S.hazards) {
          if (!isFinite(h.x) || !isFinite(h.y)) c.nan++;
          if (c.seenH.has(h)) continue;
          c.seenH.add(h); c.spawned++;
          if (Math.hypot(h.x - so.x, h.y - so.y) < (HR[h.kind] || 12) + pR) c.spawnInside++;
          /* spawn point: on the rim (hand) or, for a ring, at its marked origin; alignment against the telegraph that preceded it */
          const angOf = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
          if (h.kind === 'coin' && c.recipe === 'coin') {
            c.teleChecked++;
            const ang = Math.atan2(h.vy, h.vx);
            if (!c.prevTele.some(t => t.kind === 'aim' && Math.hypot(h.x - t.x0, h.y - t.y0) < 12 && Math.abs(distLine(t.x0, t.y0, t.x1, t.y1, h.x, h.y)) < 3 &&
                angOf(ang, Math.atan2(t.y1 - t.y0, t.x1 - t.x0)) < 0.02)) c.teleBad++;
          }
          if (h.kind === 'bottle') {
            const t = c.prevTele.find(t => t.kind === 'lob' && Math.hypot(h.x - t.x0, h.y - t.y0) < 12);
            c.teleChecked++;
            if (!t || Math.abs(h.vx - t.vx) > 1e-6) c.teleBad++;
            else c.lobs.push({ h, tx: t.x0, vx: t.vx, vy: t.vy, x0: t.x0, y0: t.y0 });
          }
        }
        const fresh = S.hazards.filter(h => !h.chk && (h.chk = 1));
        const wallT = c.prevTele.find(t => t.kind === 'wall'), ringT = c.prevTele.find(t => t.kind === 'ring');
        if (fresh.length) {
          for (const h of fresh) if ((h.kind === 'coin' || h.kind === 'bottle') && c.recipe !== 'ring' && Math.abs(Math.abs(h.x - 160) - (160 + RIM)) > 12) c.handBad++;
        }
        if (wallT && fresh.length) {
          const sh = 320 / wallT.ns, rows = fresh.filter(h => h.kind === 'coin').map(h => Math.round(h.y / sh - 0.5)).sort((a, b) => a - b);
          c.teleChecked++;
          const want = []; for (let k = 0; k < wallT.ns; k++) if (k !== wallT.gap && k !== wallT.gap + 1) want.push(k);
          if (rows.length !== want.length || rows.some((r, i) => r !== want[i])) c.teleBad++;
        }
        if (ringT && fresh.length) {
          c.teleChecked++;
          const ax = fresh.filter(h => h.kind === 'axe');
          if (ax.length !== 8 || ax.some(h => Math.hypot(h.x - ringT.x, h.y - ringT.y) > 14)) c.teleBad++;
          const a0 = Math.atan2(ax[0].vy, ax[0].vx), ang = (ringT.aim - Math.PI / 4);
          if (Math.abs(Math.atan2(Math.sin(a0 - ang), Math.cos(a0 - ang))) > 0.02) c.teleBad++;
        }
        for (const l of c.lobs) if (l.h.broke && l.land === undefined) {
          /* the tell's dotted arc and X: integrate it exactly as the telegraph does */
          const hd = (1 / 60) * rate();
          let sx = l.x0, sy = l.y0, vy = l.vy;
          for (let k = 1; k <= 600 && sy < 292; k++) { sx += l.vx * hd; sy += vy * hd; vy += 280 * hd; }
          l.land = Math.abs(sx - l.h.x);
          if (l.land > 9) c.teleBad++;
        }
        for (const t of bv.attacks) {
          if (t.releaseAt !== undefined && t.tellAt !== undefined && !c.firstSpawn[t.id]) {
            c.firstSpawn[t.id] = 1; c.tell.push(t.releaseAt - t.tellAt); c.rels.push(t.releaseAt);
            if (t.kind === 'hook' || t.kind === 'dash') c.spans.push(t.endsAt - t.releaseAt);
            if (t.releaseAt - t.tellAt < { coin: 0.35, bottle: 0.35, ring: 0.35, wall: 0.35, hook: 0.55, dash: 0.6 }[t.kind] - 1e-6) c.floorBad++;
          }
        }
        if (S.hazards.length && !c.hspeed.length) {
          const h = S.hazards[0];
          c.hspeed.push(Math.hypot(h.vx, h.vy) * rate());
        }
      }
    }
    if (S.mode === 'chart' && c.seenDodge) {
      c.exited = true;
      const bad = [];
      if (S.hazards.length) bad.push('hazards');
      if ((S.telegraphs || []).length) bad.push('telegraphs');
      if (R.soul()) bad.push('soul');
      if (R.pendingWave()) bad.push('pendingWave');
      if (S.breakView && S.breakView.phase === 'dodge') bad.push('breakView');
      if (S.wind) bad.push('wind');
      c.clean = bad;
    }
    if (S.mode === 'break' && S.brk === 'out' && c.obj && !c.obj.done) c.outUnmet++;
    if (c.brk.includes('out') && S.brk === 'out' && bv && bv.objective && !bv.objective.done) c.outUnmet++;
  }
  H.result = function () {
    const c = H.c, ob = c.obj || {};
    return {
      recipe: c.recipe, tier: c.tier, policy: c.policy, sg: c.sg, need: ob.need, got: ob.got, done: ob.done, forced: ob.forced, loops: ob.loops,
      frames: c.f, brk: c.brk, dspBad: c.dspBad, nan: c.nan, clean: c.clean, outUnmet: c.outUnmet, cutAcross: c.cutAcross,
      spawned: c.spawned, spawnInside: c.spawnInside, teleChecked: c.teleChecked, teleBad: c.teleBad, glitch: [...c.glitch],
      tell: c.tell.length ? Math.min(...c.tell) : null, hspeed: c.hspeed[0] || 0, exited: c.exited, floorBad: c.floorBad, handBad: c.handBad,
      span: c.spans.length ? Math.min(...c.spans) : null,
      gap: c.auth && c.auth.length > 1 ? Math.min(...c.auth.slice(1).map((r, i) => r - c.auth[i])) : null
    };
  };
}

const srv = await startServer(ROOT);
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox']
});
const errs = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(String(e.message || e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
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
  await page.evaluate(() => {
    if (NEU.motion && NEU.motion.once) { NEU.motion.once('flash'); NEU.motion.once('device'); }
    if (NEU.juice && NEU.juice.setNoHitstop) NEU.juice.setNoHitstop(true);
    if (NEU.perf) NEU.perf.paced = () => true;
  });
  await page.evaluate(installHarness);
  fs.mkdirSync(SHOTS, { recursive: true });

  const rows = [];
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const MAXL = await page.evaluate(() => 6);
  console.log('\n1. objectives: every recipe x tier x policy');
  for (const recipe of Object.keys(BOXES)) {
    const [sg, bx] = BOXES[recipe];
    for (const tier of TIERS) for (const policy of ['skilled', 'idle']) {
      if (only && !only.includes(recipe)) continue;
      const e0 = errs.length;
      const res = await page.evaluate(([o]) => { __H.setup(o); __H.step(9000); return __H.result(); }, [{ recipe, sg, bx, tier, policy }]);
      const botTier = tier === 'bot';
      const name = `${recipe}/${tier}/${policy}`;
      const done = res.done === true;
      const passRow = done && res.exited && res.dspBad === 0 && res.nan === 0 && res.clean && res.clean.length === 0 && res.outUnmet === 0 &&
        res.spawnInside === 0 && res.teleBad === 0 && res.cutAcross === 0 && res.floorBad === 0 && res.handBad === 0 && errs.length === e0 && res.glitch.length === 0 &&
        (policy === 'skilled' ? res.forced === false : botTier ? res.forced === false : (res.forced === true ? res.loops === MAXL : res.forced === false));
      rows.push({ recipe, song: sg, tier, policy, need: res.need, got: res.got, loops: res.loops, forced: res.forced, exitClean: !!(res.clean && res.clean.length === 0),
        consoleErrors: errs.length - e0, glitches: JSON.stringify({ floor: res.floorBad, hand: res.handBad, dspBad: res.dspBad, nan: res.nan, outUnmet: res.outUnmet, cut: res.cutAcross, inside: res.spawnInside, tele: res.teleBad + '/' + res.teleChecked, g: res.glitch, clean: res.clean }), pass: !!passRow, res });
      ok(`${name}: need ${res.need} got ${res.got} loops ${res.loops} forced ${res.forced} (${res.frames}f)`, passRow, res);
    }
  }
  /* 2. tiers scale: finalbreath tells shorter, hazards / tip / dash faster, attacks closer than Bot (skilled rows, same box) */
  console.log('\n2. tier scaling');
  for (const recipe of Object.keys(BOXES)) {
    const b = rows.find(r => r.recipe === recipe && r.tier === 'bot' && r.policy === 'skilled').res;
    const f = rows.find(r => r.recipe === recipe && r.tier === 'finalbreath' && r.policy === 'skilled').res;
    const thrown = ['coin', 'bottle', 'ring', 'wall'].includes(recipe);
    ok(`${recipe}: finalbreath tell ${f.tell && f.tell.toFixed(2)} < bot ${b.tell && b.tell.toFixed(2)}`, f.tell < b.tell - 1e-6, [b.tell, f.tell]);
    ok(`${recipe}: finalbreath ${thrown ? 'hazards' : 'tip/dash'} faster`, thrown ? f.hspeed > b.hspeed * 1.5 : f.span < b.span - 1e-6, [b.hspeed, f.hspeed, b.span, f.span]);
    ok(`${recipe}: finalbreath attacks closer together`, f.gap < b.gap - 1e-6, [b.gap, f.gap]);
  }

  /* 3. hitboxes against the baked art: the drawn sprite is the hit disc, to the texel */
  console.log('\n3. hitbox vs art');
  const art = await page.evaluate(() => {
    const R = NEU.rhythm, g = R.geom(), A = R.art(), HRv = { coin: 12, axe: 12, bottle: 10, wisp: 9 }, out = {};
    for (const [k, spr] of [['coin', A.coin], ['bottle', A.bottle], ['wisp', A.wisp]]) out[k] = [spr.width * g.C, 2 * HRv[k] * g.boxScale, g.C];
    out.axe = [(A.axe[0].width - 5) * g.C, 2 * HRv.axe * g.boxScale, g.C];   /* blade reach: the sprite carries a 4-texel rotation pad */
    return out;
  });
  for (const k of Object.keys(art)) ok(`${k}: sprite ${art[k][0]}px vs hit disc ${art[k][1].toFixed(1)}px`, Math.abs(art[k][0] - art[k][1]) <= 3 * art[k][2] + 1, art[k]);

  /* 4. exits: lose mid-box, retry, a pause inside a loop, the next box starts fresh */
  console.log('\n4. cleanup and transport');
  {
    const e0 = errs.length;
    const r = await page.evaluate(() => {
      const R = NEU.rhythm, S = R.state, H = __H, out = {};
      const clean = () => ({ hz: S.hazards.length, tele: S.telegraphs.length, soul: !!R.soul(), pw: !!R.pendingWave(), bv: S.breakView && S.breakView.phase, wind: S.wind, running: R.running });
      /* lose() mid-box */
      H.setup({ recipe: 'coin', sg: 0, bx: 0, tier: 'medium', policy: 'idle', pin: false });
      out.reached = H.until(() => S.brk === 'dodge' && S.hazards.length > 0);
      out.during = { hz: S.hazards.length, tele: S.telegraphs.length, soul: !!R.soul() };
      S.stylePct = 0; H.step(2);
      out.lose = clean();
      /* retry: a fresh attempt gets a fresh box */
      H.setup({ recipe: 'coin', sg: 0, bx: 0, tier: 'medium', policy: 'idle', pin: true });
      H.until(() => S.brk === 'dodge' && R.soul() && R.soul().atk && R.soul().atk.thr.some(t => t.st === 2));
      const first = R.soul().atk;
      R.startSong(0, false);
      out.retry = clean();
      H.setup({ recipe: 'coin', sg: 0, bx: 0, tier: 'medium', policy: 'idle', pin: true });
      H.until(() => S.brk === 'dodge' && R.soul());
      const fresh = R.soul().atk;
      out.fresh = { same: fresh === first, got: fresh.obj.got, loops: fresh.loops, off: fresh.loopOff, hits: fresh.hits, thr: fresh.thr.filter(t => t.st).length };
      /* pause just before the loop seam: no seek while held, then the loop happens on resume */
      H.until(() => R.songPos() >= fresh.b0 + 13.8 * fresh.beat);
      const sp0 = R.songPos(), loops0 = fresh.loops, off0 = fresh.loopOff;
      window.dispatchEvent(new CustomEvent('neu:settings', { detail: { open: true } }));   /* a held transport, as the settings panel does */
      H.step(90);
      out.hold = { moved: Math.abs(R.songPos() - sp0), loops: fresh.loops - loops0, off: fresh.loopOff - off0, brk: S.brk };
      window.dispatchEvent(new CustomEvent('neu:settings', { detail: { open: false } }));
      H.until(() => fresh.loops > 0, 200);
      const sp1 = R.songPos();
      out.resume = { loops: fresh.loops, backBeats: (fresh.b0 + 14 * fresh.beat - sp1) / fresh.beat, brk: S.brk, dsp: S.breakView.dsp - fresh.b0 };
      return out;
    });
    ok('lose() mid-box: box was live with hazards', r.reached && r.during.hz > 0 && r.during.soul, r.during);
    ok('lose() mid-box: hazards, telegraphs, soul, pending wave, break view all cleared', r.lose.hz === 0 && r.lose.tele === 0 && !r.lose.soul && !r.lose.pw && !r.lose.bv && !r.lose.wind && !r.lose.running, r.lose);
    ok('retry mid-box: nothing carried over', r.retry.hz === 0 && r.retry.tele === 0 && !r.retry.soul && !r.retry.pw && !r.retry.bv, r.retry);
    ok('retry: the new box starts with a fresh attack set and zero counts', !r.fresh.same && r.fresh.got === 0 && r.fresh.loops === 0 && r.fresh.off === 0 && r.fresh.hits === 0, r.fresh);
    ok('held transport at the seam: the song neither moves nor loops', r.hold.moved < 1e-6 && r.hold.loops === 0 && r.hold.off === 0 && r.hold.brk === 'dodge', r.hold);
    ok('released: it loops 8 beats back and stays a dodge', r.resume.loops === 1 && r.resume.brk === 'dodge' && r.resume.backBeats > 7 && r.resume.backBeats < 8.3, r.resume);
    ok('no console errors in lose / retry / pause', errs.length === e0, errs.slice(e0));
  }
  {
    /* the next box inherits nothing: bot clears the coin box, plays the chart on, and the corner box opens clean */
    const r = await page.evaluate(() => {
      const R = NEU.rhythm, S = R.state, H = __H, out = {};
      H.setup({ recipe: 'coin', sg: 0, bx: 0, tier: 'bot', policy: 'idle', pin: true });
      H.step(9000);
      out.first = H.result();
      const c = H.c; c.exited = false;
      let n = 0, sawIn = false;
      while (n++ < 4000 && !(S.brk === 'dodge' && S.brkI === 1)) {
        window.__clk += 1 / 30; S.stylePct = 250; NEU.kernel.scenes.rhythm.tick(1 / 30);
        if (S.brk === 'in' && S.brkI === 1 && !sawIn) { sawIn = true; out.inClean = { hz: S.hazards.length, tele: S.telegraphs.length, atk: !!(R.soul() && R.soul().atk) }; }
      }
      const a = R.soul() && R.soul().atk;
      out.next = a ? { recipe: a.recipe, loops: a.loops, off: a.loopOff, got: a.obj.got, need: a.obj.need, hits: a.hits, box: a.box } : null;
      return out;
    });
    ok('first box cleared on its own bar line', r.first.done && !r.first.forced && r.first.clean && r.first.clean.length === 0, r.first);
    ok('next box: opens as its own recipe with zero loops, counts and offset', r.next && r.next.recipe === 'corner' && r.next.box === 1 && r.next.loops === 0 && r.next.off === 0 && r.next.got === 0 && r.next.hits === 0, r.next);
    ok('next box: its tray opens empty', r.inClean && r.inClean.hz === 0 && r.inClean.tele === 0 && !r.inClean.atk, r.inClean);
  }

  console.log('\nrows ' + rows.length + ', elapsed ' + ((Date.now() - T0) / 1000).toFixed(1) + 's');
  fs.writeFileSync(path.join(SHOTS, 'rows.json'), JSON.stringify(rows.map(r => ({ ...r, res: undefined }))));
} finally {
  await browser.close();
  await srv.close();
}
ok('zero console/page errors', errs.length === 0, errs.slice(0, 5));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
