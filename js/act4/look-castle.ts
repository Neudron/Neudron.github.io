/* look-castle.js — what the castle (b1 … b7, the long hall) looks like.
   ───────────────────────────────────────────────────────────────────
   Built on the kit in look-woods.js (NEU.roomArt). Everything here is
   unlit material: js/render/light.ts lights it. b8_arena is summon.js's.

     castlefloor  one per room at (0,0): floors, walls, wall furniture,
                  painted ONCE from the grid into a 1x canvas and blitted.
                  ANIM adds the few live rects (hearth, ring, drips).
     castleprop   standing set dressing sorted by foot Y, baked once per
                  variant, flames drawn live. `glow` is a light only.
     castlefx     one per room on its bottom row: dust, snow, embers.

   Skins for the logic-bearing entities: throne2, scorch, plaque,
   lectern, altar, banner, bookshelf, statue.

   Tile chars the castle adds (rooms-a.js tileset 'castle'):
     D  dais (walkable)        d  the dais's front step (walkable)
     L  the ember trench (solid, b3) */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds, A = NEU.roomArt;
  if (!KK || !A) return;

  var T = 16, FACE = 32;   /* px of wall above the floor line: 27 of masonry and the coping that catches the light */
  var hash = A.hash, blit = A.blit, W = A.W, still = A.still, roomOf = A.roomOf;
  /* both pens of a sprite count from its foot, so ink() lands under the thing */
  function sprite(key, w, h, ax, ay, fn) {
    return A.sprite(key, w, h, ax, ay, function (R, g) {
      g.translate(ax, ay);
      fn(function (x, y, ww, hh, c) { g.fillStyle = c; g.fillRect(x, y, ww, hh); }, g);
    });
  }
  function Lk() { return NEU.engineLook; }
  function litOn() { var l = Lk(); return !!(l && l.litOn && l.litOn()); }
  function flagged(k) { return !!(NEU.save && NEU.save.flagged(k)); }
  if (Lk() && Lk().LIT && Lk().LIT.castle) Object.assign(Lk().LIT.castle, {
    amb: [0.27, 0.23, 0.42], cap: 1.1, key: [0.09, 0.09, 0.18], dir: [-0.5, -0.86], wallH: FACE, relief: 1.05, expo: 2.1,
    gainL: 1.25, reach: 2.3, shade: [0.06, 0.02, 0.11], shadeA: 0.5, fog: [0.42, 0.34, 0.56], fogA: 0.06, contrast: 0.34, sat: 1.1
  });

  /* ── ramps: 0 darkest … 6 lightest ───────────────────────────────── */
  var STONE = ['#17131F', '#2A2538', '#3E3850', '#565069', '#706880', '#938AA0', '#B9B0BC'];
  var COLD = ['#121A2A', '#202C44', '#33425E', '#4B5C7A', '#677A98', '#8C9FB8', '#B8C8D8'];
  var SOOT = ['#1A1216', '#30232A', '#48363A', '#64504E', '#826A60', '#A48A74', '#C8AE90'];
  var CRYPT = ['#0F1118', '#1B1F2A', '#2B313C', '#3D4550', '#535D66', '#717C82', '#949E9E'];
  var ASH = ['#171216', '#2A2228', '#40363C', '#5A4C50', '#766466', '#96827E', '#B8A69C'];
  var GRAVE = ['#0D0A13', '#191421', '#282031', '#3A3045', '#50445C', '#71637C', '#9D90A2'];   /* the long hall and the summoning hall: stone nobody has lit in years */
  var HUSK = ['#120E16', '#241E29', '#3A323E', '#544A55', '#746873', '#9A8E94'];
  var OAK = ['#1A0F10', '#2F1C1A', '#482C24', '#64402E', '#84583C', '#A67A54', '#C8A078'];
  var EBON = ['#140D18', '#261A2A', '#3C2A3C', '#573F4E', '#765862', '#9C7A7A', '#C4A49A'];   /* the bookcases: darker and cooler than the boards they stand on */
  var IRON = ['#0F0D16', '#1E1B2A', '#322F42', '#4C4A5E', '#6E6E84', '#9A9CAC', '#C8CCD6'];
  var GOLD = ['#26160F', '#472C17', '#6C4820', '#926829', '#B0873C', '#BCA06C', '#DCCCA8'];
  var WINE = ['#1E0A1A', '#380F28', '#561834', '#742642', '#944058', '#B4687A', '#D09AA2'];
  var PLUM = ['#190F22', '#2C1A3A', '#432A56', '#5E3E74', '#7E5A94', '#A080B2', '#C4AACC'];
  var WAX = ['#6E5648', '#9C8068', '#CDB694', '#EADBBE', '#F6EEDC'];
  var ICE = ['#22405E', '#365E80', '#5482A2', '#7AA6BE', '#A6CAD6', '#DCEEF0'];
  var SNOW = ['#5A6890', '#7686AE', '#93A4C6', '#B0C0D8', '#D2DEEA'];
  var BOOKS = [['#5E2E34', '#8A4A48'], ['#2E4264', '#4C6A90'], ['#54502E', '#7E7848'], ['#442E58', '#6C4C84'], ['#6C4A30', '#9A7048'], ['#2E5048', '#4C7A6A'], ['#827054', '#B0A07C'], ['#38344C', '#5C5874']];
  function ink(g, x, y, w, h, c, a) { g.globalAlpha = a; g.fillStyle = c; g.fillRect(x, y, w, h); g.globalAlpha = 1; }

  /* ── drawing helpers ─────────────────────────────────────────────── */
  /* smooth value noise, one lattice point every `n` px */
  function vn(x, y, n, s) {
    var i = Math.floor(x / n), j = Math.floor(y / n), f = x / n - i, k = y / n - j;
    f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k);
    return (hash(i, j, s) * (1 - f) + hash(i + 1, j, s) * f) * (1 - k) + (hash(i, j + 1, s) * (1 - f) + hash(i + 1, j + 1, s) * f) * k;
  }
  /* fn(x, y) -> colour or null for every px of a box, merged into runs */
  function field(R, x0, y0, w, h, fn) {
    for (var y = y0; y < y0 + h; y++) {
      var run = x0, col = fn(x0, y);
      for (var x = x0 + 1; x <= x0 + w; x++) {
        var c = x < x0 + w ? fn(x, y) : undefined;
        if (c === col) continue;
        if (col) R(run, y, x - run, 1, col);
        run = x; col = c;
      }
    }
  }
  /* a turned solid: [rows, half width, tone shift] from the top, light from the left */
  function turned(R, cx, y, prof, p) {
    for (var i = 0; i < prof.length; i++) {
      var n = prof[i][0], hw = prof[i][1], t = prof[i][2] || 0, w = hw * 2;
      for (var r = 0; r < n; r++, y++) {
        var up = r === 0 && n > 1 ? 1 : r === n - 1 && n > 2 ? -1 : 0, C = function (k) { return p[Math.max(0, Math.min(6, k + t + up))]; };
        R(cx - hw, y, w, 1, C(2));
        R(cx - hw, y, Math.max(1, Math.round(w * 0.62)), 1, C(3));
        if (w > 3) R(cx - hw + Math.max(1, Math.round(w * 0.14)), y, Math.max(1, Math.round(w * 0.26)), 1, C(4));
        if (w > 5) R(cx + hw - Math.max(1, Math.round(w * 0.14)), y, Math.max(1, Math.round(w * 0.14)), 1, C(1));
      }
    }
  }
  /* rows are the left half; the right half is mirrored in the darker palette */
  function halves(R, rows, pal, palR, cx, y) {
    for (var r = 0; r < rows.length; r++) for (var c = 0, n = rows[r].length; c < n; c++) {
      var ch = rows[r].charAt(c);
      if (ch === '.') continue;
      R(cx - n + c, y + r, 1, 1, pal[ch]); R(cx + n - 1 - c, y + r, 1, 1, palR[ch]);
    }
  }
  function contact(g, x, y, w) { ink(g, x, y - 1, w, 3, '#0A0612', 0.42); ink(g, x + 2, y + 2, w - 4, 1, '#0A0612', 0.25); }

  /* ── floors ──────────────────────────────────────────────────────── */
  function flagStyle(p, tones, path, dirt) { return { mort: p[1], lo: p[2], hi: p[4], tones: tones, path: path, pathHi: p[5], pathLo: p[3], dirt: dirt }; }
  var FLOOR: any = {
    court: flagStyle(STONE, ['#4B4560', '#524C66', '#58526C', '#4E4964'], ['#746C84', '#7C748A', '#6C657C'], ['#3F3A52', '#443E57']),
    gallery: flagStyle(COLD, ['#45506E', '#4B5876', '#526080', '#485472'], ['#6C7A98', '#74829E', '#66748F'], ['#39445E', '#3E4A66']),
    cloister: flagStyle(COLD, ['#465470', '#4E5E7A', '#566884', '#4A5976'], ['#7286A0', '#7A8EA8', '#6A7E98'], ['#3A4862', '#3F4E6A']),
    crypt: flagStyle(CRYPT, ['#333A46', '#38404C', '#3E4652', '#353D49'], ['#58616A', '#5E6870', '#525B64'], ['#282E39', '#2C323E']),
    ash: flagStyle(ASH, ['#4E434A', '#564A50', '#5E5156', '#51464D'], ['#7E6E70', '#867676', '#766668'], ['#40363E', '#463B42']),
    dais: { mort: '#3E364C', lo: '#5A506A', hi: '#8E8298', tones: ['#6C627C', '#746A82', '#665C76', '#706680'], path: ['#746A82'], pathHi: '#8E8298', pathLo: '#5A506A', dirt: ['#625870', '#665C76'] }
  };
  var SIZES = [[3, 2], [4, 2], [2, 2], [4, 4], [3, 2], [2, 2], [4, 2], [2, 4], [3, 2], [4, 2], [2, 2]];
  function slab(R, X, Y, w, h, st, kind) {
    var set = kind === 2 ? st.path : kind === 0 ? st.dirt : st.tones, tone = set[(hash(X, Y, 2) * set.length) | 0], hi = kind === 2 ? st.pathHi : st.hi, lo = kind === 2 ? st.pathLo : st.lo;
    if (kind === 0) hi = st.tones[2];
    R(X, Y, w, h, st.mort);
    R(X, Y, w - 1, h - 1, tone);
    R(X, Y, w - 1, 1, hi); R(X, Y + 1, 1, h - 3, hi);
    R(X + 1, Y + h - 2, w - 2, 1, lo); R(X + w - 2, Y + 1, 1, h - 3, lo);
    /* hollows worn by feet, and corners knocked off */
    var a = hash(X, Y, 3), n;
    if (a < 0.3 && w > 14) {
      n = 5 + ((hash(X, Y, 4) * (w - 13)) | 0); var hx = X + 3 + ((hash(X, Y, 5) * (w - n - 6)) | 0), hy = Y + 4 + ((hash(X, Y, 6) * (h - 11)) | 0);
      var wc = kind === 2 ? hi : set[(set.indexOf(tone) + 1) % set.length];
      R(hx + 1, hy, n - 2, 1, wc); R(hx, hy + 1, n, 2, wc); R(hx + 2, hy + 3, n - 3, 1, wc);
    } else if (a > 0.86) { R(X + 4, Y + 5, 2, 1, lo); R(X + 7, Y + 8, 3, 1, lo); }
    for (n = 0; n < 4; n++) if (hash(X, Y, 10 + n) < 0.16) {
      var rx = n & 1, by = n >> 1, cx = X + (rx ? w - 2 : 0), cy = Y + (by ? h - 2 : 0), s = rx ? -1 : 1, v = by ? -1 : 1;
      R(rx ? cx - 2 : cx, cy, 3, 1, st.mort); R(rx ? cx - 1 : cx, cy + v, 2, 1, st.mort); R(cx, cy + 2 * v, 1, 1, st.mort);
      R(cx + s * 2, cy + v, 1, 1, by ? lo : hi);
    }
  }
  /* flags in broken bond over the half-tile grid; a slab never crosses from one style to another */
  function layFlags(R, wd, ht, styleAt, kindAt) {
    var w2 = wd * 2, h2 = ht * 2, used = new Uint8Array(w2 * h2), x, y, i, j, k;
    joints = {};
    function free(xx, yy, s) { return xx < w2 && yy < h2 && !used[yy * w2 + xx] && styleAt(xx >> 1, yy >> 1) === s; }
    for (y = 0; y < h2; y++) for (x = 0; x < w2; x++) {
      if (used[y * w2 + x]) continue;
      var s = styleAt(x >> 1, y >> 1), st = s && FLOOR[s];
      if (!st) continue;
      var pick = (hash(x, y, 1) * SIZES.length) | 0, w = 1, h = 1;
      for (k = 0; k < SIZES.length; k++) {
        var z = SIZES[(pick + k) % SIZES.length], ok = !(z[1] > 1 && (y & 1) && z[1] < 4);
        for (j = 0; j < z[1] && ok; j++) for (i = 0; i < z[0] && ok; i++) ok = free(x + i, y + j, s);
        /* no joint may run on through the course above */
        if (ok && y > 0 && k < 7 && x + z[0] < w2 && styleAt(x >> 1, (y - 1) >> 1) === s && joints[(y - 1) * w2 + x + z[0]]) ok = false;
        if (ok) { w = z[0]; h = z[1]; break; }
      }
      if (w === 1) { if (free(x + 1, y, s)) w = 2; if (free(x, y + 1, s) && (w === 1 || free(x + 1, y + 1, s))) h = 2; }
      for (j = 0; j < h; j++) { for (i = 0; i < w; i++) used[(y + j) * w2 + x + i] = 1; if (x + w < w2) joints[(y + j) * w2 + x + w] = 1; }
      slab(R, x * 8, y * 8, w * 8, h * 8, st, kindAt(x * 8 + w * 4, y * 8 + h * 4));
    }
  }
  var joints: any = {};
  function boards(R, x0, y0, w, h) {
    /* oak boards 5 px wide, long, butted at different places */
    var tones = ['#5C3C2C', '#644230', '#6C4834', '#603E2E'];
    for (var y = 0; y < h; y += 5) {
      var row = (y0 + y) / 5 | 0, bh = Math.min(5, h - y);
      for (var x = -((hash(1, row, 70) * 50) | 0); x < w;) {
        var len = 38 + ((hash(x, row, 71) * 44) | 0), a = Math.max(0, x), b = Math.min(w, x + len), c = tones[(hash(x, row, 72) * 4) | 0];
        if (b > a) {
          R(x0 + a, y0 + y, b - a, bh, c); R(x0 + a, y0 + y, b - a, 1, '#7E563E'); R(x0 + a, y0 + y + bh - 1, b - a, 1, '#3A2420');
          R(x0 + b - 1, y0 + y, 1, bh, '#3A2420');
          if (b - a > 20) { R(x0 + a + 4, y0 + y + 2, 9, 1, '#533526'); R(x0 + a + 1, y0 + y + 2, 1, 1, '#3A2420'); if (hash(x, row, 73) < 0.4) R(x0 + a + 15, y0 + y + 3, 7, 1, '#533526'); }
        }
        x += len;
      }
    }
  }
  function herringbone(R, x0, y0, w, h) {
    /* fired bricks, laid on the half-tile grid: one horizontal, one upright, all the way */
    var tones = ['#74493A', '#7C5040', '#6C4336', '#845846'];
    for (var j = -1; j < h / 8; j++) for (var i = -1; i < w / 8; i++) {
      var m = (((i - j) % 4) + 4) % 4, bw, bh;
      if (m === 0) { bw = 16; bh = 8; } else if (m === 3) { bw = 8; bh = 16; } else continue;
      var X = i * 8, Y = j * 8, a = Math.max(0, X), b = Math.max(0, Y), ww = Math.min(w, X + bw) - a, hh = Math.min(h, Y + bh) - b;
      if (ww <= 0 || hh <= 0) continue;
      var c = tones[(hash(x0 + i, y0 + j, 75) * 4) | 0];
      if (hash(x0 + i, y0 + j, 76) > 0.94) c = '#5A3A34';
      R(x0 + a, y0 + b, ww, hh, '#48302C'); R(x0 + a, y0 + b, Math.max(1, ww - 1), Math.max(1, hh - 1), c);
      R(x0 + a, y0 + b, Math.max(1, ww - 1), 1, '#956450'); R(x0 + a, y0 + b + 1, 1, Math.max(1, hh - 2), '#8A5C4A');
      if (hh > 3 && ww > 3) R(x0 + a + 1, y0 + b + hh - 2, ww - 2, 1, '#5E3C32');
    }
  }
  /* a fracture that wanders across the flags */
  function crack(R, x, y, len, seed, dark, light) {
    var dx = hash(seed, 1, 20) < 0.5 ? 1 : -1, dy = hash(seed, 2, 20) < 0.5 ? 1 : -1, steep = hash(seed, 3, 20) < 0.5;
    for (var i = 0; i < len; i++) {
      R(x, y, 1, 1, dark); if (i % 5 < 3) R(x, y + 1, 1, 1, light);
      var h = hash(seed, i, 21);
      if (h < (steep ? 0.4 : 0.85)) x += dx;
      if (h > (steep ? 0.25 : 0.6)) y += dy;
      if (i === (len * 0.45 | 0)) { for (var b = 1; b < len * 0.25; b++) R(x - dx * (b >> 1), y + dy * b, 1, 1, dark); }
    }
  }
  /* px to the edge of a region of `chars`, corners included */
  function edgeDist(at, chars, x, y, ix, iy) {
    function on(xx, yy) { return chars.indexOf(at(xx, yy)) >= 0; }
    var d = 99, l = on(x - 1, y), r = on(x + 1, y), t = on(x, y - 1), b = on(x, y + 1), jx = 15 - ix, jy = 15 - iy;
    if (!l) d = Math.min(d, ix); if (!r) d = Math.min(d, jx); if (!t) d = Math.min(d, iy); if (!b) d = Math.min(d, jy);
    if (l && t && !on(x - 1, y - 1)) d = Math.min(d, Math.max(ix, iy));
    if (r && t && !on(x + 1, y - 1)) d = Math.min(d, Math.max(jx, iy));
    if (l && b && !on(x - 1, y + 1)) d = Math.min(d, Math.max(ix, jy));
    if (r && b && !on(x + 1, y + 1)) d = Math.min(d, Math.max(jx, jy));
    return d;
  }
  /* the damask figure woven into the runner, one per staggered 24x24 */
  var DAMASK = [
    '.....1.....',
    '....121....',
    '..1.121.1..',
    '.121.1.121.',
    '..121.121..',
    '...12321...',
    '..121.121..',
    '.121.1.121.',
    '..1.121.1..',
    '....121....',
    '.....1.....'];
  function carpetPx(at, ends) {
    return function (px, py) {
      var x = px >> 4, y = py >> 4;
      if (at(x, y) !== '_') return null;
      var d = edgeDist(at, ends, x, y, px & 15, py & 15), s = px + py;
      if (d === 0) return s & 2 ? GOLD[4] : GOLD[3];
      if (d === 1) return GOLD[2];
      if (d === 2) return WINE[1];
      if (d < 6) { var q = (px & 7) - 3, v = (py & 7) - 3, z = Math.abs(q) + Math.abs(v); return z < 2 ? GOLD[3] : z < 4 ? WINE[4] : WINE[2]; }
      if (d === 6) return GOLD[1];
      if (d === 7) return WINE[1];
      /* field: threadbare where everybody walks */
      var worn = vn(px, py, 13, 31) > 0.7, col = Math.floor(px / 24), my = py + (col & 1) * 12, fx = (px % 24) - 6, fy = (my % 24) - 6;
      var ch = fx >= 0 && fx < 11 && fy >= 0 && fy < 11 ? DAMASK[fy].charAt(fx) : '.';
      if (ch === '1') return worn ? WINE[3] : WINE[4];
      if (ch === '2') return worn ? WINE[4] : WINE[5];
      if (ch === '3') return GOLD[4];
      return WINE[3];
    };
  }
  function carpets(R, g, room, at) {
    var x, y, i, fn = carpetPx(at, '_');
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      if (at(x, y) !== '_') continue;
      var X = x * T, Y = y * T;
      field(R, X, Y, T, T, fn);
      if (at(x + 1, y) !== '_' && !isWall(at(x + 1, y))) ink(g, X + T, Y, 1, T, '#0A0612', 0.45);
      if (at(x, y + 1) !== '_' && !isWall(at(x, y + 1))) { ink(g, X, Y + T, T, 1, '#0A0612', 0.45); if (at(x - 1, y) === '_' && at(x, y - 1) === '_' && at(x + 1, y + 1) === '.' && at(x - 1, y + 1) === '.' && room.id !== 'b_world') for (i = 1; i < 16; i += 3) R(X + i, Y + T, 1, 3, GOLD[4]); }
      /* it folds down each step of the dais, and rucks up here and there on the flat */
      var step = at(x - 1, y) === 'd' || at(x + 1, y) === 'd' || at(x - 2, y) === 'd';
      if (step) { ink(g, X, Y + 4, T, 1, '#F0C0C8', 0.35); ink(g, X, Y + 5, T, 3, '#0A0612', 0.45); ink(g, X, Y + 10, T, 1, '#F0C0C8', 0.35); ink(g, X, Y + 11, T, 3, '#0A0612', 0.45); }
    }
  }
  function ruck(g, x, y, n, upright) {
    /* a soft fold: light on the lit flank, dark behind it, tapering at both ends */
    for (var i = 0; i < 3; i++) {
      var a = i === 0 ? 2 : 0, col = i === 0 ? '#F0C0C8' : '#0A0612', al = i === 0 ? 0.3 : i === 1 ? 0.38 : 0.18;
      if (upright) ink(g, x + i, y + a, 1, n - a * 2, col, al); else ink(g, x + a, y + i, n - a * 2, 1, col, al);
    }
  }
  /* a loose woven rug with fringed short ends */
  function rug(R, g, X, Y, w, h, p, q) {
    ink(g, X + 1, Y + h, w, 1, '#0A0612', 0.4);
    for (var i = 1; i < h - 1; i += 2) { R(X - 3, Y + i, 3, 1, q[5]); R(X + w, Y + i, 3, 1, q[4]); }
    field(R, X, Y, w, h, function (x, y) {
      var a = x - X, b = y - Y, d = Math.min(a, b, w - 1 - a, h - 1 - b), mx = Math.abs(a - (w - 1) / 2), my = Math.abs(b - (h - 1) / 2), z = mx * 0.62 + my;
      if (d === 0) return p[1];
      if (d < 3) return q[3];
      if (d === 3) return p[1];
      if (d < 8) return ((a >> 2) + (b >> 2)) & 1 ? q[2] : p[3];
      if (d === 8) return q[4];
      if (z < h * 0.09) return q[5];
      if (z < h * 0.17) return p[1];
      if (z < h * 0.3) return ((a + b) >> 1) & 1 ? q[3] : q[2];
      if (z < h * 0.34) return p[1];
      if (d < 14 && mx > w / 2 - 20) return (a + b) % 6 < 2 ? q[3] : p[2];
      return ((b >> 1) + (a >> 3)) % 5 === 0 ? p[2] : p[3];
    });
    ruck(g, X + (w * 0.7 | 0), Y + 6, h - 14, true);
  }

  /* ── walls ───────────────────────────────────────────────────────── */
  function isWall(ch) { return ch === '#' || ch === undefined; }
  function setts(R, X, Y) {
    for (var i = 0; i < 2; i++) {
      R(X, Y + i * 8, T, 8, hash((X + i * 8) >> 4, Y / 8 + i, 40) < 0.5 ? '#1D182A' : '#211C30');
      R(X, Y + i * 8 + 7, T, 1, '#130F1C'); R(X + i * 8, Y + i * 8, 1, 8, '#130F1C'); R(X, Y + i * 8, T, 1, '#292338');
    }
  }
  function caps(R, room, at) {
    /* wall tops: coping stones along every edge you can walk to, dark setts behind them */
    var x, y, X, Y;
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) if (isWall(at(x, y))) setts(R, x * T, y * T);
    function open(xx, yy) { return !isWall(at(xx, yy)) && at(xx, yy) !== '+'; }
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      if (!isWall(at(x, y))) continue;
      X = x * T; Y = y * T;
      var n = open(x, y - 1), w = open(x - 1, y), e = open(x + 1, y);
      if (n) coping(R, X, Y, T, 7, false, hash(x, y, 41));
      if (w) coping(R, X, Y, 7, T, true, hash(x, y, 42));
      if (e) coping(R, X + T - 7, Y, 7, T, true, hash(x, y, 43));
      if (!n && !w && open(x - 1, y - 1)) coping(R, X, Y, 7, 7, false, 1);
      if (!n && !e && open(x + 1, y - 1)) coping(R, X + T - 7, Y, 7, 7, false, 1);
      if (n) R(X, Y, T, 1, '#6E6684'); if (w) R(X, Y, 1, T, '#6E6684'); if (e) R(X + T - 1, Y, 1, T, '#5A5370');
    }
  }
  function coping(R, X, Y, w, h, upright, k) {
    R(X, Y, w, h, '#39334A');
    if (upright) { R(X + 1, Y, w - 2, 1, '#4A4460'); R(X, Y + T - 1, w, 1, '#1A1526'); if (k < 0.5) { R(X, Y + 7, w, 1, '#1A1526'); R(X + 1, Y + 8, w - 2, 1, '#4A4460'); } }
    else { R(X, Y + 1, w, 1, '#4A4460'); R(X, Y + h - 1, w, 1, '#1A1526'); if (w === T) { R(X + ((k * 12) | 0) + 2, Y, 1, h, '#1A1526'); } }
  }
  /* one run of masonry, floor line at `base`, laid by eye in courses that ignore the tile grid */
  function masonry(R, g, X0, X1, base, p, top) {
    var x, i, w = X1 - X0;
    R(X0, top, w, base - top, p[3]);
    /* courses */
    var hs = [6, 7, 6], y = top + 9;
    for (i = 0; y < base - 6; i++) {
      var h = Math.min(hs[i % 3], base - 6 - y);
      for (x = X0 - ((hash(i, base, 50) * 12) | 0); x < X1;) {
        var bw = 9 + ((hash(x, y, 51) * 11) | 0), a = Math.max(X0, x), b = Math.min(X1, x + bw), k = hash(x, y, 52), t = k < 0.24 ? 2 : k > 0.93 ? 4 : 3;
        if (b > a) {
          R(a, y, b - a, h, p[1]);
          if (b - a > 1) {
            R(a, y, b - a - 1, h - 1, p[t]); R(a, y, b - a - 1, 1, p[t + 1]); if (a === x) R(a, y, 1, h - 1, p[t + 1]);
            if (b === x + bw && h > 3) R(b - 2, y + 1, 1, h - 2, p[t - 1]);
            if (k > 0.5 && k < 0.6 && b - a > 9) { R(a + 3, y + 2, 4, 1, p[t - 1]); R(a + 5, y + 3, 3, 1, p[t - 1]); }
          }
        }
        x += bw;
      }
      y += h;
    }
    /* cornice: coping lip, a rolled moulding, little corbels and their shade */
    R(X0, top - 4, w, 1, p[5]); R(X0, top - 3, w, 2, p[3]); R(X0, top - 1, w, 1, p[1]);
    R(X0, top, w, 1, p[5]); R(X0, top + 1, w, 2, p[4]); R(X0, top + 3, w, 1, p[2]);
    R(X0, top + 4, w, 5, p[2]);
    for (x = X0 + 3; x < X1 - 5; x += 12) { R(x, top + 4, 5, 4, p[4]); R(x, top + 4, 1, 4, p[5]); R(x + 1, top + 7, 3, 1, p[3]); R(x, top + 8, 5, 1, p[1]); }
    for (x = X0 + 5 + ((hash(X0, base, 53) * 9) | 0); x < X1; x += 17 + ((hash(x, base, 54) * 9) | 0)) { R(x, top - 4, 1, 3, p[1]); R(x, top, 1, 3, p[2]); }
    /* plinth */
    R(X0, base - 6, w, 1, p[5]); R(X0, base - 5, w, 1, p[4]); R(X0, base - 4, w, 3, p[3]); R(X0, base - 1, w, 1, p[1]);
    for (x = X0 + ((hash(X0, base, 55) * 14) | 0); x < X1; x += 13 + ((hash(x, base, 56) * 10) | 0)) { R(x, base - 5, 1, 4, p[1]); if (x + 1 < X1) R(x + 1, base - 4, 1, 3, p[4]); }
    /* damp under the cornice, here and there */
    for (x = X0 + 9; x < X1 - 6; x += 23) if (hash(x, base, 57) < 0.4) { i = 4 + ((hash(x, base, 58) * 9) | 0); ink(g, x, top + 5, 3, i, p[0], 0.28); ink(g, x + 1, top + 5 + i, 1, 4, p[0], 0.28); }
    ink(g, X0, base, w, 1, '#0A0612', 0.62); ink(g, X0, base + 1, w, 2, '#0A0612', 0.34);
  }
  function pilaster(R, g, X, base, p) {
    var top = base - 28;
    ink(g, X + 6, top + 6, 3, 22, '#0A0612', 0.4);
    R(X - 5, top + 2, 11, 28, p[1]);
    R(X - 5, top + 6, 10, 20, p[3]); R(X - 5, top + 6, 2, 20, p[5]); R(X - 3, top + 6, 1, 20, p[4]); R(X + 3, top + 6, 2, 20, p[2]);
    for (var y = top + 11; y < base - 8; y += 6) { R(X - 5, y, 10, 1, p[2]); R(X - 4, y + 1, 8, 1, p[4]); }
    R(X - 7, top - 4, 14, 1, p[6]); R(X - 7, top - 3, 14, 4, p[4]); R(X - 6, top + 1, 12, 2, p[3]); R(X - 5, top + 3, 10, 2, p[4]); R(X - 5, top + 5, 10, 1, p[1]); R(X + 5, top - 3, 2, 4, p[2]);
    R(X - 7, base - 7, 14, 1, p[6]); R(X - 7, base - 6, 14, 3, p[4]); R(X + 5, base - 6, 2, 3, p[2]); R(X - 8, base - 3, 16, 1, p[5]); R(X - 8, base - 2, 16, 3, p[3]); R(X + 6, base - 2, 2, 3, p[2]); R(X - 8, base + 1, 16, 1, p[0]);
    ink(g, X - 7, base + 2, 16, 2, '#0A0612', 0.35);
  }
  /* a tall engaged pier with set-offs, h px up the wall */
  function buttress(R, g, X, base, h) {
    var p = GRAVE, y;
    ink(g, X + 6, base - h + 6, 4, h - 6, '#07050B', 0.45);
    R(X - 6, base - h, 12, h, p[1]); R(X - 5, base - h, 10, h, p[3]); R(X - 5, base - h, 2, h, p[5]); R(X - 3, base - h, 1, h, p[4]); R(X + 3, base - h, 2, h, p[2]);
    for (y = base - 12; y > base - h; y -= 9) { R(X - 5, y, 10, 1, p[1]); R(X - 5, y + 1, 8, 1, p[4]); }
    [[0, 9], [38, 8]].forEach(function (q) { var b = base - q[0]; R(X - q[1], b - 8, q[1] * 2, 8, p[1]); R(X - q[1] + 1, b - 8, q[1] * 2 - 2, 7, p[3]); R(X - q[1] + 1, b - 8, q[1] * 2 - 2, 1, p[6]); R(X - q[1] + 1, b - 7, 2, 6, p[5]); R(X + q[1] - 3, b - 7, 2, 6, p[2]); });
    ink(g, X - 8, base, 18, 2, '#07050B', 0.5);
  }
  function arrowSlit(R, X, base, p) {
    var y = base - 21;
    R(X - 4, y - 2, 8, 16, p[4]); R(X - 4, y - 2, 8, 1, p[5]); R(X + 3, y - 1, 1, 15, p[2]); R(X - 3, y - 1, 6, 14, p[2]);
    R(X - 1, y, 2, 12, '#0C0A16'); R(X - 3, y + 4, 6, 2, '#0C0A16'); R(X - 1, y, 1, 9, '#5C74A8'); R(X - 4, y + 14, 9, 1, p[5]);
  }
  /* leaded lancet window; `cols` = glass tones, first two dark, the rest lit from outside */
  function lancet(R, X, base, w, h, p, cols) {
    var x0 = X - (w >> 1), top = base - 7 - h, i, j, r = w / 2;
    function inset(y) { return y < r ? Math.round(r - Math.sqrt(Math.max(0, r * r - (r - y) * (r - y) * 0.92))) : 0; }
    for (j = -2; j < h; j++) { i = inset(Math.max(0, j)); R(x0 - 2 + (j < 0 ? i - j - 1 : i), top + j, 2, 1, p[5]); R(x0 + w - (j < 0 ? i - j - 1 : i), top + j, 2, 1, p[2]); }
    R(X - 1 - (w >> 2), top - 2, (w >> 1) + 2, 2, p[5]); R(X - 1, top - 4, 2, 3, p[6]);
    for (j = 0; j < h; j++) {
      i = inset(j);
      for (var x = i; x < w - i; x++) {
        var a = (x + j) % 6, b = (x - j + 60) % 6, cx = (x + j) / 6 | 0, cy = (x - j + 60) / 6 | 0, c = cols[((cx * 3 + cy * 5) % cols.length + cols.length) % cols.length];
        R(x0 + x, top + j, 1, 1, a === 0 || b === 0 || x === i || x === w - i - 1 ? '#120E1C' : c);
      }
    }
    if (w > 11) R(X - 1, top + 2, 2, h - 2, p[2]);
    R(x0 - 3, base - 7, w + 6, 1, p[6]); R(x0 - 3, base - 6, w + 6, 2, p[4]); R(x0 - 2, base - 4, w + 5, 1, p[1]);
  }
  /* what that window lays on the floor: two lights of leaded panes, sheared, with a pointed head */
  function moonPatch(g, X, y0, w, len, slant, cols, a) {
    var half = w >> 1, head = Math.round(w * 0.7);
    for (var j = 0; j < len; j++) {
      if (j % 8 === 7) continue;
      var tip = len - 1 - j, cut = tip < head ? Math.round(half * Math.pow(1 - tip / head, 1.7)) : 0, ox = X + Math.round((j >> 1) * 2 * slant), row = j >> 3;
      for (var k = 0; k < 2; k++) {
        var n = half - 1 - cut;
        if (n > 0) ink(g, k ? ox + 1 : ox - 1 - n, y0 + j, n, 1, cols[(k * 2 + row) % cols.length], a);
      }
    }
  }
  function cloth(R, g, X, top, w, len, p, q, sigil) {
    /* a hanging: gilt rod, pleats, swallow-tailed hem */
    ink(g, X + 3, top + 3, w, len + 1, '#0A0612', 0.35);
    R(X - 2, top, w + 4, 2, GOLD[2]); R(X - 2, top, w + 4, 1, GOLD[4]); R(X - 3, top - 1, 2, 3, GOLD[4]); R(X + w + 1, top - 1, 2, 3, GOLD[3]);
    for (var i = 0; i < w; i++) {
      var d = Math.min(i, w - 1 - i), h = len - (d > w / 2 - 1.5 ? 6 : Math.round(d * 6 / (w / 2))), t = [4, 3, 3, 2, 3][i % 5];
      R(X + i, top + 2, 1, h, d === 0 ? q[3] : p[t]); R(X + i, top + h, 1, 2, q[4]);
    }
    R(X + 1, top + 4, w - 2, 1, q[3]);
    if (sigil) {
      var mx = X + (w >> 1), y = top + 8;
      R(mx - 2, y, 4, 1, q[5]); R(mx - 3, y + 1, 2, 4, q[5]); R(mx - 2, y + 5, 4, 1, q[4]); R(mx + 1, y + 1, 1, 1, q[5]); R(mx + 1, y + 4, 1, 1, q[4]); R(mx + 1, y + 2, 1, 2, q[6]);
      R(mx - 1, y + 8, 2, 3, q[4]); R(mx - 2, y + 9, 4, 1, q[4]);
    }
  }
  function cobweb(R, g, X, Y, flip) {
    var s = flip ? -1 : 1;
    function p(x, y, a) { ink(g, X + s * x - (flip ? 1 : 0), Y + y, 1, 1, '#C8C2D4', a); }
    for (var i = 0; i < 11; i++) { p(i, 0, 0.4); p(0, i, 0.4); if (i < 8) p(i, i, 0.4); if (i < 10) { p(i, i >> 1, 0.35); p(i >> 1, i, 0.35); } }
    for (i = 0; i < 6; i++) { p(7 - i, i, 0.45); if (i < 4) p(4 - i, i, 0.45); }
  }

  /* ── furniture painted into the bake ─────────────────────────────── */
  function books(R, X, Y, w, h) {
    /* one shelf of books standing on Y + h: uneven, leaning, with things between them */
    for (var x = X; x < X + w - 1;) {
      var k = hash(x, Y, 80), left = X + w - x;
      if (k < 0.07 && left > 4) { x += 3; continue; }
      if (k < 0.13 && left > 8) {   /* a pile lying flat */
        var n = 2 + ((hash(x, Y, 81) * 2) | 0);
        for (var i = 0; i < n; i++) { var c0 = BOOKS[(hash(x, Y + i, 82) * 8) | 0]; R(x + (i & 1), Y + h - 2 - i * 2, 7 - (i & 1), 2, c0[0]); R(x + (i & 1), Y + h - 2 - i * 2, 7 - (i & 1), 1, c0[1]); }
        x += 8; continue;
      }
      if (k < 0.16 && left > 6) { R(x + 1, Y + h - 4, 4, 3, '#A8A094'); R(x + 1, Y + h - 5, 3, 1, '#C8C0B0'); R(x + 1, Y + h - 3, 1, 1, '#1A1420'); R(x + 3, Y + h - 3, 1, 1, '#1A1420'); R(x + 2, Y + h - 1, 3, 1, '#A8A094'); x += 6; continue; }
      var bw = Math.min(left - 1, 2 + ((hash(x, Y, 83) * 2.4) | 0)), bh = Math.min(h - 1, h - 3 + ((hash(x, Y, 84) * 3) | 0)), c = BOOKS[(hash(x, Y, 85) * 8) | 0];
      R(x, Y + h - bh, bw, bh, c[0]); R(x, Y + h - bh, 1, bh, c[1]);
      if (bw > 2) { R(x, Y + h - bh + 2, bw, 1, hash(x, Y, 86) < 0.5 ? GOLD[4] : c[1]); if (hash(x, Y, 87) < 0.4) R(x + 1, Y + h - 2, bw - 1, 1, c[1]); }
      x += bw + (hash(x, Y, 88) < 0.12 ? 1 : 0);
    }
  }
  function shelfFace(R, X, Y, w, h, rows) {
    var rh = Math.floor((h - 5) / rows), i, x;
    R(X, Y, w, h, '#1A1018');
    for (i = 0; i < rows; i++) {
      var y = Y + 3 + i * rh;
      R(X + 2, y, w - 4, 1, '#0F080C'); books(R, X + 3, y + 1, w - 6, rh - 2);
      R(X, y + rh - 1, w, 1, EBON[5]); R(X, y + rh, w, 1, EBON[2]);
    }
    for (x = X; x <= X + w - 3; x += Math.max(8, (w - 3) / Math.max(1, Math.round((w - 3) / 31)))) { var xx = Math.round(x); R(xx, Y + 2, 3, h - 2, EBON[4]); R(xx, Y + 2, 1, h - 2, EBON[5]); R(xx + 2, Y + 2, 1, h - 2, EBON[2]); }
    R(X - 1, Y, w + 2, 1, EBON[6]); R(X - 1, Y + 1, w + 2, 2, EBON[4]); R(X - 1, Y + 3, w + 2, 1, EBON[1]);
    R(X - 1, Y + h - 3, w + 2, 1, EBON[5]); R(X - 1, Y + h - 2, w + 2, 2, EBON[3]);
  }
  function ladder(R, g, X, top, bot) {
    ink(g, X + 3, top + 4, 9, bot - top - 4, '#0A0612', 0.25);
    for (var y = top + 3; y < bot - 1; y += 5) { R(X + 1, y, 7, 2, OAK[5]); R(X + 1, y + 1, 7, 1, OAK[2]); }
    R(X, top, 2, bot - top, OAK[5]); R(X, top, 1, bot - top, OAK[6]); R(X + 7, top, 2, bot - top, OAK[4]); R(X + 8, top, 1, bot - top, OAK[2]);
  }
  function portrait(R, g, cx, top, w, h, kind) {
    /* a carved gilt frame and a real picture in it */
    var X = cx - (w >> 1), i, j;
    ink(g, X + 1, top + 3, w + 4, h + 3, '#0A0612', 0.4);
    R(X - 3, top - 2, w + 6, h + 5, GOLD[1]); R(X - 3, top - 2, w + 5, h + 4, GOLD[4]); R(X - 3, top - 2, w + 5, 1, GOLD[6]); R(X - 3, top - 2, 1, h + 4, GOLD[5]);
    R(X - 1, top, w + 2, h + 1, GOLD[2]);
    for (i = X; i < X + w; i += 4) { R(i, top - 1, 2, 1, GOLD[2]); R(i, top + h + 1, 2, 1, GOLD[2]); }
    R(cx - 3, top - 4, 6, 3, GOLD[4]); R(cx - 2, top - 5, 4, 1, GOLD[6]); R(cx - 1, top - 3, 2, 1, GOLD[2]);
    if (kind === 2) {   /* taken out of the frame: paler wall, a nail, one torn corner of canvas */
      R(X, top, w, h, '#6C7A94'); R(X, top, w, 1, '#3A4762'); R(X, top, 1, h, '#3A4762'); R(cx, top + 4, 1, 2, '#1A1524'); R(X, top + h - 5, 2, 5, '#A89878'); R(X, top + h - 2, 5, 2, '#A89878'); return;
    }
    if (kind === 0) {
      /* two on two thrones; the paint between them scraped down to the board */
      R(X, top, w, h, '#33233E'); R(X, top + h - 5, w, 5, '#4E3450'); R(X, top + h - 5, w, 1, '#6A4A66');
      for (i = 0; i < 2; i++) {
        var fx = cx + (i ? 6 : -10);
        R(fx - 1, top + 2, 6, h - 5, i ? '#5A3A56' : '#6A3A4C'); R(fx - 1, top + 2, 6, 1, GOLD[4]);
        R(fx + 1, top + 4, 3, 3, '#D8B8A4'); R(fx, top + 3, 5, 2, i ? '#C8A878' : '#241A34'); R(fx, top + 5, 1, 3, i ? '#C8A878' : '#241A34'); R(fx + 4, top + 5, 1, 3, i ? '#C8A878' : '#241A34');
        R(fx, top + 8, 5, 6, i ? '#8A9AC0' : '#8C3A54'); R(fx, top + 8, 1, 6, i ? '#AEBCD8' : '#B05A70'); R(fx + 1, top + 11, 3, 1, '#D8B8A4');
      }
      for (j = 0; j < h; j++) { var o = [0, 1, 1, 0, -1, 0][j % 6]; R(cx - 2 + o, top + j, 4 - (j % 3 === 0 ? 1 : 0), 1, j % 4 === 1 ? '#8E7658' : '#A88E68'); }
    } else {
      /* the castle seen from the woods, one small warm light in the clearing */
      R(X, top, w, h, '#2A3A5E'); R(X, top + 6, w, 4, '#3A4E74'); R(X + 3, top + 2, 4, 4, '#C8D4E4'); R(X + 5, top + 2, 2, 3, '#2A3A5E');
      R(cx - 2, top + 5, 11, 8, '#1C1A30'); R(cx - 3, top + 2, 3, 11, '#1C1A30'); R(cx + 7, top + 3, 3, 10, '#1C1A30'); R(cx + 2, top + 1, 4, 12, '#1C1A30'); R(cx + 3, top, 2, 1, '#1C1A30'); R(cx - 2, top + 1, 1, 1, '#1C1A30');
      R(cx + 3, top + 4, 1, 2, '#D8B068'); R(cx + 8, top + 6, 1, 1, '#D8B068');
      for (i = 0; i < w; i += 3) { j = 3 + ((hash(i, 7, 89) * 4) | 0); R(X + i, top + h - j - 1, Math.min(3, w - i), j + 1, '#22443C'); R(X + i + 1, top + h - j - 2, 1, 2, '#2E5A4C'); }
      R(X, top + h - 2, w, 2, '#1A342E'); R(X + 5, top + h - 3, 2, 2, '#F0A848');
    }
  }
  function icicles(R, X0, X1, y) {
    R(X0, y - 1, X1 - X0, 2, SNOW[4]);
    for (var x = X0; x < X1 - 2; x += 3) {
      var h = hash(x >> 4, y, 61), k = hash(x, y, 60);
      if (h < 0.3 || k < 0.3) continue;
      var n = 2 + ((k * k * (h > 0.72 ? 13 : 6)) | 0);
      R(x, y + 1, 2, n, ICE[4]); R(x, y + 1, 1, n + 2, ICE[5]); R(x + 1, y + n - 1, 1, 2, ICE[3]);
    }
  }
  function niche(R, g, cx, base, p, full) {
    /* a burial niche: round-headed, a shelf, and whoever is on it */
    var y = base - 22;
    R(cx - 7, y - 1, 14, 17, p[5]); R(cx - 6, y, 13, 16, p[2]);
    R(cx - 5, y + 2, 10, 13, '#0E0C16'); R(cx - 4, y + 1, 8, 1, '#0E0C16'); R(cx - 3, y, 6, 1, '#0E0C16');
    R(cx - 7, y + 15, 14, 1, p[6]); R(cx - 7, y + 16, 14, 1, p[1]);
    if (full === 0) return;
    if (full === 1) {   /* a skull on two crossed bones */
      R(cx - 4, y + 13, 8, 1, '#8A8478'); R(cx - 4, y + 12, 1, 3, '#A8A294'); R(cx + 3, y + 12, 1, 3, '#A8A294');
      R(cx - 2, y + 7, 5, 4, '#C4BCAC'); R(cx - 2, y + 6, 4, 1, '#DAD2C0'); R(cx - 1, y + 11, 3, 1, '#A8A294'); R(cx - 1, y + 8, 1, 2, '#1A1420'); R(cx + 1, y + 8, 1, 2, '#1A1420');
    } else {            /* an urn with a dried flower in it */
      R(cx - 2, y + 9, 5, 5, '#6A5A72'); R(cx - 2, y + 9, 1, 5, '#8C7A94'); R(cx - 1, y + 8, 3, 1, '#8C7A94'); R(cx, y + 4, 1, 4, '#5A6A50'); R(cx - 1, y + 3, 2, 2, '#A05A70');
    }
  }
  function coffin(R, g, X, Y) {
    /* a table tomb two tiles long: a sleeper carved on the lid */
    var p = CRYPT;
    R(X, Y + 2, 16, 28, p[1]);
    R(X + 1, Y - 4, 14, 26, p[4]); R(X + 1, Y - 4, 14, 1, p[6]); R(X + 1, Y - 4, 1, 26, p[5]); R(X + 14, Y - 3, 1, 25, p[2]);
    R(X + 3, Y - 2, 10, 22, p[3]);
    R(X + 5, Y, 6, 5, p[5]); R(X + 6, Y - 1, 4, 1, p[5]); R(X + 5, Y, 1, 5, p[6]); R(X + 6, Y + 2, 1, 1, p[1]); R(X + 9, Y + 2, 1, 1, p[1]);
    R(X + 4, Y + 6, 8, 6, p[4]); R(X + 4, Y + 6, 1, 6, p[6]); R(X + 6, Y + 8, 4, 2, p[6]); R(X + 5, Y + 12, 6, 7, p[4]); R(X + 5, Y + 12, 1, 7, p[5]); R(X + 8, Y + 12, 1, 6, p[2]);
    R(X, Y + 21, 16, 2, p[5]); R(X, Y + 21, 16, 1, p[6]); R(X, Y + 23, 16, 1, p[1]); R(X + 1, Y + 24, 14, 6, p[3]); R(X + 1, Y + 24, 1, 6, p[4]);
    R(X + 3, Y + 25, 3, 4, p[2]); R(X + 7, Y + 25, 3, 4, p[2]); R(X + 11, Y + 25, 2, 4, p[2]); R(X, Y + 30, 16, 1, p[4]); R(X, Y + 31, 16, 1, p[1]);
    ink(g, X, Y + 32, 16, 2, '#0A0612', 0.4);
  }
  function ledger(R, X, Y, k) {
    /* a grave slab let into the floor */
    var p = CRYPT;
    R(X, Y, 16, 32, p[0]); R(X + 1, Y + 1, 14, 30, '#59626C'); R(X + 1, Y + 1, 14, 1, '#7E8890'); R(X + 1, Y + 2, 1, 28, '#7E8890'); R(X + 14, Y + 2, 1, 28, p[2]); R(X + 2, Y + 30, 13, 1, p[2]);
    R(X + 7, Y + 5, 2, 15, p[2]); R(X + 4, Y + 9, 8, 2, p[2]); R(X + 9, Y + 5, 1, 4, '#7E8890');
    for (var i = 0; i < 3; i++) R(X + 4, Y + 23 + i * 2, [8, 6, 7][(i + k) % 3], 1, p[2]);
  }
  function crate(R, g, X, Y, w, h) {
    ink(g, X + 1, Y + h, w, 2, '#0A0612', 0.4);
    R(X, Y, w, h, OAK[1]); R(X, Y, w, 4, OAK[5]); R(X, Y, w, 1, OAK[6]); R(X + 1, Y + 5, w - 2, h - 6, OAK[4]);
    for (var i = X + 4; i < X + w - 1; i += 4) R(i, Y + 5, 1, h - 6, OAK[2]);
    R(X, Y + h - 3, w, 1, OAK[2]);
  }

  /* ── gates of fire, as the masons left them: a head, a channel, a drain ── */
  var HEAD = ['...ooo', '..osSS', '.osSSS', 'osxxsS', 'osooxS', 'oxsoxS', '.oxsss', '.oxxss', '..oooo', '..oXXX', '..oXXX', '...oxs', '....oo'];
  function mask(R, cx, cy, p) {
    R(cx - 7, cy - 7, 14, 15, p[1]);
    halves(R, HEAD, { o: p[0], x: p[2], s: p[4], S: p[6], X: '#0A0710' }, { o: p[0], x: p[1], s: p[3], S: p[5], X: '#0A0710' }, cx, cy - 6);
  }
  function drain(R, g, cx, cy, p) {
    R(cx - 8, cy - 5, 16, 11, p[0]); R(cx - 7, cy - 5, 14, 9, p[4]); R(cx - 7, cy - 5, 14, 1, p[6]); R(cx - 6, cy - 3, 12, 6, '#0A0710');
    for (var i = -5; i < 6; i += 3) R(cx + i, cy - 3, 1, 6, IRON[4]);
    R(cx - 7, cy + 4, 14, 1, p[2]);
  }
  function stud(R, cx, cy, p, left, lying?) {
    /* a corbel on the door's jamb, one eye to the way through */
    if (lying) { R(cx - 9, cy - 4, 18, 9, p[0]); R(cx - 8, cy - 3, 16, 7, p[3]); R(cx - 8, cy - 3, 16, 1, p[6]); R(cx - 8, cy + 3, 16, 1, p[2]); R(cx - 8, cy - 3, 1, 6, p[5]); R(cx - 3, cy - 2, 6, 5, p[1]); R(cx - 2, cy - 1, 4, 3, '#0A0710'); return; }
    R(cx - 4, cy - 9, 9, 18, p[0]); R(cx - 3, cy - 8, 7, 16, p[3]); R(cx - 3, cy - 8, 7, 1, p[6]); R(cx - 3, cy - 8, 1, 16, left ? p[5] : p[4]); R(cx - 3, cy + 6, 7, 2, p[2]); R(cx - 2, cy - 3, 5, 6, p[1]); R(cx - 1, cy - 2, 3, 4, '#0A0710');
  }
  function channel(R, g, style, x, y0, y1, flat) {
    /* x is its middle; `flat` = it lies across a doorway */
    function P(a, b, w, h, c) { if (flat) R(b, x + a, h, w, c); else R(x + a, b, w, h, c); }
    var n = y1 - y0, i, k;
    if (n <= 0) return;
    if (style === 'embers') {
      P(-5, y0, 10, n, SOOT[1]); P(-5, y0, 2, n, SOOT[5]); P(-5, y0, 1, n, SOOT[6]); P(3, y0, 2, n, SOOT[3]); P(-3, y0, 6, n, '#1A0E12');
      for (i = 0; i < n - 2; i += 2) { k = hash(x, i, 230); P(-3 + ((k * 23) | 0) % 5, y0 + i, 2, 2, k < 0.3 ? '#E8501C' : k < 0.55 ? '#8A2A18' : '#3A2226'); }
      for (i = 5; i < n - 3; i += 9) { P(-4, y0 + i, 8, 2, IRON[2]); P(-4, y0 + i, 8, 1, IRON[4]); }
    } else if (style === 'ice') {
      P(-4, y0, 8, n, COLD[1]); P(-4, y0, 1, n, COLD[6]); P(3, y0, 1, n, COLD[3]); P(-3, y0, 6, n, ICE[2]);
      for (i = 0; i < n; i++) { k = vn(x, y0 + i, 7, 231); if (k > 0.6) P(-3, y0 + i, 2 + ((k * 9) | 0) % 4, 1, ICE[4]); else if (k < 0.32) P(-1, y0 + i, 3, 1, ICE[1]); }
      for (i = 6; i < n - 4; i += 13) { P(-2, y0 + i, 3, 1, ICE[5]); P(0, y0 + i + 1, 2, 1, ICE[5]); }
    } else if (style === 'brass') {
      P(-3, y0, 6, n, GOLD[0]); P(-2, y0, 4, n, GOLD[2]); P(-2, y0, 1, n, GOLD[4]);
      for (i = 3; i < n - 4; i += 8) { P(-1, y0 + i, 2, 4, GOLD[1]); P(-1, y0 + i + 1, 1, 2, GOLD[5]); }
    } else {   /* leaded glass, lit from below by nothing yet */
      P(-4, y0, 8, n, GOLD[1]); P(-4, y0, 1, n, GOLD[3]); P(-3, y0, 6, n, '#140E1E');
      for (i = 0; i < n - 1; i += 6) { k = hash(x, i, 232) * 4 | 0; P(-3, y0 + i + 1, 6, 5, ['#2C2458', '#3A2450', '#26385E', '#4A1624'][k]); P(-3, y0 + i + 1, 3, 1, ['#5A46B8', '#8A4488', '#3E5C92', '#8A2630'][k]); }
    }
  }
  function gatework(R, g, room, areaOf) {
    ((NEU.castleGates || {})[room.id] || []).forEach(function (q) {
      var x0 = Math.round((q.x0 + 0.5) * T), y0 = Math.round((q.y0 + 0.5) * T), x1 = Math.round((q.x1 + 0.5) * T), y1 = Math.round((q.y1 + 0.5) * T);
      var p = AREA_WALL[areaOf(Math.floor(q.x0 + 0.5), Math.min(room.h - 1, Math.floor(q.y0 + 2)))] || STONE;
      if (q.a === 'stud' && x0 === x1) { channel(R, g, q.style, x0, y0 + 4, y1 - 3, false); stud(R, x0, y0, p, true, true); stud(R, x1, y1, p, true, true); return; }
      if (q.a === 'stud') { channel(R, g, q.style, y0, x0 + 4, x1 - 3, true); stud(R, x0, y0, p, true); stud(R, x1, y1, p, false); return; }
      var col = q.b === 'mask', top = col ? (q.y0 + 2) * T : Math.round((q.y0 + 0.5) * T + 14);   /* from the floor line under the wall, or from the column's foot */
      channel(R, g, q.style, x0, top, y1 - (col ? 0 : 4), false);
      if (!col) { mask(R, x0, y0, p); drain(R, g, x1, y1, p); }
    });
  }

  /* ── the areas of b_world ────────────────────────────────────────── */
  var GLASS = {
    witch: ['#2C2458', '#3A2450', '#5A46B8', '#8A4488', '#3E5AA8', '#6A3A9C', '#A880C8'],
    moon: ['#1E2A4C', '#26385E', '#3E5C92', '#4C6CA8', '#30487A', '#86A4D0'],
    amber: ['#2C2440', '#3A2C48', '#8A5A3C', '#5A6A4C', '#4A5A8A', '#A87C48', '#6A4060'],
    blood: ['#34121E', '#4A1624', '#8A2630', '#A83E2E', '#5C1A2C', '#B8683C'],
    ember: ['#1C0810', '#2C0A14', '#4E1018', '#741820', '#3A0C16', '#962420']
  };
  /* where feet have gone for three hundred years, in the area's own tiles */
  var ROUTE = {
    b1_throne: [[11, 13, 11, 5], [11, 7.6, 22, 7.6], [11, 5, 9, 3.6], [11, 5, 13.5, 3.6]],
    b2_blocks: [[-1, 8, 42, 8], [42, 8, 42, -1]],
    b3_braziers: [[-1, 7, 9, 5.5], [9, 5.5, 12, 3.8], [9, 5.5, 18.5, 7], [18.5, 7, 21, 7.5], [18.5, 7, 19, 14]],
    b4_ice: [[-1, 7, 3, 7], [18, 7, 23, 7], [2, 3, 20, 3], [2, 11.6, 20, 11.6], [2.4, 3, 2.4, 12], [19.6, 3, 19.6, 12]],
    b5_two: [[11, -1, 11, 14], [11, 7.6, 23, 7.6]],
    b6_dark: [[11, 15, 11, 7.6], [11, 7.6, 23, 7.6]],
    b7_altar: [[-1, 7.8, 17, 7.8], [17, 7.8, 19, 10.8], [19, 10.8, 25, 10.8], [25, 10.8, 27, 7.8], [27, 7.8, 44, 7.8], [38.5, 13, 38.5, 8], [17, 7.8, 19, 5.6], [27, 7.8, 25, 5.6]],
    b8_hall: [[14.5, 1, 14.5, 45]]
  };
  function segDist(px, py, s) {
    var ax = s[0] * T, ay = s[1] * T, bx = s[2] * T - ax, by = s[3] * T - ay, k = Math.max(0, Math.min(1, ((px - ax) * bx + (py - ay) * by) / (bx * bx + by * by || 1)));
    return Math.hypot(px - ax - bx * k, py - ay - by * k);
  }
  var AREA_FLOOR = { b1_throne: 'court', b2_blocks: 'gallery', b3_braziers: 'brick', b4_ice: 'cloister', b5_two: 'wood', b6_dark: 'crypt', b7_altar: 'ash', b8_hall: 'court' };
  var AREA_WALL = { b1_throne: STONE, b2_blocks: COLD, b3_braziers: SOOT, b4_ice: COLD, b5_two: STONE, b6_dark: CRYPT, b7_altar: ASH, b8_hall: GRAVE };
  function areaHit(room, x, y) {
    var as = room.areas || [];
    for (var i = 0; i < as.length; i++) { var a = as[i]; if (x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1) return a; }
    return { id: room.id, x0: 0, y0: 0, x1: room.w - 1, y1: room.h - 1 };
  }
  /* px helpers for a dresser: X(tile) and the floor line of the area's north wall */
  var DRESS: any = {
    b1_throne: function (R, g, ax, ay) {
      var X = function (t) { return (ax + t) * T; }, B = (ay + 2) * T, i;
      /* three lights over the empty place between the thrones */
      for (i = -1; i < 2; i++) lancet(R, X(11) + 8 + i * 15, B, 12, i ? 17 : 19, STONE, GLASS.witch);
      lancet(R, X(5), B, 10, 17, STONE, GLASS.moon); lancet(R, X(18), B, 10, 17, STONE, GLASS.moon);
      [1.5, 7, 16, 21.5].forEach(function (t) { pilaster(R, g, X(t), B, STONE); });
      for (i = -1; i < 2; i++) moonPatch(g, X(11) + 8 + i * 18, B + 14, 14, i ? 39 : 47, 0.2, ['#8E6CE0', '#D070B4', '#6C8CE0', '#A884E8'], 0.5);
      moonPatch(g, X(5) + 1, B + 12, 14, 39, 0.2, ['#A0BCF0', '#7C9CE0', '#8CACE8'], 0.42); moonPatch(g, X(18) + 1, B + 12, 14, 39, 0.2, ['#A0BCF0', '#7C9CE0', '#8CACE8'], 0.42);
      crack(R, X(6) + 4, B + 66, 34, 3, STONE[1], STONE[4]); crack(R, X(17) + 6, B + 128, 30, 8, STONE[1], STONE[4]); crack(R, X(2), B + 120, 22, 5, STONE[1], STONE[4]);
      cobweb(R, g, X(1), B, false); cobweb(R, g, X(21), B, true);
    },
    b2_blocks: function (R, g, ax, ay) {
      var X = function (t) { return (ax + t) * T; }, B = (ay + 4) * T, k;
      /* a panelled dado under the pictures */
      wainscot(R, X(1), X(40), B);
      for (k = 0; k < 7; k++) {
        var cx = X(3 + k * 6) + 8;
        if (k & 1) portrait(R, g, cx, B - 24, 26, 17, k >> 1);
        else {
          lancet(R, cx, B, 12, 18, COLD, GLASS.moon);
          moonPatch(g, cx + 4, B + 9, 16, 47, 0.32, ['#A8C4F4', '#88A8E8', '#98B8F0'], 0.45);
        }
      }
      crack(R, X(13), B + 22, 30, 14, COLD[1], COLD[4]); crack(R, X(30), B + 84, 26, 17, COLD[1], COLD[4]);
      cobweb(R, g, X(1), B, false);
    },
    b3_braziers: function (R, g, ax, ay, room, at) {
      var X = function (t) { return (ax + t) * T; }, B = (ay + 2) * T, i, x, y, s, X0 = X(9), XW = 4 * T;
      /* the hearth: a stone mouth wide enough to roast an ox */
      R(X0 - 14, B - 29, XW + 28, 30, SOOT[1]); R(X0 - 13, B - 28, XW + 26, 28, SOOT[3]);
      for (i = 0; i < 5; i++) { y = B - 24 + i * 5; R(X0 - 13, y, 11, 4, i & 1 ? SOOT[4] : SOOT[3]); R(X0 - 13, y, 11, 1, SOOT[5]); R(X0 + XW + 2, y, 11, 4, i & 1 ? SOOT[3] : SOOT[4]); R(X0 + XW + 2, y, 11, 1, SOOT[5]); R(X0 - 13, y + 4, 11, 1, SOOT[1]); R(X0 + XW + 2, y + 4, 11, 1, SOOT[1]); }
      R(X0 - 2, B - 18, XW + 4, 19, '#120A0E'); R(X0, B - 20, XW, 2, '#120A0E'); R(X0 + 4, B - 22, XW - 8, 2, '#120A0E');
      for (i = 0; i < 9; i++) { x = X0 + 1 + i * 7; y = B - 22 - [0, 2, 3, 4, 4, 4, 3, 2, 0][i]; R(x, y, 6, 5, SOOT[i & 1 ? 5 : 4]); R(x, y, 6, 1, SOOT[6]); R(x + 5, y, 1, 5, SOOT[2]); }
      for (i = 0; i < 6; i++) R(X0 + 3 + i * 10, B - 14, 7, 9, i & 1 ? '#22141A' : '#1C1016');   /* sooted fireback */
      R(X0 - 18, B - 33, XW + 36, 1, OAK[6]); R(X0 - 18, B - 32, XW + 36, 4, OAK[4]); R(X0 - 18, B - 29, XW + 36, 1, OAK[2]); R(X0 - 16, B - 28, XW + 32, 1, SOOT[0]);
      /* on the mantel: pewter, a teapot nobody will explain, a clock that stopped */
      function plate(px) { R(px - 3, B - 39, 7, 6, IRON[4]); R(px - 2, B - 40, 5, 1, IRON[5]); R(px - 3, B - 39, 1, 5, IRON[6]); R(px - 1, B - 38, 3, 3, IRON[3]); }
      plate(X0 - 9); plate(X0 + 2); plate(X0 + XW + 8);
      R(X0 + 26, B - 40, 8, 7, '#8A5A62'); R(X0 + 26, B - 40, 2, 7, '#B07C80'); R(X0 + 28, B - 42, 4, 2, '#8A5A62'); R(X0 + 29, B - 43, 2, 1, GOLD[4]); R(X0 + 34, B - 39, 2, 2, '#8A5A62'); R(X0 + 36, B - 40, 1, 2, '#8A5A62'); R(X0 + 23, B - 39, 3, 1, '#8A5A62'); R(X0 + 23, B - 38, 1, 3, '#8A5A62'); R(X0 + 24, B - 35, 2, 1, '#8A5A62');
      R(X0 + 46, B - 42, 8, 9, OAK[3]); R(X0 + 45, B - 34, 10, 1, OAK[5]); R(X0 + 47, B - 41, 6, 6, '#D8CCB0'); R(X0 + 50, B - 40, 1, 3, '#2A1C20'); R(X0 + 50, B - 38, 2, 1, '#2A1C20'); R(X0 + 48, B - 43, 4, 1, OAK[5]);
      /* the trench of embers in front of it, kerbed */
      for (y = ay; y < ay + 14; y++) for (x = ax; x < ax + 22; x++) {
        if (at(x, y) !== 'L') continue;
        s = x * T; var Y = y * T;
        R(s, Y, T, T, '#1A0E12');
        for (i = 0; i < 7; i++) { var ex = s + ((hash(x, i, 200) * 13) | 0), ey = Y + ((hash(x, i, 210) * 9) | 0), k = hash(x, i, 220); R(ex, ey, 3, 2, k < 0.35 ? '#E8501C' : k < 0.6 ? '#8A2A18' : '#3A2226'); if (k < 0.35) R(ex, ey, 2, 1, '#FF9438'); }
        R(s, Y + 11, T, 1, SOOT[6]); R(s, Y + 12, T, 3, SOOT[4]); R(s, Y + 15, T, 1, SOOT[1]); R(s + ((x & 1) ? 5 : 11), Y + 11, 1, 5, SOOT[1]);
        ink(g, s, Y + 16, T, 2, '#0A0612', 0.4);
      }
      R(X0 - 4, B, 4, 16, SOOT[4]); R(X0 - 4, B, 1, 16, SOOT[6]); R(X0 + XW, B, 4, 16, SOOT[4]); R(X0 + XW + 3, B, 1, 16, SOOT[1]);
      /* firedogs and the log */
      R(X0 + 8, B - 4, 48, 5, '#3A2420'); R(X0 + 8, B - 4, 48, 1, '#5E3A2A'); R(X0 + 8, B - 4, 3, 5, '#8A6A48'); R(X0 + 6, B - 8, 2, 10, IRON[3]); R(X0 + 56, B - 8, 2, 10, IRON[3]); R(X0 + 5, B - 9, 4, 2, IRON[5]); R(X0 + 55, B - 9, 4, 2, IRON[5]);
      /* west of it the larder shelf, east the pans on their rail */
      for (s = 0; s < 2; s++) {
        var sy = B - 19 + s * 10; R(X(4) - 2, sy, 40, 1, OAK[6]); R(X(4) - 2, sy + 1, 40, 2, OAK[3]); R(X(4) - 2, sy + 3, 40, 1, SOOT[0]);
        for (i = 0; i < 5; i++) {
          x = X(4) + i * 8; k = 4 + ((hash(i, s, 77) * 3) | 0); var c = [['#7A4A3C', '#A06A54'], ['#4A5E72', '#6E8498'], ['#7A6A44', '#A08E60'], ['#5A6A4C', '#7E8E68']][(hash(i, s, 78) * 4) | 0];
          if (hash(i, s, 79) < 0.14) continue;
          R(x, sy - k, 6, k, c[0]); R(x, sy - k, 2, k, c[1]); R(x + 1, sy - k - 1, 4, 1, c[1]); R(x + 1, sy - k + 2, 4, 1, '#C8BCA0');
        }
      }
      R(X(18) + 4, B - 23, 36, 1, IRON[5]); R(X(18) + 4, B - 22, 36, 1, IRON[1]);
      for (i = 0; i < 3; i++) {
        x = X(18) + 10 + i * 11; var r = [4, 3, 4, 2, 3, 3][i];
        R(x, B - 22, 1, 5, IRON[3]);
        if (i % 3 === 2) { R(x - 2, B - 18, 5, 8, '#5E7048'); R(x - 1, B - 18, 1, 9, '#7E9060'); R(x - 3, B - 15, 7, 3, '#5E7048'); R(x, B - 9, 1, 2, '#48583A'); }   /* a bunch of herbs */
        else { R(x - r, B - 17 + 1, r * 2 + 1, r * 2 - 1, '#8A5438'); R(x - r + 1, B - 17, r * 2 - 1, r * 2 + 1, '#8A5438'); R(x - r + 1, B - 16, 2, r, '#B87C54'); R(x + r - 1, B - 15, 1, r, '#5A3428'); }
      }
      pilaster(R, g, X(7) - 4, B, SOOT); pilaster(R, g, X(15) - 4, B, SOOT);
      /* cordwood, stacked against the west wall */
      for (y = 0; y < 4; y++) for (x = 0; x < 3 - (y === 0 ? 1 : 0); x++) { i = X(1) + 2 + x * 6 + (y === 0 ? 3 : 0); s = B + 34 + y * 5; R(i, s, 6, 5, OAK[1]); R(i + 1, s, 4, 5, '#A8805C'); R(i, s + 1, 6, 3, '#A8805C'); R(i + 2, s + 1, 2, 2, '#7A5438'); R(i + 1, s, 2, 1, '#C8A078'); }
      rug(R, g, X(8), B + 40, 96, 42, SOOT, WINE);
      /* the long table: runner, bread, cheese, pears, cups left where they were */
      var tx = X(5), ty = (ay + 9) * T - 6, tw = 160;
      ink(g, tx + 2, ty + 38, tw, 3, '#0A0612', 0.4);
      R(tx + 3, ty + 26, 5, 12, OAK[3]); R(tx + tw - 8, ty + 26, 5, 12, OAK[3]); R(tx + 76, ty + 26, 5, 12, OAK[3]); R(tx + 3, ty + 26, 1, 12, OAK[5]); R(tx + tw - 8, ty + 26, 1, 12, OAK[5]); R(tx + 76, ty + 26, 1, 12, OAK[5]);
      R(tx + 8, ty + 31, tw - 16, 2, OAK[2]); R(tx + 8, ty + 30, tw - 16, 1, OAK[4]);
      R(tx - 2, ty, tw + 4, 27, OAK[1]);
      for (i = 0; i < 4; i++) { R(tx - 2, ty + i * 6, tw + 4, 5, [OAK[4], '#7A5036', OAK[4], '#7E543A'][i]); R(tx - 2, ty + i * 6, tw + 4, 1, OAK[5]); R(tx - 2, ty + i * 6 + 5, tw + 4, 1, OAK[2]); }
      R(tx - 2, ty, tw + 4, 1, OAK[6]); R(tx - 2, ty + 23, tw + 4, 1, OAK[6]); R(tx - 2, ty + 24, tw + 4, 3, OAK[3]); R(tx - 2, ty + 26, tw + 4, 1, OAK[1]);
      field(R, tx + 52, ty + 1, 56, 30, function (px, py) { var a = px - tx - 52, b = py - ty - 1, d = Math.min(a, 55 - a); return b > 27 && a % 3 === 2 ? null : d === 0 ? WINE[1] : d < 3 ? GOLD[3] : d === 3 ? WINE[1] : b === 22 ? WINE[5] : b > 22 ? (d < 6 ? WINE[4] : WINE[2]) : (Math.abs((a % 14) - 7) + Math.abs((b % 12) - 6)) < 3 ? WINE[5] : WINE[3]; });
      function loaf(px, py) { R(px, py + 1, 11, 4, '#8A5630'); R(px + 1, py, 9, 4, '#B88048'); R(px + 2, py, 6, 1, '#D8A868'); R(px + 3, py + 1, 1, 2, '#8A5630'); R(px + 6, py + 1, 1, 2, '#8A5630'); ink(g, px + 1, py + 5, 11, 1, '#0A0612', 0.4); }
      function cup(px, py) { R(px, py, 4, 5, IRON[4]); R(px, py, 1, 5, IRON[6]); R(px, py, 4, 1, IRON[1]); R(px + 4, py + 1, 1, 2, IRON[4]); ink(g, px + 1, py + 5, 4, 1, '#0A0612', 0.4); }
      function dish(px, py, food) { R(px + 1, py, 9, 6, IRON[5]); R(px, py + 1, 11, 4, IRON[5]); R(px + 1, py + 1, 9, 4, IRON[4]); if (food) { R(px + 3, py - 1, 3, 4, food[0]); R(px + 6, py, 3, 3, food[0]); R(px + 3, py - 1, 1, 2, food[1]); R(px + 6, py, 1, 1, food[1]); } ink(g, px + 1, py + 6, 10, 1, '#0A0612', 0.4); }
      loaf(tx + 8, ty + 4); dish(tx + 24, ty + 12, ['#8A9A50', '#B0BC70']); cup(tx + 40, ty + 5); cup(tx + 12, ty + 15); dish(tx + 62, ty + 5, null); loaf(tx + 86, ty + 13);
      R(tx + 116, ty + 6, 12, 6, '#C89A4C'); R(tx + 117, ty + 5, 9, 1, '#DCB870'); R(tx + 119, ty + 8, 2, 2, '#946C34'); R(tx + 124, ty + 9, 2, 1, '#946C34'); R(tx + 116, ty + 11, 12, 1, '#946C34');
      cup(tx + 134, ty + 14); dish(tx + 142, ty + 4, ['#9A4448', '#C07070']);
      cobweb(R, g, X(21), B, true);
    },
    b4_ice: function (R, g, ax, ay, room, at) {
      var X = function (t) { return (ax + t) * T; }, B = (ay + 2) * T, i, j;
      /* the garth: snow drifted to the arcade, thin over the paving, ice where the well overflowed */
      var gx0 = X(4) - 6, gy0 = (ay + 4) * T - 6, gw = 14 * T + 12, gh = 7 * T + 12, wx = X(11), wy = (ay + 7) * T;
      field(R, gx0, gy0, gw, gh, function (px, py) {
        var d = Math.min(px - gx0, py - gy0, gx0 + gw - 1 - px, gy0 + gh - 1 - py) + vn(px, py, 11, 62) * 13 - 9;
        if (d < 0) return null;
        var q = Math.hypot((px - wx) * 0.72, py - wy - 3) + vn(px, py, 14, 63) * 22 - 11;
        if (q < 44) return null;
        if (q < 47) return SNOW[4]; if (q < 50) return SNOW[3];
        if (d < 2) return SNOW[4]; if (d < 3.5) return SNOW[1];
        var h = vn(px, py * 1.7, 26, 64), h2 = vn(px, (py - 2) * 1.7, 26, 64);
        if (h > 0.62 && h2 <= 0.62) return SNOW[4];
        if (h > 0.62) return SNOW[3];
        if (h2 > 0.62) return SNOW[1];
        return SNOW[2];
      });
      ice(R, X(11) - 74, wy - 54, 148, 112, wx, wy);
      /* one pair of feet, from the west arch round the well */
      var steps = [[70, 100], [78, 96], [85, 101], [93, 98], [100, 104], [107, 108], [115, 111], [123, 116]];
      for (i = 0; i < steps.length; i++) { R(ax * T + steps[i][0], ay * T + steps[i][1], 3, 2, SNOW[0]); R(ax * T + steps[i][0], ay * T + steps[i][1] + 2, 3, 1, SNOW[4]); }
      /* the grille: the ash court's fire behind iron */
      var GX = X(9), GW = 64, GY = B - 25;
      R(GX - 5, GY - 3, GW + 10, 25, COLD[5]); R(GX - 4, GY - 2, GW + 9, 24, COLD[3]); R(GX - 5, GY - 4, GW + 10, 1, COLD[6]);
      for (i = -5; i < GW + 5; i += 8) R(GX + i, GY - 3, 1, 3, COLD[1]);
      R(GX, GY, GW, 21, '#1E0C10');
      for (i = 0; i < GW; i += 2) { j = 4 + Math.round(vn(i, 3, 7, 65) * 13); R(GX + i, GY + 21 - j, 2, j, '#6A2018'); R(GX + i, GY + 21 - (j * 0.55 | 0), 2, j * 0.55 | 0, '#B0401C'); if (j > 11) R(GX + i, GY + 18, 2, 3, '#F08030'); }
      for (i = 3; i < GW; i += 6) { R(GX + i, GY, 2, 21, IRON[1]); R(GX + i, GY, 1, 21, IRON[3]); }
      for (j = 5; j < 20; j += 7) { R(GX, GY + j, GW, 2, IRON[1]); R(GX, GY + j, GW, 1, IRON[3]); }
      R(GX - 5, GY + 21, GW + 10, 1, SNOW[4]); R(GX - 5, GY + 22, GW + 10, 2, COLD[4]); R(GX - 4, GY + 24, GW + 9, 1, COLD[1]);
      [1.5, 5, 8, 14, 17, 20.5].forEach(function (t) { pilaster(R, g, X(t), B, COLD); });
      icicles(R, X(1), X(8) + 8, B - 27); icicles(R, X(13) + 8, X(21), B - 27);
      snowBank(R, X(1), B, 44); snowBank(R, X(17), B, 60); snowBank(R, X(1), (ay + 13) * T - 7, 70); snowBank(R, X(15), (ay + 13) * T - 6, 88);
      well(R, g, wx, wy);
    },
    b5_two: function (R, g, ax, ay, room, at) {
      var X = function (t) { return (ax + t) * T; }, B = (ay + 2) * T, x, y, i;
      lancet(R, X(4) + 8, B, 12, 18, STONE, GLASS.amber); lancet(R, X(17) + 8, B, 12, 18, STONE, GLASS.amber);
      moonPatch(g, X(4) + 10, B + 2, 14, 12, 0.3, ['#F0D8A8', '#C8D0F0'], 0.22); moonPatch(g, X(17) + 10, B + 2, 14, 12, 0.3, ['#F0D8A8', '#C8D0F0'], 0.22);
      shelfFace(R, X(6), B - 29, 62, 30, 3); shelfFace(R, X(12) + 2, B - 29, 62, 30, 3);
      shelfFace(R, X(2) - 6, B - 29, 26, 30, 3); shelfFace(R, X(19) - 2, B - 29, 30, 30, 3);
      ink(g, X(6), B + 1, 62, 2, '#0A0612', 0.5); ink(g, X(12) + 2, B + 1, 62, 2, '#0A0612', 0.5);
      ladder(R, g, X(7) + 9, B - 32, B + 5); ladder(R, g, X(14), B - 32, B + 5);
      rug(R, g, X(8) + 2, (ay + 6) * T + 7, 92, 48, PLUM, ['#190F22', '#2C1A3A', '#4C3660', '#6A4E78', '#8C7088', '#B4A08C']);
      presses(R, g, ax, ay, ax + 21, ay + 13, at);
      crate(R, g, X(1), (ay + 6) * T, 14, 12);
      R(X(1) + 2, (ay + 6) * T - 4, 9, 3, '#5E2E34'); R(X(1) + 2, (ay + 6) * T - 4, 9, 1, '#8A4A48'); R(X(1) + 3, (ay + 6) * T - 1, 9, 2, '#2E4264');
      cobweb(R, g, X(21), B, true);
    },
    b6_dark: function (R, g, ax, ay, room, at) {
      var X = function (t) { return (ax + t) * T; }, B = (ay + 2) * T, x, y;
      [[2.5, 1], [4, 2], [5.5, 1], [7, 0], [8.5, 1], [13.5, 2], [15, 1], [16.5, 1], [18, 0], [19.5, 1]].forEach(function (n) { niche(R, g, X(n[0]), B, CRYPT, n[1]); });
      for (x = 1.8; x < 21; x += 3) if (x < 9 || x > 12.5) R(X(x), B - 26, 1, 20, CRYPT[2]);
      ledger(R, X(7), (ay + 3) * T, 0); ledger(R, X(13), (ay + 3) * T, 1); ledger(R, X(14), (ay + 10) * T, 2); ledger(R, X(6), (ay + 7) * T, 1);
      for (y = ay; y <= ay + 13; y++) for (x = ax; x <= ax + 21; x++) if (at(x, y) === 'A' && at(x, y - 1) !== 'A') coffin(R, g, x * T, y * T);
      crack(R, X(8), (ay + 9) * T, 44, 31, CRYPT[0], CRYPT[4]); crack(R, X(15), (ay + 6) * T, 30, 33, CRYPT[0], CRYPT[4]);
      /* seep: a shallow black pool under the drip, and moss that likes it */
      field(R, X(1), (ay + 6) * T, 52, 34, function (px, py) { var q = Math.hypot((px - X(1) - 22) * 0.62, py - (ay + 7) * T) + vn(px, py, 9, 66) * 12; return q < 14 ? (vn(px, py * 3, 12, 67) > 0.68 ? '#4A6678' : '#22303E') : q < 15.5 ? '#6E8288' : q < 19 && vn(px, py, 5, 68) > 0.55 ? '#40543E' : null; });
      cobweb(R, g, X(1), B, false); cobweb(R, g, X(21), B, true); cobweb(R, g, X(12) + 14, B, false);
    },
    b7_altar: function (R, g, ax, ay) {
      var X = function (t) { return (ax + t) * T; }, B = (ay + 2) * T, cx = X(21) + 8, cy = (ay + 8) * T, i;
      /* the ring round the altar: ash in drifts, scorched flags inside it, never swept */
      field(R, cx - 78, cy - 54, 156, 112, function (px, py) {
        var q = Math.hypot((px - cx) * 0.7, py - cy) + vn(px, py, 10, 69) * 9 - 4.5;
        if (q > 38 && q < 45) return vn(px, py, 6, 70) > 0.72 ? null : q < 40 ? '#6E7894' : q < 43 ? '#58607C' : '#444A64';
        if (q > 45 && q < 50) return vn(px, py, 7, 71) > 0.62 ? '#4A506A' : null;
        if (q > 34 && q < 38) return vn(px, py, 5, 72) > 0.42 ? '#241C2C' : null;
        return null;
      });
      lancet(R, X(13) + 8, B, 14, 19, ASH, GLASS.blood); lancet(R, X(29) + 8, B, 14, 19, ASH, GLASS.blood);
      moonPatch(g, X(13) + 12, B + 9, 18, 47, 0.32, ['#D87868', '#B85468', '#D89868'], 0.42); moonPatch(g, X(29) + 12, B + 9, 18, 47, 0.32, ['#D87868', '#B85468', '#D89868'], 0.42);
      cloth(R, g, X(17) - 4, B - 28, 16, 32, WINE, GOLD, true); cloth(R, g, X(25) + 4, B - 28, 16, 32, WINE, GOLD, true);
      cloth(R, g, X(2), B - 28, 14, 28, PLUM, GOLD, false); cloth(R, g, X(41) - 6, B - 28, 14, 28, PLUM, GOLD, false);
      [6, 9, 11.5, 15.7, 27.3, 31.5, 34, 37, 40].forEach(function (t) { pilaster(R, g, X(t), B, ASH); });
      arrowSlit(R, X(10) + 4, B, ASH); arrowSlit(R, X(33) - 4, B, ASH);
      crack(R, X(8), cy + 30, 46, 41, ASH[1], ASH[4]); crack(R, X(30), cy + 4, 44, 44, ASH[1], ASH[4]); crack(R, X(26), cy + 44, 30, 47, ASH[1], ASH[4]); crack(R, X(6), cy - 60, 24, 49, ASH[1], ASH[4]);
      plinth(R, g, X(20), (ay + 7) * T);
      cobweb(R, g, X(1), B, false); cobweb(R, g, X(43), B, true);
    },
    b8_hall: function (R, g, ax, ay, room, at) {
      var B = 6 * T, W0 = T, W1 = 28 * T, CX = 14.5 * T, H = room.h * T, i, y;
      /* graves let into the side aisles, and cold window light lying across the pews */
      for (y = 40; y > 9; y -= 5) { ledger(R, W0 + 1, (y - 2) * T, y); ledger(R, W1 - 17, (y - 4) * T, y + 1); }
      for (y = 37; y > 8; y -= 6) {
        moonPatch(g, 3 * T, (y - 2) * T, 26, 78, 0.55, ['#6C5CB0', '#5A6CB8', '#7A5CA8'], 0.2);
        moonPatch(g, 26 * T, (y - 2) * T, 26, 78, -0.55, ['#6C5CB0', '#5A6CB8', '#7A5CA8'], 0.2);
      }
      /* the further north, the more of it has burnt: soot in held steps, then ash, then the carpet itself */
      for (y = B; y < 26 * T; y += 4) ink(g, W0, y, W1 - W0, 4, '#07050B', Math.ceil((1 - (y - B) / (20 * T)) * 9) / 9 * 0.62);
      field(R, W0, B, W1 - W0, 17 * T, function (px, py) {
        var k = 1 - (py - B) / (17 * T), n = vn(px, py * 1.5, 19, 301) * 0.7 + vn(px, py * 1.5, 6, 302) * 0.3, rug = Math.abs(px - CX) < 24;
        if (rug) { var h = n + k * 0.36; return h > 0.93 ? '#120C14' : h > 0.9 ? '#0A070C' : h > 0.885 ? (hash(px >> 1, py >> 1, 304) < 0.14 ? '#7A2018' : '#3A1218') : h > 0.86 ? '#260C14' : null; }
        return n + k * 0.2 > 0.92 ? '#332C3A' : null;
      });
      crack(R, 9 * T, 25 * T, 40, 51, GRAVE[0], GRAVE[4]); crack(R, 19 * T, 34 * T, 34, 52, GRAVE[0], GRAVE[4]); crack(R, 10 * T, 13 * T, 52, 54, GRAVE[0], '#4A1818'); crack(R, 18 * T, 9 * T, 44, 57, GRAVE[0], '#4A1818');
      /* the north front: six rows of wall, blind lancets between buttresses, all of it running up out of the light */
      masonry(R, g, W0, W1, B, GRAVE, B - 80);
      for (i = -1; i < 2; i += 2) {
        [58, 98, 138, 178].forEach(function (d, k) {
          lancet(R, CX + i * d, B, 20, k ? 52 - k * 4 : 46, GRAVE, GLASS.ember);
          buttress(R, g, CX + i * (d + 20), B, 74);
        });
        cloth(R, g, CX + i * 78 - 8, B - 84, 16, 58, WINE, GOLD, true);
        cobweb(R, g, CX + i * 215, B - 60, i > 0);
      }
      buttress(R, g, CX - 37, B, 88); buttress(R, g, CX + 37, B, 88);
      /* the gable over the doors, and the stone of the rose (the glass is the `rose` prop) */
      field(R, CX - 32, 0, 64, B - 44, function (px, py) {
        var dx = px - CX + 0.5, dy = py - 25.5, q = Math.hypot(dx, dy), t = Math.abs(dx) * 0.9 - py + 2;
        if (q < 21) return '#08060C';
        if (q < 25) { var joint = ((Math.atan2(dy, dx) / Math.PI + 1) * 10) % 1 < 0.14; return joint ? GRAVE[1] : q > 24 ? GRAVE[1] : dy - dx < -4 ? GRAVE[6] : dy - dx < 12 ? GRAVE[5] : GRAVE[3]; }
        return t > 0 && t < 26 ? null : q < 26.5 ? GRAVE[0] : ((px + (py >> 3 & 1) * 6) % 13 === 0 || py % 8 === 0) ? GRAVE[1] : GRAVE[3];
      });
      ink(g, W0, 0, W1 - W0, 14, '#07050B', 0.6); ink(g, W0, 14, W1 - W0, 14, '#07050B', 0.4); ink(g, W0, 28, W1 - W0, 14, '#07050B', 0.2);
      /* a hundred years of wax down both jambs */
      for (i = -1; i < 2; i += 2) for (y = 0; y < 5; y++) candle(R, CX + i * (47 + y * 4) - 1, B - 1 + (y & 1), 3 + ((hash(y, i, 303) * 5) | 0), 2);
    }
  };
  function presses(R, g, ax, ay, x1, y1, at) {
    var x, y, i;
    /* the free-standing presses: dusty tops, two shelves of spines, a brass label */
    for (y = ay; y <= y1; y++) for (x = ax; x <= x1; x++) {
      if (at(x, y) !== '+' || at(x - 1, y) === '+') continue;
      var n = 0; while (at(x + n, y) === '+') n++;
      var PX = x * T - 1, PY = y * T, pw = n * T + 2;
      R(PX, PY - 9, pw, 9, EBON[4]); R(PX, PY - 9, pw, 1, EBON[6]); R(PX, PY - 8, 1, 7, EBON[5]); R(PX + pw - 1, PY - 8, 1, 7, EBON[2]);
      for (i = 1; i < n; i++) if (i % 2 === 0) { R(PX + i * T, PY - 8, 1, 7, EBON[2]); R(PX + i * T + 1, PY - 8, 1, 7, EBON[5]); }
      for (i = 0; i < 3; i++) { var bx = PX + 5 + ((hash(x, y, 90 + i) * (pw - 18)) | 0), c = BOOKS[(hash(x, y, 95 + i) * 8) | 0]; R(bx + 1, PY - 2, 8, 1, EBON[2]); R(bx, PY - 7, 8, 4, c[0]); R(bx, PY - 7, 8, 1, c[1]); R(bx + 1, PY - 3, 7, 1, '#CDBF9C'); }
      shelfFace(R, PX, PY - 1, pw, 17, 2);
      ink(g, PX + 1, PY + 16, pw, 2, '#0A0612', 0.5);
    }
  }
  function wainscot(R, X0, X1, B) {
    R(X0, B - 13, X1 - X0, 13, OAK[2]); R(X0, B - 14, X1 - X0, 1, OAK[6]); R(X0, B - 13, X1 - X0, 1, OAK[4]); R(X0, B - 12, X1 - X0, 1, OAK[1]);
    for (var x = X0; x < X1; x += 12) { R(x, B - 11, 11, 9, OAK[4]); R(x, B - 11, 11, 1, OAK[5]); R(x, B - 11, 1, 9, OAK[5]); R(x + 2, B - 9, 7, 5, OAK[3]); R(x + 2, B - 9, 7, 1, OAK[1]); R(x + 2, B - 4, 7, 1, OAK[5]); }
    R(X0, B - 2, X1 - X0, 1, OAK[5]); R(X0, B - 1, X1 - X0, 1, OAK[1]);
  }
  function ice(R, x0, y0, w, h, wx, wy) {
    /* thick ice: pale rind, a clear shelf, deep water-green under it */
    function q(px, py) { return Math.hypot((px - wx) * 0.72, py - wy - 3) + vn(px, py, 14, 63) * 22 - 11; }
    field(R, x0, y0, w, h, function (px, py) {
      var d = q(px, py);
      if (d >= 44) return null;
      if (d > 42.5) return ICE[5]; if (d > 40.5) return ICE[2];
      var deep = vn(px, py * 1.3, 17, 73), glint = (px + py * 2 + ((vn(px, py, 20, 74) * 12) | 0)) % 46;
      if (glint < 3 && deep > 0.35) return ICE[4];
      return deep > 0.66 ? ICE[1] : deep > 0.4 ? ICE[2] : ICE[3];
    });
    /* fractures run out from the well and branch */
    for (var k = 0; k < 7; k++) {
      var a = k * 0.9 + 0.35, x = wx + Math.cos(a) * 17, y = wy + Math.sin(a) * 15, n = 16 + hash(k, 1, 75) * 16;
      for (var i = 0; i < n; i++) {
        if (q(Math.round(x), Math.round(y)) > 41) break;
        R(Math.round(x), Math.round(y), 1, 1, ICE[5]); R(Math.round(x), Math.round(y) + 1, 1, 1, ICE[0]);
        a += (hash(k, i, 76) - 0.5) * 0.9; x += Math.cos(a); y += Math.sin(a) * 0.8;
        if (i === 8) for (var b = 0; b < 8; b++) { var bx = Math.round(x + Math.cos(a + 0.9) * b), by = Math.round(y + Math.sin(a + 0.9) * b * 0.8); if (q(bx, by) < 41) R(bx, by, 1, 1, ICE[4]); }
      }
    }
    /* two leaves and a coin, under it */
    R(wx - 34, wy + 12, 3, 2, '#7A5A44'); R(wx - 35, wy + 13, 2, 2, '#7A5A44'); R(wx + 33, wy - 14, 3, 2, '#6A4A48'); R(wx + 27, wy + 22, 2, 2, '#A89458');
  }
  function well(R, g, cx, cy) {
    var i, a, p = COLD;
    ink(g, cx - 18, cy + 14, 36, 5, '#0A0612', 0.32);
    /* the drum of the wellhead, coursed */
    field(R, cx - 18, cy - 16, 36, 34, function (px, py) {
      var x = px - cx + 0.5, y = py - cy, top = Math.hypot(x, (y + 4) * 1.35), side = y > -4 && Math.abs(x) < 17.5 && y < 6 + Math.sqrt(Math.max(0, 1 - (x / 17.5) * (x / 17.5))) * 9;
      if (top < 10) return y < -8 ? ICE[1] : (px + py) % 11 < 2 ? ICE[5] : ICE[3];
      if (top < 11.5) return p[1];
      if (top < 17.5) return ((Math.atan2(y + 4, x) * 3.2 + 20) % 1) < 0.1 ? p[2] : top > 16.4 ? p[6] : p[5];
      if (!side) return null;
      var c = y - 6 - Math.sqrt(Math.max(0, 1 - (x / 17.5) * (x / 17.5))) * 9;   /* 0 at the ground */
      if (c > -1.5) return p[1];
      var row = Math.floor(-c / 5), joint = ((x + 40 + (row & 1) * 4) | 0) % 9 === 0;
      return joint || ((-c) % 5) < 1 ? p[1] : x < -9 ? p[5] : x < 6 ? p[4] : p[3];
    });
    R(cx - 13, cy - 15, 9, 2, SNOW[4]); R(cx - 16, cy - 9, 4, 5, SNOW[4]); R(cx + 9, cy - 13, 5, 2, SNOW[3]);
    /* the winch, its rope frozen stiff */
    for (i = 0; i < 2; i++) { a = cx + (i ? 13 : -16); R(a, cy - 30, 3, 28, OAK[4]); R(a, cy - 30, 1, 28, OAK[6]); R(a + 2, cy - 30, 1, 28, OAK[2]); }
    R(cx - 18, cy - 33, 36, 3, OAK[4]); R(cx - 18, cy - 34, 36, 1, SNOW[4]); R(cx - 15, cy - 35, 20, 1, SNOW[3]); R(cx - 18, cy - 31, 36, 1, OAK[1]);
    R(cx - 13, cy - 25, 26, 4, OAK[3]); R(cx - 13, cy - 25, 26, 1, OAK[5]); R(cx - 4, cy - 26, 9, 6, '#A89474'); for (i = 0; i < 9; i += 2) R(cx - 4 + i, cy - 26, 1, 6, '#6E5C48');
    R(cx, cy - 20, 1, 9, '#A89474'); R(cx - 3, cy - 12, 7, 6, OAK[4]); R(cx - 3, cy - 12, 7, 1, IRON[5]); R(cx - 3, cy - 12, 1, 6, OAK[6]); R(cx - 3, cy - 8, 7, 1, IRON[3]);
  }
  function snowBank(R, X, Y, w) {
    /* wind-packed against a wall */
    field(R, X, Y, w, 9, function (px, py) {
      var a = (px - X) / w, h = Math.round((1 - a * a) * 5 + vn(px, 3, 8, 77) * 3.5), y = py - Y;
      return y > h ? null : y === h ? SNOW[0] : y === h - 1 ? SNOW[1] : y < 2 ? SNOW[4] : SNOW[3];
    });
  }
  function plinth(R, g, X, Y) {
    /* the altar's block: two worn steps and a carved front */
    var p = ASH, i;
    ink(g, X - 2, Y + 32, 54, 3, '#0A0612', 0.45);
    R(X - 2, Y - 2, 52, 34, p[1]); R(X - 1, Y - 2, 50, 26, p[4]); R(X - 1, Y - 2, 50, 1, p[6]); R(X - 1, Y - 2, 1, 26, p[5]); R(X + 48, Y - 1, 1, 25, p[2]);
    /* the top: a cut border, a moon ring round the foot of the bowl, a runnel to each corner */
    R(X + 2, Y + 1, 44, 1, p[2]); R(X + 2, Y + 20, 44, 1, p[2]); R(X + 2, Y + 21, 44, 1, p[5]); R(X + 2, Y + 1, 1, 20, p[2]); R(X + 45, Y + 1, 1, 20, p[2]);
    field(R, X + 3, Y + 2, 42, 18, function (px, py) {
      var a = Math.abs(px - X - 23.5), b = Math.abs(py - Y - 10.5), q = Math.hypot(a * 0.62, b);
      return q > 7 && q < 8 ? p[2] : q >= 8 && q < 8.8 ? p[5] : q > 9 && Math.abs(a - 12 - (b - 5) * 1.4) < 0.8 ? p[2] : null;
    });
    R(X - 1, Y + 24, 50, 1, p[6]); R(X - 1, Y + 25, 50, 6, p[3]); R(X - 1, Y + 25, 1, 6, p[4]);
    for (i = 0; i < 6; i++) { R(X + 3 + i * 8, Y + 26, 5, 4, p[2]); R(X + 3 + i * 8, Y + 26, 5, 1, p[1]); R(X + 5 + i * 8, Y + 27, 1, 2, p[5]); R(X + 4 + i * 8, Y + 28, 3, 1, p[5]); }
    R(X - 2, Y + 30, 52, 1, p[4]); R(X - 2, Y + 31, 52, 1, p[1]);
  }

  /* ── the room painter ────────────────────────────────────────────── */
  function paintCastle(R, g, room) {
    var grid = room.grid, wd = room.w, ht = room.h, x, y, i;
    function at(xx, yy) { return yy < 0 || yy >= ht || xx < 0 || xx >= grid[yy].length ? '#' : grid[yy].charAt(xx); }
    function areaOf(xx, yy) { return areaHit(room, xx, yy).id; }
    var dais = '_Dd';
    layFlags(R, wd, ht, function (xx, yy) {
      var ch = at(xx, yy);
      if (isWall(ch) || ch === 'L') return null;
      if (dais.indexOf(ch) > 0) return 'dais';
      return AREA_FLOOR[areaOf(xx, yy)] || 'court';
    }, function (px, py) {
      var xx = px >> 4, yy = py >> 4, a = areaHit(room, xx, yy), rs = ROUTE[a.id] || [], best = 999;
      for (var k = 0; k < rs.length; k++) best = Math.min(best, segDist(px - a.x0 * T, py - a.y0 * T, rs[k]));
      best += (hash(px, py, 7) - 0.5) * 14;
      if (best < 22) return 2;
      return isWall(at((px - 13) >> 4, yy)) || isWall(at((px + 13) >> 4, yy)) || isWall(at(xx, (py + 12) >> 4)) || (best > 60 && hash(px, py, 8) < 0.16) ? 0 : 1;
    });
    /* the wooden and the brick room */
    (room.areas || []).forEach(function (a) {
      var f = AREA_FLOOR[a.id];
      if (f !== 'wood' && f !== 'brick') return;
      var x0 = a.x0, x1 = a.x1 + 1, y0 = a.y0, y1 = a.y1 + 1;
      (f === 'wood' ? boards : herringbone)(R, x0 * T, y0 * T, (x1 - x0) * T, (y1 - y0) * T);
    });
    /* the dais: a kerb, then two steps down the front */
    for (y = 0; y < ht; y++) for (x = 0; x < wd; x++) {
      var ch = at(x, y), X = x * T, Y = y * T;
      if (ch !== 'D' && ch !== 'd') continue;
      field(R, X, Y, T, T, function (px, py) {
        var d = edgeDist(at, dais + '#', x, y, px & 15, py & 15);
        return d === 0 ? '#9C92A6' : d === 1 ? '#4E465C' : null;
      });
      if (ch === 'd') {
        R(X, Y + 3, T, 1, '#A69CB0'); R(X, Y + 4, T, 1, '#80768E'); R(X, Y + 5, T, 3, '#4E465E'); R(X, Y + 8, T, 1, '#968CA2'); R(X, Y + 9, T, 2, '#746A82'); R(X, Y + 11, T, 4, '#443C54'); R(X, Y + 15, T, 1, '#1E1828');
        R(X + ((hash(x, y, 33) * 12) | 0), Y + 4, 1, 4, '#3A3248'); R(X + ((hash(x, y, 34) * 12) | 0), Y + 9, 1, 6, '#362E44');
        ink(g, X, Y + T, T, 2, '#0A0612', 0.4);
        if (at(x - 1, y) === '.') R(X, Y + 3, 1, 12, '#A69CB0');
      }
    }
    carpets(R, g, room, at);
    for (y = 0; y < ht; y++) for (x = 0; x < wd; x++) if (at(x, y) === '_' && hash(x, y, 35) < 0.09) {
      if (at(x, y - 1) === '_' && at(x, y + 1) === '_' && at(x - 1, y) === '_' && at(x + 1, y) === '_') ruck(g, x * T - 4, y * T + 5, 22, false);
    }
    /* side walls leave a line of dirt and shade on the floor they stand on */
    for (y = 0; y < ht; y++) for (x = 0; x < wd; x++) {
      if (isWall(at(x, y))) continue;
      if (isWall(at(x - 1, y))) { ink(g, x * T, y * T, 1, T, '#0A0612', 0.5); ink(g, x * T + 1, y * T, 2, T, '#0A0612', 0.22); }
      if (isWall(at(x + 1, y))) ink(g, x * T + 14, y * T, 2, T, '#0A0612', 0.3);
    }
    caps(R, room, at);
    /* faces, one run at a time */
    for (y = 0; y < ht - 1; y++) for (x = 0; x < wd; x++) {
      if (!faceAt(at, x, y) || faceAt(at, x - 1, y)) continue;
      i = x; while (faceAt(at, i + 1, y)) i++;
      var id = areaOf(x, Math.min(ht - 1, y + 1)), base = (y + 1) * T, p = AREA_WALL[id] || STONE;
      if (!isWall(at(x, y - 1))) { R(x * T, base - 12, (i - x + 1) * T, 12, p[3]); R(x * T, base - 12, (i - x + 1) * T, 1, p[5]); ink(g, x * T, base - 2, (i - x + 1) * T, 2, '#0A0612', 0.5); }
      else {
        masonry(R, g, x * T, (i + 1) * T, base, p, base - 28);
        if (i - x < 3) archway(R, x * T, (i + 1) * T, base, p);
      }
      x = i;
    }
    var as = room.areas && room.areas.length ? room.areas : [{ id: room.id, x0: 0, y0: 0 }];
    for (i = 0; i < as.length; i++) if (DRESS[as[i].id]) DRESS[as[i].id](R, g, as[i].x0, as[i].y0, room, at);
    gatework(R, g, room, areaOf);
  }
  function faceAt(at, x, y) { var b = at(x, y + 1); return isWall(at(x, y)) && !isWall(b); }
  function archway(R, X0, X1, base, p) {
    /* the wall over a way through: long quoins and a keystone, so it reads as an arch from afar */
    var y, cx = (X0 + X1) >> 1;
    R(X0, base - 9, X1 - X0, 8, p[4]); R(X0, base - 9, X1 - X0, 1, p[6]); R(X0, base - 2, X1 - X0, 2, p[1]);
    for (y = X0 + 5; y < X1; y += 8) if (Math.abs(y - cx) > 5) R(y, base - 9, 1, 7, p[2]);
    R(cx - 4, base - 12, 8, 11, p[5]); R(cx - 4, base - 12, 8, 1, p[6]); R(cx + 3, base - 11, 1, 10, p[2]); R(cx - 5, base - 12, 1, 11, p[1]); R(cx + 4, base - 12, 1, 11, p[1]);
    R(cx - 2, base - 8, 3, 1, p[3]); R(cx - 3, base - 7, 1, 2, p[3]); R(cx - 2, base - 5, 3, 1, p[3]);
  }

  /* ── fire ────────────────────────────────────────────────────────── */
  /* a candle flame, 3 px wide, standing on (x, y) screen px */
  function wick(g, x, y, S, now, seed) {
    var f = still() ? 1 : (((now / 110) | 0) + ((seed * 7) | 0)) % 6, h = [6, 7, 6, 5, 6, 7][f], lean = [0, 0, 1, 0, -1, 0][f];
    g.fillStyle = '#F07018'; g.fillRect(x - S, y - (h - 2) * S, 3 * S, (h - 2) * S); g.fillRect(x + lean * S, y - h * S, S, 2 * S);
    g.fillStyle = '#FFC03C'; g.fillRect(x, y - (h - 2) * S, S, (h - 2) * S); g.fillRect(x - S, y - 3 * S, 3 * S, 2 * S);
    g.fillStyle = '#FFF0C8'; g.fillRect(x, y - 3 * S, S, 2 * S);
  }
  /* a bed of flames w x h art px, two px a tongue */
  function blaze(g, x, y, S, w, h, now, seed, pal?) {
    var t = still() ? 3 : (now / 95) | 0, cols = pal || ['#C83A18', '#F47A1C', '#FFC044', '#FFEFC0'], cut = [1, 0.74, 0.46, 0.2];
    for (var c = 0; c < 4; c++) {
      g.fillStyle = cols[c];
      for (var i = 0; i < w; i += 2) {
        var u = (i + 1) / w * 2 - 1, n = 0.45 + 0.35 * hash((i >> 2) + seed, t >> 1, 7) + 0.2 * hash(i + seed, t, 9), hh = Math.round((1 - u * u * 0.8) * h * n * cut[c]);
        if (c === 3 && Math.abs(u) > 0.6) continue;
        if (hh > 0) g.fillRect(x + (i - (w >> 1)) * S, y - hh * S, 2 * S, hh * S);
      }
    }
  }

  /* ── live floor overlays ─────────────────────────────────────────── */
  var ANIM = {
    b8_hall: function (g, o, S, d) {
      naveStep(d);
      if (nave.rose <= 0.03) return;
      /* what the rose lays on the carpet once it is awake */
      var m = sprite('rosecast', 92, 58, 46, 29, function (R) { field(R, -46, -29, 92, 58, function (x, y) { return roseAt(x / 2.2, y / 1.4, ['', '#5A0E16', '#7A141A', '#A01E1C', '#C2301E']); }); });
      g.globalAlpha = nave.rose * 0.42; g.imageSmoothingEnabled = false;
      g.drawImage(m.cv, o.x + (14.5 * T - 46) * S, o.y + (9.5 * T - 29) * S, m.w * S, m.h * S); g.globalAlpha = 1;
    },
    b_world: function (g, o, S, d) {
      var room = roomOf(d), as = room && room.areas || [], now = d.now, i, a, k;
      for (i = 0; i < as.length; i++) {
        a = as[i];
        var X0 = a.x0 * T, Y0 = a.y0 * T;
        if (o.x + (a.x1 + 1) * T * S < 0 || o.y + (a.y1 + 1) * T * S < 0 || o.x + X0 * S > d.w || o.y + Y0 * S > d.h) continue;
        if (a.id === 'b3_braziers') {
          blaze(g, o.x + (X0 + 11 * T) * S, o.y + (Y0 + 2 * T - 3) * S, S, 46, 19, now, 1);
          for (k = 0; k < 8; k++) if (!still() && hash(k, (now / 700 + k * 0.4) | 0, 5) < 0.45) W(g, o, S, X0 + 9 * T + 4 + k * 7, Y0 + 2 * T + 2 + ((hash(k, 3, 6) * 7) | 0), 3, 2, '#FFA040');
        } else if (a.id === 'b4_ice') {
          blaze(g, o.x + (X0 + 11 * T) * S, o.y + (Y0 + 2 * T - 5) * S, S, 34, 11, now, 5);
          for (k = 3; k < 64; k += 6) W(g, o, S, X0 + 9 * T + k, Y0 + 2 * T - 25, 2, 21, IRON[1]);
        } else if (a.id === 'b6_dark' && !still()) {
          /* the drip that made the pool */
          var t = (now % 2600) / 2600, px = X0 + 38, py = Y0 + 7 * T;
          if (t < 0.22) W(g, o, S, px, Math.round(py - 60 + 60 * t / 0.22), 1, 3, '#9CC0D4');
          else if (t < 0.6) { k = Math.floor((t - 0.22) / 0.38 * 4) + 1; W(g, o, S, px - k * 2, py, k * 4, 1, '#7C9CB0'); W(g, o, S, px - k, py - k + 1, k * 2, 1, '#5C7A8E'); W(g, o, S, px - k, py + k - 1, k * 2, 1, '#5C7A8E'); }
        } else if (a.id === 'b7_altar') {
          /* the ring still smoulders in places */
          for (k = 0; k < 14; k++) {
            var an = k / 14 * Math.PI * 2 + hash(k, 1, 8), on = still() || hash(k, (now / 480 + k * 0.37) | 0, 10) > 0.45;
            if (on) { W(g, o, S, Math.round(X0 + 21.5 * T + Math.cos(an) * 58), Math.round(Y0 + 8 * T + Math.sin(an) * 41), 2, 1, '#F06828'); W(g, o, S, Math.round(X0 + 21.5 * T + Math.cos(an) * 58) + 1, Math.round(Y0 + 8 * T + Math.sin(an) * 41) + 1, 2, 1, '#A83420'); }
          }
        }
      }
    }
  };

  var MASS = 24;
  KK.kind('castlefloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var c = A.roomPaint(room, paintCastle);
      var o = A.drawPaint(g, e, d, c), S = d.S;
      if (room.id === 'b8_hall') {   /* narrower than the screen: the masonry goes on to both sides */
        var m = sprite('hallmass', MASS * T, room.h * T, 0, 0, function (R) { for (var y = 0; y < room.h; y++) for (var x = 0; x < MASS; x++) setts(R, x * T, y * T); });
        g.imageSmoothingEnabled = false;
        g.drawImage(m.cv, o.x - m.w * S, o.y, m.w * S, m.h * S); g.drawImage(m.cv, o.x + room.w * T * S, o.y, m.w * S, m.h * S);
      }
      var an = ANIM[room.id];
      if (an) an(g, o, d.S, d);
    },
    drawPixi: function (root, e, d) {
      KK.all.castlefloor.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    }
  });

  /* ── castle props ────────────────────────────────────────────────── */
  var PART_RAMP = { b4_ice: COLD, b6_dark: CRYPT, b7_altar: ASH, b2_blocks: COLD };
  function candle(R, x, y, h, w) {
    /* wax stick, its foot at y */
    R(x, y - h, w, h, WAX[3]); R(x, y - h, 1, h, WAX[4]); R(x + w - 1, y - h + 1, 1, h - 1, WAX[2]); R(x, y - h, w, 1, WAX[4]);
  }
  /* half a knight, sword point-down */
  var KNIGHT = [
    '..........oS',
    '.........oSs',
    '.......ooSss',
    '......oSSsss',
    '.....oSSssss',
    '.....oSsssss',
    '.....oXXXXXX',
    '.....osssXsX',
    '.....osssXsX',
    '......ossssx',
    '..ooooossssx',
    '.oSSSooxxxxx',
    'oSSsssoSSsss',
    'oSssssoSSsss',
    'oSsssxoSssss',
    'osssxxoSssss',
    '.oxxxooSssss',
    '.oSsxooSsssx',
    '.oSsxooxxxxx',
    '.oSsxooSSSoo',
    '.osssooSSoWW',
    '..osssSSSoWw',
    '...osssssowW'];
  var SKIRT = [
    '....oxxxxoWw',
    '....oSSsxoWw',
    '....oSssxoWw',
    '....oSssxoWw',
    '...oSSssxoWw',
    '...oSsssxoWw',
    '...oSsssxoWw',
    '...oSssxxoWw',
    '..oSSssxxoWw',
    '..oSsssxxooW',
    '..oSsssxxxow',
    '..oxxxxxxxoo',
    '...ooooooooo'];
  var GREAVES = [
    '..oo.oSSssxo',
    '.....oSSssxo',
    '.....oSsssxo',
    '.....oSssxo.',
    '.....oSssxo.',
    '....oSSSsxo.',
    '....oSSssxo.',
    '.....oSsxo..',
    '.....oSsxo..',
    '.....oSsxo..',
    '....oSSsxo..',
    '...oSSssxo..',
    '...ooooooo..'];
  function manPal(p, n) { return { o: p[0], X: p[0], x: p[Math.max(1, 2 - n)], s: p[3 - n], S: p[5 - n], W: p[6 - n], w: p[4 - n] }; }
  function knight(R, g, p, y) { var a = manPal(p, 0), b = manPal(p, 1); halves(R, KNIGHT, a, b, 0, y); halves(R, SKIRT, a, b, 0, y + KNIGHT.length); }
  /* half a high-backed throne */
  var THRONE = [
    '............oG',
    '...........oGg',
    '...........ogG',
    '............og',
    '..oo.......oGg',
    '.oGgo.....oGgg',
    '.oggo....oGggd',
    '..og....oGggdd',
    '.oGgo..oGggdwv',
    '.oggo.oGggdwvv',
    '.oggooGggdwvVV',
    '.oGgGGggdwvVVV',
    '.ogggggdwvVVVv',
    '.oGgddddwVVVvv',
    '.ogKdwwvVVVvvw',
    '.ogKdwvVVVvvvv',
    '.ogKdwvVVvvvVV',
    '.ogKdwvVvvvVVV',
    '.ogKdwvvvvVVVv',
    '.ogKdwvvwvVVvv',
    '.ogKdwvVvvVvvw',
    '.ogKdwVVVvvvvv',
    '.ogKdwVVVVvvvv',
    '.ogKdwvVVVvvvV',
    'oGGggodvVVvvVV',
    'oGgggodwvvvvVV',
    'oGggdodwwwwwww',
    '.okKkoCCCCCCCC',
    '.okKkocVVVVVVV',
    '.okKkocVVVVVVV',
    '.okKkocvvvvvvv',
    '.okKkoGGGGGGGG',
    '.okKkodgdgdgdg',
    '.okKkodddddddd',
    '.okKkokKKkKKKk',
    '.okKkokKkkKkkk',
    '.okKkokKkkKkkk',
    '.okKkokkkkkkkk',
    'oGggdoGGGGGGGG',
    'oggddodddddddd',
    'oooooooooooooo'];
  function thronePal(v, gd, n) {
    function c(p, k) { return p[Math.max(0, k - n)]; }
    return { o: '#120A16', G: c(gd, 6), g: c(gd, 4), d: c(gd, 2), V: c(v, 5), v: c(v, 4), w: c(v, 2), C: c(v, 6), c: c(v, 3), K: c(OAK, 4), k: c(OAK, 2) };
  }
  function sconceOn(e, d) {
    /* a sconce hidden by the pillar in front of it is bolted to the pillar instead */
    var room = roomOf(d), es = room && room.entities || [];
    for (var i = 0; i < es.length; i++) if (es[i].v === 'sconce' && es[i].x === e.x && (es[i].y === e.y || es[i].y === e.y - 1)) return true;
    return false;
  }
  /* what holds a sconce up where it stands: 'wall', 'post' (open floor), 'pillar' or nothing at all */
  function mountOf(e, d) {
    if (e.mount) return e.mount;
    var room = roomOf(d), g = room && room.grid;
    if (!g) return 'wall';
    function ch(y) { return y < g.length ? g[y].charAt(e.x) : '#'; }
    var here = ch(e.y);
    e.drop = 0;
    if (here === '|' || (here === '#' && ch(e.y + 1) === '|')) return e.mount = 'pillar';
    if (here !== '#') return e.mount = 'post';
    if (ch(e.y + 1) !== '#') return e.mount = 'wall';
    if (e.y + 2 < g.length && ch(e.y + 2) !== '#') { e.drop = T; return e.mount = 'wall'; }
    return e.mount = 'none';
  }
  /* what the dodge rooms and the ramparts borrow: the same stone, the same knights */
  NEU.castleKit = { hallEnter: hallEnter, hallAir: function () { return nave.air; }, hallState: function () { return nave; }, wick: wick, blaze: blaze, candle: candle, masonry: masonry, buttress: buttress, GRAVE: GRAVE,
    knight: knight, armour: function (R, y) { var a = manPal(IRON, 0), b = manPal(IRON, 1); halves(R, KNIGHT, a, b, 0, y); halves(R, GREAVES, a, b, 0, y + KNIGHT.length); }, paint: paintCastle, floors: AREA_FLOOR, walls: AREA_WALL, routes: ROUTE, dress: DRESS, glass: GLASS, field: field, ink: ink, crack: crack, cobweb: cobweb, lancet: lancet, pilaster: pilaster, moonPatch: moonPatch, cloth: cloth, niche: niche, coffin: coffin, ledger: ledger, rug: rug, shelfFace: shelfFace, plinth: plinth, arrowSlit: arrowSlit, portrait: portrait, ladder: ladder, presses: presses, vn: vn, turned: turned,
    STONE: STONE, COLD: COLD, SOOT: SOOT, CRYPT: CRYPT, ASH: ASH, OAK: OAK, EBON: EBON, IRON: IRON, GOLD: GOLD, WINE: WINE, PLUM: PLUM, BOOKS: BOOKS };
  var CPROP: any = {
    column: function (e) {
      var part = PART_RAMP[e.part] ? e.part : '', p = PART_RAMP[part] || STONE, cold = part === 'b4_ice';
      return sprite('column' + part + (e.mask ? 'm' : ''), 28, 62, 14, 57, function (R, g) {
        contact(g, -11, 0, 24);
        /* square block, torus and hollow, up to the tile line */
        R(-10, -9, 20, 10, p[0]); R(-9, -9, 18, 9, p[4]); R(-9, -9, 18, 1, p[6]); R(-9, -8, 2, 8, p[5]); R(6, -8, 3, 8, p[2]); R(-9, -2, 18, 2, p[3]); R(-9, -3, 18, 1, p[2]); R(6, -2, 3, 2, p[1]);
        turned(R, 0, -16, [[2, 7], [2, 8], [3, 9]], p); R(-9, -10, 18, 1, p[1]);
        /* three rolls bound by a ring */
        R(-7, -45, 14, 29, p[0]);
        R(-7, -45, 4, 29, p[4]); R(-7, -45, 1, 29, p[5]); R(-6, -45, 1, 29, p[6]); R(-4, -45, 1, 29, p[2]);
        R(-3, -45, 6, 29, p[4]); R(-2, -45, 2, 29, p[5]); R(2, -45, 1, 29, p[2]);
        R(3, -45, 4, 29, p[3]); R(4, -45, 1, 29, p[4]); R(6, -45, 1, 29, p[1]);
        turned(R, 0, -33, [[1, 8, 1], [2, 8], [1, 7, -2]], p);
        R(-2, -24, 3, 1, p[2]); R(0, -23, 2, 1, p[2]); R(4, -39, 1, 3, p[2]);
        /* leaf capital */
        turned(R, 0, -47, [[1, 8], [1, 8, -1]], p);
        R(-8, -51, 16, 4, p[3]); R(-9, -53, 18, 2, p[3]); R(4, -52, 5, 4, p[2]);
        for (var i = -8; i < 8; i += 4) { R(i, -52, 2, 5, p[5]); R(i + 2, -52, 1, 4, p[1]); R(i - (i < 0 ? 1 : 0), -53, 2, 1, p[6]); }
        R(-11, -56, 22, 3, p[4]); R(-11, -56, 22, 1, p[6]); R(-11, -54, 22, 1, p[2]); R(8, -55, 3, 1, p[3]);
        if (cold) { R(-11, -57, 22, 2, SNOW[4]); R(-8, -57, 9, 1, '#E4ECF2'); R(-10, -55, 4, 1, SNOW[3]); R(-11, -54, 1, 4, ICE[5]); R(9, -54, 1, 3, ICE[5]); R(-7, -54, 1, 2, ICE[4]); R(-9, -10, 7, 1, SNOW[4]); R(-9, -11, 4, 1, SNOW[3]); }
        if (e.mask) mask(R, 0, -24, p);
        if (part === 'b6_dark') { R(-9, -5, 4, 2, '#40543E'); R(-7, -16, 3, 3, '#40543E'); R(-7, -14, 2, 5, '#4E6448'); }
        if (part === 'b7_altar') { ink(g, -7, -40, 14, 9, '#120A10', 0.3); ink(g, -5, -44, 8, 4, '#120A10', 0.22); }
      });
    },
    candelabra: function () {
      return sprite('candelabra', 32, 48, 16, 43, function (R, g) {
        var p = IRON, i, s;
        contact(g, -8, 0, 16);
        /* clawed tripod, knopped stem */
        R(-8, -2, 5, 2, p[0]); R(-7, -3, 4, 2, p[4]); R(-7, -3, 4, 1, p[5]); R(3, -2, 5, 2, p[0]); R(3, -3, 4, 2, p[3]); R(-4, -5, 8, 3, p[1]); R(-3, -5, 3, 2, p[4]); R(-1, -1, 2, 2, p[3]);
        turned(R, 0, -24, [[2, 1], [1, 2], [2, 3], [1, 2], [7, 1], [1, 2, 1], [1, 2], [4, 1], [1, 3]], p);
        R(-1, -24, 1, 18, p[5]); R(0, -24, 1, 18, p[3]);
        for (s = -1; s < 2; s += 2) {
          var c = s < 0 ? p[4] : p[3], D = function (x, y, w, h) { R(s < 0 ? -x - w : x, y, w, h, c); };
          D(1, -17, 4, 2); D(5, -18, 3, 2); D(8, -20, 2, 3); D(10, -25, 1, 6); D(9, -23, 2, 3);
          D(1, -22, 3, 1); D(4, -24, 1, 2); D(5, -27, 1, 4);
        }
        [-10, -5, 0, 5, 10].forEach(function (x, k) {
          var y = [-26, -28, -26, -28, -26][k];
          R(x - 2, y, 5, 1, p[5]); R(x - 1, y + 1, 3, 1, p[2]);
          candle(R, x - 1, y, [6, 5, 9, 6, 4][k], 3);
          if (k & 1) { R(x - 2, y - 1, 1, 2, WAX[3]); R(x + 1, y + 1, 1, 2, WAX[2]); }
        });
        for (i = 0; i < 2; i++) R(-10 + i * 20, -23, 1, 2, WAX[3]);
      });
    },
    sconce: function (e, d) {
      var m = mountOf(e, d), p = IRON;
      if (m === 'none' || m === 'pillar') return null;
      if (m === 'post') return sprite('sconcepost', 18, 40, 9, 36, function (R, g) {
        contact(g, -6, 0, 12);
        R(-6, -1, 12, 2, p[0]); R(-5, -2, 4, 2, p[4]); R(1, -2, 4, 2, p[3]); R(-3, -4, 6, 2, p[2]); R(-3, -4, 3, 1, p[5]);
        turned(R, 0, -23, [[1, 2], [2, 3], [7, 1], [1, 2], [2, 2], [6, 1]], p);
        R(-5, -24, 10, 1, p[5]); R(-4, -23, 8, 1, p[2]); R(-5, -26, 1, 2, p[4]); R(4, -26, 1, 2, p[3]);
        candle(R, -2, -24, 6, 4); R(-3, -26, 1, 3, WAX[3]); R(2, -25, 1, 3, WAX[2]);
      });
      return sprite('sconce', 18, 34, 9, 30, function (R, g) { bracket(R, g); });
    },
    throne: function () {
      return sprite('throne', 34, 50, 17, 45, function (R, g) {
        contact(g, -14, 0, 30);
        halves(R, THRONE, thronePal(PLUM, GOLD, 0), thronePal(PLUM, GOLD, 1), 0, -41);
        R(-1, -36, 2, 2, '#B04868'); R(-1, -36, 1, 1, '#D88AA0');   /* a garnet in the crest */
      });
    },
    urn: function (e) {
      var part = PART_RAMP[e.part] ? e.part : '', p = part ? PART_RAMP[part] : e.part === 'b3_braziers' ? SOOT : STONE;
      return sprite('urn' + (e.part || ''), 24, 34, 12, 30, function (R, g) {
        contact(g, -8, 0, 17);
        turned(R, 0, -26, [[1, 3, 1], [2, 5], [1, 3, -2], [1, 6, 1], [2, 8], [5, 9], [3, 8], [2, 6], [2, 4, -1], [1, 3], [2, 6], [4, 7]], p);
        R(-9, -19, 18, 1, GOLD[3]); R(-8, -19, 5, 1, GOLD[5]); R(-1, -28, 2, 2, p[5]); R(-1, -28, 1, 2, p[6]);
        for (var i = -7; i < 7; i += 4) R(i, -16, 2, 3, p[2]);
      });
    },
    statue: function (e) {
      var cold = e.part === 'b4_ice', p = cold ? COLD : PART_RAMP[e.part] || STONE, up = cold ? 0 : 9;
      return sprite('statue' + (cold ? 'f' : PART_RAMP[e.part] ? e.part : ''), 32, 56, 16, 51, function (R, g) {
        contact(g, -12, 0, 25);
        if (!cold) {
          R(-12, -3, 24, 4, p[0]); R(-11, -3, 22, 3, p[3]); R(-11, -3, 22, 1, p[5]); R(-10, -10, 20, 7, p[0]); R(-9, -10, 18, 7, p[4]); R(-9, -10, 18, 1, p[6]); R(-9, -9, 1, 6, p[5]); R(7, -9, 2, 6, p[2]);
          R(-6, -8, 12, 4, p[3]); R(-6, -8, 12, 1, p[2]); R(-4, -6, 8, 1, p[5]);
        }
        knight(R, g, p, -36 - up);
        if (cold) {
          R(-14, -8, 28, 8, SNOW[2]); R(-12, -10, 23, 3, SNOW[3]); R(-9, -11, 16, 1, SNOW[4]); R(-14, -8, 9, 1, SNOW[4]); R(-14, -1, 28, 2, SNOW[1]); R(3, -6, 9, 1, SNOW[1]);
          R(-12, -26, 5, 2, SNOW[4]); R(8, -26, 4, 2, SNOW[3]); R(-3, -37, 5, 2, SNOW[4]); R(-4, -33, 3, 1, SNOW[4]); R(-11, -24, 1, 3, ICE[5]); R(10, -24, 1, 4, ICE[4]); R(-3, -16, 6, 1, SNOW[4]);
        } else { R(-1, -39, 2, 1, p[6]); R(-11, -31, 1, 3, p[6]); }
      });
    },
    armour: function () {
      return sprite('armour', 34, 52, 16, 47, function (R, g) {
        contact(g, -11, 0, 23);
        R(-11, -3, 22, 4, OAK[0]); R(-10, -3, 20, 3, OAK[4]); R(-10, -3, 20, 1, OAK[6]);
        var a = manPal(IRON, 0), b = manPal(IRON, 1);
        a.W = a.s; a.w = a.x; b.W = b.s; b.w = b.x;
        halves(R, KNIGHT, a, b, 0, -39); halves(R, GREAVES, a, b, 0, -16);
        /* plume, brass fillets, halberd */
        R(-1, -43, 3, 4, WINE[4]); R(1, -44, 5, 3, WINE[4]); R(5, -42, 3, 4, WINE[3]); R(2, -44, 3, 1, WINE[6]); R(-1, -42, 1, 2, WINE[5]); R(6, -39, 2, 3, WINE[2]);
        R(-6, -28, 12, 1, GOLD[4]); R(-5, -21, 10, 1, GOLD[4]); R(-1, -26, 2, 3, GOLD[5]);
        R(13, -40, 2, 40, OAK[4]); R(13, -40, 1, 40, OAK[6]); R(12, -46, 4, 6, IRON[4]); R(13, -47, 1, 4, IRON[6]); R(8, -42, 5, 6, IRON[4]); R(8, -43, 1, 8, IRON[6]); R(9, -42, 3, 1, IRON[5]); R(9, -37, 4, 1, IRON[2]); R(15, -41, 2, 2, IRON[3]); R(10, -19, 4, 3, IRON[4]);
      });
    },
    candles: function (e) {
      var table = e.part === 'b5_two', dish = e.part === 'b3_braziers';
      if (table) return sprite('readingtable', 34, 36, 17, 32, function (R, g) {
        /* a round-legged reading table: open book, quill, the lamp-candle */
        contact(g, -13, 0, 27);
        R(-12, -8, 3, 8, OAK[4]); R(-12, -8, 1, 8, OAK[6]); R(9, -8, 3, 8, OAK[3]); R(9, -8, 1, 8, OAK[5]); R(-9, -5, 18, 1, OAK[2]);
        R(-14, -20, 28, 12, OAK[1]); R(-14, -20, 28, 10, OAK[4]); R(-14, -20, 28, 1, OAK[6]); R(-14, -16, 28, 1, OAK[3]); R(-14, -13, 28, 1, OAK[3]); R(-14, -11, 28, 1, OAK[5]); R(-14, -10, 28, 2, OAK[2]);
        R(-11, -18, 13, 6, '#4E3040'); R(-10, -19, 5, 6, '#E4D8BC'); R(-4, -19, 5, 6, '#D4C6A6'); R(-9, -17, 3, 1, '#8A7E74'); R(-9, -15, 3, 1, '#8A7E74'); R(-3, -17, 3, 1, '#8A7E74'); R(-3, -15, 2, 1, '#8A7E74'); R(-5, -19, 1, 6, '#A09078');
        R(4, -14, 7, 2, GOLD[3]); R(4, -14, 7, 1, GOLD[5]); candle(R, 6, -14, 8, 3); R(5, -16, 1, 2, WAX[3]);
      });
      if (dish) return sprite('candledish', 16, 22, 8, 18, function (R, g) {
        ink(g, -5, -1, 11, 2, '#0A0612', 0.4);
        turned(R, 0, -7, [[1, 3], [3, 1], [1, 3], [2, 5]], GOLD); candle(R, -2, -7, 7, 3); R(-3, -8, 1, 2, WAX[3]); R(1, -8, 1, 3, WAX[2]);
      });
      return sprite('candles' + ((e.seed || 0) % 2), 24, 26, 12, 22, function (R, g) {
        var f = (e.seed || 0) % 2;
        /* years of wax run together on a flat stone */
        contact(g, -10, 0, 20);
        R(-10, -2, 20, 3, STONE[1]); R(-9, -3, 18, 3, STONE[4]); R(-9, -3, 18, 1, STONE[5]);
        R(-8, -5, 16, 3, WAX[1]); R(-8, -5, 15, 2, WAX[2]); R(-7, -6, 12, 1, WAX[3]); R(-9, -3, 3, 2, WAX[2]); R(5, -3, 2, 3, WAX[1]); R(-3, -3, 2, 2, WAX[2]);
        [[-7, 6], [-3, 11], [1, 8], [5, 5]].forEach(function (c, i) {
          var x = f ? -c[0] - 2 : c[0], h = c[1] + (f && i === 0 ? 2 : 0);
          candle(R, x, -5, h, 3); if (i & 1) { R(x - 1, -5 - h + 2, 1, 4, WAX[3]); R(x - 1, -5 - h + 6, 1, 1, WAX[2]); } else R(x + 3, -5 - h + 3, 1, 3, WAX[2]);
        });
      });
    },
    bones: function (e) {
      return sprite('bones' + ((e.x || 0) % 2), 26, 16, 13, 12, function (R, g) {
        var a = '#C0B8A8', b = '#DCD4C2', c = '#7E766E', f = (e.x || 0) % 2 ? -1 : 1;
        function P(x, y, w, h, k) { R(f > 0 ? x : -x - w, y, w, h, k); }
        ink(g, -10, -1, 21, 3, '#0A0612', 0.35);
        P(-10, -4, 2, 2, b); P(-10, -1, 2, 2, a); P(-9, -3, 8, 2, a); P(-9, -3, 8, 1, b); P(-2, -4, 2, 2, b); P(-2, -1, 2, 2, a);   /* a long bone */
        P(-7, -7, 2, 2, a); P(-6, -6, 3, 2, c); P(-4, -5, 3, 2, c);
        P(2, -9, 8, 6, a); P(3, -10, 6, 1, b); P(2, -9, 2, 4, b); P(3, -3, 6, 2, c); P(3, -7, 2, 2, '#1A1420'); P(7, -7, 2, 2, '#1A1420'); P(5, -4, 1, 1, '#1A1420'); P(4, -2, 1, 1, a); P(6, -2, 1, 1, a); P(8, -2, 1, 1, a);
      });
    },
    rubble: function (e) {
      var part = PART_RAMP[e.part] ? e.part : '', p = PART_RAMP[part] || STONE;
      return sprite('rubble' + part, 32, 20, 16, 15, function (R, g) {
        function rock(x, y, w, h) { R(x, y, w, h, p[1]); R(x, y, w - 1, h - 1, p[3]); R(x + 1, y - 1, w - 3, 1, p[5]); R(x, y, 2, h - 2, p[5]); R(x + 2, y, w - 5, 2, p[4]); R(x + w - 3, y + 1, 2, h - 2, p[2]); }
        ink(g, -13, -1, 27, 3, '#0A0612', 0.4);
        rock(-4, -11, 11, 9); rock(-12, -7, 10, 7); rock(3, -6, 9, 6); R(-14, -2, 3, 2, p[3]); R(-14, -2, 2, 1, p[5]); R(12, -1, 3, 2, p[3]); R(-1, 0, 4, 2, p[3]); R(-1, 0, 3, 1, p[5]);
      });
    },
    books: function (e) {
      return sprite('books' + ((e.x || 0) % 2), 24, 24, 12, 20, function (R, g) {
        /* a reader's pile on the floor, one left open on top */
        ink(g, -9, -1, 20, 3, '#0A0612', 0.4);
        var y = 0;
        [[-8, 15, 4], [-7, 14, 3], [-9, 15, 3], [-6, 12, 3]].forEach(function (b, i) {
          var c = BOOKS[(i * 3 + (e.x || 0)) % 8]; y -= b[2];
          R(b[0], y, b[1], b[2], c[0]); R(b[0], y, b[1], 1, c[1]); R(b[0] + b[1] - 2, y + 1, 2, b[2] - 1, '#CDBF9C'); R(b[0] + 2, y, 1, b[2], GOLD[4]);
        });
        R(-8, y - 3, 8, 3, '#E0D4B8'); R(0, y - 3, 7, 3, '#CDBF9C'); R(-7, y - 4, 6, 1, '#EFE6D0'); R(1, y - 4, 5, 1, '#E0D4B8'); R(-6, y - 2, 4, 1, '#8A7E74'); R(2, y - 2, 3, 1, '#8A7E74'); R(-1, y - 3, 1, 3, '#8A7258');
      });
    },
    glow: function () { return null; },
    /* the glass of the rose, five steps from dead to awake */
    rose: function () {
      var k = Math.round(nave.rose * 5), hot = [['#160A10', '#1E0D14', '#26101A', '#301420'], ['#2A0A12', '#3C0E16', '#50121A', '#6A181E'], ['#4A0C14', '#6A1218', '#8A181C', '#A8221E'], ['#6E1018', '#96181C', '#BE221E', '#DC3A20'], ['#A8181C', '#CC221E', '#E8381E', '#FF8A44'], ['#C41E1E', '#E0301E', '#FA4A22', '#FFB868']][k];
      return sprite('rose' + k, 42, 42, 21, 91, function (R) { field(R, -21, -91, 42, 42, function (x, y) { return roseAt(x + 0.5, y + 70.5, ['#08060C'].concat(hot)); }); });
    },
    pier: function () {
      return sprite('pier', 44, 104, 22, 97, function (R, g) {
        var p = GRAVE, i, y;
        contact(g, -14, 0, 30);
        R(-14, -10, 28, 11, p[0]); R(-13, -10, 26, 10, p[4]); R(-13, -10, 26, 1, p[6]); R(-13, -9, 2, 9, p[5]); R(9, -9, 4, 9, p[2]); R(-13, -3, 26, 1, p[2]); R(-13, -2, 26, 2, p[3]);
        turned(R, 0, -18, [[2, 10], [3, 12], [2, 11, -1], [1, 13]], p);
        /* five rolls, bound twice, going up out of sight */
        R(-11, -80, 22, 62, p[0]);
        [[-11, 4, 5, 6], [-7, 4, 4, 5], [-3, 6, 4, 5], [3, 4, 3, 4], [7, 4, 2, 3]].forEach(function (q) { R(q[0], -80, q[1], 62, p[q[2] - 1]); R(q[0], -80, 1, 62, p[q[2]]); R(q[0] + 1, -80, 1, 62, p[q[3]]); R(q[0] + q[1] - 1, -80, 1, 62, p[1]); });
        turned(R, 0, -50, [[1, 12, 1], [3, 12], [1, 11, -2]], p);
        for (i = 0; i < 4; i++) { y = -28 - i * 13; R(-9 + (i * 5) % 14, y, 3, 1, p[1]); R(-8 + (i * 5) % 14, y + 1, 1, 2, p[1]); }
        /* two rows of leaves under a broad abacus, and the first stones of the vault it carries */
        turned(R, 0, -84, [[1, 12, 1], [2, 11, -1]], p);
        for (y = 0; y < 2; y++) for (i = 0; i < 5 + y; i++) { var lx = -10 - y * 2 + i * 5, ly = -83 - y * 5; R(lx, ly, 4, 5, p[2]); R(lx, ly, 3, 4, p[i < 2 ? 5 : i < 4 ? 4 : 3]); R(lx - 1, ly - 1, 3, 1, p[i < 3 ? 6 : 4]); R(lx + 1, ly + 1, 1, 3, p[1]); }
        R(-16, -93, 32, 5, p[0]); R(-15, -93, 30, 4, p[4]); R(-15, -93, 30, 1, p[6]); R(-15, -92, 2, 3, p[5]); R(10, -92, 5, 3, p[2]); R(-15, -90, 30, 1, p[2]);
        R(-14, -96, 28, 3, p[2]); R(-14, -96, 28, 1, p[3]);
      });
    },
    /* a pew from behind, and who is still in it: hoods bowed in the light, turned round to you in the dark */
    pew: function (e) {
      var dark = pewDark(e) > 300, seats = pewSeats(e);
      return sprite('pew' + seats.join('') + (dark ? 'd' : ''), 96, 52, 48, 44, function (R, g) {
        var p = EBON, i, x;
        contact(g, -41, 0, 82);
        seats.forEach(function (w, k) {
          if (!w) return;
          var cx = -31 + k * 15 + (k > 2 ? 2 : 0), up = w === 2 ? -30 : -33;
          if (w === 3) { for (i = 0; i < 6; i++) { R(cx - 2 - i, -21 + i, 5 + i * 2, 1, HUSK[i < 2 ? 4 : 3]); R(cx + 1 + (i >> 1), -21 + i, 2 + (i >> 1), 1, HUSK[2]); } return; }   /* this one fell in */
          halves(R, (dark ? HOOD_F : HOOD_B).concat(ROBE), { o: HUSK[0], S: HUSK[5], s: HUSK[3], x: HUSK[1], k: '#050307' }, { o: HUSK[0], S: HUSK[4], s: HUSK[2], x: HUSK[1], k: '#050307' }, cx, up);
        });
        R(-40, -17, 80, 18, p[0]); R(-40, -17, 80, 3, p[5]); R(-40, -17, 80, 1, p[6]); R(-40, -14, 80, 1, p[1]); R(-40, -13, 80, 12, p[3]);
        for (x = -39; x < 38; x += 13) { R(x, -12, 11, 10, p[2]); R(x + 1, -9, 9, 7, p[1]); R(x + 2, -10, 7, 1, p[1]); R(x + 4, -11, 3, 1, p[1]); R(x, -12, 1, 10, p[4]); R(x + 5, -9, 1, 7, p[3]); }
        R(-40, -2, 80, 1, p[4]); R(-40, -1, 80, 2, p[1]);
        for (i = -1; i < 2; i += 2) { x = i < 0 ? -43 : 39; R(x, -21, 5, 22, p[0]); R(x + 1, -21, 3, 21, p[4]); R(x + 1, -21, 1, 21, p[6]); R(x, -25, 5, 4, p[4]); R(x + 1, -27, 3, 2, p[5]); R(x + 1, -25, 1, 3, p[6]); }
      });
    }
  };
  NEU.castleKit.props = CPROP;
  /* half a hood from behind, half a hood from the front with nothing in it, half a robe */
  var HOOD_B = ['......o', '.....oS', '....oSS', '....oSs', '...oSss', '...oSss', '...osss', '...ossx', '...ossx', '..oosxx'];
  var HOOD_F = ['......o', '.....oS', '....oSs', '...oSsx', '...osxk', '...osxk', '...oxkk', '...oxkk', '...osxk', '..oosxx'];
  var ROBE = ['.oSSsox', 'oSSssxs', 'oSsssxs', 'oSssxss', 'osssxss', 'osssxss', 'ossxsss'];
  function pewSeats(e) {
    return e.seats || (e.seats = [0, 1, 2, 3, 4].map(function (k) { var h = hash(e.x + k, e.y, 310); return h < 0.24 ? 0 : h < 0.62 ? 1 : h < 0.88 ? 2 : 3; }));
  }
  /* her eye, in glass: a slit pupil, a ring, twelve petals, twelve lights */
  function roseAt(x, y, c) {
    var q = Math.hypot(x, y), a = (Math.atan2(y, x) / Math.PI + 1) * 6, f = a % 1, n = a | 0;
    if (q >= 21) return null;
    if (q < 6) return Math.abs(x) < 1.3 - Math.abs(y) * 0.12 ? c[0] || null : q < 3.4 ? c[4] : c[3];
    if (q < 7 || q > 20 || (q > 13 && q < 14)) return c[0] || null;
    if (q < 13) return f < 0.12 || f > 0.9 ? c[0] || null : n & 1 ? c[2] : c[3];
    var o = (a + 0.5) % 1;
    return o < 0.1 || o > 0.92 ? c[0] || null : Math.hypot(o - 0.5, (q - 17) / 9) < 0.27 ? c[3] : n & 1 ? c[2] : c[1];
  }
  function bracket(R, g) {
    /* a leaf-shaped iron backplate, a scrolled arm, a drip pan */
    var p = IRON;
    ink(g, -2, -19, 7, 13, '#0A0612', 0.35);
    R(-3, -20, 6, 11, p[1]); R(-2, -22, 4, 15, p[1]); R(-2, -20, 4, 11, p[3]); R(-1, -21, 1, 12, p[5]); R(-1, -7, 2, 2, p[4]);
    R(-1, -11, 2, 2, p[5]); R(1, -10, 3, 1, p[4]); R(3, -12, 1, 2, p[4]);
    R(-4, -14, 9, 1, p[6]); R(-3, -13, 7, 1, p[3]); R(-2, -12, 5, 1, p[1]);
    candle(R, -1, -14, 6, 3); R(-2, -15, 1, 3, WAX[3]); R(2, -16, 1, 4, WAX[2]);
  }
  function shelfCase() {
    return sprite('bookcase', 28, 46, 14, 42, function (R, g) {
      contact(g, -11, 0, 23);
      R(-11, -41, 22, 42, EBON[0]); R(-10, -40, 20, 4, EBON[4]); R(-10, -40, 20, 1, EBON[6]); R(-7, -42, 14, 2, EBON[4]); R(-7, -42, 14, 1, EBON[6]); R(-2, -39, 4, 2, GOLD[4]);
      shelfFace(R, -10, -37, 20, 37, 3);
    });
  }
  /* what a prop asks the engine to light every frame; `cut` is the hole it makes in the low-end shade */
  var LAMP = {
    candelabra: { r: 60, col: '#FFA068', glow: 0.24, a: 0.6 },
    sconce: { r: 46, col: '#FF9C6C', glow: 0.26, a: 0.74 },
    candles: { r: 38, col: '#FF9C6C', glow: 0.2, a: 0.6 }
  };
  /* a pillar's foot stands in its own shadow: the nearest lamp comes back off the flags in front of it */
  function bounce(e, d) {
    if (e.lit !== undefined) return e.lit;
    var room = roomOf(d), es = room && room.entities || [], best = 0, col = '';
    for (var i = 0; i < es.length; i++) {
      var l = es[i].t === 'castleprop' && LAMP[es[i].v]; if (!l) continue;
      var k = 1 - Math.hypot(es[i].x - e.x, es[i].y - e.y) * T / (l.r * 2);
      if (k > best) { best = k; col = l.col; }
    }
    return e.lit = best > 0.15 ? { r: 18, col: col, glow: 0, a: 0.75 * best } : null;
  }
  function propLight(e, d) {
    var b = e.v === 'column' && litOn() ? bounce(e, d) : null;
    if (b) return { r: b.r, col: b.col, glow: 0, flicker: true, a: b.a };
    if (e.v === 'sconce' && mountOf(e, d) === 'none') return null;
    if (e.v === 'rose') return nave.rose > 0.03 ? { r: 40 + 90 * nave.rose, col: '#FF3A22', glow: 0.2 * nave.rose, a: 1.3 * nave.rose } : null;
    if (e.v === 'glow') return { r: e.r || 56, col: e.col || '#9FB8FF', glow: e.g || 0.1, a: 0.4 };
    if (e.v === 'sconce' && e.mount === 'pillar') return { r: 14, col: LAMP.sconce.col, glow: 0.26, flicker: true, a: 1.5 };   /* its own pillar cuts a wider pool into stripes */
    var l = LAMP[e.v];
    return l ? { r: l.r, col: l.col, glow: l.glow, flicker: true, a: l.a } : null;
  }
  /* ── the long hall's state ───────────────────────────────────────
     A pair of lamps gutters out once you are past it and stays out until
     you come in again; walking in from her side finds them dead already.
     After her (dead or let go) nothing goes out any more. */
  var nave: any = { old: 1e9, deep: 1e9, at: {}, rows: null, air: 0.8, rose: 0, now: 0, beat: 0 };
  function hallCalm() { return flagged('scal_dead') || flagged('scal_spared'); }
  function hallEnter(c) { var y = c.player.y; nave = { old: y, deep: y, at: {}, rows: null, air: 0, rose: 0, now: 0, beat: 0 }; }
  function naveStep(d) {
    var room = roomOf(d), pl = d.api && d.api.player, now = d.now, dt = nave.now ? Math.min(0.1, (now - nave.now) / 1000) : 9, out = 0, i, q;
    if (!room || !pl) return;
    if (!nave.rows) nave.rows = room.entities.filter(function (e) { return e.v === 'candelabra' && e.x < 14; }).map(function (e) { return e.y; });
    nave.now = now; nave.deep = Math.min(nave.deep, pl.y);
    for (i = 0; i < nave.rows.length && !hallCalm(); i++) {
      q = nave.rows[i];
      if (nave.at[q] === undefined && nave.deep < q * T + 6) { nave.at[q] = q * T + 6 > nave.old ? -1e9 : now; if (nave.at[q] > 0 && NEU.sfx && NEU.sfx.whoosh) NEU.sfx.whoosh(); }
      if (nave.at[q] !== undefined) out++;
    }
    var all = out === nave.rows.length && now - nave.at[nave.rows[nave.rows.length - 1]] > 250, k = still() ? 1 : 1 - Math.exp(-dt * 1.7), low = NEU.settings && NEU.settings.brighterDark ? 0.55 : 0.2;
    nave.air += ((hallCalm() ? 0.9 : Math.max(low, 0.8 - 0.62 * out / nave.rows.length)) - nave.air) * k;
    nave.rose = all ? still() ? 1 : Math.min(1, nave.rose + (dt > 8 ? 1 : dt / 0.8)) : 0;
    if (nave.rose > 0.4 && now - nave.beat > 1700) { nave.beat = now; if (NEU.sfx && NEU.sfx.heart) NEU.sfx.heart(); }
  }
  /* ms since this row's lamps went out, or -1 while they burn */
  function lampOut(row) { return nave.at[row] === undefined ? -1 : nave.now - nave.at[row]; }
  function hallFire(e) {
    if (e.cold) return hallCalm() ? 1 : 0;
    var k = e.v === 'candelabra' ? lampOut(e.y) : -1;
    return k < 0 ? 1 : still() || k > 560 ? 0 : [0.5, 1, 0.35, 0.8, 0.25, 0.55, 0.3, 0.12][(k / 70) | 0];
  }
  function pewDark(e) {
    var r = nave.rows, best = 0;
    if (!r) return -1;
    for (var i = 1; i < r.length; i++) if (Math.abs(r[i] - e.y) < Math.abs(r[best] - e.y)) best = i;
    return lampOut(r[best]);
  }
  function pewEyes(g, e, d) {
    var k = pewDark(e), S = d.S, pl = d.api && d.api.player, side = pl && pl.x < (e.x + 0.5) * T ? -1 : 1;
    if (k < 300) return;
    g.fillStyle = '#FF4A22';
    pewSeats(e).forEach(function (w, i) {
      if (!w || w === 3 || hash(e.x + i, e.y, 311) < 0.3 || k < 700 + hash(e.x + i, e.y, 312) * 1800) return;
      if (!still() && (d.now / 3400 + hash(e.x + i, e.y, 313)) % 1 < 0.045) return;   /* they blink */
      var x = d.sx + (-31 + i * 15 + (i > 2 ? 2 : 0) + side) * S, y = d.sy + (w === 2 ? -24 : -27) * S;
      g.fillRect(x - 2 * S, y, S, S); g.fillRect(x + S, y, S, S);
    });
  }
  function inHall(d) { var r = roomOf(d); return !!(r && r.id === 'b8_hall'); }
  /* wick feet per prop, art px from the anchor */
  var WICKS = {
    candelabra: [[-10, -33], [-5, -34], [0, -36], [5, -35], [10, -31]], wall: [[0, -21]], post: [[0, -31]], pillar: [[0, -39]],
    readingtable: [[7, -23]], candledish: [[-1, -15]], candles0: [[-6, -12], [-2, -17], [2, -14], [6, -11]], candles1: [[6, -14], [2, -17], [-2, -14], [-6, -11]]
  };
  function propLive(g, e, d) {
    var S = d.S, set = e.v, i;
    if (set === 'pew') { pewEyes(g, e, d); return; }
    if (set === 'sconce') set = mountOf(e, d);
    else if (set === 'candles') set = e.part === 'b5_two' ? 'readingtable' : e.part === 'b3_braziers' ? 'candledish' : 'candles' + ((e.seed || 0) % 2);
    else if (set === 'column') { if (e.bolt === undefined) e.bolt = sconceOn(e, d); if (!e.bolt) return; set = 'pillar'; }
    var ws = WICKS[set], hs = inHall(d) ? hallFire(e) : 1;
    var out = ws && inHall(d) && !still() ? lampOut(e.y) : -1;
    if (out > 300 && out < 3000 && set === 'candelabra') {   /* five threads of smoke, thinning as they climb */
      g.fillStyle = '#8A8094';
      for (i = 0; i < 15; i++) {
        var u = (out - 300) / 2700, rise = u * 34 - (i / 5 | 0) * 5; if (rise < 0) continue;
        g.globalAlpha = 0.55 * (1 - u); g.fillRect(d.sx + Math.round(ws[i % 5][0] + Math.sin(rise / 5 + i) * (1 + u * 3)) * S, d.sy + Math.round(ws[i % 5][1] - 2 - rise) * S, S, 2 * S);
      }
      g.globalAlpha = 1;
    }
    if (!ws || (e.v === 'sconce' && set === 'pillar') || hs <= 0.03) return;
    if (hs < 1) g.globalAlpha = hs;
    for (i = 0; i < ws.length; i++) wick(g, d.sx + ws[i][0] * S, d.sy + (ws[i][1] + (e.drop || 0)) * S, S, d.now, e.x + i * 3 + e.y);
    if (hs < 1) g.globalAlpha = 1;
  }
  KK.kind('castleprop', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var f = CPROP[e.v];
      if (f) blit(g, f(e, d), d, e.dx || 0, (e.dy || 0) + (e.drop || 0));
      else {                       /* missing art is LOUD, never a silent gap */
        g.fillStyle = '#FF00FF';
        g.fillRect(d.sx - 4 * d.S, d.sy - 8 * d.S, 8 * d.S, 8 * d.S);
      }
      if (e.v === 'column' && e.bolt === undefined) e.bolt = sconceOn(e, d);
      if (e.bolt) blit(g, sprite('pillarsconce', 18, 34, 9, 30, function (R, gg) { bracket(R, gg); }), d, 0, -18);
      propLive(g, e, d);
    },
    drawPixi: function (root, e, d) {
      KK.all.castleprop.draw(Lk().pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    width: function () { return 0; },
    light: function (e, d) {
      if (e.lightIf && !flagged(e.lightIf)) return null;
      var li = propLight(e, d);
      if (li && inHall(d)) {
        var hs = hallFire(e);
        if (hs <= 0.03) return null;
        li.r = Math.round(li.r * (e.v === 'candelabra' ? 1.35 : 1) * (0.3 + 0.7 * hs));
        li.glow *= hs;
      }
      return li;
    }
  });

  /* ── the fx layer: what hangs in the air, above the sprites ──────── */
  /* low end only: lamps cut from the baked shade */
  function lampsOf(room) {
    var out = [], es = room.entities || [];
    for (var i = 0; i < es.length; i++) {
      var e = es[i], r = 0;
      if (room.id === 'b8_hall' && e.t !== 'exit' && hallFire(e) <= 0.03) continue;
      if (e.t === 'exit' && e.style === 'double') r = 78;
      else if (e.t === 'castleprop') r = e.v === 'glow' ? e.r || 56 : LAMP[e.v] ? LAMP[e.v].r : 0;
      else if (e.t === 'save') r = 46;
      if (r) out.push({ x: (e.x + 0.5) * T, y: (e.y + 1) * T - 8, r: r * 1.15 });
    }
    return out;
  }
  var FX = {
    /* the long hall: ash coming down, thicker the further in you are */
    b8_hall: function (g, e, d) {
      if (still()) return;
      var S = d.S, O = { x: d.sx - (e.x + 0.5) * T * S, y: d.sy - (e.y + 1) * T * S }, n = hallCalm() ? 14 : 46;
      for (var i = 0; i < n; i++) {
        var y = (d.now / (46 + (i % 4) * 14) + hash(i, 2, 320) * 640) % 640 + 5 * T, k = 1 - (y - 5 * T) / 640;
        if (hash(i, 5, 320) > 0.3 + k) continue;
        g.globalAlpha = 0.7; W(g, O, S, Math.round(T + hash(i, 1, 320) * 27 * T + Math.sin(d.now / 1500 + i) * 5), Math.round(y), i % 5 ? 1 : 2, 1, i % 3 ? '#8A8094' : '#5E5668');
      }
      g.globalAlpha = 1;
    },
    /* b_world: dust in the moonlight, snow into the open cloister, embers off
       the hearth and the ring, a moth at the reading candle */
    b_world: function (g, e, d) {
      var room = roomOf(d);
      if (!room || still()) return;
      var S = d.S, now = d.now, i, k, as = room.areas || [];
      var O = { x: d.sx - (e.x + 0.5) * T * S, y: d.sy - (e.y + 1) * T * S };
      var sh = room.shafts || [];
      for (k = 0; k < sh.length; k++) for (i = 0; i < 3; i++) {
        var len = sh[k][1], yy = ((now / 60 + i * 27 + k * 23) % len), fade = 1 - Math.abs(yy - len / 2) / (len / 2);
        g.globalAlpha = 0.6 * fade;
        W(g, O, S, Math.round(sh[k][0] * T + 8 + yy * sh[k][3] + Math.sin(now / 1400 + i * 2.2 + k) * 6), Math.round((sh[k][5] || 0) * T + T + 14 + yy), 1, 1, '#D8E0F8');
      }
      for (k = 0; k < as.length; k++) {
        var a = as[k], X0 = a.x0 * T, Y0 = a.y0 * T;
        if (O.x + (a.x1 + 1) * T * S < 0 || O.y + (a.y1 + 1) * T * S < 0 || O.x + X0 * S > d.w || O.y + Y0 * S > d.h) continue;
        if (a.id === 'b4_ice') for (i = 0; i < 26; i++) {
          var fall = (now / (30 + (i % 3) * 9) + hash(i, 2, 61) * 200) % (8.6 * T);
          g.globalAlpha = 0.9 * Math.min(1, 2 - 2 * fall / (8.6 * T));
          W(g, O, S, Math.round(X0 + 3.6 * T + hash(i, 1, 60) * 14.6 * T + Math.sin(now / 1100 + i) * 5), Math.round(Y0 + 2.6 * T + fall), i % 4 ? 1 : 2, i % 4 ? 1 : 2, '#DCE8F4');
        } else if (a.id === 'b7_altar' || a.id === 'b3_braziers') {
          var ring = a.id === 'b7_altar', cx = X0 + (ring ? 21.5 : 11) * T, cy = Y0 + (ring ? 9 * T : 2 * T - 4), n = ring ? 10 : 6;
          for (i = 0; i < n; i++) {
            var life = ((now / 26 + hash(i, 3, 62) * 300) % 100) / 100, w = ring ? 100 : 50;
            g.globalAlpha = 1 - life * life;
            W(g, O, S, Math.round(cx - w / 2 + hash(i, 4, 63) * w + Math.sin(now / 500 + i) * 3), Math.round(cy - life * (ring ? 60 : 30)), 1, life < 0.4 ? 2 : 1, i % 3 ? '#F47A28' : '#FFB850');
          }
        } else if (a.id === 'b5_two') {
          var f = now / 620, mx = X0 + 12.5 * T + 6 + Math.round(Math.sin(f) * 11 + Math.sin(f * 2.7) * 4), my = Y0 + 9 * T - 29 + Math.round(Math.cos(f * 1.6) * 6);
          g.globalAlpha = 1;
          W(g, O, S, mx, my, 1, 2, '#6A5A5E'); if ((now / 90 | 0) & 1) { W(g, O, S, mx - 2, my - 1, 2, 2, '#C8B8A4'); W(g, O, S, mx + 1, my - 1, 2, 2, '#A89888'); } else { W(g, O, S, mx - 1, my - 2, 1, 2, '#C8B8A4'); W(g, O, S, mx + 1, my - 2, 1, 2, '#A89888'); }
        }
      }
      g.globalAlpha = 1;
    }
  };
  KK.kind('castlefx', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      if (!litOn()) {
        var sa = typeof room.shade === 'function' ? room.shade(d.api) : room.shade;
        if (sa > 0) A.drawShade(g, e, d, A.shadeFor(room, sa, function () { return lampsOf(room); }));
      }
      if (FX[room.id]) FX[room.id](g, e, d);
    },
    drawPixi: function (root, e, d) {
      KK.all.castlefx.draw(Lk().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    },
    width: function () { return 0; }
  });

  /* ── castle skins ───────────────────────────────────────────────── */
  var skins = A.skins;
  skins.banner = {
    width: 0,
    draw: function (g, e, d) {
      /* a teapot, stitched badly but with love; the hem stirs in the draught from the hearth */
      var f = still() ? 0 : [0, 0, 1, 2, 2, 1][(d.now / 420 | 0) % 6];
      blit(g, sprite('banner' + f, 30, 50, 15, 46, function (R, gg) {
        ink(gg, -8, -40, 20, 34, '#0A0612', 0.35);
        for (var i = 0; i < 20; i++) {
          var h = 26 + Math.round((9.5 - Math.abs(i - 9.5)) * 0.6) + (i > 3 && f && (i + f * 3) % 7 < 3 ? 1 : 0);
          R(-10 + i, -42, 1, h, i === 0 || i === 19 ? GOLD[4] : WINE[[4, 4, 3, 2, 3][(i + f) % 5]]); R(-10 + i, -42 + h, 1, 2, GOLD[i & 1 ? 3 : 5]);
        }
        R(-12, -44, 24, 2, GOLD[3]); R(-12, -44, 24, 1, GOLD[5]); R(-13, -45, 2, 4, GOLD[5]); R(11, -45, 2, 4, GOLD[4]); R(-9, -40, 18, 1, GOLD[4]);
        var c = '#E8D8B0', s = '#B89C68';
        R(-5, -32, 9, 7, c); R(-6, -31, 11, 5, c); R(-4, -34, 7, 1, s); R(-3, -35, 5, 1, c); R(-1, -37, 2, 2, c); R(5, -31, 2, 1, c); R(7, -32, 1, 2, c); R(8, -33, 1, 1, c);
        R(-8, -31, 2, 1, c); R(-9, -30, 1, 3, c); R(-8, -27, 2, 1, c); R(-5, -26, 9, 1, s); R(4, -30, 1, 3, s); R(-3, -29, 1, 1, '#4A2434'); R(1, -29, 1, 1, '#4A2434'); R(-2, -28, 3, 1, '#4A2434');
      }), d);
    }
  };
  skins.bookshelf = { width: 0, draw: function (g, e, d) { blit(g, shelfCase(), d); } };
  skins.statue = { width: 0, draw: function (g, e, d) { blit(g, CPROP.statue(e), d); } };
  skins.throne2 = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('throne2', 34, 46, 17, 41, function (R, gg) {
        var rows = THRONE.slice(4, 18).concat(THRONE.slice(21)), v = ['#1A141E', '#2E2634', '#443A4A', '#5E5264', '#786C7E', '#94889A', '#B0A6B4'], b = ['#1E1814', '#38302A', '#564A3E', '#786852', '#96856A', '#B0A084', '#CCC0A6'];
        contact(gg, -14, 0, 30);
        halves(R, rows, thronePal(v, b, 0), thronePal(v, b, 1), 0, -34);
        R(-5, -14, 9, 2, v[2]); R(-4, -12, 7, 1, v[2]);                      /* the dent somebody left */
        R(-14, -18, 5, 1, '#CFC8D0'); R(10, -18, 3, 1, '#B8B0BC'); R(-3, -31, 4, 1, '#CFC8D0'); R(4, -11, 5, 1, '#CFC8D0');   /* dust */
      }), d);
    }
  };
  /* the soot between the thrones; the zero shows once the nova has burned it clean (flag throne_zero) */
  skins.scorch = {
    width: 0,
    draw: function (g, e, d) {
      var seen = !!(d.api && d.api.flagged && d.api.flagged('throne_zero'));
      blit(g, sprite('scorch' + (seen ? 'z' : ''), 36, 26, 18, 18, function (R) {
        field(R, -17, -17, 34, 23, function (x, y) {
          var q = Math.hypot(x * 0.68, y + 6) + vn(x + 40, y + 40, 5, 78) * 6 + (Math.atan2(y + 6, x) * 2.4 + 9) % 1 * 2.4;
          if (seen && q < 9) return '#6E647E';
          return q < 9.5 ? '#1C1624' : q < 12 ? '#2E2638' : q < 13.6 && vn(x + 40, y + 40, 3, 79) > 0.4 ? '#463C52' : null;
        });
        if (seen) { R(-3, -12, 6, 2, '#B07CFF'); R(-3, -2, 6, 2, '#B07CFF'); R(-5, -10, 2, 8, '#B07CFF'); R(3, -10, 2, 8, '#B07CFF'); R(-3, -10, 1, 8, '#3A2A58'); R(-3, -10, 6, 1, '#3A2A58'); }
        else { R(-3, -8, 3, 1, '#5E5470'); R(2, -4, 4, 1, '#5E5470'); R(-6, -3, 2, 1, '#5E5470'); }
      }), d);
    },
    light: function (e, d) { return d && d.api && d.api.flagged && d.api.flagged('throne_zero') ? { r: 30, col: '#B892FF', glow: 0.16 } : null; }
  };
  skins.plaque = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('plaque', 22, 24, 11, 20, function (R, gg) {
        /* brass label on a turned post, low enough to leave the picture clear */
        contact(gg, -5, 0, 11);
        turned(R, 0, -9, [[3, 1], [1, 2], [2, 1], [1, 3], [2, 4]], OAK);
        R(-9, -17, 18, 9, GOLD[0]); R(-8, -16, 16, 7, GOLD[4]); R(-8, -16, 16, 1, GOLD[6]); R(-8, -16, 1, 7, GOLD[5]); R(-8, -10, 16, 1, GOLD[2]);
        R(-6, -14, 5, 1, GOLD[1]); R(0, -14, 5, 1, GOLD[1]); R(-6, -12, 9, 1, GOLD[1]);
      }), d);
    },
    light: function () { return { r: 30, col: '#FFC873', glow: 0.1, a: 0.75 }; }
  };
  skins.lectern = {
    width: 0,
    draw: function (g, e, d) {
      blit(g, sprite('lectern', 26, 36, 13, 32, function (R, gg) {
        contact(gg, -8, 0, 17);
        turned(R, 0, -16, [[2, 3], [1, 2], [5, 2], [1, 3], [3, 2], [2, 5], [2, 7]], OAK);
        /* brass wings under the slope, two books, the stub that holds the page */
        R(-9, -19, 5, 3, GOLD[3]); R(-9, -19, 5, 1, GOLD[5]); R(4, -19, 5, 3, GOLD[2]); R(4, -19, 5, 1, GOLD[4]); R(-11, -21, 3, 3, GOLD[3]); R(8, -21, 3, 3, GOLD[2]); R(-2, -18, 4, 4, GOLD[4]);
        R(-11, -28, 22, 9, OAK[1]); R(-10, -28, 20, 8, OAK[4]); R(-10, -20, 20, 1, OAK[6]);
        R(-9, -30, 9, 9, '#E8DCC0'); R(0, -30, 9, 9, '#D6C8A8'); R(-8, -31, 7, 1, '#F2EAD6'); R(1, -31, 7, 1, '#E8DCC0'); R(-1, -30, 1, 9, '#A08E74');
        for (var i = 0; i < 3; i++) { R(-7, -28 + i * 2, i === 2 ? 3 : 5, 1, '#80746E'); R(2, -28 + i * 2, i === 1 ? 3 : 5, 1, '#80746E'); }
        R(2, -31, 3, 1, WINE[4]); R(5, -25, 3, 2, WAX[3]); R(5, -26, 2, 1, WAX[4]); R(-7, -28, 1, 1, WINE[4]);
      }), d);
    }
  };
  /* the fire door: iron in an ash-stone arch, a bowl for a lock; fed, it is all furnace */
  skins.firedoor = {
    width: 0,
    draw: function (g, e, d) {
      var open = !!d.open;
      blit(g, sprite('firedoor' + (open ? 1 : 0), 56, 44, 28, 36, function (R, gg) {
        var p = ASH, i, x;
        function hole(px, py, m) { var w = 15 + m, t = 27 + m; return Math.abs(px + 0.5) < w && py < 1 && (py > -15 || Math.hypot((px + 0.5) / w, (py + 15) / (t - 15)) < 1); }
        field(R, -26, -36, 52, 38, function (px, py) {
          if (hole(px, py, 0)) return open ? '#1A0608' : IRON[2];
          if (hole(px, py, 1)) return p[0];
          if (!hole(px, py, 8)) return hole(px, py, 9) ? p[0] : null;
          var a = py > -15 ? py / 7 + 40 : Math.atan2(py + 15, px + 0.5) * 3.6 + 40, f = a - Math.floor(a);
          return f < 0.13 ? p[1] : f < 0.26 ? p[6] : px < 0 ? p[4] : p[3];
        });
        /* the keystone: a skull with the arch on its head */
        R(-4, -35, 9, 9, p[0]); R(-3, -34, 7, 5, '#A89C94'); R(-3, -34, 7, 1, '#CDC2B6'); R(-2, -29, 5, 2, '#A89C94'); R(-2, -32, 2, 2, open ? '#FF6A24' : '#120C12'); R(1, -32, 2, 2, open ? '#FF6A24' : '#120C12'); R(-1, -28, 1, 1, '#120C12'); R(1, -28, 1, 1, '#120C12');
        R(-25, 0, 50, 3, p[1]); R(-24, 0, 48, 1, p[6]); R(-24, 1, 48, 1, p[3]);
        if (open) { for (i = -1; i < 2; i += 2) { x = i < 0 ? -15 : 11; R(x, -17, 4, 17, IRON[1]); R(x + (i < 0 ? 3 : 0), -17, 1, 17, '#C8501C'); R(x, -11, 4, 1, IRON[4]); R(x, -4, 4, 1, IRON[4]); } return; }
        field(R, -15, -28, 30, 29, function (px, py) {   /* two leaves of plate, straps, rivets */
          if (!hole(px, py, 0)) return null;
          var u = px < 0 ? px + 15 : px;
          if (px === -1 || px === 0) return '#07060C';
          if (py === -20 || py === -5) return IRON[5]; if (py === -19 || py === -4) return u % 4 === 1 ? IRON[6] : IRON[4]; if (py === -18 || py === -3) return IRON[1];
          return u % 5 === 0 ? IRON[1] : u % 5 === 1 ? IRON[4] : IRON[3];
        });
        /* the lock: her bowl again, empty, on a bar across both leaves */
        R(-13, -13, 26, 5, IRON[0]); R(-13, -13, 26, 3, IRON[4]); R(-13, -13, 26, 1, IRON[6]);
        R(-6, -16, 12, 10, GOLD[0]); R(-5, -15, 10, 3, GOLD[5]); R(-5, -15, 10, 1, GOLD[6]); R(-4, -14, 8, 2, '#0A0710'); R(-4, -12, 8, 2, GOLD[3]); R(-2, -10, 4, 2, GOLD[2]); R(-3, -8, 6, 1, GOLD[4]);
        ink(gg, -15, -28, 30, 7, '#07050B', 0.3);
      }), d);
      if (open) { blaze(g, d.sx, d.sy, d.S, 22, 27, d.now, 9); blaze(g, d.sx, d.sy, d.S, 22, 12, d.now + 400, 4, ['#F47A1C', '#FFC044', '#FFEFC0', '#FFFFFF']); }
    },
    light: function (e, d) { return d.open ? { r: 96, col: '#FF7A30', glow: 0.26, flicker: true, dy: 12 } : { r: 22, col: '#8C9AC8', glow: 0.05, a: 0.7, dy: 12 }; }
  };
  skins.altar = {
    width: 0,
    draw: function (g, e, d) {
      var fed = flagged(e.gives), up = -8 * d.S;
      blit(g, sprite('altarB' + (fed ? 1 : 0), 34, 36, 17, 32, function (R, gg) {
        ink(gg, -8, -1, 18, 3, '#0A0612', 0.45);
        turned(R, 0, -25, [[1, 12, 1], [2, 13], [2, 12], [2, 10], [2, 7], [1, 4, -1], [2, 3], [2, 4], [6, 3], [2, 5], [3, 8]], STONE);
        R(-11, -26, 22, 1, STONE[6]); R(-10, -27, 20, 1, STONE[2]); R(-10, -26, 20, 2, fed ? '#8E8284' : '#2C2632'); R(-8, -27, 15, 1, fed ? '#B8AEAC' : '#4A4250');
        for (var i = -10; i < 10; i += 5) { R(i, -22, 2, 2, STONE[1]); R(i + 1, -21, 2, 1, STONE[6]); }   /* a ring of cut crescents */
      }), d, 0, -8);
      if (fed) blaze(g, d.sx, d.sy - 26 * d.S + up, d.S, 14, 15, d.now, 5);
    },
    light: function (e) { return flagged(e.gives) ? { r: 74, col: '#FF8A3A', glow: 0.26, flicker: true } : { r: 34, col: '#C8A0A8', glow: 0.1, a: 0.5 }; }
  };
})();
