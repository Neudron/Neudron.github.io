/* boss-polt.js — what is through the crack.
   ───────────────────────────────────────────────────────────────────
   Three phases, four grappling hooks, and a clone. Taken from the
   Calamity behaviour, not invented.

   WHY IT LOOKS 3D BUT PLAYS FLAT:
   The body, the hooks and the chains are drawn with perspective and
   depth-sorted, so it reads as a thing in a room. The MOVEMENT stays
   on a plane and the camera never rotates. A free 3D camera makes a
   bullet pattern unreadable — the same reason the survival room is
   full-screen instead of in the panel — and a boss you cannot read is
   not hard, it is arbitrary.

   The projectiles are billboarded flat sprites at integer positions so
   they stay pixel-crisp, which is the whole visual language of the
   site. A soft anti-aliased 3D particle here would look like it came
   from a different website.

   PHASES (from the wiki):
     P1 — alternates slow+6 shots / fast+6 blasts; glows red, lines up
          diagonally, charges once.            → 65%
     P2 — hooks DETACH and fire independently through walls; faster;
          spreads of 7 potent shots; charges twice.   → 35%
     P3 — summons a clone; hooks re-chain and slow; spread of 8 every
          7s (10 if the clone is dead); clone mirrors and charges in
          tandem up to 3x, or 4x and faster if it is dead.           */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  /* the one tier surface (core/boss.js); identity values for a lone-file harness */
  var ident = function (n) { return n; };
  var B = NEU.boss || { open: ident, close: ident, hit: ident, iframes: ident, hp: ident, playerHp: ident,
    healCd: ident, heals: function () { return true; }, mul: function () { return 1; } };

  var wrap = document.getElementById('polt');
  if (!wrap) { NEU.polt = { open: function () {} }; return; }
  var cv: any = document.getElementById('poltCanvas');
  var ctx = cv && cv.getContext ? cv.getContext('2d') : null;
  if (!ctx) { NEU.polt = { open: function () {} }; return; }
  var msg = document.getElementById('poltMsg');

  var dm = NEU.danmaku || {};
  function dbgLog(kind, msg) { if (NEU.debugger && NEU.debugger.log) NEU.debugger.log(kind, msg); }
  function dbgTr(msg) { if (NEU.debugger && NEU.debugger.transition) NEU.debugger.transition(msg); }
  /* ART-BIBLE §7 colour roles (fallback values match core/juice.ts ROLE).
     Keep COL.soul (#E23B55) intact for Undertale red-soul lore. */
  function roleOf(k) { var r = NEU.juice && NEU.juice.role; return r && r[k]; }
  function fightRamp() {
    var r = NEU.engineLook && NEU.engineLook.ramp && NEU.engineLook.ramp('fight');
    return (r && r.length >= 6) ? r : ['#09090E', '#171727', '#242642', '#313F5B', '#435E70', '#567D84'];
  }
  function hazardCol() { var h = roleOf('hazard'); return (h && h.core) || '#FF7A2E'; }
  function hazardBlinkOn() { return REDUCE_MOTION || (((t * 4) | 0) & 1) === 0; }
  function playerAccent(prop, fb) { var p = roleOf('player'); return (p && p[prop]) || fb; }
  var COL = { bone: '#EDE7DE', soul: '#E23B55', dim: '#8A8598',
              ecto: '#7FE3C4', ectoHi: '#C4FFF0', red: '#E04A6B', void_: '#04060A' };

  /* VIP-04: one full look per phase (index = phase). Every saturated pixel
     the phase changes reads from here, not from a draw-time ad-hoc hex. */
  var PHASE_LOOK = [null,
    { field: '#070A14', rim: COL.bone, fog: '#0E1A3C', hudFrame: COL.bone, vignette: '#8AB4FF' },
    { field: '#061418', rim: COL.ecto, fog: '#158039', hudFrame: COL.ecto, vignette: '#7FE3C4' },
    { field: '#14070E', rim: COL.red, fog: '#5A0A1E', hudFrame: COL.red, vignette: '#E04A6B' }];
  /* the boss bar name is part of the phase presentation, not a static label */
  var BOSS_NAMES = ['', 'POLTERGHAST', 'NECROGHAST', 'NECROPLASM'];
  var SIG_FRAMES = 360;                   /* 6 s signature, expressed in frames */
  /* One authority for the phase gates: the damage check and the HUD ticks
     both read this table, so the bar can never disagree with the fight. */
  var PHASE_GATES = [1, 0.65, 0.35];
  var VULN_COL = '#FFC46A';            /* same gold as her VULNERABLE banner */
  /* VIP-01: the shared motion store is authority at runtime, so flipping
     the in-game switch (or the OS setting) mid-fight takes effect on the
     very next frame. The device query is only the last fallback. */
  function liveReduced() {
    if (NEU.juice && typeof NEU.juice.reduced === 'boolean') return NEU.juice.reduced;
    if (NEU.motion && NEU.motion.reduced) return !!NEU.motion.reduced();
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  var REDUCE_MOTION = liveReduced();
  /* WK2: every Polt hit's shake rides the 8-frame budget in polt-fx; undefined = the tier's own. */
  function cap(tier) { return NEU.poltFx ? NEU.poltFx.shake(tier) : undefined; }
  /* PLAN 9.5: the boss reads at 2x so his legs and hooks are legible. */
  var BOSS_SCALE = 2;
  /* VIP-03: every new VFX colour comes from the fight palette in polt-fx. */
  var PAL = (NEU.poltFx && NEU.poltFx.PAL) || null;
  /* VIP-05 safety properties: one hard live-shot ceiling and a lifetime. */
  var MAX_BULLETS = 220, BULLET_LIFE = 6;

  var PLAYER_R = (dm.soul && dm.soul.R) || 3.2, IFRAMES = dm.IFRAMES || 1.1, MAXHP = 6;
  /* the shared fight feel: dash, adrenaline, rage, numbers, the HUD */
  var F = dm.fight(0, 0);

  var running = false, last = 0, t = 0, dying = 0;
  /* C5 death beat + P0-3 fail offer (session-scoped, mirrors Scal) */
  var deathSeen = false, deathFirst = false, deathBufRetry = false;
  function chip(k) { return dm.keyChip ? dm.keyChip(k) : '[' + String(k || 'z').toLowerCase() + ']'; }
  function failOffer() { return deathFirst && B.tier && B.tier !== 'bot' ? '<br>slower? ' + chip('z') + ' Bot &middot; Easy' : ''; }
  var paused = false;   /* Esc pause (the shared overlay panel): stepFn holds still */
  var practice = false; /* P1-8 hub rematch: a practice win stamps nothing */
  var AX = 0, AY = 0, AW = 0, AH = 0;
  var px = 0, py = 0, keys: any = {}, hp = MAXHP, inv = 0;
  var bullets = [], hooks = [], legs = [];
  var autoN = 0, assistSet = { left: false, right: false, up: false, down: false };
  /* Assistant-owned directions last one frame only. Dropping them before the
     guard keeps the guard reading real player keys, so the planner re-fires. */
  function dropAssistKeys() {
    if (assistSet.left) keys.left = false;
    if (assistSet.right) keys.right = false;
    if (assistSet.up) keys.up = false;
    if (assistSet.down) keys.down = false;
    assistSet.left = assistSet.right = assistSet.up = assistSet.down = false;
  }
  /* VIP-02: polt-fx owns the warning list; the local array is the same
     object, so the existing `state.warns` surface keeps working. The
     fallback keeps the fight whole in harnesses that load its files by
     hand instead of through index.html. */
  var attackWarns = (NEU.poltFx && NEU.poltFx.warns) || [];
  var attackFrameAcc = 0, kit = null, bossTarget: any = { kind: 'boss' }, cloneTarget: any = { kind: 'clone' }, phase = 1, bossHP = 900, bossMax = 900;
  var phaseWanted = 0, lastAttack = null;   /* phase gate waits for the outgoing volley */
  var bx = 0, by = 0, bz = 0, charging = 0, glow = 0, nextCharge = 0;
  var TELE = 24 / 60;                    /* hook telegraph: 24 frames before a hook can hit */
  /* game-clock state: every timer here is advanced by the update loop, so a
     pause or a death holds it and open()/close() wipe it */
  var warnAt = 0, chargePath = null, vuln = 0, sig = 0, sigDone = false, sigRing = 0, sigSpin = 0;
  var phaseFlash = 0, phaseFlashes = 0, flashedPhase = 0;
  /* VIP-04: the ordered phase transition. seq is non-null from the gate until
     the playable beat at f90; dim is the blackout alpha, lifting by f90. */
  var seq = null, dim = 0;
  var cine = true;                          /* QA/capture can force the hard cut; open() leaves it set */
  /* VIP-05: boss movement driven by named attacks through the adapter.
     moveIntent is consumed in update; bossHidden hides only the body sprite. */
  var moveIntent = null, bossHidden = false;
  var clone = null, mode = 'fight';
  var RELEASE_F = 210, release = 0;    /* P-WO-P5-3: soul-release frames after a win */
  var line = '', lineT = 0;

  function say(s) {
    line = s; lineT = performance.now();
    var status = document.getElementById('poltTell');
    if (status) status.textContent = s || '';
  }

  var kitBox = { AX: 0, AY: 0, AW: 800, AH: 600 };
  function layout() {
    var dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = (innerWidth * dpr) | 0; cv.height = (innerHeight * dpr) | 0;
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    /* OP-D02: 760x500 at <=800px tall, up to 1.4x on 1080p so the arena fills the screen */
    var ar = dm.arenaFor ? dm.arenaFor(innerWidth, innerHeight) : null;
    if (ar) {
      AW = ar.AW; AH = ar.AH; AX = ar.AX; AY = ar.AY;
    } else {
      AW = Math.min(760, innerWidth - 60);
      AH = Math.min(500, innerHeight - 180);
      AX = ((innerWidth - AW) / 2) | 0;
      AY = ((innerHeight - AH) / 2 + 20) | 0;
    }
    /* the kit HUD (tab 18 + box 48, 24 under the arena) must clear the
       floating TP strip (#tphud: bottom 24px + 80px tall, plus an 8px gap)
       Only when the strip is actually shown: jsdom boots without tphud.js
       and must keep the original arena geometry. */
    var strip: any = document.getElementById('tphud');
    if (strip && !strip.__vjWatch && typeof MutationObserver !== 'undefined') {
      strip.__vjWatch = true;
      new MutationObserver(function () { if (!wrap.hidden && !strip.hidden) layout(); })
        .observe(strip, { attributes: true, attributeFilter: ['hidden'] });
    }
    var floor = strip && !strip.hidden ? 112 : 44;
    var over = AY + AH + 72 - (innerHeight - floor);
    if (over > 0) AH = Math.max(300, AH - over) | 0;
    arenaCache = {};
    stageCache = {};
    kitBox.AX = AX; kitBox.AY = AY; kitBox.AW = AW; kitBox.AH = AH;   /* the C strip follows resizes */
  }
  addEventListener('resize', function () { if (running) layout(); });

  /* Depth is a scalar, not a matrix. Everything sits on one plane and
     `z` only scales and offsets — enough for parallax and sorting,
     none of the cost or the readability problems of real 3D. */
  function proj(x, y, z) {
    var k = 1 / (1 + z * 0.0016);
    return { x: AX + AW / 2 + (x - AX - AW / 2) * k,
             y: AY + AH / 2 + (y - AY - AH / 2) * k - z * 0.10,
             k: k };
  }

  function shot(x, y, vx, vy, r, c, kind) {
    if (dm.shot) {
      var s = dm.shot(bullets, x, y, vx, vy, r, c, kind, MAX_BULLETS);
      if (s) s.z = 0;
      return;
    }
    if (bullets.length >= MAX_BULLETS) return;
    bullets.push({ x: x, y: y, z: 0, vx: vx, vy: vy, r: r, c: c, k: kind || 0, age: 0 });
  }

  function attachAttacks() {
    if (!NEU.poltAtk) return;
    NEU.poltAtk.attach({
      warn: function (shape) {
        if (NEU.poltFx) {
          NEU.poltFx.warn({ kind: shape.kind || 'line', x: shape.x, y: shape.y, a: shape.a,
            r: shape.r, spread: shape.spread, len: shape.len, count: shape.count,
            lines: shape.lines, phase: phase, compat: true, life: shape.telegraphFrames || 24 });
        } else attackWarns.push({ shape: shape, age: 0, life: (shape.telegraphFrames || 24) / 60 });
      },
      hit: function (shape, name, speed) {
        var i, n = shape.count, a, gapAt = Math.floor(n / 2), col = name === 'DesperationAttack' || phase === 3 ? COL.red : COL.ectoHi;
        for (i = 0; i < n; i++) {
          if (shape.gap && ((i - gapAt + n) % n) < shape.gap) continue;
          if (shape.kind === 'ring') {
            a = shape.a + i * Math.PI * 2 / n;
            shot(shape.x + Math.cos(a) * shape.r, shape.y + Math.sin(a) * shape.r,
              Math.cos(a) * speed, Math.sin(a) * speed, 4, col, 1);
          } else {
            a = shape.a + (shape.kind !== 'fan' || n === 1 ? 0 : (i / (n - 1) - 0.5) * shape.spread);
            shot(shape.x, shape.y, Math.cos(a) * speed, Math.sin(a) * speed, 4, col, 1);
          }
        }
        if (name === 'CloneSplit' && !clone) clone = { x: bx, y: by, t: 2.4 };
      },
      /* VIP-05 movement verbs. moveTo eases the body to a point; charge
         reuses the existing telegraphed dash; hide/show gate the body sprite
         (PhantomOrbit); splitClones spawns the 90 HP clone. All are inert
         outside a running fight and are wiped by open()/close(). */
      moveTo: function (x, y) {
        if (!running) return;
        moveIntent = { x: Math.min(Math.max(x, AX + 20), AX + AW - 20),
                       y: Math.min(Math.max(y, AY + 20), AY + AH - 20) };
      },
      charge: function () {
        if (!running || charging > 0 || warnAt || mode !== 'fight') return;
        stopRise(); riseStop = NEU.sfx && NEU.sfx.rise ? NEU.sfx.rise(900) : null;
        warnAt = t + 0.9; lockCharge();
      },
      hide: function () { if (running) bossHidden = true; },
      show: function () { bossHidden = false; },
      splitClones: function () { if (running && !clone) clone = { x: bx, y: by, t: 2.4 }; }
    });
  }
  function tickAttacks(dt) {
    if (!NEU.poltAtk) {
      /* The attack record owns the signature on the page. Without it the
         local clock still ends the hold, so a kill is never stranded at 1 HP. */
      if (sig > 0) {
        sig -= dt;
        if (sig <= 0) { sig = 0; sigDone = true; say('* it holds on. one more.'); }
      }
      return;
    }
    attackFrameAcc += dt;
    while (attackFrameAcc >= 1 / 60) {
      attackFrameAcc -= 1 / 60;
      /* the attack record owns the signature: it ends once, here */
      if (NEU.poltAtk.step({ x: bx, y: by, tx: px, ty: py, ax: AX, ay: AY, aw: AW, ah: AH }) && sig > 0) {
        sig = 0; sigDone = true; say('* it holds on. one more.');
      }
    }
    /* the outgoing volley ended: hand the held phase to the attack record
       before the next volley's telegraph, never mid-attack */
    if (!sig && phaseWanted && lastAttack && NEU.poltAtk && NEU.poltAtk.current() !== lastAttack) {
      NEU.poltAtk.phase(phaseWanted, true); phaseWanted = 0;
    }
    if (NEU.poltAtk) lastAttack = NEU.poltAtk.current();
    if (NEU.poltFx) {
      NEU.poltFx.step(dt);
    } else {
      for (var i = attackWarns.length - 1; i >= 0; i--) {
        attackWarns[i].age += dt;
        if (attackWarns[i].age >= attackWarns[i].life) attackWarns.splice(i, 1);
      }
    }
  }

  function resetHooks() {
    hooks = [];
    for (var i = 0; i < 4; i++) {
      hooks.push({ a: i * Math.PI / 2, r: 120, x: bx, y: by, t: 0,
                   free: false, warn: false });
    }
  }

  function resetLegs() {
    legs = [];
    for (var i = 0; i < 4; i++) {
      var a = Math.PI * 2 * i / 4 + Math.PI / 4;
      var p = legEdgePoint(a);
      legs.push({ a: a, foot: p, planted: true, step: 0 });
    }
  }

  function legEdgePoint(a) {
    var dx = Math.cos(a), dy = Math.sin(a), cx = AX + AW / 2, cy = AY + AH / 2;
    var tx = Math.abs(dx) < 0.001 ? Infinity : (dx > 0 ? AX + AW - 12 - cx : AX + 12 - cx) / dx;
    var ty = Math.abs(dy) < 0.001 ? Infinity : (dy > 0 ? AY + AH - 12 - cy : AY + 12 - cy) / dy;
    var d = Math.min(Math.abs(tx), Math.abs(ty));
    return { x: cx + dx * d, y: cy + dy * d };
  }

  function solveLeg(leg) {
    /* hip anchored to the ghost body: the sprite is 90x150 at s=1, so the
       mechanical root sits ~40px below centre rather than in empty space */
    var hx = bx + Math.cos(leg.a) * 30, hy = by + 40 + Math.sin(leg.a) * 34;
    var dx = leg.foot.x - hx, dy = leg.foot.y - hy, d = Math.sqrt(dx * dx + dy * dy);
    var l1 = Math.max(70, d * 0.52), l2 = Math.max(70, d * 0.52);
    var reach = Math.max(1, Math.min(l1 + l2 - 1, d));
    var along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
    var side = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    var ux = dx / (d || 1), uy = dy / (d || 1);
    return { hx: hx, hy: hy, kx: hx + ux * along - uy * side,
      ky: hy + uy * along + ux * side, fx: leg.foot.x, fy: leg.foot.y };
  }

  function stepLegs() {
    if (REDUCE_MOTION) return;
    for (var i = 0; i < legs.length; i++) {
      var leg = legs[i], reach = Math.hypot(leg.foot.x - bx, leg.foot.y - by);
      leg.step = Math.max(0, leg.step - 1 / 60);
      if (reach > Math.min(AW, AH) * 0.46 && leg.step <= 0) {
        leg.foot = legEdgePoint(leg.a + Math.atan2(by - (AY + AH / 2), bx - (AX + AW / 2)) * 0.12);
        leg.planted = false; leg.step = 0.22;
      }
      if (leg.step <= 0) leg.planted = true;
    }
  }


  /* P1-11 fixed step: the sim advances in 1/60 steps off an accumulator
     (the kit slow scales the feed, as the old per-frame dt *= kit.slow
     did), so the pattern is identical at any display rate. prevSnap
     holds pre-step positions; draw lerps prev -> current by acc / STEP
     and restores right after, so interpolation never feeds the sim. */
  var STEP = 1 / 60, MAX_STEPS = 8, acc = 0, prevSnap = null;
  function snapList(list) {
    var out = [], i;
    for (i = 0; i < list.length; i++) out.push({ o: list[i], x: list[i].x, y: list[i].y });
    return out;
  }
  function snapAll() {
    return { px: px, py: py, bx: bx, by: by, bullets: snapList(bullets), hooks: snapList(hooks), clone: snapList(clone ? [clone] : []) };
  }
  function frame(dtSec, nowMs) {
    if (kit) dtSec *= kit.slow;                        /* the C strip slows the fight to 0.2x, as Scal's does */
    acc += dtSec;
    if (acc >= STEP - 1e-9) prevSnap = snapAll();
    var n = 0;
    while (acc >= STEP - 1e-9 && n++ < MAX_STEPS && running) { update(STEP); acc -= STEP; }
    if (n >= MAX_STEPS) acc = 0;
    if (acc < 0) acc = 0;
    var alpha = Math.min(1, acc / STEP), i, s, o;
    if (!prevSnap || alpha <= 0) { draw(nowMs); return; }
    var cur = snapAll(), keys = ['bullets', 'hooks', 'clone'];
    px = prevSnap.px + (cur.px - prevSnap.px) * alpha; py = prevSnap.py + (cur.py - prevSnap.py) * alpha;
    bx = prevSnap.bx + (cur.bx - prevSnap.bx) * alpha; by = prevSnap.by + (cur.by - prevSnap.by) * alpha;
    for (i = 0; i < keys.length; i++) {
      var pl = prevSnap[keys[i]];
      for (s = 0; s < pl.length; s++) { o = pl[s].o; o.x = pl[s].x + (o.x - pl[s].x) * alpha; o.y = pl[s].y + (o.y - pl[s].y) * alpha; }
    }
    draw(nowMs);
    px = cur.px; py = cur.py; bx = cur.bx; by = cur.by;
    for (i = 0; i < keys.length; i++) { var cl = cur[keys[i]]; for (s = 0; s < cl.length; s++) { cl[s].o.x = cl[s].x; cl[s].o.y = cl[s].y; } }
  }
  function stepFn(nowMs) {
    if (!running) {
      if (!NEU.kernel && release > 0) requestAnimationFrame(stepFn);
      if (release > 0) releaseStep(nowMs);
      if (dying) deathStep(nowMs);
      return;
    }
    REDUCE_MOTION = liveReduced();          /* VIP-01: read the live store every frame */
    /* legacy loop when the kernel is absent; the kernel tick owns the frame otherwise */
    if (!NEU.kernel) requestAnimationFrame(stepFn);
    if (NEU.perf && !NEU.perf.paced(nowMs)) return;
    /* the pace cap (perf.js): `last` advances on drawn frames only,
       so dt covers the skipped vsyncs */
    var dt = Math.max(0, Math.min(0.25, (nowMs - last) / 1000)); last = nowMs;
    if (paused) { acc = 0; return; }   /* frozen under the pause panel: no update, no dt debt */
    if (NEU.juice && NEU.juice.frozen()) { acc = 0; draw(nowMs); return; }
    frame(dt, nowMs);
  }
  function update(dt) {
    REDUCE_MOTION = liveReduced();          /* VIP-01: read the live store every frame */
    t += dt;
    if (inv > 0) inv -= dt;

    /* Bot tier: drop last frame's assistant-owned keys first so the guard
       reads only the player, then let the planner re-decide every frame. */
    if (B.tier === 'bot') {
      dropAssistKeys();
      if (!keys.left && !keys.right && !keys.up && !keys.down) {
        var as = dm.assist(F, bullets, { AX: AX, AY: AY, AW: AW, AH: AH });
        keys.left = as.left; keys.right = as.right; keys.up = as.up; keys.down = as.down;
        assistSet.left = as.left; assistSet.right = as.right; assistSet.up = as.up; assistSet.down = as.down;
        if (as.dash) dm.key(F, { key: 'x' });
        autoN++;
        if (autoN % 18 === 0) tryHit();
      }
    }

    /* player; rage builds inside ~300px of his 40px strike reach */
    F.x = px; F.y = py;
    dm.move(F, keys, dt, { AX: AX, AY: AY, AW: AW, AH: AH });
    px = F.x; py = F.y;
    dm.tick(F, dt, 1 - Math.min(1, Math.max(0, Math.hypot(px - bx, py - by) - 40) / 260));
    if (kit) { kit.hp = hp; kit.tick(dt); }
    tickAttacks(dt);
    stepTransition(dt);

    /* him — Plantera-like chase, faster each phase */
    var chase = [0, 1.0, 1.7, 2.6][phase];
    if (charging > 0) {
      charging -= dt;
      bx += cvx * dt; by += cvy * dt;
      if (!REDUCE_MOTION && NEU.poltFx) NEU.poltFx.ghost(bx, by);
      if (charging <= 0) { vuln = 1; chargePath = null; }   /* the punish window opens */
    } else {
      if (!warnAt) {                     /* a warning holds still: the drawn path is the real one */
        bx += (px - bx) * Math.min(1, dt * chase * 0.9);
        by += (py - by) * Math.min(1, dt * chase * 0.9);
      }
      bz = Math.sin(t * 0.8) * 60;
    }
    bx = Math.min(Math.max(bx, AX + 20), AX + AW - 20);
    by = Math.min(Math.max(by, AY + 20), AY + AH - 20);
    if (moveIntent && charging <= 0) {
      bx += (moveIntent.x - bx) * Math.min(1, dt * 2);
      by += (moveIntent.y - by) * Math.min(1, dt * 2);
      if (Math.abs(bx - moveIntent.x) + Math.abs(by - moveIntent.y) < 4) moveIntent = null;
    }
    stepLegs();

    /* hooks. attached in P1 and P3, free and shooting in P2 */
    for (var i = 0; i < hooks.length; i++) {
      var hk = hooks[i];
      hk.a += dt * (hk.free ? 0.5 : 1.1);
      var tgt = hk.free
        ? { x: AX + AW / 2 + Math.cos(hk.a) * (AW * 0.36),
            y: AY + AH / 2 + Math.sin(hk.a) * (AH * 0.36) }
        : { x: bx + Math.cos(hk.a) * hk.r, y: by + Math.sin(hk.a) * hk.r };
      hk.x += (tgt.x - hk.x) * Math.min(1, dt * 3);
      hk.y += (tgt.y - hk.y) * Math.min(1, dt * 3);
      hk.warn = false;
      if (hk.free) {
        hk.t -= dt;
        hk.warn = hk.t > 0 && hk.t <= TELE;   /* the aim shows for 24 frames before it fires */
        if (hk.t <= 0) {
          hk.t = 1.5;
          var a = Math.atan2(py - hk.y, px - hk.x);
          shot(hk.x, hk.y, Math.cos(a) * 180, Math.sin(a) * 180, 4, COL.ecto, 0);
        }
      }
    }

    /* the clone mirrors him across the arena centre */
    if (clone) {
      clone.x = AX + AW - (bx - AX);
      clone.y = AY + AH - (by - AY);
      clone.t -= dt;
      if (clone.t <= 0) {
        clone.t = 2.4;
        var ca = Math.atan2(py - clone.y, px - clone.x);
        for (var q = -1; q <= 1; q++)
          shot(clone.x, clone.y, Math.cos(ca + q * 0.18) * 200,
               Math.sin(ca + q * 0.18) * 200, 4, COL.red, 0);
      }
    }

    nextCharge -= dt;
    if (!seq && nextCharge <= 0 && charging <= 0) {
      glow = 0.9;
      if (t < 6) say('* red means it is about to move.');   /* the first charge explains itself */
      nextCharge = [0, 5.5, 4.2, 3.4][phase];
      /* the telegraph has a sound as well as a glow: a tone that climbs
         for the 900 ms it takes to fire. The charge stops it (doCharge),
         and so does leaving the fight (close), so it outlives neither. */
      stopRise();
      riseStop = NEU.sfx && NEU.sfx.rise ? NEU.sfx.rise(900) : null;
      warnAt = t + 0.9;                   /* game clock: a pause or a death holds it */
      lockCharge();
    }
    if (warnAt && t >= warnAt) { warnAt = 0; doCharge(); }
    if (glow > 0) glow -= dt;
    if (vuln > 0) vuln -= dt;
    if (phaseFlash > 0) phaseFlash = Math.max(0, phaseFlash - dt);
    moveBullets(dt * dm.slow(F));
  }

  /* The telegraph's rising tone (sans.js sfx.rise). It is held here so
     the charge that fires it can stop it, and so can close(). stop() is
     safe to call twice, so a stale handle costs nothing. */
  var riseStop = null;
  function stopRise() {
    if (riseStop) { riseStop(); riseStop = null; }
  }
  var cvx = 0, cvy = 0;
  /* the direction is read at WARN time and drawn as chargePath, so the
     telegraph is the real path. The boss holds still while it warns. */
  function lockCharge() {
    var a = Math.atan2(py - by, px - bx), ca = Math.cos(a), sa = Math.sin(a);
    cvx = ca * 520; cvy = sa * 520;
    chargePath = { x0: bx, y0: by, x1: bx + ca * 260, y1: by + sa * 260, t: warnAt };
  }
  function doCharge() {
    stopRise();                          /* the charge fires: the telegraph's tone ends with it */
    if (!running) return;
    charging = 0.5;
    glow = 0;
  }

  /* the signature at 1 HP: the kill is held until this has been survived */
  function startSig() {
    dbgTr('polt signature desperation phase=' + phase + ' frames=' + SIG_FRAMES);
    sig = SIG_FRAMES / 60; sigRing = 0; sigSpin = 0;   /* VIP-04: 360f */
    if (NEU.poltAtk) NEU.poltAtk.signature();
    say('* it makes one last thing of itself.');
  }

  /* swept test: a fast shot cannot step over the soul between two frames */
  function segHit(ox, oy, x, y, rr) {
    var sx = x - ox, sy = y - oy, l2 = sx * sx + sy * sy;
    var u = l2 ? ((px - ox) * sx + (py - oy) * sy) / l2 : 0;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    var dx = ox + sx * u - px, dy = oy + sy * u - py;
    return dx * dx + dy * dy < rr * rr;
  }
  function moveBullets(dt) {
    var keep = [];
    for (var i = 0; i < bullets.length; i++) {
      var b = bullets[i];
      b.age += dt;
      if (b.age > BULLET_LIFE) continue;    /* no lingering shot outlives its read */
      /* Expert-mode behaviour: shots turn back toward you once, after
         travelling a way. It is the difference between a spread you
         sidestep and a spread you have to keep watching. */
      if (b.k === 1 && b.age > 0.9 && !b.turned) {
        b.turned = true;
        var a = Math.atan2(py - b.y, px - b.x), s = Math.hypot(b.vx, b.vy);
        b.vx = Math.cos(a) * s; b.vy = Math.sin(a) * s;
      }
      var ox = b.x, oy = b.y;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < AX - 50 || b.x > AX + AW + 50 || b.y < AY - 50 || b.y > AY + AH + 50) continue;
      keep.push(b);
      if (kit) kit.graze(b);                          /* near misses fill TP, so the C strip has something to spend */
      if (segHit(ox, oy, b.x, b.y, (dm.hitR ? dm.hitR(b) : b.r) + PLAYER_R) && hurt(b.vx, b.vy)) return;
    }
    bullets = keep;
    /* contact damage while charging */
    if (charging > 0 && Math.hypot(px - bx, py - by) < 26) hurt(cvx, cvy);
  }

  /* One damage path; a dash or the i-frames pass through. True = dead. */
  function immune() { return inv > 0 || F.dashI > 0 || (NEU.cheat && NEU.cheat.god); }
  function hurtRaw(dx, dy, n) {
    if (immune()) return false;   /* dev `god` (dev.js) */
    hp -= n || 1; inv = IFRAMES;
    dm.hurt(F, px, py - 12);
    if (NEU.sfx && NEU.sfx.locked) NEU.sfx.locked();
    if (NEU.juice) { NEU.juice.hit('medium', { dx: dx, dy: dy, shake: cap('medium'), zone: 'fight' }); NEU.juice.burst(px, py, 10, COL.soul); }
    if (hp <= 0) { startDeath(); return true; }
    return false;
  }
  /* the kit's adapter lands the damage; it reads the knockback and the dead flag from here */
  var hitDx = 0, hitDy = 0, hitDead = false;
  function hurt(dx, dy) {
    if (immune()) return false;                                /* a shield is not spent on a hit that cannot land */
    hitDx = dx; hitDy = dy; hitDead = false;
    if (kit) { if (kit.hit(1)) { inv = IFRAMES; return false; } return hitDead; }   /* one pop, then real i-frames */
    return hurtRaw(dx, dy, 1);
  }

  function bossHurtable() { return running && sig <= 0; }
  /* VIP-01: the plate reads the SAME gate tryHit uses. It can no longer
     say INVULNERABLE while a strike would still land, or stay silent
     through the punish window. */
  function plateLabel() { return !bossHurtable() ? 'INVULNERABLE' : (vuln > 0 ? 'VULNERABLE' : null); }
  var STRIKE_CD = 0.18, lastHit = -1;   /* game seconds between strikes */
  function tryHit(target?, amount?) {
    if (!running || t - lastHit < STRIKE_CD) return;
    lastHit = t;
    /* The clone check has to come before the boss-range guard: the
       clone mirrors the boss across the arena, so when you are close
       enough to hit it the boss is on the far side — a range guard
       against the boss would make the copy indestructible. */
    if (clone && Math.hypot(px - clone.x, py - clone.y) < 30) {
      clone = null;
      say("* the copy comes apart. the original notices.");
      return;
    }
    if (target && target.kind === 'clone' && clone) {
      clone = null;
      say("* the copy comes apart. the original notices.");
      return;
    }
    if (!bossHurtable()) { say('* not yet.'); return; }
    if (target ? target.kind !== 'boss' : Math.hypot(px - bx, py - by) > 40) return;
    /* Six blade damage is normalized to one boss point: 900 HP at the
       kit's 0.3 s cadence is 270 s of clean hits; movement and dodging put
       real runs near the requested 4–6 minute window. */
    var dmg = dm.mul(F) * (amount || 1) * (vuln > 0 ? 2 : 1) * B.hit(1) * ((NEU.cheat && NEU.cheat.dmgMul) || 1);
    bossHP -= dmg;
    dm.bossHit(F, bx, by, dmg);
    if (NEU.sfx && NEU.sfx.hit) NEU.sfx.hit();
    if (NEU.juice) { NEU.juice.hit('small', { dx: bx - px, dy: by - py, shake: cap('small'), zone: 'fight' }); NEU.juice.burst(bx, by, 7, COL.ectoHi); }
    if (bossHP <= 0 && sigDone) { win(); return; }
    /* the killing blow leaves him at 1 HP; the kill lands after the signature */
    var killing = bossHP <= 0;
    if (killing) bossHP = 1;
    var pct = bossHP / bossMax;
    /* one gate authority: the transition owns the lock, not this hit */
    if (!killing && !seq && pct <= PHASE_GATES[2] && phase < 3)
      beginTransition(3, "* it makes another one of itself.");
    else if (!killing && !seq && pct <= PHASE_GATES[1] && phase < 2)
      beginTransition(2, "* the hooks let go.");
    if (killing) startSig();
  }

  function ensureTvCss() {
    if (document.getElementById('tvRestoredCss')) return;
    var s = document.createElement('style');
    s.id = 'tvRestoredCss';
    s.textContent = [
      '#tvRestored{position:fixed;top:0;left:0;right:0;bottom:0;z-index:95;display:flex;',
      'align-items:center;justify-content:center;background:#000;overflow:hidden;}',
      '#tvRestored .tvRestored__title{position:relative;z-index:2;color:#fff;letter-spacing:2px;',
      'font-family:"Pixelify Sans";font-size:96px;}',
      '#tvRestored .tvRestored__sheen{position:absolute;top:0;bottom:0;width:96px;left:-96px;',
      'background:linear-gradient(90deg,rgba(0,0,0,0),#F4F6FA,rgba(0,0,0,0));',
      'animation:tvSheen 2.4s steps(6) 1;}',
      '#tvRestored .tvRestored__sheen.is-still{animation:none;left:30%;opacity:.45;}',
      '#tvRestored .tvRestored__flash{position:absolute;top:0;left:0;right:0;bottom:0;background:#fff;',
      'opacity:0;animation:tvFlash .4s steps(2) 1;}',
      '@keyframes tvSheen{from{left:-96px}to{left:100%}}',
      '@keyframes tvFlash{0%{opacity:.7}100%{opacity:0}}',
      '@media (prefers-reduced-motion: reduce){',
      '#tvRestored .tvRestored__sheen{animation:none;left:30%;opacity:.45}',
      '#tvRestored .tvRestored__flash{animation:none;display:none}}'
    ].join('');
    document.head.appendChild(s);
  }
  /* Full-screen title. One flash (0.4 s, a single iteration — under 3 Hz)
     and one chrome sweep. Z or 2.5 s removes it. Reduced motion keeps a
     still highlight and skips the flash. Sits under the text box (96). */
  function showTvCard() {
    REDUCE_MOTION = liveReduced();
    ensureTvCss();
    var old = document.getElementById('tvRestored');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var card = document.createElement('div');
    card.id = 'tvRestored';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'THE TV IS RESTORED');
    var sheen = document.createElement('div');
    sheen.className = 'tvRestored__sheen' + (REDUCE_MOTION ? ' is-still' : '');
    sheen.setAttribute('aria-hidden', 'true');
    card.appendChild(sheen);
    if (!REDUCE_MOTION && !(NEU.juice && NEU.juice.flashCalm)) {
      var flash = document.createElement('div');
      flash.className = 'tvRestored__flash';
      flash.setAttribute('aria-hidden', 'true');
      card.appendChild(flash);
    }
    var title = document.createElement('div');
    title.className = 'tvRestored__title';
    title.style.fontFamily = '"Pixelify Sans"';
    title.style.fontSize = '96px';
    if (NEU.glyph) NEU.glyph.put(title, 'deck', 'THE TV IS RESTORED');
    else title.textContent = 'THE TV IS RESTORED';
    card.appendChild(title);
    document.body.appendChild(card);
    var removed = false;
    function removeCard() {
      if (removed) return;
      removed = true;
      removeEventListener('keydown', onZ);
      if (card.parentNode) card.parentNode.removeChild(card);
    }
    function onZ(e) {
      if (e.key === 'Enter' || e.key === 'z' || e.key === 'Z') { e.preventDefault(); removeCard(); }
    }
    addEventListener('keydown', onZ);
    /* a boot that loaded the kernel after DOMContentLoaded never started the loop */
    if (NEU.kernel && !NEU.kernel.rafId && NEU.kernel.start) NEU.kernel.start();
    if (NEU.kernel && NEU.kernel.after) NEU.kernel.after(2500, removeCard);
  }

  /* The kill keeps the field for a 210f soul release; the last overlay clear
     waits for it. Both sprites come from polt-fx — no new art, no flash. */
  function releaseStep(nowMs) {
    if (NEU.poltFx) {
      NEU.poltFx.step(1 / 60);
      if (!liveReduced()) NEU.poltFx.ghost(bx, by);
    }
    release--;
    if (!release) {
      line = '';
      if (NEU.poltFx) NEU.poltFx.clear();   /* defer the final overlay clear */
    }
    draw(nowMs);
  }

  /* the one place a kill is recorded: the soul fight and the dungeon fight (dgn-polt.js) both end here, so
     polt_dead and tv_restored keep a single author. Idempotent: every effect is a flag or a one-shot. */
  function finish() {
    dbgLog('polt.win', 'flags=polt_dead,tv_restored');
    if (practice) return;
    if (NEU.save) NEU.save.flag('polt_dead', 1);
    if (NEU.save) NEU.save.flag('tv_restored', 1);
    if (NEU.debugger && NEU.debugger.log) { try { NEU.debugger.log('tv', 'tv_restored=1'); } catch (e) {} }
    else if (NEU.settings && NEU.settings.debug && NEU.settings.debug.log) { try { NEU.settings.debug.log('tv', 'tv_restored=1'); } catch (e) {} }
    if (NEU.save) NEU.save.flush();   /* death save: sync, so a tab closed mid-beat keeps the kill */
    if (NEU.restoreTV) NEU.restoreTV();
    showTvCard();
    if (NEU.quest) NEU.quest.mark('a4_polt');
  }

  function win() {
    if (NEU.rush && NEU.rush.noteWin) NEU.rush.noteWin('polt');
    running = false; mode = 'won'; bullets = []; release = RELEASE_F;
    dbgTr('polt win music=polt:-1');
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('polt', -1);
    if (NEU.juice) { NEU.juice.hit('huge', { colour: '#7FE3C4', zone: 'fight', shake: cap('huge') });
                     NEU.juice.burst(bx, by, 60, COL.ecto, 260); }
    finish();
    draw(performance.now());
    /* the shatter plays AFTER the save, so a tab closed mid-beat keeps
       the kill. Seen once, it is skippable. */
    var seen = !!(NEU.save && NEU.save.flagged && NEU.save.flagged('polt_shatter'));
    if (!practice && NEU.save) NEU.save.flag('polt_shatter', 1);
    function after() {
      if (wrap.hidden) return;
      if (msg) {
        msg.hidden = false;
        msg.innerHTML = '<b>it stops.</b><br>' +
          'it picks you up by a tooth, considers you, and throws you<br>' +
          'back through the hole you came in by.<br><small>esc</small>';
      }
      draw(performance.now());
    }
    if (NEU.juice && NEU.juice.shatter) {
      var dpr = cv.width / innerWidth;
      NEU.juice.shatter({ canvas: cv, x: bx * dpr, y: by * dpr, skippable: seen, onDone: after });
    } else after();
  }

  function startDeath() {
    dbgLog('polt.death', 'beat start first=' + (!deathSeen));
    dbgTr('polt death beat');
    if (NEU.rush && NEU.rush.noteDeath) NEU.rush.noteDeath('polt');
    running = false; dying = performance.now();
    deathFirst = !deathSeen; deathSeen = true; deathBufRetry = false;
    if (dm.resetDeath) dm.resetDeath();
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
  }

  function deathStep(nowMs) {
    if (NEU.perf && !NEU.perf.paced(nowMs)) { requestAnimationFrame(deathStep); return; }
    var ms = nowMs - dying;
    var limit = deathFirst ? 800 : 500;
    var playing = (NEU.gfx ? deathPixi(ms) : true) && ms <= limit;
    if (deathBufRetry && ms >= (deathFirst ? 400 : 0)) playing = false;
    if (!playing) {
      dying = 0;
      if (deathBufRetry) { dbgLog('polt.death', 'beat retry reopen'); deathBufRetry = false; open(); return; }
      dbgLog('polt.death', 'beat prompt');
      if (msg) { msg.hidden = false;
        msg.innerHTML = '<b' + (deathFirst ? ' style="font-size:2em"' : '') + '>it waits.</b><br>press ' + chip('z') + ' to try again &middot; esc to leave' + failOffer(); }
      return;
    }
    if (!NEU.kernel) requestAnimationFrame(deathStep);
  }

  /* ── the real art ───────────────────────────────────────────────
     Three files, identical geometry: body, glowmask, second glowmask.
     Stacked — body normal, glows ADDITIVE — which is how the phase
     changes read without a single new sprite. Missing art draws
     magenta rather than nothing; a silently absent sprite gets
     mistaken for a logic bug and costs an hour. */

  /* ── VIP-04 ordered phase presentation ───────────────────────────
     finish outgoing shots safely -> lock phase -> health/readout alteration
     -> boss body reaction -> arena response -> playable next state. The seq
     clock owns all six beats; reduced motion collapses them to a hard cut. */
  var TRS = (NEU.poltAtk && NEU.poltAtk.transition) ? NEU.poltAtk.transition.stats() : null;
  var TR_CLOSE = TRS ? TRS.close : 36, TR_KICK = TRS ? TRS.kick : 90;

  function applyPhase(to, msg) {
    phase = to;
    if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('fight', 'polt phase ' + to);
    dbgLog('polt.phase', 'phase=' + to + ' palette=' + (to === 3 ? 'RED' : 'ECTO') + ' music=polt:' + to + ' name=' + BOSS_NAMES[to]);
    dbgTr('polt phase=' + to + ' palette=' + (to === 3 ? 'RED' : 'ECTO') + ' music=polt:' + to);
    pulsePhase();                          /* body reaction: one white frame */
    if (NEU.poltFx) NEU.poltFx.card(BOSS_NAMES[to]);
    if (!sig && NEU.poltAtk && !NEU.poltAtk.busy()) NEU.poltAtk.phase(to);
    else if (!sig && NEU.poltAtk) phaseWanted = to;   /* applied at the next cycle boundary */
    hooks.forEach(function (h) { h.free = to === 2; if (to === 2) h.t = 1.5; });
    if (to === 3) clone = { x: bx, y: by, t: 2 };
    if (msg) say(msg);
    if (NEU.sfx && NEU.sfx.stinger) NEU.sfx.stinger(to);
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('polt', to);
  }
  function beginTransition(to, msg) {
    REDUCE_MOTION = liveReduced();
    if (REDUCE_MOTION || !cine) { applyPhase(to, msg); return; }   /* hard cut, no flash/shake */
    dbgTr('polt beginTransition to=' + to + ' palette=' + (to === 3 ? 'RED' : 'ECTO') + ' music=polt:' + to);
    seq = { f: 0, to: to, msg: msg, stage: 'finish', acc: 0 };
    dim = 0.6;                             /* blackout peaks at 0.6 alpha */
    if (NEU.poltAtk && NEU.poltAtk.transition) NEU.poltAtk.transition.start(to);
    say(msg);
  }
  function stepTransition(dt) {
    if (!seq) return;
    /* 60 Hz frames on an accumulator, like tickAttacks: one f per display
       frame ran the whole blackout at half length on a 120 Hz panel. */
    seq.acc += dt;
    while (seq && seq.acc >= 1 / 60 - 1e-9) { /* epsilon: FP drift in now-deltas must not lag a frame */
      seq.acc -= 1 / 60;
      var f = seq.f;
      if (f === 12) { applyPhase(seq.to, null); seq.stage = 'lock'; }
      if (f === 36) seq.stage = 'settle';
      if (NEU.poltAtk && NEU.poltAtk.transition)
        NEU.poltAtk.transition.step(f, { x: bx, y: by, tx: px, ty: py, aw: AW, ah: AH });
      dim = f < TR_CLOSE ? 0.6 : 0.6 * (TR_KICK - f) / (TR_KICK - TR_CLOSE);
      if (dim < 0) dim = 0;
      if (f >= TR_KICK) {                    /* large kick + hit-stop on the playable beat */
        if (!REDUCE_MOTION && NEU.juice) NEU.juice.hit('large', { dx: px - bx, dy: py - by, shake: cap('large'), zone: 'fight' });
        seq = null; dim = 0;
      } else seq.f++;
    }
  }

  /* one white frame per phase (0.4 s, under 3 Hz). Reduced motion
     keeps the palette change and skips the flash. */
  function pulsePhase() {
    REDUCE_MOTION = liveReduced();
    if (flashedPhase === phase) return;
    flashedPhase = phase;
    /* P1-21: the calm set routes through juice.flashCalm — no white frame. */
    if (REDUCE_MOTION || (NEU.juice && NEU.juice.flashCalm)) return;
    phaseFlash = 0.4;
    phaseFlashes += 1;
    dbgLog('polt.flash', 'phase=' + phase + ' flashes=' + phaseFlashes + ' palette=' + (phase === 3 ? 'RED' : 'ECTO'));
  }

  /* ── the bottom chamber ─────────────────────────────────────────
     Baked once per phase and size into an offscreen canvas; a frame is
     one drawImage plus the live fog, drips and torches. Ramps are 5 steps,
     light from the upper left: a bright top-left bevel, a dark
     bottom-right one, mortar in the darkest tone. */
  var arenaCache = {}, stageCache = {}, tints = {};
  var RAMPS = {
    1: { w: ['#0B1024', '#141C3A', '#24325C', '#2B3A67', '#3E5490'], lip: '#6A82C4',
         fl: ['#1A2A6A', '#3E6AD0', '#8AB4FF', '#E0F0FF'], lt: '#3E6AD0' },
    2: { w: ['#0B1024', '#141C3A', '#24325C', '#2B3A67', '#3E5490'], lip: '#7FE3C4',
         fl: ['#0A4020', '#2FA06A', '#7FE3C4', '#E0FFF4'], lt: '#7FE3C4' },
    3: { w: ['#12061A', '#1E0A1E', '#4A1848', '#602050', '#8A2A6A'], lip: '#C0508C',
         fl: ['#5A0A1E', '#C02A4A', '#FF7A8A', '#FFE0E0'], lt: '#E04A6B' }
  };
  function hsh(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function mkc(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }
  /* a stepped pixel ellipse, 2px rows */
  function ell(g, cx, cy, rx, ry, col, a) {
    g.globalAlpha = a; g.fillStyle = col;
    for (var y = -ry; y < ry; y += 2) {
      var k = 1 - ((y + 1) * (y + 1)) / (ry * ry), hw = k > 0 ? Math.round(rx * Math.sqrt(k)) : 0;
      if (hw > 0) g.fillRect((cx - hw) | 0, (cy + y) | 0, hw * 2, 2);
    }
    g.globalAlpha = 1;
  }
  function bakeArena(ph) {
    var W = AW | 0, H = AH | 0, c = mkc(W, H), g = c.getContext && c.getContext('2d');
    if (!g) return null;
    g.imageSmoothingEnabled = false;
    var P = RAMPS[ph] || RAMPS[1], w = P.w, FLOOR = H - 44, x, y, row, k, h, tone;
    function R(x0, y0, ww, hh, col) { g.fillStyle = col; g.fillRect(x0, y0, ww, hh); }
    function A(x0, y0, ww, hh, col, a) { g.globalAlpha = a; g.fillStyle = col; g.fillRect(x0, y0, ww, hh); g.globalAlpha = 1; }
    R(0, 0, W, H, w[2]);
    /* running-bond bricks 32x16, mortar darkest, tone by hash */
    for (row = 0, y = 0; y < FLOOR; y += 16, row++) {
      for (x = (row & 1) ? -16 : 0; x < W; x += 32) {
        h = hsh(x, row, ph); tone = h < 0.3 ? 1 : h < 0.62 ? 2 : 3;
        R(x, y, 32, 16, w[0]);
        R(x + 1, y + 1, 30, 14, w[tone]);
        R(x + 1, y + 1, 30, 2, w[tone + 1]); R(x + 1, y + 1, 2, 14, w[tone + 1]);
        R(x + 1, y + 13, 30, 2, w[tone - 1]); R(x + 29, y + 1, 2, 14, w[tone - 1]);
        if (h > 0.95) { R(x + 9 + ((h * 997) & 7), y + 4, 2, 5, w[tone - 1]); R(x + 11 + ((h * 997) & 7), y + 9, 2, 3, w[tone - 1]); }
      }
    }
    /* PLAN 9.5 — depth behind the fight: a desaturated far wall with
       blind arches and hanging chains. Baked into the wall, so it is
       always BEHIND the boss, the bullets and every telegraph. Kept
       low-contrast on purpose: the player and the warning lines stay
       the brightest things in the room. */
    var farH = (H * 0.26) | 0;
    A(0, 0, W, farH, '#050810', 0.5);
    for (x = 24; x < W; x += 120) {
      A(x, farH - 40, 56, 40, '#0B1024', 0.55);
      ell(g, x + 28, farH - 40, 28, 18, '#0B1024', 0.55);
      A(x + 4, farH - 36, 48, 36, '#070C1C', 0.45);
    }
    A(0, farH - 2, W, 2, w[3], 0.5);
    for (x = 60; x < W - 20; x += 150) {
      for (y = 0; y < farH + 28; y += 8) {
        A(x, y, 2, 5, '#0A0E18', 0.5);
        A(x + 3, y + 4, 2, 5, '#0A0E18', 0.5);
      }
      A(x - 4, farH + 28, 12, 3, '#0A0E18', 0.5);
    }
    /* a soft light pool behind where the boss hangs: the focal point */
    ell(g, W >> 1, (H * 0.38) | 0, 220, 130, P.lt, 0.035);
    ell(g, W >> 1, (H * 0.38) | 0, 150, 90, P.lt, 0.04);
    ell(g, W >> 1, (H * 0.38) | 0, 80, 50, P.lt, 0.05);
    /* wall falls into shadow toward the edges: 6 stepped bands per side */
    for (k = 0; k < 6; k++) {
      var d = (6 - k) * 16;
      A(0, 0, W, d, '#000000', 0.08); A(0, FLOOR - d, W, d, '#000000', 0.08);
      A(0, 0, d, FLOOR, '#000000', 0.08); A(W - d, 0, d, FLOOR, '#000000', 0.08);
    }
    /* two pillars, a quarter in from each side */
    for (k = 1; k <= 3; k += 2) {
      var px = ((W * k / 4) | 0) - 12;
      A(px + 24, 0, 12, FLOOR, '#000000', 0.22); A(px + 36, 0, 8, FLOOR, '#000000', 0.12);
      R(px, 0, 24, FLOOR, w[1]); R(px, 0, 4, FLOOR, w[4]); R(px + 4, 0, 10, FLOOR, w[3]);
      R(px + 14, 0, 6, FLOOR, w[2]); R(px + 20, 0, 4, FLOOR, w[0]);
      for (y = 48; y < FLOOR - 24; y += 64) { R(px - 2, y, 28, 5, w[3]); R(px - 2, y, 28, 2, w[4]); R(px - 2, y + 5, 28, 2, w[0]); }
      R(px - 4, 0, 32, 14, w[3]); R(px - 4, 0, 32, 3, w[4]); R(px - 4, 14, 32, 4, w[0]);
      R(px - 4, FLOOR - 14, 32, 14, w[3]); R(px - 4, FLOOR - 14, 32, 3, w[4]); R(px + 24, FLOOR - 14, 4, 14, w[0]);
      /* the iron sconce the flame sits on, and the light it throws */
      var sy = (H * 0.30) | 0;
      ell(g, px + 12, sy - 12, 76, 56, P.lt, 0.05); ell(g, px + 12, sy - 12, 46, 34, P.lt, 0.05);
      R(px + 4, sy, 16, 6, '#0A0E14'); R(px + 6, sy - 8, 12, 8, '#2A2A34'); R(px + 6, sy - 8, 12, 2, '#5A5A6A');
    }
    /* the floor: flagstones, a lit lip, and the wall's contact shadow */
    R(0, FLOOR, W, H - FLOOR, w[1]);
    for (x = 0; x < W; x += 64) {
      tone = hsh(x, 9, ph) < 0.5 ? 1 : 2;
      R(x, FLOOR + 6, 64, 16, w[tone]); R(x, FLOOR + 22, 64, H - FLOOR - 22, w[tone === 1 ? 2 : 1]);
      R(x, FLOOR + 6, 64, 2, w[3]); R(x, FLOOR + 22, 64, 2, w[3]);
      R(x, FLOOR + 6, 2, H - FLOOR - 6, w[0]); R(x + 62, FLOOR + 6, 2, H - FLOOR - 6, w[0]);
    }
    R(0, FLOOR + 22, W, 2, w[0]);
    R(0, FLOOR, W, 6, w[4]); R(0, FLOOR, W, 2, P.lip); R(0, FLOOR + 6, W, 2, w[0]);
    A(0, FLOOR - 8, W, 8, '#000000', 0.18); A(0, FLOOR - 4, W, 4, '#000000', 0.18);
    A(0, H - 10, W, 10, '#000000', 0.2);
    /* inner shadow under the rim */
    A(0, 0, W, 1, '#000000', 0.4); A(0, H - 1, W, 1, '#000000', 0.4);
    A(0, 0, 1, H, '#000000', 0.4); A(W - 1, 0, 1, H, '#000000', 0.4);
    return c;
  }
  function arenaImg() {
    var key = phase + ':' + (AW | 0) + 'x' + (AH | 0);
    if (!(key in arenaCache)) arenaCache[key] = bakeArena(phase);
    return arenaCache[key];
  }

  /* ── outer arena stage backdrop (ART-BIBLE §1, §4 fight, §5, §7) ──
     Replaces the dead black void around the bullet box with a calm,
     stepped arena-night chamber at 2x integer art-pixel scale.
     70%+ calm flat steps (#09090E -> #171727 -> #242642), 4x4 Bayer
     band edges, faint side masonry/curtain silhouettes, restrained lilac
     (#B892FF / #6A6AD4) rim accents, and quiet margins behind HUD text. */
  var BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function bayerAt(x, y) { return BAYER4[((y & 3) << 2) | (x & 3)] / 16; }
  function bakeStage(vw, vh, ph) {
    var S = 2, W = Math.max(1, Math.ceil(vw / S)), H = Math.max(1, Math.ceil(vh / S));
    var ax = (AX / S) | 0, ay = (AY / S) | 0, aw = (AW / S) | 0, ah = (AH / S) | 0;
    var c = mkc(W, H), g = c.getContext && c.getContext('2d');
    if (!g) return null;
    g.imageSmoothingEnabled = false;
    var fr = fightRamp();
    var c0 = fr[0], c1 = fr[1], c2 = fr[2], c3 = fr[3];
    var cMid = ph === 2 ? '#192431' : ph === 3 ? '#241828' : c2;
    var cDeep = ph === 2 ? '#111924' : ph === 3 ? '#1A1120' : '#121322';
    var lilac = playerAccent('core', '#B892FF'), lilacRim = playerAccent('rim', '#6A6AD4');
    var glint = playerAccent('glint', '#F7EBF9');
    var x, y, r, h, row;
    function R(x0, y0, ww, hh, col) { g.fillStyle = col; g.fillRect(x0 | 0, y0 | 0, ww | 0, hh | 0); }
    function A(x0, y0, ww, hh, col, a) { g.globalAlpha = a; g.fillStyle = col; g.fillRect(x0 | 0, y0 | 0, ww | 0, hh | 0); g.globalAlpha = 1; }

    /* 1. Stepped vertical gradient from fight[0] cap into calm fight[1] wall and subtle fight[2] lower band */
    R(0, 0, W, H, c1);
    var topEnd = Math.max(24, (H * 0.24) | 0);
    var botStart = Math.min(H - 24, (H * 0.72) | 0);
    for (y = 0; y < H; y++) {
      if (y < 14) R(0, y, W, 1, c0);
      else if (y < 26) {
        var tTop = (y - 14) / 12;
        for (x = 0; x < W; x++) if (tTop < bayerAt(x, y)) R(x, y, 1, 1, c0);
      } else if (y < topEnd) {
        if (y % 4 === 0) A(0, y, W, 1, c0, 0.22);
      } else if (y >= botStart - 10 && y < botStart) {
        var tBot = (y - (botStart - 10)) / 10;
        for (x = 0; x < W; x++) if (tBot > bayerAt(x, y)) R(x, y, 1, 1, cDeep);
      } else if (y >= botStart) {
        R(0, y, W, 1, cDeep);
        if (y % 4 === 0) A(0, y, W, 1, c0, 0.18);
      }
    }

    /* 2. Quiet upper scanline/brick wall band behind the boss bar */
    var bandH = Math.max(20, ay - 6);
    for (row = 0, y = 26; y < bandH; y += 8, row++) {
      for (x = (row & 1) ? -8 : 0; x < W; x += 16) {
        h = hsh(x, row, 41 + ph);
        if (h > 0.68) A(x + 1, y + 1, 14, 6, cMid, 0.38);
        else if (h < 0.28) A(x + 1, y + 1, 14, 6, cDeep, 0.45);
      }
    }

    /* 3. Flanking chamber wings (left/right curtains + low-contrast running-bond masonry) */
    var wingL = Math.max(0, ax - 10), wingR = Math.min(W, ax + aw + 10);
    var wings = [];
    if (wingL > 20) wings.push([0, wingL, 1]);
    if (W - wingR > 20) wings.push([wingR, W - wingR, -1]);
    for (var wi = 0; wi < wings.length; wi++) {
      var wx = wings[wi][0], ww = wings[wi][1], side = wings[wi][2];
      /* subtle brick courses across the wing */
      for (row = 0, y = 18; y < H - 14; y += 10, row++) {
        for (x = wx + ((row & 1) ? -10 : 0); x < wx + ww; x += 20) {
          var bx0 = Math.max(wx, x), bw0 = Math.min(wx + ww, x + 19) - bx0;
          if (bw0 <= 0) continue;
          h = hsh(x, row, 17 + ph);
          if (h > 0.62) A(bx0, y + 1, bw0, 8, cMid, 0.48);
          else if (h < 0.26) A(bx0, y + 1, bw0, 8, cDeep, 0.52);
          A(bx0, y, bw0, 1, c0, 0.28);
        }
      }
      /* tall stepped stage curtain folds near the outer edges (2-3 calm steps) */
      var foldW = Math.min(44, Math.max(18, (ww * 0.45) | 0));
      var fx = side > 0 ? wx : wx + ww - foldW;
      A(fx, 14, foldW, H - 28, cDeep, 0.55);
      for (var fi = 0; fi < foldW; fi += 12) {
        var cw = Math.min(6, foldW - fi);
        A(fx + fi, 14, cw, H - 28, cMid, 0.30);
        A(fx + fi + cw, 14, 1, H - 28, c0, 0.28);
      }
      /* narrow distant night-sky lancet arch in each wing (ART-BIBLE §5 sky hint) */
      if (ww >= 72) {
        var archW = 24, archH = Math.min(110, Math.max(48, (H * 0.32) | 0));
        var archX = side > 0 ? wx + ((ww - archW) * 0.52) | 0 : wx + ((ww - archW) * 0.48) | 0;
        var archY = Math.max(38, ay + 18);
        /* 3-step arched frame + recessed night sky echoing the arena's blind arches */
        R(archX - 2, archY + 6, archW + 4, archH - 4, c0);
        R(archX, archY + 2, archW, 4, c0);
        R(archX + 3, archY - 1, archW - 6, 3, c0);
        R(archX + 6, archY - 3, archW - 12, 2, c0);
        R(archX, archY + 6, archW, archH - 6, '#120D2A');
        R(archX + 2, archY + 3, archW - 4, 3, '#120D2A');
        R(archX + 5, archY + 1, archW - 10, 2, '#120D2A');
        R(archX + 8, archY - 1, archW - 16, 2, '#120D2A');
        R(archX, archY + ((archH * 0.45) | 0), archW, archH - ((archH * 0.45) | 0), '#0C0920');
        /* 1px stepped Bayer seam inside arch sky */
        var sy = archY + ((archH * 0.45) | 0);
        for (x = archX; x < archX + archW; x++) if (((x + sy) & 1) === 0) R(x, sy - 1, 1, 1, '#0C0920');
        /* arch top bevel + faint stone sill */
        R(archX - 3, archY + archH + 2, archW + 6, 3, cMid);
        R(archX - 3, archY + archH + 2, archW + 6, 1, c3);
        A(archX, archY + 6, 1, archH - 6, lilacRim, 0.35);
        A(archX + archW - 1, archY + 6, 1, archH - 6, lilacRim, 0.35);
        /* sparse calm 1-art-px (2x2 screen) seeded stars inside the arch */
        for (var si = 0; si < 5; si++) {
          var sh = hsh(si, wi, 91);
          var sx = archX + 3 + ((hsh(si, wi, 12) * (archW - 6)) | 0);
          var sy2 = archY + 8 + ((hsh(si, wi, 29) * (archH - 16)) | 0);
          R(sx, sy2, 1, 1, sh < 0.5 ? '#E8E4F4' : sh < 0.8 ? '#8C86A8' : lilac);
        }
      }
      /* quiet floor plinth line at bottom of wing */
      R(wx, H - 30, ww, 2, cMid);
      A(wx, H - 28, ww, 2, c0, 0.35);
    }

    /* 4. Restrained lilac ambient step around the arena box (2 stepped Bayer-faded rings) */
    var pad1 = 14, pad2 = 6;
    for (y = Math.max(0, ay - pad1); y < Math.min(H, ay + ah + pad1); y++) {
      for (x = Math.max(0, ax - pad1); x < Math.min(W, ax + aw + pad1); x++) {
        var inBox = x >= ax && x < ax + aw && y >= ay && y < ay + ah;
        if (inBox) continue;
        var dx = x < ax ? ax - x : x >= ax + aw ? x - (ax + aw - 1) : 0;
        var dy = y < ay ? ay - y : y >= ay + ah ? y - (ay + ah - 1) : 0;
        var d = Math.max(dx, dy);
        if (d <= pad2 && bayerAt(x, y) < 0.32) A(x, y, 1, 1, lilacRim, 0.28);
        else if (d <= pad1 && bayerAt(x, y) < 0.16) A(x, y, 1, 1, cMid, 0.45);
      }
    }

    /* 5. Crisp proscenium horizontal rules & faint lilac corner brackets around the stage */
    R(0, 14, W, 1, cMid);
    A(0, 15, W, 1, lilacRim, 0.28);
    R(0, H - 15, W, 1, cMid);
    A(0, H - 14, W, 1, c0, 0.5);
    /* Outer arena frame drop shadow + restrained lilac corner accents */
    R(ax - 2, ay - 2, aw + 4, ah + 4, c0);
    var br = 10, bx1 = ax - 5, by1 = ay - 5, bx2 = ax + aw + 4, by2 = ay + ah + 4;
    if (bx1 >= 0 && by1 >= 0 && bx2 < W && by2 < H) {
      A(bx1, by1, br, 1, lilac, 0.75); A(bx1, by1, 1, br, lilac, 0.75); R(bx1, by1, 1, 1, glint);
      A(bx2 - br + 1, by1, br, 1, lilac, 0.75); A(bx2, by1, 1, br, lilac, 0.75); R(bx2, by1, 1, 1, glint);
      A(bx1, by2, br, 1, lilac, 0.75); A(bx1, by2 - br + 1, 1, br, lilac, 0.75); R(bx1, by2, 1, 1, glint);
      A(bx2 - br + 1, by2, br, 1, lilac, 0.75); A(bx2, by2 - br + 1, 1, br, lilac, 0.75); R(bx2, by2, 1, 1, glint);
    }

    /* 6. Faint CRT/stage scanline cadence on outer chamber only (every 4 art px = 8 screen px) */
    for (y = 20; y < H - 16; y += 4) A(0, y, W, 1, c0, 0.14);

    /* Keep the full-width top header band uniform behind the boss bar (no hard vertical seam). */
    if (ay > 12) A(0, 0, W, Math.min(26, ay - 4), c1, 0.25);
    return c;
  }
  function stageImg(vw, vh) {
    var key = phase + ':' + (vw | 0) + 'x' + (vh | 0) + ':' + (AX | 0) + ',' + (AY | 0) + ',' + (AW | 0) + ',' + (AH | 0);
    if (!(key in stageCache)) stageCache[key] = bakeStage(vw, vh, phase);
    return stageCache[key];
  }
  function paintStagePixi(gfx, bgGfx, stageSprite, vw, vh) {
    var fr = fightRamp();
    bgGfx.clear();
    bgGfx.rect(0, 0, vw, vh).fill(fr[1]);
    var sc = stageImg(vw, vh);
    if (sc && stageSprite) {
      var sTex = gfx.texture('polt/stage/' + phase + '/' + (vw | 0) + 'x' + (vh | 0) + '/' + (AX | 0) + ',' + (AY | 0) + ',' + (AW | 0) + ',' + (AH | 0), function () { return sc; });
      sTex.source.scaleMode = 'nearest';
      stageSprite.texture = sTex;
      stageSprite.position.set(0, 0);
      stageSprite.scale.set(2, 2);
      stageSprite.visible = true;
    } else if (stageSprite) {
      stageSprite.visible = false;
    }
  }


  /* baked tint of one sheet frame: the silhouette flooded with a colour
     (source-atop keeps the alpha), cached per frame and colour. The clone
     is red, the punish window gold, the charge warning red. */
  function tinted(key, fr, col, al) {
    var sh = NEU.sheets && NEU.sheets[key], im = NEU.sheetReady && NEU.sheetReady(sh);
    if (!im) return null;
    var k = key + fr + col + al, c = tints[k];
    if (c) return c;
    c = mkc(sh.fw, sh.fh);
    var g = c.getContext && c.getContext('2d');
    if (!g) return null;
    g.imageSmoothingEnabled = false;
    g.drawImage(im, 0, fr * sh.fh, sh.fw, sh.fh, 0, 0, sh.fw, sh.fh);
    g.globalCompositeOperation = 'source-atop'; g.globalAlpha = al; g.fillStyle = col;
    g.fillRect(0, 0, sh.fw, sh.fh);
    tints[k] = c;
    return c;
  }
  var OFS = [[-2, 0], [2, 0], [0, -2], [0, 2]];


  /* ── PixiJS v8 dual-path ──────────────────────────────────────── */
  var pixiState: any = null;
  var pixiMeasureCtx: any = null;
  var pixiGlowCache: any = {};

  function measureTextW(font, text) {
    if (!pixiMeasureCtx) {
      var mc = document.createElement('canvas');
      mc.width = mc.height = 1;
      pixiMeasureCtx = (mc.getContext && mc.getContext('2d')) || ctx;
    }
    pixiMeasureCtx.font = font;
    return pixiMeasureCtx.measureText(String(text).replace(/f(?=[fil])/gi, 'f\u200C')).width;
  }

  function nearestSprites(container) {
    if (!container || !container.children) return;
    for (var i = 0; i < container.children.length; i++) {
      var ch = container.children[i];
      if (ch.texture && ch.texture.source) ch.texture.source.scaleMode = 'nearest';
      if (ch.children && ch.children.length) nearestSprites(ch);
    }
  }

  function radialGlowTex(gfx, r, col) {
    r = Math.max(1, r | 0);
    var k = r + '|' + col;
    if (!pixiGlowCache[k]) {
      var c = document.createElement('canvas');
      c.width = c.height = r * 2;
      var g = c.getContext && c.getContext('2d');
      if (g) {
        var gr = g.createRadialGradient(r, r, 0, r, r, r);
        gr.addColorStop(0, col);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, r * 2, r * 2);
      }
      pixiGlowCache[k] = c;
    }
    var tex = gfx.texture('polt/glow/' + r + '/' + col, function () { return pixiGlowCache[k]; });
    tex.source.scaleMode = 'linear';
    return tex;
  }

  function addGlowSprite(gfx, pixi, container, x, y, r, col, alpha) {
    r = Math.max(1, r | 0);
    var sp = new pixi.Sprite(radialGlowTex(gfx, r, col));
    sp.position.set((x - r) | 0, (y - r) | 0);
    sp.alpha = alpha === undefined ? 1 : alpha;
    sp.blendMode = 'add';
    container.addChild(sp);
  }

  function pooledGfx(st, pool, idx) {
    var g = pool[idx];
    if (!g || g.destroyed) {
      g = new st.pixi.Graphics();
      g.__pooled = true;
      pool[idx] = g;
    }
    g.clear();
    g.visible = true;
    return g;
  }
  function addGlowPooled(st, pool, idx, container, x, y, r, col, alpha) {
    var sp = pool[idx];
    r = Math.max(1, r | 0);
    if (!sp || sp.destroyed) {
      sp = new st.pixi.Sprite();
      sp.__pooled = true;
      pool[idx] = sp;
    }
    sp.texture = radialGlowTex(st.gfx, r, col);
    sp.position.set((x - r) | 0, (y - r) | 0);
    sp.alpha = alpha === undefined ? 1 : alpha;
    sp.blendMode = 'add';
    sp.visible = true;
    container.addChild(sp);
  }
  function setSheetSprite(spr, gfx, sh, im, sx, sy) {
    var tk = sh.src + '/' + sx + '/' + sy + '/' + sh.fw + '/' + sh.fh;
    if (spr.__tk !== tk) {
      spr.texture = gfx.texture('shared/sheets/' + tk, function () {
        var canvas = document.createElement('canvas'); canvas.width = sh.fw; canvas.height = sh.fh;
        var bc = canvas.getContext('2d');
        if (bc) { bc.imageSmoothingEnabled = false; bc.drawImage(im, sx, sy, sh.fw, sh.fh, 0, 0, sh.fw, sh.fh); }
        return canvas;
      });
      if (spr.texture && spr.texture.source) spr.texture.source.scaleMode = 'nearest';
      spr.__tk = tk;
    }
  }
  function pooledSheetPixi(st, pool, idx, container, key, x, y, o) {
    var sh = NEU.sheets && NEU.sheets[key]; /* sheetless boots (tests, early frames) fall through to the fallback rect */
    if (!sh || typeof NEU.sheetReady !== 'function') return false;
    o = o || {};
    if (sh.seq) return !!(NEU.sheetDrawPixi && NEU.sheetDrawPixi(container, key, x, y, o));
    var n = sh.frames || 1, cols = sh.cols || 1;
    var clock = sh.fps ? (((o.now === undefined ? Date.now() : o.now) / (1000 / sh.fps)) | 0) : 0;
    var col = ((o.col || 0) % cols + cols) % cols, fr, L;
    if (sh.lin) { L = (o.frame === undefined || o.frame === null) ? (clock % sh.idle) : (o.frame | 0); col = ((L / n) | 0) % cols; fr = L % n; }
    else fr = (o.frame === undefined || o.frame === null) ? clock % n : (((o.frame % n) + n) % n);
    var im = NEU.sheetReady(sh);
    var slot = pool[idx];
    if (!im) { if (slot && !slot.cont.destroyed) slot.cont.visible = false; return false; }
    var sx = col * sh.fw, sy = fr * sh.fh;
    var scale = o.scale || 1, flip = scale < 0; scale = Math.abs(scale);
    var dw = sh.fw * scale, dh = sh.fh * scale, dx = (-dw / 2) | 0, dy = (o.anchor === 'feet' ? -dh : -dh / 2) | 0;
    var pixi = st.pixi;
    if (!slot || slot.cont.destroyed) {
      var cont = new pixi.Container();
      cont.__pooled = true;
      var layers = [new pixi.Sprite(), new pixi.Sprite(), new pixi.Sprite(), new pixi.Sprite()];
      cont.addChild(layers[0], layers[1], layers[2], layers[3]);
      slot = { cont: cont, layers: layers };
      pool[idx] = slot;
    }
    var mainAlpha = o.alpha === undefined ? 1 : o.alpha;
    function layer(li, sh2, im2, sxx, syy, alpha, blend) {
      var spr = slot.layers[li];
      setSheetSprite(spr, st.gfx, sh2, im2, sxx, syy);
      spr.position.set(dx, dy); spr.rotation = 0;
      spr.scale.set((dw | 0) / sh2.fw, (dh | 0) / sh2.fh);
      spr.alpha = alpha; spr.blendMode = blend; spr.visible = true;
    }
    layer(0, sh, im, sx, sy, mainAlpha, 'normal');
    if (o.glow) layer(1, sh, im, sx, sy, mainAlpha * 0.5, 'add');
    else slot.layers[1].visible = false;
    for (var gi = 0; gi < 2; gi++) {
      var gk = o.glowKeys && o.glowKeys[gi], gs = gk && NEU.sheets[gk], gim = gs && NEU.sheetReady(gs);
      if (gs && gim) layer(2 + gi, gs, gim, (col % (gs.cols || 1)) * gs.fw, (fr % (gs.frames || 1)) * gs.fh, 0.55, 'add');
      else slot.layers[2 + gi].visible = false;
    }
    slot.cont.position.set(x, y); slot.cont.rotation = o.rot || 0;
    slot.cont.scale.set(flip ? -1 : 1, 1);
    slot.cont.visible = true;
    container.addChild(slot.cont);
    return true;
  }

  function createPixiShim(pixi, gfx, container) {
    var gfxPool: any[] = [], sprPool: any[] = [], txtPool: any[] = [];
    var gfxIdx = 0, sprIdx = 0, txtIdx = 0;
    var curGfx: any = null, curGfxMat = '', curGfxBlend = '';
    var matrix = new DOMMatrix();
    var stack: any[] = [];
    var pathOps: any[] = [];
    var ids = new WeakMap();
    var nextId = 0;
    var subTextures: any = {};

    function matKey() {
      return matrix.a + ',' + matrix.b + ',' + matrix.c + ',' + matrix.d + ',' + matrix.e + ',' + matrix.f;
    }
    function toPixiMat(m) {
      return new pixi.Matrix(m.a, m.b, m.c, m.d, m.e, m.f);
    }
    function blendName() {
      return shim.globalCompositeOperation === 'lighter' ? 'add' : 'normal';
    }
    function getGfx() {
      var mkKey = matKey(), bl = blendName();
      if (curGfx && !curGfx.destroyed && curGfxMat === mkKey && curGfxBlend === bl) return curGfx;
      var g = gfxPool[gfxIdx];
      if (!g || g.destroyed) {
        g = new pixi.Graphics();
        gfxPool[gfxIdx] = g;
      } else {
        g.clear();
      }
      gfxIdx++;
      g.setFromMatrix(toPixiMat(matrix));
      g.blendMode = bl;
      g.visible = true;
      container.addChild(g);
      curGfx = g;
      curGfxMat = mkKey;
      curGfxBlend = bl;
      return g;
    }
    function parseFont(f) {
      var m = /^\s*(bold\s+|italic\s+)?(\d+(?:\.\d+)?)px\s+(.+)$/i.exec(f || '');
      return {
        weight: m && m[1] ? m[1].trim().toLowerCase() : 'normal',
        size: m ? parseFloat(m[2]) : 16,
        family: m ? m[3] : '"Pixelify Sans"'
      };
    }

    var shim: any = {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      globalAlpha: 1,
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      globalCompositeOperation: 'source-over',
      imageSmoothingEnabled: false,
      font: '16px "Pixelify Sans"',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save: function () {
        stack.push({
          matrix: DOMMatrix.fromMatrix(matrix),
          fillStyle: shim.fillStyle,
          strokeStyle: shim.strokeStyle,
          globalAlpha: shim.globalAlpha,
          lineWidth: shim.lineWidth,
          lineCap: shim.lineCap,
          lineJoin: shim.lineJoin,
          globalCompositeOperation: shim.globalCompositeOperation,
          font: shim.font,
          textAlign: shim.textAlign,
          textBaseline: shim.textBaseline
        });
      },
      restore: function () {
        var st = stack.pop();
        if (!st) return;
        matrix = st.matrix;
        shim.fillStyle = st.fillStyle;
        shim.strokeStyle = st.strokeStyle;
        shim.globalAlpha = st.globalAlpha;
        shim.lineWidth = st.lineWidth;
        shim.lineCap = st.lineCap;
        shim.lineJoin = st.lineJoin;
        shim.globalCompositeOperation = st.globalCompositeOperation;
        shim.font = st.font;
        shim.textAlign = st.textAlign;
        shim.textBaseline = st.textBaseline;
      },
      translate: function (x, y) { matrix.translateSelf(x, y); },
      rotate: function (ang) { matrix.rotateSelf(ang * 180 / Math.PI); },
      scale: function (sx, sy) { matrix.scaleSelf(sx, sy); },
      getTransform: function () { return DOMMatrix.fromMatrix(matrix); },
      beginPath: function () { pathOps = []; },
      moveTo: function (x, y) { pathOps.push({ t: 0, x: x, y: y }); },
      lineTo: function (x, y) { pathOps.push({ t: 1, x: x, y: y }); },
      arc: function (x, y, r, sa, ea, ccw) { pathOps.push({ t: 2, x: x, y: y, r: r, sa: sa, ea: ea, ccw: !!ccw }); },
      stroke: function () {
        if (!pathOps.length) return;
        var g = getGfx();
        for (var i = 0; i < pathOps.length; i++) {
          var op = pathOps[i];
          if (op.t === 0) g.moveTo(op.x, op.y);
          else if (op.t === 1) g.lineTo(op.x, op.y);
          else if (Math.abs(op.ea - op.sa) >= Math.PI * 2 - 1e-4) g.circle(op.x, op.y, op.r);
          else g.arc(op.x, op.y, op.r, op.sa, op.ea, op.ccw);
        }
        g.stroke({
          width: shim.lineWidth || 1,
          color: shim.strokeStyle,
          alpha: shim.globalAlpha,
          cap: shim.lineCap || 'butt',
          join: shim.lineJoin || 'miter'
        });
      },
      fillRect: function (x, y, w, h) {
        if (!w || !h) return;
        getGfx().rect(x, y, w, h).fill({ color: shim.fillStyle, alpha: shim.globalAlpha });
      },
      measureText: function (s) {
        return { width: measureTextW(shim.font, s) };
      },
      fillText: function (s, x, y, maxW) {
        curGfx = null;
        var txt = txtPool[txtIdx];
        if (!txt || txt.destroyed) {
          txt = new pixi.Text({ text: '' });
          txtPool[txtIdx] = txt;
        }
        txtIdx++;
        var pf = parseFont(shim.font);
        var sk = pf.weight + '|' + pf.size + '|' + pf.family + '|' + shim.fillStyle;
        if (txt._sk !== sk) {
          txt.style.fontWeight = pf.weight;
          txt.style.fontSize = pf.size;
          txt.style.fontFamily = pf.family;
          txt.style.fill = shim.fillStyle;
          txt._sk = sk;
        }
        var str = String(s).replace(/f(?=[fil])/gi, 'f\u200C');
        txt.text = str;
        var ax = shim.textAlign === 'center' ? 0.5 : (shim.textAlign === 'right' || shim.textAlign === 'end') ? 1 : 0;
        var ay = shim.textBaseline === 'top' ? 0 : shim.textBaseline === 'middle' ? 0.5 : shim.textBaseline === 'bottom' ? 1 : 0.8;
        txt.anchor.set(ax, ay);
        var m = DOMMatrix.fromMatrix(matrix).translateSelf(x, y);
        if (maxW && maxW > 0) {
          var mw = measureTextW(shim.font, str);
          if (mw > maxW) m.scaleSelf(maxW / mw, 1);
        }
        txt.setFromMatrix(toPixiMat(m));
        txt.alpha = shim.globalAlpha;
        txt.blendMode = blendName();
        txt.visible = true;
        container.addChild(txt);
      },
      drawImage: function (source) {
        if (!source) return;
        curGfx = null;
        var args = Array.prototype.slice.call(arguments, 1);
        var fw = source.naturalWidth || source.width || 0;
        var fh = source.naturalHeight || source.height || 0;
        if (!fw || !fh) return;
        var sx = 0, sy = 0, sw = fw, sh = fh, x = 0, y = 0, w = fw, h = fh;
        if (args.length === 2) { x = args[0]; y = args[1]; }
        else if (args.length === 4) { x = args[0]; y = args[1]; w = args[2]; h = args[3]; }
        else if (args.length >= 8) { sx = args[0]; sy = args[1]; sw = args[2]; sh = args[3]; x = args[4]; y = args[5]; w = args[6]; h = args[7]; }
        if (sw <= 0 || sh <= 0 || !w || !h) return;
        var id = ids.get(source);
        if (!id) { id = ++nextId; ids.set(source, id); }
        var baseTex = gfx.texture('polt/shim/' + id, function () { return source; });
        var bl = blendName();
        baseTex.source.scaleMode = bl === 'add' ? 'linear' : 'nearest';
        if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement && bl !== 'add') {
          baseTex.source.update();
        }
        var tex = baseTex;
        if (sx !== 0 || sy !== 0 || sw !== fw || sh !== fh) {
          var skey = id + ':' + sx + ':' + sy + ':' + sw + ':' + sh;
          tex = subTextures[skey];
          if (!tex || tex.destroyed || !tex.source || tex.source !== baseTex.source) {
            tex = new pixi.Texture({ source: baseTex.source, frame: new pixi.Rectangle(sx, sy, sw, sh) });
            subTextures[skey] = tex;
          }
        }
        var sp = sprPool[sprIdx];
        if (!sp || sp.destroyed) {
          sp = new pixi.Sprite(tex);
          sprPool[sprIdx] = sp;
        } else {
          sp.texture = tex;
        }
        sprIdx++;
        var m = DOMMatrix.fromMatrix(matrix).translateSelf(x, y).scaleSelf(w / sw, h / sh);
        sp.setFromMatrix(toPixiMat(m));
        sp.alpha = shim.globalAlpha;
        sp.blendMode = bl;
        sp.visible = true;
        container.addChild(sp);
      },
      beginFrame: function () {
        container.removeChildren();
        gfxIdx = 0; sprIdx = 0; txtIdx = 0;
        curGfx = null; curGfxMat = ''; curGfxBlend = '';
        matrix = new DOMMatrix();
        stack.length = 0;
        pathOps = [];
        shim.fillStyle = '#000000';
        shim.strokeStyle = '#000000';
        shim.globalAlpha = 1;
        shim.lineWidth = 1;
        shim.lineCap = 'butt';
        shim.lineJoin = 'miter';
        shim.globalCompositeOperation = 'source-over';
        shim.imageSmoothingEnabled = false;
        shim.font = '16px "Pixelify Sans"';
        shim.textAlign = 'left';
        shim.textBaseline = 'alphabetic';
      },
      destroy: function () {
        var i;
        for (i = 0; i < gfxPool.length; i++) if (gfxPool[i] && !gfxPool[i].destroyed) gfxPool[i].destroy({ children: true, context: true });
        for (i = 0; i < sprPool.length; i++) if (sprPool[i] && !sprPool[i].destroyed) sprPool[i].destroy();
        for (i = 0; i < txtPool.length; i++) if (txtPool[i] && !txtPool[i].destroyed) txtPool[i].destroy({ texture: true, textureSource: true });
        for (var k in subTextures) if (subTextures[k] && !subTextures[k].destroyed) subTextures[k].destroy(false);
        gfxPool.length = 0; sprPool.length = 0; txtPool.length = 0; subTextures = {};
      }
    };
    return shim;
  }

  function resetPixi() {
    if (!pixiState) return;
    var poolNames = ['chainPool', 'sheetPool'];
    for (var pi = 0; pi < poolNames.length; pi++) {
      var poolArr = pixiState[poolNames[pi]] || [];
      for (var pj = 0; pj < poolArr.length; pj++)
        if (poolArr[pj] && !poolArr[pj].cont.destroyed) poolArr[pj].cont.destroy({ children: true, context: true });
    }
    var nodePools = ['glowPool', 'releaseGlowPool', 'tintPool', 'outlinePool', 'warnPool', 'fallbackPool'];
    for (var ni = 0; ni < nodePools.length; ni++) {
      var narr = pixiState[nodePools[ni]] || [];
      for (var nj = 0; nj < narr.length; nj++)
        if (narr[nj] && !narr[nj].destroyed) narr[nj].destroy({ children: true, context: true });
    }
    if (pixiState.shadowGfx && !pixiState.shadowGfx.destroyed) pixiState.shadowGfx.destroy({ children: true, context: true });
    if (pixiState.worldShim) pixiState.worldShim.destroy();
    if (pixiState.hudShim) pixiState.hudShim.destroy();
    if (pixiState.deathShim) pixiState.deathShim.destroy();
    pixiState = null;
    pixiGlowCache = {};
  }

  function ensurePixi(gfx) {
    if (pixiState && pixiState.gfx === gfx && pixiState.root && !pixiState.root.destroyed) return pixiState;
    if (pixiState) resetPixi();
    var pixi = gfx.pixi, root = gfx.root('polt');
    var bgGfx = new pixi.Graphics();
    var stageSprite = new pixi.Sprite();
    var worldContainer = new pixi.Container();
    var arenaFieldGfx = new pixi.Graphics();
    var arenaSprite = new pixi.Sprite();
    var arenaRimGfx = new pixi.Graphics();
    var flameLayer = new pixi.Container();
    var arenaLiveGfx = new pixi.Graphics();
    var chainLayer = new pixi.Container();
    var chainFallbackGfx = new pixi.Graphics();
    var telegraphGfx = new pixi.Graphics();
    var actorsLayer = new pixi.Container();
    var warnLayer = new pixi.Container();
    var bulletLayer = new pixi.Container();
    var bulletFallbackGfx = new pixi.Graphics();
    var releaseGlowLayer = new pixi.Container();
    var releaseGhostLayer = new pixi.Container();
    var worldShimLayer = new pixi.Container();
    worldContainer.addChild(
      arenaFieldGfx, arenaSprite, arenaRimGfx, flameLayer, arenaLiveGfx,
      chainLayer, chainFallbackGfx, telegraphGfx, actorsLayer, warnLayer,
      bulletLayer, bulletFallbackGfx, releaseGlowLayer, releaseGhostLayer, worldShimLayer
    );

    var hudContainer = new pixi.Container();
    var closeRingGfx = new pixi.Graphics();
    var hudShimLayer = new pixi.Container();
    var hudRuleGfx = new pixi.Graphics();
    var plateText = new pixi.Text({
      text: '',
      style: { fontFamily: '"Pixelify Sans"', fontSize: 32, fill: COL.dim }
    });
    plateText.anchor.set(1, 0);
    plateText.visible = false;
    var phaseFlashGfx = new pixi.Graphics();
    var cardLineGfx = new pixi.Graphics();
    var cardLayer = new pixi.Container();
    var lineLayer = new pixi.Container();
    var lineText = new pixi.Text({
      text: '',
      style: { fontFamily: '"Pixelify Sans"', fontSize: 16, fill: COL.bone }
    });
    lineText.anchor.set(0, 0);
    lineText.visible = false;
    hudContainer.addChild(
      closeRingGfx, hudShimLayer, hudRuleGfx, plateText,
      phaseFlashGfx, cardLineGfx, cardLayer, lineLayer, lineText
    );

    var deathContainer = new pixi.Container();
    var deathBgGfx = new pixi.Graphics();
    var deathStageSprite = new pixi.Sprite();
    var deathFieldGfx = new pixi.Graphics();
    var deathArenaSprite = new pixi.Sprite();
    var deathRimGfx = new pixi.Graphics();
    var deathShimLayer = new pixi.Container();
    var deathBurstLayer = new pixi.Container();
    deathContainer.addChild(deathBgGfx, deathStageSprite, deathFieldGfx, deathArenaSprite, deathRimGfx, deathShimLayer, deathBurstLayer);
    deathContainer.visible = false;

    root.addChild(bgGfx, stageSprite, worldContainer, hudContainer, deathContainer);

    var shakeMat = new DOMMatrix();
    var shakeStack: any[] = [];
    var shakeCtx: any = {
      save: function () { shakeStack.push(DOMMatrix.fromMatrix(shakeMat)); },
      restore: function () { var m = shakeStack.pop(); if (m) shakeMat = m; },
      translate: function (x, y) { shakeMat.translateSelf(x, y); },
      rotate: function (a) { shakeMat.rotateSelf(a * 180 / Math.PI); }
    };

    var shadowGfx = new pixi.Graphics();
    shadowGfx.__pooled = true;
    shadowGfx.visible = false;

    pixiState = {
      gfx: gfx,
      pixi: pixi,
      root: root,
      bgGfx: bgGfx,
      stageSprite: stageSprite,
      worldContainer: worldContainer,
      arenaFieldGfx: arenaFieldGfx,
      arenaSprite: arenaSprite,
      arenaRimGfx: arenaRimGfx,
      flameLayer: flameLayer,
      arenaLiveGfx: arenaLiveGfx,
      chainLayer: chainLayer,
      chainFallbackGfx: chainFallbackGfx,
      telegraphGfx: telegraphGfx,
      actorsLayer: actorsLayer,
      warnLayer: warnLayer,
      bulletLayer: bulletLayer,
      bulletPool: [],
      chainPool: [], sheetPool: [], glowPool: [], tintPool: [], outlinePool: [],
      warnPool: [], fallbackPool: [], releaseGlowPool: [], shadowGfx: shadowGfx,
      bulletFallbackGfx: bulletFallbackGfx,
      releaseGlowLayer: releaseGlowLayer,
      releaseGhostLayer: releaseGhostLayer,
      worldShim: createPixiShim(pixi, gfx, worldShimLayer),
      hudContainer: hudContainer,
      closeRingGfx: closeRingGfx,
      hudShim: createPixiShim(pixi, gfx, hudShimLayer),
      hudRuleGfx: hudRuleGfx,
      plateText: plateText,
      plateFill: COL.dim,
      phaseFlashGfx: phaseFlashGfx,
      cardLineGfx: cardLineGfx,
      cardLayer: cardLayer,
      lineLayer: lineLayer,
      lineText: lineText,
      deathContainer: deathContainer,
      deathBgGfx: deathBgGfx,
      deathStageSprite: deathStageSprite,
      deathFieldGfx: deathFieldGfx,
      deathArenaSprite: deathArenaSprite,
      deathRimGfx: deathRimGfx,
      deathShim: createPixiShim(pixi, gfx, deathShimLayer),
      deathBurstLayer: deathBurstLayer,
      shakeCtx: shakeCtx,
      resetShake: function () { shakeMat = new DOMMatrix(); shakeStack.length = 0; },
      getShakeMatrix: function () { return new pixi.Matrix(shakeMat.a, shakeMat.b, shakeMat.c, shakeMat.d, shakeMat.e, shakeMat.f); }
    };
    return pixiState;
  }

  function paintFramePixi(gfx, fieldGfx, sprite, rimGfx) {
    var look = PHASE_LOOK[phase] || PHASE_LOOK[1];
    var ax = AX | 0, ay = AY | 0, aw = AW | 0, ah = AH | 0;
    fieldGfx.clear();
    fieldGfx.rect(ax, ay, aw, ah).fill(look.field);
    var aCanvas = arenaImg();
    if (aCanvas) {
      var aTex = gfx.texture('polt/arena/' + phase + '/' + aw + 'x' + ah, function () { return aCanvas; });
      aTex.source.scaleMode = 'nearest';
      sprite.texture = aTex;
      sprite.position.set(ax, ay);
      sprite.visible = true;
    } else {
      sprite.visible = false;
    }
    rimGfx.clear();
    rimGfx.rect(AX - 3, AY - 3, AW + 6, 3)
      .rect(AX - 3, AY + AH, AW + 6, 3)
      .rect(AX - 3, AY, 3, AH)
      .rect(AX + AW, AY, 3, AH)
      .fill(look.rim);
  }

  function ellGfx(g, cx, cy, rx, ry, col, a) {
    for (var y = -ry; y < ry; y += 2) {
      var k = 1 - ((y + 1) * (y + 1)) / (ry * ry), hw = k > 0 ? Math.round(rx * Math.sqrt(k)) : 0;
      if (hw > 0) g.rect((cx - hw) | 0, (cy + y) | 0, hw * 2, 2);
    }
    g.fill({ color: col, alpha: a });
  }

  function deathPixi(ms) {
    var gfx = NEU.gfx, st = ensurePixi(gfx);
    st.worldContainer.visible = false;
    st.hudContainer.visible = false;
    st.stageSprite.visible = false;
    st.bgGfx.clear();
    st.deathContainer.visible = true;
    paintStagePixi(gfx, st.deathBgGfx, st.deathStageSprite, innerWidth, innerHeight);
    paintFramePixi(gfx, st.deathFieldGfx, st.deathArenaSprite, st.deathRimGfx);
    st.deathShim.beginFrame();
    var playing = dm.death ? dm.death(st.deathShim, px, py, ms, COL.soul) : (ms <= 1700);
    st.deathBurstLayer.removeChildren().forEach(function (c) { c.destroy({ children: true, context: true }); });
    if (playing && ms < 900) {
      if (NEU.fxBurstPixi && NEU.fxBurstPixi(st.deathBurstLayer, 'fxGigBoomV', px, py, ms / 900, 2.2)) {
        nearestSprites(st.deathBurstLayer);
      } else if (NEU.fxBurst) {
        NEU.fxBurst(st.deathShim, 'fxGigBoomV', px, py, ms / 900, 2.2);
      }
    }
    gfx.present('polt', cv);
    return playing;
  }

  function drawPixi(nowMs) {
    var gfx = NEU.gfx, st = ensurePixi(gfx), pixi = st.pixi;
    REDUCE_MOTION = liveReduced();
    st.deathContainer.visible = false;
    st.worldContainer.visible = true;
    st.hudContainer.visible = true;

    paintStagePixi(gfx, st.bgGfx, st.stageSprite, innerWidth, innerHeight);

    st.resetShake();
    var shook = NEU.juice ? NEU.juice.begin(st.shakeCtx, innerWidth, innerHeight) : false;
    st.worldContainer.setFromMatrix(st.getShakeMatrix());

    paintFramePixi(gfx, st.arenaFieldGfx, st.arenaSprite, st.arenaRimGfx);

    /* liveArena */
    var tt = REDUCE_MOTION ? 0 : t, W = AW | 0, H = AH | 0, i, x, y;
    var P = RAMPS[phase] || RAMPS[1], RA = NEU.roomArt;
    st.flameLayer.removeChildren().forEach(function (c) { c.destroy({ children: true, context: true }); });
    if (RA && RA.flamePixi) {
      for (i = 1; i <= 3; i += 2) {
        RA.flamePixi(st.flameLayer, AX + ((W * i / 4) | 0), AY + ((H * 0.30) | 0) - 8, 1, 3, nowMs, i, P.fl);
      }
    }

    var lg = st.arenaLiveGfx;
    lg.clear();
    if (phase === 2) {
      var fogBase = PHASE_LOOK[2].fog, fogTop = PHASE_LOOK[2].vignette;
      for (x = 0; x < W; x += 64) {
        y = H - 18 - (((Math.sin((x + tt * 8) * 0.03) + 1) * 4) | 0);
        lg.rect(AX + x, AY + y, Math.min(64, W - x), H - y);
      }
      lg.fill({ color: fogBase, alpha: 0.22 });
      for (var band = 0; band < 2; band++) {
        var base = H - (band ? 40 : 72), amp = band ? 5 : 8;
        for (x = 0; x < W; x += 16) {
          y = base + Math.round(Math.sin((x + tt * 8 * (band ? -1 : 1)) * 0.022 + band * 2) * amp);
          lg.rect(AX + x, AY + y, Math.min(16, W - x), H - y);
        }
        lg.fill({ color: fogTop, alpha: band ? 0.06 : 0.10 });
      }
      for (i = 0; i < 12; i++) {
        var rise = (tt * 20 + hsh(i, 1, 7) * 96) % 96;
        lg.rect(AX + ((hsh(i, 2, 7) * (W - 8)) | 0), AY + H - 12 - rise, 2, 6).fill({ color: '#C4FFF0', alpha: 0.5 * (1 - rise / 96) });
      }
    } else if (phase === 3) {
      for (i = 0; i < 9; i++) {
        var blen = 6 + ((((tt / 0.4) | 0) + i * 5) % 9);
        x = AX + 24 + ((hsh(i, 3, 9) * (W - 48)) | 0);
        lg.rect(x, AY, 2, blen).fill('#8C2F4A');
        lg.rect(x - 1, AY + blen, 4, 2).fill('#C0507A');
      }
    }

    /* bossAura */
    var auraCol = phase === 3 ? COL.red : phase === 2 ? COL.ecto : '#8AB4FF';
    var pulse = 0.9 + 0.1 * Math.sin(tt * 2.6);
    ellGfx(lg, bx, by + 44, 132, 42, auraCol, 0.10 * pulse);
    ellGfx(lg, bx, by + 44, 86, 27, PHASE_LOOK[phase] ? PHASE_LOOK[phase].rim : COL.ecto, 0.08 * pulse);

    /* drawVignette */
    var look = PHASE_LOOK[phase] || PHASE_LOOK[1], vw = 22;
    var va = REDUCE_MOTION ? 0.16 : 0.12 + 0.04 * Math.sin(t * 1.6);
    lg.rect(AX | 0, AY | 0, AW | 0, vw).fill({ color: look.vignette, alpha: va });
    lg.rect(AX | 0, AY + AH - vw | 0, AW | 0, vw).fill({ color: look.vignette, alpha: va });
    lg.rect(AX | 0, AY | 0, vw, AH | 0).fill({ color: look.vignette, alpha: va });
    lg.rect(AX + AW - vw | 0, AY | 0, vw, AH | 0).fill({ color: look.vignette, alpha: va });

    /* drawLegs */
    var pts: any[] = [];
    for (i = 0; i < legs.length; i++) pts.push(solveLeg(legs[i]));
    var LW = [11, 7, 2], LC = ['#0A0E14', '#2B3440', '#6A7A8C'], lk, lo, lp;
    for (lk = 0; lk < 3; lk++) {
      lo = lk === 2 ? -2 : 0;
      for (i = 0; i < pts.length; i++) {
        lp = pts[i];
        lg.moveTo(lp.hx | 0, (lp.hy + lo) | 0).lineTo(lp.kx | 0, (lp.ky + lo) | 0).lineTo(lp.fx | 0, (lp.fy + lo) | 0);
      }
      lg.stroke({ width: LW[lk], color: LC[lk], cap: 'square', join: 'miter' });
    }
    for (i = 0; i < pts.length; i++) {
      lp = pts[i];
      lg.rect((lp.kx - 8) | 0, (lp.ky - 8) | 0, 16, 16).fill('#0A0E14');
      lg.rect((lp.kx - 6) | 0, (lp.ky - 6) | 0, 12, 12).fill('#2B6A80');
      lg.rect((lp.kx - 4) | 0, (lp.ky - 4) | 0, 8, 8).fill('#7FE3FF');
      lg.rect((lp.kx - 4) | 0, (lp.ky - 4) | 0, 3, 3).fill('#E0FAFF');
      lg.rect((lp.fx - 9) | 0, (lp.fy + 3) | 0, 18, 5).fill({ color: '#000000', alpha: 0.35 });
      lg.rect((lp.fx - 7) | 0, (lp.fy - 7) | 0, 14, 14).fill('#0A0E14');
      lg.rect((lp.fx - 5) | 0, (lp.fy - 5) | 0, 10, 10).fill(legs[i].planted ? '#7FE3FF' : '#C4FFF0');
      lg.rect((lp.fx - 5) | 0, (lp.fy - 5) | 0, 4, 4).fill('#FFFFFF');
    }

    /* chains (pooled slots: never wiped, hidden when unused) */
    var chainUsed = 0;
    st.chainFallbackGfx.clear();
    if (phase !== 2) {
      var link = NEU.sheets && NEU.sheets.chain;
      var haveLink = !!(NEU.sheetReady && NEU.sheetReady(link));
      for (i = 0; i < hooks.length; i++) {
        var p1 = proj(bx, by + 40, bz), p2 = proj(hooks[i].x, hooks[i].y, 0);
        if (!haveLink) {
          st.chainFallbackGfx.moveTo(p1.x, p1.y).lineTo(p2.x, p2.y);
          continue;
        }
        var dx2 = p2.x - p1.x, dy2 = p2.y - p1.y;
        var len = Math.hypot(dx2, dy2);
        var ang = Math.atan2(dy2, dx2) - Math.PI / 2;
        var step = link.fh * 0.7;
        var n = Math.max(1, Math.min(24, (len / step) | 0));
        for (var s2 = 1; s2 <= n; s2++) {
          var t2 = s2 / (n + 1);
          pooledSheetPixi(st, st.chainPool, chainUsed++, st.chainLayer, 'chain', p1.x + dx2 * t2, p1.y + dy2 * t2, { scale: 0.7, rot: ang, now: nowMs });
        }
      }
      if (!haveLink) st.chainFallbackGfx.stroke({ width: 2, color: '#7FE3C4', alpha: 0.28 });
    }
    for (var ci = chainUsed; ci < st.chainPool.length; ci++) st.chainPool[ci].cont.visible = false;

    /* chargePath & fallback attackWarns */
    var tg = st.telegraphGfx;
    tg.clear();
    if (chargePath && warnAt) {
      var cp = chargePath, ramp = 1 - Math.max(0, warnAt - t) / 0.9;
      var ca = 0.25 + 0.6 * ramp;
      for (var j = 0; j <= 20; j++) {
        var u = j / 20;
        tg.rect((cp.x0 + (cp.x1 - cp.x0) * u - 2) | 0, (cp.y0 + (cp.y1 - cp.y0) * u - 2) | 0, 4, 4);
      }
      tg.fill({ color: COL.red, alpha: hazardBlinkOn() ? ca : ca * 0.45 });
    }
    if (!NEU.poltFx) for (var awi = 0; awi < attackWarns.length; awi++) {
      var ash = attackWarns[awi].shape, ap = REDUCE_MOTION ? 1 : (NEU.poltAtk && NEU.poltAtk.bump
        ? NEU.poltAtk.bump(attackWarns[awi].age / attackWarns[awi].life, 0, 0.08, 0.27, 0.75)
        : 1 - attackWarns[awi].age / attackWarns[awi].life);
      var apa = Math.max(0, ap);
      var awCol = phase === 3 ? COL.red : hazardCol();
      var lines = ash.lines && ash.lines.length ? ash.lines : [{ x: ash.x, y: ash.y, a: ash.a, len: ash.len || 200 }];
      for (var li = 0; li < lines.length; li++) {
        var ln = lines[li], x1 = ln.x + Math.cos(ln.a) * ln.len, y1 = ln.y + Math.sin(ln.a) * ln.len;
        var dots = Math.max(2, Math.min(24, (ln.len / 32) | 0));
        for (var s = 0; s <= dots; s++) {
          var uu = s / dots;
          tg.rect((ln.x + (x1 - ln.x) * uu - 1) | 0, (ln.y + (y1 - ln.y) * uu - 1) | 0, 2, 2);
        }
        tg.rect((ln.x - 2) | 0, (ln.y - 2) | 0, 4, 4);
      }
      tg.fill({ color: awCol, alpha: apa });
    }

    /* depth-sorted things: body, clone, hooks */
    st.actorsLayer.removeChildren(); /* pooled actor nodes detach; re-added in draw order below */
    var sheetIdx = 0, glowIdx = 0, tintIdx = 0, outlineIdx = 0, warnIdx = 0, fbIdx = 0;
    st.shadowGfx.visible = false;
    var things: any[] = [{ x: bx, y: by, z: bz, kind: 'body' }];
    if (clone) things.push({ x: clone.x, y: clone.y, z: 20, kind: 'clone' });
    hooks.forEach(function (h) { things.push({ x: h.x, y: h.y, z: 0, kind: 'hook', warn: h.warn }); });
    things.sort(function (a, b) { return a.z - b.z; });

    function addTintPixi(key, fr, col, al, x0, y0, s, alpha) {
      var tc = tinted(key, fr, col, al);
      if (!tc) return;
      var tTex = gfx.texture('polt/tint/' + key + '/' + fr + '/' + col + '/' + al, function () { return tc; });
      tTex.source.scaleMode = 'nearest';
      var tw = (tc.width * s) | 0, th = (tc.height * s) | 0;
      var bx0 = Math.round(x0) - (tw >> 1), by0 = Math.round(y0) - (th >> 1);
      var sp = st.tintPool[tintIdx++];
      if (!sp || sp.destroyed) { sp = new pixi.Sprite(); sp.__pooled = true; st.tintPool[tintIdx - 1] = sp; }
      sp.texture = tTex;
      sp.position.set(bx0, by0); sp.width = tw; sp.height = th; sp.alpha = alpha; sp.blendMode = 'normal'; sp.visible = true;
      st.actorsLayer.addChild(sp);
    }
    function addOutlinePixi(key, fr, col, x0, y0, s, alpha) {
      var tc = tinted(key, fr, col, 1);
      if (!tc) return;
      var tTex = gfx.texture('polt/tint/' + key + '/' + fr + '/' + col + '/1', function () { return tc; });
      tTex.source.scaleMode = 'nearest';
      var tw = (tc.width * s) | 0, th = (tc.height * s) | 0;
      var bx0 = Math.round(x0) - (tw >> 1), by0 = Math.round(y0) - (th >> 1);
      for (var oi = 0; oi < 4; oi++) {
        var sp = st.outlinePool[outlineIdx++];
        if (!sp || sp.destroyed) { sp = new pixi.Sprite(); sp.__pooled = true; st.outlinePool[outlineIdx - 1] = sp; }
        sp.texture = tTex;
        sp.position.set(bx0 + OFS[oi][0], by0 + OFS[oi][1]);
        sp.width = tw; sp.height = th; sp.alpha = alpha; sp.blendMode = 'normal'; sp.visible = true;
        st.actorsLayer.addChild(sp);
      }
    }

    things.forEach(function (o) {
      if (bossHidden && o.kind === 'body') return;
      var p = proj(o.x, o.y, o.z);
      var sc = Math.max(0.5, p.k);
      var bs = o.kind === 'hook' ? sc : sc * BOSS_SCALE;
      if (o.kind === 'hook') {
        var drewHook = pooledSheetPixi(st, st.sheetPool, sheetIdx++, st.actorsLayer, 'hook', Math.round(p.x), Math.round(p.y), {
          scale: sc * 0.8, frame: REDUCE_MOTION ? 0 : undefined, now: nowMs
        });
        if (!drewHook) {
          var hfb = pooledGfx(st, st.fallbackPool, fbIdx++);
          hfb.rect((p.x - 9 * sc) | 0, (p.y - 9 * sc) | 0, (18 * sc) | 0, (18 * sc) | 0)
            .fill(COL.ecto);
          st.actorsLayer.addChild(hfb);
        }
        if (o.warn) {
          var hg = pooledGfx(st, st.warnPool, warnIdx++);
          var r = 14, L = 6, x0 = (p.x - r) | 0, y0 = (p.y - r) | 0, x1 = (p.x + r) | 0, y1 = (p.y + r) | 0;
          hg.rect(x0, y0, L, 2).rect(x0, y0, 2, L)
            .rect(x1 - L, y0, L, 2).rect(x1 - 2, y0, 2, L)
            .rect(x0, y1 - 2, L, 2).rect(x0, y1 - L, 2, L)
            .rect(x1 - L, y1 - 2, L, 2).rect(x1 - 2, y1 - L, 2, L);
          var hdx = px - p.x, hdy = py - p.y, hd = Math.hypot(hdx, hdy) || 1;
          for (var hj = 2; hj <= 8; hj++)
            hg.rect((p.x + hdx / hd * hj * 12 - 1) | 0, (p.y + hdy / hd * hj * 12 - 1) | 0, 2, 2);
          hg.fill({ color: hazardCol(), alpha: hazardBlinkOn() ? 1 : 0.45 });
          st.actorsLayer.addChild(hg);
        }
        return;
      }

      var glows = phase >= 3 ? ['polterG1', 'polterG2'] : phase >= 2 ? ['polterG1'] : null;
      var w = 90 * bs, h = 150 * bs, bxp = Math.round(p.x), byp = Math.round(p.y);
      var fr = REDUCE_MOTION ? 0 : ((nowMs / 100) | 0) % 12;
      var isBody = o.kind === 'body';
      if (isBody) {
        var gy = AY + AH - 30, sh = 1 - Math.min(0.5, Math.abs(gy - byp) / 600);
        st.shadowGfx.clear();
        st.shadowGfx.rect(bxp - ((34 * bs * sh) | 0), gy - 2, (68 * bs * sh) | 0, 8)
          .rect(bxp - ((22 * bs * sh) | 0), gy, (44 * bs * sh) | 0, 4)
          .fill({ color: '#000000', alpha: 0.16 });
        st.shadowGfx.visible = true;
        st.actorsLayer.addChild(st.shadowGfx);
      }
      if (dm.glow) addGlowPooled(st, st.glowPool, glowIdx++, st.actorsLayer, bxp, byp, (o.kind === 'clone' ? 84 : 96) * bs, o.kind === 'clone' ? COL.red : COL.ecto, phase >= 2 ? 0.34 : 0.26);
      if (isBody && vuln > 0 && mode !== 'won') addOutlinePixi('polter', fr, VULN_COL, bxp, byp, bs, 1);
      if (o.kind === 'body' && glow > 0) addOutlinePixi('polter', fr, COL.red, bxp, byp, bs, Math.min(1, glow));
      if (isBody && NEU.poltFx) NEU.poltFx.drawFx(null, 'ghost', { reduced: REDUCE_MOTION, ghost: function (g) {
        var gp = proj(g.x, g.y, o.z);
        pooledSheetPixi(st, st.sheetPool, sheetIdx++, st.actorsLayer, 'polter', Math.round(gp.x), Math.round(gp.y), {
          scale: bs, alpha: g.a, frame: fr, now: nowMs
        });
      } });
      var drew = pooledSheetPixi(st, st.sheetPool, sheetIdx++, st.actorsLayer, 'polter', bxp, byp, {
        scale: bs, glowKeys: glows, frame: fr, now: nowMs
      });
      if (o.kind === 'clone' && drew) addTintPixi('polter', fr, COL.red, 0.5, bxp, byp, bs, 1);
      if (drew) return;
      var bfb2 = pooledGfx(st, st.fallbackPool, fbIdx++);
      bfb2.rect((p.x - w / 4) | 0, (p.y - h / 4) | 0, (w / 2) | 0, (h / 2) | 0)
        .fill(o.kind === 'clone' ? '#5A2A3E' : '#1E3A44')
        .rect((p.x - w / 4 + 4) | 0, (p.y - h / 4 + 4) | 0, (w / 2 - 8) | 0, (h / 2 - 8) | 0)
        .fill(o.kind === 'clone' ? COL.red : COL.ecto);
      st.actorsLayer.addChild(bfb2);
    });
    for (var su = sheetIdx; su < st.sheetPool.length; su++) st.sheetPool[su].cont.visible = false;
    for (var gu = glowIdx; gu < st.glowPool.length; gu++) st.glowPool[gu].visible = false;
    for (var tu = tintIdx; tu < st.tintPool.length; tu++) st.tintPool[tu].visible = false;
    for (var ou = outlineIdx; ou < st.outlinePool.length; ou++) st.outlinePool[ou].visible = false;
    for (var wu = warnIdx; wu < st.warnPool.length; wu++) st.warnPool[wu].visible = false;
    for (var fu = fbIdx; fu < st.fallbackPool.length; fu++) st.fallbackPool[fu].visible = false;

    /* VIP-02: shape-true warnings AFTER VFX and BEFORE bullets */
    if (NEU.poltFx && NEU.poltFx.drawFxPixi) {
      NEU.poltFx.drawFxPixi(st.warnLayer, 'warn', { phase: phase, compat: true,
        reduced: REDUCE_MOTION, compatCol: phase === 3 ? COL.red : COL.ectoHi });
    }

    /* bullets (pooled), biggest first so the smallest draws on top (P1-9) */
    var bfb = st.bulletFallbackGfx;
    bfb.clear();
    var bOrder = dm.drawOrder ? dm.drawOrder(bullets) : null;
    for (var di = 0; di < bullets.length; di++) {
      var b = bOrder ? bOrder[di] : di;
      var bl = bullets[b], sz = (bl.r * 2) | 0;
      var key = bl.k === 1 ? 'potentShot' : 'pShot';
      var slot = st.bulletPool[di];
      if (!slot) {
        slot = { glow: new pixi.Sprite(), shot: new pixi.Sprite() };
        slot.glow.blendMode = 'add';
        slot.shot.anchor.set(0.5, 0.5);
        st.bulletPool[di] = slot;
        st.bulletLayer.addChild(slot.glow, slot.shot);
      }
      var gr = Math.max(1, (bl.r * 4) | 0);
      slot.glow.texture = radialGlowTex(gfx, gr, bl.c);
      slot.glow.position.set((bl.x - gr) | 0, (bl.y - gr) | 0);
      slot.glow.alpha = 0.45;
      slot.glow.visible = true;

      var bsh = NEU.sheets && NEU.sheets[key], bim = bsh && NEU.sheetReady && NEU.sheetReady(bsh);
      if (bim) {
        var bTex = gfx.texture('shared/sheets/' + bsh.src + '/0/0/' + bsh.fw + '/' + bsh.fh, function () {
          var c = mkc(bsh.fw, bsh.fh);
          c.getContext('2d').drawImage(bim, 0, 0, bsh.fw, bsh.fh, 0, 0, bsh.fw, bsh.fh);
          return c;
        });
        bTex.source.scaleMode = 'nearest';
        slot.shot.texture = bTex;
        slot.shot.position.set(bl.x, bl.y);
        slot.shot.rotation = Math.atan2(bl.vy, bl.vx);
        slot.shot.visible = true;
      } else {
        slot.shot.visible = false;
        bfb.rect((bl.x - bl.r) | 0, (bl.y - bl.r) | 0, sz, sz).fill(bl.c);
      }
    }
    for (var bpIdx = bullets.length; bpIdx < st.bulletPool.length; bpIdx++) {
      st.bulletPool[bpIdx].glow.visible = false;
      st.bulletPool[bpIdx].shot.visible = false;
    }

    /* release glow & ghosts */
    var bp = proj(bx, by, bz);
    st.releaseGhostLayer.removeChildren(); /* pooled glow sprites detach; re-added below */
    var relIdx = 0;
    if (release > 0 && NEU.poltFx) {
      if (NEU.poltFx.glow && NEU.poltFx.glow.beginPixi) {
        var rg = NEU.poltFx.glow.beginPixi(innerWidth, innerHeight);
        if (rg) {
          NEU.poltFx.glow.drawPixi(rg, bp.x, bp.y, 64, 'ECTO', 4, 0.3);
          NEU.poltFx.glow.endPixi(st.releaseGlowLayer, innerWidth, innerHeight);
          st.releaseGlowLayer.visible = true;
        } else {
          st.releaseGlowLayer.visible = false;
        }
      } else {
        st.releaseGlowLayer.visible = false;
      }
      NEU.poltFx.drawFx(null, 'ghost', {
        ghost: function (gh) { addGlowPooled(st, st.releaseGlowPool, relIdx++, st.releaseGhostLayer, gh.x, gh.y, 32, '#7FE3C4', gh.a); },
        reduced: liveReduced()
      });
    } else {
      st.releaseGlowLayer.visible = false;
    }
    for (var ru = relIdx; ru < st.releaseGlowPool.length; ru++) st.releaseGlowPool[ru].visible = false;

    /* shared shaken calls */
    st.worldShim.beginFrame();
    if (dm.drawFlash) dm.drawFlash(st.worldShim, F, bp.x, bp.y, 48);
    if (mode !== 'won' && dm.drawFX) dm.drawFX(st.worldShim, F, inv);
    if (NEU.juice) NEU.juice.drawParts(st.worldShim, 1 / 60);
    if (NEU.juice) NEU.juice.end(st.shakeCtx, shook);

    /* unshaken overlay + HUD */
    st.hudShim.beginFrame();
    if (NEU.juice) NEU.juice.overlay(st.hudShim, innerWidth, innerHeight);

    var cr = st.closeRingGfx;
    cr.clear();
    if (seq && seq.f < TR_CLOSE) {
      var crLook = PHASE_LOOK[seq.to] || PHASE_LOOK[1], cu = seq.f / TR_CLOSE;
      var inset = cu * Math.min(AW, AH) * 0.5;
      var cx = AX + inset, cy = AY + inset, cw0 = AW - 2 * inset, ch0 = AH - 2 * inset;
      if (cw0 > 0 && ch0 > 0) {
        cr.rect(cx | 0, cy | 0, cw0 | 0, 3)
          .rect(cx | 0, cy + ch0 - 3 | 0, cw0 | 0, 3)
          .rect(cx | 0, cy | 0, 3, ch0 | 0)
          .rect(cx + cw0 - 3 | 0, cy | 0, 3, ch0 | 0)
          .fill({ color: crLook.vignette, alpha: 0.9 });
      }
    }
    if (dim > 0) cr.rect(0, 0, innerWidth, innerHeight).fill({ color: '#000000', alpha: dim });

    if (kit) kit.draw(st.hudShim);
    if (mode !== 'won' && dm.hud) dm.hud(st.hudShim, F, { w: innerWidth, h: innerHeight, AY: AY, AH: AH, name: BOSS_NAMES[phase],
      hp: bossHP, max: bossMax, ticks: PHASE_GATES.slice(1),
      php: hp, pmax: MAXHP, phase: phase });

    var hrg = st.hudRuleGfx;
    hrg.clear();
    var fLook = PHASE_LOOK[phase] || PHASE_LOOK[1];
    var fbw = dm.barW ? dm.barW(innerWidth) : 480;
    hrg.rect(((innerWidth - fbw) / 2) | 0, 30, fbw | 0, 2).fill({ color: fLook.hudFrame, alpha: 0.85 });

    var lt = plateLabel();
    if (running && lt) {
      var lbw = dm.barW ? dm.barW(innerWidth) : 480, lbx = ((innerWidth - lbw) / 2) | 0;
      var lw = measureTextW('32px "Pixelify Sans"', lt) || 160;
      hrg.rect((lbx + lbw - lw - 8) | 0, 50, (lw + 16) | 0, 40).fill({ color: '#000000', alpha: 0.85 });
      var pFill = lt === 'VULNERABLE' ? VULN_COL : COL.dim;
      st.plateText.text = lt;
      if (st.plateFill !== pFill) { st.plateText.style.fill = pFill; st.plateFill = pFill; }
      st.plateText.position.set(lbx + lbw, 57);
      st.plateText.scale.set(lw > innerWidth ? innerWidth / lw : 1, 1);
      st.plateText.visible = true;
    } else {
      st.plateText.visible = false;
    }

    st.phaseFlashGfx.clear();
    if (phaseFlash > 0 && !REDUCE_MOTION && !(NEU.juice && NEU.juice.flashCalm)) {
      var flCol = phase === 3 ? ((roleOf('bullet') && roleOf('bullet').core) || COL.red) : (fightRamp()[5] || COL.ectoHi);
      st.phaseFlashGfx.rect(0, 0, innerWidth, innerHeight).fill({ color: flCol, alpha: Math.min(0.7, phaseFlash / 0.4) });
    }

    st.cardLineGfx.clear();
    var cardUp = NEU.poltFx && mode === 'fight' && NEU.poltFx.cardOn();
    if (cardUp) {
      var cw = measureTextW('32px "Pixelify Sans"', BOSS_NAMES[phase] || '') + 32;
      st.cardLineGfx.rect(((innerWidth - cw) / 2) | 0, 52, cw | 0, 40).fill({ color: '#000000', alpha: 0.85 });
      if (NEU.poltFx.drawFxPixi) {
        st.cardLayer.visible = true;
        NEU.poltFx.drawFxPixi(st.cardLayer, 'card', { cx: innerWidth / 2, cy: 72, reduced: REDUCE_MOTION, pal: phase === 3 ? 'RED' : 'ECTO' });
      }
    } else {
      st.cardLayer.visible = false;
    }

    if (B.showHitboxes) {   /* P1-8: shared F3 hitbox overlay */
      lg.circle(px, py, PLAYER_R).stroke({ color: '#00FF00', width: 1 });
      lg.circle(bx, by, 22).stroke({ color: '#FF4444', width: 1 });
      if (clone) lg.circle(clone.x, clone.y, 22).stroke({ color: '#FF4444', width: 1 });
      for (i = 0; i < bullets.length; i++) lg.circle(bullets[i].x, bullets[i].y, bullets[i].r).stroke({ color: '#00FF00', width: 1 });
    }
    st.lineLayer.removeChildren().forEach(function (c) { c.destroy({ children: true, context: true }); });
    st.lineText.visible = false;
    if (line && !cardUp && nowMs - lineT < 5000) {
      var ty = (AY - 28) | 0;
      var hudTop = Math.min(AY + AH + 24, innerHeight - 52) | 0;
      if (ty + 16 > hudTop) ty = (hudTop - 16) | 0;
      if (ty < 32) ty = 32;
      if (NEU.glyph && NEU.glyph.compact()) {
        var gName = /hooks/i.test(line) ? 'open' : /another|one more/i.test(line) ? 'eyes' : 'warning';
        if (NEU.glyph.drawPixi) NEU.glyph.drawPixi(st.lineLayer, gName, AX, ty);
      } else {
        var maxLn = Math.min(AW, innerWidth);
        var measured = measureTextW('16px "Pixelify Sans"', line) || 400;
        var lnw = Math.min(AW, innerWidth, measured);
        st.cardLineGfx.rect(AX - 4, ty - 4, (lnw + 8) | 0, 24).fill({ color: '#000000', alpha: 0.85 });
        st.lineText.text = line;
        st.lineText.position.set(AX, ty);
        st.lineText.scale.set(measured > maxLn ? maxLn / measured : 1, 1);
        st.lineText.visible = true;
      }
    }
  }

  function draw(nowMs) {
    REDUCE_MOTION = liveReduced();          /* win() and close() also draw */
    if (!NEU.gfx) return;
    drawPixi(nowMs);
    NEU.gfx.present('polt', cv);
  }

  addEventListener('keydown', function (e) {
    if (wrap.hidden) return;
    if (e.key === 'F3') { if (B.f3) B.f3(e); return; }
    if (paused && ((NEU.menu && NEU.menu.active) || (NEU.settings && NEU.settings.open_))) return;   /* the pause panel owns the keys */
    if (e.key === 'Escape') {
      /* ESC opens the shared pause panel (CONTINUE / CONFIG / EXIT), like Scal's;
         without the menu — or off the fight — the confirmed exit stands. */
      if (e.repeat || document.getElementById('confirmExit')) { e.preventDefault(); return; }
      if (running && !dying && NEU.menu && NEU.menu.pause) { e.preventDefault(); pauseOpen(); return; }
      if (NEU.engine && NEU.engine.confirmExit) {
        NEU.engine.confirmExit('Polterghast', close);
      } else { close(); }
      return;
    }
    /* The win screen is over: z there must not reopen the fight and
       hand the kill out a second time. */
    if (dying && !e.repeat && (e.key === 'Enter' || e.key === 'z' || e.key === 'Z')) { e.preventDefault(); deathBufRetry = true; return; }

    if (!running && !dying && mode !== 'won' && (e.key === 'Enter' || e.key === 'z' || e.key === 'Z')) { e.preventDefault(); open(); return; }
    /* z strikes before the soul looks at the key (Enter only retries); x dashes.
       A held key's auto-repeat is not a strike. */
    var kk = running && kit && (e.key === 'z' || e.key === 'Z' || e.key === 'c' || e.key === 'C' ||
      (kit.stripOpen && (e.key === 'x' || e.key === 'X' || e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Up' || e.key === 'Down')));
    if (kk) {
      e.preventDefault();
      if (!e.repeat) { kit.hp = hp; kit.keydown(e.key); hp = Math.max(hp, kit.hp); }
      return;
    }
    if ((e.key === 'z' || e.key === 'Z') && running) { e.preventDefault(); if (!e.repeat) tryHit(); return; }
    if (running && dm.key(F, e)) { e.preventDefault(); return; }
    var n = dm.keyName(e);
    if (n) {
      dropAssistKeys();                    /* a real key ends assist ownership at once */
      keys[n] = true; e.preventDefault();
    }
  });
  addEventListener('keyup', function (e) {
    if (kit && running) kit.keyup(e.key);
    var n = dm.keyName(e); if (n) keys[n] = false;
  });
  /* A key let go outside the tab never sends keyup, so a Shift released
     there would leave the soul slow. Losing focus drops every held key. */
  /* Pause: hold the fight (update and timers) under the shared overlay
     panel; EXIT runs the same close() as leaving did. A hidden tab or a
     blur lands here too. */
  function pauseOpen() {
    if (!running || paused || dying || mode === 'won') return;
    paused = true; keys = {}; dropAssistKeys();
    if (NEU.menu && NEU.menu.pause) NEU.menu.pause({ name: 'Polterghast', overlay: true, resume: pauseClose,
      exit: function () { paused = false; close(); } });
    else paused = false;
  }
  function pauseClose() {
    if (!paused) return;
    paused = false; last = performance.now();
  }
  addEventListener('blur', function () { keys = {}; dropAssistKeys(); if (running) pauseOpen(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && running) pauseOpen(); });

  function open(opts?) {
    practice = !!((opts && (opts.practice || opts.rush)) || (NEU.rush && NEU.rush.armedFor && NEU.rush.armedFor('polt')));
    wrap.hidden = false;
    NEU.activeMinigame = 'polt';        /* the room underneath must not move or take Escape */
    document.body.classList.add('is-playing');
    if (NEU.quest) NEU.quest.lock(true);
    if (msg) msg.hidden = true;
    layout();
    B.open('polt'); if (practice && NEU.save && NEU.save.flag) NEU.save.flag('boss_entered', 0); MAXHP = B.playerHp(6); IFRAMES = B.iframes(dm.IFRAMES || 1.1);
    t = 0; lastHit = -1; hp = MAXHP; inv = 0; bullets = []; attackWarns.length = 0; attackFrameAcc = 0; keys = {}; dying = 0; release = 0; paused = false;
    autoN = 0; dropAssistKeys();
    moveIntent = null; bossHidden = false;
    seq = null; dim = 0;                   /* VIP-04: no bar/timer/blackout survives a replay */
    if (NEU.poltFx) { NEU.poltFx.clear(); NEU.poltFx.card(BOSS_NAMES[1]); }   /* replay starts with no stale warning */
    bossMax = B.hp(900); bossHP = bossMax; phase = 1; clone = null; mode = 'fight';
    if (NEU.cheat && NEU.cheat.startFrac) { bossHP = bossMax * NEU.cheat.startFrac; NEU.cheat.startFrac = 0; }
    phaseFlash = 0; phaseFlashes = 0; flashedPhase = 0;
    px = AX + AW / 2; py = AY + AH - 70;
    F = dm.fight(px, py);
    kit = NEU.kit ? NEU.kit.create({ F: F, box: kitBox, danmakuMovement: true, maxHp: MAXHP, healCd: B.healCd(30), noHeal: !B.heals(),
      theme: { rim: '#2E6F62', acc: '#7FE3C4', hot: '40,150,120', hotLine: '#7FE3C4', well: '#10302A', title: 'SOUL  ACTIONS' }, adapter: {
      targets: function () {
        bossTarget.x = bx; bossTarget.y = by; bossTarget.r = 22;
        var out = [bossTarget];
        if (clone) { cloneTarget.x = clone.x; cloneTarget.y = clone.y; cloneTarget.r = 22; out.push(cloneTarget); }
        return out;
      },
      damage: function (target, n) { tryHit(target, Math.max(1, Math.round(n / 6))); },
      hurtPlayer: function (n) { hitDead = hurtRaw(hitDx, hitDy, n); },
      sfx: function (n) { if (NEU.sfx && NEU.sfx[n]) NEU.sfx[n](); },
      phase: function () { return phase; }
    } }) : null;
    bx = AX + AW / 2; by = AY + 80; bz = 0;
    charging = 0; glow = 0; nextCharge = 5;
    warnAt = 0; chargePath = null; vuln = 0; sig = 0; sigDone = false;
    resetHooks();
    resetLegs();
    attachAttacks();
    if (NEU.poltAtk) NEU.poltAtk.start(phase, false);
    phaseWanted = 0; lastAttack = NEU.poltAtk ? NEU.poltAtk.current() : null;
    flashedPhase = 1; /* P0-52: open is not a phase change — no pulsePhase white flash on entry */
    dbgLog('polt.open', 'phase=1 flashes=' + phaseFlashes + ' pulse=none P0-52 palette=ECTO music=polt:1');
    dbgTr('polt open phase=1 flashes=' + phaseFlashes + ' palette=ECTO music=polt:1');
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('polt', 1);
    say('* something in the wall has been listening the whole time.');
    running = true; last = performance.now(); acc = 0; prevSnap = null;
    if (!NEU.kernel) requestAnimationFrame(stepFn);
    if (NEU.kernel) NEU.kernel.push('polt');
  }
  function close() {
    var status = document.getElementById('poltTell');
    if (status) status.textContent = '';
    running = false; dying = 0; release = 0; paused = false; B.close('polt');
    if (NEU.gfx) NEU.gfx.release('polt');
    resetPixi();
    if (NEU.kernel && NEU.kernel.current() === 'polt') NEU.kernel.pop();
    warnAt = 0; charging = 0; vuln = 0; sig = 0; chargePath = null;
    moveIntent = null; bossHidden = false;
    seq = null; dim = 0;
    stopRise();
    if (NEU.poltAtk) NEU.poltAtk.reset();
    phaseWanted = 0; lastAttack = null;
    attackWarns.length = 0;
    if (NEU.poltFx) NEU.poltFx.clear();
    if (NEU.music && NEU.music.bossPhase) NEU.music.bossPhase('polt', -1);
    dbgLog('polt.close', 'phase=' + phase + ' flashes=' + phaseFlashes + ' music=polt:-1');
    dbgTr('polt close phase=' + phase + ' flashes=' + phaseFlashes);
    if (NEU.activeMinigame === 'polt') NEU.activeMinigame = null;
    wrap.hidden = true;
    document.body.classList.remove('is-playing');
    if (NEU.quest) NEU.quest.lock(false);
    if (!(NEU.save && NEU.save.flagged('polt_dead')) && NEU.crack && NEU.crack.reset) {
      /* Left without killing him: put the crack back so the finale
         is still reachable. A permanent "opened" crack is a save
         that can never finish the game. */
      NEU.crack.reset();
    }
    if (NEU.rush && NEU.rush.afterClose) NEU.rush.afterClose('polt');
  }

  if (NEU.kernel) NEU.kernel.register('polt', {
    tick: function (dt) { stepFn(performance.now()); },
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'polt' ? NEU.gfx.snapshot() : cv; },
    open: open, close: close,
    running: function () { return running || !!dying || release > 0; }
  });

  NEU.polt = { open: open, close: close, win: win, finish: finish,
               /* B4 review surface: boss scale, arena depth and the
                  reduced-motion gate are observable from tests. */
               get scale() { return BOSS_SCALE; },
               /* live, not the load-time device query: the in-game switch
                  is authority and can flip between two frames. */
               get reduced() { return liveReduced(); },
               get maxBullets() { return MAX_BULLETS; },
               /* dodge-bot surface: the live shot list, not a copy. */
               get bullets() { return bullets; },
               /* the plate reads the same gate as tryHit. */
               get plate() { return running ? plateLabel() : null; },
               get palette() { return PAL; },
               get fx() { return NEU.poltFx ? NEU.poltFx.stats() : null; },
               get depth() { return { farWall: true, chains: true, aura: true }; },
               get running() { return running; },
               get paused() { return paused; }, get practice() { return practice; }, get hitboxes() { return B.showHitboxes; },
               get phase() { return phase; },
               get hp() { return bossHP; },
               get iframe() { return inv; },
               get php() { return hp; },
               get gates() { return PHASE_GATES.slice(); },
               /* VIP-04 phase-presentation proof surfaces */
               get names() { return BOSS_NAMES.slice(); },
               get look() { return PHASE_LOOK[phase]; },
               get dim() { return dim; },
               get signatureFrames() { return SIG_FRAMES; },
               get release() { return release; },
               get cine() { return cine; }, set cine(v) { cine = !!v; },
               get transition() {
                 return seq ? { f: seq.f, to: seq.to, stage: seq.stage, dim: dim } : null;
               },
               /* the player-damage funnel, so tests can drive one hit exactly */
               hit: function (dx, dy) { return hurt(dx, dy); },
               /* Replay tests use the same cooldown and phase checks as a weapon strike. */
               hurtBoss: function (n) { return tryHit(bossTarget, n); },
               /* test hook, Scal-style: advance the fixed-step sim directly */
               simulate: function (sec) { var n = Math.round(sec * 60), i; for (i = 0; i < n && running; i++) update(1 / 60); },
               get clone() { return !!clone; },
               get clonePos() { return clone ? { x: clone.x, y: clone.y } : null; },
               get hooks() { return hooks.length; },
               /* VIP-05 movement proof surfaces */
               get move() { return moveIntent; },
               get hidden() { return bossHidden; },
               /* what a renderer draws: the locked charge path, the punish window,
                  the signature, and each hook's telegraph */
               get state() {
                 return { vulnerable: vuln > 0, chargePath: chargePath, sig: sig > 0,
                          attack: NEU.poltAtk ? NEU.poltAtk.current() : null,
                          flashes: phaseFlashes, warns: attackWarns.length, shots: bullets.length,
                          stage: seq ? seq.stage : 'play', transition: !!seq, dim: dim,
                          hooks: hooks.map(function (h) { return { x: h.x, y: h.y, warn: !!h.warn }; }) };
               },
               /* the shared feel state (core/danmaku.js), for tests */
               get dying() { return !!dying; }, get deathFirst() { return deathFirst; }, get deathBuf() { return deathBufRetry; },
               /* the shared feel state (core/danmaku.js), for tests */
               get feel() { return F; } };
})();
