/* look-prize.js — Tenna's prize backstage (g_hall), and the entity kinds of
   the three storm rooms behind it (look-mountain.ts paints those).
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
                 vendDrop), and the h3 soup pot.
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

  /* ══ PROPS (PROP) ════════════════════════════════════════════════ */
  var STORM = NEU.stormLook;                                /* look-mountain.ts: what stands in h1_storm, h2_machine and h3_trip */
  var PROP: any = STORM ? Object.assign({}, STORM.PROP) : {};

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

  /* ══ PRIZE NPCS & VENDING MACHINES (NPCART) ══════════════════════ */
  var NPCART: any = STORM ? { pot: STORM.pot } : {};

  /* ── h2 vending machine (32x50) ─ */
  NPCART.vending = {
    w: 32, h: 50, ax: 16, ay: 48,
    paint: function (R, e?) {
      var off = punches() >= 6;
      var vid = (e && e.v) || '';
      /* base shadow + ash-violet enamel cabinet body */
      R(2, 47, 28, 3, '#090C0C');
      R(2, 2, 28, 45, '#2A2438');
      R(2, 2, 28, 2, '#4A4260');               /* top lip */
      R(27, 4, 3, 43, '#1E1928'); R(2, 45, 28, 2, '#1E1928');   /* the side turned from the light */
      R(4, 4, 17, 1, '#7A7088'); R(4, 26, 17, 1, '#453C56'); R(4, 4, 1, 23, '#5E5470'); R(20, 4, 1, 23, '#453C56'); R(2, 30, 3, 2, '#8A1020');   /* tarnished bezel */
      /* lighter left stile & frame */
      R(2, 4, 3, 42, '#17131F');
      R(2, 4, 1, 42, '#3A3248');
      /* top sodium light tube housing */
      R(5, 0, 22, 3, '#17131F');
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
      /* right control panel + keypad + coin slot */
      R(21, 7, 7, 10, '#17131F');
      R(22, 8, 5, 3, off ? '#1A140C' : '#58826E');
      R(22, 12, 2, 1, '#6C7C68'); R(25, 12, 2, 1, '#6C7C68');
      R(22, 14, 2, 1, '#6C7C68'); R(25, 14, 2, 1, '#B85242');
      R(22, 23, 5, 4, '#17131F'); R(24, 24, 1, 2, '#0D120D');
      /* dispenser flap chute */
      R(5, 33, 16, 9, '#100C16'); R(6, 34, 14, 7, '#0D120E'); R(6, 34, 14, 2, '#332C42');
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
      R(22, 28, 5, 1, '#1A1524'); R(22, 30, 5, 1, '#1A1524'); R(22, 32, 5, 1, '#1A1524');
      R(23, 35, 3, 4, '#100C16'); R(24, 36, 1, 2, '#0D120E');
      /* Unmistakable per-machine storytelling wear & cabinet accents (strictly avoiding all 9 fixes140 contract pixels! item #46) */
      if (vid === 'vend_a') {
        /* Red side stripe x=27..28, y=30..44 + 2 sticker blocks x=4..6, y=36..40 + header plate & kick scuffs */
        R(27, 30, 2, 15, '#B82C34'); R(27, 30, 1, 15, '#E24A52');
        R(4, 36, 3, 2, '#FFE068'); R(4, 39, 3, 2, '#5CC8E0');
        R(6, 27, 14, 5, '#5E181E'); R(7, 28, 6, 3, '#C8303C'); R(13, 28, 6, 3, '#E8B23A');
        R(8, 29, 4, 1, '#FFF4C8'); R(14, 29, 4, 1, '#5E181E');
        R(6, 42, 4, 2, '#1A2218'); R(12, 43, 6, 2, '#182016'); R(15, 42, 3, 1, '#1A1524');
      } else if (vid === 'vend_b') {
        /* Cyan marquee y=3..4, x=13..28 + 3px dent shade at (24,38) + taped marquee & knuckle dent */
        R(13, 3, 16, 2, '#349AA8'); R(14, 3, 14, 1, '#7CEAF4');
        R(24, 38, 3, 2, '#1E261E'); R(25, 38, 2, 1, '#586652');
        R(6, 27, 14, 5, '#121518'); R(7, 28, 12, 3, '#22282E'); R(6, 29, 14, 1, '#101216');
        R(23, 21, 4, 2, '#222A20'); R(24, 21, 2, 1, '#546450');
        R(22, 41, 4, 1, '#586654'); R(24, 42, 3, 1, '#1A1524');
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
      if (e.v !== 'g_hall') { if (STORM) STORM.floor(g, e, d, room); return; }
      var fn = PAINT[e.v];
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
      var sa = bright ? 0.19 : 0.38;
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
