/* wing-steel.js — the lab's first wing: Thanatos' yard. Everything here runs on rails or comes out of a pipe. Lane L1 owns it.
   East along the top (rails, press line, foundry), west along the bottom (rotor, ring hall, the warden), a shaft back up. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine, G = NEU.gauntlet;
  if (!E || !E.register || !G) return;
  var W = 150, H = 60, T = 32, g: string[][] = [], x, y;
  for (y = 0; y < H; y++) { g.push([]); for (x = 0; x < W; x++) g[y].push('#'); }
  function carve(x0, y0, x1, y1, ch?) { for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) g[j][i] = ch || '.'; }
  /* an arena with its corners cut */
  function oct(x0, y0, x1, y1, cut) { for (var j = y0; j <= y1; j++) { var k = Math.max(0, cut - Math.min(j - y0, y1 - j)); carve(x0 + k, j, x1 - k, j); } }

  /* the chambers and the calm rooms between them; look-steel.js paints by these */
  var Y: any = {
    calm: [[1, 8, 10, 18], [50, 9, 59, 18], [100, 9, 108, 18], [121, 30, 140, 47], [83, 39, 91, 48], [30, 37, 38, 50]],
    rails: { x: [21, 28, 35, 42], ys: [8, 19] },
    press: { x0: 61, x1: 99, cell: 3 },
    vents: { x: [115, 122, 129, 136, 143], y: [7, 13, 19, 24] },
    rotor: { x: 105, y: 44 },
    pylons: [[52, 35], [69, 53]],
    cache: [144, 33]
  };

  Y.calm.forEach(function (r) { carve(r[0], r[1], r[2], r[3]); });
  carve(11, 11, 13, 15); carve(14, 6, 49, 21); carve(60, 11, 60, 15); carve(61, 10, 99, 17); carve(109, 11, 110, 15);
  carve(111, 3, 147, 27); carve(126, 28, 130, 29);
  carve(118, 41, 120, 45);
  oct(92, 31, 117, 56, 7); carve(103, 42, 106, 45, '#');
  carve(82, 41, 82, 45); carve(40, 31, 81, 57); carve(39, 41, 39, 45);
  carve(29, 41, 29, 45); oct(3, 31, 28, 56, 4);
  carve(5, 19, 7, 30);                                                   /* the shaft home */
  carve(141, 33, 143, 33, ','); carve(144, 31, 148, 36);                 /* the wall that is not one */
  /* baffles between the rails: you have to walk along a track to get past one */
  carve(24, 6, 25, 16, '#'); carve(31, 11, 32, 21, '#'); carve(38, 6, 39, 16, '#'); carve(44, 11, 45, 21, '#');
  [[118, 9], [139, 9], [118, 21], [139, 21]].forEach(function (p) { carve(p[0], p[1], p[0] + 1, p[1] + 1, '#'); });   /* crucibles */
  [[47, 37], [47, 50], [60, 43], [73, 37], [73, 50]].forEach(function (p) { carve(p[0], p[1], p[0] + 1, p[1] + 1, '#'); });

  /* ── trains: cars that hurt as they are drawn, on a path announced whole ── */
  function car(c, look, r) {
    var f = c.foe({ k: 'prop', x: 0, y: 0, look: look, temp: true }), h = c.hz({ k: 'orb', skin: 'worm', r: r, driven: true, cull: 0, warn: 1e9 });
    f.hide = true; return { f: f, h: h };
  }
  function setCar(p, x, y, a, on) { p.f.x = p.h.x = x; p.f.y = p.h.y = y; p.f.a = a; p.f.hide = !on; p.h.warn = on ? 0 : 1e9; }
  function drop(c, L) { L.forEach(function (p) { p.h.dead = true; var i = c.w.foes.indexOf(p.f); if (i >= 0) c.w.foes.splice(i, 1); }); }
  function lane(c, a: number[], b: number[], w: number, warn: number) {
    c.hz({ k: 'beam', skin: 'light', x: a[0], y: a[1], a: Math.atan2(b[1] - a[1], b[0] - a[0]), len: Math.hypot(b[0] - a[0], b[1] - a[1]), w: w, warn: warn, on: 0 });
  }
  function* train(c, a: number[], b: number[], o: any = {}) {
    var n = o.n || 7, gap = 28, v = o.v || c.d(3.2, 7), warn = o.warn || 46, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, ang = Math.atan2(uy, ux), i;
    lane(c, a, b, 28, warn); c.sfx('thanatos/charge', 0.35); yield warn;
    var L: any[] = [];
    for (i = n - 1; i >= 0; i--) L[i] = car(c, i ? 'stcar' : 'sthead', 12);   /* the head is made last: drawn on top */
    for (var d = 0, tk = 0; d < len + n * gap; d += v, tk++) {
      /* the wheels throw sparks: off both sides, more the harder it is */
      if (o.spark && tk % o.spark === 0 && d < len) for (var sd = -1; sd < 2; sd += 2) c.shot(a[0] + ux * d, a[1] + uy * d, ang + sd * Math.PI / 2, c.d(1.4, 2.6), { tone: 'gold', r: 4 });
      for (i = 0; i < n; i++) { var e = d - i * gap; setCar(L[i], a[0] + ux * e, a[1] + uy * e, ang, e > 0 && e < len); }
      yield;
    }
    drop(c, L);
  }

  /* ── 1. the rails ── */
  function* rails(c) {
    var q = c.q, X = Y.rails.x.map(function (t) { return (t + 0.5) * T; }), H = Y.rails.ys.map(function (t) { return (t + 0.5) * T; }), i, last = -1;
    var sp = c.w.hard > 0.2 ? Math.round(c.d(34, 11)) : 0, down = function (k, o?) { return train(c, [X[k], q.y0 + 4], [X[k], q.y1 - 4], o || { spark: sp }); }, up = function (k, o?) { return train(c, [X[k], q.y1 - 4], [X[k], q.y0 + 4], o || { spark: sp }); };
    /* a long one along the track nearest to him, from the far end */
    var along = function () { var y = H.reduce(function (a, b) { return Math.abs(b - c.p.y) < Math.abs(a - c.p.y) ? b : a; }), r = c.p.x < q.cx; return train(c, [r ? q.x1 - 4 : q.x0 + 4, y], [r ? q.x0 + 4 : q.x1 - 4, y], { n: 9, v: c.d(4.2, 7.5) }); };
    c.go(down(1, { v: 3, warn: 60 })); yield Math.round(c.d(80, 30));     /* one, slow: this is the whole trick */
    for (i = 0; ; i++) {
      var ahead = X.findIndex(function (x) { return x > c.p.x; });          /* the next rail he has to cross */
      var k = i % 2 ? c.r.int(4) : ahead < 0 ? 3 : ahead;
      if (k === last) k = (k + 1) % 4;
      last = k;
      c.go(i % 2 ? up(k) : down(k));
      if (c.w.hard > 0.6) c.go(i % 2 ? down((k + 2) % 4) : up((k + 2) % 4));
      if (i > 1 && i % 3 === 0) c.go(along());                              /* the twist */
      yield Math.round(c.d(56, 34));
    }
  }

  /* ── 2. the press line: everything slams but the two plates under the walker, and they walk east ── */
  function* press(c) {
    var q = c.q, cw = Y.press.cell * T, n = Math.ceil(q.w / cw), beat;
    for (beat = 0; ; beat++) {
      var warn = beat ? Math.round(c.d(44, 20)) : 80, at = Math.min(beat, n - 2), late = beat > 4 && at < n - 2;
      for (var i = 0; i < n; i++) {
        if (i === at || i === at + 1) continue;
        var w = Math.min(cw, q.w - i * cw), h = q.h, top = 0;
        if (late && i === at + 2) continue;
        c.hz({ k: 'zone', skin: 'field', x: q.x0 + i * cw + w / 2, y: q.y0 + h / 2, w: w - 8, h: h - 4, warn: warn, on: 10, off: 8 });
      }
      /* the twist: the front plate is only half a plate */
      if (late) { var j = at + 1, wj = Math.min(cw, q.w - j * cw); c.hz({ k: 'zone', skin: 'field', tone: 'gold', x: q.x0 + j * cw + wj / 2, y: q.y0 + (beat % 2 ? q.h / 4 : q.h * 3 / 4), w: wj - 8, h: q.h / 2 - 4, warn: warn, on: 10, off: 8 }); }
      yield warn; c.sfx('thanatos/slam', 0.3); c.shake(0.12);
      yield Math.round(c.d(20, 10));
    }
  }

  /* ── 3. the foundry: twenty vents that take turns ── */
  function* vents(c) {
    var VX = Y.vents.x, VY = Y.vents.y, warn = Math.round(c.d(52, 30)), i, j;
    function vent(i, j, w?, spit?) {
      var p = c.at(VX[i], VY[j]);
      c.hz({ k: 'blast', skin: 'missile', tone: 'orange', x: p.x, y: p.y, r: c.d(84, 116), warn: w || warn, on: 12, off: 16 });
      c.go(erupt(p, w || warn, spit));
    }
    function* erupt(p, n, spit) { yield n; c.sfx('mine/boom', 0.3); c.burst(p.x, p.y, 6, 'smoke'); if (spit) c.burstRing(p.x, p.y, { n: Math.round(c.d(10, 22)), v: c.d(1.6, 2.9), gaps: 0, shot: { tone: 'gold' } }); }
    for (i = 0; i < 5; i++) { for (j = 0; j < 4; j++) vent(i, j, 80); yield 30; }        /* column after column, slowly */
    yield 80;
    for (j = 3; j >= 0; j--) { for (i = 0; i < 5; i++) vent(i, j, 0, i === (j * 2) % 5); yield Math.round(c.d(24, 16)); }
    yield 60;
    for (var n = 0; n < 4; n++) {                                                        /* a ripple from the vent under him */
      var bi = 0, bj = 0, best = 1e9;
      for (i = 0; i < 5; i++) for (j = 0; j < 4; j++) { var p = c.at(VX[i], VY[j]), d = Math.hypot(p.x - c.p.x, p.y - c.p.y); if (d < best) { best = d; bi = i; bj = j; } }
      for (var ring = 0; ring < 5; ring++) { for (i = 0; i < 5; i++) for (j = 0; j < 4; j++) if (Math.abs(i - bi) + Math.abs(j - bj) === ring) vent(i, j, 0, ring === 2 && (i + j + n) % 2 === 0); yield Math.round(c.d(18, 12)); }
      yield Math.round(c.d(40, 14));
    }
    yield 40;
    for (n = 0; n < 6; n++) { for (i = 0; i < 5; i++) for (j = 0; j < 4; j++) if ((i + j + n) % 2 === 0) vent(i, j, 0, (i + 2 * j) % 5 === n % 5); yield Math.round(c.d(100, 58)); }
    yield 40;
    for (n = 0; n < 24; n++) {                                                           /* the twist: two sequences meet */
      var k = n % 20; vent(k % 5, (k / 5) | 0, 0, n % 4 === 3); vent(4 - k % 5, 3 - ((k / 5) | 0), 0, n % 8 === 5); yield Math.round(c.d(20, 9));
    }
    yield 100;
  }

  /* ── 4. the rotor: walk round behind the light, until it winds down ── */
  function* rotor(c) {
    var p = c.at(Y.rotor.x - 0.5, Y.rotor.y - 0.5), dur = 2400;
    c.go(c.sweep({ x: p.x, y: p.y, arms: 2, va: c.d(0.007, 0.013), dur: dur - 100, warn: 80, flip: Math.round(c.d(360, 230)), w: 16 }));
    if (c.w.hard > 0.55) c.go(c.sweep({ x: p.x, y: p.y, arms: 2, va: -c.d(0.003, 0.006), dur: dur - 800, warn: 700, w: 10 }));   /* a slow pair the other way */
    yield 180;
    for (var t = 180, i = 0; t < dur - 200; i++) {
      c.wave(p.x, p.y, { gaps: 4, v: c.d(1.8, 3) });
      if (i % 2) c.go(c.spiral({ x: p.x, y: p.y, arms: Math.round(c.d(3, 5)), every: Math.round(c.d(14, 10)), dur: 80, v: c.d(1.8, 2.8) }));
      var n = Math.round(c.d(120, 74)); yield n; t += n;
    }
    yield 260;
  }

  /* ── 5. the ring hall: two sources ── */
  function* rings(c) {
    var P = Y.pylons.map(function (t) { var p = c.at(t[0], t[1]); c.foe({ k: 'prop', x: t[0], y: t[1], look: 'stpylon' }); return p; }), i;
    function* from(k, o?) { var p = P[k], f = c.w.foes[k]; c.set(f, 'aim'); yield* c.tell(p.x, p.y, 40, 24); c.set(f, 'fire'); c.wave(p.x, p.y, o); if (c.w.hard > 0.55) c.burstRing(p.x, p.y, { n: 16, v: 2.4, gaps: 3, gw: 0.5 }); yield 8; c.set(f, 'idle'); }
    yield* from(0, { gaps: 4, v: 1.6, warn: 60 });
    for (i = 0; ; i++) {
      var far = Math.abs(P[0].x - c.p.x) < Math.abs(P[1].x - c.p.x) ? 1 : 0;
      c.go(from(i % 2 ? far : 1 - far, { va: i > 4 ? (i % 2 ? 0.005 : -0.005) : 0, v: c.d(2, 3.3) }));
      if (i % 4 === 3) c.go(from(i % 2 ? 1 - far : far));                                /* both at once: find where the doors agree */
      yield Math.round(c.d(84, 32));
    }
  }

  /* ── the warden: the yard's own worm, fourteen links ── */
  function* warden(c) {
    var q = c.q, N = 14, GAP = 36, L: any[] = [], trail: number[][] = [], i, n;
    for (i = N - 1; i >= 0; i--) L[i] = car(c, i === 0 ? 'stwhead' : i === N - 1 ? 'stwtail' : 'stwlink', i === 0 ? 30 : i === N - 1 ? 12 : 18);
    function face(st) { L.forEach(function (p) { c.set(p.f, st); }); }
    /* lay the body straight behind a new head position */
    function lay(x, y, a) { trail.length = 0; trail.push([x, y], [x - Math.cos(a) * GAP * N, y - Math.sin(a) * GAP * N]); }
    function head(x, y) {
      trail.unshift([x, y]);
      var at = 0, run = 0;
      for (var k = 0; k < N; k++) {
        var want = k * GAP + (k ? 14 : 0);
        while (at < trail.length - 2 && run + Math.hypot(trail[at + 1][0] - trail[at][0], trail[at + 1][1] - trail[at][1]) < want) { run += Math.hypot(trail[at + 1][0] - trail[at][0], trail[at + 1][1] - trail[at][1]); at++; }
        var a = trail[at], b = trail[at + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = Math.min(1, (want - run) / d), px = a[0] + (b[0] - a[0]) * u, py = a[1] + (b[1] - a[1]) * u;
        if (L[k].dead) continue;
        setCar(L[k], px, py, Math.atan2(a[1] - b[1], a[0] - b[0]), px > q.x0 - 40 && px < q.x1 + 40 && py > q.y0 - 40 && py < q.y1 + 40);
      }
      if (trail.length > at + 8) trail.length = at + 8;
    }
    function hideAll() { L.forEach(function (p) { p.f.hide = true; p.h.warn = 1e9; }); }
    function vent(x, y, w) { c.hz({ k: 'blast', skin: 'missile', tone: 'orange', x: x, y: y, r: c.d(58, 70), warn: w, on: 10, off: 14 }); }

    yield 40;
    /* phrase one, the rails: it runs the lanes, and leaves vents in them */
    for (n = 0; n < 5; n++) {
      var hor = n % 2 === 0, from = c.r.sign(), warn = Math.round(c.d(56, 34)), v = c.d(10, 14);
      var at = hor ? Math.max(q.y0 + 60, Math.min(q.y1 - 60, c.p.y + c.w.F.vy * 20)) : Math.max(q.x0 + 60, Math.min(q.x1 - 60, c.p.x + c.w.F.vx * 20));
      var s = hor ? [from > 0 ? q.x0 : q.x1, at] : [at, from > 0 ? q.y0 : q.y1], e = hor ? [from > 0 ? q.x1 : q.x0, at] : [at, from > 0 ? q.y1 : q.y0], a = hor ? (from > 0 ? 0 : Math.PI) : from * Math.PI / 2;
      lane(c, s, e, 72, warn); c.sfx('thanatos/charge', 0.7); yield warn;
      lay(s[0] - Math.cos(a) * 40, s[1] - Math.sin(a) * 40, a); face('charge');
      for (var d = -40; d < (hor ? q.w : q.h) + N * GAP + 60; d += v) { head(s[0] + Math.cos(a) * d, s[1] + Math.sin(a) * d); yield; }
      hideAll();
      if (c.w.hard > 0.5) for (i = 0; i < 3; i++) vent(c.p.x + c.w.F.vx * i * 18, c.p.y + c.w.F.vy * i * 18, 30 + i * 9);
      if (n > 1) for (i = 0; i < 6; i++) vent(s[0] + (e[0] - s[0]) * (i + 0.5) / 6, s[1] + (e[1] - s[1]) * (i + 0.5) / 6, 44 + i * 5);
      yield Math.round(c.d(14, 4));
    }
    yield 20;
    /* phrase two, the coil: it closes round him, then every link fires */
    for (n = 0; n < 3; n++) {
      var cx = Math.max(q.x0 + 190, Math.min(q.x1 - 190, c.p.x)), cy = Math.max(q.y0 + 190, Math.min(q.y1 - 190, c.p.y));
      var spin = c.r.sign(), ang = Math.atan2(cy - c.p.y, cx - c.p.x) + 0.01, R0 = 420, R1 = c.d(150, 128), time = Math.round(c.d(195, 165));
      c.hz({ k: 'ring', skin: 'light', x: cx, y: cy, r: R1, w: 6, warn: 70, on: 0 }); c.sfx('ares/lock', 0.6);
      lay(cx + Math.cos(ang) * R0, cy + Math.sin(ang) * R0, ang + spin * Math.PI / 2); hideAll(); face('move');
      yield 30;
      for (i = 0; i < time; i++) {
        var r = R0 + (R1 - R0) * Math.min(1, i / (time * 0.7));
        ang += spin * c.d(5.4, 7) / r; head(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r); yield;
      }
      face('aim'); c.sfx('beam/charge', 0.7); yield Math.round(c.d(52, 38));
      face('fire'); c.sfx('pulse/push', 0.8); c.shake(0.3);
      var volley = function (off) {
        L.forEach(function (p, k) {
          if (p.f.hide) return;
          var out = Math.atan2(p.f.y - cy, p.f.x - cx);
          c.shot(p.f.x, p.f.y, out + off, c.d(2, 3), { tone: 'gold' });
          if (k % 2 || c.w.hard > 0.7) c.shot(p.f.x, p.f.y, out + Math.PI + off, c.d(1.6, 2.8), { tone: 'orange' });
        });
      };
      volley(0);
      if (c.w.hard > 0.55) { yield 18; volley(0.34 * spin); }
      yield 50;
      for (i = 0; i < 50; i++) { ang += spin * 7 / (R1 + i * 8); head(cx + Math.cos(ang) * (R1 + i * 8), cy + Math.sin(ang) * (R1 + i * 8)); yield; }
      hideAll(); yield 20;
    }
    /* phrase three, the rotor: it becomes the hub */
    var mx = q.cx, my = q.cy, hub = 84, th = -Math.PI / 2;
    c.hz({ k: 'blast', skin: 'missile', tone: 'orange', x: mx, y: my, r: hub + 12, warn: 110, on: 10, off: 14 });   /* get out of the middle */
    lane(c, [mx, q.y0], [mx, my - hub], 72, 56); c.hz({ k: 'ring', skin: 'light', x: mx, y: my, r: hub, w: 40, warn: 90, on: 0 }); c.sfx('thanatos/charge', 0.8); yield 56;
    lay(mx, q.y0 - 40, Math.PI / 2); face('charge');
    for (var yy = q.y0 - 40; yy < my - hub; yy += 9) { head(mx, yy); yield; }
    var coil = function* () { for (;;) { th += 0.045; head(mx + Math.cos(th) * hub, my + Math.sin(th) * hub); yield; } };
    var spinning = c.go(coil());
    yield 80; face('fire');
    c.go(c.sweep({ x: mx, y: my, arms: Math.round(c.d(3, 4)), va: c.d(0.007, 0.015), dur: 640, flip: Math.round(c.d(280, 170)), w: 14, warn: 70 }));
    yield 120;
    for (n = 0; n * c.d(120, 62) < 520; n++) { c.wave(mx, my, { gaps: 4, v: c.d(1.8, 3.2) }); if (n > 1) vent(c.p.x, c.p.y, Math.round(c.d(56, 34))); if (n % 2 && c.w.hard > 0.5) c.burstRing(mx, my, { n: 22, v: 2.6, gaps: 3, gw: 0.42 }); yield Math.round(c.d(120, 62)); }
    yield 50;
    /* it burns out, tail first */
    face('stun'); spinning.done = true;
    for (i = N - 1; i >= 0; i--) {
      var p = L[i];
      c.burst(p.f.x, p.f.y, i ? 10 : 40, 'shard'); c.burst(p.f.x, p.f.y, 6, 'smoke'); c.sfx(i ? 'mine/boom' : 'thanatos/slam', i ? 0.35 : 1); c.shake(i ? 0.15 : 0.5);
      p.dead = true; p.f.hide = true; p.h.dead = true;
      yield i > 1 ? 12 : 36;
    }
    drop(c, L);
  }

  G.room('x_steel', {
    tileset: 'wex_lab', tiles: g.map(function (r) { return r.join(''); }).join('\n'),
    spawns: { west: { x: 2, y: 13, face: 'right' }, default: { x: 2, y: 13, face: 'right' } },
    entities: [
      { t: 'stfloor', x: 0, y: 0, roomSpan: true, yard: Y },
      { t: 'exit', x: 0, y: 13, to: 'x0_foyer', spawn: 'steel', style: 'arch' },
      { t: 'save', x: 34, y: 40 },
      { t: 'stcache', x: 146, y: 33 },
      { t: 'labterm', x: 55, y: 10, lines: ['* YARD LOG 1: the cars keep to their rails.', '* I did not teach them that. I bolted it on.'] },
      { t: 'labterm', x: 104, y: 10, lines: ['* YARD LOG 2: the press waits for no one.', '* walk with it and it never notices you.'] },
      { t: 'labterm', x: 130, y: 31, lines: ['* YARD LOG 3: twenty vents, one furnace.', '* they take turns. manners, of a sort.'] },
      { t: 'labterm', x: 87, y: 40, lines: ['* YARD LOG 4: two emitters, out of step.', '* there is always a door. I measured.'] },
      { t: 'labterm', x: 31, y: 48, lines: ['* YARD LOG 5: fourteen links. a small one.', '* it coils when it is fond of something.'] }
    ].concat(([[3, 9], [9, 17], [15, 7], [48, 7], [54, 11], [62, 10], [98, 10], [104, 16], [113, 5], [145, 25], [123, 31], [138, 46], [86, 47], [33, 38], [42, 32], [79, 55], [94, 36], [115, 51], [6, 34], [25, 53], [6, 24], [146, 31]] as number[][])
      .map(function (p) { return { t: 'stlamp', x: p[0], y: p[1] }; }) as any[])
  }, {
    look: 'steel',
    doors: [
      { x: 50, y: 11, n: 5, ch: 'rails' }, { x: 100, y: 11, n: 5, ch: 'press' },
      { x: 110, y: 11, n: 5, ch: 'vents', way: 'in' }, { x: 126, y: 28, n: 5, dir: 'h', ch: 'vents' },
      { x: 118, y: 41, n: 5, ch: 'rotor', way: 'in' }, { x: 91, y: 41, n: 5, ch: 'rotor' }, { x: 39, y: 41, n: 5, ch: 'rings' },
      { x: 29, y: 41, n: 5, ch: 'worm', way: 'in' },
      { x: 5, y: 19, n: 3, dir: 'h', ch: 'worm' }, { x: 5, y: 30, n: 3, dir: 'h', ch: 'worm' }   /* the way home */
    ],
    chambers: [
      { id: 'rails', rect: [14, 6, 49, 21], goal: 'cross', out: [46, 11, 49, 15], back: { x: 12, y: 13, face: 'right' }, tone: 'red',
        foes: [{ k: 'turret', x: 48, y: 6, every: 0.8, fan: 3 }, { k: 'lancer', x: 34, y: 8, every: 0.8, tone: 'orange' }], run: rails },
      { id: 'press', rect: [61, 10, 99, 17], goal: 'cross', out: [97, 10, 99, 17], back: { x: 56, y: 13, face: 'right' }, tone: 'violet',
        foes: [{ k: 'turret', x: 99, y: 10, every: 0.7, shots: 3, fan: 3 }, { k: 'turret', x: 99, y: 17, every: 0.7, shots: 3, fan: 3 }], run: press },
      { id: 'vents', rect: [111, 3, 147, 27], goal: 'hold', back: { x: 106, y: 13, face: 'right' }, tone: 'orange', run: vents },
      { id: 'rotor', rect: [92, 31, 117, 56], goal: 'hold', back: { x: 123, y: 43, face: 'left' }, tone: 'cyan', run: rotor },
      { id: 'rings', rect: [40, 31, 81, 57], goal: 'cross', out: [40, 41, 43, 46], back: { x: 86, y: 43, face: 'left' }, tone: 'violet', run: rings },
      { id: 'worm', rect: [3, 31, 28, 56], goal: 'hold', back: { x: 33, y: 43, face: 'left' }, tone: 'red', run: warden,
        onClear: function (api) { api.flag('x_core_steel', 1); NEU.juice?.hit?.('large'); api.say(['* the yard goes quiet. something lets go.', '* a shaft by the first door has opened.'], 'narr'); } }
    ]
  });
  NEU.act4RoomsX = (NEU.act4RoomsX || []).concat(['x_steel']);
})();
