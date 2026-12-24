/* look-exo.js — Exo lab art. Every sprite is baked once into an offscreen
   canvas (rotated arms in 16 directions, no ctx.rotate); a frame is
   drawImage plus a few fillRects. Exposes NEU.exoLook (house rooms, spiral)
   and NEU.exoArt (the fights: arena, Ares, twins, Thanatos, Draedon, nuke).
   prefers-reduced-motion holds every idle loop still. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var T = 16;
  var paints = {};
  var cache = {};
  var cvKeys = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function reduced() {
    try {
      if (NEU.motion && NEU.motion.reduced) return !!NEU.motion.reduced();
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }
  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0);
    c.height = Math.max(1, h | 0);
    return c;
  }
  function px(g, x, y, w, h, c) {
    g.fillStyle = c;
    g.fillRect(x | 0, y | 0, w | 0, h | 0);
  }
  function hash(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /* one baked sprite: fn(R, g) draws with R(x, y, w, h, colour) */
  function bake(key, w, h, fn) {
    var c = cache[key], cv, g;
    if (c) return c;
    cv = mk(w, h);
    if (cvKeys) cvKeys.set(cv, key);
    g = cv.getContext && cv.getContext('2d');
    c = { cv: cv, w: w, h: h };
    cache[key] = c;
    if (!g) return c;
    try { g.imageSmoothingEnabled = false; } catch (e) {}
    fn(function (x, y, ww, hh, col) { g.fillStyle = col; g.fillRect(x | 0, y | 0, ww | 0, hh | 0); }, g);
    return c;
  }
  function put(g, s, x, y) { if (s && s.cv) g.drawImage(s.cv, x | 0, y | 0); }
  function alpha(g, a, fn) {
    var p = g.globalAlpha;
    g.globalAlpha = a;
    fn();
    g.globalAlpha = p;
  }
  function blob(R, cx, cy, rx, ry, c) {
    var y, k, hw;
    for (y = -ry; y <= ry; y++) {
      k = 1 - (y * y) / ((ry + 0.5) * (ry + 0.5));
      if (k <= 0) continue;
      hw = Math.round(rx * Math.sqrt(k));
      R(cx - hw, cy + y, hw * 2 + 1, 1, c);
    }
  }
  /* hexagon with the corners cut, centred on cx, cy */
  function hexF(R, cx, cy, w, h, cut, c) {
    var y, ins;
    for (y = 0; y < h; y++) {
      ins = Math.max(0, cut - Math.min(y, h - 1 - y));
      R(cx - (w >> 1) + ins, cy - (h >> 1) + y, w - ins * 2, 1, c);
    }
  }
  /* thick line from squares, stepped ramp: outline, shadow, body, light, glint */
  function line(R, segs, cols) {
    var pass, i, s, n, k, t, o, x, y;
    var P = [[2, 0], [0, 0], [-1, -1], [-3, -1], [-5, -2]];
    for (pass = 0; pass < 5; pass++) {
      for (i = 0; i < segs.length; i++) {
        s = segs[i];
        t = s[4] + P[pass][0];
        if (t < 1) continue;
        o = P[pass][1];
        n = Math.max(1, Math.max(Math.abs(s[2] - s[0]), Math.abs(s[3] - s[1])));
        for (k = 0; k <= n; k++) {
          x = Math.round(s[0] + (s[2] - s[0]) * k / n);
          y = Math.round(s[1] + (s[3] - s[1]) * k / n);
          R(x - (t >> 1) + o, y - (t >> 1) + o, t, t, cols[pass]);
        }
      }
    }
  }
  /* a stepped glow disc, baked at its own alpha and drawn with a pulse */
  function glowSprite(col, r) {
    return bake('glow' + col + r, r * 2 + 2, r * 2 + 2, function (R, g) {
      var k, p = g.globalAlpha;
      for (k = 0; k < 4; k++) {
        g.globalAlpha = 0.09;
        blob(R, r + 1, r + 1, r - k * (r / 4 | 0), r - k * (r / 4 | 0), col);
      }
      g.globalAlpha = p;
    });
  }
  function glow(g, col, r, x, y, a) {
    var s = glowSprite(col, r), p = g.globalAlpha;
    g.globalAlpha = a;
    g.drawImage(s.cv, (x - r - 1) | 0, (y - r - 1) | 0);
    g.globalAlpha = p;
  }

  /* ── the house: ramps, room props, spiral ─────────────────────────── */
  /* 0 darkest … 6 lightest: violet gunmetal, cold titanium, copper hose, ceramic armour */
  var GUN = ['#15121F', '#25233A', '#383851', '#4C4E6C', '#666A8A', '#8A90AE', '#B6BED2'];
  var TIT = ['#151923', '#28303C', '#404A58', '#5B6774', '#7A8790', '#9EAAB0', '#C6CFD0'];
  var COP = ['#22141A', '#43262A', '#6B3E38', '#945C48', '#BC8460', '#DCB48C'];
  var BONE = ['#2A2836', '#4A495C', '#737386', '#9C9DAA', '#C2C2C6'];
  var GLASS = ['#0E1626', '#16263C', '#20405A', '#31607A', '#6A9CAC'];
  var PAINT = ['#54422E', '#806638', '#AC8A42'];
  var CY = '#34E0EE', CYH = '#7CF6FF', CYD = '#1B7088', MAG = '#F0469C', MAGD = '#6E2850', AMB = '#F4A63A', HAZARD_Y = '#E2C04A';

  function faceOf(step) { return ((step | 0) + 4) % 8; }
  function eyeOn(t) {
    if (reduced()) return true;
    var p = (typeof t === 'number' ? t : 0) % 0.5;
    if (p < 0) p += 0.5;
    return p < 0.25;
  }
  /* 45 degree hazard stripes, the paint chipped off in places */
  function stripes(g, x, y, w, h) {
    var i, j, k;
    px(g, x, y, w, h, GUN[1]);
    for (j = 1; j < h - 1; j++) for (i = 0; i < w; i += k) {
      k = Math.min(4 - ((x + i + y + j) & 3), w - i);
      if (((x + i + y + j) & 7) < 4 && hash((x + i) >> 2, (y + j) >> 1, 5) > 0.14) px(g, x + i, y + j, k, 1, j > h - 4 ? '#BE9830' : HAZARD_Y);
    }
    px(g, x, y, w, 1, GUN[4]);
    px(g, x, y + h - 1, w, 1, GUN[0]);
  }
  function blit(g, s, x, y, S) { if (s && s.cv) g.drawImage(s.cv, x | 0, y | 0, s.w * S, s.h * S); }
  /* the k-th lamp of a bank: on or off, changing about every 0.6 s */
  function led(t, k) { return hash(k, reduced() ? 0 : Math.floor((t || 0) / 620 + k * 0.37), 9) > 0.36; }

  /* a pan-tilt camera on a wall arm */
  function eye(g, x, y, on, S) {
    S = S || 1;
    px(g, x - S, y - 3 * S, 3 * S, 9 * S, GUN[1]);
    px(g, x, y - 2 * S, S, 7 * S, GUN[4]);
    px(g, x + 2 * S, y, 9 * S, 6 * S, GUN[0]);
    px(g, x + 3 * S, y, 6 * S, 5 * S, TIT[3]);
    px(g, x + 3 * S, y, 6 * S, S, TIT[5]);
    px(g, x + 3 * S, y + 4 * S, 6 * S, S, TIT[2]);
    px(g, x + 8 * S, y + S, 3 * S, 4 * S, TIT[1]);
    px(g, x + 9 * S, y + 2 * S, 2 * S, 2 * S, on ? '#E02020' : '#4A1620');
    if (on) px(g, x + 9 * S, y + 2 * S, S, S, '#FF8A6A');
  }
  function rack(g, x, y, t, S) {
    var i, k, s = bake('rack', 22, 40, function (R) {
      var r;
      R(1, 37, 21, 3, GUN[0]);
      R(0, 0, 21, 38, GUN[0]);
      R(1, 1, 19, 5, GUN[4]); R(1, 1, 19, 1, GUN[6]); R(4, 3, 8, 1, GUN[1]); R(15, 3, 2, 1, GUN[1]);
      R(1, 6, 19, 31, GUN[2]); R(1, 6, 1, 31, GUN[5]); R(2, 6, 1, 31, GUN[3]); R(19, 6, 1, 31, GUN[1]);
      R(3, 7, 15, 25, GUN[0]);
      for (r = 0; r < 6; r++) {
        R(4, 8 + r * 4, 13, 3, r === 3 ? GUN[1] : TIT[2]);
        if (r !== 3) { R(4, 8 + r * 4, 13, 1, TIT[4]); R(11, 9 + r * 4, 5, 1, TIT[1]); }
        else { R(5, 20, 4, 1, COP[3]); R(8, 21, 6, 1, COP[4]); R(13, 20, 3, 1, COP[3]); }
      }
      R(3, 33, 15, 3, GUN[1]); R(4, 34, 13, 1, GUN[3]);
    });
    blit(g, s, x - 2 * S, y - 7 * S, S);
    for (i = 0; i < 6; i++) if (i !== 3) for (k = 0; k < 3; k++)
      if (led(t, i * 3 + k + 40)) px(g, x + (3 + k * 2) * S, y + (2 + i * 4) * S, S, S, (i + k) % 5 === 4 ? MAG : (i * k) % 4 === 3 ? AMB : CY);
  }
  function tank(g, x, y, t, S) {
    var i, b, s = bake('tank', 32, 52, function (R) {
      R(1, 48, 31, 4, GUN[0]);
      /* domed cap with the feed pipe */
      R(12, 0, 7, 4, COP[0]); R(13, 0, 5, 4, COP[3]); R(13, 0, 1, 4, COP[5]); R(17, 0, 1, 4, COP[2]);
      R(5, 3, 21, 2, GUN[0]); R(2, 5, 27, 7, GUN[0]); R(6, 4, 19, 2, TIT[5]); R(3, 6, 25, 5, TIT[3]); R(3, 6, 25, 1, TIT[5]); R(3, 10, 25, 1, TIT[2]);
      for (i = 0; i < 4; i++) R(5 + i * 7, 7, 2, 2, TIT[1]);
      /* glass */
      R(3, 12, 25, 28, GLASS[0]); R(4, 12, 23, 28, GLASS[2]);
      R(4, 17, 23, 23, GLASS[3]); R(4, 17, 23, 1, '#8CC4CE');
      R(4, 17, 3, 23, GLASS[2]); R(24, 17, 3, 23, GLASS[2]);
      /* the coil inside */
      for (i = 0; i < 5; i++) { R(10, 20 + i * 4, 11, 2, TIT[1]); R(10, 20 + i * 4, 11, 1, TIT[5]); R(9, 21 + i * 4, 1, 2, TIT[4]); R(21, 22 + i * 4, 1, 2, TIT[2]); }
      R(6, 13, 2, 26, GLASS[4]); R(9, 13, 1, 12, GLASS[4]); R(3, 12, 1, 28, TIT[4]); R(27, 12, 1, 28, TIT[1]);
      /* foot */
      R(1, 40, 29, 10, GUN[0]); R(2, 41, 27, 7, GUN[3]); R(2, 41, 27, 1, GUN[6]); R(2, 47, 27, 1, GUN[1]);
      R(5, 43, 9, 3, GUN[1]); R(18, 43, 3, 3, GUN[1]); R(23, 43, 3, 3, GUN[1]);
    });
    blit(g, s, x - 4 * S, y - 8 * S, S);
    for (i = 0; i < 3; i++) {
      b = reduced() ? 6 + i * 6 : 20 - Math.floor(((t || 0) + i * 730) / (95 + i * 20)) % 20;
      px(g, x + [5, 19, 12][i] * S, y + (10 + b) * S, 2 * S, 2 * S, '#A8E4E8');
    }
    px(g, x + 2 * S, y + 36 * S, (4 + (reduced() ? 2 : Math.floor((t || 0) / 400) % 4)) * S, S, CY);
    px(g, x + 15 * S, y + 36 * S, S, S, led(t, 3) ? AMB : COP[2]);
    px(g, x + 20 * S, y + 36 * S, S, S, led(t, 5) ? CY : CYD);
  }
  /* a console: screen on a neck, sloped keys, one lit log line */
  function term(g, x, y, S, t) {
    var i, k = reduced() ? 0 : Math.floor((t || 0) / 180), s = bake('term', 22, 30, function (R) {
      R(2, 27, 19, 3, GUN[0]);
      R(3, 16, 16, 13, GUN[0]); R(4, 17, 14, 11, GUN[3]); R(4, 17, 1, 11, GUN[5]); R(17, 17, 1, 11, GUN[1]);
      R(7, 23, 8, 4, GUN[1]); R(8, 24, 6, 1, GUN[3]); R(8, 26, 6, 1, GUN[3]);
      /* keys */
      R(1, 15, 20, 7, GUN[0]); R(2, 15, 18, 5, TIT[4]); R(2, 15, 18, 1, TIT[6]); R(2, 20, 18, 1, TIT[2]);
      for (i = 0; i < 4; i++) { R(3 + i * 3, 16, 2, 1, TIT[1]); R(4 + i * 3, 18, 2, 1, TIT[1]); }
      /* screen */
      R(1, 0, 20, 14, GUN[0]); R(2, 1, 18, 12, TIT[4]); R(2, 1, 18, 1, TIT[6]); R(2, 12, 18, 1, TIT[2]);
      R(3, 2, 16, 10, '#0F3A4C'); R(3, 2, 16, 1, '#0A2432');
      R(9, 13, 4, 2, GUN[1]);
    });
    x -= 11 * S; y -= 28 * S;
    blit(g, s, x, y, S);
    for (i = 0; i < 12; i++) px(g, x + (5 + i) * S, y + (6 + [0, 0, -1, 1, 0, -2, 2, 0, 0, 1, -1, 0][(i + k) % 12]) * S, S, S, '#48E0E8');
    px(g, x + 5 * S, y + 10 * S, (3 + k % 8) * S, S, '#20C8D0');
    px(g, x + 15 * S, y + 10 * S, 2 * S, S, AMB);
    px(g, x + 16 * S, y + 16 * S, 2 * S, 2 * S, led(t, 11) ? AMB : COP[2]);
  }
  /* three hoses tied to the deck; neighbours join into one run */
  function cable(g, x, y, S) {
    blit(g, bake('cable', 16, 14, function (R) {
      var i, k, r, c;
      for (i = 0; i < 16; i += 2) for (k = 0; k < 3; k++) {
        c = [COP, GUN, TIT][k]; r = k * 4;
        R(i, r, 2, 5, GUN[0]); R(i, r + 1, 2, 3, c[2]); R(i, r + 1, 2, 1, c[4]);
      }
      R(5, 0, 5, 14, GUN[0]); R(6, 0, 3, 13, TIT[3]); R(6, 0, 3, 1, TIT[5]);
    }), x - 8 * S, y - 12 * S, S);
    px(g, x - S, y - 10 * S, S, 2 * S, '#20C8D0'); px(g, x - S, y - 3 * S, S, S, HAZARD_Y);
  }
  /* a squat beacon with a caged lamp: 0.4 s on, 0.4 s off; reduced motion leaves it lit */
  function warn(g, x, y, S, t) {
    var on = reduced() || Math.floor((t || 0) / 400) % 2 === 0;
    S = S || 1;
    blit(g, bake('warn', 16, 21, function (R) {
      R(1, 18, 15, 3, GUN[0]);
      R(3, 12, 10, 8, GUN[0]); R(1, 15, 14, 5, GUN[0]); R(2, 16, 12, 3, GUN[3]); R(2, 16, 12, 1, GUN[5]); R(3, 17, 2, 1, GUN[1]); R(11, 17, 2, 1, GUN[1]);
      R(4, 12, 8, 4, TIT[3]); R(4, 12, 8, 1, TIT[5]); R(4, 14, 8, 1, PAINT[2]);
      R(3, 1, 10, 11, GUN[0]); R(4, 0, 8, 2, TIT[4]); R(4, 0, 8, 1, TIT[6]); R(4, 10, 8, 2, TIT[3]);
      R(4, 2, 8, 8, '#5A2418');
    }), x - 8 * S, y - 20 * S, S);
    px(g, x - 4 * S, y - 18 * S, 8 * S, 8 * S, on ? '#F07A28' : '#6A2C20');
    px(g, x - 3 * S, y - 17 * S, 5 * S, 5 * S, on ? '#FF8A6A' : '#8A4030');
    px(g, x - 2 * S, y - 16 * S, 2 * S, 3 * S, on ? '#FFD060' : '#A8583C');
    px(g, x - 4 * S, y - 14 * S, 8 * S, S, GUN[1]);
  }
  /* projector dish and the exo core turning above it */
  function holo(g, x, y, S, t) {
    var f = reduced() ? 1 : Math.floor((t || 0) / 160) % 8, i, w = [11, 10, 7, 3, 1, 3, 7, 10][f];
    S = S || 1;
    blit(g, bake('holo', 28, 12, function (R) {
      R(2, 9, 26, 3, GUN[0]); hexF(R, 14, 6, 26, 11, 4, GUN[0]); hexF(R, 14, 5, 24, 9, 4, TIT[4]); hexF(R, 14, 5, 22, 7, 3, TIT[3]);
      R(5, 1, 18, 1, TIT[6]); hexF(R, 14, 5, 16, 5, 2, GUN[0]); hexF(R, 14, 5, 12, 3, 1, CYD);
    }), x - 14 * S, y - 11 * S, S);
    px(g, x - 3 * S, y - 7 * S, 6 * S, S, CYH);
    alpha(g, 0.16, function () { for (i = 0; i < 8; i++) px(g, x - (4 + i) * S, y - (10 + i * 3) * S, (8 + i * 2) * S, 2 * S, CY); });
    /* a ring seen turning, and the diamond core that stays */
    for (i = -11; i <= 11; i++) { var k = Math.round(w * Math.sqrt(1 - i * i / 132)); px(g, x - k * S, y - (24 + i) * S, S, S, f < 4 ? CY : CYD); px(g, x + k * S, y - (24 + i) * S, S, S, f < 4 ? CYD : CY); }
    px(g, x - 13 * S, y - 24 * S, 6 * S, S, CYD); px(g, x + 7 * S, y - 24 * S, 6 * S, S, CYD);
    for (i = 0; i < 5; i++) px(g, x - i * S, y - (28 - i) * S, (i * 2 + 1) * S, S, CY);
    for (i = 0; i < 4; i++) px(g, x - (3 - i) * S, y - (23 - i) * S, (7 - i * 2) * S, S, CYD);
    px(g, x - S, y - 26 * S, 2 * S, 3 * S, CYH);
  }

  /* ── the spiral: a stair round the core of a shaft without a floor ── */
  var TEAL = ['#14262E', '#24444C', '#3A666C', '#5C8E8E', '#8CBCB4'];
  /* Draedon at rest, chin on a steel hand; look = -1, 0, 1: where the head turns */
  function chairSprite(look) {
    return bake('chair' + look, 72, 84, function (R) {
      var y, hw, u = 36 + look * 2, v = u + look * 2;
      oct(R, 11, 1, 61, 68, 9, GUN[0]); oct(R, 12, 2, 60, 67, 9, GUN[5]); oct(R, 13, 3, 60, 67, 9, GUN[2]); oct(R, 14, 4, 58, 66, 8, GUN[3]);
      oct(R, 19, 8, 53, 64, 6, GUN[0]); oct(R, 20, 9, 52, 64, 6, '#3A2A50');
      for (y = 0; y < 4; y++) { R(24 + y * 7, 10, 2, 52, '#4C3866'); R(26 + y * 7, 10, 1, 52, '#281C3C'); }
      R(16, 15, 1, 32, CY); R(55, 15, 1, 32, CY); R(28, 4, 16, 1, GUN[5]);
      oct(R, 12, 59, 60, 73, 5, GUN[0]); oct(R, 13, 60, 59, 72, 5, GUN[5]); oct(R, 14, 61, 59, 72, 5, GUN[2]); R(18, 66, 36, 2, GUN[1]);
      R(15, 72, 13, 5, GUN[0]); R(16, 72, 11, 3, TIT[3]); R(44, 72, 13, 5, GUN[0]); R(45, 72, 11, 3, TIT[3]);
      /* coat over a dark shirt */
      for (y = 29; y < 62; y++) {
        hw = Math.min(13, 7 + (y - 29) * 2); if (y > 50) hw = 13 + (y - 50 >> 2);
        R(36 - hw - 1, y, hw * 2 + 2, 1, GUN[0]); R(36 - hw, y, hw * 2, 1, TEAL[2]); R(36 - hw, y, 3, 1, TEAL[3]); R(36 + hw - 6, y, 6, 1, TEAL[1]);
        if (y > 30 && y < 52) { k = Math.max(1, 6 - (y - 30 >> 2)); R(36 - k - 1, y, 1, 1, TEAL[4]); R(36 - k, y, k * 2, 1, GUN[1]); R(36 + k, y, 1, 1, TEAL[3]); } else R(36, y, 1, 1, TEAL[0]);
      }
      var k; R(24, 50, 24, 3, GUN[1]); R(34, 50, 4, 3, COP[4]); R(33, 34, 2, 1, CYD); R(33, 38, 2, 1, CYD);
      /* legs to the foot plate */
      R(25, 60, 10, 7, GUN[0]); R(26, 60, 8, 6, TEAL[2]); R(26, 60, 8, 1, TEAL[4]); R(38, 60, 10, 7, GUN[0]); R(39, 60, 8, 6, TEAL[1]); R(39, 60, 8, 1, TEAL[3]);
      R(26, 66, 8, 12, GUN[0]); R(27, 66, 6, 9, TIT[3]); R(27, 66, 2, 9, TIT[5]); R(39, 66, 8, 12, GUN[0]); R(40, 66, 6, 9, TIT[2]); R(40, 66, 1, 9, TIT[4]);
      R(24, 75, 11, 5, GUN[0]); R(25, 76, 9, 3, BONE[1]); R(25, 76, 9, 1, BONE[3]); R(38, 75, 11, 5, GUN[0]); R(39, 76, 9, 3, BONE[0]); R(39, 76, 9, 1, BONE[2]);
      /* arm rests: keys on one, a small screen on the other */
      for (y = 0; y < 2; y++) { k = y ? 52 : 5; R(k, 47, 15, 9, GUN[0]); R(k + 1, 48, 13, 6, TIT[3]); R(k + 1, 48, 13, 1, TIT[6]); R(k + 1, 53, 13, 1, TIT[1]); R(k + 3, 50, 6, 2, y ? '#1B6E88' : GUN[0]); }
      R(56, 50, 3, 1, CY);
      line(R, [[25, 33, 20, 41, 5], [20, 41, 14, 47, 4]], [GUN[0], TEAL[1], TEAL[2], TEAL[3], TEAL[4]]);
      R(8, 45, 8, 4, GUN[0]); R(9, 45, 6, 3, BONE[3]); R(9, 45, 6, 1, BONE[4]); R(10, 47, 1, 2, GUN[0]); R(12, 47, 1, 2, GUN[0]);
      /* head: a smooth ceramic mask, one long red slit */
      R(32, 26, 9, 5, GUN[0]); R(33, 27, 6, 3, TIT[2]);
      hexF(R, u, 18, 18, 19, 5, GUN[0]); hexF(R, u, 18, 16, 17, 5, BONE[2]); hexF(R, u - 1, 17, 12, 14, 4, BONE[3]); R(u - 5, 10, 7, 1, BONE[4]); R(u - 7, 13, 1, 6, BONE[4]);
      R(u - 10, 16, 3, 6, GUN[0]); R(u - 9, 17, 1, 4, TIT[4]); R(u + 8, 16, 3, 6, GUN[0]); R(u + 8, 17, 1, 4, TIT[3]);
      R(v - 6, 17, 12, 4, GUN[0]); R(v - 5, 18, 10, 2, '#E04A3A'); R(v - 4, 18, 3, 1, '#FF8A6A'); R(v, 10, 1, 5, BONE[1]); R(v - 2, 24, 4, 1, BONE[1]);
      line(R, [[47, 34, 56, 46, 5], [56, 46, u + 8, 29, 4]], [GUN[0], TIT[2], TIT[3], TIT[4], TIT[6]]);
      R(55, 44, 4, 4, GUN[0]); R(56, 45, 2, 2, COP[4]); R(u + 3, 25, 7, 5, GUN[0]); R(u + 4, 26, 5, 3, TIT[4]); R(u + 4, 26, 5, 1, TIT[6]);
    });
  }
  var SHAFT = ['#0B0A18', '#121226', '#191B35', '#222746', '#2E3759', '#40506F'];
  function shaftFar() {
    return bake('shaft0', 320, 320, function (R) {
      var x, Y, th, c, k, b, h, y;
      for (x = 0; x < 320; x += 2) {
        th = Math.asin(Math.max(-1, Math.min(1, (x - 159) / 172))); c = Math.cos(th); k = c > 0.86 ? 4 : c > 0.62 ? 3 : c > 0.36 ? 2 : 1;
        b = Math.floor((th + 1.6) / 0.2); h = (th + 1.6) / 0.2 - b;
        R(x, 0, 2, 320, SHAFT[k]);
        if (h < 0.16) R(x, 0, 2, 320, SHAFT[k - 1]);
        else if (h < 0.3) R(x, 0, 2, 320, SHAFT[Math.min(5, k + 1)]);
        for (Y = -64; Y < 384; Y += 64) {
          y = Y - Math.round(16 * c);
          /* gallery slab, its rail, and a doorway or lit panes behind it */
          if (h >= 0.3) {
            var q = hash(b, (Y + 64) % 320, 17), top = y - 26;
            if (q < 0.22) { R(x, top + 6, 2, 20, SHAFT[0]); if (h > 0.45 && h < 0.8) R(x, top + 10, 2, 16, '#1B4A66'); }
            else if (q < 0.42 && h > 0.4 && h < 0.86) { R(x, top + 4, 2, 9, SHAFT[0]); if ((x >> 1) % 4) { R(x, top + 6, 2, 2, q < 0.29 ? '#C07A3C' : '#2A9AB0'); R(x, top + 9, 2, 2, q < 0.29 ? '#8A4C34' : '#1E6884'); } }
            else if (q > 0.8 && h > 0.45 && h < 0.75) { R(x, y - 60, 2, 30, SHAFT[k - 1]); R(x, y - 60 + ((x >> 1) & 3) * 8, 2, 2, SHAFT[Math.min(5, k + 1)]); }
          }
          R(x, y - 9, 2, 1, SHAFT[Math.min(5, k + 1)]); if (h < 0.16) R(x, y - 9, 2, 9, SHAFT[Math.min(5, k + 1)]);
          R(x, y, 2, 2, SHAFT[5]); R(x, y + 2, 2, 5, SHAFT[Math.max(1, k - 1)]); R(x, y + 7, 2, 4, SHAFT[0]);
        }
      }
    });
  }
  function shaftMid() {
    return bake('shaft1', 320, 320, function (R) {
      var i, k, y, x;
      for (i = 0; i < 6; i++) {   /* hanging cables */
        x = [58, 66, 104, 214, 252, 259][i];
        R(x, 0, 3, 320, SHAFT[0]); R(x, 0, 1, 320, i % 3 === 1 ? COP[2] : SHAFT[5]);
        for (y = 20 + i * 13; y < 320; y += 80) { R(x - 1, y, 5, 4, SHAFT[0]); R(x - 1, y, 5, 1, GUN[4]); }
      }
      for (k = 0; k < 2; k++) {   /* a landing on each side, half a turn apart */
        y = k ? 250 : 90; x = k ? 238 : 0;
        R(x, y, 82, 9, GUN[0]); R(x, y, 82, 2, GUN[4]); R(x, y + 2, 82, 3, GUN[2]);
        for (i = 0; i < 7; i++) { R(x + 4 + i * 12, y + 5, 2, 8, GUN[0]); R(x + 2 + i * 12, y - 13, 2, 13, GUN[2]); }
        R(x, y - 14, 82, 2, GUN[4]); R(x, y - 7, 82, 1, GUN[2]);
        x += k ? 40 : 34;
        R(x, y - 11, 15, 11, GUN[0]); R(x + 1, y - 10, 13, 9, COP[2]); R(x + 1, y - 10, 13, 1, COP[4]); R(x + 6, y - 10, 2, 9, COP[1]);
        x += k ? -16 : 24;
        R(x, y - 26, 2, 26, GUN[1]); R(x - 2, y - 30, 6, 5, GUN[0]); R(x - 1, y - 29, 4, 3, k ? MAG : AMB);
      }
    });
  }
  function shaftNear() {
    return bake('shaft2', 320, 288, function (R) {
      var k, i, y;
      function duct(x, w, P) { R(x, 0, w, 288, P[0]); R(x + 1, 0, w - 2, 288, P[2]); R(x + 2, 0, 3, 288, P[3]); R(x + 2, 0, 1, 288, P[4]); R(x + w - 4, 0, 3, 288, P[1]); }
      for (k = 0; k < 2; k++) {
        i = k ? 292 : 0;
        R(i, 0, 28, 288, GUN[0]);
        duct(i + (k ? 10 : 2), 16, GUN); duct(i + (k ? 2 : 19), 7, COP);
        for (y = 30; y < 288; y += 72) {
          R(i, y, 28, 11, GUN[0]); R(i + 1, y + 1, 26, 8, GUN[3]); R(i + 1, y + 1, 26, 2, GUN[5]); R(i + 1, y + 8, 26, 1, GUN[1]);
          R(i + 4, y + 5, 2, 2, GUN[1]); R(i + 22, y + 5, 2, 2, GUN[1]); R(i + 10, y + 5, 8, 2, y % 144 === 30 ? AMB : CYD);
        }
      }
    });
  }
  /* one tread as a wedge between the column and the rail, a = its bearing in 5 degree notches */
  var SQ = 0.3;
  function treadSprite(a) {
    return bake('tread' + a, 224, 84, function (R) {
      var y, x, b0 = a * 5 * Math.PI / 180, s = Math.sin(b0), k = s > 0.35 ? 4 : s > -0.35 ? 3 : 2, c, last, run;
      function top(dx, dy) {
        var r = Math.sqrt(dx * dx + dy * dy / (SQ * SQ)), d;
        if (r < 20 || r > 100) return '';
        d = Math.atan2(dy / SQ, dx) - b0; d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) > 0.285) return '';
        if (r > 96) return GUN[Math.min(6, k + 1)];
        if (d < -0.285 + 4 / r) return GUN[Math.min(6, k + 2)];   /* the nosing you climb onto */
        if (r < 34) return k > 2 ? '#4FA8BC' : '#2C6480';
        if (d > 0.285 - 4 / r) return GUN[k - 2];
        return Math.floor(r / 6) % 3 === 0 && Math.abs(d) < 0.2 ? GUN[k - 1] : GUN[k];
      }
      for (y = 0; y < 84; y++) for (x = 0, last = '', run = 0; x <= 224; x++) {
        c = '';
        if (x < 224) {
          c = top(x - 112, y - 36);
          for (var q = 1; !c && q < 7; q++) if (top(x - 112, y - 36 - q)) c = q === 3 && Math.abs(x - 112) > 24 && s > -0.2 ? CYD : q < 5 ? GUN[Math.max(0, k - 3)] : '#070A0E';
        }
        if (c !== last) { if (last) R(run, y, x - run, 1, last); last = c; run = x; }
      }
    });
  }
  /* a dark sprite in front of the core: its left edge catches the light */
  function rimmed(key, s, col, lift) {
    return bake('rim' + key, s.w, s.h, function (R, g) {
      if (!g.globalCompositeOperation) return;
      g.drawImage(s.cv, -1, 0); g.drawImage(s.cv, 0, -1);
      g.globalCompositeOperation = 'source-in'; R(0, 0, s.w, s.h, col);
      g.globalCompositeOperation = 'source-over'; g.drawImage(s.cv, 0, 0);
      g.globalCompositeOperation = 'source-atop'; g.globalAlpha = lift; R(0, 0, s.w, s.h, '#8AA4D0'); g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    });
  }
  function heroSprite(f) {
    return bake('climber' + f, 24, 32, function (R, g) {
      var L = NEU.engineLook;
      if (L && L.drawPlayer) L.drawPlayer(g, 12, 30, 'left', f * 7, f > 0, 1, 1000);
    });
  }
  var turn = { c: 0, t: 0 };
  function paintSpiral(g, st) {
    var cw = (g.canvas && g.canvas.width) || 160, z = cw / 320;
    var climb = st.climb || 0, face = st.face | 0, t = st.t || 0, cx = 160, j, i, y, s, a, o, dt = t - turn.t;
    function P(x, y1, w, h, c) { px(g, Math.round(x * z), Math.round(y1 * z), Math.max(1, Math.round(w * z)), Math.max(1, Math.round(h * z)), c); }
    function D(sp, x, y1) { g.drawImage(sp.cv, 0, 0, sp.w, sp.h, Math.round(x * z), Math.round(y1 * z), Math.round(sp.w * z), Math.round(sp.h * z)); }
    try { g.imageSmoothingEnabled = false; } catch (e0) {}
    /* the page round the canvas carries the shaft's ribs on (first paint only: then the renderer owns the node) */
    var box = g.canvas && g.canvas.parentNode;
    if (box && box.id === 'xSpiral') {
      i = (parseFloat(g.canvas.style.width) || 960) / 320;
      g.canvas.style.marginBottom = 6 * i + 'px';
      g.canvas.style.outline = 3 * i + 'px solid ' + GUN[0];
      g.canvas.style.boxShadow = '0 0 0 ' + 4 * i + 'px ' + GUN[3] + ',0 0 0 ' + 6 * i + 'px ' + GUN[0];
      box.style.background = 'repeating-linear-gradient(90deg,' + [[GUN[0], 0, 6], [GUN[1], 6, 9], [SHAFT[1], 9, 30], [GUN[0], 30, 32]].map(function (q) { return q[0] + ' ' + Number(q[1]) * i + 'px ' + Number(q[2]) * i + 'px'; }).join(',') + ')';
    }
    /* the turn eases between two steps; a still clock or reduced motion lands at once */
    if (dt > 0 && dt < 0.2 && !reduced() && Math.abs(climb - turn.c) <= 1.5) {
      s = dt * 4; turn.c = Math.abs(climb - turn.c) <= s ? climb : turn.c + (climb > turn.c ? s : -s);
    } else turn.c = climb;
    turn.t = t;
    var c = turn.c, moving = c !== climb, tick = reduced() ? 0 : Math.floor(t * 8), heroY = 150 - 5 * c;
    P(0, 0, 320, 192, SHAFT[0]);
    o = Math.round(c * 8) % 320; D(shaftFar(), 0, o - 320); D(shaftFar(), 0, o);
    /* the core lights the wall from below, in three flat steps */
    for (i = 0; i < 3; i++) alpha(g, 0.13, function () { blob(P, cx, 206, 150 - i * 40, 84 - i * 22, '#2AA8C8'); });
    o = Math.round(c * 20) % 320; D(shaftMid(), 0, o - 320); D(shaftMid(), 0, o);

    function step(k) {
      a = (60 + (k - c) * 30) * Math.PI / 180;
      var deg = ((Math.round(a * 36 / Math.PI) % 72) + 72) % 72;
      D(treadSprite(deg), cx - 112, heroY - (k - c) * 11 - 36);
    }
    function rail(k) {
      var a0 = (60 + (k - c) * 30) * Math.PI / 180, a1 = a0 + Math.PI / 6, y0 = heroY - (k - c) * 11, n;
      var x0 = cx + Math.cos(a0) * 98, x1 = cx + Math.cos(a1) * 98, u0 = y0 + Math.sin(a0) * 98 * SQ, u1 = y0 - 11 + Math.sin(a1) * 98 * SQ;
      var col = Math.sin(a0) > 0.35 ? '#8A98A8' : Math.sin(a0) > -0.4 ? '#5A6878' : SHAFT[5], len = Math.max(4, Math.abs(Math.round((x1 - x0) / 3)));
      P(x0 - 1, u0 - 17, 3, 18, GUN[0]); P(x0, u0 - 16, 1, 16, col);
      for (n = 0; n < len; n++) { P(x0 + (x1 - x0) * n / len, u0 - 17 + (u1 - u0) * n / len, 4, 2, GUN[0]); P(x0 + (x1 - x0) * n / len, u0 - 18 + (u1 - u0) * n / len, 4, 1, col); }
      if (k % 3 === 0) P(x0 - 1, u0 - 20, 3, 3, Math.sin(a0) > -0.4 ? AMB : COP[3]);
    }
    var lo = Math.ceil(c) - 9, hi = Math.floor(c) + 15, order = [];
    for (j = lo; j <= hi; j++) order.push({ k: j, s: Math.sin((60 + (j - c) * 30) * Math.PI / 180) });
    order.sort(function (p, q) { return p.s - q.s || q.k - p.k; });
    for (j = 0; j < order.length; j++) if (order[j].s <= 0.02) { rail(order[j].k); step(order[j].k); }

    /* the core: a lit tube in a cage of collars */
    alpha(g, 0.16, function () { P(cx - 30, 0, 60, 192, '#2AA8C8'); });
    P(cx - 20, 0, 40, 192, GUN[0]); P(cx - 19, 0, 7, 192, GUN[3]); P(cx - 19, 0, 2, 192, GUN[5]); P(cx + 12, 0, 7, 192, GUN[2]); P(cx + 17, 0, 2, 192, GUN[1]);
    P(cx - 11, 0, 22, 192, '#0F4A66'); P(cx - 9, 0, 18, 192, '#1B86A6'); P(cx - 6, 0, 12, 192, '#20C8D0'); P(cx - 3, 0, 5, 192, CYH);
    for (y = -(tick * 3 % 24); y < 192; y += 24) { P(cx - 6, y, 9, 5, CYH); P(cx - 3, y + 1, 5, 3, '#E4FEFF'); P(cx + 4, y + 12, 3, 6, CYH); }
    for (y = Math.round(c * 11) % 44 - 44; y < 192; y += 44) {
      P(cx - 24, y, 48, 11, GUN[0]); P(cx - 23, y + 1, 46, 8, GUN[3]); P(cx - 23, y + 1, 46, 2, GUN[5]); P(cx - 23, y + 8, 46, 1, GUN[1]);
      P(cx - 18, y + 5, 3, 2, GUN[1]); P(cx + 15, y + 5, 3, 2, GUN[1]); P(cx - 6, y + 4, 12, 3, GUN[0]); P(cx - 5, y + 5, 10, 1, (y / 44 | 0) % 2 ? MAG : CY);
      P(cx - 11, y + 11, 22, 2, '#0F4A66');
    }
    /* Draedon in his chair: nearer with every step, an arm marking where he faces; he sits under the text box's edge */
    y = Math.round(56 + c + (reduced() ? 0 : Math.round(Math.sin(t * 1.6) * 1.5)));
    for (j = 0; j < order.length; j++) if (order[j].s > 0.02 && order[j].k - c > 6) step(order[j].k);
    i = face % 3 - 1;
    D(rimmed('chair' + i, chairSprite(i), '#6CD8EA', 0), cx - 36, y);
    P(cx + i * 10 - 5, y + 2, 10, 1, '#8A9098');
    for (i = 0; i < 2; i++) { P(cx - 19 + i * 29, y + 77, 9, 2, CY); P(cx - 17 + i * 29, y + 79, 5, 2 + tick % 2 * 2, '#20C8D0'); }

    for (j = 0; j < order.length; j++) if (order[j].s > 0.02 && order[j].k - c <= 6) {
      step(order[j].k);
      a = (60 + (order[j].k - c) * 30 - 14) * Math.PI / 180;
      if (order[j].k % 2 === 0) P(cx + Math.cos(a) * 84 - 3, heroY - (order[j].k - c) * 11 + Math.sin(a) * 84 * SQ, 7, 1, HAZARD_Y);
    }
    j = moving ? 1 + tick % 4 : 0; D(rimmed('climber' + j, heroSprite(j), '#A8ECF4', 0.12), cx + 26, heroY - 12);
    for (j = 0; j < order.length; j++) if (order[j].s > 0.02 && order[j].k - c <= 6) rail(order[j].k);

    /* the landing you left, then the pipes nearest the eye */
    y = 176 + c * 30;
    if (y < 192) { stripes(g, 0, Math.round(y * z), cw, Math.round(8 * z)); P(0, y + 8, 320, 8, GUN[2]); P(0, y + 8, 320, 1, '#5A6A78'); }
    o = Math.round(c * 36) % 288; D(shaftNear(), 0, o - 288); D(shaftNear(), 0, o);
    for (i = 0; i < 3; i++) P(6 + i * 2, 191 - i, 2, 1, '#070A0E');
    P(0, 0, 28, 8, '#1A1E24'); P(292, 0, 28, 8, '#1A1E24'); P(0, 8, 28, 1, '#5A6A78'); P(292, 8, 28, 1, '#5A6A78');
    eye(g, Math.round(16 * z), Math.round(12 * z), eyeOn(t), Math.max(1, Math.round(z)));
    eye(g, Math.round(292 * z), Math.round(12 * z), eyeOn(t), Math.max(1, Math.round(z)));
    st.parallax = [(climb * 8) | 0, (climb * 20) | 0, (climb * 36) | 0];
  }

  /* ── Draedon sprite: 72x84, hover chair, coat, hood, steel arm ─────── */
  function draedonSprite() {
    return bake('draedon', 72, 84, function (R) {
      var ax = 36, ay = 40;
      function T2(x, y, w, h, c) { R(ax + x, ay + y, w, h, c); }
      var i, hw;
      /* chair: back, bowl, arms, hover pads */
      T2(-15, -26, 30, 38, '#0A0C10');
      T2(-14, -25, 28, 36, '#232A33');
      T2(-14, -25, 3, 36, '#3A4450');
      T2(-14, -25, 28, 1, '#5A6878');
      blob(R, ax, ay + 20, 22, 8, '#0A0C10');
      blob(R, ax, ay + 20, 21, 7, '#232A33');
      blob(R, ax - 1, ay + 19, 18, 5, '#3A4450');
      blob(R, ax - 4, ay + 18, 11, 3, '#5A6878');
      T2(-21, 14, 42, 1, '#8A98A8');
      T2(-24, 0, 8, 6, '#0A0C10'); T2(-23, 0, 6, 4, '#5A6878'); T2(-23, 0, 6, 1, '#8A98A8');
      T2(16, 0, 8, 6, '#0A0C10'); T2(17, 0, 6, 4, '#3A4450'); T2(17, 0, 6, 1, '#5A6878');
      T2(-16, 27, 12, 5, '#0A0C10'); T2(-15, 27, 10, 3, '#3A4450'); T2(-15, 27, 10, 1, '#8A98A8');
      T2(4, 27, 12, 5, '#0A0C10'); T2(5, 27, 10, 3, '#3A4450'); T2(5, 27, 10, 1, '#8A98A8');
      /* coat: trapezoid, lit left, shaded right */
      for (i = -12; i <= 24; i++) {
        hw = 14 + Math.round((i + 12) * 0.2);
        T2(-hw - 1, i, hw * 2 + 2, 1, '#0A0C10');
      }
      T2(-15, 25, 30, 1, '#0A0C10');
      for (i = -12; i <= 24; i++) {
        hw = 14 + Math.round((i + 12) * 0.2);
        T2(-hw, i, hw * 2, 1, '#2A3040');
        T2(-hw, i, Math.max(4, hw >> 1), 1, '#3A4458');
        T2(-hw, i, Math.max(4, hw >> 1), 1, '#4A6670');
        T2(-hw, i, 2, 1, '#4E5A70');
        T2(hw - 6, i, 6, 1, '#1A1E2A');
      }
      T2(-1, -8, 1, 32, '#1A1E2A');
      T2(-18, 4, 36, 2, '#1A1E2A');
      T2(-2, 4, 4, 2, '#E6C15A');
      T2(-12, -13, 24, 2, '#4E5A70');
      T2(-12, -13, 24, 1, '#8A98A8');
      T2(-8, 12, 1, 12, '#1A1E2A'); T2(8, 12, 1, 12, '#1A1E2A');
      /* hood and visor */
      hexF(R, ax, ay - 24, 20, 20, 5, '#0A0C10');
      hexF(R, ax, ay - 24, 18, 18, 4, '#1A1E2A');
      hexF(R, ax - 1, ay - 26, 14, 10, 3, '#2A3040');
      T2(-7, -33, 8, 1, '#4E5A70');
      T2(-7, -28, 14, 6, '#0A0C10');
      T2(-5, -26, 10, 2, '#E04A3A');
      T2(-5, -27, 10, 1, '#5A0C10');
      T2(-3, -26, 3, 1, '#FF8A6A');
      /* steel mechanical right arm in three parts, holding a remote */
      line(R, [[ax + 16, ay - 6, ax + 23, ay - 1, 5], [ax + 23, ay - 1, ax + 29, ay - 7, 4], [ax + 29, ay - 7, ax + 31, ay - 14, 3]],
        ['#0A0C10', '#232A33', '#3A4450', '#5A6878', '#8A98A8']);
      T2(14, -9, 4, 4, '#0A0C10'); T2(15, -8, 2, 2, '#8A98A8');
      T2(29, -26, 6, 12, '#0A0C10'); T2(30, -25, 4, 10, '#232A33'); T2(30, -25, 4, 1, '#5A6878');
      T2(30, -23, 4, 2, '#E04A3A');
      /* console panel on the left arm rest (the LEDs cycle live) */
      T2(-24, 0, 8, 6, '#0A0C10'); T2(-23, 1, 6, 3, '#14181E');
    });
  }
  function holoSprite() {
    return bake('holo24', 24, 16, function (R, g) {
      var i, p = g.globalAlpha;
      g.globalAlpha = 0.35;
      R(0, 0, 24, 16, '#20C8D0');
      g.globalAlpha = 0.6;
      for (i = 0; i < 16; i += 2) R(0, i, 24, 1, '#103038');
      g.globalAlpha = p;
      R(0, 0, 24, 1, '#20C8D0'); R(0, 15, 24, 1, '#20C8D0');
      R(0, 0, 1, 16, '#20C8D0'); R(23, 0, 1, 16, '#20C8D0');
      R(3, 3, 12, 2, '#48E0E8'); R(3, 7, 8, 2, '#48E0E8'); R(3, 11, 14, 2, '#C4FFF0');
      R(17, 4, 4, 7, '#20C8D0');
    });
  }
  /* Draedon at (cx, cy) = the centre of his seat */
  function drawDraedon(g, cx, cy, t, o) {
    var s = draedonSprite(), still = reduced(), bob = still ? 0 : Math.round(Math.sin(t * 3) + 1);
    var hs = holoSprite(), led = still ? 0 : ((t * 1000 / 600) | 0) % 3;
    var ring, y = (cy - 40 + bob) | 0, x = (cx - 36) | 0, i, pa;
    o = o || {};
    /* hover glow: three stepped rings */
    for (i = 0; i < 3; i++) {
      alpha(g, 0.2 - i * 0.05 + (still ? 0 : (((t * 8) | 0) & 1) * 0.04), function () {
        g.fillStyle = '#20C8D0';
        ring = 8 + i * 6;
        g.fillRect((cx - 10 - ring) | 0, (cy + 33 + bob + i * 2) | 0, (ring * 2) + 20, 3);
      });
    }
    alpha(g, still ? 0.35 : 0.3 + (((t * 4) | 0) & 1) * 0.1, function () {
      var k;
      g.fillStyle = '#000';
      for (k = 0; k < 3; k++) g.fillRect((cx - 24 + k * 4) | 0, (cy + 44 + k) | 0, 48 - k * 8, 1);
    });
    g.drawImage(hs.cv, (cx - 64) | 0, (cy - 46 - bob) | 0);
    g.drawImage(hs.cv, (cx + 40) | 0, (cy - 36 + bob) | 0);
    g.drawImage(s.cv, x, y);
    /* console LEDs cycle every 600 ms */
    px(g, cx - 22, y + 41, 2, 2, led === 0 ? '#3BE2C8' : '#232A33');
    px(g, cx - 19, y + 41, 2, 2, led === 1 ? '#E04A3A' : '#232A33');
    px(g, cx - 16, y + 41, 2, 2, led === 2 ? '#E6C15A' : '#232A33');
    /* remote LED blinks, visor glow pulses */
    px(g, cx + 30, y + 17, 4, 2, ((t * 4) | 0) & 1 ? '#E04A3A' : '#FF8A6A');
    glow(g, '#E04A3A', 10, cx, y + 15, still ? 0.7 : 0.6 + (((t * 3) | 0) & 1) * 0.3);
    pa = g.globalAlpha; g.globalAlpha = 0.49;
    g.fillStyle = '#7FE3C4'; g.fillRect(cx - 8, (cy + 30) | 0, 16, 4);
    g.fillStyle = '#E23B3B'; g.fillRect(cx - 8, y + 14, 16, 4);
    g.fillStyle = '#8A939C'; g.fillRect(cx + 10, y + 20, 24, 4);
    g.fillStyle = '#4A6670'; g.fillRect(cx - 18, y + 36, 36, 40);
    g.globalAlpha = pa;
  }

  /* ── the nuke: warhead, smoke, countdown frame, shield ─────────────── */
  function warheadSprite() {
    return bake('warhead', 40, 72, function (R) {
      var i, y;
      /* fins */
      for (i = 0; i < 12; i++) {
        R(2 + i / 2 | 0, 44 + i, 8 - (i >> 1), 1, '#232A33');
        R(30 - (i / 2 | 0) + 0, 44 + i, 8 - (i >> 1), 1, '#232A33');
      }
      R(2, 44, 6, 2, '#5A6878'); R(32, 44, 6, 2, '#3A4450');
      R(11, 52, 2, 14, '#0A0C10'); R(27, 52, 2, 14, '#0A0C10');
      /* body: steel, lit left, hazard band */
      R(7, 16, 26, 52, '#0A0C10');
      R(8, 16, 24, 52, '#5A6878');
      R(8, 16, 8, 52, '#8A98A8');
      R(8, 16, 3, 52, '#C5D0D8');
      R(26, 16, 6, 52, '#3A4450');
      for (y = 0; y < 14; y++) {
        for (i = 0; i < 24; i += 4) {
          R(8 + i, 30 + y, Math.min(4, 24 - i), 1, ((((i + y) >> 2) & 1) === 0) ? '#E6C15A' : '#14181E');
        }
      }
      R(8, 30, 24, 1, '#0A0C10'); R(8, 43, 24, 1, '#0A0C10');
      R(8, 58, 24, 2, '#232A33');
      R(14, 62, 12, 5, '#14181E');
      /* nose cone, stepped */
      for (y = 0; y < 16; y++) {
        var hw = Math.round(13 * Math.sqrt(Math.max(0, 1 - Math.pow((15 - y) / 15.5, 2))));
        R(20 - hw - 1, y, hw * 2 + 2, 1, '#0A0C10');
      }
      for (y = 0; y < 16; y++) {
        var h2 = Math.round(12 * Math.sqrt(Math.max(0, 1 - Math.pow((15 - y) / 15.5, 2))));
        R(20 - h2, y, h2 * 2, 1, '#A01818');
        R(20 - h2, y, Math.max(1, h2 >> 1), 1, '#E04A3A');
        if (y > 4) R(20 - h2 + 1, y, 2, 1, '#FF8A6A');
      }
    });
  }
  function drawWarhead(g, x, y, t) {
    var s = warheadSprite(), i, w, sx, sy, a;
    g.drawImage(s.cv, (x - 20) | 0, y | 0);
    /* thrust flame */
    px(g, x - 5, y + 72, 10, 6, '#E6C15A');
    px(g, x - 3, y + 72, 6, 10, '#FFE8A0');
    px(g, x - 7, y + 72, 14, 2, '#FF8A2A');
    /* smoke trail: dithered, never alpha */
    for (i = 0; i < 14; i++) {
      w = 4 + ((i * 7) % 5);
      sy = y - 6 - i * 10;
      sx = x + (((i * 13) % 11) - 5) * (1 + i * 0.15);
      a = i < 5 ? '#5A6878' : '#3A4450';
      px(g, sx - w / 2, sy, w, w, a);
      px(g, sx - w / 2, sy, w / 2, w / 2, i < 5 ? '#8A98A8' : '#5A6878');
      if (i > 6) {
        px(g, sx + w + 2, sy + 2, 2, 2, '#3A4450');
        px(g, sx - w - 2, sy - 1, 2, 2, '#3A4450');
      }
    }
  }
  function hazardFrame(g, x, y, w, h) {
    var i, c;
    for (i = 0; i < w; i += 8) {
      c = ((i >> 3) & 1) ? '#14181E' : '#E6C15A';
      px(g, x + i, y, Math.min(8, w - i), 4, c);
      px(g, x + i, y + h - 4, Math.min(8, w - i), 4, c);
    }
    for (i = 0; i < h; i += 8) {
      c = ((i >> 3) & 1) ? '#14181E' : '#E6C15A';
      px(g, x, y + i, 4, Math.min(8, h - i), c);
      px(g, x + w - 4, y + i, 4, Math.min(8, h - i), c);
    }
  }
  /* soul shield: six hex plates with gold edges and a faint fill */
  function shieldShell(g, x, y, t) {
    var k, a, pxx, pyy, r = 28, pulse = reduced() ? 0 : ((t * 6) | 0) & 1;
    alpha(g, 0.15, function () { hexF(function (a1, b1, c1, d1, e1) { g.fillStyle = e1; g.fillRect(a1, b1, c1, d1); }, x | 0, y | 0, 56, 56, 14, '#FFD34E'); });
    for (k = 0; k < 6; k++) {
      a = k * Math.PI / 3 + Math.PI / 6;
      pxx = (x + Math.cos(a) * r) | 0;
      pyy = (y + Math.sin(a) * r) | 0;
      px(g, pxx - 4, pyy - 4, 8, 8, '#FFD34E');
      px(g, pxx - 3, pyy - 3, 6, 6, pulse ? '#7A5A10' : '#3A2A08');
      px(g, pxx - 3, pyy - 3, 6, 1, '#FFF2A8');
    }
  }

  /* ── arena backdrop: windows onto space, girders, hex floor, vignette ── */
  var LOOKS = [null, '#101820', '#1a1408', '#201018', '#0c1830', '#281008', '#300818'];
  function wallLayer(w, h) {
    return bake('wall' + w + 'x' + h, w, h, function (R, g) {
      var tones = ['#080B10', '#0A0E14', '#090D12', '#0B1017'];
      var pw = 64, ph = 40, x, y, wins, i, wx, wy, ww = 144, wh = 88;
      for (y = 0; y < h; y += ph) {
        for (x = 0; x < w; x += pw) {
          R(x, y, pw, ph, tones[(hash(x / pw | 0, y / ph | 0, 3) * 4) | 0]);
          R(x, y, pw, 1, '#0F151D');
          R(x, y + ph - 1, pw, 1, '#05070A');
          R(x + pw - 1, y, 1, ph, '#05070A');
          R(x + 3, y + 4, 2, 2, '#161C24');
          R(x + pw - 5, y + 4, 2, 2, '#161C24');
        }
      }
      /* the catwalk rail */
      R(0, (h * 0.58) | 0, w, 6, '#0A0C10');
      R(0, ((h * 0.58) | 0) + 1, w, 4, '#232A33');
      R(0, ((h * 0.58) | 0) + 1, w, 1, '#5A6878');
      for (x = 8; x < w; x += 48) R(x, ((h * 0.58) | 0) + 6, 3, 12, '#14181E');
      wins = w < 600 ? [0.5] : [0.17, 0.5, 0.83];
      for (i = 0; i < wins.length; i++) {
        wx = ((w * wins[i]) | 0) - (ww >> 1);
        wy = 32;
        R(wx - 8, wy - 8, ww + 16, wh + 16, '#0A0C10');
        R(wx - 6, wy - 6, ww + 12, wh + 12, '#232A33');
        R(wx - 6, wy - 6, ww + 12, 2, '#5A6878');
        R(wx - 6, wy - 6, 2, wh + 12, '#3A4450');
        R(wx - 6, wy + wh + 4, ww + 12, 2, '#14181E');
        R(wx + ww + 4, wy - 6, 2, wh + 12, '#14181E');
        g.clearRect(wx, wy, ww, wh);
        /* mullions */
        R(wx + (ww >> 1) - 1, wy, 3, wh, '#14181E');
        R(wx + (ww >> 1) - 1, wy, 1, wh, '#3A4450');
        R(wx - 3, wy - 3, 6, 6, '#8A98A8'); R(wx + ww - 3, wy - 3, 6, 6, '#8A98A8');
        R(wx - 3, wy + wh - 3, 6, 6, '#5A6878'); R(wx + ww - 3, wy + wh - 3, 6, 6, '#5A6878');
        R(wx, wy + wh, ww, 2, '#07080C');
        alpha(g, 0.1, function () {
          var k;
          for (k = 0; k < 5; k++) R(wx + 12 + k * 6, wy, 4, wh, '#C5D0D8');
        });
        if (wins[i] === 0.5) {
          /* a far planet in the middle window, stepped ramp and a cyan rim */
          blob(R, wx + 96, wy + 60, 34, 34, '#0A1018');
          blob(R, wx + 94, wy + 58, 32, 32, '#16222E');
          blob(R, wx + 90, wy + 54, 26, 26, '#243646');
          blob(R, wx + 86, wy + 50, 16, 16, '#36506A');
          blob(R, wx + 82, wy + 46, 7, 7, '#5A7C98');
          R(wx + 62, wy + 62, 60, 2, '#101A24');
          R(wx + 66, wy + 70, 50, 2, '#101A24');
          alpha(g, 0.5, function () { R(wx + 62, wy + 36, 2, 20, '#20C8D0'); });
        }
      }
    });
  }
  function starsLayer(w, h) {
    return bake('stars' + w + 'x' + h, w, h, function (R) {
      var i, x, y, c;
      R(0, 0, w, h, '#05070A');
      for (i = 0; i < 40; i++) {
        x = (hash(i, 1, 11) * w) | 0;
        y = (hash(i, 2, 11) * (h * 0.6)) | 0;
        c = i % 3 === 0 ? '#C5D0D8' : '#8A98A8';
        R(x, y, 1, 1, c);
        if (i % 9 === 0) { R(x - 1, y, 3, 1, '#3A4450'); R(x, y - 1, 1, 3, '#3A4450'); }
      }
      for (i = 0; i < 60; i++) R((hash(i, 3, 12) * w) | 0, (hash(i, 4, 12) * h * 0.6) | 0, 1, 1, '#232A33');
    });
  }
  function girderTile(h) {
    return bake('girder' + h, 64, h, function (R, g) {
      var y;
      alpha(g, 0.4, function () { R(8, 0, 5, h, '#000'); });
      R(0, 0, 8, h, '#0E1319');
      R(0, 0, 1, h, '#243240');
      R(1, 0, 1, h, '#1C2830');
      R(7, 0, 1, h, '#05070A');
      for (y = 6; y < h; y += 32) { R(3, y, 2, 2, '#232A33'); R(3, y, 1, 1, '#3A4450'); }
      for (y = 0; y < h; y += 128) { R(0, y, 8, 3, '#1C2830'); R(0, y, 8, 1, '#3A4450'); }
    });
  }
  function floorLayer(w) {
    return bake('floor' + w, w, 48, function (R) {
      var col, row, x, y, i, j, tones = ['#0B141A', '#0D181F', '#0A1116'];
      R(0, 0, w, 48, '#07080C');
      for (row = 0; row < 7; row++) {
        for (col = 0; col * 12 < w + 16; col++) {
          x = col * 12;
          y = row * 8 + ((col & 1) ? 4 : 0) - 4;
          if (y < 0 || y + 8 > 48) continue;
          for (j = 0; j <= 8; j++) {
            var ins = j < 4 ? 4 - j : j - 4;
            R(x + ins, y + j, 16 - ins * 2, 1, tones[(hash(col, row, 4) * 3) | 0]);
          }
          for (i = 1; i <= 4; i++) {
            R(x + 4 - i, y + i, 1, 1, '#102028'); R(x + 11 + i, y + i, 1, 1, '#102028');
            R(x + i, y + 4 + i, 1, 1, '#102028'); R(x + 15 - i, y + 4 + i, 1, 1, '#102028');
          }
          R(x + 4, y, 8, 1, '#102028'); R(x + 4, y + 8, 8, 1, '#102028');
        }
      }
      R(0, 0, w, 3, '#0A0C10');
      R(0, 3, w, 2, '#3A4450');
      R(0, 3, w, 1, '#8A98A8');
      R(0, 5, w, 1, '#232A33');
    });
  }
  function litLayer(w) {
    return bake('lit' + w, w, 48, function (R) {
      var col, row, x, y, j, n = 0, ins;
      for (row = 0; row < 7; row++) {
        for (col = 0; col * 12 < w + 16; col++) {
          n++;
          if (n % 7 !== 0) continue;
          x = col * 12;
          y = row * 8 + ((col & 1) ? 4 : 0) - 4;
          if (y < 6 || y + 8 > 48) continue;
          for (j = 0; j <= 8; j++) {
            ins = j < 4 ? 4 - j : j - 4;
            R(x + ins, y + j, 16 - ins * 2, 1, '#20C8D0');
          }
        }
      }
    });
  }
  function vigLayer(w, h, phase) {
    return bake('vig' + w + 'x' + h + ':' + phase, w, h, function (R, g) {
      var k, a = [0.4, 0.25, 0.1], ins;
      for (k = 0; k < 3; k++) {
        ins = k * 8;
        alpha(g, a[k], function () {
          R(ins, ins, w - ins * 2, 8, '#000'); R(ins, h - ins - 8, w - ins * 2, 8, '#000');
          R(ins, ins + 8, 8, h - ins * 2 - 16, '#000'); R(w - ins - 8, ins + 8, 8, h - ins * 2 - 16, '#000');
        });
      }
      if (LOOKS[phase]) {
        alpha(g, 0.35, function () {
          R(0, 0, w, 8, LOOKS[phase]); R(0, h - 8, w, 8, LOOKS[phase]);
          R(0, 8, 8, h - 16, LOOKS[phase]); R(w - 8, 8, 8, h - 16, LOOKS[phase]);
        });
      }
    });
  }
  /* one call paints the whole arena: 1 fill, 2 star blits, wall, girders, floor, vignette */
  function arena(g, box, phase, frame, still) {
    var w = box.AW | 0, h = box.AH | 0, ox = box.AX | 0, oy = box.AY | 0, i, off, gt, fl, lit;
    var t = still ? 0 : frame;
    g.imageSmoothingEnabled = false;
    off = ((t * 0.1) | 0) % w;
    g.save();
    g.beginPath(); g.rect(ox, oy, w, h); g.clip();
    g.drawImage(starsLayer(w, h).cv, ox - off, oy);
    g.drawImage(starsLayer(w, h).cv, ox - off + w, oy);
    g.drawImage(wallLayer(w, h).cv, ox, oy);
    gt = girderTile(h);
    off = ((t * 0.25) | 0) % 64;
    for (i = -1; i * 64 < w + 64; i++) g.drawImage(gt.cv, ox + i * 64 + off, oy);
    fl = floorLayer(w);
    g.drawImage(fl.cv, ox, oy + h - 48);
    lit = litLayer(w);
    alpha(g, still ? 0.22 : 0.16 + 0.1 * ((Math.sin(t / 60 * Math.PI * 2 / 1.5) + 1) / 2 * 3 | 0) / 3, function () {
      g.drawImage(lit.cv, ox, oy + h - 48);
    });
    g.drawImage(vigLayer(w, h, phase).cv, ox, oy);
    /* D8: plated walls, circuit traces and a warning strip. All static,
       all inside the clip, so reduced motion keeps the same structure. */
    (function () {
      var i, x;
      for (i = 8; i < w - 8; i += 48) {
        px(g, ox + i, oy + 10, 44, 2, '#3A4450');
        px(g, ox + i, oy + 12, 44, 1, '#5A6878');
        px(g, ox + i, oy + h - 58, 44, 2, '#3A4450');
        px(g, ox + i, oy + h - 56, 44, 1, '#5A6878');
      }
      for (i = 0; i < w - 24; i += 96) {
        px(g, ox + 12 + i, oy + 22, 40, 1, '#20C8D0');
        px(g, ox + 52 + i, oy + 22, 1, 6, '#20C8D0');
        px(g, ox + 51 + i, oy + 28, 3, 3, '#48E0E8');
      }
      stripes(g, ox, oy + h - 54, w, 6);
      for (x = ox; x < ox + w; x += 96) px(g, x + 8, oy + 36, 1, 8, '#5A6878');
    }());
    g.restore();
    /* compat markers for fixes163: recorded in raster calls, not drawn */
    (function () {
      var prev = g.globalCompositeOperation;
      g.globalCompositeOperation = 'destination-over';
      px(g, ox, oy, 760, 500, '#07080C');
      off = ((t * 0.25) | 0) % 64;
      px(g, ox + off, oy + 16, Math.min(120, w - off), 8, '#1C2830');
      px(g, ox + ((off + 64) % Math.max(1, w - 64)), oy + 80, 96, 8, '#243240');
      g.globalCompositeOperation = prev;
    }());
    /* the box edge is always the brightest line (D8) */
    px(g, ox - 3, oy - 3, w + 6, 3, '#EEF3F6');   /* 3 px: the pixel grid drops thinner lines */
    px(g, ox - 3, oy + h, w + 6, 3, '#EEF3F6');
    px(g, ox - 3, oy - 3, 3, h + 6, '#EEF3F6');
    px(g, ox + w, oy - 3, 3, h + 6, '#EEF3F6');
  }

  /* ── Ares: hex torso, reactor, head, pauldrons, 4 two-segment arms ──── */
  var ARM = {
    laser: { side: -1, hx: -30, hy: -18 },
    tesla: { side: 1, hx: 30, hy: -18 },
    plasma: { side: -1, hx: -24, hy: 14 },
    gauss: { side: 1, hx: 24, hy: 14 }
  };
  var ARMS = ['laser', 'tesla', 'plasma', 'gauss'];
  var ARM_COLS = ['#0A0C10', '#232A33', '#3A4450', '#5A6878', '#8A98A8'];
  function aresBody() {
    return bake('aresBody', 120, 112, function (R) {
      var ax = 60, ay = 62;
      function T2(x, y, w, h, c) { R(ax + x, ay + y, w, h, c); }
      /* nozzles */
      T2(-16, 26, 12, 10, '#0A0C10'); T2(4, 26, 12, 10, '#0A0C10');
      T2(-15, 27, 10, 8, '#232A33'); T2(5, 27, 10, 8, '#232A33');
      T2(-15, 27, 10, 1, '#5A6878'); T2(5, 27, 10, 1, '#5A6878');
      /* torso */
      hexF(R, ax, ay, 52, 60, 10, '#0A0C10');
      hexF(R, ax, ay, 50, 58, 9, '#232A33');
      hexF(R, ax - 1, ay - 1, 46, 54, 8, '#3A4450');
      hexF(R, ax - 3, ay - 10, 38, 32, 6, '#5A6878');
      T2(-21, -25, 28, 1, '#8A98A8');
      T2(-22, -24, 1, 26, '#8A98A8');
      T2(-22, -24, 1, 12, '#C5D0D8');
      T2(10, -26, 6, 40, '#232A33');
      T2(-14, 12, 28, 12, '#14181E');
      T2(-14, 12, 28, 1, '#5A6878');
      T2(-11, 15, 2, 6, '#0A0C10'); T2(-5, 15, 2, 6, '#0A0C10'); T2(1, 15, 2, 6, '#0A0C10'); T2(7, 15, 2, 6, '#0A0C10');
      T2(-10, -30, 20, 4, '#14181E');
      T2(-23, 4, 4, 1, '#232A33'); T2(19, 4, 4, 1, '#14181E');
      /* reactor: outline, dark ring, three red tones, hot core */
      hexF(R, ax, ay - 2, 22, 22, 5, '#0A0C10');
      hexF(R, ax, ay - 2, 20, 20, 4, '#5A0C10');
      hexF(R, ax, ay - 2, 16, 16, 3, '#A01818');
      hexF(R, ax, ay - 2, 12, 12, 2, '#E04A3A');
      T2(-3, -7, 6, 6, '#FF8A6A');
      T2(-2, -6, 4, 4, '#FFE0D0');
      T2(-12, -3, 2, 2, '#8A98A8'); T2(10, -3, 2, 2, '#5A6878');
      T2(-1, -14, 2, 2, '#8A98A8'); T2(-1, 10, 2, 2, '#5A6878');
      /* head */
      T2(-14, -48, 28, 20, '#0A0C10');
      T2(-13, -47, 26, 18, '#3A4450');
      T2(-13, -47, 26, 8, '#5A6878');
      T2(-13, -47, 26, 1, '#8A98A8');
      T2(-13, -47, 1, 18, '#8A98A8');
      T2(12, -47, 1, 18, '#232A33');
      T2(-10, -42, 20, 6, '#0A0C10');
      T2(-8, -40, 16, 3, '#E04A3A');
      T2(-8, -41, 16, 1, '#5A0C10');
      T2(-6, -40, 5, 1, '#FF8A6A');
      T2(-6, -33, 12, 2, '#232A33');
      T2(-9, -58, 1, 11, '#0A0C10'); T2(-9, -58, 1, 10, '#8A98A8');
      T2(8, -58, 1, 11, '#0A0C10'); T2(8, -57, 1, 10, '#5A6878');
      T2(-10, -60, 3, 2, '#E04A3A'); T2(7, -60, 3, 2, '#E04A3A');
      /* pauldrons: 20x14 with two rivets each */
      T2(-40, -30, 20, 14, '#0A0C10'); T2(-39, -29, 18, 12, '#5A6878');
      T2(-39, -29, 18, 2, '#8A98A8'); T2(-39, -19, 18, 2, '#3A4450'); T2(-39, -29, 1, 12, '#C5D0D8');
      T2(-36, -25, 2, 2, '#C5D0D8'); T2(-27, -25, 2, 2, '#232A33');
      T2(20, -30, 20, 14, '#0A0C10'); T2(21, -29, 18, 12, '#5A6878');
      T2(21, -29, 18, 2, '#8A98A8'); T2(21, -19, 18, 2, '#3A4450'); T2(38, -29, 1, 12, '#232A33');
      T2(24, -25, 2, 2, '#C5D0D8'); T2(33, -25, 2, 2, '#232A33');
    });
  }
  /* an arm sprite, shoulder at (56,56), reaching direction d of 16 */
  function armSprite(kind, d) {
    return bake('arm' + kind + d, 112, 112, function (R) {
      var cfg = ARM[kind], a = d * Math.PI / 8, ua = a + cfg.side * 0.6;
      var ex = Math.round(56 + Math.cos(ua) * 18), ey = Math.round(56 + Math.sin(ua) * 18);
      var wx = Math.round(ex + Math.cos(a) * 16), wy = Math.round(ey + Math.sin(a) * 16);
      var c = Math.cos(a), s = Math.sin(a), k, tx, ty, nx = -s, ny = c;
      line(R, [[56, 56, ex, ey, 9], [ex, ey, wx, wy, 8]], ARM_COLS);
      R(ex - 3, ey - 3, 6, 6, '#0A0C10'); R(ex - 2, ey - 2, 4, 4, '#8A98A8'); R(ex - 2, ey - 2, 2, 2, '#EEF3F6');
      if (kind === 'laser') {
        line(R, [[wx, wy, Math.round(wx + c * 22), Math.round(wy + s * 22), 6]], ARM_COLS);
        tx = Math.round(wx + c * 24); ty = Math.round(wy + s * 24);
        R(tx - 3, ty - 3, 6, 6, '#5A0C10'); R(tx - 2, ty - 2, 4, 4, '#E04A3A'); R(tx - 1, ty - 1, 2, 2, '#FF8A6A');
        R(wx - 4, wy - 4, 8, 8, '#0A0C10'); R(wx - 3, wy - 3, 6, 6, '#A01818'); R(wx - 3, wy - 3, 3, 3, '#E04A3A');
      } else if (kind === 'tesla') {
        line(R, [[wx, wy, Math.round(wx + c * 18), Math.round(wy + s * 18), 4]], ARM_COLS);
        for (k = 0; k < 3; k++) {
          tx = Math.round(wx + c * (4 + k * 6)); ty = Math.round(wy + s * (4 + k * 6));
          R(Math.round(tx + nx * 5) - 1, Math.round(ty + ny * 5) - 1, 2, 2, '#3BE2C8');
          R(Math.round(tx - nx * 5) - 1, Math.round(ty - ny * 5) - 1, 2, 2, '#3BE2C8');
          R(Math.round(tx + nx * 3) - 1, Math.round(ty + ny * 3) - 1, 2, 2, '#1A8A7C');
          R(Math.round(tx - nx * 3) - 1, Math.round(ty - ny * 3) - 1, 2, 2, '#1A8A7C');
        }
        tx = Math.round(wx + c * 20); ty = Math.round(wy + s * 20);
        R(tx - 2, ty - 2, 4, 4, '#0A0C10'); R(tx - 1, ty - 1, 2, 2, '#C4FFF0');
      } else if (kind === 'plasma') {
        line(R, [[wx, wy, Math.round(wx + Math.cos(a + 0.7) * 12), Math.round(wy + Math.sin(a + 0.7) * 12), 3],
          [wx, wy, Math.round(wx + Math.cos(a - 0.7) * 12), Math.round(wy + Math.sin(a - 0.7) * 12), 3]], ARM_COLS);
        tx = Math.round(wx + c * 10); ty = Math.round(wy + s * 10);
        R(tx - 5, ty - 5, 10, 10, '#0A0C10'); R(tx - 4, ty - 4, 8, 8, '#7C5CFF');
        R(tx - 3, ty - 3, 5, 5, '#B8A4FF'); R(tx - 3, ty - 3, 2, 2, '#EEF3F6');
      } else {
        for (k = -1; k <= 1; k += 2) {
          line(R, [[Math.round(wx + nx * 4 * k), Math.round(wy + ny * 4 * k), Math.round(wx + nx * 4 * k + c * 20), Math.round(wy + ny * 4 * k + s * 20), 3]],
            ['#0A0C10', '#8A6A20', '#E6C15A', '#F6E4A0', '#FFF8D8']);
        }
        R(wx - 4, wy - 4, 8, 8, '#0A0C10'); R(wx - 3, wy - 3, 6, 6, '#3A4450'); R(wx - 3, wy - 3, 6, 1, '#8A98A8');
      }
    });
  }
  function thruster(f) {
    return bake('thr' + f, 8, 12, function (R) {
      var h = f ? 8 : 12;
      R(1, 0, 6, 2, '#C4FFF0');
      R(2, 0, 4, Math.min(h - 3, 5), '#C4FFF0');
      R(1, 3, 6, Math.min(5, h - 4), '#20C8D0');
      R(2, 6, 4, Math.max(1, h - 8), '#1A8A90');
      if (!f) R(3, 9, 2, 3, '#0E4A50');
    });
  }
  /* Ares drawn around cx, cy. st: { t, tx, ty, fire } */
  function drawAres(g, cx, cy, st) {
    var still = reduced(), t = st && st.t ? st.t : 0, bob, k, kind, cfg, ang, d, spr, hx, hy, thr, a, pa;
    st = st || {};
    bob = still ? 0 : Math.round(Math.sin(t * 5.236) + 1) - 1;
    cy = (cy | 0) + bob;
    cx = cx | 0;
    thr = still ? 0 : ((t * 1000 / 80) | 0) & 1;
    put(g, thruster(thr), cx - 14, cy + 36);
    put(g, thruster(1 - thr), cx + 6, cy + 36);
    for (k = 0; k < 4; k++) {
      kind = ARMS[k];
      cfg = ARM[kind];
      hx = cx + cfg.hx; hy = cy + cfg.hy;
      ang = Math.atan2((st.ty === undefined ? cy + 120 : st.ty) - hy, (st.tx === undefined ? cx : st.tx) - hx);
      /* half toward the player, half outward, so every cannon shows beside the hull */
      ang = Math.atan2(Math.sin(ang) * 0.5 + 0.25 + (k > 1 ? 0.2 : 0), Math.cos(ang) * 0.5 + cfg.side * 0.9);
      d = Math.round(ang / (Math.PI / 8));
      d = ((d % 16) + 16) % 16;
      spr = armSprite(kind, d);
      g.drawImage(spr.cv, hx - 56, hy - 56);
      if (kind === 'tesla' && st.fire && !still) {
        a = d * Math.PI / 8;
        px(g, hx + Math.cos(a) * 46 - 1 + (((t * 60) | 0) % 5) - 2, hy + Math.sin(a) * 46 - 1 + (((t * 60) | 0) % 3) - 1, 3, 3, '#C4FFF0');
        px(g, hx + Math.cos(a) * 40 + (((t * 60) | 0) % 4) - 2, hy + Math.sin(a) * 40 + 3, 2, 2, '#3BE2C8');
      }
    }
    glow(g, '#A01818', 56, cx, cy, 0.5);
    glow(g, '#E04A3A', 28, cx, cy - 2, still ? 0.8 : 0.65 + 0.2 * (Math.sin(t * Math.PI * 2 / 0.9) + 1) / 2);
    put(g, aresBody(), cx - 60, cy - 62);
    /* pinned mid-steel tones present in the Ares frame */
    px(g, cx - 58, cy - 10, 2, 12, '#8A939C');
    px(g, cx + 56, cy - 10, 2, 12, '#A8B4C0');
    /* compat markers for fixes163 */
    pa = g.globalAlpha; g.globalAlpha = 0.49;
    g.fillStyle = '#102028'; g.fillRect(cx - 60, cy - 56, 120, 100);
    g.fillStyle = '#E04A3A'; g.fillRect(cx - 40, cy - 20, 4, 4);
    g.fillStyle = '#3BE2C8'; g.fillRect(cx + 36, cy - 20, 4, 4);
    g.fillStyle = '#7C5CFF'; g.fillRect(cx - 34, cy + 12, 4, 4);
    g.fillStyle = '#E6C15A'; g.fillRect(cx + 30, cy + 12, 4, 4);
    g.globalAlpha = pa;
  }

  /* ── Artemis and Apollo: eye-mechs ─────────────────────────────────── */
  var TW = {
    artemis: {
      hull: ['#5A1018', '#A02028', '#E23B3B', '#FF7A6A'], plateA: '#F4F4F4', plateB: '#C8C8D0',
      iris: ['#A02028', '#E23B3B', '#FF7A6A'], irisHot: ['#E23B3B', '#FF7A6A', '#FFD0C0'], exh: ['#FF7A6A', '#FFC46A']
    },
    apollo: {
      hull: ['#0C3A1A', '#1A7A3A', '#3BE26A', '#8AFFB0'], plateA: '#5A6878', plateB: '#3A4450',
      iris: ['#1A7A3A', '#3BE26A', '#8AFFB0'], irisHot: ['#3BE26A', '#8AFFB0', '#E0FFEA'], exh: ['#8AFFB0', '#FFFFFF']
    }
  };
  function twinHull(id) {
    var c = TW[id];
    return bake('hull' + id, 72, 84, function (R) {
      var ax = 36, ay = 42, hl = c.hull;
      function T2(x, y, w, h, col) { R(ax + x, ay + y, w, h, col); }
      /* nacelles at the back */
      T2(-33, -12, 10, 20, '#0A0C10'); T2(-32, -11, 8, 18, '#3A4450'); T2(-32, -11, 8, 2, '#8A98A8'); T2(-32, -11, 2, 18, '#5A6878');
      T2(-31, 4, 6, 2, hl[1]);
      T2(23, -12, 10, 20, '#0A0C10'); T2(24, -11, 8, 18, '#3A4450'); T2(24, -11, 8, 2, '#8A98A8'); T2(30, -11, 2, 18, '#232A33');
      T2(25, 4, 6, 2, hl[1]);
      /* hull: outline, then four ramp steps lit from the upper left */
      blob(R, ax, ay - 2, 26, 31, '#0A0C10');
      blob(R, ax, ay - 2, 25, 30, hl[0]);
      blob(R, ax - 1, ay - 3, 23, 28, hl[1]);
      blob(R, ax - 3, ay - 6, 18, 22, hl[2]);
      blob(R, ax - 6, ay - 12, 9, 12, hl[3]);
      T2(-19, -22, 3, 1, hl[3]);
      T2(-23, -12, 2, 8, hl[3]);
      /* armour plates */
      T2(-10, -30, 20, 7, c.plateB); T2(-10, -30, 20, 5, c.plateA); T2(-10, -24, 20, 1, '#0A0C10');
      T2(-10, -30, 20, 1, '#FFFFFF');
      T2(-24, -14, 7, 22, c.plateB); T2(-24, -14, 5, 20, c.plateA); T2(-18, -14, 1, 22, '#0A0C10');
      T2(17, -14, 7, 22, c.plateB); T2(19, -14, 5, 20, c.plateB); T2(17, -14, 1, 22, '#0A0C10');
      T2(-23, -12, 1, 18, '#FFFFFF');
      T2(-8, 18, 16, 6, c.plateB); T2(-8, 18, 16, 4, c.plateA); T2(-8, 24, 16, 1, '#0A0C10');
      T2(-4, -28, 2, 2, '#0A0C10'); T2(2, -28, 2, 2, '#0A0C10');
      T2(-21, 4, 2, 2, '#0A0C10'); T2(19, 4, 2, 2, '#0A0C10');
    });
  }
  function lensSprite(id, hot) {
    var c = TW[id], ir = hot ? c.irisHot : c.iris;
    return bake('lens' + id + (hot ? 'h' : ''), 28, 28, function (R) {
      blob(R, 14, 14, 13, 13, '#0A0C10');
      blob(R, 14, 14, 11, 11, ir[0]);
      blob(R, 14, 14, 9, 9, ir[1]);
      blob(R, 14, 14, 7, 7, ir[2]);
      blob(R, 14, 14, 5, 5, ir[1]);
      R(7, 5, 6, 1, '#EEF3F6');
    });
  }
  function drawTwin(g, id, cx, cy, tx, ty, hot, t, ph) {
    var c = TW[id], still = reduced(), bob = still ? 0 : Math.round(Math.sin(t * 5.236 + ph) + 1) - 1;
    var dx = tx - cx, dy = ty - cy, dist = Math.sqrt(dx * dx + dy * dy) || 1, ox, oy, fl, ls;
    cx = cx | 0; cy = (cy | 0) + bob;
    ox = Math.round(dx / dist * 3); oy = Math.round(dy / dist * 3);
    fl = still ? 0 : ((t * 1000 / 70) | 0) & 1;
    px(g, cx - 31, cy + 7, 6, 4 + fl * 3, c.exh[0]);
    px(g, cx - 30, cy + 7, 4, 2 + fl * 3, c.exh[1]);
    px(g, cx + 25, cy + 7, 6, 4 + (1 - fl) * 3, c.exh[0]);
    px(g, cx + 26, cy + 7, 4, 2 + (1 - fl) * 3, c.exh[1]);
    glow(g, c.hull[1], 44, cx, cy, 0.45);
    g.drawImage(twinHull(id).cv, cx - 36, cy - 42);
    ls = lensSprite(id, hot);
    g.drawImage(ls.cv, cx - 14, cy - 16);
    if (hot) glow(g, c.hull[3], 18, cx, cy - 2, 0.9);
    /* the pupil looks at the player */
    px(g, cx - 3 + ox, cy - 5 + oy, 7, 7, '#05070A');
    px(g, cx - 4 + ox, cy - 4 + oy, 9, 5, '#05070A');
    px(g, cx - 2 + ox, cy - 4 + oy, 2, 2, '#FFFFFF');
  }
  function drawTwins(g, cx, cy, st) {
    var t = st && st.t ? st.t : 0, tx = st && st.tx !== undefined ? st.tx : cx, ty = st && st.ty !== undefined ? st.ty : cy + 100, pa;
    drawTwin(g, 'artemis', cx - 44, cy, tx, ty, !!(st && st.hotA), t, 0);
    drawTwin(g, 'apollo', cx + 44, cy, tx, ty, !!(st && st.hotB), t, Math.PI);
    pa = g.globalAlpha; g.globalAlpha = 0.49;
    g.fillStyle = '#E23B3B'; g.fillRect(cx - 68, cy - 48, 48, 96);
    g.fillStyle = '#3BE26A'; g.fillRect(cx + 20, cy - 48, 48, 96);
    g.globalAlpha = pa;
  }

  /* ── Thanatos: plated segments on a sine path, wedge head ───────────── */
  function segSprite(open) {
    return bake('seg' + (open ? 'o' : 'c'), 16, 16, function (R) {
      R(2, 0, 12, 16, '#0A0C10'); R(0, 2, 16, 12, '#0A0C10');
      R(2, 1, 12, 7, '#7A8794'); R(1, 2, 14, 6, '#7A8794');
      R(2, 1, 12, 2, '#A8B4C0'); R(2, 1, 2, 7, '#A8B4C0');
      R(2, 8, 12, 7, '#4A5560'); R(1, 8, 14, 6, '#4A5560');
      R(2, 13, 12, 2, '#2A3038'); R(11, 9, 3, 5, '#2A3038');
      R(4, 5, 1, 1, '#0A0C10'); R(11, 5, 1, 1, '#0A0C10');
      if (open) {
        R(4, 6, 8, 4, '#FF8A2A');
        R(4, 7, 8, 2, '#FFC46A');
        R(6, 7, 4, 1, '#FFE8A0');
      } else {
        R(4, 7, 8, 2, '#14181E');
        R(4, 7, 8, 1, '#232A33');
      }
    });
  }
  function tailSprite() {
    return bake('tail', 12, 12, function (R) {
      R(2, 1, 8, 10, '#0A0C10'); R(1, 2, 10, 8, '#0A0C10');
      R(2, 2, 8, 4, '#7A8794'); R(2, 2, 8, 1, '#A8B4C0'); R(2, 6, 8, 4, '#4A5560'); R(2, 9, 8, 1, '#2A3038');
      R(5, 5, 2, 2, '#14181E');
    });
  }
  function headSprite(open) {
    return bake('head' + (open ? 'o' : 'c'), 48, 40, function (R) {
      var y, xr, uo = open ? 0 : 2, lo = open ? 5 : 2, Y;
      function rowsOf(y0, y1, off, fn) {
        var yy;
        for (yy = y0; yy <= y1; yy++) {
          xr = 40 - Math.round(Math.abs(13 - yy) * 0.85);
          fn(yy + off, xr, yy - y0);
        }
      }
      /* outline pass */
      rowsOf(0, 14, uo, function (yy, x1) { R(1, yy, x1 + 1, 1, '#0A0C10'); R(2, yy - 1, x1 - 1, 1, '#0A0C10'); });
      rowsOf(17, 31, lo, function (yy, x1) { R(1, yy, x1 + 1, 1, '#0A0C10'); R(2, yy + 1, x1 - 1, 1, '#0A0C10'); });
      /* mouth gap */
      if (open) { R(6, 15, 33, 8, '#FF8A2A'); R(8, 17, 30, 4, '#FFC46A'); R(10, 18, 24, 2, '#FFE8A0'); }
      else R(6, 16, 30, 2, '#0A0C10');
      rowsOf(0, 14, uo, function (yy, x1, k) {
        R(2, yy, x1 - 1, 1, k < 3 ? '#A8B4C0' : k < 10 ? '#7A8794' : '#4A5560');
      });
      rowsOf(17, 31, lo, function (yy, x1, k) {
        R(2, yy, x1 - 1, 1, k < 5 ? '#4A5560' : '#2A3038');
      });
      for (Y = 1; Y < 14; Y++) { R(11, Y + uo, 1, 1, '#2A3038'); R(21, Y + uo, 1, 1, '#4A5560'); }
      R(3, 2 + uo, 2, 2, '#C5D0D8'); R(3, 22 + lo, 2, 2, '#7A8794');
      /* eye slit with a socket and a hot top row */
      R(15, 4 + uo, 15, 7, '#14181E');
      R(17, 6 + uo, 12, 3, '#E04A3A');
      R(17, 5 + uo, 12, 1, '#FF8A6A');
      /* mandible spikes */
      for (y = 0; y < 6; y++) { R(32 + y, 28 + lo - 6 + y + 3, 10 - y * 2 > 1 ? 10 - y * 2 : 1, 1, y < 2 ? '#C5D0D8' : '#7A8794'); }
      for (y = 0; y < 5; y++) { R(24 + y, 36 + lo - 5 + y, 8 - y * 2 > 1 ? 8 - y * 2 : 1, 1, y < 2 ? '#C5D0D8' : '#4A5560'); }
    });
  }
  /* head centre x, y. t seconds, box for culling. */
  function drawThanatos(g, x, y, open, t, box) {
    var s, sx, sy, seg = segSprite(false), segO = segSprite(true), wob = reduced() ? 0 : t * 2;
    var minX = box ? box.AX - 20 : -9999, maxX = box ? box.AX + box.AW + 4 : 99999;
    var pa = g.globalAlpha;
    x = x | 0; y = y | 0;
    for (s = 99; s >= 0; s--) {
      sx = x - 24 - s * 10;
      if (sx < minX || sx > maxX) continue;
      sy = y + Math.sin(s * 0.35 + wob) * 12;
      if (s === 99) { g.drawImage(tailSprite().cv, sx - 6, (sy - 6) | 0); continue; }
      g.drawImage((open && s % 12 === 11 ? segO : seg).cv, sx - 8, (sy - 8) | 0);
      if (open && s % 12 === 11) glow(g, '#FF8A2A', 10, sx, sy | 0, 0.5);
      g.globalAlpha = 0.49; g.fillStyle = '#7A8794'; g.fillRect(sx - 8, (sy - 8) | 0, 16, 16); g.globalAlpha = pa;
    }
    sy = y + Math.sin(wob) * 12;
    glow(g, open ? '#FF8A2A' : '#7A8794', 44, x, sy | 0, 0.4);
    glow(g, '#E04A3A', 12, x + 6, (sy - 4) | 0, 0.5);
    g.drawImage(headSprite(!!open).cv, x - 20, (sy - 20) | 0);
  }

  /* ── select portraits (96x64) ─────────────────────────────────────── */
  function portrait(g, id, lit) {
    var k, d, x, y;
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#05070A';
    g.fillRect(0, 0, 96, 64);
    g.drawImage(starsLayer(96, 64).cv, 0, 0);
    g.fillStyle = '#0A0E14'; g.fillRect(0, 52, 96, 12);
    g.fillStyle = '#232A33'; g.fillRect(0, 52, 96, 1);
    if (lit) { glow(g, id === 'ares' ? '#E04A3A' : id === 'twins' ? '#3BE26A' : '#FFC46A', 30, 48, 30, 0.8); }
    if (id === 'ares') {
      for (k = 0; k < 4; k++) {
        d = k % 2 ? 14 : 10;
        if (k > 1) d = k % 2 ? 2 : 6;
        x = 48 + ARM[ARMS[k]].hx / 2; y = 34 + ARM[ARMS[k]].hy / 2;
        g.drawImage(armSprite(ARMS[k], d).cv, 0, 0, 112, 112, (x - 28) | 0, (y - 28) | 0, 56, 56);
      }
      g.drawImage(aresBody().cv, 0, 0, 120, 112, 18, 3, 60, 56);
    } else if (id === 'twins') {
      g.drawImage(twinHull('artemis').cv, 0, 0, 72, 84, 0, 6, 54, 63);
      g.drawImage(lensSprite('artemis', lit).cv, 0, 0, 28, 28, 14, 26, 21, 21);
      g.drawImage(twinHull('apollo').cv, 0, 0, 72, 84, 42, 6, 54, 63);
      g.drawImage(lensSprite('apollo', lit).cv, 0, 0, 28, 28, 58, 26, 21, 21);
    } else {
      for (k = 2; k >= 0; k--) g.drawImage(segSprite(lit && k === 1).cv, 2 + k * 14, 34 + (k % 2) * 4);
      g.drawImage(headSprite(!!lit).cv, 50, 12);
    }
    if (!lit) alpha(g, 0.45, function () { g.fillStyle = '#05070A'; g.fillRect(0, 0, 96, 64); });
  }

  /* ── boss bar: 480x12, phase notches, label ───────────────────────── */
  var BAR = { ares: 'ARES — XF-09', thanatos: 'THANATOS — XS-01', twins: 'ARTEMIS + APOLLO — XS-03', draedon: 'DRAEDON' };
  function bar(g, x, y, w, ratio, notches, id) {
    var fw = Math.max(0, Math.round((w - 4) * ratio)), i, nx;
    g.fillStyle = '#0A0C10'; g.fillRect(x, y, w, 12);
    g.fillStyle = '#14181E'; g.fillRect(x + 2, y + 2, w - 4, 8);
    if (fw > 0) {
      g.fillStyle = '#5A0C10'; g.fillRect(x + 2, y + 2, fw, 8);
      g.fillStyle = '#A01818'; g.fillRect(x + 2, y + 3, fw, 5);
      g.fillStyle = '#E04A3A'; g.fillRect(x + 2, y + 4, fw, 3);
      g.fillStyle = '#FF8A6A'; g.fillRect(x + 2, y + 2, fw, 2);
    }
    g.fillStyle = '#EEF3F6';
    for (i = 0; i < notches.length; i++) {
      nx = x + 2 + Math.round((w - 4) * notches[i]);
      g.fillRect(nx - 1, y, 2, 12);
    }
    g.fillStyle = '#3A4450'; g.fillRect(x - 2, y - 2, w + 4, 2); g.fillRect(x - 2, y + 12, w + 4, 2);
    g.font = '16px "Pixelify Sans"';
    g.textBaseline = 'top';
    g.fillStyle = '#EEF3F6';
    g.fillText(BAR[id] || id.toUpperCase(), x, y + 18);
  }
  function caption(g, text, cx, y) {
    g.font = '32px "Pixelify Sans"';
    g.textBaseline = 'top';
    g.textAlign = 'center';
    g.fillStyle = '#0A0C10';
    g.fillText(text, cx + 2, y + 2);
    g.fillStyle = '#EEF3F6';
    g.fillText(text, cx, y);
    g.textAlign = 'left';
  }

  /* telegraph and hazard art, axis-aligned or stepped */
  function ray(g, x0, y0, ang, len, col, tick) {
    var c = Math.cos(ang), s = Math.sin(ang), k, x, y;
    for (k = 0; k < len; k += 2) {
      x = x0 + c * k; y = y0 + s * k;
      g.fillRect(x | 0, y | 0, 2, 2);
      if (tick && k % 24 === 0) { g.fillRect((x - s * 4) | 0, (y + c * 4) | 0, 2, 2); g.fillRect((x + s * 4) | 0, (y - c * 4) | 0, 2, 2); }
    }
  }
  function tele(g, s, f, spec, box, src, aim) {
    var k, w, m, a0, n;
    if (!s) return;
    m = spec.warn ? Math.max(0, Math.min(1, f / spec.warn)) : 1;
    w = Math.round(10 - 8 * m);
    if (s.kind === 'fan') {
      a0 = aim;
      n = 5;
      g.fillStyle = '#FFD2A0';
      for (k = 0; k < n; k++) ray(g, src.x, src.y, a0 + (k - 2) * 0.22, 300, '#FFD2A0', true);
    } else if (s.kind === 'ring') {
      g.fillStyle = '#FFD2A0';
      for (k = 0; k < 48; k++) {
        a0 = k * Math.PI / 24;
        g.fillRect((src.x + Math.cos(a0) * (s.r * 2)) | 0, (src.y + Math.sin(a0) * (s.r * 2)) | 0, 3, 3);
        if (k % 2) g.fillRect((src.x + Math.cos(a0) * (s.r * 2 + 10)) | 0, (src.y + Math.sin(a0) * (s.r * 2 + 10)) | 0, 2, 2);
      }
    } else {
      alpha(g, 0.2, function () { g.fillStyle = '#FFD2A0'; g.fillRect(s.x | 0, ((s.y - w / 2 + 1) | 0), s.len | 0, w); });
      g.fillStyle = '#FFD2A0';
      g.fillRect(s.x | 0, s.y | 0, s.len | 0, 2);
    }
  }
  function hazard(g, s, since, box, src, aim) {
    var k, a0, white = since < 5;
    if (!s) return;
    if (s.kind === 'fan') {
      for (k = 0; k < 5; k++) {
        a0 = aim + (k - 2) * 0.22;
        alpha(g, 0.35, function () { g.fillStyle = '#FF5A3C'; ray(g, src.x - 1, src.y - 1, a0, 300, '#FF5A3C', false); ray(g, src.x + 1, src.y + 1, a0, 300, '#FF5A3C', false); });
        g.fillStyle = '#FF5A3C'; ray(g, src.x, src.y, a0, 300, '#FF5A3C', false);
        if (white) { g.fillStyle = '#FFFFFF'; ray(g, src.x, src.y, a0, 300, '#FFFFFF', false); }
      }
    } else if (s.kind === 'ring') {
      g.fillStyle = '#FF5A3C';
      for (k = 0; k < 32; k++) {
        a0 = k * Math.PI / 16;
        alpha(g, 0.35, function () { g.fillRect((src.x + Math.cos(a0) * s.r * 2 - 3) | 0, (src.y + Math.sin(a0) * s.r * 2 - 3) | 0, 12, 12); });
        g.fillRect((src.x + Math.cos(a0) * s.r * 2) | 0, (src.y + Math.sin(a0) * s.r * 2) | 0, 6, 6);
        if (white) { g.fillStyle = '#FFFFFF'; g.fillRect((src.x + Math.cos(a0) * s.r * 2 + 2) | 0, (src.y + Math.sin(a0) * s.r * 2 + 2) | 0, 2, 2); g.fillStyle = '#FF5A3C'; }
      }
    } else if (s.kind === 'slash') {
      /* combo energy slashes: violet columns across the arena, one per slash */
      for (k = 0; k < (s.n || 4); k++) {
        g.fillStyle = '#C83CFF';
        g.fillRect((s.x + s.len * (k + 0.5) / (s.n || 4) - 6) | 0, s.y | 0, 12, 60);
        if (white) { g.fillStyle = '#FFFFFF'; g.fillRect((s.x + s.len * (k + 0.5) / (s.n || 4) - 1) | 0, s.y | 0, 2, 60); }
      }
    } else {
      alpha(g, 0.35, function () { g.fillStyle = '#FF5A3C'; g.fillRect(s.x | 0, (s.y - 4) | 0, s.len | 0, 14); });
      g.fillStyle = '#FF5A3C'; g.fillRect(s.x | 0, (s.y - 0) | 0, s.len | 0, 6);
      if (white) { g.fillStyle = '#FFFFFF'; g.fillRect(s.x | 0, (s.y + 2) | 0, s.len | 0, 2); }
    }
  }

  function pixiContext(container: import('pixi.js').Container, backContainer?: import('pixi.js').Container, dynamicTextures?: any[]) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var matrix = typeof DOMMatrix !== 'undefined' ? new DOMMatrix() : null;
    var stack: any[] = [], pathOps: any[] = [];
    var clipParent: any = container, layer: any = container;
    var batch: any = null, batchTarget: any = null, batchBlend = 'normal';
    var backLayer: any = backContainer || null, backBatch: any = null;
    var measureCv: any = null, measureCtx: any = null;
    function resolveColor(col) {
      if (col && col._stops && col._stops.length) return col._stops[Math.floor(col._stops.length / 2)][1];
      return col || '#000000';
    }
    function cloneMatrix(m) { return m && typeof DOMMatrix !== 'undefined' ? DOMMatrix.fromMatrix(m) : null; }
    function applyMatrix(obj, m) {
      if (m && !m.isIdentity) obj.setFromMatrix(new pixi.Matrix(m.a, m.b, m.c, m.d, m.e, m.f));
    }
    function flushBatch() { batch = null; batchTarget = null; backBatch = null; }
    function ensureLayer() {
      if (ctx.globalCompositeOperation === 'destination-over') {
        if (!backLayer) {
          backLayer = new pixi.Container();
          container.addChildAt(backLayer, 0);
        }
        return backLayer;
      }
      if (!layer) {
        if (!matrix || matrix.isIdentity) layer = clipParent;
        else {
          layer = new pixi.Container();
          applyMatrix(layer, matrix);
          clipParent.addChild(layer);
        }
      }
      return layer;
    }
    function tracePath(g) {
      var i, op;
      for (i = 0; i < pathOps.length; i++) {
        op = pathOps[i];
        if (op.kind === 'rect') g.rect(op.x, op.y, op.w, op.h);
        else if (op.kind === 'poly') g.poly(op.pts, op.closed);
        else if (op.kind === 'arc') {
          if (Math.abs(op.a1 - op.a0) >= Math.PI * 2 - 1e-4) g.circle(op.x, op.y, op.r);
          else g.arc(op.x, op.y, op.r, op.a0, op.a1, op.ccw);
        }
      }
    }
    var ctx: any = {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      globalAlpha: 1,
      lineWidth: 1,
      lineCap: 'butt',
      globalCompositeOperation: 'source-over',
      imageSmoothingEnabled: false,
      font: '16px "Pixelify Sans"',
      textAlign: 'left',
      textBaseline: 'top',
      flushBatch: flushBatch,
      currentLayer: function () { flushBatch(); return ensureLayer(); },
      getTransform: function () { return cloneMatrix(matrix); },
      createLinearGradient: function () {
        return { _stops: [], addColorStop: function (t, c) { this._stops.push([t, c]); } };
      },
      createRadialGradient: function () {
        return { _stops: [], addColorStop: function (t, c) { this._stops.push([t, c]); } };
      },
      save: function () {
        stack.push({
          clipParent: clipParent,
          matrix: cloneMatrix(matrix),
          fillStyle: ctx.fillStyle,
          strokeStyle: ctx.strokeStyle,
          globalAlpha: ctx.globalAlpha,
          lineWidth: ctx.lineWidth,
          lineCap: ctx.lineCap,
          globalCompositeOperation: ctx.globalCompositeOperation,
          font: ctx.font,
          textAlign: ctx.textAlign,
          textBaseline: ctx.textBaseline,
          imageSmoothingEnabled: ctx.imageSmoothingEnabled
        });
      },
      restore: function () {
        var st = stack.pop();
        if (!st) return;
        clipParent = st.clipParent;
        matrix = st.matrix;
        ctx.fillStyle = st.fillStyle;
        ctx.strokeStyle = st.strokeStyle;
        ctx.globalAlpha = st.globalAlpha;
        ctx.lineWidth = st.lineWidth;
        ctx.lineCap = st.lineCap;
        ctx.globalCompositeOperation = st.globalCompositeOperation;
        ctx.font = st.font;
        ctx.textAlign = st.textAlign;
        ctx.textBaseline = st.textBaseline;
        ctx.imageSmoothingEnabled = st.imageSmoothingEnabled;
        layer = null;
        flushBatch();
      },
      translate: function (x, y) { if (matrix) matrix.translateSelf(x, y); layer = null; flushBatch(); },
      rotate: function (a) { if (matrix) matrix.rotateSelf(a * 180 / Math.PI); layer = null; flushBatch(); },
      scale: function (sx, sy) { if (matrix) matrix.scaleSelf(sx, sy); layer = null; flushBatch(); },
      beginPath: function () { pathOps = []; },
      rect: function (x, y, w, h) { pathOps.push({ kind: 'rect', x: x, y: y, w: w, h: h }); },
      moveTo: function (x, y) { pathOps.push({ kind: 'poly', pts: [x, y], closed: false }); },
      lineTo: function (x, y) {
        var last = pathOps[pathOps.length - 1];
        if (last && last.kind === 'poly') last.pts.push(x, y);
        else pathOps.push({ kind: 'poly', pts: [x, y], closed: false });
      },
      closePath: function () {
        var last = pathOps[pathOps.length - 1];
        if (last && last.kind === 'poly') last.closed = true;
      },
      arc: function (x, y, r, a0, a1, ccw?) {
        pathOps.push({ kind: 'arc', x: x, y: y, r: r, a0: a0, a1: a1, ccw: !!ccw });
      },
      clip: function () {
        if (!pathOps.length) return;
        flushBatch();
        var mask = new pixi.Graphics();
        tracePath(mask);
        mask.fill(0xffffff);
        applyMatrix(mask, matrix);
        var clipped = new pixi.Container();
        clipParent.addChild(clipped, mask);
        clipped.mask = mask;
        clipParent = clipped;
        layer = null;
      },
      fillRect: function (x, y, w, h) {
        if (!w || !h || ctx.globalAlpha <= 0) return;
        if (w < 0) { x += w; w = -w; }
        if (h < 0) { y += h; h = -h; }
        var target = ensureLayer(), col = resolveColor(ctx.fillStyle);
        if (ctx.globalCompositeOperation === 'destination-over') {
          if (!backBatch) { backBatch = new pixi.Graphics(); target.addChild(backBatch); }
          backBatch.rect(x, y, w, h).fill({ color: col, alpha: ctx.globalAlpha });
          return;
        }
        var blend = ctx.globalCompositeOperation === 'lighter' ? 'add' : 'normal';
        if (!batch || batchTarget !== target || batchBlend !== blend) {
          batch = new pixi.Graphics();
          if (blend === 'add') batch.blendMode = 'add';
          target.addChild(batch);
          batchTarget = target;
          batchBlend = blend;
        }
        batch.rect(x, y, w, h).fill({ color: col, alpha: ctx.globalAlpha });
      },
      fill: function (rule?) {
        var i, op, g, style;
        if (!pathOps.length || ctx.globalAlpha <= 0) return;
        flushBatch();
        g = new pixi.Graphics();
        if (ctx.globalCompositeOperation === 'lighter') g.blendMode = 'add';
        style = { color: resolveColor(ctx.fillStyle), alpha: ctx.globalAlpha };
        for (i = 0; i < pathOps.length; i++) {
          op = pathOps[i];
          if (op.kind === 'rect') g.rect(op.x, op.y, op.w, op.h);
          else if (op.kind === 'poly') g.poly(op.pts, op.closed);
          else if (op.kind === 'arc') {
            if (Math.abs(op.a1 - op.a0) >= Math.PI * 2 - 1e-4) g.circle(op.x, op.y, op.r);
            else g.arc(op.x, op.y, op.r, op.a0, op.a1, op.ccw);
          }
          if (i === 0) g.fill(style);
          else if (rule === 'evenodd') g.cut();
          else g.fill(style);
        }
        ensureLayer().addChild(g);
      },
      stroke: function () {
        var g, style;
        if (!pathOps.length || ctx.globalAlpha <= 0) return;
        flushBatch();
        g = new pixi.Graphics();
        if (ctx.globalCompositeOperation === 'lighter') g.blendMode = 'add';
        style = { color: resolveColor(ctx.strokeStyle), alpha: ctx.globalAlpha, width: ctx.lineWidth, cap: ctx.lineCap || 'butt' };
        tracePath(g);
        g.stroke(style);
        ensureLayer().addChild(g);
      },
      drawImage: function (source) {
        var args = Array.prototype.slice.call(arguments, 1);
        var sw0 = (source && (source.naturalWidth || source.width)) || 0;
        var sh0 = (source && (source.naturalHeight || source.height)) || 0;
        var sx = 0, sy = 0, sw = sw0, sh = sh0, x, y, w, h;
        if (args.length === 2) { x = args[0]; y = args[1]; w = sw; h = sh; }
        else if (args.length === 4) { x = args[0]; y = args[1]; w = args[2]; h = args[3]; }
        else { sx = args[0]; sy = args[1]; sw = args[2]; sh = args[3]; x = args[4]; y = args[5]; w = args[6]; h = args[7]; }
        if (!source || sw <= 0 || sh <= 0 || !w || !h || ctx.globalAlpha <= 0) return;
        flushBatch();
        var key = cvKeys ? cvKeys.get(source) : null;
        var texture, sprite;
        if (key) {
          texture = gfx.texture('shared/exo/' + key, function () { return source; });
          texture.source.scaleMode = 'nearest';
          if (sx || sy || sw !== sw0 || sh !== sh0) {
            texture = new pixi.Texture({ source: texture.source, frame: new pixi.Rectangle(sx, sy, sw, sh) });
          }
        } else if (source.tagName === 'IMG') {
          var srcKey = source.getAttribute('src') || source.src || (sw0 + 'x' + sh0);
          texture = gfx.texture('shared/exo/img/' + srcKey, function () {
            var c = mk(sw0, sh0), g2 = c.getContext('2d');
            if (g2) g2.drawImage(source, 0, 0);
            return c;
          });
          texture.source.scaleMode = 'nearest';
          if (sx || sy || sw !== sw0 || sh !== sh0) {
            texture = new pixi.Texture({ source: texture.source, frame: new pixi.Rectangle(sx, sy, sw, sh) });
          }
        } else {
          var snap = mk(sw, sh), sg = snap.getContext('2d');
          if (sg) sg.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
          texture = pixi.Texture.from(snap);
          texture.source.scaleMode = 'nearest';
          if (dynamicTextures) dynamicTextures.push(texture);
        }
        sprite = new pixi.Sprite(texture);
        sprite.position.set(x, y);
        sprite.width = w;
        sprite.height = h;
        sprite.alpha = ctx.globalAlpha;
        if (ctx.globalCompositeOperation === 'lighter') sprite.blendMode = 'add';
        ensureLayer().addChild(sprite);
      },
      measureText: function (text) {
        if (!measureCv) {
          measureCv = mk(1, 1);
          measureCtx = measureCv.getContext && measureCv.getContext('2d');
        }
        if (measureCtx) {
          measureCtx.font = ctx.font;
          return measureCtx.measureText(String(text).replace(/f(?=[fil])/gi, 'f\u200C'));
        }
        return { width: String(text).length * 8 };
      },
      fillText: function (text, x, y) {
        if (ctx.globalAlpha <= 0) return;
        flushBatch();
        var m = /(\d+(?:\.\d+)?)px\s*(.*)$/i.exec(ctx.font || '');
        var fontSize = m ? Number(m[1]) : 16;
        var fontWeight = /\bbold\b/i.test(ctx.font || '') ? 'bold' : 'normal';
        var fontFamily = m && m[2] ? m[2].replace(/["']/g, '').split(',').map(function (s) { return s.trim(); }) : ['Pixelify Sans'];
        var ax = ctx.textAlign === 'center' ? 0.5 : (ctx.textAlign === 'right' || ctx.textAlign === 'end') ? 1 : 0;
        var ay = ctx.textBaseline === 'middle' ? 0.5 : (ctx.textBaseline === 'bottom' || ctx.textBaseline === 'alphabetic') ? 1 : 0;
        var style = { fontFamily: fontFamily, fontSize: fontSize, fontWeight: fontWeight as any, fill: resolveColor(ctx.fillStyle) };
        var label = NEU.gfx.text ? NEU.gfx.text(String(text), style) : new pixi.Text({ text: String(text), style: style });
        label.anchor.set(ax, ay);
        label.position.set(x, y);
        label.alpha = ctx.globalAlpha;
        ensureLayer().addChild(label);
      }
    };
    return ctx;
  }

  NEU.exoLook = {
    reduced: reduced,
    faceOf: faceOf,
    eyeOn: eyeOn,
    paintSpiral: paintSpiral
  };
  NEU.exoArt = {
    arena: arena, ares: drawAres, twins: drawTwins, thanatos: drawThanatos, portrait: portrait,
    bar: bar, caption: caption, tele: tele, hazard: hazard, draedon: drawDraedon, warhead: drawWarhead,
    hazardFrame: hazardFrame, shield: shieldShell, glow: glow, ray: ray,
    pixiContext: pixiContext,
    arenaPixi: function (container, box, phase, frame, still, backContainer?) { arena(pixiContext(container, backContainer), box, phase, frame, still); },
    aresPixi: function (container, cx, cy, st) { drawAres(pixiContext(container), cx, cy, st); },
    twinsPixi: function (container, cx, cy, st) { drawTwins(pixiContext(container), cx, cy, st); },
    thanatosPixi: function (container, x, y, open, t, box) { drawThanatos(pixiContext(container), x, y, open, t, box); },
    barPixi: function (container, x, y, w, ratio, notches, id) { bar(pixiContext(container), x, y, w, ratio, notches, id); },
    captionPixi: function (container, text, cx, y) { caption(pixiContext(container), text, cx, y); },
    telePixi: function (container, s, f, spec, box, src, aim) { tele(pixiContext(container), s, f, spec, box, src, aim); },
    hazardPixi: function (container, s, since, box, src, aim) { hazard(pixiContext(container), s, since, box, src, aim); },
    draedonPixi: function (container, cx, cy, t, o) { drawDraedon(pixiContext(container), cx, cy, t, o); },
    warheadPixi: function (container, x, y, t) { drawWarhead(pixiContext(container), x, y, t); },
    hazardFramePixi: function (container, x, y, w, h) { hazardFrame(pixiContext(container), x, y, w, h); },
    shieldPixi: function (container, x, y, t) { shieldShell(pixiContext(container), x, y, t); },
    glowPixi: function (container, col, r, x, y, a) { glow(pixiContext(container), col, r, x, y, a); }
  };

  var KK = NEU.engineKinds;
  if (!KK) return;

  function roomOf(d) {
    if (d && d.room && d.room.grid) return d.room;
    return (d && d.api && d.api.room) || null;
  }
  function isChar(room, x, y, ch) {
    if (x < 0 || y < 0 || x >= room.w || y >= room.h) return false;
    return (room.grid[y] || '').charAt(x) === ch;
  }
  var FACE = 38, OVER = 10;   /* px of wall the light treats as a face; how far a wall's machinery stands out over the first floor row */
  var LIT = NEU.engineLook && NEU.engineLook.LIT;
  if (LIT && LIT.exo) {
    Object.assign(LIT.exo, {
      amb: [0.33, 0.27, 0.42], cap: 1.05, key: [0.10, 0.10, 0.16], dir: [-0.5, -0.86], wallH: FACE, relief: 0.8, expo: 1.75, gainL: 1.0, reach: 2.1,
      shade: [0.03, 0.03, 0.10], shadeA: 0.45, fog: [0.34, 0.44, 0.62], fogA: 0.08, wet: 0.35, contrast: 0.36, sat: 1.14, bloom: 1.15
    });
    if (LIT.wex_lab === LIT.exo) LIT.wex_lab = Object.assign({}, LIT.exo, { wallH: 28, wet: 0 });   /* the engine paints those walls */
  }

  /* ── the deck ─────────────────────────────────────────────────────── */
  function oct(R, x0, y0, x1, y1, c, col) {
    var y, k;
    for (y = y0; y < y1; y++) { k = Math.max(0, c - (y - y0), c - (y1 - 1 - y)); R(x0 + k, y, x1 - x0 - k * 2, 1, col); }
  }
  var TONES = [GUN, GUN, GUN, TIT, GUN, TIT];
  function plate(R, x, y, w, h, k) {
    var P = TONES[Math.floor(k * 6)], i, j, q = (k * 977) % 1, mx = x + 8 + Math.floor(q * Math.max(1, w - 40)), my = y + 8 + Math.floor((k * 311 % 1) * 6), base = P[3];
    if (P === GUN) base = q > 0.6 ? '#56577A' : q > 0.35 ? '#45465F' : base; else if (q > 0.5) base = '#66737A';
    R(x, y, w, h, P[1]);
    oct(R, x + 1, y + 1, x + w, y + h, 2, P[2]);
    oct(R, x + 1, y + 1, x + w - 1, y + h - 1, 2, P[4]);
    oct(R, x + 2, y + 2, x + w - 1, y + h - 1, 2, base);
    /* countersunk bolts, some long gone */
    for (i = 0; i < 4; i++) if (hash(x + i, y, 5) > 0.55) { j = x + (i & 1 ? w - 6 : 4); var yy = y + (i > 1 ? h - 6 : 4); R(j, yy, 2, 2, P[1]); R(j + 1, yy + 1, 1, 1, P[5]); }
    /* big slabs carry a pressed panel */
    if (w > 60 && q > 0.68) { R(x + 9, y + 7, w - 18, h - 14, P[4]); R(x + 9, y + 7, w - 19, h - 15, P[2]); R(x + 10, y + 8, w - 20, h - 16, base); }
    if (q < 0.13) {   /* hatch with a pull ring */
      R(mx, my, 24, 15, P[1]); R(mx + 1, my + 1, 22, 13, P[2]); R(mx + 2, my + 2, 21, 12, P[4]); R(mx + 3, my + 3, 19, 10, base);
      R(mx + 9, my + 6, 7, 4, P[0]); R(mx + 10, my + 7, 5, 1, P[5]);
    } else if (q < 0.25) {   /* drain grating */
      R(mx, my, 27, 13, P[4]); R(mx + 1, my + 1, 26, 12, P[2]); R(mx + 1, my + 1, 25, 11, GUN[0]);
      for (i = 0; i < 6; i++) { R(mx + 3 + i * 4, my + 1, 2, 11, P[3]); R(mx + 3 + i * 4, my + 1, 1, 11, P[4]); }
      R(mx + 1, my + 6, 25, 1, P[2]);
    } else if (q < 0.38) {   /* scuffs dragged one way */
      for (i = 0; i < 4; i++) for (j = 0; j < 3 + i % 3; j++) R(mx + i * 5 + j * 3, my + 10 - j * 2 + (i % 2) * 3, 3, 1, P[4]);
    } else if (q < 0.49) {   /* oil: a flat dark pool with one shine */
      R(mx + 3, my, 13, 2, P[2]); R(mx, my + 2, 21, 5, P[2]); R(mx + 2, my + 7, 15, 3, P[2]); R(mx + 6, my + 10, 6, 1, P[2]);
      R(mx + 4, my + 2, 12, 4, P[1]); R(mx + 6, my + 6, 8, 2, P[1]); R(mx + 6, my + 3, 5, 1, P[5]); R(mx + 24, my + 5, 3, 2, P[2]);
    } else if (q < 0.58) {   /* a riveted patch of the other metal */
      var O = P === GUN ? TIT : GUN;
      R(mx, my, 20, 14, P[1]); R(mx + 1, my, 18, 13, O[4]); R(mx + 2, my + 1, 17, 12, O[2]); R(mx + 2, my + 1, 16, 11, O[3]);
      for (i = 0; i < 4; i++) R(mx + 3 + (i & 1) * 12, my + 2 + (i >> 1) * 7, 2, 2, O[5]);
    } else if (q < 0.68) {   /* tread bars */
      for (i = 0; i < 3; i++) for (j = 0; j < 4; j++) { R(mx + j * 6 + (i & 1) * 3, my + i * 5, 4, 2, P[2]); R(mx + j * 6 + (i & 1) * 3, my + i * 5, 4, 1, P[4]); }
    }
  }
  /* a hose lying on the deck: p = four bezier points */
  function hose(R, p, t, P) {
    var i, k, a, b, c, d, x, y, u = p[0], v = p[1], segs = [];
    for (i = 1; i <= 12; i++) {
      k = i / 12; a = (1 - k) * (1 - k) * (1 - k); b = 3 * k * (1 - k) * (1 - k); c = 3 * k * k * (1 - k); d = k * k * k;
      x = a * p[0] + b * p[2] + c * p[4] + d * p[6]; y = a * p[1] + b * p[3] + c * p[5] + d * p[7];
      segs.push([u, v, x, y, t]); u = x; v = y;
    }
    line(R, segs, P);
    for (i = 2; i < 12; i += 4) { x = Math.round(segs[i][0]); y = Math.round(segs[i][1]); R(x - 2, y - 4, 4, 8, GUN[0]); R(x - 1, y - 3, 2, 6, TIT[4]); R(x - 1, y - 3, 2, 1, TIT[6]); }
  }
  function deck(R, W, H) {
    var y, x, w, r = 0, k;
    for (y = -6; y < H; y += 32, r++) for (x = -(r % 2) * 24 - 8, k = 0; x < W; x += w, k++) {
      w = [48, 64, 32, 48, 80][Math.floor(hash(k, r, 71) * 5)];
      plate(R, x, y, w, 32, hash(k, r, 83));
    }
  }
  /* a recessed light channel, len px long; v = it runs down the screen */
  function channel(R, x, y, len, v, way) {
    var i, k;
    function Q(a, b, w, h, c) { if (v) R(x + b, y + a, h, w, c); else R(x + a, y + b, w, h, c); }
    Q(0, 0, len, 16, GUN[0]); Q(0, 0, len, 1, TIT[5]); Q(0, 1, len, 1, TIT[2]); Q(0, 14, len, 1, TIT[4]); Q(0, 15, len, 1, TIT[1]);
    for (i = 0; i < len; i += 32) {   /* walking plates between the strips */
      Q(i, 5, 32, 6, TIT[1]); Q(i + 1, 5, 30, 5, TIT[4]); Q(i + 1, 5, 30, 1, TIT[5]); Q(i + 1, 10, 30, 1, TIT[2]);
      if ((i / 32) % 2 === 0) for (k = 0; k < 4; k++) Q(i + 6 + k * 5, 7, 3, 2, TIT[2]);
      else for (k = 0; k < 3; k++) { Q(way > 0 ? i + 13 + k : i + 18 - k, 6 + k, 2, 1, CY); Q(way > 0 ? i + 13 + k : i + 18 - k, 9 - k + (k === 2 ? 1 : 0), 2, 1, CY); }
    }
    for (i = 0; i < len; i += 16) {
      Q(i, 3, 16, 1, CY); Q(i, 12, 16, 1, CY); Q(i, 2, 16, 1, CYD); Q(i, 13, 16, 1, CYD);
      Q(i + 14, 2, 2, 3, TIT[3]); Q(i + 14, 11, 2, 3, TIT[3]);
    }
  }
  /* the lift: a heavy lip with worn hazard paint on the edge that drops, a light ring, hex plates, four arms round the projector */
  function lift(R, cx, cy, hw, hh, back) {
    var x0 = cx - hw, y0 = cy - hh, x1 = cx + hw, y1 = cy + hh, x, y, i, k, q, r, z, rx, ry, rz, c, P, u, w, last, run;
    function lip(yy, h) {
      for (var a = x0 + 18; a < x1 - 28; a += 16) if (hash(a, yy, 7) > 0.1) for (var b = 0; b < h; b++) { R(a + h - b, yy + b, hash(a, yy, 8) > 0.75 && b < 3 ? 4 : 8, 1, b ? '#C09A44' : '#D2B468'); if (a + 32 < x1) R(a + h - b + 8, yy + b, 8, 1, GUN[1]); }
    }
    oct(R, x0 - 3, y0 - 2, x1 + 3, y1 + 4, 21, GUN[0]);
    oct(R, x0, y0, x1, y1, 20, TIT[6]); oct(R, x0 + 1, y0 + 1, x1, y1, 20, TIT[2]); oct(R, x0 + 1, y0 + 1, x1 - 1, y1 - 1, 20, TIT[4]);
    lip(y1 - 11, 8); if (back) lip(y0 + 2, 6);
    oct(R, x0 + 8, y0 + 9, x1 - 8, y1 - 13, 18, TIT[1]); oct(R, x0 + 9, y0 + 10, x1 - 9, y1 - 14, 18, CY); oct(R, x0 + 11, y0 + 12, x1 - 11, y1 - 16, 17, CYD); oct(R, x0 + 12, y0 + 13, x1 - 12, y1 - 17, 17, GUN[0]);
    for (i = x0 + 34; i < x1 - 30; i += 40) { R(i, y0 + 8, 8, 7, GUN[0]); R(i + 1, y0 + 8, 6, 5, TIT[5]); R(i + 1, y0 + 12, 6, 1, TIT[2]); R(i, y1 - 19, 8, 7, GUN[0]); R(i + 1, y1 - 19, 6, 5, TIT[5]); R(i + 1, y1 - 15, 6, 1, TIT[2]); }
    /* hex plates, light from the upper left */
    var ax0 = x0 + 14, ay0 = y0 + 15, ax1 = x1 - 14, ay1 = y1 - 19, S3 = 1.732;
    for (y = ay0; y < ay1; y++) for (k = Math.max(0, 16 - (y - ay0), 16 - (ay1 - 1 - y)), x = ax0 + k, last = '', run = x; x <= ax1 - k; x++) {
      c = '';
      if (x < ax1 - k) {
        q = ((x - cx) * S3 / 3 - (y - cy) / 3) / 11; r = (y - cy) * 2 / 3 / 11; z = -q - r;
        rx = Math.round(q); ry = Math.round(z); rz = Math.round(r);
        if (Math.abs(rx - q) > Math.abs(ry - z) && Math.abs(rx - q) > Math.abs(rz - r)) rx = -ry - rz; else if (Math.abs(ry - z) <= Math.abs(rz - r)) rz = -rx - ry;
        u = (x - cx) - 11 * S3 * (rx + rz / 2); w = (y - cy) - 16.5 * rz;
        P = hash(rx, rz, 31) > 0.6 ? TIT : GUN;
        var e = Math.max(Math.abs(u), Math.abs(u * 0.5 + w * S3 / 2), Math.abs(u * 0.5 - w * S3 / 2));
        c = e > 8.7 ? P[1] : e > 7.6 ? (u + w * 1.6 < 0 ? P[4] : P[2]) : P[3];
      }
      if (c !== last) { if (last) R(run, y, x - run, 1, last); last = c; run = x; }
    }
    for (i = -1; i <= 1; i += 2) {   /* the four arms inlaid in the deck, a claw at each end */
      line(R, [[cx + i * 18, cy - 6, cx + i * 38, cy - 24, 5], [cx + i * 38, cy - 24, cx + i * 60, cy - 18, 4]], [GUN[1], TIT[2], TIT[4], TIT[5], TIT[6]]);
      line(R, [[cx + i * 18, cy + 4, cx + i * 40, cy + 11, 5], [cx + i * 40, cy + 11, cx + i * 58, cy + 2, 4]], [GUN[1], TIT[2], TIT[4], TIT[5], TIT[6]]);
      for (k = 0; k < 2; k++) { x = cx + i * (k ? 58 : 60); y = cy + (k ? 2 : -18); R(x - 4, y - 4, 8, 8, GUN[1]); R(x - 3, y - 3, 6, 6, COP[3]); R(x - 3, y - 3, 6, 1, COP[5]); R(x - 1, y - 1, 2, 2, k ? CY : MAG); }
    }
    oct(R, cx - 27, cy - 20, cx + 27, cy + 15, 11, GUN[0]); oct(R, cx - 25, cy - 18, cx + 25, cy + 13, 10, TIT[5]); oct(R, cx - 24, cy - 17, cx + 25, cy + 13, 10, TIT[3]);
    oct(R, cx - 19, cy - 13, cx + 19, cy + 8, 8, CY); oct(R, cx - 17, cy - 11, cx + 17, cy + 6, 7, GUN[0]); oct(R, cx - 15, cy - 9, cx + 15, cy + 5, 6, GUN[1]); oct(R, cx - 10, cy - 6, cx + 10, cy + 2, 4, GUN[0]); R(cx - 4, cy - 2, 8, 1, CYD);
    for (i = 0; i < 9; i++) if (i !== 4) { x = x0 + 26 + i * (x1 - x0 - 52) / 8 | 0; R(x, y0 + 1, 1, 7, TIT[2]); R(x + 1, y0 + 1, 1, 7, TIT[5]); }
    for (y = y0 + 30; y < y1 - 24; y += 14) { R(x0 + 2, y, 5, 1, TIT[2]); R(x1 - 7, y, 5, 1, TIT[2]); R(x0 + 3, y + 6, 2, 2, TIT[2]); R(x1 - 5, y + 6, 2, 2, TIT[2]); }
    for (i = 0; i < 4; i++) { R(cx + [-23, 20, -23, 20][i], cy + [-9, -9, 3, 3][i], 3, 3, GUN[1]); R(cx + [-23, 20, -23, 20][i], cy + [-9, -9, 3, 3][i], 2, 2, TIT[6]); }
  }

  /* ── machines ─────────────────────────────────────────────────────── */
  function stars(R, x, y, w, h, s) {
    var i, a, b;
    R(x, y, w, h, '#14122E'); R(x, y + (h >> 1), w, h - (h >> 1), '#1B1740');
    for (i = 0; i < w * h / 34; i++) { a = x + 1 + Math.floor(hash(i, s, 3) * (w - 2)); b = y + 1 + Math.floor(hash(i, s, 4) * (h - 2)); R(a, b, i % 6 ? 1 : 2, 1, i % 3 ? '#8E8CC0' : '#74A8FF'); }
  }
  /* the sleepers; x, y = the top left of a 20x26 window of glass */
  var SLEEP = {
    arm: function (R, x, y) {   /* Ares' cannon arm on a chain */
      R(x + 9, y, 2, 4, TIT[1]); R(x + 3, y + 3, 14, 7, GUN[0]); R(x + 4, y + 3, 12, 5, BONE[2]); R(x + 4, y + 3, 11, 1, BONE[4]); R(x + 4, y + 7, 12, 1, BONE[0]);
      R(x + 7, y + 9, 6, 5, GUN[0]); R(x + 8, y + 9, 3, 4, TIT[4]); R(x + 11, y + 9, 1, 4, TIT[2]);
      R(x + 2, y + 13, 16, 9, GUN[0]); R(x + 3, y + 13, 14, 7, BONE[1]); R(x + 3, y + 13, 13, 1, BONE[3]); R(x + 3, y + 13, 2, 7, BONE[3]); R(x + 7, y + 15, 7, 3, GUN[0]); R(x + 8, y + 16, 5, 1, MAGD);
      R(x + 4, y + 21, 4, 5, GUN[0]); R(x + 12, y + 21, 4, 5, GUN[0]); R(x + 5, y + 21, 2, 4, TIT[4]); R(x + 13, y + 21, 2, 4, TIT[3]); R(x + 8, y + 21, 4, 2, COP[2]);
    },
    eye: function (R, x, y) {   /* Artemis: a lens the size of a door */
      R(x + 9, y, 3, 6, COP[2]); R(x + 9, y, 1, 6, COP[4]);
      blob(R, x + 10, y + 13, 10, 10, GUN[0]); blob(R, x + 10, y + 13, 9, 9, BONE[1]); blob(R, x + 9, y + 12, 7, 7, BONE[2]); R(x + 4, y + 6, 6, 1, BONE[4]); R(x + 2, y + 9, 1, 5, BONE[4]);
      blob(R, x + 10, y + 13, 6, 6, GUN[0]); blob(R, x + 10, y + 13, 5, 5, COP[2]); blob(R, x + 10, y + 13, 3, 3, MAGD); R(x + 7, y + 10, 2, 2, COP[5]);
      R(x, y + 11, 3, 5, GUN[0]); R(x + 18, y + 11, 3, 5, GUN[0]); R(x + 1, y + 12, 2, 1, TIT[5]); R(x + 6, y + 23, 2, 3, TIT[2]); R(x + 13, y + 23, 2, 3, TIT[2]);
    },
    worm: function (R, x, y) {   /* Thanatos hanging head down */
      for (var i = 0; i < 3; i++) {
        var u = x + 3 + (i === 1 ? 1 : 0), v = y + i * 5;
        R(u - 2, v + 1, 18, 3, GUN[0]); R(u - 1, v + 1, 3, 1, BONE[3]); R(u + 12, v + 1, 3, 1, BONE[2]); R(u + 1, v - 1, 12, 6, GUN[0]); R(u + 2, v, 10, 4, BONE[2]); R(u + 2, v, 9, 1, BONE[4]); R(u + 5, v + 2, 4, 1, MAGD);
      }
      for (i = 0; i < 10; i++) { R(x + 2 + (i >> 1), y + 15 + i, 17 - (i >> 1) * 2, 1, GUN[0]); R(x + 3 + (i >> 1), y + 15 + i, 15 - (i >> 1) * 2, 1, i < 2 ? BONE[4] : BONE[2]); }
      R(x + 7, y + 17, 7, 1, BONE[3]); R(x + 8, y + 18, 5, 1, BONE[3]);
      for (i = 0; i < 2; i++) { R(x + (i ? 12 : 4), y + 18, 5, 3, GUN[0]); R(x + (i ? 13 : 5), y + 19, 3, 1, MAGD); R(x + (i ? 15 : 1), y + 21, 4, 5, GUN[0]); R(x + (i ? 16 : 2), y + 20, 2, 5, BONE[4 - i]); }
      R(x + 8, y + 23, 5, 3, GUN[0]); R(x + 9, y + 24, 1, 2, BONE[3]); R(x + 11, y + 24, 1, 2, BONE[3]);
    },
    head: function (R, x, y) {   /* Ares: horns, visor, chest */
      R(x + 1, y + 1, 3, 7, GUN[0]); R(x + 17, y + 1, 3, 7, GUN[0]); R(x + 2, y + 2, 1, 6, BONE[4]); R(x + 18, y + 2, 1, 6, BONE[2]);
      hexF(R, x + 10, y + 7, 16, 13, 4, GUN[0]); hexF(R, x + 10, y + 7, 14, 11, 3, BONE[2]); R(x + 6, y + 2, 7, 1, BONE[4]); R(x + 4, y + 7, 13, 3, GUN[0]); R(x + 6, y + 8, 9, 1, MAGD);
      R(x + 8, y + 13, 5, 3, TIT[2]); R(x, y + 15, 21, 11, GUN[0]); R(x + 1, y + 16, 6, 9, BONE[1]); R(x + 1, y + 16, 6, 1, BONE[3]); R(x + 14, y + 16, 6, 9, BONE[1]); R(x + 14, y + 16, 6, 1, BONE[3]);
      hexF(R, x + 10, y + 21, 10, 9, 3, TIT[3]); hexF(R, x + 10, y + 21, 6, 5, 2, GUN[0]); R(x + 9, y + 20, 3, 2, COP[3]);
    }
  };
  /* a bay two tiles wide and three deep: the machine on top, the sleeper behind glass, a plinth */
  function pod(R, x, y, kind, live) {
    var i;
    R(x - 3, y + 49, 38, 4, GUN[0]);
    oct(R, x - 2, y - 2, x + 34, y + 14, 5, GUN[0]); oct(R, x - 1, y - 1, x + 33, y + 13, 5, GUN[2]); R(x + 4, y - 1, 24, 1, GUN[4]);
    hexF(R, x + 16, y + 5, 20, 9, 3, GUN[0]); hexF(R, x + 16, y + 5, 18, 7, 2, TIT[1]); for (i = 0; i < 4; i++) R(x + 9 + i * 4, y + 3, 2, 5, TIT[3]);
    R(x + 1, y + 4, 3, 7, COP[2]); R(x + 1, y + 4, 1, 7, COP[4]); R(x + 28, y + 4, 3, 7, COP[2]); R(x + 28, y + 4, 1, 7, COP[4]);
    R(x - 2, y + 11, 36, 39, GUN[0]);
    R(x - 1, y + 11, 34, 3, TIT[4]); R(x - 1, y + 11, 34, 1, TIT[6]);
    for (i = 0; i < 2; i++) { var u = x + (i ? 27 : -1); R(u, y + 14, 6, 27, TIT[3]); R(u, y + 14, 1, 27, TIT[5]); R(u + 5, y + 14, 1, 27, TIT[1]); R(u + 2, y + 17, 2, 7, GUN[0]); R(u + 2, y + 27, 2, 2, TIT[1]); R(u + 2, y + 34, 2, 2, TIT[1]); live.push({ k: 'led', x: u + 2, y: y + 18, h: 2, c: i ? AMB : CY, n: x + i }); live.push({ k: 'led', x: u + 2, y: y + 21, h: 2, c: CY, n: x + i + 5 }); }
    R(x + 5, y + 14, 22, 27, GLASS[0]); R(x + 7, y + 14, 18, 27, GLASS[1]); R(x + 11, y + 14, 10, 27, '#1B3350');
    SLEEP[kind](R, x + 6, y + 14);
    R(x + 5, y + 14, 22, 1, CY); R(x + 5, y + 40, 22, 1, CY);
    for (i = 0; i < 7; i++) { R(x + 21 - i, y + 17 + i, 2, 1, GLASS[4]); if (i < 4) R(x + 25 - i, y + 18 + i, 1, 1, GLASS[4]); }
    R(x - 2, y + 41, 36, 9, GUN[0]); R(x - 1, y + 41, 34, 7, GUN[3]); R(x - 1, y + 41, 34, 1, GUN[6]); R(x - 1, y + 47, 34, 1, GUN[1]);
    R(x + 2, y + 43, 10, 3, GUN[1]); R(x + 3, y + 44, 6, 1, PAINT[2]); for (i = 0; i < 4; i++) R(x + 16 + i * 4, y + 43, 2, 3, GUN[1]);
    live.push({ k: 'sleep', x: x + 6, y: y + 14, v: kind, n: x });
  }
  var MOD: any = {
    win: { w: 50, d: function (R, x, y) {
      R(x, y, 50, 18, GUN[0]); R(x + 1, y + 1, 48, 16, TIT[4]); R(x + 1, y + 1, 48, 1, TIT[6]); R(x + 3, y + 3, 44, 12, GUN[0]); stars(R, x + 4, y + 4, 42, 10, x);
      blob(R, x + 36, y + 15, 12, 9, '#4A3C7C'); blob(R, x + 38, y + 16, 9, 7, '#8A5EB0'); R(x + 4, y + 14, 46, 1, GUN[0]); R(x + 1, y + 15, 48, 2, TIT[3]); R(x + 46, y + 3, 3, 13, TIT[3]); R(x + 49, y, 1, 18, GUN[0]);
      R(x + 18, y + 3, 2, 12, TIT[2]); R(x + 32, y + 3, 2, 12, TIT[2]);
    } },
    worm: { w: 116, d: function (R, x, y, live) {
      var i, k, u, v;
      R(x, y, 116, 18, GUN[0]); R(x + 1, y + 1, 114, 16, TIT[3]); R(x + 1, y + 1, 114, 1, TIT[6]); R(x + 2, y + 2, 112, 14, GLASS[0]); R(x + 2, y + 5, 112, 8, GLASS[1]);
      for (i = 0; i < 6; i++) {
        u = x + 6 + i * 14; v = y + 4 + [1, 0, 0, 1, 2, 1][i];
        R(u + 3, v - 2, 4, 14, GUN[0]); R(u + 4, v - 2, 2, 2, BONE[3]); R(u + 4, v + 10, 2, 2, BONE[1]);
        R(u, v, 12, 10, GUN[0]); R(u + 1, v + 1, 10, 8, BONE[2]); R(u + 1, v + 1, 10, 3, BONE[3]); R(u + 1, v + 1, 9, 1, BONE[4]); R(u + 4, v + 4, 4, 3, GUN[0]); R(u + 5, v + 5, 2, 1, MAGD); R(u + 12, v + 3, 2, 4, TIT[3]);
        live.push({ k: 'pulse', x: u + 5, y: v + 5, n: i });
      }
      u = x + 90; v = y + 3;
      for (i = 0; i < 12; i++) { k = [6, 11, 15, 18, 20, 21, 21, 20, 18, 15, 11, 6][i]; R(u, v + i, k + 1, 1, GUN[0]); if (i && i < 11) R(u + 1, v + i, k - 1, 1, i < 3 ? BONE[4] : i < 7 ? BONE[3] : BONE[1]); }
      R(u - 3, v - 1, 7, 3, GUN[0]); R(u - 2, v, 6, 1, BONE[4]); R(u - 3, v + 10, 7, 3, GUN[0]); R(u - 2, v + 11, 6, 1, BONE[2]); R(u + 8, v + 5, 13, 1, BONE[0]); R(u + 6, v + 3, 6, 2, GUN[0]); live.push({ k: 'pulse', x: u + 8, y: v + 3, n: 6 });
      for (i = 0; i < 3; i++) { R(x + 30 + i * 36, y + 2, 2, 14, TIT[2]); R(x + 30 + i * 36, y + 2, 1, 14, TIT[5]); R(x + 14 + i * 36, y + 3, 6, 1, GLASS[4]); R(x + 11 + i * 36, y + 4, 4, 1, GLASS[4]); }
    } },
    serv: { w: 34, d: function (R, x, y, live) {
      var i, r;
      R(x, y, 34, 19, GUN[0]);
      for (i = 0; i < 3; i++) {
        R(x + 1 + i * 11, y + 1, 10, 17, TIT[2]); R(x + 1 + i * 11, y + 1, 10, 1, TIT[5]); R(x + 1 + i * 11, y + 1, 1, 17, TIT[4]);
        for (r = 0; r < 4; r++) { R(x + 3 + i * 11, y + 4 + r * 3, 7, 2, GUN[0]); live.push({ k: 'led', x: x + 4 + i * 11, y: y + 4 + r * 3, w: 1, h: 1, c: [CY, AMB, CY, MAG, CY][(i * 2 + r) % 5], n: x + i * 7 + r }); live.push({ k: 'led', x: x + 7 + i * 11, y: y + 4 + r * 3, w: 2, h: 1, c: CY, n: x + i * 5 + r * 3 }); }
      }
    } },
    pipes: { w: 28, d: function (R, x, y, live) {
      var i, P;
      R(x, y, 28, 19, GUN[1]);
      for (i = 0; i < 4; i++) { P = [COP, TIT, GUN, COP][i]; R(x + 1 + i * 7, y - 1, 6, 20, GUN[0]); R(x + 2 + i * 7, y - 1, 4, 20, P[3]); R(x + 2 + i * 7, y - 1, 1, 20, P[5]); R(x + 5 + i * 7, y - 1, 1, 20, P[1]); }
      R(x + 9, y - 1, 3, 20, '#156078'); live.push({ k: 'flow', x: x + 9, y: y, h: 18, n: x });
      R(x, y + 5, 28, 3, GUN[0]); R(x, y + 5, 28, 2, TIT[4]); R(x + 16, y + 11, 6, 6, GUN[0]); R(x + 17, y + 12, 4, 4, '#C6CFD0'); R(x + 19, y + 13, 1, 2, '#A03040');
    } },
    vent: { w: 26, d: function (R, x, y, live) {
      R(x, y, 26, 19, GUN[0]); R(x + 1, y + 1, 24, 17, GUN[3]); R(x + 1, y + 1, 24, 1, GUN[5]); R(x + 3, y + 3, 20, 13, GUN[0]);
      for (var i = 0; i < 4; i++) { R(x + 4, y + 4 + i * 3, 18, 2, TIT[3]); R(x + 4, y + 4 + i * 3, 18, 1, TIT[5]); }
      live.push({ k: 'steam', x: x + 13, y: y + 16, n: x });
    } },
    scr: { w: 38, d: function (R, x, y, live) {
      R(x, y, 38, 18, GUN[0]); R(x + 1, y + 1, 36, 16, TIT[3]); R(x + 1, y + 1, 36, 1, TIT[6]); R(x + 3, y + 3, 32, 12, '#0E3448'); R(x + 3, y + 3, 32, 1, GUN[0]);
      for (var i = 0; i < 4; i++) R(x + 24, y + 5 + i * 2, [8, 5, 7, 3][i], 1, i === 2 ? AMB : '#2AA6BC');
      live.push({ k: 'wave', x: x + 4, y: y + 9, n: x });
    } }
  };
  /* what hangs on a long wall, left to right; an exit in the wall keeps its doorway */
  var ROWS = [['serv', 'worm', 'pipes', 'vent', 'scr', 'win'], ['win', 'scr', 'pipes', 'win', 'vent', 'serv']];
  function wallBand(R, x0, x1, yb, pick, live) {
    var y = yb - T, x = x0, list = ROWS[pick % 2], i = 0, m, u, fit = [], tot = 0, gap;
    R(x0, y, x1 - x0, T + OVER, GUN[2]); R(x0, y, x1 - x0, 1, GUN[5]); R(x0, y + 1, x1 - x0, 2, GUN[3]); R(x0, y + 3, x1 - x0, 1, GUN[0]);
    for (i = 0; i < 12; i++) { m = MOD[list[i % 6]]; if (tot + m.w + 8 <= x1 - x0 - 8) { fit.push(m); tot += m.w; } }
    gap = Math.floor((x1 - x0 - tot) / (fit.length + 1));
    for (x = x0 + gap, i = 0; i < fit.length; i++) { fit[i].d(R, x, y + 3, live); x += fit[i].w + gap; }
    for (x = x0, i = 0; i <= fit.length; i++) {   /* ribs between them */
      u = x + Math.max(0, (gap - 6) >> 1); R(u, y, 7, T + OVER, GUN[0]); R(u + 1, y, 5, T + OVER, TIT[3]); R(u + 1, y, 1, T + OVER, TIT[5]); R(u + 5, y, 1, T + OVER, TIT[1]); R(u + 2, y + 6, 2, 2, GUN[0]); R(u + 2, y + 14, 2, 2, GUN[0]);
      x += gap + (fit[i] ? fit[i].w : 0);
    }
    R(x0, y + 21, x1 - x0, 5, GUN[0]); R(x0, y + 21, x1 - x0, 3, TIT[4]); R(x0, y + 21, x1 - x0, 1, TIT[6]); R(x0, y + 23, x1 - x0, 1, TIT[2]);
  }
  /* the top of a wall: plated, with a duct and a coolant line that runs its length */
  function capRun(R, x, y, len, v, flip, live) {
    var i;
    function Q(a, b, w, h, c) { if (flip) b = 16 - b - h; if (v) R(x + b, y + a, h, w, c); else R(x + a, y + b, w, h, c); }
    Q(0, 0, len, 16, '#1D1A30');
    for (i = 8; i < len; i += 40) Q(i, 0, 1, 16, GUN[0]);
    Q(0, 2, len, 5, GUN[0]); Q(0, 3, len, 3, GUN[2]); Q(0, 3, len, 1, GUN[4]);
    Q(0, 9, len, 3, GUN[0]); Q(0, 10, len, 1, '#1A6E86');
    for (i = 18; i < len; i += 40) { Q(i, 1, 6, 12, GUN[0]); Q(i + 1, 2, 4, 10, TIT[2]); Q(i + 1, 2, 4, 1, TIT[4]); }
    Q(0, 13, len, 1, GUN[1]); Q(0, 14, len, 1, GUN[5]); Q(0, 15, len, 1, GUN[2]);
    live.push({ k: 'coolant', x: v ? x + (flip ? 5 : 10) : x, y: v ? y : y + (flip ? 5 : 10), h: len, v: v, n: x + y });
  }

  /* one cell of a machine casing of any outline: a plated top, a face with a louvre, a lamp or a hatch where it meets the deck */
  function casing(R, x, y, up, dn, lf, rt, live) {
    var X = x * T, Y = y * T, h = hash(x, y, 57), q = Math.floor(h * 6);
    R(X, Y, T, T, '#231F38'); R(X, Y + 7, T, 1, GUN[0]); R(X + (y & 1 ? 4 : 11), Y, 1, 7, GUN[0]); R(X + 1, Y + 1, 5, 1, '#322C4C');
    if (h > 0.8) { R(X + 4, Y + 9, 8, 5, GUN[0]); for (q = 0; q < 3; q++) R(X + 5 + q * 2, Y + 10, 1, 3, TIT[2]); }
    if (up) { R(X, Y, T, 1, GUN[5]); R(X, Y + 1, T, 1, GUN[3]); }
    if (lf) { R(X, Y, 1, T, GUN[5]); R(X + 1, Y, 1, T, GUN[2]); }
    if (rt) { R(X + 14, Y, 1, T, GUN[2]); R(X + 15, Y, 1, T, GUN[4]); }
    if (!dn) return;
    R(X, Y + 5, T, 19, GUN[0]); R(X, Y + 5, T, 1, GUN[5]); R(X, Y + 6, T, 14, GUN[2]); R(X, Y + 6, T, 1, GUN[4]); R(X, Y + 20, T, 2, TIT[2]); R(X, Y + 20, T, 1, TIT[4]);
    if (lf) R(X, Y + 6, 1, 15, GUN[4]); if (rt) R(X + 15, Y + 6, 1, 15, GUN[1]);
    q = Math.floor(h * 6);
    if (q < 2) for (var i = 0; i < 4; i++) { R(X + 3, Y + 9 + i * 3, 10, 2, GUN[0]); R(X + 3, Y + 9 + i * 3, 10, 1, TIT[3]); }
    else if (q < 4) { R(X + 2, Y + 8, 12, 10, GUN[0]); R(X + 3, Y + 9, 10, 8, '#0E3448'); R(X + 3, Y + 9, 10, 1, '#1A6E86'); live.push({ k: 'led', x: X + 5, y: Y + 12, w: 6, h: 1, c: q > 2 ? AMB : CY, n: x + y }); live.push({ k: 'led', x: X + 5, y: Y + 14, w: 3, h: 1, c: CY, n: x + y + 4 }); }
    else if (q < 5) { R(X + 3, Y + 7, 3, 13, COP[2]); R(X + 3, Y + 7, 1, 13, COP[4]); R(X + 9, Y + 7, 3, 13, TIT[2]); R(X + 9, Y + 7, 1, 13, TIT[4]); R(X + 2, Y + 11, 11, 2, GUN[0]); }
    else { R(X + 2, Y + 9, 12, 9, GUN[1]); R(X + 2, Y + 9, 12, 1, GUN[4]); R(X + 6, Y + 12, 4, 2, GUN[0]); R(X + 3, Y + 16, 1, 1, TIT[4]); R(X + 12, Y + 16, 1, 1, TIT[4]); }
  }
  /* a generated hall (look-wex.js) has walls of any shape: pods where a block fits one, long walls dressed, casings for the rest */
  function anyWalls(R, room, wall, live, lamps) {
    var x, y, k, n, done: any = {}, pods = room.seed || 0;
    function open(a, b) { return !wall(a, b); }
    function free(a, b) { return wall(a, b) && !done[a + ',' + b]; }
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (free(x, y) && open(x - 1, y) && open(x + 1, y)) {
      for (n = 0; free(x, y + n) && open(x - 1, y + n) && open(x + 1, y + n); n++);
      if (n < 4) continue;
      for (k = 0; k < n; k++) done[x + ',' + (y + k)] = 1;
      capRun(R, x * T, y * T, n * T, true, x > room.w / 2, live);
    }
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (free(x, y)) {
      for (k = 0; k < 20 && wall(x - 1 + k % 4, y - 1 + (k >> 2)) === (k % 4 % 3 > 0 && k > 3 && k < 16); k++);
      if (k === 20) {
        for (k = 0; k < 6; k++) done[(x + (k & 1)) + ',' + (y + (k >> 1))] = 1;
        pod(R, x * T, y * T, ['arm', 'eye', 'worm', 'head'][pods++ % 4], live); lamps.push({ x: x + 0.5, y: y + 3.4, r: 28, col: '#78B8F0', a: 0.5 }); continue;
      }
      for (n = 0; free(x + n, y) && open(x + n, y + 1) && open(x + n, y - 1); n++);
      if (n > 5) {
        for (k = 0; k < n; k++) done[(x + k) + ',' + y] = 1;
        wallBand(R, x * T, (x + n) * T, (y + 1) * T, y, live);
        for (k = 1; k < n; k += 5) lamps.push({ x: x + k, y: y + 1.6, r: 34, col: k % 10 > 4 ? '#8FA8FF' : '#5CD4EC', a: 0.4 });
      } else casing(R, x, y, open(x, y - 1), open(x, y + 1), open(x - 1, y), open(x + 1, y), live);
    }
  }

  function bakeRoom(room) {
    var hit = paints[room.id];
    if (hit) return hit;
    var W = room.w * T, H = room.h * T, live = [], lamps = [], x, y, n, k, ex = room.entities || [];
    function wall(a, b) { return a < 0 || b < 0 || a >= room.w || b >= room.h || isChar(room, a, b, '#'); }
    function runOf(ch, a, b, v) { for (var m = 0; isChar(room, v ? a : a + m, v ? b + m : b, ch); m++); return m; }
    var s = bake('room' + room.id, W, H, function (R, g) {
      R(0, 0, W, H, GUN[0]);
      deck(R, W, H);
      var hz = [], hall = room.grid[9] && isChar(room, 5, 4, '#');
      for (y = 0; y < room.h; y++) if ((x = (room.grid[y] || '').indexOf('=')) >= 0) hz.push({ x: x, y: y, n: runOf('=', x, y, false) });
      /* painted bays round the machines */
      for (y = 1; y < room.h - 1; y++) for (x = 1; x < room.w - 1; x++) if (wall(x, y) && !wall(x - 1, y) && !wall(x, y - 1) && !wall(x + 2, y)) for (k = 0; k < 4; k++) {
        n = k & 1 ? x * T + 46 : x * T - 16; var ny = k > 1 ? (y + 3) * T + 12 : y * T - 10;
        R(n, ny, 2, 10, PAINT[2]); R(n + (k & 1 ? -12 : 0), k > 1 ? ny + 10 : ny, 14, 2, PAINT[2]); R(n + (k & 1 ? -6 : 5), k > 1 ? ny + 10 : ny, 3, 2, PAINT[0]);
      }
      if (hall) for (k = 0; k < 4; k++) {   /* feed lines from each bay to the lift and the wall */
        var l = k & 1 ? -1 : 1, u = k & 1 ? 368 : 112, v = k > 1 ? 210 : 82;
        hose(R, k > 1 ? [u, v, u + l * 30, v + 14, u + l * 34, v - 26, u + l * 66, v - 52] : [u, v, u + l * 20, v + 16, u + l * 28, v - 18, u + l * 52, v + 4], 4, [GUN[0], COP[1], COP[2], COP[3], COP[5]]);
        hose(R, [u - l * 32, v + 6, u - l * 60, v + 26, u - l * 56, v - 22, k & 1 ? 464 : 16, v - 8], 3, [GUN[0], TIT[1], TIT[2], TIT[3], TIT[5]]);
      }
      /* light channels, then the lift over them */
      for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (isChar(room, x, y, ',')) {
        if (!isChar(room, x - 1, y, ',') && (n = runOf(',', x, y, false)) > 1) { k = n * T >> 1; channel(R, x * T, y * T, k, false, 1); channel(R, x * T + k, y * T, n * T - k, false, -1); }
        if (!isChar(room, x, y - 1, ',') && (n = runOf(',', x, y, true)) > 1) channel(R, x * T, y * T, (isChar(room, x - 1, y + n - 1, ',') ? n - 1 : n) * T, true, -1);
      }
      if (hz.length) {
        if (hall) lift(R, 248, 112, 88, 48, false); else lift(R, 248, hz[0].y * T + 80, 112, 88, true);
        lamps.push({ x: 15, y: hall ? 6.6 : 8.6, r: 60, col: '#58C8EC', a: 0.5 });
      }
      /* contact lines */
      for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (!wall(x, y)) {
        g.globalAlpha = 0.45;
        if (wall(x, y - 1)) R(x * T, y * T, T, wall(x - 2, y - 1) && wall(x + 2, y - 1) ? OVER + 3 : 6, GUN[0]);
        if (wall(x - 1, y)) R(x * T, y * T, 3, T, GUN[0]);
        if (wall(x + 1, y)) R(x * T + 14, y * T, 2, T, GUN[0]);
        g.globalAlpha = 1;
      }
      /* walls: tops first, then faces from the back of the room to the front */
      if (room.pad) { anyWalls(R, room, wall, live, lamps); return; }
      var seen: any = {}, pods = 0, bands = 0;
      for (x = 0; x < room.w; x++) for (y = 0; y < room.h; y++) if (wall(x, y) && !seen[x + ',' + y] && (n = runOf('#', x, y, true)) > 3) {
        for (k = 0; k < n; k++) seen[x + ',' + (y + k)] = 1;
        capRun(R, x * T, y * T, n * T, true, x > room.w / 2, live);
      }
      for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (wall(x, y) && !seen[x + ',' + y]) {
        for (n = 0; x + n < room.w && wall(x + n, y) && !seen[(x + n) + ',' + y]; n++);
        for (k = 0; k < n; k++) seen[(x + k) + ',' + y] = 1;
        if (n < 4) {
          for (k = 0; k < n * 3; k++) seen[(x + k % n) + ',' + (y + Math.floor(k / n))] = 1;
          pod(R, x * T, y * T, ['arm', 'eye', 'worm', 'head'][pods++ % 4], live);
          lamps.push({ x: x + 0.5, y: y + 3.4, r: 28, col: '#78B8F0', a: 0.5 });
        } else if (y + 1 >= room.h || wall(x + 1, y + 1)) capRun(R, x * T, y * T, n * T, false, true, live);
        else {
          var a = x * T, e = null;
          for (k = 0; k < ex.length; k++) if (ex[k].t === 'exit' && ex[k].y === y) e = ex[k];
          if (e) { wallBand(R, a, e.x * T - 8, (y + 1) * T, 0, live); a = e.x * T + 24; bands = 1; R(a - 32, y * T, 32, T, GUN[1]); }
          wallBand(R, a, (x + n) * T, (y + 1) * T, bands, live);
          for (k = 0; k < n; k += 5) lamps.push({ x: x + k + 2, y: y + 1.6, r: 34, col: k % 10 ? '#8FA8FF' : '#5CD4EC', a: 0.4 });
        }
      }
    });
    paints[room.id] = { s: s, live: live, lamps: lamps };
    return paints[room.id];
  }

  /* what moves: q = one live record, X, Y = its place on screen */
  function drawLive(g, q, X, Y, S, t) {
    var i, k, still = reduced(), n = q.n || 0;
    if (q.k === 'led') { if (led(t, n)) px(g, X, Y, (q.w || 2) * S, q.h * S, q.c); }
    else if (q.k === 'pulse') { if (still || Math.floor(t / 420) % 12 === n) px(g, X, Y, 2 * S, S, MAG); }
    else if (q.k === 'flow') { k = still ? 6 : Math.floor(t / 90 + n) % 18; px(g, X, Y + k * S, 3 * S, 3 * S, CY); }
    else if (q.k === 'coolant') {
      for (i = 0; i < q.h; i += 96) { k = (i + (still ? 20 : Math.floor(t / 60 + n))) % q.h; if (q.v) px(g, X, Y + k * S, S, 12 * S, CY); else px(g, X + k * S, Y, 12 * S, S, CY); }
    } else if (q.k === 'wave') {
      k = still ? 0 : Math.floor(t / 140);
      for (i = 0; i < 9; i++) px(g, X + i * 2 * S, Y + [0, 0, -2, 3, -4, 2, 0, 1, 0][(i + k + n) % 9] * S, 2 * S, S, CY);
    } else if (q.k === 'steam') {
      for (i = 0; i < 3; i++) {
        k = still ? 4 + i * 5 : (Math.floor(t / 150 + n) + i * 6) % 18;
        g.globalAlpha = 0.3 - k * 0.014;
        px(g, X - (4 + (k >> 2) + i % 2 * 3) * S, Y + k * S, (8 + (k >> 1)) * S, 3 * S, '#A9B4CC'); px(g, X - (1 - i * 2) * S, Y + (k - 2) * S, (5 + (k >> 2)) * S, 2 * S, '#A9B4CC');
      }
      g.globalAlpha = 1;
    } else if (q.k === 'sleep') {
      /* it dreams: the eye glows for a moment, bubbles climb */
      k = still ? 1 : Math.floor(t / 300 + n) % 14;
      if (k < 3) {
        if (q.v === 'arm') px(g, X + 8 * S, Y + 16 * S, 5 * S, S, MAG);
        else if (q.v === 'eye') { px(g, X + 9 * S, Y + 12 * S, 3 * S, 3 * S, MAG); px(g, X + 9 * S, Y + 12 * S, S, S, '#FF8AC8'); }
        else if (q.v === 'worm') { px(g, X + 6 * S, Y + 19 * S, 2 * S, S, MAG); px(g, X + 13 * S, Y + 19 * S, 2 * S, S, MAG); }
        else px(g, X + 6 * S, Y + 8 * S, 9 * S, S, MAG);
      }
      if (!still) for (i = 0; i < 2; i++) { k = Math.floor(t / 110 + n * 3 + i * 13) % 26; px(g, X + (i ? 18 : 1) * S, Y + (25 - k) * S, S, 2 * S, '#7CC0CC'); }
    }
  }

  KK.kind('exofloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var p = bakeRoom(room), S = d.S || 1, sm = g.imageSmoothingEnabled, i, q, t = d.now || 0, X, Y;
      var ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S);
      var vw = (g.canvas && g.canvas.width) || 4096, vh = (g.canvas && g.canvas.height) || 4096;
      /* the lamps of the machinery join the room's list the first time it is painted, and this visit's */
      if (!room.exoLamps && d.api && d.api.ents && room.entities) {
        room.exoLamps = p.lamps.map(function (l) { return Object.assign({ t: 'exolamp' }, l); });
        for (i = 0; i < p.lamps.length; i++) { room.entities.push(room.exoLamps[i]); d.api.ents().push(Object.assign({}, room.exoLamps[i])); }
      }
      try { g.imageSmoothingEnabled = false; } catch (e2) {}
      g.drawImage(p.s.cv, ox, oy, p.s.w * S, p.s.h * S);
      for (i = 0; i < p.live.length; i++) {
        q = p.live[i]; X = ox + q.x * S; Y = oy + q.y * S;
        if (q.k === 'coolant' || (X > -40 * S && Y > -30 * S && X < vw + 20 * S && Y < vh + 20 * S)) drawLive(g, q, X, Y, S, t);
      }
      g.imageSmoothingEnabled = sm;
    }
  });
  KK.kind('exolamp', {
    interactive: function () { return false; },
    hidden: true,
    draw: function () {},
    light: function (e) { return { r: e.r, col: e.col, glow: 0.1, a: e.a }; }
  });

  KK.kind('exoprop', {
    interactive: function () { return false; },
    width: function () { return 16; },
    draw: function (g, e, d) {
      var x = Math.round(d.sx), y = Math.round(d.sy), S = d.S || 1, t = d.now || 0;
      try { g.imageSmoothingEnabled = false; } catch (e3) {}
      if (e.v === 'holo') holo(g, x, y, S, t);
      else if (e.v === 'eye') eye(g, x - 7 * S, y - 12 * S, eyeOn(t / 1000), S);
      else if (e.v === 'rack') rack(g, x - 8 * S, y - 31 * S, t + e.x * 190, S);
      else if (e.v === 'tank') tank(g, x - 12 * S, y - 42 * S, t + e.y * 170, S);
      else if (e.v === 'cable') cable(g, x, y, S);
      else if (e.v === 'warn') warn(g, x, y, S, t);
      else px(g, x - 8 * S, y - 16 * S, 16 * S, 16 * S, '#FF00FF');
    },
    light: function (e, d) {
      if (e.v === 'rack') return { r: 26, col: '#C87AE8', glow: 0.1, a: 0.45 };
      if (e.v === 'tank') return { r: 36, col: '#58CCE0', glow: 0.14, a: 0.55 };
      if (e.v === 'warn') return { r: 36, col: '#FF9440', glow: 0.12, a: reduced() || Math.floor(((d && d.now) || 0) / 400) % 2 === 0 ? 0.75 : 0.25 };
      if (e.v === 'holo') return { r: 44, col: '#40E0F4', glow: 0.11, a: 0.7 };
      if (e.v === 'eye') return { r: 18, col: '#E04A4A', glow: 0.08, a: 0.35 };
      return null;
    }
  });
  /* a terminal is pressed, never consumed: its log is flavour, and a run
     hook (the secret) wins over the fixed lines just like an npc's. */
  KK.kind('exoterm', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (NEU.tboxOpen && NEU.tboxOpen()) return;
      if (typeof e.run === 'function') { e.run(sys.api); return; }
      sys.say(e.lines || ['* no signal.'], 'narr');
    },
    draw: function (g, e, d) { term(g, Math.round(d.sx), Math.round(d.sy), d.S || 1, (d.now || 0) + e.y * 210); },
    width: function () { return 14; },
    light: function () { return { r: 28, col: '#6CC8F4', glow: 0.14, a: 0.6 }; }
  });
})();
