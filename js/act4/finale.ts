/* finale.js — the figure's beam over a broken bridge at night, the fall,
   then the skeleton by the brazier.
   Reduced motion is a fade onto that still frame. The kernel owns the clock. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};

  var W = 480, H = 270;
  var START = 54, REST = 191, FIRE = 225;   /* top of the hero, 52 px tall; the fire's rim */
  /* Owner decision A2: skin-dissolve burst and particles keep snail-acid green (matches snail.ts). */
  var ACID_LO = '#39FF6A', ACID_HI = '#9AFF8A';
  var GRANTS = ['phaseslayer', 'pulse_rifle', 'exoblade', 'magnomaly'];

  var live = false, age = 0, beam = 0, skin = 1, bodyY = START, fade = 1;
  var still = false, granted = false, shook = false, hitOnce = false, burstOnce = false, fxT = -1;
  var parts = [], shedT = 0, shedN = 0;
  /* after the gift: 'play' -> 'rest' (by the fire) -> 'credits' -> 'last' -> the village, at peace */
  var phase = 'play', pt = 0, holdT = -1, rollEl = null, skipEl = null;
  var REST_FOR = 4.5, LINE_EVERY = 0.7, AFTER_ROLL = 5, LAST_FOR = 3.5, HOLD_SKIP = 1;
  var root = null, wordEl = null, g = null, cv = null, off = null;

  function reduced() {
    return !!(NEU.motion && NEU.motion.reduced && NEU.motion.reduced());
  }
  function noFlash() {
    return !!(NEU.juice && (NEU.juice.noFlash || NEU.juice.flashCalm)) ||
      !!(NEU.motion && NEU.motion.calmFlash && NEU.motion.calmFlash());
  }
  function routeKey(e) {
    var key = e.key || '';
    if (NEU.keys && NEU.keys.route) {
      var r = NEU.keys.route(key, null);
      if (r.swallow) return '';
      key = r.to || key;
    }
    if (key.length === 1) key = key.toLowerCase();
    return key;
  }
  function snapshot() {
    var copy = [], i;
    for (i = 0; i < parts.length; i++) copy.push({ x: parts[i].x, y: parts[i].y });
    return {
      beam: beam, skin: skin, bodyY: bodyY, fireY: FIRE, fade: fade,
      still: still, granted: granted, shook: shook, parts: copy, phase: phase
    };
  }
  function grant(quiet?) {
    var i;
    if (granted) return;
    granted = true;
    still = true;
    if (NEU.settings && NEU.settings.debug) NEU.settings.debug.log('finale', 'grant ' + GRANTS.join(','));
    if (NEU.save) for (i = 0; i < GRANTS.length; i++) NEU.save.give(GRANTS[i]);
    if (NEU.juice && NEU.juice.hit) NEU.juice.hit('large');
    if (!quiet && NEU.talk) NEU.talk(['Supreme.', 'the snails are done.'], 'figure');
  }
  function credits() {
    var t = Math.floor(NEU.save && NEU.save.playtime ? NEU.save.playtime() : 0), stats = [];
    if (t >= 60) stats.push('time played ' + (t >= 3600 ? Math.floor(t / 3600) + 'h ' : '') + Math.floor(t % 3600 / 60) + 'm');
    if (NEU.diff && NEU.diff.name) stats.push(String(NEU.diff.name()).toLowerCase());
    if (NEU.chase && NEU.chase.catches) stats.push('caught ' + NEU.chase.catches + 'x');
    return [
      'design, code, art direction, music: neu',
      'undertale + deltarune sprites: toby fox',
      'terraria boss reference, exo art + audio: the calamity team',
      'boss mechanics: infernum (javyz), wrath of the machines (lucille karma)',
      'arrow art: the funkin\' crew',
      'fonts: jayvee enaguas, determination mono',
      'vfx bursts: un tied games. cc0 shots: opengameart',
      'undertale webfont kit: carter sande',
      stats.join('  ·  ')
    ].filter(Boolean);
  }
  function setPhase(p) {
    phase = p; pt = 0;
    if (!root) return;
    if (p === 'rest') { shed = []; power = 0; }
    if (p === 'credits' || p === 'last') {
      if (!rollEl) {
        rollEl = document.createElement('div'); rollEl.className = 'finale__roll'; root.appendChild(rollEl);
        skipEl = document.createElement('p'); skipEl.className = 'finale__skip'; root.appendChild(skipEl);
      }
      rollEl.textContent = '';
      (p === 'last' ? ['the village sleeps easy. go on.'] : credits()).forEach(function (s) {
        var line = document.createElement('p'); line.textContent = s; if (p === 'credits' && !reduced()) line.style.visibility = 'hidden'; rollEl.appendChild(line);
      });
      skipEl.hidden = p === 'last';
      skipEl.textContent = 'hold ' + (NEU.keys && NEU.keys.label ? NEU.keys.label('z') : 'z') + ' to skip';
    }
  }
  /* the story after the beam. A box on screen holds it. */
  function after(t) {
    var i, n;
    if (phase === 'play') {
      if (granted && !(NEU.tboxOpen && NEU.tboxOpen())) setPhase('rest');
      return;
    }
    pt += t;
    if (phase === 'rest') { if (pt > REST_FOR) setPhase('credits'); return; }
    if (phase === 'last') { if (pt > LAST_FOR) close(); return; }
    n = rollEl ? rollEl.children.length : 0;
    for (i = 0; i < n; i++) if (pt > i * LINE_EVERY) rollEl.children[i].style.visibility = '';
    if (holdT >= 0) {
      holdT += t;
      if (skipEl) skipEl.style.setProperty('--hold', Math.min(100, Math.round(holdT / HOLD_SKIP * 10) * 10) + '%');
    } else if (skipEl) skipEl.style.setProperty('--hold', '0%');
    if (holdT >= HOLD_SKIP || pt > n * LINE_EVERY + AFTER_ROLL) { holdT = -1; setPhase('last'); }
  }
  /* any way out of the ending is the ending: the village is at peace */
  function settle() {
    if (!NEU.save || !NEU.save.flagged || !NEU.save.flagged('draedon_won')) return;   /* a rewatch before the fight stamps nothing */
    NEU.save.flag('s_figure', 1); NEU.save.flag('finale_seen', 1); NEU.save.flag('s_lockdown', 0);
    if (NEU.chase) NEU.chase.over = true;
    var E = NEU.engine;
    if (E && E.running && E.room === 's_village' && E.warp) E.warp('s11_elder', 'north');
    else if (NEU.save.capture) NEU.save.capture();
  }
  function spawnAcid() {
    if (parts.length) return;
    parts.push({ x: HX - 12, y: REST + 6, vx: 72, vy: -36, c: ACID_LO });
    parts.push({ x: HX + 18, y: REST + 18, vx: -54, vy: 27, c: ACID_HI });
    parts.push({ x: HX, y: REST + 28, vx: 33, vy: -18, c: ACID_LO });
    if (!burstOnce && NEU.juice && NEU.juice.burst) {
      burstOnce = true;
      fxT = 0;
      NEU.juice.burst(HX, REST + 20, 12, ACID_LO, 90);
    }
  }
  function play(t) {
    var u, i;
    age += t;
    if (!hitOnce && NEU.juice && NEU.juice.hit) { hitOnce = true; NEU.juice.hit('large'); }
    if (age < 1.4) {
      beam = age / 1.4;
      bodyY = START;
      skin = 1;
    } else if (age < 2.2) {
      beam = 1;
      u = (age - 1.4) / 0.8;
      bodyY = START + (REST - START) * u;
      skin = 1;
    } else {
      beam = 1;
      bodyY = REST;
      u = (age - 2.2) / 1.6;
      if (u >= 1) skin = 0;
      else skin = u < 0 ? 1 : 1 - u;
      spawnAcid();
      if (!reduced()) {
        for (i = 0; i < parts.length; i++) {
          parts[i].x += parts[i].vx * t;
          parts[i].y += parts[i].vy * t;
        }
      }
      if (skin === 0) grant();
    }
    if (fxT >= 0) { fxT += t; if (fxT > 0.9) fxT = -1; }
    if (still) power = Math.max(0, power - t / 1.6);   /* spent: the light goes out and leaves him the fire */
    tickShed(t);
    fade = 1;
  }
  function calm(t) {
    var i;
    age += t;
    beam = 1;
    bodyY = REST;
    skin = 0;
    fade = age / 0.45;
    if (fade >= 1) { fade = 1; still = true; grant(); }
    if (fxT >= 0) { fxT += t; if (fxT > 0.9) fxT = -1; }
    if (!parts.length) {
      for (i = 0; i < 3; i++) parts.push({ x: HX - 14 + i * 14, y: REST + 8, vx: 0, vy: 0, c: ACID_LO });
    }
  }
  /* ── art: 480 x 270. Static planes are baked once per light level; the frame is composed on one canvas ──── */
  var SIT = 22, FLOOR = 243, HX = 213, FIRE_X = 284, FIRE_Y = 224, MOON_X = 132, MOON_Y = 48, MOON_R = 27;
  var ORX = 100, ORY = 130, SLOPE = (START + 37 - ORY) / (HX - ORX);   /* the beam: a straight line from the palm through the chest */
  var art = null, shed = [], embers = [], power = 1, cv2 = null, c2 = null;
  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function hs(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function F(c, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return;
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function noise(x, y, s) {
    var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a, b;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    a = hs(i, j, s) * (1 - u) + hs(i + 1, j, s) * u; b = hs(i, j + 1, s) * (1 - u) + hs(i + 1, j + 1, s) * u;
    return a * (1 - v) + b * v;
  }
  function fbm(x, y, s) { return noise(x, y, s) * 0.56 + noise(x * 2.1, y * 2.1, s + 1) * 0.29 + noise(x * 4.3, y * 4.3, s + 2) * 0.15; }
  /* col(x, y) -> a colour or '' ; written as horizontal runs */
  function bake(w, h, col) {
    var c = mk(w, h), k = c.getContext('2d'), x, y, a, p, q;
    for (y = 0; y < h; y++) for (x = 0; x < w; x = a) {
      p = col(x, y); a = x + 1;
      while (a < w && (q = col(a, y)) === p) a++;
      if (p) F(k, x, y, a - x, 1, p);
    }
    return c;
  }
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, k) {
    var p = hex(a), q = hex(b), i, s = '#';
    for (i = 0; i < 3; i++) s += (256 + Math.round(p[i] + (q[i] - p[i]) * k)).toString(16).slice(1);
    return s;
  }

  /* ── painter: material, tone and height per px; lit() turns them into hard tones under moon, fire and beam ── */
  var STO = 1, CLO = 2, IRO = 3, BAN = 4, GOL = 5, SKN = 6, INK = 7, EYE = 8, WOD = 9, MOS = 10;
  /* per material: by moon, by fire, by beam */
  var RAMP: any = {
    1: [['#0d0a1d', '#191433', '#282049', '#3a305f', '#504578', '#6e6396', '#9a90bc'], ['#150a1a', '#2b1528', '#4b2632', '#75393a', '#a65a3e', '#d98f50', '#f9cd84'], ['#0f0a24', '#1e123e', '#341d63', '#50308c', '#7650b8', '#a282e0', '#d6bfff']],
    2: [['#0A080E', '#100E16', '#1E1828', '#2A2236', '#3b3050', '#574874', '#8576a6'], ['#0A080E', '#1a0f18', '#331a28', '#552a34', '#85443c', '#bd7048', '#eeb06a'], ['#0A080E', '#100E16', '#1E1828', '#35225a', '#5b3a94', '#9268d8', '#d9c0ff']],
    3: [['#08070f', '#14121f', '#232034', '#36324c', '#514c6c', '#7a7698', '#b4b0cc'], ['#120810', '#2a1218', '#54241e', '#8a4226', '#c87032', '#f2a850', '#ffe29a'], ['#0c081c', '#1c1236', '#34205c', '#543a8a', '#7e60bc', '#ac90e6', '#e4d4ff']],
    4: [['#1a0818', '#340e2a', '#54163a', '#76224a', '#983458', '#b85870', '#d88c96'], ['#260a14', '#4a101e', '#7c1c28', '#b03230', '#dc5a3c', '#f48c54', '#ffc486'], ['#1c0828', '#381046', '#5c1c68', '#842e8a', '#ac50ac', '#d082d0', '#f0bcf0']],
    5: [['#241630', '#46304a', '#74545c', '#a8845e', '#cfb074', '#ecd9a0', '#fff6d8'], ['#3a1a14', '#6e341a', '#a85c24', '#dc9238', '#f8c458', '#ffe694', '#fffbe0'], ['#24123e', '#4a2c6a', '#7c5494', '#b088b8', '#d8b8d8', '#f0dcf4', '#fffaff']],
    6: [['#2c2140', '#4c3c60', '#776488', '#a490ac', '#cdbccc', '#ebdfe4', '#fffaf4'], ['#3a1a20', '#6c3430', '#a86048', '#dc9468', '#f8c490', '#ffe6c0', '#fffaf0'], ['#2a1a4c', '#4e3580', '#7c5cb4', '#ac8ee0', '#d2bcf8', '#ece0ff', '#ffffff']],
    7: [['#05040B', '#05040B', '#05040B', '#05040B', '#05040B', '#05040B', '#05040B']],
    8: [['#E4E0D4', '#E4E0D4', '#E4E0D4', '#E4E0D4', '#E4E0D4', '#E4E0D4', '#E4E0D4']],
    9: [['#120a18', '#231530', '#3a2444', '#573a58', '#7a566e', '#a08088', '#cbb0ac'], ['#1c0a10', '#3c1a1a', '#683020', '#9c502a', '#ce7e3e', '#f0b264', '#ffe0a0'], ['#160c28', '#2a1846', '#46296a', '#6a4494', '#946abe', '#bc98e4', '#e8d6ff']],
    10: [['#0a1020', '#12202e', '#1c3440', '#2a4e52', '#417066', '#669678', '#9cc094'], ['#14100e', '#2c2414', '#4c421c', '#766a28', '#a89838', '#d8c858', '#f4ec94'], ['#100e2a', '#1e204c', '#323a72', '#4c5c98', '#7088bc', '#9cb4dc', '#d0e0ff']]
  };
  RAMP[7][1] = RAMP[7][2] = RAMP[7][0]; RAMP[8][1] = RAMP[8][2] = RAMP[8][0];
  var mat, tone, high, pw, ph;
  function sheet(w, h) { pw = w; ph = h; mat = new Uint8Array(w * h); tone = new Float32Array(w * h); high = new Float32Array(w * h); }
  function P(x, y, m, t, z) {
    if (x < 0 || y < 0 || x >= pw || y >= ph) return;
    var i = y * pw + x; mat[i] = m; tone[i] = t; high[i] = z;
  }
  function R(x, y, w, h, m, t, z) { for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) P(i, j, m, t, z); }
  function inside(poly, x, y) {
    var i, j, a, b, hit = false;
    for (i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      a = poly[i]; b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
  }
  function lit(ox, oy, beamK) {
    var M = mat, T = tone, Z = high, w = pw, h = ph;
    function zed(x, y, z) { return x < 0 || y < 0 || x >= w || y >= h ? z : M[y * w + x] ? Z[y * w + x] : z - 3; }
    return bake(w, h, function (x, y) {
      var i = y * w + x, m = M[i], z, nx, ny, X, Y, t, dx, dy, d, f, b, k, r;
      if (!m) return '';
      z = Z[i]; X = x + ox; Y = y + oy; t = T[i];
      nx = clamp((zed(x + 1, y, z) - zed(x - 1, y, z)) * 0.4, -1, 1); ny = clamp((zed(x, y + 1, z) - zed(x, y - 1, z)) * 0.4, -1, 1);   /* + = faces left, + = faces up */
      dx = FIRE_X - X; dy = FIRE_Y - 14 - Y; d = Math.hypot(dx, dy) || 1;
      f = Math.max(0, 1 - d / 128); f = f * (0.75 + 0.7 * -(nx * dx + ny * dy) / d);
      k = clamp(((X - ORX) + (Y - ORY) * SLOPE) / (1 + SLOPE * SLOPE), 0, 400);
      dx = ORX + k - X; dy = ORY + k * SLOPE - Y; d = Math.hypot(dx, dy) || 1;
      b = Math.max(0, 1 - d / 215) * 0.8 + Math.max(0, 1 - Math.hypot(ORX - X, ORY - Y) / 90) * 0.5;
      b = beamK * b * (0.62 + 0.75 * -(nx * dx + ny * dy) / d);
      if (f > b && f > 0.1) { r = 1; t += f * 3.4 - 0.2; }
      else if (b > 0.14) { r = 2; t += b * 3.1 - 0.3; }
      else { r = 0; t += (nx * 0.5 + ny * 0.86) * 0.9; }
      return RAMP[m][r][clamp(Math.floor(t), 0, 6)];
    });
  }
  /* one dressed stone out of a coursed wall: sets block tone and height for a px */
  function masonry(x, y, bw, bh, s, base, z) {
    var r = Math.floor(y / bh), ww = bw + Math.floor(hs(r, 3, s) * 5), u = x + Math.floor(hs(r, 1, s) * bw), c = Math.floor(u / ww), a = u - c * ww, b = y - r * bh, q = hs(c, r, s + 2);
    if (a === 0 || b === 0) return [base - 1.3, z - 2];
    if (q > 0.86 && a < 4 && b > bh - 4) return [base - 0.9, z - 1.5];   /* a chipped corner */
    return [base + (q - 0.5) * 0.9 + (q > 0.7 && b > 2 && b < bh - 2 && a > 3 && a < ww - 4 && (a + b * 2) % 9 < 2 ? -0.5 : 0), z + (a === 1 || b === 1 ? -0.4 : 0)];
  }

  function bakeSky() {
    var SKY = ['#0c0920', '#110c2a', '#171034', '#1f153f', '#291b4c', '#362358', '#472d64', '#5c3a6e'], NEB = ['#1e1446', '#2c1a5c', '#43257a', '#663694', '#9252a6'];
    var HOLES = [[-9, -8, 5], [5, -13, 3], [-14, 5, 4], [2, 4, 6], [-4, 15, 4], [12, -4, 3], [11, 11, 3]];
    return bake(W, 240, function (x, y) {
      var dx = x + 0.5 - MOON_X, dy = y + 0.5 - MOON_Y, d = Math.hypot(dx, dy), i, q, n, m, a;
      if (d < MOON_R) {
        q = Math.hypot(dx + 9, dy + 5);   /* a waning gibbous: the shadow side is on the right */
        a = q < 21 ? 0 : q < 27 ? 1 : q < 31 ? 2 : 3;
        if (a < 3) for (i = 0; i < HOLES.length; i++) { n = Math.hypot(dx - HOLES[i][0], dy - HOLES[i][1]); if (n < HOLES[i][2]) { a += dx - HOLES[i][0] + dy - HOLES[i][1] < -HOLES[i][2] * 0.5 ? 2 : 1; break; } }
        return ['#fff6e2', '#ecdcee', '#c3addc', '#8a72b6', '#6a549a'][Math.min(4, a)];
      }
      q = y / 236 * 7.4 + (noise(x / 40, y / 9, 4) - 0.5) * 0.7;
      m = 1 - Math.abs(y - (x * 0.24 - 4) - (noise(x / 70, 2, 9) - 0.5) * 50) / 78;
      n = m > 0 ? fbm(x / 58 + y / 90, y / 24 - x / 110, 21) * 0.95 + m * 0.42 : 0;
      a = d < 33 ? 3 : d < 41 ? 2 : d < 52 ? 1 : 0;   /* the moon lifts whatever is behind it, cloud or clear sky */
      if (n > 0.66) return NEB[Math.min(4, (n > 0.98 ? 4 : n > 0.9 ? 3 : n > 0.82 ? 2 : n > 0.74 ? 1 : 0) + a)];
      return SKY[clamp(Math.floor(q) + a, 0, 7)];
    });
  }
  function bakeStars() {
    var out = [], g0, l, i, x, y, c;
    for (l = 0; l < 3; l++) {
      c = mk(W, 170); g0 = c.getContext('2d');
      for (i = 0; i < (l ? 16 : 90); i++) {
        x = Math.floor(hs(i, l, 31) * W); y = Math.floor(Math.pow(hs(i, l, 33), 1.3) * 160);
        if (Math.hypot(x - MOON_X, y - MOON_Y) < 42) continue;
        if (!l) F(g0, x, y, i % 5 ? 1 : 2, i % 5 ? 1 : 2, i % 3 ? '#8d82b8' : '#d9d0f2');
        else { F(g0, x, y, 2, 2, '#fff4e6'); F(g0, x - 1, y, 1, 2, '#9f8fd0'); F(g0, x + 2, y, 1, 2, '#9f8fd0'); F(g0, x, y - 1, 2, 1, '#9f8fd0'); F(g0, x, y + 2, 2, 1, '#9f8fd0'); if (i < 3) { F(g0, x, y - 3, 1, 2, '#9f8fd0'); F(g0, x, y + 3, 1, 2, '#9f8fd0'); F(g0, x - 3, y, 2, 1, '#9f8fd0'); F(g0, x + 3, y, 2, 1, '#9f8fd0'); } }
      }
      out.push(c);
    }
    return out;
  }
  /* cloud bank: overlapping puffs, each toned from its own moon side */
  function bakeCloud(n, s, cols) {
    var puffs = [], i, w = n * 13 + 30, h = 34;
    for (i = 0; i < n; i++) { var u = (i + 0.5) / n * 2 - 1; puffs.push([15 + i * 13 + hs(i, s, 1) * 6, 26 - (1 - u * u) * 9 - hs(i, s, 2) * 4, 5 + (1 - u * u) * 7 + hs(i, s, 3) * 3]); }
    return bake(w, h, function (x, y) {
      var j, p, d, best = -9, v;
      if (y > 27) return '';
      for (j = 0; j < puffs.length; j++) {
        p = puffs[j]; d = Math.hypot((x - p[0]) * 0.72, y - p[1]) / p[2];
        if (d < 1) { v = (-(x - p[0]) * 0.35 - (y - p[1])) / p[2]; if (v > best) best = v; }
      }
      if (best < -8) return '';
      return y > 25 && hs(x >> 3, 1, s) > 0.5 ? '' : cols[best > 0.72 ? 3 : best > 0.38 ? 2 : best > -0.1 ? 1 : 0];
    });
  }
  /* the keep they walked away from, far under the sky */
  function bakeFar() {
    var c = mk(W, 240), k = c.getContext('2d'), x, y, h, i, b;
    var D = '#1a1140', B = '#261a52', L = '#5b4690', RD = '#150d36', RL = '#43307a';
    for (x = 0; x < W; x++) {   /* two ranges of peaks, moon side paler */
      h = Math.round(196 - noise(x / 44, 1, 41) * 52 - noise(x / 13, 2, 42) * 12); b = 196 - noise((x + 3) / 44, 1, 41) * 52 - noise((x + 3) / 13, 2, 42) * 12;
      F(k, x, h, 1, 240 - h, b < h ? '#3d2c6c' : '#2c1f58'); F(k, x, h, 1, 2, b < h ? '#6a5496' : '#43317a');
      if (b < h) F(k, x, h + 2, 1, Math.floor(6 + hs(x >> 1, 3, 8) * 9), '#4d3a80');
    }
    function tower(x0, w, top, base, roof) {
      F(k, x0, top, w, base - top, B); F(k, x0 + Math.ceil(w * 0.6), top, Math.floor(w * 0.4), base - top, D); F(k, x0, top, w > 7 ? 2 : 1, base - top, L);
      F(k, x0 - 2, top, w + 4, 3, B); F(k, x0 - 2, top, Math.ceil(w / 2), 1, L); F(k, x0 - 1, top + 3, w + 2, 2, D);
      if (!roof) { for (i = -2; i < w + 2; i += 4) { F(k, x0 + i, top - 3, 2, 3, i < w / 2 ? L : B); } return; }
      for (i = 0; i < roof; i++) { h = Math.pow(i / roof, 1.25) * (w / 2 + 3); F(k, Math.round(x0 + w / 2 - h), top - roof + i, Math.max(1, Math.round(h * 2)), 1, RD); F(k, Math.round(x0 + w / 2 - h), top - roof + i, Math.max(1, Math.round(h * 0.6)), 1, RL); }
      F(k, Math.round(x0 + w / 2), top - roof - 5, 1, 6, L); F(k, Math.round(x0 + w / 2) + 1, top - roof - 5, 4, 2, '#8a3a78');
    }
    for (x = 290; x < 420; x++) { h = Math.round(196 + Math.pow(Math.abs(x - 352) / 62, 2) * 34 + noise(x / 7, 5, 6) * 6); F(k, x, h, 1, 240 - h, '#1c1344'); F(k, x, h, 1, 1, x < 352 ? '#54408a' : '#2c1f58'); }
    tower(346, 14, 142, 204, 32); tower(326, 10, 160, 206, 20); tower(370, 11, 156, 206, 24); tower(314, 9, 178, 210, 0); tower(386, 10, 176, 212, 13);
    F(k, 323, 184, 66, 26, B); F(k, 323, 184, 66, 1, L); F(k, 360, 185, 29, 25, D); for (x = 324; x < 388; x += 5) F(k, x, 181, 3, 3, x < 352 ? L : B);
    tower(336, 8, 172, 208, 14); tower(360, 8, 174, 208, 12);
    F(k, 349, 196, 8, 14, '#0f0928'); F(k, 350, 194, 6, 2, '#0f0928'); F(k, 351, 200, 4, 10, '#e88a3c'); F(k, 352, 199, 2, 11, '#ffd27a');   /* the gate stands open */
    [[352, 150], [352, 160], [330, 168], [374, 164], [374, 172], [339, 180], [364, 182], [317, 186], [390, 184], [328, 192], [378, 192], [342, 190], [367, 194]].forEach(function (p) { F(k, p[0], p[1], 2, 3, '#ffc25e'); F(k, p[0], p[1] + 3, 2, 1, '#a8583c'); });
    /* the valley's old aqueduct, one arch fallen */
    for (x = 104; x < W; x++) {
      h = (x - 104) % 34; b = x > 236 && x < 262;
      y = 206 + (x > 226 && x < 272 ? Math.floor(hs(x >> 2, 4, 4) * 12) + (b ? 16 : 0) : 0);
      i = Math.abs(h - 20) < 11 ? 214 + Math.round(11 - Math.sqrt(121 - (h - 20) * (h - 20))) : 240;
      F(k, x, y, 1, Math.max(0, i - y), h < 11 && h > 2 ? '#1a1242' : '#1f164a'); if (!b) F(k, x, y, 1, 1, '#4c3a80');
      if (h === 9) F(k, x, 216, 1, 24, '#3d2e6e');
    }
    return c;
  }
  function bakeMist(s, col, rim) {
    return bake(W, 26, function (x, y) {   /* wraps at W */
      var a = x / W * Math.PI * 2, t = 9 + Math.sin(a * 3 + s) * 3 + Math.sin(a * 7 + s * 2) * 2.4 + Math.sin(a * 13 + s) * 1.6;
      return y < t ? '' : y < t + 1 ? rim : col;
    });
  }

  /* the play plane: the caster's dais, the broken bridge, the brazier, a gothic ruin */
  function paintStage() {
    var x, y, q, i, e, h, r, t;
    sheet(W, H);
    function wall(x0, y0, x1, y1, bw, bh, s, base, z, keep?) { for (var j = y0; j < y1; j++) for (var a = x0; a < x1; a++) { if (keep && !keep(a, j)) continue; var v = masonry(a, j, bw, bh, s, base, z); P(a, j, STO, v[0], v[1]); } }
    /* left: a standing column behind the caster */
    var top = function (a) { return 74 + Math.floor(hs(a >> 2, 1, 14) * 9) + (a > 13 ? 7 : 0); };
    for (y = 60; y < 204; y++) for (x = 0; x < 21; x++) {
      if (y < top(x)) continue;
      q = (y - 6) % 40; i = x % 5; r = 1 - Math.pow((x - 6) / 15, 2);
      P(x, y, STO, q === 0 ? 0.6 : 1.5 + r * 0.7 - (i === 0 ? 0.9 : 0), q === 0 ? 0 : 3 + r * 3 - (i === 0 ? 1.4 : 0));
    }
    for (y = 124; y < 134; y++) for (x = 0; x < 25; x++) P(x, y, STO, y < 126 || y > 131 ? 2.3 : 1.7, y < 126 || y > 131 ? 9 : 7);
    R(0, 196, 27, 8, STO, 2, 8); R(0, 196, 27, 2, STO, 2.6, 9);
    /* right: the wall of a chapel, its window open to the sky */
    var crest = function (a) { return a < 424 ? 152 : a < 432 ? 128 : a < 444 ? 116 + ((a >> 2) & 1) * 3 : a < 452 ? 108 : a < 462 ? 114 : a < 470 ? 126 : 118; };
    wall(416, 100, 480, 238, 15, 9, 51, 1.6, 4, function (a, b) {
      var dx = Math.abs(a + 0.5 - 460), hw = b < 168 ? 15 - Math.pow((168 - b) / 27, 1.7) * 15 : 15;
      if (b < crest(a) + (hs(a >> 1, 6, 6) > 0.7 ? 2 : 0)) return false;
      return !(b > 141 && b < 212 && dx < hw);
    });
    for (y = 136; y < 214; y++) for (x = 438; x < 480; x++) {   /* moulding round the window, and what is left of the tracery */
      q = Math.abs(x + 0.5 - 460); h = y < 168 ? 15 - Math.pow(Math.max(0, 168 - y) / 27, 1.7) * 15 : 15; e = q - h;
      if (y > 141 && y < 212 && e >= 0 && e < 4) P(x, y, STO, e < 2 ? 2.8 : 1.4, e < 2 ? 8 : 5);
      if (y > 150 && y < 212 && q < 1.5 && (y < 176 || y > 196)) P(x, y, STO, 2, 6);
      if (y > 160 && y < 168 && q < h && Math.abs(Math.hypot((q - 7.5), y - 168) - 6.5) < 1.3) P(x, y, STO, 2, 6);
    }
    R(436, 212, 44, 4, STO, 2.8, 9); R(436, 216, 44, 2, STO, 0.8, 4);
    /* back parapet of the bridge, bitten by time */
    wall(108, 212, 326, 238, 17, 9, 61, 1.4, 3, function (a, b) {
      var m = (a - 108) % 38, up = m < 24 ? 212 : 224, cut = Math.floor(noise(a / 26, 7, 12) * 26 - 9);
      return b >= Math.max(up, 212 + cut - (cut % 3)) && !(a > 306 && b < 224 + (a - 306) / 2);
    });
    for (x = 108; x < 320; x++) { y = 208; while (y < 238 && !mat[y * W + x]) y++; for (i = 0; i < 3 && y < 236; i++) P(x, y + i, STO, i < 2 ? 2.6 : 0.8, i < 2 ? 6 : 2); }
    /* deck: flags in perspective, a moulded lip, a carved face; the right end has gone */
    var edge = function (b) { return 338 + Math.floor((hs(b >> 2, 2, 9) - 0.5) * 12) - Math.max(0, b - 250) * 0.9; }, stub = function (b) { return 398 + Math.floor((hs(b >> 2, 5, 9) - 0.5) * 12) + Math.max(0, b - 250) * 0.7; };
    for (y = 236; y < H; y++) for (x = 0; x < W; x++) {
      if (x > edge(y) && x < stub(y)) continue;
      if (y < 249) {
        r = y < 239 ? 0 : y < 243 ? 1 : 2; q = (x - 240) * (1 - (y - 236) * 0.012) + r * 13 + 900; i = Math.floor(q / 26); e = q - i * 26; h = hs(i, r, 71);
        t = 2.1 + (h - 0.5) * 0.9;
        if (y === 236 || y === 239 || y === 243) P(x, y, STO, 1, 3); else if (e < 1) P(x, y, STO, 0.9, 3); else P(x, y, STO, t + (h > 0.75 && Math.floor(e + y * 3) % 17 < 3 ? -0.7 : 0), 4);
      } else if (y < 253) P(x, y, STO, y < 251 ? 2.9 : 1.5, y < 251 ? 9 : 7);
      else if (y < 255) P(x, y, STO, 0.4, 2);
      else {
        i = Math.floor(x / 22); e = Math.abs(x - i * 22 - 10.5); q = y - 268; h = q < 0 ? Math.hypot(e, q * 0.8) : e;   /* blind arcade */
        if (h < 6.5) P(x, y, STO, 0.7, 1); else if (h < 8.5) P(x, y, STO, 2.2, 6); else { r = masonry(x, y, 22, 15, 81, 1.5, 4); P(x, y, STO, e > 9.6 ? 0.7 : r[0], e > 9.6 ? 2 : r[1]); }
      }
    }
    /* dais and its two steps */
    [[0, 100, 200], [100, 113, 214], [113, 126, 226]].forEach(function (s, n) {
      wall(s[0], s[2] + 6, s[1], 243, 19, 10, 91 + n, 1.6, 6);
      for (y = s[2]; y < s[2] + 7; y++) for (x = s[0]; x < s[1]; x++) { q = (x + (y - s[2]) * (x < 50 ? -0.6 : 0.4) + 40) % 24; P(x, y, STO, y > s[2] + 4 ? 2.9 : q < 1 ? 1.1 : 2.2 + (hs(Math.floor((x + 40) / 24), n, 5) - 0.5) * 0.7, y > s[2] + 4 ? 9 : 7); }
      R(s[0], s[2] + 7, s[1] - s[0], 2, STO, 0.6, 3);
      R(s[1] - 1, s[2] + 7, 1, 243 - s[2] - 7, STO, 2.4, 6); R(s[0], 241, s[1] - s[0] + 2, 2, STO, 0.6, 3);
    });
    /* moth and crescent cut into the dais */
    R(30, 212, 44, 25, STO, 1.1, 3); for (x = 30; x < 74; x++) { P(x, 211, STO, 2.6, 8); P(x, 237, STO, 2.6, 8); } for (y = 211; y < 238; y++) { P(29, y, STO, 2.6, 8); P(74, y, STO, 2.2, 8); }
    ['..............................', '.o..........................o.', '.ooooo..................ooooo.', '.oooooooo....o....o...ooooooo.', '..oooooooo....o..o...ooooooo..', '..ooo.ooooo...oooo..ooooo.oo..', '..oo...ooooo..oooo.ooooo...o..', '...oo.ooooooo.oooo.oooooo.oo..', '....oooooooooooooooooooooooo..',
      '.....ooooooooooooooooooooo....', '........ooooo.oooo.ooooo......', '.......ooooo..oooo..ooooo.....', '......ooo.oo..oooo..oo.ooo....', '......ooooo....oo....ooooo....', '.......ooo.....oo.....ooo.....', '........o..............o......'].forEach(function (s, j) {
      for (var a = 0; a < s.length; a++) if (s[a] === 'o') P(37 + a, 216 + j, STO, 2.5, 7);
    });
    /* rubble and tufts */
    [[156, 243, 9, 6], [167, 244, 5, 3], [243, 239, 7, 5], [318, 242, 11, 8], [329, 244, 6, 4], [404, 242, 8, 6], [146, 246, 4, 3], [424, 240, 12, 7], [438, 243, 6, 4]].forEach(function (s) {
      for (y = 0; y < s[3]; y++) for (x = 0; x < s[2]; x++) { if ((x === 0 || x === s[2] - 1) && (y === 0 || y > s[3] - 2 && s[2] > 7) || (y === 0 && x > s[2] * 0.6)) continue; P(s[0] + x, s[1] - s[3] + y, STO, y < 2 ? 2.6 : x > s[2] * 0.6 ? 1 : 1.9, y < 2 ? 9 : 7); }
      R(s[0], s[1], s[2] + 1, 1, STO, 0.4, 2);
    });
    for (i = 0; i < 26; i++) { x = [104, 131, 176, 232, 300, 312, 333, 409, 432, 470][i % 10] + Math.floor(hs(i, 2, 3) * 9) - 4; y = i % 10 < 1 ? 213 : 238 + (i % 3) * 4; h = 2 + Math.floor(hs(i, 4, 3) * 5); if (x > 334 && x < 402) continue; for (q = 0; q < h; q++) P(x + (q > h * 0.6 ? (i & 1 ? 1 : -1) : 0), y - q, MOS, 1.6 + q * 0.35, 7); }
    for (i = 0; i < 9; i++) { x = [418, 423, 427, 445, 450, 474, 477, 6, 11][i]; y = [156, 150, 134, 112, 118, 126, 124, 86, 84][i]; h = 12 + Math.floor(hs(i, 9, 9) * 26); for (q = 0; q < h; q++) { e = x + Math.round(Math.sin(q * 0.35 + i) * 1.3); P(e, y + q, MOS, 1.5, 9); if (q % 4 === i % 4) { P(e + 1, y + q, MOS, 2.4, 10); P(e - 1, y + q + 1, MOS, 2, 10); } } }   /* ivy */
    /* pole for the banner */
    R(386, 139, 34, 2, IRO, 2.6, 8); R(383, 138, 4, 4, GOL, 2.4, 10); for (i = 0; i < 12; i++) P(406 + i, 152 - i, IRO, 2, 8);
    /* the brazier */
    for (i = 0; i < 20; i++) { P(FIRE_X - 5 - (i >> 1), FLOOR - 19 + i, IRO, 2, 9); P(FIRE_X - 4 - (i >> 1), FLOOR - 19 + i, IRO, 1, 8); P(FIRE_X + 5 + (i >> 1), FLOOR - 19 + i, IRO, 1, 9); P(FIRE_X + 4 + (i >> 1), FLOOR - 19 + i, IRO, 2, 8); P(FIRE_X, FLOOR - 17 + i, IRO, 1.4, 10); P(FIRE_X + 1, FLOOR - 17 + i, IRO, 0.6, 9); }
    R(FIRE_X - 10, FLOOR - 9, 21, 2, IRO, 1.6, 9);
    for (y = 0; y < 10; y++) { h = Math.round(17 * Math.sqrt(1 - Math.pow(y / 10.5, 2))); for (x = -h; x <= h; x++) P(FIRE_X + x, FIRE_Y + y, IRO, (y < 2 ? 2.4 : 1) + (Math.abs(x + 4) < 3 && y > 2 ? 0.6 : 0) - (y < 2 ? 0 : y === 5 && x % 4 === 0 ? -1.2 : 0), y < 2 ? 12 : 11 - Math.abs(x) * 0.2 - y * 0.3); }
    R(FIRE_X - 20, FIRE_Y - 1, 41, 2, IRO, 2.2, 13);
    /* candles left burning on the dais */
    CANDLES.forEach(function (s) { R(s[0], s[1], 3, s[2], SKN, 2.4, 10); P(s[0] + 2, s[1] + 2, SKN, 1.4, 9); R(s[0] - 1, s[1] + s[2] - 1, 5, 1, SKN, 1.8, 9); });
  }
  var CANDLES = [[82, 197, 7], [88, 200, 5], [94, 195, 9], [116, 220, 8], [121, 223, 6]];

  function paintBanner(f) {
    var x, y, s, len, u, em = ['...gggg...', '..gg..gg..', '.gg.......', '.gg....g..', '.gg...ggg.', '.gg....g..', '.ggg....g.', '..ggg.ggg.', '....gggg..'];
    sheet(46, 72);
    for (y = 0; y < 70; y++) for (x = 0; x < 24; x++) {
      len = 58 - Math.abs(x - 11.5) * -0.55 - hs(x >> 1, 2, 17) * 7;   /* swallow tail, frayed */
      if (y > len || hs(x >> 1, y >> 2, 18) > 0.985 && y > 20) continue;
      s = Math.round(Math.sin(f * Math.PI / 3 - y * 0.11) * y * 0.075 - y * 0.12);
      u = Math.sin(x * 0.55 + f * Math.PI / 3 - y * 0.11);
      P(12 + x + s, y, x < 2 || x > 21 ? GOL : BAN, 2 + (u > 0.55 ? 0.9 : u < -0.5 ? -0.9 : 0), 4 + u * 1.5);
    }
    em.forEach(function (r, j) { for (x = 0; x < r.length; x++) if (r[x] === 'g') { s = Math.round(Math.sin(f * Math.PI / 3 - (j + 18) * 0.11) * (j + 18) * 0.075 - (j + 18) * 0.12); P(19 + x + s, 18 + j, GOL, 2.6, 6); } });
  }

  /* the figure: hood, mantle, a cloak the wind has been at for a long time */
  var EDGE = [[6, 41, 43], [9, 40, 47], [13, 39, 53], [19, 39, 58], [27, 40, 59], [33, 40, 56], [36, 35, 60], [42, 31, 62], [54, 33, 60], [68, 30, 61], [84, 23, 64], [98, 14, 69], [109, 6, 73]];
  function side(y, k) { for (var i = 1; i < EDGE.length - 1 && EDGE[i][0] < y; i++); var a = EDGE[i - 1], b = EDGE[i]; return a[k] + (b[k] - a[k]) * clamp((y - a[0]) / (b[0] - a[0]), 0, 1); }
  function paintFigure(f) {
    var x, y, l, r, u, w, z, t, q, hem, a = f * Math.PI / 3;
    sheet(112, 112);
    /* staff, crescent-headed, in the far hand */
    for (y = 22; y < 109; y++) { x = 25 - Math.round((y - 22) * 0.03); P(x, y, WOD, 2.4, 6); P(x + 1, y, WOD, 1.7, 7); P(x + 2, y, WOD, 0.9, 6); if (y % 17 === 5) { P(x, y, GOL, 2.6, 8); P(x + 1, y, GOL, 2.2, 8); P(x + 2, y, GOL, 1.4, 8); } }
    for (y = 0; y < 24; y++) for (x = 12; x < 40; x++) { q = Math.hypot(x + 0.5 - 26, y + 0.5 - 12); if (q < 11 && Math.hypot(x + 0.5 - 28, y + 0.5 - 8.5) > 8.6) P(x, y, GOL, 2.2 + (q > 9.6 ? -0.8 : 0.5), 5 + (11 - q)); }
    for (y = 6; y < 110; y++) {
      w = Math.max(0, (y - 54) / 55); q = Math.sin(a + y * 0.075) * w * 3.4;
      l = Math.round(side(y, 1) - q - w * w * 4); r = Math.round(side(y, 2) - q * 0.4);
      for (x = l; x <= r; x++) {
        u = (x - l) / (r - l + 1); hem = 109 - Math.pow(hs(Math.floor((x + q) / 4), 3, 23), 1.6) * (u < 0.4 ? 22 : 9) - Math.abs((x + 400) % 4 - 1.5);
        if (y > hem && y > 80) continue;
        z = Math.sqrt(Math.max(0, 1 - Math.pow(u * 2 - 1, 2))) * 7; t = 1.5;
        if (y > 34) { q = Math.sin(u * 17 + (y - 40) * 0.028 + Math.sin(a) * w); z += q * 1.6 * Math.min(1, (y - 30) / 30); t += q > 0.6 ? 0.5 : q < -0.55 ? -0.9 : 0; q = Math.sin(a + y * 0.075) * w * 3.4; }
        P(x, y, CLO, t, z);
      }
    }
    /* mantle: a short cape over the shoulders with a trim */
    for (x = 29; x < 64; x++) { u = (x - 46) / 17; hem = 55 - Math.round(u * u * 7) + ((x + 1) % 6 < 3 ? 1 : 0); for (y = 35; y <= hem; y++) if (x >= side(y, 1) - 2 && x <= side(y, 2) + 1) P(x, y, y > hem - 2 ? GOL : CLO, y > hem - 2 ? 1.4 : 2 + ((x + (y >> 2)) % 7 === 0 ? -0.8 : 0.1), 9 + Math.sqrt(Math.max(0, 1 - u * u)) * 4 - (y > hem - 2 ? 0 : 0.6)); }
    /* the hood's mouth */
    for (y = 13; y < 34; y++) for (x = 44; x < 62; x++) { q = Math.hypot((x + 0.5 - 53) / 6.2, (y + 0.5 - 23.5) / 9); if (q < 1) P(x, y, INK, 0, 3); else if (q < 1.26 && x <= side(y, 2) + 1) P(x, y, CLO, 2.7, 11); }
    R(50, 23, 3, 2, EYE, 0, 3); R(56, 23, 2, 2, EYE, 0, 3); P(50, 23, INK, 0, 3);
    R(51, 34, 6, 5, GOL, 2.6, 15); R(53, 35, 2, 3, BAN, 3, 16);
    /* near arm: the sleeve falls open from a thin wrist */
    q = Math.round(Math.sin(a + 1) * 1.4);
    var S = [[54, 37], [62, 35], [84, 28], [88, 30], [88, 37], [85, 45], [80 - q, 60], [76 - q, 69], [74 - q, 61], [70 - q, 64], [68, 54], [58, 52]];
    for (y = 26; y < 72; y++) for (x = 52; x < 90; x++) if (inside(S, x + 0.5, y + 0.5)) { u = Math.sin((x - y * 0.55) * 0.62); P(x, y, CLO, 1.7 + (u > 0.55 ? 0.6 : u < -0.5 ? -0.8 : 0), 10 + u * 1.6); }
    for (y = 28; y < 70; y++) for (x = 88; x > 60; x--) if (mat[y * 112 + x] === CLO && !mat[y * 112 + x + 1]) { P(x, y, GOL, 1.6, 13); break; }
    ['......ss....', '.....ss.....', 'ssssss......', 'ssssssss....', 'sssssssssss.', 'sssssss.....', '.ssssssss...', '..ssss......', '....sss.....'].forEach(function (s, j) { for (x = 0; x < s.length; x++) if (s[x] === 's') P(86 + x, 27 + j, SKN, 3 - (j > 5 ? 0.8 : 0), 12 - Math.abs(j - 3)); });
    ['.sss', 'ssss', 'dsss', 'ssss', 'dsss', '.sss'].forEach(function (s, j) { for (x = 0; x < 4; x++) if (s[x] !== '.') P(23 + x, 58 + j, SKN, s[x] === 'd' ? 1.2 : 2.6, 12); });
    for (x = 27; x < 36; x++) for (y = 57; y < 67 - (x - 27) / 3; y++) P(x, y, CLO, 1.8 + (y < 59 ? 0.6 : y > 63 ? -0.8 : 0), 10);
  }

  /* brambles and fallen stone, close to the eye */
  function bakeNear() {
    var c = mk(W, H), k = c.getContext('2d'), INKY = '#0a0615', RIM = '#33215e';
    function vine(p, w) {
      var i, t, x, y, u, r, n = 90;
      for (i = 0; i <= n; i++) {
        t = i / n; u = 1 - t; x = Math.round(u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6]); y = Math.round(u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7]);
        r = Math.max(1, Math.round(w * (1 - t * 0.75))); F(k, x, y, r, r, INKY); if (i % 3) F(k, x, y - 1, Math.max(1, r - 1), 1, RIM);
        if (i % 9 === 4) { r = i % 2 ? 1 : -1; F(k, x + r * 2, y - 2, 2, 2, INKY); F(k, x + r * 3, y - 4, 1, 3, INKY); F(k, x + r, y, 2, 3, INKY); }
        if (i % 22 === 11) { F(k, x - 3, y + 2, 5, 3, INKY); F(k, x - 5, y + 3, 4, 3, INKY); F(k, x - 4, y + 2, 3, 1, RIM); }
      }
    }
    function stone(x, y, w, h) { var i; for (i = 0; i < h; i++) { var s = i < 2 ? 3 - i : 0; F(k, x + s, y + i, w - s * 2, 1, INKY); } F(k, x + 3, y, w - 8, 1, RIM); F(k, x + 1, y + 1, 3, 1, RIM); }
    stone(-6, 252, 40, 20); stone(26, 260, 30, 12); stone(448, 250, 40, 22); stone(424, 261, 30, 12); stone(398, 265, 22, 8);
    vine([-4, 262, 24, 214, 58, 226, 48, 254], 5); vine([4, 272, 40, 236, 74, 244, 98, 266], 4); vine([-6, 240, 10, 206, 30, 214, 24, 236], 3);
    vine([486, 258, 456, 208, 424, 222, 440, 250], 5); vine([474, 274, 440, 236, 398, 246, 384, 268], 4); vine([484, 226, 470, 196, 452, 206, 458, 222], 3);
    return c;
  }

  /* one tongue of fire in six held shapes; three make the blaze */
  function bakeFire(f) {
    return bake(40, 46, function (x, y) {
      var i, best = 0, X = x + 0.5 - 20, h, p, w, cx, k;
      for (i = 0; i < 3; i++) {
        h = [40, 25, 22][i] * (1 - 0.13 * Math.sin(f * 1.05 + i * 2.1)); p = (45.5 - y) / h; if (p > 1) continue;
        cx = [0, -8, 8][i] + Math.sin(f * 1.05 + p * 3.4 + i * 2) * p * 4.2; w = [11, 7, 7][i] * Math.pow(1 - p, 0.75) * (0.72 + 0.6 * Math.sin(Math.min(1, p * 2.4) * Math.PI * 0.6));
        k = 1 - Math.abs(X - cx) / Math.max(0.1, w); if (k <= 0) continue;
        k = k * (1.15 - p * 0.75); best = Math.max(best, k > 0.72 ? 4 : k > 0.46 ? 3 : k > 0.2 ? 2 : 1);
      }
      return ['', '#b8302c', '#f0702c', '#ffb43e', '#fff2b4'][best];
    });
  }

  /* ── the hero: the walk sprite doubled along its own corners, and the skeleton that fits inside it ── */
  var HALF = ['', '', '', '', '', '', '..........kkkkk', '.......kkkbbbbb', '.....kkbbbbbbbb',
    '....kbbbbbbbbbb', '...kbbbbbbbbbbb', '...kbbbbbbbbbbb', '..kbbbbbbbbbbbb', '..kbbbbbbbbbbbb', '..kbbbbbbbbbbbb', '..kbbbooobbbbbb', '..kbbooooobbbbb', '..kbbooooobbbbb',
    '..kbbooooobbbbb', '..kkbooooobbbbo', '...kbbooobbbboo', '...kkbbbbbbbboo', '....kkbbbbbbbbb', '.....kkbobobobo', '......kbobobobo', '......kbbbbbbbb', '......kwwwwwwww',
    '.....kwwwwwwwww', '.....kWwwWWwwWW', '......kkWWWWWWW', '....kkkkkkkkkkb', '...kbbkbbbbbbbb', '...kbkkkkkkkkkb', '...kbk.kbbbbbbb', '...kbk.kbkkkkkb', '...kbk.kbbbbbbb',
    '...kbk.kbkkkkkb', '...kbk.kkbbbbbb', '...kbk..kkkkkkb', '...kbbk.kkkkkkb', '..kbkbk.kbbbbbb', '..kbkbk.kbbkkbb', '...k.k..kkbbkkk', '.........kbbk..', '.........kbbk..',
    '.........kbbk..', '.........kbbk..', '.........kbbk..', '.........kbbk..', '........kkbbk..', '.......kbbbbk..', '.......kkkkkk..'];
  function boneAt(x, y) { var s = HALF[y] || ''; return s[x < 15 ? x : 29 - x] || '.'; }
  function bakeBone(ray) {
    return bake(30, 52, function (x, y) {
      var c = boneAt(x, y), lft, rgt;
      if (c === '.') return '';
      if (ray) return c === 'b' ? (boneAt(x - 1, y) !== 'b' || boneAt(x, y - 1) !== 'b' ? '#ffffff' : '#d4b8ff') : c === 'o' ? '#1c0a48' : '';
      if (c === 'k') return '#1B1426';
      if (c === 'o') return '#1A120C';
      if (c === 'w') return x > 20 ? '#ffd9a6' : '#EDE2F4';
      if (c === 'W') return x > 20 ? '#d99a80' : '#B7A2D2';
      lft = boneAt(x - 1, y) !== 'b' || boneAt(x, y - 1) !== 'b'; rgt = boneAt(x + 1, y) !== 'b' || boneAt(x + 2, y) !== 'b' || boneAt(x, y + 1) !== 'b';
      if (y < 24 ? x > 22 : x > 14 && rgt) return x > 24 || y >= 24 ? '#ffc07a' : '#f2d2a4';   /* the fire's side */
      return lft ? '#F4F0E6' : rgt || (y < 24 && y > 19) ? '#C9B9A2' : '#E8DCC8';
    });
  }
  function heroGrid(asleep) {
    var L = NEU.engineLook, k = mk(15, 26).getContext('2d'), px = null, s = [], o = [], x, y, i, p, a, b, c, d;
    if (L && L.drawPlayer) { L.drawPlayer(k, 7, 26, 'down', 0, false, 1, asleep ? 1 : 1000); px = k.getImageData(0, 0, 15, 26).data; }
    for (i = 0; i < 390; i++) s.push(px ? px[i * 4 + 3] > 99 ? '#' + (16777216 + (px[i * 4] << 16) + (px[i * 4 + 1] << 8) + px[i * 4 + 2]).toString(16).slice(1) : '' : boneAt((i % 15) * 2, Math.floor(i / 15) * 2) === '.' ? '' : '#6c57ac');
    var at = function (u, v) { return u < 0 || v < 0 || u > 14 || v > 25 ? '' : s[v * 15 + u]; };
    for (y = 0; y < 52; y++) for (x = 0; x < 30; x++) {   /* scale2x: corners follow the drawing instead of doubling its steps */
      i = x >> 1; p = y >> 1; a = at(i, p - 1); b = at(i + 1, p); c = at(i - 1, p); d = at(i, p + 1);
      o.push(!(y & 1) ? !(x & 1) ? (c === a && c !== d && a !== b ? a : at(i, p)) : (a === b && a !== c && b !== d ? b : at(i, p)) : !(x & 1) ? (d === c && d !== b && c !== a ? c : at(i, p)) : (b === d && b !== a && d !== c ? d : at(i, p)));
    }
    return o;
  }
  /* rim colours per side (left, right, top, bottom) over a body colour pulled toward the light around it */
  function dress(s, rim, tint, k) {
    var at = function (x, y) { return x < 0 || y < 0 || x > 29 || y > 51 ? '' : s[y * 30 + x]; };
    return bake(30, 52, function (x, y) {
      var c = at(x, y);
      if (!c) return '';
      if (rim[0] && !at(x - 1, y)) return rim[0];
      if (rim[1] && !at(x + 1, y)) return rim[1];
      if (rim[2] && !at(x, y - 1)) return rim[2];
      if (rim[3] && !at(x, y + 1)) return rim[3];
      return k ? mix(c, tint, k) : c;
    });
  }
  /* skin gives way to bone from the crown down, along an acid seam */
  function mixFor(level) {
    var c = art.mix[level], k;
    if (c) return c;
    c = art.mix[level] = mk(30, 52); k = c.getContext('2d');
    k.drawImage(art.bone, 0, 0);
    for (var y = 0; y < 46; y++) for (var x = 0; x < 30; x++) {
      var v = y / 52 * 0.62 + noise(x / 5, y / 5, 61) * 0.38 - (1 - level / 14);
      if (v > 0) k.drawImage(art.floorSkin, x, y, 1, 1, x, y, 1, 1);
      if (v > 0 && v < 0.07 && art.solid[y * 30 + x]) F(k, x, y, 1, 1, v < 0.035 ? ACID_HI : ACID_LO);
    }
    return c;
  }

  /* ── the beam ── */
  var SHELL: any = [['#22104c', 23, 9, 15], ['#3A1066', 16, 6, 11], ['#6A2ACC', 12, 5, 9], ['#8E6BD6', 8, 3, 7], ['#B892FF', 5, 2, 8], ['#F4ECFF', 2, 0, 9]];
  function beamY(x) { return ORY + (x - ORX) * SLOPE; }
  /* columns x0..x1 at held frame n; wide(x) scales the shells. Tongues are swept along the flow; the pattern closes after 8 frames */
  function shells(k, x0, x1, n, wide) {
    var x, i, L, cy, s, u, q, a, b, v;
    for (i = 0; i < SHELL.length; i++) for (x = x0; x < x1; x++) {
      s = wide(x); if (s <= 0) continue;
      L = SHELL[i]; cy = beamY(x); u = (x + 400 - n * L[3] / 2) / L[3]; q = Math.floor(u);
      a = L[1] * s + L[2] * s * (1 - (u - q)) * hs(((q % 4) + 4) % 4, i, 5);
      u += 0.5; q = Math.floor(u); b = L[1] * s + L[2] * s * (1 - (u - q)) * hs(((q % 4) + 4) % 4, i, 6);
      if (i === 5 && s > 0.3) { a = Math.max(1, a); b = Math.max(1, b); }
      v = Math.round(cy - a); F(k, x, v, 1, Math.round(cy + b) - v, L[0]);
    }
    for (x = x0; x < x1; x++) {   /* two strands wound round it, and grain racing along the shells */
      s = wide(x); if (s < 0.5) continue; cy = beamY(x);
      u = (x - n * 7) / 56 * Math.PI * 2;
      if (Math.cos(u) > -0.2) F(k, x, Math.round(cy + Math.sin(u) * 14 * s), 1, 2, Math.cos(u) > 0.5 ? '#e2ccff' : '#a378f0');
      if (Math.cos(u + 2.6) > -0.2) F(k, x, Math.round(cy + Math.sin(u + 2.6) * 11 * s), 1, 1, '#c9a6ff');
      q = (((x - n * 14) % 112) + 112) % 112; if (q < 12) F(k, x, Math.round(cy - 7 * s), 1, 1, '#d8bcff'); if (q > 50 && q < 66) F(k, x, Math.round(cy + 6 * s), 1, 1, '#d8bcff'); if (q > 80 && q < 88) F(k, x, Math.round(cy + 9 * s), 1, 2, '#4a1a96');
    }
  }
  function root0(x) { return Math.min(1, 0.3 + (x - ORX) / 46); }
  function beamFrame(n) {
    if (!art.beam[n]) { art.beam[n] = mk(W, 176); shells(art.beam[n].getContext('2d'), ORX, W, n, root0); }
    return art.beam[n];
  }
  function tipX() { return beam >= 0.999 ? W + 40 : Math.round(ORX + beam * (W + 40 - ORX)); }
  function drawBeam(c, T) {
    var n = Math.floor(T * 14) & 7, tip = tipX(), a;
    if (power < 1) { a = Math.pow(power, 1.4); shells(c, ORX, W, n, function (x) { return root0(x) * a; }); return; }
    a = Math.min(W, tip - 26);
    if (a > ORX) c.drawImage(beamFrame(n), ORX, 0, a - ORX, 176, ORX, 0, a - ORX, 176);
    if (tip - 26 < W) shells(c, Math.max(ORX, a), Math.min(W, tip), n, function (x) { return root0(x) * Math.pow(Math.max(0, (tip - x) / 26), 0.7); });
  }
  /* a rune ring standing in the beam's way; back half goes under the beam, front half over it */
  function drawRing(c, T, front, cx, rx, ry, spin) {
    var i, a, x, y, n = 72, cy = beamY(cx), s = Math.floor(T * 8) * spin;
    for (i = 0; i < n; i++) {
      a = i / n * Math.PI * 2; if (Math.cos(a) < 0 !== front) continue;
      y = Math.sin(a) * ry; x = Math.round(cx + Math.cos(a) * rx - y * SLOPE * 0.9); y = Math.round(cy + y);
      F(c, x, y, 1, 2, front ? '#efdcff' : '#8a58e0');
      if ((((i + s) % 9) + 9) % 9 === 0) { F(c, x - 1, y - 1, 3, 3, front ? '#ffffff' : '#b088f4'); F(c, x + (front ? -3 : 2), y, 2, 1, '#caa4ff'); }
    }
  }
  /* what streams round a body held in the light */
  function drawWake(c, T, by) {
    var f = Math.floor(T * 10), i, a, x, y, cy = by + 26, k, w;
    for (k = -1; k < 2; k += 2) for (i = 0; i < 46; i++) {
      a = i / 46; x = Math.round(HX - 23 + a * 62); y = cy - (x - HX) * -SLOPE + k * Math.sin(Math.min(1, a * 1.5) * Math.PI * 0.62) * (26 + ((f + i >> 2) & 1)) + (a > 0.6 ? -k * (a - 0.6) * 22 : 0);
      w = Math.round(5 * (1 - a) + 1); F(c, x, Math.round(y - w / 2), 2, w, '#8E6BD6'); F(c, x, Math.round(y - w / 2 + (k > 0 ? w - 2 : 0)), 2, Math.max(1, w >> 1), '#e6d2ff');
    }
    for (i = 0; i < 7; i++) { a = hs(i, f, 77) * 2 - 1; k = 5 + hs(i, f, 78) * 13; for (w = 0; w < k; w += 2) F(c, Math.round(HX - 19 - w * (1 - Math.abs(a) * 0.4)), Math.round(cy + 6 + a * (6 + w)), 2, w < k * 0.5 ? 2 : 1, w < k * 0.5 ? '#F4ECFF' : '#B892FF'); }
  }
  function drawScarf(c, T, x, y, up) {
    var f = Math.floor(T * 9), i, s;
    for (s = 0; s < 2; s++) for (i = 0; i < 20 - s * 6; i++) {
      var w = Math.sin(f * 0.9 - i * 0.45 + s) * i * 0.2, h = i > 14 - s * 5 ? 2 : 3;
      if (up) F(c, Math.round(x + s * 4 + w), y - i, h, 1, i % 7 === 3 ? '#B7A2D2' : '#EDE2F4');
      else F(c, x + i, Math.round(y + s * 4 + w - i * 0.35), 1, h, i % 7 === 3 ? '#B7A2D2' : '#EDE2F4');
    }
  }
  function tickShed(t) {
    var i, p, e, x, tip = Math.min(W, tipX());
    for (i = shed.length - 1; i >= 0; i--) {
      p = shed[i]; p.x += p.vx * t; p.y += p.vy * t; p.vy += 34 * t; p.life -= t;
      if (p.life <= 0) shed.splice(i, 1);
    }
    shedT += t;
    if (shedT >= 0.05 && beam > 0.1 && power > 0.5 && shed.length < 26) {
      shedT = 0; shedN++;
      x = ORX + 8 + hs(shedN, 1, 2) * (tip - ORX - 12); e = shedN & 1 ? 1 : -1;
      if (beam < 0.999 && shedN % 3) x = tip - 14;
      shed.push({ x: x, y: beamY(x) + e * 13, vx: 40 + hs(shedN, 2, 2) * 60, vy: e * (10 + hs(shedN, 3, 2) * 26) - 14, life: 0.4 + hs(shedN, 4, 2) * 0.7 });
    }
    for (i = 0; i < 9; i++) {
      e = embers[i];
      if (!e || e.life <= 0) { x = hs(i, Math.floor(age * 10), 83); embers[i] = { x: FIRE_X - 10 + x * 20, y: FIRE_Y - 10 - (e ? 0 : i * 5), vy: 14 + hs(i, 3, 79) * 16, life: 1 + x * 2.2 }; }
      else { e.y -= e.vy * t; e.life -= t; }
    }
  }

  function ensureArt() {
    var i, f, asleep, awake;
    if (art) return;
    cv2 = mk(W, H); c2 = cv2.getContext('2d');
    asleep = heroGrid(true); awake = heroGrid(false);
    art = {
      sky: bakeSky(), stars: bakeStars(), far: bakeFar(), near: bakeNear(), mist: [bakeMist(1, '#2f2158', '#584288'), bakeMist(4, '#241848', '#47347a')],
      clouds: [bakeCloud(11, 3, ['#241749', '#33205e', '#4f3480', '#9a7cc0']), bakeCloud(8, 8, ['#241749', '#33205e', '#4a2f78', '#7a5aa6']), bakeCloud(9, 5, ['#2c1c54', '#3f2a6c', '#5c4088', '#8a6cae'])],
      stage: [], fig: [], flag: [], fire: [], beam: [], mix: {}, bone: bakeBone(false), ray: null, solid: awake,
      airSkin: dress(asleep, ['#f0e0ff', '#a97cf0', '#7a4cc8', '#e2c8ff'], '#a070f0', 0.24), fallSkin: dress(asleep, ['#b892f8', '', '#e6d2ff', ''], '#5a3a9c', 0.16),
      floorSkin: dress(awake, ['#9a74e0', '#ffb45e', '#c9a8fa', ''], '#6a3a7c', 0.08), rayBone: bakeBone(true), rayBody: null
    };
    art.rayBody = bake(30, 52, function (x, y) { var s = asleep, a = function (u, v) { return u < 0 || v < 0 || u > 29 || v > 51 ? '' : s[v * 30 + u]; }; return !a(x, y) ? '' : a(x - 1, y) && a(x + 1, y) && a(x, y - 1) && a(x, y + 1) ? '#35147c' : '#e6d0ff'; });
    paintStage(); for (i = 0; i < 3; i++) art.stage.push(lit(0, 0, i / 2));
    for (f = 0; f < 6; f++) {
      paintFigure(f); art.fig.push([0, 1, 2].map(function (n) { return lit(0, 98, n * 0.6); }));
      paintBanner(f); art.flag.push([0, 1, 2].map(function (n) { return lit(382, 141, n / 2); }));
      art.fire.push(bakeFire(f));
    }
  }
  function compose() {
    var c = c2, rm = reduced(), T = rm ? 0 : age, by = Math.round(bodyY), tip = tipX(), lv = power > 0.66 ? 2 : power > 0.25 ? 1 : 0, on = beam > 0.02 && power > 0, i, p, x, f, held;
    c.imageSmoothingEnabled = false;
    c.drawImage(art.sky, 0, 0);
    c.drawImage(art.stars[0], 0, 0);
    if (rm || Math.floor(T * 0.9) & 1) c.drawImage(art.stars[1], 0, 0);
    if (rm || !(Math.floor(T * 0.7) & 1)) c.drawImage(art.stars[2], 0, 0);
    [[0, 60, 96, 1.6], [1, 300, 128, 2.4], [2, 178, 150, 3.4]].forEach(function (s) { c.drawImage(art.clouds[s[0]], Math.round((s[1] + T * s[3]) % (W + 200)) - 100, s[2]); });
    c.drawImage(art.far, 0, 0);
    if (phase === 'credits' || phase === 'last') { c.drawImage(art.stage[0], 0, 0); c.drawImage(art.near, 0, 0); return; }
    if (!rm && Math.floor(T * 1.3) % 5 === 2) F(c, 330, 168, 2, 3, '#a8583c');
    for (i = 0; i < 2; i++) { x = Math.floor(T * (3 + i * 3)) % W; c.drawImage(art.mist[i], -x, 200 + i * 12); if (x) c.drawImage(art.mist[i], W - x, 200 + i * 12); }
    /* stone: dark first, then lit as far as the beam has reached */
    if (!on || tip < W || !lv) c.drawImage(art.stage[0], 0, 0);
    if (on && lv) { x = Math.min(W, tip); c.drawImage(art.stage[lv], 0, 0, x, H, 0, 0, x, H); }
    f = Math.floor(T * 5) % 6;
    c.drawImage(art.flag[f][on && tip > 400 ? lv : 0], 382, 141);
    CANDLES.forEach(function (s, j) { var h = 3 + (Math.floor(T * 5 + j * 1.7) & 1); F(c, s[0], s[1] - h, 3, h, '#ff9a3c'); F(c, s[0] + 1, s[1] - h - 1, 1, h, '#fff0b0'); });
    c.drawImage(art.fire[Math.floor(T * 8) % 6], FIRE_X - 20, FIRE_Y - 46);
    F(c, FIRE_X - 13, FIRE_Y - 1, 27, 1, '#ffb43e'); F(c, FIRE_X - 9, FIRE_Y - 1, 5, 1, '#fff2b4');
    if (!rm) for (i = 0; i < embers.length; i++) { p = embers[i]; F(c, Math.round(p.x + Math.sin(T * 3 + i * 2) * 3), Math.round(p.y), p.life > 1 ? 2 : 1, p.life > 1 ? 2 : 1, p.life > 1 ? '#ffb43e' : '#e2563a'); }

    if (on) { drawRing(c, T, false, ORX + 5, 6, 20, 1); drawRing(c, T, false, ORX + 20, 4, 13, -1); }
    c.drawImage(art.fig[f][on ? lv : 0], 0, 98);
    held = Math.floor(T * 3) % 11 === 4;   /* a slow blink */
    if (held) F(c, 50, 121, 8, 2, '#05040B'); else { F(c, 49, 122, 1, 1, '#a878f0'); F(c, 58, 122, 1, 1, '#a878f0'); F(c, 51, 123, 7, 1, '#4a2a86'); F(c, 53, 121, 3, 2, '#05040B'); }
    if (on) {
      for (i = 0; i < 12; i++) { x = 48 + i * 4; p = Math.sin(i * 0.95 - Math.floor(T * 10)) * 5; F(c, x, Math.round(136 - i * 0.55 + p), 4, p > 0 ? 2 : 1, p > 0 ? '#F4ECFF' : '#8E6BD6'); }   /* it runs down the arm */
      F(c, 48, 136, 3, 2, '#B892FF');
      drawBeam(c, T);
      F(c, ORX - 5, ORY - 5, 10, 10, '#B892FF'); F(c, ORX - 7, ORY - 3, 14, 6, '#B892FF'); F(c, ORX - 4, ORY - 3, 9, 6, '#ffffff'); F(c, ORX - 2, ORY - 9 - (f & 1) * 3, 2, 18 + (f & 1) * 6, '#F4ECFF');
      drawRing(c, T, true, ORX + 5, 6, 20, 1); drawRing(c, T, true, ORX + 20, 4, 13, -1);
    }
    for (i = 0; i < shed.length; i++) { p = shed[i]; F(c, Math.round(p.x), Math.round(p.y), p.life > 0.3 ? 3 : 2, p.life > 0.3 ? 2 : 1, p.life > 0.5 ? '#F4ECFF' : p.life > 0.25 ? '#B892FF' : '#6A2ACC'); }

    held = on && tip > HX - 10 && by < START + 12;
    x = HX - 15;
    if (by >= REST) F(c, HX - 13, FLOOR - 1, 27, 2, '#120a22'), F(c, HX - 9, FLOOR + 1, 19, 1, '#120a22');
    if (phase === 'rest') {   /* he sits down by it */
      x += SIT;
      F(c, x + 1, FLOOR - 1, 46, 2, '#120a22');
      c.drawImage(art.bone, 0, 0, 30, 45, x, FLOOR - 45 + (rm ? 0 : Math.floor(T * 1.1) & 1), 30, 45);
      for (i = 0; i < 2; i++) { F(c, x + 12 + i * 4, FLOOR - 4 + i * 2, 22, 3, '#1B1426'); F(c, x + 12 + i * 4, FLOOR - 4 + i * 2, 21, 2, i ? '#E8DCC8' : '#C9B9A2'); F(c, x + 32 + i * 4, FLOOR - 7 + i * 2, 4, 5, '#E8DCC8'); }
    } else if (skin >= 1 && by < REST) {
      if (held) {
        by += Math.floor(T * 7) & 1; drawWake(c, T, by); drawScarf(c, T, HX + 9, by + 27, false);
        if (!noFlash() && (age > 0.46 && age < 0.72 || age > 1.14 && age < 1.4)) { c.drawImage(art.rayBody, x, by); c.drawImage(art.rayBone, x, by); }
        else c.drawImage(art.airSkin, x, by);
      } else if (by > START) {
        for (i = 0; i < 6; i++) { p = 10 + hs(i, 4, 7) * 34; F(c, HX - 17 + i * 7, Math.round(by - 6 - p - (Math.floor(T * 14 + i) % 3) * 4), i % 2 ? 1 : 2, Math.round(p), i % 3 ? '#7a4cc8' : '#c9a6ff'); }
        drawScarf(c, T, HX + 5, by + 26, true); c.drawImage(art.fallSkin, x, by);
      } else c.drawImage(art.fallSkin, x, by + (Math.floor(T * 5) & 1));
    } else if (skin >= 1) c.drawImage(art.floorSkin, x, by);
    else if (skin > 0) {
      c.drawImage(mixFor(clamp(Math.round(skin * 14), 0, 14)), x, by);
      for (i = 0; i < 12; i++) { p = (T * (0.8 + hs(i, 1, 90)) + hs(i, 2, 90)) % 1; F(c, Math.round(HX - 14 + hs(i, 3, 90) * 28 + Math.sin(p * 6 + i) * 3), Math.round(by + (1 - skin) * 40 - p * 34), p < 0.5 ? 2 : 1, p < 0.5 ? 2 : 1, i & 1 ? ACID_LO : ACID_HI); }
    } else {
      i = rm ? 0 : Math.floor(T * 1.1) & 1;   /* it breathes out of habit */
      c.drawImage(art.bone, 0, 30, 30, 22, x, by + 30, 30, 22); c.drawImage(art.bone, 0, 0, 30, 30, x, by + i, 30, 30);
    }
    if (phase === 'play') for (i = 0; i < parts.length; i++) { p = parts[i]; F(c, Math.round(p.x) - 1, Math.round(p.y), 4, 2, p.c); F(c, Math.round(p.x), Math.round(p.y) - 1, 2, 4, p.c); }
    c.drawImage(art.near, 0, 0);
  }
  function draw() {
    var shookNow, i, y;
    if (!g) return;
    ensureArt();
    g.imageSmoothingEnabled = false;
    if (root) {
      root.style.opacity = fade >= 1 ? '1' : String(Math.round(fade * 100) / 100);
      if (still) root.classList.add('is-still');
    }
    if (wordEl) wordEl.hidden = beam < 0.85 || phase === 'credits' || phase === 'last';
    compose();
    shookNow = NEU.juice && NEU.juice.begin && NEU.juice.begin(g, W, H);
    if (shookNow) shook = true;
    g.drawImage(cv2, 0, 0);
    if (skin <= 0 && (phase === 'play' || phase === 'rest')) {   /* pinpoints in the sockets: he is still looking at the fire */
      i = reduced() ? 0 : Math.floor(age * 1.1) & 1; y = phase === 'rest' ? FLOOR - 45 + 17 + i : Math.round(bodyY) + 17 + i;
      var ex = HX + (phase === 'rest' ? SIT : 0);
      if (reduced() || Math.floor(age * 3) % 13 !== 6) { F(g, ex - 7, y, 2, 2, '#F4F0E6'); F(g, ex + 7, y, 2, 2, '#F4F0E6'); }
    }
    if (fxT >= 0 && fxT <= 0.9 && NEU.fxBurst && !noFlash()) NEU.fxBurst(g, 'fxGigBoomV', HX, REST + 20, fxT / 0.9, 1.5);
    if (shookNow && NEU.juice.end) NEU.juice.end(g, shookNow);
    if (NEU.juice && NEU.juice.overlay) NEU.juice.overlay(g, W, H);
  }
  function drawPixi() {
    var gfx = NEU.gfx, pixi = gfx.pixi, stage = gfx.root('finale');
    var old = stage.removeChildren(), parent = stage, stack = [], saved = g;
    var ids = drawPixiIds, next = drawPixiNext;
    old.forEach(function (child) { child.destroy({ children: true, context: true }); });
    var ctx: any = {
      globalAlpha: 1, fillStyle: '#000', globalCompositeOperation: 'source-over', imageSmoothingEnabled: false,
      save: function () {
        stack.push({ parent: parent, alpha: ctx.globalAlpha, fill: ctx.fillStyle, blend: ctx.globalCompositeOperation });
        var child = new pixi.Container(); parent.addChild(child); parent = child;
      },
      restore: function () {
        var state = stack.pop(); if (!state) return;
        parent = state.parent; ctx.globalAlpha = state.alpha; ctx.fillStyle = state.fill; ctx.globalCompositeOperation = state.blend;
      },
      translate: function (x, y) { var child = new pixi.Container(); child.position.set(x, y); parent.addChild(child); parent = child; },
      rotate: function (angle) { var child = new pixi.Container(); child.rotation = angle; parent.addChild(child); parent = child; },
      fillRect: function (x, y, w, h) {
        var shape = new pixi.Graphics();
        shape.rect(x, y, w, h).fill({ color: ctx.fillStyle, alpha: ctx.globalAlpha });
        if (ctx.globalCompositeOperation === 'lighter') shape.blendMode = 'add';
        parent.addChild(shape);
      },
      drawImage: function (source) {
        var args = Array.prototype.slice.call(arguments, 1), sx = 0, sy = 0, sw = source.width, sh = source.height, x, y, w, h;
        if (args.length === 2) { x = args[0]; y = args[1]; w = sw; h = sh; }
        else if (args.length === 4) { x = args[0]; y = args[1]; w = args[2]; h = args[3]; }
        else { sx = args[0]; sy = args[1]; sw = args[2]; sh = args[3]; x = args[4]; y = args[5]; w = args[6]; h = args[7]; }
        var live2 = source === cv2, key;
        if (live2) key = 'finale/frame';
        else {
          var id = ids.get(source);
          if (!id) { id = ++next; ids.set(source, id); drawPixiNext = next; }
          key = 'finale/' + id + '/' + [sx, sy, sw, sh].join('/');
        }
        var texture = gfx.texture(key, function () {
          if (live2) return cv2;
          var canvas = mk(sw, sh); canvas.getContext('2d').drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh); return canvas;
        });
        if (live2 && texture.source) texture.source.update();
        texture.source.scaleMode = 'nearest';
        var sprite = new pixi.Sprite(texture); sprite.position.set(x, y); sprite.width = w; sprite.height = h; sprite.alpha = ctx.globalAlpha;
        if (ctx.globalCompositeOperation === 'lighter') sprite.blendMode = 'add';
        parent.addChild(sprite);
      }
    };
    g = ctx;
    try { draw(); } finally { g = saved; }
    gfx.present('finale', cv);
  }
  var drawPixiIds = new WeakMap(), drawPixiNext = 0;
  function paint() {
    if (!NEU.gfx) return;
    drawPixi();
  }
  function step(dtMs) {
    var t;
    if (!live) return null;
    t = Math.min(0.05, Math.max(0, dtMs) / 1000);
    /* his line comes before the beam, and the beam waits for it */
    if (!(age === 0 && NEU.tboxOpen && NEU.tboxOpen())) {
      if (reduced()) calm(t);
      else play(t);
      after(t);
    }
    if (!live) return null;
    paint();
    return snapshot();
  }
  function close() {
    var was = live;
    if (live) grant(true);
    live = false;
    if (NEU.activeMinigame === 'finale') NEU.activeMinigame = null;
    if (off) off();
    off = null;
    NEU.gfx && NEU.gfx.release('finale');
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
    wordEl = rollEl = skipEl = null;
    g = null;
    cv = null;
    if (NEU.kernel && NEU.kernel.current() === 'finale') NEU.kernel.pop();
    if (was) { if (NEU.talk && NEU.talk.close) NEU.talk.close(); settle(); }
  }
  function onKey(e) {
    var k;
    if (!live) return;
    if (NEU.kernel && NEU.kernel.current() !== 'finale') return;
    k = routeKey(e);
    if (k !== 'x' && k !== 'z' && k !== 'Enter' && k !== ' ' && k !== 'Escape') return;
    e.preventDefault();
    if (e.type === 'keyup') { holdT = -1; return; }
    if (k === 'Escape') { close(); return; }
    if (NEU.tboxOpen && NEU.tboxOpen()) return;
    if (phase === 'play' && k === 'x') close();
    else if (phase === 'last' && !e.repeat) close();
    else if (phase === 'credits' && !e.repeat) holdT = 0;
  }
  function open() {
    if (live) return;
    live = true;
    age = 0;
    power = 1;
    granted = false;
    shook = false;
    hitOnce = false;
    burstOnce = false;
    fxT = -1;
    shed = [];
    embers = [];
    still = false;
    phase = 'play'; pt = 0; holdT = -1;
    if (reduced()) {
      beam = 1; skin = 0; bodyY = REST; fade = 0;
      parts = [{ x: HX, y: REST + 8, vx: 0, vy: 0, c: ACID_LO }];
    } else {
      beam = 0; skin = 1; bodyY = START; fade = 1;
      parts = [];
    }
    NEU.activeMinigame = 'finale';
    root = document.createElement('div');
    root.id = 'finale';
    root.className = 'finale';
    root.setAttribute('role', 'dialog');
    root.style.opacity = fade >= 1 ? '1' : '0';
    cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    wordEl = document.createElement('p');
    wordEl.className = 'finale__word';
    wordEl.textContent = 'Supreme.';
    wordEl.hidden = true;
    root.appendChild(cv);
    root.appendChild(wordEl);
    document.body.appendChild(root);
    g = cv.getContext('2d');
    off = function () { removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); };
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    if (NEU.kernel && NEU.kernel.current() !== 'finale') NEU.kernel.push('finale');
    if (NEU.talk) NEU.talk(['a hood. no face. the thing behind you stops.'], 'narr', 'eyes');
    paint();
  }

  NEU.finale = {
    open: open, close: close, step: step,
    get state() { return live ? snapshot() : null; }
  };
  if (NEU.kernel) NEU.kernel.register('finale', {
    tick: step, open: open, close: close, talks: true,
    running: function () { return live; },
    snapshot: function () { return NEU.gfx && NEU.gfx.mounted === 'finale' ? NEU.gfx.snapshot() : cv; }
  });
})();
