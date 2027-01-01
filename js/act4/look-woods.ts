/* look-woods.js — what the merged woods room and the shared
   kit the castle's look (look-castle.js) is built on.
   ───────────────────────────────────────────────────────────────────
   The rooms stay DATA in rooms-a.js. This file only draws them, the
   same way summon.js draws b8_arena: entity kinds the engine sorts and
   lights like any other.

     woodsfloor  one per room, at (0,0). Repaints the whole room — ground,
                 lit path, undergrowth, the forest wall, water — from the
                 room's own grid into ONE offscreen canvas at 1px per
                 world unit, once per room. Every frame is a single
                 drawImage plus a handful of animated pixels (water
                 glints). Drawn under everything (floor: true).
     woodsprop   standing set dressing, sorted by foot Y like the player:
                 oaks, pines, a dead tree, stumps, logs, rocks, lanterns,
                 a cold campfire, glowing toadstools, standing stones, a
                 stone lantern, the castle gate. Each sprite is baked
                 once (per variant + seed) and blitted; only flames,
                 smoke and glow pulses are drawn live.
     woodsfx     one per room, on the bottom row so it sorts LAST: the
                 moonbeams and the ground mist, above every sprite and
                 below the engine's light layer.

   SKINS. Some things in these rooms carry logic (a signpost that
   talks, a brazier in an order puzzle, a mirror that turns). They stay
   the engine's own kinds — npc, brazier, plate, altar, sign — so every
   line, flag and puzzle rule runs exactly as before. An entity with a
   `skin` field is drawn by NEU.roomArt.skins[skin] instead of the stock
   prop; an entity without one is untouched. The hook wraps the kind's
   draw/light/width once (installSkins), never its fire.

   PERFORMANCE RULES (the act was reported laggy):
     - nothing static is drawn twice: room paint and sprites are cached
       canvases, blitted at the room scale with smoothing off;
     - no gradients, no shadowBlur, no per-frame allocation in draw();
     - animated overlays are a few fillRects each, and stop entirely
       under prefers-reduced-motion (NEU.engineLook.reduced).          */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds;
  if (!KK) return;

  var T = 16;
  function L() { return NEU.engineLook; }
  /* The room being drawn. d.room is the room for most kinds, but the
     engine hands exits the room's id in the same (reused) object, so
     anything drawn after a door may see a string: ask the API instead. */
  function roomOf(d) {
    if (d && d.room && d.room.grid) return d.room;
    return (d && d.api && d.api.room) || null;
  }
  function still() { var l = L(); return !l || !!l.reduced; }

  /* ── the shared kit ─────────────────────────────────────────────── */
  function hash(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function mkCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }
  /* one cached sprite: fn(R, g) draws around the anchor (the foot point) */
  var sprites = {};
  function sprite(key, w, h, ax, ay, fn) {
    var s = sprites[key];
    if (s) return s;
    var cv = mkCanvas(w, h), g = cv.getContext && cv.getContext('2d');
    s = { cv: cv, w: w, h: h, ax: ax, ay: ay };
    sprites[key] = s;
    if (!g) return s;
    var R: any = function (x, y, ww, hh, c) { g.fillStyle = c; g.fillRect(ax + x, ay + y, ww, hh); };
    R.g = g; R.ax = ax; R.ay = ay;
    fn(R, g);
    return s;
  }
  function blit(g, s, d, dx?, dy?) {
    if (!s || !s.cv) return;
    var S = d.S, sm = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false;
    g.drawImage(s.cv, d.sx - (s.ax - (dx || 0)) * S, d.sy - (s.ay - (dy || 0)) * S, s.w * S, s.h * S);
    g.imageSmoothingEnabled = sm;
  }
  /* rows + palette stamped into a 1x canvas */
  function stamp(R, rows, pal, x, y, flip) {
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r], w = row.length;
      for (var c = 0; c < w; c++) {
        var ch = row.charAt(flip ? w - 1 - c : c);
        if (ch === '.' || !pal[ch]) continue;
        R(x + c, y + r, 1, 1, pal[ch]);
      }
    }
  }
  /* filled pixel ellipse */
  function blob(R, cx, cy, rx, ry, c) {
    for (var y = -ry; y <= ry; y++) {
      var k = 1 - (y * y) / ((ry + 0.5) * (ry + 0.5));
      if (k <= 0) continue;
      var hw = Math.round(rx * Math.sqrt(k));
      R(cx - hw, cy + y, hw * 2 + 1, 1, c);
    }
  }
  /* a live flame at screen px: three stepped tongues and a hot core */
  var FIRE = ['#8A2A10', '#E4602A', '#FFB347', '#FFF2C4'];
  function flame(g, x, y, S, size, now, seed, pal?) {
    var p = pal || FIRE, f = still() ? 1 : (((now / 85) | 0) + seed) % 4, w = [0, 1, 2, 1][f];
    var s = size || 1;
    g.fillStyle = p[0]; g.fillRect(x - 2 * s * S, y - (3 + w) * s * S, 4 * s * S, (3 + w) * s * S);
    g.fillStyle = p[1]; g.fillRect(x - (2 * s - (f & 1)) * S, y - (5 + w) * s * S, (3 * s) * S, (4 + w) * s * S);
    g.fillStyle = p[2]; g.fillRect(x - s * S, y - (6 + w) * s * S, 2 * s * S, (4 + w) * s * S);
    g.fillStyle = p[3]; g.fillRect(x - Math.max(1, s >> 1) * S, y - (3 + (w >> 1)) * s * S, Math.max(1, s) * S, 2 * S);
  }

  /* ── room paint: one canvas per room, built by its painter ────────── */
  var paints = {};
  function roomPaint(room, painter) {
    var c = paints[room.id];
    if (c) return c;
    var cv = mkCanvas(room.w * T, room.h * T), g = cv.getContext && cv.getContext('2d');
    c = { cv: cv, anim: [] };
    paints[room.id] = c;
    if (!g) return c;
    var R: any = function (x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); };
    R.g = g;
    try { painter(R, g, room, c); } catch (err) { if (window.console) console.warn('[neu] paint', room.id, err); }
    return c;
  }
  function drawPaint(g, e, d, c) {
    var S = d.S, ox = d.sx - (e.x + 0.5) * T * S, oy = d.sy - (e.y + 1) * T * S;
    var sm = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false;
    if (g.canvas && g.canvas.width && g.canvas.height) {
      var x0 = Math.max(0, Math.floor(-ox / S) - 24), y0 = Math.max(0, Math.floor(-oy / S) - 24);
      var x1 = Math.min(c.cv.width, Math.ceil(((g.canvas.clientWidth || g.canvas.width) - ox) / S) + 24);
      var y1 = Math.min(c.cv.height, Math.ceil(((g.canvas.clientHeight || g.canvas.height) - oy) / S) + 24);
      if (x1 > x0 && y1 > y0) g.drawImage(c.cv, x0, y0, x1 - x0, y1 - y0, ox + x0 * S, oy + y0 * S, (x1 - x0) * S, (y1 - y0) * S);
    } else g.drawImage(c.cv, ox, oy, c.cv.width * S, c.cv.height * S);
    g.imageSmoothingEnabled = sm;
    return { x: ox, y: oy };
  }
  /* world rect → screen, for the live overlays */
  function W(g, o, S, x, y, w, h, col) {
    g.fillStyle = col;
    g.fillRect(o.x + x * S, o.y + y * S, w * S, h * S);
  }

  /* ── skins: a look for a logic-bearing entity ───────────────────── */
  var skins: any = {};
  function installSkins() {
    if (KK.__roomSkins) return;
    KK.__roomSkins = true;
    ['npc', 'brazier', 'plate', 'altar', 'sign', 'save', 'pickup', 'exit'].forEach(function (t) {
      var k = KK.all[t];
      if (!k) return;
      var draw = k.draw, light = k.light, width = k.width;
      k.draw = function (g, e, d) {
        var s = e.skin && skins[e.skin];
        if (s && s.draw) return s.draw(g, e, d);
        return draw ? draw.apply(this, arguments) : undefined;
      };
      k.light = function (e, d) {
        var s = e.skin && skins[e.skin];
        if (s && s.light) return s.light(e, d);
        return light ? light.apply(this, arguments) : null;
      };
      k.width = function (e, S) {
        var s = e.skin && skins[e.skin];
        if (s && s.width !== undefined) return typeof s.width === 'function' ? s.width(e, S) : s.width;
        return width ? width.apply(this, arguments) : 9;
      };
    });
  }
  installSkins();

  /* ── the shade: a room's static darkness, baked ─────────────────────
     A pre-lit dim layer, the cheap cousin of the engine's dark rooms: the
     room is filled with night at `alpha`, and every light that never moves
     (`lamps`, gathered from the room's props) is cut out of it in three
     stepped bands. One canvas per room and level, one drawImage a frame;
     the engine's own light layer still adds the live glow on top. */
  var shades = {};
  /* `lampsArg` is the lamp array, or a function that gathers it. A function
     is only called on a cache miss, so a caller that asks every frame does
     not rebuild the lamp list every frame. */
  function shadeFor(room, alpha, lampsArg) {
    var key = room.id + ':' + alpha.toFixed(2), c = shades[key];
    if (c) return c;
    var lamps = typeof lampsArg === 'function' ? lampsArg() : lampsArg;
    var cv = mkCanvas(room.w * T, room.h * T), g = cv.getContext && cv.getContext('2d');
    shades[key] = cv;
    if (!g) return cv;
    g.fillStyle = '#06040C'; g.globalAlpha = alpha; g.fillRect(0, 0, cv.width, cv.height);
    g.globalCompositeOperation = 'destination-out';
    var R: any = function (x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); };
    for (var i = 0; i < lamps.length; i++) {
      var L0 = lamps[i], cx = Math.round(L0.x), cy = Math.round(L0.y), r = L0.r;
      var bands = [1, 0.74, 0.5];
      for (var b = 0; b < bands.length; b++) {
        g.globalAlpha = 0.34;
        blob(R, cx, cy, Math.round(r * bands[b]), Math.round(r * bands[b] * 0.8), '#000');
      }
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    return cv;
  }
  /* The player carries a little light of their own through the shade:
     two clipped draws leave a stepped hole round them (no gradient). */
  function drawShade(g, e, d, cv) {
    var S = d.S, ox = d.sx - (e.x + 0.5) * T * S, oy = d.sy - (e.y + 1) * T * S;
    var sm = g.imageSmoothingEnabled, W2 = cv.width * S, H2 = cv.height * S;
    g.imageSmoothingEnabled = false;
    var p = d.api && d.api.player;
    if (!p || !g.clip) { g.drawImage(cv, ox, oy, W2, H2); g.imageSmoothingEnabled = sm; return; }
    var px = ox + p.x * S, py = oy + (p.y - 7) * S, r1 = 16 * S, r2 = 26 * S;
    g.save();
    g.beginPath(); g.rect(ox, oy, W2, H2); g.arc(px, py, r2, 0, Math.PI * 2, true); g.clip('evenodd');
    g.drawImage(cv, ox, oy, W2, H2);
    g.restore();
    g.save();
    g.beginPath(); g.arc(px, py, r2, 0, Math.PI * 2); g.arc(px, py, r1, 0, Math.PI * 2, true); g.clip('evenodd');
    g.globalAlpha = 0.5; g.drawImage(cv, ox, oy, W2, H2);
    g.restore();
    g.imageSmoothingEnabled = sm;
  }

  var A: any = NEU.roomArt = {
    hash: hash, mkCanvas: mkCanvas, sprite: sprite, blit: blit, stamp: stamp, blob: blob,
    flame: flame, roomOf: roomOf, roomPaint: roomPaint, shadeFor: shadeFor, drawShade: drawShade, drawPaint: drawPaint, W: W, still: still,
    skins: skins, installSkins: installSkins,
    /* the paint caches, for tests and for a room edited at runtime */
    _paints: paints, _sprites: sprites,
    forget: function (id) { if (id) delete paints[id]; else { for (var k in paints) delete paints[k]; } }
  };

  /* ══ THE WOODS ═══════════════════════════════════════════════════ */
  /* Ramps run dark to light. All of it is unlit material: js/render/light.ts makes the night. */
  var GRASS = ['#22343A', '#2A4140', '#344F46', '#42604C', '#587656', '#7A9468'];
  var DRY = ['#24353A', '#31443E', '#405443', '#526748', '#6C7C50', '#8C9462'];
  var EARTH = ['#30272A', '#423431', '#56463B', '#6A5746', '#847056', '#A69072'];
  var BARK = ['#17131C', '#2A2129', '#3F3135', '#574541', '#74604F', '#94806A'];
  var DUSK = ['#110F18', '#1E1922', '#2E272D', '#443739', '#5C4C48'];
  var STONE = ['#22222E', '#353845', '#4C515E', '#686F7A', '#8A929A', '#B0B8BA'];
  var ASHLAR = ['#1B1923', '#292632', '#3A3643', '#4D4855', '#67616D', '#8D8690'];
  var WATER = ['#16282F', '#1D363C', '#2A4C4F', '#426A68', '#A4BEBC'];
  var LITTER = ['#5C3438', '#7E4A36', '#9A6A3E'];
  var UNDER = '#0A1318';
  var LEAF: any = {
    teal: ['#0B171C', '#12262B', '#1B383A', '#294F4B', '#41705F', '#6C9A7C'],
    moss: ['#10191A', '#1A2B26', '#294032', '#3E5B3F', '#5F7F50', '#8CA66C'],
    pine: ['#0A141C', '#10222B', '#17323A', '#23484C', '#39675F', '#62907C'],
    rust: ['#1B1217', '#352022', '#552E2A', '#7A4632', '#9A6642', '#AE8458'],
    plum: ['#171120', '#2A1D36', '#432C4C', '#604464', '#80627E', '#A0869A']
  };

  /* smooth value noise, 0..1. A bake asks for neighbour px, so each seed keeps its last cell's corners */
  var cells = [];
  function vn(x, y, s) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var q = cells[s] || (cells[s] = [NaN, 0, 0, 0, 0, 0]);
    if (q[0] !== ix || q[1] !== iy) { q[0] = ix; q[1] = iy; q[2] = hash(ix, iy, s); q[3] = hash(ix + 1, iy, s); q[4] = hash(ix, iy + 1, s); q[5] = hash(ix + 1, iy + 1, s); }
    return (q[2] + (q[3] - q[2]) * fx) * (1 - fy) + (q[4] + (q[5] - q[4]) * fx) * fy;
  }

  /* ── the plants ──────────────────────────────────────────────────── */
  /* Foliage: clusters of 3x2 px leaves. The leaf is the unit of both the silhouette and the shading, so an
     edge is leaves and a light side is leaves. cl = [x, y, r] from the back to the front. */
  function foliage(R, cl, ramp, seed, lift) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i, c;
    for (i = 0; i < cl.length; i++) { c = cl[i]; x0 = Math.min(x0, c[0] - c[2] - 4); x1 = Math.max(x1, c[0] + c[2] + 4); y0 = Math.min(y0, c[1] - c[2]); y1 = Math.max(y1, c[1] + c[2]); }
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
    function hit(px, py) {
      for (var k = cl.length - 1; k >= 0; k--) {
        var q = cl[k], dx = (px - q[0]) / q[2], dy = (py - q[1]) / (q[2] * 0.8), an = Math.atan2(dy, dx);
        if (Math.sqrt(dx * dx + dy * dy) < 0.94 + 0.13 * Math.sin(an * 3 + seed + k * 2) + 0.1 * Math.sin(an * 7 + k * 5)) return k;
      }
      return -1;
    }
    for (var pass = 0; pass < 2; pass++) for (var ly = Math.floor(y0 / 2); ly * 2 < y1 + 3; ly++) for (var lx = Math.floor(x0 / 3) - 1; lx * 3 < x1 + 3; lx++) {
      var X = lx * 3 + (ly & 1 ? 1 : 0) + (ly & 2 ? 1 : 0), Y = ly * 2, k = hit(X + 1.5, Y + 1);
      if (k < 0) continue;
      if (!pass) { R(X + 1, Y + 2, 3, 2, ramp[0]); continue; }
      var q2 = cl[k], ax = (X + 1.5 - q2[0]) / q2[2], ay = (Y + 1 - q2[1]) / (q2[2] * 0.8), h = hash(X + 200, Y + 200, seed);
      var v = 2.25 + lift - ((q2[0] - mx) / rx * 0.5 + (q2[1] - my) / ry * 0.75) * 0.95 - (ax * 0.6 + ay * 0.95) * 2 + (h - 0.5) * 0.7;
      var t = Math.max(ay > 0.55 && k ? 0 : 1, Math.min(5, Math.floor(v)));
      R(X, Y, 3, 2, ramp[t]);
      if (h > 0.6 && t > 1) R(X + 1, Y + 1, 2, 1, ramp[t - 1]);
      if (h < 0.2 && t < 5 && t > 1) R(X, Y, 2, 1, ramp[t + 1]);
    }
  }
  /* clusters packed in a dome, highest first: every lower bough stands in front of the one above and shows its own lit top */
  function dome(cx, cy, rx, ry, n, seed) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = i * 2.39996 + seed, k = Math.sqrt((i + 0.4) / n), r = rx * (0.32 + 0.18 * hash(i, seed, 31));
      out.push([cx + Math.cos(a) * k * (rx - r * 0.7), cy + Math.sin(a) * k * (ry - r * 0.45), r]);
    }
    return out.sort(function (p, q) { return p[1] - q[1]; });
  }
  /* bark: lit left, plates broken by dark seams, roots gripping the ground */
  function trunk(R, w, h, seed, ramp?) {
    var p = ramp || BARK, y, x, l, r, f;
    for (y = -h; y < 0; y++) {
      f = y > -3 ? 3 : y > -5 ? 2 : y > -9 ? 1 : 0;
      l = -(w >> 1) - f; r = l + w + f * 2;
      for (x = l; x < r; x++) {
        var u = (x - l) / (r - l), t = u < 0.16 ? 4 : u < 0.5 ? 3 : u < 0.8 ? 2 : 1;
        if (hash(x + 50, Math.floor((y + 200 + x * 3) / 5), seed) < 0.24) t--;
        R(x, y, 1, 1, p[Math.max(0, t)]);
      }
    }
    var L0 = -(w >> 1) - 3;
    R(L0 - 3, -2, 4, 2, p[2]); R(L0 - 3, -2, 3, 1, p[4]); R(L0 - 5, -1, 3, 1, p[2]);
    R(L0 + w + 5, -2, 4, 2, p[1]); R(L0 + w + 5, -2, 3, 1, p[2]); R(L0 + w + 8, -1, 3, 1, p[1]);
    R(L0 + 3, 0, 3, 1, p[2]); R(L0 + w, 0, 4, 1, p[1]);
  }
  /* a conifer: skirts of drooping boughs, each one in the shade of the one above */
  function conifer(R, w, H, n, ramp, seed) {
    var i, x, y, th = (H - 6) / (n * 0.62 + 0.38), step = th * 0.62;
    for (i = n - 1; i >= 0; i--) {
      var ty = -H + i * step, tw = Math.max(3, w * (0.34 + 0.66 * (i + 1) / n)), lean = ((hash(i, seed, 3) * 3) | 0) - 1;
      for (x = -Math.round(tw); x <= tw; x++) {
        var u = Math.abs(x) / tw, bough = Math.floor((x + 60 + i * 2) / 4), bp = (x + 60 + i * 2) % 4;
        var top = Math.round(ty + u * u * th * 0.35 + u * th * 0.5), bot = Math.round(ty + th - 1 - u * 1.5 + (bp === 1 || bp === 2 ? 2 : 0) + hash(bough, i, seed) * 2);
        for (y = top; y <= bot; y++) {
          var d = (y - top) / Math.max(1, bot - top), v = 3.5 - d * 2.2 - (x / tw) * 1.25 - i / n * 0.35;
          if (i && y < ty + step * 0.65 && u < 0.62) v -= 1.2;
          if (hash(bough, Math.floor((y + 100 - Math.abs(x)) / 3), seed) < 0.34) v -= 0.9;
          if (bp === 1 && y >= bot - 1 && x < tw * 0.3) v += 1.4;
          R(x + lean, y, 1, 1, ramp[Math.max(0, Math.min(5, Math.floor(v)))]);
        }
      }
    }
    R(0, -H - 2, 1, 3, ramp[4]);
  }

  /* sizes: half width, crown half height, trunk under the crown, trunk width, clusters */
  var BROAD = [[10, 8, 7, 4, 6], [14, 11, 10, 5, 9], [19, 14, 13, 7, 12], [25, 18, 15, 9, 16]];
  /* half width, height, skirts */
  var CONE = [[8, 27, 3], [11, 39, 4], [14, 52, 5], [17, 68, 6]];
  function treeH(kind, z) { return kind === 'c' ? CONE[z][1] + 2 : BROAD[z][2] + BROAD[z][1] * 2; }
  function tree(kind, z, hue, v) {
    var b, W0, H0 = treeH(kind, z) + 10;
    if (kind === 'c') {
      b = CONE[z]; W0 = b[0] + 8;
      return sprite('tree:c' + z + hue + v, W0 * 2, H0 + 4, W0, H0, function (R) { trunk(R, 3 + (z > 1 ? 2 : 0), 12, v, DUSK); conifer(R, b[0], b[1], b[2], LEAF[hue], v + z * 7); });
    }
    b = BROAD[z]; W0 = b[0] + 12;
    return sprite('tree:b' + z + hue + v, W0 * 2, H0 + 4, W0, H0, function (R) {
      trunk(R, b[3], b[2] + b[1], v, DUSK);
      foliage(R, dome(0, -b[2] - b[1], b[0], b[1], b[4], v * 1.7 + z), LEAF[hue], v + z * 5, v * 0.3 - 0.6);
    });
  }
  function bushSprite(z, hue, v) {
    var rx = [7, 10, 13][z], ry = [5, 7, 8][z];
    return sprite('bushy' + z + hue + v, rx * 2 + 14, ry * 2 + 12, rx + 7, ry * 2 + 8, function (R) {
      foliage(R, dome(0, -ry, rx, ry, 5 + z * 2, v * 2.1 + z), LEAF[hue], v * 3 + z, 1.1);
      if (v % 3 === 1) for (var i = 0; i < 4 + z; i++) { var bx = ((hash(i, v, 5) - 0.5) * rx * 1.3) | 0, by = -2 - ((hash(i, v, 6) * ry * 1.3) | 0); R(bx, by, 2, 2, '#7A3A52'); R(bx, by, 1, 1, '#A86A7E'); }
    });
  }
  /* a fern: fronds arching out of one root, the middle ones behind, leaflets hanging from each rib */
  function fern(R, x, y, n, len, p, seed) {
    for (var o = 0; o < n; o++) {
      var k = o & 1 ? (n >> 1) + ((o + 1) >> 1) : (n >> 1) - (o >> 1), s = (k / (n - 1) - 0.5) * 2, L0 = len * (0.85 + hash(k, seed, 7) * 0.3), up = L0 * (0.95 - Math.abs(s) * 0.35), dim = Math.abs(s) < 0.5 ? 1 : 0;
      for (var i = 1; i <= L0; i++) {
        var u = i / L0, fx = Math.round(x + s * i * 1.15), fy = Math.round(y - up * (2.1 * u - 1.25 * u * u)), w = Math.max(1, Math.round((1 - u) * 3.2 + 0.4) - (i & 1));
        R(fx, fy + 1, 1, w, p[2 - dim]); if (w > 2) R(fx, fy + w, 1, 1, p[1 - dim]);
        R(fx, fy, 1, 1, p[(u > 0.6 ? 4 : 3) - dim]);
      }
    }
  }
  function fernSprite(z, v) {
    return sprite('fern' + z + v, 30, 22, 15, 19, function (R) {
      fern(R, 0, 0, z ? 7 : 5, z ? 12 : 8, v & 1 ? GRASS : LEAF.moss, v);
    });
  }

  /* one tile of split-rail fence: 0 whole, 1 the top rail fallen, 2 the last post */
  function railSprite(k) {
    return sprite('rail' + k, 24, 24, 4, 20, function (R) {
      if (k < 2) {
        R(1, -6, 16, 2, EARTH[3]); R(1, -6, 16, 1, EARTH[4]); R(1, -4, 16, 1, EARTH[0]);
        for (var i = 0; i < 16; i++) { var y = k ? -11 + (i * 0.55 | 0) : -12; R(1 + i, y, 1, 2, EARTH[3]); R(1 + i, y, 1, 1, EARTH[4]); R(1 + i, y + 2, 1, 1, EARTH[0]); }
      }
      R(-2, -15, 4, 16, EARTH[2]); R(-2, -15, 1, 16, EARTH[4]); R(1, -15, 1, 16, EARTH[0]); R(-2, -16, 3, 1, EARTH[5]);
      moss(R, -2, -15, 4);
    });
  }

  /* small ground stamps */
  var TUFT = [
    ['...h.', 'h..m.', 'm.hmh', 'mhmmm', '.mdm.'],
    ['.h..', '.m.h', 'hmmm', '.md.'],
    ['h.h', 'mhm', '.d.'],
    ['..h...', '..m..h', 'h.mh.m', 'mhmmhm', '.mdmm.'],
    ['h....h.', 'mh..hm.', '.mhmm.h', '.mmdmm.', '..dd...']
  ];
  var CLOVER = ['.ab..', 'abba.', '.ba.a', '...ab'];
  var PEBBLE = [['.ll.', 'lmmd', 'dmdd', '.ss.'], ['lll..', 'lmmmd', 'mmmdd', '.dds.'], ['ll', 'md', 'ss']];
  var REED = ['...h....', 'b..h..h.', 'b..m..m.', 'm.hm.bm.', 'm.mm.bm.', 'm.md.mm.', '.mmd.md.', '.mdmdmd.'];

  /* ── the room ────────────────────────────────────────────────────── */
  function paintWoods(R, g, room, c, opts?) {
    opts = opts || {};
    var Wd = room.w, Ht = room.h, x, y, i, X, Y, h;
    /* the painter's own copy of the grid: a one-tile hole in a trail is trail; a lone ',' is stepping stones ('o'), a lone 'm' grass */
    var grid = room.grid.map(function (row, gy) {
      return row.replace(/[.,m]/g, function (ch, gx) {
        function q(a, b) { return ((room.grid[gy + b] || '').charAt(gx + a)); }
        function trail(a, b) { return ',mL'.indexOf(q(a, b) || '#') >= 0; }
        if (ch === '.') return (q(0, -1) === ',' && q(0, 1) === ',') || (q(-1, 0) === ',' && q(1, 0) === ',') ? ',' : ch;
        if (trail(0, -1) || trail(0, 1) || trail(-1, 0) || trail(1, 0)) return ch;
        return ch === 'm' ? '.' : q(0, -2) === ',' || q(0, 2) === ',' || q(-2, 0) === ',' || q(2, 0) === ',' ? ',' : 'o';
      });
    });
    function at(xx, yy) {
      if (xx < 0 || yy < 0 || yy >= Ht) return '#';
      var r = grid[yy];
      return xx >= r.length ? '#' : r.charAt(xx);
    }
    function wood(xx, yy) { return '#~T|'.indexOf(at(xx, yy)) >= 0; }
    var skip = opts.skip || function () { return false; };
    /* how much of a set of tiles is at a px: smooth between tile centres, so an edge is a curve and not a grid */
    function field(set) {
      var mw = Wd + 8, is = new Uint8Array(mw * (Ht + 8)), k;   /* four tiles of margin: nothing below looks further out */
      for (k = 0; k < is.length; k++) is[k] = set.indexOf(at(k % mw - 4, (k / mw | 0) - 4)) >= 0 ? 1 : 0;
      return function (px, py) {
        var qx = px / T - 0.5, qy = py / T - 0.5, ix = Math.floor(qx), iy = Math.floor(qy), fx = qx - ix, fy = qy - iy, q = (iy + 4) * mw + ix + 4;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        var a = is[q], b = is[q + 1], e = is[q + mw], f = is[q + mw + 1];
        return (a + (b - a) * fx) * (1 - fy) + (e + (f - e) * fx) * fy;
      };
    }
    /* a yes or no about a px that its neighbours ask for again */
    function once(fn) {
      var w = Wd * T + 32, seen = new Uint8Array(w * (Ht * T + 32));
      return function (px, py) { var i = (py + 16) * w + px + 16; return (seen[i] || (seen[i] = fn(px, py) ? 2 : 1)) === 2; };
    }
    /* the ground, px by px, goes down in one piece before anything stands on it. col returns null to leave what is there */
    var px32 = new Uint32Array(Wd * T * Ht * T), inks: any = {};
    function fill(tx, ty, col) {
      for (var py = ty * T; py < ty * T + T; py++) for (var px = tx * T, was = null, ink = 0; px < tx * T + T; px++) {
        var now = col(px, py), n;
        if (!now) continue;
        if (now !== was) { was = now; n = parseInt(now.slice(1), 16); ink = inks[now] || (inks[now] = (255 << 24 | (n & 255) << 16 | (n & 65280) | n >> 16) >>> 0); }
        px32[py * Wd * T + px] = ink;
      }
    }
    function near(tx, ty, set) { for (var b = -1; b < 2; b++) for (var a = -1; a < 2; a++) if (set.indexOf(at(tx + a, ty + b)) >= 0) return true; return false; }

    /* 1. ground: broad drifts of grass whose edges are blades, leaf mould under the trees, black where the wood closes.
       The wood's edge is a curve of its own, not the tile's. */
    var shadeF = field('#~|'), deepF = field('#');
    function drift(px, py) { return vn(px / 52, py / 34, 3) * 0.6 + vn(px / 17, py / 11, 4) * 0.4; }
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (!near(x, y, '.,mowL~T')) { fill(x, y, function () { return UNDER; }); continue; }
      var edge = near(x, y, '#~|');   /* open turf needs no wood sums */
      fill(x, y, function (px, py) {
        var col = px >> 1, by = py + ((hash(col, 7, 5) * 5) | 0), rag = edge ? (vn(px / 6, py / 5, 10) - 0.5) * 0.5 : 0, sf = edge ? shadeF(px, py) : 0;
        if (edge && deepF(px, py) + rag * 1.1 > 0.74) return UNDER;
        if (sf + rag > 0.62) return vn(px / 9, py / 3, 9) > 0.6 ? '#2B2C30' : vn(px / 9, py / 3, 9) < 0.25 ? '#1A2126' : '#22282C';
        var n = drift(px, by) - sf * 0.3, t = n < 0.24 ? 0 : n < 0.47 ? 1 : n < 0.68 ? 2 : 3;
        /* the grass lies flat and calm; only in swirls does the nap show, leaning with the wind */
        var ramp = vn(px / 46, by / 30, 48) + vn(px / 12, by / 8, 49) * 0.25 > 0.78 ? DRY : GRASS;
        if (vn(px / 21, py / 13, 47) < 0.56) return ramp[t];
        var lean = px + (py >> 1), w = hash(lean >> 1, (py + ((hash(lean >> 1, 3, 6) * 3) | 0)) / 3 | 0, 11);
        return ramp[w < 0.12 && t ? t - 1 : w > 0.88 ? t + 1 : t];
      });
    }
    /* 2. the paths: ',' is worn earth, 'm' the same track gone back to moss */
    var pathF = field(',L'), mossF = field('m'), rows = [[pathF, ','], [mossF, 'm']];
    rows.forEach(function (row: any) {
      var F = row[0], moss = row[1] === 'm';
      /* does the track go on both ways from here? where it does not it breaks up into the grass and has no ruts */
      function run(px, py) { return (F(px - 14, py) > 0.3 && F(px + 14, py) > 0.3) || (F(px, py - 14) > 0.3 && F(px, py + 14) > 0.3); }
      var on = once(function (px, py) { return (run(px, py) ? 0 : (vn(px / 5, py / 4, 15) - 0.6) * 0.8) + F(px, py) + (moss ? pathF(px, py) : mossF(px, py)) * 0.6 + (vn(px / 6, py / 5, 12) - 0.5) * 0.3 + (vn(px / 23, py / 19, 13) - 0.5) * 0.45 > 0.5; });
      for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) if (near(x, y, row[1]) && at(x, y) !== '#') fill(x, y, function (px, py) {
        if (!on(px, py)) return null;
        if (!on(px, py - 2) || !on(px - 1, py)) return EARTH[moss ? 1 : 0];
        if (!on(px, py + 1)) return EARTH[moss ? 2 : 3];
        var v = F(px, py), n = vn(px / 9, py / 4, 14);
        if (moss && vn(px / 8, py / 6, 16) > 0.34) return n > 0.66 ? '#5A7C4C' : n > 0.3 ? '#48683F' : '#385438';
        if (v > 0.74 && v < 0.84 && run(px, py)) return EARTH[1];
        if (v > 0.84 && v < 0.88 && run(px, py)) return EARTH[3];
        return EARTH[n > 0.7 ? 3 : n < 0.2 ? 1 : 2];
      });
    });
    /* 3. water: a cut bank to the north, a shallow lip, long slow streaks */
    var waterF = field('wL');
    var wet = once(function (px, py) { return waterF(px, py) + (vn(px / 9, py / 7, 20) - 0.5) * 0.24 > 0.5; });
    c.water = [];
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(x, y) === 'w') c.water.push(x, y);
      if (!near(x, y, 'w')) continue;
      fill(x, y, function (px, py) {
        if (!wet(px, py)) return !wet(px, py + 3) && !wet(px, py - 3) && !wet(px + 3, py) && !wet(px - 3, py) ? null
          : wet(px, py - 1) ? EARTH[3] : wet(px, py + 1) ? GRASS[4] : wet(px + 1, py) || wet(px - 1, py) ? EARTH[1] : EARTH[2];
        if (!wet(px, py - 2)) return EARTH[1];
        if (!wet(px, py - 4)) return EARTH[0];
        if (!wet(px, py - 6)) return WATER[0];
        if (!wet(px, py + 2) || !wet(px + 2, py) || !wet(px - 2, py)) return WATER[3];
        if (!wet(px, py + 5) || !wet(px + 4, py) || !wet(px - 4, py)) return WATER[2];
        var n = vn(px / 19, py / 2.4, 22);
        return WATER[n > 0.74 ? 2 : n > 0.4 ? 1 : 0];
      });
    }
    if (window.ImageData) g.putImageData(new ImageData(new Uint8ClampedArray(px32.buffer), Wd * T, Ht * T), 0, 0);
    /* 4. fallen logs over the water (tile 'L', walkable): two trunks side by side */
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      if (at(x, y) !== 'L') continue;
      var ew = 'wL'.indexOf(at(x, y - 1)) >= 0 && 'wL'.indexOf(at(x, y + 1)) >= 0 && at(x, y - 1) !== 'L' && at(x, y + 1) !== 'L';
      if (at(x - 1, y) === 'L' || at(x + 1, y) === 'L') ew = true;
      bridge(R, x, y, ew, ew ? at(x - 1, y) !== 'L' : at(x, y - 1) !== 'L', ew ? at(x + 1, y) !== 'L' : at(x, y + 1) !== 'L');
    }
    /* 5. what grows on the ground, in drifts, thicker at the trees */
    for (y = 0; y < Ht * 2; y++) for (x = 0; x < Wd * 2; x++) {
      X = x * 8 + ((hash(x, y, 40) * 6) | 0); Y = y * 8 + ((hash(x, y, 41) * 6) | 0);
      var ch = at(x >> 1, y >> 1);
      if (ch === '#' || ch === 'w' || ch === 'L' || ch === '|') continue;
      h = hash(x, y, 42);
      var pf = pathF(X + 2, Y + 3), sh = shadeF(X, Y), d = vn(X / 34, Y / 24, 43), n = drift(X, Y) > 0.56 ? 1 : 0;
      if (pf > 0.6) { if (h < 0.2) stamp(R, PEBBLE[(h * 15) | 0], { l: EARTH[5], m: EARTH[4], d: EARTH[3], s: EARTH[0] }, X, Y, h < 0.1); continue; }
      if (pf > 0.24 || mossF(X + 2, Y + 3) > 0.3) {
        if (h < 0.62) stamp(R, TUFT[1 + ((h * 5) | 0) % 2], { h: GRASS[4], m: GRASS[3], d: GRASS[1] }, X, Y, x & 1);
        else if (mossF(X, Y) > 0.4 && h < 0.86) R(X, Y, 3, 2, LITTER[(h * 60 | 0) % 3]);
        continue;
      }
      if (d > 0.56 && h < 0.7) stamp(R, TUFT[(h * 40 | 0) % 5], { h: GRASS[h < 0.06 ? 5 : h < 0.3 ? 4 : 3], m: GRASS[h < 0.3 ? 3 : 2 + n], d: GRASS[n] }, X, Y, x & 1);
      else if (d < 0.3 && vn(X / 16, Y / 12, 44) > 0.6) stamp(R, CLOVER, { a: '#4E7A52', b: '#689468' }, X, Y, x & 1);
      else if (sh > 0.2 && h < 0.34) { R(X, Y, 3, 2, LITTER[(h * 90 | 0) % 3]); R(X + 1, Y + 1, 2, 1, LITTER[0]); }
      else if (h > 0.985) { stamp(R, PEBBLE[1], { l: STONE[4], m: STONE[3], d: STONE[2], s: GRASS[0] }, X, Y, false); }
      else if (h > 0.955 && d > 0.4) for (i = 0; i < 3; i++) { var fx = X + ((hash(x, i, 45) * 9) | 0), fy = Y + ((hash(y, i, 46) * 7) | 0); R(fx, fy + 1, 1, 3, GRASS[3]); R(fx - 1, fy, 3, 1, '#A9A4C4'); R(fx, fy - 1, 1, 3, '#C4C0DA'); R(fx, fy, 1, 1, '#A8905A'); }
    }
    for (i = 0; i < c.water.length; i += 2) {
      x = c.water[i]; y = c.water[i + 1]; h = hash(x, y, 82);
      if (at(x, y - 1) !== 'w' && at(x, y - 1) !== 'L' && h < 0.42) stamp(R, REED, { h: GRASS[4], m: GRASS[3], d: GRASS[1], b: EARTH[3] }, x * T + 1 + ((h * 16) | 0), y * T - 4, h < 0.2);
      else if (h > 0.86) { X = x * T + 3; Y = y * T + 8; R(X + 1, Y, 6, 1, '#4E7A5A'); R(X, Y + 1, 5, 2, '#3E664E'); R(X + 6, Y + 1, 2, 2, '#3E664E'); R(X + 1, Y + 3, 6, 1, WATER[0]); if (h > 0.95) { R(X + 3, Y - 1, 3, 2, '#B8A8C8'); R(X + 4, Y - 2, 1, 1, '#D8CCE0'); } }
    }
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) if (at(x, y) === 'o') for (i = 0; i < 3; i++)
      blit1(R, sprite('step' + i, 20, 12, 10, 8, function (R2) { mass(R2, SUNK[i], -5, EARTH, i + 3); }), x * T + 8 + [-3, 4, -2][i], y * T + 3 + i * 6);
    /* 6. what the room's areas add to the ground: masonry, the ring, roots */
    if (opts.extra) opts.extra(R, g, at);

    /* 7. everything that stands, back to front. `front` keeps the parts that lean over open ground behind them, so
       woodsfx can put them over the player. */
    var list = [], busy = {}, es = room.entities || [], fc = mkCanvas(cvW(), cvH()), fg = fc.getContext && fc.getContext('2d');
    function cvW() { return Wd * T; }
    function cvH() { return Ht * T; }
    for (i = 0; i < es.length; i++) if (es[i].t !== 'woodsfloor' && es[i].t !== 'woodsfx' && es[i].t !== 'trigger') busy[es[i].x + ',' + es[i].y] = 1;
    function put(s, px, py, cut, off?) { list.push({ s: s, x: Math.round(px), y: Math.round(py), cut: cut, h: s.h - (off || 0) }); }
    function clearAbove(tx, ty, w2, n2) { for (var b = 1; b <= n2; b++) for (var a = -w2; a <= w2; a++) if (busy[(tx + a) + ',' + (ty - b)]) return false; return true; }
    function clearRow(tx, ty) { for (var a = -3; a < 4; a++) if (busy[(tx + a) + ',' + ty] || busy[(tx + a) + ',' + (ty + 1)]) return false; return true; }
    function hueAt(tx, ty, h2) { return h2 < 0.012 ? 'rust' : h2 < 0.02 ? 'plum' : vn(tx / 6, ty / 5, 60) + h2 * 0.3 > 0.62 ? 'moss' : 'teal'; }
    for (y = 0; y < Ht; y++) for (x = 0; x < Wd; x++) {
      var t = at(x, y);
      if ('#~T'.indexOf(t) < 0 || skip(x, y)) continue;
      h = hash(x, y, 61); X = x * T + 8; Y = y * T + T - 1;
      var h2 = hash(x, y, 62), h3 = hash(x, y, 63), v = (h3 * 3) | 0, up = 0, front = !wood(x, y + 1) || skip(x, y + 1);
      while (up < 5 && (y - up - 1 < 0 || (wood(x, y - up - 1) && !skip(x, y - up - 1)))) up++;
      if (t === '~') {
        if (!wood(x, y - 1) && !wood(x, y + 1) && (at(x - 1, y) === '~' || at(x + 1, y) === '~') && clearRow(x, y)) {   /* a lone row is an old fence the hedge has eaten */
          put(railSprite(at(x + 1, y) !== '~' ? 2 : v & 1), x * T, Y - 3, 20);
          if (h < 0.55) put(bushSprite(h2 < 0.3 ? 1 : 0, h2 < 0.6 ? 'teal' : 'moss', v), X + h3 * 8 - 4, Y, 20);
          else put(fernSprite(0, v), X - 3, Y, 20);
          continue;
        }
        var lo = up ? 0 : 1;   /* nothing tall at the north rim: open floor is right behind it */
        if (h < 0.5) put(bushSprite(lo ? 0 : 1, h2 < 0.05 ? 'rust' : h2 < 0.6 ? 'teal' : 'moss', v), X + h3 * 6 - 3, Y - 1, front ? 20 : 0);
        else if (h < 0.86 || lo) { put(fernSprite(lo ? 0 : 1, v), X - 4, Y - 3, front ? 20 : 0); put(fernSprite(0, v + 1), X + 5, Y, front ? 20 : 0); }
        else if (h < 0.92) put(tree('c', 0, 'pine', v), X, Y, front ? 20 : 0);
        else if (h < 0.96) put(WPROP.stump(), X, Y - 1, 20);
        else put(WPROP.rock({ seed: v }), X, Y - 1, 20);
        if (h2 > 0.45) put(bushSprite(0, h3 < 0.5 ? 'moss' : 'teal', v), X + (h3 < 0.5 ? -6 : 6), Y + 1 - (front ? 0 : 5), front ? 20 : 0);
        continue;
      }
      var room2 = up * T + T + (up || t === 'T' ? 8 : 6), free = (t === 'T' || front) && up === 0 && !skip(x, y - 1);
      if (up === 5 || y < 4) room2 = Math.min(room2, y * T + T + (y ? 6 : 14));
      if (free) room2 = clearAbove(x, y, 1, 3) ? 56 : clearAbove(x, y, 1, 1) ? 30 : 20;
      var kind = vn(x / 5, y / 4, 64) + h2 * 0.35 > 0.76 ? 'c' : 'b', z = h < 0.16 ? 0 : h < 0.5 ? 1 : h < 0.86 ? 2 : 3;
      if (t === 'T' && at(x - 1, y) === 'T') z = Math.min(z, 1); else if (t === 'T') z = 3;
      else if (!front && h3 < 0.14) continue;
      if (!wood(x - 1, y) || !wood(x + 1, y)) z = Math.min(z, free ? 2 : 1);
      while (z >= 0 && treeH(kind, z) > room2) z--;
      var jx = (h2 * 11 | 0) - 5;
      if (!wood(x - 1, y)) jx = Math.max(1, jx);
      if (!wood(x + 1, y)) jx = Math.min(-1, jx);
      if (z < 0) put(bushSprite(1, h2 < 0.55 ? 'teal' : 'moss', v), X + jx, Y, front ? 20 : 0);
      else put(tree(kind, z, kind === 'c' ? (h2 < 0.75 ? 'pine' : 'teal') : hueAt(x, y, h2), v), X + jx, Y - (at(x, y + 1) !== '#' ? 0 : (h3 * 7) | 0), front ? 20 : 0, at(x, y + 1) !== '#' || skip(x, y + 1) ? 0 : kind === 'c' ? 9 : BROAD[z][2] + 4);
      if (t === '#' && !front && (!wood(x - 1, y) || !wood(x + 1, y)) && h3 < 0.85) put(h3 < 0.5 ? bushSprite(0, h2 < 0.5 ? 'teal' : 'moss', v) : fernSprite(0, v), X + (wood(x - 1, y) ? 10 : -10) * (0.5 + h2 * 0.5), Y - 2, 0);
      if (t === 'T') put(h3 < 0.5 ? bushSprite(0, 'moss', v) : fernSprite(1, v), X + (h2 < 0.5 ? -7 : 6), Y + 1, 20);
      else if (front && h3 > 0.45) { if (h3 < 0.7) put(fernSprite(0, v), X - jx, Y + 1, 20); else if (h3 < 0.86) put(bushSprite(0, 'moss', v), X - jx, Y + 1, 20); }
    }
    list.sort(function (p, q) { return p.y - q.y; });
    for (i = 0; i < list.length; i++) {
      var o = list[i], s = o.s, ox = o.x - s.ax, oy = o.y - s.ay, keep = s.ay - o.cut;
      g.drawImage(s.cv, 0, 0, s.w, o.h, ox, oy, s.w, o.h);
      if (fg && fg.drawImage && keep > 0) fg.drawImage(s.cv, 0, 0, s.w, Math.min(s.h, keep), ox, oy, s.w, Math.min(s.h, keep));
    }
    c.front = fc;
  }

  /* one tile of log bridge */
  function bridge(R, tx, ty, ew, start, end) {
    var X = tx * T, Y = ty * T, k, i;
    function r(a, b, w, h, c) { if (ew) R(X + a, Y + b, w, h, c); else R(X + b, Y + a, h, w, c); }
    for (k = 0; k < 2; k++) {
      var o = k * 8, a0 = start ? -3 - k : 0, a1 = T + (end ? 4 - k * 2 : 0);
      r(a0, o, a1 - a0, 8, BARK[3]); r(a0, o, a1 - a0, 1, BARK[5]); r(a0, o + 1, a1 - a0, 2, BARK[4]);
      r(a0, o + 5, a1 - a0, 2, BARK[2]); r(a0, o + 7, a1 - a0, 1, BARK[0]);
      for (i = 0; i < 3; i++) r(((hash(tx + k, ty, 190 + i) * 11) | 0), o + 2 + i, 4, 1, BARK[i === 1 ? 2 : 3 - (i >> 1)]);
      if (start) { r(a0, o + 1, 3, 6, EARTH[4]); r(a0, o + 2, 2, 4, EARTH[3]); r(a0, o + 3, 1, 2, EARTH[1]); }
      if (end) { r(a1 - 3, o + 1, 3, 6, EARTH[4]); r(a1 - 2, o + 2, 2, 4, EARTH[3]); r(a1 - 1, o + 3, 1, 2, EARTH[1]); }
    }
    if (hash(tx, ty, 196) < 0.7) { i = (hash(tx, ty, 197) * 8) | 0; r(i, 1, 5, 2, '#4A6C44'); r(i + 1, 1, 3, 1, '#6A8E58'); r(i + 2, 3, 2, 1, '#3A5638'); }
  }

  /* ── what the areas add ──────────────────────────────────────────── */
  /* coursed stone, every block with its own edge */
  function masonry(R, x0, y0, w, h, bw, bh, ramp, seed) {
    R(x0, y0, w, h, ramp[0]);
    for (var y = y0, r = 0; y < y0 + h; y += bh, r++) for (var x = x0 - ((r & 1) * bw >> 1) - ((hash(r, seed, 1) * 3) | 0), k = 0; x < x0 + w; k++) {
      var b = bw - 2 + ((hash(k, r, seed) * 5) | 0), a0 = Math.max(x, x0), a1 = Math.min(x + b - 1, x0 + w), hh = Math.min(bh - 1, y0 + h - y), t = hash(k, r, seed + 1);
      if (a1 > a0 && hh > 1) {
        var m = t < 0.2 ? 1 : t > 0.86 ? 3 : 2;
        R(a0, y, a1 - a0, hh, ramp[m]); R(a0, y, a1 - a0, 1, ramp[m + 1]); R(a0, y, 1, hh, ramp[m + 1]);
        R(a0 + 1, y + hh - 1, a1 - a0 - 1, 1, ramp[m - 1]);
        if (t > 0.45 && t < 0.52) { R(a0 + 2, y + 1, 1, 2, ramp[0]); R(a0 + 3, y + 3, 1, 2, ramp[0]); }
      }
      x += b;
    }
  }
  function crenels(R, x0, w, y, ramp) {
    for (var i = x0; i < x0 + w; i += 11) { var cw = Math.min(7, x0 + w - i); R(i, y, cw, 6, ramp[3]); R(i, y, cw, 1, ramp[5]); R(i, y, 1, 6, ramp[4]); R(i + cw - 1, y + 1, 1, 5, ramp[1]); }
    R(x0, y + 6, w, 2, ramp[4]); R(x0, y + 8, w, 1, ramp[0]);
  }
  /* a lancet window; lit ones shine by themselves */
  function lancet(R, x, y, on, ramp) {
    R(x - 1, y + 1, 7, 11, ramp[4]); R(x, y, 5, 1, ramp[4]); R(x, y + 1, 5, 10, ramp[0]); R(x - 2, y + 12, 9, 1, ramp[5]);
    if (!on) { R(x + 2, y + 2, 1, 8, ramp[1]); return; }
    R(x + 1, y + 2, 3, 8, '#F0A038'); R(x + 1, y + 5, 3, 3, '#FFC458'); R(x + 2, y + 1, 1, 10, '#6A3A1C'); R(x + 1, y + 5, 3, 1, '#6A3A1C');
  }
  function ivy(R, x, y, h, seed) {
    var cl = [];
    for (var i = 0; i * 5 < h; i++) cl.unshift([x + (hash(i, seed, 2) - 0.5) * 6, y + i * 5, 5.5 - i * 5 / h * 2.5]);
    foliage(R, cl, LEAF.moss, seed, 0.4);
  }
  /* the castle's north wall over the fork and the ridge: a plinth one tile high (the part the light engine calls a
     wall face), the curtain, two towers and the gatehouse the engine's own door stands in */
  function castleWall(R, x0, x1, gate, towers) {
    var X0 = x0 * T, W0 = (x1 - x0 + 1) * T, i, k;
    masonry(R, X0, 9, W0, 23, 13, 7, ASHLAR, 11 + x0);
    crenels(R, X0, W0, 0, ASHLAR);
    for (i = X0 + 14, k = 0; i < X0 + W0 - 8; i += 31, k++) lancet(R, i, 13, hash(k, x0, 9) < 0.55, ASHLAR);
    masonry(R, X0, 32, W0, 16, 18, 8, ASHLAR, 31 + x0);
    R(X0, 31, W0, 1, ASHLAR[5]); R(X0, 32, W0, 1, ASHLAR[4]); R(X0, 47, W0, 1, ASHLAR[0]);
    towers.concat([gate * T - 30, gate * T + T + 6]).forEach(function (tx, n) {
      masonry(R, tx, 8, 24, 40, 9, 8, ASHLAR, 51 + n);
      R(tx - 1, 0, 26, 7, ASHLAR[3]); R(tx - 1, 0, 26, 1, ASHLAR[5]); R(tx - 1, 7, 26, 2, ASHLAR[0]);
      R(tx, 9, 2, 39, ASHLAR[4]); R(tx + 2, 9, 1, 39, ASHLAR[3]); R(tx + 20, 9, 4, 39, ASHLAR[1]); R(tx + 23, 9, 1, 39, ASHLAR[0]);
      R(tx - 2, 41, 28, 7, ASHLAR[2]); R(tx - 2, 41, 28, 1, ASHLAR[5]); R(tx + 19, 42, 7, 6, ASHLAR[1]);
      lancet(R, tx + 9, 16, n !== 1, ASHLAR);
    });
    var gx = gate * T;
    R(gx - 6, 2, T + 12, 46, ASHLAR[2]); R(gx - 6, 2, T + 12, 2, ASHLAR[5]);
    for (i = 6; i < 46; i += 7) { R(gx - 6, i, 5, 6, ASHLAR[3 + ((i / 7) & 1)]); R(gx + T + 1, i, 5, 6, ASHLAR[2 + ((i / 7) & 1)]); }
    R(gx - 1, 10, T + 2, 38, '#120D18');
    for (i = X0 + 8, k = 0; i < X0 + W0; i += 27, k++) if (hash(k, x0, 71) < 0.62 && Math.abs(i - gx - 8) > 40) ivy(R, i, 6, 14 + hash(k, x0, 72) * 26, k + x0);
  }
  var SIGN = [['sss', 's..', 's.s', 's.s'], ['s.s', '.s.', '.s.', 'sss'], ['.s..', 's.s.', '.s.s', '..s.']];   /* cut in the ring stones, worn */
  var DRESS: any = {
    /* the clearing: a ring of kerb stones laid flush with the turf, some lost, toadstools in the gaps */
    a1_clearing: function (R, g, ax, ay, room, at) {
      var cx = (ax + 10) * T + 8, cy = (ay + 7) * T + 6, RX = 64, RY = 42, N = 26, i, a, x, y;
      function grass(px, py) { return at(px >> 4, py >> 4) === '.' && at(px >> 4, (py + 5) >> 4) === '.' && at(px >> 4, (py - 5) >> 4) === '.'; }
      function slab(px, py) {   /* which stone a px belongs to, -1 for turf */
        var dx = (px + 0.5 - cx) / RX, dy = (py + 0.5 - cy) / RY, an = (Math.atan2(dy, dx) / Math.PI / 2 + 1) % 1 * N, n = an | 0, f = an - n, q = Math.sqrt(dx * dx + dy * dy);
        if (hash(n, 1, 203) < 0.2 || f < 0.05 + hash(n, 2, 203) * 0.1 || f > 0.99 - hash(n, 3, 203) * 0.1) return -1;
        var mid = 1 + (hash(n, 4, 203) - 0.5) * 0.05, half = 0.085 + hash(n, 5, 203) * 0.035 - (f < 0.16 || f > 0.86 ? 0.03 : 0);
        return Math.abs(q - mid) < half ? n : -1;
      }
      for (y = cy - RY - 8; y < cy + RY + 9; y++) for (x = cx - RX - 9; x < cx + RX + 10; x++) {
        if (!grass(x, y)) continue;
        var n = slab(x, y);
        if (n < 0) { if (slab(x, y - 1) >= 0 || slab(x - 1, y) >= 0 || slab(x, y - 2) >= 0) R(x, y, 1, 1, GRASS[0]); continue; }
        var lit = slab(x, y - 1) !== n || slab(x - 1, y) !== n, dark = slab(x, y + 1) !== n || slab(x + 1, y) !== n, tone = 2 + (hash(n, 6, 203) * 2 | 0);
        R(x, y, 1, 1, vn(x / 5, y / 4, 204) > 0.74 ? (lit ? '#6E9058' : '#48683F') : STONE[lit ? tone + 2 : dark ? tone - 1 : tone]);
      }
      for (i = 0; i < N; i++) {
        a = (i + 0.5) / N * Math.PI * 2; x = Math.round(cx + Math.cos(a) * RX); y = Math.round(cy + Math.sin(a) * RY);
        if (!grass(x, y)) continue;
        if (hash(i, 1, 203) < 0.2) { stamp(R, TUFT[4], { h: '#6E9A64', m: '#3E6848', d: GRASS[0] }, x - 4, y - 3, i & 1); cap(R, x + 3, y + 1, true); cap(R, x - 3, y + 3, false); }
        else if (i % 4 === 1) { stamp(R, SIGN[(i >> 2) % 3], { s: STONE[0] }, x - 2, y - 2, false); }
        if (hash(i, 7, 203) < 0.6) stamp(R, TUFT[(hash(i, 8, 203) * 4) | 0], { h: GRASS[5], m: GRASS[3], d: GRASS[0] }, Math.round(cx + Math.cos(a + 0.12) * (RX + 5)) - 3, Math.round(cy + Math.sin(a + 0.12) * (RY + 5)) - 3, i & 1);
      }
    },
    /* inside the tree: heartwood walls, a floor of rot and roots */
    a1_hollow: function (R, g, ax, ay, room, at, ar) {
      var x, y, i;
      for (y = ar.y0; y <= ar.y1; y++) for (x = ar.x0; x <= ar.x1; x++) {
        var ch = at(x, y), X = x * T, Y = y * T, below = at(x, y + 1), face = below !== '#' && below !== '|' && y < ar.y1;
        if (ch === '.') {
          R(X, Y, T, T, EARTH[1]);
          for (i = 0; i < 4; i++) { var fx = X + ((hash(x, y, 540 + i) * 11) | 0), fy = Y + i * 4; R(fx, fy, 5, 2, EARTH[i & 1 ? 2 : 0]); if (i === 2) R(fx + 1, fy, 3, 1, EARTH[3]); }
        } else if (ch === '#' || ch === '|') {
          R(X, Y, T, T, face ? BARK[2] : BARK[1]);
          for (i = 0; i < 4; i++) {
            var gx = X + i * 4 + ((hash(x, y, 520 + i) * 2) | 0), cut = (hash(x, y, 530 + i) * 11) | 0;
            R(gx, Y, 1, T, face ? BARK[4] : BARK[2]); R(gx + 1, Y, 1, T, face ? BARK[3] : BARK[2]); R(gx + 3, Y, 1, T, BARK[0]);
            R(gx, Y + cut, 2, 3, face ? BARK[5] : BARK[3]);
          }
          if (face) { R(X, Y, T, 1, BARK[5]); R(X, Y + T - 3, T, 3, BARK[1]); for (i = 0; i < 3; i++) R(X + 1 + i * 5, Y + T - 3, 3, 4, BARK[3 - (i & 1)]); }
        }
      }
    },
    /* the castle's east shoulder; its gatehouse is the arch into the ash court */
    f_ridge: function (R, g, ax) { castleWall(R, ax, ax + 18, ax + 9, [ax * T + 20, (ax + 16) * T]); },
    /* the foot of the castle's east face: the wall itself is off the top of the map */
    f_backwall: function (R, g, ax) {
      masonry(R, ax * T, 0, 17 * T, 9, 15, 9, ASHLAR, 91); masonry(R, ax * T, 9, 17 * T, 7, 22, 7, ASHLAR, 95);
      R(ax * T, 9, 17 * T, 1, ASHLAR[5]); R(ax * T, 15, 17 * T, 1, ASHLAR[0]);
      for (var i = 0; i < 6; i++) ivy(R, ax * T + 14 + i * 34, 0, 9 + hash(i, 2, 97) * 10, 300 + i);
    },
    a3_fork: function (R, g, ax, ay) {
      var gate = ax + 12, s;
      castleWall(R, ax, ax + 25, gate, [ax * T + 30, (ax + 22) * T]);
      /* swept steps down from the gate, each one wider */
      for (s = 0; s < 4; s++) {
        var w = 40 + s * 5, x0 = gate * T + 8 - (w >> 1), y0 = (ay + 3) * T + s * 7;
        R(x0, y0, w, 7, ASHLAR[2]); R(x0, y0, w, 1, ASHLAR[4]); R(x0, y0 + 5, w, 2, ASHLAR[0]); R(x0, y0, 1, 5, ASHLAR[3]);
        for (var k = 1; k < 4; k++) R(x0 + ((k * w / 4) | 0) + ((hash(s, k, 98) * 6) | 0) - 3, y0 + 1, 1, 4, ASHLAR[1]);
      }
    }
  };
  /* the gap in the trees to the north-east of the clearing: the castle on its hill, far off */
  function farCastle(R, x0, w) {
    var i, S0 = '#1C1C34', S1 = '#282845', S2 = '#3A3A5C', cx = x0 + (w >> 1);
    R(x0, 0, w, 40, '#1C2632'); R(x0, 9, w, 31, '#24323D'); R(x0, 17, w, 23, '#2F4149');
    for (i = 0; i < 6; i++) R(x0 + 6 + ((hash(i, 1, 501) * (w - 16)) | 0), 1 + ((hash(i, 2, 501) * 9) | 0), 1, 1, '#8C98B4');
    for (i = 0; i < 12; i++) R(cx - 16 - i * 4, 25 + i, 32 + i * 8, 1, '#17243A');
    [[-17, 14, 6, 14], [-10, 9, 7, 20], [-3, 3, 8, 26], [6, 11, 6, 18], [13, 16, 5, 12]].forEach(function (t, n) {
      R(cx + t[0], t[1], t[2], t[3], S0); R(cx + t[0], t[1], 1, t[3], S2); R(cx + t[0] + 1, t[1], 2, t[3], S1);
      for (var k = 0; k < 3; k++) R(cx + t[0] + k, t[1] - 1 - k, t[2] - k * 2, 1, S1);
      if (n !== 3) R(cx + t[0] + (t[2] >> 1), t[1] + 4, 1, 3, '#FFB040');
    });
    R(cx - 17, 21, 35, 7, S0); R(cx - 17, 21, 35, 1, S2);
    for (i = 0; i * 5 < w; i++) for (var j = 0, th = 9 + ((hash(i, 3, 501) * 7) | 0); j < th; j++) R(x0 + i * 5 - (j * 0.4 | 0), 40 - th + j, 1 + (j * 0.4 | 0) * 2, 1, j & 2 ? '#122430' : '#172C38');
  }
  var PAINT: any = {
    a_woods: function (R, g, room, c) {
      var as = room.areas || [], by: any = {}, i;
      for (i = 0; i < as.length; i++) by[as[i].id] = as[i];
      function inside(id, x, y, y1?) { var a = by[id]; return a && x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= (y1 === undefined ? a.y1 : a.y0 + y1); }
      paintWoods(R, g, room, c, {
        skip: function (x, y) {
          return inside('a3_fork', x, y, 2) || inside('f_ridge', x, y, 2) || inside('f_backwall', x, y, 0) || inside('a1_hollow', x, y) || (y < 2 && x > 16 && x < 23);
        },
        extra: function (R2, g2, at) {
          farCastle(R2, 16 * T, 8 * T);
          for (var k = 0; k < as.length; k++) if (DRESS[as[k].id]) DRESS[as[k].id](R2, g2, as[k].x0, as[k].y0, room, at, as[k]);
        }
      });
    }
  };

  /* the canopy that goes on past the room's edge, 64 px and seamless */
  A.woodsCanopy = function (level) {
    var cv = mkCanvas(64, 64), g = cv.getContext && cv.getContext('2d'), k, ox, oy;
    if (!g) return cv;
    g.fillStyle = UNDER; g.fillRect(0, 0, 64, 64);
    var put = [[4, 6, 'b', 2], [38, 10, 'c', 2], [58, 14, 'b', 1], [20, 22, 'b', 2], [48, 28, 'b', 2], [2, 36, 'c', 1], [30, 40, 'b', 3], [60, 46, 'b', 2], [14, 54, 'b', 2], [44, 58, 'c', 1]];
    for (oy = -64; oy <= 64; oy += 64) for (k = 0; k < put.length; k++) for (ox = -64; ox <= 64; ox += 64) {
      var p: any = put[k], s = tree(p[2], p[3], p[2] === 'c' ? 'pine' : k % 4 === 3 ? 'moss' : 'teal', k % 3);
      if (g.drawImage) g.drawImage(s.cv, p[0] + ox - s.ax, p[1] + oy + 32 - s.ay);
    }
    g.globalAlpha = 1 - level; g.fillStyle = '#04080C'; g.fillRect(0, 0, 64, 64); g.globalAlpha = 1;
    return cv;
  };

  /* the moon on the water: a few broken glints, each held long enough to be seen as slow */
  function waterAnim(g, o, S, c, now) {
    var w = c.water;
    if (!w || still()) return;
    for (var i = 0; i < w.length; i += 2) {
      var x = w[i], y = w[i + 1], h = hash(x, y, 400);
      if (h > 0.4) continue;
      var sx = o.x + x * T * S, sy = o.y + y * T * S;
      if (sx < -32 * S || sy < -32 * S || sx > innerWidth || sy > innerHeight) continue;
      var f = ((now / 260 + h * 90) | 0) % 14;
      if (f > 7) continue;
      var gx = x * T + 2 + ((h * 17) | 0) + (f >> 1), gy = y * T + 7 + ((h * 60 | 0) % 6);
      W(g, o, S, gx, gy, f < 2 || f > 5 ? 2 : 5, 1, f < 2 || f > 5 ? WATER[3] : WATER[4]);
      if (f > 1 && f < 6) W(g, o, S, gx + 2, gy + 2, 3, 1, WATER[3]);
    }
  }

  KK.kind('woodsfloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var c = roomPaint(room, PAINT[room.id] || paintWoods);
      var o = drawPaint(g, e, d, c);
      waterAnim(g, o, d.S, c, d.now);
    }
  });

  /* ── woods props ─────────────────────────────────────────────────── */
  /* a baked sprite drawn into another bake */
  function blit1(R, s, x, y) { if (R.g.drawImage) R.g.drawImage(s.cv, (R.ax || 0) + x - s.ax, (R.ay || 0) + y - s.ay); }
  /* a solid thing given as [left, right] per row: lit top and left, dark right and foot */
  function mass(R, spans, y0, p, seed) {
    for (var i = 0; i < spans.length; i++) {
      var l = spans[i][0], r = spans[i][1], up = spans[i - 1], w = r - l, y = y0 + i;
      for (var x = l; x < r; x++) {
        var u = (x - l) / w, t = u < 0.3 ? 3 : u < 0.72 ? 2 : 1;
        if (x === l || !up || x < up[0] || x >= up[1]) t = u > 0.8 ? 2 : 4; else if (x === r - 1 || i === spans.length - 1) t = u < 0.3 ? 2 : 0;
        else if (hash((x + 40) >> 2, (i + (x >> 1)) >> 1, seed + 77) < 0.16) t--;
        R(x, y, 1, 1, p[Math.max(0, t)]);
      }
    }
  }
  var SUNK = [
    [[-4, 3], [-7, 6], [-8, 8], [-8, 8], [-7, 7], [-4, 5]],
    [[-3, 4], [-5, 6], [-6, 6], [-6, 5], [-3, 3]],
    [[-6, 2], [-8, 5], [-9, 7], [-8, 8], [-6, 8], [-2, 5]]
  ];
  /* one pale toadstool */
  function cap(R, x, y, big) {
    R(x, y - 2, 1, 3, '#8E8A92'); R(x + 1, y - 2, 1, 3, '#66626E');
    if (big) { R(x - 2, y - 4, 6, 2, '#A89A98'); R(x - 1, y - 5, 4, 1, '#C6BAB2'); R(x - 1, y - 4, 2, 1, '#D4CABE'); R(x - 1, y - 2, 4, 1, '#5C4C58'); }
    else { R(x - 1, y - 3, 4, 1, '#A89A98'); R(x, y - 4, 2, 1, '#C6BAB2'); }
  }
  function moss(R, x, y, w) { R(x, y, w, 2, '#48683F'); R(x + 1, y, w - 2, 1, '#6E9058'); R(x + 1, y + 2, 2, 1, '#48683F'); if (w > 6) R(x + w - 3, y + 2, 1, 2, '#385438'); }
  function rings(R, x, y, rx, ry) { blob(R, x, y, rx, ry, EARTH[5]); blob(R, x, y, rx - 1, ry - 1, EARTH[3]); if (rx > 4) { blob(R, x, y, rx - 3, Math.max(0, ry - 2), EARTH[4]); R(x - 2, y, 4, 1, EARTH[2]); } R(x, y, 1, 1, EARTH[0]); }

  var WPROP: any = {
    oak: function (e) {
      var sd = (e.seed || (e.x * 7 + e.y * 13)) % 4, z = e.big ? 1 : 0, small = e.h && e.h < 44;
      if (small) return tree('b', 2, 'moss', sd % 3);
      return sprite('oak' + sd + z, 80 + z * 24, 86 + z * 22, 40 + z * 12, 80 + z * 22, function (R) {
        var rx = 26 + z * 8, ry = 19 + z * 6, h = 24 + z * 5, w = 9 + z * 3, i;
        trunk(R, w, h + 10, sd);
        /* two limbs forking into the crown, and a hollow */
        for (i = 0; i < 12; i++) { R(-3 - i, -h + 2 - i, 4, 3, BARK[2]); R(-3 - i, -h + 2 - i, 2, 1, BARK[4]); R(1 + i, -h + 1 - i, 4, 3, BARK[1]); }
        R(-1, -h + 9, 3, 5, BARK[0]); R(-2, -h + 8, 4, 1, BARK[4]); R(2, -h + 10, 1, 3, BARK[3]);
        moss(R, -(w >> 1) - 2, -7, 6);
        foliage(R, dome(0, -h - ry + 3, rx, ry, 18 + z * 6, sd * 1.9 + z), LEAF[sd === 1 ? 'moss' : 'teal'], sd + 11, 0.35);
      });
    },
    pine: function (e) {
      var h = Math.max(46, Math.min(96, e.h || 64)), sd = (e.seed || (e.x * 5 + e.y * 11)) % 3, z = h > 80 ? 3 : h > 62 ? 2 : h > 52 ? 1 : 0;
      return sprite('pine' + sd + z, 60, [50, 62, 76, 98][z], 30, [46, 58, 72, 94][z], function (R) {
        trunk(R, 5, 16, sd);
        conifer(R, [14, 16, 19, 22][z], [42, 54, 68, 90][z], [4, 5, 6, 7][z], LEAF[sd === 2 ? 'teal' : 'pine'], sd + z * 3 + 40);
      });
    },
    dead: function (e) {
      var sd = (e.seed || (e.x * 3 + e.y * 17)) % 2;
      return sprite('dead' + sd, 56, 66, 28, 62, function (R) {
        var p = ['#1E1A26', '#322C3A', '#4A4250', '#645A64', '#847A7E', '#A49A98'], m = sd ? -1 : 1;
        function limb(x, y, dx, dy, n, w) {
          for (var i = 0; i < n; i++) {
            var ww = Math.max(1, Math.round(w * (1 - i / n * 0.7))), px = Math.round(x), py = Math.round(y);
            R(px, py, ww, 2, p[2]); R(px, py, 1, 2, p[4]); if (ww > 2) R(px + ww - 1, py, 1, 2, p[1]);
            x += dx; y += dy; dx += (hash(i, n, sd) - 0.5) * 0.2;
          }
          return [x, y];
        }
        trunk(R, 7, 30, sd + 5, p);
        limb(-3, -29, -0.1 * m, -1.1, 26, 5);
        var a = limb(-2, -28, -1.15, -0.75, 15, 4), b = limb(1, -32, 1.05, -0.85, 14, 4);
        limb(a[0], a[1], -0.5, -1.2, 8, 2); limb(a[0] + 4, a[1] + 3, -1.1, 0.25, 9, 2); limb(b[0], b[1], 0.9, -0.3, 8, 2); limb(b[0] - 4, b[1] + 3, 0.1, -1.1, 9, 2); limb(-3, -44, 0.9, -0.8, 8, 2);
        R(-1, -20, 3, 5, p[0]); R(-2, -21, 4, 1, p[4]); R(-6, -13, 3, 2, p[1]);
        R(4, -11, 4, 2, '#7E5A48'); R(4, -11, 4, 1, '#A07E60'); R(4, -7, 3, 1, '#7E5A48');   /* bracket fungus */
      });
    },
    stump: function () {
      return sprite('stump', 28, 22, 14, 18, function (R) {
        trunk(R, 13, 9, 3); rings(R, 0, -10, 8, 3);
        R(-8, -9, 2, 2, BARK[4]); R(3, -13, 4, 2, BARK[3]); R(4, -14, 2, 1, EARTH[5]);   /* the splinter the axe left */
        moss(R, -8, -5, 6); cap(R, 9, -1, true); cap(R, 6, 1, false);
      });
    },
    log: function (e) {
      return sprite('log', 56, 24, 28, 19, function (R) {
        for (var y = -12; y < 0; y++) for (var x = -23; x < 21; x++) {
          var t = y < -11 ? 5 : y < -8 ? 4 : y < -5 ? 3 : y < -2 ? 2 : 0;
          if (hash((x + 60) >> 3, y + 20, 3) < 0.26 && t) t--;
          if ((y < -10 || y > -2) && (x < -21 || x > 19)) continue;
          R(x, y, 1, 1, BARK[t]);
        }
        rings(R, 21, -6, 4, 5); R(-26, -9, 3, 2, BARK[3]); R(-26, -6, 4, 3, BARK[2]);
        R(-4, -16, 3, 4, BARK[3]); R(-4, -16, 1, 4, BARK[4]); R(-5, -17, 3, 1, EARTH[4]);
        moss(R, -18, -13, 11); moss(R, 5, -13, 8);
        cap(R, -10, -12, true); cap(R, -6, -11, false); cap(R, 12, -11, false);
        fern(R, -21, 1, 3, 6, GRASS, 2);
      });
    },
    rock: function (e) {
      var sd = (e.seed || (e.x + e.y * 5)) % 3;
      return sprite('rock' + sd, 32, 24, 16, 20, function (R) {
        mass(R, [
          [[-4, 3], [-7, 5], [-8, 7], [-9, 8], [-10, 9], [-10, 10], [-11, 10], [-11, 11], [-12, 11], [-12, 11], [-11, 12], [-10, 11], [-8, 9]],
          [[1, 6], [-1, 8], [-6, 9], [-8, 9], [-9, 10], [-10, 10], [-10, 11], [-11, 11], [-11, 11], [-10, 11], [-8, 9]],
          [[-6, 0], [-8, 3], [-9, 5], [-9, 9], [-10, 10], [-10, 11], [-11, 11], [-11, 12], [-11, 12], [-9, 11], [-6, 8]]
        ][sd], sd ? -11 : -13, STONE, sd);
        R(1, -8, 1, 3, STONE[0]); R(2, -5, 1, 2, STONE[0]); R(3, -3, 2, 1, STONE[1]);
        moss(R, -8, -12 + sd, 9);
        stamp(R, TUFT[0], { h: GRASS[4], m: GRASS[3], d: GRASS[1] }, 8, -3, false); stamp(R, TUFT[2], { h: GRASS[4], m: GRASS[3], d: GRASS[1] }, -13, -1, false);
      });
    },
    lantern: function (e) {
      return sprite('lantern', 24, 44, 9, 41, function (R) {
        R(-2, -36, 3, 36, EARTH[2]); R(-2, -36, 1, 36, EARTH[4]); R(0, -36, 1, 36, EARTH[0]); R(-1, -28, 1, 5, EARTH[1]); R(-1, -14, 1, 6, EARTH[1]);
        R(-3, -38, 5, 2, EARTH[4]); R(-3, -36, 5, 1, EARTH[0]);
        R(1, -33, 7, 1, STONE[3]); R(1, -32, 7, 1, STONE[1]); R(1, -30, 2, 1, STONE[2]); R(3, -31, 2, 1, STONE[2]); R(8, -32, 1, 2, STONE[3]);   /* iron arm */
        R(-3, -3, 5, 3, EARTH[1]); R(-4, -1, 7, 1, EARTH[0]);
        stamp(R, TUFT[2], { h: GRASS[4], m: GRASS[3], d: GRASS[1] }, 1, -2, false); stamp(R, TUFT[1], { h: GRASS[4], m: GRASS[3], d: GRASS[1] }, -7, -3, false);
      });
    },
    campfire: function (e) {
      return sprite('campfire', 36, 22, 18, 17, function (R) {
        blob(R, 0, -4, 11, 5, '#2A2428'); blob(R, 1, -3, 7, 3, '#4A444C'); R(-4, -4, 4, 1, '#6A636C'); R(3, -2, 3, 1, '#6A636C');
        for (var i = 0; i < 11; i++) {
          var a = i / 11 * Math.PI * 2, sx = Math.round(Math.cos(a) * 12), sy = Math.round(Math.sin(a) * 6) - 4;
          R(sx - 2, sy - 2, 5, 4, STONE[2]); R(sx - 2, sy - 2, 4, 1, STONE[4]); R(sx - 2, sy - 1, 1, 2, STONE[3]); R(sx - 1, sy + 1, 4, 1, STONE[0]);
        }
        for (i = 0; i < 9; i++) { R(-7 + i, -8 + (i >> 1), 2, 2, BARK[i > 5 ? 0 : 2]); R(6 - i, -8 + (i >> 1), 2, 2, BARK[i > 5 ? 0 : 3]); }
        R(-7, -8, 2, 1, BARK[5]); R(6, -8, 2, 1, BARK[5]);
        R(-1, -4, 2, 1, '#D8481C'); R(2, -3, 1, 1, '#D8481C'); R(-3, -3, 1, 1, '#8A2A18');
      });
    },
    shrooms: function (e) {
      var sd = (e.seed || 0) % 4;
      return sprite('shrooms' + sd, 28, 22, 14, 18, function (R) {
        [[[-7, 0, 4, 2], [-1, -1, 9, 4], [6, 0, 6, 3], [3, 2, 2, 1], [-4, 2, 2, 1]], [[-5, -1, 8, 3], [2, 0, 5, 3], [7, 1, 3, 2], [-9, 1, 2, 1]],
         [[-6, 0, 5, 3], [0, 1, 3, 2], [5, -1, 9, 4], [-2, -2, 7, 2]], [[-3, 0, 10, 4], [5, 1, 5, 2], [-8, 1, 4, 2], [2, 2, 2, 1]]][sd].forEach(function (p) {
          var x = p[0], y = p[1], h = p[2], w = p[3];
          R(x, y - h, 2, h, '#8FB4B8'); R(x + 1, y - h, 1, h, '#587C88');
          R(x - w, y - h - 1, w * 2 + 2, 2, '#2AA6D8'); R(x - w + 1, y - h - 2, w * 2, 1, '#3CC4F0');
          if (w > 1) R(x - w + 2, y - h - 3, w * 2 - 2, 1, '#70DCFF');
          if (w > 2) { R(x - 1, y - h - 2, 2, 1, '#A8F0FF'); R(x + 2, y - h - 1, 1, 1, '#A8F0FF'); }
          R(x - w + 1, y - h + 1, w * 2, 1, '#1C4C6A');
        });
        stamp(R, TUFT[2], { h: GRASS[4], m: GRASS[3], d: GRASS[1] }, -12, -1, false); stamp(R, TUFT[2], { h: GRASS[4], m: GRASS[3], d: GRASS[1] }, 9, 0, true);
      });
    },
    menhir: function (e) {
      return sprite('menhir', 28, 44, 14, 40, function (R) {
        var sp = [[-2, 2], [-4, 4], [-5, 5]], i;
        for (i = 3; i < 36; i++) sp.push([-6 - (i > 9 ? 1 : 0) - (i > 24 ? 1 : 0), 5 + (i > 6 ? 1 : 0) + (i > 17 ? 1 : 0) - (i > 11 && i < 15 ? 1 : 0)]);
        mass(R, sp, -36, STONE, 5);
        R(3, -30, 1, 4, STONE[0]); R(4, -26, 1, 5, STONE[0]); R(-4, -12, 1, 4, STONE[1]); R(-3, -8, 1, 3, STONE[1]);
        for (i = 0; i < RUNE.length; i++) R(RUNE[i][0], RUNE[i][1], RUNE[i][2], RUNE[i][3], '#40385E');
        moss(R, -8, -9, 7); moss(R, -5, -36, 7); moss(R, 1, -4, 6);
        for (i = 0; i < 3; i++) stamp(R, TUFT[i], { h: GRASS[4], m: GRASS[3], d: GRASS[1] }, -11 + i * 7, -3, i & 1);
      });
    },
    toro: function (e) {
      /* a stone lantern: somebody keeps it lit */
      return sprite('toro', 28, 42, 14, 38, function (R) {
        mass(R, [[-7, 7], [-8, 8], [-8, 8], [-9, 9], [-9, 9]], -5, STONE, 1);
        mass(R, [[-4, 4], [-3, 3], [-3, 3], [-3, 3], [-3, 3], [-3, 3], [-3, 3], [-3, 3], [-4, 4], [-5, 5]], -15, STONE, 2);
        mass(R, [[-7, 7], [-7, 7], [-5, 5]], -18, STONE, 3);
        R(-5, -26, 10, 8, STONE[1]); R(-5, -26, 1, 8, STONE[4]); R(4, -26, 1, 8, STONE[0]);
        mass(R, [[-3, 3], [-5, 5], [-7, 7], [-9, 9], [-10, 10], [-11, 11]], -32, STONE, 4); R(-11, -27, 2, 1, STONE[4]); R(9, -27, 2, 1, STONE[2]);
        R(-1, -36, 2, 4, STONE[3]); R(-1, -36, 1, 3, STONE[5]);
        moss(R, -9, -30, 8); moss(R, 2, -5, 6);
      });
    },
    bush: function (e) { var sd = e.seed || (e.x * 3 + e.y); return bushSprite(2, sd & 1 ? 'moss' : 'teal', sd % 3); },
    ferns: function (e) {
      var sd = (e.seed || (e.x * 9 + e.y)) % 3;
      return sprite('ferns' + sd, 40, 24, 20, 20, function (R) { fern(R, -6, -1, 6, 11, GRASS, sd); fern(R, 6, 1, 7, 9, LEAF.moss, sd + 3); });
    }
  };
  var RUNE = [[-1, -28, 2, 12], [-4, -25, 3, 1], [-4, -24, 1, 3], [1, -20, 3, 1], [3, -23, 1, 3], [-3, -16, 6, 1]];
  /* the hanging cage, its own sprite because it sways */
  function cage() {
    return sprite('cage', 12, 16, 6, 2, function (R) {
      R(-1, -1, 2, 2, STONE[3]); R(-2, 1, 4, 1, STONE[3]); R(-4, 2, 8, 2, STONE[2]); R(-4, 2, 7, 1, STONE[4]);
      R(-3, 4, 6, 8, '#F09A30'); R(-2, 5, 4, 6, '#FFC04C'); R(-1, 7, 2, 4, '#FFE28A');
      R(-4, 4, 1, 8, STONE[1]); R(3, 4, 1, 8, STONE[0]); R(-1, 4, 1, 2, STONE[0]); R(-3, 8, 1, 1, STONE[0]); R(2, 8, 1, 1, STONE[0]);
      R(-4, 12, 8, 2, STONE[1]); R(-4, 12, 7, 1, STONE[3]);
    });
  }
  /* what glows, and what moves */
  function propLight(e) {
    if (e.v === 'lantern') return { r: 50, col: '#FFC070', glow: 0.26, flicker: true };
    if (e.v === 'toro') return { r: 44, col: '#FFB860', glow: 0.24, flicker: true };
    if (e.v === 'shrooms') return { r: 24, col: '#58C8F0', glow: 0.18 };
    if (e.v === 'moon') return { r: e.r || 56, col: '#9FB8FF', glow: 0.1, a: 0.5 };
    if (e.v === 'menhir') return { r: 16, col: '#A878F0', glow: 0.1, a: 0.6 };
    if (e.v === 'campfire') return { r: 14, col: '#E4602A', glow: 0.1 };
    return null;
  }
  /* a moth's round, in px off the flame */
  var MOTH = [[-9, -3], [-7, -6], [-3, -8], [2, -7], [6, -4], [9, 0], [7, 4], [2, 2], [-3, 5], [-8, 2]];
  function propLive(g, e, d) {
    var S = d.S, x = d.sx, y = d.sy, now = d.now, i, on = !still();
    if (e.v === 'lantern') {
      var sway = on ? [0, 0, 1, 1, 0, 0, -1, 0][((now / 520 + e.x * 3) | 0) & 7] : 0;
      blit(g, cage(), d, 8 + sway, -30);
      if (!on) return;
      var m = MOTH[((now / 130 + e.x * 5) | 0) % 10], wing = (now / 130 | 0) & 1;
      g.fillStyle = '#B8AEB4'; g.fillRect(x + (8 + m[0]) * S, y + (-22 + m[1]) * S, (wing ? 3 : 1) * S, S);
      g.fillStyle = '#7A7078'; g.fillRect(x + (9 + m[0]) * S, y + (-21 + m[1]) * S, S, S);
    } else if (e.v === 'toro') {
      var f = on ? [0, 1, 0, 2][((now / 150 + e.x) | 0) & 3] : 0;
      g.fillStyle = '#F09A30'; g.fillRect(x - 3 * S, y - 25 * S, 6 * S, 7 * S);
      g.fillStyle = '#FFC04C'; g.fillRect(x - 2 * S, y - (23 + (f & 1)) * S, 4 * S, (5 + (f & 1)) * S);
      g.fillStyle = '#FFE28A'; g.fillRect(x - S, y - (21 + (f >> 1)) * S, 2 * S, 3 * S);
      g.fillStyle = STONE[0]; g.fillRect(x - S, y - 26 * S, S, 8 * S);
    } else if (e.v === 'campfire' && on) {
      /* one thin wisp of smoke, still warm */
      for (i = 0; i < 4; i++) {
        var k = ((now / 2400 + i / 4) % 1), wy = Math.round(-8 - k * 26), wx = Math.round(Math.sin(k * 5 + i) * 3);
        g.globalAlpha = 0.4 * (1 - k);
        g.fillStyle = '#7A7E8A'; g.fillRect(x + wx * S, y + wy * S, (k > 0.5 ? 3 : 2) * S, 2 * S);
      }
      g.globalAlpha = 1;
    } else if (e.v === 'shrooms' && on) {
      /* spores, one at a time */
      var q = ((now / 180 + e.x * 7) | 0) % 24;
      if (q < 12) { g.fillStyle = '#70DCFF'; g.fillRect(x + ((e.x * 5 + (now / 4320 | 0) * 7) % 13 - 6) * S, y - (10 + q) * S, S, S); }
    } else if (e.v === 'menhir') {
      g.globalAlpha = on ? [0.45, 0.6, 0.8, 0.95, 0.8, 0.6][((now / 420 + e.y) | 0) % 6] : 0.7;
      g.fillStyle = '#A468FF';
      for (i = 0; i < RUNE.length; i++) g.fillRect(x + RUNE[i][0] * S, y + RUNE[i][1] * S, RUNE[i][2] * S, RUNE[i][3] * S);
      g.globalAlpha = 1;
    }
  }
  KK.kind('woodsprop', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var f = WPROP[e.v];
      if (f) blit(g, f(e), d, e.dx || 0, e.dy || 0);
      propLive(g, e, d);
    },
    width: function (e) { return { oak: 14, pine: 10, dead: 10, stump: 12, log: 20, rock: 14, campfire: 14, menhir: 10, toro: 11, bush: 13, lantern: 4 }[e.v] || 0; },
    light: function (e) { return propLight(e); }
  });

  /* functional blue clusters: same sprite and pulse as the old decor prop,
     pressed instead. Lit steady (and wider) once its flag is set. */
  KK.kind('shroom', {
    interactive: function (e) { return !!e.run; },
    draw: function (g, e, d) {
      var f = WPROP[e.v || 'shrooms'];
      if (f) blit(g, f(e), d, e.dx || 0, e.dy || 0);
      propLive(g, e, d);
    },
    width: function () { return 0; },
    light: function (e) {
      var lit = NEU.save && e.flag && NEU.save.flagged && NEU.save.flagged(e.flag);
      return lit ? { r: 36, col: '#58C8F0', glow: 0.3 } : { r: 24, col: '#58C8F0', glow: 0.18 };
    }
  });

  /* ── the layer over every sprite: crowns the player walks behind ──── */
  KK.kind('woodsfx', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var room = roomOf(d), c = room && paints[room.id], p = d.api && d.api.player;
      if (!c || !c.front || !p) return;
      var S = d.S, x0 = Math.max(0, Math.round(p.x) - 9), y0 = Math.max(0, Math.round(p.y) - 25);
      var w = Math.min(18, c.front.width - x0), h = Math.min(25, c.front.height - y0);
      if (w < 1 || h < 1) return;
      g.globalAlpha = 0.8;
      g.drawImage(c.front, x0, y0, w, h, d.sx - (e.x + 0.5) * T * S + x0 * S, d.sy - (e.y + 1) * T * S + y0 * S, w * S, h * S);
      g.globalAlpha = 1;
    },
    width: function () { return 0; }
  });

  /* ── woods skins ─────────────────────────────────────────────────── */
  /* a signpost: one weathered board, the writing run */
  skins.sign1 = {
    width: 6,
    draw: function (g, e, d) {
      blit(g, sprite('sign1', 30, 34, 15, 30, function (R) {
        R(-2, -24, 4, 24, EARTH[2]); R(-2, -24, 1, 24, EARTH[4]); R(1, -24, 1, 24, EARTH[0]);
        mass(R, [[-11, 9], [-12, 11], [-12, 13], [-12, 14], [-12, 14], [-12, 13], [-12, 11], [-11, 9]], -23, EARTH, 6);
        R(-12, -19, 24, 1, EARTH[1]); R(-9, -21, 5, 1, EARTH[0]); R(-2, -21, 7, 1, EARTH[0]); R(-8, -17, 8, 1, EARTH[0]); R(2, -17, 4, 1, EARTH[0]);
        R(-6, -17, 1, 4, EARTH[0]); R(4, -17, 1, 3, EARTH[0]);   /* the run */
        moss(R, -3, -5, 5); stamp(R, TUFT[0], { h: GRASS[4], m: GRASS[3], d: GRASS[1] }, 1, -4, false);
      }), d);
    }
  };
  /* the barkless tree in a2: pale on one side, the side there is no north on */
  skins.barktree = {
    width: 10,
    draw: function (g, e, d) {
      blit(g, sprite('barktree', 60, 74, 30, 70, function (R) {
        trunk(R, 9, 46, 8);
        for (var y = -44; y < -3; y++) {
          var w = 4 + ((hash(y >> 2, 1, 88) * 3) | 0);
          R(-4, y, w, 1, '#A8A096'); R(-4, y, 1, 1, '#C8C0B2'); R(-4 + w - 1, y, 1, 1, '#7A7270');
          if (hash(y, 2, 88) < 0.2) R(-3, y, 3, 1, '#6A6266');
        }
        R(-3, -26, 3, 5, BARK[0]); R(-4, -27, 5, 1, '#C8C0B2');   /* the hollow somebody knocks from */
        foliage(R, dome(0, -54, 19, 13, 12, 7), LEAF.moss, 77, 0.3);
      }), d);
    }
  };
  var LIT0 = L() && L().LIT;
  if (LIT0 && LIT0.woods) Object.assign(LIT0.woods, { wallH: 0, len: 0, fogA: 0.16, shade: [0.01, 0.045, 0.07], shadeA: 0.4, amb: [0.27, 0.35, 0.50], key: [0.32, 0.40, 0.58] });

  /* Pixi callers own and clear the destination container between frames. */
  var pixiCanvasIds = new WeakMap<HTMLCanvasElement, number>(), nextPixiCanvasId = 0;
  function pixiContext(container: import('pixi.js').Container) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var ctx: any = {
      fillStyle: '#000000', globalAlpha: 1, imageSmoothingEnabled: false,
      fillRect: function (x, y, w, h) {
        if (!w || !h) return;
        container.addChild(new pixi.Graphics().rect(x, y, w, h).fill({ color: ctx.fillStyle, alpha: ctx.globalAlpha }));
      },
      drawImage: function (cv, ...args) {
        var sx = 0, sy = 0, sw = cv.width, sh = cv.height, x, y, w, h;
        if (args.length === 2) { [x, y] = args; w = sw; h = sh; }
        else if (args.length === 4) [x, y, w, h] = args;
        else [sx, sy, sw, sh, x, y, w, h] = args;
        if (sw <= 0 || sh <= 0 || !w || !h) return;
        var id = pixiCanvasIds.get(cv);
        if (id === undefined) { id = ++nextPixiCanvasId; pixiCanvasIds.set(cv, id); }
        var texture = gfx.texture('shared/woods/' + id, function () { return cv; });
        texture.source.scaleMode = 'nearest';
        if (sx || sy || sw !== cv.width || sh !== cv.height)
          texture = new pixi.Texture({ source: texture.source, frame: new pixi.Rectangle(sx, sy, sw, sh) });
        var sprite = new pixi.Sprite(texture);
        sprite.position.set(x, y); sprite.width = w; sprite.height = h; sprite.alpha = ctx.globalAlpha;
        container.addChild(sprite);
      }
    };
    return ctx;
  }
  A.pixiContext = pixiContext;
  A.flamePixi = function (container, x, y, S, size, now, seed, pal?) {
    flame(pixiContext(container), x, y, S, size, now, seed, pal);
  };
  A.blitPixi = function (container, s, d, dx?, dy?) { blit(pixiContext(container), s, d, dx, dy); };
  A.drawPaintPixi = function (container, e, d, c) { return drawPaint(pixiContext(container), e, d, c); };
  A.WPixi = function (container, o, S, x, y, w, h, col) { W(pixiContext(container), o, S, x, y, w, h, col); };
  A.drawShadePixi = function (container, e, d, cv) {
    var ctx = pixiContext(container), p = d.api && d.api.player, S = d.S;
    var ox = d.sx - (e.x + 0.5) * T * S, oy = d.sy - (e.y + 1) * T * S;
    if (!p) { ctx.drawImage(cv, ox, oy, cv.width * S, cv.height * S); return; }
    var pixi = NEU.gfx.pixi, px = ox + p.x * S, py = oy + (p.y - 7) * S;
    var outer = new pixi.Container(), ring = new pixi.Container();
    var outerMask = new pixi.Graphics().rect(ox, oy, cv.width * S, cv.height * S).fill(0xffffff).circle(px, py, 26 * S).cut();
    var ringMask = new pixi.Graphics().circle(px, py, 26 * S).fill(0xffffff).circle(px, py, 16 * S).cut();
    container.addChild(outer, ring, outerMask, ringMask);
    pixiContext(outer).drawImage(cv, ox, oy, cv.width * S, cv.height * S);
    pixiContext(ring).drawImage(cv, ox, oy, cv.width * S, cv.height * S);
    outer.mask = outerMask; ring.mask = ringMask; ring.alpha = 0.5;
  };
  A.woodsPixi = function (container, kind, e, d) {
    var painter = KK.all[kind];
    if ((kind === 'woodsfloor' || kind === 'woodsprop' || kind === 'woodsfx') && painter && painter.draw)
      painter.draw(pixiContext(container), e, d);
  };
  A.skinPixi = function (container, skin, e, d) {
    if (skins[skin] && skins[skin].draw) skins[skin].draw(pixiContext(container), e, d);
  };

})();
