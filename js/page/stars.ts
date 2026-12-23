/* ═══════════════════════════════════════════════════════════════════
   neu — the night behind the page.

   One pixel painting under everything: a moonlit sky, a far range, the
   castle on its hill, the pine wood, and the grass ledge the page stands
   on. Scrolling lowers the camera from the stars to the wood.

   Everything is painted on an art grid (about 480 x 270) where one art px
   is S x S screen px. The canvas itself holds SCREEN px, so a plane keeps
   its art px whole but moves one screen px at a time: on the art grid the
   planes hopped S px each, out of step, on every scroll. The camera eases
   after the scroll position, so a wheel notch glides. Planes are baked
   once per size and per theme.

   Text sits on top of it everywhere: whatever can end up behind copy
   stays under luminance .02 at night (and over .62 by day), so --dim
   keeps 4.5:1.

   The canvas is FIXED and viewport-sized. A document-height layer once
   changed which element owned the page's scroll box and broke scrolling.

   Published on NEU.stars so scene.js can use it as the glass's backdrop.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};
  var reduce = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) { reduce = r; camTo = scrolled(); moved = true; if (reduce) paint(performance.now()); });

  function dbgLog(kind, msg) {
    try { var d = (NEU as any).debugger || (NEU.settings && NEU.settings.debug); if (d && d.log) d.log(kind, msg); } catch (e) {}
  }

  var canvas = document.getElementById('starCanvas') as HTMLCanvasElement;
  if (!canvas) return;
  var ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  var NIGHT = {
    sky: ['#08080b', '#0a0912', '#0d0b1a', '#110e23', '#16112d', '#1c1538', '#241a45', '#2f2155', '#3d2b69', '#50397f'],
    moon: ['#fff6e2', '#ecdcee', '#c3addc', '#8a72b6', '#5d4a8c'],
    star: ['#ede7de', '#c9c3d6', '#b892ff', '#8a8598'], halo: '#6a5a94',
    cloud: ['#150f2a', '#1d1539', '#2a1f4c', '#3f2f69'],
    far: ['#130f27', '#181231', '#1e173c', '#2a2050', '#40316e', '#5a4790', '#8674b4'],
    hill: ['#0f0b20', '#150f2b', '#1c1539', '#33275c'], keep: ['#0c091b', '#171130', '#221a44', '#54427f'], win: ['#ffc25e', '#a8583c'], flag: '#8c2f4a',
    wood: ['#0e0b1d', '#1a1433'], wood2: ['#09080f', '#17122a'], mist: ['#1a1434', '#251c47'],
    ground: ['#08080b', '#0d0c13', '#15131f', '#232033', '#3a3657', '#5a5580'], stone: ['#0d0c14', '#1d1b2b', '#312e46', '#4d4968', '#7b7698'],
    iron: ['#0a0910', '#4a4566'], flower: '#d9cdf2', flame: ['#fff2cf', '#f8b04a', '#c25a2a'], lamp: ['#4a2e2c', '#7c4a34'], cat: ['#07060e', '#1c1634', '#3d3268', '#9c88d2'], fly: '#ffe9a8', secret: '#FFF2CF'
  };
  /* the joke, in daylight: the same place on a pale morning */
  var DAY: any = {
    sky: ['#efebe4', '#f0ebe5', '#f1ebe6', '#f2ebe7', '#f3ebe8', '#f4ebe8', '#f6ede8', '#f8efe6', '#fbf3e4', '#fff8e8'],
    moon: ['#ffffff', '#fdf3ee', '#f3e3ea', '#e6d3e2', '#d9c6da'],
    star: ['#cfc3d6', '#d8cede', '#bfa6e6', '#ddd6e0'], halo: '#e6dfe8',
    cloud: ['#e4d9e6', '#efe6ee', '#faf5f6', '#ffffff'],
    far: ['#e2d8e4', '#e0d5e3', '#ddd1e1', '#e8dfe8', '#f1e9ee', '#f7f1f3', '#ffffff'],
    hill: ['#d9d2dc', '#d6cfdb', '#dcd6e0', '#eae5ea'], keep: ['#c3b7cb', '#cfc4d5', '#dbd1df', '#f3ecf1'], win: ['#a98fc0', '#bba7cc'], flag: '#c25a74',
    wood: ['#d2d6d0', '#e2e5dc'], wood2: ['#c8cfc4', '#dbe0d2'], mist: ['#ebe5ea', '#f5f1f1'],
    ground: ['#d9dcc9', '#d3d7c2', '#cbd1b8', '#bcc5a6', '#a9b592', '#94a37e'], stone: ['#a9a3b0', '#bdb7c3', '#d0cbd5', '#e2dee5', '#f5f3f6'],
    iron: ['#6b6678', '#a9a3b4'], flower: '#ffffff', flame: ['#fff2cf', '#f8c46a', '#e09a4a'], lamp: ['#d8cfae', '#e6d9a8'], cat: ['#2a2634', '#3d374c', '#3d374c', '#7d758e'], fly: '#ffffff', secret: '#9A7424'
  };

  /* ── kit ────────────────────────────────────────────────────────── */
  var S = 3, w = 0, h = 0, W = 0, H = 0;          // art px size, viewport, art size
  var lit = false, moved = true, art: any = {}, stars = [];
  var px = -999, py = -999, GLOW_R2 = 36 * 36;    // the pointer lights the stars round it
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hs(x, y, s) { var n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
  function noise(x, y, s) {
    var i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = hs(i, j, s), b = hs(i + 1, j, s), c = hs(i, j + 1, s), d = hs(i + 1, j + 1, s);
    f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
    return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
  }
  function fbm(x, y, s) { return noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 1) * 0.3 + noise(x * 4.3, y * 4.3, s + 2) * 0.15; }
  function mk(cw, ch) { var c = document.createElement('canvas'); c.width = cw; c.height = ch; return c; }
  /* per-px painter: fn returns '#rrggbb' or '' */
  function bake(cw, ch, fn) {
    var c = mk(cw, ch), k = c.getContext('2d'), im, d, memo = {}, x, y, i = 0, v, q;
    if (!k || !k.createImageData) return c;
    im = k.createImageData(cw, ch); d = new Uint32Array(im.data.buffer);
    for (y = 0; y < ch; y++) for (x = 0; x < cw; x++, i++) {
      v = fn(x, y); if (!v) continue;
      q = memo[v]; if (q === undefined) { q = parseInt(v.slice(1), 16); q = memo[v] = (0xff000000 | (q & 255) << 16 | (q & 0xff00) | q >> 16) >>> 0; }
      d[i] = q;
    }
    k.putImageData(im, 0, 0);
    return c;
  }
  function F(k, x, y, a, b, col) { if (a > 0 && b > 0) { k.fillStyle = col; k.fillRect(x, y, a, b); } }

  /* ── planes ─────────────────────────────────────────────────────── */
  function moonAt() { return { x: Math.round(W * 0.868), y: Math.round(H * 0.335), r: Math.round(H * 0.075) }; }
  function bakeSky(C) {
    var m = moonAt(), R = m.r, HOLES = [[-0.4, -0.35, 0.2], [0.22, -0.55, 0.13], [-0.58, 0.24, 0.16], [0.06, 0.16, 0.25], [-0.16, 0.62, 0.15], [0.5, -0.12, 0.12]];
    return bake(W, Math.ceil(H * 1.12), function (x, y) {
      var dx = x + 0.5 - m.x, dy = y + 0.5 - m.y, d = Math.hypot(dx, dy) / R, i, q, a, n, u, v;
      if (d < 1) {
        q = Math.hypot(dx + R * 0.24, dy + R * 0.14) / R; a = q < 0.62 ? 0 : q < 0.8 ? 1 : q < 0.94 ? 2 : 3;
        if (a < 3) for (i = 0; i < HOLES.length; i++) { u = dx / R - HOLES[i][0]; v = dy / R - HOLES[i][1]; if (Math.hypot(u, v) < HOLES[i][2]) { a += u + v < -HOLES[i][2] * 0.5 ? 2 : 1; break; } }
        return C.moon[Math.min(4, a)];
      }
      /* black overhead, violet low and to the moon's side; the tone steps break along drifting edges */
      q = Math.pow(y / H, 1.5) * 4.4 + (x / W) * 1.1 + (noise(x / 46, y / 10, 4) - 0.5) * 0.9;
      q += d < 1.35 ? 3.2 : d < 1.8 ? 2.2 : d < 2.5 ? 1.2 : d < 3.6 ? 0.5 : 0;
      /* the milky way leans from the top left to the moon */
      n = 1 - Math.abs(y - H * (0.02 + 0.34 * x / W) - (noise(x / 60, 2, 9) - 0.5) * H * 0.16) / (H * (0.12 + 0.12 * x / W));
      if (n > 0) { a = fbm(x / 44 + y / 70, y / 17 - x / 90, 21) + n * 0.3; q += (a > 0.92 ? 3 : a > 0.8 ? 2 : a > 0.68 ? 1 : 0) * (0.45 + 0.55 * x / W); }
      return C.sky[clamp(Math.floor(q), 0, 9)];
    });
  }
  function bakeCloud(n, s, cols) {
    var puffs = [], i, u, cw = n * 13 + 30;
    for (i = 0; i < n; i++) { u = (i + 0.5) / n * 2 - 1; puffs.push([15 + i * 13 + hs(i, s, 1) * 6, 26 - (1 - u * u) * 9 - hs(i, s, 2) * 4, 5 + (1 - u * u) * 7 + hs(i, s, 3) * 3]); }
    return bake(cw, 28, function (x, y) {   /* each puff is toned from its own moon side, up and right */
      var j, p, best = -9, v;
      for (j = 0; j < n; j++) { p = puffs[j]; if (Math.hypot((x - p[0]) * 0.72, y - p[1]) < p[2]) { v = ((x - p[0]) * 0.35 - (y - p[1])) / p[2]; if (v > best) best = v; } }
      if (best < -8 || y > 25 && hs(x >> 3, 1, s) > 0.5) return '';
      return cols[best > 0.72 ? 3 : best > 0.38 ? 2 : best > -0.1 ? 1 : 0];
    });
  }
  /* the far range: every peak has a moon side, a night side, broken ribs and old snow. Low on the left, where the copy is */
  function bakeFar(C) {
    var PK = [[0.06, 0.26, 1.5], [0.2, 0.2, 1.35], [0.33, 0.3, 1.2], [0.42, 0.15, 1.1], [0.52, 0.2, 1.0], [0.605, 0.03, 0.98], [0.7, 0.12, 1.0], [0.79, 0.07, 0.92], [0.9, 0.0, 1.0], [1.01, 0.09, 1.0]];
    var ch = Math.ceil(H * 0.6);
    return bake(W, ch, function (x, y) {
      var i, p, X, Y, dy, dx, half, ridge, t, best = null, k = -1;
      for (i = 0; i < PK.length; i++) {
        p = PK[i]; X = p[0] * W; Y = p[1] * H; dy = y - Y; if (dy < 0) continue;
        half = dy * p[2] * (0.78 + 0.44 * noise(dy / 9, i, 31)) + (noise(dy / 3, i, 32) - 0.5) * 4;
        dx = x - X; if (Math.abs(dx) > half) continue;
        t = dy - Math.abs(dx) / p[2]; if (best === null || t < best) { best = t; k = i; }   /* the nearest slope wins */
      }
      if (k < 0) return '';
      p = PK[k]; X = p[0] * W; Y = p[1] * H; dy = y - Y; dx = x - X;
      ridge = (noise(dy / 11, k, 33) - 0.42) * dy * 0.62;
      if (dx > ridge) { t = 2 + (noise((x + y * 0.7) / 7, (y - x * 0.4) / 15, 34 + k) > 0.55 ? 1 : 0); if (dy < H * 0.05 + noise(x / 4, k, 35) * H * 0.07) t = 5; if (best < 1.6) t = Math.min(6, t + 1); }
      else { t = noise((x - y * 0.8) / 8, (y + x * 0.4) / 17, 44 + k) > 0.6 ? 1 : 0; if (dy < H * 0.04 + noise(x / 4, k, 36) * H * 0.05) t = 3; }
      if (y > H * (0.26 + 0.05 * noise(x / 24, 3, 37))) t = Math.min(t, 1);        /* the foot of the range sinks into haze */
      return C.far[t];
    });
  }
  function bakeKeep(C) {
    var ch = Math.ceil(H * 0.62), c = mk(W, ch), k = c.getContext('2d'), x, y, i, o = Math.round(W * 0.8), T = Math.round(H * 0.2), K = C.keep;
    if (!k || !k.createImageData) return c;
    k.drawImage(bake(W, ch, function (a, b) {
      var e = (a - o) / (W * 0.2), top = T + Math.min(H * 0.2, e * e * H * 0.075) + (noise(a / 24, 1, 51) - 0.5) * 9 + noise(a / 6, 2, 52) * 3, n;
      if (b < top) return '';
      if (b < top + 1) return C.hill[a > o ? 3 : 2];
      n = noise((a + b) / 13, b / 6, 53); return C.hill[n > 0.66 ? 2 : n > 0.4 ? 1 : 0];
    }), 0, 0);
    function tower(x0, wd, top, base, roof) {   /* moon side on the right */
      var r;
      F(k, x0, top, wd, base - top, K[1]); F(k, x0 + Math.ceil(wd * 0.62), top, Math.floor(wd * 0.38), base - top, K[2]); F(k, x0 + wd - 1, top, 1, base - top, K[3]);
      F(k, x0 - 1, top, wd + 2, 3, K[1]); F(k, x0 + (wd >> 1), top, Math.ceil(wd / 2) + 1, 1, K[3]); F(k, x0, top + 3, wd, 1, K[0]);
      if (!roof) { for (i = -1; i < wd + 1; i += 3) F(k, x0 + i, top - 2, 2, 2, i > wd / 2 ? K[3] : K[1]); return; }
      for (i = 0; i < roof; i++) { r = Math.pow(i / roof, 1.25) * (wd / 2 + 2); F(k, Math.round(x0 + wd / 2 - r), top - roof + i, Math.max(1, Math.round(r * 2)), 1, K[0]); F(k, Math.round(x0 + wd / 2 + r * 0.35), top - roof + i, Math.max(1, Math.round(r * 0.65)), 1, K[2]); }
      F(k, Math.round(x0 + wd / 2), top - roof - 4, 1, 5, K[3]); F(k, Math.round(x0 + wd / 2) - 3, top - roof - 4, 3, 2, C.flag);
    }
    y = T + 4;
    tower(o - 5, 11, y - 42, y, 22); tower(o - 21, 8, y - 28, y + 2, 15); tower(o + 13, 9, y - 32, y + 2, 17); tower(o - 32, 7, y - 15, y + 5, 0); tower(o + 26, 8, y - 18, y + 5, 10);
    F(k, o - 26, y - 11, 53, 15, K[1]); F(k, o + 8, y - 11, 19, 15, K[2]); F(k, o - 26, y - 11, 53, 1, K[3]); for (x = o - 25; x < o + 26; x += 4) F(k, x, y - 13, 2, 2, x > o ? K[3] : K[1]);
    F(k, o - 2, y - 5, 6, 9, K[0]); F(k, o - 1, y - 6, 4, 1, K[0]); F(k, o, y - 3, 2, 7, C.win[1]); F(k, o, y - 1, 2, 5, C.win[0]);
    [[0, -36], [0, -26], [-18, -21], [17, -25], [17, -17], [-29, -9], [30, -12], [-14, -7], [-20, -3], [9, -7], [20, -4]].forEach(function (p) { F(k, o + p[0], y + p[1], 1, 2, C.win[0]); F(k, o + p[0], y + p[1] + 2, 1, 1, C.win[1]); });
    return c;
  }
  /* pines: tiers that flare and step back in, one lit edge toward the moon */
  function bakeWood(col, seed, n, size, mist) {
    var ch = Math.ceil(H * 0.62), c = mk(W, ch), k = c.getContext('2d'), i, j, x, y, hh, r, base = Math.round(size * 1.9), M;
    if (!k || !k.createImageData) return c;
    function top(a) { return base + Math.round((noise(a / 38, seed, 61) - 0.5) * size * 0.9); }
    for (x = 0; x < W; x++) F(k, x, top(x) - Math.round(size * 0.25 + noise(x / 5, seed, 62) * size * 0.3), 1, ch, col[0]);
    for (i = 0; i < n; i++) {
      x = Math.round((i + hs(i, seed, 63) * 0.8) * W / n); hh = Math.round(size * (0.7 + hs(i, seed, 64) * 0.75)); y = top(clamp(x, 0, W)) + 3;
      for (j = 0; j < hh; j++) {
        r = 0.4 + j * 0.2 + (j % 6) * 0.42;
        F(k, Math.round(x - r), y - hh + j, Math.max(1, Math.round(r * 2)), 1, col[0]);
        if (j % 6 > 3 || j < 3) F(k, Math.round(x + r) - 1, y - hh + j, j % 6 === 5 ? 2 : 1, 1, col[1]);
      }
    }
    if (mist) {
      M = bake(W, 22, function (a, b) { var t = 7 + Math.sin(a / W * 6.28 * 2 + seed) * 3 + Math.sin(a / W * 6.28 * 5 + seed) * 2.4 + Math.sin(a / W * 6.28 * 11) * 1.5; return b < t ? '' : b < t + 1 ? mist[1] : mist[0]; });
      k.drawImage(M, 0, base + Math.round(size * 0.35)); F(k, 0, base + Math.round(size * 0.35) + 22, W, ch, mist[0]);
    }
    return c;
  }
  /* the ledge the page stands on: turf, two graves, a bit of fence, a lamp and whoever sits on the stone */
  var GX = 0;   /* where the graves stand */
  function groundTop(x) { return 40 + Math.round((noise(x / 58, 1, 71) - 0.5) * 5 + (noise(x / 13, 2, 72) - 0.5) * 2) - Math.round(Math.max(0, 1 - Math.abs(x - GX - 16) / 44) * 4); }
  function bakeLedge(C) {
    var ch = 40 + Math.ceil(H * 0.2), c = mk(W, ch), k = c.getContext('2d'), x, y, i, t, q, G = C.ground, Q = C.stone, L = GX + 58;
    if (!k || !k.createImageData) return c;
    function near(a) { var e = Math.abs(a - L + 5) + noise(a / 2.5, 5, 80) * 14; return e < 12 ? 2 : e < 24 ? 1 : 0; }   /* the lamp's reach along the turf */
    for (i = 0; i < 9; i++) { x = GX - 6 + i * 6; if (i === 5) continue; t = groundTop(x); y = i === 6 ? 13 : 17; F(k, x, t - y, 1, y + 2, C.iron[0]); F(k, x + 1, t - y, 1, y + 2, C.iron[1]); F(k, x - 1, t - y + 2, 4, 1, C.iron[1]); F(k, x, t - y - 2, 1, 2, C.iron[1]); }
    F(k, GX - 7, groundTop(GX + 4) - 12, 27, 1, C.iron[1]); F(k, GX - 7, groundTop(GX + 4) - 5, 27, 1, C.iron[1]); F(k, GX + 29, groundTop(GX + 36) - 11, 16, 1, C.iron[1]);
    function grave(x0, wd, hh, lean, cross) {
      var b, a, in_, m = groundTop(x0 + (wd >> 1)) + 2, e;
      for (b = 0; b < hh; b++) for (a = 0; a < wd; a++) {
        in_ = b >= wd / 2 || Math.hypot(a + 0.5 - wd / 2, wd / 2 - b) < wd / 2 + 0.2; if (!in_) continue;
        e = Math.round((hh - b) * lean);
        q = a >= wd - 2 ? 3 : a === 0 ? 1 : noise(a / 3, b / 3, x0) > 0.62 ? 1 : 2; if (b < 2 || b < wd / 2 && Math.hypot(a + 0.5 - wd / 2, wd / 2 - b) > wd / 2 - 1 && a > wd / 2) q = 4;
        F(k, x0 + a + e, m - hh + b, 1, 1, Q[q]);
      }
      if (cross) { F(k, x0 + (wd >> 1) - 1 + Math.round(hh * 0.6 * lean), m - hh + 4, 1, 6, Q[0]); F(k, x0 + (wd >> 1) - 3 + Math.round(hh * 0.6 * lean), m - hh + 6, 5, 1, Q[0]); }
      else for (b = 5; b < hh - 4; b += 2) F(k, x0 + 3 + Math.round((hh - b) * lean), m - hh + b, wd - 6 - (b % 4), 1, Q[0]);
      F(k, x0 - 1, m - 3, wd + 2, 3, Q[1]); F(k, x0 - 1, m - 3, wd + 2, 1, Q[3]);
    }
    grave(GX + 12, 12, 18, 0, 0); grave(GX + 32, 10, 13, 0.16, 1); F(k, GX + 42, groundTop(GX + 37) - 8, 1, 7, C.flame[2]);
    /* the lamp: a bent iron hook */
    t = groundTop(L); F(k, L, t - 27, 1, 29, C.iron[0]); F(k, L + 1, t - 27, 1, 29, C.iron[1]); F(k, L - 5, t - 28, 6, 1, C.iron[1]); F(k, L - 6, t - 27, 1, 2, C.iron[1]);
    F(k, L - 9, t - 25, 7, 1, C.iron[1]); F(k, L - 8, t - 24, 5, 6, C.flame[2]); F(k, L - 8, t - 24, 1, 6, C.iron[0]); F(k, L - 4, t - 24, 1, 6, C.iron[0]); F(k, L - 9, t - 18, 7, 1, C.iron[1]);
    for (x = 0; x < W; x++) {
      t = groundTop(x); q = near(x);
      F(k, x, t, 1, ch - t, G[0]); F(k, x, t + 3, 1, 3 + ((noise(x / 7, 3, 73) * 4) | 0), G[1]); F(k, x, t + 1, 1, 2, G[2]); F(k, x, t, 1, 1, q ? C.lamp[q - 1] : G[4]);
      y = Math.round(noise(x / 11, 1, 74) * noise(x / 1.7, 2, 75) * 9 - 0.7); if (y > 0) F(k, x, t - y, 1, y, G[noise(x / 9, 3, 76) > 0.58 ? 4 : 3]); if (y > (q ? 0 : 3)) F(k, x, t - y, 1, 1, q ? C.lamp[q - 1] : G[5]);
      if (hs(x >> 2, 4, 77) > 0.86 && !(x & 3)) { F(k, x, t - 4, 1, 4, G[3]); F(k, x - 1, t - 5, 3, 1, C.flower); F(k, x, t - 6, 1, 3, C.flower); }
      if (hs(x, 5, 78) > 0.93) F(k, x, t + 7 + ((hs(x, 6, 79) * 9) | 0), 2, 1, G[2]);
    }
    return c;
  }

  /* the cat, cut down from a public-domain silhouette (Wikimedia Commons,
     "Sitting cat silhouette with eye"). k is a fold in the fur; the edges take
     the moon on the right and a dim rim elsewhere, so black fur still reads
     against the black wood at the foot of the page. */
  var BODY = ['....######..', '...#######..', '..#########.', '.##########.', '.##########.', '####k######.', '###k######..', '###k####.##.', '####k###.##.', '.#######k###'],
    HEAD = ['.#.....#.', '.##...##.', '.#######.', '#########', '#########', '#########', '.###k###.', '..#####..'],
    FLICK = ['.........', '.#....##.'].concat(HEAD.slice(2));
  function bakeCat(rows, C) {
    function on(x, y) { return y >= 0 && y < rows.length && (rows[y][x] || '.') !== '.'; }
    return bake(rows[0].length, rows.length, function (x, y) {
      if (!on(x, y)) return '';
      return C.cat[rows[y][x] === 'k' ? 1 : !on(x + 1, y) ? 3 : !on(x - 1, y) || !on(x, y - 1) ? 2 : 0];
    });
  }

  function theme() {
    var key = lit ? 'day' : 'night', C: any = lit ? DAY : NIGHT, z = Math.round(H * 0.075);
    if (!art[key]) art[key] = { C: C, sky: bakeSky(C), clouds: [bakeCloud(8, 3, C.cloud), bakeCloud(5, 8, C.cloud), bakeCloud(11, 14, C.cloud)], far: bakeFar(C), keep: bakeKeep(C), wood: bakeWood(C.wood, 3, Math.round(W / 9), z, C.mist), wood2: bakeWood(C.wood2, 7, Math.round(W / 15), Math.round(z * 1.5), null), ledge: bakeLedge(C), body: bakeCat(BODY, C), head: bakeCat(HEAD, C), flick: bakeCat(FLICK, C) };
    return art[key];
  }

  /* ── stars ──────────────────────────────────────────────────────── */
  function scatter() {
    var n = Math.round(W * H / 760), i, x, y, m = moonAt(), r;
    stars = [];
    for (i = 0; i < n; i++) {
      x = Math.floor(hs(i, 1, 31) * W); y = Math.floor(Math.pow(hs(i, 2, 33), 1.35) * H * 0.92); r = hs(i, 3, 35);
      if (Math.hypot(x - m.x, y - m.y) < m.r * 1.7) continue;
      stars.push({ x: x, y: y, big: r > 0.9 && y < H * 0.62, ci: r > 0.9 ? (hs(i, 7, 39) < 0.45 ? 0 : hs(i, 7, 39) < 0.75 ? 1 : 2) : r < 0.16 ? 2 : r < 0.42 ? 1 : r < 0.55 ? 0 : 3, tw: hs(i, 4, 36) < 0.4 ? 1800 + hs(i, 5, 37) * 2600 : 0, ph: hs(i, 6, 38) * 4000 });
    }
  }

  /* ── the secret ─────────────────────────────────────────────────── */
  var secretDocX = 0, secretDocY = 0, secretReady = false;
  var small = mk(1, 1), sctx = small.getContext('2d');
  NEU.stars = {
    canvas: small,    // the same picture at one px per art px: the glass refracts it
    version: 0,       // bumped on every repaint; scene.js watches this
    fit: { u: 1, v: 1 },   // the share of the canvas that is on screen
    layoutSecret: layoutSecret,
    setLit: function (on) { lit = !!on; moved = true; paint(performance.now()); },
    onSecret: null    // sans.js sets this: the reward for clicking the hidden star
  };

  /* Keyboard twin for the secret: the star is a canvas cell, so the
     pointer test below is unreachable by keys. This invisible button
     sits on the same cell, is a Tab stop on the landing, and fires the
     same secret through the same guard. */
  var secretBtn = document.createElement('button');
  secretBtn.type = 'button';
  secretBtn.className = 'star-secret';
  secretBtn.setAttribute('aria-label', 'a star that is not like the others');
  secretBtn.hidden = true;
  secretBtn.addEventListener('click', function () {
    if (!secretReady || !NEU.stars.onSecret || document.body.classList.contains('is-playing') || NEU.activeMinigame) return;
    NEU.stars.onSecret();
  });
  document.body.appendChild(secretBtn);

  /* canvas is pointer-events none, so a click on the star's cell reaches the page */
  addEventListener('click', function (e: any) {
    if (!secretReady || !NEU.stars.onSecret || document.body.classList.contains('is-playing') || NEU.activeMinigame || e.target.closest('a,button,input,textarea,select,label,[role="button"],#boot')) return;
    var x = secretDocX - (window.scrollX || window.pageXOffset || 0);
    var y = secretDocY - (window.scrollY || window.pageYOffset || 0);
    if (e.clientX >= x - 4 && e.clientX < x + S + 4 && e.clientY >= y - 4 && e.clientY < y + S + 4) NEU.stars.onSecret();
  });
  function layoutSecret() {
    var sans = document.getElementById('sans');
    if (!sans || sans.hidden) return;
    var r = sans.getBoundingClientRect();
    secretDocX = Math.round(r.left + (window.scrollX || window.pageXOffset || 0) - 17);
    secretDocY = Math.round(r.top + (window.scrollY || window.pageYOffset || 0) + 12);
    secretReady = true; moved = true;
    secretBtn.hidden = false;
    secretBtn.style.left = (secretDocX - 13) + 'px';
    secretBtn.style.top = (secretDocY - 13) + 'px';
  }

  /* ── painting ───────────────────────────────────────────────────── */
  var cam = -1, camTo = 0, camV = 0;
  function scrolled() {
    if (reduce) return 0.3;   /* no scroll-linked drift */
    var d = document.documentElement, room = (d ? d.scrollHeight : 0) - h;
    return room > 0 ? clamp((window.scrollY || window.pageYOffset || 0) / room, 0, 1) : 0;
  }
  function star(s, C, dy, now) {
    var y = s.y + dy, dx = s.x - px / S, ddy = y - py / S, near = !reduce && dx * dx + ddy * ddy < GLOW_R2, on = !s.tw || reduce || Math.floor((now + s.ph) / s.tw) % 2 === 0;
    if (!on && !near) { if (s.big) F(ctx, s.x, y, 1, 1, C.star[3]); return; }
    if (s.big || near) { F(ctx, s.x - 1, y, 3, 1, C.halo); F(ctx, s.x, y - 1, 1, 3, C.halo); if (s.big && s.ci === 0) { F(ctx, s.x - 2, y, 5, 1, C.halo); F(ctx, s.x, y - 2, 1, 5, C.halo); } }
    F(ctx, s.x, y, 1, 1, C.star[near ? Math.min(s.ci, 2) : s.ci]);
  }
  /* every plane lands on a whole SCREEN px */
  function R(v) { return Math.round(v * S) / S; }
  /* One small thing at a time, seconds apart: that is what makes a cat calm.
     Scrolling comes first (it follows the page with its eyes), then the pointer. */
  function drawCat(A, x, y, now) {
    var C = A.C, t = Math.floor(now / 90) * 90, beat = t % 13000, hx = 0, hy = 0, lid = 0, k, u, stir = Math.abs(camV) > 0.02;
    if (reduce) t = beat = 0;
    else if (stir) hy = camV > 0 ? 1 : -1;
    else if (px >= 0 && Math.abs(px / S - x - 7) > 9 && Math.abs(px / S - x) < W * 0.3) hx = px / S > x + 7 ? 1 : -1;
    else if (beat > 8200 && beat < 9900) hx = -1;
    if (!stir) { u = beat % 4700; lid = u > 4320 ? u < 4410 || u >= 4590 ? 1 : 2 : 0; if (beat > 11600 && beat < 12700) lid = beat < 11780 || beat > 12500 ? 1 : 2; }
    /* the tail hangs down the stone; each bone lags the one above it */
    for (k = 0; k < 11; k++) {
      u = x + 1 + Math.round([0, -1, -1, -2, -2, -2, -2, -1, -1, 0, 1][k] * 0.8 + Math.sin(t / (stir ? 240 : 620) - k * 0.38) * Math.pow(k / 10, 1.4) * (stir ? 3 : 2.2));
      F(ctx, u, y + 7 + k, k > 8 ? 1 : 2, 1, C.cat[0]); F(ctx, u - 1, y + 7 + k, 1, 1, C.cat[2]);
      if (k === 10) F(ctx, u, y + 7 + k, 1, 1, C.cat[3]);
    }
    ctx.drawImage(A.body, x, y);
    ctx.drawImage(beat > 5900 && beat < 6350 && (beat / 90 & 1) && !stir ? A.flick : A.head, x + 3 + hx, y - 7 + hy);
    for (k = 0; k < 2; k++) {
      u = x + 5 + k * 3 + hx;
      if (lid === 2) { F(ctx, u, y - 2 + hy, 2, 1, C.cat[2]); continue; }
      F(ctx, u, y - (lid ? 2 : 3) + hy, 2, lid ? 1 : 2, C.flame[1]);
      if (hx) F(ctx, u + (hx > 0 ? 1 : 0), y - (lid ? 2 : 3) + hy, 1, lid ? 1 : 2, C.cat[0]);
      else if (hy && !lid) F(ctx, u, y - (hy > 0 ? 2 : 3) + hy, 2, 1, C.cat[0]);
    }
  }
  function paint(now) {
    if (!W) return;
    moved = false;
    if (cam < 0 || reduce) cam = scrolled();
    var A = theme(), C = A.C, p = cam, t = reduce ? 0 : now, i, x, y, g, sy = -R(p * H * 0.1), L;
    ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(A.sky, 0, sy);
    for (i = 0; i < stars.length; i++) star(stars[i], C, sy, t);
    var CL = [[0.77, 0.5], [0.93, 0.6], [0.55, 0.64]];
    for (i = 0; i < 3; i++) { g = A.clouds[i]; ctx.drawImage(g, R(CL[i][0] * W - g.width / 2 + Math.sin(t / 47000 + i * 2) * 20), R(CL[i][1] * H - p * H * 0.17)); }
    ctx.drawImage(A.far, 0, R(H * (0.66 - p * 0.23)));
    ctx.drawImage(A.keep, 0, R(H * (0.74 - p * 0.32)));
    ctx.drawImage(A.wood, 0, R(H * (0.94 - p * 0.35)));
    ctx.drawImage(A.wood2, 0, R(H * (1.02 - p * 0.4)));
    /* the ledge is the one thing that never moves: the page stands on it, and so does the cat */
    y = Math.round(H * 0.94) - 40;
    ctx.drawImage(A.ledge, 0, y);
    drawCat(A, GX + 12, groundTop(GX + 18) + y - 25, now);
    L = GX + 58; g = groundTop(L) + y; i = Math.floor(t / 260) % 4;
    F(ctx, L - 7, g - 23, 3, 5, C.flame[1]); F(ctx, L - 6, g - 22 - (i === 1 ? 1 : 0), i === 2 ? 2 : 1, 3, C.flame[0]);
    for (i = 0; i < 6; i++) {   /* fireflies: seven seconds dark for every four lit */
      if (!reduce && (t / 1000 + i * 1.9) % 11 > 4) continue;
      x = Math.round(W * (0.44 + i * 0.09) + Math.sin(t / 2600 + i * 5) * 9); F(ctx, x, Math.round(y + 26 - i % 3 * 7 + Math.sin(t / 1700 + i * 3) * 5), 1, 1, C.fly);
    }
    if (secretReady) {
      ctx.globalAlpha = reduce || Math.floor(performance.now() / 2000) % 2 === 0 ? 1 : 0.35;
      F(ctx, Math.round((secretDocX - (window.scrollX || window.pageXOffset || 0)) / S), Math.round((secretDocY - (window.scrollY || window.pageYOffset || 0)) / S), 1, 1, C.secret);
      ctx.globalAlpha = 1;
    }
    if (sctx && !(NEU.heroT < 0.02)) { sctx.imageSmoothingEnabled = false; sctx.drawImage(canvas, 0, 0, W, H); }
    NEU.stars.version++;
  }

  /* ── loop: ten frames a second is plenty for a night; scrolling and the pointer repaint at once ── */
  var FRAME_MS = 100, last = 0, visible = !document.hidden;
  addEventListener('pointermove', function (e) { px = e.clientX; py = e.clientY; }, { passive: true });
  document.documentElement.addEventListener('mouseleave', function () { px = py = -999; });
  document.addEventListener('visibilitychange', function () { visible = !document.hidden; dbgLog('landing', visible ? 'stars visible' : 'stars hidden'); });
  var seen = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    /* A full-screen game (engine, minigames) covers the sky: stop
       repainting it. scene.js pauses on the same class. */
    var dt = Math.min(50, now - seen), d = camTo - cam;
    seen = now;
    if (!visible || document.body.classList.contains('is-playing') || (NEU.kernel && NEU.kernel.current())) return;
    if (!reduce && cam >= 0 && (d || camV)) {
      cam = Math.abs(d) < 2e-4 ? camTo : cam + d * (1 - Math.exp(-dt / 90));
      camV = d ? d * 1000 / 90 : 0;   /* shares of the page per second */
      moved = true;
    }
    if (!moved && (reduce || now - last < FRAME_MS)) return;
    last = now;
    paint(now);
  }

  /* Viewport only. No document measuring in here, so nothing can feed
     back into layout. */
  function resize() {
    var nw = innerWidth, nh = innerHeight;
    if (nw === w && nh === h) return;
    w = nw; h = nh; S = Math.max(2, Math.round(h / 270)); W = Math.ceil(w / S); H = Math.ceil(h / S); GX = Math.round(W * 0.56);
    canvas.width = W * S; canvas.height = H * S; ctx.setTransform(S, 0, 0, S, 0, 0); small.width = W; small.height = H; canvas.style.width = W * S + 'px'; canvas.style.height = H * S + 'px';
    NEU.stars.fit = { u: w / (W * S), v: h / (H * S) };
    art = {}; cam = -1; camTo = scrolled(); scatter(); layoutSecret(); paint(performance.now());
  }
  addEventListener('resize', resize, { passive: true });
  addEventListener('scroll', function () { layoutSecret(); camTo = scrolled(); moved = true; }, { passive: true });
  resize();
  dbgLog('landing', 'stars mount ' + W + 'x' + H);
  requestAnimationFrame(tick);
})();
