/* look-oldwing.ts — the art of the old wing (gen-wex-lab.ts). A dark machine cathedral: violet plates,
   steel ribs, bone edges, light only from machines. Everything is world pixels (1 art px = the engine's own),
   animation in held steps, no gradients. The floor and walls are baked once; the rest is small rects. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, L = NEU.engineLook;
  if (!KK || !KK.kind) return;
  var T = 16;
  /* a door may be turned down (entity.dim) */
  var DR = NEU.engineDoors;
  if (DR && DR.light) {
    var doorLight = DR.light;
    DR.light = function (e, d) { var r = doorLight(e, d); return r && e.dim ? Object.assign({}, r, { a: e.dim }) : r; };
  }

  var VOID = '#05060B', D1 = '#090A12', D2 = '#10111C', D3 = '#191A2A', D4 = '#26273C', D5 = '#3A3B55';
  var S0 = '#1B2028', S1 = '#2A323E', S2 = '#414D5E', S3 = '#5F7188', S4 = '#8C9FB4', S5 = '#C3D0DB', BONE = '#EDE7DE';
  var V0 = '#2C2358', V1 = '#5B46A8', V2 = '#9A7CFF', V3 = '#D9CCFF';
  var C0 = '#0D2E40', C1 = '#1C7A94', C2 = '#3BD0E2', C3 = '#D8FFFF';
  var O0 = '#42200F', O1 = '#A84E18', O2 = '#F28A2E', O3 = '#FFC27A';
  /* floor per part: base, seam, lit edge */
  var SKIN = {
    reactor: ['#2B2842', '#161427', '#423D63'], cryo: ['#22324A', '#101B2C', '#38506C'],
    line: ['#3A2D2B', '#1B1414', '#57443D'], arch: ['#2C2737', '#17141F', '#433B55']
  };

  if (L && L.LIT && L.litRow) {
    L.LIT.wex_lab = L.litRow({ amb: [0.62, 0.56, 0.86], key: [0.07, 0.07, 0.13], dir: [-0.5, -0.86], len: 18, gainL: 2.1, reach: 1.7, expo: 2.2,
      shade: [0.02, 0.01, 0.07], fog: [0.30, 0.25, 0.45], fogA: 0.07, wallH: 28, bloom: 0.8, haze: 0.006, sat: 1.1 });
  }

  function hash(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  var cache: any = {};
  function bake(key, w, h, fn) {
    if (cache[key]) return cache[key];
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext && cv.getContext('2d');
    cache[key] = cv;
    if (g) fn(function (x, y, ww, hh, c) { g.fillStyle = c; g.fillRect(x | 0, y | 0, ww | 0, hh | 0); });
    return cv;
  }
  /* filled ellipse from rows */
  function disc(R, cx, cy, rx, ry, c) {
    for (var y = -ry; y <= ry; y++) { var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - y * y / ((ry + 0.5) * (ry + 0.5))))); R(cx - w, cy + y, w * 2 + 1, 1, c); }
  }
  function part(x, y) { return y < 22 ? (x < 28 ? 'reactor' : 'cryo') : (x < 20 ? 'arch' : 'line'); }
  function roomOf(d) { return d.api && d.api.room && d.api.room.ow ? d.api.room : d.room; }
  /* the room's own pixels on screen: R(x,y,w,h,colour) and img(canvas,x,y) in world px */
  function pen(g, e, d) {
    var S = d.S || 1, ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S);
    g.imageSmoothingEnabled = false;
    return {
      R: function (x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + Math.round(x) * S, oy + Math.round(y) * S, Math.round(w) * S, Math.round(h) * S); },
      img: function (cv, x, y) { g.drawImage(cv, ox + Math.round(x) * S, oy + Math.round(y) * S, cv.width * S, cv.height * S); }
    };
  }

  /* ── conduits: tile points; `live` says which of them carry power ──*/
  var RUNS = [
    { live: function () { return true; }, pts: [[17, 10.5], [20.5, 10.5], [20.5, 14]] },
    { live: function (p) { return p.k1 && p.masks[0] & 8; }, pts: [[20, 14.5], [14, 14.5]] },
    { live: function (p) { return p.k2 && p.masks[1] & 8; }, pts: [[13, 14.5], [7, 14.5]] },
    { live: function (p) { return p.k1 && p.masks[0] & 4; }, pts: [[20.5, 15], [20.5, 16.5], [22.5, 16.5]] },
    { live: function (p) { return p.k2 && p.masks[1] & 4; }, pts: [[13.5, 15], [13.5, 16.5], [20.5, 16.5]] },
    { live: function (p) { return p.line; }, pts: [[20.5, 16.5], [22.5, 16.5], [22.5, 24.5], [30.9, 24.5]] },
    { live: function (p) { return p.k1 && p.masks[0] & 2; }, pts: [[21, 14.5], [25.5, 14.5]] },
    { live: function (p) { return p.k3 && p.masks[2] & 8; }, pts: [[6, 14.5], [2.2, 14.5]] },
    { live: function (p) { return p.k3 && p.masks[2] & 1; }, pts: [[6.5, 14], [6.5, 11.5]] },
    { live: function (p) { return p.archive; }, pts: [[6.5, 15], [6.5, 19]] }
  ];
  function segments(run, fn) {
    var d = 0;
    for (var i = 0; i + 1 < run.pts.length; i++) {
      var ax = run.pts[i][0] * T, ay = run.pts[i][1] * T, bx = run.pts[i + 1][0] * T, by = run.pts[i + 1][1] * T;
      var len = Math.abs(bx - ax) + Math.abs(by - ay);
      fn(ax, ay, bx, by, len, d); d += len;
    }
  }

  /* ── the baked room ────────────────────────────────────────────────*/
  function plateFloor(R, x, y) {
    var p = part(x, y), K = SKIN[p], X = x * T, Y = y * T, i, j;
    var pw = p === 'arch' ? 16 : 32, ph = p === 'arch' ? 16 : 24;
    R(X, Y, T, T, K[0]);
    for (j = 0; j < T; j++) {
      var row = Math.floor((Y + j) / ph), off = p === 'arch' ? 0 : (row & 1) * 16;
      if ((Y + j) % ph === 0) R(X, Y + j, T, 1, K[1]);
      else if ((Y + j) % ph === 1) R(X, Y + j, T, 1, K[2]);
      for (i = 0; i < T; i++) if ((X + i + off) % pw === 0) { R(X + i, Y + j, 1, 1, K[1]); R(X + i + 1, Y + j, 1, 1, K[2]); }
    }
    var h = hash(x, y, 3);
    if (h < 0.07) for (i = 0; i < 4; i++) { R(X + 4, Y + 4 + i * 3, 8, 1, K[1]); R(X + 4, Y + 5 + i * 3, 8, 1, K[2]); }   /* vent slots */
    else if (h < 0.12) { for (i = 0; i < 9; i++) R(X + 3 + i, Y + 5 + ((hash(x, i, 7) * 3) | 0) + (i >> 1), 1, 1, K[1]); }   /* crack */
    else if (h < 0.2) { R(X + 3, Y + 3, 2, 2, K[1]); R(X + 3, Y + 3, 1, 1, S3); R(X + 11, Y + 11, 2, 2, K[1]); R(X + 11, Y + 11, 1, 1, S3); }
    else if (h < 0.26) { R(X + 2 + ((h * 97) % 8 | 0), Y + 9, 5, 1, K[2]); R(X + 6, Y + 12, 3, 1, K[2]); }
  }

  function wallFace(R, x, y, upper, p) {
    var X = x * T, Y = y * T, K = SKIN[p], m = ((x % 4) + 4) % 4, i, j, u;
    if (!upper) {
      R(X, Y, T, T, K[0]); R(X, Y, T, 2, K[1]); R(X, Y + 2, T, 1, K[2]);
      R(X, Y + 12, T, 4, D1); R(X, Y + 12, T, 1, S3);
      if (m === 3) { R(X + 4, Y + 4, 8, 6, D2); R(X + 5, Y + 5, 6, 1, S2); R(X + 5, Y + 7, 6, 1, S2); }
    } else {
      R(X, Y, T, T, D2);
      /* a pointed arch between ribs, three cells wide */
      for (i = 0; i < 16; i++) {
        u = (m * 16 + i - 22 + 48) % 64 - 26;   /* -26..37; the rib is the fourth cell */
        if (m === 1) continue;
        var from = Math.abs(((m + 2) % 4) * 16 + i - 23.5), top = 2 + Math.floor(from * from / 46);
        if (top < 16) { R(X + i, Y + top, 1, 16 - top, VOID); R(X + i, Y + top, 1, 1, S3); R(X + i, Y + top + 1, 1, 1, S1); }
      }
      if (p === 'reactor') { if (m === 3) { R(X + 7, Y + 7, 2, 8, V1); R(X + 7, Y + 9, 2, 3, V2); } }
      else if (p === 'cryo') { R(X, Y + 11, T, 3, S1); R(X, Y + 11, T, 1, S4); if (m !== 1) for (i = 2; i < 16; i += 5) R(X + i, Y + 14, 1, 1 + ((hash(x, i, 4) * 3) | 0), C3); }
      else if (p === 'line') { if (m === 3) { disc(R, X + 8, Y + 10, 5, 5, S1); disc(R, X + 8, Y + 10, 3, 3, D1); R(X + 7, Y + 4, 2, 2, S2); R(X + 7, Y + 14, 2, 2, S2); R(X + 2, Y + 9, 2, 2, S2); R(X + 13, Y + 9, 2, 2, S2); } else { R(X, Y + 6, T, 2, S0); R(X, Y + 6, T, 1, S2); } }
      else { for (j = 0; j < 2; j++) for (i = 1; i < 15; i += 3) { var hh = 3 + ((hash(x * 16 + i, j, 5) * 3) | 0); R(X + i, Y + 8 + j * 7 - hh, 2, hh, hash(i, x, j) < 0.2 ? V0 : S0); R(X + i, Y + 8 + j * 7 - hh, 2, 1, S2); } R(X, Y + 8, T, 1, S1); }
    }
    if (m === 1) {   /* the rib: bone-lit buttress through both rows */
      R(X + 4, Y, 8, T, S1); R(X + 4, Y, 1, T, S4); R(X + 5, Y, 1, T, S2); R(X + 11, Y, 1, T, VOID);
      if (upper) { R(X + 3, Y, 10, 3, S2); R(X + 3, Y, 10, 1, BONE); }
      else { R(X + 2, Y + 11, 12, 5, S1); R(X + 2, Y + 11, 12, 1, S4); R(X + 7, Y + 3, 2, 2, S4); }
    }
  }

  function bakeRoom(room) {
    var ow = room.ow, W = room.w, H = room.h, grid = room.grid;
    function c(x, y) { return (grid[y] || '')[x] || '#'; }
    return bake('floor' + grid.join(''), W * T, H * T, function (R) {
      var x, y, i, j, ch;
      R(0, 0, W * T, H * T, VOID);
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        ch = c(x, y);
        if (ch === '.' || ch === 'T' || ch === 'S') plateFloor(R, x, y);
        else if (ch === '>' || ch === 'B') {
          R(x * T, y * T, T, T, D1);
          if (c(x, y - 1) !== ch) { R(x * T, y * T, T, 3, S2); R(x * T, y * T, T, 1, S4); R(x * T + 6, y * T + 1, 4, 1, D1); }
          if (c(x, y + 1) !== ch) { R(x * T, y * T + 13, T, 3, S1); R(x * T, y * T + 13, T, 1, S3); }
          if (c(x - 1, y) !== ch) R(x * T, y * T, 4, T, S2);
          if (c(x + 1, y) !== ch) R(x * T + 12, y * T, 4, T, S2);
        } else if (ch === 'R') {   /* the low rail: floor, a bar, a post */
          plateFloor(R, x, y);
          R(x * T, y * T + 13, T, 3, VOID); R(x * T + 6, y * T + 3, 4, 12, S1); R(x * T + 6, y * T + 3, 1, 12, S3);
          R(x * T, y * T + 4, T, 4, S2); R(x * T, y * T + 4, T, 1, S5); R(x * T, y * T + 7, T, 1, S0);
          if (x % 2) for (i = 0; i < 3; i++) R(x * T + 2 + i * 5, y * T + 5, 2, 2, O1);
        }
      }
      /* rime: it grows out of the tanks in clumps of little crosses and thins away */
      ow.TANKS.forEach(function (k, n) {
        if (k.v === 'empty') return;
        for (i = 0; i < 110; i++) {
          var a = hash(i, n, 31) * 6.283, d = 14 + hash(i, n, 32) * hash(i, n, 33) * 46;
          var fx = (k.x + 1) * T + Math.cos(a) * d * 1.3, fy = k.y * T + 8 + Math.sin(a) * d * 0.7;
          if (c(fx / T | 0, fy / T | 0) !== '.') continue;
          var col = d < 26 ? '#8FB4C4' : d < 40 ? '#5C7E96' : '#3D5A75';
          R(fx, fy, 1, 1, col); if (d < 34) { R(fx - 1, fy, 3, 1, col); R(fx, fy - 1, 1, 3, col); }
          if (d < 24 && i % 3 === 0) R(fx, fy, 1, 1, C3);
        }
      });
      /* walls: two rows of face above every floor, dark tops elsewhere with a rim toward the room */
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        if (c(x, y) !== '#') continue;
        if (c(x, y + 1) !== '#') wallFace(R, x, y, false, part(x, y + 1));
        else if (c(x, y + 2) !== '#') wallFace(R, x, y, true, part(x, y + 2));
        else {
          var X = x * T, Y = y * T;
          if (hash(x, y, 21) < 0.5) { R(X + 1, Y + 1, 14, 14, D1); R(X + 1, Y + 1, 14, 1, D2); }
          if (c(x, y - 1) !== '#') { R(X, Y, T, 3, S1); R(X, Y, T, 1, S3); }
        }
        if (c(x - 1, y) !== '#') { R(x * T, y * T, 3, T, S1); R(x * T, y * T, 1, T, S3); }
        if (c(x + 1, y) !== '#') { R(x * T + 13, y * T, 3, T, S1); R(x * T + 15, y * T, 1, T, S3); }
      }
      /* conduit trenches */
      RUNS.forEach(function (run) {
        segments(run, function (ax, ay, bx, by) {
          var x0 = Math.min(ax, bx), y0 = Math.min(ay, by), w = Math.abs(bx - ax), h = Math.abs(by - ay);
          R(x0 - 4, y0 - 4, w + 8, h + 8, S1);
        });
      });
      RUNS.forEach(function (run) {
        segments(run, function (ax, ay, bx, by, len) {
          var x0 = Math.min(ax, bx), y0 = Math.min(ay, by), w = Math.abs(bx - ax), h = Math.abs(by - ay), k;
          R(x0 - 3, y0 - 3, w + 6, h + 6, VOID);
          for (k = 10; k < len; k += 24) if (w) R(x0 + k, y0 - 4, 3, 8, S2); else R(x0 - 4, y0 + k, 8, 3, S2);
        });
      });
      /* loose cables: sagging runs across the floor */
      [[[2, 5], [8, 6.4], [9, 8]], [[25, 5], [19, 5.6], [17, 8.6]], [[30, 16], [34, 14.5], [37, 14]], [[57, 6], [52, 8], [52, 10.5]],
        [[27, 22.5], [29, 27.5], [31, 27]], [[57, 23], [53, 26], [50, 26]], [[2, 22.5], [5, 27], [9, 28]]].forEach(function (pts, n) {
        for (i = 0; i <= 90; i++) {
          var k = i / 90, a = (1 - k) * (1 - k), b = 2 * k * (1 - k), d = k * k;
          var px = (a * pts[0][0] + b * pts[1][0] + d * pts[2][0]) * T, py = (a * pts[0][1] + b * pts[1][1] + d * pts[2][1]) * T;
          R(px, py + 2, 3, 3, VOID); R(px, py, 3, 3, n % 2 ? S0 : '#231B33'); R(px, py, 1, 1, S3);
        }
      });
      /* the heart's plinth ring and the grating's frame */
      R(9 * T - 3, 6 * T - 3, 10 * T + 6, 3, S3); R(9 * T - 3, 14 * T, 10 * T + 6, 3, S1); R(9 * T - 3, 6 * T - 3, 3, 8 * T + 6, S2); R(19 * T, 6 * T - 3, 3, 8 * T + 6, S2);
      for (i = 0; i < 6; i++) { R(9 * T - 2 + i * 31, 6 * T - 2, 2, 2, BONE); R(9 * T - 2 + i * 31, 14 * T + 1, 2, 2, S4); }
      /* press footprints and the way onto the belt */
      ow.PRESSES.forEach(function (p) {
        for (i = 0; i < 4; i++) for (j = 0; j < 2; j++) { R(p.x0 - 4, 33 * T + i * 8 + j * 4, 3, 4, j ? VOID : O1); R(p.x1 + 1, 33 * T + i * 8 + j * 4, 3, 4, j ? VOID : O1); }
        R(p.x0, 33 * T + 3, p.x1 - p.x0, 2, O0); R(p.x0, 35 * T - 5, p.x1 - p.x0, 2, O0);
      });
      for (i = 0; i < 3; i++) { R(28 * T + i * 7, 31 * T + 6, 2, 8, O1); R(28 * T + i * 7 + 2, 31 * T + 8, 2, 4, O1); }
      /* the puddle under the drained tank, and small wet prints walking off toward the belt */
      var W0 = '#2A5A78', W1 = '#57A0BC';
      [[52 * T + 2, 12 * T + 6, 25, 9], [53 * T + 8, 13 * T + 4, 15, 6], [52 * T - 16, 12 * T + 12, 9, 4]].forEach(function (q, n, all) { if (!n) all.forEach(function (o) { disc(R, o[0], o[1], o[2] + 1, o[3] + 1, '#0B1622'); }); disc(R, q[0], q[1], q[2], q[3], W0); });
      R(51 * T - 4, 12 * T + 3, 16, 1, C2); R(52 * T + 9, 13 * T + 2, 10, 1, C3); R(50 * T + 6, 12 * T + 11, 6, 1, W1); R(53 * T, 13 * T + 7, 5, 1, W1); R(52 * T - 6, 12 * T + 1, 2, 1, C3);
      var trail = [[52.6, 14], [53, 15], [53.6, 16], [53.2, 17.2], [53.7, 18.4], [53.3, 19.6], [53.8, 20.8], [53.4, 22], [52, 23], [50, 24], [50.3, 25.6], [50, 27], [50.4, 29], [48, 30.6], [45, 31.3], [42, 30.8], [39, 31.4], [36, 30.9], [33, 31.4], [30.5, 31], [29, 32.4], [29.4, 33.6]];
      trail.forEach(function (p, n) {
        var px = p[0] * T + (n % 2 ? 4 : -2), py = p[1] * T, col = n < 8 ? W1 : n < 15 ? '#5F7E98' : '#7A7890';
        /* a bare foot: heel, ball, three toes */
        R(px, py + 2, 3, 3, col); R(px, py + 6, 2, 2, col); R(px - 1, py, 1, 1, col); R(px + 1, py - 1, 1, 1, col); R(px + 3, py, 1, 1, col);
      });
      /* the motor the line's conduit feeds */
      R(30 * T - 2, 24 * T - 2, 18, 22, VOID); R(30 * T, 24 * T, 14, 18, S1); R(30 * T, 24 * T, 14, 2, S4); for (i = 0; i < 4; i++) R(30 * T + 2, 24 * T + 5 + i * 3, 10, 1, S0); R(30 * T + 5, 24 * T + 2, 4, 2, O2);
      /* the lamps behind the racks reach the floor in front only through the gaps */
      ow.SHELVES.forEach(function (q) {
        for (i = 5; i < q[2] * T - 6; i += 13) for (j = 1; j < 18; j++) if (j < 9 || j % 2) R(q[0] * T + i + (j >> 2), (q[1] + 1) * T + j, 3, 1, j < 9 ? '#453A6C' : '#3A315C');
      });
      /* small wall lamps, one housing each (their light is an entity) */
      ow.LAMPS.forEach(function (l) {
        var X = l[0] * T + 8, Y = l[1] * T + 6;
        R(X - 4, Y - 3, 8, 8, VOID); R(X - 3, Y - 3, 6, 6, S2); R(X - 3, Y - 3, 6, 1, S5); R(X - 2, Y - 1, 4, 3, l[3]); R(X - 1, Y - 1, 2, 1, BONE);
      });
    });
  }
  function grateBars() {
    return bake('grate', 10 * T, 8 * T, function (R) {
      var x, y;
      for (y = 0; y < 128; y += 5) { R(0, y, 160, 2, S1); R(0, y, 160, 1, S2); }
      for (x = 0; x < 160; x += 32) { R(x, 0, 4, 128, S0); R(x, 0, 1, 128, S3); for (y = 2; y < 128; y += 20) R(x + 1, y, 2, 2, S4); }
    });
  }

  /* lub, dub, rest: the frame the heart holds at time t */
  function beat(t) { var k = t % 1.6; return k < 0.12 ? 3 : k < 0.24 ? 1 : k < 0.36 ? 2 : k < 0.52 ? 1 : 0; }

  /* ── half-made things on the feed belts ────────────────────────────*/
  var PARTS = [
    function (R, x, y) { R(x, y + 8, 22, 9, S2); R(x, y + 8, 22, 2, S4); R(x + 6, y + 10, 2, 7, S0); R(x + 22, y + 10, 6, 5, S1); R(x + 27, y + 9, 3, 2, S5); R(x + 27, y + 14, 3, 2, S4); },                      /* a forearm and claw */
    function (R, x, y) { disc(R, x + 12, y + 14, 10, 8, S1); disc(R, x + 12, y + 12, 10, 8, S2); disc(R, x + 12, y + 12, 5, 4, D1); R(x + 4, y + 7, 9, 1, S5); R(x + 1, y + 11, 3, 3, S4); R(x + 21, y + 11, 3, 3, S4); }, /* a worm link */
    function (R, x, y) { disc(R, x + 10, y + 13, 9, 9, S4); disc(R, x + 10, y + 13, 6, 6, D1); disc(R, x + 10, y + 13, 3, 3, C1); R(x + 7, y + 9, 3, 2, BONE); },                                            /* a lens */
    function (R, x, y) { for (var i = 0; i < 4; i++) { R(x + i * 6, y + 7, 4, 13, '#6B3E38'); R(x + i * 6, y + 7, 4, 2, '#BC8460'); } R(x - 2, y + 12, 27, 3, S3); },                                     /* a coil */
    function (R, x, y) { R(x + 2, y + 6, 20, 16, S1); R(x + 2, y + 6, 20, 2, S3); R(x + 5, y + 10, 14, 3, VOID); R(x + 7, y + 11, 10, 1, V1); R(x, y + 8, 2, 12, S2); R(x + 22, y + 8, 2, 12, S2); R(x + 9, y + 16, 6, 3, S0); } /* a faceplate */
  ];
  function feedBelt(P, y, dir, t, first) {
    var x0 = 31 * T + 4, len = 19 * T - 8, step = Math.floor(t * 9), i, x;
    for (i = 0; i < len; i += 12) { x = x0 + ((i + dir * step * 3) % len + len) % len; P.R(x, y + 4, 2, 24, S0); P.R(x + 2, y + 4, 1, 24, D3); }
    for (i = 0; i < 4; i++) {
      x = ((i * 76 + dir * step * 3) % len + len) % len;
      if (x < len - 30) PARTS[(first + i) % 5](P.R, x0 + x, y + 2);
    }
  }

  /* ── floor layer ───────────────────────────────────────────────────*/
  KK.kind('owfloor', {
    interactive: function () { return false; }, floor: true, width: function () { return 0; },
    draw: function (g, e, d) {
      var room = roomOf(d); if (!room || !room.ow) return;
      var ow = room.ow, P = pen(g, e, d), R = P.R, t = ow.t, still = L && L.reduced, st = ow.power(), i, k, x, y;
      var f = still ? 0 : beat(t), flow = still ? 0 : Math.floor(t * 8);
      P.img(bakeRoom(room), 0, 0);
      /* under the grating: the heart's light on the pit floor, in three hard rings */
      var cx = 14 * T, cy = 10 * T + 2;
      disc(R, cx, cy, 70 + f * 3, 56 + f * 2, '#171334'); disc(R, cx, cy, 52 + f * 4, 42 + f * 3, V0); disc(R, cx, cy, 34 + f * 4, 28 + f * 3, f > 1 ? V1 : '#46368A');
      R(9 * T, 6 * T, 10 * T, 1, VOID);
      P.img(grateBars(), 9 * T, 6 * T);
      /* power in the conduits: a violet thread and pulses that walk away from the heart */
      RUNS.forEach(function (run) {
        if (!run.live(st)) return;
        segments(run, function (ax, ay, bx, by, len, at) {
          var x0 = Math.min(ax, bx), y0 = Math.min(ay, by), w = Math.abs(bx - ax), h = Math.abs(by - ay), dx = (bx - ax) / (len || 1), dy = (by - ay) / (len || 1), s;
          R(x0 - 1, y0 - 1, w + 2, h + 2, V1);
          for (s = (((flow * 4 - at) % 20) + 20) % 20; s < len - 4; s += 20) R(ax + dx * s - (dx < 0 ? 4 : 1), ay + dy * s - (dy < 0 ? 4 : 1), dx ? 5 : 2, dy ? 5 : 2, V3);
        });
      });
      /* the ride belt: slats and arrows that move only while the line has power */
      var bt = still ? 0 : Math.floor((ow.beltT || 0) * 11), lenB = 22 * T - 8;
      for (i = 0; i < lenB; i += 16) {
        x = 31 * T + 4 + (i + bt * 4) % lenB;
        R(x, 33 * T + 4, 2, 24, S1); R(x + 2, 33 * T + 4, 1, 24, VOID);
        if (i % 48 === 0 && x < 53 * T - 14) for (k = 0; k < 4; k++) { R(x + 6 + k, 33 * T + 12 + k, 2, 1, st.line ? O2 : S2); R(x + 6 + k, 33 * T + 19 - k, 2, 1, st.line ? O2 : S2); }
      }
      feedBelt(P, 24 * T, 1, still ? 0 : ow.beltT || 0, 0);
      feedBelt(P, 28 * T, -1, still ? 0 : ow.beltT || 0, 2);
      for (i = 0; i < 4; i++) { x = hangX(still ? 0 : ow.beltT || 0, i); if (x > 29 * T && x < 56 * T) P.img(shadowCv(), x - 24, 28 * T + 4); }
      if (still) return;
      /* a drop from the drained tank, and its ring */
      k = t % 2.2;
      if (k < 0.5) R(52 * T + 3, 11 * T + Math.floor(k * 8) * 6, 1, 3, C3);
      else if (k < 1.1) { var rr = 3 + Math.floor((k - 0.5) * 8) * 2; R(52 * T + 3 - rr, 12 * T + 6, 3, 1, C2); R(52 * T + 1 + rr, 12 * T + 6, 3, 1, C2); }
      /* cold breathing off the vault floor */
      for (i = 0; i < 14; i++) {
        k = (t * 0.22 + hash(i, 1, 2)) % 1;
        x = 31 * T + hash(i, 3, 4) * 25 * T + Math.floor(k * 6) * 3; y = 8 * T + hash(i, 5, 6) * 8 * T - Math.floor(k * 8) * 2;
        if (k < 0.75) { R(x, y, 6 - Math.floor(k * 5), 1, k < 0.3 ? '#6D93A6' : '#3E5C70'); R(x + 2, y - 2, 2, 1, '#3E5C70'); }
      }
      /* dust hanging in the archive */
      for (i = 0; i < 40; i++) {
        x = 2 * T + ((hash(i, 7, 1) * 18 * T + Math.floor(t * 4) * (i % 3 - 1)) % (18 * T) + 18 * T) % (18 * T);
        y = 22 * T + (hash(i, 8, 1) * 14 * T + Math.floor(t * 3 + i)) % (14 * T);
        R(x, y, 1, 1, i % 5 ? '#6B6390' : V3);
      }
      /* the welding arm over the first belt, sparking while the line runs */
      var work = st.line ? Math.floor((ow.beltT || 0) * 6) % 16 : 0, wx = 44 * T, wy = 24 * T - 6, dip = work < 6 ? 8 : 0;
      R(wx + 14, wy - 30, 8, 26, S1); R(wx + 14, wy - 30, 2, 26, S3); R(wx, wy - 30, 22, 6, S2); R(wx, wy - 30, 22, 1, S5);
      R(wx, wy - 24, 5, 14 + dip, S1); R(wx, wy - 24, 1, 14 + dip, S4); R(wx + 1, wy - 10 + dip, 3, 6, S4);
      if (st.line && work < 5) for (i = 0; i < 9; i++) R(wx + 2 + (hash(i, work, 3) - 0.5) * 22, wy - 2 + dip - hash(i, work, 4) * 10, 1, 1 + (i % 2), i % 3 ? O2 : O3);
      /* steam from the duct by the cryo stair */
      k = t % 3.1;
      if (k < 1) for (i = 0; i < 6; i++) R(56 * T - Math.floor(k * 9) * 3 - i * 3, 23 * T + (i % 3) * 3 - Math.floor(k * 6), 5 - (i >> 1), 3, k < 0.4 ? S4 : S2);
    }
  });

  /* ── standing things ───────────────────────────────────────────────*/
  function heartFrame(f) {
    return bake('heart' + f, 112, 112, function (R) {
      var cx = 56, cy = 48, r = 17 + f * 2, i, k, y;
      /* plinth */
      disc(R, cx, 92, 50, 17, VOID); disc(R, cx, 88, 48, 16, S1); disc(R, cx, 86, 46, 14, S2); disc(R, cx, 86, 38, 11, S0); disc(R, cx, 85, 30, 9, f > 1 ? V1 : V0);
      for (i = -40; i <= 40; i += 16) { R(cx + i, 92 + (Math.abs(i) > 30 ? -3 : 3), 6, 5, D1); R(cx + i + 1, 93 + (Math.abs(i) > 30 ? -3 : 3), 4, 1, f ? V2 : V1); }
      /* the neck it stands on */
      R(cx - 9, 66, 18, 20, S1); R(cx - 9, 66, 3, 20, S3); for (y = 69; y < 86; y += 5) R(cx - 11, y, 22, 2, S2);
      /* the heart: hard rings, brightest off-centre */
      disc(R, cx, cy, r + 4, r + 3, '#171334'); disc(R, cx, cy, r, r, V0); disc(R, cx - 1, cy - 1, r - 4, r - 4, V1); disc(R, cx - 2, cy - 2, r - 8, r - 8, V2); disc(R, cx - 3, cy - 3, r - 12, r - 12, V3); disc(R, cx - 4, cy - 4, Math.max(2, r - 16), Math.max(2, r - 16), BONE);
      /* a slow ring turning inside it, broken in three places */
      for (i = 0; i < 24; i++) if (i % 8 < 5) R(cx - 3 + Math.round(Math.cos((i + f) / 24 * 6.283) * (r - 5)), cy - 2 + Math.round(Math.sin((i + f) / 24 * 6.283) * (r - 11)), 2, 1, BONE);
      /* four claws of the cage, bone on the lit edge */
      [-34, -13, 13, 34].forEach(function (o, n) {
        var inner = Math.abs(o) < 20;
        for (k = 0; k <= 40; k++) {
          var u = k / 40, x = cx + o * (1 - u * u * 0.85) + (o < 0 ? -1 : 1) * Math.sin(u * Math.PI) * (inner ? 14 : 9), yy = 84 - u * 72 - (inner ? 0 : 0);
          var w = Math.max(2, Math.round((1 - u) * 6) + 1);
          R(x - (w >> 1) - 1, yy - 1, w + 2, 3, VOID); R(x - (w >> 1), yy, w, 2, S2); R(x - (w >> 1), yy, 1, 2, o < 0 ? BONE : S4);
        }
      });
      /* hoops and crown */
      for (i = -30; i <= 30; i++) { y = 55 + Math.round(Math.sqrt(Math.max(0, 1 - i * i / 961)) * 7); R(cx + i, y, 1, 3, S1); R(cx + i, y, 1, 1, Math.abs(i) < 14 ? S5 : S3); }
      R(cx - 12, 8, 24, 7, VOID); R(cx - 10, 9, 20, 5, S2); R(cx - 10, 9, 20, 1, BONE); R(cx - 3, 1, 6, 8, S1); R(cx - 3, 1, 1, 8, S4);
    });
  }
  KK.kind('owheart', {
    interactive: function () { return false; }, width: function () { return 0; },
    draw: function (g, e, d) {
      var room = roomOf(d); if (!room || !room.ow) return;
      pen(g, e, d).img(heartFrame(L && L.reduced ? 0 : beat(room.ow.t)), 14 * T - 56, 12 * T - 108);
    },
    light: function (e, d) {
      var room = roomOf(d), f = room && room.ow && !(L && L.reduced) ? beat(room.ow.t) : 1;
      return { r: 84 + f * 14, col: f > 1 ? '#C8B4FF' : '#9A7CFF', glow: 0.14 + f * 0.04, a: 0.62 + f * 0.16 };
    }
  });

  function tankFrame(v, f) {
    return bake('tank' + v + f, 40, 68, function (R) {
      var cx = 20, i, x, y, empty = v === 'empty';
      /* plinth and the cap with its pipes */
      disc(R, cx, 60, 19, 7, VOID); R(2, 52, 36, 9, S1); R(2, 52, 36, 2, S3); R(4, 61, 32, 4, D2); for (i = 6; i < 34; i += 7) R(i, 56, 4, 3, empty ? VOID : C1);
      R(5, 4, 30, 8, S1); R(5, 4, 30, 2, S4); R(9, 0, 4, 4, S2); R(27, 0, 4, 4, S2); R(9, 0, 1, 4, S4);
      /* the glass */
      R(6, 12, 28, 40, empty ? D1 : C0);
      if (!empty) { R(8, 14, 24, 36, '#123A50'); R(10, 46, 20, 4, '#17475E'); }
      var K = '#05131C', H = C1;
      if (v === 'worm') { disc(R, 20, 36, 9, 8, K); disc(R, 20, 36, 4, 3, '#123A50'); R(14, 22, 12, 10, K); R(12, 20, 4, 6, K); R(24, 20, 4, 6, K); R(16, 24, 2, 2, H); R(22, 24, 2, 2, H); R(12, 34, 4, 1, H); R(15, 29, 10, 2, S3); }
      else if (v === 'arm') { R(16, 16, 9, 12, K); R(14, 27, 6, 14, K); R(18, 38, 12, 9, K); R(27, 40, 4, 5, K); R(17, 17, 2, 10, H); R(20, 41, 8, 1, H); disc(R, 17, 27, 3, 3, K); R(16, 26, 2, 2, H); }
      else if (v === 'lens') { disc(R, 20, 31, 11, 12, K); disc(R, 20, 31, 7, 8, '#0E3244'); disc(R, 20, 31, 3, 4, H); R(17, 26, 3, 2, C3); R(18, 43, 4, 7, K); R(10, 30, 3, 2, H); }
      else if (v === 'frame') { disc(R, 20, 23, 5, 5, K); R(17, 28, 7, 11, K); R(13, 31, 6, 4, K); R(12, 35, 4, 7, K); R(23, 37, 8, 5, K); R(27, 40, 4, 8, K); R(17, 39, 5, 9, K); R(18, 21, 2, 1, C3); R(22, 29, 1, 8, H); }
      else { R(19, 14, 2, 14, S0); R(17, 27, 6, 2, S2); R(20, 29, 1, 4, S1); R(8, 48, 24, 4, '#16324A'); R(11, 48, 7, 1, C2); for (i = 0; i < 9; i++) R(9 + (hash(i, 2, 9) * 22 | 0), 16 + (hash(i, 4, 9) * 28 | 0), 1, 2 + (i % 3), '#2D5B73'); }
      /* frost creeping in from top and bottom, dithered */
      for (y = 12; y < 52; y++) for (x = 6; x < 34; x++) {
        var edge = Math.min(y - 12, (51 - y) * 1.4, (x - 6) * 2, (33 - x) * 2);
        if (edge < 8 && (x + y) % 2 === 0 && hash(x, y, v.length) > edge / 8) R(x, y, 1, 1, edge < 3 ? '#BFDDE3' : '#5E8CA0');
      }
      /* glass edges and one hard highlight */
      R(6, 12, 1, 40, C2); R(33, 12, 1, 40, C1); R(9, 15, 2, 22, empty ? S2 : C2); R(9, 40, 2, 5, empty ? S2 : C2); R(6, 12, 28, 1, C3);
      if (empty) {   /* the door stands open beside it */
        for (i = 0; i < 40; i++) R(30 + (i >> 3), 12 + i, 3, 1, i % 9 < 1 ? S4 : C0); R(30, 12, 1, 40, C2); for (i = 0; i < 40; i++) R(32 + (i >> 3), 12 + i, 1, 1, C1);
      } else {
        for (i = 0; i < 5; i++) { y = 46 - ((f * 9 + i * 8) % 32); R(11 + (i * 9) % 19, y, i % 2 ? 1 : 2, i % 2 ? 1 : 2, i % 2 ? C2 : C3); }
      }
    });
  }
  KK.kind('owtank', {
    interactive: function () { return false; }, width: function () { return 28; },
    draw: function (g, e, d) {
      var room = roomOf(d), t = room && room.ow && !(L && L.reduced) ? room.ow.t : 0;
      pen(g, e, d).img(tankFrame(e.v, e.v === 'empty' ? 0 : Math.floor(t * 3 + e.x) % 4), e.x * T - 4, (e.y + 1) * T - 64);
    },
    light: function (e) { return e.v === 'empty' ? { r: 24, col: '#3BD0E2', glow: 0.05, a: 0.22 } : { r: 46, col: '#3BD0E2', glow: 0.14, a: 0.62, dx: 8 }; }
  });

  /* one coupler: a knee-high drum; the pipes on its lid show which ways are open */
  function couplerFace(mask, live, f) {
    return bake('k' + mask + (live ? 'on' : 'off') + f, 26, 30, function (R) {
      var c = live ? (f ? V3 : V2) : S4, i;
      disc(R, 13, 23, 12, 6, VOID); R(2, 12, 22, 11, S1); disc(R, 13, 22, 11, 5, S1); R(3, 14, 2, 9, S3); R(8, 18, 3, 6, D1); R(15, 18, 3, 6, D1); R(9, 19, 1, 2, live ? V2 : S2); R(16, 19, 1, 2, live ? V2 : S2);
      disc(R, 13, 12, 12, 9, S3); disc(R, 13, 11, 11, 8, S2); disc(R, 13, 11, 9, 7, D1);
      if (mask & 1) { R(10, 1, 6, 11, S5); R(11, 1, 4, 11, c); R(10, 1, 6, 2, c); }
      if (mask & 4) { R(10, 11, 6, 11, S5); R(11, 11, 4, 10, c); R(10, 20, 6, 2, c); }
      if (mask & 2) { R(13, 8, 13, 6, S5); R(13, 9, 13, 4, c); R(24, 8, 2, 6, c); }
      if (mask & 8) { R(0, 8, 13, 6, S5); R(0, 9, 13, 4, c); R(0, 8, 2, 6, c); }
      disc(R, 13, 11, 4, 3, S4); R(11, 9, 4, 1, BONE); for (i = 0; i < 2; i++) R(12 + i * 2, 11, 1, 2, D1);
    });
  }
  function couplerLive(room, n) { var s = room.ow.power(); return n === 0 ? s.k1 : n === 1 ? s.k2 : s.k3; }
  KK.kind('owcoupler', {
    interactive: function () { return true; },
    fire: function (e, sys) { if (!(NEU.tboxOpen && NEU.tboxOpen())) e.run(sys.api); },
    width: function () { return 18; },
    draw: function (g, e, d) {
      var room = roomOf(d); if (!room || !room.ow) return;
      var mask = room.ow.power().masks[e.n], live = couplerLive(room, e.n);
      pen(g, e, d).img(couplerFace(mask, live, live && !(L && L.reduced) ? Math.floor(room.ow.t * 3) % 2 : 0), e.x * T - 5, (e.y + 1) * T - 27);
    },
    light: function (e, d) { var room = roomOf(d), live = room && room.ow && couplerLive(room, e.n); return live ? { r: 30, col: '#9A7CFF', glow: 0.12, a: 0.6 } : { r: 18, col: '#8C9FB4', glow: 0.04, a: 0.3 }; }
  });

  function slateFace(n, state) {
    return bake('slate' + n + state, 22, 30, function (R) {
      var face = state === 0 ? V1 : state === 1 ? S2 : D2, ink = state === 0 ? BONE : state === 1 ? S4 : S1, i;
      disc(R, 11, 27, 9, 2, VOID);
      if (n % 3 === 0) { R(6, 19, 10, 9, S1); R(6, 19, 2, 9, S3); R(4, 17, 14, 3, S2); R(4, 17, 14, 1, S5); }
      else if (n % 3 === 1) { R(9, 17, 4, 11, S2); R(9, 17, 1, 11, S5); R(5, 26, 12, 2, S1); }
      else { R(4, 18, 3, 10, S1); R(15, 18, 3, 10, S1); R(4, 18, 1, 10, S4); R(3, 16, 16, 3, S2); R(3, 16, 16, 1, S4); }
      /* each slate its own cut: upright, wide, squat, tall, notched, small */
      var sw = [12, 18, 16, 10, 16, 14][n], sh = [16, 11, 12, 17, 15, 13][n], sx = 11 - (sw >> 1), top = 18 - sh;
      R(sx - 1, top, sw + 2, sh, VOID); R(sx, top + 1, sw, sh - 2, S3); R(sx + 1, top + 2, sw - 2, sh - 4, face); R(sx, top + 1, sw, 1, BONE);
      if (n === 4) { R(sx + sw - 4, top, 4, 4, VOID); R(sx + sw - 4, top + 4, 4, 1, S4); }
      for (i = 0; i < Math.floor((sh - 6) / 2); i++) R(sx + 2, top + 4 + i * 2, 2 + ((hash(n, i, 6) * (sw - 6)) | 0), 1, ink);
      if (n === 5) { R(14, top + 9, 2, 2, state === 0 ? O3 : S1); R(18, top + 7, 3, 1, S2); }
    });
  }
  function slateState(e, room) {
    var s = NEU.save;
    if (e.n === 5 && !(room && room.ow && room.ow.opened())) return 2;
    return s && s.flagged('wex_log' + (e.n + 1)) ? 1 : 0;
  }
  KK.kind('owslate', {
    interactive: function () { return true; },
    fire: function (e, sys) { if (!(NEU.tboxOpen && NEU.tboxOpen())) e.run(sys.api); },
    width: function () { return 14; },
    draw: function (g, e, d) { var room = roomOf(d); pen(g, e, d).img(slateFace(e.n, slateState(e, room)), e.x * T - 3, (e.y + 1) * T - 29); },
    light: function (e, d) {
      var st = slateState(e, roomOf(d));
      return st === 2 ? null : st === 1 ? { r: 22, col: '#8C9FB4', glow: 0.05, a: 0.3 } : { r: 34, col: '#C9B8FF', glow: 0.12, a: 0.62 };
    }
  });

  /* six racks, no two alike: the archive is one man's filing, not a catalogue */
  function rack(n, len) {
    return bake('tall' + n + len, len * T + 2, 68, function (R0) {
      var w = len * T, i, j, x;
      /* two open tiers on top of the old case, then the case itself lower down */
      function R(x, y, ww, hh, c) { R0(x, y + 24, ww, hh, c); }
      [2, w - 3].forEach(function (u) { R0(u, 4, 3, 30, S1); R0(u, 4, 1, 30, S3); });
      for (j = 0; j < 2; j++) {
        var base = 17 + j * 12;
        for (x = 5; x < w - 6;) {
          var bw = 2 + ((hash(n + 7, x, j) * 4) | 0), bh = 6 + ((hash(x, n + 7, j) * 4) | 0);
          if (hash(x, j, n + 9) < 0.82) { R0(x, base - bh, bw, bh, hash(x, j, n) < 0.18 ? V0 : hash(x, j, n) > 0.8 ? '#3A3346' : D2); R0(x, base - bh, bw, 1, S3); R0(x, base - bh, 1, bh, S1); }
          x += bw + 1 + (hash(j, x, n) < 0.18 ? 5 : 0);
        }
        R0(2, base, w - 2, 2, S1); R0(2, base, w - 2, 1, S3);
      }
      R0(0, 1, w + 2, 4, S2); R0(0, 1, w + 2, 1, BONE);
      R(0, 40, w + 2, 4, VOID);
      function frame(top) { R(1, top, 3, 41 - top, S2); R(w - 2, top, 3, 41 - top, S1); R(1, top, 1, 41 - top, S4); }
      function cap(y) { R(0, y, w + 2, 4, S2); R(0, y, w + 2, 1, BONE); R(0, y + 4, w + 2, 1, S0); }
      function spines(base, h0) {
        for (x = 5; x < w - 4;) {
          var bw = 2 + ((hash(n, x, base) * 3) | 0), bh = h0 + ((hash(x, n, base) * 3) | 0), gap = hash(x, base, n) < 0.14 ? 4 : 1;
          R(x, base - bh, bw, bh, hash(x, base, n) < 0.16 ? V0 : hash(x, base, n) > 0.82 ? '#3A3346' : S1); R(x, base - bh, bw, 1, S3);
          x += bw + gap;
        }
        R(2, base, w - 2, 2, S2); R(2, base, w - 2, 1, S4);
      }
      if (n === 0) {          /* shelves of spines */
        frame(10); for (j = 0; j < 3; j++) spines(19 + j * 10, 5); cap(6);
      } else if (n === 1) {   /* pigeonholes, rolled drawings in some */
        frame(6); for (j = 0; j < 4; j++) for (i = 4; i + 7 < w; i += 9) { R(i, 9 + j * 8, 1, 7, S1); R(i, 15 + j * 8, 9, 1, S2); if (hash(i, j, 4) < 0.55) { disc(R, i + 4, 12 + j * 8, 2, 2, hash(i, j, 5) < 0.3 ? V1 : S3); R(i + 4, 12 + j * 8, 1, 1, VOID); } }
        cap(3);
      } else if (n === 2) {   /* a drum cabinet: wide drawers with brass pulls */
        frame(16); for (j = 0; j < 3; j++) for (i = 4; i + 16 < w; i += 19) { R(i, 20 + j * 7, 17, 6, S1); R(i, 20 + j * 7, 17, 1, S3); R(i + 6, 22 + j * 7, 5, 2, '#BC8460'); }
        cap(12); disc(R, 14, 8, 6, 4, S2); disc(R, 14, 7, 4, 3, D2); R(12, 6, 4, 1, V2); R(w - 24, 8, 16, 4, S1); R(w - 22, 5, 12, 3, S2); R(w - 22, 5, 12, 1, S4);
      } else if (n === 3) {   /* crates, stacked and labelled */
        [[1, 26, 17, 15], [w - 17, 24, 17, 17], [6, 12, 15, 13]].forEach(function (q) { R(q[0], q[1], q[2], q[3], S1); R(q[0], q[1], q[2], 2, S4); R(q[0] + 2, q[1] + 4, q[2] - 4, q[3] - 6, D2); R(q[0] + 4, q[1] + 6, q[2] - 8, 3, BONE); R(q[0] + 5, q[1] + 7, q[2] - 11, 1, S0); });
      } else if (n === 4) {   /* a ladder left against the spines */
        frame(14); for (j = 0; j < 2; j++) spines(28 + j * 11, 7); cap(10);
        for (i = 0; i < 34; i++) { R(7 + (i >> 2), 40 - i, 2, 1, S4); R(16 + (i >> 2), 40 - i, 2, 1, S3); if (i % 6 === 3) R(9 + (i >> 2), 40 - i, 7, 1, S3); }
      } else {                /* one shelf has given way */
        frame(10); spines(19, 5); spines(39, 6); cap(6);
        for (i = 4; i < w - 4; i++) R(i, 23 + (i * 9 / w | 0), 1, 2, S3);
        for (i = 6; i < w - 12; i += 9) { R(i, 27 + (i * 7 / w | 0), 7, 3, i % 2 ? V0 : S2); R(i, 27 + (i * 7 / w | 0), 7, 1, S4); }
      }
    });
  }
  KK.kind('owshelf', {
    interactive: function () { return false; }, width: function () { return 0; },
    draw: function (g, e, d) { pen(g, e, d).img(rack(e.n, e.len), e.x * T - 1, (e.y + 1) * T - 67); }
  });
  KK.kind('owchair', {
    interactive: function () { return false; }, width: function () { return 16; },
    draw: function (g, e, d) {
      pen(g, e, d).img(bake('chair', 24, 36, function (R) {
        disc(R, 12, 31, 11, 4, VOID); R(10, 24, 4, 8, S1); R(5, 30, 14, 2, S2);
        R(3, 20, 18, 6, S2); R(3, 20, 18, 1, S5); R(2, 14, 3, 10, S3); R(19, 14, 3, 10, S1); R(2, 14, 3, 1, BONE);
        R(6, 1, 12, 20, D2); R(6, 1, 2, 20, S3); R(16, 1, 2, 20, S1); R(8, 0, 8, 2, BONE); R(9, 5, 6, 1, V1); R(9, 9, 6, 1, S1); R(9, 13, 6, 1, S1);
      }), e.x * T - 4, (e.y + 1) * T - 34);
    }
  });
  KK.kind('owshutter', {
    interactive: function () { return false; }, width: function () { return 0; },
    draw: function (g, e, d) {
      var room = roomOf(d); if (!room || !room.ow) return;
      var R = pen(g, e, d).R, x = e.x * T, y = (e.y + 1) * T, i, open = room.ow.opened();
      /* jambs and the lamp that says which it is */
      R(x - 6, y - 36, 7, 36, S1); R(x - 6, y - 36, 1, 36, S4); R(x + 47, y - 36, 7, 36, S1); R(x + 47, y - 36, 1, 36, S3);
      R(x - 6, y - 41, 60, 7, S2); R(x - 6, y - 41, 60, 1, BONE); R(x + 21, y - 40, 6, 4, VOID); R(x + 22, y - 39, 4, 2, open ? '#5FD06A' : '#E0402E');
      if (open) { R(x + 1, y - 34, 46, 4, S0); R(x + 1, y - 31, 46, 1, S3); R(x + 1, y - 1, 46, 1, VOID); return; }
      R(x + 1, y - 34, 46, 34, D2);
      for (i = 0; i < 6; i++) { R(x + 1, y - 34 + i * 5, 46, 4, S1); R(x + 1, y - 34 + i * 5, 46, 1, S3); }
      for (i = 0; i < 8; i++) { R(x + 2 + i * 6, y - 5, 3, 4, O1); }
      R(x + 23, y - 34, 2, 34, VOID); R(x + 18, y - 20, 12, 8, S2); R(x + 18, y - 20, 12, 1, S5); R(x + 22, y - 18, 4, 4, '#8E1F22');
    },
    light: function (e, d) { var room = roomOf(d), open = room && room.ow && room.ow.opened(); return { r: 34, col: open ? '#5FD06A' : '#E0402E', glow: 0.08, a: 0.45, dx: 16, dy: -18 }; }
  });
  KK.kind('owbar', { interactive: function () { return false; }, hidden: true, draw: function () {} });

  /* how high the press head is held off the belt, in px */
  function headAt(room, n) {
    var ow = room.ow, run = ow.power().line, p = ow.PRESSES[n], s = ow.pressAt(p, ow.t, run);
    return { s: s, h: s === 'down' ? 0 : s === 'shake' ? 30 + (Math.floor(ow.t * 20) % 2 ? 2 : -1) : 30 };
  }
  KK.kind('owpress', {
    interactive: function () { return false; }, width: function () { return 0; },
    draw: function (g, e, d) {
      var room = roomOf(d); if (!room || !room.ow) return;
      var R = pen(g, e, d).R, p = room.ow.PRESSES[e.n], a = headAt(room, e.n), x = p.x0, y = 33 * T, w = p.x1 - p.x0, i;
      var lamp = a.s === 'down' ? '#E0402E' : a.s === 'shake' ? (Math.floor(room.ow.t * 10) % 2 ? O3 : O1) : '#2A7A44';
      var top = y - 52, pl = d.api && d.api.player, was = g.globalAlpha;
      if (pl && pl.y <= y && pl.y > y - 56 && pl.x > x - 16 && pl.x < x + w + 16) g.globalAlpha = 0.3;
      /* shadow of the head, wider as it drops */
      if (a.h) { var s = a.s === 'shake' ? 2 : 5; R(x + s, y + s + 2, w - s * 2, 26 - s * 2, VOID); }
      /* posts either side of the belt, the beam across */
      R(x - 9, top, 5, y + 4 - top, S1); R(x - 9, top, 1, y + 4 - top, S4); R(x + w + 4, top, 5, y + 4 - top, S1); R(x + w + 4, top, 1, y + 4 - top, S3);
      R(x - 11, top - 6, w + 22, 9, S2); R(x - 11, top - 6, w + 22, 1, S5); R(x - 11, top + 2, w + 22, 1, VOID);
      R(x + w / 2 - 4, top - 11, 8, 6, S1); R(x + w / 2 - 2, top - 9, 4, 3, lamp);
      var hy = y - a.h;
      if (e.n === 0) {   /* one thick ram */
        R(x + w / 2 - 5, top + 3, 10, Math.max(0, hy - top - 3), S3); R(x + w / 2 - 3, top + 3, 2, Math.max(0, hy - top - 3), S5);
      } else if (e.n === 1) {   /* a weight on a chain */
        for (i = top + 3; i < hy - 8; i += 5) { R(x + w / 2 - 2, i, 4, 4, S3); R(x + w / 2 - 1, i + 1, 2, 2, VOID); }
        R(x + w / 2 - 8, Math.max(top + 3, hy - 9), 16, 8, S1); R(x + w / 2 - 8, Math.max(top + 3, hy - 9), 16, 1, S5);
      } else {           /* two thin ones */
        for (i = 0; i < 2; i++) { R(x + 5 + i * 18, top + 3, 5, Math.max(0, hy - top - 3), S3); R(x + 6 + i * 18, top + 3, 1, Math.max(0, hy - top - 3), S5); }
      }
      /* the head: lit top face, dark front, a row of teeth or a slab edge */
      var hh = a.h ? 12 : 24;
      R(x - 2, hy - 1, w + 4, hh + 12, VOID); R(x - 1, hy, w + 2, hh, S2); R(x - 1, hy, w + 2, 2, S5); R(x + 2, hy + 4, w - 4, hh - 7, S1);
      R(x - 1, hy + hh, w + 2, 9, S0); R(x - 1, hy + hh, w + 2, 1, S3);
      for (i = 0; i < 4; i++) { R(x + 2 + i * 8, hy + hh + 3, 4, 3, e.n === 2 ? S2 : O1); }
      for (i = 0; i < 4; i++) { R(x + 1 + (i & 1) * (w - 4), hy + 2 + (i >> 1) * (hh - 5), 2, 2, BONE); }
      g.globalAlpha = was;
    },
    light: function (e, d) {
      var room = roomOf(d); if (!room || !room.ow) return null;
      var s = headAt(room, e.n).s;
      return { r: 44, col: s === 'down' ? '#E0402E' : '#FF5A1E', glow: 0.12, a: s === 'shake' && Math.floor(room.ow.t * 10) % 2 ? 0.95 : 0.55, dx: 8, dy: -40 };
    }
  });

  KK.kind('owstop', { interactive: function () { return false; }, hidden: true, draw: function () {} });
  KK.kind('owguard', {
    interactive: function () { return false; }, width: function () { return 0; },
    draw: function (g, e, d) {
      var room = roomOf(d); if (!room || !room.ow) return;
      var R = pen(g, e, d).R, up = room.ow.power().line, x0 = e.x * T, w = e.len * T, y = e.y * T + 6, i;
      if (!up) { for (i = 0; i <= w; i += 32) { R(x0 + i - 3, y - 1, 6, 3, VOID); R(x0 + i - 2, y - 1, 4, 1, S2); } return; }
      for (i = 0; i <= w; i += 32) { R(x0 + i - 3, y - 11, 6, 13, VOID); R(x0 + i - 2, y - 10, 4, 11, S2); R(x0 + i - 2, y - 10, 1, 11, S4); R(x0 + i - 1, y - 8, 2, 2, O2); }
      R(x0, y - 9, w, 4, VOID); R(x0, y - 8, w, 2, S3); R(x0, y - 8, w, 1, S5);
      for (i = 4; i < w; i += 10) R(x0 + i, y - 8, 4, 2, O1);
      R(x0, y - 3, w, 1, S1);
    }
  });

  /* half-built machines riding an overhead line: nearer the eye than the floor, so they slide against it */
  var HANG = { x0: 27 * T, x1: 58 * T, y: 24 * T + 8 };
  function hangX(t, i) { var len = HANG.x1 - HANG.x0; return HANG.x0 + (i * len / 4 + Math.floor(t * 6) * 2) % len; }
  function chains(R, a, b, to) { [a, b].forEach(function (x) { for (var y = 0; y < to; y += 4) { R(x, y, 2, 3, S2); R(x, y, 1, 1, S4); } }); }
  var SHELL = [
    function (R) {   /* a worm's head, one eye in, jaws not yet fitted */
      chains(R, 18, 37, 16); disc(R, 28, 34, 24, 19, VOID); disc(R, 28, 33, 22, 17, S1); disc(R, 27, 30, 19, 13, S2); R(14, 19, 24, 2, S4); R(27, 18, 2, 30, S0);
      disc(R, 19, 32, 5, 4, VOID); R(17, 31, 4, 2, '#FF5A1E'); disc(R, 38, 32, 5, 4, VOID); R(36, 34, 5, 1, S3);
      R(12, 46, 6, 12, S1); R(12, 46, 1, 12, S4); R(14, 58, 4, 3, S3); R(38, 46, 4, 5, VOID); R(10, 49, 36, 1, O1);
    },
    function (R) {   /* a torso, ribs half plated */
      chains(R, 14, 42, 12); R(6, 12, 46, 6, S2); R(6, 12, 46, 1, S5); R(25, 18, 8, 40, S1); R(25, 18, 1, 40, S3);
      for (var i = 0; i < 4; i++) { R(9 + i, 22 + i * 9, 16 - i, 4, S2); R(9 + i, 22 + i * 9, 16 - i, 1, S4); R(33, 22 + i * 9, 16 - i, 4, i < 2 ? S2 : S0); }
      R(33, 20, 18, 18, VOID); R(34, 21, 16, 16, S1); R(34, 21, 16, 1, S5); R(37, 25, 10, 6, S0); disc(R, 29, 34, 4, 4, VOID); disc(R, 29, 34, 2, 2, '#FF5A1E'); R(11, 58, 36, 1, O1);
    },
    function (R) {   /* a cannon arm slung flat */
      chains(R, 8, 46, 24); R(2, 24, 30, 16, VOID); R(3, 25, 28, 14, S2); R(3, 25, 28, 2, S4); R(8, 29, 16, 6, S0);
      disc(R, 33, 32, 7, 7, S1); disc(R, 33, 32, 3, 3, VOID); R(36, 26, 19, 13, VOID); R(37, 27, 17, 11, S1); R(37, 27, 17, 1, S4); R(52, 29, 5, 7, S3); R(54, 31, 3, 3, VOID);
      R(12, 40, 3, 14, '#6B3E38'); R(17, 40, 3, 9, '#6B3E38'); R(22, 40, 3, 17, S1); R(3, 40, 28, 1, O1);
    },
    function (R) {   /* an eye's housing, open at the back */
      chains(R, 27, 29, 10); R(20, 10, 16, 6, S2); R(20, 10, 16, 1, S5); disc(R, 28, 36, 22, 22, VOID); disc(R, 28, 36, 21, 21, S2); disc(R, 28, 36, 16, 16, S0); disc(R, 28, 36, 11, 11, VOID);
      disc(R, 28, 36, 5, 5, C1); R(25, 33, 3, 2, C3); R(10, 24, 10, 2, S4); R(36, 24, 12, 26, VOID); for (var i = 0; i < 4; i++) { R(36, 27 + i * 6, 8 - i, 2, '#6B3E38'); R(44 - i, 27 + i * 6, 2, 2, '#BC8460'); }
      R(16, 56, 20, 1, O1);
    }
  ];
  function shadowCv() {
    return bake('hangshadow', 48, 20, function (R) {
      for (var y = 0; y < 20; y++) for (var x = 0; x < 48; x++) if ((x + 2 * y) % 4 === 0 && Math.pow((x - 23.5) / 24, 2) + Math.pow((y - 9.5) / 10, 2) < 1) R(x, y, 1, 1, VOID);
    });
  }
  KK.kind('owhang', {
    interactive: function () { return false; }, width: function () { return 0; },
    draw: function (g, e, d) {
      var room = roomOf(d); if (!room || !room.ow) return;
      var pn = pen(g, e, d), R = pn.R, S = d.S || 1, t = L && L.reduced ? 0 : room.ow.beltT || 0, i, x, y, over;
      var vw = (g.canvas && g.canvas.width) || 1280, vh = (g.canvas && g.canvas.height) || 720;
      var cx = (vw / 2 - (d.sx - (e.x + 0.5) * T * S)) / S, cy = (vh / 2 - (d.sy - (e.y + 1) * T * S)) / S;
      function px(wx) { return Math.round(wx + (wx - cx) * 0.18); }
      var py = Math.round(HANG.y + (HANG.y - cy) * 0.18), a = px(HANG.x0), b = px(HANG.x1), pl = d.api && d.api.player;
      /* the rail they ride */
      R(a, py - 5, b - a, 7, VOID); R(a, py - 4, b - a, 4, S2); R(a, py - 4, b - a, 1, S5);
      for (x = HANG.x0 + 20; x < HANG.x1; x += 40) { R(px(x), py - 4, 2, 4, S0); }
      for (i = 0; i < 4; i++) {
        var wx = hangX(t, i);
        x = px(wx) - 28; y = py + 2;
        /* he walks under them: the one above him goes thin */
        over = pl && Math.abs(pl.x - x - 28) < 32 && pl.y - 24 < y + 62 && pl.y > y;
        var was = g.globalAlpha;
        g.globalAlpha = over ? 0.3 : 1;
        pn.img(bake('shell' + i, 58, 62, SHELL[i]), x, y);
        g.globalAlpha = was;
        R(x + 18, py - 8, 20, 6, VOID); R(x + 19, py - 7, 18, 4, S3); R(x + 19, py - 7, 18, 1, S5);
      }
      /* the two hatches they come out of and leave by */
      [a, b].forEach(function (hx) {
        R(hx - 32, py - 14, 64, 82, VOID); R(hx - 30, py - 12, 60, 78, S1); R(hx - 30, py - 12, 60, 2, S5); R(hx - 24, py - 2, 48, 62, D1);
        for (var k = 0; k < 7; k++) { R(hx - 24, py + 1 + k * 9, 48, 5, S0); R(hx - 24, py + 1 + k * 9, 48, 1, S3); }
        for (k = 0; k < 6; k++) R(hx - 28 + k * 10, py - 9, 5, 4, O1);
      });
    }
  });

  KK.kind('owlamp', {
    interactive: function () { return false; }, hidden: true, draw: function () {},
    light: function (e) { return { r: e.r, col: e.col, glow: 0.1, a: e.a }; }
  });
  /* something to look at: no picture of its own */
  KK.kind('owlook', {
    interactive: function () { return true; }, hidden: true, width: function () { return 0; }, draw: function () {},
    fire: function (e, sys) {
      if (NEU.tboxOpen && NEU.tboxOpen()) return;
      if (e.run) e.run(sys.api); else sys.say(e.lines, 'narr');
    }
  });
})();
