/* wing-castle.ts — the ramparts of Supreme Calamitas: six dodge chambers between the ash court and the long hall
   (js/exo/walk.ts is the contract). Nave, clock tower, library, ossuary, rose garden, choir; and one slow hall in the gallery. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var E = NEU.engine, G = NEU.gauntlet;
  if (!E || !E.register || !G) return;
  var W = 148, H = 60, g: string[][] = [], x, y;
  for (y = 0; y < H; y++) { g.push([]); for (x = 0; x < W; x++) g[y].push('#'); }
  function carve(x0, y0, x1, y1, ch?) { for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) g[j][i] = ch || '.'; }
  function stone(x0, y0, w, h) { carve(x0, y0, x0 + w - 1, y0 + h - 1, '#'); }

  function put(ch, L) { L.forEach(function (p) { carve(p[0], p[1], p[0] + (p[2] || 1) - 1, p[1] + (p[3] || 1) - 1, ch); }); }

  /* floor: the way runs east along the bottom, up, and west along the top. # wall, | column, + a thing that stands there
     (look-ramparts.ts paints each room's own), A coffin, D dais and d its step, _ carpet */
  carve(3, 44, 10, 51); carve(11, 46, 16, 49);                                    /* the foot of the stair */
  carve(17, 41, 52, 54); [[19, 55, 5, 2], [31, 55, 6, 2], [44, 55, 5, 2]].forEach(function (a) { carve(a[0], a[1], a[0] + a[2] - 1, a[1] + a[3] - 1); });   /* nave, three side chapels */
  carve(53, 46, 53, 49); carve(54, 42, 58, 51); carve(59, 46, 59, 49);            /* sacristy */
  carve(60, 37, 87, 56); carve(88, 46, 88, 49); carve(89, 42, 94, 53); carve(95, 46, 95, 49);   /* clock tower, the weights' room */
  carve(96, 37, 135, 55);                                                         /* library */
  carve(127, 26, 130, 36); carve(124, 28, 133, 33);                               /* the landing */
  carve(112, 7, 142, 25); carve(111, 14, 111, 17); carve(105, 11, 110, 19); carve(104, 14, 104, 17);   /* ossuary, the bone store */
  carve(64, 5, 103, 25); carve(61, 14, 63, 17); carve(52, 10, 60, 21); carve(50, 14, 51, 17);   /* rose garden, chapel */
  carve(18, 6, 49, 24); carve(12, 14, 17, 17); carve(4, 10, 11, 19);              /* choir, the head of the stair */

  put('|', [[4, 45], [9, 45], [4, 50], [9, 50]]);
  /* nave: two rows of columns, two screens: the aisle winds */
  put('|', [[22, 44], [34, 44], [46, 44], [22, 51], [34, 51], [46, 51]]); stone(28, 41, 1, 6); stone(42, 49, 1, 6);
  put('_', [[5, 47, 54, 2]]);
  put('|', [[54, 42], [58, 42], [54, 51], [58, 51], [90, 43], [93, 43], [90, 52], [93, 52]]);
  for (var k = 0; k < 4; k++) { stone(60, 37 + k, 4 - k, 1); stone(84 + k, 37 + k, 4 - k, 1); stone(60, 56 - k, 4 - k, 1); stone(84 + k, 56 - k, 4 - k, 1); }
  put('+', [[72, 45, 4, 4]]);
  /* library: presses in rows, two walls of stacks, a reading room at the far end */
  stone(111, 37, 1, 13); stone(121, 43, 1, 13);
  put('+', [[98, 40, 5], [105, 40, 5], [98, 43, 5], [105, 43, 5], [98, 52, 5], [105, 52, 5], [113, 41, 4], [115, 44, 5], [113, 47, 4], [115, 50, 5], [113, 53, 4], [124, 43, 3], [130, 43, 4], [124, 52, 4], [130, 52, 4]]);
  put('|', [[125, 33], [132, 33]]);
  /* ossuary: a ring of columns, and the sleepers in pairs along the walls */
  put('|', [[121, 12], [133, 12], [121, 20], [133, 20]]); put('A', [[114, 9, 2, 2], [118, 9, 2, 2], [135, 9, 2, 2], [139, 12, 2, 2], [114, 21, 2, 2], [118, 21, 2, 2], [135, 21, 2, 2], [139, 19, 2, 2]]);
  put('+', [[126, 15, 3, 3], [105, 11, 1, 2], [110, 11, 1, 2], [105, 18, 1, 2], [110, 18, 1, 2]]);
  /* rose garden: four beds, two long hedges that make it an S, a pool in the middle */
  put('+', [[73, 9, 3, 3], [92, 9, 3, 3], [73, 19, 3, 3], [92, 19, 3, 3], [79, 9, 3, 1], [85, 9, 3, 1], [79, 21, 3, 1], [85, 21, 3, 1], [96, 11, 1, 15], [71, 5, 1, 15], [82, 14, 4, 3], [99, 9, 3, 1], [66, 21, 3, 1]]);
  put('|', [[53, 13], [59, 13], [53, 18], [59, 18]]); put('_', [[50, 15, 14, 2]]);
  /* choir: the singers' dais along the north wall, stalls down both sides */
  put('D', [[21, 6, 26, 5]]); put('d', [[21, 11, 26, 1]]); put('|', [[26, 15], [41, 15], [26, 21], [41, 21]]); put('+', [[19, 14, 2, 1], [19, 17, 2, 1], [19, 20, 2, 1], [47, 20, 2, 1]]);
  put('_', [[33, 6, 2, 5], [33, 11, 2, 11], [12, 15, 6, 2]]);
  put('|', [[4, 11], [11, 11], [4, 18], [11, 18]]); put('_', [[7, 10, 2, 7], [9, 15, 3, 2]]);

  var PI = Math.PI;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function of(c, look) { return c.w.foes.filter(function (f) { return f.look === look; }); }
  /* a gate of fire is built into its room: a carved head in the wall or on a column, a channel cut in the floor, a drain
     where it ends. look-castle paints them with the room (NEU.castleGates); the machines here only light them up */
  var BUILT: any = NEU.castleGates = { b_world: [], b_ramparts: [] };
  function gate(room, style, tone, x0, y0, x1, y1, a = 'mask', b = 'drain') {
    BUILT[room].push({ style: style, x0: x0, y0: y0, x1: x1, y1: y1, a: a, b: b });
    return [[x0, y0, a], [x1, y1, b]].map(function (p) { return { k: 'prop', x: p[0], y: p[1], look: p[2], tone: tone, post: 1, reach: 40 } as any; });
  }
  /* a prop swells for n ticks, then speaks */
  function* swell(c, f, n) { c.set(f, 'aim'); yield* c.over(n, function (u) { f.glow = u; }); c.set(f, 'fire'); f.kick = 1; }
  function* hush(c, f, n) { yield n; if (f.st === 'fire') { c.set(f, 'idle'); f.glow = 0; } }

  /* ── nave: each window throws its ray where you stand, in the order of the hymn ── */
  var HYMN = [3, 1, 4, 2, 5, 3, 6, 4, 2, 0];
  function windowRay(c, f, a, warn, on, o: any = null) {
    var y0 = c.q.y0 - 6;
    c.go(swell(c, f, warn)); c.go(hush(c, f, warn + on + 4));
    var h = c.hz(Object.assign({ k: 'beam', skin: 'light', tone: f.tone, x: f.x, y: y0, a: a, len: 1400, w: c.d(36, 46), warn: warn, on: on, off: 10 }, o || {}));
    c.sfx('beam/charge', 0.2); return h;
  }
  function toward(c, f, lead = 0) { var F = c.w.F, y0 = c.q.y0 - 6; return clamp(Math.atan2(F.y - y0, F.x + F.vx * (lead || 0) - f.x), PI / 2 - 1, PI / 2 + 1); }
  function nearest(win, x) { var best = win[0]; win.forEach(function (f) { if (Math.abs(f.x - x) < Math.abs(best.x - x)) best = f; }); return best; }
  function* nave(c) {
    var win = of(c, 'window'), i;
    c.gates(c.w.foes.filter(function (f) { return f.o.post; }), { skin: 'light' });
    of(c, 'candelabrum').forEach(function (f) { Object.assign(f.o, { every: c.d(1.7, 0.45), v: c.d(2.6, 4.8), fan: c.w.hard > 0.55 ? 5 : 3 }); });
    for (i = 0; i < 3; i++) { windowRay(c, nearest(win, c.w.F.x + (i - 1) * 190), PI / 2, 64, 14); yield 22; }
    yield 40;
    for (var bar = 0; ; bar++) {
      for (i = 0; i < HYMN.length; i++) {
        /* the note names the window; a window too far to reach you hands it to the one above */
        var f = win[HYMN[i] % win.length]; if (Math.abs(f.x - c.w.F.x) > 340) f = nearest(win, c.w.F.x);
        /* every other note is sung where you are going, not where you are */
        var warn = Math.round(c.d(58, 34)), lead = i % 2 ? (warn + 6) * Math.min(1, 0.2 + c.w.hard) : 0;
        windowRay(c, f, toward(c, f, lead), warn, Math.round(c.d(14, 24)));
        if (c.w.hard > 0.55 && i % 3 === 0) { var o = nearest(win, c.w.F.x + (i % 2 ? -200 : 200)); if (o !== f) windowRay(c, o, toward(c, o, i % 2 ? 0 : warn * 0.7), warn + 10, 22); }
        yield Math.round(c.d(34, 20));
      }
      yield 55;
      /* amen: two windows cross on you, then one ray walks the aisle */
      var F = c.w.F, a = nearest(win, F.x - 220), b = nearest(win, F.x + 220);
      windowRay(c, a, toward(c, a), 54, 18); if (b !== a) windowRay(c, b, toward(c, b), 54, 18);
      c.sfx('holo/in', 0.6); yield 70;
      if (bar > 0) { var s = F.x > c.q.cx ? 1 : -1, w = nearest(win, F.x + s * 260); windowRay(c, w, PI / 2 + s * 0.9, 60, 90, { va: -s * c.d(0.008, 0.014) }); yield 60; }
    }
  }

  /* ── clock tower: the hand ticks from hour to hour. The next hour is lit for a whole beat before the hand is there ── */
  var CX = 73.5, CY = 46.5, FACE: any[] = [];
  for (var hr = 0; hr < 12; hr++) { var ha = hr / 12 * PI * 2 - PI / 2; FACE.push({ k: 'prop', x: CX + Math.cos(ha) * 12.5, y: CY + Math.sin(ha) * 8.5, look: 'hour' + (hr || 12), tone: 'gold', hour: hr }); }
  function* clock(c) {
    var F = c.w.F, m = c.at(CX, CY), hub = of(c, 'clock')[0], N = c.w.foes.filter(function (f) { return f.o.hour !== undefined; }), i, n, h = c.r.int(12), dir = 1, late = 6;
    /* a numeral the hand is coming to wakes, and speaks as it is struck; never into your face */
    function* hour(f, beat, fan) {
      yield* swell(c, f, beat);
      if (fan && Math.hypot(F.x - f.x, F.y - f.y) > 110) { var a = c.lead(f.x, f.y, 3, n % 2 ? 0.8 : 0), gap = c.d(64, 40) / Math.hypot(F.x - f.x, F.y - f.y); for (var j = 0; j < fan; j++) c.shot(f.x, f.y, a + (j - (fan - 1) / 2) * gap, c.d(2, 3.6), { tone: 'gold' }); c.sfx('ares/burst', 0.2); }
      yield 14; if (f.st === 'fire') { c.set(f, 'idle'); f.glow = 0; }
    }
    /* one arm of a hand: shown for a beat, there for a beat */
    function arm(to, beat, o: any = {}) {
      var f = N[(to % 12 + 12) % 12], a = Math.atan2(f.y - m.y, f.x - m.x);
      c.hz(Object.assign({ k: 'beam', skin: 'light', tone: 'gold', x: m.x, y: m.y, a: a, len: 1400, w: c.d(20, 28), warn: beat, on: beat - 4, off: 10 }, o));
      return f;
    }
    function* ticks(count, beat, arms, fan, turnAt = -1, short = false) {
      for (n = 0; n < count; n++) {
        if (n === turnAt) dir = -dir;
        h += dir;
        for (var k = 0; k < arms; k++) c.go(hour(arm(h + k * 12 / arms, beat), beat, fan));
        /* the hour hand: short, violet, the other way round; go past its tip */
        if (short && n % 2 === 0) { late -= dir; arm(late, beat, { tone: 'violet', len: c.d(170, 215), w: 18, on: beat * 2 - 4 }); }
        c.sfx('ares/lock', 0.2); yield beat;
        hub.kick = 1; c.sfx('thanatos/slam', 0.22); c.shake(0.08);
      }
    }
    c.set(hub, 'aim');
    var hot = c.w.hard > 0.55, B = Math.round(c.d(48, 30)), fan = hot ? 5 : c.w.hard > 0.2 ? 3 : 1;
    yield* ticks(7, B + 10, 1, 0);
    yield* ticks(12, B, hot ? 3 : 2, fan, 6);
    yield* ticks(10, B, hot ? 3 : 2, fan, 5, true);
    yield B + 20;
    /* midnight: twelve strokes, then the hours reach across to each other in threes */
    for (i = 0; i < 12; i++) { c.set(N[i], 'aim'); N[i].glow = 1; c.sfx('beam/charge', 0.12); yield 5; }
    c.set(hub, 'fire'); c.sfx('thanatos/slam', 0.7); c.shake(0.3);
    var warn = Math.round(c.d(56, 40)), first = c.r.int(4), step = c.r.sign();
    for (i = 0; i < 8; i++) {
      for (n = 0; n < 3; n++) { var p = N[((first + i * step) % 4 + 4) % 4 + n * 4], q = N[(p.o.hour + 4) % 12]; c.hz({ k: 'beam', skin: 'light', tone: ['gold', 'violet', 'red'][i % 3], x: p.x, y: p.y, a: Math.atan2(q.y - p.y, q.x - p.x), len: 1400, w: c.d(18, 24), warn: warn, on: 18, off: 12 }); }
      c.go(late0(warn, N[(first * 3 + i * 5) % 12])); yield Math.round(c.d(58, 30));
    }
    function* late0(w, f) { yield w; c.sfx('beam/start', 0.4); c.shake(0.12); if (hot && Math.hypot(F.x - f.x, F.y - f.y) > 110) for (var j = -2; j <= 2; j++) c.shot(f.x, f.y, c.aim(f.x, f.y) + j * 0.24, 3.2, { tone: 'gold' }); }
    yield warn;
    N.forEach(function (f) { c.set(f, 'idle'); f.glow = 0; });
    /* and the hand runs free: go round with it */
    var a0 = Math.atan2(F.y - m.y, F.x - m.x) + PI / 2;
    [0, PI].forEach(function (b) { c.hz({ k: 'beam', skin: 'light', tone: 'red', x: m.x, y: m.y, a: a0 + b, len: 1400, w: 20, warn: 64, on: 200, off: 14, va: step * c.d(0.0085, 0.014) }); });
    c.sfx('beam/charge', 0.5); yield 64; c.sfx('beam/start', 0.5); yield 215;
  }

  /* ── library: the grimoires flank, and the page is written across you ── */
  function* write(c, y, dir) {
    var q = c.q, x = dir > 0 ? q.x0 + c.r.range(0, 60) : q.x1 - c.r.range(0, 60), warn = Math.round(c.d(56, 32)), v = c.d(13, 17), from = x, len = 0, gap = 0;
    var f = c.foe({ k: 'prop', x: x / 32 - 0.5, y: y / 32 - 0.5, look: 'quill', tone: 'red', temp: true, reach: 60 });
    c.set(f, 'aim'); f.a = dir > 0 ? 0 : PI; f.glow = 0.6; c.sfx('ares/lock', 0.3); yield 10;
    while (dir > 0 ? f.x < q.x1 - 12 : f.x > q.x0 + 12) {
      from = f.x; len = c.r.range(64, 150);
      if (!c.w.solid(from, y)) c.hz({ k: 'beam', skin: 'fire', tone: 'red', x: from, y: y, a: dir > 0 ? 0 : PI, len: Math.min(len, dir > 0 ? q.x1 - from : from - q.x0), w: 22, warn: warn, on: 30, off: 14, node: 'page' });
      gap = len + c.r.range(c.d(70, 46), c.d(100, 66)); f.kick = 0.6;
      yield* c.over(Math.max(1, Math.round(gap / v)), function (u) { f.x = from + dir * gap * u; f.y = y + Math.sin(u * PI) * -5; });
    }
    yield* c.over(16, function (u) { f.y = y - u * 40; f.glow = 1 - u; }); f.hide = true; c.w.foes = c.w.foes.filter(function (g) { return g !== f; });
  }
  function row(c, y) { return clamp(Math.floor(y / 32) * 32 + 16, c.q.y0 + 16, c.q.y1 - 16); }
  function* library(c) {
    c.gates(c.w.foes.filter(function (f) { return f.o.post; }), { skin: 'light' });
    of(c, 'grimoire').forEach(function (f) { Object.assign(f.o, { every: c.d(1.7, 0.6), v: c.d(2.5, 4.6) }); });
    yield* write(c, row(c, c.w.F.y - 64), 1); yield 40;
    if (c.w.hard > 0.55) { c.foe({ k: 'hunter', x: 116, y: 50, look: 'grimoire', every: 0.6, tone: 'red', v: 4.4, range: 130 }); c.foe({ k: 'hunter', x: 130, y: 53, look: 'grimoire', every: 0.6, v: 4.4 }); }
    for (var i = 0; ; i++) {
      var dir = i % 2 ? -1 : 1, y = row(c, c.w.F.y);
      c.go(write(c, y, dir));
      if (i > 2 || c.w.hard > 0.55) { yield Math.round(c.d(40, 16)); c.go(write(c, row(c, y + (y > c.q.cy ? -96 : 96)), -dir)); }
      if (c.w.hard > 0.55) c.hz({ k: 'beam', skin: 'fire', tone: 'violet', x: clamp(c.w.F.x + c.w.F.vx * 40, c.q.x0 + 16, c.q.x1 - 16), y: c.q.y0 + 2, a: PI / 2, len: c.q.h, w: 30, warn: 34, on: 30, off: 12 });
      yield Math.round(c.d(132, 34));
    }
  }

  /* ── ossuary: rams and pillars; the floor grows spines ── */
  function* spine(c) {
    var F = c.w.F, q = c.q, a = c.r.range(0, PI * 2), lead = c.r.pick([0, 30, 60]), px = F.x + F.vx * lead, py = F.y + F.vy * lead, x0 = px + Math.cos(a) * 190, y0 = py + Math.sin(a) * 190;
    var dx = -Math.cos(a) * 34, dy = -Math.sin(a) * 34, warn = Math.round(c.d(56, 32));
    for (var i = 0; i < 12; i++) {
      var x = x0 + dx * i, y = y0 + dy * i;
      if (x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1 && !c.w.solid(x, y)) c.hz({ k: 'blast', skin: 'fire', tone: 'gold', x: x, y: y, r: c.d(18, 24), warn: warn, on: 10, off: 12 });
      yield 4;
    }
    c.sfx('thanatos/slam', 0.25);
    if (c.w.hard > 0.55) { yield warn; c.burstRing(clamp(px, q.x0 + 20, q.x1 - 20), clamp(py, q.y0 + 20, q.y1 - 20), { n: 14, gaps: 2, gw: 0.36, v: 2.2, shot: { tone: 'gold' } }); }
  }
  function* riser(c, tx, ty) { var p = c.at(tx, ty); yield* c.tell(p.x, p.y, 40, 54); c.foe({ k: 'lancer', x: tx, y: ty, look: 'skull', tone: 'red', every: c.d(1.2, 0.7) }); c.burst(p.x, p.y, 12, 'shard'); }
  function* ossuary(c) {
    var second = false, third = false;
    yield 300;
    while (c.w.t < 2700) {
      if (!second && c.w.t > 500) { second = true; c.go(riser(c, 114, 9)); }
      if (!third && c.w.t > 1500) { third = true; c.go(riser(c, 114, 23)); }
      c.go(spine(c));
      if (c.w.t > 1700 || c.w.hard > 0.55) { yield 16; c.go(spine(c)); }
      if (c.w.hard > 0.55) { yield 16; c.go(spine(c)); }
      yield Math.round(c.d(150, 70));
    }
  }

  /* ── rose garden: the beds are ringed in thorns, the moon opens roses ── */
  var BEDS = [[74, 10], [93, 10], [74, 20], [93, 20]];
  /* a crown of petals round where you are: it shuts and opens again through you, turning; stand between two */
  function* crown(c) {
    var F = c.w.F, p = { x: F.x + F.vx * c.d(20, 40), y: F.y + F.vy * 20 }, n = Math.round(c.d(9, 15)), a0 = c.r.range(0, PI), s = c.r.sign(), v = c.d(1.4, 2.4), L: any[] = [], i;
    for (i = 0; i < n; i++) L.push(c.shot(p.x, p.y, 0, 0, { driven: true, warn: 44, r: 7, cull: 0, tone: 'red' }));
    function place(R0, turn) { L.forEach(function (h, k) { var b = a0 + k / n * PI * 2 + turn; h.x = p.x + Math.cos(b) * R0; h.y = p.y + Math.sin(b) * R0; }); }
    yield* c.over(44, function () { place(130, 0); });
    yield* c.over(Math.round(260 / v), function (u) { place(Math.abs(130 - u * 260), s * u * 0.7); });
    L.forEach(function (h) { h.driven = false; h.on = h.t - h.warn; h.off = 12; });
  }
  /* a bud at a bed that turns as it opens: walk out between two petals */
  function* bloom(c, p) {
    var n = Math.round(c.d(9, 13)), a0 = c.r.range(0, PI), s = c.r.sign(), L: any[] = [], i;
    for (i = 0; i < n; i++) L.push(c.shot(p.x, p.y, 0, 0, { driven: true, warn: 40, r: 7, cull: 0, tone: 'violet' }));
    function place(R0, turn) { L.forEach(function (h, k) { var b = a0 + k / n * PI * 2 + turn; h.x = p.x + Math.cos(b) * R0; h.y = p.y + Math.sin(b) * R0; }); }
    yield* c.over(40, function (u) { place(30 + 30 * u, 0); });
    var v = c.d(1.7, 2.4), t = Math.round(260 / v);
    yield* c.over(t, function (u) { place(60 + u * t * v, s * u * 1.1); });
    L.forEach(function (h) { h.driven = false; h.on = h.t - h.warn; h.off = 12; });
  }
  function* garden(c) {
    BEDS.forEach(function (b) { var p = c.at(b[0], b[1]); c.go(c.orbit({ x: p.x, y: p.y, n: 5, r: 92, amp: 24, open: 2, dur: 1e6, shot: { tone: 'red' } })); });
    var moon = c.at(83, 6), mid = c.at(83.5, 15);
    yield 50;
    for (var i = 0; ; i++) {
      var F = c.w.F, near = BEDS.map(function (b) { return c.at(b[0], b[1]); }).sort(function (a, b) { return Math.hypot(a.x - F.x, a.y - F.y) - Math.hypot(b.x - F.x, b.y - F.y); });
      c.go(bloom(c, near[i % 2]));
      if (c.w.hard > 0.55 && i % 2) c.go(bloom(c, near[0]));
      yield Math.round(c.d(90, 36));
      if (i % 2 === 0 || c.w.hard > 0.55) c.go(crown(c));
      if (i % 3 === 2) c.go(c.braid({ x: clamp(c.w.F.x, c.q.x0 + 80, c.q.x1 - 80), y: moon.y, dur: 150, shot: { tone: 'violet' } }));
      else c.go(c.rose({ x: mid.x, y: mid.y, k: i % 2 ? 3 : 5, n: Math.round(c.d(30, 54)), v: c.d(2, 3.2), shot: { tone: 'red' } }));
      yield Math.round(c.d(130, 60));
    }
  }

  /* ── choir: three singers, one voice at a time. Each verse is a shape of the fight behind the bronze doors ── */
  function* glide(c, f) {
    var F = c.w.F, q = c.q, others = of(c, 'singer').filter(function (s) { return s !== f; }), best = null, bs = -1e9;
    for (var i = 0; i < 10; i++) {
      var a = i / 10 * PI * 2, x = clamp(F.x + Math.cos(a) * 230, q.x0 + 30, q.x1 - 30), y = clamp(F.y + Math.sin(a) * 230, q.y0 + 30, q.y1 - 30);
      var s = Math.hypot(x - F.x, y - F.y) - Math.hypot(x - f.x, y - f.y) * 0.3;
      others.forEach(function (o) { s += Math.min(200, Math.hypot(x - o.x, y - o.y)) * 0.6; });
      if (s > bs) { bs = s; best = { x: x, y: y }; }
    }
    var x0 = f.x, y0 = f.y; c.set(f, 'move');
    yield* c.over(30, function (u) { var e = u * u * (3 - 2 * u); f.x = x0 + (best.x - x0) * e; f.y = y0 + (best.y - y0) * e; });
  }
  var VERSE = {
    /* brimstone darts: aimed fans */
    red: function* (c, f) {
      for (var i = 0; i < 3; i++) {
        yield* swell(c, f, i ? 16 : 40); var a = c.lead(f.x, f.y, 3, i === 1 ? 1 : 0), v = c.d(2.6, 3.6);
        var half = c.w.hard > 0.55 ? 3 : 2; for (var j = -half; j <= half; j++) c.shot(f.x, f.y, a + j * c.d(0.3, 0.17), v, { tone: 'red' });
        c.sfx('ares/burst', 0.4); yield 14;
      }
    },
    /* hellblast: a coal thrown where you are, then it bursts into a ring */
    violet: function* (c, f) {
      for (var i = 0; i < 3; i++) {
        yield* swell(c, f, i ? 12 : 36);
        var tx = c.w.F.x, ty = c.w.F.y, warn = Math.round(c.d(56, 44)), coal = c.shot(f.x, f.y, 0, 0, { driven: true, r: 9, cull: 0, tone: 'violet' });
        c.hz({ k: 'blast', skin: 'fire', tone: 'violet', x: tx, y: ty, r: 46, warn: warn, on: 10, off: 12 });
        c.go((function* (h, sx, sy, gx, gy, n) {
          yield* c.over(n, function (u) { h.x = sx + (gx - sx) * u; h.y = sy + (gy - sy) * u; });
          h.dead = true; c.sfx('mine/boom', 0.4); c.burstRing(gx, gy, { n: Math.round(c.d(8, 22)), gaps: 1, gw: 0.3, v: c.d(1.6, 2.9), shot: { tone: 'violet' } });
        })(coal, f.x, f.y, tx, ty, warn));
        yield Math.round(c.d(40, 28));
      }
    },
    /* the cross-beams */
    gold: function* (c, f) {
      for (var i = 0; i < 2; i++) {
        var a = c.aim(f.x, f.y), sp = i ? 0 : c.d(0.34, 0.24), warn = Math.round(c.d(58, 44));
        c.go(swell(c, f, warn));
        (sp ? [a - sp, a + sp] : [a, a + 0.55, a - 0.55]).forEach(function (b) { c.hz({ k: 'beam', skin: 'laser', tone: 'gold', x: f.x, y: f.y, a: b, len: 1400, w: 18, warn: warn, on: Math.round(c.d(18, 40)), off: 10, va: c.w.hard > 0.55 ? (b < a ? 0.006 : -0.006) : 0 }); });
        c.sfx('beam/charge', 0.4); yield warn; c.sfx('beam/start', 0.4); yield 30;
      }
    }
  };
  function* choir(c) {
    var singers = of(c, 'singer'), last = null, i = 0;
    yield 30;
    function* sing(f) { yield* glide(c, f); yield* VERSE[f.tone](c, f); c.set(f, 'idle'); f.glow = 0; c.w.give(f); }
    while (c.w.t < 2850) {
      /* everyone sings once in order first; then the one with the best line takes the token (one voice, more on harder) */
      var free = singers.filter(function (s) { return s !== last && !c.w.busy(s); });
      var f = i < 3 ? singers[i] : free.sort(function (a, b) { return Math.hypot(c.w.F.x - b.x, c.w.F.y - b.y) - Math.hypot(c.w.F.x - a.x, c.w.F.y - a.y) + c.r.range(-90, 90); })[0];
      if (!f || !c.w.claim(f)) { yield 8; continue; }
      last = f; i++; c.go(sing(f));
      yield Math.round(c.d(30, 70));
    }
    while (singers.some(function (s) { return c.w.busy(s); })) yield 8;
    /* the last verse: all three, over a slow wall with a hole in it */
    c.go(c.curtain({ side: 'left', rows: 5, every: 56, v: 1.6, hole: c.d(170, 120), shot: { tone: 'violet' } }));
    for (i = 0; i < 3; i++) { yield 60; c.go(VERSE[singers[i].tone](c, singers[i])); yield 50; }
    yield 150; c.sfx('holo/break', 0.8);
  }

  /* once per save: rooms that were ticked off for having met her, unplayed, are live again */
  function rearm() { var s = NEU.save; if (s && !s.flagged('castle_live')) { s.flag('castle_live', 1); G.set('b_ramparts', false); G.set('b_world', false); } }
  var SOLID = ['statue', 'armour', 'urn', 'candelabra', 'column'];
  /* the stone a prop is cut from, by where it stands: look-castle's names */
  function part(px, py) { return py < 26 ? (px >= 104 ? 'b6_dark' : px >= 64 ? 'b2_blocks' : 'b7_altar') : px >= 60 && px < 96 ? 'b2_blocks' : 'b1_throne'; }
  /* the lights duck while a room fights, so what flies can be read */
  var duck = 0;
  function ducking(base, by) {
    var h = NEU.gfx && NEU.gfx.walk, m = h && h.sim, to = m && m.ch && !m.won ? (typeof by === 'number' ? by : by[m.ch.id] || 0) : 0;
    duck += (to - duck) * 0.06; return Math.min(0.75, base + Math.round(duck * 20) / 20);
  }
  function columns() { var L: any[] = []; g.forEach(function (r, cy) { r.forEach(function (ch, cx) { if (ch === '|') L.push({ t: 'castleprop', v: 'column', x: cx, y: cy, part: part(cx, cy) }); }); }); return L; }
  G.room('b_ramparts', {
    tileset: 'castle', tiles: g.map(function (r) { return r.join(''); }).join('\n'),
    spawns: { south: { x: 6, y: 50, face: 'up' }, hall: { x: 7, y: 11, face: 'down' }, default: { x: 6, y: 50, face: 'up' } },
    shade: function () { return ducking(NEU.settings && NEU.settings.brighterDark ? 0.2 : 0.34, 0.22); },
    onEnter: function (c) {
      rearm();
      /* from her hall (a save from before the ramparts, or a door skipped): never shut in between two locked ends */
      if (c.player.y < 12 * 16 && c.player.x < 12 * 16) G.set('b_ramparts', true);
    },
    entities: [{ t: 'rampfloor', x: 0, y: 0 },
      { t: 'exit', x: 6, y: 52, to: 'b_world', spawn: 'b7_altar_hall', style: 'double' },
      { t: 'exit', x: 7, y: 9, to: 'b8_hall', spawn: 'south', style: 'double', lines: ['the last door. the long hall is behind it.'] },
      { t: 'save', x: 56, y: 12 }
    ].concat(
      [[35, 41, 92, '#B892FF'], [35, 53, 80, '#C23440'], [74, 47, 120, '#D8AE52'], [105, 47, 80, '#8C6CF0'], [128, 47, 96, '#FFB060'], [127, 16, 96, '#C23440'],
        [83, 6, 130, '#C23440'], [83, 17, 110, '#8E1F22'], [34, 9, 130, '#8C6CF0'], [55, 15, 60, '#D8AE52']]
        .map(function (p) { return { t: 'castleprop', v: 'glow', x: p[0], y: p[1], r: p[2], col: p[3], g: 0.07 } as any; }),
      columns(),
      [['sconce', [6, 43], [14, 45], [56, 41], [91, 41], [99, 36], [108, 36], [125, 36], [134, 36], [126, 27], [131, 27], [115, 6], [139, 6], [107, 10], [56, 9], [22, 5], [28, 5], [39, 5], [45, 5], [15, 13], [6, 9], [10, 9]],
        ['candelabra', [21, 55], [47, 55], [97, 38], [134, 38], [124, 47], [133, 47], [113, 24], [141, 24], [30, 12], [38, 12], [18, 23], [49, 23], [3, 49], [10, 49]],
        ['statue', [56, 43], [126, 28], [131, 28], [54, 10], [58, 10], [19, 7], [48, 7], [5, 10], [10, 10]],
        ['armour', [12, 46], [16, 46], [13, 14], [16, 14]],
        ['urn', [17, 41], [17, 54], [52, 45], [96, 50], [135, 55], [52, 10], [60, 10], [18, 6], [49, 6]],
        ['books', [97, 46], [110, 46], [112, 38], [120, 55], [123, 54]], ['bones', [123, 8], [130, 24], [113, 14], [141, 16], [109, 18]], ['rubble', [23, 56], [45, 56], [94, 53], [116, 14], [138, 24]], ['candles', [20, 56], [48, 56], [124, 32], [133, 32], [54, 20], [58, 20], [106, 18]]]
        .reduce(function (L: any[], q: any) { q.slice(1).forEach(function (p) { L.push({ t: 'castleprop', v: q[0], x: p[0], y: p[1], solid: SOLID.indexOf(q[0]) >= 0, part: part(p[0], p[1]) }); }); return L; }, []))
  }, {
    look: 'iron',
    doors: [{ x: 53, y: 46, n: 4, ch: 'nave' }, { x: 59, y: 46, n: 4, ch: 'clock', way: 'in' }, { x: 88, y: 46, n: 4, ch: 'clock' },
      { x: 127, y: 36, n: 4, dir: 'h', ch: 'books' }, { x: 127, y: 26, n: 4, dir: 'h', ch: 'bones', way: 'in' }, { x: 111, y: 14, n: 4, ch: 'bones' },
      { x: 63, y: 14, n: 4, ch: 'roses' }, { x: 50, y: 14, n: 4, ch: 'choir', way: 'in' }, { x: 17, y: 14, n: 4, ch: 'choir' }],
    chambers: [
      { id: 'nave', rect: [17, 41, 52, 56], goal: 'cross', snare: 'light', out: [50, 46, 52, 49], back: { x: 14, y: 47, face: 'right' }, tone: 'gold',
        foes: [20, 25, 30, 35, 40, 45, 50].map(function (tx, i) { return { k: 'prop', x: tx, y: 40, look: 'window', tone: ['red', 'violet', 'gold'][i % 3] }; })
          .concat([{ k: 'turret', x: 52, y: 42, look: 'candelabrum', tone: 'red', every: 1.3, fan: 3 } as any, { k: 'turret', x: 52, y: 53, look: 'candelabrum', tone: 'red', every: 1.3, fan: 3 } as any], gate('b_ramparts', 'glass', 'violet', 28, 45.6, 28, 54), gate('b_ramparts', 'glass', 'gold', 42, 39.6, 42, 48.2)),
        run: nave },
      { id: 'clock', rect: [60, 37, 87, 56], goal: 'hold', back: { x: 56, y: 47, face: 'right' }, tone: 'gold',
        foes: [{ k: 'prop', x: CX, y: CY, look: 'clock', tone: 'gold' }].concat(FACE), run: clock },
      { id: 'books', rect: [96, 37, 135, 55], goal: 'cross', snare: 'light', out: [126, 37, 131, 39], back: { x: 92, y: 47, face: 'right' }, tone: 'violet',
        foes: [{ k: 'hunter', x: 110, y: 39, look: 'grimoire', every: 1.2 }, { k: 'hunter', x: 121, y: 53, look: 'grimoire', every: 1.3, tone: 'red' }, { k: 'hunter', x: 133, y: 46, look: 'grimoire', every: 1.4 } as any].concat(gate('b_ramparts', 'brass', 'violet', 111, 48.6, 111, 55), gate('b_ramparts', 'brass', 'red', 121, 35.6, 121, 42.2)),
        run: library },
      { id: 'bones', rect: [112, 7, 142, 25], goal: 'hold', back: { x: 129, y: 29, face: 'up' }, tone: 'red',
        foes: [{ k: 'lancer', x: 140, y: 9, look: 'skull', every: 1.1 }],
        run: ossuary },
      { id: 'roses', rect: [64, 5, 103, 25], goal: 'cross', snare: 'light', out: [64, 13, 66, 18], back: { x: 107, y: 15, face: 'left' }, tone: 'red',
        run: garden },
      { id: 'choir', rect: [18, 6, 49, 24], goal: 'hold', back: { x: 54, y: 15, face: 'left' }, tone: 'violet',
        foes: [{ k: 'prop', x: 24, y: 9, look: 'singer', tone: 'red' }, { k: 'prop', x: 33, y: 8, look: 'singer', tone: 'violet' }, { k: 'prop', x: 42, y: 9, look: 'singer', tone: 'gold' }],
        run: choir }
    ]
  });

  /* ═══ the castle's own rooms (b_world): each fights with what stands in it ═══ */
  function* roar(c, f, n, keep = 20) { yield* swell(c, f, n); yield keep; c.set(f, 'idle'); f.glow = 0; }
  /* a thing thrown in an arc: its shadow is the ring where it lands */
  function* lob(c, x, y, tx, ty, n, tone, then) {
    var h = c.shot(x, y, 0, 0, { driven: true, r: 8, cull: 0, tone: tone, warn: 1e6 });   /* in the air it harms nobody */
    c.hz({ k: 'blast', skin: 'fire', tone: tone, x: tx, y: ty, r: c.d(38, 50), warn: n, on: 10, off: 12 });
    yield* c.over(n, function (u) { h.x = x + (tx - x) * u; h.y = y + (ty - y) * u - Math.sin(u * PI) * 90; });
    h.dead = true; c.sfx('mine/boom', 0.35); if (then) then(tx, ty);
  }

  function gates(c, o: any = {}) { c.gates(c.w.foes.filter(function (f) { return f.o.post; }), Object.assign({ on: Math.round(c.d(104, 110)), rest: Math.round(c.d(46, 38)) }, o)); }

  /* great hall: the hearth. Tongues where you are, coals over the table, and one long breath the table shields you from */
  function* hearth(c) {
    var f = of(c, 'hearth')[0], m = { x: f.x, y: f.y + 30 }, F = c.w.F, hot = c.w.hard > 0.55, i, k;
    function* tongues(as) {
      var warn = Math.round(c.d(50, 36)); c.go(roar(c, f, warn));
      as.forEach(function (a) { c.hz({ k: 'beam', skin: 'fire', tone: 'orange', x: m.x, y: m.y, a: clamp(a, 0.08, PI - 0.08), len: 1400, w: c.d(26, 34), warn: warn, on: 24, off: 14 }); });
      c.sfx('beam/charge', 0.3); yield warn; c.sfx('ares/burst', 0.5); c.shake(0.12);
    }
    function coals(n) {
      for (k = 0; k < n; k++) {
        var tx = clamp(F.x + F.vx * 40 + (k - (n - 1) / 2) * 110, c.q.x0 + 30, c.q.x1 - 30), ty = clamp(F.y + (k % 2 ? 46 : -10), c.q.y0 + 50, c.q.y1 - 20);
        c.go(lob(c, m.x, m.y, tx, ty, Math.round(c.d(62, 48)) + k * 7, 'orange', function (x, y) { for (var j = 0; j < (hot ? 8 : 4); j++) c.shot(x, y, j / (hot ? 8 : 4) * PI * 2 + 0.4, c.d(1.6, 2.6), { tone: 'orange' }); }));
      }
    }
    function* breath(s) {
      var warn = Math.round(c.d(76, 54)), on = Math.round(c.d(236, 160)); c.go(roar(c, f, warn, on));
      c.hz({ k: 'beam', skin: 'fire', tone: 'red', x: m.x, y: m.y, a: s > 0 ? 0.1 : PI - 0.1, len: 1400, w: 30, warn: warn, on: on, off: 16, va: s * (PI - 0.2) / on });
      c.sfx('beam/charge', 0.6); yield warn; c.sfx('beam/start', 0.6); c.shake(0.25); yield on + 10;
    }
    gates(c);
    for (i = 0; ; i++) {
      var a = c.lead(m.x, m.y, 9, i % 2 ? 1 : 0.4); yield* tongues(i % 2 ? [a - 0.42, a + 0.42] : [a]); yield Math.round(c.d(30, 24));
      coals(hot ? 2 : 1); yield Math.round(c.d(58, 44));
      if (i % 4 === 3) yield* breath(F.x > m.x ? -1 : 1);
    }
  }

  /* the frozen well: cracks run out of it, snowflakes grow and shatter, ice comes off the roof */
  function* flake(c, x, y, R, warn) {
    var a0 = c.r.range(0, PI / 3), L: any[] = [], v = c.d(1.5, 2.5), s = c.r.sign();
    function bead(r, a) { L.push({ h: c.shot(x, y, 0, 0, { driven: true, warn: warn, r: 6, cull: 0, tone: 'cyan' }), r: r, a: a }); }
    for (var k = 0; k < 6; k++) { for (var i = 1; i <= 3; i++) bead(R * i / 3, a0 + k * PI / 3); bead(R * 0.8, a0 + k * PI / 3 + 0.3); bead(R * 0.8, a0 + k * PI / 3 - 0.3); }
    c.sfx('beam/charge', 0.15);
    yield* c.over(warn, function (u) { var e = 1 - (1 - u) * (1 - u); L.forEach(function (b) { b.h.x = x + Math.cos(b.a) * b.r * e; b.h.y = y + Math.sin(b.a) * b.r * e; }); });
    c.sfx('holo/break', 0.35);
    L.forEach(function (b) { var h = b.h, w = b.a + s * 0.25; h.driven = false; h.vx = Math.cos(w) * v * (0.6 + b.r / R * 0.6); h.vy = Math.sin(w) * v * (0.6 + b.r / R * 0.6); h.cull = 1; });
  }
  function* well(c) {
    var f = of(c, 'well')[0], F = c.w.F, hot = c.w.hard > 0.55, i, n;
    function* cracks(k) {
      var warn = Math.round(c.d(56, 38)), a0 = c.aim(f.x, f.y); c.go(roar(c, f, warn));
      for (n = 0; n < k; n++) { var a = a0 + n / k * PI * 2, d = c.w.ray(f.x, f.y, a, 900); c.hz({ k: 'arc', skin: 'tesla', tone: 'cyan', x: f.x + Math.cos(a) * 40, y: f.y + Math.sin(a) * 40, x2: f.x + Math.cos(a) * d, y2: f.y + Math.sin(a) * d, w: c.d(12, 18), warn: warn, on: 22, off: 8 }); }
      c.sfx('ares/lock', 0.3); yield warn; c.sfx('ares/tesla', 0.5); c.shake(0.15);
    }
    function fall() { return flake(c, clamp(F.x + F.vx * 20, c.q.x0 + 60, c.q.x1 - 60), clamp(F.y + F.vy * 20, c.q.y0 + 60, c.q.y1 - 60), c.d(84, 100), Math.round(c.d(58, 42))); }
    gates(c, { skin: 'laser' });
    /* two arms of frost turn about the well: go round with them */
    c.go((function* () { for (;;) { c.go(roar(c, f, 54, 330)); yield* c.sweep({ x: f.x, y: f.y, arms: 2, va: c.r.sign() * c.d(0.0085, 0.013), dur: 330, w: 15, len: c.d(112, 124), skin: 'fire' }); yield 50; } })());
    for (i = 0; ; i++) {
      yield Math.round(c.d(80, 60)); c.go(fall());
      if (i % 3 === 2) { yield Math.round(c.d(60, 34)); yield* cracks(hot ? 4 : 3); }
    }
  }

  /* the library: two books that read you. They hang ahead and tie a thread across your way; between threads they turn a page at you */
  function* pair(c) {
    var F = c.w.F, i, j, air = { cull: 0, on: 200, off: 12 };   /* they fly: so does what they throw, over the shelves */
    gates(c, { skin: 'light' });
    for (i = 0; ; i++) {
      yield Math.round(c.d(96, 54));
      var two = of(c, 'grimoire'), f = two[i % 2]; if (!f || f.st !== 'idle' || Math.hypot(F.x - f.x, F.y - f.y) < 90) continue;   /* a book with a thread in its hands does not read */
      yield* c.over(Math.round(c.d(34, 22)), function (u) { if (f.st === 'idle') f.glow = u; });
      if (f.st !== 'idle') continue;
      var a = c.aim(f.x, f.y), n = c.w.hard > 0.55 ? 5 : 2; for (j = 0; j < n; j++) c.shot(f.x, f.y, a + (j - (n - 1) / 2) * c.d(0.5, 0.22), c.d(1.8, 3), Object.assign({ tone: f.tone }, air));
      f.kick = 1; f.glow = 0; c.sfx('ares/burst', 0.3);
    }
  }

  /* the crypt: the candles duck, and the graves look at you */
  var GRAVES = [[2, 3.5], [5, 3.5], [16, 3.5], [19, 3.5], [19, 10.5], [16, 10.5], [5, 10.5], [2, 10.5]];
  function* crypt(c) {
    var G8 = of(c, 'grave'), F = c.w.F, hot = c.w.hard > 0.55, i, n, last: any = null;
    /* it opens, follows you, holds still for the last third, and burns along the line it held */
    function* look(f, lead = 0) {
      var warn = Math.round(c.d(64, 42)), a = c.lead(f.x, f.y, 6, lead), h = c.hz({ k: 'beam', skin: 'laser', tone: 'red', x: f.x, y: f.y, a: a, len: 1400, w: c.d(14, 20), warn: warn, on: Math.round(c.d(18, 28)), off: 12 });
      c.set(f, 'aim'); c.sfx('ares/lock', 0.2);
      yield* c.over(Math.round(warn * 0.62), function (u) { h.a = c.lead(f.x, f.y, 6, lead); f.a = h.a; f.glow = u * 0.6; });
      yield warn - Math.round(warn * 0.62); f.kick = 1; c.set(f, 'fire'); c.sfx('beam/start', 0.35); yield 30; c.set(f, 'idle'); f.glow = 0;
    }
    function far(k) { var ORD = c.r.shuffle([0, 1, 2, 3, 4, 5, 6, 7]); return G8.filter(function (f) { return f.st === 'idle' && f !== last && Math.hypot(f.x - F.x, f.y - F.y) > 130; }).sort(function (a, b) { return ORD[G8.indexOf(a)] - ORD[G8.indexOf(b)]; }).slice(0, k); }
    yield 50;
    for (i = 0; i < 4; i++) { far(1).forEach(function (f) { last = f; c.go(look(f)); }); yield Math.round(c.d(70, 44)); }
    for (i = 0; i < 5; i++) { far(hot ? 3 : 2).forEach(function (f, k) { last = f; c.go(look(f, k)); }); yield Math.round(c.d(96, 56)); }
    /* they pass it round the room, one after the other */
    for (n = 0; n < 2; n++) { for (i = 0; i < 8; i++) { var f = G8[n ? 7 - i : i]; if (f.st === 'idle') c.go(look(f)); yield Math.round(c.d(26, 15)); } yield 60; }
    c.foe({ k: 'lancer', x: 10.5, y: 4, look: 'skull', tone: 'red', temp: true, every: c.d(1.5, 0.8) });
    for (i = 0; i < 4; i++) { far(hot ? 3 : 1).forEach(function (f, k) { c.go(look(f, k)); }); yield Math.round(c.d(100, 60)); }
    yield 40;
    /* and once all together, through the middle of the room: stand between two */
    G8.forEach(function (f, k) { var w = 70; c.set(f, 'aim'); c.hz({ k: 'beam', skin: 'laser', tone: k % 2 ? 'violet' : 'red', x: f.x, y: f.y, a: Math.atan2(c.q.cy - f.y, c.q.cx - f.x) + (k % 2 ? 0.05 : -0.05), len: 1400, w: 18, warn: w, on: 46, off: 14 }); });
    c.sfx('beam/charge', 0.6); yield 70; c.sfx('beam/start', 0.6); c.shake(0.3); G8.forEach(function (f) { c.set(f, 'fire'); }); yield 60;
  }

  /* the gallery's east walk: a slow light through the windows, once. It teaches the nave. */
  var CD = NEU.castleDef, before = CD && CD.onEnter;
  if (CD) {
    CD.onEnter = function (c) { rearm(); if (before) before(c); };
    CD.entities.forEach(function (e) { if (e.v === 'column' && [34, 46, 58].indexOf(e.x) >= 0 && e.y > 30) e.mask = true; });
    var shade0 = CD.shade, DUCK: any = { hearth: 0.2, well: 0.25, pair: 0.12, crypt: 0.3, gallery: 0.12 };
    CD.shade = function (c) { return ducking(shade0 ? shade0(c) : 0.45, DUCK); };
  }
  if (CD) G.hang('b_world', CD, {
    look: 'iron',
    /* the rooms before the crypt let you run, if you can; the crypt is the first that shuts on you, on both sides */
    doors: [{ x: 10, y: 12, n: 2, dir: 'h', ch: 'crypt', way: 'in' }, { x: 21, y: 7, n: 2, ch: 'crypt', way: 'in' }],
    chambers: [
      { id: 'gallery', rect: [28, 32, 61, 37], goal: 'cross', out: [60, 32, 61, 37], back: { x: 24, y: 35, face: 'right' }, tone: 'gold',
        foes: gate('b_world', 'glass', 'gold', 34, 31, 34, 36, 'mask', 'mask').concat(gate('b_world', 'glass', 'violet', 46, 31, 46, 36, 'mask', 'mask'), gate('b_world', 'glass', 'gold', 58, 31, 58, 36, 'mask', 'mask')),
        run: function* (c) { gates(c, { skin: 'light' }); yield 1e9; } },
      { id: 'hearth', rect: [43, 16, 64, 25], goal: 'cross', out: [43, 20, 43, 21], back: { x: 62, y: 29, face: 'up' }, tone: 'orange',
        foes: [{ k: 'prop', x: 54.5, y: 16, look: 'hearth', tone: 'orange' } as any].concat(gate('b_world', 'embers', 'orange', 61, 14.6, 61, 25), gate('b_world', 'embers', 'red', 51, 14.6, 51, 22.1), gate('b_world', 'embers', 'orange', 47, 14.6, 47, 25), gate('b_world', 'embers', 'red', 44, 19.2, 44, 21.8, 'stud', 'stud')), run: hearth },
      { id: 'well', rect: [21, 16, 42, 26], goal: 'cross', out: [21, 20, 21, 21], back: { x: 45, y: 20, face: 'left' }, tone: 'cyan',
        foes: [{ k: 'prop', x: 32.5, y: 20.5, look: 'well', tone: 'cyan' } as any].concat(gate('b_world', 'ice', 'cyan', 38.5, 14.6, 38.5, 26), gate('b_world', 'ice', 'cyan', 26.5, 14.6, 26.5, 26), gate('b_world', 'ice', 'cyan', 22, 19.2, 22, 21.8, 'stud', 'stud')), run: well },
      { id: 'pair', rect: [1, 14, 20, 26], goal: 'cross', snare: 'light', pair: 'grimoire', out: [10, 14, 11, 14], back: { x: 23, y: 20, face: 'left' }, tone: 'violet',
        foes: gate('b_world', 'brass', 'violet', 13.5, 14.6, 13.5, 26).concat(gate('b_world', 'brass', 'red', 9.3, 15.4, 11.7, 15.4, 'stud', 'stud')), run: pair },
      { id: 'crypt', rect: [1, 2, 20, 11], goal: 'hold', back: { x: 10, y: 14, face: 'up' }, tone: 'red', foes: GRAVES.map(function (p) { return { k: 'prop', x: p[0], y: p[1], look: 'grave', tone: 'red' } as any; }), run: crypt,
        onClear: function (api) { if (!api.flagged('castle_crypt')) { api.flag('castle_crypt', 1); if (NEU.save && NEU.save.addCoins) NEU.save.addCoins(80); api.say(['the graves shut their eyes.', 'eighty coins were holding them open.'], 'narr'); } } } as any]
  });
  NEU.act4RoomsX = (NEU.act4RoomsX || []).concat(['b_ramparts']);
})();
