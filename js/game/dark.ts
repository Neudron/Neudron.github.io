/* dark.js — after the light goes.
   You hit a jammed light switch with a hammer and made it worse. Now you
   are inside it, in the dark.

   Two modes. 'dark' is the room you stand in: js/dark, loaded only when it
   is opened. 'walk' is what comes after its door: a small character on the
   REAL PAGE, so the cosmolight you have to reach is the actual button in
   the corner rather than a drawing of one. This file owns walk mode, the
   quest, the save and the room's lifetime.

   THE WALK CYCLE ADVANCES ON DISTANCE. Stepping on time makes the legs
   keep moving when you stop and slide when you change speed.  */

(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};
  function dbgLog(k,m){try{var D=NEU.debugger||(NEU.settings&&NEU.settings.debug);if(D&&D.log)D.log(k,m);}catch(e){}}

  var wrap = document.getElementById('dk');
  var cv: any   = document.getElementById('dkCanvas');
  if (!wrap || !cv) { NEU.dark = { open: function () {}, close: function () {} }; return; }
  var ctx = cv.getContext ? cv.getContext('2d') : null;
  if (!ctx) { NEU.dark = { open: function () {}, close: function () {} }; return; }

  var mode = 'dark';
  var running = false, last = 0, raf = 0, endless = false;
  var px = 0, py = 0, keys: any = {};
  var through = false, fixed = false;
  var face = 'down', walked = 0, moving = false;
  var routeUntil = 0, idleSince = 0, presence = 0;
  var rings = [];

  /* the errand so far: breakers left on, until reset(). An endless run never touches it. */
  var thrown = [false, false, false, false];
  var room = null, gen = 0, leaving = 0, warped = false;

  /* YOU is the youWalk sheet: one column per facing, one row per step,
     and the step is picked by distance (16 px each), never the clock. */
  var COL = { down: 0, up: 1, left: 2, right: 3 };
  function walkFrame(dist, mov) { return mov ? ((dist / 16) | 0) % 4 : 0; }

  /* the one textbox on the site, never a canvas copy of it */
  function say(s, cue?) { if (NEU.talk) NEU.talk([s], 'narr', cue); }

  function layout() {
    var dpr = 1;   /* pixel art, smoothing off: a 2x backing store is 4x the fill for nothing */
    cv.width = (innerWidth * dpr) | 0; cv.height = (innerHeight * dpr) | 0;
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
  addEventListener('resize', function () { if (running) layout(); });

  /* In walk mode the target is the real switch element, so its box is
     read from the DOM rather than stored — it is position:fixed, so
     this works at any scroll offset. */
  function swRect() {
    var el = document.getElementById('lightsToggle');
    return el ? el.getBoundingClientRect() : null;
  }
  function onSwitch(r?) {
    r = r || swRect();
    if (!r) return false;
    var m = 26;
    return px >= r.left - m && px <= r.right + m && py >= r.top - m && py <= r.bottom + m;
  }

  function fitSwitch() {
    var sr = swRect();
    if (!onSwitch(sr)) return;
    if (fixed) { say('it works. go on.', 'check'); return; }
    fixed = true;
    var scx = sr.left + sr.width / 2, scy = sr.top + sr.height / 2;
    ringAdd(scx, scy, '#5FF2FF', 8, 86, 360);
    ringAdd(scx, scy, '#C9A227', 12, 134, 540);
    if (NEU.juice) { NEU.juice.burst(scx, scy, 18, '#5FF2FF', 160); NEU.juice.burst(scx, scy, 26, '#C9A227', 210); NEU.juice.hit('large', { colour: '#FFE08A' }); }
    say('the clicker seats with a click. of course it does.', 'dock');
    if (NEU.sfx && NEU.sfx.snap) NEU.sfx.snap();
    if (NEU.fitClicker) NEU.fitClicker();
    setTimeout(function () { if (running && mode === 'walk') close(); }, 1500);
  }

  function interact() {
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    if (mode === 'walk') fitSwitch();
  }

  function step(now) {
    if (!running || mode !== 'walk') return;
    if (!NEU.kernel) raf = requestAnimationFrame(step);
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (NEU.juice && NEU.juice.frozen()) { draw(now); return; }

    var vx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    var vy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (vx && vy) { vx *= 0.7071; vy *= 0.7071; }
    moving = !!(vx || vy);

    /* Vertical wins ties so diagonal movement picks one sprite rather
       than flickering between two every frame. */
    if (vy < 0) face = 'up'; else if (vy > 0) face = 'down';
    else if (vx < 0) face = 'left'; else if (vx > 0) face = 'right';

    var ox = px, oy = py;
    px = Math.min(Math.max(px + vx * 210 * dt, 12), innerWidth - 12);
    py = Math.min(Math.max(py + vy * 210 * dt, 12), innerHeight - 12);
    if (moving) { idleSince = now; presence = 0; }
    else if (now - idleSince > 6000) {
      var reducedMotion = !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced());
      presence = reducedMotion ? 1 : Math.min(1, (now - idleSince - 6000) / 5000);
    }
    /* walked = distance really moved, so walls stop the legs */
    var mv = Math.hypot(px - ox, py - oy);
    walked += mv; moving = mv > 0.01;
    draw(now);
  }

  var CYAN = '#5FF2FF';

  /* hollow square at screen point (x,y), half-size hs, bar thickness t */
  function frameRects(x, y, hs, t, emit) {
    var s = hs * 2;
    emit(x - hs, y - hs, s, t); emit(x - hs, y + hs - t, s, t);
    emit(x - hs, y - hs, t, s); emit(x + hs - t, y - hs, t, s);
  }
  /* D5/D6: shockwave; oldest drops at 8 */
  function ringAdd(x, y, col, r0, r1, dur) {
    if (rings.length >= 8) rings.shift();
    rings.push({ x: x, y: y, col: col, t0: performance.now(), dur: dur, r0: r0, r1: r1 });
  }

  var pixiCanvasIds = new WeakMap(), pixiNextId = 0;
  function pixi2d(container) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var matrix = new DOMMatrix(), stack = [], path = null;
    var c: any = {
      fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1,
      imageSmoothingEnabled: false,
      save: function () {
        stack.push({ m: matrix, f: c.fillStyle, s: c.strokeStyle, a: c.globalAlpha, lw: c.lineWidth });
        matrix = DOMMatrix.fromMatrix(matrix);
      },
      restore: function () {
        var st = stack.pop();
        if (!st) return;
        matrix = st.m; c.fillStyle = st.f; c.strokeStyle = st.s; c.globalAlpha = st.a; c.lineWidth = st.lw;
      },
      translate: function (x, y) { matrix.translateSelf(x, y); },
      scale: function (sx, sy) { matrix.scaleSelf(sx, sy); },
      rotate: function (a) { matrix.rotateSelf(a * 180 / Math.PI); },
      fillRect: function (x, y, w, h) {
        if (!w || !h) return;
        var shape = new pixi.Graphics().rect(x, y, w, h).fill({ color: c.fillStyle, alpha: c.globalAlpha });
        shape.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        container.addChild(shape);
      },
      beginPath: function () { path = null; },
      arc: function (x, y, r) { path = { x: x, y: y, r: r }; },
      stroke: function () {
        if (!path) return;
        var shape = new pixi.Graphics().circle(path.x, path.y, path.r).stroke({ color: c.strokeStyle, alpha: c.globalAlpha, width: c.lineWidth });
        shape.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        container.addChild(shape);
      },
      drawImage: function (img, x, y, w, h) {
        if (!img || !img.width || !img.height) return;
        var id = pixiCanvasIds.get(img);
        if (id === undefined) { id = ++pixiNextId; pixiCanvasIds.set(img, id); }
        var tex = gfx.texture('dark/tmp/' + id, function () { return img; });
        tex.source.scaleMode = 'nearest';
        var sp = new pixi.Sprite(tex);
        sp.position.set(x, y);
        if (w !== undefined && h !== undefined) { sp.width = w; sp.height = h; }
        sp.alpha = c.globalAlpha;
        var grp = new pixi.Container();
        grp.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        grp.addChild(sp);
        container.addChild(grp);
      }
    };
    return c;
  }
  function drawFigurePixi(parent, sx, sy) {
    if (NEU.sheetDrawPixi && NEU.sheetDrawPixi(parent, 'youWalk', sx, sy,
        { frame: walkFrame(walked, moving), col: COL[face], scale: 2 })) {
      var added = parent.children[parent.children.length - 1];
      if (added && added.children && added.children[0] && added.children[0].texture)
        added.children[0].texture.source.scaleMode = 'nearest';
      return;
    }
    if (NEU.engine && NEU.engine.drawPlayer) NEU.engine.drawPlayer(pixi2d(parent), sx, sy, face, walked, moving, false, 2);
  }
  function drawDashedPixi(g, x0, y0, x1, y1, dash, gap, width, col, alpha, offset) {
    var dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len <= 0) return;
    var ux = dx / len, uy = dy / len, step = dash + gap;
    var d = -(((offset || 0) % step + step) % step);
    while (d < len) {
      var a = Math.max(0, d), b = Math.min(len, d + dash);
      if (b > a) g.moveTo(x0 + ux * a, y0 + uy * a).lineTo(x0 + ux * b, y0 + uy * b);
      d += step;
    }
    g.stroke({ color: col, width: width, alpha: alpha });
  }
  function drawRingsPixi(g, now) {
    for (var i = rings.length - 1; i >= 0; i--) {
      var R = rings[i], k = (now - R.t0) / R.dur;
      if (k >= 1) { rings.splice(i, 1); continue; }
      if (k < 0) continue;
      var r = R.r0 + (R.r1 - R.r0) * (1 - Math.pow(1 - k, 3));
      var al = 1 - k;
      frameRects(R.x | 0, R.y | 0, r | 0, 3, function (rx, ry, rw, rh) {
        if (rw > 0 && rh > 0) g.rect(rx, ry, rw, rh).fill({ color: R.col, alpha: al });
      });
    }
  }
  function promptPixi(stage, x, y, col?) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var color = col || CYAN;
    var key = (NEU.keys ? NEU.keys.label('z') : 'z').toUpperCase();
    var compact = !!(NEU.glyph && NEU.glyph.compact());
    var tex = gfx.texture('dark/prompt/' + color + '/' + key + '/' + (compact ? 1 : 0), function () {
      var c = document.createElement('canvas');
      c.width = 200; c.height = 40;
      var g = c.getContext('2d');
      if (g) {
        g.fillStyle = color;
        g.font = '16px "Pixelify Sans"';
        g.textAlign = 'center';
        var cx = 100, cy = 26;
        if (compact) {
          g.strokeStyle = color;
          var width = Math.ceil(g.measureText(key).width) + 8;
          g.strokeRect(Math.round(cx - width / 2), Math.round(cy - 16), width, 20);
          g.fillText(key, cx, cy);
        } else g.fillText('press ' + key, cx, cy);
      }
      return c;
    });
    tex.source.scaleMode = 'nearest';
    var sp = new pixi.Sprite(tex);
    sp.position.set(Math.round(x - 100), Math.round(y - 26));
    stage.addChild(sp);
  }
  function draw(now) {
    if (!NEU.gfx) return;
    var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('dark');
    var w = innerWidth, h = innerHeight;
    stage.removeChildren().forEach(function (child) { child.destroy({ children: true, context: true }); });
    var shook = NEU.juice ? NEU.juice.begin(ctx, w, h) : false;
    var tr = ctx.getTransform();
    var world = new pixi.Container();
    world.setFromMatrix(new pixi.Matrix(tr.a, tr.b, tr.c, tr.d, tr.e, tr.f));
    stage.addChild(world);

    var r = swRect();
    var wg = new pixi.Graphics();
    if (r && now < routeUntil) {
      drawDashedPixi(wg, px, py, r.left + r.width / 2, r.top + r.height / 2, 5, 7, 2, '#D8C8FF', 0.68, 0);
    }
    if (r) {
      var on = onSwitch(r);
      var bcol = on ? CYAN : '#C9A227';
      var wal = on ? 0.94 : (0.36 + 0.14 * Math.sin(now / 380));
      wg.rect((r.left - 8) | 0, (r.top - 8) | 0, (r.width + 16) | 0, 3).fill({ color: bcol, alpha: wal });
      wg.rect((r.left - 8) | 0, (r.bottom + 5) | 0, (r.width + 16) | 0, 3).fill({ color: bcol, alpha: wal });
      wg.rect((r.left - 8) | 0, (r.top - 8) | 0, 3, (r.height + 16) | 0).fill({ color: bcol, alpha: wal });
      wg.rect((r.right + 5) | 0, (r.top - 8) | 0, 3, (r.height + 16) | 0).fill({ color: bcol, alpha: wal });
      var redM = !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced());
      var ins = redM ? 0 : on ? 4 : 2 - 2 * Math.cos(now * 2 * Math.PI / 700), mcx = r.left + r.width / 2, mcy = r.top + r.height / 2;
      var mids = [[mcx, r.top - 8, 0, 1], [mcx, r.bottom + 8, 0, -1], [r.left - 8, mcy, 1, 0], [r.right + 8, mcy, -1, 0]];
      for (var mi = 0; mi < 4; mi++) {
        var M4 = mids[mi], bx4 = M4[0] + M4[2] * ins, by4 = M4[1] + M4[3] * ins;
        wg.poly([bx4 + M4[2] * 6, by4 + M4[3] * 6, bx4 - M4[3] * 3, by4 + M4[2] * 3, bx4 + M4[3] * 3, by4 - M4[2] * 3]).fill({ color: bcol, alpha: wal });
      }
    }
    if (presence > 0) {
      var calmW = !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced());
      var ghostX = px - 74 + (calmW ? 0 : presence * 34);
      wg.ellipse(ghostX, py - 4, 15 + 7 * presence, 28).fill({ color: '#8B78A8', alpha: 0.34 * presence });
    }
    world.addChild(wg);
    var wrg = new pixi.Graphics();
    wrg.blendMode = 'add';
    drawRingsPixi(wrg, now);
    world.addChild(wrg);
    drawFigurePixi(world, px | 0, py | 0);
    /* show the wax-free clicker glinting in your hand as you carry it to #lightsToggle */
    if (through && !fixed) {
      var cg = new pixi.Graphics();
      var redC = !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced());
      var bobC = redC ? 0 : Math.sin(now / 220) * 1.5;
      var cx = (px + (face === 'left' ? -15 : 15)) | 0, cy = (py - 8 + bobC) | 0;
      cg.rect(cx - 4, cy - 5, 8, 10).fill({ color: '#1b1628', alpha: 0.95 });
      cg.rect(cx - 3, cy - 4, 6, 8).fill({ color: '#efe8ff', alpha: 1 });
      cg.rect(cx - 2, cy - 2, 4, 4).fill({ color: CYAN, alpha: redC ? 0.9 : 0.72 + 0.28 * Math.sin(now / 180) });
      world.addChild(cg);
    }
    if (NEU.juice) { NEU.juice.drawParts(pixi2d(world), 1 / 60); NEU.juice.end(ctx, shook); NEU.juice.overlay(ctx, w, h); }
    if (onSwitch(r)) promptPixi(stage, px | 0, (py - 40) | 0);
    gfx.present('dark', cv);
  }

  /* ── the room ──────────────────────────────────────────────────────
     gen voids a load that nobody waits for any more, so the dark is never
     open twice, even when close() arrives while the import is running. */
  function drop() {
    gen++; warped = false; clearTimeout(leaving);
    if (room) { var r = room; room = null; r.close(); }
  }
  function load() {
    var mine = ++gen, deep = endless;
    var alive = function () { return mine === gen; };
    import((window as any).__NEU_DARK3D_URL__ || '/js/dark/index.js').then(function (m) {
      return alive() ? m.open({
        hosted: !!NEU.kernel, endless: deep, thrown: deep ? null : thrown.slice(), alive: alive,
        found: function () { if (!deep && NEU.quest) NEU.quest.mark('greydoor'); },
        breaker: function (n, on) { if (deep) return; thrown = on; if (NEU.quest) NEU.quest.bump('answers', n); },
        through: function () { give(); leaving = setTimeout(function () { if (running && mode === 'dark') toWalk(); }, 1200); },
        exit: close,
        lost: function () { if (alive()) fail('context lost'); }
      }) : null;
    }).then(function (r) {
      if (!r) return;
      if (!alive()) return r.close();
      room = r;
      if (warped) { warped = false; r.warp(); }
    }).catch(function (e) { if (alive()) fail(e); });
  }
  function give() {
    if (through) return;
    through = true;
    if (NEU.quest) NEU.quest.mark('clicker');
    if (NEU.grantClicker) NEU.grantClicker();
  }
  /* no chunk or no WebGL: never a dead end */
  function fail(e) {
    console.warn('dark: the room will not open', e);
    if (endless) { close(); say('the dark will not open tonight.'); return; }
    if (NEU.quest) { NEU.quest.mark('greydoor'); NEU.quest.bump('answers', 4); }   /* or the log asks for them forever */
    give();
    toWalk('the wall lets you out early. something small is in your hand.');
  }

  function name(e) {
    var k = e.key;
    if (k === 'ArrowLeft'  || k === 'a' || k === 'A') return 'left';
    if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'right';
    if (k === 'ArrowUp'    || k === 'w' || k === 'W') return 'up';
    if (k === 'ArrowDown'  || k === 's' || k === 'S') return 'down';
    return null;
  }
  addEventListener('keydown', function (e) {
    if (wrap.hidden || room) return;   /* the room has its own keys and its own pause */
    if (e.key === 'Escape') { if (e.repeat) e.preventDefault(); else close(); return; }
    if (e.key === 'z' || e.key === 'Z' || e.key === 'e' || e.key === 'E') { e.preventDefault(); interact(); return; }
    var n = name(e); if (n) { keys[n] = true; e.preventDefault(); }
  });
  addEventListener('keyup', function (e) {
    if (wrap.hidden) return;
    var n = name(e); if (n) keys[n] = false;
  });
  addEventListener('blur', function () { keys = {}; });

  /* Out of the door and onto the page, still driving the character. */
  function toWalk(line?) {
    drop();
    mode = 'walk';
    wrap.classList.add('is-walk');
    px = innerWidth / 2; py = innerHeight * 0.46;
    routeUntil = performance.now() + 6000;
    idleSince = performance.now(); presence = 0;
    face = 'up'; walked = 0;
    if (running && !NEU.kernel) { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(step); }
    say(line || 'you are back on the page. the switch is where you left it.');
  }

  function open(opts?) {
    if (running) return;                 /* chip-spam / double-click must not stack a second room */
    endless = !!(opts && opts.endless);
    mode = 'dark';
    routeUntil = 0; idleSince = performance.now(); presence = 0; rings.length = 0;
    wrap.classList.remove('is-walk');
    wrap.hidden = false;
    NEU.activeMinigame = 'dark';        /* the room underneath must not move or take Escape */
    document.body.classList.add('is-playing');
    layout();
    keys = {}; moving = false; running = true; last = performance.now();
    /* Only the story run is an objective. Marking 'smash' from the
       library would tick a step you never earned. */
    if (NEU.quest) { if (!endless) NEU.quest.mark('smash'); NEU.quest.lock(true); }
    if (NEU.kernel) NEU.kernel.push('dark');
    dbgLog('dark','start scene=dark endless='+(endless?1:0));
    /* reopen on the page, not in a room already walked through */
    if (!endless && through && !fixed) toWalk(); else load();
  }
  function close() {
    if (running) dbgLog('dark','end scene=dark endless='+(endless?1:0)+' mode='+mode);
    if (!NEU.kernel) cancelAnimationFrame(raf);   /* close+reopen inside one frame must not run two loops */
    if (endless && room && NEU.save) NEU.save.best('dark', room.sim.you.walked);   /* metres */
    drop();
    if (NEU.gfx) NEU.gfx.release('dark');
    if (NEU.kernel && NEU.kernel.current() === 'dark') NEU.kernel.pop();
    running = false;
    endless = false;
    wrap.hidden = true;
    if (NEU.activeMinigame === 'dark') NEU.activeMinigame = null;
    document.body.classList.remove('is-playing');
    if (NEU.quest) NEU.quest.lock(false);
  }

  /* Replay resets the errand: a kept `through`/`fixed` makes the second
     blackout unescapable. */
  function reset() {
    mode = 'dark';
    through = false; fixed = false; thrown = [false, false, false, false];
    routeUntil = 0; idleSince = 0; presence = 0;
    walked = 0; face = 'down';
    wrap.classList.remove('is-walk');
  }

  NEU.dark = {
    open: open, close: close, reset: reset, interact: interact,
    get mode() { return mode; },
    /* dev: every breaker on and you at the door, which is right the fortieth time */
    warp: function () {
      if (!running) open();
      if (mode !== 'dark' || endless) return;
      thrown = [true, true, true, true];
      if (NEU.quest) NEU.quest.bump('answers', 4);
      if (room) room.warp(); else warped = true;
    },
    warpSw: function () {
      if (mode !== 'walk') toWalk();
      var r = swRect();
      if (r) { px = r.left + r.width / 2; py = r.top + r.height / 2; }
    },
    get running() { return running; },
    get paused() { return !!(room && room.paused); },
    get endless() { return endless; },
    get thrown() { return thrown.slice(); },
    get through() { return through; },
    get fixed() { return fixed; }
  };
  if (NEU.kernel) NEU.kernel.register('dark', {
    tick: function (dt) { if (!running) return; if (mode === 'walk') step(performance.now()); else if (room) room.tick(dt / 1000); },
    open: open, close: close,
    snapshot: function () { if (mode === 'dark') return room ? room.snapshot() : cv; return NEU.gfx && NEU.gfx.mounted === 'dark' ? NEU.gfx.snapshot() : cv; },
    running: function () { return running; }
  });

})();
