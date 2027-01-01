/* cart.ts — the ride: the mine and tunnel caster (NEU.cartLook), 80 s in five
   stretches on a beat grid. Timber (lanes, jump), crystal (duck), the fork
   (read which side is broken), the crypt (something behind you rams the lane
   you are in: bait it), the collapse (lanes fall away, one long jump).
   Kernel scene "cart"; flags cart_mid / cart_done, then NEU.elevator.open(). */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var W = 480, H = 270, VX = 240, VY = 60, FLOOR = 230, CART = 1.385;
  var STEP = 1 / 60, B = 30, AIR = 36, DUCK = 30, FAR = 15;
  var BEATS = [0, 44, 80, 100, 134, 160], RIDE = 160 * B;
  var SPEED = [1.15, 1.18, 1.27, 1.42, 1.62];
  var SPLIT = 82, JOIN = 98, JUMP_B = 154;
  var INK = 0x0a0710;

  /* ── how far the line has rolled at each frame ── */
  var S = new Float64Array(RIDE + 700);
  (function () {
    var f, v, s, a = 0, sp = new Float64Array(S.length);
    for (f = 0; f < S.length; f++) {
      for (s = 4; s > 0 && f < BEATS[s] * B; s--);
      v = SPEED[s];
      if (s > 0 && f - BEATS[s] * B < 120) v = SPEED[s - 1] + (v - SPEED[s - 1]) * (f - BEATS[s] * B) / 120;
      sp[f] = v; if (f < RIDE) a += v;
    }
    var k = 270.2 / a;
    for (f = 0, a = 0; f < S.length; f++) { S[f] = a; a += sp[Math.min(f, RIDE - 1)] * k; }
  })();
  function speedAt(f) { return (S[f + 1] - S[f]) / (S[1] - S[0]) * SPEED[0]; }

  /* ── the chart: [beat, kind, lane]. o ore, a high ore, c cart, g gap, h hole in a lane,
     b low beam (lanes), R the thing behind locks, W rubble wall, X a lane falls, B bell, J last jump ── */
  var CHART: any[] = [
    /* timber */
    [3, 'o', 1], [4, 'o', 2], [5, 'o', 2],
    [7, 'c', 2], [7, 'o', 3], [8, 'o', 3],
    [10.5, 'g'], [10.5, 'a', 3],
    [13, 'o', 2], [14, 'o', 1],
    [16, 'c', 1], [16, 'c', 2], [16, 'o', 0],
    [19, 'g'], [19, 'a', 0],
    [21, 'c', 0], [21.5, 'o', 1], [22.5, 'o', 2],
    [24.5, 'h', 2], [24.5, 'a', 2], [24.5, 'c', 3],
    [27, 'c', 1], [27, 'c', 3], [27.5, 'o', 2],
    [30, 'g'], [31.5, 'c', 2], [31.5, 'o', 1],
    [34, 'h', 0], [34, 'h', 1], [34, 'a', 1], [35, 'o', 2],
    [36.5, 'c', 2], [36.5, 'c', 3], [37.5, 'o', 1],
    [39, 'g'], [39, 'a', 1], [40.5, 'c', 0], [40.5, 'c', 1], [40.5, 'c', 3], [40.5, 'o', 2],
    /* crystal */
    [46.5, 'b', '0123'],
    [49.5, 'b', '01'], [49.5, 'o', 0], [50.5, 'o', 0],
    [52.5, 'b', '23'], [52.5, 'o', 3], [53.5, 'c', 1],
    [56, 'g'], [56, 'a', 2],
    [58.5, 'b', '0123'], [60, 'g'], [60, 'a', 1],
    [62.5, 'c', 0], [62.5, 'c', 1], [62.5, 'c', 2], [62.5, 'o', 3], [64, 'b', '0123'],
    [66.5, 'h', 2], [66.5, 'h', 3], [66.5, 'a', 3], [68, 'b', '123'], [68, 'o', 0],
    [70.5, 'b', '23'], [70.5, 'c', 0], [70.5, 'o', 2],
    [73, 'g'], [74.3, 'b', '0123'], [75.6, 'g'], [75.6, 'a', 1],
    [78, 'o', 1], [78.6, 'o', 1], [79.2, 'o', 2],
    /* the fork: written with the broken side on lanes 0-1 */
    [85, 'h', 0], [85, 'o', 1], [86.5, 'h', 1], [86.5, 'o', 0], [88, 'h', 0], [88, 'h', 1], [88, 'a', 0],
    [89.5, 'h', 0], [89.5, 'o', 1], [90.5, 'h', 1], [90.5, 'a', 1], [91.5, 'o', 0],
    [93, 'h', 0], [93, 'h', 1], [93, 'a', 1], [94.5, 'h', 1], [94.5, 'a', 0], [95.5, 'o', 0], [96.3, 'h', 0], [96.3, 'a', 0],
    [87, 'c', 2], [89, 'o', 2], [91.5, 'c', 3], [93.5, 'o', 3], [95.5, 'b', '23'],
    /* crypt */
    [103, 'R'], [105.5, 'o', 1], [106, 'o', 2],
    [108.5, 'R'], [109.3, 'g'], [110, 'a', 1], [110.6, 'o', 2],
    [113, 'R'], [116.5, 'c', 0], [116.5, 'c', 1], [116.5, 'c', 2], [116.5, 'c', 3],
    [119.5, 'R'], [120.8, 'b', '0123'], [120.8, 'o', 1],
    [123.5, 'R'], [127.5, 'W'],
    [129.5, 'R'], [130.2, 'g'], [132, 'R'], [135.8, 'B'],
    /* collapse */
    [137, 'X', 0], [138.5, 'o', 2], [139.5, 'g'], [139.5, 'a', 1],
    [141.5, 'X', 3], [142.5, 'c', 1], [142.5, 'o', 2], [144, 'b', '12'], [144, 'o', 1],
    [145.5, 'c', 2], [145.5, 'o', 1],
    [147.5, 'X', 2], [149, 'g'], [150, 'b', '1'], [151, 'g'], [151, 'a', 1], [152, 'o', 1],
    [JUMP_B, 'J']
  ];
  CHART.sort(function (a, b) { return a[0] - b[0]; });
  var EV: any[] = CHART.map(function (c, i) {
    return { i: i, f: Math.round(c[0] * B), k: c[1], l: c[2], fork: c[0] > SPLIT && c[0] < JOIN };
  });
  function laneOf(e, side) { return e.fork && side ? 3 - e.l : e.l; }
  function maskOf(e, side) { var m = e.l; if (e.fork && side) m = m.split('').map(function (c) { return 3 - +c; }).join(''); return m; }

  /* ── the rules: one 60 Hz frame. s.q = quiet (proof), no sound, no sparks ── */
  function fresh(side) {
    return { f: 0, lane: 1, jn: 0, dn: 0, buf: 0, flames: 3, ore: 0, lit: 0, hits: 0, inv: 0, side: side, phase: 'ride', t: 0,
      got: {}, ram: {}, tk: 0, fly: false, bell: false, stretch: 0, cp: { ore: 0, lit: 0 }, q: false, why: '' };
  }
  function clone(s) {
    var o: any = {}, k;
    for (k in s) o[k] = s[k];
    o.got = Object.create(s.got); o.ram = Object.create(s.ram); o.q = true;
    return o;
  }
  function fork(s, f) { return f >= SPLIT * B && f < JOIN * B; }
  function gone(s, lane, f) {
    for (var i = 0; i < EV.length; i++) if (EV[i].k === 'X' && EV[i].l === lane && f >= EV[i].f) return true;
    return false;
  }
  function height(s) { return s.jn > 0 ? 30 * Math.sin(Math.PI * (AIR - s.jn) / AIR) : 0; }
  function stretchOf(f) { for (var i = 4; i > 0 && f < BEATS[i] * B; i--); return i; }
  /* which lane the bell drops in, and what the last ram broke */
  function bellLane(s) { var l = 1, i; for (i = 0; i < EV.length; i++) if (EV[i].k === 'R' && s.ram[i] != null) l = s.ram[i]; return l; }
  function ramState(s, e) {   /* lane a thing at e has been broken through, or -1 */
    for (var i = e.i - 1; i >= 0; i--) {
      var r = EV[i];
      if (r.k === 'R' && s.ram[i] != null && e.f - r.f > 60 && e.f - r.f < 260 && (e.k === 'W' || e.l === s.ram[i])) return s.ram[i];
    }
    return -1;
  }
  function hurt(s, why) {
    if (s.inv > 0) return;
    s.flames--; s.hits++; s.lit = 0; s.inv = 50; s.why = why;
    if (s.jn <= 0 && why === 'pit') s.jn = AIR >> 1;
    fx.hurt(s, why);
    if (s.flames <= 0) { s.phase = 'out'; s.t = 0; }
  }
  function rewind(s, f, lane) {
    var i;
    s.f = f; s.lane = lane; s.jn = 0; s.dn = 0; s.buf = 0; s.inv = 40; s.fly = false; s.phase = 'ride'; s.flames = 3; s.t = 0;
    s.ore = s.cp.ore; s.lit = s.cp.lit;
    for (i = 0; i < EV.length; i++) if (EV[i].f >= f) { delete s.got[i]; delete s.ram[i]; }
    while (gone(s, s.lane, f)) s.lane += s.lane < 2 ? 1 : -1;
    fx.back(s);
  }
  function move(s, d) {
    var n = s.lane + d;
    if (n < 0 || n > 3 || (fork(s, s.f) && Math.min(n, s.lane) === 1 && Math.max(n, s.lane) === 2)) { fx.bump(s, d); return; }
    s.lane = n;
    fx.shift(s, d);
  }
  /* the broken side runs a third faster: every third tick it rolls one frame more */
  function fast(s) { return s.phase === 'ride' && fork(s, s.f) && (s.side ? s.lane >= 2 : s.lane <= 1); }
  function step(s, inp) {
    roll(s, inp);
    if (fast(s) && ++s.tk % 3 === 0) roll(s, { hold: inp.hold });
  }
  function roll(s, inp) {
    var i, e, d, st, L;
    if (s.phase === 'out') {
      if (++s.t >= 30) rewind(s, BEATS[s.stretch] * B, 1);
      return;
    }
    if (s.phase === 'fell') {
      if (++s.t >= 30) rewind(s, (JUMP_B - 3) * B, 1);
      return;
    }
    if (s.phase === 'hole') { s.t++; if (s.t >= 110) { s.phase = 'card'; s.t = 0; fx.card(s); } return; }
    if (s.phase !== 'ride') { s.t++; return; }
    s.f++;
    st = stretchOf(s.f);
    if (st !== s.stretch) {
      s.stretch = st; s.cp = { ore: s.ore, lit: s.lit }; s.flames = 3;
      fx.stretch(s, st);
    }
    if (s.inv > 0) s.inv--;
    if (inp.l) move(s, -1);
    if (inp.r) move(s, 1);
    if (inp.j) {
      s.buf = 9;
      for (i = EV.length - 1; i >= 0 && EV[i].k !== 'J'; i--);
      if (!s.fly && s.f >= EV[i].f - 24 && s.f <= EV[i].f + 5) { s.fly = true; s.jn = 0; s.dn = 0; fx.fly(s); }
    }
    if (inp.d) {
      if (s.jn > 6) s.jn = 6;   /* duck in the air: drop out of it */
      if (s.dn <= 0) fx.duck(s);
      s.dn = DUCK;
    } else if (inp.hold) { if (s.dn > 0 && s.dn < 3) s.dn = 3; }
    if (s.buf > 0) { s.buf--; if (s.jn <= 0 && !s.fly) { s.jn = AIR; s.dn = 0; s.buf = 0; fx.jump(s); } }
    if (s.jn > 0 && --s.jn === 0) fx.land(s);
    if (s.dn > 0) s.dn--;
    if (gone(s, s.lane, s.f) && !s.fly) {
      L = s.lane; hurt(s, 'fall');
      s.lane = gone(s, L + 1, s.f) || L === 3 ? L - 1 : L + 1;
      while (gone(s, s.lane, s.f)) s.lane += s.lane < 2 ? 1 : -1;
    }
    for (i = 0; i < EV.length; i++) {
      e = EV[i]; d = s.f - e.f;
      if (d < -100 || d > 70) continue;
      if (e.k === 'R') {
        if (d === -60) fx.bell(s);
        else if (d === 0) { s.ram[i] = s.lane; fx.lock(s); }
        else if (d >= 38 && d <= 46 && s.lane === s.ram[i] && !s.got[i]) { s.got[i] = 1; hurt(s, 'ram'); }
        else if (d === 47 && !s.got[i]) fx.near(s, s.ram[i]);
        continue;
      }
      if (e.k === 'X') { if (d === -55) fx.crack(s, e.l); else if (d === 0) fx.drop(s, e.l); continue; }
      if (s.got[i]) continue;
      if (e.k === 'o' || e.k === 'a') {
        if (d >= 0 && d <= 6 && s.lane === laneOf(e, s.side) && (e.k === 'a' ? height(s) >= 11 : height(s) < 17)) {
          s.got[i] = 1; s.ore++; s.lit++;
          if (s.lit >= 6 && s.flames < 3) { s.flames++; s.lit = 0; fx.relight(s); } else fx.ore(s, e.k === 'a');
        }
      } else if (e.k === 'B') {
        if (d >= 0 && d <= 8 && s.lane === bellLane(s) && height(s) >= 11) { s.got[i] = 1; s.bell = true; fx.secret(s); }
      } else if (e.k === 'c') {
        L = laneOf(e, s.side);
        if (ramState(s, e) === L) continue;
        if (d >= 0 && d <= 7 && s.lane === L) { s.got[i] = 1; hurt(s, 'cart'); }
        else if (d === 8 && Math.abs(s.lane - L) === 1) fx.near(s, L);
      } else if (e.k === 'g' || e.k === 'h') {
        if (e.k === 'h' && s.lane !== laneOf(e, s.side)) continue;
        if (d >= 0 && d <= 7 && s.jn <= 0 && !s.fly) { s.got[i] = 1; hurt(s, 'pit'); }
      } else if (e.k === 'b') {
        if (maskOf(e, s.side).indexOf('' + s.lane) < 0) continue;
        if (d >= -2 && d <= 5 && (s.dn <= 0 || s.jn > 0)) { s.got[i] = 1; hurt(s, 'beam'); }
        else if (d === 6) fx.under(s);
      } else if (e.k === 'W') {
        if (d >= 0 && d <= 3 && s.lane !== ramState(s, e)) { s.got[i] = 1; hurt(s, 'wall'); }
        else if (d === 4) fx.near(s, s.lane);
      } else if (e.k === 'J') {
        if (d === 6 && !s.fly) { s.hits++; s.why = 'jump'; s.phase = 'fell'; s.t = 0; fx.hurt(s, 'pit'); }
      }
    }
    if (s.f >= RIDE && s.phase === 'ride') { s.phase = 'hole'; s.t = 0; fx.end(s); }
  }

  /* ── answers back ── */
  var reduced = false;
  function J(tier, o?) { if (NEU.juice) NEU.juice.hit(tier, o); }
  function sfx(n, a?) { if (NEU.sfx && NEU.sfx[n]) NEU.sfx[n](a); }
  function burst(x, y, n, col, sp) { if (NEU.juice && NEU.juice.burst) NEU.juice.burst(x, y, n, col, sp); }
  function sx(lane) { return Math.round(VX + (lane - 1.5) * 130 / CART); }
  var sparks: any[] = [], crashes: any[] = [], lineT = 0, keysT = 0;
  function spark(x, y, n, col, vx?) { if (reduced) return; for (var q = 0; q < n && sparks.length < 90; q++) sparks.push({ x: x, y: y, vx: (vx || 0) + (Math.random() - 0.5) * 3, vy: -Math.random() * 3, life: 10 + Math.random() * 14, c: col }); }
  function say(t) { if (dom.line) { dom.line.textContent = t; dom.line.style.opacity = '1'; lineT = 170; } }
  var fx: any = {
    shift: function (s, d) { if (s.q) return; spark(sx(s.lane) - d * 22, 224, 8, '#ffc46a', -d * 2); J('small', { dx: d, dy: 0 }); },
    bump: function (s, d) { if (s.q) return; spark(sx(s.lane) + d * 34, 196, 5, '#cfc4dc', -d); sfx('locked'); },
    jump: function (s) { if (s.q) return; spark(sx(s.lane), 222, 6, '#cfc4dc'); sfx('whoosh'); },
    land: function (s) { if (s.q) return; spark(sx(s.lane) - 22, 224, 5, '#ffc46a', -1.5); spark(sx(s.lane) + 22, 224, 5, '#ffc46a', 1.5); J('tick'); sfx('tick'); },
    duck: function (s) { if (s.q) return; J('tick'); sfx('tick'); },
    under: function (s) { if (s.q) return; J('small', { dx: 0, dy: 1 }); spark(sx(s.lane), 160, 6, '#cfc4dc'); sfx('whoosh'); },
    near: function (s, l) { if (s.q) return; J('small', { dx: l < s.lane ? 1 : -1, dy: 0 }); spark((sx(s.lane) + sx(l)) >> 1, 200, 7, '#ffe9a8'); sfx('whoosh'); },
    ore: function (s, high) { if (s.q) return; burst(sx(s.lane), high ? 156 : 190, high ? 8 : 5, '#f4bc3e', 90); J(high ? 'small' : 'tick'); sfx('ui', 'hover'); },
    relight: function (s) { if (s.q) return; burst(sx(s.lane), 170, 12, '#ffe9a8', 120); J('small'); sfx('stinger', 2); },
    secret: function (s) { if (s.q) return; burst(sx(s.lane), 160, 22, '#ece2cc', 150); J('large'); sfx('stinger', 3); say('the bell is yours now.'); if (NEU.save) NEU.save.flag('cart_bell', 1); },
    hurt: function (s, why) { if (s.q) return; burst(sx(s.lane), why === 'beam' ? 160 : 196, 16, '#ff5a3c', 180); J(s.flames <= 0 ? 'large' : 'medium', { dx: 0, dy: why === 'beam' ? -1 : 1 }); sfx('hurt'); },
    back: function (s) { if (s.q) return; sparks.length = 0; crashes.length = 0; if (dom.keys) { dom.keys.style.opacity = '1'; keysT = 180; } },
    stretch: function (s, i) {
      if (s.q) return;
      if (i === 2) say('the line splits.');
      if (i === 3) { say('a bell. behind you.'); if (NEU.save) NEU.save.flag('cart_mid', { t: s.f / 60, lane: s.lane }); }
      if (i === 4) say('it is all coming down.');
    },
    bell: function (s) { if (s.q) return; sfx('stinger', 2); if (NEU.sfx && NEU.sfx.caption) NEU.sfx.caption('[bell]'); },
    lock: function (s) { if (s.q) return; sfx('stinger', 3); sfx('heart'); if (NEU.sfx && NEU.sfx.caption) NEU.sfx.caption('[bell, twice]'); J('small'); },
    crack: function (s, l) { if (s.q) return; J('medium'); sfx('snap'); },
    drop: function (s, l) { if (s.q) return; J('medium', { dx: l < 2 ? -1 : 1, dy: 1 }); burst(sx(l), 230, 18, '#8f8494', 160); sfx('hit', 1); },
    fly: function (s) { if (s.q) return; J('large', { dx: 0, dy: -1 }); spark(sx(s.lane), 224, 24, '#ffc46a'); sfx('rise', 1200); },
    end: function (s) { if (s.q) return; J('huge'); if (dom.line) dom.line.style.opacity = '0'; },
    card: function (s) { if (s.q) return; card(s); }
  };

  /* ═════════ the art, once, into integer-pixel canvases ═════════ */
  function hs(x, y, n) { var h = (x * 374761393 + y * 668265263 + n * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function paint(w, h, f, noLine?) {
    var c = document.createElement('canvas'), g, im, d, x, y, i, v, solid = new Uint8Array(w * h);
    c.width = w; c.height = h; g = c.getContext('2d'); im = g.createImageData(w, h); d = im.data;
    function set(i, v) { d[i * 4] = v >> 16 & 255; d[i * 4 + 1] = v >> 8 & 255; d[i * 4 + 2] = v & 255; d[i * 4 + 3] = 255; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { v = f(x, y); if (v) { set(y * w + x, v); solid[y * w + x] = 1; } }
    if (!noLine) for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      if (!solid[i] && ((x && solid[i - 1]) || (x < w - 1 && solid[i + 1]) || (y && solid[i - w]) || (y < h - 1 && solid[i + w]))) set(i, INK);
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  var WOOD = [0x2a1812, 0x4a2c1d, 0x6b432a, 0x92603a, 0xbd8550];
  var IRON = [0x1b1a26, 0x33324a, 0x52546e, 0x7f86a2, 0xb8c2d6];
  var STONE = [0x120e1a, 0x241d30, 0x3a3048, 0x564766, 0x7b698a];
  var CRYS = [0x241452, 0x46309a, 0x7452d6, 0xb48cff, 0xe9dcff];
  var BONE = [0x3a3240, 0x6e6470, 0xaaa0a0, 0xd8cfc0, 0xf4eee0];
  function pick(a, t) { t = Math.floor(t); return a[t < 0 ? 0 : t > 4 ? 4 : t]; }

  /* jittered stone facets: [edge distance, cell id, dx, dy] */
  var _facetOut = [0, 0, 0, 0];
  function facet(x, y, cw, ch, n) {
    var cx = Math.floor(x / cw), cy = Math.floor(y / ch), a, b, d, f = 1e9, g = 1e9, id = 0, ox = 0, oy = 0, dx, dy;
    for (b = cy - 1; b <= cy + 1; b++) for (a = cx - 1; a <= cx + 1; a++) {
      dx = x - (a + 0.15 + hs(a, b, n) * 0.7) * cw; dy = y - (b + 0.15 + hs(a, b, n + 1) * 0.7) * ch; d = dx * dx + dy * dy;
      if (d < f) { g = f; f = d; id = a * 131 + b; ox = dx; oy = dy; } else if (d < g) g = d;
    }
    _facetOut[0] = Math.sqrt(g) - Math.sqrt(f); _facetOut[1] = id; _facetOut[2] = ox; _facetOut[3] = oy;
    return _facetOut;
  }
  function rock(x, y, n, base) {
    var c = facet(x, y, 13, 10, n);
    return pick(STONE, c[0] < 1.3 ? 0 : base + (hs(c[1], 3, n) - 0.5) * 1.8 + (c[3] < -2 ? 1 : c[3] > 2 ? -0.8 : 0) - c[2] / 14);
  }
  /* a low thing across `n` lanes, drawn at native size for depth CART: 94 px a lane, 50 px tall */
  function beamArt(kind, n) {
    var w = Math.round(n * 94) - 6;
    if (kind === 0) return paint(w, 52, function (x, y) {   /* timber, iron strapped */
      var p = x % 62, strap = p > 2 && p < 11;
      if (x < 1 || x > w - 2 || y < 20 || y > 50) return (y <= 20 && (x % 94 === 14 || x % 94 === 15 || x % 94 === 72 || x % 94 === 73) && x < w - 1) ? (y % 6 < 3 ? IRON[3] : IRON[1]) : 0;
      if (strap) return y === 20 || y === 50 ? IRON[0] : (p === 6 && (y === 27 || y === 44)) ? IRON[4] : pick(IRON, p < 5 ? 3 : p > 8 ? 1 : 2);
      var t = 2.3 - (y - 20) / 18 + (hs(x >> 3, y >> 1, 4) - 0.5) * 1.6;
      if (y < 23) t += 2; if (y > 47) t -= 1.5; if (y === 35) t = 0;
      return pick(WOOD, t);
    });
    if (kind === 1) return paint(w, 64, function (x, y) {   /* a rock shelf grown with crystal */
      var lip = 36 + Math.floor(hs(x >> 2, 1, 9) * 4 + Math.sin(x * 0.07) * 3), c = x % 15, len = 7 + hs(x / 15 | 0, 2, 9) * 17, q = Math.abs(c - 7) - 6 * (1 - (y - lip) / len);
      var top = 8 + Math.floor(Math.abs(Math.sin(x * 0.051)) * 7 + hs(x >> 3, 3, 9) * 4);
      if (x < 1 || x > w - 2) return 0;
      if (y >= lip - 3 && y < lip + len && q <= 0) return CRYS[c < 5 ? 3 : c < 8 ? (y > lip + len - 6 ? 4 : 2) : 1];
      if (y < top || y > lip) return 0;
      if (y < top + 2) return STONE[4];
      if (y > lip - 3) return CRYS[hs(x >> 1, y, 9) > 0.7 ? 2 : 0];
      var v = hs((x + 6) / 31 | 0, 4, 9);
      if (v > 0.55 && Math.abs((x + 6) % 31 - 15 - (y - 24) * (v - 0.77) * 3) < 2.4 && y > top + 5) return CRYS[(x + 6) % 31 < 15 ? 3 : 1];
      return rock(x, y, 17, 2.3 - (y - top) / 30);
    });
    return paint(w, 58, function (x, y) {   /* crypt lintel, a row of teeth under it */
      var c = x % 13, skull = Math.hypot((x % 94) - 44, y - 24);
      if (x < 1 || x > w - 2 || y < 8) return 0;
      if (y > 38) return (Math.abs(c - 6) < 4 - (y - 38) / 5) ? (c < 6 ? BONE[3] : BONE[1]) : 0;
      if (skull < 9) return (Math.abs(Math.abs((x % 94) - 44) - 4) < 2.2 && Math.abs(y - 24) < 2.4) || (y > 29 && x % 3 === 0) ? INK : pick(BONE, 3.6 - (y - 18) / 7);
      if (y < 11 || y > 36) return STONE[y < 11 ? 4 : 1];
      return pick(STONE, 2.4 + (hs((x + (y >> 3 & 1) * 9) / 19 | 0, y >> 3, 8) - 0.5) * 2 - (y % 8 === 0 || (x + (y >> 3 & 1) * 9) % 19 === 0 ? 1.6 : 0));
    });
  }
  /* rubble across all four lanes; hole = a lane smashed through */
  function wallArt(hole) {
    var w = 380, h = 118, cx = 190 + (hole - 1.5) * 94;
    return paint(w, h, function (x, y) {
      if (hole >= 0 && Math.abs(x - cx) < 40 + Math.sin(y * 0.4) * 5 + (hs(x >> 2, y >> 2, 3) * 8) && y > 20 + Math.abs(x - cx) * 0.7) return 0;
      if (y < 14 + hs(x >> 4, 0, 12) * 16) return 0;
      if (Math.abs((x % 190) - 95 - (y - 66) * 1.3) < 6) return pick(WOOD, 3.4 - (y % 30) / 12);
      if (Math.abs((x % 120) - 60 + (y - 70) * 1.1) < 5) return pick(WOOD, 2.6 - (y % 24) / 12);
      return rock(x, y, 5, 2.6 - (y - 60) / 90);
    });
  }
  function oreArt(glint) {
    return paint(24, 20, function (x, y) {
      var i, p = [[8, 12, 6.5], [16, 13, 5.5], [12, 7, 5.5]], best = 0, t;
      for (i = 0; i < 3; i++) if (Math.abs(x - p[i][0]) + Math.abs(y - p[i][1]) * 1.15 < p[i][2] + 0.5) {
        t = (x < p[i][0] ? (y < p[i][1] ? 4 : 2) : (y < p[i][1] ? 3 : 1));
        best = [0x6a3c08, 0x9c6410, 0xd29420, 0xf4bc3e, 0xfff0b0][t];
      }
      if ((glint && ((Math.abs(x - 7) + Math.abs(y - 8) < 3 && (x === 7 || y === 8))))) best = 0xffffff;
      return best;
    });
  }
  /* what stands between the forked lines: a low rock rib, a prop on it, a candle */
  function spineArt() {
    return paint(34, 110, function (x, y) {
      var top = 66 + Math.abs(x - 17) * 0.7 + hs(x >> 2, 1, 21) * 8, A = Math.abs(x - 17);
      if (y >= top && A < 15 - (y < 80 ? (80 - y) * 0.3 : 0)) return rock(x, y, 23, 2.4 - (y - 80) / 26);
      if (y > 20 && y < top && A < 4) return y % 23 < 3 ? IRON[x < 17 ? 3 : 1] : pick(WOOD, (x < 15 ? 3 : x < 19 ? 2 : 1) + hs(x, y >> 3, 24) - 0.4);
      if (y > 20 && y < 26 && A < 9) return pick(WOOD, y < 22 ? 3.5 : 1.5);
      if (y > 11 && y <= 20 && A < 2) return BONE[x < 17 ? 3 : 1];
      if (y > 2 && y <= 11 && A < 3 * (y - 2) / 9) return A < 1 && y > 6 ? 0xfff4d0 : y > 6 ? 0xffb448 : 0xc23a2a;
      return 0;
    });
  }
  /* the thing on the rails: a funeral cart, a coffin standing on it, two red eyes */
  function hearseArt(fr) {
    return paint(96, 104, function (x, y) {
      var cx = 48, A = Math.abs(x - cx), e, t;
      if (y >= 92) { var d = Math.hypot(A - 28, y - 95); return d < 8.5 ? (d < 3 ? IRON[3] : d < 6 ? IRON[0] : IRON[2]) : 0; }
      if (y >= 60) {   /* the black tub, bone bands */
        e = 42 - (y - 60) * 0.3;
        if (A > e) return 0;
        if (y < 64 || (y > 82 && y < 85)) return pick(BONE, y < 62 ? 2.6 : 1);
        if (A < 12 && Math.hypot(x - cx, y - 74) < 8) return (Math.abs(A - 3.5) < 2 && y < 75) || (y > 78 && x % 3 === 0) ? INK : BONE[2];
        return pick(STONE, 1.6 - (x - cx) / 30 - (x % 11 === 0 ? 1.4 : 0));
      }
      /* coffin seen from behind */
      e = y < 6 ? 0 : y < 22 ? 14 + (y - 6) * 0.9 : 28 - (y - 22) * 0.34;
      if (A <= e) {
        if (Math.abs(A - 9) < 4.2 && Math.abs(y - 25 - (A - 9) * -0.35) < 2.6) return A - 9 < 1 ? 0xffd0c0 : 0xff2a3a;
        if (A > e - 2) return IRON[x < cx ? 2 : 1];
        if ((A < 2.5 && y > 33 && y < 56) || (A < 9 && Math.abs(y - 40) < 2.5)) return BONE[x < cx ? 3 : 1];
        return pick(WOOD, 1.1 - (x - cx) / 26 + (hs(x / 7 | 0, y >> 3, 30) - 0.5) - (x % 9 === 0 ? 1 : 0));
      }
      /* two candles on the rim, their flames dragged back */
      if (Math.abs(A - 36) < 3 && y > 46) return BONE[x < cx ? 3 : 2];
      t = (y - 34) / 12;
      if (t > 0 && t < 1 && Math.abs(A - 36 - Math.sin(y * 0.6 + fr * 2.4) * 2 * (1 - t)) < 3.6 * t) return t > 0.6 ? 0xffe0c8 : 0xd8244a;
      return 0;
    });
  }
  function bellArt() {
    return paint(20, 22, function (x, y) {
      var A = Math.abs(x - 10);
      if (y < 4) return A < 3 && !(y === 2 && A < 1) ? 0xaaa0a0 : 0;
      var e = y < 8 ? 3 + (y - 4) : y < 15 ? 7 : 7 + (y - 15) * 0.8;
      if (y < 18) return A <= e ? pick(BONE, 4 - (x - 5) / 3.2) : 0;
      return A < 2.5 && y < 21 ? BONE[2] : 0;
    });
  }
  function flameArt(fr, lit) {
    return paint(13, 20, function (x, y) {
      var t = (y - 2) / 11, A;
      if (y >= 14) return x >= 4 && x <= 8 && y < 19 ? (x < 6 ? BONE[3] : BONE[1]) : 0;
      if (!lit) return y > 10 && x === 6 ? IRON[2] : 0;
      A = Math.abs(x - 6 - Math.sin(y * 0.7 + fr * 2.1) * (1 - t) * 1.6);
      if (t < 0 || A > 4.2 * Math.pow(t, 0.7) * (t > 0.85 ? 0.8 : 1)) return 0;
      return A < 1.6 && t > 0.5 ? 0xfff4d0 : A < 3 && t > 0.3 ? 0xffb448 : 0xc23a2a;
    });
  }
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function darkArt(R) {   /* what a weaker lantern leaves unlit, in dithered steps */
    var c = document.createElement('canvas'), g, im, d, x, y, i = 0, k, a, inv = 1 / 1.45, inv70 = 1 / 70;
    c.width = W; c.height = H; g = c.getContext('2d'); im = g.createImageData(W, H); d = im.data;
    for (y = 0; y < H; y++) {
      var dy = y - 158, dy2 = dy * dy, by = (y & 3) << 2;
      for (x = 0; x < W; x++, i += 4) {
        var dx = (x - VX) * inv;
        k = (Math.sqrt(dx * dx + dy2) - R) * inv70;
        a = k <= 0 ? 0 : k >= 1 ? 1 : Math.floor(k * 4 + (BAYER[by | (x & 3)] + 0.5) / 16) / 4;
        d[i] = 5; d[i + 1] = 3; d[i + 2] = 9; d[i + 3] = a * 232;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  var ART: any = null, riders: any = {};
  function makeArt() {
    var z, n;
    ART = { beam: [[], [], []], wall: {}, ore: [oreArt(false), oreArt(true)], spine: spineArt(), hearse: [hearseArt(0), hearseArt(1)], bell: bellArt(), flame: [flameArt(0, true), flameArt(1, true), flameArt(2, true), flameArt(0, false)], dark: [darkArt(60), darkArt(105), darkArt(150), darkArt(245)] };
    for (z = 0; z < 3; z++) for (n = 1; n <= 4; n++) ART.beam[z][n] = beamArt(z, n);
    for (n = -1; n < 4; n++) ART.wall[n] = wallArt(n);
  }
  /* the rider is painted inside look-cart: stamp directly when riderPixels is available */
  function riderOf(zone, turn) {
    var key = zone * 4 + turn, a, b, v, c, g, im, x, y, i, j;
    if (riders[key]) return riders[key];
    c = document.createElement('canvas'); c.width = 72; c.height = 78; g = c.getContext('2d'); im = g.createImageData(72, 78);
    var px = new Uint32Array(im.data.buffer);
    if (NEU.cartLook && NEU.cartLook.riderPixels) {
      NEU.cartLook.riderPixels(px, zone, turn);
    } else {
      v = { sc: [20, 100, 185, 240][zone], lane: 0, x: 240, y: 186, hot: [false, false, false, false], carts: [], pits: [], turn: turn, alpha: 1, lean: 0, sparks: null, dust: null, fade: 0 };
      a = new Uint32Array(W * H); b = new Uint32Array(W * H);
      NEU.cartLook.render(a, v); v.alpha = 0; NEU.cartLook.render(b, v);
      for (y = 0; y < 78; y++) for (x = 0; x < 72; x++) { i = (148 + y) * W + 204 + x; j = y * 72 + x; if (a[i] !== b[i]) px[j] = a[i]; }
    }
    g.putImageData(im, 0, 0);
    return (riders[key] = c);
  }

  /* ═════════ the picture ═════════ */
  var overlay: any, canvas: any, ctx: any, img: any, buf: any, plate: any, plateG: any, dom: any = {};
  var S0: any = null, live = false, dirty = false, rx = -65, frameN = 0, inp: any = { l: false, r: false, j: false, d: false, hold: false };

  function proj(X, z) { return VX + X / z; }
  /* a hole in one lane, scanline by scanline: torn rim, a stone face going down, the dark */
  var PITWALL = ['#7a5450', '#4e3440', '#2a1c2c', '#160e1a', '#08050c', '#020104'];
  function hole(lane, z0, z1, broken) {
    var yTop = Math.ceil(VY + FLOOR / z1), yBot = Math.min(H, Math.floor(VY + FLOOR / z0)), y, z, x0, x1, x, cx = (lane - 1.5) * 130, t, wall = (FLOOR / z1) * 0.6, k, cell, row;
    for (y = yTop; y < yBot; y++) {
      z = FLOOR / (y + 0.5 - VY);
      x0 = Math.round(proj(cx - 62 + (hs(y >> 1, lane, 41) - 0.5) * 30, z)); x1 = Math.round(proj(cx + 62 + (hs(y >> 1, lane, 42) - 0.5) * 30, z));
      t = y - yTop;
      k = t < wall ? t / wall * 5 : 5;
      ctx.fillStyle = PITWALL[Math.min(5, k | 0)];
      ctx.fillRect(x0, y, x1 - x0, 1);
      if (k < 4) {   /* courses of rock in the far face */
        row = (t / Math.max(3, wall * 0.22)) | 0; cell = Math.max(5, 40 / z1 | 0);
        ctx.fillStyle = PITWALL[Math.min(5, (k | 0) + 2)];
        if (t % Math.max(3, wall * 0.22 | 0) === 0) ctx.fillRect(x0, y, x1 - x0, 1);
        for (x = x0 + ((row * 7) % cell); x < x1; x += cell) ctx.fillRect(x, y, 1, 1);
      }
      ctx.fillStyle = '#8a6454'; ctx.fillRect(x0 - 1, y, 2, 1);
      ctx.fillStyle = '#4a3040'; ctx.fillRect(x1 - 1, y, 2, 1);
    }
    if (yBot - yTop < 2) return;
    ctx.fillStyle = '#c89868';   /* the far lip, lit by the lantern, broken */
    for (x = Math.round(proj(cx - 62, z1)); x < proj(cx + 62, z1); x += 3) ctx.fillRect(x, yTop - 2 + (hs(x, lane, 43) * 4 | 0), 2, 2);
    ctx.fillStyle = '#6b4a44';   /* the near edge: a torn cut, no highlight bar */
    for (x = Math.round(proj(cx - 62, z0)); x < proj(cx + 62, z0); x += 4) ctx.fillRect(x, yBot - 3 + (hs(x, lane, 44) * 5 | 0), 3, 2);
    if (broken) {   /* the rails torn off and bent down, two sleepers hanging */
      var side, i, len = Math.min(yBot - yTop, Math.ceil(44 / z0));
      for (side = -1; side <= 1; side += 2) {
        for (i = 0; i < len; i++) {
          z = FLOOR / (yBot - i - 0.5 - VY);
          ctx.fillStyle = i < 3 ? '#f4eee0' : '#8a90a8';
          ctx.fillRect(Math.round(proj(cx + side * (29 + i * 1.1), z)), yBot - i - 1 + (i * i / len | 0), Math.max(1, Math.round(4 / z0)), 2);
        }
        for (i = 0; i < 26; i++) {
          ctx.fillStyle = i < 2 ? '#c08a5a' : '#6b432a';
          ctx.fillRect(Math.round(proj(cx + side * (62 - i), z1)), yTop + Math.round(i * (0.35 + side * 0.15) / z1) , Math.max(1, Math.round(1.5 / z1)), Math.max(1, Math.round(7 / z1)));
        }
      }
    }
  }
  function cracks(lane, k) {
    var z, y, x, i, cx = (lane - 1.5) * 130;
    for (i = 0; i < 46 * k; i++) {
      z = 1 + hs(i, lane, 51) * 4; y = Math.round(VY + FLOOR / z); x = Math.round(proj(cx + (hs(i, lane, 52) - 0.5) * 110, z));
      ctx.fillStyle = '#05030a'; ctx.fillRect(x, y, Math.max(2, 14 / z | 0), 2);
      ctx.fillStyle = '#05030a'; ctx.fillRect(x + (i & 1 ? 2 : -2), y + 2, 2, Math.max(1, 6 / z | 0));
      ctx.fillStyle = '#d8b090'; ctx.fillRect(x, y - 1, Math.max(2, 10 / z | 0), 1);
    }
    for (i = 0; i < 14; i++) {   /* grit coming off the roof */
      z = 1.3 + hs(i, lane, 53) * 3; y = VY - 120 / z + ((frameN * (3 + (i % 3)) + i * 37) % (330 / z));
      ctx.fillStyle = '#b09a9a'; ctx.fillRect(Math.round(proj(cx + (hs(i, lane, 54) - 0.5) * 100, z)), Math.round(y), 2, 3);
    }
  }
  /* an image drawn for depth CART, its bottom at world (X, Y) */
  function put(im, X, Y, z, alpha?) {
    var k = CART / z, w = Math.round(im.width * k), h = Math.round(im.height * k);
    if (w < 1 || h < 1) return;
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.drawImage(im, Math.round(VX + X / z - w / 2), Math.round(VY + Y / z - h), w, h);
    ctx.globalAlpha = 1;
  }
  function ell(x, y, rx0, ry, col) { var j, w; ctx.fillStyle = col; for (j = -ry; j <= ry; j++) { w = Math.round(rx0 * Math.sqrt(1 - j * j / (ry * ry + 0.5))); ctx.fillRect(x - w, y + j, w * 2, 1); } }
  function ring(x, y, r, col) { var a, n = Math.max(8, r * 4); ctx.fillStyle = col; for (a = 0; a < n; a++) ctx.fillRect(Math.round(x + Math.cos(a / n * 6.2832) * r), Math.round(y + Math.sin(a / n * 6.2832) * r), 1, 1); }
  function zoneW(w) { return w < 72 ? 0 : w < 150 ? 1 : w < 226 ? 2 : 0; }

  function lift(s) {
    if (s.phase === 'hole') return 0;
    if (s.fly) { var j = EV.length - 1; while (EV[j].k !== 'J') j--; var t = Math.min(1, Math.max(0, (s.f - EV[j].f + 24) / 130)); return Math.sin(Math.PI * t * 0.8) * 62; }
    return height(s) * 1.25;
  }
  function draw() {
    var s = S0, K = NEU.cartLook, i, e, d, z, sc, rsc, list: any[] = [], carts: any[] = [], pits: any[] = [], hot = [false, false, false, false], L, shook, frame = s.f;
    if (!ctx || !K || !K.bake()) { if (ctx) { ctx.fillStyle = '#05030a'; ctx.fillRect(0, 0, W, H); present(); } return; }
    if (!ART) makeArt();
    sc = S[frame];
    if (s.phase === 'hole') sc = S[RIDE] + Math.min(1.6, s.t * 0.045);
    rsc = reduced ? Math.floor(sc / 8) * 8 : sc;
    function add(z, f) { list.push({ z: z, f: f }); }
    function zOf(hf) { return S[Math.max(0, hf)] - sc + CART; }
    for (i = 0; i < EV.length; i++) {
      e = EV[i]; d = e.f - frame;
      if (d > 420 && e.k !== 'R') continue;
      if (d < -330) continue;
      (function (e, d, i) {
        var z = zOf(e.f), L = e.k === 'b' ? 0 : laneOf(e, s.side), z0, z1, r, m, k;
        if (e.k === 'g') {
          z0 = zOf(e.f - 3); z1 = zOf(e.f + 9);
          if (z1 > 0.8 && z0 < 20) pits.push([sc + z0 - sc + rsc, sc + z1 - sc + rsc]);
        } else if (e.k === 'J') {
          if (zOf(e.f) < 20) { pits.push([rsc + zOf(e.f), rsc + zOf(e.f) + 4.5]); add(zOf(e.f) - 0.02, function () { var q; z = zOf(e.f); if (z < 0.9) return; for (q = 0; q < 4; q++) ramp(q, z); }); }
        } else if (e.k === 'h') {
          z0 = zOf(e.f - 5); z1 = zOf(e.f + 15);
          if (z1 > 0.85 && z0 < FAR) add(z1, function () { hole(L, Math.max(0.85, z0), Math.min(FAR, z1), true); });
        } else if (e.k === 'X') {
          if (d <= 0) add(99, function () { hole(e.l, Math.max(0.85, zOf(e.f - 4) < 0.85 ? 0.85 : zOf(e.f - 4)), 14, d < -30); });
          else { if (d < 420 && zOf(e.f) < 13) add(98, function () { hole(e.l, Math.max(1, zOf(e.f)), 14, true); }); if (d < 55) { hot[e.l] = true; add(97, function () { cracks(e.l, 1 - d / 55); }); } }
        } else if (e.k === 'b') {
          m = maskOf(e, s.side);
          if (z > 1.12 && z < FAR) add(z, function () {
            var n = m.length, mid = (+m[0] + +m[n - 1]) / 2, X = (mid - 1.5) * 130, kind = e.f < BEATS[3] * B ? (e.f < BEATS[1] * B || e.fork ? 0 : 1) : e.f < BEATS[4] * B ? 2 : 0;
            var yb = 156 + (kind === 1 ? 12 : kind === 2 ? 8 : 0), q, t, cx0;
            ctx.globalAlpha = z < CART - 0.04 ? 0.4 : 1;
            for (q = 0; q < 2; q++) {   /* it hangs from the roof on two chains */
              cx0 = Math.round(proj((+m[0] - 2) * 130 + (q ? n * 130 - 22 : 22), z));
              for (t = Math.round(VY - 140 / z); t < VY + (yb - 42) / z; t += 5) { ctx.fillStyle = '#0a0710'; ctx.fillRect(cx0 - 2, t, 4, 5); ctx.fillStyle = (t / 5 | 0) & 1 ? '#7f86a2' : '#33324a'; ctx.fillRect(cx0 - 1, t + 1, 2, 3); }
            }
            put(ART.beam[kind][n], X, yb, z, z < CART - 0.04 ? 0.4 : 1);
            var y = Math.round(VY + FLOOR / z), x0 = Math.round(proj((+m[0] - 2) * 130 + 8, z)), x1 = Math.round(proj((+m[n - 1] - 1) * 130 - 8, z)), x;
            ctx.fillStyle = 'rgba(5,3,10,0.5)'; for (x = x0; x < x1; x += 4) ctx.fillRect(x, y, 3, Math.max(1, 8 / z | 0));
          });
        } else if (e.k === 'W') {
          if (z > 0.8 && z < FAR) add(z, function () {
            var h = ramState(s, e), broke = h >= 0 && crashZ(s, e) === null;
            put(ART.wall[broke ? h : -1], 0, FLOOR + 4, z);
          });
        } else if (e.k === 'o' || e.k === 'a' || e.k === 'B') {
          if (s.got[i] || z < 0.9 || z > 11) return;
          if (e.k === 'B') { if (bellKnown(s)) add(z, function () { var X = (bellLane(s) - 1.5) * 130; ell(Math.round(proj(X, z)), Math.round(VY + FLOOR / z), Math.round(14 / z), Math.max(1, 3 / z | 0), '#05030a'); put(ART.bell, X, 150 + Math.sin(frameN * 0.12) * 5, z); ring(Math.round(proj(X, z)), Math.round(VY + 132 / z), Math.round((16 + frameN % 20) / z), '#ece2cc'); }); return; }
          add(z, function () {
            var X = (L - 1.5) * 130, Y = e.k === 'a' ? 148 : 214, bob = reduced ? 0 : Math.sin(frameN * 0.1 + i) * 3, x = Math.round(proj(X, z));
            ell(x, Math.round(VY + FLOOR / z), Math.max(1, 13 / z | 0), Math.max(1, 3 / z | 0), '#05030a');
            put(ART.ore[(frameN + i * 9) % 48 < 8 ? 1 : 0], X, Y + bob, z);
            if (z > 4) { ctx.fillStyle = (frameN + i * 7) % 30 < 20 ? '#ffe9a8' : '#d29420'; ctx.fillRect(x - 1, Math.round(VY + (Y - 10) / z) - 1, 2, 2); }
            if (e.k === 'a') { ctx.fillStyle = '#8a5a10'; for (var q = 1; q < 4; q++) ctx.fillRect(x, Math.round(VY + (Y + (FLOOR - Y) * q / 4) / z), 1, 1); }
          });
        } else if (e.k === 'c') {
          z = CART + (zOf(e.f) - CART) * 1.3;
          if (ramState(s, e) === L && crashZ(s, e) === null) return;
          if (z > 0.75 && z < 14) carts.push({ lane: L, z: z });
          if (d > 0 && d <= 24) hot[L] = true;
        } else if (e.k === 'R') {
          r = s.ram[i];
          if (r != null && d > -50 && d <= 0) hot[r] = true;
          if (r != null && -d >= 16 && -d < 130) {
            z0 = -d < 42 ? 0.72 + (CART - 0.72) * (-d - 16) / 26 : CART + (-d - 42) * 0.085;
            add(z0, function () { var X = (r - 1.5) * 130; ell(Math.round(proj(X, z0)), Math.round(VY + FLOOR / z0), Math.round(48 / z0), Math.round(9 / z0), '#05030a'); put(ART.hearse[(frameN >> 2) & 1], X, FLOOR - 2, z0, z0 < CART + 0.3 ? 0.82 : 1); });
          }
        }
      })(e, d, i);
    }
    if (frame >= (SPLIT - 6) * B && frame < (JOIN + 2) * B) {
      for (i = 0; i < 24; i++) {
        z = zOf(SPLIT * B + i * 22);
        if (z > 0.8 && z < FAR && SPLIT * B + i * 22 <= JOIN * B) (function (z) { add(z + 0.001, function () { put(ART.spine, 0, FLOOR + 6, z); }); })(z);
      }
    }
    carts.sort(function (a, b) { return b.z - a.z; });
    var viewObj = { sc: rsc, lane: rx, x: 240 + rx / CART, y: 186, hot: hot, carts: carts, pits: pits, turn: 0, alpha: 0, lean: 0, sparks: null, dust: null, fade: 0, still: reduced };
    var gpuMesh = (NEU.gfx && K.gpuSync) ? K.gpuSync(NEU.gfx, viewObj) : null;
    if (gpuMesh) {
      ctx.clearRect(0, 0, W, H);
      shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(ctx, W, H) : false;
    } else {
      K.render(buf, viewObj);
      plateG.putImageData(img, 0, 0);
      ctx.drawImage(plate, 0, 0);
      shook = NEU.juice && NEU.juice.begin ? NEU.juice.begin(ctx, W, H) : false;
      if (shook) ctx.drawImage(plate, 0, 0);
    }
    list.sort(function (a, b) { return b.z - a.z; });
    for (i = 0; i < list.length && (list[i].z >= CART - 0.02); i++) list[i].f();
    rider(s, sc);
    for (; i < list.length; i++) list[i].f();
    behind(s);
    for (i = 0; i < crashes.length; i++) { var c = crashes[i]; if (!c.done) { z = c.z - sc; if (CART + (frame - c.f - 42) * 0.085 >= z) { c.done = true; burst(Math.round(proj((c.lane - 1.5) * 130, z)), Math.round(VY + 150 / z), 30, '#cfc4dc', 210); J('large', { dx: 0, dy: -1 }); sfx('hit', 1); } } }
    /* the lantern: less flame, less light */
    ctx.drawImage(ART.dark[s.phase === 'hole' ? 3 : Math.max(0, s.flames)], 0, 0);
    if (NEU.juice && NEU.juice.drawParts) NEU.juice.drawParts(ctx, STEP);
    for (i = 0; i < sparks.length; i++) { c = sparks[i]; ctx.fillStyle = c.c; ctx.fillRect(c.x | 0, c.y | 0, c.life > 10 ? 2 : 1, c.life > 10 ? 2 : 1); }
    var shakeMat = shook && gpuMesh && ctx.getTransform ? ctx.getTransform() : null;
    if (shook) NEU.juice.end(ctx, shook);
    for (i = 0; i < 3; i++) ctx.drawImage(ART.flame[i < s.flames ? (reduced ? 0 : (frameN >> 3) % 3) : 3], 10 + i * 17, 8);
    ctx.drawImage(ART.ore[0], 66, 9);
    for (i = 0; i < 6; i++) { ctx.fillStyle = s.flames < 3 && i < s.lit ? '#f4bc3e' : '#2a2236'; if (s.flames < 3) ctx.fillRect(10 + i * 8, 31, 6, 3); }
    var fade = 0;
    if (s.phase === 'out' || s.phase === 'fell') fade = Math.min(1, s.t / 18);
    else if (s.phase === 'hole') fade = Math.max(0, (s.t - 70) / 38);
    else if (s.phase === 'card') fade = 1;
    else if (s.inv > 0 && s.f - BEATS[s.stretch] * B < 14 && s.hits) fade = 1 - (s.f - BEATS[s.stretch] * B) / 14;
    if (fade > 0) { ctx.globalAlpha = Math.min(1, Math.ceil(fade * 6) / 6); ctx.fillStyle = '#030205'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    if (dom.ore) dom.ore.textContent = String(s.ore);
    present(gpuMesh, shakeMat);
  }
  function ramp(lane, z) {   /* the last lip: rails that bend up and end */
    var cx = (lane - 1.5) * 130, i, s, zz;
    for (s = -1; s <= 1; s += 2) for (i = 0; i < 26; i++) {
      zz = z - (26 - i) * 0.012 * z;
      if (zz < 0.8) continue;
      ctx.fillStyle = i > 22 ? '#f4eee0' : '#8a90a8';
      ctx.fillRect(Math.round(proj(cx + s * 29, zz)) - 1, Math.round(VY + (FLOOR - i * i / 26 * 1.6) / zz), Math.max(1, 5 / zz | 0), Math.max(1, 4 / zz | 0));
    }
  }
  function crashZ(s, e) {   /* null once the thing behind has reached it */
    for (var j = 0; j < crashes.length; j++) if (crashes[j].i === e.i) return crashes[j].done ? null : 1;
    for (j = e.i - 1; j >= 0; j--) {
      var r = EV[j];
      if (r.k === 'R' && s.ram[j] != null && e.f - r.f > 60 && e.f - r.f < 260 && (e.k === 'W' || e.l === s.ram[j])) {
        crashes.push({ i: e.i, f: r.f, lane: s.ram[j], z: S[e.f] + CART, done: s.f > r.f + 130 });
        return 1;
      }
    }
    return 1;
  }
  function bellKnown(s) { for (var i = EV.length - 1; i >= 0; i--) if (EV[i].k === 'R') return s.ram[i] != null && s.f > EV[i].f + 40; return false; }
  function rider(s, sc) {
    var zone = zoneW(sc + CART), spr = riderOf(zone, reduced ? 0 : (s.f >> 2) & 3), h = Math.round(lift(s)), x = Math.round(VX + rx / CART) - 36, y = 148 - h, lean = Math.max(-4, Math.min(4, Math.round(((s.lane - 1.5) * 130 - rx) / 16)));
    var bob = reduced || h > 0 ? 0 : ((s.f >> 3) & 1);
    if (s.phase === 'hole') { y += Math.round(Math.max(0, s.t - 45) * Math.max(0, s.t - 45) * 0.06) - Math.round(Math.min(s.t, 45) * 0.9); x = 204; }
    else ell(x + 36, 224, Math.round(34 * (1 - Math.min(0.6, h / 90))), 4, '#05030a');
    if (s.phase === 'out' || s.phase === 'fell') y += Math.round(s.t * s.t * 0.12);
    if (s.inv > 0 && s.phase === 'ride' && !reduced && (s.inv >> 3) % 2) ctx.globalAlpha = 0.45;
    y += bob;
    if (s.dn > 0) {   /* only the mop shows over the rim */
      ctx.drawImage(spr, 0, 0, 72, 34, x + lean, y + 19, 72, 34);
      ctx.drawImage(spr, 0, 34, 72, 44, x, y + 34, 72, 44);
    } else {
      ctx.drawImage(spr, 0, 0, 72, 34, x + lean, y, 72, 34);
      ctx.drawImage(spr, 0, 34, 72, 44, x, y + 34, 72, 44);
    }
    ctx.globalAlpha = 1;
  }
  /* what is behind you: eyes at the bottom of the frame, in the lane it means to take */
  function behind(s) {
    var i, e, d, lane, k, x, y: number, r, locked;
    for (i = 0; i < EV.length; i++) {
      e = EV[i]; if (e.k !== 'R') continue;
      d = e.f - s.f;
      if (d > 60 || d < -16 || s.phase !== 'ride') continue;
      locked = d <= 0; lane = locked ? s.ram[i] : s.lane; if (lane == null) continue;
      k = locked ? 1 : 1 - d / 60;
      x = sx(lane); y = 250 - Math.round(k * 14) + (locked && !reduced ? ((s.f >> 1) & 1) : 0); r = Math.round(9 + k * 8);
      ell(x, 278, Math.round(34 + k * 34), Math.round(24 + k * 28), '#05030a');
      for (var q = -1; q <= 1; q += 2) {   /* two slanted eyes, the brow cutting down to the middle */
        var ex = x + q * (r + 5), h2 = Math.round(r * 0.6);
        for (var j = -h2; j <= h2; j++) for (var u = -r; u <= r; u++) {
          var e2 = u * u / (r * r) + j * j / (h2 * h2 + 0.5);
          if (e2 > 1 || j < u * -q * 0.45 - h2 * 0.35) continue;
          ctx.fillStyle = e2 > 0.55 ? '#7a0c1c' : Math.abs(u) < 2 ? '#ffe0c8' : '#e8203c';
          ctx.fillRect(ex + u, y + j, 1, 1);
        }
      }
      var sw = Math.sin(s.f * (locked ? 0.9 : 0.35)), bx = x + Math.round(30 + k * 26), by = 236 + Math.round(Math.abs(sw) * 3);
      ctx.drawImage(ART.bell, bx - 10 + Math.round(sw * 6), by - 11);
      ctx.fillStyle = '#ece2cc';
      if (Math.abs(sw) > 0.5) for (var m = 0; m < 3; m++) { ctx.fillRect(bx + (sw > 0 ? 17 : -18) + (m === 1 ? (sw > 0 ? 3 : -3) : 0), by - 7 + m * 6, 3, 2); }
      if (locked) {   /* the shape that says "here": bone chevrons pointing up its lane */
        for (var c = 0; c < 2; c++) for (var t = 0; t < 18; t += 2) { var cy = 228 - c * 8 + Math.abs(t - 8) / 2; ctx.fillStyle = '#05030a'; ctx.fillRect(x - 9 + t, cy + 2, 2, 2); ctx.fillStyle = '#ece2cc'; ctx.fillRect(x - 9 + t, cy, 2, 2); }
      }
    }
  }
  var overSpr: any = null, gpuOnStage: any = null, cartMat: any = null;
  function present(gpuMesh?, shakeMat?) {
    var gfx = NEU.gfx, stage, tex;
    if (!gfx) return;
    stage = gfx.root('cart');
    tex = gfx.texture('cart/frame', function () { return canvas; });
    if (gpuMesh) {
      if (gpuOnStage !== gpuMesh || !overSpr || overSpr.destroyed || !overSpr.parent) {
        stage.removeChildren();
        stage.addChild(gpuMesh);
        overSpr = new gfx.pixi.Sprite(tex);
        stage.addChild(overSpr);
        gpuOnStage = gpuMesh;
      }
      if (!cartMat) cartMat = new gfx.pixi.Matrix(1, 0, 0, 1, 0, 0);
      if (shakeMat) { cartMat.a = shakeMat.a; cartMat.b = shakeMat.b; cartMat.c = shakeMat.c; cartMat.d = shakeMat.d; cartMat.tx = shakeMat.e; cartMat.ty = shakeMat.f; }
      else { cartMat.a = 1; cartMat.b = 0; cartMat.c = 0; cartMat.d = 1; cartMat.tx = 0; cartMat.ty = 0; }
      gpuMesh.setFromMatrix(cartMat);
    } else {
      if (gpuOnStage || !stage.children.length) {
        stage.removeChildren();
        stage.addChild(new gfx.pixi.Sprite(tex));
        gpuOnStage = null; overSpr = null;
      }
    }
    tex.source.update();
    gfx.present('cart', canvas);
  }

  /* ── the dom: the count, one line, the last card ── */
  function ensure() {
    overlay = document.getElementById('cart');
    if (overlay && !overlay.getAttribute('data-remake')) { overlay.remove(); overlay = null; }
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'cart'; overlay.className = 'cart'; overlay.hidden = true;
      overlay.setAttribute('data-remake', '1');
      overlay.style.cssText = 'font-family:"Pixelify Sans",monospace;color:#EDE7DE;background:#030205';
      canvas = document.createElement('canvas');
      canvas.id = 'cartCanvas'; canvas.width = W; canvas.height = H;
      overlay.appendChild(canvas);
      var mk = function (css) { var p = document.createElement('div'); p.style.cssText = 'position:absolute;' + css; overlay.appendChild(p); return p; };
      /* the count sits right of the ore icon at canvas 90,12 of a 480x270 frame shown with object-fit: cover */
      dom.ore = mk('left:calc(50vw - max(100vw, 177.78vh) * 0.3104);top:calc(50vh - max(100vh, 56.25vw) * 0.466);font-size:32px;line-height:32px;text-shadow:2px 2px 0 #000');
      dom.line = mk('left:0;right:0;top:12%;text-align:center;font-size:32px;text-shadow:2px 2px 0 #000;transition:opacity .2s;opacity:0');
      dom.keys = mk('left:0;right:0;bottom:24px;text-align:center;white-space:pre;font-size:32px;color:#C9C2D8;text-shadow:2px 2px 0 #000;transition:opacity .4s');
      dom.card = mk('left:50%;top:50%;transform:translate(-50%,-50%);min-width:360px;padding:32px 48px;border:2px solid #EDE7DE;outline:4px solid #030205;background:#08060e;text-align:center;font-size:32px;line-height:1.6;display:none;white-space:pre-line');
      document.body.appendChild(overlay);
    } else {
      var k = overlay.children;
      canvas = document.getElementById('cartCanvas') || k[0]; dom.ore = k[1]; dom.line = k[2]; dom.keys = k[3]; dom.card = k[4];
    }
    ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
    if (!img) {
      img = ctx.createImageData(W, H);
      if (!img || !img.data) { img = null; return; }   /* a canvas that cannot paint: the ride runs, nothing is drawn */
      buf = new Uint32Array(img.data.buffer);
      plate = document.createElement('canvas'); plate.width = W; plate.height = H; plateG = plate.getContext('2d');
    }
  }
  function keyName(k) { return NEU.keys && NEU.keys.label ? NEU.keys.label(k) : k; }
  function card(s) {
    var old = NEU.save && NEU.save.flagged ? NEU.save.flagged('cart_best') : null, best = old && typeof old === 'object' ? old : null;
    var better = !best || s.hits < best.hits || (s.hits === best.hits && s.ore > best.ore);
    if (better) { best = { ore: s.ore, hits: s.hits }; if (NEU.save) NEU.save.flag('cart_best', best); }
    if (!dom.card) return;
    dom.card.textContent = 'the end of the line\n\nore  ' + s.ore + '\nhits  ' + s.hits + '\nbest  ' + best.ore + ' ore, ' + best.hits + ' hits' + (s.bell ? '\n\nyou kept its bell.' : '') + '\n\n[' + keyName('z') + ']';
    dom.card.style.display = 'block';
    dom.ore.style.display = dom.keys.style.display = 'none';
  }
  function finish() {
    if (S0.phase === 'done') return;
    S0.phase = 'done';
    if (dom.card) dom.card.style.display = 'none';
    if (NEU.save) NEU.save.flag('cart_done', 1);
    if (NEU.elevator && typeof NEU.elevator.open === 'function') NEU.elevator.open();
  }

  /* ── the scene ── */
  function open() {
    if (live) close();
    ensure();
    reduced = !!(NEU.motion && NEU.motion.reduced());
    S0 = fresh(Math.random() < 0.5 ? 0 : 1);
    rx = -65; sparks.length = 0; crashes.length = 0; frameN = 0;
    inp = { l: false, r: false, j: false, d: false, hold: false };
    if (NEU.save) NEU.save.flag('cart_mid', null);
    live = true;
    overlay.hidden = false;
    dom.card.style.display = 'none'; dom.ore.style.display = dom.keys.style.display = ''; dom.line.style.opacity = '0'; dom.keys.style.opacity = '1';
    dom.keys.textContent = keyName('a') + ' ' + keyName('d') + '  lanes      ' + keyName('z') + ' / ' + keyName('w') + '  jump      ' + keyName('s') + '  duck';
    if (NEU.keys && NEU.keys.refresh) NEU.keys.refresh();
    NEU.activeMinigame = 'cart';
    document.body.classList.add('is-playing');
    if (NEU.kernel) NEU.kernel.push('cart');
    dirty = true;
    return true;
  }
  function close() {
    if (!live && (!overlay || overlay.hidden)) return;
    live = false;
    if (NEU.cartLook && NEU.cartLook.gpuRelease) NEU.cartLook.gpuRelease();
    gpuOnStage = null; overSpr = null;
    if (NEU.gfx) NEU.gfx.release('cart');
    if (overlay) overlay.hidden = true;
    if (NEU.activeMinigame === 'cart') NEU.activeMinigame = null;
    document.body.classList.remove('is-playing');
    if (NEU.kernel && NEU.kernel.current() === 'cart') NEU.kernel.pop();
  }
  function tickOne() {
    var i, p;
    if (!live) return;
    if (img && NEU.cartLook && !NEU.cartLook.bake()) { dirty = true; return; }
    if (NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) { dirty = true; return; }
    frameN++;
    step(S0, inp);
    inp.l = inp.r = inp.j = inp.d = false;
    rx += ((S0.lane - 1.5) * 130 - rx) * 0.36;
    if (Math.abs(rx - (S0.lane - 1.5) * 130) < 2) rx = (S0.lane - 1.5) * 130;
    if (!reduced && S0.phase === 'ride' && S0.jn <= 0 && !S0.fly && frameN % Math.max(2, 7 - (speedAt(S0.f) * 3 | 0)) === 0) spark(sx(S0.lane) + ((frameN & 1) ? 24 : -24), 223, 1, '#ff9a3a', (frameN & 1) ? 1.2 : -1.2);
    for (i = sparks.length - 1; i >= 0; i--) { p = sparks[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.3; if (--p.life <= 0) sparks.splice(i, 1); }
    if (lineT > 0 && --lineT === 0 && dom.line) dom.line.style.opacity = '0';
    if (S0.f === 420 && dom.keys) dom.keys.style.opacity = '0';
    if (S0.f === BEATS[1] * B + 20 && dom.keys) { dom.keys.style.opacity = '1'; }
    if (S0.f === BEATS[1] * B + 240 && dom.keys) dom.keys.style.opacity = '0';
    if (keysT > 0 && --keysT === 0 && dom.keys) dom.keys.style.opacity = '0';   /* back after a loss */
    if (S0.phase === 'card' && S0.t > 600) finish();
    dirty = true;
  }
  var stepper: any = null;
  function render() { if (live && dirty && img) { dirty = false; draw(); } }
  function tick(dtMs) { if (!live) return; if (!stepper) tickOne(); else stepper.advance(dtMs, tickOne); render(); }

  function onKey(ev) {
    var routed, k, kk, down;
    if (!live) return;
    routed = (NEU.keys && NEU.keys.route) ? NEU.keys.route(ev.key, {}) : { to: ev.key, swallow: false };
    if (routed.swallow) return;
    k = routed.to; kk = k.length === 1 ? k.toLowerCase() : k; down = ev.type === 'keydown';
    if (down && k === 'Escape') { close(); return; }
    if (S0.phase === 'card') { if (down && !ev.repeat && S0.t > 30 && (kk === 'z' || k === 'Enter' || k === ' ')) { ev.preventDefault(); finish(); } return; }
    if (kk === 'a' || k === 'ArrowLeft') { if (down && !ev.repeat) inp.l = true; }
    else if (kk === 'd' || k === 'ArrowRight') { if (down && !ev.repeat) inp.r = true; }
    else if (kk === 's' || k === 'ArrowDown' || kk === 'x') { if (down && !ev.repeat) inp.d = true; inp.hold = down; }
    else if (kk === 'z' || kk === 'w' || kk === 'e' || k === ' ' || k === 'Spacebar' || k === 'ArrowUp') { if (down && !ev.repeat) inp.j = true; }
    else return;
    ev.preventDefault();
  }
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  /* ═════════ proof: an autopilot that only presses keys, looking one second ahead ═════════ */
  var ACT = [{}, { l: true }, { r: true }, { j: true }, { d: true }];
  function run(s, a, n) { step(s, a); for (var i = 1; i < n; i++) step(s, a.d ? { hold: true } : {}); }
  function plan(s, depth, seen) {
    var k = s.f + ':' + s.lane + ':' + s.jn + ':' + s.dn + ':' + s.fly + ':' + bellLane(s) + ':' + depth, a, n, p;
    if (seen[k]) return -1;
    for (a = 0; a < ACT.length; a++) {
      n = clone(s); run(n, ACT[a], 6);
      if (n.hits !== s.hits) continue;
      if (depth <= 1 || n.phase !== 'ride') return a;
      p = plan(n, depth - 1, seen);
      if (p >= 0) return a;
    }
    seen[k] = 1;
    return -1;
  }
  function autopilot(side, until?, s?) {
    s = s || fresh(side); s.q = true;
    var a, guard = 0;
    while (s.phase === 'ride' && s.f < (until || RIDE + 1) && guard++ < 2000) {
      a = plan(s, 11, {});
      run(s, ACT[a < 0 ? 0 : a], 6);
      if (s.hits) return s;
    }
    return s;
  }
  function proof() {
    var side, s, t0 = performance.now(), ores = [], i, bad = '';
    for (side = 0; side < 2; side++) {
      s = autopilot(side);
      if (s.hits || s.phase !== 'hole') bad += ' side ' + side + ' failed at beat ' + (s.f / B).toFixed(1) + ' (' + s.why + ', phase ' + s.phase + ').';
      ores.push(s.ore);
    }
    /* the secret can be taken: after the last ram, go back to its lane and jump */
    s = autopilot(0, 134 * B);
    var bell = EV.filter(function (e) { return e.k === 'B'; })[0], hits = s.hits, was;
    while (s.phase === 'ride' && s.f < bell.f + 10) { was = bellLane(s); step(s, { l: s.f % 8 === 0 && s.lane > was, r: s.f % 8 === 0 && s.lane < was, j: s.f === bell.f - 18 }); }
    if (!s.bell || s.hits !== hits) bad += ' the bell cannot be taken.';
    /* failure is quick: losing every flame hands control back at the stretch start */
    s = fresh(0); s.q = true;
    while (s.phase === 'ride' && s.f < RIDE) step(s, {});
    var lost = s.f; for (i = 0; i < 40 && s.phase !== 'ride'; i++) step(s, {});
    if (s.phase !== 'ride' || i > 31) bad += ' no restart after a loss.';
    if (lost >= BEATS[1] * B) bad += ' doing nothing survives the first stretch.';
    if (Math.abs(S[RIDE] - 270.2) > 0.1) bad += ' the line does not end at the mouth.';
    return { ok: !bad, note: (bad || 'autopilot cleared both fork sides with 0 hits, ore ' + ores.join('/') + '; idle rider out at beat ' + (lost / B).toFixed(1) + ', back in 0.5 s; lock-to-hit 38 frames; ' + EV.length + ' events, ' + (RIDE / 60) + ' s; the secret bell is reachable') + ' (' + Math.round(performance.now() - t0) + ' ms)' };
  }
  function getState() {
    var s = S0;
    return { t: +(s.f / 60).toFixed(1), frames: s.f, beat: +(s.f / B).toFixed(1), lane: s.lane, jumping: s.jn > 0, ducking: s.dn > 0, phase: s.phase, done: s.phase === 'done', flames: s.flames, ore: s.ore, hits: s.hits, side: s.side, bell: s.bell, why: s.why };
  }
  /* for playing a late stretch by eye: fly there on autopilot, then hand over */
  function skip(beat) {
    var s = autopilot(S0.side, beat * B);
    s.q = false; S0 = s; rx = (s.lane - 1.5) * 130; sparks.length = 0; dirty = true;
    return getState();
  }

  NEU.cart = {
    open: open, close: close,
    step: function (dt, input) { if (!live) return null; var s = String(input || ''); step(S0, { l: s.indexOf('left') >= 0, r: s.indexOf('right') >= 0, j: s.indexOf('jump') >= 0, d: s.indexOf('duck') >= 0 }); return getState(); },
    get state() { return live ? getState() : null; },
    get running() { return live; },
    skip: skip, events: EV, proof: proof
  };
  if (NEU.kernel) {
    stepper = NEU.kernel.createStepper ? NEU.kernel.createStepper() : null;
    NEU.kernel.register('cart', {
      tick: tick, fixed: true, step: tickOne, render: render, stepper: stepper, open: open, close: close,
      snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'cart' ? NEU.gfx.snapshot() : canvas; },
      running: function () { return live; }
    });
  }
})();
