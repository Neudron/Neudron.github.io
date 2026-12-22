/* cart.js — the mine ride after the painting. Four rails, oncoming
   carts, gaps you jump. Kernel scene "cart". One 60 Hz frame per step. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  function dbgLog(k,m){try{var D=NEU.debugger||(NEU.settings&&NEU.settings.debug);if(D&&D.log)D.log(k,m);}catch(e){}}
  var STEP = 1 / 60, RIDE = 4500, MID = 2250, HOLE = 48, HIT = 18, TELE = 30, AIR = 36, RAIL = 27;
  var EV = [], CLEAR, overlay, canvas, ctx;
  var live = false, reduced = false;
  var spk = [], leanX = 0, rideSparkT = 0;
  var frames, lane, jumpN, dead, done, phase, holeN, checkpoint, cpLane, sparks, dust, held, sent;
  var deathT, respT, respLane, respFrames, deathLane, deathKind, respX, respY;

  (function () {
    var f = 180, n = 0, cartLane = 1;
    while (f < 4380) {
      if (n % 3 === 2) EV.push({ f: f, kind: 'gap' });
      else {
        EV.push({ f: f, kind: 'cart', lane: cartLane % 4 });
        cartLane++;
      }
      f += 186;
      n++;
    }
  })();

  function buildClear() {
    var rec = [], cursor = 0, here = 1, i, ev, dir;
    function emit(at, key) {
      var gap = (at - 1) - cursor;
      if (gap > 0) rec.push([gap, '']);
      rec.push([1, key]);
      cursor = at;
    }
    for (i = 0; i < EV.length; i++) {
      ev = EV[i];
      if (ev.kind === 'cart' && ev.lane === here) {
        dir = here < 3 ? 'down' : 'up';
        emit(ev.f - TELE, dir);
        here += dir === 'down' ? 1 : -1;
      } else if (ev.kind === 'gap') emit(ev.f - 10, 'jump');
    }
    if (cursor < RIDE + HOLE) rec.push([RIDE + HOLE - cursor, '']);
    return rec;
  }
  CLEAR = buildClear();

  function motion() {
    reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function deathLen() { return reduced ? 40 : 66; }
  function respawnLen() { return reduced ? 28 : 48; }
  function reset() {
    frames = 0; lane = 1; jumpN = 0; dead = false; done = false;
    phase = 'ride'; holeN = 0; checkpoint = false; cpLane = 1;
    sparks = 0; dust = []; spk = []; leanX = 0; rx = laneX(1); rideSparkT = 0; sent = false;
    deathT = 0; respT = 0; respLane = 1; respFrames = 0;
    deathLane = 1; deathKind = ''; respX = 0; respY = 0;
    held = { up: false, down: false, jump: false };
  }
  function ensure() {
    overlay = document.getElementById('cart');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'cart';
      overlay.className = 'cart';
      overlay.hidden = true;
      canvas = document.createElement('canvas');
      canvas.id = 'cartCanvas';
      canvas.width = 480;
      canvas.height = 270;
      var hint = document.createElement('p');
      hint.className = 'cart__hint';
      hint.innerHTML = '<span class="glyph__copy">lanes </span><span class="glyph__shape" aria-hidden="true">↔</span> <span data-k="a"></span>/<span data-k="d"></span>/←→  <span class="glyph__copy">jump </span><span class="glyph__shape" aria-hidden="true">↑</span> <span data-k="z"></span>/<span data-k="e"></span>/<span data-k="w"></span>/space/↑';
      overlay.appendChild(canvas);
      overlay.appendChild(hint);
      document.body.appendChild(overlay);
    }
    if (!(NEU.gfx && NEU.gfx.mounted === 'cart')) canvas = document.getElementById('cartCanvas');
    ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null; img = null;
    if (ctx) ctx.imageSmoothingEnabled = false;
  }
  function keyString() {
    var s = '';
    if (keys.up) s += 'up ';
    if (keys.down) s += 'down ';
    if (keys.jump) s += 'jump ';
    return s;
  }
  function shift(dir) {
    lane += dir;
    sparks++;
    leanX = dir * 2;
    for (var q = 0; q < 6; q++) spk.push({ x: lx(lane) - dir * 14, y: 220, vx: dir * (1 + q * 0.4), vy: -2 - (q % 3), life: 18 });
    if (NEU.juice) {
      NEU.juice.burst(240, 190, 10, '#ffb040', 160);
      NEU.juice.hit('small', { dx: dir, dy: 0 });
    }
  }
  function die(kind) {
    dead = true;
    jumpN = 0;
    phase = 'dying';
    deathT = 0;
    deathLane = lane;
    deathKind = kind || 'cart';
    respFrames = checkpoint ? MID : 0;
    respLane = checkpoint ? cpLane : 1;
    if (NEU.juice) {
      NEU.juice.hit('medium', { dx: 0, dy: 1 });
      if (NEU.juice.burst) NEU.juice.burst(lx(lane), 176, 14, '#FFC46A', 180);
    }
  }
  function finish() {
    phase = 'done';
    done = true;
    if (sent) return;
    sent = true;
    if (NEU.save) NEU.save.flag('cart_done', 1);
    if (NEU.elevator && typeof NEU.elevator.open === 'function') NEU.elevator.open();
  }
  /* ── the picture: look-cart.ts casts the tunnel into a pixel buffer, this shows it ── */
  var img = null, buf, plate, plateG, dirty = 0, rx = -65, cost = 0, late = false;
  function hs(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function laneX(i) { return (i - 1.5) * 130; }
  function lx(i) { return Math.round(240 + laneX(i) / 1.385); }
  /* No pixel buffer (an odd canvas) means no picture; the ride itself still runs. */
  function canPaint() {
    if (img) return true;
    if (!ctx || !NEU.cartLook || !ctx.createImageData || !ctx.putImageData) return false;
    img = ctx.createImageData(480, 270);
    if (!img || !img.data || !img.data.buffer) { img = null; return false; }
    buf = new Uint32Array(img.data.buffer);
    plate = document.createElement('canvas'); plate.width = 480; plate.height = 270; plateG = plate.getContext('2d');
    return true;
  }
  /* What the tunnel shows now. Reduced motion: the tunnel stands still in long
     cuts and what comes at you moves in quarter steps. */
  function view() {
    var K = NEU.cartLook, sc = reduced ? Math.floor(frames * K.V / 64) * 64 : (frames + holeN) * K.V, carts = [], pits = [], hot = [false, false, false, false], i, ev, d, z, k;
    var y = 186, x = 240 + rx / K.CART, alpha = 1, fade = 0;
    for (i = 0; i < EV.length; i++) {
      ev = EV[i]; d = ev.f - frames;
      if (d > 0 && d <= RAIL && ev.kind === 'cart') hot[ev.lane] = true;
      if (d < -40 || d > 420) continue;
      if (reduced) d = Math.ceil(d / 38) * 38;
      if (ev.kind === 'gap') { z = sc + K.CART + d * K.V; pits.push([z, z + HIT * K.V]); }
      else if (d <= 200 && d > -9) carts.unshift({ lane: ev.lane, z: K.CART + d * K.REACH });
    }
    if (jumpN > 0) y -= reduced ? 18 : Math.round(30 * Math.sin(Math.PI * (AIR - jumpN) / AIR));
    if (phase === 'dying') {
      k = Math.min(1, deathT / deathLen());
      if (!reduced) { x += Math.round(k * k * (deathLane < 1 ? -12 : 12)); y += Math.round(k * k * (deathKind === 'gap' ? 64 : 40)); }
      alpha = Math.max(0.35, 1 - k * 0.65);
      fade = (deathT - (deathLen() - 18)) / 18;
    } else if (phase === 'respawn') {
      k = 1 - Math.pow(1 - Math.min(1, respT / respawnLen()), 3);
      x = Math.round(respX + (lx(respLane) - respX) * k); y = Math.round(respY + (186 - respY) * k);
      fade = 1 - respT / 18;
    } else if (phase === 'hole' || phase === 'done') {   /* off the end of the line, into the night */
      if (holeN > 11) y += Math.round((holeN - 11) * (holeN - 11) * 0.14);
      fade = phase === 'done' ? 1 : (holeN - (HOLE - 18)) / 18;
    }
    return { sc: sc, lane: rx, x: Math.round(x), y: y, hot: hot, carts: carts, pits: pits, turn: reduced ? 0 : frames >> 2, alpha: alpha, lean: reduced ? 0 : leanX, sparks: reduced ? null : spk, dust: reduced ? null : dust, fade: Math.max(0, Math.min(1, fade)), still: reduced };
  }
  function draw() {
    var gfx = NEU.gfx, n = dirty || 1, t, shook, stage, tex;
    if (!canPaint() || !NEU.cartLook.bake()) return;
    dirty = 0;
    t = performance.now();
    NEU.cartLook.render(buf, view());
    plateG.putImageData(img, 0, 0);
    ctx.drawImage(plate, 0, 0);
    shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(ctx, 480, 270) : false;
    if (shook) ctx.drawImage(plate, 0, 0);   /* over the still copy, so no edge shows */
    if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(ctx, STEP * n);
    if (shook) NEU.juice.end(ctx, shook);
    cost += (performance.now() - t - cost) * 0.1;
    if (!gfx) return;
    stage = gfx.root('cart');
    tex = gfx.texture('cart/frame', function () { return canvas; });
    if (!stage.children.length) stage.addChild(new gfx.pixi.Sprite(tex));
    tex.source.update();
    gfx.present('cart', canvas);
  }
  /* once per screen frame; a slow machine gets every other one */
  function show() {
    if (!dirty) return;
    if (cost > 9 && (late = !late)) return;
    draw();
  }
  function getState() {
    var g = [], i;
    for (i = 0; i < EV.length; i++) {
      if (EV[i].kind === 'cart' && frames >= EV[i].f - TELE && frames < EV[i].f) g.push(EV[i].lane);
    }
    return {
      t: frames / 60, frames: frames, lane: lane, jumping: jumpN > 0,
      dead: dead, done: done, phase: phase, checkpoint: checkpoint,
      glints: g, dust: dust.length, sparks: sparks, hole: phase === 'hole' || phase === 'done'
    };
  }
  function open() {
    if (live) close();
    ensure();
    motion();
    reset();
    if (NEU.save) NEU.save.flag('cart_mid', null);
    live = true;
    overlay.hidden = false;
    if (NEU.keys && NEU.keys.refresh) NEU.keys.refresh();
    NEU.activeMinigame = 'cart';
    document.body.classList.add('is-playing');
    if (NEU.kernel) NEU.kernel.push('cart');
    dbgLog('cart','open scene=cart');
    dirty = 1;
    return true;
  }
  function close() {
    if (!live && (!overlay || overlay.hidden)) return;
    if (live) dbgLog('cart','close scene=cart phase='+phase);
    live = false;
    if (NEU.gfx) NEU.gfx.release('cart');
    if (overlay) overlay.hidden = true;
    if (NEU.activeMinigame === 'cart') NEU.activeMinigame = null;
    document.body.classList.remove('is-playing');
    if (NEU.kernel && NEU.kernel.current() === 'cart') NEU.kernel.pop();
  }
  function deathStep() {
    deathT++;
    if (deathT >= deathLen()) startRespawn();
  }
  function startRespawn() {
    frames = respFrames;
    lane = respLane;
    rx = laneX(lane);
    jumpN = 0;
    held = { up: false, down: false, jump: false };
    phase = 'respawn';
    respT = 0;
    respX = lx(deathLane);
    respY = 186 + (reduced ? 0 : 54);
  }
  function respawnStep() {
    respT++;
    if (respT >= respawnLen()) {
      phase = 'ride';
      dead = false;
    }
  }
  function step(dt, input?) {
    var up, down, jp, i, ev, p;
    if (!live) return null;
    /* ponytail: one fixed 60 Hz frame; kernel tick slices real time. */
    if (arguments.length < 2) input = keyString();
    if (phase === 'done') return getState();
    if (phase === 'hole') {
      holeN++;
      if (reduced || holeN >= HOLE) finish();
      dirty++;
      return getState();
    }
    if (phase === 'dying') {
      deathStep();
      dirty++;
      return getState();
    }
    if (phase === 'respawn') {
      respawnStep();
      dirty++;
      return getState();
    }
    dead = false;
    frames++;
    up = input.indexOf('up') >= 0;
    down = input.indexOf('down') >= 0;
    jp = input.indexOf('jump') >= 0;
    if (up && !held.up && lane > 0) shift(-1);
    if (down && !held.down && lane < 3) shift(1);
    if (jp && !held.jump && jumpN <= 0) jumpN = AIR;
    held.up = up; held.down = down; held.jump = jp;
    if (jumpN > 0) jumpN--;
    if (leanX) leanX += leanX > 0 ? -1 : 1;
    rx += (laneX(lane) - rx) * 0.34;   /* the rules use the lane at once; the eye follows */
    if (Math.abs(rx - laneX(lane)) < 2) rx = laneX(lane);
    if (!reduced && jumpN <= 0 && ++rideSparkT >= 5) {
      rideSparkT = 0;
      var sideS = (frames & 1) ? 1 : -1;
      var wX = lx(lane) + sideS * 18;
      spk.push({ x: wX, y: 223, vx: sideS * (0.9 + hs(frames, 1, 88) * 1.4), vy: -1.4 - hs(frames, 2, 88) * 1.2, life: 13 });
    }
    for (i = spk.length - 1; i >= 0; i--) {
      p = spk[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.5;
      if (--p.life <= 0) spk.splice(i, 1);
    }
    if (frames % 8 === 0) {
      if (dust.length > 40) dust.shift();
      dust.push({ x: lx(lane) + 23 + ((frames * 17) % 60) - 30, y: 70 + (frames * 13) % 110, life: 36 });
    }
    for (i = dust.length - 1; i >= 0; i--) {
      p = dust[i];
      p.y += 1; p.x -= 1; p.life--;
      if (p.life <= 0) dust.splice(i, 1);
    }
    for (i = 0; i < EV.length; i++) {
      ev = EV[i];
      if (frames < ev.f || frames >= ev.f + HIT) continue;
      if (ev.kind === 'cart' && ev.lane === lane) { die('cart'); break; }
      if (ev.kind === 'gap' && jumpN <= 0) { die('gap'); break; }
    }
    if (!dead && !checkpoint && frames >= MID) {
      checkpoint = true;
      cpLane = lane;
      if (NEU.save) NEU.save.flag('cart_mid', { t: 37.5, lane: lane });
    }
    if (!dead && frames >= RIDE) {
      phase = 'hole';
      holeN = 0;
      if (reduced) finish();
    }
    dirty++;
    return getState();
  }
  /* P2-4: fixed stepping comes from the kernel accumulator; the frozen
     (hit-stop) gate stays here, redraw without advancing the sim. The
     tunnel is baked a piece per step behind a black screen; the ride waits. */
  var stepper = null;
  function fixedStep(dt) {
    if (canPaint() && !NEU.cartLook.bake()) { dirty++; return; }
    if (NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) { dirty++; return; }
    step(dt);
  }
  function tick(dtMs) {
    if (!live) return;
    if (!stepper) stepper = NEU.kernel && NEU.kernel.createStepper ? NEU.kernel.createStepper() : null;
    if (!stepper) fixedStep(STEP);
    else stepper.advance(dtMs, fixedStep);
    show();
  }
  function replay(recording) {
    var old = NEU.kernel ? NEU.kernel.stack.slice() : null;
    var i, j, pair, st, framesN = 0, deaths = 0, was = false, stop = false, cleared;
    open();
    for (i = 0; i < recording.length && !stop; i++) {
      pair = recording[i];
      for (j = 0; j < pair[0] && !stop; j++) {
        st = step(STEP, pair[1]);
        framesN++;
        if (st.dead && !was) deaths++;
        was = st.dead;
        if (st.done) stop = true;
      }
    }
    cleared = !!(st && st.done);
    close();
    if (old && NEU.kernel) {
      NEU.kernel.stack.length = 0;
      for (i = 0; i < old.length; i++) NEU.kernel.stack.push(old[i]);
    }
    return { cleared: cleared, deaths: deaths, frames: framesN };
  }
  var keys = { up: false, down: false, jump: false };
  function onKey(e) {
    var routed, k, kk, down;
    if (!live) return;
    routed = (NEU.keys && NEU.keys.route) ? NEU.keys.route(e.key, {}) : { to: e.key, swallow: false };
    if (routed.swallow) return;
    k = routed.to;
    kk = k.length === 1 ? k.toLowerCase() : k;
    down = e.type === 'keydown';
    if (kk === 'a' || k === 'ArrowLeft') { keys.up = down; e.preventDefault(); }
    else if (kk === 'd' || k === 'ArrowRight') { keys.down = down; e.preventDefault(); }
    else if (kk === 'z' || kk === 'e' || kk === 'w' || k === ' ' || k === 'Spacebar' || k === 'ArrowUp') { keys.jump = down; e.preventDefault(); }
    else if (down && k === 'Escape') close();
  }
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  NEU.cart = {
    open: open, close: close, step: step, replay: replay,
    get state() { return live ? getState() : null; },
    get running() { return live; },
    view: view,
    events: EV,
    CLEAR: CLEAR
  };
  if (NEU.kernel) {
    if (!stepper && NEU.kernel.createStepper) stepper = NEU.kernel.createStepper();
    NEU.kernel.register('cart', {
    tick: tick, fixed: true, step: fixedStep, render: show, stepper: stepper, open: open, close: close,
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'cart' ? NEU.gfx.snapshot() : canvas; },
    running: function () { return live; }
    });
  }
})();
