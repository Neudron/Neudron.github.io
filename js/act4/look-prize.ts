/* look-prize.js — Tenna's prize backstage (g_hall) and the three storm
   rooms behind the T staircase (h1_storm, h2_machine, h3_trip).
   ───────────────────────────────────────────────────────────────────
   The hall is unlit material (js/render/light.ts lights it): ramps of
   7 steps, one hue per wing. No gradients, no Math.random, no
   per-frame allocation.
     prizefloor  one per room at (0,0): baked once at 1 px per world
                 unit (PAINT[v]), blitted each frame + live floor
                 overlay (ANIM[v]) skipped under reduced motion.
     prizeprop   foot-anchored props sorted with the player. `v` picks
                 PROP[v]. Carries secret-flag + one-shot juice hook.
     prizenpc    the nine prize exhibits (NPCART.prize0..8), the three
                 h2 vending machines (NPCART.vending + vendPunch /
                 vendDrop), and the h3 soup pot (NPCART.pot).
     prizefx     one per room (roomSpan): baked room shade with lamp
                 cut-outs + subtle atmosphere (motes / spores).
     NEU.questIcon  16x16 pixel icons for quest/key inventory items. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, A = NEU.roomArt;
  if (!KK) return;

  var T = 16;
  function Lk() { return NEU.engineLook; }
  function still() { return A ? A.still() : !!(NEU.engineLook && NEU.engineLook.reduced); }
  var _spCache: any = {}, _ptCache: any = {};
  function hash(x, y, s) {
    if (A && A.hash) return A.hash(x, y, s);
    var n = Math.sin(x * 127.1 + y * 311.7 + (s || 0) * 74.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function blob(R, cx, cy, rx, ry, col) {
    if (A && A.blob) { A.blob(R, cx, cy, rx, ry, col); return; }
    for (var dy = -ry; dy <= ry; dy++) {
      var hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry || 1))));
      if (hw > 0) R(Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1, col);
    }
  }
  function sprite(key, w, h, ax, ay, fn) {
    if (A && A.sprite) return A.sprite(key, w, h, ax, ay, function (_R, g) { fn(pen(g), g); });
    if (_spCache[key]) return _spCache[key];
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    if (g) fn(pen(g), g);
    return (_spCache[key] = { cv: cv, w: w, h: h, ax: ax, ay: ay });
  }
  function blit(g, sp, d, dx, dy) {
    if (!sp || !sp.cv) return;
    if (A && A.blit) { A.blit(g, sp, d, dx, dy); return; }
    var S = d.S;
    g.drawImage(sp.cv, d.sx + ((dx || 0) - sp.ax) * S, d.sy + ((dy || 0) - sp.ay) * S, sp.w * S, sp.h * S);
  }
  function roomOf(d) {
    if (A && A.roomOf) return A.roomOf(d);
    return (d && d.api && d.api.room) || (NEU.engine && NEU.engine.api && NEU.engine.api.room) || null;
  }
  function roomPaint(room, fn) {
    if (A && A.roomPaint) return A.roomPaint(room, fn);
    var id = room.id || 'room';
    if (_ptCache[id]) return _ptCache[id];
    var cv = document.createElement('canvas');
    cv.width = room.w * T; cv.height = room.h * T;
    var g = cv.getContext('2d'), c: any = { cv: cv, w: cv.width, h: cv.height, lamps: [] };
    if (g) fn(pen(g), g, room, c);
    return (_ptCache[id] = c);
  }
  function drawPaint(g, e, d, c) {
    if (!c || !c.cv) return { x: 0, y: 0 };
    if (A && A.drawPaint) return A.drawPaint(g, e, d, c);
    var S = d.S, ox = d.sx - (e.x + 0.5) * T * S, oy = d.sy - (e.y + 1) * T * S;
    g.drawImage(c.cv, ox, oy, c.w * S, c.h * S);
    return { x: ox, y: oy };
  }
  function punches() { return (NEU.save && NEU.save.flag && NEU.save.flag('punches')) || 0; }
  function pen(g) {
    return function R(x, y, w, h, col) {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
    };
  }
  function q(g, d, x, y, w, h, col) {
    var S = d.S;
    g.fillStyle = col;
    g.fillRect(d.sx + x * S, d.sy + y * S, w * S, h * S);
  }
  function at(room, x, y) {
    var r = room.grid[y];
    return r && x >= 0 && x < r.length ? r.charAt(x) : '#';
  }

  /* ── palettes: hue-shifted 5-step ramps (dark → light) ──────────── */
  var ST = ['#0D0F16', '#181C26', '#262C38', '#394252', '#525E70'];   /* truss steel */
  var MO = ['#080A10', '#11161E', '#1A222A', '#26313A', '#36444E'];   /* storm moor */
  var SN = ['#0D0F16', '#1B1F2A', '#2B313F', '#404858', '#5B6576'];   /* moor stone */

  /* ── vending punch + drop state (NEU.vendPunch / NEU.vendDrop) ──── */
  var VP = { slot: -1, n: 0, at: 0 };
  var vendPunch: any = function (slot, count) {
    VP.slot = slot;
    VP.n = count;
    VP.at = typeof performance !== 'undefined' ? performance.now() : Date.now();
  };
  vendPunch.state = function () { return { slot: VP.slot, n: VP.n, at: VP.at }; };
  NEU.vendPunch = vendPunch;

  var VD: any = { n: -1, at: 0, cb: null, timer: null };
  var vendDrop: any = function (slot, done) {
    if (VD.timer) { clearTimeout(VD.timer); VD.timer = null; }
    VD.n = slot;
    VD.at = typeof performance !== 'undefined' ? performance.now() : Date.now();
    VD.cb = typeof done === 'function' ? done : null;
    var dur = still() ? 260 : 1050;
    VD.timer = setTimeout(function () { vendDrop.finish(); }, dur);
  };
  vendDrop.state = function () { return { n: VD.n, at: VD.at }; };
  vendDrop.finish = function () {
    if (VD.timer) { clearTimeout(VD.timer); VD.timer = null; }
    var cb = VD.cb;
    VD.n = -1;
    VD.cb = null;
    if (cb) cb();
  };
  NEU.vendDrop = vendDrop;

  /* ══ FLOOR PAINTERS & OVERLAYS (PAINT / ANIM) ════════════════════ */
  var PAINT: any = {};
  var ANIM: any = {};

  /* ── shared pixel helpers (stepped pools, broken rings, 3x5 glyphs) ─ */
  function pool(R, g, cx, cy, rx, ry, col, a) {
    var b = [1, 0.72, 0.44];
    for (var i = 0; i < 3; i++) {
      g.globalAlpha = a;
      blob(R, cx, cy, Math.round(rx * b[i]), Math.round(ry * b[i]), col);
    }
    g.globalAlpha = 1;
  }
  var GL: any = {
    A: ['010', '101', '111', '101', '101'],
    B: ['110', '101', '110', '101', '110'],
    C: ['011', '100', '100', '100', '011'],
    E: ['111', '100', '110', '100', '111'],
    H: ['101', '101', '111', '101', '101'],
    I: ['111', '010', '010', '010', '111'],
    K: ['101', '101', '110', '101', '101'],
    L: ['100', '100', '100', '100', '111'],
    M: ['10001', '11011', '10101', '10001', '10001'],
    N: ['1001', '1101', '1011', '1001', '1001'],
    O: ['010', '101', '101', '101', '010'],
    P: ['110', '101', '110', '100', '100'],
    R: ['110', '101', '110', '101', '101'],
    S: ['011', '100', '010', '001', '110'],
    T: ['111', '010', '010', '010', '010'],
    U: ['101', '101', '101', '101', '111'],
    W: ['101', '101', '111', '111', '101'],
    Z: ['111', '001', '010', '100', '111'],
    '0': ['111', '101', '101', '101', '111'],
    '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'],
    '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'],
    '-': ['000', '000', '111', '000', '000'],
    '.': ['000', '000', '000', '000', '010'],
    ' ': ['00', '00', '00', '00', '00']
  };
  function glyphWord(R, text, cx, y, col, gap?) {
    var pad = gap || 1, total = 0, k, gl;
    for (k = 0; k < text.length; k++) {
      gl = GL[text.charAt(k)];
      if (gl) total += gl[0].length + pad;
    }
    if (total > pad) total -= pad;
    var cur = Math.round(cx - total / 2);
    for (k = 0; k < text.length; k++) {
      gl = GL[text.charAt(k)];
      if (!gl) continue;
      var gw = gl[0].length;
      for (var r = 0; r < 5; r++) for (var cc = 0; cc < gw; cc++) {
        if (gl[r].charAt(cc) === '1') R(cur + cc, y + r, 1, 1, col);
      }
      cur += gw + pad;
    }
  }

  var H3_SPORE_COLS = ['#66E8E0', '#F06AD0', '#F6D078', '#A882F0', '#88F8B4'];
  var POT_STEAM_COLS = ['#F8B4EC', '#C8A8FF', '#96F4EC', '#F8B4EC'];
  var POT_MUSH_COLS = ['#FF6BD6', '#66E8E0', '#FFE078', '#B894FF', '#88F8A4'];
  var H2_MOTH_JIT = [
    [-7, -4], [-2, -6], [5, -3], [8, 2], [2, 5], [-5, 3]
  ];

  /* ══ g_hall: the backstage of a game show, after closing ═════════
     Unlit material; js/render/light.ts lights it. Four wings, four hues: magenta, teal, butter, violet; the vault is cobalt and gold. */
  var FACE = 26;   /* px of wall above the floor line */
  if (Lk() && Lk().LIT && Lk().LIT.prize) Object.assign(Lk().LIT.prize, {
    amb: [0.42, 0.37, 0.52], cap: 1.15, key: [0.10, 0.08, 0.17], dir: [-0.5, -0.86], wallH: FACE, relief: 1.05, expo: 2.0,
    gainL: 1.35, reach: 2.1, shade: [0.07, 0.02, 0.11], shadeA: 0.5, fog: [0.46, 0.34, 0.56], fogA: 0.05, contrast: 0.34, sat: 1.02, wet: 0.12
  });

  /* ramps, 0 darkest to 6 lightest */
  var MAG = ['#250C26', '#451840', '#6A2650', '#903A62', '#B25676', '#D28496', '#ECB6BA'];
  var TEA = ['#0B1E2C', '#153846', '#22565E', '#357672', '#52968A', '#80B6A0', '#B8D6BC'];
  var BUT = ['#2E1C1C', '#5E401E', '#9C7A2E', '#C09C40', '#CCB266', '#E6D69C', '#F4EAC2'];
  var VIO = ['#181034', '#2C1E54', '#463274', '#644E98', '#866EB4', '#AC98CC', '#D4C8E4'];
  var COB = ['#0C1130', '#161F4A', '#243468', '#38508C', '#5474AE', '#84A2C8', '#BCD0E0'];
  var GLD = ['#2A1618', '#56301E', '#865828', '#B08238', '#C89C50', '#E4CC98', '#F8F0D0'];
  var STE = ['#14121E', '#242234', '#3A3A50', '#56586E', '#7A7E92', '#A4A8B6', '#D0D2D8'];
  var WOD = ['#1E1018', '#382024', '#58342E', '#7A4C3C', '#9C6A4E', '#BC8E6A', '#DCBC98'];
  var CRM = ['#3A2A3C', '#604C60', '#8A7680', '#B0A09C', '#CEC0B4', '#E4DACA', '#F8F2E4'];
  var BRK = ['#241420', '#3E222C', '#5C3238', '#7A4444', '#966054', '#B48270', '#D2AC98'];
  var PLM = ['#170E20', '#281A36', '#3E2A50', '#584070', '#765A8A', '#9A80A4', '#C2B0C6'];
  var WIN = ['#240A1C', '#420F2A', '#621838', '#822848', '#A04458', '#BC6C76', '#D8A09E'];
  var SAG = ['#161C22', '#28323A', '#3E4A50', '#586668', '#76847E', '#98A498', '#BEC8B8'];
  var WAL = ['#1A0E18', '#2E1A28', '#4A2E3C', '#664450', '#846068', '#A68688', '#CAB0AC'];   /* corridor boards */
  var ICE = ['#121626', '#22293E', '#3A4460', '#586682', '#7E8CA4', '#AAB4C4', '#D2D8DE'];   /* vault slabs */
  var CAP = ['#120C1E', '#1E1630', '#2C2144', '#3D3059', '#524272', '#6C5A90'];
  var LAMP = ['#FFE08A', '#FFC24A'], REDL = '#FF4468', CYL = '#48E4F0', PNK = '#FF62B4';
  var WING = [MAG, TEA, BUT, VIO];

  /* ── tools ─────────────────────────────────────────────────────── */
  /* a raised block: lit on top and left, dark under and right */
  function bev(R, x, y, w, h, C, i) {
    R(x, y, w, h, C[i]); R(x, y, w, 1, C[i + 1]); R(x, y, 1, h, C[i + 1]);
    R(x, y + h - 1, w, 1, C[i - 1]); R(x + w - 1, y + 1, 1, h - 1, C[i - 1]);
  }
  /* a turned solid from the top down: [rows, half width, tone shift] */
  function turn(R, cx, y, rows, C, b) {
    for (var i = 0; i < rows.length; i++) {
      var h = rows[i][0], hw = rows[i][1], s = b + (rows[i][2] || 0), w = hw * 2, a = Math.max(1, Math.round(w * 0.22));
      R(cx - hw, y, w, h, C[s]);
      if (hw > 1) { R(cx - hw + 1, y, a, h, C[Math.min(6, s + 1)]); R(cx + hw - a, y, a, h, C[Math.max(0, s - 1)]); }
      if (hw > 3) { R(cx - hw + 2, y, Math.max(1, a >> 1), h, C[Math.min(6, s + 2)]); R(cx + hw - 1, y, 1, h, C[Math.max(0, s - 2)]); }
      y += h;
    }
    return y;
  }
  /* fills a rect from a per-px colour function, one rect per run */
  function area(R, x, y, w, h, fn) {
    for (var j = 0; j < h; j++) {
      var last: any = null, from = 0;
      for (var i = 0; i <= w; i++) {
        var c = i < w ? fn(i, j) : null;
        if (c !== last) { if (last) R(x + from, y + j, i - from, 1, last); last = c; from = i; }
      }
    }
  }
  function stamp(R, x, y, rows, map) {
    area(R, x, y, rows[0].length, rows.length, function (i, j) { return map[rows[j].charAt(i)] || null; });
  }
  /* a five-point star cut in facets, r px to the tip */
  function star(R, cx, cy, r, C, i) {
    var al = Math.PI / 5, ri = r * 0.45;
    area(R, cx - r, cy - r, r * 2 + 1, r * 2 + 1, function (u, v) {
      var dx = u - r, dy = v - r, a = Math.atan2(dx, -dy), k = Math.round(a / (al * 2)), t = a - k * al * 2, m = Math.abs(t);
      var rho = r * ri * Math.sin(al) / (r * Math.sin(m) + ri * Math.sin(al - m)), d = Math.sqrt(dx * dx + dy * dy);
      return d > rho ? null : d > rho - 1.6 && r > 12 ? C[Math.min(6, i + 2)] : t < 0 ? C[i + 1] : C[i - 1];
    });
  }
  var STAR7 = ['...a...', '...a...', 'aaaabbb', '.aabbb.', '..aab..', '.aa.bb.', '.a...b.'];
  function star7(R, x, y, C, i) { stamp(R, x, y, STAR7, { a: C[i + 1], b: C[i] }); }
  function word(R, text, x, y, col, s) {
    for (var k = 0; k < text.length; k++) {
      var gl = GL[text.charAt(k)];
      if (!gl) { x += 2 * s; continue; }
      for (var r = 0; r < gl.length; r++) for (var c = 0; c < gl[r].length; c++) if (gl[r].charAt(c) === '1') R(x + c * s, y + r * s, s, s, col);
      x += (gl[0].length + 1) * s;
    }
    return x;
  }
  function wordW(text, s) { return word(function () {}, text, 0, 0, '', s) - s; }

  /* ── floors ────────────────────────────────────────────────────── */
  function boards(R, x, y, w, h, C, i, ph, seed) {
    for (var j = 0, r = 0; j < h; j += ph, r++) {
      var a = -Math.floor(hash(r, seed, 1) * 40), hh = Math.min(ph, h - j);
      while (a < w) {
        var l = 34 + Math.floor(hash(a, r, seed) * 40), n = hash(a, r, seed + 5), x0 = Math.max(0, a), x1 = Math.min(w, a + l);
        if (x1 > x0) {
          var t = n < 0.16 ? -1 : 0, X = x + x0, Y = y + j, W0 = x1 - x0;
          R(X, Y, W0, hh, C[i + t]); R(X, Y, W0, 1, C[i + t + 1]); if (hh === ph) R(X, Y + ph - 1, W0, 1, C[i - 1 + (t < 0 ? 0 : t)]);
          if (x1 < w) R(X + W0 - 1, Y, 1, hh, C[Math.max(0, i - 2)]);
          if (W0 > 26 && ph > 5) {
            if (n > 0.55) { R(X + 6, Y + 3, W0 >> 1, 1, C[i + t - 1]); R(X + 10, Y + 5, W0 >> 2, 1, C[i + t - 1]); }
            if (n > 0.86) { R(X + (W0 >> 1), Y + 2, 4, 1, C[i + t - 1]); R(X + (W0 >> 1) - 1, Y + 3, 6, 2, C[i + t - 1]); R(X + (W0 >> 1) + 1, Y + 3, 2, 2, C[Math.max(0, i - 2)]); }
          }
        }
        a += l;
      }
    }
  }
  function tiles(R, x, y, w, h, s, pick) {
    for (var j = 0; j < h; j += s) for (var i = 0; i < w; i += s) {
      var p = pick(i / s, j / s), C = p[0], t = p[1], ww = Math.min(s, w - i), hh = Math.min(s, h - j);
      R(x + i, y + j, ww, hh, C[t]); R(x + i, y + j, ww, 1, C[t + 1]); R(x + i, y + j, 1, hh, C[t + 1]);
      R(x + i, y + j + hh - 1, ww, 1, C[t - 1]); R(x + i + ww - 1, y + j, 1, hh, C[t - 1]);
    }
  }
  function chips(R, x, y, w, h, s, seed, cols) {   /* terrazzo: a few stones set in some of the slabs */
    for (var j = 0; j < h; j += s) for (var i = 0; i < w; i += s) {
      if (hash(i, j, seed) > 0.42) continue;
      for (var k = 0; k < 3; k++) {
        var a = hash(i + k, j, seed + 1), b = hash(i, j + k, seed + 2);
        R(x + i + 3 + Math.floor(a * (s - 7)), y + j + 3 + Math.floor(b * (s - 6)), a > 0.5 ? 3 : 2, 2, cols[(k + i + j) % cols.length]);
      }
    }
  }
  /* woven runner: gold cord, a key-pattern border, a field of lozenges. `v` = it runs north to south */
  function runner(R, x, y, w, h, C, v, seed, ends) {
    var L = v ? h : w, D = v ? w : h, mid = D / 2;
    area(R, x, y, w, h, function (i, j) {
      var a = v ? j : i, b = v ? i : j, e = Math.min(b, D - 1 - b);
      if (ends) e = Math.min(e, ends & 1 ? a : 99, ends & 2 ? L - 1 - a : 99);
      if (e === 0) return C[0];
      if (e < 3) return (a + b) % 4 < 2 ? GLD[3] : GLD[2];
      if (e === 3) return C[0];
      if (e < 9) {
        var m = a % 12, n = e - 4;
        if (n === 0 || n === 4) return m < 10 ? C[1] : GLD[2];
        return m === 1 || m === 9 || (n === 2 && m > 1 && m < 6) || (m === 5 && n > 1) ? GLD[2] : C[1];
      }
      if (e === 9) return GLD[2];
      var wear = Math.abs(b - mid + 3 * Math.sin(a / 37 + seed)) < 4 + 3 * Math.sin(a / 23 + seed) ? 1 : 0;
      var cell = 28, u = ((a + 9) % cell) - cell / 2, q0 = Math.abs(u) + Math.abs(b - mid + 0.5) * 1.1;
      if (q0 < 3) return GLD[3 - wear];
      if (q0 < 6) return C[1 + wear];
      if (q0 < 8) return C[4];
      if (q0 > 12 && q0 < 14) return C[3 + wear];
      var u2 = ((a + 9 + cell / 2) % cell) - cell / 2, q1 = Math.abs(u2) + Math.abs(Math.abs(b - mid + 0.5) - (mid - 13));
      if (q1 < 2.5) return GLD[2];
      return C[(b + (a >> 1)) % 6 === 0 ? 2 + wear : wear ? 3 : 2 + ((b % 4) === 0 ? 1 : 0)];
    });
  }
  function fringe(R, x, y, w, down) {
    for (var i = 1; i < w - 1; i += 3) { R(x + i, y, 2, 3 + (i % 4 ? 1 : 0), GLD[4]); R(x + i + 1, y + (down ? 1 : 0), 1, 3, GLD[2]); }
  }
  function disc(R, cx, cy, rx, ry, fn) {
    area(R, cx - rx, cy - ry, rx * 2, ry * 2, function (i, j) {
      var a = (i - rx + 0.5) / rx, b = (j - ry + 0.5) / ry, d = Math.sqrt(a * a + b * b);
      return d < 1 ? fn((1 - d) * Math.min(rx, ry), Math.atan2(b, a), i, j) : null;
    });
  }

  /* ── wall faces: x, y = top left of the 26 px band ─────────────── */
  function rail(R, x, y, w, C) {      /* gilt crown on top, dark plinth at the floor */
    R(x, y, w, 1, GLD[4]); R(x, y + 1, w, 1, GLD[2]); R(x, y + 2, w, 1, C[0]);
    R(x, y + FACE - 5, w, 1, GLD[3]); R(x, y + FACE - 4, w, 4, C[1]); R(x, y + FACE - 4, w, 1, C[2]); R(x, y + FACE - 1, w, 1, C[0]);
  }
  function padded(R, x, y, w, C, i) {   /* buttoned velvet, a gold stud at each crossing */
    area(R, x, y, w, FACE, function (a, b) {
      var X = x + a, u = (X + b) % 14, v = (X - b + 1400) % 14;
      if (u < 2 && v < 2) return GLD[u + v < 2 ? 5 : 3];
      if (u === 0 || v === 0) return C[i - 2];
      return u < 3 && v > 9 ? C[i - 1] : v < 5 && u > 3 ? C[i + 1] : u > 10 || v > 10 ? C[i - 1] : C[i];
    });
    rail(R, x, y, w, C);
  }
  function pilaster(R, x, y, C) {
    R(x - 1, y - 2, 14, FACE + 2, C[0]);
    R(x, y - 2, 12, 5, GLD[3]); R(x, y - 2, 12, 1, GLD[5]); R(x, y + 2, 12, 1, GLD[1]);
    R(x + 1, y + 3, 10, 18, C[2]); R(x + 1, y + 3, 2, 18, C[4]); R(x + 4, y + 4, 1, 16, C[1]); R(x + 5, y + 4, 1, 16, C[3]); R(x + 7, y + 4, 1, 16, C[1]); R(x + 10, y + 3, 1, 18, C[1]);
    R(x, y + 20, 12, 6, GLD[2]); R(x, y + 20, 12, 1, GLD[4]); R(x, y + 25, 12, 1, GLD[0]);
  }
  function drape(R, x, y, w, h, C, i, seed) {   /* gathered cloth */
    var a = 0, k = 0;
    while (a < w) {
      var f = Math.min(w - a, 6 + Math.floor(hash(k, seed, 3) * 4)), X = x + a, d = hash(k, seed, 4) < 0.5 ? 0 : 1;
      R(X, y, f, h - d, C[i]); R(X, y, 1, h - d, C[i - 1]); R(X + 1, y, 2, h - d, C[i + 1]); if (f > 6) R(X + 2, y + 2, 1, h - 6, C[i + 2]);
      R(X + f - 2, y, 2, h - d, C[i - 1]); R(X + f - 1, y, 1, h, C[i - 2]);
      a += f; k++;
    }
  }
  function pelmet(R, x, y, w, C) {
    for (var a = 0; a < w; a += 16) {
      var f = Math.min(16, w - a);
      area(R, x + a, y, f, 10, function (i, j) {
        var dip = 9 - Math.abs(i - 7.5) * 0.62;
        return j > dip ? null : j > dip - 1.6 ? GLD[4] : j > dip - 2.6 ? GLD[2] : i < 5 ? C[4] : i > 11 ? C[2] : C[3];
      });
    }
    R(x, y, w, 2, GLD[4]); R(x, y + 2, w, 1, GLD[1]);
  }
  function shot(R, x, y, w, h, k, C) {   /* a framed photograph of an episode nobody remembers */
    R(x + 1, y + h, w, 1, C[0]); bev(R, x, y, w, h, GLD, 3); R(x + 2, y + 2, w - 4, h - 4, CRM[4]);
    var X = x + 3, Y = y + 3, W0 = w - 6, H0 = h - 6, m = X + (W0 >> 1);
    if (k === 0) {          /* the wheel */
      R(X, Y, W0, H0, VIO[2]); R(m - 3, Y, 7, H0, BUT[4]); R(m - 1, Y, 2, H0, MAG[3]); R(m - 3, Y + 3, 7, 2, TEA[4]); R(m, Y + 3, 1, 1, CRM[6]);
    } else if (k === 1) {   /* two contestants and a gap where the third was */
      R(X, Y, W0, H0, TEA[2]); R(X + 1, Y + 2, 2, 2, CRM[4]); R(X, Y + 4, 4, H0 - 4, MAG[4]); R(X + W0 - 4, Y + 2, 2, 2, CRM[3]); R(X + W0 - 5, Y + 4, 4, H0 - 4, BUT[4]);
    } else if (k === 2) {   /* the curtain, closed */
      for (var i = 0; i < W0; i += 3) { R(X + i, Y, 3, H0, WIN[3]); R(X + i, Y, 1, H0, WIN[1]); } R(X, Y, W0, 1, GLD[4]);
    } else {                /* applause: hands only */
      R(X, Y, W0, H0, MAG[1]); R(X + 1, Y + 3, 2, H0 - 3, CRM[4]); R(X + 5, Y + 2, 2, H0 - 2, CRM[5]); R(X + W0 - 2, Y + 4, 2, H0 - 4, CRM[3]);
    }
  }
  function sconce(R, x, y) {
    R(x - 1, y + 7, 4, 7, GLD[2]); R(x - 1, y + 7, 1, 7, GLD[4]); R(x, y + 14, 2, 2, GLD[1]);
    R(x - 4, y + 5, 10, 2, GLD[3]); R(x - 4, y + 5, 10, 1, GLD[5]);
    R(x - 4, y, 3, 5, LAMP[1]); R(x + 3, y, 3, 5, LAMP[1]); R(x - 3, y + 1, 1, 3, LAMP[0]); R(x + 4, y + 1, 1, 3, LAMP[0]);
  }
  function starDoor(R, x, y, C, k) {    /* a dressing-room door: 18 wide, a gold star, a name card */
    R(x - 2, y + 1, 22, FACE - 1, C[0]); R(x - 1, y + 1, 20, FACE - 1, WOD[4]); R(x - 1, y + 1, 1, FACE - 1, WOD[5]); R(x + 18, y + 1, 1, FACE - 1, WOD[2]);
    R(x + 1, y + 3, 16, FACE - 3, C[1]); R(x + 1, y + 3, 15, FACE - 3, C[3]); R(x + 1, y + 3, 1, FACE - 3, C[4]); R(x + 15, y + 3, 2, FACE - 3, C[2]);
    star7(R, x + 5, y + 5, GLD, 4);
    R(x + 4, y + 14, 9, 3, CRM[5]); R(x + 5, y + 15, 4 + (k % 3), 1, CRM[1]);
    R(x + 13, y + 18, 2, 2, GLD[5]); R(x + 1, y + 24, 16, 2, GLD[2]); R(x + 1, y + 24, 16, 1, GLD[4]);
    if (k & 1) { R(x + 1, y + 25, 16, 1, LAMP[1]); }    /* somebody is still in there */
  }
  function brick(R, x, y, w, h, C, i, seed) {
    R(x, y, w, h, C[i - 2]);
    for (var j = 0, r = 0; j < h; j += 5, r++) for (var a = (r & 1 ? -6 : 0); a < w; a += 12) {
      var x0 = Math.max(0, a), x1 = Math.min(w, a + 11), t = hash(a, r, seed), c = i + (t < 0.2 ? -1 : t > 0.88 ? 1 : 0), hh = Math.min(4, h - j);
      if (x1 <= x0) continue;
      R(x + x0, y + j, x1 - x0, hh, C[c]); R(x + x0, y + j, x1 - x0, 1, C[c + 1]); if (hh > 3) R(x + x0, y + j + 3, x1 - x0, 1, C[c - 1]);
    }
  }
  /* the back of a painted flat: canvas tacked on a timber frame, a brace, the numbers of the set */
  function flatBack(R, x, y, w, h, k) {
    R(x - 1, y - 1, w + 2, h + 1, PLM[0]); R(x, y, w, h, CRM[2]);
    for (var i = 5; i < w - 4; i += 9) R(x + i, y + 3, 1, h - 6, CRM[1]);
    R(x + 6, y + 4, 5, 2, CRM[3]); R(x + w - 14, y + h - 9, 7, 3, CRM[1]);
    R(x, y, w, 3, WOD[4]); R(x, y, w, 1, WOD[5]); R(x, y + h - 3, w, 3, WOD[3]); R(x, y + h - 1, w, 1, WOD[1]);
    R(x, y, 3, h, WOD[4]); R(x, y, 1, h, WOD[5]); R(x + w - 3, y, 3, h, WOD[3]); R(x + w - 1, y, 1, h, WOD[1]);
    for (i = 0; i < h - 6; i++) { var a = Math.round(i * (w - 8) / (h - 6)); R(k & 1 ? x + w - 6 - a : x + 3 + a, y + 3 + i, 4, 1, WOD[3]); R(k & 1 ? x + w - 6 - a : x + 3 + a, y + 3 + i, 1, 1, WOD[5]); }
    word(R, ['B', 'C', 'A', 'S'][k % 4], x + (k & 1 ? 6 : w - 12), y + 6, WIN[3], 2);
  }
  function flightCase(R, x, y, w, h, C) {    /* a road case: ply panels, steel corners, a butterfly latch */
    R(x - 1, y - 1, w + 2, h + 2, STE[0]); bev(R, x, y, w, h, C, 2);
    R(x, y + (h >> 1) - 1, w, 2, STE[4]); R(x, y + (h >> 1), w, 1, STE[2]);
    [[0, 0], [w - 4, 0], [0, h - 4], [w - 4, h - 4]].forEach(function (p) { R(x + p[0], y + p[1], 4, 4, STE[4]); R(x + p[0], y + p[1], 4, 1, STE[6]); R(x + p[0] + 1, y + p[1] + 2, 2, 1, STE[2]); });
    R(x + (w >> 1) - 2, y + (h >> 1) - 3, 5, 6, STE[5]); R(x + (w >> 1), y + (h >> 1) - 2, 1, 4, STE[1]);
  }
  function dummy(R, x, y, C, k) {      /* a dressmaker's figure on a pole, 26 tall */
    R(x + 5, y + 18, 2, 7, WOD[3]); R(x + 1, y + 24, 10, 2, WOD[2]); R(x + 1, y + 24, 10, 1, WOD[4]);
    if (k & 1) { R(x + 3, y - 5, 6, 6, CRM[4]); R(x + 3, y - 5, 2, 6, CRM[5]); R(x + 8, y - 5, 1, 6, CRM[2]); R(x + 5, y + 1, 2, 1, CRM[2]); }
    else { R(x + 5, y - 1, 2, 2, WOD[4]); R(x + 4, y - 2, 4, 1, GLD[4]); }
    turn(R, x + 6, y + 1, [[2, 4], [5, 5], [3, 4], [2, 3], [2, 4], [3, 5]], C, 3);
    R(x + 6, y + 3, 1, 14, C[2]); R(x + 2, y + 10, 8, 1, C[1]);
  }

  /* ── screens: [x, y, channel] of a 14x10 picture ───────────────── */
  var TVS = [[230, 174, 1], [230, 191, 0], [499, 174, 0], [499, 191, 2], [787, 174, 3], [787, 191, 5],
    [263, 316, 4], [263, 333, 0], [172, 316, 2], [172, 333, 0], [462, 34, 3]];
  function tvBox(R, x, y, C) {   /* x, y = its picture */
    R(x - 4, y - 4, 22, 19, STE[0]); bev(R, x - 3, y - 3, 20, 17, C, 2); R(x - 1, y - 1, 16, 12, STE[0]);
    R(x, y + 11, 9, 1, C[1]); R(x + 11, y + 11, 1, 2, GLD[4]); R(x + 13, y + 11, 1, 2, REDL);
    R(x - 1, y + 14, 3, 3, STE[1]); R(x + 12, y + 14, 3, 3, STE[1]);
  }
  /* P draws one rect; t is a slow whole step. Under 3 Hz, always */
  function channel(P, x, y, k, t) {
    var i;
    if (k === 0) {         /* snow */
      P(x, y, 14, 10, '#6C7690');
      for (i = 0; i < 9; i++) {
        var a = Math.floor(hash(i, t % 7, x) * 11), b = Math.floor(hash(i, t % 7, y + 3) * 9);
        P(x + a, y + b, 2 + i % 3, 1, i % 3 ? '#D6DCE4' : '#2C3044');
      }
    } else if (k === 1) {  /* bars, with a dark line rolling through */
      var bar = ['#E8E2D0', '#F0D050', '#40D8E0', '#50D868', '#E860C8', '#F04858', '#4858E8'];
      for (i = 0; i < 7; i++) P(x + i * 2, y, 2, 10, bar[i]);
      P(x, y + t % 10, 14, 1, '#281C38');
    } else if (k === 2) {  /* an eye. it follows the carpet */
      var e = [0, 0, 1, 2, 2, 1, 0, -1, -2, -2, -1, 0][t % 12];
      P(x, y, 14, 10, '#28104C'); P(x + 2, y + 3, 10, 4, '#F0E8E0'); P(x + 4, y + 2, 6, 6, '#F0E8E0');
      if (t % 17 === 0) { P(x + 2, y + 2, 10, 6, '#28104C'); P(x + 2, y + 5, 10, 1, '#E860C8'); }
      else { P(x + 5 + e, y + 3, 4, 4, '#E040A0'); P(x + 6 + e, y + 4, 2, 2, '#180830'); }
    } else if (k === 3) {  /* a smile and nothing round it */
      P(x, y, 14, 10, '#0C3444'); P(x + 1, y + 3, 12, 3, '#F0ECE0'); P(x + 2, y + 6, 10, 1, '#F0ECE0'); P(x + 4, y + 7, 6, 1, '#F0ECE0');
      for (i = 3; i < 12; i += 2) P(x + i, y + 3, 1, 4, '#30B8C8'); P(x, y + 2, 1, 2, '#30B8C8'); P(x + 13, y + 2, 1, 2, '#30B8C8');
      if (t % 13 === 5) P(x + 1, y + 4, 12, 3, '#0C3444');
    } else if (k === 4) {  /* the wheel, still turning */
      P(x, y, 14, 10, '#301050'); P(x + 3, y, 8, 10, '#F0C040'); P(x + 2, y + 2, 10, 6, '#F0C040');
      if (t & 1) { P(x + 6, y, 2, 10, '#D83878'); P(x + 2, y + 4, 10, 2, '#D83878'); }
      else { P(x + 3, y + 1, 2, 2, '#D83878'); P(x + 5, y + 3, 4, 4, '#D83878'); P(x + 9, y + 7, 2, 2, '#D83878'); P(x + 9, y + 1, 2, 2, '#D83878'); P(x + 3, y + 7, 2, 2, '#D83878'); }
    } else {               /* leader: the count never reaches one */
      P(x, y, 14, 10, '#D8B868'); P(x + 6, y, 1, 10, '#80582C'); P(x, y + 4, 14, 1, '#80582C'); P(x + 4, y + 1, 6, 8, '#F0DCA0');
      var n = (t >> 1) % 3; P(x + 5, y + 2, 4, 1, '#50301C'); P(x + 8, y + 2, 1, 6, '#50301C'); P(x + 5, y + 7, 4, 1, '#50301C');
      if (n < 2) P(x + 5, y + 4, 4, 1, '#50301C'); if (n === 1) { P(x + 5, y + 2, 1, 3, '#50301C'); P(x + 8, y + 3, 1, 1, '#F0DCA0'); }
    }
  }

  /* ── what sits on the walls' backs: rigging, ducts, an audience ── */
  function duct(R, x, y, l, v) {
    if (v) {
      R(x - 1, y, 14, l, CAP[0]); R(x, y, 12, l, STE[2]); R(x + 1, y, 3, l, STE[3]); R(x + 9, y, 3, l, STE[1]);
      for (var i = 6; i < l; i += 22) { R(x - 1, y + i, 14, 3, STE[3]); R(x - 1, y + i, 14, 1, STE[4]); R(x - 1, y + i + 3, 14, 1, CAP[0]); }
    } else {
      R(x, y - 1, l, 14, CAP[0]); R(x, y, l, 12, STE[2]); R(x, y + 1, l, 2, STE[4]); R(x, y + 9, l, 3, STE[1]);
      for (i = 6; i < l; i += 22) { R(x + i, y - 1, 3, 14, STE[3]); R(x + i, y - 1, 1, 14, STE[4]); R(x + i + 3, y - 1, 1, 14, CAP[0]); }
    }
  }
  function catwalk(R, x, y, l) {
    R(x, y, l, 20, CAP[0]); R(x, y + 3, l, 13, STE[1]);
    for (var i = 0; i < l; i += 4) R(x + i, y + 4, 2, 11, STE[2]);
    for (i = 0; i < l; i += 32) R(x + i, y + 3, 2, 13, STE[3]);
    R(x, y, l, 2, STE[3]); R(x, y, l, 1, STE[4]); R(x, y + 16, l, 2, STE[3]); R(x, y + 16, l, 1, STE[4]);
    for (i = 10; i < l; i += 32) { R(x + i, y - 1, 3, 5, STE[4]); R(x + i, y + 15, 3, 5, STE[4]); }
  }
  function truss(R, x, y, l) {
    R(x, y - 1, l, 12, CAP[0]);
    for (var i = 0; i < l; i++) { var t = i % 16, b = t < 8 ? t : 16 - t; R(x + i, y + 1 + b, 1, 2, STE[2]); }
    R(x, y, l, 2, STE[4]); R(x, y, l, 1, STE[5]); R(x, y + 9, l, 2, STE[3]); R(x, y + 9, l, 1, STE[4]);
  }
  function parcan(R, x, y, lens) {
    R(x + 3, y - 2, 2, 4, STE[4]); R(x - 1, y + 1, 10, 9, CAP[0]); R(x, y + 1, 8, 6, STE[3]); R(x, y + 1, 3, 6, STE[5]); R(x + 6, y + 1, 2, 6, STE[2]);
    R(x - 1, y + 7, 10, 2, STE[4]); if (lens) R(x + 1, y + 8, 6, 2, lens);
  }
  /* an empty house. front = facing you; somebody has left figures in a few of the seats */
  function seats(R, x, y, n, C, front, seed) {
    for (var i = 0; i < n; i++) {
      var X = x + i * 20, k = hash(i, seed, 11);
      R(X - 1, y + 2, 20, 17, CAP[0]);
      R(X + 1, y + 1, 16, 12, C[2]); R(X + 3, y, 12, 1, C[3]); R(X + 1, y + 1, 16, 1, C[3]); R(X + 1, y + 1, 2, 12, C[3]); R(X + 15, y + 2, 2, 11, C[1]);
      if (front) {
        R(X + 5, y + 4, 1, 7, C[1]); R(X + 9, y + 4, 1, 7, C[1]); R(X + 13, y + 4, 1, 7, C[1]);
        if (k > 0.3) { R(X + 2, y + 11, 14, 4, C[3]); R(X + 2, y + 11, 14, 1, C[4]); R(X + 2, y + 15, 14, 2, C[1]); }
        else { R(X + 2, y + 9, 14, 5, C[1]); R(X + 2, y + 9, 14, 1, C[3]); }
        R(X - 1, y + 9, 3, 8, WOD[2]); R(X - 1, y + 9, 3, 1, WOD[4]);
      } else { R(X + 1, y + 12, 16, 6, C[1]); R(X + 1, y + 12, 16, 1, GLD[1]); R(X + 8, y + 5, 2, 2, GLD[2]); }
      if (k > 0.86) {        /* a television wearing a collar */
        R(X + 3, y - 7, 13, 11, STE[0]); R(X + 4, y - 6, 11, 9, STE[3]); R(X + 4, y - 6, 11, 1, STE[4]);
        if (front) { R(X + 5, y - 4, 8, 6, STE[0]); R(X + 6, y - 2, 2, 2, STE[5]); R(X + 10, y - 2, 2, 2, STE[5]); R(X + 4, y + 4, 11, 8, STE[1]); R(X + 8, y + 4, 3, 3, CRM[3]); }
        else { R(X + 6, y - 3, 7, 1, STE[1]); R(X + 6, y - 1, 7, 1, STE[1]); }
      } else if (k > 0.74) { /* a shop-window head */
        R(X + 5, y - 5, 8, 8, STE[0]); R(X + 6, y - 5, 6, 7, CRM[2]); R(X + 6, y - 5, 2, 7, CRM[3]); if (front) { R(X + 3, y + 3, 12, 8, PLM[2]); R(X + 3, y + 3, 12, 1, PLM[3]); }
      }
    }
  }
  function cableRun(R, pts, col, hi) {   /* right-angled runs with a rounded corner */
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]);
      var w = Math.abs(a[0] - b[0]) + 2, h = Math.abs(a[1] - b[1]) + 2;
      R(x0, y0, w, h, col); if (w > h) R(x0, y0, w, 1, hi); else R(x0, y0, 1, h, hi);
    }
  }

  function medal(R, x, y, s, C) {   /* a wing's letter, woven where its runner meets the boards */
    disc(R, x, y, 13, 13, function (d) { return d < 1 ? C[0] : d < 3 ? GLD[4] : C[1]; });
    word(R, s, x - Math.floor(wordW(s, 2) / 2), y - 5, GLD[5], 2);
  }
  function hueAt(tx, ty) {
    if (tx >= 53) return COB;
    if (tx < 14) return ty > 19 ? SAG : WIN;
    return WING[tx < 24 ? 0 : tx < 33 ? 1 : tx < 42 ? 2 : 3];
  }

  PAINT.g_hall = function (R, g, room, c) {
    var W0 = room.w, H0 = room.h, x, y, i;
    function solid(tx, ty) { return at(room, tx, ty) === '#'; }

    /* 1. the mass: framing timber, then what is stored and slung over it */
    R(0, 0, W0 * T, H0 * T, CAP[1]);
    for (x = 0; x < W0 * T; x += 24) { R(x, 0, 3, H0 * T, CAP[2]); R(x + 3, 0, 1, H0 * T, CAP[0]); }
    for (y = 8; y < H0 * T; y += 40) { R(0, y, W0 * T, 4, CAP[2]); R(0, y, W0 * T, 1, CAP[3]); R(0, y + 4, W0 * T, 1, CAP[0]); }
    /* the house over the lobby: five rows, an aisle, a gilt balcony */
    for (i = 0; i < 5; i++) {
      R(0, 6 + i * 27, 240, 26, i & 1 ? CAP[2] : CAP[1]); R(0, 6 + i * 27, 240, 1, CAP[3]);
      seats(R, 5, 13 + i * 27, 5, WIN, true, i); seats(R, 137, 13 + i * 27, 5, WIN, true, i + 9);
      R(108, 8 + i * 27, 24, 24, PLM[2]); R(108, 8 + i * 27, 24, 2, PLM[4]); R(108, 30 + i * 27, 24, 2, PLM[0]); R(108, 17 + i * 27, 24, 1, PLM[0]); R(108, 18 + i * 27, 24, 1, PLM[4]); R(112, 26 + i * 27, 16, 1, PLM[3]); R(111, 12 + i * 27, 3, 2, LAMP[1]);
    }
    R(0, 144, 240, 12, WIN[1]); R(0, 144, 240, 2, GLD[4]); R(0, 146, 240, 1, GLD[1]); R(0, 154, 240, 2, GLD[2]);
    for (x = 6; x < 236; x += 20) { R(x, 148, 12, 5, WIN[2]); R(x, 148, 12, 1, WIN[3]); R(x + 5, 149, 2, 2, GLD[4]); }
    duct(R, 9, 160, 306, true); cableRun(R, [[25, 160], [25, 330]], WIN[2], WIN[4]);
    /* the grid over the stages */
    truss(R, 240, 3, 624);
    for (x = 252, i = 0; x < 850; x += 24, i++) parcan(R, x, 11, i % 5 === 3 ? null : [PNK, CYL, LAMP[1], '#9A78FF'][Math.max(0, Math.min(3, Math.floor((x - 232) / 145)))]);
    [[376, 52, 118], [520, 52, 118], [664, 52, 118], [376, 356, 106], [520, 356, 106], [664, 356, 106]].forEach(function (d, n) {
      if (n % 3 === 1) {       /* a ladder and hung sandbags instead of the duct */
        for (var l = 0; l < d[2]; l += 8) { R(d[0] + 9, d[1] + l + 3, 8, 2, WOD[3]); R(d[0] + 9, d[1] + l + 5, 8, 1, CAP[0]); } R(d[0] + 7, d[1], 3, d[2], WOD[3]); R(d[0] + 7, d[1], 1, d[2], WOD[5]); R(d[0] + 16, d[1], 3, d[2], WOD[2]);
        [18, 62, 88].forEach(function (b, m) { R(d[0] + 20, d[1], 1, b, STE[4]); turn(R, d[0] + 20 + (m & 1) * 3, d[1] + b, [[2, 1], [2, 3, 1], [8, 4], [2, 3, -1]], n > 2 ? WIN : SAG, 3); });
      } else { duct(R, d[0] + 7, d[1], d[2], true); cableRun(R, [[d[0] + 21, d[1]], [d[0] + 21, d[1] + 30 + n * 9], [d[0] + 24, d[1] + 30 + n * 9], [d[0] + 24, d[1] + d[2]]], WIN[2], WIN[4]); }
    });
    duct(R, 806, 30, 140, true); catwalk(R, 806, 120, 58); duct(R, 836, 30, 86, true);
    /* a marquee star waiting over the vault */
    R(864, 0, 224, 118, CAP[1]); truss(R, 864, 3, 224); catwalk(R, 864, 88, 224);
    disc(R, 960, 50, 34, 34, function (d) { return d < 2 ? STE[3] : d < 4 ? CAP[0] : CAP[2]; }); star(R, 960, 50, 30, GLD, 2);
    for (i = 0; i < 10; i++) { var sa = i * Math.PI / 5 - Math.PI / 2, sr = i & 1 ? 13 : 27; R(Math.round(960 + Math.cos(sa) * sr) - 1, Math.round(50 + Math.sin(sa) * sr) - 1, 3, 3, i % 4 === 1 ? CRM[2] : LAMP[1]); }
    seats(R, 868, 28, 2, COB, true, 30); seats(R, 868, 58, 2, COB, true, 36); seats(R, 1010, 28, 3, COB, true, 32); seats(R, 1010, 58, 3, COB, true, 33);
    duct(R, 1060, 118, 270, true);
    /* stores between the service alcove and the first stage */
    duct(R, 236, 326, 140, true); flightCase(R, 198, 346, 30, 20, WIN); flightCase(R, 200, 372, 26, 18, TEA); flightCase(R, 198, 396, 30, 22, PLM); flightCase(R, 202, 424, 22, 16, BUT);
    /* stores south of the vault */
    catwalk(R, 800, 396, 288); duct(R, 806, 326, 66, true); duct(R, 832, 326, 66, true);
    flightCase(R, 872, 424, 34, 22, COB); flightCase(R, 912, 428, 24, 18, WIN); flightCase(R, 944, 422, 40, 24, STE); flightCase(R, 992, 428, 26, 18, TEA); flightCase(R, 1026, 424, 30, 22, PLM);
    /* the front rows, from behind: they watch you too */
    R(0, 470, W0 * T, 42, CAP[1]); R(0, 490, W0 * T, 1, CAP[3]); seats(R, 4, 474, 54, WIN, false, 21); seats(R, -6, 494, 55, WIN, false, 22);

    /* 2. floors */
    tiles(R, 32, 192, 192, 128, 16, function (i, j) { return (i + j) & 1 ? [CRM, hash(i, j, 2) < 0.2 ? 1 : 2] : [WIN, hash(i, j, 3) < 0.25 ? 2 : 3]; });
    chips(R, 32, 192, 192, 128, 16, 5, [CRM[3], WIN[4], GLD[3], CRM[1]]);
    area(R, 32, 192, 192, 128, function (a, b) {      /* brass strip and dark kerb round the lobby */
      var e = Math.min(a, b, 191 - a, 127 - b); return e < 5 ? PLM[e < 1 ? 1 : 2] : e < 7 ? GLD[e === 5 ? 4 : 2] : null;
    });
    disc(R, 120, 250, 50, 50, function (d, a) {
      return d < 1 ? PLM[0] : d < 3 ? GLD[4] : d < 4 ? GLD[1] : d < 11 ? (Math.floor((a + 7) * 24 / Math.PI) & 1 ? CRM[3] : PLM[2]) : d < 12 ? GLD[1] : d < 14 ? GLD[4] : (Math.floor(d) % 9 === 0 ? WIN[1] : WIN[2]);
    });
    star(R, 120, 250, 34, GLD, 3);
    boards(R, 224, 208, 624, 112, WAL, 3, 8, 1);
    for (x = 224; x < 848; x += 72) { R(x, 208, 1, 32, WAL[1]); R(x + 36, 288, 1, 32, WAL[1]); }
    runner(R, 224, 240, 624, 48, WIN, false, 1, 0);
    boards(R, 80, 320, 48, 32, SAG, 3, 8, 4);
    R(224, 208, 4, 112, GLD[2]); R(224, 208, 1, 112, GLD[4]); R(227, 208, 1, 112, GLD[0]);

    var bays = [256, 400, 544, 688];
    bays.forEach(function (bx, k) {
      var C = WING[k], n = 48, s = 352;
      if (k === 0) {
        boards(R, bx, n, 112, 128, MAG, 3, 8, 7); boards(R, bx, s, 112, 112, PLM, 2, 8, 9);
        disc(R, bx + 56, 100, 40, 27, function (d, a) { return d < 1 ? MAG[0] : d < 3 ? GLD[4] : d < 9 ? (Math.floor((a + 7) * 12 / Math.PI) & 1 ? MAG[4] : MAG[1]) : d < 10 ? GLD[2] : MAG[2]; });
        star(R, bx + 56, 100, 15, MAG, 4);
        /* the plan of a set nobody built, in tape */
        [[14, 24, 62, 2], [14, 24, 2, 58], [14, 80, 30, 2], [74, 24, 2, 26], [58, 80, 34, 2], [90, 60, 2, 22]].forEach(function (p) { R(bx + p[0], s + p[1], p[2], p[3], MAG[5]); R(bx + p[0], s + p[1] + p[3], p[2], 1, PLM[0]); });
        cableRun(R, [[bx + 20, s + 2], [bx + 20, s + 14], [bx + 98, s + 14], [bx + 98, s + 100]], STE[1], STE[3]);
      } else if (k === 1) {
        tiles(R, bx, n, 112, 128, 16, function (i, j) { var z = (i + j + (j & 1)) & 3; return z === 0 ? [CRM, 2] : z === 2 ? [TEA, 2] : [TEA, 3]; });
        disc(R, bx + 56, 98, 36, 24, function (d) { return d < 1 ? TEA[0] : d < 3 ? GLD[4] : d < 7 ? TEA[1] : d < 8 ? TEA[5] : TEA[2]; });
        area(R, bx, s, 112, 112, function (a, b) {      /* painted scales, for the tank */
          var r = Math.floor(b / 8), X = (a + (r & 1 ? 8 : 0)) % 16 - 7.5, Y = b % 8, d = Math.sqrt(X * X + (Y + 1) * (Y + 1)), d2 = d;
          if (d > 8.4) { X = (a + (r & 1 ? 0 : 8)) % 16 - 7.5; Y += 8; d2 = Math.sqrt(X * X + (Y - 7) * (Y - 7)); return d2 < 2 ? TEA[1] : TEA[2]; }
          return d > 7.2 ? TEA[1] : d > 5.4 ? TEA[4] : d > 3.8 ? TEA[2] : TEA[3];
        });
      } else if (k === 2) {
        boards(R, bx, n, 112, 128, BUT, 3, 8, 13);
        disc(R, bx + 56, 112, 42, 30, function (d, a) { var b = Math.floor(d / 4); return d < 1 ? BUT[0] : d % 4 < 1 ? BUT[1] : (Math.floor((a + 7) * 14 / Math.PI + b) & 1) ? [WIN[3], BUT[4], WIN[2], CRM[3]][b & 3] : [WIN[2], BUT[3], WIN[3], CRM[2]][b & 3]; });
        for (var bj = 0; bj < 7; bj++) for (var bi = 0; bi < 7; bi++) for (var q0 = 0; q0 < 4; q0++) {    /* basket parquet */
          var t = hash(bi, bj, 17) < 0.2 ? 2 : 3;
          if ((bi + bj) & 1) { R(bx + bi * 16, s + bj * 16 + q0 * 4, 16, 4, BUT[t - (q0 & 1 ? 1 : 0)]); R(bx + bi * 16, s + bj * 16 + q0 * 4 + 3, 16, 1, BUT[1]); }
          else { R(bx + bi * 16 + q0 * 4, s + bj * 16, 4, 16, BUT[t - (q0 & 1)]); R(bx + bi * 16 + q0 * 4 + 3, s + bj * 16, 1, 16, BUT[1]); }
        }
      } else {
        boards(R, bx, n, 112, 128, VIO, 3, 8, 19);
        area(R, bx + 12, 62, 88, 70, function (a, b) {
          var e = Math.min(a, b, 87 - a, 69 - b), m = Math.abs(a - 43.5) * 0.62 + Math.abs(b - 34.5);
          return e < 1 ? VIO[0] : e < 3 ? GLD[3] : e < 8 ? ((a + b) % 8 < 4 ? MAG[3] : VIO[1]) : e < 9 ? GLD[2] : m < 5 ? GLD[4] : m < 14 ? MAG[2] : m < 16 ? VIO[5] : m > 26 && m < 28 ? VIO[4] : (Math.abs(a - 43.5) + b) % 14 < 2 ? VIO[1] : VIO[2];
        });
        area(R, bx, s, 112, 112, function (a, b) {      /* the hotel carpet */
          var r = Math.floor(b / 18), X = ((a + (r & 1 ? 12 : 0)) % 24) - 11.5, Y = b % 18 - 8.5, d = Math.max(Math.abs(X), Math.abs(X) * 0.5 + Math.abs(Y) * 0.95);
          return d > 10.4 ? VIO[1] : d > 7.6 ? VIO[4] : d > 5.2 ? VIO[2] : d > 2.6 ? MAG[3] : VIO[1];
        });
      }
      /* the wing's own runner: from the red carpet, through the door, on to the stage */
      runner(R, bx + 32, 168, 48, 72, C, true, k, 2);
      fringe(R, bx + 32, 165, 48, false);
      medal(R, bx + 56, 220, RANK_LABELS[k * 2], C);
    });

    /* the vault: cold slabs with gold run between them, a dial round the thing on show */
    tiles(R, 864, 144, 192, 240, 32, function (i, j) { return [ICE, (i * 3 + j * 5) % 7 < 2 ? 3 : 2]; });
    for (x = 864; x < 1056; x += 64) for (y = 144; y < 384; y += 64) { R(x + 31, y, 2, 64, GLD[2]); R(x, y + 31, 64, 2, GLD[2]); R(x + 28, y + 28, 8, 8, GLD[1]); R(x + 29, y + 29, 6, 6, GLD[4]); R(x + 30, y + 30, 4, 4, COB[1]); }
    area(R, 864, 144, 192, 240, function (a, b) { var e = Math.min(a, b, 191 - a, 239 - b); return e < 6 ? COB[e < 1 ? 0 : 1] : e < 8 ? GLD[e === 6 ? 4 : 2] : null; });
    runner(R, 848, 240, 208, 48, COB, false, 3, 3);
    disc(R, 968, 264, 56, 56, function (d, a) {
      var tk = Math.floor((a + 7) * 30 / Math.PI) % 5 === 0;
      return d < 1 ? COB[0] : d < 4 ? GLD[d < 2.5 ? 4 : 3] : d < 5 ? GLD[0] : d < 15 ? (tk ? GLD[4] : COB[1]) : d < 16 ? GLD[1] : d < 18 ? GLD[4] : ICE[(Math.floor(d / 6) & 1) + 1];
    });
    star(R, 968, 264, 32, GLD, 3);
    for (y = 240; y < 288; y += 12) { R(848, y, 16, 12, STE[2]); R(848, y, 16, 1, STE[4]); R(848, y + 11, 16, 1, STE[0]); R(851, y + 4, 3, 3, GLD[4]); R(859, y + 4, 3, 3, GLD[4]); }

    /* the alcove: poured concrete, a painted safe line, cables to the wall */
    tiles(R, 32, 352, 160, 112, 40, function (i, j) { return [SAG, (i * 2 + j) % 3 === 0 ? 3 : 4]; });
    [[52, 372], [124, 404], [90, 438], [160, 366]].forEach(function (p, n) { R(p[0], p[1], 14 + n * 3, 5, SAG[3]); R(p[0] + 3, p[1] + 5, 8, 2, SAG[3]); });
    cableRun(R, [[96, 322], [96, 392], [178, 392], [178, 356]], STE[1], STE[3]); cableRun(R, [[102, 322], [102, 382], [150, 382], [150, 352]], WIN[2], WIN[4]);
    area(R, 46, 392, 52, 34, function (a, b) { var e = Math.min(a, b, 51 - a, 33 - b); return e < 4 ? ((a + b) % 10 < 5 ? BUT[4] : STE[1]) : null; });

    /* 3. rims: every wall top meets the floor with a lit edge in the hue of its wing */
    for (y = 0; y < H0; y++) for (x = 0; x < W0; x++) if (solid(x, y)) {
      var X = x * T, Y = y * T, C = hueAt(x, y), up = !solid(x, y - 1), dn = !solid(x, y + 1), lf = !solid(x - 1, y), rt = !solid(x + 1, y);
      if (up) { R(X, Y, T, 6, C[1]); R(X, Y, T, 1, C[4]); R(X, Y + 1, T, 1, C[3]); R(X, Y + 6, T, 1, CAP[0]); }
      if (lf) { R(X, Y, 6, T, C[1]); R(X, Y, 1, T, C[4]); R(X + 6, Y, 1, T, CAP[0]); }
      if (rt) { R(X + 10, Y, 6, T, C[1]); R(X + 15, Y, 1, T, C[3]); R(X + 9, Y, 1, T, CAP[0]); }
      if (dn) { R(X, Y + T - FACE - 6, T, 6, C[1]); R(X, Y + T - FACE - 6, T, 1, C[3]); }
    }

    /* 4. faces. lobby */
    padded(R, 32, 166, 192, WIN, 3); pilaster(R, 32, 166, WIN); pilaster(R, 212, 166, WIN);
    shot(R, 47, 171, 18, 14, 0, WIN);
    R(69, 164, 28, 28, WOD[0]); bev(R, 70, 165, 26, 26, WOD, 3); R(72, 167, 22, 21, TEA[1]);                        /* trophy case */
    R(72, 177, 22, 2, WOD[4]); R(72, 187, 22, 1, WOD[4]);
    [[74, 169, 0], [81, 168, 1], [89, 170, 0], [75, 180, 1], [84, 181, 0]].forEach(function (p) { R(p[0], p[1], 5, 4, GLD[4]); R(p[0], p[1], 2, 4, GLD[5]); R(p[0] + 1, p[1] + 4, 3, 1, GLD[2]); if (p[2]) R(p[0] - 1, p[1] + 1, 7, 1, GLD[3]); R(p[0], p[1] + 5, 5, 2, GLD[1]); });
    R(89, 180, 5, 7, COB[3]); R(90, 181, 1, 6, COB[5]);
    onAir(R, 1); applause(R, 1);
    /* corridor */
    [[224, 288], [336, 432], [480, 576], [624, 720], [768, 848]].forEach(function (s, n) {
      var l = n ? WING[n - 1] : MAG, r = n < 4 ? WING[n] : VIO, m = n === 0 ? s[0] : n === 4 ? s[1] : (s[0] + s[1]) / 2;
      if (m > s[0]) padded(R, s[0], 182, m - s[0], l, 3); if (s[1] > m) padded(R, m, 182, s[1] - m, r, 3);
      if (n && n < 4) pilaster(R, m - 6, 182, PLM);
      if (n) { pilaster(R, s[0], 182, l); }
      if (n < 4) { pilaster(R, s[1] - 12, 182, r); }
      if (n < 4) sconce(R, s[1] - 21, 187);
      if (n && n < 4) { if (n !== 2) starDoor(R, m - 30, 182, l, n); shot(R, m + 8, 187, 16, 13, n % 3 + 1, r); }
    });
    starDoor(R, 809, 182, VIO, 2); shot(R, 831, 187, 15, 13, 2, VIO); shot(R, 249, 187, 13, 13, 0, MAG);
    [[848, 208], [848, 288]].forEach(function (p) {       /* the vault's jambs: steel with gold bolts */
      R(p[0], p[1], 16, 32, COB[1]); if (p[1] < 240) { bev(R, 848, 214, 16, 26, STE, 2); R(850, 217, 12, 2, GLD[4]); R(850, 235, 12, 2, GLD[2]); [221, 228].forEach(function (yy) { R(851, yy, 4, 4, GLD[3]); R(851, yy, 2, 2, GLD[5]); R(858, yy, 4, 4, GLD[3]); R(858, yy, 2, 2, GLD[5]); }); }
      R(p[0], p[1], 1, 32, COB[4]); R(p[0], p[1], 16, 1, COB[4]); R(p[0] + 15, p[1], 1, 32, COB[3]);
    });
    /* Z: the good curtain */
    drape(R, 256, 22, 112, 26, MAG, 3, 1); R(256, 45, 112, 1, GLD[3]); R(256, 47, 112, 1, MAG[0]); pelmet(R, 256, 20, 112, MAG);
    /* C-: the backs of other people's scenery */
    R(256, 326, 112, 26, PLM[1]); flatBack(R, 342, 325, 25, 26, 1);
    /* C: the question board */
    R(400, 22, 112, 26, TEA[1]); R(400, 22, 112, 2, GLD[4]); R(400, 46, 112, 2, GLD[2]);
    for (i = 0; i < 10; i++) for (y = 0; y < 2; y++) {
      if (i > 4 && i < 7) continue; var on = hash(i, y, 41) < 0.36;
      bev(R, 403 + i * 11, 26 + y * 10, 10, 9, TEA, 3); R(405 + i * 11, 28 + y * 10, 6, 5, on ? CYL : TEA[1]); if (on) R(406 + i * 11, 29 + y * 10, 2, 2, '#C8F4F0');
    }
    for (x = 402; x < 510; x += 6) R(x, 23, 2, 2, x % 4 ? CRM[4] : LAMP[1]);
    /* B-: a cardboard sea */
    R(400, 326, 112, 26, TEA[2]); R(400, 326, 112, 1, TEA[4]);
    disc(R, 497, 338, 9, 9, function (d) { return d < 1 ? BUT[1] : d < 3 ? BUT[3] : BUT[4]; }); [[405, 331, 18]].forEach(function (p) { R(p[0], p[1], p[2], 3, CRM[4]); R(p[0] + 4, p[1] - 2, p[2] - 9, 2, CRM[5]); R(p[0], p[1] + 3, p[2], 1, TEA[1]); });
    for (i = 0; i < 2; i++) area(R, 400, 337 + i * 6, 112, 15 - i * 6, (function (n) { return function (a, b) { var w = Math.abs(((a + n * 9) % 18) - 9) * 0.62, d = b - w; return d < 0 ? null : d < 1.2 ? CRM[5] : d < 2.4 ? TEA[5 - n] : TEA[3 - n + (a + b >> 3 & 1)]; }; })(i));
    R(400, 350, 112, 2, WOD[2]);
    /* B: a sitcom's front room */
    for (x = 0; x < 112; x += 8) { R(544 + x, 22, 8, 26, BUT[4]); R(544 + x, 22, 3, 26, BUT[3]); R(544 + x + 5, 22, 1, 26, BUT[5]); }
    R(544, 39, 112, 9, WOD[3]); R(544, 39, 112, 1, WOD[5]); for (x = 546; x < 654; x += 14) bev(R, x, 41, 12, 6, WOD, 3); R(544, 22, 112, 2, CRM[4]); R(544, 47, 112, 1, WOD[0]);
    R(584, 23, 32, 17, WOD[1]); bev(R, 585, 23, 30, 16, CRM, 4); R(587, 25, 26, 12, MAG[4]); R(587, 31, 26, 3, BUT[4]); R(587, 34, 26, 3, VIO[2]); R(592, 32, 4, 5, VIO[1]); R(604, 30, 5, 7, VIO[1]); R(599, 25, 2, 12, CRM[4]); R(587, 30, 26, 1, CRM[4]);
    drape(R, 578, 23, 8, 18, WIN, 3, 2); drape(R, 614, 23, 8, 18, WIN, 3, 3); R(576, 22, 48, 2, GLD[4]); shot(R, 554, 25, 14, 12, 0, BUT); shot(R, 633, 26, 14, 12, 3, BUT);
    /* A-: soft walls for one note */
    area(R, 544, 326, 112, 26, function (a, b) { var u = (a % 14) - 7, v = (b % 13) - 6, l = Math.abs(u) > Math.abs(v); return Math.max(Math.abs(u), Math.abs(v)) > 6 ? BUT[0] : l ? (u < 0 ? BUT[3] : BUT[1]) : v < 0 ? BUT[4] : BUT[1]; });
    [546, 628].forEach(function (px, m) { R(px - 1, 326, 26, 26, WOD[1]); for (i = 0; i < 6; i++) { var ph = 12 + (m ? 5 - i : i) * 2; R(px + i * 4, 350 - ph, 3, ph, GLD[3]); R(px + i * 4, 350 - ph, 1, ph, GLD[5]); R(px + i * 4, 344, 3, 2, GLD[0]); } }); R(544, 351, 112, 1, BUT[0]);
    /* A: a library, painted by somebody in a hurry */
    R(688, 22, 112, 26, VIO[1]);
    for (var bk = 0; bk < 4; bk++) {
      var fx = 689 + bk * 28; bev(R, fx, 21, 26, 27, WOD, 2);
      for (var sh = 0; sh < 2; sh++) { R(fx + 2, 24 + sh * 12, 22, 10, WOD[0]); for (i = 0; i < 7; i++) { var bh = 7 + Math.floor(hash(i, sh, bk) * 3), BC = bk === 2 && sh ? VIO : [WIN, VIO, TEA, BUT, VIO][Math.floor(hash(i, sh, bk + 9) * 5)]; R(fx + 2 + i * 3, 34 + sh * 12 - bh, 3, bh, BC[3]); R(fx + 2 + i * 3, 34 + sh * 12 - bh, 1, bh, BC[4]); R(fx + 4 + i * 3, 36 + sh * 12 - bh, 1, 2, GLD[4]); } R(fx + 1, 34 + sh * 12, 24, 2, WOD[4]); }
    }
    R(742, 26, 9, 16, CRM[3]); R(743, 27, 7, 14, CRM[2]);          /* one flat never got its paint */
    /* S: doors, each a little further away */
    area(R, 688, 326, 112, 26, function (a, b) { return b < 2 ? GLD[4 - b * 2] : b > 21 ? VIO[b === 22 ? 3 : 1] : (a % 12) < 1 ? VIO[1] : (a % 12) < 3 ? VIO[4] : (a % 12) > 9 ? VIO[2] : VIO[3]; });
    [[691, 13, 22], [706, 9, 17], [774, 8, 13], [784, 6, 9], [792, 4, 6]].forEach(function (p, n) {
      R(p[0] - 1, 351 - p[2] - 1, p[1] + 2, p[2] + 2, VIO[0]); R(p[0], 351 - p[2], p[1], p[2], WOD[4]); if (p[1] > 6) { R(p[0] + 1, 352 - p[2], p[1] - 2, p[2] - 1, n & 1 ? MAG[3] : WOD[3]); R(p[0] + 1, 352 - p[2], 1, p[2] - 1, n & 1 ? MAG[4] : WOD[5]); } if (p[1] > 4) R(p[0] + p[1] - 3, 351 - (p[2] >> 1), n < 2 ? 2 : 1, n < 2 ? 2 : 1, GLD[5]);
    });
    /* the south doorways: runner, fringe and gilt jambs cut through those walls */
    bays.forEach(function (bx, k) {
      var C = WING[k];
      runner(R, bx + 32, 288, 48, 72, C, true, k + 4, 1); fringe(R, bx + 32, 360, 48, true); medal(R, bx + 56, 308, RANK_LABELS[k * 2 + 1], C);
      [28, 80].forEach(function (j) { R(bx + j, 322, 4, 30, C[1]); R(bx + j, 322, 1, 30, GLD[4]); R(bx + j + 1, 322, 1, 30, GLD[2]); R(bx + j - 1, 347, 6, 5, GLD[2]); R(bx + j - 1, 347, 6, 1, GLD[5]); });
    });
    /* T: deposit boxes, floor to cornice */
    R(864, 118, 192, 26, COB[0]);
    for (x = 0; x < 13; x++) for (y = 0; y < 3; y++) { var ox = 866 + x * 15, oy = 121 + y * 7, op = hash(x, y, 51) < 0.08; if (ox > 942 && ox < 984) continue; if (op) { R(ox, oy, 13, 6, COB[0]); R(ox, oy + 4, 13, 2, GLD[4]); R(ox, oy + 4, 5, 1, GLD[6]); } else { bev(R, ox, oy, 13, 6, COB, 3); R(ox + 3, oy + 2, 4, 2, GLD[4]); R(ox + 10, oy + 2, 1, 2, COB[1]); } }
    R(864, 118, 192, 2, GLD[4]); R(864, 119, 192, 1, GLD[2]); R(864, 142, 192, 2, GLD[1]);
    pilaster(R, 866, 118, COB); pilaster(R, 1042, 118, COB);
    disc(R, 960, 131, 22, 22, function (d, a, i, j) { return j < 9 || j > 34 ? null : d < 2 ? STE[1] : d < 5 ? STE[5 - (a > 0 ? 2 : 0)] : d < 6 ? STE[0] : d < 13 ? ((Math.floor((a + 7) * 5 / Math.PI) & 1) ? STE[3] : STE[4]) : d < 14 ? GLD[1] : d < 16 ? GLD[4] : STE[2]; }); star7(R, 957, 128, GLD, 4);
    /* alcove */
    brick(R, 32, 326, 48, 26, BRK, 3, 1); brick(R, 128, 326, 64, 26, BRK, 3, 2);
    R(32, 326, 48, 3, STE[3]); R(32, 326, 48, 1, STE[4]); R(128, 326, 64, 3, STE[3]); R(128, 326, 64, 1, STE[4]);
    flightCase(R, 35, 336, 28, 15, WIN); flightCase(R, 39, 323, 20, 12, TEA); bev(R, 66, 333, 10, 13, STE, 3); R(68, 335, 6, 3, STE[1]); R(69, 341, 2, 2, REDL);
    dummy(R, 131, 325, MAG, 1); dummy(R, 146, 325, SAG, 0); flightCase(R, 170, 345, 18, 7, PLM);

    /* 5. televisions, on a baked first picture */
    TVS.forEach(function (t, n) { tvBox(R, t[0], t[1], n % 3 === 1 ? PLM : n % 3 === 2 ? WOD : STE); channel(R, t[0], t[1], t[2], 3); });

    /* 6. contact: the floor is darkest where a wall stands on it */
    for (y = 0; y < H0; y++) for (x = 0; x < W0; x++) if (!solid(x, y)) {
      if (solid(x, y - 1)) { R(x * T, y * T, T, 1, CAP[0]); g.globalAlpha = 0.35; R(x * T, y * T + 1, T, 2, CAP[0]); g.globalAlpha = 1; }
      if (solid(x - 1, y)) { g.globalAlpha = 0.35; R(x * T, y * T, 2, T, CAP[0]); g.globalAlpha = 1; }
    }
    c.lamps = room.entities.filter(function (e) { return e.t === 'prizeprop' && PROP[e.v] && PROP[e.v].light; }).map(function (e) { return { x: e.x * T + 8, y: e.y * T, r: 52 }; });
  };

  function bulbs(P, x, y, w, h, on) {     /* the running bulbs of a sign, every other one lit */
    var n = 0, i;
    for (i = 0; i <= w - 3; i += 6) { P(x + i, y, 2, 2, (n + on) & 1 ? LAMP[0] : GLD[3]); P(x + w - 2 - i, y + h - 2, 2, 2, (n + on) & 1 ? LAMP[0] : GLD[3]); n++; }
    for (i = 6; i < h - 4; i += 6) { P(x, y + h - 2 - i, 2, 2, (n + on) & 1 ? LAMP[0] : GLD[3]); P(x + w - 2, y + i, 2, 2, (n + on) & 1 ? LAMP[0] : GLD[3]); n++; }
  }
  function onAir(P, on) {
    P(99, 162, 58, 24, PLM[0]); P(100, 163, 56, 22, GLD[2]); P(100, 163, 56, 1, GLD[5]); P(103, 166, 50, 16, '#D81E58'); P(103, 166, 50, 1, '#7A1C44');
    word(P, 'ON AIR', 105, 169, '#FFF0E4', 2); bulbs(P, 101, 164, 54, 20, on & 1);
  }
  function applause(P, on) {
    P(161, 164, 49, 14, PLM[0]); P(162, 165, 47, 12, GLD[2]); P(162, 165, 47, 1, GLD[4]); P(164, 167, 43, 8, on ? '#F09A20' : '#5A3420');
    word(P, 'APPLAUSE', 170, 169, on ? '#FFF8DC' : '#A87850', 1);
  }

  ANIM.g_hall = function (g, room, d, o) {
    var S = d.S, ox = o ? o.x : 0, oy = o ? o.y : 0, slow = Math.floor(d.now / 440), W0 = (g.canvas && g.canvas.width) || 9999;
    function P(x, y, w, h, col) { g.fillStyle = col; g.fillRect(ox + x * S, oy + y * S, w * S, h * S); }
    for (var i = 0; i < TVS.length; i++) {
      var X = ox + TVS[i][0] * S;
      if (X > -20 * S && X < W0) channel(P, TVS[i][0], TVS[i][1], TVS[i][2], slow + i * 5);
    }
    if (ox > -224 * S) { bulbs(P, 101, 164, 54, 20, slow & 1); applause(P, slow % 14 < 9 ? 1 : 0); }
  };

  /* ── h1_storm: Monumental Storm Sanctuary ("Stone Ring, Rift & Pool") ── */
  /* Shared asymmetrical puddle list [tileX, tileY, halfW, halfH, shapeId] used by PAINT.h1 and ANIM.h1 (item #39!) */
  var H1_PUD = [
    [5, 5, 4, 2, 3],   /* tiny twin drops */
    [7, 6, 10, 4, 0],  /* big seam-L */
    [14, 7, 4, 2, 1],  /* tiny 3-bead chain */
    [7, 9, 11, 4, 2],  /* big kidney */
    [13, 9, 7, 3, 0],  /* medium seam-L */
    [6, 11, 3, 2, 3],  /* tiny twin drops */
    [14, 12, 8, 3, 2], /* medium kidney */
    [8, 13, 4, 1, 1],  /* tiny 3-bead chain */
    [12, 13, 6, 3, 4]  /* medium rivulet */
  ];
  /* Row-offset profiles for 5 puddle shapes [dxShift, wScalePct]: 0=seam-L, 1=3-bead, 2=kidney, 3=twin, 4=rivulet */
  var PUD_SHAPE: any[] = [
    [[-4, 55], [-4, 55], [-2, 100], [1, 90], [3, 60]],
    [[-5, 35], [0, 45], [5, 35]],
    [[-2, 75], [-3, 95], [-1, 80], [2, 95], [1, 70]],
    [[-4, 40], [3, 45]],
    [[-1, 40], [0, 50], [1, 45], [0, 40], [-1, 35]]
  ];
  /* Hand-cut outer ritual ring blocks [dx, dy, w, h, toneIdx, flag: '' | 's'(sunk) | 'o'(shoved out)] + north moss (item #38!) */
  var RING_STONES: any[] = [
    [-6, -50, 12, 5, 3, ''], [10, -49, 10, 5, 2, ''], [23, -46, 11, 5, 1, 's'],
    [37, -39, 10, 5, 3, ''], [50, -30, 9, 6, 2, 'o'], [59, -18, 8, 7, 2, ''],
    [64, -6, 7, 10, 3, ''], [62, 8, 8, 9, 1, 's'], [54, 21, 9, 7, 2, ''],
    [41, 33, 11, 5, 3, ''], [25, 41, 12, 5, 2, ''], [8, 45, 11, 5, 3, ''],
    [-11, 46, 10, 5, 2, ''], [-56, 18, 8, 7, 2, 'o'],
    [-68, 4, 7, 9, 3, ''], [-67, -11, 8, 9, 1, 's'], [-61, -24, 9, 7, 3, ''],
    [-48, -36, 10, 5, 2, ''], [-33, -44, 11, 5, 3, ''], [-19, -49, 10, 5, 2, '']
  ];
  var INNER_KERB: any[] = [
    [-6, -35, 11, 4], [14, -33, 10, 4], [33, -24, 9, 4], [44, -9, 6, 8], [43, 8, 6, 8],
    [30, 23, 10, 4], [10, 31, 11, 4], [-13, 31, 10, 4], [-47, -6, 6, 8], [-35, -24, 10, 4]
  ];
  /* Organic zig-zag rift reflection table [[dx, w], ...] with rows 3 & 6 dropped (item #41!) */
  var RIFT_REF = [
    [-1, 14], [2, 11], [-2, 12], [0, 0], [1, 9],
    [-2, 10], [0, 0], [2, 7], [-1, 6], [1, 4]
  ];
  var MIST_SPEED = [1, 2, 1, 1];
  var MIST_DY = [0, -2, 2];
  var H1_WHITECAPS = [
    [1, 16], [3, 18], [1, 19], [17, 16], [19, 18], [16, 19], [1, 2], [18, 2]
  ];

  PAINT.h1 = function (R, g, room, c) {
    var Wd = room.w, Ht = room.h, x, y, X, Y, i;
    /* Storm ramp (ART-BIBLE §4 storm) + deep indigo sky bands tuned for ambient=0.62 */
    var STN = ['#0A0A0F', '#171727', '#222642', '#2F405A', '#405F6F', '#537E82'];
    var SKYB = ['#231952', '#1C1642', '#18183A', '#17203A', '#1B2C48'];
    var SEA_B = ['#182442', '#1D2F52', '#253C60', '#2F4B6E', '#3D627E'];
    function isOuterOpen(tx, ty) {
      if (at(room, tx, ty) !== '#') return false;
      var f1 = ty + 1 < Ht && at(room, tx, ty + 1) !== '#';
      var f2 = !f1 && ty + 2 < Ht && at(room, tx, ty + 2) !== '#' && at(room, tx, ty + 1) === '#';
      if (f1 || f2) return false;
      var adjWalk = (ty > 0 && at(room, tx, ty - 1) !== '#') || (tx > 0 && at(room, tx - 1, ty) !== '#') || (tx + 1 < Wd && at(room, tx + 1, ty) !== '#');
      return !adjWalk;
    }

    /* 1. Ground planes: storm moor flagstones (.), raised ritual stone dais (,),
          and the Black Mirror Tidal Pool (w) */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      var ch = at(room, x, y);
      X = x * T; Y = y * T;
      if (ch === '#') { R(X, Y, T, T, STN[0]); continue; }
      if (ch === '.') {
        /* Rain-slick storm-slate sanctuary flagstones with wet moonlit bevels */
        var fh = hash(x, y, 41);
        var tones = ['#192136', '#1C243A', '#212A42', '#26324B'];
        if (fh < 0.5) {
          R(X, Y, T, T, tones[(hash(x, y, 42) * 4) | 0]);
          R(X, Y + 9, 9, 7, tones[(hash(x, y, 43) * 4) | 0]);
          R(X + 9, Y + 9, 7, 7, tones[(hash(x, y, 44) * 4) | 0]);
          R(X, Y + 8, T, 1, STN[0]); R(X + 8, Y + 9, 1, 7, STN[0]);
        } else {
          for (i = 0; i < 4; i++) R(X + (i & 1) * 8, Y + (i >> 1) * 8, 8, 8, tones[(hash(x, y, 45 + i) * 4) | 0]);
          R(X, Y + 8, T, 1, STN[0]); R(X + 8, Y, 1, 8, STN[0]); R(X + 6, Y + 8, 1, 8, STN[0]);
        }
        R(X, Y, T, 1, STN[0]); R(X, Y, 1, T, STN[0]);
        /* Wet moonlit top-left slab bevels (storm steps 3-5) */
        var wRim = hash(x, y, 48) > 0.62 ? STN[4] : STN[3];
        R(X + 1, Y + 1, 7, 1, wRim); R(X + 1, Y + 2, 2, 1, STN[3]);
        R(X + 1, Y + 9, 5, 1, STN[3]);
        /* Oxidized amber-ochre ironstone & verdigris coastal lichen flecks (natural hue variety) */
        if (hash(x, y, 49) > 0.58 && (x <= 5 || x >= 15 || y >= 12 || y <= 6)) {
          R(X + 3, Y + 11, 4, 2, '#244A40'); R(X + 4, Y + 10, 3, 2, '#346854');
          if (hash(x, y, 50) > 0.45) R(X + 5, Y + 10, 2, 1, '#4C8E70');
        } else if (hash(x, y, 50) > 0.72) {
          R(X + 10, Y + 4, 3, 2, '#4E3C28'); R(X + 10, Y + 4, 2, 1, '#84623C');
        }
      } else if (ch === ',') {
        /* Elevated storm-slate ritual stonework (Dais, Causeway, Stone Ring & Steps) */
        var sh = hash(x, y, 51);
        R(X, Y, T, T, sh < 0.42 ? STN[2] : (sh > 0.78 ? '#31425B' : '#28364F'));
        R(X, Y, T, 1, STN[1]); R(X, Y, 1, T, STN[1]);
        R(X, Y + 8, T, 1, STN[1]); R(X + ((x & 1) ? 8 : 5), Y, 1, 8, STN[1]);
        /* Crisp wet moonlit top-left slate highlights */
        R(X + 1, Y + 1, 8, 1, STN[4]); R(X + 1, Y + 9, 6, 1, STN[4]);
        if (hash(x, y, 52) > 0.65) R(X + 1, Y + 1, 3, 1, STN[5]);
        /* Warm weathered brass/sandstone inlay ticks along dais & ring joints */
        if ((y === 2 || y === 3) && (x === 7 || x === 13)) {
          R(X + 2, Y + 12, 12, 2, '#6A502C'); R(X + 4, Y + 12, 8, 1, '#B48844');
        }
        /* Rift Dais carved rune border (y=2..4) with lilac thread glyphs */
        if (y >= 2 && y <= 4 && x === 10) {
          R(X + 2, Y, 12, T, '#1D2036'); R(X + 4, Y, 8, T, '#2B3252');
          R(X + 2, Y, 1, T, '#6A5434'); R(X + 13, Y, 1, T, '#6A5434');
          R(X + 6, Y + 3, 4, 3, '#3B2D66'); R(X + 7, Y + 4, 2, 2, '#B892FF');
          R(X + 6, Y + 10, 4, 3, '#3B2D66'); R(X + 7, Y + 11, 2, 2, '#8E6BD6');
          R(X + 7, Y + 4, 1, 1, '#F7EBF9');
        }
        /* Beveled front stone step risers along the Rift Dais (y=4) & Coastal Steps (y=14) */
        if ((y === 4 && x >= 5 && x <= 15) || (y === 14 && x >= 8 && x <= 12)) {
          R(X, Y + 9, T, 1, STN[5]);
          R(X, Y + 10, T, 2, STN[4]);
          R(X, Y + 12, T, 3, STN[1]);
          R(X, Y + 15, T, 1, STN[0]);
          if (y === 14 && x === 10) {
            R(X + 5, Y + 3, 6, 4, '#34265A');
            R(X + 6, Y + 4, 4, 2, '#8E6BD6'); R(X + 7, Y + 5, 2, 2, '#B892FF');
            R(X + 7, Y + 4, 1, 1, '#F7EBF9');
          }
        } else if (at(room, x, y + 1) === '.') {
          R(X, Y + 13, T, 1, STN[4]);
          R(X, Y + 14, T, 2, STN[1]);
        }
      } else if (ch === 'w') {
        /* The Black Mirror Tidal Pool: deep indigo-teal storm mirror base */
        var deep = y >= 16 && x >= 7 && x <= 13;
        R(X, Y, T, T, deep ? '#0E162B' : '#14223B');
        if (!deep) R(X + 1, Y + 1, 14, 14, '#182A46');
        /* Irregular stepped wet basalt shoreline rim & moonlit sea-foam wisps */
        if (at(room, x, y - 1) !== 'w') {
          R(X, Y, T, 2, '#1A2B42'); R(X, Y + 2, T, 1, STN[4]);
          if (hash(x, y, 56) > 0.30) R(X + 2, Y + 3, 5, 1, '#6896AE');
          if (hash(x, y, 57) > 0.50) R(X + 10, Y + 2, 4, 1, '#9CC6CE');
        }
        if (at(room, x - 1, y) !== 'w') { R(X, Y, 2, T, '#15253C'); R(X + 2, Y + 2, 1, T - 4, STN[3]); }
        if (at(room, x + 1, y) !== 'w') { R(X + T - 2, Y, 2, T, '#101C30'); }
        if (hash(x, y, 58) > 0.48) R(X + 3, Y + 7, 7, 1, STN[3]);
      }
    }

    /* 1b. Continuous Room-Space Black Mirror Tidal Pool Reflections (rift + lilac moon + amber lamps!) */
    var rcx0 = 10 * T + 8;
    for (var wyR = 15 * T + 3; wyR < 19 * T - 2; wyR++) {
      var depth = wyR - (15 * T + 3);
      var tyR = (wyR / T) | 0;
      if (at(room, (rcx0 / T) | 0, tyR) !== 'w') continue;
      if (depth < 46 && (depth & 1) === 0) {
        var jSway = ((hash(depth, 1, 63) * 3) | 0) - 1;
        if (at(room, 8, tyR) === 'w') R(rcx0 - 24 + jSway, wyR, 8, 1, '#192948');
        if (at(room, 12, tyR) === 'w') R(rcx0 + 16 - jSway, wyR, 8, 1, '#192948');
      }
      /* Warm inverted amber brass stormlamp glints on left (x=7) & right (x=13) pool edges */
      if (depth >= 6 && depth <= 44 && (depth % 3) === 0 && hash(depth, 4, 66) > 0.30) {
        var lw = Math.max(2, 8 - (depth >> 3));
        if (at(room, 7, tyR) === 'w') R(7 * T + 8 - (lw >> 1), wyR, lw, 1, depth < 22 ? '#C48436' : '#7A5024');
        if (at(room, 13, tyR) === 'w') R(13 * T + 8 - (lw >> 1), wyR, lw, 1, depth < 22 ? '#C48436' : '#7A5024');
      }
    }
    /* Baked zig-zag RIFT_REF bars (rows 3 & 6 dropped) + lilac moon shimmer */
    for (var rri = 0; rri < RIFT_REF.length; rri++) {
      var rdx = RIFT_REF[rri][0], rrw = RIFT_REF[rri][1];
      if (!rrw) continue;
      var rry = 15 * T + 4 + rri * 5;
      R(rcx0 - rrw + rdx, rry, rrw * 2, 2, rri < 4 ? '#355078' : '#253A5C');
      R(rcx0 - (rrw >> 1) + rdx, rry, rrw, 1, rri < 5 ? '#7C86E4' : STN[5]);
      if (rri < 3) R(rcx0 - 2 + rdx, rry, 4, 1, '#B892FF');
    }
    /* Detached moonlit & lilac water side glints breaking symmetry */
    R(rcx0 - 18, 16 * T + 2, 5, 1, STN[5]); R(rcx0 - 17, 16 * T + 2, 2, 1, '#C4E0FF');
    R(rcx0 + 14, 17 * T + 3, 5, 1, '#8E6BD6'); R(rcx0 + 15, 17 * T + 3, 2, 1, '#B892FF');
    R(rcx0 + 24, 16 * T + 8, 6, 1, '#6A6AD4'); R(rcx0 + 26, 16 * T + 8, 2, 1, '#E8E4F4');
    /* Irregular wet basalt tide-rocks & sea-foam breaking rectangular shoreline tile borders */
    var tideRocks: any[] = [
      [8 * T + 13, 15 * T + 1, 6, 4], [12 * T - 2, 15 * T + 2, 7, 4],
      [6 * T + 1, 16 * T + 1, 7, 5], [14 * T + 9, 16 * T + 2, 6, 4],
      [6 * T + 4, 18 * T + 9, 8, 5], [14 * T + 4, 18 * T + 8, 8, 5]
    ];
    for (var tri = 0; tri < tideRocks.length; tri++) {
      var tr = tideRocks[tri];
      R(tr[0], tr[1], tr[2], tr[3], STN[0]);
      R(tr[0] + 1, tr[1], tr[2] - 2, tr[3] - 1, STN[2]);
      R(tr[0] + 1, tr[1], tr[2] - 3, 1, STN[5]);
      R(tr[0], tr[1] + tr[3], tr[2], 1, '#7CA8BC');
    }

    /* 1c. Windswept West Causeway Architecture (x=1..4, y=4..6): step risers, rusted handrail posts, cairn & sea-grass */
    R(1 * T + 12, 5 * T + 1, 2, 14, STN[1]); R(1 * T + 11, 5 * T + 1, 1, 14, STN[5]);
    R(3 * T + 13, 5 * T + 1, 2, 14, STN[1]); R(3 * T + 12, 5 * T + 1, 1, 14, STN[5]);
    /* Two warm rusted bronze/iron handrail posts on causeway cliff lip */
    var railP = [[2 * T + 4, 4 * T + 12], [4 * T + 6, 4 * T + 12]];
    for (var rpi = 0; rpi < 2; rpi++) {
      var rpx = railP[rpi][0], rpy = railP[rpi][1];
      R(rpx - 1, rpy + 2, 4, 2, STN[0]);
      R(rpx, rpy - 7, 2, 10, '#5A3624'); R(rpx, rpy - 7, 1, 9, '#A0623E');
      R(rpx, rpy - 7, 1, 2, '#D08B52');
      R(rpx + 2, rpy - 5, rpi === 0 ? 7 : 4, 1, '#7D4E34');
    }
    /* Tiny storm-lashed stacked stone cairn at (2,4) with warm ochre lichen */
    R(2 * T + 11, 4 * T + 9, 5, 3, STN[0]); R(2 * T + 12, 4 * T + 9, 3, 2, STN[2]);
    R(2 * T + 12, 4 * T + 7, 3, 2, STN[4]); R(2 * T + 13, 4 * T + 6, 2, 1, STN[5]);
    R(2 * T + 12, 4 * T + 9, 1, 1, '#9A783C');
    /* Wind-bent coastal sea-grass tufts leaning right in the gale along cliff lips */
    var grassPts: any[] = [[2, 4, 2, 13], [4, 4, 12, 13], [2, 6, 6, 4], [4, 6, 10, 8], [16, 4, 4, 10], [17, 7, 8, 6], [4, 12, 3, 10], [15, 13, 10, 7]];
    for (var gpi = 0; gpi < grassPts.length; gpi++) {
      var gpx = grassPts[gpi][0] * T + grassPts[gpi][2], gpy = grassPts[gpi][1] * T + grassPts[gpi][3];
      R(gpx, gpy, 2, 2, '#1A3830'); R(gpx + 1, gpy - 2, 2, 2, '#2E6250'); R(gpx + 3, gpy - 3, 2, 1, '#4C8E72');
    }

    /* 2. Contact shadows under cliffs and beside canyon walls */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) === '#') continue;
      X = x * T; Y = y * T;
      if (at(room, x, y - 1) === '#') {
        g.globalAlpha = 0.48; R(X, Y, T, 3, STN[0]);
        g.globalAlpha = 0.22; R(X, Y + 3, T, 3, STN[0]);
        g.globalAlpha = 1;
      }
      if (at(room, x - 1, y) === '#') { g.globalAlpha = 0.28; R(X, Y, 3, T, STN[0]); g.globalAlpha = 1; }
      if (at(room, x + 1, y) === '#') { g.globalAlpha = 0.28; R(X + T - 3, Y, 3, T, STN[0]); g.globalAlpha = 1; }
    }

    /* 3. Hand-Cut Ritual Stone Circle from RING_STONES & INNER_KERB */
    var rcx = 10 * T + 8, rcy = 10 * T + 8;
    pool(R, g, rcx, rcy, 78, 56, '#0E1220', 0.22);
    for (var rsi = 0; rsi < RING_STONES.length; rsi++) {
      var st = RING_STONES[rsi];
      var sunk = st[5] === 's';
      var sxR = rcx + st[0], syR = rcy + st[1] + (sunk ? 1 : 0), swR = st[2], shR = st[3];
      R(sxR - 1, syR, swR + 2, shR + 1, STN[0]);
      R(sxR, syR, swR, shR, sunk ? STN[2] : STN[Math.min(4, st[4] + 1)]);
      R(sxR, syR, swR - 1, 1, sunk ? STN[3] : STN[5]);
      if (st[1] < -16 && (rsi & 1) === 0) {
        R(sxR + swR, syR + 1, 2, 2, '#1F443A'); R(sxR + swR, syR + 1, 1, 1, '#3E7A64');
      } else if (rsi % 5 === 1) {
        R(sxR + 1, syR + shR - 2, 2, 1, '#7A5E36');
      }
    }
    /* 10 low hand-cut inner kerb stones */
    for (var iki = 0; iki < INNER_KERB.length; iki++) {
      var ik = INNER_KERB[iki];
      R(rcx + ik[0] - 1, rcy + ik[1], ik[2] + 1, ik[3] + 1, STN[0]);
      R(rcx + ik[0], rcy + ik[1], ik[2], ik[3], (iki & 1) ? STN[3] : STN[2]);
      R(rcx + ik[0], rcy + ik[1], ik[2] - 1, 1, STN[5]);
    }
    /* 8 weathered rune marker tablets inlaid unevenly around perimeter (SW one shattered!) */
    for (var ti2 = 0; ti2 < 8; ti2++) {
      var tang = ti2 * (Math.PI / 4) + (hash(ti2, 3, 73) - 0.5) * 0.16;
      var tmx2 = Math.round(rcx + Math.cos(tang) * 68);
      var tmy2 = Math.round(rcy + Math.sin(tang) * 48);
      if (ti2 === 3) {
        R(tmx2 - 5, tmy2 - 1, 4, 3, STN[2]); R(tmx2 - 4, tmy2 - 1, 2, 1, STN[5]);
        R(tmx2 + 2, tmy2 + 2, 3, 2, STN[3]); R(tmx2 - 1, tmy2 + 3, 4, 2, '#224A3E');
        R(tmx2 + 4, tmy2 - 2, 2, 2, '#3E7A64');
      } else {
        R(tmx2 - 4, tmy2 - 2, 8, 5, STN[0]);
        R(tmx2 - 3, tmy2 - 2, 6, 4, STN[3]); R(tmx2 - 3, tmy2 - 2, 5, 1, STN[5]);
        /* Alternating lilac thread & warm amber-gold storm runes for clear hue richness */
        R(tmx2 - 1, tmy2 - 1, 2, 2, (ti2 & 1) ? '#B892FF' : (ti2 % 4 === 0 ? '#D8A24C' : '#7CA8E4'));
      }
    }
    /* Central carved storm compass stone medallion with brass cardinal pins & lilac core */
    blob(R, rcx, rcy, 10, 7, STN[0]);
    blob(R, rcx, rcy, 8, 5, STN[3]);
    R(rcx - 7, rcy, 15, 1, STN[5]); R(rcx, rcy - 4, 1, 9, STN[5]);
    R(rcx - 7, rcy, 2, 1, '#C49448'); R(rcx + 6, rcy, 2, 1, '#C49448');
    R(rcx, rcy - 4, 1, 2, '#C49448'); R(rcx, rcy + 3, 1, 2, '#C49448');
    R(rcx - 1, rcy - 1, 3, 2, '#8E6BD6'); R(rcx, rcy - 1, 1, 1, '#F7EBF9');

    /* 4. Varied Storm Puddles (H1_PUD + PUD_SHAPE) with sky/amber/lilac sheen + ring-to-pool rivulet */
    for (i = 0; i < H1_PUD.length; i++) {
      var pd = H1_PUD[i], px = pd[0] * T + 8, py = pd[1] * T + 8, pw = pd[2], ph2 = pd[3], sid = pd[4] || 0;
      var prof = PUD_SHAPE[sid % PUD_SHAPE.length];
      var pudHi = (i === 1 || i === 4) ? '#A688DC' : (i === 0 || i === 2) ? '#C89852' : '#7CAEC4';
      if (sid === 1) {
        for (var biP = 0; biP < 3; biP++) {
          var bpx = px + prof[biP][0], bpy = py + (biP - 1);
          var bwP = Math.max(2, Math.round((pw * prof[biP][1]) / 100));
          R(bpx - 1, bpy - 1, bwP + 2, 3, '#10182A');
          R(bpx, bpy, bwP, 2, '#243C5E'); R(bpx, bpy, Math.max(1, bwP - 1), 1, pudHi);
        }
      } else if (sid === 3) {
        for (var tiP = 0; tiP < 2; tiP++) {
          var tpx = px + prof[tiP][0], tpy = py + (tiP ? 1 : -1);
          var twP = Math.max(2, Math.round((pw * prof[tiP][1]) / 100));
          R(tpx - 1, tpy - 1, twP + 2, 3, '#10182A');
          R(tpx, tpy, twP, 2, '#223A5A'); R(tpx, tpy, Math.max(1, twP - 1), 1, pudHi);
        }
      } else {
        var rCnt = prof.length;
        for (var dyi = 0; dyi < rCnt; dyi++) {
          var dyP = Math.round(((dyi - (rCnt - 1) / 2) * (ph2 * 2)) / Math.max(1, rCnt - 1));
          var wwP = Math.max(3, Math.round((pw * 2 * prof[dyi][1]) / 100));
          var sxP = px - (wwP >> 1) + prof[dyi][0];
          if (dyi === 0) R(sxP, py + dyP - 1, wwP, 1, '#10182A');
          R(sxP - 1, py + dyP, 1, 2, '#10182A');
          R(sxP, py + dyP, wwP, 2, (dyi <= (rCnt >> 1)) ? '#1F3554' : '#294466');
          if (dyi === 1) R(sxP + 2, py + dyP, Math.max(2, wwP - 4), 1, STN[5]);
        }
        R(px - (pw >> 1), py - ph2 + 1, Math.max(2, pw - 2), 1, pudHi);
      }
    }
    /* Meandering rainwater rivulet trickling from south ring channel down y=13..14 steps into the Tidal Pool */
    for (var rvY = 13 * T + 5; rvY <= 15 * T + 2; rvY += 2) {
      var rvX = 10 * T + 5 + (((rvY >> 2) % 3) - 1);
      R(rvX - 1, rvY, 1, 2, '#10182A');
      R(rvX, rvY, 2, 2, '#2A486C');
      if ((rvY & 4) === 0) R(rvX, rvY, 1, 1, '#8EC2D4');
    }

    /* 5. Outer # tiles: Stepped Storm Indigo Sky + Distant Peaks + Cloud Banks + Lilac Crescent Moon (top),
          Stormy Horizon Sea + Mist Headlands (bottom), and Wet Basalt Cliffs around the sanctuary! */
    var Wp = Wd * T, Hp = Ht * T;
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (!isOuterOpen(x, y)) continue;
      X = x * T; Y = y * T;
      for (var pyS = 0; pyS < T; pyS++) {
        var wyS = Y + pyS;
        if (wyS < 7 * T) {
          /* Upper sky: stepped deep storm indigo bands with 1px Bayer edge strips */
          var bi = wyS < 28 ? 0 : wyS < 54 ? 1 : wyS < 78 ? 2 : wyS < 98 ? 3 : 4;
          var seamAt = bi === 0 ? 27 : bi === 1 ? 53 : bi === 2 ? 77 : bi === 3 ? 97 : -9;
          for (var pxS = 0; pxS < T; pxS++) {
            var wxS = X + pxS;
            var colS = SKYB[bi];
            if (wyS === seamAt && ((wxS + wyS) & 1) === 0) colS = SKYB[Math.min(4, bi + 1)];
            else if (wyS === seamAt + 1 && ((wxS + wyS) & 1) === 1) colS = SKYB[bi];
            R(wxS, wyS, 1, 1, colS);
          }
        } else {
          /* Coastal flanks & abyss: layered deep storm sea & sea-mist bands (teal-indigo) */
          var si = wyS < 156 ? 0 : wyS < 204 ? 1 : wyS < 252 ? 2 : wyS < 292 ? 3 : 4;
          R(X, wyS, T, 1, SEA_B[si]);
        }
      }
    }
    /* Subtle coastal sea-swell crests along left/right open flanks (y=7..14) */
    for (var fwy = 7 * T + 6; fwy < 14 * T + 6; fwy += 9) {
      for (var fwx = 0; fwx < Wp; fwx += 14) {
        if (!isOuterOpen(((fwx + 4) / T) | 0, (fwy / T) | 0)) continue;
        var fwOff = ((hash(fwx, fwy, 85) * 5) | 0);
        R(fwx + fwOff, fwy, 7, 1, '#3B587A');
        if (hash(fwx, fwy, 86) > 0.5) R(fwx + fwOff + 2, fwy - 1, 3, 1, STN[5]);
      }
    }
    /* Upper-sky distant storm mountain ridge silhouettes (50% haze toward #0C0920) + moonlit rim */
    for (var rxM = 0; rxM < Wp; rxM += 2) {
      var txM = (rxM / T) | 0;
      var peakL = Math.round(62 - Math.abs(rxM - 34) * 0.48 - Math.sin(rxM * 0.14) * 6);
      var peakR = Math.round(74 - Math.abs(rxM - 296) * 0.52 - Math.cos(rxM * 0.12) * 7);
      var pTop = rxM < 120 ? peakL : (rxM > 224 ? peakR : 999);
      for (var ryM = Math.max(12, pTop); ryM < 112; ryM += 2) {
        if (!isOuterOpen(txM, (ryM / T) | 0)) continue;
        var isEdge = ryM <= pTop + 1;
        R(rxM, ryM, 2, 2, isEdge ? (rxM > 224 ? '#4B648E' : '#324066') : (ryM < pTop + 12 ? '#23274A' : '#1B1D3B'));
      }
    }
    /* Layered billowing storm cloud banks tucked into upper sky corners */
    var cloudBanks: any[] = [
      [14, 18, 22, 6], [42, 22, 20, 7], [68, 16, 16, 5],
      [252, 28, 18, 5], [312, 40, 22, 7], [284, 58, 26, 7], [322, 74, 16, 5]
    ];
    for (var cbi = 0; cbi < cloudBanks.length; cbi++) {
      var cb = cloudBanks[cbi];
      var cbx = cb[0], cby = cb[1], crx = cb[2], cry = cb[3];
      for (var cdy = -cry; cdy <= cry; cdy++) {
        var chw = Math.round(crx * Math.sqrt(Math.max(0, 1 - (cdy * cdy) / (cry * cry || 1))));
        for (var cdx = -chw; cdx < chw; cdx += 2) {
          var ccx = cbx + cdx, ccy = cby + cdy;
          if (ccx < 0 || ccx >= Wp || ccy < 0 || ccy >= Hp) continue;
          if (!isOuterOpen((ccx / T) | 0, (ccy / T) | 0)) continue;
          R(ccx, ccy, 2, 1, cdy <= -cry + 2 ? '#344668' : (cdy < 1 ? '#23284A' : '#181834'));
        }
      }
    }
    /* Sparse seeded 2x2 stars where clouds part (strictly inside outer open sky tiles!) */
    var skyStars: any[] = [
      [18, 8, '#E8E4F4'], [54, 10, '#8C86A8'], [82, 6, '#B892FF'], [28, 34, '#E8E4F4'],
      [12, 52, '#8C86A8'], [258, 10, '#E8E4F4'], [316, 10, '#8C86A8'], [298, 36, '#B892FF'],
      [252, 44, '#E8E4F4'], [324, 24, '#E8E4F4'], [310, 62, '#8C86A8'], [14, 118, '#8C86A8']
    ];
    for (var ssi = 0; ssi < skyStars.length; ssi++) {
      var stx = skyStars[ssi][0], sty = skyStars[ssi][1];
      if (isOuterOpen((stx / T) | 0, (sty / T) | 0)) R(stx, sty, 2, 2, skyStars[ssi][2]);
    }
    /* Lilac crescent moon glimpse in the top-right sky opening (ART-BIBLE §3 palette, tuned for ambient=0.62) */
    var mcx = 17 * T + 18, mcy = 1 * T + 8, mr = 9;
    /* Soft stepped halo strictly inside open sky */
    for (var hdy = -14; hdy <= 14; hdy++) for (var hdx = -14; hdx <= 14; hdx++) {
      var hd2 = hdx * hdx + hdy * hdy;
      if (hd2 > 196 || hd2 < 81) continue;
      var hpx = mcx + hdx, hpy = mcy + hdy;
      if (!isOuterOpen((hpx / T) | 0, (hpy / T) | 0)) continue;
      if (hd2 < 130 && ((hdx + hdy) & 1) === 0) R(hpx, hpy, 1, 1, '#3A3070');
      else if (((hdx ^ hdy) & 3) === 0) R(hpx, hpy, 1, 1, '#2B2358');
    }
    for (var mdy = -mr; mdy <= mr; mdy++) for (var mdx = -mr; mdx <= mr; mdx++) {
      var md = mdx * mdx + mdy * mdy;
      if (md > mr * mr) continue;
      var mpx = mcx + mdx, mpy = mcy + mdy;
      if (!isOuterOpen((mpx / T) | 0, (mpy / T) | 0)) continue;
      var cutD = (mdx + 4) * (mdx + 4) + (mdy + 2) * (mdy + 2);
      var mCol = cutD < (mr - 1) * (mr - 1) ? '#261D48' : (md > (mr - 2) * (mr - 2) ? '#A882F0' : '#D5BAFF');
      R(mpx, mpy, 1, 1, mCol);
    }
    /* Lower-flank stormy wave crests, mist bands & distant headland silhouette + lighthouse amber sea glint */
    for (var wyW = 14 * T + 6; wyW < Hp; wyW += 7) {
      for (var wxW = 0; wxW < Wp; wxW += 12) {
        var txW = ((wxW + 4) / T) | 0, tyW = (wyW / T) | 0;
        if (!isOuterOpen(txW, tyW)) continue;
        var wOff = ((hash(wxW, wyW, 87) * 5) | 0);
        var wLen = 6 + ((hash(wxW, wyW, 88) * 6) | 0);
        var isNear = wyW > 17 * T;
        R(wxW + wOff, wyW, wLen, 1, isNear ? STN[4] : STN[3]);
        if (hash(wxW, wyW, 89) > 0.58) R(wxW + wOff + 1, wyW - 1, Math.max(2, wLen - 4), 1, STN[5]);
      }
    }
    /* Warm lighthouse beacon reflection trail on the SE storm sea */
    for (var lry = 18 * T + 2; lry < Hp - 2; lry += 4) {
      if (!isOuterOpen(18, (lry / T) | 0)) continue;
      var lrw = Math.max(3, 10 - ((lry - 18 * T) >> 2));
      R(18 * T + 8 - (lrw >> 1) + (((lry >> 2) & 1) ? 1 : -1), lry, lrw, 1, lry < 19 * T + 8 ? '#C89644' : '#7A5628');
    }

    /* 5b. Asymmetric Gothic Basalt Cliffs, Wet Slate Masonry, Collapsed East Rim, NE Fence & SE Lighthouse */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) !== '#') continue;
      X = x * T; Y = y * T;
      var f1 = y + 1 < Ht && at(room, x, y + 1) !== '#';
      var f2 = !f1 && y + 2 < Ht && at(room, x, y + 2) !== '#' && at(room, x, y + 1) === '#';
      if (f1 || f2) {
        R(X, Y, T, T, STN[1]);
        for (var cr = 0; cr < 4; cr++) {
          var coff = ((y * 4 + cr) & 1) ? 7 : 2;
          R(X, Y + cr * 4, T, 3, hash(x, y * 4 + cr, 81) < 0.42 ? STN[1] : STN[2]);
          R(X + coff, Y + cr * 4, 1, 3, STN[0]);
          R(X, Y + cr * 4 + 3, T, 1, STN[0]);
        }
        if (f2) {
          R(X, Y, T, 1, STN[5]); R(X, Y + 1, T, 1, STN[4]); R(X, Y + 2, T, 1, STN[2]);
          if (y === 0 && (x === 6 || x === 8 || x === 12 || x === 14)) {
            R(X + 3, Y, 10, 16, STN[2]); R(X + 3, Y, 2, 16, STN[4]); R(X + 3, Y, 1, 16, STN[5]); R(X + 12, Y, 1, 16, STN[0]);
          }
        } else {
          if (y === 1 && (x === 6 || x === 8 || x === 12 || x === 14)) {
            R(X + 3, Y, 10, 14, STN[2]); R(X + 3, Y, 2, 14, STN[4]); R(X + 3, Y, 1, 14, STN[5]); R(X + 12, Y, 1, 14, STN[0]);
          }
          if (hash(x, y, 83) > 0.56) { g.globalAlpha = 0.34; R(X + 6, Y + 1, 2, 13, '#06080E'); g.globalAlpha = 1; }
          if (hash(x, y, 84) > 0.68) R(X + 2, Y + 8, 3, 2, '#2B5648');
          R(X, Y + 14, T, 2, STN[0]);
        }
      } else {
        var adjWalk = (y > 0 && at(room, x, y - 1) !== '#') || (x > 0 && at(room, x - 1, y) !== '#') || (x + 1 < Wd && at(room, x + 1, y) !== '#');
        if (adjWalk) {
          /* Wet storm-slate basalt rim cap separating cliffs cleanly from sky & sea */
          R(X, Y, T, T, STN[1]);
          R(X + 2, Y + 4, 5, 4, STN[2]); R(X + 9, Y + 9, 5, 4, STN[0]);
          if (y > 0 && at(room, x, y - 1) !== '#') { R(X, Y, T, 1, STN[5]); R(X, Y + 1, T, 1, STN[4]); R(X, Y + 2, T, 1, STN[2]); }
          if (x > 0 && at(room, x - 1, y) !== '#') { R(X, Y, 1, T, STN[5]); R(X + 1, Y, 1, T, STN[4]); R(X + 2, Y, 1, T, STN[2]); }
          if (x + 1 < Wd && at(room, x + 1, y) !== '#') { R(X + T - 2, Y, 2, T, STN[3]); R(X + T - 3, Y, 1, T, STN[4]); }
          if (x >= 19 && y >= 7 && y <= 13) {
            R(X + 1, Y + 2, 14, 12, '#13213A');
            R(X + 2, Y + 3, 5, 4, STN[2]); R(X + 3, Y + 3, 3, 1, STN[5]);
            R(X + 8, Y + 9, 5, 4, STN[1]); R(X + 9, Y + 9, 3, 1, STN[4]);
            R(X + 6, Y + 6, 2, 1, '#9CC6CE'); R(X + 11, Y + 4, 2, 1, '#7AA8BC');
          }
        }
      }
    }
    /* NE snapped rusted bronze/iron fence on rim at x=16..18, y=3..4 */
    R(16 * T + 4, 3 * T + 2, 2, 11, '#583422'); R(16 * T + 4, 3 * T + 2, 1, 10, '#9E603E');
    R(17 * T + 6, 3 * T + 4, 2, 10, '#583422'); R(17 * T + 6, 3 * T + 4, 1, 9, '#9E603E');
    R(16 * T + 5, 3 * T + 5, 18, 1, '#845034'); R(16 * T + 5, 3 * T + 9, 10, 1, '#663E28');
    R(18 * T + 6, 4 * T + 4, 2, 8, '#583422'); R(18 * T + 2, 4 * T + 7, 5, 1, '#845034');
    /* SE corner distant coastal lighthouse on rocky skerry at (18,17) */
    R(18 * T + 2, 17 * T + 12, 12, 4, STN[0]); R(18 * T + 4, 17 * T + 11, 8, 2, STN[3]);
    R(18 * T + 4, 17 * T + 10, 6, 1, STN[5]);
    R(18 * T + 6, 17 * T + 3, 4, 9, '#B2BEC8'); R(18 * T + 6, 17 * T + 6, 4, 2, '#C03C44');
    R(18 * T + 5, 17 * T + 1, 6, 2, STN[1]); R(18 * T + 7, 17 * T + 2, 2, 2, '#D8A848');

    /* 6. Sculpted Pointed Gothic Ruined Lancet Archway framing the Lightning Rift at (10, 2) */
    var ax0 = 9 * T, ay0 = 1, aw0 = 3 * T, acx = ax0 + 24;
    R(ax0 - 4, ay0 + 6, 9, 25, STN[0]); R(ax0 - 3, ay0 + 7, 7, 24, STN[2]); R(ax0 - 3, ay0 + 7, 2, 24, STN[4]); R(ax0 - 3, ay0 + 7, 1, 24, STN[5]);
    R(ax0 + aw0 - 5, ay0 + 11, 9, 20, STN[0]); R(ax0 + aw0 - 4, ay0 + 12, 7, 19, STN[2]); R(ax0 + aw0 - 4, ay0 + 12, 2, 18, STN[4]);
    /* Dislodged weathered stones tumbled beside the crumbled right shoulder */
    R(ax0 + aw0 + 4, ay0 + 24, 5, 4, STN[0]); R(ax0 + aw0 + 5, ay0 + 24, 3, 2, STN[3]); R(ax0 + aw0 + 5, ay0 + 24, 2, 1, STN[5]);
    R(ax0 + aw0 + 1, ay0 + 28, 4, 3, STN[1]); R(ax0 + aw0 + 2, ay0 + 28, 2, 1, STN[4]);
    for (var vr = 0; vr < 13; vr++) {
      var halfSpan = Math.min(18, 3 + Math.round(vr * 1.45));
      var vy = ay0 + 2 + vr;
      R(acx - halfSpan - 4, vy, 5, 2, (vr & 1) ? STN[4] : STN[3]);
      R(acx - halfSpan - 4, vy, 2, 1, STN[5]);
      if (!(vr >= 3 && vr <= 5)) {
        R(acx + halfSpan - 1, vy, 5, 2, (vr & 1) ? STN[3] : STN[2]);
        R(acx + halfSpan - 1, vy, 1, 1, STN[4]);
      }
      /* Pointed lancet luminous storm-lilac rift cavity */
      R(acx - halfSpan + 1, vy, halfSpan * 2 - 2, 2, '#0D1028');
      if (halfSpan > 5) R(acx - halfSpan + 4, vy, (halfSpan - 4) * 2, 2, '#242C68');
      if (halfSpan > 9) R(acx - halfSpan + 8, vy, (halfSpan - 8) * 2, 2, '#6A6AD4');
      if (halfSpan > 12) R(acx - 4, vy, 8, 2, '#B892FF');
    }
    R(acx - 17, ay0 + 15, 34, 16, '#0D1028');
    R(acx - 13, ay0 + 15, 26, 16, '#242C68');
    R(acx - 9, ay0 + 15, 18, 16, '#6A6AD4');
    R(acx - 4, ay0 + 15, 8, 16, '#B892FF');
    R(acx - 2, ay0 + 17, 4, 14, '#F7EBF9');
    /* Chipped pale-slate keystone with warm brass mount pin */
    R(acx - 3, ay0, 6, 4, STN[0]); R(acx - 2, ay0, 4, 3, STN[4]); R(acx - 2, ay0, 3, 1, STN[5]);
    R(acx - 1, ay0 + 1, 2, 1, '#D8A24C');
    /* Glowing lilac storm sigils on flanking arch jambs */
    R(ax0 - 1, ay0 + 12, 2, 5, '#B892FF'); R(ax0 + aw0 - 2, ay0 + 14, 2, 5, '#B892FF');
    R(ax0 - 1, ay0 + 21, 2, 4, '#6A6AD4'); R(ax0 + aw0 - 2, ay0 + 22, 2, 4, '#6A6AD4');

    /* 7. Grounded storm-lamp pools (cool #BFD3FF halo + warm brass/amber core vs lilac rift) */
    pool(R, g, 10 * T + 8, 3 * T + 4, 72, 34, '#8E78E8', 0.075);
    pool(R, g, 10 * T + 8, 3 * T, 34, 18, '#BFD3FF', 0.055);
    pool(R, g, 7 * T + 8, 3 * T + 10, 44, 26, '#BFD3FF', 0.055);
    pool(R, g, 7 * T + 8, 3 * T + 10, 28, 18, '#FFBE64', 0.09);
    pool(R, g, 13 * T + 8, 3 * T + 10, 44, 26, '#BFD3FF', 0.055);
    pool(R, g, 13 * T + 8, 3 * T + 10, 28, 18, '#FFBE64', 0.09);
    pool(R, g, 10 * T + 8, 16 * T + 8, 66, 28, '#6A8AD0', 0.06);

    c.lamps = [
      { x: 10 * T + 8, y: 2 * T + 8, r: 92, col: '#B892FF', glow: 0.20 },
      { x: 7 * T + 8, y: 3 * T + 6, r: 64, col: '#FFBE64', glow: 0.20 },
      { x: 13 * T + 8, y: 3 * T + 6, r: 64, col: '#FFBE64', glow: 0.20 },
      { x: 1 * T + 8, y: 5 * T + 8, r: 58, col: '#BFD3FF', glow: 0.16 },
      { x: 10 * T + 8, y: 10 * T + 8, r: 78, col: '#6E8CA8', glow: 0.13 },
      { x: 10 * T + 8, y: 16 * T + 8, r: 84, col: '#8CA8E8', glow: 0.18 },
      { x: 18 * T + 8, y: 17 * T + 4, r: 36, col: '#FFD078', glow: 0.16 }
    ];
  };

  ANIM.h1 = function (g, room, d, o) {
    var S = d.S, now = d.now, ox = o ? o.x : 0, oy = o ? o.y : 0;
    var Wp = room.w * T, Hp = room.h * T;
    var frozen = still();
    /* One lightning beat per 4.7 s (ART-BIBLE §5 <= 1 per 4s) */
    var ph = frozen ? 2000 : (now % 4700);
    var flash = !frozen && ph < 120;
    if (flash) {
      g.globalAlpha = 0.14;
      g.fillStyle = '#C8D8FF';
      g.fillRect(ox, oy, Wp * S, Hp * S);
      g.globalAlpha = 0.28;
      g.fillStyle = '#9AC4FF';
      g.fillRect(ox + (6 * T) * S, oy + (16 * T) * S, (9 * T) * S, (3 * T) * S);
      g.fillRect(ox + (9 * T) * S, oy + (15 * T + 2) * S, (3 * T) * S, (4 * T - 2) * S);
      g.globalAlpha = 0.58;
      g.fillStyle = '#E8F2FF';
      g.fillRect(ox + (10 * T + 5) * S, oy + (15 * T + 2) * S, 6 * S, 48 * S);
      g.fillRect(ox + (10 * T + 3) * S, oy + (16 * T + 6) * S, 10 * S, 2 * S);
      g.fillRect(ox + (10 * T + 2) * S, oy + (17 * T + 4) * S, 12 * S, 2 * S);
      g.globalAlpha = 0.45;
      g.fillRect(ox + (10 * T + 6) * S, oy + (10 * T + 7) * S, 5 * S, 2 * S);
      g.globalAlpha = 1;
    }
    /* Subtle twinkling 2x2 sky stars (<= 1 Hz, static under reduced motion; strictly outside walkable ground!) */
    var twStars: any[] = [
      [18, 8, '#E8E4F4'], [82, 6, '#B892FF'], [258, 10, '#E8E4F4'], [298, 36, '#B892FF'], [324, 24, '#E8E4F4']
    ];
    var twTick = frozen ? -1 : ((now / 1100) | 0);
    for (var tsi = 0; tsi < twStars.length; tsi++) {
      if (twTick >= 0 && (twTick + tsi * 2) % 5 === 0) {
        g.globalAlpha = 0.85;
        g.fillStyle = '#F7EBF9';
        g.fillRect(ox + twStars[tsi][0] * S, oy + twStars[tsi][1] * S, 2 * S, 2 * S);
      }
    }
    /* Slow moon-veil cloud wisp drifting across the upper-right sky pocket */
    if (!frozen) {
      var cwX = 16 * T + 12 + (((now / 900) | 0) % 44);
      g.globalAlpha = 0.16;
      g.fillStyle = '#344668';
      g.fillRect(ox + cwX * S, oy + (1 * T + 12) * S, 18 * S, 2 * S);
      g.fillRect(ox + (cwX + 4) * S, oy + (1 * T + 11) * S, 10 * S, S);
    }
    /* Grounded cool storm-lamp halo pulse (#BFD3FF) + warm flame shimmer under (7,3) & (13,3) */
    var lpStep = frozen ? 0 : (((now / 420) | 0) & 1);
    for (var lpi = 0; lpi < 2; lpi++) {
      var lxP = (lpi === 0 ? 7 : 13) * T + 8, lyP = 3 * T + 10;
      g.globalAlpha = lpStep === lpi ? 0.12 : 0.08;
      g.fillStyle = '#BFD3FF';
      g.fillRect(ox + (lxP - 18) * S, oy + (lyP - 6) * S, 36 * S, 12 * S);
      g.globalAlpha = lpStep === lpi ? 0.18 : 0.12;
      g.fillStyle = '#FFD078';
      g.fillRect(ox + (lxP - 9) * S, oy + (lyP - 3) * S, 18 * S, 7 * S);
    }
    /* Shared H1_PUD puddles reflect the flash and steady storm sky glints */
    for (var p = 0; p < H1_PUD.length; p++) {
      var pd = H1_PUD[p];
      var fx = pd[0] * T + 8, fy = pd[1] * T + 8;
      var fw = Math.max(2, pd[2] - 2);
      g.globalAlpha = flash ? 0.65 : 0.24;
      g.fillStyle = flash ? '#C8D8FF' : (p === 1 || p === 4 ? '#A688DC' : '#7CAEC4');
      g.fillRect(ox + (fx - fw) * S, oy + (fy - 1) * S, fw * 2 * S, 2 * S);
    }
    /* Live asymmetric ragged lilac-blue corona tendrils licking the gothic lancet jambs (<= 2.5 Hz) */
    var arcTick = frozen ? 0 : ((now / 420) | 0);
    var arcSide = (arcTick & 1) ? 1 : -1;
    var arcY = 10 + ((arcTick * 5) % 16);
    g.globalAlpha = flash ? 0.9 : 0.65;
    g.fillStyle = flash ? '#FFFFFF' : '#B892FF';
    g.fillRect(ox + (10 * T + 8 + arcSide * 11) * S, oy + arcY * S, 4 * S, S);
    g.fillRect(ox + (10 * T + 8 + arcSide * 8) * S, oy + (arcY + 1) * S, 3 * S, S);
    g.fillStyle = '#6A6AD4';
    g.fillRect(ox + (10 * T + 8 - arcSide * 12) * S, oy + (26 - (arcY >> 1)) * S, 4 * S, S);
    g.globalAlpha = 1;
    /* Live rippling Rift reflection rotating RIFT_REF by rt + outer sea whitecaps + SE lighthouse */
    var rt = frozen ? 0 : ((now / 380) | 0);
    for (var rb = 0; rb < RIFT_REF.length; rb++) {
      var rf = RIFT_REF[(rb + rt) % RIFT_REF.length];
      if (!rf[1]) continue;
      g.globalAlpha = flash ? 0.62 : (rb & 1) ? 0.36 : 0.22;
      g.fillStyle = rb < 3 ? '#B892FF' : '#7AA8E8';
      g.fillRect(ox + (10 * T + 8 - (rf[1] >> 1) + rf[0]) * S, oy + (15 * T + 5 + rb * 5) * S, rf[1] * S, S);
    }
    /* Two subtle shifting side glints in the Black Mirror Tidal Pool */
    g.globalAlpha = 0.36; g.fillStyle = '#9EC8FA';
    g.fillRect(ox + (10 * T - 10 + (rt & 1)) * S, oy + (16 * T + 2) * S, 4 * S, S);
    g.globalAlpha = 0.42; g.fillStyle = '#B892FF';
    g.fillRect(ox + (10 * T + 22 - (rt & 1)) * S, oy + (17 * T + 3) * S, 4 * S, S);
    /* Outer sea 2px whitecaps stepping at now / 830 + distant SE lighthouse blink */
    var wcTick = frozen ? 0 : ((now / 830) | 0);
    g.globalAlpha = 0.48; g.fillStyle = '#8EC2D4';
    for (var wi = 0; wi < H1_WHITECAPS.length; wi++) {
      var wcx = H1_WHITECAPS[wi][0] * T + 3 + (((wcTick + wi * 3) % 5) * 2);
      var wcy = H1_WHITECAPS[wi][1] * T + 6 + ((wi & 1) * 3);
      g.fillRect(ox + wcx * S, oy + wcy * S, 2 * S, S);
    }
    if (!frozen && (now % 5600) < 160) {
      g.globalAlpha = 0.92; g.fillStyle = '#FFFCE0';
      g.fillRect(ox + (18 * T + 6) * S, oy + (17 * T + 1) * S, 4 * S, 3 * S);
      g.globalAlpha = 0.28; g.fillStyle = '#FFD078';
      g.fillRect(ox + (18 * T + 1) * S, oy + (17 * T) * S, 14 * S, 5 * S);
      g.fillRect(ox + (18 * T + 5) * S, oy + (18 * T + 4) * S, 7 * S, 2 * S);
    }
    /* Crisp pixel rain-splash flicks on exposed stone ledges (honors prefers-reduced-motion) */
    if (!frozen) {
      var ledgePts: any[] = [
        [6, 4, 4, 10], [9, 4, 12, 10], [12, 4, 6, 10], [14, 4, 10, 10],
        [2, 5, 6, 12], [4, 5, 11, 10], [16, 4, 8, 9],
        [7, 7, 5, 12], [13, 7, 10, 12], [9, 14, 4, 10], [11, 14, 12, 10],
        [8, 16, 6, 9], [12, 17, 10, 8]
      ];
      var spTick = (now / 150) | 0;
      for (var lsi = 0; lsi < ledgePts.length; lsi++) {
        var phL = (spTick + lsi * 3) % 9;
        if (phL > 1) continue;
        var lsx = ledgePts[lsi][0] * T + ledgePts[lsi][2];
        var lsy = ledgePts[lsi][1] * T + ledgePts[lsi][3];
        g.globalAlpha = phL === 0 ? 0.62 : 0.34;
        g.fillStyle = phL === 0 ? '#BFD3FF' : '#537E82';
        if (phL === 0) {
          g.fillRect(ox + lsx * S, oy + (lsy - 2) * S, S, 2 * S);
          g.fillRect(ox + (lsx - 2) * S, oy + lsy * S, 5 * S, S);
        } else {
          g.fillRect(ox + (lsx - 3) * S, oy + (lsy - 1) * S, 2 * S, S);
          g.fillRect(ox + (lsx + 2) * S, oy + (lsy - 1) * S, 2 * S, S);
        }
      }
      /* Held-step coastal mist wisps */
      var mStep = (now / 380) | 0;
      for (var mb = 0; mb < 4; mb++) {
        var my = (5 + mb * 4) * T + 6 + MIST_DY[(mStep + mb) % 3];
        var mx = ((mStep * MIST_SPEED[mb] + mb * 83) % (Wp + 76)) - 76;
        g.fillStyle = '#B8D0EC';
        g.globalAlpha = 0.045;
        g.fillRect(ox + mx * S, oy + (my + 2) * S, 10 * S, S);
        g.fillRect(ox + (mx + 56) * S, oy + (my + 1) * S, 12 * S, S);
        g.globalAlpha = 0.07;
        g.fillRect(ox + (mx + 8) * S, oy + (my + 1) * S, 24 * S, 2 * S);
        g.fillRect(ox + (mx + 34) * S, oy + (my + 2) * S, 24 * S, 2 * S);
        g.globalAlpha = 0.085;
        g.fillRect(ox + (mx + 14) * S, oy + my * S, 14 * S, 2 * S);
        g.fillRect(ox + (mx + 38) * S, oy + (my + 1) * S, 12 * S, S);
      }
      /* Falling storm rain streaks + 1-beat pixel splash rings */
      for (var i = 0; i < 30; i++) {
        var k = ((now * 0.0014 + hash(i, 1, 91)) % 1);
        var sx = 18 + ((hash(i, 2, 92) * (Wp - 36)) | 0);
        var sy = 20 + ((hash(i, 3, 93) * (Hp - 42)) | 0);
        if (k < 0.92) {
          var dropY = sy - Math.round((0.92 - k) * 34);
          var dropX = sx - Math.round((0.92 - k) * 11);
          g.globalAlpha = 0.24;
          g.fillStyle = '#8EB4D4';
          g.fillRect(ox + dropX * S, oy + dropY * S, S, 3 * S);
        } else {
          var sw = k < 0.96 ? 1 : 2;
          g.globalAlpha = 0.42;
          g.fillStyle = '#BFD3FF';
          g.fillRect(ox + (sx - sw) * S, oy + sy * S, (sw * 2 + 1) * S, S);
        }
      }
    }
    g.globalAlpha = 1;
  };

  /* ── h2_machine: oversized tiled liminal vending hall ────────────── */
  PAINT.h2 = function (R, g, room, c) {
    var Wd = room.w, Ht = room.h, x, y, X, Y;
    var STN = ['#0A0A0F', '#171727', '#222642', '#2F405A', '#405F6F', '#537E82'];
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      var ch = at(room, x, y);
      X = x * T; Y = y * T;
      if (ch === '#') {
        /* Southern bulkhead wall (y=18): riveted storm-steel cladding instead of flat black bar */
        if (y === Ht - 1) {
          R(X, Y, T, T, STN[1]);
          R(X, Y, T, 1, STN[4]); R(X, Y + 1, T, 1, STN[2]);
          R(X, Y + 7, T, 1, STN[0]); R(X, Y + 8, T, 1, STN[3]);
          R(X + 1, Y + 3, 2, 2, STN[3]); R(X + 13, Y + 3, 2, 2, STN[3]);
          R(X + 1, Y + 12, 2, 2, hash(x, y, 61) > 0.65 ? '#7A5434' : STN[2]);
          R(X + 13, Y + 12, 2, 2, STN[2]);
          R(X, Y + 15, T, 1, STN[0]);
          if (x === 14 || x === 16) {
            R(X + 2, Y + 1, 12, 2, '#9CB2D4');
          }
          continue;
        }
        R(X, Y, T, T, STN[0]); continue;
      }
      if (ch === 't') {
        /* 8x8 ceramic tiles — deeper storm-slate west wing vs aged olive-slate east wing (keeps dark in band!) */
        var oldE = x > 16 || (x === 16 && hash(x, y, 45) > 0.25) || (x === 15 && hash(x, y, 45) > 0.65);
        R(X, Y, T, T, oldE ? '#242C26' : STN[1]);
        for (var ty = 0; ty < T; ty += 8) for (var tx = 0; tx < T; tx += 8) {
          var th = hash(x * 2 + (tx >> 3), y * 2 + (ty >> 3), 17);
          var damp = hash(x >> 1, y >> 1, 29) < 0.28;
          var tFill = oldE
            ? (damp ? '#1E2521' : th < 0.25 ? '#252E28' : th > 0.78 ? '#333F36' : '#2C3730')
            : (damp ? '#131625' : th < 0.2 ? '#15192B' : th > 0.85 ? '#242D46' : '#1D243A');
          var tTop = oldE ? (damp ? '#2D3830' : '#404E42') : (damp ? '#243048' : STN[3]);
          R(X + tx, Y + ty, 7, 7, tFill);
          R(X + tx, Y + ty, 7, 1, tTop);
          R(X + tx + 7, Y + ty, 1, 8, oldE ? '#101412' : STN[0]);
          R(X + tx, Y + ty + 7, 8, 1, oldE ? '#101412' : STN[0]);
        }
      } else if (ch === ',') {
        /* Deeper storm-slate concrete approach with crisp expansion joints & peeling yellow safety stripes */
        R(X, Y, T, T, '#1E2332');
        var chh = hash(x, y, 11);
        if (chh < 0.42) R(X + ((chh * 20) | 0) % 8, Y + ((chh * 30) | 0) % 10, 5, 1, '#141825');
        if (chh > 0.68) R(X + ((chh * 41) | 0) % 10, Y + ((chh * 17) | 0) % 12, 3, 1, STN[3]);
        /* Transverse concrete expansion joints every 2-3 tiles + chipped hairline cracks */
        if (y === 9 || y === 12 || y === 15) {
          R(X, Y, T, 1, STN[0]); R(X, Y + 1, T, 1, STN[3]);
          if (hash(x, y, 13) > 0.45) { R(X + 5, Y + 1, 1, 4, STN[0]); R(X + 6, Y + 4, 2, 1, '#151926'); }
        }
        /* Faded peeling yellow industrial safety border line inset 2px from T-strip edges */
        var wT = at(room, x - 1, y) === 't', eT = at(room, x + 1, y) === 't';
        var nT = at(room, x, y - 1) === 't', sT = at(room, x, y + 1) === 't';
        if (wT) {
          R(X, Y, 1, T, STN[0]);
          if (hash(x, y, 19) > 0.22) R(X + 2, Y + 1, 2, 13, '#8A7230');
          if (hash(x, y, 20) > 0.55) R(X + 2, Y + 3, 1, 5, '#58481E');
        }
        if (eT) {
          R(X + 15, Y, 1, T, STN[0]);
          if (hash(x, y, 21) > 0.22) R(X + 12, Y + 1, 2, 13, '#8A7230');
          if (hash(x, y, 22) > 0.55) R(X + 13, Y + 6, 1, 6, '#58481E');
        }
        if (nT && hash(x, y, 23) > 0.2) R(X + 1, Y + 2, 14, 2, '#8A7230');
        if (sT && hash(x, y, 24) > 0.2) R(X + 1, Y + 12, 14, 2, '#8A7230');
        /* Bolted steel threshold grate framing the southern bulkhead hatch (y=17) */
        if (y === 17 && x >= 14 && x <= 16) {
          R(X, Y + 6, T, 10, '#101420'); R(X + 1, Y + 7, T - 2, 8, STN[2]);
          for (var gx2 = 2; gx2 <= 13; gx2 += 3) R(X + gx2, Y + 8, 2, 6, STN[0]);
          R(X + 1, Y + 6, 2, 1, STN[5]); R(X + 13, Y + 6, 2, 1, STN[5]);
          R(X + 2, Y + 4, 4, 2, '#9A7E34'); R(X + 10, Y + 4, 4, 2, '#9A7E34');
        }
      }
      if (at(room, x, y - 1) === '#') R(X, Y, T, 3, STN[0]);
    }

    /* Cracked & missing ceramic tile clusters exposing dark raw concrete subfloor */
    var brokenT: any[] = [[4, 5], [6, 14], [25, 6], [27, 12], [9, 15], [22, 14]];
    for (var bti = 0; bti < brokenT.length; bti++) {
      var btx = brokenT[bti][0] * T, bty = brokenT[bti][1] * T;
      R(btx + 1, bty + 1, 14, 7, STN[0]); R(btx + 2, bty + 2, 11, 5, '#191E28');
      R(btx + 8, bty + 8, 7, 7, STN[0]); R(btx + 9, bty + 9, 5, 5, '#161B24');
      R(btx + 4, bty + 9, 3, 2, STN[3]); R(btx + 12, bty + 3, 2, 2, STN[4]);
    }

    /* Two asymmetrical recessed rusty brass floor drains with damp wall-vent seepage trails */
    var drains: any[] = [[9, 5], [24, 9]];
    for (var dri = 0; dri < drains.length; dri++) {
      var drx = drains[dri][0] * T + 3, dry = drains[dri][1] * T + 3;
      R(drx + 3, 3 * T + 1, 4, dry - (3 * T), '#121922');
      R(drx + 4, 3 * T + 1, 2, dry - (3 * T), '#0D131B');
      R(drx - 1, dry - 1, 12, 12, '#5A3A1E'); R(drx, dry, 10, 10, '#8A6030');
      R(drx + 1, dry + 1, 8, 8, '#0B0F14');
      for (var dsy = 2; dsy <= 7; dsy += 2) R(drx + 2, dry + dsy, 6, 1, STN[3]);
    }

    /* Bolted steel floor power-conduit channels from hpanels (7,6 & 23,6) to vending machines (12/15/18,8) */
    R(7 * T + 8, 6 * T + 11, 5 * T + 4, 3, '#111624'); R(7 * T + 8, 6 * T + 11, 5 * T + 4, 1, STN[4]);
    R(12 * T + 9, 6 * T + 11, 3, 2 * T - 6, '#111624'); R(12 * T + 9, 6 * T + 11, 1, 2 * T - 6, STN[4]);
    R(12 * T + 12, 7 * T + 5, 3 * T - 2, 3, '#111624'); R(12 * T + 12, 7 * T + 5, 3 * T - 2, 1, STN[4]);
    R(18 * T + 8, 6 * T + 12, 5 * T + 2, 3, '#111624'); R(18 * T + 8, 6 * T + 12, 5 * T + 2, 1, STN[4]);
    R(18 * T + 7, 6 * T + 12, 3, 2 * T - 7, '#111624'); R(18 * T + 7, 6 * T + 12, 1, 2 * T - 7, STN[4]);
    for (var bcx = 8 * T; bcx <= 22 * T; bcx += 16) {
      if (bcx <= 12 * T) R(bcx, 6 * T + 10, 2, 5, '#8C6834');
      if (bcx >= 19 * T) R(bcx, 6 * T + 11, 2, 5, '#8C6834');
    }

    /* Dark ribbed rubber anti-fatigue mat under the 3 machines + stenciled bay numerals 01, 02, 03 + boot scuffs */
    var matX = 11 * T + 4, matY = 8 * T + 4, matW = 8 * T + 8, matH = 20;
    R(matX, matY, matW, matH, STN[0]); R(matX + 1, matY + 1, matW - 2, matH - 2, '#161A26');
    for (var my2 = matY + 3; my2 < matY + matH - 2; my2 += 3) R(matX + 2, my2, matW - 4, 1, STN[0]);
    glyphWord(R, '01', 12 * T + 8, 10 * T + 2, '#9AA8BC', 1);
    glyphWord(R, '02', 15 * T + 8, 10 * T + 2, '#9AA8BC', 1);
    glyphWord(R, '03', 18 * T + 8, 10 * T + 2, '#9AA8BC', 1);
    for (var bsi = 0; bsi < 8; bsi++) {
      var bsx = 15 * T + 5 + ((bsi & 1) ? 5 : -2);
      var bsy = 16 * T - bsi * 12;
      R(bsx, bsy, 3, 4, '#141824'); R(bsx + 1, bsy + 1, 2, 2, STN[0]);
    }
    blob(R, 12 * T + 8, 9 * T + 13, 6, 3, '#171B26');
    blob(R, 15 * T + 8, 9 * T + 14, 7, 3, '#151924');
    blob(R, 18 * T + 8, 9 * T + 13, 6, 3, '#171B26');

    /* 2-row tiled industrial wall with pilasters (x=9, 21), vents, sodium strips & stenciled "04" */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) !== '#') continue;
      X = x * T; Y = y * T;
      var f1 = y + 1 < Ht && at(room, x, y + 1) !== '#';
      var f2 = !f1 && y + 2 < Ht && at(room, x, y + 2) !== '#' && at(room, x, y + 1) === '#';
      if (f1 || f2) {
        R(X, Y, T, T, STN[1]);
        for (var wy = 0; wy < T; wy += 4) {
          R(X, Y + wy, T, 3, STN[2]);
          R(X, Y + wy + 3, T, 1, STN[0]);
          R(X + ((wy & 4) ? 8 : 0), Y + wy, 1, 3, STN[0]);
        }
        /* Two asymmetric pilasters: x=9 mounts red extinguisher cabinet; x=21 loses tiles exposing raw brick */
        if (x === 9) {
          R(X + 1, Y, 14, T, STN[0]); R(X + 2, Y, 12, T, STN[3]);
          R(X + 2, Y, 3, T, STN[4]); R(X + 2, Y, 1, T, STN[5]); R(X + 12, Y, 2, T, STN[1]);
          if (f2) {
            R(X, Y, T, 3, STN[5]); R(X + 1, Y + 3, 14, 2, STN[1]);
            R(X + 4, Y + 6, 8, 10, '#6E141C'); R(X + 5, Y + 7, 6, 9, '#B82834');
            R(X + 6, Y + 8, 4, 7, '#2A363C'); R(X + 7, Y + 10, 2, 5, '#E03A44'); R(X + 7, Y + 9, 2, 1, '#D8C068');
          } else {
            R(X + 4, Y, 8, 5, '#6E141C'); R(X + 5, Y, 6, 4, '#B82834');
            R(X, Y + 12, T, 3, STN[1]); R(X, Y + 15, T, 1, STN[0]);
          }
          continue;
        }
        if (x === 21) {
          R(X + 1, Y, 14, T, '#141816'); R(X + 2, Y, 12, T, '#364236');
          R(X + 2, Y, 3, T, '#4C5A4A'); R(X + 12, Y, 2, T, '#263026');
          if (f2) {
            R(X, Y, T, 3, STN[5]); R(X + 1, Y + 3, 14, 2, '#263026');
            R(X + 4, Y + 6, 8, 9, '#2A1814');
            R(X + 4, Y + 6, 4, 2, '#7C3E2E'); R(X + 9, Y + 6, 3, 2, '#643022');
            R(X + 5, Y + 9, 5, 2, '#8C4834'); R(X + 4, Y + 12, 7, 2, '#6A3628');
          } else {
            R(X + 3, Y + 2, 9, 8, '#2A1814');
            R(X + 3, Y + 2, 5, 2, '#824232'); R(X + 9, Y + 2, 3, 2, '#643022');
            R(X + 4, Y + 5, 4, 2, '#743A2C'); R(X + 9, Y + 5, 3, 2, '#884634');
            R(X + 3, Y + 8, 6, 2, '#623022');
            R(X, Y + 12, T, 3, '#263026'); R(X, Y + 15, T, 1, STN[0]);
          }
          continue;
        }
        if (f2) {
          R(X, Y, T, 1, STN[5]); R(X, Y + 1, T, 1, STN[4]);
          if (x === 12 || x === 15 || x === 18) {
            R(X + 2, Y + 4, 12, 3, '#141620'); R(X + 3, Y + 5, 10, 1, '#D8A854');
            R(X + 7, Y + 7, 2, 9, '#121622'); R(X + 7, Y + 7, 1, 9, '#3B4F66');
          } else if (x % 6 === 3) {
            R(X + 3, Y + 5, 10, 8, STN[0]);
            for (var vy = 6; vy <= 11; vy += 2) R(X + 4, Y + vy, 8, 1, STN[4]);
            R(X + 5, Y + 13, 2, 3, '#182424'); R(X + 10, Y + 13, 1, 3, '#2E2018');
          } else if (x === 7 || x === 23) {
            R(X + 6, Y + 7, 4, 3, '#1D1834'); R(X + 7, Y + 8, 2, 1, '#B892FF');
          }
        } else {
          R(X, Y + 11, T, 3, '#121624'); R(X, Y + 14, T, 2, STN[0]);
          if (x === 12 || x === 15 || x === 18) {
            R(X + 7, Y, 2, 14, '#121622'); R(X + 7, Y, 1, 14, '#3B4F66');
          } else if (x % 6 === 3) {
            R(X + 5, Y, 2, 11, '#142222'); R(X + 10, Y, 1, 9, '#2E1E18');
          } else if (hash(x, y, 41) > 0.62) {
            R(X + 4 + ((hash(x, y, 42) * 8) | 0), Y + 1, 2, 11, '#162624');
            R(X + 6 + ((hash(x, y, 42) * 6) | 0), Y + 6, 1, 7, '#111C1C');
          }
        }
      }
    }
    /* Faded stenciled "04", north-wall ceiling-leak blots (x=8 & x=16), stopped 3:33 wall clock (x=4), & peeling safety stripe */
    glyphWord(R, '04', 5 * T + 4, 1 * T + 12, STN[5], 1);
    blob(R, 8 * T + 7, 1 * T + 6, 6, 4, '#101622'); R(8 * T + 6, 1 * T + 9, 3, 18, '#141D28'); R(8 * T + 7, 1 * T + 10, 1, 17, '#0C121A');
    blob(R, 16 * T + 8, 1 * T + 6, 6, 4, '#141A20'); R(16 * T + 7, 1 * T + 9, 3, 18, '#1A2226'); R(16 * T + 8, 1 * T + 10, 1, 17, '#101418');
    /* Wall clock stopped at 3:33 on north wall at x=4 */
    blob(R, 4 * T + 8, 1 * T + 9, 5, 5, STN[0]); blob(R, 4 * T + 8, 1 * T + 9, 4, 4, '#D8D4C2');
    R(4 * T + 8, 1 * T + 9, 3, 1, '#14161A');
    R(4 * T + 7, 1 * T + 9, 1, 3, '#14161A'); R(4 * T + 6, 1 * T + 11, 1, 1, '#14161A');
    R(4 * T + 8, 1 * T + 9, 1, 1, '#B83038');
    for (var hsi = 0; hsi < 5; hsi++) {
      if (hsi === 2) continue;
      R(25 * T + hsi * 7, 2 * T + 7, 4, 4, '#8A7230');
      R(25 * T + hsi * 7 + 4, 2 * T + 7, 3, 4, '#141822');
    }

    /* Non-solid flank & approach storytelling */
    blob(R, 16 * T + 8, 12 * T + 8, 7, 3, '#101622');
    R(16 * T + 5, 12 * T + 3, 7, 7, STN[0]); R(16 * T + 6, 12 * T + 4, 5, 5, STN[3]);
    R(16 * T + 6, 12 * T + 4, 2, 5, STN[5]); R(16 * T + 6, 12 * T + 3, 5, 2, '#4A8296');
    /* Fallen speckled acoustic ceiling tile decal at (22,10) */
    R(22 * T + 2, 10 * T + 3, 12, 10, '#101418'); R(22 * T + 1, 10 * T + 2, 12, 9, '#5A6458');
    R(22 * T + 2, 10 * T + 3, 10, 7, '#6C7668'); R(22 * T + 7, 10 * T + 2, 1, 9, '#2F362E');
    R(22 * T + 4, 10 * T + 5, 1, 1, '#3C443A'); R(22 * T + 9, 10 * T + 7, 1, 1, '#3C443A'); R(22 * T + 13, 10 * T + 9, 2, 2, '#5A6458');
    /* 5 foot-sticker decals queueing up the approach + WAIT stencilled in prize GL */
    glyphWord(R, 'WAIT', 15 * T + 8, 11 * T + 3, '#C4AE52', 1);
    for (var qf = 0; qf < 5; qf++) {
      var qfy = 12 * T + 4 + qf * 13, qfx = 14 * T + 11 + ((qf & 1) ? 4 : -1);
      R(qfx, qfy, 3, 4, '#A4903A'); R(qfx, qfy + 5, 2, 2, '#7E6E2C');
      R(qfx + 5, qfy + 1, 3, 4, '#A4903A'); R(qfx + 6, qfy + 6, 2, 2, '#7E6E2C');
    }
    /* Mop in a yellow janitorial bucket at (26,9) */
    blob(R, 26 * T + 8, 9 * T + 12, 6, 2, '#12181A');
    R(26 * T + 4, 9 * T + 5, 8, 7, '#6A541C'); R(26 * T + 5, 9 * T + 5, 6, 6, '#C4A036'); R(26 * T + 5, 9 * T + 5, 2, 6, '#E2C258');
    R(26 * T + 5, 9 * T + 4, 6, 2, '#2B4052');
    for (var mp = 0; mp < 11; mp++) R(26 * T + 8 + (mp >> 1), 9 * T + 5 - mp, 1, 2, '#8C6842');
    R(26 * T + 6, 9 * T + 4, 4, 2, '#A8A496');
    /* Faded floor arrow pointing straight at the blank east wall at (27..28, 14) */
    R(27 * T + 3, 14 * T + 7, 16, 2, '#5D6A56');
    R(28 * T + 1, 14 * T + 5, 3, 6, '#5D6A56'); R(28 * T + 4, 14 * T + 6, 2, 4, '#707E68'); R(28 * T + 6, 14 * T + 7, 2, 2, '#707E68');

    /* Damp floor puddles + asymmetric ceiling-tube reflections (left tube DEAD, right tube active) */
    var h2puds = [[8, 9, 10, 4], [22, 9, 10, 4], [11, 11, 8, 3], [19, 11, 8, 3]];
    for (var hp = 0; hp < h2puds.length; hp++) {
      var hpx = h2puds[hp][0] * T + 8, hpy = h2puds[hp][1] * T + 8;
      blob(R, hpx, hpy, h2puds[hp][2], h2puds[hp][3], '#0E1526');
      R(hpx - 4, hpy - 1, 7, 1, STN[5]);
    }
    g.globalAlpha = 0.08; R(3 * T + 4, 12 * T + 6, 36, 4, '#0C1214');
    g.globalAlpha = 0.14; R(25 * T + 2, 10 * T + 6, 40, 5, '#6CA6B8');
    g.globalAlpha = 0.09; R(25 * T + 6, 10 * T + 7, 32, 3, '#BFD3FF');
    for (var gi2 = 0; gi2 < 3; gi2++) {
      g.globalAlpha = 0.065;
      for (var mi = 0; mi < 3; mi++) {
        var mx = (12 + mi * 3) * T + 8, my = 8 * T + 12;
        blob(R, mx, my, 36 - gi2 * 9, 26 - gi2 * 6, '#E0A04A');
      }
    }
    /* Stepped wet-tile reflections of the three overhead sodium tubes */
    for (var ri = 0; ri < 3; ri++) {
      var rx2 = (12 + ri * 3) * T + 2;
      g.globalAlpha = 0.16; R(rx2, 9 * T + 2, 12, 3, '#E0A04A');
      g.globalAlpha = 0.10; R(rx2 + 1, 9 * T + 7, 10, 4, '#C88A38');
      g.globalAlpha = 0.06; R(rx2 + 2, 9 * T + 13, 8, 4, '#A8742E');
    }
    /* Cool storm-draft light spill framing the southern bulkhead hatch */
    pool(R, g, 15 * T + 8, 17 * T + 8, 42, 18, '#BFD3FF', 0.075);
    g.globalAlpha = 1;
    c.lamps = [
      { x: 12 * T + 8, y: 8 * T + 4, r: 58, col: '#E0A04A', glow: 0.22 },
      { x: 15 * T + 8, y: 8 * T + 4, r: 58, col: '#E0A04A', glow: 0.22 },
      { x: 18 * T + 8, y: 8 * T + 4, r: 58, col: '#E0A04A', glow: 0.22 },
      { x: 7 * T + 8,  y: 6 * T + 4, r: 34, col: '#8E6BD6', glow: 0.14 },
      { x: 23 * T + 8, y: 6 * T + 4, r: 34, col: '#5BDBE8', glow: 0.12 },
      { x: 15 * T + 8, y: 17 * T + 4, r: 52, col: '#BFD3FF', glow: 0.18 }
    ];
  };

  ANIM.h2 = function (g, room, d, o) {
    var S = d.S, now = d.now, ox = o ? o.x : 0, oy = o ? o.y : 0;
    if (still()) return;
    /* Subtle lilac & cyan telemetry floor reflections under the two service panels */
    var pTick = (now / 500) | 0;
    g.fillStyle = '#B892FF';
    g.globalAlpha = (pTick & 1) ? 0.18 : 0.05;
    g.fillRect(ox + (7 * T + 4) * S, oy + (6 * T + 14) * S, 8 * S, 3 * S);
    g.fillStyle = '#58E4D8';
    g.globalAlpha = ((pTick + 1) & 1) ? 0.16 : 0.05;
    g.fillRect(ox + (23 * T + 4) * S, oy + (6 * T + 14) * S, 8 * S, 3 * S);
    /* Diegetic slow ceiling-pipe water drip #1 into left puddle (8,9) + drip #2 into bucket (16,12) with splash flicks */
    var dPh = now % 1800;
    var dropX = 8 * T + 7, pudY = 9 * T + 8;
    if (dPh < 460) {
      var dyD = 3 * T + Math.round((dPh / 460) * (pudY - 3 * T));
      g.globalAlpha = 0.72; g.fillStyle = '#BFD3FF';
      g.fillRect(ox + dropX * S, oy + dyD * S, S, 3 * S);
    } else if (dPh < 680) {
      var wide = dPh > 560;
      g.globalAlpha = wide ? 0.42 : 0.76; g.fillStyle = '#BFD3FF';
      g.fillRect(ox + (dropX - (wide ? 3 : 1)) * S, oy + pudY * S, (wide ? 7 : 3) * S, S);
      if (!wide) { g.fillRect(ox + dropX * S, oy + (pudY - 2) * S, S, S); }
    }
    var dPh2 = (now + 740) % 2150;
    var dropX2 = 16 * T + 8, buckY = 12 * T + 4;
    if (dPh2 < 500) {
      var dyD2 = 3 * T + Math.round((dPh2 / 500) * (buckY - 3 * T));
      g.globalAlpha = 0.72; g.fillStyle = '#BFD3FF';
      g.fillRect(ox + dropX2 * S, oy + dyD2 * S, S, 3 * S);
    } else if (dPh2 < 720) {
      var wide2 = dPh2 > 600;
      g.globalAlpha = wide2 ? 0.42 : 0.76; g.fillStyle = '#C4F0F4';
      g.fillRect(ox + (dropX2 - (wide2 ? 3 : 1)) * S, oy + buckY * S, (wide2 ? 7 : 3) * S, S);
      if (!wide2) { g.fillRect(ox + dropX2 * S, oy + (buckY - 2) * S, S, S); }
    }
    /* Subtle storm-draft mist wisps drifting in over the southern bulkhead hatch grate */
    var drStep = (now / 460) | 0;
    for (var dw = 0; dw < 2; dw++) {
      var dmx = 14 * T + 4 + (((drStep + dw * 16) % 34));
      var dmy = 17 * T + 4 - (dw * 4);
      g.globalAlpha = 0.08; g.fillStyle = '#BFD3FF';
      g.fillRect(ox + dmx * S, oy + dmy * S, 10 * S, S);
      g.fillRect(ox + (dmx + 2) * S, oy + (dmy - 1) * S, 6 * S, S);
    }
    /* Right ceiling-tube reflection drops out for 1 frame in every 2.9 s */
    if ((now % 2900) < 120) {
      g.globalAlpha = 0.75; g.fillStyle = '#242C26';
      g.fillRect(ox + (25 * T + 2) * S, oy + (10 * T + 6) * S, 40 * S, 5 * S);
    }
    if (punches() >= 6) { g.globalAlpha = 1; return; }
    /* Wet-tile reflections + staggered interior glass hum pulses over the 3 vending panes */
    var blink = ((now / 400) | 0) & 1;
    var hTick = (now / 540) | 0;
    for (var i = 0; i < 3; i++) {
      var mx = (12 + i * 3) * T + 2, my = 9 * T + 2;
      var dimM = (((now / 400) | 0) + i) % 5 === 0;
      g.fillStyle = '#E8AA50';
      g.globalAlpha = dimM ? 0.05 : (blink ? 0.2 : 0.12);
      g.fillRect(ox + mx * S, oy + my * S, 12 * S, 3 * S);
      g.globalAlpha = dimM ? 0.03 : (blink ? 0.12 : 0.07);
      g.fillRect(ox + (mx + 2) * S, oy + (my + 6) * S, 8 * S, 4 * S);
      g.globalAlpha = 0.08;
      g.fillRect(ox + (mx + 3) * S, oy + (my + 12) * S, 6 * S, 2 * S);
      var hum = ((hTick + i * 2) % 4) === 0;
      if (hum) {
        g.globalAlpha = 0.14;
        g.fillStyle = i === 0 ? '#FFE290' : i === 1 ? '#C8DCE8' : '#E8CCFF';
        g.fillRect(ox + (mx - 4) * S, oy + (8 * T - 26) * S, 13 * S, 18 * S);
      }
    }
    /* Erratic 6-step deterministic jitter moths darting toward the sodium lamps & pausing */
    var mStep = (now / 360) | 0;
    for (var d2 = 0; d2 < 6; d2++) {
      var baseX = (12 + (d2 % 3) * 3) * T + 8;
      var baseY = 6 * T + 4 + ((d2 / 3) | 0) * 14;
      var idxJ = ((hash(d2, mStep >> 1, 311) * 6) | 0);
      var jOff = H2_MOTH_JIT[(idxJ + (mStep & 1) * (d2 & 1)) % 6];
      g.globalAlpha = (d2 < 3) ? 0.76 : 0.42;
      g.fillStyle = (d2 < 3) ? '#FFF0B8' : '#E8C47A';
      g.fillRect(ox + (baseX + jOff[0]) * S, oy + (baseY + jOff[1]) * S, (d2 < 3 ? 2 : 1) * S, S);
    }
    g.globalAlpha = 1;
  };

  /* ── h3_trip: bioluminescent mushroom grotto around the soup pot ── */
  /* 5 hand-kinked mycelium veins [col, [[x,y], ...]] with 6-9 organic knots (item #49 — no sine-lerp X!) */
  var H3_VEIN_PTS: any[] = [
    ['#4E8CA6', [[152, 90], [136, 88], [122, 82], [118, 72], [104, 70], [96, 64], [88, 60]]],
    ['#D868C8', [[152, 90], [162, 78], [174, 69], [188, 66], [198, 58], [208, 58], [216, 60]]],
    ['#7A3DA8', [[152, 90], [146, 104], [136, 118], [120, 124], [110, 136], [98, 136], [88, 140]]],
    ['#4E8CA6', [[152, 90], [164, 100], [178, 108], [184, 122], [198, 128], [208, 136], [216, 140]]],
    ['#66E8E0', [[152, 90], [174, 94], [194, 86], [214, 91], [236, 84], [258, 90], [276, 84], [296, 89], [316, 88]]]
  ];
  /* 3-5px kinked rootlet forks branching off vein knots [x, y, dx1, dy1, dx2, dy2] */
  var H3_FORKS = [
    [122, 82, -2, -2, -3, 0], [104, 70, -1, 3, -3, 2],
    [174, 69, 2, -3, 4, -2], [198, 58, 1, 3, 3, 4],
    [136, 118, -3, 1, -4, 3], [110, 136, 2, 2, 4, 1],
    [178, 108, 3, -2, 5, -1], [198, 128, -2, 3, -3, 4],
    [214, 91, 1, -3, 3, -4], [258, 90, 2, 3, 4, 2]
  ];
  var H3_SWAY = [0, 1, 2, 2, 1, 0, -1, -2, -2, -1];
  var H3_ECSTATIC_COLS = ['#FFE478', '#FF6BD6', '#66F0E8'];
  var POT_STEAM_DX = [0, 1, 2, 1, 0, -1, -2, -1];

  PAINT.h3 = function (R, g, room, c) {
    var Wd = room.w, Ht = room.h, x, y, X, Y, i;
    /* 1. Velvety dark-violet grotto earth (m) & feathered spore-soil (g) with zero 32x32 blocks */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      var ch = at(room, x, y);
      X = x * T; Y = y * T;
      if (ch === '#') { R(X, Y, T, T, '#0A0612'); continue; }
      if (ch === 'm') {
        R(X, Y, T, T, '#11091C');
        /* Organic mossy earth stipple (no tile-aligned square blocks) */
        for (i = 0; i < 6; i++) {
          var sx = (hash(x, y, 10 + i) * 13) | 0, sy = (hash(x, y, 20 + i) * 13) | 0;
          R(X + sx, Y + sy, (i & 1) ? 3 : 2, (i & 2) ? 2 : 1, i === 0 ? '#1F1230' : i === 1 ? '#291840' : '#0B0514');
        }
        if (hash(x, y, 29) > 0.72) R(X + ((hash(x, y, 30) * 11) | 0), Y + ((hash(x, y, 31) * 11) | 0), 1, 1, '#583A84');
      } else if (ch === 'g') {
        R(X, Y, T, T, '#231138');
        for (i = 0; i < 5; i++) {
          var gx = (hash(x, y, 32 + i) * 12) | 0, gy = (hash(x, y, 42 + i) * 12) | 0;
          R(X + gx, Y + gy, i < 2 ? 4 : 2, i < 2 ? 3 : 1, i === 0 ? '#32194E' : i === 1 ? '#1B0D2C' : i === 2 ? '#66E8E0' : '#F06AD0');
        }
      }
      if (at(room, x, y - 1) === '#') R(X, Y, T, 3, '#07040C');
    }

    /* 1b. Feather every g/m tile boundary with irregular pixel-dithered moss lobes & spore speckles */
    for (y = 2; y < Ht - 1; y++) for (x = 1; x < Wd - 1; x++) {
      if (at(room, x, y) !== 'g') continue;
      X = x * T; Y = y * T;
      if (at(room, x - 1, y) === 'm') {
        for (i = 0; i < 4; i++) {
          var ly = Y + i * 4 + ((hash(x, y, 50 + i) * 2) | 0);
          var lw = 2 + ((hash(x, y, 54 + i) * 4) | 0);
          R(X - lw, ly, lw + 2, 3, (i & 1) ? '#231138' : '#32194E');
          R(X - lw - 1, ly + 1, 1, 1, '#7A3DA8');
        }
      }
      if (at(room, x + 1, y) === 'm') {
        for (i = 0; i < 4; i++) {
          var ry = Y + i * 4 + ((hash(x, y, 60 + i) * 2) | 0);
          var rw = 2 + ((hash(x, y, 64 + i) * 4) | 0);
          R(X + T - 2, ry, rw + 2, 3, (i & 1) ? '#231138' : '#32194E');
          R(X + T + rw, ry + 1, 1, 1, '#58B4BC');
        }
      }
      if (at(room, x, y - 1) === 'm') {
        for (i = 0; i < 4; i++) {
          var tx = X + i * 4 + ((hash(x, y, 70 + i) * 2) | 0);
          var th = 2 + ((hash(x, y, 74 + i) * 4) | 0);
          R(tx, Y - th, 3, th + 2, (i & 1) ? '#231138' : '#32194E');
        }
      }
      if (at(room, x, y + 1) === 'm') {
        for (i = 0; i < 4; i++) {
          var bx = X + i * 4 + ((hash(x, y, 80 + i) * 2) | 0);
          var bh = 2 + ((hash(x, y, 84 + i) * 4) | 0);
          R(bx, Y + T - 2, 3, bh + 2, (i & 1) ? '#231138' : '#32194E');
        }
      }
    }

    /* 1c. Hand-Kinked Bioluminescent Mycelium Veins from H3_VEIN_PTS + H3_FORKS (item #49 — zero sine-lerp X!) */
    var pcx = 9 * T + 8, pcy = 5 * T + 10;
    for (var vi = 0; vi < H3_VEIN_PTS.length; vi++) {
      var vcol = H3_VEIN_PTS[vi][0], pts = H3_VEIN_PTS[vi][1];
      for (var ki = 0; ki < pts.length - 1; ki++) {
        var x0 = pts[ki][0], y0 = pts[ki][1], x1 = pts[ki + 1][0], y1 = pts[ki + 1][1];
        var segN = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        var midBrk = (ki & 1) ? (segN >> 1) : -10;
        for (var st = 0; st <= segN; st++) {
          /* Intentional 2px organic breaks in mycelium strands */
          if (st >= midBrk && st <= midBrk + 1) continue;
          var pxv = Math.round(x0 + ((x1 - x0) * st) / (segN || 1));
          var pyv = Math.round(y0 + ((y1 - y0) * st) / (segN || 1));
          R(pxv, pyv, 1, 1, (st % 8 === 0) ? '#D868C8' : vcol);
        }
        /* 2-3px luminous knot bulbs at each vein bend */
        if (ki > 0) {
          R(x0 - 1, y0 - 1, 3, 2, vcol);
          R(x0, y0 - 1, 1, 1, '#A4F8F0');
        }
      }
    }
    /* Kinked 3-5px rootlet forks branching off vein knots */
    for (var fki = 0; fki < H3_FORKS.length; fki++) {
      var fk = H3_FORKS[fki];
      var fxA = fk[0], fyA = fk[1], fxB = fxA + fk[2], fyB = fyA + fk[3], fxC = fxA + fk[4], fyC = fyA + fk[5];
      R(fxA, fyA, 1, 1, '#7A3DA8');
      R((fxA + fxB) >> 1, (fyA + fyB) >> 1, 1, 1, '#7A3DA8');
      R(fxB, fyB, 1, 1, '#9E58C8');
      R((fxB + fxC) >> 1, (fyB + fyC) >> 1, 1, 1, '#7A3DA8');
      R(fxC, fyC, 1, 1, '#66E8E0');
    }

    /* 1d. Asymmetric Fairy-Ring of Micro-Toadstools hugging the reshaped NW-bulge / SE-notch g/m edge (item #50!) */
    var fIdx = 0;
    for (y = 2; y < Ht - 1; y++) for (x = 1; x < 15; x++) {
      if (at(room, x, y) !== 'g') continue;
      var adjM = at(room, x - 1, y) === 'm' || at(room, x + 1, y) === 'm' || at(room, x, y - 1) === 'm' || at(room, x, y + 1) === 'm';
      if (!adjM) continue;
      fIdx++;
      var fx2 = x * T + 4 + ((hash(x, y, 95) * 8) | 0);
      var fy2 = y * T + 4 + ((hash(x, y, 96) * 8) | 0);
      if (fIdx % 3 !== 2) {
        var mcol = (fIdx % 3 === 0) ? '#66E8E0' : (fIdx & 1) ? '#F278D2' : '#B890F8';
        R(fx2, fy2 + 1, 1, 2, '#D0C2E4');
        R(fx2 - 1, fy2, (fIdx & 1) ? 3 : 2, 2, mcol);
        R(fx2, fy2, 1, 1, '#FFFFFF');
      } else {
        R(fx2 - 1, fy2, 2, 1, '#8A48B8'); R(fx2 + 2, fy2 + 1, 1, 1, '#66E8E0');
      }
    }

    /* 1e. East Portal Neon Paint Splatters (echoing d1_street's painted door!) & Outer Cavern Details */
    var splats: any[] = [
      [18 * T + 10, 4 * T + 11, 5, 3, '#A854F0'], [19 * T + 2, 4 * T + 14, 7, 3, '#F05CC8'],
      [19 * T + 8, 5 * T + 3, 9, 4, '#66F0E8'],   [18 * T + 6, 5 * T + 9, 6, 2, '#F05CC8'],
      [19 * T + 12, 5 * T + 11, 8, 3, '#A854F0'], [18 * T + 14, 6 * T + 2, 6, 3, '#66F0E8'],
      [19 * T + 4, 6 * T + 5, 5, 2, '#F05CC8'],   [20 * T + 1, 4 * T + 10, 6, 12, '#A854F0'],
      [20 * T + 3, 5 * T + 2, 5, 8, '#66F0E8'],   [20 * T + 2, 5 * T + 12, 6, 5, '#F05CC8']
    ];
    for (var spi = 0; spi < splats.length; spi++) {
      var sp = splats[spi];
      R(sp[0], sp[1], sp[2], sp[3], sp[4]);
      R(sp[0] + sp[2] + 1, sp[1] + 1, 2, 1, sp[4]);
      R(sp[0] - 2, sp[1] + sp[3], 1, 1, '#FFFFFF');
    }
    /* Gnarled dark cavern root buttresses creeping out from outer corners */
    var roots: any[] = [
      [1 * T + 1, 2 * T + 2, 1, 1], [1 * T + 1, 9 * T + 6, 1, -1],
      [19 * T + 10, 2 * T + 4, -1, 1], [19 * T + 10, 9 * T + 10, -1, -1],
      [2 * T + 2, 10 * T + 8, 1, -1], [17 * T + 8, 10 * T + 10, -1, -1]
    ];
    for (var rti = 0; rti < roots.length; rti++) {
      var rt0 = roots[rti], rx0 = rt0[0], ry0 = rt0[1], rdx = rt0[2], rdy = rt0[3];
      for (var rs = 0; rs < 16; rs++) {
        var thick = Math.max(1, 5 - (rs >> 2));
        R(rx0 + rs * rdx, ry0 + Math.round(rs * 0.45 * rdy), thick, thick, '#180E26');
        R(rx0 + rs * rdx, ry0 + Math.round(rs * 0.45 * rdy), Math.max(1, thick - 1), 1, '#3B2458');
      }
    }
    /* Delicate glowing bioluminescent fern fronds tucked in outer cavern edges */
    var ferns: any[] = [[2, 3], [2, 8], [18, 2], [18, 8], [15, 10], [4, 10]];
    for (var fni = 0; fni < ferns.length; fni++) {
      var fnx = ferns[fni][0] * T + 6, fny = ferns[fni][1] * T + 6;
      R(fnx - 4, fny + 2, 9, 2, '#1A4652'); R(fnx - 3, fny, 7, 2, '#286878');
      R(fnx - 5, fny + 1, 3, 1, '#66E8E0'); R(fnx + 2, fny - 1, 4, 1, '#66E8E0');
      R(fnx - 1, fny - 2, 3, 2, '#4CC2C8'); R(fnx, fny - 3, 2, 1, '#A4FFF8');
    }
    /* 3 shallow organic iridescent spore-puddles reflecting the glowing mushroom caps above */
    var spuds: any[] = [[3 * T + 6, 9 * T + 6, 9, 4, '#A882F0'], [16 * T + 10, 7 * T + 8, 8, 3, '#66E8E0'], [9 * T + 12, 9 * T + 10, 10, 4, '#F06AD0']];
    for (var pdi = 0; pdi < spuds.length; pdi++) {
      var spd = spuds[pdi];
      for (var dyp = -spd[3]; dyp <= spd[3]; dyp++) {
        var lwS = Math.max(2, Math.round(spd[2] * (1 - Math.abs(dyp) / (spd[3] + 1.2)) + (hash(pdi, dyp + 8, 97) - 0.35) * 4));
        var rwS = Math.max(2, Math.round(spd[2] * (1 - Math.abs(dyp) / (spd[3] + 1.2)) + (hash(pdi, dyp + 18, 97) - 0.35) * 4));
        if (dyp === -spd[3]) R(spd[0] - lwS, spd[1] + dyp - 1, lwS + rwS, 1, '#08040E');
        R(spd[0] - lwS, spd[1] + dyp, lwS + rwS, 1, '#1A1838');
      }
      R(spd[0] - 4, spd[1] - 1, 7, 1, spd[4]);
      R(spd[0] - 1, spd[1] + 1, 4, 1, '#FFFFFF');
    }
    /* Non-solid glowing trickle winding along southmost row (y=10) + 1 fallen mushroom cap decal (item #52!) */
    for (var trx = 3 * T; trx < 18 * T + 8; trx += 2) {
      var tryS = 10 * T + 8 + (((trx >> 4) % 3) - 1);
      R(trx, tryS - 1, 2, 4, '#090512');
      R(trx, tryS, 2, 2, '#1C244A');
      if ((trx % 10) === 0) R(trx, tryS, 2, 1, '#66E8E0');
      else if ((trx % 14) === 4) R(trx, tryS + 1, 2, 1, '#E870D0');
    }
    /* Fallen mushroom cap resting on its side beside the south trickle at (11,10) */
    blob(R, 11 * T + 8, 10 * T + 6, 7, 4, '#08040E');
    blob(R, 11 * T + 7, 10 * T + 5, 6, 3, '#8C2A8E');
    blob(R, 11 * T + 6, 10 * T + 4, 4, 2, '#E064B8');
    R(11 * T + 11, 10 * T + 5, 3, 2, '#F6A8C8'); R(11 * T + 12, 10 * T + 6, 2, 1, '#D0C2E4'); /* exposed gills & snapped stub */

    /* 2. Undulating Bioluminescent Cavern Strata North Wall (NO masonry bricks!) + Moss Curtains & Multi-Tiered Shelf Fungi */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) !== '#') continue;
      X = x * T; Y = y * T;
      var f1 = y + 1 < Ht && at(room, x, y + 1) !== '#';
      var f2 = !f1 && y + 2 < Ht && at(room, x, y + 2) !== '#' && at(room, x, y + 1) === '#';
      if (f1 || f2) {
        R(X, Y, T, T, '#140B22');
        /* Sculpted irregular cavern rock strata & twisted subterranean tree roots */
        for (var cpx = 0; cpx < T; cpx++) {
          var gxW = X + cpx;
          var ridge = Math.round(Math.sin(gxW * 0.11) * 3 + Math.cos(gxW * 0.27) * 2);
          R(gxW, Y + Math.max(0, 4 + ridge), 1, T - Math.max(0, 4 + ridge), '#221436');
          R(gxW, Y + Math.max(0, 8 + ridge), 1, Math.max(2, T - 8 - ridge), '#190E28');
          if ((gxW % 11) === 0 || (gxW % 17) === 3) {
            /* Gnarled vertical subterranean root rib */
            R(gxW, Y, 2, T, '#10081B'); R(gxW, Y, 1, T, '#382254');
          }
        }
        if (f2) {
          /* Asymmetrical undulating hanging curtains of glowing teal/violet cavern moss & dangling tendrils */
          for (var mx3 = 0; mx3 < T; mx3 += 2) {
            var mh = 3 + ((hash(x * 8 + mx3, y, 117) * 10) | 0);
            var isV = hash(x * 8 + mx3, y, 118) > 0.65;
            R(X + mx3, Y, 2, Math.min(T, mh), isV ? '#48286E' : '#1E4C50');
            R(X + mx3, Y, 2, Math.min(T, Math.max(2, mh - 3)), isV ? '#7442A8' : '#347A7E');
            if (mh > 7) R(X + mx3, Y + Math.min(T - 2, mh - 2), 1, 2, isV ? '#C484F8' : '#6CE6DC');
          }
        } else {
          /* 3 single-species north-wall colonies + ~30% bare dark rock with 1px drips (item #51 — zero rainbow repeat!) */
          if (x >= 2 && x <= 7 && x !== 4) {
            /* Colony 1 (NW): big coral-rose shelf colony */
            var shx = X + 1 + ((hash(x, y, 124) * 4) | 0), shy = Y + 2 + ((hash(x, y, 125) * 5) | 0);
            R(shx, shy + 1, 9, 2, '#A8386E'); R(shx + 1, shy, 7, 2, '#E46A9C'); R(shx + 2, shy, 4, 1, '#FFB8D4');
            R(shx + 3, shy + 4, 7, 2, '#A8386E'); R(shx + 4, shy + 3, 5, 2, '#E46A9C'); R(shx + 5, shy + 3, 3, 1, '#FFB8D4');
            if (x === 3 || x === 6) { R(shx - 1, shy + 6, 5, 2, '#E46A9C'); R(shx, shy + 6, 3, 1, '#FFB8D4'); }
          } else if (x >= 15 && x <= 20) {
            /* Colony 2 (East over portal): cyan bioluminescent drip curtain */
            var shx2 = X + 2 + ((hash(x, y, 126) * 4) | 0), shy2 = Y + 2 + ((hash(x, y, 127) * 4) | 0);
            R(shx2, shy2 + 1, 8, 2, '#24748C'); R(shx2 + 1, shy2, 6, 2, '#44B4C8'); R(shx2 + 2, shy2, 3, 1, '#9AF6F8');
            R(shx2 + 2, shy2 + 3, 1, 8, '#3498B0'); R(shx2 + 5, shy2 + 3, 1, 6, '#66E8E0');
            R(shx2 + 2, shy2 + 10, 1, 2, '#A8FFF8');
          } else if (x === 11) {
            /* Colony 3: ONE lonely warm amber bracket */
            R(X + 3, Y + 5, 10, 2, '#9E5C22'); R(X + 4, Y + 4, 8, 2, '#E0923E'); R(X + 5, Y + 4, 4, 1, '#FFE48E');
            R(X + 6, Y + 8, 6, 2, '#9E5C22'); R(X + 7, Y + 7, 4, 2, '#E0923E');
          } else {
            /* ~30%+ bare sculpted rock with subtle 1px wet seepage drips */
            R(X + 4 + ((x * 5) % 8), Y + 2, 1, 10, '#0C0714');
            R(X + 5 + ((x * 5) % 8), Y + 5, 1, 5, '#34244E');
          }
          R(X, Y + 14, T, 2, '#0A0612');
        }
      }
    }

    /* Central pot warmth + east painted portal cyan-magenta shimmer */
    for (var gi3 = 0; gi3 < 3; gi3++) {
      g.globalAlpha = 0.065;
      blob(R, 9 * T + 8, 5 * T + 8, 52 - gi3 * 12, 34 - gi3 * 8, '#FF6BD6');
      blob(R, 9 * T + 8, 5 * T + 8, 26 - gi3 * 6, 18 - gi3 * 4, '#F6C468');
      blob(R, 20 * T + 4, 5 * T + 8, 30 - gi3 * 8, 22 - gi3 * 6, '#66E8E0');
    }
    /* Stepped 0.15 dark veil over outer 2 tile rings so the pot is the ONLY thing in focus (item #52!) */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(room, x, y) === '#') continue;
      if (x >= 18 && y >= 4 && y <= 6) continue; /* keep east portal clear */
      var outer2 = (x <= 2 || x >= Wd - 3 || y <= 3 || y >= Ht - 2);
      var outer3 = !outer2 && (x === 3 || x === Wd - 4 || y === Ht - 3);
      if (outer2 || outer3) {
        g.globalAlpha = outer2 ? 0.15 : 0.08;
        R(x * T, y * T, T, T, '#05020A');
      }
    }
    g.globalAlpha = 1;
    c.lamps = [
      { x: 9 * T + 8, y: 5 * T + 4, r: 84, col: '#FF8AD8', glow: 0.28 },
      { x: 5 * T + 8, y: 3 * T + 4, r: 46, col: '#66E8E0', glow: 0.18 },
      { x: 13 * T + 8, y: 3 * T + 4, r: 46, col: '#F090C8', glow: 0.18 },
      { x: 5 * T + 8, y: 8 * T + 4, r: 46, col: '#A882F0', glow: 0.18 },
      { x: 13 * T + 8, y: 8 * T + 4, r: 46, col: '#70B8E8', glow: 0.18 },
      { x: 20 * T + 8, y: 5 * T + 8, r: 52, col: '#66E8E0', glow: 0.22 }
    ];
  };

  ANIM.h3 = function (g, room, d, o) {
    var S = d.S, now = d.now, ox = o ? o.x : 0, oy = o ? o.y : 0;
    var Wp = room.w * T, Hp = room.h * T;
    var ready = !!(NEU.mushrooms && NEU.mushrooms() >= 5);
    /* Breathing organic spore-wave ripple walking the exact H3_VEIN_PTS knots (item #49!) */
    var rTick = (now / 520) | 0;
    for (var vi = 0; vi < H3_VEIN_PTS.length; vi++) {
      var pts = H3_VEIN_PTS[vi][1], nP = pts.length;
      for (var wj = 0; wj < 2; wj++) {
        var ki = (rTick + vi + wj * 3) % nP;
        var pt = pts[ki];
        g.globalAlpha = (ki === 0 || ki === nP - 1) ? 0.35 : (ready ? 0.85 : 0.62);
        g.fillStyle = ready ? H3_ECSTATIC_COLS[(rTick + vi + wj) % 3] : ((vi & 1) ? '#FF8CE2' : '#78F8EE');
        g.fillRect(ox + (pt[0] - 1) * S, oy + (pt[1] - 1) * S, (ready ? 3 : 2) * S, 2 * S);
      }
    }
    /* Held-step bioluminescent spores: now / 480 drift + H3_SWAY indexed by (now / 720) | 0 (item #52 — no Math.sin!) */
    var spStep = (now / 480) | 0;
    var swIdx = (now / 720) | 0;
    for (var i = 0; i < 24; i++) {
      var sway = H3_SWAY[(swIdx + i) % H3_SWAY.length];
      var sx = 20 + ((i * 37 + spStep * (i & 1 ? 1 : -1) + sway + Wp * 2) % (Wp - 40));
      var sy = 24 + ((i * 21 - spStep + Hp * 4) % (Hp - 40));
      var big = (i % 4) === 0;
      g.fillStyle = ready ? H3_ECSTATIC_COLS[i % 3] : H3_SPORE_COLS[i % 5];
      if (big) {
        g.globalAlpha = 0.26;
        g.fillRect(ox + (sx - 1) * S, oy + (sy - 1) * S, 3 * S, 3 * S);
      }
      g.globalAlpha = 0.74;
      g.fillRect(ox + sx * S, oy + sy * S, S, S);
    }
    /* Pot rim bubble pop at now / 700 floating right above pot (9,5) (item #52!) */
    var bub = ((now / 700) | 0) % 4;
    if (bub < 2) {
      g.globalAlpha = bub === 0 ? 0.85 : 0.45;
      g.fillStyle = bub === 0 ? '#FFE8FA' : '#9CF8F0';
      var bxP = 9 * T + 4 + ((rTick % 3) * 4), byP = 4 * T + 5 - bub;
      g.fillRect(ox + bxP * S, oy + byP * S, (bub === 0 ? 2 : 3) * S, (bub === 0 ? 2 : 1) * S);
    }
    /* Gentle cyan-pink shimmer beckoning beside the east painted portal */
    g.globalAlpha = 0.42;
    g.fillStyle = (rTick & 1) ? '#84F8EE' : '#FF96E4';
    g.fillRect(ox + (19 * T + 12) * S, oy + (5 * T + 4 + (rTick % 4) * 2) * S, 2 * S, S);
    g.globalAlpha = 1;
  };

  /* ══ PROPS (PROP) ════════════════════════════════════════════════ */
  /* Order note: PROP.menhir follows ANIM.h1; PROP.hpanel precedes NPCART.vending. */
  var PROP: any = {};

  /* ── H1 Storm Sanctuary props (menhir, stormlamp, rubble, rod, stormpillar) ── */
  PROP.menhir = {
    w: 24, h: 42, ax: 12, ay: 39,
    light: { r: 34, col: '#6E9CE8', glow: 0.12 },
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      blob(R, 12, 38, 10, 3, '#05070C');
      R(4, 34, 16, 5, SN[0]); R(5, 34, 14, 3, SN[1]); R(5, 34, 6, 1, SN[3]);
      if (k === 0) {
        /* k=0: tall narrow slightly leaning wedge monolith with forked triple-prong spiral rune */
        R(6, 20, 11, 15, SN[0]); R(7, 20, 9, 14, SN[2]); R(7, 20, 3, 14, SN[3]);
        R(7, 10, 10, 11, SN[0]); R(8, 10, 8, 11, SN[2]); R(8, 10, 2, 11, SN[4]);
        R(9, 4, 8, 7, SN[0]); R(10, 4, 6, 6, SN[2]); R(10, 3, 4, 3, SN[4]);
        R(15, 11, 2, 23, SN[1]);
        R(7, 30, 4, 4, '#1B342C'); R(8, 29, 2, 1, '#2B4E42');
        /* Forked triple-prong spiral rune (older than the door!) */
        R(11, 14, 2, 12, '#3C5E96'); R(11, 15, 2, 10, '#7AB0F4');
        R(9, 15, 1, 4, '#7AB0F4'); R(14, 15, 1, 4, '#7AB0F4'); R(9, 18, 6, 1, '#7AB0F4'); /* 3-prong fork */
        R(9, 24, 5, 1, '#588AD0'); R(9, 25, 1, 2, '#588AD0'); R(9, 26, 4, 1, '#7AB0F4'); /* spiral base */
        R(11, 15, 1, 3, '#C8E2FF');
      } else {
        /* k=1: broader heavier flat-shouldered weathered slab with diamond-and-crescent tidal rune */
        R(3, 12, 18, 23, SN[0]); R(4, 11, 16, 23, SN[2]);
        R(4, 8, 15, 4, SN[2]); R(5, 7, 13, 2, SN[3]);
        R(4, 11, 3, 23, SN[3]); R(5, 7, 4, 3, SN[4]);
        R(17, 12, 3, 22, SN[1]); R(19, 13, 1, 21, SN[0]);
        R(8, 14, 6, 1, SN[0]); R(13, 15, 2, 2, SN[0]);
        R(14, 31, 4, 3, '#1B342C'); R(15, 30, 2, 1, '#2B4E42');
        /* Carved diamond-and-crescent tidal rune */
        R(11, 16, 2, 1, '#C8E2FF'); R(9, 17, 6, 1, '#7AB0F4');
        R(8, 18, 2, 2, '#7AB0F4'); R(14, 18, 2, 2, '#7AB0F4');
        R(9, 20, 6, 1, '#7AB0F4'); R(11, 21, 2, 1, '#588AD0'); /* hollow diamond */
        R(8, 24, 2, 2, '#588AD0'); R(9, 25, 6, 2, '#7AB0F4'); R(14, 24, 2, 2, '#588AD0'); /* tidal crescent */
        R(11, 16, 2, 1, '#E0F2FF');
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      var phase = (((now / 620) | 0) + k * 2) % 4;
      g.globalAlpha = phase === 0 ? 0.34 : 0.16;
      g.fillStyle = '#84BCFF';
      g.fillRect(fx - 4 * S, fy - 24 * S, 8 * S, 12 * S);
      g.globalAlpha = 1;
      g.fillStyle = '#E0F2FF';
      if (k === 0) {
        g.fillRect(fx - S, fy - (24 - phase * 3) * S, 2 * S, 2 * S);
        if (phase === 1) { g.fillRect(fx - 3 * S, fy - 24 * S, S, 3 * S); g.fillRect(fx + 2 * S, fy - 24 * S, S, 3 * S); }
      } else {
        g.fillRect(fx - S, fy - (23 - (phase & 1) * 7) * S, 2 * S, 2 * S);
        if (phase === 2) g.fillRect(fx - 3 * S, fy - 14 * S, 6 * S, S);
      }
      g.globalAlpha = 0.45; g.fillStyle = '#98B8E0';
      g.fillRect(fx + (k ? -7 : -5) * S, fy - (26 - ((phase * 5) % 16)) * S, S, 3 * S);
      g.globalAlpha = 1;
    }
  };

  PROP.stormlamp = {
    w: 18, h: 36, ax: 9, ay: 33,
    light: { r: 62, col: '#FFBE64', glow: 0.28 },
    paint: function (R) {
      blob(R, 9, 32, 7, 2, '#05070C');
      /* Carved basalt plinth + wrought-iron post */
      R(4, 28, 10, 5, SN[0]); R(5, 28, 8, 3, SN[2]); R(5, 28, 4, 1, SN[4]);
      R(7, 14, 4, 15, ST[0]); R(8, 14, 2, 15, ST[2]); R(8, 14, 1, 14, ST[4]);
      /* Lantern bracket & hooded iron cage */
      R(4, 13, 10, 2, ST[1]); R(5, 13, 8, 1, ST[3]);
      R(4, 4, 10, 9, ST[0]);
      /* Warm glowing hurricane glass core */
      R(6, 6, 6, 7, '#B85A18'); R(7, 6, 4, 6, '#F2A43A'); R(8, 7, 2, 4, '#FFF2B8');
      /* Iron cage bars & peaked storm hood */
      R(5, 5, 1, 8, ST[2]); R(12, 5, 1, 8, ST[1]);
      R(3, 4, 12, 2, ST[1]); R(5, 2, 8, 2, ST[2]); R(7, 1, 4, 1, ST[4]);
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      if (k === 0) {
        /* k=0 NEVER dims on flash: holds warm and pops a 1-frame bright core at now / 800 (item #43!) */
        var pop = ((now / 800) | 0) % 4 === 0;
        g.globalAlpha = pop ? 0.28 : 0.16;
        g.fillStyle = '#FFD474';
        g.fillRect(fx - 4 * S, fy - 28 * S, 8 * S, 9 * S);
        g.globalAlpha = 1;
        g.fillStyle = pop ? '#FFFFFF' : '#FFF2B8';
        g.fillRect(fx - S, fy - (pop ? 27 : 26) * S, 2 * S, 3 * S);
        g.globalAlpha = 0.35; g.fillStyle = '#FFB85A';
        g.fillRect(fx - 3 * S, fy - 4 * S, 6 * S, S);
        g.globalAlpha = 1;
        return;
      }
      /* ONLY k=1 dims when the door flashes, flickering at now / 520 between flashes! */
      var flash = (now % 4700) < 120;
      var flick = ((now / 520) | 0) % 3;
      if (flash) {
        g.fillStyle = '#5E3012';
        g.fillRect(fx - 3 * S, fy - 27 * S, 6 * S, 7 * S);
        g.fillStyle = '#9A5A20';
        g.fillRect(fx - S, fy - 26 * S, 2 * S, 3 * S);
      } else {
        g.globalAlpha = flick === 0 ? 0.25 : 0.14;
        g.fillStyle = '#FFD474';
        g.fillRect(fx - 4 * S, fy - 28 * S, 8 * S, 9 * S);
        g.globalAlpha = 1;
        g.fillStyle = flick === 0 ? '#FFFFFF' : flick === 1 ? '#FFF4C0' : '#FFD068';
        g.fillRect(fx - S, fy - (26 + (flick === 0 ? 1 : 0)) * S, 2 * S, 3 * S);
        g.globalAlpha = 0.35; g.fillStyle = '#FFB85A';
        g.fillRect(fx - 3 * S, fy - 4 * S, 6 * S, S);
        g.globalAlpha = 1;
      }
    }
  };

  PROP.rubble = {
    w: 22, h: 14, ax: 11, ay: 11,
    paint: function (R, e) {
      blob(R, 11, 10, 9, 3, '#05070C');
      R(3, 6, 7, 5, SN[0]); R(4, 6, 5, 4, SN[2]); R(4, 6, 3, 1, SN[4]);
      R(10, 4, 7, 6, SN[0]); R(11, 4, 5, 5, SN[2]); R(11, 4, 3, 1, SN[3]);
      R(7, 8, 6, 4, SN[1]); R(8, 8, 4, 2, SN[3]);
      R(16, 7, 4, 3, SN[1]); R(16, 7, 2, 1, SN[3]);
      if (e && e.secret) {
        /* Hand-scratched faint cyan rune peeking under the loose stones */
        R(8, 10, 4, 1, '#5882B8'); R(9, 9, 1, 3, '#98C4FF'); R(11, 10, 1, 2, '#98C4FF');
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still() || !(e && e.secret)) return;
      /* Crisp 3px pale-cyan rune glint exclusively during the 120ms lightning beat! */
      if ((now % 4700) < 120) {
        g.fillStyle = '#B8DCFF';
        g.fillRect(fx - 3 * S, fy - S, 3 * S, S);
        g.fillRect(fx - 2 * S, fy - 2 * S, S, 3 * S);
        g.fillStyle = '#FFFFFF';
        g.fillRect(fx - 2 * S, fy - S, S, S);
      }
    }
  };

  PROP.rod = {
    w: 16, h: 42, ax: 8, ay: 39,
    light: { r: 28, col: '#8AB8FF', glow: 0.14 },
    paint: function (R) {
      blob(R, 8, 38, 6, 2, '#05070C');
      /* Scorched stone collar base */
      R(4, 34, 8, 5, '#0A0C12'); R(5, 34, 6, 3, SN[2]); R(5, 34, 3, 1, SN[4]);
      /* Ridged wrought-iron conductor mast */
      R(6, 7, 4, 28, ST[0]); R(7, 7, 2, 28, ST[2]); R(7, 7, 1, 27, ST[4]);
      /* Burn-ridged insulator rings */
      R(5, 13, 6, 2, ST[1]); R(5, 13, 5, 1, '#78889E');
      R(5, 20, 6, 2, ST[1]); R(5, 20, 5, 1, '#78889E');
      R(5, 27, 6, 2, ST[1]); R(5, 27, 5, 1, '#606C80');
      /* Forked lightning tip */
      R(7, 2, 2, 6, '#90A4C4'); R(7, 1, 1, 3, '#DCEAFF');
      R(5, 5, 2, 2, ST[3]); R(9, 5, 2, 2, ST[3]);
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      var ph = now % 4700;
      var spark = ((now / 580) | 0) % 5;
      if (ph < 160 || spark === 0) {
        g.fillStyle = ph < 160 ? '#FFFFFF' : '#A4CEFF';
        g.fillRect(fx - S, fy - 39 * S, 2 * S, 2 * S);
        /* Occasional branching static arc dancing between prongs & upper insulator ring */
        if (ph < 160) {
          g.fillRect(fx - 3 * S, fy - 36 * S, 2 * S, S);
          g.fillRect(fx - 4 * S, fy - 34 * S, S, 3 * S);
          g.fillRect(fx + 2 * S, fy - 37 * S, 2 * S, S);
          g.fillRect(fx + 3 * S, fy - 35 * S, S, 4 * S);
          g.fillStyle = '#78B4FF';
          g.fillRect(fx - 3 * S, fy - 26 * S, 6 * S, S);
        } else {
          g.fillStyle = '#80B8FF';
          g.fillRect(fx + (((now / 580) | 0) & 1 ? 2 : -3) * S, fy - 36 * S, S, 2 * S);
          g.fillRect(fx - 2 * S, fy - 26 * S, 4 * S, S);
        }
      }
    }
  };

  PROP.stormpillar = {
    w: 28, h: 48, ax: 14, ay: 44,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      var top = k === 1 ? 23 : k === 3 ? 8 : 6;
      blob(R, 14, 43, 11, 3, '#05070C');
      /* Stepped gothic basalt base plinth */
      R(5, 37, 18, 7, MO[0]); R(6, 37, 16, 2, SN[4]); R(6, 39, 16, 4, SN[2]);
      /* Fluted weathered basalt shaft */
      R(7, top, 14, 37 - top, MO[0]);
      R(8, top, 12, 37 - top, SN[2]);
      R(8, top, 3, 37 - top, SN[3]);
      R(17, top, 3, 37 - top, SN[1]);
      for (var fl = 10; fl <= 16; fl += 3) R(fl, top + 2, 1, 33 - top, SN[1]);
      if (k === 0) {
        /* k=0: tall intact fluted gothic column with scroll capital */
        R(5, top - 4, 18, 5, MO[0]); R(6, top - 4, 16, 2, SN[4]); R(6, top - 2, 16, 2, SN[2]);
        R(4, top - 6, 20, 2, SN[3]); R(5, top - 6, 18, 1, SN[4]);
        R(4, top - 4, 3, 3, SN[3]); R(5, top - 3, 1, 1, SN[0]); /* left scroll volute */
        R(21, top - 4, 3, 3, SN[2]); R(22, top - 3, 1, 1, SN[0]); /* right scroll volute */
        R(8, 30, 4, 2, '#1A342C');
      } else if (k === 1) {
        /* k=1: snapped low at mid-shaft + 2 toppled cylindrical drum chunks at base! */
        R(8, top - 3, 5, 3, SN[3]); R(9, top - 5, 3, 2, SN[4]); R(15, top - 2, 4, 2, SN[2]);
        /* Toppled drum chunk left */
        R(1, 38, 7, 6, MO[0]); R(2, 38, 5, 4, SN[2]); R(2, 38, 4, 1, SN[4]);
        /* Toppled drum chunk right */
        R(20, 40, 7, 5, MO[0]); R(21, 40, 5, 3, SN[2]); R(21, 40, 3, 1, SN[3]);
      } else if (k === 2) {
        /* k=2: tall cracked shaft draped with wet dark coastal ivy & hanging moss */
        R(5, top - 3, 18, 4, MO[0]); R(6, top - 3, 16, 2, SN[3]);
        R(10, 15, 5, 1, MO[0]); R(14, 16, 2, 3, MO[0]); R(15, 19, 3, 1, MO[0]); /* crack */
        R(7, 9, 6, 5, '#162F28'); R(8, 10, 4, 4, '#264E40'); R(9, 10, 2, 2, '#3D705C');
        R(7, 14, 3, 10, '#162F28'); R(8, 15, 2, 8, '#264E40');
        R(11, 21, 6, 4, '#162F28'); R(12, 21, 4, 3, '#264E40'); R(14, 25, 3, 8, '#1A342C');
        R(8, 32, 5, 4, '#244B3E'); R(9, 32, 3, 1, '#3D705C');
      } else {
        /* k=3: weathered pillar with inner (left, rift-facing) edge blackened & scorched by lightning! */
        R(6, top - 3, 16, 4, MO[0]); R(7, top - 3, 14, 2, SN[3]); R(7, top - 3, 5, 2, '#0B0D14');
        R(7, top, 5, 28, '#080A10'); R(8, top + 2, 4, 22, '#141824');
        R(11, top + 4, 2, 16, '#1E2434'); /* charred seam */
        R(7, top + 6, 2, 4, '#6A84AE'); R(8, top + 14, 1, 5, '#86A4D4'); /* ozone-blistered lip */
        R(12, top + 10, 3, 2, MO[0]);
      }
    }
  };

  /* ── g_hall props. (0, 0) is the foot; up is negative ───────────── */
  var RANK_LABELS = ['Z', 'C-', 'C', 'B-', 'B', 'A-', 'A', 'S', 'T'];
  function foot(w, h, light, fn, anim?) {
    var ax = w >> 1, ay = h - 3;
    return { w: w, h: h, ax: ax, ay: ay, light: light, anim: anim, paint: function (R, e?) { fn(function (x, y, ww, hh, c) { R(x + ax, y + ay, ww, hh, c); }, e || {}); } };
  }
  function live(g, sx, sy, S) { return function (x, y, w, h, col) { g.fillStyle = col; g.fillRect(sx + x * S, sy + y * S, w * S, h * S); }; }
  function under(R, hw) { R(-hw, 0, hw * 2, 2, PLM[0]); R(-hw + 2, 2, hw * 2 - 4, 1, PLM[0]); }

  /* the prize that turns: a star cup, seen at four widths */
  var CUP = [
    [[0, 3], [2, 5], [4, 13], [6, 11], [8, 7], [10, 9], [12, 3]],
    [[0, 3], [2, 3], [4, 9], [6, 7], [8, 5], [10, 7], [12, 3]],
    [[0, 1], [2, 1], [4, 3], [6, 3], [8, 3], [10, 3], [12, 1]],
    [[0, 3], [2, 3], [4, 9], [6, 7], [8, 5], [10, 7], [12, 3]]
  ];
  PROP.podium = foot(44, 62, { r: 54, col: '#FFD890', glow: 0.24 }, function (R) {
    under(R, 19);
    turn(R, 0, -6, [[1, 18, 2], [5, 18], [2, 18, -2]], GLD, 3);
    turn(R, 0, -11, [[1, 15, 2], [4, 15]], COB, 3);
    turn(R, 0, -27, [[1, 11, 1], [15, 11]], COB, 3);
    [-7, -2, 3].forEach(function (x) { R(x, -25, 1, 13, COB[1]); R(x + 1, -25, 1, 13, COB[5]); });
    turn(R, 0, -31, [[1, 14, 2], [3, 14], [1, 13, -2]], GLD, 3);
    R(-9, -21, 18, 9, PLM[0]); R(-8, -20, 16, 7, GLD[4]); R(-7, -19, 14, 5, WIN[1]); star7(R, -4, -20, GLD, 4);
    [-15, -9, -3, 3, 9, 14].forEach(function (x) { R(x, -4, 2, 2, LAMP[0]); });
    turn(R, 0, -36, [[1, 6, 2], [4, 6]], GLD, 2);
  }, function (g, sx, sy, S, now) {
    var P = live(g, sx, sy, S), f = still() ? 0 : Math.floor(now / 240) % 4, C = CUP[f], i;
    for (i = 0; i < C.length; i++) {
      var w = C[i][1], hw = w >> 1;
      P(-hw - 1, -53 + C[i][0], w + 2, 2, GLD[0]);
    }
    for (i = 0; i < C.length; i++) { w = C[i][1]; hw = w >> 1; P(-hw, -53 + C[i][0], w, 2, GLD[4]); P(f === 3 ? 0 : -hw, -53 + C[i][0], Math.max(1, hw), 2, GLD[5]); if (w > 4) P(f === 3 ? -hw : hw, -53 + C[i][0], 1, 2, GLD[2]); }
    P(-1, -40, 3, 4, GLD[3]); P(-1, -40, 1, 4, GLD[5]);
    if (f === 0) P(-3, -49, 2, 2, CRM[6]);
  });

  PROP.plaque = foot(32, 42, function (e) { return { r: 34, col: ['#FF9AC0', '#8CE8E0', '#FFE08A', '#B89CFF', '#8CB4FF'][Math.floor((e.k || 0) / 2)], glow: 0.16 }; }, function (R, e) {
    var k = e.k || 0, C = k === 8 ? COB : WING[k >> 1], s = RANK_LABELS[k];
    under(R, 7);
    turn(R, 0, -2, [[1, 7, 1], [2, 7]], GLD, 3); R(-1, -14, 3, 12, GLD[3]); R(-1, -14, 1, 12, GLD[5]); R(1, -14, 1, 12, GLD[1]);
    R(-13, -33, 26, 20, PLM[0]); bev(R, -12, -32, 24, 18, GLD, 3); R(-10, -30, 20, 14, C[1]); R(-10, -30, 20, 1, C[0]); R(-10, -17, 20, 1, C[2]);
    word(R, s, -Math.floor(wordW(s, 2) / 2), -28, CRM[6], 2);
    /* a picture light on a swan neck */
    R(-1, -37, 2, 5, GLD[2]); R(-7, -39, 14, 3, GLD[3]); R(-7, -39, 14, 1, GLD[5]); R(-6, -36, 12, 1, LAMP[0]);
  });

  PROP.rope = foot(26, 30, null, function (R, e) {
    var k = e.k || 0, v = k >= 3, n = v ? k - 3 : k, i;
    function post(x, y) { R(x - 4, y - 1, 9, 3, PLM[0]); turn(R, x, y - 3, [[1, 4, 1], [3, 4]], GLD, 3); turn(R, x, y - 19, [[4, 3, 1], [1, 2, -1], [11, 2]], GLD, 3); R(x - 2, y - 14, 4, 2, GLD[1]); }
    function cord(x, y, w, h) { R(x, y - 1, w, h + 2, WIN[0]); R(x, y, w, h, MAG[3]); R(x, y, w, 1, MAG[5]); R(x, y + h - 1, w, 1, WIN[2]); }
    if (v) {
      R(-3, -16, 6, 19, WIN[0]); R(-2, -16, 4, 19, MAG[3]); R(-2, -16, 1, 19, MAG[5]); R(1, -16, 1, 19, WIN[2]);
      if (n !== 1) post(0, n ? 0 : -6);
    } else {
      var sag = [0, 1, 2, 3, 4, 5, 5, 6];
      for (i = 0; i < 8; i++) { var x = n === 0 ? -4 + i * 2 : n === 2 ? 2 - i * 2 : -8 + i * 2; cord(x, -14 + (n === 1 ? 6 : sag[i]), 2, 4); }
      if (n === 0) { cord(-8, -14, 4, 4); post(-7, 0); } else if (n === 2) { cord(4, -14, 4, 4); post(6, 0); }
    }
  });

  PROP.bin = foot(26, 32, null, function (R) {
    under(R, 9);
    turn(R, 0, -17, [[2, 9, 2], [1, 8, -1], [12, 8], [2, 7, -1]], STE, 3); R(-7, -11, 14, 2, MAG[3]); R(-7, -11, 14, 1, MAG[5]);
    R(-7, -22, 6, 7, CRM[5]); R(-7, -22, 6, 1, CRM[6]); R(-6, -20, 4, 1, CRM[1]); R(-2, -25, 7, 9, CRM[4]); R(-2, -25, 7, 1, CRM[6]); R(0, -23, 3, 1, CRM[1]); R(3, -21, 5, 5, CRM[3]); R(3, -21, 5, 1, CRM[5]); R(1, -19, 2, 2, WIN[4]);
  });

  PROP.pen = foot(20, 34, { r: 22, col: '#FFD890', glow: 0.12 }, function (R) {
    under(R, 6); turn(R, 0, -2, [[1, 6, 1], [2, 6]], STE, 3); R(-1, -14, 2, 12, STE[4]); R(-1, -14, 1, 12, STE[5]);
    R(-7, -18, 14, 5, WOD[1]); R(-7, -19, 14, 4, WOD[4]); R(-7, -19, 14, 1, WOD[6]);
    for (var i = 0; i < 9; i++) R(1 + (i >> 1), -20 - i, 1, 1, CRM[5]);
    R(-4, -23, 2, 4, GLD[4]); R(-3, -25, 3, 3, MAG[4]); R(-2, -27, 3, 3, MAG[5]); R(-4, -20, 1, 2, PLM[0]);
  });

  PROP.couch = foot(56, 40, null, function (R, e) {
    var C = e.k ? MAG : COB, x;
    under(R, 26);
    R(-26, -5, 5, 5, GLD[1]); R(21, -5, 5, 5, GLD[1]); R(-26, -5, 2, 5, GLD[4]); R(21, -5, 2, 5, GLD[4]);
    R(-24, -30, 48, 26, C[0]);
    R(-23, -29, 46, 16, C[3]); R(-21, -31, 42, 3, C[4]); R(-21, -31, 42, 1, C[5]);
    if (e.k) { R(-25, -33, 7, 5, C[4]); R(-26, -35, 4, 3, C[5]); R(18, -33, 7, 5, C[3]); R(22, -35, 4, 3, C[5]); }     /* it has horns */
    for (x = -14; x <= 14; x += 14) { R(x, -28, 1, 14, C[1]); R(x + 1, -28, 1, 14, C[4]); }
    for (x = -21; x < 20; x += 14) star7(R, x + 3 - (x === 21 ? 2 : 0), -25, e.k ? MAG : GLD, 4);
    R(-19, -15, 38, 8, C[4]); R(-19, -15, 38, 1, C[5]); R(-19, -8, 38, 5, C[2]); R(-19, -4, 38, 1, C[1]); R(-1, -15, 1, 8, C[2]); R(0, -14, 1, 6, C[5]);
    [-26, 19].forEach(function (a) { R(a - 1, -20, 9, 18, C[0]); turn(R, a + 3, -20, [[1, 3, 1], [3, 4, 1], [13, 4]], C, 3); R(a + 1, -17, 4, 3, C[2]); });
    R(8, -20, 9, 6, BUT[1]); R(8, -21, 9, 6, BUT[4]); R(8, -21, 9, 1, BUT[6]); R(11, -19, 3, 2, BUT[2]);
  });

  PROP.cloche = foot(34, 36, null, function (R) {
    under(R, 14);
    R(-14, -13, 28, 13, STE[1]); bev(R, -14, -14, 28, 12, STE, 3); R(-11, -10, 9, 6, STE[2]); R(2, -10, 9, 6, STE[2]); R(-11, -10, 9, 1, STE[1]); R(2, -10, 9, 1, STE[1]);
    R(-16, -17, 32, 4, CRM[3]); R(-16, -17, 32, 1, CRM[6]); R(-16, -14, 32, 1, CRM[1]);
    turn(R, 0, -28, [[1, 3, 1], [1, 6, 1], [2, 8], [6, 10]], STE, 4); R(-11, -18, 22, 2, STE[5]); R(-11, -17, 22, 1, STE[2]);
    R(-1, -31, 3, 3, GLD[4]); R(-1, -31, 1, 3, GLD[6]); R(-6, -25, 2, 5, STE[6]);
  });

  PROP.counter = foot(38, 40, { r: 30, col: '#FFD8A0', glow: 0.14 }, function (R, e) {
    var f = e.k ? 1 : -1;
    under(R, 16);
    R(-16, -15, 32, 15, STE[1]); bev(R, -16, -16, 32, 15, STE, 3); R(-13, -12, 26, 8, STE[2]); R(-13, -12, 26, 1, STE[1]); R(-13, -5, 26, 1, STE[4]);
    star7(R, -3, -12, STE, 4); R(-10, -9, 4, 1, STE[4]); R(7, -9, 4, 1, STE[4]);
    R(-18, -19, 36, 4, MAG[2]); R(-18, -19, 36, 1, MAG[5]); R(-18, -16, 36, 1, MAG[1]);
    R(-6 * f - 5, -21, 10, 3, STE[4]); R(-6 * f - 5, -21, 10, 1, STE[6]); R(-6 * f - 1, -27, 2, 6, STE[5]); R(-6 * f - 1, -28, 6, 2, STE[5]); R(-6 * f + 3, -26, 2, 2, STE[4]);
    var x = 9 * f;                                          /* a small shaded lamp */
    turn(R, x, -22, [[3, 3]], GLD, 3); R(x, -26, 1, 4, GLD[3]); R(x - 3, -34, 7, 2, MAG[5]); R(x - 5, -32, 11, 5, PNK); R(x - 4, -31, 3, 3, '#FFB8D8'); R(x - 5, -27, 11, 1, LAMP[0]);
  });

  PROP.buzzer = foot(22, 34, { r: 30, col: '#FF5A78', glow: 0.18 }, function (R) {
    under(R, 7); turn(R, 0, -4, [[1, 7, 1], [4, 7]], STE, 2); turn(R, 0, -17, [[13, 4]], STE, 3); R(-4, -10, 8, 3, BUT[4]); R(-3, -10, 2, 3, STE[0]); R(1, -10, 2, 3, STE[0]);
    turn(R, 0, -21, [[1, 8, 2], [3, 8]], GLD, 3); R(-6, -28, 12, 7, '#A01838'); R(-5, -29, 10, 7, REDL); R(-3, -29, 4, 2, '#FFC4CC'); R(-6, -23, 12, 2, '#C82448');
  }, function (g, sx, sy, S, now) { if (!still() && Math.floor(now / 900) % 3 === 0) live(g, sx, sy, S)(-3, -29, 6, 2, '#FFE4E4'); });

  PROP.phone = foot(26, 32, { r: 20, col: '#FFB0A0', glow: 0.08 }, function (R) {
    under(R, 8); R(-7, -12, 2, 12, WOD[3]); R(5, -12, 2, 12, WOD[2]); R(-2, -11, 2, 9, WOD[1]); R(-6, -5, 12, 1, WOD[4]); R(-9, -14, 18, 3, WOD[2]); R(-9, -15, 18, 3, WOD[4]); R(-9, -15, 18, 1, WOD[6]);
    R(-8, -25, 16, 10, WIN[0]); turn(R, 0, -24, [[2, 5], [3, 6], [4, 7]], WIN, 4); R(-3, -22, 7, 6, CRM[4]); R(-1, -20, 3, 2, WIN[2]); R(-2, -22, 1, 1, WIN[1]); R(2, -22, 1, 1, WIN[1]); R(3, -19, 1, 1, WIN[1]); R(-3, -19, 1, 1, WIN[1]);
    R(-4, -26, 2, 2, GLD[4]); R(3, -26, 2, 2, GLD[4]);
    R(8, -13, 1, 11, WIN[3]); R(7, -3, 5, 2, WIN[3]); R(6, -4, 3, 4, WIN[4]); R(10, -4, 3, 4, WIN[4]); R(6, -4, 3, 1, WIN[6]);
  });

  PROP.camera = foot(40, 46, function () { return { r: 20, col: '#FF6A7C', glow: 0.1, a: 0.45 }; }, function (R, e) {
    var f = e.k ? -1 : 1;
    function M(x, y, w, h, c) { R(f > 0 ? x : -x - w, y, w, h, c); }
    under(R, 13);
    M(-13, -3, 26, 3, STE[2]); M(-13, -3, 26, 1, STE[4]); [-13, -2, 9].forEach(function (x) { M(x, -2, 5, 4, STE[0]); M(x + 1, -1, 2, 2, STE[4]); });
    M(-2, -18, 5, 15, STE[3]); M(-2, -18, 1, 15, STE[5]); M(2, -18, 1, 15, STE[1]); M(-3, -10, 7, 2, STE[4]);
    [6, 5, 4, 3].forEach(function (n, i) { M(-4 - i * 2, -5 - n, 2, 2, STE[3]); M(3 + i * 2, -5 - n, 2, 2, STE[2]); });
    M(-13, -34, 25, 17, STE[0]); M(-12, -33, 18, 14, COB[2]); M(-12, -33, 18, 2, COB[4]); M(-12, -21, 18, 2, COB[1]); M(-9, -29, 9, 5, COB[1]); M(-9, -29, 9, 1, COB[0]); M(-8, -27, 4, 2, GLD[4]);
    M(6, -32, 4, 12, STE[3]); M(6, -32, 4, 1, STE[5]); M(10, -33, 5, 14, STE[1]); M(10, -33, 5, 2, STE[4]); M(14, -30, 2, 8, TEA[4]); M(14, -30, 2, 3, TEA[6]);
    M(-12, -42, 10, 9, STE[0]); M(-11, -41, 8, 7, STE[3]); M(-11, -41, 8, 1, STE[5]); M(1, -41, 8, 8, STE[0]); M(2, -40, 6, 6, STE[2]); M(4, -38, 2, 2, STE[4]);
    M(-17, -25, 5, 2, STE[4]); M(-18, -25, 2, 5, STE[2]); M(4, -36, 4, 3, REDL);
  }, function (g, sx, sy, S, now, e) { if (!still() && Math.floor(now / 700) % 2) live(g, sx, sy, S)(e.k ? -8 : 4, -36, 4, 3, '#6A1C34'); });

  /* a floor can on a drum of cable: what lights the red carpet */
  PROP.cable = foot(40, 24, function () { return { r: 40, col: '#FFC880', glow: 0.1, a: 0.6 }; }, function (R, e) {
    var f = e.k ? -1 : 1;
    function M(x, y, w, h, c) { R(f > 0 ? x : -x - w, y, w, h, c); }
    M(-18, -3, 14, 1, STE[4]); M(-18, -2, 14, 2, STE[1]); M(-19, -8, 2, 7, STE[1]); M(-19, -8, 1, 7, STE[4]); M(-15, -1, 3, 2, BUT[4]);
    under(R, 6);
    M(-7, -13, 14, 13, PLM[0]); M(-6, -12, 3, 11, WOD[3]); M(-6, -12, 1, 11, WOD[4]); M(4, -12, 3, 11, WOD[2]); M(6, -12, 1, 11, WOD[1]);
    for (var i = 0; i < 4; i++) { M(-3, -10 + i * 2, 7, 2, STE[0]); M(-3, -10 + i * 2, 7, 1, STE[2]); }
    M(-4, -19, 10, 7, STE[0]); M(-3, -18, 7, 5, STE[3]); M(-3, -18, 7, 1, STE[5]); M(4, -19, 3, 7, LAMP[1]); M(4, -18, 2, 4, LAMP[0]);
  });

  PROP.giant_tv = foot(60, 66, function (e) { return { r: 44, col: '#B4CCFF', glow: 0.16 }; }, function (R, e) {
    var k = e.k || 0, i;
    under(R, 26);
    R(-26, -9, 52, 9, PLM[0]); bev(R, -25, -9, 50, 8, STE, 2); R(-21, -6, 22, 2, STE[0]); R(-20, -6, 20, 1, STE[4]); R(6, -6, 3, 3, GLD[4]); R(12, -6, 9, 3, STE[0]); R(13, -5, 3, 1, CYL); R(17, -5, 3, 1, CYL);
    R(-29, -57, 58, 48, COB[0]); bev(R, -28, -56, 56, 46, COB, 3); R(-26, -54, 52, 2, COB[4]); R(-26, -13, 52, 2, COB[1]);
    if (k !== 1) {       /* its back: the tube's hump, vents, a tangle of leads */
      R(-24, -52, 48, 34, COB[2]); R(-24, -52, 48, 1, COB[1]);
      R(-18, -51, 36, 31, COB[0]); turn(R, 0, -50, [[2, 11, 1], [3, 14], [19, 16], [4, 14, -1]], COB, 3); R(-8, -33, 16, 11, COB[1]); turn(R, 0, -32, [[2, 5, 1], [7, 6]], STE, 2); R(-1, -29, 3, 3, GLD[4]);
      for (i = 0; i < 7; i++) if (i !== 3) { R(-11 + i * 3, -45, 2, 9, COB[0]); R(-11 + i * 3 + 2, -45, 1, 9, COB[4]); }
      R(-22, -49, 3, 3, STE[4]); R(19, -49, 3, 3, STE[4]); R(-22, -24, 3, 3, STE[3]); R(19, -24, 3, 3, STE[3]);
      R(-24, -18, 8, 4, STE[1]); R(-22, -17, 2, 2, GLD[4]); R(-19, -17, 2, 2, REDL); R(14, -19, 9, 5, CRM[4]); R(15, -17, 6, 1, WIN[3]); R(15, -15, 4, 1, CRM[1]);
      R(-10, -18, 2, 9, STE[0]); R(-5, -18, 2, 7, WIN[2]); R(-5, -12, 8, 2, WIN[2]); R(1, -12, 2, 4, WIN[2]);
    } else {             /* the one that faces you */
      R(-23, -51, 37, 35, STE[0]); R(-21, -49, 33, 31, '#0C1024'); R(-19, -50, 29, 33, '#0C1024'); R(-17, -46, 11, 2, COB[3]); R(-17, -44, 2, 7, COB[3]); R(-13, -42, 4, 2, COB[2]);
      R(17, -50, 7, 7, STE[1]); R(18, -49, 5, 5, STE[4]); R(20, -49, 1, 3, STE[0]); R(17, -40, 7, 7, STE[1]); R(18, -39, 5, 5, STE[4]); R(18, -37, 3, 1, STE[0]);
      for (i = 0; i < 5; i++) { R(17, -30 + i * 3, 7, 1, COB[0]); R(17, -29 + i * 3, 7, 1, COB[4]); }
    }
    R(-28, -57, 56, 1, COB[5]); R(-12, -60, 24, 3, COB[1]); R(-11, -60, 22, 1, COB[4]);
    if (k) { R(-3, -62, 7, 2, GLD[4]); }
  }, function (g, sx, sy, S, now, e) {
    var P = live(g, sx, sy, S), t = still() ? 0 : Math.floor(now / 460);
    if (e.k === 1) {     /* pitch black, and yet: two eyes, sometimes */
      if (t % 11 > 2) { P(-12, -36, 4, t % 11 === 6 ? 1 : 4, CYL); P(-2, -36, 4, t % 11 === 6 ? 1 : 4, CYL); }
    } else P(-22, -17, 2, 2, t & 1 ? LAMP[0] : GLD[2]);
  });

  PROP.tennacutout = foot(24, 46, null, function (R) {
    under(R, 8); R(4, -14, 2, 14, WOD[3]); R(6, -8, 2, 8, WOD[2]);
    /* one flat blue silhouette with a white edge: a lapel, a big collar, two aerials */
    var row = [[-40, 6, 1], [-38, 5, 1], [-36, 4, 1]];
    row.forEach(function (r) { R(-r[1] - 1, r[0], 2, 2, COB[5]); R(r[1] - 1, r[0], 2, 2, COB[5]); });
    R(-8, -35, 16, 13, CRM[5]); R(-7, -34, 14, 11, COB[2]); R(-7, -34, 14, 1, COB[3]); R(-4, -28, 9, 3, CRM[6]); R(-3, -27, 9, 1, COB[1]); R(-3, -25, 7, 1, CRM[4]);
    R(-9, -22, 18, 20, CRM[5]); R(-8, -21, 16, 19, COB[2]); R(-8, -21, 2, 19, COB[3]); R(-3, -21, 6, 6, CRM[5]); R(-1, -21, 2, 9, WIN[4]); R(-5, -21, 2, 8, COB[1]); R(3, -21, 2, 8, COB[1]); R(-1, -2, 2, 2, CRM[5]); R(-1, -7, 2, 5, COB[0]);
  });

  PROP.baffle = foot(34, 44, null, function (R) {
    under(R, 14); R(-13, -4, 4, 4, STE[2]); R(9, -4, 4, 4, STE[2]); R(-13, -4, 4, 1, STE[4]); R(9, -4, 4, 1, STE[4]);
    R(-15, -39, 30, 36, WIN[0]); bev(R, -14, -38, 28, 34, WOD, 3);
    area(R, -11, -35, 22, 28, function (a, b) { var u = a % 7, v = b % 7; return u === 6 || v === 6 ? WIN[1] : u + v < 4 ? WIN[5] : u + v > 8 ? WIN[2] : WIN[4]; });
    R(-14, -38, 28, 1, WOD[5]);
  });

  PROP.pianobench = foot(30, 20, null, function (R) {
    under(R, 11); R(-11, -8, 2, 8, WOD[2]); R(9, -8, 2, 8, WOD[2]); R(-11, -8, 1, 8, WOD[5]); R(-12, -10, 24, 3, WOD[1]);
    R(-12, -14, 24, 5, WIN[3]); R(-12, -14, 24, 1, WIN[6]); R(-12, -10, 24, 1, WIN[1]); [-7, 0, 6].forEach(function (x) { R(x, -12, 2, 1, WIN[1]); });
  });

  PROP.bookstack = foot(24, 34, null, function (R, e) {
    under(R, 9); var n = 5 + (e.k || 0), y = -1;
    for (var i = 0; i < n; i++) { var o = [0, 1, -1, 2, 0, -2, 1][i], w = 15 - (i & 1); y -= 4; R(-8 + o, y, w + 1, 5, VIO[0]); R(-8 + o, y, w, 4, VIO[3]); R(-8 + o, y, w, 1, VIO[5]); R(-8 + o + 3, y + 1, 2, 2, GLD[4]); R(-8 + o + w - 5, y + 1, 5, 2, CRM[4]); }
  });

  PROP.micstand = foot(20, 44, null, function (R, e) {
    under(R, 6); turn(R, 0, -2, [[1, 6, 2], [2, 6]], STE, 3); R(-1, -30, 2, 28, STE[4]); R(-1, -30, 1, 28, STE[6]); R(-2, -18, 4, 2, GLD[4]);
    R(-4, -40, 8, 10, STE[0]); turn(R, 0, -39, [[1, 2, 1], [5, 3], [3, 2, -1]], STE, 4); R(-3, -36, 6, 1, STE[2]); R(-2, -31, 4, 2, GLD[3]);
    if (e.k) { R(1, -24, 5, 8, WIN[4]); R(1, -24, 5, 1, WIN[6]); R(2, -16, 1, 5, WIN[3]); }       /* a scarf somebody left */
  });

  PROP.cuecard = foot(32, 40, null, function (R, e) {
    under(R, 9); R(-9, -14, 2, 14, WOD[3]); R(7, -14, 2, 14, WOD[3]); R(-9, -14, 1, 14, WOD[5]); R(-1, -34, 2, 33, WOD[2]);
    R(-13, -33, 26, 20, PLM[0]); R(-12, -32, 24, 17, CRM[5]); R(-12, -32, 24, 1, CRM[6]); R(11, -31, 1, 16, CRM[3]); R(-12, -16, 24, 1, CRM[3]); R(-13, -15, 26, 2, WOD[4]);
    if (e.k) { word(R, 'SMILE', -9, -29, WIN[2], 1); R(-9, -22, 18, 1, MAG[4]); R(-8, -20, 17, 1, MAG[4]); R(-9, -18, 16, 1, MAG[4]); }
    else { word(R, 'APPL', -7, -30, PLM[1], 1); word(R, 'AUSE', -7, -23, PLM[1], 1); }
  });

  PROP.fern = foot(44, 50, null, function (R) {
    under(R, 9); turn(R, 0, -14, [[1, 9, 2], [3, 9], [6, 7], [4, 6, -1]], GLD, 3); R(-5, -9, 10, 1, GLD[1]); R(-7, -15, 14, 2, WOD[1]);
    R(-1, -26, 3, 12, WOD[3]); R(-1, -26, 1, 12, WOD[5]); R(-1, -22, 3, 1, WOD[1]); R(-1, -18, 3, 1, WOD[1]);
    /* seven fronds, each an arc that hangs: spine, then the leaflets under it */
    [[-1, 17, 12], [1, 17, 12], [-1, 19, 3], [1, 18, 2], [-1, 11, 17], [1, 11, 18], [1, 3, 20]].forEach(function (f, n) {
      var C = n < 2 ? 1 : n < 4 ? 2 : 3;
      for (var i = 0; i <= f[1]; i++) {
        var t = i / f[1], y = Math.round(-27 - f[2] * Math.sin(t * 2.2) + t * t * 11), x = f[0] * i, l = i < 2 ? 1 : Math.round(5 * Math.sin(Math.min(1, t * 1.1) * 2.6)) + 1;
        R(x, y, 1, l, i % 3 === 2 ? TEA[0] : TEA[C]); R(x, y, 1, 1, TEA[C + 2]);
      }
    });
  });

  PROP.monitor_wedge = foot(32, 24, function (e) { return { r: 34, col: e.x > 50 ? '#8CB4FF' : e.x > 33 ? '#FFDC90' : '#8CE8E0', glow: 0.1, a: 0.8 }; }, function (R, e) {
    under(R, 13); R(-14, -15, 28, 15, STE[0]); R(-13, -14, 26, 13, STE[2]); R(-13, -14, 26, 2, STE[5]); R(-13, -12, 26, 1, STE[1]);
    for (var y = -10; y < -2; y += 2) { R(-11, y, 22, 1, STE[1]); R(-11, y + 1, 22, 1, STE[3]); } R(-13, -2, 26, 1, STE[1]);
    R(-3, -9, 6, 5, STE[0]); R(-2, -8, 4, 3, STE[4]); R(e.k ? 8 : -10, -4, 3, 1, e.k ? CYL : LAMP[1]);
  });

  PROP.aframe = {
    w: 18, h: 20, ax: 9, ay: 18,
    paint: function (R) {
      blob(R, 9, 17, 7, 2, '#090C0E');
      /* Splayed hinged rear side-profile leg */
      R(13, 6, 2, 12, '#6E5418'); R(14, 15, 2, 3, '#4A3810');
      /* Crisp folded yellow-and-black industrial hazard A-frame */
      R(3, 3, 11, 15, '#181A1C');
      R(4, 4, 9, 12, '#D8A832'); R(4, 4, 3, 12, '#F4D45C');
      /* Diagonal yellow/black hazard trim top & bottom */
      R(4, 4, 2, 2, '#181A1C'); R(8, 4, 2, 2, '#181A1C'); R(12, 4, 1, 2, '#181A1C');
      R(5, 14, 2, 2, '#181A1C'); R(9, 14, 2, 2, '#181A1C');
      /* Bold dark arrow pointing DOWN and OUTWARD at the room, not at the machines (item #48!) */
      R(9, 7, 2, 2, '#1A181C'); R(8, 8, 2, 2, '#1A181C'); R(7, 9, 2, 2, '#1A181C'); R(6, 10, 2, 2, '#1A181C');
      R(5, 9, 1, 4, '#C82834'); R(5, 12, 4, 1, '#C82834'); R(6, 11, 2, 1, '#E03642'); /* downward-outward arrowhead */
      /* Front splayed feet + tiny wet reflection glint beneath */
      R(3, 16, 2, 2, '#181A1C'); R(11, 16, 2, 2, '#181A1C');
      R(5, 18, 6, 1, '#5A4A1C');
    }
  };

  PROP.coin = {
    w: 16, h: 12, ax: 8, ay: 7,
    paint: function (R) {
      /* 9px painted trompe-l'oeil gold coin with shadow cast WRONGLY toward top-left light + 4 fingernail scratches (item #48!) */
      R(2, 2, 9, 5, '#121216'); R(3, 1, 7, 7, '#121216'); /* wrong top-left painted drop shadow! */
      R(4, 4, 9, 5, '#9E6E1C'); R(5, 3, 7, 7, '#B88424');
      R(5, 4, 7, 5, '#E8BE4A'); R(6, 5, 5, 3, '#F6DA78');
      /* Painted-on white specular streak */
      R(6, 4, 3, 1, '#FFFFFF'); R(6, 5, 1, 1, '#FFF4C0');
      /* 4 pale fingernail-scratch pixels around the rim where people tried to pry it up */
      R(3, 8, 1, 1, '#8A9096'); R(4, 10, 1, 1, '#7C8288'); R(13, 4, 1, 1, '#8A9096'); R(12, 10, 1, 1, '#7C8288');
      /* Tiny stray drop of gold paint spattered off to the right */
      R(14, 7, 2, 1, '#E8BE4A');
    }
  };

  PROP.foldchair = {
    w: 22, h: 26, ax: 11, ay: 23,
    paint: function (R) {
      /* Long dark sodium-tinted shadow cast left away from machines */
      blob(R, 9, 22, 9, 3, '#080C0E');
      /* Angled tubular steel X-legs */
      R(6, 14, 2, 9, ST[1]); R(14, 14, 2, 9, ST[2]);
      R(8, 17, 6, 1, ST[2]); R(9, 15, 2, 8, ST[0]); R(12, 16, 2, 7, ST[1]);
      /* Contoured dull-slate steel seat & backrest catching warm sodium edge on right */
      R(5, 12, 12, 4, ST[0]); R(6, 12, 10, 3, ST[2]); R(13, 12, 3, 3, '#726A54');
      R(5, 4, 11, 8, ST[0]); R(6, 5, 9, 6, ST[2]);
      R(6, 5, 9, 1, ST[4]); R(13, 5, 2, 6, '#84785C'); /* warm sodium edge rim */
      R(5, 11, 2, 3, ST[2]); R(14, 11, 2, 3, ST[3]);
    }
  };

  PROP.trashbit = {
    w: 16, h: 12, ax: 8, ay: 9,
    paint: function (R) {
      /* Crushed unlabeled silver can + torn golden foil wrapper on tile floor */
      blob(R, 6, 8, 4, 2, '#080C0E');
      R(3, 5, 6, 4, '#56626A'); R(4, 5, 4, 3, '#98A8B2'); R(5, 5, 2, 1, '#DCE8F0');
      R(5, 7, 2, 1, '#3A444C'); /* crushed waist crease */
      R(10, 7, 5, 3, '#6A4E16'); R(11, 6, 4, 3, '#D8A838'); R(12, 6, 2, 1, '#FFE684');
    }
  };

  PROP.hpanel = {
    w: 14, h: 24, ax: 7, ay: 22,
    light: { r: 28, col: '#5BDBE8', glow: 0.14 },
    paint: function (R, e) {
      blob(R, 7, 21, 4, 2, '#090C0E');
      R(6, 11, 2, 11, ST[2]); R(5, 20, 4, 2, ST[1]);
      R(2, 3, 10, 9, ST[1]); R(3, 4, 8, 7, ST[2]); R(3, 4, 8, 1, ST[4]);
      /* dark readout screen with row of dashes */
      R(4, 5, 6, 3, '#0B1214'); R(5, 6, 1, 1, '#58A89A'); R(7, 6, 1, 1, '#58A89A'); R(9, 6, 1, 1, '#58A89A');
      /* resting LED housing + secondary telemetry pip */
      R(5, 9, 2, 1, '#26383A');
      R(8, 9, 2, 1, e && e.secret ? '#5A3832' : '#263038');
      if (e && e.secret) {
        /* scratched tally marks under the grime on the second panel ("one, then two, then nothing") */
        R(3, 11, 1, 1, '#8C98A0'); R(5, 11, 1, 1, '#8C98A0'); R(7, 11, 1, 1, '#8C98A0');
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var sec = !!(e && e.secret);
      var t1 = ((now / 500) | 0);
      var on = (t1 + (sec ? 1 : 0)) & 1;
      g.fillStyle = on ? '#66F0E0' : '#182A2C';
      g.fillRect(fx - 2 * S, fy - 13 * S, 2 * S, S);
      /* Out-of-step secondary telemetry LED & quiet dash cursor scan (<= 1 Hz) */
      var t2 = t1 >> 1;
      var on2 = (t2 + (sec ? 1 : 0)) % 3 === 0;
      g.fillStyle = on2 ? (sec ? '#FF8A64' : '#E8C864') : '#221C1A';
      g.fillRect(fx + S, fy - 13 * S, 2 * S, S);
      var cur = (t1 + (sec ? 2 : 0)) % 3;
      g.fillStyle = '#9CF8EC';
      g.fillRect(fx + (-2 + cur * 2) * S, fy - 16 * S, S, S);
    }
  };

  /* ── H3 trip grotto props ───────────────────────────────────────── */
  var SHROOM_CAP = [
    ['#481858', '#8C2A8E', '#D852B8', '#FF9AE2'],
    ['#541A3C', '#9E3268', '#E0649A', '#FFB4D0'],
    ['#261A5E', '#4C36A6', '#846CE8', '#C6B8FF'],
    ['#14304C', '#24628A', '#44A2C4', '#98E8F4']
  ];
  PROP.bigshroom = {
    w: 28, h: 38, ax: 14, ay: 35,
    light: { r: 46, col: '#D87AE8', glow: 0.18 },
    paint: function (R, e, g?) {
      var k = (e && e.k) || 0;
      blob(R, 14, 34, 10, 3, '#08040E');
      R(7, 33, 4, 1, '#7A648E'); R(17, 33, 4, 1, '#68547A');
      if (k === 0) {
        /* k=0 (5,3): towering stately bulbous dome LEANING 2px right toward center (item #52!) */
        R(10, 24, 8, 11, '#7E6A90'); R(11, 24, 6, 11, '#B8A4CC'); R(11, 24, 2, 10, '#E4D8F2');
        R(12, 16, 8, 9, '#7E6A90'); R(13, 16, 6, 9, '#B8A4CC'); R(13, 16, 2, 8, '#E4D8F2');
        /* Hanging ruffled veil skirt shifted 2px */
        R(10, 21, 12, 3, '#C4AED8'); R(11, 23, 3, 2, '#9A84B0'); R(18, 23, 3, 2, '#9A84B0'); R(14, 23, 4, 3, '#E4D8F2');
        /* Glowing warm-pink underside gills shifted 2px */
        blob(R, 16, 16, 10, 3, '#883476');
        for (var g0 = 8; g0 <= 24; g0 += 2) R(g0, 15, 1, 3, '#F8A0D0');
        /* Bulbous towering iridescent cap leaning 2px right */
        blob(R, 16, 10, 11, 7, '#641B72');
        blob(R, 15, 8, 9, 6, '#C83EAC');
        blob(R, 14, 6, 6, 4, '#A4EA5C');
        blob(R, 19, 9, 4, 3, '#4ED8E0');
        R(11, 5, 4, 2, '#E4FF98'); R(20, 8, 3, 2, '#A4FFF8'); R(9, 11, 3, 2, '#FF9AE2');
      } else if (k === 1) {
        /* k=1 (13,3): visibly curved stalk leaning LEFT toward pot (9,5), exposing lush soft-pink radial gills! */
        R(13, 25, 7, 10, '#8A769A'); R(14, 25, 4, 10, '#C2B0D4'); R(14, 25, 2, 9, '#E2D6EE');
        R(11, 19, 7, 8, '#8A769A'); R(12, 19, 4, 8, '#C2B0D4'); R(12, 19, 2, 7, '#E2D6EE');
        R(9, 15, 6, 6, '#A894BC'); R(10, 15, 3, 5, '#D8CAE6');
        /* Tilted cap angling left toward (9,5) */
        blob(R, 12, 11, 11, 6, '#5A1B40');
        blob(R, 12, 9, 10, 5, '#C44482');
        blob(R, 10, 7, 6, 3, '#F07CB0');
        R(7, 6, 4, 2, '#FFC4DE'); R(16, 9, 3, 2, '#FFA4C8');
        /* Prominent lush soft-pink radial underside gills exposed to viewer! */
        blob(R, 11, 15, 9, 4, '#C46890');
        blob(R, 11, 15, 8, 3, '#F6A8C8');
        for (var g1 = 4; g1 <= 17; g1 += 2) R(g1, 13, 1, 4, '#FFD6E8');
        R(7, 15, 7, 1, '#FFFFFF');
      } else if (k === 2) {
        /* k=2 (5,8): wide scalloped parasol cap shadowing an expressive deadpan unblinking spore-face! */
        R(9, 16, 10, 19, '#7E6C90'); R(10, 16, 8, 19, '#BDB0D0'); R(10, 16, 3, 18, '#DFD4EC');
        /* Wide scalloped umbrella cap */
        blob(R, 14, 11, 13, 6, '#281C62');
        blob(R, 14, 9, 12, 5, '#523CB2');
        blob(R, 13, 7, 8, 3, '#8872EC');
        /* Scalloped lower umbrella brim */
        for (var sc = 2; sc <= 22; sc += 4) { R(sc, 14, 3, 2, '#3C2886'); R(sc + 1, 13, 2, 1, '#A694FF'); }
        R(7, 7, 4, 2, '#D4C8FF'); R(17, 9, 3, 2, '#B8AAFF');
        /* Expressive deadpan wide-eyed unblinking spore-face staring straight ahead */
        R(10, 20, 3, 3, '#160E24'); R(11, 21, 1, 1, '#E6DCFF'); /* left staring eye */
        R(15, 20, 3, 3, '#160E24'); R(16, 21, 1, 1, '#E6DCFF'); /* right staring eye */
        R(11, 26, 6, 1, '#1A1026'); /* deadpan serene line mouth */
      } else {
        /* k=3 (13,8): drooping deep-indigo/teal cluster half in shadow + TWO baby caps sprouting off curved base */
        R(11, 16, 7, 19, '#4A5272'); R(11, 16, 3, 18, '#8EA0BC'); R(15, 16, 3, 18, '#282E46');
        /* Drooping wet indigo-teal cap (left lit wet teal, right deep shadow) */
        blob(R, 14, 12, 10, 6, '#0E1C34');
        blob(R, 12, 10, 8, 5, '#246088');
        blob(R, 10, 8, 5, 3, '#4CA8CA');
        R(7, 8, 3, 2, '#9CF0FA'); R(16, 11, 5, 5, '#10203A'); /* shadow half */
        R(5, 14, 4, 3, '#1E4E6E'); R(19, 14, 4, 3, '#0B162C'); /* drooping rims */
        /* Baby cap 1 sprouting left off curved base */
        R(5, 29, 3, 6, '#7C8CA8'); R(6, 29, 1, 5, '#B2C4DC');
        R(2, 26, 8, 4, '#1B4666'); R(3, 25, 6, 3, '#449EC0'); R(4, 25, 2, 1, '#9CF0FA');
        /* Baby cap 2 sprouting right off curved base */
        R(20, 30, 3, 5, '#3E4864');
        R(18, 28, 7, 3, '#10203A'); R(19, 27, 5, 2, '#24587A'); R(20, 27, 2, 1, '#6AC6DE');
        /* Bake a crisp 0.4 dark shadow over k=3's right half ("half in shadow", item #52!) */
        if (g) {
          g.globalAlpha = 0.4;
          R(14, 6, 11, 29, '#040610');
          g.globalAlpha = 1;
        }
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0, P = SHROOM_CAP[k & 3];
      var beat = (((now / 620) | 0) + k) % 4;
      /* Gently breathing luminescent cap shimmer */
      if (beat === 0 || beat === 1) {
        g.globalAlpha = beat === 0 ? 0.85 : 0.4;
        g.fillStyle = k === 0 ? '#E4FF98' : k === 1 ? '#FFD6E8' : P[3];
        g.fillRect(fx - 5 * S, fy - (30 + (beat === 0 ? 1 : 0)) * S, 8 * S, S);
        g.globalAlpha = 0.36;
        g.fillRect(fx - 7 * S, fy - 20 * S, 12 * S, S);
        g.globalAlpha = 1;
      }
      if (k === 3) {
        /* Slow 1px shimmering dew-drop beading off k=3's right cap rim every ~1.6s (uses /800 safely!) */
        var dTick = ((now / 800) | 0) % 4;
        if (dTick === 0 || dTick === 1) {
          g.fillStyle = dTick === 0 ? '#E4FCFF' : '#8CE8F8';
          g.fillRect(fx + 8 * S, fy - (19 - dTick * 4) * S, S, 2 * S);
        }
      }
    }
  };

  PROP.tinyshroom = {
    w: 16, h: 16, ax: 8, ay: 13,
    paint: function (R, e) {
      var k = (e && e.k) || 0;
      if (k === 1) {
        /* k=1 (11,7): distinct dark rich circular soil ring + tiny twin sprout bud! */
        blob(R, 8, 12, 7, 3, '#07030C');
        blob(R, 8, 12, 5, 2, '#1A0E26');
        R(7, 7, 2, 6, '#C8BAD8'); R(4, 4, 8, 4, '#A6469A'); R(5, 3, 6, 2, '#EC80D4');
        /* Tiny twin sprout bud growing right beside it */
        R(11, 10, 1, 3, '#B8A8CA'); R(10, 9, 3, 2, '#D86AC0'); R(11, 8, 1, 1, '#FFB4EC');
      } else if (k === 2) {
        /* k=2 (3,5): sharply curved stalk bent hard LEFT toward west wall, listening! */
        blob(R, 9, 12, 5, 2, '#08040E');
        R(9, 9, 2, 4, '#B8A8CA'); R(7, 7, 3, 3, '#C8BAD8'); R(5, 6, 3, 2, '#DCD0E8');
        R(2, 3, 5, 6, '#963A8C'); R(3, 3, 4, 4, '#E878CE'); R(4, 3, 2, 2, '#FFC0F0');
      } else if (k === 3) {
        /* k=3 (16,9 — secret!): tilted umbrella cap revealing glowing cyan-lavender spiral spore-print sigil on soil! */
        blob(R, 8, 12, 6, 3, '#08040E');
        /* Glowing cyan-lavender spiral spore-print sigil stamped on soil beneath gills */
        R(6, 11, 5, 1, '#66F0E0'); R(10, 12, 1, 2, '#66F0E0'); R(7, 13, 3, 1, '#C8A8FF'); R(7, 12, 2, 1, '#A4FFF8');
        R(8, 6, 2, 6, '#C8BAD8'); R(3, 3, 10, 4, '#4E30A2'); R(4, 2, 8, 3, '#987CF4');
        R(5, 2, 4, 1, '#D2C4FF'); R(6, 5, 4, 1, '#66F0E0');
      } else {
        /* k=0 (7,7): rose cap with prominent 3x2 luminous lime-green stain blotch */
        blob(R, 8, 12, 5, 2, '#08040E');
        R(7, 7, 2, 6, '#C8BAD8'); R(3, 4, 10, 4, '#B24296'); R(4, 3, 8, 3, '#F082D4');
        R(8, 3, 3, 2, '#78F47A'); R(9, 3, 2, 1, '#C8FFC4'); /* prominent lime-green stain! */
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      var on = (((now / 840) | 0) + k) % 3 === 0;
      if (on) {
        g.fillStyle = k === 3 ? '#96FFF6' : k === 0 ? '#A8FF9E' : '#FFC4F2';
        if (k === 3) g.fillRect(fx - S, fy - S, 3 * S, S);
        else g.fillRect(fx - 2 * S, fy - 9 * S, 3 * S, S);
      }
    }
  };

  PROP.spoon = {
    w: 18, h: 18, ax: 9, ay: 15,
    paint: function (R, e) {
      var rightSide = !!(e && e.k === 1);
      if (rightSide) {
        /* Right of pot (11,4): angled silver soup ladle pointing LEFT-DOWN toward pot (9,5) */
        R(3, 7, 6, 4, '#5A6A7C'); R(4, 7, 5, 3, '#B8CBE0'); R(4, 7, 3, 2, '#F4FAFF');
        R(8, 7, 3, 2, '#9CB0C4'); R(10, 6, 3, 2, '#C8DAE8'); R(12, 5, 3, 2, '#E4F0FA'); R(14, 4, 2, 2, '#FFFFFF');
      } else {
        /* Left of pot (7,4): angled silver soup ladle pointing RIGHT-DOWN toward pot (9,5) */
        R(9, 7, 6, 4, '#5A6A7C'); R(9, 7, 5, 3, '#B8CBE0'); R(11, 7, 3, 2, '#F4FAFF');
        R(7, 7, 3, 2, '#9CB0C4'); R(5, 6, 3, 2, '#C8DAE8'); R(3, 5, 3, 2, '#E4F0FA'); R(2, 4, 2, 2, '#FFFFFF');
      }
    },
    anim: function (g, fx, fy, S, now, e) {
      if (still()) return;
      var k = (e && e.k) || 0;
      var st = ((now / 620) | 0) + (k ? 2 : 0);
      var bob = (st % 4 === 1) ? 2 : ((st & 1) ? 1 : 0);
      var gl = st % 4;
      /* Traveling silver specular glint along angled levitating soup ladle */
      g.fillStyle = '#FFFFFF';
      var gx = k ? (-4 + gl * 2) : (3 - gl * 2);
      g.fillRect(fx + gx * S, fy - (9 + bob) * S, 2 * S, S);
    }
  };

  /* ══ PRIZE NPCS & VENDING MACHINES (NPCART) ══════════════════════ */
  var NPCART: any = {};

  /* ── h2 vending machine (32x50, exact olive/teal/sodium contract) ─ */
  NPCART.vending = {
    w: 32, h: 50, ax: 16, ay: 48,
    paint: function (R, e?) {
      var off = punches() >= 6;
      var vid = (e && e.v) || '';
      /* base shadow + olive metal cabinet body */
      R(2, 47, 28, 3, '#090C0C');
      R(2, 2, 28, 45, '#3A4636');
      R(2, 2, 28, 2, '#4E5C48');               /* top lip */
      /* desaturated teal left stile & frame */
      R(2, 4, 3, 42, '#2A403C');
      R(2, 4, 1, 42, '#3B5650');
      /* top sodium light tube housing */
      R(5, 0, 22, 3, '#1C221E');
      R(6, 1, 20, 2, off ? '#1A140C' : '#E0A04A');
      /* glass display window (left side, x=5..19, y=5..25) */
      R(5, 5, 15, 21, '#101818');
      R(6, 6, 13, 19, '#1B2828');
      /* dusty bottles & snacks behind glass (preserves (6,10)=#6B7A6E & (9,15)=#D8E8C0) */
      R(6, 9, 3, 5, '#6B7A6E'); R(7, 8, 1, 1, '#8A9C8E');
      if (vid === 'vend_a') {
        /* "DEEZ NUTZ": bright golden-ochre & crimson crinkly snack bags */
        R(10, 9, 4, 5, '#C8303C'); R(11, 9, 2, 3, '#F26868'); R(11, 10, 2, 1, '#FFE478');
        R(15, 9, 4, 5, '#D8A230'); R(16, 9, 2, 3, '#FFE070'); R(16, 11, 2, 1, '#C8303C');
        R(6, 16, 4, 4, '#C8303C'); R(7, 16, 2, 2, '#F46E6E');
        R(11, 16, 4, 4, '#E0AC34'); R(12, 16, 2, 2, '#FFF098');
        R(16, 16, 3, 4, '#C8303C'); R(16, 17, 2, 1, '#FFE478');
      } else if (vid === 'vend_b') {
        /* Can with no label: stark rows of uncanny blank brushed-silver aluminum cylinders */
        R(11, 9, 3, 5, '#8A98A2'); R(12, 9, 1, 5, '#D8E4EC');
        R(15, 9, 3, 5, '#7E8C96'); R(16, 9, 1, 5, '#C8D6E0');
        R(6, 16, 3, 4, '#8A98A2'); R(7, 16, 1, 4, '#D8E4EC');
        R(11, 16, 3, 4, '#92A0AA'); R(12, 16, 1, 4, '#E6F0F8');
        R(15, 16, 3, 4, '#82909A'); R(16, 16, 1, 4, '#D0DCE4');
      } else if (vid === 'vend_c') {
        /* "HOLD ME": plump pale-lavender & soft-cream pillowy packets */
        R(10, 9, 4, 5, '#B896D8'); R(11, 9, 2, 3, '#EFE2FA');
        R(15, 9, 4, 5, '#DFC6EC'); R(16, 9, 2, 3, '#FFF4FF');
        R(6, 16, 4, 4, '#B896D8'); R(7, 16, 2, 2, '#EAD6F8');
        R(11, 16, 4, 4, '#E8D8F4'); R(12, 16, 2, 2, '#FFFFFF');
        R(16, 16, 3, 4, '#C4A8DE'); R(16, 16, 2, 2, '#F2E6FA');
      } else {
        R(11, 9, 3, 5, '#5E6E64'); R(12, 8, 1, 1, '#7E8E84');
        R(15, 10, 3, 4, '#7E6454');
        R(6, 16, 4, 4, '#8A4848');
        R(11, 16, 4, 4, '#4E6E8A');
        R(16, 16, 3, 4, '#8A7A48');
      }
      R(6, 14, 13, 1, '#2D3C3A'); R(6, 20, 13, 1, '#2D3C3A');
      /* cracked glass highlight (preserves (9,15)=#D8E8C0) */
      R(8, 14, 2, 1, '#D8E8C0'); R(9, 15, 1, 2, '#D8E8C0'); R(10, 17, 2, 1, '#9CB08E');
      /* right control panel + keypad + coin slot (note: (22,20) stays olive #3A4636) */
      R(21, 7, 7, 10, '#242E24');
      R(22, 8, 5, 3, off ? '#1A140C' : '#58826E');
      R(22, 12, 2, 1, '#6C7C68'); R(25, 12, 2, 1, '#6C7C68');
      R(22, 14, 2, 1, '#6C7C68'); R(25, 14, 2, 1, '#B85242');
      R(22, 23, 5, 4, '#242E24'); R(24, 24, 1, 2, '#0D120D');
      /* dispenser flap chute */
      R(5, 33, 16, 9, '#18201A'); R(6, 34, 14, 7, '#0D120E'); R(6, 34, 14, 2, '#2B362C');
      /* green-on-black mould bloom at lower-left seam (preserves (2,28)=#4A6B35, (3,28)=#141A10) */
      R(2, 28, 1, 3, '#4A6B35'); R(3, 28, 2, 2, '#141A10'); R(2, 31, 2, 1, '#344E24');
      /* rust streak running down the right edge (preserves (29,12)=#7A3A22) */
      R(29, 8, 1, 18, '#7A3A22'); R(28, 14, 1, 9, '#5A2A18');
      /* glass specular streaks, spiral coils, price tags, side vent */
      R(6, 6, 2, 1, '#3B5450'); R(6, 7, 1, 2, '#3B5450');
      R(7, 22, 2, 2, vid === 'vend_a' ? '#C89834' : vid === 'vend_b' ? '#8E9CA6' : vid === 'vend_c' ? '#C4A8DE' : '#5E6E64');
      R(11, 22, 2, 2, vid === 'vend_a' ? '#C8343E' : vid === 'vend_b' ? '#92A0AA' : vid === 'vend_c' ? '#DFC6EC' : '#6A5848');
      R(15, 22, 3, 2, vid === 'vend_a' ? '#E0AC38' : vid === 'vend_b' ? '#7E8C96' : vid === 'vend_c' ? '#B896D8' : '#4A6258');
      R(6, 15, 3, 1, '#B8B090'); R(11, 15, 3, 1, '#B8B090'); R(15, 15, 3, 1, '#B8B090');
      R(22, 28, 5, 1, '#263024'); R(22, 30, 5, 1, '#263024'); R(22, 32, 5, 1, '#263024');
      R(23, 35, 3, 4, '#18201A'); R(24, 36, 1, 2, '#0D120E');
      /* Unmistakable per-machine storytelling wear & cabinet accents (strictly avoiding all 9 fixes140 contract pixels! item #46) */
      if (vid === 'vend_a') {
        /* Red side stripe x=27..28, y=30..44 + 2 sticker blocks x=4..6, y=36..40 + header plate & kick scuffs */
        R(27, 30, 2, 15, '#B82C34'); R(27, 30, 1, 15, '#E24A52');
        R(4, 36, 3, 2, '#FFE068'); R(4, 39, 3, 2, '#5CC8E0');
        R(6, 27, 14, 5, '#5E181E'); R(7, 28, 6, 3, '#C8303C'); R(13, 28, 6, 3, '#E8B23A');
        R(8, 29, 4, 1, '#FFF4C8'); R(14, 29, 4, 1, '#5E181E');
        R(6, 42, 4, 2, '#1A2218'); R(12, 43, 6, 2, '#182016'); R(15, 42, 3, 1, '#263024');
      } else if (vid === 'vend_b') {
        /* Cyan marquee y=3..4, x=13..28 + 3px dent shade at (24,38) + taped marquee & knuckle dent */
        R(13, 3, 16, 2, '#349AA8'); R(14, 3, 14, 1, '#7CEAF4');
        R(24, 38, 3, 2, '#1E261E'); R(25, 38, 2, 1, '#586652');
        R(6, 27, 14, 5, '#121518'); R(7, 28, 12, 3, '#22282E'); R(6, 29, 14, 1, '#101216');
        R(23, 21, 4, 2, '#222A20'); R(24, 21, 2, 1, '#546450');
        R(22, 41, 4, 1, '#586654'); R(24, 42, 3, 1, '#263024');
      } else if (vid === 'vend_c') {
        /* 1px light glass crack x=14..20, y=18..26 (misses (9,15)!) + black-and-yellow hazard tape y=33, x=12..26 */
        R(14, 18, 1, 1, '#D8E8D4'); R(15, 19, 1, 1, '#D8E8D4'); R(16, 20, 1, 1, '#B4CCB4');
        R(17, 21, 1, 1, '#D8E8D4'); R(18, 22, 1, 2, '#D8E8D4'); R(19, 24, 1, 1, '#B4CCB4'); R(20, 25, 1, 2, '#D8E8D4');
        for (var txC = 12; txC < 26; txC += 2) {
          R(txC, 33, 2, 2, ((txC >> 1) & 1) ? '#141618' : '#E8C438');
        }
        R(22, 24, 6, 4, '#F4B4CC'); R(22, 24, 2, 2, '#FFE0EC'); R(23, 26, 4, 1, '#9E5A78');
        R(11, 36, 2, 2, '#F2D0E6'); R(14, 36, 2, 2, '#F2D0E6'); R(12, 37, 3, 2, '#E2B4D8'); R(13, 39, 1, 1, '#E2B4D8');
        R(27, 36, 2, 6, '#5A2A18'); R(28, 39, 1, 4, '#7A3A22');
        R(22, 47, 8, 3, '#10181C'); R(24, 48, 5, 1, '#263A42');
      }
      /* cabinet feet */
      R(4, 46, 4, 2, '#181E18'); R(24, 46, 4, 2, '#181E18');
    },
    anim: function (g, fx, fy, S, now) {
      if (still() || punches() >= 6) return;
      var dim = ((now / 200) | 0) & 1;
      g.fillStyle = dim ? '#1A140C' : '#E0A04A';
      g.fillRect(fx - 10 * S, fy - 47 * S, 20 * S, 2 * S);
    },
    light: function () {
      if (punches() >= 6) return { r: 16, col: '#E0A04A', glow: 0.05 };
      return { r: 66, col: '#E0A04A', glow: 0.24 };
    }
  };

  /* ── the nine prize exhibits (NPCART.prize0 .. NPCART.prize8) ───── */
  /* 0: Z — a participation certificate, unsigned */
  /* the nine prizes */
  function easel(R, h) { R(-11, -h, 2, h, WOD[2]); R(9, -h, 2, h, WOD[2]); R(-11, -h, 1, h, WOD[5]); R(9, -h, 1, h, WOD[4]); R(-13, -12, 26, 3, WOD[1]); R(-13, -13, 26, 3, WOD[4]); R(-13, -13, 26, 1, WOD[6]); }
  /* Z: a certificate that stops after one letter */
  NPCART.prize0 = foot(38, 48, { r: 40, col: '#FFD8A8', glow: 0.18 }, function (R) {
    under(R, 12); easel(R, 15); R(-17, -41, 34, 29, PLM[0]); bev(R, -16, -40, 32, 27, GLD, 3); R(-14, -38, 28, 23, GLD[1]); R(-13, -37, 26, 21, CRM[5]); R(-13, -37, 26, 1, CRM[3]);
    R(-9, -34, 18, 2, WIN[3]); R(-6, -31, 12, 1, CRM[2]); R(-9, -24, 18, 1, CRM[2]); R(-8, -28, 1, 4, PLM[1]); R(-7, -29, 3, 1, PLM[1]); R(-7, -27, 2, 1, PLM[1]); R(-4, -26, 2, 1, PLM[2]);
    R(5, -22, 5, 5, WIN[3]); R(6, -21, 2, 2, WIN[5]); R(5, -17, 2, 4, WIN[2]); R(8, -17, 2, 3, WIN[3]);
  });
  /* C-: a star's folding chair, back to you */
  NPCART.prize1 = foot(38, 48, { r: 36, col: '#FFB0D0', glow: 0.16 }, function (R) {
    under(R, 13);
    for (var i = 0; i < 14; i++) { R(-12 + Math.round(i * 1.6), -15 + i, 4, 2, WOD[3]); R(-12 + Math.round(i * 1.6), -15 + i, 3, 1, WOD[5]); }
    for (i = 0; i < 14; i++) { R(9 - Math.round(i * 1.6), -15 + i, 4, 2, WOD[4]); R(9 - Math.round(i * 1.6), -15 + i, 3, 1, WOD[6]); }
    R(-13, -2, 26, 2, WOD[3]); R(-13, -2, 26, 1, WOD[5]); R(-1, -10, 2, 2, GLD[5]);
    R(-13, -19, 26, 5, MAG[1]); R(-13, -19, 26, 2, MAG[3]); R(-15, -28, 4, 14, WOD[3]); R(11, -28, 4, 14, WOD[3]); R(-17, -29, 7, 3, WOD[4]); R(10, -29, 7, 3, WOD[4]); R(-17, -29, 7, 1, WOD[6]); R(10, -29, 7, 1, WOD[6]);
    R(-13, -44, 3, 27, WOD[4]); R(10, -44, 3, 27, WOD[3]); R(-13, -44, 1, 27, WOD[6]); R(10, -44, 1, 27, WOD[5]);
    R(-14, -42, 28, 15, MAG[0]); R(-14, -42, 28, 13, MAG[3]); R(-14, -42, 28, 1, MAG[5]); R(-14, -30, 28, 1, MAG[1]); R(-10, -40, 1, 10, MAG[2]); R(9, -40, 1, 10, MAG[2]); star7(R, -3, -39, GLD, 4);
  });
  /* C: one button, no slot */
  NPCART.prize2 = foot(38, 56, { r: 44, col: '#8CF0EC', glow: 0.22 }, function (R) {
    under(R, 15); R(-16, -51, 32, 51, TEA[0]); bev(R, -15, -50, 30, 47, TEA, 3); R(-13, -3, 5, 3, STE[1]); R(8, -3, 5, 3, STE[1]);
    R(-13, -48, 26, 8, CYL); R(-13, -48, 26, 1, '#C8F8F4'); [-9, -1, 7].forEach(function (x) { R(x, -45, 3, 3, TEA[0]); });
    R(-13, -38, 18, 27, TEA[0]); R(-12, -37, 16, 25, TEA[1]); for (var i = 0; i < 3; i++) { R(-12, -30 + i * 8, 16, 1, STE[4]); R(-12, -29 + i * 8, 16, 1, TEA[0]); } R(-10, -36, 2, 9, TEA[3]); R(-7, -36, 1, 6, TEA[3]);
    R(6, -34, 8, 11, STE[1]); R(6, -34, 8, 1, STE[4]); R(7, -32, 6, 6, '#8A1838'); R(8, -32, 4, 5, REDL); R(8, -32, 2, 1, '#FFD0D4');
    R(-11, -9, 22, 5, TEA[0]); R(-10, -8, 20, 1, STE[4]);
  }, function (g, sx, sy, S, now) { if (!still() && Math.floor(now / 1100) % 4 === 3) live(g, sx, sy, S)(8, -32, 4, 5, '#A02040'); });
  /* B-: the fish appear to be fine */
  function koi(P, x, y, f, C) { P(x, y, 6, 3, C[4]); P(x + 1, y - 1, 3, 1, C[5]); P(f > 0 ? x - 2 : x + 6, y - 1, 2, 2, C[3]); P(f > 0 ? x - 2 : x + 6, y + 2, 2, 1, C[3]); P(f > 0 ? x + 4 : x + 1, y, 1, 1, PLM[0]); }
  NPCART.prize3 = foot(46, 48, { r: 42, col: '#8CE4F0', glow: 0.2 }, function (R) {
    under(R, 19); R(-19, -13, 38, 13, WOD[0]); bev(R, -18, -13, 36, 12, WOD, 3); R(-15, -10, 14, 7, WOD[2]); R(1, -10, 14, 7, WOD[2]); R(-3, -7, 2, 2, GLD[5]); R(2, -7, 2, 2, GLD[5]);
    R(-20, -40, 40, 27, STE[1]); R(-19, -39, 38, 25, TEA[1]); R(-19, -39, 38, 3, STE[4]); R(-19, -39, 38, 1, STE[6]); R(-17, -36, 34, 1, '#A8F4F0');
    R(-18, -18, 36, 4, BUT[3]); R(-18, -18, 36, 1, BUT[5]); R(-14, -19, 5, 1, BUT[4]); R(5, -19, 8, 1, BUT[4]);
    R(7, -27, 8, 9, STE[3]); R(7, -29, 2, 2, STE[4]); R(10, -29, 2, 2, STE[4]); R(13, -29, 2, 2, STE[4]); R(7, -27, 1, 9, STE[5]); R(10, -22, 2, 4, STE[0]); R(-15, -26, 1, 8, TEA[4]); R(-13, -23, 1, 5, TEA[3]);
    R(-17, -34, 2, 12, TEA[3]); R(-14, -34, 1, 7, TEA[3]); R(-20, -14, 40, 1, STE[4]);
  }, function (g, sx, sy, S, now) {
    var P = live(g, sx, sy, S), t = still() ? 0 : Math.floor(now / 380), a = t % 24, x = a < 12 ? a : 24 - a;
    koi(P, -10 + x, -31 + (t % 6 < 3 ? 0 : 1), a < 12 ? 1 : -1, WIN); koi(P, 1 - (x >> 1), -24, a < 12 ? -1 : 1, BUT);
  });
  /* B: the better room */
  NPCART.prize4 = foot(42, 54, { r: 42, col: '#FFDC98', glow: 0.2 }, function (R) {
    under(R, 13); easel(R, 16); R(-18, -50, 36, 38, PLM[0]); bev(R, -17, -49, 34, 36, GLD, 3); R(-15, -47, 30, 32, GLD[1]); R(-14, -46, 28, 30, WIN[3]);
    for (var x = -14; x < 14; x += 6) R(x, -46, 2, 20, WIN[4]); R(-14, -26, 28, 10, WOD[4]); R(-14, -26, 28, 1, WOD[6]); R(-14, -22, 28, 1, WOD[3]); R(-14, -19, 28, 1, WOD[3]);
    R(0, -46, 1, 4, GLD[4]); R(-7, -42, 15, 2, GLD[5]); R(-5, -40, 11, 2, GLD[3]); [-7, -3, 2, 6].forEach(function (p) { R(p, -45, 2, 3, LAMP[0]); }); R(-2, -38, 5, 2, LAMP[1]);
    R(-11, -28, 9, 6, TEA[4]); R(-11, -28, 9, 1, TEA[6]); R(-12, -26, 2, 5, TEA[3]); R(-2, -26, 2, 5, TEA[3]); R(6, -34, 6, 8, COB[4]); R(8, -34, 1, 8, CRM[5]); R(5, -22, 6, 3, CRM[4]);
  });
  /* A-: three keys, one opinion */
  NPCART.prize5 = foot(50, 56, { r: 40, col: '#FFD08C', glow: 0.18 }, function (R) {
    under(R, 21); R(-22, -43, 44, 43, WOD[0]); bev(R, -21, -42, 42, 40, WOD, 3); R(-23, -45, 46, 4, WOD[2]); R(-23, -45, 46, 1, WOD[6]);
    R(-18, -38, 16, 12, WOD[1]); R(2, -38, 16, 12, WOD[1]); R(-17, -37, 14, 10, WIN[3]); R(3, -37, 14, 10, WIN[3]); R(-17, -37, 14, 1, WIN[1]); R(3, -37, 14, 1, WIN[1]); star7(R, -13, -36, GLD, 3); star7(R, 7, -36, GLD, 3);
    R(-23, -24, 46, 9, WOD[0]); R(-22, -23, 44, 3, WOD[4]); R(-22, -23, 44, 1, WOD[6]); R(-22, -20, 44, 5, PLM[0]); [-8, -2, 4].forEach(function (x) { R(x, -20, 5, 5, CRM[5]); R(x, -20, 5, 1, CRM[6]); R(x, -16, 5, 1, CRM[3]); });
    R(-22, -15, 4, 14, WOD[4]); R(18, -15, 4, 14, WOD[2]); R(-3, -3, 2, 3, GLD[4]); R(2, -3, 2, 3, GLD[4]);
    R(-17, -48, 3, 3, GLD[3]); R(-17, -52, 3, 4, CRM[5]); R(-6, -30, 12, 6, CRM[5]); R(-4, -28, 8, 1, CRM[1]); R(-4, -26, 5, 1, CRM[1]);
  });
  /* A: THE BOOK, forty times */
  NPCART.prize6 = foot(42, 56, { r: 40, col: '#C8A8FF', glow: 0.18 }, function (R) {
    under(R, 18); R(-19, -52, 38, 52, WOD[0]); bev(R, -18, -51, 36, 49, WOD, 3); R(-20, -53, 40, 4, WOD[3]); R(-20, -53, 40, 1, WOD[6]);
    for (var s = 0; s < 4; s++) {
      var y = -47 + s * 11; R(-16, y, 32, 10, WOD[0]);
      for (var i = 0; i < 8; i++) { if (s === 1 && i === 5) continue; R(-16 + i * 4, y + 1, 4, 9, VIO[1]); R(-16 + i * 4, y + 1, 3, 9, MAG[2]); R(-16 + i * 4, y + 1, 1, 9, MAG[4]); R(-16 + i * 4, y + 3, 3, 1, GLD[5]); R(-16 + i * 4, y + 7, 3, 1, GLD[3]); }
      R(-17, y + 10, 34, 1, WOD[5]);
    }
  });
  /* S: a very small door */
  NPCART.prize7 = foot(42, 50, { r: 40, col: '#FFC890', glow: 0.18 }, function (R) {
    under(R, 17); R(-18, -45, 36, 45, VIO[0]);
    area(R, -17, -44, 34, 43, function (a) { return a % 8 < 1 ? VIO[0] : a % 8 < 3 ? VIO[3] : a % 8 > 6 ? VIO[1] : VIO[2]; });
    R(-19, -47, 38, 4, CRM[3]); R(-19, -47, 38, 1, CRM[6]); R(-19, -44, 38, 1, CRM[1]); R(-17, -7, 34, 6, CRM[3]); R(-17, -7, 34, 1, CRM[5]);
    R(-7, -20, 14, 20, WOD[0]); R(-6, -19, 12, 18, WOD[5]); R(-4, -17, 8, 16, WIN[4]); R(-4, -17, 1, 16, WIN[6]); R(-2, -15, 4, 5, WIN[2]); R(-2, -8, 4, 5, WIN[2]); R(2, -10, 1, 2, GLD[5]); R(2, -7, 1, 2, LAMP[0]);
    bev(R, -12, -39, 11, 9, GLD, 3); R(-10, -37, 7, 5, PLM[1]); R(-8, -36, 3, 4, WOD[5]); bev(R, 4, -35, 8, 7, GLD, 3); R(6, -33, 4, 3, CRM[5]); R(-8, -1, 16, 2, MAG[3]);
  });
  /* T: nothing at all, very well presented */
  NPCART.prize8 = foot(42, 56, { r: 56, col: '#C8DCFF', glow: 0.26 }, function (R) {
    under(R, 16); turn(R, 0, -4, [[1, 15, 1], [3, 15], [1, 15, -2]], GLD, 3); turn(R, 0, -17, [[2, 12, 1], [11, 11]], COB, 3); R(-6, -13, 12, 6, GLD[4]); R(-5, -12, 10, 4, GLD[1]); R(-3, -11, 6, 1, GLD[5]);
    turn(R, 0, -20, [[1, 14, 2], [2, 14]], GLD, 3); R(-8, -23, 16, 3, MAG[3]); R(-8, -23, 16, 1, MAG[5]); R(-5, -22, 8, 1, MAG[1]);
    /* the glass: only its edges */
    R(-13, -48, 1, 28, COB[5]); R(12, -48, 1, 28, COB[4]); R(-13, -49, 26, 1, COB[6]); R(-13, -46, 26, 1, COB[4]); R(-10, -44, 1, 14, COB[6]); R(-8, -44, 1, 8, COB[5]); R(9, -36, 1, 12, COB[5]); R(-2, -52, 4, 3, GLD[4]); R(-2, -52, 2, 1, GLD[6]);
  });
  NPCART.pot = {
    w: 38, h: 38, ax: 19, ay: 33,
    light: function () {
      var ready = !!(NEU.mushrooms && NEU.mushrooms() >= 5);
      return { r: ready ? 96 : 74, col: ready ? '#FF9AE2' : '#D866B8', glow: ready ? 0.34 : 0.24 };
    },
    paint: function (R) {
      /* Carved ring of warm hearth stones cradling glowing embers beneath */
      blob(R, 19, 32, 16, 5, '#1A0818');
      R(9, 31, 20, 3, '#C84422'); R(12, 31, 14, 2, '#F8A644'); R(15, 31, 8, 1, '#FFE688');
      var hStones = [[4, 31], [8, 33], [14, 34], [21, 34], [27, 33], [31, 31]];
      for (var hi = 0; hi < hStones.length; hi++) {
        R(hStones[hi][0], hStones[hi][1], 4, 3, SN[1]); R(hStones[hi][0], hStones[hi][1], 3, 1, SN[3]);
      }
      /* Enormous richly shaded round cast-iron cauldron belly */
      blob(R, 19, 22, 15, 11, '#0E0C16');
      blob(R, 18, 21, 13, 9, '#1F1B2C');
      R(7, 15, 4, 12, '#3A3450'); R(8, 15, 2, 10, '#50486A'); /* top-left iron sheen */
      R(6, 19, 26, 2, '#14111E'); /* forged iron belly band */
      R(9, 19, 2, 2, '#625A7C'); R(18, 19, 2, 2, '#544C6C'); R(27, 19, 2, 2, '#3C3650'); /* rivets */
      /* Chunky forged iron side-rings */
      R(1, 15, 4, 6, '#2A2538'); R(2, 16, 2, 4, '#0C0814'); R(2, 15, 2, 1, '#585070');
      R(33, 15, 4, 6, '#181522'); R(34, 16, 2, 4, '#0C0814');
      /* Wide heavy iron rim + simmering iridescent broth */
      R(5, 10, 28, 6, '#2E2840'); R(6, 9, 26, 5, '#4A4262'); R(7, 9, 24, 1, '#70688E');
      R(7, 10, 24, 4, '#9C2886'); R(9, 10, 20, 3, '#EE5EC8');
      R(12, 11, 12, 2, '#FFAEEB'); R(16, 11, 5, 1, '#9CF8F0');
    },
    anim: function (g, fx, fy, S, now) {
      if (still()) return;
      var st = (now / 420) | 0;
      var mc = NEU.mushrooms ? Math.min(5, NEU.mushrooms()) : 0;
      /* Flickering warm embers inside hearth stone ring */
      g.fillStyle = (st & 1) ? '#FFE688' : '#E86830';
      g.fillRect(fx - 6 * S, fy - 2 * S, 12 * S, S);
      /* Swirling luminous broth ripples across the wide cauldron rim */
      g.fillStyle = '#FFE4F8';
      var b1x = -9 + ((st * 5) % 17);
      g.fillRect(fx + b1x * S, fy - 23 * S, 3 * S, S);
      g.fillStyle = '#9CF8F0';
      var b2x = -8 + (((st + 3) * 7) % 15);
      g.fillRect(fx + b2x * S, fy - 22 * S, 2 * S, S);
      /* Up to 5 tiny bobbing colored mushroom silhouettes floating inside the simmering soup! */
      for (var mi = 0; mi < mc; mi++) {
        var mx = -8 + mi * 4 + (((st + mi) & 1) ? 1 : 0);
        var my = 22 + (((st + mi * 2) & 1) ? 1 : 0);
        g.fillStyle = POT_MUSH_COLS[mi];
        g.fillRect(fx + mx * S, fy - (my + 1) * S, 3 * S, 2 * S);
        g.fillStyle = '#EFE6F8';
        g.fillRect(fx + (mx + 1) * S, fy - my * S, S, S);
      }
      /* Pot rim bubble pop at now / 700 right on the broth surface (item #52!) */
      var rimB = ((now / 700) | 0) % 3;
      if (rimB === 0) {
        g.fillStyle = '#FFFFFF';
        g.fillRect(fx + (-5 + (st % 3) * 4) * S, fy - 24 * S, 2 * S, 2 * S);
      } else if (rimB === 1) {
        g.fillStyle = '#9CF8F0';
        g.fillRect(fx + (-6 + (st % 3) * 4) * S, fy - 24 * S, 4 * S, S);
      }
      /* Held-step curling iridescent steam ribbons rising above rim (zero Math.sin!) */
      var stStep = (now / 420) | 0;
      for (var i = 0; i < 4; i++) {
        var phS = (stStep + i * 2) & 7;
        var sy = 24 + phS * 2;
        var sx = -7 + i * 5 + POT_STEAM_DX[(phS + i) & 7];
        g.globalAlpha = 0.56 * (1 - phS / 8);
        g.fillStyle = POT_STEAM_COLS[i];
        g.fillRect(fx + sx * S, fy - sy * S, (phS > 4 ? 3 : 2) * S, 2 * S);
      }
      g.globalAlpha = 1;
    }
  };

  /* ── sprite caching helpers ─────────────────────────────────────── */
  function propSprite(e) {
    var p = PROP[e.v];
    if (!p) return null;
    var key = 'pz:p:' + e.v + (e.k ? ':' + e.k : '') + (e.secret ? ':s' : '');
    return sprite(key, p.w, p.h, p.ax, p.ay, function (R, g) { p.paint(R, e, g); });
  }
  function npcSprite(e) {
    var v = (e.look === 'vending' || /^vend_/.test(e.v)) ? 'vending' : e.v;
    var art = NPCART[v];
    if (!art) return null;
    var suffix = v === 'vending' ? (':' + (e.v || 'base') + (punches() >= 6 ? ':off' : ':on')) : '';
    return sprite('pz:n:' + v + suffix, art.w, art.h, art.ax, art.ay, function (R) { art.paint(R, e); });
  }
  function vendSlot(e) {
    if (e.v === 'vend_a') return 0;
    if (e.v === 'vend_b') return 1;
    if (e.v === 'vend_c') return 2;
    return -1;
  }

  /* ══ REGISTER ENGINE KINDS ═══════════════════════════════════════ */
  KK.kind('prizefloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var fn = PAINT[e.v];
      if (!fn) return;
      var o = drawPaint(g, e, d, roomPaint(room, fn));
      if (ANIM[e.v] && !still()) ANIM[e.v](g, room, d, o);
    },
    drawPixi: function (root, e, d) {
      KK.all.prizefloor.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    },
    width: function () { return 0; }
  });

  KK.kind('prizeprop', {
    interactive: function (e) {
      return typeof e.run === 'function' || !!e.lines;
    },
    fire: function (e, sys) {
      if (e.secret && e.flag && NEU.save) {
        if (!NEU.save.flagged(e.flag)) {
          NEU.save.flag(e.flag, 1);
          if (NEU.juice && NEU.juice.hit) NEU.juice.hit('small');
          if (NEU.save.flagged('secret_h1') && NEU.save.flagged('secret_h2') && NEU.save.flagged('secret_h3')) {
            NEU.save.flag('hall_secrets_all', 1);
          }
        }
      }
      if (typeof e.run === 'function') { e.run(sys.api); return; }
      var N = KK.all && KK.all.npc;
      if (e.lines && N && N.fire && sys && typeof sys.room === 'function') N.fire(e, sys);
      else if (e.lines && sys && sys.say) sys.say(e.lines, 'narr');
    },
    draw: function (g, e, d) {
      var p = PROP[e.v];
      if (!p) {
        g.fillStyle = '#FF00FF';
        g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S);
        return;
      }
      var dyOff = e.dy || 0;
      if (e.v === 'spoon') {
        var spStep = still() ? 0 : ((((d.now / 620) | 0) + (e.k ? 2 : 0)) % 4);
        var bob = spStep === 1 ? 2 : (spStep & 1) ? 1 : 0;
        /* Soft translucent lavender psychic-levitation aura underneath floating ladle */
        g.globalAlpha = 0.34; g.fillStyle = '#B878F8';
        g.fillRect(d.sx - 5 * d.S, d.sy - 3 * d.S, 10 * d.S, 3 * d.S);
        g.globalAlpha = 0.5; g.fillStyle = '#E8C4FF';
        g.fillRect(d.sx - 3 * d.S, d.sy - 2 * d.S, 6 * d.S, d.S);
        g.globalAlpha = 1;
        dyOff -= bob;
      }
      blit(g, propSprite(e), d, e.dx || 0, dyOff);
      if (p.anim) p.anim(g, d.sx, d.sy, d.S, d.now, e);
    },
    drawPixi: function (root, e, d) {
      KK.all.prizeprop.draw(Lk().pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    width: function () { return 0; },
    light: function (e) {
      var p = PROP[e.v];
      if (!p || !p.light) return null;
      return typeof p.light === 'function' ? p.light(e) : { r: p.light.r, col: p.light.col, glow: p.light.glow };
    }
  });

  KK.kind('prizenpc', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (typeof e.run === 'function') { e.run(sys.api); return; }
      var N = KK.all && KK.all.npc;
      if (e.lines && N && N.fire && sys && typeof sys.room === 'function') N.fire(e, sys);
      else if (e.lines && sys && sys.say) sys.say(e.lines, 'narr');
    },
    draw: function (g, e, d) {
      var isVend = e.look === 'vending' || /^vend_/.test(e.v);
      var art = NPCART[isVend ? 'vending' : e.v];
      if (!art) {
        g.fillStyle = '#FF00FF';
        g.fillRect(d.sx - 6 * d.S, d.sy - 12 * d.S, 12 * d.S, 12 * d.S);
        return;
      }
      var kick = 0, slot = isVend ? vendSlot(e) : -1;
      if (isVend && slot >= 0 && VP.slot === slot && !still()) {
        var age = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - VP.at;
        if (age >= 0 && age < 140) kick = (age < 70) ? -2 : 1;
      }
      blit(g, npcSprite(e), d, (e.dx || 0) + kick, e.dy || 0);
      if (isVend && slot >= 0) {
        /* 1 px bag slide per punch inside glass + drop animation */
        var slide = VP.slot === slot ? Math.min(5, VP.n) : 0;
        if (slide > 0 && punches() < 6) {
          q(g, d, -9 + kick, -34 + slide, 4, 4, '#D8A24A');
          q(g, d, -8 + kick, -33 + slide, 2, 1, '#FFF0B0');
        }
        if (VD.n === slot) {
          var dage = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - VD.at;
          var dropY = Math.min(18, (dage / 25) | 0);
          q(g, d, -6, -26 + dropY, 5, 5, '#E4B452');
          q(g, d, -5, -25 + dropY, 3, 2, '#FFF2C0');
        }
      }
      if (art.anim) art.anim(g, d.sx + kick * d.S, d.sy, d.S, d.now, e);
    },
    drawPixi: function (root, e, d) {
      KK.all.prizenpc.draw(Lk().pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    width: function () { return 0; },
    light: function (e) {
      var isVend = e.look === 'vending' || /^vend_/.test(e.v);
      var art = NPCART[isVend ? 'vending' : e.v];
      if (!art || !art.light) return null;
      return typeof art.light === 'function' ? art.light(e) : { r: art.light.r, col: art.light.col, glow: art.light.glow };
    }
  });

  KK.kind('prizefx', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var fn = PAINT[e.v];
      if (!fn) return;
      var bright = NEU.settings && NEU.settings.brighterDark;
      var base = e.v === 'g_hall' ? 0.38 : e.v === 'h1' ? 0.44 : e.v === 'h2' ? 0.34 : 0.32;
      var sa = bright ? base * 0.5 : base;
      if (A && A.drawShade && A.shadeFor) A.drawShade(g, e, d, A.shadeFor(room, sa, function () { return roomPaint(room, fn).lamps || []; }));
    },
    drawPixi: function (root, e, d) {
      KK.all.prizefx.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    },
    width: function () { return 0; }
  });

  /* ══ QUEST ITEM ICONS (16x16 for inventory.ts) ═══════════════════ */
  var QICON: any = {
    axe: function (R) {
      R(7, 4, 2, 11, '#5A3A24'); R(7, 4, 1, 10, '#8A5E3B');
      R(4, 2, 5, 5, '#6C788C'); R(3, 3, 2, 4, '#A4B4CC'); R(3, 3, 1, 3, '#DCE8F8');
    },
    photo: function (R) {
      R(2, 2, 12, 12, '#D8CFC0'); R(3, 3, 10, 8, '#3B4252');
      R(5, 6, 2, 4, '#9AA4B8'); R(9, 5, 2, 5, '#C4B6A4'); R(3, 9, 10, 2, '#242A36');
    },
    boss_key: function (R) {
      R(3, 2, 6, 5, '#D8D0C0'); R(4, 3, 4, 3, '#18141E');
      R(8, 6, 2, 7, '#E8E2D4'); R(10, 9, 3, 1, '#D8D0C0'); R(10, 11, 2, 1, '#D8D0C0');
    },
    dad_card: function (R) {
      R(2, 4, 12, 8, '#C8B89A'); R(3, 5, 10, 6, '#EAE2D0');
      R(4, 7, 6, 1, '#4A3C38'); R(4, 9, 4, 1, '#8A7868');
    },
    ketchup: function (R) {
      R(6, 2, 4, 2, '#D83840'); R(7, 1, 2, 1, '#F26A6A');
      R(5, 4, 6, 10, '#A8222C'); R(6, 4, 2, 9, '#DC3C46');
      R(6, 7, 4, 4, '#F0E8D4'); R(7, 8, 2, 2, '#C82C34');
    },
    pkg_misleading: function (R) {
      R(3, 4, 10, 9, '#7A5434'); R(4, 5, 8, 7, '#9E7048');
      R(7, 4, 2, 9, '#D84050'); R(3, 8, 10, 2, '#D84050'); R(6, 2, 4, 2, '#F26878');
    },
    fish: function (R) {
      R(4, 6, 8, 4, '#5A84A8'); R(5, 5, 6, 2, '#86B4D8'); R(2, 5, 2, 6, '#446888');
      R(10, 7, 1, 1, '#10141C');
    },
    ashes: function (R) {
      R(3, 10, 10, 3, '#4A4854'); R(5, 8, 6, 3, '#6E6C7A'); R(6, 7, 4, 2, '#9A98A8');
      R(8, 9, 1, 1, '#E87842');
    },
    a3_lucky_coin: function (R) {
      R(4, 3, 8, 10, '#8A5C1C'); R(5, 4, 6, 8, '#E4B84A'); R(6, 5, 2, 6, '#FFF0A0');
    },
    flying_chair: function (R) {
      R(5, 3, 2, 9, '#7A4E32'); R(5, 8, 6, 2, '#9A6842'); R(9, 10, 2, 3, '#623C24');
      R(2, 5, 3, 2, '#DCE8F8'); R(11, 5, 3, 2, '#DCE8F8');
    }
  };
  NEU.questIcon = function (canvas, item) {
    if (!canvas || !item || !QICON[item.id]) return false;
    canvas.width = 16; canvas.height = 16;
    var g = canvas.getContext('2d');
    if (!g) return false;
    g.clearRect(0, 0, 16, 16);
    QICON[item.id](pen(g));
    return true;
  };

  NEU.lookPrize = { NPCART: NPCART, PROP: PROP, PAINT: PAINT, ANIM: ANIM, pen: pen };
})();
