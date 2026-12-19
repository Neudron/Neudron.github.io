/* look-home.js — the look of home (rooms-e.js, room e_home).
   ───────────────────────────────────────────────────────────────────
     homefloor  the whole house painted once at 1 px per world unit:
                wall tops, wallpaper faces, every floor, and every
                piece of furniture that never changes (the '+' cells).
                Before the house exists only your room is painted; the
                rest is the night outside it.
     homeprop   the few things that change or are pressed: doors, the
                television, the sofa, the desk, the clock, the lift,
                lamps (light only). `v` picks the look; a prop with
                `run` or `lines` is pressable and talks like an npc;
                `ask: flag` keeps it scenery until that flag is set.
     skins      book (the big books wedged in the den doorway, on the
                block kind; `tone` picks the cover).

   Static art is baked once; per frame is one blit plus a few rects.
   Reduced motion holds every overlay on its rest frame. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, RA = NEU.roomArt;
  if (!KK || !RA) return;

  var T = 16, GROUND = '#13101B', GROUND_LIP = '#1E1A2B';
  function flagged(f) { return !!(NEU.save && NEU.save.flagged && NEU.save.flagged(f)); }
  function open() { return flagged('home_open') || !!(NEU.quest && NEU.quest.has && NEU.quest.has('a4_home')); }
  function still() { return !!(NEU.engineLook && NEU.engineLook.reduced); }
  function hash(x, y) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }

  /* ── where each floor is ─────────────────────────────────────────── */
  var AREA = [
    /* x0, y0, x1, y1 (tiles, inclusive), floor, paper */
    [0, 0, 10, 7, 'oak', 'bed'], [11, 0, 22, 7, 'walnut', 'study'], [23, 0, 35, 7, 'concrete', 'shop'],
    [0, 8, 35, 11, 'honey', 'hall'], [0, 12, 20, 21, 'den', 'den'], [21, 12, 35, 21, 'checker', 'kitchen']
  ];
  function areaAt(x, y) {
    for (var i = 0; i < AREA.length; i++) {
      var a = AREA[i];
      if (x >= a[0] && x <= a[2] && y >= a[1] && y <= a[3]) return a;
    }
    return AREA[3];
  }
  var PAPER = {
    bed: ['#3E4A6A', '#46547A', '#2E3650', '#C8C0A0'],      /* base, stripe, skirting shadow, star */
    study: ['#24382E', '#2C4236', '#141E18', '#6A8A5A'],
    shop: ['#4A4A52', '#55555E', '#2A2A30', '#6A6A74'],
    hall: ['#8A6A52', '#96765C', '#4A3628', '#C8A878'],
    den: ['#6A4E48', '#765850', '#3A2826', '#B08A6A'],
    kitchen: ['#B8B2A4', '#CAC4B6', '#6A665C', '#8A867A']
  };
  var CAP = '#231B20', CAP_HI = '#3E3036';

  /* ── the bake ────────────────────────────────────────────────────── */
  var bakes = {};
  function grid() { return NEU.homeMap || null; }
  function bakeHouse(isOpen) {
    var key = isOpen ? 'open' : 'bed';
    if (bakes.hasOwnProperty(key)) return bakes[key];
    var map = grid();
    if (!map) return null;
    var W = map[0].length, H = map.length;
    var s = RA.sprite('home:' + key, W * T, H * T, 0, 0, function (R) { paintHouse(R, map, W, H); if (!isOpen) nightOutside(R, W, H, map); });
    bakes[key] = s;
    return s;
  }
  function wall(map, x, y) { return y < 0 || y >= map.length || x < 0 || x >= map[0].length || map[y].charAt(x) === '#'; }

  function paintHouse(R, map, W, H) {
    var x, y;
    /* 1. every wall is a dark top with a lit edge where it meets a floor */
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (!wall(map, x, y)) continue;
      var X = x * T, Y = y * T;
      R(X, Y, T, T, CAP);
      if (!wall(map, x - 1, y)) R(X, Y, 1, T, CAP_HI);
      if (!wall(map, x + 1, y)) R(X + T - 1, Y, 1, T, CAP_HI);
      if (!wall(map, x, y + 1)) R(X, Y + T - 1, T, 1, CAP_HI);
      if (!wall(map, x, y - 1)) R(X, Y, T, 2, CAP_HI);
    }
    /* 2. floors */
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (!wall(map, x, y)) floorCell(R, x, y, areaAt(x, y)[4]);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (!wall(map, x, y)) {
      if (wall(map, x, y - 1)) { R(x * T, y * T, T, 3, 'rgba(9,9,14,0.3)'); R(x * T, y * T + 3, T, 2, 'rgba(9,9,14,0.14)'); }
      if (wall(map, x - 1, y)) R(x * T, y * T, 2, T, 'rgba(9,9,14,0.2)');
      if (wall(map, x + 1, y)) R(x * T + T - 2, y * T, 2, T, 'rgba(9,9,14,0.2)');
    }
    rugs(R);
    moonShaft(R);
    /* 3. wall faces: a wall over a floor shows its paper, 24 px tall */
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (!wall(map, x, y) || wall(map, x, y + 1)) continue;
      face(R, x, y, PAPER[areaAt(x, y + 1)[5]], wall(map, x, y - 1));
    }
    jambs(R, map, W, H);
    furniture(R);
  }

  function floorCell(R, x, y, kind) {
    var X = x * T, Y = y * T, i, k;
    if (kind === 'checker') {
      for (i = 0; i < 4; i++) R(X + (i & 1) * 8, Y + (i >> 1) * 8, 8, 8, ((i & 1) ^ (i >> 1)) ? '#7E908C' : '#C4BCAA');
      R(X, Y + 15, T, 1, 'rgba(0,0,0,0.12)');
      return;
    }
    if (kind === 'concrete') {
      R(X, Y, T, T, '#56565A');
      if (!(x & 1)) R(X, Y, 1, T, '#48484C');
      if (!(y & 1)) R(X, Y, T, 1, '#48484C');
      k = hash(x, y);
      if (k > 0.8) R(X + (k * 10 | 0), Y + 5, 3, 1, '#4C4C50');
      if (k < 0.1) R(X + 4, Y + 6, 6, 4, '#4A4848');
      return;
    }
    /* planks: four boards a cell, joints staggered by row */
    var pal = kind === 'oak' ? ['#7A5A3E', '#86644A', '#5E4430']
      : kind === 'walnut' ? ['#3A2A22', '#42302A', '#261A16']
      : kind === 'den' ? ['#6E4E38', '#7A5840', '#4E3626']
      : ['#8E6440', '#9A6E48', '#6A4A30'];
    for (i = 0; i < 4; i++) {
      var by = Y + i * 4;
      k = hash(x * 3 + i, y * 7);
      R(X, by, T, 4, k > 0.5 ? pal[1] : pal[0]);
      R(X, by + 3, T, 1, pal[2]);
      var j = ((y * 4 + i) * 5) % 16;
      if (((x + i + y) % 3) === 0) { R(X + j, by, 1, 3, pal[2]); R(X + j + 1, by, 1, 3, 'rgba(255,225,190,0.08)'); }
      if (hash(x * 5 + i, y * 3 + 1) > 0.45) R(X + ((k * 977) | 0) % 9 + 1, by + 1, 5, 1, 'rgba(9,9,14,0.16)');   /* grain */
      if (hash(x * 3 + i, y * 5 + 2) > 0.6) R(X + ((k * 331) | 0) % 8 + 2, by + 2, 4, 1, 'rgba(255,225,190,0.07)');
    }
    if (hash(x * 13 + 7, y * 11) > 0.93) { R(X + 6, Y + 5, 3, 2, pal[2]); R(X + 7, Y + 5, 1, 1, pal[1]); }          /* a knot */
  }

  function rugs(R) {
    /* your room: a round-cornered blue rug */
    rug(R, 50, 66, 62, 28, '#3A4A7A', '#5A6A9A', '#C8B87A');
    /* the hall runner, end to end */
    rug(R, 20, 162, 538, 12, '#6A2A2E', '#8A3A3A', '#C89A5A');
    /* the den: the rug under the sofa */
    rug(R, 40, 246, 140, 66, '#4A5A4A', '#5A6E58', '#C8A86A');
  }
  function rug(R, x, y, w, h, base, inner, trim) {
    R(x + 1, y, w - 2, h, base); R(x, y + 1, w, h - 2, base);
    R(x + 3, y + 3, w - 6, h - 6, inner);
    R(x + 3, y + 2, w - 6, 1, trim); R(x + 3, y + h - 3, w - 6, 1, trim);
    R(x + 2, y + 3, 1, h - 6, trim); R(x + w - 3, y + 3, 1, h - 6, trim);
    for (var i = x + 2; i < x + w - 2; i += 4) { R(i, y - 1, 1, 1, trim); R(i, y + h, 1, 1, trim); }
    for (var wy = y + 5; wy < y + h - 5; wy += 4) { R(x + 4, wy, w - 8, 1, 'rgba(255,255,255,0.07)'); R(x + 4, wy + 1, w - 8, 1, 'rgba(9,9,14,0.13)'); }   /* the weave: courses */
    if (h >= 20 && w >= 40) {                                                    /* a diamond medallion */
      var mx = x + (w >> 1), my = y + (h >> 1);
      for (var dy = -6; dy <= 6; dy++) { var dw = 6 - Math.abs(dy); R(mx - dw, my + dy, dw * 2 + 1, 1, trim); if (Math.abs(dy) < 4) R(mx - dw + 2, my + dy, dw * 2 - 3, 1, base); }
      R(mx - 1, my - 1, 3, 3, trim);
    }
    R(x, y + h, w, 1, 'rgba(9,9,14,0.45)'); R(x + 1, y + h + 1, w - 2, 1, 'rgba(9,9,14,0.2)');
  }

  function face(R, x, y, p, tall) {
    var X = x * T, top = y * T - (tall ? 8 : 0), h = (y + 1) * T - top;
    R(X, top, T, h, p[0]);
    for (var i = 0; i < T; i += 4) R(X + i, top + 2, 2, h - 6, p[1]);
    if (p === PAPER.kitchen) {
      R(X, top, T, h, p[0]);
      for (var r = top + 2; r < top + h - 3; r += 5) R(X, r, T, 1, p[2]);
      R(X + ((y & 1) ? 7 : 15), top, 1, h - 3, p[2]);
    }
    if (p === PAPER.shop) {
      R(X, top, T, h, p[0]);
      for (var b = 0; b * 4 < h - 3; b++) { R(X, top + b * 4 + 3, T, 1, p[2]); R(X + ((b & 1) ? 4 : 12), top + b * 4, 1, 3, p[2]); }
    }
    if (p === PAPER.bed && hash(x, y) > 0.4) R(X + 6, top + 6 + (x % 3) * 4, 1, 1, p[3]);
    R(X, top, T, 2, CAP_HI);                         /* the cornice */
    if (p === PAPER.hall || p === PAPER.den) R(X, top + h - 9, T, 1, p[3]);  /* dado rail */
    R(X, top + h - 3, T, 3, p[2]);                   /* skirting */
    R(X, top + h - 3, T, 1, p[1]);
  }

  /* doorways: wooden jambs either side of every gap in a face */
  function jambs(R, map, W, H) {
    for (var y = 1; y < H; y++) for (var x = 1; x < W - 1; x++) {
      if (wall(map, x, y) || !wall(map, x - 1, y) || !wall(map, x + 1, y)) continue;
      if (!wall(map, x - 1, y - 1) && !wall(map, x, y - 1)) continue;
      R(x * T - 2, y * T - 8, 2, 24, '#5A3E2A'); R(x * T - 1, y * T - 8, 1, 24, '#7A5A3E');
      R((x + 1) * T, y * T - 8, 2, 24, '#5A3E2A'); R((x + 1) * T, y * T - 8, 1, 24, '#3A281C');
    }
  }

  /* the window's moonlight on the floorboards: a cool-lilac shaft, two panes either side of the mullion, stepped, slanting down-left */
  function moonShaft(R) {
    for (var y = 32; y < 96; y++) {
      var sh = (y - 32) >> 1, a = y < 48 ? 0.15 : y < 62 ? 0.11 : y < 76 ? 0.075 : 0.045;
      for (var pane = 0; pane < 2; pane++) {
        var x0 = (pane ? 81 : 67) - sh, x1 = (pane ? 93 : 79) - sh;
        R(x0, y, x1 - x0, 1, 'rgba(184,146,255,' + a + ')');
        R(x0 + 1, y, x1 - x0 - 2, 1, 'rgba(184,146,255,' + (a * 0.55) + ')');                  /* a brighter core */
      }
    }
  }

  /* ── furniture (all on '+' cells; px are world units) ───────────── */
  function shadow(R, x, y, w) { R(x, y, w, 1, 'rgba(9,9,14,0.6)'); R(x + 1, y + 1, w - 2, 2, 'rgba(9,9,14,0.42)'); R(x + 3, y + 3, w - 6, 2, 'rgba(9,9,14,0.2)'); }
  function furniture(R) {
    var i;
    /* YOUR ROOM. the bed, head to the wall */
    shadow(R, 16, 62, 32);
    R(16, 22, 32, 8, '#4A3020'); R(17, 23, 30, 2, '#6A4A30');                  /* headboard */
    R(17, 30, 30, 32, '#5A3A26');
    R(18, 30, 28, 9, '#D8D4C8'); R(20, 31, 11, 6, '#F0ECE0'); R(33, 31, 11, 6, '#F0ECE0');  /* pillows */
    R(18, 39, 28, 22, '#3A5A9A'); R(18, 39, 28, 2, '#5A7ABA');                /* the quilt */
    for (i = 0; i < 4; i++) R(18, 44 + i * 4, 28, 1, '#2E4A80');
    R(20, 42, 8, 1, '#7A9ADA'); R(32, 46, 10, 1, '#7A9ADA'); R(22, 51, 12, 1, '#6A8ADA'); R(36, 55, 8, 1, '#6A8ADA');   /* folds catch the moon */
    R(18, 58, 28, 3, '#2E4A80'); R(18, 60, 28, 1, '#09090E'); R(30, 39, 1, 21, '#2E4A80');
    R(21, 33, 8, 1, '#C8C4B8'); R(35, 33, 7, 1, '#C8C4B8'); R(18, 38, 28, 1, '#A8A498');   /* pillow dents, the turned-down sheet */
    R(19, 64, 4, 2, '#475A73'); R(24, 65, 4, 2, '#353B5D'); R(19, 66, 9, 1, 'rgba(9,9,14,0.5)');       /* slippers */
    /* the bedside table (its lamp's light is a prop) */
    shadow(R, 49, 47, 14);
    R(49, 34, 14, 13, '#5A3E2A'); R(49, 34, 14, 2, '#7A5A3E'); R(54, 40, 4, 1, '#C8A050');
    R(52, 24, 8, 6, '#E8C890'); R(51, 24, 10, 1, '#C8A070'); R(55, 30, 2, 4, '#3A2A20');
    /* the window: the street at night, a crescent moon, a few stars, curtains */
    R(65, 10, 30, 20, '#2A2028'); R(67, 12, 26, 15, '#141A30'); R(67, 12, 26, 3, '#1A1C3A'); R(67, 15, 26, 2, '#171C36');
    R(67, 21, 26, 6, '#1E2438'); R(70, 17, 5, 10, '#22283C'); R(79, 15, 7, 12, '#20263A');
    R(71, 18, 1, 1, '#FFD890'); R(81, 17, 2, 2, '#FFD890'); R(83, 20, 1, 1, '#B8A070');
    R(86, 14, 1, 1, '#8E6BD6'); R(87, 13, 2, 1, '#B892FF'); R(87, 14, 1, 1, '#B892FF'); R(86, 15, 1, 3, '#8E6BD6'); R(87, 15, 2, 1, '#B892FF'); R(87, 16, 1, 1, '#B892FF');
    R(87, 18, 2, 1, '#8E6BD6'); R(88, 13, 1, 1, '#F7EBF9'); R(90, 15, 1, 1, '#2A2A48');
    R(69, 13, 1, 1, '#E8E4F4'); R(73, 14, 1, 1, '#8C86A8'); R(76, 13, 1, 1, '#E8E4F4'); R(83, 13, 1, 1, '#B892FF'); R(91, 17, 1, 1, '#E8E4F4'); R(68, 16, 1, 1, '#8C86A8');
    R(79, 12, 2, 15, '#2A2028'); R(67, 19, 26, 1, '#2A2028'); R(64, 29, 32, 2, '#6A5A4A'); R(64, 29, 32, 1, '#8A7A66');
    R(67, 12, 3, 16, '#2F2A4B'); R(67, 12, 1, 16, '#4F3B68'); R(90, 12, 3, 16, '#2F2A4B'); R(92, 12, 1, 16, '#09090E');
    R(66, 29, 28, 1, 'rgba(184,146,255,0.45)');                                     /* moonlight on the sill */
    /* the desk under the console */
    shadow(R, 96, 47, 32);
    R(96, 33, 32, 8, '#6A4A30'); R(96, 33, 32, 2, '#8A6440'); R(97, 41, 3, 6, '#4A3020'); R(124, 41, 3, 6, '#4A3020');
    R(101, 41, 16, 4, '#5A3E28'); R(108, 42, 2, 1, '#C8A050');
    R(102, 35, 6, 3, '#2A2A30');                                               /* a pad, a cable */
    R(99, 29, 4, 4, '#C8C0A8'); R(99, 29, 4, 1, '#F0ECE0'); R(103, 30, 1, 2, '#C8C0A8');   /* a mug */
    R(105, 30, 7, 3, '#3A5A9A'); R(105, 30, 7, 1, '#5A7ABA'); R(106, 27, 6, 3, '#7A3A3A'); R(106, 27, 6, 1, '#9A5A5A');   /* books */
    R(123, 31, 2, 2, '#B892FF'); R(122, 35, 5, 1, '#09090E'); R(110, 36, 8, 1, '#3A2A20'); R(110, 37, 5, 1, '#5A3E28');  /* a lilac note, pencils, a cable */
    /* the wardrobe */
    shadow(R, 144, 47, 16);
    R(144, 8, 16, 39, '#4A3020'); R(145, 9, 14, 37, '#6A4A30'); R(151, 9, 2, 37, '#3A2418');
    R(149, 24, 1, 4, '#C8A050'); R(154, 24, 1, 4, '#C8A050'); R(144, 8, 16, 2, '#8A6440');
    R(146, 12, 5, 10, '#5A3E28'); R(153, 12, 5, 10, '#5A3E28'); R(146, 28, 5, 14, '#5A3E28'); R(153, 28, 5, 14, '#5A3E28'); R(144, 8, 1, 39, '#8A6440');

    /* THE STUDY. books to the ceiling */
    shadow(R, 176, 47, 32);
    R(176, 4, 32, 43, '#2A1A12'); R(177, 5, 30, 41, '#3A2418');
    for (var s = 0; s < 4; s++) {
      var sy = 7 + s * 10;
      for (var bx = 179; bx < 205;) {
        var bw = 2 + (hash(bx, s) * 3 | 0), bh = 6 + (hash(s, bx) * 3 | 0);
        R(bx, sy + 9 - bh, bw, bh, ['#5A2A2A', '#2A4A3A', '#4A4A6A', '#6A5A3A', '#3A3A3A'][(hash(bx * 2, s) * 5) | 0]);
        bx += bw + (hash(bx, s * 9) > 0.8 ? 2 : 0);
      }
      R(177, sy + 9, 30, 1, '#5A3A26');
    }
    /* his desk: the lamp, the note and the drawer are props */
    shadow(R, 240, 47, 48);
    R(240, 32, 48, 8, '#4A2E1E'); R(240, 32, 48, 2, '#6A442A'); R(240, 40, 48, 7, '#3A2216');
    R(242, 41, 12, 5, '#4A2E1E'); R(256, 41, 16, 5, '#4A2E1E');
    R(275, 34, 8, 4, '#C8C0A8'); R(276, 35, 6, 1, '#8A8478');                  /* papers */
    R(258, 33, 4, 2, '#1A1A1A');
    /* the filing cabinet */
    shadow(R, 336, 47, 16);
    R(336, 14, 16, 33, '#3A4038'); R(337, 15, 14, 31, '#4A5248');
    for (i = 0; i < 3; i++) { R(337, 25 + i * 10, 14, 1, '#2A3028'); R(342, 19 + i * 10, 4, 1, '#8A9488'); }

    /* THE WORKSHOP. the bench and its pegboard */
    R(462, 10, 68, 18, '#8A7050'); for (var py = 12; py < 26; py += 3) for (var px = 464; px < 528; px += 3) R(px, py, 1, 1, '#5A4630');
    R(470, 13, 2, 10, '#8A8A90'); R(468, 13, 6, 2, '#5A5A62');                 /* a hammer */
    R(480, 12, 1, 12, '#A8A8B0'); R(486, 14, 1, 8, '#C84A3A'); R(493, 14, 1, 8, '#C84A3A'); R(486, 14, 8, 1, '#C84A3A');
    R(500, 13, 10, 3, '#6A6A74'); R(504, 16, 2, 7, '#6A6A74'); R(516, 12, 4, 12, '#3A6A8A');
    shadow(R, 464, 47, 64);
    R(464, 30, 64, 9, '#7A5A38'); R(464, 30, 64, 2, '#9A7448'); R(466, 39, 4, 8, '#4A3420'); R(522, 39, 4, 8, '#4A3420');
    R(470, 41, 52, 2, '#4A3420');
    R(468, 32, 10, 3, '#8A8A90'); R(508, 31, 12, 4, '#3A3A40'); R(510, 30, 2, 1, '#C8C8D0');
    /* the shelves, side on */
    shadow(R, 544, 63, 16);
    R(544, 8, 2, 55, '#5A5A62'); R(558, 8, 2, 55, '#5A5A62');
    for (i = 0; i < 5; i++) {
      R(544, 14 + i * 11, 16, 2, '#7A7A84');
      R(547, 8 + i * 11, 5, 6, ['#8A6A3A', '#3A5A7A', '#7A3A3A', '#5A7A4A', '#6A6A6A'][i]);
      R(553, 10 + i * 11, 4, 4, '#4A4A50');
    }
    /* a crate by the door */
    shadow(R, 368, 111, 16);
    R(368, 98, 16, 13, '#7A5A34'); R(368, 98, 16, 2, '#9A7448'); R(368, 104, 16, 1, '#5A4024'); R(375, 98, 1, 13, '#5A4024');

    /* THE HALL. dad's coat on the stand */
    shadow(R, 18, 159, 12);
    R(23, 124, 2, 35, '#3A2618'); R(19, 126, 10, 2, '#3A2618'); R(19, 157, 10, 2, '#3A2618');
    R(18, 128, 12, 18, '#5A4A3A'); R(20, 128, 8, 3, '#4A3A2E'); R(23, 131, 2, 15, '#4A3A2E');
    /* photographs over the hall, in a cluster */
    R(127, 126, 8, 7, '#2A1E16'); R(128, 127, 6, 5, '#8AA0B8'); R(130, 129, 2, 3, '#5A4A3A');
    R(137, 124, 7, 9, '#2A1E16'); R(138, 125, 5, 7, '#C8B898'); R(139, 127, 3, 3, '#6A5A4A');
    R(130, 135, 10, 6, '#2A1E16'); R(131, 136, 8, 4, '#6A8A6A'); R(133, 137, 2, 2, '#C8C0B0');
    /* the hall table, the bowl, the phone */
    shadow(R, 352, 159, 16);
    R(352, 146, 16, 6, '#6A4A30'); R(352, 146, 16, 1, '#8A6440'); R(353, 152, 2, 7, '#4A3020'); R(365, 152, 2, 7, '#4A3020');
    R(355, 143, 6, 3, '#C8B8A0'); R(356, 144, 4, 1, '#8A7A6A'); R(362, 142, 4, 4, '#2A2A30'); R(363, 141, 2, 1, '#2A2A30');

    /* THE DEN. the bookcase */
    shadow(R, 16, 239, 32);
    R(16, 198, 32, 41, '#3A2418'); R(17, 199, 30, 39, '#4A3020');
    for (s = 0; s < 4; s++) {
      for (bx = 19; bx < 45;) {
        bw = 2 + (hash(bx + 50, s) * 3 | 0); bh = 5 + (hash(s, bx + 50) * 4 | 0);
        R(bx, 199 + s * 10 + 9 - bh, bw, bh, ['#7A3A3A', '#3A5A7A', '#8A7A4A', '#4A6A4A', '#5A4A6A', '#C8A050'][(hash(bx * 3, s) * 6) | 0]);
        bx += bw;
      }
      R(17, 208 + s * 10, 30, 1, '#6A4A30');
    }
    /* the standard lamp */
    R(165, 203, 6, 7, '#E8D0A0'); R(164, 210, 8, 1, '#C8A878'); R(167, 211, 2, 25, '#3A2A20'); R(164, 236, 8, 2, '#3A2A20');
    /* the plant */
    shadow(R, 322, 239, 12);
    R(324, 228, 8, 10, '#8A4A2E'); R(323, 228, 10, 2, '#A85A3A');
    R(326, 214, 4, 14, '#3A6A3A'); R(321, 218, 6, 6, '#4A7A44'); R(329, 212, 6, 8, '#4A7A44'); R(323, 209, 5, 6, '#5A8A50');
    /* the kitchen: cupboards over, counters under, a sink and a stove */
    R(352, 198, 144, 12, '#C8BCA0'); R(352, 198, 144, 1, '#E0D6BE');
    for (i = 0; i < 9; i++) { R(352 + i * 16, 198, 1, 12, '#9A8E76'); R(352 + i * 16 + 12, 203, 2, 1, '#6A6050'); }
    shadow(R, 352, 239, 144);
    R(352, 220, 144, 19, '#A89878'); R(352, 220, 144, 4, '#E0DCD0'); R(352, 224, 144, 1, '#8A7A60');
    for (i = 0; i < 9; i++) { R(352 + i * 16, 225, 1, 14, '#8A7A60'); R(352 + i * 16 + 7, 229, 2, 1, '#5A5040'); }
    R(380, 220, 18, 4, '#8A9AA8'); R(382, 221, 14, 2, '#5A6A78'); R(388, 214, 2, 6, '#A8B0B8');    /* sink */
    R(430, 220, 24, 4, '#2A2A2E');
    R(432, 221, 6, 2, '#4A4A50'); R(446, 221, 6, 2, '#4A4A50');                                  /* stove */
    R(458, 216, 8, 4, '#C84A3A'); R(457, 216, 10, 1, '#E86A5A');                                 /* a pan */
    /* the fridge */
    shadow(R, 528, 239, 32);
    R(528, 192, 32, 47, '#C8CCD0'); R(529, 193, 30, 45, '#E0E4E8'); R(529, 210, 30, 1, '#A8ACB0');
    R(555, 198, 2, 8, '#8A8E92'); R(555, 214, 2, 12, '#8A8E92');
    R(536, 216, 12, 10, '#F0E8D0'); R(538, 218, 2, 2, '#3A5A9A'); R(542, 219, 3, 3, '#C84A3A'); R(540, 223, 6, 1, '#2A2A2A');
    R(541, 214, 3, 2, '#E8A040');                                                                 /* the fish magnet */
  }

  /* the night outside your room, before the house exists: the engine's sky shows through every wall cell, and every cell
     you could stand on (not solid in the home tileset) gets flat ground, never stars. 'room' cells are your room (painted
     by paintHouse, left alone). The room is AREA[0]; its south wall's lower half belongs to the night. */
  function nightCell(map, solid, x, y) {
    var bed: any = AREA[0], ch = map[y].charAt(x);
    if (x <= bed[2] && y < bed[3]) return 'room';
    return solid.indexOf(ch) >= 0 && ch === '#' ? 'sky' : 'ground';   /* furniture is solid too but is floor, not void */
  }
  function homeSolid() {
    var ts = NEU.engine && NEU.engine.tilesets && NEU.engine.tilesets().home;
    return (ts && ts.solid) || '#';
  }
  /* the yard: the night garden every walkable cell outside your room becomes. Home ramp 0-5, woods teal for the grass, lilac sparingly. */
  var G0 = '#09090E', G1 = '#191928', G2 = '#262643', G3 = '#353B5D', G4 = '#475A73', G5 = '#5C7B88';
  var HEDGE = '#162433', HEDGE_HI = '#1F3547', GRASS = '#1E4142', GRASS_HI = '#2A5C4D', LAWN = '#12222A', LAWN2 = '#16292F';
  var LANT = '#F3D2A8', LILAC = '#B892FF', LILAC_RIM = '#8E6BD6', LILAC_GL = '#F7EBF9';
  var INK = 'rgba(9,9,14,0.4)', INK2 = 'rgba(9,9,14,0.2)';
  /* a doorway column (the gap in a double wall) gets the cobbled path */
  function pathCell(x, y) { return (x === 5 && y >= 7 && y <= 11) || ((x === 12 || x === 16 || x === 28) && (y === 7 || y === 8 || y === 12 || y === 13)) || (x === 12 && y === 11) || (x === 16 && y === 9) || (x === 28 && y === 9); }
  function flags(R, X, Y, x, y, c0, c1, hi) {
    var r, c, sx, sw, sx0, k, col;
    R(X, Y, T, T, G1);
    for (r = 0; r < 2; r++) for (c = -1; c < 2; c++) {
      sx = X + c * 8 + (((x + y + r) & 1) ? 4 : 0); sx0 = Math.max(sx, X); sw = Math.min(sx + 7, X + T) - sx0;
      if (sw <= 0) continue;
      k = hash(x * 5 + c + r * 3, y * 7 + r);
      col = k > 0.5 ? c1 : c0;
      R(sx0, Y + r * 8, sw, 7, col);
      if (k > 0.3) R(sx0, Y + r * 8, sw, 1, hi);
      if (k < 0.2 && sw > 4) R(sx0 + 2, Y + r * 8 + 3, 2, 1, G1);       /* a crack */
    }
  }
  function tuft(R, tx, ty) { R(tx, ty, 1, 3, GRASS); R(tx + 1, ty - 1, 1, 4, GRASS); R(tx + 2, ty, 1, 3, GRASS); R(tx + 1, ty - 1, 1, 1, GRASS_HI); R(tx + 2, ty, 1, 1, GRASS_HI); }
  function bloom(R, bx, by) {
    R(bx, by, 1, 4, GRASS); R(bx + 1, by + 2, 2, 1, GRASS);
    R(bx - 1, by - 1, 3, 1, LILAC); R(bx, by - 2, 1, 3, LILAC); R(bx, by - 1, 1, 1, LILAC_GL); R(bx - 1, by, 1, 1, LILAC_RIM);
  }
  function yardCell(R, map, solid, x, y, H) {
    var X = x * T, Y = y * T, kind = areaAt(x, y)[4], ch = map[y].charAt(x), k = hash(x, y), i;
    var sky = function (dx, dy) { return y + dy < 0 || y + dy >= H || nightCell(map, solid, x + dx, y + dy) === 'sky'; };
    var hedge = function (dx, dy) { var c = map[y + dy] && map[y + dy].charAt(x + dx); return !!c && c !== '#' && solid.indexOf(c) >= 0; };
    if (solid.indexOf(ch) >= 0 && ch !== '#') {                                    /* furniture, outside your room: a clipped hedge block */
      R(X, Y, T, T, HEDGE);
      for (i = 0; i < 7; i++) R(X + ((hash(x * 9 + i, y) * 12) | 0), Y + 2 + ((hash(x, y * 9 + i) * 11) | 0), 4, 2, HEDGE_HI);
      for (i = 0; i < 4; i++) R(X + ((hash(x * 5 + i, y + 3) * 12) | 0), Y + 3 + ((hash(x + 4, y * 5 + i) * 10) | 0), 3, 1, G0);
      R(X, Y + T - 2, T, 2, G1);
      if (!hedge(0, -1)) { R(X, Y, T, 2, HEDGE_HI); for (i = 0; i < T; i += 3) if (hash(x * 16 + i, y) > 0.35) R(X + i, Y, 3, 1, G4); }
      if (!hedge(-1, 0)) R(X, Y, 1, T, G1);
      if (!hedge(1, 0)) R(X + T - 1, Y, 1, T, G1);
      return;
    }
    if (pathCell(x, y)) flags(R, X, Y, x, y, G3, G4, G5);                          /* the cobbled path: lighter, stepped */
    else if (kind === 'honey' || kind === 'checker') flags(R, X, Y, x, y, G2, G3, G4);
    else if (kind === 'concrete') {
      R(X, Y, T, T, G1);
      for (i = 0; i < 9; i++) R(X + ((hash(x * 7 + i, y) * 14) | 0), Y + ((hash(x, y * 7 + i) * 14) | 0), 2, 2, i % 3 ? G2 : G3);
    } else {
      R(X, Y, T, T, k > 0.5 ? LAWN : LAWN2);
      for (i = 0; i < 5; i++) R(X + ((hash(x * 3 + i, y + 8) * 13) | 0), Y + 2 + ((hash(x + 8, y * 3 + i) * 11) | 0), 2, 2, i & 1 ? GRASS : LAWN2);
    }
    if (!pathCell(x, y)) {
      if (k > 0.82) tuft(R, X + 2 + ((k * 977) | 0) % 11, Y + 6 + ((k * 331) | 0) % 6);
      if (hash(x * 3.1, y * 7.7) > 0.945) bloom(R, X + 3 + ((k * 563) | 0) % 9, Y + 6 + ((k * 211) | 0) % 5);
    }
    if (sky(0, -1) && !pathCell(x, y)) {                                              /* the hedge that edges the garden, facing the sky */
      R(X, Y, T, 6, HEDGE);
      for (i = 0; i < T; i += 8) {
        var hh = hash(x * 7 + i, y * 13) > 0.45 ? 7 : 5;
        R(X + i, Y, 8, hh, HEDGE);
        R(X + i, Y + hh - 2, 8, 2, G1);
        R(X + i, Y + hh, 8, 2, INK);
        if (hash(x * 5 + i, y * 3) > 0.35) R(X + i + 2, Y + 1, 4, 2, HEDGE_HI);
      }
      R(X, Y + 7, T, 2, INK2);
    }
    if (sky(0, 1)) {                                                                   /* stepped opaque stone/moss terrace lip (4px slabs) */
      for (i = 0; i < T; i += 4) {
        var lk = hash(x * 4 + (i >> 2), y * 11 + 3), lh = lk > 0.58 ? 4 : 2;
        if (lk > 0.68) {
          R(X + i, Y + T - lh, 4, lh, GRASS);
          if (lh >= 4) R(X + i, Y + T - lh, 4, 2, GRASS_HI);
        } else {
          R(X + i, Y + T - lh, 4, lh, lk > 0.38 ? G3 : G2);
          if (lh >= 4) R(X + i, Y + T - 2, 4, 2, G1);
        }
      }
    }
    if (sky(-1, 0)) {                                                                  /* stepped opaque west stone/moss edge (4px courses) */
      for (i = 0; i < T; i += 4) {
        var wk = hash(x * 13 + 1, y * 4 + (i >> 2)), ww = wk > 0.55 ? 4 : 2;
        if (pathCell(x, y)) {
          R(X, Y + i, ww, 4, wk > 0.45 ? G3 : G2);
          if (wk > 0.72) R(X, Y + i, 2, 2, GRASS);
        } else {
          R(X, Y + i, ww, 4, wk > 0.72 ? GRASS : wk > 0.35 ? G2 : G1);
        }
      }
    }
    if (sky(1, 0)) {                                                                   /* stepped opaque east stone/moss edge (4px courses) */
      for (i = 0; i < T; i += 4) {
        var ek = hash(x * 13 + 5, y * 4 + (i >> 2)), ew = ek > 0.55 ? 4 : 2;
        if (pathCell(x, y)) {
          R(X + T - ew, Y + i, ew, 4, ek > 0.45 ? G3 : G2);
          if (ek > 0.72) R(X + T - 2, Y + i, 2, 2, GRASS);
        } else {
          R(X + T - ew, Y + i, ew, 4, ek > 0.72 ? GRASS : ek > 0.35 ? G2 : G1);
        }
      }
    }
  }
  /* stepped organic floating-island cliff undersides, ragged hedge crests, path corbels, and corner chamfers
     painted strictly onto non-walkable 'sky' cells adjacent to 'ground' (never touches 'ground' or 'room'). */
  function skyFringeCell(R, map, solid, x, y, W, H) {
    var X = x * T, Y = y * T, i, wx, wy, h, w, k, k2;
    var isG = function (dx, dy) {
      var nx = x + dx, ny = y + dy;
      return nx >= 0 && nx < W && ny >= 0 && ny < H && nightCell(map, solid, nx, ny) === 'ground';
    };
    var isP = function (dx, dy) { return isG(dx, dy) && pathCell(x + dx, y + dy); };
    var isHedge = function (dx, dy) {
      var c = map[y + dy] && map[y + dy].charAt(x + dx);
      return isG(dx, dy) && c !== '#' && solid.indexOf(c) >= 0;
    };
    var hasN = isG(0, -1), hasS = isG(0, 1), hasW = isG(1, 0), hasE = isG(-1, 0);
    if (!hasN && !hasS && !hasW && !hasE && !isG(1, 1) && !isG(-1, 1) && !isG(1, -1) && !isG(-1, -1)) return;

    /* 1. south cliff underside: ground sits directly ABOVE this sky cell (broad 4px sculpted crags) */
    if (hasN) {
      var nearPathS = isP(-1, 0) || isP(1, 0);
      for (i = 0; i < T; i += 4) {
        wx = X + i;
        k = hash((wx >> 2), y * 13 + 7);
        k2 = hash((wx >> 3) + 3, y * 17);
        h = Math.round((7.5 + Math.sin(wx * 0.11) * 3.0 + Math.sin(wx * 0.23 + 1.1) * 1.4 + k * 2.2) / 2) * 2;
        if (nearPathS && ((isP(-1, 0) && i < 8) || (isP(1, 0) && i >= 8))) h = Math.max(h, 12);
        if (h < 4) h = 4;
        if (h > 14) h = 14;
        /* dark slate cliff body + 2px deep underside shadow */
        R(wx, Y, 4, h, G1);
        R(wx, Y + h - 2, 4, 2, G0);
        /* broad upper rock strata & recessed crevices (all >= 4x2 clusters) */
        if (k > 0.34 && h >= 6) R(wx, Y, 4, 4, G2);
        if (k > 0.58 && h >= 10) R(wx, Y + 4, 4, 4, G2);
        if (k < 0.26 && h >= 8) R(wx, Y + 4, 4, 2, G0);
        /* cohesive overhanging moss drapes or stone coping slabs */
        if (!isP(0, -1) && k2 > 0.44) {
          var mh = k > 0.55 ? 4 : 2;
          R(wx, Y, 4, mh, GRASS);
          if (k > 0.38 && mh >= 4) R(wx, Y, 4, 2, GRASS_HI);
        } else if (k > 0.5) {
          R(wx, Y, 4, 2, G3);
        }
      }
    }

    /* 2. north rim crest: ground sits directly BELOW this sky cell (broad 4px rounded mounds/slabs) */
    if (hasS) {
      var kindS = areaAt(x, y + 1)[4];
      var hedgeBelow = isHedge(0, 1);
      var lawnBelow = !isP(0, 1) && kindS !== 'honey' && kindS !== 'checker' && kindS !== 'concrete';
      for (i = 0; i < T; i += 4) {
        wx = X + i;
        k = hash((wx >> 2) + 5, y * 11 + 2);
        if (hedgeBelow) {
          h = Math.round((5.0 + Math.sin(wx * 0.17) * 1.8 + k * 2.2) / 2) * 2;
        } else if (lawnBelow) {
          h = Math.round((3.4 + Math.sin(wx * 0.15 + 0.8) * 1.4 + k * 2.0) / 2) * 2;
        } else {
          h = Math.round((2.8 + Math.sin(wx * 0.16 + 2.0) * 1.2 + k * 1.8) / 2) * 2;
        }
        if (h < 2) h = 2;
        if (h > 8) h = 8;
        if (hedgeBelow || lawnBelow) {
          R(wx, Y + T - h, 4, h, HEDGE);
          if (h >= 4 && k > 0.35) R(wx, Y + T - h + 2, 4, 2, HEDGE_HI);
          R(wx, Y + T - h, 4, 2, k > 0.62 ? GRASS_HI : HEDGE_HI);
        } else {
          /* terrace / flagstone edge: low stepped stone coping + moss cushions */
          if (k > 0.62) {
            var th = Math.min(h + 2, 6);
            R(wx, Y + T - th, 4, th, GRASS);
            R(wx, Y + T - th, 4, 2, GRASS_HI);
          } else {
            R(wx, Y + T - h, 4, h, G2);
            if (k > 0.4) R(wx, Y + T - h, 4, 2, G3);
          }
        }
      }
    }

    /* 3. west outer rim / left path-bridge shoulder: ground sits directly RIGHT of this sky cell */
    if (hasW) {
      var pathW = isP(1, 0);
      for (i = 0; i < T; i += 4) {
        wy = Y + i;
        k = hash(x * 17 + 3, (wy >> 2));
        if (pathW) {
          w = k > 0.55 ? 6 : k > 0.25 ? 4 : 2;
          if (hasN && i === 0) w = Math.max(w, 6);
          if (isG(1, 1) && i === 12) w = Math.max(w, 6);
          R(X + T - w, wy, w, 4, k > 0.42 ? G2 : G1);
          if (k > 0.48 && w >= 4) R(X + T - w, wy, w, 2, G3);
          if (k > 0.72 && w >= 4) R(X + T - w, wy + 2, 2, 2, GRASS);
          else if (w >= 4 && i >= 4) R(X + T - w, wy + 2, w, 2, G1);
        } else {
          w = Math.round((3.4 + Math.sin(wy * 0.16 + 0.5) * 1.6 + k * 2.8) / 2) * 2;
          if (w < 2) w = 2;
          if (w > 8) w = 8;
          R(X + T - w, wy, w, 4, G1);
          R(X + T - w, wy, 2, 4, k > 0.55 ? G2 : G0);
          if (w >= 4 && k > 0.42) R(X + T - 2, wy, 2, 4, G2);
          if (k > 0.68 && w >= 4) R(X + T - w + 2, wy, 2, 4, GRASS);
        }
      }
    }

    /* 4. east outer rim / right path-bridge shoulder: ground sits directly LEFT of this sky cell */
    if (hasE) {
      var pathE = isP(-1, 0);
      var nearLantern = (x === 6 && y === 8);
      for (i = 0; i < T; i += 4) {
        wy = Y + i;
        k = hash(x * 17 + 9, (wy >> 2) + 4);
        if (pathE) {
          w = k > 0.55 ? 6 : k > 0.25 ? 4 : 2;
          if (hasN && i === 0) w = Math.max(w, 6);
          if (isG(-1, 1) && i === 12) w = Math.max(w, 6);
          if (nearLantern && i >= 4 && i < 12) w = 2;     /* keep porch lantern globe crisp against the night sky */
          R(X, wy, w, 4, k > 0.42 ? G2 : G1);
          if (k > 0.48 && w >= 4) R(X, wy, w, 2, G3);
          if (k > 0.72 && w >= 4) R(X + w - 2, wy + 2, 2, 2, GRASS);
          else if (w >= 4 && i >= 4) R(X, wy + 2, w, 2, G1);
        } else {
          w = Math.round((3.4 + Math.sin(wy * 0.16 + 1.9) * 1.6 + k * 2.8) / 2) * 2;
          if (w < 2) w = 2;
          if (w > 8) w = 8;
          R(X, wy, w, 4, G1);
          R(X + w - 2, wy, 2, 4, k > 0.5 ? G3 : G2);
          if (w >= 4 && k > 0.42) R(X, wy, 2, 4, G2);
          if (k > 0.68 && w >= 4) R(X, wy, 2, 4, GRASS);
        }
      }
    }

    /* 5. outer convex corner chamfers (smooth diagonal rock & moss shoulders) */
    if (!hasN && !hasW && isG(1, 1)) {                         /* NW corner */
      R(X + T - 6, Y + T - 2, 6, 2, G2); R(X + T - 2, Y + T - 6, 2, 6, G2);
      R(X + T - 4, Y + T - 4, 4, 4, GRASS);
    }
    if (!hasN && !hasE && isG(-1, 1)) {                        /* NE corner */
      R(X, Y + T - 2, 6, 2, G2); R(X, Y + T - 6, 2, 6, G2);
      R(X, Y + T - 4, 4, 4, GRASS);
    }
    if (!hasS && !hasW && isG(1, -1)) {                        /* SW corner */
      R(X + T - 6, Y, 6, 4, G1); R(X + T - 4, Y + 4, 4, 2, G0);
    }
    if (!hasS && !hasE && isG(-1, -1)) {                       /* SE corner */
      R(X, Y, 6, 4, G1); R(X, Y + 4, 4, 2, G0);
    }
    /* inner concave fillets where a stone path/bridge joins a cliff */
    if (hasN && hasW && isP(1, 0)) {
      R(X + T - 8, Y, 8, 6, G1); R(X + T - 6, Y, 6, 4, G2); R(X + T - 4, Y + 4, 4, 2, G0);
      R(X + T - 4, Y, 4, 2, G3);
    }
    if (hasN && hasE && isP(-1, 0)) {
      R(X, Y, 8, 6, G1); R(X, Y, 6, 4, G2); R(X, Y + 4, 4, 2, G0);
      R(X, Y, 4, 2, G3);
    }
  }
  function nightOutside(R, W, H, map) {
    var g = R.g, solid = homeSolid(), bed: any = AREA[0], bx = (bed[2] + 1) * T, by = bed[3] * T + T / 2, x, y;
    g.clearRect(bx, 0, W * T - bx, H * T);
    g.clearRect(0, by, bx, H * T - by);
    /* sculpted floating-island fringe on non-walkable sky cells adjacent to ground */
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (nightCell(map, solid, x, y) !== 'sky') continue;
      var fy0 = Math.max(y * T, x * T < bx ? by : 0);
      if (fy0 >= y * T + T) continue;
      g.save(); g.beginPath(); g.rect(x * T, fy0, T, y * T + T - fy0); g.clip();
      skyFringeCell(R, map, solid, x, y, W, H);
      g.restore();
    }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (nightCell(map, solid, x, y) !== 'ground') continue;
      var y0 = Math.max(y * T, x * T < bx ? by : 0);
      g.save(); g.beginPath(); g.rect(x * T, y0, T, y * T + T - y0); g.clip();     /* the doorway's top half belongs to your room's wall */
      yardCell(R, map, solid, x, y, H);
      g.restore();
    }
    /* contact shadows under the hedge blocks */
    for (y = 0; y < H - 1; y++) for (x = 0; x < W; x++) {
      var c = map[y].charAt(x), d = map[y + 1].charAt(x);
      if (nightCell(map, solid, x, y) === 'ground' && c !== '#' && solid.indexOf(c) >= 0 && nightCell(map, solid, x, y + 1) === 'ground' && !(solid.indexOf(d) >= 0))
        { R(x * T, y * T + T, T, 2, INK); R(x * T + 1, y * T + T + 2, T - 2, 2, INK2); }
    }
    /* the porch lantern beside the doorway, and a lilac pot on the other side */
    var lx = 99, ly = 141, bxx, byy, dd;
    for (byy = ly - 44; byy < ly + 44; byy += 2) for (bxx = lx - 44; bxx < lx + 44; bxx += 2) {
      dd = Math.sqrt((bxx - lx) * (bxx - lx) + ((byy - ly) * 1.25) * ((byy - ly) * 1.25));
      if (dd >= 44 || nightCell(map, solid, bxx >> 4, byy >> 4) !== 'ground') continue;
      R(bxx, byy, 2, 2, 'rgba(243,210,168,' + (dd < 10 ? 0.4 : dd < 20 ? 0.26 : dd < 32 ? 0.15 : 0.07) + ')');
    }
    R(96, 159, 8, 2, INK); R(97, 157, 6, 2, G1); R(99, 145, 2, 12, G2); R(99, 145, 1, 12, G3);
    R(96, 137, 8, 1, G4); R(97, 136, 6, 1, G3); R(96, 138, 1, 7, G2); R(103, 138, 1, 7, G2); R(96, 145, 8, 1, G3);
    R(97, 138, 6, 7, LANT); R(98, 139, 4, 4, LILAC_GL); R(97, 138, 6, 1, 'rgba(255,255,255,0.35)');
    R(64, 158, 12, 2, INK); R(65, 150, 9, 7, G3); R(64, 150, 11, 1, G4); R(65, 156, 9, 1, G0);
    R(68, 142, 2, 8, GRASS); R(66, 144, 2, 4, GRASS_HI); R(71, 145, 2, 4, GRASS_HI); R(65, 142, 3, 2, GRASS); R(71, 141, 3, 2, GRASS);
    R(66, 140, 2, 2, LILAC); R(72, 139, 2, 2, LILAC); R(69, 139, 2, 2, LILAC); R(69, 139, 1, 1, LILAC_GL); R(66, 141, 1, 1, LILAC_RIM);
    /* your room's south wall, whole again where the hall's face reached up into it */
    R(0, 7 * T, 5 * T, 8, CAP); R(6 * T, 7 * T, 5 * T, 8, CAP);
    R(0, 7 * T, 1, 8, CAP); R(5 * T - 1, 7 * T, 1, 8, CAP_HI); R(6 * T, 7 * T, 1, 8, CAP_HI);
  }

  KK.kind('homefloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var s = bakeHouse(open());
      if (!s || !s.cv) return;
      var S = d.S, x0 = d.sx - (e.x + 0.5) * T * S, y0 = d.sy - (e.y + 1) * T * S;
      var c0 = Math.max(0, Math.floor(-x0 / S)), r0 = Math.max(0, Math.floor(-y0 / S));
      var c1 = Math.min(s.w, Math.ceil((innerWidth - x0) / S)), r1 = Math.min(s.h, Math.ceil((innerHeight - y0) / S));
      if (c1 <= c0 || r1 <= r0) return;
      var sm = g.imageSmoothingEnabled;
      g.imageSmoothingEnabled = false;
      g.drawImage(s.cv, c0, r0, c1 - c0, r1 - r0, x0 + c0 * S, y0 + r0 * S, (c1 - c0) * S, (r1 - r0) * S);
      g.imageSmoothingEnabled = sm;
    },
    drawPixi: function (root, e, d) {
      KK.all.homefloor.draw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    },
    width: function () { return 0; }
  });

  /* ── props ─────────────────────────────────────────────────────────
     Painted relative to the cell's feet point (bottom centre). */
  function q(g, d, x, y, w, h, col) {
    g.fillStyle = col;
    g.fillRect(Math.round(d.sx + x * d.S), Math.round(d.sy + y * d.S), w * d.S, h * d.S);
  }
  var LIGHT = {
    bedside: { r: 40, col: '#FFC880', glow: 0.16 }, ceiling: { r: 58, col: '#FFE2B8', glow: 0.1 },
    floor: { r: 50, col: '#FFC070', glow: 0.16 }, kitchen: { r: 54, col: '#FFF0D8', glow: 0.1 },
    bulb: { r: 62, col: '#FFE8B0', glow: 0.18 }
  };
  function tvOn() {
    var told = !!(NEU.quest && NEU.quest.has && NEU.quest.has('a4_told'));
    return (open() && !flagged('tv_breakable') && !told) || (flagged('dad_note') && !flagged('tv_zero'));
  }
  /* the ketchup errand, for the marks below: 0 talk to sans, 1 the fridge, 2 take it back to him, 3 the television */
  function ketchStage() {
    if (flagged('ketchup_given') || flagged('tv_breakable')) return 3;
    if (NEU.save && NEU.save.has && NEU.save.has('ketchup')) return 2;
    if (flagged('ketchup_asked')) return 1;
    return 0;
  }
  /* BIG bobbing ! over the thing you are meant to do next. Reduced motion roots it. */
  function bigMark(g, d, x, y) {
    var bob = still() ? 0 : Math.round(Math.sin((d.now || 0) / 220)) * 2;
    y += bob;
    q(g, d, x - 9, y - 24, 18, 24, '#120F18');
    q(g, d, x - 8, y - 23, 16, 22, '#FFD84A');
    q(g, d, x - 2, y - 20, 4, 12, '#120F18');
    q(g, d, x - 2, y - 6, 4, 4, '#120F18');
    q(g, d, x - 4, y, 8, 2, '#120F18');
    q(g, d, x - 2, y + 2, 4, 2, '#120F18');
  }
  /* a pulse for the things you are meant to notice */
  function glint(g, d, x, y) {
    if (still()) { q(g, d, x, y, 1, 1, '#FFFFFF'); return; }
    var t = (d.now % 1800) / 1800;
    if (t > 0.5) return;
    g.globalAlpha = Math.sin(t * Math.PI * 2);
    q(g, d, x, y, 1, 1, '#FFFFFF'); q(g, d, x - 1, y + 1, 3, 1, '#FFFFE0'); q(g, d, x, y + 2, 1, 1, '#FFFFFF');
    g.globalAlpha = 1;
  }

  var PROPS = {
    none: { draw: function () {} },
    lamp: {
      draw: function (g, e, d) {
        if (e.glow !== 'bulb') return;
        q(g, d, 0, -30, 1, 14, '#2A2A2A'); q(g, d, -2, -16, 5, 5, '#FFF0C0'); q(g, d, -1, -15, 3, 3, '#FFFFFF');
      },
      light: function (e) { return LIGHT[e.glow] || null; }
    },
    door: {
      sprite: function (e) {
        return RA.sprite('home:door:' + (e.bolt ? 'b' : e.slot ? 's' : 'p'), 18, 32, 9, 30, function (R) {
          R(-8, -26, 16, 26, '#3A2418'); R(-7, -25, 14, 25, '#6A4426');
          R(-5, -23, 10, 9, '#5A381E'); R(-5, -12, 10, 10, '#5A381E');
          R(-5, -23, 10, 1, '#7A5434'); R(-5, -12, 10, 1, '#7A5434');
          R(4, -13, 2, 2, '#C8A050');
          if (e.slot) { R(1, -15, 4, 1, '#1A1A1A'); R(1, -16, 4, 1, '#8A7A5A'); R(-7, -1, 14, 1, '#9AB8D8'); }   /* cold light under dad's door: the lock you can see */
          if (e.bolt) { R(-6, -19, 12, 2, '#6A6A72'); R(-6, -19, 12, 1, '#9A9AA4'); }
          R(-8, 0, 16, 2, 'rgba(0,0,0,0.4)');
        });
      }
    },
    board: {
      draw: function (g, e, d) {
        if (flagged('home_tin')) {
          q(g, d, -7, -8, 14, 4, '#140C08'); q(g, d, -5, -8, 9, 3, '#8A8A90'); q(g, d, -4, -8, 7, 1, '#C84A3A');
          q(g, d, -7, -3, 14, 3, '#86644A'); q(g, d, -7, -1, 14, 1, '#5E4430');
          return;
        }
        if (flagged('board_creak')) { q(g, d, -7, -8, 14, 1, '#A07A58'); q(g, d, -7, -5, 14, 1, '#2A1A10'); }
      }
    },
    tv: {
      sprite: function () {
        return RA.sprite('home:tv', 38, 40, 19, 38, function (R) {
          R(-17, 0, 34, 2, 'rgba(0,0,0,0.35)');
          R(-16, -12, 32, 12, '#3A2818'); R(-15, -11, 30, 2, '#5A4028'); R(-14, -8, 13, 7, '#2A1C12'); R(1, -8, 13, 7, '#2A1C12');
          R(-7, -5, 2, 1, '#8A6A40'); R(6, -5, 2, 1, '#8A6A40');
          R(-13, -34, 26, 22, '#2A2A2E'); R(-12, -33, 24, 20, '#4A4A52'); R(-12, -33, 24, 1, '#6A6A74');
          R(-10, -31, 17, 15, '#101614');
          R(9, -30, 2, 2, '#1A1A1A'); R(9, -26, 2, 2, '#1A1A1A'); R(9, -20, 2, 4, '#3A3A40');
          R(-4, -37, 1, 3, '#6A6A74'); R(3, -38, 1, 4, '#6A6A74');                    /* the aerial */
        });
      },
      over: function (g, e, d) {
        var x = -10, y = -31, w = 17, h = 15, i;
        if (e.zeroUntil && Date.now() < e.zeroUntil) {
          q(g, d, x, y, w, h, '#0A0C10');
          q(g, d, -4, -28, 5, 1, '#F0F0F0'); q(g, d, -4, -20, 5, 1, '#F0F0F0'); q(g, d, -5, -27, 1, 7, '#F0F0F0'); q(g, d, 1, -27, 1, 7, '#F0F0F0');
          return;
        }
        if (flagged('tv_zero')) {
          for (i = 0; i < 18; i++) {
            var k = hash(i, still() ? 0 : (d.now / 90) | 0);
            q(g, d, x + ((k * 17) | 0), y + ((hash(k, i) * 15) | 0), 2, 1, k > 0.5 ? '#C8C8C8' : '#5A5A5A');
          }
          return;
        }
        if (!tvOn()) { q(g, d, x + 2, y + 2, 4, 1, '#2A3230'); q(g, d, x + 2, y + 3, 1, 3, '#2A3230'); return; }
        q(g, d, x, y, w, h, '#2A4A8A');
        var band = still() ? 5 : ((d.now / 140) | 0) % h;
        q(g, d, x, y + band, w, 2, '#4A78C8');
        q(g, d, x + 4, y + 5, 9, 6, '#6A9ADA'); q(g, d, x + 6, y + 7, 2, 2, '#E8F0FF');
        if (flagged('tv_breakable')) bigMark(g, d, 0, -44);
      },
      light: function () { return tvOn() ? { r: 60, col: '#8AB0FF', glow: 0.2 } : null; }
    },
    fridge: {
      over: function (g, e, d) { if (ketchStage() === 1) bigMark(g, d, 0, -50); }
    },
    sofa: {
      over: function (g, e, d) {
        var st = ketchStage();
        var onSofa = open() && !flagged('tv_breakable') && !(NEU.quest && NEU.quest.has && NEU.quest.has('a4_told'));
        if (onSofa && (st === 0 || st === 2)) bigMark(g, d, 0, -40);
      },
      draw: function (g, e, d) {
        RA.blit(g, RA.sprite('home:sofa', 70, 34, 35, 30, function (R) {
          R(-33, 0, 66, 3, 'rgba(0,0,0,0.35)');
          R(-33, -18, 8, 18, '#5A2A2E'); R(25, -18, 8, 18, '#5A2A2E');            /* arms */
          R(-33, -18, 8, 2, '#7A3A3E'); R(25, -18, 8, 2, '#7A3A3E');
          R(-26, -20, 52, 20, '#6A3236'); R(-26, -20, 52, 2, '#8A4448');          /* the back, from behind */
          R(-26, -9, 52, 1, '#4A2226'); R(-1, -19, 2, 19, '#4A2226');
          R(-30, -1, 4, 1, '#2A1A10'); R(26, -1, 4, 1, '#2A1A10');
        }), d, e.dx || 0);
        var X = (e.dx || 0);
        var sans = open() && !flagged('tv_breakable') && !(NEU.quest && NEU.quest.has && NEU.quest.has('a4_told'));
        if (sans) {
          /* the back of his head and his hood over the cushion */
          q(g, d, X - 9, -24, 18, 6, '#3A5A9A'); q(g, d, X - 9, -24, 18, 1, '#5A7ABA');
          q(g, d, X - 10, -26, 4, 3, '#D8D8D8'); q(g, d, X + 6, -26, 4, 3, '#D8D8D8');
          q(g, d, X - 6, -34, 12, 10, '#F0F0F0'); q(g, d, X - 5, -35, 10, 1, '#F0F0F0'); q(g, d, X - 6, -26, 12, 2, '#C8C8C8');
        } else {
          q(g, d, X - 22, -22, 14, 4, '#C8A060'); q(g, d, X - 22, -22, 14, 1, '#E8C080');   /* a blanket over the back */
        }
      }
    },
    table: {
      sprite: function () {
        return RA.sprite('home:table', 50, 30, 25, 28, function (R) {
          R(-14, 0, 28, 2, 'rgba(0,0,0,0.3)');
          R(-22, -14, 8, 2, '#6A4A30'); R(-22, -12, 2, 10, '#4A3020'); R(-16, -12, 2, 10, '#4A3020'); R(-22, -22, 2, 8, '#6A4A30');   /* pulled out */
          R(-12, -18, 24, 10, '#7A5A3A'); R(-12, -18, 24, 2, '#9A7448'); R(-11, -8, 2, 8, '#4A3020'); R(9, -8, 2, 8, '#4A3020');
          R(12, -12, 6, 2, '#6A4A30'); R(16, -20, 2, 8, '#6A4A30'); R(16, -10, 2, 8, '#4A3020');                                       /* pushed in */
          R(-4, -17, 4, 4, '#E8E0D0'); R(0, -16, 1, 2, '#E8E0D0');                                                                  /* a mug */
        });
      }
    },
    desklamp: {
      draw: function (g, e, d) {
        q(g, d, -3, -16, 6, 2, '#8A6A30'); q(g, d, -1, -22, 2, 6, '#C8A050');
        q(g, d, -6, -26, 12, 4, '#2A6A3A'); q(g, d, -6, -26, 12, 1, '#4A9A5A'); q(g, d, -5, -22, 10, 1, '#FFF0B0');
      },
      light: function () { return { r: 72, col: '#D8E8A0', glow: 0.22 }; }   /* reaches the doorway: the way back stays lit */
    },
    note: {
      draw: function (g, e, d) {
        if (flagged('dad_note')) { q(g, d, -5, -15, 10, 6, '#E8E0C8'); q(g, d, -4, -13, 7, 1, '#8A8070'); q(g, d, -4, -11, 5, 1, '#8A8070'); return; }
        q(g, d, -4, -15, 8, 4, '#F0E8D0'); q(g, d, -4, -12, 8, 1, '#B8B098'); q(g, d, -2, -14, 4, 1, '#6A6050');
        glint(g, d, 3, -17);
      }
    },
    seam: {
      draw: function (g, e, d) {
        if (flagged('dad_compartment')) { q(g, d, -6, -6, 12, 5, '#2A1810'); q(g, d, -7, -2, 14, 3, '#5A3A22'); q(g, d, -1, -1, 2, 1, '#C8A050'); return; }
        q(g, d, -6, -6, 12, 1, '#1A0E08');
        if (flagged('dad_note')) glint(g, d, 5, -8);
      }
    },
    clock: {
      draw: function (g, e, d) {
        q(g, d, -5, -24, 10, 21, '#3A2214'); q(g, d, -4, -23, 8, 19, '#5A3A22');
        q(g, d, -3, -22, 6, 6, '#E8E0C8'); q(g, d, 0, -21, 1, 3, '#1A1A1A'); q(g, d, 0, -19, 2, 1, '#1A1A1A');
        q(g, d, -3, -15, 6, 10, '#1A0E08');
        var sw = still() ? 0 : Math.round(Math.sin(d.now / 318) * 2);
        q(g, d, sw, -15, 1, 7, '#C8A050'); q(g, d, sw - 1, -9, 3, 3, '#E8C060');
      }
    },
    frame: {
      sprite: function () {
        return RA.sprite('home:frame', 16, 20, 8, 18, function (R) {
          R(-6, -20, 1, 3, '#2A2A2A'); R(-7, -17, 14, 12, '#8A6A30'); R(-6, -16, 12, 10, '#C8A050');
          R(-5, -15, 10, 8, '#34483C'); R(-4, -14, 8, 6, '#3A5042');
        });
      }
    },
    cat: {
      draw: function (g, e, d) {
        if (flagged('cat_following')) return;
        var B = '#3A3542', K = '#17131F', W = '#E8E0C8', P = '#E88AA0', E = '#FFB84A';
        var flick = still() ? 0 : Math.round(Math.sin(d.now / 420) * 1);
        q(g, d, 5, -2, 5, 2, K); q(g, d, 8 + flick, -5, 2, 4, K); q(g, d, 8 + flick, -6, 2, 1, B); /* tail */
        q(g, d, -5, -15, 2, 4, K); q(g, d, 3, -15, 2, 4, K); q(g, d, -4, -14, 1, 2, P); q(g, d, 4, -14, 1, 2, P); /* ears */
        q(g, d, -6, -13, 12, 7, K); q(g, d, -5, -12, 10, 6, B); /* head */
        var blink = !still() && (d.now % 3600) < 130;
        q(g, d, -4, -10, 2, 1, blink ? B : E); q(g, d, 2, -10, 2, 1, blink ? B : E);
        q(g, d, -1, -8, 2, 1, P);
        q(g, d, -5, -6, 10, 6, K); q(g, d, -4, -6, 8, 6, B); q(g, d, -2, -5, 4, 4, W); /* body, chest */
        q(g, d, -4, 0, 3, 1, K); q(g, d, 1, 0, 3, 1, K); /* paws */
      },
      light: function () { return { r: 18, col: '#FFF0D8', glow: 0.06 }; }
    },
    lift: {
      sprite: function () {
        return RA.sprite('home:lift', 28, 34, 14, 32, function (R) {
          R(-12, -28, 24, 28, '#2A2A30'); R(-11, -24, 22, 24, '#7A7E88'); R(-11, -24, 22, 1, '#A8ACB4');
          R(-1, -24, 2, 24, '#3A3A40'); R(-9, -22, 6, 20, '#868A94'); R(3, -22, 6, 20, '#868A94');
          R(-5, -28, 10, 4, '#1A1A1E'); R(13, -14, 3, 5, '#3A3A40');
        });
      },
      over: function (g, e, d) {
        q(g, d, -2, -27, 1, 2, '#FFB050'); q(g, d, 1, -27, 1, 2, '#FFB050'); q(g, d, -1, -27, 2, 1, '#FFB050'); q(g, d, -1, -26, 2, 1, '#FFB050');
        q(g, d, 14, -13, 1, 1, still() || (d.now % 1600) < 900 ? '#FF6A4A' : '#6A2A20');
      },
      light: function () { return { r: 22, col: '#FFB070', glow: 0.14 }; }
    }
  };
  function propDraw(g, e, d) {
    var p = PROPS[e.v];
    if (!p) { g.fillStyle = '#FF00A0'; g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S); return; }
    if (p.sprite) RA.blit(g, p.sprite(e), d, e.dx || 0);
    if (p.draw) p.draw(g, e, d);
    if (p.over) {
      var o = { sx: d.sx + (e.dx || 0) * d.S, sy: d.sy, S: d.S, now: d.now };
      p.over(g, e, o);
    }
  }

  KK.kind('homeprop', {
    interactive: function (e) {
      if (e.ask && !flagged(e.ask)) return false;
      return typeof e.run === 'function' || !!e.lines;
    },
    /* ask-gated run props stay scenery: no prompt cap, and fire() no-ops.
       (engineKinds.interactive ORs hasRun, so the kind's own interactive
       verdict alone never gates a run prop.) */
    noPrompt: function (e) { return !!(e.ask && !flagged(e.ask)); },
    fire: function (e, sys) {
      if (e.ask && !flagged(e.ask)) return;
      if (typeof e.run === 'function') { e.run(sys.api); return; }
      var N = KK.all && KK.all.npc;
      if (e.lines && N && N.fire) N.fire(e, sys);
    },
    draw: propDraw,
    drawPixi: function (root, e, d) {
      propDraw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    width: function () { return 0; },
    light: function (e, d) { var p = PROPS[e.v]; return p && p.light ? p.light(e, d) : null; }
  });

  /* ── skin: the big books wedged in the den doorway ──────────────── */
  RA.skins.book = {
    width: 15,
    draw: function (g, e, d) {
      var ox = e.drawX == null ? 0 : (e.drawX - e.x) * T, oy = e.drawY == null ? 0 : (e.drawY - e.y) * T;
      var tone = e.tone === 2 ? ['#2E6058', '#1E403A', '#4A8478'] : ['#7A3038', '#4E1F26', '#9A4A52'];
      RA.blit(g, RA.sprite('home:book' + (e.tone || 1), 18, 20, 9, 18, function (R) {
        R(-8, 0, 16, 2, 'rgba(0,0,0,0.35)');
        R(-7, -16, 14, 16, '#1E1410');
        R(-6, -15, 12, 15, tone[0]); R(-6, -15, 12, 1, tone[2]);
        R(-6, -15, 3, 15, tone[1]);                                     /* spine */
        R(-3, -15, 9, 2, '#EDE0C4'); R(-3, -15, 9, 1, '#FFF4D8');       /* top pages */
        R(3, -13, 3, 13, '#DCC9A0'); R(3, -10, 3, 1, '#B8A078'); R(3, -6, 3, 1, '#B8A078'); R(3, -2, 3, 1, '#B8A078');   /* fore-edge */
        R(-4, -11, 6, 1, tone[2]); R(-4, -9, 4, 1, tone[2]);           /* title lines */
        R(-2, -6, 2, 2, '#E8C86A');                                    /* a gilt diamond */
      }), d, ox, oy);
    }
  };

  NEU.lookHome = { props: PROPS, bake: bakeHouse, night: nightCell, nightSolid: homeSolid, _bakes: bakes, forget: function () { for (var k in bakes) { delete bakes[k]; delete RA._sprites['home:' + k]; } } };
})();
