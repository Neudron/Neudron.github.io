/* storm — "borrow the lightning" (remake of h1_storm + h2_machine).
   REPLACES: js/act4/rooms-g.ts h1_storm and h2_machine (register calls, vend/PUNCH, the trip walk and water());
     js/act4/look-mountain.ts floorH1 / floorH2 / ROW.h1 / ROW.h2 become dead with them.
   ENGINE CHANGES IF ACCEPTED:
     - 'block' kind gets a look hook (e.rod draws an iron rod). Wrapped here.
     - the storm light rig (engineLook.LIT.storm) is retuned from the floor's draw; it moves into look-mountain.
     - h2_machine becomes the same room as h1_storm, entered at the top (registered twice here; an alias in the engine).
     - a prompt height per kind (engineLook.drawPromptPixi is wrapped here to lift the Z chip off the props).
     - rooms need a per-frame step hook; the strike and the walk run on their own requestAnimationFrame here.
   One room, four terraces, bottom to top: courtyard (teach), gallery (bend), pool hall (pool + greedy lamp), top hall (machines).
   The bolt rule is bolt() below; proof() searches every terrace with it. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  NEU.remakes = NEU.remakes || {};
  var E = NEU.engine, KK = NEU.engineKinds;
  if (!E || !KK) return;

  var W = 20, TH = 10, H = 40, REACH = 5, MARK = 'storm_';
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  /* ══ boards ═════════════════════════════════════════════════════════
     # stone . floor w water · S spire B bell C coil L lamp M rune P broken pillar r rod V machine · , way out */
  var HALL = [
    '####################',
    '####################',
    '#..................#',
    '#.....V...V...V....#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#########..#########'];
  /* board order is play order; `top` is the terrace's first row in the room */
  var BOARDS: any = [
    { id: 'a', top: 30, rows: [
      '#########..#########',
      '#########..#########',
      '#..................#',
      '#..S..r.....C......#',
      '#..................#',
      '#.M........B.......#',
      ',..................#',
      '#..................#',
      '#..................#',
      '####################'] },
    { id: 'b', top: 20, rows: [
      '#########..#########',
      '#########..#########',
      '#....P.............#',
      '#....PP.......C....#',
      '#......Pr..........#',
      '#.B.......P........#',
      '#...S.....P........#',
      '#......r...........#',
      '#..................#',
      '#########..#########'] },
    { id: 'c', top: 10, rows: [
      '#########..#########',
      '#########..#########',
      '#.........wwwwC#...#',
      '#.........wwww#....#',
      '#..S......wwww.....#',
      '#......L..wwww.....#',
      '#.Br..rP...........#',
      '#......P...........#',
      '#..................#',
      '#########..#########'] }
  ];
  var ROWS = HALL.concat(BOARDS[2].rows, BOARDS[1].rows, BOARDS[0].rows);

  function parse(rows) {
    var g = rows.join(''), L: any = { g: g, rods: [], S: -1, C: -1, L: -1, M: -1, B: -1 }, i, c;
    for (i = 0; i < g.length; i++) {
      c = g.charAt(i);
      if (c === 'r') L.rods.push(i); else if (c === 'S' || c === 'C' || c === 'L' || c === 'M' || c === 'B') L[c] = i;
    }
    return L;
  }
  /* the tower's furniture. It is solid, so it is written into the boards: bolt, search and eye agree. */
  var DECOR: any = [['stormpillar', 1, 33, 0], ['stormpillar', 18, 33, 3], ['stormpillar', 17, 38, 2], ['rubble', 16, 37, 0],
    ['stormpillar', 18, 23, 2], ['rubble', 16, 28, 0], ['stormpillar', 18, 13, 3], ['stormpillar', 1, 18, 1]];
  BOARDS.forEach(function (b) {
    var rows = b.rows.slice();
    DECOR.forEach(function (d) { var y = d[2] - b.top; if (y >= 0 && y < TH) rows[y] = rows[y].slice(0, d[1]) + 'P' + rows[y].slice(d[1] + 1); });
    b.L = parse(rows);
  });
  function stone(c) { return c === '#' || c === 'P' || c === 'S' || c === 'B'; }

  /* The rule. The sky strikes the spire; from each lit iron the bolt looks four ways, up to REACH cells, and
     takes the nearest unlit iron (a tie splits it). Water lights the whole pool and every iron beside it.
     Coil, lamp and rune drink it; rods pass it on. */
  function bolt(L, rods) {
    var lit: any = {}, q = [L.S], hops = [], pool = false, h, d, k, x, y, j, c, n, best, hit;
    lit[L.S] = 1;
    function at(i) { if (rods.indexOf(i) >= 0) return 'r'; var ch = L.g.charAt(i); return ch === 'r' ? '.' : ch; }
    function wet(i) {
      var x = i % W;
      return L.g.charAt(i) === 'w' || DIRS.some(function (d) { var X = x + d[0]; return X >= 0 && X < W && L.g.charAt(i + d[0] + d[1] * W) === 'w'; });
    }
    function live(from) {
      if (pool) return; pool = true;
      rods.concat([L.C, L.L, L.M]).forEach(function (n) { if (n >= 0 && !lit[n] && wet(n)) { lit[n] = 1; hops.push([from, n, hops.length ? hops[hops.length - 1][2] : 0]); q.push(n); } });
    }
    for (h = 0; h < q.length; h++) {
      n = q[h];
      if (n === L.C || n === L.L || n === L.M) continue;
      best = 99; hit = [];
      for (d = 0; d < 4; d++) {
        x = n % W; y = n / W | 0;
        for (k = 1; k <= REACH; k++) {
          x += DIRS[d][0]; y += DIRS[d][1];
          if (x < 0 || y < 0 || x >= W || y >= TH) break;
          j = y * W + x; c = at(j);
          if (c === 'r' || c === 'C' || c === 'L' || c === 'M') {
            if (!lit[j]) { if (k < best) { best = k; hit = []; } if (k === best) hit.push([j, 0]); }
            break;
          }
          if (c === 'w') { if (!pool) { if (k < best) { best = k; hit = []; } if (k === best) hit.push([j, 1]); } break; }
          if (stone(c)) break;
        }
      }
      var gen = 0;
      for (k = 0; k < hops.length; k++) if (hops[k][1] === n) gen = hops[k][2] + 1;
      for (k = 0; k < hit.length; k++) {
        j = hit[k][0];
        hops.push([n, j, gen]);
        if (hit[k][1]) live(j);
        else if (!lit[j]) { lit[j] = 1; q.push(j); if (wet(j)) live(j); }
      }
    }
    return { lit: lit, hops: hops, pool: pool };
  }
  function goal(b, res) { return !!res.lit[b.L.C] && (b.L.L < 0 || !!res.lit[b.L.L]); }

  /* breadth first over pushes: the player's reachable region plus the rods. from = a cell the player can stand in. */
  function solve(b, from, want, limit?) {
    var L = b.L, N = W * TH;
    function free(i, rods) { var c = L.g.charAt(i); return (c === '.' || c === 'w' || c === ',' || c === 'r') && rods.indexOf(i) < 0; }
    function reach(p, rods) {
      var seen = new Uint8Array(N), q = [p], h, d, c, n, x, min = p; seen[p] = 1;
      for (h = 0; h < q.length; h++) {
        c = q[h]; if (c < min) min = c;
        for (d = 0; d < 4; d++) {
          x = c % W + DIRS[d][0]; n = c + DIRS[d][0] + DIRS[d][1] * W;
          if (x < 0 || x >= W || n < 0 || n >= N || seen[n] || !free(n, rods)) continue;
          seen[n] = 1; q.push(n);
        }
      }
      return { seen: seen, min: min };
    }
    var start = L.rods.slice().sort(function (a, b) { return a - b; }), seen: any = {}, count = 1, pushes = 0, layer: any = [{ p: from, rods: start, path: [] }], next;
    seen[start + '|' + reach(from, start).min] = 1;
    while (layer.length && count < (limit || 200000)) {
      next = [];
      for (var i = 0; i < layer.length; i++) {
        var s = layer[i];
        if (want(b, bolt(L, s.rods))) return { pushes: pushes, path: s.path, rods: s.rods };
        var r = reach(s.p, s.rods);
        for (var k = 0; k < s.rods.length; k++) for (var di = 0; di < 4; di++) {
          var at = s.rods[k], d = DIRS[di], x = at % W, to = at + d[0] + d[1] * W, back = at - d[0] - d[1] * W;
          if (x + d[0] < 0 || x + d[0] >= W || x - d[0] < 0 || x - d[0] >= W || to < 0 || to >= N || back < 0 || back >= N || !r.seen[back] || !free(to, s.rods)) continue;
          var rods = s.rods.slice(); rods[k] = to; rods.sort(function (a, b) { return a - b; });
          var key = rods + '|' + reach(at, rods).min;
          if (seen[key]) continue;
          seen[key] = 1; count++;
          next.push({ p: at, rods: rods, path: s.path.concat([[x, at / W | 0, di]]) });
        }
      }
      layer = next; pushes++;
    }
    return null;
  }

  /* ══ pixels ═════════════════════════════════════════════════════════ */
  function hash(x, y, s?) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 1442695041) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vn(x, y, n, s) {
    var i = Math.floor(x / n), j = Math.floor(y / n), f = x / n - i, k = y / n - j;
    f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k);
    return (hash(i, j, s) * (1 - f) + hash(i + 1, j, s) * f) * (1 - k) + (hash(i, j + 1, s) * (1 - f) + hash(i + 1, j + 1, s) * f) * k;
  }
  function bake(w, h, ox, oy, fn) {
    var cv: any = document.createElement('canvas'); cv.width = w; cv.height = h; cv.__neuStatic = true;
    var g = cv.getContext('2d');
    fn(function (x, y, ww, hh, c) { if (ww > 0 && hh > 0) { g.fillStyle = c; g.fillRect((x + ox) | 0, (y + oy) | 0, ww | 0, hh | 0); } }, g);
    return cv;
  }
  var STONE = ['#14121F', '#211F31', '#2D2C42', '#3A3A52', '#494A63', '#5E6076', '#7C7E92', '#A3A3B0'];
  var IRON = ['#0E0D16', '#1C1C28', '#2F3140', '#474A5A', '#666A7A', '#9096A2', '#C8CCD2'];
  var COPPER = ['#22121A', '#42202A', '#6C3830', '#98583A', '#C28450', '#E8BC80'];
  var BONE = '#EDE7DE', VIOLET = '#B892FF', ARC = '#DCEBFF', ARC2 = '#7CA8FF';

  /* one dressed block: lit top lip, shaded foot, a few pits */
  function block(R, x, y, w, h, i, s) {
    R(x, y, w, h, STONE[i]); R(x, y, w, 1, STONE[i + 1]); R(x, y, 1, h, STONE[i + 1]);
    R(x, y + h - 1, w, 1, STONE[i - 1]); R(x + w - 1, y, 1, h, STONE[i - 1]);
    for (var n = 0; n < (w * h) / 40; n++) R(x + 1 + hash(n, s, 1) * (w - 3), y + 1 + hash(n, s, 2) * (h - 3), 1 + hash(n, s, 3) * 2, 1, STONE[i + (hash(n, s, 4) < 0.6 ? -1 : 1)]);
  }
  function crack(R, x, y, n, s) {
    for (var i = 0; i < n; i++) { R(x, y, 1, 1, STONE[0]); R(x + 1, y + 1, 1, 1, STONE[4]); x += hash(i, s, 5) < 0.6 ? 1 : 0; y += hash(i, s, 6) < 0.7 ? 1 : -1; }
  }

  var MX = 160, MY = 48, floorArt = null;
  function cell(x, y) { var r = ROWS[y]; return r && x >= 0 && x < r.length ? r.charAt(x) : '#'; }
  function paintFloor() {
    return bake(W * 16 + MX * 2, H * 16 + MY * 2, MX, MY, function (R) {
      var x, y, i, X, Y;
      R(-MX, -MY, W * 16 + MX * 2, H * 16 + MY * 2, '#0B0A16');
      /* outside the tower: banks of cloud, and crags standing in them */
      for (Y = -MY; Y < H * 16 + MY; Y += 2) for (X = -MX; X < W * 16 + MX; X += 2) {
        if (X >= 0 && X < W * 16) continue;
        var n = vn(X, Y * 2.4, 46, 2) + vn(X, Y * 2, 15, 3) * 0.35;
        if (n > 0.62) R(X, Y, 2, 2, n > 1.02 ? '#34314F' : n > 0.9 ? '#282641' : n > 0.76 ? '#1D1B32' : '#141327');
      }
      for (i = 0; i < 26; i++) {
        var side = i & 1, cx = side ? W * 16 + 26 + hash(i, 1, 4) * 120 : -26 - hash(i, 1, 4) * 120, top = (i >> 1) * 52 - 30 + hash(i, 2, 4) * 30, tall = 90 + hash(i, 3, 4) * 70;
        for (y = 0; y < tall; y++) {
          var hw = 2 + y * 0.34 + vn(y, i, 9, 5) * 9, fade = y > tall * 0.66;
          if (fade && ((y + i) & 1)) continue;
          R(cx - hw, top + y, hw, 1, '#232138'); R(cx, top + y, hw, 1, '#151426'); R(cx - hw, top + y, 2, 1, '#4A4766');
          if (vn(y * 3, i, 7, 6) > 0.66) R(cx - hw * 0.6, top + y, hw * 0.5, 1, '#33304E');
        }
      }
      /* paving: courses of unequal stones; each terrace a step darker or cooler */
      for (y = 0; y < H * 2; y++) {
        var t = (y / 2 / TH) | 0;
        for (X = -(hash(y, 1, 7) * 20 | 0); X < W * 16;) {
          var w = 14 + (hash(X + 99, y, 8) * 4 | 0) * 6, tone = 2 + (hash(X + 99, y, 9) < 0.3 ? 1 : 0) - (t === 1 && hash(X, y, 10) < 0.3 ? 1 : 0);
          if (t === 0) { w = 16; tone = ((X / 16 | 0) + (y >> 1)) & 1 ? 1 : 3; }
          block(R, X, y * 8, w, 8, tone, X * 7 + y);
          if (t && hash(X, y, 11) < 0.07) crack(R, X + 3, y * 8 + 1, 6 + (hash(X, y, 12) * 8 | 0), X + y);
          if (t > 1 && hash(X, y, 13) < 0.09) for (i = 0; i < 9; i++) R(X + hash(i, y, 14) * w, y * 8 + 5 + hash(i, X, 15) * 4, 2, 1, i % 3 ? '#2C4A40' : '#44684C');
          X += w;
        }
      }
      /* damp patches catch the sky */
      for (i = 0; i < 46; i++) {
        X = 20 + hash(i, 1, 16) * 270; Y = 180 + hash(i, 2, 16) * 440;
        for (y = -3; y <= 3; y++) { var half = Math.round((10 + hash(i, 3, 16) * 8) * Math.sqrt(1 - y * y / 12.5)); R(X - half, Y + y, half * 2, 1, '#1D2238'); }
        R(X - 6, Y - 1, 7, 1, '#3E4A70'); R(X + 2, Y + 1, 4, 1, '#34406A');
      }
      /* the pool: a sunk basin, black water, a coping of bright stone */
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (cell(x, y) === 'w') {
        X = x * 16; Y = y * 16; R(X, Y, 16, 16, '#0B1024');
        for (i = 0; i < 5; i++) R(X + hash(x, y, i + 20) * 12, Y + 2 + hash(y, x, i + 30) * 12, 2 + hash(x + i, y, 40) * 6, 1, i < 3 ? '#1B2850' : '#2E4478');
        var up = cell(x, y - 1) !== 'w', dn = cell(x, y + 1) !== 'w', lf = cell(x - 1, y) !== 'w', rt = cell(x + 1, y) !== 'w';
        if (up) { R(X, Y, 16, 5, STONE[0]); R(X, Y - 3, 16, 3, STONE[5]); R(X, Y - 3, 16, 1, STONE[6]); }
        if (dn) { R(X, Y + 13, 16, 3, STONE[4]); R(X, Y + 13, 16, 1, STONE[6]); }
        if (lf) { R(X, Y, 3, 16, STONE[4]); R(X + 2, Y, 1, 16, STONE[0]); }
        if (rt) { R(X + 13, Y, 3, 16, STONE[4]); R(X + 13, Y, 1, 16, STONE[6]); }
      }
      /* walls: a cap seen from above, and a coursed face where floor lies to the south */
      for (y = -2; y < H + 2; y++) for (x = -3; x < W + 3; x++) if (cell(x, y) === '#') {
        X = x * 16; Y = y * 16;
        var open = cell(x, y + 1) !== '#';
        R(X, Y, 16, 16, '#0E0D18');
        if (hash(x, y, 50) < 0.5) R(X + 3 + hash(x, y, 51) * 7, Y + 4 + hash(x, y, 52) * 8, 4, 1, STONE[1]);
        if (open) {
          R(X, Y, 16, 4, STONE[4]); R(X, Y, 16, 1, STONE[6]); R(X, Y + 3, 16, 1, STONE[1]);
          for (i = 0; i < 3; i++) { var off = (i & 1) * 8 + (x & 1) * 3; block(R, X, Y + 4 + i * 4, off % 16 || 16, 4, 2, x * 9 + y + i); if (off % 16) block(R, X + off % 16, Y + 4 + i * 4, 16 - off % 16, 4, 2, x * 5 + y + i); }
          R(X, Y + 16, 16, 3, STONE[0]); R(X, Y + 19, 16, 2, '#1B1930');
          if (x % 4 === 2 && x > 0 && x < W - 1) {
            R(X + 3, Y - 9, 10, 11, STONE[3]); R(X + 5, Y - 11, 6, 2, STONE[3]); R(X + 3, Y - 9, 1, 11, STONE[5]); R(X + 5, Y - 11, 6, 1, STONE[5]);
            R(X + 5, Y - 8, 6, 10, '#05040B'); R(X + 6, Y - 9, 4, 1, '#05040B'); R(X + 6, Y - 2, 4, 1, '#2A1C40'); R(X + 7, Y - 3, 2, 1, '#56407C');
          }
          if (hash(x, y, 53) < 0.25) for (i = 0; i < 6; i++) R(X + 4 + hash(i, x, 54) * 4, Y + 2 + i * 2, 2, 2, i & 1 ? '#2C4A40' : '#44684C');
        }
        if (!open && (x === 0 || x === W - 1)) { block(R, X, Y, 16, 8, 3, x * 3 + y); block(R, X, Y + 8, 16, 8, 2, x * 7 + y); R(x ? X - 2 : X + 16, Y, 2, 16, STONE[0]); if (!(y % 5)) { R(X - 1, Y + 2, 18, 12, STONE[4]); R(X - 1, Y + 2, 18, 2, STONE[6]); R(X - 1, Y + 12, 18, 2, STONE[1]); } }
      }
      /* the torn roof over the top hall: a ragged hole in the back wall with the storm in it */
      for (x = 8; x < W * 16 - 8; x++) {
        var d = 14 + vn(x, 0, 23, 60) * 24 + vn(x, 1, 6, 61) * 7 - 14;
        for (y = -MY; y < d; y++) R(x, y, 1, 1, vn(x * 0.6, y * 1.7, 19, 62) > 0.56 ? '#2B2A48' : vn(x, y * 2, 9, 63) > 0.6 ? '#1C1B34' : '#121126');
        R(x, d, 1, 2, STONE[5]); R(x, d + 2, 1, 2, STONE[1]);
      }
      /* broken rafters across the hole */
      [[30, -20, 70, 1], [150, -26, 40, -1], [230, -18, 60, 1]].forEach(function (r) { for (i = 0; i < r[2]; i++) { R(r[0] + i, r[1] + (i * r[3] * 0.4 | 0), 1, 5, '#23161E'); R(r[0] + i, r[1] + (i * r[3] * 0.4 | 0), 1, 1, '#4C3038'); } });
      /* runners of faded violet cloth up the stairs, so the way up reads */
      BOARDS.forEach(function (b) {
        var Y0 = b.top * 16;
        R(148, Y0 - 16, 24, 48, '#2A1C40'); R(150, Y0 - 16, 2, 48, '#56407C'); R(168, Y0 - 16, 2, 48, '#56407C');
        for (i = -14; i < 30; i += 6) R(148, Y0 + i, 24, 1, STONE[1]);
      });
      /* a ward ring round each spire's foot */
      BOARDS.forEach(function (b) {
        var cx = (b.L.S % W) * 16 + 8, cy = (b.top + (b.L.S / W | 0)) * 16 + 11;
        for (i = 0; i < 90; i++) { var a = i / 90 * 6.283; R(cx + Math.cos(a) * 19, cy + Math.sin(a) * 9, 1, 1, i % 5 ? STONE[5] : '#4A5C90'); }
      });
      /* cable channels: from each drinker up to what it feeds */
      cables().forEach(function (c) { route(c.pts, function (x, y) { R(x - 1, y - 1, 4, 4, STONE[0]); R(x, y, 2, 2, COPPER[1]); }); });
    });
  }
  function route(pts, fn) {
    for (var i = 0; i + 1 < pts.length; i++) {
      var a = pts[i], b = pts[i + 1], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      for (var k = 0; k <= n; k += 2) fn(a[0] + (b[0] - a[0]) * k / (n || 1), a[1] + (b[1] - a[1]) * k / (n || 1), k + i * 1000);
    }
  }
  var CABLES = null;
  function cables() {
    if (CABLES) return CABLES;
    CABLES = [];
    BOARDS.forEach(function (b, n) {
      var Y0 = b.top * 16, gateY = Y0 + 24, mx = [104, 168, 232][n], side = n === 1 ? 7 : 310;
      function at(i) { return [(i % W) * 16 + 7, Y0 + (i / W | 0) * 16 + 14]; }
      var c = at(b.L.C);
      /* coil to the gate, and on up the side wall to its machine */
      CABLES.push({ board: n, node: b.L.C, pts: [c, [c[0], gateY + 14], [side === 7 ? 144 : 176, gateY + 14]] });
      CABLES.push({ board: n, node: b.L.C, late: 1, pts: [[c[0], gateY + 14], [side, gateY + 14], [side, 96 - n * 6], [mx, 96 - n * 6], [mx, 66]] });
      if (b.L.L >= 0) { var l = at(b.L.L); CABLES.push({ board: n, node: b.L.L, pts: [l, [l[0], gateY + 40], [128, gateY + 40], [128, gateY + 14], [144, gateY + 14]] }); }
    });
    return CABLES;
  }

  /* ══ things ═════════════════════════════════════════════════════════
     Each is baked once; (ax, ay) is the foot. */
  function art(w, h, fn) { var ax = w >> 1, ay = h - 4; return { w: w, h: h, ax: ax, ay: ay, cv: bake(w, h, ax, ay, fn) }; }
  function foot(R, hw) { R(-hw, 1, hw * 2, 2, '#07060D'); R(-hw + 2, 3, hw * 2 - 4, 1, '#07060D'); }
  function plinth(R, hw, h) { block(R, -hw, -h, hw * 2, h + 1, 3, hw); R(-hw, -h, hw * 2, 1, STONE[6]); R(-hw + 2, -h - 3, hw * 2 - 4, 3, STONE[4]); R(-hw + 2, -h - 3, hw * 2 - 4, 1, STONE[6]); }
  function post(R, y0, y1, hw) { R(-hw - 1, y0, hw * 2 + 2, y1 - y0, IRON[0]); R(-hw, y0, hw * 2, y1 - y0, IRON[3]); R(-hw, y0, 1, y1 - y0, IRON[5]); R(hw - 1, y0, 1, y1 - y0, IRON[1]); }
  function band(R, y, hw, P) { R(-hw - 1, y - 1, hw * 2 + 2, 5, IRON[0]); R(-hw, y, hw * 2, 3, P[2]); R(-hw, y, hw * 2, 1, P[4]); R(-hw, y, 2, 3, P[4]); }

  var SPRITE: any = {};
  function things() {
    if (SPRITE.rod) return SPRITE;
    SPRITE.rod = art(22, 40, function (R) {
      foot(R, 9); plinth(R, 7, 5); post(R, -28, -8, 2); band(R, -14, 3, COPPER); band(R, -22, 3, COPPER);
      R(-7, -31, 14, 4, IRON[0]); R(-6, -30, 12, 2, IRON[4]); R(-6, -35, 3, 5, IRON[0]); R(3, -35, 3, 5, IRON[0]); R(-5, -34, 1, 4, IRON[5]); R(4, -34, 1, 4, IRON[4]);
      R(-2, -36, 4, 7, IRON[0]); R(-1, -35, 2, 6, IRON[6]);
    });
    SPRITE.spire = art(36, 66, function (R) {
      foot(R, 15); plinth(R, 13, 6); plinth(R, 9, 12); post(R, -50, -14, 3);
      for (var i = 0; i < 18; i++) { R(-10 + (i * 7 / 18 | 0), -14 - i, 2, 1, IRON[4]); R(8 - (i * 7 / 18 | 0), -14 - i, 2, 1, IRON[2]); }
      band(R, -26, 6, COPPER); band(R, -36, 5, COPPER); band(R, -45, 4, COPPER);
      R(-9, -53, 18, 4, IRON[0]); R(-8, -52, 16, 2, IRON[5]);
      [[-9, -59, 6], [7, -59, 6], [-1, -61, 10]].forEach(function (p) { R(p[0] - 1, p[1] - 1, 4, p[2] + 2, IRON[0]); R(p[0], p[1], 2, p[2], IRON[5]); R(p[0], p[1], 1, p[2], IRON[6]); });
      R(-1, -11, 2, 6, '#6A90E0'); R(-3, -9, 6, 1, '#6A90E0');
    });
    SPRITE.bell = art(30, 46, function (R) {
      foot(R, 13); plinth(R, 12, 6);
      R(-12, -36, 4, 28, IRON[0]); R(8, -36, 4, 28, IRON[0]); R(-11, -35, 2, 27, STONE[5]); R(9, -35, 2, 27, STONE[4]);
      R(-13, -39, 26, 5, IRON[0]); R(-12, -38, 24, 3, STONE[5]); R(-12, -38, 24, 1, STONE[7]); R(-2, -34, 4, 4, IRON[3]);
    });
    SPRITE.clapper = art(20, 22, function (R) {
      /* the bell itself, hung from (0,-16) so it can swing */
      [[-3, -16, 6, 3], [-5, -13, 10, 4], [-6, -9, 12, 4], [-8, -5, 16, 3]].forEach(function (r) { R(r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 1, IRON[0]); R(r[0], r[1], r[2], r[3], COPPER[3]); R(r[0], r[1], 2, r[3], COPPER[5]); R(r[0] + r[2] - 3, r[1], 3, r[3], COPPER[2]); });
      R(-8, -5, 16, 1, COPPER[5]); R(-1, -2, 3, 3, IRON[0]); R(0, -1, 1, 2, COPPER[4]);
    });
    SPRITE.coil = art(28, 42, function (R) {
      foot(R, 13); plinth(R, 12, 5); post(R, -24, -8, 2);
      /* windings: slanted copper turns, pinched at both ends */
      [6, 8, 9, 9, 8, 6].forEach(function (hw, i) {
        var y = -23 + i * 2.5 | 0; R(-hw - 1, y - 1, hw * 2 + 2, 4, IRON[0]);
        for (var x = -hw; x < hw; x++) R(x, y + ((x + hw) / 6 | 0) - 1, 1, 2, COPPER[x < -hw / 2 ? 5 : x < hw / 3 ? 3 : 2]);
      });
      /* the ball on top */
      [[-3, -37, 6, 1], [-5, -36, 10, 2], [-6, -34, 12, 4], [-5, -30, 10, 2], [-3, -28, 6, 1]].forEach(function (r) { R(r[0] - 1, r[1], r[2] + 2, r[3], IRON[0]); R(r[0], r[1], r[2], r[3], COPPER[3]); R(r[0], r[1], 2, r[3], COPPER[4]); R(r[0] + r[2] - 3, r[1], 3, r[3], COPPER[1]); });
      R(-3, -35, 3, 2, COPPER[5]); R(-3, -35, 1, 1, BONE);
    });
    /* a snapped column, one cell wide: three of them, so no two neighbours match */
    [0, 1, 2].forEach(function (k) {
      SPRITE['stub' + k] = art(22, 40, function (R) {
        foot(R, 10); block(R, -9, -5, 18, 6, 4, k + 1);
        var h = 20 + k * 4, x, i;
        for (x = -7; x < 7; x++) {
          var u = (x + 7) / 14, top = -5 - h + (hash(x >> 1, k, 33) * 6 | 0) + (k === 1 ? u * 7 : (1 - u) * 5) | 0, tone = u < 0.12 ? 6 : u < 0.4 ? 5 : u < 0.7 ? 4 : u < 0.88 ? 3 : 2;
          R(x, top, 1, -5 - top, STONE[x % 4 === 0 && tone > 2 ? tone - 2 : tone]); R(x, top, 1, 2, STONE[7]); R(x, top - 1, 1, 1, STONE[0]);
        }
        R(-8, -26, 1, 21, STONE[0]); R(7, -24, 1, 19, STONE[0]);
        R(-7, -13 - k, 14, 1, STONE[1]); crack(R, -3 + k * 2, -18, 9, k + 40);
        for (i = 0; i < 9; i++) R(-9 + hash(i, k, 34) * 12, -4 + hash(i, k, 35) * 4, 3, 1, i % 3 ? '#2C4A40' : '#5E7C5C');
      });
    });
    SPRITE.gate = art(36, 34, function (R) {
      for (var x = -15; x <= 13; x += 7) { R(x, -28, 4, 29, IRON[0]); R(x + 1, -27, 2, 27, IRON[3]); R(x + 1, -27, 1, 27, IRON[5]); R(x, 1, 4, 2, IRON[0]); R(x + 1, -30, 2, 3, IRON[6]); }
      [-22, -8].forEach(function (y) { R(-17, y, 34, 5, IRON[0]); R(-16, y + 1, 32, 3, IRON[3]); R(-16, y + 1, 32, 1, IRON[5]); });
    });
    return SPRITE;
  }
  function put(g, s, sx, sy, S) { g.drawImage(s.cv, sx - s.ax * S, sy - s.ay * S, s.w * S, s.h * S); }
  function pix(g, S, ox, oy) { return function (x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, w * S, h * S); }; }

  /* ══ state of the room ══════════════════════════════════════════════ */
  var ST: any = { strike: null, walk: null, hits: 0, hitAt: -1e9, bagAt: 0, cam: -1, camAt: 0, lastDry: null, jolt: 0, seenLine: {} };
  function now() { return performance.now(); }
  function flagged(k) { return !!(NEU.save && NEU.save.flagged(k)); }
  function setFlag(k, v) { if (NEU.save) NEU.save.flag(k, v); }
  function powered(n) { return flagged(MARK + BOARDS[n].id) || flagged('vend_pick'); }
  function calm() { return !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced()); }
  function sfx(n) { if (NEU.sfx && NEU.sfx[n]) NEU.sfx[n](); }
  function juice(t, o?) { if (NEU.juice && NEU.juice.hit) NEU.juice.hit(t, o); }
  function burst(wx, wy, n, col, spd) {
    var d = E.debug;
    if (NEU.juice && NEU.juice.burst && d) NEU.juice.burst(Math.round((wx - d.cam.x) * E.SCALE), Math.round((wy - d.cam.y) * E.SCALE), n, col, spd);
  }
  function inRoom() { return E.room === 'h1_storm' || E.room === 'h2_machine'; }
  function api() { return E.api; }
  function cellOf() { var p = api().playerAt(); return [Math.floor(p.x / 16), Math.floor((p.y - 1) / 16)]; }
  function boardAt(y) { for (var n = 0; n < 3; n++) if (y >= BOARDS[n].top && y < BOARDS[n].top + TH) return n; return -1; }
  function rodsOf(n) {
    var b = BOARDS[n];
    return api().ents().filter(function (e) { return e.rod && e.y >= b.top && e.y < b.top + TH; }).map(function (e) { return (e.y - b.top) * W + e.x; });
  }
  /* a node's place in world px: its foot, and the tip the bolt leaves from */
  var TIP = { S: 56, C: 32, L: 36, M: 34, r: 32, w: 0 };
  function node(n, i, rods) {
    var b = BOARDS[n], L = b.L, k = rods.indexOf(i) >= 0 ? 'r' : L.g.charAt(i), x = (i % W) * 16 + 8, y = (b.top + (i / W | 0)) * 16 + 16;
    return { x: x, fy: y - 3, ty: y - (k === 'w' ? 8 : TIP[k] || 0) };
  }
  var preview: any = { key: '', res: null, rods: [] };
  function predict(n) {
    var rods = rodsOf(n), key = n + ':' + rods.join();
    if (preview.key !== key) preview = { key: key, rods: rods, res: bolt(BOARDS[n].L, rods) };
    return preview;
  }

  /* ══ the strike ═════════════════════════════════════════════════════ */
  var WIND = 500, HOP = 130, TAIL = 650, POOL_TAIL = 3600;
  function ring(n) {
    if (ST.strike && !ST.strike.done) return;
    var p = predict(n), deep = 0, chain = !ST.strike;
    p.res.hops.forEach(function (h) { deep = Math.max(deep, h[2] + 1); });
    ST.strike = { n: n, t: 0, last: now(), rods: p.rods.slice(), res: p.res, deep: deep, fired: -1, done: false, ring: now() };
    sfx('rise'); juice('tick');
    if (chain) requestAnimationFrame(tick);
  }
  function tick(t) {
    var s = ST.strike;
    if (!s) return;
    if (!inRoom()) { ST.strike = null; return; }
    var dt = Math.min(50, Math.max(0, t - s.last)); s.last = t;
    if (!(NEU.juice && NEU.juice.frozen && NEU.juice.frozen()) && !document.hidden) s.t += dt;
    var wave = Math.floor((s.t - WIND) / HOP);
    while (s.fired < Math.min(wave, s.deep)) {
      s.fired++;
      if (s.fired === 0) {
        var sp = node(s.n, BOARDS[s.n].L.S, s.rods);
        juice('medium'); sfx('hit'); burst(sp.x, sp.ty, 14, ARC, 110);
      } else {
        s.res.hops.forEach(function (h) {
          if (h[2] !== s.fired - 1) return;
          var p = node(s.n, h[1], s.rods);
          burst(p.x, p.ty, 7, ARC2, 80);
        });
        juice('tick'); sfx('snap');
      }
    }
    /* wet feet: a struck pool stays live long enough to walk into it from the bell */
    if (s.res.pool && s.fired >= 0 && !s.jolted && cell(cellOf()[0], cellOf()[1]) === 'w') { s.jolted = true; jolt(); }
    if (!s.done && s.t > WIND + HOP * s.deep + 60) { s.done = true; land(s); }
    if (s.t > WIND + HOP * s.deep + (s.res.pool ? POOL_TAIL : TAIL)) { ST.strike = null; return; }
    requestAnimationFrame(tick);
  }
  var SPEAK = [
    ['the first machine clears its throat, three floors up.', 'it has been waiting to tell someone about the nuts.'],
    ['the second one wakes. its can still has no label.', 'it would rather not discuss this.'],
    ['the third hums "hold me" to nobody in particular.', 'all three are lit now. go and choose.']
  ];
  function land(s) {
    var n = s.n, b = BOARDS[n], L = b.L, lit = s.res.lit, a = api(), say = null;
    if (L.M >= 0 && lit[L.M] && !flagged('secret_storm_rune')) {
      setFlag('secret_storm_rune', 1);
      var m = node(n, L.M, s.rods); juice('large', { colour: VIOLET }); burst(m.x, m.ty, 24, VIOLET, 120);
      say = ['the rune drinks it and reads itself back: "i was a machine once."', 'it goes quiet, visibly embarrassed.'];
    }
    if (powered(n)) { if (say) a.say(say, 'narr'); return; }
    if (goal(b, s.res)) {
      setFlag(MARK + b.id, 1);
      var c = node(n, L.C, s.rods);
      juice('large', { colour: ARC }); sfx('stinger'); burst(c.x, c.ty, 30, COPPER[5], 140);
      /* the gate answers a beat later, and the machine after it */
      setTimeout(function () { if (inRoom()) { juice('small'); sfx('locked'); burst(160, b.top * 16 + 28, 12, BONE, 60); } }, 420);
      setTimeout(function () { if (inRoom()) a.say(SPEAK[n], 'narr'); }, 900);
      return;
    }
    if (L.L >= 0 && (lit[L.C] || lit[L.L])) {
      sfx('locked');
      if (!ST.seenLine.half) { ST.seenLine.half = 1; say = say || [lit[L.L] ? 'the lamp takes all of it and looks pleased.' : 'the coil fills. the lamp goes hungry, and the gate sides with the lamp.', 'two cables run to that gate. it wants both, at once.']; }
    } else {
      sfx('locked');
      if (!ST.seenLine.miss) { ST.seenLine.miss = 1; say = say || ['the bolt gets as far as it can reach and gives up.', 'the faint threads knew that already.']; }
    }
    if (say) a.say(say, 'narr');
  }
  function jolt() {
    var a = api(), dry = ST.lastDry;
    ST.jolt = now();
    juice('large', { colour: ARC }); sfx('hurt');
    if (!dry) return;
    a.cine(true);
    var t0 = now();
    (function back() {
      if (!inRoom()) { a.cine(false); return; }
      var p = a.playerAt(), dx = dry.x - p.x, dy = dry.y - p.y;
      if ((Math.abs(dx) < 3 && Math.abs(dy) < 3) || now() - t0 > 1200) { a.drive(0, 0); a.cine(false); a.say(['your hair stands up and stays up.', 'you elect to stand somewhere drier.'], 'narr'); return; }
      if (Math.abs(dx) > Math.abs(dy)) a.drive(dx > 0 ? 1 : -1, 0); else a.drive(0, dy > 0 ? 1 : -1);
      requestAnimationFrame(back);
    })();
  }

  /* a ragged line of pixels between two points */
  function zig(P, x0, y0, x1, y1, seed, amp, w, col) {
    var n = Math.max(2, Math.round(Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) / 9)), px = x0, py = y0, i, k;
    var len = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) || 1, nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
    for (i = 1; i <= n; i++) {
      var off = i === n ? 0 : (hash(i, seed, 70) - 0.5) * amp, qx = x0 + (x1 - x0) * i / n + nx * off, qy = y0 + (y1 - y0) * i / n + ny * off;
      var m = Math.max(Math.abs(qx - px), Math.abs(qy - py), 1);
      for (k = 0; k <= m; k++) P(px + (qx - px) * k / m - (w >> 1), py + (qy - py) * k / m - (w >> 1), w, w, col);
      px = qx; py = qy;
    }
  }

  /* ══ kinds ══════════════════════════════════════════════════════════ */
  function solidKind(name, def) {
    def.interactive = def.interactive || function () { return true; };
    def.promptable = def.promptable || def.interactive;
    def.width = def.width || function () { return 13; };
    def.drawPixi = function (root, e, d) { def.draw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/' }), e, d); };
    KK.kind(name, def);
  }
  function still(d) { return calm() ? 0 : d.now; }

  /* floor, threads, cables, water: everything that lies flat */
  KK.kind('stormfloor', {
    interactive: function () { return false; },
    floor: true,
    width: function () { return 0; },
    draw: function (g, e, d) {
      var L0 = NEU.engineLook && NEU.engineLook.LIT;
      if (L0 && L0.storm) {
        Object.assign(L0.storm, { amb: [0.64, 0.62, 0.82], key: [0.26, 0.29, 0.44], len: 0, cloud: 0.3, wet: 0.5, wallH: 18, cap: 1, expo: 1.6, gainL: 1.2, reach: 1.45, fog: [0.40, 0.42, 0.62], fogA: 0.07, sat: 1.08, bloom: 1, shade: [0.03, 0.02, 0.11] });
      }
      if (!floorArt) floorArt = paintFloor();
      var S = d.S, ox = d.sx - (e.x + 0.5) * 16 * S, oy = d.sy - (e.y + 1) * 16 * S, t = still(d), P = pix(g, S, ox, oy), x, y, i;
      g.drawImage(floorArt, ox - MX * S, oy - MY * S, floorArt.width * S, floorArt.height * S);
      /* water lives */
      var here = boardAt(cellOf()[1]);
      var wetLive = ST.strike && ST.strike.res.pool && ST.strike.t > WIND;
      for (y = 12; y < 16; y++) for (x = 10; x < 14; x++) {
        var f = ((t / 420 + hash(x, y, 80) * 6) | 0) % 6;
        P(x * 16 + 2 + f, y * 16 + 4 + (hash(x, y, 81) * 9 | 0), 6 - Math.abs(f - 3), 1, '#46609C');
        if (wetLive) for (i = 0; i < 2; i++) { var j = (now() / 60 | 0) + i * 7; zig(P, x * 16 + hash(x, j, 82) * 14, y * 16 + hash(y, j, 83) * 14, x * 16 + hash(x, j, 84) * 14, y * 16 + hash(y, j, 85) * 14, j, 6, 1, ARC); }
      }
      /* cables: dead copper, or live with light walking along them */
      cables().forEach(function (c) {
        if (!powered(c.board)) return;
        route(c.pts, function (x, y, k) { var on = ((k - (t / 14 | 0)) % 36 + 36) % 36; P(x, y, 2, 2, on < 8 ? ARC : '#5C78C0'); });
      });
      /* the threads: where it would jump, right now */
      if (here < 0) return;
      var p = predict(here);
      /* first circuit only: each live iron shows how far it reaches, so "one short of the coil" is visible */
      if (here === 0 && !powered(0) && !ST.strike) [BOARDS[0].L.S].concat(p.rods).forEach(function (i) {
        if (!p.res.lit[i]) return;
        var a = node(0, i, p.rods);
        DIRS.forEach(function (v) {
          for (var k = 16; k <= REACH * 16; k += 4) {
            var X = a.x + v[0] * k, Y = a.fy + v[1] * k, c = cell(X / 16 | 0, (Y + 2) / 16 | 0);
            if ('#PSBCLM'.indexOf(c) >= 0) break;
            P(X, Y, 2, 2, '#8D6CCF');
          }
        });
      });
      p.res.hops.forEach(function (h) {
        var a = node(here, h[0], p.rods), b = node(here, h[1], p.rods);
        var len = Math.abs(b.x - a.x) + Math.abs(b.fy - a.fy), k;
        for (k = 7; k < len - 5; k++) {
          var phase = ((k - (t / 45 | 0)) % 10 + 10) % 10;
          if (phase > 5) continue;
          var qx = a.x + (b.x - a.x) * k / len, qy = a.fy + (b.fy - a.fy) * k / len;
          P(qx - 1, qy - 1, 4, 4, '#2A1848'); P(qx, qy, 2, 2, phase < 2 ? '#FFFFFF' : '#C9A6FF');
        }
        for (k = -6; k <= 6; k += 2) { P(b.x + k, b.fy - 5 + Math.abs(k) * 0.5, 2, 2, '#D8C4FF'); P(b.x + k, b.fy + 4 - Math.abs(k) * 0.5, 2, 2, VIOLET); }
      });
    },
    drawPixi: function (root, e, d) { KK.all.stormfloor.draw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/' }), e, d); }
  });

  function wade(P, x, y, t) {
    var w = (t / 260 | 0) % 3;
    P(x - 7, y - 2, 14, 4, '#0B1024'); P(x - 5, y + 2, 10, 2, '#0B1024');
    P(x - 7, y - 3, 14, 1, '#8FB0F0'); P(x - 11 - w, y - 1, 3, 1, '#5C78C0'); P(x + 8 + w, y - 1, 3, 1, '#5C78C0');
    P(x - 5, y, 6, 1, '#2E4478'); P(x + 1, y + 2, 4, 1, '#2E4478');
  }

  /* what is in the air: sparks on live iron, the bolt itself, the jolt and the falling bag */
  KK.kind('stormsky', {
    interactive: function () { return false; },
    width: function () { return 0; },
    draw: function (g, e, d) {
      var S = d.S, ox = d.sx - (e.x + 0.5) * 16 * S, oy = d.sy - (e.y + 1) * 16 * S, P = pix(g, S, ox, oy), s = ST.strike, i;
      var jt = now() - ST.jolt, me = api().playerAt(), c0 = cellOf();
      /* drawn over the hero: the water hides their shins and rings them */
      if (cell(c0[0], c0[1]) === 'w') wade(P, me.x, me.y - 1, still(d));
      if (jt < 2600) {
        var p = api().playerAt();
        for (i = 0; i < 7; i++) { var hx = p.x - 7 + i * 2.3, len = 4 + (hash(i, calm() ? 0 : now() / 80 | 0, 90) * 4 | 0); zig(P, hx, p.y - 25, hx + (i - 3) * 1.2, p.y - 25 - len, i + (now() / 90 | 0), 3, 1, i & 1 ? ARC : ARC2); }
      }
      if (!s) return;
      var b = BOARDS[s.n], sp = node(s.n, b.L.S, s.rods), seed = calm() ? 1 : (s.t / 70 | 0);
      var dim = Math.min(1, s.t / WIND) * (s.t > WIND + HOP * s.deep + 250 ? 0.4 : 1);
      var cam = E.debug.cam;
      g.globalAlpha = 0.36 * dim; g.fillStyle = '#04030C'; g.fillRect(ox + (cam.x - 16) * S, oy + (cam.y - 16) * S, 352 * S, 212 * S); g.globalAlpha = 1;
      if (s.t < WIND) {
        /* the harmless shape first: a dotted column over the spire, and it crackles */
        for (var y = sp.ty - 90; y < sp.ty - 4; y += 6) P(sp.x + (hash(y, seed, 91) - 0.5) * 2, y + (s.t / 30 % 6), 1, 2, ARC2);
        for (i = 0; i < 4; i++) zig(P, sp.x, sp.ty, sp.x + (hash(i, seed, 92) - 0.5) * 26, sp.ty + (hash(i, seed, 93) - 0.3) * 30, seed + i, 7, 1, ARC2);
        return;
      }
      var age = s.t - WIND, fade = s.t > WIND + HOP * s.deep + 250;
      if (age < 260) { zig(P, sp.x + 14, sp.ty - 130, sp.x, sp.ty, seed + 3, 30, 4, ARC2); zig(P, sp.x + 14, sp.ty - 130, sp.x, sp.ty, seed + 3, 30, 2, '#FFFFFF'); }
      s.res.hops.forEach(function (h, n) {
        var k = age / HOP - h[2];
        if (k <= 0) return;
        var a = node(s.n, h[0], s.rods), c = node(s.n, h[1], s.rods), u = Math.min(1, k), x1 = a.x + (c.x - a.x) * u, y1 = a.ty + (c.ty - a.ty) * u;
        if (fade) { if (((s.t / 80 | 0) + n) & 1) zig(P, a.x, a.ty, x1, y1, seed + n * 5, 8, 1, ARC2); return; }
        zig(P, a.x, a.ty, x1, y1, seed + n * 5, 12, 3, ARC2); zig(P, a.x, a.ty, x1, y1, seed + n * 5, 12, 1, '#FFFFFF');
        P(x1 - 2, y1 - 2, 5, 5, ARC2); P(x1 - 1, y1 - 1, 3, 3, '#FFFFFF');
      });
      /* where it died: a small cross over the last iron that had nothing in reach */
      if (s.done && !goal(b, s.res) && !powered(s.n)) {
        var last = s.res.hops.length ? s.res.hops[s.res.hops.length - 1][1] : b.L.S, q = node(s.n, last, s.rods), yy = q.ty - 9;
        for (i = -3; i <= 3; i++) { P(q.x + i, yy + i, 2, 2, BONE); P(q.x + i, yy - i, 2, 2, BONE); }
      }
    },
    drawPixi: function (root, e, d) { KK.all.stormsky.draw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/' }), e, d); }
  });

  /* rods are the engine's push blocks with their own look */
  var BK = KK.all.block;
  if (!BK.__storm) {
    var bDraw = BK.draw, bPixi = BK.drawPixi;
    var rodDraw = function (g, e, d) {
      var S = d.S, ox = e.drawX == null ? 0 : Math.round((e.drawX - e.x) * 16 * S), oy = e.drawY == null ? 0 : Math.round((e.drawY - e.y) * 16 * S);
      var x = d.sx + ox, y = d.sy + oy - S, s = things().rod, n = boardAt(e.y);
      put(g, s, x, y, S);
      if (cell(e.x, e.y) === 'w') wade(pix(g, S, x, y), 0, -1, still(d));
      if (n >= 0 && (predict(n).res.lit[(e.y - BOARDS[n].top) * W + e.x] || (ST.strike && ST.strike.n === n))) {
        var on = predict(n).res.lit[(e.y - BOARDS[n].top) * W + e.x], f = calm() ? 0 : (d.now / 140 + e.x * 3 | 0) % 4;
        if (on) { var P = pix(g, S, x, y); P(-1, -38 - (f & 1), 2, 2, '#D8C4FF'); P([-5, 3, -4, 4][f], -36 - f, 1, 2, VIOLET); }
      }
    };
    BK.draw = function (g, e, d) { if (e.rod) rodDraw(g, e, d); else bDraw(g, e, d); };
    BK.drawPixi = function (root, e, d) { if (e.rod) rodDraw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/' }), e, d); else bPixi(root, e, d); };
    BK.__storm = true;
  }

  /* the Z chip rides above the bell, rod or coil instead of across it */
  var LK = NEU.engineLook;
  if (LK && LK.drawPromptPixi && !LK.__stormPrompt) {
    LK.__stormPrompt = true;
    var promptPixi = LK.drawPromptPixi;
    LK.drawPromptPixi = function (root, x, y, S, clock) { return promptPixi.call(LK, root, x, inRoom() ? y - 30 * S : y, S, clock); };
  }

  solidKind('stormstub', {
    interactive: function () { return false; },
    width: function () { return 14; },
    draw: function (g, e, d) { put(g, things()['stub' + e.k], d.sx, d.sy - d.S, d.S); }
  });
  solidKind('stormspire', {
    fire: function (e, sys) { sys.api.say(['the tallest thing left standing.', 'the sky has noticed this about it.'], 'narr'); },
    draw: function (g, e, d) {
      put(g, things().spire, d.sx, d.sy - d.S, d.S);
      var f = still(d) % 2400;
      if (f > 0 && f < 260) { var P = pix(g, d.S, d.sx, d.sy - d.S); zig(P, -1, -60, (f < 130 ? -9 : 9), -50, f / 65 | 0, 5, 1, ARC); }
    },
    light: function () { return { r: 40, col: '#7CA8FF', glow: 0.16 }; }
  });
  solidKind('stormbell', {
    fire: function (e) { ring(e.board); },
    draw: function (g, e, d) {
      var S = d.S, s = things(), ringing = ST.strike && ST.strike.n === e.board ? now() - ST.strike.ring : 1e9;
      put(g, s.bell, d.sx, d.sy - S, S);
      var swing = ringing < 1100 && !calm() ? Math.round(Math.sin(ringing / 70) * 4 * (1 - ringing / 1100)) : 0;
      put(g, s.clapper, d.sx + swing * S, d.sy - 14 * S, S);
      /* first circuit: the threads are home, so the bell asks to be rung */
      if (e.board === 0 && !powered(0) && !ST.strike && goal(BOARDS[0], predict(0).res)) {
        var Q = pix(g, S, d.sx, d.sy - 24 * S), rr = 12 + (calm() ? 4 : (d.now / 90 | 0) % 10);
        for (var j = 0; j < 24; j++) Q(Math.cos(j / 24 * 6.283) * rr, Math.sin(j / 24 * 6.283) * rr * 0.7, 2, 2, COPPER[5]);
      }
      if (ringing < 500) { var P = pix(g, S, d.sx, d.sy - 24 * S), r = 8 + ringing / 24; for (var i = 0; i < 20; i++) P(Math.cos(i / 20 * 6.283) * r, Math.sin(i / 20 * 6.283) * r * 0.6, 1, 1, COPPER[5]); }
    },
    light: function () { return { r: 30, col: '#FFC070', glow: 0.14 }; }
  });
  solidKind('stormcoil', {
    fire: function (e, sys) { sys.api.say(powered(e.board) ? ['warm, humming, spoken for.'] : ['a coil of green copper. its cable runs up to the gate, and past it.', 'it is very thirsty for something.'], 'narr'); },
    draw: function (g, e, d) {
      var S = d.S, on = powered(e.board);
      put(g, things().coil, d.sx, d.sy - S, S);
      var P = pix(g, S, d.sx, d.sy - S);
      if (on) P(-2, -35, 4, 3, '#FFFFFF');
      if (on) { var f = calm() ? 0 : (d.now / 120 | 0); P(-5, -22 + (f % 3) * 4, 10, 1, ARC); zig(P, 0, -34, (f & 1 ? -8 : 8), -28, f, 4, 1, ARC2); }
    },
    light: function (e) { return powered(e.board) ? { r: 56, col: '#7CA8FF', glow: 0.26 } : { r: 28, col: '#FFB070', glow: 0.12 }; }
  });
  solidKind('stormgate', {
    interactive: function (e) { return !powered(e.board); },
    fire: function (e, sys) { sys.api.say(BOARDS[e.board].L.L >= 0 ? ['two sockets, two cables: the coil and the lamp.', 'it opens for a full house.'] : ['iron, rusted shut around one cable.', 'it would move for electricity and nothing else.'], 'narr'); },
    width: function () { return 0; },
    draw: function (g, e, d) {
      var S = d.S, open = powered(e.board);
      e.solid = !open;
      if (!e.left) return;
      var x = d.sx + 8 * S, P = pix(g, S, x, d.sy), lit = ST.strike && ST.strike.n === e.board && ST.strike.done ? ST.strike.res.lit : null, b = BOARDS[e.board];
      if (!open) put(g, things().gate, x, d.sy - S, S);
      else { var s = things().gate; g.drawImage(s.cv, 0, 0, s.w, 10, x - s.ax * S, d.sy - 34 * S, s.w * S, 10 * S); }
      /* one socket per thing the gate drinks from */
      var keys = b.L.L >= 0 ? [b.L.L, b.L.C] : [b.L.C];
      keys.forEach(function (k, i) {
        var sx = (keys.length > 1 ? (i ? 6 : -10) : -2), on = open || (lit && lit[k]);
        P(sx - 1, -40, 6, 6, IRON[0]); P(sx, -39, 4, 4, on ? ARC : IRON[2]);
        if (!on) P(sx + 1, -38, 2, 2, IRON[0]);
      });
    }
  });

  /* the machines: the shipped cabinets, drawn dead until their circuit feeds them */
  var VEND: any = {};
  function vendArt(k, on) {
    var key = k + (on ? 'on' : 'off');
    if (VEND[key]) return VEND[key];
    var cv = document.createElement('canvas'); cv.width = 48; cv.height = 64;
    var g = cv.getContext('2d');
    KK.all.prizenpc.draw(g, { t: 'prizenpc', v: ['vend_a', 'vend_b', 'vend_c'][k], look: 'vending', x: 0, y: 0 }, { S: 1, sx: 24, sy: 58, now: 0 });
    if (!on) {
      var im = g.getImageData(0, 0, 48, 64), a = im.data;
      for (var i = 0; i < a.length; i += 4) { var l = a[i] * 0.3 + a[i + 1] * 0.6 + a[i + 2] * 0.1; a[i] = l * 0.30 + 6; a[i + 1] = l * 0.30 + 6; a[i + 2] = l * 0.42 + 12; }
      g.putImageData(im, 0, 0);
    }
    (cv as any).__neuStatic = true;
    return (VEND[key] = cv);
  }
  var NAMES = ['deez nutz', 'the can with no label', 'hold me'];
  var HIT = [
    'you hit it. it does not comment.',
    'you hit it much harder. it makes a note of this.'
  ];
  function vend(c, k) {
    if (flagged('vend_pick')) { c.say(['the machines have made their one decision. they are not taking another.'], 'narr'); return; }
    if (!powered(k)) { c.say(['dead. no light, no hum, no opinion.', 'its cable runs down the stairs.'], 'narr'); return; }
    if (!(powered(0) && powered(1) && powered(2))) { c.say(['it hums, and waits for its friends.', 'a machine should not have to open alone.'], 'narr'); return; }
    if (now() - ST.hitAt < 500 || ST.bagAt) return;
    if (ST.pick !== k) { ST.pick = k; ST.hits = 0; }
    ST.hits++; ST.hitAt = now(); setFlag('punches', ST.hits * 2);
    var x = (6 + k * 4) * 16 + 8, y = 3 * 16 - 12;
    juice(['small', 'medium', 'large'][ST.hits - 1]); sfx('hit'); burst(x, y, ST.hits * 10, COPPER[5], 60 + ST.hits * 40);
    if (ST.hits < 3) { c.say([HIT[ST.hits - 1]], 'narr'); return; }
    ST.bagAt = now();
    setFlag('punches', 6); setFlag('vend_pick', k + 1); setFlag('tripping', 1);
    if (NEU.quest) { NEU.quest.mark('a4_nutz'); NEU.quest.mark('a4_trip'); }
    c.say(['the bag drops. "' + NAMES[k] + '." the machine turns its light off, pointedly.', 'you eat it on the spot. that was quick of you.'], 'narr');
    trip();
  }
  solidKind('stormvend', {
    fire: function (e, sys) { vend(sys.api, e.k); },
    width: function () { return 24; },
    draw: function (g, e, d) {
      var S = d.S, mine = ST.pick === e.k, age = now() - ST.hitAt, off = flagged('vend_pick') && NEU.save.flag('vend_pick') === e.k + 1;
      var on = powered(e.k) && !(off && !(ST.bagAt && now() - ST.bagAt < 900));
      var kick = mine && age < 260 && !calm() ? Math.round(Math.sin(age / 26) * ST.hits * 2 * (1 - age / 260)) : 0;
      g.drawImage(vendArt(e.k, on), d.sx + (kick - 24) * S, d.sy - 58 * S, 48 * S, 64 * S);
      var P = pix(g, S, d.sx + kick * S, d.sy);
      if (on && !calm() && ((d.now / 300 + e.k) | 0) % 5) P(-10, -49, 20, 1, '#E0A04A');
      if (mine && ST.hits && !off) { var slide = ST.hits * 3; P(-10, -36 + slide, 7, 6, IRON[0]); P(-9, -35 + slide, 5, 4, '#D8A24A'); P(-9, -35 + slide, 5, 1, '#FFF0B0'); }
      if (mine && ST.bagAt) {
        var t = (now() - ST.bagAt) / 420, yy = Math.min(1, t * t) * 36 - 30;
        if (t < 3) { P(-7, yy - 1, 9, 8, IRON[0]); P(-6, yy, 7, 6, '#E4B452'); P(-5, yy + 1, 4, 2, '#FFF2C0'); }
      }
    },
    light: function (e) { return powered(e.k) && !(flagged('vend_pick') && NEU.save.flag('vend_pick') === e.k + 1) ? { r: 66, col: '#E0A04A', glow: 0.24 } : null; }
  });

  /* ══ the trip walk ══════════════════════════════════════════════════
     Down from the machines to the black water, on the player's own feet. */
  var bars = null;
  function letterbox(on) {
    if (!bars) bars = document.getElementById('cineBars');
    if (!bars) { bars = document.createElement('div'); bars.id = 'cineBars'; bars.setAttribute('aria-hidden', 'true'); document.body.appendChild(bars); }
    bars.classList.toggle('on', on);
  }
  function plan(sx, sy) {
    var ents = api().ents(), prev: any = {}, q = [[sx, sy]], i, d, path, k;
    function solid(x, y) {
      var c = cell(x, y);
      if (c === '#' || c === 'P' || c === 'S' || c === 'B') return true;
      return ents.some(function (e) { return !e.dead && (e.solid || e.t === 'block') && e.x === x && e.y === y; });
    }
    prev[sx + ',' + sy] = true;
    for (i = 0; i < q.length; i++) {
      var cur = q[i];
      if (cell(cur[0], cur[1]) === 'w') {
        path = [];
        for (k = cur[0] + ',' + cur[1]; prev[k] !== true; k = prev[k].k) path.unshift(prev[k].c);
        return path;
      }
      for (d = 0; d < 4; d++) {
        var nx = cur[0] + DIRS[d][0], ny = cur[1] + DIRS[d][1]; k = nx + ',' + ny;
        if (prev[k] || solid(nx, ny)) continue;
        prev[k] = { k: cur[0] + ',' + cur[1], c: [nx, ny] }; q.push([nx, ny]);
      }
    }
    return null;
  }
  function trip() {
    if (ST.walk) return;
    var w: any = ST.walk = { path: null, i: 0, t0: 0, moved: now(), lx: 0, ly: 0 };
    (function step() {
      var a = api();
      if (!inRoom() || ST.walk !== w) { ST.walk = null; return; }
      if (NEU.tboxOpen && NEU.tboxOpen()) { w.moved = now(); requestAnimationFrame(step); return; }
      if (!w.path) {
        a.cine(true); a.pace(72, 160); letterbox(true); document.body.classList.add('is-trip');
        var c = cellOf(); w.path = plan(c[0], c[1]) || []; w.t0 = w.moved = now();
      }
      var p = a.playerAt(), t = w.path[w.i];
      /* stuck (a rod left in the way) or done: the water takes you from here */
      if (!t || now() - w.moved > 1500 || now() - w.t0 > 30000) { a.drive(0, 0); sink(); return; }
      var dx = t[0] * 16 + 8 - p.x, dy = t[1] * 16 + 12 - p.y;
      if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) { w.i++; if (w.i === (w.path.length >> 1) && a.stumble) a.stumble(); }
      else if (Math.abs(dx) > Math.abs(dy)) a.drive(dx > 0 ? 1 : -1, 0);
      else a.drive(0, dy > 0 ? 1 : -1);
      if (Math.abs(p.x - w.lx) + Math.abs(p.y - w.ly) >= 0.2) w.moved = now();
      w.lx = p.x; w.ly = p.y;
      requestAnimationFrame(step);
    })();
  }
  function sink() {
    var a = api(), p = a.playerAt();
    setFlag('water_portal', 1);
    juice('large', { colour: '#9FE0FF' }); sfx('whoosh'); burst(p.x, p.y - 6, 20, '#9FE0FF', 110);
    if (NEU.engineTrans && NEU.engineTrans.setOrigin) NEU.engineTrans.setOrigin(0.5, 0.6);
    setTimeout(function () {
      ST.walk = null;
      if (!inRoom()) { letterbox(false); return; }
      a.go('h3_trip', 'in', 'portal:water');
      setTimeout(function () { letterbox(false); a.cine(false); a.pace(0, 0); }, 900);
    }, calm() ? 200 : 700);
  }

  /* ══ the room ═══════════════════════════════════════════════════════ */
  var hint = null;
  function hud(show) {
    if (!hint) {
      hint = document.createElement('div');
      hint.style.cssText = 'position:fixed;right:12px;bottom:40px;z-index:72;font:16px "Pixelify Sans",monospace;color:#8A8598;background:#08080B;border:1px solid #2a2a35;padding:4px 8px;pointer-events:none';
      document.body.appendChild(hint);
    }
    var key = function (k) { return NEU.keys && NEU.keys.label ? NEU.keys.label(k) : k; };
    var text = key('z') + ' push / ring · U undo · R reset';
    if (hint.textContent !== text) hint.textContent = text;
    hint.style.display = show ? '' : 'none';
  }
  function frame() {
    if (!inRoom() || !E.api) { hud(false); ST.watching = false; return; }
    var c = cellOf(), p = api().playerAt(), room = api().room, t = Math.max(0, Math.min(3, Math.floor(c[1] / TH)));
    if (room) room.__spawn = 't' + t;           /* R and reload put you back on this terrace, not at the bottom */
    if (cell(c[0], c[1]) !== 'w') ST.lastDry = { x: c[0] * 16 + 8, y: c[1] * 16 + 12 };
    hud(!ST.walk && t > 0);
    requestAnimationFrame(frame);
  }
  function watch() { if (!ST.watching) { ST.watching = true; requestAnimationFrame(frame); } }

  /* the camera frames one terrace at a time, and glides between them */
  function camRect(a) {
    var p = a.playerAt(), t = Math.max(0, Math.min(3, Math.floor((p.y - 4) / 16 / TH)));
    var want = Math.max(-6, Math.min(H * 16 - 182, t * TH * 16 - 12)), n = now(), dt = Math.min(100, n - ST.camAt);
    if (ST.cam < 0 || n - ST.camAt > 400 || calm()) ST.cam = want;
    else ST.cam += (want - ST.cam) * (1 - Math.pow(0.992, dt));
    ST.camAt = n;
    return { x: 0, y: Math.round(ST.cam) / 16, w: W, h: 11.25 };
  }

  function entities() {
    var out: any[] = [
      { t: 'stormfloor', x: 0, y: 0 },
      { t: 'stormsky', x: 0, y: H - 1, roomSpan: true },
      { t: 'save', x: 2, y: 37 },
      { t: 'exit', x: 0, y: 36, to: 'g_hall', spawn: 'stage8', style: 'stairs' }
    ];
    function prop(v, x, y, more?) {
      var e: any = { t: 'prizeprop', v: v, x: x, y: y, solid: true };
      for (var k in more || {}) e[k] = more[k];
      out.push(e);
    }
    BOARDS.forEach(function (b, n) {
      b.rows.forEach(function (row, y) {
        for (var x = 0; x < row.length; x++) {
          var c = row.charAt(x), Y = b.top + y;
          if (c === 'r') out.push({ t: 'block', push: true, rod: true, x: x, y: Y });
          else if (c === 'S') out.push({ t: 'stormspire', solid: true, board: n, x: x, y: Y });
          else if (c === 'B') out.push({ t: 'stormbell', solid: true, board: n, x: x, y: Y });
          else if (c === 'C') out.push({ t: 'stormcoil', solid: true, board: n, x: x, y: Y });
          else if (c === 'L') prop('stormlamp', x, Y, { k: 0, lines: ['a lamp you could have sworn you lit on the way up.', 'it wants the next bolt too. it is not shy about it.'] });
          else if (c === 'M') prop('menhir', x, Y, { k: 0, lines: ['a rune stone with an iron vein down the middle.', 'it is not on any cable.'] });
          else if (c === 'P') out.push({ t: 'stormstub', solid: true, k: (x + Y * 2) % 3, x: x, y: Y });
        }
      });
      out.push({ t: 'stormgate', board: n, solid: true, left: true, x: 9, y: b.top + 1 });
      out.push({ t: 'stormgate', board: n, solid: true, x: 10, y: b.top + 1 });
    });
    for (var k = 0; k < 3; k++) out.push({ t: 'stormvend', solid: true, k: k, x: 6 + k * 4, y: 3 });
    DECOR.forEach(function (d) {
      prop(d[0], d[1], d[2], d[0] === 'rubble' && d[2] === 37 ? { secret: true, flag: 'secret_h1', lines: ['under the loose stones, a rune scratched by hand.', 'someone stood here a long time, waiting for the weather to stop.'] } : { k: d[3] });
    });
    prop('stormpillar', 2, 4, { k: 2 }); prop('stormpillar', 17, 4, { k: 0 }); prop('stormlamp', 4, 3, { k: 0 }); prop('stormlamp', 16, 3, { k: 1 });
    out.push({ t: 'prizeprop', v: 'hpanel', x: 3, y: 7, secret: true, flag: 'secret_h2', lines: ['a service panel. under the grime, a scratch: one, then two, then nothing.', 'someone counted.'] });
    return out;
  }

  var TILES = ROWS.map(function (r) { return r.replace(/[SBCLMPrV]/g, '.'); }).join('\n');
  var SPAWNS = {
    default: { x: 1, y: 36, face: 'right' }, top: { x: 1, y: 36, face: 'right' }, start: { x: 8, y: 35, face: 'up' },
    hall: { x: 10, y: 7, face: 'up' }, door: { x: 10, y: 7, face: 'up' },
    t0: { x: 10, y: 7, face: 'up' }, t1: { x: 9, y: 18, face: 'up' }, t2: { x: 9, y: 28, face: 'up' }, t3: { x: 1, y: 36, face: 'right' }
  };
  function register(id, fallback) {
    var spawns: any = Object.assign({}, SPAWNS);
    if (fallback) spawns.default = spawns[fallback];
    E.register(id, {
      tileset: 'storm',
      tiles: TILES,
      spawns: spawns,
      entities: entities(),
      camRect: camRect,
      onEnter: function (c) {
        ST.strike = null; ST.hits = 0; ST.bagAt = 0; ST.pick = -1; ST.cam = -1; preview.key = '';
        watch();
        /* a save from before the trip was committed on the decision holds nutz and no flag */
        if (NEU.save && NEU.save.has('nutz')) { NEU.save.take('nutz'); setFlag('tripping', 1); }
        if (flagged('tripping') && flagged('vend_pick') && !flagged('water_portal')) { setTimeout(trip, 600); return; }
        if (flagged('h1_seen')) return;
        setFlag('h1_seen', 1);
      }
    });
  }
  register('h1_storm', null);
  register('h2_machine', 'hall');

  /* ══ remake hooks ═══════════════════════════════════════════════════ */
  function proof() {
    var notes = [], ok = true;
    /* from = the cell a player arrives in */
    var FROM = [[8, 8], [9, 8], [9, 8]];
    BOARDS.forEach(function (b, n) {
      var from = FROM[n][1] * W + FROM[n][0], r = solve(b, from, goal);
      var already = goal(b, bolt(b.L, b.L.rods));
      if (!r || already) ok = false;
      notes.push(b.id + ': ' + (r ? r.pushes + ' pushes' : 'UNSOLVABLE') + (already ? ' (solved at start!)' : ''));
    });
    var secret = solve(BOARDS[0], 8 * W + 8, function (b, res) { return !!res.lit[b.L.M]; });
    var pool = BOARDS[2], dry = { L: Object.assign({}, pool.L, { g: pool.L.g.replace(/w/g, '.') }) };
    var needsWater = !solve(dry, 8 * W + 9, goal, 30000);
    if (!secret || !needsWater) ok = false;
    notes.push('rune: ' + (secret ? secret.pushes + ' pushes' : 'unreachable'), 'pool hall ' + (needsWater ? 'needs the water' : 'solvable dry!'), 'R restores the solvable start');
    return { ok: ok, note: notes.join('; ') };
  }

  /* plays one terrace with the real verbs: walk by drive(), push and ring by the z key. For the playtest only. */
  function auto(n) {
    var b = BOARDS[n], c = cellOf();
    var arrive = c[1] >= b.top && c[1] < b.top + TH ? null : [9, b.top + 8];
    if (arrive) c = arrive;
    var r = solve({ L: Object.assign({}, b.L, { rods: rodsOf(n) }) }, (c[1] - b.top) * W + c[0], function (_b, res) { return goal(b, res); });
    if (!r) return Promise.resolve('no solution');
    var sleep = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    function walk(tx, ty) {
      var a = api(), s = cellOf(), prev: any = {}, q: any[] = [s], i, d, k, path = [];
      prev[s.join()] = true;
      for (i = 0; i < q.length; i++) {
        if (q[i][0] === tx && q[i][1] === ty) break;
        for (d = 0; d < 4; d++) {
          var nx = q[i][0] + DIRS[d][0], ny = q[i][1] + DIRS[d][1], ch = cell(nx, ny);
          if (prev[nx + ',' + ny] || '#PSBCLMV'.indexOf(ch) >= 0 || a.ents().some(function (e) { return (e.solid || e.t === 'block') && e.x === nx && e.y === ny; })) continue;
          prev[nx + ',' + ny] = q[i]; q.push([nx, ny]);
        }
      }
      for (k = [tx, ty]; k && prev[k.join()] !== true; k = prev[k.join()]) path.unshift(k);
      a.cine(true);
      return new Promise(function (ok) {
        var j = 0, t0 = now();
        (function step() {
          var p = a.playerAt(), t = path[j];
          if (!t || now() - t0 > 8000) { a.drive(0, 0); a.cine(false); ok(null); return; }
          var dx = t[0] * 16 + 8 - p.x, dy = t[1] * 16 + 12 - p.y;
          if (Math.abs(dx) <= 1.5 && Math.abs(dy) <= 1.5) j++;
          else if (Math.abs(dx) > 1.5) a.drive(dx > 0 ? 1 : -1, 0);
          else a.drive(0, dy > 0 ? 1 : -1);
          requestAnimationFrame(step);
        })();
      });
    }
    function press(dir) {
      var key = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'][dir];
      dispatchEvent(new KeyboardEvent('keydown', { key: key }));
      return sleep(70).then(function () { dispatchEvent(new KeyboardEvent('keyup', { key: key })); return sleep(50); }).then(function () { dispatchEvent(new KeyboardEvent('keydown', { key: 'z' })); dispatchEvent(new KeyboardEvent('keyup', { key: 'z' })); return sleep(200); });
    }
    var bell = b.L.B, bx = bell % W, by = b.top + (bell / W | 0);
    return r.path.reduce(function (chain, m) {
      return chain.then(function () { var d = DIRS[m[2]]; return walk(m[0] - d[0], b.top + m[1] - d[1]).then(function () { return press(m[2]); }); });
    }, arrive ? Promise.resolve(walk(arrive[0], arrive[1])) : Promise.resolve()).then(function () {
      /* stand beside the bell, on whichever side is open */
      var side = [3, 0, 1, 2].filter(function (d) { var x = bx - DIRS[d][0], y = by - DIRS[d][1]; return cell(x, y) === '.' && !api().ents().some(function (e) { return e.rod && e.x === x && e.y === y; }); })[0];
      return walk(bx - DIRS[side][0], by - DIRS[side][1]).then(function () { return press(side); });
    }).then(function () { return sleep(2000); }).then(function () { return n + ': ' + r.pushes + ' pushes, powered=' + powered(n) + ' rods=' + rodsOf(n).join(); });
  }

  NEU.remakes.storm = {
    title: 'borrow the lightning',
    /* playtest only: power the terraces below n and stand at its foot */
    skip: function (n) {
      for (var i = 0; i < n; i++) setFlag(MARK + BOARDS[i].id, 1);
      E.enter('h1_storm', n > 2 ? 'hall' : 't' + (3 - n));
      return n;
    },
    start: function () {
      ['vend_pick', 'punches', 'tripping', 'water_portal', 'storm_a', 'storm_b', 'storm_c', 'secret_storm_rune', 'h1_seen'].forEach(function (k) { setFlag(k, 0); });
      if (NEU.save && NEU.save.has('nutz')) NEU.save.take('nutz');
      things();
      E.enter('h1_storm', 'start');
    },
    proof: proof,
    auto: auto,
    state: function () {
      var c = E.api ? cellOf() : null, n = c ? boardAt(c[1]) : -1;
      return { room: E.room, cell: c, board: n, rods: n >= 0 ? rodsOf(n) : [], powered: [powered(0), powered(1), powered(2)], striking: !!ST.strike, hits: ST.hits,
        flags: { vend_pick: NEU.save && NEU.save.flag('vend_pick'), tripping: NEU.save && NEU.save.flag('tripping'), punches: NEU.save && NEU.save.flag('punches'), rune: NEU.save && NEU.save.flag('secret_storm_rune') } };
    }
  };
})();
