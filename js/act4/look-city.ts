/* look-city.js — the old town after midnight (rooms-d.js, room d_city; the cityprop kind is shared with the wex_city rooms).
   ───────────────────────────────────────────────────────────────────
   Everything here is unlit material: js/render/light.ts brings the lamps, the moon, the wet streaks and the bloom.
     cityfloor  one per room at (0,0): the district baked once at 1 px per world unit. Order: roofs, then the ground (it cuts
                the roofs to the grid), then street wear, then the 32 px facades and what hangs from them. LOTS is the town.
     cityprop   street furniture, foot-anchored and sorted like the player. `v` picks the look; missing art is a magenta box.
                A prop with `run` or `lines` is pressable (it talks like an npc). `glow` is a light and nothing else.
     cityfx     one per room on the bottom row (roomSpan): rain hitting the ground, and the old shade when there is no shader.
   Reduced motion: every overlay stays on its rest frame. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, A = NEU.roomArt;
  if (!KK || !A) return;

  var T = 16, sprite = A.sprite, blit = A.blit, blob = A.blob, stamp = A.stamp, hash = A.hash, W = A.W, roomOf = A.roomOf;
  function Lk() { return NEU.engineLook; }
  function still() { return A.still(); }
  function has(id) { return !!(NEU.save && NEU.save.has && NEU.save.has(id)); }

  var LIT = Lk() && Lk().LIT;
  if (LIT && LIT.city) {
    Object.assign(LIT.city, {
      amb: [0.27, 0.31, 0.50], cap: 0.84, key: [0.16, 0.20, 0.34], len: 14, wallH: 32, wet: 1.3, expo: 1.9, relief: 0.8,
      fog: [0.40, 0.42, 0.58], fogA: 0.10, shade: [0.03, 0.03, 0.10], shadeA: 0.5, gainL: 1.35, reach: 1.7, sat: 1.16, bloom: 1.0
    });
  }

  /* ── material ramps, dark to light ──────────────────────────────── */
  var SLB = ['#2C2933', '#423D43', '#4D474A', '#585050', '#706660'];   /* flagstones, sandstone */
  var SET = ['#222535', '#3A3F53', '#4A5066', '#5B6178', '#7D8398'];   /* granite setts */
  var ROD = ['#1E202B', '#2C2F3C', '#383B4A', '#454959', '#5C6072'];   /* asphalt */
  var STN = ['#292935', '#444553', '#5A5B68', '#73747E', '#999891'];   /* dressed stone, kerbs, concrete */
  var BRK = ['#33181F', '#56292E', '#743936', '#8E4C42', '#B07058'];   /* brick */
  var OCH = ['#3A2C34', '#65504A', '#806953', '#9C8566', '#BCA584'];   /* ochre plaster */
  var TEL = ['#1E2A34', '#33474F', '#455E64', '#5C7979', '#829F98'];   /* sea-green plaster */
  var ROS = ['#2C1C2E', '#4E3248', '#6A465B', '#866072', '#A9838B'];   /* old rose plaster */
  var TMB = ['#24181A', '#3E2A28', '#583D34', '#745444', '#9A7659'];   /* oak */
  var CRM = ['#443A44', '#72655F', '#8B7C6D', '#A59580', '#C6B79C'];   /* lime wash between the oak */
  var SLA = ['#161928', '#252A40', '#353C55', '#48516D', '#69758F'];   /* slate */
  var PAN = ['#28151C', '#47242B', '#653533', '#80473C', '#A2644D'];   /* clay pantile */
  var VRD = ['#12252A', '#1F3E41', '#2E5855', '#44736A', '#6A9688'];   /* old copper */
  var TIN = ['#1C1F2A', '#31353F', '#454A54', '#5C626A', '#828990'];   /* sheet metal */
  var TAR = ['#1C1A24', '#2B2934', '#393743', '#484652', '#5E5B66'];   /* roof felt */
  var GRS = ['#12221F', '#1F382E', '#2F5039', '#476A42', '#6F8A50'];   /* grass, leaves */
  var WTR = ['#0F1A2A', '#172A3C', '#223D50', '#335668', '#5C8790'];   /* canal */
  var WAY = ['#4A2A24', '#8A4A28', '#D0802E', '#FFB840', '#FFD978'];   /* a warm lit room, seen through glass */
  var CYN = ['#17455C', '#1E86A8', '#2ED0E6', '#8CF4F0'];              /* cold neon */
  var PNK = ['#5C1A56', '#C01E94', '#FF46B4', '#FFA0D8'];              /* hot neon */
  var IRN = ['#14141D', '#24252F', '#383A47', '#555866', '#7E8290'];   /* cast iron */
  var RED = ['#3A141E', '#651E2C', '#93303A', '#BC4E4A', '#DC8068'];
  var GRN = ['#13282A', '#1F4240', '#2F5E55', '#478070', '#73A48C'];
  var BLU = ['#17213A', '#26385C', '#38537E', '#547AA2', '#86A8C4'];
  var YLW = ['#4E3A1E', '#7C5E2A', '#AC8838', '#CCAC54'];              /* road paint, brass */
  var CREAM = '#CFC0A0', PAPER = '#B8AC94', GLASS = '#1A2138', GLASS2 = '#2C3858', GLASS3 = '#46567C';
  var WALL: any = { brick: BRK, ochre: OCH, teal: TEL, rose: ROS, tudor: CRM, stone: STN };
  var ROOF: any = { slate: SLA, pan: PAN, scale: SLA, copper: VRD, tin: TIN, flat: TAR };

  /* ── the grid ───────────────────────────────────────────────────── */
  function at(room, x, y) {
    var r = room.grid[y];
    return r && x >= 0 && x < r.length ? r.charAt(x) : '#';
  }
  function areaId(room, x, y) {
    var a = room.areas || [];
    for (var i = 0; i < a.length; i++) if (x >= a[i].x0 && x <= a[i].x1 && y >= a[i].y0 && y <= a[i].y1) return a[i].id;
    return '';
  }
  /* a pen that only marks the tiles `ok` allows */
  function onTiles(R, ok) {
    return function (x, y, w, h, c) {
      for (var ty = y >> 4; ty <= (y + h - 1) >> 4; ty++) for (var tx = x >> 4; tx <= (x + w - 1) >> 4; tx++) {
        if (!ok(tx, ty)) continue;
        var ax = Math.max(x, tx * T), ay = Math.max(y, ty * T);
        R(ax, ay, Math.min(x + w, tx * T + T) - ax, Math.min(y + h, ty * T + T) - ay, c);
      }
    };
  }
  /* a pen that only marks one rectangle */
  function inBox(R, x0, y0, w0, h0) {
    return function (x, y, w, h, c) {
      var ax = Math.max(x, x0), ay = Math.max(y, y0), bx = Math.min(x + w, x0 + w0), by = Math.min(y + h, y0 + h0);
      if (bx > ax && by > ay) R(ax, ay, bx - ax, by - ay, c);
    };
  }
  var GL: any = {
    A: ['.111.', '1...1', '11111', '1...1', '1...1'], B: ['1111.', '1...1', '1111.', '1...1', '1111.'],
    E: ['11111', '1....', '1111.', '1....', '11111'], G: ['.1111', '1....', '1..11', '1...1', '.111.'],
    H: ['1...1', '1...1', '11111', '1...1', '1...1'], I: ['111', '.1.', '.1.', '.1.', '111'],
    K: ['1...1', '1..1.', '111..', '1..1.', '1...1'], M: ['1...1', '11.11', '1.1.1', '1...1', '1...1'],
    N: ['1...1', '11..1', '1.1.1', '1..11', '1...1'], O: ['.111.', '1...1', '1...1', '1...1', '.111.'],
    P: ['1111.', '1...1', '1111.', '1....', '1....'], R: ['1111.', '1...1', '1111.', '1..1.', '1...1'],
    S: ['.1111', '1....', '.111.', '....1', '1111.'], T: ['11111', '..1..', '..1..', '..1..', '..1..'],
    U: ['1...1', '1...1', '1...1', '1...1', '.111.'], V: ['1...1', '1...1', '1...1', '.1.1.', '..1..'],
    W: ['1...1', '1...1', '1.1.1', '11.11', '1...1'], X: ['1...1', '.1.1.', '..1..', '.1.1.', '1...1'],
    Y: ['1...1', '.1.1.', '..1..', '..1..', '..1..'],
    '2': ['111.', '...1', '.11.', '1...', '1111'], ' ': ['..', '..', '..', '..', '..']
  };
  function wordW(w) { var n = 0; for (var i = 0; i < w.length; i++) n += GL[w.charAt(i)][0].length + 1; return n - 1; }
  function word(R, w, x, y, col, under?) {
    for (var i = 0; i < w.length; i++) {
      var rows = GL[w.charAt(i)];
      for (var r = 0; r < 5; r++) for (var k = 0; k < rows[r].length; k++) if (rows[r].charAt(k) === '1') {
        if (under) R(x + k, y + r + 1, 1, 1, under);
        R(x + k, y + r, 1, 1, col);
      }
      x += rows[0].length + 1;
    }
  }
  /* a shape given as rows of [offset, length] */
  function rowsOf(R, rows, x, y, c) { for (var i = 0; i < rows.length; i++) if (rows[i][1]) R(x + rows[i][0], y + i, rows[i][1], 1, c); }

  /* ── stone: courses of blocks, longer than a tile, breaking joint ── */
  function blocks(Q, x0, y0, x1, y1, M, hs, lo, hi, seed) {
    var y = y0, r = 0;
    while (y < y1) {
      var h = hs[r % hs.length], x = x0 - ((hash(r, seed, 1) * hi) | 0), i = 0;
      while (x < x1) {
        var a = hash(i, r, seed), b = hash(i, r, seed + 1), l = lo + ((a * (hi - lo + 1)) | 0);
        Q(x, y, l, h, M[0]);
        if (b > 0.86) Q(x, y, l - 1, h - 1, M[3]);
        else if (b < 0.13) Q(x, y, l - 1, h - 1, M[1]);
        else Q(x, y, l - 1, h - 1, M[2]);
        if (a > 0.35) Q(x, y, ((l - 2) * (0.4 + a * 0.6)) | 0, 1, b > 0.86 ? M[4] : b < 0.13 ? M[2] : M[3]);
        if (b > 0.4) Q(x + 1, y + h - 2, l - 2, 1, b > 0.86 ? M[2] : M[1]);
        if (a < 0.12) Q(x + 3, y + h - 4, 5, 3, M[1]);
        x += l; i++;
      }
      y += h; r++;
    }
  }
  /* small setts: a quiet field, tone drifting over areas bigger than a tile */
  function setts(Q, x0, y0, x1, y1, M, seed) {
    for (var y = y0, r = 0; y < y1; y += 6, r++) {
      for (var x = x0 - (r & 1) * 4, i = 0; x < x1; i++) {
        var a = hash(i, r, seed), l = 7 + ((a * 3) | 0), n = hash(x >> 6, y >> 5, seed + 3), b = hash(i, r, seed + 1) * 0.7 + n * 0.3;
        Q(x, y, l, 6, M[0]);
        var k = b > 0.78 ? 3 : b < 0.24 ? 1 : 2;
        Q(x, y, l - 1, 5, M[k]);
        Q(x + 1, y, l - 3, 1, M[k + 1]);
        if (b < 0.7) Q(x + 1, y + 4, l - 2, 1, M[k - 1 || 1]);
        x += l;
      }
    }
  }
  /* rings of setts round (cx, cy): the square is laid from the fountain outwards */
  function ringSetts(Q, cx, cy, r0, r1, M) {
    for (var y = -r1; y <= r1; y++) for (var x = -r1; x <= r1; x++) {
      var yy = y * 1.18, r = Math.sqrt(x * x + yy * yy);
      if (r < r0 || r >= r1) continue;
      var c = ((r - r0) / 7) | 0, f = (r - r0) - c * 7, n = Math.round((r0 + c * 7 + 3) * 6.2832 / 10), a = (Math.atan2(yy, x) / 6.2832 + 0.5) * n + (c & 1) * 0.5;
      var s = a | 0, u = (a - s) * 10, pale = c === 3 || c === 7, h = hash(s, c, 77);
      if (f < 1 || u < 1.1) { Q(cx + x, cy + y, 1, 1, M[0]); continue; }
      var k = pale ? (h < 0.3 ? 2 : 3) : (h > 0.85 ? 3 : h < 0.3 ? 1 : 2), up = y < 0 ? f > 5.6 : f < 2.4;
      Q(cx + x, cy + y, 1, 1, pale ? SLB[up ? 4 : k] : M[up ? k + 1 : k]);
    }
  }

  var PUDDLE: any[] = [
    [[8, 13], [3, 24], [1, 30], [0, 33], [2, 32], [2, 27], [6, 20], [15, 9]],
    [[4, 9], [1, 16], [0, 19], [1, 19], [4, 13]],
    [[14, 16], [9, 26], [4, 34], [1, 40], [0, 42], [0, 39], [3, 38], [10, 33], [20, 21], [26, 9]],
    [[2, 8], [0, 13], [0, 14], [1, 15], [3, 14], [6, 9]]
  ];
  function puddle(Q, k, x, y, c) {
    var p = PUDDLE[k];
    rowsOf(Q, p, x, y - 1, '#23283A');
    rowsOf(Q, p, x, y, '#2B3550');
    for (var i = 1; i < p.length - 1; i++) if (i % 3 !== 0) Q(x + p[i][0] + 3 + i, y + i, Math.max(2, (p[i][1] * 0.4) | 0), 1, '#3D4C70');
    Q(x + p[p.length - 1][0], y + p.length - 1, p[p.length - 1][1], 1, '#4C5B7C');
    if (c) c.puddles.push(x + (p[2][0] + p[2][1] >> 1), y + (p.length >> 1));
  }
  function crack(Q, x, y, n, c, s) {
    for (var i = 0; i < n; i++) { var k = hash(i, s, 5); Q(x, y, 3, 1, c); x += k < 0.75 ? 2 : -1; y += k < 0.3 ? 0 : 1; }
  }
  function leaf(Q, x, y, k) {
    var c = ['#8A5230', '#A8742E', '#6E3A2C'][k % 3];
    Q(x, y, 3, 1, c); Q(x + 1, y - 1 + (k & 1) * 2, 2, 1, c);
  }
  function grate(Q, x, y) {
    Q(x, y, 14, 6, IRN[0]); Q(x, y, 14, 1, IRN[3]); Q(x, y + 5, 14, 1, IRN[2]);
    for (var i = 1; i < 13; i += 3) Q(x + i, y + 1, 1, 4, IRN[3]);
  }
  function manhole(Q, x, y, c) {
    var rows = [[4, 8], [2, 12], [1, 14], [0, 16], [0, 16], [0, 16], [1, 14], [2, 12], [4, 8]];
    rowsOf(Q, rows, x, y + 1, ROD[0]); rowsOf(Q, rows, x, y, IRN[2]);
    Q(x + 4, y, 8, 1, IRN[4]); Q(x + 2, y + 1, 2, 1, IRN[4]);
    Q(x + 3, y + 3, 4, 1, IRN[0]); Q(x + 9, y + 3, 4, 1, IRN[0]); Q(x + 2, y + 5, 5, 1, IRN[0]); Q(x + 9, y + 5, 5, 1, IRN[0]); Q(x + 7, y + 2, 2, 5, IRN[1]);
    if (c) c.vents.push(x + 8, y + 3);
  }

  /* ── the ground ─────────────────────────────────────────────────── */
  function ground(R, room, c) {
    var X1 = room.w * T, Y1 = room.h * T, x, y, X, Y, ch;
    function where(set, area?) { return function (tx, ty) { return set.indexOf(at(room, tx, ty)) >= 0 && (!area || areaId(room, tx, ty) === area); }; }
    var pave = onTiles(R, function (tx, ty) { var id; return at(room, tx, ty) === ',' && (id = areaId(room, tx, ty)) !== 'd_yard' && id !== 'd_garden'; });
    blocks(pave, 0, 0, X1, Y1, SLB, [11, 13, 10], 15, 27, 3);
    setts(onTiles(R, where('=fb')), 0, 0, X1, Y1, SET, 9);
    court(onTiles(R, where('=f')), c);
    road(R, room, onTiles(R, where('.z')), c);
    patio(R);
    square(R, onTiles(R, where('=f', 'd3_square')));
    garden(R, room, onTiles(R, where('g')), onTiles(R, where(',', 'd_garden')));
    yard(R, onTiles(R, where(',', 'd_yard')));
    terrace(R, onTiles(R, where('t')));
    platform(R, onTiles(R, where('_')));
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      ch = at(room, x, y); X = x * T; Y = y * T;
      if (ch === 's') stairs(R, X, Y);
      else if (ch === 'w') { canal(R, room, x, y, X, Y); c.anim.push(x, y); }
      else if (ch === 'b') bridge(R, room, x, y, X, Y);
      else if (ch === 'r') rails(R, room, x, y, X, Y);
      if (ch === ',' || ch === '=') kerbs(R, room, x, y, X, Y);
    }
  }
  /* the setts of the dealers' court and the alley: a dished gutter, relaid patches, standing water */
  function court(Q, c) {
    var i, x, y, h;
    for (x = 21 * T, i = 0; x < 39 * T; x += 13, i++) { y = 9 * T + 4 + (i > 9 ? 1 : 0) + (i > 15 ? 1 : 0); Q(x, y, 13, 8, STN[0]); Q(x, y + 1, 12, 6, STN[i % 5 === 3 ? 2 : 1]); Q(x, y + 1, 11, 1, STN[2]); Q(x, y + 4, 12, 2, STN[0]); }
    for (y = 19 * T, i = 0; y < 23 * T; y += 12, i++) { Q(29 * T + 3, y, 8, 12, STN[0]); Q(29 * T + 4, y, 6, 11, STN[i % 3 ? 1 : 2]); Q(29 * T + 6, y, 2, 11, STN[0]); }
    [[22, 4, 46, 30], [31, 6, 58, 24], [26, 10, 66, 22], [35, 10, 40, 22], [22, 19, 50, 25], [34, 18, 40, 30]].forEach(function (b, n) {
      for (y = 0; y < b[3]; y += 6) { h = ((hash(n, y, 71) * 10) | 0) - 5; for (x = h; x < b[2] - h; x += 9) { Q(b[0] * T + x, b[1] * T + y, 9, 6, ROD[0]); Q(b[0] * T + x, b[1] * T + y, 8, 5, n & 1 ? ROD[4] : ROD[2]); Q(b[0] * T + x + 1, b[1] * T + y, 6, 1, n & 1 ? SET[3] : ROD[4]); } }
    });
    grate(Q, 30 * T, 9 * T + 5); grate(Q, 28 * T + 13, 21 * T);
    puddle(Q, 2, 24 * T, 7 * T, c); puddle(Q, 0, 34 * T, 10 * T + 2, c); puddle(Q, 1, 28 * T, 4 * T + 6, c); puddle(Q, 0, 31 * T, 20 * T + 6, c); puddle(Q, 1, 23 * T, 20 * T, c);
  }
  function kerbs(R, room, x, y, X, Y) {
    var dn = at(room, x, y + 1), up = at(room, x, y - 1), lt = at(room, x - 1, y), rt = at(room, x + 1, y), j = (x * 5) % 16, me = at(room, x, y);
    if (dn === '.' || dn === 'z') {
      var low = dn === 'z' ? 1 : 0;                         /* the kerb drops at the crossing */
      R(X, Y + 9, T, 1, SLB[0]); R(X, Y + 10, T, 3 + low, STN[3]); R(X, Y + 10, T, 1, STN[4]); R(X, Y + 13 + low, T, 3 - low, STN[1]);
      R(X + j, Y + 10, 1, 6, STN[0]);
    }
    if (up === '.' || up === 'z') { R(X, Y, T, 4, STN[3]); R(X, Y, T, 1, STN[4]); R(X, Y + 4, T, 1, SLB[0]); R(X + j, Y, 1, 4, STN[1]); }
    if (rt === '.') { R(X + 11, Y, 4, T, STN[3]); R(X + 11, Y, 1, T, STN[4]); R(X + 15, Y, 1, T, STN[0]); R(X + 11, Y + j, 4, 1, STN[1]); }
    if (lt === '.' && me === ',') { R(X, Y, 4, T, STN[3]); R(X, Y, 1, T, STN[4]); R(X + 4, Y, 1, T, SLB[0]); R(X, Y + j, 4, 1, STN[1]); }
    if (dn === 'w') {
      R(X, Y + 7, T, 1, SLB[0]); R(X, Y + 8, T, 8, STN[2]); R(X, Y + 8, T, 1, STN[4]); R(X, Y + 14, T, 2, STN[0]); R(X, Y + 13, T, 1, STN[1]);
      R(X + j, Y + 9, 1, 5, STN[0]); R(X + j + 1, Y + 9, 1, 4, STN[3]);
    }
    if (up === 'w') { R(X, Y, T, 6, STN[2]); R(X, Y, T, 1, STN[4]); R(X, Y + 5, T, 1, STN[1]); R(X, Y + 6, T, 1, SLB[0]); R(X + j, Y + 1, 1, 4, STN[0]); }
    if (me === ',' && lt === '=' ) { R(X, Y, 2, T, STN[3]); R(X, Y, 1, T, STN[4]); R(X + 2, Y, 1, T, SLB[0]); }
    if (me === ',' && rt === '=') { R(X + 13, Y, 3, T, STN[3]); R(X + 13, Y, 1, T, STN[4]); R(X + 15, Y, 1, T, STN[1]); }
    if (me === ',' && dn === '=') { R(X, Y + 12, T, 3, STN[3]); R(X, Y + 12, T, 1, STN[4]); R(X, Y + 15, T, 1, STN[0]); R(X + j, Y + 12, 1, 3, STN[1]); }
    if (me === ',' && up === '=') { R(X, Y, T, 3, STN[3]); R(X, Y, T, 1, STN[4]); R(X, Y + 3, T, 1, SLB[0]); R(X + j, Y, 1, 3, STN[1]); }
  }
  function road(R, room, Q, c) {
    var X1 = room.w * T, i, k;
    /* two carriageways: the street (rows 19-22) and the lane (33-35) */
    [[1, 19, 19, 4], [20, 33, 17, 3]].forEach(function (b, n) {
      var x0 = b[0] * T, y0 = b[1] * T, w = b[2] * T, h = b[3] * T;
      Q(x0, y0, w, h, ROD[2]);
      /* tar laid in strips, each with a raked edge */
      for (i = 0; i < 9 + n; i++) {
        var px = x0 + ((hash(i, n, 21) * w) | 0), py = y0 + 6 + ((hash(i, n, 22) * (h - 16)) | 0), pw = 22 + ((hash(i, n, 23) * 40) | 0), ph = 7 + ((hash(i, n, 24) * 9) | 0), dk = i & 1;
        Q(px, py, pw, ph, ROD[dk ? 1 : 3]); Q(px + 2, py - 1, pw - 5, 1, ROD[dk ? 1 : 3]); Q(px, py, pw, 1, dk ? ROD[0] : ROD[4]); Q(px + 1, py + ph, pw - 3, 1, dk ? ROD[3] : ROD[1]);
      }
      for (i = 0; i < 6; i++) crack(Q, x0 + ((hash(i, n, 25) * w) | 0), y0 + 5 + ((hash(i, n, 26) * (h - 20)) | 0), 9 + i, ROD[0], i + n * 9);
      /* channel stones along both kerbs */
      for (i = 0; i < w; i += 11) {
        k = hash(i, n, 27);
        Q(x0 + i, y0, 11, 6, ROD[0]); Q(x0 + i, y0 + 1, 10, 4, k > 0.6 ? SET[2] : SET[1]); Q(x0 + i, y0 + 1, 9, 1, SET[3]);
        Q(x0 + i, y0 + h - 6, 11, 6, ROD[0]); Q(x0 + i, y0 + h - 5, 10, 4, k < 0.4 ? SET[2] : SET[1]); Q(x0 + i, y0 + h - 5, 9, 1, SET[3]);
      }
    });
    /* the tram: two rails set in granite, tarred over where the line was given up */
    for (i = 1 * T; i < 23 * T; i += 9) {
      if (i > 20 * T + 6 && hash(i, 1, 28) < 0.35) continue;
      for (k = 0; k < 4; k++) { R(i, 20 * T + 3 + k * 5, 9, 5, SET[0]); R(i, 20 * T + 3 + k * 5, 8, 4, SET[1 + ((hash(i, k, 29) * 2.4) | 0)]); R(i, 20 * T + 3 + k * 5, 7, 1, SET[3]); }
    }
    [20 * T + 4, 20 * T + 18].forEach(function (ry) {
      R(T, ry - 1, 21 * T, 4, ROD[0]); R(T, ry, 21 * T, 2, IRN[3]); R(T, ry, 21 * T, 1, '#A3A7B2');
    });
    /* lane dashes, stop bar, crossing */
    for (i = 1 * T + 6; i < 20 * T; i += 34) if (i < 8 * T || i > 11 * T) { R(i, 21 * T + 13, 19, 2, YLW[2]); R(i + 5, 21 * T + 13, 4, 1, YLW[3]); R(i + 12, 21 * T + 14, 3, 1, ROD[2]); }
    for (i = 20 * T + 8; i < 37 * T; i += 34) { R(i, 34 * T + 7, 18, 2, YLW[2]); R(i + 3, 34 * T + 7, 5, 1, YLW[3]); R(i + 10, 34 * T + 8, 4, 1, ROD[2]); }
    for (k = 0; k < 6; k++) {
      var sy = 19 * T + 7 + k * 9;
      R(9 * T + 1, sy, 30, 5, '#9A958C'); R(9 * T + 1, sy, 30, 1, '#BDB7AA'); R(9 * T + 2, sy + 4, 28, 1, '#77736E');
      for (i = 0; i < 4; i++) if (hash(i, k, 31) > 0.45) R(9 * T + 3 + i * 7, sy + 1 + ((i + k) & 1), 3 + (k & 1), 2, ROD[2]);
    }
    R(8 * T + 6, 19 * T + 7, 4, 50, '#8C877F'); R(8 * T + 6, 19 * T + 7, 1, 50, '#B0AA9E'); R(8 * T + 7, 20 * T + 9, 3, 5, ROD[2]); R(8 * T + 8, 21 * T + 10, 2, 4, ROD[2]);
    grate(R, 5 * T + 2, 19 * T); grate(R, 16 * T + 1, 19 * T); grate(R, 13 * T + 4, 22 * T + 10); grate(R, 24 * T, 33 * T); grate(R, 33 * T + 4, 33 * T); grate(R, 29 * T, 35 * T + 10);
    manhole(R, 12 * T + 8, 22 * T - 9, c); manhole(R, 26 * T, 34 * T + 1, c); manhole(R, 3 * T, 19 * T + 8, null);
    puddle(Q, 2, 14 * T, 21 * T + 8, c); puddle(Q, 0, 4 * T + 4, 22 * T, c); puddle(Q, 1, 6 * T + 8, 19 * T + 10, c); puddle(Q, 1, 17 * T, 19 * T + 7, c);
    puddle(Q, 2, 30 * T, 33 * T + 10, c); puddle(Q, 1, 27 * T + 10, 35 * T, c); puddle(Q, 3, 35 * T, 35 * T - 3, c);
  }
  /* the cafe floor: clay quarries with slate corners, inside a stone border */
  function patio(R) {
    var x0 = 44 * T + 2, y0 = 4 * T + 2, w = 17 * T - 4, h = 6 * T - 4, x, y, a = PAN, i;
    R(x0 - 4, y0 - 4, w + 8, h + 8, STN[0]); R(x0 - 4, y0 - 4, w + 8, 4, STN[3]); R(x0 - 4, y0 - 4, 4, h + 8, STN[3]);
    R(x0 + w, y0, 4, h + 3, STN[2]); R(x0, y0 + h, w + 4, 3, STN[2]); R(x0 - 4, y0 - 4, w + 8, 1, STN[4]); R(x0 - 4, y0 - 4, 1, h + 8, STN[4]);
    for (i = 14; i < w; i += 26) { R(x0 + i, y0 - 4, 1, 4, STN[0]); R(x0 + i, y0 + h, 1, 3, STN[0]); }
    for (i = 10; i < h; i += 22) { R(x0 - 4, y0 + i, 4, 1, STN[0]); R(x0 + w, y0 + i, 4, 1, STN[0]); }
    var Q = inBox(R, x0, y0, w, h);
    Q(x0, y0, w, h, '#3A262C');
    for (y = 0; y < h; y += 12) for (x = 0; x < w + 12; x += 12) {
      var k = hash(x, y, 73), c = k > 0.8 ? '#7A4C44' : k < 0.2 ? '#5C3A3C' : '#6A4240';
      var ox = ((y / 12) & 1) * 6;                         /* running bond: no grid of crossings */
      Q(x0 + x - ox, y0 + y, 11, 11, c); if (k > 0.3) Q(x0 + x - ox, y0 + y, 9, 1, '#7E5248'); Q(x0 + x - ox, y0 + y + 10, 11, 1, '#50323A');
    }
    R(51 * T + 2, 6 * T + 10, 11, 11, '#4A3E38'); R(51 * T + 4, 6 * T + 12, 6, 5, '#6A5A4A'); R(51 * T + 9, 6 * T + 17, 3, 2, '#6A5A4A');     /* a missing quarry */
    crack(Q, 47 * T, 8 * T + 6, 12, '#33222A', 4); crack(Q, 57 * T, 5 * T + 2, 9, '#33222A', 7);
    R(56 * T + 6, 8 * T + 10, 9, 4, '#3A2622'); R(56 * T + 3, 8 * T + 12, 7, 3, '#3A2622'); R(56 * T + 15, 8 * T + 11, 4, 3, CREAM); R(56 * T + 16, 8 * T + 12, 2, 1, '#5A3A2C');   /* the dropped cup */
    leaf(R, 45 * T, 9 * T, 0); leaf(R, 54 * T + 6, 9 * T + 4, 1); leaf(R, 59 * T, 5 * T + 6, 2);
  }
  function square(R, Q) {
    var i;
    ringSetts(Q, 51 * T + 8, 20 * T - 4, 24, 80, SET);
    for (i = 0; i < 9; i++) leaf(Q, 43 * T + ((hash(i, 3, 41) * 16 * T) | 0), 18 * T + ((hash(i, 3, 42) * 5 * T) | 0), i);
    puddle(Q, 0, 43 * T + 8, 21 * T + 8, null); puddle(Q, 1, 58 * T - 4, 18 * T, null); puddle(Q, 3, 54 * T, 22 * T + 6, null);
  }
  function garden(R, room, G, P) {
    var x0 = 65 * T, x1 = 79 * T, y0 = 2 * T, y1 = 12 * T, i, x, y, X, Y;
    G(x0, y0, x1 - x0, y1 - y0, GRS[2]);
    for (i = 0; i < 46; i++) {                              /* mown and unmown patches, wider than a tile */
      var px = x0 + ((hash(i, 1, 33) * (x1 - x0)) | 0), py = y0 + ((hash(i, 1, 34) * (y1 - y0)) | 0), pw = 14 + ((hash(i, 1, 35) * 20) | 0);
      G(px, py, pw, 6, GRS[1]); G(px + 3, py - 2, pw - 8, 2, GRS[1]); G(px + 2, py + 6, pw - 6, 2, GRS[1]);
    }
    for (i = 0; i < 620; i++) {
      var gx = x0 + ((hash(i, 2, 36) * (x1 - x0)) | 0), gy = y0 + ((hash(i, 2, 37) * (y1 - y0)) | 0), gk = hash(i, 2, 38);
      if (gk < 0.7) { G(gx, gy, 1, 3, GRS[3]); G(gx + 2, gy + 1, 1, 2, GRS[3]); G(gx, gy, 1, 1, GRS[4]); G(gx + 1, gy + 3, 2, 1, GRS[1]); }
      else if (gk < 0.8) { G(gx, gy, 2, 2, gk < 0.75 ? '#C4B8D4' : '#C8A85C'); G(gx, gy + 2, 1, 2, GRS[3]); }
      else { G(gx, gy, 3, 1, GRS[3]); G(gx + 1, gy + 1, 3, 1, GRS[1]); }
    }
    P(x0 - 16, y0, x1 - x0 + 16, y1 - y0, '#4C4748');       /* cinder path with set-in flags */
    for (i = 0; i < 240; i++) { var cx = x0 + ((hash(i, 4, 36) * (x1 - x0)) | 0), cy = y0 + ((hash(i, 4, 37) * (y1 - y0)) | 0); P(cx, cy, 2, 1, i & 1 ? '#5E585A' : '#3C383E'); P(cx + 4, cy + 3, 2, 2, i & 1 ? '#3C383E' : '#5A5456'); }
    var fl = [13, 11, 15], fy = y0 + 1;
    for (i = 0; fy < y1; i++) {                             /* sunk flags, no two alike, some gone under */
      var fh = fl[i % 3];
      for (x = x0 - 16 - ((hash(i, 1, 39) * 12) | 0), y = 0; x < x1; y++) {
        var fk = hash(y, i, 39), fw = 13 + ((fk * 13) | 0), up = (fk * 37 | 0) % 3;
        if (fk > 0.16) { P(x + 2, fy + fh - 2, fw - 4, 1, '#332F36'); P(x + 1, fy + 1 + up, fw - 3, fh - 4 - up, SLB[fk > 0.8 ? 3 : 2]); P(x + 2, fy + up, fw - 5, 1, SLB[fk > 0.8 ? 4 : 3]); P(x + 2, fy + fh - 3, fw - 5, 1, SLB[1]); if (fk > 0.6 && fk < 0.7) P(x + 3, fy + fh - 5, 5, 3, GRS[1]); }
        x += fw;
      }
      fy += fh;
    }
    for (y = 2; y < 12; y++) for (x = 64; x < 80; x++) {
      X = x * T; Y = y * T;
      if (at(room, x, y) === 'g') {
        if (at(room, x, y + 1) === ',') { R(X, Y + 12, T, 4, GRS[0]); R(X, Y + 12, T, 1, TMB[4]); R(X, Y + 13, T, 2, TMB[2]); }
        if (at(room, x, y - 1) === ',') { R(X, Y, T, 3, TMB[2]); R(X, Y, T, 1, TMB[4]); R(X, Y + 3, T, 1, GRS[0]); }
        if (at(room, x + 1, y) === ',') { R(X + 13, Y, 3, T, TMB[2]); R(X + 13, Y, 1, T, TMB[4]); R(X + 15, Y, 1, T, TMB[0]); }
        if (at(room, x - 1, y) === ',') { R(X, Y, 3, T, TMB[2]); R(X, Y, 1, T, TMB[4]); R(X + 3, Y, 1, T, GRS[0]); }
      }
    }
    for (i = 0; i < 12; i++) leaf(R, 66 * T + ((hash(i, 6, 41) * 12 * T) | 0), 3 * T + ((hash(i, 6, 42) * 8 * T) | 0), i);
  }
  var SLABS: any[] = [[65, 15, 56, 38], [68.5, 15, 60, 38], [72.25, 15, 90, 44], [65, 17.4, 44, 46], [67.75, 17.4, 66, 46], [71.9, 17.75, 58, 42], [75.5, 17.75, 58, 42],
    [65, 20.25, 72, 40], [69.5, 20.25, 40, 40], [72, 20.4, 52, 46], [75.25, 20.4, 60, 46], [65, 22.75, 50, 56], [68.1, 22.75, 64, 56], [72.1, 23.25, 50, 48], [75.25, 23.25, 60, 48]];
  function yard(R, Q) {
    var i, s, C = ['#2B2A33', '#44424B', '#535058', '#5F5C63', '#7A7678'];
    Q(65 * T, 15 * T, 14 * T, 11 * T, C[0]);
    for (i = 0; i < SLABS.length; i++) {
      s = SLABS[i]; var x = s[0] * T, y = s[1] * T, k = hash(i, 5, 44), b = k > 0.7 ? 3 : 2;
      Q(x + 1, y + 1, s[2] - 2, s[3] - 2, C[b]); Q(x + 1, y + 1, s[2] - 3, 1, C[b + 1]); Q(x + 1, y + 1, 1, s[3] - 3, C[b + 1]); Q(x + 1, y + s[3] - 2, s[2] - 2, 1, C[1]);
      if (k < 0.45) crack(Q, x + 8 + k * 30, y + 6, 12, C[1], i);
      if (k > 0.5) { Q(x + 10, y + 14, 18, 3, C[1]); Q(x + 14, y + 17, 20, 2, C[1]); Q(x + 6, y + 12, 9, 2, C[1]); }
    }
    for (i = 0; i < 26; i++) {                              /* one van, leaving in a hurry */
      var ty = 19 * T + 10 + i, tx = 66 * T + 8 + ((i * i) >> 4);
      Q(tx, ty, 3, 1, C[0]); Q(tx + 13, ty - 3, 3, 1, C[0]);
    }
    rowsOf(Q, PUDDLE[0], 73 * T, 19 * T + 6, '#26222E'); rowsOf(Q, PUDDLE[1], 73 * T + 5, 19 * T + 8, '#3B2C48'); Q(73 * T + 9, 19 * T + 10, 9, 1, '#2F5058');
    var vx = 69 * T + 3, vy = 20 * T + 2;
    for (i = 0; i < 46; i += 6) { Q(vx + i, vy, 4, 2, '#8E8A80'); Q(vx + i, vy + 26, 4, 2, '#8E8A80'); }
    for (i = 2; i < 26; i += 6) { Q(vx, vy + i, 2, 4, '#8E8A80'); Q(vx + 46, vy + i, 2, 4, '#8E8A80'); }
    word(Q, 'VAN', vx + 14, vy + 11, '#A09C90');
    grate(R, 72 * T - 2, 22 * T + 4);
    R(74 * T + 4, 21 * T + 8, 8, 1, TIN[4]); R(74 * T + 2, 21 * T + 7, 3, 3, TIN[3]); R(74 * T + 11, 21 * T + 7, 3, 3, TIN[3]); R(74 * T + 2, 21 * T + 8, 1, 1, C[1]); R(74 * T + 13, 21 * T + 8, 1, 1, C[1]);
    for (i = 0; i < 7; i++) { var wx = 65 * T + ((hash(i, 8, 45) * 13 * T) | 0), wy = 25 * T + 8 + (i % 3) * 2; Q(wx, wy - 3, 1, 4, GRS[3]); Q(wx + 2, wy - 2, 1, 3, GRS[3]); Q(wx - 2, wy - 1, 1, 2, GRS[2]); }
    puddle(Q, 2, 65 * T + 6, 21 * T + 10, null);
  }
  /* the pigeon court: felt sheets on a flat roof, a plank floor somebody laid for parties, a parapet round it */
  function terrace(R, Q) {
    var x, y, i, k;
    for (y = 2 * T, k = 0; y < 12 * T; y += 26, k++) for (x = T - (k & 1) * 30; x < 19 * T; x += 60) {
      var h = hash(x, y, 51);
      Q(x, y, 60, 26, TAR[h > 0.6 ? 3 : 2]); Q(x, y, 60, 1, TAR[4]); Q(x, y + 24, 60, 2, TAR[1]); Q(x + 58, y, 2, 26, TAR[1]); Q(x, y, 1, 26, TAR[h > 0.6 ? 4 : 3]);
      if (h < 0.4) { Q(x + 12, y + 8, 22, 10, TAR[1]); Q(x + 12, y + 8, 22, 1, TAR[3]); }
      else if (h > 0.75) crack(Q, x + 20, y + 6, 9, TAR[1], k);
    }
    for (x = 5 * T, k = 0; x < 13 * T; x += 7, k++) {       /* planks */
      var a = 5 * T + 6 + ((hash(k, 1, 52) * 4) | 0), b = 9 * T + 8 - ((hash(k, 2, 52) * 4) | 0), t = hash(k, 3, 52);
      R(x, a, 7, b - a + 2, TMB[0]); R(x, a, 6, b - a, TMB[t > 0.7 ? 3 : 2]); R(x, a, 1, b - a, TMB[t > 0.7 ? 4 : 3]); R(x + 5, a, 1, b - a, TMB[1]);
      R(x, a + 14 + ((t * 24) | 0), 6, 1, TMB[0]); R(x + 2, a + 2, 1, 1, TMB[0]); R(x + 2, b - 3, 1, 1, TMB[0]);
      if (t < 0.3) R(x + 3, a + 30, 1, 9, TMB[1]);
    }
    skylight(R, 5 * T - 12, 2 * T + 12, 22, 18, 1); skylight(R, 14 * T - 2, 6 * T + 10, 20, 16, 1);
    for (i = 0; i < 14; i++) { k = hash(i, 3, 53); Q(5 * T + ((k * 70) | 0), 2 * T + 2 + ((hash(i, 4, 53) * 20) | 0), 2, 1 + (i & 1), '#A6A49C'); }
    /* parapet: inner faces where the roof ends */
    R(T, 4 * T, 3, 8 * T, STN[2]); R(T, 4 * T, 1, 8 * T, STN[4]); R(T + 3, 4 * T, 1, 8 * T, TAR[0]);
    R(19 * T - 5, 5 * T, 5, 7 * T, STN[2]); R(19 * T - 5, 5 * T, 1, 7 * T, STN[4]); R(19 * T - 1, 5 * T, 1, 7 * T, STN[0]);
    for (i = 6; i < 7 * T; i += 21) { R(19 * T - 4, 5 * T + i, 3, 1, STN[0]); R(T + 1, 4 * T + i, 2, 1, STN[0]); }
    [[T, 2 * T], [5 * T, 14 * T]].forEach(function (s) {
      R(s[0], 12 * T - 6, s[1], 6, STN[2]); R(s[0], 12 * T - 6, s[1], 1, STN[4]); R(s[0], 12 * T - 2, s[1], 2, STN[0]);
      for (i = 9; i < s[1]; i += 23) R(s[0] + i, 12 * T - 5, 1, 3, STN[0]);
    });
    puddle(Q, 0, 2 * T, 9 * T + 14, null); puddle(Q, 1, 15 * T, 9 * T, null); puddle(Q, 3, 13 * T + 4, 3 * T + 12, null);
  }
  function skylight(R, x, y, w, h, on) {
    var a = on ? WAY[2] : GLASS, b = on ? WAY[1] : GLASS2;
    R(x + 1, y + h, w, 2, TAR[0]); R(x, y, w, h, IRN[2]); R(x, y, w, 1, IRN[4]); R(x, y, 1, h, IRN[4]); R(x + 2, y + 2, w - 4, h - 4, a);
    R(x + 2, y + (h >> 1), w - 4, h - 2 - (h >> 1), b);
    if (on) { R(x + 3, y + 3, 4, 2, WAY[4]); R(x + w - 8, y + h - 7, 4, 3, WAY[0]); } else { R(x + 3, y + 3, 3, 2, GLASS3); R(x + 5, y + 5, 3, 2, GLASS3); }
    for (var i = 6; i < w - 2; i += 6) R(x + i, y + 1, 1, h - 2, IRN[2]);
    R(x + 1, y + (h >> 1) - 1, w - 2, 1, IRN[3]);
  }
  function stairs(R, X, Y) {
    R(X, Y, T, T, IRN[0]);
    for (var k = 0; k < 4; k++) { R(X, Y + k * 4, T, 3, TIN[2]); R(X, Y + k * 4, T, 1, TIN[4]); for (var i = 2; i < 16; i += 4) R(X + i, Y + k * 4 + 1, 2, 1, TIN[1]); }
    if (X === 3 * T) { R(X, Y, 2, T, IRN[3]); R(X, Y, 1, T, IRN[4]); } else { R(X + 14, Y, 2, T, IRN[1]); R(X + 14, Y, 1, T, IRN[4]); }
  }
  function canal(R, room, x, y, X, Y) {
    var up = at(room, x, y - 1), dn = at(room, x, y + 1), k, h;
    R(X, Y, T, T, WTR[1]);
    for (k = 0; k < 4; k++) { h = hash(x, y * 4 + k, 60); if (h < 0.62) { R(X + ((h * 23) | 0) % 9, Y + k * 4 + 1, 5 + ((h * 31) | 0) % 6, 1, WTR[h < 0.3 ? 2 : 0]); } }
    if (up !== 'w') {                                       /* the near quay drops to the water */
      R(X, Y, T, 7, STN[0]); for (k = (x & 1) * 5; k < 16; k += 10) { R(X + k, Y, 9, 3, STN[1]); R(X + k, Y, 8, 1, STN[2]); } R(X + 2, Y + 3, 9, 3, STN[1]); R(X + 12, Y + 3, 4, 3, STN[1]);
      R(X, Y + 6, T, 1, GRS[1]); R(X + 3, Y + 7, 6, 1, GRS[0]); R(X + 12, Y + 5, 3, 2, GRS[2]);
    }
    if (dn !== 'w') { R(X, Y + 13, T, 3, WTR[0]); R(X + 4, Y + 12, 7, 1, WTR[0]); }
    if (at(room, x + 1, y) === 'b') R(X + 13, Y, 3, T, WTR[0]);
    if (at(room, x - 1, y) === 'b') R(X, Y, 3, T, WTR[0]);
  }
  function bridge(R, room, x, y, X, Y) {
    var w = at(room, x - 1, y) === 'w', e = at(room, x + 1, y) === 'w', X2 = X + 11;
    if (w || e) {
      var bx = w ? X : X2;
      R(bx, Y, 5, T, STN[2]); R(bx, Y, 1, T, STN[4]); R(bx + 4, Y, 1, T, STN[0]); R(bx, Y + 15, 5, 1, STN[0]); R(bx + 1, Y, 3, 1, STN[4]);
      R(w ? X + 5 : X + 10, Y, 1, T, SET[0]);
      if (y === 31 || y === 34) { var py = y === 31 ? Y : Y + 9; R(bx - 1, py, 7, 7, STN[0]); R(bx - 1, py, 6, 6, STN[3]); R(bx - 1, py, 6, 1, STN[4]); R(bx + 1, py + 2, 2, 2, STN[1]); }
    }
  }
  function rails(R, room, x, y, X, Y) {
    var k, h, n = y - 35;
    R(X, Y, T, T, '#29262E');
    for (k = 0; k < 9; k++) { h = hash(x * 9 + k, y, 70); R(X + ((h * 89) | 0) % 14, Y + ((h * 199) | 0) % 15, 2 + (k & 1), 1, k % 3 ? '#3D3942' : '#1C1A22'); }
    if (at(room, x, y - 1) === '_') { R(X, Y, T, 4, '#15131B'); R(X, Y + 4, T, 1, '#1E1B24'); }
    if (n === 1) { if (x === 62) { R(X + 6, Y + 2, 8, 12, IRN[1]); R(X + 6, Y + 2, 8, 1, IRN[4]); R(X + 8, Y + 4, 4, 3, RED[0]); R(X + 8, Y + 9, 4, 3, GRN[0]); } return; }
    for (k = 1; k < 16; k += 8) { R(X + k, Y + 1, 5, 14, TMB[1]); R(X + k, Y + 1, 5, 1, TMB[3]); R(X + k, Y + 1, 1, 13, TMB[2]); R(X + k + 5, Y + 2, 1, 13, '#1C1A22'); R(X + k + 1, Y + 7, 3, 1, TMB[0]); }
    [4, 11].forEach(function (ry) { R(X, Y + ry - 1, T, 4, '#1C1A22'); R(X, Y + ry - 1, T, 3, IRN[2]); R(X, Y + ry - 1, T, 1, '#A8AAB4'); });
    if (x === 41) { R(X, Y + 1, 7, 14, TMB[2]); R(X, Y + 1, 7, 1, TMB[4]); R(X + 6, Y + 1, 1, 14, TMB[0]); R(X + 7, Y + 3, 3, 3, IRN[3]); R(X + 7, Y + 10, 3, 3, IRN[3]); R(X + 1, Y + 5, 5, 6, RED[2]); R(X + 1, Y + 7, 5, 2, CREAM); }
  }
  function platform(R, Q) {
    blocks(Q, 40 * T, 29 * T, 63 * T, 35 * T, ['#3A3A46', '#5B5A64', '#6A6870', '#76737A', '#96928F'], [12], 24, 24, 80);
    var i, x;
    for (x = 41 * T; x < 63 * T; x += 16) {
      R(x, 34 * T + 3, 16, 5, YLW[2]); R(x, 34 * T + 3, 16, 1, YLW[3]); R(x, 34 * T + 8, 16, 1, YLW[0]);
      for (i = 1; i < 16; i += 4) R(x + i, 34 * T + 5, 2, 2, YLW[1]);
      R(x, 34 * T + 10, 16, 4, STN[3]); R(x, 34 * T + 10, 16, 1, STN[4]); R(x + ((x >> 4) & 1) * 15, 34 * T + 10, 1, 4, STN[1]); R(x, 34 * T + 14, 16, 2, STN[0]);
    }
    R(51 * T + 7, 32 * T + 3, 4, 17, '#918C82'); R(51 * T + 4, 32 * T + 5, 3, 3, '#918C82'); R(51 * T + 3, 32 * T + 18, 12, 3, '#918C82'); R(51 * T + 8, 32 * T + 9, 3, 2, '#6A6870'); R(51 * T + 5, 32 * T + 19, 3, 1, '#6A6870');
    puddle(Q, 0, 54 * T, 31 * T + 4, null); puddle(Q, 3, 46 * T, 32 * T, null);
    crack(Q, 58 * T, 31 * T + 6, 10, '#3A3A46', 3);
  }

  /* ── the town: lots ─────────────────────────────────────────────────
     [x, w, base, top, roof, wall, upper floor(s), ground floor, opt]
     base = the row the facade stands on, top = first roof row, in tiles; one letter a tile.
     upper  l lit  c curtain  t television  d dark  s shutters  b balcony  k cat on the sill  . wall
     ground D door  W lit window  w dark window  B boards  P posters  G roller shutter  V pipes  M the painted door
            X an exit the engine draws  I ivy  . wall ; shops cover their letters
     opt    tall: one more floor, shops: [first tile, tiles, word, awning ramp, goods], v: ridge runs north-south */
  var LOTS: any[] = [
    /* the edges of the map and the ends of walls */
    [0, 1, 38, 0, 'slate', 'brick', '.', '.', { v: 1 }], [79, 1, 25, 0, 'slate', 'brick', '.', '.', { v: 1 }], [64, 1, 21, 19, 'slate', 'brick', '.', '.', { v: 1 }],
    [19, 1, 23, 22, '', 'brick', 'd', 'V'], [40, 1, 23, 22, '', 'brick', '.', 'P'], [39, 2, 37, 35, 'pan', 'brick', 'd.', '.V'],
    /* roof court and its neighbours */
    [1, 2, 3, 0, 'slate', 'teal', 'ld', 'Dw'], [3, 2, 1, 0, '', 'brick', 'd.', 'V.'], [5, 3, 1, 0, '', 'loft', '', ''],
    [8, 6, 1, 0, '', 'brick', 'l.dc.d', 'W.DVwP'], [14, 5, 4, 0, 'pan', 'ochre', 'cl.sd', 'wDW.V'],
    [19, 2, 18, 0, 'slate', 'brick', '..', '..', { v: 1 }],
    /* dealers' hall */
    [21, 2, 3, 0, 'copper', 'tudor', 'lc', 'DW'], [23, 4, 1, 0, '', 'rose', 'd.sl', 'P.wV'], [27, 7, 1, 0, '', 'stone', 'd.l.l.d', 'w.....w'],
    [34, 3, 1, 0, '', 'teal', 'c.d', 'WVP'], [37, 2, 3, 0, 'pan', 'ochre', 'ds', 'wD'],
    [39, 2, 17, 0, 'pan', 'brick', '..', '..', { v: 1 }],
    /* cafe court */
    [41, 3, 4, 0, 'scale', 'teal', 'lkl', 'W.D'], [44, 4, 1, 0, '', 'ochre', 'ds.d', 'w.wV'], [48, 10, 1, 0, '', 'rose', 'sd.sd.sd.s', 'D.........', { shops: [[1, 5, 'BAKE', RED, 0]] }],
    [58, 5, 1, 0, '', 'brick', 'd.lc.', 'V.wDP'], [63, 2, 5, 0, 'slate', 'brick', 'ld', 'V.'],
    /* the garden wall */
    [65, 2, 3, 0, 'pan', 'tudor', 'cl', 'WD'], [67, 12, 1, 0, '', 'brick', 'd..l....d...', 'I.IIwIIIVI.I'],
    /* the street, north side */
    [1, 2, 14, 12, 'slate', 'ochre', 'cd', 'WD'], [5, 5, 14, 12, 'pan', 'brick', 'l.d.t', 'WVPM.'], [10, 4, 14, 12, 'copper', 'teal', 'kdll', '....', { shops: [[0, 4, 'TAPES', BLU, 1]] }],
    [14, 5, 14, 12, 'slate', 'ochre', 's.ccd', 'VX...', { shops: [[2, 3, 'KEYS', GRN, 2]] }],
    /* the alley, north side */
    [21, 3, 18, 12, 'pan', 'rose', 'd.l|c.s', 'wVP', { tall: 1 }], [24, 5, 17, 12, 'tin', 'brick', '.d.d.', 'VX...', { tall: 0 }],
    [31, 4, 17, 12, 'slate', 'teal', 'l.dd|sc.t', 'wD.P', { tall: 1 }], [35, 4, 17, 12, 'flat', 'brick', 'd.ld|b.bd', 'VBD.', { tall: 1 }], [39, 2, 18, 12, 'pan', 'stone', '..', '..'],
    /* the square, north side */
    [41, 3, 14, 12, 'slate', 'tudor', 'dcl', 'w.D'], [44, 4, 14, 12, 'pan', 'rose', 'lclk', '.XW.'], [48, 3, 14, 12, 'copper', 'brick', 's.d', 'PwV'],
    [53, 4, 14, 12, 'scale', 'teal', 'td.l', '....', { shops: [[0, 4, 'PAWN', PNK, 3]] }], [57, 6, 14, 12, 'pan', 'ochre', 'cl.ds.', 'W.DwV.'],
    [63, 2, 18, 6, 'slate', 'brick', '.d', 'V.', { v: 1 }],
    /* the yard */
    [65, 9, 14, 12, 'tin', 'brick', 'd.d.l.d.d', '.GGGVwGGD'], [74, 5, 17, 12, 'copper', 'tudor', 'l.d.c|..d.l', 'WD.wV', { tall: 1 }],
    /* the canal, north bank */
    [1, 4, 28, 26, 'slate', 'rose', 'lc.d', 'WD.w'], [5, 4, 28, 26, 'pan', 'tudor', 'dlkl', 'P.DW'], [9, 5, 28, 26, 'scale', 'teal', 'l.t.c', 'wD.WV'], [16, 3, 28, 26, 'pan', 'ochre', 'bdl', 'WDV'],
    /* the lane, north side, two deep */
    [19, 7, 27, 24, 'flat', 'brick', '.l..d.l', '.......'], [26, 7, 26, 23, 'slate', 'ochre', 'd.l..d.', '.......'], [33, 8, 26, 24, 'copper', 'rose', '.d..l.d.', '........'],
    [20, 3, 32, 28, 'pan', 'brick', 'l.d', 'DwV'], [23, 3, 30, 27, 'copper', 'teal', 'd.c|lks', 'VDP', { tall: 1 }], [26, 3, 30, 27, 'tin', 'ochre', 'sls', '...', { shops: [[0, 3, '', BLU, 4]] }],
    [29, 5, 30, 27, 'slate', 'tudor', 'd.l.c|l.cdt', 'WD.w.', { tall: 1 }], [34, 6, 30, 27, 'pan', 'rose', 'cd.ls.|.b.dbl', 'PwD.WV', { tall: 1 }],
    [40, 1, 32, 27, 'slate', 'stone', '.', '.'], [19, 1, 35, 28, 'slate', 'brick', '.', '.'],
    /* the station */
    [41, 10, 28, 26, 'slate', 'station', '', ''], [53, 10, 28, 26, 'slate', 'station', '', ''],
    /* roofs east of the station: a hill of houses nobody can walk to */
    [63, 6, 25, 22, 'slate', 'teal', '......', '......'],
    [63, 5, 30, 26, 'pan', 'ochre', 'l.dc.', '.....'], [68, 6, 29, 26, 'slate', 'rose', 'd.l.dl', '......'], [74, 6, 30, 26, 'copper', 'brick', '.lc.d.', '......'],
    [63, 4, 35, 31, 'scale', 'brick', 'd.ls', '....'], [67, 7, 34, 30, 'pan', 'tudor', 'l.d.cl.', '.......'], [74, 6, 36, 31, 'slate', 'teal', 'd.t.l.', '......'],
    [63, 6, 41, 36, 'copper', 'rose', '......', '......'], [67, 7, 41, 35, 'slate', 'ochre', '.......', '.......'], [74, 6, 41, 37, 'pan', 'brick', '......', '......'],
    /* the backs of the houses south of the lane */
    [0, 7, 41, 39, 'pan', 'brick', '.......', '.......'], [7, 6, 41, 39, 'slate', 'brick', '......', '......'], [13, 6, 41, 39, 'copper', 'brick', '......', '......'],
    [19, 6, 41, 38, 'pan', 'brick', '......', '......'], [25, 7, 41, 38, 'slate', 'brick', '.......', '.......'], [32, 9, 41, 38, 'scale', 'brick', '.........', '.........']
  ];

  /* one roof covering, w by h px; `dim` 1 = the slope that faces away */
  function cover(R, kind, x, y, w, h, dim) {
    var M = ROOF[kind], Q = inBox(R, x, y, w, h), i, j, r, b, k, lo = M[dim ? 0 : 1], md = M[dim ? 1 : 2], hi = M[dim ? 2 : 3], tp = M[dim ? 3 : 4];
    Q(x, y, w, h, md);
    if (kind === 'slate') {
      for (j = 0, r = 0; j < h; j += 5, r++) {
        Q(x, y + j + 4, w, 1, lo);
        for (i = -(r & 1) * 4; i < w; i += 8) {
          k = hash(x + i, y + j, 90); b = hash((x + i) >> 5, (y + j) >> 4, 91);
          if (k + b > 1.42) Q(x + i, y + j, 7, 4, hi); else if (k + b < 0.42) Q(x + i, y + j, 7, 4, lo);
          Q(x + i, y + j, 7, 1, k + b > 1.42 ? tp : hi); Q(x + i + 7, y + j, 1, 5, lo);
        }
      }
    } else if (kind === 'pan') {
      for (i = 0; i < w; i += 6) { Q(x + i, y, 2, h, hi); Q(x + i, y, 1, h, tp); Q(x + i + 5, y, 1, h, lo); }
      for (j = 7, r = 0; j < h; j += 8, r++) for (i = 0; i < w; i += 6) {
        Q(x + i, y + j, 5, 1, lo); Q(x + i, y + j + 1, 3, 1, tp);
        if (hash(x + i, y + j, 92) > 0.88) { Q(x + i + 1, y + j - 6, 4, 6, lo); Q(x + i + 1, y + j - 6, 4, 1, md); }
      }
    } else if (kind === 'scale') {
      for (j = 0, r = 0; j < h; j += 5, r++) for (i = -(r & 1) * 4; i < w; i += 8) {
        k = hash(x + i, y + j, 93);
        Q(x + i, y + j, 8, 5, lo); Q(x + i, y + j, 7, 3, k > 0.8 ? hi : md); Q(x + i + 1, y + j + 3, 5, 1, k > 0.8 ? hi : md); Q(x + i, y + j, 7, 1, hi);
      }
    } else if (kind === 'copper' || kind === 'tin') {
      for (i = 0, r = 0; i < w; i += 11, r++) {
        Q(x + i, y, 1, h, tp); Q(x + i + 1, y, 1, h, lo); Q(x + i + 10, y, 1, h, lo);
        k = hash(x + i, y, 94);
        for (j = 8 + ((k * 18) | 0); j < h; j += 26) { Q(x + i + 2, y + j, 8, 1, lo); Q(x + i + 2, y + j + 1, 8, 1, hi); }
        if (k > 0.55) { Q(x + i + 4, y + ((k * 11) | 0), 3, 9, hi); Q(x + i + 5, y + ((k * 11) | 0) + 9, 2, 5, hi); }
        if (k < 0.3) { Q(x + i + 3, y + 4, 4, 7, kind === 'tin' ? '#5E4238' : lo); Q(x + i + 4, y + 11, 2, 5, kind === 'tin' ? '#5E4238' : lo); }
      }
    } else {
      for (j = 0, r = 0; j < h; j += 22, r++) for (i = -(r & 1) * 24; i < w; i += 48) { Q(x + i, y + j, 48, 1, tp); Q(x + i, y + j + 21, 48, 1, lo); Q(x + i + 47, y + j, 1, 22, lo); if (hash(i, j, 95) > 0.6) Q(x + i + 9, y + j + 6, 17, 9, lo); }
    }
  }
  function ridge(R, M, x, y, w) {
    R(x, y, w, 4, M[1]); R(x, y, w, 2, M[4]); R(x, y + 2, w, 1, M[3]); R(x, y + 4, w, 1, M[0]);
    for (var i = 5; i < w; i += 9) R(x + i, y, 1, 4, M[1]);
  }
  function stack(R, x, y, pots, c, smoke) {
    var w = pots * 5 + 4;
    R(x + 1, y + 15, w + 1, 2, '#14131C');
    R(x, y, w, 16, BRK[2]); R(x, y, 1, 16, BRK[3]); R(x + w - 2, y, 2, 16, BRK[1]);
    for (var j = 5; j < 16; j += 3) { R(x, y + j, w, 1, BRK[1]); R(x + ((j * 5) % w), y + j + 1, 1, 2, BRK[1]); }
    R(x - 1, y, w + 2, 4, STN[2]); R(x - 1, y, w + 2, 1, STN[4]); R(x - 1, y + 3, w + 2, 1, STN[0]);
    for (var p = 0; p < pots; p++) { R(x + 2 + p * 5, y - 5, 4, 5, PAN[3]); R(x + 2 + p * 5, y - 5, 4, 1, PAN[4]); R(x + 5 + p * 5, y - 4, 1, 4, PAN[1]); R(x + 3 + p * 5, y - 5, 2, 1, PAN[0]); }
    if (smoke) c.smoke.push(x + 3, y - 7);
  }
  function dormer(R, M, x, y, on) {
    var i;
    R(x + 1, y + 16, 15, 1, M[0]);
    for (i = 0; i < 6; i++) R(x + 7 - i - 1, y + i, 4 + i * 2, 1, i & 1 ? M[2] : M[3]);
    R(x + 7, y - 1, 2, 1, M[4]);
    for (i = 0; i < 7; i++) { R(x + 6 - i, y + i, 2, 1, M[4]); R(x + 8 + i, y + i, 2, 1, M[1]); }
    R(x + 2, y + 6, 12, 10, CRM[1]); R(x + 2, y + 6, 1, 10, CRM[3]); R(x + 13, y + 6, 1, 10, CRM[0]);
    pane(R, x + 4, y + 7, 8, 8, on, null);
  }
  /* a glazed opening: sash frame, one of the lives behind it */
  function pane(R, x, y, w, h, k, c) {
    R(x - 1, y - 1, w + 2, h + 2, TMB[0]);
    if (k === 'd' || k === 's') {
      R(x, y, w, h, GLASS); R(x, y, w, 2, GLASS2); R(x + w - 4, y + 2, 2, 2, GLASS3); R(x + w - 6, y + 4, 2, 2, GLASS3); R(x + 1, y + h - 2, 3, 2, GLASS2);
    } else if (k === 't') {
      R(x, y, w, h, '#22436A'); R(x, y + h - 4, w, 4, '#1B3050'); R(x + 2, y + h - 5, 4, 3, CYN[2]);
      if (c) c.tv.push(x + 2, y + h - 5);
    } else {
      R(x, y, w, h, WAY[2]); R(x, y, w, h >> 1, WAY[3]); R(x, y + h - 2, w, 2, WAY[1]);
      if (k === 'c') { R(x, y, 2, h, RED[2]); R(x + w - 2, y, 2, h, RED[2]); R(x + 2, y, 1, h - 3, RED[3]); R(x + w - 3, y, 1, h - 3, RED[1]); }
      else if (k === 'k') { R(x + 2, y + h - 4, 4, 4, '#1B1622'); R(x + 1, y + h - 6, 4, 3, '#1B1622'); R(x + 1, y + h - 7, 1, 1, '#1B1622'); R(x + 4, y + h - 7, 1, 1, '#1B1622'); }
      else if (hash(x, y, 96) > 0.5) { R(x + w - 3, y + h - 5, 2, 5, WAY[0]); R(x + w - 4, y + h - 6, 4, 2, WAY[0]); }
    }
    if (k !== 't') { R(x + (w >> 1), y, 1, h, TMB[1]); R(x, y + (h >> 1) - 1, w, 1, TMB[1]); }
  }
  /* wall cloth: x, y, w, h px of one material */
  function wall(R, mat, x, y, w, h) {
    var M = WALL[mat], Q = inBox(R, x, y, w, h), i, j, r, k;
    Q(x, y, w, h, M[2]);
    if (mat === 'brick') {
      for (j = h - 1, r = 0; j >= 0; j -= 4, r++) {
        Q(x, y + j, w, 1, M[1]);
        for (i = -(r & 1) * 4; i < w; i += 8) {
          k = hash(x + i, y + j, 97);
          if (k > 0.84) Q(x + i, y + j - 3, 7, 3, M[3]); else if (k < 0.12) Q(x + i, y + j - 3, 7, 3, M[1]);
          Q(x + i + 7, y + j - 3, 1, 3, M[1]); Q(x + i, y + j - 3, 6, 1, k > 0.84 ? M[4] : M[3]);
        }
      }
    } else if (mat === 'stone') {
      for (j = 0, r = 0; j < h; j += 6, r++) for (i = -(r & 1) * 8; i < w; i += 16) {
        k = hash(x + i, y + j, 98);
        Q(x + i, y + j, 16, 6, M[1]); Q(x + i, y + j, 15, 5, k > 0.8 ? M[3] : M[2]); Q(x + i, y + j, 14, 1, M[3]);
      }
    } else if (mat === 'tudor') {
      Q(x, y + 3, w, 2, TMB[2]); Q(x, y + 3, w, 1, TMB[3]);
      Q(x, y + h - 19, w, 3, TMB[2]); Q(x, y + h - 19, w, 1, TMB[4]); Q(x, y + h - 17, w, 1, TMB[0]);
      for (i = 0; i <= w; i += 16) { Q(x + i - 1, y, 3, h, TMB[2]); Q(x + i - 1, y, 1, h, TMB[4]); Q(x + i + 1, y, 1, h, TMB[1]); }
      for (i = 0; i < 9; i++) { Q(x + 2 + i, y + h - 5 - i, 3, 1, TMB[2]); Q(x + w - 5 - i, y + h - 5 - i, 3, 1, TMB[2]); }
    } else {
      for (i = 0; i < w; i += 13) {                         /* rain stains hang from the eave, damp climbs from the ground */
        k = hash(x + i, y, 99);
        if (k > 0.5) { Q(x + i, y + 4, 4, 5 + ((k * 7) | 0), M[1]); Q(x + i + 1, y + 9 + ((k * 7) | 0), 2, 3, M[1]); }
        Q(x + i, y + h - 6 - ((k * 4) | 0), 9 + ((k * 6) | 0), 7, M[1]);
      }
      if (hash(x, y, 100) > 0.35) {                         /* plaster fell off; brick under it */
        i = x + 6 + ((hash(x, y, 101) * (w - 22)) | 0); j = y + h - 14;
        Q(i, j, 9, 6, BRK[1]); Q(i + 2, j - 2, 6, 2, BRK[1]); Q(i + 1, j + 1, 5, 2, BRK[3]); Q(i + 4, j + 4, 5, 2, BRK[2]); Q(i, j - 1, 2, 1, M[4]); Q(i + 2, j - 3, 6, 1, M[4]);
      }
      for (j = 4, r = 0; j < h - 3; j += 5, r++) { Q(x, y + j, r & 1 ? 4 : 6, 4, M[3]); Q(x, y + j, r & 1 ? 4 : 6, 1, M[4]); Q(x + w - (r & 1 ? 4 : 6), y + j, r & 1 ? 4 : 6, 4, M[3]); Q(x + w - (r & 1 ? 4 : 6), y + j, 6, 1, M[4]); }
    }
  }
  function sill(R, M, x, y, w) { R(x - 1, y, w + 2, 2, STN[3]); R(x - 1, y, w + 2, 1, STN[4]); R(x - 1, y + 2, w + 2, 1, M[0]); }
  function upper(R, M, k, x, y, c) {                        /* a 16 x 14 bay; y is the top of the floor */
    if (k === '.') return;
    R(x + 3, y + 2, 10, 1, STN[2]);
    if (k === 'b') {
      pane(R, x + 4, y + 4, 8, 9, 'l', c);
      R(x, y + 13, 16, 2, STN[2]); R(x, y + 13, 16, 1, STN[4]);
      R(x, y + 8, 16, 1, IRN[4]); for (var i = 0; i < 16; i += 3) R(x + i, y + 9, 1, 4, IRN[3]);
      R(x + 1, y + 6, 4, 2, GRS[3]); R(x + 2, y + 5, 2, 1, GRS[4]); R(x + 12, y + 6, 3, 2, GRS[2]);
      return;
    }
    pane(R, x + 4, y + 4, 8, 7, k, c);
    sill(R, M, x + 3, y + 12, 10);
    if (k === 's') { [x, x + 12].forEach(function (sx) { R(sx, y + 3, 4, 9, GRN[2]); R(sx, y + 3, 4, 1, GRN[4]); R(sx + 3, y + 3, 1, 9, GRN[0]); R(sx, y + 6, 3, 1, GRN[1]); R(sx, y + 9, 3, 1, GRN[1]); }); }
    else if (k === 'l' && hash(x, y, 102) > 0.45) { R(x + 4, y + 10, 8, 2, GRS[2]); R(x + 5, y + 9, 3, 1, GRS[3]); R(x + 9, y + 9, 2, 1, RED[3]); R(x + 4, y + 12, 8, 2, PAN[3]); R(x + 4, y + 12, 8, 1, PAN[4]); }
  }
  function doorway(R, M, x, y, s) {                         /* recessed, 12 wide, on two steps; y is the top, 18 high */
    var P = [GRN, RED, BLU, TMB][(s * 4) | 0];
    R(x + 1, y + 1, 14, 17, STN[1]); R(x + 1, y + 1, 14, 2, STN[3]); R(x + 1, y + 1, 14, 1, STN[4]); R(x + 1, y + 3, 1, 14, STN[3]);
    R(x + 3, y + 3, 10, 13, '#15121C');
    R(x + 4, y + 4, 8, 2, WAY[3]); R(x + 7, y + 4, 1, 2, TMB[0]);
    R(x + 4, y + 7, 8, 9, P[2]); R(x + 4, y + 7, 8, 1, P[4]); R(x + 4, y + 7, 1, 9, P[3]); R(x + 11, y + 7, 1, 9, P[0]);
    R(x + 6, y + 9, 2, 2, P[1]); R(x + 9, y + 9, 2, 2, P[1]); R(x + 6, y + 12, 5, 3, P[1]); R(x + 10, y + 11, 1, 1, YLW[3]);
    R(x + 2, y + 16, 12, 2, STN[3]); R(x + 2, y + 16, 12, 1, STN[4]);
  }
  function posters(R, x, y, s) {
    var sets = [[PAPER, RED[2]], ['#A88E54', '#3A2A40'], ['#7D92A0', '#27324A'], ['#A66A7A', '#381E34']], a = sets[(s * 4) | 0], b = sets[((s * 4) | 0) + 1 & 3];
    R(x + 1, y + 4, 7, 10, a[0]); R(x + 1, y + 4, 7, 1, '#CFC6B0'); R(x + 2, y + 6, 5, 3, a[1]); R(x + 2, y + 10, 5, 1, a[1]); R(x + 2, y + 12, 3, 1, a[1]); R(x + 6, y + 13, 2, 1, '#3A3038');
    R(x + 9, y + 6, 6, 8, b[0]); R(x + 9, y + 6, 6, 1, '#CFC6B0'); R(x + 10, y + 8, 2, 4, b[1]); R(x + 13, y + 9, 1, 3, b[1]); R(x + 10, y + 13, 4, 1, b[1]);
  }
  function pipe(R, x, y, h) {
    R(x, y, 3, h, IRN[3]); R(x, y, 1, h, IRN[4]); R(x + 2, y, 1, h, IRN[1]);
    for (var j = 6; j < h - 2; j += 11) { R(x - 1, y + j, 5, 2, IRN[3]); R(x - 1, y + j, 5, 1, IRN[4]); }
    R(x + 1, y + h - 3, 4, 3, IRN[3]); R(x + 1, y + h - 3, 4, 1, IRN[4]);
  }
  function ivy(R, x, y, h, s) {
    for (var i = 0; i < 11; i++) {
      var a = hash(i, s, 103), b = hash(i, s, 104), px = x + ((a * 12) | 0), py = y + ((b * (h - 6)) | 0), w = 4 + ((a * 9) | 0) % 4;
      R(px, py + 1, w, 4, GRS[1]); R(px, py, w - 1, 3, GRS[2]); R(px + 1, py, 2, 1, GRS[4]); R(px + w - 2, py + 2, 1, 1, GRS[3]);
    }
  }
  function ground0(R, M, k, x, y, s, c) {                   /* a 16 x 18 bay on the pavement */
    if (k === 'D') doorway(R, M, x, y, s);
    else if (k === 'W' || k === 'w') { R(x + 2, y + 2, 12, 1, STN[3]); pane(R, x + 3, y + 4, 10, 8, k === 'W' ? (s > 0.5 ? 'c' : 'l') : 'd', c); sill(R, M, x + 2, y + 13, 12); }
    else if (k === 'B') {
      R(x + 2, y + 3, 12, 11, '#15121C');
      R(x + 1, y + 4, 14, 3, TMB[3]); R(x + 1, y + 4, 14, 1, TMB[4]); R(x + 2, y + 8, 13, 2, TMB[2]); R(x + 2, y + 8, 13, 1, TMB[3]); R(x + 1, y + 11, 13, 3, TMB[3]); R(x + 1, y + 11, 13, 1, TMB[4]);
      for (var i = 0; i < 9; i++) R(x + 3 + i, y + 12 - i, 3, 1, TMB[4]);
    } else if (k === 'P') posters(R, x, y, s);
    else if (k === 'V') {
      pipe(R, x + 11, y - 14, 32); R(x + 1, y + 5, 7, 8, IRN[2]); R(x + 1, y + 5, 7, 1, IRN[4]); R(x + 2, y + 7, 5, 3, STN[4]); R(x + 4, y + 7, 1, 2, RED[2]); R(x + 4, y + 13, 1, 5, IRN[1]);
    } else if (k === 'I') ivy(R, x - 2, y - 13, 32, x);
    else if (k === 'M') {                                   /* a door that is only paint */
      for (var a = 0; a < 5; a++) R(x + 7 - a, y - 10 + a, 2 + a * 2, 1, ['#6A3C86', '#8A4C9C', '#6A3C86', '#4E2E6C', '#4E2E6C'][a]);
      R(x + 1, y - 5, 14, 23, '#4E2E6C'); R(x + 1, y - 5, 2, 23, '#7E52A0'); R(x + 13, y - 5, 2, 23, '#38204E'); R(x + 3, y - 4, 10, 20, '#2E1C48');
      R(x + 5, y - 1, 2, 2, '#A88AC0'); R(x + 9, y + 3, 2, 2, '#A88AC0'); R(x + 6, y + 7, 2, 2, '#7E52A0'); R(x + 4, y + 16, 2, 5, '#7E52A0'); R(x + 11, y + 15, 1, 4, '#7E52A0');
    }
  }
  function shopfront(R, s, X, y, c) {                       /* y is the top of the ground floor, 18 high */
    var x = X + s[0] * T + 1, w = s[1] * T - 2, P = s[3], nm = s[2], goods = s[4], i, px, ph;
    var neon = goods === 3, top = goods === 4 ? y + 4 : y + 9;
    R(x, y - 1, w, 19, P[0]); R(x, y - 1, 1, 19, P[3]);
    /* panes, door last */
    var dw = 11, gx = x + 2, gw = w - dw - 5, gy = y + 7, gh = 8;
    R(gx, gy, gw, gh, WAY[2]); R(gx, gy, gw, 3, WAY[3]); R(gx, gy + gh - 1, gw, 1, WAY[1]);
    if (goods === 4) { R(gx, gy, gw, gh, '#5AB6C4'); R(gx, gy, gw, 3, CYN[3]); }
    for (i = 0; i < gw - 3; i += 6) {
      px = gx + 1 + i; ph = 2 + ((hash(px, goods, 105) * 4) | 0);
      if (goods === 0) { R(px, gy + gh - 3, 5, 2, TMB[3]); R(px + 1, gy + gh - 4, 3, 1, TMB[4]); }
      else if (goods === 1) { R(px, gy + gh - 1 - ph, 4, ph, '#1D1726'); R(px, gy + gh - 1 - ph, 4, 1, i % 12 ? PNK[2] : CYN[2]); }
      else if (goods === 2) { R(px + 1, gy + 1, 1, 5, TMB[0]); R(px, gy + 1, 3, 2, TMB[0]); R(px + 2, gy + 5, 1, 1, TMB[0]); }
      else if (goods === 3) { R(px, gy + gh - 1 - ph, 5, ph, i % 12 ? '#2A1A30' : '#4A2C3C'); R(px + 1, gy + gh - 2 - ph, 2, 1, '#2A1A30'); }
      else { R(px, gy + 1, 5, 6, STN[4]); R(px + 1, gy + 2, 3, 3, '#1C2C3C'); c.dryers.push(px + 1, gy + 2); }
    }
    for (i = 18; i < gw - 4; i += 18) R(gx + i, gy, 1, gh, P[1]);
    R(x, y + 15, w, 3, P[1]); R(x, y + 15, w, 1, P[3]);
    px = x + w - dw - 1;
    R(px, y + 6, dw, 12, P[0]); R(px + 1, y + 7, dw - 2, 11, P[2]); R(px + 1, y + 7, 1, 11, P[3]); R(px + 3, y + 8, dw - 6, 6, goods === 4 ? '#8CF4F0' : WAY[3]); R(px + dw - 3, y + 14, 1, 1, YLW[3]);
    R(px, y + 17, dw, 1, STN[4]);
    /* fascia */
    R(x - 1, y - 2, w + 2, 8, P[1]); R(x - 1, y - 2, w + 2, 1, P[3]); R(x - 1, y + 5, w + 2, 1, P[0]);
    if (nm) word(R, nm, x + ((w - wordW(nm)) >> 1), y - 1 + 1, neon ? '#F4D8E8' : CREAM, P[0]);
    else for (i = 0; i < 3; i++) { R(x + 8 + i * 12, y, 5, 4, CYN[2]); R(x + 9 + i * 12, y + 1, 3, 2, P[1]); }
    if (goods === 4) return;
    /* awning */
    for (i = 0; i < w + 2; i += 5) {
      var A5 = (i / 5) & 1 ? CREAM : P[2], B5 = (i / 5) & 1 ? '#93866F' : P[1], n = Math.min(5, w + 2 - i);
      R(x - 1 + i, y + 6, n, 3, A5); R(x - 1 + i, y + 9, n, 1, B5); if (n > 2) R(x + i, y + 10, n - 2, 1, B5);
    }
    R(x - 1, y + 6, w + 2, 1, '#D8CDB4');
  }
  function loft(R, x, y) {                                  /* the pigeons' own house, planks and nest holes */
    var i, j;
    R(x, y, 48, 32, TMB[2]);
    for (i = 0; i < 48; i += 6) { R(x + i, y, 1, 32, TMB[3]); R(x + i + 5, y, 1, 32, TMB[0]); }
    R(x - 2, y, 52, 5, VRD[2]); R(x - 2, y, 52, 1, VRD[4]); R(x - 2, y + 4, 52, 2, VRD[0]);
    for (j = 0; j < 2; j++) for (i = 0; i < 4; i++) {
      var hx = x + 4 + i * 11, hy = y + 8 + j * 9;
      R(hx, hy + 1, 7, 5, '#17121A'); R(hx + 1, hy, 5, 1, '#17121A'); R(hx - 1, hy + 6, 9, 2, TMB[4]); R(hx - 1, hy + 7, 9, 1, TMB[1]);
      if ((i * 3 + j * 5) % 4 === 1) { R(hx + 1, hy + 3, 4, 3, '#707488'); R(hx + 3, hy + 2, 2, 2, '#8A8EA0'); R(hx + 5, hy + 3, 1, 1, '#C8901E'); }
    }
    R(x + 3, y + 27, 42, 2, TMB[4]); R(x + 3, y + 29, 42, 1, TMB[0]);
    R(x + 7, y + 25, 3, 2, '#A6A49C'); R(x + 30, y + 26, 5, 1, '#A6A49C');
  }
  function station(R, x0, w, c) {
    var y = 27 * T, x = x0 * T, W0 = w * T, i, bay;
    wall(R, 'brick', x, y, W0, 32);
    R(x, y + 12, W0, 3, STN[2]); R(x, y + 12, W0, 1, STN[4]); R(x, y + 14, W0, 1, STN[0]);
    /* tiled dado */
    R(x, y + 15, W0, 17, GRN[1]);
    for (i = 0; i < W0; i += 8) for (bay = 0; bay < 3; bay++) { R(x + i + (bay & 1) * 4, y + 19 + bay * 4, 7, 3, GRN[2]); R(x + i + (bay & 1) * 4, y + 19 + bay * 4, 6, 1, GRN[3]); }
    R(x, y + 29, W0, 3, STN[1]); R(x, y + 29, W0, 1, STN[3]);
    for (i = 0; i < w; i += 2) {                            /* pilasters and arched panes over a row of posters */
      bay = x + i * T;
      R(bay - 2, y + 4, 4, 28, STN[2]); R(bay - 2, y + 4, 1, 28, STN[4]); R(bay + 1, y + 4, 1, 28, STN[0]);
      if (i % 4 === 0) { R(bay + 9, y + 4, 14, 1, STN[4]); R(bay + 7, y + 5, 18, 1, STN[3]); pane(R, bay + 8, y + 6, 16, 6, (i + x0) % 3 ? 'l' : 'd', c); R(bay + 12, y + 5, 1, 7, TMB[1]); R(bay + 20, y + 5, 1, 7, TMB[1]); }
      else { R(bay + 8, y + 5, 16, 6, BRK[1]); R(bay + 8, y + 5, 16, 1, BRK[0]); }
    }
    R(x + W0 - 2, y + 4, 2, 28, STN[1]);
    if (x0 === 41) {
      /* departures, under glass */
      R(x + 38, y + 14, 38, 15, IRN[0]); R(x + 38, y + 14, 38, 1, IRN[4]); R(x + 40, y + 16, 34, 11, '#10141F');
      for (i = 0; i < 3; i++) { R(x + 42, y + 17 + i * 3, 13 - i * 2, 1, WAY[3]); R(x + 58, y + 17 + i * 3, 6, 1, WAY[3]); R(x + 67, y + 17 + i * 3, 5, 1, i === 1 ? PNK[2] : CYN[2]); }
      posters(R, x + 6, y + 14, 0.1); posters(R, x + 96, y + 14, 0.6); doorway(R, STN, x + 128, y + 14, 0.1);
      /* the clock */
      var cx = x + W0 - 12, cy = y + 7;
      rowsOf(R, [[3, 5], [1, 9], [1, 9], [0, 11], [0, 11], [0, 11], [0, 11], [0, 11], [1, 9], [1, 9], [3, 5]], cx - 5, cy - 5, IRN[1]);
      rowsOf(R, [[2, 5], [1, 7], [0, 9], [0, 9], [0, 9], [0, 9], [0, 9], [1, 7], [2, 5]], cx - 4, cy - 4, '#C8C4B4');
      R(cx, cy - 3, 1, 4, IRN[0]); R(cx, cy, 3, 1, IRN[0]);
      c.clock = { x: cx, y: cy };
    } else {
      posters(R, x + 6, y + 14, 0.8); posters(R, x + 38, y + 14, 0.3); posters(R, x + 70, y + 14, 0.55); doorway(R, STN, x + 104, y + 14, 0.6);
      R(x + 132, y + 16, 20, 12, IRN[1]); R(x + 132, y + 16, 20, 1, IRN[4]); R(x + 134, y + 18, 8, 6, PNK[2]); R(x + 143, y + 18, 7, 6, CYN[2]); R(x + 134, y + 25, 16, 2, IRN[3]);    /* vending machine */
      R(x + 135, y + 19, 2, 3, CREAM); R(x + 139, y + 19, 2, 3, WAY[3]); R(x + 145, y + 19, 2, 3, CREAM);
    }
  }
  /* roof above, facade below; c collects what moves */
  function house(R, L, c) {
    var X = L[0] * T, WW = L[1] * T, o = L[8] || {}, H = o.tall ? 48 : 32, YB = (L[2] + 1) * T, YF = YB - H, Y0 = L[3] * T, k = L[4], M = ROOF[k], WM = WALL[L[5]], h = YF - Y0, i, r;
    if (k && h > 0) {
      if (o.v) {                                            /* ridge north to south: a lit west slope, a dim east one */
        cover(R, k, X, Y0, WW >> 1, h, 0); cover(R, k, X + (WW >> 1), Y0, WW >> 1, h, 1);
        i = X + (WW >> 1) - 2;
        R(i, Y0, 4, h, M[3]); R(i, Y0, 1, h, M[4]); R(i + 4, Y0, 1, h, M[0]); for (r = 6; r < h; r += 9) R(i, Y0 + r, 4, 1, M[1]);
        R(X, Y0, 2, h, IRN[3]); R(X, Y0, 1, h, IRN[4]); R(X + WW - 2, Y0, 2, h, IRN[1]); R(X + WW - 2, Y0, 1, h, IRN[3]);
      } else if (k === 'flat') {
        cover(R, k, X, Y0, WW, h, 0);
        R(X, Y0, WW, 4, STN[2]); R(X, Y0, WW, 1, STN[4]); R(X, Y0 + 4, WW, 2, TAR[0]); R(X, Y0, 4, h, STN[2]); R(X, Y0, 1, h, STN[4]); R(X + 4, Y0 + 4, 1, h, TAR[0]); R(X + WW - 4, Y0, 4, h, STN[2]); R(X + WW - 1, Y0, 1, h, STN[0]); R(X + WW - 4, Y0 + 4, 1, h, STN[4]);
      } else {
        r = h > 24 ? Math.round(h * 0.3) : 0;
        if (r) cover(R, k, X, Y0, WW, r, 1);
        cover(R, k, X, Y0 + r, WW, h - r, 0);
        ridge(R, M, X, Y0 + r, WW);
        /* party walls stand a little proud of the slates */
        R(X, Y0, 3, h, STN[2]); R(X, Y0, 1, h, STN[4]); R(X + 3, Y0, 1, h, M[0]); R(X + WW - 1, Y0, 1, h, STN[0]);
      }
    }
    if (L[5] === 'loft') { loft(R, X, YF); return; }
    if (L[5] === 'station') { R(X, YF - 2, WW, 1, M[0]); station(R, L[0], L[1], c); }
    else {
      wall(R, L[5], X, YF, WW, H);
      if (L[5] !== 'tudor') { R(X, YB - 19, WW, 2, WM[3]); R(X, YB - 19, WW, 1, WM[4]); R(X, YB - 17, WW, 1, WM[0]); }
      R(X, YB - 3, WW, 3, STN[1]); R(X, YB - 3, WW, 1, STN[3]); R(X, YB - 1, WW, 1, STN[0]);
      var ups = L[6].split('|');
      for (r = 0; r < ups.length; r++) for (i = 0; i < L[1]; i++) upper(R, WM, ups[r].charAt(i) || '.', X + i * T, YF + (o.tall ? 2 : 0) + r * 14, c);
      for (i = 0; i < L[1]; i++) ground0(R, WM, L[7].charAt(i) || '.', X + i * T, YB - 18, hash(L[0] + i, L[2], 106), c);
      (o.shops || []).forEach(function (s) { shopfront(R, s, X, YB - 18, c); });
    }
    /* the eave: last course, gutter, its shadow on the wall */
    if (M) { R(X, YF - 1, WW, 1, M[4]); R(X, YF, WW, 1, M[1]); }
    else { R(X, YF, WW, 1, STN[4]); }
    R(X, YF + 1, WW, 2, IRN[3]); R(X, YF + 1, WW, 1, IRN[4]); R(X, YF + 3, WW, 1, WM ? WM[0] : BRK[0]);
    R(X, YF + 4, 1, H - 4, WM ? WM[3] : STN[3]); R(X + WW - 1, YF + 1, 1, H - 1, WM ? WM[0] : BRK[0]);
  }
  /* what people keep on roofs, by hand, in px */
  function roofLife(R, c) {
    var S: any = SLA, P: any = PAN;
    stack(R, 33 * T + 6, 12 * T + 6, 3, c, 1); stack(R, 21 * T + 6, 12 * T + 4, 2, c, 0); stack(R, 27 * T + 8, 12 * T + 12, 1, c, 1);
    stack(R, 14 * T + 8, 14, 2, c, 1); stack(R, 1 * T + 6, 4, 1, c, 0); stack(R, 42 * T, 12, 2, c, 1); stack(R, 65 * T + 10, 6, 1, c, 0);
    stack(R, 19 * T + 3, 4 * T, 1, c, 1); stack(R, 19 * T + 18, 9 * T + 4, 1, c, 0); stack(R, 39 * T + 17, 6 * T, 1, c, 0); stack(R, 39 * T + 2, 9 * T + 8, 1, c, 1);
    stack(R, 63 * T + 4, 11 * T, 1, c, 0); stack(R, 75 * T, 12 * T + 4, 2, c, 1);
    stack(R, 23 * T + 8, 27 * T - 2, 1, c, 0); stack(R, 30 * T, 27 * T - 6, 2, c, 1); stack(R, 38 * T, 27 * T - 2, 2, c, 0); stack(R, 29 * T + 4, 23 * T + 8, 2, c, 0);
    stack(R, 65 * T, 27 * T, 2, c, 1); stack(R, 72 * T, 26 * T + 10, 2, c, 0); stack(R, 77 * T, 27 * T + 2, 1, c, 0); stack(R, 64 * T, 32 * T, 1, c, 0); stack(R, 71 * T, 30 * T + 12, 3, c, 1); stack(R, 76 * T, 32 * T, 2, c, 1); stack(R, 66 * T, 37 * T, 2, c, 0);
    stack(R, 21 * T, 38 * T + 6, 2, c, 1); stack(R, 28 * T, 38 * T + 8, 1, c, 0); stack(R, 36 * T, 38 * T + 4, 2, c, 1);
    dormer(R, S, 31 * T + 6, 13 * T - 6, 'd'); dormer(R, P, 22 * T + 12, 14 * T - 2, 'l'); dormer(R, VRD, 76 * T + 6, 13 * T, 'c'); dormer(R, P, 15 * T + 14, 14, 'd');
    dormer(R, P, 66 * T - 4, 28 * T - 8, 'l'); dormer(R, S, 69 * T + 8, 27 * T - 8, 'd'); dormer(R, P, 68 * T + 6, 31 * T + 4, 'c'); dormer(R, S, 78 * T - 8, 33 * T, 'l');
    skylight(R, 35 * T + 10, 13 * T + 8, 20, 12, 1); skylight(R, 25 * T + 4, 13 * T + 10, 22, 14, 0); skylight(R, 25 * T + 10, 14 * T + 14, 22, 12, 1); skylight(R, 34 * T, 25 * T, 18, 12, 0); skylight(R, 20 * T + 8, 25 * T - 2, 20, 12, 1);
    skylight(R, 70 * T, 37 * T, 20, 14, 1); skylight(R, 76 * T, 38 * T, 16, 12, 0);
    tower(R, 23 * T + 2, 24 * T + 2); aerial(R, 32 * T + 4, 11 * T + 14); aerial(R, 44 * T, 11 * T + 14); aerial(R, 77 * T, 11 * T + 12); aerial(R, 67 * T, 29 * T + 10); aerial(R, 38 * T + 2, 12 * T + 12); aerial(R, 6 * T, 26 * T - 4);
    washing(R, 35 * T + 6, 15 * T - 5, 48); washing(R, 68 * T, 36 * T + 4, 60);
    /* tubs and a string of bulbs over the lane: somebody's garden with no ground under it */
    for (var i = 0; i < 3; i++) { var gx = 39 * T + 2 + i * 10, gy = 12 * T + 12 + (i & 1) * 8; R(gx, gy, 9, 7, TMB[2]); R(gx, gy, 9, 1, TMB[4]); R(gx, gy + 6, 9, 1, TMB[0]); R(gx, gy - 5, 8, 5, GRS[2]); R(gx + 1, gy - 7, 5, 2, GRS[3]); R(gx + 2, gy - 5, 2, 2, i === 1 ? RED[3] : GRS[4]); }
    R(65 * T + 4, 31 * T, 1, 24, IRN[4]); R(65 * T + 10, 31 * T, 1, 24, IRN[4]); for (i = 2; i < 24; i += 4) R(65 * T + 5, 31 * T + i, 5, 1, IRN[3]);
  }
  function tower(R, x, y) {
    R(x + 2, y + 34, 26, 2, '#14131C');
    [2, 13, 24].forEach(function (dx) { R(x + dx, y + 24, 3, 12, IRN[2]); R(x + dx, y + 24, 1, 12, IRN[4]); });
    for (var k = 0; k < 9; k++) { R(x + 4 + k, y + 25 + k, 2, 1, IRN[3]); R(x + 23 - k, y + 25 + k, 2, 1, IRN[3]); }
    R(x, y + 8, 29, 17, TMB[2]);
    for (k = 0; k < 29; k += 4) { R(x + k, y + 8, 1, 17, TMB[k < 14 ? 4 : 3]); R(x + k + 3, y + 8, 1, 17, TMB[0]); }
    R(x + 22, y + 8, 7, 17, TMB[1]); R(x, y + 11, 29, 1, IRN[1]); R(x, y + 17, 29, 1, IRN[1]); R(x, y + 23, 29, 1, IRN[1]);
    for (k = 0; k < 8; k++) { R(x + 13 - k * 2, y + k, 3 + k * 4, 1, VRD[k & 1 ? 2 : 3]); R(x + 13 - k * 2, y + k, 2 + k, 1, VRD[4]); }
    R(x - 1, y + 8, 31, 1, VRD[0]);
  }
  function aerial(R, x, y) {
    R(x, y, 1, 16, IRN[4]); R(x - 6, y + 1, 13, 1, IRN[4]); R(x - 4, y + 4, 9, 1, IRN[4]); R(x - 6, y - 1, 1, 4, IRN[4]); R(x + 6, y - 1, 1, 4, IRN[4]); R(x - 3, y + 7, 7, 1, IRN[3]); R(x, y + 15, 2, 2, IRN[1]);
  }
  function washing(R, x, y, w) {
    R(x, y - 9, 2, 14, TMB[3]); R(x + w, y - 9, 2, 14, TMB[3]); R(x, y - 8, w, 1, '#8F8A92');
    R(x + 6, y - 8, 9, 9, '#A9A3AE'); R(x + 6, y - 8, 2, 9, '#C2BCC2'); R(x + 18, y - 8, 7, 7, RED[3]); R(x + 18, y - 8, 7, 1, RED[4]); R(x + 27, y - 8, 4, 5, BLU[3]); R(x + 32, y - 8, 4, 5, BLU[3]); R(x + w - 9, y - 8, 7, 10, CRM[3]); R(x + w - 9, y + 1, 7, 1, CRM[1]);
  }

  /* ── what wears the street ──────────────────────────────────────── */
  function escape(R, x, y) {                                /* a fire escape: two landings and the flights between them */
    var i, k;
    for (k = 0; k < 2; k++) {
      var ly = y + 16 + k * 15;
      for (i = 0; i < 12; i++) { R(x + (k ? 26 - i * 2 : 4 + i * 2), ly - 14 + i, 3, 1, IRN[4]); R(x + (k ? 26 - i * 2 : 4 + i * 2), ly - 13 + i, 3, 1, IRN[1]); }
      R(x, ly, 32, 2, IRN[2]); R(x, ly, 32, 1, IRN[4]); R(x, ly + 2, 32, 1, BRK[0]);
      R(x, ly - 7, 32, 1, IRN[4]); for (i = 0; i < 32; i += 4) R(x + i, ly - 6, 1, 6, IRN[3]);
    }
    R(x + 5, y + 33, 1, 11, IRN[4]); R(x + 9, y + 33, 1, 11, IRN[4]); for (i = 0; i < 4; i++) R(x + 6, y + 35 + i * 3, 3, 1, IRN[3]);
  }
  function pot(R, x, y, k) {
    R(x - 1, y, 8, 1, '#1E1B26'); R(x, y - 5, 6, 5, PAN[3]); R(x, y - 5, 6, 1, PAN[4]); R(x + 5, y - 4, 1, 4, PAN[1]);
    R(x - 1, y - 9, 8, 4, GRS[2]); R(x, y - 11, 5, 2, GRS[3]); R(x + 1, y - 11, 2, 1, GRS[4]); R(x + 4, y - 7, 3, 2, GRS[1]);
    if (k) { R(x + 1, y - 9, 2, 2, k); R(x + 4, y - 10, 2, 2, k); }
  }
  function box(R, x, y, w, h, M, k) {                       /* one lit block of a material */
    R(x, y, w, h, M[k]); R(x, y, 1, h, M[k + 1]); R(x + w - 1, y, 1, h, M[k - 1]); R(x, y + h - 1, w, 1, M[k - 1]); R(x, y, w, 1, M[k + 1]);
  }
  function bottle(R, x, y, c, h) { R(x, y - 5, 2, 5, c); R(x, y - 7, 1, 2, h); R(x, y - 5, 1, 4, h); }
  function bike(R, x, y, C) {                               /* 28 wide, leaning on a wall; y = where the tyres stand */
    [x + 6, x + 22].forEach(function (cx) {
      rowsOf(R, [[3, 5], [1, 2], [0, 2], [0, 1], [0, 1], [0, 1], [0, 2], [1, 2], [3, 5]], cx - 5, y - 9, IRN[0]); rowsOf(R, [[0, 0], [8, 2], [9, 2], [10, 1], [10, 1], [10, 1], [9, 2], [8, 2]], cx - 5, y - 9, IRN[0]);
      R(cx - 2, y - 9, 5, 1, IRN[4]); R(cx, y - 5, 1, 1, IRN[4]); R(cx - 3, y - 5, 7, 1, IRN[2]); R(cx, y - 8, 1, 7, IRN[2]);
    });
    for (var i = 0; i < 7; i++) { R(x + 6 + i, y - 5 - i, 2, 1, C[3]); R(x + 12 + i, y - 5 - i, 2, 1, C[3]); }
    R(x + 6, y - 5, 7, 1, C[2]); R(x + 11, y - 12, 9, 1, C[4]); R(x + 11, y - 13, 1, 8, C[3]); R(x + 19, y - 15, 1, 5, C[3]); R(x + 20, y - 10, 1, 3, C[3]); R(x + 21, y - 7, 1, 2, C[3]);
    R(x + 8, y - 15, 6, 2, IRN[1]); R(x + 8, y - 15, 6, 1, IRN[3]); R(x + 17, y - 16, 5, 1, IRN[4]); R(x + 21, y - 15, 1, 2, IRN[1]);
  }
  function tag(R, rows, x, y, c, s) {
    for (var r = 0; r < rows.length; r++) for (var k = 0; k < rows[r].length; k++) if (rows[r].charAt(k) === '1' && hash(k, r, s) > 0.14) R(x + k, y + r, 1, 1, c);
  }
  var DUCKROAD = ['..........1111....', '.........111111...', '.........11.11111.', '.........111111...', '..........1111....', '1.........1111....', '111....1111111....', '.1111111111111....', '.1111111111111....', '..11111111111.....', '....1111111.......', '......1..1........', '.....11.11........'];
  var FISHBONE = ['1....1.1.1.11.', '.1...1.1.11111', '..1111111111.1', '.1...1.1.11111', '1....1.1.1.11.'];
  function wear(R, c) {
    var i, k, x, y;
    escape(R, 35 * T + 16, 15 * T + 2);
    /* the alley: oil under the garage door, a flattened box, chalk on the stones */
    rowsOf(R, PUDDLE[1], 25 * T + 2, 18 * T + 8, '#1B1C28'); R(25 * T + 5, 18 * T + 10, 8, 1, '#4B3560'); R(25 * T + 8, 18 * T + 11, 8, 1, '#2F5C62'); R(25 * T + 7, 18 * T + 9, 4, 1, '#36507C');
    box(R, 33 * T + 2, 20 * T + 6, 16, 10, CRM, 1); R(33 * T + 10, 20 * T + 6, 1, 10, CRM[0]); R(33 * T + 18, 20 * T + 8, 4, 7, '#5E524E');
    tag(R, FISHBONE, 22 * T, 21 * T + 3, '#B9B2C6', 2); tag(R, FISHBONE, 32 * T + 4, 5 * T + 4, '#8D84A0', 5);
    bottle(R, 22 * T + 2, 18 * T + 5, GRN[2], GRN[4]); bottle(R, 22 * T + 5, 18 * T + 6, GRN[2], GRN[4]); box(R, 21 * T + 6, 18 * T - 1, 9, 7, BLU, 2); R(21 * T + 7, 18 * T + 1, 7, 3, BLU[0]);
    bike(R, 27 * T + 6, 18 * T + 6, RED); pot(R, 34 * T, 18 * T + 5, 0);
    /* dealers' hall */
    pot(R, 34 * T + 2, 2 * T + 5, PNK[2] && RED[3]); box(R, 24 * T, 2 * T - 2, 12, 8, TMB, 2); R(24 * T + 2, 2 * T, 8, 1, TMB[1]);
    /* the street */
    bike(R, 6 * T + 10, 15 * T + 5, BLU); pot(R, 3 * T + 2, 15 * T + 6, RED[4]); bottle(R, 18 * T + 6, 15 * T + 5, GRN[2], GRN[4]);
    R(1 * T + 3, 15 * T + 1, 6, 2, CREAM); R(1 * T + 4, 15 * T + 1, 4, 1, '#6B5648');           /* a saucer, for the usual reasons */
    /* the square: a mat, a pot, crates of returned tapes */
    R(45 * T, 15 * T + 1, 16, 8, PAN[1]); R(45 * T, 15 * T + 1, 16, 1, PAN[4]); R(45 * T + 2, 15 * T + 3, 12, 4, PAN[3]); R(45 * T + 4, 15 * T + 4, 8, 2, YLW[2]);
    pot(R, 46 * T + 9, 15 * T + 5, '#C48AB0'); pot(R, 47 * T + 2, 15 * T + 6, 0); pot(R, 41 * T + 6, 15 * T + 5, YLW[3]);
    box(R, 56 * T + 8, 15 * T - 3, 11, 8, TMB, 2); bike(R, 50 * T - 4, 15 * T + 5, GRN);
    /* the cafe */
    pot(R, 49 * T + 4, 2 * T + 5, RED[4]); pot(R, 57 * T + 8, 2 * T + 6, 0); box(R, 60 * T, 2 * T - 3, 13, 9, RED, 2); R(60 * T + 2, 2 * T - 1, 9, 2, CREAM);
    /* the lane: ducks have right of way */
    tag(R, DUCKROAD, 21 * T, 33 * T + 14, '#BDB6A8', 16); tag(R, GLrow('XING'), 23 * T, 33 * T + 20, '#BDB6A8', 9);
    for (i = 0; i < 7; i++) { x = 23 * T + 8 - i * 7; y = 37 * T + 6 - i * 3 + (i & 1) * 4; R(x, y, 1, 1, SLB[0]); R(x + 1, y - 1, 1, 3, SLB[0]); R(x + 2, y, 1, 1, SLB[0]); }
    for (i = 0; i < 7; i++) {                               /* hopscotch; one square went out with a mop */
      x = 29 * T + 6 + i * 9; k = i === 2 || i === 5;
      if (i === 4) { R(x + 2, 37 * T + 3, 4, 2, '#7F7579'); continue; }
      (k ? [-5, 4] : [0]).forEach(function (o) { R(x, 36 * T + 13 + o, 9, 1, '#C3BBC0'); R(x, 37 * T + 5 + o, 9, 1, '#C3BBC0'); R(x, 36 * T + 13 + o, 1, 8, '#C3BBC0'); R(x + 8, 36 * T + 13 + o, 1, 8, '#C3BBC0'); });
    }
    [[27 * T + 7, 31 * T + 6, PNK[1]], [24 * T + 5, 36 * T + 4, CYN[1]], [20 * T + 9, 36 * T + 9, YLW[2]]].forEach(function (s: any) { R(s[0], s[1], 3, 5, s[2]); R(s[0], s[1] + 4, 6, 2, s[2]); R(s[0], s[1], 3, 1, CREAM); });
    pot(R, 22 * T + 5, 33 * T - 27, 0); pot(R, 30 * T + 4, 31 * T + 5, RED[4]); bike(R, 33 * T - 2, 31 * T + 5, YLWM);
    /* what the canal kept: a cone, and a trolley */
    R(5 * T + 5, 33 * T + 6, 5, 4, RED[3]); R(5 * T + 6, 33 * T + 3, 3, 4, RED[3]); R(5 * T + 5, 33 * T + 6, 5, 1, CREAM); R(5 * T + 3, 33 * T + 10, 9, 1, WTR[4]);
    R(14 * T + 4, 32 * T + 4, 10, 1, TIN[4]); for (i = 0; i < 10; i += 3) R(14 * T + 4 + i, 32 * T + 4, 1, 7, TIN[3]); R(14 * T + 4, 32 * T + 7, 10, 1, TIN[3]); R(14 * T + 1, 32 * T + 3, 4, 1, RED[3]); R(14 * T + 2, 32 * T + 11, 13, 1, WTR[4]);
    /* the pigeon court */
    [[6, 2, 9], [7, 3, 5], [8, 4, 11], [6, 3, 12], [15, 7, 4]].forEach(function (f) { R(f[0] * T + 6, f[1] * T + f[2], 4, 1, '#B9B6B4'); R(f[0] * T + 7, f[1] * T + f[2] - 1, 2, 1, '#8E8B90'); });
    /* the chalk circle: two rings and what is written between them */
    var cx = 57 * T + 8, cy = 22 * T + 9;
    for (i = 0; i < 88; i++) {
      var a = i / 88 * 6.2832, gap = i > 26 && i < 31;
      if (!gap) R(cx + Math.round(Math.cos(a) * 15), cy + Math.round(Math.sin(a) * 10), 1, 1, '#D5CCDE');
      if (i % 9 !== 4) R(cx + Math.round(Math.cos(a) * 10), cy + Math.round(Math.sin(a) * 7), 1, 1, '#A79DB4');
      if (i % 11 === 0 && !gap) R(cx + Math.round(Math.cos(a) * 12.5) - 1, cy + Math.round(Math.sin(a) * 8.5), 2, 1, '#B48AE0');
    }
    R(cx - 2, cy - 4, 5, 1, '#C3B9CE'); R(cx - 1, cy - 3, 1, 2, '#C3B9CE'); R(cx + 1, cy - 3, 1, 2, '#C3B9CE'); R(cx - 3, cy - 1, 7, 1, '#C3B9CE'); R(cx - 4, cy, 1, 3, '#C3B9CE'); R(cx + 4, cy, 1, 3, '#C3B9CE'); R(cx - 3, cy + 3, 7, 1, '#C3B9CE');
    /* wet ground round the sprinklers */
    [[69, 4], [76, 9]].forEach(function (s) { rowsOf(R, [[4, 9], [1, 15], [0, 18], [1, 17], [5, 8]], s[0] * T - 1, s[1] * T + 9, GRS[1]); });
    /* platform 2, which nobody has reached */
    for (x = 41 * T; x < 63 * T; x += 16) {
      R(x, 38 * T, 16, 32, STN[1]); R(x, 38 * T, 16, 5, STN[2]); R(x, 38 * T, 16, 1, STN[4]); R(x, 38 * T + 5, 16, 3, YLW[1]); R(x, 38 * T + 5, 16, 1, YLW[2]); R(x + 15, 38 * T, 1, 32, STN[0]); R(x, 38 * T + 24, 16, 1, STN[0]);
    }
    word(R, '2 METAPHORS', 49 * T + 2, 38 * T + 14, '#B4AE9E', STN[0]);
    R(43 * T + 8, 38 * T + 15, 34, 3, TMB[2]); R(43 * T + 8, 38 * T + 15, 34, 1, TMB[4]); R(43 * T + 8, 38 * T + 11, 34, 2, TMB[2]); R(43 * T + 8, 38 * T + 11, 34, 1, TMB[3]); [0, 28].forEach(function (o) { R(43 * T + 11 + o, 38 * T + 11, 2, 11, IRN[1]); });
  }
  var YLWM = ['#33230F', '#4E3A1E', '#7C5E2A', '#AC8838', '#CCAC54'];
  function GLrow(w) {
    var out = ['', '', '', '', ''];
    for (var i = 0; i < w.length; i++) for (var r = 0; r < 5; r++) out[r] += GL[w.charAt(i)][r] + '.';
    return out;
  }

  function paintCity(R, g, room, c) {
    c.puddles = []; c.vents = []; c.smoke = []; c.dryers = []; c.tv = []; c.clock = null;
    R(0, 0, room.w * T, room.h * T, TAR[0]);
    LOTS.slice().sort(function (a, b) { return a[2] - b[2]; }).forEach(function (L) { house(R, L, c); });
    roofLife(R, c);
    ground(R, room, c);
    /* the contact line under every facade, and down the foot of every side wall */
    for (var y = 0; y < room.h; y++) for (var x = 0; x < room.w; x++) {
      var ch = at(room, x, y);
      if (ch === '#' || ch === 'w' || ch === 'r') continue;
      if (at(room, x, y - 1) === '#') R(x * T, y * T, T, 2, '#1C1A24');
      if (at(room, x - 1, y) === '#') R(x * T, y * T, 2, T, '#1C1A24');
    }
    wear(R, c);
  }

  /* ── what moves in the baked town: whole px, held poses ─────────── */
  var PUFF: any[] = [[2, 2, 0.34, 0], [3, 2, 0.32, 0], [4, 3, 0.27, 1], [5, 3, 0.22, 1], [5, 3, 0.16, 2], [6, 3, 0.10, 2], [6, 2, 0.06, 3], [4, 2, 0.03, 3]];
  function puffs(g, o, S, x, y, tick, lean, col) {
    for (var p = 0; p < 3; p++) {
      var f = (tick + p * 3) % 9; if (f > 7) continue;
      var u = PUFF[f];
      g.globalAlpha = u[2]; W(g, o, S, x - (u[0] >> 1) + u[3] * lean, y - f * 3, u[0], u[1], col); W(g, o, S, x - (u[0] >> 1) + 1 + u[3] * lean, y - f * 3 - 1, u[0] - 2, 1, col);
    }
    g.globalAlpha = 1;
  }
  var DRUM = ['#E8A850', '#D85868', '#80D8E4', '#E8E0D0'], TVC = ['#1E86A8', '#2ED0E6', '#5A78D8'];
  function animCity(g, o, S, d, c) {
    var st0 = still(), now = st0 ? 0 : d.now, i, k, x, y, t = (now / 360) | 0, slow = (now / 190) | 0;
    for (i = 0; i < c.anim.length; i += 2) {                /* the canal breathes in short dashes */
      x = c.anim[i]; y = c.anim[i + 1]; k = (t + x * 7 + y * 5) % 24;
      if (k < 9) W(g, o, S, x * T + k + 1, y * T + 8 + ((x + y) & 1) * 4, 4 + (k & 1), 1, WTR[k > 2 && k < 7 ? 4 : 3]);
    }
    if (st0) return;
    for (i = 0; i < c.puddles.length; i += 2) {             /* a drop lands, two rings leave */
      k = (slow + i * 5) % 17; x = c.puddles[i] - 6 + (((slow + i * 5) / 17 | 0) * 7 + i * 3) % 13; y = c.puddles[i + 1] - 1 + (i & 2);
      if (k < 3) { W(g, o, S, x - k - 1, y, 1, 1, '#8FA3C8'); W(g, o, S, x + k + 1, y, 1, 1, '#8FA3C8'); if (k) { W(g, o, S, x - k, y - 1, k * 2 + 1, 1, '#6C80A8'); W(g, o, S, x - k, y + 1, k * 2 + 1, 1, '#5C6E94'); } }
    }
    for (i = 0; i < c.vents.length; i += 2) puffs(g, o, S, c.vents[i], c.vents[i + 1], slow + i, 1, '#B4B8CC');
    for (i = 0; i < c.smoke.length; i += 2) puffs(g, o, S, c.smoke[i], c.smoke[i + 1], (now / 260 | 0) + i * 2, 2, '#8A8CA4');
    for (i = 0; i < c.tv.length; i += 2) W(g, o, S, c.tv[i], c.tv[i + 1], 4, 3, TVC[((now / 900 | 0) + i) % 3]);
    for (i = 0; i < c.dryers.length; i += 2) { k = ((now / 420 | 0) + i) & 3; W(g, o, S, c.dryers[i] + (k === 1 || k === 2 ? 1 : 0), c.dryers[i + 1] + (k > 1 ? 1 : 0), 2, 2, DRUM[(i >> 1) & 3]); }
    if (c.clock) { k = (now / 2000 | 0) & 3; W(g, o, S, c.clock.x + (k === 1 ? 2 : k === 3 ? -2 : 0), c.clock.y + (k === 2 ? 2 : k === 0 ? -2 : 0), 1, 1, RED[3]); }
    k = (now / 420 | 0) % 26;                               /* one long glint runs down the rails; the signal cannot decide */
    W(g, o, S, (41 + k) * T < 62 * T ? (41 + k) * T : 41 * T, 35 * T + 3, 12, 1, '#D4DAE6');
    k = (now / 3200 | 0) & 1; W(g, o, S, 62 * T + 8, 36 * T + (k ? 4 : 9), 4, 3, k ? '#FF4A54' : '#3CF08A');
    k = (now / 420 | 0) % 40; for (i = 0; i < 4; i++) { x = T + ((k * 8 + i * 71) % (17 * T)); if (x < 7 * T + 8 || x > 11 * T) { W(g, o, S, x, 31 * T + 12 + i * 11, 3, 1, i & 1 ? '#8A5230' : '#A8742E'); W(g, o, S, x + 1, 31 * T + 13 + i * 11, 2, 1, '#6E3A2C'); } }
    k = (now / 300 | 0) % 60; if (k < 24) W(g, o, S, 6 * T + 9 + (((k >> 2) & 1) ? 3 : 0), 2 * T + 2 + k, 3, 1, '#D0CCC8');
  }

  KK.kind('cityfloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var c = A.roomPaint(room, paintCity), o = A.drawPaint(g, e, d, c);
      animCity(g, o, d.S, d, c);
    },
    drawPixi: function (root, e, d) {
      KK.all.cityfloor.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    }
  });

  /* ── street furniture ───────────────────────────────────────────── */
  function foot(R, x, w) { R.g.globalAlpha = 0.5; R(x, -1, w, 2, '#0C0A14'); R(x + 2, 1, w - 3, 1, '#0C0A14'); R.g.globalAlpha = 1; }
  function legs(R, x, y, h, w) { R(x, y, 2, h, IRN[2]); R(x, y, 1, h, IRN[4]); R(x + w - 2, y, 2, h, IRN[1]); R(x + w - 2, y, 1, h, IRN[3]); }
  /* foliage in leaves of 3 x 2 px; cl = [x, y, rx, ry] back to front, each bough lit on its own top left */
  function leaves(R, cl, M, seed) {
    for (var i = 0; i < cl.length; i++) {
      var q0 = cl[i], x0 = q0[0], y0 = q0[1], rx = q0[2], ry = q0[3];
      for (var y = -ry; y <= ry; y += 2) for (var x = -rx - ((y >> 1) & 1); x <= rx; x += 3) {
        var u = x / rx, v = y / ry, h = hash(x + 60 + i * 9, y + 60, seed), r = u * u + v * v;
        if (r > 0.82 + h * 0.4) continue;
        var t = 2.1 - u * 0.9 - v * 1.5 + (h - 0.5) * 1.3;
        R(x0 + x, y0 + y, 3, 2, M[Math.max(0, Math.min(4, Math.round(t)))]);
        if (t > 1.6 && h > 0.55) R(x0 + x + 1, y0 + y + 1, 2, 1, M[1]);
      }
    }
  }
  function bole(R, x, h, w) {
    R(x, -h, w, h, TMB[2]); R(x, -h, 1, h, TMB[4]); R(x + 1, -h, 1, h, TMB[3]); R(x + w - 1, -h, 1, h, TMB[0]);
    for (var i = 2; i < h - 2; i += 5) R(x + 2, -i - 2, 1, 3, TMB[1]);
    R(x - 2, -2, w + 4, 2, TMB[1]); R(x - 2, -2, 3, 1, TMB[3]);
  }
  function lampKind(x, y) {
    if ((x < 20 && y >= 13 && y < 27) || (x >= 20 && x < 40 && y >= 27)) return 'cobra';
    if ((x >= 40 && x < 64 && y >= 13 && y < 27) || (x < 20 && y >= 27) || (x >= 64 && y < 13)) return 'lantern';
    if (x >= 40 && y >= 27) return 'twin';
    return 'bracket';
  }
  function lantern(R, x, y, a, b) {                         /* a glazed iron lantern, 10 x 14, y is its foot */
    R(x - 2, y - 2, 4, 2, IRN[2]); R(x - 3, y - 10, 6, 8, a); R(x - 2, y - 9, 3, 5, b); R(x - 4, y - 10, 1, 8, IRN[2]); R(x + 3, y - 10, 1, 8, IRN[1]); R(x, y - 10, 1, 8, IRN[2]);
    R(x - 5, y - 12, 10, 2, IRN[2]); R(x - 5, y - 12, 10, 1, IRN[4]); R(x - 3, y - 14, 6, 2, IRN[2]); R(x - 3, y - 14, 4, 1, IRN[4]); R(x - 1, y - 16, 2, 2, IRN[3]);
  }
  function post(R, h) {                                     /* fluted cast iron on a stepped foot; dark, because its own light stands on it */
    R(-4, -3, 8, 3, IRN[0]); R(-4, -3, 8, 1, IRN[3]); R(-3, -8, 6, 5, IRN[1]); R(-3, -8, 6, 1, IRN[3]); R(-3, -7, 1, 4, IRN[2]); R(2, -7, 1, 4, IRN[0]);
    R(-1, -h, 3, h - 8, IRN[1]); R(-1, -h, 1, h - 8, IRN[3]); R(1, -h, 1, h - 8, IRN[0]); R(-2, -15, 5, 2, IRN[1]); R(-2, -15, 5, 1, IRN[3]); R(-2, -h + 5, 5, 1, IRN[3]);
  }
  function chair(R, x, y, flip) {
    var b = flip ? x + 7 : x;
    R(b, y - 13, 2, 8, IRN[3]); R(b, y - 13, 1, 8, IRN[4]); R(x, y - 6, 9, 2, PAN[3]); R(x, y - 6, 9, 1, PAN[4]); R(x, y - 4, 1, 4, IRN[3]); R(x + 8, y - 4, 1, 4, IRN[2]); R(x + 4, y - 4, 1, 3, IRN[1]);
  }
  var SHADE: any[] = [[RED, CREAM], [GRN, '#8FAE92'], [BLU, CREAM]];
  /* bulb strings: colours of the pennants, and the bulb that has given up */
  var STRING: any = { '27,9': [RED, GRN, BLU, 1], '33,9': [BLU, RED, YLW, 3], '49,5': [GRN, PNK, RED, 2], '54,5': [YLW, RED, GRN, 0], '8,7': [PNK, BLU, YLW, 4], '70,16': [RED, YLW, BLU, 2] };
  var SAG = [0, 1, 3, 4, 5, 6, 7, 7, 8, 7, 7, 6, 5, 4, 3, 1, 0];
  function sagAt(x) { return -34 + SAG[Math.max(0, Math.min(16, Math.round((x + 24) / 3)))]; }

  var PROP: any = {
    none: null,
    chalk: null,
    lamp: function (e) {
      var kind = e ? lampKind(e.x, e.y) : 'lantern', flip = !!(e && (e.x === 14 || e.x === 16)), flyer = !!(e && e.x === 27 && e.y === 31);
      return sprite('city:lamp:' + kind + flip + flyer, 32, 62, 16, 59, function (R) {
        foot(R, -5, 11);
        if (kind === 'cobra') {                             /* a tram-street lamp: the lantern hangs from a scrolled arm */
          post(R, 48); var s = flip ? -1 : 1, r = function (x, y, w, h, c) { R(s > 0 ? x : 1 - x - w, y, w, h, c); };
          r(0, -50, 11, 2, IRN[2]); r(0, -50, 11, 1, IRN[4]); r(2, -46, 5, 1, IRN[3]); r(7, -48, 1, 2, IRN[3]); r(-3, -51, 3, 2, IRN[3]);
          r(9, -48, 2, 2, IRN[3]); r(6, -46, 8, 2, IRN[2]); r(6, -46, 8, 1, IRN[4]); r(7, -44, 6, 6, WAY[3]); r(8, -43, 4, 3, WAY[4]); r(6, -44, 1, 5, IRN[3]); r(13, -44, 1, 5, IRN[1]); r(8, -38, 4, 1, WAY[2]);
          if (flyer) { R(-4, -27, 9, 10, PAPER); R(-4, -27, 9, 1, '#D8CFBA'); R(-2, -24, 4, 4, IRN[0]); R(-2, -25, 1, 1, IRN[0]); R(1, -25, 1, 1, IRN[0]); R(-2, -19, 5, 1, '#6A6070'); }
        } else if (kind === 'twin') {                       /* the station's: two cold globes on one yoke */
          post(R, 46); R(-10, -46, 21, 2, IRN[2]); R(-10, -46, 21, 1, IRN[4]); R(-1, -52, 3, 6, IRN[3]); R(-1, -52, 1, 6, IRN[4]);
          [-10, 9].forEach(function (x) { R(x - 2, -44, 6, 2, IRN[3]); R(x - 3, -42, 8, 5, '#86D8FF'); R(x - 2, -37, 6, 1, '#4AA8E0'); R(x - 2, -42, 3, 3, '#C4F0FF'); });
        } else if (kind === 'bracket') {                    /* a tarred pole, a tin shade, a bare bulb */
          R(-2, -44, 4, 44, TMB[1]); R(-2, -44, 1, 44, TMB[2]); R(1, -44, 1, 44, TMB[0]); R(-3, -2, 6, 2, TMB[0]); R(-2, -20, 4, 1, IRN[1]); R(-2, -30, 4, 1, IRN[1]);
          R(-6, -43, 13, 2, TMB[1]); R(-6, -43, 13, 1, TMB[3]); R(-5, -45, 2, 2, '#8FA39A'); R(4, -45, 2, 2, '#8FA39A');
          R(2, -39, 7, 1, IRN[4]); R(7, -38, 2, 2, IRN[3]); R(3, -36, 10, 2, GRN[2]); R(4, -37, 8, 1, GRN[4]); R(5, -34, 6, 2, WAY[3]); R(6, -32, 4, 2, WAY[4]);
        } else { post(R, 38); R(-5, -36, 11, 1, IRN[4]); R(-5, -37, 1, 2, IRN[4]); R(5, -37, 1, 2, IRN[4]); lantern(R, 0, -38, WAY[3], WAY[4]); R(-3, -40, 1, 2, IRN[3]); R(2, -40, 1, 2, IRN[3]); }
      });
    },
    bench: function (e) {
      var k = e ? ((e.x * 7 + e.y * 3) % 5) : 0;
      return sprite('city:bench:' + k, 32, 24, 16, 20, function (R) {
        foot(R, -14, 28);
        [-13, 10].forEach(function (x) { R(x, -17, 3, 17, IRN[2]); R(x, -17, 1, 17, IRN[4]); R(x - 1, -1, 5, 1, IRN[1]); R(x, -9, 3, 1, IRN[4]); });
        [-17, -13].forEach(function (y, i) { box(R, -14, y, 28, 3, TMB, i ? 2 : 3); R(-14, y, 28, 1, TMB[4]); });
        [-8, -5].forEach(function (y, i) { if (k === 3 && i) { box(R, -14, y, 11, 2, TMB, 2); box(R, 4, y, 10, 2, TMB, 2); } else { box(R, -14, y, 28, 3, TMB, 3); R(-14, y, 28, 1, TMB[4]); } });
        if (k === 1) { R(1, -11, 11, 4, BLU[2]); R(1, -11, 11, 1, BLU[4]); R(4, -11, 1, 4, BLU[3]); R(8, -11, 1, 4, BLU[3]); }                /* somebody's scarf */
        if (k === 4) { R(-3, -17, 1, 2, RED[4]); R(-1, -17, 1, 2, RED[4]); R(-3, -16, 3, 1, RED[4]); R(-2, -15, 1, 1, RED[4]); }
        if (k === 2) { R(-10, -10, 7, 4, PAPER); R(-10, -10, 7, 1, '#D8CFBA'); R(-9, -8, 3, 1, '#5A5568'); }
      });
    },
    busstop: function () {
      return sprite('city:busstop', 24, 54, 12, 50, function (R) {
        foot(R, -4, 9); R(-3, -3, 6, 3, IRN[1]); R(-3, -3, 6, 1, IRN[4]); R(-1, -38, 2, 35, IRN[3]); R(-1, -38, 1, 35, IRN[4]);
        rowsOf(R, [[3, 7], [1, 11], [1, 11], [0, 13], [0, 13], [0, 13], [0, 13], [0, 13], [1, 11], [1, 11], [3, 7]], -6, -48, RED[2]); rowsOf(R, [[3, 7], [1, 3], [1, 1], [0, 1], [0, 1], [0, 1]], -6, -48, RED[4]);
        R(-7, -45, 15, 5, CREAM); R(-5, -44, 11, 3, BLU[1]); R(-4, -43, 2, 1, CREAM); R(-1, -43, 3, 1, CREAM); R(3, -43, 2, 1, CREAM);
        R(1, -29, 9, 12, IRN[1]); R(1, -29, 9, 1, IRN[4]); R(2, -27, 7, 9, PAPER); R(3, -25, 5, 3, RED[3]); R(3, -22, 1, 1, IRN[1]); R(7, -22, 1, 1, IRN[1]); R(3, -20, 4, 1, '#6A6070');       /* the bus, coloured in */
        R(-8, -34, 6, 10, IRN[1]); R(-8, -34, 6, 1, IRN[4]); R(-7, -33, 4, 3, RED[0]); R(-7, -29, 4, 3, GRN[0]);
      });
    },
    shelter: function () {
      return sprite('city:shelter', 56, 50, 28, 45, function (R) {
        var i; foot(R, -24, 48);
        R(-23, -34, 46, 30, '#2A3A54'); R(-23, -34, 46, 1, IRN[4]);
        for (i = 0; i < 12; i++) { R(-20 + i, -10 - i * 2, 4, 2, '#3A4E6E'); R(-4 + i, -10 - i * 2, 2, 2, '#3A4E6E'); }
        for (i = -23; i < 23; i += 11) { R(i, -34, 1, 32, IRN[3]); }
        R(-23, -5, 46, 2, IRN[2]); R(-23, -5, 46, 1, IRN[4]);
        /* the lit poster: a moon, a tram, no date */
        R(9, -33, 13, 27, IRN[1]); R(10, -32, 11, 25, CYN[1]); R(10, -32, 11, 12, CYN[2]); R(14, -30, 5, 5, CYN[3]); R(16, -30, 3, 3, CYN[2]); R(11, -16, 9, 5, BLU[1]); R(12, -15, 2, 2, CYN[3]); R(16, -15, 2, 2, CYN[3]); R(10, -11, 11, 1, CYN[3]);
        box(R, -21, -12, 26, 3, TMB, 3); R(-18, -9, 2, 8, IRN[2]); R(0, -9, 2, 8, IRN[2]);
        R(-25, -38, 2, 38, IRN[3]); R(-25, -38, 1, 38, IRN[4]); R(23, -38, 2, 38, IRN[2]); R(23, -38, 1, 38, IRN[4]);
        R(-28, -43, 56, 6, TIN[2]); R(-28, -43, 56, 1, TIN[4]); R(-28, -38, 56, 2, TIN[0]); for (i = -24; i < 28; i += 8) { R(i, -42, 1, 4, TIN[1]); R(i + 1, -42, 1, 4, TIN[3]); }
      });
    },
    cat: null,
    planter: function (e) {
      var k = e ? ((e.x * 7 + e.y * 3) % 3) : 0;
      return sprite('city:planter:' + k, 28, 32, 14, 28, function (R) {
        foot(R, -10, 20);
        if (k === 0) { leaves(R, [[0, -16, 9, 6], [-3, -19, 6, 4], [5, -14, 5, 4]], GRS, 3); box(R, -9, -10, 18, 10, STN, 2); box(R, -10, -11, 20, 3, STN, 3); R(-5, -6, 10, 1, STN[1]); }
        else if (k === 1) {
          leaves(R, [[0, -15, 8, 5], [-4, -17, 5, 4], [4, -18, 4, 3]], GRS, 8); R(-8, -10, 16, 10, PAN[2]); R(-8, -10, 3, 10, PAN[3]); R(5, -10, 3, 10, PAN[1]); R(-9, -11, 18, 3, PAN[3]); R(-9, -11, 18, 1, PAN[4]); R(-7, -1, 14, 1, PAN[0]);
          R(-5, -18, 2, 2, '#D89AB8'); R(1, -20, 2, 2, '#B79AE0'); R(4, -15, 2, 2, '#D89AB8'); R(-8, -8, 2, 6, GRS[2]); R(-8, -8, 1, 4, GRS[3]);
        } else {
          box(R, -12, -9, 24, 9, STN, 2); box(R, -13, -10, 26, 3, STN, 3); R(-4, -6, 1, 5, STN[1]); R(4, -6, 1, 5, STN[1]);
          [[-9, -20], [-2, -24], [6, -19]].forEach(function (f, i) { for (var j = 0; j < 4; j++) { R(f[0] - j, f[1] + j * 3, 2, 3, GRS[3 - (j >> 1)]); R(f[0] + 2 + j, f[1] + j * 3 + 1, 2, 3, GRS[2]); } R(f[0], f[1], 2, 11, GRS[4 - (i & 1)]); });
        }
      });
    },
    bin: function () {
      return sprite('city:bin', 16, 24, 8, 20, function (R) {
        foot(R, -6, 13); box(R, -5, -13, 11, 13, TIN, 2); for (var i = -3; i < 5; i += 3) { R(i, -12, 1, 11, TIN[1]); R(i + 1, -12, 1, 11, TIN[3]); }
        rowsOf(R, [[3, 7], [1, 11], [0, 13], [0, 13]], -6, -17, TIN[3]); R(-3, -17, 6, 1, TIN[4]); R(-6, -14, 13, 1, TIN[0]); R(-1, -19, 3, 2, TIN[4]);
      });
    },
    hydrant: function () {
      return sprite('city:hydrant', 16, 22, 8, 18, function (R) {
        foot(R, -5, 11); R(-5, -2, 10, 2, RED[1]); R(-5, -2, 10, 1, RED[3]); box(R, -3, -11, 7, 9, RED, 3); R(-1, -10, 2, 8, RED[4]);
        R(-4, -13, 9, 2, RED[3]); R(-4, -13, 9, 1, RED[4]); R(-2, -15, 5, 2, RED[3]); R(0, -17, 1, 2, RED[4]); R(-6, -9, 3, 4, RED[2]); R(-6, -9, 3, 1, RED[4]); R(4, -9, 3, 4, RED[1]); R(-6, -8, 1, 2, STN[4]); R(-3, -4, 7, 1, RED[1]);
      });
    },
    dumpster: function () {
      return sprite('city:dumpster', 44, 34, 22, 29, function (R) {
        var i; foot(R, -18, 37); R(-14, -2, 4, 3, IRN[0]); R(11, -2, 4, 3, IRN[0]);
        box(R, -17, -17, 35, 15, GRN, 2); for (i = -13; i < 16; i += 7) { R(i, -14, 1, 11, GRN[1]); R(i + 1, -14, 1, 11, GRN[3]); }
        R(-20, -13, 3, 3, GRN[1]); R(18, -13, 3, 3, GRN[1]); R(-8, -11, 13, 5, PAPER); R(-7, -10, 5, 1, RED[2]); R(-7, -8, 9, 1, '#6A6070');
        R(4, -26, 9, 7, IRN[1]); R(5, -27, 6, 1, IRN[3]); R(6, -25, 2, 2, IRN[3]);                                                  /* the lid does not shut: a bag looks out */
        R(-18, -23, 21, 5, GRN[2]); R(-18, -23, 21, 1, GRN[4]); R(-18, -19, 21, 1, GRN[0]); R(2, -21, 17, 3, GRN[1]); R(2, -21, 17, 1, GRN[3]); R(-16, -5, 7, 1, '#6A4434'); R(9, -4, 6, 1, '#6A4434');
      });
    },
    crates: function (e) {
      var k = e ? ((e.x * 7 + e.y * 3) % 3) : 0;
      return sprite('city:crates:' + k, 34, 38, 17, 34, function (R) {
        foot(R, -15, 30);
        function wood(x, y, s) { box(R, x, y, s, s, TMB, 2); for (var i = 4; i < s; i += 4) R(x + 1, y + i, s - 2, 1, TMB[1]); R(x, y, 2, s, TMB[3]); R(x + s - 3, y, 2, s, TMB[3]); R(x, y, s, 1, TMB[4]); for (i = 2; i < s - 3; i++) R(x + i, y + s - 1 - i, 2, 1, TMB[4]); }
        if (k === 0) { wood(-14, -14, 14); wood(1, -13, 13); wood(-8, -27, 13); }
        else if (k === 1) {
          box(R, -14, -14, 16, 14, CRM, 1); R(-8, -14, 4, 14, CRM[2]); R(-14, -14, 16, 1, CRM[3]); box(R, 2, -10, 12, 10, CRM, 1); R(6, -10, 3, 4, CRM[3]);
          box(R, -9, -25, 14, 11, CRM, 2); R(-4, -25, 4, 11, CRM[3]); R(-8, -27, 6, 2, CRM[2]); R(-1, -27, 6, 2, CRM[1]); R(13, -19, 2, 19, RED[2]); R(13, -19, 1, 19, RED[4]); R(11, -20, 4, 2, RED[3]);
        } else for (var m = 0; m < 3; m++) { var C = [BLU, RED, GRN][m], my = -10 - m * 10, mx = [-10, -8, -11][m]; box(R, mx, my, 19, 10, C, 3); for (var i = 2; i < 16; i += 5) { R(mx + i, my + 4, 4, 4, C[0]); } R(mx + 6, my + 1, 7, 2, C[1]); }
      });
    },
    pallets: function () {
      return sprite('city:pallets', 32, 20, 16, 16, function (R) {
        foot(R, -14, 28); for (var l = 0; l < 3; l++) { var y = -4 - l * 4; R(-13 + l, y, 26, 2, TMB[3]); R(-13 + l, y, 26, 1, TMB[4]); [-12, -2, 9].forEach(function (x) { R(x + l, y + 2, 4, 2, TMB[1]); }); R(-8 + l, y + 2, 6, 2, '#120F16'); R(2 + l, y + 2, 7, 2, '#120F16'); }
        for (l = -8; l < 12; l += 5) R(l, -13, 1, 1, TMB[1]);
      });
    },
    bags: function () {
      return sprite('city:bags', 28, 22, 14, 18, function (R) {
        var B = ['#14141E', '#252634', '#333546', '#474A60', '#6C7088'], one = [[4, 5], [2, 9], [1, 11], [0, 13], [0, 13], [0, 13], [0, 13], [1, 12], [1, 11]];
        foot(R, -12, 24);
        [[0, -15], [-12, -9], [0, -8]].forEach(function (p, i) { rowsOf(R, one, p[0], p[1], B[i === 1 ? 2 : 1]); R(p[0] + 5, p[1] - 2, 3, 2, B[3]); R(p[0] + 2, p[1] + 1, 5, 1, B[4]); R(p[0] + 1, p[1] + 2, 1, 4, B[3]); R(p[0] + 4, p[1] + 3, 1, 4, B[3]); R(p[0] + 8, p[1] + 2, 1, 5, B[0]); R(p[0] + 2, p[1] + 8, 10, 1, B[0]); });
      });
    },
    barrel: function (e) {
      var k = e ? ((e.x + e.y) % 3) : 0;
      return sprite('city:barrel:' + k, 18, 26, 9, 22, function (R) {
        var C = [RED, YLWM, BLU][k]; foot(R, -7, 14); R(-6, -17, 13, 17, C[2]); R(-6, -17, 3, 17, C[3]); R(-5, -16, 1, 15, C[4]); R(4, -17, 3, 17, C[1]);
        [-12, -6, -1].forEach(function (y) { R(-7, y, 15, 1, C[3]); R(-6, y + 1, 13, 1, C[0]); }); rowsOf(R, [[2, 9], [0, 13], [0, 13], [2, 9]], -6, -20, C[3]); rowsOf(R, [[1, 7], [1, 7]], -4, -19, C[0]); R(-4, -20, 6, 1, C[4]);
        if (k === 1) { R(-3, -11, 7, 4, IRN[0]); R(-2, -10, 2, 2, YLW[3]); R(1, -10, 2, 2, YLW[3]); }
      });
    },
    bulb: function (e) {
      var key = e ? e.x + ',' + e.y : '27,9', cfg = STRING[key] || STRING['27,9'];
      return sprite('city:bulb:' + key, 60, 48, 30, 44, function (R) {
        [-26, 24].forEach(function (x) { foot2(R, x - 2, 6); R(x - 1, -2, 4, 2, IRN[2]); R(x, -36, 2, 34, IRN[2]); R(x, -36, 1, 34, IRN[4]); R(x - 1, -37, 4, 2, IRN[3]); });
        for (var x = -24; x < 24; x++) R(x, sagAt(x), 1, 1, IRN[4]);
        for (var p = 0; p < 4; p++) { var px = -15 + p * 9, C = cfg[p % 3], py = sagAt(px); R(px - 2, py + 1, 5, 2, C[2]); R(px - 1, py + 3, 3, 1, C[2]); R(px, py + 4, 1, 1, C[1]); R(px - 2, py + 1, 5, 1, C[3]); }
        for (var b = 0; b < 5; b++) { var bx = -20 + b * 9, by = sagAt(bx), on = b !== cfg[3]; R(bx, by + 1, 2, 1, IRN[2]); R(bx - 1, by + 2, 3, 3, on ? WAY[3] : IRN[3]); R(bx - 1, by + 2, 2, 1, on ? WAY[4] : IRN[4]); }
      });
    },
    neonglow: function (e, off?) {
      return sprite('city:neonglow' + (off ? 0 : 1), 42, 26, 21, 38, function (R) {
        var C = off ? ['#1A2A38', '#2A4252', '#33505F'] : [CYN[0], CYN[1], CYN[2]];
        [0, 1].forEach(function (o) { [[-14, -34, 'N'], [-4, -34, 'E'], [5, -34, 'U']].forEach(function (l: any) { var g0 = GL[l[2]]; for (var r = 0; r < 5; r++) for (var k = 0; k < 5; k++) if (g0[r].charAt(k) === '1') R(l[0] + k + (o ? 0 : 1), l[1] + r + (o ? 0 : 1), 1, 1, o ? C[2] : C[0]); }); });
        for (var x = -16; x < 13; x++) R(x, -31 - Math.round(x * 0.16), 2, 1, off ? '#4E2A48' : PNK[2]);                             /* crossed out */
        /* and written again, worse */
        var n = C[1], b = C[2];
        R(-16, -24, 1, 8, b); R(-15, -23, 2, 2, b); R(-13, -21, 2, 2, b); R(-11, -25, 1, 8, b); R(-6, -24, 1, 8, b); R(-5, -24, 6, 1, b); R(-5, -20, 4, 1, n); R(-5, -17, 7, 1, b); R(5, -25, 1, 7, b); R(6, -18, 5, 1, b); R(11, -23, 1, 6, b); R(11, -15, 1, 2, n);
      });
    },
    neonpink: function (e, mode?) {
      return sprite('city:neonpink' + (mode || 0), 40, 18, 20, 35, function (R) {
        R(-17, -33, 34, 12, IRN[0]); R(-17, -33, 34, 1, IRN[3]); R(-14, -35, 1, 2, IRN[4]); R(13, -35, 1, 2, IRN[4]);
        for (var i = 0; i < 4; i++) { var lit = !(mode === 1 && i === 0) && !(mode === 2 && i === 3); word(R, 'OPEN'.charAt(i), -12 + i * 6, -30, lit ? PNK[2] : '#4A2444', lit ? PNK[1] : '#2E1A30'); }
        R(-15, -23, 30, 1, PNK[1]);
      });
    },
    stallback: function () {
      return sprite('city:stallback', 60, 60, 30, 55, function (R) {
        var i, j; foot(R, -23, 46);
        R(-22, -40, 44, 38, TMB[1]); for (i = -22; i < 22; i += 7) { R(i, -40, 1, 38, TMB[2]); R(i + 6, -40, 1, 38, TMB[0]); }
        [-29, -18].forEach(function (y) { R(-21, y, 42, 2, TMB[3]); R(-21, y, 42, 1, TMB[4]); R(-21, y + 2, 42, 1, TMB[0]); });
        /* nine pieces of junk */
        R(-18, -32, 1, 3, STN[4]); R(-17, -32, 3, 1, STN[4]);                                          /* a bent nail */
        R(-12, -35, 6, 6, CRM[3]); R(-11, -33, 3, 1, RED[2]); R(-9, -31, 2, 1, BLU[2]); R(-6, -33, 1, 2, TMB[1]);      /* half a map */
        R(-2, -35, 5, 6, GRN[2]); R(-2, -35, 1, 6, GRN[4]); R(-1, -36, 3, 1, TIN[3]); R(0, -32, 2, 2, GRN[0]);            /* a jar of something */
        R(8, -36, 2, 7, TMB[3]); R(7, -30, 4, 1, TMB[3]);                                              /* a chair leg */
        rowsOf(R, [[1, 3], [0, 5], [0, 5], [0, 5], [1, 3]], 14, -34, YLW[2]); R(15, -33, 3, 3, CREAM); R(16, -33, 1, 2, IRN[0]);       /* a working watch, wrong */
        R(-18, -23, 3, 4, STN[4]); R(-18, -20, 5, 2, STN[3]);                                          /* a sock, dry */
        box(R, -11, -24, 7, 6, TMB, 3); R(-12, -25, 9, 2, RED[3]); R(-10, -21, 5, 1, TMB[1]);          /* a smaller stall */
        R(11, -22, 6, 4, IRN[2]); R(11, -22, 6, 1, IRN[4]); R(13, -21, 2, 2, PAPER);                   /* a promise */
        /* and the one thing that matters: it is lit */
        R(-1, -26, 4, 2, TMB[4]); R(0, -24, 2, 1, CYN[3]); R(-1, -23, 4, 1, CYN[2]); R(-2, -22, 6, 4, CYN[2]); R(-1, -22, 2, 2, CYN[3]); R(-2, -19, 6, 1, CYN[1]);
        [-24, 22].forEach(function (x) { R(x, -44, 3, 44, TMB[2]); R(x, -44, 1, 44, TMB[4]); R(x + 2, -44, 1, 44, TMB[0]); });
        /* awning: striped cloth, a scalloped hem, its own shade under it */
        for (i = 0, j = 0; i < 56; i += 7, j++) { var A5 = j & 1 ? CREAM : RED[3], B5 = j & 1 ? '#A3957A' : RED[2]; R(-28 + i, -53, 7, 8, A5); R(-28 + i, -45, 7, 3, B5); R(-27 + i, -42, 5, 1, B5); R(-26 + i, -41, 3, 1, B5); }
        R(-28, -54, 56, 2, RED[4]); R(-26, -55, 52, 1, RED[3]); R(-20, -40, 40, 2, TMB[0]);
        box(R, -30, -31, 8, 12, TMB, 2); R(-29, -30, 6, 10, '#22242C'); R(-28, -28, 4, 1, CREAM); R(-28, -26, 3, 1, '#8C8474'); R(-28, -24, 4, 1, '#8C8474'); R(-28, -22, 2, 1, YLW[3]);
      });
    },
    stallfront: function () {
      return sprite('city:stallfront', 56, 34, 28, 27, function (R) {
        var i; foot(R, -23, 46); R(-22, -13, 44, 13, TMB[2]); for (i = -22; i < 22; i += 6) { R(i, -13, 1, 13, TMB[3]); R(i + 5, -13, 1, 13, TMB[0]); } R(-22, -1, 44, 1, TMB[0]);
        R(-16, -13, 32, 11, RED[2]); R(-16, -13, 2, 11, RED[3]); for (i = -16; i < 16; i += 4) { R(i, -2, 2, 2, RED[2]); R(i + 3, -12, 1, 10, RED[1]); } R(-16, -5, 32, 1, YLW[2]); R(-2, -10, 4, 4, YLW[2]); R(-1, -9, 2, 2, RED[1]);
        box(R, -24, -17, 48, 4, TMB, 3); R(-24, -17, 48, 1, TMB[4]);
        R(-20, -20, 6, 3, CRM[2]); R(-19, -21, 4, 1, CRM[3]); R(-11, -21, 4, 4, BLU[3]); R(-11, -21, 1, 4, BLU[4]); R(-10, -22, 2, 1, TMB[3]);
        R(-3, -19, 6, 2, YLW[2]); R(-3, -19, 2, 1, YLW[3]); R(0, -20, 2, 1, YLW[3]);                    /* change */
        lantern(R, 16, -17, WAY[3], WAY[4]);
      });
    },
    axe: function () {
      return sprite('city:axe', 24, 34, 12, 30, function (R) {
        foot(R, -5, 9); for (var k = 0; k < 24; k++) { R(-4 + (k >> 2), -1 - k, 3, 1, TMB[k % 6 === 5 ? 2 : 3]); R(-4 + (k >> 2), -1 - k, 1, 1, TMB[4]); }
        for (k = 0; k < 5; k++) R(-4 + (k >> 2), -2 - k, 3, 1, RED[k & 1 ? 2 : 3]);
        rowsOf(R, [[2, 5], [0, 8], [0, 9], [0, 9], [0, 9], [0, 8], [3, 4]], 1, -27, STN[3]); rowsOf(R, [[2, 5], [0, 6], [0, 5]], 1, -27, STN[4]); R(8, -25, 2, 4, '#D9DDE8'); R(7, -26, 2, 1, '#D9DDE8'); R(7, -21, 2, 1, '#D9DDE8'); R(-1, -26, 3, 4, IRN[2]); R(-1, -26, 3, 1, IRN[4]);
      });
    },
    fountain: function () {
      return sprite('city:fountain', 76, 92, 38, 82, function (R) {
        var i, x, M = ['#3A3A48', '#585965', '#73747C', '#92928F', '#BDB6A2'];
        /* an eight-sided basin: the far rim, the water, the near rim on its carved wall */
        R.g.globalAlpha = 0.5; R(-32, 6, 66, 2, '#0C0A14'); R(-26, 8, 54, 1, '#0C0A14'); R.g.globalAlpha = 1;
        var oct: any[] = []; for (i = 0; i < 26; i++) { var w = i < 8 ? 22 + i * 1.5 : i > 17 ? 34 - (i - 17) * 1.5 : 34; oct.push([Math.round(34 - w), Math.round(w * 2)]); }
        rowsOf(R, oct, -34, -26, M[3]);
        for (i = 4; i < 22; i++) R(-34 + oct[i][0] + 5, -26 + i, oct[i][1] - 10, 1, i < 7 ? M[0] : WTR[i < 10 ? 1 : 2]);
        for (i = 0; i < 3; i++) R(-34 + oct[i][0], -26 + i, oct[i][1], 1, i ? M[3] : M[4]);
        [[-20, -13, 9], [8, -16, 12], [-26, -9, 7], [14, -9, 9], [-9, -7, 13], [-14, -17, 6]].forEach(function (r) { R(r[0], r[1], r[2], 1, WTR[4]); R(r[0] + 2, r[1] + 1, r[2] - 3, 1, WTR[3]); });
        [[-18, -10], [12, -12], [20, -14], [-5, -8]].forEach(function (r) { R(r[0], r[1], 2, 1, YLW[3]); });
        /* near rim and wall */
        for (i = 18; i < 26; i++) { x = oct[i]; R(-34 + x[0], -26 + i, x[1], 1, i === 18 ? M[2] : M[3]); }
        for (i = 0; i < 68; i++) { x = i - 34; var drop = Math.max(0, Math.abs(x + 0.5) - 22) / 1.5, top = Math.round(0 - drop); R(x, top - 4, 1, 1, M[4]); R(x, top, 1, 7, x < -22 ? M[3] : x > 21 ? M[1] : M[2]); R(x, top, 1, 1, M[0]); R(x, top + 6, 1, 1, M[0]); }
        [-22, -11, 0, 11, 21].forEach(function (s) { R(s, 1, 1, 5, M[0]); R(s + 1, 1, 1, 5, M[3]); });
        [-17, -6, 5, 15].forEach(function (s) { R(s, 2, 3, 1, M[0]); R(s - 1, 3, 1, 2, M[0]); R(s + 3, 3, 1, 2, M[0]); R(s + 1, 3, 1, 2, M[4]); });
        for (i = -28; i < 30; i += 13) R(i, -4 - (Math.abs(i) > 22 ? 4 : 0), 1, 4, M[1]);
        R(24, -5, 5, 2, GRS[3]); R(26, -3, 4, 4, GRS[2]); R(-30, -4, 4, 2, GRS[2]);
        /* pedestal, dish */
        R(-6, -30, 13, 20, M[2]); R(-6, -30, 3, 20, M[3]); R(4, -30, 3, 20, M[1]); R(-8, -13, 17, 4, M[2]); R(-8, -13, 17, 1, M[4]); R(-8, -10, 17, 1, M[0]); R(-1, -28, 3, 13, M[1]); R(0, -28, 1, 13, M[3]);
        rowsOf(R, [[2, 33], [0, 37], [1, 35], [4, 29], [9, 19]], -18, -36, M[2]); R(-16, -36, 33, 1, M[4]); R(-13, -35, 27, 1, WTR[3]); R(-9, -35, 7, 1, WTR[4]); R(-14, -33, 29, 1, M[1]); R(-9, -32, 19, 1, M[0]); R(-17, -35, 3, 1, M[4]);
        /* the lady with the jar: a hood, a long robe, the jar held out */
        rowsOf(R, [[4, 5], [3, 7], [2, 9], [2, 9], [2, 9], [3, 8], [3, 7], [2, 9], [1, 11], [1, 12], [1, 12], [2, 11], [2, 10], [2, 10], [2, 10], [1, 11], [1, 11], [1, 12], [0, 13], [0, 13], [0, 13], [0, 13]], -6, -59, M[2]);
        rowsOf(R, [[4, 3], [3, 3], [2, 3], [2, 2], [2, 2], [3, 1], [3, 2], [2, 3], [1, 3], [1, 2], [1, 2], [2, 2], [2, 2], [2, 2], [2, 2], [1, 2], [1, 2], [1, 2], [0, 3], [0, 3], [0, 3], [0, 3]], -6, -59, M[4]);
        R(-2, -56, 5, 4, M[0]); R(-1, -55, 3, 3, M[3]); R(-1, -54, 1, 1, M[0]); R(1, -54, 1, 1, M[0]);
        R(0, -49, 1, 11, M[1]); R(3, -47, 1, 10, M[0]); R(-3, -45, 1, 8, M[1]); R(5, -50, 1, 12, M[1]);
        R(2, -51, 7, 2, M[3]); R(2, -49, 6, 1, M[1]); rowsOf(R, [[1, 5], [0, 7], [0, 7], [1, 6], [2, 5]], 7, -53, PAN[3]); R(8, -53, 4, 1, PAN[4]); R(12, -52, 2, 3, PAN[1]);
      });
    },
    tree: function (e) {
      var tk = (e && TREE[e.x + ',' + e.y]) || 'lime';
      return sprite('city:tree:' + tk, 64, 80, 32, 74, function (R) {
        var i, x;
        if (tk === 'poplar') { foot(R, -7, 15); bole(R, -2, 22, 5); leaves(R, [[0, -24, 9, 8], [1, -36, 10, 10], [-1, -48, 9, 10], [1, -60, 6, 8]], LEAF, 5); }
        else if (tk === 'willow') {
          foot(R, -9, 19); bole(R, -3, 34, 7); leaves(R, [[0, -48, 24, 12], [-9, -52, 13, 9], [8, -55, 12, 8]], LEAF, 9);
          for (x = -25; x < 26; x += 4) { var h = 15 + ((hash(x, 1, 12) * 15) | 0), y0 = -46 + ((x * x) >> 6); R(x, y0, 3, h, LEAF[x < 0 ? 2 : 1]); R(x, y0, 1, h - 2, LEAF[x < 4 ? 3 : 2]); for (i = 3; i < h; i += 5) { R(x + 2, y0 + i, 2, 2, LEAF[x < -6 ? 4 : 2]); } }
        } else if (tk === 'deadkite') {
          foot(R, -7, 15); bole(R, -3, 32, 6);
          for (i = 0; i < 14; i++) { R(-3 - i, -30 - i, 3, 2, TMB[2]); R(-3 - i, -30 - i, 2, 1, TMB[4]); if (i < 12) { R(2 + i, -26 - i, 3, 2, TMB[2]); R(2 + i, -26 - i, 2, 1, TMB[3]); } if (i < 9) { R(-11 - i, -37 + (i >> 2), 2, 1, TMB[3]); R(10 + (i >> 1), -36 - i, 2, 1, TMB[3]); R(0 + (i >> 2), -32 - i * 2, 3, 2, TMB[2]); R(0 + (i >> 2), -32 - i * 2, 1, 2, TMB[4]); } }
          for (i = 0; i < 7; i++) { R(12 - i, -62 + i, 1 + i * 2, 1, RED[3]); R(6 + i, -55 + i, 13 - i * 2, 1, RED[2]); } R(12, -62, 1, 13, CREAM); R(6, -55, 13, 1, CREAM);
          [[13, -48], [15, -45], [14, -42], [16, -39], [15, -36]].forEach(function (p, j) { R(p[0], p[1], 1, 3, CREAM); if (j & 1) { R(p[0] - 2, p[1] + 1, 2, 2, YLW[3]); R(p[0] + 1, p[1] + 1, 2, 2, YLW[3]); } });
        } else if (tk === 'alder') {
          foot(R, -7, 14); bole(R, -3, 14, 6); for (i = 0; i < 16; i++) { R(-3 - (i >> 1), -12 - i, 5, 1, TMB[2]); R(-3 - (i >> 1), -12 - i, 2, 1, TMB[4]); }
          leaves(R, [[-2, -34, 17, 10], [-12, -42, 13, 9], [4, -45, 11, 8]], LEAF, 7);
        } else {
          R(-9, -3, 19, 5, IRN[1]); R(-9, -3, 19, 1, IRN[4]); for (i = -7; i < 9; i += 3) R(i, -2, 1, 3, IRN[3]); bole(R, -2, 28, 5);
          R(-6, -29, 5, 2, TMB[2]); R(3, -27, 5, 2, TMB[1]); leaves(R, [[0, -39, 21, 13], [11, -44, 12, 9], [-10, -47, 13, 10], [2, -55, 12, 8]], LEAF, 3);
        }
      });
    },
    parasol: function (e) {
      var k = (e && e.k) || 0;
      return sprite('city:parasol:' + k, 52, 62, 26, 57, function (R) {
        var i, C = SHADE[k][0], D = SHADE[k][1], n = k === 1 ? 5 : 11;
        foot(R, -17, 34); chair(R, -18, 0, 0); chair(R, 10, 0, 1);
        R(-1, -14, 3, 14, IRN[2]); R(-5, -2, 11, 2, IRN[2]); R(-5, -2, 11, 1, IRN[4]);
        rowsOf(R, [[4, 13], [1, 19], [0, 21], [1, 19], [4, 13]], -10, -17, STN[2]); rowsOf(R, [[4, 13], [1, 17], [0, 12]], -10, -17, STN[4]); R(-9, -13, 19, 1, STN[0]);
        R(0, -40, 1, 25, IRN[4]); R(1, -40, 1, 25, IRN[2]);
        if (k === 1) {                                      /* furled, tied with a string */
          for (i = 0; i < 22; i++) R(-2 - (i >> 3), -48 + i, 5 + (i >> 2), 1, C[i % 5 === 4 ? 1 : 2]); R(-2, -46, 1, 18, C[4]); R(2, -44, 1, 17, C[1]); R(-4, -34, 9, 1, CREAM); R(0, -51, 1, 3, IRN[4]);
          R(-7, -17, 6, 4, PAPER); R(-6, -16, 4, 1, '#6A6070');
        } else {
          for (i = 0; i < n; i++) {                         /* eight cloth panels, seen from a little above */
            var w = Math.round(24 * Math.sin((i + 1) / n * 1.5)), y = -52 + i;
            R(-w, y, w * 2 + 1, 1, C[2]); R(-w, y, w, 1, C[3]); R(-Math.round(w * 0.72), y, Math.round(w * 0.34), 1, D); R(Math.round(w * 0.3), y, Math.round(w * 0.36), 1, '#A3957A');
          }
          for (i = -24; i < 25; i += 7) { var st = Math.abs(i) > 9 && Math.abs(i) < 19; R(i, -41, 6, 3, st ? (i < 0 ? D : '#A3957A') : C[i < 0 ? 3 : 2]); R(i + 1, -38, 4, 1, C[1]); }
          R(-24, -41, 49, 1, C[1]); R(-1, -55, 3, 3, C[4]);
          if (k === 0) { R(-6, -18, 3, 2, STN[4]); R(4, -20, 2, 4, GRN[3]); R(4, -21, 1, 1, GRN[4]); }
          else { R(2, -19, 4, 3, CREAM); R(6, -18, 1, 1, CREAM); R(1, -16, 6, 1, '#A3957A'); }
        }
      });
    },
    pigeons: null,
    duck: null,
    chimney: function () {
      return sprite('city:chimney', 26, 48, 13, 43, function (R) { foot(R, -9, 19); wall(R, 'brick', -9, -30, 18, 30); R(-9, -30, 1, 30, BRK[4]); R(7, -30, 2, 30, BRK[1]); box(R, -11, -34, 22, 5, STN, 3); R(-10, -29, 20, 1, BRK[0]); [-7, 1].forEach(function (x) { box(R, x, -42, 6, 8, PAN, 3); R(x + 1, -42, 4, 1, PAN[0]); }); });
    },
    tank: function () { return sprite('city:tank', 36, 44, 18, 38, function (R) { tower(R, -15, -36); }); },
    flowers: function (e) {
      var k = e ? ((e.x + e.y) % 3) : 0;
      return sprite('city:flowers:' + k, 24, 18, 12, 14, function (R) {
        var C = [['#A896D0', '#C48AB0', '#8896C8'], ['#D0984A', '#C4605A', '#D0B468'], ['#CFC8C4', '#7FA8BC', '#A4B8C8']][k];
        foot(R, -9, 19); box(R, -9, -4, 18, 4, TMB, 2);
        for (var i = 0; i < 8; i++) { var x = -9 + i * 2 + (i >> 2), y = -9 - ((hash(i, k, 61) * 4) | 0); R(x, y + 2, 1, -4 - y, GRS[3]); R(x + 1, -6, 2, 2, GRS[2]); R(x - 1, y + 1, 3, 1, C[i % 3]); R(x, y, 1, 3, C[i % 3]); R(x, y + 1, 1, 1, YLW[3]); }
      });
    },
    board: function () {
      return sprite('city:board', 44, 48, 22, 44, function (R) {
        foot(R, -17, 34); legs(R, -16, -24, 24, 32); box(R, -19, -42, 38, 20, IRN, 2); R(-17, -40, 34, 16, '#12121C');
        for (var r = 0; r < 4; r++) for (var i = 0; i < 11; i++) if (i !== 3 && i !== 8 && hash(i, r, 90) > 0.14) { R(-16 + i * 3, -39 + r * 4, 2, 2, i < 3 ? WAY[3] : i > 8 ? CYN[2] : WAY[2]); }
      });
    },
    bollard: function () {
      return sprite('city:bollard', 12, 20, 6, 16, function (R) { foot(R, -4, 9); R(-3, -11, 6, 11, IRN[2]); R(-3, -11, 2, 11, IRN[4]); R(2, -11, 1, 11, IRN[0]); R(-4, -2, 8, 2, IRN[2]); R(-4, -2, 8, 1, IRN[3]); rowsOf(R, [[2, 3], [0, 7], [0, 7]], -3, -14, IRN[3]); R(-2, -14, 3, 1, IRN[4]); R(-3, -8, 6, 2, CREAM); });
    },
    workbench: function () {
      return sprite('city:workbench', 46, 42, 23, 38, function (R) {
        foot(R, -19, 38); R(-18, -12, 36, 11, TMB[0]); legs2(R, -18, 16); box(R, -14, -8, 12, 7, RED, 2); R(-12, -5, 8, 1, RED[1]); box(R, 2, -7, 10, 6, TIN, 2); box(R, -20, -17, 40, 5, TMB, 3); R(-20, -17, 40, 1, TMB[4]);
        box(R, 10, -23, 8, 6, BLU, 2); R(12, -25, 6, 2, BLU[3]); R(17, -21, 4, 1, TIN[4]);              /* the vice */
        R(-8, -19, 11, 2, TIN[3]); R(-8, -19, 11, 1, TIN[4]); R(-10, -20, 3, 4, TIN[3]); R(5, -20, 2, 3, RED[3]);
        R(-17, -33, 1, 16, IRN[4]); R(-17, -34, 7, 1, IRN[4]); R(-13, -33, 8, 2, RED[3]); R(-12, -34, 6, 1, RED[4]); R(-12, -31, 6, 2, WAY[3]); R(-11, -30, 3, 1, WAY[4]);
      });
    },
    sprinkler: function () { return sprite('city:sprinkler', 10, 10, 5, 7, function (R) { R(-3, -1, 6, 2, GRS[0]); R(-1, -6, 2, 6, YLW[2]); R(-1, -6, 1, 5, YLW[3]); R(-2, -7, 4, 1, TIN[4]); }); },
    postbox: function () {
      return sprite('city:postbox', 18, 34, 9, 30, function (R) {
        foot(R, -7, 14); R(-6, -3, 13, 3, RED[1]); R(-6, -3, 13, 1, RED[3]); R(-5, -22, 11, 19, RED[3]); R(-5, -22, 2, 19, RED[4]); R(3, -22, 3, 19, RED[2]); R(5, -22, 1, 19, RED[1]);
        rowsOf(R, [[4, 5], [1, 11], [0, 13], [0, 13]], -6, -26, RED[3]); R(-3, -26, 5, 1, RED[4]); R(-5, -25, 4, 1, RED[4]); R(-6, -22, 13, 1, RED[0]); R(-3, -19, 7, 2, IRN[0]); R(-3, -20, 7, 1, YLW[3]); R(-2, -14, 5, 6, CREAM); R(-1, -12, 3, 1, '#6A6070'); R(-1, -10, 2, 1, '#6A6070');
      });
    },
    bikerack: function () {
      return sprite('city:bikerack', 38, 26, 19, 22, function (R) { foot(R, -16, 32); for (var x = -13; x < 14; x += 9) { R(x, -11, 1, 11, IRN[4]); R(x + 5, -11, 1, 11, IRN[3]); R(x + 1, -12, 4, 1, IRN[4]); } bike(R, -15, 1, GRN); });
    },
    newspaper: function (e) {
      var k = e ? ((e.x * 7 + e.y * 3) % 3) : 0;
      return sprite('city:newspaper:' + k, 20, 12, 10, 9, function (R) {
        var C = ['#8E8676', '#B0A792', '#CBC2AC'];
        if (k === 2) { rowsOf(R, [[2, 5], [0, 9], [0, 9], [1, 8], [3, 4]], -8, -5, C[1]); R(-6, -5, 4, 1, C[2]); R(-4, -3, 1, 3, C[0]); R(-7, -2, 3, 1, C[0]); return; }
        R(-8, 1, 16, 1, '#1E1B26'); R(-8, -6, 8, 7, C[2]); R(0, -5, 8, 6, C[1]); R(-1, -6, 1, 7, C[0]); R(-7, -5, 6, 1, k ? RED[2] : IRN[1]); R(-7, -3, 3, 3, BLU[1]); R(-3, -3, 2, 1, C[0]); R(-3, -1, 2, 1, C[0]); R(1, -3, 5, 1, C[0]); R(1, -1, 6, 1, C[0]);
      });
    },
    chalkboard: function () {
      return sprite('city:chalkboard', 22, 28, 11, 24, function (R) {
        foot(R, -8, 17); legs2(R, -7, 13); box(R, -8, -21, 16, 18, TMB, 3); R(-6, -19, 12, 13, '#27302F'); R(-6, -19, 12, 1, '#1A2122');
        R(-4, -17, 8, 1, CREAM); R(-3, -13, 6, 3, '#9FB2AC'); R(-4, -14, 8, 1, '#9FB2AC'); R(-1, -16, 1, 2, '#6E807C'); R(1, -16, 1, 2, '#6E807C'); R(-4, -9, 5, 1, YLW[3]);
      });
    },
    steamgrate: function () { return sprite('city:steamgrate', 18, 12, 9, 9, function (R) { box(R, -8, -7, 16, 9, IRN, 2); for (var x = -6; x < 6; x += 3) R(x, -5, 2, 5, '#0E0E16'); R(-7, -3, 14, 1, IRN[3]); }); },
    sockmat: function () {
      return sprite('city:sockmat', 34, 26, 17, 18, function (R) {
        R(-15, -8, 30, 13, RED[1]); R(-14, -7, 28, 11, RED[2]); R(-14, -7, 28, 1, RED[3]); R(-11, -5, 22, 1, YLW[2]); R(-11, 1, 22, 1, YLW[2]); for (var i = -8; i < 5; i += 2) { R(-16, i, 1, 1, CREAM); R(15, i, 1, 1, CREAM); }
        [[-12, -11], [-7, -12], [-10, -6]].forEach(function (s, j) { var a = ['#C9CBD2', '#B8C4D4', '#D6CDBC'][j]; R(s[0], s[1], 3, 6, a); R(s[0], s[1] + 4, 6, 3, a); R(s[0], s[1], 3, 1, [BLU, RED, GRN][j][3]); R(s[0], s[1] + 6, 6, 1, '#7E7A86'); });    /* the good ones */
        box(R, 2, -9, 12, 10, TMB, 3); R(3, -5, 10, 1, TMB[1]); R(3, -12, 3, 4, GRN[3]); R(6, -13, 4, 5, YLW[2]); R(10, -11, 3, 3, ROS[3]); R(5, -10, 3, 2, BLU[3]);
      });
    },
    mapbooth: function () {
      return sprite('city:mapbooth', 34, 26, 17, 18, function (R) {
        R(-15, -7, 30, 12, BLU[1]); R(-14, -6, 28, 10, BLU[2]); R(-14, -6, 28, 1, BLU[3]);
        R(-12, -9, 15, 11, CRM[1]); R(-13, -10, 15, 11, CRM[3]); R(-13, -10, 15, 1, CRM[4]); R(-8, -10, 1, 11, CRM[2]); R(-3, -10, 1, 11, CRM[2]);
        R(-12, -7, 6, 1, RED[3]); R(-7, -7, 1, 5, RED[3]); R(-7, -3, 7, 1, RED[3]); R(-11, -2, 9, 1, BLU[3]); R(-10, -5, 2, 2, GRN[3]); R(-2, -7, 2, 2, GRN[3]);
        R(6, -9, 8, 9, TIN[2]); R(6, -9, 1, 9, TIN[4]); R(6, -9, 8, 1, TIN[4]); R(13, -8, 1, 8, TIN[1]); R(7, -15, 2, 6, CRM[3]); R(10, -17, 2, 8, CRM[4]); R(12, -13, 2, 4, CRM[2]); R(10, -14, 2, 1, RED[3]);
      });
    },
    upsidetable: function () {
      return sprite('city:upsidetable', 36, 42, 18, 37, function (R) {
        foot(R, -10, 21); R(-1, -15, 3, 14, IRN[2]); R(-1, -15, 1, 14, IRN[4]); R(-7, -2, 15, 2, IRN[2]); R(-7, -2, 15, 1, IRN[4]);
        rowsOf(R, [[4, 21], [1, 27], [0, 29], [1, 27], [4, 21]], -14, -19, STN[2]); rowsOf(R, [[4, 18], [1, 22], [0, 14]], -14, -19, STN[4]); R(-12, -15, 25, 1, STN[0]);
        [[-12, 0], [2, 1]].forEach(function (p) { var x = p[0], M = p[1] ? TMB : PAN; R(x, -24, 11, 3, M[3]); R(x, -24, 11, 1, M[4]); R(x, -34, 2, 10, M[3]); R(x + 9, -34, 2, 10, M[2]); R(x + 3, -31, 1, 7, M[2]); R(x + 7, -31, 1, 7, M[1]); R(x + 1, -29, 9, 1, M[2]); R(x + (p[1] ? 9 : 0), -21, 2, 5, M[2]); });
        R(-3, -20, 6, 2, CREAM); R(-2, -20, 4, 1, YLW[2]);
      });
    },
    clothesline: function () {
      return sprite('city:clothesline', 56, 44, 28, 39, function (R) {
        [-25, 23].forEach(function (x) { foot2(R, x - 2, 6); R(x, -36, 3, 36, TMB[2]); R(x, -36, 1, 36, TMB[4]); R(x + 2, -36, 1, 36, TMB[0]); R(x - 2, -35, 7, 2, TMB[3]); });
        for (var x = -23; x < 24; x++) R(x, -33 + Math.round(3 * (1 - x * x / 529)), 1, 1, '#A09AA8');
        /* a black shirt, one stocking, a plum jumper, a sheet with a moon on it */
        R(-20, -30, 11, 3, IRN[2]); R(-18, -30, 7, 11, IRN[2]); R(-18, -30, 1, 11, IRN[4]); R(-20, -30, 11, 1, IRN[3]); R(-12, -28, 1, 9, IRN[1]);
        for (x = 0; x < 11; x++) R(-6, -30 + x, 3, 1, x & 2 ? RED[2] : CREAM); R(-6, -20, 5, 2, RED[2]);
        R(0, -30, 11, 3, ROS[2]); R(2, -30, 7, 10, ROS[2]); R(2, -30, 1, 10, ROS[4]); R(0, -30, 11, 1, ROS[3]); R(2, -21, 7, 1, ROS[1]);
        R(13, -31, 10, 14, BLU[2]); R(13, -31, 1, 14, BLU[4]); R(18, -31, 1, 14, BLU[1]); R(15, -27, 4, 5, CREAM); R(17, -27, 2, 3, BLU[2]);
      });
    },
    birdbath: function () {
      return sprite('city:birdbath', 26, 30, 13, 26, function (R) {
        foot(R, -7, 15); box(R, -6, -3, 13, 3, STN, 2); R(-3, -16, 7, 13, STN[2]); R(-3, -16, 2, 13, STN[4]); R(3, -16, 1, 13, STN[1]); R(-4, -10, 9, 2, STN[3]); R(-3, -6, 4, 3, GRS[2]); R(-2, -8, 2, 2, GRS[3]);
        rowsOf(R, [[3, 15], [0, 21], [0, 21], [1, 19], [4, 13]], -10, -21, STN[2]); R(-7, -21, 15, 1, STN[4]); R(-10, -20, 21, 1, STN[4]); R(-7, -20, 15, 2, WTR[2]); R(-5, -20, 6, 1, WTR[4]); R(-8, -17, 16, 1, STN[1]);
      });
    },
    fishgear: function () {
      return sprite('city:fishgear', 34, 52, 17, 26, function (R) {
        foot(R, -14, 27); box(R, -14, -9, 12, 9, GRN, 2); R(-14, -9, 12, 3, GRN[3]); R(-14, -9, 12, 1, GRN[4]); R(-10, -11, 4, 2, IRN[4]); R(-9, -7, 2, 2, YLW[3]);
        R(6, -13, 6, 11, TMB[2]); R(6, -13, 2, 11, TMB[4]); R(6, -4, 10, 4, TMB[2]); R(6, -4, 10, 1, TMB[3]); R(6, -1, 10, 1, TMB[0]); R(5, -14, 8, 2, TMB[3]); R(8, -11, 3, 1, CREAM); R(8, -8, 3, 1, CREAM); R(9, -15, 4, 2, GRS[3]);      /* the boot of 2019 */
        for (var i = 0; i < 20; i++) { R(-1 + (i >> 2), -14 + i, 2, 1, YLW[2]); R(-1 + (i >> 2), -14 + i, 1, 1, YLW[3]); } R(4, 6, 1, 14, '#8D97AC');
      });
    },
    rowboat: function () {
      return sprite('city:rowboat', 46, 26, 23, 14, function (R) {
        R(-14, -13, 1, 9, CREAM); R(-20, 8, 42, 2, WTR[0]);
        rowsOf(R, [[6, 30], [2, 38], [0, 42], [0, 43], [1, 41], [2, 39], [3, 37], [4, 34], [6, 30], [9, 24]], -21, -2, TMB[2]);
        rowsOf(R, [[6, 30], [2, 5], [0, 4], [0, 3]], -21, -2, TMB[4]); rowsOf(R, [[4, 28], [2, 33], [2, 34], [5, 29]], -17, -1, '#1E1518'); R(-18, 4, 39, 1, BLU[3]); R(-17, 5, 37, 1, BLU[2]); R(-14, 7, 28, 1, TMB[1]);
        [-8, 4].forEach(function (x) { R(x, -2, 4, 5, TMB[3]); R(x, -2, 4, 1, TMB[4]); }); R(-13, 0, 25, 1, TMB[4]); R(12, -1, 6, 3, TMB[3]);
      });
    },
    garagegear: function () {
      return sprite('city:garagegear', 28, 26, 14, 22, function (R) {
        foot(R, -12, 24); [[-12, -6], [-11, -12]].forEach(function (p) { rowsOf(R, [[2, 10], [0, 14], [0, 14], [0, 14], [0, 14], [2, 10]], p[0], p[1], IRN[1]); R(p[0] + 2, p[1], 9, 1, IRN[4]); R(p[0], p[1] + 2, 14, 1, IRN[2]); R(p[0] + 4, p[1] + 1, 6, 1, '#0D0D14'); });
        box(R, 4, -10, 7, 10, RED, 3); R(5, -12, 3, 2, TIN[4]); R(9, -13, 2, 3, RED[2]); R(5, -7, 4, 3, CREAM);
      });
    },
    suitcase: function () {
      return sprite('city:suitcase', 24, 22, 12, 18, function (R) {
        foot(R, -10, 21); box(R, -10, -13, 20, 13, TMB, 3); R(-10, -13, 20, 1, TMB[4]); R(-10, -8, 20, 1, TMB[1]); R(-3, -16, 7, 1, IRN[4]); R(-3, -15, 1, 2, IRN[3]); R(3, -15, 1, 2, IRN[3]);
        [-7, 5].forEach(function (x) { R(x, -13, 2, 13, TMB[1]); R(x, -9, 2, 2, YLW[3]); }); [[-10, -13], [8, -13], [-10, -2], [8, -2]].forEach(function (p) { R(p[0], p[1], 2, 2, YLW[2]); });
        R(-3, -6, 5, 4, BLU[3]); R(-2, -5, 2, 1, CREAM); R(-2, -12, 4, 3, RED[3]);
      });
    }
  };
  function foot2(R, x, w) { R.g.globalAlpha = 0.5; R(x, -1, w, 2, '#0C0A14'); R.g.globalAlpha = 1; }
  function legs2(R, x, x2) { [x, x2].forEach(function (a) { R(a, -12, 3, 12, TMB[2]); R(a, -12, 1, 12, TMB[4]); R(a + 2, -12, 1, 12, TMB[0]); }); }
  var LEAF = ['#122024', '#1C3532', '#2A4C3E', '#40684A', '#668A58'];
  var TREE: any = { '68,3': 'lime', '77,4': 'poplar', '67,10': 'willow', '77,10': 'deadkite', '16,37': 'alder' };

  /* ── cats, birds ────────────────────────────────────────────────── */
  function q(g, d, x, y, w, h, col) { g.fillStyle = col; g.fillRect(d.sx + x * d.S, d.sy + y * d.S, w * d.S, h * d.S); }
  /* K line, B coat, H lit coat, D marking, P pink, W bib, E eye */
  var SIT = ['..K.......K...', '.KBK.....KBK..', '.KPBKKKKKBPK..', '.KBHHBBBDDBK..', 'KBHHBBBBDDDBK.', 'KBHEEBBBEEDBK.', 'KBBEEBBBEEBBK.', 'KBBBWWPWWBBBK.', '.KBBWWWWWBBK..', '..KKBBBBBKK...', '..KBHWWWBBK...', '.KBHHWWWBBBK..', '.KBHBWWWBBBK..', 'KBHBBWWWBBDBK.', 'KBBBBBWBBBDBK.', 'KBBKBBBBBKBBK.', '.KWWKKKKKWWK..'];
  var LOAF = ['.K...K............', 'KBK.KBK...........', 'KBBKBBKKKKKKKK....', 'KBHBBBKBBBDDBBKK..', 'KHKKBKKBHBBDBBBBK.', 'KBBPBBKHHBBBDBBDK.', '.KBBBKBHBBBBBBBDBK', '..KKKBBBBBBBBBBBBK', '..KWWBBBBBBBBBBBBK', '...KKKKKKKKKKKKKK.'];
  var COAT: any = {
    12: { B: '#3A3650', H: '#56527A', K: '#15121F', W: '#3A3650', D: '#3A3650', E: '#FFB84A' },
    42: { B: '#B0683A', H: '#CE8C54', K: '#3E1E1A', W: '#DCC8A8', D: '#8C4A2C', E: '#8CF07A' },
    16: { B: '#34344A', H: '#50506E', K: '#12111C', W: '#D8D2C8', D: '#34344A', E: '#FFE068' },
    74: { B: '#6C7284', H: '#8E96A6', K: '#23242F', W: '#B8BCC6', D: '#464A5A', E: '#A4F068' },
    52: { B: '#CFC4B4', H: '#E4DCCB', K: '#33262C', W: '#E4DCCB', D: '#B4683A', E: '#FFB84A' },
    30: { B: '#C2BCB8', H: '#DAD5CF', K: '#4A424C', W: '#DAD5CF', D: '#746A74', E: '#68B8E8' },
    49: { B: '#6A584E', H: '#8A766A', K: '#241A1E', W: '#B8AA98', D: '#4A3A36', E: '#FFB84A' }
  };
  function cat(g, e, d) {
    var ct = COAT[e.x] || COAT[12], dx = e.dx || 0, dy = (e.dy || 0) + (e.x === 52 ? -7 : 0), st0 = still(), now = d.now, asleep = e.pose === 'sleep';
    if (!ct.P) ct.P = '#D88A98';
    if (!e.dy) { g.globalAlpha = 0.5; q(g, d, dx - 8, dy - 1, 17, 2, '#0C0A14'); g.globalAlpha = 1; }
    if (asleep) {
      blit(g, sprite('city:loaf:' + e.x, 20, 14, 10, 12, function (R) { stamp(R, LOAF, ct, -9, -10); }), d, dx, dy);
      if (!st0 && (now / 900 | 0) & 1) q(g, d, dx - 1, dy - 9, 9, 1, ct.B);                     /* it breathes */
      if (!st0 && (now + e.x * 313) % 3400 < 280) q(g, d, dx + 8, dy - 5, 2, 2, ct.K);
      if (e.x === 74) { q(g, d, dx - 6, dy - 11, 4, 2, '#A8742E'); q(g, d, dx - 5, dy - 12, 2, 1, '#8A5230'); }     /* a leaf it has not noticed */
      return;
    }
    var f = st0 ? 0 : [0, 1, 2, 1][((now / 380 | 0) + e.x) & 3];
    q(g, d, dx + 5, dy - 3, 5, 3, ct.K); q(g, d, dx + 5, dy - 2, 4, 1, ct.B); q(g, d, dx + 8 + (f >> 1), dy - 8, 3, 6, ct.K); q(g, d, dx + 9 + (f >> 1), dy - 7, 1, 5, ct.B); q(g, d, dx + 8 + f, dy - 10, 3, 3, ct.K); q(g, d, dx + 9 + f, dy - 9, 1, 2, ct.D);
    blit(g, sprite('city:sit:' + e.x, 16, 20, 8, 18, function (R) {
      stamp(R, SIT, ct, -7, -17);
      if (e.x === 49) { R(-5, -19, 9, 4, BLU[1]); R(-6, -16, 12, 1, IRN[0]); R(-2, -18, 3, 2, YLW[3]); R(1, -12, 3, 2, ct.K); }      /* the cap; the eye it lost */
    }), d, dx, dy);
    if (!st0 && (now + e.x * 521) % 3600 < 140) { q(g, d, dx - 4, dy - 12, 2, 1, ct.B); q(g, d, dx + 1, dy - 12, 2, 1, ct.B); }
    if (e.saucer) { q(g, d, dx + 13, dy - 2, 9, 2, '#A89C8C'); q(g, d, dx + 13, dy - 2, 9, 1, CREAM); }
  }
  var FLOCK: any[] = [[[-10, 1, 0], [-1, -4, 1], [8, 1, 0]], [[-10, -3, 1], [-1, 1, 0], [8, -2, 0], [18, 3, 1]], [[-9, 0, 0], [2, -4, 1], [9, 2, 0]]];
  var BIRD = ['.....GG..', '....GGEO.', '....TTG..', 'KGGGGLG..', '.KGLLLG..', '..GLLL...', '...P.P...'], PECK = ['.........', '.........', '.KGGG....', 'KGGGLTG..', '..GLLLGE.', '...LL.GGO', '...P.P...'];
  var DOVE: any = { G: '#7A8098', E: '#E08A3A', O: '#C8A05A', T: '#4C8878', L: '#9AA0B4', K: '#3C3E50', P: '#B4606A' }, LORD: any = { G: '#A49CB0', E: '#E08A3A', O: '#C8A05A', T: '#8A5A9C', L: '#CCC6CE', K: '#5A5068', P: '#B4606A' };
  function pigeons(g, e, d) {
    var F = FLOCK[e.x === 48 ? 1 : e.x === 58 ? 2 : 0], n = e.n ? Math.min(e.n, F.length) : F.length, st0 = still();
    for (var i = 0; i < n; i++) {
      var boss = e.x === 9 && i === 1, b = st0 ? 1 : ((d.now / 360 | 0) + i * 5 + e.x) % 11, peck = !boss && (b === 0 || b === 3), hop = b === 6 ? -2 : 0, x = F[i][0], y = F[i][1];
      g.globalAlpha = 0.45; q(g, d, x - 3, y - 1, 7, 1, '#0C0A14'); g.globalAlpha = 1;
      blit(g, bird(boss ? LORD : DOVE, peck, F[i][2], boss), d, x, y + hop);
      if (boss) { q(g, d, x + (F[i][2] ? -3 : 1), y - 9 + hop, 3, 1, YLW[3]); q(g, d, x + (F[i][2] ? -3 : 1), y - 10 + hop, 1, 1, YLW[3]); q(g, d, x + (F[i][2] ? -1 : 3), y - 10 + hop, 1, 1, YLW[3]); }
    }
  }
  function bird(P, peck, left, boss) { return sprite('city:bird:' + (peck ? 1 : 0) + left + (boss ? 1 : 0), 11, 9, 5, 8, function (R) { stamp(R, peck ? PECK : BIRD, P, -4, -7, left); }); }
  var MALLARD = ['.......GG..', '......GGGG.', '......GEGOO', '......GGGG.', '......WW...', 'K.BBBBCCC..', 'KKBHHBBCCC.', '.KBBHHBBCC.', '..BBBBBBC..'], DRAKE: any = { G: '#3C7A62', E: '#14121C', O: '#D8A03A', W: '#D8D2C8', B: '#74665C', H: '#9A8C7C', C: '#6E4638', K: '#3A3038' };
  function duck(g, e, d) {
    var st0 = still(), bob = st0 ? 0 : ((d.now / 580 | 0) + e.x) & 1, w = st0 ? 0 : ((d.now / 360 | 0) + e.x) % 4;
    if (e.swim) { q(g, d, -9 - w * 2, 0, 5, 1, WTR[4]); q(g, d, 5 + w, 0, 4, 1, WTR[4]); q(g, d, -12 - w * 2, 2, 5, 1, WTR[3]); q(g, d, -5, 1, 10, 1, WTR[0]); }
    else { g.globalAlpha = 0.45; q(g, d, -5, -1, 9, 2, '#0C0A14'); g.globalAlpha = 1; q(g, d, -2 + bob, -2, 1, 2, '#D8A03A'); q(g, d, 1 - bob, -2, 1, 2, '#D8A03A'); }
    blit(g, sprite('city:duck', 13, 11, 6, 10, function (R) { stamp(R, MALLARD, DRAKE, -5, -9); }), d, 0, e.swim ? bob : -2);
  }

  /* ── small lives of things ──────────────────────────────────────── */
  var MOTH: any[] = [[-8, -2], [-5, -6], [2, -8], [7, -5], [9, 0], [3, 3], [-4, 2]];
  function wisp(g, d, x, y, tick) {
    for (var p = 0; p < 3; p++) { var f = (tick + p * 3) % 9; if (f > 7) continue; var u = PUFF[f]; g.globalAlpha = u[2]; q(g, d, x - (u[0] >> 1) + u[3], y - f * 3, u[0], u[1], '#B4B8CC'); }
    g.globalAlpha = 1;
  }
  function live(g, e, d) {
    var t = d.now, v = e.v, i, k, x, y;
    if (v === 'fountain') {                                 /* the jar pours into the dish, the dish spills into the basin */
      var s = still() ? 0 : (t / 110) | 0;
      for (i = 0; i < 14; i++) q(g, d, 13 + (i > 5 ? 1 : 0), -49 + i, (i + s) % 4 ? 2 : 1, 1, (i + s) % 4 ? '#A9C4D4' : '#6F92A8');
      for (k = 0; k < 4; k++) { x = [-17, -8, 9, 17][k]; for (i = 0; i < 16 + (k === 1 || k === 2 ? 5 : 0); i++) if ((i + s + k * 3) % 5 !== 0) q(g, d, x, -34 + i, k === 1 || k === 2 ? 1 : 2, 1, (i + s + k) % 5 < 3 ? '#8FB0C4' : '#6F92A8'); y = -18 + (k === 1 || k === 2 ? 5 : 0); i = (s + k) % 3; q(g, d, x - 2 - i, y, 2, 1, '#A9C4D4'); q(g, d, x + 2 + i, y, 2, 1, '#A9C4D4'); }
      return;
    }
    if (v === 'fishgear') { k = still() ? 0 : (t / 950 | 0) & 1; q(g, d, 3, 20 + k, 3, 2, RED[3]); q(g, d, 3, 22 + k, 3, 1, CREAM); q(g, d, 0 - k, 23, 9 + k * 2, 1, WTR[4]); return; }
    if (still()) return;
    if (v === 'busstop') { k = (t / 3200 | 0) & 1; q(g, d, -7, k ? -29 : -33, 4, 3, k ? '#3CF08A' : '#FF4A3C'); }
    else if (v === 'lamp') {
      var lk = lampKind(e.x, e.y), fl = e.x === 14 || e.x === 16;
      if (e.x === 36 && e.y === 31 && dying(t)) { q(g, d, 7, -44, 6, 6, IRN[2]); q(g, d, 8, -38, 4, 1, IRN[1]); return; }
      k = ((t / 300 | 0) + e.x * 2 + e.y) % 7; x = lk === 'cobra' ? (fl ? -9 : 10) : lk === 'bracket' ? 8 : lk === 'twin' ? -9 : 0; y = lk === 'bracket' ? -33 : -42;
      q(g, d, x + MOTH[k][0], y + MOTH[k][1], (k & 1) + 1, 1, '#C8BCA0'); k = (k + 3) % 7; if ((e.x + e.y) & 1) q(g, d, x - MOTH[k][0], y + MOTH[k][1] + 2, 1, 1, '#C8BCA0');
    } else if (v === 'stallback') { k = (t / 700 | 0) % 4; q(g, d, k - 1, -21 + (k & 1), 1, 1, '#E8FFFF'); }
    else if (v === 'parasol') { if (e.k === 2) wisp(g, d, 4, -21, (t / 260 | 0) + e.x); }
    else if (v === 'steamgrate') { if (e.x === 6 || e.x === 29 || e.x === 52) wisp(g, d, 0, -5, (t / 190 | 0) + e.x); }
    else if (v === 'clothesline') { if ((t / 800 | 0) & 1) { q(g, d, 13, -17, 10, 1, BLU[2]); q(g, d, 2, -20, 7, 1, ROS[1]); q(g, d, -18, -19, 6, 1, IRN[1]); } }
    else if (v === 'board') { k = (t / 2400 | 0) & 3; if (t % 2400 < 260) { q(g, d, -16, -39 + k * 4, 32, 2, '#12121C'); q(g, d, -16, -38 + k * 4, 26, 1, WAY[2]); } }
    else if (v === 'shelter') { k = (t / 160 | 0) % 11; if (k < 7) q(g, d, -12, -36 + k * 5, 1, 2, '#9AB0CC'); }
    else if (v === 'axe') { k = (t % 4200) / 90 | 0; if (k < 4) q(g, d, 8, -25 + k, 2, 1, '#FFFFFF'); }
    else if (v === 'sprinkler') { k = (t / 300 | 0) % 8; for (i = 1; i < 5; i++) { x = Math.round(Math.cos(k / 8 * 6.283) * i * 5); y = Math.round(Math.sin(k / 8 * 6.283) * i * 2.4) - 8 + (i * i >> 1); q(g, d, x, y, 2, 1, '#9FC0D0'); } }
  }
  function dying(t) { var b = (t / 340 | 0) % 23; return b === 0 || b === 2; }

  function propDraw(g, e, d) {
    if (e.v === 'axe' && has('axe')) return;                  /* the axe left with you */
    if (e.v === 'cat') { cat(g, e, d); return; }
    if (e.v === 'pigeons') { pigeons(g, e, d); return; }
    if (e.v === 'duck') { duck(g, e, d); return; }
    var f = PROP[e.v], t = still() ? 1e6 : d.now, k = 0;
    if (e.v === 'neonglow') k = (t + e.x * 997) % 5200 < 180 ? 1 : 0;
    else if (e.v === 'neonpink') { k = (t / 1100 | 0) % 6; k = k === 0 ? 1 : k === 3 ? 2 : 0; }
    if (f) blit(g, f(e, k), d, e.dx || 0, (e.dy || 0) - (e.v === 'rowboat' && !still() ? (d.now / 900 | 0) & 1 : 0));
    else if (f === undefined) {                               /* missing art is LOUD */
      g.fillStyle = '#FF00FF';
      g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S);
    }
    live(g, e, d);
  }

  var LIGHT: any = {
    'lamp:cobra': { r: 74, col: '#FF9A3C' }, 'lamp:lantern': { r: 70, col: '#FFB04E' }, 'lamp:twin': { r: 70, col: '#9CD4FF' }, 'lamp:bracket': { r: 62, col: '#FFBC60' },
    bulb: { r: 52, col: '#FFBE6E', a: 0.7 }, shelter: { r: 40, col: '#3CC8F0', a: 0.8 }, neonglow: { r: 58, col: '#2ED0E6' }, neonpink: { r: 52, col: '#FF46B4' },
    stallback: { r: 34, col: '#5CE0F0', a: 0.5 }, stallfront: { r: 52, col: '#FFB454' }, workbench: { r: 48, col: '#FFB454' }, board: { r: 34, col: '#FFB040', a: 0.7 }
  };
  function lightFor(e) { return LIGHT[e.v === 'lamp' ? 'lamp:' + lampKind(e.x, e.y) : e.v]; }
  var lampOut = { r: 1, col: '#000000', glow: 0, a: 0 };

  KK.kind('cityprop', {
    interactive: function (e) {
      if (e.v === 'axe' && has('axe')) return false;
      return typeof e.run === 'function' || !!e.lines;
    },
    fire: function (e, sys) {
      if (e.v === 'axe' && has('axe')) return;
      if (typeof e.run === 'function') { e.run(sys.api); return; }
      var N = KK.all && KK.all.npc;
      if (e.lines && N && N.fire) N.fire(e, sys);
    },
    draw: propDraw,
    drawPixi: function (root, e, d) {
      propDraw(Lk().pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    width: function () { return 0; },
    light: function (e, d) {
      if (e.v === 'lamp' && e.x === 36 && e.y === 31 && !still() && d && dying(d.now)) return lampOut;
      return lightFor(e) || null;
    }
  });

  /* ── the fx layer: rain, and the old night when there is no shader ── */
  function rain(g, d) {
    if (still() || !g.canvas) return;
    var cw = g.canvas.clientWidth || g.canvas.width, chh = g.canvas.clientHeight || g.canvas.height, S = d.S, f = (d.now / 16) | 0, span = chh + 12 * S, i, x, y;
    for (i = 0; i < 110; i++) {
      var near = i % 4 === 0;
      if (i === 0 || near !== ((i - 1) % 4 === 0)) { g.globalAlpha = near ? 0.34 : 0.2; g.fillStyle = near ? '#A9B8D8' : '#8496C0'; }
      y = (((i * 4513) % 1009) / 1009 * span + f * (near ? 5 : 3) * S) % span - 6 * S;
      x = ((i * 7919) % 997) / 997 * (cw + 60 * S) - y * 0.2;
      var X = Math.round(x / S) * S, Y = Math.round(y / S) * S;
      g.fillRect(X, Y, S, (near ? 5 : 3) * S); if (near) g.fillRect(X - S, Y + 5 * S, S, 3 * S);
    }
    g.globalAlpha = 0.5; g.fillStyle = '#A9B8D8';
    var beat = (d.now / 70) | 0;
    for (i = 0; i < 26; i++) {                              /* splashes: a drop, a crown, gone */
      k = (beat + i * 3) % 5; if (k > 2) continue; var k, n = ((beat + i * 3) / 5) | 0;
      x = Math.round(hash(i, n, 81) * cw / S) * S; y = Math.round(hash(i, n, 82) * chh / S) * S;
      if (k === 0) g.fillRect(x, y - S, S, 2 * S); else { g.fillRect(x - k * S, y - (2 - k) * S, S, S); g.fillRect(x + k * S, y - (2 - k) * S, S, S); }
    }
    g.globalAlpha = 1;
  }
  KK.kind('cityfx', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      if (!(Lk().litOn && Lk().litOn())) {
        var sa = typeof room.shade === 'function' ? room.shade(d.api) : (room.shade == null ? 0.42 : room.shade);
        if (sa > 0) A.drawShade(g, e, d, A.shadeFor(room, sa, function () {
          return (room.entities || []).filter(function (q0) { return q0.t === 'cityprop' && lightFor(q0); }).map(function (q0) { return { x: q0.x * T + 8, y: q0.y * T, r: lightFor(q0).r }; });
        }));
      }
      rain(g, d);
    },
    drawPixi: function (root, e, d) {
      KK.all.cityfx.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    },
    width: function () { return 0; }
  });

  /* ── the generated streets (look-wex.js): the same houses, dealt out by a seed instead of by hand ─────────────────
     Every block of '#' is cut into lots from its south edge up; a lot over open ground gets doors and shops, one behind
     another house only windows. ',' is paving, '.' setts. */
  function lotsOf(room) {
    var own = {}, out = [], x, y, n, w, d, k, i, sd = room.seed || 0, roofs = ['slate', 'pan', 'copper', 'scale', 'slate', 'tin', 'pan'], walls = ['brick', 'ochre', 'teal', 'rose', 'tudor', 'stone', 'brick'];
    function free(x, y) { return x >= 0 && y >= 0 && x < room.w && y < room.h && at(room, x, y) === '#' && !own[x + ',' + y]; }
    for (y = room.h - 1; y >= 0; y--) for (x = 0; x < room.w; x++) {
      if (!free(x, y)) continue;
      n = 0; while (free(x + n, y)) n++;
      k = hash(x, y, sd + 3); w = n <= 7 ? n : 3 + ((k * 4) | 0); if (n - w < 3) w = n > 8 ? n >> 1 : n;
      var most = 4 + ((hash(x, y, sd + 4) * 3) | 0), street = y + 1 < room.h && at(room, x, y + 1) !== '#';
      for (d = 1; d < most; d++) { for (i = 0; i < w && free(x + i, y - d); i++); if (i < w) break; }
      for (i = 0; i < w; i++) for (var j = 0; j < d; j++) own[(x + i) + ',' + (y - j)] = 1;
      var up = '', dn = '', o: any = w < 2 ? { v: 1 } : {}, s;
      for (i = 0; i < w; i++) { up += '.dl.dcls.tkb'.charAt((hash(x + i, y, sd + 5) * 12) | 0); dn += street ? '.WDwV.PwI.DB'.charAt((hash(x + i, y, sd + 6) * 12) | 0) : '.'; }
      if (street && w > 3 && k > 0.45) { s = (hash(x, y, sd + 7) * 5) | 0; o.shops = [[w > 5 ? 1 : 0, w > 5 ? 5 : w, ['BAKE', 'TAPES', 'KEYS', 'PAWN', ''][s], [RED, BLU, GRN, PNK, BLU][s], s]]; }
      out.push([x, w, y, y - d + 1, roofs[(hash(x, y, sd + 8) * 7) | 0], walls[(hash(x, y, sd + 9) * 7) | 0], up, dn, o]);
    }
    return out.sort(function (a, b) { return a[2] - b[2]; });
  }
  function paintStreet(R, g, room, c) {
    var X1 = room.w * T, Y1 = room.h * T, lots = lotsOf(room), sd = room.seed || 0, x, y, i, h, ch, L, Q;
    c.puddles = []; c.vents = []; c.smoke = []; c.dryers = []; c.tv = []; c.clock = null;
    R(0, 0, X1, Y1, TAR[0]);
    for (i = 0; i < lots.length; i++) {
      L = lots[i]; house(R, L, c); h = hash(L[0], L[2], sd + 10); x = L[0] * T; y = L[3] * T;
      if (L[2] - L[3] < 3 || L[1] < 2) continue;
      if (h < 0.4) stack(R, x + 5 + ((h * 40) | 0), y + 6, 1 + ((h * 7) | 0), c, h < 0.2 ? 1 : 0);
      if (L[1] > 3) { if (h > 0.6) skylight(R, x + 30, y + 16, 20, 12, h > 0.8 ? 1 : 0); else if (h > 0.25) dormer(R, ROOF[L[4]] || SLA, x + 34, y + 14, 'dlc'.charAt((h * 30 | 0) % 3)); else aerial(R, x + 44, y + 6); }
      if (L[1] > 4 && h > 0.86) washing(R, x + 14, y + 22, 44);
    }
    function where(set) { return function (tx, ty) { return set.indexOf(at(room, tx, ty)) >= 0; }; }
    blocks(onTiles(R, where(',')), 0, 0, X1, Y1, SLB, [11, 13, 10], 15, 27, 3 + sd % 5);
    Q = onTiles(R, where('.')); setts(Q, 0, 0, X1, Y1, SET, 9 + sd % 5);
    Q = onTiles(R, where('.,'));
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      ch = at(room, x, y); if (ch === '#') continue;
      h = hash(x, y, sd + 11);
      if (h < 0.1) puddle(Q, (h * 40) | 0, x * T - 6, y * T + 4, c); else if (h > 0.96) manhole(Q, x * T, y * T + 3, c); else if (h > 0.92) grate(Q, x * T + 1, y * T + 8); else if (h > 0.8) crack(Q, x * T + 3, y * T + 3, 7, '#3A3846', x + y); else if (h > 0.7) leaf(Q, x * T + 4, y * T + 9, x + y);
      if (at(room, x, y - 1) === '#') R(x * T, y * T, T, 2, '#1C1A24');
      if (at(room, x - 1, y) === '#') R(x * T, y * T, 2, T, '#1C1A24');
    }
  }
  KK.kind('wexcity', { interactive: function () { return false; }, floor: true, draw: function (g, e, d) {
    var room = roomOf(d); if (!room || !room.grid) return;
    var c = A.roomPaint(room, paintStreet); animCity(g, A.drawPaint(g, e, d, c), d.S, { now: d.now, api: null, room: room }, c);
  } });

  NEU.lookCity = { props: PROP, light: LIGHT, paint: paintCity };
})();
