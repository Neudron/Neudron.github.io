/* ═══════════════════════════════════════════════════════════════════
   neu — black sky, stars all over, and what waits at the foot of the page.

   The sky is flat --page with square stars, five screen px each, that blink
   between two brightnesses: a hard step reads as 16-bit, a fade as modern.
   Neither they nor the moon move with the scroll: a whole sky sliding or
   turning behind the text is what makes people seasick. Stars only light up
   round the pointer. What does move is the cat (cat.js).

   The footer (a strip of turf, two graves, a lamp) is not there until the
   page has been read to the end. sans.js marks the body with is-foot when it
   has; the ground comes up, then the lamp catches. It goes down again the
   same way. That strip is on an art grid of S x S screen px.

   The canvas is FIXED and viewport-sized. A document-height layer once
   changed which element owned the page's scroll box and broke scrolling.

   Published on NEU.stars: scene.js uses it as the glass's backdrop, cat.js
   for the palette, the ground and the stars.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var NEU = window.NEU = window.NEU || {};
  var reduce = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) { reduce = r; moved = true; if (reduce) paint(performance.now()); });

  function dbgLog(kind, msg) {
    try { var d = (NEU as any).debugger || (NEU.settings && NEU.settings.debug); if (d && d.log) d.log(kind, msg); } catch (e) {}
  }

  var canvas = document.getElementById('starCanvas') as HTMLCanvasElement;
  if (!canvas) return;
  var ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  /* Bone dominates, blood is a rare accent: a colour's share is how often it is listed.
     The two lists line up, so a star keeps its place in them when the light changes. */
  var NIGHT: any = {
    page: '#08080B', star: ['#EDE7DE', '#EDE7DE', '#EDE7DE', '#EDE7DE', '#EDE7DE', '#C9C3D6', '#C9C3D6', '#C9C3D6', '#B892FF', '#B892FF', '#FFF2CF', '#8C2F4A'],
    moon: ['#EDE7DE', '#C9C3D6', '#8A8598', '#4B4759'],
    ground: ['#08080b', '#0c0c10', '#131318', '#1f1f27', '#34333f', '#55535f'], stone: ['#0d0d12', '#1c1c23', '#302f39', '#4b4955', '#7a7783'],
    iron: ['#0a0a0e', '#45434f'], flower: '#c9c3d6', flame: ['#fff2cf', '#f8b04a', '#c25a2a'], lamp: ['#3a2a24', '#6e4632'], cat: ['#0e0d13', '#24222c', '#57546a', '#c9c3d6'], fly: '#ffe9a8', secret: '#FFF2CF'
  };
  var DAY: any = {
    page: '#EFEBE4', star: ['#3A3550', '#3A3550', '#3A3550', '#3A3550', '#3A3550', '#4A4560', '#4A4560', '#4A4560', '#5E33BE', '#5E33BE', '#6B5A3A', '#8C2F4A'],
    moon: ['#D8D1C6', '#C9C1B5', '#B7AEA2', '#7A7168'],
    ground: ['#e3ded4', '#dcd6ca', '#d0c9bc', '#bdb5a6', '#a39b8b', '#8a8272'], stone: ['#a9a3b0', '#bdb7c3', '#d0cbd5', '#e2dee5', '#f5f3f6'],
    iron: ['#6b6678', '#a9a3b4'], flower: '#ffffff', flame: ['#fff2cf', '#f8c46a', '#e09a4a'], lamp: ['#d8cfae', '#e6d9a8'], cat: ['#2a2634', '#3d374c', '#3d374c', '#7d758e'], fly: '#ffffff', secret: '#9A7424'
  };

  /* ── kit ────────────────────────────────────────────────────────── */
  var STAR = 5;                                   // a star's side in screen px
  var S = 3, w = 0, h = 0, W = 0, H = 0;          // the footer's art px, the viewport, the viewport in art px
  var lit = false, moved = true, art: any = {}, stars = [];
  var px = -999, py = -999, GLOW_R2 = 110 * 110;  // the pointer lights the stars round it
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hs(x, y, s) { var n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
  function noise(x, y, s) {
    var i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = hs(i, j, s), b = hs(i + 1, j, s), c = hs(i, j + 1, s), d = hs(i + 1, j + 1, s);
    f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
    return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
  }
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

  /* the ledge the page stands on: turf, two graves, a bit of fence, a lamp */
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

  /* the moon: a flat disc, five holes, a shadow down one side. It hangs still, and the cat sleeps on it.
     The sword goes in from the left (sans.js): IN points from its rim to its middle there. CRACKS are lines in
     art px, [how far in, how far across], more of them each time it is hurt; the gash is where the blade was. */
  var MR = 20, HOLES = [[-7.5, -6, 4], [6, -9, 2.5], [3, 4.5, 4.7], [-9, 7.5, 2.6], [11, 1.5, 2.2]];
  var IN = [0.9, 0.436], cracked = 0, tugX = 0, tugY = 0, chips = [];
  var moonDocY: number | null = null;
  var CRACKS = [[[0, 0, 5, 3], [5, 3, 9, 2], [0, 0, 4, -4], [4, -4, 5, -8]], [[9, 2, 14, 5], [5, -8, 10, -11], [4, -4, 9, -5]], [[5, 3, 7, 9], [7, 9, 12, 12], [14, 5, 18, 3], [9, -5, 13, -3]]];
  function MX() { return Math.round(W * 0.87); }
  function MY() { return Math.round(H * 0.35); }
  function moonYpx() { return (moonDocY === null ? MY() * S : moonDocY - (window.scrollY || window.pageYOffset || 0)) + tugY; }
  function onCrack(a, b, n) {
    var i, j, q, dx, dy, t;
    if (n && a < 6 && Math.abs(b) < 2.4 - a * 0.35) return true;
    for (i = 0; i < n; i++) for (j = 0; j < CRACKS[i].length; j++) {
      q = CRACKS[i][j]; dx = q[2] - q[0]; dy = q[3] - q[1]; t = clamp(((a - q[0]) * dx + (b - q[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      if (Math.hypot(a - q[0] - dx * t, b - q[1] - dy * t) < 0.62) return true;
    }
    return false;
  }
  function bakeMoon(C, n) {
    return bake(MR * 2, MR * 2, function (x, y) {
      var u = x + 0.5 - MR, v = y + 0.5 - MR, i;
      if (Math.hypot(u, v) >= MR) return '';
      if (n && onCrack(u * IN[0] + v * IN[1] + MR, v * IN[0] - u * IN[1], n)) return C.moon[3];
      if (Math.hypot(u + 6, v + 4.5) >= MR + 2.5) return C.moon[2];
      for (i = 0; i < HOLES.length; i++) if (Math.hypot(u - HOLES[i][0], v - HOLES[i][1]) < HOLES[i][2]) return C.moon[1];
      return C.moon[0];
    });
  }

  function theme() {
    var key = lit ? 'day' : 'night', C: any = lit ? DAY : NIGHT;
    if (!art[key]) art[key] = { C: C, moon: [], ledge: bakeLedge(C), unlit: bakeLedge(Object.assign({}, C, { lamp: [C.ground[4], C.ground[4]] })) };
    if (!art[key].moon[cracked]) art[key].moon[cracked] = bakeMoon(C, cracked);
    return art[key];
  }
  /* ── stars ──────────────────────────────────────────────────────── */
  var DENSITY = 0.00006, GIFTS = 24;   /* stars per square px; how many of the cat's the sky keeps */
  var own = 0, gifts = 0, flights = [];   /* the sky's own stars come first in the list, then the cat's; some of those are still on their way up */
  /* Plain random spots clump. This takes the emptiest of twelve: far from every other star and off the moon.
     Distances wrap round the edges, or the edges would fill up first. */
  function star(i, gift) {
    var c, j, x, y, a, b, d, q, best = -1e9, sx = 0, sy = 0;
    for (c = 0; c < 12; c++) {
      x = Math.floor(hs(i, c, 31) * w / STAR) * STAR; y = Math.floor(hs(i, c, 33) * h * (gift ? 0.8 : 1) / STAR) * STAR;
      d = Math.hypot(x - MX() * S, y - MY() * S) - MR * S;
      for (j = 0; j < stars.length; j++) { a = Math.abs(x - stars[j].x); b = Math.abs(y - stars[j].y); q = Math.hypot(Math.min(a, w - a), Math.min(b, h - b)); if (q < d) d = q; }
      if (d > best) { best = d; sx = x; sy = y; }
    }
    return { x: sx, y: sy, ci: gift ? 10 : Math.floor(hs(i, 3, 35) * 12), base: gift ? 1 : 0.5 + hs(i, 4, 36) * 0.5, tw: hs(i, 5, 37) < 0.7 ? 2000 + hs(i, 6, 38) * 2000 : 0, ph: hs(i, 7, 39) * 4000 };
  }
  function scatter() {
    var i;
    stars = []; flights = []; own = Math.round(w * h * DENSITY);
    for (i = 0; i < own + gifts; i++) stars.push(star(i, i >= own));
  }
  var given = 0;
  function gift(x, y) {
    if (gifts === GIFTS) stars.splice(own, 1); else gifts++;
    var s = star(1000 + given++, true);
    s.base = 0; stars.push(s); flights.push([x, y, s, performance.now()]);
  }

  /* ── the secret ─────────────────────────────────────────────────── */
  var secretDocX = 0, secretDocY = 0, secretReady = false;
  var small = mk(1, 1), sctx = small.getContext('2d');
  NEU.stars = {
    canvas: small,    // the same picture at one px per star px: the glass refracts it
    version: 0,       // bumped on every repaint; scene.js watches this
    fit: { u: 1, v: 1 },   // the share of the canvas that is on screen
    layoutSecret: layoutSecret,
    setLit: function (on) { lit = !!on; moved = true; paint(performance.now()); },
    /* for cat.js */
    bake: bake, skin: function () { return lit ? DAY : NIGHT; }, scale: function () { return S; }, moon: function () { return { x: MX() * S + tugX, y: moonYpx(), r: MR * S }; },
    setMoonDocY: function (docY: number | null) { moonDocY = docY; moved = true; },
    /* for sans.js: the sword in the moon. jolts counts the knocks, so the cat can wake up. */
    into: IN, jolts: 0,
    tug: function (x, y) { x = Math.round(x / S) * S; y = Math.round(y / S) * S; if (x !== tugX || y !== tugY) { tugX = x; tugY = y; moved = true; } },
    crack: function (n) { if (n > cracked) { cracked = Math.min(3, n); moved = true; } NEU.stars.jolts++; },
    chip: function (x, y, n, power) {   /* n bits of moon thrown out of the hole at x, y */
      var i, a;
      for (i = 0; i < n && !reduce; i++) { a = (Math.random() - 0.5) * 2.2; chips.push({ x: x, y: y, vx: (-IN[0] + IN[1] * a) * power * (0.4 + Math.random()), vy: (-IN[1] - IN[0] * a) * power * (0.4 + Math.random()) - 60, s: S * (Math.random() < 0.3 ? 2 : 1), t: performance.now(), c: i % 3 }); }
    },
    foot: function () { var g = groundTop(GX + 18) + footY(); return { x: (GX + 18) * S, stone: (g - 15) * S, ground: g * S, up: lift > 0.98 }; },
    gift: gift,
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
    if (e.clientX >= x - 4 && e.clientX < x + STAR + 4 && e.clientY >= y - 4 && e.clientY < y + STAR + 4) NEU.stars.onSecret();
  });
  function layoutSecret() {
    var sans = document.getElementById('sans');
    if (!sans || sans.hidden) { secretReady = false; secretBtn.hidden = true; return; }   /* it is tucked behind his sleeve: no Sans, no star */
    var r = sans.getBoundingClientRect();
    secretDocX = Math.round(r.left + (window.scrollX || window.pageXOffset || 0) - 17);
    secretDocY = Math.round(r.top + (window.scrollY || window.pageYOffset || 0) + 12);
    secretReady = true; moved = true;
    secretBtn.hidden = false;
    secretBtn.style.left = (secretDocX - 13) + 'px';
    secretBtn.style.top = (secretDocY - 13) + 'px';
  }

  /* ── painting ───────────────────────────────────────────────────── */
  function drawSky(A, now) {
    var C = A.C;
    var i, j, s, x, y, near, b, q;
    ctx.globalAlpha = 1; F(ctx, 0, 0, w, h, C.page);
    for (i = 0; i < stars.length; i++) {
      s = stars[i]; x = s.x; y = s.y; if (!s.base) continue;   /* still on its way up */
      near = !reduce && (x - px) * (x - px) + (y - py) * (y - py) < GLOW_R2;
      b = near ? Math.min(1, s.base + 0.35) : !s.tw || reduce || Math.floor((now + s.ph) / s.tw) % 2 === 0 ? s.base : s.base * 0.3;
      if (near) { ctx.globalAlpha = 0.45 * b; F(ctx, x - STAR, y, STAR * 3, STAR, C.star[s.ci]); F(ctx, x, y - STAR, STAR, STAR * 3, C.star[s.ci]); }
      ctx.globalAlpha = b; F(ctx, x, y, STAR, STAR, C.star[s.ci]);
    }
    ctx.globalAlpha = 1; ctx.drawImage(A.moon[cracked], (MX() - MR) * S + tugX, Math.round((moonYpx() - MR * S) / S) * S, MR * 2 * S, MR * 2 * S);
    for (i = chips.length - 1; i >= 0; i--) {
      s = chips[i]; q = (performance.now() - s.t) / 1000;
      if (q > 0.9) { chips.splice(i, 1); continue; }
      F(ctx, Math.round((s.x + s.vx * q) / S) * S, Math.round((s.y + s.vy * q + 520 * q * q) / S) * S, s.s, s.s, C.moon[s.c]);
    }
    for (i = flights.length - 1; i >= 0; i--) {   /* up, slowing, with a two-step tail; then it is a star like the others */
      s = flights[i]; b = reduce ? 1 : (now - s[3]) / 1100; x = s[2].x; y = s[2].y;
      if (b >= 1) { s[2].base = 1; flights.splice(i, 1); continue; }
      for (j = 2; j >= 0; j--) { q = clamp(b - j * 0.035, 0, 1); q = 1 - Math.pow(1 - q, 3); ctx.globalAlpha = j ? 0.5 / j : 1; F(ctx, Math.round((s[0] + (x - s[0]) * q + Math.sin(q * 9) * 10 * (1 - q)) / STAR) * STAR, Math.round((s[1] + (y - s[1]) * q) / STAR) * STAR, STAR, STAR, C.star[10]); }
      ctx.globalAlpha = 1;
    }
  }
  /* The footer. lift runs 0 to 1: the ground is up at .55, then the lamp catches. */
  var lift = 0;
  function footY() { return Math.round(H * 0.94) - 40 + Math.round(Math.pow(1 - clamp(lift / 0.55, 0, 1), 3) * H * 0.2); }
  function drawFoot(A, now) {
    var C = A.C, t = reduce ? 0 : now, e, y = footY(), i, x, g, L = GX + 58, on;
    on = lift > 0.98 || lift > 0.88 && lift < 0.92;
    ctx.drawImage(on ? A.ledge : A.unlit, 0, y);
    for (i = 0; i < W / 14; i++) {   /* wind: one gust walks along the grass */
      x = Math.round((i + hs(i, 1, 81)) * 14); g = groundTop(x) + y; e = Math.round(Math.max(0, Math.sin(t / 1300 - x / 60)) * 2);
      F(ctx, x, g - 3, 1, 3, C.ground[4]); F(ctx, x + (e > 0 ? 1 : 0), g - 5, 1, 2, C.ground[4]); F(ctx, x + e, g - 6, 1, 1, C.ground[5]);
    }
    g = groundTop(L) + y; i = Math.floor(t / 260) % 4;
    if (!on) { F(ctx, L - 8, g - 24, 5, 6, C.iron[0]); return; }
    F(ctx, L - 7, g - 23, 3, 5, C.flame[1]); F(ctx, L - 6, g - 22 - (i === 1 ? 1 : 0), i === 2 ? 2 : 1, 3, C.flame[0]);
    F(ctx, GX + 42, groundTop(GX + 37) + y - 9 - (i & 1), 1, 1, C.flame[0]);   /* the candle by the other grave */
    if (!reduce) { F(ctx, Math.round(L - 6 + Math.cos(t / 420) * 7 + Math.sin(t / 170) * 2), Math.round(g - 22 + Math.sin(t / 310) * 6), Math.floor(t / 90) & 1 ? 2 : 1, 1, C.flower); }   /* a moth */
    for (i = 0; i < 6; i++) {   /* fireflies: seven seconds dark for every four lit */
      if (!reduce && (t / 1000 + i * 1.9) % 11 > 4) continue;
      x = Math.round(W * (0.1 + i * 0.14) + Math.sin(t / 2600 + i * 5) * 9); F(ctx, x, Math.round(y + 26 - i % 3 * 7 + Math.sin(t / 1700 + i * 3) * 5), 1, 1, C.fly);
    }
  }
  function paint(now) {
    if (!W) return;
    moved = false;
    var A = theme();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
    drawSky(A, reduce ? 0 : now);
    if (secretReady) {
      ctx.globalAlpha = reduce || Math.floor(performance.now() / 2000) % 2 === 0 ? 1 : 0.35;
      F(ctx, secretDocX - (window.scrollX || window.pageXOffset || 0), secretDocY - (window.scrollY || window.pageYOffset || 0), STAR, STAR, A.C.secret);
      ctx.globalAlpha = 1;
    }
    if (sctx && !(NEU.heroT < 0.02)) { sctx.imageSmoothingEnabled = false; sctx.drawImage(canvas, 0, 0, small.width * STAR, small.height * STAR, 0, 0, small.width, small.height); }
    if (lift > 0) { ctx.setTransform(S, 0, 0, S, 0, 0); drawFoot(A, now); }
    NEU.stars.version++;
  }

  /* ── loop: ten frames a second is plenty for a night; anything that moves repaints at once ── */
  var FRAME_MS = 100, last = 0, visible = !document.hidden;
  addEventListener('pointermove', function (e) { px = e.clientX; py = e.clientY; }, { passive: true });
  document.documentElement.addEventListener('mouseleave', function () { px = py = -999; });
  document.addEventListener('visibilitychange', function () { visible = !document.hidden; dbgLog('landing', visible ? 'stars visible' : 'stars hidden'); });
  var seen = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    /* A full-screen game (engine, minigames) covers the sky: stop
       repainting it. scene.js pauses on the same class. */
    var dt = Math.min(50, now - seen);
    seen = now;
    if (!visible || document.body.classList.contains('is-playing') || (NEU.kernel && NEU.kernel.current())) return;
    var up = document.body.classList.contains('is-foot') ? 1 : 0;
    if (lift !== up) { lift = reduce ? up : clamp(lift + (up ? dt / 1300 : -dt / 420), 0, 1); moved = true; }
    if (!moved && !flights.length && !chips.length && (reduce || now - last < FRAME_MS)) return;
    last = now;
    paint(now);
  }

  /* Viewport only. No document measuring in here, so nothing can feed
     back into layout. */
  function resize() {
    var nw = innerWidth, nh = innerHeight;
    if (nw === w && nh === h) return;
    w = nw; h = nh; S = Math.max(2, Math.round(h / 270)); W = Math.ceil(w / S); H = Math.ceil(h / S); GX = Math.round(W * 0.56);
    canvas.width = w; canvas.height = h; small.width = Math.ceil(w / STAR); small.height = Math.ceil(h / STAR);
    NEU.stars.fit = { u: w / (small.width * STAR), v: h / (small.height * STAR) };
    art = {}; scatter(); layoutSecret(); paint(performance.now());
  }
  addEventListener('resize', resize, { passive: true });
  addEventListener('scroll', function () { layoutSecret(); if (secretReady || moonDocY !== null) moved = true; }, { passive: true });
  resize();
  dbgLog('landing', 'stars mount ' + W + 'x' + H);
  requestAnimationFrame(tick);
})();
