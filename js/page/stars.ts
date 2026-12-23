/* ═══════════════════════════════════════════════════════════════════
   neu — the night behind the page.

   One pixel painting under everything, and the page is one night long:
   scrolling is the clock. The moon comes up over the castle at the top of
   the page and goes down behind the far range at the foot of it; the stars
   wheel round the pole and draw their arcs while the page moves; the camera
   sinks from the sky to a lake that mirrors all of it. The ledge and the
   cat on it are the one thing that stays.

   Everything is painted on an art grid (about 480 x 270) where one art px
   is S x S screen px. The canvas itself holds SCREEN px, so a plane keeps
   its art px whole but moves one screen px at a time. The camera eases
   after the scroll position, so a wheel notch glides.

   Planes are baked once per size, in palette SLOTS instead of colours.
   An hour is a table of colours; painting looks the slots up in it, so the
   light can change on every frame without redrawing anything.

   Text sits on top of it everywhere: whatever can end up behind bare copy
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

  /* sky runs from overhead to the horizon; fd/fl are the range's dark and moonlit tones
     (two rock tones, their rim, snow, snow's rim); n is the share of the stars that show */
  var NIGHT: any = {
    sky: ['#08080b', '#0a0912', '#0d0b1a', '#110e23', '#16112d', '#1c1538', '#281d4b', '#39295f', '#4f3b7a', '#6b5597'],
    moon: ['#fff6e2', '#ecdcee', '#c3addc', '#8a72b6', '#5d4a8c'],
    star: ['#ede7de', '#c9c3d6', '#b892ff', '#8a8598'], halo: '#6a5a94', n: 1,
    cloud: ['#150f2a', '#1d1539', '#2f2355', '#54427f'],
    fd: ['#130f27', '#181231', '#1c1539', '#2a2050', '#2f2458'], fl: ['#1e173c', '#2a2050', '#40316e', '#5a4790', '#8674b4'], foot: ['#130f27', '#181231'],
    hill: ['#0f0b20', '#150f2b', '#1c1539', '#33275c'], keep: ['#0c091b', '#171130', '#221a44', '#54427f'], win: ['#ffc25e', '#a8583c'], flag: '#8c2f4a',
    water: ['#0f0b20', '#0b0818', '#08070f'], wood: ['#0e0b1d', '#1a1433'], wood2: ['#09080f', '#17122a'], mist: ['#1a1434', '#2c2252'],
    ground: ['#08080b', '#0d0c13', '#15131f', '#232033', '#3a3657', '#5a5580'], stone: ['#0d0c14', '#1d1b2b', '#312e46', '#4d4968', '#7b7698'],
    iron: ['#0a0910', '#4a4566'], flower: '#d9cdf2', flame: ['#fff2cf', '#f8b04a', '#c25a2a'], lamp: ['#4a2e2c', '#7c4a34'], cat: ['#07060e', '#1c1634', '#3d3268', '#9c88d2'], fly: '#ffe9a8', secret: '#FFF2CF'
  };
  /* The other hours. Dusk and first light are measured off two photographs and taken down into the dark:
     "Schenna, Abenddämmerung" (CC BY-SA 4.0) and "Nautical twilight over Isaac Lake" (CC BY 4.0), Wikimedia Commons. */
  var HOURS: any = [
    [0, after('#7a3a5c', 0.4, {
      sky: ['#07070d', '#0a0a18', '#0f0d22', '#17112b', '#221633', '#32193a', '#4a2044', '#6b2f50', '#934a5c', '#bd6f70'],
      moon: ['#fff0da', '#f7d2bd', '#dc9f9b', '#a76a80', '#6d4564'], cloud: ['#1a1029', '#2c1736', '#4f2347', '#8a4258'],
      fl: ['#241634', '#33203f', '#54304f', '#8a4f66', '#c98a86'], n: 0.55 })],
    [0.24, NIGHT],
    [0.48, after('#3c4888', 0.45, {
      sky: ['#06070c', '#080a14', '#0a0d1e', '#0d112a', '#121737', '#192046', '#232c5a', '#303b73', '#424f90', '#5a69ad'],
      moon: ['#f8f8ff', '#dfe3f6', '#b3bbe0', '#7f89bc', '#525b90'], cloud: ['#0f1230', '#161b42', '#232a5c', '#3c4785'],
      fl: ['#171a40', '#222856', '#333c78', '#5460a6', '#8e9ad0'], n: 1 })],
    [0.74, after('#2c5a62', 0.6, {
      sky: ['#05080a', '#070c10', '#0a1218', '#0d1a21', '#12242c', '#183039', '#21404a', '#2e5560', '#426f78', '#5f8f94'],
      moon: ['#f1f6ee', '#d3e0da', '#a3bcbc', '#6d8a90', '#446068'], cloud: ['#0b1a20', '#10262d', '#1a3a42', '#30606a'],
      fl: ['#10262e', '#17353d', '#265059', '#437a82', '#7fb0b0'], n: 0.85 })],
    [1, after('#3c5468', 0.55, {
      sky: ['#080b12', '#0a0f18', '#0e1520', '#131d2b', '#1a2838', '#243546', '#344656', '#525a62', '#8a7468', '#c49a76'],
      moon: ['#f6c39a', '#e5946e', '#bd6455', '#843f4c', '#532c42'], cloud: ['#141d2b', '#1d2939', '#3d3d49', '#8a6a62'],
      fl: ['#1b2838', '#263646', '#3e4c5a', '#74706f', '#c29a80'], n: 0.35 })]
  ];
  /* the joke, in daylight: the same place on a pale morning, all day long */
  var DAY: any = {
    sky: ['#efebe4', '#f0ebe5', '#f1ebe6', '#f2ebe7', '#f3ebe8', '#f4ebe8', '#f6ede8', '#f8efe6', '#fbf3e4', '#fff8e8'],
    moon: ['#ffffff', '#fdf3ee', '#f3e3ea', '#e6d3e2', '#d9c6da'],
    star: ['#cfc3d6', '#d8cede', '#bfa6e6', '#ddd6e0'], halo: '#e6dfe8', n: 0.8,
    cloud: ['#e4d9e6', '#efe6ee', '#faf5f6', '#ffffff'],
    fd: ['#e2d8e4', '#e0d5e3', '#ddd1e1', '#e8dfe8', '#ece4ec'], fl: ['#ddd1e1', '#e8dfe8', '#f1e9ee', '#f7f1f3', '#ffffff'], foot: ['#e2d8e4', '#e0d5e3'],
    hill: ['#d9d2dc', '#d6cfdb', '#dcd6e0', '#eae5ea'], keep: ['#c3b7cb', '#cfc4d5', '#dbd1df', '#f3ecf1'], win: ['#a98fc0', '#bba7cc'], flag: '#c25a74',
    water: ['#e6e0ea', '#ddd7e4', '#d6d0de'], wood: ['#d2d6d0', '#e2e5dc'], wood2: ['#c8cfc4', '#dbe0d2'], mist: ['#ebe5ea', '#f5f1f1'],
    ground: ['#d9dcc9', '#d3d7c2', '#cbd1b8', '#bcc5a6', '#a9b592', '#94a37e'], stone: ['#a9a3b0', '#bdb7c3', '#d0cbd5', '#e2dee5', '#f5f3f6'],
    iron: ['#6b6678', '#a9a3b4'], flower: '#ffffff', flame: ['#fff2cf', '#f8c46a', '#e09a4a'], lamp: ['#d8cfae', '#e6d9a8'], cat: ['#2a2634', '#3d374c', '#3d374c', '#7d758e'], fly: '#ffffff', secret: '#9A7424'
  };

  /* ── colour ─────────────────────────────────────────────────────── */
  function hex(r, g, b) { return '#' + (0x1000000 + (Math.round(r) << 16 | Math.round(g) << 8 | Math.round(b))).toString(16).slice(1); }
  function mix(a, b, f) {
    var p, q;
    if (a === b || f <= 0) return a;
    if (typeof a === 'number') return a + (b - a) * f;
    if (typeof a !== 'string') return a.map(function (v, i) { return mix(v, b[i], f); });
    if (f >= 1) return b;
    p = parseInt(a.slice(1), 16); q = parseInt(b.slice(1), 16);
    return hex((p >> 16) + ((q >> 16) - (p >> 16)) * f, (p >> 8 & 255) + ((q >> 8 & 255) - (p >> 8 & 255)) * f, (p & 255) + ((q & 255) - (p & 255)) * f);
  }
  /* an hour is the night with the air's hue laid over the land, tone for tone, and its own sky */
  function after(air, amount, own) {
    var o: any = {}, k, n = parseInt(air.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255, y = r * 0.3 + g * 0.59 + b * 0.11;
    function wash(c) {
      if (typeof c !== 'string') return c.map(wash);
      var v = parseInt(c.slice(1), 16), t = ((v >> 16) * 0.3 + (v >> 8 & 255) * 0.59 + (v & 255) * 0.11) / y;
      return mix(c, hex(Math.min(255, r * t), Math.min(255, g * t), Math.min(255, b * t)), amount);
    }
    for (k in NIGHT) o[k] = own[k] !== undefined ? own[k] : /^(star|halo|n|win|flame|lamp|fly|secret|flag)$/.test(k) ? NIGHT[k] : wash(NIGHT[k]);
    return o;
  }

  /* ── kit ────────────────────────────────────────────────────────── */
  var S = 3, w = 0, h = 0, W = 0, H = 0;          // art px size, viewport, art size
  var lit = false, moved = true, art: any = null, stars = [];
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
  /* Bakes paint with SLOT: the paint palette's shape, each colour replaced by its own number (#0000nn).
     plane() keeps those numbers; show() writes the hour's colours through them when the hour has moved. */
  var SLOT: any = {}, LUT = new Uint32Array(256), C: any = null, hourKey = '';
  function each(o, fn) { var k, i, id = 0; for (k in o) if (k !== 'sky' && k !== 'n') { if (typeof o[k] === 'string') fn(k, -1, ++id, o[k]); else for (i = 0; i < o[k].length; i++) fn(k, i, ++id, o[k][i]); } }
  function plane(c) {
    var k = c.getContext('2d'), o: any = { c: c, k: k, key: '' }, i, d;
    if (!k || !k.getImageData || !c.width) return o;
    o.im = k.getImageData(0, 0, c.width, c.height); d = o.out = new Uint32Array(o.im.data.buffer); o.ix = new Uint8Array(d.length);
    for (i = 0; i < d.length; i++) o.ix[i] = d[i] >>> 24 ? d[i] >> 16 & 255 : 0;
    return o;
  }
  function ink(o) {
    var i, a, b;
    if (o.key !== hourKey && o.ix) { a = o.ix; b = o.out; for (i = 0; i < b.length; i++) b[i] = LUT[a[i]]; o.k.putImageData(o.im, 0, 0); }
    o.key = hourKey;
    return o.c;
  }
  function show(o, x, y) { if (y < H && y + o.c.height > 0) ctx.drawImage(ink(o), x, y); }
  /* the moon's side of a thing takes the light, the other side loses it */
  function relight(P, right) {
    var o: any = {}, k, left = 1 - right, K = P.keep, L = P.hill;
    for (k in P) if (k !== 'fd' && k !== 'fl') o[k] = P[k];
    o.farR = mix(P.fd, P.fl, right); o.farL = mix(P.fd, P.fl, left);
    o.keep = [K[0], mix(K[1], K[2], left), mix(K[1], K[2], right), mix(K[1], K[3], right), mix(K[1], K[3], left)];
    o.hill = [L[0], L[1], L[2], mix(L[2], L[3], right), mix(L[2], L[3], left)];
    return o;
  }
  function setHour(p) {
    var key = (lit ? 'd' : 'n') + Math.round(p * 160), i, a, b, f, k, P: any = DAY;
    if (key === hourKey) return;
    hourKey = key;
    if (!lit) {
      for (i = 0; i < HOURS.length - 2 && p > HOURS[i + 1][0]; i++);
      a = HOURS[i]; b = HOURS[i + 1]; f = clamp((p - a[0]) / (b[0] - a[0]), 0, 1); P = {};
      for (k in NIGHT) P[k] = mix(a[1][k], b[1][k], f);
    }
    C = relight(P, clamp((moonAt(p).x / W - 0.24) / 0.36, 0, 1));
    each(C, function (n, j, id, c) { c = parseInt(c.slice(1), 16); LUT[id] = (0xff000000 | (c & 255) << 16 | (c & 0xff00) | c >> 16) >>> 0; });
  }
  each(relight(NIGHT, 1), function (n, j, id) { var c = '#' + (0x1000000 + id).toString(16).slice(1); if (j < 0) SLOT[n] = c; else (SLOT[n] = SLOT[n] || [])[j] = c; });

  /* ── where things are at a given hour ───────────────────────────── */
  var FALL = 0.26, TURN = 1.75;   /* the sky's rise over the page, in heights; and how far the stars wheel, in radians */
  function moonAt(p) { return { x: W * (0.4375 + 0.3625 * Math.cos(Math.PI * p)), y: H * (0.555 - 0.43 * Math.sin(Math.PI * p)), r: Math.round(H * 0.11) }; }
  function shoreAt(p) { return Math.round(H * (1.06 - 0.36 * p) * S) / S; }

  /* ── planes ─────────────────────────────────────────────────────── */
  /* the sky keeps tone x 16 instead of a slot: the moon's glow is added to it before the tone is cut into steps */
  function bakeSky() {
    var sw = W, sh = Math.ceil(H * (1 + FALL)) + 1, o: any = { c: mk(sw, sh), key: '' }, x, y, q, a, n, i = 0;
    o.k = o.c.getContext('2d'); if (!o.k || !o.k.createImageData) return o;
    o.im = o.k.createImageData(sw, sh); o.out = new Uint32Array(o.im.data.buffer); o.ix = new Uint8Array(sw * sh);
    for (y = 0; y < sh; y++) for (x = 0; x < sw; x++, i++) {
      /* black overhead, colour low; the tone steps break along drifting edges */
      q = Math.pow(y / H, 2.3) * 7.6 + (x / W) * 0.8 + (noise(x / 46, y / 9, 4) - 0.5) * 1.1;
      n = 1 - Math.abs(y - H * (0.06 + 0.4 * x / W) - (noise(x / 60, 2, 9) - 0.5) * H * 0.16) / (H * (0.12 + 0.12 * x / W));   /* the milky way */
      if (n > 0 && y < H * 0.85) { n *= Math.min(1, (0.85 - y / H) * 3); a = fbm(x / 44 + y / 70, y / 17 - x / 90, 21) + n * 0.3; q += (a > 0.92 ? 3 : a > 0.8 ? 2 : a > 0.68 ? 1 : 0) * (0.45 + 0.55 * x / W); }
      o.ix[i] = clamp(q, 0, 9.9) * 16;
    }
    return o;
  }
  var glow = null, gr = 0;
  function bakeGlow() {
    var x, y, d, i = 0; gr = Math.round(moonAt(0).r * 3.1); glow = new Uint8Array(4 * gr * gr);
    for (y = -gr; y < gr; y++) for (x = -gr; x < gr; x++, i++) { d = Math.hypot(x, y) / gr * 3.1 + (noise(x / 9 + 50, y / 9 + 50, 6) - 0.5) * 0.22; glow[i] = d < 1.3 ? 46 : d < 1.7 ? 32 : d < 2.3 ? 18 : d < 3 ? 8 : 0; }
  }
  function inkSky(o, mx, my) {
    var key = hourKey + '|' + mx + '|' + my, a = o.ix, b = o.out, sw = o.c.width, sh = o.c.height, T = new Uint32Array(256), i, c, x, y, g;
    if (key === o.key || !a) return o.c;
    o.key = key;
    for (i = 0; i < 256; i++) { c = parseInt(C.sky[Math.min(9, i >> 4)].slice(1), 16); T[i] = (0xff000000 | (c & 255) << 16 | (c & 0xff00) | c >> 16) >>> 0; }
    for (i = 0; i < b.length; i++) b[i] = T[a[i]];
    for (y = Math.max(0, my - gr); y < Math.min(sh, my + gr); y++) for (x = Math.max(0, mx - gr); x < Math.min(sw, mx + gr); x++) { g = glow[(y - my + gr) * gr * 2 + x - mx + gr]; if (g) { i = y * sw + x; b[i] = T[a[i] + g]; } }
    o.k.putImageData(o.im, 0, 0);
    return o.c;
  }
  function bakeMoon() {
    var R0 = moonAt(0).r, HOLES = [[-0.42, -0.36, 0.17], [0.2, -0.58, 0.11], [-0.6, 0.2, 0.13], [0.04, 0.14, 0.21], [-0.18, 0.62, 0.13], [0.46, -0.16, 0.1], [0.36, 0.46, 0.09], [-0.1, -0.24, 0.07], [-0.36, 0.42, 0.06]];
    return bake(R0 * 2, R0 * 2, function (x, y) {
      var u = (x + 0.5 - R0) / R0, v = (y + 0.5 - R0) / R0, i, q, a, e, f;
      if (u * u + v * v >= 1) return '';
      q = Math.hypot(u + 0.2, v + 0.13); a = q < 0.7 ? 0 : q < 0.9 ? 1 : q < 1.04 ? 2 : 3;
      if (fbm(u * 2.4 + 7, v * 2.4 + 3, 12) > 0.55) a++;   /* the seas */
      for (i = 0; i < HOLES.length; i++) { e = u - HOLES[i][0]; f = v - HOLES[i][1]; if (Math.hypot(e, f) < HOLES[i][2]) { a += e + f < -HOLES[i][2] * 0.5 ? 2 : 1; break; } if (Math.hypot(e, f) < HOLES[i][2] + 0.035 && e + f > 0) { a = Math.max(0, a - 1); break; } }
      return SLOT.moon[Math.min(4, a)];
    });
  }
  /* long torn streaks, lit along the edge that faces up */
  function bakeCloud(cw, ch, s) {
    function dens(x, y) { var u = x / cw * 2 - 1, v = y / ch * 2 - 1; return noise(x / 30, y / 6 + x / 80, s) * 0.72 + noise(x / 11, y / 3.2, s + 1) * 0.28 + 0.3 - Math.pow(Math.abs(u), 2.4) * 0.55 - v * v * 0.5; }
    return bake(cw, ch, function (x, y) { if (dens(x, y) < 0.5) return ''; return SLOT.cloud[dens(x, y - 1) < 0.5 ? 3 : dens(x, y - 3) < 0.5 ? 2 : dens(x + 2, y + 2) < 0.52 ? 0 : 1]; });
  }
  /* the far range: every peak has two sides, broken ribs and old snow. Low on the left, where the copy is */
  function bakeFar() {
    var PK = [[0.05, 0.19, 1.3], [0.17, 0.235, 1.35], [0.3, 0.28, 1.2], [0.42, 0.15, 1.1], [0.52, 0.2, 1.0], [0.605, 0.03, 0.98], [0.7, 0.12, 1.0], [0.79, 0.09, 0.92], [0.9, 0.0, 1.0], [1.01, 0.09, 1.0]];
    return bake(W, Math.ceil(H * 0.42), function (x, y) {
      var i, p, X, Y, dy, dx, half, ridge, t, best = null, k = -1, snow, side;
      for (i = 0; i < PK.length; i++) {
        p = PK[i]; X = p[0] * W; Y = p[1] * H; dy = y - Y; if (dy < 0) continue;
        half = dy * p[2] * (0.78 + 0.44 * noise(dy / 9, i, 31)) + (noise(dy / 3, i, 32) - 0.5) * 4;
        dx = x - X; if (Math.abs(dx) > half) continue;
        t = dy - Math.abs(dx) / p[2]; if (best === null || t < best) { best = t; k = i; }   /* the nearest slope wins */
      }
      if (k < 0) return '';
      p = PK[k]; X = p[0] * W; Y = p[1] * H; dy = y - Y; dx = x - X;
      if (y > H * (0.27 + 0.05 * noise(x / 24, 3, 37))) return SLOT.foot[noise((x + y) / 9, y / 12, 38) > 0.55 ? 1 : 0];   /* the foot of the range sinks into haze */
      ridge = (noise(dy / 11, k, 33) - 0.42) * dy * 0.62 + (hs(k, 1, 40) - 0.5) * dy * 0.5 + (noise(dy / 3, k, 41) - 0.5) * Math.min(6, dy * 0.4);
      side = dx > ridge ? SLOT.farR : SLOT.farL;
      t = noise((x + (dx > ridge ? 0.7 : -0.8) * y) / 7, (y - (dx > ridge ? 0.4 : -0.4) * x) / 15, 34 + k) > 0.56 ? 1 : 0;
      snow = dy < H * 0.05 + noise(x / 4, k, 35) * H * 0.07;
      return side[best < 1.6 ? (snow ? 4 : 2) : snow ? 3 : t];
    });
  }
  /* the castle on its hill, at the edge of the lake. SHORE is the waterline, in heights from the top of this plane */
  var SHORE = 0.3, WINDOWS = [[0, -36, 9], [0, -26, 0.74], [-18, -21, 0.6], [17, -25, 0.66], [17, -17, 0.86], [-29, -9, 0.5], [30, -12, 9], [-14, -7, 0.7], [-20, -3, 0.56], [9, -7, 0.8], [20, -4, 0.62]];
  function bakeKeep() {
    var ch = Math.round(H * SHORE), c = mk(W, ch), k = c.getContext('2d'), x, y, i, o = Math.round(W * 0.8), T = Math.round(H * 0.2), K = SLOT.keep, Q = SLOT.hill;
    if (!k || !k.createImageData) return c;
    k.drawImage(bake(W, ch, function (a, b) {
      var e = (a - o) / (W * 0.2), top = T + e * e * H * 0.085 + (noise(a / 24, 1, 51) - 0.5) * 9 + noise(a / 6, 2, 52) * 3, n;
      if (Math.abs(e) > 0.4) top = Math.min(top, ch - 3 - noise(a / 17, 4, 54) * 7 - ((a * 7 + (a >> 2) * 3) % 5));   /* the far bank: a low line of trees */
      if (b < top) return '';
      if (b < top + 1 && Math.abs(e) <= 0.62) return Q[a > o ? 3 : 4];
      n = Math.abs(e) > 0.62 && b > ch - 9 ? 0 : noise((a + b) / 13, b / 6, 53); return Q[n > 0.66 ? 2 : n > 0.4 ? 1 : 0];
    }), 0, 0);
    function tower(x0, wd, top, base, roof) {
      var r;
      F(k, x0, top, wd, base - top, K[1]); F(k, x0 + Math.ceil(wd * 0.62), top, Math.floor(wd * 0.38), base - top, K[2]); F(k, x0 + wd - 1, top, 1, base - top, K[3]); F(k, x0, top, 1, base - top, K[4]);
      F(k, x0 - 1, top, wd + 2, 3, K[1]); F(k, x0 + (wd >> 1), top, Math.ceil(wd / 2) + 1, 1, K[3]); F(k, x0 - 1, top, wd >> 1, 1, K[4]); F(k, x0, top + 3, wd, 1, K[0]);
      if (!roof) { for (i = -1; i < wd + 1; i += 3) F(k, x0 + i, top - 2, 2, 2, i > wd / 2 ? K[3] : K[4]); return; }
      for (i = 0; i < roof; i++) { r = Math.pow(i / roof, 1.25) * (wd / 2 + 2); F(k, Math.round(x0 + wd / 2 - r), top - roof + i, Math.max(1, Math.round(r * 2)), 1, K[0]); F(k, Math.round(x0 + wd / 2 + r * 0.35), top - roof + i, Math.max(1, Math.round(r * 0.65)), 1, K[2]); }
      F(k, Math.round(x0 + wd / 2), top - roof - 4, 1, 5, K[3]); F(k, Math.round(x0 + wd / 2) - 3, top - roof - 4, 3, 2, SLOT.flag);
    }
    y = T + 4;
    tower(o - 5, 11, y - 42, y, 22); tower(o - 21, 8, y - 28, y + 2, 15); tower(o + 13, 9, y - 32, y + 2, 17); tower(o - 32, 7, y - 15, y + 5, 0); tower(o + 26, 8, y - 18, y + 5, 10);
    F(k, o - 26, y - 11, 53, 15, K[1]); F(k, o + 8, y - 11, 19, 15, K[2]); F(k, o - 26, y - 11, 26, 1, K[4]); F(k, o, y - 11, 27, 1, K[3]); for (x = o - 25; x < o + 26; x += 4) F(k, x, y - 13, 2, 2, x > o ? K[3] : K[4]);
    F(k, o - 2, y - 5, 6, 9, K[0]); F(k, o - 1, y - 6, 4, 1, K[0]);
    return c;
  }
  /* pines: tiers that flare and step back in, one lit edge toward the moon. They thin out where the lake should show */
  function bakeWood(col, seed, n, size, mist) {
    var ch = Math.ceil(H * 0.3), c = mk(W, ch), k = c.getContext('2d'), i, j, x, y, hh, r, base = Math.round(size * 1.9), M;
    if (!k || !k.createImageData) return c;
    function gap(a, at, wd) { a = (a / W - at) / wd; return Math.max(0, 1 - a * a); }
    function top(a) { return base + Math.round((noise(a / 38, seed, 61) - 0.5) * size * 0.9 + size * (gap(a, 0.79, 0.17) * 1.1 + gap(a, 0.09, 0.13) * 0.8)); }
    for (x = 0; x < W; x++) F(k, x, top(x) - Math.round(size * 0.25 + noise(x / 5, seed, 62) * size * 0.3), 1, ch, col[0]);
    for (i = 0; i < n; i++) {
      x = Math.round((i + hs(i, seed, 63) * 0.8) * W / n); hh = Math.round(size * (0.7 + hs(i, seed, 64) * 0.75) * (1 - gap(x, 0.79, 0.15) * 0.45)); y = top(clamp(x, 0, W)) + 3;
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
  function bakeLedge() {
    var C = SLOT, ch = 40 + Math.ceil(H * 0.08), c = mk(W, ch), k = c.getContext('2d'), x, y, i, t, q, G = C.ground, Q = C.stone, L = GX + 58;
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
  function bakeCat(rows) {
    var C = SLOT;
    function on(x, y) { return y >= 0 && y < rows.length && (rows[y][x] || '.') !== '.'; }
    return bake(rows[0].length, rows.length, function (x, y) {
      if (!on(x, y)) return '';
      return C.cat[rows[y][x] === 'k' ? 1 : !on(x + 1, y) ? 3 : !on(x - 1, y) || !on(x, y - 1) ? 2 : 0];
    });
  }

  function bakeAll() {
    var z = Math.round(H * 0.075);
    bakeGlow();
    art = { sky: bakeSky(), moon: plane(bakeMoon()), clouds: [plane(bakeCloud(Math.round(W * 0.42), 30, 3)), plane(bakeCloud(Math.round(W * 0.3), 22, 8)), plane(bakeCloud(Math.round(W * 0.5), 26, 14))], far: plane(bakeFar()), keep: plane(bakeKeep()),
      wood: plane(bakeWood(SLOT.wood, 3, Math.round(W / 9), z, SLOT.mist)), wood2: plane(bakeWood(SLOT.wood2, 7, Math.round(W / 15), Math.round(z * 1.5), null)), ledge: plane(bakeLedge()), body: plane(bakeCat(BODY)), head: plane(bakeCat(HEAD)), flick: plane(bakeCat(FLICK)) };
  }

  /* ── stars: kept as angle and distance from the pole, so the whole sky turns ── */
  function scatter() {
    var far = Math.hypot(W * 0.64, H * 1.1), n = Math.round(Math.PI * far * far / 760), i, r;
    stars = [];
    for (i = 0; i < n; i++) {
      r = hs(i, 3, 35);
      stars.push({ a: hs(i, 1, 31) * 6.2832, d: Math.sqrt(hs(i, 2, 33)) * far, big: r > 0.91, ci: r > 0.91 ? (hs(i, 7, 39) < 0.45 ? 0 : hs(i, 7, 39) < 0.75 ? 1 : 2) : r < 0.16 ? 2 : r < 0.42 ? 1 : r < 0.55 ? 0 : 3, tw: hs(i, 4, 36) < 0.4 ? 1800 + hs(i, 5, 37) * 2600 : 0, ph: hs(i, 6, 38) * 4000, u: hs(i, 8, 40) });
    }
  }

  /* ── the secret ─────────────────────────────────────────────────── */
  var secretDocX = 0, secretDocY = 0, secretReady = false;
  var small = mk(1, 1), sctx = small.getContext('2d');
  NEU.stars = {
    canvas: small,    // the same picture at one px per art px: the glass refracts it
    version: 0,       // bumped on every repaint; scene.js watches this
    moving: false,    // the camera is still gliding after the scroll
    fit: { u: 1, v: 1 },   // the share of the canvas that is on screen
    film: film,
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
    if (reduce) return 0;   /* no scroll-linked drift: it stays dusk */
    var d = document.documentElement, room = (d ? d.scrollHeight : 0) - h;
    return room > 0 ? clamp((window.scrollY || window.pageYOffset || 0) / room, 0, 1) : 0;
  }
  /* every plane lands on a whole SCREEN px */
  function R(v) { return Math.round(v * S) / S; }
  function drawStars(p, dy, m, now) {
    var ox = W * 0.36, oy = H * 0.2 + dy, i, j, s, a, x, y, dx, ddy, near, on, arc = reduce ? 0 : clamp(camV * 0.13, -0.055, 0.055) * TURN, steps;
    for (i = 0; i < stars.length; i++) {
      s = stars[i]; if (s.u > C.n) continue;
      a = s.a - TURN * p; x = ox + Math.cos(a) * s.d; y = oy + Math.sin(a) * s.d;
      if (x < -3 || x > W + 3 || y < -3 || y > H) continue;
      if (Math.hypot(x - m.x, y - m.y) < m.r * (s.big ? 1.5 : 2)) continue;   /* the moon drowns them */
      /* a long exposure: while the page moves, the brighter ones leave their arc behind */
      steps = s.ci < 3 ? Math.floor(Math.abs(arc) * s.d) : 0;
      for (j = steps; j > 0; j--) F(ctx, R(ox + Math.cos(a + arc * j / steps) * s.d), R(oy + Math.sin(a + arc * j / steps) * s.d), 1, 1, j > steps * 0.45 ? C.halo : C.star[3]);
      x = R(x); y = R(y);
      dx = x - px / S; ddy = y - py / S; near = !reduce && dx * dx + ddy * ddy < GLOW_R2; on = !s.tw || reduce || Math.floor((now + s.ph) / s.tw) % 2 === 0;
      if (!on && !near) { if (s.big) F(ctx, x, y, 1, 1, C.star[3]); continue; }
      if (s.big || near) { F(ctx, x - 1, y, 3, 1, C.halo); F(ctx, x, y - 1, 1, 3, C.halo); if (s.big && s.ci === 0) { F(ctx, x - 2, y, 5, 1, C.halo); F(ctx, x, y - 2, 1, 5, C.halo); } }
      F(ctx, x, y, 1, 1, C.star[near ? Math.min(s.ci, 2) : s.ci]);
    }
  }
  /* The lake is the picture above the waterline, turned over a row at a time. Each row slides a little,
     more the nearer it is, and the water's own tone closes over it. */
  var pools = {};
  function drawLake(top, m, now) {
    var n = Math.ceil(H * 0.96 - top), i, x, u, wd, tick = Math.floor(now / 260), pool = pools[S] = pools[S] || mk(1, 1), pctx = pool.getContext('2d'), canvas = ctx.canvas;
    if (n < 1 || !pctx || !canvas) return;
    n = Math.min(n, Math.floor(top));
    if (pool.width !== (W + 12) * S || pool.height < n * S) { pool.width = (W + 12) * S; pool.height = Math.ceil(H * 0.34) * S; }
    pctx.drawImage(canvas, 0, (top - n) * S, S, n * S, 0, 0, 6 * S, n * S); pctx.drawImage(canvas, (W - 1) * S, (top - n) * S, S, n * S, (W + 6) * S, 0, 6 * S, n * S);
    pctx.drawImage(canvas, 0, (top - n) * S, W * S, n * S, 6 * S, 0, W * S, n * S);
    for (i = 0; i < n; i++) {
      u = Math.round(Math.sin(i * 1.9 - now / 620) * Math.min(2.6, 0.35 + i * 0.05) + Math.sin(i * 0.37 + now / 1500) * Math.min(1.6, i * 0.04));
      ctx.globalAlpha = 1; ctx.drawImage(pool, (6 + u) * S, (n - 1 - i) * S, W * S, S, 0, top + i, W, 1);
      ctx.globalAlpha = Math.min(0.66, 0.3 + i / H * 1.5); F(ctx, 0, top + i, W, 1, C.water[i < H * 0.08 ? 0 : i < H * 0.18 ? 1 : 2]);
    }
    ctx.globalAlpha = 1;
    F(ctx, 0, top, W, 1, C.mist[1]);
    /* the moon's road: broken dashes under it, wider toward us */
    if (m.y < top) for (i = 1; i < n; i += 1 + (i > 14 ? 1 : 0)) {
      if (hs(i, tick + (i & 3), 91) < 0.34) continue;
      wd = 2 + Math.round(hs(i, tick, 92) * (3 + i * 0.32)); x = Math.round(m.x - wd / 2 + (hs(i, tick, 93) - 0.5) * (3 + i * 0.55));
      F(ctx, x, top + i, wd, 1, C.moon[hs(i, tick, 94) > 0.6 ? 1 : i < 12 ? 2 : 3]);
    }
    for (i = 3; i < n; i += 5) { x = hs(i, Math.floor(now / 2600 + hs(i, 1, 96) * 9), 95) * W; F(ctx, Math.round(x), top + i, 3 + i * 0.2 | 0, 1, C.mist[1]); }
  }
  /* One small thing at a time, seconds apart: that is what makes a cat calm.
     Scrolling comes first (it follows the page with its eyes), then the pointer; left alone, it watches the moon. */
  function drawCat(A, x, y, now, m) {
    var t = Math.floor(now / 90) * 90, beat = t % 13000, hx = 0, hy = 0, lid = 0, k, u, stir = Math.abs(camV) > 0.02;
    if (reduce) t = beat = 0;
    else if (stir) hy = camV > 0 ? 1 : -1;
    else if (px >= 0 && Math.abs(px / S - x - 7) > 9 && Math.abs(px / S - x) < W * 0.3) hx = px / S > x + 7 ? 1 : -1;
    else if (beat > 8200 && beat < 9900) hx = 0;
    else hx = m.x > x + W * 0.1 ? 1 : m.x < x - W * 0.1 ? -1 : 0;
    if (!stir) { u = beat % 4700; lid = u > 4320 ? u < 4410 || u >= 4590 ? 1 : 2 : 0; if (beat > 11600 && beat < 12700) lid = beat < 11780 || beat > 12500 ? 1 : 2; }
    /* the tail hangs down the stone; each bone lags the one above it */
    for (k = 0; k < 11; k++) {
      u = x + 1 + Math.round([0, -1, -1, -2, -2, -2, -2, -1, -1, 0, 1][k] * 0.8 + Math.sin(t / (stir ? 240 : 620) - k * 0.38) * Math.pow(k / 10, 1.4) * (stir ? 3 : 2.2));
      F(ctx, u, y + 7 + k, k > 8 ? 1 : 2, 1, C.cat[0]); F(ctx, u - 1, y + 7 + k, 1, 1, C.cat[2]);
      if (k === 10) F(ctx, u, y + 7 + k, 1, 1, C.cat[3]);
    }
    show(A.body, x, y);
    show(beat > 5900 && beat < 6350 && (beat / 90 & 1) && !stir ? A.flick : A.head, x + 3 + hx, y - 7 + hy);
    for (k = 0; k < 2; k++) {
      u = x + 5 + k * 3 + hx;
      if (lid === 2) { F(ctx, u, y - 2 + hy, 2, 1, C.cat[2]); continue; }
      F(ctx, u, y - (lid ? 2 : 3) + hy, 2, lid ? 1 : 2, C.flame[1]);
      if (hx) F(ctx, u + (hx > 0 ? 1 : 0), y - (lid ? 2 : 3) + hy, 1, lid ? 1 : 2, C.cat[0]);
      else if (hy && !lid) F(ctx, u, y - (hy > 0 ? 2 : 3) + hy, 2, 1, C.cat[0]);
    }
  }
  /* a few bats round the keep at dusk; they go in as it gets late */
  function drawBats(p, x0, y0, now) {
    var i, a, x, y, up;
    for (i = 0; i < 6 && !reduce; i++) {
      if (p > 0.1 + i * 0.05) continue;
      a = now / (2600 + i * 310) + i * 1.7; x = Math.round(x0 + Math.cos(a) * (34 + i * 9) + Math.sin(a * 2.3) * 8); y = Math.round(y0 - 14 - i * 5 + Math.sin(a * 1.7) * 11); up = Math.floor(now / 130 + i * 3) % 3;
      F(ctx, x, y, 1, 2, C.keep[0]); F(ctx, x - 1, y, 3, 1, C.keep[0]);
      F(ctx, x - 3, y + (up === 0 ? -1 : up === 1 ? 0 : 1), 2, 1, C.keep[0]); F(ctx, x + 2, y + (up === 0 ? -1 : up === 1 ? 0 : 1), 2, 1, C.keep[0]);
    }
  }
  /* the whole scene at hour p, on whatever ctx and S are set */
  function compose(p, now) {
    var A = art, t = reduce ? 0 : now, i, x, y, g, sy = R(p * H * FALL), L, m = moonAt(p), shore = shoreAt(p), keepY = R(shore - H * SHORE), o = Math.round(W * 0.8), T = Math.round(H * 0.2) + 4;
    setHour(p);
    ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(inkSky(A.sky, Math.round(m.x), Math.round(m.y + sy)), 0, -sy);
    drawStars(p, -sy, m, t);
    show(A.moon, R(m.x - m.r), R(m.y - m.r));
    var CL = [[0.78, 0.6, 0.34], [0.3, 0.44, 0.2], [0.62, 0.74, 0.5]];   /* x, y, how much wind the hours bring */
    for (i = 0; i < 3; i++) { g = A.clouds[i]; show(g, R((CL[i][0] - p * CL[i][2]) * W - g.c.width / 2 + Math.sin(t / 47000 + i * 2) * 20), R((CL[i][1] - p * 0.28) * H)); }
    show(A.far, 0, R(H * (0.66 - p * 0.3)));
    drawBats(p, o, keepY + T - 34, t);
    show(A.keep, 0, keepY);
    y = keepY + T; F(ctx, o, y - 3, 2, 7, C.win[1]); F(ctx, o, y - 1, 2, 5, C.win[0]);
    for (i = 0; i < WINDOWS.length; i++) if (p < WINDOWS[i][2]) { F(ctx, o + WINDOWS[i][0], y + WINDOWS[i][1], 1, 2, C.win[0]); F(ctx, o + WINDOWS[i][0], y + WINDOWS[i][1] + 2, 1, 1, C.win[1]); }
    drawLake(shore, m, t);
    for (i = 0; i < 6; i++) if (p > 0.5 + i * 0.05) {   /* mist comes off the water in the small hours */
      x = (hs(i, 1, 97) * 1.5 * W + t / (90 + i * 25)) % (W * 1.5) - W * 0.3; y = R(shore + (hs(i, 2, 97) - 0.45) * H * 0.1); g = Math.round(W * (0.12 + hs(i, 3, 97) * 0.16));
      F(ctx, R(x), y, g, 1, C.mist[1]); F(ctx, R(x + g * 0.2), y + 1, Math.round(g * 0.9), 1, C.mist[0]);
    }
    show(A.wood, 0, R(H * (1.17 - p * 0.4)));
    show(A.wood2, 0, R(H * (1.25 - p * 0.46)));
    /* the ledge is the one thing that never moves: the page stands on it, and so does the cat */
    y = Math.round(H * 0.94) - 40;
    show(A.ledge, 0, y);
    drawCat(A, GX + 12, groundTop(GX + 18) + y - 25, now, m);
    L = GX + 58; g = groundTop(L) + y; i = Math.floor(t / 260) % 4;
    F(ctx, L - 7, g - 23, 3, 5, C.flame[1]); F(ctx, L - 6, g - 22 - (i === 1 ? 1 : 0), i === 2 ? 2 : 1, 3, C.flame[0]);
    for (i = 0; i < 6 && p < 0.9; i++) {   /* fireflies: seven seconds dark for every four lit */
      if (!reduce && (t / 1000 + i * 1.9) % 11 > 4) continue;
      x = Math.round(W * (0.44 + i * 0.09) + Math.sin(t / 2600 + i * 5) * 9); F(ctx, x, Math.round(y + 26 - i % 3 * 7 + Math.sin(t / 1700 + i * 3) * 5), 1, 1, C.fly);
    }
  }
  /* The same night in small: one art px to one px of k's canvas, at any hour. main.js plays it in the work list. */
  function film(k, p, now) {
    var c = ctx, z = S, v = camV, x = px;
    if (!W || !art) return;
    ctx = k; S = 1; camV = 0; px = -999;
    compose(p, now);
    ctx = c; S = z; camV = v; px = x;
  }
  function paint(now) {
    if (!W) return;
    moved = false;
    if (cam < 0 || reduce) cam = scrolled();
    compose(cam, now);
    if (secretReady) {
      ctx.globalAlpha = reduce || Math.floor(performance.now() / 2000) % 2 === 0 ? 1 : 0.35;
      F(ctx, Math.round((secretDocX - (window.scrollX || window.pageXOffset || 0)) / S), Math.round((secretDocY - (window.scrollY || window.pageYOffset || 0)) / S), 1, 1, C.secret);
      ctx.globalAlpha = 1;
    }
    if (sctx && !(NEU.heroT < 0.02)) { sctx.imageSmoothingEnabled = false; sctx.drawImage(canvas, 0, 0, W, H); }
    NEU.stars.version++; NEU.stars.moving = !!camV;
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
    cam = -1; camTo = scrolled(); hourKey = ''; bakeAll(); scatter(); layoutSecret(); paint(performance.now());
  }
  addEventListener('resize', resize, { passive: true });
  addEventListener('scroll', function () { layoutSecret(); camTo = scrolled(); moved = true; }, { passive: true });
  resize();
  dbgLog('landing', 'stars mount ' + W + 'x' + H);
  requestAnimationFrame(tick);
})();
