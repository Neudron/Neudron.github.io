/* wing-eyes.js — the lab's third wing: the twins' observatory. Lenses, mirrors, things that look back. Lane L3 owns it.
   Top row runs east (colours, mirrors, searchlights), bottom row comes home (hunt, dome, warden); the shutter is under the door. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine, G = NEU.gauntlet;
  if (!E || !E.register || !G) return;
  var W = 150, H = 60, g: string[][] = [], x, y;
  for (y = 0; y < H; y++) { g.push([]); for (x = 0; x < W; x++) g[y].push('#'); }
  function carve(x0, y0, x1, y1, ch?) { for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) g[j][i] = ch || '.'; }
  function block(x0, y0, w, h) { carve(x0, y0, x0 + w - 1, y0 + h - 1, '#'); }

  carve(1, 8, 10, 19); carve(11, 12, 16, 15);                                   /* entrance hall */
  carve(17, 7, 46, 20); block(24, 7, 2, 10); block(31, 11, 2, 10); block(38, 7, 2, 10); /* a: the two colours, a zigzag */
  carve(47, 12, 53, 15);
  carve(54, 4, 79, 23); block(65, 12, 4, 4);                                    /* b: the mirror room */
  [[59, 8], [73, 8], [59, 18], [73, 18]].forEach(function (p) { block(p[0], p[1], 2, 2); });
  carve(80, 12, 89, 15); carve(82, 3, 88, 7); carve(84, 8, 85, 11, ',');        /* ',' looks like wall and is not */
  carve(90, 6, 140, 21); block(100, 6, 2, 9); block(111, 13, 2, 9); block(122, 6, 2, 9);   /* c: the searchlights */
  [[95, 15], [106, 10], [117, 15], [129, 11], [129, 16]].forEach(function (p) { block(p[0], p[1], 2, 2); });
  carve(136, 22, 139, 35);
  carve(112, 36, 141, 55);                                                      /* d: the hunt */
  [[118, 40], [132, 40], [118, 49], [132, 49]].forEach(function (p) { block(p[0], p[1], 3, 3); });
  carve(102, 44, 111, 47);
  for (y = 32; y <= 58; y++) for (x = 75; x <= 101; x++) if ((x - 88) * (x - 88) + (y - 45) * (y - 45) <= 178) g[y][x] = '.';   /* e: the dome */
  carve(64, 44, 74, 47);
  for (y = 31; y <= 58; y++) for (x = 22; x <= 63; x++) if (Math.min(x - 22, 63 - x) + Math.min(y - 31, 58 - y) >= 7) g[y][x] = '.';   /* the warden */
  carve(22, 40, 24, 43); carve(9, 40, 21, 43); carve(5, 20, 8, 43);             /* the way home */

  var TAU = Math.PI * 2;
  function wrap(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
  var TONE = { move: 'orange', still: 'green' };

  /* a pane of coloured light crossing the room. Unlike c.sheet the side is chosen, so two colours never meet on you */
  function* pane(c, rule, from, v, dir?) {
    var q = c.q, hor = dir !== 'y';
    c.sfx(rule === 'move' ? 'twins/glint-orange' : 'twins/glint-green', 0.8);
    var h = c.hz({ k: 'zone', skin: 'field', rule: rule, tone: TONE[rule], x: hor ? (from > 0 ? q.x0 : q.x1) : q.cx, y: hor ? q.cy : (from > 0 ? q.y0 : q.y1), w: hor ? 26 : q.w, h: hor ? q.h : 26, warn: 36, on: Math.ceil((hor ? q.w : q.h) / v), off: 6 });
    yield 36; if (hor) h.vx = v * from; else h.vy = v * from; yield h.on;
  }
  /* the path of one ray through a room of mirrors. pillars = they reflect too (only for a still shot: a turning one would jump) */
  function trace(c, x, y, a, n, pillars) {
    var q = c.q, out: any[] = [], wall = function (u, v) { return pillars && c.w.solid(u, v); };
    for (var i = 0; i < n; i++) {
      out.push([x, y, a]);
      var dx = Math.cos(a) * 6, dy = Math.sin(a) * 6;
      for (var k = 0; k < 400; k++) {
        var nx = x + dx, ny = y + dy, ox = wall(nx, y) || nx < q.x0 + 2 || nx > q.x1 - 2, oy = wall(x, ny) || ny < q.y0 + 2 || ny > q.y1 - 2;
        if (ox || oy || wall(nx, ny)) { if (ox) a = Math.PI - a; if (oy) a = -a; if (!ox && !oy) a += Math.PI; break; }
        x = nx; y = ny;
      }
    }
    return out;
  }
  function beams(c, L, o, on) {
    return L.map(function (p) { return c.hz({ k: 'beam', skin: 'laser', rule: o.rule || 'any', tone: o.rule ? TONE[o.rule] : 'red', x: p[0], y: p[1], a: p[2], len: 2400, w: 11, warn: o.warn, on: on, off: 10, driven: !!o.va }); });
  }
  /* one still shot off n mirrors: the whole path shows first */
  function* shot(c, f, a, n, warn) {
    f.a = a; c.set(f, 'aim'); beams(c, trace(c, f.x, f.y, a, n, true), { warn: warn }, 16); c.sfx('beam/charge', 0.4);
    yield warn; c.set(f, 'fire'); f.kick = 1; c.sfx('beam/start', 0.5); c.shake(0.15); yield 16; c.set(f, 'idle');
  }
  /* a laser that turns about its lens and folds off the walls; flip = ticks before it turns back */
  function* mirrors(c, f, o) {
    var n = o.n || 3, a = o.a, s = 1;
    var L = beams(c, trace(c, f.x, f.y, a, n, false), o, o.dur);
    c.sfx('beam/charge', 0.5); c.set(f, 'aim');
    yield* c.over(o.warn + o.dur, function (_, i) {
      if (i === o.warn) { c.sfx('beam/start', 0.5); c.shake(0.2); c.set(f, 'fire'); }
      if (o.flip && i % o.flip === 0) s = -s;
      if (i > o.warn) a += o.va * s;
      f.a = a;
      trace(c, f.x, f.y, a, n, false).forEach(function (p, k) { L[k].x = p[0]; L[k].y = p[1]; L[k].a = p[2]; });
    });
    c.set(f, 'idle');
  }
  /* an eye that sweeps a cone of light and only shoots what it sees: pillars are the answer */
  function* watch(c, f, o) {
    var seen = 0, t = o.ph || 0;
    f.spread = c.d(0.25, 0.42); f.len = o.len || c.d(420, 620);
    for (;;) {
      t++; f.a = o.base + Math.sin(t * o.rate) * o.swing;
      if (o.rail) f.x = o.x0 + Math.sin(t * 0.008) * o.rail;
      var F = c.w.F, hit = Math.hypot(F.x - f.x, F.y - f.y) < f.len && Math.abs(wrap(Math.atan2(F.y - f.y, F.x - f.x) - f.a)) < f.spread && c.w.sees(f.x, f.y);
      seen = hit ? seen + 1 : Math.max(0, seen - 2);
      f.glow = Math.min(1, seen / 16); f.st = hit ? 'aim' : 'idle';
      if (seen >= Math.round(c.d(22, 5))) {
        var a = c.lead(f.x, f.y, 30, 0.5), warn = Math.round(c.d(48, 36));
        f.a = a; f.st = 'fire'; c.sfx('ares/lock', 0.5);
        c.hz({ k: 'beam', skin: 'laser', x: f.x, y: f.y, a: a, w: c.d(16, 24), warn: warn, on: 16, off: 10 });
        if (c.w.hard > 0.6) { c.hz({ k: 'beam', skin: 'laser', x: f.x, y: f.y, a: a - 0.24, w: 16, warn: warn, on: 16, off: 10 }); c.hz({ k: 'beam', skin: 'laser', x: f.x, y: f.y, a: a + 0.24, w: 16, warn: warn, on: 16, off: 10 }); }
        for (var j = 0; j < Math.round(c.d(0, 12)); j++) { if (c.w.sees(f.x, f.y)) c.shot(f.x, f.y, c.lead(f.x, f.y, 6.5, j % 2) + c.r.range(-0.16, 0.16), c.d(5, 6.8), { tone: 'gold', skin: 'laser' }); f.kick = 1; yield 3; }
        yield Math.max(1, warn - Math.round(c.d(0, 12)) * 3); c.sfx('beam/start', 0.4); f.kick = 1; c.shake(0.15);
        if (c.w.hard > 0.2) for (var i = -4; i <= 4; i++) c.shot(f.x, f.y, a + i * 0.17 + 0.08, c.d(2.2, 4.4), { tone: 'gold' });
        yield Math.round(c.d(60, 14)); seen = 0; f.glow = 0; f.st = 'idle';
      }
      yield;
    }
  }
  /* a flower that breathes: petals fly out, stop, and come home through the middle */
  function bloom(c, x, y, k, n, v, o?) {
    var a0 = c.r.range(0, TAU);
    for (var i = 0; i < n; i++) {
      var a = i / n * TAU, sp = v * (0.5 + 0.5 * Math.abs(Math.cos(k * a / 2))), ux = Math.cos(a0 + a), uy = Math.sin(a0 + a);
      c.shot(x, y, a0 + a, sp, { ax: -ux * sp / 130, ay: -uy * sp / 130, ...o });
    }
    c.sfx('pulse/push', 0.7); c.burst(x, y, 6);
  }
  /* two hunters fire down two crossing lines at once */
  function* pincer(c, foes) {
    if (c.w.hard > 0.5) foes.forEach(function (f) { c.burstRing(f.x, f.y, { gaps: 3, v: c.d(2, 4) }); });
    var L = foes.map(function (f) { var a = c.lead(f.x, f.y, 5, 0.6); c.hz({ k: 'beam', skin: 'light', tone: f.tone, x: f.x, y: f.y, a: a, w: 16, warn: 40, on: 0 }); return [f, f.x, f.y, a]; });
    c.sfx('ares/lock', 0.5); yield 40;
    for (var i = 0; i < Math.round(c.d(4, 8)); i++) { L.forEach(function (p) { p[0].kick = 1; for (var j = -3; j <= 3; j++) if (!j || c.w.hard > 0.5) c.shot(p[1], p[2], p[3] + j * 0.16, c.d(4, 6), { tone: p[0].tone }); }); c.sfx('ares/laser', 0.3); yield 5; }
  }
  /* a great eye draws its lane, then crosses the room along it */
  function* dash(c, f) {
    var a = c.lead(f.x, f.y, 11, 0.6), warn = Math.round(c.d(54, 40));
    c.set(f, 'aim'); f.a = a; c.sfx('twins/glint-' + (f.tone === 'green' ? 'green' : 'orange'), 0.7);
    var h = c.hz({ k: 'beam', skin: 'light', tone: f.tone, x: f.x, y: f.y, a: a, w: 80, warn: warn + 1, on: 0 });
    yield* c.over(warn, function (u) { f.glow = u; h.x = f.x; h.y = f.y; });
    c.set(f, 'charge'); c.sfx('ares/dash', 0.7);
    var b = c.hz({ k: 'orb', skin: 'spark', tone: f.tone, x: f.x, y: f.y, r: 40, driven: true, cull: 0 }), v = c.d(10, 14), max = c.w.ray(f.x, f.y, a, 1500) - 44;
    for (var d = 0, i = 0; d < max; d += v, i++) {
      f.x += Math.cos(a) * v; f.y += Math.sin(a) * v; b.x = f.x; b.y = f.y;
      if (i % Math.round(c.d(4, 2)) === 0) { c.shot(f.x, f.y, a + Math.PI / 2, 0.01, { ax: Math.cos(a + Math.PI / 2) * 0.03, ay: Math.sin(a + Math.PI / 2) * 0.03, tone: f.tone }); c.shot(f.x, f.y, a - Math.PI / 2, 0.01, { ax: Math.cos(a - Math.PI / 2) * 0.03, ay: Math.sin(a - Math.PI / 2) * 0.03, tone: f.tone }); }
      yield;
    }
    b.dead = true; f.glow = 0; c.set(f, 'stun'); c.shake(0.35); c.sfx('thanatos/slam', 0.4); c.burst(f.x, f.y, 10, 'shard', a + Math.PI);
    yield 24; c.set(f, 'idle');
  }
  function* glide(c, f, tx, ty, n) {
    var x0 = f.x, y0 = f.y, p = c.at(tx, ty);
    c.set(f, 'move');
    yield* c.over(n, function (u) { var e = u * u * (3 - 2 * u); f.x = x0 + (p.x - x0) * e; f.y = y0 + (p.y - y0) * e; f.a = Math.atan2(c.p.y - f.y, c.p.x - f.x); });
    c.set(f, 'idle');
  }
  function trade(c, A, B) { var t = A.tone; A.tone = B.tone; B.tone = t; c.sfx('twins/glint-green', 0.5); c.burst(A.x, A.y, 8, 'spark', 0, A.tone); c.burst(B.x, B.y, 8, 'spark', 0, B.tone); }
  function ruleOf(f) { return f.tone === 'green' ? 'still' : 'move'; }

  var chambers = [
    /* a. orange spares what moves, green spares what stands */
    { id: 'a', rect: [17, 7, 46, 20], goal: 'cross', out: [45, 11, 46, 16], back: { x: 14, y: 13, face: 'right' }, tone: 'orange',
      run: function* (c) {
        /* hardest only: two eyes throw bone bolts, which mean the same to a walker and a stander */
        if (c.w.hard > 0.6) [[28, 7], [35, 20]].forEach(function (p) { c.foe({ k: 'turret', x: p[0], y: p[1], look: 'gaze', tone: 'white', every: 0.3, shots: 6, v: 3.8, fan: 3, blind: true }); });
        c.go(pane(c, 'move', -1, c.d(3, 5.4))); yield Math.round(c.d(260, 60)); c.go(pane(c, 'still', -1, c.d(3, 5.4))); yield Math.round(c.d(260, 60));
        for (var i = 0; ; i++) {
          var from = (i >> 3) & 1 ? 1 : -1;
          c.go(pane(c, i % 2 ? 'still' : 'move', from, c.d(3.6, 5.4)));
          if (i % 4 === 3) { yield 40; c.go(pane(c, 'move', from, c.d(3.6, 5.4))); }
          yield Math.round(c.d(100, 44));
        }
      } },
    /* b. one laser, many mirrors */
    { id: 'b', rect: [54, 4, 79, 23], goal: 'hold', back: { x: 50, y: 13, face: 'right' }, tone: 'red',
      foes: [{ k: 'prop', x: 66, y: 11, look: 'lens', a: -1.3 }, { k: 'prop', x: 67, y: 16, look: 'lens', a: 1.8 }],
      run: function* (c) {
        var A = c.w.foes[0], B = c.w.foes[1], i;
        yield* shot(c, A, -2.5, 3, 100); yield 40;
        for (i = 0; i < 5; i++) { var f = i % 2 ? B : A; yield* shot(c, f, c.aim(f.x, f.y) + c.r.range(-0.12, 0.12), Math.round(c.d(3, 5)), Math.round(c.d(56, 40))); yield Math.round(c.d(50, 16)); }
        yield* mirrors(c, A, { a: -1.9, va: c.d(0.0026, 0.0048), n: 3, warn: 70, dur: 500 });
        yield 40;
        c.go(mirrors(c, B, { a: 2.4, va: -c.d(0.0022, 0.004), n: 3, warn: 60, dur: 600, flip: 260 }));
        for (i = 0; i < 4; i++) { yield 130; if (c.w.hard > 0.2) c.go(shot(c, A, c.aim(A.x, A.y), 2, Math.round(c.d(60, 44)))); }
        yield 160;
      } },
    /* c. it shoots only what it sees */
    { id: 'c', rect: [90, 6, 140, 21], goal: 'cross', out: [136, 20, 139, 21], back: { x: 87, y: 13, face: 'right' }, tone: 'red',
      foes: [[96, 6], [106, 21], [116, 6], [128, 21], [134, 6]].map(function (p) { return { k: 'prop', x: p[0], y: p[1], look: 'gaze' }; }),
      run: function* (c) {
        if (c.w.hard > 0.6) [[103, 21], [119, 21]].forEach(function (p) { c.foe({ k: 'prop', x: p[0], y: p[1], look: 'gaze' }); });
        c.w.foes.forEach(function (f, i) {
          c.go(watch(c, f, { base: f.y > c.q.cy ? -Math.PI / 2 : Math.PI / 2, swing: i ? 1.15 : 0.8, rate: i ? c.d(0.014, 0.026) : 0.012, ph: i * 90, rail: i === 4 ? 96 : 0, x0: f.x }));
        });
        for (;;) yield 600;
      } },
    /* d. two that flank */
    { id: 'd', rect: [112, 36, 141, 55], goal: 'hold', back: { x: 137, y: 33, face: 'down' }, tone: 'violet',
      foes: [{ k: 'hunter', x: 115, y: 38, look: 'stalker', tone: 'violet', brain: false, speed: 3, range: 190, every: 0.7 },
        { k: 'hunter', x: 138, y: 53, look: 'stalker', tone: 'red', brain: false, speed: 3, range: 190, every: 0.7 }],
      run: function* (c) {
        var A = c.w.foes[0], B = c.w.foes[1];
        c.w.foes.forEach(function (f) { f.o = { ...f.o, every: c.d(0.9, 0.3), v: c.d(2.7, 5.4) }; });
        if (c.w.hard > 0.6) c.w.tokens = 2;
        yield 40; c.w.spawn(c.hunter(A), 'foe'); yield 520;
        c.w.spawn(c.hunter(B), 'foe'); yield 700;
        for (var i = 0; i < 7; i++) { c.go(pincer(c, [A, B])); yield Math.round(c.d(190, 46)); }
        yield 60;
      } },
    /* e. flowers under the dome */
    { id: 'e', rect: [75, 32, 101, 58], goal: 'hold', back: { x: 105, y: 45, face: 'left' }, tone: 'violet',
      foes: [{ k: 'prop', x: 88, y: 45, look: 'lily' }],
      run: function* (c) {
        var f = c.w.foes[0], p = { x: f.x, y: f.y }, i;
        yield* c.tell(p.x, p.y, 44, 50); bloom(c, p.x, p.y, 3, 36, 2.2); yield 200;
        for (i = 0; i < 4; i++) { c.set(f, 'fire'); bloom(c, p.x, p.y, i % 2 ? 5 : 4, Math.round(c.d(40, 100)), c.d(2.6, 4.4)); if (c.w.hard > 0.5) c.wave(p.x, p.y, { gaps: 4, v: c.d(2, 4) }); yield Math.round(c.d(150, 80)); }
        yield 60; c.set(f, 'idle');
        for (i = 0; i < 4; i++) {
          var a = i * TAU / 4;
          c.go(c.braid({ x: p.x + Math.cos(a) * 370, y: p.y + Math.sin(a) * 370, a: a + Math.PI, dur: 260, amp: 0.55, n: c.w.hard > 0.5 ? 3 : 2, v: c.d(2, 4) }));
          yield Math.round(c.d(170, 110));
        }
        yield 140;
        c.go(c.spiral({ x: p.x, y: p.y, arms: 2, dur: 780, every: Math.round(c.d(12, 7)), flip: 20 }));
        for (i = 0; i < 4; i++) { yield 190; c.set(f, 'fire'); bloom(c, p.x, p.y, 6, Math.round(c.d(30, 70)), c.d(2.4, 4), { tone: 'gold' }); }
        yield 110;
      } },
    /* the warden: a pair of great eyes that trade colours and dash. It burns out by itself */
    { id: 'w', rect: [22, 31, 63, 58], goal: 'hold', back: { x: 69, y: 45, face: 'left' }, tone: 'orange',
      foes: [{ k: 'prop', x: 34, y: 38, look: 'bigeye', tone: 'orange' }, { k: 'prop', x: 51, y: 38, look: 'bigeye', tone: 'green' }],
      onClear: function (api) { api.flag('x_core_eyes', 1); api.say(['the great eyes close.', 'somewhere a shutter lifts. the way home is short.'], 'narr'); },
      run: function* (c) {
        var A = c.w.foes[0], B = c.w.foes[1], i;
        function* open(f) { yield* c.tell(f.x, f.y, 44, 60); c.burst(f.x, f.y, 14); c.shake(0.3); }
        c.go(open(A)); yield* open(B);
        /* 1: one looks, the other crosses */
        for (i = 0; i < 5; i++) {
          var d = i % 2 ? B : A, s = i % 2 ? A : B;
          c.set(s, 'fire'); c.go(pane(c, ruleOf(s), s.x < c.q.cx ? 1 : -1, c.d(6, 9.5))); yield 40;
          if (c.w.hard > 0.6) c.burstRing(s.x, s.y, { gaps: 3 });
          yield* dash(c, d); yield Math.round(c.d(60, 20));
          if (i % 2) trade(c, A, B);
        }
        /* 2: each takes a side and throws its colour round the mirrors */
        c.go(glide(c, A, 26, 45, 60)); yield* glide(c, B, 59, 45, 60);
        for (i = 0; i < 3; i++) {
          var m = i % 2 ? B : A, o = i % 2 ? A : B;
          c.go(mirrors(c, m, { a: (i % 2 ? Math.PI : 0) - 0.9, va: c.d(0.005, 0.013), n: 3, warn: 50, dur: 170, rule: ruleOf(m) }));
          yield 80; c.go(c.rose({ x: o.x, y: o.y, k: 5, n: Math.round(c.d(30, 80)), v: c.d(2.4, 4.4), shot: { tone: 'gold' } }));
          if (c.w.hard > 0.6) { yield 40; c.wave(o.x, o.y, { gaps: 3, v: 4 }); yield 40; c.burstRing(o.x, o.y, { gaps: 3 }); yield 70; } else yield 150;
          if (i === 1) trade(c, A, B);
        }
        /* 3: flowers in two colours, and both dash */
        c.go(glide(c, A, 32, 36, 50)); yield* glide(c, B, 53, 54, 50);
        for (i = 0; i < 4; i++) {
          var e = i % 2 ? B : A, q = i % 2 ? A : B;
          c.set(e, 'fire'); bloom(c, e.x, e.y, 4, Math.round(c.d(38, 90)), c.d(3.4, 5.4), { rule: ruleOf(e), tone: e.tone });
          yield 60; if (c.w.hard > 0.6) { c.wave(e.x, e.y, { gaps: 3 }); c.burstRing(q.x, q.y, { gaps: 3 }); } yield* dash(c, q);
          if (i % 2) trade(c, A, B);
          yield Math.round(c.d(60, 30));
        }
        /* and out */
        c.go(glide(c, A, 37, 44, 60)); yield* glide(c, B, 48, 44, 60);
        for (i = 0; i < 6; i++) { var k = i % 2 ? B : A; c.set(k, 'stun'); c.burst(k.x + c.r.range(-30, 30), k.y + c.r.range(-30, 30), 14, 'shard'); c.shake(0.4); c.sfx('mine/boom', 0.5); yield 14; }
        A.hide = B.hide = true; c.ring(A.x, A.y, 200); c.ring(B.x, B.y, 200); yield 40;
      } }
  ];

  var lamp = function (x, y, col, r?) { return { t: 'lablamp', x: x, y: y, r: r || 70, col: col, a: 0.55 }; };
  G.room('x_eyes', {
    tileset: 'exo', tiles: g.map(function (r) { return r.join(''); }).join('\n'),
    spawns: { west: { x: 2, y: 13, face: 'right' }, default: { x: 2, y: 13, face: 'right' } },
    entities: [
      { t: 'eyesfloor', x: 2, y: 13 },
      { t: 'exit', x: 0, y: 13, to: 'x0_foyer', spawn: 'eyes', style: 'arch' },
      { t: 'eyelog', x: 9, y: 9, lines: ['OBSERVATORY LOG. the twins are calibrated here.', 'orange forgives motion. green forgives patience.', 'i did not teach them forgiveness. it is a fault.'] },
      { t: 'eyelog', x: 81, y: 12, lines: ['LOG 14. the lamps see only what is in the light.', 'subjects who stand behind a pillar cease to exist.', 'i have asked the lamps to reconsider. they refuse.'] },
      { t: 'eyecache', x: 85, y: 4 },
      { t: 'save', x: 69, y: 44 },
      lamp(3, 9, '#5B46A8'), lamp(14, 12, '#E4C46A', 50), lamp(31, 7, '#5B46A8'), lamp(50, 12, '#E4C46A', 50), lamp(66, 4, '#8E1F22'),
      lamp(85, 6, '#E4C46A', 60), lamp(92, 12, '#5B46A8'), lamp(138, 28, '#8E1F22'), lamp(126, 46, '#5B46A8', 90), lamp(106, 44, '#E4C46A', 50),
      lamp(88, 33, '#5B46A8', 90), lamp(69, 47, '#E4C46A', 50), lamp(43, 32, '#8E1F22', 90), lamp(7, 30, '#5B46A8', 50)
    ]
  }, {
    look: 'iron',
    doors: [{ x: 47, y: 12, n: 4, ch: 'a' }, { x: 53, y: 12, n: 4, ch: 'b', way: 'in' }, { x: 80, y: 12, n: 4, ch: 'b' },
      { x: 136, y: 22, n: 4, dir: 'h', ch: 'c' }, { x: 136, y: 35, n: 4, dir: 'h', ch: 'd', way: 'in' }, { x: 111, y: 44, n: 4, ch: 'd' },
      { x: 102, y: 44, n: 4, ch: 'e', way: 'in' }, { x: 74, y: 44, n: 4, ch: 'e' }, { x: 64, y: 44, n: 4, ch: 'w', way: 'in' },
      { x: 21, y: 40, n: 4, ch: 'w' }, { x: 5, y: 20, n: 4, dir: 'h', ch: 'w' }],
    chambers: chambers
  });
  NEU.act4RoomsX = (NEU.act4RoomsX || []).concat(['x_eyes']);
})();
