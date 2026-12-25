/* look-hands.js — the art of Ares' armoury (wing-hands.js): soot-violet deck, steel walls, cold metal in the channels
   beyond them, and the machines. The room is baked once; what moves is drawn on top. NEU.hands is shared with the wing. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, G = NEU.gauntlet, M = NEU.hands;
  if (!KK || !KK.kind || !G || !M) return;
  var T = 16;
  var INK = '#05060B', D1 = '#10111C', D2 = '#1B2028', D3 = '#2A323E', D4 = '#414D5E', D5 = '#5F7188', D6 = '#8C9FB4', BONE = '#EDE7DE';
  var VIO = '#5B46A8', BLOOD = '#8E1F22', RUST = '#3C1C14', EMBER = '#A8481C', HOT = '#E8833A';

  function hash(a, b, s) { var n = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
  function disc(R, cx, cy, r, c) { for (var y = -r; y <= r; y++) { var w = Math.floor(Math.sqrt(r * r - y * y)); R(cx - w, cy + y, w * 2 + 1, 1, c); } }
  function flagged(n) { return !!(NEU.save && NEU.save.flagged(n)); }
  function sim() { var h = NEU.gfx && NEU.gfx.walk; return h && h.sim; }

  /* ── the room, once ───────────────────────────────────────────── */
  var baked: any = null;
  function bake(room) {
    if (baked) return baked;
    var cv = document.createElement('canvas'); cv.width = room.w * T; cv.height = room.h * T;
    var g = cv.getContext('2d')!; if (!g) return null;
    function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
    function wall(a, b) { return a < 0 || b < 0 || a >= room.w || b >= room.h || room.grid[b].charAt(a) === '#'; }
    function bare(a, b) { return wall(a, b) || room.grid[b].charAt(a) === '~'; }
    R(0, 0, cv.width, cv.height, '#07060B');
    for (var y = 0; y < room.h; y++) for (var x = 0; x < room.w; x++) {
      var X = x * T, Y = y * T, q = hash(x >> 1, y >> 1, 3);
      if (!bare(x, y)) {   /* deck: big plates, quiet */
        R(X, Y, T, T, q > 0.7 ? '#1C1822' : q > 0.3 ? '#19161F' : '#16141D');
        if (y & 1) R(X, Y + 15, T, 1, '#0C0A11'); else R(X, Y, T, 1, '#27222F');
        if (x & 1) R(X + 15, Y, 1, T, '#0C0A11'); else R(X, Y, 1, T, '#221E2A');
        if (hash(x, y, 4) > 0.8) R(X + (x & 1 ? 12 : 3), Y + (y & 1 ? 12 : 3), 1, 1, '#4A4458');
        if (hash(x, y, 9) > 0.95) { R(X + 3, Y + 8, 7, 1, '#2A2230'); R(X + 8, Y + 9, 4, 1, '#0F0C14'); }
        continue;
      }
      var face = !bare(x, y + 1), face2 = !face && !bare(x, y + 2);
      if (face || face2) {
        R(X, Y, T, T, face2 ? '#0C0A12' : '#110F18');
        if (x % 4 === 1) { R(X + 4, Y, 8, T, INK); R(X + 5, Y, 6, T, D3); R(X + 5, Y, 1, T, D6); if (face) { R(X + 3, Y + 11, 10, 5, D4); R(X + 3, Y + 11, 10, 1, D6); } }
        else if (face && x % 4 === 3) { for (var v = 0; v < 3; v++) R(X + 3 + v * 4, Y + 4, 2, 7, '#05040A'); }
        if (face) R(X, Y + 14, T, 2, '#04030A');
        if (face2 || !bare(x, y - 1)) { R(X, Y, T, 1, D6); R(X, Y + 1, T, 1, D4); R(X, Y + 2, T, 1, INK); }
        continue;
      }
      R(X, Y, T, T, '#0A0910');
      if (!bare(x, y - 1)) { R(X, Y, T, 2, D5); R(X, Y, T, 1, D6); R(X, Y + 2, T, 3, D2); R(X, Y + 5, T, 1, INK); }
      if (!bare(x - 1, y)) { R(X, Y, 3, T, D2); R(X, Y, 1, T, D5); }
      if (!bare(x + 1, y)) { R(X + 13, Y, 3, T, D2); R(X + 15, Y, 1, T, D4); }
    }
    underworks(R);
    /* walls throw their shadows down and right */
    g.globalAlpha = 0.45;
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (!bare(x, y)) {
      if (bare(x, y - 1)) R(x * T, y * T, T, 5, '#000000');
      if (bare(x - 1, y)) R(x * T, y * T, 4, T, '#000000');
    }
    g.globalAlpha = 1;
    dress(R);
    return (baked = NEU.gauntlet.lift(cv, 0.6));
  }
  /* what lies in the dark beyond the walls: channels of metal gone cold, pipes, stacked rounds */
  function underworks(R) {
    function channel(x, y, w, h) {
      R(x - 3, y - 3, w + 6, h + 6, D2); R(x - 3, y - 3, w + 6, 1, D4); R(x - 1, y - 1, w + 2, h + 2, INK); R(x, y, w, h, '#1E0C0A');
      for (var i = 0; i < w * h / 90; i++) { var a = x + Math.floor(hash(i, x, 1) * (w - 6)), b = y + Math.floor(hash(i, y, 2) * (h - 2)); R(a, b, 3 + (i % 3), 1, i % 7 ? RUST : EMBER); }
      for (var k = x + 30; k < x + w - 8; k += 46) { R(k, y - 3, 5, h + 6, D1); R(k, y - 3, 1, h + 6, D3); }
    }
    function pipe(x, y, w, h) { R(x, y, w, h, '#14121C'); if (w > h) R(x, y, w, 1, '#262334'); else R(x, y, 1, h, '#262334'); for (var n = 20; n < Math.max(w, h) - 6; n += 42) if (w > h) R(x + n, y - 1, 3, h + 2, '#262334'); else R(x - 1, y + n, w + 2, 3, '#262334'); }
    function rounds(x, y, nx, ny) { for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) { var a = x + i * 11 + (j & 1) * 5, b = y + j * 9; disc(R, a, b, 4, '#17141E'); disc(R, a, b, 2, D3); R(a - 1, b - 2, 2, 1, D5); } }
    channel(12 * T, 23 * T, 58 * T, 14); channel(16 * T, 27 * T, 40 * T, 8); channel(10 * T, 4 * T, 50 * T, 10);
    channel(70 * T, 24 * T, 12 * T, 18); channel(96 * T, 30 * T, 36 * T, 14); channel(150 * T - 3 * T, 14 * T, 30, 30 * T);
    pipe(12 * T, 6 * T, 60 * T, 5); pipe(14 * T, 30 * T, 44 * T, 4); pipe(74 * T, 7 * T, 6, 5 * T); pipe(78 * T, 18 * T, 5, 14 * T); pipe(96 * T, 58 * T, 40 * T, 5);
    pipe(8 * T, 22 * T, 4, 10 * T); pipe(31 * T, 50 * T, 26 * T, 4); pipe(60 * T, 30 * T, 5, 11 * T);
    rounds(64 * T, 23 * T, 8, 3); rounds(74 * T, 4 * T, 10, 4); rounds(10 * T, 26 * T, 6, 5); rounds(33 * T, 53 * T, 12, 3); rounds(96 * T, 50 * T, 8, 4); rounds(130 * T, 20 * T, 7, 6);
    /* spare hands, hung up */
    [[20, 25], [44, 30], [80, 30], [100, 32], [60, 8], [40, 4], [12, 40], [99, 36]].forEach(function (p, i) {
      var x = p[0] * T, y = p[1] * T; for (var j = 0; j < 22; j += 4) R(x, y - 22 + j, 3, 3, D2);
      R(x - 6, y, 15, 9, '#17141E'); R(x - 6, y, 15, 1, D3); for (var f = -1; f < 2; f++) R(x + f * 6, y + 9, 3, 7 + (i % 2) * 3, '#17141E');
    });
  }
  function dress(R) {
    var i, x, y;
    function hazard(x0, y0, w, h) { R(x0, y0, w, h, '#0E0C10'); for (var k = 0; k < (w > h ? w : h); k += 8) if (w > h) R(x0 + k, y0, 4, h, '#4A3514'); else R(x0, y0 + k, w, 4, '#4A3514'); }
    /* the hall: two rails the shells ride, scorch where they land */
    [11, 18].forEach(function (ty) { R(12 * T, ty * T + 6, 60 * T, 4, INK); R(12 * T, ty * T + 6, 60 * T, 1, D3); for (x = 12 * T; x < 72 * T; x += 12) R(x, ty * T + 4, 3, 8, D1); });
    for (i = 0; i < 46; i++) { x = 14 * T + Math.floor(hash(i, 1, 7) * 54 * T); y = 10 * T + Math.floor(hash(i, 2, 7) * 10 * T); disc(R, x, y, 3 + (i % 4), '#100D14'); R(x - 6, y, 13, 1, '#100D14'); }
    hazard(69 * T - 3, 9 * T, 3, 12 * T);
    /* the crane floor: gantry shadows and painted targets */
    [7, 15, 23].forEach(function (ty) { R(86 * T, ty * T, 42 * T, 7, '#100E16'); R(86 * T, ty * T + 1, 42 * T, 1, '#2A2534'); for (x = 86 * T + 8; x < 128 * T; x += 24) R(x, ty * T + 3, 2, 2, D4); });
    [96, 107, 118].forEach(function (tx) { [11, 19].forEach(function (ty) { var cx = tx * T, cy = ty * T; R(cx - 20, cy - 20, 8, 1, D3); R(cx - 20, cy - 20, 1, 8, D3); R(cx + 13, cy - 20, 8, 1, D3); R(cx + 20, cy - 20, 1, 8, D3); R(cx - 20, cy + 20, 8, 1, D3); R(cx - 20, cy + 13, 1, 8, D3); R(cx + 13, cy + 20, 8, 1, D3); R(cx + 20, cy + 13, 1, 8, D3); }); });
    hazard(86 * T, 2 * T, 42 * T, 4); hazard(86 * T, 29 * T - 4, 42 * T, 4);
    /* the net: copper let into the floor, post to post */
    [128, 120, 112].forEach(function (tx) { R(tx * T + 7, 34 * T, 2, 23 * T, '#2E2018'); for (y = 35 * T; y < 56 * T; y += 14) R(tx * T + 6, y, 4, 2, '#4A3324'); });
    [40, 45, 51].forEach(function (ty) { R(112 * T, ty * T + 7, 16 * T, 1, '#241A16'); });
    /* the gallery: a stripe round the magazine, lids on the magazine */
    hazard(73 * T - 4, 41 * T - 4, 13 * T + 8, 3); hazard(73 * T - 4, 50 * T + 1, 13 * T + 8, 3); hazard(73 * T - 4, 41 * T, 3, 9 * T); hazard(86 * T + 1, 41 * T, 3, 9 * T);
    R(73 * T, 41 * T, 13 * T, 9 * T, '#120F19'); R(73 * T, 41 * T, 13 * T, 1, D6); R(73 * T, 50 * T - 14, 13 * T, 14, INK);
    for (x = 74; x < 86; x += 3) for (y = 42; y < 48; y += 3) { R(x * T, y * T, 36, 30, INK); R(x * T + 1, y * T + 1, 34, 28, D2); R(x * T + 1, y * T + 1, 34, 1, D5); R(x * T + 13, y * T + 11, 10, 6, BLOOD); R(x * T + 5, y * T + 5, 2, 2, D6); R(x * T + 29, y * T + 5, 2, 2, D6); }
    M.crates.forEach(function (p) { var X = p[0] * T, Y = p[1] * T; R(X - 1, Y - 3, 18, 36, INK); R(X, Y - 2, 16, 22, D3); R(X, Y - 2, 16, 1, D6); R(X + 2, Y + 4, 12, 2, D5); R(X + 2, Y + 12, 12, 2, D5); R(X, Y + 20, 16, 11, D1); R(X + 6, Y + 23, 4, 4, BLOOD); });
    /* the spill: drains and the burns round them */
    [[41, 37], [53, 37], [47, 50], [41, 52], [54, 49]].forEach(function (p) { var X = p[0] * T, Y = p[1] * T; disc(R, X, Y, 15, '#15161C'); disc(R, X, Y, 11, INK); for (i = -8; i <= 8; i += 4) R(X + i, Y - 8, 2, 17, D2); });
    for (i = 0; i < 24; i++) { x = 39 * T + Math.floor(hash(i, 3, 7) * 17 * T); y = 36 * T + Math.floor(hash(i, 4, 7) * 18 * T); disc(R, x, y, 4 + (i % 5), '#141A18'); }
    /* the warden's floor: four rails and a clock in the middle */
    [[2 * T + 6, 33 * T + 6, 29 * T - 12, 5], [2 * T + 6, 58 * T - 11, 29 * T - 12, 5], [2 * T + 6, 33 * T + 6, 5, 25 * T - 12], [31 * T - 11, 33 * T + 6, 5, 25 * T - 12]].forEach(function (r) {
      R(r[0], r[1], r[2], r[3], INK); R(r[0], r[1], r[2] > r[3] ? r[2] : 1, r[2] > r[3] ? 1 : r[3], D5);
    });
    var cx = 16 * T + 8, cy = 45 * T + 8;
    for (i = 0; i < 160; i++) { var a = i / 160 * 6.2832; R(Math.round(cx + Math.cos(a) * 112), Math.round(cy + Math.sin(a) * 112), 2, 2, '#2A2436'); R(Math.round(cx + Math.cos(a) * 64), Math.round(cy + Math.sin(a) * 64), 1, 1, '#2A2436'); }
    for (i = 0; i < 4; i++) { var b = i * 1.5708 - 1.5708; R(Math.round(cx + Math.cos(b) * 88) - 5, Math.round(cy + Math.sin(b) * 88) - 5, 11, 11, INK); }
    /* thresholds: a hazard lip under every shutter */
    [[72, 12], [85, 12], [128, 12], [103, 42], [65, 42], [58, 42], [37, 42], [31, 42]].forEach(function (p) { hazard(p[0] * T, p[1] * T, 3, 6 * T); hazard(p[0] * T + 13, p[1] * T, 3, 6 * T); });
    /* racks of guns in the quiet halls */
    function rack(tx, ty, n) { var X = tx * T, Y = ty * T; R(X, Y - 10, n * 10 + 4, 3, D4); for (i = 0; i < n; i++) { R(X + 4 + i * 10, Y - 20, 5, 20, INK); R(X + 5 + i * 10, Y - 19, 3, 13, D4); R(X + 5 + i * 10, Y - 19, 1, 13, D6); R(X + 4 + i * 10, Y - 6, 5, 5, D2); } }
    rack(1, 10, 5); rack(73, 12, 7); rack(131, 12, 8); rack(95, 42, 7); rack(32, 42, 5);
    /* the secret: a seam no wall should have */
    var sx = 143 * T, sy = 11 * T; R(sx + 7, sy + 2, 1, 6, '#1B1826'); R(sx + 8, sy + 8, 1, 6, '#1B1826'); R(sx + 12, sy + 13, 3, 2, BONE); R(sx + 13, sy + 11, 1, 2, HOT);
    R(146 * T, 2 * T + 8, 26, 18, INK); R(146 * T + 1, 2 * T + 9, 24, 16, '#3A2A14'); R(146 * T + 1, 2 * T + 9, 24, 2, '#96702A');
  }

  /* ── machines: round their centre, 1 px = 1 art px ────────────── */
  function line(R, a, r0, r1, w, c, off?) { var ox = off ? -Math.sin(a) * off : 0, oy = off ? Math.cos(a) * off : 0; for (var r = r0; r <= r1; r++) R(Math.round(Math.cos(a) * r + ox - w / 2), Math.round(Math.sin(a) * r + oy - w / 2), w, w, c); }
  function barrel(R, a, r0, r1, w, off, tip) { line(R, a, r0, r1, w + 2, INK, off); line(R, a, r0, r1, w, D4, off); line(R, a, r0, r1, 1, D6, off - 1); line(R, a, r1 - 2, r1, w, tip, off); }
  G.art.hgun = { size: 36, draw: function (R, a, st, f, tone) {
    disc(R, 0, 2, 12, INK); disc(R, 0, 1, 11, D2); disc(R, 0, 0, 8, D3); R(-6, -7, 9, 1, D6);
    var hot = st === 'aim' || st === 'fire' ? BONE : tone;
    barrel(R, a, 4, 15, 3, -3, hot); barrel(R, a, 4, 15, 3, 3, hot); disc(R, 0, 0, 3, INK); disc(R, 0, 0, 2, st === 'idle' ? VIO : tone);
  } };
  G.art.hcannon = { size: 72, draw: function (R, a, st, f, tone) {
    R(-16, -28, 32, 56, INK); R(-15, -27, 30, 54, D2); R(-15, -27, 30, 1, D5);
    for (var y = -22; y <= 18; y += 10) { R(-12, y, 4, 4, D4); R(8, y, 4, 4, D4); }
    disc(R, 2, 0, 17, INK); disc(R, 2, 0, 16, D3); R(-8, -13, 16, 1, D6);
    barrel(R, a, 4, 30, 11, 0, st === 'aim' || st === 'fire' ? BONE : tone);
    line(R, a, 14, 17, 15, INK); line(R, a, 15, 16, 13, D5);
    disc(R, 4, 0, 5, INK); disc(R, 4, 0, 3, st === 'idle' ? VIO : tone);
  } };
  G.art.hclaw = { size: 64, turn: false, draw: function (R, a, st, f, tone) {
    var down = st === 'fire', s = down ? 6 : 0;
    R(-3, -32, 6, 18, INK); R(-2, -32, 4, 18, D4); for (var y = -30; y < -14; y += 4) R(-2, y, 4, 1, INK);
    [[-19 - s, -2], [-8, 8 + s], [11 + s, -2], [0, 8 + s]].forEach(function (p, i) {
      var w = i % 2 ? 8 : 9, h = i % 2 ? 16 + s : 11;
      R(p[0] - 1, p[1] - 1, w + 2, h + 2, INK); R(p[0], p[1], w, h, D3); R(p[0], p[1], w, 2, D6); R(p[0] + 2, p[1] + h - 4, w - 4, 4, BONE);
    });
    disc(R, 0, -4, 16, INK); disc(R, 0, -5, 15, D2); disc(R, 0, -6, 12, D3); R(-8, -16, 14, 1, D6);
    disc(R, 0, -5, 6, INK); disc(R, 0, -5, 4, st === 'idle' ? VIO : tone); if (st !== 'idle') R(-1, -7, 2, 2, BONE);
  } };
  G.art.hmortar = { size: 72, turn: false, draw: function (R, a, st, f, tone) {
    disc(R, 0, 4, 29, INK); disc(R, 0, 3, 28, D2); disc(R, 0, 0, 23, D3); R(-16, -20, 26, 1, D6);
    for (var i = 0; i < 8; i++) { var b = i * 0.785; R(Math.round(Math.cos(b) * 25) - 2, Math.round(Math.sin(b) * 25) - 1, 5, 5, D5); }
    disc(R, 0, -2, 15, INK); disc(R, 0, -2, 13, '#123020'); disc(R, 0, -1, 9, '#2C7048'); disc(R, 3, -4, 3, '#6FE0A0'); R(-6, 2, 3, 2, '#6FE0A0');
  } };
  function armArt(tip, lens?) {
    return { size: 64, draw: function (R, a, st, f, tone) {
      var cold = st === 'stun';
      disc(R, 0, 2, 19, INK); disc(R, 0, 1, 18, D2); disc(R, 0, 0, 14, D3); R(-10, -12, 16, 1, D6);
      for (var i = 0; i < 4; i++) { var b = i * 1.571 + 0.785; R(Math.round(Math.cos(b) * 15) - 2, Math.round(Math.sin(b) * 15) - 2, 5, 5, D5); }
      tip(R, a, cold ? D2 : st === 'aim' || st === 'fire' ? BONE : tone);
      disc(R, 0, 0, 7, INK); disc(R, 0, 0, 5, cold ? D4 : st === 'aim' ? BONE : lens || tone); disc(R, 0, 0, 2, cold ? D2 : tone);
    } };
  }
  G.art['harm-laser'] = armArt(function (R, a, c) { barrel(R, a, 6, 30, 5, 0, c); line(R, a, 14, 17, 11, INK); line(R, a, 15, 16, 9, D5); });
  G.art['harm-gauss'] = armArt(function (R, a, c) { barrel(R, a, 6, 24, 13, 0, c); line(R, a, 16, 18, 17, INK); line(R, a, 17, 17, 15, D5); });
  G.art['harm-tesla'] = armArt(function (R, a, c) { barrel(R, a, 6, 28, 3, -7, c); barrel(R, a, 6, 28, 3, 7, c); disc(R, Math.round(Math.cos(a) * 22), Math.round(Math.sin(a) * 22), 5, INK); disc(R, Math.round(Math.cos(a) * 22), Math.round(Math.sin(a) * 22), 3, c); });
  G.art['harm-plasma'] = armArt(function (R, a, c) { barrel(R, a, 6, 22, 9, 0, c); disc(R, Math.round(Math.cos(a) * 24), Math.round(Math.sin(a) * 24), 6, INK); disc(R, Math.round(Math.cos(a) * 24), Math.round(Math.sin(a) * 24), 4, c); });
  G.art.hcore = { size: 76, turn: false, n: 2, beat: 10, draw: function (R, a, st, f, tone) {
    var cold = st === 'stun';
    for (var s = -1; s <= 1; s += 2) { R(s * 24 - 8, -8, 16, 20, INK); R(s * 24 - 7, -7, 14, 18, D2); R(s * 24 - 7, -7, 14, 2, D5); R(s * 24 - 3, 11, 6, 9 + f * 2, cold ? D2 : VIO); }
    disc(R, 0, 0, 26, INK); disc(R, 0, -1, 25, D3); disc(R, 0, 2, 21, D2); R(-18, -18, 30, 1, D6); R(-13, -23, 22, 1, D5);
    R(-20, -30, 8, 10, INK); R(-19, -29, 6, 9, D4); R(12, -30, 8, 10, INK); R(13, -29, 6, 9, D4);
    R(-17, -6, 34, 12, INK); R(-15, -4, 12, 6, cold ? D4 : tone); R(3, -4, 12, 6, cold ? D4 : tone); if (!cold) { R(-13, -3, 3, 2, BONE); R(5, -3, 3, 2, BONE); }
    for (var i = -9; i <= 9; i += 6) R(i - 1, 11, 3, 8, INK);
  } };

  /* a machine that is not live stands where it will wake, so you see the next room before you enter it */
  var parked: any = {};
  var PARK = [['a', 'hcannon', 70, 14, Math.PI], ['a', 'hgun', 22, 21, -1.57], ['a', 'hgun', 33, 8, 1.57], ['a', 'hgun', 47, 21, -1.57], ['a', 'hgun', 58, 8, 1.57],
    ['b', 'hclaw', 92, 5, 0], ['b', 'hclaw', 121, 5, 0],
    ['d', 'hgun', 72, 32, 1.57], ['d', 'hgun', 87, 32, 1.57], ['d', 'hgun', 72, 58, -1.57], ['d', 'hgun', 87, 58, -1.57], ['d', 'hgun', 80, 41, -1.57], ['d', 'hgun', 80, 49, 1.57], ['d', 'hgun', 65, 37, 0], ['d', 'hgun', 65, 53, 0],
    ['e', 'hmortar', 47.5, 44, 0],
    ['f', 'harm-laser', 15.5, 32.8, 1.57], ['f', 'harm-gauss', 29.2, 44.5, 3.14], ['f', 'harm-tesla', 15.5, 56.2, -1.57], ['f', 'harm-plasma', 1.8, 44.5, 0], ['f', 'hcore', 16, 41, 0]];
  function parkedPic(p) {
    var st = p[0] === 'f' && flagged('x_core_hands') ? 'stun' : 'idle', k = p[1] + '/' + p[4] + '/' + st;
    if (parked[k]) return parked[k];
    var a = G.art[p[1]], z = a.size, cv = document.createElement('canvas'); cv.width = cv.height = z; var g = cv.getContext('2d')!; if (!g) return null;
    a.draw(function (x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x + z / 2), Math.round(y + z / 2), w, h); }, p[1] === 'hcore' ? 0 : p[4], st, 0, '#8E1F22');
    return (parked[k] = cv);
  }

  /* ── on the floor, every frame ───────────────────────────────── */
  KK.kind('handsfloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = d.room; if (!room || !room.grid) return;
      var S = d.S || 1, ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S), t = d.now || 0;
      function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, Math.round(w) * S, Math.round(h) * S); }
      function I(cv, x, y) { if (cv) g.drawImage(cv, ox + Math.round(x) * S, oy + Math.round(y) * S, cv.width * S, cv.height * S); }
      try { g.imageSmoothingEnabled = false; } catch (x) {}
      var s = sim(), live = s && s.ch ? s.ch.id : '', won = flagged('x_core_hands'), i;
      /* parked machines go under the wall art so wall guns sit in their sockets */
      I(bake(room), 0, 0);
      for (i = 0; i < 90; i++) {   /* the metal in the channels still breathes */
        var bx = 12 * T + Math.floor(hash(i, 5, 1) * 57 * T), by = 23 * T + Math.floor(hash(i, 6, 1) * 12);
        if (i % 3 === 0) { bx = 10 * T + Math.floor(hash(i, 7, 1) * 49 * T); by = 4 * T + Math.floor(hash(i, 8, 1) * 8); }
        if (i % 5 === 0) { bx = 96 * T + Math.floor(hash(i, 9, 1) * 35 * T); by = 30 * T + Math.floor(hash(i, 10, 1) * 12); }
        if (((t / 340 + i * 7) | 0) % 5 === 0) R(bx, by, 3, 1, i % 2 ? HOT : EMBER);
      }
      M.posts.forEach(function (p, n) {   /* the live posts */
        var X = p[0] * T + 8, Y = p[1] * T + 8;
        disc(R, X, Y + 2, 9, INK); disc(R, X, Y, 7, D3); R(X - 4, Y - 6, 7, 1, D6); R(X - 6, Y - 1, 13, 2, '#4A3324'); R(X - 5, Y + 3, 11, 2, '#4A3324');
        disc(R, X, Y - 6, 4, INK); disc(R, X, Y - 6, 3, '#2A7F92'); R(X - 1, Y - 8, 2, 2, ((t / 120 + n * 3) | 0) % 4 ? '#3BD0E2' : BONE);
      });
      M.shields.forEach(function (sh) {
        var X = sh.tx * T, Y = sh.ty * T, on = live === 'a';
        if (on && sh.down) { R(X + 1, Y + 40, 14, 6, D2); R(X + 3, Y + 38, 4, 3, D4); R(X + 9, Y + 44, 5, 3, D4); return; }
        R(X - 1, Y - 5, 18, 56, INK); R(X + 1, Y - 3, 14, 46, D3); R(X + 1, Y - 3, 2, 46, D5); R(X + 13, Y - 3, 2, 46, D6); R(X + 1, Y - 3, 14, 2, BONE); R(X + 1, Y + 43, 14, 6, D1);
        for (var k = 4; k < 40; k += 12) { R(X + 4, Y + k, 8, 3, '#4A3514'); R(X + 4, Y + k, 3, 3, '#96702A'); }
        if (on && sh.hp < 2) { R(X + 7, Y + 2, 2, 12, INK); R(X + 9, Y + 12, 2, 10, INK); R(X + 6, Y + 21, 2, 14, INK); R(X + 10, Y + 33, 5, 2, INK); R(X + 12, Y - 3, 4, 6, INK); R(X + 8, Y + 13, 1, 4, HOT); }
      });
      PARK.forEach(function (p: any) {
        if (p[0] === live) return;
        var cv = parkedPic(p); if (cv) I(cv, (p[2] + 0.5) * T - cv.width / 2, (p[3] + 0.5) * T - cv.height / 2);
      });
      if (live === 'f' || won) {   /* the count, on the floor */
        var cx = 16 * T + 8, cy = 45 * T + 8;
        for (i = 0; i < 4; i++) { var b = i * 1.5708 - 1.5708, lit = won || M.beat === i; R(cx + Math.cos(b) * 88 - 3, cy + Math.sin(b) * 88 - 3, 7, 7, lit ? (i ? '#9A7CFF' : BONE) : D2); }
      }
      /* a beaten room has its lights on: a violet strip along the top of it */
      [['a', 12, 9, 60], ['b', 86, 2, 42], ['c', 104, 34, 32], ['d', 66, 33, 28], ['e', 38, 34, 20], ['f', 2, 33, 29]].forEach(function (r: any) {
        if (!won && !flagged(G.flag('x_hands', r[0]))) return;
        for (var x = 0; x < r[3]; x += 2) { R((r[1] + x) * T + 3, r[2] * T - 9, 10, 2, VIO); R((r[1] + x) * T + 5, r[2] * T - 9, 3, 1, BONE); }
      });
    }
  });
  KK.kind('handslamp', {
    interactive: function () { return false; }, hidden: true, draw: function () {},
    light: function (e) {
      var up = flagged('x_core_hands') || (e.ch && flagged(G.flag('x_hands', e.ch)));
      return { r: up ? e.r * 1.35 : e.r, col: e.col, glow: up ? 0.14 : 0.08, a: up ? Math.min(1, e.a * 1.4) : e.a };
    }
  });
})();
