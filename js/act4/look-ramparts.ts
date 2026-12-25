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
  /* ── what fires a beam in the castle always stands or flies there ── */
  /* the gallery's stone knight, awake: its eyes and the runes on its sword light up */
  art.knight = { size: 76, turn: false, n: 3, beat: 7, draw: function (R, a, st, f, tone) {
    var c = TONE[tone] || tone, kit = NEU.castleKit, hot = st === 'fire', on = st !== 'idle', i, dy = 14; if (!kit) return;
    var p = kit.STONE;
    R(-13, dy - 2, 26, 7, VOID); R(-12, dy - 2, 24, 6, p[3]); R(-12, dy - 2, 24, 1, p[5]); R(-10, dy - 9, 20, 8, VOID); R(-9, dy - 9, 18, 7, p[4]); R(-9, dy - 9, 18, 1, p[6]); R(7, dy - 8, 2, 6, p[2]);
    for (i = -7; i < 8; i += 5) R(i, dy - 6, 3, 3, on ? c : p[2]);
    kit.knight(R, null, p, dy - 45);
    if (!on) { R(-4, dy - 36, 3, 1, VOID); R(1, dy - 36, 3, 1, VOID); return; }
    R(-5, dy - 37, 4, 2, c); R(1, dy - 37, 4, 2, c); R(-4, dy - 37, 2, 1, BONE); R(2, dy - 37, 2, 1, BONE);
    for (i = 0; i < (hot ? 5 : 1 + f); i++) R(-1, dy - 15 - i * 3, 2, 2, hot ? BONE : c);
    if (hot) { R(-3, dy - 30, 6, 3, c); R(-2, dy - 30, 4, 2, BONE); for (i = 0; i < 3; i++) R(-12 + ((i * 9 + f * 5) % 24), dy - 14 - ((i * 11 + f * 7) % 26), 1, 2, c); }
  } };
  /* a standing stone cut with runes; the ones that were not there a moment ago come up through the floor */
  art.monolith = { size: 84, turn: false, n: 4, beat: 4, draw: function (R, a, st, f, tone) {
    var c = TONE[tone] || tone, up = st === 'rise' ? [8, 20, 31, 38][f] : st === 'sink' ? [30, 20, 10, 3][f] : 40, hot = st === 'fire', on = st === 'aim' || hot, y, w, i, base = 14;
    R(-13, base - 1, 26, 5, VOID); R(-12, base - 1, 24, 3, '#3E3850'); R(-12, base - 1, 24, 1, '#706880');
    if (up < 40) for (i = 0; i < 6; i++) R(-14 + i * 5 + (f & 1), base - 3 - ((i * 5 + f * 3) % 6), 3, 2, '#565069');   /* it breaks the flags */
    for (y = 0; y < up; y++) {
      var k = up - 1 - y; w = k < 5 ? 2 + k : 6 + Math.round((k - 5) / 12);   /* k: rows from the tip */
      R(-w - 1, base - 1 - y, w * 2 + 2, 1, VOID); R(-w, base - 1 - y, w * 2, 1, '#2A2538'); R(-w, base - 1 - y, Math.max(1, w - 1), 1, '#3E3850'); R(-w, base - 1 - y, 1, 1, '#938AA0'); R(w - 2, base - 1 - y, 2, 1, '#17131F');
    }
    R(-1, base - up, 2, 1, '#B9B0BC');
    var runes = [[0, 2, 2, 5, 0, 0, 5, 1], [-3, 0, 2, 5, -1, 2, 3, 1], [-2, 0, 5, 1, 0, 0, 1, 5], [-3, 3, 6, 1, 1, 0, 1, 5]];
    for (i = 0; i < 4; i++) { y = base - up + 10 + i * 8; if (y > base - 6) break; var q = runes[i], lit = on && (hot || i >= 3 - f); [0, 4].forEach(function (o) { R(q[o], y + q[o + 1], q[o + 2], q[o + 3], lit ? (hot ? BONE : c) : '#17131F'); }); }
    if (hot) { R(-3, base - up - 3, 6, 2, c); R(-1, base - up - 5 - (f & 1), 2, 4, BONE); }
  } };
  /* the pen that writes in fire: a long feather over an open page */
  art.quill = { size: 48, n: 4, beat: 3, draw: function (R, a, st, f, tone) {
    var d = Math.cos(a) < 0 ? -1 : 1, i, w;
    function P(x, y, w, h, c) { R(d > 0 ? x : -x - w, y, w, h, c); }
    for (i = 0; i < 22; i++) { w = i < 5 ? 2 : i < 17 ? 6 - Math.abs(i - 11) * 0.4 : 3; P(-i * 0.9 - w / 2 + (f & 1), 6 - i, w + 2, 1, VOID); P(-i * 0.9 - w / 2 + 1 + (f & 1), 6 - i, w, 1, i & 3 ? '#8E1F22' : '#C23440'); P(-i * 0.9 + 1 + (f & 1), 6 - i, 1, 1, BONE); }
    P(1, 7, 3, 5, VOID); P(2, 7, 1, 4, BONE2); disc(R, 5, TONE[tone] || tone, d * 3, 12); disc(R, 3, '#FFC27A', d * 3, 12); P(2, 11, 2, 2, BONE);
    for (i = 0; i < 4; i++) P(-4 - ((i * 5 + f * 4) % 14), 12 + ((i + f) & 1) * 2, 2, 1, i & 1 ? '#F28A2E' : BLOOD);
  } };
  /* what the pen leaves: a page on the floor, and the line that burns out of it */
  art.page = { size: 40, n: 4, beat: 4, turn: false, draw: function (R, a, st, f, tone) {
    var c = TONE[tone] || tone, hot = st === 'fire', k = st === 'rise' ? 4 + f * 2 : st === 'sink' ? 9 - f * 3 : 10, i;
    if (k < 1) return; R(-k - 1, -7, k * 2 + 2, 15, VOID); R(-k, -6, k * 2, 13, hot ? '#6E3A2A' : BONE2); R(-k, -6, k * 2, 1, BONE);
    for (i = 0; i < 4; i++) R(-k + 2, -4 + i * 3, Math.max(1, k * 2 - 5 - (i * 3 % 5)), 1, i <= f || hot ? c : BONE3);
    if (st !== 'rise') for (i = 0; i < 6; i++) { var x = -k + ((i * 7 + f * 3) % (k * 2)), h = (hot ? 7 : 3) + ((i + f) % 3) * 2; R(x, -5 - h, 2, h, i & 1 ? '#F28A2E' : c); if (hot) R(x, -4 - (h >> 1), 1, h >> 1, '#FFC27A'); }
  } };
  /* a pair of these carries the wire: an iron lamp on bat's wings */
  art.lantern = { size: 56, turn: false, n: 4, beat: 5, draw: function (R, a, st, f, tone) {
    var c = TONE[tone] || tone, flap = [-7, -2, 5, 0][f], hot = st === 'fire', i, s, y;
    for (s = -1; s <= 1; s += 2) for (i = 0; i < 17; i++) {
      y = -7 + Math.round(flap * Math.sin(i / 17 * 2.2)) - (i < 6 ? i >> 1 : 3 - ((i - 6) >> 2)); var deep = 8 - Math.abs(i - 6) * 0.45 - (i % 6 === 5 ? 3 : 0);
      R(s * (5 + i) - (s < 0 ? 1 : 0), y - 1, 1, Math.max(2, deep) + 2, VOID); R(s * (5 + i) - (s < 0 ? 1 : 0), y, 1, Math.max(1, deep), i % 6 === 0 ? '#5A3448' : '#2E1A2C'); R(s * (5 + i) - (s < 0 ? 1 : 0), y, 1, 1, '#8A5A6A');
    }
    R(-2, -15, 4, 3, VOID); R(-1, -14, 2, 2, '#9A9CAC'); R(-6, -12, 12, 4, VOID); R(-5, -12, 10, 3, '#4C4A5E'); R(-5, -12, 10, 1, '#9A9CAC');
    R(-7, -8, 14, 16, VOID); R(-6, -8, 12, 15, hot ? c : '#241626'); R(-4, -5, 8, 10, c); R(-2, -3 + (f & 1), 4, 6, BONE); if (!hot) R(-4, -5, 8, 2, '#5B2A3A');
    R(-6, -8, 1, 15, '#9A9CAC'); R(5, -8, 1, 15, '#322F42'); R(-1, -8, 1, 15, '#4C4A5E'); R(-7, 7, 14, 4, VOID); R(-6, 7, 12, 2, '#6E6E84'); R(-6, 7, 12, 1, '#C8CCD6'); R(-1, 11, 2, 3, '#6E6E84');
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

  /* ── the baked room: the castle's own flags, walls and furniture (look-castle.ts), one style a zone ── */
  function hash(x, y, s) { var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  /* id, x0, y0, x1, y1, floor, walls */
  var ZONES: any[] = [
    ['r_stair', 0, 38, 16, 59, 'court', 'STONE'], ['r_nave', 17, 36, 52, 59, 'court', 'STONE'], ['r_sacristy', 53, 38, 59, 53, 'court', 'STONE'], ['r_tower', 60, 34, 87, 59, 'gallery', 'COLD'], ['r_weights', 88, 38, 95, 59, 'gallery', 'COLD'],
    ['r_library', 96, 35, 147, 59, 'wood', 'STONE'], ['r_landing', 120, 26, 147, 34, 'court', 'STONE'], ['r_bones', 104, 0, 147, 25, 'crypt', 'CRYPT'], ['r_roses', 64, 0, 103, 25, 'cloister', 'COLD'], ['r_chapel', 50, 0, 63, 25, 'ash', 'ASH'], ['r_choir', 18, 0, 49, 25, 'ash', 'ASH'], ['r_head', 0, 0, 17, 25, 'court', 'STONE']];
  function ringDots(R, cx, cy, r, c, n) { for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; R(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2, c); } }
  function disc3(R, cx, cy, r, c) { for (var y = -r; y <= r; y++) { var w = Math.floor(Math.sqrt(r * r - y * y)); R(cx - w, cy + y, w * 2 + 1, 1, c); } }
  function skull(R, x, y, k) { R(x, y, 6, 4, BONE2); R(x + 1, y - 1, 4, 1, BONE); R(x + 1, y + 4, 4, 1, BONE3); R(x + 1, y + 1, 1, 2, VOID); R(x + 4, y + 1, 1, 2, VOID); if (k) R(x, y, 1, 4, BONE); }
  function each(at, x0, y0, x1, y1, ch, fn) { for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (at(x, y) === ch) fn(x, y); }
  var MOON = ['#A0BCF0', '#7C9CE0', '#8CACE8'], RED = ['#D87868', '#B85468', '#D89868'], VIOL = ['#8E6CE0', '#D070B4', '#A884E8'], AMB = ['#F0D8A8', '#D8A868', '#C89858'];
  function dress(K) {
    var D = K.dress;
    D.r_stair = function (R, g) { var B = 44 * T; [4, 9].forEach(function (t) { K.cloth(R, g, t * T + 1, B - 28, 14, 30, K.WINE, K.GOLD, true); }); K.pilaster(R, g, 3 * T + 4, B, K.STONE); K.pilaster(R, g, 10 * T + 12, B, K.STONE); K.crack(R, 5 * T, 50 * T, 40, 91, K.STONE[1], K.STONE[4]); K.cobweb(R, g, 3 * T, B, false); };
    D.r_nave = function (R, g) {
      var B = 41 * T, i, k;
      for (i = 0; i < 8; i++) K.pilaster(R, g, (17.9 + i * 5) * T, B, K.STONE);
      for (i = 0; i < 7; i++) K.moonPatch(g, (20 + i * 5) * T + 9, B + 14, 22, 78, 0.12, [RED, VIOL, AMB][i % 3], 0.34);
      for (i = 0; i < 6; i++) K.crack(R, (19 + i * 6) * T, (43 + (i * 5) % 9) * T, 34, 100 + i, K.STONE[1], K.STONE[4]);
      /* names cut in the floor of the side aisles */
      [[19, 52], [25, 52], [31, 43], [37, 43], [43, 52], [49, 43]].forEach(function (p, n) { K.ledger(R, p[0] * T, p[1] * T, n); });
      for (k = 0; k < 2; k++) { var sx = (k ? 40 : 28) * T, sy = (k ? 55 : 47) * T; K.ink(g, sx - 2, sy, 20, 3, '#0A0612', 0.4); }
      K.cobweb(R, g, 17 * T, B, false); K.cobweb(R, g, 53 * T, B, true);
    };
    D.r_sacristy = function (R, g) { K.cloth(R, g, 54 * T + 9, 42 * T - 28, 14, 28, K.PLUM, K.GOLD, false); K.cloth(R, g, 57 * T - 7, 42 * T - 28, 14, 28, K.PLUM, K.GOLD, false); };
    D.r_tower = function (R, g) {
      var i, k, B = 37 * T, C = 74 * T, M = 47 * T, IR = K.IRON, GD = K.GOLD;
      [66, 81].forEach(function (t) { K.lancet(R, t * T, B, 12, 18, K.COLD, K.glass.moon); K.moonPatch(g, t * T + 4, B + 9, 16, 56, 0.3, MOON, 0.4); });
      [64.6, 69, 78.5, 83].forEach(function (t) { K.pilaster(R, g, t * T, B, K.COLD); });
      for (i = -2; i < 3; i++) K.arrowSlit(R, C + i * 26, B, K.COLD);
      /* the dial: a brass band let into the floor, a tooth for each minute, a ray for each hour */
      K.field(R, C - 240, M - 166, 480, 332, function (px, py) {
        var q = Math.hypot((px - C) / 200, (py - M) / 136), a = Math.atan2((py - M) / 136, (px - C) / 200) / Math.PI * 30 + 30, m = a % 1;
        if (q > 1.1 && q < 1.125) return GD[3]; if (q > 1.125 && q < 1.135) return GD[1]; if (q > 0.85 && q < 0.87) return GD[2];
        if (q >= 0.87 && q <= 1.1 && (m < 0.1 || m > 0.9)) return Math.round(a) % 5 ? K.COLD[2] : null;
        if (q > 0.4 && q < 0.82) { var h = (a / 5) % 1; if (h < 0.018 || h > 0.982) return K.COLD[2]; }
        return q > 0.36 && q < 0.375 ? GD[2] : null;
      });
      /* the drum the hands turn on */
      var X = 72 * T, Y = 45 * T; K.ink(g, X - 6, Y + 60, 76, 8, '#0A0612', 0.5);
      disc3(R, C, M + 4, 33, IR[0]); disc3(R, C, M, 32, IR[2]); disc3(R, C, M, 30, IR[3]); disc3(R, C - 1, M - 2, 28, IR[4]); disc3(R, C, M, 26, IR[1]);
      for (i = 0; i < 12; i++) { k = i / 12 * Math.PI * 2; R(C + Math.cos(k) * 29 - 1, M + Math.sin(k) * 29 - 1, 3, 3, GD[i % 3 ? 3 : 5]); }
      K.crack(R, 63 * T, 52 * T, 40, 121, K.COLD[1], K.COLD[4]); K.crack(R, 82 * T, 41 * T, 36, 122, K.COLD[1], K.COLD[4]);
    };
    D.r_weights = function (R, g) {
      /* the tower's weights hang down this wall on their chains */
      [90, 92, 93.4].forEach(function (t, n) { var X = t * T + 6, len = [10, 16, 7][n], B = 42 * T, i; for (i = 0; i < len; i += 3) { R(X, B - 30 + i, 2, 2, K.IRON[i % 6 ? 3 : 5]); } R(X - 4, B - 30 + len, 10, 12, K.IRON[0]); R(X - 3, B - 30 + len, 8, 11, K.GOLD[3]); R(X - 3, B - 30 + len, 2, 11, K.GOLD[5]); R(X + 3, B - 30 + len, 2, 11, K.GOLD[1]); R(X - 3, B - 28 + len, 8, 1, K.GOLD[1]); });
    };
    D.r_library = function (R, g, ax, ay, room, at) {
      var B = 37 * T, i;
      [[96, 2.2], [100, 3.9], [104.5, 3.4], [109, 1.8], [112.2, 3.8], [117, 3.8], [122.2, 2.6], [131.4, 3], [134.6, 1.3]].forEach(function (s) { K.shelfFace(R, s[0] * T, B - 29, s[1] * T | 0, 30, 3); K.ink(g, s[0] * T, B + 1, s[1] * T, 2, '#0A0612', 0.5); });
      K.ladder(R, g, 101 * T, B - 32, B + 5); K.ladder(R, g, 118 * T, B - 32, B + 5);
      K.rug(R, g, 125 * T, 45 * T + 2, 112, 56, K.PLUM, K.WINE); K.rug(R, g, 100 * T, 46 * T + 2, 128, 40, K.WINE, K.PLUM);
      K.presses(R, g, 96, 37, 135, 55, at);
      for (i = 0; i < 26; i++) { var x = (97 + hash(i, 1, 50) * 37) | 0, y = (38 + hash(i, 2, 51) * 17) | 0; if (at(x, y) === '.') { R(x * T + 4, y * T + 6 + (i % 5), 6, 4, '#CDBF9C'); R(x * T + 4, y * T + 6 + (i % 5), 6, 1, '#EFE6D0'); R(x * T + 5, y * T + 8 + (i % 5), 3, 1, '#8A7E74'); } }   /* torn pages */
      K.cobweb(R, g, 96 * T, B, false); K.cobweb(R, g, 136 * T, B, true);
    };
    D.r_landing = function (R, g) { var B = 28 * T; K.cloth(R, g, 124 * T + 9, B - 28, 14, 30, K.WINE, K.GOLD, true); K.cloth(R, g, 132 * T + 9, B - 28, 14, 30, K.WINE, K.GOLD, true); K.crack(R, 128 * T, 32 * T, 40, 131, K.STONE[1], K.STONE[4]); };
    D.r_bones = function (R, g, ax, ay, room, at) {
      var B = 7 * T, i, x, y;
      for (i = 0; i < 13; i++) K.niche(R, g, (113.4 + i * 2.25) * T, B, K.CRYPT, (i * 7) % 3);
      [[116, 17], [124, 21], [130, 8], [137, 15], [128, 23], [120, 15]].forEach(function (p, n) { K.ledger(R, p[0] * T, p[1] * T, n); });
      each(at, 104, 7, 142, 25, 'A', function (x, y) { if (at(x, y - 1) !== 'A') K.coffin(R, g, x * T, y * T); });
      /* the well of skulls: three hundred years of the castle's dead, stacked round a hole */
      var cx = 127 * T + 8, cy = 16 * T + 8; K.ink(g, cx - 34, cy + 20, 68, 8, '#0A0612', 0.5);
      disc3(R, cx, cy + 3, 31, K.CRYPT[0]); disc3(R, cx, cy, 30, K.CRYPT[3]); disc3(R, cx, cy - 1, 28, K.CRYPT[5]); disc3(R, cx, cy, 26, K.CRYPT[1]);
      for (var ring = 0; ring < 3; ring++) for (i = 0; i < 22 - ring * 5; i++) { var a = i / (22 - ring * 5) * Math.PI * 2 + ring, r = 26 - ring * 6; skull(R, Math.round(cx + Math.cos(a) * r) - 3, Math.round(cy + Math.sin(a) * r * 0.94) - 3, i & 1); }
      disc3(R, cx, cy, 9, VOID); disc3(R, cx, cy + 1, 7, '#1A0408');
      /* the bone store's shelves */
      each(at, 104, 11, 110, 19, '+', function (x, y) { var X = x * T, Y = y * T; R(X, Y - 8, T, 24, K.OAK[0]); R(X + 1, Y - 8, 14, 3, K.OAK[4]); R(X + 1, Y - 8, 14, 1, K.OAK[6]); R(X + 1, Y - 5, 14, 20, K.OAK[1]); for (var k = 0; k < 2; k++) { skull(R, X + 1, Y - 2 + k * 9, k); skull(R, X + 8, Y - 2 + k * 9, 1 - k); R(X + 1, Y + 4 + k * 9, 14, 1, K.OAK[4]); } });
      for (i = 0; i < 16; i++) { x = 112 + hash(i, 3, 61) * 30; y = 8 + hash(i, 4, 62) * 16; if (at(x | 0, y | 0) === '.') { R(x * T, y * T, 7, 2, BONE2); R(x * T - 1, y * T - 1, 2, 4, BONE2); R(x * T + 6, y * T - 1, 2, 4, BONE3); } }
      K.crack(R, 132 * T, 17 * T, 44, 141, K.CRYPT[0], K.CRYPT[4]); K.crack(R, 115 * T, 12 * T, 40, 142, K.CRYPT[0], K.CRYPT[4]); K.cobweb(R, g, 112 * T, B, false); K.cobweb(R, g, 143 * T, B, true);
    };
    D.r_roses = function (R, g, ax, ay, room, at) {
      var i, x, y, B = 5 * T, mx = 83 * T + 8, my = 2 * T + 2, GR = ['#10301C', '#1D5A30', '#2B7A40', '#429C56', '#6CC47C'];
      /* turf that has crept over the paving, thickest by the hedges */
      function near(px, py) { for (var r = 1; r < 3; r++) for (var k = 0; k < 8; k++) if (at((px + Math.cos(k * 0.785) * r * 13) >> 4, (py + Math.sin(k * 0.785) * r * 13) >> 4) === '+') return r; return 3; }
      K.field(R, 64 * T, B, 40 * T, 21 * T, function (px, py) {
        if (at(px >> 4, py >> 4) === '#') return null;
        var n = K.vn(px, py, 19, 81) + K.vn(px, py, 7, 82) * 0.3 - near(px, py) * 0.2; if (n < 0.42) return null;
        return n < 0.46 ? GR[0] : hash(px, py, 83) < 0.12 ? GR[4] : K.vn(px, py, 5, 84) > 0.55 ? GR[3] : GR[2];
      });
      /* the red moon, over the wall and in the pool */
      disc3(R, mx, my, 34, '#14070E'); disc3(R, mx, my, 28, '#2A0A12'); disc3(R, mx, my, 24, '#7A1A22'); disc3(R, mx - 3, my - 3, 20, '#A62A34'); disc3(R, mx + 7, my + 4, 5, '#7A1A22'); disc3(R, mx - 9, my - 6, 4, '#7A1A22'); disc3(R, mx - 2, my + 11, 3, '#7A1A22');
      for (i = 0; i < 4; i++) K.moonPatch(g, (68 + i * 10) * T, B + 6, 40, 110, 0.35, RED, 0.16);
      var X = 82 * T, Y = 14 * T; K.ink(g, X - 2, Y + 48, 68, 5, '#0A0612', 0.5);
      R(X - 3, Y - 4, 70, 54, K.COLD[0]); R(X - 2, Y - 4, 68, 52, K.COLD[4]); R(X - 2, Y - 4, 68, 1, K.COLD[6]); R(X - 2, Y + 42, 68, 6, K.COLD[3]); R(X - 2, Y + 42, 68, 1, K.COLD[5]); R(X + 3, Y + 1, 58, 38, K.COLD[1]); R(X + 5, Y + 3, 54, 35, '#140A14');
      disc3(R, X + 32, Y + 20, 14, '#5A141C'); disc3(R, X + 31, Y + 19, 11, '#8E2430'); for (i = 0; i < 12; i++) R(X + 7 + hash(i, 5, 85) * 44, Y + 5 + hash(i, 6, 86) * 30, 5, 1, i & 1 ? '#C8404C' : '#2A1420');
      /* box hedges with the roses still on them */
      each(at, 64, 5, 103, 25, '+', function (x, y) {
        if (x >= 82 && x <= 85 && y >= 14 && y <= 16) return;
        var X = x * T, Y = y * T, front = at(x, y + 1) !== '+', left = at(x - 1, y) !== '+', right = at(x + 1, y) !== '+', top = at(x, y - 1) !== '+', i;
        if (front) K.ink(g, X, Y + 16, T, 4, '#0A0612', 0.5);
        R(X, Y - 10, T, 26, GR[0]); R(X + (left ? 1 : 0), Y - 9, T - (left ? 1 : 0) - (right ? 1 : 0), front ? 13 : 25, GR[2]); if (front) R(X + (left ? 1 : 0), Y + 4, T - (left ? 1 : 0) - (right ? 1 : 0), 11, GR[1]);
        for (i = 0; i < 18; i++) { var hx = X + (hash(x, y, i) * 13 | 0), hy = Y - 9 + (hash(x, y, 40 + i) * 22 | 0); R(hx, hy, 3, 2, hy > Y + 4 && front ? GR[2] : i & 1 ? GR[3] : GR[4]); R(hx, hy + 2, 2, 1, GR[0]); }
        if (top) R(X, Y - 10, T, 1, GR[4]); if (left) R(X, Y - 8, 1, 22, GR[3]);
        for (i = 0; i < 3; i++) if (hash(x, y, 60 + i) > 0.35) { var rx = X + 1 + (hash(x, y, 70 + i) * 11 | 0), ry = Y - 7 + (hash(x, y, 80 + i) * 17 | 0); R(rx, ry, 5, 4, '#5A141C'); R(rx, ry, 4, 3, '#E03848'); R(rx + 1, ry, 2, 1, '#FF8A92'); R(rx + 2, ry + 1, 1, 1, '#5A141C'); }
      });
      for (i = 0; i < 240; i++) { x = 64 * T + hash(i, 3, 3) * 40 * T; y = B + hash(i, 4, 4) * 21 * T; if (at(x >> 4, y >> 4) === '.') R(x, y, 2, 1, i % 3 ? '#8E2430' : '#C8404C'); }
      [66, 70, 76, 80, 87, 91, 95, 100].forEach(function (t) { K.pilaster(R, g, t * T, B, K.COLD); });
    };
    D.r_chapel = function (R, g) { var B = 10 * T; K.lancet(R, 56 * T + 8, B, 14, 19, K.ASH, K.glass.blood); K.moonPatch(g, 56 * T + 10, B + 9, 18, 70, 0.1, RED, 0.36); K.cloth(R, g, 53 * T, B - 28, 16, 32, K.WINE, K.GOLD, true); K.cloth(R, g, 59 * T, B - 28, 16, 32, K.WINE, K.GOLD, true); K.crack(R, 54 * T, 18 * T, 40, 151, K.ASH[1], K.ASH[4]); };
    D.r_choir = function (R, g, ax, ay, room, at) {
      var B = 6 * T, i, k, cx = 34 * T, cy = 17 * T;
      [24.5, 33.5 + 0.5, 42.5].forEach(function (t, n) { K.lancet(R, t * T, B, 16, 20, K.ASH, [K.glass.blood, K.glass.witch, K.glass.amber][n]); K.moonPatch(g, t * T, B + 8, 20, 84, n - 1 ? (n - 1) * 0.18 : 0, [RED, VIOL, AMB][n], 0.4); });
      [20, 29, 38.4, 47].forEach(function (t) { K.cloth(R, g, t * T, B - 28, 16, 34, K.PLUM, K.GOLD, true); }); [18.4, 22.4, 27, 31.4, 36.6, 40.6, 45, 49].forEach(function (t) { K.pilaster(R, g, t * T, B, K.ASH); });
      /* the circle they keep: burnt into the ash, violet where it still holds */
      K.field(R, cx - 118, cy - 74, 236, 150, function (px, py) {
        var ux = (px - cx) / 112, uy = (py - cy) / 70, q = Math.hypot(ux, uy); if (at(px >> 4, py >> 4) === '_' || at(px >> 4, py >> 4) === 'd') return null;
        if (q > 0.965 && q < 1.0 || q > 0.9 && q < 0.915) return K.vn(px, py, 6, 90) > 0.66 ? null : '#6A4E9C';
        if (q < 0.9) for (var t = 0; t < 3; t++) { var a = t / 3 * Math.PI, dd = Math.abs(Math.cos(a) * ux + Math.sin(a) * uy); if (Math.abs(dd - 0.45) < 0.012) return '#4A3A74'; }
        return q < 0.965 && q > 0.915 && ((Math.atan2(uy, ux) * 9 + 60) % 1) < 0.3 ? '#4A3A74' : null;
      });
      each(at, 18, 12, 49, 24, '+', function (x, y) { var X = x * T, Y = y * T; K.ink(g, X, Y + 16, T, 2, '#0A0612', 0.5); R(X, Y - 12, T, 28, K.EBON[0]); R(X, Y - 11, T, 10, K.EBON[4]); R(X, Y - 12, T, 1, K.EBON[6]); R(X + 3, Y - 9, 10, 6, K.EBON[2]); R(X + 7, Y - 8, 2, 4, K.GOLD[4]); R(X, Y - 1, T, 6, K.EBON[5]); R(X, Y - 1, T, 1, K.EBON[6]); R(X, Y + 5, T, 9, K.EBON[2]); R(X + 2, Y + 6, 12, 1, K.EBON[4]); });
      K.crack(R, 22 * T, 22 * T, 50, 161, K.ASH[1], K.ASH[4]); K.crack(R, 42 * T, 18 * T, 44, 162, K.ASH[1], K.ASH[4]);
    };
    D.r_head = function (R, g) { var B = 10 * T; K.cloth(R, g, 4 * T + 6, B - 28, 16, 32, K.WINE, K.GOLD, true); K.cloth(R, g, 10 * T - 4, B - 28, 16, 32, K.WINE, K.GOLD, true); K.crack(R, 5 * T, 17 * T, 44, 171, K.STONE[1], K.STONE[4]); };
    ZONES.forEach(function (z) { K.floors[z[0]] = z[5]; K.walls[z[0]] = K[z[6]]; });
    /* where feet go: worn pale */
    K.routes.r_nave = [[0, 12, 36, 12]]; K.routes.r_library = [[0, 13, 13, 13], [13, 13, 15, 18], [15, 18, 20, 18], [16, 18, 17, 5], [17, 5, 27, 5], [27, 5, 32, 2]]; K.routes.r_roses = [[40, 16, 33, 3], [33, 3, 25, 13], [25, 13, 8, 22], [8, 22, 3, 16], [3, 16, 0, 16]]; K.routes.r_choir = [[0, 16, 32, 16]]; K.routes.r_tower = [[0, 14, 28, 14]]; K.routes.r_bones = [[25, 26, 24, 20], [18, 16, 0, 16]];
  }
  /* what the live machines leave when they sleep: windows, the dial's plates */
  function paint(R, g, room) {
    var K = NEU.castleKit; if (!K.dress.r_nave) dress(K);
    K.paint(R, g, { id: 'b_ramparts', grid: room.grid, w: room.w, h: room.h, areas: ZONES.map(function (z) { return { id: z[0], x0: z[1], y0: z[2], x1: z[3], y1: z[4] }; }) });
    var spec = G.specs.b_ramparts;
    (spec ? spec.chambers : []).forEach(function (ch) {
      (ch.foes || []).forEach(function (f) {
        if (f.k !== 'prop' || !/^(window|clock|hour)/.test(f.look)) return;
        var px = (f.x + 0.5) * T, py = (f.y + 0.5) * T;
        art[f.look].draw(function (ax, ay, w, h, c) { R(Math.round(px + ax), Math.round(py + ay), Math.round(w), Math.round(h), c); }, 0, 'idle', 0, f.tone);
      });
    });
  }

  KK.kind('rampfloor', {
    interactive: function () { return false; }, floor: true, width: function () { return 0; },
    draw: function (g, e, d) {
      var room = d.room && d.room.grid ? d.room : d.api && d.api.room; if (!room || !room.grid) return;
      var S = d.S || 1, ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S), t = NEU.engineLook && NEU.engineLook.reduced ? 0 : (d.now || 0), i;
      function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, w * S, h * S); }
      var A = NEU.roomArt; if (!A || !NEU.castleKit) return; A.drawPaint(g, e, d, A.roomPaint(room, paint));
      /* petals off the moon, dust in the window light, the choir's three candles */
      for (i = 0; i < 46; i++) { var py = (hash(i, 9, 1) * 320 + Math.floor(t / 90) * (1 + (i & 1))) % 320, px = hash(i, 9, 2) * 620 + Math.sin(Math.floor(t / 180) + i) * 6; R(65 * T + px, 6 * T + py, 2, 1, i % 4 ? BLOOD : '#C23440'); }
      for (i = 0; i < 42; i++) { var w = (i % 7) * 5 + 20, q = (hash(i, 3, 7) * 64 + Math.floor(t / 260)) % 64; R(w * T + 2 + hash(i, 4, 8) * 12, 41 * T + q, 1, 1, i % 2 ? '#B8A0B0' : '#D8C08A'); }
    },
    drawPixi: function (root, e, d) {
      KK.all.rampfloor.draw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    }
  });
})();
