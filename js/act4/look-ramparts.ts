/* look-ramparts.ts — what the ramparts (wing-castle.ts) look like: black gothic stone, bone edges, blood and a little violet.
   The room is baked once; windows, the clock and singers are machine coats so the live ones sit on their painted selves. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, G = NEU.gauntlet;
  if (!KK || !KK.kind || !G) return;
  var T = 16, art = G.art, disc = G.disc, line = G.line;
  var VOID = '#05040A', INKD = '#0B0910', BONE = '#EDE7DE', BONE2 = '#B9AFA6', BONE3 = '#6E655F', BLOOD = '#8E1F22', BLOOD2 = '#4A0F18', VIO = '#5B46A8', VIO2 = '#2C2358', GOLD = '#C9A24A';
  var TONE: any = { red: '#C23440', violet: '#8C6CF0', gold: '#D8AE52', white: BONE };

  /* ── coats ── */
  art.window = { size: 48, turn: false, draw: function (R, a, st, f, tone) {
    var c = TONE[tone] || tone, lit = st !== 'idle', y, w;
    for (y = -24; y <= 9; y++) {
      w = y < -14 ? Math.round(Math.sqrt(Math.max(0, (y + 25) * 14))) : 11;
      R(-w - 2, y, w * 2 + 4, 1, '#3A3346'); R(-w, y, w * 2, 1, INKD);
      if (y > -21 && y < 7) { R(-w + 2, y, Math.max(0, w - 3), 1, lit ? c : (y & 7) < 4 ? '#241626' : '#1C1024'); R(1, y, Math.max(0, w - 3), 1, lit ? c : (y & 7) < 4 ? '#1C1024' : '#2A1420'); }
    }
    for (y = -12; y < 7; y += 7) R(-10, y, 20, 1, INKD);
    disc(R, 4, INKD, 0, -14); disc(R, 2, lit ? BONE : '#4A2430', 0, -14);
    R(-13, 9, 26, 2, BONE3);
    if (st === 'fire') { R(-2, -6, 4, 14, BONE); R(-6, 6, 12, 3, BONE); }
  } };
  /* the clock: a brass hub that turns a tooth at every stroke, and twelve plates in the floor */
  art.clock = { size: 72, turn: false, n: 4, beat: 12, draw: function (R, a, st, f, tone) {
    var hot = st !== 'idle', i, b;
    disc(R, 29, VOID, 0, 1); disc(R, 26, '#3A2C22');
    for (i = 0; i < 16; i++) { b = (i + (hot ? f / 4 : 0)) / 16 * Math.PI * 2; R(Math.cos(b) * 28 - 2, Math.sin(b) * 28 - 2, 5, 5, i % 2 ? '#7A5E34' : '#5A442A'); }
    disc(R, 25, '#1E1612'); disc(R, 23, '#4A3826'); disc(R, 20, INKD); disc(R, 18, '#17121F');
    for (i = 0; i < 12; i++) { b = i / 12 * Math.PI * 2; R(Math.cos(b) * 15 - 1, Math.sin(b) * 15 - 1, 2, 2, i % 3 ? BONE3 : BONE); }
    disc(R, 8, '#5A442A'); disc(R, 6, hot ? TONE[tone] : '#7A5E34'); disc(R, 3, hot ? BONE : '#3A2C22');
    if (st === 'fire') for (i = 0; i < 4; i++) { b = i / 4 * Math.PI * 2 + f * 0.4; line(R, b, 9, 17, 2, BONE); }
  } };
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'], GW: any = { I: 3, V: 9, X: 9 };
  ROMAN.forEach(function (word, n) {
    art['hour' + (n + 1)] = { size: 60, turn: false, draw: function (R, a, st, f, tone) {
      var lit = st !== 'idle', c = lit ? (st === 'fire' ? BONE : TONE[tone]) : '#5E5366', w = 0, i, k, x;
      for (i = 0; i < word.length; i++) w += GW[word[i]] + 2; w -= 2;
      var half = (w >> 1) + 6;
      R(-half - 1, -11, half * 2 + 2, 23, VOID); R(-half, -10, half * 2, 21, lit ? '#2A2016' : '#1B1722'); R(-half, -10, half * 2, 1, lit ? TONE[tone] : '#4A4254'); R(-half, 10, half * 2, 1, lit ? '#7A5E34' : '#2A2433');
      x = -(w >> 1);
      for (i = 0; i < word.length; i++) {
        var g = word[i];
        if (g === 'I') R(x, -6, 3, 13, c);
        else for (k = 0; k < 13; k++) {
          if (g === 'V') { R(x + (k >> 2), -6 + k, 3, 1, c); R(x + 6 - (k >> 2), -6 + k, 2, 1, c); }
          else { R(x + (k >> 1), -6 + k, 3, 1, c); R(x + 6 - (k >> 1), -6 + k, 2, 1, c); }
        }
        x += GW[g] + 2;
      }
    } };
  });
  art.singer = { size: 48, turn: false, n: 2, beat: 14, draw: function (R, a, st, f, tone) {
    var c = TONE[tone] || tone, y, w, up = st === 'aim' || st === 'fire';
    for (y = -12; y <= 18; y++) { w = y < -4 ? 5 + ((y + 12) >> 2) : 7 + ((y + 4) >> 3); R(-w - 1, y, w * 2 + 2, 1, VOID); R(-w, y, w * 2, 1, '#1C1226'); R(-w, y, 2, 1, '#3A2850'); }
    disc(R, 7, VOID, 0, -14); disc(R, 6, '#2A1A38', 0, -14); disc(R, 4, VOID, 0, -12);
    R(-3, -14, 2, 2, c); R(1, -14, 2, 2, c);
    if (st === 'fire') R(-1, -11, 2, 3, BONE);
    R(-1, -4, 2, 22, c); R(-4, 0, 8, 2, c);
    if (up) { R(-13, -8 - f, 5, 3, '#2A1A38'); R(8, -8 - f, 5, 3, '#2A1A38'); R(-14, -11 - f, 3, 3, BONE2); R(11, -11 - f, 3, 3, BONE2); disc(R, 2, c, 0, -23 - f); R(0, -26 - f, 1, 2, BONE); }
    else { R(-9, 2, 4, 3, BONE3); R(5, 2, 4, 3, BONE3); }
    for (w = -9; w <= 7; w += 4) R(w, 19, 3, 2 + ((w + f) & 1), '#1C1226');
  } };
  art.grimoire = { size: 40, turn: false, n: 4, beat: 6, draw: function (R, a, st, f, tone) {
    var c = TONE[tone] || tone, w = [0, 2, 4, 2][f % 4], i;
    for (i = 0; i < 12; i++) {
      var lift = Math.round(i * w / 6);
      R(-2 - i, -6 - lift, 1, 14, VOID); R(1 + i, -6 - lift, 1, 14, VOID);
      R(-2 - i, -5 - lift, 1, 12, i > 9 ? '#4A1420' : BONE2); R(1 + i, -5 - lift, 1, 12, i > 9 ? '#4A1420' : BONE);
      R(-2 - i, 7 - lift, 1, 2, BLOOD); R(1 + i, 7 - lift, 1, 2, BLOOD);
      if (i > 1 && i < 9) for (var y = -3; y < 5; y += 3) if ((i + y) % 4) { R(-2 - i, y - lift, 1, 1, BONE3); R(1 + i, y - lift, 1, 1, BONE3); }
    }
    R(-1, -7, 2, 17, BLOOD2); disc(R, 4, VOID, 0, -1); disc(R, 3, st === 'idle' || st === 'move' ? VIO : c, 0, -1); R(Math.round(Math.cos(a)) - 1, Math.round(Math.sin(a)) - 2, 2, 2, st === 'aim' || st === 'fire' ? BONE : VOID);
  } };
  art.skull = { size: 48, n: 2, beat: 5, draw: function (R, a, st, f, tone) {
    var fx = Math.cos(a), fy = Math.sin(a), eye = st === 'aim' || st === 'charge' ? '#FF5A4A' : st === 'stun' ? BONE3 : BLOOD, i, s;
    if (st === 'charge') for (i = 1; i < 4; i++) disc(R, 10 - i * 2, i > 1 ? BLOOD2 : BLOOD, -fx * (8 + i * 5), -fy * (8 + i * 5) + f);
    for (s = -1; s <= 1; s += 2) for (i = 0; i < 9; i++) R(s * (8 + i * 0.8) - 1, -5 - i - (i > 6 ? 0 : 1), i > 6 ? 2 : 3, 3, i > 5 ? BONE : BONE3);
    disc(R, 11, VOID); disc(R, 10, BONE2); disc(R, 8, BONE, -1, -2); R(-7, 6, 14, 6, VOID); R(-6, 6, 12, 5, BONE2);
    for (i = -5; i < 6; i += 3) R(i, 8, 1, 3 + (st === 'charge' ? f : 0), VOID);
    var ex = Math.round(fx * 2), ey = Math.round(fy * 2);
    R(-6 + ex, -3 + ey, 4, 4, VOID); R(2 + ex, -3 + ey, 4, 4, VOID);
    R(-5 + ex * 1.5, -2 + ey * 1.5, 2, 2, eye); R(3 + ex * 1.5, -2 + ey * 1.5, 2, 2, eye); R(-1 + ex, 2 + ey, 2, 2, VOID);
    if (st === 'stun') for (i = 0; i < 3; i++) R(Math.cos(i * 2.1 + f) * 9, -15 + Math.sin(i * 2.1 + f) * 3, 2, 2, GOLD);
  } };
  /* the castle's own rooms: what stands there is already painted, a coat only shows what wakes in it */
  art.hearth = { size: 120, turn: false, n: 4, beat: 5, draw: function (R, a, st, f, tone) {
    if (st === 'idle') return;
    var big = st === 'fire', i, x, y, h;
    for (x = -30; x < 30; x += 2) {
      h = (big ? 34 : 18) * (1 - Math.pow(Math.abs(x) / 32, 2)) * (0.62 + 0.38 * hash(x, f, 7));
      for (y = 0; y < h; y += 2) { i = y / h; R(x, 12 - y, 2, 2, i < 0.35 ? '#FFF1D0' : i < 0.62 ? '#FFC27A' : i < 0.85 ? '#F28A2E' : '#A84E18'); }
    }
    for (i = 0; i < (big ? 14 : 6); i++) R(hash(i, f, 1) * 60 - 30, 8 - hash(i, f, 2) * 44, 2, 2, i % 3 ? '#F28A2E' : '#FFC27A');
    if (big) for (i = 0; i < 9; i++) R(-24 + i * 6, 14 + hash(i, f, 3) * 8, 3, 3 + hash(i, f, 4) * 6, i % 2 ? '#F28A2E' : '#FFC27A');
  } };
  art.well = { size: 96, turn: false, n: 4, beat: 6, draw: function (R, a, st, f, tone) {
    if (st === 'idle') return;
    var big = st === 'fire', r = big ? 34 : 24, i, k, b;
    for (i = 0; i < 6; i++) { b = i / 6 * Math.PI * 2 + (big ? f * 0.13 : 0); for (k = 10; k < r; k += 2) R(Math.cos(b) * k, Math.sin(b) * k, 2, 2, k > r - 8 ? '#D8FFFF' : '#3BD0E2'); for (k = -1; k < 2; k += 2) line(function (x, y, w, h, c) { R(x + Math.cos(b) * r * 0.66, y + Math.sin(b) * r * 0.66, w, h, c); }, b + k * 0.9, 1, 7, 2, '#8FE8F2'); }
    disc(R, big ? 9 : 6, '#1C7A94'); disc(R, big ? 7 : 4, '#8FE8F2'); disc(R, big ? 4 : 2, '#F4FFFF');
  } };
  art.grave = { size: 40, n: 2, beat: 10, draw: function (R, a, st, f, tone) {
    if (st === 'idle') return;
    var hot = st === 'fire', open = hot ? 5 : 3 + f, s, y, w, ex = Math.round(Math.cos(a) * 2), ey = Math.round(Math.sin(a) * 1.5);
    for (s = -1; s <= 1; s += 2) {
      for (y = -open; y <= open; y++) { w = Math.round(Math.sqrt(Math.max(0, 1 - y * y / ((open + 0.5) * (open + 0.5)))) * 6); R(s * 7 - w - 1, y - 3, w * 2 + 2, 1, VOID); R(s * 7 - w, y - 3, w * 2, 1, hot ? '#FFD8D0' : BLOOD); }
      R(s * 7 - 2 + ex, -5 + ey, 4, 5, hot ? BLOOD : '#FF6A4A'); R(s * 7 - 1 + ex, -4 + ey, 2, 3, hot ? BONE : VOID);
    }
    if (hot) { R(-1, 5, 2, 6, BLOOD); R(-8, 4, 1, 5, BLOOD); R(7, 4, 1, 7, BLOOD); }
  } };
  art.candelabrum = { size: 40, n: 2, beat: 7, draw: function (R, a, st, f, tone) {
    var c = TONE[tone] || tone, big = st === 'aim' || st === 'fire', x;
    disc(R, 7, VOID, 0, 12); R(-7, 11, 14, 3, BONE3); R(-2, -4, 4, 16, VOID); R(-1, -4, 2, 16, BONE2); R(-11, 0, 22, 2, BONE2); R(-11, 2, 22, 1, VOID);
    [-10, 0, 10].forEach(function (x0, i) {
      var y = i === 1 ? -9 : -5; R(x0 - 2, y, 4, -y + 1, VOID); R(x0 - 1, y, 2, -y, BONE);
      var h = (big ? 7 : 4) + ((f + i) & 1); R(x0 - 2, y - h + 2, 4, h - 2, c); R(x0 - 1, y - h, 2, h, big ? BONE : GOLD);
    });
    x = 0; if (big) line(R, a, 8, 13, 2, c);
  } };

  /* ── the baked room ── */
  function hash(x, y, s) { var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  var CH = [[17, 41, 52, 54], [60, 37, 87, 56], [96, 37, 135, 55], [112, 7, 142, 25], [64, 5, 103, 25], [18, 6, 49, 24]];
  function chamber(x, y) { for (var i = 0; i < CH.length; i++) { var c = CH[i]; if (x >= c[0] && x <= c[2] && y >= c[1] && y <= c[3]) return i; } return -1; }
  function zone(x, y) {
    if (y >= 26) return x >= 96 ? 'library' : x >= 60 ? 'tower' : x >= 17 ? 'nave' : 'stair';
    return x >= 104 ? 'bones' : x >= 64 ? 'roses' : x >= 50 ? 'chapel' : x >= 17 ? 'choir' : 'stair';
  }
  /* floor: base, seam, lit edge — kept quiet so bullets read */
  var FL: any = {
    stair: ['#15111C', '#0A0810', '#211B2A'], nave: ['#141019', '#0A0810', '#1F1925'], tower: ['#14121B', '#09080E', '#201D29'],
    library: ['#161012', '#0B0809', '#211819'], bones: ['#141115', '#0A090B', '#201C1F'], roses: ['#100D13', '#09070B', '#19141C'],
    chapel: ['#161122', '#0B0813', '#231A35'], choir: ['#130E1E', '#090611', '#1E1630']
  };
  function floor(R, z, x, y) {
    var K = FL[z], X = x * T, Y = y * T, h = hash(x, y, 3), i;
    R(X, Y, T, T, K[0]);
    if (z === 'library') { for (i = 3; i < T; i += 4) { R(X, Y + i, T, 1, K[1]); if ((x * 7 + i + y * 3) % 5 === 0) R(X + (h * 12 | 0), Y + i - 3, 1, 3, K[1]); } R(X, Y, T, 1, K[2]); return; }
    if (z === 'roses') { for (i = 0; i < 5; i++) R(X + (hash(x, y, 20 + i) * 15 | 0), Y + (hash(x, y, 30 + i) * 15 | 0), 1 + (i & 1), 1, i < 3 ? K[2] : K[1]); if (h < 0.09) R(X + 5, Y + 7, 3, 2, BLOOD2); return; }
    var off = (y >> 1) & 1;
    if (!(y & 1)) R(X, Y, T, 1, K[1]); else R(X, Y + T - 1, T, 1, K[1]);
    if ((x + off) & 1) R(X + T - 1, Y, 1, T, K[1]); else R(X, Y, 1, T, K[2]);
    if (h < 0.08) { R(X + 4, Y + 6, 5, 1, K[1]); R(X + 8, Y + 7, 4, 1, K[1]); R(X + 11, Y + 8, 1, 3, K[1]); }
    else if (h < 0.14) R(X + 3 + (h * 60 | 0), Y + 9, 2, 1, K[2]);
    if (z === 'bones' && h > 0.9) { var bx = X + 3 + (h * 100 % 7 | 0); R(bx, Y + 9, 7, 1, '#3A342F'); R(bx - 1, Y + 8, 2, 3, '#3A342F'); R(bx + 6, Y + 8, 2, 3, '#3A342F'); }
  }
  /* a solid cell inside a chamber is furniture, each chamber its own */
  function thing(R, z, x, y, wall) {
    var X = x * T, Y = y * T, i, front = !wall(x, y + 1);
    R(X, Y + T - 1, T, 4, 'rgba(0,0,0,0.5)');
    if (z === 'library') {
      R(X, Y - 6, T, 22, VOID); R(X, Y - 6, T, 3, '#4E3328'); R(X, Y - 6, T, 1, '#8A6244'); R(X, Y + 5, T, 2, '#34201A');
      var cols = ['#6A1C2A', '#3B2F70', '#705D46', '#263A32', '#8E242C'];
      for (var row = 0; row < 2; row++) for (i = 1; i < 15; i += 2) { var h = 5 + (hash(x * 16 + i, y, row) * 3 | 0); R(X + i, Y - 3 + row * 10 + 8 - h, 2, h, cols[hash(x * 16 + i, y + row, 6) * 5 | 0]); R(X + i, Y - 3 + row * 10 + 8 - h, 1, 1, BONE2); }
    } else if (z === 'roses') {
      R(X, Y - 3, T, 19, '#0F1B14');
      for (i = 0; i < 16; i++) R(X + (hash(x, y, i) * 14 | 0), Y - 4 + (hash(x, y, 40 + i) * 17 | 0), 3, 2, i < 8 ? '#1C3124' : '#284533');
      for (i = 0; i < 3; i++) if (hash(x, y, 60 + i) > 0.3) { var rx = X + 2 + (hash(x, y, 70 + i) * 11 | 0), ry = Y - 2 + (hash(x, y, 80 + i) * 11 | 0); R(rx, ry, 4, 3, '#A6222C'); R(rx + 1, ry - 1, 2, 1, '#D8404C'); R(rx + 1, ry + 1, 1, 1, BLOOD2); }
      if (front) R(X, Y + 14, T, 2, VOID);
    } else if (z === 'tower') {
      R(X, Y, T, T, '#1C1822'); R(X, Y, T, 1, '#4A4254'); R(X, Y + 8, T, 1, VOID); R(X + ((y & 1) ? 4 : 11), Y, 1, 8, VOID);
      if (front) { R(X, Y + 11, T, 5, '#0E0C12'); R(X, Y + 11, T, 1, BONE3); }
    } else if (z === 'bones') {
      var top = !wall(x, y - 1), left = !wall(x - 1, y);
      R(X, Y, T, T, '#201A1E'); if (left) R(X, Y, 2, T, '#4A4248'); else R(X + 14, Y, 2, T, VOID);
      for (i = 0; i < 2; i++) { var sx = X + 3 + i * 3, sy = Y + 2 + i * 7; disc2(R, sx + 3, sy + 2, BONE3); R(sx + 1, sy + 2, 2, 2, VOID); R(sx + 4, sy + 2, 2, 2, VOID); R(sx + 2, sy, 3, 1, BONE2); }
      if (top) { R(X, Y - 3, T, 4, '#4A4248'); R(X, Y - 3, T, 1, BONE2); }
    } else {   /* nave columns */
      R(X + 2, Y - 14, 12, 28, VOID); R(X + 3, Y - 14, 10, 27, '#241E2C'); R(X + 4, Y - 14, 2, 27, '#4A4254'); R(X + 11, Y - 14, 1, 27, INKD);
      R(X, Y - 17, 16, 4, '#2E2838'); R(X, Y - 17, 16, 1, BONE3); R(X + 1, Y + 11, 14, 5, '#2E2838'); R(X + 1, Y + 11, 14, 1, BONE3);
    }
  }
  function disc2(R, cx, cy, c) { R(cx - 2, cy - 2, 5, 1, c); R(cx - 3, cy - 1, 7, 3, c); R(cx - 2, cy + 2, 5, 1, c); R(cx - 1, cy + 3, 3, 1, c); }
  function wallCell(R, wall, x, y) {
    var X = x * T, Y = y * T, f1 = !wall(x, y + 1), f2 = !f1 && !wall(x, y + 2), i;
    if (f1 || f2) {
      R(X, Y, T, T, f2 ? '#17121F' : '#1D1727');
      for (i = f2 ? 4 : 1; i < T; i += 6) R(X, Y + i, T, 1, VOID);
      R(X + ((x * 5 + y) & 1 ? 4 : 11), Y + 2, 1, 6, VOID); R(X + ((x * 3) & 1 ? 8 : 2), Y + 8, 1, 6, VOID);
      if (x % 6 === 3) {   /* a lancet, blind: a little violet behind the bars */
        var top = f2 ? 5 : 0, bot = f2 ? T : 9;
        for (i = top; i < bot; i++) { var w = f2 && i < 10 ? i - 4 : 5; R(X + 8 - w, Y + i, w * 2, 1, VOID); R(X + 8 - w, Y + i, 1, 1, BONE3); R(X + 7 + w, Y + i, 1, 1, '#3A3346'); }
        R(X + 7, Y + top + 2, 1, bot - top - 2, VIO2);
      }
      if (x % 6 === 0) { R(X + 5, Y, 6, T, '#2A2336'); R(X + 5, Y, 1, T, '#5A5266'); R(X + 10, Y, 1, T, VOID); if (f1) { R(X + 3, Y + 11, 10, 5, '#2A2336'); R(X + 3, Y + 11, 10, 1, BONE3); } }
      if (f1) { R(X, Y + 13, T, 3, '#0D0A12'); R(X, Y + 13, T, 1, '#3A3346'); }
      if (f2 || !wall(x, y - 1)) { R(X, Y, T, 3, '#3E3650'); R(X, Y, T, 1, BONE2); R(X, Y + 3, T, 1, VOID); }
      return;
    }
    var near = false, dx, dy; for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) if (!wall(x + dx, y + dy)) near = true;
    if (near) {   /* the cap: merlons seen from above */
      R(X, Y, T, T, '#100D16'); if (!wall(x, y - 1)) { R(X, Y, T, 2, '#4A4254'); R(X, Y + 2, T, 2, '#201A2A'); }
      if (!wall(x - 1, y)) { R(X, Y, 3, T, '#241E2E'); R(X, Y, 1, T, BONE3); }
      if (!wall(x + 1, y)) { R(X + 13, Y, 3, T, '#1A1522'); R(X + 15, Y, 1, T, '#5A5266'); }
      if (hash(x, y, 8) > 0.6) R(X + 4, Y + 6, 7, 5, '#16121E');
    }
  }
  /* what stands in the dark past the walls: spires, buttresses, a few lit slits */
  function beyond(R, wall, W, H) {
    for (var i = 0; i < 150; i++) {
      var x = (hash(i, 1, 90) * W) | 0, y = (hash(i, 2, 91) * H) | 0, w = 1 + (hash(i, 3, 92) * 3 | 0), h = 3 + (hash(i, 4, 93) * 6 | 0), ok = true, a, b;
      for (b = y - h - 3; b <= y + 1; b++) for (a = x - 1; a <= x + w; a++) if (!wall(a, b) || !wall(a, b + 2) || !wall(a - 1, b) || !wall(a + 1, b)) ok = false;
      if (!ok) continue;
      var X = x * T, Y = y * T, ww = w * T, hh = h * T;
      R(X, Y - hh, ww, hh, '#0B0912'); R(X, Y - hh, 1, hh, '#171322');
      for (a = 0; a < 26; a++) R(X + ww / 2 - (a * ww / 52), Y - hh - 26 + a, Math.max(1, a * ww / 26), 1, '#0B0912');
      R(X + ww / 2, Y - hh - 32, 1, 8, '#171322');
      for (a = 8; a < hh - 8; a += 18) if (hash(i, a, 94) > 0.72) R(X + ww / 2 - 1, Y - hh + a, 2, 5, hash(i, a, 95) > 0.5 ? '#3A1620' : '#241C48');
    }
  }
  function ringDots(R, cx, cy, r, c, n) { for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; R(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2, c); } }
  function dress(R) {
    var i, k, X;
    /* nave: a runner and what each window lets in */
    R(11 * T, 46 * T + 6, 42 * T, 4 * T - 12, '#190A11'); for (i = 46 * T + 6; i < 50 * T - 5; i += 4 * T - 13) R(11 * T, i, 42 * T, 1, '#3A2226');
    for (i = 0; i < 7; i++) { X = (20 + i * 5) * T + 8; var c = ['#2A1119', '#1C1434', '#2A2014'][i % 3]; for (k = 0; k < 64; k += 3) R(X - 7 - k / 6, 41 * T + 2 + k, 14 + k / 3, 1, c); }
    /* tower: the clock's face, let into the floor */
    var oval = function (k, n, c, w) { for (var q = 0; q < n; q++) { var b = q / n * Math.PI * 2; R(74 * T + Math.cos(b) * 200 * k, 47 * T + Math.sin(b) * 136 * k, w, w, c); } };
    oval(1.13, 620, '#2A2338', 2); oval(0.86, 480, '#2A2338', 2); oval(0.82, 160, '#3C334C', 1); oval(0.42, 200, '#241E30', 1);
    for (i = 0; i < 60; i++) for (k = 0; k < (i % 5 ? 4 : 0); k++) { var tb = i / 60 * Math.PI * 2, tk = 0.97 + k * 0.012; R(74 * T + Math.cos(tb) * 200 * tk, 47 * T + Math.sin(tb) * 136 * tk, 2, 2, '#3C334C'); }
    for (i = 0; i < 12; i++) for (k = 0; k < 26; k += 2) { var sb = i / 12 * Math.PI * 2, sk = 0.46 + k * 0.0135; R(74 * T + Math.cos(sb) * 200 * sk, 47 * T + Math.sin(sb) * 136 * sk, 1, 1, '#2A2338'); }
    /* rose garden: a path, fallen petals, the red moon over the north wall and in the old pool */
    for (i = 0; i < 260; i++) R(64 * T + hash(i, 7, 1) * 40 * T, 14 * T + hash(i, 8, 2) * 4 * T, 3, 2, '#1E1820');
    for (i = 0; i < 220; i++) R(64 * T + hash(i, 3, 3) * 40 * T, 5 * T + hash(i, 4, 4) * 21 * T, 2, 1, i % 3 ? BLOOD2 : '#2E0A12');
    var mx = 83 * T + 8, my = 2 * T + 2;
    disc3(R, mx, my, 34, '#14070E'); disc3(R, mx, my, 28, '#2A0A12'); disc3(R, mx, my, 24, '#7A1A22'); disc3(R, mx - 3, my - 3, 20, '#992430'); disc3(R, mx + 7, my + 4, 5, '#6A141C'); disc3(R, mx - 9, my - 6, 4, '#6A141C'); disc3(R, mx - 2, my + 11, 3, '#6A141C');
    for (i = 0; i < 40; i++) R(mx - 40 + hash(i, 1, 5) * 66, 14 * T + 4 + i, 6 + hash(i, 2, 6) * 18, 1, i % 3 ? '#1C0810' : '#2C0C14');
    /* chapel and choir: the violet circle the singers keep */
    ringDots(R, 55 * T, 16 * T, 40, VIO2, 48); ringDots(R, 55 * T, 16 * T, 26, '#1E1636', 30);
    var cx = 34 * T, cy = 16 * T; ringDots(R, cx, cy, 120, VIO2, 150); ringDots(R, cx, cy, 112, '#1E1636', 120); ringDots(R, cx, cy, 44, '#1E1636', 60);
    for (i = 0; i < 6; i++) { var a = i / 6 * Math.PI * 2 - Math.PI / 2, b = (i + 2) / 6 * Math.PI * 2 - Math.PI / 2; for (k = 0; k < 100; k += 2) R(cx + (Math.cos(a) + (Math.cos(b) - Math.cos(a)) * k / 100) * 112, cy + (Math.sin(a) + (Math.sin(b) - Math.sin(a)) * k / 100) * 112, 1, 1, '#1C1532'); }
    [[24, 9], [33, 8], [42, 9]].forEach(function (p) { var px = p[0] * T + 8, py = p[1] * T + 20; R(px - 18, py, 36, 6, '#241C34'); R(px - 18, py, 36, 1, BONE3); R(px - 22, py + 6, 44, 4, '#16101F'); });
    /* library: a rug between the shelves */
    R(108 * T, 44 * T, 20 * T, 2, '#2E1016'); R(108 * T, 50 * T, 20 * T, 2, '#2E1016'); for (i = 108; i < 128; i++) { R(i * T + 6, 44 * T + 5, 4, 2, '#261018'); R(i * T + 6, 50 * T - 6, 4, 2, '#261018'); }
  }
  function disc3(R, cx, cy, r, c) { for (var y = -r; y <= r; y++) { var w = Math.floor(Math.sqrt(r * r - y * y)); R(cx - w, cy + y, w * 2 + 1, 1, c); } }

  var baked: any = null;
  function bake(room) {
    if (baked) return baked;
    var W = room.w, H = room.h, grid = room.grid, cv = document.createElement('canvas'); cv.width = W * T; cv.height = H * T;
    var g = cv.getContext && cv.getContext('2d'); baked = cv; if (!g) return cv;
    function R(x, y, w, h, c) { g!.fillStyle = c; g!.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
    function wall(a, b) { return a < 0 || b < 0 || a >= W || b >= H || grid[b].charAt(a) === '#'; }
    function solidWall(a, b) { return wall(a, b) && chamber(a, b) < 0; }
    var x, y;
    R(0, 0, W * T, H * T, VOID);
    beyond(R, wall, W, H);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (!wall(x, y) || chamber(x, y) >= 0) floor(R, zone(x, y), x, y);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (solidWall(x, y)) wallCell(R, wall, x, y);
    dress(R);
    /* shadow under every north wall and along the west */
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (!wall(x, y)) { if (solidWall(x, y - 1)) { R(x * T, y * T, T, 3, 'rgba(0,0,0,0.75)'); R(x * T, y * T + 3, T, 3, 'rgba(0,0,0,0.4)'); } if (solidWall(x - 1, y)) R(x * T, y * T, 3, T, 'rgba(0,0,0,0.6)'); }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (wall(x, y) && chamber(x, y) >= 0 && !(x >= 72 && x <= 75 && y >= 45 && y <= 48)) thing(R, zone(x, y), x, y, wall);
    for (y = 45; y <= 48; y++) for (x = 72; x <= 75; x++) thing(R, 'tower', x, y, wall);
    /* the windows, clock and choir as they sleep: the live ones are painted over these */
    var spec = G.specs.b_ramparts;
    (spec ? spec.chambers : []).forEach(function (ch) {
      (ch.foes || []).forEach(function (f) {
        if (f.k !== 'prop' || f.look === 'singer') return;
        var px = (f.x + 0.5) * T, py = (f.y + 0.5) * T;
        art[f.look].draw(function (ax, ay, w, h, c) { R(px + ax, py + ay, w, h, c); }, 0, 'idle', 0, f.tone);
      });
    });
    return cv;
  }

  KK.kind('rampfloor', {
    interactive: function () { return false; }, floor: true, width: function () { return 0; },
    draw: function (g, e, d) {
      var room = d.room && d.room.grid ? d.room : d.api && d.api.room; if (!room || !room.grid) return;
      var S = d.S || 1, ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S), t = NEU.engineLook && NEU.engineLook.reduced ? 0 : (d.now || 0), i;
      function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, w * S, h * S); }
      var cv = bake(room); g.imageSmoothingEnabled = false; g.drawImage(cv, ox, oy, cv.width * S, cv.height * S);
      /* petals off the moon, dust in the window light, the choir's three candles */
      for (i = 0; i < 46; i++) { var py = (hash(i, 9, 1) * 320 + Math.floor(t / 90) * (1 + (i & 1))) % 320, px = hash(i, 9, 2) * 620 + Math.sin(Math.floor(t / 180) + i) * 6; R(65 * T + px, 6 * T + py, 2, 1, i % 4 ? BLOOD : '#C23440'); }
      for (i = 0; i < 42; i++) { var w = (i % 7) * 5 + 20, q = (hash(i, 3, 7) * 64 + Math.floor(t / 260)) % 64; R(w * T + 2 + hash(i, 4, 8) * 12, 41 * T + q, 1, 1, i % 2 ? '#6E5A68' : '#8C7A5A'); }
      for (i = 0; i < 24; i++) { var a = i / 24 * Math.PI * 2, fx = 34 * T + Math.cos(a) * 128, fy = 16 * T + Math.sin(a) * 128, f = (Math.floor(t / 120) + i) % 3; R(fx, fy, 2, 4, BONE3); R(fx, fy - 2 - (f === 0 ? 1 : 0), 2, 2 + (f === 0 ? 1 : 0), f === 1 ? BONE : GOLD); }
    },
    drawPixi: function (root, e, d) {
      KK.all.rampfloor.draw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    }
  });
})();
