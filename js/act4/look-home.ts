/* look-home.ts — the look of home (rooms-e.ts, room e_home): the one safe place.
   ───────────────────────────────────────────────────────────────────
     homefloor  the house painted once at 1 px per world unit: cut walls,
                papered faces, boards, rugs and the furniture that never
                changes (the '+' cells). Before the house opens the camera
                frames your room alone, so the bake becomes a doll's house:
                your room cut open under its roof, in its garden, with hills
                behind and sky (the engine's) above them.
     homeprop   the few things that change or are pressed: doors, the
                television, the sofa, the desk lamp, the clock, the lift,
                lamps. `v` picks the look; a prop with `run` or `lines` is
                pressable and talks like an npc; `ask: flag` keeps it
                scenery until that flag is set.
     skins      book (the big books wedged in the den doorway, on the
                block kind; `tone` picks the cover).

   All of it is unlit material: js/render/light.ts lights it.
   Reduced motion holds every overlay on its rest frame. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, RA = NEU.roomArt;
  if (!KK || !RA) return;

  var T = 16, FACE = 32;   /* px of wall face, two tiles; the top 6 are the cut wall, so the light row counts 26 */
  var LIT = NEU.engineLook && NEU.engineLook.LIT;
  if (LIT && LIT.home) {
    Object.assign(LIT.home, {
      amb: [0.47, 0.45, 0.56], cap: 1, key: [0.08, 0.10, 0.15], dir: [0.6, -0.8], len: 0, cloud: 0, wallH: FACE - 6, relief: 1, expo: 1.75,
      gainL: 1.15, reach: 1.35, shade: [0.05, 0.03, 0.11], shadeA: 0.4, hi: [1.03, 0.98, 0.9], sat: 1.12, contrast: 0.3, haze: 0.012, fogA: 0, bloom: 1
    });
    if (LIT.dad) Object.assign(LIT.dad, LIT.home, { amb: [0.34, 0.31, 0.44] });
  }

  function flagged(f) { return !!(NEU.save && NEU.save.flagged && NEU.save.flagged(f)); }
  function quest(q) { return !!(NEU.quest && NEU.quest.has && NEU.quest.has(q)); }
  function open() { return flagged('home_open') || quest('a4_home'); }
  function still() { return !!(NEU.engineLook && NEU.engineLook.reduced); }
  function hash(x, y, s?) { var n = Math.sin(x * 127.1 + y * 311.7 + (s || 0) * 74.7) * 43758.5453; return n - Math.floor(n); }
  function vn(x, y, s) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hash(ix, iy, s), c = hash(ix, iy + 1, s);
    return (a + (hash(ix + 1, iy, s) - a) * fx) * (1 - fy) + (c + (hash(ix + 1, iy + 1, s) - c) * fx) * fy;
  }

  /* ramps run dark to light, violet to warm */
  var WOOD = ['#22161F', '#3D2830', '#5F413C', '#805B47', '#A07955', '#C09A6A'];
  var DARKW = ['#1C131D', '#31222C', '#4A3438', '#634843', '#805F50', '#A07E62'];
  var OAK = ['#3E2430', '#653F3A', '#8A5942', '#9F6A48', '#B98350', '#D6A668'];
  var WALNUT = ['#2B1D28', '#45313A', '#5B4344', '#6D524C', '#866956', '#A28466'];
  var HONEY = ['#3E2731', '#66433D', '#875E48', '#9A6E50', '#B2865E', '#CDA572'];
  var CHEST = ['#38222D', '#583639', '#754B42', '#87594A', '#A07258', '#BC8F6C'];
  var CAP = '#1B1522', CAP_IN = '#2A2131', CAP_HI = '#54445A';
  var BRASS = ['#6A4A34', '#A07840', '#D2A858'];
  var LINEN = ['#6F6A86', '#9C96AC', '#C6BECB', '#E6DEDE'];
  var STONE = ['#26243A', '#3B3850', '#545068', '#6E6A80', '#8C889A', '#ACA8B4'];
  var IRON = ['#1D1B28', '#34323F', '#4E4C59', '#6E6C78', '#9694A0', '#BAB8C2'];
  var LEAF = ['#14252B', '#20393A', '#315247', '#4A7052', '#6E915E', '#97B272'];
  var SLATE = ['#1A1830', '#29264A', '#3A3664', '#4C4880', '#635F9A', '#8680B4'];
  var BOOK = ['#81404C', '#41618A', '#94784A', '#4E7259', '#6D578A', '#A65F46', '#9A92A0'];

  /* a bevelled block: lit top and left, dark right and foot */
  function box(R, x, y, w, h, p, t) {
    R(x, y, w, h, p[t]); R(x, y, 1, h, p[Math.min(5, t + 1)]); R(x + w - 1, y, 1, h, p[Math.max(0, t - 1)]);
    R(x, y + h - 1, w, 1, p[Math.max(0, t - 2)]); R(x, y, w, 1, p[Math.min(5, t + 2)]);
  }
  function put(R, rows, pal, x, y, flip?) { RA.stamp(R, rows, pal, x, y, !!flip); }
  function ln(R, x0, y0, x1, y1, w, h, c) {
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (var i = 0; i <= n; i++) R(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), w, h, c);
  }
  /* 2 px of dark where a thing meets the floor */
  function foot(R, x, y, w, c) { R(x, y, w, 1, c[0]); R(x + 1, y + 1, w - 2, 1, c[1]); }

  /* ── where each floor is ─────────────────────────────────────────── */
  var AREA: any = [
    /* x0, y0, x1, y1 (tiles, inclusive), floor, paper */
    [0, 0, 10, 7, OAK, 'bed'], [11, 0, 22, 7, WALNUT, 'study'], [23, 0, 35, 7, 'concrete', 'shop'],
    [0, 8, 35, 11, HONEY, 'hall'], [0, 12, 20, 21, CHEST, 'den'], [21, 12, 35, 21, 'checker', 'kitchen']
  ];
  function areaAt(x, y) {
    for (var i = 0; i < AREA.length; i++) {
      var a = AREA[i];
      if (x >= a[0] && x <= a[2] && y >= a[1] && y <= a[3]) return a;
    }
    return AREA[3];
  }
  /* base, stripe, motif, wainscot: dark, mid, light */
  var PAPER = {
    bed: ['#3D3D6C', '#474778', '#918BC2', '#3C2C44', '#5F4A66', '#836A86'],
    study: ['#2F4C4C', '#375756', '#7D9A7E', '#2B1D28', '#553B3C', '#7C5C50'],
    hall: ['#6A4259', '#754C63', '#B88894', '#40272F', '#77543F', '#A57E58'],
    den: ['#38526A', '#415E76', '#88A2AE', '#35212C', '#66463F', '#946E55'],
    shop: ['#5A4650'], kitchen: ['#8E8A98']
  };
  var MOTH = ['w..b..w', 'wwwbwww', '.wwbww.', '..w.w..'], CRESC = ['.cc', 'cc.', 'cc.', '.cc'];

  function wall(map, x, y) { return y < 0 || y >= map.length || x < 0 || x >= map[0].length || map[y].charAt(x) === '#'; }

  /* ── building parts ──────────────────────────────────────────────── */
  /* wide boards, 8 px, in lengths longer than a tile */
  function boards(R, x0, y0, x1, y1, p, seed) {
    for (var y = y0, r = 0; y < y1; y += 8, r++) {
      var x = x0 - ((hash(r, seed, 1) * 40) | 0), k = 0;
      while (x < x1) {
        var len = 34 + ((hash(r, k, seed) * 46) | 0), a = Math.max(x, x0), b = Math.min(x + len, x1), h = hash(k, r, seed + 5), t = h > 0.72 ? 3 : h < 0.16 ? 1 : 2, w = b - a, i;
        if (w > 0) {
          R(a, y, w, 8, t === 1 ? p[2] : p[t]);
          R(a, y, w, 1, p[t + 1]); R(a, y + 7, w, 1, p[1]); R(a, y + 6, w, 1, t === 3 ? p[2] : p[t]);
          for (i = 0; i < 3; i++) {                                   /* grain: long strokes, one step */
            var gx = a + ((hash(i, r * 9 + k, seed) * w) | 0), gw = 6 + ((hash(i + 4, k, r) * 14) | 0), gy = y + 2 + i + (hash(k, i, r) > 0.6 ? 1 : 0);
            R(gx, gy, Math.min(gw, b - gx), 1, i === 1 && t < 3 ? p[t + 1] : p[Math.max(1, t - 1)]);
          }
          if (h > 0.42 && h < 0.5 && w > 24) { R(a + 12, y + 3, 4, 2, p[1]); R(a + 11, y + 2, 5, 1, p[t + 1]); R(a + 13, y + 3, 2, 1, p[0]); }   /* a knot */
          if (x > x0) { R(x, y, 1, 7, p[0]); R(x + 1, y + 1, 1, 5, p[t + 1]); R(x + 3, y + 2, 1, 1, p[0]); R(x + 3, y + 5, 1, 1, p[0]); }
          if (x + len < x1) { R(x + len - 3, y + 2, 1, 1, p[0]); R(x + len - 3, y + 5, 1, 1, p[0]); }
        }
        x += len; k++;
      }
    }
  }
  function checker(R, x, y) {
    var X = x * T, Y = y * T;
    for (var i = 0; i < 4; i++) {
      var tx = X + (i & 1) * 8, ty = Y + (i >> 1) * 8, dark = ((i & 1) ^ (i >> 1)), k = hash(tx, ty, 3);
      var p = dark ? ['#4A4856', '#625F70', '#767284'] : ['#80766F', '#A2968A', '#BEB2A0'];
      R(tx, ty, 8, 8, p[1]); R(tx, ty, 8, 1, p[2]); R(tx, ty, 1, 8, p[2]); R(tx, ty + 7, 8, 1, p[0]); R(tx + 7, ty, 1, 8, p[0]);
      if (k > 0.965) { R(tx + 2, ty + 2, 2, 1, p[0]); R(tx + 3, ty + 3, 2, 1, p[0]); R(tx + 4, ty + 4, 1, 2, p[0]); }
      else if (k < 0.2) R(tx + 2, ty + 2, 3, 1, p[2]);
    }
  }
  function concrete(R, x0, y0, x1, y1) {
    R(x0, y0, x1 - x0, y1 - y0, '#5C5A68');
    for (var y = y0; y < y1; y += 4) for (var x = x0; x < x1; x += 6) {
      var v = vn(x / 34, y / 20, 9);
      if (v > 0.62) R(x + (y & 4 ? 2 : 0), y, 6, 4, '#656372'); else if (v < 0.34) R(x + (y & 4 ? 2 : 0), y, 6, 4, '#53515F');
    }
    for (x = x0 + 48; x < x1; x += 64) { R(x, y0, 1, y1 - y0, '#3C3A48'); R(x + 1, y0, 1, y1 - y0, '#74727F'); }
    R(x0, y0 + 40, x1 - x0, 1, '#3C3A48'); R(x0, y0 + 41, x1 - x0, 1, '#74727F');
    ln(R, x0 + 70, y0 + 44, x0 + 84, y0 + 52, 1, 2, '#3C3A48'); ln(R, x0 + 84, y0 + 52, x0 + 82, y0 + 66, 1, 2, '#3C3A48'); ln(R, x0 + 84, y0 + 53, x0 + 97, y0 + 58, 1, 1, '#3C3A48');
  }

  /* one run of wall face, 32 px: cut top, crown, paper, rail, wainscot, skirting */
  function face(R, x0, x1, bot, kind) {
    var y = bot - FACE, w = x1 - x0, p = PAPER[kind], x, i, r;
    R(x0, y, w, 6, CAP); R(x0, y, w, 1, CAP_HI); R(x0, y + 2, w, 2, CAP_IN);
    if (kind === 'shop') {
      R(x0, y + 6, w, 26, '#3A2C38');
      for (r = 0; r < 6; r++) for (x = x0 - (r & 1) * 5; x < x1; x += 10) {
        var bx = Math.max(x, x0), bw = Math.min(x + 9, x1) - bx, k = hash(x, r, 4), c = k > 0.7 ? ['#7C5A5C', '#92706C'] : k < 0.2 ? ['#54404C', '#6A5560'] : ['#69505A', '#7F6568'];
        if (bw > 0) { R(bx, y + 7 + r * 4, bw, 3, c[0]); R(bx, y + 7 + r * 4, bw, 1, c[1]); }
      }
      R(x0, y + 30, w, 2, '#2A2230');
      return;
    }
    if (kind === 'kitchen') {
      R(x0, y + 6, w, 26, '#59596E');
      for (r = 0; r < 4; r++) for (x = x0 - (r & 1) * 4; x < x1; x += 8) {
        var tx = Math.max(x, x0), tw = Math.min(x + 7, x1) - tx, hk = hash(x, r, 8);
        if (tw > 0) { R(tx, y + 8 + r * 6, tw, 5, hk > 0.86 ? '#5E7C92' : '#8C8A9A'); R(tx, y + 8 + r * 6, tw, 1, hk > 0.86 ? '#88A6B4' : '#ACAAB4'); }
      }
      R(x0, y + 6, w, 1, '#8A7A74'); R(x0, y + 7, w, 1, '#3E3848');
      return;
    }
    R(x0, y + 6, w, 1, p[5]); R(x0, y + 7, w, 1, p[4]); R(x0, y + 8, w, 1, p[3]);
    R(x0, y + 9, w, 13, p[0]);
    for (x = x0 - (x0 % 12); x < x1; x += 12) if (x >= x0) R(x, y + 9, Math.min(4, x1 - x), 13, p[1]);
    for (x = Math.ceil(x0 / 12) * 12, i = x / 12; x + 11 <= x1; x += 12, i++) {
      if (i & 1) put(R, MOTH, { w: p[2], b: p[5] }, x + 3, y + 10 + (i & 2 ? 6 : 0)); else put(R, CRESC, { c: p[2] }, x + 5, y + 10 + (i & 2 ? 6 : 0));
    }
    R(x0, y + 22, w, 1, p[5]); R(x0, y + 23, w, 1, p[3]);
    R(x0, y + 24, w, 6, p[4]);
    for (x = Math.ceil(x0 / 16) * 16; x < x1; x += 16) { R(x, y + 24, 1, 6, p[3]); if (x + 15 < x1) { R(x + 3, y + 25, 11, 4, p[3]); R(x + 4, y + 26, 10, 3, p[4]); R(x + 4, y + 28, 10, 1, p[5]); } }
    R(x0, y + 30, w, 1, p[5]); R(x0, y + 31, w, 1, p[3]);
  }

  /* the cut top of a wall: plaster lips either side of a timber core */
  function capCell(R, map, x, y) {
    var X = x * T, Y = y * T;
    R(X, Y, T, T, CAP);
    for (var r = 0; r < 4; r++) for (var i = 0; i < 2; i++) {
      var h = hash(x * 2 + i, y * 4 + r, 6), w = 6 + ((h * 3) | 0), bx = X + i * 8 + (r & 1) * 3 - 1;
      R(Math.max(X, bx), Y + r * 4, Math.min(X + T, bx + w) - Math.max(X, bx), 3, h > 0.66 ? '#3A3046' : h < 0.2 ? '#241C2C' : '#2E2539'); R(Math.max(X, bx), Y + r * 4, Math.min(X + T, bx + w - 1) - Math.max(X, bx), 1, h > 0.66 ? '#4C405A' : '#3C3149');
    }
    if (!wall(map, x - 1, y)) { R(X, Y, 1, T, CAP_HI); R(X + 1, Y, 2, T, CAP_IN); }
    if (!wall(map, x + 1, y)) { R(X + T - 1, Y, 1, T, CAP_HI); R(X + T - 3, Y, 2, T, CAP_IN); }
    if (!wall(map, x, y - 1)) { R(X, Y, T, 1, CAP_HI); R(X, Y + 1, T, 2, CAP_IN); }
  }

  /* a dark oak frame round every gap in a face */
  function jamb(R, x, bot) {
    var y = bot - FACE;
    for (var s = 0; s < 2; s++) { var X = s ? x + T : x - 3; R(X, y + 3, 3, FACE - 3, WOOD[2]); R(X, y + 3, 1, FACE - 3, WOOD[4]); R(X + 2, y + 3, 1, FACE - 3, WOOD[0]); R(X - (s ? 0 : 1), y + 1, 4, 2, WOOD[4]); R(X - (s ? 0 : 1), y + 3, 4, 1, WOOD[1]); }
  }

  /* a kilim: bands of teeth and diamonds, knotted fringe at both ends */
  function rug(R, x, y, w, h, p) {
    var i, r;
    for (i = 1; i < h - 1; i += 3) { R(x - 4, y + i, 4, 2, p[4]); R(x - 4, y + i + 1, 3, 1, p[3]); R(x + w, y + i, 4, 2, p[4]); R(x + w + 1, y + i + 1, 3, 1, p[3]); }
    R(x, y, w, h, p[1]); R(x, y, w, 1, p[2]); R(x, y + h - 1, w, 2, p[0]);
    R(x + 2, y + 2, w - 4, h - 4, p[3]); R(x + 3, y + 3, w - 6, h - 6, p[1]);
    for (i = x + 5; i < x + w - 7; i += 6) for (r = 0; r < 3; r++) { R(i + r, y + 4 + r, 5 - r * 2, 1, p[5]); R(i + r, y + h - 5 - r, 5 - r * 2, 1, p[5]); }
    R(x + 5, y + 8, w - 10, h - 16, p[2]);
    for (r = y + 10; r < y + h - 9; r += 3) R(x + 5, r, w - 10, 1, p[1]);
    var my = y + (h >> 1), n = Math.max(1, Math.floor((w - 24) / 26)), hh = Math.min(7, (h >> 1) - 8);
    if (hh > 2) for (i = 0; i < n; i++) {
      var cx = Math.round(x + w * (i + 0.5) / n);
      for (r = -hh; r <= hh; r++) { var dw = (hh - Math.abs(r)) * 2; R(cx - dw, my + r, dw * 2 + 1, 1, p[3]); if (dw > 4) R(cx - dw + 4, my + r, dw * 2 - 7, 1, p[0]); if (dw > 8) R(cx - 2, my + r, 5, 1, p[5]); }
    }
  }
  /* a runner, end to end */
  function runner(R, x, y, w, h, p) {
    R(x, y, w, h, p[1]); R(x, y, w, 1, p[2]); R(x, y + h - 1, w, 1, p[0]); R(x, y + 2, w, 1, p[3]); R(x, y + h - 4, w, 1, p[3]);
    for (var i = x + 4, k = 0; i < x + w - 12; i += 14, k++) {
      if (k & 1) put(R, ['..c..', '.ccc.', 'ccdcc', '.ccc.', '..c..'], { c: p[4], d: p[0] }, i + 2, y + (h >> 1) - 3);
      else { R(i + 1, y + (h >> 1) - 2, 7, 3, p[2]); R(i + 3, y + (h >> 1) - 1, 3, 1, p[4]); }
    }
    for (i = 1; i < h - 1; i += 3) { R(x - 4, y + i, 4, 1, p[4]); R(x + w, y + i, 4, 1, p[4]); }
  }

  /* a shelf of spines from x0 to x1 standing on y */
  function spines(R, x0, x1, y, h, seed) {
    for (var x = x0, i = 0; x < x1; i++) {
      var k = hash(i, seed, 3), w = Math.min(x1 - x, 2 + ((k * 3) | 0)), bh = h - ((hash(seed, i, 7) * 4) | 0), c = BOOK[(hash(i * 3, seed, 1) * 7) | 0];
      if (k > 0.93 && x1 - x > 6) { R(x, y - 3, 5, 3, c); R(x, y - 3, 5, 1, LINEN[1]); R(x + 1, y - 6, 4, 3, BOOK[(i + 3) % 7]); R(x + 1, y - 4, 4, 1, LINEN[1]); x += 6; continue; }
      R(x, y - bh, w, bh, c); R(x + w - 1, y - bh, 1, bh, DARKW[1]);
      if (w > 2) { R(x, y - bh + 2, w - 1, 1, BRASS[1 + (i & 1)]); if (bh > 7) R(x, y - 3, w - 1, 1, BRASS[1]); }
      x += w;
    }
  }
  function shelves(R, x, y, w, h, n, seed, p) {
    R(x, y, w, h, p[0]); R(x, y, w, 2, p[4]); R(x, y + 1, w, 1, p[2]); R(x, y, 2, h, p[3]); R(x + w - 2, y, 2, h, p[1]); R(x, y, 1, h, p[4]);
    var sh = Math.floor((h - 5) / n);
    for (var i = 0; i < n; i++) {
      var by = y + 3 + (i + 1) * sh - 2;
      spines(R, x + 3, x + w - 3, by, sh - 3, seed + i);
      R(x + 2, by, w - 4, 1, p[4]); R(x + 2, by + 1, w - 4, 1, p[1]);
    }
    R(x, y + h - 3, w, 3, p[2]); R(x, y + h - 3, w, 1, p[3]); R(x, y + h - 1, w, 1, p[0]);
  }
  /* a small framed picture; art = rows, pal */
  function picture(R, x, y, w, h, bg, rows?, pal?) {
    R(x, y, w, h, BRASS[1]); R(x, y, w, 1, BRASS[2]); R(x + w - 1, y, 1, h, BRASS[0]); R(x, y + h - 1, w, 1, BRASS[0]);
    R(x + 1, y + 1, w - 2, h - 2, bg); if (rows) put(R, rows, pal, x + 2, y + 2);
  }
  /* night in a window: the pane shines a little, blue */
  function sash(R, x, y, w, h, cols, rows, moon?) {
    R(x - 2, y - 2, w + 4, h + 4, WOOD[2]); R(x - 2, y - 2, w + 4, 1, WOOD[5]); R(x - 2, y - 2, 1, h + 4, WOOD[4]); R(x + w + 1, y - 2, 1, h + 4, WOOD[0]);
    R(x, y, w, h, '#34489A'); R(x, y + (h >> 1), w, h - (h >> 1), '#3F5AB4'); R(x, y + h - 4, w, 4, '#24306A');
    for (var i = 0; i < w; i += 5) R(x + i, y + h - 4 - ((hash(i, x, 2) * 3) | 0), 4, 3, '#24306A');
    R(x + 3, y + h - 3, 2, 2, '#FFC04C');
    R(x + 5, y + 2, 1, 1, '#DCE4FF'); R(x + w - 5, y + 5, 1, 1, '#DCE4FF'); R(x + 9, y + 5, 1, 1, '#8FA6F0');
    if (moon) put(R, ['.ccc', 'cc..', 'cc..', 'cc..', '.ccc'], { c: '#D8E2FF' }, x + w - 9, y + 2);
    for (i = 1; i < cols; i++) { R(x + Math.round(w * i / cols) - 1, y, 2, h, WOOD[3]); R(x + Math.round(w * i / cols) - 1, y, 1, h, WOOD[5]); }
    for (i = 1; i < rows; i++) { R(x, y + Math.round(h * i / rows) - 1, w, 2, WOOD[2]); R(x, y + Math.round(h * i / rows) - 1, w, 1, WOOD[4]); }
    R(x - 4, y + h + 2, w + 8, 3, WOOD[3]); R(x - 4, y + h + 2, w + 8, 1, WOOD[5]); R(x - 4, y + h + 4, w + 8, 1, WOOD[0]);
  }
  function curtain(R, x, y, w, h, p, side) {
    for (var i = 0; i < w; i++) {
      var f = i % 4, t = f === 0 ? 1 : f === 1 ? 3 : 2, hh = h - (f === 0 ? 1 : 0);
      R(x + i, y, 1, hh, p[t]); R(x + i, y + hh - 2, 1, 1, p[4]);
    }
    var ty = y + Math.round(h * 0.62); R(x, ty, w, 2, p[4]); R(x, ty + 1, w, 1, p[1]);        /* the tie */
    R(side > 0 ? x : x + w - 1, ty + 2, 1, 4, p[4]);
  }

  /* the same painter, let through only where span(row) says: pairs of [from, to) */
  function clip(R, span) {
    return function (x, y, w, h, c) {
      for (var j = y; j < y + h; j++) {
        var s = span(j);
        if (s) for (var i = 0; i < s.length; i += 2) { var a = Math.max(x, s[i]), b = Math.min(x + w, s[i + 1]); if (b > a) R(a, j, b - a, 1, c); }
      }
    };
  }
  /* foliage: tufts that overlap downward, lit from above; inside(x, y) gives -1 or a tone 0..1, broken into clumps */
  function leaves(R, x0, y0, x1, y1, inside, p, seed) {
    for (var y = y0, r = 0; y < y1; y += 4, r++) for (var x = x0 + (r & 1) * 4; x < x1; x += 7) {
      var h = hash(x, y, seed), X = x + ((h * 5) | 0) - 2, k = inside(X + 3, y + 2);
      if (k < 0) continue;
      var t = Math.max(1, Math.min(4, Math.round(k * 3 + (vn(X / 13, y / 8, seed + 3) - 0.5) * 3.2 + 0.4)));
      if (h > 0.45) { R(X, y + 1, 8, 5, p[t]); R(X + 1, y, 5, 1, p[t]); R(X + 1, y + 1, 3, 1, p[t + 1]); R(X + 2, y, 2, 1, p[t + 1]); R(X + 5, y + 5, 3, 1, p[t - 1]); R(X + 7, y + 2, 1, 3, p[t - 1]); R(X, y + 5, 2, 1, p[t - 1]); }
      else { R(X + 1, y, 6, 6, p[t]); R(X, y + 2, 8, 3, p[t]); R(X + 2, y, 3, 1, p[t + 1]); R(X + 1, y + 2, 2, 1, p[t + 1]); R(X + 4, y + 3, 2, 1, p[t - 1]); R(X + 2, y + 5, 4, 1, p[t - 1]); }
    }
  }

  /* ── the house ───────────────────────────────────────────────────── */
  var RUG_BED = ['#2C2348', '#4A3A72', '#5E4C8C', '#A0506C', '#C8B08C', '#CFA468'];
  var RUG_HALL = ['#46202E', '#7A3440', '#944850', '#B88452', '#C8A878', '#D8B47C'];
  var RUG_DEN = ['#1E3840', '#33565A', '#446E6C', '#B0684C', '#C4AC84', '#D0A468'];
  var RUG_STUDY = ['#3A1F30', '#643448', '#7C465A', '#4E6E66', '#B89C78', '#C09860'];
  var MOONWOOD = ['#4C4668', '#66608A', '#8580A6', '#9A95B8', '#B0ACC8', '#CBC8DA'];
  var MOONRUG = ['#4E4C84', '#7370AC', '#8A88C2', '#B490B8', '#D8D2E0', '#D6CCD8'];

  function paintHouse(R, map) {
    var W = map[0].length, H = map.length, x, y, i, a, x1, k;
    for (i = 0; i < AREA.length; i++) {
      a = AREA[i];
      if (a[4] === 'checker') { for (y = a[1]; y <= a[3]; y++) for (x = a[0]; x <= a[2]; x++) checker(R, x, y); }
      else if (a[4] === 'concrete') concrete(R, a[0] * T, a[1] * T, (a[2] + 1) * T, (a[3] + 1) * T);
      else boards(R, a[0] * T, a[1] * T, (a[2] + 1) * T, (a[3] + 1) * T, a[4], i * 7 + 1);
    }
    /* the sill between the boards and the tiles */
    R(21 * T, 16 * T, 3, 3 * T, HONEY[3]); R(21 * T, 16 * T, 1, 3 * T, HONEY[5]); R(21 * T + 3, 16 * T, 1, 3 * T, HONEY[0]);
    floorThings(R);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (wall(map, x, y)) { capCell(R, map, x, y); continue; }
      if (wall(map, x - 1, y)) R(x * T, y * T, 2, T, 'rgba(24,14,34,0.42)');
      if (wall(map, x + 1, y)) R(x * T + T - 1, y * T, 1, T, 'rgba(24,14,34,0.42)');
      if (wall(map, x, y - 1)) { R(x * T, y * T, T, 2, 'rgba(24,14,34,0.5)'); R(x * T, y * T + 2, T, 1, 'rgba(24,14,34,0.25)'); }
    }
    for (y = 0; y < H - 1; y++) for (x = 0; x < W; x = x1) {
      x1 = x + 1;
      if (!wall(map, x, y) || wall(map, x, y + 1)) continue;
      k = x === 21 ? 'den' : areaAt(x, y + 1)[5];
      while (x1 < W && x1 !== 21 && wall(map, x1, y) && !wall(map, x1, y + 1) && areaAt(x1, y + 1)[5] === k) x1++;
      face(R, x * T, x1 * T, (y + 1) * T, k);
    }
    jamb(R, 5 * T, 9 * T); jamb(R, 16 * T, 9 * T); jamb(R, 28 * T, 9 * T); jamb(R, 12 * T, 14 * T);
    bedroom(R); study(R); workshop(R); hall(R); den(R); kitchen(R);
  }

  /* what lies flat: rugs, the moon on the boards, paper, shoes */
  function floorThings(R) {
    var i;
    rug(R, 50, 66, 62, 30, RUG_BED);
    /* the moon through the four panes, slid down to the left; a crisp cool patch over boards and rug alike */
    var M = clip(R, function (y) {
      if (y < 40 || y >= 84 || (y >= 61 && y < 64)) return null;
      var s = (y - 40) >> 2 << 1;
      return [70 - s, 80 - s, 83 - s, 93 - s];
    });
    boards(M, 0, 0, 11 * T, 8 * T, MOONWOOD, 1); rug(M, 50, 66, 62, 30, MOONRUG);
    /* the corner somebody always trips on */
    for (i = 0; i < 9; i++) R(112 - i, 87 + i, i + 1, 1, OAK[i > 6 ? 1 : 2]);
    for (i = 0; i < 9; i++) { R(103 + i, 95 - i, 9 - i - (i > 6 ? 0 : 1), 1, i ? '#8E7C96' : '#5A4A6A'); R(103 + i, 95 - i, 1, 1, '#C8B8C4'); }
    /* books left open, a sock, a pad */
    put(R, ['.aaaa.aaaa.', 'awwwwawwwwa', 'awllwawllwa', 'awwwwawwwwa', 'awlwwawwlwa', 'aaaaaaaaaaa', '.ddddddddd.'], { a: '#7A3E52', w: '#CFC6C6', l: '#8E86A0', d: OAK[0] }, 122, 72);
    R(134, 60, 10, 6, '#41618A'); R(134, 60, 10, 1, '#6A8AB0'); R(135, 65, 9, 1, LINEN[2]); R(136, 57, 9, 3, '#94784A'); R(136, 57, 9, 1, '#BC9C62'); R(134, 66, 11, 1, OAK[0]);
    put(R, ['.sss..', '.sws..', '.sss..', '.ssss.', '..ssws', '...sss'], { s: '#A8627C', w: '#D8A0AC' }, 24, 86);
    put(R, ['ss....', 'ssss..', '.sswss', '..ssss'], { s: '#A8627C', w: '#D8A0AC' }, 32, 96);
    /* the cat's bed, with the cat's blanket */
    put(R, ['.....hhhhhhhh.....', '...hhHHHHHHHHhh...', '..hHhrrrrrrrrhHh..', '.hHhrbbbbbbbbrhHh.', 'hHhrbbwwbbbbbbrhHh', 'hHhbbwwwwbbwwbbhHh', 'hhhbbbwwbbwwwwbhhh', 'hhhhbbbbbbbwwbhhhh', 'rhhhhhbbbbbbhhhhhr', 'rrhhhhhhhhhhhhhhrr', '.rrhhrhhrhhrhhrrr.', '..drrrrrrrrrrrrd..', '....dddddddddd....'],
      { r: '#7E4C44', h: '#B27E60', H: '#DCAC80', b: '#7A3A50', w: '#C47880', d: OAK[0] }, 141, 76);

    rug(R, 226, 58, 78, 36, RUG_STUDY);
    /* his papers, still where the draught put them */
    [[214, 62], [310, 70], [318, 60], [302, 96], [200, 88]].forEach(function (p, n) {
      R(p[0], p[1] + 1, 9, 10, WALNUT[0]); R(p[0], p[1], 9, 10, n & 1 ? '#B8AEB0' : '#CBC2BC'); R(p[0], p[1], 9, 1, '#E2DAD0');
      R(p[0] + 2, p[1] + 3, 5, 1, '#857C92'); R(p[0] + 2, p[1] + 5, 4, 1, '#857C92'); if (n === 1) R(p[0] + 2, p[1] + 7, 3, 1, '#A8485C'); else R(p[0] + 2, p[1] + 7, 5, 1, '#857C92');
    });

    /* the workshop: oil, chalk, curls of shaved wood */
    put(R, ['...oooo....', '.ooooooooo.', 'oosooooooo.', 'ooooooooooo', '.oooooooo..', '...ooo.....'], { o: '#3E3C4C', s: '#6A6A86' }, 430, 78);
    ln(R, 392, 64, 392, 100, 1, 1, '#8C8A9A'); ln(R, 424, 64, 424, 100, 1, 1, '#8C8A9A'); R(392, 100, 33, 1, '#8C8A9A'); R(400, 104, 7, 1, '#8C8A9A'); R(410, 104, 4, 1, '#8C8A9A');
    [[474, 56], [488, 62], [503, 55], [516, 66], [482, 70]].forEach(function (p, n) { put(R, n & 1 ? ['.cc', 'c..', 'cd.', '.c.'] : ['cc..', '..c.', 'dcc.'], { c: '#C09A6A', d: '#805B47' }, p[0], p[1]); });

    runner(R, 24, 160, 530, 20, RUG_HALL);
    /* the mat, boots, and the outdoors that came in with them */
    R(17, 156, 6, 26, '#4A3834'); R(17, 156, 1, 26, '#7A5F4C'); for (i = 158; i < 181; i += 3) R(18, i, 4, 1, '#8A6C54');
    put(R, ['bbb...', 'blb...', 'bbb...', 'bblbb.', 'bbbbbb', 'dddddd'], { b: '#4C4A60', l: '#7C7A92', d: '#2A2030' }, 36, 146);
    put(R, ['bbb...', 'blb...', 'bbb...', 'bblbb.', 'bbbbbb', 'dddddd'], { b: '#A85A5C', l: '#D08C80', d: '#2A2030' }, 45, 147);

    rug(R, 40, 250, 144, 66, RUG_DEN);
    /* a game left half played, a cushion each side */
    R(98, 304, 22, 12, '#2A2030'); R(98, 303, 22, 12, '#A07955'); R(98, 303, 22, 1, '#C8A070');
    for (i = 0; i < 20; i++) if ((i + ((i / 5) | 0)) & 1) R(99 + (i % 5) * 4, 304 + ((i / 5) | 0) * 3 - (i > 14 ? 1 : 0), 4, 2, '#4A3438');
    R(104, 302, 2, 3, '#E2D8D0'); R(112, 306, 2, 3, '#A8485C'); R(108, 308, 2, 3, '#E2D8D0');
    cushion(R, 66, 300, ['#4A2A3C', '#8A4A5C', '#AE6A72']); cushion(R, 134, 302, ['#2C3458', '#50608E', '#7A8AB4']);
    /* a basket of wool by the lamp */
    put(R, ['...pp..bbb..', '..pPPpbBBbb.', '.pPpppbbBbb.', 'wwwwwwwwwwww', 'kwKwKwKwKwKk', 'wkwKwKwKwKwk', 'kwKwKwKwKwKk', '.kkkkkkkkkk.', '..dddddddd..'], { p: '#A85A7C', P: '#D08CA4', b: '#5A7098', B: '#8CA2C0', w: '#B08A5C', K: '#94714C', k: '#6A4A3A', d: CHEST[0] }, 182, 238);
    ln(R, 178, 249, 170, 256, 1, 1, '#D08CA4'); ln(R, 170, 256, 160, 254, 1, 1, '#D08CA4');
    /* a toy railway, still running to the timetable in somebody's head */
    for (i = 0; i < 56; i++) { var an = i / 56 * 6.2832, tx = Math.round(270 + Math.cos(an) * 38), ty = Math.round(279 + Math.sin(an) * 19); R(tx - 2, ty - 1, 6, 3, i & 1 ? CHEST[4] : CHEST[1]); }
    for (i = 0; i < 180; i++) { an = i / 180 * 6.2832; tx = Math.cos(an); ty = Math.sin(an); R(Math.round(270 + tx * 40), Math.round(278 + ty * 21), 2, 1, IRON[4]); R(Math.round(270 + tx * 36), Math.round(278 + ty * 17), 2, 1, IRON[3]); }
    put(R, ['....kk........................', '....kk..KKKK..................', '..rrrr..KwwK..gggggg..yyyyyy..', '.rRRRRrrrrrr..GGGGGG..YYYYYY..', '.rrrrrrrrrrr--gggggg--yyyyyy--', '.dddddddddddd.dddddd..dddddd..', '..oo..oo.oo...o....o..o....o..'], { r: '#A8485C', R: '#DC8A88', k: '#2A2636', K: '#6A3040', w: '#D8CEC4', g: '#4C7488', G: '#8CB4BC', y: '#B88A48', Y: '#E0BC78', d: '#3A2A38', o: '#1C1626', '-': '#2A2636' }, 254, 291);
    put(R, ['...rrr...', '..rRRrr..', '.rRrrrrr.', 'wwwwwwwww', 'wkwwkkwwk', 'wkwwkkwwk', 'ddddddddd'], { r: '#A8485C', R: '#DC8A88', w: '#C8BCA8', k: '#4A3A50', d: CHEST[0] }, 266, 270);
    leaves(R, 246, 270, 258, 280, function (x, y) { return x > 246 && x < 258 && y > 270 ? 0.5 : -1; }, LEAF, 5); R(287, 268, 3, 9, WOOD[3]); leaves(R, 282, 262, 294, 271, function (x, y) { return 0.6; }, LEAF, 8);

    /* the kitchen: a rag rug at the sink, a saucer */
    R(370, 244, 40, 12, '#54506E'); for (i = 0; i < 4; i++) { R(370, 244 + i * 3, 40, 2, ['#8E5A68', '#6A82A0', '#B8A080', '#6E8A74'][i]); R(370, 244 + i * 3, 40, 1, ['#AE7A80', '#8CA4BC', '#D2BC9A', '#8EAA8C'][i]); }
    R(368, 245, 2, 10, LINEN[1]); R(410, 245, 2, 10, LINEN[1]);
    put(R, ['.wwwwwwww.', 'wbbbbbbbbw', 'wbBBbbbbbw', 'dwwwwwwwwd', '.dddddddd.'], { w: '#C6BECB', b: '#7C98B8', B: '#B4CCDC', d: '#4C5068' }, 516, 262);
  }
  function cushion(R, x, y, c) {
    R(x + 1, y + 12, 16, 2, '#22202E'); R(x + 1, y, 16, 13, c[1]); R(x, y + 2, 18, 9, c[1]); R(x + 2, y, 14, 1, c[2]); R(x + 1, y + 1, 1, 3, c[2]); R(x + 2, y + 12, 14, 1, c[0]); R(x + 17, y + 3, 1, 7, c[0]);
    R(x + 8, y + 5, 2, 2, c[0]); R(x + 5, y + 3, 2, 1, c[2]); R(x + 11, y + 9, 2, 1, c[0]);
  }
  /* legs, drawers and a lit top: every desk and bench in the house */
  function desk(R, x, y, w, h, p, drawers) {
    var top = y - h, i, dw;
    foot(R, x, y - 1, w, ['#1C1420', '#1C1420']);
    R(x + 1, top + 7, w - 2, h - 8, p[1]);
    R(x + 1, top + 7, 4, h - 8, p[2]); R(x + 1, top + 7, 1, h - 8, p[4]); R(x + w - 5, top + 7, 4, h - 8, p[2]); R(x + w - 5, top + 7, 1, h - 8, p[3]);
    dw = drawers ? Math.floor((w - 12) / drawers) : 0;
    for (i = 0; i < drawers; i++) { box(R, x + 6 + i * dw, top + 8, dw - 1, h - 12 > 7 ? 7 : h - 11, p, 2); R(x + 5 + i * dw + (dw >> 1) - 1, top + 10, 3, 1, BRASS[2]); }
    R(x, top, w, 7, p[3]); R(x, top, w, 1, p[5]); R(x, top + 5, w, 1, p[4]); R(x, top + 6, w, 1, p[1]);
    for (i = x + 4; i < x + w - 9; i += 13) R(i, top + 2 + (i & 1), 7, 1, p[2]);
  }

  function bedroom(R) {
    var i, j;
    /* over the bed: a moon chart and two photographs */
    R(19, 9, 13, 14, '#26243E'); R(19, 9, 13, 1, '#4C4870'); put(R, ['..ccc..', '.cc....', 'cc.....', 'cc.....', 'cc.....', '.cc....', '..ccc..'], { c: '#C8BCA0' }, 22, 11); R(21, 20, 9, 1, '#8A82A8'); R(18, 8, 2, 2, '#A8627C'); R(31, 8, 2, 2, '#A8627C');
    R(35, 10, 8, 9, LINEN[2]); R(36, 11, 6, 5, '#5C7098'); R(38, 13, 2, 3, '#C8A488'); R(43, 14, 7, 8, LINEN[1]); R(44, 15, 5, 4, '#8A5A6C'); R(46, 16, 2, 3, '#2C2438'); R(38, 9, 2, 1, '#A8627C');
    /* the bed: turned posts, a patched quilt, one good pillow and one flat one */
    foot(R, 17, 63, 31, ['#1C1420', '#1C1420']);
    R(16, 24, 32, 10, WOOD[2]); R(18, 22, 28, 3, WOOD[2]); R(18, 22, 28, 1, WOOD[5]); R(16, 24, 32, 1, WOOD[4]); R(20, 26, 24, 5, WOOD[1]); R(20, 26, 24, 1, WOOD[0]); R(31, 25, 2, 7, WOOD[3]);
    for (i = 0; i < 2; i++) { R(15 + i * 31, 20, 3, 42, WOOD[2]); R(15 + i * 31, 20, 1, 42, WOOD[4]); R(15 + i * 31, 18, 3, 3, WOOD[4]); R(15 + i * 31, 18, 2, 1, WOOD[5]); }
    R(18, 31, 28, 31, LINEN[1]); R(18, 31, 28, 1, LINEN[2]);
    R(19, 31, 13, 8, LINEN[2]); R(20, 30, 11, 1, LINEN[3]); R(20, 31, 11, 2, LINEN[3]); R(24, 34, 5, 1, LINEN[1]); R(22, 35, 3, 1, LINEN[1]); R(19, 38, 13, 1, LINEN[0]);
    R(33, 32, 12, 7, '#AEB4D0'); R(34, 31, 10, 1, '#D0D4E4'); R(37, 34, 5, 1, '#8890B4'); R(33, 38, 12, 1, '#6A7098');
    var Q = [['#5A4A86', '#7A6AA6'], ['#A0566E', '#C27C86'], ['#4C7488', '#7098A4'], ['#B88A58', '#D6AE78'], ['#5C7A64', '#809E80'], ['#84517C', '#A8749A']];
    for (j = 0; j < 4; j++) for (i = 0; i < 4; i++) {
      var c = Q[(i * 5 + j * 3 + ((i * j) >> 1)) % 6], qx = 18 + i * 7, qy = 41 + j * 5;
      R(qx, qy, 7, 5, c[0]); R(qx, qy, 6, 1, c[1]); R(qx, qy, 1, 4, c[1]);
      if ((i + j) % 3 === 0) { R(qx + 3, qy + 2, 2, 2, c[1]); } else if ((i + j) % 3 === 1) R(qx + 2, qy + 2, 4, 1, c[1]);
      R(qx, qy + 4, 7, 1, '#3C2F5C');
    }
    R(18, 39, 28, 3, LINEN[3]); R(18, 41, 28, 1, LINEN[0]); R(26, 39, 6, 1, LINEN[2]);
    ln(R, 25, 46, 23, 58, 1, 2, '#3C2F5C'); ln(R, 39, 44, 41, 55, 1, 2, '#3C2F5C');
    R(16, 60, 32, 3, WOOD[3]); R(16, 60, 32, 1, WOOD[5]); R(16, 62, 32, 1, WOOD[1]);
    /* the moth, who sleeps here too */
    put(R, ['.w.....w.', 'wWw.a.wWw', 'wwWbkbWww', '.wwbbbww.', '..wbkbw..', '...bbb...'], { w: '#B49CC4', W: '#DCCCE0', b: '#8A6A5C', k: '#2A2030', a: '#8A6A5C' }, 19, 35);
    put(R, ['pp.pp..', 'PPpPPp.', 'pppppp.', 'dddddd.'], { p: '#8E5A80', P: '#C08AAC', d: OAK[0] }, 50, 57);

    /* the bedside table and the lamp with the fringe */
    foot(R, 49, 47, 14, ['#1C1420', '#1C1420']); box(R, 49, 35, 14, 12, WOOD, 2); R(48, 33, 16, 4, WOOD[3]); R(48, 33, 16, 1, WOOD[5]); R(48, 36, 16, 1, WOOD[1]); box(R, 51, 39, 10, 5, WOOD, 3); R(55, 41, 2, 1, BRASS[2]);
    R(49, 32, 5, 2, '#A0566E'); R(49, 32, 5, 1, '#C27C86');
    R(57, 28, 1, 5, BRASS[1]); R(55, 32, 5, 2, BRASS[1]); R(55, 32, 5, 1, BRASS[2]);
    put(R, ['....yyy....', '...yYYyy...', '..yYYYyyy..', '..yYYyyyo..', '.yYYyyyyoo.', '.yYYyyyooo.', 'ooooooooooo', 'r.r.r.r.r.r', 'r.r.r.r.r.r'], { y: '#FFC860', Y: '#FFE08A', o: '#F09A48', r: '#B0586C' }, 52, 19);

    /* the window */
    sash(R, 68, 11, 24, 16, 2, 2, true);
    R(62, 7, 36, 2, BRASS[1]); R(62, 7, 36, 1, BRASS[2]); R(61, 6, 2, 4, BRASS[2]); R(97, 6, 2, 4, BRASS[2]);
    curtain(R, 63, 9, 8, 24, ['#3A1F38', '#5C3050', '#7E4466', '#9E5E7C', '#C48898'], 1); curtain(R, 89, 9, 8, 24, ['#3A1F38', '#5C3050', '#7E4466', '#9E5E7C', '#C48898'], -1);
    put(R, ['.l.l.', 'lLlLl', '.lLl.', '.ppp.', '.pPp.'], { l: LEAF[3], L: LEAF[5], p: '#8E5444', P: '#B87A5C' }, 77, 24);

    /* the desk under the shelf; the console draws its own screen, this is the set it sits in */
    R(99, 17, 30, 2, WOOD[4]); R(99, 17, 30, 1, WOOD[5]); R(99, 19, 30, 1, WOOD[0]); R(102, 20, 2, 2, WOOD[1]); R(124, 20, 2, 2, WOOD[1]);
    put(R, ['.p...p.', '.pp.pp.', 'ppppppp', 'pkppkpp', 'ppPPppp', '.ppppp.', 'pp.p.pp'], { p: '#C08AA0', P: '#E4B8C0', k: '#2A2030' }, 100, 10);
    spines(R, 109, 117, 17, 7, 31);
    put(R, ['..g..', '.gGg.', 'ggGgg', '.gGg.', '.ooo.', '.oOo.'], { g: LEAF[3], G: LEAF[5], o: '#8E5444', O: '#B87A5C' }, 119, 11);
    R(125, 12, 3, 5, '#5C7098'); R(125, 12, 3, 1, '#8CA2C0');
    desk(R, 96, 47, 32, 15, HONEY, 2);
    R(111, 22, 18, 15, '#8A8494'); R(111, 22, 18, 1, '#C2BCC4'); R(111, 22, 1, 15, '#ACA6B2'); R(128, 22, 1, 15, '#5E586C'); R(111, 36, 18, 1, '#4A445A'); R(113, 24, 14, 11, '#2A2638'); R(125, 35, 2, 1, '#FF6A5A'); R(114, 35, 6, 1, '#5E586C'); R(114, 37, 12, 1, '#2A2638');
    put(R, ['.wwww..', 'wWWwww.', 'wwwwwdw', 'wwwwwdw', '.www.dd'], { w: '#A8627C', W: '#D8A0AC', d: '#7A4058' }, 97, 29);
    R(105, 33, 5, 3, '#3C3A50'); R(105, 33, 5, 1, '#6A6884'); R(106, 34, 1, 1, '#C8627C'); ln(R, 110, 35, 113, 36, 1, 1, '#2A2638');
    R(98, 35, 5, 3, LINEN[2]); R(99, 36, 3, 1, LINEN[0]);
    /* the wardrobe, a jacket on its door, a suitcase and a bear on top */
    foot(R, 143, 47, 17, ['#1C1420', '#1C1420']);
    R(143, 9, 17, 38, DARKW[2]); R(142, 7, 19, 3, DARKW[4]); R(142, 7, 19, 1, DARKW[5]); R(142, 9, 19, 1, DARKW[1]);
    for (i = 0; i < 2; i++) { box(R, 144 + i * 8, 11, 7, 33, DARKW, 3); box(R, 145 + i * 8, 13, 5, 11, DARKW, 2); box(R, 145 + i * 8, 27, 5, 14, DARKW, 2); }
    R(150, 25, 1, 3, BRASS[2]); R(152, 25, 1, 3, BRASS[2]); R(143, 44, 17, 3, DARKW[1]);
    put(R, ['b.bb.', 'bbbbb', 'bkbkb', 'bbBbb', 'bbbbb'], { b: '#94684E', B: '#CDA572', k: '#2A2030' }, 144, 2); R(151, 3, 8, 4, '#5C7088'); R(151, 3, 8, 1, '#88A0B0'); R(154, 2, 2, 1, BRASS[1]);
    put(R, ['..k..', '.jjj.', 'jjJjj', 'jjJjj', 'jjjJj', 'jjjJj', 'jjJjj', 'jj.jj', 'j...j'], { k: BRASS[2], j: '#6C4A78', J: '#9A74A0' }, 154, 14);
    /* small lights on a wire, crown to crown */
    var px = 100, col = ['#FFC04C', '#FF7A9C', '#7CD0FF'];
    for (i = 0; i < 4; i++, px += 11) { ln(R, px, 8, px + 5, 10, 1, 1, '#2A2030'); ln(R, px + 5, 10, px + 11, 8, 1, 1, '#2A2030'); R(px + 5, 11, 1, 2, col[i % 3]); }
  }

  function study(R) {
    shelves(R, 175, 5, 34, 43, 4, 12, DARKW); foot(R, 175, 47, 34, ['#1C1420', '#1C1420']);
    put(R, ['..www..', '.wwwww.', '.wkwkw.', '.wwwww.', '..www..', '..w.w..'], { w: '#C6BCB0', k: '#2A2030' }, 196, 11);
    /* a ladder along the shelves */
    ln(R, 204, 7, 212, 46, 2, 1, WOOD[4]); ln(R, 198, 8, 205, 47, 2, 1, WOOD[3]); for (var i = 0; i < 6; i++) R(200 + i, 12 + i * 6, 7, 2, WOOD[4]);
    /* the window behind his chair */
    sash(R, 254, 10, 20, 12, 2, 1); curtain(R, 249, 8, 6, 20, ['#1C2E34', '#2C4850', '#3E6468', '#5A8484', '#C09860'], 1); curtain(R, 273, 8, 6, 20, ['#1C2E34', '#2C4850', '#3E6468', '#5A8484', '#C09860'], -1); R(247, 7, 34, 2, BRASS[1]); R(247, 7, 34, 1, BRASS[2]);
    /* star charts, pinned over one another */
    R(229, 9, 15, 12, '#2C3258'); R(229, 9, 15, 1, '#5A628E'); R(232, 12, 2, 1, '#D8D4E4'); R(237, 15, 2, 1, '#D8D4E4'); R(240, 11, 1, 1, '#D8D4E4'); ln(R, 233, 12, 237, 15, 1, 1, '#7A82AC'); ln(R, 238, 15, 240, 11, 1, 1, '#7A82AC');
    R(284, 9, 13, 13, '#B8A888'); R(284, 9, 13, 1, '#D8C8A4'); R(286, 12, 6, 1, '#7A6A6C'); R(286, 14, 9, 1, '#7A6A6C'); R(288, 16, 5, 4, '#6A8A8C'); R(286, 18, 2, 1, '#A8485C');
    desk(R, 239, 47, 50, 17, DARKW, 3);
    R(270, 32, 11, 3, '#CBC2BC'); R(270, 32, 11, 1, '#E2DAD0'); R(272, 31, 9, 1, '#B8AEB0'); R(255, 32, 3, 3, '#26304E'); R(255, 31, 2, 1, '#5A628E'); ln(R, 257, 30, 260, 26, 1, 1, '#C6BECB');
    spines(R, 281, 287, 32, 7, 77);
    /* the telescope, still pointed at where he was looking */
    ln(R, 325, 25, 321, 38, 1, 2, WOOD[3]); ln(R, 326, 25, 326, 39, 2, 1, WOOD[4]); ln(R, 327, 25, 332, 38, 1, 2, WOOD[3]); R(324, 23, 5, 3, BRASS[0]); R(324, 23, 5, 1, BRASS[2]);
    ln(R, 319, 25, 332, 15, 3, 4, BRASS[1]); ln(R, 319, 25, 332, 15, 3, 1, BRASS[2]); ln(R, 319, 28, 332, 18, 3, 1, BRASS[0]); R(332, 12, 4, 7, IRON[2]); R(332, 12, 4, 1, IRON[4]); R(317, 26, 3, 3, IRON[1]);
    /* the filing cabinet, the globe */
    foot(R, 336, 47, 16, ['#1C1420', '#1C1420']); R(336, 20, 16, 27, '#46585A'); R(336, 20, 16, 1, '#7A9490'); R(336, 20, 1, 27, '#5E7674'); R(351, 20, 1, 27, '#2C3A40');
    for (i = 0; i < 3; i++) { R(338, 22 + i * 8, 12, 7, '#50666A'); R(338, 22 + i * 8, 12, 1, '#7A9490'); R(338, 28 + i * 8, 12, 1, '#2C3A40'); R(342, 24 + i * 8, 4, 1, BRASS[2]); }
    R(347, 38, 5, 1, '#CBC2BC');
    put(R, ['...bbbb..n', '..bgBBbb.n', '.bggBgBbbn', '.bgBBggbbn', '.bBBBggbdn', '.bbgBBbddn', '..bggbbdn.', '...bbdd.n.', '....nnnn..', '.....n....', '...nnnnn..'], { b: '#3E6488', B: '#6A94AC', g: '#7E9A62', d: '#2C4464', n: BRASS[1] }, 339, 9);
  }

  function workshop(R) {
    var i, j;
    /* blueprint and a calendar nobody turned */
    R(428, 10, 25, 17, '#3A5C98'); R(428, 10, 25, 1, '#7A9CC8'); R(431, 13, 8, 6, '#5C80B4'); R(432, 14, 6, 4, '#3A5C98'); R(442, 14, 8, 1, '#A8C0DC'); R(442, 17, 6, 1, '#A8C0DC'); ln(R, 432, 24, 449, 21, 1, 1, '#A8C0DC'); R(427, 9, 2, 2, BRASS[2]); R(452, 9, 2, 2, BRASS[2]);
    /* the pegboard and the tools on it, each inside its painted outline */
    R(460, 8, 72, 21, '#6E5442'); R(460, 8, 72, 1, '#9A7A58'); R(460, 28, 72, 1, '#3E2C2C'); for (j = 11; j < 28; j += 4) for (i = 463; i < 530; i += 4) R(i, j, 1, 1, '#4E3A34');
    put(R, ['mmmmm.', 'mMMmmm', '..hH..', '..hH..', '..hH..', '..hH..', '..hH..', '..hH..', '..hH..', '..hh..'], { m: IRON[3], M: IRON[5], h: '#8E5444', H: '#B87A5C' }, 465, 12);
    put(R, ['M...M', 'Mm.Mm', '.mMm.', '.rmr.', '.r.r.', 'rr.rr', 'r...r', 'r...r', 'r...r'], { m: IRON[3], M: IRON[5], r: '#B04A54' }, 477, 12);
    put(R, ['h...........', 'hhMMMMMMMMMM', 'hHMmmmmmmmm.', 'hhm.m.m.m...'], { m: IRON[3], M: IRON[5], h: '#8E5444', H: '#D8A070' }, 488, 13);
    put(R, ['MM.', '.M.', '.M.', '.M.', '.y.', '.y.', '.y.'], { M: IRON[5], y: '#C8963C' }, 489, 19); put(R, ['MM.', '.M.', '.M.', '.y.', '.y.', '.y.'], { M: IRON[5], y: '#5A90A4' }, 495, 19);
    put(R, ['.MMM.', 'M...M', 'M...M', '.MMM.', '..m..', '..m..', '..m..', '..m..', '.MMM.', 'M...M', '.M.M.'], { m: IRON[3], M: IRON[5] }, 505, 12);
    R(516, 13, 9, 9, '#4A5C78'); R(516, 13, 9, 1, '#7A90A8'); R(518, 15, 5, 5, '#26283A'); R(520, 16, 1, 3, '#E08A48');
    /* the bench: a vice, tins, and the clockwork dog */
    desk(R, 463, 47, 66, 17, WOOD, 4);
    put(R, ['mmmmmmm.', 'MMMMMMMm', '.mm.mm.h', '..mmm..h', '..mmm...'], { m: IRON[2], M: IRON[4], h: IRON[5] }, 466, 26);
    put(R, ['k.k.........', 'kbkb.......t', 'bybb......t.', 'bbbbbBBBBbt.', '.kbBbbgbbbb.', '..bbbgygbbb.', '..bbbbgbbbb.', '..bb.....bb.', '..bb.....bb.'], { b: '#A8784A', B: '#DCB070', k: '#6A4A3A', y: '#7CE0E8', g: '#5E4038', t: BRASS[2] }, 488, 23);
    R(504, 28, 5, 5, '#4C7488'); R(504, 28, 5, 1, '#8AB0B8'); R(510, 27, 5, 6, '#A0566E'); R(510, 27, 5, 1, '#D08C90'); R(511, 23, 1, 4, WOOD[4]); R(513, 22, 1, 5, WOOD[5]); R(518, 31, 8, 3, IRON[3]); R(518, 31, 8, 1, IRON[5]);
    /* the steel shelves */
    foot(R, 543, 63, 17, ['#1C1420', '#1C1420']); R(543, 8, 17, 55, '#2C2A38');
    for (i = 0; i < 4; i++) {
      var sy = 21 + i * 13;
      box(R, 545, sy - 8, 7, 8, [['#3E2A2C', '#6A4838', '#94684A', '#B4865C', '#D0A878', '#E0C090'], ['#22304A', '#34507A', '#46689A', '#6488B0', '#8AAAC4', '#A8C4D8'], ['#3C1C28', '#6A3440', '#904C54', '#B06A68', '#C88C80', '#D8A898'], ['#24382E', '#3C5A44', '#56785A', '#729470', '#92B088', '#B0C8A0']][i], 2);
      R(553, sy - 6, 5, 6, IRON[2]); R(553, sy - 6, 5, 1, IRON[4]); R(554, sy - 4, 3, 1, LINEN[1]);
      R(543, sy, 17, 2, IRON[3]); R(543, sy, 17, 1, IRON[5]); R(543, sy + 2, 17, 1, IRON[0]);
    }
    R(543, 8, 2, 55, IRON[3]); R(543, 8, 1, 55, IRON[5]); R(558, 8, 2, 55, IRON[2]); R(543, 7, 17, 2, IRON[4]);
    /* a crate by the door */
    foot(R, 368, 111, 16, ['#1C1420', '#1C1420']); box(R, 368, 97, 16, 14, WOOD, 3); R(368, 95, 16, 5, WOOD[4]); R(368, 95, 16, 1, WOOD[5]); R(368, 99, 16, 1, WOOD[1]); R(370, 101, 2, 9, WOOD[2]); R(380, 101, 2, 9, WOOD[2]); ln(R, 372, 109, 380, 102, 2, 1, WOOD[5]); R(372, 92, 8, 4, IRON[2]); R(372, 92, 8, 1, IRON[4]);
  }

  /* a shaded light on the wall; the pool under it is the ceiling prop's */
  function sconce(R, x, y) {
    R(x - 1, y + 5, 3, 6, BRASS[0]); R(x - 1, y + 5, 1, 6, BRASS[2]); R(x - 2, y + 10, 5, 2, BRASS[1]);
    put(R, ['..yyy..', '.yYYyo.', '.yYyyo.', 'yYYyyoo', 'ooooooo'], { y: '#FFC860', Y: '#FFE08A', o: '#F09A48' }, x - 3, y);
  }
  function hall(R) {
    var i;
    sconce(R, 104, 121); sconce(R, 312, 121); sconce(R, 504, 121);
    /* the coat stand: his coat, your scarf */
    foot(R, 18, 159, 13, ['#1C1420', '#1C1420']); R(23, 122, 3, 37, DARKW[3]); R(23, 122, 1, 37, DARKW[5]); R(18, 157, 13, 2, DARKW[2]); R(18, 157, 13, 1, DARKW[4]); R(17, 124, 15, 2, DARKW[3]); R(17, 122, 2, 3, DARKW[4]); R(30, 122, 2, 3, DARKW[4]);
    put(R, ['..ccccc...', '.cCCcccc..', 'cCCccccdc.', 'cCcccdccdc', 'cCcccdccdc', 'cCcccdccdc', 'cCcccdcddc', 'ccccbdccdc', 'cCcccdccdc', 'cCcccdccdc', 'cCccbdccdc', 'cCcccdccdc', 'ccccccdccd', '.ccccddcd.', '.cccc.ccd.'], { c: '#7A6250', C: '#A08668', d: '#4E3C3C', b: BRASS[2] }, 20, 128);
    put(R, ['rr', 'rR', 'rr', 'Rr', 'rr', 'rR', 'rr', 'r.', 'r.'], { r: '#A0485C', R: '#D07C80' }, 17, 127);
    /* umbrellas */
    R(38, 131, 8, 14, '#4A5E78'); R(38, 131, 8, 1, '#7A92A8'); R(38, 131, 1, 14, '#647C96'); R(40, 124, 1, 7, WOOD[4]); R(39, 123, 2, 1, WOOD[4]); R(43, 122, 1, 9, IRON[4]); R(44, 122, 1, 1, IRON[4]); R(42, 127, 3, 4, '#8E4A6A');
    /* how tall you were, on the jamb of your door */
    for (i = 0; i < 5; i++) R(98, 121 + i * 4 + (i & 1), 3 - (i & 1), 1, '#E2D8D0');
    /* the photographs, a cluster that kept growing */
    picture(R, 124, 122, 11, 9, '#7C98B0', ['..n....', '.nnn.f.', '.nnnfff', '..n..f.', '.nnn...'], { n: '#4A3438', f: '#D8C8B0' }); picture(R, 137, 120, 9, 12, '#C0A484', ['.kkk.', '.www.', '.www.', 'ppppp', 'ppppp', 'ppppp', 'ppppp', 'ppppp'], { k: '#4A3040', w: '#E0C0A4', p: '#6C4A78' });
    picture(R, 128, 133, 9, 7, '#6E8E72', ['.w...', 'www.b', '.w.bb'], { w: '#D8CEC4', b: '#4A3438' }); picture(R, 148, 124, 9, 8, '#4C5080', ['...cc', '..c..', '..c..', '...cc'], { c: '#D8D4E4' }); picture(R, 139, 134, 7, 6, '#B08890'); picture(R, 114, 124, 8, 8, '#C8BCA8', ['.gg.', 'gggg', '.gg.'], { g: '#8A5A6C' });
    /* a barometer, a shelf of keys and post, a mirror */
    R(204, 122, 15, 17, BRASS[1]); R(204, 122, 15, 1, BRASS[2]); R(205, 123, 13, 15, '#7C8CB4'); R(207, 125, 3, 8, '#AEBCD8'); R(211, 125, 1, 5, '#AEBCD8'); R(218, 122, 1, 17, BRASS[0]);
    R(228, 134, 24, 2, WOOD[4]); R(228, 134, 24, 1, WOOD[5]); R(228, 136, 24, 1, WOOD[0]); R(231, 130, 6, 4, LINEN[2]); R(232, 128, 6, 5, LINEN[3]); R(236, 129, 1, 1, '#A8485C'); for (i = 0; i < 3; i++) { R(233 + i * 6, 137, 1, 1, BRASS[2]); if (i !== 1) R(233 + i * 6, 138, 1, 4, IRON[4]); }
    put(R, ['.l.l..', 'lLlLl.', '.lLlLl', 'lLll..', '.pppp.', '.pPpp.'], { l: LEAF[3], L: LEAF[5], p: '#7098A4', P: '#A0C0C0' }, 243, 128);
    picture(R, 334, 121, 13, 10, '#8A9CB8', ['.........', '...ww....', '..wwww.g.', 'ggggggggg', 'GGGGGGGGG', 'ggggggggg'], { w: '#D8D4E4', g: '#5C7A64', G: '#7E9A78' });
    /* the hall table: a bowl, the telephone */
    foot(R, 352, 159, 16, ['#1C1420', '#1C1420']); R(353, 151, 2, 8, WOOD[2]); R(353, 151, 1, 8, WOOD[4]); R(365, 151, 2, 8, WOOD[2]); R(355, 153, 10, 3, WOOD[1]); R(351, 144, 18, 5, WOOD[3]); R(351, 144, 18, 1, WOOD[5]); R(351, 149, 18, 2, WOOD[2]); R(351, 150, 18, 1, WOOD[0]);
    put(R, ['wWWWWw', '.wwww.', '..dd..'], { w: '#7C98B0', W: '#B4CCDC', d: '#4C5878' }, 352, 142);
    put(R, ['kkkkkkkk', 'kK....Kk', '..kkkk..', '.kKwwkk.', '.kkwwkk.', 'kkkkkkkk'], { k: '#4A2A3C', K: '#8E5468', w: '#D8CEC4' }, 360, 139); ln(R, 367, 145, 369, 155, 1, 1, '#4A2A3C');
    /* a long case of small things you found, and the calendar with your week on it */
    R(386, 121, 40, 18, WOOD[1]); R(386, 121, 40, 1, WOOD[5]); R(386, 121, 1, 18, WOOD[4]); R(386, 129, 40, 1, WOOD[4]); R(386, 138, 40, 1, WOOD[0]);
    ['#C08AA0', '#8CA2C0', '#D2A858', '#8EAA8C', '#C6BECB', '#B87A5C', '#9A74A0'].forEach(function (c, n) { R(389 + (n % 4) * 9, (n > 3 ? 134 : 124) + (n & 1), 5, n > 3 ? 4 - (n & 1) : 5 - (n & 1), c); R(390 + (n % 4) * 9, (n > 3 ? 133 : 123) + (n & 1), 3, 1, c); });
    R(530, 121, 16, 18, LINEN[2]); R(530, 121, 16, 5, '#A0485C'); for (i = 0; i < 12; i++) R(532 + (i % 4) * 3 + ((i % 4) > 1 ? 1 : 0), 128 + ((i / 4) | 0) * 3, 2, 2, i === 6 ? '#A0485C' : LINEN[0]);
  }

  function den(R) {
    var i;
    shelves(R, 15, 196, 34, 44, 4, 41, OAK); foot(R, 15, 239, 34, ['#1C1420', '#1C1420']);
    R(20, 190, 9, 6, '#7098A4'); R(20, 190, 9, 1, '#A0C0C0'); R(22, 187, 1, 3, LEAF[4]); R(25, 185, 1, 5, LEAF[4]); R(24, 184, 3, 3, '#C08AA0'); R(21, 186, 3, 2, '#D2A858');
    /* the good picture: the four of you, in a boat */
    picture(R, 59, 200, 26, 16, '#54749A', ['......................', '..mm..................', '..mm......k..w........', '.......k..p..g..n.....', '.......r..p..g..n.....', '.....bbbbbbbbbbbbbbb..', '......bBBBBBBBBBBBb...', 'wwwwww.bbbbbbbbbbb.www', '..wwww..wwwwwwwww.....', 'wwww....wwww.....wwwww'], { m: '#E0D8C0', k: '#E2D8D0', w: '#7C9CBC', p: '#6C4A78', g: '#5C7A64', n: '#A0566E', r: '#50608E', b: '#6A4438', B: '#A07955' });
    /* the standard lamp */
    foot(R, 163, 239, 10, ['#1C1420', '#1C1420']); R(167, 211, 2, 27, BRASS[1]); R(167, 211, 1, 27, BRASS[2]); R(163, 236, 10, 3, BRASS[1]); R(163, 236, 10, 1, BRASS[2]);
    put(R, ['....yyyyy....', '...yYYyyyo...', '...yYYyyyo...', '..yYYYyyyyo..', '..yYYyyyyyo..', '.yYYYyyyyyoo.', '.yYYyyyyyyoo.', 'yYYYyyyyyyooo', 'ooooooooooooo', 'r.r.r.r.r.r.r', 'r.r.r.r.r.r.r'], { y: '#FFC860', Y: '#FFE08A', o: '#F09A48', r: '#B0586C' }, 161, 201);
    /* the cold hearth: brick, a mantel of keepsakes, dried flowers where the fire was */
    R(222, 206, 50, 18, '#5A3438'); for (i = 0; i < 5; i++) for (var x = 222 - (i & 1) * 4; x < 272; x += 9) { var bx = Math.max(222, x), bw = Math.min(272, x + 8) - bx; if (bw > 0) { R(bx, 206 + i * 4, bw, 3, hash(x, i, 6) > 0.6 ? '#9A5C54' : '#84494A'); R(bx, 206 + i * 4, bw, 1, '#B07468'); } }
    R(234, 210, 26, 15, '#1E1822'); R(233, 209, 28, 1, STONE[4]); R(233, 209, 1, 16, STONE[4]); R(260, 209, 1, 16, STONE[2]); R(236, 211, 22, 3, '#2C2430');
    put(R, ['..p..v.p...', '.pPp.vVpPp.', '..p.v.v.p..', '.v.g.g.g.v.', '..g.gGg.g..', '...gGgGg...', '..wwwwwww..', '..kwkwkwk..', '..wkwkwkw..'], { p: '#A8627C', P: '#D8A0AC', v: '#7A6AA6', V: '#A89CC8', g: LEAF[3], G: LEAF[4], w: '#B08A5C', k: '#6A4A3A' }, 242, 215);
    R(218, 202, 58, 4, OAK[4]); R(218, 202, 58, 1, OAK[5]); R(218, 205, 58, 1, OAK[1]); R(220, 206, 54, 1, OAK[0]); R(220, 224, 54, 4, STONE[3]); R(220, 224, 54, 1, STONE[5]); R(220, 228, 54, 1, STONE[0]);
    put(R, ['.bbbbb.', 'bwwkwwb', 'bwwkkwb', 'bwwwwwb', 'bbbbbbb'], { b: BRASS[1], w: LINEN[3], k: '#2A2030' }, 243, 197); R(224, 196, 3, 6, LINEN[2]); R(224, 196, 1, 6, LINEN[3]); R(229, 198, 3, 4, LINEN[2]); R(266, 195, 4, 7, '#7098A4'); R(266, 195, 1, 7, '#A0C0C0'); picture(R, 254, 195, 8, 7, '#C0A484');
    /* a window, its curtains half drawn */
    sash(R, 290, 200, 22, 15, 2, 2); R(283, 196, 36, 2, BRASS[1]); R(283, 196, 36, 1, BRASS[2]); curtain(R, 284, 198, 8, 24, ['#20304A', '#34507A', '#46689A', '#6488B0', '#C8A878'], 1); curtain(R, 310, 198, 8, 24, ['#20304A', '#34507A', '#46689A', '#6488B0', '#C8A878'], -1);
    /* the plant that will not die */
    foot(R, 322, 239, 13, ['#1C1420', '#1C1420']);
    leaves(R, 315, 204, 338, 228, function (x, y) { var a = (x - 328) / 10, b = (y - 216) / 11; return a * a + b * b < 1 ? 0.55 - b * 0.4 : -1; }, LEAF, 3);
    put(R, ['pPPpppppppd', '.pPppppppd.', '.pPppppppd.', '..pPppppd..', '..pPppppd..', '..ppppppd..'], { p: '#8E5444', P: '#C08464', d: '#5E3438' }, 323, 229);
  }

  function kitchen(R) {
    var i, C = ['#2C3846', '#40566A', '#54707E', '#6A8A92', '#8CAAA8', '#B4C8BC'];
    /* cupboards over */
    R(352, 194, 144, 13, C[2]); R(352, 193, 144, 1, C[5]); R(352, 207, 144, 1, C[0]);
    for (i = 0; i < 9; i++) if (i !== 4) { box(R, 353 + i * 16, 195, 14, 11, C, 3); box(R, 355 + i * 16, 197, 10, 7, C, 2); R(i & 1 ? 354 + i * 16 : 365 + i * 16, 201, 1, 2, BRASS[2]); }
    R(416, 194, 16, 13, WOOD[0]); R(416, 200, 16, 1, WOOD[4]); R(418, 196, 3, 4, '#A0566E'); R(422, 195, 3, 5, '#8CA2C0'); R(426, 197, 4, 3, LINEN[2]); R(418, 203, 5, 3, LINEN[2]); R(418, 202, 5, 1, LINEN[3]); R(424, 203, 5, 3, '#D2A858');
    /* cups on hooks, a towel, a timer */
    for (i = 0; i < 4; i++) { R(360 + i * 8, 208, 1, 2, BRASS[1]); put(R, ['wWw.', 'www.', 'www.'], { w: ['#A0566E', '#8CA2C0', '#C8B08C', '#7E9A78'][i], W: LINEN[3] }, 359 + i * 8, 210); }
    /* the counter */
    foot(R, 351, 239, 145, ['#1C1420', '#1C1420']); R(351, 219, 145, 20, C[1]);
    for (i = 0; i < 9; i++) { if (i === 5) continue; box(R, 353 + i * 16, 226, 14, 10, C, 3); R(358 + i * 16, 228, 4, 1, BRASS[2]); }
    R(351, 237, 145, 2, C[0]); R(350, 217, 147, 7, '#8A6448'); R(350, 217, 147, 1, '#C49A6C'); R(350, 222, 147, 1, '#A87E58'); R(350, 223, 147, 1, '#4A3034'); for (i = 356; i < 490; i += 17) R(i, 219 + (i & 1), 9, 1, '#74523E');
    /* sink */
    R(379, 217, 20, 6, IRON[4]); R(379, 217, 20, 1, IRON[5]); R(381, 218, 16, 4, IRON[1]); R(383, 220, 9, 2, '#4A6A8C'); R(388, 210, 2, 7, IRON[5]); R(388, 210, 5, 2, IRON[5]); R(392, 212, 1, 2, IRON[4]); R(385, 215, 2, 2, IRON[4]);
    R(400, 214, 9, 3, WOOD[3]); R(401, 210, 1, 5, LINEN[3]); R(403, 209, 4, 6, LINEN[2]); R(403, 209, 4, 1, LINEN[3]);
    /* bread, the jar that used to be full */
    put(R, ['..bbbbbb..', '.bBBbBBbb.', 'bBbbbbbbbb', 'bbbbbbbbbd', 'wwwwwwwwww'], { b: '#B07C4C', B: '#D8A870', d: '#7A5038', w: WOOD[4] }, 355, 213); R(367, 209, 7, 8, '#7C98B0'); R(367, 209, 7, 1, '#C49A6C'); R(368, 211, 2, 5, '#B4CCDC'); R(368, 214, 5, 2, '#B07C4C');
    /* the stove, the red pan, the kettle */
    R(431, 217, 26, 22, IRON[2]); R(431, 217, 26, 1, IRON[5]); R(431, 217, 1, 22, IRON[4]); R(432, 218, 24, 4, IRON[1]); R(434, 219, 7, 2, IRON[0]); R(446, 219, 7, 2, IRON[0]); R(431, 222, 26, 1, IRON[4]); R(434, 228, 20, 8, IRON[0]); R(434, 228, 20, 1, IRON[4]); R(436, 230, 12, 2, IRON[2]); for (i = 0; i < 4; i++) R(434 + i * 6, 224, 2, 2, i === 2 ? '#B04A54' : IRON[4]); R(431, 238, 26, 1, IRON[0]);
    put(R, ['..www..', '.w...w.', '.wwwww.', 'wWWwwwd', 'wWwwwwd', 'wwwwwdd'], { w: '#7098A4', W: '#B0D0CC', d: '#46687C' }, 445, 212);
    put(R, ['rRRRRRr....', 'rrrrrrrhhhh', '.ddddd.....'], { r: '#B04A54', R: '#DC8478', d: '#6A2C3C', h: '#4A3034' }, 433, 215);
    put(R, ['.g.gG.', 'gGgGg.', '.gGgGg', '.pppp.', '.pPpp.', '..pp..'], { g: LEAF[3], G: LEAF[5], p: '#8E5444', P: '#C08464' }, 462, 211); R(474, 212, 16, 5, WOOD[3]); R(474, 212, 16, 1, WOOD[5]); R(476, 208, 3, 4, '#C89A4C'); R(480, 209, 4, 3, '#A0566E'); R(485, 208, 3, 4, '#7E9A62');
    /* the fridge: a drawing, a list, the fish magnet */
    foot(R, 528, 239, 32, ['#1C1420', '#1C1420']); R(528, 190, 32, 49, '#98A2AC'); R(528, 190, 32, 1, '#D4DCDC'); R(528, 191, 1, 47, '#C0CACC'); R(558, 191, 2, 48, '#5E687C'); R(529, 209, 30, 1, '#5E687C'); R(529, 210, 30, 1, '#C0CACC'); R(528, 237, 32, 2, '#4A5064');
    R(553, 198, 2, 8, '#5E687C'); R(553, 198, 1, 8, '#D4DCDC'); R(553, 214, 2, 13, '#5E687C'); R(553, 214, 1, 13, '#D4DCDC');
    R(532, 214, 12, 11, '#E2D8C8'); put(R, ['..y.......', '.....k..k.', '.g..kpk.pk', 'ggg..p..p.', '.g...k..k.'], { y: '#C8963C', k: '#4A3040', p: '#8E5A80', g: '#5C7A64' }, 533, 216); put(R, ['oo.o', 'oooo', 'oo.o'], { o: '#D88A48' }, 536, 212); R(546, 213, 5, 9, '#C8BCC4'); R(547, 215, 3, 1, '#7A708C'); R(547, 217, 3, 1, '#7A708C'); R(547, 219, 2, 1, '#7A708C'); R(547, 212, 2, 2, '#A0485C');
    R(532, 185, 14, 5, '#B08A5C'); R(532, 185, 14, 1, '#D8B47C'); R(534, 187, 10, 1, '#7A5A42');
  }

  /* ── before the house opens: your room alone, cut open, in its garden ── */
  var OX = 352, OY = 96, OW = 880, OH = 352;   /* px of night left of and above the map, and the whole sheet: covers a 32:9 screen */
  var GRASS = ['#1B2C38', '#2A4348', '#37564F', '#456858', '#5C8262', '#7E9E70'];
  var HEDGE = ['#141F30', '#1F3140', '#2A454A', '#3A5E56', '#527A60', '#78986E'];
  var IVY = ['#16242C', '#24403C', '#33584A', '#4A7854', '#6C985E', '#98B874'];
  var EARTH = ['#2A2130', '#42303A', '#5A4044', '#70524C', '#8A6858', '#A6836A'];
  var PALE = ['#302E48', '#4A4762', '#686480', '#86809A', '#A49EB0', '#C4BEC8'];
  var BRICK = ['#38202C', '#5C343C', '#7C4648', '#965A54', '#B07464', '#CC9680'];

  function ridge(x) { return 20 + Math.round((4 * Math.sin(x / 57 + 2) + 3 * Math.sin(x / 21) + 2 * Math.sin(x / 9)) / 2) * 2; }
  function roofTop(x) { var d = Math.min(x + 12, 187 - x); return d < 24 ? 4 - d : -20 - Math.floor((d - 24) / 6.4); }

  function lawn(R) {
    var x, y, r, X1 = OW - OX, Y1 = OH - OY;
    R(-OX, 52, OW, Y1 - 52, GRASS[2]);
    for (y = 52, r = 0; y < Y1; y += 4, r++) for (x = -OX - (r % 3) * 3; x < X1; x += 9) {
      var v = vn(x / 46, y / 26, 21);
      if (v > 0.6) { R(x, y, 9, 4, GRASS[3]); if (hash(x, y, 2) > 0.5) R(x + 2, y - 1, 5, 1, GRASS[3]); } else if (v < 0.36) { R(x, y, 9, 4, GRASS[1]); if (hash(x, y, 2) > 0.5) R(x + 3, y + 4, 4, 1, GRASS[1]); }
    }
    for (y = 58, r = 0; y < Y1; y += 8, r++) for (x = -OX + (r & 1) * 7; x < X1; x += 15) {
      var h = hash(x, y, 33), a = x + ((h * 97) % 1 * 9 | 0), b = y + ((h * 53) % 1 * 5 | 0);
      if (h > 0.62) put(R, h > 0.84 ? ['h..h..', 'h.gh.h', 'gggg.g', '.gggg.'] : ['.h..', 'gh.h', 'ggg.'], { g: GRASS[3], h: GRASS[4] }, a, b);
      else if (h < 0.10) put(R, ['.w..w.', 'wyw..w', '.w..w.', '.g..g.'], { w: h < 0.05 ? '#C8C4DC' : '#C48CB0', y: '#D2A858', g: GRASS[1] }, a, b);
      else if (h < 0.2) { R(a, b, 7, 2, GRASS[1]); R(a + 1, b - 1, 3, 1, GRASS[4]); }
    }
  }
  function stone(R, x, y, w, h, s) {
    R(x + 1, y + h, w - 1, 2, GRASS[0]); R(x + 1, y, w - 2, h, STONE[3 + (s & 1)]); R(x, y + 1, w, h - 2, STONE[3 + (s & 1)]);
    R(x + 1, y, w - 3, 1, STONE[5]); R(x, y + 1, 1, h - 3, STONE[4]); R(x + 2, y + h - 1, w - 3, 1, STONE[2]); R(x + w - 1, y + 2, 1, h - 3, STONE[2]);
    if (s % 3 === 0) { R(x + 3, y + 3, 4, 1, STONE[2]); R(x + 6, y + 4, 2, 1, STONE[2]); } if (s % 3 === 1) R(x + w - 5, y, 4, 2, GRASS[3]);
  }
  /* tulips, lavender, foxgloves: a bed of earth with a shaggy top */
  function flowers(R, x0, x1, y, seed) {
    var kinds = [['#A8506E', '#DC8AA0'], ['#7A68B4', '#AA9ADC'], ['#C08A4C', '#E8C080'], ['#B0A8C4', '#E4E0EC']];
    R(x0, y, x1 - x0, 5, EARTH[1]); R(x0, y, x1 - x0, 1, EARTH[3]); R(x0, y + 5, x1 - x0, 1, GRASS[0]);
    for (var x = x0; x < x1 - 4; x += 5) {
      var h = hash(x, seed, 4), k = kinds[(vn(x / 13, seed, 8) * 4) | 0], t = 4 + ((h * 5) | 0);
      R(x + 1, y - 2, 4, 5, LEAF[2]); R(x, y, 2, 3, LEAF[3]); R(x + 2, y - t, 1, t, LEAF[3]);
      if (h > 0.5) { R(x + 1, y - t - 3, 3, 3, k[0]); R(x + 1, y - t - 3, 1, 2, k[1]); R(x + 3, y - t - 4, 1, 1, k[1]); } else { R(x + 2, y - t - 4, 1, 5, k[1]); R(x + 1, y - t - 2, 1, 3, k[0]); R(x + 3, y - t - 3, 1, 3, k[0]); }
    }
  }
  /* a crooked fence, one picket short */
  function fence(R, x0, x1, y, seed) {
    R(x0, y - 9, x1 - x0, 2, PALE[2]); R(x0, y - 9, x1 - x0, 1, PALE[3]); R(x0, y - 4, x1 - x0, 2, PALE[1]); R(x0, y - 4, x1 - x0, 1, PALE[2]);
    for (var x = x0, i = 0; x < x1 - 3; x += 7, i++) {
      var h = hash(i, seed, 2), t = 12 + ((h * 4) | 0), l = h > 0.8 ? 1 : h < 0.12 ? -1 : 0;
      if (h > 0.46 && h < 0.52) continue;
      R(x + 1, y, 4, 2, GRASS[0]); R(x, y - t + 6, 4, t - 6, PALE[3]); R(x, y - t + 6, 1, t - 6, PALE[4]); R(x + 3, y - t + 6, 1, t - 6, PALE[1]);
      R(x + l, y - t, 4, 6, PALE[3]); R(x + l, y - t, 1, 6, PALE[4]); R(x + 3 + l, y - t, 1, 6, PALE[1]); R(x + 1 + l, y - t - 1, 2, 1, PALE[5]); R(x + 1, y - 8, 1, 1, PALE[0]);
      if (h > 0.66) { R(x - 1, y - 3, 2, 3, GRASS[4]); R(x + 2, y - 2, 3, 2, GRASS[3]); }
    }
  }

  function garden(R) {
    var x, y, i, j, X1 = OW - OX, Y1 = OH - OY;
    /* hills, a village asleep on them, then the wood */
    for (x = -OX; x < X1; x += 2) { y = ridge(x); R(x, y, 2, 50 - y, '#34335A'); R(x, y, 2, 2, '#4C4A76'); var y2 = 30 + ((ridge(x * 1.7 + 90) - 20) >> 1); R(x, y2, 2, 50 - y2, '#2B3352'); R(x, y2, 2, 1, '#3E4A6C'); }
    [[-64, 0], [-54, 1], [-41, 0], [206, 1], [326, 0], [-190, 1]].forEach(function (p) {
      var hx = p[0], hy = ridge(p[0]) + 3; R(hx, hy, 9, 6, '#5C5678'); R(hx, hy, 1, 6, '#7C769A'); R(hx + 7, hy - 6, 2, 5, '#4A4568'); for (var r = 0; r < 5; r++) R(hx - 1 + r, hy - 1 - r, 11 - r * 2, 1, r ? '#3C3860' : '#2C294A'); if (p[1]) { R(hx + 3, hy + 2, 2, 2, '#FFB648'); }
    });
    for (x = -OX, i = 0; x < X1; i++) {
      var h = hash(i, 5, 9), th = 15 + ((h * 13) | 0), hw = 5 + ((h * 3) | 0);
      for (j = 0; j < th; j++) { var w = Math.min(hw, (j % 6 >> 1) + ((j / 6) | 0) * 2); R(x - w, 54 - th + j, w * 2 + 1, 1, '#22384A'); if (w > 1) { R(x - w, 54 - th + j, (w >> 1) + 1, 1, '#345468'); if (j % 6 === 5) R(x - w + 1, 54 - th + j, w * 2, 1, '#182838'); } }
      x += 7 + ((hash(i, 7, 1) * 7) | 0);
    }
    lawn(R);
    leaves(R, -OX - 4, 44, X1, 62, function (px, py) { var b = 47 + ((hash(Math.floor(px / 23), 3) * 4) | 0) + (px % 23 < 4 ? 2 : 0); return py < b ? -1 : py > 60 ? -1 : 0.95 - (py - b) / 15; }, HEDGE, 6);
    R(-OX, 61, OW, 2, GRASS[0]);

    /* the path from your door to the gate */
    [[80, 132, 17, 8], [83, 143, 15, 8], [79, 154, 17, 8], [85, 165, 14, 8], [80, 176, 18, 9], [83, 188, 15, 8], [78, 199, 18, 9], [84, 211, 14, 8], [80, 222, 17, 8], [83, 233, 15, 8],
      [60, 158, 13, 7], [43, 154, 12, 7], [25, 149, 13, 7], [6, 145, 12, 7], [-12, 139, 13, 7], [-30, 134, 12, 7], [103, 157, 13, 7], [122, 153, 12, 7], [141, 155, 13, 7], [160, 151, 12, 7], [178, 144, 13, 7], [197, 137, 12, 7], [214, 129, 13, 7]
    ].forEach(function (s, n) { stone(R, s[0], s[1], s[2], s[3], n); });

    /* faint violet pools under the two lanterns: the lamp shader stops at the room's grid, so out here it is paint */
    [[-40, 152], [103, 180]].forEach(function (c) {
      [[34, 13], [23, 9], [12, 5]].forEach(function (e) {
        for (var dy = -e[1]; dy <= e[1]; dy++) { var hw = Math.round(e[0] * Math.sqrt(1 - dy * dy / (e[1] * e[1] + 1))); R(c[0] - hw, c[1] + dy, hw * 2, 1, 'rgba(184,146,255,0.07)'); }
      });
    });

    /* left: the kitchen garden, its rows and its keeper */
    for (j = 0; j < 3; j++) {
      y = 92 + j * 17; box(R, -108, y, 62, 13, WOOD, 3); R(-108, y + 13, 62, 2, GRASS[0]); R(-106, y + 2, 58, 8, EARTH[2]); for (i = 0; i < 3; i++) { R(-106, y + 3 + i * 3, 58, 1, EARTH[1]); R(-106, y + 2 + i * 3, 58, 1, EARTH[3]); }
      for (i = 0; i < 6; i++) {
        x = -104 + i * 10;
        if (j === 0) put(R, ['.gGGg.', 'gGWGWg', 'GWGGGG', 'gGGWGg', '.gGGg.'], { g: LEAF[2], G: LEAF[4], W: '#B4C890' }, x, y + 1);
        else if (j === 1) put(R, ['G.g.G', '.GgG.', '..g..', '.ooo.', '.oOo.'], { g: LEAF[3], G: LEAF[5], o: '#B8683C', O: '#E0985C' }, x, y);
        else if (i % 2 === 0) put(R, ['...gg...', '.ooGoo..', 'oOooOoo.', 'oOooOood', 'oooooodd', '.ooooddl'], { o: '#B8683C', O: '#E0985C', d: '#7C3E34', g: LEAF[3], G: LEAF[5], l: LEAF[3] }, x, y + 1); else { R(x - 1, y + 5, 6, 2, LEAF[3]); R(x + 1, y + 4, 3, 1, LEAF[5]); }
      }
      R(-44, y - 1, 1, 11, WOOD[3]); box(R, -47, y - 4, 7, 5, PALE, 4); R(-45, y - 2, 3, 1, ['#4A7052', '#B8683C', '#7C3E34'][j]);
    }
    put(R, ['.....hhhh.....', '....hhHHhh....', '..hhhhhhhhhh..', '....wwwwww....', '....wkwwkw....', '....wwwwww....', '.....wkkw.....', '.ssrrrrrrrss..', 'sSSpPpppPppsS.', 'pPppPpppPppppP', '.w..pPppPp..w.', '....pPpwPp....', '....pPppPp....', '....pppppp....', '.......b......', '......bb......', '.......b......', '......bb......', '......bb......', '......bb......'],
      { h: '#8A6858', H: '#B08A6C', w: '#C8B090', k: '#3A2A38', r: '#A0485C', s: '#5A486E', S: '#7E6A98', p: '#5A486E', P: '#7E6A98', b: WOOD[3] }, -80, 101);
    /* the line between its post and the house; the washing on it moves */
    for (i = 0; i < 2; i++) { x = [-104, -22][i]; R(x, 66, 3, 26, WOOD[3]); R(x, 66, 1, 26, WOOD[5]); R(x - 3, 67, 9, 2, WOOD[4]); R(x - 1, 92, 6, 2, GRASS[0]); }
    /* the garden lantern on its post */
    R(-54, 153, 8, 2, GRASS[0]); R(-51, 126, 2, 28, '#2A2438'); R(-51, 126, 1, 28, '#5E5470'); R(-51, 126, 11, 2, '#453C56'); R(-43, 128, 1, 2, IRON[3]);
    put(R, ['.kkk.', 'kkkkk', 'kyYyk', 'kYYyk', 'kyyok', 'kkkkk'], { k: '#17131F', y: '#B892FF', Y: '#E8DCC8', o: '#6E5890' }, -45, 130);
    /* a rain barrel and the can */
    R(-30, 124, 17, 2, GRASS[0]); R(-29, 106, 15, 18, WOOD[3]); for (i = 0; i < 15; i += 3) R(-29 + i, 106, 1, 18, WOOD[i ? 2 : 4]); R(-29, 109, 15, 2, IRON[3]); R(-29, 119, 15, 2, IRON[3]); R(-29, 105, 15, 3, WOOD[5]); R(-27, 106, 11, 1, '#5C7CB0');
    put(R, ['...mm.....', '..m..m....', 'M.mMMMm..m', '.MmMMMm.m.', '..mMMmmm..', '...Mmmm...', '...mmmm...'], { m: '#54808C', M: '#8CB4B4' }, -10, 146);

    /* right: the old tree with the swing, the pond with the moon in it */
    for (y = 0; y < 26; y++) {
      var pw = Math.round(25 * Math.sqrt(1 - (y - 12.5) * (y - 12.5) / 170)) + (y > 14 && y < 21 ? 2 : 0), px0 = 219 - pw, wv = y === 7 || y === 13 || y === 19;
      R(px0, 96 + y, pw * 2, 1, y > 23 ? GRASS[0] : y < 2 ? STONE[2] : STONE[3]);
      if (y > 1 && y < 22) { R(px0 + 3, 96 + y, pw * 2 - 6, 1, y < 5 ? '#24304E' : '#324674'); if (wv) { R(px0 + 7, 96 + y, 9, 1, '#526C9C'); R(219 + (y % 5) * 2, 96 + y, 12, 1, '#526C9C'); } }
    }
    for (i = 0; i < 22; i++) { var an = i / 22 * 6.283, sx = Math.round(219 + Math.cos(an) * 25), sy = Math.round(107 + Math.sin(an) * 12); box(R, sx - 3, sy - 1, 6 + (i & 1), 5, STONE, 3); }
    put(R, ['..mmm', '.mm..', 'mm...', 'mm...', 'mm...', '.mm..', '..mmm'], { m: '#DCE2F4' }, 222, 104);
    put(R, ['.lLLl..', 'lLLlll.', 'llll..p', '.lll.pP'], { l: LEAF[3], L: LEAF[5], p: '#A8506E', P: '#DC8AA0' }, 203, 109); put(R, ['.lLl.', 'lLlll', '.ll..'], { l: LEAF[3], L: LEAF[5] }, 234, 113);
    for (i = 0; i < 4; i++) { R(194 + i * 3, 88 + (i & 1) * 3, 1, 15 - (i & 1) * 3, LEAF[4]); if (i & 1) R(193 + i * 3, 88, 3, 5, '#7A5038'); }
    R(252, 118, 40, 3, GRASS[0]); R(244, 121, 58, 2, GRASS[1]);
    for (y = 62; y < 121; y++) { var fl = y > 108 ? (y - 108) >> 1 : y < 72 ? (72 - y) >> 1 : 0; R(262 - fl, y, 15 + fl * 2, 1, EARTH[2]); R(262 - fl, y, 2, 1, EARTH[4]); R(266, y, 2, 1, EARTH[3]); R(273 + fl, y, 4, 1, EARTH[1]); }
    for (i = 0; i < 6; i++) { R(264 + (i % 3) * 4, 74 + i * 7, 1, 5, EARTH[1]); R(265 + (i % 3) * 4, 75 + i * 7, 1, 4, EARTH[4]); }
    put(R, ['.kkk.', 'kKkkk', 'kkkkk', '.kkk.'], { k: '#241A28', K: '#42303A' }, 268, 88);
    ln(R, 236, 62, 264, 70, 1, 5, EARTH[2]); ln(R, 236, 62, 264, 70, 1, 1, EARTH[4]);
    leaves(R, 214, 6, 336, 72, function (px, py) {
      var t = -1, C = [[250, 48, 26, 17], [282, 50, 36, 19], [270, 28, 32, 19], [306, 38, 26, 22]], n, a, b;
      for (n = 0; n < 4; n++) { a = (px - C[n][0]) / C[n][2]; b = (py - C[n][1]) / C[n][3]; if (a * a + b * b < 1) t = Math.max(t, 0.52 - b * 0.42 - a * 0.1); }
      return t;
    }, LEAF, 12);
    /* apples, and the ones that fell */
    [[244, 52], [262, 34], [284, 24], [300, 48], [276, 56], [256, 122], [286, 126], [296, 119]].forEach(function (p) { R(p[0], p[1], 4, 4, '#A8485C'); R(p[0], p[1], 2, 2, '#DC8A88'); R(p[0] + 2, p[1] - 1, 1, 1, LEAF[1]); });

    fence(R, -OX, 72, 176, 3); fence(R, 106, X1, 176, 8);
    /* the gate, open; its posts, one lantern, the mailbox */
    for (i = 0; i < 2; i++) { x = [71, 103][i]; R(x, 179, 6, 2, GRASS[0]); box(R, x, 158, 5, 21, PALE, 2); R(x - 1, 157, 7, 2, PALE[4]); }
    put(R, ['..kkk..', '.kkkkk.', '.kyYyk.', '.kYYyk.', '.kyYok.', '.kkkkk.', '..kkk..'], { k: '#2A2636', y: '#FFC04C', Y: '#FFE68C', o: '#F09A48' }, 102, 150);
    R(120, 165, 3, 18, WOOD[3]); R(120, 165, 1, 18, WOOD[5]); R(119, 183, 6, 2, GRASS[0]);
    put(R, ['..bbbbbbbbb...', '.bBBBBBBBbbb..', 'bBbbbbbbbbbbb.', 'bkkkbbbbbbbbbr', 'bkwkbbbbbbbbbr', 'bkwkbbbbbbbbb.', 'bbbbbbbbbbbbd.', 'dddddddddddd..'], { b: '#54708E', B: '#8CAAC0', k: '#2A2A40', w: '#D8D0C8', d: '#34486A', r: '#C04C58' }, 114, 157);
    /* bushes that hold the corners down */
    [[-120, 82, 20], [312, 128, 24], [-8, 78, 11], [206, 78, 10], [158, 170, 9], [30, 170, 8]].forEach(function (b, n) {
      R(b[0] - b[2] + 2, b[1] + 7, b[2] * 2 - 3, 2, GRASS[0]);
      leaves(R, b[0] - b[2] - 3, b[1] - 16, b[0] + b[2], b[1] + 6, function (px, py) { var a = (px - b[0]) / b[2], c = (py - b[1]) / 13; return a * a + c * c < 1 ? 0.5 - c * 0.45 : -1; }, HEDGE, 20 + n);
      if (n & 1) for (var f = 0; f < 5; f++) R(b[0] - b[2] + 4 + ((hash(f, n, 3) * (b[2] * 2 - 9)) | 0), b[1] - 7 + ((hash(n, f, 5) * 9) | 0), 2, 2, f & 1 ? '#DC9AB4' : '#B0688E');
    });
  }

  /* the shell of the house round the room: front wall, sides, chimney, loft and roof */
  function shell(R) {
    var x, y, i, k;
    /* the front, cut low: plaster lip, boards, a stone foot */
    R(0, 112, 176, 7, CAP); R(0, 112, 176, 1, CAP_HI); R(0, 114, 176, 2, CAP_IN);
    R(0, 118, 176, 9, '#6E6A92'); R(0, 118, 176, 1, '#A09CBC'); R(0, 121, 176, 1, '#4E4A72'); R(0, 122, 176, 1, '#8884A8'); R(0, 125, 176, 1, '#4E4A72'); R(0, 126, 176, 1, '#8884A8');
    for (x = 0, i = 0; x < 176; i++) { k = 8 + ((hash(i, 2, 5) * 7) | 0); k = Math.min(k, 176 - x); R(x, 127, k, 5, STONE[3 + (i & 1)]); R(x, 127, k - 1, 1, STONE[5]); R(x + k - 1, 127, 1, 5, STONE[1]); R(x, 131, k, 1, STONE[1]); x += k; }
    R(0, 132, 176, 2, GRASS[0]);
    for (i = 0; i < 2; i++) { x = i ? 173 : 0; R(x, 112, 3, 20, PALE[3]); R(x, 112, 1, 20, PALE[4]); }
    /* the opening for the door */
    R(80, 112, 16, 22, WOOD[1]); R(79, 130, 18, 4, STONE[4]); R(79, 130, 18, 1, STONE[5]); R(79, 133, 18, 1, STONE[1]);
    flowers(R, 4, 66, 134, 3); flowers(R, 108, 172, 134, 7);
    /* boards on the outside of the side walls */
    for (y = 8; y < 112; y += 4) { R(-3, y, 3, 4, '#6E6A92'); R(-3, y, 3, 1, '#A09CBC'); R(-3, y + 3, 3, 1, '#4E4A72'); R(176, y, 3, 4, '#5A567E'); R(176, y, 3, 1, '#8884A8'); R(176, y + 3, 3, 1, '#3E3A62'); }

    /* the loft: what you grew out of */
    for (x = 0; x < 176; x++) R(x, roofTop(x) + 5, 1, 4 - roofTop(x) - 5, DARKW[3]);
    for (x = 4; x < 176; x += 9) { y = roofTop(x) + 5; R(x, y, 1, 4 - y, DARKW[1]); R(x + 1, y, 1, 4 - y, DARKW[4]); }
    for (i = 0; i < 4; i++) { x = [22, 62, 111, 151][i]; y = roofTop(x) + 5; R(x, y, 3, 4 - y, WOOD[3]); R(x, y, 1, 4 - y, WOOD[5]); R(x + 2, y, 1, 4 - y, WOOD[1]); }
    R(79, -22, 18, 16, WOOD[3]); R(81, -24, 14, 20, WOOD[3]); R(81, -24, 14, 1, WOOD[5]); R(81, -21, 14, 14, '#34489A'); R(83, -22, 10, 16, '#34489A'); R(83, -20, 3, 1, '#DCE4FF'); R(90, -11, 1, 1, '#DCE4FF'); R(87, -22, 2, 16, WOOD[4]); R(81, -15, 14, 2, WOOD[4]);
    box(R, 30, -10, 16, 12, OAK, 3); R(30, -10, 16, 4, OAK[4]); R(30, -10, 16, 1, OAK[5]); R(30, -6, 16, 1, OAK[0]); R(37, -7, 3, 3, BRASS[2]); R(33, -14, 9, 4, '#7A5470'); R(33, -14, 9, 1, '#A87C98');
    box(R, 49, -7, 11, 9, HONEY, 4); R(53, -7, 3, 9, HONEY[2]); box(R, 50, -14, 9, 7, HONEY, 3); R(53, -14, 2, 7, HONEY[1]);
    put(R, ['..........kk..', '.........kwwk.', 'm.......kwwwwk', 'mm.....rwwwkk.', '.mwwwwrrrwww..', '..wwwwrrrww...', '..wwwwwwwww...', '..ww....ww....', '..ww....ww....', 'b.ww....ww..b.', '.bbbbbbbbbbb..'], { w: '#B4A8B8', k: '#5A4858', m: '#7A5470', r: '#A0485C', b: '#8D664D' }, 116, -9);
    R(135, -8, 9, 10, '#54707E'); R(135, -8, 9, 1, '#8CAAA8'); R(136, -12, 7, 4, '#A0566E'); R(136, -12, 7, 1, '#C88490'); R(145, -3, 4, 5, '#C8B08C'); R(145, -3, 4, 1, '#E0D0A8');
    put(R, ['w..w..w', '.w.w.w.', 'wwwwww.', '..www..', '.w.w...', 'w..w...'], { w: '#6E6478' }, 155, -10); R(6, -2, 10, 4, '#6D578A'); R(6, -2, 10, 1, '#9A84B4');
    /* joists and the ceiling line */
    R(0, 2, 176, 5, WOOD[2]); R(0, 2, 176, 1, WOOD[5]); R(0, 6, 176, 1, WOOD[0]); for (x = 9; x < 176; x += 14) { R(x, 3, 5, 3, WOOD[3]); R(x, 3, 1, 3, WOOD[4]); R(x + 4, 3, 1, 3, WOOD[1]); }
    /* the roof in section: a rafter, then slates */
    for (x = -12; x < 188; x++) {
      y = roofTop(x); var c = Math.floor((x + 12) / 6), hh = hash(c, 1, 14), t = hh > 0.7 ? 4 : hh < 0.2 ? 2 : 3, m = (x + 12) % 6;
      if (x >= 0 && x < 176) { R(x, y + 5, 1, 3, WOOD[3]); R(x, y + 7, 1, 1, WOOD[1]); }
      R(x, y - 3, 1, 8, SLATE[t]); R(x, y - 3, 1, 1, SLATE[5]); R(x, y + 1, 1, 1, SLATE[1]); R(x, y + 2, 1, 1, SLATE[Math.min(5, t + 1)]); R(x, y + 5, 1, 1, SLATE[0]);
      if (m === 5) R(x, y - 2, 1, 3, SLATE[1]); if (m === 2) R(x, y + 2, 1, 3, SLATE[1]); if (m === 0) R(x, y - 2, 1, 3, SLATE[5]);
      if (hh > 0.8 && m < 4) R(x, y - 3, 1, 2, IVY[3]);
    }
    for (x = 80; x < 96; x += 5) { R(x, roofTop(88) - 6, 5, 4, SLATE[3]); R(x, roofTop(88) - 6, 4, 1, SLATE[5]); R(x + 4, roofTop(88) - 5, 1, 3, SLATE[0]); }
    /* the chimney, all the way up the outside */
    for (y = -14, i = 0; y < 128; y += 4, i++) {
      var a = y > 84 ? 178 : 181, b = y > 84 ? 200 : 197;
      R(a, y, b - a, 4, BRICK[1]);
      for (x = a - (i & 1) * 4; x < b; x += 8) { var bx = Math.max(a, x), bw = Math.min(b, x + 7) - bx; k = hash(x, y, 5); if (bw > 0) { R(bx, y, bw, 3, BRICK[k > 0.75 ? 4 : k < 0.25 ? 2 : 3]); R(bx, y, bw, 1, BRICK[k > 0.75 ? 5 : 4]); } }
      R(b - 1, y, 1, 4, BRICK[0]);
    }
    R(177, 82, 24, 3, STONE[4]); R(177, 82, 24, 1, STONE[5]); R(177, 84, 24, 1, STONE[1]); R(179, -17, 20, 4, STONE[4]); R(179, -17, 20, 1, STONE[5]); R(179, -14, 20, 1, STONE[1]); R(185, -23, 8, 6, '#A45E4C'); R(185, -23, 8, 1, '#D09070'); R(191, -23, 2, 6, '#6E3C3C'); R(178, 128, 23, 2, GRASS[0]);
    /* ivy: up the left side, over the eave, along the sill */
    leaves(R, -14, -6, 40, 134, function (px, py) {
      var w = vn(py / 9, 2, 40), edge = 1 + w * 13 + (py > 104 ? (py - 104) * 0.5 : 0);
      if (py > 108 && py < 131 && px >= 0) return px < 14 + vn(py / 5, 1, 9) * 22 ? 0.6 : -1;
      return px > -9 + w * 5 && px < edge ? 0.6 - (px + 9) / 60 : -1;
    }, IVY, 31);
    for (i = 0; i < 9; i++) { x = -7 + ((hash(i, 3, 3) * 9) | 0); y = 6 + i * 13; R(x, y, 3, 3, '#A89AD0'); R(x, y, 1, 1, '#DCD4EC'); }
  }

  /* ── the bake ────────────────────────────────────────────────────── */
  var bakes: any = {};
  function bakeHouse(isOpen) {
    var key = isOpen ? 'open' : 'bed', map = NEU.homeMap;
    if (bakes[key]) return bakes[key];
    if (!map) return null;
    return bakes[key] = isOpen
      ? RA.sprite('home:open', map[0].length * T, map.length * T, 0, 0, function (R) { paintHouse(R, map); })
      : RA.sprite('home:bed', OW, OH, OX, OY, function (R) { garden(R); paintHouse(clip(R, function (y) { return y >= 0 && y < 112 ? [0, 176] : null; }), map); shell(R); });
  }

  /* what moves outside: three held poses each, blown by the same wind */
  var GUST = [0, 1, 2, 1, 0, 0];
  function wash(n) {
    return RA.sprite('home:wash' + n, 84, 26, 0, 0, function (R) {
      var put1 = function (x, w, h, c) { for (var i = 0; i < w; i++) { var s = Math.round(Math.sin((i + n * 3) / 3) * n * 0.6), t = (i + n) % 6 === 0 ? 0 : (i + n) % 6 === 1 ? 2 : 1; R(x + i, 3, 1, h + s, c[t]); R(x + i, 3 + h + s - 1, 1, 1, c[0]); } R(x + 1, 1, 1, 3, WOOD[5]); R(x + w - 2, 1, 1, 3, WOOD[5]); };
      for (var x = 0; x < 82; x++) R(x, 1 + Math.round(Math.sin(x / 82 * Math.PI) * 1.6), 1, 1, '#A29CAA');
      put1(8, 22, 17, ['#7E88B0', '#A8B0CC', '#CCD0E0']); put1(35, 11, 12, ['#6C3A54', '#965878', '#BC809C']); put1(51, 5, 9, ['#8A6A44', '#BC9860', '#DCBC84']); put1(57, 5, 9, ['#8A6A44', '#BC9860', '#DCBC84']); put1(66, 12, 14, ['#3E5C64', '#5E848A', '#86AAA8']);
    });
  }
  function swing(n) {
    return RA.sprite('home:swing' + n, 26, 48, 6, 0, function (R) {
      ln(R, 2, 0, 1 + n, 38, 1, 1, '#B08A5C'); ln(R, 12, 0, 11 + n, 38, 1, 1, '#8A6858'); R(-1 + n, 38, 15, 3, '#A07955'); R(-1 + n, 38, 15, 1, '#D0A878'); R(-1 + n, 40, 15, 1, '#5F413C');
    });
  }
  function outsideLive(g, S, x0, y0, now) {
    var f = still() ? 1 : GUST[((now / 420) | 0) % 6], at = function (s, x, y) { RA.blit(g, s, { sx: x0 + x * S, sy: y0 + y * S, S: S }); }, i;
    at(wash(f), -103, 67); at(swing(f), 240, 64);
    /* the smoke climbs in whole steps, leaning with the wind */
    for (i = 0; i < 5; i++) {
      var p = still() ? i * 9 : (((now / 260) | 0) + i * 9) % 45, w = 4 + (p >> 2), dx = (p * 5 >> 3) + ((p >> 3) & 1), up = -25 - (p >> 1);
      if (p > 40) continue;
      g.fillStyle = p < 14 ? '#7A769A' : p < 28 ? '#565478' : '#3A3860';
      g.fillRect(x0 + (186 + dx) * S, y0 + up * S, w * S, (2 + (p >> 4)) * S); g.fillRect(x0 + (188 + dx) * S, y0 + (up - 1) * S, (w - 3) * S, (4 + (p >> 4)) * S);
    }
    /* two moths at the gate lantern */
    for (i = 0; i < 2; i++) {
      var a = still() ? i * 2 : ((now / 130) | 0) * 0.37 + i * 2.6, mx = 105 + Math.round(Math.cos(a) * (7 + i * 3)), my = 152 + Math.round(Math.sin(a * 1.7) * 5);
      g.fillStyle = '#E4DCD0'; g.fillRect(x0 + mx * S, y0 + my * S, S, S); if (still() || ((now / 130) | 0) & 1) g.fillRect(x0 + (mx - 1) * S, y0 + (my - 1) * S, 3 * S, S);
    }
  }

  KK.kind('homefloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var isOpen = open(), s = bakeHouse(isOpen);
      if (!s || !s.cv) return;
      var S = d.S, mx = d.sx - (e.x + 0.5) * T * S, my = d.sy - (e.y + 1) * T * S, x0 = mx - s.ax * S, y0 = my - s.ay * S;
      var c0 = Math.max(0, Math.floor(-x0 / S)), r0 = Math.max(0, Math.floor(-y0 / S));
      var c1 = Math.min(s.w, Math.ceil((innerWidth - x0) / S)), r1 = Math.min(s.h, Math.ceil((innerHeight - y0) / S));
      if (c1 <= c0 || r1 <= r0) return;
      var sm = g.imageSmoothingEnabled;
      g.imageSmoothingEnabled = false;
      g.drawImage(s.cv, c0, r0, c1 - c0, r1 - r0, x0 + c0 * S, y0 + r0 * S, (c1 - c0) * S, (r1 - r0) * S);
      g.imageSmoothingEnabled = sm;
      if (!isOpen) outsideLive(g, S, mx, my, d.now || 0);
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
  /* a baked prop: `fn` paints once, `run` props only choose the key */
  function art(key, w, up, down, fn) { return RA.sprite('home:' + key, w, up + down, w >> 1, up, fn); }
  var LIGHT = {
    bedside: { r: 92, col: '#FFB45E', glow: 0.16 }, ceiling: { r: 92, col: '#FFC074', glow: 0.1 },
    floor: { r: 88, col: '#FFB060', glow: 0.16 }, kitchen: { r: 96, col: '#FFD08C', glow: 0.1 },
    bulb: { r: 104, col: '#FFD48C', glow: 0.18 }
  };
  var MOON = { r: 54, col: '#8EA6FF', glow: 0.1, a: 0.5 };
  function onSofa() { return open() && !flagged('tv_breakable') && !quest('a4_told'); }
  function tvOn() { return onSofa() || (flagged('dad_note') && !flagged('tv_zero')); }
  /* the ketchup errand, for the marks below: 0 talk to sans, 1 the fridge, 2 take it back to him, 3 the television */
  function ketchStage() {
    if (flagged('ketchup_given') || flagged('tv_breakable')) return 3;
    if (NEU.save && NEU.save.has && NEU.save.has('ketchup')) return 2;
    if (flagged('ketchup_asked')) return 1;
    return 0;
  }
  /* BIG bobbing ! over the thing you are meant to do next. Reduced motion roots it. */
  function bigMark(g, d, x, y) {
    y += still() ? 0 : Math.round(Math.sin((d.now || 0) / 220)) * 2;
    q(g, d, x - 5, y - 21, 10, 15, '#1A1426'); q(g, d, x - 4, y - 22, 8, 17, '#1A1426'); q(g, d, x - 3, y - 6, 6, 8, '#1A1426'); q(g, d, x - 4, y - 5, 8, 6, '#1A1426');
    q(g, d, x - 4, y - 20, 8, 7, '#FFC83C'); q(g, d, x - 3, y - 21, 6, 11, '#FFC83C'); q(g, d, x - 2, y - 10, 4, 4, '#FFC83C'); q(g, d, x - 2, y - 4, 4, 4, '#FFC83C'); q(g, d, x - 3, y - 20, 2, 7, '#FFE98C'); q(g, d, x - 2, y - 4, 2, 2, '#FFE98C');
  }
  /* a pulse for the things you are meant to notice */
  function glint(g, d, x, y) {
    var f = still() ? 1 : ((d.now % 1800) / 110) | 0;
    if (f > 5) return;
    q(g, d, x, y, 1, 1, '#FFE28A');
    if (f > 0 && f < 5) { q(g, d, x - 1, y, 3, 1, '#FFE28A'); q(g, d, x, y - 1, 1, 3, '#FFE28A'); }
    if (f === 2 || f === 3) { q(g, d, x - 2, y, 5, 1, '#FFE28A'); q(g, d, x, y - 2, 1, 5, '#FFE28A'); }
  }

  var PROPS: any = {
    none: { draw: function () {}, light: function (e) { return e.x === 4 && e.y === 1 ? MOON : null; } },   /* the bedroom window */
    lamp: {
      draw: function (g, e, d) {
        if (e.glow === 'bulb') RA.blit(g, art('bulb', 12, 66, 0, function (R) {
          R(0, -66, 1, 46, '#2A2438'); put(R, ['..kkk..', '.kKKkk.', 'kKkkkkk', 'kkkkkkk', '.yYYyy.', '.yYYyy.', '..yyy..'], { k: '#3E5A5C', K: '#6E9490', y: '#FFC860', Y: '#FFEC9C' }, -3, -22);
        }), d);
        else if (e.glow === 'kitchen') RA.blit(g, art('pendant', 24, 84, 0, function (R) {
          R(0, -84, 1, 52, '#2A2438'); put(R, ['.......kk.......', '.....rRRrrr.....', '...rRRrrrrrrr...', '..rRRrrrrrrrrd..', '.rRRrrrrrrrrrdd.', 'rrrrrrrrrrrrrddd', '...yyYYYYYyyy...', '.....yYYYyy.....'], { k: '#2A2438', r: '#A04C58', R: '#D88480', d: '#6C3042', y: '#FFC860', Y: '#FFEC9C' }, -8, -34);
        }), d);
      },
      light: function (e) { return LIGHT[e.glow] || null; }
    },
    door: {
      sprite: function (e) {
        return art('door:' + (e.bolt ? 'b' : e.slot ? 's' : 'p'), 20, 32, 3, function (R) {
          var p = e.bolt ? IRON : e.slot ? WALNUT : HONEY, i;
          foot(R, -8, 0, 16, ['rgba(24,14,34,0.7)', 'rgba(24,14,34,0.35)']);
          R(-9, -30, 18, 30, WOOD[1]); R(-9, -30, 18, 1, WOOD[5]); R(-9, -30, 1, 30, WOOD[4]);
          R(-7, -28, 14, 28, p[3]); R(-7, -28, 14, 1, p[5]); R(-7, -28, 1, 28, p[4]); R(6, -28, 1, 28, p[1]);
          if (e.bolt) { for (i = 0; i < 4; i++) { R(-6, -21 + i * 6, 12, 1, p[1]); R(-6, -20 + i * 6, 12, 1, p[4]); } R(-7, -19, 14, 4, '#B0884C'); R(-7, -19, 14, 1, '#E0BC78'); R(-7, -16, 14, 1, '#6A4A34'); R(2, -21, 3, 8, IRON[1]); }
          else { box(R, -5, -26, 10, 9, p, 2); R(-4, -25, 8, 7, p[1]); R(-3, -24, 7, 6, p[3]); box(R, -5, -12, 10, 10, p, 2); R(-4, -11, 8, 8, p[1]); R(-3, -10, 7, 7, p[3]); }
          R(3, -15, 3, 3, BRASS[1]); R(3, -15, 2, 1, '#E8C678');
          if (e.slot) { R(-5, -16, 7, 3, BRASS[1]); R(-5, -16, 7, 1, BRASS[2]); R(-4, -15, 5, 1, '#1A1420'); R(-7, -1, 14, 1, '#7CD0FF'); }   /* cold light under dad's door: the lock you can see */
        });
      }
    },
    board: {
      draw: function (g, e, d) {
        if (flagged('home_tin')) {
          RA.blit(g, art('board:open', 18, 12, 2, function (R) {
            R(-8, -9, 16, 7, '#1A1220'); R(-8, -9, 16, 1, '#3B2631'); box(R, -5, -8, 10, 5, IRON, 3); R(-4, -7, 8, 2, '#A8485C'); R(-4, -7, 8, 1, '#DC8A88'); R(-8, -2, 16, 3, OAK[4]); R(-8, -2, 16, 1, OAK[5]); R(-8, 0, 16, 1, OAK[1]);
          }), d);
          return;
        }
        if (flagged('board_creak')) { q(g, d, -8, -8, 16, 1, OAK[5]); q(g, d, -8, -1, 16, 1, OAK[0]); q(g, d, -8, -7, 1, 6, OAK[0]); q(g, d, 7, -7, 1, 6, OAK[0]); q(g, d, -6, -5, 1, 1, OAK[0]); q(g, d, 5, -5, 1, 1, OAK[0]); glint(g, d, 3, -10); }
      }
    },
    tv: {
      sprite: function () {
        return art('tv', 44, 44, 3, function (R) {
          foot(R, -18, 0, 36, ['#1C1420', 'rgba(24,14,34,0.5)']);
          R(-18, -13, 36, 13, WALNUT[2]); R(-19, -14, 38, 3, WALNUT[4]); R(-19, -14, 38, 1, WALNUT[5]); R(-19, -12, 38, 1, WALNUT[1]); box(R, -16, -9, 15, 7, WALNUT, 3); box(R, 1, -9, 15, 7, WALNUT, 3); R(-10, -6, 3, 1, BRASS[2]); R(7, -6, 3, 1, BRASS[2]);
          R(-16, -1, 3, 2, WALNUT[1]); R(13, -1, 3, 2, WALNUT[1]);
          ln(R, -2, -37, -9, -43, 1, 1, IRON[4]); ln(R, 1, -37, 7, -44, 1, 1, IRON[4]); R(-10, -44, 2, 2, IRON[5]); R(7, -45, 2, 2, IRON[5]); R(-3, -38, 6, 2, IRON[2]);
          R(-14, -36, 28, 22, HONEY[2]); R(-14, -36, 28, 1, HONEY[5]); R(-14, -36, 1, 22, HONEY[4]); R(13, -36, 1, 22, HONEY[0]); R(-14, -15, 28, 1, HONEY[0]);
          R(-12, -33, 21, 18, '#2A2636'); R(-10, -31, 17, 15, '#1C2230'); R(-11, -32, 19, 1, '#4E4C62');
          R(10, -32, 3, 3, IRON[4]); R(10, -32, 1, 1, IRON[5]); R(10, -27, 3, 3, IRON[4]); for (var i = 0; i < 3; i++) R(10, -22 + i * 2, 3, 1, HONEY[0]);
          R(-17, -17, 3, 3, '#7098A4'); R(15, -19, 3, 5, '#C08AA0'); R(15, -19, 1, 5, '#E4B8C0');
        });
      },
      over: function (g, e, d) {
        var x = -10, y = -31, w = 17, h = 15, i, k;
        if (e.zeroUntil && Date.now() < e.zeroUntil) {
          q(g, d, x, y, w, h, '#0E1018');
          q(g, d, -4, -28, 5, 1, '#F0F0F0'); q(g, d, -4, -20, 5, 1, '#F0F0F0'); q(g, d, -5, -27, 1, 7, '#F0F0F0'); q(g, d, 1, -27, 1, 7, '#F0F0F0');
          return;
        }
        if (flagged('tv_zero')) {
          for (i = 0; i < 18; i++) { k = hash(i, still() ? 0 : (d.now / 90) | 0); q(g, d, x + ((k * 15) | 0), y + ((hash(k, i) * 15) | 0), 3, 1, k > 0.5 ? '#C8C8D4' : '#5A5A6C'); }
          return;
        }
        if (!tvOn()) { q(g, d, x + 2, y + 2, 5, 1, '#4C5C78'); q(g, d, x + 2, y + 3, 1, 4, '#4C5C78'); return; }
        /* a late film: sea, moon, one small boat */
        q(g, d, x, y, w, h, '#2C5CD8'); q(g, d, x, y + 9, w, 6, '#2248B0'); q(g, d, x + 11, y + 2, 3, 3, '#FFE68C');
        i = still() ? 6 : ((d.now / 380) | 0) % 14; q(g, d, x + i, y + 8, 4, 1, '#0E1840'); q(g, d, x + i + 1, y + 5, 1, 3, '#7CD0FF');
        for (k = 0; k < 3; k++) q(g, d, x + (k * 6 + (still() ? 0 : (d.now / 520) | 0)) % 14, y + 10 + k * 2, 3, 1, '#4E9CFF');
        if (flagged('tv_breakable')) bigMark(g, d, 0, -46);
      },
      light: function () { return tvOn() ? { r: 72, col: '#6E9CFF', glow: 0.2, flicker: true } : null; }
    },
    fridge: { over: function (g, e, d) { if (ketchStage() === 1) bigMark(g, d, 0, -52); } },
    sofa: {
      sprite: function () {
        return art('sofa', 76, 36, 3, function (R) {
          var c = ['#3A1E34', '#5C2C46', '#7E4058', '#9C566A', '#BC7680', '#D89C98'], i;
          foot(R, -33, 0, 66, ['#1C1420', 'rgba(24,14,34,0.5)']); R(-30, -2, 4, 3, WOOD[1]); R(26, -2, 4, 3, WOOD[1]);
          R(-27, -21, 54, 20, c[2]); R(-25, -23, 50, 3, c[3]); R(-25, -23, 50, 1, c[5]); R(-27, -21, 54, 1, c[4]);
          for (i = 0; i < 3; i++) { R(-9 + i * 18, -20, 1, 14, c[0]); R(-8 + i * 18, -20, 1, 14, c[3]); R(-18 + i * 18, -15, 2, 2, c[0]); R(-18 + i * 18, -16, 2, 1, c[4]); }
          R(-27, -6, 54, 1, c[4]); R(-27, -5, 54, 4, c[1]); for (i = -26; i < 26; i += 3) R(i, -2, 1, 2, c[3]);
          for (i = 0; i < 2; i++) { var x = i ? 25 : -34; R(x, -18, 9, 17, c[2]); R(x + 1, -20, 7, 3, c[3]); R(x + 1, -20, 7, 1, c[5]); R(x, -18, 1, 17, c[4]); R(x + 8, -18, 1, 17, c[1]); R(x, -2, 9, 1, c[0]); R(x + 3, -14, 3, 1, c[4]); }
          /* a crocheted throw */
          for (i = 0; i < 5; i++) { R(9 + i * 3, -24, 3, 13, ['#C8A060', '#7098A4', '#C8A060', '#A0566E', '#C8A060'][i]); R(9 + i * 3, -24, 3, 1, '#E8D0A0'); R(9 + i * 3, -11, 1, 2, '#E8D0A0'); R(11 + i * 3, -24, 1, 13, 'rgba(24,14,34,0.3)'); }
        });
      },
      draw: function (g, e, d) {
        if (!onSofa()) return;
        /* the back of his head and his hood over the cushion */
        RA.blit(g, art('sans', 28, 40, 0, function (R) {
          put(R, ['....wwwwwwww....', '...wWWWWWWwww...', '..wWWWWWWwwwww..', '..wWWWWWwwwwww..', '..wWWWWwwwwwwg..', '..wwWwwwwwwwgg..', '..wwwwwwwwwggg..', '...wwwwwwwggg...', '....wgggggg.....', '.ffff.gggg.ffff.', 'fFFFfffffffFFfff', 'bBBBffFFFFffbbbb', 'bBBBBbbbbbbbbbbb', 'bBBBbbbbbbbbbbbd', 'bbbbbbbbbbbbbbbd'], { w: '#D4D0DA', W: '#F0ECEC', g: '#9A96B0', f: '#A8A4B8', F: '#D0CCD8', b: '#3E5C98', B: '#6488C0', d: '#28406E' }, -8, -37);
        }), d, e.dx || 0);
      },
      over: function (g, e, d) { var st = ketchStage(); if (onSofa() && (st === 0 || st === 2)) bigMark(g, d, 0, -40); }
    },
    table: {
      sprite: function () {
        return art('table', 60, 32, 3, function (R) {
          var chair = function (x, y) { R(x, y - 24, 10, 12, OAK[1]); R(x, y - 24, 10, 3, OAK[4]); R(x, y - 24, 10, 1, OAK[5]); R(x, y - 18, 10, 2, OAK[3]); R(x, y - 24, 2, 23, OAK[3]); R(x + 8, y - 24, 2, 23, OAK[2]); R(x, y - 11, 10, 4, '#7098A4'); R(x, y - 11, 10, 1, '#A0C0C0'); R(x, y - 7, 10, 1, OAK[1]); };
          foot(R, -27, 0, 10, ['#1C1420', 'rgba(24,14,34,0.5)']); foot(R, -13, 0, 27, ['#1C1420', 'rgba(24,14,34,0.5)']);
          chair(-27, 0); chair(4, -5); chair(17, 0);
          R(-12, -9, 3, 9, HONEY[2]); R(-12, -9, 1, 9, HONEY[4]); R(10, -9, 3, 9, HONEY[1]);
          R(-15, -20, 31, 10, '#D6AE7C'); R(-15, -20, 31, 1, '#EACB98'); R(-15, -11, 31, 3, HONEY[3]); R(-15, -9, 31, 1, HONEY[0]); R(-10, -17, 12, 1, HONEY[3]); R(2, -14, 11, 1, HONEY[3]);
          R(-9, -20, 18, 9, '#E0D8DC'); R(-9, -20, 18, 1, '#F4EEEC'); R(-9, -13, 18, 1, '#C07088'); for (var i = 0; i < 6; i++) R(-9 + i * 3, -11, 2, 2, i & 1 ? '#C07088' : '#E0D8DC');
          put(R, ['.WW.', 'wwww', 'wwwwh', 'wwwwh', '.ww.'], { w: '#7098A4', W: '#3A2A30', h: '#7098A4' }, -7, -19);
          put(R, ['.r.y.', 'rRryY', '.g.g.', '.gg..', 'bBbb.', 'bBbb.', '.bb..'], { r: '#A8506E', R: '#DC8AA0', y: '#C8963C', Y: '#E8C080', g: LEAF[4], b: '#54708E', B: '#8CAAC0' }, 1, -24);
        });
      }
    },
    desklamp: {
      sprite: function () {
        return art('desklamp', 18, 30, 0, function (R) {
          R(-4, -16, 8, 2, BRASS[0]); R(-4, -17, 8, 1, BRASS[2]); R(-1, -24, 2, 8, BRASS[1]); R(-1, -24, 1, 8, BRASS[2]);
          put(R, ['...gGGGg....', '..gGGgggg...', '.gGGgggggd..', 'gGggggggggd.', '.yYYYYyyyy..'], { g: '#2E7458', G: '#66B088', d: '#1C4844', y: '#FFC860', Y: '#FFEC9C' }, -6, -28); R(3, -23, 1, 4, BRASS[2]);
        });
      },
      light: function () { return { r: 104, col: '#F8CE80', glow: 0.22 }; }   /* reaches the doorway: the way back stays lit */
    },
    note: {
      draw: function (g, e, d) {
        if (flagged('dad_note')) { q(g, d, -5, -16, 11, 7, '#6E6480'); q(g, d, -5, -17, 11, 7, '#DCD2C4'); q(g, d, -5, -17, 11, 1, '#F0EADC'); q(g, d, -3, -15, 7, 1, '#7A708C'); q(g, d, -3, -13, 5, 1, '#7A708C'); q(g, d, 0, -17, 1, 7, '#B8AEB0'); return; }
        q(g, d, -4, -11, 9, 1, '#2A2030'); q(g, d, -4, -16, 9, 5, '#E4DACA'); q(g, d, -4, -16, 9, 1, '#F4EEE0'); q(g, d, -4, -14, 9, 1, '#B8AEB0'); q(g, d, -1, -14, 3, 2, '#A8485C');
        glint(g, d, 4, -19);
      }
    },
    seam: {
      draw: function (g, e, d) {
        if (flagged('dad_compartment')) { q(g, d, -7, -8, 14, 6, '#1A1220'); q(g, d, -8, -4, 16, 5, DARKW[3]); q(g, d, -8, -4, 16, 1, DARKW[5]); q(g, d, -2, -2, 4, 1, BRASS[2]); return; }
        q(g, d, -6, -5, 12, 1, DARKW[0]);
        if (flagged('dad_note')) glint(g, d, 5, -8);
      }
    },
    clock: {
      sprite: function () {
        return art('clock', 16, 31, 2, function (R) {
          foot(R, -6, 0, 12, ['#1C1420', 'rgba(24,14,34,0.5)']);
          put(R, ['.....t......', '...tTTt.....', '..tTTttt....'], { t: OAK[3], T: OAK[5] }, -6, -30);
          box(R, -6, -27, 12, 27, OAK, 2); R(-7, -27, 14, 2, OAK[4]); R(-7, -27, 14, 1, OAK[5]); R(-7, -14, 14, 1, OAK[4]); R(-7, -3, 14, 3, OAK[3]); R(-7, -3, 14, 1, OAK[5]);
          put(R, ['.wwwwww.', 'wWWWwwww', 'wWWkwwww', 'wWWkwwww', 'wwwkkkww', 'wwwwwwww', '.wwwwww.'], { w: '#D8CCB4', W: '#EEE6D2', k: '#2A2030' }, -4, -24); R(-4, -12, 8, 8, '#1C1420'); R(-4, -12, 8, 1, OAK[0]);
        });
      },
      draw: function (g, e, d) {
        var sw = still() ? 0 : Math.round(Math.sin(d.now / 318) * 2);
        q(g, d, sw, -12, 1, 4, BRASS[2]); q(g, d, sw - 1, -8, 3, 3, '#E0B868'); q(g, d, sw - 1, -8, 1, 1, '#F4E0A8');
      }
    },
    frame: {
      sprite: function () {
        return art('frame', 20, 26, 0, function (R) {
          ln(R, 0, -23, -5, -19, 1, 1, '#2A2438'); ln(R, 0, -23, 5, -19, 1, 1, '#2A2438'); picture(R, -8, -19, 16, 14, '#5C7888', ['............', '...kk.......', '..kkkk......', '..ssss..hh..', '..ssss.hhhh.', '...ss..ssss.', '.gggggg.ss..', 'ggggggggvvv.', 'gggggggvvvvv', 'gggggggvvvvv'], { k: '#4A3438', s: '#D8B49C', g: '#4C6A5C', h: '#7E5A98', v: '#8E8AB8' });
        });
      }
    },
    cat: {
      draw: function (g, e, d) {
        if (flagged('cat_following')) return;
        var f = still() ? 0 : ((d.now / 640) | 0) % 4, up = f === 1 || f === 2, blink = !still() && d.now % 3600 < 140;
        RA.blit(g, art('cat', 24, 20, 2, function (R) {
          foot(R, -6, 0, 13, ['#1C1420', 'rgba(24,14,34,0.4)']);
          put(R, ['.k......k..', 'kbk....kbk.', 'kpbkkkkbpk.', 'kbBBbbbbbk.', 'kBbbbbbbbk.', 'kbbbbbbbbk.', 'kbbbwpwbbk.', '.kbbwwwbk..', '..kwwwwbkk.', '.kbwwwwbbbk', '.kBwwwbbbbk', '.kBbwwbbbbk', '.kbbbwbbbbk', '.kwwkwwkbbk', '..kkkkkkkk.'], { k: '#1C1626', b: '#4A4460', B: '#6E6888', w: '#D8D0D0', p: '#D88AA0' }, -6, -14);
        }), d);
        q(g, d, -4, -10, 2, 2, blink ? '#4A4460' : '#FFB43C'); q(g, d, 1, -10, 2, 2, blink ? '#4A4460' : '#FFB43C');
        if (!blink) { q(g, d, -3, -10, 1, 2, '#1C1626'); q(g, d, 1, -10, 1, 2, '#1C1626'); }
        q(g, d, 5, -2, 5, 2, '#1C1626'); q(g, d, 9, up ? -6 : -4, 2, up ? 5 : 3, '#1C1626'); q(g, d, 9, up ? -6 : -4, 1, 2, '#6E6888');
      },
      light: function () { return { r: 20, col: '#FFE8C8', glow: 0.06 }; }
    },
    lift: {
      sprite: function () {
        return art('lift', 34, 32, 3, function (R) {
          foot(R, -14, 0, 28, ['#1C1420', 'rgba(24,14,34,0.5)']);
          R(-14, -31, 28, 31, IRON[2]); R(-14, -31, 28, 1, IRON[5]); R(-14, -31, 1, 31, IRON[4]); R(13, -31, 1, 31, IRON[0]); R(-6, -30, 12, 5, IRON[0]);
          for (var i = 0; i < 2; i++) { var x = i ? 1 : -11; R(x, -24, 10, 24, '#7C8094'); R(x, -24, 10, 1, '#B4B8C4'); R(x, -24, 1, 24, '#A0A4B4'); R(x + 9, -24, 1, 24, '#4A4C60'); R(x + 3, -21, 4, 9, '#5C6078'); R(x + 3, -21, 4, 1, '#3A3C50'); R(x, -5, 10, 1, '#4A4C60'); R(x, -4, 10, 1, '#A0A4B4'); }
          R(-1, -24, 2, 24, '#1E1C28'); R(-12, -1, 24, 2, '#B0884C'); R(-12, -1, 24, 1, '#D8B060'); for (i = -10; i < 11; i += 6) R(i, -1, 3, 2, '#2A2636'); R(11, -17, 2, 6, IRON[0]);
        });
      },
      over: function (g, e, d) {
        q(g, d, -2, -29, 1, 2, '#FFA63C'); q(g, d, 1, -29, 1, 2, '#FFA63C'); q(g, d, -1, -29, 2, 1, '#FFA63C'); q(g, d, -1, -28, 2, 1, '#FFA63C');
        q(g, d, 11, -15, 2, 1, still() || d.now % 1600 < 900 ? '#FF6A4A' : '#6A2A30');
      },
      light: function () { return { r: 26, col: '#FFA868', glow: 0.14 }; }
    }
  };
  function propDraw(g, e, d) {
    var p = PROPS[e.v], o;
    if (!p) { g.fillStyle = '#FF00A0'; g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S); return; }
    if (p.sprite) RA.blit(g, p.sprite(e), d, e.dx || 0);
    if (p.draw) p.draw(g, e, d);
    if (p.over) { o = { sx: d.sx + (e.dx || 0) * d.S, sy: d.sy, S: d.S, now: d.now }; p.over(g, e, o); }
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
      var c = e.tone === 2 ? ['#1C3440', '#2C5458', '#40746E', '#5C9486', '#88B8A0'] : ['#3C1A2C', '#6A2C40', '#904454', '#B0626A', '#D49090'];
      RA.blit(g, art('book' + (e.tone || 1), 18, 18, 2, function (R) {
        foot(R, -8, 0, 16, ['#1C1420', 'rgba(24,14,34,0.5)']);
        R(-8, -17, 16, 17, c[1]); R(-8, -17, 16, 1, c[4]);
        R(-7, -16, 15, 3, '#C8BCB4'); R(-7, -16, 15, 1, '#E8E0D4'); R(-7, -14, 15, 1, '#8E84A0');       /* the page block, from above */
        R(-8, -13, 16, 13, c[2]); R(-8, -13, 16, 1, c[4]); R(-8, -13, 1, 13, c[3]); R(7, -13, 1, 13, c[0]); R(-8, -1, 16, 1, c[0]);
        R(-6, -13, 1, 13, c[0]); R(-5, -13, 1, 13, c[3]);                                               /* the hinge */
        R(-3, -11, 9, 9, BRASS[1]); R(-3, -11, 9, 1, BRASS[2]); R(-2, -10, 7, 7, c[1]); put(R, ['.y.', 'yYy', 'yyy', '.y.'], { y: BRASS[2], Y: '#F0DCA0' }, 0, -8);
        R(5, -13, 3, 2, BRASS[2]); R(5, -2, 3, 2, BRASS[1]);
      }), d, ox, oy);
    }
  };

  NEU.lookHome = { props: PROPS, bake: bakeHouse };
})();
