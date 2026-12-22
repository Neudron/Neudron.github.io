/* look-savanna.ts — the last sun over a savanna village: ochre and rose earth, dry grass, mud walls under thatch.
   Rooms stay data in rooms-s.ts; this file only draws them, as unlit material (js/render/light.ts brings the sun).
   savannafloor bakes a whole room ONCE (with a margin of sky and field round it) and blits only the visible crop.
   savannaprop stands in it, one cached sprite per pose. savannafx is dust, birds, smoke and wind in world space;
   under reduced motion it holds still. An unknown prop is a magenta box. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var KK = NEU.engineKinds;
  if (!KK) return;

  var T = 16, MX = 6, MY = 4;
  /* A baked floor is tiled into CHUNK-px canvases so no backing canvas ever
     crosses the 4096px cap (s0_sand is 362 tiles = 5984px wide). */
  var CHUNK = 2048;
  var FACE = 11;   /* px of wall face above the floor line; the light row's wallH */
  var INK = '#22141F';
  var paints = {}, bakes = {};
  var LIT = NEU.engineLook && NEU.engineLook.LIT;
  if (LIT && LIT.savanna) Object.assign(LIT.savanna, {
    amb: [0.29, 0.23, 0.39], key: [0.50, 0.38, 0.42], dir: [-0.92, 0.36], len: 18, cloud: 0.62, wallH: FACE, cap: 1,
    expo: 1.46, shade: [0.05, 0.03, 0.11], shadeA: 0.4, hi: [1.01, 0.97, 0.93], sat: 0.92, contrast: 0.24, relief: 0.78,
    fog: [0.35, 0.27, 0.42], fogA: 0.27, gainL: 2.15, reach: 1.8
  });

  /* ramps run dark to light, violet to warm */
  var THATCH = ['#36272F', '#553F36', '#775B3E', '#967549', '#B08F59', '#BFA36E'];
  var MUD = ['#3C2531', '#57353B', '#764842', '#91604D', '#A9785C', '#BD9070'];
  var BRICK = ['#38202C', '#532D34', '#6E3C38', '#884E40', '#A0644C'];
  var CLAY = ['#4E3537', '#7A5A48', '#8A6950', '#9C7B5C'];
  var WOOD = ['#2B1D26', '#45302F', '#634637', '#825F44', '#A07D58'];
  var ROCK = ['#352A38', '#4C3D49', '#675257', '#836A66', '#A08676', '#B9A28A'];
  var BUSH = ['#29242B', '#3A372F', '#525034', '#6F6B3E', '#908848', '#AAA05C'];
  var STRAW = ['#43362F', '#655535', '#877443', '#A89255', '#BFAE74'];
  var DRY = ['#46372F', '#5F4C35', '#7B663E', '#958049', '#AF9A60'];
  var BONE = ['#6B5A5C', '#A08D7C', '#CBBCA0', '#E2D8C2'];
  var INDIGO = ['#1F1E3C', '#30325E', '#474E86', '#6674A6'];
  var RED = ['#4A1C2A', '#73282F', '#983B38', '#B4574A'];
  var OCHRE = ['#5F4028', '#8A6234', '#AE8544', '#BFA062'];
  var TEAL = ['#1E3E44', '#2F6664', '#4B8D84', '#7DB0A2'];
  /* ground: [crack, low, mid, high, lit edge]; the three tones stay close so the floor is calm */
  var GROUND = {
    '.': ['#684548', '#7D5349', '#875B4D', '#906352', '#A5775F'],
    'd': ['#6A5444', '#786148', '#836B4D', '#8D7552', '#A48C62'],
    'r': ['#4C2E38', '#704543', '#7A4D48', '#84564E', '#9A6A5B'],
    'm': ['#43353F', '#54444D', '#5E4D54', '#69575A', '#83706C'],
    's': ['#3B3040', '#62535C', '#6C5C62', '#766669', '#8E7E7A'],
    ',': ['#5C4434', '#7A5F3E', '#816643', '#896E4A', '#988058'],
    g: ['#4A3A38', '#65523C', '#6D5A3E', '#776341', '#8A744A']
  };

  function A() { return NEU.roomArt; }
  function L() { return NEU.engineLook; }
  function still() { var l = L(); return !l || !!l.reduced; }
  function roomOf(d) {
    if (d && d.room && d.room.grid) return d.room;
    return (d && d.api && d.api.room) || null;
  }
  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0);
    c.height = Math.max(1, h | 0);
    return c;
  }
  function hs(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function hi(x, y, s, n) { return (hs(x, y, s) * n) | 0; }
  function rc(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function at(pal, i) { return pal[i < 0 ? 0 : i >= pal.length ? pal.length - 1 : i | 0]; }
  /* one row of value noise, 0..1, `per` px to a cell */
  function noiseRow(out, x0, y, per, seed) {
    var iy = Math.floor(y / per), fy = y / per - iy, i = 0, n = out.length, ix, a, b, fx;
    fy = fy * fy * (3 - 2 * fy);
    while (i < n) {
      ix = Math.floor((x0 + i) / per);
      a = hs(ix, iy, seed) * (1 - fy) + hs(ix, iy + 1, seed) * fy;
      b = hs(ix + 1, iy, seed) * (1 - fy) + hs(ix + 1, iy + 1, seed) * fy;
      for (; i < n && x0 + i < (ix + 1) * per; i++) {
        fx = (x0 + i) / per - ix; fx = fx * fx * (3 - 2 * fx);
        out[i] = a + (b - a) * fx;
      }
    }
  }
  var one = [0];
  function noise(x, y, per, seed) { noiseRow(one, x, y, per, seed); return one[0]; }
  /* a painter with its origin at ox, oy; no fill wider than 64 px, a bake stays in small steps */
  function pen(g, ox, oy) { return function (x, y, w, h, c) { g.fillStyle = c; for (; w > 64; x += 64, w -= 64) g.fillRect(ox + x, oy + y, 64, h); g.fillRect(ox + x, oy + y, w, h); }; }
  function put(R, rows, pal, x, y) {
    var r, c, k;
    for (r = 0; r < rows.length; r++) for (c = 0; c < rows[r].length; c++) { k = pal[rows[r].charAt(c)]; if (k) R(x + c, y + r, 1, 1, k); }
  }
  function ln(R, x0, y0, x1, y1, c, t) {
    var dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy)), i;
    for (i = 0; i <= n; i++) R(Math.round(x0 + dx * i / (n || 1)), Math.round(y0 + dy * i / (n || 1)), t, t, c);
  }

  function tk(room, x, y) {
    if (x < 0 || y < 0 || y >= room.h) return ' ';
    var r = room.grid[y];
    if (!r || x >= r.length) return ' ';
    return r.charAt(x);
  }
  function wall(room, x, y) { return tk(room, x, y) === '#'; }
  function isPath(ch) { return ch === ',' || ch === '='; }
  /* room.sites is authored in rooms-s.ts */
  function siteAt(room, x, y) {
    var z = (room && room.sites) || [], i, s;
    for (i = 0; i < z.length; i++) {
      s = z[i];
      if (x >= s.x0 && x < s.x0 + s.w && y >= s.y0 && y < s.y0 + s.h) return s;
    }
    return null;
  }
  /* The merged village keeps one station interior as a zone, not a second
     room: the tileset is still savanna, so the bake asks per cell. */
  function inStation(room, x, y) {
    var z = room.stationZones || [], i, s;
    if (room.tileset === 'station') return true;
    for (i = 0; i < z.length; i++) {
      s = z[i];
      if (x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1) return true;
    }
    return false;
  }

  /* ── things that lie or lean about ──────────────────────────────── */
  var POT = ['..111..', '.24432.', '..321..', '.24321.', '2443321', '2443321', '2o3o2o1', '.33221.', '..221..'];
  var BASKET = ['.4444444.', '411111112', '343434321', '434343212', '343434321', '.3232321.', '..22221..'];
  var GOURD = ['...21.', '...3..', '..32..', '.2432.', '.2321.', '243321', '243321', '.2221.'];
  var SKULL = ['3.......3', '32.....23', '.32...23.', '..23332..', '..33321..', '..k32k1..', '...321...', '...321...', '...k1k...'];
  var DRUM = ['.33333332.', '3444443321', '.22222211.', '.r3b3r3b1.', '.b3r3b3r1.', '..r3b3r1..', '..332221..', '..332221..', '.33322211.'];
  function keyed(pal, extra?) { var o: any = { '1': pal[1], '2': pal[2], '3': pal[3], '4': at(pal, 4), k: INK }, k; for (k in extra || {}) o[k] = extra[k]; return o; }
  function bonePal() { return { '1': BONE[0], '2': BONE[1], '3': BONE[2], k: INK }; }
  /* a clump of dry grass; the wind has bent it all one way */
  function tuft(R, x, y, size, seed, pal) {
    var w = 1 + size * 2, i, k, h, c, lean;
    R(x - w, y, w * 2 + 2, 1, at(pal, 0));
    for (i = -w; i <= w; i++) {
      h = Math.round((4 + size * 3) * (1 - i * i / (w * w) * 0.6)) + hi(seed, i, 31, 3) - (i & 1 ? 3 : 0);
      c = i < -w / 3 ? 3 : i < w / 2 ? 2 : 1; lean = i / w + 1 + size * 0.6;
      for (k = 0; k < h; k++) R(x + i + Math.round(lean * (k / h) * (k / h)), y - k, 1, 1, at(pal, k < 2 ? c - 1 : k > h - 2 && !(i & 1) ? c + 1 : c));
    }
    if (size > 1) for (i = -1; i < 2; i += 2) R(x + i * 2 + 2, y - 11 - hi(seed, i, 33, 3), 1, 3, pal[4]);
  }
  /* a weathered stone: lit crown, two flanks, a dark foot */
  function boulder(R, x, y, w, h, seed, pal) {
    var r, hw, k, l, cut = 0.28 + hs(seed, 1, 41) * 0.25, a, b, i;
    for (r = 0; r < h; r++) {
      k = (r + 0.5) / h;
      hw = k < 0.35 ? Math.sqrt(1 - Math.pow((0.35 - k) / 0.36, 2)) : 1 - Math.max(0, k - 0.8) * 0.5;
      l = Math.max(1, Math.round(w * hw / 2));
      a = x - l; b = l * 2;
      R(a, y - h + r, b, 1, pal[2]);
      R(a, y - h + r, Math.max(1, Math.round(b * (0.68 - k * 0.3))), 1, k < cut ? at(pal, 4) : pal[3]);
      R(a + Math.round(b * (0.86 - k * 0.12)), y - h + r, Math.max(1, b - Math.round(b * (0.86 - k * 0.12))), 1, pal[1]);
      if (r === 0) R(a, y - h, b, 1, at(pal, 5));
      else if (r < h * 0.6) R(a, y - h + r, 1, 1, at(pal, 4));
    }
    R(x - (w >> 1) + 1, y - 1, w - 2, 1, pal[0]);
    if (w > 10) for (i = 0; i < 4 + (h >> 2); i++) R(x - (w >> 3) + (i >> 1) + (hs(seed, 2, 41) < 0.5 ? -i : 0), y - h + 3 + i, 1, 1, pal[1]);
  }
  /* leaves in clusters of 4 x 3 px: flat below, domed above, lit from the left */
  function crown(R, cx, cy, rx, ry, seed, pal) {
    var y, x, hw, v, q, run, c, c0;
    for (y = -ry; y <= Math.ceil(ry * 0.45); y++) {
      hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - Math.pow(y < 0 ? y / (ry + 0.5) : y / (ry * 0.45 + 1), 2)))) + hi(y, seed, 51, 3) - 1;
      run = -hw; c0 = '';
      for (x = -hw; x <= hw + 1; x++) {
        q = hs(Math.floor((x + ((y >> 1) & 1) * 2) / 4), Math.floor(y / 3), seed);
        v = 2.3 - (x / rx) * 0.8 - (y / ry) * 1.6 + (q - 0.5) * 2.4;
        if (y > ry * 0.25) v -= 1;
        c = x > hw ? '' : at(pal, Math.round(v));
        if (c !== c0) { if (c0) R(cx + run, cy + y, x - run, 1, c0); run = x; c0 = c; }
      }
    }
  }

  /* ── thatch ─────────────────────────────────────────────────────── */
  /* a cone of straw: strands run to the knot, courses follow the eave */
  function cone(R, cx, top, eave, hw, ry, seed) {
    var y, x, h, u, s, l, f, i, j, q, c, c0, run;
    for (y = top; y <= eave + ry; y++) {
      h = y <= eave ? 2 + (hw - 2) * Math.pow((y - top) / (eave - top), 0.88) : hw * Math.sqrt(Math.max(0, 1 - Math.pow((y - eave) / (ry + 0.5), 2)));
      h = Math.round(h); run = -h; c0 = '';
      for (x = -h; x <= h + 1; x++) {
        c = '';
        if (x <= h) {
          u = y <= eave ? x / (h + 0.5) : x / (hw + 0.5);
          s = Math.floor((u + 1) * hw * 0.5);
          q = y - top - ry * Math.sqrt(Math.max(0, 1 - u * u)) + hi(s, 3, seed, 3) + 60;
          l = Math.floor(q / 8); f = Math.floor(q) - l * 8;
          i = u < -0.62 ? 3 : u < -0.12 ? 4 : u < 0.34 ? 3 : u < 0.74 ? 2 : 1;
          j = hs(s, l, seed);
          if (j < 0.2) i--; else if (j > 0.88) i++;
          if (f === 7) i -= 2; else if (f === 0 && j > 0.4) i++;
          c = at(THATCH, i);
        }
        if (c !== c0) { if (c0) R(cx + run, y, x - run, 1, c0); run = x; c0 = c; }
      }
    }
    for (x = -hw; x <= hw; x += 2) {
      u = x / (hw + 0.5); y = eave + Math.round(ry * Math.sqrt(Math.max(0, 1 - u * u)));
      R(cx + x, y, 2, 1 + hi(x, 5, seed, 3), at(THATCH, u < -0.2 ? 2 : 1));
    }
    R(cx - 3, top - 1, 7, 2, THATCH[1]); R(cx - 3, top - 1, 4, 1, THATCH[3]);
    R(cx - 2, top - 4, 4, 3, THATCH[3]); R(cx - 2, top - 4, 1, 3, THATCH[5]); R(cx + 1, top - 5, 1, 4, THATCH[2]); R(cx - 1, top - 6, 1, 2, THATCH[4]);
  }
  /* a slope of straw hanging toward us, x0..x0+w, y0 down to y1; the ridge is a rolled bundle */
  function slope(R, x0, w, y0, y1, seed, cap) {
    var x, s, y, i, j, len, f;
    for (x = 0; x < w; x += 2) {
      s = x >> 1; len = y1 - y0 + hi(s, 1, seed, 3);
      for (y = 0; y < len; y += 2) {
        f = (y + hi(s, 2, seed, 2) * 2) % 8;
        i = f === 6 ? 1 : f === 0 ? 4 : 3;
        j = hs(s, (y / 8) | 0, seed);
        if (j < 0.22) i--; else if (j > 0.9) i++;
        if (y >= len - 2) i = 1;
        R(x0 + x, y0 + y, Math.min(2, w - x), 2, at(THATCH, i));
      }
    }
    if (!cap) return;
    R(x0 - 1, y0 - 2, w + 2, 4, THATCH[3]); R(x0 - 1, y0 - 2, w + 2, 1, THATCH[5]); R(x0 - 1, y0 + 1, w + 2, 1, THATCH[1]);
    for (x = 3; x < w - 1; x += 9) { R(x0 + x, y0 - 2, 2, 4, WOOD[1]); R(x0 + x, y0 - 2, 1, 3, WOOD[3]); }
  }

  /* ── mud walls and what is painted on them ──────────────────────── */
  var MURALS = [
    ['b......b', '.b....b.', 'r.b..b.r', 'rr.bb.rr', 'rrr..rrr'],
    ['...b....', '..bbb...', '.bbibb..', 'bbiiibb.', '........'],
    ['...i....', '..ibi...', '.ibrbi..', '..ibi...', '...i....'],
    ['bbbb....', 'b..brrrr', 'b..br..r', 'bbbbr..r', '....rrrr'],
    ['b.b.b.b.', '........', 'iiiiiiii', '........', '.r.r.r.r']
  ];
  function mural(R, x, y, w, n, wx) {
    var m = MURALS[n % MURALS.length], pal = { b: BONE[2], r: RED[2], i: INDIGO[2] }, r, c, k;
    for (r = 0; r < m.length; r++) for (c = 0; c < w; c++) { k = pal[m[r].charAt((wx + c) & 7)]; if (k) R(x + c, y + r, 1, 1, k); }
  }
  /* daubed plaster, bricks showing where it has fallen off; y = floor line */
  function plaster(R, x, y, w, h, seed, pal) {
    var i, n = Math.max(1, Math.round(w / 22)), bx, by, r, c;
    R(x, y - h, w, h, pal[3]);
    for (i = 0; i < w; i += 6) if (hs(seed, i, 61) < 0.5) R(x + i, y - h + 3 + hi(seed, i, 62, h - 8), Math.min(5, w - i), 1, hs(seed, i, 63) < 0.5 ? pal[2] : pal[4]);
    for (i = 0; i < n; i++) {
      if (hs(seed, i, 64) < 0.45) continue;
      bx = x + 2 + hi(seed, i, 65, Math.max(1, w - 16)); by = y - h + 4 + hi(seed, i, 66, Math.max(1, h - 11));
      for (r = 0; r < 2; r++) for (c = 0; c < 2; c++) {
        if (bx + c * 6 + r * 3 + 5 > x + w) continue;
        R(bx + c * 6 + r * 3 - 1, by + r * 3, 6, 3, pal[1]); R(bx + c * 6 + r * 3, by + r * 3, 5, 2, BRICK[3]); R(bx + c * 6 + r * 3, by + r * 3, 5, 1, BRICK[4]);
      }
    }
    R(x, y - 3, w, 3, pal[2]); R(x, y - 3, w, 1, pal[4]); R(x, y - 1, w, 1, pal[0]);
    R(x, y - h, 1, h - 1, pal[4]); R(x + w - 1, y - h, 1, h - 1, pal[1]);
  }
  /* a doorway hung with cloth */
  function door(R, x, y, h, n) {
    var C = [INDIGO, RED, TEAL][n % 3], i;
    R(x - 5, y - h, 11, h, WOOD[1]); R(x - 5, y - h, 1, h, WOOD[3]); R(x - 4, y - h + 1, 9, h - 1, '#1D131E');
    R(x - 4, y - h + 1, 7, h - 4, C[2]);
    for (i = 0; i < 3; i++) R(x - 4 + i * 3, y - h + 1, 1, h - 4, C[3]);
    R(x - 2, y - h + 1, 1, h - 3, C[1]); R(x + 1, y - h + 1, 1, h - 3, C[1]); R(x + 2, y - h + 1, 1, h - 5, C[1]);
    R(x - 4, y - h + 5, 7, 1, BONE[2]); R(x - 4, y - h + 7, 7, 1, OCHRE[2]);
    R(x - 6, y - h - 1, 13, 2, WOOD[2]); R(x - 6, y - h - 1, 13, 1, WOOD[4]);
    R(x - 5, y - 1, 11, 1, BONE[0]);
  }
  /* round mud wall, conical roof; foot at x = 0, y = 0 */
  function roundHut(R, w, h, seed) {
    var hw = w >> 1, ww = hw - 5, i, side = hs(seed, 1, 71) < 0.5 ? -1 : 1;
    plaster(R, -ww, 0, ww * 2, FACE + 4, seed, MUD);
    R(-ww, -FACE - 4, 3, FACE + 3, MUD[4]); R(ww - 5, -FACE - 4, 5, FACE + 3, MUD[2]); R(ww - 2, -FACE - 4, 2, FACE + 3, MUD[1]);
    mural(R, -ww + 2, -9, ww - 8, hi(seed, 2, 71, 5), 0); mural(R, 8, -9, ww - 10, hi(seed, 2, 71, 5), 0);
    door(R, 0, 0, 13, hi(seed, 3, 71, 3));
    cone(R, 0, -h - 4, -FACE - 7, hw, 7, seed);
    for (i = -hw + 6; i < hw - 5; i += 2) R(i, -FACE + (Math.abs(i) > hw * 0.6 ? -3 : 0), 2, 1, MUD[0]);
    put(R, POT, keyed(BRICK, { o: BONE[2] }), side > 0 ? ww - 6 : -ww - 1, -8);
  }
  /* flat roof behind a parapet: rammed clay over poles, a hatch, the day's drying on top */
  function flatHouse(R, w, h, seed) {
    var hw = w >> 1, top = -h - 5, rb = -FACE - 3, x0 = -hw + 4, x1 = hw - 4, y0 = top + 5, y1 = rb - 4, i, x, y, k, C;
    plaster(R, -hw + 1, 0, w - 2, FACE + 3, seed, MUD);
    R(-hw, top, w, rb - top, MUD[4]); R(-hw, top, w, 1, MUD[5]); R(-hw, top, 1, rb - top, MUD[5]); R(hw - 1, top, 1, rb - top, MUD[2]);
    R(x0, y0, x1 - x0, y1 - y0, CLAY[1]);
    /* clay laid in short courses, each lit on its upper lip */
    for (y = y0 + 3, k = 0; y < y1; y += 6, k++) for (x = x0 - hi(k, seed, 81, 9); x < x1; x += 13 + hi(x, k + seed, 82, 6)) {
      i = Math.max(x0 + 2, x); C = Math.min(x1, x + 11) - i; if (C < 3) continue;
      R(i, y, C, Math.min(4, y1 - y), CLAY[2]); R(i, y, C, 1, CLAY[3]);
    }
    R(x0, y0, x1 - x0, 3, MUD[1]); R(x0, y0, 2, y1 - y0, MUD[1]); R(x0, y0, x1 - x0, 1, MUD[0]);
    R(-hw, rb - 1, w, 2, MUD[1]); R(-hw, rb - 3, w, 1, MUD[5]);
    /* worn horns on the parapet corners */
    for (i = 0; i < 2; i++) { x = i ? hw - 6 : -hw; R(x, top - 3, 6, 6, MUD[4]); R(x + 1, top - 4, 4, 1, MUD[5]); R(x, top - 3, 1, 6, MUD[5]); R(x + 5, top - 2, 1, 6, MUD[2]); R(x, rb - 7, 6, 6, MUD[4]); R(x + 1, rb - 8, 4, 1, MUD[5]); R(x + 5, rb - 6, 1, 6, MUD[2]); }
    for (x = -hw + 5; x < hw - 5; x += 8) { R(x, rb + 1, 3, 3, WOOD[2]); R(x, rb + 1, 3, 1, WOOD[4]); R(x, rb + 4, 3, 1, MUD[1]); }
    /* a mat of red peppers */
    x = x0 + 4; i = y0 + 5;
    R(x, i, 20, 12, OCHRE[1]); R(x, i, 20, 1, OCHRE[3]); R(x, i, 1, 12, OCHRE[2]); R(x, i + 12, 20, 1, CLAY[0]);
    for (h = 0; h < 12; h++) { R(x + 2 + (h % 6) * 3, i + 2 + ((h / 6) | 0) * 4 + (h & 1), 2, 3, RED[2]); R(x + 2 + (h % 6) * 3, i + 2 + ((h / 6) | 0) * 4 + (h & 1), 1, 1, RED[3]); }
    put(R, BASKET, keyed(THATCH), x1 - 13, y0 + 5);
    if (y1 - y0 > 34) {
      /* the hatch with its ladder, a cloth line between two poles */
      x = x1 - 14; y = y1 - 17;
      R(x, y, 11, 13, WOOD[3]); R(x + 1, y + 1, 10, 12, WOOD[1]); R(x + 2, y + 2, 7, 9, INK); R(x + 3, y - 3, 1, 13, WOOD[4]); R(x + 7, y - 3, 1, 13, WOOD[3]);
      for (i = 0; i < 4; i++) R(x + 3, y - 1 + i * 3, 5, 1, WOOD[4]);
      C = [INDIGO, TEAL, RED][seed % 3]; x = x0 + 4; y = y1 - 17; k = Math.min(30, x1 - x - 18);
      R(x - 1, y - 3, 2, 15, WOOD[2]); R(x - 1, y - 3, 1, 14, WOOD[4]); R(x + k, y - 3, 2, 15, WOOD[2]); R(x + k, y - 3, 1, 14, WOOD[4]); R(x, y - 1, k, 1, BONE[1]);
      for (i = 2; i + 8 < k; i += 10) {
        var P = i === 2 ? C : i === 12 ? BONE : OCHRE;
        R(x + i, y, 8, 9, P[2]); R(x + i, y, 1, 9, P[3]); R(x + i + 5, y + 1, 1, 8, P[1]); R(x + i, y + 6, 8, 1, P === BONE ? RED[2] : BONE[2]); R(x + i + 1, y + 11, 8, 1, CLAY[0]);
      }
    }
    door(R, -hw + 14, 0, 13, hi(seed, 3, 81, 3)); mural(R, -hw + 23, -10, w - 27, hi(seed, 4, 81, 5), 0);
  }
  /* a longhouse: ridge pole across, one deep slope, the far slope a sliver */
  function longHouse(R, w, h, seed) {
    var hw = w >> 1, top = -h - 4, i;
    plaster(R, -hw + 3, 0, w - 6, FACE + 2, seed, MUD);
    R(-hw + 3, -FACE, w - 6, 2, MUD[0]);
    slope(R, -hw + 2, w - 4, top, top + 8, seed + 5, false);
    slope(R, -hw, w, top + 8, -FACE - 1, seed, true);
    ln(R, -hw + 1, top - 2, -hw + 7, top + 7, WOOD[3], 2); ln(R, hw - 3, top - 2, hw - 9, top + 7, WOOD[2], 2);
    door(R, hi(seed, 1, 91, 2) ? -hw + 15 : hw - 15, 0, 12, hi(seed, 3, 91, 3));
    for (i = -hw + 28; i < hw - 26; i += 12) { R(i, -8, 5, 4, '#1D131E'); R(i, -8, 5, 1, WOOD[3]); R(i + 2, -8, 1, 4, WOOD[2]); }
    put(R, BASKET, keyed(THATCH), hi(seed, 1, 91, 2) ? hw - 14 : -hw + 5, -7);
  }
  /* a koppie: granite piled on granite, grass in the joints */
  function koppie(R, w, h, seed) {
    var hw = w >> 1, y, x, bw, bh, k, row = 0;
    R(-hw + 1, -h + 1, w - 2, h - 2, ROCK[0]);
    for (y = -h + 11; y <= 0; y += 9 + (row & 1)) {
      if (y > -10) y = 0;
      for (x = -hw, k = 0; x < hw - 3; k++) {
        bw = Math.min(hw - x, 13 + hi(seed + k, row, 101, 13)); if (hw - x - bw < 8) bw = hw - x;
        bh = Math.min(26, 13 + hi(seed + k, row, 102, 7) + (y === 0 ? 3 : 0));
        boulder(R, x + (bw >> 1), y, bw + 1, bh, seed + k * 7 + row, ROCK);
        if (hs(seed + k, row, 103) < 0.35) tuft(R, x + bw - 1, y - 2, 1, seed + k + row, STRAW);
        x += bw;
      }
      row++;
      if (y === 0) break;
    }
  }

  /* ── low walls: each fills w x h px of solid ground, foot at 0, 0 ── */
  /* straw coping seen from above, for a wall that runs away from us */
  function copingV(R, y0, y1, seed) {
    var y, h, n = 0, k, a, b;
    for (y = y0; y < y1; y += h, n++) {
      h = Math.min(4, y1 - y); a = hi(n, 1, seed, 3); b = hi(n, 2, seed, 3); k = n % 3 === 2 ? 1 : 0;
      R(-8 + a, y, 8 - a, h, THATCH[3 - k]); R(-8 + a, y, 7 - a, 1, THATCH[4]); R(-5 + b, y + 2, 4 - b, 1, THATCH[4 - k]);
      R(0, y, 8 - b, h, THATCH[2 - k]); R(1, y, 6 - b, 1, THATCH[3 - k]); R(3 - (a >> 1), y + 2, 3, 1, THATCH[1]);
      R(-8 + a, y + h - 1, 5, 1, THATCH[2 - k]);
    }
    R(-1, y0, 3, y1 - y0, THATCH[3]); R(-1, y0, 1, y1 - y0, THATCH[5]); R(1, y0, 1, y1 - y0, THATCH[1]);
    for (y = y0 + 6; y < y1 - 2; y += 18) { R(-2, y, 5, 2, WOOD[1]); R(-2, y, 3, 1, WOOD[3]); }
  }
  function mudWall(R, w, h, seed) {
    var hw = w >> 1, top = -h - 2, i;
    if (h > T) {
      plaster(R, -7, 0, 14, FACE, seed, MUD); R(-7, -FACE, 14, 2, MUD[0]);
      copingV(R, top, -FACE, seed); R(-8, -FACE - 1, 16, 2, THATCH[1]);
      return;
    }
    plaster(R, -hw + 1, 0, w - 2, FACE, seed, MUD);
    if (w > 40) mural(R, -hw + 4, -9, w - 8, hi(seed, 1, 111, 5), 0);
    R(-hw + 1, -FACE + 1, w - 2, 2, MUD[0]);
    slope(R, -hw, w, top + 1, -FACE + 1, seed, true);
    for (i = 0; i < w - 14; i += 30) if (hs(seed, i, 112) < 0.45) put(R, hs(seed, i, 113) < 0.5 ? POT : BASKET, hs(seed, i, 113) < 0.5 ? keyed(BRICK, { o: BONE[2] }) : keyed(THATCH), -hw + 4 + i + hi(seed, i, 114, 8), -8);
  }
  /* bundled reeds between posts, two lashings; from the end you see the tips */
  function reedWall(R, w, h, seed) {
    var hw = w >> 1, y, x, i, t, row = 0;
    for (y = h > T ? -h + T - 4 : 0; y <= 0; y += 6, row++) {
      if (y > -6) y = 0;
      for (x = -hw; x < hw; x += 2) {
        i = 2 + hi(x, row, seed, 3); t = FACE + 3 + hi(x, row, seed + 1, 5);
        if (x === -hw || x === hw - 2) i = 1;
        R(x, y - t, 2, t, at(STRAW, i - 1)); R(x, y - t, 1, t, at(STRAW, i)); R(x, y - t, 1, 2, STRAW[4]);
      }
      if (y === 0) break;
    }
    for (y = -4; y > -13; y -= 6) {
      R(-hw, y, w, 2, WOOD[1]); R(-hw, y, w, 1, WOOD[4]);
      for (x = -hw + 2; x < hw - 1; x += 6) R(x, y, 1, 2, BONE[1]);
    }
    for (x = -hw; x <= hw - 4; x += Math.max(12, (w - 4) / Math.max(1, Math.round((w - 4) / 30)) | 0)) {
      R(x, -FACE - 8, 4, FACE + 8, WOOD[2]); R(x, -FACE - 8, 1, FACE + 8, WOOD[4]); R(x + 3, -FACE - 8, 1, FACE + 8, WOOD[0]); R(x, -FACE - 9, 3, 1, WOOD[4]);
      R(x, -5, 4, 3, BONE[1]); R(x, -3, 4, 1, BONE[0]); R(x, -11, 4, 3, BONE[1]); R(x, -9, 4, 1, BONE[0]);
      if (hs(x, 7, seed) < 0.22) put(R, SKULL, bonePal(), x - 3, -FACE - 12);
    }
    R(-hw, -1, w, 1, STRAW[0]);
  }
  /* cut acacia boughs heaped into a kraal fence: arching canes, long white thorns */
  function thornWall(R, w, h, seed) {
    var hw = w >> 1, y, x, i, k, b, dx, n = 0, rise;
    for (y = h > T ? -h + T - 2 : 0; y <= 0; y += 7) {
      if (y > -7) y = 0;
      for (x = -hw; x < hw; x += 4) { b = 12 + hi(x, y, seed, 6); R(x, y - b, 4, b, BUSH[0]); if (hs(x, y, seed + 2) < 0.6) R(x + 1, y - b - 1, 3, 1, BUSH[0]); }
      for (x = -hw + 1; x < hw - 6; x += 5, n++) {
        dx = hs(n, 1, seed) < 0.5 ? 1 : -1; rise = 9 + hi(n, 2, seed, 7); i = 1 + hi(n, 3, seed, 3);
        for (k = 0; k < 13; k++) {
          b = Math.round(Math.sin(k / 12 * 2.4) * rise);
          var px = dx > 0 ? x + k : x + 12 - k;
          if (px < -hw || px >= hw) continue;
          R(px, y - b - 1, 1, 2, at(WOOD, i)); R(px, y - b - 1, 1, 1, at(WOOD, i + 1));
          if (k % 4 === 1 && hs(n, k, seed) < 0.8) { R(px, y - b - 3, 1, 2, BONE[2]); R(px + dx, y - b - 4, 1, 1, BONE[1]); }
          if (k % 5 === 3 && hs(n, k, seed + 1) < 0.6) { R(px, y - b + 1, 3, 2, BUSH[2 + (n & 1)]); R(px, y - b + 1, 2, 1, BUSH[4]); }
        }
      }
      if (y === 0) break;
    }
    R(-hw, -1, w, 1, BUSH[0]);
  }
  function rockWall(R, w, h, seed) { koppie(R, w, h + 2, seed); }
  var EDGE = { rock: mudWall, bank: mudWall, thorn: thornWall, grass: reedWall, fence: reedWall };

  /* solid ground as a list of things: blocks become huts and koppies, lines become walls */
  function structures(room) {
    if (room.__sav) return room.__sav;
    var out = [], used = {}, x, y, w, h, s, i, j, n, a, f, big, near, d;
    function free(i, j) { return wall(room, i, j) && !used[i + ',' + j] && !inStation(room, i, j); }
    function take(x, y, w, h, f) {
      for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) used[i + ',' + j] = 1;
      out.push({ x: x, y: y, w: w, h: h, f: f, seed: x * 31 + y * 17 });
    }
    function span(x, y) {
      var w = 0, h = 1, k, ok = true;
      while (free(x + w, y)) w++;
      while (ok) { for (k = 0; k < w; k++) if (!free(x + k, y + h)) ok = false; if (ok) h++; }
      return [w, h];
    }
    for (big = 3; big >= 2; big--) for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      if (!free(x, y)) continue;
      d = span(x, y); w = d[0]; h = d[1];
      if (w < big || h < big || (y === 0 && w > 12)) continue;
      if (big === 2) { take(x, y, w, h, koppie); continue; }
      n = Math.max(1, Math.floor(h / (w > 3 ? 4 : 3)));
      for (i = 0, a = y; i < n; i++) {
        j = Math.floor((y + h - a) / (n - i));
        f = w >= j + 2 ? longHouse : (x + i + (y >> 1)) % 3 === 1 ? flatHouse : roundHut;
        take(x, a, w, j, f); a += j;
      }
    }
    for (y = 0; y < room.h; y++) for (x = 0; x < room.w; x++) {
      if (!free(x, y)) continue;
      w = 1; h = 1;
      while (free(x + w, y)) w++;
      while (free(x, y + h)) h++;
      s = siteAt(room, x, y);
      if (!s) for (near = 0; near < 4 && !s; near++) s = siteAt(room, x + [1, -1, 0, 0][near], y + [0, 0, 1, -1][near]);
      f = !s || s.mat === 'r' && s.edge === 'rock' ? rockWall : EDGE[s.edge] || mudWall;
      if (w >= h) take(x, y, w, 1, f); else take(x, y, 1, h, f);
    }
    out.sort(function (a, b) { return a.y + a.h - b.y - b.h; });
    room.__sav = out;
    return out;
  }

  /* ── ground ─────────────────────────────────────────────────────── */
  /* what the ground is made of under every tile; walls stand on their neighbours' earth */
  function matAt(room, x, y) {
    x = x < 0 ? 0 : x >= room.w ? room.w - 1 : x; y = y < 0 ? 0 : y >= room.h ? room.h - 1 : y;
    var ch = tk(room, x, y), s;
    if (ch === '=') return ',';
    if (GROUND[ch]) return ch;
    s = siteAt(room, x, y);
    if (s && GROUND[s.mat]) return s.mat;
    ch = tk(room, x, y + 1); if (GROUND[ch]) return ch;
    ch = tk(room, x, y - 1); if (GROUND[ch] && ch !== ',') return ch;
    return 'd';
  }
  var CW = 11, CH = 9;
  /* distance to the seam between two dried plates */
  function seam(x, y, memo) {
    var cx = Math.floor(x / CW), cy = Math.floor(y / CH), i, j, k, dx, dy, d, a = 1e9, b = 1e9;
    if (memo.cx !== cx || memo.cy !== cy) {
      memo.cx = cx; memo.cy = cy; k = 0;
      for (j = -1; j <= 1; j++) for (i = -1; i <= 1; i++) {
        memo.p[k++] = (cx + i + 0.12 + hs(cx + i, cy + j, 121) * 0.76) * CW;
        memo.p[k++] = (cy + j + 0.12 + hs(cx + i, cy + j, 122) * 0.76) * CH;
      }
    }
    for (k = 0; k < 18; k += 2) {
      dx = x - memo.p[k]; dy = (y - memo.p[k + 1]) * 1.25; d = Math.sqrt(dx * dx + dy * dy);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return b - a;
  }
  /* world px x0..x1, y0..y1 of bare ground; every edge between two earths wanders. Tone is flecks, thicker or thinner:
     a filled patch gets a contour line from the relief light. */
  function paintGround(g, room, ox, oy, x0, y0, x1, y1) {
    var n = x1 - x0, y, i, j, wx = new Float32Array(n), wy = new Float32Array(n), t1 = new Float32Array(n), t2 = new Float32Array(n), g1 = new Float32Array(n), g2 = new Float32Array(n), ck = new Float32Array(n);
    var prevC = new Uint8Array(n), m, c, c0, run, x, cr, v, memo: any = { cx: 1e9, cy: 1e9, p: new Float32Array(18) };
    var cols = Math.floor(x1 / T) + 4, x00 = Math.floor(x0 / T) - 2, rows = {}, tx, ty, row, pal, thr, sh, fl = 0;
    function matRow(ty) {
      if (rows[ty]) return rows[ty];
      var r = [], k; for (k = x00; k < cols; k++) r.push(matAt(room, k, ty));
      return (rows[ty] = r);
    }
    for (y = y0 - 1; y < y1; y++) {
      noiseRow(wx, x0, y, 13, 131); noiseRow(wy, x0, y, 11, 132); noiseRow(t1, x0, y, 44, 133); noiseRow(t2, x0, y, 9, 134); noiseRow(ck, x0, y, 58, 135);
      noiseRow(g1, x0, y, 74, 163); noiseRow(g2, x0, y, 21, 164);
      run = 0; c0 = ''; sh = hi(y >> 1, 3, 168, 6);
      for (i = 0; i <= n; i++) {
        c = '';
        if (i < n) {
          x = x0 + i;
          if (((x + sh) % 6 + 6) % 6 === 0 || !i) fl = hs(Math.floor((x + sh) / 6), y >> 1, 167);
          tx = Math.floor((x + (wx[i] - 0.5) * 13 + (t2[i] - 0.5) * 4) / T) - x00; ty = Math.floor((y + (wy[i] - 0.5) * 10 + (t2[i] - 0.5) * 8 + (g2[i] - 0.5) * 12) / T);
          row = matRow(ty); m = row[tx < 0 ? 0 : tx] || 'd'; if (m === 'd' && g1[i] * 0.62 + g2[i] * 0.38 + (fl - 0.5) * 0.09 > 0.6) m = 'g';
          pal = GROUND[m];
          v = t1[i] * 0.8 + t2[i] * 0.2; j = fl < 0.24 - v * 0.4 ? 1 : fl > 1.16 - v * 0.4 ? 3 : 2;
          thr = m === 'm' ? 0.3 : m === '.' || m === 'r' ? 0.7 : m === 'd' ? 0.78 : 2;
          cr = 0;
          if (ck[i] > thr) { v = seam(x + (t2[i] - 0.5) * 3, y, memo); if (fl > 0.16 && v < (ck[i] - thr > 0.06 ? 1.1 : 0.7)) cr = 1; }
          c = cr ? pal[0] : prevC[i] && ck[i] > thr + 0.03 ? pal[4] : pal[j];
          prevC[i] = cr;
          if (i - run >= 64) c0 += ' ';
        }
        if (c !== c0) { if (c0 && y >= y0 && i > run) rc(g, ox + x0 + run, oy + y, Math.min(64, i - run), 1, c0.trim()); run = i; c0 = c; }
      }
    }
  }
  var RUT = '#654D36';
  /* cart ruts: two worn tracks that follow the path and fade in and out */
  function ruts(R, room, x, y) {
    var h = isPath(tk(room, x - 1, y)) || isPath(tk(room, x + 1, y)), v = isPath(tk(room, x, y - 1)) || isPath(tk(room, x, y + 1));
    var i, w, k, q;
    if (isPath(tk(room, x, y - 1)) !== isPath(tk(room, x, y + 1)) && h && isPath(tk(room, x + 1, y)) && isPath(tk(room, x - 1, y))) return;
    for (i = 0; i < T; i += 2) {
      if (h && !(v && !isPath(tk(room, x - 1, y)) && i < 8) && !(v && !isPath(tk(room, x + 1, y)) && i >= 8)) {
        q = x * T + i; w = Math.round((noise(q, y * T, 30, 141) - 0.5) * 5);
        for (k = 0; k < 2; k++) if (noise(q, k * 40 + y * T, 22, 142) > 0.58) { R(q, y * T + 4 + k * 6 + w, 2, 1, RUT); }
      } else if (v) {
        q = y * T + i; w = Math.round((noise(q, x * T, 30, 141) - 0.5) * 5);
        for (k = 0; k < 2; k++) if (noise(q, k * 40 + x * T, 22, 142) > 0.58) { R(x * T + 4 + k * 6 + w, q, 1, 2, RUT); }
      }
    }
  }
  /* pebbles, hoofprints, a dropped feather, a rib: one small thing on one tile in nine */
  function litter(R, x, y, m) {
    var k = hs(x, y, 151), px = x * T + 3 + hi(x, y, 152, 8), py = y * T + 6 + hi(x, y, 153, 8), pal = GROUND[m], i;
    if (k > 0.09) return;
    if (k < 0.04) {
      for (i = 0; i < 3; i++) boulder(R, px + [0, 6, 3][i], py + [0, 1, 4][i], [5, 3, 3][i], [4, 2, 2][i], x + y + i, ROCK);
    } else if (k < 0.065) {
      for (i = 0; i < 3; i++) { R(px + i * 5, py - (i & 1) * 5, 2, 2, pal[0]); R(px + i * 5 + 3, py - (i & 1) * 5, 1, 2, pal[0]); R(px + i * 5, py + 2 - (i & 1) * 5, 4, 1, pal[4]); }
    } else if (k < 0.078) {
      R(px, py, 5, 1, BONE[2]); R(px + 5, py - 1, 2, 1, BONE[2]); R(px - 1, py - 1, 1, 2, BONE[2]); R(px, py + 1, 6, 1, pal[0]);
    } else {
      ln(R, px, py, px + 8, py - 3, WOOD[2], 1); R(px + 4, py - 3, 1, 2, WOOD[2]); R(px, py + 1, 7, 1, pal[0]);
    }
  }
  /* Static growth and litter: grass stands in drifts, thick at the edges of the trodden ground and at the foot of every
     wall. All positions come from hs(), so it holds still by construction. */
  function drawFieldArt(R, room, x0, y0, x1, y1) {
    var x, y, m, k, q, i, tx, ty, px, py, drift, edge;
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
      if (inStation(room, x, y)) continue;
      m = matAt(room, x, y);
      if (isPath(tk(room, x, y))) ruts(R, room, x, y);
      if (!wall(room, x, y)) litter(R, x, y, m);
    }
    for (y = y0 * 2; y < y1 * 2; y++) for (x = x0 * 2; x < x1 * 2; x++) {
      tx = x >> 1; ty = y >> 1;
      if (inStation(room, tx, ty) || wall(room, tx, ty)) continue;
      m = matAt(room, tx, ty); if (m === ',') continue;
      px = x * 8 + hi(x, y, 161, 7); py = y * 8 + 3 + hi(x, y, 162, 6);
      drift = noise(px, py, 74, 163) * 0.62 + noise(px, py, 21, 164) * 0.38; k = hs(x, y, 165); edge = 0;
      for (i = 0; i < 4; i++) { q = tk(room, tx + [0, 1, 0, -1][i], ty + [-1, 0, 1, 0][i]); if (q === '#' || (q !== tk(room, tx, ty) && q !== ' ')) edge = 1; }
      /* lone tufts only where the clump noise allows: the rest of the ground stays calm */
      q = noise(px, py, 27, 166) > 0.6 ? 0.42 : 0;
      if (m === 'd') {
        if (drift > 0.64) { if (k < (drift < 0.68 ? 0.4 : 0.8)) tuft(R, px, py, k < 0.3 ? 2 : 1, x * 13 + y * 7, k < 0.06 ? BUSH.slice(1) : DRY); }
        else if (k < (edge ? q : q * 0.12)) tuft(R, px, py, 1, x * 13 + y * 7, k < 0.02 ? BUSH.slice(1) : STRAW);
      } else if (k < (edge ? q * 0.7 : 0)) tuft(R, px, py, 1, x * 13 + y * 7, m === 'm' ? BUSH.slice(1) : STRAW);
    }
    scrub(R, room, x0, y0, x1, y1);
  }
  /* the land beyond the map throws its shade over the outer px: bushes and grass stand there to own it */
  function scrub(R, room, x0, y0, x1, y1) {
    var n, i, y, x, tx, ty, k, j, q;
    for (n = Math.floor(y0 * T / 19) - 2; n * 19 < y1 * T + 24; n++) for (i = 0; i < 2; i++) {
      y = n * 19 + hi(n, i, 213, 10); ty = Math.floor(y / T); tx = i ? room.w - 1 : 0; k = hs(n, i, 214);
      if (tk(room, tx, ty) === '#' || matAt(room, tx, ty) === ',' || matAt(room, tx, ty - 1) === ',') continue;
      x = 3 + hi(n, i, 215, 13); if (i) x = room.w * T - x;
      if (x < x0 * T - 24 || x > x1 * T + 24) continue;
      if (k < 0.5) { q = 10 + hi(n, i, 216, 5); R(x - 5, y + 1, 11, 1, GROUND['.'][0]); crown(R, x, y - 5, q, 13, n * 3 + i, BUSH); crown(R, x - 3, y - 11, q - 5, 8, n * 5 + i, BUSH.slice(1)); }
      else if (k < 0.62) boulder(R, x, y, 15, 11, n, ROCK);
      if (k > 0.3) for (j = 0; j < 4; j++) tuft(R, x + (j - 1) * 7 + hi(n, j, 217, 5), y + 3 + hi(n, j, 218, 6), j & 1 ? 1 : 2, n * 5 + j, DRY);
    }
  }

  /* ── the snail station ──────────────────────────────────────────── */
  function stationFloor(R, x, y) {
    var pal = GROUND.s, r, c, i, w = hi(x, y, 171, 3);
    R(0, 0, T, T, pal[0]);
    for (r = 0; r < 2; r++) for (c = 0; c < (r === w ? 1 : 2); c++) {
      i = 1 + hi(x * 2 + c, y * 2 + r, 172, 3);
      R(c * 8, r * 8, r === w ? 15 : 7, 7, pal[i]); R(c * 8, r * 8, r === w ? 15 : 7, 1, pal[4]); R(c * 8, r * 8, 1, 7, at(pal, i + 1));
      if (hs(x * 2 + c, y * 2 + r, 173) < 0.12) { R(c * 8 + 3, r * 8 + 2, 1, 3, pal[0]); R(c * 8 + 4, r * 8 + 4, 2, 1, pal[0]); }
    }
  }
  /* glazed brick: an indigo dado under a bone line, coping of dressed stone */
  function stationWall(R, room, x, y) {
    var open = !wall(room, x, y + 1), up = wall(room, x, y - 1), r, c, i, top = up ? 0 : -5, cap = open ? 2 : T;
    R(0, top, T, cap - top, ROCK[2]); R(0, top, T, 1, ROCK[4]); R(0, cap - 1, T, 1, ROCK[1]); R(15, top, 1, cap - top, ROCK[1]);
    if (!wall(room, x - 1, y)) R(0, top, 1, cap - top, ROCK[4]);
    if (!open) { R(3, 3, 9, 1, ROCK[3]); R(3, 11, 9, 1, ROCK[1]); return; }
    for (r = 0; r < 4; r++) for (c = -1; c < 3; c++) {
      i = c * 6 + (r & 1) * 3; if (i + 5 <= 0 || i >= T) continue;
      var a = Math.max(0, i), w = Math.min(T, i + 5) - a, pal = r === 0 ? BONE : INDIGO, k = r === 0 ? 1 : 1 + hi(x * 3 + c, r, 174, 2);
      R(a, 2 + r * 3, w, 2, pal[k]); R(a, 2 + r * 3, w, 1, pal[k + 1]);
    }
    for (r = 0; r < 4; r++) R(0, 4 + r * 3, T, 1, INDIGO[0]);
    R(0, 14, T, 1, ROCK[2]); R(0, 15, T, 1, ROCK[0]);
  }
  var FONT = {
    S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
    O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#']
  };
  var SNAIL = [
    '....####....',
    '..##....##..',
    '.#..####..#.',
    '.#.#....#.#.',
    '.#.#.##.#.#.',
    '.#.#..#.#.#.',
    '.#..###..#..',
    '..##....##.#',
    '####....####'
  ];
  function stationRails(R) {
    var x, y = 6 * T + 6;
    R(0, y - 3, 64, 2, BONE[1]); R(64, y - 3, 64, 2, BONE[1]); R(128, y - 3, 48, 2, BONE[1]);
    for (x = 0; x < 11 * T; x += 16) { R(x, y - 1, 16, 20, ROCK[1]); R(x + hi(x, 1, 181, 8), y + 7, 4, 2, ROCK[2]); R(x + hi(x, 2, 181, 10), y + 17, 3, 1, ROCK[3]); }
    for (x = 2; x < 11 * T - 6; x += 12) { R(x, y + 1, 7, 15, WOOD[1]); R(x, y + 1, 7, 1, WOOD[3]); R(x, y + 1, 1, 15, WOOD[2]); }
    for (x = 0; x < 11 * T; x += 16) for (var k = 0; k < 2; k++) { R(x, y + 3 + k * 9, 16, 1, BONE[2]); R(x, y + 4 + k * 9, 16, 2, ROCK[2]); R(x, y + 6 + k * 9, 16, 1, INK); }
  }
  function stationDecor(R) {
    var i, r, c, bx = 7 * T + 2, by = -4, x;
    R(bx + 5, by - 3, 1, 4, WOOD[3]); R(bx + 42, by - 3, 1, 4, WOOD[3]);
    R(bx, by, 48, 15, INK); R(bx + 1, by + 1, 46, 13, INDIGO[1]); R(bx + 1, by + 1, 46, 1, INDIGO[3]); R(bx + 1, by + 13, 46, 1, INDIGO[0]);
    for (i = 0; i < 7; i++) for (r = 0; r < 7; r++) for (c = 0; c < 5; c++) if (FONT['STATION'.charAt(i)][r].charAt(c) === '#') R(bx + 4 + i * 6 + c, by + 4 + r, 1, 1, BONE[3]);
    R(2 * T, -4, 16, 14, INK); R(2 * T + 1, -3, 14, 12, RED[1]); R(2 * T + 1, -3, 14, 1, RED[3]);
    for (r = 0; r < SNAIL.length; r++) for (c = 0; c < 12; c++) if (SNAIL[r].charAt(c) === '#') R(2 * T + 2 + c, -1 + r, 1, 1, BONE[2]);
    x = 8 * T - 2; i = 3 * T + 4;
    R(x, i + 13, 34, 2, GROUND.s[0]); R(x + 2, i, 32, 4, WOOD[3]); R(x + 2, i, 32, 1, WOOD[4]); R(x + 2, i + 5, 32, 3, WOOD[3]); R(x + 2, i + 5, 32, 1, WOOD[4]); R(x + 2, i + 8, 32, 1, WOOD[0]);
    for (r = 0; r < 2; r++) { R(x + 4 + r * 26, i + 4, 3, 10, WOOD[1]); R(x + 4 + r * 26, i + 9, 1, 5, WOOD[3]); }
  }

  /* ── the sky over the far bank ──────────────────────────────────── */
  /* How many village roofs the horizon has earned by world column x.
     Pure function of the landmark data in rooms-s.ts: no clock, so it
     holds still under reduced motion. */
  function horizonHeight(room, x) {
    var marks = (room && room.landmarks) || [], i, n = 0;
    for (i = 0; i < marks.length; i++) if (x >= marks[i].x) n++;
    return n;
  }
  var DUSK = ['#211C3C', '#33264C', '#4C3056', '#6B3C58', '#8C4C52', '#A5624C'];
  function drawSky(g, room, ox, oy, x0, x1) {
    var h = oy - 6, x, y, i, k, n, w, bands = [0, 12, 24, 35, 44, 51], m, r;
    for (x = x0; x < x1; x += 32) {
      for (i = 0; i < 6; i++) rc(g, x, bands[i], 32, (i < 5 ? bands[i + 1] : h) - bands[i], DUSK[i]);
      for (i = 0; i < 2; i++) if (hs(x, i, 191) < 0.5) rc(g, x + hi(x, i, 192, 30), 1 + hi(x, i, 193, 16), 1, 1, BONE[1 + i]);
    }
    /* long flat clouds, lit from under */
    for (k = Math.floor(x0 / 90) - 1; k * 90 < x1; k++) for (i = 0; i < 3; i++) {
      if (hs(k, i, 194) < 0.35) continue;
      x = k * 90 + hi(k, i, 195, 60); y = 9 + i * 13 + hi(k, i, 196, 5); w = 26 + hi(k, i, 197, 34);
      rc(g, x, y, w, 2, DUSK[i + 1]); rc(g, x + 6, y - 2, w - 18, 2, DUSK[i + 1]); rc(g, x + 5, y + 2, w - 14, 1, DUSK[i + 3]); rc(g, x + 2, y + 1, 9, 1, DUSK[i + 3]);
    }
    /* the sun goes down behind the way you came */
    x = ox + 74;
    for (r = -13; r <= 0; r++) { w = Math.round(Math.sqrt(182 - r * r)); rc(g, x - w, h - 5 + r, w * 2, 1, r < -8 ? '#FFC45E' : r < -3 ? '#FFA94E' : '#F98A46'); }
    for (i = 0; i < 3; i++) rc(g, x - 16 + i * 3, h - 14 + i * 4, 32 - i * 6, 1, DUSK[4]);
    /* mesas, then the near plain with its trees and the roofs still to come */
    for (x = x0 - (x0 % 4); x < x1; x += 4) {
      n = Math.floor(noise(x, 3, 88, 198) * 5) * 3; rc(g, x, h - 4 - n, 4, n + 4, DUSK[3]); rc(g, x, h - 4 - n, 4, 1, DUSK[4]);
      n = 3 + Math.round(noise(x, 5, 40, 199) * 5); rc(g, x, h - n, 4, n + 8, '#3A2440'); rc(g, x, h - n, 4, 1, '#5A3350');
    }
    for (k = Math.floor(x0 / 57) - 1; k * 57 < x1; k++) {
      x = k * 57 + hi(k, 1, 200, 40); y = h - 4; m = horizonHeight(room, (x - ox) / T);
      if (hs(k, 2, 200) < 0.5) {
        rc(g, x, y - 8, 1, 9, INK); rc(g, x + 1, y - 9, 1, 3, INK); rc(g, x - 1, y - 9, 1, 3, INK);
        rc(g, x - 7, y - 11, 15, 2, INK); rc(g, x - 4, y - 12, 9, 1, INK);
      }
      for (i = 0; i < m; i++) {
        n = 5 + i * 2 + hi(k, i, 201, 3); w = x + 12 + i * 9;
        for (r = 0; r < n; r++) rc(g, w - Math.round(r * 0.9), y - n - 3 + r, Math.round(r * 0.9) * 2 + 1, 1, INK);
        rc(g, w - n + 3, y - 4, n * 2 - 5, 5, INK);
        if (hs(k, i, 202) < 0.6) rc(g, w, y - 2, 1, 2, '#FFB45A');
      }
    }
  }

  /* Paint into one clipped chunk, in full-room bake coordinates: the caller translates the chunk context by
     -px0/-py0, so what straddles an edge is clipped here and finished by its neighbour. */
  function paintRoom(g, room, ox, oy, bx0, by0, bx1, by1) {
    var R = pen(g, ox, oy), x, y, i, e, s, st = room.tileset === 'station';
    var x0 = Math.max(0, Math.floor((bx0 - ox) / T) - 1), x1 = Math.min(room.w, Math.ceil((bx1 - ox) / T) + 1);
    var y0 = Math.max(0, Math.floor((by0 - oy) / T) - 1), y1 = Math.min(room.h, Math.ceil((by1 - oy) / T) + 2);
    var zones = st ? [{ x0: 0, y0: 0 }] : room.stationZones || [];
    paintGround(g, room, ox, oy, bx0 - ox, by0 - oy, bx1 - ox, by1 - oy);
    if (by0 < oy && !st) drawSky(g, room, ox, oy, bx0, bx1);
    drawFieldArt(R, room, x0, y0, x1, y1);
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) if (inStation(room, x, y)) stationFloor(pen(g, ox + x * T, oy + y * T), x, y);
    for (i = 0; i < zones.length; i++) stationRails(pen(g, ox + zones[i].x0 * T, oy + zones[i].y0 * T));
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) if (wall(room, x, y) && inStation(room, x, y)) stationWall(pen(g, ox + x * T, oy + y * T), room, x, y);
    for (i = 0; i < zones.length; i++) stationDecor(pen(g, ox + zones[i].x0 * T, oy + zones[i].y0 * T));
    /* the one shadow the light cannot throw: trees and huts are not solid ground */
    e = room.entities || [];
    for (i = 0; i < e.length; i++) if (e[i] && e[i].t === 'savannaprop' && SHADE[e[i].v]) longShade(g, ox + e[i].x * T + 8, oy + (e[i].y + 1) * T, SHADE[e[i].v]);
    s = structures(room);
    for (i = 0; i < s.length; i++) {
      e = s[i];
      if (e.x > x1 + 1 || e.x + e.w < x0 - 1 || e.y > y1 + 1 || e.y + e.h < y0 - 1) continue;
      structure(g, room, ox, oy, e);
    }
  }
  function structure(g, room, ox, oy, s) {
    var w = s.w * T, h = s.h * T, R = pen(g, ox + s.x * T + (w >> 1), oy + (s.y + s.h) * T), i, k;
    if (s.f === roundHut) for (i = 0; i < 6; i++) tuft(R, (i & 1 ? 1 : -1) * ((w >> 1) - 3 - i), -h + 12 + i * 5, 2, s.seed + i, STRAW);
    s.f(R, w, h, s.seed);
    for (i = -(w >> 1) + 3; i < (w >> 1) - 2; i += 7) {
      k = hs(i, s.seed, 211);
      if (k < 0.3 && s.f !== roundHut && s.f !== longHouse || k < 0.08) tuft(R, i, 1, k < 0.07 ? 2 : 1, s.seed + i, k < 0.05 ? BUSH.slice(1) : STRAW);
    }
  }
  /* [trunk height, crown width, crown height]: a violet shape lying east-south-east of the foot */
  var SHADE = { acacia: [34, 30, 5], baobab: [38, 26, 7], deadtree: [40, 12, 2], hut: [20, 20, 9], windpoles: [0, 0, 0] };
  function longShade(g, x, y, s) {
    var i, cx = x + s[0], cy = y - Math.round(s[0] * 0.36), hw;
    if (!s[0]) return;
    g.globalAlpha = 0.34; g.fillStyle = '#33244A';
    for (i = 3; i < s[0] - s[1] * 0.5; i += 2) g.fillRect(x + i, y - 2 - Math.round(i * 0.36), 2, 4);
    for (i = -s[2]; i <= s[2]; i++) { hw = Math.round(s[1] * Math.sqrt(1 - i * i / ((s[2] + 1) * (s[2] + 1)))) - hi(i, s[1], 221, 4); g.fillRect(cx - hw + i, cy + i, hw * 2, 1); }
    g.globalAlpha = 1;
  }

  /* One bake = a grid of <=CHUNK-px canvases covering the whole padded room.
     Chunks tile [0,cw)x[0,ch) exactly, including the margins. */
  function bake(room) {
    var hit = bakes[room.id];
    if (hit) return hit;
    var ox = MX * T, oy = MY * T, rw = room.w * T, rh = room.h * T;
    var cw = rw + 2 * ox, ch = rh + 2 * oy;
    var set = { id: room.id, ox: ox, oy: oy, cw: cw, ch: ch, chunks: [] };
    var x0, y0, cw2, ch2, cv, g, chunk;
    for (y0 = 0; y0 < ch; y0 += CHUNK) {
      for (x0 = 0; x0 < cw; x0 += CHUNK) {
        cw2 = Math.min(CHUNK, cw - x0); ch2 = Math.min(CHUNK, ch - y0);
        cv = mk(cw2, ch2);
        g = cv.getContext && cv.getContext('2d');
        chunk = { cv: cv, px0: x0, py0: y0, w: cw2, h: ch2 };
        set.chunks.push(chunk);
        if (!g) continue;
        /* Identity for the first chunk: skip it so tiny rooms also bake under
           minimal 2D stubs that implement save/restore but not translate. */
        if (x0 || y0) { g.save(); g.translate(-x0, -y0); }
        paintRoom(g, room, ox, oy, x0, y0, x0 + cw2, y0 + ch2);
        if (x0 || y0) g.restore();
      }
    }
    bakes[room.id] = set;
    /* Callers that only inspect paints[id] see the first chunk. */
    paints[room.id] = set.chunks.length ? set.chunks[0].cv : null;
    return set;
  }

  /* blit only what the screen can see */
  KK.kind('savannafloor', {
    interactive: function () { return false; },
    floor: true,
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || !room.grid) return;
      var set = bake(room), S = d.S || 1;
      var dx = Math.round(d.sx - (e.x + 0.5) * T * S - set.ox * S);
      var dy = Math.round(d.sy - (e.y + 1) * T * S - set.oy * S);
      var W = (g.canvas && g.canvas.width) || 4096, H = (g.canvas && g.canvas.height) || 4096;
      var sm = g.imageSmoothingEnabled, chunks = set.chunks;
      var i, c, cdx, cdy, x0, y0, x1, y1;
      g.imageSmoothingEnabled = false;
      for (i = 0; i < chunks.length; i++) {
        c = chunks[i];
        cdx = dx + c.px0 * S; cdy = dy + c.py0 * S;
        x0 = Math.max(0, Math.floor(-cdx / S)); y0 = Math.max(0, Math.floor(-cdy / S));
        x1 = Math.min(c.w, Math.ceil((W - cdx) / S)); y1 = Math.min(c.h, Math.ceil((H - cdy) / S));
        if (x1 <= x0 || y1 <= y0) continue;
        g.drawImage(c.cv, x0, y0, x1 - x0, y1 - y0,
          cdx + x0 * S, cdy + y0 * S, (x1 - x0) * S, (y1 - y0) * S);
      }
      g.imageSmoothingEnabled = sm;
    },
    drawPixi: function (root, e, d) {
      KK.all.savannafloor.draw(L().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    }
  });

  /* ── props: cached sprites, foot at 0, 0; f = the pose of what the wind moves (0..2) ── */
  function outline(g, w, h) {
    var d, o = [], x, y, i;
    try { d = g.getImageData(0, 0, w, h).data; } catch (err) { return; }
    function a(px, py) { return px >= 0 && py >= 0 && px < w && py < h && d[(py * w + px) * 4 + 3] > 40; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) o.push(x, y);
    }
    g.fillStyle = INK;
    for (i = 0; i < o.length; i += 2) g.fillRect(o[i], o[i + 1], 1, 1);
  }
  function post(R, x, y, h, w, pal) {
    R(x, y - h, w, h, pal[2]); R(x, y - h, 1, h, pal[4]); R(x + w - 1, y - h, 1, h, pal[0]); if (w > 3) R(x + w - 2, y - h, 1, h, pal[1]);
  }
  /* a hung lantern: the only thing out here that shines by itself */
  function lamp(R, x, y) {
    R(x, y - 4, 1, 3, WOOD[3]); R(x - 2, y - 1, 5, 1, WOOD[3]); R(x - 2, y, 5, 5, WOOD[0]);
    R(x - 1, y, 3, 4, '#FFB648'); R(x, y + 1, 1, 2, '#FFE07A'); R(x - 2, y + 5, 5, 1, WOOD[2]);
  }
  /* a striped awning with a hanging, scalloped hem */
  function awning(R, x, y, w, h, a, b, f) {
    var i, r, p, n = Math.round(w / 6);
    for (i = 0; i < n; i++) {
      p = i & 1 ? b : a;
      for (r = 0; r < h; r++) R(x + i * 6 - (r >> 2), y + r, 6, 1, r === 0 ? p[3] : r < h * 0.45 ? p[2] : r < h - 2 ? at(p, i % 3 === 2 ? 1 : 2) : p[1]);
      R(x + i * 6 - (h >> 2), y + h, 6, 3, p[1]); R(x + i * 6 - (h >> 2), y + h, 6, 1, p[2]);
      R(x + i * 6 - (h >> 2) + 1 + ((i + f) % 3 === 0 ? 1 : 0), y + h + 3, 3, 1, p[1]);
    }
    for (i = 3; i < h - 1; i += 4) for (r = 2; r < w - 3; r += 6) { R(x + r - (i >> 2), y + i, 2, 1, BONE[2]); }
    R(x - (h >> 2), y + h - 1, w, 1, INK);
  }
  function crate(R, x, y, w, h) {
    R(x, y - h, w, h, WOOD[2]); R(x, y - h, w, 1, WOOD[4]); R(x, y - h + 3, w, 1, WOOD[1]); R(x, y - 2, w, 1, WOOD[1]); R(x, y - h, 1, h, WOOD[3]); R(x + w - 1, y - h, 1, h, WOOD[0]);
  }
  function fruit(R, x, y, pal) { R(x, y - 2, 3, 2, pal[2]); R(x, y - 2, 2, 1, pal[3]); R(x + 2, y - 1, 1, 1, pal[1]); }

  function pAcacia(R) {
    var P = BUSH, i;
    R(-6, -2, 12, 2, WOOD[1]); R(-8, -1, 16, 1, WOOD[0]);
    for (i = 0; i < 18; i++) { R(-3 + (i >> 3), -i - 2, 5, 1, WOOD[2]); R(-3 + (i >> 3), -i - 2, 1, 1, WOOD[4]); R(-2 + (i >> 3), -i - 2, 1, 1, WOOD[3]); R(1 + (i >> 3), -i - 2, 1, 1, WOOD[1]); }
    ln(R, 0, -18, -15, -35, WOOD[1], 3); ln(R, -1, -19, -15, -36, WOOD[3], 1);
    ln(R, 1, -18, 14, -34, WOOD[1], 3); ln(R, 1, -19, 13, -34, WOOD[2], 1);
    ln(R, 0, -19, 1, -36, WOOD[1], 2); ln(R, -8, -27, -22, -33, WOOD[1], 1); ln(R, 8, -26, 22, -32, WOOD[1], 1);
    crown(R, 17, -34, 13, 4, 7, P.slice(0, 5)); crown(R, -18, -36, 13, 5, 5, P);
    crown(R, 1, -40, 22, 7, 9, P);
    R(-9, -36, 3, 1, WOOD[1]); R(6, -36, 4, 1, WOOD[1]);
  }
  function pHut(R) { R(-20, -1, 40, 1, MUD[0]); roundHut(R, 48, 42, 4); R(15, -20, 6, 1, WOOD[2]); lamp(R, 20, -16); }
  function pWell(R) {
    var i, r, x;
    /* a drum of fitted stone, the far rim, the black water */
    R(-13, -12, 26, 12, ROCK[1]); R(-14, -11, 28, 9, ROCK[2]);
    for (r = 0; r < 3; r++) for (i = -2; i < 3; i++) { x = i * 7 - 4 + (r & 1) * 3; if (x < -14) x = -14; R(x, -9 + r * 3, Math.min(6, 14 - x), 2, at(ROCK, 3 - (i > 0 ? 1 : 0))); R(x, -9 + r * 3, Math.min(5, 14 - x), 1, at(ROCK, 4 - (i > 0 ? 1 : 0))); }
    R(-12, -15, 24, 2, ROCK[3]); R(-14, -13, 28, 4, ROCK[4]); R(-14, -13, 28, 1, ROCK[5]); R(-10, -14, 20, 4, INK); R(-9, -11, 18, 1, INDIGO[1]); R(-6, -12, 5, 1, INDIGO[3]);
    R(-14, -9, 28, 1, ROCK[1]); R(-12, 0, 24, 1, ROCK[0]);
    post(R, -14, -9, 25, 3, WOOD); post(R, 11, -9, 25, 3, WOOD);
    R(-16, -37, 32, 3, WOOD[2]); R(-16, -37, 32, 1, WOOD[4]); R(-16, -34, 32, 1, WOOD[0]); R(-12, -36, 3, 4, BONE[1]); R(9, -36, 3, 4, BONE[1]);
    R(4, -34, 1, 14, BONE[1]); R(1, -21, 7, 1, WOOD[4]); R(1, -20, 7, 6, WOOD[2]); R(1, -20, 1, 6, WOOD[3]); R(1, -18, 7, 1, OCHRE[2]); R(2, -14, 5, 1, WOOD[1]);
    lamp(R, -5, -29);
    put(R, POT, keyed(BRICK, { o: BONE[2] }), 12, -8);
  }
  function pBaobab(R) {
    var i, hw, k, P = ['#33262F', '#4E3A3E', '#6E5350', '#8C6D60', '#A98873', '#BFA088'];
    for (i = 0; i < 36; i++) {
      hw = i < 6 ? 17 - i : i < 26 ? 11 + (i === 14 || i === 15 ? 1 : 0) : 11 - ((i - 26) >> 2);
      R(-hw, -i - 1, hw * 2, 1, P[2]); R(-hw, -i - 1, hw, 1, P[3]); R(-hw, -i - 1, 3, 1, P[5]); R(-hw + 3, -i - 1, 4, 1, P[4]); R(hw - 5, -i - 1, 5, 1, P[1]);
    }
    for (i = 0; i < 6; i++) { k = -8 + i * 3; R(k, -32 + hi(i, 7, 640, 6), 1, 12 + hi(i, 9, 640, 14), i < 3 ? P[2] : P[1]); R(k + 1, -28 + hi(i, 6, 640, 6), 1, 8 + hi(i, 5, 640, 9), i < 3 ? P[4] : P[3]); }
    /* the hollow at its foot, and what people tied round the trunk */
    R(-4, -12, 8, 12, INK); R(-3, -14, 6, 2, INK); R(-5, -10, 1, 9, P[4]); R(4, -11, 1, 10, P[1]);
    R(-11, -20, 22, 3, RED[2]); R(-11, -20, 22, 1, RED[3]); for (i = -10; i < 10; i += 4) R(i, -19, 2, 1, BONE[2]);
    R(5, -17, 2, 7, RED[2]); R(8, -17, 2, 5, RED[1]);
    R(-22, -2, 7, 2, P[2]); R(-22, -2, 6, 1, P[4]); R(16, -2, 7, 2, P[1]); R(-13, 0, 26, 1, P[0]);
    ln(R, -7, -34, -20, -46, P[2], 5); ln(R, -7, -35, -20, -47, P[4], 2); ln(R, -2, -36, -5, -52, P[2], 5); ln(R, -2, -37, -5, -52, P[4], 1);
    ln(R, 3, -36, 9, -50, P[1], 5); ln(R, 3, -36, 9, -51, P[3], 1); ln(R, 7, -33, 22, -44, P[1], 4); ln(R, 7, -34, 21, -45, P[3], 1);
    ln(R, -20, -46, -29, -48, P[2], 2); ln(R, -18, -46, -22, -55, P[3], 2); ln(R, 21, -44, 30, -47, P[1], 2); ln(R, 20, -45, 23, -53, P[2], 2);
    crown(R, -28, -50, 9, 4, 3, BUSH); crown(R, -18, -56, 10, 5, 4, BUSH); crown(R, -3, -58, 11, 5, 5, BUSH); crown(R, 12, -56, 10, 4, 6, BUSH.slice(0, 5)); crown(R, 27, -49, 10, 4, 8, BUSH.slice(0, 5));
  }
  function pKraal(R) { thornWall(R, 64, 16, 77); post(R, -33, 0, 21, 3, WOOD); post(R, 30, 0, 21, 3, WOOD); post(R, -2, 0, 19, 3, WOOD); put(R, SKULL, bonePal(), -5, -24); R(-32, -7, 64, 1, BONE[1]); }
  function pStall(R, f) {
    var i;
    R(-17, -30, 34, 18, INK); R(-15, -28, 30, 1, WOOD[2]); R(-15, -20, 30, 1, WOOD[2]);
    /* on the shelf: folded cloth, gourds */
    R(-14, -24, 7, 4, INDIGO[2]); R(-14, -24, 7, 1, INDIGO[3]); R(-14, -22, 7, 1, BONE[1]); R(-6, -23, 6, 3, RED[2]); R(-6, -23, 6, 1, RED[3]); put(R, GOURD, keyed(OCHRE), 7, -28);
    post(R, -19, 0, 36, 3, WOOD); post(R, 16, 0, 36, 3, WOOD);
    awning(R, -18, -40, 42, 12, RED, BONE.slice(0, 4), f);
    /* the counter and three baskets of things */
    R(-20, -13, 40, 3, WOOD[3]); R(-20, -13, 40, 1, WOOD[4]); R(-20, -10, 40, 1, WOOD[0]); R(-18, -9, 36, 9, WOOD[2]);
    R(-18, -9, 36, 7, INDIGO[1]); for (i = 0; i < 6; i++) { R(-18 + i * 6, -9, 1, 7, INDIGO[0]); R(-16 + i * 6, -7, 2, 2, OCHRE[2]); R(-15 + i * 6, -5, 2, 1, BONE[2]); } R(-18, -3, 36, 1, BONE[1]); R(-18, -2, 36, 2, WOOD[0]);
    put(R, BASKET, keyed(THATCH), -18, -20); put(R, BASKET, keyed(THATCH), -7, -20); put(R, BASKET, keyed(THATCH), 5, -20);
    for (i = 0; i < 3; i++) { fruit(R, -17 + i * 2, -19 - (i & 1), RED); fruit(R, -6 + i * 2, -19 - (i & 1), OCHRE); fruit(R, 6 + i * 2, -19 - (i & 1), TEAL); }
    lamp(R, 1, -24);
    put(R, POT, keyed(BRICK, { o: BONE[2] }), 18, -8);
  }
  /* termite mounds: clay chimneys leaning on each other */
  function spire(R, x, y, w, h, seed, P) {
    var i, hw;
    for (i = 0; i < h; i++) {
      hw = Math.max(1, Math.round(w / 2 * Math.pow(1 - i / h, 0.62) + (hi(i >> 2, 1, seed, 3) - 1)));
      R(x - hw, y - i - 1, hw * 2, 1, P[3]); R(x - hw, y - i - 1, Math.max(1, hw >> 1), 1, P[4]); R(x + Math.max(0, hw - Math.max(1, Math.round(hw * 0.7))), y - i - 1, Math.max(1, Math.round(hw * 0.7)), 1, P[2]); R(x + hw - 1, y - i - 1, 1, 1, P[1]);
      if (i % 5 === 3 && hw > 3) R(x - hw + 2 + hi(i, 2, seed, hw), y - i - 1, 3, 1, P[1]);
    }
    for (i = 0; i < h / 7; i++) R(x - 2 + hi(i, 3, seed, 4), y - 5 - i * 6, 2, 2, P[0]);
  }
  function pMound(R) {
    var P = BRICK.concat(['#B97D5E']);
    spire(R, 7, -2, 13, 24, 2, P); spire(R, -8, -1, 14, 20, 3, P); spire(R, 0, 0, 20, 36, 1, P); spire(R, 12, 0, 10, 11, 4, P); spire(R, -13, 0, 9, 9, 5, P);
    R(-17, -1, 34, 1, P[0]);
  }
  function pStool(R) {
    R(-14, -9, 13, 3, WOOD[3]); R(-14, -9, 13, 1, WOOD[4]); R(-13, -6, 11, 1, WOOD[0]); R(-10, -6, 5, 4, WOOD[2]); R(-10, -6, 1, 4, WOOD[3]); R(-13, -2, 11, 2, WOOD[2]); R(-13, -2, 11, 1, WOOD[3]);
    put(R, DRUM, { '1': WOOD[1], '2': WOOD[2], '3': WOOD[3], '4': BONE[2], r: RED[2], b: BONE[2] }, 2, -14);
    R(4, -5, 6, 4, WOOD[2]); R(4, -5, 1, 4, WOOD[3]); R(3, -1, 8, 1, WOOD[1]);
  }
  function pDeadTree(R) {
    var P = ['#2E2430', '#4A3C42', '#6B5956', '#8F7A6C', '#B09A84'], i;
    for (i = 0; i < 46; i++) { var hw = i < 5 ? 7 - i : i < 30 ? 3 : 2; R(-hw + (i >> 4), -i - 1, hw * 2, 1, P[2]); R(-hw + (i >> 4), -i - 1, 1, 1, P[4]); R(-hw + 1 + (i >> 4), -i - 1, 1, 1, P[3]); R(hw - 1 + (i >> 4), -i - 1, 1, 1, P[1]); }
    ln(R, 0, -30, -14, -42, P[2], 3); ln(R, 0, -31, -14, -43, P[4], 1); ln(R, -14, -42, -24, -44, P[2], 2); ln(R, -13, -42, -16, -54, P[2], 2); ln(R, -16, -53, -21, -57, P[2], 1);
    ln(R, 2, -36, 16, -46, P[1], 3); ln(R, 2, -37, 15, -47, P[3], 1); ln(R, 16, -46, 25, -45, P[1], 1); ln(R, 14, -46, 18, -57, P[1], 2);
    ln(R, 2, -44, -2, -58, P[2], 2); ln(R, 2, -24, 11, -30, P[1], 2);
    /* a vulture has all evening */
    R(-26, -50, 5, 6, INK); R(-27, -48, 7, 4, INK); R(-24, -52, 2, 3, BONE[1]); R(-22, -51, 1, 1, OCHRE[2]); R(-26, -49, 1, 3, INDIGO[1]);
    put(R, SKULL, bonePal(), 7, -8); R(-9, -1, 18, 1, P[0]);
  }
  var ASH = ['#17131F', '#2A2438', '#3A3246', '#4A4256', '#5E5468'], ASHW = ['#100C16', '#1E1928', '#2E2838', '#453C50', '#6E6478'];
  function pBrokenSign(R) {
    var i, y;
    R(-8, -2, 16, 3, ASHW[1]); R(-8, -2, 16, 1, ASHW[3]);
    post(R, -2, 0, 36, 4, ASHW); R(-20, -33, 2, 1, '#8A1020'); R(-19, -32, 1, 2, '#8A1020');
    /* two planks, one split off short, nailed askew on the post */
    for (i = 0; i < 26; i++) {
      y = -38 + (i >> 3);
      R(-22 + i, y, 1, 6, ASHW[2]); R(-22 + i, y, 1, 1, ASHW[4]); R(-22 + i, y + 5, 1, 1, ASHW[0]);
      if (i < 19 + (i & 1) * 2) { R(-22 + i, y + 7, 1, 5, ASHW[1]); R(-22 + i, y + 7, 1, 1, ASHW[3]); R(-22 + i, y + 11, 1, 1, ASHW[0]); }
    }
    R(-24, -37, 2, 4, ASHW[2]); R(-26, -36, 2, 2, ASHW[2]);                                   /* the arrow's point */
    R(-18, -36, 4, 2, '#8A8090'); R(-12, -35, 6, 2, '#8A8090'); R(-3, -34, 3, 2, '#6E6478'); R(-17, -29, 7, 2, '#6E6478'); R(-8, -28, 3, 2, '#6E6478');   /* paint, mostly gone */
    R(-1, -35, 1, 1, INK); R(1, -28, 1, 1, INK);                                               /* nails */
    ln(R, 8, -1, 21, -6, ASHW[2], 4); ln(R, 8, -2, 20, -7, ASHW[4], 1);
    tuft(R, -9, 0, 2, 4, ASH); tuft(R, 6, 1, 2, 7, ASH);
  }
  function pRustCar(R) {
    var P = ['#331E2A', '#552F33', '#7C4438', '#A05B40', '#BB7C54'], i;
    R(-16, -27, 27, 12, P[2]); R(-14, -29, 23, 3, P[3]); R(-14, -29, 23, 1, P[4]); R(-13, -25, 9, 8, INK); R(-2, -25, 10, 8, INK); R(-12, -25, 2, 5, INDIGO[2]); R(-1, -25, 2, 6, INDIGO[1]); R(10, -25, 1, 10, P[1]);
    R(-28, -17, 56, 11, P[2]); R(-28, -17, 56, 1, P[4]); R(-28, -16, 56, 3, P[3]); R(-28, -8, 56, 3, P[1]); R(-29, -13, 2, 6, P[1]); R(27, -15, 2, 8, P[1]);
    for (i = 0; i < 9; i++) R(-25 + i * 6 + hi(i, 3, 820, 3), -13 + hi(i, 4, 820, 4), 4, 2, i & 1 ? P[1] : OCHRE[1]);
    R(-5, -16, 1, 9, P[0]); R(8, -16, 1, 9, P[0]); R(5, -12, 2, 1, BONE[1]); R(-27, -14, 3, 3, BONE[1]); R(-27, -14, 2, 1, BONE[2]);
    R(-22, -8, 11, 8, INK); R(-20, -6, 7, 5, ROCK[1]); R(-18, -5, 3, 3, ROCK[3]);
    R(12, -8, 11, 6, INK); R(13, -3, 9, 3, WOOD[1]);
    tuft(R, -30, 0, 2, 3, STRAW); tuft(R, 4, 0, 2, 5, STRAW); tuft(R, 27, 0, 2, 8, STRAW); R(-28, -1, 56, 1, P[0]);
  }
  /* a drift of blown sand with a crest the light runs along */
  function pDuneCrest(R) {
    var x, i, h, P = ['#17131F', '#2A2438', '#3A3040', '#4A3E4C', '#5C5058', '#7A6E74'];
    /* one rounded mound of px columns: lit windward side in two steps, a shaded slip face behind the crest */
    function mound(cx, rx, hh, crest) {
      for (x = -rx; x <= rx; x++) {
        var u = x < crest ? (crest - x) / (crest + rx) : (x - crest) / (rx - crest);
        h = Math.round(hh * (1 - u * u) * (x < crest ? 1 : 1 - u * 0.35)); if (h < 1) continue;
        if (x < crest) { R(cx + x, -h, 1, h, P[3]); R(cx + x, -h, 1, Math.min(h, 3), P[4]); R(cx + x, -h, 1, 1, P[5]); if (h > 6) R(cx + x, -(h >> 2), 1, h >> 2, P[2]); }
        else { R(cx + x, -h, 1, h, P[2]); R(cx + x, -h, 1, Math.max(1, Math.round(h * (1 - u) * 0.7)), P[1]); R(cx + x, -h, 1, 1, P[4]); }
      }
    }
    mound(-22, 18, 11, 0); mound(8, 32, 22, 4); mound(30, 11, 7, -2);
    for (i = 0; i < 4; i++) { R(-12 + i * 5 - (i & 1) * 3, -5 - i * 3, 7, 1, P[2]); R(-12 + i * 5 - (i & 1) * 3, -4 - i * 3, 7, 1, P[5]); }   /* wind ripples */
    tuft(R, -34, 0, 2, 6, ASH); tuft(R, -6, 1, 2, 3, ASH); tuft(R, 30, 0, 2, 4, ASH);
  }
  function pRoofs(R) {
    var i, x, y, w;
    for (i = 0; i < 5; i++) {
      x = [-34, 30, -12, 12, -40][i]; y = [-10, -9, -5, 0, 0][i]; w = [24, 28, 28, 34, 26][i];
      if (i === 4) { x = -30; }
      plaster(R, x - (w >> 1) + 4, y, w - 8, 9, i, MUD); R(x - 2, y - 7, 4, 7, INK); if (i === 3) R(x - 1, y - 5, 2, 4, '#FFB648');
      cone(R, x, y - 14 - (w >> 1), y - 9, w >> 1, 3, i + 3);
    }
  }
  function pGateposts(R, f) {
    var i, x, k, r;
    for (i = 0; i < 2; i++) {
      x = i ? 15 : -23;
      R(x - 1, -3, 10, 3, ROCK[2]); R(x - 1, -3, 10, 1, ROCK[4]);
      post(R, x, -3, 38, 8, WOOD);
      /* carved: a face, a zigzag, rings */
      R(x + 1, -36, 6, 7, RED[2]); R(x + 1, -36, 6, 1, RED[3]); R(x + 2, -34, 1, 1, BONE[3]); R(x + 5, -34, 1, 1, BONE[3]); R(x + 3, -31, 2, 1, INK);
      for (k = 0; k < 6; k++) R(x + 1 + k, -26 + (k < 3 ? k : 5 - k), 1, 2, BONE[2]);
      for (k = 0; k < 6; k++) R(x + 1 + k, -22 + (k < 3 ? k : 5 - k), 1, 2, INDIGO[2]);
      R(x, -16, 8, 2, OCHRE[2]); R(x, -13, 8, 1, BONE[2]); R(x, -8, 8, 2, RED[2]);
    }
    R(-28, -44, 56, 4, WOOD[2]); R(-28, -44, 56, 1, WOOD[4]); R(-28, -41, 56, 1, WOOD[0]); R(-30, -46, 4, 5, WOOD[3]); R(26, -46, 4, 5, WOOD[3]);
    for (x = -13; x < 15; x += 4) { r = 5 + hi(x, 1, 1400, 7); if (Math.abs(x) < 4) continue; R(x + (f === 1 ? 1 : 0), -40 + (r >> 1), 1, r >> 1, BONE[1]); R(x, -40, 1, r >> 1, BONE[1]); R(x + (f === 1 ? 1 : 0), -40 + r, 2, 2, [RED, TEAL, OCHRE][(x + 13) / 4 % 3][2]); }
    R(-6, -52, 2, 9, WOOD[1]); put(R, ['3.........3', '33.......33', '.33.....33.', '..3333333..', '...33333...', '...k3k32...', '....332....', '....332....', '....k3k....'], bonePal(), -5, -52);
    lamp(R, 0, -36);
  }
  function pMarket(R, f) {
    var i;
    /* one long stand under three cloths, no two the same height */
    R(-31, -28, 62, 15, INK); R(-30, -21, 60, 1, WOOD[2]);
    post(R, -33, 0, 40, 3, WOOD); post(R, -12, 0, 34, 3, WOOD); post(R, 10, 0, 34, 3, WOOD); post(R, 31, 0, 38, 3, WOOD);
    /* hung behind: a drying hide, beads, woven strips */
    R(-28, -26, 12, 10, WOOD[3]); R(-27, -27, 10, 1, WOOD[4]); R(-26, -24, 4, 3, BONE[2]); R(-21, -21, 3, 3, BONE[2]); R(-29, -20, 1, 4, WOOD[3]); R(-16, -20, 1, 4, WOOD[3]);
    for (i = 0; i < 5; i++) { R(-7 + i * 3, -27, 1, 9 - (i & 1) * 3, BONE[1]); R(-7 + i * 3, -24 + (i & 1), 1, 2, TEAL[3]); R(-7 + i * 3, -20 - (i & 1) * 2, 1, 2, RED[3]); }
    R(14, -27, 5, 11, RED[2]); R(14, -24, 5, 1, OCHRE[2]); R(14, -20, 5, 1, BONE[2]); R(21, -27, 5, 9, TEAL[1]); R(21, -24, 5, 1, BONE[2]); R(21, -21, 5, 1, OCHRE[2]);
    awning(R, -34, -45, 24, 13, INDIGO, BONE.slice(0, 4), f); awning(R, 9, -44, 24, 13, TEAL, BONE.slice(0, 4), f + 1); awning(R, -13, -42, 24, 13, OCHRE, RED, f + 2);
    R(-34, -13, 68, 3, WOOD[3]); R(-34, -13, 68, 1, WOOD[4]); R(-34, -10, 68, 1, WOOD[0]);
    R(-32, -9, 64, 9, WOOD[1]); for (i = 0; i < 8; i++) { R(-32 + i * 8, -9, 7, 8, WOOD[2]); R(-32 + i * 8, -9, 1, 8, WOOD[3]); }
    put(R, BASKET, keyed(THATCH), -30, -20); put(R, POT, keyed(BRICK, { o: BONE[2] }), -19, -21); put(R, GOURD, keyed(OCHRE), -9, -20); put(R, GOURD, keyed(OCHRE), -3, -20); put(R, BASKET, keyed(THATCH), 5, -20); put(R, POT, keyed(INDIGO, { o: BONE[2] }), 17, -21);
    for (i = 0; i < 3; i++) { fruit(R, -29 + i * 2, -19 - (i & 1), RED); fruit(R, 6 + i * 2, -19 - (i & 1), OCHRE); }
    crate(R, -30, 0, 10, 7); crate(R, 21, 1, 11, 8); R(-17, -6, 8, 6, STRAW[2]); R(-17, -6, 8, 1, STRAW[4]); R(-15, -8, 4, 2, STRAW[3]);
    lamp(R, 1, -25);
  }
  function pFireRing(R) {
    var i, a, x, y;
    R(-11, -6, 22, 6, '#3A2630'); R(-9, -7, 18, 1, '#3A2630');
    for (i = 0; i < 6; i++) { a = Math.PI + (i + 0.5) / 6 * Math.PI; x = Math.round(Math.cos(a) * 11); y = Math.round(Math.sin(a) * 4) - 3; boulder(R, x, y, 5, 4, i, ROCK); }
    ln(R, -7, -2, 5, -6, WOOD[1], 2); ln(R, -7, -3, 5, -7, WOOD[3], 1); ln(R, 7, -2, -5, -6, WOOD[1], 2);
    R(-4, -3, 3, 1, '#FF8A3C'); R(2, -4, 3, 1, '#FF8A3C');
    for (i = 0; i < 6; i++) { a = (i + 0.5) / 6 * Math.PI; boulder(R, Math.round(Math.cos(a) * 12), Math.round(Math.sin(a) * 3), 6, 5, i + 9, ROCK); }
    /* three legs and a black pot */
    ln(R, -12, -2, -1, -32, WOOD[1], 2); ln(R, -12, -3, -2, -32, WOOD[3], 1); ln(R, 12, -2, 1, -32, WOOD[1], 2); R(-3, -31, 6, 2, BONE[1]); R(0, -29, 1, 6, WOOD[3]);
    R(-6, -23, 12, 2, ROCK[2]); R(-6, -23, 12, 1, ROCK[4]); R(-5, -21, 10, 5, ROCK[1]); R(-5, -21, 2, 5, ROCK[3]); R(-4, -16, 8, 1, INK); R(-3, -16, 6, 1, '#C8602E');
  }
  /* shallow water in a ring of drying mud: it holds the last of the sky */
  function pWaterhole(R, f) {
    var r, w, i, x, rows = [10, 17, 21, 24, 26, 27, 28, 28, 28, 27, 26, 23, 19, 12], W = ['#2A2A50', '#3B3866', '#5A4878', '#8A5A7E', '#B87A78'];
    for (r = 0; r < 14; r++) { w = rows[r] + 4; R(-w + 3 + (r >> 2), -19 + r, w * 2 - 3, 2, GROUND.m[0]); }
    for (r = 0; r < 14; r++) { w = rows[r] + 2; R(-w + 3 + (r >> 2), -19 + r, w * 2 - 3, 1, at(GROUND.m, r < 3 ? 2 : 4)); }
    for (r = 0; r < 12; r++) { w = rows[r + 1] - 1; x = -w + 3 + (r >> 2); R(x, -17 + r, w * 2 - 3, 1, r < 2 ? W[0] : r < 5 ? W[1] : r < 9 ? W[2] : W[1]); if (r > 1) R(x, -17 + r, 3, 1, W[1]); }
    for (i = 0; i < 6; i++) { r = 3 + i * 1.4 | 0; x = -14 + hi(i, 1, 231, 16) + (i + f) % 3; R(x, -17 + r, 9 + hi(i, 2, 231, 8), 1, i % 3 === 0 ? W[4] : W[3]); }
    for (i = 0; i < 4; i++) { x = -5 + (i & 1) * 2 - (f === 1 ? 1 : 0); R(x, -15 + i * 2, 7 - i, 1, '#D8A67C'); }
    /* reeds with heavy heads, a heron's worth of quiet */
    for (i = 0; i < 9; i++) { x = i < 5 ? -28 + i * 2 : 22 + (i - 5) * 3; r = 12 + hi(i, 3, 231, 9); R(x, -r - 5, 1, r, BUSH[3]); R(x + 1, -r - 3, 1, r - 5, BUSH[1]); if (i & 1) { R(x, -r - 8, 2, 4, WOOD[2]); R(x, -r - 8, 1, 4, WOOD[3]); } else R(x + 1, -r - 6, 2, 1, BUSH[4]); }
    boulder(R, -20, -3, 10, 6, 3, ROCK); boulder(R, 15, -2, 7, 4, 5, ROCK); boulder(R, 21, -4, 5, 3, 6, ROCK);
  }
  function pLoom(R, f) {
    var i, r, p;
    post(R, -18, 0, 38, 3, WOOD); post(R, 15, 0, 38, 3, WOOD); R(-21, -39, 42, 3, WOOD[3]); R(-21, -39, 42, 1, WOOD[4]); R(-21, -36, 42, 1, WOOD[0]);
    /* kente half woven: blocks above, bare warp under */
    for (r = 0; r < 5; r++) for (i = 0; i < 5; i++) {
      p = [RED, OCHRE, INDIGO, TEAL][(r * 3 + i * 2 + (i >> 1)) % 4]; R(-14 + i * 6, -35 + r * 4, 6, 4, p[2]); R(-14 + i * 6, -35 + r * 4, 6, 1, p[3]);
      if ((r + i) & 1) { R(-13 + i * 6, -33 + r * 4, 4, 1, BONE[2]); } else { R(-12 + i * 6, -34 + r * 4, 2, 2, p[1]); }
    }
    for (i = 0; i < 15; i++) R(-14 + i * 2, -15, 1, 10, i & 1 ? BONE[1] : OCHRE[2]);
    R(-16, -15 + f, 32, 2, WOOD[3]); R(-16, -15 + f, 32, 1, WOOD[4]); R(-16, -6, 32, 3, WOOD[2]); R(-16, -6, 32, 1, WOOD[4]);
    put(R, BASKET, keyed(THATCH), 18, -7); R(19, -9, 3, 3, RED[2]); R(22, -10, 3, 3, INDIGO[2]); R(25, -8, 2, 2, OCHRE[2]); R(19, -9, 1, 1, RED[3]); R(22, -10, 1, 1, INDIGO[3]);
  }
  function pMidden(R, f) {
    var i, x, y, w, r;
    for (r = 0; r < 13; r++) { w = Math.round(21 * Math.sqrt(1 - Math.pow(r / 13.5, 2))); R(-w, -r - 1, w * 2, 1, r < 3 ? BONE[0] : BONE[1]); R(w - (w >> 1), -r - 1, w >> 1, 1, BONE[0]); }
    for (i = 0; i < 34; i++) {
      r = hi(i, 2, 1430, 12); w = Math.round(20 * Math.sqrt(1 - Math.pow(r / 13.5, 2))); x = -w + 1 + hi(i, 1, 1430, w * 2 - 5); y = -r;
      R(x, y - 3, 4, 3, x > 6 ? BONE[1] : BONE[2]); R(x, y - 3, 3, 1, x > 6 ? BONE[2] : BONE[3]); R(x + 1, y - 2, 2, 1, i % 4 ? BONE[0] : RED[2]); R(x, y, 4, 1, WOOD[1]);
    }
    /* the crooked chime pole */
    ln(R, 14, -8, 17, -40, WOOD[2], 2); ln(R, 14, -8, 17, -40, WOOD[4], 1); ln(R, 17, -40, 3, -37, WOOD[3], 2);
    for (i = 0; i < 4; i++) { x = 3 + i * 3 + ((i + f) % 3 === 0 ? 1 : 0); w = 5 + (i * 5) % 7; R(x, -35, 1, w, BONE[1]); R(x - 1, -35 + w, 3, 3, i & 1 ? TEAL[2] : BONE[2]); R(x - 1, -35 + w, 2, 1, i & 1 ? TEAL[3] : BONE[3]); }
  }
  /* the story wall: cattle and people, all walking left */
  var COW = ['2.2.........', '222.........', '.3222222223.', '.33222222332', '...222222.32', '...2.2.2.2.2', '...2.2.2.2..'];
  var MAN = ['.2.', '222', '.23', '222', '.2.', '2.2', '2.2'];
  function pPaintedWall(R) {
    var i;
    plaster(R, -29, 0, 58, 31, 5, ['#4B3038', '#6E4844', '#93674F', '#B08A66', '#BFA07A']);
    R(-29, -27, 58, 2, RED[2]); R(-29, -24, 58, 1, RED[2]);
    mural(R, -27, -10, 54, 1, 0); R(-29, -11, 58, 1, RED[1]);
    put(R, COW, { '2': RED[1], '3': BONE[3] }, -25, -20); put(R, MAN, { '2': INK, '3': OCHRE[3] }, -11, -20); put(R, COW, { '2': INDIGO[1], '3': BONE[3] }, -5, -20); put(R, COW, { '2': RED[1], '3': BONE[3] }, 9, -20); put(R, MAN, { '2': INK, '3': OCHRE[3] }, 23, -20);
    R(18, -22, 1, 0, INK);
    slope(R, -32, 64, -36, -29, 9, true);
    put(R, POT, keyed(OCHRE, { o: RED[2] }), 20, -8); for (i = 0; i < 3; i++) { R(-26 + i * 5, -3, 4, 3, WOOD[1]); R(-25 + i * 5, -4, 2, 1, [RED, BONE, OCHRE][i][2]); }
  }
  /* steps cut up the side of the great mound */
  function pStair(R) {
    var P = BRICK.concat(['#B97D5E']), i, w;
    spire(R, -10, -2, 16, 30, 6, P); spire(R, 13, 0, 13, 22, 7, P); spire(R, 2, -1, 32, 40, 8, P);
    for (i = 0; i < 8; i++) { w = 14 - i; R(-3 - (w >> 1) + i, -4 - i * 4, w, 4, P[1]); R(-3 - (w >> 1) + i, -4 - i * 4, w, 2, P[4]); R(-3 - (w >> 1) + i, -4 - i * 4, w, 1, BONE[1]); }
    R(1, -38, 6, 7, INK); R(2, -39, 4, 1, INK); R(3, -36, 2, 1, BONE[2]); R(2, -35, 1, 2, BONE[2]); R(5, -35, 1, 2, BONE[2]);
    R(-16, 0, 36, 1, P[0]);
  }
  function pWindPoles(R, f) {
    var i, k, x, h, p, y, b;
    for (i = 0; i < 3; i++) {
      x = -17 + i * 17; h = [40, 47, 37][i]; p = [INDIGO, RED, OCHRE][i];
      post(R, x, 0, h, 3, WOOD); R(x - 1, -h - 2, 5, 3, BONE[2]); R(x - 1, -h - 2, 4, 1, BONE[3]); R(x - 1, -2, 5, 2, ROCK[2]); R(x - 1, -2, 5, 1, ROCK[4]);
      for (k = 0; k < 14; k++) {
        b = Math.round(Math.sin(k * 0.55 + f * 2.1 + i) * (k / 6)); y = -h + 3 + (k >> 2) + b;
        R(x - 1 - k, y, 1, 7 - (k >> 2), at(p, k % 5 === 4 ? 1 : 2)); R(x - 1 - k, y, 1, 1, p[3]); if (k % 5 < 2) R(x - 1 - k, y + 3, 1, 1, BONE[2]);
      }
      for (k = 0; k < 9; k++) { b = Math.round(Math.sin(k * 0.7 + f * 2.1 + i + 2) * (k / 5)); R(x - 1 - k, -h + 16 + b, 1, 3, [TEAL, OCHRE, RED][i][2]); }
    }
    R(-18, 0, 38, 1, WOOD[0]);
  }
  /* [width, height, painter, sways] */
  var PROPS: any = {
    acacia: [66, 50, pAcacia], hut: [52, 54, pHut], well: [38, 40, pWell], baobab: [78, 66, pBaobab],
    kraal: [68, 28, pKraal], stall: [48, 44, pStall, 1], mound: [38, 38, pMound], stool: [30, 16, pStool],
    deadtree: [56, 62, pDeadTree], brokensign: [52, 42, pBrokenSign], rustcar: [66, 34, pRustCar],
    dunecrest: [84, 32, pDuneCrest], roofs: [100, 40, pRoofs],
    gateposts: [64, 56, pGateposts, 1], market: [76, 50, pMarket, 1], firering: [36, 36, pFireRing],
    waterhole: [68, 34, pWaterhole, 1], loom: [60, 42, pLoom, 1], midden: [48, 44, pMidden, 1],
    paintedwall: [68, 40, pPaintedWall], stair: [48, 44, pStair], windpoles: [72, 52, pWindPoles, 1]
  };
  var LAMPS = { stall: 34, market: 46, hut: 30, gateposts: 36, well: 32, firering: 60 };
  var spr = {};
  function propSprite(v, f?) {
    var p = PROPS[v], key = v + (f || 0), pw, ax, ay;
    if (!p || !A()) return null;
    if (spr[key]) return spr[key];
    pw = p[0]; ax = Math.ceil(pw * 0.5) + 4; ay = p[1] + 5;
    spr[key] = A().sprite('vzs:' + key, ax * 2, ay + 6, ax, ay, function (R, g) {
      p[2](R, f || 0);
      outline(g, ax * 2, ay + 6);
    });
    return spr[key];
  }
  function pose(e, d) { return PROPS[e.v] && PROPS[e.v][3] && !still() ? [0, 1, 2, 1][(((d.now || 0) / 460 | 0) + e.x) & 3] : 0; }

  KK.kind('savannaprop', {
    interactive: function () { return false; },
    width: function () { return 16; },
    reach: function (e) {
      var p = PROPS[e.v];
      /* the engine culls by the anchor; the widest props stand far out of it */
      return p ? Math.round(p[0] * 1.6) : 0;
    },
    draw: function (g, e, d) {
      var s = propSprite(e.v, pose(e, d)), S = d.S || 1;
      if (!s) {
        if (PROPS[e.v]) return;
        g.fillStyle = '#FF00FF';
        g.fillRect(d.sx - 8 * S, d.sy - 16 * S, 16 * S, 16 * S);
        return;
      }
      A().blit(g, s, d);
      if (e.v === 'firering') A().flame(g, d.sx, d.sy - 4 * S, S, 1, d.now || 0, e.x);
    },
    light: function (e) {
      var r = LAMPS[e.v];
      return r ? { r: r, col: e.v === 'firering' ? '#FF9A48' : '#FFC070', glow: 0.18, a: e.v === 'firering' ? 0.62 : 0.5, flicker: true } : null;
    },
    drawPixi: function (root, e, d) {
      KK.all.savannaprop.draw(L().pixiContext(root, { prefix: 'engine/room/' }), e, d);
    }
  });

  /* ── station lantern: an iron cage on a chain, a real flame in it ── */
  function lanternSprite() {
    if (!A()) return null;
    return A().sprite('vzs:lantern', 18, 34, 9, 30, function (R, g) {
      for (var i = 0; i < 5; i++) R(i & 1, -28 + i * 2, 1, 2, ROCK[3]);
      R(-2, -19, 5, 2, ROCK[3]); R(-4, -17, 9, 2, ROCK[2]); R(-4, -17, 9, 1, ROCK[4]);
      R(-4, -15, 9, 11, INK); R(-4, -15, 1, 11, ROCK[3]); R(4, -15, 1, 11, ROCK[1]); R(-4, -4, 9, 2, ROCK[2]); R(-4, -4, 9, 1, ROCK[4]);
      outline(g, 18, 34);
    });
  }
  KK.kind('stationlamp', {
    interactive: function () { return false; },
    width: function () { return 8; },
    draw: function (g, e, d) {
      var S = d.S || 1, s = lanternSprite();
      if (!s) return;
      A().blit(g, s, d);
      A().flame(g, d.sx + (S >> 1), d.sy - 4 * S, S, 1, d.now || 0, (e.x * 3 + e.y) | 0);
    },
    drawPixi: function (root, e, d) {
      KK.all.stationlamp.draw(L().pixiContext(root, { prefix: 'engine/room/' }), e, d);
    },
    light: function () { return { r: 54, col: '#FFB860', glow: 0.18, a: 0.6, flicker: true }; }
  });

  /* ── the air: dust and chaff on the wind, birds, smoke, a dust devil. Nothing is pinned to the screen. */
  KK.kind('savannafx', {
    interactive: function () { return false; },
    draw: function (g, e, d) {
      var room = roomOf(d);
      if (!room || room.tileset === 'station') return;
      var S = d.S || 1, hold = still(), t = hold ? 0 : (d.now || 0);
      var ox = Math.round(d.sx - (e.x + 0.5) * T * S), oy = Math.round(d.sy - (e.y + 1) * T * S);
      var rw = room.w * T, rh = room.h * T, W = (g.canvas && g.canvas.width) || 1280, H = (g.canvas && g.canvas.height) || 720;
      var vl = Math.max(0, -ox / S - T), vr = Math.min(rw, (W - ox) / S), vt = Math.max(0, -oy / S - T), vb = Math.min(rh, (H - oy) / S);
      var i, j, x, y, k, z, s, b, step = Math.floor(t / 90), cw = Math.min(96, rw), ch = Math.min(72, rh);
      var flip = hold ? 0 : Math.floor(t / 400) & 1;
      if (vr <= vl || vb <= vt) return;
      /* chaff: one straw per 96 x 72 px of ground, tumbling east in whole px */
      for (j = Math.floor(vt / ch); j * ch < vb; j++) for (i = Math.floor(vl / cw) - 1; i * cw < vr; i++) {
        k = hs(i, j, 241);
        x = i * cw + ((Math.floor(k * cw) + step) % cw); y = j * ch + Math.floor(hs(i, j, 242) * ch * 0.83) + ((step + Math.floor(k * 40)) % 24 < 12 ? 0 : 2);
        if (x < vl || x > vr - 3 || y < vt || y > vb) continue;
        rc(g, ox + x * S, oy + y * S, (k < 0.5 ? 2 : 3) * S, S, k < 0.6 ? STRAW[4] : BONE[3]);
      }
      var sites = room.sites || [];
      for (z = 0; z < sites.length; z++) {
        s = sites[z];
        if (!s.amb || s.x0 * T > vr || (s.x0 + s.w) * T < vl) continue;
        if (s.amb === 'birds') {
          for (i = 0; i < 3; i++) {
            x = s.x0 * T + ((hi(i, z, 251, s.w * T) + (hold ? 0 : Math.floor(t / 110))) % (s.w * T + 60)); y = s.y0 * T + 12 + i * 9 - (Math.floor(x / 30) % 3) * 2;
            if (x < vl || x > vr) continue;
            b = (flip + i) & 1;
            rc(g, ox + x * S, oy + y * S, 2 * S, S, INK);
            rc(g, ox + (x - 3) * S, oy + (y - (b ? 2 : -1)) * S, 3 * S, S, INK); rc(g, ox + (x + 2) * S, oy + (y - (b ? 2 : -1)) * S, 3 * S, S, INK);
          }
        } else if (s.amb === 'smoke') {
          x = (s.x0 + 4) * T + 8; y = (s.y0 + 4) * T - 34;
          g.globalAlpha = 0.55;
          for (i = 0; i < 6; i++) {
            k = ((hold ? 0 : Math.floor(t / 160)) + i * 5) % 30;
            rc(g, ox + (x + Math.round(k * 0.45) + (k % 8 < 4 ? 0 : 1)) * S, oy + (y - k) * S, (2 + (k >> 3)) * S, (2 + (k >> 4)) * S, k < 12 ? ROCK[4] : ROCK[3]);
          }
          g.globalAlpha = 1;
        } else if (s.amb === 'devil') {
          x = s.x0 * T + 20 + (hold ? 0 : Math.floor(t / 130) % (s.w * T - 40)); y = (s.y0 + s.h) * T - 20;
          if (x < vl || x > vr) continue;
          g.globalAlpha = 0.6;
          for (i = 0; i < 9; i++) { b = (i + Math.floor(t / 110)) % 3; rc(g, ox + (x - (i >> 1) - b + (i >> 2)) * S, oy + (y - i * 3) * S, (4 + i) * S, S, i & 1 ? GROUND.d[4] : STRAW[4]); }
          g.globalAlpha = 1;
        }
      }
    },
    drawPixi: function (root, e, d) {
      KK.all.savannafx.draw(L().pixiContext(root, { prefix: 'engine/room/', width: d.w, height: d.h }), e, d);
    }
  });

  NEU.savannaLook = { bake: bake, paints: paints, bakes: bakes, CHUNK: CHUNK,
    T: T, MX: MX, MY: MY, props: PROPS, propSprite: propSprite, horizonHeight: horizonHeight };
})();
