/* look-steel.js — Thanatos' yard (wing-steel.js): rails, pipes, a foundry. Near-black steel, bone edges, violet power,
   molten light only where something is hot. World pixels (1 art px = the engine's own), held steps, no gradients. The floor
   and walls are baked once; lamps, furnaces, gears and press heads are small rects over it. Also the yard's machines' coats. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, G = NEU.gauntlet;
  if (!KK || !KK.kind || !G) return;
  var T = 16;
  var VOID = '#05060B', D1 = '#090A12', D2 = '#0E0F18', D3 = '#141522', S0 = '#1B2028', S1 = '#2A323E', S2 = '#414D5E', S3 = '#5F7188', BONE = '#EDE7DE';
  var V0 = '#2C2358', V1 = '#5B46A8', V2 = '#9A7CFF', O0 = '#42200F', O1 = '#A84E18', O2 = '#F28A2E', O3 = '#FFC27A', R1 = '#8E1F22';

  function hash(x, y, s) { var n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
  function lit() { return !!(NEU.save && NEU.save.flagged('x_core_steel')); }
  function still() { return !!NEU.motion?.reduced?.(); }
  function disc(R, cx, cy, r, c) { for (var y = -r; y <= r; y++) { var w = Math.floor(Math.sqrt(r * r - y * y)); R(cx - w, cy + y, w * 2 + 1, 1, c); } }
  function hoop(R, cx, cy, r, c) { for (var i = 0, n = Math.ceil(r * 7); i < n; i++) R(Math.round(cx + Math.cos(i / n * 6.2832) * r), Math.round(cy + Math.sin(i / n * 6.2832) * r), 1, 1, c); }
  function cog(R, cx, cy, r, turn, c, hub) {
    disc(R, cx, cy, r, c);
    for (var i = 0; i < 8; i++) { var a = i / 8 * 6.2832 + turn; R(Math.round(cx + Math.cos(a) * (r + 2)) - 3, Math.round(cy + Math.sin(a) * (r + 2)) - 3, 6, 6, c); }
    disc(R, cx, cy, r >> 1, VOID); disc(R, cx, cy, r >> 2, hub);
  }

  /* ── the baked yard ───────────────────────────────────────────── */
  var baked: HTMLCanvasElement | null = null;
  function bake(room, Y) {
    if (baked) return baked;
    var W = room.w, H = room.h, cv = document.createElement('canvas'); cv.width = W * T; cv.height = H * T;
    var g = cv.getContext('2d')!;
    function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); }
    function c(x, y) { return (room.grid[y] || '')[x] || '#'; }
    function wall(x, y) { var k = c(x, y); return k === '#' || k === ','; }
    function calm(x, y) { return Y.calm.some(function (r) { return x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; }); }
    var x, y, i, j, k2, X, Z;
    R(0, 0, W * T, H * T, VOID);
    /* the dark beyond: coils of something enormous, and idle wheels */
    for (i = 0; i < 70; i++) {
      var bx = hash(i, 1, 3) * W * T, by = hash(i, 2, 3) * H * T;
      if (i % 3) for (j = 0; j < 14; j++) { var a = j * 0.34 + i; disc(R, bx + Math.cos(a) * (40 + j * 3), by + Math.sin(a) * (30 + j * 2), 9, '#0B0C15'); R(bx + Math.cos(a) * (40 + j * 3) - 3, by + Math.sin(a) * (30 + j * 2) - 7, 6, 1, '#15172A'); }
      else cog(R, bx, by, 14 + (i % 5) * 4, i, '#0C0D16', '#10111C');
    }
    /* floor: big quiet plates; the calm rooms are tiled finer and a shade warmer */
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (wall(x, y)) continue;
      X = x * T; Z = y * T;
      if (calm(x, y)) { R(X, Z, T, T, '#17151F'); R(X, Z, T, 1, '#0C0B12'); R(X, Z, 1, T, '#0C0B12'); R(X + 1, Z + 1, T - 2, 1, '#211E2C'); if (hash(x, y, 4) < 0.1) R(X + 5, Z + 6, 5, 3, '#100F17'); }
      else { R(X, Z, T, T, D3); if (x % 4 === 0) { R(X, Z, 1, T, D1); R(X + 1, Z, 1, T, '#181A29'); } if (y % 4 === 0) { R(X, Z, T, 1, D1); R(X, Z + 1, T, 1, '#181A29'); } if (x % 4 === 0 && y % 4 === 0) R(X + 3, Z + 3, 2, 2, S0); if (hash(x, y, 8) < 0.06) R(X + 3 + (x % 5), Z + 8, 6, 1, D1); }
    }
    /* rails: sleepers, two bright lines, a buffer at each end */
    function track(x0, y0, x1, y1) {
      var hor = y0 === y1, len = hor ? x1 - x0 : y1 - y0, k;
      for (k = 0; k < len; k += 10) hor ? R(x0 + k, y0 - 9, 4, 18, S0) : R(x0 - 9, y0 + k, 18, 4, S0);
      [-6, 5].forEach(function (o) { if (hor) { R(x0, y0 + o, len, 2, S2); R(x0, y0 + o, len, 1, S3); } else { R(x0 + o, y0, 2, len, S2); R(x0 + o, y0, 1, len, S3); } });
      R(x0 - 8, y0 - 8, 16, 4, R1); R(x1 - 8, y1 + (hor ? -8 : 2), 16, 4, R1);
    }
    Y.rails.x.forEach(function (tx) { track((tx + 0.5) * T, 6 * T + 4, (tx + 0.5) * T, 22 * T - 4); });
    Y.rails.ys.forEach(function (ty) { track(14 * T + 4, (ty + 0.5) * T, 50 * T - 4, (ty + 0.5) * T); });
    /* the press line: a belt, a seam between plates, chevrons pointing on */
    for (x = Y.press.x0; x <= Y.press.x1; x++) {
      X = x * T; R(X, 10 * T, 2, 8 * T, D1); R(X + 8, 10 * T, 1, 8 * T, '#191B2A');
      if ((x - Y.press.x0) % Y.press.cell === 0) { R(X, 10 * T, 3, 8 * T, S1); R(X, 10 * T, 1, 8 * T, S2); for (k2 = 0; k2 < 7; k2++) { R(X + 18 + k2, 13 * T + 8 + k2, 3, 1, V0); R(X + 18 + k2, 13 * T + 22 - k2, 3, 1, V0); } }
    }
    for (x = Y.press.x0 * T; x < (Y.press.x1 + 1) * T; x += 14) { R(x, 10 * T, 7, 4, O0); R(x + 7, 18 * T - 4, 7, 4, O0); }
    /* the foundry: a grate for every vent, pipes of melt between them */
    Y.vents.y.forEach(function (ty) { R(111 * T, ty * T + 6, 37 * T, 5, VOID); R(111 * T, ty * T + 7, 37 * T, 2, O0); });
    Y.vents.x.forEach(function (tx) {
      Y.vents.y.forEach(function (ty) {
        var cx = (tx + 0.5) * T, cy = (ty + 0.5) * T;
        disc(R, cx, cy, 24, VOID); disc(R, cx, cy, 22, S1); disc(R, cx, cy, 18, D1); hoop(R, cx, cy, 23, S2);
        for (var k = -14; k <= 14; k += 7) { R(cx - 16, cy + k - 1, 33, 3, S0); R(cx - 16, cy + k - 1, 33, 1, S2); }
        for (k = 0; k < 4; k++) R(cx + (k < 2 ? -20 : 18), cy + (k % 2 ? -18 : 16), 3, 3, BONE);
      });
    });
    /* the rotor's floor: tracks round the hub */
    var rx = Y.rotor.x * T, ry = Y.rotor.y * T;
    [56, 100, 150, 196].forEach(function (r, n) { hoop(R, rx, ry, r, n % 2 ? S1 : V0); hoop(R, rx, ry, r + 3, D1); });
    for (i = 0; i < 24; i++) for (j = 44; j < 200; j += 9) R(rx + Math.cos(i / 24 * 6.2832) * j, ry + Math.sin(i / 24 * 6.2832) * j, 1, 1, S1);
    /* the ring hall: rings cut round each emitter */
    Y.pylons.forEach(function (p) {
      var px = (p[0] + 0.5) * T, py = (p[1] + 0.5) * T;
      [30, 62, 110].forEach(function (r) { hoop(R, px, py, r, V0); hoop(R, px, py, r + 2, D1); });
    });
    /* the warden's circus: one heavy ring, scarred */
    var wx = 16 * T, wy = 44 * T;
    [96, 180].forEach(function (r) { for (var k = -3; k < 4; k++) hoop(R, wx, wy, r + k, Math.abs(k) === 3 ? S2 : S0); });
    for (i = 0; i < 90; i++) { var sx = wx + (hash(i, 4, 1) - 0.5) * 360, sy = wy + (hash(i, 5, 1) - 0.5) * 360; R(sx, sy, 2 + hash(i, 6, 1) * 12, 1, hash(i, 7, 1) < 0.3 ? R1 : D1); }
    /* walls: steel faces over every floor, pipes along them, dark caps elsewhere with a rim */
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (!wall(x, y)) continue;
      X = x * T; Z = y * T;
      if (!wall(x, y + 1) || !wall(x, y + 2)) {
        var low = !wall(x, y + 1);
        R(X, Z, T, T, S0); R(X, Z, 1, T, VOID); R(X + 1, Z, 1, T, S1);
        if (low) { R(X, Z + 13, T, 3, VOID); R(X, Z + 2, T, 4, S1); R(X, Z + 2, T, 1, S3); if (x % 5 === 0) R(X + 6, Z + 1, 3, 6, S2); R(X + 4, Z + 9, 2, 2, S2); R(X + 11, Z + 9, 2, 2, S2); }
        else { R(X, Z, T, 2, BONE); R(X, Z + 2, T, 2, S2); R(X, Z + 8, T, 3, x % 7 < 3 ? V0 : S1); R(X, Z + 8, T, 1, x % 7 < 3 ? V1 : S2); }
      } else {
        var rim = !wall(x, y - 1) || !wall(x - 1, y) || !wall(x + 1, y) || !wall(x - 1, y - 1) || !wall(x + 1, y - 1) || !wall(x - 1, y + 2) || !wall(x + 1, y + 2);
        if (rim) { R(X, Z, T, T, D2); R(X + 2, Z + 2, 12, 12, D1); }
      }
      if (!wall(x, y - 1)) { R(X, Z, T, 3, S2); R(X, Z, T, 1, BONE); }
      if (!wall(x - 1, y)) { R(X, Z, 3, T, S1); R(X, Z, 1, T, S3); }
      if (!wall(x + 1, y)) { R(X + 13, Z, 3, T, S1); R(X + 15, Z, 1, T, S3); }
    }
    /* the hollow wall: one crack and a chalk tick, for whoever looks */
    R(141 * T + 3, 33 * T + 3, 1, 5, S3); R(141 * T + 4, 33 * T + 8, 1, 4, S3); R(141 * T + 3, 33 * T + 12, 1, 3, S3); R(140 * T + 8, 33 * T + 9, 3, 1, BONE);
    /* crucibles in the foundry, anvil blocks in the ring hall */
    [[118, 9], [139, 9], [118, 21], [139, 21]].forEach(function (p) { var cx = p[0] * T + 16, cy = p[1] * T + 16; disc(R, cx, cy, 16, VOID); disc(R, cx, cy - 1, 15, S1); disc(R, cx, cy - 3, 11, O0); disc(R, cx, cy - 3, 8, O1); disc(R, cx - 2, cy - 4, 3, O2); hoop(R, cx, cy - 1, 15, S3); });
    [[47, 37], [47, 50], [60, 43], [73, 37], [73, 50]].forEach(function (p) { var px = p[0] * T, py = p[1] * T; R(px, py, 32, 32, S0); R(px + 2, py + 2, 28, 16, S1); R(px, py, 32, 2, BONE); R(px + 2, py + 18, 28, 2, S2); R(px + 6, py + 7, 20, 3, D1); R(px + 3, py + 24, 3, 3, S2); R(px + 26, py + 24, 3, 3, S2); });
    /* things to look at between chambers */
    function spares(px, py) { for (var k = 0; k < 4; k++) { R(px, py + k * 6, 56, 3, S2); R(px, py + k * 6, 56, 1, S3); R(px + 4, py + k * 6 + 3, 4, 3, S0); R(px + 46, py + k * 6 + 3, 4, 3, S0); } }
    function head(px, py) { R(px + 18, py - 30, 2, 22, S2); R(px + 38, py - 30, 2, 22, S2); disc(R, px + 29, py + 6, 20, VOID); disc(R, px + 29, py + 5, 18, S1); disc(R, px + 29, py + 1, 13, S2); R(px + 18, py - 8, 22, 2, BONE); disc(R, px + 21, py + 7, 4, VOID); disc(R, px + 37, py + 7, 4, VOID); R(px + 20, py + 6, 3, 2, R1); R(px + 8, py + 20, 6, 12, S1); R(px + 44, py + 20, 6, 12, S1); }
    function desk(px, py) { R(px, py, 40, 16, VOID); R(px + 1, py, 38, 10, S1); R(px + 1, py, 38, 1, S3); R(px + 4, py + 2, 12, 6, '#0D2E40'); R(px + 5, py + 3, 8, 1, '#3BD0E2'); R(px + 20, py + 3, 3, 3, V2); R(px + 26, py + 3, 3, 3, R1); R(px + 3, py + 10, 4, 8, S0); R(px + 33, py + 10, 4, 8, S0); }
    spares(52 * T, 16 * T); desk(56 * T, 10 * T); spares(101 * T, 9 * T + 8); head(103 * T, 16 * T - 8); head(132 * T, 34 * T); spares(122 * T, 43 * T); desk(126 * T, 31 * T + 4);
    spares(84 * T, 46 * T); desk(31 * T + 4, 37 * T + 6); head(2 * T + 8, 9 * T); spares(2 * T, 17 * T); spares(143 * T + 8, 35 * T);
    /* the rotor's hub, sat on its pillar */
    disc(R, rx, ry, 34, VOID); disc(R, rx, ry, 31, S1); hoop(R, rx, ry, 31, S3); disc(R, rx, ry, 24, D2); for (i = 0; i < 12; i++) R(rx + Math.cos(i / 12 * 6.2832) * 27 - 1, ry + Math.sin(i / 12 * 6.2832) * 27 - 1, 3, 3, BONE);
    disc(R, rx, ry, 10, V0); disc(R, rx, ry, 6, V1); disc(R, rx, ry, 3, V2);
    cog(R, 134 * T, 44 * T, 18, 0.2, S0, S2); cog(R, 136 * T + 14, 43 * T + 2, 9, 0, S1, S2);
    return baked = NEU.gauntlet.lift(cv, 0.7);
  }

  /* ── what moves over it ───────────────────────────────────────── */
  var POURS = [[58, 9], [107, 9], [138, 30], [90, 39], [8, 8]];
  var WHEELS = [[18, 24, 18], [44, 26, 12], [76, 6, 22], [96, 22, 14], [66, 25, 16], [34, 30, 12], [78, 29, 10], [116, 52, 20], [36, 54, 14], [147, 50, 24]];
  KK.kind('stfloor', {
    interactive: function () { return false; }, floor: true, width: function () { return 0; },
    draw: function (g, e, d) {
      var room = d.api?.room || d.room; if (!room || !room.grid) return;
      var S = d.S || 1, ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S), Y = e.yard;
      var t = still() ? 0 : (d.now || 0) / 1000, won = lit(), i, k, x, y;
      function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, Math.round(w) * S, Math.round(h) * S); }
      g.imageSmoothingEnabled = false;
      var cv = bake(room, Y); g.drawImage(cv, ox, oy, cv.width * S, cv.height * S);
      /* wheels in the dark, turning in eighth-steps */
      WHEELS.forEach(function (w, n) { cog(R, w[0] * T, w[1] * T, w[2], (Math.floor(t * (won ? 8 : 3)) % 8) * (n % 2 ? -1 : 1) * 0.0982, '#141623', won ? V1 : '#2A1E34'); });
      /* molten pours in the calm rooms: a thread from a spout into a trough */
      POURS.forEach(function (p, n) {
        x = p[0] * T; y = p[1] * T; var f = Math.floor(t * 9 + n * 3);
        R(x - 8, y - 6, 20, 7, S1); R(x - 8, y - 6, 20, 1, BONE);
        R(x, y + 1, 3, 30, O1); R(x + 1, y + 1, 1, 30, O3); for (i = 0; i < 4; i++) R(x + (i % 2 ? -1 : 3), y + 1 + ((f * 4 + i * 8) % 30), 1, 3, O2);
        R(x - 10, y + 30, 23, 8, VOID); R(x - 8, y + 31, 19, 4, O1); R(x - 5 + (f % 3) * 3, y + 32, 6, 1, O3);
        if (f % 5 < 3) { R(x - 6 + (f % 7) * 2, y + 24 - (f % 3) * 3, 1, 1, O3); R(x + 8 - (f % 5), y + 26 - (f % 4) * 2, 1, 1, O2); }
      });
      /* power along the walls: dead until the warden is down, then it runs home */
      var runs = [[11 * T, 16 * T - 3, 3 * T], [50 * T, 19 * T - 3, 10 * T], [100 * T, 19 * T - 3, 9 * T], [121 * T, 48 * T - 3, 19 * T], [83 * T, 49 * T - 3, 9 * T], [30 * T, 51 * T - 3, 9 * T], [1 * T, 19 * T - 3, 4 * T]];
      runs.forEach(function (r) {
        R(r[0], r[1], r[2], 2, won ? V1 : '#1A1530');
        if (won) for (k = (Math.floor(t * 40)) % 24; k < r[2] - 6; k += 24) R(r[0] + r[2] - 6 - k, r[1], 6, 2, V2);
      });
      /* the shaft home: arrows once it is open */
      if (won) for (i = 0; i < 6; i++) { y = 29 * T - i * 2 * T - (Math.floor(t * 12) % (2 * T)); for (k = 0; k < 5; k++) { R(6 * T + 8 - k * 3, y + k * 2, 3, 2, V2); R(6 * T + 8 + k * 3, y + k * 2, 3, 2, V2); } }
      /* steam from three valves */
      [[55, 9], [129, 30], [34, 37]].forEach(function (p, n) {
        k = (t + n * 1.1) % 2.6; if (k < 1) for (i = 0; i < 5; i++) R(p[0] * T + (i % 2) * 4 - Math.floor(k * 6), p[1] * T - Math.floor(k * 10) - i * 4, 5 - (i >> 1), 3, k < 0.4 ? S3 : S1);
      });
      /* press heads over the line: each plate shows its weight coming down, then the slam */
      var s = NEU.gfx?.walk?.sim;
      if (s && s.ch && s.ch.id === 'press') for (i = 0; i < s.hz.length; i++) {
        var h = s.hz[i]; if (h.k !== 'zone') continue;
        var w = h.w / 2, hh = h.h / 2, px = h.x / 2 - w / 2, py = h.y / 2 - hh / 2, u = h.warn ? h.t / h.warn : 1;
        if (u < 1) { var red = u > 0.66 ? '#5A1620' : u > 0.33 ? '#3A0F18' : '#220B14'; for (k = 3; k < hh - 3; k += 6) R(px + 2, py + k, w - 4, u > 0.66 ? 3 : 2, red); R(px, py, w, 2, R1); R(px, py + hh - 2, w, 2, R1); var in_ = Math.floor((1 - u) * 5) * 2 + 2; R(px + in_, py + in_, w - in_ * 2, 2, S1); R(px + in_, py + hh - in_ - 2, w - in_ * 2, 2, S1); R(px + in_, py + in_, 2, hh - in_ * 2, S1); R(px + w - in_ - 2, py + in_, 2, hh - in_ * 2, S1); }
        else if (h.t < h.warn + h.on) { R(px, py, w, hh, S0); R(px, py, w, 2, BONE); R(px, py + hh - 4, w, 4, VOID); for (k = 4; k < w - 4; k += 10) R(px + k, py + hh - 10, 5, 4, O0); R(px + w / 2 - 4, py, 8, hh - 10, S1); R(px + w / 2 - 4, py, 2, hh - 10, S2); }
      }
      /* the foundry's grates glow under a warning */
      if (s && s.ch && s.ch.id === 'vents') for (i = 0; i < s.hz.length; i++) {
        var b = s.hz[i]; if (b.k !== 'blast' || b.t >= b.warn) continue;
        x = b.x / 2; y = b.y / 2; var m = b.t / b.warn;
        for (k = -14; k <= 14; k += 7) R(x - 15, y + k + 2, 31, m > 0.66 ? 3 : 2, m > 0.66 ? O2 : m > 0.33 ? O1 : O0);
      }
    }
  });

  KK.kind('stlamp', {
    interactive: function () { return false; }, hidden: true, draw: function () {},
    light: function (e) {
      var won = lit(), hot = !won && (e.x + e.y) % 3 === 0;
      return { r: won ? 110 : 66, col: won ? '#C9B8FF' : hot ? '#FF9A4A' : '#9A7CFF', glow: won ? 0.14 : 0.08, a: won ? 0.8 : 0.55 };
    }
  });
  /* the spare cache behind the hollow wall: once */
  KK.kind('stcache', {
    interactive: function () { return true; },
    fire: function (e, sys) {
      if (NEU.tboxOpen && NEU.tboxOpen()) return;
      if (NEU.save.flagged('x_steel_cache')) { sys.say(['* an empty strongbox.'], 'narr'); return; }
      NEU.save.flag('x_steel_cache', 1); NEU.save.addCoins(30); NEU.sfx?.coin?.();
      sys.say(['* 30 coins, filed under spare parts.'], 'narr');
    },
    width: function () { return 20; },
    draw: function (g, e, d) {
      var S = d.S || 1, x = Math.round(d.sx), y = Math.round(d.sy), open = NEU.save?.flagged('x_steel_cache');
      function R(a, b, w, h, c) { g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S); }
      R(-11, -14, 22, 14, VOID); R(-10, -11, 20, 10, S1); R(-10, -11, 20, 1, S3); R(-8, -11, 2, 10, S2); R(6, -11, 2, 10, S2);
      if (open) { R(-10, -17, 20, 5, S0); R(-10, -17, 20, 1, S3); R(-8, -10, 16, 2, VOID); } else { R(-10, -13, 20, 3, S2); R(-10, -13, 20, 1, BONE); R(-2, -9, 4, 4, '#E4C46A'); }
    },
    light: function () { return { r: 30, col: '#FFE6A0', glow: 0.1, a: 0.5 }; }
  });

  /* ── the machines' coats ──────────────────────────────────────── */
  var line = G.line, round = G.disc;
  /* a car along its own heading: u forward, v across, in art px */
  function at(a, u, v): number[] { return [Math.cos(a) * u - Math.sin(a) * v, Math.sin(a) * u + Math.cos(a) * v]; }
  function slab(R, a, u0, u1, wd, col) { for (var u = u0; u <= u1; u += 2) for (var v = -wd; v <= wd; v += 2) { var p = at(a, u, v); R(p[0] - 1, p[1] - 1, 3, 3, col); } }
  function dot(R, a, u, v, s, col) { var p = at(a, u, v); R(p[0] - (s >> 1), p[1] - (s >> 1), s, s, col); }
  G.art.stcar = { size: 24, turn: true, draw: function (R, a, st, f, tone) {
    slab(R, a, -7, 7, 7, VOID); slab(R, a, -6, 6, 5, S1); slab(R, a, -5, 5, 2, S2); dot(R, a, 6, -4, 2, BONE); dot(R, a, -6, -4, 2, S3); dot(R, a, 0, 0, 5, tone); dot(R, a, 0, 0, 2, BONE);
  } };
  G.art.sthead = { size: 30, draw: function (R, a, st, f, tone) {
    slab(R, a, -9, 8, 8, VOID); slab(R, a, -8, 7, 6, S2); slab(R, a, -6, 4, 3, S3); line(R, a + 0.5, 7, 13, 3, BONE); line(R, a - 0.5, 7, 13, 3, BONE); dot(R, a, 6, -4, 3, tone); dot(R, a, 6, 4, 3, tone);
  } };
  function link(R, a, st, tone, r) {
    round(R, r + 1, VOID); round(R, r - 1, S1); round(R, r - 4, S2);
    line(R, a + Math.PI / 2, -r - 4, r + 4, 3, S1); dot(R, a, 0, -r - 3, 3, BONE); dot(R, a, 0, r + 3, 3, BONE);
    round(R, Math.max(2, r - 8), st === 'aim' || st === 'fire' ? tone : st === 'stun' ? O1 : V1);
    if (st === 'aim' || st === 'stun') round(R, Math.max(1, r - 10), BONE);
    dot(R, a, r - 3, 0, 3, BONE);
  }
  G.art.stwlink = { size: 34, draw: function (R, a, st, f, tone) { link(R, a, st, tone, 11); } };
  G.art.stwtail = { size: 34, draw: function (R, a, st, f, tone) { line(R, a, -15, -4, 3, BONE); link(R, a, st, tone, 7); } };
  G.art.stwhead = { size: 56, n: 2, beat: 10, draw: function (R, a, st, f, tone) {
    var open = st === 'charge' || st === 'fire' ? 0.62 : st === 'aim' ? 0.45 : f ? 0.32 : 0.24;
    [1, -1].forEach(function (s) { line(R, a + s * open, 10, 26, 7, VOID); line(R, a + s * open, 10, 24, 5, S3); line(R, a + s * open * 0.55, 20, 26, 2, BONE); });
    round(R, 18, VOID); round(R, 16, S1); round(R, 12, S2);
    slab(R, a, -14, 4, 4, S1); line(R, a, -14, 10, 2, BONE);
    [1, -1].forEach(function (s) { dot(R, a, 7, s * 8, 7, VOID); dot(R, a, 7, s * 8, 5, st === 'stun' ? O2 : '#E0402E'); dot(R, a, 8, s * 8, 2, BONE); line(R, a + s * 2.3, 12, 24, 4, S2); });
  } };
  G.art.stpylon = { size: 40, turn: false, draw: function (R, a, st, f, tone) {
    round(R, 15, VOID); round(R, 13, S1); round(R, 9, D2);
    for (var i = 0; i < 4; i++) { var b = i * Math.PI / 2 + Math.PI / 4; line(R, b, 9, 18, 4, S2); R(Math.cos(b) * 17 - 1, Math.sin(b) * 17 - 1, 3, 3, BONE); }
    round(R, 6, st === 'fire' ? BONE : st === 'aim' ? V2 : V1); round(R, 3, st === 'idle' ? V2 : BONE);
  } };
})();
