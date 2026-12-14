/* rhythm-art.js — sprite baking for the merchant rhythm duel, split from
   rhythm.ts (P2-10) on its existing seam. Pure baking only: the arrow sheet
   canvas (buildSheet) and the grid-baked sprite set (art) that rhythm.ts
   draws from. rhythm.ts owns when they are built (geom, the sheet cache,
   collection of NEU.merchantDuel frames) and passes the pitch/scale, hazard
   radii and ink colour in; nothing here reads rhythm.ts closure state. */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};

  function mkc(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }

  function arrowAt(x, y) {             /* the left arrow: a head and a stem */
    var dy = Math.abs(y - 8);
    return (x >= 2 + dy && x <= 8 && dy <= 6) || (x >= 8 && x <= 14 && dy <= 2);
  }
  function coreAt(x, y) {              /* crisp inner chevron spine */
    var dy = Math.abs(y - 8);
    return (x >= 5 + dy && x <= 7 && dy <= 2) || (x >= 8 && x <= 11 && dy === 0);
  }
  function inArrow(l, x, y, N) {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    return l === 0 ? arrowAt(x, y) : l === 3 ? arrowAt(N - 1 - x, y)
         : l === 2 ? arrowAt(y, x) : arrowAt(N - 1 - y, x);
  }
  function inCore(l, x, y, N) {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    return l === 0 ? coreAt(x, y) : l === 3 ? coreAt(N - 1 - x, y)
         : l === 2 ? coreAt(y, x) : coreAt(N - 1 - y, x);
  }
  function near8(l, x, y, N) {
    for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) if (inArrow(l, x + i, y + j, N)) return true;
    return false;
  }
  function buildSheet(N, LANECOL, LIGHT, DARK, INK) {
    var sh = document.createElement('canvas');
    sh.width = sh.height = 4 * N;
    var g = sh.getContext && sh.getContext('2d');
    if (!g) return sh;
    var IDLE_CORE = ['#8C58A8', '#4F88A4', '#5C966C', '#A4556E'];
    for (var l = 0; l < 4; l++) {
      var FR = [
        ['#6A5584', '#C8B4DE', '#3D2B50', IDLE_CORE[l]], /* idle: beveled socket + lane core */
        [DARK[l], '#241434', LANECOL[l], LANECOL[l]],    /* press: depressed bevel */
        [LIGHT[l], '#FFFFFF', LANECOL[l], '#FFFFFF'],    /* confirm: crisp arcade flash */
        [LANECOL[l], LIGHT[l], DARK[l], LIGHT[l]]        /* note: vivid body + chevron ridge */
      ];
      for (var f = 0; f < 4; f++) {
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
          var c = null;
          if (inArrow(l, x, y, N)) {
            c = !inArrow(l, x, y - 1, N) ? FR[f][1]
              : !inArrow(l, x, y + 1, N) ? FR[f][2]
              : inCore(l, x, y, N) ? FR[f][3]
              : FR[f][0];
          } else if (near8(l, x, y, N)) c = INK;
          if (c) { g.fillStyle = c; g.fillRect(f * N + x, l * N + y, 1, 1); }
        }
      }
    }
    return sh;
  }

  /* hazards and chart items are authored as grids, outlined with INK, and
     baked to canvases; the axe gets 8 pre-rotated frames (no ctx.rotate on
     pixel art). */
  function gMk(w, h) { var o = [], y, x; for (y = 0; y < h; y++) { o.push([]); for (x = 0; x < w; x++) o[y].push(null); } return o; }
  function gSet(G, x, y, c) { if (y >= 0 && y < G.length && x >= 0 && x < G[0].length) G[y][x] = c; }
  function gRect(G, x, y, w, h, c) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) gSet(G, x + i, y + j, c); }
  function gDisc(G, cx, cy, r, fn) {
    for (var y = 0; y < G.length; y++) for (var x = 0; x < G[0].length; x++) {
      var dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d <= r) gSet(G, x, y, fn(dx, dy, d));
    }
  }
  function gRot(G, a, n) {
    var O = gMk(n, n), cx = (G[0].length - 1) / 2, cy = (G.length - 1) / 2, o = (n - 1) / 2, c = Math.cos(a), s = Math.sin(a), x, y;
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      var dx = x - o, dy = y - o, sx = Math.round(cx + dx * c + dy * s), sy = Math.round(cy - dx * s + dy * c);
      if (sy >= 0 && sy < G.length && sx >= 0 && sx < G[0].length) O[y][x] = G[sy][sx];
    }
    return O;
  }
  function gInk(G, INKC) {
    var w = G[0].length, h = G.length, O = gMk(w + 2, h + 2), x, y, i, j;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) O[y + 1][x + 1] = G[y][x];
    var P = gMk(w + 2, h + 2);
    for (y = 0; y < h + 2; y++) for (x = 0; x < w + 2; x++) {
      if (O[y][x]) { P[y][x] = O[y][x]; continue; }
      for (j = -1; j <= 1 && !P[y][x]; j++) for (i = -1; i <= 1; i++)
        if (O[y + j] && O[y + j][x + i]) { P[y][x] = INKC; break; }
    }
    return P;
  }
  function gBake(G) {
    var c = mkc(G[0].length, G.length), g = c.getContext && c.getContext('2d'), x, y;
    if (!g) return c;
    for (y = 0; y < G.length; y++) for (x = 0; x < G[0].length; x++) if (G[y][x]) { g.fillStyle = G[y][x]; g.fillRect(x, y, 1, 1); }
    return c;
  }
  function gStrings(rows, pal) {
    var h = rows.length, w = rows[0].length, G = gMk(w, h), r, c, ch;
    for (r = 0; r < h; r++) for (c = 0; c < w; c++) {
      ch = rows[r].charAt(c);
      if (ch !== '.' && pal[ch]) G[r][c] = pal[ch];
    }
    return gBake(G);
  }
  function flaskG(body, lite, dark, capKind) {
    var G = gMk(14, 16);
    if (capKind === 't') {
      /* Potion: wide flanged gold-trimmed stopper */
      gRect(G, 3, 0, 8, 2, '#E4C46A'); gRect(G, 5, 2, 4, 1, '#8A6040');
      gRect(G, 5, 3, 4, 3, '#C8E0F0'); gRect(G, 5, 3, 1, 3, '#FFFFFF');
    } else {
      /* Recall: tall stepped crystal spire cap */
      gRect(G, 6, 0, 2, 2, '#EBB0F7'); gRect(G, 5, 2, 4, 2, '#B892FF');
      gRect(G, 5, 4, 4, 2, '#C8E0F0'); gRect(G, 5, 4, 1, 2, '#FFFFFF');
    }
    gDisc(G, 6.5, 10, 5.5, function (dx, dy, d) { return d > 4.4 ? ((dx + dy < 0) ? lite : dark) : (dx + dy < -3 ? lite : body); });
    gSet(G, 4, 8, '#FFFFFF'); gSet(G, 4, 9, '#FFFFFF');
    return G;
  }
  var artCache: any = {};
  function art(cPitch, bScale, HR, INKC, sheetCanvas) {
    var key = cPitch + '|' + Math.round(bScale * 1000);
    if (artCache[key]) return artCache[key];
    var G, i, A: any = {};

    /* Bake 36x52 Player frames & 10x8 HUD head icon from merchant-duel.ts */
    var MD = NEU.merchantDuel;
    if (MD) {
      A.player = {};
      var fNames = ['idle', 'guard', 'hurt', 'victory'];
      for (i = 0; i < fNames.length; i++) {
        A.player[fNames[i]] = gStrings(MD.PLAYER_FRAMES[fNames[i]], MD.PLAYER_PAL);
      }
    }
    A.head = gStrings([
      '..kkkkkk..',
      '.khHhhhhk.',
      '.khsssssk.',
      '.kewssssk.',
      '.keessssk.',
      '..kSSSSk..',
      '..kccCck..',
      '...kkkk...'
    ], MD ? MD.PLAYER_PAL : { k: INKC, h: '#241d2e', H: '#3a2f4a', s: '#E8DCC8', S: '#c9b9a2', e: '#241d2e', w: '#FFFFFF', c: '#6F5FA6', C: '#8a7bc4' });

    var mPal = {
      k: INKC, G: '#E4C46A', g: '#B8923E', r: '#8A2E40', R: '#5E1E2C', B: '#FFE080',
      s: '#E8DCC8', S: '#C9B9A2', e: '#241D2E', m: '#4E2D14', c: '#5A3418', F: '#FF6B7A'
    };
    A.merchHead = gStrings([
      '..kkkkkkkk..',
      '..kGGGGggk..',
      '..kGGGGggk..',
      '..krrBBrRk..',
      '.kGGGGGGGGk.',
      '..kkkkkkkk..',
      '..kssssssk..',
      '..keesssek..',
      '..ksSSSSsk..',
      '..kmmmmmmk..',
      '.kggccccggk.',
      '.kkkkkkkkkk.'
    ], mPal);
    A.merchGlare = gStrings([
      '..kkkkkkkk..',
      '..kGGGGggk..',
      '..kGGGGggk..',
      '..krrBBrRk..',
      '.kGGGGGGGGk.',
      '..kkkkkkkk..',
      '..kesSSsek..',
      '..kFesssFk..',
      '..ksSSSSsk..',
      '..kmmmmmmk..',
      '.kggccccggk.',
      '.kkkkkkkkkk.'
    ], mPal);
    A.soulIcon = gStrings([
      '.kkk...kkk.',
      'kRRRk.kRRRk',
      'kRWRkkkRRRk',
      'kRRRRRRRRRk',
      'kRRRRRRRRRk',
      '.kRRRRRRRk.',
      '..kRRRRRk..',
      '...kRRRk...',
      '....kRk....',
      '.....k.....'
    ], { k: INKC, R: '#E23B55', W: '#FFBAC6' });
    A.boltIcon = gStrings([
      '...kkkkk.',
      '..kBBBBk.',
      '.kBWBBk..',
      'kBBBBkkk.',
      'kBWBBBBBk',
      '.kkkkBBk.',
      '..kBBBk..',
      '.kBBkk...',
      'kBBk.....',
      'kkk......'
    ], { k: INKC, B: '#B8E6FF', W: '#FFFFFF' });

    /* Hit-core policy: bake each hazard per (C, boxScale) so its solid
       non-contour core lands within -1..+2 CSS px of s * HAZARD_RADIUS. */
    var coinD = Math.max(8, Math.ceil((2 * bScale * HR.coin) / cPitch));
    var coinR = (coinD - 1) / 2;
    G = gMk(coinD, coinD);
    gDisc(G, coinR, coinR, coinR + (coinD === 12 ? 0.9 : 0.7), function (dx, dy, d) {
      if (d > coinR - 0.9) return dx + dy < 0 ? '#FFE35A' : '#6A4A08';
      return '#C89A1A';
    });
    var mid = Math.max(2, (coinD >> 1) - 1);
    gRect(G, mid, mid, 2, 2, INKC);
    gSet(G, 2, 2, '#FFF6C0'); gSet(G, 3, 2, '#FFF6C0');
    A.coin = gBake(gInk(G, INKC));

    /* Bottle: inscribed disc diameter = non-contour width */
    var botW = Math.max(8, Math.round((2 * bScale * HR.bottle) / cPitch));
    var botH = Math.max(14, Math.round(botW * 1.8));
    G = gMk(botW, botH);
    var neckW = Math.max(4, Math.floor(botW * 0.45)), neckX = (botW - neckW) >> 1;
    gRect(G, neckX, 0, neckW, 2, '#8A6040'); gRect(G, neckX, 0, neckW, 1, '#B08A60');
    gRect(G, neckX, 2, neckW, 3, '#4A8A5A'); gRect(G, neckX, 2, 1, 3, '#8AC8A0');
    gRect(G, 1, 5, botW - 2, 2, '#4A8A5A');
    gRect(G, 0, 7, botW, botH - 7, '#4A8A5A');
    gRect(G, 1, 7, 2, botH - 8, '#8AC8A0');
    gRect(G, botW - 1, 7, 1, botH - 7, '#2A5A3A');
    gRect(G, 0, botH - 1, botW, 1, '#2A5A3A');
    gRect(G, 1, 9, botW - 2, Math.max(3, botH - 13), '#E8DCC0');
    gRect(G, 2, 10, Math.max(2, botW - 4), 1, '#8A7A5A');
    A.bottle = gBake(gInk(G, INKC));

    /* Axe: blade-tip reach from center = round(s * 12 / C), bounded within radius axeReach */
    var axeReach = Math.max(5, Math.round((bScale * HR.axe) / cPitch));
    var axeBox = axeReach * 2 + 1;
    G = gMk(axeBox, axeBox);
    var ac = axeReach;
    gRect(G, ac - 1, ac - axeReach + 1, 2, axeReach * 2 - 2, '#8A5A32');
    gRect(G, ac, ac - axeReach + 1, 1, axeReach * 2 - 2, '#5A3418');
    gRect(G, ac - 2, ac - axeReach + 1, 3, 4, '#5A6470');
    for (var ay = ac - axeReach + 1; ay <= ac - 1; ay++) {
      var dyA = ac - ay;
      var maxCircleX = Math.floor(Math.sqrt(Math.max(0, axeReach * axeReach - dyA * dyA)));
      var curveX = Math.max(2, axeReach - Math.abs(ay - (ac - (axeReach >> 1))));
      var bx = Math.min(ac + maxCircleX, ac + curveX, axeBox - 1);
      gRect(G, ac, ay, bx - ac + 1, 1, ay > ac - 2 ? '#5A6470' : '#9AA0A8');
      gSet(G, bx, ay, '#E4E4EC');
    }
    A.axe = [];
    var rotBox = axeBox + 4;
    for (i = 0; i < 8; i++) A.axe.push(gBake(gInk(gRot(G, i * Math.PI / 4, rotBox), INKC)));

    /* Wisp: violet core with a pale 2-texel heart */
    var wispD = Math.max(9, Math.round((2 * bScale * HR.wisp + 1.6) / cPitch));
    var wispR = (wispD - 1) / 2;
    G = gMk(wispD, wispD);
    gDisc(G, wispR, wispR, wispR + 0.7, function (dx, dy, d) {
      if (d > wispR - 0.9) return dx + dy < 0 ? '#D08AF0' : '#3A1050';
      return dx + dy < -1 ? '#C24AE0' : '#7A2A9E';
    });
    var wmid = Math.max(2, (wispD >> 1) - 1);
    gRect(G, wmid, wmid, 2, 2, '#F4D8FF');
    A.wisp = gBake(gInk(G, INKC));
    A.sheet = sheetCanvas;

    /* Chart items */
    G = gMk(14, 16); gDisc(G, 6.5, 9.5, 5.5, function (dx, dy) { return dx + dy < -4 ? '#4A3A66' : '#1A1020'; });
    gRect(G, 6, 2, 2, 3, '#8A6040'); gSet(G, 8, 1, '#FFD34E'); gSet(G, 9, 0, '#E04A6B'); gSet(G, 7, 0, '#FFD34E');
    A.bomb = gBake(gInk(G, INKC));
    A.potion = gBake(gInk(flaskG('#E04A6B', '#F7A0B0', '#751C33', 't'), INKC));
    A.recall = gBake(gInk(flaskG('#4AC2E0', '#B0EBF7', '#1C5E75', 'spire'), INKC));
    G = gMk(14, 16);
    gDisc(G, 6.5, 8, 6.5, function (dx, dy) { return dy > 0 ? null : (dx + dy < -5 ? '#F7A0B0' : (dx + dy > 3 ? '#751C33' : '#E04A6B')); });
    gSet(G, 4, 4, '#EDE7DE'); gSet(G, 5, 4, '#EDE7DE'); gSet(G, 9, 5, '#EDE7DE'); gSet(G, 8, 3, '#EDE7DE'); gSet(G, 3, 6, '#EDE7DE');
    gRect(G, 5, 9, 4, 6, '#EDE7DE'); gRect(G, 8, 9, 1, 6, '#C9B9A2'); gRect(G, 5, 9, 4, 1, '#C9B9A2');
    A.mushroom = gBake(gInk(G, INKC));

    artCache[key] = A;
    return A;
  }

  NEU.rhythmArt = { art: art, buildSheet: buildSheet };
})();
