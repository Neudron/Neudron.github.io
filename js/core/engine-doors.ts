/* engine-doors.js — the art of every way out of a room.
   ───────────────────────────────────────────────────────────────────
   Exits are WALKED into (engine.js walkExits), so the art has to say
   "go through here" on its own: a passage that reads at a glance, from
   whichever wall it sits in, and that tells you whether it will let you.

   engine-kinds.js asks this module first:
     NEU.engineDoors.draw(g, e, d)  -> true when it drew (false for a
                                       `sheet` exit: the sheet draws)
     NEU.engineDoors.light(e, d)    -> a light record, or null, or
                                       undefined to keep the default

   One style per kind of passage (STYLES below). Each is drawn for four
   views, from the side the room is on (d.side):
     's'  the exit is in the north wall:   seen FACE-ON           'F'
     'n'  the exit is in the south wall:   a lit threshold, gap   'B'
     'e'  the exit is in the west wall:    seen EDGE-ON           'E'
     'w'  the exit is in the east wall:    'E', mirrored
   and floor pieces (a hatch, a stairwell) are 'H' whatever the side.

   Every piece has a SHUT state (barred, chained, boarded, unlit, cold
   blue) and an OPEN one (warm light spilling onto the floor), and it
   leans toward you as you come close (d.near): the door opens a crack,
   the curtain parts, the portcullis lifts, the light grows, and gold
   chevrons on the floor point through it.

   What a passage is made of comes from the zone it stands in (KIT); what
   you see through it is a small painting of the zone it leads to (FAR).

   PERFORMANCE. Each (style, view, state, near-step, scale, zone, goal) is
   painted ONCE into an offscreen canvas; a frame is one drawImage and a
   handful of fillRects for what moves (flames, motes, sparkles, chevrons).
   The light itself is the light engine's (light() below). Under reduced
   motion nothing moves at all.                                         */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var T = 16;

  /* the bake box, in world px, and where the feet anchor sits in it */
  var BW = 68, BH = 72, AX = 34, AY = 64;

  function look() { return NEU.engineLook; }
  function reduced() { var L = look(); return !!(L && L.reduced); }

  /* ── colour ───────────────────────────────────────────────────────── */
  var OUT = '#0A0810', VOID = '#030305';
  var WOOD = ['#2A1812', '#43281A', '#5E3B24', '#7C5432'];
  var IRON = ['#16141C', '#2E2C3A', '#4E4A60', '#7E7A98'];
  var GOLD = ['#6E5020', '#A8802E', '#E0B44A', '#FFE08A'];
  var DULL = ['#3A3428', '#5E5440', '#8A7A4A', '#A89868'];   /* a lock's brass */
  var COLD = ['#0E1226', '#1E2A4E', '#4A64A8', '#9FB8FF'];
  var VELV = ['#22081A', '#3E0F2C', '#62183F', '#8E2C58'];

  /* used when the engine has not registered the tileset (the gallery) */
  var TS_FALLBACK = {
    woods:  { '#': '#0B0E14', '.': '#0D1119', '~': '#101725', ',': '#1C2333' },
    castle: { '#': '#191426', '.': '#1A1726', '|': '#2A2238', ',': '#221D33' },
    city:   { '#': '#0E1018', '.': '#141824', '|': '#1A1D28', ',': '#1E2434' },
    home:   { '#': '#1A1A1E', '.': '#212127', '|': '#232329', ',': '#26262D' },
    prize:  { '#': '#14121C', '.': '#1A1724', '|': '#221E2E', ',': '#241F33' },
    storm:  { '#': '#0A0C18', '.': '#101426', '|': '#141A30', ',': '#1A2140' }
  };
  var WARM = { woods: '#FFE2A0', castle: '#FFC873', city: '#FFB45E', home: '#F3D2A8',
               prize: '#D9B8FF', storm: '#BFD3FF' };

  function hx(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) {
    var L = look(); if (L && L.mix) return L.mix(a, b, t);
    var x = hx(a), y = hx(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(x[i] + (y[i] - x[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o;
  }
  function relight(c, l, s?) { var L = look(); return (L && L.relight) ? L.relight(c, l, s) : c; }

  /* Everything a piece is painted with, per zone and tint. Built once. */
  var palCache = {};
  function colours(ts, tint?, hue?) {
    var key = ts + '|' + (tint || '') + '|' + (hue || '');
    if (palCache[key]) return palCache[key];
    var tsd = null;
    try { tsd = NEU.engine && NEU.engine.tilesets && NEU.engine.tilesets()[ts]; } catch (err) { tsd = null; }
    var c = (tsd && tsd.colours) || TS_FALLBACK[ts] || TS_FALLBACK.castle;
    var L = look();
    var warm = tint || (L && L.zone ? L.zone(ts).warm : null) || WARM[ts] || '#FFE2A0';
    var wall = c['#'] || '#16141E', base = c['.'] || '#141420';
    var P = {
      warm: warm,
      /* the light ramp: L4 is the core, L0 the edge of the spill */
      L: [mix(warm, '#120A10', 0.82), mix(warm, '#2A1418', 0.6), mix(warm, '#7A3A28', 0.35), warm, mix(warm, '#FFFFFF', 0.55)],
      face: relight(wall, 0.205, 1.0), faceLo: relight(wall, 0.125, 1.0),
      floor: relight(base, 0.165),
      path: mix(relight(c[','] || base, 0.28, 1.3), warm, 0.3),
      /* the magic: a portal / rift / frame's own colour */
      M: null
    };
    var m = hue || tint || (ts === 'storm' ? '#9FB8FF' : '#B892FF');
    P.M = [mix(m, '#06040C', 0.8), mix(m, '#0E0820', 0.55), mix(m, '#1A1030', 0.25), m, mix(m, '#FFFFFF', 0.6)];
    palCache[key] = P;
    return P;
  }

  /* ── the painter ──────────────────────────────────────────────────────
     R() paints world px into the bake canvas, mirrored for a west-facing
     ('w') piece so every edge-on drawing is written once. */
  var P = { g: null, S: 1, fl: false, nolock: false, lamps: null };
  function R(c, x, y, w, h) {
    if (w <= 0 || h <= 0) return;
    if (P.fl) x = -x - w;
    P.g.fillStyle = c;
    P.g.fillRect((AX + x) * P.S, (AY + y) * P.S, w * P.S, h * P.S);
  }
  function D(c, x, y) { R(c, x, y, 1, 1); }
  function rub(x, y, w, h) { P.g.clearRect((AX + (P.fl ? -x - w : x)) * P.S, (AY + y) * P.S, w * P.S, h * P.S); }
  /* a little sprite from rows; '.' is empty, other chars index pal */
  function stamp(rows, pal, x, y) {
    for (var r = 0; r < rows.length; r++) for (var k = 0; k < rows[r].length; k++) {
      var ch = rows[r].charAt(k);
      if (ch !== '.' && pal[ch]) R(pal[ch], x + k, y + r, 1, 1);
    }
  }
  var PADLOCK = ['..sss..', '.s...s.', '.s...s.', 'kkkkkkk', 'kHGGGgk', 'kHGkGgk', 'kHGkGgk', 'kGGGggk', 'kkkkkkk'];
  function padlock(x, y) { if (P.nolock) return; stamp(PADLOCK, { s: IRON[3], k: OUT, H: DULL[3], G: DULL[2], g: DULL[1] }, x - 1, y); }
  /* a chain on a slope from (x0,y0) to (x1,y1), links alternating */
  function chain(x0, y0, x1, y1) {
    if (P.nolock) return;   /* the lock is gone: so is its chain (the cast's padlockOff) */
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (var i = 0; i <= n; i += 2) {
      var x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
      R(OUT, x - 1, y - 1, 3, 3);
      if ((i >> 1) & 1) R(IRON[2], x, y - 1, 1, 3); else R(IRON[3], x - 1, y, 3, 1);
    }
  }
  /* a plank, nailed, on a slope */
  function plank(x0, y0, x1, y1) {
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (var i = 0; i <= n; i++) {
      var x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
      R(OUT, x - 1, y - 1, 3, 5); R(OAK[2], x - 1, y, 3, 3); R(OAK[3], x - 1, y, 3, 1);
    }
    D(IRON[3], Math.round(x0 + (x1 - x0) * 0.12), Math.round(y0 + (y1 - y0) * 0.12) + 1);
    D(IRON[3], Math.round(x0 + (x1 - x0) * 0.88), Math.round(y0 + (y1 - y0) * 0.88) + 1);
  }

  /* ── what a passage is made of: the zone it stands in ───────────────
     m: the frame, [joint, dark, mid, light, edge]; prof: which opening; j: how thick the frame is; course: its block height. */
  var OAK = ['#2A1A18', '#4C3028', '#6E4836', '#8E6448'], LEAF = ['#16302C', '#24483A', '#386448', '#5A8A58', '#8CB878'];
  var KIT = {
    woods:   { m: ['#241A20', '#443230', '#64493A', '#8A694C', '#B2946C'], prof: 'round', j: 5, course: 9, leaf: 'oak' },
    castle:  { m: ['#241E3A', '#443C62', '#625A86', '#8880AC', '#B8B0D2'], prof: 'gothic', j: 5, course: 6, leaf: 'oak' },
    city:    { m: ['#24161E', '#54323A', '#7A4A4A', '#9C685E', '#C0907E'], prof: 'flat', j: 4, course: 4, leaf: 'shop' },
    home:    { m: ['#3A2E40', '#6A5C72', '#988A9C', '#C2B4BE', '#EADEDC'], prof: 'flat', j: 3, course: 40, leaf: 'panel' },
    savanna: { m: ['#4A2A22', '#844E34', '#AC7048', '#CE965E', '#EABE84'], prof: 'mud', j: 5, course: 8, leaf: 'cloth' },
    prize:   { m: ['#442014', '#84501E', '#B8802C', '#DEB04A', '#FFE6A0'], prof: 'flat', j: 3, course: 40, leaf: 'star' },
    exo:     { m: ['#141C2A', '#34445A', '#54687E', '#7E94A6', '#B4C8D0'], prof: 'bulk', j: 5, course: 12, leaf: 'slide' },
    storm:   { m: ['#141C2E', '#34425C', '#52667E', '#76899E', '#A8BCC8'], prof: 'round', j: 6, course: 7, leaf: 'oak' }
  };
  function kitOf(ts) {
    ts = String(ts || '').replace(/^wex_/, '');
    ts = { lab: 'exo', mountain: 'storm', tavern: 'home', scal: 'castle', dungeon: 'castle' }[ts] || ts;
    return KIT[ts] ? ts : 'castle';
  }
  /* the opening: half-widths, top row first, the last row is the sill */
  function prof(top, w, h) { var a = top.slice(); while (a.length < h) a.push(w); return a; }
  var PROF = {
    gothic: prof([1, 2, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7], 7, 30), round: prof([3, 4, 5, 6, 6, 7], 7, 28), mud: prof([4, 5, 6, 6, 7, 7], 7, 28),
    flat: prof([7], 7, 28), bulk: prof([4, 5, 6, 7], 7, 29), wide: prof([9, 10], 10, 28), slot: prof([7], 7, 40), low: prof([4, 6, 7, 8, 8], 9, 23)
  };
  function inside(pr, x, y) { var h = pr[y + pr.length]; return h !== undefined && x >= -h && x < h; }
  /* a frame of cut blocks that follows the opening: lit on its upper left, dark on its right, joints that fan over the arch */
  function frame(pr, j, m, course) {
    var top = -pr.length, spring = top; while (pr[spring - top] < 7) spring++;
    function block(x, y) {
      if (y >= spring || course > 30) return y < spring - 1 && course > 30 ? 0 : Math.floor((y + 200) / course) * 2 + (x < 0 ? 0 : 1);
      return 100 + Math.floor(Math.atan2(spring + 2 - y, x + 0.5) * 7 / Math.PI + 0.5);
    }
    for (var y = Math.max(-AY, top - j - 1); y < 0; y++) for (var x = -9 - pr[pr.length - 1]; x < 9 + pr[pr.length - 1]; x++) {
      if (inside(pr, x, y)) continue;
      var d = 99;
      for (var b = -j - 1; b <= j + 1; b++) for (var a = -j - 1; a <= j + 1; a++) if (y + b < 0 && inside(pr, x + a, y + b)) d = Math.min(d, a * a + b * b);
      d = Math.sqrt(d);
      if (d > j + 1.3) continue;
      if (d > j + 0.3) { D(m[0], x, y); continue; }
      var k = block(x, y), up = block(x, y - 1), h = hashf(k, 3), c = h < 0.3 ? 1 : h > 0.75 ? 3 : 2;
      if (d < 1.2) c = x < 0 ? 1 : 3;                                  /* the reveal */
      else if (d > j - 0.8) c = x < 0 || y < top ? 4 : 1;
      if (block(x + 1, y) !== k || block(x, y + 1) !== k) c = 0; else if (up !== k && c < 4) c++;
      D(m[c], x, y);
    }
  }
  /* a course wall, seen face-on */
  function courses(m, x, y, w, h, bh) {
    R(m[2], x, y, w, h);
    for (var r = 0; r * bh < h; r++) {
      var y0 = y + r * bh, hh = Math.min(bh, y + h - y0), off = (r & 1) * 4;
      R(m[3], x, y0, w, 1); R(m[0], x, y0 + hh - 1, w, 1);
      for (var k = off - 8; k < w; k += 8) { if (k >= 0) R(m[0], x + k, y0, 1, hh); if (hashf(k + r * 7, 5) < 0.35) R(m[1], x + Math.max(0, k + 1), y0 + 1, Math.min(6, w - Math.max(0, k + 1)), Math.max(0, hh - 2)); }
    }
  }
  /* a bracket lantern: the light() of the passage hangs in it */
  function lantern(x, y, on, c?) {
    R(OUT, x - 2, y - 1, 5, 8); R(IRON[2], x - 1, y - 1, 3, 1); D(IRON[3], x, y - 2);
    R(on ? c || '#FFB84A' : COLD[1], x - 1, y, 3, 5); R(on ? '#FFE9A8' : COLD[2], x, y + 1, 1, 3); R(IRON[1], x - 2, y + 5, 5, 1);
    if (on && P.lamps) P.lamps.push(x, y + 2);
  }
  /* leaves in clusters along a line of [x, y, r] */
  function foliage(list, dark?) {
    for (var pass = 0; pass < 4; pass++) for (var i = 0; i < list.length; i++) {
      var b = list[i], r = b[2] - [-1, 0, 2, 3][pass];
      for (var y = -r; y <= r; y++) for (var x = -r - 1; x <= r + 1; x++) {
        var n = hashf(((b[0] + x) >> 1) * 13 + ((b[1] + y) >> 1) * 7 + pass, 9);
        if (x * x * 0.8 + y * y * 1.2 > r * r * (0.7 + n * 0.5)) continue;
        if (pass > 1 && n < 0.45) continue;
        D(pass === 0 ? '#0E1C1E' : LEAF[Math.max(0, pass - (dark ? 1 : 0))], b[0] + x - (pass > 1 ? 1 : 0), b[1] + y - (pass > 1 ? 2 : 0));
      }
    }
  }

  /* ── the far side ───────────────────────────────────────────────────
     Every open passage shows where it goes: a small painting of the DESTINATION zone, path running into it, one lamp at the end. */
  var FAR = {
    woods:   { sky: ['#122434', '#1E3E4A', '#3E7470'], sil: '#14282E', far: '#28504E', fl: ['#2E5046', '#3A6252'], path: ['#7E6E58', '#A29078'], lamp: '#FFC860' },
    castle:  { sky: ['#1C1432', '#30244E', '#54427C'], sil: '#2A2046', far: '#43366A', fl: ['#4A4070', '#5C5284'], path: ['#7E2C56', '#A63E6A'], lamp: '#FFB84A' },
    city:    { sky: ['#101632', '#222C56', '#544888'], sil: '#161E3C', far: '#2A3260', fl: ['#303C5C', '#3E4C70'], path: ['#56668C', '#7484A8'], lamp: '#FF5FAE' },
    home:    { sky: ['#4A4268', '#5E5680', '#7E749C'], sil: '#5E3E38', far: '#74504A', fl: ['#84583E', '#9E7048'], path: ['#5A5CA6', '#7E82CA'], lamp: '#FFD070' },
    savanna: { sky: ['#4A2654', '#9A4460', '#EE9A52'], sil: '#4C2840', far: '#7E3E50', fl: ['#A46646', '#BC8052'], path: ['#D49C6A', '#E8BC88'], lamp: '#FFC04A' },
    prize:   { sky: ['#30103A', '#621C50', '#A03070'], sil: '#4A163E', far: '#7A2456', fl: ['#46264E', '#5E3664'], path: ['#A82854', '#CE4870'], lamp: '#FFCC50' },
    exo:     { sky: ['#0E1A28', '#1A3244', '#2E5E70'], sil: '#142232', far: '#24404E', fl: ['#2C4054', '#3E566C'], path: ['#2E90A8', '#6ADCE8'], lamp: '#50E8FF' },
    storm:   { sky: ['#101830', '#22345A', '#54709A'], sil: '#182440', far: '#30466C', fl: ['#304460', '#42587A'], path: ['#62789A', '#869EBC'], lamp: '#BFD3FF' }
  };
  function skyline(z, i, w) {
    var u = i / w, d = Math.abs(i + 0.5 - w / 2);
    switch (z) {
      case 'woods': return d < w * 0.16 ? 0 : 5 + Math.round(d * 0.7) + [0, 2, 4, 1, 3][i % 5];
      case 'castle': return d < w * 0.2 ? 0 : i % 5 < 2 ? 99 : 0;
      case 'city': return d < w * 0.14 ? 0 : [7, 7, 7, 10, 10, 5, 5, 9, 9, 9, 6, 6][i % 12] + (d > w * 0.35 ? 3 : 0);
      case 'home': return u < 0.36 ? 5 : u > 0.72 ? 9 : 0;
      case 'savanna': return u > 0.55 && u < 0.98 ? (Math.abs(u - 0.76) < 0.05 ? 7 : 0) : 1;
      case 'prize': return d < w * 0.22 ? 0 : 99;
      case 'exo': return d < w * 0.2 ? 0 : i % 4 === 0 ? 99 : 6;
    }
    return 3 + Math.round(d * 0.8) + (i % 3);
  }
  function far(z, x, y, w, h, clip?) {
    var F = FAR[z], hz = Math.round(h * 0.45), i, j, t;
    function px(c, a, b, ww, hh) {                                     /* clipped to the opening */
      if (!clip) { a = Math.max(0, a); b = Math.max(0, b); R(c, x + a, y + b, Math.min(ww, w - a), Math.min(hh, h - b)); return; }
      for (var v = Math.max(0, b); v < Math.min(h, b + hh); v++) { var hw = clip[clip.length + y + v]; if (hw === undefined) continue; var l = Math.max(x + a, -hw), r = Math.min(x + a + ww, hw); R(c, l, y + v, r - l, 1); }
    }
    px(F.sky[0], 0, 0, w, h); px(F.sky[1], 0, hz * 0.4 | 0, w, h); px(F.sky[2], 0, hz - 4, w, 4);
    if (z === 'savanna') { px('#FFD27A', w * 0.3 | 0, hz - 5, 4, 5); px('#FFB04A', (w * 0.3 | 0) - 1, hz - 3, 6, 3); }
    if (z === 'woods' || z === 'storm') { px('#DCE6EA', w * 0.6 | 0, 3, 2, 2); }
    for (i = 0; i < w; i++) {
      t = Math.min(hz, skyline(z, i, w)); if (!t) continue;
      px(F.sil, i, hz - t, 1, t);
      if (i && skyline(z, i - 1, w) < skyline(z, i, w)) px(F.far, i, hz - t, 1, t);
      else if (t < hz) px(F.far, i, hz - t, 1, 1);
    }
    if (z === 'savanna') { px(F.sil, w * 0.55 | 0, hz - 9, w * 0.44 | 0, 2); px(F.far, w * 0.6 | 0, hz - 10, w * 0.32 | 0, 1); }
    if (z === 'city') for (i = 1; i < w; i += 3) if (skyline(z, i, w) > 6) px(hashf(i, 2) < 0.5 ? '#FFD070' : '#8890C0', i, hz - 5 - (i % 2), 1, 2);
    if (z === 'prize') for (i = 1; i < w; i += 2) if (skyline(z, i, w)) px(F.far, i, 0, 1, hz);
    for (j = hz; j < h; j++) {                                          /* the floor, and the way over it */
      var u = (j - hz + 1) / (h - hz), hw = Math.max(1, Math.round((0.08 + 0.34 * u) * w)), row = Math.floor(2.4 / (u + 0.12)) & 1, mid = w / 2 | 0;
      px(F.fl[row], 0, j, w, 1); px(F.path[row], mid - hw, j, hw * 2, 1); px(F.path[1], mid - hw, j, 1, 1);
    }
    t = w / 2 | 0; i = w > 20 ? 7 : 3;                                  /* the lamp at the end, and what it touches */
    px(mix(F.path[1], F.lamp, 0.55), t - 2, hz, 4, 2); px(mix(F.sky[2], F.lamp, 0.35), t - 2, hz - 7, 4, 6);
    px(F.lamp, t - 1, hz - 6, 2, 3); px('#FFF4D0', t - 1, hz - 5, 1, 1); px(F.sil, t - 1, hz - 3, 1, 3);
  }

  /* ── leaves: a door's own face, sampled so it can stand ajar ──────── */
  function leafPx(kind, c, r, h) {
    var e = c === 0 || r === 0 ? 1 : c === 13 || r === h - 1 ? -1 : 0, d, t;
    switch (kind) {
      case 'shop':
        if (r > 3 && r < 14 && c > 2 && c < 11) return c === 3 || r === 4 ? '#1C343C' : (c + r) % 9 === 0 ? '#FFF0C0' : r > 10 ? '#E8A850' : '#FFCC70';
        if (r === 18 && c > 1 && c < 12) return '#C4CED6'; if (r === 19 && c > 1 && c < 12) return '#24444C';
        if (r > h - 5) return e < 0 ? '#5A6270' : r === h - 4 ? '#B0BAC4' : '#848E9A';
        return e > 0 ? '#5CA0A0' : e < 0 ? '#1E4048' : '#36707A';
      case 'panel':
        d = Math.sqrt((c - 6.5) * (c - 6.5) + (r - 7) * (r - 7));
        if (d < 3.2) return c === 6 || r === 7 ? '#5A2E50' : '#FFD890'; if (d < 4.3) return r < 7 ? '#C486AC' : '#4E2244';
        if ((r === 14 || r === h - 4) && c > 2 && c < 11) return r === 14 ? '#54264A' : '#B06C98'; if ((c === 3 || c === 10) && r > 14 && r < h - 4) return c === 3 ? '#54264A' : '#B06C98';
        if (c === 11 && (r === 15 || r === 16)) return r === 15 ? GOLD[3] : GOLD[1];
        return e > 0 ? '#B06C98' : e < 0 ? '#54264A' : '#86466E';
      case 'cloth':
        t = r % 9; d = (c + (r / 9 | 0) * 2) % 4;
        if (r > h - 4) return c % 2 ? '#E8C88C' : '#7A3A3A';
        if (t < 2) return '#3E4480'; if (t === 2) return '#E8D8B0'; if (t < 6) return (t === 3 && d === 1) || (t === 4 && d !== 3) || (t === 5 && d === 1) ? '#F0C060' : '#B04A3A'; if (t === 6) return '#E8D8B0';
        return c % 5 === 0 ? '#2E7A78' : '#46A098';
      case 'star':
        d = Math.abs(c - 6.5) + Math.abs(r - 9);
        if (d < 3.6 || (Math.abs(c - 6.5) < 1 && Math.abs(r - 9) < 5) || (r === 9 && c > 1 && c < 12)) return r < 9 ? GOLD[3] : GOLD[2];
        if (r > h - 4) return r === h - 3 ? GOLD[3] : GOLD[1];
        if (c === 11 && r === 17) return GOLD[3];
        return e > 0 ? '#D85888' : e < 0 ? '#621638' : (c + r) % 6 === 0 || (c - r + 60) % 6 === 0 ? '#86204E' : '#AC3064';
      case 'slide':
        if (c === 6 || c === 7) return c === 6 ? '#1A2636' : '#9CB4C4';
        if (r === 9 || r === 10) return r === 9 ? '#50E8FF' : '#1E6478'; if (r % 10 === 5) return '#26364A'; if (r % 10 === 6) return '#86A0B2';
        if ((r > h - 6) && ((c + r) >> 1) % 3 === 0) return '#D8A83A'; if (r > h - 6) return '#242A34';
        return e > 0 || c === 8 ? '#90A8B8' : e < 0 ? '#2A3C50' : '#5A7086';
    }
    t = r === 5 || r === h - 7; if (t || r === 6 || r === h - 6) return c > 11 ? OAK[1] : c % 4 === 1 && t ? IRON[3] : t ? IRON[2] : IRON[1];
    if (c === 11 && r > 13 && r < 18) return r === 14 ? GOLD[3] : r === 17 ? GOLD[1] : GOLD[2];
    if (c % 4 === 3) return OAK[0]; if (c % 4 === 0 || r === 0) return OAK[3];
    return hashf((c >> 2) * 5 + ((r + (c >> 2) * 5) / 7 | 0), 4) < 0.3 ? OAK[1] : OAK[2];
  }
  /* hinge on the left (or two halves that slide): lw of 14 px still in the way */
  function leaf(kind, pr, lw) {
    var h = pr.length, y0 = -h, r, c, x, col;
    for (r = 0; r < h; r++) for (x = -7; x < 7; x++) {
      if (!inside(pr, x, y0 + r)) continue;
      if (kind === 'slide') { var half = lw / 2, c0 = x < 0 ? x + 7 + (7 - half) : x + half; if (x < 0 ? x + 7 >= half : 7 - x > half) continue; c = x < 0 ? Math.floor(c0) : Math.floor(c0) + (7 - Math.ceil(half)) - (7 - Math.ceil(half)); if (x >= 0) c = 7 + (x - (7 - Math.ceil(half))); }
      else { if (x + 7 >= lw) continue; c = Math.floor((x + 7) * 14 / lw); }
      col = leafPx(kind, c, r, h); D(col, x, y0 + r);
    }
    if (lw < 14 && kind !== 'slide') for (r = 0; r < h; r++) if (inside(pr, -7 + lw, y0 + r)) D(OUT, -7 + lw, y0 + r);
  }
  var AJAR = [9, 5, 3];

  /* what a zone hangs on its frame */
  function dress(z, pr, open, lamps) {
    var t = -pr.length, m = KIT[z].m, i, k;
    if (z === 'castle') {
      R(m[0], -3, t - 8, 6, 8); R(m[4], -2, t - 7, 4, 1); R(m[3], -2, t - 6, 4, 5); R(open ? GOLD[2] : m[1], -1, t - 5, 2, 1); R(open ? GOLD[2] : m[1], -1, t - 4, 1, 2); R(open ? GOLD[2] : m[1], -1, t - 2, 2, 1);
      R(m[0], -13, -3, 6, 3); R(m[4], -12, -3, 5, 1); R(m[2], -12, -2, 5, 2); R(m[0], 7, -3, 6, 3); R(m[3], 7, -3, 5, 1); R(m[1], 7, -2, 5, 2);
      if (lamps) { lantern(-15, -25, open); lantern(15, -25, open); R(IRON[1], -15, -28, 4, 1); R(IRON[1], 12, -28, 4, 1); }
    } else if (z === 'city') {
      R(m[0], -13, t - 7, 26, 5); R('#8C96AA', -12, t - 6, 24, 3); R('#B6BECC', -12, t - 6, 24, 1); R('#4E566A', -12, t - 3, 24, 1);
      if (lamps) { R(OUT, -3, t - 13, 6, 6); R(IRON[2], -3, t - 13, 6, 2); R(open ? '#FFD98A' : COLD[1], -2, t - 11, 4, 3); if (open && P.lamps) P.lamps.push(0, t - 10); }
      R('#6A7284', -12, 0, 24, 2); R('#98A2B4', -12, 0, 24, 1);
    } else if (z === 'home') {
      R(m[0], -13, t - 6, 26, 4); R(m[4], -12, t - 5, 24, 1); R(m[2], -12, t - 4, 24, 2);
      for (k = -1; k <= 1; k += 2) { i = k * 14; R(OUT, i - 3, -6, 6, 6); R('#A8583E', i - 2, -6, 4, 5); R('#CC7E56', i - 2, -6, 4, 1); foliage([[i, -9, 4]]); D('#F09AC0', i - 2, -11); D('#F6C8D8', i + 1, -9); D('#F09AC0', i, -13); }
      if (lamps) lantern(-10, t + 3, open);
    } else if (z === 'savanna') {
      R(m[0], -15, t - 8, 30, 4); for (i = -14; i < 14; i++) { R(i % 3 ? '#B08A50' : '#7E5C34', i, t - 7, 1, 2); D('#D8B474', i, t - 8); }
      for (i = -12; i < 12; i += 4) { k = t - 3; if (i > -6 && i < 4) { D('#F0E0C0', i + 1, k); R('#3E4480', i, k + 1, 3, 1); } }
      for (i = t + 6; i < -4; i += 6) for (k = -1; k <= 1; k += 2) { R('#F0E0C0', k < 0 ? -11 : 9, i, 2, 1); R('#3E4480', k < 0 ? -11 : 9, i + 1, 2, 2); }
      R('#F0E6D0', -5, t - 12, 2, 2); R('#F0E6D0', 3, t - 12, 2, 2); R('#E0D0B0', -4, t - 11, 2, 2); R('#E0D0B0', 2, t - 11, 2, 2); R('#E0D0B0', -2, t - 10, 4, 3); D(OUT, -1, t - 9); D(OUT, 0, t - 9);
      if (lamps) { lantern(-14, t - 1, open, '#FF9A3A'); lantern(14, t - 1, open, '#FF9A3A'); }
    } else if (z === 'prize') {
      for (i = t; i < -2; i += 5) for (k = -1; k <= 1; k += 2) { R(open ? '#FFD24A' : '#5A4A5E', k < 0 ? -9 : 7, i, 2, 2); D(open ? '#FFF6D0' : '#7A6A7E', k < 0 ? -9 : 7, i); }
      for (i = -6; i <= 4; i += 5) { R(open ? '#FFD24A' : '#5A4A5E', i, t - 3, 2, 2); D(open ? '#FFF6D0' : '#7A6A7E', i, t - 3); }
      if (open && P.lamps) P.lamps.push(0, t - 2);
    } else if (z === 'exo') {
      k = open ? '#50E8FF' : '#FF5A5A'; i = open ? '#1E6478' : '#6A2430';
      R(OUT, -5, t - 8, 10, 4); R(i, -4, t - 7, 8, 2); R(k, -4, t - 7, 8, 1);
      for (i = t + 5; i < -8; i += 9) { R(k, -10, i, 1, 5); R(k, 9, i, 1, 5); }
      for (i = 0; i < 4; i++) { R(i & 1 ? '#D8A83A' : '#242A34', -12, -6 + i, 4, 1); R(i & 1 ? '#D8A83A' : '#242A34', 8, -6 + i, 4, 1); }
    } else if (z === 'storm') {
      R(LEAF[1], -13, t + 2, 3, 6); R(LEAF[2], -13, t + 2, 2, 3); R(LEAF[1], 9, -8, 4, 5); R(LEAF[2], 9, -8, 3, 2); R(LEAF[2], -4, t - 7, 7, 1); R(LEAF[1], -5, t - 6, 5, 2);
      for (i = 0; i < 6; i++) { k = [3, 5, 4, 7, 9, 10][i]; rub(k, t - 7 + i, 14 - k, 1); D(m[0], k, t - 7 + i); }   /* the corner that fell, and where it lies */
      R(m[0], 13, -5, 6, 5); R(m[2], 14, -4, 4, 4); R(m[4], 14, -4, 3, 1); R(m[1], 16, -3, 2, 3);
      k = open ? '#9CC8FF' : COLD[1]; for (i = -1; i <= 1; i += 2) { R(k, i * 10 - 1, -19, 2, 5); D(k, i * 10, -21); D(k, i * 10 - 1, -13); }
      if (lamps) lantern(-15, -26, open);
    } else {
      foliage([[-11, t - 1, 6], [-3, t - 5, 6], [6, t - 4, 6], [12, t, 5], [-13, -3, 3], [13, -2, 3]]);
      R('#A24A6E', -8, t - 4, 1, 1); R('#E08AA8', 7, t - 7, 1, 1); R('#E08AA8', -13, -5, 1, 1);
      if (lamps) lantern(0, t + 1, open);
    }
  }
  function shutF(z, h) {
    if (z === 'exo') { if (!P.nolock) { R('#FF5A5A', -5, -17, 10, 2); R('#6A2430', -5, -15, 10, 1); } return; }
    chain(-7, -h + 9, 6, -9); padlock(-2, -Math.round(h / 2) - 4);
  }

  /* seen edge-on: the way runs left through the wall. The far side of the cut shows its face, the near side only its cap. */
  /* the far jamb of a side passage, seen face-on: big quiet pieces, the zone's own way of building */
  function jamb(z, m, x, y, w, h) {
    var i, b = y + h;
    R(m[2], x, y, w, h);
    if (z === 'castle' || z === 'city' || z === 'storm') {
      for (i = y + 6; i < b; i += 6) { R(m[1], x, i, w, 1); R(m[1], x + (((i - y) / 6) & 1 ? 3 : 8), i - 5, 1, 5); }
    } else if (z === 'savanna') { R('#F0E0C0', x, y + 7, w, 1); for (i = 0; i < w; i += 3) R('#3E4480', x + i, y + 9, 2, 1); R(m[1], x, b - 4, w, 4); }
    else if (z === 'home' || z === 'prize') { R(m[3], x, b - 9, w, 1); R(m[1], x, b - 8, w, 8); for (i = 2; i < w; i += 5) R(m[2], x + i, b - 6, 3, 5); }
    else if (z === 'exo') { R(m[1], x, y + (h >> 1), w, 1); R(m[3], x, y + (h >> 1) + 1, w, 1); D(m[4], x + w - 3, y + 3); D(m[4], x + w - 3, b - 3); }
    else for (i = y + 5; i < b; i += 5) { R(m[1], x, i, w, 1); D(m[1], x + ((i * 3) % w + w) % w, i - 2); }
    R(m[0], x, y, w, 1); R(m[1], x, y + 1, w, 1);                                 /* the lintel's shadow */
    R(m[1], x, b - 1, w, 1);
  }
  function pier(m, x, top, bh) {
    var h = -12 - top, i;
    R(m[0], x - 1, top - 3, 9, h + 4); R(m[2], x, top, 7, h); R(m[3], x + 1, top, 2, h); R(m[4], x, top, 1, h); R(m[1], x + 5, top, 2, h);
    for (i = top + bh + 1; i < -16; i += bh) { R(m[0], x, i, 7, 1); R(m[4], x, i + 1, 3, 1); }
    R(m[4], x - 1, top - 2, 9, 1); R(m[3], x - 1, top - 1, 9, 1); R(m[1], x - 1, top, 9, 1);       /* capital */
    R(m[3], x - 1, -15, 9, 2); R(m[4], x - 1, -15, 3, 1); R(m[1], x - 1, -13, 9, 1); R(m[1], x + 6, -15, 2, 3);     /* base */
  }
  function sideCut(z, dz, open, nl, kind, tall?) {
    var K = KIT[z], m = K.m, F = FAR[dz], i, top = -(tall || 34), lw;
    R(m[0], -9, top - 1, 19, 1 - top);
    jamb(z, m, -9, top + 2, 12, -16 - top); R(m[4], -9, top, 12, 1); R(m[3], -9, top + 1, 12, 1);
    if (open) {                                                         /* the far light on the cut's face, floor and all */
      R(F.sky[1], -9, top + 5, 4, -14 - top - 5); R(F.sky[2], -9, -20, 4, 6); R(F.lamp, -8, -21, 2, 3); D('#FFF4D0', -8, -20);
      R(m[0], -5, top + 4, 1, -18 - top); R(mix(m[3], F.lamp, 0.5), -4, top + 5, 1, -19 - top);
    } else R(VOID, -9, top + 5, 4, -14 - top - 5);
    R(open ? F.fl[0] : m[0], -9, -14, 18, 13);
    if (open) { R(F.path[0], -9, -12, 18, 9); for (i = -6; i < 8; i += 5) R(F.fl[1], i, -12, 1, 9); R(F.path[1], -9, -12, 18, 1); R(mix(F.path[1], F.lamp, 0.4), -9, -11, 3, 7); }
    /* the pier on the room's side, with its capital */
    pier(m, 3, top, z === 'exo' ? 9 : K.course > 30 ? 60 : 6);
    R(m[0], -9, -2, 19, 3); R(m[2], -9, -1, 18, 1); R(m[3], 3, -3, 7, 1); R(m[2], 3, -2, 7, 2);          /* the near side's cap */
    if (kind) {
      lw = open ? AJAR[nl] : 14;
      if (lw === 14 || kind === 'slide') { if (lw > 3) { i = kind === 'slide' && open ? Math.round(12 * lw / 14) : 28; for (var r = 0; r < Math.min(i, -3 - top - 4); r++) { var c = leafPx(kind, 3, r, 29); R(leafPx(kind, 1, r, 29), 0, top + 5 + r, 1, 1); R(c, 1, top + 5 + r, 2, 1); D(OUT, -1, top + 5 + r); } } }
      else for (i = 0; i < 14 - lw; i++) for (r = 0; r < 18; r++) D(leafPx(kind, Math.floor(i * 14 / (14 - lw)), Math.floor(r * 1.5), 28), 2 - i, top + 4 + r);
    }
    if (z === 'exo') { i = open ? '#50E8FF' : '#FF5A5A'; R(i, 6, top + 5, 2, 9); } else if (z === 'prize') for (i = top + 4; i < -16; i += 4) { R(open ? '#FFD24A' : '#5A4A5E', 6, i, 2, 2); } else lantern(12, top + 7, open, z === 'savanna' ? '#FF9A3A' : null);
    if (z === 'woods') foliage([[-6, top - 1, 5], [2, top - 4, 6], [9, top - 2, 5]]);
    if (!open) { if (kind) { if (z !== 'exo') padlock(0, -20); } else { plank(-7, top + 9, 2, -5); plank(-7, -7, 2, top + 12); } }
  }
  /* seen from behind: the wall's top with a gap in it, the way running down and out */
  function backCut(z, dz, open, nl, kind, half?) {
    var m = KIT[z].m, F = FAR[dz], w = half || 7, i, k, lw = open ? AJAR[nl] : 14;
    R(m[0], -w - 6, -21, w * 2 + 12, 21);
    if (open) {
      R(F.fl[0], -w, -17, w * 2, 17); R(F.path[0], -w + 2, -17, w * 2 - 4, 17); for (i = -14; i < 0; i += 5) R(F.fl[1], -w + 2, i, w * 2 - 4, 1); R(F.path[1], -w + 2, -17, 1, 17);
      R(mix(F.path[1], F.lamp, 0.35), -w + 1, -5, w * 2 - 2, 5); R(mix(F.path[1], F.lamp, 0.6), -w + 2, -2, w * 2 - 4, 2);
    } else R(VOID, -w, -17, w * 2, 17);
    for (k = -1; k <= 1; k += 2) {                                      /* two piers from above */
      i = k < 0 ? -w - 5 : w; R(m[2], i, -20, 5, 20); R(m[4], i, -20, 5, 1); R(m[3], i, -19, 1, 19); R(m[1], i + 4, -19, 1, 19); R(m[0], i, -12, 5, 1); R(m[3], i, -11, 5, 1); R(m[0], i, -5, 5, 1); R(m[3], i, -4, 5, 1);
      R(m[0], i - 1, -25, 7, 6); R(m[3], i, -24, 5, 4); R(m[4], i, -24, 5, 1);
      if (z === 'exo') R(open ? '#50E8FF' : '#FF5A5A', i + 1, -23, 3, 2); else if (z === 'prize') { R(open ? '#FFD24A' : '#5A4A5E', i + 1, -23, 3, 2); } else if (z === 'woods') foliage([[i + 2, -23, 5]]); else lantern(i + 2, -29, open, z === 'savanna' ? '#FF9A3A' : null);
    }
    R(m[0], -w, -20, w * 2, 4); R(m[4], -w, -19, w * 2, 1); R(m[3], -w, -18, w * 2, 1);                /* the sill */
    if (kind) {
      if (kind === 'slide') { k = Math.round(lw / 2); if (k > 1) { R('#2A3C50', -7, -13, k, 5); R('#90A8B8', -7, -13, k, 2); R('#2A3C50', 7 - k, -13, k, 5); R('#90A8B8', 7 - k, -13, k, 2); } }
      else { R(OUT, -7, -14, lw, 6); for (i = 0; i < lw; i++) { R(leafPx(kind, i * 14 / lw | 0, 2, 28), -7 + i, -13, 1, 2); R(leafPx(kind, i * 14 / lw | 0, 20, 28), -7 + i, -11, 1, 2); } }
    }
    if (!open) { if (!kind) { plank(-w, -13, w - 1, -4); plank(-w, -4, w - 1, -13); } else if (z !== 'exo') { chain(-7, -11, 6, -5); padlock(-2, -13); } }
  }
  function sill(m, w) { R(m[0], -w - 1, -1, w * 2 + 2, 4); R(m[4], -w, 0, w * 2, 1); R(m[2], -w, 1, w * 2, 1); }

  /* ── the styles ───────────────────────────────────────────────────────
     draw(o, open, nl, C, v)  the piece        o: 'F'|'B'|'E'|'H'|'P'
     nl is the near step: 0 far, 1 close, 2 touching. v = variant. C.z is
     the zone it stands in, C.to the zone it leads to. */
  var STYLES = {};
  var DESC = {};
  function style(name, desc, def) { STYLES[name] = def; DESC[name] = desc; }
  function passage(kindOf) {
    return function (o, open, nl, C) {
      var K = KIT[C.z], pr = PROF[K.prof], kind = kindOf(K);
      if (o === 'E') { sideCut(C.z, C.to, open, nl, kind); return; }
      if (o !== 'F') { backCut(C.z, C.to, open, nl, kind); return; }
      if (open) far(C.to, -8, -pr.length, 16, pr.length, pr); else for (var y = -pr.length; y < 0; y++) { var hw = pr[y + pr.length]; R(y < -8 ? VOID : COLD[0], -hw, y, hw * 2, 1); }
      if (kind) leaf(kind, pr, open ? AJAR[nl] : 14);
      frame(pr, K.j, K.m, K.course); sill(K.m, K.j + 7); dress(C.z, pr, open, true);
      if (!open) { if (kind) shutF(C.z, pr.length); else { plank(-9, -21, 8, -7); plank(-9, -7, 8, -20); } }
    };
  }
  style('door', 'a door in a frame of the zone\'s own make (oak, shop glass, painted panel, woven cloth, dressing-room star, steel): it stands ajar and swings open as you come near',
    { draw: passage(function (K) { return K.leaf; }), motes: 1 });
  style('arch', 'an open archway in the zone\'s own masonry: you see straight through it to where it goes; boarded over when shut',
    { draw: passage(function () { return null; }), motes: 1 });
  style('lift', 'a lift: brushed doors that slide apart, a floor dial over them, a call button', {
    draw: function (o, open, nl, C) {
      var K = KIT[C.z], m = K.m, pr = PROF.flat, i, t = -pr.length;
      if (o === 'E') { sideCut(C.z, C.to, open, nl, 'slide'); return; }
      if (o !== 'F') { backCut(C.z, C.to, open, nl, 'slide'); return; }
      R('#3E4A62', -7, t, 14, 28);
      if (open) { R('#D8E4E8', -7, t, 14, 2); R('#8898B0', -7, t + 2, 14, 16); for (i = -7; i < 7; i += 4) R('#66789A', i, t + 2, 1, 16); R('#C4D0DC', -7, -13, 14, 1); R(FAR[C.to].fl[1], -7, -10, 14, 10); R(FAR[C.to].path[1], -4, -8, 8, 6); }
      leaf('slide', pr, open ? AJAR[nl] : 14);
      frame(pr, 5, m, 12); sill(m, 12);
      R(OUT, -8, t - 11, 16, 8); R(m[3], -7, t - 10, 14, 6); R('#1A1420', -6, t - 9, 12, 4);
      for (i = 0; i < 5; i++) R(open && i === 1 + nl ? '#FFB84A' : '#5A4A48', -5 + i * 2 + (i > 2 ? 1 : 0), t - 8, 1, 2);
      R(OUT, 14, -17, 5, 7); R(m[3], 15, -16, 3, 5); R(open ? '#FFB84A' : '#FF5A5A', 16, -15, 1, 1); R(m[1], 16, -13, 1, 1);
      if (open && P.lamps) P.lamps.push(0, t - 7);
      if (!open) shutF(C.z, 28);
    }, motes: 1 });

  /* ── out of doors: gaps, mouths, ridges ─────────────────────────── */
  function trunk(x, y0, y1, w, lean) {
    for (var y = y0; y < y1; y++) {
      var u = (y - y0) / (y1 - y0), cx = x + Math.round(lean * (1 - u) * (1 - u)), ww = w + (u > 0.85 ? 2 : u < 0.2 ? -1 : 0);
      R('#160F14', cx - 1, y, ww + 2, 1); R(OAK[1], cx, y, ww, 1); R(OAK[3], cx, y, 1, 1); R(OAK[2], cx + 1, y, Math.max(1, ww >> 1), 1);
      if (hashf(y >> 1, x + 40) < 0.4) R(OAK[0], cx + 1 + (hashf(y >> 1, 7) * (ww - 2) | 0), y, 1, 1);
    }
  }
  /* a rock: an off-centre peak and two shoulders, a lit face and a dark one that meet in a broken ridge, each split into facets */
  function boulder(x, y, w, h, m) {
    var s = x * 5 + y * 3, H = function (i) { return hashf(i, s); }, r, t, l, e, c, f;
    var top = Math.min(h, Math.round(w * 1.1)), pk = w * (0.32 + 0.3 * H(1)), a = Math.round(top * (0.3 + 0.25 * H(2))), b = Math.round(top * (0.35 + 0.3 * H(3)));
    var la = pk * (0.25 + 0.2 * H(4)), rb = pk + (w - pk) * (0.6 + 0.2 * H(5));
    function at(r, x0, y1, x1, y2, x2) { return r < y1 ? x0 + (x1 - x0) * r / y1 : r < y2 ? x1 + (x2 - x1) * (r - y1) / (y2 - y1) : x2; }
    for (r = 0; r < h; r++) {
      l = Math.round(at(r, pk - 1, a, la, top, 0)); e = Math.round(at(r, pk + 2, b, rb, top, w));
      if (r > top) { l += H(Math.floor(r / 5)) < 0.4 ? 1 : 0; e -= H(Math.floor(r / 6) + 20) < 0.4 ? 1 : 0; }
      t = r / h; c = Math.round(at(r, pk + 1, h * 0.3, pk + w * 0.18, h * 0.62, pk - w * 0.04) + (t > 0.62 ? (t - 0.62) * w * 0.5 : 0)); c = Math.max(l + 1, Math.min(e - 1, c));
      f = Math.round(l + (c - l) * Math.min(1, Math.max(0, 1.5 - t * 2.1)));                  /* the lit face: a bright plane narrowing downward */
      R(m[0], x + l - 1, y + r, e - l + 2, 1); R(m[2], x + l, y + r, c - l, 1); R(m[3], x + l, y + r, f - l, 1); R(m[1], x + c, y + r, e - c, 1);
      D(m[4], x + l, y + r); if (r < a) D(m[4], x + l + 1, y + r);
      if (t > 0.5) R(m[2], x + c, y + r, Math.round((e - c) * Math.min(0.6, (t - 0.5) * 1.6)), 1);     /* light thrown back up from the ground */
    }
    r = Math.round(h * 0.55); c = Math.round(w * 0.3); R(m[0], x + c, y + r, 1, 3); D(m[0], x + c + 1, y + r + 3); D(m[0], x + c + 1, y + r + 4); D(m[0], x + c - 1, y + r - 1);
    R(m[0], x - 1, y + h, w + 2, 1);
  }
  style('tunnel', 'two old trunks leaning together over the path, a lantern in their crown (or, as `cave`, a mouth in the rock); brambles across it when shut', {
    draw: function (o, open, nl, C, v) {
      var rock = v === 'rock' || C.z !== 'woods' && C.z !== 'home', m = KIT[C.z === 'woods' ? 'storm' : C.z].m, i, pr = PROF.round;
      if (o === 'F') {
        if (open) far(C.to, -9, -30, 18, 30, PROF.wide.concat([10, 10])); else { R('#0A1216', -9, -29, 18, 29); }
        if (rock) { boulder(-13, -45, 17, 17, m); boulder(-1, -42, 15, 14, m); boulder(-20, -33, 12, 33, m); boulder(8, -30, 12, 30, m); boulder(-23, -10, 9, 10, m); boulder(15, -8, 8, 8, m); if (open) lantern(-12, -27, true); }
        else { trunk(-14, -32, 0, 6, 5); trunk(9, -33, 0, 6, -4); foliage([[-15, -31, 7], [15, -32, 7], [-8, -37, 8], [7, -38, 8], [0, -34, 6], [-17, -2, 4], [17, -2, 4]]); lantern(1, -28, open); D('#E08AA8', -15, -4); D('#F6C8D8', 16, -5); D('#E08AA8', 18, -2); }
      } else if (o === 'E') {
        R(open ? FAR[C.to].fl[0] : '#0E1A1C', -10, -15, 19, 14);
        if (open) { R(FAR[C.to].path[0], -10, -12, 19, 8); R(FAR[C.to].path[1], -10, -12, 19, 1); R(mix(FAR[C.to].path[1], FAR[C.to].lamp, 0.45), -10, -11, 4, 6); }
        if (rock) { boulder(-12, -39, 14, 25, m); boulder(0, -35, 12, 22, m); } else { R('#0E1C1E', -10, -34, 15, 20); if (open) { R(FAR[C.to].sky[1], -10, -26, 5, 12); R(FAR[C.to].sky[2], -10, -20, 5, 6); R(FAR[C.to].lamp, -8, -20, 2, 3); } trunk(4, -38, -12, 6, -3); foliage([[-8, -34, 7], [1, -38, 8], [9, -34, 6]]); }
        lantern(13, -29, open); if (!rock) foliage([[-7, 0, 4], [1, 1, 4], [8, 0, 3]]); else boulder(5, -7, 8, 7, m);
      } else {
        R(open ? FAR[C.to].fl[0] : '#0E1A1C', -9, -19, 18, 19);
        if (open) { R(FAR[C.to].path[0], -6, -19, 12, 19); R(FAR[C.to].path[1], -6, -19, 1, 19); for (i = -15; i < 0; i += 6) R(FAR[C.to].fl[1], -5, i, 6, 1); R(mix(FAR[C.to].path[1], FAR[C.to].lamp, 0.45), -5, -4, 10, 4); }
        if (rock) { boulder(-19, -22, 11, 22, m); boulder(8, -21, 11, 21, m); } else foliage([[-13, -16, 6], [-14, -7, 6], [13, -17, 6], [14, -7, 6], [-11, -1, 4], [12, -1, 4]]);
        lantern(-12, -30, open); R(OAK[1], -12, -23, 1, 5);
      }
      if (!open) for (i = 0; i < 2; i++) for (var k = -9; k < 9; k++) { var y = Math.round((o === 'F' ? -14 : -10) + (i ? k : -k) * 0.7 + Math.sin(k) * 1.2); R('#1A1018', k, y - 1, 1, 4); R(i ? '#5E3E52' : '#86627A', k, y, 1, 2); if (k % 4 === 0) D('#B890A8', k, y - 2); }
    }, fireflies: 1 });
  style('path', 'the path itself, running on through a gap: a lantern post and undergrowth either side; a fallen log when shut', {
    draw: function (o, open, nl, C) {
      var F = FAR[C.to], i, w;
      if (o === 'E') {
        R(F.fl[0], -10, -17, 19, 17); R(F.fl[1], -10, -16, 19, 1); R(F.path[0], -10, -13, 20, 10); R(F.path[1], -10, -13, 20, 1); for (i = -7; i < 8; i += 6) { R(F.path[1], i, -9, 2, 1); R(F.fl[1], i + 3, -6, 2, 1); }
        if (open) R(mix(F.path[1], F.lamp, 0.4), -10, -12, 4, 8);
        foliage([[-8, -19, 5], [1, -20, 4], [8, -18, 4], [-7, 0, 4], [2, 1, 3]]);
        R(OUT, 11, -31, 4, 32); R(OAK[2], 12, -31, 2, 31); R(OAK[3], 12, -31, 1, 31); R(OAK[2], 8, -31, 6, 2); R(OAK[3], 8, -31, 6, 1); lantern(8, -27, open);
      } else {
        w = o === 'F' ? 27 : 19;
        if (o === 'F' && open) far(C.to, -10, -w, 20, w); else { R(F.fl[0], -10, -w, 20, w); R(F.path[0], -6, -w, 12, w); R(F.path[1], -6, -w, 1, w); if (open) R(mix(F.path[1], F.lamp, 0.4), -5, o === 'F' ? -w : -4, 10, 4); }
        foliage([[-13, -w + 4, 7], [13, -w + 3, 7], [-14, -8, 6], [14, -9, 6], [-12, -1, 4], [13, -1, 4]]);
        R(OUT, -10, -w - 8, 4, w + 9); R(OAK[2], -9, -w - 8, 2, w + 8); R(OAK[3], -9, -w - 8, 1, w + 8); R(OAK[2], -9, -w - 8, 7, 2); R(OAK[3], -9, -w - 8, 7, 1); lantern(-3, -w - 4, open);
      }
      if (!open) { i = o === 'E' ? -12 : -9; if (o === 'E') { R('#160F14', -3, -18, 8, 19); R(OAK[1], -2, -17, 6, 17); R(OAK[3], -2, -17, 2, 17); R('#B08C64', -2, -2, 6, 3); } else { R('#160F14', -12, i - 1, 24, 9); R(OAK[1], -11, i, 22, 7); R(OAK[3], -11, i, 22, 2); R('#B08C64', 9, i, 3, 7); R(OAK[2], 10, i + 2, 1, 3); } }
    }, fireflies: 1 });
  style('ridge', 'a way between two shoulders of sun-warm rock, a cairn and a rag of cloth on a stick beside it; thornbush across it when shut', {
    draw: function (o, open, nl, C) {
      var m = KIT[C.z].m, F = FAR[C.to], i;
      if (o === 'F') { if (open) far(C.to, -8, -28, 16, 28); else R(m[0], -8, -28, 16, 28); boulder(-20, -34, 13, 34, m); boulder(7, -30, 13, 30, m); boulder(-23, -13, 10, 13, m); }
      else if (o === 'E') { R(F.fl[0], -10, -15, 19, 14); R(F.path[0], -10, -12, 19, 8); R(F.path[1], -10, -12, 19, 1); if (open) { R(F.sky[1], -10, -30, 6, 10); R(F.sky[2], -10, -22, 6, 8); R(F.lamp, -8, -20, 2, 3); R(mix(F.path[1], F.lamp, 0.4), -10, -11, 4, 6); } boulder(-5, -37, 15, 23, m); boulder(-10, -2, 9, 5, m); boulder(1, -3, 9, 6, m); }
      else { R(F.fl[0], -8, -20, 16, 20); R(F.path[0], -6, -20, 12, 20); R(F.path[1], -6, -20, 1, 20); if (open) R(mix(F.path[1], F.lamp, 0.4), -6, -4, 12, 4); boulder(-19, -24, 12, 24, m); boulder(7, -22, 12, 22, m); }
      i = o === 'E' ? 11 : 15;                                          /* the cairn, and the rag that says somebody goes this way */
      R(m[0], i - 4, -4, 9, 5); R(m[3], i - 3, -3, 7, 3); R(m[4], i - 3, -3, 7, 1); R(m[0], i - 3, -8, 6, 5); R(m[2], i - 2, -7, 4, 3); R(m[4], i - 2, -7, 4, 1); R(OUT, i, -22, 2, 15); R(OAK[3], i, -22, 1, 15);
      R(OUT, i + 1, -23, 8, 6); R(open ? '#D84A48' : '#6A4A56', i + 1, -22, 7, 4); R(open ? '#F0806A' : '#8A6A76', i + 1, -22, 7, 1); D(OUT, i + 7, -19);
      if (!open) for (var k = -9; k < 9; k++) { R('#4A2A22', k, -12 + Math.round(Math.sin(k * 1.7) * 4), 2, 5); D('#C89A68', k, -13 + Math.round(Math.sin(k * 1.7) * 4)); }
    }, motes: 1 });
  style('alley', 'a slot between two brick houses: pipes, a lamp on a wire, a neon arrow; a rolled-down shutter when shut', {
    draw: function (o, open, nl, C) {
      var m = KIT.city.m, i, k = open ? '#FF5FAE' : '#5A3A50', c = open ? '#50E8FF' : '#2A4A58';
      if (o === 'E') { sideCut('city', C.to, open, nl, null, 40); R(OUT, 5, -33, 4, 11); R(k, 6, -32, 2, 6); D(k, 5, -27); D(k, 8, -27); return; }
      if (o === 'B') { backCut('city', C.to, open, nl, null); return; }
      if (open) far(C.to, -7, -36, 14, 36); else { for (i = -36; i < 0; i += 3) { R('#6A7488', -7, i, 14, 1); R('#465064', -7, i + 1, 14, 1); R('#2C3448', -7, i + 2, 14, 1); } }
      R(m[0], -19, -41, 12, 41); courses(m, -18, -40, 11, 40, 4); R(m[4], -18, -41, 11, 1); R(m[1], -9, -40, 2, 40);
      R(m[0], 7, -38, 12, 38); courses(m, 7, -37, 11, 37, 4); R(m[4], 7, -38, 11, 1); R(m[4], 7, -37, 1, 37);
      R(OUT, 14, -37, 4, 37); R('#5E8A86', 15, -37, 2, 37); R('#8ABAB0', 15, -37, 1, 37); R('#3A5A5C', 14, -20, 4, 2);     /* a drainpipe */
      R(OUT, -17, -31, 8, 9); R(c, -16, -30, 6, 1); R(k, -15, -27, 3, 2); R(k, -13, -28, 1, 4); D(k, -12, -27); D(k, -12, -26); R(c, -16, -23, 6, 1);
      for (i = -7; i < 7; i++) D(OUT, i, -37 + Math.round((1 - i * i / 49) * 3)); lantern(0, -33, open); sill(['#1C2234', '', '#6A7284', '', '#98A2B4'], 9);
      if (!open) { chain(-7, -20, 6, -10); padlock(-2, -18); }
    }, motes: 1 });

  /* ── stairs, trapdoors, gates ───────────────────────────────────── */
  style('stairs', 'a flight of steps cut in the zone\'s own stone: up into the wall, down into the floor or away to the side; a rope across them when shut', {
    draw: function (o, open, nl, C, v) {
      var K = KIT[C.z], m = K.m, F = FAR[C.to], pr = PROF.wide, i, w;
      if (o === 'F') {
        for (i = 0; i < pr.length; i++) R(open ? (i < 6 ? F.sky[1] : F.sky[2]) : VOID, -pr[i], i - pr.length, pr[i] * 2, 1);
        if (open) { R(F.sil, -10, -25, 4, 10); R(F.sil, 6, -25, 4, 10); R(F.lamp, -1, -24, 2, 3); D('#FFF4D0', -1, -24); }
        for (i = 0; i < 5; i++) { w = 7 + Math.round(i * 0.8); R(m[i > 2 ? 2 : 1], -w, -18 + i * 4 - (i > 3 ? 1 : 0), w * 2, 4); R(open ? mix(m[4], F.lamp, 0.5 - i * 0.1) : m[3], -w, -18 + i * 4 - (i > 3 ? 1 : 0), w * 2, 1); R(m[0], -w, -15 + i * 4 - (i > 3 ? 1 : 0), w * 2, 1); }
        frame(pr, 4, m, K.course); dress(C.z === 'woods' ? 'storm' : C.z, pr, open, false); sill(m, 14); lantern(-16, -26, open); lantern(16, -26, open);
      } else if (o === 'E') {
        sideCut(C.z, C.to, open, nl, null, 36);
        if (open) { var dim = function (c) { return mix(c, '#08080B', 0.55); }; R(dim(F.sky[1]), -9, -31, 15, 12); R(dim(F.sky[2]), -9, -19, 15, 8); R(dim(F.fl[0]), -9, -11, 15, 10); R(dim(F.sil), -1, -23, 4, 18); R(dim(F.sil), 3, -28, 3, 23); R('#B892FF', -6, -24, 2, 3); D('#E8DCC8', -6, -23); } else R(m[0], -9, -31, 15, 30);
        for (i = 0; i < 5; i++) { R(m[2], -9 + (v === 'up' ? 0 : 0), -28 + i * 5, 3 + i * 3, 5); R(open ? mix(m[4], F.lamp, 0.4 - i * 0.08) : m[3], -9, -28 + i * 5, 3 + i * 3, 1); R(m[1], -7 + i * 3, -27 + i * 5, 1, 4); }
      } else if (o === 'B') {
        backCut(C.z, C.to, open, nl, null, 8);
        for (i = 0; i < 5; i++) { R(open ? mix(m[2], F.path[0], i * 0.2) : m[1], -8 + (i >> 1), -17 + i * 4 - (i > 3 ? 1 : 0), 16 - (i >> 1) * 2, 4); R(open ? mix(m[4], F.lamp, i * 0.14) : m[2], -8 + (i >> 1), -17 + i * 4 - (i > 3 ? 1 : 0), 16 - (i >> 1) * 2, 1); }
      } else {                                                          /* H: a stairwell in the floor */
        R(m[0], -11, -17, 22, 20); R(m[3], -10, -16, 20, 18); R(m[4], -10, -16, 20, 1); R(m[1], -10, 1, 20, 1); R(OUT, -8, -14, 16, 14);
        for (i = 0; i < 4; i++) { w = v === 'up' ? i : 3 - i; R(open ? mix(m[2], F.path[1], (3 - w) * 0.12) : m[1], -8, -14 + i * 3 + (i > 2 ? 1 : 0), 16, 3); R(open ? mix(m[4], F.lamp, v === 'up' ? 0.1 : i * 0.18) : m[2], -8, -14 + i * 3, 16, 1); }
        if (open) { R(F.lamp, -2, v === 'up' ? -14 : -2, 4, 1); }
      }
      if (!open) { for (i = -9; i < 10; i++) R(VELV[3], i, (o === 'F' ? -13 : -12) + Math.round(3 - i * i / 27), 1, 2); if (o === 'F' || o === 'E' || o === 'B' || o === 'H') { R(GOLD[2], -10, o === 'F' ? -16 : -15, 2, o === 'F' ? 16 : 12); R(GOLD[2], 9, o === 'F' ? -16 : -15, 2, o === 'F' ? 16 : 12); } padlock(-2, -11); }
    }, motes: 1 });
  style('gate', 'a portcullis in the arch: down, chained and padlocked until you earn it, then it lifts as you walk up', {
    draw: function (o, open, nl, C) {
      var K = KIT[C.z], pr = PROF[K.prof], up = open ? [12, 19, 23][nl] : 0, h = pr.length, x, y;
      if (o === 'E') { sideCut(C.z, C.to, open, nl, null); if (nl < 2) for (y = -30; y < -3 - up; y++) { R(OUT, -1, y, 4, 1); R(y % 5 ? IRON[2] : IRON[3], 0, y, 2, 1); } if (!open) padlock(-1, -18); return; }
      if (o === 'B') { backCut(C.z, C.to, open, nl, null); if (nl < 2) for (x = -7; x < 7; x += 3) { R(OUT, x, -14, 2, open ? 3 : 6); R(IRON[3], x, -14, 1, open ? 2 : 5); } if (!open) padlock(-2, -13); return; }
      if (open) far(C.to, -8, -h, 16, h, pr); else for (y = -h; y < 0; y++) R(y < -8 ? VOID : COLD[0], -pr[y + h], y, pr[y + h] * 2, 1);
      for (y = -h; y < -1 - up; y++) for (x = -7; x < 7; x++) {
        if (!inside(pr, x, y)) continue; var bar = (x + 8) % 4 < 2, rail = (y + up + 60) % 7 < 2;
        if (y > -4 - up && !((x + 8) % 4 === 0)) continue;
        if (bar || rail) D(rail ? (y + up + 60) % 7 === 0 ? IRON[3] : IRON[1] : (x + 8) % 4 === 0 ? IRON[3] : IRON[1], x, y);
      }
      frame(pr, K.j, K.m, K.course); sill(K.m, K.j + 7); dress(C.z, pr, open, true); if (!open) shutF('castle', h);
    }, motes: 1 });
  style('hatch', 'a trapdoor in the floor: shut, chained and padlocked; open, its lid lies back and a ladder stands out of the light below', {
    draw: function (o, open, nl, C) {
      var steel = C.z === 'exo', m = KIT[C.z].m, F = FAR[C.to], i, r, h = [3, 5, 6][nl], rail = '#8A8098';
      R(m[0], -11, -17, 22, 20); R(m[2], -10, -16, 20, 18); R(m[4], -10, -16, 20, 1); R(m[3], -10, -15, 1, 16); R(m[1], -10, 1, 20, 1); R(OUT, -8, -14, 16, 14);
      if (!open) { for (i = 0; i < 14; i++) for (r = 0; r < 12; r++) D(leafPx(steel ? 'slide' : 'oak', i, r + 3, 18), -7 + i, -13 + r); chain(-8, -12, 7, -3); padlock(-2, -12); return; }
      R('#17131F', -7, -9, 14, 3); R('#2A2438', -7, -6, 14, 3); R(mix('#2A2438', '#B892FF', 0.4), -6, -3, 12, 2);     /* light from below */
      R(OUT, -9, -18 - h, 18, h + 2); R('#2A2438', -8, -17 - h, 16, h); R(steel ? '#6E7488' : '#5E5468', -8, -17 - h, 16, 1); R(IRON[2], -8, -17 - h + (h >> 1), 16, 1);   /* the lid, laid back */
      for (i = -5; i < 4; i += 8) { R(OUT, i - 1, -22, 4, 21); R(rail, i, -21, 2, 19); D('#E8DCC8', i, -21); }                                 /* the ladder stands proud of the hole */
      for (i = -18; i < -2; i += 4) { R(rail, -3, i, 6, 1); R(OUT, -3, i + 1, 6, 1); }
    }, floorOnly: 1, motes: 1 });

  /* ── the grand ones ─────────────────────────────────────────────── */
  style('curtain', 'a little proscenium: gilt frame, bulbs, velvet that parts as you come up; roped off when shut', {
    draw: function (o, open, nl, C) {
      var pr = PROF.wide, m = KIT.prize.m, i, x, y, cw = open ? [7, 4, 2][nl] : 10, V = ['#380A24', '#6A1638', '#9C2850', '#CC4870'];
      if (o === 'E') { sideCut('prize', C.to, open, nl, null); for (i = 0; i < (open ? [4, 2, 1][nl] : 5); i++) R(V[[3, 2, 1, 2, 0][i]], 2 - i, -30, 1, 28); if (!open) padlock(-1, -18); return; }
      if (o === 'B') { backCut('prize', C.to, open, nl, null, 9); for (x = 0; x < cw - 1; x++) { R(V[[3, 2, 1, 0][x % 4]], -9 + x, -15, 1, 7); R(V[[0, 1, 2, 3][x % 4]], 8 - x, -15, 1, 7); } if (!open) { chain(-8, -12, 7, -8); padlock(-2, -13); } return; }
      if (open) far(C.to, -10, -28, 20, 28, pr); else R(VOID, -10, -28, 20, 28);
      for (x = 0; x < cw; x++) for (y = -28; y < 0; y++) { var t = [2, 3, 1, 0][(x + (y > -10 && x > cw - 4 ? 1 : 0)) % 4]; if (y > -3 && x % 4 === 3) continue; D(V[t], -10 + x, y); D(V[t], 9 - x, y); }
      for (x = -10; x < 10; x++) { y = 5 + [0, 1, 2, 2, 1][(x + 10) % 5]; R(V[(x + 10) % 5 === 1 ? 3 : 2], x, -28, 1, y); D(GOLD[(x & 1) + 1], x, -28 + y); }
      R(GOLD[2], -10, -12, Math.min(cw, 5), 1); R(GOLD[2], 10 - Math.min(cw, 5), -12, Math.min(cw, 5), 1);
      frame(pr, 4, m, 40);
      for (i = -24; i < -2; i += 5) for (x = -1; x <= 1; x += 2) { R(open ? '#FFD24A' : '#5A4A5E', x < 0 ? -13 : 11, i, 2, 2); D('#FFF6D0', x < 0 ? -13 : 11, i); }
      for (i = -9; i < 9; i += 5) { R(open ? '#FFD24A' : '#5A4A5E', i, -32, 2, 2); }
      sill(m, 14); if (open && P.lamps) P.lamps.push(0, -31);
      if (!open) { for (i = -10; i < 10; i++) R(GOLD[1], i, -14 + Math.round(4 - i * i / 25), 1, 2); padlock(-2, -13); }
    }, motes: 1 });
  function oval(cx, cy, rx, ry, fn) {
    for (var y = -ry; y <= ry; y++) for (var x = -rx; x < rx; x++) { var d = Math.sqrt((x + 0.5) * (x + 0.5) / (rx * rx) + y * y / (ry * ry)); if (d <= 1) { var c = fn(x, y, d); if (c) D(c, cx + x, cy + y); } }
  }
  function swirl(M, open) {
    return function (x, y, d) {
      if (d > 0.82) return x + y < 0 ? (open ? GOLD[3] : DULL[3]) : x + y < 8 ? (open ? GOLD[2] : DULL[2]) : (open ? GOLD[1] : DULL[1]);
      if (d > 0.72) return OUT;
      if (!open) return (x * 3 + y * 5 + 90) % 17 === 0 || (x - y + 60) % 13 === 0 ? '#4A5068' : '#262A3A';
      var a = Math.floor((Math.atan2(y, x * 1.6) / 6.283 * 3 + d * 2.6 + 9) * 3) % 3;
      return d < 0.16 ? '#FFFFFF' : d < 0.28 ? M[4] : [M[1], M[2], M[3]][a];
    };
  }
  style('portal', 'a tall gilded oval full of slow colour, on a stepped plinth, for dreams and tears in the world; a dead grey film when shut', {
    draw: function (o, open, nl, C) {
      var m = KIT[C.z].m, M = C.M;
      if (o === 'P') { oval(0, -7, 14, 9, function () { return OUT; }); oval(0, -7, 13, 8, swirl(M, open)); if (!open) { chain(-8, -11, 7, -4); padlock(-2, -12); } return; }
      R(m[0], -13, -4, 26, 5); R(m[3], -12, -4, 24, 1); R(m[2], -12, -3, 24, 3); R(m[0], -9, -7, 18, 3); R(m[4], -8, -7, 16, 1); R(m[2], -8, -6, 16, 2);
      var e = o === 'E', rx = e ? 6 : 12; oval(0, -24, rx + 1, 19, function () { return OUT; }); oval(0, -24, rx, 18, swirl(M, open));
      R(OUT, -3, -45, 6, 6); R(open ? M[3] : DULL[1], -2, -44, 4, 4); R(open ? '#FFFFFF' : DULL[3], -2, -44, 2, 1);
      if (!e) for (var k = -1; k <= 1; k += 2) { R(OUT, k * 12 - 2, -26, 4, 5); R(open ? M[3] : DULL[1], k * 12 - 1, -25, 2, 3); }
      if (!open) { chain(-9, -32, 8, -14); padlock(-2, -27); }
    }, sparkle: 1 });
  style('frame', 'a big gilt picture frame, and the place it leads to painted in it; a dust sheet hides it when it will not take you', {
    draw: function (o, open, nl, C) {
      var i, G2 = KIT.prize.m;
      if (o === 'E') { R(OUT, -3, -36, 8, 36); R(G2[2], -2, -35, 6, 34); R(G2[4], -2, -35, 1, 34); R(G2[4], -2, -35, 6, 1); R(open ? FAR[C.to].sky[2] : '#7A7486', 1, -31, 2, 26); R(open ? FAR[C.to].lamp : '#9A94A4', 1, -20, 2, 4); if (!open) padlock(-1, -20); return; }
      if (o === 'P') { R(OUT, -13, -17, 26, 19); R(G2[2], -12, -16, 24, 17); R(G2[4], -12, -16, 24, 1); R(G2[1], -9, -13, 18, 11); if (open) far(C.to, -8, -12, 16, 9); else { R('#8A8496', -9, -14, 18, 13); for (i = -8; i < 9; i += 4) R('#5E586E', i, -14, 1, 13); padlock(-2, -12); } return; }
      R(OUT, -15, -39, 30, 37); R(G2[2], -14, -38, 28, 35); R(G2[4], -14, -38, 28, 1); R(G2[4], -14, -38, 1, 35); R(G2[1], 13, -37, 1, 34); R(G2[1], -14, -4, 28, 1); R(G2[3], -12, -36, 24, 31); R(G2[0], -11, -35, 22, 29);
      for (i = -12; i < 12; i += 4) { D(G2[4], i, -37); D(G2[0], i + 1, -37); D(G2[4], i, -5); } for (i = -34; i < -6; i += 4) { D(G2[4], -13, i); D(G2[0], 12, i); }
      for (i = 0; i < 4; i++) { var cx = i & 1 ? 10 : -15, cy = i & 2 ? -9 : -39; R(G2[0], cx, cy, 5, 6); R(G2[3], cx + 1, cy + 1, 3, 4); D(G2[4], cx + 1, cy + 1); }
      if (open) far(C.to, -10, -34, 20, 27);
      else { for (i = -12; i < 12; i++) { var L2 = 31 + [0, 1, 2, 1][(i + 12) % 4]; R(['#A8A2B2', '#8C8698', '#6E687C', '#8C8698'][(i + 12 >> 1) % 4], i, -38, 1, L2); } R('#C4BECC', -12, -38, 24, 2); padlock(-2, -26); }
      R(OUT, -8, -3, 16, 4); R(GOLD[2], -7, -2, 14, 2); R(GOLD[3], -7, -2, 14, 1); R(GOLD[0], -4, -1, 8, 1);
    }, sparkle: 1 });
  /* the tear: rows of [y, x, width] */
  var TEAR = (function () { var a = []; for (var y = -40; y < -1; y++) { var u = 1 - Math.abs(y + 19) / 21, w = Math.max(1, Math.round(u * 11 + (hashf(y >> 1, 21) - 0.5) * 5 * u)); a.push([y, Math.round(-w / 2 + Math.sin(y * 0.55) * 2.2 + (hashf(y >> 2, 22) - 0.5) * 3), w]); } return a; })();
  style('rift', 'a jagged tear of storm-light standing in the air, the far place showing through it; stitched shut when it will not have you', {
    draw: function (o, open, nl, C) {
      var M = C.M, i, r, F = FAR[C.to], n = TEAR.length;
      for (i = 0; i < n; i++) {
        r = TEAR[i]; var y = r[0], x = r[1], w = open ? r[2] : 1, k;
        if (o === 'E') { x = Math.round(x * 0.4); w = Math.max(1, w * 0.4 | 0); }
        if (o === 'P') { x = i - (n >> 1); y = -8 + Math.round(r[1] * 0.5); w = Math.max(1, r[2] * 0.7 | 0); R(OUT, x, y - 2, 1, w + 4); R(open ? M[4] : COLD[1], x, y - 1, 1, w + 2); if (open) R(i % 5 ? F.sky[1] : F.sky[2], x, y, 1, w); continue; }
        R(OUT, x - 2, y, w + 4, 1); R(open ? M[3] : COLD[1], x - 1, y, w + 2, 1); D(open ? '#FFFFFF' : COLD[2], x - 1, y);
        if (!open) continue;
        k = i / n; R(k < 0.35 ? F.sky[0] : k < 0.5 ? F.sky[1] : k < 0.6 ? F.sky[2] : F.fl[i >> 1 & 1], x, y, w, 1); if (k >= 0.6 && w > 5) R(F.path[1], -1, y, 3, 1);
      }
      if (open && o !== 'P') { R(F.lamp, -1, -21, 2, 3); D('#FFFFFF', -1, -20); for (i = 0; i < 6; i++) { r = TEAR[4 + i * 6]; k = i & 1 ? -1 : 1; x = k > 0 ? r[1] + r[2] + 2 : r[1] - 4; if (o === 'E') x = k * 5; R(M[3], x, r[0], 3, 1); D(M[4], x + (k > 0 ? 3 : -1), r[0] - 1); } }
      if (!open) { for (i = -34; i < -6; i += 6) { if (o === 'P') { R('#C8C0D8', i + 20, -12, 1, 7); continue; } R(OUT, -5, i - 1, 10, 3); R('#C8C0D8', -4, i, 8, 1); } }
    }, crackle: 1 });
  style('double', 'GIANT twin bronze slabs, three tiles wide, in a studded stone frame on a stepped sill: they slide apart from the seam as you near', {
    draw: function (o, open, nl, C) {
      var m = KIT[C.z].m, B = ['#2C1A1A', '#5A3A26', '#8A6034', '#B88A48', '#E4BE74'], i, x, y, k, gap = open ? [4, 12, 20][nl] : 0, H = 38;
      function slab(x0, dir, w, y0, h) {                               /* w px of a 20 px slab still showing, counted from its outer edge */
        for (x = 0; x < w; x++) for (y = 0; y < h; y++) {
          var u = 19 - x, c = 2, py = y % 18, bx = x > 3 && x < 17 && py > 2 && py < 16;
          if (y === 0 || x === 0) c = 3; if (u === 0 || y === h - 1) c = 1;
          if (bx) { c = x === 4 || py === 3 ? 0 : x === 16 || py === 15 ? 4 : 1; var dx = x - 10, dy = py - 9, d = dx * dx + dy * dy; if (y < 18 ? d < 21 && (dx + 2) * (dx + 2) + (dy + 1) * (dy + 1) > 13 : Math.abs(dx) + Math.abs(dy) < 5) c = dx + dy < 0 ? 4 : 3; }
          else if (y % 18 === 1 && x % 4 === 2) c = 4;
          D(B[c], x0 + dir * x, y0 + y);
        }
      }
      if (o === 'E') { sideCut(C.z, C.to, open, nl, null, 44); i = open ? [22, 10, 4][nl] : 34; for (y = 0; y < i; y++) { R(B[y % 9 === 0 ? 4 : 2], 0, -38 + y, 3, 1); D(B[4], 0, -38 + y); D(OUT, -1, -38 + y); } if (!open) padlock(-1, -24); return; }
      if (o === 'F') {
        R(m[0], -30, -46, 60, 50); courses(m, -29, -45, 58, 7, 7); courses(m, -29, -38, 9, 40, 8); courses(m, 20, -38, 9, 40, 8); R(m[4], -29, -45, 58, 1); R(m[4], -29, -38, 1, 40); R(m[1], 28, -38, 1, 40);
        if (open) far(C.to, -20, -H, 40, H + 2); else R(VOID, -20, -H, 40, H + 2);
        slab(-20, 1, 20 - gap / 2, -H, H + 2); slab(19, -1, 20 - gap / 2, -H, H + 2);
        R(OUT, -20, -H, 40, 1);
        for (i = -26; i < 28; i += 8) { R(OUT, i, -42, 3, 3); R(B[4], i, -42, 2, 2); } R(OUT, -5, -46, 10, 8); R(B[2], -4, -45, 8, 6); R(B[4], -4, -45, 8, 1); R(open ? '#FFB84A' : COLD[1], -2, -43, 4, 3); if (open) { D('#FFF4D0', -1, -42); if (P.lamps) P.lamps.push(0, -42); }
        lantern(-25, -26, open); lantern(24, -26, open); R(m[0], -30, 2, 60, 4); R(m[4], -29, 2, 58, 1); R(m[2], -29, 3, 58, 2);
        if (!open) { chain(-16, -26, 15, -12); padlock(-2, -24); }
      } else {
        R(m[0], -30, -24, 60, 27); if (open) { R(FAR[C.to].fl[0], -20, -20, 40, 22); R(FAR[C.to].path[0], -12, -20, 24, 22); R(FAR[C.to].path[1], -12, -20, 1, 22); R(mix(FAR[C.to].path[1], FAR[C.to].lamp, 0.4), -12, -3, 24, 5); }
        for (k = -1; k <= 1; k += 2) { i = k < 0 ? -29 : 20; R(m[2], i, -23, 9, 25); R(m[4], i, -23, 9, 1); R(m[3], i, -22, 1, 24); R(m[1], i + 8, -22, 1, 24); R(m[0], i, -12, 9, 1); lantern(i + 4, -32, open); }
        i = 20 - gap / 2; R(OUT, -20, -17, i, 9); R(OUT, 20 - i, -17, i, 9); R(B[3], -20, -16, i, 3); R(B[1], -20, -13, i, 4); R(B[3], 20 - i, -16, i, 3); R(B[1], 20 - i, -13, i, 4); for (x = 2; x < i; x += 4) { D(B[4], -20 + x, -12); D(B[4], 19 - x, -12); }
        R(m[0], -20, -24, 40, 4); R(m[4], -20, -23, 40, 1); R(m[3], -20, -22, 40, 1);
        if (!open) { chain(-14, -15, 13, -8); padlock(-2, -16); }
      }
    }, motes: 1 });
  var ALIAS = { trapdoor: 'hatch', cave: 'tunnel', hedge: 'tunnel', doorway: 'arch', portcullis: 'gate', stage: 'curtain',
                painting: 'frame', tear: 'rift', ladder: 'hatch', steps: 'stairs', stair: 'stairs' };
  var VARIANT = { cave: 'rock' };

  /* ── which style, when the room did not say ─────────────────────────
     By the passage it leads to first (some exits are a story beat), then
     by zone and wall. Keyed `room>to`. */
  var BY_EXIT = {
    'b7_altar>b8_hall': { style: 'double' },
    'b_world>b8_hall': { style: 'double' },            /* the bronze doors out of the ash court */
    'b8_hall>b8_arena': { style: 'double' },
    'b8_arena>b8_hall': { style: 'double' },
    'd_city>b_world': { style: 'portal', tint: '#FF8A3A' },   /* the fire door, from the other side */
    'd_city>h3_trip': { style: 'portal', tint: '#FF6BD6' },    /* "a door painted on the street" */
    'h3_trip>d1_street': { style: 'portal', tint: '#FF6BD6' },
    'g_hall>h1_storm': { style: 'stairs' },              /* "a staircase down" from the one backstage */
    'h1_storm>g_hall': { style: 'stairs', dir: 'up' },
    'h2_machine>h1_storm': { style: 'rift' },
    'e_home>a1_clearing': { style: 'door', fp: true },   /* first person: your door, out into the woods (before the house opens; after, alt keeps the walk seamless) */
    'e_home>d3_square': { style: 'door', fp: true }   /* first person: the front door, out into the square */
  };
  function byZone(ts, side, open, labelled, onFloor) {
    if (onFloor) return ts === 'woods' ? 'path' : ts === 'prize' || ts === 'storm' ? 'stairs' : 'hatch';
    switch (ts) {
      case 'woods': return side === 'e' || side === 'w' ? 'path' : 'tunnel';
      case 'castle': return !open ? 'gate' : (side === 'e' || side === 'w') ? 'arch' : 'door';
      case 'city': return side === 's' ? 'door' : 'alley';
      case 'home': return side === 'e' ? 'arch' : 'door';
      case 'prize': return labelled ? 'door' : 'curtain';
      case 'storm': return 'rift';
    }
    return 'arch';
  }

  /* ── where the piece stands ─────────────────────────────────────────
     An exit on a FLOOR cell (the prize hall's doors stand on the floor
     under their frames) is drawn in the wall it backs onto, so the art
     sits in the wall and the cell you walk onto is its lit threshold. */
  var DIRV = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  function flagOpen(e) {
    if (!e.locked && !(e.lockedAny && e.lockedAny.length)) return true;
    if (e.locked && NEU.save && NEU.save.flagged(e.locked)) return true;
    if (e.lockedAny) for (var i = 0; i < e.lockedAny.length; i++)
      if (NEU.save && NEU.save.flagged(e.lockedAny[i])) return true;
    return false;
  }
  function roomInfo() {
    var api = NEU.engine && NEU.engine.api, rm = api && api.room;
    if (!rm || !rm.grid) return null;
    var ts = NEU.engine.tilesets ? NEU.engine.tilesets()[rm.tileset] : null;
    return { rm: rm, solid: (ts && ts.solid) || '#' };
  }
  function cellAt(info, x, y) {
    if (y < 0 || y >= info.rm.grid.length || x < 0) return '#';
    var r = info.rm.grid[y];
    return x >= r.length ? '#' : r.charAt(x);
  }

  function resolve(e, d) {
    var side = d.side || (NEU.engine && NEU.engine.exitSide ? NEU.engine.exitSide(e) : 's');
    var rid = typeof d.room === 'string' ? d.room : (d.room && d.room.id) || '';
    var ts = d.tileset || (d.room && d.room.tileset) || 'castle';
    var info = roomInfo(), onFloor = false, lift = 0, shift = 0;
    var open = d.open !== undefined ? !!d.open : flagOpen(e);
    if (info && info.rm.id === rid) {
      var ch = cellAt(info, e.x, e.y);
      onFloor = info.solid.indexOf(ch) < 0;
      if (onFloor) {
        var dv = DIRV[side], bx = e.x - dv[0], by = e.y - dv[1];
        if (info.solid.indexOf(cellAt(info, bx, by)) >= 0) {
          lift = 1; onFloor = false;
          /* a frame two cells wide: centre on the pair */
          if ((side === 's' || side === 'n') && cellAt(info, bx + 1, by) === '+' && cellAt(info, bx - 1, by) !== '+') shift = 8;
        }
      }
    }
    var pick = BY_EXIT[rid + '>' + e.to] || null;
    var name = e.style || (pick && pick.style) || byZone(ts, side, open, !!e.label, onFloor);
    var variant = VARIANT[name] || e.variant || null;
    name = ALIAS[name] || name;
    if (!STYLES[name]) name = 'arch';
    var dir = e.dir || (pick && pick.dir) || null;
    var st = STYLES[name];
    var o = st.floorOnly ? 'H' : side === 's' ? 'F' : side === 'n' ? 'B' : 'E';
    if (name === 'stairs' && onFloor) { o = 'H'; variant = dir === 'up' ? 'up' : null; }
    else if (name === 'stairs' && dir === 'up' && o === 'B') o = 'B';
    /* a magic piece in a SOUTH wall would stand over you as you walk up
       to it (it sorts in front of you): it lies on the floor instead */
    if ((name === 'portal' || name === 'rift' || name === 'frame') && o === 'B') o = 'P';
    var DVs = DIRV[side], E = NEU.engine;
    return {
      z: kitOf(ts), to: kitOf((E && E.zoneOf && E.zoneOf(e.to, e.spawn)) || ts),
      room: rid, name: name, st: st, o: o, fl: side === 'w', side: side, variant: variant,
      ts: ts, tint: e.tint || (pick && pick.tint) || null,
      /* world offset of the piece from the exit's own anchor */
      dx: lift ? -DVs[0] * T + shift : shift, dy: lift ? -DVs[1] * T : 0,
      lx: onFloor || lift ? 0 : DVs[0] * 13, ly: onFloor || lift ? 0 : DVs[1] * 13,
      S: 0, slots: null, light: [null, null, null, null, null, null], label: e.label || null
    };
  }

  /* ── baking ──────────────────────────────────────────────────────── */
  function mkCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }
  var bakeCache = {};
  var bakes = 0;
  function bake(r, open, nl, S, nolock) {
    var key = r.name + '|' + r.o + '|' + (r.fl ? 1 : 0) + '|' + (open ? 1 : 0) + '|' + (nolock ? 1 : 0) + '|' + nl + '|' + S + '|' + r.ts + '|' + (r.tint || '') + '|' + (r.variant || '') + '|' + (r.label || '') + '|' + r.to;
    if (bakeCache[key]) return bakeCache[key];
    var C = colours(r.ts, r.name === 'portal' || r.name === 'rift' || r.name === 'frame' ? null : r.tint,
                    r.name === 'portal' || r.name === 'rift' || r.name === 'frame' ? r.tint : null);
    C.z = r.z; C.to = r.to;
    var base = mkCanvas(BW * S, BH * S);
    var g = base.getContext && base.getContext('2d');
    var out: any = { base: base, lamps: [], C: C };
    if (!g) { bakeCache[key] = out; return out; }
    P.g = g; P.S = S; P.fl = r.fl;
    P.nolock = !!nolock; P.lamps = out.lamps;
    r.st.draw(r.o, open, nl, C, r.variant);
    P.nolock = false; P.lamps = null;
    if (r.label) labelPlate(r.label, r.o, open);
    P.g = null;
    bakeCache[key] = out;
    bakes++;
    return out;
  }

  /* A door's name plate (the prize corridor's ranks): a 3x5 font, gold
     once its lock is satisfied, grey while it is shut. */
  var GLYPH = {
    T: ['111', '010', '010', '010', '010'], S: ['111', '100', '111', '001', '111'],
    A: ['010', '101', '111', '101', '101'], B: ['110', '101', '110', '101', '110'],
    C: ['011', '100', '100', '100', '011'], Z: ['111', '001', '010', '100', '111'],
    D: ['110', '101', '101', '101', '110'], E: ['111', '100', '110', '100', '111'],
    G: ['011', '100', '101', '101', '011'], R: ['110', '101', '110', '101', '101'],
    L: ['100', '100', '100', '100', '111'], O: ['010', '101', '101', '101', '010'],
    '–': ['000', '000', '111', '000', '000'], '-': ['000', '000', '111', '000', '000']
  };
  function labelPlate(text, o, open) {
    text = String(text).toUpperCase();
    var n = text.length, w = n * 4 + 3, h = 9, top = o === 'F' ? -44 : o === 'E' ? -48 : -34, left = -((w + 1) >> 1);
    var fl = P.fl; P.fl = false;
    R(OUT, left - 1, top - 1, w + 2, h + 2);
    R(open ? '#3A2A10' : '#14121C', left, top, w, h);
    R(open ? GOLD[1] : '#2A2836', left, top, w, 1);
    var c = open ? '#FFD34E' : '#6E6880';
    for (var k = 0; k < n; k++) {
      var gl = GLYPH[text.charAt(k)];
      if (!gl) continue;
      for (var r = 0; r < 5; r++) for (var q = 0; q < 3; q++)
        if (gl[r].charAt(q) === '1') R(c, left + 2 + k * 4 + q, top + 2 + r, 1, 1);
    }
    P.fl = fl;
  }

  /* ── per frame ───────────────────────────────────────────────────── */
  var Q = { g: null, S: 1, x: 0, y: 0, fl: false };
  function q(c, x, y, w, h) {
    if (Q.fl) x = -x - w;
    Q.g.fillStyle = c;
    Q.g.fillRect(Q.x + x * Q.S, Q.y + y * Q.S, w * Q.S, h * Q.S);
  }
  /* gold chevrons on the floor, pointing through the passage. They
     march toward it (still, under reduced motion). */
  var CHEV_UP = [2, 0, 1, 1, 3, 1, 0, 2, 4, 2];       /* x,y pairs: '^' */
  function chevrons(side, near, t, col, still) {
    var g = Q.g, ph = still ? 0 : (t * 0.9) % 1, i, j, x, y;
    for (i = 0; i < 2; i++) {
      var dist = 5 + i * 5 + (1 - ph) * 5;            /* how far from the passage, in px */
      var a = near * (i ? ph : 1) * 0.6;
      if (a <= 0.02) continue;
      g.globalAlpha = a;
      for (j = 0; j < CHEV_UP.length; j += 2) {
        var cx = CHEV_UP[j] - 2, cy = CHEV_UP[j + 1];
        if (side === 's') { x = cx; y = Math.round(dist) + cy; }                      /* below, pointing up */
        else if (side === 'n') { x = cx; y = -16 - Math.round(dist) - cy; }           /* above, pointing down */
        else { x = 8 + Math.round(dist) + cy; y = -8 + cx; }                          /* right, pointing left */
        q(col, x, y, 1, 1);
      }
    }
    g.globalAlpha = 1;
  }

  function hashf(i, s) { var h = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return h - Math.floor(h); }

  function anim(r, open, near, t, b, still) {
    var g = Q.g, st = r.st, o = r.o, C = b.C, i;
    if (!open || still) return;
    for (i = 0; i < b.lamps.length; i += 2) {
      /* the flame in each lantern leans and dips, in held steps */
      var fl = Math.floor(t * 5 + i * 1.7) % 4;
      q('#FFF4D0', b.lamps[i] + (fl === 1 ? 1 : fl === 3 ? -1 : 0), b.lamps[i + 1] - (fl === 2 ? 1 : 0), 1, 1);
    }
    if (st.motes) {
      /* dust in the light, rising slowly */
      g.globalAlpha = 0.55 + 0.3 * near;
      for (i = 0; i < 4; i++) {
        var u = (t * (0.12 + hashf(i, 1) * 0.1) + hashf(i, 2)) % 1;
        var mx, my;
        if (o === 'F') { mx = r.name === 'double' ? -16 + hashf(i, 3) * 32 : -4 + hashf(i, 3) * 8; my = r.name === 'double' ? 0 - u * 30 : 6 - u * 22; }
        else if (o === 'B') { mx = r.name === 'double' ? -16 + hashf(i, 3) * 32 : -4 + hashf(i, 3) * 8; my = r.name === 'double' ? -2 - u * 26 : -4 - u * 20; }
        else if (o === 'H') { mx = -4 + hashf(i, 3) * 8; my = -4 - u * 14; }
        else { mx = -6 + u * 18; my = -10 + hashf(i, 3) * 8 - u * 3; }
        q(C.L[4], Math.round(mx), Math.round(my), 1, 1);
      }
      g.globalAlpha = 1;
    }
    if (st.fireflies) {
      for (i = 0; i < 3; i++) {
        var ph = t * (0.4 + hashf(i, 5) * 0.3) + i * 2.1;
        var fx = Math.round(Math.sin(ph) * 7 + (o === 'E' ? 4 : 0)), fy = Math.round(-12 + Math.cos(ph * 1.3) * 6 + i * 2);
        var on = Math.sin(ph * 2.2) > -0.2;
        if (!on) continue;
        g.globalAlpha = 0.5 + 0.4 * near;
        q('#E8FF9A', fx, fy, 1, 1);
      }
      g.globalAlpha = 1;
    }
    if (st.sparkle) {
      /* points of light running round the ring, the core breathing */
      var edge = o === 'E', n = 5;
      for (i = 0; i < n; i++) {
        var an = t * 1.1 + i * 6.283 / n;
        var pic = r.name === 'frame', sx = Math.round(Math.cos(an) * (edge ? 5 : pic ? 13 : 11)), sy = Math.round((pic ? -20 : -24) + Math.sin(an) * 17);
        if (o === 'P') { sx = Math.round(Math.cos(an) * 12); sy = Math.round(-7 + Math.sin(an) * 7); }
        g.globalAlpha = 0.5 + 0.5 * near;
        q(i & 1 ? C.M[4] : '#FFFFFF', sx, sy, 1, 1);
      }
      g.globalAlpha = 1;
    }
    if (st.crackle) {
      /* a slow walk of bright pixels down the edges of the tear (< 3 Hz) */
      var step = Math.floor(t * 2.5);
      for (i = 0; i < 3; i++) {
        var row = TEAR[(step * 7 + i * 5) % TEAR.length];
        g.globalAlpha = 0.6 + 0.4 * near;
        if (o === 'P') { q(i & 1 ? '#FFFFFF' : C.M[4], row[0] + 20, -9 + Math.round(row[1] * 0.5) - (i & 1), 1, 1); continue; }
        var k = o === 'E' ? 0.4 : 1;
        q(i & 1 ? '#FFFFFF' : C.M[4], Math.round(row[1] * k) - 2 - (i & 1), row[0], 1, 1);
        q(C.M[4], Math.round((row[1] + row[2]) * k) + 1 + (i & 1), row[0], 1, 1);
      }
      g.globalAlpha = 1;
    }
  }
  function nearStep(n) { return n >= 0.85 ? 2 : n >= 0.4 ? 1 : 0; }

  function state(e, d) {
    var r = e.__door;
    var rid = typeof d.room === 'string' ? d.room : (d.room && d.room.id) || '';
    if (!r || r.room !== rid || (e.style && r.req !== e.style) || (d.side && r.side !== d.side)) {
      r = e.__door = resolve(e, d);
      r.req = e.style || null;
    }
    return r;
  }

  function draw(g, e, d) {
    if (!e || e.sheet || !g || !g.drawImage) return false;
    var r = state(e, d), S = d.S | 0 || 1;
    var open = d.open !== undefined ? !!d.open : flagOpen(e);
    var near = d.near || 0, nl = open ? (d.step !== undefined ? d.step : nearStep(near)) : 0;
    if (r.S !== S) { r.S = S; r.slots = [null, null, null, null, null, null, null]; }
    var si = open ? 3 + nl : d.padlockOff ? 6 : 0, b = r.slots[si];
    if (!b) b = r.slots[si] = bake(r, open, nl, S, !!d.padlockOff);
    var x0 = d.sx + r.dx * S + (d.jx || 0) * S, y0 = d.sy + r.dy * S;
    var still = reduced(), t = (d.now || 0) / 1000;
    g.drawImage(b.base, x0 - AX * S, y0 - AY * S);
    Q.g = g; Q.S = S; Q.x = x0; Q.y = y0; Q.fl = r.fl;
    anim(r, open, near, t, b, still);
    if (open && near > 0.05) {
      /* from the piece's own anchor: when it is drawn in the wall behind
         a floor exit, that puts them on the cell you walk onto */
      chevrons(r.side, near, t, '#F4EAD8', still);
    }
    Q.g = null;
    return true;
  }

  /* ── light ─────────────────────────────────────────────────────────
     Records are made once per exit and state, then handed back. */
  var LIGHT = {
    door:    { r: 30, glow: 0.22 }, arch:  { r: 32, glow: 0.2 },  tunnel: { r: 18, glow: 0.12 },
    stairs:  { r: 28, glow: 0.2 },  gate:  { r: 26, glow: 0.18 }, portal: { r: 36, glow: 0.3, flicker: true },
    frame:   { r: 28, glow: 0.24 }, curtain: { r: 30, glow: 0.24 }, hatch: { r: 22, glow: 0.2 },
    double:  { r: 58, glow: 0.3 }, lift: { r: 30, glow: 0.22 }, ridge: { r: 24, glow: 0.14 },
    path:    { r: 34, glow: 0.2, flicker: true }, alley: { r: 30, glow: 0.2 }, rift: { r: 34, glow: 0.3, flicker: true }
  };
  function light(e, d) {
    if (!e || e.sheet) return undefined;
    d = d || {};
    var r = state(e, d);
    var open = d.open !== undefined ? !!d.open : flagOpen(e);
    var nl = open ? (d.step !== undefined ? d.step : nearStep(d.near || 0)) : 0, si = (open ? 3 : 0) + nl;
    if (r.light[si]) return r.light[si];
    var C = colours(r.ts, r.name === 'portal' || r.name === 'rift' || r.name === 'frame' ? null : r.tint,
                    r.name === 'portal' || r.name === 'rift' || r.name === 'frame' ? r.tint : null);
    var base = LIGHT[r.name] || LIGHT.arch, rec;
    if (!open) rec = { r: 14, col: '#6E8CFF', glow: 0.08, a: 0.6 };
    else {
      var magic = r.name === 'portal' || r.name === 'rift' || r.name === 'frame';
      rec = { r: base.r + 5 * nl, col: magic ? C.M[3] : r.tint || FAR[r.to].lamp, glow: base.glow + 0.06 * nl, flicker: !!base.flicker };
    }
    rec.dx = r.lx; rec.dy = r.ly;                                      /* out of the solid cell, or its own wall shadows it */
    r.light[si] = rec;
    return rec;
  }

  function drawPixi(container, e, d) {
    if (!container || !NEU.gfx || !NEU.engineLook || !NEU.engineLook.pixiContext) return false;
    return draw(NEU.engineLook.pixiContext(container, { prefix: 'engine/door/' }), e, d);
  }

  /* ── first person ───────────────────────────────────────────────────
     A door the story cares about (BY_EXIT `fp: true`, or `fp` on the
     exit) is not walked through top-down: engine.ts hands the crossing
     to a FIRST-PERSON close-up on its own overlay canvas (#doorFP, a
     160-line pixel buffer scaled up). One painter, a pure function of
     progress t in 0..1, so a still frame is reproducible:

       0.00 .10  step up to the door, it fades in from the room
       0.10 .24  anticipation: the leaf creaks twice and falls back, the lever
                   dips, light leaks under and round the free edge growing
       0.24 .50  the leaf swings away with weight, overshoots and settles;
                   light spills, leaves blow through
       0.46 .74  you walk through: dolly-in, depth layers slide past
       0.52 .76  white (dark when flashes are off) hides the cut
       0.76 .90  turned round: the door swings shut behind you, a slam,
                   a small rebound and the latch ticking home
       0.93      engine.land(): the real room is under the overlay
       0.93 1.0  the overlay fades out onto the new room

     The beyond is chosen by the DESTINATION tileset, never by room id.
     Everything static is baked once per (from, to, width). The first
     crossing plays FULL seconds, later ones FAST. Reduced motion never
     gets here: engine.beginPhysical hard-cuts first.                    */
  var FPD = { LH: 160, DW: 76, DH: 128, FULL: 3.4, FAST: 1.7, TURN: 0.76, SLAM: 0.9, LAND: 0.93 };
  /* daylight greens and bark for the woods beyond a door: the zone's own palette is a night forest */
  var FPF = ['#10281A', '#1E4A26', '#3C7A34', '#7CB44A', '#B8E070'], FPB = ['#2A1C14', '#4A3322', '#6E4E32', '#94704A'];
  var fpCache = {}, fpSeen = {}, fpCv = null, fpG = null;
  function fpCl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function fpSeg(t, a, b) { return fpCl((t - a) / (b - a)); }
  function fpIn(x) { return x * x * x; }
  function fpOut(x) { return 1 - Math.pow(1 - x, 3); }
  function fpIO(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function fpR(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function fpMk(w, h) { var c = mkCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingEnabled = false; return { c: c, g: g }; }
  function fpRgba(col, a) { var v = hx(col); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + a + ')'; }
  /* a rounded clump: rows from half-widths of an ellipse */
  function fpBlob(g, c, x, y, w, h) {
    for (var i = 0; i < h; i++) {
      var k = (i + 0.5) / h * 2 - 1, half = Math.round(w / 2 * Math.sqrt(Math.max(0, 1 - k * k)));
      if (half > 0) fpR(g, c, x - half, y + i, half * 2, 1);
    }
  }
  function fpFrameArt(g, W, ox, oy) {
    var DW = FPD.DW, DH = FPD.DH;
    fpR(g, W[2], ox - 7, oy - 7, DW + 14, DH + 7);
    fpR(g, W[3], ox - 7, oy - 7, DW + 14, 1); fpR(g, W[3], ox - 7, oy - 7, 1, DH + 7);
    fpR(g, W[0], ox + DW + 6, oy - 7, 1, DH + 7); fpR(g, W[1], ox - 7, oy - 4, DW + 14, 1);
    fpR(g, W[3], ox - 10, oy - 11, DW + 20, 3); fpR(g, W[1], ox - 10, oy - 8, DW + 20, 2); fpR(g, W[0], ox - 10, oy - 6, DW + 20, 1);
    g.clearRect(ox, oy, DW, DH);
    fpR(g, W[0], ox, oy, DW, 3); fpR(g, W[1], ox, oy + 3, 2, DH - 3); fpR(g, W[1], ox - 2, oy + DH, DW + 4, 3);
  }
  function fpBake(from, to, LW) {
    var key = from + '|' + to + '|' + LW;
    if (fpCache[key]) return fpCache[key];
    var LH = FPD.LH, DW = FPD.DW, DH = FPD.DH, oy = 16, ox = Math.round((LW - DW) / 2), cx = LW / 2, cy = oy + DH / 2;
    var CF = colours(from), CW = colours('woods'), CT = to === 'woods' ? CW : colours(to), FO = to === 'woods' ? FPF : [mix(CT.warm, '#0A0C18', 0.55), mix(CT.warm, '#0A0C18', 0.25), CT.warm, mix(CT.warm, '#FFFFFF', 0.35), '#FFFFFF'], i, x, s, g, n;
    var B: any = { LW: LW, ox: ox, oy: oy, cx: cx, cy: cy, layers: [], bloom: mix(CT.warm, '#FFFFFF', 0.7), warmF: CT.warm, warmB: CF.warm, fo: FO };
    /* the leaf: planks, six recessed panels, a brass lever, three hinges */
    s = fpMk(DW, DH); g = s.g;
    fpR(g, WOOD[2], 0, 0, DW, DH);
    for (x = 12; x < DW; x += 12) fpR(g, WOOD[1], x, 0, 1, DH);
    fpR(g, WOOD[3], 0, 0, DW, 1); fpR(g, WOOD[0], 0, DH - 2, DW, 2); fpR(g, WOOD[1], 0, 0, 2, DH); fpR(g, WOOD[0], DW - 2, 0, 2, DH);
    var pw = DW / 2 - 11, rows = [[10, 40], [56, 22], [84, 34]];
    for (i = 0; i < 6; i++) {
      var px = i % 2 ? DW / 2 + 3 : 8, py = rows[i >> 1][0], ph = rows[i >> 1][1];
      fpR(g, WOOD[0], px, py, pw, ph); fpR(g, WOOD[1], px + 1, py + 1, pw - 2, ph - 2);
      fpR(g, WOOD[3], px + 1, py + ph - 2, pw - 2, 1); fpR(g, WOOD[3], px + pw - 2, py + 1, 1, ph - 2);
    }
    fpR(g, DULL[1], 8, 58, 7, 12); fpR(g, GOLD[2], 8, 63, 15, 3); fpR(g, GOLD[3], 8, 63, 15, 1); fpR(g, OUT, 10, 72, 2, 3);
    for (i = 0; i < 3; i++) { fpR(g, IRON[1], DW - 4, 14 + i * 46, 4, 10); fpR(g, IRON[3], DW - 4, 14 + i * 46, 1, 10); }
    B.leaf = s.c;
    /* the wall on this side: papered room, or the bark the door stands in */
    function wall(back) {
      var w = fpMk(LW, LH), q = w.g, W = back ? WOOD.map(function (c) { return mix(c, to === 'woods' ? FPF[2] : CT.warm, to === 'woods' ? 0.35 : 0.18); }) : WOOD;
      if (!back) {
        /* look-home paper: the bed's blue in your room, the hall's warm brown at the front door */
        var paper = from === 'home' ? (to === 'woods' ? ['#46547A', '#2E3650'] : ['#96765C', '#8A6A52']) : null;
        fpR(q, paper ? mix(paper[0], '#000000', 0.22) : mix(CF.face, '#000000', 0.5), 0, 0, LW, LH);
        for (x = 0; x < LW; x += 10) fpR(q, paper ? mix(paper[1], '#000000', 0.12) : mix(CF.faceLo, '#000000', 0.45), x, 0, 5, LH);
        fpR(q, WOOD[1], 0, 100, LW, LH - 100); fpR(q, WOOD[2], 0, 100, LW, 2); fpR(q, WOOD[0], 0, 102, LW, 1);
        for (x = 6; x < LW; x += 14) fpR(q, WOOD[0], x, 103, 1, LH);
      } else if (to === 'woods') {
        fpR(q, mix(FPF[0], '#000000', 0.3), 0, 0, LW, LH);
        for (x = 0; x < LW; x += 5) fpR(q, mix(FPF[0], FPF[1], 0.45), x, 0, 1, LH);
        for (n = 0; n < 10; n++) fpBlob(q, mix(FPF[1], '#000000', 0.25), hashf(n, 5) * LW, 95 + hashf(n, 6) * 55, 7 + hashf(n, 7) * 9, 3 + hashf(n, 8) * 3);
      } else {
        /* the far side of a non-woods door is built frontage, not bark: destination zone bricks */
        fpR(q, mix(CT.face, '#000000', 0.4), 0, 0, LW, LH);
        for (x = 0; x < LW; x += 10) fpR(q, mix(CT.faceLo, '#000000', 0.4), x, 0, 5, LH);
        for (var by = 14; by < 100; by += 12) fpR(q, mix(CT.face, '#000000', 0.58), 0, by, LW, 1);
        fpR(q, mix(CT.floor, '#000000', 0.45), 0, 100, LW, LH - 100);
      }
      fpFrameArt(q, W, ox, oy);
      if (back && to === 'woods') for (n = 0; n < 5; n++) {
        var vx = (n % 2 ? ox + DW + 2 + (n >> 1) * 6 : ox - 3 - (n >> 1) * 6), vl = 10 + hashf(n, 9) * 20;
        fpR(q, mix(FPF[2], '#000000', 0.4), vx, oy - 4, 1, vl); fpBlob(q, mix(FPF[2], '#000000', 0.3), vx, oy - 4 + vl, 4, 3);
      }
      return w.c;
    }
    B.wallF = wall(false); B.wallB = wall(true);
    /* beyond, forward: sky and floor of light, then three sheets of trees that
       scale at different rates, so the way in has depth */
    function trunk(q, tx, y0, y1, w, c, hi) { fpR(q, c, tx - w / 2, y0, w, y1 - y0); if (hi) fpR(q, hi, tx - w / 2, y0, Math.max(1, w / 4), y1 - y0); }
    s = fpMk(LW, LH); g = s.g;
    var gr = g.createLinearGradient(0, 0, 0, LH);
    gr.addColorStop(0, FO[1]); gr.addColorStop(0.3, mix(FO[2], CT.warm, 0.5));
    gr.addColorStop(0.5, mix(CT.warm, '#FFFFFF', 0.35)); gr.addColorStop(0.6, mix(FO[2], CT.warm, 0.3)); gr.addColorStop(1, FO[0]);
    g.fillStyle = gr; g.fillRect(0, 0, LW, LH);
    var rg = g.createRadialGradient(cx, cy - 6, 2, cx, cy - 6, LH * 0.62);
    rg.addColorStop(0, fpRgba('#FFFFFF', 0.95)); rg.addColorStop(0.3, fpRgba(CT.warm, 0.6)); rg.addColorStop(1, fpRgba(CT.warm, 0));
    g.fillStyle = rg; g.fillRect(0, 0, LW, LH);
    g.fillStyle = fpRgba(mix(CT.path, '#8A6A42', 0.35), 0.92); g.beginPath(); g.moveTo(cx - 3, cy + 8); g.lineTo(cx + 3, cy + 8); g.lineTo(cx + 70, LH); g.lineTo(cx - 70, LH); g.fill();
    for (n = 0; n < 6; n++) fpBlob(g, mix(CT.path, '#5E4A2E', 0.55), cx + (hashf(n, 3) - 0.5) * 10, cy + 16 + n * 21, 30 - n * 3, 4);
    B.layers.push({ c: s.c, e: 1 });
    var specs = to === 'woods' ? [[16, 2, 3, 10, 0.5, 40, 1.35], [9, 4, 6, 16, 0.2, 80, 1.9], [6, 9, 13, 28, 0, 120, 2.8]] : [];
    specs.forEach(function (sp, li) {
      var q = fpMk(LW, LH), qg = q.g, col = to === 'woods' ? mix(FPB[li === 2 ? 0 : 1], CT.warm, sp[4]) : mix(FO[1], CT.warm, sp[4]), hi = li === 2 && to === 'woods' ? FPB[2] : null;
      for (n = 0; n < sp[0]; n++) {
        var spread = li === 2 ? 34 + hashf(n, 11 + li) * 40 : hashf(n, 11 + li) * 150, sgn = hashf(n, 31 + li) > 0.5 ? 1 : -1;
        var tx = cx + (li === 2 ? sgn * spread : (hashf(n, 11 + li) - 0.5) * 150), w = sp[1] + hashf(n, 21 + li) * (sp[2] - sp[1]);
        trunk(qg, tx, 0, LH, w, col, hi);
        fpBlob(qg, mix(FO[1], CT.warm, sp[4] * 0.4), tx, hashf(n, 51 + li) * 18, w * 4 + 8, 12 + hashf(n, 61) * 12);
        fpBlob(qg, mix(FO[2], CT.warm, sp[4] * 0.5), tx, 14 + hashf(n, 51 + li) * 18, w * 3 + 6, 6 + hashf(n, 61) * 6);
      }
      for (n = 0; n < sp[0] * 2; n++) fpBlob(qg, mix(FO[li === 2 ? 0 : 1], CT.warm, sp[4]), hashf(n, 71 + li) * LW, hashf(n, 81 + li) * (li === 2 ? 26 : 40), 16 + li * 8, 8 + li * 3);
      if (li === 2) for (n = 0; n < 14; n++) { var fx = hashf(n, 91) * LW; fpBlob(qg, FO[2], fx, cy + 34 + hashf(n, 92) * 24, 14, 6); }
      B.layers.push({ c: q.c, e: sp[6] });
    });
    /* beyond, backward: the room you left, dim, one warm lamp */
    s = fpMk(LW, LH); g = s.g;
    fpR(g, mix(CF.faceLo, '#000000', 0.55), 0, 0, LW, LH); fpR(g, mix(CF.floor, '#000000', 0.5), 0, cy + 24, LW, LH);
    rg = g.createRadialGradient(cx - 10, cy + 8, 2, cx - 10, cy + 8, 74);
    rg.addColorStop(0, fpRgba(CF.warm, 0.6)); rg.addColorStop(1, fpRgba(CF.warm, 0));
    g.fillStyle = rg; g.fillRect(0, 0, LW, LH);
    if (to === 'woods') {
      fpR(g, '#3A2A18', cx - 36, cy - 46, 20, 26); fpR(g, '#46609E', cx - 34, cy - 44, 16, 22); fpR(g, '#7E94C4', cx - 31, cy - 38, 10, 3);
      fpR(g, '#0B0910', cx + 4, cy + 16, 38, 10); fpR(g, '#2A2438', cx + 4, cy + 16, 38, 3); fpR(g, '#9A8FB4', cx + 6, cy + 13, 10, 4); fpR(g, '#3E3454', cx + 16, cy + 19, 26, 3); fpR(g, '#0B0910', cx + 4, cy + 22, 3, 10); fpR(g, '#0B0910', cx + 39, cy + 22, 3, 10);
    } else {
      /* the hall you left by the front door: sideboard and coats, not the bedroom */
      fpR(g, '#241A12', cx - 42, cy + 12, 58, 8); fpR(g, '#2A2018', cx - 40, cy + 20, 4, 12); fpR(g, '#2A2018', cx + 10, cy + 20, 4, 12);
      fpR(g, '#1E2838', cx + 26, cy - 40, 14, 32); fpR(g, '#141C28', cx + 44, cy - 34, 10, 26);
    }
    B.back = s.c;
    /* the light that falls out of the opening: a halo, a pool toward you, rays */
    function beam(warm) {
      var b = fpMk(LW, LH), q = b.g, gg = q.createRadialGradient(cx, cy, 14, cx, cy, LH * 0.95);
      gg.addColorStop(0, fpRgba(warm, 0.55)); gg.addColorStop(1, fpRgba(warm, 0));
      q.fillStyle = gg; q.fillRect(0, 0, LW, LH);
      var pg = q.createLinearGradient(0, oy + DH, 0, LH);
      pg.addColorStop(0, fpRgba(warm, 0.5)); pg.addColorStop(1, fpRgba(warm, 0.1));
      q.fillStyle = pg; q.beginPath(); q.moveTo(ox, oy + DH); q.lineTo(ox + DW, oy + DH); q.lineTo(LW + 10, LH); q.lineTo(-10, LH); q.fill();
      for (n = 0; n < 5; n++) {
        var ang = -0.9 + n * 0.45, ex = cx + Math.sin(ang) * LW, ey = cy - Math.cos(ang) * LW * 0.9;
        q.fillStyle = fpRgba(warm, 0.09); q.beginPath(); q.moveTo(cx - 5, cy); q.lineTo(cx + 5, cy); q.lineTo(ex + 22, ey); q.lineTo(ex - 22, ey); q.fill();
      }
      return b.c;
    }
    B.beamF = beam(CT.warm); B.beamB = beam(CF.warm);
    /* near foliage that brushes past the camera on the walk-through */
    s = fpMk(LW, LH); g = s.g;
    for (n = 0; n < 12; n++) fpBlob(g, hashf(n, 102) > 0.5 ? mix(FO[0], '#000000', 0.15) : mix(FO[1], '#000000', 0.3), hashf(n, 101) * LW, hashf(n, 103) * 22 - 4, 16 + hashf(n, 104) * 20, 6 + hashf(n, 105) * 6);
    for (n = 0; n < 6; n++) fpBlob(g, mix(FO[1], '#000000', 0.4), hashf(n, 111) * LW, LH - 10 - hashf(n, 112) * 8, 12 + hashf(n, 113) * 14, 5);
    B.fg = s.c;
    s = fpMk(LW, LH); g = s.g;
    rg = g.createRadialGradient(cx, cy, LH * 0.35, cx, cy, LH * 0.95);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,0.62)');
    g.fillStyle = rg; g.fillRect(0, 0, LW, LH);
    B.vig = s.c;
    return fpCache[key] = B;
  }
  /* the swinging leaf: columns from the hinge, the free edge farther away */
  function fpLeaf(g, B, th, hs, dark) {
    var DW = FPD.DW, DH = FPD.DH, c = Math.cos(th), sn = Math.sin(th), pw = Math.max(1, Math.round(DW * c * (1 - 0.16 * sn)));
    var hxp = hs > 0 ? B.ox + DW : B.ox, i, u, hh;
    g.fillStyle = '#000';
    for (i = 0; i < pw; i++) {
      u = (i + 0.5) / pw; hh = DH * (1 - 0.2 * sn * u);
      var sx = Math.min(DW - 1, Math.floor(u * DW)), dx = hs > 0 ? hxp - 1 - i : hxp + i, y = B.oy + (DH - hh) / 2;
      g.drawImage(B.leaf, hs > 0 ? DW - 1 - sx : sx, 0, 1, DH, dx, y, 1, hh);
      g.globalAlpha = Math.min(0.85, dark + 0.35 * sn * (0.4 + u)); g.fillRect(dx, y, 1, hh); g.globalAlpha = 1;
    }
  }
  /* the lever dips as it is pressed, then glints when the latch lands */
  function fpHandle(g, B, th, hs, press, glint) {
    var DW = FPD.DW, DH = FPD.DH, sn = Math.sin(Math.min(th, 1.5)), pw = Math.max(1, Math.round(DW * Math.cos(th) * (1 - 0.16 * sn)));
    var uf = hs > 0 ? (DW - 15) / DW : 15 / DW, hh = DH * (1 - 0.2 * sn * uf);
    var ctr = hs > 0 ? B.ox + DW - 1 - Math.round(uf * pw) : B.ox + Math.round(uf * pw);
    var w = Math.max(2, Math.round(13 * pw / DW)), dx = ctr - (w >> 1), y = Math.round(B.oy + (DH - hh) / 2 + 63 / DH * hh + press * 2);
    fpR(g, GOLD[2], dx, y, w, 2);
    if (glint > 0) { g.globalAlpha = glint; fpR(g, '#FFF3C8', dx, y - 1, w, 1); g.globalAlpha = 1; }
  }
  function fpSfx(n) { try { if (NEU.sfx && NEU.sfx[n]) NEU.sfx[n](); } catch (err) {} }
  function fpPaint(h, t) {
    var g = fpG, B = h.B, LW = B.LW, LH = FPD.LH, DW = FPD.DW, DH = FPD.DH, back = t >= FPD.TURN, J = NEU.juice, i;
    var calm = !!(J && J.noShake), dark = !!(J && J.noFlash), fi = h.fired;
    if (!fi.click && t >= 0.2) { fi.click = 1; fpSfx('tick'); }
    if (!fi.whoosh && t >= 0.27) { fi.whoosh = 1; fpSfx('whoosh'); }
    if (!fi.slam && t >= FPD.SLAM) { fi.slam = 1; fpSfx('snap'); if (J && J.hit) J.hit('medium'); }
    if (!fi.latch && t >= 0.915) { fi.latch = 1; fpSfx('tick'); }
    /* anticipation: the leaf strains twice and falls back before it gives */
    var creak = Math.sin(fpSeg(t, 0.12, 0.19) * Math.PI) * 0.03 + Math.sin(fpSeg(t, 0.18, 0.24) * Math.PI) * 0.05;
    var th = back ? (1 - fpIn(fpSeg(t, 0.78, 0.9))) * 1.46 + (t > FPD.SLAM ? Math.sin(fpSeg(t, FPD.SLAM, 0.97) * Math.PI) * 0.045 : 0)
      : creak + 0.05 * fpSeg(t, 0.2, 0.23) + fpIO(fpSeg(t, 0.24, 0.48)) * 1.36 + (t > 0.48 && t < 0.68 ? Math.sin(fpSeg(t, 0.48, 0.68) * Math.PI) * 0.09 : 0);
    var walk = fpIn(fpSeg(t, 0.46, 0.74)), z = back ? 1.14 - 0.14 * fpOut(fpSeg(t, 0.76, 0.86)) : (1.16 - 0.16 * fpOut(fpSeg(t, 0, 0.1))) * (1 + 2.9 * walk) * (1 + 0.06 * fpSeg(t, 0.1, 0.24) * (1 - fpSeg(t, 0.24, 0.5)));
    var rattle = !calm && t > 0.1 && t < 0.24 ? (Math.sin(t * 150) > 0 ? 1 : -1) * Math.sin(fpSeg(t, 0.1, 0.24) * Math.PI) : 0;
    var shake = !calm && t >= FPD.SLAM ? Math.sin(t * 260) * 3 * Math.pow(1 - fpSeg(t, FPD.SLAM, 0.99), 2) : 0;
    var jx = rattle * 0.8 + shake, jy = calm ? 0 : Math.sin(fpSeg(t, 0.46, 0.74) * 20) * 1.6 * walk * (1 - walk) * 4 + Math.abs(shake) * 0.4;
    var open = Math.sin(Math.min(th, 1.5)), bl = back ? 1 - fpOut(fpSeg(t, 0.76, 0.86)) : fpIn(fpSeg(t, 0.52, 0.74));
    var press = back ? fpSeg(t, 0.86, 0.9) * (1 - fpSeg(t, 0.9, 0.95)) : fpSeg(t, 0.15, 0.2) * (1 - fpSeg(t, 0.21, 0.26));
    var glint = !back && t > 0.2 && t < 0.3 ? 1 - fpSeg(t, 0.2, 0.3) : (back && t >= FPD.SLAM ? Math.max(0, 1 - fpSeg(t, FPD.SLAM, 0.95) * 1.4) : 0);
    var leakA = back ? (1 - fpSeg(t, 0.78, 0.9)) * 0.55 : Math.max(fpSeg(t, 0.1, 0.24), open * 0.7);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, LW, LH);
    function xf(k) { var s = z * k; g.setTransform(s, 0, 0, s, B.cx - B.cx * s + jx, B.cy - B.cy * s + jy); }
    g.save(); xf(1); g.beginPath(); g.rect(B.ox, B.oy, DW, DH); g.clip();
    if (back) { xf(1); g.drawImage(B.back, 0, 0); }
    else for (i = 0; i < B.layers.length; i++) { xf(Math.pow(z, B.layers[i].e - 1)); g.drawImage(B.layers[i].c, 0, 0); }
    g.restore(); g.save(); xf(1);
    fpLeaf(g, B, th, back ? -1 : 1, back ? 0.35 : 0.08);
    g.drawImage(back ? B.wallB : B.wallF, 0, 0);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, open * 0.95) * (1 - 0.4 * bl) * (1 - 0.35 * walk); g.drawImage(back ? B.beamB : B.beamF, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    fpHandle(g, B, th, back ? -1 : 1, press, glint);
    /* light leaking round the leaf: under it first, then the free edge */
    if (!back && leakA > 0.02) {
      var thC = Math.min(th, 1.5), pwF = Math.max(1, Math.round(DW * Math.cos(thC) * (1 - 0.16 * Math.sin(thC))));
      var lw2 = 1 + Math.round(2 * leakA);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.55 * leakA; fpR(g, B.warmF, B.ox, B.oy + DH, DW, 1 + Math.round(2 * leakA));
      g.globalAlpha = 0.3 * leakA; fpBlob(g, B.warmF, B.cx, B.oy + DH + 2, DW * (0.5 + leakA * 0.5), 4 + leakA * 3);
      g.globalAlpha = 0.75 * leakA; fpR(g, B.warmF, B.ox + DW - pwF - lw2, B.oy + 2, lw2, DH - 4);
      g.globalAlpha = 0.4 * leakA; fpR(g, B.warmF, B.ox, B.oy + 1, DW, 1);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    if (back && leakA > 0.02 && t < FPD.SLAM) {
      var thB = Math.min(th, 1.5), pwB = Math.max(1, Math.round(DW * Math.cos(thB) * (1 - 0.16 * Math.sin(thB))));
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 * leakA;
      fpR(g, B.warmB, B.ox + pwB, B.oy + 2, 1 + Math.round(leakA * 2), DH - 4);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    if (!back && B.fg) { var fga = fpSeg(t, 0.46, 0.58) * (1 - bl); if (fga > 0.02) { g.globalAlpha = fga; xf(Math.pow(z, 2.4)); g.drawImage(B.fg, 0, 0); g.globalAlpha = 1; xf(1); } }
    g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    /* leaves blown through, motes in the light, dust off the slam: screen space, no sprites */
    if (!back && t > 0.28) for (i = 0; i < 26; i++) {
      var p = fpSeg(t, 0.3 + hashf(i, 1) * 0.22, 0.76);
      if (p <= 0 || p >= 1) continue;
      var sc = 1 + p * p * 6, lx = B.cx + (hashf(i, 2) - 0.5) * DW * 0.8 * sc + Math.sin(p * 6 + i) * 4, ly = B.cy + (hashf(i, 3) - 0.35) * DH * 0.7 * sc + p * 14, ls = 2 + p * p * 6;
      fpBlob(g, mix(B.fo[2 + (i % 3)] || FPF[2 + (i % 3)], '#000000', 0.4), lx, ly, ls * 1.3, Math.max(2, ls * 0.6));
    }
    if (!back && t > 0.26) { g.globalAlpha = Math.min(1, open + 0.2); for (i = 0; i < 22; i++) {
      var m = fpSeg(t, 0.26, 0.76), mx = B.cx + (hashf(i, 12) - 0.5) * DW * 0.8 * (0.4 + m), my = B.cy + (hashf(i, 13) - 0.5) * DH * 0.7 * (0.4 + m);
      if (Math.sin(t * 40 + i * 5) > -0.2) fpR(g, '#FFF6D8', mx, my, 1, 1);
    } g.globalAlpha = 1; }
    if (back && t >= FPD.SLAM) for (i = 0; i < 10; i++) {
      var d2 = fpSeg(t, FPD.SLAM, 1), dx2 = B.ox + hashf(i, 31) * DW, dy2 = B.oy - 2 + d2 * d2 * 26;
      g.globalAlpha = (1 - d2) * 0.9; fpR(g, '#C8B898', dx2, dy2, 2, 1); g.globalAlpha = 1;
    }
    if (back && t >= FPD.SLAM) for (i = 0; i < 14; i++) {
      var d = fpSeg(t, FPD.SLAM, 1), dxp = B.cx + (hashf(i, 21) - 0.5) * 70 * (0.3 + d), dyp = B.oy + DH + 4 - hashf(i, 22) * 10 * d + d * d * 8;
      g.globalAlpha = 1 - d; fpR(g, '#B8A890', dxp, dyp, 2, 1); g.globalAlpha = 1;
    }
    g.drawImage(B.vig, 0, 0);
    if (bl > 0.001) { g.globalAlpha = dark ? bl : bl; fpR(g, dark ? '#06080A' : B.bloom, 0, 0, LW, LH); g.globalAlpha = 1; }
    fpCv.style.opacity = String(Math.min(fpSeg(t, 0, 0.07), 1 - fpSeg(t, FPD.LAND, 1)).toFixed(2));
  }
  /* engine.beginPhysical asks; null means the usual top-down door */
  function fpWants(e, from, to) {
    var pick = BY_EXIT[from + '>' + to], v = e && e.fp != null ? e.fp : pick && pick.fp;
    return v ? from + '>' + to : null;
  }
  function fpBegin(key, from, to) {
    if (typeof document === 'undefined') return null;
    if (!fpCv) {
      fpCv = document.createElement('canvas'); fpCv.id = 'doorFP'; fpCv.setAttribute('aria-hidden', 'true');
      document.body.appendChild(fpCv); fpG = fpCv.getContext('2d');
    }
    if (!fpG) return null;
    var LW = Math.max(120, Math.min(480, Math.round(FPD.LH * (window.innerWidth || 1280) / Math.max(1, window.innerHeight || 720))));
    fpCv.width = LW; fpCv.height = FPD.LH; fpG.imageSmoothingEnabled = false;
    fpCv.style.display = 'block'; fpCv.style.opacity = '0';
    var h: any = { B: fpBake(from, to, LW), fired: {}, land: FPD.LAND, dur: fpSeen[key] ? FPD.FAST : FPD.FULL };
    fpSeen[key] = 1;
    h.frame = function (t) { fpPaint(h, t); };
    return h;
  }
  function fpEnd() { if (fpCv) fpCv.style.display = 'none'; }

  NEU.engineDoors = {
    draw: draw, drawPixi: drawPixi, light: light, styles: DESC,
    fp: { wants: fpWants, begin: fpBegin, end: fpEnd, DUR: FPD },
    /* for tests and the gallery */
    resolve: resolve, aliases: ALIAS, byExit: BY_EXIT, byZone: byZone,
    get bakes() { return bakes; },
    clear: function () { bakeCache = {}; palCache = {}; bakes = 0; }
  };
})();
