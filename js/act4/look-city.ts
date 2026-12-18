/* look-city.js — the city at night (rooms-d.js, room d_city; the
   cityprop kind is shared with the wex_city rooms).
   ───────────────────────────────────────────────────────────────────
   Rain, wet stone, warm windows, two colours of neon. One light, from
   the top left; every ramp hue-shifts (cool shadow, warm light).
     cityfloor  one per room at (0,0): the whole district baked once at
                1 px per world unit — road, pavement, setts, the canal,
                the platform, facades two storeys tall, roofs, the lamp
                pools and their wet streaks. Per frame: one blit plus a
                few canal glints.
     cityprop   street furniture, foot-anchored and sorted like the
                player. `v` picks the look; missing art is a magenta box.
                A prop with `run` or `lines` is pressable (it talks like
                an npc). Each one carries its own shadow and light, so it
                reads on the flat wex_city tiles too.
     cityfx     one per room on the bottom row (roomSpan): the baked
                night shade with lamp cut-outs, then the rain.
   Reduced motion: no rain, no flicker, every overlay on its rest frame. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, A = NEU.roomArt;
  if (!KK || !A) return;

  var T = 16, sprite = A.sprite, blit = A.blit, blob = A.blob, hash = A.hash, W = A.W, roomOf = A.roomOf;
  function Lk() { return NEU.engineLook; }
  function still() { return A.still(); }
  function has(id) { return !!(NEU.save && NEU.save.has && NEU.save.has(id)); }

  /* ── palette: P.hueRamp ramps, dark → light ─────────────────────── */
  var AS = ['#0A0A0D', '#131318', '#1B1A24', '#27242F', '#332E38'];   /* asphalt */
  var PV = ['#111113', '#1B1B20', '#27262E', '#35323B', '#423E47'];   /* pavement */
  var CB = ['#100E0F', '#221C1C', '#332C28', '#433F37', '#524C44'];   /* setts */
  var BR = ['#120D11', '#26181F', '#3B2127', '#4B2F2F', '#5A463F'];   /* brick */
  var PL = ['#131316', '#212229', '#2E343D', '#3E494E', '#4F5D5F'];   /* plaster */
  var TM = ['#0E0B0C', '#1E1714', '#2E221C', '#3E2E24', '#4E3C2E'];   /* timber */
  var RF = ['#070708', '#111117', '#201E28', '#2F2A36'];              /* roofs (raised RF[2]/RF[3], #070708 gaps) */
  var DK = ['#1A1720', '#24202A', '#2E2A34', '#3A3542'];              /* roof deck */
  var CN = ['#08080D', '#121623', '#1B293C', '#29414F', '#3A595F'];   /* canal */
  var PK = ['#0B0E0F', '#141E1D', '#1C2E28', '#273B2F', '#344735'];   /* park */
  var WN = ['#772E22', '#BB5C21', '#EEA82F', '#E7DA79', '#EAEAB8'];   /* lit window */
  var NP = ['#762079', '#D318AF', '#EB51AC', '#E8A6BE'];              /* neon pink */
  var NC = ['#224A77', '#1E99D0', '#5BDBE8', '#B0E8E1'];              /* neon cyan */
  var AW = ['#2E1925', '#532431', '#743332', '#8A5E4C'];              /* awning red */
  var AG = ['#151C1E', '#223A39', '#315449', '#466854'];              /* awning green */
  var YL = ['#4A3E1A', '#7A6A26', '#A08C34'];                         /* worn paint */
  var WD = ['#2A1C16', '#4A3426', '#6A4A32', '#8A6444'];              /* wood */
  var IRON = '#15141B', IRON_HI = '#3A3848', GLASS = '#0C0F18', GLASS_HI = '#1A2236';
  var CREAM = '#A89A80';

  /* ── the grid ───────────────────────────────────────────────────── */
  var SOLID_BUILT = '#';
  function at(room, x, y) {
    var r = room.grid[y];
    return r && x >= 0 && x < r.length ? r.charAt(x) : '#';
  }
  function built(room, x, y) { return SOLID_BUILT.indexOf(at(room, x, y)) >= 0; }
  function areaId(room, x, y) {
    var a = room.areas || [];
    for (var i = 0; i < a.length; i++) if (x >= a[i].x0 && x <= a[i].x1 && y >= a[i].y0 && y <= a[i].y1) return a[i].id;
    return '';
  }
  /* each run of facade picks its material from its block, not its cell */
  function material(room, x, y) {
    var id = areaId(room, x, y + 1);
    if (id === 'd_cafe') return 'cafe';
    if (id === 'd_station') return 'plaster';
    if (id === 'd_yard') return 'timber';
    var k = hash(Math.floor((x + 1) / 4), y >> 2, 41);
    return k < 0.48 ? 'brick' : k < 0.82 ? 'plaster' : 'timber';
  }
  var MAT = { brick: BR, plaster: PL, timber: TM, cafe: PL };

  /* ── Round-2 module-level lookup tables (zero per-frame allocations) ─ */
  var WISP_DX = [0, 0, 1, 1, 0, -1, -1, 0];
  var WISP_A  = [0.08, 0.16, 0.22, 0.2, 0.16, 0.12, 0.08, 0.04];
  var FEATHER_DX = [0, 1, 1, 0, -1, -1];
  var POOL_ROWS = [6, 13, 18, 21, 22, 21, 18, 13, 6];
  var BLDG = ['shop3', 'shop2door', 'tenement', 'boarded', 'stairentry'];
  var BLDG_WORDS = ['PAWN', 'KEYS', 'TAPES', 'BAKE'];
  var WIN_LIFE = ['curtain', 'plant', 'cat', 'screen', 'lamp', 'pink', 'tolet'];
  var ROOF_MAT = ['tar', 'tin', 'slate', 'copper'];
  var YARD_SLABS: any[] = [
    [65 * T + 1, 15 * T + 1, 44, 34, '#24242C'], [68 * T - 2, 15 * T + 1, 52, 34, '#202028'],
    [71 * T + 2, 15 * T + 1, 48, 34, '#25252E'], [65 * T + 1, 17 * T + 3, 58, 38, '#1F1F27'],
    [69 * T - 3, 17 * T + 3, 46, 38, '#26262F'], [72 * T - 4, 17 * T + 3, 56, 40, '#22222A'],
    [75 * T + 4, 17 * T + 3, 42, 42, '#25252D'], [65 * T + 1, 19 * T + 9, 48, 44, '#23232B'],
    [68 * T + 1, 19 * T + 9, 62, 42, '#1E1E26'], [72 * T - 1, 19 * T + 11, 52, 44, '#26262E'],
    [75 * T + 3, 20 * T + 1, 44, 44, '#212129'], [65 * T + 1, 22 * T + 6, 56, 48, '#202028'],
    [68 * T + 9, 22 * T + 4, 58, 48, '#25252D'], [72 * T + 4, 22 * T + 8, 54, 46, '#1F1F27'],
    [75 * T + 10, 22 * T + 12, 36, 42, '#24242C']
  ];
  var TREE_KIND: any = {
    '68,3': 'lime', '77,4': 'poplar', '67,10': 'willow', '77,10': 'deadkite', '16,37': 'alder'
  };
  var CAT_COAT: any = {
    12: { B: '#3A3542', K: '#17131F', hi: '#4E4858', bib: '#E8E0C8', eye: '#FFB84A' },
    42: { B: '#B8642E', K: '#5A2C12', hi: '#D88246', bib: '#F2DEC0', eye: '#7CE878' },
    16: { B: '#262430', K: '#100E18', hi: '#3C3A4A', bib: '#F4F0E4', eye: '#FFE068', tux: 1 },
    74: { B: '#646A74', K: '#2A2E36', hi: '#8A929E', bib: '#C8CED6', eye: '#A4D868', tabby: 1 },
    52: { B: '#EAE2D2', K: '#38302A', hi: '#FFFFFF', bib: '#FFFFFF', eye: '#FFB84A', calico: 1 },
    30: { B: '#DDD8CE', K: '#7C7872', hi: '#FFFFFF', bib: '#FFFFFF', eye: '#68B8E8', darkEar: 1 },
    49: { B: '#524B48', K: '#242020', hi: '#706864', bib: '#C8BEB0', eye: '#FFB84A', cap: 1, oneEye: 1 }
  };
  var PIGEON_POS: any[] = [
    [[-9, 1, 0], [-1, -3, 1], [6, 1, 0]],                                /* flock 0 */
    [[-8, -2, 1], [-1, 1, 0], [5, -1, 0], [16, 2, 1]],                   /* flock 1 (straggler 10px away!) */
    [[-7, 0, 0], [2, -3, 1], [7, 2, 0]]                                  /* flock 2 */
  ];
  var SAG = [0, 1, 2, 3, 4, 5, 5, 6, 6, 6, 5, 5, 4, 3, 2, 1, 0];
  var BULB_STRINGS: any = {
    '27,9':  { cols: [AW[2], AG[2], NC[1], WN[2]], dead: 1, extra: 1 },
    '33,9':  { cols: [NC[1], AW[2], WN[2], AG[2]], dead: 3, extra: 0 },
    '49,5':  { cols: [AG[2], NP[2], AW[2], NC[1]], dead: 2, extra: 0 },
    '54,5':  { cols: [WN[2], AW[2], AG[2], NP[2]], dead: 0, extra: 0 },
    '8,7':   { cols: [NP[2], NC[1], WN[2], AW[2]], dead: 4, extra: 0 },
    '70,16': { cols: [AW[2], WN[2], NC[1], AG[2]], dead: 2, extra: 0 }
  };
  var FOUNTAIN_KERB: any[] = [
    [-34, -4, 7, 3, 4], [-32, -11, 7, 3, 3], [-25, -17, 8, 3, 4], [-15, -21, 9, 3, 3],
    [-4, -22, 8, 3, 4], [7, -21, 9, 3, 3], [18, -17, 7, 3, 4], [26, -12, 7, 3, 1], /* sunk stone */
    [32, -5, 6, 3, 3], [32, 3, 7, 3, 3], [26, 10, 8, 3, 2], [17, 16, 8, 3, 3],
    /* 1 stone missing SE */ [-2, 20, 9, 3, 3], [-13, 19, 8, 3, 4], [-22, 15, 8, 3, 2],
    [-29, 9, 7, 3, 3], [-33, 2, 6, 3, 4], [-10, -21, 6, 3, 5], /* cracked stone (tone=5) */
    [22, 13, 6, 2, 2], [-27, -14, 5, 2, 3] /* 2nd stone missing SW */
  ];
  var CHALK_DABS: any[] = [
    [9, 0, 2, 1, '#C4C0D4'], [10, 2, 2, 1, '#C4C0D4'], [8, 4, 2, 1, '#B4B0C4'], [5, 5, 3, 1, '#C4C0D4'],
    [2, 6, 2, 1, '#A8A4B8'], [-1, 6, 3, 1, '#C4C0D4'], /* SW smudged gap */ [-7, 4, 2, 1, '#8A8698'],
    [-9, 3, 2, 1, '#C4C0D4'], [-11, 1, 2, 1, '#C4C0D4'], [-11, -1, 2, 1, '#B4B0C4'], [-10, -3, 2, 1, '#C4C0D4'],
    [-8, -5, 3, 1, '#C4C0D4'], [-5, -6, 3, 1, '#B4B0C4'], [-1, -6, 3, 1, '#C4C0D4'], [3, -6, 3, 1, '#C4C0D4'],
    [7, -5, 2, 1, '#C4C0D4'], [9, -3, 2, 1, '#B4B0C4'], [10, -1, 2, 1, '#C4C0D4'],
    /* hurried start/stop overlap on east rim + inner faint double-pass */
    [11, 1, 2, 1, '#EAE6F4'], [10, 3, 2, 1, '#D8D4E8'], [7, 5, 2, 1, '#8A8698'],
    [7, -2, 2, 1, '#8A8698'], [4, -4, 2, 1, '#8A8698'], [0, -5, 2, 1, '#8A8698'],
    [-4, -4, 2, 1, '#8A8698'], [-8, -2, 2, 1, '#8A8698'], [-8, 1, 2, 1, '#8A8698'],
    [-5, 4, 2, 1, '#8A8698'], [1, 4, 2, 1, '#8A8698'], [6, 3, 2, 1, '#8A8698']
  ];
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
    '1': ['.1.', '11.', '.1.', '.1.', '111'], '2': ['111.', '...1', '.11.', '1...', '1111'],
    ' ': ['..', '..', '..', '..', '..']
  };
  function glyphs(R, rows, x, y, col) {
    if (!rows) return;
    for (var r = 0; r < rows.length; r++) for (var i = 0; i < rows[r].length; i++) if (rows[r].charAt(i) === '1') R(x + i, y + r, 1, 1, col);
  }
  function word(R, w, x, y, col, halo?) {
    var cur = x, i, rows;
    if (halo) {
      for (i = 0; i < w.length; i++) {
        rows = GL[w.charAt(i)];
        if (!rows) continue;
        glyphs(R, rows, cur - 1, y, halo); glyphs(R, rows, cur + 1, y, halo); glyphs(R, rows, cur, y + 1, halo);
        cur += rows[0].length + 1;
      }
      cur = x;
    }
    for (i = 0; i < w.length; i++) {
      rows = GL[w.charAt(i)];
      if (!rows) continue;
      glyphs(R, rows, cur, y, col);
      cur += rows[0].length + 1;
    }
  }
  function lampKind(x, y) {
    if ((x < 20 && y >= 13 && y < 27) || (x >= 20 && x < 40 && y >= 27)) return 'cobra';
    if ((x >= 40 && x < 64 && y >= 13 && y < 27) || (x < 20 && y >= 27) || (x >= 64 && y < 13)) return 'lantern';
    if (x >= 40 && y >= 27) return 'twin';
    return 'bracket';
  }
  function bldgProg(bucket, gy) {
    return BLDG[(hash(bucket, gy, 71) * 5) | 0];
  }

  /* ── ground cells ───────────────────────────────────────────────── */
  function asphalt(R, room, x, y, X, Y, c) {
    R(X, Y, T, T, AS[2]);
    if (hash(x >> 1, y >> 1, 11) < 0.32) R(X + ((x & 1) ? 0 : 5), Y + ((y & 1) ? 0 : 4), 11, 12, AS[1]);
    for (var k = 0; k < 3; k++) {
      var h = hash(x, y, 20 + k);
      if (h < 0.72) { var cx = X + ((h * 97) | 0) % 13, cy = Y + ((h * 331) | 0) % 14; R(cx, cy, 2, 1, AS[3]); R(cx + 1, cy + 1, 1, 1, AS[1]); }
    }
    /* occasional hairline asphalt crack */
    var cr = hash(x, y, 17);
    if (cr > 0.78) {
      var crx = X + 3 + ((cr * 40) | 0) % 6, cry = Y + 3 + ((cr * 29) | 0) % 7;
      R(crx, cry, 4, 1, AS[0]); R(crx + 3, cry + 1, 3, 1, AS[0]); R(crx + 5, cry + 2, 2, 1, AS[1]);
    }
    /* the centre line & subtle darkened wet tire-track bands along driving lanes */
    var up = 0, dn = 0;
    while (at(room, x, y - up - 1) === '.' && up < 8) up++;
    while (at(room, x, y + dn + 1) === '.' && dn < 8) dn++;
    var n = up + dn + 1;
    if (n >= 3) {
      if (up === 0) R(X, Y + 8, T, 3, AS[1]);
      if (dn === 0) R(X, Y + 5, T, 3, AS[1]);
    }
    var midRow = n >= 3 && ((!(n & 1) && up === n / 2) || ((n & 1) && up === (n - 1) / 2));
    var above = at(room, x, y - 1);
    var kerb = above !== '.' && above !== 'z' && above !== '#';
    /* hash-spaced cast-iron manhole cover venting gentle steam (never clustered) */
    var mh = hash(x, y, 18) > 0.85 && hash(x - 1, y, 18) <= 0.85 && hash(x - 2, y, 18) <= 0.85;
    if (midRow && mh && at(room, x, y) === '.') {
      blob(R, X + 8, Y + 8, 5, 4, AS[0]);
      blob(R, X + 8, Y + 8, 4, 3, '#22222C');
      R(X + 6, Y + 7, 4, 1, IRON_HI); R(X + 6, Y + 9, 4, 1, AS[0]); R(X + 7, Y + 6, 2, 1, AS[0]);
      if (c && c.vents) c.vents.push(X + 8, Y + 7);
    } else {
      var p = hash(x, y, 7);
      if (p > 0.78) {                                 /* organic reflective puddle holding sky & windows */
        var px = X + 1 + ((p * 50) | 0) % 4, py = Y + 4 + ((p * 70) | 0) % 5, pw = 8 + ((p * 37) | 0) % 4;
        R(px + 1, py, pw - 2, 1, AS[0]); R(px, py + 1, pw, 3, '#131A2A'); R(px + 1, py + 4, pw - 2, 1, '#131A2A');
        R(px + 2, py + 1, pw - 4, 1, '#24314C'); R(px + 3, py + 3, pw - 6, 1, '#1C263C');
        if (c && c.puddles) c.puddles.push(px + 1, py + 1, pw - 2, 0);
      }
    }
    if (midRow && (x & 1)) {
      var ly = !(n & 1) ? Y : Y + 7;
      R(X + 2, ly, 10, 1, YL[1]);
      if (hash(x, y, 27) > 0.45) R(X + 4, ly, 3, 1, YL[2]);
    }
    /* faded cream stop-bar one tile west of the zebra crossing */
    if (at(room, x + 1, y) === 'z' && at(room, x, y) === '.') {
      R(X + 11, Y + 1, 3, 14, '#6E6A60'); R(X + 11, Y + 1, 1, 14, '#8A857A');
      if (hash(x, y, 24) < 0.6) R(X + 12, Y + 6, 2, 2, AS[2]);
    }
    if (kerb) {
      R(X, Y, T, 2, AS[0]);                           /* under the kerb */
      if (hash(x, y, 22) > 0.82 && hash(x - 1, y, 22) <= 0.82) { /* hash-spaced kerbside drainage grate */
        R(X + 3, Y + 1, 10, 4, '#08090D');
        R(X + 3, Y + 1, 10, 1, IRON_HI);
        for (var gx = 4; gx < 13; gx += 2) R(X + gx, Y + 2, 1, 3, '#2A2C38');
      } else if (hash(x, y, 28) > 0.58) {             /* damp fallen leaves tucked against the kerb */
        var lx = X + 2 + ((hash(x, y, 29) * 11) | 0);
        R(lx, Y + 2, 2, 1, (x & 1) ? '#5A3A28' : '#3C462A');
        R(lx + 1, Y + 3, 1, 1, '#442C22');
      }
    }
  }
  function zebra(R, room, x, y, X, Y, c) {
    asphalt(R, room, x, y, X, Y, c);
    var l = at(room, x - 1, y) === 'z' ? 0 : 1, r = at(room, x + 1, y) === 'z' ? 0 : 1;
    for (var sy = 2; sy < 16; sy += 6) {
      R(X + l, Y + sy, T - l - r, 3, '#6E6A60'); R(X + l, Y + sy, T - l - r, 1, '#8A857A');
      var h = hash(x, y * 3 + sy, 5);
      if (h < 0.5) R(X + 2 + ((h * 40) | 0) % 10, Y + sy + 1, 2, 1, AS[2]);          /* worn */
    }
  }
  function pavement(R, room, x, y, X, Y, c) {
    var aid = areaId(room, x, y);
    /* d_yard: poured industrial concrete base (irregular YARD_SLABS + skids + chalk VAN painted in decals()) */
    if (aid === 'd_yard') {
      R(X, Y, T, T, '#22222A');
      var yh = hash(x, y, 31);
      if (yh < 0.28) R(X + 3, Y + 4, 6, 4, '#1B1B22');
      else if (yh > 0.78) R(X + 4, Y + 3, 4, 1, '#30303A');
      return;
    }
    R(X, Y, T, T, PV[2]);
    for (var sy = 0; sy < 16; sy += 8) {
      var row = y * 2 + (sy >> 3), off = (row & 1) * 4, k;
      for (k = -1; k < 3; k++) {
        var sx = X + off + k * 8, h = hash(x * 3 + k, row, 3);
        var a = Math.max(sx, X), b = Math.min(sx + 8, X + T);
        if (b <= a) continue;
        if (h < 0.18) R(a, Y + sy, b - a, 7, PV[1]);
        else if (h > 0.84) R(a, Y + sy, b - a, 7, PV[3]);
        if (sx + 7 >= X && sx + 7 < X + T) R(sx + 7, Y + sy, 1, 8, PV[1]);
        if (h > 0.4 && sx >= X) R(sx, Y + sy, 3, 1, PV[3]);                            /* lit top-left lip */
      }
      R(X, Y + sy + 7, T, 1, PV[1]);
    }
    /* d_garden: mossy stepping stones inset down the pocket-park cross-path */
    if (aid === 'd_garden') {
      R(X + 2, Y + 2, 12, 12, PV[1]);
      R(X + 3, Y + 3, 10, 10, PV[3]); R(X + 3, Y + 3, 10, 1, PV[4]);
      R(X + 2, Y + 12, 3, 2, PK[2]); R(X + 12, Y + 2, 2, 3, PK[2]);
    }
    var ph = hash(x, y, 14);
    if (aid !== 'd_garden' && ph > 0.94 && !built(room, x, y - 1)) {        /* recessed iron utility access hatch */
      R(X + 4, Y + 4, 8, 7, PV[0]); R(X + 5, Y + 5, 6, 5, '#252630');
      R(X + 5, Y + 5, 6, 1, IRON_HI); R(X + 6, Y + 7, 4, 1, PV[0]); R(X + 6, Y + 9, 4, 1, PV[0]);
    } else if (ph < 0.14) {                           /* subtle slab crack + tiny weed/moss speck */
      R(X + 3, Y + 2, 1, 3, PV[0]); R(X + 4, Y + 4, 3, 1, PV[0]);
      if (ph < 0.06) R(X + 4, Y + 3, 2, 1, PK[3]);
    } else if (ph > 0.78 && ph <= 0.87) {             /* small wet pavement puddle */
      var px = X + 3 + ((ph * 31) | 0) % 4, py = Y + 5 + ((ph * 43) | 0) % 4;
      R(px + 1, py, 6, 1, PV[0]); R(px, py + 1, 8, 2, '#1A2030'); R(px + 2, py + 1, 4, 1, '#2B3650');
      if (c && c.puddles) c.puddles.push(px + 1, py + 1, 6, 1);
    } else if (ph > 0.56 && ph < 0.66) {              /* stray fallen wet leaf */
      R(X + 5 + ((ph * 53) | 0) % 7, Y + 3 + ((ph * 71) | 0) % 8, 2, 1, (x + y) & 1 ? '#5E3D2A' : '#4E3624');
    }
    var below = at(room, x, y + 1);
    if (below === '.' || below === 'z') { R(X, Y + 13, T, 1, PV[4]); R(X, Y + 14, T, 2, PV[1]); }       /* kerb */
    if (below === 'w') {
      R(X, Y + 12, T, 1, PV[4]); R(X, Y + 13, T, 2, PV[3]); R(X, Y + 15, T, 1, PV[0]);  /* quay coping */
      if ((x % 4) === 1) { R(X + 6, Y + 13, 3, 2, IRON); R(X + 7, Y + 13, 1, 1, IRON_HI); } /* iron mooring ring */
    }
    if (below === 'r') { R(X, Y + 12, T, 4, PV[1]); }
  }
  function setts(R, room, x, y, X, Y, pal, c?) {
    R(X, Y, T, T, pal[0]);
    /* worn paler market-footfall corridor through d_dealers (south mouth -> main stall) */
    var footfall = (x >= 28 && x <= 31 && y >= 5 && y <= 11);
    for (var r = 0; r < 4; r++) {
      var off = ((y * 4 + r) & 1) * 2;
      for (var c2 = -1; c2 < 4; c2++) {
        var sx = X + c2 * 4 + off, a = Math.max(sx, X), b = Math.min(sx + 3, X + T);
        if (b <= a) continue;
        var h = hash(x * 4 + c2, y * 4 + r, 9);
        var tone = footfall ? (h < 0.35 ? pal[2] : pal[3]) : (h < 0.45 ? pal[1] : h > 0.9 ? pal[3] : pal[2]);
        R(a, Y + r * 4, b - a, 3, tone);
        if (h > (footfall ? 0.52 : 0.62) && sx >= X) R(sx, Y + r * 4, 1, 1, pal[h > 0.92 ? 4 : 3]);
      }
    }
    var sh = hash(x, y, 19);
    if (sh > 0.91 && at(room, x, y) === '=') {        /* shallow wet puddle in worn setts */
      R(X + 3, Y + 6, 9, 3, '#151A26'); R(X + 4, Y + 7, 6, 1, '#26324A');
      if (c && c.puddles) c.puddles.push(X + 4, Y + 7, 7, 1);
    } else if (sh < 0.08 && at(room, x, y) === '=') { /* damp moss / fallen leaf in cobble seams */
      R(X + 4, Y + 8, 2, 1, PK[3]); R(X + 10, Y + 12, 2, 1, '#5A3A28');
    }
  }
  function grass(R, room, x, y, X, Y) {
    R(X, Y, T, T, PK[2]);
    if (hash(x, y, 31) < 0.42) blob(R, X + 8, Y + 8, 6, 5, PK[1]);
    for (var k = 0; k < 9; k++) {
      var h = hash(x, y, 30 + k), bx = X + ((h * 113) | 0) % 15, by = Y + ((h * 271) | 0) % 14;
      if (k < 5) { R(bx, by, 1, 2, PK[3]); R(bx, by, 1, 1, PK[4]); }
      else if (k < 7) { R(bx, by, 2, 2, PK[3]); R(bx, by, 1, 1, PK[4]); } /* clover/fern tuft */
      else R(bx, by, 2, 1, PK[1]);
    }
    var fl = hash(x, y, 39);
    if (fl > 0.68) {
      R(X + 4 + ((fl * 40) | 0) % 8, Y + 4 + ((fl * 29) | 0) % 8, 1, 1, fl > 0.86 ? '#B892FF' : '#9FB8D8');
    }
    if (at(room, x, y - 1) === '#') R(X, Y, T, 2, PK[0]);
    /* weathered beveled limestone garden kerbing & wrought-iron hairpin hoop accents along paths */
    var pN = at(room, x, y - 1) === ',', pS = at(room, x, y + 1) === ',', pW = at(room, x - 1, y) === ',', pE = at(room, x + 1, y) === ',';
    if (pN) { R(X, Y, T, 2, PV[3]); R(X, Y, T, 1, PV[4]); R(X, Y + 2, T, 1, PK[0]); }
    if (pS) { R(X, Y + 14, T, 2, PV[2]); R(X, Y + 14, T, 1, PV[4]); R(X, Y + 15, T, 1, PV[0]); }
    if (pW) { R(X, Y, 2, T, PV[3]); R(X, Y, 1, T, PV[4]); }
    if (pE) { R(X + 14, Y, 2, T, PV[2]); R(X + 15, Y, 1, T, PV[0]); }
    /* wrought-iron hairpin corner hoop fence at lawn bed corners */
    if ((pN || pS) && (pW || pE)) {
      var hx = pW ? X + 2 : X + 9, hy = pN ? Y + 2 : Y + 10;
      R(hx, hy, 5, 1, IRON_HI); R(hx, hy + 1, 1, 3, IRON); R(hx + 4, hy + 1, 1, 3, IRON);
    }
    /* 1-2px grass tufts spilling organically onto adjacent garden paving */
    if (pN) { R(X + 3, Y - 1, 2, 1, PK[3]); R(X + 11, Y - 2, 1, 2, PK[2]); }
    if (pS) { R(X + 5, Y + 16, 2, 1, PK[3]); R(X + 12, Y + 16, 1, 2, PK[2]); }
    if (pW) { R(X - 1, Y + 4, 1, 2, PK[3]); R(X - 2, Y + 11, 2, 1, PK[2]); }
    if (pE) { R(X + 16, Y + 6, 2, 1, PK[3]); R(X + 16, Y + 12, 1, 2, PK[2]); }
  }
  function deck(R, room, x, y, X, Y) {
    R(X, Y, T, T, DK[1]);
    if (!(y % 2)) R(X, Y, T, 1, DK[0]);
    if (!(x % 3)) R(X, Y, 1, T, DK[0]);
    /* tarred roof-seam repair patches */
    var th = hash(x, y, 54);
    if (th > 0.72) { R(X + 2, Y + 4, 11, 5, '#131018'); R(X + 3, Y + 5, 9, 3, '#1C1824'); }
    for (var k = 0; k < 4; k++) {
      var h = hash(x, y, 50 + k);
      R(X + ((h * 89) | 0) % 15, Y + ((h * 199) | 0) % 15, 1, 1, k & 1 ? DK[2] : DK[0]);
    }
    if (hash(x, y, 57) > 0.85) { R(X + 4, Y + 7, 7, 3, DK[0]); R(X + 5, Y + 8, 3, 1, '#2A3448'); }   /* standing water */
    /* 2 baked frosted-glass apartment skylights glowing softly amber from below */
    if ((x === 5 && y === 4) || (x === 14 && y === 7)) {
      R(X + 1, Y + 2, 14, 12, IRON); R(X + 2, Y + 3, 12, 10, WN[0]);
      R(X + 3, Y + 4, 10, 8, WN[1]); R(X + 3, Y + 4, 4, 3, WN[2]);
      R(X + 7, Y + 3, 1, 10, IRON); R(X + 2, Y + 7, 12, 1, IRON); R(X + 1, Y + 2, 14, 1, IRON_HI);
    }
    /* galvanized silver HVAC duct runs connecting across the roof toward chimneys */
    if ((y === 5 && x >= 3 && x <= 11) || (x === 12 && y === 4)) {
      R(X, Y + 6, T, 5, '#2A303A'); R(X, Y + 6, T, 1, '#586474'); R(X, Y + 10, T, 1, '#14171D');
      R(X + 7, Y + 6, 1, 5, '#181C24'); R(X + 8, Y + 6, 1, 5, '#4A5464');
    }
    /* perimeter iron safety railing along south/east roof edges + white pigeon chalk splatters */
    if (y === 11 && at(room, x, y + 1) === '#') {
      R(X, Y + 12, T, 1, IRON_HI); R(X, Y + 14, T, 2, IRON);
      R(X + 2, Y + 10, 1, 6, IRON_HI); R(X + 10, Y + 10, 1, 6, IRON_HI);
      if (hash(x, y, 58) > 0.45) { R(X + 5, Y + 10, 2, 1, '#C8C6BE'); R(X + 12, Y + 11, 1, 1, '#A4A29A'); }
    }
    if (x === 18 && at(room, x + 1, y) === '#') {
      R(X + 13, Y, 1, T, IRON_HI); R(X + 14, Y, 2, T, IRON);
      R(X + 12, Y + 4, 3, 1, IRON_HI); R(X + 12, Y + 12, 3, 1, IRON_HI);
    }
  }
  function stairs(R, room, x, y, X, Y) {
    R(X, Y, T, T, RF[0]);
    for (var k = 0; k < 4; k++) { R(X + 1, Y + k * 4, 14, 2, PL[2]); R(X + 1, Y + k * 4, 14, 1, PL[3]); }
    R(X, Y, 1, T, PL[1]); R(X + 15, Y, 1, T, IRON);
  }
  function water(R, room, x, y, X, Y) {
    R(X, Y, T, T, CN[1]);
    var above = at(room, x, y - 1), below = at(room, x, y + 1);
    if (above !== 'w' && above !== 'b') { R(X, Y, T, 3, CN[0]); R(X, Y + 3, T, 1, CN[2]); }  /* the quay's shadow, its reflected lip */
    /* 4px dark arch shadow cast under BOTH edges of the stone canal bridge */
    if (at(room, x + 1, y) === 'b') { R(X + 12, Y, 4, T, CN[0]); }
    if (at(room, x - 1, y) === 'b') { R(X, Y, 4, T, CN[0]); }
    for (var k = 0; k < 3; k++) {
      var h = hash(x, y, 60 + k), rx = X + ((h * 61) | 0) % 11, ry = Y + 5 + k * 3;
      R(rx, ry, 4 + (k & 1), 1, CN[2]);
      if (h > 0.6) R(rx + 1, ry, 2, 1, CN[3]);
    }
    if (below !== 'w' && below !== 'b') {                                                /* the far quay wall, facing us */
      R(X, Y + 10, T, 6, PV[1]); R(X, Y + 10, T, 1, PV[3]);
      for (var j = (y & 1) * 4; j < 16; j += 8) R(X + j, Y + 11, 1, 5, PV[0]);
      R(X, Y + 13, T, 1, PV[0]);
      if (hash(x, y, 64) > 0.45) { R(X + 2, Y + 14, 5, 2, PK[1]); R(X + 3, Y + 14, 3, 1, PK[2]); } /* wet moss waterline */
    }
  }
  function bridge(R, room, x, y, X, Y) {
    setts(R, room, x, y, X, Y, CB);
    var endN = at(room, x, y - 1) !== 'b', endS = at(room, x, y + 1) !== 'b';
    if (at(room, x - 1, y) === 'w') {
      R(X, Y, 3, T, PV[3]); R(X, Y, 1, T, PV[4]); R(X + 3, Y, 1, T, CB[0]);
      R(X, Y + 2, 3, 2, PV[4]); R(X, Y + 10, 3, 2, PV[4]); /* stone parapet posts */
      R(X + 1, Y + 5, 1, 4, PV[1]);                        /* recessed baluster shadow */
      if (endN) { R(X, Y, 5, 5, PV[3]); R(X, Y, 5, 2, PV[4]); R(X + 4, Y, 1, 5, PV[0]); } /* chunky stone corner pier */
      if (endS) { R(X, Y + 11, 5, 5, PV[3]); R(X, Y + 11, 5, 2, PV[4]); R(X + 4, Y + 11, 1, 5, PV[0]); }
    }
    if (at(room, x + 1, y) === 'w') {
      R(X + 13, Y, 3, T, PV[2]); R(X + 15, Y, 1, T, PV[0]);
      R(X + 13, Y + 2, 2, 2, PV[3]); R(X + 13, Y + 10, 2, 2, PV[3]);
      R(X + 14, Y + 5, 1, 4, PV[0]);
      if (endN) { R(X + 11, Y, 5, 5, PV[2]); R(X + 11, Y, 5, 2, PV[3]); R(X + 15, Y, 1, 5, PV[0]); }
      if (endS) { R(X + 11, Y + 11, 5, 5, PV[2]); R(X + 11, Y + 11, 5, 2, PV[3]); R(X + 15, Y + 11, 1, 5, PV[0]); }
    }
  }
  function rails(R, room, x, y, X, Y, c) {
    R(X, Y, T, T, '#17151A');
    for (var k = 0; k < 6; k++) {
      var h = hash(x, y, 70 + k);
      R(X + ((h * 89) | 0) % 15, Y + ((h * 199) | 0) % 15, 2, 1, k & 1 ? '#221F26' : '#0E0D11');
    }
    /* concrete platform overhang shadow + recessed drainage alcoves along top railbed */
    if (at(room, x, y - 1) === '_') {
      R(X, Y, T, 3, '#09090D');
      if (x % 5 === 1) { R(X + 4, Y, 8, 3, '#050508'); R(X + 5, Y + 1, 6, 1, '#1A1C24'); }
    }
    var up = 0;
    while (at(room, x, y - up - 1) === 'r' && up < 4) up++;
    if (up === 1) {
      /* east track end: railway dwarf-signal post at (62, 36) */
      if (x === 62) {
        R(X + 8, Y + 4, 6, 9, IRON); R(X + 9, Y + 5, 4, 7, '#1E202B'); R(X + 8, Y + 4, 6, 1, IRON_HI);
        R(X + 10, Y + 6, 2, 2, '#6E1E24'); R(X + 10, Y + 9, 2, 2, '#1E3C2A');
      }
      return;                                                 /* the gap between two tracks */
    }
    for (var s = 2; s < 16; s += 8) {
      R(X + s, Y + 2, 4, 12, WD[0]); R(X + s, Y + 2, 4, 1, WD[1]);
      R(X + s + 1, Y + 3, 1, 1, IRON_HI); R(X + s + 1, Y + 10, 1, 1, IRON_HI); /* tie plates */
    }
    R(X, Y + 4, T, 2, PL[1]); R(X, Y + 4, T, 1, PL[4]);
    R(X, Y + 11, T, 2, PL[1]); R(X, Y + 11, T, 1, PL[4]);
    /* west track end: chunky wooden rail buffer-stops */
    if (x === 41) {
      R(X + 1, Y + 2, 5, 12, WD[1]); R(X + 1, Y + 2, 2, 12, WD[3]); R(X + 5, Y + 2, 1, 12, WD[0]);
      R(X + 6, Y + 4, 3, 2, IRON_HI); R(X + 6, Y + 10, 3, 2, IRON_HI);
      R(X + 2, Y + 6, 3, 4, AW[2]); R(X + 3, Y + 7, 1, 2, WN[3]); /* warning target */
    }
    if (c && c.rails) c.rails.push(x, y);
  }
  function platform(R, room, x, y, X, Y) {
    R(X, Y, T, T, PV[3]);
    R(X, Y + 7, T, 1, PV[2]); R(X, Y + 15, T, 1, PV[2]);
    R(X + ((y & 1) ? 7 : 15), Y, 1, T, PV[2]);
    var ph = hash(x, y, 80);
    if (ph > 0.7) R(X + 2, Y + 1, 4, 1, PV[4]);
    else if (ph < 0.16) R(X + 4, Y + 3, 5, 3, PV[2]); /* subtle damp tile patch */
    if (at(room, x, y + 1) === 'r') {                         /* the yellow line, and the drop */
      R(X, Y + 9, T, 4, YL[1]); R(X, Y + 9, T, 1, YL[2]);
      for (var k = 1; k < 16; k += 3) { R(X + k, Y + 10, 1, 1, YL[2]); R(X + k, Y + 11, 1, 1, YL[0]); }
      R(X, Y + 13, T, 1, PV[4]); R(X, Y + 14, T, 2, PV[0]);
    }
  }
  var GROUND: any = {
    '.': asphalt, 'z': zebra, ',': pavement, 't': deck, 's': stairs, 'w': water, 'b': bridge, 'r': rails, '_': platform,
    'g': grass,
    '=': function (R, room, x, y, X, Y, c) { setts(R, room, x, y, X, Y, CB, c); },
    'f': function (R, room, x, y, X, Y, c) { setts(R, room, x, y, X, Y, CB, c); }
  };

  /* ── buildings: roofs, then two storeys of facade ───────────────── */
  function faceRow(room, x, y) {
    if (!built(room, x, y)) return 0;
    if (!built(room, x, y + 1)) return 1;                              /* the ground floor */
    if (!built(room, x, y + 2) && at(room, x, y + 2) !== 'w') return 2; /* the storey above */
    return 0;
  }
  function brickTex(R, X, Y, M, x, y) {
    for (var r = 0; r < 16; r += 4) {
      R(X, Y + r + 3, T, 1, M[1]);
      for (var j = ((r >> 2) & 1) * 4; j < 16; j += 8) R(X + j, Y + r, 1, 3, M[1]);
      var h = hash(x * 5 + r, y, 44);
      if (h > 0.6) R(X + ((h * 40) | 0) % 12, Y + r, 3, 1, M[3]);
    }
  }
  function wallBase(R, X, Y, mat, M, x, y) {
    R(X, Y, T, T, M[2]);
    if (mat === 'brick') brickTex(R, X, Y, M, x, y);
    else if (mat === 'timber') { for (var j = 0; j < 16; j += 4) { R(X + j, Y, 1, T, M[1]); R(X + j + 1, Y, 1, T, M[3]); } }
    else {
      var h = hash(x, y, 46);
      if (h > 0.55) R(X + ((h * 30) | 0) % 12, Y + 3, 1, 6, M[1]);                    /* a stain run down */
      if (h < 0.3) R(X + 3, Y + 9, 5, 3, M[3]);
    }
  }
  /* lit[] collects every lit window for the shade and the pools */
  function drawAwning(R, X, Y, pal, sc) {
    for (var s = 0; s < 16; s += 4) {
      var col = ((s >> 2) & 1) ? pal[2] : (sc || CREAM);
      R(X + s, Y + 1, 4, 3, col);
      R(X + s + 1, Y + 4, 2, 1, ((s >> 2) & 1) ? pal[1] : '#8E826C'); /* scalloped fringe */
    }
    R(X, Y + 1, T, 1, pal[3]);
    R(X, Y + 4, T, 1, pal[0]);
  }
  function drawBladeSign(R, X, Y, kind) {
    /* 5x5 wrought-iron projecting shop blade sign (teacup, book, loaf, wrench, key) */
    R(X + 1, Y + 1, 1, 4, IRON); R(X + 1, Y + 1, 6, 1, IRON_HI);
    R(X + 2, Y + 2, 5, 5, IRON); R(X + 3, Y + 3, 3, 3, kind === 0 ? '#243C44' : kind === 1 ? '#442028' : '#2C2822');
    if (kind === 0) { R(X + 3, Y + 4, 2, 2, CREAM); R(X + 5, Y + 4, 1, 1, WN[3]); }        /* teacup */
    else if (kind === 1) { R(X + 3, Y + 3, 3, 3, WN[2]); R(X + 4, Y + 3, 1, 3, AW[1]); }   /* book */
    else if (kind === 2) { R(X + 3, Y + 4, 3, 2, WN[2]); R(X + 4, Y + 3, 1, 1, WN[3]); }   /* loaf */
    else if (kind === 3) { R(X + 3, Y + 3, 1, 3, PL[4]); R(X + 4, Y + 4, 2, 1, PL[4]); }   /* wrench */
    else { R(X + 3, Y + 3, 2, 2, WN[3]); R(X + 4, Y + 5, 2, 1, WN[2]); }                   /* key */
  }
  function face1(R, room, x, y, X, Y, lit, c?) {
    var aid = areaId(room, x, y + 1);
    var mat = material(room, x, y), M = MAT[mat], top = !built(room, x, y - 1) || faceRow(room, x, y - 1) !== 2;
    /* (A) Diegetic trompe-l'oeil painted door directly behind h3_trip exit (8,15) */
    if (x === 8 && y === 14) {
      wallBase(R, X, Y, mat, M, x, y);
      R(X + 3, Y + 2, 10, 13, '#3E2852'); R(X + 4, Y + 3, 8, 12, '#5A3C6E');
      R(X + 5, Y + 4, 6, 4, '#8A5CA8'); R(X + 5, Y + 9, 6, 4, '#9A7448');
      R(X + 4, Y + 3, 8, 1, '#B886C4'); R(X + 4, Y + 3, 1, 12, '#A270B8');
      R(X + 5, Y + 13, 1, 3, '#B886C4'); R(X + 9, Y + 14, 1, 2, '#66D8D0'); R(X + 11, Y + 13, 1, 2, '#D872C8');
      R(X + 13, Y + 13, 2, 2, PL[3]); R(X + 13, Y + 13, 2, 1, '#B886C4');
      R(X, Y + 15, T, 1, M[0]);
      if (top) cornice(R, X, Y, M, room, x, y); else R(X, Y, T, 1, M[3]);
      return;
    }
    /* (A2) Slatted pigeon loft on d_pigeons north facade (x=5..7, y=1) */
    if (y === 1 && x >= 5 && x <= 7) {
      R(X, Y, T, T, WD[1]);
      for (var sl = 1; sl < 15; sl += 3) { R(X, Y + sl, T, 1, WD[0]); R(X, Y + sl + 1, T, 1, WD[2]); }
      /* twin arched coop cubbies + wooden landing perches + chalk streaks */
      R(X + 2, Y + 4, 5, 6, '#0E0B0E'); R(X + 3, Y + 3, 3, 1, '#0E0B0E');
      R(X + 9, Y + 4, 5, 6, '#0E0B0E'); R(X + 10, Y + 3, 3, 1, '#0E0B0E');
      R(X + 1, Y + 10, 14, 2, WD[3]); R(X + 1, Y + 12, 14, 1, WD[0]); /* landing rail */
      R(X + 4, Y + 11, 2, 3, '#C8C6BE'); R(X + 11, Y + 11, 1, 3, '#ACA89E'); /* pigeon droppings */
      if (x === 6) { R(X + 10, Y + 7, 3, 3, '#5A5A6A'); R(X + 12, Y + 7, 1, 1, '#C8901E'); } /* roosting bird */
      R(X, Y + 15, T, 1, WD[0]);
      return;
    }
    /* (B) Midnight commuter subway-tile station north wall (d_station, y=28, x=41..62) */
    if (aid === 'd_station' && y === 28) {
      R(X, Y, T, T, '#1D252C');
      for (var sr = 0; sr < 16; sr += 4) {
        R(X, Y + sr + 3, T, 1, '#0F151A');
        for (var sc = ((sr >> 2) & 1) * 4; sc < 16; sc += 8) R(X + sc, Y + sr, 1, 3, '#131A20');
      }
      R(X, Y + 12, T, 3, '#162832'); R(X, Y + 12, T, 1, '#325260');
      if (x === 43 || x === 44 || x === 54 || x === 55) {
        R(X + 1, Y + 2, 14, 10, IRON); R(X + 2, Y + 3, 12, 8, '#13222E');
        R(X + 3, Y + 5, 10, 1, NC[2]); R(X + 4, Y + 7, 8, 1, WN[2]); R(X + 5, Y + 9, 7, 1, NP[2]);
        R(X + 6, Y + 4, 2, 2, '#FFFFFF'); R(X + 10, Y + 7, 2, 2, '#FFFFFF');
        lit.push({ x: X + 8, y: Y + 14, r: 22, shop: 1 });
      } else if (x === 48 || x === 58) {
        R(X + 4, Y + 3, 8, 12, '#0D1218'); R(X + 5, Y + 4, 6, 11, '#263440'); R(X + 9, Y + 10, 1, 1, WN[3]);
      } else if (x % 4 === 1) {
        R(X + 6, Y + 3, 4, 4, IRON); R(X + 7, Y + 4, 2, 2, WN[3]);
        lit.push({ x: X + 8, y: Y + 10, r: 18 });
      }
      R(X, Y + 15, T, 1, '#0A0D10');
      R(X, Y, T, 1, '#3A4A56');
      return;
    }
    /* (C) 24-hour late-night corner laundromat on d_lane north wall (x=26..28, y=30) */
    if (y === 30 && x >= 26 && x <= 28) {
      wallBase(R, X, Y, 'plaster', PL, x, y);
      R(X, Y + 1, T, 3, NC[0]); R(X + 1, Y + 2, 14, 1, NC[2]);
      R(X + 1, Y + 5, 14, 9, IRON); R(X + 2, Y + 6, 12, 7, '#223846'); R(X + 2, Y + 6, 12, 2, '#4A889E');
      for (var dr = 0; dr < 3; dr++) {
        var dx = X + 2 + dr * 4;
        R(dx, Y + 8, 4, 4, '#C8D0D8'); R(dx + 1, Y + 9, 2, 2, '#14202C');
        R(dx + 1, Y + 9, 1, 1, (dr === 1) ? AW[3] : WN[3]);
        if (c && c.dryers) c.dryers.push(dx + 1, Y + 9);
      }
      R(X, Y + 15, T, 1, PL[0]);
      lit.push({ x: X + 8, y: Y + 16, r: 28, shop: 1 });
      return;
    }
    wallBase(R, X, Y, mat, M, x, y);
    if (mat === 'cafe' && (x % 3)) {
      var cv = (x + (y * 3)) % 5;
      R(X, Y + 4, T, 10, WN[1]); R(X + 1, Y + 5, 14, 7, WN[2]); R(X + 2, Y + 5, 3, 1, WN[3]);
      R(X + ((x & 1) ? 0 : 15), Y + 4, 1, 10, M[0]);
      if (cv === 0) {
        R(X + 2, Y + 9, 5, 4, TM[1]); R(X + 3, Y + 8, 3, 1, PL[4]); R(X + 10, Y + 6, 2, 2, WN[4]);
      } else if (cv === 1) {
        R(X + 4, Y + 8, 3, 5, TM[1]); R(X + 5, Y + 7, 2, 1, TM[1]); R(X + 9, Y + 10, 4, 3, TM[2]); R(X + 10, Y + 9, 2, 1, CREAM);
      } else if (cv === 2) {
        R(X + 3, Y + 5, 1, 2, IRON); R(X + 3, Y + 7, 2, 1, WN[4]);
        R(X + 11, Y + 5, 1, 2, IRON); R(X + 11, Y + 7, 2, 1, WN[4]);
        R(X + 6, Y + 10, 5, 3, TM[1]); R(X + 7, Y + 9, 3, 1, WN[3]);
      } else if (cv === 3) {
        R(X + 2, Y + 10, 3, 3, PK[1]); R(X + 1, Y + 9, 5, 1, PK[2]);
        R(X + 8, Y + 7, 5, 5, TM[0]); R(X + 9, Y + 8, 3, 1, CREAM); R(X + 9, Y + 10, 2, 1, WN[3]);
      } else {
        R(X + 2, Y + 9, 12, 1, TM[1]); R(X + 3, Y + 7, 2, 2, AW[2]); R(X + 6, Y + 6, 2, 3, AG[2]); R(X + 11, Y + 7, 2, 2, WN[4]);
      }
      for (var s = 0; s < 16; s += 4) {
        var acol = ((x * 4 + s) >> 2) & 1 ? AG[2] : CREAM;
        R(X + s, Y, 4, 3, acol);
        R(X + s + 1, Y + 3, 2, 1, acol === CREAM ? '#8A7E68' : AG[1]);
      }
      R(X, Y + 4, T, 1, AG[0]);
      lit.push({ x: X + 8, y: Y + 16, r: 30, shop: 1, col: x, row: y });
    } else {
      /* Per-building facade program (bucket = floor((x+1)/4), eliminates 16px barcode!) */
      var bucket = Math.floor((x + 1) / 4), slot = (x + 1) & 3;
      var prog = bldgProg(bucket, y);
      var hasL = built(room, x - 1, y) && faceRow(room, x - 1, y) === 1 && Math.floor(x / 4) === bucket;
      var hasR = built(room, x + 1, y) && faceRow(room, x + 1, y) === 1 && Math.floor((x + 2) / 4) === bucket;
      if (prog === 'shop3' || prog === 'shop2door') {
        var isDoor = (prog === 'shop3') ? (slot === 3) : (slot === 0 || slot === 3);
        var isEndL = (prog === 'shop3') ? (slot === 0 || !hasL) : (slot === 1 || !hasL);
        var isEndR = (prog === 'shop3') ? (slot === 2 || !hasR) : (slot === 2 || !hasR);
        /* Continuous 6px fascia band across building with crisp word painted post-loop (PAWN, KEYS, TAPES, BAKE) */
        var fcol = (bucket & 1) ? AW[1] : AG[1];
        R(X, Y + 1, T, 6, fcol); R(X, Y + 1, T, 1, (bucket & 1) ? AW[3] : AG[3]); R(X, Y + 6, T, 1, M[0]);
        if (c && c.fascia && hasR) {
          if (slot === 0 && prog === 'shop3') c.fascia.push(X + 6, Y + 1, BLDG_WORDS[(bucket + y) & 3]);
          if (slot === 1 && prog === 'shop2door') c.fascia.push(X + 4, Y + 1, BLDG_WORDS[(bucket + y + 1) & 3]);
        }
        if (isDoor) {
          R(X + 4, Y + 7, 8, 8, M[0]); R(X + 5, Y + 8, 6, 7, TM[1]); R(X + 6, Y + 8, 4, 3, WN[1]);
          R(X + 9, Y + 11, 1, 1, WN[3]); R(X + 3, Y + 15, 10, 1, M[3]);
          if (hash(bucket, y, 63) > 0.55) drawBladeSign(R, X, Y + 2, (hash(bucket, y, 64) * 5) | 0);
        } else {
          /* Continuous 2-3 tile plate-glass shop display with mullions ONLY at outer ends! */
          R(X, Y + 7, T, 7, WN[1]); R(X, Y + 7, T, 3, WN[2]); R(X, Y + 7, T, 1, M[0]);
          if (isEndL) R(X, Y + 7, 2, 7, M[0]);
          if (isEndR) R(X + 14, Y + 7, 2, 7, M[0]);
          /* Interior display items varied smoothly across the multi-tile showcase */
          var sv = (bucket + slot) % 4;
          if (sv === 0) { R(X + 3, Y + 10, 10, 1, TM[0]); R(X + 4, Y + 8, 2, 2, AW[2]); R(X + 8, Y + 8, 3, 2, NC[1]); }
          else if (sv === 1) { R(X + 5, Y + 7, 1, 2, IRON); R(X + 4, Y + 9, 3, 2, WN[4]); R(X + 10, Y + 11, 4, 2, TM[1]); }
          else if (sv === 2) { R(X + 2, Y + 11, 12, 2, TM[2]); R(X + 4, Y + 10, 3, 1, WN[4]); R(X + 10, Y + 10, 3, 1, CREAM); }
          else { R(X + 3, Y + 7, 4, 6, AW[0]); R(X + 10, Y + 10, 3, 3, PK[2]); R(X + 11, Y + 9, 2, 1, PK[4]); }
          R(X, Y + 14, T, 1, M[3]);
          lit.push({ x: X + 8, y: Y + 16, r: 28, shop: 1, col: x, row: y });
        }
      } else if (prog === 'boarded') {
        /* Boarded-up shop: dark glass crossed by diagonal X-planks + torn wall poster */
        R(X + 1, Y + 4, 14, 10, M[0]); R(X + 2, Y + 5, 12, 8, GLASS);
        for (var bp = 0; bp < 10; bp++) {
          R(X + 2 + bp, Y + 5 + ((bp * 7) / 10 | 0), 2, 1, WD[2]);
          R(X + 11 - bp, Y + 5 + ((bp * 7) / 10 | 0), 2, 1, WD[1]);
        }
        if (slot === 1 || slot === 3) { R(X + 3, Y + 6, 5, 6, '#7C7466'); R(X + 5, Y + 10, 3, 2, GLASS); } /* torn poster */
        R(X + 1, Y + 14, 14, 1, M[3]);
      } else if (prog === 'stairentry') {
        if (slot === 1) {
          /* Narrow recessed stairwell entry + buzzer panel + frosted transom */
          R(X + 3, Y + 2, 10, 13, M[0]); R(X + 4, Y + 6, 8, 9, PL[1]); R(X + 5, Y + 3, 6, 2, WN[2]);
          R(X + 12, Y + 8, 2, 4, IRON_HI); R(X + 12, Y + 9, 1, 1, WN[3]); /* buzzer panel */
          R(X + 2, Y + 15, 12, 1, M[3]);
          lit.push({ x: X + 8, y: Y + 14, r: 16 });
        } else if (slot === 2) {
          R(X + 2, Y + 5, 12, 8, M[0]); R(X + 3, Y + 6, 10, 6, GLASS);
          R(X + 4, Y + 7, 2, 1, GLASS_HI); R(X + 3, Y + 13, 10, 1, M[3]);
        } else {
          /* Brick/plaster wall with drainpipe or wall sconce */
          R(X + 12, Y, 2, T, RF[1]); R(X + 12, Y, 1, T, PL[3]);
          if (slot === 0) { R(X + 5, Y + 6, 4, 3, IRON); R(X + 6, Y + 7, 2, 1, WN[3]); lit.push({ x: X + 7, y: Y + 10, r: 14 }); }
        }
      } else {
        /* tenement: residential lower stoop + iron railings + dark/warm parlour windows */
        if (slot === 0) {
          R(X + 4, Y + 3, 8, 12, M[0]); R(X + 5, Y + 6, 6, 9, AW[0]); R(X + 5, Y + 4, 6, 1, WN[2]);
          R(X + 9, Y + 10, 1, 1, WN[3]); R(X + 3, Y + 15, 10, 1, M[3]);
        } else if (slot === 1 || slot === 2) {
          var ton = hash(bucket, y + slot, 55) > 0.52;
          R(X + 2, Y + 4, 12, 9, M[0]); R(X + 3, Y + 5, 10, 7, ton ? WN[1] : GLASS);
          if (ton) { R(X + 3, Y + 5, 3, 7, AW[0]); R(X + 6, Y + 6, 6, 4, WN[2]); lit.push({ x: X + 8, y: Y + 14, r: 20, col: x, row: y }); }
          else { R(X + 4, Y + 6, 2, 1, GLASS_HI); }
          R(X + 2, Y + 11, 12, 1, IRON_HI); /* iron sill railing */
          for (var rx = 3; rx <= 12; rx += 3) R(X + rx, Y + 11, 1, 3, IRON);
        } else {
          R(X + 4, Y + 5, 8, 7, M[0]); R(X + 5, Y + 6, 6, 5, GLASS);
          R(X + 5, Y + 6, 6, 2, PL[1]); R(X + 3, Y + 12, 10, 1, M[3]);
        }
      }
    }
    /* corrugated tin awning overhang on d_yard's north workshop wall */
    if (aid === 'd_yard') {
      for (var ts = 0; ts < 16; ts += 2) R(X + ts, Y, 1, 4, (ts & 2) ? PL[3] : PL[1]);
      R(X, Y + 4, T, 1, IRON);
    }
    /* d2_alley north facade fly-poster cluster at varied heights (item #9) */
    if (aid === 'd2_alley' && y === 17 && (x === 29 || x === 30 || x === 32 || x === 34)) {
      var fpY = x === 29 ? 4 : x === 30 ? 7 : x === 32 ? 3 : 6;
      var fpC = x === 29 ? '#C8B89C' : x === 30 ? '#8FAAB8' : x === 32 ? '#C48A8A' : '#B8B08C';
      R(X + 3, Y + fpY, 6, 7, '#141218'); R(X + 3, Y + fpY, 5, 6, fpC);
      R(X + 4, Y + fpY + 1, 3, 2, x === 32 ? AW[2] : '#2A2834');
      R(X + 4, Y + fpY + 4, 3, 1, '#46424C');
      if (x === 30 || x === 34) {
        R(X + 9, Y + fpY - 2, 5, 6, '#141218'); R(X + 9, Y + fpY - 2, 4, 5, x === 30 ? '#D4C8A8' : '#96AE9A');
        R(X + 10, Y + fpY - 1, 2, 2, '#34303C');
      }
    }
    /* vertical cast-iron rainwater downspout where two building materials meet */
    if (built(room, x - 1, y) && faceRow(room, x - 1, y) === 1 && material(room, x - 1, y) !== mat) {
      R(X, Y, 2, T, IRON); R(X, Y, 1, T, IRON_HI);
      R(X, Y + 5, 3, 1, RF[0]); R(X, Y + 13, 3, 2, IRON_HI);
    }
    R(X, Y + 15, T, 1, M[0]);
    if (top) cornice(R, X, Y, M, room, x, y);
    else R(X, Y, T, 1, M[3]);
  }
  function face2(R, room, x, y, X, Y, lit, c?) {
    var aid = areaId(room, x, y + 2);
    /* Slatted pigeon loft roof & upper gable on d_pigeons north wall (x=5..7, y=0) */
    if (y === 0 && x >= 5 && x <= 7) {
      R(X, Y, T, T, RF[1]);
      R(X, Y + 4, T, 12, WD[0]); R(X, Y + 5, T, 9, WD[2]);
      for (var cr = 0; cr < 16; cr += 2) R(X + cr, Y + 3, 1, 4, (cr & 2) ? PL[3] : PL[1]); /* corrugated coop roof */
      R(X + 3, Y + 9, 10, 4, '#0E0B0E'); /* loft louver vent */
      R(X + 4, Y + 10, 8, 1, WD[3]); R(X + 4, Y + 12, 8, 1, WD[2]);
      return;
    }
    /* d_station upper transit wall: deep-navy STATION marquee & backlit round analog clock */
    if (aid === 'd_station' && y === 27) {
      R(X, Y, T, T, '#171E26');
      R(X, Y + 14, T, 2, '#0E1318');
      if ((x >= 45 && x <= 49) || (x >= 53 && x <= 57)) {
        R(X, Y + 4, T, 8, '#101C30'); R(X, Y + 4, T, 1, '#5878A0'); R(X, Y + 11, T, 1, '#080D16');
        R(X + 2, Y + 6, 12, 4, '#182C4C');
        for (var lx = 3; lx < 13; lx += 3) R(X + lx, Y + 7, 2, 2, '#E6DEC4');
      } else if (x === 50) {
        blob(R, X + 8, Y + 8, 5, 5, IRON_HI); blob(R, X + 8, Y + 8, 4, 4, '#E8E2C8');
        R(X + 8, Y + 5, 1, 4, '#1A1C24'); R(X + 8, Y + 8, 3, 1, '#1A1C24');
        if (c) c.clock = { x: X + 8, y: Y + 8 };
        lit.push({ x: X + 8, y: Y + 8, r: 22 });
      } else {
        R(X + 3, Y + 5, 10, 6, '#10161C'); R(X + 4, Y + 6, 8, 4, '#1E2832');
      }
      cornice(R, X, Y, PL, room, x, y);
      return;
    }
    var mat = material(room, x, y + 1), M = MAT[mat];
    wallBase(R, X, Y, mat, M, x, y);
    /* e_home front door warm transom fanlight & brass house-number header directly above (45,14) */
    if (x === 45 && y === 13) {
      R(X + 3, Y + 5, 10, 8, M[0]); R(X + 4, Y + 6, 8, 6, WN[2]); R(X + 5, Y + 7, 6, 4, WN[3]);
      R(X + 6, Y + 7, 4, 2, WN[4]); R(X + 7, Y + 6, 2, 6, M[0]);
      R(X + 5, Y + 13, 6, 2, '#8A6C28'); R(X + 6, Y + 13, 4, 1, '#F2D678');
      lit.push({ x: X + 8, y: Y + 10, r: 24, col: x, row: y, f2: 1 });
      cornice(R, X, Y, M, room, x, y);
      return;
    }
    /* Per-building window rhythm: 2 or 3 windows per 4-tile bucket + ONE 2-tile bay window */
    var bucket = Math.floor((x + 1) / 4), slot = (x + 1) & 3;
    var isBay = (bucket === 3 && y === 13) && (slot === 1 || slot === 2);
    if (isBay) {
      /* 2-tile projecting architectural bay window spanning (12..13, 13) */
      R(X, Y + 2, T, 12, M[0]); R(X + (slot === 1 ? 1 : 0), Y + 3, T - 1, 10, WN[1]);
      R(X + (slot === 1 ? 2 : 0), Y + 4, T - 2, 8, WN[2]); R(X + 2, Y + 4, 4, 2, WN[3]);
      R(X + 7, Y + 3, 1, 10, M[0]); R(X, Y + 13, T, 2, M[3]);
      lit.push({ x: X + 8, y: Y + 8, r: 18, col: x, row: y, f2: 1 });
      cornice(R, X, Y, M, room, x, y);
      return;
    }
    var winPat = hash(bucket, y, 73) < 0.5 ? (slot !== 2) : (slot === 0 || slot === 2);
    var k = hash(x, y, 6), wv = hash(x, y, 61);
    if (winPat) {
      var on = k > 0.58;
      R(X + 4, Y + 3, 8, 10, M[0]);
      if (on) {
        var tv = wv > 0.87;
        if (tv) {
          R(X + 5, Y + 4, 6, 8, NC[0]); R(X + 5, Y + 5, 6, 6, NC[1]); R(X + 6, Y + 5, 3, 2, NC[2]);
          if (c && c.tvWins) c.tvWins.push(X + 5, Y + 5);
        } else {
          R(X + 5, Y + 4, 6, 8, WN[1]); R(X + 5, Y + 5, 6, 6, WN[2]); R(X + 5, Y + 4, 2, 1, WN[3]);
          /* 7 unique static window interiors from WIN_LIFE, each used AT MOST ONCE per city! */
          var wi = (hash(x, y, 68) * 7) | 0;
          var used = c && c.winUsed ? ((c.winUsed >> wi) & 1) : 1;
          if (c && !used && wv > 0.35) {
            c.winUsed |= (1 << wi);
            var kindW = WIN_LIFE[wi];
            if (kindW === 'curtain') { R(X + 5, Y + 4, 3, 8, TM[1]); }
            else if (kindW === 'plant') { R(X + 8, Y + 10, 3, 2, AW[1]); R(X + 8, Y + 8, 3, 2, PK[3]); R(X + 9, Y + 7, 1, 1, PK[4]); }
            else if (kindW === 'cat') { R(X + 8, Y + 9, 3, 3, '#14101A'); R(X + 8, Y + 8, 1, 1, '#14101A'); R(X + 10, Y + 8, 1, 1, '#14101A'); }
            else if (kindW === 'screen') { R(X + 6, Y + 8, 2, 4, '#1A1622'); R(X + 9, Y + 9, 2, 2, NC[2]); }
            else if (kindW === 'lamp') { R(X + 9, Y + 9, 2, 3, TM[0]); R(X + 8, Y + 7, 3, 2, WN[4]); }
            else if (kindW === 'pink') { R(X + 5, Y + 4, 6, 8, '#A63A8A'); R(X + 6, Y + 5, 4, 6, NP[2]); }
            else { R(X + 6, Y + 6, 4, 4, '#E8E2D0'); R(X + 7, Y + 7, 2, 1, AW[2]); R(X + 7, Y + 9, 2, 1, '#1A1A22'); } /* TO LET card shape */
          } else if (wv < 0.35) {
            R(X + 5, Y + 4, 1, 8, WN[0]); R(X + 10, Y + 4, 1, 8, WN[0]);
          } else if (wv < 0.65) {
            R(X + 5, Y + 4, 6, 1, WN[0]); R(X + 5, Y + 6, 6, 1, WN[0]);
          }
        }
        lit.push({ x: X + 8, y: Y + 8, r: 14, col: x, row: y, f2: 1 });
      } else {
        R(X + 5, Y + 4, 6, 8, GLASS); R(X + 6, Y + 5, 1, 1, GLASS_HI); R(X + 7, Y + 6, 1, 1, GLASS_HI);
        if (wv < 0.25) R(X + 5, Y + 4, 6, 3, PL[1]);
      }
      R(X + 8, Y + 4, 1, 8, M[0]); R(X + 5, Y + 8, 6, 1, M[0]);
      R(X + 3, Y + 13, 10, 1, M[3]); R(X + 4, Y + 14, 8, 1, M[0]);
      if (wv > 0.78 && wv <= 0.87) {
        R(X + 4, Y + 12, 8, 2, AW[1]); R(X + 5, Y + 11, 2, 1, PK[3]); R(X + 8, Y + 11, 3, 1, PK[4]);
      } else if (wv < 0.14) {
        R(X + 3, Y + 10, 10, 1, IRON_HI);
        for (var bx = 4; bx <= 12; bx += 2) R(X + bx, Y + 10, 1, 3, IRON);
      }
    } else if (wv > 0.6) {
      R(X + 4, Y + 6, 8, 6, PL[1]); R(X + 4, Y + 6, 8, 1, PL[3]);
      R(X + 5, Y + 8, 4, 3, RF[0]); R(X + 10, Y + 8, 1, 3, PL[0]);
    }
    if (built(room, x - 1, y) && faceRow(room, x - 1, y) === 2 && material(room, x - 1, y + 1) !== mat) {
      R(X, Y + 2, 2, T - 2, IRON); R(X, Y + 2, 1, T - 2, IRON_HI); R(X, Y + 7, 3, 1, RF[0]);
    }
    cornice(R, X, Y, M, room, x, y);
  }
  function cornice(R, X, Y, M, room?, x?, y?) {
    var style = room ? ((hash(Math.floor((x + 1) / 4), y >> 2, 43) * 4) | 0) : 0;
    if (style === 0) {
      R(X, Y, T, 2, M[3]); R(X + 2, Y, 12, 1, M[4] || M[3]); R(X, Y + 2, T, 1, M[0]);
      R(X + 4, Y - 1, 8, 1, M[3]);
    } else if (style === 1) {
      R(X, Y, T, 2, IRON_HI); R(X, Y + 2, T, 1, IRON);
      for (var ex = 1; ex < 15; ex += 4) R(X + ex, Y + 3, 2, 1, IRON);
    } else if (style === 2) {
      R(X, Y, T, 2, M[3]); R(X, Y + 2, T, 1, M[0]);
      for (var dx = 1; dx < 15; dx += 3) R(X + dx, Y + 2, 2, 1, M[3]);
    } else {
      R(X, Y, T, 1, PL[4]); R(X, Y + 1, T, 2, PL[2]); R(X, Y + 3, T, 1, M[0]);
      for (var mx = 2; mx < 15; mx += 4) R(X + mx, Y + 1, 1, 2, PL[1]);
    }
  }
  function roof(R, room, x, y, X, Y, c) {
    /* Per-bucket roof material (tar, corrugated tin, moonlit slate, verdigris copper) + 1px RF[0] bucket gap */
    var bx = x >> 2, by = y >> 2;
    var rmat = ROOF_MAT[(hash(bx, by, 12) * 4) | 0];
    if (rmat === 'tar') {
      R(X, Y, T, T, RF[2]);
      for (var gi = 0; gi < 5; gi++) {
        var gh = hash(x, y, 10 + gi);
        R(X + ((gh * 83) | 0) % 14 + 1, Y + ((gh * 157) | 0) % 14 + 1, 1, 1, (gi & 1) ? RF[3] : RF[1]);
      }
    } else if (rmat === 'tin') {
      R(X, Y, T, T, RF[2]);
      for (var rx = 0; rx < 16; rx += 2) R(X + rx, Y, 1, T, (rx & 2) ? RF[3] : RF[1]);
    } else if (rmat === 'slate') {
      R(X, Y, T, T, '#1B1E2B');
      if ((y & 3) < 2) R(X, Y, T, T, '#252A3C'); /* moonlit north slope */
      if ((y & 3) === 2) R(X, Y, T, 2, '#343A50'); /* pitched slate ridge */
      R(X, Y + 8, T, 1, '#12141E');
    } else {
      /* verdigris copper standing-seam roof */
      R(X, Y, T, T, '#1C2E2B');
      R(X + 4, Y, 1, T, '#2B443E'); R(X + 12, Y, 1, T, '#2B443E');
      R(X + 5, Y, 1, T, '#111C1A'); R(X + 13, Y, 1, T, '#111C1A');
    }
    /* 1px dark RF[0] gap between roof buckets */
    if ((x & 3) === 0) R(X, Y, 1, T, RF[0]);
    if ((y & 3) === 0) R(X, Y, T, 1, RF[0]);
    var open = function (dx, dy) { return !built(room, x + dx, y + dy); };
    var nearParapet = open(0, -1) || open(-1, 0) || open(1, 0) || open(0, 1);
    if (open(0, -1)) { R(X, Y, T, 2, RF[3]); R(X, Y + 2, T, 1, RF[0]); }
    if (open(-1, 0)) { R(X, Y, 2, T, RF[3]); }
    if (open(1, 0)) { R(X + 14, Y, 2, T, RF[0]); }
    if (open(0, 1) && !faceRow(room, x, y)) R(X, Y + 14, T, 2, RF[0]);
    /* At most 2 furniture items per bucket, snapped strictly to parapet edges! */
    if (!nearParapet || !c) return;
    if (open(0, 1) && faceRow(room, x, y + 1)) return;
    var bkey = bx + ',' + by;
    var cnt = c.roofCount[bkey] || 0;
    if (cnt >= 2) return;
    var h = hash(x, y, 13);
    if (h < 0.09) {
      R(X + 5, Y + 3, 5, 8, BR[2]); R(X + 5, Y + 3, 1, 8, BR[3]); R(X + 4, Y + 2, 7, 2, PL[2]);
      R(X + 10, Y + 5, 2, 7, RF[0]); R(X + 6, Y + 1, 2, 1, AW[2]);
      if (c.chimneys) c.chimneys.push(X + 7, Y + 1);
      c.roofCount[bkey] = cnt + 1;
    } else if (h < 0.17) {
      R(X + 4, Y + 5, 8, 6, PL[1]); R(X + 4, Y + 5, 8, 1, PL[3]); R(X + 6, Y + 7, 4, 2, RF[0]);
      c.roofCount[bkey] = cnt + 1;
    } else if (h < 0.24) {
      R(X + 7, Y + 3, 1, 8, IRON_HI); R(X + 4, Y + 4, 7, 1, PL[3]); R(X + 5, Y + 6, 5, 1, PL[2]);
      c.roofCount[bkey] = cnt + 1;
    }
  }

  /* ── decals that never move: patio wear, yard slabs, alley clutter, duck x-ing, socks, hopscotch, kerb, chalk ── */
  function decals(R, g, room, c) {
    /* (1) d_cafe weathered checkered slate-and-terracotta patio courtyard + wear (x=44..60, y=4..9) */
    var cx0 = 44 * T + 2, cy0 = 4 * T + 2, cw = 17 * T - 4, ch = 6 * T - 4;
    R(cx0 - 2, cy0 - 2, cw + 4, ch + 4, PV[0]);
    R(cx0 - 1, cy0 - 1, cw + 2, ch + 2, PV[4]);
    for (var py = 0; py < ch; py += 8) for (var px = 0; px < cw; px += 8) {
      var odd = ((px >> 3) + (py >> 3)) & 1;
      var th = hash(px, py, 73);
      var col = odd ? (th < 0.2 ? '#2B2028' : '#3C272C') : (th > 0.8 ? '#383644' : '#2A2A35');
      R(cx0 + px, cy0 + py, Math.min(7, cw - px), Math.min(7, ch - py), col);
      R(cx0 + px, cy0 + py, Math.min(7, cw - px), 1, odd ? '#4E3436' : '#3E3D4B');
    }
    /* One missing patio tile exposing warm mortar sand at (51,6) */
    R(51 * T + 2, 6 * T + 2, 7, 7, '#4A3E30'); R(51 * T + 3, 6 * T + 3, 5, 5, '#6E5E48');
    R(51 * T + 4, 6 * T + 4, 2, 2, '#86745A');
    /* 3 chair-drag scrape arcs + pale candle-wax drips under the 3 parasol tables */
    var cTables = [[47 * T + 8, 7 * T + 12], [53 * T + 8, 7 * T + 12], [58 * T + 8, 9 * T + 12]];
    for (var cti = 0; cti < 3; cti++) {
      var tx0 = cTables[cti][0], ty0 = cTables[cti][1];
      R(tx0 - 12, ty0 + 1, 3, 1, '#58525C'); R(tx0 - 10, ty0 + 2, 4, 1, '#4C4650'); R(tx0 - 7, ty0 + 3, 3, 1, '#58525C');
      R(tx0 - 3, ty0 - 1, 2, 1, '#D8CEB6'); R(tx0 + 4, ty0 + 1, 1, 1, '#C4BA9E'); /* candle wax drips */
    }
    /* Spilled coffee stain trailing to a dropped ceramic cup near (56,8) */
    blob(R, 56 * T + 6, 8 * T + 11, 5, 3, '#1B1210'); R(56 * T + 9, 8 * T + 12, 4, 2, '#241814');
    R(56 * T + 13, 8 * T + 12, 3, 2, '#DCD4C4'); R(56 * T + 13, 8 * T + 12, 1, 2, '#3A261E'); /* dropped cup */

    /* (2) d2_alley: GARAGE light-crack, oil slick, gutter chain, fire-escape shadows, cardboard, fly-posters & tags */
    R(25 * T + 2, 18 * T, 12, 1, WN[3]); R(25 * T + 3, 18 * T + 1, 10, 1, WN[1]);
    blob(R, 25 * T + 12, 18 * T + 10, 11, 5, '#0D1018');
    blob(R, 25 * T + 12, 18 * T + 10, 9, 4, '#1D2C38');
    R(25 * T + 6, 18 * T + 9, 8, 1, '#382040'); R(25 * T + 9, 18 * T + 11, 9, 1, '#284440');
    R(25 * T + 8, 18 * T + 10, 5, 1, '#3B5668');
    /* 2px gutter puddle chain down x≈29-30 */
    for (var gy = 18 * T + 4; gy < 24 * T + 8; gy += 6) {
      var gx0 = 29 * T + 13 + ((hash(gy, 2, 87) * 3) | 0);
      R(gx0, gy, 2, 5, '#121826'); R(gx0, gy + 1, 1, 3, '#283854');
    }
    /* Stepped diagonal fire-escape shadows at 0.25 black from alley north facade */
    g.globalAlpha = 0.25;
    for (var fe = 0; fe < 14; fe++) {
      R(27 * T + fe * 3, 18 * T + fe * 2, 10, 2, '#000000');
      R(33 * T + fe * 3, 18 * T + fe * 2, 10, 2, '#000000');
      if (fe % 3 === 0) R(27 * T + fe * 3, 18 * T + fe * 2 + 2, 2, 6, '#000000');
    }
    g.globalAlpha = 1;
    /* Soggy flattened cardboard box + 2 small spray-paint shape tags */
    R(33 * T + 2, 20 * T + 6, 11, 7, '#3E2E22'); R(33 * T + 3, 20 * T + 7, 9, 5, '#544030');
    R(33 * T + 7, 20 * T + 7, 1, 5, '#2A1E16'); R(33 * T + 11, 20 * T + 8, 3, 4, '#483628');
    /* Tag 1: cyan squiggle shape; Tag 2: pink star shape */
    R(21 * T + 4, 21 * T + 3, 4, 1, NC[2]); R(21 * T + 7, 21 * T + 4, 3, 1, NC[1]); R(21 * T + 5, 21 * T + 5, 5, 1, NC[2]);
    R(37 * T + 5, 22 * T + 4, 5, 1, NP[2]); R(37 * T + 7, 22 * T + 2, 1, 5, NP[2]); R(37 * T + 6, 22 * T + 3, 3, 3, NP[1]);

    /* (3) d3_square e_home warm welcome mat & cozy potted flower on stoop (45,15) */
    R(45 * T + 2, 15 * T + 1, 12, 7, '#2A1814'); R(45 * T + 3, 15 * T + 2, 10, 5, '#6C4228');
    R(45 * T + 4, 15 * T + 3, 8, 3, '#8C5C38'); R(45 * T + 5, 15 * T + 4, 6, 1, '#C49A64');
    R(44 * T + 11, 15 * T + 1, 4, 4, AW[1]); R(44 * T + 11, 15 * T, 4, 1, AW[3]);
    R(44 * T + 11, 15 * T - 2, 4, 2, PK[3]); R(44 * T + 12, 15 * T - 3, 2, 1, '#E8A6BE');

    /* (4) d_lane readable worn 14x10 duck stencil + XING (20% hash drop), 3-toe footprints, lone socks & hopscotch */
    var dx0 = 21 * T + 2, dy0 = 34 * T + 3;
    var duckShape: any[] = [
      [8, 0, 3, 2], [7, 2, 5, 2], [12, 2, 2, 1], [6, 4, 4, 2],
      [1, 5, 9, 3], [2, 8, 7, 2], [0, 4, 2, 2]
    ];
    for (var dsi = 0; dsi < duckShape.length; dsi++) {
      var ds = duckShape[dsi];
      for (var ddy = 0; ddy < ds[3]; ddy++) for (var ddx = 0; ddx < ds[2]; ddx++) {
        if (hash(ds[0] + ddx, ds[1] + ddy, 16) > 0.2) R(dx0 + ds[0] + ddx, dy0 + ds[1] + ddy, 1, 1, YL[1]);
      }
    }
    var xingStr = 'XING', xcur = 22 * T + 3;
    for (var xi = 0; xi < xingStr.length; xi++) {
      var xrows = GL[xingStr.charAt(xi)];
      for (var xr = 0; xr < xrows.length; xr++) for (var xc = 0; xc < xrows[xr].length; xc++) {
        if (xrows[xr].charAt(xc) === '1' && hash(xcur + xc, dy0 + 3 + xr, 16) > 0.2) {
          R(xcur + xc, dy0 + 3 + xr, 1, 1, (xr === 0) ? YL[2] : YL[1]);
        }
      }
      xcur += xrows[0].length + 1;
    }
    /* Alternating left/right 3-toe 3x2 webbed duck footprints */
    for (var fp = 0; fp < 6; fp++) {
      var fpx = 23 * T + 6 - fp * 7, fpy = 37 * T + 5 - fp * 3 + ((fp & 1) ? -2 : 2);
      R(fpx, fpy, 1, 1, '#1A2434'); R(fpx + 1, fpy - 1, 1, 2, '#0F141D'); R(fpx + 2, fpy, 1, 1, '#1A2434');
      R(fpx + 1, fpy + 1, 1, 1, '#1A2434');
    }
    /* 3 lone stray socks trailing from laundromat (27,31) toward canal, echoing sockmat */
    var socks: any[] = [[26 * T + 7, 32 * T + 6, NP[2]], [24 * T + 5, 36 * T + 4, NC[2]], [20 * T + 9, 36 * T + 9, WN[2]]];
    for (var ski = 0; ski < 3; ski++) {
      var sk = socks[ski];
      R(sk[0], sk[1], 2, 3, sk[2]); R(sk[0] + 1, sk[1] + 2, 3, 2, sk[2]); R(sk[0], sk[1], 2, 1, CREAM);
    }
    /* Chalk hopscotch grid on d_lane south pavement (x=30..33, y=36..37) with 1 scuffed square */
    var hx0 = 30 * T + 4, hy0 = 36 * T + 8;
    for (var hs = 0; hs < 6; hs++) {
      var hxx = hx0 + hs * 7, hyy = hy0 + ((hs === 2 || hs === 4) ? -3 : (hs === 3) ? 3 : 0);
      if (hs === 3) { R(hxx + 1, hyy + 2, 4, 2, '#6A6876'); continue; } /* scuffed square */
      R(hxx, hyy, 6, 1, '#9894A4'); R(hxx, hyy + 5, 6, 1, '#9894A4');
      R(hxx, hyy, 1, 6, '#9894A4'); R(hxx + 5, hyy, 1, 6, '#9894A4');
    }

    /* (5) d_yard irregular poured concrete YARD_SLABS, 2 tyre-skid arcs, oil drips, chalk VAN, drain & spanner */
    for (var si = 0; si < YARD_SLABS.length; si++) {
      var sl = YARD_SLABS[si];
      R(sl[0], sl[1], sl[2], sl[3], '#14141A');
      R(sl[0] + 1, sl[1] + 1, sl[2] - 2, sl[3] - 2, sl[4]);
      R(sl[0] + 1, sl[1] + 1, sl[2] - 3, 1, '#2D2D38');
    }
    /* 2 stepped tyre-skid quarter-arcs */
    for (var tk = 0; tk < 16; tk++) {
      var tyA = 20 * T + 10 + tk, txA = 67 * T + 6 + ((tk * tk) >> 4);
      R(txA, tyA, 2, 2, '#0E0E13'); R(txA + 9, tyA - 2, 2, 2, '#0E0E13');
    }
    /* 1px oil drips from workbench (75,18) to dumpster (66,24) */
    for (var od = 0; od < 22; od++) {
      var ox = Math.round((75 * T + 8) - od * 6.5), oy = Math.round((18 * T + 14) + od * 4.3);
      if (hash(od, 7, 89) > 0.25) R(ox, oy, 2, 1, '#0C0C12');
      if (od % 5 === 0) blob(R, ox, oy, 3, 2, '#101018');
    }
    /* 3x2-tile chalk van outline stencilled VAN (x=69..71, y=20..21) */
    var vx0 = 69 * T + 3, vy0 = 20 * T + 2, vw0 = 44, vh0 = 26;
    for (var vx = 0; vx < vw0; vx += 4) { R(vx0 + vx, vy0, 3, 1, '#7A7870'); R(vx0 + vx, vy0 + vh0, 3, 1, '#7A7870'); }
    for (var vy = 0; vy < vh0; vy += 4) { R(vx0, vy0 + vy, 1, 3, '#7A7870'); R(vx0 + vw0, vy0 + vy, 1, 3, '#7A7870'); }
    R(vx0 + 34, vy0 + 2, 1, vh0 - 3, '#68665E'); /* cab divider */
    word(R, 'VAN', vx0 + 8, vy0 + 10, '#8A887E');
    /* Rust-bloom drain (72,22) & dropped silver spanner decal (74,19) */
    blob(R, 72 * T + 8, 22 * T + 8, 6, 4, '#3A2018'); R(72 * T + 5, 22 * T + 6, 6, 4, '#101216');
    R(72 * T + 6, 22 * T + 7, 4, 1, '#5A3222'); R(72 * T + 6, 22 * T + 9, 4, 1, '#5A3222');
    R(74 * T + 4, 19 * T + 8, 6, 1, PL[4]); R(74 * T + 3, 19 * T + 7, 2, 3, PL[3]); R(74 * T + 10, 19 * T + 7, 2, 3, PL[3]);

    /* (6) d_canal sunken half-submerged traffic cone (5,33) & trolley handle (14,32) */
    R(5 * T + 6, 33 * T + 8, 5, 2, CN[0]); R(5 * T + 7, 33 * T + 5, 3, 4, '#B84A24'); R(5 * T + 8, 33 * T + 4, 1, 2, '#D86838');
    R(5 * T + 7, 33 * T + 6, 3, 1, '#EAE2D0'); /* reflective collar */
    R(14 * T + 6, 32 * T + 9, 7, 2, CN[0]); R(14 * T + 6, 32 * T + 5, 1, 5, PL[3]); R(14 * T + 12, 32 * T + 5, 1, 5, PL[3]);
    R(14 * T + 6, 32 * T + 4, 7, 2, AW[2]); R(14 * T + 7, 32 * T + 4, 5, 1, AW[3]); /* red trolley grip */

    /* (7) d_pigeons rooftop dropping speckle trail & 4 pale feather decals near loft (5..9, 2..5) */
    var fDec = [[5 * T + 6, 2 * T + 9], [7 * T + 10, 3 * T + 5], [8 * T + 4, 4 * T + 11], [6 * T + 12, 3 * T + 12]];
    for (var fdi = 0; fdi < 4; fdi++) {
      R(fDec[fdi][0], fDec[fdi][1], 3, 1, '#D8D4CC'); R(fDec[fdi][0] + 1, fDec[fdi][1] - 1, 1, 1, '#A4A29A');
      R(fDec[fdi][0] - 4, fDec[fdi][1] + 2, 1, 1, '#C4C2BA'); R(fDec[fdi][0] + 5, fDec[fdi][1] + 1, 2, 1, '#B4B2AA');
    }

    /* (8) d_station big worn painted "1" on Platform 1 at (51,33) */
    R(51 * T + 6, 33 * T + 3, 3, 10, '#6E6C64'); R(51 * T + 4, 33 * T + 4, 3, 2, '#6E6C64');
    R(51 * T + 4, 33 * T + 11, 7, 2, '#6E6C64'); R(51 * T + 7, 33 * T + 6, 2, 2, PV[3]); /* worn scuff */

    var es = room.entities || [], i, e;
    for (i = 0; i < es.length; i++) {
      e = es[i];
      if (e.t !== 'cityprop') continue;
      if (e.v === 'sprinkler') {
        g.globalAlpha = 0.28; blob(R, e.x * T + 8, e.y * T + 10, 22, 14, '#081018');
        g.globalAlpha = 0.2;  blob(R, e.x * T + 8, e.y * T + 10, 14, 9, '#1A3448');
        g.globalAlpha = 1;
      }
      if (e.v === 'chalk') {
        /* Hand-placed CHALK_DABS with hurried start/stop overlap & SW smudged gap (no cos/sin ellipse!) */
        var cx = e.x * T + 8, cy = e.y * T + 9;
        for (var cd = 0; cd < CHALK_DABS.length; cd++) {
          var db = CHALK_DABS[cd];
          R(cx + db[0], cy + db[1], db[2], db[3], db[4]);
        }
        R(cx - 3, cy - 1, 6, 1, '#8A8698'); R(cx, cy - 2, 1, 3, '#A8A4B8');
        R(cx + 12, cy - 3, 3, 3, '#A8A4B8'); R(cx + 13, cy - 5, 1, 2, '#C4C0D4');
        R(cx - 12, cy + 4, 2, 1, '#EAE6F4');
      }
      if (e.v === 'fountain') {
        /* Hand-placed FOUNTAIN_KERB stones (2 missing, 1 sunk, 1 cracked — no cos/sin ellipse!) */
        var fx = e.x * T + 8, fy = e.y * T - 6;
        g.globalAlpha = 0.32; blob(R, fx, fy + 2, 28, 16, '#0A101A'); g.globalAlpha = 1;
        for (var fk = 0; fk < FOUNTAIN_KERB.length; fk++) {
          var st = FOUNTAIN_KERB[fk], tone = st[4];
          var sunk = tone === 1 ? 1 : 0;
          R(fx + st[0] - 1, fy + st[1] + sunk, st[2] + 1, st[3] + 1, CB[0]);
          R(fx + st[0], fy + st[1] + sunk, st[2], st[3], tone === 5 ? CB[3] : CB[tone]);
          if (tone === 5) R(fx + st[0] + 3, fy + st[1], 1, st[3], CB[0]); /* cracked kerb stone */
        }
        if (c) c.fountainCoin = { x: fx + 6, y: fy - 5 };
      }
    }
  }

  /* ── lights that never move: shaped POOL_ROWS pools on wet ground ── */
  var LIGHT: any = {
    lamp: { r: 64, col: '#FFC870', glow: 0.16, pool: 40, head: 40 },
    'lamp:cobra': { r: 68, col: '#FFB060', glow: 0.17, pool: 42, head: 42 },
    'lamp:lantern': { r: 62, col: '#E7DA79', glow: 0.16, pool: 38, head: 40 },
    'lamp:twin': { r: 68, col: '#D8E8FF', glow: 0.16, pool: 42, head: 44 },
    'lamp:bracket': { r: 54, col: '#FFD890', glow: 0.14, pool: 32, head: 34 },
    bulb: { r: 44, col: '#FFD890', glow: 0.12, pool: 28, head: 32 },
    shelter: { r: 28, col: '#8FE0F0', glow: 0.08, pool: 18, head: 18 },
    neonglow: { r: 34, col: '#5BDBE8', glow: 0.14, pool: 20, head: 24 },
    neonpink: { r: 34, col: '#EB51AC', glow: 0.14, pool: 20, head: 24 },
    stallfront: { r: 40, col: '#FFB860', glow: 0.12, pool: 24, head: 18 },
    workbench: { r: 36, col: '#FFB860', glow: 0.14, pool: 22, head: 20 },
    board: { r: 26, col: '#EEA82F', glow: 0.1, pool: 14, head: 28 }
  };
  function lightFor(e) {
    if (e.v === 'lamp') return LIGHT['lamp:' + lampKind(e.x, e.y)] || LIGHT.lamp;
    return LIGHT[e.v];
  }
  function pools(R, g, room, lit) {
    var es = room.entities || [], lamps = [], i, e, L0, b;
    for (i = 0; i < es.length; i++) {
      e = es[i];
      if (e.t !== 'cityprop' || !(L0 = lightFor(e))) continue;
      var cx = e.x * T + 8 + (e.dx || 0), cy = e.y * T + 14;
      lamps.push({ x: cx, y: cy - (L0.head >> 1), r: L0.r });
      var col = L0.col;
      var tileCh = at(room, e.x, e.y);
      var armSkew = (e.v === 'lamp' && lampKind(e.x, e.y) === 'cobra') ? ((e.x === 14 || e.x === 16) ? -4 : 4) : 0;
      if (tileCh === '=' || tileCh === 'f') {
        /* Setts: light ONLY cobble top-left lips with WN[2] at 0.18 using setts' lip hash test! */
        g.globalAlpha = 0.18;
        var rad = L0.pool;
        for (var sy = cy - 18; sy <= cy + 18; sy += 4) {
          var tyS = (sy / T) | 0, rrS = ((sy % T) >> 2), offS = ((tyS * 4 + rrS) & 1) * 2;
          for (var sx = cx - rad; sx <= cx + rad; sx += 4) {
            var txS = (sx / T) | 0;
            if (at(room, txS, tyS) !== '=' && at(room, txS, tyS) !== 'f') continue;
            var ddx = sx - cx, ddy = (sy - cy) * 1.6;
            if (ddx * ddx + ddy * ddy > rad * rad) continue;
            var c2 = ((sx - txS * T - offS) >> 2);
            if (hash(txS * 4 + c2, tyS * 4 + rrS, 9) > 0.62) R(sx, sy, 2, 1, WN[2]);
          }
        }
        g.globalAlpha = 0.05;
        for (var ri0 = 0; ri0 < POOL_ROWS.length; ri0++) {
          var hw0 = Math.round(POOL_ROWS[ri0] * (L0.pool / 36));
          R(cx - hw0 + armSkew, cy - 9 + ri0 * 2, hw0 * 2, 2, col);
        }
        g.globalAlpha = 1;
      } else {
        /* Shaped stepped POOL_ROWS pool: stops at kerb on paving, stretches x1.3 on road */
        var isRoad = (tileCh === '.' || tileCh === 'z');
        var scaleX = (L0.pool / 24) * (isRoad ? 1.3 : 1.0);
        for (var pass = 0; pass < 2; pass++) {
          var mul = pass === 0 ? 1.0 : 0.62;
          g.globalAlpha = pass === 0 ? 0.08 : 0.09;
          for (var ri = 0; ri < POOL_ROWS.length; ri++) {
            var ry = cy - 9 + ri * 2;
            var rty = (ry / T) | 0;
            /* On paving, stop before spilling over kerb into road */
            if (tileCh === ',' && (at(room, e.x, rty) === '.' || at(room, e.x, rty) === 'z')) continue;
            var hw = Math.round(POOL_ROWS[ri] * scaleX * mul);
            R(cx - hw + armSkew, ry, hw * 2, 2, col);
          }
        }
        /* Where paving meets road below, draw a crisp 1px WN[2] kerb-lip catchlight at 0.2 */
        if (tileCh === ',' && (at(room, e.x, e.y + 1) === '.' || at(room, e.x, e.y + 1) === 'z')) {
          g.globalAlpha = 0.2; R(cx - 14 + armSkew, (e.y + 1) * T - 3, 28, 1, WN[2]);
        }
        g.globalAlpha = 0.16;
        R(cx - 1 + armSkew, cy + 2, 2, 6, col); g.globalAlpha = 0.09; R(cx - 1 + armSkew, cy + 8, 2, 8, col);
        g.globalAlpha = 1;
      }
    }
    for (i = 0; i < lit.length; i++) {
      L0 = lit[i];
      lamps.push({ x: L0.x, y: L0.y, r: L0.r });
      if (!L0.shop) continue;
      for (b = 0; b < 3; b++) {
        g.globalAlpha = 0.06;
        R(L0.x - 6 - b * 2, L0.y + b * 3, 12 + b * 4, 3, WN[2]);
      }
      g.globalAlpha = 0.1; R(L0.x - 3, L0.y + 9, 1, 5, WN[3]); R(L0.x + 3, L0.y + 10, 1, 4, WN[3]);
      g.globalAlpha = 1;
    }
    return lamps;
  }

  function paintCity(R, g, room, c) {
    var x, y, X, Y, f, ch, lit = [];
    c.puddles = []; c.vents = []; c.rails = []; c.chimneys = []; c.canalLamps = [];
    c.dryers = []; c.tvWins = []; c.clock = null;
    c.winUsed = 0; c.roofCount = {}; c.deadLamp = null; c.fountainCoin = null; c.fascia = [];
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      ch = at(room, x, y);
      if (ch === '#') continue;
      f = GROUND[ch];
      if (f) f(R, room, x, y, x * T, y * T, c);
      else R(x * T, y * T, T, T, '#FF00FF');
      if (ch === 'w') c.anim.push(x, y);
    }
    decals(R, g, room, c);
    var dry = function () {};
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      var fr = faceRow(room, x, y);
      if (fr === 1) face1(dry, room, x, y, x * T, y * T, lit);
      if (fr === 2) face2(dry, room, x, y, x * T, y * T, lit);
    }
    c.lamps = pools(R, g, room, lit);
    /* d2_alley dark pockets: darken alley setts in 3 steps by distance to nearest lamp */
    for (y = 18; y <= 25; y++) for (x = 20; x <= 39; x++) {
      if (at(room, x, y) !== '=') continue;
      var ax = x * T + 8, ay = y * T + 8, best = 999999;
      for (var ali = 0; ali < c.lamps.length; ali++) {
        var dlx = ax - c.lamps[ali].x, dly = ay - c.lamps[ali].y;
        var dd = dlx * dlx + dly * dly;
        if (dd < best) best = dd;
      }
      var darkA = best > 78 * 78 ? 0.34 : best > 52 * 52 ? 0.18 : 0;
      if (darkA > 0) { g.globalAlpha = darkA; R(x * T, y * T, T, T, '#06060A'); }
    }
    g.globalAlpha = 1;
    /* Bake inverted warm reflections of EVERY lit canal-side face1 shop & face2 window onto canal water */
    for (var cli = 0; cli < lit.length; cli++) {
      var l0 = lit[cli];
      if (l0.shop && l0.row === 28 && at(room, l0.col, 31) === 'w') {
        g.globalAlpha = 0.14; R(l0.col * T + 3, 31 * T + 4, 10, 4, WN[2]);
        g.globalAlpha = 0.09; R(l0.col * T + 4, 31 * T + 10, 8, 5, WN[1]);
        g.globalAlpha = 0.06; R(l0.col * T + 5, 31 * T + 17, 6, 4, WN[1]);
      } else if (l0.f2 && l0.row === 27 && at(room, l0.col, 31) === 'w') {
        g.globalAlpha = 0.11; R(l0.col * T + 5, 32 * T + 3, 6, 4, WN[2]);
        g.globalAlpha = 0.07; R(l0.col * T + 6, 32 * T + 9, 4, 4, WN[1]);
      }
    }
    g.globalAlpha = 1;
    for (var pi = 0; pi < c.puddles.length; pi += 4) {
      var px0 = c.puddles[pi], py0 = c.puddles[pi + 1];
      for (var li = 0; li < c.lamps.length; li++) {
        var lp = c.lamps[li], dx = px0 - lp.x, dy = py0 - lp.y;
        if (dx * dx + dy * dy < lp.r * lp.r * 1.1) { c.puddles[pi + 3] = 2; break; }
      }
    }
    /* Record canal-side lamps + dying d_lane lamp (36,31) */
    var es0 = room.entities || [];
    for (var ei = 0; ei < es0.length; ei++) {
      var ee = es0[ei];
      if (ee.t === 'cityprop' && ee.v === 'lamp') {
        if (at(room, ee.x, ee.y + 1) === 'w') c.canalLamps.push(ee.x * T + 8, (ee.y + 1) * T + 2);
        if (ee.x === 36 && ee.y === 31) c.deadLamp = { x: ee.x * T + 8, y: ee.y * T + 14, hx: ee.x * T + 10, hy: ee.y * T - 26 };
      }
    }
    var sink = [];
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      if (!built(room, x, y)) continue;
      X = x * T; Y = y * T;
      var fr2 = faceRow(room, x, y);
      if (fr2 === 1) face1(R, room, x, y, X, Y, sink, c);
      else if (fr2 === 2) face2(R, room, x, y, X, Y, sink, c);
      else roof(R, room, x, y, X, Y, c);
      if (fr2) {
        var M = MAT[material(room, x, fr2 === 1 ? y : y + 1)] || PL;
        if (!built(room, x - 1, y)) R(X, Y, 2, T, M[3]);
        if (!built(room, x + 1, y)) R(X + 14, Y, 2, T, M[0]);
      }
    }
    /* Paint all multi-tile shop fascia words cleanly on top after adjacent tiles finish */
    for (var fi = 0; fi < c.fascia.length; fi += 3) {
      word(R, c.fascia[fi + 2], c.fascia[fi], c.fascia[fi + 1], CREAM);
    }
    /* Three unique rooftop landmarks painted ONCE each across the city: */
    /* (L1) Wooden rooftop water tower at (22..23, 26..27) */
    var wtx = 22 * T + 6, wty = 26 * T + 3;
    R(wtx + 3, wty + 18, 2, 10, IRON); R(wtx + 15, wty + 18, 2, 10, IRON); R(wtx + 9, wty + 18, 2, 10, IRON);
    R(wtx + 1, wty + 5, 18, 14, WD[1]); R(wtx + 1, wty + 5, 3, 14, WD[2]);
    R(wtx + 1, wty + 9, 18, 1, IRON); R(wtx + 1, wty + 15, 18, 1, IRON);
    R(wtx + 3, wty + 3, 14, 2, RF[3]); R(wtx + 6, wty + 1, 8, 2, RF[3]);
    /* (L2) Rooftop garden (3 tubs + mini festoon) at (39..41, 12..13) */
    var rgx = 39 * T + 4, rgy = 12 * T + 6;
    for (var gt = 0; gt < 3; gt++) {
      R(rgx + gt * 13, rgy + 8, 8, 5, WD[1]); R(rgx + gt * 13, rgy + 8, 8, 1, WD[3]);
      blob(R, rgx + gt * 13 + 4, rgy + 6, 4, 3, PK[2]); R(rgx + gt * 13 + 3, rgy + 5, 2, 1, PK[4]);
    }
    R(rgx, rgy + 1, 34, 1, IRON_HI);
    for (var fb = 2; fb <= 30; fb += 7) R(rgx + fb, rgy + 2, 2, 2, (fb & 1) ? WN[3] : NP[2]);
    /* (L3) Iron roof ladder hooked over parapet at (65, 31) */
    var ldx = 65 * T + 5, ldy = 31 * T + 2;
    R(ldx, ldy, 1, 14, IRON_HI); R(ldx + 5, ldy, 1, 14, IRON_HI);
    for (var lr = 2; lr <= 12; lr += 3) R(ldx + 1, ldy + lr, 4, 1, PL[3]);

    /* d_station far-side "2 METAPHORS" platform strip beyond south rails (row 38, x=41..62) + empty bench silhouette */
    for (var sx2 = 41; sx2 <= 62; sx2++) {
      var sX = sx2 * T, sY = 38 * T;
      R(sX, sY, T, T, PV[1]); R(sX, sY, T, 2, PV[3]); R(sX, sY + 2, T, 2, YL[1]);
      R(sX, sY + 11, T, 1, PV[0]); R(sX + 7, sY + 4, 1, 12, PV[0]);
    }
    word(R, '2 METAPHORS', 49 * T + 2, 38 * T + 6, '#908C82');
    /* Lonely empty dark bench silhouette on Platform 2 */
    R(44 * T + 2, 38 * T + 5, 22, 6, '#0E0E14'); R(44 * T + 2, 38 * T + 5, 22, 1, PV[3]);
    R(44 * T + 4, 38 * T + 11, 2, 3, IRON); R(44 * T + 20, 38 * T + 11, 2, 3, IRON);

    /* shadows the buildings cast: down and to the right, away from the light */
    g.globalAlpha = 0.35;
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      if (built(room, x, y)) continue;
      ch = at(room, x, y);
      if (ch === 'w' || ch === 'r') continue;
      if (built(room, x - 1, y)) R(x * T, y * T, 3, T, '#000000');
      if (built(room, x, y - 1) && !faceRow(room, x, y - 1)) R(x * T, y * T, T, 4, '#000000');
    }
    g.globalAlpha = 1;
  }

  var TV_WIN_COLS = ['#4CA4CC', '#7E8CE0', '#60D0E4'];
  var DRYER_COLS = ['#E8A850', '#D85868', '#80D8E4', '#E8E0D0'];
  /* canal glints, leaves, shimmering puddles, held-step wisps/smoke, dying lamp, coin, feather, dryers, clock, TV */
  function animCity(g, o, S, d, c) {
    var st0 = still(), now = d.now, i, x, y, k;
    /* 1. Canal ripples at held <=3 Hz (now / 360) */
    if (c.anim.length) {
      var t = st0 ? 0 : (now / 360) | 0;
      for (i = 0; i < c.anim.length; i += 2) {
        x = c.anim[i]; y = c.anim[i + 1];
        k = (t + x * 3 + y * 5) % 16;
        if (k <= 11) W(g, o, S, x * T + k + 2, y * T + 6 + ((x + y) & 1) * 4, 2, 1, CN[4]);
      }
    }
    if (st0) return;
    /* Dying lamp at (36,31) in d_lane: flickers dark 2 beats per 23 */
    if (c.deadLamp) {
      var b = ((now / 340) | 0) % 23;
      if (b === 0 || b === 2) {
        W(g, o, S, c.deadLamp.hx, c.deadLamp.hy, 4, 4, IRON);
        g.globalAlpha = 0.35;
        W(g, o, S, c.deadLamp.x - 24, c.deadLamp.y - 10, 48, 22, '#000000');
        g.globalAlpha = 1;
      }
    }
    /* One blinking coin glint in fountain basin at now / 900 */
    if (c.fountainCoin && (((now / 900) | 0) & 1)) {
      W(g, o, S, c.fountainCoin.x, c.fountainCoin.y, 1, 1, '#FFFFFF');
    }
    /* One falling pigeon feather swaying down from d_pigeons loft (now / 600, 18 steps) */
    var ff = ((now / 600) | 0) % 18;
    var ffx = 6 * T + 9 + FEATHER_DX[ff % 6], ffy = 2 * T + 2 + ff;
    W(g, o, S, ffx, ffy, 2, 1, '#D8D4CC');
    /* Slow drifting autumn leaves & gentle foam streaks passing the canal bridge pilings */
    var driftC = (now / 420) | 0;
    for (i = 0; i < 4; i++) {
      var clx = (1 * T) + ((driftC + i * 57) % (17 * T));
      var cly = 31 * T + 8 + i * 12;
      if (clx < 8 * T || clx > 11 * T) W(g, o, S, clx, cly, 2, 1, (i & 1) ? '#7C4A2E' : '#8A6A38');
    }
    g.globalAlpha = 0.4;
    var fph = (now / 380) | 0;
    W(g, o, S, 7 * T + 12 - (fph % 4), 32 * T + 4, 3, 1, '#9AC0D8');
    W(g, o, S, 11 * T + (fph % 4), 33 * T + 9, 3, 1, '#9AC0D8');
    g.globalAlpha = 1;
    if (c.canalLamps && c.canalLamps.length) {
      var ct = (now / 360) | 0;
      for (i = 0; i < c.canalLamps.length; i += 2) {
        var lx = c.canalLamps[i], ly = c.canalLamps[i + 1];
        for (var band = 0; band < 5; band++) {
          var sway = (((ct + band * 2 + i) % 3) - 1);
          var bw = 6 - (band >> 1);
          g.globalAlpha = 0.24 - band * 0.035;
          W(g, o, S, lx - (bw >> 1) + sway, ly + band * 5, bw, 1, band < 2 ? WN[3] : WN[2]);
        }
      }
      g.globalAlpha = 1;
    }
    /* 2. Puddle wet window/lamp reflections shimmering + raindrop ripples */
    if (c.puddles && c.puddles.length) {
      var pt = (now / 420) | 0;
      for (i = 0; i < c.puddles.length; i += 4) {
        var px = c.puddles[i], py = c.puddles[i + 1], pw = c.puddles[i + 2], warm = c.puddles[i + 3] === 2;
        var ph = (pt + (i >> 2) * 5) % 7;
        g.globalAlpha = warm ? 0.34 : 0.22;
        W(g, o, S, px + (ph & 1), py + (ph > 3 ? 1 : 0), Math.max(2, pw - 2), 1, warm ? WN[3] : '#5A78A8');
        if (ph === 0) {
          g.globalAlpha = 0.42;
          W(g, o, S, px + (pw >> 1) - 1, py + 1, 3, 1, warm ? WN[4] : '#9AB8E0');
        }
      }
      g.globalAlpha = 1;
    }
    /* 3. Subway manhole steam wisps: 8 held frames at 2.4 Hz (now / 420) via WISP_DX / WISP_A (no Math.sin!) */
    var wTick = (now / 420) | 0;
    if (c.vents && c.vents.length) {
      for (i = 0; i < c.vents.length; i += 2) {
        var vx = c.vents[i], vy = c.vents[i + 1];
        for (var p = 0; p < 3; p++) {
          var f = (wTick + p * 3 + i) % 8;
          g.globalAlpha = WISP_A[f];
          W(g, o, S, vx + WISP_DX[f] - 1, vy - f * 2, f > 4 ? 3 : 2, 1, '#98A8C0');
        }
      }
      g.globalAlpha = 1;
    }
    /* 4. Rooftop chimney smoke wisps: same held-step 2.4 Hz table (no Math.sin!) */
    if (c.chimneys && c.chimneys.length) {
      for (i = 0; i < c.chimneys.length; i += 2) {
        var chx = c.chimneys[i], chy = c.chimneys[i + 1];
        for (var sm = 0; sm < 3; sm++) {
          var sf = (wTick + sm * 3 + i) % 8;
          g.globalAlpha = WISP_A[sf];
          W(g, o, S, chx + (sf >> 1) + WISP_DX[sf], chy - sf * 2, 2, 2, '#6E748A');
        }
      }
      g.globalAlpha = 1;
    }
    /* 5. Faint silver rail glint at held <=3 Hz (now / 420) + dwarf-signal + clock hand */
    if (c.rails && c.rails.length) {
      var rt = (now / 420) | 0;
      g.globalAlpha = 0.36;
      for (i = 0; i < c.rails.length; i += 2) {
        x = c.rails[i]; y = c.rails[i + 1];
        if (((x + rt) % 11) === 0) {
          W(g, o, S, x * T + 3, y * T + 4, 6, 1, '#B8CAE0');
          W(g, o, S, x * T + 6, y * T + 11, 5, 1, '#8EA4C0');
        }
      }
      g.globalAlpha = 1;
      var sig = ((now / 3200) | 0) % 3;
      if (sig === 0) W(g, o, S, 62 * T + 10, 36 * T + 6, 2, 2, '#FF4A54');
      else if (sig === 1) W(g, o, S, 62 * T + 10, 36 * T + 6, 2, 2, '#F6C048');
      else W(g, o, S, 62 * T + 10, 36 * T + 9, 2, 2, '#64F09A');
    }
    if (c.clock) {
      var ctick = ((now / 2000) | 0) & 3;
      W(g, o, S, c.clock.x + (ctick === 1 ? 2 : ctick === 3 ? -2 : 0), c.clock.y + (ctick === 2 ? 2 : ctick === 0 ? -2 : 0), 1, 1, '#D84040');
    }
    /* 6. 24-hour laundromat spinning tumble-dryer portholes on d_lane (~1.5 Hz) */
    if (c.dryers && c.dryers.length) {
      var dt = (now / 650) | 0;
      for (i = 0; i < c.dryers.length; i += 2) {
        var dx2 = c.dryers[i], dy2 = c.dryers[i + 1], dp = (dt + (i >> 1)) & 3;
        W(g, o, S, dx2, dy2, 2, 2, '#14202C');
        W(g, o, S, dx2 + (dp & 1), dy2 + ((dp >> 1) & 1), 1, 1, DRYER_COLS[(i >> 1) & 3]);
      }
    }
    /* 7. Upstairs midnight-TV windows cycling subtle cool glow (~0.8 Hz) */
    if (c.tvWins && c.tvWins.length) {
      var tvt = (now / 1200) | 0;
      g.globalAlpha = 0.28;
      for (i = 0; i < c.tvWins.length; i += 2) {
        W(g, o, S, c.tvWins[i], c.tvWins[i + 1], 6, 6, TV_WIN_COLS[(tvt + (i >> 1)) % 3]);
      }
      g.globalAlpha = 1;
    }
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
  function shade(R, g, rx, ry, a?) { g.globalAlpha = a || 0.45; blob(R, 0, 0, rx, ry, '#000000'); g.globalAlpha = 1; }
  function crate(R, x, y, s) {
    R(x, y, s, s, WD[1]); R(x, y, s, 1, WD[3]); R(x, y, 1, s, WD[2]);
    R(x, y + (s >> 1), s, 1, WD[0]); R(x + s - 1, y, 1, s, WD[0]); R(x, y + s - 1, s, 1, WD[0]);
    R(x + 2, y + 2, 1, s - 4, WD[0]);
  }

  var PROP: any = {
    none: null,
    chalk: null,
    lamp: function (e) {
      var kind = e ? lampKind(e.x, e.y) : 'lantern';
      var flip = !!(e && (e.x === 14 || e.x === 16));
      var flyer = !!(e && e.x === 27 && e.y === 31);
      var key = 'city:lamp:' + kind + (flip ? ':e' : '') + (flyer ? ':f' : '');
      return sprite(key, 24, 52, 12, 49, function (R, g) {
        shade(R, g, 5, 2);
        if (kind === 'cobra') {
          /* Sodium cobra-head streetlamp with 7px arm reaching toward the road */
          var dir = flip ? -1 : 1;
          R(-3, -3, 6, 3, IRON); R(-3, -3, 6, 1, IRON_HI);
          R(-1, -40, 2, 37, IRON); R(-1, -40, 1, 37, IRON_HI);
          R(dir > 0 ? 0 : -8, -42, 8, 2, IRON); R(dir > 0 ? 0 : -7, -42, 7, 1, IRON_HI);
          R(dir > 0 ? 5 : -10, -43, 5, 3, IRON); R(dir > 0 ? 6 : -9, -40, 4, 2, '#FFB060');
          R(dir > 0 ? 7 : -8, -40, 2, 1, '#FFF2C4');
          if (flyer) {
            /* Cream 6x5 "found: cat (many)" flyer with cat silhouette pinned to (27,31) post */
            R(-3, -20, 6, 5, CREAM); R(-2, -19, 4, 3, '#D8CEB8');
            R(-1, -18, 2, 2, '#1A1620'); R(-1, -19, 1, 1, '#1A1620'); R(0, -19, 1, 1, '#1A1620');
          }
        } else if (kind === 'twin') {
          /* Tall cool-blue twin-head commuter station lamp */
          R(-3, -3, 6, 3, IRON); R(-3, -3, 6, 1, IRON_HI);
          R(-1, -42, 2, 39, IRON); R(-1, -42, 1, 39, IRON_HI);
          R(-8, -43, 16, 2, IRON); R(-8, -43, 16, 1, IRON_HI);
          R(-9, -42, 4, 4, IRON); R(-8, -41, 2, 2, '#D8E8FF'); R(-8, -41, 1, 1, '#FFFFFF');
          R(5, -42, 4, 4, IRON); R(6, -41, 2, 2, '#D8E8FF'); R(6, -41, 1, 1, '#FFFFFF');
          R(-1, -46, 2, 3, IRON_HI);
        } else if (kind === 'bracket') {
          /* Bare warm bulb on a simple utility pole & bracket */
          R(-2, -2, 4, 2, IRON);
          R(-1, -34, 2, 32, IRON); R(-1, -34, 1, 32, IRON_HI);
          R(0, -33, 5, 1, IRON_HI); R(3, -32, 3, 2, IRON);
          R(3, -30, 3, 3, '#FFD890'); R(4, -30, 1, 2, '#FFFFFF');
        } else {
          /* 4-pane cast-iron Victorian lantern with ladder crossbar */
          R(-3, -3, 6, 3, IRON); R(-3, -3, 6, 1, IRON_HI);
          R(-1, -34, 2, 31, IRON); R(-1, -34, 1, 31, IRON_HI);
          R(flip ? -5 : -3, -32, 8, 1, IRON_HI); /* ladder crossbar */
          R(-4, -36, 8, 2, IRON);
          R(-4, -43, 8, 7, IRON); R(-3, -42, 6, 5, WN[3]); R(-2, -42, 2, 2, WN[4]);
          R(0, -42, 1, 5, IRON); R(-3, -40, 6, 1, IRON); /* 4-pane mullions */
          R(-5, -44, 10, 1, IRON_HI); R(-2, -46, 4, 2, IRON); R(-1, -48, 2, 2, IRON_HI);
        }
      });
    },
    bench: function (e) {
      var k = e ? ((e.x * 7 + e.y * 3) % 5) : 0;
      return sprite('city:bench:' + k, 28, 22, 14, 18, function (R, g) {
        shade(R, g, 12, 2, 0.4);
        if (k === 2) { R(-8, 1, 14, 2, '#1A2438'); R(-6, 1, 8, 1, '#324868'); }
        R(-10, -6, 2, 6, IRON); R(8, -6, 2, 6, IRON);
        if (k === 3) {                                        /* missing-slat weathered bench */
          R(-12, -9, 10, 3, WD[1]); R(-12, -9, 10, 1, WD[3]);
          R(3, -9, 9, 3, WD[1]); R(3, -9, 9, 1, WD[3]);
        } else {
          R(-12, -9, 24, 3, WD[1]); R(-12, -9, 24, 1, WD[3]); R(-12, -7, 24, 1, WD[0]);
        }
        R(-11, -15, 2, 7, IRON); R(9, -15, 2, 7, IRON);
        R(-12, -15, 24, 2, WD[1]); R(-12, -15, 24, 1, WD[2]); R(-12, -12, 24, 2, WD[1]); R(-12, -12, 24, 1, WD[2]);
        if (k === 1) {
          R(2, -10, 9, 2, AW[1]); R(3, -10, 7, 1, AW[3]); R(11, -11, 2, 3, WD[3]); R(12, -10, 1, 1, WD[0]);
        } else if (k === 4) {                                 /* tiny carved heart on backrest */
          R(-2, -15, 1, 1, '#A85858'); R(0, -15, 1, 1, '#A85858'); R(-1, -14, 1, 1, '#A85858');
        }
      });
    },
    busstop: function () {
      return sprite('city:busstop', 22, 50, 11, 47, function (R, g) {
        shade(R, g, 4, 2);
        R(-1, -36, 2, 36, PL[2]); R(-1, -36, 1, 36, PL[4]);
        blob(R, 0, -40, 5, 5, AW[1]); blob(R, 0, -41, 4, 4, AW[2]); R(-3, -43, 2, 1, AW[3]);
        R(-3, -41, 6, 2, '#C8C2B4');
        R(2, -26, 5, 9, '#1E2230'); R(2, -26, 5, 1, PL[3]); R(3, -24, 3, 1, '#5A6070'); R(3, -22, 2, 1, '#5A6070'); R(3, -20, 3, 1, '#5A6070');
        /* tiny 3x5 pedestrian crosswalk signal box on the post */
        R(-5, -31, 4, 7, IRON); R(-5, -31, 4, 1, IRON_HI);
        R(-4, -30, 2, 5, '#0C0D12'); R(-4, -29, 2, 2, '#6A2218'); R(-4, -26, 2, 1, '#1A3828');
      });
    },
    shelter: function () {
      return sprite('city:shelter', 42, 40, 21, 36, function (R, g) {
        shade(R, g, 18, 3, 0.4);
        R(-17, -28, 34, 24, '#141C2A'); R(-17, -28, 34, 1, '#34445E');
        R(-12, -26, 1, 18, '#24324A'); R(-11, -26, 1, 6, '#24324A'); R(2, -25, 1, 14, '#24324A');
        R(10, -27, 6, 23, NC[0]); R(11, -26, 4, 21, NC[1]); R(11, -26, 4, 3, NC[2]); R(12, -18, 2, 6, NC[3]);
        R(-18, -30, 2, 30, IRON); R(16, -30, 2, 30, IRON); R(-18, -30, 1, 30, IRON_HI);
        R(-19, -33, 38, 4, IRON); R(-19, -33, 38, 1, IRON_HI);
        R(-14, -9, 20, 2, WD[2]); R(-14, -9, 20, 1, WD[3]); R(-12, -7, 1, 6, IRON); R(4, -7, 1, 6, IRON);
      });
    },
    cat: null,                                                /* drawn live: it blinks */
    planter: function (e) {
      var k = e ? ((e.x * 7 + e.y * 3) % 3) : 0;
      return sprite('city:planter:' + k, 24, 24, 12, 20, function (R, g) {
        shade(R, g, k === 2 ? 10 : 8, 2, 0.4);
        if (k === 0) {                                        /* square concrete box + trimmed boxwood */
          R(-8, -7, 16, 7, PV[2]); R(-8, -7, 16, 1, PV[4]); R(-8, -7, 1, 7, PV[3]); R(-8, -1, 16, 1, PV[0]); R(7, -7, 1, 7, PV[1]);
          blob(R, 0, -10, 7, 5, PK[1]); blob(R, -1, -11, 6, 4, PK[2]); blob(R, -2, -12, 4, 3, PK[3]);
          R(-4, -14, 2, 1, PK[4]); R(-1, -15, 1, 1, PK[4]); R(-5, -11, 1, 1, PK[4]);
        } else if (k === 1) {                                 /* round terracotta tub + trailing ivy & blooms */
          blob(R, 0, -4, 7, 4, AW[1]); blob(R, 0, -6, 7, 2, AW[2]); R(-6, -7, 12, 1, AW[3]);
          blob(R, 0, -10, 6, 4, PK[1]); blob(R, -2, -11, 5, 3, PK[3]);
          R(-6, -7, 2, 5, PK[2]); R(-5, -6, 1, 4, PK[3]); R(4, -7, 2, 4, PK[2]);
          R(-3, -13, 1, 1, '#E8A6BE'); R(2, -11, 1, 1, '#B892FF'); R(0, -14, 1, 1, '#9FB8D8');
        } else {                                              /* wide stone trough + urban fern fronds */
          R(-10, -6, 20, 6, PV[2]); R(-10, -6, 20, 1, PV[4]); R(-10, -1, 20, 1, PV[0]); R(-4, -5, 1, 4, PV[1]); R(4, -5, 1, 4, PV[1]);
          R(-8, -10, 5, 3, PK[2]); R(-9, -12, 4, 2, PK[3]); R(-2, -13, 4, 6, PK[2]); R(-1, -15, 2, 3, PK[4]);
          R(3, -12, 5, 3, PK[2]); R(5, -13, 4, 2, PK[3]); R(-8, -8, 16, 2, PK[1]);
        }
      });
    },
    bin: function () {
      return sprite('city:bin', 12, 18, 6, 15, function (R, g) {
        shade(R, g, 5, 2, 0.4);
        R(-4, -11, 8, 11, '#1B2622'); R(-4, -11, 2, 11, '#2A3A34'); R(3, -11, 1, 11, '#0E1412');
        R(-5, -13, 10, 2, '#2A3A34'); R(-5, -13, 10, 1, '#3E524A'); R(-2, -9, 4, 1, '#0A0E0C');
      });
    },
    hydrant: function () {
      return sprite('city:hydrant', 12, 18, 6, 15, function (R, g) {
        shade(R, g, 4, 2, 0.4);
        R(-3, -10, 6, 10, '#6E2238'); R(-3, -10, 2, 10, '#8C2F4A'); R(2, -10, 1, 10, '#4E1828');
        R(-2, -13, 4, 3, '#8C2F4A'); R(-2, -13, 4, 1, '#B04A64');
        R(-5, -7, 2, 2, '#8C2F4A'); R(3, -7, 2, 2, '#4E1828'); R(-4, -1, 8, 1, '#3A1220');
      });
    },
    dumpster: function () {
      return sprite('city:dumpster', 34, 26, 17, 22, function (R, g) {
        shade(R, g, 15, 3, 0.45);
        R(-14, -14, 28, 13, AG[1]); R(-14, -14, 28, 1, AG[2]); R(-14, -14, 1, 13, AG[2]); R(13, -14, 1, 13, AG[0]);
        R(-8, -13, 1, 12, AG[0]); R(0, -13, 1, 12, AG[0]); R(8, -13, 1, 12, AG[0]);
        R(-15, -18, 30, 4, AG[1]); R(-15, -18, 30, 1, AG[3]); R(-15, -15, 30, 1, AG[0]);
        R(-5, -9, 9, 1, '#5A6A5A'); R(-12, -1, 3, 2, IRON); R(9, -1, 3, 2, IRON);
      });
    },
    crates: function (e) {
      var k = e ? ((e.x * 7 + e.y * 3) % 3) : 0;
      return sprite('city:crates:' + k, 28, 30, 14, 26, function (R, g) {
        shade(R, g, 13, 3, 0.45);
        if (k === 0) {                                        /* wooden crates with stenciled arrow */
          crate(R, -12, -12, 12); crate(R, 0, -11, 11); crate(R, -7, -23, 11);
          R(-3, -20, 3, 1, CREAM); R(-2, -21, 1, 3, CREAM);
        } else if (k === 1) {                                 /* taped cardboard cartons + leaning crowbar */
          R(-11, -11, 12, 11, '#584434'); R(-11, -11, 12, 1, '#785E48'); R(-7, -11, 4, 3, '#A89472');
          R(1, -9, 10, 9, '#4A3A2C'); R(4, -9, 4, 2, '#9A8868');
          R(-6, -20, 11, 9, '#624C3A'); R(-2, -20, 3, 3, '#B6A27C');
          R(10, -16, 2, 15, AW[2]); R(9, -17, 3, 2, PL[4]); /* leaning red crowbar */
        } else {                                              /* plastic milk-crate stack */
          for (var mc = 0; mc < 2; mc++) {
            var my = -10 - mc * 9;
            R(-9 + mc * 2, my, 14, 9, mc ? '#284C5E' : '#582832');
            R(-9 + mc * 2, my, 14, 1, mc ? '#4C8298' : '#8C4452');
            for (var mx = -7 + mc * 2; mx < 4 + mc * 2; mx += 3) R(mx, my + 2, 2, 5, '#0F1016');
          }
        }
      });
    },
    pallets: function () {
      return sprite('city:pallets', 28, 16, 14, 13, function (R, g) {
        shade(R, g, 12, 2, 0.4);
        for (var l = 0; l < 3; l++) {
          var y = -3 - l * 3;
          R(-11, y, 22, 2, WD[2]); R(-11, y, 22, 1, WD[3]); R(-10, y + 2, 3, 1, WD[0]); R(-1, y + 2, 3, 1, WD[0]); R(8, y + 2, 3, 1, WD[0]);
        }
      });
    },
    bags: function () {
      return sprite('city:bags', 22, 16, 11, 13, function (R, g) {
        shade(R, g, 9, 2, 0.4);
        blob(R, -4, -4, 5, 4, '#14121A'); blob(R, 3, -5, 5, 5, '#18161F'); blob(R, -1, -9, 4, 3, '#1C1A24');
        R(1, -8, 2, 1, '#3A3648'); R(-6, -6, 1, 1, '#3A3648'); R(3, -12, 2, 2, '#14121A');
      });
    },
    barrel: function (e) {
      var k = e ? ((e.x + e.y) % 3) : 0;
      return sprite('city:barrel:' + k, 14, 22, 7, 18, function (R, g) {
        shade(R, g, 6, 2, 0.4);
        var pal = k === 0 ? AW : AG;
        R(-5, -14, 10, 14, pal[1]); R(-5, -14, 3, 14, pal[2]); R(4, -14, 1, 14, pal[0]);
        R(-5, -11, 10, 1, pal[0]); R(-5, -4, 10, 1, pal[0]);
        R(-5, -16, 10, 2, pal[3]); R(-4, -16, 8, 1, pal[0]);
        if (k === 1) { R(-5, -9, 10, 2, YL[1]); R(-5, -9, 3, 2, YL[2]); } /* yellow hazard stripe */
        if (k === 2) { R(1, -16, 4, 5, '#9A9284'); R(2, -16, 2, 4, CREAM); } /* draped shop rag */
      });
    },
    bulb: function (e) {
      /* 6 unique grounded festoon strings via BULB_STRINGS + hand SAG table + 1 dead bulb per string */
      var bkey = e ? (e.x + ',' + e.y) : '27,9';
      var cfg = BULB_STRINGS[bkey] || BULB_STRINGS['27,9'];
      return sprite('city:bulb:' + bkey, 56, 48, 28, 45, function (R, g) {
        g.globalAlpha = 0.4;
        blob(R, -24, 0, 3, 1, '#000000'); blob(R, 24, 0, 3, 1, '#000000');
        g.globalAlpha = 1;
        R(-25, -36, 2, 36, IRON); R(-25, -36, 1, 36, IRON_HI); R(-26, -1, 4, 2, IRON);
        R(23, -36, 2, 36, IRON); R(23, -36, 1, 36, IRON_HI); R(22, -1, 4, 2, IRON);
        for (var i = -24; i <= 24; i++) {
          var si = Math.round((i + 24) / 3);
          var sag = SAG[Math.min(16, Math.max(0, si))] + (si > 3 && si < 13 ? cfg.extra : 0);
          R(i, -34 + sag, 1, 1, IRON);
        }
        for (var p = 0; p < 4; p++) {
          var px = -14 + p * 9, spi = Math.round((px + 24) / 3);
          var py = -34 + SAG[spi] + cfg.extra;
          R(px - 1, py + 1, 3, 1, cfg.cols[p]); R(px, py + 2, 1, 1, cfg.cols[p]);
        }
        for (var bi = 0; bi < 5; bi++) {
          var bx = -18 + bi * 9, sbi = Math.round((bx + 24) / 3);
          var by = -34 + SAG[sbi] + cfg.extra;
          if (bi === cfg.dead) { R(bx - 1, by + 1, 2, 2, IRON_HI); }
          else { R(bx - 1, by + 1, 2, 2, WN[3]); R(bx - 1, by + 1, 1, 1, WN[4]); }
        }
      });
    },
    neonglow: function () {
      /* "someone has written NEU on the wall. someone else has crossed it out and written it again, worse." */
      return sprite('city:neonglow', 38, 24, 19, 36, function (R) {
        word(R, 'NEU', -9, -32, NC[2], NC[0]);
        /* jagged spray-painted magenta/charcoal slash crossing out original NEU */
        for (var sx = -10; sx <= 10; sx++) {
          var sy = -27 - Math.round(sx * 0.28);
          R(sx, sy, 2, 1, '#140E18'); R(sx, sy - 1, 1, 1, NP[1]);
        }
        /* crooked, lumpy second "NEU" scrawled worse right underneath */
        R(-11, -21, 1, 5, NC[2]); R(-10, -20, 1, 2, NC[1]); R(-9, -19, 1, 2, NC[2]); R(-8, -22, 1, 5, NC[2]);
        R(-5, -21, 4, 1, NC[2]); R(-5, -19, 3, 1, NC[1]); R(-5, -17, 5, 1, NC[2]); R(-5, -21, 1, 5, NC[2]);
        R(2, -22, 1, 4, NC[2]); R(3, -17, 3, 1, NC[1]); R(6, -21, 1, 4, NC[2]); R(6, -16, 1, 1, NC[0]);
      });
    },
    neonpink: function () {
      return sprite('city:neonpink', 30, 14, 15, 32, function (R) {
        word(R, 'OPEN', -12, -28, NP[2], NP[0]);
      });
    },
    stallback: function () {
      /* "Nine pieces of junk and one thing that matters, and the only difference is that one of them is lit." */
      return sprite('city:stallback', 48, 46, 24, 42, function (R, g) {
        shade(R, g, 19, 3, 0.4);
        R(-18, -34, 2, 34, WD[1]); R(16, -34, 2, 34, WD[0]); R(-18, -34, 1, 34, WD[2]);
        R(-16, -26, 32, 22, WD[0]); R(-16, -19, 32, 1, WD[2]); R(-16, -11, 32, 1, WD[2]);
        /* crooked hanging wooden price board on the left post */
        R(-22, -26, 6, 9, WD[1]); R(-21, -25, 4, 7, '#1B191C');
        R(-20, -24, 3, 1, CREAM); R(-20, -22, 2, 1, '#8C8474'); R(-20, -20, 3, 1, NC[2]);
        /* top shelf: muted junk silhouettes (bent nail, torn map, dusty jar, chair leg) */
        R(-14, -22, 3, 1, PL[3]); R(-12, -23, 1, 2, PL[4]);                    /* bent nail */
        R(-9, -24, 4, 4, '#8A806E'); R(-8, -23, 2, 1, '#5A5248');              /* half a map */
        R(-3, -24, 3, 5, '#4A5452'); R(-2, -25, 1, 1, '#7A8684');              /* jar of something */
        R(3, -24, 2, 5, WD[2]); R(5, -21, 2, 2, WD[1]);                        /* chair leg */
        R(9, -23, 3, 3, '#7C7258'); R(10, -22, 1, 1, '#1A1816');               /* wrong pocket watch */
        /* middle shelf: muted dry sock + ONE GLOWING RECALL POTION dead-center! */
        R(-13, -15, 3, 4, '#6A666E'); R(-11, -13, 2, 2, '#58545C');            /* dry sock */
        R(-6, -15, 4, 4, '#54463C');                                           /* smaller stall box */
        R(-1, -17, 3, 2, '#A4DCE8'); R(-2, -15, 5, 4, NC[1]);                  /* THE RECALL POTION */
        R(-1, -15, 3, 3, NC[2]); R(0, -15, 1, 2, '#FFFFFF');
        R(6, -15, 4, 4, '#4E4A48'); R(11, -14, 3, 3, '#625A52');               /* misc junk */
        for (var s = 0; s < 8; s++) {                         /* the awning, striped */
          var c = s & 1 ? AW[2] : CREAM;
          R(-20 + s * 5, -40, 5, 8, c); R(-19 + s * 5, -32, 3, 1, c);
        }
        R(-20, -41, 40, 1, AW[3]); R(-20, -33, 40, 1, AW[0]);
      });
    },
    stallfront: function () {
      return sprite('city:stallfront', 44, 24, 22, 18, function (R, g) {
        shade(R, g, 18, 3, 0.45);
        R(-18, -12, 36, 12, WD[1]);
        for (var i = -18; i < 18; i += 6) R(i, -12, 1, 12, WD[0]);
        R(-19, -14, 38, 3, WD[2]); R(-19, -14, 38, 1, WD[3]);
        /* muted junk on counter + warm counter lantern */
        R(-14, -17, 3, 3, '#586264'); R(-9, -17, 3, 3, '#726658'); R(-5, -16, 3, 2, '#545058');
        R(8, -17, 4, 3, '#6C5E50'); R(13, -17, 3, 3, '#5A5862');
        R(1, -20, 4, 6, IRON); R(2, -19, 2, 4, WN[3]); R(2, -19, 1, 1, WN[4]);   /* a lantern on the counter */
      });
    },
    axe: function () {
      return sprite('city:axe', 18, 26, 9, 22, function (R, g) {
        shade(R, g, 4, 1, 0.35);
        for (var k = 0; k < 18; k++) R(-3 + (k >> 2), -1 - k, 2, 1, k & 3 ? WD[2] : WD[1]);
        R(0, -21, 6, 5, PL[3]); R(0, -21, 6, 1, PL[4]); R(5, -21, 1, 5, '#E0DCE8'); R(-1, -20, 2, 3, PL[2]);
      });
    },
    fountain: function () {
      return sprite('city:fountain', 56, 56, 28, 50, function (R, g) {
        g.globalAlpha = 0.4; blob(R, 2, -2, 24, 4, '#000000'); g.globalAlpha = 1;
        blob(R, 0, -12, 24, 13, CB[0]);
        blob(R, 0, -14, 24, 13, PV[3]); blob(R, -1, -15, 22, 11, PV[4]);
        blob(R, 0, -14, 21, 11, PV[2]);
        blob(R, 0, -14, 19, 9, CN[2]); blob(R, -3, -16, 13, 5, CN[3]);
        /* 3 crisp gold/silver wished coins resting in the basin water */
        R(-11, -13, 1, 1, WN[3]); R(9, -15, 1, 1, '#D8E0E8'); R(6, -11, 1, 1, WN[3]);
        R(-2, -30, 4, 16, PL[2]); R(-2, -30, 1, 16, PL[4]); R(1, -30, 1, 16, PL[1]);
        blob(R, 0, -30, 7, 2, PV[3]); R(-7, -29, 14, 1, PV[1]);
        blob(R, 0, -31, 5, 1, CN[3]);
        R(-1, -37, 2, 6, PL[3]); R(-1, -37, 1, 6, PL[4]);
      });
    },
    tree: function (e) {
      var tk = (e && TREE_KIND[e.x + ',' + e.y]) || 'lime';
      return sprite('city:tree:' + tk, 40, 58, 20, 54, function (R, g) {
        if (tk === 'poplar') {
          /* Tall slender columnar poplar (77,4) */
          shade(R, g, 8, 2, 0.45);
          R(-2, -16, 4, 16, '#241C20'); R(-2, -16, 1, 16, '#3E3036');
          blob(R, 0, -34, 7, 19, PK[0]); blob(R, 0, -35, 6, 17, PK[1]);
          blob(R, -1, -38, 4, 12, PK[2]); R(-3, -46, 2, 6, PK[3]); R(-2, -50, 2, 3, PK[4]);
        } else if (tk === 'willow') {
          /* Broad cascading weeping willow with hanging vine curtains (67,10) */
          shade(R, g, 15, 3, 0.45);
          R(-3, -24, 6, 24, '#241C20'); R(-3, -24, 2, 24, '#3E3036');
          blob(R, 0, -33, 17, 10, PK[0]); blob(R, -1, -35, 15, 8, PK[2]); blob(R, -4, -38, 9, 5, PK[3]);
          for (var wx = -14; wx <= 14; wx += 4) {
            var wh = 12 + ((wx * wx) & 7);
            R(wx, -30, 2, wh, (wx & 4) ? PK[2] : PK[1]); R(wx, -29, 1, wh - 2, PK[3]);
          }
        } else if (tk === 'deadkite') {
          /* Gnarled bare dead tree with a bright crimson diamond kite & white tail snagged in branches (77,10) */
          shade(R, g, 9, 2, 0.4);
          R(-2, -26, 4, 26, '#282226'); R(-2, -26, 1, 26, '#443C42');
          R(-9, -32, 8, 2, '#342C32'); R(-11, -37, 2, 6, '#3C343A');
          R(2, -30, 9, 2, '#282226'); R(9, -38, 2, 9, '#3C343A'); R(-3, -42, 2, 16, '#342C32');
          R(-7, -41, 5, 1, '#443C42'); R(1, -39, 6, 1, '#342C32');
          /* Snagged crimson diamond kite + dangling bowed white tail! */
          R(6, -42, 5, 5, AW[2]); R(7, -43, 3, 7, AW[3]); R(8, -42, 1, 5, '#E85858');
          R(8, -36, 1, 3, CREAM); R(9, -33, 1, 3, CREAM); R(7, -30, 2, 1, CREAM); R(10, -28, 2, 1, CREAM);
        } else if (tk === 'alder') {
          /* Scrubby canal-edge alder leaning north/left toward the water (16,37) */
          shade(R, g, 10, 3, 0.42);
          R(-2, -12, 4, 12, '#282022'); R(-5, -22, 4, 12, '#282022'); R(-5, -22, 1, 12, '#423638');
          R(1, -18, 3, 10, '#221A1C');
          blob(R, -7, -27, 10, 7, PK[0]); blob(R, -8, -28, 9, 6, PK[1]); blob(R, -10, -30, 6, 4, PK[3]);
          blob(R, 2, -23, 7, 5, PK[1]); blob(R, 1, -24, 5, 3, PK[2]);
          R(-12, -32, 3, 1, PK[4]);
        } else {
          /* Round city lime tree (68,3 & default) */
          shade(R, g, 11, 3, 0.45);
          R(-6, -3, 12, 4, IRON); R(-5, -2, 1, 2, RF[2]); R(-2, -2, 1, 2, RF[2]); R(1, -2, 1, 2, RF[2]); R(4, -2, 1, 2, RF[2]);
          R(-2, -22, 4, 20, '#241C20'); R(-2, -22, 1, 20, '#3E3036');
          blob(R, 1, -31, 14, 11, PK[0]); blob(R, 0, -32, 13, 10, PK[1]); blob(R, -2, -34, 10, 8, PK[2]); blob(R, -4, -37, 6, 5, PK[3]);
          R(-7, -40, 2, 1, PK[4]); R(-4, -41, 3, 1, PK[4]); R(-9, -36, 1, 1, PK[4]); R(-1, -39, 1, 1, PK[4]);
        }
      });
    },
    parasol: function (e) {
      var k = (e && e.k) || 0;
      return sprite('city:parasol:' + k, 40, 50, 20, 46, function (R, g) {
        shade(R, g, 13, 3, 0.4);
        R(-13, -8, 5, 2, IRON); R(-13, -8, 1, 8, IRON); R(-9, -8, 1, 8, IRON); R(-13, -14, 1, 6, IRON_HI);
        R(8, -8, 5, 2, IRON); R(8, -8, 1, 8, IRON); R(12, -8, 1, 8, IRON); R(12, -14, 1, 6, IRON_HI);
        R(-1, -11, 2, 11, IRON); blob(R, 0, -12, 7, 2, PL[3]); R(-6, -13, 4, 1, PL[4]);
        if (k === 0) {                                        /* burgundy-and-cream striped + pigeon perched on chair back */
          R(10, -17, 4, 3, '#585868'); R(11, -19, 2, 2, '#6A6A7A'); R(13, -18, 1, 1, '#C8901E');
          R(0, -38, 1, 26, IRON_HI);
          blob(R, 0, -37, 16, 5, AW[0]); blob(R, 0, -39, 15, 5, AW[2]); blob(R, -4, -41, 8, 2, AW[3]);
          for (var i = -14; i < 15; i += 4) R(i, -35, 2, 2, (i >> 2) & 1 ? CREAM : AW[1]);
          R(-1, -45, 2, 2, AW[3]);
        } else if (k === 1) {                                 /* weathered green slightly tilted/furled + soggy menu */
          R(-3, -14, 5, 2, '#ACA496'); R(-2, -14, 3, 1, '#6A6258'); /* abandoned soggy menu */
          R(0, -37, 1, 25, IRON_HI);
          blob(R, 1, -35, 11, 6, AG[0]); blob(R, 1, -37, 10, 6, AG[2]); blob(R, -2, -39, 5, 3, AG[3]);
          R(-7, -32, 15, 2, AG[1]); R(-1, -44, 2, 2, AG[3]);
        } else {                                              /* dark teal + forgotten teacup */
          R(2, -14, 2, 2, '#D8D0C0');
          R(0, -38, 1, 26, IRON_HI);
          blob(R, 0, -37, 16, 5, '#10222A'); blob(R, 0, -39, 15, 5, '#224652'); blob(R, -4, -41, 8, 2, '#366876');
          for (var j = -14; j < 15; j += 4) R(j, -35, 2, 2, (j >> 2) & 1 ? CREAM : '#1A3640');
          R(-1, -45, 2, 2, '#366876');
        }
      });
    },
    pigeons: null,                                            /* drawn live: they bob */
    duck: null,
    chimney: function () {
      return sprite('city:chimney', 16, 32, 8, 28, function (R, g) {
        shade(R, g, 6, 2, 0.4);
        R(-5, -22, 10, 22, BR[2]); R(-5, -22, 2, 22, BR[3]); R(3, -22, 2, 22, BR[1]);
        for (var k = -20; k < 0; k += 4) R(-5, k, 10, 1, BR[1]);
        R(-6, -24, 12, 2, PL[3]); R(-6, -24, 12, 1, PL[4]);
        R(-3, -27, 2, 3, AW[2]); R(1, -27, 2, 3, AW[1]);
      });
    },
    tank: function () {
      return sprite('city:tank', 30, 44, 15, 40, function (R, g) {
        shade(R, g, 12, 3, 0.45);
        R(-10, -12, 2, 12, IRON); R(8, -12, 2, 12, IRON); R(-1, -12, 2, 12, IRON);
        R(-12, -32, 24, 20, WD[1]);
        for (var i = -12; i < 12; i += 4) R(i, -32, 1, 20, WD[0]);
        R(-12, -32, 2, 20, WD[2]);
        R(-12, -28, 24, 1, IRON); R(-12, -17, 24, 1, IRON);
        for (var k = 0; k < 5; k++) R(-12 + k * 2, -33 - k, 24 - k * 4, 1, k & 1 ? RF[3] : RF[2]);
      });
    },
    flowers: function (e) {
      var k = e ? ((e.x + e.y) % 3) : 0;
      return sprite('city:flowers:' + k, 20, 14, 10, 11, function (R) {
        R(-8, -5, 16, 5, '#2A1E1A'); R(-8, -6, 16, 1, PV[3]); R(-8, -6, 1, 6, PV[3]);
        var c = k === 0 ? ['#9FB8D8', '#C8A0D8', '#B892FF', '#8C2F4A']
              : k === 1 ? ['#EEA82F', '#D85242', '#F2D874', '#B8384A']
              : ['#E8E0D0', '#7CCAE0', '#D8E8F4', '#9AC8A4'];
        for (var i = 0; i < 7; i++) { R(-7 + i * 2, -5 + (i & 1), 1, 2, PK[3]); R(-7 + i * 2, -6 + (i & 1), 1, 1, c[i % 4]); }
      });
    },
    board: function () {
      return sprite('city:board', 32, 40, 16, 37, function (R, g) {
        shade(R, g, 12, 2, 0.4);
        R(-12, -20, 2, 20, IRON); R(10, -20, 2, 20, IRON);
        R(-14, -34, 28, 14, '#0E0C10'); R(-14, -34, 28, 1, IRON_HI); R(-14, -21, 28, 1, IRON);
        for (var r = 0; r < 3; r++) for (var c = 0; c < 12; c++) if (hash(c, r, 90) > 0.25) R(-12 + c * 2, -32 + r * 4, 1, 2, c < 3 ? WN[2] : WN[1]);
      });
    },
    bollard: function () {
      return sprite('city:bollard', 8, 16, 4, 13, function (R, g) {
        shade(R, g, 3, 1, 0.4);
        R(-2, -9, 4, 9, IRON); R(-2, -9, 1, 9, IRON_HI); R(-3, -10, 6, 1, IRON_HI); R(-2, -7, 4, 1, '#8A8578');
      });
    },
    workbench: function () {
      return sprite('city:workbench', 38, 32, 19, 28, function (R, g) {
        shade(R, g, 16, 2, 0.4);
        R(-15, -10, 2, 10, WD[0]); R(13, -10, 2, 10, WD[0]); R(-15, -5, 30, 1, WD[1]);
        R(-16, -14, 32, 4, WD[2]); R(-16, -14, 32, 1, WD[3]); R(-16, -11, 32, 1, WD[0]);
        R(10, -18, 5, 4, PL[2]); R(10, -18, 5, 1, PL[4]); R(14, -16, 3, 1, IRON_HI);
        R(-12, -16, 9, 2, PL[3]); R(-12, -16, 9, 1, PL[4]); R(-3, -16, 3, 2, WD[1]);
        R(0, -17, 2, 3, AW[2]); R(3, -16, 5, 2, PL[1]);
        /* warm glowing mechanic's clamp-lamp on the left corner */
        R(-15, -24, 1, 10, IRON_HI); R(-15, -25, 5, 1, IRON_HI);
        R(-12, -24, 4, 2, AW[2]); R(-11, -22, 2, 2, WN[3]); R(-11, -22, 1, 1, WN[4]);
      });
    },
    sprinkler: function () {
      return sprite('city:sprinkler', 8, 8, 4, 5, function (R) { R(-1, -3, 2, 3, PL[2]); R(-1, -3, 1, 1, PL[4]); });
    },
    postbox: function () {
      return sprite('city:postbox', 14, 24, 7, 21, function (R, g) {
        shade(R, g, 5, 2, 0.45);
        R(-4, -15, 8, 15, '#5A1624'); R(-4, -15, 3, 15, '#7E2232'); R(3, -15, 1, 15, '#380C16');
        R(-5, -17, 10, 2, '#7E2232'); R(-4, -19, 8, 2, '#9A3242'); R(-3, -19, 4, 1, '#BC5262');
        R(-3, -12, 6, 2, '#14080C'); R(-3, -13, 6, 1, '#C8A854'); /* brass mail slot */
        R(-2, -7, 4, 3, '#D0C6B2'); R(-1, -6, 2, 1, '#3A322C');  /* collection time plate */
        R(-5, -1, 10, 1, IRON);
      });
    },
    bikerack: function () {
      return sprite('city:bikerack', 30, 22, 15, 19, function (R, g) {
        shade(R, g, 12, 2, 0.4);
        /* wrought-iron U-hoops */
        for (var hx = -11; hx <= 5; hx += 8) {
          R(hx, -9, 1, 9, IRON_HI); R(hx + 5, -9, 1, 9, IRON); R(hx, -10, 6, 1, IRON_HI);
        }
        /* parked midnight bicycle leaning on left hoops */
        blob(R, -9, -4, 3, 3, IRON); blob(R, -9, -4, 2, 2, '#1A1C26');
        blob(R, 3, -4, 3, 3, IRON); blob(R, 3, -4, 2, 2, '#1A1C26');
        R(-8, -7, 10, 1, '#4C6478'); R(-5, -11, 1, 5, '#4C6478'); R(1, -12, 1, 7, '#648298');
        R(-7, -12, 4, 1, WD[1]); R(-1, -13, 5, 1, IRON_HI); /* saddle + handlebars */
        R(3, -11, 2, 1, WN[3]); /* faint reflector */
      });
    },
    newspaper: function (e) {
      var k = e ? ((e.x * 7 + e.y * 3) % 3) : 0;
      return sprite('city:newspaper:' + k, 16, 10, 8, 7, function (R) {
        if (k === 0) {                                        /* folded tabloid + dark photo block */
          R(-5, -3, 9, 5, '#141418'); R(-5, -4, 8, 5, '#ACA496'); R(-5, -4, 8, 1, '#CCC4B6');
          R(-4, -3, 3, 2, '#2A3446'); R(0, -2, 2, 1, '#58544E'); R(-4, 0, 5, 1, '#706A62');
        } else if (k === 1) {                                 /* wind-spread broadsheet + crimson masthead photo */
          R(-7, -4, 14, 6, '#141418'); R(-7, -5, 6, 6, '#B8B0A2'); R(0, -4, 6, 5, '#A49C8E');
          R(-6, -4, 4, 2, '#78343C'); R(-6, -1, 4, 1, '#706A62'); R(1, -3, 3, 2, '#2A3A36');
        } else {                                              /* damp crumpled paper ball + portrait page */
          blob(R, -2, -2, 3, 2, '#9A9284'); R(-3, -3, 2, 1, '#CCC4B6');
          R(2, -2, 4, 3, '#8A8276'); R(3, -1, 2, 2, '#343A4A');
        }
      });
    },
    chalkboard: function () {
      return sprite('city:chalkboard', 16, 20, 8, 17, function (R, g) {
        shade(R, g, 6, 2, 0.4);
        R(-5, -14, 10, 14, WD[1]); R(-5, -14, 1, 14, WD[3]); R(4, -14, 1, 14, WD[0]);
        R(-4, -13, 8, 10, '#14191C');
        R(-3, -11, 5, 1, CREAM); R(-3, -9, 6, 1, '#98B8A8'); R(-3, -7, 4, 1, WN[3]);
        R(-4, -2, 2, 2, WD[0]); R(2, -2, 2, 2, WD[0]);
      });
    },
    steamgrate: function (e) {
      var k = e ? ((hash(e.x, e.y, 15) * 3) | 0) : 0;
      return sprite('city:steamgrate:' + k, 16, 12, 8, 8, function (R) {
        if (k === 0) {                                        /* square iron louvre */
          R(-6, -4, 12, 7, '#090A0E'); R(-6, -4, 12, 1, IRON_HI); R(-6, 2, 12, 1, IRON);
          for (var gx = -5; gx <= 5; gx += 2) R(gx, -3, 1, 5, '#2A2D3A');
        } else if (k === 1) {                                 /* round municipal crest manhole */
          blob(R, 0, -1, 6, 4, '#090A0E'); blob(R, 0, -1, 5, 3, '#222430');
          R(-3, -2, 6, 1, IRON_HI); R(-1, -3, 2, 4, '#14151C'); R(-3, 0, 6, 1, '#14151C');
        } else {                                              /* narrow slotted storm drain */
          R(-7, -2, 14, 4, '#090A0E'); R(-7, -2, 14, 1, IRON_HI);
          R(-5, -1, 4, 2, '#242834'); R(1, -1, 4, 2, '#242834');
        }
      });
    },
    sockmat: function () {
      /* tattered burgundy market rug + milk crate of mismatched socks + bright "good ones" pile on LEFT */
      return sprite('city:sockmat', 28, 18, 14, 13, function (R) {
        R(-12, -5, 24, 9, AW[0]); R(-11, -4, 22, 7, AW[1]); R(-10, -3, 20, 5, AW[2]);
        R(-13, -4, 1, 7, CREAM); R(12, -4, 1, 7, CREAM);      /* tattered fringe */
        /* bright neat pile of "the good ones" explicitly on the LEFT side */
        R(-9, -6, 6, 4, '#DCE4EE'); R(-8, -7, 4, 2, '#FFFFFF'); R(-7, -5, 2, 1, NC[2]);
        /* milk crate overflowing with mismatched socks on the right */
        R(1, -9, 9, 8, WD[1]); R(1, -9, 9, 1, WD[3]); R(2, -8, 7, 5, WD[0]);
        R(2, -10, 3, 3, PK[3]); R(5, -11, 3, 4, WN[2]); R(7, -9, 3, 3, NP[2]); R(4, -7, 2, 2, NC[1]);
      });
    },
    mapbooth: function () {
      /* ground cloth with crooked unrolled street maps + bucket of rolled map tubes */
      return sprite('city:mapbooth', 28, 18, 14, 13, function (R) {
        R(-12, -5, 24, 9, '#1B2230'); R(-11, -4, 22, 7, '#2A3648');
        /* unrolled crooked parchment maps with visibly wrong red/blue street lines */
        R(-9, -6, 11, 7, '#CFC4A8'); R(-8, -5, 9, 5, '#E4DAC0');
        R(-7, -4, 5, 1, AW[2]); R(-5, -3, 1, 3, AW[2]); R(-3, -4, 4, 1, NC[0]); R(-6, -1, 6, 1, '#5A5248');
        /* bucket of rolled map tubes on the right */
        R(4, -8, 6, 7, IRON); R(5, -8, 4, 6, PL[2]); R(5, -8, 4, 1, PL[4]);
        R(5, -11, 2, 4, CREAM); R(7, -12, 2, 5, '#C4B898'); R(6, -10, 1, 2, AW[2]);
      });
    },
    upsidetable: function () {
      /* "a table, technically. two chairs upside-down on it." + painted soup bowl */
      return sprite('city:upsidetable', 28, 30, 14, 26, function (R, g) {
        shade(R, g, 11, 3, 0.45);
        /* dark wrought-iron round bistro table */
        R(-1, -11, 2, 11, IRON); R(-5, -1, 10, 2, IRON);
        blob(R, 0, -12, 10, 3, PL[2]); blob(R, 0, -13, 9, 2, PL[4]);
        /* painted soup bowl on rim */
        R(-9, -14, 4, 2, CREAM); R(-8, -14, 2, 1, WN[2]);
        /* TWO wooden cafe chairs upside-down on top (legs sticking skyward!) */
        R(-7, -17, 6, 3, WD[2]); R(-7, -17, 6, 1, WD[3]);
        R(-7, -23, 1, 6, WD[2]); R(-2, -23, 1, 6, WD[1]); R(-6, -21, 4, 1, WD[0]); /* chair 1 legs up */
        R(1, -18, 6, 3, WD[1]); R(1, -18, 6, 1, WD[3]);
        R(1, -24, 1, 6, WD[2]); R(6, -24, 1, 6, WD[1]); R(2, -22, 4, 1, WD[0]);    /* chair 2 legs up */
      });
    },
    clothesline: function () {
      /* rooftop clothesline with dangling dark-goth shirts & socks */
      return sprite('city:clothesline', 44, 34, 22, 31, function (R, g) {
        g.globalAlpha = 0.35; blob(R, -18, 0, 3, 1, '#000000'); blob(R, 18, 0, 3, 1, '#000000'); g.globalAlpha = 1;
        R(-19, -27, 2, 27, IRON); R(-19, -27, 1, 27, IRON_HI);
        R(17, -27, 2, 27, IRON); R(17, -27, 1, 27, IRON_HI);
        for (var cx = -18; cx <= 18; cx++) R(cx, -24 + Math.round(3 * (1 - cx * cx / 324)), 1, 1, PL[3]);
        /* dark shirt, striped sock, plum sweater */
        R(-12, -22, 6, 7, '#22202E'); R(-13, -21, 8, 2, '#343044');
        R(-2, -21, 3, 5, '#6C6478'); R(-1, -17, 3, 2, CREAM);
        R(6, -22, 7, 6, '#3B1E2E'); R(5, -21, 9, 2, '#542A40');
      });
    },
    birdbath: function () {
      /* weathered mossy stone birdbath with glinting moonlight puddle */
      return sprite('city:birdbath', 20, 24, 10, 21, function (R, g) {
        shade(R, g, 7, 2, 0.42);
        R(-5, -2, 10, 2, PV[2]); R(-2, -13, 4, 11, PV[2]); R(-2, -13, 1, 11, PV[4]);
        R(-2, -6, 3, 3, PK[2]);                               /* creeping moss */
        blob(R, 0, -14, 8, 3, PV[3]); blob(R, 0, -15, 7, 2, PV[4]);
        blob(R, 0, -15, 5, 1, CN[3]); R(-2, -15, 3, 1, '#B8D4EE'); /* moonlit basin */
      });
    },
    fishgear: function () {
      /* tackle box, soggy 2019 trophy leather boot & bamboo rod angled south over the canal */
      return sprite('city:fishgear', 24, 34, 12, 14, function (R, g) {
        shade(R, g, 9, 2, 0.4);
        /* weathered green tackle box */
        R(-10, -6, 8, 6, AG[1]); R(-10, -6, 8, 1, AG[3]); R(-8, -8, 4, 2, IRON_HI); R(-7, -4, 2, 1, WN[2]);
        /* soggy leather trophy boot propped upright */
        R(4, -9, 4, 8, WD[1]); R(4, -9, 2, 8, WD[2]); R(4, -2, 6, 2, WD[0]); R(5, -9, 2, 1, PK[3]); /* canal moss */
        /* bamboo rod extending south over water + taut fishing line */
        for (var rd = 0; rd < 11; rd++) R(-1 + (rd >> 2), -8 + rd, 1, 2, rd & 1 ? WD[3] : WD[2]);
        R(2, 3, 1, 13, '#98B0C8');                            /* taut line into water */
      });
    },
    rowboat: function () {
      /* small tethered wooden rowboat moored at west canal quay */
      return sprite('city:rowboat', 28, 16, 14, 10, function (R, g) {
        g.globalAlpha = 0.45; blob(R, 0, 2, 12, 4, CN[0]); g.globalAlpha = 1;
        R(-6, -9, 1, 6, CREAM);                               /* mooring rope to quay ring */
        blob(R, 0, 0, 11, 4, WD[0]); blob(R, 0, -1, 10, 3, WD[2]); blob(R, 0, -1, 8, 2, WD[1]);
        R(-5, -3, 1, 4, WD[3]); R(1, -3, 1, 4, WD[3]);        /* thwarts */
        R(-3, -2, 6, 1, PL[4]);                               /* resting oar */
      });
    },
    garagegear: function () {
      /* propped rubber spare tire + dented red oil can beside GARAGE door */
      return sprite('city:garagegear', 18, 16, 9, 13, function (R, g) {
        shade(R, g, 7, 2, 0.4);
        blob(R, -3, -6, 5, 5, '#121218'); blob(R, -3, -6, 3, 3, '#282834'); blob(R, -3, -6, 1, 1, '#0C0C10');
        R(3, -7, 4, 7, AW[2]); R(3, -7, 1, 7, AW[3]); R(4, -9, 2, 2, PL[4]); /* dented red oil can */
      });
    },
    suitcase: function () {
      /* forgotten vintage leather suitcase with travel stickers on station platform */
      return sprite('city:suitcase', 18, 16, 9, 13, function (R, g) {
        shade(R, g, 7, 2, 0.4);
        R(-7, -9, 14, 9, WD[1]); R(-7, -9, 14, 1, WD[3]); R(-7, -9, 1, 9, WD[2]); R(6, -9, 1, 9, WD[0]);
        R(-3, -11, 6, 2, IRON_HI); R(-2, -10, 4, 1, WD[0]);   /* leather handle */
        R(-4, -9, 1, 9, '#C4A054'); R(3, -9, 1, 9, '#C4A054'); /* brass straps */
        R(-1, -7, 3, 2, AW[3]); R(0, -4, 2, 2, NC[2]);        /* colorful travel stickers */
      });
    }
  };

  /* live parts: the cat blinks/flicks, birds hop/peck, ducks ripple, steam & lanterns breathe */
  var CAT_FLICK = [-1, 0, 1, 0];
  var LAMP_MOTH: any[] = [[-6, -42], [-4, -44], [3, -43], [6, -40], [2, -37], [-5, -39]];
  function q(g, d, x, y, w, h, col) {
    g.fillStyle = col;
    g.fillRect(d.sx + x * d.S, d.sy + y * d.S, w * d.S, h * d.S);
  }
  function cat(g, e, d) {
    var ct = CAT_COAT[e.x] || CAT_COAT[12];
    var B = ct.B, K = ct.K, Wt = ct.bib, P = '#E88AA0', E2 = ct.eye, dx = e.dx || 0, dy = e.dy || 0;
    var st0 = still(), now = d.now;
    g.globalAlpha = 0.4; q(g, d, dx - 6, dy - 1, 12, 2, '#000000'); g.globalAlpha = 1;
    if (e.pose === 'sleep') {                                  /* loaf pose (grey tabby w/ 3 dark stripes at 74!) */
      q(g, d, dx - 6, dy - 6, 12, 5, K); q(g, d, dx - 5, dy - 6, 10, 4, B); q(g, d, dx - 5, dy - 6, 4, 1, ct.hi);
      if (ct.tabby) { q(g, d, dx - 3, dy - 6, 1, 3, K); q(g, d, dx, dy - 6, 1, 3, K); q(g, d, dx + 3, dy - 6, 1, 3, K); }
      q(g, d, dx - 8, dy - 9, 5, 4, K); q(g, d, dx - 7, dy - 8, 3, 2, B); q(g, d, dx - 8, dy - 10, 1, 1, K); q(g, d, dx - 5, dy - 10, 1, 1, K);
      q(g, d, dx - 6, dy - 7, 1, 1, K);
      q(g, d, dx - 4, dy - 2, 10, 1, K);
      var br = st0 ? 0 : (((now / 900) | 0) & 1);
      q(g, d, dx - 2, dy - 7 - br, 6, 1, K);
      var tip = !st0 && ((now + e.x * 313) % 3400) < 280 ? 1 : 0;
      q(g, d, dx + 6, dy - 2 - tip, 2, 1, K);
      if (e.x === 74) { q(g, d, dx - 7, dy - 10, 2, 1, '#C86E34'); q(g, d, dx - 6, dy - 11, 1, 1, '#E8A848'); }
      return;
    }
    var tf = st0 ? 0 : (((now / 360) | 0) + e.x) % 4;
    var flick = CAT_FLICK[tf];
    var flatEars = e.x === 16;
    var earTwitch = !st0 && !flatEars && ((now + e.x * 733) % 4800) < 150 ? 1 : 0;
    q(g, d, dx + 5, dy - 2, 5, 2, K); q(g, d, dx + 8 + flick, dy - 5, 2, 4, K); q(g, d, dx + 9 + flick, dy - 7, 1, 2, ct.hi);
    if (flatEars) {
      q(g, d, dx - 7, dy - 13, 3, 2, K); q(g, d, dx + 4, dy - 13, 3, 2, K);
    } else {
      q(g, d, dx - 5, dy - 15 + earTwitch, 2, 4 - earTwitch, ct.darkEar ? '#26222E' : K);
      q(g, d, dx + 3, dy - 15, 2, 4, K);
      q(g, d, dx - 4, dy - 14 + earTwitch, 1, 2, ct.darkEar ? '#383440' : P); q(g, d, dx + 4, dy - 14, 1, 2, P);
    }
    q(g, d, dx - 6, dy - 13, 12, 7, K); q(g, d, dx - 5, dy - 12, 10, 6, B);
    if (ct.calico) { q(g, d, dx - 5, dy - 12, 4, 3, '#C86E32'); q(g, d, dx + 2, dy - 11, 3, 3, '#262430'); }
    if (ct.cap) {
      /* Station scruff's 3px navy & gold conductor cap */
      q(g, d, dx - 5, dy - 16, 10, 3, '#1C2C4A'); q(g, d, dx - 6, dy - 14, 12, 1, '#0F182A'); q(g, d, dx - 2, dy - 15, 4, 1, '#E6C054');
    }
    var blink = !st0 && !flatEars && ((now + e.x * 521) % 3600) < 140;
    q(g, d, dx - 4, dy - 10, 2, 1, blink ? B : E2);
    if (!ct.oneEye) q(g, d, dx + 2, dy - 10, 2, 1, blink ? B : E2);
    else q(g, d, dx + 2, dy - 10, 2, 1, K); /* scruffy wink/scarred eye */
    q(g, d, dx - 1, dy - 8, 2, 1, P);
    q(g, d, dx - 5, dy - 6, 10, 6, K); q(g, d, dx - 4, dy - 6, 8, 6, B); q(g, d, dx - 2, dy - 5, 4, 4, Wt);
    if (ct.calico) { q(g, d, dx + 1, dy - 5, 3, 3, '#C86E32'); q(g, d, dx - 4, dy - 3, 2, 2, '#262430'); }
    if (ct.tux) { q(g, d, dx - 2, dy - 6, 4, 5, Wt); q(g, d, dx - 4, dy, 3, 1, Wt); q(g, d, dx + 1, dy, 3, 1, Wt); }
    else { q(g, d, dx - 4, dy, 3, 1, K); q(g, d, dx + 1, dy, 3, 1, K); }
    if (e.x === 52) { q(g, d, dx - 3, dy, 2, 3, Wt); }
    if (e.x === 49) { q(g, d, dx + 5, dy - 1, 4, 2, CREAM); q(g, d, dx + 6, dy - 1, 2, 1, AW[2]); }
    if (e.saucer) {
      q(g, d, dx + 9, dy - 2, 7, 2, '#C8C2B4'); q(g, d, dx + 10, dy - 2, 5, 1, '#E8E0D0');
      if (!st0 && (((now / 900) | 0) & 1)) q(g, d, dx + 11, dy - 2, 2, 1, '#FFFFFF');
    }
  }
  function pigeons(g, e, d) {
    var st0 = still(), now = d.now;
    var hasLandlord = (e.x === 9 && e.y === 4);
    var flockIdx = e.x === 48 ? 1 : (e.x === 58 ? 2 : 0);
    var layout = PIGEON_POS[flockIdx];
    var count = e.n ? Math.min(e.n, layout.length) : layout.length;
    q(g, d, -3, 1, 1, 1, CREAM); q(g, d, 5, -1, 1, 1, CREAM);
    for (var i = 0; i < count; i++) {
      var boss = hasLandlord && i === 1;
      var x = layout[i][0], y = layout[i][1], left = layout[i][2];
      var beat = st0 ? 1 : (((now / 360) | 0) + i * 5 + e.x) % 9;
      var peck = !boss && beat === 0 ? 1 : 0;
      var puff = boss && !st0 && (((now / 700) | 0) & 1) ? 1 : 0;
      var hop = beat === 5 ? -2 : 0;
      var stepX = beat === 5 ? (left ? -1 : 1) : 0;
      g.globalAlpha = 0.32; q(g, d, x - 2 + stepX, y - 1, boss ? 6 : 5, 1, '#000000'); g.globalAlpha = 1;
      q(g, d, x - 2 + stepX, y - 4 + hop, boss ? 6 : 5, boss ? 4 : 3, '#4A4A58');
      q(g, d, x - 2 + stepX, y - 4 + hop, boss ? 6 : 5, 1, '#6A6A7A');
      if (left) {
        q(g, d, x - 2 + stepX - peck, y - 6 + hop + peck * 2 - puff, 2, 2, '#5A5A6A');
        q(g, d, x - 1 + stepX, y - 4 + hop, 1, 1, '#3A7466');
        q(g, d, x - 3 + stepX - peck, y - 5 + hop + peck * 2 - puff, 1, 1, '#C8901E');
        q(g, d, x + 3 + stepX, y - 3 + hop, 1, 1, '#2E2E3A');
      } else {
        q(g, d, x + 2 + stepX + peck, y - 6 + hop + peck * 2 - puff, 2, 2, '#5A5A6A');
        q(g, d, x + 2 + stepX, y - 4 + hop, 1, 1, '#3A7466');
        q(g, d, x + 4 + stepX + peck, y - 5 + hop + peck * 2 - puff, 1, 1, '#C8901E');
        q(g, d, x - 3 + stepX, y - 3 + hop, 1, 1, '#2E2E3A');
      }
      if (boss) {
        q(g, d, x + (left ? -3 : 1) + stepX, y - 8 + hop - puff, 3, 2, '#EEA82F');
        q(g, d, x + (left ? -2 : 2) + stepX, y - 8 + hop - puff, 1, 1, '#FFFCE0');
      }
      if (!hop) q(g, d, x + stepX, y - 1, 1, 1, '#8C2F4A');
    }
  }
  function duck(g, e, d) {
    var st0 = still(), now = d.now;
    var bob = st0 ? 0 : (((now / 580) | 0) + e.x) & 1;
    var dip = !st0 && (((now / 480) | 0) + e.x * 3) % 7 === 0 ? 1 : 0;
    var y = -bob;
    if (e.swim) {
      /* expanding V-shaped canal wake ripples behind the paddling duck */
      var wph = st0 ? 0 : (((now / 360) | 0) + e.x) % 3;
      g.globalAlpha = 0.55;
      q(g, d, -7 - wph, -1, 3, 1, CN[4]); q(g, d, 4 + wph, -1, 3, 1, CN[4]);
      g.globalAlpha = 0.32;
      q(g, d, -10 - wph * 2, -2, 3, 1, CN[3]); q(g, d, -9 - wph * 2, 1, 4, 1, CN[3]);
      g.globalAlpha = 1;
    }
    q(g, d, -4, y - 4, 8, 3, '#5A4A36'); q(g, d, -4, y - 4, 8, 1, '#8A7A5A'); q(g, d, -5, y - 4 - (bob ? 1 : 0), 1, 1, '#4A3E2C');
    q(g, d, 2, y - 7 + dip, 3, 3, '#2F5A3A'); q(g, d, 2, y - 7 + dip, 1, 1, '#4A7A54'); q(g, d, 5, y - 6 + dip, 2, 1, '#C8901E');
  }
  function live(g, e, d) {
    var t = d.now, st0 = still();
    if (e.v === 'fountain') {
      var st = st0 ? 0 : (t / 125) | 0;
      for (var j = 0; j < 4; j++) {
        var k = (st + j * 2) % 7, side = j & 1 ? 1 : -1;
        q(g, d, side * (5 + (k >> 1)), -30 + k + (k * k >> 3), 1, 1, '#9FC8D8');
      }
      q(g, d, -1, -39 - (st0 ? 0 : st & 1), 2, 2, '#9FC8D8');
      if (!st0) {
        var rph = (t / 340) | 0;
        g.globalAlpha = 0.45;
        q(g, d, -10 + (rph % 4), -14, 4, 1, '#A4D2E4');
        q(g, d, 6 - (rph % 3), -12, 3, 1, '#A4D2E4');
        g.globalAlpha = 1;
        /* faint 1px wished-coin sparkle inside basin (~1 Hz) */
        var cp = ((t / 950) | 0) & 3;
        q(g, d, cp === 0 ? -11 : cp === 1 ? 9 : cp === 2 ? -5 : 6, cp === 0 ? -13 : cp === 1 ? -15 : cp === 2 ? -10 : -11, 1, 1, '#FFFFFF');
      }
    } else if (e.v === 'neonglow') {
      if (!st0 && ((t + e.x * 997) % 5200) < 90) {
        g.globalAlpha = 0.7; q(g, d, -12, -33, 24, 16, '#0A0A0D'); g.globalAlpha = 1;
      }
    } else if (e.v === 'neonpink') {
      /* shut cafe's OPEN neon comedically sputters _PEN or OPE_ on a slow cycle (~0.5 Hz) */
      if (!st0) {
        var nph = ((t / 1100) | 0) % 6;
        if (nph === 0) { g.globalAlpha = 0.85; q(g, d, -13, -29, 7, 7, '#0A0A0D'); g.globalAlpha = 1; }      /* _PEN */
        else if (nph === 3) { g.globalAlpha = 0.85; q(g, d, 5, -29, 7, 7, '#0A0A0D'); g.globalAlpha = 1; }   /* OPE_ */
      }
    } else if (e.v === 'busstop' && !st0) {
      /* pedestrian crosswalk signal alternating amber/red hand & dim green walker every ~3.2s */
      var walk = (((t / 3200) | 0) & 1) === 1;
      q(g, d, -4, walk ? -26 : -29, 2, walk ? 1 : 2, walk ? '#64F09C' : '#FF5C3A');
      g.globalAlpha = 0.35; q(g, d, -3, 1, 2, 1, walk ? '#64F09C' : '#FF5C3A'); g.globalAlpha = 1;
    } else if (e.v === 'lamp' && !st0) {
      /* Skip twinkle if this is the dying d_lane lamp (36,31) on its dark beat */
      if (e.x === 36 && e.y === 31) {
        var db = ((t / 340) | 0) % 23;
        if (db === 0 || db === 2) return;
      }
      var lkind = lampKind(e.x, e.y), lflip = (e.x === 14 || e.x === 16);
      var hx = lkind === 'cobra' ? (lflip ? -8 : 7) : lkind === 'bracket' ? 4 : lkind === 'twin' ? -8 : -2;
      var hy = lkind === 'cobra' ? -40 : lkind === 'bracket' ? -30 : -41;
      var lf = (((t / 640) | 0) + e.x * 3 + e.y) % 4;
      if (lf === 0) {
        q(g, d, hx, hy, 2, 1, '#FFFFFF');
        if (lkind === 'twin') q(g, d, 6, -41, 2, 1, '#FFFFFF');
      }
      var mp = (((t / 520) | 0) + e.x * 2 + e.y) % 6;
      q(g, d, LAMP_MOTH[mp][0] + (hx >> 1), LAMP_MOTH[mp][1] + (hy + 41), 1, 1, '#FFF2C8');
      if ((e.x + e.y) & 1) {
        var mp2 = (mp + 3) % 6;
        q(g, d, LAMP_MOTH[mp2][0] + 1 + (hx >> 1), LAMP_MOTH[mp2][1] + 2 + (hy + 41), 1, 1, '#F2DC9C');
      }
    } else if (e.v === 'stallback' && !st0) {
      var rp = ((t / 820) | 0) % 3;
      if (rp === 0) { q(g, d, 0, -16, 1, 1, '#FFFFFF'); q(g, d, -2, -14, 1, 1, '#B8F6FF'); }
      else if (rp === 1) { q(g, d, 1, -13, 1, 1, '#E8F8FF'); }
    } else if (e.v === 'stallfront' && !st0) {
      var sf = ((t / 460) | 0) & 1;
      q(g, d, 2, -19, 2, 2, sf ? '#FFFFFF' : WN[3]);
    } else if (e.v === 'workbench' && !st0) {
      var wf = ((t / 600) | 0) & 1;
      q(g, d, -11, -22, 2, 2, wf ? '#FFFFFF' : WN[3]);
    } else if (e.v === 'parasol' && !st0 && e.k === 2) {
      /* Held-step steam ONLY on k=2 forgotten cup via WISP_DX / WISP_A (no Math.sin!) */
      var pf1 = (((t / 420) | 0) + e.x) % 8, pf2 = (pf1 + 4) % 8;
      g.globalAlpha = WISP_A[pf1] * 1.6; q(g, d, 2 + WISP_DX[pf1], -15 - pf1, 1, 1, '#E8E0D4');
      g.globalAlpha = WISP_A[pf2] * 1.6; q(g, d, 3 + WISP_DX[pf2], -15 - pf2, 1, 1, '#E8E0D4');
      g.globalAlpha = 1;
    } else if (e.v === 'bulb' && !st0) {
      var bcfg = BULB_STRINGS[e.x + ',' + e.y] || BULB_STRINGS['27,9'];
      var btick = ((t / 720) | 0) + e.x;
      var sway = (btick & 1);
      for (var bi = 0; bi < 5; bi++) {
        if (bi === bcfg.dead) continue;
        var bx = -18 + bi * 9, sbi = Math.round((bx + 24) / 3);
        var by = -34 + SAG[sbi] + bcfg.extra;
        if (((btick + bi) % 3) === 0) q(g, d, bx - 1 + sway, by + 1, 2, 2, '#FFFCE0');
      }
    } else if (e.v === 'clothesline' && !st0) {
      var csw = ((t / 980) | 0) & 1;
      if (csw) { q(g, d, -11, -15, 4, 1, '#343044'); q(g, d, 7, -16, 5, 1, '#542A40'); }
    } else if (e.v === 'fishgear') {
      var bobY = 16 + (st0 ? 0 : (((t / 950) | 0) & 1));
      q(g, d, 1, bobY, 3, 1, '#E84444'); q(g, d, 1, bobY + 1, 3, 1, '#F0ECE0');
      if (!st0 && (((t / 950) | 0) & 1)) { g.globalAlpha = 0.4; q(g, d, -1, bobY + 2, 7, 1, '#98C4DC'); g.globalAlpha = 1; }
    } else if (e.v === 'board' && !st0) {
      var row = ((t / 2400) | 0) % 3;
      var flap = (t % 2400) < 240;
      if (flap) {
        q(g, d, -12, -32 + row * 4, 24, 2, '#1A161E');
        q(g, d, -12, -32 + row * 4, 18, 1, WN[3]);
      }
      if (((t / 550) | 0) & 1) q(g, d, 10, -32, 2, 2, '#78F0A8');
    } else if (e.v === 'shelter' && !st0) {
      if (((t / 900) | 0) & 1) { g.globalAlpha = 0.35; q(g, d, 11, -25, 4, 6, NC[3]); g.globalAlpha = 1; }
      var df = ((t / 420) | 0) % 8;
      if (df < 4) q(g, d, -14, -29 + df * 5, 1, 2, '#9AB8D8');
    } else if (e.v === 'steamgrate' && !st0 && (e.x === 6 || e.x === 29 || e.x === 52)) {
      /* ONLY 3 of the 7 grates steam, using held-step WISP_DX / WISP_A at 2.4 Hz */
      var wt = (t / 420) | 0;
      for (var sm = 0; sm < 3; sm++) {
        var sf2 = (wt + sm * 3 + e.x) % 8;
        g.globalAlpha = WISP_A[sf2] * 1.25;
        q(g, d, -1 + WISP_DX[sf2], -2 - sf2 * 2, sf2 > 4 ? 3 : 2, 2, '#A4B4CC');
      }
      g.globalAlpha = 1;
    } else if (e.v === 'axe' && !st0 && (t % 4200) < 160) {
      q(g, d, 5, -21, 1, 1, '#FFFFFF');
    } else if (e.v === 'sprinkler' && !st0) {
      var a = ((t / 360) | 0) % 8, ang = a / 8 * 3.14159;
      for (var r = 3; r < 13; r += 3) q(g, d, Math.round(Math.cos(ang) * r), -3 - Math.round(Math.sin(ang) * r * 0.5) - (r >> 2), 1, 1, '#9FC8D8');
      g.globalAlpha = 0.4; q(g, d, ((a & 1) ? -10 : 8), 2, 3, 1, '#8CC0D8'); g.globalAlpha = 1;
    }
  }

  function propDraw(g, e, d) {
    if (e.v === 'axe' && has('axe')) return;                  /* the axe left with you */
    if (e.v === 'cat') { cat(g, e, d); return; }
    if (e.v === 'pigeons') { pigeons(g, e, d); return; }
    if (e.v === 'duck') { duck(g, e, d); return; }
    var f = PROP[e.v];
    var rock = e.v === 'rowboat' && !still() ? (((d.now / 900) | 0) & 1) : 0;
    if (f) blit(g, f(e), d, e.dx || 0, (e.dy || 0) - rock);
    else if (f === undefined) {                               /* missing art is LOUD */
      g.fillStyle = '#FF00FF';
      g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S);
    }
    live(g, e, d);
  }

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
    light: function (e) {
      var L0 = lightFor(e);
      return L0 ? { r: L0.r, col: L0.col, glow: L0.glow } : null;
    }
  });

  /* ── the fx layer: night, then rain, splashes & drifting leaves ──── */
  var RAIN = 120;
  function rain(g, d) {
    if (still() || !g.canvas) return;
    var cw = g.canvas.clientWidth || g.canvas.width, chh = g.canvas.clientHeight || g.canvas.height, S = d.S;
    var f = (d.now / 16) | 0, span = chh + 8 * S, i, x, y, sp;
    g.globalAlpha = 0.22; g.fillStyle = '#8A9AC0';
    for (i = 0; i < RAIN; i++) {
      sp = 3 + (i % 3);
      y = ((i * 4513) % 1009) / 1009 * span + f * sp * S;
      y = y % span - 4 * S;
      x = ((i * 7919) % 997) / 997 * (cw + 40 * S) - (y * 0.18);
      g.fillRect(Math.round(x / S) * S, Math.round(y / S) * S, S, (3 + (i & 1)) * S);
    }
    /* crisp 1-beat raindrop splash ticks on roofs, pavements & kerbs */
    g.globalAlpha = 0.3; g.fillStyle = '#B4C8E8';
    var spBeat = (d.now / 140) | 0;
    for (i = 0; i < 14; i++) {
      var sx = ((hash(i, spBeat, 81) * cw) | 0);
      var sy = ((hash(i, spBeat, 82) * chh) | 0);
      var rx = Math.round(sx / S) * S, ry = Math.round(sy / S) * S;
      g.fillRect(rx - S, ry, 3 * S, S);
      g.fillRect(rx, ry - S, S, S);
    }
    /* slow tumbling fallen autumn leaves drifting across the rainy night air */
    g.globalAlpha = 0.55;
    for (i = 0; i < 6; i++) {
      var lt = (d.now * 0.00018 + i * 0.17) % 1;
      var lx = ((cw + 32 * S) - lt * (cw + 48 * S) + Math.sin(lt * 10 + i * 2) * 14 * S);
      var ly = ((i * 157 + lt * chh * 1.15) % (chh + 16 * S)) - 8 * S;
      g.fillStyle = (i & 1) ? '#7A462E' : '#8C6834';
      g.fillRect(Math.round(lx / S) * S, Math.round(ly / S) * S, 2 * S, S);
    }
    g.globalAlpha = 1;
  }
  KK.kind('cityfx', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var sa = typeof room.shade === 'function' ? room.shade(d.api) : (room.shade == null ? 0.42 : room.shade);
      if (sa > 0) A.drawShade(g, e, d, A.shadeFor(room, sa, function () { return A.roomPaint(room, paintCity).lamps || []; }));
      rain(g, d);
    },
    drawPixi: function (root, e, d) {
      KK.all.cityfx.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    },
    width: function () { return 0; }
  });

  NEU.lookCity = { props: PROP, light: LIGHT, paint: paintCity };
})();
