/* look-eyes.js — the art of the twins' observatory (wing-eyes.js): black stone, bone-white brass, violet glass, and lenses that
   watch. The room is baked once; lamps, the orrery, the wall eyes and the searchlights are drawn live on the same pixel grid. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, G = NEU.gauntlet;
  if (!KK || !KK.kind || !G) return;
  var T = 16, TAU = Math.PI * 2;
  var INK = '#05060B', BONE = '#EDE7DE', STEEL = '#5F7188', VIOLET = '#5B46A8', DEEP = '#2C2358', BRASS = '#8C7A5A', BLOOD = '#8E1F22';

  function reduced() { try { return !!window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function hash(a, b, s) { var n = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
  function lit() { return !!(NEU.save && NEU.save.flagged('x_core_eyes')); }

  function disc(R, cx, cy, rx, ry, c) {
    for (var y = -ry; y <= ry; y++) { var k = Math.round(rx * Math.sqrt(Math.max(0, 1 - y * y / (ry * ry + 0.5)))); R(cx - k, cy + y, k * 2 + 1, 1, c); }
  }
  function ring(R, cx, cy, r, c, step?) { var n = Math.round(r * 6.3 / (step || 1)); for (var i = 0; i < n; i++) { var a = i / n * TAU; R(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1, c); } }
  function line(R, x0, y0, x1, y1, w, c) {
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / Math.max(1, w - 1)));
    for (var i = 0; i <= n; i++) R(Math.round(x0 + (x1 - x0) * i / n - w / 2), Math.round(y0 + (y1 - y0) * i / n - w / 2), w, w, c);
  }
  /* an almond: the shape everything here keeps repeating. open 0..1 */
  function almond(R, cx, cy, w, open, c) { for (var x = -w; x <= w; x++) { var h = Math.round((1 - x * x / (w * w)) * w * 0.55 * open); R(cx + x, cy - h, 1, h * 2 + 1, c); } }

  /* ── baked: walls, floors, what sits in the dark ──────────────── */
  var baked: any = {};
  function bakeRoom(room) {
    var c = baked[room.id]; if (c) return c;
    c = document.createElement('canvas'); c.width = room.w * T; c.height = room.h * T;
    var g = c.getContext('2d'); if (!g) return null;
    var R = function (x, y, w, h, col) { g.fillStyle = col; g.fillRect(x | 0, y | 0, w | 0, h | 0); };
    function wall(a, b) { return a < 0 || b < 0 || a >= room.w || b >= room.h || room.grid[b].charAt(a) !== '.'; }
    var x, y, i, k;
    R(0, 0, c.width, c.height, '#05050A');
    for (i = 0; i < 2600; i++) { x = hash(i, 1, 2) * c.width | 0; y = hash(i, 2, 2) * c.height | 0; R(x, y, 1, 1, i % 11 ? '#1A1830' : i % 3 ? '#414D5E' : '#8C9FB4'); }
    dark(R);
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (!wall(x, y)) floorCell(R, x, y);
    engrave(R, wall);
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (wall(x, y)) wallCell(R, wall, x, y);
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (!wall(x, y)) {
      if (wall(x, y - 1)) R(x * T, y * T, T, 4, 'rgba(0,0,0,0.6)');
      if (wall(x - 1, y)) R(x * T, y * T, 3, T, 'rgba(0,0,0,0.55)');
    }
    /* the false wall: one hairline and a speck of violet */
    R(84 * T + 14, 10 * T, 1, 9, INK); R(84 * T + 15, 10 * T + 8, 1, 14, INK); R(84 * T + 13, 11 * T + 6, 1, 2, VIOLET);
    return (baked[room.id] = NEU.gauntlet.lift(c, 0.8));
  }
  function floorCell(R, x, y) {
    var X = x * T, Y = y * T, q = hash(x >> 1, y >> 1, 3);
    R(X, Y, T, T, q > 0.7 ? '#1A1726' : q > 0.3 ? '#171422' : '#15121F');
    if (x % 2 === 0) R(X, Y, 1, T, '#0B0A11');
    if (y % 2 === 0) R(X, Y, T, 1, '#0B0A11');
    if (hash(x, y, 9) > 0.94) R(X + 3 + (hash(x, y, 8) * 9 | 0), Y + 4 + (hash(x, y, 7) * 8 | 0), 2, 1, '#221E33');
  }
  /* inlays: all of them barely above the floor, so bullets read */
  function engrave(R, wall) {
    var L = '#2A2440', M = '#383057', i, a, x, y;
    function on(px, py, c, s?) { if (!wall(px / T | 0, py / T | 0)) R(px, py, s || 1, s || 1, c); }
    function circle(cx, cy, r, c, dash) { var n = Math.round(r * 6.3); for (var k = 0; k < n; k++) if (!dash || (k / dash | 0) % 2 === 0) on(cx + Math.cos(k / n * TAU) * r, cy + Math.sin(k / n * TAU) * r, c); }
    function ray(cx, cy, a, r0, r1, c) { for (var r = r0; r < r1; r += 2) on(cx + Math.cos(a) * r, cy + Math.sin(a) * r, c); }
    /* a: a sun and a moon, the orange and the green one */
    circle(22 * T, 14 * T, 56, '#47291A', 0); circle(22 * T, 14 * T, 44, '#2E1D14', 6); circle(41 * T, 14 * T, 56, '#14281F', 0); circle(41 * T, 14 * T, 44, '#14281F', 6);
    for (i = 0; i < 12; i++) { ray(22 * T, 14 * T, i / 12 * TAU, 60, 74, '#2E1D14'); ray(41 * T, 14 * T, i / 12 * TAU + 0.26, 60, 68, '#14281F'); }
    /* b: angles of incidence */
    for (i = 0; i < 8; i++) { a = i / 8 * TAU + 0.39; ray(67 * T, 14 * T, a, 40, 220, L); }
    circle(67 * T, 14 * T, 92, L, 9);
    /* c: rails of the lamps */
    for (x = 92 * T; x < 140 * T; x += 2) { on(x, 8 * T, x % 16 ? L : M); on(x, 20 * T, x % 16 ? L : M); }
    /* d: a hunting chart */
    circle(127 * T, 46 * T, 100, L, 5); circle(127 * T, 46 * T, 48, L, 0); ray(127 * T, 46 * T, 0, 8, 220, L); ray(127 * T, 46 * T, Math.PI, 8, 220, L);
    /* e: the dome from below, a star chart */
    var cx = 88.5 * T, cy = 45.5 * T;
    [40, 90, 140, 196].forEach(function (r, k) { circle(cx, cy, r, k % 2 ? M : L, k % 2 ? 0 : 7); });
    for (i = 0; i < 16; i++) ray(cx, cy, i / 16 * TAU, i % 2 ? 92 : 42, 196, L);
    for (i = 0; i < 60; i++) { x = cx + (hash(i, 3, 5) - 0.5) * 390 | 0; y = cy + (hash(i, 4, 5) - 0.5) * 390 | 0; on(x, y, '#4A4470'); if (i % 5 === 0) { on(x - 1, y, L, 1); on(x + 1, y, L, 1); on(x, y - 1, L, 1); on(x, y + 1, L, 1); } }
    /* w: one eye as wide as the floor */
    cx = 43 * T; cy = 45 * T;
    for (x = -300; x <= 300; x++) { y = Math.round((1 - x * x / 90000) * 160); on(cx + x, cy - y, M, 2); on(cx + x, cy + y, M, 2); }
    circle(cx, cy, 130, M, 0); circle(cx, cy, 122, L, 0); circle(cx, cy, 52, L, 4);
    for (i = 0; i < 48; i++) ray(cx, cy, i / 48 * TAU, 66, 114, L);
  }
  function wallCell(R, wall, x, y) {
    var X = x * T, Y = y * T, f1 = !wall(x, y + 1), f2 = !f1 && !wall(x, y + 2);
    var mirrored = x >= 53 && x <= 80 && y >= 2 && y <= 24;
    var near = f1 || f2 || !wall(x - 1, y) || !wall(x + 1, y) || !wall(x, y - 1) || !wall(x - 1, y - 1) || !wall(x + 1, y - 1) || !wall(x - 1, y + 1) || !wall(x + 1, y + 1);
    if (!near) return;   /* leave the dark and its stars */
    if (f1 || f2) {
      R(X, Y, T, T, f2 ? '#14111F' : '#1C182C');
      if (f1) { R(X, Y + 12, T, 1, DEEP); R(X, Y + 13, T, 3, INK); }
      if (mirrored && f1) { R(X + 2, Y - 8, 12, 19, INK); R(X + 3, Y - 7, 10, 17, '#1C2450'); R(X + 4, Y - 6, 2, 9, '#8C9FB4'); R(X + 6, Y - 6, 1, 5, BONE); R(X + 3, Y + 9, 10, 1, BRASS); }
      else if (x % 5 === 2) { R(X + 6, Y, 4, T, INK); R(X + 7, Y, 2, T, '#2A323E'); R(X + 7, Y, 1, T, BRASS); if (f1) R(X + 5, Y + 10, 6, 2, BRASS); }
      else if (f1 && x % 5 === 0 && hash(x, y, 5) > 0.4) { almond(R, X + 8, Y + 6, 5, 0.75, INK); almond(R, X + 8, Y + 6, 4, 0.45, DEEP); }
      else if (f2 && hash(x, y, 6) > 0.7) { R(X + 4, Y + 5, 1, 1, BRASS); R(X + 11, Y + 5, 1, 1, BRASS); }
      if (f2 || !wall(x, y - 1)) { R(X, Y, T, 1, '#C3B8A8'); R(X, Y + 1, T, 1, '#5A5160'); }
      return;
    }
    R(X, Y, T, T, '#0A0912');
    if (!wall(x, y - 1)) { R(X, Y, T, 2, '#5A5160'); R(X, Y, T, 1, '#A89E90'); R(X, Y + 2, T, 1, INK); }
    if (!wall(x - 1, y)) { R(X, Y, 3, T, '#181527'); R(X, Y, 1, T, '#5A5160'); }
    if (!wall(x + 1, y)) { R(X + 13, Y, 3, T, '#181527'); R(X + 15, Y, 1, T, '#5A5160'); }
  }
  /* the dark beyond the walls: the big glass, spare lenses, lids that stay shut */
  function dark(R) {
    var A = '#100E1C', B = '#1C1930', i;
    function sleeper(x, y, w) { for (var k = -w; k <= w; k++) { var h = Math.round((1 - k * k / (w * w)) * w * 0.4); R(x + k, y - h, 1, 2, B); R(x + k, y + h, 1, 2, A); if (k % 7 === 0) R(x + k, y + h + 2, 1, 7, A); } }
    function lens(x, y, r) { disc(R, x, y, r, r, A); ring(R, x, y, r, B); ring(R, x, y, r - 4, B); line(R, x - r / 2, y - r / 3, x - r / 4, y - r / 2, 2, DEEP); }
    /* the great telescope, under the first room */
    line(R, 190, 690, 330, 470, 30, A); line(R, 186, 682, 322, 468, 2, B); disc(R, 334, 462, 22, 22, B); disc(R, 334, 462, 15, 15, '#141130'); line(R, 250, 600, 240, 760, 6, A); line(R, 250, 600, 310, 750, 6, A);
    ring(R, 250, 600, 46, B); ring(R, 250, 600, 38, A);
    sleeper(120, 820, 70); sleeper(1400, 480, 90); sleeper(2150, 450, 60); sleeper(760, 440, 40);
    lens(60, 520, 30); lens(1560, 620, 56); lens(1660, 520, 22); lens(1880, 900, 34); lens(2320, 300, 40); lens(1100, 440, 20); lens(2300, 120, 24); lens(420, 40, 18);
    for (i = 0; i < 9; i++) line(R, 420 + i * 120, 430, 480 + i * 120, 452, 2, A);
    line(R, 0, 430, 1200, 430, 3, A); line(R, 1380, 690, 1760, 690, 3, A); line(R, 1500, 690, 1500, 960, 5, A);
  }

  /* ── live ─────────────────────────────────────────────────────── */
  function view(g, e, d) {
    var S = d.S || 1, ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S);
    var vw = (g.canvas && g.canvas.width) || window.innerWidth || 1280, vh = (g.canvas && g.canvas.height) || window.innerHeight || 720;
    try { g.imageSmoothingEnabled = false; } catch (x) {}
    return {
      x0: -ox / S, y0: -oy / S, w: vw / S, h: vh / S,
      R: function (x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, Math.round(w) * S, Math.round(h) * S); },
      I: function (cv) { g.drawImage(cv, ox, oy, cv.width * S, cv.height * S); }
    };
  }
  /* a searchlight on the floor, in scan lines, cut by whatever stands in it: what is lit is what it sees */
  function cone(v, s, f) {
    var P: any[] = [[f.x / 2, f.y / 2]], i, k;
    for (i = -10; i <= 10; i++) { var a = f.a + i / 10 * f.spread, d = s.ray(f.x, f.y, a, f.len); P.push([(f.x + Math.cos(a) * d) / 2, (f.y + Math.sin(a) * d) / 2]); }
    var lo = 1e9, hi = -1e9; for (i = 0; i < P.length; i++) { lo = Math.min(lo, P[i][1]); hi = Math.max(hi, P[i][1]); }
    var col = f.st === 'fire' ? 'rgba(224,64,46,0.30)' : f.st === 'aim' ? 'rgba(242,138,46,0.30)' : 'rgba(232,220,200,0.13)';
    for (var y = Math.floor(Math.max(lo, v.y0) / 2) * 2; y < Math.min(hi, v.y0 + v.h); y += 2) {
      var X: number[] = [];
      for (i = 0, k = P.length - 1; i < P.length; k = i++) if ((P[i][1] > y) !== (P[k][1] > y)) X.push(P[i][0] + (y - P[i][1]) / (P[k][1] - P[i][1]) * (P[k][0] - P[i][0]));
      X.sort(function (p, q) { return p - q; });
      for (i = 0; i + 1 < X.length; i += 2) v.R(X[i], y, X[i + 1] - X[i], 1, col);
    }
  }
  /* a small eye set in a wall: it follows you, and blinks rarely */
  function watcher(v, x, y, t, p, seed) {
    var open = reduced() || ((t / 130 + seed * 9 | 0) % 41 > 1) ? 1 : 0.1, col = lit() ? '#E6C15A' : VIOLET;
    almond(v.R, x, y, 9, 1, INK); almond(v.R, x, y, 7, open * 0.85, '#C3B8A8');
    if (open < 1 || !p) return;
    var lx = Math.max(-3, Math.min(3, Math.round((p.x - x) / 40))), ly = Math.max(-1, Math.min(1, Math.round((p.y - y) / 60)));
    disc(v.R, x + lx, y + ly, 2, 2, col); v.R(x + lx, y + ly, 1, 1, INK);
  }
  function orrery(v, x, y, t) {
    var k = reduced() ? 0 : t / 2600;
    disc(v.R, x, y + 6, 12, 5, 'rgba(0,0,0,0.5)'); v.R(x - 1, y - 8, 2, 14, BRASS); v.R(x - 6, y + 5, 12, 2, BRASS);
    disc(v.R, x, y - 11, 4, 4, lit() ? '#E6C15A' : VIOLET); v.R(x - 2, y - 14, 2, 1, BONE);
    [[13, 1, '#F28A2E'], [20, -0.62, '#5BD08A'], [27, 0.37, '#C3D0DB']].forEach(function (o: any, i) {
      for (var n = 0; n < 40; n++) { var a = n / 40 * TAU; v.R(x + Math.cos(a) * o[0], y - 11 + Math.sin(a) * o[0] * 0.36, 1, 1, '#3A3450'); }
      var q = k * o[1] * 3 + i * 2; disc(v.R, Math.round(x + Math.cos(q) * o[0]), Math.round(y - 11 + Math.sin(q) * o[0] * 0.36), 2, 2, o[2]);
    });
  }
  function live(v, t, p) {
    var i, W = NEU.gfx && NEU.gfx.walk, s = W && W.sim;
    if (s && s.ch) for (i = 0; i < s.foes.length; i++) if (s.foes[i].spread && !s.won) cone(v, s, s.foes[i]);
    [[56, 118], [168, 118], [13 * T, 11 * T + 2], [50 * T, 11 * T + 2], [83 * T, 11 * T + 2], [108 * T, 43 * T + 2], [69 * T, 43 * T + 2], [137 * T + 16, 5 * T]].forEach(function (w, n) {
      if (w[0] > v.x0 - 20 && w[0] < v.x0 + v.w + 20) watcher(v, w[0], w[1], t, p, n);
    });
    orrery(v, 5 * T + 8, 10 * T + 4, t);
    /* the burnt-out wing wakes: a line of light home */
    if (!lit()) return;
    var at = reduced() ? 0 : (t / 24 | 0) % 24;
    for (i = 24 * T; i < 43 * T; i += 24) v.R(7 * T, i + at - 16 * T, 2, 6, '#E6C15A');
    for (i = 9 * T; i < 22 * T; i += 24) v.R(i + at, 42 * T, 6, 2, '#E6C15A');
    for (i = 11 * T; i < 100 * T; i += 24) if (i < 17 * T || (i > 47 * T && i < 54 * T) || (i > 80 * T && i < 90 * T)) v.R(i + at, 14 * T, 6, 2, '#E6C15A');
  }

  KK.kind('eyesfloor', {
    interactive: function () { return false; }, floor: true,
    draw: function (g, e, d) {
      var room = d.room; if (!room || !room.grid) return;
      var v = view(g, e, d), b = bakeRoom(room); if (!b) return;
      v.I(b); live(v, d.now || 0, d.api && d.api.playerAt ? d.api.playerAt() : null);
    }
  });
  KK.kind('eyelog', {
    interactive: function () { return true; },
    fire: function (e, sys) { if (NEU.tboxOpen && NEU.tboxOpen()) return; sys.say(e.lines, 'draedon'); },
    draw: function (g, e, d) {
      var S = d.S, x = Math.round(d.sx), y = Math.round(d.sy);
      function R(a, b, w, h, c) { g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S); }
      R(-5, -2, 10, 2, INK); R(-1, -9, 2, 8, BRASS); R(-6, -15, 12, 8, INK); R(-5, -14, 10, 6, '#1C2450');
      var on = reduced() || (d.now / 700 | 0) % 2; R(-4, -13, 6, 1, '#9A7CFF'); R(-4, -11, 8, 1, VIOLET); if (on) R(3, -13, 1, 1, BONE);
    },
    width: function () { return 10; },
    light: function () { return { r: 30, col: '#9A7CFF', glow: 0.14 }; }
  });
  KK.kind('eyecache', {
    interactive: function () { return !(NEU.save && NEU.save.flagged('x_cache_eyes')); },
    fire: function (e, sys) {
      if (!NEU.save || NEU.save.flagged('x_cache_eyes')) return;
      NEU.save.flag('x_cache_eyes', 1); NEU.save.addCoins(30);
      sys.say(['a tray of ground lenses, and 30 coins under it.'], 'narr');
      if (NEU.juice) NEU.juice.hit('small');
    },
    draw: function (g, e, d) {
      var S = d.S, x = Math.round(d.sx), y = Math.round(d.sy), open = !!(NEU.save && NEU.save.flagged('x_cache_eyes'));
      function R(a, b, w, h, c) { g.fillStyle = c; g.fillRect(x + a * S, y + b * S, w * S, h * S); }
      R(-9, -10, 18, 10, INK); R(-8, -9, 16, 8, '#3A2A1E'); R(-8, -9, 16, 1, BRASS); R(-1, -7, 2, 3, BRASS);
      if (open) { R(-8, -14, 16, 4, INK); R(-7, -13, 14, 2, '#3A2A1E'); R(-7, -9, 14, 2, INK); }
      else if ((d.now / 500 | 0) % 4 === 0) R(5, -12, 1, 3, BONE);
    },
    width: function () { return 18; },
    light: function () { return { r: 34, col: '#E4C46A', glow: 0.16 }; }
  });

  /* ── the machines ─────────────────────────────────────────────── */
  function eyeball(R, r, a, st, tone, open) {
    disc(R, 0, 0, r + 1, r + 1, INK); disc(R, 0, 0, r, r, '#A89E90'); disc(R, -1, -1, r - 2, r - 2, BONE);
    var ix = Math.round(Math.cos(a) * r * 0.42), iy = Math.round(Math.sin(a) * r * 0.42), q = Math.max(2, Math.round(r * 0.52));
    disc(R, ix, iy, q + 1, q + 1, INK); disc(R, ix, iy, q, q, tone); disc(R, ix, iy, Math.max(1, q >> 1), st === 'aim' ? 1 : Math.max(1, q >> 1), INK); R(ix - (q >> 1) - 1, iy - (q >> 1) - 1, 2, 2, BONE);
    /* lids */
    var cut = Math.round(r * (1 - open));
    for (var k = 0; k < cut; k++) { var w = Math.floor(Math.sqrt(Math.max(0, (r + 1) * (r + 1) - (r - k) * (r - k)))); R(-w, -r + k, w * 2 + 1, 1, '#2A323E'); R(-w, r - k, w * 2 + 1, 1, '#1B2028'); }
  }
  G.art.gaze = { size: 40, draw: function (R, a, st, f, tone) {
    disc(R, 0, 2, 13, 13, INK); disc(R, 0, 1, 12, 12, '#2A323E'); ring(R, 0, 1, 12, BRASS);
    eyeball(R, 8, a, st, st === 'idle' ? VIOLET : tone, st === 'idle' ? 0.7 : 1);
  } };
  G.art.lens = { size: 40, turn: true, draw: function (R, a, st, f, tone) {
    disc(R, 0, 1, 10, 10, INK); disc(R, 0, 0, 9, 9, '#2A323E'); ring(R, 0, 0, 9, BRASS);
    line(R, 0, 0, Math.cos(a) * 14, Math.sin(a) * 14, 7, INK); line(R, 0, 0, Math.cos(a) * 13, Math.sin(a) * 13, 5, BRASS);
    disc(R, Math.round(Math.cos(a) * 13), Math.round(Math.sin(a) * 13), 3, 3, st === 'idle' ? DEEP : tone); disc(R, 0, 0, 3, 3, VIOLET); R(-1, -2, 2, 1, BONE);
  } };
  G.art.stalker = { n: 2, size: 44, draw: function (R, a, st, f, tone) {
    var w = f ? 2 : 0, c = Math.cos(a), s = Math.sin(a), i;
    for (i = -1; i <= 1; i += 2) { line(R, i * 6, -2, i * 15, -9 + w, 2, '#414D5E'); line(R, i * 15, -9 + w, i * 19, 2 + w, 2, STEEL); line(R, i * 6, 3, i * 12, 10 - w, 2, '#414D5E'); line(R, i * 12, 10 - w, i * 14, 15 - w, 1, STEEL); }
    eyeball(R, 8, a, st, tone, st === 'move' ? 0.6 : 1);
    if (st === 'aim' || st === 'fire') R(Math.round(c * 12) - 1, Math.round(s * 12) - 1, 3, 3, st === 'fire' ? BONE : BLOOD);
  } };
  G.art.lily = { n: 4, beat: 12, size: 48, turn: false, draw: function (R, a, st, f, tone) {
    var open = st === 'fire' ? 1 : 0.72;
    for (var i = 0; i < 8; i++) { var b = i / 8 * TAU + f * 0.04, x = Math.cos(b) * 18 * open, y = Math.sin(b) * 18 * open; line(R, 0, 0, x, y, 5, INK); line(R, 0, 0, x * 0.92, y * 0.92, 3, i % 2 ? DEEP : VIOLET); R(Math.round(x) - 1, Math.round(y) - 1, 2, 2, BONE); }
    disc(R, 0, 0, 7, 7, INK); disc(R, 0, 0, 6, 6, BRASS); disc(R, 0, 0, 3, 3, st === 'fire' ? BONE : tone);
  } };
  /* the warden: a great eye in a brass cradle, its nerve trailing */
  G.art.bigeye = { n: 4, beat: 6, size: 80, draw: function (R, a, st, f, tone) {
    var i, c = Math.cos(a), s = Math.sin(a), sway = [-3, 0, 3, 0][f];
    for (i = 0; i < 3; i++) line(R, -c * 20 + (i - 1) * 6 * s, -s * 20 - (i - 1) * 6 * c, -c * (36 - i % 2 * 5) + (i - 1) * 9 * s + sway * s, -s * (36 - i % 2 * 5) - (i - 1) * 9 * c - sway * c, 3, i === 1 ? BLOOD : '#414D5E');
    for (i = 0; i < 10; i++) { var b = i / 10 * TAU + (st === 'charge' ? f * 0.3 : 0), x = Math.cos(b) * 30, y = Math.sin(b) * 30; disc(R, Math.round(x), Math.round(y), 4, 4, INK); disc(R, Math.round(x), Math.round(y), 2, 2, BRASS); }
    disc(R, 0, 0, 29, 29, INK); disc(R, 0, 0, 28, 28, '#2A323E'); ring(R, 0, 0, 27, BRASS); ring(R, 0, 0, 28, tone);
    eyeball(R, 23, a, st, tone, st === 'stun' ? 0.35 : st === 'idle' || st === 'move' ? 0.82 : 1);
    for (i = 0; i < 5; i++) { var q = a + Math.PI + (i - 2) * 0.5; line(R, Math.cos(q) * 21, Math.sin(q) * 21, Math.cos(q + 0.1) * 12, Math.sin(q + 0.1) * 12, 1, BLOOD); }
    if (st === 'stun') { line(R, -18, -10, -4, 2, 1, INK); line(R, -4, 2, -9, 14, 1, INK); line(R, -4, 2, 12, 5, 1, INK); }
  } };
})();
