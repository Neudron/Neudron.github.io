/* rhythm-art.js — everything the merchant duel bakes once: the pen the figures and the stage are drawn
   with, the arrow sheet, the hazards and chart items, the night-market stage. rhythm.ts decides when to
   bake and blits the results; nothing here reads rhythm.ts closure state. */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};

  function mkc(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }

  /* ── the pen ── one art px per cell. A colour may be a function (x, y, old) so light can climb the
     material it lands on: up(n) moves a px n steps along the ramp its colour belongs to. */
  var RAMP: any = {};
  function ramp(list) { list.forEach(function (c, i) { RAMP[c] = [list, i]; }); return list; }
  function up(n) {
    return function (x, y, old) {
      var r = old && RAMP[old];
      return r ? r[0][Math.max(0, Math.min(r[0].length - 1, r[1] + n))] : null;
    };
  }
  /* on(c): paint c only where something is already drawn */
  function on(c) { return function (x, y, old) { return old ? (typeof c === 'function' ? c(x, y, old) : c) : null; }; }
  function pen(w, h) {
    var px = new Array(w * h).fill(null);
    var G: any = { w: w, h: h, px: px };
    G.at = function (x, y) { return x < 0 || y < 0 || x >= w || y >= h ? null : px[y * w + x]; };
    G.set = function (x, y, c) {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      if (typeof c === 'function') c = c(x, y, px[y * w + x]);
      if (c) px[y * w + x] = c;
    };
    G.rect = function (x, y, rw, rh, c) { for (var j = 0; j < rh; j++) for (var i = 0; i < rw; i++) G.set(x + i, y + j, c); };
    G.cut = function (x, y, rw, rh) { for (var j = y; j < y + rh; j++) for (var i = x; i < x + rw; i++) if (i >= 0 && j >= 0 && i < w && j < h) px[j * w + i] = null; };
    G.poly = function (p, c) {
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i, j, k, x, y, hit;
      for (i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
      for (y = Math.max(0, Math.floor(y0)); y <= Math.min(h - 1, y1); y++) for (x = Math.max(0, Math.floor(x0)); x <= Math.min(w - 1, x1); x++) {
        hit = false;
        for (j = 0, k = p.length - 2; j < p.length; k = j, j += 2)
          if ((p[j + 1] > y + 0.5) !== (p[k + 1] > y + 0.5) && x + 0.5 < (p[k] - p[j]) * (y + 0.5 - p[j + 1]) / (p[k + 1] - p[j + 1]) + p[j]) hit = !hit;
        if (hit) G.set(x, y, c);
      }
    };
    /* c may read the unit offset from the centre: fn(x, y, old, u, v) */
    G.oval = function (cx, cy, rx, ry, c) {
      for (var y = Math.floor(cy - ry); y <= cy + ry; y++) for (var x = Math.floor(cx - rx); x <= cx + rx; x++) {
        var u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
        if (u * u + v * v <= 1) G.set(x, y, typeof c === 'function' ? c(x, y, G.at(x, y), u, v) : c);
      }
    };
    /* a round mass lit from the upper left in hard steps; lx, ly move the light */
    G.ball = function (cx, cy, rx, ry, r, bias?, lx?, ly?) {
      G.oval(cx, cy, rx, ry, function (x, y, old, u, v) {
        var z = Math.sqrt(Math.max(0, 1 - u * u - v * v)), d = u * (lx === undefined ? -0.5 : lx) + v * (ly === undefined ? -0.62 : ly) + z * 0.6;
        return r[Math.max(0, Math.min(r.length - 1, Math.round((d * 0.5 + 0.42) * (r.length - 1) + (bias || 0))))];
      });
    };
    G.line = function (p, c, t?) {
      for (var i = 0; i + 3 < p.length; i += 2) {
        var dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
        for (var k = 0; k <= n; k++) G.rect(Math.round(p[i] + dx * k / n), Math.round(p[i + 1] + dy * k / n), t || 1, t || 1, c);
      }
    };
    /* a sleeve or a leg: a bent tube from a to b, lit from the upper left */
    G.limb = function (x0, y0, x1, y1, bend, r0, r1, r, bias?) {
      var mx = (x0 + x1) / 2 - (y1 - y0) * bend, my = (y0 + y1) / 2 + (x1 - x0) * bend, S = [], k, u;
      for (k = 0; k <= 24; k++) { u = k / 24; S.push((1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * mx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * my + u * u * y1, r0 + (r1 - r0) * u); }
      var m = Math.max(r0, r1) + 1;
      for (var y = Math.floor(Math.min(y0, my, y1) - m); y <= Math.max(y0, my, y1) + m; y++) for (var x = Math.floor(Math.min(x0, mx, x1) - m); x <= Math.max(x0, mx, x1) + m; x++) {
        var best = 9, bx = 0, by = 0;
        for (k = 0; k < S.length; k += 3) {
          var ex = (x + 0.5 - S[k]) / S[k + 2], ey = (y + 0.5 - S[k + 1]) / S[k + 2], d = ex * ex + ey * ey;
          if (d < best) { best = d; bx = ex; by = ey; }
        }
        if (best <= 1) G.set(x, y, r[Math.max(0, Math.min(r.length - 1, Math.round((0.52 - bx * 0.32 - by * 0.4) * (r.length - 1) + (bias || 0))))]);
      }
    };
    G.rows = function (x, y, rows, pal, flip?) {
      for (var j = 0; j < rows.length; j++) for (var i = 0; i < rows[j].length; i++) {
        var c = pal[rows[j].charAt(flip ? rows[j].length - 1 - i : i)];
        if (c) G.set(x + i, y + j, c);
      }
    };
    G.stamp = function (B, x, y) { for (var j = 0; j < B.h; j++) for (var i = 0; i < B.w; i++) if (B.px[j * B.w + i]) G.set(x + i, y + j, B.px[j * B.w + i]); };
    /* a 1 px contour around everything drawn so far */
    G.ink = function (c) {
      var o = px.slice();
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (!o[y * w + x] &&
        ((x && o[y * w + x - 1]) || (x < w - 1 && o[y * w + x + 1]) || (y && o[(y - 1) * w + x]) || (y < h - 1 && o[(y + 1) * w + x]))) px[y * w + x] = c;
    };
    G.bake = function () {
      var c = mkc(w, h), g = c.getContext && c.getContext('2d'), x, y, n, col;
      if (!g) return c;
      for (y = 0; y < h; y++) for (x = 0; x < w; x += n) {
        col = px[y * w + x]; n = 1;
        while (x + n < w && px[y * w + x + n] === col) n++;
        if (col) { g.fillStyle = col; g.fillRect(x, y, n, 1); }
      }
      return c;
    };
    return G;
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

  /* ── the night market ── one stage in art px, painted around the two singers. o: W, H the canvas, mx the
     merchant, px the hero, base the line his boots stand on, hot = the third song and the encore.
     The two hanging lanterns are the key light, the moon (or the fire behind the town) is the rim. */
  var MOOD: any = null;
  function moods() {
    return MOOD || (MOOD = [
      { sky: ['#15163A', '#1D2150', '#2A2F68', '#3E4080', '#5F5590'], star: '#8E96D8', moon: ['#A9A2C4', '#DCD3D6', '#FFF4D8'], far: '#2C2C5E', farLit: '#3A3B74', near: '#1C1A40', nearLit: '#2F2B5C', win: ['#F2A94E', '#FFDC8A'],
        wall: ramp(['#1E1426', '#2C1B30', '#3D263A', '#553744', '#74504E', '#9A7058']), wood: ramp(['#26161F', '#3F2529', '#5F3A32', '#86563C', '#B27D4C', '#DDAE6A']),
        floor: ramp(['#22151F', '#35212A', '#4B3033', '#69463C', '#8E6446', '#B98A55']), drape: ramp(['#0D1C28', '#122A36', '#193B45', '#255356', '#3A7168']),
        red: ramp(['#4A1830', '#752540', '#A5394A', '#CF5A54', '#EC8A68']), cream: ramp(['#5C4658', '#8D7072', '#BFA084', '#E6CDA0', '#FFEFC6']),
        brass: ramp(['#4E2C1E', '#855420', '#C08A34', '#ECC65E', '#FFF0AE']), lamp: ['#A84E22', '#F0912E', '#FFC84E', '#FFF3B8'], shell: '#FFD27A', crowd: ['#2B2350', '#17112E'], rim: ['#6C5486', '#E09A56'], turn: ['#3A3064', '#4A2C46'] },
      { sky: ['#1E0A24', '#34102F', '#561739', '#8A2540', '#C44A3C'], star: '#7A3458', moon: ['#8E1F38', '#CF3F40', '#F2744E'], far: '#4A1534', farLit: '#7E2440', near: '#260A22', nearLit: '#5A1836', win: ['#FF7A30', '#FFC45A'],
        wall: ramp(['#1A0C20', '#28102C', '#3A1638', '#551F44', '#7A2E4E', '#A84452']), wood: ramp(['#200E1C', '#381828', '#562434', '#7C3640', '#A9504A', '#DB7C54']),
        floor: ramp(['#1C0C1E', '#2E122A', '#451A36', '#642640', '#8C3A48', '#BE5C4E']), drape: ramp(['#200820', '#340C2A', '#4F1234', '#701C40', '#9A3048']),
        red: ramp(['#320A28', '#541034', '#7E1A3C', '#A82C44', '#D24E4E']), cream: ramp(['#3E2240', '#644054', '#8E6266', '#B88878', '#E4B690']),
        brass: ramp(['#40182A', '#6E302C', '#A25A38', '#D08E4C', '#F8CC7C']), lamp: ['#7A0E3A', '#D02048', '#FF5A50', '#FFC0A0'], shell: '#FF6A50', crowd: ['#3A1238', '#1A0820'], rim: ['#86284C', '#F0603E'], turn: ['#541A44', '#5A1630'] }
    ]);
  }
  function rnd(n) { var s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

  function paintSky(G, m, o, cx) {
    var hz = [54, 68, 83, 101], i, x, k;
    G.rect(0, 0, G.w, G.h, m.sky[0]);
    for (i = 0; i < 26; i++) { x = cx - 62 + Math.round(rnd(i) * 124); k = 24 + Math.round(rnd(i + 40) * 42); G.rect(x, k, i % 5 ? 1 : 2, 1, m.star); if (i % 9 === 0) { G.rect(x - 1, k, 3, 1, m.star); G.rect(x, k - 1, 1, 3, m.star); } }
    /* cloud banks with a flat foot, each a step nearer the horizon's colour */
    var mx = cx + 13, my = 42;
    G.oval(mx, my, 15, 15, m.moon[1]); G.oval(mx - 1.5, my - 1.5, 13, 13, m.moon[2]);
    [[4, -5, 3, 3], [-5, 3, 4, 3], [5, 5, 2, 2], [-4, -7, 2, 1.5]].forEach(function (c) { G.oval(mx + c[0], my + c[1], c[2], c[3], m.moon[1]); G.oval(mx + c[0] + 0.6, my + c[1] + 0.8, c[2] - 1, c[3] - 1, m.moon[0]); });
    for (i = 0; i < 4; i++) {
      G.rect(0, hz[i] + 9, G.w, 80, m.sky[i + 1]);
      for (k = -7; k < 8; k++) {
        x = cx + k * 26 + (i * 11) % 23 - 8; var r = 7 + rnd(k * 7 + i * 31) * 9;
        G.oval(x, hz[i] + 10, r, r * 0.46, m.sky[i + 1]); G.oval(x + r * 0.8, hz[i] + 10, r * 0.9, r * 0.28, m.sky[i + 1]);
      }
    }
  }
  /* [x from the middle, width, height, roof]: g gable, s spire, d dome, f flat with chimneys, c clock tower */
  function paintTown(G, m, cx, foot) {
    function row(list, body, lit, dy, win) {
      list.forEach(function (b, n) {
        var x = cx + b[0], w = b[1], y = foot - b[2] + dy, r = b[3], i, j;
        G.rect(x, y, w, foot - y, body);
        if (r === 'g') { G.poly([x - 2, y, x + w / 2, y - w * 0.55, x + w + 2, y], body); G.line([x + w / 2, y - w * 0.55, x + w + 1, y - 1], lit); }
        else if (r === 's') { G.poly([x - 1, y, x + w / 2, y - w * 2, x + w + 1, y], body); G.line([x + w / 2, y - w * 2, x + w, y - 1], lit); G.rect(x + w / 2 - 0.5, y - w * 2 - 4, 1, 5, body); }
        else if (r === 'd') { G.oval(x + w / 2, y, w / 2 + 1, w * 0.6, body); G.rect(x + w / 2 - 0.5, y - w * 0.6 - 4, 1, 5, body); G.line([x + w * 0.7, y - w * 0.5, x + w, y - w * 0.2], lit); }
        else if (r === 'c') { G.poly([x - 2, y, x + w / 2, y - 10, x + w + 2, y], body); G.line([x + w / 2, y - 10, x + w + 1, y - 1], lit); G.oval(x + w / 2, y + 7, 4, 4, win ? win[1] : lit); G.line([x + w / 2 - 0.5, y + 7, x + w / 2 - 0.5, y + 4], body); G.line([x + w / 2, y + 7, x + w / 2 + 2, y + 7], body); }
        else { G.rect(x + 2, y - 5, 3, 5, body); G.rect(x + w - 5, y - 3, 3, 3, body); G.rect(x + w - 3, y, 3, 1, lit); }
        G.rect(x + w - 1, y, 1, foot - y, lit);
        if (win) for (j = y + (r === 'c' ? 15 : 4); j < foot - 8; j += 7) for (i = x + 3; i < x + w - 3; i += 5) if (rnd(i * 3 + j * 7 + n) > 0.45) { G.rect(i, j, 2, 3, win[0]); G.rect(i, j, 2, 1, win[1]); }
      });
    }
    row([[-60, 16, 34, 'g'], [-40, 9, 44, 's'], [-28, 18, 30, 'f'], [-6, 14, 36, 'd'], [12, 12, 28, 'g'], [30, 9, 42, 's'], [44, 20, 30, 'f']], m.far, m.farLit, 0, null);
    row([[-64, 20, 26, 'f'], [-44, 17, 17, 'g'], [-25, 13, 31, 'c'], [-10, 19, 16, 'g'], [11, 15, 22, 'f'], [27, 20, 15, 'g'], [48, 16, 24, 'g']], m.near, m.nearLit, 6, m.win);
  }
  function crate(G, r, x, y, w, h) {              /* x, y: the foot's left corner */
    G.rect(x, y - h, w, h, r[2]); G.rect(x, y - h, w, 1, r[4]); G.rect(x, y - h, 1, h, r[3]); G.rect(x + w - 1, y - h, 1, h, r[0]); G.rect(x, y - 1, w, 1, r[0]);
    G.rect(x + 3, y - h + 3, w - 6, h - 6, r[1]);
    for (var i = 1; i * 5 < h - 5; i++) G.rect(x + 3, y - h + 2 + i * 5, w - 6, 1, r[0]);
    G.line([x + 3, y - 4, x + w - 5, y - h + 3], r[3], 2); G.line([x + 4, y - 2, x + w - 3, y - h + 4], r[1]);
    [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]].forEach(function (n) { G.set(x + n[0], y - h + n[1], r[5]); });
  }
  function barrel(G, r, hoop, x, y, w, h) {       /* x: the middle, y: the foot */
    for (var j = 0; j < h; j++) {
      var v = (j + 0.5) / h * 2 - 1, half = Math.round(w / 2 * (1 - v * v * 0.16));
      for (var i = -half; i < half; i++) {
        var u = i / half, t = u < -0.75 ? 2 : u < -0.2 ? 4 : u < 0.25 ? 3 : u < 0.7 ? 2 : 1, band = j === 3 || j === 4 || j === h - 5 || j === h - 4;
        G.set(x + i, y - h + j, band ? hoop[Math.max(0, t - 1)] : (i + 40) % 5 === 0 ? r[Math.max(0, t - 1)] : r[t]);
      }
    }
    G.oval(x, y - h, w * 0.42, 2.4, r[1]); G.oval(x, y - h - 0.4, w * 0.42, 1.8, r[3]);
  }
  /* the horn, seen from the front and a little from the left: a petalled brass bell with a dark throat */
  function horn(G, b, x, y, rx, ry) {
    G.oval(x, y, rx + 1, ry + 1, '#2A1420');
    G.oval(x, y, rx, ry, function (px, py, old, u, v) {
      var d = Math.sqrt(u * u + v * v), a = Math.atan2(v, u), p = ((a / (Math.PI / 5)) % 1 + 1) % 1;
      if (d > 0.9) return b[v < 0.1 ? 4 : 3];
      if (d < 0.26) return '#24101C';
      var lit = -u * 0.5 - v * 0.75, t = d < 0.5 ? 1.2 - lit : 2 + lit * 1.4;
      return b[Math.max(0, Math.min(4, Math.round(t + (p < 0.14 ? -1 : p < 0.4 ? 0.5 : 0))))];
    });
  }
  function gramophone(G, m, x, y) {
    var w = m.wood, b = m.brass;
    crate(G, w, x - 17, y, 34, 19); y -= 19;
    G.line([x + 9, y - 10, x + 13, y - 17, x + 9, y - 25, x + 1, y - 27], b[1], 3); G.line([x + 9, y - 10, x + 13, y - 17, x + 9, y - 25], b[3]);
    G.rect(x - 14, y - 10, 28, 10, w[3]); G.rect(x - 14, y - 10, 28, 1, w[5]); G.rect(x - 14, y - 2, 28, 2, w[1]); G.rect(x + 12, y - 10, 2, 10, w[2]); G.rect(x - 10, y - 7, 20, 4, w[2]); G.rect(x - 2, y - 6, 4, 2, b[3]);
    G.oval(x - 1, y - 11, 12, 2.6, '#1A1220'); G.oval(x - 1, y - 11, 3, 1, m.red[3]);
    G.line([x + 14, y - 5, x + 18, y - 5, x + 18, y - 2], b[2]);
    horn(G, b, x - 3, y - 31, 17, 16);
  }
  function lampSprite(m, sway) {
    var G = pen(25, 40), L = m.lamp, b = m.brass, x = 12 + sway, y = 14;
    G.line([12, 0, 12 + sway * 0.4, 7, x, y - 3], b[1]);
    G.rect(x - 1, y - 4, 3, 2, b[3]); G.poly([x - 1, y - 2, x + 2, y - 2, x + 7, y + 2, x - 6, y + 2], b[2]); G.line([x - 1, y - 2, x - 5, y + 1], b[4]); G.rect(x - 6, y + 2, 13, 1, b[1]);
    G.rect(x - 5, y + 3, 11, 12, L[1]); G.rect(x - 4, y + 4, 9, 10, L[2]); G.oval(x + 0.5, y + 9.5, 2.5, 4, L[3]);
    G.rect(x - 5, y + 3, 1, 12, b[2]); G.rect(x + 5, y + 3, 1, 12, b[1]); G.rect(x - 2, y + 3, 1, 12, L[0]); G.rect(x + 3, y + 3, 1, 12, L[0]); G.rect(x - 4, y + 8, 9, 1, L[0]);
    G.rect(x - 6, y + 15, 13, 2, b[2]); G.rect(x - 6, y + 15, 13, 1, b[4]); G.rect(x - 1, y + 17, 3, 2, b[1]); G.rect(x, y + 19, 1, 4, m.red[3]);
    G.ink('#2A1420');
    return G.bake();
  }
  function pan(G, m, x, y, r) {
    G.rect(x, y - r - 9, 1, 3, m.brass[2]); G.rect(x - 1, y - r - 7, 3, 8, m.wood[1]); G.rect(x - 1, y - r - 7, 1, 8, m.wood[3]);
    G.oval(x + 0.5, y, r, r, m.brass[1]); G.oval(x + 0.2, y - 0.4, r - 1, r - 1, m.brass[2]); G.oval(x + 0.5, y + 0.4, r - 2, r - 2, m.brass[1]); G.line([x - r + 2, y - 2, x - 2, y - r + 2], m.brass[4]);
  }
  function paintBooth(G, m, o, hot) {
    var r = m.wall, x1 = o.mx + 53, foot = o.base - 3, x, y, i;
    G.rect(0, 10, x1, foot - 10, r[2]);
    for (x = x1 - 9; x > -9; x -= 9) { G.rect(x, 10, 1, foot - 10, r[0]); G.rect(x + 1, 10, 1, foot - 10, r[3]); if (rnd(x) > 0.4) G.rect(x + 4, 40 + Math.round(rnd(x + 3) * 50), 1, 6, r[1]); }
    /* the lantern outside lights the planks by the opening; the awning keeps the top and the far corner dark */
    G.poly([x1, 30, x1 - 14, 40, x1 - 24, 62, x1 - 20, 96, x1 - 8, foot, x1, foot], up(1)); G.poly([x1, 40, x1 - 9, 50, x1 - 11, 74, x1, 96], up(1));
    G.rect(0, 10, x1, 17, up(-1)); G.rect(0, 10, x1, 9, up(-1)); G.rect(0, 27, Math.max(0, o.mx - 36), 100, up(-1));
    /* a rail with pans, two shelves of stock */
    var a = o.mx + 29;
    G.rect(a - 6, 33, x1 - a + 6, 2, m.wood[3]); G.rect(a - 6, 35, x1 - a + 6, 1, m.wood[0]);
    if (!hot) { pan(G, m, a + 17, 53, 6); G.rect(a + 5, 36, 1, 2, m.brass[2]); }
    else { G.rect(a + 17, 36, 1, 3, m.brass[2]); G.line([a + 3, 36, a + 7, 44, a + 5, 49], m.cream[1]); }
    [70, 91].forEach(function (sy, n) {
      G.rect(a - 4, sy, x1 - a + 4, 2, m.wood[4]); G.rect(a - 4, sy + 2, x1 - a + 4, 1, m.wood[1]); G.rect(a - 4, sy + 3, x1 - a + 4, 2, up(-1));
      for (i = 0; i < 4; i++) {
        var bx = a - 2 + i * 6, h = 6 + Math.round(rnd(i + n * 9) * 4), c = [m.drape, m.red, m.cream, m.brass][(i + n) % 4];
        if (hot && (i + n) % 3 === 0) { G.rect(bx, sy - 2, 5, 2, c[2]); G.rect(bx + 1, sy - 3, 2, 1, c[3]); continue; }     /* smashed */
        G.rect(bx, sy - h, 4, h, c[2]); G.rect(bx + 3, sy - h, 1, h, c[3]); G.rect(bx, sy - h, 1, h, c[1]); G.rect(bx + 1, sy - h - 3, 2, 3, c[1]); G.rect(bx + 1, sy - h - 4, 2, 1, m.wood[4]); G.rect(bx + 1, sy - 4, 2, 2, m.cream[3]);
      }
    });
  }
  function post(G, r, x, y0, y1) {
    G.rect(x, y0, 6, y1 - y0, r[2]); G.rect(x, y0, 1, y1 - y0, r[1]); G.rect(x + 4, y0, 1, y1 - y0, r[3]); G.rect(x + 5, y0, 1, y1 - y0, r[4]); G.rect(x + 2, y0 + 20, 1, 30, r[1]); G.rect(x + 2, y0 + 64, 1, 22, r[1]);
    G.rect(x - 1, y1 - 5, 8, 5, r[3]); G.rect(x - 1, y1 - 5, 8, 1, r[5]); G.rect(x - 1, y1 - 1, 8, 1, r[0]);
  }
  function paintDrape(G, m, o, hot) {
    var r = m.drape, x0 = o.px - 50, foot = o.base - 2, F = [1, 2, 3, 3, 2, 2, 1, 1, 0, 0, 1], x, y;
    for (x = x0; x < G.w; x++) for (y = 10; y < foot; y++) {
      var d = x - x0, drift = Math.round(Math.sin(y * 0.035 + d * 0.04) * 1.5), t = F[((d + drift) % 11 + 11) % 11];
      if (x > o.px - 37 && x < o.px + 37 && y < 118) t = Math.min(t, 2);                       /* quiet behind the lanes */
      if (y < 24) t = Math.max(0, t - 1);
      if (y > foot - 5) { G.set(x, y, m.brass[Math.max(0, t - (y > foot - 2 ? 1 : 0))]); continue; }
      G.set(x, y, r[t]);
    }
    G.poly([x0, 40, x0 + 5, 48, x0 + 3, 90, x0, 104], up(1));
    if (hot) [[8, 60, 5, 40], [66, 70, 7, 46], [14, 88, 4, 30]].forEach(function (c) {           /* axe work */
      G.poly([x0 + c[0], c[1], x0 + c[0] + c[2], c[1] + c[3] * 0.5, x0 + c[0] + c[2] + 3, c[1] + c[3], x0 + c[0] + 1, c[1] + c[3] * 0.6], m.sky[0]);
      G.line([x0 + c[0], c[1], x0 + c[0] + c[2], c[1] + c[3] * 0.5, x0 + c[0] + c[2] + 3, c[1] + c[3]], r[4]);
    });
  }
  function paintFloor(G, m, o, cx, hot) {
    var r = m.floor, y0 = o.base - 4, lip = o.lip, x, y;
    for (y = y0; y < lip; y++) for (x = 0; x < G.w; x++) {
      var k = 0.62 + 0.38 * (y - y0) / (lip - y0), u = (x + 0.5 - cx) / k, b = Math.floor(u / 17), f = u / 17 - b;
      G.set(x, y, r[f < 1 / 17 / k ? 0 : (b & 1) ? 2 : 1]);
      if (f > 0.4 && f < 0.72 && rnd(b * 9 + Math.floor(y / 3)) > 0.86) G.set(x, y, r[(b & 1) ? 1 : 0]);
    }
    /* what the lanterns throw down, in two steps, and a third pool where the hero stands */
    [[o.mx + 70, y0 + 12, 34, 9], [o.px - 68, y0 + 12, 32, 9], [o.px, o.solo, 38, 9]].forEach(function (p, i) {
      if (hot && i === 1) return;
      G.oval(p[0], p[1], p[2], p[3], up(1)); G.oval(p[0], p[1], p[2] * 0.62, p[3] * 0.6, up(1));
    });
    G.oval(o.px, o.solo, 18, 3, up(-1)); G.oval(o.px, o.solo, 14, 2, up(-1));
    G.rect(0, y0, G.w, 2, up(-1));
    /* the lip: a lit nosing, a dark riser with brass shells for the footlights */
    G.rect(0, lip, G.w, 1, r[5]); G.rect(0, lip + 1, G.w, 2, r[3]); G.rect(0, lip + 3, G.w, G.h - lip - 3, r[0]);
    for (x = ((cx % 13) + 13) % 13; x < G.w; x += 13) G.rect(x, lip + 3, 1, 12, m.wood[1]);
    for (x = cx - 26 * 12; x < G.w; x += 26) { G.oval(x + 0.5, lip + 1, 5, 4, m.brass[1]); G.rect(x - 4, lip + 1, 9, 1, m.brass[3]); G.oval(x + 0.5, lip - 0.5, 3, 1.6, hot && (x / 26 & 1) ? m.brass[0] : m.shell); }
  }
  /* the striped roof; tears() says where the axe went through it */
  function paintAwning(G, m, cx, hot) {
    var T = hot ? [[-44, 6, -36, 24, -30, 3], [-8, 10, 2, 26, 6, 0, 0, 3], [34, 2, 40, 18, 47, 24, 50, 8], [86, 8, 92, 24, 100, 6], [-128, 4, -118, 24, -112, 8]] : [], x, y;
    var L = pen(G.w, 30);
    for (y = 0; y < 26; y++) for (x = 0; x < G.w; x++) {
      var u = (x + 0.5 - cx) / (0.84 + 0.16 * Math.min(1, y / 15)), b = Math.floor(u / 13), f = u / 13 - b, d = f * 2 - 1, end = 14 + 7 * Math.sqrt(1 - d * d), r = b & 1 ? m.red : m.cream;
      if (y >= end) continue;
      var t = y < 4 ? 1 : y < 11 ? 2 : y < 14 ? 1 : 3;
      if (y >= end - 1.6) L.set(x, y, m.brass[3]); else if (y === 14) L.set(x, y, r[4]); else L.set(x, y, r[t - (f > 0.86 && y < 14 ? 1 : 0)]);
    }
    T.forEach(function (p) {
      var q = p.map(function (v, i) { return i & 1 ? v : v + cx; });
      L.poly(q, '#000'); for (var k = 0; k < L.px.length; k++) if (L.px[k] === '#000') L.px[k] = null;
    });
    if (hot) { L.ink('#2A0A20'); }
    G.stamp(L, 0, 0);
    if (hot) [[-37, 22, 3, 11, 0], [3, 20, 4, 14, 1], [44, 21, 3, 9, 0], [91, 20, 4, 12, 1]].forEach(function (s) {      /* strips that hang by a thread */
      var r = s[4] ? m.red : m.cream; G.poly([cx + s[0], s[1], cx + s[0] + s[2] + 1, s[1], cx + s[0] + s[2] + 2, s[1] + s[3] * 0.6, cx + s[0] + 1, s[1] + s[3]], r[2]); G.line([cx + s[0], s[1], cx + s[0] + 1, s[1] + s[3] - 2], r[3]);
    });
  }
  /* one swag of bulbs per bay; phase picks which half burns */
  function bulbs(m, o, w, phase, hot) {
    var G = pen(w, 44);
    [[o.mx + 58, o.px - 55, 11], [o.px - 50, w + 24, 8], [o.mx - 90, o.mx + 53, 12]].forEach(function (s, n) {
      var x0 = s[0], x1 = s[1], N = Math.round((x1 - x0) / 11), i, x, y, u, last = null;
      function at(v) { return 20 + s[2] * 4 * v * (1 - v); }
      if (hot && n === 0) {                                  /* the middle string is cut: two dead ends */
        G.line([x0, 20, x0 + 6, 30, x0 + 8, 42], '#2A1420'); G.line([x1, 20, x1 - 5, 28, x1 - 6, 38], '#2A1420'); G.rect(x0 + 7, 40, 3, 3, m.lamp[0]); return;
      }
      for (x = x0; x <= x1; x++) G.set(x, at((x - x0) / (x1 - x0)), '#2A1420');
      for (i = 1; i < N; i++) {
        u = i / N; x = Math.round(x0 + (x1 - x0) * u); y = Math.round(at(u)) + 1;
        var on2 = ((i + phase) & 1) === 0, dead = hot && rnd(i * 5 + n) > 0.45;
        G.rect(x, y, 2, 1, m.brass[1]); G.rect(x - 1, y + 1, 4, 3, dead ? '#3A1A30' : on2 ? m.lamp[2] : m.lamp[1]); G.rect(x, y + 4, 2, 1, dead ? '#3A1A30' : m.lamp[1]);
        if (!dead) G.rect(x, y + 1, on2 ? 2 : 1, on2 ? 2 : 1, on2 ? m.lamp[3] : m.lamp[2]);
      }
    });
    return G.bake();
  }
  /* the counter he sings behind, its top line at (43, 44) */
  function counter(m, hot) {
    var G = pen(92, 70), w = m.wood, x = 43, y = 44, i;
    G.rect(x - 38, y + 3, 76, 20, w[1]);
    for (i = 0; i < 8; i++) { G.rect(x - 38 + i * 10, y + 3, 9, 20, w[2]); G.rect(x - 38 + i * 10, y + 3, 1, 20, w[3]); G.rect(x - 38 + i * 10 + 2, y + 9 + (i * 5) % 9, 4, 1, w[1]); }
    G.rect(x - 38, y + 3, 76, 2, w[0]); G.rect(x + 22, y + 4, 16, 18, up(1)); G.rect(x - 38, y + 20, 76, 3, w[1]); G.rect(x - 38, y + 20, 76, 1, w[3]);
    /* bunting with a coin on every flag */
    for (i = 0; i < 6; i++) { var bx = x - 36 + i * 12, r = i & 1 ? m.cream : m.red; if (hot && (i === 2 || i === 5)) continue; G.poly([bx, y + 4, bx + 12, y + 4, bx + 6, y + 15], r[2]); G.poly([bx, y + 4, bx + 4, y + 4, bx + 6, y + 14], r[3]); G.rect(bx + 5, y + 7, 2, 2, m.brass[i & 1 ? 1 : 3]); }
    G.rect(x - 41, y, 82, 3, w[4]); G.rect(x - 41, y, 82, 1, w[5]); G.rect(x - 41, y + 3, 82, 1, w[0]);
    if (!hot) {
      [[-36, 5], [-32, 3]].forEach(function (c) { for (i = 0; i < c[1]; i++) { G.rect(x + c[0], y - 1 - i * 2, 4, 1, m.brass[3]); G.rect(x + c[0], y - 2 - i * 2, 4, 1, m.brass[1]); } G.rect(x + c[0], y - 1 - c[1] * 2, 4, 1, m.brass[4]); });
      G.poly([x + 28, y, x + 29, y - 7, x + 31, y - 10, x + 38, y - 10, x + 38, y], m.brass[2]); G.rect(x + 31, y - 10, 7, 1, m.brass[4]); G.rect(x + 30, y - 7, 6, 2, m.cream[3]); G.rect(x + 28, y - 2, 10, 2, m.brass[1]); G.rect(x + 30, y - 4, 1, 1, m.brass[4]); G.rect(x + 33, y - 4, 1, 1, m.brass[4]);
    } else {
      /* the axe: its bit is in the wood, the haft leans away from him */
      var S = ['#33324A', '#565A74', '#7E7A94', '#B4A8B8', '#FFD9C0'], ax = x + 21;
      G.line([ax - 4, y - 11, ax + 9, y - 18, ax + 18, y - 27], w[1], 4); G.line([ax - 4, y - 12, ax + 9, y - 19, ax + 18, y - 27], w[4], 2); G.line([ax + 3, y - 16, ax + 9, y - 20, ax + 18, y - 28], w[5]);
      G.oval(ax + 19, y - 27, 2.5, 3, w[3]); G.oval(ax + 18.5, y - 28, 2, 2, w[5]);
      [[7, -18], [10, -20], [13, -22]].forEach(function (c, n) { G.line([ax + c[0] - 1, y + c[1] - 3, ax + c[0] + 2, y + c[1] + 2], m.red[n === 1 ? 2 : 3], 2); });
      G.poly([ax - 5, y - 17, ax + 1, y - 19, ax + 4, y - 10, ax + 7, y + 1, ax - 10, y + 1, ax - 4, y - 9], S[1]);        /* poll, eye, the flare of the bit */
      G.poly([ax - 5, y - 17, ax - 2, y - 18, ax, y - 10, ax - 2, y - 4, ax - 10, y + 1, ax - 4, y - 9], S[2]);
      G.poly([ax - 4, y - 9, ax - 2, y - 9, ax - 7, y + 1, ax - 10, y + 1], S[3]); G.line([ax - 4, y - 9, ax - 10, y], S[4]); G.line([ax - 5, y - 17, ax + 1, y - 19], S[4]);
      G.poly([ax + 1, y - 18, ax + 2, y - 19, ax + 5, y - 10, ax + 7, y + 1, ax + 4, y + 1, ax + 3, y - 9], S[0]);
      G.rect(ax - 10, y - 1, 16, 1, S[3]); G.rect(ax - 2, y - 14, 2, 2, w[2]); G.rect(ax - 2, y - 14, 1, 1, w[5]);
      G.line([ax - 6, y + 1, ax - 8, y + 7, ax - 5, y + 11, ax - 7, y + 18], '#200E1C', 2); G.line([ax + 2, y + 1, ax + 4, y + 6, ax + 2, y + 12], '#200E1C'); G.line([ax - 8, y + 7, ax - 12, y + 9], '#200E1C');
      [[-1, -2], [-4, -5], [29, -2], [33, -4]].forEach(function (c) { G.rect(x + c[0], y + c[1], 2, 1, w[5]); });
    }
    G.ink('#1E0E1A');
    return G.bake();
  }
  /* the crowd, backs to us: two groups of the far row, then two of the near one, each bobbing on its own. [x, height, width, what they wear, arm up] */
  function crowdGroup(m, w, grp, cheer) {
    var G = pen(w, 40), KIND = ['cap', 'bun', 'hood', 'top', 'bare', 'ears', 'brim', 'curls', 'kid'];
    var back = grp >> 1, body = m.crowd[back], rim = m.rim[back], step = back ? 21 : 16;     /* back = the near row */
    for (var i = -30; i < 60; i++) {
      if (((i + 300) & 1) !== (grp & 1)) continue;
      var s = i * 7 + back * 131, x = Math.round(w / 2 + i * step + (back ? 7 : 0) + rnd(s) * 6 - 3), y = 40 - (back ? 17 : 26) + Math.round(rnd(s + 1) * 6), k = KIND[Math.floor(rnd(s + 2) * KIND.length)], L = pen(46, 60), c = 23, t = 22;
      if (x < -20 || x > w + 20) continue;
      if (k === 'kid') t += 3;
      L.oval(c, t, 5, 5.5, body); L.rect(c - 2, t + 4, 4, 4, body); L.poly([c - 4, t + 6, c + 4, t + 6, c + 9, t + 10, c + 11, t + 38, c - 11, t + 38, c - 9, t + 10], body);
      if (k === 'cap') { L.oval(c, t - 2, 6, 4.5, body); L.rect(c - 9, t - 2, 6, 2, body); }
      else if (k === 'bun') L.oval(c, t - 7, 3, 3, body);
      else if (k === 'hood') L.poly([c - 7, t + 8, c - 6, t - 3, c, t - 10, c + 6, t - 3, c + 7, t + 8], body);
      else if (k === 'top') { L.rect(c - 5, t - 13, 10, 10, body); L.rect(c - 8, t - 4, 16, 2, body); }
      else if (k === 'ears') { L.poly([c - 6, t - 1, c - 6, t - 10, c - 1, t - 4], body); L.poly([c + 6, t - 1, c + 6, t - 10, c + 1, t - 4], body); }
      else if (k === 'brim') { L.oval(c, t - 3, 11, 2.4, body); L.oval(c, t - 5, 5.5, 4, body); }
      else if (k === 'curls') { L.oval(c - 4, t, 4, 4, body); L.oval(c + 4, t, 4, 4, body); L.oval(c, t - 4, 5, 4, body); L.oval(c - 5, t + 4, 3, 4, body); L.oval(c + 5, t + 4, 3, 4, body); }
      else if (k === 'kid') { L.poly([c - 5, t - 2, c - 8, t - 6, c - 3, t - 5], body); L.poly([c + 5, t - 2, c + 8, t - 6, c + 3, t - 5], body); }
      if (rnd(s + 3) > (cheer ? 0.4 : 0.78)) { var d = rnd(s + 4) > 0.5 ? 1 : -1; L.line([c + d * 8, t + 11, c + d * 12, t + 3, c + d * 11, t - 7], body, 3); L.rect(c + d * 11 - 1, t - 10, 4, 4, body); if (cheer) { L.rect(c + d * 11 - 2, t - 12, 1, 3, body); L.rect(c + d * 11 + 1, t - 13, 1, 3, body); L.rect(c + d * 11 + 3, t - 12, 1, 3, body); } }
      /* the footlights catch the tops, and turn once below that */
      for (var q = 0; q < L.w; q++) for (var j = 0; j < 34; j++) if (L.at(q, j) === body && !L.at(q, j - 1)) { var low = j > t + 4 && Math.abs(q - c) < 11; if (!low && L.at(q, j + 2)) L.set(q, j + 1, m.turn[back]); L.set(q, j, low ? m.turn[back] : rim); }
      G.stamp(L, x - c, y - t);
    }
    return G.bake();
  }
  /* the third song's light on a figure: the paint cools toward wine, the burning town rims the side that faces it (dir) */
  function embers(G, dir, ink) {
    var src = G.px.slice(), at = function (x, y) { return x < 0 || y < 0 || x >= G.w || y >= G.h ? null : src[y * G.w + x]; };
    for (var y = 0; y < G.h; y++) for (var x = 0; x < G.w; x++) {
      var c = at(x, y);
      if (!c || c === ink) continue;
      var n = at(x + dir, y), o = !at(x + 2 * dir, y);
      if ((n === ink || !n) && o) { G.set(x, y, '#FF8A54'); continue; }
      if (at(x + 2 * dir, y) === ink && !at(x + 3 * dir, y)) { G.set(x, y, '#C84A48'); continue; }
      var v = [1, 3, 5].map(function (i, k) { return Math.round(Math.min(255, parseInt(c.slice(i, i + 2), 16) * [0.9, 0.73, 0.8][k] + [10, 0, 12][k])); });
      G.set(x, y, '#' + v.map(function (q) { return (q < 16 ? '0' : '') + q.toString(16); }).join(''));
    }
  }
  var stageMemo: any = {};
  function stageArt(o) {
    var key = [o.W, o.H, o.mx, o.px, o.base, o.lip, o.solo, o.hot ? 1 : 0].join();
    if (stageMemo[key]) return stageMemo[key];
    if (Object.keys(stageMemo).length > 3) stageMemo = {};             /* a dragged window edge would keep every size */
    var m = moods()[o.hot ? 1 : 0], cx = Math.round((o.mx + o.px) / 2), G = pen(o.W, o.H), R: any = { cx: cx, mood: m }, i;
    paintSky(G, m, o, cx); paintTown(G, m, cx, o.base - 4);
    paintBooth(G, m, o, o.hot); paintDrape(G, m, o, o.hot); paintFloor(G, m, o, cx, o.hot);
    post(G, m.wood, o.mx + 53, 12, o.base + 1); post(G, m.wood, o.px - 56, 12, o.base + 1);
    var fy = o.base + 5;
    if (!o.hot) {
      G.oval(cx + 6, fy, 30, 3, up(-1)); crate(G, m.wood, cx - 36, fy, 21, 15); G.oval(cx - 25, fy - 16, 9, 2, m.red[2]); G.oval(cx - 25, fy - 17, 8, 2, m.red[3]);
      gramophone(G, m, cx + 3, fy);
      barrel(G, m.wood, m.brass, cx + 34, fy, 17, 21);
    } else {
      G.oval(cx, fy, 40, 4, up(-1)); crate(G, m.wood, cx + 16, fy, 21, 15);
      G.poly([cx - 34, fy, cx - 30, fy - 13, cx - 24, fy - 8, cx - 18, fy - 16, cx - 12, fy], m.wood[2]); G.line([cx - 30, fy - 12, cx - 24, fy - 7, cx - 18, fy - 15], m.wood[4]); G.line([cx - 38, fy + 1, cx - 26, fy - 3], m.wood[3], 2);
      horn(G, m.brass, cx - 1, fy - 9, 15, 10); G.oval(cx + 10, fy + 1, 8, 2, '#1A0A18');
    }
    /* stock at the hero's back */
    var ex = o.px + 45;
    G.oval(ex + 2, o.base + 8, 14, 3, up(-1)); crate(G, m.wood, ex - 8, o.base + 8, 26, 20); barrel(G, m.wood, m.brass, ex + 4, o.base - 12, 15, 18);
    paintAwning(G, m, cx, o.hot);
    R.back = G.bake();
    R.counter = counter(m, o.hot);
    R.bulbs = [bulbs(m, o, o.W, 0, o.hot), bulbs(m, o, o.W, 1, o.hot)];
    R.lamp = [lampSprite(m, -1), lampSprite(m, 0), lampSprite(m, 1)];
    R.horn = fy - 48;
    R.note = [0, 1].map(function (n) {
      var L = pen(9, 11); L.rect(3, 1, 1, 7, m.brass[4]); L.rect(1, 7, 3, 2, m.brass[4]);
      if (n) { L.rect(7, 1, 1, 6, m.brass[4]); L.rect(5, 6, 3, 2, m.brass[4]); L.rect(3, 1, 5, 2, m.brass[3]); } else L.rect(4, 2, 2, 2, m.brass[3]);
      L.ink('#2A1420'); return L.bake();
    });
    R.crowd = []; R.cheer = [];
    for (i = 0; i < 4; i++) { R.crowd.push(crowdGroup(m, o.W, i, false)); R.cheer.push(crowdGroup(m, o.W, i, true)); }
    return (stageMemo[key] = R);
  }

  NEU.rhythmArt = { art: art, buildSheet: buildSheet, pen: pen, ramp: ramp, up: up, on: on, stageArt: stageArt, embers: embers };
})();
