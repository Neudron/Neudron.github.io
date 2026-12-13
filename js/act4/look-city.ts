/* look-city.js — the look of the city (rooms-d.js). Home is look-home.js.
   ───────────────────────────────────────────────────────────────────
   The rooms are data in rooms-d.js. This file is everything that makes
   them read as PLACES rather than tile grids, the same way summon.js
   dresses b8_arena:

     cityfloor   one per district, floor paint under everything: the
                 whole 88x48 city — facades, the road, the canal, the
                 square, the hall clock, your house door — painted
                 once into an offscreen canvas at one pixel per world
                 unit and blitted scaled each frame (exactly how the
                 engine blits its own baked tile layer). The tile grid
                 underneath is collision and the no-art fallback only.
                 A handful of small animated overlays ride on top:
                 neon, puddle rings, steam, a clock, canal shimmer.
     cityprop    everything that stands and sorts with the player:
                 street lamps, the dealer's main stall (two halves, so
                 he stands between his shelves and his counter), the
                 bus shelter, benches, the cat (singular, everywhere),
                 bins, dumpsters, the fountain, trees, the chalk
                 circle. Each one is baked ONCE into a 1x sprite and
                 blitted; only its few moving pixels are drawn live.
                 A prop with `run` or `lines` is pressable and talks
                 exactly like an npc (it borrows the npc kind's fire,
                 so line-resume and the textbox guard are the same).

   PERFORMANCE: nothing here allocates, builds a gradient or blurs per
   frame. Static art is baked once (scale-independent: the blit does
   the scaling, nearest-neighbour); per frame is one drawImage per
   prop plus a few dozen integer fillRects.

   Reduced motion: every overlay holds its rest frame — the neon stays
   lit, nothing drips, swings, drifts or flickers.                     */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds;
  if (!KK) return;


  var T = 16, PAD = 40;

  function LK() { return NEU.engineLook; }
  function still() { var l = LK(); return !!(l && l.reduced); }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function has(i) { return !!(NEU.save && NEU.save.has && NEU.save.has(i)); }
  function flagged(f) { return !!(NEU.save && NEU.save.flagged && NEU.save.flagged(f)); }

  /* ── the bake ──────────────────────────────────────────────────────
     key -> { c: canvas, w, h, ax, ay } at 1 px per world unit. `ax/ay`
     is the anchor: the feet point for a prop, world (0,0) for a room.
     A canvas-less environment (the jsdom harness) caches null and
     every draw becomes a no-op. */
  var cache = {};
  function painter(g, dx, dy) {
    function P(x, y, w, h, col) {
      g.fillStyle = col;
      g.fillRect(Math.round(x) + dx, Math.round(y) + dy, Math.round(w), Math.round(h));
    }
    P.a = function (a) { g.globalAlpha = a; };
    return P;
  }
  function bake(key, w, h, ax, ay, paint) {
    if (cache.hasOwnProperty(key)) return cache[key];
    var c = null, g = null;
    try {
      c = document.createElement('canvas');
      c.width = w; c.height = h;
      g = c.getContext && c.getContext('2d');
    } catch (err) { g = null; }
    if (!g) { cache[key] = null; return null; }
    paint(painter(g, ax, ay));
    g.globalAlpha = 1;
    cache[key] = { c: c, w: w, h: h, ax: ax, ay: ay };
    return cache[key];
  }
  /* sprites are painted in coordinates RELATIVE TO THEIR ANCHOR, so a
     lamp's foot is (0,0) and its head is at negative y */
  function blit(g, s, x, y, S) {
    if (!s) return;
    var sm = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false;
    g.drawImage(s.c, Math.round(x - s.ax * S), Math.round(y - s.ay * S), s.w * S, s.h * S);
    g.imageSmoothingEnabled = sm;
  }

  /* per-frame world-unit rects, no closure per frame */
  var QG = null, QX = 0, QY = 0, QS = 3;
  function qset(g, ox, oy, S) { QG = g; QX = ox; QY = oy; QS = S; }
  function Q(x, y, w, h, col) {
    QG.fillStyle = col;
    QG.fillRect(QX + Math.round(x) * QS, QY + Math.round(y) * QS, Math.round(w) * QS, Math.round(h) * QS);
  }

  /* ── paint kit ───────────────────────────────────────────────────── */
  function fillEll(P, cx, cy, rx, ry, col) {
    for (var y = -ry; y <= ry; y++) {
      var k = 1 - (y * y) / ((ry + 0.5) * (ry + 0.5));
      if (k <= 0) continue;
      var hw = Math.round(rx * Math.sqrt(k));
      P(cx - hw, cy + y, hw * 2, 1, col);
    }
  }
  /* a stepped pool of light: three nested ellipses, each adding `a` */
  function pool(P, cx, cy, rx, ry, col, a) {
    P.a(a); fillEll(P, cx, cy, rx, ry, col);
    fillEll(P, cx, cy, Math.round(rx * 0.68), Math.round(ry * 0.68), col);
    fillEll(P, cx, cy, Math.round(rx * 0.38), Math.round(ry * 0.38), col);
    P.a(1);
  }
  function bricks(P, x, y, w, h, pal, seed) {
    P(x, y, w, h, pal.m);
    for (var r = 0; r * 4 < h; r++) {
      var off = (r & 1) ? 4 : 0;
      for (var c = -1; c * 8 < w; c++) {
        var bx = x + c * 8 + off, by = y + r * 4, bw = 7, bh = 3;
        var x0 = Math.max(bx, x), x1 = Math.min(bx + bw, x + w);
        var y1 = Math.min(by + bh, y + h);
        if (x1 <= x0 || y1 <= by) continue;
        var k = hash(seed + r * 131 + c * 17);
        P(x0, by, x1 - x0, y1 - by, k < 0.16 ? pal.d : k > 0.86 ? pal.l : pal.b);
        if (k > 0.86) P(x0, by, x1 - x0, 1, pal.l);
      }
    }
  }
  function cornice(P, x, y, w, col, hi, lo) {
    P(x, y, w, 4, col); P(x, y, w, 1, hi); P(x, y + 4, w, 2, lo);
    for (var i = 0; i < w; i += 6) P(x + i, y + 4, 3, 1, col);
  }
  /* a window: frame, glass, cross, sill. kind: dark | warm | low | tv | cool */
  function win(P, x, y, w, h, kind, seed) {
    var glass = { dark: '#0D0F1C', warm: '#D89A48', low: '#6A4630', tv: '#3A5E9A', cool: '#2E3A58' }[kind] || '#0D0F1C';
    P(x - 1, y - 1, w + 2, h + 2, '#07070C');
    P(x, y, w, h, glass);
    if (kind === 'warm') {
      P(x, y, w, 2, '#F2C070');
      P(x + 1, y + h - 3, w - 2, 2, '#B87A38');
      /* curtains, and sometimes someone's plant */
      P(x, y, 2, h, '#7A3A3A'); P(x + w - 2, y, 2, h, '#7A3A3A');
      if (hash(seed) > 0.5) { P(x + 3, y + h - 5, 3, 3, '#2A3A24'); P(x + 4, y + h - 7, 1, 2, '#3A5A30'); }
    } else if (kind === 'low') {
      P(x, y, w, 1, '#8A5A38');
    } else if (kind === 'dark') {
      P(x + 1, y + 1, 2, 1, '#2A2E44'); P(x + 1, y + 2, 1, 1, '#2A2E44');
    }
    P(x + (w >> 1), y, 1, h, '#07070C');
    P(x, y + (h >> 1), w, 1, '#07070C');
    P(x - 2, y + h + 1, w + 4, 2, '#3C3A4A'); P(x - 2, y + h + 1, w + 4, 1, '#55526A');
  }
  function slabs(P, x, y, w, h, seed) {
    P(x, y, w, h, '#232331');
    for (var j = 0; j < h; j += 16) for (var i = 0; i < w; i += 16) {
      var k = hash(seed + i * 3 + j * 7);
      var c = k < 0.2 ? '#1F1F2C' : k > 0.82 ? '#292938' : '#242433';
      P(x + i, y + j, 15, 15, c);
      P(x + i, y + j, 15, 1, '#2C2C3C');
      P(x + i + 15, y + j, 1, 16, '#16161F'); P(x + i, y + j + 15, 16, 1, '#16161F');
      if (k > 0.9) { P(x + i + 4, y + j + 6, 5, 1, '#16161F'); P(x + i + 8, y + j + 7, 3, 1, '#16161F'); }
      if (k < 0.07) { P(x + i + 9, y + j + 9, 2, 2, '#1A1A24'); }
    }
  }
  function asphalt(P, x, y, w, h, seed) {
    P(x, y, w, h, '#15141C');
    for (var j = 0; j < h; j += 2) for (var i = 0; i < w; i += 3) {
      var k = hash(seed + i * 13 + j * 101);
      if (k > 0.86) P(x + i, y + j, 1, 1, '#1E1D28');
      else if (k < 0.08) P(x + i, y + j, 1, 1, '#0F0E15');
    }
  }
  /* a puddle with a stepped rim and, optionally, a coloured reflection */
  function puddle(P, cx, cy, rx, ry, refl) {
    fillEll(P, cx, cy + 1, rx + 1, ry, '#0C0C14');
    fillEll(P, cx, cy, rx, ry, '#101830');
    fillEll(P, cx, cy, rx - 2, Math.max(1, ry - 1), '#0C1226');
    P(cx - rx + 3, cy - ry, rx, 1, '#2E3E62');
    if (refl) {
      P.a(0.35); P(cx - 2, cy - ry + 1, 4, ry * 2 - 1, refl);
      P.a(0.6); P(cx - 1, cy - ry + 1, 2, Math.max(1, ry * 2 - 2), refl);
      P.a(0.3); P(cx + 2, cy, 2, 1, refl); P(cx - 4, cy - 1, 2, 1, refl); P.a(1);
    }
  }
  /* a wet-road streak under a light: stepped dashes fading downward */
  function streak(P, x, y0, y1, col) {
    for (var y = y0; y < y1; y += 2) {
      var k = 1 - (y - y0) / (y1 - y0);
      if (hash(x * 7 + y) < 0.3) continue;
      P.a(0.05 + 0.13 * k);
      var hw = (hash(x + y * 3) * 3) | 0, sh = Math.round((hash(y + x) - 0.5) * 2);
      P(x - hw + sh, y, hw * 2 + 1, 1, col);
    }
    P.a(1);
  }

  /* ── city palettes ───────────────────────────────────────────────── */
  var PLUM = { m: '#120E17', b: '#2A1E2B', d: '#211824', l: '#352638' };
  var SLATE = { m: '#0E111C', b: '#1E2536', d: '#191F2E', l: '#28304A' };
  var UMBER = { m: '#140F0D', b: '#2C221E', d: '#241B18', l: '#382C26' };
  var SOOT = { m: '#0C0C12', b: '#1B1A24', d: '#16151E', l: '#24232F' };

  function sideWall(P, x, y, h, inner) {
    P(x, y, 16, h, '#100F17');
    for (var j = 0; j < h; j += 8) P(x + 2, y + j, 12, 1, '#16151F');
    P(inner > 0 ? x + 15 : x, y, 1, h, '#2C2A3A');
  }
  /* the near (south) wall seen from above: a stone parapet with a rail */
  function parapet(P, x, y, w) {
    P(x, y, w, 16, '#1A1924');
    for (var i = 0; i < w; i += 16) {
      P(x + i, y + 2, 15, 9, hash(i + 7) > 0.5 ? '#2E2C3A' : '#2A2836');
      P(x + i, y + 2, 15, 1, '#3E3C4E');
      P(x + i + 15, y + 2, 1, 9, '#141320');
    }
    P(x, y, w, 2, '#0E0D14');
    P(x, y + 11, w, 5, '#121119');
    for (i = 4; i < w; i += 8) { P(x + i, y - 3, 1, 5, '#0A0910'); P(x + i, y - 3, 1, 1, '#4A4858'); }
    P(x, y - 4, w, 1, '#0A0910'); P(x, y - 5, w, 1, '#3A3848');
  }

  /* ═══ the district — one painting for the whole map ═══════════════
     Global pixel coordinates match rooms-d.ts: tile (x,y) is the
     rect (x*16, y*16). The north facades live in rows 0-2, the hall
     frontage in the square's rows 16-18, the alley backs in its
     rows 16-18, and every mouth between areas is worn darker where
     the walk goes. */

  /* the neon crescent and star over the main dealer's stall */
  var NX = 450; /* stall centre shift: street-local 166 -> dealers 616 */
  var NEON = null;
  function neonPts() {
    if (NEON) return NEON;
    NEON = [];
    var cx = 166 + NX, cy = 22, x, y;
    for (y = -9; y <= 9; y++) for (x = -9; x <= 9; x++) {
      var d0 = Math.sqrt(x * x + y * y), dx = x - 3, dy = y + 2, d1 = Math.sqrt(dx * dx + dy * dy);
      if ((Math.abs(d0 - 7) < 0.55 && d1 >= 5.5) || (Math.abs(d1 - 5.5) < 0.55 && d0 <= 7)) NEON.push([cx + x, cy + y]);
    }
    var star = [[180, 14], [180, 15], [180, 16], [179, 15], [181, 15], [178, 15], [182, 15], [180, 13], [180, 17]];
    for (x = 0; x < star.length; x++) NEON.push([star[x][0] + NX, star[x][1]]);
    return NEON;
  }
  function neonPaint(P, on) {
    var pts = neonPts(), i;
    P(160 + NX, 26, 1, 4, '#2A2836'); P(176 + NX, 26, 1, 4, '#2A2836');
    for (i = 0; i < pts.length; i++) P(pts[i][0], pts[i][1], 1, 1, on ? '#FFC8F0' : '#4A2242');
  }
  function neonOn() {
    return bake('neon-on-city', 40, 34, 0, 0, function (P) {
      var pts = neonPts(), i;
      P.a(0.18);
      for (i = 0; i < pts.length; i++) P(pts[i][0] - 157 - NX, pts[i][1] - 6, 3, 3, '#FF6BD6');
      P.a(1);
      for (i = 0; i < pts.length; i++) P(pts[i][0] - 156 - NX, pts[i][1] - 5, 1, 1, '#FFD0F2');
    });
  }

  /* NEU in spray paint, crossed out, and NEU again, worse */
  function graffiti(P, glow, ox, oy) {
    var c1 = glow ? '#E8D8FF' : '#6A4A9A', c2 = glow ? '#9AF2E4' : '#2E6A64';
    var L = ['10001', '11001', '10101', '10011', '10001'], Em = ['11111', '10000', '11110', '10000', '11111'], U = ['10001', '10001', '10001', '10001', '01110'];
    var gl = [L, Em, U], gi, r, c;
    for (gi = 0; gi < 3; gi++) for (r = 0; r < 5; r++) for (c = 0; c < 5; c++)
      if (gl[gi][r].charAt(c) === '1') P(ox + gi * 12 + c * 2, oy + r * 2, 2, 2, c1);
    for (c = 0; c < 34; c++) P(ox - 2 + c, oy + 4 + ((c / 6) | 0) % 2, 1, 1, '#9A2A3A');
    for (gi = 0; gi < 3; gi++) for (r = 0; r < 5; r++) for (c = 0; c < 5; c++)
      if (gl[gi][r].charAt(c) === '1') P(ox + 4 + gi * 11 + c * 2 + ((r + gi) & 1), oy + 13 + r + ((gi * 3 + c) % 3 === 0 ? 1 : 0), 2, 1, c2);
  }
  function graffitiGlow() {
    return bake('graffiti-glow-city', 60, 40, 0, 0, function (P) {
      P.a(0.16);
      P(0, 0, 52, 16, '#B892FF');
      P.a(1);
      graffiti(P, true, 2, 2);
    });
  }

  /* the chalk circle, south of the fountain in the square */
  var CHALK = { x: 1192, y: 472 };
  function chalk(P) {
    var cx = CHALK.x, cy = CHALK.y, i;
    P.a(0.75);
    for (i = 0; i < 64; i++) {
      if (i > 54 && i < 58) continue;
      var a = i / 64 * Math.PI * 2, r = 17 + (hash(i) > 0.8 ? 1 : 0);
      P(cx + Math.round(Math.cos(a) * r), cy + Math.round(Math.sin(a) * r * 0.55), 1, 1, '#D8D0E0');
    }
    for (i = 0; i < 40; i++) {
      var b = i / 40 * Math.PI * 2;
      P(cx + Math.round(Math.cos(b) * 12), cy + Math.round(Math.sin(b) * 12 * 0.55), 1, 1, '#B8B0C8');
    }
    P(cx - 1, cy - 4, 3, 1, '#D8D0E0'); P(cx - 1, cy - 3, 1, 2, '#D8D0E0'); P(cx + 1, cy - 3, 1, 2, '#D8D0E0');
    P(cx - 3, cy - 1, 1, 3, '#D8D0E0'); P(cx + 3, cy - 1, 1, 3, '#D8D0E0'); P(cx - 2, cy + 2, 5, 1, '#D8D0E0'); P(cx - 2, cy - 1, 1, 1, '#D8D0E0'); P(cx + 2, cy - 1, 1, 1, '#D8D0E0');
    P(cx - 26, cy, 5, 1, '#C8C0D8'); P(cx - 23, cy - 1, 1, 1, '#C8C0D8'); P(cx - 23, cy + 1, 1, 1, '#C8C0D8');
    P(cx + 22, cy, 5, 1, '#C8C0D8'); P(cx + 23, cy - 1, 1, 1, '#C8C0D8'); P(cx + 23, cy + 1, 1, 1, '#C8C0D8');
    P(cx + 30, cy + 6, 3, 1, '#E8E0F0');
    P.a(1);
  }

  var LAMPS_XY = [[3, 4], [15, 4], [23, 4], [7, 12], [27, 12], [50, 12], [68, 12], [71, 4],
                 [15, 21], [20, 19], [41, 20], [65, 21], [83, 21], [65, 29], [83, 29],
                 [4, 34], [28, 34], [59, 34], [64, 36], [85, 36]];

  function paintCity(P) {
    var i, x, j;
    P(0, 0, 1408, 768, '#0B0C12');

    /* shared wall bands between areas: painted stone, so seams read
       as the buildings' party walls and not as voids. The grounds
       and the carved mouths paint over this afterwards. */
    P(0, 240, 1408, 32, '#16151E');
    P(400, 48, 32, 192, '#16151E');
    P(816, 48, 32, 192, '#16151E');
    P(1104, 48, 32, 192, '#16151E');
    P(272, 272, 32, 224, '#16151E');
    P(688, 272, 32, 224, '#16151E');
    P(976, 304, 32, 192, '#16151E');
    P(0, 496, 288, 16, '#16151E');
    P(704, 496, 288, 16, '#16151E');
    P(480, 512, 32, 224, '#16151E');
    P(976, 512, 32, 224, '#16151E');
    P(992, 512, 416, 48, '#16151E');
    P(0, 752, 1408, 16, '#16151E');

    /* ── north facades: the street (x 0-416, painted as it always was) ── */
    bricks(P, 0, -12, 128, 60, PLUM, 11);
    cornice(P, 0, -12, 128, '#3A2C3A', '#544258', '#0C0910');
    P(18, -26, 10, 14, '#1A1420'); P(18, -26, 10, 2, '#3A2C3A'); P(20, -30, 2, 4, '#120E16');
    P(92, -22, 6, 10, '#1A1420'); P(91, -23, 8, 2, '#3A2C3A');
    bricks(P, 128, -4, 80, 52, SLATE, 23);
    cornice(P, 128, -4, 80, '#2C3448', '#46506A', '#0A0C14');
    bricks(P, 208, -16, 144, 64, UMBER, 37);
    cornice(P, 208, -16, 144, '#3A302A', '#56483E', '#0E0A08');
    P(300, -38, 26, 16, '#0E0C10'); P(302, -40, 22, 2, '#1A1618'); P(304, -22, 2, 6, '#0E0C10'); P(318, -22, 2, 6, '#0E0C10');
    for (i = 0; i < 26; i += 4) P(300 + i, -36, 1, 12, '#16131A');
    bricks(P, 352, -26, 64, 74, SOOT, 53);
    cornice(P, 352, -26, 64, '#24232F', '#3A384A', '#08080C');
    P(398, -38, 1, 12, '#2A2836'); P(394, -34, 9, 1, '#2A2836'); P(396, -30, 5, 1, '#2A2836');
    P(127, -12, 2, 60, '#0A080E'); P(207, -16, 2, 64, '#0A080E'); P(351, -26, 2, 74, '#08080C');
    win(P, 10, 2, 14, 14, 'warm', 1); win(P, 38, 2, 14, 14, 'dark', 2);
    win(P, 66, 2, 14, 14, 'dark', 3); win(P, 96, 2, 14, 14, 'low', 4);
    P(12, 22, 70, 6, '#0C0A10'); P(13, 23, 68, 4, '#2A2230');
    for (i = 0; i < 9; i++) P(16 + i * 7, 24, 4, 2, i === 4 ? '#5A4A60' : '#3A3044');
    P(14, 28, 66, 20, '#0C0A10');
    for (i = 0; i < 18; i += 2) { P(15, 29 + i, 64, 1, '#34323F'); P(15, 30 + i, 64, 1, '#262532'); }
    P.a(0.85);
    P(26, 34, 3, 2, '#B892FF'); P(31, 34, 3, 2, '#B892FF'); P(25, 36, 10, 2, '#B892FF'); P(27, 38, 6, 2, '#B892FF'); P(29, 40, 2, 1, '#B892FF');
    P(44, 36, 8, 1, '#4AB8A8'); P(51, 35, 6, 1, '#4AB8A8'); P(56, 37, 9, 1, '#4AB8A8'); P(64, 34, 1, 5, '#4AB8A8');
    P.a(1);
    /* the painted door (the trip portal, tile 6,2) */
    P.a(0.7);
    P(93, 24, 22, 1, '#C8A8FF'); P(93, 24, 1, 24, '#C8A8FF'); P(114, 24, 1, 24, '#C8A8FF');
    P(88, 28, 1, 3, '#C8A8FF'); P(87, 29, 3, 1, '#C8A8FF');
    P(118, 33, 1, 3, '#C8A8FF'); P(117, 34, 3, 1, '#C8A8FF');
    P(116, 22, 1, 1, '#C8A8FF'); P(90, 40, 1, 1, '#C8A8FF');
    P.a(1);
    /* the wex door in the street facade (tile 22,2) */
    P(350, 24, 20, 24, '#07070C'); P(352, 26, 16, 22, '#2E2430');
    P(353, 27, 6, 20, '#241A28'); P(366, 37, 2, 2, '#C8A04A');
    P(348, 48, 24, 2, '#3E3C4E');
    win(P, 224, 2, 14, 14, 'warm', 6); win(P, 254, 2, 14, 14, 'tv', 7);
    win(P, 286, 2, 14, 14, 'dark', 8); win(P, 318, 2, 14, 14, 'warm', 9);
    win(P, 360, -18, 10, 12, 'dark', 10); win(P, 392, -18, 10, 12, 'warm', 11);
    win(P, 360, 4, 10, 12, 'cool', 12); win(P, 392, 4, 10, 12, 'warm', 13);
    P(395, 9, 4, 4, '#07070C'); P(395, 8, 1, 1, '#07070C'); P(398, 8, 1, 1, '#07070C'); P(399, 12, 2, 1, '#07070C');
    for (i = 0; i < 2; i++) {
      var fy = -4 + i * 22;
      P(356, fy, 56, 2, '#08080C'); P(356, fy - 6, 56, 1, '#2A2836');
      for (x = 356; x < 412; x += 4) P(x, fy - 6, 1, 6, '#1A1922');
    }
    P(404, -4, 1, 22, '#2A2836'); P(408, -4, 1, 22, '#2A2836');
    P(362, 28, 36, 20, '#07070C'); P(364, 30, 14, 18, '#1A1822'); P(366, 32, 10, 6, '#2A2840'); P(375, 40, 2, 2, '#8A7A6A');

    /* ── north facades: the dealers' hall frontage (x 416-832) ── */
    bricks(P, 416, -8, 128, 56, SLATE, 61);
    cornice(P, 416, -8, 128, '#2C3448', '#46506A', '#0A0C14');
    bricks(P, 544, -14, 144, 62, UMBER, 67);
    cornice(P, 544, -14, 144, '#3A302A', '#56483E', '#0E0A08');
    bricks(P, 688, -6, 144, 54, PLUM, 71);
    cornice(P, 688, -6, 144, '#3A2C3A', '#544258', '#0C0910');
    P(543, -14, 2, 62, '#0A080E'); P(687, -14, 2, 62, '#0A080E');
    win(P, 428, 2, 14, 14, 'warm', 21); win(P, 462, 2, 14, 14, 'dark', 22);
    win(P, 700, 2, 14, 14, 'low', 23); win(P, 736, 2, 14, 14, 'dark', 24);
    win(P, 776, 2, 14, 14, 'warm', 25); win(P, 556, -4, 12, 12, 'dark', 26);
    win(P, 640, -4, 12, 12, 'cool', 27);
    neonPaint(P, false);
    /* shopfronts: the neighbours' awnings, the hall's open mouth */
    P(424, 20, 104, 6, '#5A2430');
    for (i = 0; i < 13; i++) P(424 + i * 8, 26, 4, 3, '#7A3444');
    P(424, 20, 104, 1, '#9A5468');
    P(432, 29, 88, 19, '#07070C'); P(434, 31, 84, 15, '#3A2A1E');
    for (i = 0; i < 7; i++) P(440 + i * 11, 36, 5, 6, i & 1 ? '#8A6A42' : '#5A7A8A');
    P(704, 20, 104, 6, '#1C3A3A');
    for (i = 0; i < 13; i++) P(704 + i * 8, 26, 4, 3, '#2E5E58');
    P(704, 20, 104, 1, '#4A8A80');
    P(712, 29, 88, 19, '#07070C'); P(714, 31, 84, 15, '#2E3A34');
    for (i = 0; i < 6; i++) P(722 + i * 13, 35, 6, 7, i % 3 ? '#7A4632' : '#4A6A7A');
    /* the hall mouth itself: dark opening under the neon, x 544-688 */
    P(556, 24, 120, 24, '#06060C'); P(558, 26, 116, 22, '#14101C');
    P(556, 24, 120, 2, '#3A2A3E'); P(612, 30, 8, 2, '#FFD890');
    for (i = 0; i < 8; i++) P(568 + i * 15, 40, 8, 3, '#2A221E');

    /* transition columns at the street/dealers seam (x 396-436): stepped
       facade tops and brick tones step SOOT -> SLATE instead of one hard
       vertical cliff at x=416. Paint only; prop dy seating untouched. */
    bricks(P, 396, -26, 10, 74, SOOT, 97); cornice(P, 396, -26, 10, '#2A2836', '#3E3C4E', '#0A0C14');
    bricks(P, 406, -20, 10, 68, '#282636', 98); cornice(P, 406, -20, 10, '#2C2C3E', '#424257', '#0A0C14');
    bricks(P, 416, -14, 10, 62, '#2A3044', 99); cornice(P, 416, -14, 10, '#2E344A', '#46506A', '#0A0C14');
    bricks(P, 426, -8, 10, 56, SLATE, 100); cornice(P, 426, -8, 10, '#2C3448', '#46506A', '#0A0C14');
    P(395, -26, 1, 74, '#141320'); P(435, -8, 1, 56, '#141320');

    /* ── north facades: the cafe (x 832-1120) and the roof court ── */
    bricks(P, 832, -10, 144, 58, SOOT, 73);
    cornice(P, 832, -10, 144, '#24232F', '#3A384A', '#08080C');
    bricks(P, 976, -6, 144, 54, SLATE, 79);
    cornice(P, 976, -6, 144, '#2C3448', '#46506A', '#0A0C14');
    P(975, -10, 2, 58, '#08080C');
    win(P, 844, 2, 14, 14, 'warm', 31); win(P, 880, 2, 14, 14, 'dark', 32);
    win(P, 988, 2, 14, 14, 'tv', 33); win(P, 1032, 2, 14, 14, 'dark', 34);
    win(P, 1072, 2, 14, 14, 'low', 35);
    P(848, 18, 128, 6, '#1C3A3A');
    for (i = 0; i < 16; i++) P(848 + i * 8, 24, 4, 3, i & 1 ? '#2E5E58' : '#1C3A3A');
    P(848, 18, 128, 1, '#4A8A80');
    P(852, 27, 120, 21, '#07070C'); P(854, 29, 116, 17, '#3A2618');
    P(854, 29, 116, 3, '#5A3A20');
    for (i = 0; i < 4; i++) { x = 864 + i * 26; P(x, 40, 9, 2, '#1A100A'); P(x + 1, 42, 1, 4, '#1A100A'); P(x + 7, 42, 1, 4, '#1A100A'); P(x + 1, 35, 1, 5, '#1A100A'); P(x + 7, 35, 1, 5, '#1A100A'); }
    P(1000, 16, 64, 10, '#241A28'); P(1000, 16, 64, 1, '#5A4660');
    for (i = 0; i < 5; i++) P(1008 + i * 11, 20, 6, 2, '#C8A04A');
    P(1032, 30, 18, 18, '#07070C'); P(1034, 32, 14, 16, '#1E1A1E'); P(1044, 40, 2, 2, '#8A7A6A');
    /* the roof court: a low parapet line and chimneys, city below east */
    bricks(P, 1120, 14, 288, 34, SOOT, 83);
    P(1180, -6, 18, 20, '#1A1618'); P(1182, -8, 14, 3, '#2A2836');
    P(1280, 0, 12, 14, '#1A1618'); P(1282, -2, 8, 3, '#2A2836');
    parapet(P, 1120, 34, 288);
    P(1408, -8, 40, 300, '#04050A');
    for (i = 0; i < 26; i++) {
      P(1412 + ((hash(i * 13 + 4) * 32) | 0), 20 + ((hash(i * 17 + 9) * 220) | 0), 1, 1, i % 4 ? '#3A3A5A' : '#8A7A50');
    }

    /* ── grounds ── */
    /* the street: pavement, road, pavement */
    slabs(P, 16, 48, 384, 64, 3);
    P(16, 110, 384, 2, '#3E3C50'); P(16, 112, 384, 1, '#2C2A3A'); P(16, 113, 384, 3, '#0A0A10');
    asphalt(P, 16, 116, 384, 42, 5);
    P(16, 116, 384, 1, '#0C0C12'); P(16, 156, 384, 2, '#0C0C12');
    for (x = 40; x < 400; x += 96) { P(x, 155, 8, 3, '#07070A'); for (i = 0; i < 8; i += 2) P(x + i, 156, 1, 2, '#2A2A36'); }
    for (x = 24; x < 396; x += 24) { P(x, 135, 12, 2, hash(x) > 0.25 ? '#6A6452' : '#3E3A30'); }
    fillEll(P, 88, 136, 8, 5, '#0A0A10'); fillEll(P, 88, 135, 7, 4, '#2A2834');
    for (i = -5; i <= 5; i += 2) P(88 + i, 133, 1, 5, '#16151E');
    P(82, 132, 12, 1, '#3A3846');
    P(16, 158, 384, 2, '#3E3C50'); P(16, 160, 384, 1, '#2C2A3A');
    slabs(P, 16, 161, 384, 79, 9);
    sideWall(P, 0, 48, 192, 1);
    P(0, 48, 16, 2, '#07070C');
    P(296, 186, 8, 5, '#C8C0B0'); P(297, 187, 6, 1, '#8A8598'); P(297, 189, 4, 1, '#8A8598');

    /* the dealers' hall floor: dark slabs, a plum carpet down the middle */
    slabs(P, 432, 48, 384, 192, 21);
    P.a(0.35); P(432, 48, 384, 192, '#120E1A'); P.a(1);
    P(576, 144, 80, 96, '#2A2033');
    P(572, 144, 2, 96, '#4A3658'); P(654, 144, 2, 96, '#4A3658');
    for (j = 144; j < 240; j += 16) { P(576, j, 80, 1, '#352840'); }
    P(552, 56, 128, 64, '#241E2C'); P(552, 56, 128, 2, '#4A3A50'); P(548, 120, 136, 3, '#191420');

    /* the cafe terrace */
    slabs(P, 848, 48, 256, 192, 31);
    P.a(0.18); P(848, 48, 256, 192, '#2A1E16'); P.a(1);
    /* the roof court */
    slabs(P, 1136, 48, 256, 192, 41);
    P.a(0.2); P(1136, 48, 256, 192, '#141824'); P.a(1);

    /* the garden: dark ground, worn cross paths, tree pits */
    P(16, 272, 256, 224, '#131A14');
    slabs(P, 16, 352, 256, 32, 91);
    slabs(P, 112, 272, 32, 224, 93);
    P.a(0.4); P(16, 352, 256, 32, '#3E3A2A'); P.a(1);
    var treepits = [[3, 20], [14, 20], [3, 28], [14, 28]];
    for (i = 0; i < treepits.length; i++) fillEll(P, treepits[i][0] * 16 + 8, treepits[i][1] * 16 + 8, 12, 6, '#0E140E');
    for (i = 0; i < 30; i++) {
      P(20 + ((hash(i * 7 + 1) * 248) | 0), 276 + ((hash(i * 11 + 2) * 216) | 0), 2, 1, i % 3 ? '#2E4A36' : '#7A5A2E');
    }

    /* the canal walk, parapet, water, south bank, bridge */
    slabs(P, 304, 272, 384, 176, 51);
    parapet(P, 304, 448, 384);
    P(304, 464, 336, 32, '#0A1424');
    for (i = 0; i < 40; i++) {
      P(308 + ((hash(i * 3) * 328) | 0), 468 + ((hash(i * 5) * 24) | 0), 3 + ((hash(i) * 6) | 0), 1, '#16283E');
    }
    slabs(P, 304, 496, 336, 16, 53);
    /* the bridge at x 40-42 */
    P(640, 448, 48, 64, '#3A2C22');
    for (j = 448; j < 512; j += 4) P(640, j, 48, 1, '#2A1E16');
    P(640, 448, 3, 64, '#4A3828'); P(685, 448, 3, 64, '#4A3828');

    /* the alley: backs above, setts below, the garage shutter */
    bricks(P, 704, 252, 144, 52, UMBER, 71);
    bricks(P, 848, 258, 144, 46, SOOT, 79);
    P(847, 252, 2, 52, '#08070A');
    cornice(P, 704, 252, 144, '#2A221E', '#3E342C', '#0A0806');
    cornice(P, 848, 258, 144, '#1E1D27', '#302E3C', '#08080C');
    win(P, 718, 258, 12, 12, 'dark', 41); win(P, 750, 258, 12, 12, 'low', 42);
    win(P, 856, 264, 12, 12, 'dark', 43); win(P, 952, 264, 12, 12, 'cool', 44);
    for (i = 0; i < 2; i++) {
      var afy = 266 + i * 18;
      P(712, afy, 72, 2, '#07070A'); P(712, afy - 7, 72, 1, '#2E2C38');
      for (x = 712; x < 784; x += 4) P(x, afy - 7, 1, 7, '#1C1B24');
    }
    P(720, 256, 60, 1, '#4A4858');
    P(724, 257, 8, 7, '#5A4A6A'); P(744, 257, 7, 9, '#6A4A4A'); P(764, 257, 9, 6, '#4A5A6A');
    graffiti(P, false, 812, 264);
    /* the AC unit over the puddle */
    P(936, 270, 26, 14, '#07070A'); P(937, 271, 24, 12, '#3A3E4A'); P(937, 271, 24, 2, '#545A6A');
    for (i = 0; i < 5; i++) P(940 + i * 4, 274, 2, 8, '#262A34');
    /* the garage shutter (tile 52,17-18) */
    P(822, 260, 44, 44, '#07070A');
    for (j = 262; j < 302; j += 3) P(824, j, 40, 1, (j / 3) % 2 ? '#3A3E4E' : '#23242E');
    P(822, 260, 44, 2, '#565A6E'); P(838, 284, 12, 3, '#14151C');
    P(828, 254, 32, 6, '#8A7A4A');
    for (i = 0; i < 5; i++) P(832 + i * 6, 256, 4, 2, '#241C10');
    /* the alley floor */
    P(720, 304, 256, 192, '#16151D');
    for (j = 304; j < 496; j += 5) for (i = 720; i < 976; i += 7) {
      var k2 = hash(i * 7 + j * 13 + 3), off2 = (((j / 5) | 0) & 1) ? 3 : 0;
      P(i + off2, j, 6, 4, k2 < 0.25 ? '#1A1922' : k2 > 0.8 ? '#221F2A' : '#1D1C26');
      if (k2 > 0.94) P(i + off2 + 1, j, 4, 1, '#2A2834');
    }
    P(720, 399, 256, 2, '#0C0C12'); P(720, 398, 256, 1, '#22212C');
    puddle(P, 950, 314, 9, 3, '#FFE6A8');
    puddle(P, 764, 424, 12, 3, '#B892FF');
    puddle(P, 744, 400, 6, 2, null);
    P(820, 380, 16, 12, '#07070A');
    for (i = 0; i < 16; i += 3) P(820 + i, 381, 2, 10, '#2A2834');
    P(820, 380, 16, 1, '#3A3848');

    /* the square: flags, the hall frontage, your house door */
    P(1008, 304, 368, 208, '#22212C');
    for (j = 304; j < 512; j += 12) for (i = 1008; i < 1376; i += 16) {
      var off3 = (((j / 12) | 0) & 1) ? 8 : 0, k3 = hash(i * 3 + j * 11 + 5);
      P(i + off3 - 8, j, 15, 11, k3 < 0.2 ? '#1E1D28' : k3 > 0.85 ? '#2A2836' : '#24232F');
      P(i + off3 - 8, j, 15, 1, '#2C2B38');
    }
    /* hall + tower (centre x 1192 = tile 74) */
    bricks(P, 992, 244, 400, 60, SLATE, 91);
    cornice(P, 992, 244, 400, '#2C3448', '#46506A', '#0A0C14');
    P(1152, 220, 80, 84, '#1C1A26');
    bricks(P, 1156, 224, 72, 80, { m: '#12111A', b: '#262434', d: '#201E2C', l: '#302E40' }, 101);
    P(1152, 220, 80, 4, '#3C3A4E'); P(1152, 220, 80, 1, '#56546A');
    P(1152, 224, 4, 80, '#2E2C3C'); P(1228, 224, 4, 80, '#2E2C3C');
    for (i = 0; i < 6; i++) P(1172 + i * 3, 232 + (5 - i) * 2, 40 - i * 6, 2, i & 1 ? '#2E2C3C' : '#3A384A');
    fillEll(P, 1192, 260, 15, 15, '#0A0910');
    fillEll(P, 1192, 260, 14, 14, '#5A5468');
    fillEll(P, 1192, 260, 13, 13, '#2A2632');
    fillEll(P, 1192, 260, 12, 12, '#D8D0BC');
    fillEll(P, 1192, 261, 11, 11, '#CFC6B0');
    for (i = 0; i < 12; i++) {
      var ca = i / 12 * Math.PI * 2;
      P(1192 + Math.round(Math.cos(ca) * 10), 260 + Math.round(Math.sin(ca) * 10), 1, i % 3 ? 1 : 2, '#2A2632');
    }
    /* the hall's own doors, painted shut, decor only */
    P(1172, 276, 40, 28, '#07070C'); P(1174, 278, 36, 26, '#2A2030');
    P(1191, 278, 2, 26, '#14101A');
    P(1186, 292, 2, 2, '#C8A04A'); P(1196, 292, 2, 2, '#C8A04A');
    P(1168, 302, 48, 2, '#3E3C4E');
    P(1140, 252, 10, 26, '#5A2440'); P(1140, 252, 10, 2, '#7A3458'); P(1142, 260, 2, 10, '#C8A04A');
    P(1250, 252, 10, 26, '#5A2440'); P(1250, 252, 10, 2, '#7A3458'); P(1252, 260, 2, 10, '#C8A04A');
    win(P, 1096, 254, 12, 16, 'warm', 51); win(P, 1116, 254, 12, 16, 'dark', 52);
    win(P, 1272, 254, 12, 16, 'dark', 53); win(P, 1292, 254, 12, 16, 'warm', 54);
    win(P, 1312, 254, 12, 16, 'dark', 55);
    /* your house: plum frontage, tile 66 door in the west segment */
    bricks(P, 992, 248, 96, 56, PLUM, 97);
    cornice(P, 992, 248, 96, '#3A2C3A', '#544258', '#0C0910');
    win(P, 1012, 256, 14, 14, 'warm', 7);
    P(1054, 268, 20, 36, '#07070C'); P(1056, 270, 16, 34, '#2E2432');
    P(1057, 271, 6, 32, '#241A28'); P(1065, 271, 6, 32, '#241A28');
    P(1067, 288, 2, 2, '#C8A04A');
    P(1052, 302, 24, 2, '#3E3C4E');
    P(1058, 262, 2, 2, '#C8A04A'); P(1061, 262, 3, 1, '#C8A04A');
    /* the fountain's ring of darker setts and spokes */
    for (i = 0; i < 4; i++) {
      var rr = 58 + i * 2;
      P.a(0.6 - i * 0.12);
      for (j = 0; j < 220; j++) {
        var an = j / 220 * Math.PI * 2;
        P(1192 + Math.round(Math.cos(an) * rr), 392 + Math.round(Math.sin(an) * rr * 0.62), 2, 1, '#16151E');
      }
    }
    P.a(1);
    for (j = 0; j < 36; j += 3) { P(1191, 340 + j, 2, 2, '#1A1924'); P(1191, 444 - j, 2, 2, '#1A1924'); }
    for (j = 0; j < 90; j += 4) { P(1024 + j, 391, 2, 1, '#1A1924'); P(1270 + j, 391, 2, 1, '#1A1924'); }
    /* east balustrade over the drop; the city far below in the margin */
    P(1376, 304, 16, 208, '#16151E');
    P(1376, 304, 3, 208, '#3E3C4E'); P(1376, 304, 1, 208, '#56546A');
    for (j = 308; j < 508; j += 8) { P(1380, j, 6, 6, '#2E2C3A'); P(1380, j, 6, 1, '#4A485A'); P(1381, j + 5, 4, 2, '#0C0C12'); }
    P(1388, 304, 2, 208, '#2A2836');
    P(1408, 300, 40, 250, '#04050A');
    /* south hedge (tiles 32-33), gap at the station steps x 72-73 */
    P(992, 512, 160, 32, '#121119'); P(1184, 512, 208, 32, '#121119');
    P(992, 510, 160, 3, '#3A3848'); P(992, 510, 160, 1, '#4E4C5E');
    P(1184, 510, 208, 3, '#3A3848'); P(1184, 510, 208, 1, '#4E4C5E');
    for (i = 0; i < 64; i++) {
      x = 996 + i * 6;
      if (x > 1148 && x < 1188) continue;
      P(x, 498 + ((hash(i) * 3) | 0), 7, 13, '#1C2E24'); P(x + 1, 501 + ((hash(i + 1) * 3) | 0), 3, 2, '#2E4A36');
    }
    /* contact shadows under the north bands */
    P.a(0.5);
    P(16, 48, 384, 5, '#050508'); P(432, 48, 384, 5, '#050508');
    P(848, 48, 256, 5, '#050508'); P(1008, 304, 368, 5, '#050508');
    P(720, 304, 256, 5, '#050508');
    P.a(1);
    /* worn mouths where the walk goes through */
    P.a(0.35); P(400, 112, 32, 32, '#0A0A10'); P(816, 112, 32, 32, '#0A0A10');
    P(1104, 112, 32, 32, '#0A0A10'); P(576, 240, 32, 32, '#0A0A10');
    P(48, 240, 32, 32, '#0A0A10'); P(880, 240, 32, 32, '#0A0A10');
    P(1248, 240, 32, 64, '#0A0A10'); P(1152, 512, 32, 48, '#23222C');
    P(272, 352, 32, 32, '#0A0A10'); P(688, 352, 32, 32, '#0A0A10');
    P(976, 368, 32, 32, '#0A0A10'); P(80, 496, 32, 32, '#0A0A10');
    P(800, 496, 32, 32, '#0A0A10'); P(480, 608, 32, 32, '#0A0A10');
    P(976, 608, 32, 32, '#0A0A10');
    P.a(1);

    /* the south lane, the yard, the station */
    slabs(P, 16, 512, 464, 224, 61);
    P.a(0.35); P(16, 512, 464, 224, '#14121A'); P.a(1);
    P(16, 602, 464, 2, '#3E3C50'); P(16, 640, 464, 2, '#3E3C50');
    asphalt(P, 16, 604, 464, 36, 63);
    for (x = 40; x < 470; x += 48) P(x, 621, 14, 2, hash(x) > 0.3 ? '#6A6452' : '#3E3A30');
    for (i = 0; i < 10; i++) {
      P.a(0.3); fillEll(P, 40 + ((hash(i * 7) * 420) | 0), 540 + ((hash(i * 11) * 180) | 0), 16, 5, '#0D0C12'); P.a(1);
    }
    P(512, 512, 480, 224, '#1A1820');
    slabs(P, 512, 512, 480, 224, 71);
    P.a(0.3); P(512, 512, 480, 224, '#120F18'); P.a(1);
    P.a(0.35); fillEll(P, 720, 640, 10, 3, '#0D0C12'); fillEll(P, 880, 690, 8, 3, '#0D0C12'); P.a(1);
    slabs(P, 1008, 560, 368, 192, 81);
    for (j = 512; j < 560; j += 4) P(1152, j, 32, 1, '#2A2836');
    P.a(0.5);
    for (x = 1024; x < 1360; x += 24) P(x, 730, 12, 3, '#8A7A3A');
    P.a(1);
    /* the station arch in the south wall */
    P(1160, 722, 64, 30, '#07070C'); P(1164, 726, 56, 26, '#14121E');
    P(1180, 734, 24, 18, '#06060C');
    P(1156, 714, 72, 8, '#241A28'); P(1156, 714, 72, 1, '#5A4660');
    for (i = 0; i < 5; i++) P(1164 + i * 13, 718, 7, 2, '#C8A04A');

    /* wet light: pools under every lamp, puddles where they belong */
    for (i = 0; i < LAMPS_XY.length; i++)
      pool(P, LAMPS_XY[i][0] * 16 + 8, (LAMPS_XY[i][1] + 1) * 16 - 2, 30, 13, '#FFB45E', 0.07);
    pool(P, 616, 114, 46, 12, '#FF8AD8', 0.06);
    pool(P, 1192, 404, 70, 34, '#9FB8FF', 0.03);
    puddle(P, 172, 133, 9, 3, '#FF8AD8');
    puddle(P, 332, 104, 7, 2, '#FFC878');
    puddle(P, 40, 190, 6, 2, null);
    puddle(P, 120, 180, 5, 2, null);
    puddle(P, 360, 504, 8, 2, '#7A9FD8');
    puddle(P, 200, 640, 9, 3, '#FFC878');
    puddle(P, 700, 700, 10, 3, null);
    puddle(P, 1100, 680, 8, 2, '#B8C8E8');
    /* the chalk circle */
    chalk(P);
  }

  var ROOMS: any = {
    d_city: { w: 88, h: 48, paint: paintCity }
  };
  function roomArt(id) {
    var r = ROOMS[id];
    if (!r) return null;
    return bake('room:' + id, r.w * T + PAD * 2, r.h * T + PAD * 2, PAD, PAD, r.paint);
  }


  /* ── room overlays: the few pixels that move ───────────────────── */

  function ripple(cx, cy, now, period, ph) {
    var t = ((now / period + ph) % 1), r = 1 + Math.round(t * 5);
    QG.globalAlpha = 0.6 * (1 - t);
    Q(cx - r, cy, 1, 1, '#6A7AA8'); Q(cx + r, cy, 1, 1, '#6A7AA8');
    Q(cx - 1, cy - Math.ceil(r / 2), 2, 1, '#6A7AA8'); Q(cx - 1, cy + Math.ceil(r / 2), 2, 1, '#6A7AA8');
    QG.globalAlpha = 1;
  }
  function steam(cx, cy, now, n) {
    for (var i = 0; i < n; i++) {
      var t = ((now / 2600 + i / n) % 1), y = cy - t * 26, x = cx + Math.round(Math.sin(t * 6 + i) * 4);
      QG.globalAlpha = 0.22 * (1 - t);
      Q(x - 3 - (t * 3 | 0), y, 6 + (t * 6 | 0), 3, '#8A8EA8');
    }
    QG.globalAlpha = 1;
  }
  function hand(cx, cy, ang, len, col) {
    for (var i = 1; i <= len; i++) Q(cx + Math.round(Math.cos(ang) * i), cy + Math.round(Math.sin(ang) * i), 1, 1, col);
  }

  var ANIM: any = {
    d_city: function (g, now, S, ox, oy) {
      var mv = !still();
      /* the neon over the main dealer's stall: lit, one short stutter */
      var off = mv && ((now % 6400) < 140 || ((now + 900) % 11300) < 90);
      if (!off) blit(g, neonOn(), ox + 606 * S, oy + 5 * S, S);
      /* the cafe TV upstairs, flickering */
      if (mv) { var tv = ((now / 520) | 0) % 4; Q(989, 3, 12, 12, tv === 1 ? '#5A86C8' : tv === 3 ? '#2E4A7A' : '#46689E'); }
      /* the hall clock keeps the real time; the one thing here that is right */
      var d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, h = (d.getHours() % 12) + m / 60;
      hand(1192, 260, h / 12 * Math.PI * 2 - Math.PI / 2, 6, '#1A1620');
      hand(1192, 260, m / 60 * Math.PI * 2 - Math.PI / 2, 9, '#1A1620');
      Q(1192, 260, 1, 1, '#C8A04A');
      /* the chalk circle wakes when you are carrying what it wants */
      if (has('recall')) {
        var k = still() ? 1 : 0.5 + 0.5 * Math.sin(now / 600);
        QG.globalAlpha = 0.25 + 0.5 * k;
        for (var i = 0; i < 32; i++) {
          if (i > 27 && i < 30) continue;
          var a = i / 32 * Math.PI * 2;
          Q(CHALK.x + Math.round(Math.cos(a) * 17), CHALK.y + Math.round(Math.sin(a) * 9), 1, 1, '#D9B8FF');
        }
        QG.globalAlpha = 1;
      }
      if (!mv) return;
      /* the graffiti hums: a slow breathe */
      g.globalAlpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now / 1400));
      blit(g, graffitiGlow(), ox + 812 * S, oy + 262 * S, S);
      g.globalAlpha = 1;
      /* steam: the street manhole, the alley grate, the station vent */
      steam(88, 120, now, 4);
      steam(828, 386, now, 4);
      steam(1072, 700, now, 3);
      /* puddle rings */
      ripple(172, 133, now, 1300, 0); ripple(332, 104, now, 1700, 0.4);
      ripple(40, 190, now, 1500, 0.7); ripple(120, 180, now, 1900, 0.2);
      ripple(950, 314, now, 1700, 0.5);
      /* the canal moves */
      for (var ci = 0; ci < 6; ci++) {
        var cx2 = ((hash(ci) * 340 + now / (60 + ci * 9)) % 350) + 304;
        QG.globalAlpha = 0.5; Q(cx2, 470 + ci * 4, 6, 1, '#2A4A7A');
      }
      QG.globalAlpha = 1;
      /* the AC drip */
      var t = (now % 1700) / 1700;
      if (t < 0.5) Q(949, 284 + Math.round(t * 2 * 24), 1, 2, '#8AA8E0');
      /* the city far below the balustrade and the roof court, twinkling */
      for (var cw = 0; cw < 8; cw++) {
        var on = ((now / 1300 + cw * 0.37) % 1) < 0.5;
        if (on) Q(1412 + ((hash(cw * 5) * 30) | 0), 60 + ((hash(cw * 9) * 420) | 0), 1, 1, '#FFD890');
      }
      /* a leaf crossing the square */
      var lt = (now % 14000) / 14000;
      if (lt < 0.4) Q(1020 + lt / 0.4 * 340, 470 + Math.sin(lt * 30) * 6, 2, 1, '#7A5A2E');
    }
  };
  KK.kind('cityfloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var S = d.S, ox = d.sx - (e.x + 0.5) * T * S, oy = d.sy - (e.y + 1) * T * S;
      var art = roomArt(e.v);
      if (!art) return;
      /* only the part of the painting that is on screen: the margins
         around a room are mostly off it, and this is a full-screen blit */
      var x0 = ox - art.ax * S, y0 = oy - art.ay * S;
      var c0 = Math.max(0, Math.floor(-x0 / S)), r0 = Math.max(0, Math.floor(-y0 / S));
      var c1 = Math.min(art.w, Math.ceil((innerWidth - x0) / S)), r1 = Math.min(art.h, Math.ceil((innerHeight - y0) / S));
      if (c1 > c0 && r1 > r0) {
        var sm = g.imageSmoothingEnabled;
        g.imageSmoothingEnabled = false;
        g.drawImage(art.c, c0, r0, c1 - c0, r1 - r0, x0 + c0 * S, y0 + r0 * S, (c1 - c0) * S, (r1 - r0) * S);
        g.imageSmoothingEnabled = sm;
      }
      var an = ANIM[e.v];
      if (an) { qset(g, ox, oy, S); an(g, d.now, S, ox, oy, e.v); }
    },
    drawPixi: function (root, e, d) {
      KK.all.cityfloor.draw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    }
  });

  /* ═══ props ═══════════════════════════════════════════════════════
     Each is { w, h, ax, ay, paint(P), anim(e, now), light(e, d) }.
     Paint coordinates are relative to the feet point (0,0). */
  function lampPaint(P) {
    P(-4, -2, 9, 2, '#0A0910'); P(-3, -4, 7, 2, '#2A2836');
    P(-1, -36, 3, 33, '#0A0910'); P(0, -36, 1, 33, '#3A3848');
    P(-2, -12, 5, 2, '#1A1922');
    /* arm and lantern */
    P(-5, -38, 11, 2, '#0A0910'); P(-4, -38, 9, 1, '#3A3848');
    P(-4, -46, 9, 8, '#0A0910'); P(-3, -45, 7, 6, '#FFD890'); P(-2, -44, 5, 4, '#FFF0C8');
    P(-3, -45, 1, 6, '#C89A50'); P(3, -45, 1, 6, '#C89A50');
    P(-5, -48, 11, 2, '#0A0910'); P(-3, -50, 7, 2, '#2A2836'); P(0, -52, 1, 2, '#2A2836');
    fillEll(P, 0, -1, 6, 2, '#000000');
  }
  var PROPS = {
    lamp: { w: 16, h: 56, ax: 8, ay: 54, paint: function (P) { P.a(0.4); fillEll(P, 0, -1, 6, 2, '#000000'); P.a(1); lampPaint(P); },
            light: function () { return { r: 48, col: '#FFC870', glow: 0.2 }; } },

    /* the stall, back half: shelves of junk against building B */
    stallback: { w: 84, h: 44, ax: 42, ay: 40, paint: function (P) {
      P(-40, -38, 80, 38, '#120C0A');
      P(-38, -36, 76, 36, '#3A2618'); P(-38, -36, 76, 2, '#5A3C24');
      for (var s = 0; s < 3; s++) {
        var y = -26 + s * 10;
        P(-38, y, 76, 2, '#6A4A2C'); P(-38, y + 2, 76, 1, '#1A100A');
      }
      /* the junk: a bent nail, half a map, jars, a chair leg, a watch, a sock, a tiny stall */
      P(-34, -30, 1, 4, '#8A8A9A'); P(-33, -30, 2, 1, '#8A8A9A');
      P(-28, -33, 8, 7, '#C8B88A'); P(-24, -33, 4, 7, '#A8986A'); P(-27, -31, 3, 1, '#6A5A3A');
      P(-16, -32, 5, 6, '#3A5A4A'); P(-16, -33, 5, 1, '#8A8A9A'); P(-15, -30, 3, 2, '#6A9A7A');
      P(-8, -31, 5, 5, '#5A3A5A'); P(-8, -32, 5, 1, '#8A8A9A');
      P(4, -30, 10, 2, '#6A4A2C'); P(12, -31, 2, 4, '#6A4A2C');
      P(20, -31, 5, 5, '#C8A04A'); P(21, -30, 3, 3, '#E8E0C8'); P(22, -30, 1, 2, '#1A1418');
      P(28, -32, 3, 5, '#C8C0D0'); P(28, -28, 5, 2, '#C8C0D0');
      P(-34, -21, 8, 5, '#4A3A2A'); P(-35, -22, 10, 2, '#7A3A3A'); P(-33, -20, 2, 2, '#C8A04A');
      P(-22, -20, 6, 4, '#8A5A3A'); P(-12, -21, 3, 5, '#4A6A8A'); P(-8, -21, 3, 5, '#6A4A8A');
      /* the recall potion's slot (its glow is live) */
      P(2, -22, 7, 6, '#1A1422'); P(4, -24, 3, 2, '#8A8A9A');
      P(14, -21, 12, 5, '#2A2A36'); P(15, -20, 10, 1, '#8A8598');
      P(-34, -11, 18, 5, '#2A1E16'); P(-30, -10, 3, 3, '#C8A04A'); P(-24, -10, 3, 3, '#8A8A9A');
      P(-10, -11, 14, 5, '#3A2A1E'); P(8, -11, 6, 5, '#5A3A5A'); P(20, -11, 14, 5, '#2A3A2A');
      /* hanging: garlic, a lantern hook */
      P(32, -36, 1, 6, '#8A7A5A'); P(30, -30, 5, 4, '#D8D0B8');
      P.a(0.45); P(-40, -2, 80, 4, '#000000'); P.a(1);
    }, anim: function (e, now) {
      /* the one lit thing on the shelf */
      if (has('recall')) return;
      var k = still() ? 1 : 0.6 + 0.4 * Math.sin(now / 450);
      QG.globalAlpha = 0.3 * k; Q(1, -25, 9, 9, '#B892FF'); QG.globalAlpha = 1;
      Q(3, -21, 5, 4, '#B892FF'); Q(4, -20, 3, 2, '#E8D8FF'); Q(4, -23, 3, 2, '#C8C0D0');
    } },

    /* the stall, front half: the counter and the awning over it */
    stallfront: { w: 92, h: 76, ax: 46, ay: 72, paint: function (P) {
      var i;
      /* poles */
      P(-40, -56, 2, 56, '#1A120C'); P(38, -56, 2, 56, '#1A120C');
      /* the counter */
      P(-41, -15, 82, 15, '#120C0A');
      P(-40, -14, 80, 3, '#8A5A36'); P(-40, -14, 80, 1, '#B07A48');
      P(-40, -11, 80, 11, '#4A2E1E');
      for (i = -36; i < 40; i += 10) P(i, -11, 1, 11, '#3A2416');
      /* a cloth over the front, wine, with a fringe */
      P(-30, -11, 44, 7, '#5A1E2E'); P(-30, -11, 44, 1, '#7A2E40');
      for (i = -30; i < 14; i += 2) P(i, -4, 1, 2, '#5A1E2E');
      /* the till and the price board */
      P(-12, -20, 12, 6, '#0E0A08'); P(-11, -19, 10, 5, '#B08A3A'); P(-10, -19, 8, 1, '#E0C070'); P(-9, -17, 2, 1, '#3A2A10'); P(-5, -17, 2, 1, '#3A2A10');
      P(-38, -26, 14, 13, '#0E0A08'); P(-37, -25, 12, 11, '#1E2420');
      P(-35, -23, 6, 1, '#C8C8C0'); P(-35, -21, 8, 1, '#C8C8C0'); P(-35, -19, 5, 1, '#C8C8C0'); P(-28, -19, 2, 1, '#E4C46A'); P(-35, -17, 7, 1, '#C8C8C0');
      /* the awning: striped, sloping toward you, a scalloped valance */
      for (var y = -66; y < -54; y++) {
        var k = (y + 66) / 12, hw = Math.round(36 + k * 8);
        for (var x = -hw; x < hw; x += 1) {
          var band = (((x + hw) / (hw * 2) * 10) | 0) & 1;
          P(x, y, 1, 1, band ? '#E8DCC8' : '#8A2E3E');
        }
      }
      P(-44, -66, 88, 1, '#120C0A');
      for (i = -44; i < 44; i += 8) {
        var b2 = ((i + 44) / 8) & 1;
        P(i, -54, 8, 3, b2 ? '#C8BCA8' : '#6A2232');
        P(i + 1, -51, 6, 1, b2 ? '#C8BCA8' : '#6A2232'); P(i + 2, -50, 4, 1, b2 ? '#C8BCA8' : '#6A2232');
      }
      P(-44, -55, 88, 1, '#3A1A20');
      /* the string of bulbs (lit live) */
      for (i = 0; i < 11; i++) { var bx = -40 + i * 8; P(bx, -49 + ((i & 1) ? 1 : 0), 1, 1, '#2A2018'); }
      /* a paper lantern hanging at the right */
      P(30, -50, 1, 4, '#2A2018'); P(27, -46, 7, 8, '#C8602A'); P(28, -45, 5, 6, '#FF9A4A'); P(27, -46, 7, 1, '#2A1008'); P(27, -39, 7, 1, '#2A1008');
      P.a(0.4); P(-42, 0, 84, 3, '#000000'); P.a(1);
    }, anim: function (e, now) {
      for (var i = 0; i < 11; i++) {
        var on = still() ? 1 : 0.5 + 0.5 * Math.sin(now / 700 + i * 1.7);
        Q(-40 + i * 8, -48 + ((i & 1) ? 1 : 0), 1, 2, on > 0.35 ? (i % 3 ? '#FFE2A0' : '#FF9AC8') : '#6A5A40');
      }
    }, light: function () { return { r: 58, col: '#FFB45E', glow: 0.24, flicker: true }; } },

    /* the bus shelter: glass, a lit advert, a bench inside */
    shelter: { w: 52, h: 46, ax: 26, ay: 30, paint: function (P) {
      /* roof */
      P(-25, -42, 50, 4, '#0A0A10'); P(-24, -42, 48, 1, '#4A5060'); P(-24, -41, 48, 2, '#2A2E3A');
      /* back panel glass */
      P(-24, -38, 48, 36, '#0A0A10');
      P(-23, -37, 46, 34, '#1A2638');
      P.a(0.5); P(-21, -35, 2, 30, '#5A7A9A'); P(-6, -35, 1, 30, '#5A7A9A'); P.a(1);
      /* the advert, lit (a cat food advert; the cat on it is smug) */
      P(4, -36, 18, 26, '#0A0A10'); P(5, -35, 16, 24, '#CFE4F2');
      P(6, -34, 14, 8, '#7FB8D8'); P(9, -30, 6, 4, '#1A1A22'); P(9, -31, 1, 1, '#1A1A22'); P(14, -31, 1, 1, '#1A1A22'); P(10, -29, 1, 1, '#E8E070'); P(13, -29, 1, 1, '#E8E070');
      P(7, -23, 12, 2, '#3A4A7A'); P(7, -19, 8, 1, '#5A6A8A'); P(7, -17, 10, 1, '#5A6A8A');
      /* frame posts */
      P(-25, -38, 2, 38, '#2A2E3A'); P(23, -38, 2, 38, '#2A2E3A'); P(-1, -38, 2, 36, '#2A2E3A');
      /* the bench inside */
      P(-20, -10, 22, 3, '#4A505E'); P(-20, -10, 22, 1, '#6A7080'); P(-18, -7, 2, 7, '#1A1E28'); P(-2, -7, 2, 7, '#1A1E28');
      P.a(0.35); P(-25, 0, 50, 4, '#000000'); P.a(1);
    } },
    busstop: { w: 16, h: 52, ax: 8, ay: 50, paint: function (P) {
      P.a(0.4); fillEll(P, 0, -1, 5, 2, '#000000'); P.a(1);
      P(-1, -40, 2, 40, '#0A0A10'); P(0, -40, 1, 40, '#5A6070');
      fillEll(P, 0, -42, 6, 6, '#0A0A10'); fillEll(P, 0, -42, 5, 5, '#2E6AB8'); fillEll(P, 0, -42, 3, 3, '#E8ECF2');
      P(-1, -44, 2, 4, '#2E6AB8');
      P(-5, -32, 10, 12, '#0A0A10'); P(-4, -31, 8, 10, '#D8D0C0');
      /* the timetable: a drawing of a bus, carefully coloured in */
      P(-3, -29, 6, 3, '#E4C46A'); P(-3, -26, 1, 1, '#1A1A22'); P(2, -26, 1, 1, '#1A1A22'); P(-2, -28, 1, 1, '#7FB8D8'); P(0, -28, 1, 1, '#7FB8D8');
      P(-3, -24, 6, 1, '#8A8598'); P(-3, -22, 4, 1, '#8A8598');
    } },
    bench: { w: 52, h: 26, ax: 26, ay: 22, paint: function (P) {
      P.a(0.4); P(-23, -1, 46, 3, '#000000'); P.a(1);
      P(-22, -14, 44, 2, '#0A0806'); P(-21, -14, 42, 1, '#7A5236');
      P(-22, -11, 44, 2, '#0A0806'); P(-21, -11, 42, 1, '#6A4A30');
      P(-22, -7, 44, 4, '#0A0806'); P(-21, -7, 42, 2, '#8A6038'); P(-21, -5, 42, 1, '#5A3A22');
      P(-20, -14, 2, 14, '#1A1A22'); P(18, -14, 2, 14, '#1A1A22'); P(-20, -14, 1, 14, '#3A3A48'); P(18, -14, 1, 14, '#3A3A48');
    } },
    /* the cat, asleep on the bench — and it is the same cat in the alley */
    cat: { w: 20, h: 14, ax: 10, ay: 12, paint: function (P) {
      P(-5, -8, 10, 4, '#07070A'); P(-6, -7, 12, 3, '#07070A'); P(-4, -9, 7, 1, '#07070A');
      P(3, -10, 4, 3, '#07070A'); P(3, -11, 1, 1, '#07070A'); P(6, -11, 1, 1, '#07070A');
      P(-4, -9, 5, 1, '#1E1A26');
      P(4, -9, 1, 1, '#2A2632'); P(6, -9, 1, 1, '#2A2632');
    }, anim: function (e, now) {
      /* the tail flicks, now and then; breathing, always */
      var flick = !still() && (now % 5200) < 400;
      Q(-8, flick ? -9 : -6, 3, 1, '#07070A'); Q(-9, flick ? -10 : -5, 1, 1, '#07070A');
      var br = still() ? 0 : ((now / 900) | 0) & 1;
      Q(-4, -9 - br, 6, 1, '#07070A');
      if (e.awake) { var bl = !still() && (now % 4100) < 140; Q(4, -9, 1, 1, bl ? '#07070A' : '#E8E070'); Q(6, -9, 1, 1, bl ? '#07070A' : '#E8E070'); }
    } },
    planter: { w: 20, h: 26, ax: 10, ay: 22, paint: function (P) {
      P.a(0.4); fillEll(P, 0, -1, 8, 2, '#000000'); P.a(1);
      P(-7, -9, 14, 9, '#0A0910'); P(-6, -8, 12, 7, '#3A3848'); P(-6, -8, 12, 1, '#55526A');
      fillEll(P, 0, -13, 8, 6, '#0E1A12'); fillEll(P, 0, -14, 7, 5, '#1E3A26');
      P(-4, -17, 3, 2, '#2E5A36'); P(1, -15, 3, 2, '#2E5A36'); P(-2, -12, 2, 1, '#2E5A36');
      P(-3, -16, 1, 1, '#C85A8A'); P(3, -13, 1, 1, '#C85A8A'); P(0, -18, 1, 1, '#E8E070');
    } },
    bin: { w: 14, h: 22, ax: 7, ay: 18, paint: function (P) {
      P.a(0.4); fillEll(P, 0, -1, 6, 2, '#000000'); P.a(1);
      P(-5, -14, 10, 14, '#0A0A10'); P(-4, -13, 8, 12, '#2E3442');
      for (var i = -3; i < 4; i += 2) P(i, -12, 1, 10, '#222834');
      P(-6, -16, 12, 3, '#0A0A10'); P(-5, -16, 10, 1, '#5A6070');
      P(-2, -18, 3, 2, '#C8C0B0'); P(1, -17, 2, 1, '#6A8A5A');
    } },
    hydrant: { w: 12, h: 16, ax: 6, ay: 14, paint: function (P) {
      P.a(0.4); fillEll(P, 0, -1, 4, 1, '#000000'); P.a(1);
      P(-3, -10, 6, 10, '#3A0E14'); P(-2, -10, 4, 10, '#9A2A2A'); P(-1, -10, 1, 10, '#C84A3A');
      P(-4, -7, 8, 2, '#7A1E22'); P(-3, -12, 6, 2, '#7A1E22'); P(-1, -13, 2, 1, '#C84A3A');
      P(-4, -2, 8, 2, '#3A0E14');
    } },
    axe: { w: 1, h: 1, ax: 0, ay: 0, paint: function () {}, sheet: 'axe', lift: 14 },

    /* ── the alley ── */
    dumpster: { w: 36, h: 32, ax: 8, ay: 28, paint: function (P) {
      P.a(0.45); P(-8, -1, 32, 3, '#000000'); P.a(1);
      P(-8, -22, 32, 22, '#0A0C0A');
      P(-7, -21, 30, 20, '#2A4A36'); P(-7, -21, 30, 1, '#3E6A4E');
      for (var i = -5; i < 22; i += 6) P(i, -18, 1, 15, '#1E3628');
      P(-8, -26, 32, 5, '#0A0C0A'); P(-7, -26, 30, 3, '#3A5A44'); P(-7, -26, 30, 1, '#5A8A66');
      P(-2, -14, 10, 4, '#C8C0A8'); P(-1, -13, 8, 1, '#7A2A2A');
      P(2, -10, 4, 2, '#B892FF');
      P(-9, -3, 3, 3, '#07070A'); P(21, -3, 3, 3, '#07070A');
    } },
    crates: { w: 20, h: 30, ax: 10, ay: 26, paint: function (P) {
      P.a(0.4); P(-9, -1, 18, 3, '#000000'); P.a(1);
      function crate(x, y, s) {
        P(x, y, s, s, '#1A100A'); P(x + 1, y + 1, s - 2, s - 2, '#6A4A2E'); P(x + 1, y + 1, s - 2, 1, '#8A6A42');
        for (var i = 2; i < s - 2; i++) P(x + i, y + i, 1, 1, '#4A3220');
        P(x + 1, y + (s >> 1), s - 2, 1, '#4A3220');
      }
      crate(-8, -14, 16); crate(-6, -25, 12);
    } },
    pallets: { w: 22, h: 24, ax: 11, ay: 20, paint: function (P) {
      P.a(0.4); P(-10, -1, 20, 3, '#000000'); P.a(1);
      for (var i = 0; i < 4; i++) { P(-9, -4 - i * 4, 18, 3, '#1A120A'); P(-8, -4 - i * 4, 16, 2, i & 1 ? '#7A5A38' : '#6A4A2E'); }
      P(-9, -18, 18, 1, '#8A6A42');
    } },
    bags: { w: 52, h: 22, ax: 24, ay: 18, paint: function (P) {
      P.a(0.4); P(-24, -1, 48, 3, '#000000'); P.a(1);
      var B = [[-20, 9], [-8, 11], [6, 10], [16, 8]];
      for (var i = 0; i < B.length; i++) {
        var x = B[i][0], r = B[i][1] >> 1;
        fillEll(P, x + r, -r - 1, r + 1, r, '#07070A');
        fillEll(P, x + r, -r - 1, r, r - 1, '#1A1A22');
        P(x + r - 2, -r * 2 + 1, 3, 1, '#3A3A4A'); P(x + r, -r * 2 - 1, 1, 2, '#07070A');
      }
      P(-2, -6, 6, 4, '#C8A04A'); P(-1, -5, 4, 1, '#8A5A2A');
    } },
    barrel: { w: 16, h: 22, ax: 8, ay: 18, paint: function (P) {
      P.a(0.4); fillEll(P, 0, -1, 7, 2, '#000000'); P.a(1);
      P(-6, -14, 12, 14, '#0A0A10'); P(-5, -13, 10, 12, '#3A2A3A'); P(-5, -10, 10, 1, '#1A141A'); P(-5, -4, 10, 1, '#1A141A');
      fillEll(P, 0, -14, 6, 2, '#0A0A10'); fillEll(P, 0, -14, 5, 1, '#2A2028');
      P(-3, -9, 2, 4, '#5A4A5A');
    } },
    bulb: { w: 1, h: 1, ax: 0, ay: 0, paint: function () {},
            light: function () { return { r: 54, col: '#FFD890', glow: 0.24, flicker: true }; } },
    neonglow: { w: 1, h: 1, ax: 0, ay: 0, paint: function () {},
            light: function () { return { r: 46, col: '#B892FF', glow: 0.16 }; } },
    neonpink: { w: 1, h: 1, ax: 0, ay: 0, paint: function () {},
            light: function () { return { r: 40, col: '#FF6BD6', glow: 0.14 }; } },
    none: { w: 1, h: 1, ax: 0, ay: 0, paint: function () {} },
    /* ── the square ── */
    fountain: { w: 96, h: 104, ax: 48, ay: 72, paint: function (P) {
      var i;
      /* the basin: stepped stone ellipses, dry, leaves in the bottom */
      fillEll(P, 0, -32, 42, 27, '#07070C');
      fillEll(P, 0, -33, 41, 26, '#4A4658');
      fillEll(P, 0, -34, 39, 24, '#5E5A70');
      fillEll(P, 0, -35, 35, 21, '#2A2834');
      fillEll(P, 0, -34, 34, 19, '#1E1C26');
      /* where the water used to stand: a tide line, moss, a crack */
      fillEll(P, 0, -31, 30, 14, '#22202A');
      for (i = 0; i < 70; i++) {
        var ta = i / 70 * Math.PI * 2;
        P(Math.round(Math.cos(ta) * 30), -31 + Math.round(Math.sin(ta) * 14), 1, 1, i % 4 ? '#3A3846' : '#2E4A36');
      }
      P.a(0.55); fillEll(P, 0, -32, 26, 12, '#1E3A5E'); P.a(1);
      for (i = 0; i < 10; i++) P(18 + i, -38 + ((i * 7) % 3) + (i >> 1), 1, 1, '#0E0D14');
      for (i = 0; i < 18; i++) P(-26 + ((hash(i * 3) * 52) | 0), -44 + ((hash(i * 7) * 22) | 0), 2, 1, i % 3 ? '#4A3424' : '#6A4A2A');
      /* the upper bowl, on the pedestal, also dry */
      fillEll(P, 0, -50, 13, 5, '#07070C'); fillEll(P, 0, -51, 12, 4, '#5E5A70'); fillEll(P, 0, -51, 10, 3, '#2A2834');
      P(-12, -49, 25, 1, '#3E3A50');
      /* the lip's highlight and its near face */
      for (i = -40; i <= 40; i++) {
        var k = 1 - (i * i) / (41 * 41), yy = Math.round(26 * Math.sqrt(Math.max(0, k)));
        P(i, -33 + yy, 1, 4, '#33303E');
        P(i, -33 + yy, 1, 1, '#6A667C');
      }
      /* the pedestal and the statue: a figure with a raised fist, very sure */
      P(-8, -42, 16, 10, '#07070C'); P(-7, -42, 14, 9, '#4E4A60'); P(-7, -42, 14, 1, '#6E6A84');
      P(-5, -46, 10, 4, '#3E3A50'); P(-5, -46, 10, 1, '#5E5A74');
      P(-4, -64, 8, 18, '#07070C'); P(-3, -63, 6, 17, '#5A566E'); P(-3, -63, 2, 17, '#6E6A86');
      P(-2, -70, 5, 6, '#07070C'); P(-1, -69, 3, 4, '#6E6A86');
      P(2, -76, 3, 12, '#07070C'); P(3, -75, 1, 10, '#6E6A86'); P(2, -79, 4, 4, '#07070C'); P(3, -78, 2, 2, '#7E7A96');
      P(-6, -60, 3, 8, '#07070C'); P(-5, -59, 1, 6, '#5A566E');
      P(-3, -48, 2, 2, '#07070C'); P(1, -48, 2, 2, '#07070C');
      /* a plaque on the near face */
      P(-6, -12, 12, 5, '#07070C'); P(-5, -11, 10, 3, '#8A7A4A'); P(-4, -10, 8, 1, '#C8A04A');
      /* a single coin, which is the whole of the wishing */
      P(12, -40, 2, 1, '#C8A04A');
    }, light: function () { return null; },
      anim: function (e, now) {
      /* a slow drip off the statue, and a sheen that moves. the
         fountain is not dry any more; it is just shy. */
      if (still()) return;
      var dt = (now % 900) / 900;
      if (dt < 0.5) Q(0, -52 + Math.round(dt * 2 * 14), 1, 2, '#9FC4EE');
      for (var i = 0; i < 3; i++) {
        var t = ((now / 1400 + i / 3) % 1);
        QG.globalAlpha = 0.7 * (1 - t);
        Q(-20 + ((t * 40) | 0), -40 + ((i * 5) % 4), 3, 1, '#9FC4EE');
      }
      QG.globalAlpha = 1;
    } },
    tree: { w: 44, h: 66, ax: 22, ay: 62, paint: function (P) {
      P.a(0.45); fillEll(P, 0, -1, 12, 3, '#000000'); P.a(1);
      P(-8, -8, 16, 8, '#07070C'); P(-7, -7, 14, 6, '#3A3848'); P(-7, -7, 14, 1, '#56546A');
      P(-1, -26, 3, 19, '#1A120E'); P(0, -26, 1, 19, '#3A2A20'); P(-4, -30, 2, 6, '#1A120E'); P(3, -32, 2, 7, '#1A120E');
      fillEll(P, 0, -36, 18, 14, '#0A120E');
      fillEll(P, -7, -40, 10, 9, '#0A120E'); fillEll(P, 8, -42, 9, 8, '#0A120E');
      fillEll(P, 0, -36, 17, 13, '#182A20');
      fillEll(P, -7, -40, 9, 8, '#1E3426'); fillEll(P, 8, -42, 8, 7, '#1E3426');
      fillEll(P, -5, -43, 7, 5, '#26422E'); fillEll(P, 7, -46, 5, 3, '#2A4A34'); fillEll(P, 2, -33, 8, 5, '#22392A');
      for (var i = 0; i < 22; i++) P(-15 + ((hash(i * 5) * 30) | 0), -50 + ((hash(i * 9) * 24) | 0), 2, 1, i % 5 ? '#3A6446' : '#6A4A2A');
      P.a(0.5); fillEll(P, 2, -27, 14, 4, '#07070C'); P.a(1);
      P(-1, -26, 3, 19, '#1A120E'); P(0, -26, 1, 19, '#3A2A20');
    } },
    chalk: { w: 1, h: 1, ax: 0, ay: 0, paint: function () {},
             light: function () { return (has('recall') && !flagged('used_recall')) ? { r: 32, col: '#B892FF', glow: 0.2 } : null; } }
  };

  function sprite(e) {
    var p = PROPS[e.v];
    if (!p) return null;
    return bake('prop:' + e.v, p.w + 2, p.h + 2, p.ax + 1, p.ay + 1, p.paint);
  }

  KK.kind('cityprop', {
    interactive: function (e) {
      return typeof e.run === 'function' || !!e.lines;
    },
    fire: function (e, sys) {
      if (typeof e.run === 'function') { e.run(sys.api); return; }
      /* lines talk exactly like an npc: same resume, same textbox guard */
      var N = KK.all && KK.all.npc;
      if (e.lines && N && N.fire) N.fire(e, sys);
    },
    draw: function (g, e, d) {
      var p = PROPS[e.v];
      if (!p) {
        /* missing art is LOUD */
        g.fillStyle = '#FF00A0'; g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S);
        return;
      }
      if (p.sheet) {
        var sh = NEU.sheets && NEU.sheets[p.sheet];
        if (sh && NEU.sheetDraw) {
          var lift = p.lift * d.S;
          NEU.sheetDraw(g, p.sheet, d.sx, d.sy - lift, { scale: Math.max(1, Math.round(d.S / 3)), anchor: 'feet', now: d.now });
          /* a glint that runs along the blade every few seconds */
          if (!still() && (d.now % 3600) < 300) {
            var k = (d.now % 3600) / 300;
            g.fillStyle = '#FFFFFF';
            g.fillRect(d.sx + Math.round((-6 + k * 12) * d.S), d.sy - lift - Math.round((9 + k * 2) * d.S), d.S, d.S);
          }
        }
        return;
      }
      /* e.dx / e.dy (world units) seat a prop off its cell: the cat on the lid */
      var X = d.sx + (e.dx || 0) * d.S, Y = d.sy - (e.dy || 0) * d.S;
      var s = sprite(e);
      if (s) blit(g, s, X, Y, d.S);
      if (p.anim) { qset(g, X, Y, d.S); p.anim(e, d.now); }
    },
    drawPixi: function (root, e, d) {
      var p = PROPS[e.v];
      if (p && p.sheet) {
        var sh = NEU.sheets && NEU.sheets[p.sheet];
        if (sh && NEU.sheetDrawPixi) {
          var lift = p.lift * d.S;
          NEU.sheetDrawPixi(root, p.sheet, d.sx, d.sy - lift, { scale: Math.max(1, Math.round(d.S / 3)), anchor: 'feet', now: d.now });
          if (!still() && (d.now % 3600) < 300) {
            var k = (d.now % 3600) / 300;
            root.addChild(new NEU.gfx.pixi.Graphics()
              .rect(d.sx + Math.round((-6 + k * 12) * d.S), d.sy - lift - Math.round((9 + k * 2) * d.S), d.S, d.S)
              .fill(0xFFFFFF));
          }
        }
        return;
      }
      KK.all.cityprop.draw(NEU.engineLook.pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    width: function () { return 0; },
    light: function (e, d) { var p = PROPS[e.v]; return p && p.light ? p.light(e, d) : null; }
  });

  NEU.lookCity = { rooms: ROOMS, props: PROPS, roomArt: roomArt, _cache: cache };
})();
