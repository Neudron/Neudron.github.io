/* roofs.ts — "the upstairs": one rooftop world above the city, crossed with planks.

   Rules (the game and proof() share them):
     a plank fits ONE width: the pale short one 2 tiles, the strapped long beam 3 tiles.
     z lays it straight ahead; z at the end of your own bridge hauls it back; you hold one at a time.
     ladders need both hands. r resets the roof group you are on, u takes back one plank move. */
(function () {
  'use strict';
  var NEU: any = (window as any).NEU = (window as any).NEU || {};
  var E: any = NEU.engine, KK: any = NEU.engineKinds;
  if (!E || !E.register || !KK) return;
  if (E.tileset) E.tileset('wex_city', { solid: '#', colours: { '#': '#0b0e14', '.': '#0d1119', ',': '#1c2333' } });

  var ROOM = 'wex_city_01', T = 16, W = 56, H = 40;
  var VOID = 0, ROOF = 1, CHIM = 2, BLOCK = 3, LADDER = 4;
  var DIRS: any = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] };
  var DN = ['right', 'down', 'left', 'up'];

  /* ── the map ────────────────────────────────────────────────────── */
  /* x, y, w, h, section, material */
  var ROOFS: any[] = [
    [2, 30, 8, 7, 0, 'tar', 'A'], [12, 29, 7, 8, 0, 'slate', 'B'], [22, 30, 9, 9, 0, 'pan', 'C'], [21, 35, 1, 2, 0, 'pan', 'Cj'],
    [24, 22, 8, 5, 1, 'slate', 'D'], [33, 16, 6, 6, 1, 'copper', 'E'], [40, 23, 9, 4, 1, 'tar', 'F'],
    [46, 11, 9, 7, 2, 'tin', 'G'], [29, 7, 8, 8, 2, 'slate', 'H'], [46, 5, 5, 3, 2, 'pan', 'K'], [39, 5, 4, 3, 2, 'tar', 'M'], [51, 0, 5, 3, 2, 'copper', 'N'],
    [27, 0, 7, 3, 3, 'slate', 'P'], [6, 5, 12, 7, 3, 'tar', 'Wt']
  ];
  /* chimney pots: x, y, section */
  var CHIMS = [[34, 24, 1], [41, 18, 1], [41, 20, 1], [43, 12, 2], [39, 12, 2], [53, 6, 2], [24, 1, 3], [24, 4, 3], [20, 1, 3], [17, 1, 3]];
  var LADDERS: any[] = [{ x: 28, y0: 27, y1: 29 }, { x: 47, y0: 18, y1: 22 }, { x: 31, y0: 3, y1: 6 }];
  var LINES = [
    'lanterns that never share a shadow.',
    'street names on the tiles, all of them changed.',
    'a market roof held up by old notices.',
    'a bridge whose shadow falls on a different street.',
    'a clock court knee-deep in still water.',
    'a chimney breathes slow smoke over the roofline. the path loops back on itself.',
    'a shut kiosk keeps the corner. you skirt the middle and keep going.',
    'the viaduct hums overhead. you cross it without stopping.'
  ];
  /* skylights: two tiles each, the people of the old rooms */
  var SKY = [[5, 31], [14, 31], [25, 33], [28, 23], [35, 18], [42, 25], [51, 13], [32, 10]];
  var STACKS = [[9, 30], [17, 30], [29, 37], [24, 37], [33, 16], [48, 26], [54, 17], [29, 14], [36, 14], [27, 2], [17, 11]];
  var LAMPS = [[2, 36], [18, 36], [30, 30], [24, 26], [38, 21], [40, 26], [54, 11], [36, 7], [46, 7], [33, 2], [6, 11], [13, 5], [16, 10]];
  var TANK = { x: 7, y: 5, w: 4, h: 3 };
  var SHRINE = [54, 0], HATCH = [2, 30], FIRE1 = [30, 33], FIRE2 = [29, 12], FIREW = [6, 9], PIPE1 = [2, 33], PIPE2 = [2, 35];

  /* section entries (where r puts you), planks (len, x, y) and the cell that clears it */
  var SECS: any[] = [
    { entry: [4, 33, 'right'], planks: [[2, 6, 33]], goal: [28, 30] },
    { entry: [28, 25, 'up'], planks: [[2, 26, 24]], goal: [47, 23] },
    { entry: [47, 16, 'up'], planks: [[2, 50, 14], [3, 48, 15]], goal: [31, 7] },
    { entry: [31, 2, 'left'], planks: [[2, 29, 1], [3, 24, 4]], goal: [11, 7] }
  ];

  var KIND = new Uint8Array(W * H), SEC = new Int8Array(W * H).fill(-1), NAME: string[] = [];
  function id(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x; }
  (function () {
    ROOFS.forEach(function (r) {
      for (var y = r[1]; y < r[1] + r[3]; y++) for (var x = r[0]; x < r[0] + r[2]; x++) { KIND[id(x, y)] = ROOF; SEC[id(x, y)] = r[4]; NAME[id(x, y)] = r[6]; }
    });
    CHIMS.forEach(function (c) { KIND[id(c[0], c[1])] = CHIM; SEC[id(c[0], c[1])] = c[2]; });
    LADDERS.forEach(function (l) { for (var y = l.y0; y <= l.y1; y++) KIND[id(l.x, y)] = LADDER; });
    function block(x, y) { KIND[id(x, y)] = BLOCK; }
    SKY.forEach(function (s) { block(s[0], s[1]); block(s[0] + 1, s[1]); });
    STACKS.forEach(function (s) { block(s[0], s[1]); });
    LAMPS.forEach(function (s) { block(s[0], s[1]); });
    for (var y = TANK.y; y < TANK.y + TANK.h; y++) for (var x = TANK.x; x < TANK.x + TANK.w; x++) block(x, y);
    block(SHRINE[0], SHRINE[1]); block(FIRE1[0], FIRE1[1]); block(FIRE2[0], FIRE2[1]); block(FIREW[0], FIREW[1]);
  })();
  function stands(k) { return KIND[k] === ROOF || KIND[k] === CHIM; }

  /* ── the plank rules ────────────────────────────────────────────── */
  /* from standing cell p looking along d: the bridge a plank of this length would make, or why not */
  function span(p, d, len, taken) {
    var x = p % W, y = (p / W) | 0, v = DIRS[DN[d]], cells: number[] = [], i, k;
    for (i = 1; i <= 6; i++) {
      k = id(x + v[0] * i, y + v[1] * i);
      if (k < 0) break;
      if (KIND[k] !== VOID || taken[k]) break;
      cells.push(k);
    }
    var end = id(x + v[0] * i, y + v[1] * i), lands = end >= 0 && stands(end) && i <= 6 && !taken[end];
    if (!cells.length) return null;
    if (!lands) return { ok: false, why: 'nothing over there to rest it on.', cells: cells.slice(0, len), end: -1 };
    if (cells.length > len) return { ok: false, why: 'too short. it does not reach.', cells: cells.slice(0, len), end: end };
    if (cells.length < len) return { ok: false, why: 'too long. it will not sit.', cells: cells, end: end };
    return { ok: true, why: '', cells: cells, end: end, a: p, b: end, d: d };
  }
  function takenBy(planks) {
    var o: any = {};
    planks.forEach(function (q) { if (q.br) q.br.cells.forEach(function (c) { o[c] = 1; }); });
    return o;
  }
  function freshPlanks(s) { return SECS[s].planks.map(function (p) { return { len: p[0], at: id(p[1], p[2]), br: null }; }); }

  /* ── proof: the whole puzzle as a search over (where you can walk, what you hold, where the planks lie) ── */
  var comp = new Int16Array(W * H).fill(-1);
  (function () {
    var n = 0;
    for (var i = 0; i < W * H; i++) if (stands(i) && comp[i] < 0) {
      var q = [i]; comp[i] = n;
      while (q.length) { var p = q.pop() as number; DN.forEach(function (name) { var v = DIRS[name], k = id(p % W + v[0], ((p / W) | 0) + v[1]); if (k >= 0 && stands(k) && comp[k] < 0) { comp[k] = n; q.push(k); } }); }
      n++;
    }
  })();
  function reach(p, taken) {
    var seen: any = {}, from: any = {}, q = [p], head = 0; seen[p] = 1; from[p] = -1;
    while (head < q.length) {
      var c = q[head++];
      for (var d = 0; d < 4; d++) {
        var v = DIRS[DN[d]], k = id(c % W + v[0], ((c / W) | 0) + v[1]);
        if (k >= 0 && !seen[k] && (stands(k) || taken[k])) { seen[k] = 1; from[k] = c; q.push(k); }
      }
    }
    return { seen: seen, from: from, list: q };
  }
  function pathFrom(from, target) {
    var out: number[][] = [], at = target;
    while (at >= 0) { out.unshift([at % W, (at / W) | 0]); at = from[at]; }
    return out;
  }
  function dropFace(p, taken) {
    for (var d = 0; d < 4; d++) {
      var v = DIRS[DN[d]], k = id(p % W + v[0], ((p / W) | 0) + v[1]);
      if (k >= 0 && (stands(k) || taken[k])) return DN[d];
    }
    return 'down';
  }
  function solve(s, goal) {
    var start = id(SECS[s].entry[0], SECS[s].entry[1]);
    var queue: any[] = [{ p: start, carry: -1, pl: freshPlanks(s), n: 0, prev: null, act: null }], seen: any = {}, head = 0, states = 0;
    while (head < queue.length && states < 40000) {
      var st = queue[head++], taken = takenBy(st.pl), R = reach(st.p, taken);
      var low = 1e9; R.list.forEach(function (k) { if (stands(k) && k < low) low = k; });
      var key = low + '|' + st.carry + '|' + st.pl.map(function (q) { return q.br ? 'b' + q.br.cells[0] + ',' + (q.br.d & 1) : q.at < 0 ? 'h' : 'l' + comp[q.at]; }).join(';');
      if (seen[key]) continue;
      seen[key] = 1; states++;
      if (R.seen[goal]) {
        var acts: any[] = [{ do: 'go', at: [goal % W, (goal / W) | 0], path: pathFrom(R.from, goal) }];
        for (var cur = st; cur && cur.act; cur = cur.prev) acts.unshift(cur.act);
        return { moves: st.n, states: states, route: acts };
      }
      var push = function (p, carry, i, change, act) {
        var pl = st.pl.map(function (q) { return { len: q.len, at: q.at, br: q.br }; });
        for (var f in change) pl[i][f] = change[f];
        queue.push({ p: p, carry: carry, pl: pl, n: st.n + 1, prev: st, act: act });
      };
      if (st.carry >= 0) {
        var dropped: any = {};
        R.list.forEach(function (p) {
          if (!stands(p)) return;
          for (var d = 0; d < 4; d++) {
            var b: any = span(p, d, st.pl[st.carry].len, taken);
            if (b && b.ok) push(p, -1, st.carry, { br: b }, { do: 'lay', at: [p % W, (p / W) | 0], face: DN[d], len: st.pl[st.carry].len, path: pathFrom(R.from, p) });
          }
          if (KIND[p] === ROOF && !dropped[comp[p]]) {
            dropped[comp[p]] = 1;
            push(p, -1, st.carry, { at: p }, { do: 'drop', at: [p % W, (p / W) | 0], face: dropFace(p, taken), len: st.pl[st.carry].len, path: pathFrom(R.from, p) });
          }
        });
      } else st.pl.forEach(function (q, i) {
        if (q.br) {
          if (R.seen[q.br.a]) push(q.br.a, i, i, { br: null, at: -1 }, { do: 'lift', at: [q.br.a % W, (q.br.a / W) | 0], face: DN[q.br.d], len: q.len, path: pathFrom(R.from, q.br.a) });
          if (R.seen[q.br.b]) push(q.br.b, i, i, { br: null, at: -1 }, { do: 'lift', at: [q.br.b % W, (q.br.b / W) | 0], face: DN[(q.br.d + 2) & 3], len: q.len, path: pathFrom(R.from, q.br.b) });
        } else if (q.at >= 0 && R.seen[q.at]) push(q.at, i, i, { at: -1 }, { do: 'take', at: [q.at % W, (q.at / W) | 0], len: q.len, path: pathFrom(R.from, q.at) });
      });
    }
    return { moves: -1, states: states, route: [] };
  }
  function proof() {
    var out: string[] = [], ok = true, moves = 0, groups: any[] = [], route: any[] = [];
    SECS.forEach(function (s, i) {
      var r = solve(i, id(s.goal[0], s.goal[1]));
      if (r.moves < 0) ok = false; else moves += r.moves;
      out.push('roof group ' + (i + 1) + ': ' + r.moves + ' plank moves, ' + r.states + ' states');
      groups.push(r.route);
      route.push.apply(route, r.route.map(function (a) { return Object.assign({ sec: i }, a); }));
      if (LADDERS[i]) {
        var l = LADDERS[i], lp: number[][] = [[s.goal[0], s.goal[1]]];
        for (var ly = l.y1; ly >= l.y0 - 1; ly--) lp.push([l.x, ly]);
        if (SECS[i + 1]) lp.push([SECS[i + 1].entry[0], SECS[i + 1].entry[1]]);
        route.push({ sec: i, do: 'ladder', at: [l.x, l.y0 - 1], path: lp });
      }
    });
    var secret = solve(2, id(SHRINE[0] - 1, SHRINE[1]));
    if (secret.moves < 0) ok = false;
    /* no plank of a group reaches another group, so planks can never leak and r (fresh group) always recovers */
    var leak = 0;
    SECS.forEach(function (s, i) {
      for (var p = 0; p < W * H; p++) if (stands(p) && SEC[p] === i) for (var d = 0; d < 4; d++) s.planks.forEach(function (pl) {
        var b = span(p, d, pl[0], {}); if (b && b.ok && SEC[b.b] !== i) leak++;
      });
    });
    if (leak) ok = false;
    return { ok: ok, note: out.join('; ') + '; secret ' + secret.moves + ' moves; ' + moves + ' moves to the tower; ' + leak + ' cross-group bridges; r restores the solved start state',
      route: route, groups: groups, secret: secret.route };
  }

  /* ── pixel tools ────────────────────────────────────────────────── */
  function hash(x, y, s?) { var h = (x * 374761393 + y * 668265263 + (s || 0) * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function canvas(w, h, paint) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d') as any;
    function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
    paint(R, g);
    return cv;
  }
  var made: any = {};
  function art(key, w, h, paint) { return NEU.gfx.texture('roofs/' + key, function () { return made[key] || (made[key] = canvas(w, h, paint)); }); }

  var INK = '#0B0A12';
  var MAT: any = {
    slate: ['#1B1D2C', '#282C40', '#333852', '#414864', '#5A6280'],
    tar: ['#1A1822', '#26242F', '#302E3A', '#3C3946', '#56525F'],
    pan: ['#241620', '#38202A', '#482A32', '#5C373C', '#7C5050'],
    copper: ['#112329', '#1C373B', '#274A4B', '#34605A', '#53867A'],
    tin: ['#1D202C', '#2D3240', '#3A4050', '#4A5263', '#6B7486']
  };
  var BRICK = ['#140D16', '#22141D', '#2F1C26', '#3D2530', '#54333C'];
  var STONE = ['#1E1D29', '#34333F', '#4A4955', '#66656E', '#8C8A8C'];
  var IRON = ['#0E0E15', '#1E1F29', '#333542', '#515463', '#7E8290'];
  var WOOD = ['#1D1214', '#3A2620', '#56392A', '#745036', '#9C7048'];
  var PALE = ['#2A1C18', '#5A4030', '#80603F', '#A48054', '#C8A674'];
  var WARM = ['#5A2C1C', '#9A5426', '#D08A32', '#F4B850', '#FFE09A'];
  var BONE = '#EDE7DE', VIOLET = '#B892FF', BLOOD = '#B01018';

  function roofAt(x, y) { var k = id(x, y); return k >= 0 && NAME[k] !== undefined; }

  /* the house under a roof edge: brick, a course of stone, windows that thin out into the dark */
  function facade(R, x, y, w, seed, deep) {
    var i, j, k;
    for (j = 0; j < deep; j++) {
      var shade = j < 10 ? 3 : j < 24 ? 2 : j < deep - 8 ? 1 : 0;
      for (i = 0; i < w; i++) {
        if (j > deep - 8 && ((i + j) & 1) && j > deep - 5) continue;            /* dithered foot, the street shows through */
        R(x + i, y + j, 1, 1, BRICK[shade]);
      }
      if (j % 4 === 3 && j < deep - 6) R(x, y + j, w, 1, BRICK[Math.max(0, shade - 1)]);
    }
    for (j = 0; j < deep - 8; j += 4) for (i = ((j >> 2) & 1) * 4; i < w - 1; i += 8) R(x + i, y + j, 1, 3, BRICK[0]);
    R(x, y, w, 2, STONE[0]); R(x, y + 2, w, 1, INK);
    for (i = 6; i + 10 <= w; i += 19) {
      k = hash(x + i, y, seed);
      var lit = k > 0.62, cold = k > 0.93, wy = y + 7 + (k > 0.3 ? 0 : 2);
      R(x + i - 1, wy - 1, 10, 15, INK);
      R(x + i, wy, 8, 13, lit ? (cold ? '#2C4A72' : WARM[1]) : '#131728');
      if (lit) { R(x + i, wy, 8, 6, cold ? '#4A6E9C' : WARM[2]); R(x + i + 1, wy + 1, 3, 2, cold ? '#8CB4D8' : WARM[3]); }
      else R(x + i + 1, wy + 1, 2, 3, '#2A3250');
      R(x + i + 3, wy, 1, 13, INK); R(x + i, wy + 6, 8, 1, INK);
      R(x + i - 1, wy + 13, 10, 2, STONE[2]); R(x + i - 1, wy + 13, 10, 1, STONE[3]);
      if (lit && k > 0.78) { R(x + i + 4, wy + 8, 3, 5, INK); R(x + i + 5, wy + 6, 2, 3, INK); }   /* somebody at the window */
    }
  }

  function surface(R, r) {
    var X = r[0] * T, Y = r[1] * T, w = r[2] * T, h = r[3] * T, M = MAT[r[5]], i, j, k, m = r[5];
    R(X, Y, w, h, M[2]);
    if (m === 'slate' || m === 'pan') {
      var step = m === 'slate' ? 7 : 6, wide = m === 'slate' ? 9 : 6;
      for (j = 0; j < h; j += step) for (i = -((j / step) & 1) * 4; i < w; i += wide) {
        k = hash(X + i, Y + j, 3);
        var xa = Math.max(0, i), ww = Math.min(w, i + wide) - xa, hh = Math.min(step, h - j);
        if (ww <= 0) continue;
        R(X + xa, Y + j, ww, hh, k > 0.82 ? M[3] : k < 0.14 ? M[1] : M[2]);
        R(X + xa, Y + j + hh - 1, ww, 1, M[0]); R(X + xa, Y + j, 1, hh, M[1]);
        if (k > 0.6) R(X + xa + 1, Y + j, Math.max(0, ww - 3), 1, M[3]);
        if (m === 'pan' && ww > 3) { R(X + xa + 1, Y + j + 1, 1, hh - 2, M[4]); R(X + xa + ww - 2, Y + j + 1, 1, hh - 2, M[1]); }
      }
    } else if (m === 'tar') {
      for (j = 0; j < h; j++) for (i = 0; i < w; i++) { k = hash(X + i, Y + j, 4); if (k > 0.93) R(X + i, Y + j, 1, 1, k > 0.985 ? M[4] : M[3]); else if (k < 0.07) R(X + i, Y + j, 1, 1, M[1]); }
      for (j = 21; j < h; j += 26) { R(X, Y + j, w, 1, M[0]); R(X, Y + j + 1, w, 1, M[3]); for (i = 9; i < w; i += 31) R(X + i, Y + j - 1, 2, 1, IRON[4]); }
    } else {
      for (i = 0; i < w; i += 14) { R(X + i, Y, 1, h, M[0]); R(X + i + 1, Y, 1, h, M[4]); R(X + i + 2, Y, 1, h, M[3]); }
      for (j = 30; j < h; j += 36) { R(X, Y + j, w, 1, M[0]); R(X, Y + j + 1, w, 1, M[3]); }
      for (i = 0; i < w * h / 90; i++) { k = hash(i, X, 5); R(X + ((hash(i, Y, 6) * (w - 4)) | 0), Y + ((k * (h - 6)) | 0), 2 + ((k * 3) | 0), 3, m === 'copper' ? (k > 0.5 ? '#3F7A66' : M[1]) : (k > 0.7 ? '#4A3434' : M[1])); }
    }
    /* standing water with the moon in it */
    for (i = 0; i < w * h / 2600; i++) {
      var px = X + 8 + ((hash(i, X, 7) * (w - 30)) | 0), py = Y + 8 + ((hash(i, Y, 8) * (h - 18)) | 0);
      R(px + 3, py, 10, 1, '#1D2846'); R(px, py + 1, 17, 2, '#1D2846'); R(px + 2, py + 3, 11, 1, '#1D2846'); R(px + 4, py + 1, 5, 1, '#5A6EA0'); R(px + 11, py + 2, 2, 1, '#8EA0CC');
    }
    /* moss, leaves, litter */
    for (i = 0; i < w * h / 380; i++) { k = hash(i, X + Y, 9); R(X + ((hash(i, X, 10) * (w - 3)) | 0), Y + ((hash(i, Y, 11) * (h - 3)) | 0), 2, 1, k > 0.7 ? '#3E5B40' : k > 0.45 ? '#6A4A34' : M[0]); }
    /* a low stone lip on every edge that drops; the north one stands, the south one shows its face */
    for (i = 0; i < r[2]; i++) for (j = 0; j < r[3]; j++) {
      var tx = r[0] + i, ty = r[1] + j, x = tx * T, y = ty * T;
      if (!roofAt(tx, ty - 1)) { R(x, y, T, 5, STONE[1]); R(x, y, T, 2, STONE[3]); R(x, y, T, 1, STONE[4]); R(x, y + 5, T, 2, M[0]); R(x + 15, y, 1, 5, INK); }
      if (!roofAt(tx - 1, ty)) { R(x, y, 4, T, STONE[1]); R(x, y, 2, T, STONE[3]); R(x + 4, y, 2, T, M[0]); if (ty & 1) R(x, y + 15, 4, 1, INK); }
      if (!roofAt(tx + 1, ty)) { R(x + 12, y, 4, T, STONE[1]); R(x + 12, y, 1, T, STONE[2]); R(x + 15, y, 1, T, INK); if (ty & 1) R(x + 12, y + 15, 4, 1, INK); }
      if (!roofAt(tx, ty + 1)) { R(x, y + 10, T, 2, STONE[3]); R(x, y + 10, T, 1, STONE[4]); R(x, y + 12, T, 4, STONE[1]); R(x, y + 15, T, 1, INK); R(x + (tx & 1 ? 7 : 14), y + 12, 1, 3, INK); }
    }
  }

  function skylight(R, x, y, who) {
    var i;
    R(x + 2, y + 15, 31, 3, 'rgba(8,6,16,0.55)');
    R(x, y - 3, 32, 19, IRON[1]); R(x, y - 3, 32, 1, IRON[4]); R(x, y - 3, 1, 19, IRON[3]); R(x + 31, y - 3, 1, 19, INK);
    R(x + 2, y - 1, 28, 15, WARM[1]); R(x + 2, y - 1, 28, 8, WARM[2]); R(x + 4, y, 7, 3, WARM[3]);
    var S = '#241019', cx = x + 9 + (who % 3) * 5;
    if (who === 0) { R(cx, y + 4, 4, 4, S); R(cx - 1, y + 8, 6, 6, S); R(cx + 9, y + 2, 3, 3, WARM[4]); R(cx + 10, y + 5, 1, 9, S); }
    else if (who === 1) { R(cx - 2, y + 9, 12, 2, S); R(cx, y + 3, 4, 4, S); R(cx - 1, y + 7, 5, 3, S); R(cx + 6, y + 6, 4, 3, BONE); }
    else if (who === 2) { for (i = 0; i < 4; i++) { R(x + 4 + i * 7, y + 2 + (i & 1) * 3, 5, 6, BONE); R(x + 5 + i * 7, y + 4 + (i & 1) * 3, 3, 1, S); } R(cx + 4, y + 9, 4, 5, S); }
    else if (who === 3) { R(cx, y + 2, 4, 4, S); R(cx - 1, y + 6, 6, 8, S); R(cx + 5, y + 7, 8, 1, S); R(cx + 13, y + 7, 1, 7, VIOLET); }
    else if (who === 4) { R(x + 2, y + 9, 28, 5, '#24405E'); R(x + 5, y + 10, 8, 1, '#6A90B8'); R(cx + 4, y + 2, 7, 7, BONE); R(cx + 7, y + 3, 1, 3, S); R(cx + 7, y + 5, 3, 1, S); }
    else if (who === 5) { R(cx, y + 6, 8, 8, S); R(cx + 1, y + 3, 2, 3, S); R(cx + 6, y + 3, 2, 3, S); R(cx + 2, y + 8, 1, 1, WARM[4]); R(cx + 5, y + 8, 1, 1, WARM[4]); }
    else if (who === 6) { R(cx - 3, y + 3, 14, 11, S); R(cx - 1, y + 5, 10, 4, WARM[0]); R(cx + 1, y + 6, 2, 2, BONE); }
    else { R(cx, y + 4, 4, 4, S); R(cx - 2, y + 8, 8, 6, S); R(cx + 8, y + 4, 4, 4, S); R(cx + 6, y + 8, 8, 6, S); }
    R(x + 11, y - 1, 1, 15, IRON[1]); R(x + 21, y - 1, 1, 15, IRON[1]); R(x + 2, y + 6, 28, 1, IRON[2]);
    R(x + 24, y, 4, 1, '#FFF2C8'); R(x + 23, y + 1, 2, 1, '#FFF2C8');
  }

  function roofLayer() {
    return canvas(W * T, H * T, function (R) {
      var order = ROOFS.slice().sort(function (a, b) { return (a[1] + a[3]) - (b[1] + b[3]); });
      /* ladder walls first: the face of the higher house with the iron on it */
      order.forEach(function (r) { facade(R, r[0] * T, (r[1] + r[3]) * T, r[2] * T, 20 + r[0], 46); });
      CHIMS.forEach(function (c) {
        var x = c[0] * T, y = c[1] * T, j;
        for (j = 14; j < 46; j++) { if (j > 38 && (j & 1)) continue; R(x + 2, y + j, 12, 1, BRICK[j < 24 ? 3 : j < 34 ? 2 : 1]); R(x + 2, y + j, 2, 1, BRICK[4]); R(x + 12, y + j, 2, 1, BRICK[0]); if (j % 4 === 0) R(x + 2, y + j, 12, 1, BRICK[0]); }
        R(x, y, 16, 15, INK); R(x + 1, y + 1, 14, 9, STONE[3]); R(x + 1, y + 1, 14, 2, BONE); R(x + 1, y + 1, 2, 9, STONE[3]); R(x + 3, y + 4, 10, 4, STONE[1]);
        R(x + 4, y + 5, 3, 2, INK); R(x + 9, y + 5, 3, 2, INK); R(x + 1, y + 10, 14, 4, STONE[1]); R(x + 1, y + 10, 14, 1, STONE[3]);
      });
      order.forEach(function (r) { surface(R, r); });
      LADDERS.forEach(function (l) {
        var x = l.x * T, y0 = l.y0 * T - 6, y1 = (l.y1 + 1) * T + 6, j;
        R(x - 2, l.y0 * T, 20, (l.y1 - l.y0 + 1) * T, BRICK[1]);
        for (j = l.y0 * T; j < (l.y1 + 1) * T; j += 5) { R(x - 2, j, 20, 1, BRICK[0]); R(x + ((j % 10) ? 3 : 10), j, 1, 5, BRICK[0]); }
        R(x - 3, l.y0 * T, 1, (l.y1 - l.y0 + 1) * T, INK); R(x + 18, l.y0 * T, 1, (l.y1 - l.y0 + 1) * T, INK);
        R(x + 2, y0, 2, y1 - y0, IRON[3]); R(x + 2, y0, 1, y1 - y0, IRON[4]); R(x + 12, y0, 2, y1 - y0, IRON[3]); R(x + 13, y0, 1, y1 - y0, IRON[1]);
        for (j = y0 + 3; j < y1 - 2; j += 5) { R(x + 4, j, 8, 2, IRON[2]); R(x + 4, j, 8, 1, IRON[4]); }
      });
      SKY.forEach(function (s, i) { skylight(R, s[0] * T, s[1] * T, i); });
      /* the hatch down into the stairwell */
      var hx = HATCH[0] * T, hy = HATCH[1] * T;
      R(hx + 1, hy + 2, 14, 13, INK); R(hx + 2, hy + 3, 12, 11, '#1A0F10'); for (var j = 0; j < 4; j++) { R(hx + 3, hy + 4 + j * 3, 10, 1, WOOD[3 - (j >> 1)]); R(hx + 3, hy + 5 + j * 3, 10, 1, WOOD[1]); }
      R(hx + 1, hy + 1, 14, 2, STONE[3]); R(hx + 5, hy + 12, 6, 2, WARM[1]);
    });
  }

  /* the city a long way down: streets, smaller roofs, pinprick windows. Drawn slower than the roofs. */
  function streetLayer() {
    return canvas(W * T, H * T, function (R) {
      var w = W * T, h = H * T, x, y, i, k;
      R(0, 0, w, h, '#0A0C18');
      for (y = 0; y < h; y += 58) for (x = -((y / 58) & 1) * 31; x < w; x += 74) {
        k = hash(x, y, 30);
        var bw = 44 + ((k * 20) | 0), bh = 32 + ((hash(x, y, 31) * 14) | 0), bx = x + 6, by = y + 6, tone = ['#141A2C', '#171628', '#121C26', '#1C1826'][(hash(x, y, 32) * 4) | 0];
        R(bx + 3, by + bh, bw, 9, '#080912');
        R(bx, by, bw, bh, tone); R(bx, by, bw, 1, '#2A3350'); R(bx, by, 1, bh, '#222A44'); R(bx, by + (bh >> 1), bw, 1, '#0E1120');
        for (i = 3; i < bw - 3; i += 6) if (hash(bx + i, by, 33) > 0.72) R(bx + i, by + bh + 3, 2, 3, hash(bx + i, by, 34) > 0.85 ? '#6C8CC0' : '#B07A34');
        if (k > 0.55) { R(bx + 6, by + 5, 5, 6, '#232A40'); R(bx + 6, by + 5, 5, 1, '#3A4466'); }
      }
      for (y = 50; y < h; y += 116) {                        /* lamp lines along every other street */
        for (x = 8; x < w; x += 38) if (hash(x, y, 35) > 0.3) { R(x - 3, y + 3, 9, 3, '#24160F'); R(x - 1, y + 2, 5, 5, '#3A2414'); R(x + 1, y + 3, 2, 2, '#E8A44C'); }
      }
      for (y = 0; y < h; y++) { var cx = 300 + Math.round(Math.sin(y / 70) * 34); R(cx, y, 26, 1, '#0D1730'); if (y % 7 === 0) R(cx + 4 + ((hash(y, 1, 36) * 14) | 0), y, 5, 1, '#3C5486'); R(cx - 1, y, 1, 1, '#2A2E44'); R(cx + 26, y, 1, 1, '#2A2E44'); }
      /* a church and its clock, standing above the rest */
      R(150, 250, 44, 100, '#101220'); R(150, 250, 2, 100, '#283052');
      for (i = 0; i < 26; i++) R(172 - i, 224 + i, i * 2, 1, i & 1 ? '#191C30' : '#1F2339');
      R(171, 208, 2, 16, '#283052'); R(167, 212, 10, 2, '#283052');
      R(164, 262, 16, 16, '#C8B88A'); R(166, 264, 12, 12, '#E8DCB0'); R(171, 266, 2, 6, INK); R(171, 271, 5, 2, INK);
      for (i = 0; i < 3; i++) { R(158 + i * 11, 296, 6, 16, '#3A2A50'); R(159 + i * 11, 298, 4, 12, '#6C4C9A'); }
      for (i = 0; i < 700; i++) R((hash(i, 1, 40) * w) | 0, (hash(i, 2, 40) * h) | 0, 1, 1, hash(i, 3, 40) > 0.8 ? '#8A6A38' : '#232B48');
    });
  }

  /* ── things that stand on the roofs ─────────────────────────────── */
  function stackArt() {
    return art('stack', 18, 32, function (R) {
      R(0, 29, 18, 3, 'rgba(8,6,16,0.55)');
      R(2, 10, 14, 21, INK); R(3, 11, 12, 19, BRICK[3]); R(3, 11, 2, 19, BRICK[4]); R(12, 11, 3, 19, BRICK[1]);
      for (var j = 14; j < 30; j += 4) { R(3, j, 12, 1, BRICK[1]); R(5 + (j % 8), j + 1, 1, 3, BRICK[1]); }
      R(1, 9, 16, 4, STONE[2]); R(1, 9, 16, 1, STONE[4]); R(1, 12, 16, 1, INK);
      R(3, 2, 5, 8, INK); R(4, 3, 3, 6, '#80473C'); R(4, 3, 1, 6, '#A2644D'); R(10, 4, 5, 6, INK); R(11, 5, 3, 4, '#653533'); R(3, 2, 5, 1, '#A2644D');
    });
  }
  function lampArt() {
    return art('lamp', 14, 40, function (R) {
      R(2, 37, 11, 3, 'rgba(8,6,16,0.55)');
      R(5, 35, 4, 3, IRON[2]); R(6, 12, 2, 24, IRON[3]); R(6, 12, 1, 24, IRON[4]);
      R(2, 2, 10, 11, INK); R(3, 4, 8, 8, WARM[2]); R(4, 5, 6, 6, WARM[3]); R(6, 6, 2, 4, WARM[4]); R(6, 4, 1, 8, IRON[2]);
      R(2, 2, 10, 2, IRON[3]); R(4, 0, 6, 2, IRON[2]); R(3, 12, 8, 1, IRON[3]);
    });
  }
  function fireArt(open) {
    return art('fire' + open, 24, 34, function (R) {
      R(2, 31, 22, 3, 'rgba(8,6,16,0.55)');
      R(3, 8, 3, 25, IRON[3]); R(18, 8, 3, 25, IRON[3]); R(3, 8, 1, 25, IRON[4]); R(18, 8, 1, 25, IRON[4]);
      R(3, 6, 18, 3, IRON[2]); R(3, 6, 18, 1, IRON[4]); R(5, 3, 2, 4, IRON[3]); R(17, 3, 2, 4, IRON[3]);
      if (open) { for (var j = 12; j < 32; j += 5) { R(6, j, 12, 2, IRON[2]); R(6, j, 12, 1, IRON[4]); } }
      else { R(6, 12, 12, 12, INK); for (var i = 0; i < 4; i++) { R(7, 13 + i * 3, 10, 2, IRON[2]); R(7, 13 + i * 3, 10, 1, IRON[3]); } R(11, 11, 2, 15, BLOOD); R(9, 22, 6, 4, WARM[1]); R(11, 23, 2, 2, WARM[4]); }
    });
  }
  function pipeArt() {
    return art('pipe', 14, 30, function (R) {
      R(2, 27, 12, 3, 'rgba(8,6,16,0.55)');
      R(4, 4, 6, 24, INK); R(5, 5, 4, 22, '#2F5E55'); R(5, 5, 1, 22, '#73A48C'); R(3, 10, 8, 2, IRON[3]); R(3, 20, 8, 2, IRON[3]);
      R(2, 1, 10, 5, INK); R(3, 2, 8, 3, '#478070'); R(3, 2, 8, 1, '#73A48C');
    });
  }
  function shrineArt(lit) {
    return art('shrine' + lit, 20, 28, function (R) {
      R(1, 25, 19, 3, 'rgba(8,6,16,0.55)');
      R(3, 6, 14, 20, INK); R(4, 7, 12, 18, STONE[2]); R(5, 4, 10, 3, INK); R(6, 5, 8, 3, STONE[3]); R(4, 7, 2, 18, STONE[3]); R(14, 7, 2, 18, STONE[1]);
      R(7, 10, 6, 2, STONE[0]); R(9, 8, 2, 7, STONE[0]);
      R(6, 18, 3, 6, BONE); R(6, 18, 1, 6, '#FFFFFF'); R(7, 15, 1, 3, lit ? WARM[4] : INK); if (lit) R(6, 16, 3, 1, WARM[3]);
      R(10, 22, 8, 3, '#A89C8C'); R(10, 22, 8, 1, BONE); R(12, 21, 4, 1, '#8A8AA8');
    });
  }
  function tankArt() {
    return art('tank', 80, 118, function (R) {
      var i, j;
      R(4, 112, 74, 6, 'rgba(8,6,16,0.55)');
      [10, 38, 66].forEach(function (x) { R(x, 76, 5, 40, INK); R(x + 1, 76, 3, 39, IRON[3]); R(x + 1, 76, 1, 39, IRON[4]); });
      for (i = 0; i < 28; i++) { R(15 + i, 80 + i, 2, 2, IRON[2]); R(65 - i, 80 + i, 2, 2, IRON[2]); }
      R(6, 76, 68, 5, IRON[2]); R(6, 76, 68, 1, IRON[4]);
      R(9, 30, 62, 47, INK);
      for (i = 0; i < 60; i += 5) { var tone = i < 10 ? 4 : i < 30 ? 3 : i < 45 ? 2 : 1; R(10 + i, 31, 5, 45, WOOD[tone]); R(10 + i + 4, 31, 1, 45, WOOD[0]); R(10 + i + 1, 34 + (i * 7) % 30, 1, 6, WOOD[tone - 1]); }
      [36, 52, 70].forEach(function (y) { R(9, y, 62, 3, IRON[1]); R(9, y, 62, 1, IRON[3]); for (i = 14; i < 70; i += 9) R(i, y + 1, 1, 1, IRON[4]); });
      for (j = 0; j < 24; j++) { var half = 4 + Math.round(j * 1.45); R(40 - half - 1, 7 + j, half * 2 + 2, 1, INK); R(40 - half, 7 + j, half * 2, 1, (j % 4 === 3) ? '#1F3E41' : '#2E5855'); R(40 - half, 7 + j, Math.max(2, half >> 1), 1, '#44736A'); R(40 + (half >> 1), 7 + j, half >> 1, 1, '#1F3E41'); }
      R(38, 1, 4, 7, INK); R(39, 2, 2, 5, IRON[4]); R(6, 30, 68, 3, INK); R(7, 30, 66, 1, '#6A9688');
      for (j = 34; j < 116; j += 6) { R(52, j, 12, 2, IRON[4]); } R(51, 32, 2, 84, IRON[3]); R(63, 32, 2, 84, IRON[1]);
      R(20, 56, 1, 9, '#B07058'); R(21, 64, 1, 6, '#B07058');
    });
  }
  function plankArt(len, vert) {
    var L = len * T + 10, D = len === 3 ? 12 : 9;
    return art('plank' + len + (vert ? 'v' : 'h'), vert ? D + 3 : L, vert ? L : D + 3, function (R0) {
      var R = vert ? function (x, y, w, h, c) { R0(y, x, h, w, c); } : R0;
      var M = len === 3 ? WOOD : PALE, i;
      R(2, D, L - 3, 3, 'rgba(8,6,16,0.5)');
      R(0, 0, L, D, INK); R(1, 1, L - 2, D - 2, M[2]); R(1, 1, L - 2, 2, M[4]); R(1, D - 3, L - 2, 2, M[1]);
      for (i = 0; i < L / 5; i++) { var x = 3 + ((hash(i, len, 50) * (L - 14)) | 0), y = 3 + ((hash(i, len, 51) * (D - 6)) | 0); R(x, y, 4 + ((hash(i, len, 52) * 8) | 0), 1, M[hash(i, len, 53) > 0.5 ? 1 : 3]); }
      if (len === 3) {
        [3, L >> 1, L - 6].forEach(function (x) { R(x, 0, 3, D, IRON[1]); R(x, 0, 1, D, IRON[4]); R(x + 1, 2, 1, 1, BONE); R(x + 1, D - 3, 1, 1, BONE); });
      } else {
        [3, L - 5].forEach(function (x) { R(x, 2, 1, 1, INK); R(x, D - 3, 1, 1, INK); R(x + 1, 2, 1, 1, M[4]); });
        R((L >> 1) - 2, 2, 1, D - 4, M[0]);
      }
    });
  }
  function keyArt(c) {                                          /* the soft white outline on a bridge you can haul */
    return art('mark' + c.charCodeAt(1), 16, 16, function (R) {
      [[0, 0, 5, 1], [0, 0, 1, 5], [11, 0, 5, 1], [15, 0, 1, 5], [0, 15, 5, 1], [0, 11, 1, 5], [11, 15, 5, 1], [15, 11, 1, 5]].forEach(function (q) { R(q[0], q[1], q[2], q[3], c); });
    });
  }
  function ghostArt(ok) {
    return art('ghost' + (ok ? 1 : 0), 16, 16, function (R) {
      var c = ok ? '#FFFFFF' : '#FF4A58', i;
      for (i = 0; i < 16; i += 5) { R(i, 1, 3, 2, c); R(i, 13, 3, 2, c); }
      if (ok) { R(0, 6, 16, 4, 'rgba(237,231,222,0.3)'); R(5, 7, 5, 2, c); R(8, 5, 2, 6, c); R(10, 6, 2, 4, c); }
      else for (i = 0; i < 9; i++) { R(3 + i, 3 + i, 2, 2, c); R(11 - i, 3 + i, 2, 2, c); }
    });
  }

  /* ── live state ─────────────────────────────────────────────────── */
  var S: any = null, def: any = null, api: any = null, frame: any = { ox: 0, oy: 0, S: 4 }, roofsCv: any = null, streetCv: any = null;
  function save() { return NEU.save; }
  function flagged(k) { return !!(save() && save().flagged && save().flagged(k)); }
  function setFlag(k, v) { if (save()) save().flag(k, v); }
  function fresh() { return { sec: 0, carry: -1, planks: SECS.map(function (_s, i) { return freshPlanks(i); }), hist: [], cat: 0, ghost: null, busy: false, moved: 0, seenRoof: {} as any, lit: 0 }; }
  S = fresh();
  function planks() { return S.planks[S.sec]; }
  function taken() {
    var o: any = {};
    S.planks.forEach(function (set) { set.forEach(function (q) { if (q.br) q.br.cells.forEach(function (c) { o[c] = 1; }); }); });
    return o;
  }
  /* the engine's walls are the room grid: rebuild it from the map, the bridges and what is in your hands */
  function applyGrid() {
    var t = taken(), y, x, row, k;
    for (y = 0; y < H; y++) {
      row = '';
      for (x = 0; x < W; x++) { k = y * W + x; row += (stands(k) || t[k] || (KIND[k] === LADDER && S.carry < 0) || (x === HATCH[0] && y === HATCH[1])) ? '.' : '#'; }
      def.grid[y] = row;
    }
  }
  function feet() { var p = api.player; return { x: p.x, y: p.y, cx: Math.floor(p.x / T), cy: Math.floor((p.y - 1) / T), face: p.face }; }
  function looseNear(f) {
    var best = -1, bd = 1e9;
    planks().forEach(function (q, i) {
      if (q.br || q.at < 0) return;
      var dx = Math.abs(q.at % W - f.cx), dy = Math.abs(((q.at / W) | 0) - f.cy);
      if (dx <= 2 && dy <= 1 && dx + dy < bd) { bd = dx + dy; best = i; }
    });
    return best;
  }
  function talkable(f) {
    return api.ents().some(function (e) {
      if (!(e.t === 'roofsky' || e.t === 'roofprop' && e.act && shown(e))) return false;
      var w = e.wide || 1;
      return f.cy >= e.y - 1 && f.cy <= e.y + 1 && f.cx >= e.x - 1 && f.cx <= e.x + w;
    });
  }
  function facingProp(f) {
    var v = DIRS[f.face] || DIRS.down, ax = f.cx + v[0], ay = f.cy + v[1];
    return api.ents().some(function (e) {
      if (!(e.t === 'roofsky' || (e.t === 'roofprop' && e.act && shown(e)))) return false;
      var w = e.wide || 1;
      return (ay === e.y && ax >= e.x && ax < e.x + w) || (f.cy === e.y && f.cx >= e.x && f.cx < e.x + w);
    });
  }
  /* what z would do right now; drives both the key and the preview */
  function action() {
    if (!api || S.busy) return null;
    var f = feet(), v = DIRS[f.face] || DIRS.down, p = id(f.cx, f.cy), ahead = id(f.cx + v[0], f.cy + v[1]), t = taken(), i;
    if (p < 0) return null;
    if (!stands(p)) {
      /* a toe on your own plank still counts as standing at its end */
      if (S.carry < 0) for (i = 0; i < planks().length; i++) {
        var on = planks()[i].br;
        if (!on) continue;
        var first = on.cells[0], last = on.cells[on.cells.length - 1], along = (on.d & 1) ? f.y - 4 : f.x, size = (on.d & 1) ? 1 : 0;
        var into = f.face === DN[on.d], back = f.face === DN[(on.d + 2) & 3];
        var lo = (size ? (first / W | 0) : first % W) * T, hi = (size ? (last / W | 0) : last % W) * T + T;
        /* cells run a -> b, so for left/up bridges "first" is the high end */
        if (on.d >= 2) { var t0 = (size ? (last / W | 0) : last % W) * T; hi = (size ? (first / W | 0) : first % W) * T + T; lo = t0; }
        var nearA = Math.abs(along - (on.d >= 2 ? hi : lo)) < 11, nearB = Math.abs(along - (on.d >= 2 ? lo : hi)) < 11;
        if (into && p === first && nearA) return { type: 'lift', i: i, br: on, p: on.a, from: DN[on.d] };
        if (back && p === last && nearB) return { type: 'lift', i: i, br: on, p: on.b, from: DN[(on.d + 2) & 3] };
      }
      return null;
    }
    if (S.carry >= 0) {
      var q = planks()[S.carry];
      if (ahead >= 0 && KIND[ahead] === VOID && !t[ahead]) {
        var b: any = span(p, DN.indexOf(f.face), q.len, t);
        if (b) return { type: 'lay', span: b, len: q.len, p: p, d: DN.indexOf(f.face) };
      }
      if (facingProp(f)) return null;
      i = looseNear(f);
      if (i >= 0) return { type: 'swap', i: i, p: p };
      if (talkable(f)) return null;
      return KIND[p] === ROOF ? { type: 'drop', p: p, quiet: true } : null;
    }
    for (i = 0; i < planks().length; i++) {
      var br = planks()[i].br;
      if (br && (br.a === p && br.cells[0] === ahead || br.b === p && br.cells[br.cells.length - 1] === ahead)) return { type: 'lift', i: i, br: br, p: p };
    }
    if (facingProp(f)) return null;
    i = looseNear(f);
    return i >= 0 ? { type: 'take', i: i, p: p } : null;
  }

  function burstAt(wx, wy, n, col) { if (NEU.juice && NEU.juice.burst) NEU.juice.burst(wx * frame.S - frame.ox, wy * frame.S - frame.oy, n, col, 110); }
  function thud(tier, d?) { if (NEU.juice) NEU.juice.hit(tier, d); }
  function sfx(n, v?) { if (NEU.sfx && NEU.sfx[n]) NEU.sfx[n](v); }
  function remember() {
    var f = feet();
    S.hist.push({ sec: S.sec, carry: S.carry, pl: planks().map(function (q) { return { len: q.len, at: q.at, br: q.br }; }), x: f.cx, y: f.cy, face: f.face });
    if (S.hist.length > 40) S.hist.shift();
  }
  function mid(cells) { var x = 0, y = 0; cells.forEach(function (c) { x += c % W + 0.5; y += ((c / W) | 0) + 0.5; }); return { x: x / cells.length * T, y: y / cells.length * T }; }

  function perform(a) {
    var f = feet(), v = DIRS[f.face] || DIRS.down, m;
    if (a.type === 'lay') {
      if (!a.span.ok) {
        thud('small', { dx: v[0], dy: v[1] }); sfx('locked');
        api.say([a.span.why], 'narr');
        return;
      }
      remember();
      var q = planks()[S.carry]; q.br = a.span; q.at = -1; S.carry = -1; S.moved++;
      applyGrid();
      m = mid(a.span.cells);
      thud(q.len === 3 ? 'medium' : 'small', { dx: v[0], dy: v[1] }); sfx('snap'); sfx('hit', 0.35);
      burstAt(a.span.end % W * T + 8 - v[0] * 7, ((a.span.end / W) | 0) * T + 8 - v[1] * 7, 9, '#B8AC94');
      S.drop = { x: m.x, y: m.y, t: 0, i: planks().indexOf(q) };
    } else if (a.type === 'lift') {
      /* if your boots are over the plank, lean back first: hauling it from under them would wedge you */
      var over = false;
      a.br.cells.forEach(function (c) {
        var x = c % W * T, y = ((c / W) | 0) * T;
        if (f.x + 5 > x && f.x - 5 < x + T && f.y > y && f.y - 8 < y + T) over = true;
      });
      if (over) {
        S.busy = true; api.cine(true);
        var n = 0;
        (function back() {
          var g = feet(), clear = true;
          a.br.cells.forEach(function (c) { var x = c % W * T, y = ((c / W) | 0) * T; if (g.x + 5 > x && g.x - 5 < x + T && g.y > y && g.y - 8 < y + T) clear = false; });
          if (clear || n++ > 40) { api.cine(false); S.busy = false; if (clear) haul(a, v); return; }
          api.drive(-v[0], -v[1]); api.later(back, 16);
        })();
        return;
      }
      haul(a, v);
    } else if (a.type === 'take' || a.type === 'swap') {
      remember();
      var got = planks()[a.i];
      if (a.type === 'swap') planks()[S.carry].at = got.at;
      got.at = -1; S.carry = a.i; S.moved++;
      applyGrid();
      thud('small'); sfx('tick'); sfx('whoosh');
      burstAt(f.x, f.y - 14, 6, '#C8A674');
    } else if (a.type === 'drop') {
      remember();
      planks()[S.carry].at = a.p; S.carry = -1; S.moved++;
      applyGrid();
      thud('small'); sfx('hit', 0.2);
      burstAt(f.x, f.y - 2, 6, '#8A8598');
    }
  }
  function haul(a, v) {
    remember();
    var q = planks()[a.i], m = mid(q.br.cells);
    q.br = null; q.at = -1; S.carry = a.i; S.moved++;
    applyGrid();
    thud('small', { dx: -v[0], dy: -v[1] }); sfx('whoosh'); sfx('tick');
    burstAt(m.x, m.y, 7, '#8A8598');
  }

  /* put the player somewhere: re-enter the room on a spawn made for it (0.22 s iris) */
  function place(x, y, face) {
    def.spawns.roofs_at = { x: x, y: y, face: face };
    E.enter(ROOM, 'roofs_at', {});
  }
  function reset() {
    var s = SECS[S.sec];
    S.planks[S.sec] = freshPlanks(S.sec); S.carry = -1; S.hist = []; S.busy = false; S.drop = null;
    api.cine(false); applyGrid();
    place(s.entry[0], s.entry[1], s.entry[2]);
    thud('small'); sfx('whoosh');
  }
  function undo() {
    var h = S.hist.pop();
    if (!h || h.sec !== S.sec) { sfx('locked'); return; }
    S.planks[h.sec] = h.pl; S.carry = h.carry; S.drop = null; applyGrid();
    place(h.x, h.y, h.face);
    sfx('tick');
  }

  /* ── small DOM: the one-line key hint, and the view from the top ── */
  var hintEl: any = null, vista: any = null;
  function lab(k) { return NEU.keys && NEU.keys.label ? NEU.keys.label(k) : k; }
  function hint(on) {
    if (!on) { if (hintEl) hintEl.remove(); hintEl = null; return; }
    if (!hintEl) {
      hintEl = document.createElement('div');
      hintEl.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:99990;font:16px "Pixelify Sans",monospace;color:#A49CB0;background:#08080B;border:1px solid #2a2a35;padding:4px 10px;white-space:nowrap;pointer-events:none';
      document.body.appendChild(hintEl);
    }
    hintEl.textContent = lab('z') + ' lay / haul / set down  ·  u take back  ·  r start this roof over';
  }

  /* the peak: the whole city, drifting past, and you on the tank with the cat */
  function openVista() {
    if (vista) return;
    var w = 480, h = 270, wrap: any = document.createElement('div');
    wrap.id = 'roofsVista';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99991;background:#05050A;display:flex;align-items:center;justify-content:center;flex-direction:column';
    var cv: any = document.createElement('canvas'); cv.width = w; cv.height = h;
    cv.style.cssText = 'width:100vw;height:56.25vw;max-height:100vh;max-width:177.8vh;image-rendering:pixelated';
    wrap.appendChild(cv); document.body.appendChild(wrap);
    var g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    var sky = canvas(w, h, function (R) {
      var bands = ['#07060F', '#0A0916', '#0E0C1E', '#130F27', '#191330', '#201839', '#281D42', '#31234A'], i, j;
      for (i = 0; i < bands.length; i++) { R(0, i * 22, w, 22, bands[i]); if (i) for (j = 0; j < w; j += 2) { R(j, i * 22, 1, 1, bands[i - 1]); R(j + 1, i * 22 + 2, 1, 1, bands[i - 1]); } }
      R(0, 176, w, h - 176, '#31234A');
      for (i = 0; i < 190; i++) R((hash(i, 1, 60) * w) | 0, (hash(i, 2, 60) * 130) | 0, 1, 1, hash(i, 3, 60) > 0.85 ? BONE : '#6A6494');
      for (i = -22; i <= 22; i++) { var half = Math.floor(Math.sqrt(22 * 22 - i * i)); R(422 - half, 52 + i, half * 2, 1, '#D8D0C0'); R(422 - half, 52 + i, Math.max(1, half >> 2), 1, '#F4EFE4'); }
      R(412, 42, 8, 6, '#B8AEB0'); R(428, 56, 10, 8, '#B8AEB0'); R(416, 66, 5, 4, '#B8AEB0');
    });
    function skyline(base, lo, hi, body, edge, density, seed, extra?) {
      return canvas(w * 2, h, function (R) {
        var x = 0, i = 0, a, b;
        while (x < w * 2) {
          var bw = 14 + ((hash(i, seed, 61) * 30) | 0), bh = lo + ((hash(i, seed, 62) * (hi - lo)) | 0), top = base - bh;
          R(x, top, bw, h - top, body); R(x, top, bw, 1, edge); R(x, top, 1, h - top, edge);
          var k = hash(i, seed, 63);
          if (k > 0.66) for (a = 0; a < bw / 2; a++) R(x + a, top - a, bw - a * 2, 1, body);
          else if (k > 0.46) { R(x + (bw >> 1) - 4, top - 9, 9, 9, body); R(x + (bw >> 1) - 4, top - 9, 9, 1, edge); R(x + (bw >> 1) - 1, top - 13, 2, 4, edge); }
          else if (k > 0.3) R(x + 4, top - 10, 1, 10, edge);
          for (a = 3; a < bw - 3; a += 5) for (b = top + 4; b < h - 4; b += 7) if (hash(x + a, b, seed) < density) R(x + a, b, 2, 3, hash(x + a, b, seed + 1) > 0.85 ? '#7C9CCC' : hash(x + a, b, seed + 2) > 0.5 ? WARM[3] : WARM[2]);
          x += bw + 1; i++;
        }
        if (extra) extra(R);
      });
    }
    var far = skyline(188, 8, 40, '#261D3C', '#37294E', 0.08, 71);
    var mida = skyline(215, 10, 52, '#1A152A', '#2E2544', 0.13, 81, function (R) {
      [150, 150 + w].forEach(function (x) {
        R(x, 128, 26, 120, '#1A152A'); R(x, 128, 1, 120, '#4A3C6A');
        for (var i = 0; i < 16; i++) R(x + 13 - i, 112 + i, i * 2, 1, '#1A152A');
        R(x + 12, 96, 2, 18, '#4A3C6A'); R(x + 8, 100, 10, 2, '#4A3C6A'); R(x + 7, 136, 12, 12, '#E8DCB0'); R(x + 12, 138, 2, 5, INK); R(x + 12, 142, 4, 2, INK);
      });
    });
    var near = skyline(262, 14, 58, '#0E0C18', '#221C34', 0.16, 91);
    var perch = canvas(w, h, function (R) {
      var i;
      for (i = 0; i < 46; i++) R(40 - i * 1.1, 214 + i, 150 + i * 2.2, 1, i < 3 ? '#44736A' : i % 6 === 5 ? '#0B171C' : '#15282C');
      R(0, 260, 230, 10, '#0A0A12');
      /* you, from behind, and the cat */
      R(92, 190, 16, 14, INK); R(94, 188, 12, 4, INK); R(96, 186, 8, 2, INK); R(90, 204, 20, 18, INK); R(88, 208, 4, 10, INK); R(108, 208, 4, 10, INK);
      R(93, 190, 1, 12, '#8A7AB8'); R(90, 205, 1, 16, '#8A7AB8'); R(96, 204, 9, 2, '#3A2E5A'); R(92, 222, 7, 8, INK); R(102, 222, 7, 8, INK);
      R(126, 204, 12, 12, INK); R(127, 196, 10, 9, INK); R(127, 193, 3, 4, INK); R(134, 193, 3, 4, INK); R(137, 212, 10, 3, INK); R(145, 205, 3, 8, INK);
      R(127, 197, 1, 18, '#8A7AB8'); R(129, 199, 2, 1, WARM[4]); R(133, 199, 2, 1, WARM[4]);
    });
    var t0 = performance.now(), still = !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced()), raf = 0;
    var words = ['the whole city, under you.', 'every window you looked into is one of these.'];
    function paint() {
      var t = (performance.now() - t0) / 1000, pan = still ? 0 : t;
      g.drawImage(sky, 0, 0);
      var rise = still ? 0 : Math.round(Math.max(0, 1 - t / 3) * Math.max(0, 1 - t / 3) * 60);
      g.drawImage(far, -((pan * 1.5) % w | 0), rise >> 1);
      g.drawImage(mida, -((pan * 3) % w | 0), rise);
      g.drawImage(near, -((pan * 6) % w | 0), rise + (rise >> 1));
      g.drawImage(perch, 0, 0);
      g.font = '16px "Pixelify Sans",monospace'; g.textAlign = 'center';
      if (t > 1.6) { g.fillStyle = BONE; g.fillText(words[0], 200, 32); }
      if (t > 4) { g.fillStyle = '#A49CB0'; g.fillText(words[1], 200, 54); }
      if (t > 2.5) { g.fillStyle = '#8A8598'; g.fillText(lab('z') + '  go on', 420, 262); }
      raf = requestAnimationFrame(paint);
    }
    paint();
    vista = { el: wrap, t0: t0, stop: function () { cancelAnimationFrame(raf); wrap.remove(); vista = null; } };
    api.busy(true);
    thud('large'); sfx('stinger'); sfx('rise');
  }
  function closeVista() { if (vista) { vista.stop(); if (api) api.busy(false); } }

  /* ── the cat sits where the next idea is ────────────────────────── */
  var CAT = [[15, 33], [21, 35], [28, 30], [34, 24], [35, 20], [41, 20], [47, 23], [43, 12], [32, 8], [24, 1], [24, 4], [17, 1], [13, 7]];

  /* ── moonlight on the way on ─────────────────────────────────────── */
  var BOX: any = {};
  for (var bi = 0; bi < W * H; bi++) if (stands(bi)) {
    var bx0 = bi % W, by0 = (bi / W) | 0, B = BOX[comp[bi]] || (BOX[comp[bi]] = { x0: bx0, x1: bx0, y0: by0, y1: by0 });
    B.x0 = Math.min(B.x0, bx0); B.x1 = Math.max(B.x1, bx0); B.y1 = Math.max(B.y1, by0);
  }
  /* roofs not yet stood on: those a bridge already reaches, else those one plank away, else the next group's first */
  function nextRoofs(p) {
    var t = taken(), R = reach(p, t), found: any = {}, out: number[] = [];
    function add(k) { var c = comp[k]; if (c >= 0 && !S.seenRoof[c] && !found[c]) { found[c] = 1; out.push(c); } }
    R.list.forEach(function (k) { if (stands(k)) add(k); });
    if (!out.length) R.list.forEach(function (k) {
      if (stands(k)) for (var d = 0; d < 4; d++) SECS[S.sec].planks.forEach(function (pl) { var b: any = span(k, d, pl[0], t); if (b && b.ok) add(b.b); });
    });
    var goal = SECS[S.sec].goal;
    if (!out.length && R.seen[id(goal[0], goal[1])] && SECS[S.sec + 1]) add(id(SECS[S.sec + 1].entry[0], SECS[S.sec + 1].entry[1]));
    return out.slice(0, 2);
  }

  /* ── once a frame (the floor is drawn first, so this runs before anything is sorted) ── */
  function tick(e, now) {
    var f = feet(), p = id(f.cx, f.cy), i;
    if (p >= 0 && stands(p) && SEC[p] >= 0 && SEC[p] !== S.sec) {
      S.sec = SEC[p]; S.hist = []; S.cat = Math.max(S.cat, [0, 3, 7, 9][S.sec]);
      setFlag('roofs_sec', Math.max(S.sec, (save() && save().flag('roofs_sec')) || 0));
      sfx('rise'); thud('small');
    }
    if (p >= 0 && stands(p)) S.seenRoof[comp[p]] = 1;
    if (p >= 0 && (stands(p) || taken()[p]) && !(S.lit++ % 12)) {
      var next = nextRoofs(p);
      api.ents().filter(function (q) { return q.t === 'roofmoon'; }).forEach(function (q, n) {
        var b = BOX[next[n]];
        q.r = 0;
        if (b) { q.x = (b.x0 + b.x1) / 2; q.y = (b.y0 + b.y1) / 2; q.r = Math.max(34, Math.max(b.x1 - b.x0 + 1, b.y1 - b.y0 + 1) * T * 0.75); }
      });
    }
    if (f.cx === HATCH[0] && f.cy === HATCH[1] && !S.leaving) { S.leaving = true; api.go('d_city', 'from_wex_city_01'); }
    /* both hands for the ladder */
    if (S.carry >= 0 && (now - (S.saidLadder || -1e9)) > 6000) {
      var v = DIRS[f.face], a = id(f.cx + v[0], f.cy + v[1]);
      if (a >= 0 && KIND[a] === LADDER) { S.saidLadder = now; sfx('locked'); api.say(['a ladder takes both hands. the plank stays.'], 'narr'); }
    }
    var cat = api.ents().filter(function (q) { return q.cat; })[0];
    if (cat) {
      var c = CAT[Math.min(S.cat, CAT.length - 1)];
      if (S.cat < CAT.length - 1 && Math.abs(f.cx - c[0]) + Math.abs(f.cy - c[1]) <= 2) { S.cat++; c = CAT[S.cat]; sfx('tick'); burstAt(cat.x * T + 8, cat.y * T + 8, 5, '#8A8598'); }
      cat.x = c[0]; cat.y = c[1];
    }
    if (S.drop) { S.drop.t++; if (S.drop.t > 10) S.drop = null; }
    for (i = 0; i < api.ents().length; i++) {
      var o = api.ents()[i];
      if (o.t === 'roofcarry') { o.x = f.x / T - 0.5; o.y = f.y / T - 1 + 0.03; }
    }
    S.ghost = (NEU.tboxOpen && NEU.tboxOpen()) ? null : action();
  }

  /* ── drawing: pooled sprites only ───────────────────────────────── */
  function spr(root, tex, x, y, s, alpha?) {
    var sp = NEU.engineLook.acquirePixi(root, 'Sprite');
    sp.texture = tex; sp.position.set(Math.round(x), Math.round(y)); sp.scale.set(s); sp.alpha = alpha == null ? 1 : alpha;
    return sp;
  }
  function still() { return !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced()); }

  KK.kind('roofsfloor', {
    interactive: function () { return false; }, floor: true, width: function () { return 0; },
    draw: function () {},
    drawPixi: function (root, e, d) {
      if (!api || !def) return;
      var s = d.S, ox = 8 * s - d.sx, oy = 16 * s - d.sy, i, k, q, m;
      frame.S = s; frame.ox = ox; frame.oy = oy;
      tick(e, d.now);
      function X(wx) { return wx * s - ox; }
      function Y(wy) { return wy * s - oy; }
      spr(root, art('street', W * T, H * T, function (_R, g) { g.drawImage(streetCv || (streetCv = streetLayer()), 0, 0); }), -ox * 0.72, -oy * 0.72, s);
      /* traffic and windows far below, so the drop breathes */
      var t = still() ? 0 : d.now / 1000;
      for (i = 0; i < 16; i++) {
        var lane = 50 + 116 * (i % 6), px = (hash(i, 1, 90) * W * T + t * (7 + (i % 4) * 3) * (i & 1 ? 1 : -1) + 100000) % (W * T);
        var car = art('car' + (i & 1), 4, 2, function (R) { R(0, 0, 2, 2, i & 1 ? '#FFE09A' : '#B01018'); R(2, 0, 2, 2, i & 1 ? '#8A6A38' : '#5A1018'); });
        spr(root, car, px * s - ox * 0.72, (lane + 8 + (i & 1) * 5) * s - oy * 0.72, s);
      }
      spr(root, art('roofs', W * T, H * T, function (_R, g) { g.drawImage(roofsCv || (roofsCv = roofLayer()), 0, 0); }), -ox, -oy, s);
      /* bridges */
      S.planks.forEach(function (set, si) {
        set.forEach(function (q, qi) {
          if (!q.br) return;
          var c0 = q.br.cells[0], c1 = q.br.cells[q.br.cells.length - 1], vert = !!(q.br.d & 1), lo = Math.min(c0, c1);
          var bx = lo % W * T, by = ((lo / W) | 0) * T, D = q.len === 3 ? 12 : 9;
          var fall = S.drop && si === S.sec && S.drop.i === qi && !still() ? Math.max(0, 6 - S.drop.t) : 0;
          spr(root, plankArt(q.len, vert), X(bx + (vert ? (16 - D) / 2 : -5)), Y(by + (vert ? -5 : (16 - D) / 2 + 1) - fall), s);
        });
      });
      /* planks lying about */
      planks().forEach(function (q) {
        if (q.br || q.at < 0) return;
        var cx = q.at % W * T + 8, cy = ((q.at / W) | 0) * T + 8;
        spr(root, plankArt(q.len, false), X(cx - (q.len * T + 10) / 2), Y(cy - 3), s);
      });
      var a = S.ghost;
      if (a && a.type === 'lay') {
        var pulse = still() ? 0.85 : 0.7 + 0.25 * Math.sin(d.now / 160);
        for (i = 0; i < a.span.cells.length; i++) { k = a.span.cells[i]; spr(root, ghostArt(a.span.ok), X(k % W * T), Y(((k / W) | 0) * T), s, pulse); }
        if (a.span.end >= 0) { k = a.span.end; spr(root, keyArt(a.span.ok ? BONE : '#E0505A'), X(k % W * T), Y(((k / W) | 0) * T), s, pulse); }
      } else if (a && a.type === 'lift') {
        for (i = 0; i < a.br.cells.length; i++) { k = a.br.cells[i]; spr(root, keyArt(VIOLET), X(k % W * T), Y(((k / W) | 0) * T), s); }
      }
      if (a && !a.quiet && NEU.engineLook.drawPromptPixi && !(a.type === 'lay' && !a.span.ok)) {
        var f = feet();
        q = NEU.engineLook.acquirePixi(root, 'Container');
        NEU.engineLook.drawPromptPixi(q, X(f.x + 13), Y(f.y - 14), s, d.now / 1000);
      }
    }
  });

  /* the plank on your shoulder, sorted just in front of you */
  KK.kind('roofcarry', {
    interactive: function () { return false; }, width: function () { return 0; },
    draw: function () {},
    drawPixi: function (root, e, d) {
      if (S.carry < 0) return;
      var q = planks()[S.carry], s = d.S, L = q.len * T + 10, f = feet();
      var bob = still() ? 0 : (Math.abs(Math.sin((f.x + f.y) / 7)) * 1.4) | 0;
      spr(root, plankArt(q.len, false), d.sx - L / 2 * s, d.sy - (28 + bob) * s, s);
    }
  });

  function shown(e) {
    if (e.v === 'pipe1') return flagged('roofs_ladder1');
    if (e.v === 'pipe2') return flagged('roofs_ladder2');
    return true;
  }
  var PROPS: any = {
    stack: function (root, e, d) {
      spr(root, stackArt(), d.sx - 9 * d.S, d.sy - 31 * d.S, d.S);
      if (!still() && e.x % 3 === 0) for (var i = 0; i < 3; i++) {
        var k = ((d.now / 2400 + i / 3 + e.x) % 1);
        spr(root, art('smoke', 5, 4, function (R) { R(1, 0, 3, 4, '#8A8598'); R(0, 1, 5, 2, '#8A8598'); }), d.sx + (-6 + k * 9) * d.S, d.sy - (31 + k * 22) * d.S, d.S, 0.4 * (1 - k));
      }
    },
    lamp: function (root, e, d) { spr(root, lampArt(), d.sx - 7 * d.S, d.sy - 39 * d.S, d.S); },
    fire: function (root, e, d) { spr(root, fireArt(e.flag && flagged(e.flag) ? 1 : 0), d.sx - 12 * d.S, d.sy - 32 * d.S, d.S); },
    pipe1: function (root, e, d) { spr(root, pipeArt(), d.sx - 7 * d.S, d.sy - 29 * d.S, d.S); },
    pipe2: function (root, e, d) { spr(root, pipeArt(), d.sx - 7 * d.S, d.sy - 29 * d.S, d.S); },
    shrine: function (root, e, d) { spr(root, shrineArt(still() || ((d.now / 420) | 0) % 5 ? 1 : 0), d.sx - 10 * d.S, d.sy - 27 * d.S, d.S); },
    tank: function (root, e, d) { spr(root, tankArt(), d.sx - 32 * d.S, d.sy - 116 * d.S, d.S); }
  };
  var ACT: any = {
    stairsdown: function () {},
    fire: function (e) {
      if (e.flag && !flagged(e.flag)) {
        setFlag(e.flag, 1); thud('medium', { dy: 1 }); sfx('snap'); sfx('hit', 0.6); burstAt(e.x * T + 8, e.y * T + 8, 14, '#8A8598');
        api.say(['you kick the ladder loose. it drops all the way to the street.', 'the drainpipe by the hatch comes back up here now.'], 'narr');
        return;
      }
      S.leaving = true; api.go('d_city', 'from_wex_city_01');
    },
    pipe1: function () { climb(29, 33, 'left'); },
    pipe2: function () { climb(30, 12, 'right'); },
    shrine: function () {
      if (!flagged('roofs_secret')) { setFlag('roofs_secret', 1); thud('medium'); sfx('stinger'); burstAt(SHRINE[0] * T + 8, SHRINE[1] * T + 4, 16, '#FFC46A'); }
      api.say(['a saucer, a candle and years of black hair.', 'somebody up here is very well looked after.'], 'narr');
    },
    tank: function () { setFlag('roofs_done', 1); openVista(); }
  };
  function climb(x, y, face) {
    if (S.carry >= 0) S.planks[S.sec] = freshPlanks(S.sec);
    S.carry = -1; S.hist = []; S.cat = Math.max(S.cat, x === 29 ? 2 : 8);
    applyGrid(); sfx('whoosh'); place(x, y, face);
  }

  KK.kind('roofprop', {
    width: function () { return 0; },
    interactive: function (e) { return !!e.act && shown(e); },
    fire: function (e) { if (NEU.tboxOpen && NEU.tboxOpen()) return; if (ACT[e.v]) ACT[e.v](e); },
    draw: function () {},
    drawPixi: function (root, e, d) { if (shown(e) && PROPS[e.v]) PROPS[e.v](root, e, d); },
    light: function (e) {
      if (e.v === 'lamp') return { r: 46, col: '#FFB45E', a: 0.9 };
      if (e.v === 'shrine') return { r: 30, col: '#FFC46A', a: 0.9 };
      if (e.v === 'fire' && e.flag && !flagged(e.flag)) return { r: 24, col: '#FFB45E', a: 0.7 };
      if (e.v === 'tank') return { r: 70, col: '#9AB0E8', a: 0.6 };
      return null;
    }
  });

  KK.kind('roofmoon', {
    interactive: function () { return false; }, width: function () { return 0; }, reach: function () { return 120; },
    draw: function () {}, drawPixi: function () {},
    light: function (e) { return e.r ? { r: e.r, col: '#BFD3FF', glow: 0.14, a: 0.8 } : null; }
  });

  /* a skylight: look in, get one line */
  KK.kind('roofsky', {
    width: function () { return 0; },
    interactive: function () { return true; },
    fire: function (e) {
      if (NEU.tboxOpen && NEU.tboxOpen()) return;
      setFlag('roofs_sky' + e.n, 1); sfx('tick'); burstAt(e.x * T + 16, e.y * T + 6, 6, '#FFC46A');
      api.say([LINES[e.n]], 'narr');
    },
    draw: function () {}, drawPixi: function () {},
    light: function () { return { r: 34, col: '#FFB45E', a: 0.8 }; }
  });

  /* ── the room ───────────────────────────────────────────────────── */
  function entities() {
    var out: any[] = [{ t: 'roofsfloor', x: 0, y: 0, roomSpan: true }];
    STACKS.forEach(function (s) { out.push({ t: 'roofprop', v: 'stack', x: s[0], y: s[1] }); });
    LAMPS.forEach(function (s) { out.push({ t: 'roofprop', v: 'lamp', x: s[0], y: s[1] }); });
    /* two entities per skylight so either pane can be looked into */
    SKY.forEach(function (s, i) { out.push({ t: 'roofsky', x: s[0], y: s[1], n: i, wide: 2 }, { t: 'roofsky', x: s[0] + 1, y: s[1], n: i }); });
    out.push({ t: 'roofprop', v: 'fire', x: FIRE1[0], y: FIRE1[1], act: 1, flag: 'roofs_ladder1' });
    out.push({ t: 'roofprop', v: 'fire', x: FIRE2[0], y: FIRE2[1], act: 1, flag: 'roofs_ladder2' });
    out.push({ t: 'roofprop', v: 'fire', x: FIREW[0], y: FIREW[1], act: 1 });
    out.push({ t: 'roofprop', v: 'pipe1', x: PIPE1[0], y: PIPE1[1], act: 1 });
    out.push({ t: 'roofprop', v: 'pipe2', x: PIPE2[0], y: PIPE2[1], act: 1 });
    out.push({ t: 'roofprop', v: 'shrine', x: SHRINE[0], y: SHRINE[1], act: 1 });
    /* the tank stands on its front row; z from below or either side of the ladder */
    out.push({ t: 'roofprop', v: 'tank', x: TANK.x + 1, y: TANK.y + TANK.h - 1 });
    for (var i = 0; i < TANK.w; i++) out.push({ t: 'roofprop', v: 'tanktouch', x: TANK.x + i, y: TANK.y + TANK.h - 1, act: 1 });
    out.push({ t: 'roofprop', v: 'tanktouch', x: TANK.x + TANK.w - 1, y: TANK.y + 1, act: 1 });
    out.push({ t: 'cityprop', v: 'cat', x: CAT[0][0], y: CAT[0][1], cat: 1, awake: true });
    out.push({ t: 'roofcarry', x: 4, y: 33, roomSpan: true });
    out.push({ t: 'roofmoon', x: 0, y: 0 }, { t: 'roofmoon', x: 0, y: 0 });
    return out;
  }
  ACT.tanktouch = ACT.tank;

  var rows: string[] = [], open: string[] = [];
  for (var yy = 0; yy < H; yy++) { rows.push(new Array(W + 1).join('#')); open.push(new Array(W + 1).join('.')); }
  def = { tileset: 'wex_city', tiles: rows.join('\n'), spawns: {}, entities: [] };
  E.register(ROOM, def);   /* wrappers need not return the def */
  def.grid = def.grid || rows.slice();
  /* other look files decorate every wex room as it registers: this one is ours from the ground up */
  def.entities = entities();
  def.spawns = {
    'default': { x: 3, y: 31, face: 'down' },
    from_city_street: { x: 4, y: 33, face: 'right' }
  };
  def.weather = 'drizzle';
  /* the lamplight reads walls from `wide`: a drop is not a wall, so nothing up here blocks a lamp */
  def.wide = { pad: 0, grid: open, w: W, h: H };
  /* two rows of sky above the map, or the camera clips the shrine and the top roofs' chimneys */
  def.camRect = { x: 0, y: -2, w: W, h: H + 2 };
  applyGrid();
  def.tiles = def.grid.join('\n');
  /* every retired side room wakes an old save at the foot of the stairs */
  ['02', '03', '04', '06', '07', '08', '09', '11', '12', '13', '14', '16', '17', '18', '19', '21', '22', '23', '24'].map(function (n) { return 'wex_city_' + n; })
    .concat('wex_flooded_clock_court', 'wex_lantern_arcade', 'wex_tiled_fountain', 'wex_covered_market', 'wex_high_bridge').forEach(function (old) { if (E.alias) E.alias(old, ROOM); });
  def.onEnter = function (a) {
    api = a; S.leaving = false;
    /* coming up the stairs again: every plank is back where it lives, so nobody lands on a cut-off roof */
    if (def.__spawn === 'from_city_street') { S.planks = fresh().planks; S.carry = -1; S.sec = 0; S.hist = []; S.drop = null; }
    applyGrid();
    hint(true);
  };

  /* ── keys: planks first, the engine gets whatever is left ───────── */
  function live() {
    return !!(api && E.running && E.room === ROOM && !NEU.activeMinigame && !(NEU.menu && NEU.menu.active) && !(NEU.settings && NEU.settings.open_) && !(NEU.inv && NEU.inv.isOpen && NEU.inv.isOpen()));
  }
  if (window.addEventListener) window.addEventListener('keydown', function (ev: any) {
    var r = NEU.keys && NEU.keys.route ? NEU.keys.route(ev.key, {}) : { to: ev.key, swallow: false };
    if (r.swallow) return;
    var k = String(r.to).toLowerCase(), ok = k === 'z' || k === 'e' || k === 'enter' || k === ' ';
    if (vista) {
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (!ev.repeat && (k === 'escape' || ok && performance.now() - vista.t0 > 2500)) closeVista();
      return;
    }
    if (!live()) return;
    if (k === 'r') { ev.preventDefault(); ev.stopImmediatePropagation(); if (!ev.repeat) { if (NEU.talk && NEU.talk.close) NEU.talk.close(); reset(); } return; }
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    if (k === 'u') { ev.preventDefault(); ev.stopImmediatePropagation(); if (!ev.repeat && !S.busy) undo(); return; }
    if (ok) {
      var a = action();
      if (!a) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (!ev.repeat) perform(a);
    }
  }, true);
  /* the hint belongs to this room only */
  if (window.addEventListener) setInterval(function () { if (hintEl && E.room !== ROOM) hint(false); if (hintEl) hintEl.hidden = !E.running; if (vista && !E.running) closeVista(); }, 500);

  NEU.roofs = {
    proof: proof,
    jump: function (x, y) { place(x, y, 'up'); },
    state: function () {
      if (!api) return null;
      var f = feet(), a = action();
      return { cell: [f.cx, f.cy], x: f.x, y: f.y, face: f.face, sec: S.sec, carry: S.carry < 0 ? 0 : planks()[S.carry].len,
        planks: planks().map(function (q) { return q.br ? { len: q.len, bridge: q.br.cells.map(function (c) { return [c % W, (c / W) | 0]; }) } : { len: q.len, at: q.at < 0 ? null : [q.at % W, (q.at / W) | 0] }; }),
        action: a ? a.type + (a.span ? (a.span.ok ? ' ok' : ' no') : '') : null, grid: def.grid, cat: S.cat, vista: !!vista, room: E.room,
        flags: ['roofs_ladder1', 'roofs_ladder2', 'roofs_secret', 'roofs_done'].filter(flagged) };
    }
  };
})();
