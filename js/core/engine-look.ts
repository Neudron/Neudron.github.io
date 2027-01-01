/* engine-look.js — what the rooms look like.
   ───────────────────────────────────────────────────────────────────
   engine.js decides where things are; this file decides what they look
   like. It owns no state about the game — give it a room, a camera and
   a scale and it draws. Everything here is a pure function of those, so
   the sim never waits on art and a missing canvas feature degrades to
   "less pretty", never to "broken".

   The four decisions this file rests on:

   1. VALUE BEFORE HUE. The tileset palettes are this site's own tokens,
      and they are right about hue and wrong about value: floor, wall and
      the lit path sat within a few percent of each other's lightness, so
      the rooms' own rule ("lit ground is walkable") was invisible. Every
      material keeps its tileset's hue and saturation and is re-mapped
      onto a fixed lightness ladder: wall cap darkest, floor, wall face,
      path brightest. Hue is identity; value is readability.

   2. THREE-QUARTER WALLS FROM THE GRID, NO NEW ART. A solid cell with
      open floor below it shows its FACE (lit from above, mortar or bark
      by zone); a solid cell with solid below is a CAP. The floor under a
      face gets a contact shadow. That single rule turns a pattern of
      squares into a place with walls you can see the front of.

   3. THE STATIC WORLD IS BAKED ONCE. Tiles never change, so a room is
      drawn once into an offscreen canvas at one pixel per world unit and
      blitted per frame. Only things that move — ice shimmer, entities,
      weather, light — are drawn every frame.

   4. LIGHT HAS HARD EDGES. The old dark room used a stepped falloff on
      purpose: every pixel on this site has a hard edge and a smooth
      gradient reads as a different program. The lightmap keeps that —
      four bands per light, rendered at quarter resolution and scaled up
      without smoothing, so the bands come out as pixel steps.

   All of it is ES5 and none of it needs a real canvas to run: under the
   test harness every draw is a no-op proxy, and nothing here reads back
   pixels.                                                             */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};

  var reduced = false;
  try { reduced = (window.NEU && window.NEU.motion) ? window.NEU.motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  /* NEU.motion (motion.js) is the one source; it can change live. */
  if (window.NEU && window.NEU.motion) window.NEU.motion.on(function (r) { reduced = r; });

  /* ── colour ──────────────────────────────────────────────────────── */
  function hex2rgb(h) {
    h = String(h || '#000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgb2hex(r, g, b) {
    function c(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + c(r) + c(g) + c(b);
  }
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) {
      var d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hsl2hex(h, s, l) {
    function f(p, q, t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    var r, g, b;
    if (!s) { r = g = b = l; }
    else {
      var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
      r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3);
    }
    return rgb2hex(r * 255, g * 255, b * 255);
  }
  /* Keep the hue, set the lightness, lift saturation a touch so a very
     dark source colour does not come out grey once it is brighter. */
  function relight(hex, L, satMul?) {
    var c = hex2rgb(hex), hsl = rgb2hsl(c[0], c[1], c[2]);
    return hsl2hex(hsl[0], Math.min(1, hsl[1] * (satMul || 1.15)), L);
  }
  function mix(a, b, t) {
    var x = hex2rgb(a), y = hex2rgb(b);
    return rgb2hex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
  }
  function shade(hex, k) {             /* k > 1 lighter, k < 1 darker */
    var c = hex2rgb(hex);
    return rgb2hex(c[0] * k, c[1] * k, c[2] * k);
  }
  function rgba(hex, a) {
    var c = hex2rgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  /* Stable per-cell noise. The same cell always gets the same crack. */
  function hash(x, y, s) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /* ── zones ───────────────────────────────────────────────────────────
     Keyed by TILESET name, the same key music.js uses, so there is one
     source of truth for "which zone is this". `floor` is the texture
     style; `ambient` is how much light the room has without any lamp;
     `weather` names an atmosphere below. */
  /* grade = the per-scene colour matrix (ART-BIBLE §6): tint lerp by amt (luminance kept), desat, then
     gain/lift. Identity (amt = desat = lift = 0, gain = 1) means no filter at all. ramp = the zone's
     6 art steps (ART-BIBLE §4); `grade()` and `ramp()` below. dungeon/cart/fight/finale are stage keys:
     their painters adopt grade() in Phase 4, the walk engine never asks for them. */
  var G0 = { tint: '#000000', amt: 0, desat: 0, gain: 1, lift: 0 };
  function G(tint, amt, desat, gain, lift) { return { tint: tint, amt: amt, desat: desat, gain: gain, lift: lift }; }
  var STAGE = { floor: 'flag', ambient: 0.8, night: '#05050A', weather: null };
  var ZONES = {
    woods:  { floor: 'grass',   ambient: 0.66, night: '#04060C', weather: 'woods',   warm: '#FFE2A0', grade: G0, moon: true,
              ramp: ['#080A0D', '#142027', '#1E4142', '#2A5C4D', '#3B714F', '#4E8450'] },
    castle: { floor: 'flag',    ambient: 0.74, night: '#06040C', weather: 'dust',    warm: '#FFC873', grade: G('#56405E', 0, 0, 1.08, 0.02),
              ramp: ['#0A0A0C', '#1F1C27', '#382E43', '#56405E', '#765676', '#8D6C84'] },
    city:   { floor: 'cobble',  ambient: 0.78, night: '#04050C', weather: 'drizzle', warm: '#FFB45E', grade: G0,
              ramp: ['#09090C', '#1B1B24', '#2B2B3C', '#3C4354', '#505E6A', '#64797F'] },
    home:   { floor: 'plank',   ambient: 0.86, night: '#050506', weather: 'dust',    warm: '#F3D2A8', grade: G('#353B5D', 0, 0, 0.96, 0), sky: true,
              ramp: ['#09090E', '#191928', '#262643', '#353B5D', '#475A73', '#5C7B88'] },
    dad:    { floor: 'plank',   ambient: 0.35, night: '#0A0908', weather: 'dust',    warm: '#E8C890', grade: G0 },
    prize:  { floor: 'checker', ambient: 0.60, night: '#06040D', weather: 'sparkle', warm: '#D9B8FF', grade: G('#7A327C', 0, 0.10, 0.75, 0),
              ramp: ['#090912', '#211834', '#462459', '#7A327C', '#984780', '#AC657F'] },
    storm:  { floor: 'wet',     ambient: 0.62, night: '#02030B', weather: 'storm',   warm: '#BFD3FF', grade: G0, moon: true, sky: true,
              ramp: ['#0A0A0F', '#171727', '#222642', '#2F405A', '#405F6F', '#537E82'] },
    savanna:{ floor: 'sand',    ambient: 0.50, night: '#24102A', weather: 'heat',    warm: '#FFE2A0', grade: G('#713921', 0.20, 0.15, 0.75, -0.03),
              ramp: ['#14060D', '#321018', '#521A18', '#713921', '#8E632C', '#AA9738'] },
    exo:    { floor: 'metal',   ambient: 0.72, night: '#05060C', weather: 'steam',   warm: '#BFD3FF', grade: G0,
              ramp: ['#09090C', '#1A1B23', '#2A313B', '#3B4A52', '#4E6667', '#617B76'] },
    yard:   { floor: 'sand',    ambient: 0.68, night: '#06050E', weather: 'dust',    warm: '#FFC890', grade: G0,
              ramp: ['#09080E', '#1A1620', '#2E2830', '#4A3E3A', '#6E5A44', '#928064'] },
    dungeon:{ floor: STAGE.floor, ambient: STAGE.ambient, night: STAGE.night, weather: null, warm: '#FF9E4A', grade: G('#553C67', 0, 0, 1.04, 0),
              ramp: ['#0A0A0E', '#1B1B2B', '#342B49', '#553C67', '#7A5180', '#97698E'] },
    cart:   { floor: STAGE.floor, ambient: STAGE.ambient, night: STAGE.night, weather: null, warm: '#FFE2A0', grade: G('#683928', 0, 0, 1.10, 0.01),
              ramp: ['#12070D', '#2E121A', '#4C1D1D', '#683928', '#845E34', '#9E8B41'] },
    fight:  { floor: STAGE.floor, ambient: STAGE.ambient, night: STAGE.night, weather: null, warm: '#FFE2A0', grade: G('#313F5B', 0, 0, 0.74, 0),
              ramp: ['#09090E', '#171727', '#242642', '#313F5B', '#435E70', '#567D84'] },
    finale: { floor: STAGE.floor, ambient: STAGE.ambient, night: STAGE.night, weather: null, warm: '#FFE2A0', grade: G('#4F3B68', 0, 0.15, 1, 0),
              ramp: ['#09090E', '#1B1B2B', '#2F2A4B', '#4F3B68', '#755082', '#996897'] },
    /* generated 15x11 district rooms: inherit parent zone look/weather/grade + starry sky void fill */
    wex_woods:   { floor: 'grass',  ambient: 0.66, night: '#04060C', weather: 'woods',   warm: '#FFE2A0', grade: G0,
                   ramp: ['#080A0D', '#142027', '#1E4142', '#2A5C4D', '#3B714F', '#4E8450'] },
    wex_city:    { floor: 'cobble', ambient: 0.78, night: '#04050C', weather: 'drizzle', warm: '#FFB45E', grade: G0,
                   ramp: ['#09090C', '#1B1B24', '#2B2B3C', '#3C4354', '#505E6A', '#64797F'] },
    wex_savanna: { floor: 'sand',   ambient: 0.64, night: '#24102A', weather: 'heat',    warm: '#FFE2A0', grade: G('#713921', 0.16, 0.12, 0.90, 0),
                   ramp: ['#14060D', '#321018', '#521A18', '#713921', '#8E632C', '#AA9738'] },
    wex_lab:     { floor: 'metal',  ambient: 0.72, night: '#05060C', weather: 'steam',   warm: '#BFD3FF', grade: G0,
                   ramp: ['#09090C', '#1A1B23', '#2A313B', '#3B4A52', '#4E6667', '#617B76'] }
  };
  var NEUTRAL_RAMP = ['#0A0A0B', '#1E1E23', '#34313B', '#4C4554', '#675B6A', '#807180'];
  var ACCENT_RAMP = ['#6A6AD4', '#B892FF', '#F7EBF9'];
  var DEFAULT_ZONE = { floor: 'flag', ambient: 0.8, night: '#05050A', weather: null, warm: '#FFE2A0' };
  var SHIPPED_ZONES: any = {};
  (function () {
    for (var zk in ZONES) {
      var zz: any = ZONES[zk], zg = zz.grade || G0;
      zz.grade = G(zg.tint, zg.amt, zg.desat, zg.gain, zg.lift);
      SHIPPED_ZONES[zk] = {
        floor: zz.floor, ambient: zz.ambient, night: zz.night, weather: zz.weather, warm: zz.warm,
        moon: !!zz.moon, sky: !!zz.sky,
        grade: G(zg.tint, zg.amt, zg.desat, zg.gain, zg.lift),
        ramp: zz.ramp ? zz.ramp.slice() : null
      };
    }
  })();
  function zone(name) { return ZONES[name] || DEFAULT_ZONE; }
  function sameRamp(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (String(a[i]).toLowerCase() !== String(b[i]).toLowerCase()) return false;
    return true;
  }
  function sameGrade(a, b) {
    if (!a || !b) return a === b;
    return String(a.tint).toLowerCase() === String(b.tint).toLowerCase() &&
      a.amt === b.amt && a.desat === b.desat && a.gain === b.gain && a.lift === b.lift;
  }

  /* One pooled filter per scene root. resetPixiPool nulls `filters` on every recycled node, so the filter lives in a
     WeakMap and a recycled or exited node can never carry a stale grade into the next scene. It is keyed by the
     frame root, not the node: the pool hands the art role a different Container every other frame. */
  var gradeMats: any = Object.create(null);
  var gradeBlendCfg = { tint: '#000000', amt: 0, desat: 0, gain: 1, lift: 0 };
  function writeGradeMatrix(g, M) {
    var t = hex2rgb(g.tint);
    var tr = t[0] / 255, tg = t[1] / 255, tb = t[2] / 255;
    var wt = 0.2126 * tr + 0.7152 * tg + 0.0722 * tb || 1;
    var amt = g.amt, inv = 1 - amt, d = g.desat, x = 1 - 2 * d / 3, y = d / 3, gain = g.gain, lift = g.lift;
    var s0 = 0.2126 / wt * amt, s1 = 0.7152 / wt * amt, s2 = 0.0722 / wt * amt;
    var t00 = inv + tr * s0, t01 = tr * s1, t02 = tr * s2;
    var t10 = tg * s0, t11 = inv + tg * s1, t12 = tg * s2;
    var t20 = tb * s0, t21 = tb * s1, t22 = inv + tb * s2;
    M[0]  = gain * (t00 * x + (t01 + t02) * y); M[1]  = gain * (t01 * x + (t00 + t02) * y); M[2]  = gain * (t02 * x + (t00 + t01) * y); M[3]  = 0; M[4]  = lift;
    M[5]  = gain * (t10 * x + (t11 + t12) * y); M[6]  = gain * (t11 * x + (t10 + t12) * y); M[7]  = gain * (t12 * x + (t10 + t11) * y); M[8]  = 0; M[9]  = lift;
    M[10] = gain * (t20 * x + (t21 + t22) * y); M[11] = gain * (t21 * x + (t20 + t22) * y); M[12] = gain * (t22 * x + (t20 + t21) * y); M[13] = 0; M[14] = lift;
    M[15] = 0; M[16] = 0; M[17] = 0; M[18] = 1; M[19] = 0;
    return M;
  }
  function gradeMatrix(g) { return writeGradeMatrix(g, new Array(20)); }
  var gradeFilters = typeof WeakMap === 'function' ? new WeakMap() : null;
  function gradeApply(node, g, staticKey) {
    if (!g || (!g.amt && !g.desat && !g.lift && g.gain === 1)) { node.filters = null; return; }
    var pixi = NEU.gfx && NEU.gfx.pixi;
    var key = pixiPoolRootOf(node), f = gradeFilters.get(key);
    if (!f) { f = new pixi.ColorMatrixFilter(); f.resolution = 'inherit'; gradeFilters.set(key, f); }
    if (staticKey) {
      if (f.__neuGrade !== staticKey) {
        f.matrix = gradeMats[staticKey] || (gradeMats[staticKey] = gradeMatrix(g));
        if (f.resources && f.resources.colorMatrixUniforms && f.resources.colorMatrixUniforms.update) f.resources.colorMatrixUniforms.update();
        f.__neuGrade = staticKey;
      }
    } else {
      var bm = f.__neuMat || (f.__neuMat = new Array(20));
      writeGradeMatrix(g, bm);
      f.matrix = bm;
      if (f.resources && f.resources.colorMatrixUniforms && f.resources.colorMatrixUniforms.update) f.resources.colorMatrixUniforms.update();
      f.__neuGrade = null;
    }
    node.filters = [f];
  }
  /* Backwards-compatible: grade(node, zoneName). Optional (fromZone, blend 0..1) cross-fades between two zones
     with zero per-frame filter or matrix allocation; reduced motion snaps cleanly to zoneName. */
  function grade(node, zoneName, fromZone?, blend?) {
    if (!node) return;
    var pixi = NEU.gfx && NEU.gfx.pixi;
    if (!gradeFilters || !pixi || !pixi.ColorMatrixFilter || NEU.lowEnd) { node.filters = null; return; }
    if (fromZone && fromZone !== zoneName && blend !== undefined && blend < 1 && !reduced) {
      if (blend <= 0) { gradeApply(node, ZONES[fromZone] && ZONES[fromZone].grade, fromZone); return; }
      var ga = (ZONES[fromZone] && ZONES[fromZone].grade) || G0;
      var gb = (ZONES[zoneName] && ZONES[zoneName].grade) || G0;
      var e = blend * blend * (3 - 2 * blend);
      var bg = gradeBlendCfg;
      bg.amt = ga.amt + (gb.amt - ga.amt) * e;
      bg.desat = ga.desat + (gb.desat - ga.desat) * e;
      bg.gain = ga.gain + (gb.gain - ga.gain) * e;
      bg.lift = ga.lift + (gb.lift - ga.lift) * e;
      bg.tint = ga.amt === 0 ? gb.tint : (gb.amt === 0 ? ga.tint : mix(ga.tint, gb.tint, e));
      gradeApply(node, bg, null);
      return;
    }
    gradeApply(node, ZONES[zoneName] && ZONES[zoneName].grade, zoneName);
  }
  function ramp(zoneName) {
    var z = (ZONES[zoneName] && ZONES[zoneName].ramp) ? ZONES[zoneName] : ZONES[zoneName === 'dad' ? 'home' : zoneName];
    return ((z && z.ramp) || NEUTRAL_RAMP).concat(NEUTRAL_RAMP, ACCENT_RAMP);
  }

  /* ── the night around the world (ART-BIBLE §3) ──────────────────────────────────────────────
     The sky behind a room's unwalkable void, and the side-view stages' sky (`sky`, below). It is drawn into the
     frame background, under the graded art and the light, so the grade never touches it. Built once into cached
     textures; per frame it is a few offset sprites and a hard-stepped twinkle. Stars are seeded by zone name. */
  var SKY_BANDS: any[] = [[0, '#120D2A'], [0.30, '#0C0920'], [0.55, '#080614'], [0.70, '#06050D'], [0.85, '#05040B']];
  var STAR_COLS = ['#E8E4F4', '#8C86A8', '#B892FF'];     /* 50 / 30 / 20 % */
  var STAR_TILE = [512, 448], STAR_PER = [1500, 2250], STAR_PAR = [0.1, 0.2];   /* the two depths; 1/1500 + 1/2250 = 1 per 30x30 px */
  var BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function strHash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seededRng(seed) {
    var a = strHash(String(seed));
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  /* The pure generator: one star per `per` px (900 = 1 per 30x30), 2x2 (15 % 3x3) snapped to the pixel grid, kept inside
     w x h so a tile never clips one. `t` is the twinkle group: 0 steady, 1 and 2 blink in antiphase. */
  function skyStars(seed, w, h, per?) {
    var n = Math.round(w * h / (per || 900)), rnd = seededRng(seed), out = [];
    for (var i = 0; i < n; i++) {
      var s = rnd() < 0.15 ? 3 : 2, r = rnd(), tw = rnd();
      out.push({ x: Math.floor(rnd() * (w - s + 1)), y: Math.floor(rnd() * (h - s + 1)), s: s,
        c: r < 0.5 ? STAR_COLS[0] : r < 0.8 ? STAR_COLS[1] : STAR_COLS[2], t: tw < 0.7 ? 0 : tw < 0.85 ? 1 : 2 });
    }
    return out;
  }
  /* the bands and moon bake per size: on a resize or scale change the previous size's texture is destroyed, not left on the GPU */
  var skySized: any = {};
  var skyStarKeys: any = Object.create(null);
  function skySizedTex(kind, n, bake) {
    var last = skySized[kind];
    if (last && last.n === n && last.tex && !last.tex.destroyed) return last.tex;
    if (last && last.tex && !last.tex.destroyed) last.tex.destroy(true);
    var key = 'engine/sky/' + kind + '/' + n;
    var tex = NEU.gfx.texture(key, bake);
    skySized[kind] = { n: n, key: key, tex: tex };
    return tex;
  }
  function skyStarKey(seed, d, t) {
    var e = skyStarKeys[seed];
    if (!e) {
      e = skyStarKeys[seed] = [
        ['engine/sky/stars/' + seed + '/0/0', 'engine/sky/stars/' + seed + '/0/1', 'engine/sky/stars/' + seed + '/0/2'],
        ['engine/sky/stars/' + seed + '/1/0', 'engine/sky/stars/' + seed + '/1/1', 'engine/sky/stars/' + seed + '/1/2']
      ];
    }
    return e[d][t];
  }
  function skyBandsTex(sh) {
    return skySizedTex('bands', sh, function () {
      var cv = mkCanvas(4, sh), g = cv.getContext('2d'), i, y, x;
      for (i = 0; i < SKY_BANDS.length; i++) {
        var y0 = Math.round(SKY_BANDS[i][0] * sh), y1 = i + 1 < SKY_BANDS.length ? Math.round(SKY_BANDS[i + 1][0] * sh) : sh;
        g.fillStyle = SKY_BANDS[i][1]; g.fillRect(0, y0, 4, y1 - y0);
      }
      for (i = 1; i < SKY_BANDS.length; i++) {      /* 10 px multi-step 4x4 Bayer dissolve where two bands meet */
        var yb = Math.round(SKY_BANDS[i][0] * sh);
        var prevB = Math.round(SKY_BANDS[i - 1][0] * sh);
        var nextB = i + 1 < SKY_BANDS.length ? Math.round(SKY_BANDS[i + 1][0] * sh) : sh;
        var half = Math.min(5, Math.floor((yb - prevB) / 2), Math.floor((nextB - yb) / 2));
        var span = half * 2;
        for (var d = 0; d < span; d++) {
          y = yb - half + d;
          var thr = Math.round(16 * (1 - (d + 0.5) / span));
          for (x = 0; x < 4; x++) {
            g.fillStyle = BAYER4[(y & 3) * 4 + x] < thr ? SKY_BANDS[i - 1][1] : SKY_BANDS[i][1];
            g.fillRect(x, y, 1, 1);
          }
        }
      }
      return cv;
    });
  }
  function skyStarTex(seed, d, t) {
    return NEU.gfx.texture(skyStarKey(seed, d, t), function () {
      var T = STAR_TILE[d], cv = mkCanvas(T, T), g = cv.getContext('2d'), st = skyStars(seed + ':' + d, T, T, STAR_PER[d]);
      for (var i = 0; i < st.length; i++) if (st[i].t === t) { g.fillStyle = st[i].c; g.fillRect(st[i].x, st[i].y, st[i].s, st[i].s); }
      return cv;
    });
  }
  /* baked at 1 px per art px and shown at SKY_PX: the sky keeps the same chunky grain as the rooms in front of it */
  var SKY_PX = 3, NEB_W = 320, NEB_H = 224;
  function skyMoonTex(R) {
    return skySizedTex('moon', R, function () {
      var H = R + 7, D = H * 2 + 1, cv = mkCanvas(D, D), g = cv.getContext('2d'), x, y;
      var seas = [[-0.1, -0.45, 0.26], [0.42, -0.1, 0.3], [0.2, 0.42, 0.2], [0.62, 0.42, 0.14], [0.05, 0.05, 0.12]];
      for (y = -H; y <= H; y++) for (x = -H; x <= H; x++) {
        var d = Math.hypot(x, y), c = '';
        if (d > R + 0.4) c = d < R + 3 ? '#2E2358' : d < R + 6.5 ? '#221A48' : '';
        else {
          var term = Math.hypot(x + R * 0.62, y - R * 0.12) - R * 1.02;          /* < 0: the dark side */
          c = term < 0 ? '#2A2150' : term < 2 ? '#7D63C4' : d > R - 1.6 && x < 0 ? '#C9B4F5' : '#E9DDFF';
          if (term >= 2) for (var i = 0; i < seas.length; i++) {
            var q = Math.hypot(x - seas[i][0] * R, y - seas[i][1] * R) / (seas[i][2] * R);
            if (q < 1) c = q > 0.72 && y > seas[i][1] * R ? '#F7F0FF' : '#C0A6F0';
          }
        }
        if (c) { g.fillStyle = c; g.fillRect(x + H, y + H, 1, 1); }
      }
      return cv;
    });
  }
  /* the river of stars: warped value noise cut into four flat tones, tileable both ways */
  function skyNebulaTex() {
    return NEU.gfx.texture('engine/sky/nebula', function () {
      var cv = mkCanvas(NEB_W, NEB_H), g = cv.getContext('2d'), x, y;
      function n(u, v, p, s) {                                              /* value noise with period p x p */
        var i = Math.floor(u), j = Math.floor(v), f = u - i, k = v - j; f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k);
        function h(a, b) { return hash(((a % p) + p) % p, ((b % p) + p) % p, s); }
        return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - k) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * k;
      }
      for (y = 0; y < NEB_H; y++) for (x = 0; x < NEB_W; x++) {
        var u = x / NEB_W, v = y / NEB_H, wx = n(u * 5, v * 5, 5, 11) - 0.5, wy = n(u * 5, v * 5, 5, 23) - 0.5;
        var f = n((u + wx * 0.16) * 7, (v + wy * 0.16) * 7, 7, 3) * 0.55 + n((u + wx * 0.1) * 17, (v + wy * 0.1) * 17, 17, 5) * 0.3 + n(u * 41, v * 41, 41, 7) * 0.15;
        var c1 = Math.abs(((v - u * 1 + 0.12 * Math.sin(u * 6.2832) + 1.5) % 1) - 0.5) * 2;      /* a diagonal band that closes on itself */
        f += 0.27 * (1 - c1 * 1.9);
        var c = f > 0.84 ? '#3F2F72' : f > 0.74 ? '#30265E' : f > 0.64 ? '#241C4A' : f > 0.55 ? '#1C163C' : '';
        if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
        if (f > 0.64 && hash(x, y, 91) > 0.985) { g.fillStyle = hash(x, y, 92) > 0.7 ? '#F1E6FF' : '#A58FE0'; g.fillRect(x, y, 1, 1); }
      }
      return cv;
    });
  }
  /* sky(root, w, h, camX, camY, zoneName, opts?): bands, two parallax star depths (0.1 / 0.2 of the camera, whole px),
     a nebula tile (0.05), the moon fixed in sky space at (.82w, .20sh) with R = 5.5 % of the sky height (sh). camX/camY are screen px. opts.horizon (px) ends
     the sky early for a side-view stage that paints its own ground; opts.now (ms) drives the twinkle (1 Hz, hard steps,
     static under reduced motion). Returns false when it drew nothing (no Pixi, or `NEU.engineLook.skyOff` for the harness).
     It adds ~8 pooled nodes per call: the stage root must be recycled each frame (resetPixiPool) or they pile up. */
  function sky(root, w, h, camX, camY, zoneName, opts?) {
    var gfx = NEU.gfx;
    if (!root || !gfx || !gfx.pixi || w < 1 || h < 1 || (NEU.engineLook && NEU.engineLook.skyOff)) return false;
    if (NEU.engineLook.skyDrawn === false) NEU.engineLook.skyDrawn = true;   /* the harness arms this probe; production never writes it */
    var sh = Math.max(1, Math.min(h, Math.round((opts && opts.horizon) || h))), seed = zoneName || 'neu', i, ts;
    var now = opts && opts.now != null ? opts.now : (window.performance ? performance.now() : 0);
    var phase = reduced ? 0 : Math.floor(now / 500) & 1;
    ts = acquirePixi(root, 'TilingSprite'); ts.texture = skyBandsTex(sh); ts.width = w; ts.height = sh;
    ts = acquirePixi(root, 'TilingSprite'); ts.texture = skyNebulaTex(); ts.width = w; ts.height = sh;
    ts.tileScale.set(SKY_PX, SKY_PX); ts.tilePosition.set(-Math.round(camX * 0.05 / SKY_PX) * SKY_PX, -Math.round(camY * 0.05 / SKY_PX) * SKY_PX);
    for (i = 0; i < 2; i++) {
      var ox = -Math.round(camX * STAR_PAR[i]), oy = -Math.round(camY * STAR_PAR[i]);
      for (var t = 0; t < 3; t++) {
        ts = acquirePixi(root, 'TilingSprite'); ts.texture = skyStarTex(seed, i, t); ts.width = w; ts.height = sh;
        ts.tilePosition.set(ox, oy);
        ts.alpha = t === 0 || reduced ? 1 : (phase === t - 1 ? 1 : 0.4);
      }
    }
    var R = Math.max(6, Math.round(sh * 0.055 / SKY_PX)), mx = Math.round(w * 0.82), my = Math.round(sh * 0.2);
    var mp = acquirePixi(root, 'Sprite'); mp.texture = skyMoonTex(R); mp.scale.set(SKY_PX, SKY_PX); mp.position.set(mx - (R + 7) * SKY_PX, my - (R + 7) * SKY_PX);
    return true;
  }

  /* Cached 64px surrounds; woods may replace its tile with the canopy art. */
  var surroundTiles = {}, surroundPatterns = [];
  var SURROUND = {
    woods: ['#05080B', '#0A1216', '#101C20'], castle: ['#38313D', '#524653', '#756477'],
    city: ['#343440', '#4C4A58', '#77717B'], home: ['#0B0A10', '#110F17', '#18141E'],   /* the night around the house */
    dad: ['#4A423C', '#6B6158', '#9A8F84'],
    savanna: ['#59452D', '#84643A', '#B58A4B'], exo: ['#26303C', '#3F4C5C', '#647487']
  };
  function surroundTile(name, level) {
    var key = name + ':' + level, tile = surroundTiles[key], colors = SURROUND[name] || SURROUND.castle;
    if (tile) return tile;
    if (name === 'woods' && NEU.roomArt && NEU.roomArt.woodsCanopy) {
      tile = NEU.roomArt.woodsCanopy(level);
      if (tile) { surroundTiles[key] = tile; return tile; }
    }
    tile = mkCanvas(64, 64); var g = tile.getContext && tile.getContext('2d');
    if (!g) return tile;
    function r(x, y, w, h, c) { g.fillStyle = shade(c, level); g.fillRect(x, y, w, h); }
    r(0, 0, 64, 64, colors[0]);
    if (name === 'woods') {
      r(0, 0, 64, 64, colors[0]);
      r(0, 0, 18, 18, colors[1]); r(5, 0, 26, 15, colors[1]); r(37, 0, 23, 18, colors[1]);
      r(0, 15, 25, 13, colors[1]); r(29, 13, 24, 14, colors[1]); r(49, 16, 15, 12, colors[1]);
      r(3, 5, 10, 6, colors[2]); r(18, 9, 8, 4, colors[2]); r(40, 5, 14, 7, colors[2]);
      r(9, 38, 4, 10, '#1E1820'); r(10, 38, 1, 10, '#3E3036');
      r(42, 31, 5, 13, '#1E1820'); r(43, 31, 1, 13, '#3E3036');
    } else if (name === 'castle' || name === 'exo') {
      r(0, 0, 64, 2, colors[2]); r(0, 30, 64, 2, colors[2]);
      r(30, 0, 2, 32, colors[1]); r(8, 8, 4, 4, colors[1]); r(52, 8, 4, 4, colors[1]);
      r(8, 40, 4, 4, colors[1]); r(52, 40, 4, 4, colors[1]);
    } else if (name === 'city') {
      r(4, 8, 24, 16, colors[1]); r(36, 36, 24, 20, colors[1]);
      r(8, 4, 16, 4, colors[2]); r(40, 32, 16, 4, colors[2]);
    } else if (name === 'home') {
      r(0, 12, 64, 2, colors[1]); r(0, 44, 64, 2, colors[1]);
      r(12, 0, 2, 64, colors[2]); r(44, 0, 2, 64, colors[2]);
    } else {
      r(0, 36, 64, 8, colors[1]); r(0, 48, 64, 4, colors[2]);
      r(0, 16, 24, 4, colors[2]); r(40, 8, 24, 4, colors[1]);
    }
    surroundTiles[key] = tile;
    return tile;
  }
  function surround(ctx, name, x, y, rw, rh, w, h, S) {
    if (!SURROUND[name] || !ctx.createPattern) return false;
    var i, key, tile, cache, p0, p1, p2, p3;
    if (x <= -24 && y <= -24 && x + rw >= w + 24 && y + rh >= h + 24) return true;
    for (i = 0; i < surroundPatterns.length; i++) if (surroundPatterns[i].ctx === ctx) { cache = surroundPatterns[i].tiles; break; }
    if (!cache) { cache = {}; surroundPatterns.push({ ctx: ctx, tiles: cache }); }
    key = name + ':0.6'; tile = surroundTile(name, 0.6); p0 = cache[key] || (cache[key] = ctx.createPattern(tile, 'repeat'));
    key = name + ':0.7'; tile = surroundTile(name, 0.7); p1 = cache[key] || (cache[key] = ctx.createPattern(tile, 'repeat'));
    key = name + ':0.8'; tile = surroundTile(name, 0.8); p2 = cache[key] || (cache[key] = ctx.createPattern(tile, 'repeat'));
    key = name + ':1'; tile = surroundTile(name, 1); p3 = cache[key] || (cache[key] = ctx.createPattern(tile, 'repeat'));
    if (!p0 || !p1 || !p2 || !p3) return false;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(S, S);
    if (!ctx.clip || !ctx.beginPath || !ctx.rect) {
      ctx.fillStyle = p0; ctx.fillRect(-x / S, -y / S, w / S, h / S);
      ctx.fillStyle = p1; ctx.fillRect(-32, -32, rw / S + 64, rh / S + 64);
      ctx.fillStyle = p2; ctx.fillRect(-16, -16, rw / S + 32, rh / S + 32);
      ctx.fillStyle = p3; ctx.fillRect(0, 0, rw / S, rh / S);
      ctx.restore();
      return true;
    }
    var left = -x / S, top = -y / S, right = left + w / S, bottom = top + h / S,
        roomW = rw / S, roomH = rh / S, outerL = -32, outerT = -32,
        outerR = roomW + 32, outerB = roomH + 32, innerL = -16,
        innerT = -16, innerR = roomW + 16, innerB = roomH + 16;
    ctx.fillStyle = p0;
    ctx.fillRect(left, top, right - left, Math.max(0, Math.min(bottom, outerT) - top));
    ctx.fillRect(left, Math.max(top, outerB), right - left, Math.max(0, bottom - Math.max(top, outerB)));
    ctx.fillRect(left, Math.max(top, outerT), Math.max(0, Math.min(right, outerL) - left), Math.max(0, Math.min(bottom, outerB) - Math.max(top, outerT)));
    ctx.fillRect(Math.max(left, outerR), Math.max(top, outerT), Math.max(0, right - Math.max(left, outerR)), Math.max(0, Math.min(bottom, outerB) - Math.max(top, outerT)));
    ctx.fillStyle = p1;
    ctx.fillRect(outerL, outerT, outerR - outerL, innerT - outerT);
    ctx.fillRect(outerL, innerB, outerR - outerL, outerB - innerB);
    ctx.fillRect(outerL, innerT, innerL - outerL, innerB - innerT);
    ctx.fillRect(innerR, innerT, outerR - innerR, innerB - innerT);
    ctx.fillStyle = p2;
    ctx.fillRect(innerL, innerT, innerR - innerL, -innerT);
    ctx.fillRect(innerL, 0, innerR - innerL, 16);
    ctx.fillRect(innerL, roomH, innerR - innerL, 16);
    ctx.fillRect(innerL, 0, -innerL, roomH);
    ctx.fillRect(roomW, 0, 16, roomH);
    ctx.restore();
    return true;
  }

  /* What each tile character IS, independent of its colour. Solid
     characters come from the tileset; these are the walkable specials. */
  function material(ch, ts) {
    var solid = !ts || ts.solid.indexOf(ch) >= 0;
    if (solid) {
      if (ch === '~') return 'foliage';
      if (ch === '|') return 'pillar';
      if (ch === '+') return 'frame';
      return 'wall';
    }
    if (ch === ',') return 'path';
    if (ch === 'i') return 'ice';
    if (ch === '_') return 'carpet';
    if (ch === '=') return 'floor2';
    if (ch === 'A') return 'plinth';
    if (ch === 'M') return 'mosaic';
    if (ch === 'P') return 'pad';
    return 'floor';
  }

  /* The lightness ladder (decision 1). */
  var LADDER = { cap: 0.075, face: 0.205, faceLo: 0.125, floor: 0.165, floor2: 0.195,
                 path: 0.28, carpet: 0.24, plinth: 0.36, mosaic: 0.25, pad: 0.12,
                 ice: 0.42, foliage: 0.13 };

  /* Resolve every colour a room needs once, per tileset. */
  var palCache = {};
  function palette(tsName, ts) {
    if (palCache[tsName]) return palCache[tsName];
    var c = (ts && ts.colours) || {};
    var base = c['.'] || '#141420', wall = c['#'] || '#16141e';
    var zz: any = ZONES[tsName], s0 = SHIPPED_ZONES[tsName], r0 = s0 && (s0.ramp || (tsName === 'dad' && SHIPPED_ZONES.home.ramp));
    if (zz && zz.ramp && r0 && !sameRamp(zz.ramp, r0)) { base = zz.ramp[2] || base; wall = zz.ramp[1] || wall; }
    var p = {
      cap: relight(wall, LADDER.cap, 1.0),
      capRim: relight(wall, LADDER.cap + 0.09, 1.1),
      face: relight(wall, LADDER.face, 1.0),
      faceLo: relight(wall, LADDER.faceLo, 1.0),
      faceLine: relight(wall, LADDER.faceLo - 0.05, 1.0),
      faceLip: relight(wall, LADDER.face + 0.08, 1.05),
      floor: relight(base, LADDER.floor),
      floor2: relight(c['='] || base, LADDER.floor2),
      floorHi: relight(base, LADDER.floor + 0.035),
      floorLo: relight(base, LADDER.floor - 0.035),
      shadow: relight(base, 0.07, 0.9),
      path: mix(relight(c[','] || base, LADDER.path, 1.3), zone(tsName).warm, 0.3),
      pathHi: mix(relight(c[','] || base, LADDER.path + 0.06, 1.3), zone(tsName).warm, 0.4),
      carpet: relight(c._ || '#3A2140', LADDER.carpet, 1.2),
      carpetHi: relight(c._ || '#3A2140', LADDER.carpet + 0.07, 1.2),
      plinth: relight(c.A || '#6A5C74', LADDER.plinth),
      plinthLo: relight(c.A || '#6A5C74', LADDER.plinth - 0.12),
      mosaic: relight(c.M || '#4A4560', LADDER.mosaic, 1.2),
      pad: relight(c.P || '#221D33', LADDER.pad),
      ice: relight(c.i || '#2E3D52', LADDER.ice, 1.25),
      iceHi: relight(c.i || '#2E3D52', LADDER.ice + 0.18, 1.25),
      leaf: relight(c['~'] || wall, LADDER.foliage, 1.35),
      leafHi: relight(c['~'] || wall, LADDER.foliage + 0.05, 1.3),
      leafLo: relight(c['~'] || wall, LADDER.foliage - 0.06, 1.2),
      pillar: relight(c['|'] || wall, LADDER.face + 0.02),
      pillarHi: relight(c['|'] || wall, LADDER.face + 0.12),
      frame: relight(c['+'] || wall, LADDER.face + 0.04, 1.2),
      frameHi: relight(c['+'] || wall, LADDER.face + 0.14, 1.2)
    };
    palCache[tsName] = p;
    return p;
  }

  /* ── the bake (decision 2 + 3) ───────────────────────────────────── */
  var T = 16;
  /* W1: hard ceiling for every canvas this module allocates. A room wider
     than 256 tiles used to ask for a single 5792px backing store; browsers
     silently cap or discard those, so clamp here and record the attempt.
     Room painting moves to 512px chunks (bakeChunk) before this guard fires. */
  var ALLOC_CAP = 4096;
  var allocStats = { made: 0, over: 0, maxSide: 0 };
  function mkCanvas(w, h) {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    if (w > ALLOC_CAP || h > ALLOC_CAP) {
      allocStats.over++;
      if (window.console && console.warn) console.warn('[neu] canvas capped at ' + ALLOC_CAP + 'px: ' + w + 'x' + h);
      w = Math.min(w, ALLOC_CAP); h = Math.min(h, ALLOC_CAP);
    }
    allocStats.made++;
    if (w > allocStats.maxSide) allocStats.maxSide = w;
    if (h > allocStats.maxSide) allocStats.maxSide = h;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  /* Paint one tile rect into g. ox/oy are the canvas origin in world pixels;
     every tile and neighbour is read in WORLD coordinates, so a tile on a
     chunk seam is framed identically to the same tile in a full-room bake. */
  function paintRect(g, room, ts, tsName, ox, oy, x0, y0, w, h) {
    var z = zone(tsName), p = palette(tsName, ts);
    var x1 = Math.min(room.w, x0 + w), y1 = Math.min(room.h, y0 + h);
    function at(x, y) {
      if (x < 0 || y < 0 || y >= room.h) return '#';
      var r = room.grid[y];
      return x >= r.length ? '#' : r[x];
    }
    function solid(x, y) { return !ts || ts.solid.indexOf(at(x, y)) >= 0; }
    function rect(c, x, y, rw, rh) { g.fillStyle = c; g.fillRect(x - ox, y - oy, rw, rh); }

    var x, y;
    /* pass 1: floors (under everything, so a face can overhang them) */
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
      if (solid(x, y)) continue;
      floorCell(g, rect, p, z, material(at(x, y), ts), x, y, at);
    }
    /* pass 2: contact shadows on floors under walls / beside walls */
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
      if (solid(x, y)) continue;
      var px0 = x * T, py0 = y * T;
      if (solid(x, y - 1)) { g.globalAlpha = 0.55; rect(p.shadow, px0, py0, T, 4); g.globalAlpha = 0.3; rect(p.shadow, px0, py0 + 4, T, 2); g.globalAlpha = 1; }
      if (solid(x - 1, y)) { g.globalAlpha = 0.35; rect(p.shadow, px0, py0, 2, T); g.globalAlpha = 1; }
      if (solid(x + 1, y)) { g.globalAlpha = 0.35; rect(p.shadow, px0 + T - 2, py0, 2, T); g.globalAlpha = 1; }
    }
    /* pass 3: walls — caps and faces. Neighbours are read past x1/y1, so a
       face at the last tile of a chunk still sees the cell across the seam. */
    for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) {
      if (!solid(x, y)) continue;
      wallCell(g, rect, p, z, material(at(x, y), ts), x, y, solid, tsName);
    }
  }

  /* g: 2d context of a canvas at 1px per world unit. Small rooms keep the
     single bake — one blit per frame — and the ceiling guard protects them. */
  function bakeRoom(room, ts, tsName) {
    var cv = mkCanvas(room.w * T, room.h * T);
    var g = cv.getContext && cv.getContext('2d');
    if (!g) return null;
    paintRect(g, room, ts, tsName, 0, 0, 0, 0, room.w, room.h);
    return cv;
  }

  /* Oversized rooms bake lazily, 32 tiles (512 native px) at a time. */
  var CHUNK = 32;
  function bakeChunk(room, ts, tsName, cx, cy) {
    var x0 = cx * CHUNK, y0 = cy * CHUNK;
    var cv = mkCanvas(CHUNK * T, CHUNK * T);
    var g = cv.getContext && cv.getContext('2d');
    if (!g) return null;
    paintRect(g, room, ts, tsName, x0 * T, y0 * T, x0, y0, CHUNK, CHUNK);
    return cv;
  }

  /* Time-sliced chunk bake (scout-10 F1): the engine paints a chunk in
     vertical strips across frames. Strips are column ranges because no
     painter overhangs sideways (the foliage fringe drops 1px into the
     tile below, inside the same strip), so strip-by-strip yields the
     identical canvas as bakeChunk, pixel for pixel. */
  function chunkCanvas() { return mkCanvas(CHUNK * T, CHUNK * T); }
  function paintChunkCols(room, ts, tsName, cx, cy, cv, x0, x1) {
    var g = cv.getContext && cv.getContext('2d');
    if (!g) return false;
    paintRect(g, room, ts, tsName, cx * CHUNK * T, cy * CHUNK * T, cx * CHUNK + x0, cy * CHUNK, x1 - x0, CHUNK);
    return true;
  }

  function floorCell(g, rect, p, z, mat, x, y, at) {
    var X = x * T, Y = y * T, i, h = hash(x, y, 1);
    if (mat === 'path') {
      rect(p.path, X, Y, T, T);
      for (i = 0; i < 5; i++) {
        var hx = (hash(x, y, 10 + i) * 14) | 0, hy = (hash(x, y, 20 + i) * 14) | 0;
        rect(i % 2 ? p.pathHi : shade(p.path, 0.86), X + hx, Y + hy, 2, 1);
      }
      /* soft edge where the path meets plain ground — the path reads as
         a worn line, not a pasted rectangle */
      if (at(x, y - 1) !== ',') { g.globalAlpha = 0.35; rect(p.floor, X, Y, T, 1); g.globalAlpha = 1; }
      if (at(x, y + 1) !== ',') { g.globalAlpha = 0.35; rect(p.floor, X, Y + T - 1, T, 1); g.globalAlpha = 1; }
      return;
    }
    if (mat === 'ice') {
      rect(p.ice, X, Y, T, T);
      rect(p.iceHi, X + 2, Y + 3, 5, 1); rect(p.iceHi, X + 9, Y + 10, 4, 1);
      g.globalAlpha = 0.25; rect('#ffffff', X, Y, T, 1); g.globalAlpha = 1;
      return;
    }
    if (mat === 'carpet') {
      rect(p.carpet, X, Y, T, T);
      rect(p.carpetHi, X, Y + 1, T, 1); rect(p.carpetHi, X, Y + T - 2, T, 1);
      if (((x + y) & 1) === 0) { rect(p.carpetHi, X + 7, Y + 7, 2, 2); }
      return;
    }
    if (mat === 'plinth') {
      rect(p.plinth, X, Y, T, T);
      rect(p.plinthLo, X, Y + T - 3, T, 3);
      g.globalAlpha = 0.3; rect('#ffffff', X, Y, T, 1); g.globalAlpha = 1;
      return;
    }
    if (mat === 'mosaic') {
      rect(p.mosaic, X, Y, T, T);
      for (i = 0; i < 4; i++) rect(shade(p.mosaic, 0.8 + hash(x, y, 30 + i) * 0.4), X + (i & 1) * 8 + 1, Y + (i >> 1) * 8 + 1, 6, 6);
      return;
    }
    if (mat === 'pad') { rect(p.pad, X, Y, T, T); rect(shade(p.pad, 0.7), X + 1, Y + 1, T - 2, T - 2); return; }

    var base = mat === 'floor2' ? p.floor2 : p.floor;
    rect(base, X, Y, T, T);
    var hi = shade(base, 1.14), lo = shade(base, 0.86);
    switch (z.floor) {
      case 'grass':
        for (i = 0; i < 7; i++) {
          var gx = (hash(x, y, 40 + i) * 15) | 0, gy = (hash(x, y, 50 + i) * 14) | 0;
          rect(i < 4 ? lo : hi, X + gx, Y + gy, 1, 2);
        }
        if (h > 0.78) { rect(hi, X + 5, Y + 9, 1, 3); rect(hi, X + 7, Y + 8, 1, 4); rect(hi, X + 9, Y + 10, 1, 2); }
        break;
      case 'flag': case 'wet':
        /* four flagstones a cell, each its own shade, 1px mortar */
        for (i = 0; i < 4; i++) {
          var sx = X + (i & 1) * 8, sy = Y + (i >> 1) * 8;
          rect(shade(base, 0.9 + hash(x, y, 60 + i) * 0.22), sx, sy, 8, 8);
          rect(lo, sx, sy + 7, 8, 1); rect(lo, sx + 7, sy, 1, 8);
          rect(hi, sx, sy, 7, 1);
        }
        if (z.floor === 'wet' && h > 0.7) { g.globalAlpha = 0.5; rect('#9FB8FF', X + 3, Y + 11, 6, 1); rect('#9FB8FF', X + 5, Y + 12, 4, 1); g.globalAlpha = 1; }
        if (h < 0.12) { rect(lo, X + 3, Y + 4, 4, 1); rect(lo, X + 6, Y + 5, 2, 1); }
        break;
      case 'cobble':
        for (i = 0; i < 8; i++) {
          var row = i >> 1, off = (row & 1) ? 4 : 0;
          var cx = X + ((i & 1) * 8 + off) % 16, cy = Y + row * 4;
          rect(shade(base, 0.88 + hash(x, y, 70 + i) * 0.26), cx, cy, 7, 3);
          rect(lo, cx, cy + 3, 8, 1);
        }
        break;
      case 'plank':
        for (i = 0; i < 4; i++) {
          rect(shade(base, 0.92 + hash(x, y, 80 + i) * 0.16), X, Y + i * 4, T, 3);
          rect(lo, X, Y + i * 4 + 3, T, 1);
          var seam = (hash(x, y, 90 + i) * 16) | 0;
          rect(lo, X + seam, Y + i * 4, 1, 3);
        }
        if (h > 0.85) rect(shade(base, 0.7), X + 6, Y + 5, 2, 1);
        break;
      case 'checker':
        for (i = 0; i < 4; i++) {
          var kx = X + (i & 1) * 8, ky = Y + (i >> 1) * 8;
          rect(((i + x + y) & 1) ? hi : base, kx, ky, 8, 8);
        }
        rect(lo, X, Y + T - 1, T, 1); rect(lo, X + T - 1, Y, 1, T);
        break;
      default:
        for (i = 0; i < 4; i++) rect(i & 1 ? hi : lo, X + ((hash(x, y, 100 + i) * 15) | 0), Y + ((hash(x, y, 110 + i) * 15) | 0), 1, 1);
    }
  }

  function wallCell(g, rect, p, z, mat, x, y, solid, tsName?) {
    var X = x * T, Y = y * T;
    var open = !solid(x, y + 1);            /* a face shows */
    var capH = open ? 6 : T;
    var capCol = mat === 'foliage' ? p.leafLo : p.cap;
    rect(capCol, X, Y, T, capH);
    /* rim on the cap wherever it meets open floor — the edge the eye
       uses to read where a wall ends */
    var rim = mat === 'foliage' ? p.leaf : p.capRim;
    if (!solid(x, y - 1)) rect(rim, X, Y, T, 1);
    if (!solid(x - 1, y)) rect(rim, X, Y, 1, capH);
    if (!solid(x + 1, y)) rect(rim, X + T - 1, Y, 1, capH);
    if (mat === 'foliage') {
      /* canopy: a few soft clumps over the cap, one highlight each — a
         hedge, not static */
      for (var i = 0; i < 3; i++) {
        var lx = (hash(x, y, 120 + i) * 10) | 0, ly = (hash(x, y, 130 + i) * (capH > 6 ? capH - 5 : 1)) | 0;
        rect(p.leaf, X + lx, Y + ly, 6, 4);
        rect(p.leafHi, X + lx + 1, Y + ly, 3, 1);
      }
    }
    if (!open) return;
    var fy = Y + capH, fh = T - capH;
    if (mat === 'foliage') {
      rect(p.leaf, X, fy, T, fh);
      for (var j = 0; j < 5; j++) rect(p.leafLo, X + ((hash(x, y, 140 + j) * 15) | 0), fy + 2 + ((hash(x, y, 150 + j) * (fh - 3)) | 0), 1, 3);
      for (var k = 0; k < 4; k++) rect(p.leafHi, X + k * 4 + ((hash(x, y, 160 + k) * 3) | 0), fy, 2, 1);
      /* hanging fringe over the floor */
      rect(p.leafLo, X + 2, Y + T, 2, 1); rect(p.leafLo, X + 9, Y + T, 3, 1);
      return;
    }
    if (mat === 'pillar') {
      rect(p.pillar, X + 2, fy, T - 4, fh);
      rect(p.pillarHi, X + 4, fy, 2, fh);
      rect(p.faceLine, X + 2, fy + fh - 2, T - 4, 2);
      rect(p.faceLo, X, fy, 2, fh); rect(p.faceLo, X + T - 2, fy, 2, fh);
      return;
    }
    if (mat === 'frame') {
      rect(p.frame, X, fy, T, fh);
      rect(p.frameHi, X + 1, fy, T - 2, 1);
      rect(shade(p.frame, 0.7), X + 3, fy + 2, T - 6, fh - 2);
      return;
    }
    /* stone/brick/plaster face, lit from above: a lip, a gradient of two
       bands, and the zone's coursing */
    rect(p.faceLip, X, fy, T, 1);
    rect(p.face, X, fy + 1, T, (fh / 2) | 0);
    rect(p.faceLo, X, fy + 1 + ((fh / 2) | 0), T, fh - 1 - ((fh / 2) | 0));
    var style = z.floor;
    if (style === 'grass') {
      /* bark: vertical grain */
      for (var b = 0; b < 4; b++) rect(p.faceLine, X + 1 + b * 4 + ((hash(x, y, 170 + b) * 2) | 0), fy + 1, 1, fh - 1);
    } else if (style === 'plank') {
      rect(p.faceLine, X, fy + 4, T, 1);
      rect(p.faceLine, X + ((hash(x, y, 180) * 12) | 0) + 2, fy + 1, 1, 3);
    } else {
      /* coursed masonry, offset every other course */
      rect(p.faceLine, X, fy + 4, T, 1); rect(p.faceLine, X, fy + 8, T, 1);
      var off = (x & 1) ? 4 : 0;
      rect(p.faceLine, X + 4 + off, fy + 1, 1, 3); rect(p.faceLine, X + 12 - off, fy + 5, 1, 3);
    }
  }

  /* ── animated tiles ──────────────────────────────────────────────── */
  function drawAnimated(ctx, room, ts, tsName, camX, camY, S, now, v) {
    if (reduced) return;
    var p = palette(tsName, ts);
    var x0 = Math.max(0, Math.floor(camX / T)), y0 = Math.max(0, Math.floor(camY / T));
    var x1 = Math.min(room.w - 1, Math.ceil((camX + v.w) / T)), y1 = Math.min(room.h - 1, Math.ceil((camY + v.h) / T));
    var t = now / 1000;
    for (var y = y0; y <= y1; y++) {
      var r = room.grid[y];
      for (var x = x0; x <= x1; x++) {
        if (r[x] !== 'i') continue;
        /* a glint that sweeps diagonally across the ice */
        var ph = ((t * 0.6 + (x + y) * 0.17) % 1.6);
        if (ph > 1) continue;
        var gx = (ph * 18) | 0;
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = p.iceHi;
        ctx.fillRect(Math.round((x * T + gx - camX) * S), Math.round((y * T + 2 - camY) * S), S, (T - 4) * S);
        ctx.globalAlpha = 1;
      }
    }
  }

  /* ── sprites ─────────────────────────────────────────────────────────
     The project's pixel-art primitive: ASCII rows plus a palette, drawn
     at the world scale so a sprite pixel and a tile pixel are the same
     size on screen. Anchored at the feet. */
  /* PERF: a sprite is baked ONCE into a 1px-per-sprite-pixel canvas and
     blitted with nearest-neighbour scaling. The loop it replaces issued
     one fillStyle + fillRect per lit sprite pixel per frame: a 13x9 prop
     is ~100 draw calls, a skull pile ~500, a room of banners/torches/
     skulls well over a thousand. drawImage at an integer scale lands on
     exactly the same device pixels as the fillRects did.
     The cache lives on the `rows` array (one entry per palette/flip) so
     it dies with the sprite. Palettes handed in must not be mutated
     after their first use; a fresh-but-equal palette is matched by
     content, so building one per frame is wasteful but not a leak. */
  function spriteFor(rows, pal, flip) {
    if (rows.__lp === pal && rows.__lf === flip) return rows.__ls;
    var sig = flip ? 'f' : 'n', k;
    for (k in pal) sig += k + pal[k];
    var all = rows.__spr || (rows.__spr = { n: 0, m: {} });
    var cv = all.m[sig];
    if (cv === undefined) {
      if (all.n > 12) { all.n = 0; all.m = {}; }
      var h = rows.length, w = rows[0].length, g;
      cv = mkCanvas(w, h);
      g = cv.getContext && cv.getContext('2d');
      if (!g) cv = null;
      else for (var r = 0; r < h; r++) {
        var row = rows[r];
        for (var c = 0; c < w; c++) {
          var ch = row[flip ? w - 1 - c : c];
          if (ch === '.' || !pal[ch]) continue;
          g.fillStyle = pal[ch];
          g.fillRect(c, r, 1, 1);
        }
      }
      all.m[sig] = cv; all.n++;
    }
    rows.__lp = pal; rows.__lf = flip; rows.__ls = cv;
    return cv;
  }
  function stamp(ctx, rows, pal, cx, cy, s, opts) {
    var h = rows.length, w = rows[0].length;
    var flip = opts && opts.flip, dy = (opts && opts.dy) || 0, sq = opts && opts.squash;
    var x0 = Math.round(cx - w * s / 2), y0 = Math.round(cy - h * s) + dy * s;
    if (!sq && s >= 1 && s === (s | 0) && ctx.drawImage) {
      var spr = spriteFor(rows, pal, !!flip);
      if (spr) {
        var sm = ctx.imageSmoothingEnabled;
        if (sm) ctx.imageSmoothingEnabled = false;
        ctx.drawImage(spr, x0, y0, w * s, h * s);
        if (sm) ctx.imageSmoothingEnabled = sm;
        return;
      }
    }
    for (var r = 0; r < h; r++) {
      var row = rows[r];
      for (var c = 0; c < w; c++) {
        var ch = row[flip ? w - 1 - c : c];
        if (ch === '.' || !pal[ch]) continue;
        ctx.fillStyle = pal[ch];
        ctx.fillRect(x0 + c * s, y0 + r * s + (sq && r < h - 3 ? s : 0), s, s);
      }
    }
  }

  /* A soft pixel shadow under anything standing on the floor. */
  function shadow(ctx, cx, cy, wWorld, s, alpha) {
    var w = Math.max(2, Math.round(wWorld)), h = Math.max(1, Math.round(wWorld / 4));
    ctx.globalAlpha = alpha === undefined ? 0.38 : alpha;
    ctx.fillStyle = '#000000';
    for (var i = 0; i < h; i++) {
      var k = 1 - Math.abs((i + 0.5) / h * 2 - 1) * 0.5;
      var ww = Math.round(w * k);
      ctx.fillRect(Math.round(cx - ww * s / 2), Math.round(cy - (h - i) * s + s * 0.5), ww * s, s);
    }
    ctx.globalAlpha = 1;
  }

  /* ── the player ──────────────────────────────────────────────────────
     15 wide, 26 tall, built to the proportions of Kris in DELTARUNE (head 14, coat 6, legs 6): wild ragged violet hair over the
     shoulders, eyes lost in its shadow, a pale collar, the violet coat, boots. Body + legs; a stride row set is one row
     shorter, so the body dips a pixel on each stride and the feet stay on the floor. 'right' is 'left' flipped. */
  var PAL = { k: '#1B1426', x: '#261D38', h: '#37294F', H: '#54407C', j: '#846CB4', s: '#F3E2D4', S: '#CFABAB', z: '#553D60', m: '#3A2434', c: '#6C57AC', C: '#9680DA', d: '#493A80', D: '#332860', w: '#EDE2F4', W: '#B7A2D2', b: '#43345A', B: '#8A74A6', t: '#2E2342' };
  var BODY = {
    down: [
      '.........kkk...', '...kk...kjHk...', '...khkkkHHkkk..', '.kkkHHHHHhhHhk.', '..kHjjjHHHhhhkk',
      '.kHjjHHHHHhhhxk', 'kkHHHHxHHHxhhk.', '.khHxhhxhhhxhxk', 'khhxhhhhxhhhxxk', '.khhxhzxhzxhhxk',
      '.khhzzzzzzzhhxk', '.khhsssssssshxk', '.khhkSsmmSkxhxk', 'khhxkwwwwwkhhxk', '..kCWWWWWwwwdk.',
      '..kCkcccwwWkdk.', '..kCkcCcckwkdk.', '..kCkcCcckwkDk.', '..kCktttBtwkdk.', '..kskCcDccdksk.'],
    up: [
      '...kkk.........', '...kHjk...kk...', '..kkkHHkkkhk...', '.khHhhHHHHHkkk.', 'kkhhhHjjjHHhk..',
      'kxhhHjjHHHHhHk.', '.kxHHxHHHxHHhkk', 'kxhHxhHHxhhHhk.', 'kxhxhhHxhhhxhhk', '.kxhhhxhhxhhhk.',
      'kxhhxhhhhxhhxhk', 'kxhxhhhxhhxhhkk', '.kxhhxhxhhxhxxk', 'kxhkxhhxhhxkhxk', 'kxk.khkwhkhk.kk',
      '..kCkcwWDcckdk.', '..kCkcwWDcckdk.', '..kCkckwkcckdk.', '..kCkkwkttdkdk.', '..kskWwkccdksk.'],
    left: [
      '.........kkk...', '....kk..kjHk...', '...khkkkHHkkk..', '..kHHHHHHhhHhkk', '.kHjjjHHHhhhhk.',
      '.kHjjHHHHHhhhxk', 'kHHHxHHHHxhhhxk', '.kkHxhhxhhhxxkk', '..khhxhhxhhhxk.', '..kxzhxhhhhhhxk',
      '..kzzzzzhxhhxk.', '..ksssSxhhxhhxk', '...kmmsShhhxhk.', '....kwwkhxhhkxk', '...kwWWwwkhkhk.',
      '....kccdCCdkwWk', '....kccdCCdkkwk', '....kccdCCdk.k.', '....kttdCCdk...', '....kCccdssdk..']
  };
  var BLINK = {
    down: [
      '.........kkk...', '...kk...kjHk...', '...khkkkHHkkk..', '.kkkHHHHHhhHhk.', '..kHjjjHHHhhhkk',
      '.kHjjHHHHHhhhxk', 'kkHHHHxHHHxhhk.', '.khHxhhxhhhxhxk', 'khhxhhhhxhhhxxk', '.khhxhzxhzxhhxk',
      '.khhzzzzzzzhhxk', '.khhsssssssshxk', '.khhkSsmmSkxhxk', 'khhxkwwwwwkhhxk', '..kCWWWWWwwwdk.',
      '..kCkcccwwWkdk.', '..kCkcCcckwkdk.', '..kCkcCcckwkDk.', '..kCktttBtwkdk.', '..kskCcDccdksk.'],
    left: [
      '.........kkk...', '....kk..kjHk...', '...khkkkHHkkk..', '..kHHHHHHhhHhkk', '.kHjjjHHHhhhhk.',
      '.kHjjHHHHHhhhxk', 'kHHHxHHHHxhhhxk', '.kkHxhhxhhhxxkk', '..khhxhhxhhhxk.', '..kxzhxhhhhhhxk',
      '..kzzzzzhxhhxk.', '..ksssSxhhxhhxk', '...kmmsShhhxhk.', '....kwwkhxhhkxk', '...kwWWwwkhkhk.',
      '....kccdCCdkwWk', '....kccdCCdkkwk', '....kccdCCdk.k.', '....kttdCCdk...', '....kCccdssdk..']
  };
  /* stand, stride A, stride B */
  var LEGS = {
    front: [['...kCccDccdk...', '....kbbkbbk....', '....kbbkbbk....', '....kBBkBBk....', '...kBttkttBk...', '...kkkkkkkkk...'],
      ['...kCccDccdk...', '....kbbkbbk....', '....kbbkBBk....', '...kBttktBk....', '...kkkkkkk.....'],
      ['...kCccDccdk...', '....kbbkbbk....', '....kBBkbbk....', '....kBtkttBk...', '.....kkkkkkk...']],
    side: [['....kCcccddDk..', '.....kbbbbk....', '.....kbbbbk....', '.....kBBBBk....', '....kBttttk....', '....kkkkkkk....'],
      ['....kCcccddDk..', '....kbbbkbbk...', '...kbbbkkbbk...', '..kBttk.kBtk...', '..kkkkk.kkkk...'],
      ['....kCcccddDk..', '.....kbbbbk....', '.....kbkbbk....', '....kBtkBtk....', '....kkkkkkk....']]
  };
  /* Seated (api.sit): the torso with the legs folded forward. Always faces the room. */
  var SIT = [
    '.........kkk...', '...kk...kjHk...', '...khkkkHHkkk..', '.kkkHHHHHhhHhk.', '..kHjjjHHHhhhkk',
    '.kHjjHHHHHhhhxk', 'kkHHHHxHHHxhhk.', '.khHxhhxhhhxhxk', 'khhxhhhhxhhhxxk', '.khhxhzxhzxhhxk',
    '.khhzzzzzzzhhxk', '.khhsssssssshxk', '.khhkSsmmSkxhxk', 'khhxkwwwwwkhhxk', '..kCWWWWWwwwdk.',
    '..kCkcccwwWkdk.', '..kCkcCcckwkdk.', '..kCkcCcckwkDk.', '..kCktttBtwkdk.', '...kCccDccdk...',
    '...kBttkttBk...', '...kkkkkkkkk...'];
  /* Crouch (api.sit's middle frame, act 'crouch'): bent knees. */
  var CROUCH = [
    '.........kkk...', '...kk...kjHk...', '...khkkkHHkkk..', '.kkkHHHHHhhHhk.', '..kHjjjHHHhhhkk',
    '.kHjjHHHHHhhhxk', 'kkHHHHxHHHxhhk.', '.khHxhhxhhhxhxk', 'khhxhhhhxhhhxxk', '.khhxhzxhzxhhxk',
    '.khhzzzzzzzhhxk', '.khhsssssssshxk', '.khhkSsmmSkxhxk', 'khhxkwwwwwkhhxk', '..kCWWWWWwwwdk.',
    '..kCkcccwwWkdk.', '..kCkcCcckwkdk.', '..kskCcDccdksk.', '....kbbkbbk....', '...kBttkttBk...',
    '...kkkkkkkkk...'];

  var rowsMemo = {};   /* one rows array per pose, so stamp() can cache the baked sprite on it */
  function playerRows(face, phase, blink) {
    var f = face === 'right' ? 'left' : face;
    var mk = f + (phase === 1 ? 1 : phase === 3 ? 2 : 0) + ((blink && BLINK[f]) ? 'b' : '');
    var hit = rowsMemo[mk];
    if (hit) return hit;
    var body = (blink && BLINK[f]) ? BLINK[f] : BODY[f];
    var legs = LEGS[f === 'left' ? 'side' : 'front'][phase === 1 ? 1 : phase === 3 ? 2 : 0];
    return (rowsMemo[mk] = body.concat(legs));
  }

  /* phase: 0..3 from distance walked; dip on the strides. */
  function walkPhase(walked, moving, period?) {
    if (!moving) return 0;
    return (((walked / (period || 6)) | 0) % 4);
  }

  /* The recall potion's flask: neck, cork, bulb, one highlight. Same
     purple as the inventory sprite. */
  var FLASK_ROWS = ['...kk...', '..lLLl..', '..lLLl..', '.lllll.', 'lLLLLll', 'lLwwLLl', '.lllll.'];
  var FLASK_PAL = { k: '#1A1024', l: '#6A4FA0', L: '#B892FF', w: '#FFFFFF' };

  function drawPlayer(ctx, sx, sy, face, walked, moving, s, now, extra) {
    if (extra && extra.rows) {
      stamp(ctx, extra.rows, extra.pal || PAL, sx, sy, s, { flip: face === 'right', dy: extra.dy || 0 });
      return;
    }
    var act = extra && extra.act;
    if (act === 'drink') {
      /* Raise the flask, tip it back, put it away — actP is 0..1 across
         the hold. The soul stands still and faces the way it was. */
      stamp(ctx, playerRows(face, 0, false), PAL, sx, sy, s, { flip: face === 'right' });
      var p = extra.actP || 0;
      if (p < 0.8) {
        var side = face === 'left' ? -1 : 1;
        var raised = p >= 0.35;
        stamp(ctx, FLASK_ROWS, FLASK_PAL, sx + side * (raised ? 3 : 6) * s, sy - (raised ? 9 : 6) * s, s, {});
      }
      return;
    }
    if (act === 'crouch') { stamp(ctx, CROUCH, PAL, sx, sy, s, { flip: face === 'right' }); return; }
    if (extra && extra.sit) {
      /* seated on a throne: short pose, feet on the seat's edge */
      stamp(ctx, SIT, PAL, sx, sy, s, { flip: face === 'right', squash: extra.settle && !reduced });
      return;
    }
    var phase = walkPhase(walked, moving);
    var blink = !moving && !reduced && ((now || 0) % 3600) < 130;
    var dip = (phase === 1 || phase === 3) ? 0 : 0;
    stamp(ctx, playerRows(face, phase, blink), PAL, sx, sy, s,
          { flip: face === 'right', dy: dip, squash: extra && extra.settle && !reduced });
  }

  /* ── figures and props ───────────────────────────────────────────────
     An npc in v1 was an 18px square in its `colour`. Most of them are
     not people — a signpost, a throne, a vase, a fountain — and the ones
     that are should look like someone. Every entry is a sprite at world
     pixel scale; `tint` slots take the entity's own colour so the room
     files keep authoring the palette they always did. */
  var OUT = '#120F18';
  function tintPal(base, tint) {
    var t = tint || '#8A8598';
    var p = { k: OUT, c: relight(t, 0.5, 1.05), C: relight(t, 0.64, 1.05), d: relight(t, 0.34, 1.05),
              D: relight(t, 0.22, 1.0) };
    for (var k in base) p[k] = base[k];
    return p;
  }
  var PROPS = {
    figure: { pal: { f: '#0B0910', e: '#E8DCC8', g: '#C8A04A' }, rows: [
      '.....kkkkk.....', '...kkCCCcckk...', '..kCCccccccdk..', '.kCCckkkkkcddk.', '.kCckfffffkcdk.',
      '.kCckfefefkcdk.', '.kCckfefefkcdk.', '.kCckfffffkcdk.', '..kCckkkkkcdk..', '..kkCCgccddkk..',
      '.kCCcccccccddk.', 'kCCckccccckcddk', 'kCcckcCccckccdk', 'kCcckcCccckccdk', 'kCckkcCcccdkcdk',
      '.kkkkCcccddkkk.', '...kCCccccdDk..', '..kCCccccccdDk.', '..kcDccDccdDDk.', '..kkkkkkkkkkkk.'] },
    witch: { pal: { f: '#EBD3D6', F: '#C9A3B4', e: '#1A1020', h: '#241A30', H: '#3E2D52', g: '#E8B84C', r: '#D8708A' }, rows: [
      '.........kkk...', '.......kkhHk...', '......khhHk....', '.....khhhHk....', '.....khhhhHk...',
      '....kggghhhHk..', '.kkkhhhhggghkkk', 'khhhhhhhhhhhhHk', '.kkkkkkkkkkkkk.', '..kHhfffffhHk..',
      '..khfefffefhk..', '..khfefffefhk..', '.khhfrfffrfhhk.', '.khhkFfffFkhhk.', '.khkcCgcccckhk.',
      '..kcCcccccdck..', '.kcCkccccckddk.', '.kFkkcCccdkkFk.', '...kcCccccdk...', '..kcCcccccddk..',
      '..kcccDccDddk..', '..kkkkkkkkkkk..'] },
    merchant: { pal: { s: '#E8C9A8', S: '#C49A80', e: '#2A1E14', b: '#8A6236', B: '#B08650', h: '#4A3020', w: '#E8DFCB', W: '#B9AC94', g: '#E4B44A', m: '#7A5638' }, rows: [
      '....kkkkkkk....', '...kCCCCcccdk..', '..kCCccccccddk.', '..kggggggggggk.', 'kkkkkkkkkkkkkkk',
      '.khsssssssssSk.', '.khsesssssesSk.', '.khsesssssesSk.', '.kssmmmmmmmsSk.', '..ksmmsssmmSk..',
      '...kmmmmmmmk...', '.kkcwwwwwwwckk.', 'kCckwWwwwwWkcdk', 'kCckBbbbbbbkcdk', 'kCckBbbbgbbkcdk',
      'ksskBbbbbbbkssk', '.kkkBbbbbbbkkk.', '..kcBbbbbbbdk..', '..kccbbbbbddk..', '..khhhkkkhhhk..',
      '..kkkkk.kkkkk..'] },
    sans: { pal: { w: '#F2EEE6', W: '#C4BCD2', e: '#171320', E: '#F4F7FF', b: '#4867B8', B: '#6E90DE', q: '#304684', n: '#171320', r: '#E9E4DC', R: '#B7AFC4', p: '#E07A9A' }, rows: [
      '....kkkkkkk....', '..kkwwwwwwwkk..', '.kwwwwwwwwwWWk.', '.kwwwwwwwwwwWk.', 'kwweeewwweeewWk',
      'kwweEewwweEewWk', 'kwweeewwweeewWk', 'kwwwwwweewwwwWk', '.kwnwwwwwwwnWk.', '.kwwnnnnnnnwWk.',
      '..kkwnwnwnwkk..', '.kkBwwRRRwwqkk.', 'kBBbkwrrrwkbbqk', 'kBbkbkrrrkbkbqk', 'kBbkbbkrrkbkbqk',
      'kbbkbbkrrkbkbqk', '.kwkbbkkkbqkwk.', '..kkkkkkkkkkk..', '...knnnknnnk...', '..kpppkkkpppk..',
      '..kkkkk.kkkkk..'] },
    signpost: { pal: { k: '#08080B', w: '#3A3246', l: '#7A7088', d: '#2A2438', p: '#2A2438', t: '#E8DCC8', s: '#453C56' }, rows: [
      '.......kk.......',
      '..kkkkkkkkkkk...',
      '..kllllllllllk..',
      '..kwttwtttwwwwk.',
      '..kddddddddddk..',
      '..kkkkkkkkkkk...',
      '......kpdk......',
      '...kkkkkkkkkkk..',
      '..kllllllllllk..',
      '.kwwtttwttwwwk..',
      '..kddddddddddk..',
      '...kkkkkkkkkkk..',
      '......kpdk......',
      '......kpdk......',
      '....ssspddss....',
      '...ssssssssss...'] },
    inscription: { pal: { s: '#5A5470', S: '#7A7290', l: '#B8B0D0', k: '#2A2438' }, rows: [
      'kkkkkkkkkkkk', 'kSSSSSSSSSSk', 'kSllslllsllk', 'kSsssssssssk', 'kSlsllsllslk', 'kSsssssssssk',
      'kSllslllsslk', 'kSsssssssssk', 'kkkkkkkkkkkk'] },
    tree: { pal: { b: '#4A3B2E', B: '#6E5844', k: '#1C150F', g: '#2E3B2A' }, rows: [
      '...k.k.k...', '..kBkBkBk..', '...kbbbk...', '..kBbbbBk..', '...kbbbk...', '....kbk....',
      '....kbk....', '....kbk....', '...kbbbk...', '..kbbkbbk..', '.kgg...ggk.'] },
    throne: { pal: { r: '#5A2A55', R: '#7E3E78', g: '#C8A04A', k: '#1A0F1A' }, rows: [
      '.kkkkkkkkk.', '.kgRRRRRgk.', '.kRrrrrrRk.', '.kRrrrrrRk.', '.kRrrrrrRk.', 'kkgkkkkkgkk',
      'kgRRRRRRRgk', 'kgrrrrrrrgk', 'kkkkkkkkkkk', '.kg.....gk.', '.kk.....kk.'] },
    fountain: { pal: { s: '#6A6480', S: '#8C86A2', d: '#3A3548', k: '#1A1724' }, rows: [
      '.....kk.....', '....kSSk....', '.....ss.....', '.....ss.....', 'kkkkkkkkkkkk', 'kSSSSSSSSSSk',
      'ksddddddddsk', 'ksddddddddsk', 'kssssssssssk', 'kkkkkkkkkkkk'] },
    frame: { pal: { g: '#8A7A4A', G: '#B8A060', d: '#141218', k: '#1A1610' }, rows: [
      'kkkkkkkkkk', 'kGGGGGGGGk', 'kGddddddGk', 'kgddddddgk', 'kgddddddgk', 'kgddddddgk',
      'kGGGGGGGGk', 'kkkkkkkkkk', '..........', '..........'] },
    vase: { pal: { v: '#5E6A8A', V: '#8494B8', l: '#D8E0F0', k: '#1A1E2A' }, rows: [
      '..kkkk..', '...kk...', '..kVVk..', '.kVvvvk.', 'kVlvvvvk', 'kVvvvvvk', 'kvlvlvvk', '.kvvvvk.', '..kkkk..'] },
    door: { pal: { w: '#5A3E2A', W: '#7A5A3E', h: '#C8A04A', k: '#1A100A' }, rows: [
      '.kkkkkkkkkk.', 'kWWWWWWWWWWk', 'kWwwwwwwwwWk', 'kWwkkkkkkwWk', 'kWwkwwwwkwWk', 'kWwkwwwwkwWk',
      'kWwwwwwwwhWk', 'kWwkkkkkkwWk', 'kWwkwwwwkwWk', 'kWwkwwwwkwWk', 'kWwwwwwwwwWk', 'kkkkkkkkkkkk'] },
    gate: { pal: { r: '#7A2A3A', R: '#B83A4E', g: '#FF8A5A', k: '#1A080C' }, rows: [
      '..kkkkkkkk..', '.kRRRRRRRRk.', 'kRrrrrrrrrRk', 'kRrgrrrrgrRk', 'kRrrrggrrrRk', 'kRrrrrrrrrRk',
      'kRrgrrrrgrRk', 'kRrrrrrrrrRk', 'kRrrrrrrrrRk', 'kkkkkkkkkkkk'] },
    bigdoor: { scale: 2, pal: { b: '#2C3B6A', B: '#4A5E9E', l: '#9FB8FF', k: '#080A18' }, rows: [
      '...kkkkkkkkkk...', '..kBBBBBBBBBBk..', '.kBbbbbbbbbbbBk.', 'kBbbllbbbbllbbBk', 'kBbbbbbbbbbbbbBk',
      'kBbbbbbbbbbbbbBk', 'kBbbbbbllbbbbbBk', 'kBbbbbbbbbbbbbBk', 'kBbbbbbbbbbbbbBk', 'kBbbllbbbbllbbBk',
      'kBbbbbbbbbbbbbBk', 'kkkkkkkkkkkkkkkk'] },
    certificate: { pal: { p: '#E8DCC8', l: '#8A8598', r: '#C2405F', k: '#2A2438' }, rows: [
      'kkkkkkkkkk', 'kppppppppk', 'kpllllllpk', 'kppppppppk', 'kplllpppprk', 'kppppppprk', 'kkkkkkkkkk'] },
    chair: { pal: { w: '#6B4F2F', W: '#8A6A42', k: '#1A120A' }, rows: [
      '.kkk....', '.kWk....', '.kWk....', '.kWk....', '.kWkkkkk', '.kWWWWWk', '.kwkkkwk', '.kwk.kwk', '.kkk.kkk'] },
    vending: { pal: { b: '#3A4A7A', B: '#5A6EAA', g: '#9FE0FF', y: '#E4C46A', k: '#0E1020' }, rows: [
      'kkkkkkkkkkk', 'kBBBBBBBBBk', 'kBggggggbBk', 'kBgyggyg bk', 'kBggggggbBk', 'kBgyggygbBk',
      'kBggggggbBk', 'kBbbbbbbbBk', 'kBkkkkkkbBk', 'kBbbbbbbbBk', 'kkkkkkkkkkk'] },
    tank: { pal: { g: '#9FB8C8', G: '#C8DCE8', d: '#1A2430', o: '#E4A64A', k: '#0E1418' }, rows: [
      'kkkkkkkkkkkk', 'kGGGGGGGGGGk', 'kgddddddddgk', 'kgddoddddddk', 'kgdddddoddgk', 'kgddddddddgk', 'kkkkkkkkkkkk', '.kk......kk.'] },
    poster: { pal: { p: '#B892FF', P: '#D9C2FF', y: '#E4C46A', k: '#1E1430' }, rows: [
      'kkkkkkkk', 'kPPPPPPk', 'kPyyppPk', 'kPpyypPk', 'kPppppPk', 'kPpppPPk', 'kPPPPPPk', 'kkkkkkkk'] },
    piano: { pal: { b: '#1E1A24', B: '#3A3444', w: '#EDE7DE', k: '#08070A' }, rows: [
      'kkkkkkkkkkkk', 'kBBBBBBBBBBk', 'kbbbbbbbbbbk', 'kwwkwwkwwbbk', 'kwwkwwkwwbbk', 'kkkkkkkkkkkk', '.kb......bk.', '.kk......kk.'] },
    shelf: { pal: { w: '#5A3E2A', r: '#C2405F', b: '#4A5E9E', g: '#6A9A5A', k: '#1A100A' }, rows: [
      'kkkkkkkkkk', 'kwrbgrbgwk', 'kwrbgrbgwk', 'kkkkkkkkkk', 'kwgrbgrbwk', 'kwgrbgrbwk', 'kkkkkkkkkk', 'kwk....kwk'] },
    smalldoor: { pal: { w: '#6B4F2F', W: '#8A6A42', h: '#E4C46A', k: '#1A100A' }, rows: [
      '.kkk.', 'kWWWk', 'kWwhk', 'kWWWk', 'kkkkk'] },
    stairs: { pal: { s: '#4A4560', S: '#6A6480', d: '#14121C', k: '#0A090E' }, rows: [
      'kkkkkkkkkkkk', 'kddddddddddk', 'kSSSSSSSSSSk', 'kdddddddddsk', 'kSSSSSSSSssk', 'kddddddddsssk', 'kkkkkkkkkkkk'] },
    pot: { pal: { p: '#8A5A3A', P: '#B87A4E', l: '#FF6BD6', k: '#1E120A' }, rows: [
      '.kkkkkkkkkk.', 'kPPPPPPPPPPk', '.kpppppppk..', 'kpPppppppppk', 'kpPplplplppk', 'kppppppppppk', '.kppppppppk.', '..kkkkkkkk..'] },
    stone: { pal: { s: '#5A5470', S: '#7A7290', l: '#C8C0E0', k: '#1E1A28' }, rows: [
      '..kkkkkk..', '.kSSSSSSk.', 'kSssssssSk', 'kSslllsssk', 'kSsslllssk', 'kSssssssSk', 'kssssssssk', '.kkkkkkkk.'] },
    mirror: { pal: { f: '#8A7A4A', F: '#C8A04A', m: '#9FB8D8', M: '#E8F0FF', k: '#1A1610' }, rows: [
      '..kkkkkk..', '.kFFFFFFk.', 'kFmmmmMmFk', 'kFmmmMmmFk', 'kFmmMmmmFk', 'kFmMmmmmFk', 'kFmmmmmmFk', '.kFFFFFFk.', '...kffk...', '..kffffk..'] },
    torch: { pal: { w: '#6B4F2F', f: '#FFB347', F: '#FFE6A0', r: '#E4602A', k: '#1A100A' }, rows: [
      '...F...', '..FfF..', '..fFf..', '.rfFfr.', '..rfr..', '..kwk..', '..kwk..', '..kwk..', '..kkk..'] },
    socket: { pal: { m: '#4A4458', M: '#6A6478', k: '#14121A' }, rows: [
      '.kkkkk.', 'kMmmmMk', 'kmkkkmk', 'kMmmmMk', '.kkkkk.', '..kmk..', '..kkk..'] },
    /* set dressing (t: 'decor') — woods, street, castle walls */
    bush: { pal: { g: '#2E4A3A', G: '#4A6E52', l: '#7A9E6A', k: '#0E1610' }, rows: [
      '...kkkk.....', '..kGGGGkkk..', '.kGlGGGGGGk.', 'kGGGgGlGGGGk', 'kGgggGGGgGGk', 'kgggggggggk.', '.kkkkkkkkk..'] },
    grass: { pal: { g: '#3E5E46', G: '#6E9A6A' }, rows: [
      '.G...G.', '.g.G.g.', 'Gg.g.gG', 'gggggg.'] },
    lamp: { pal: { m: '#3A3448', M: '#5E567A', y: '#FFE6A0', Y: '#E4C46A', k: '#0E0C14' }, rows: [
      '.kkk.', 'kMMMk', 'kyYyk', 'kyyyk', '.kMk.', '..m..', '..m..', '..m..', '..m..', '..m..',
      '..m..', '..m..', '..m..', '.kmk.', 'kkkkk'] },
    crate: { pal: { w: '#6B4F2F', W: '#8A6A42', d: '#4A3420', k: '#1A100A' }, rows: [
      'kkkkkkkkkk', 'kWWWWWWWWk', 'kwdwwwwdwk', 'kwwdwwdwwk', 'kwwwddwwwk', 'kwwdwwdwwk', 'kwdwwwwdwk', 'kwwwwwwwwk', 'kkkkkkkkkk'] },
    bin: { pal: { m: '#4A5060', M: '#6A7288', d: '#2E3240', k: '#0E1018' }, rows: [
      '.kkkkkk.', 'kMMMMMMk', 'kkkkkkkk', '.kmdmdk.', '.kmdmdk.', '.kmdmdk.', '.kmdmdk.', '.kmdmdk.', '.kkkkkk.'] },
    banner: { pal: { g: '#C8A04A' }, rows: [
      'gggggggg', 'kCCCCCCk', 'kCccccCk', 'kcCggCck', 'kccggcck', 'kcccccck', 'kcCddCck', 'kcddddck',
      '.kcddck.', '..kddk..', '...kk...'] }
  };
  /* "vending" row 3 had a typo'd space; normalise every sprite once so a
     stray character can never shift a row. */
  (function () {
    for (var k in PROPS) {
      var rows = PROPS[k].rows, w = 0, i;
      for (i = 0; i < rows.length; i++) { rows[i] = rows[i].replace(/ /g, 'b'); w = Math.max(w, rows[i].length); }
      for (i = 0; i < rows.length; i++) while (rows[i].length < w) rows[i] += '.';
    }
  })();

  /* Which prop a plain npc is, from its own first line, when the room
     did not say. Order matters: "a very small door" before "door". */
  var INFER: any[] = [
    [/signpost|two ways/, 'signpost'], [/riddle|plaque|written .* on the wall/, 'inscription'],
    [/trees/, 'tree'], [/throne/, 'throne'], [/fountain/, 'fountain'], [/picture frame/, 'frame'],
    [/vase/, 'vase'], [/certificate/, 'certificate'], [/chair/, 'chair'], [/vending/, 'vending'],
    [/fish tank/, 'tank'], [/poster/, 'poster'], [/piano/, 'piano'], [/shelf|books/, 'shelf'],
    [/very small door/, 'smalldoor'], [/staircase/, 'stairs'], [/door/, 'door'], [/pot\b/, 'pot']
  ];
  function lookFor(e) {
    if (e.look && PROPS[e.look]) return e.look;
    if (e.stone) return 'stone';
    if (e.mirror) return 'mirror';
    if (e.torch) return 'torch';
    if (e.socket) return 'socket';
    if (e.key === 'witch') return 'witch';
    var first = String((e.lines && e.lines[0]) || '');
    for (var i = 0; i < INFER.length; i++) if (INFER[i][0].test(first)) return INFER[i][1];
    return 'figure';
  }
  /* These look like people and breathe; props hold still. */
  var LIVING = { figure: 1, witch: 1, merchant: 1, sans: 1 };

  var palMemo = {};      /* tintPal() per prop+tint: stable identity keeps stamp()'s sprite cache hot */
  function drawProp(ctx, name, tint, cx, cy, s, now, seed, flip) {
    var pr = PROPS[name] || PROPS.figure;
    var bob = (LIVING[name] && !reduced) ? ((((now || 0) + seed * 700) % 1400) < 700 ? 0 : -1) : 0;
    var pk = name + '|' + (tint || ''), pal = palMemo[pk] || (palMemo[pk] = tintPal(pr.pal, tint));
    stamp(ctx, pr.rows, pal, cx, cy, s * (pr.scale || 1), { dy: bob, flip: !!flip });
    return pr;
  }
  function propWidth(name) { var pr = PROPS[name] || PROPS.figure; return pr.rows[0].length * (pr.scale || 1); }

  /* ── light ───────────────────────────────────────────────────────── */
  var LQ = 4;                     /* screen px per lightmap px */
  var lcv = null, lctx = null;
  function lightCanvas(w, h) {
    var W = Math.ceil(w / LQ) + 1, H = Math.ceil(h / LQ) + 1;
    if (!lcv) { lcv = mkCanvas(W, H); lctx = lcv.getContext && lcv.getContext('2d'); }
    if (lcv.width !== W || lcv.height !== H) { lcv.width = W; lcv.height = H; }
    return lctx;
  }
  /* Four flat bands (core r/4, then r/2, 3r/4, r) with a 1-lightmap-px
     ordered-dither strip on each band edge and none inside a band. The
     4x4 Bayer matrix is indexed by the pixel's WORLD lightmap coordinate
     (camera-independent), so the dither stays put while the camera moves.
     bandOf is the pure part: level for a value v given ascending edges. */
  var BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function bandOf(v, edges, X, Y, strip) {
    var n = 0, i, f;
    for (i = 0; i < edges.length; i++) if (v >= edges[i]) n++;
    if (strip > 0) for (i = 0; i < edges.length; i++) {
      f = (v - edges[i]) / strip + 0.5;
      if (f > 0 && f < 1) return i + ((BAYER4[((Y & 3) << 2) | (X & 3)] + 0.5) / 16 < f ? 1 : 0);
    }
    return n;
  }
  /* one banded disc sprite, 1 canvas px per lightmap px. (px, py) is the
     world lightmap coordinate of its top-left corner mod 4 (the phase). */
  var discs = {}, discCount = 0, discPx = 0;
  function bandDisc(qr, fr, alphas, rgb, px, py) {
    var key = qr + '|' + fr[0] + '|' + alphas[0] + '|' + rgb + '|' + px + '|' + py, sp = discs[key];
    if (sp) return sp;
    if (discCount > 400 || discPx > 3000000) { discs = {}; discCount = 0; discPx = 0; }   /* a runaway key set can never grow without bound */
    var D = 2 * Math.ceil(qr) + 2, cv = mkCanvas(D, D), c = cv.getContext && cv.getContext('2d');
    if (!c || !c.createImageData) return null;
    var img = c.createImageData(D, D), q = img && img.data, edges = [], i, x, y, dx, dy, lv, a, o;
    if (!q || q.length < D * D * 4) return null;       /* a canvas stub with no pixel buffer */
    for (i = 0; i < fr.length; i++) edges.push(qr * fr[i]);
    var col = hex2rgb(rgb);
    for (y = 0; y < D; y++) for (x = 0; x < D; x++) {
      dx = x + 0.5 - D / 2; dy = y + 0.5 - D / 2;
      lv = bandOf(Math.sqrt(dx * dx + dy * dy), edges, x + px, y + py, 1);
      a = alphas[lv] || 0;
      if (!a) continue;
      o = (y * D + x) * 4;
      q[o] = col[0]; q[o + 1] = col[1]; q[o + 2] = col[2]; q[o + 3] = Math.round(a * 255);
    }
    c.putImageData(img, 0, 0);
    discCount++; discPx += D * D;
    return (discs[key] = { cv: cv, D: D });
  }
  /* Lamp hue law: a flame-coloured light (orange to yellow, saturated) is the zone's `warm`. Functional
     colours (cyan shrooms, lilac, neon pink, blue moon, the red campfire, a dim unlit gleam) keep their own. */
  function lampHue(col, warm) {
    if (!col || !warm) return col;
    var c = hex2rgb(col), mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), d = mx - mn, h;
    if (!d || d / mx < 0.4) return col;
    h = (mx === c[0] ? ((c[1] - c[2]) / d) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4) * 60;
    if (h < 0) h += 360;
    return h >= 20 && h <= 60 ? warm : col;
  }
  var CUT_FR = [0.25, 0.5, 0.75, 1], CUT_A = [1, 0.75, 0.5, 0.25];
  var GLOW_FR = [1 / 3, 2 / 3, 1], GLOW_A = [1, 0.5, 0.25];
  /* (x, y) is the light centre in canvas lightmap px, (qx, qy) the canvas origin in world lightmap px */
  function cutLight(g, x, y, r, a, qx, qy) {
    if (r <= 0) return;
    var qr = Math.max(0.5, Math.round(r * 2) / 2), qa = Math.round((a === undefined ? 1 : a) * 20) / 20;
    var half = Math.ceil(qr) + 1, px = (x + qx - half) & 3, py = (y + qy - half) & 3;
    var sp = bandDisc(qr, CUT_FR, CUT_A.map(function (v) { return v * qa; }), '#000000', px, py);
    if (!sp) return;
    g.drawImage(sp.cv, x - half, y - half);
  }
  /* The warm additive halo: same idea, in screen px, one sprite per
     (colour, radius step of 2px, alpha step of 0.02). */
  var glowSprites = {}, glowCount = 0;
  /* halos painted by hand: only the fallback path needs them, the lit frame lights the floor for real */
  function glow(ctx, x, y, r, col, a) {
    if (r <= 0 || litOn()) return;
    var qr = Math.max(2, Math.round(r / 2) * 2), qa = Math.max(0.02, Math.round(a * 50) / 50);
    var key = col + '|' + qr + '|' + qa, sp = glowSprites[key];
    if (!sp) {
      if (glowCount > 200) { glowSprites = {}; glowCount = 0; }
      var D = qr * 2, cv = mkCanvas(D, D), c = cv.getContext && cv.getContext('2d');
      if (!c) return;
      var gr = c.createRadialGradient(qr, qr, 0, qr, qr, qr);
      gr.addColorStop(0, rgba(col, qa));
      gr.addColorStop(0.5, rgba(col, qa * 0.5));
      gr.addColorStop(0.51, rgba(col, qa * 0.25));
      gr.addColorStop(1, rgba(col, 0));
      c.fillStyle = gr; c.fillRect(0, 0, D, D);
      glowCount++;
      sp = glowSprites[key] = { cv: cv, D: D };
    }
    var smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sp.cv, Math.round(x - r), Math.round(y - r), Math.round(r * 2), Math.round(r * 2));
    ctx.imageSmoothingEnabled = smooth;
  }

  /* lights: [{x, y, r, col, a, glow}] in WORLD units. */
  /* The lightmap only changes when the camera, the lights or the darkness
     do, so the inputs are folded into one key and compared with the last. */
  var lightKey = '';
  /* Dirty key at lightmap resolution: camera and lights quantised to one
     lightmap pixel (radius/alpha to the steps the cut sprites already
     use), so sub-pixel camera motion while walking does not repaint and
     re-upload the whole lightmap. */
  function lightKeyOf(w, h, ambient, night, lights, camX, camY, S) {
    var k = S / LQ, qx = Math.round(camX * k), qy = Math.round(camY * k);
    var key = [w, h, ambient, night, qx, qy, S].join('|'), q, L;
    for (q = 0; q < lights.length; q++) {
      L = lights[q];
      key += '|' + Math.round(L.x * k) + '|' + Math.round(L.y * k) + '|' + Math.max(0.5, Math.round(L.r * k * 2) / 2) + '|' + Math.round((L.a === undefined ? 1 : L.a) * 20) / 20;
    }
    return { key: key, qx: qx, qy: qy, k: k };
  }
  function drawLight(ctx, w, h, ambient, night, lights, camX, camY, S) {
    if (ambient >= 0.999 && !lights.length) return;
    var g = lightCanvas(w, h);
    if (!g) return;
    var W = lcv.width, H = lcv.height;
    var lk = lightKeyOf(w, h, ambient, night, lights, camX, camY, S);
    if (lk.key !== lightKey) {
      lightKey = lk.key;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, W, H);
      g.fillStyle = rgba(night, Math.max(0, Math.min(1, 1 - ambient)));
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-out';
      g.imageSmoothingEnabled = false;
      var i, L;
      for (i = 0; i < lights.length; i++) {
        L = lights[i];
        cutLight(g, Math.round(L.x * lk.k) - lk.qx, Math.round(L.y * lk.k) - lk.qy, L.r * lk.k, L.a, lk.qx, lk.qy);
      }
      g.globalCompositeOperation = 'source-over';
    }
    var smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lcv, 0, 0, W * LQ, H * LQ);
    ctx.imageSmoothingEnabled = smooth;
    /* additive colour where lamps are — the warmth, not just the absence
       of dark */
    var op = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < lights.length; i++) {
      L = lights[i];
      if (!L.col || !L.glow) continue;
      glow(ctx, Math.round((L.x - camX) * S), Math.round((L.y - camY) * S), L.r * S * 0.7, L.col, L.glow);
    }
    ctx.globalCompositeOperation = op;
  }

  /* ── atmosphere ──────────────────────────────────────────────────────
     A handful of particles per zone, in world space, so they scroll with
     the room. Counts are small on purpose and scale down with the
     reduce-particles switch; under reduced motion nothing drifts. */
  var BOLT_MIN = 4;   /* seconds between lightning bursts, never less (bible §5; flash is one burst, ~0.17 s) */
  var parts = [], wKind = null, wRoom = null, flash = 0, nextBolt = 0;
  var wAlpha = 1, wTargetKind = null, wHasTarget = false, wFadeDir = 0, wFadeSpan = 0.25;
  function noParticles() { return !!(NEU.juice && NEU.juice.noParticles); }
  function noFlash() { return !!(NEU.juice && NEU.juice.noFlash); }

  function weatherReset(kind, room) {
    parts = []; wKind = kind; wRoom = room; flash = 0; nextBolt = BOLT_MIN + Math.random() * 6;
    wAlpha = 1; wTargetKind = null; wHasTarget = false; wFadeDir = 0;
    if (!kind || reduced) return;
    var n = { woods: 22, dust: 26, heat: 24, steam: 20, drizzle: 36, storm: 72, sparkle: 18 }[kind] || 0;
    var fx = Math.max(NEU.perf && NEU.perf.fxFloor ? NEU.perf.fxFloor : 0, NEU.juice && NEU.juice.degrade ? NEU.juice.degrade : 0);
    if (fx >= 2) n = Math.ceil(n * 0.25); else if (fx >= 1) n = Math.ceil(n * 0.5);
    if (noParticles()) n = Math.ceil(n * 0.3);
    var W = room.w * T, H = room.h * T;
    for (var i = 0; i < n; i++) parts.push(spawn(kind, W, H, true, i));
  }
  /* Cross-fade weather on areaZone borders inside a merged room instead of blinking 72 raindrops off in 1 frame. */
  function weatherFadeTo(kind, room, span?) {
    var next = kind || null, half = Math.max(0.05, span || 0.25);
    if (next === wKind && wFadeDir === 0 && !wHasTarget) return;
    if (wHasTarget && next === wTargetKind && wFadeDir < 0) return;
    if (reduced || !room) { weatherReset(next, room); return; }
    if (next === wKind) {
      /* reversed mid-fade back to the active kind: cancel the pending swap and fade back up */
      wHasTarget = false; wTargetKind = null; wFadeSpan = half; wFadeDir = wAlpha < 1 ? 1 : 0;
      return;
    }
    if (!wKind) {
      weatherReset(next, room);
      if (next) { wAlpha = 0; wFadeDir = 1; wFadeSpan = half; }
      return;
    }
    wTargetKind = next; wHasTarget = true; wFadeDir = -1; wFadeSpan = half;
  }
  function spawn(kind, W, H, anywhere, i) {
    var p: any = { x: Math.random() * W, y: anywhere ? Math.random() * H : -8, t: Math.random() * 10, k: 0, life: 0 };
    if (kind === 'woods') { p.k = (i % 3 === 0) ? 1 : 0; p.vx = (Math.random() - 0.5) * 6; p.vy = p.k ? 8 + Math.random() * 6 : 0; }
    else if (kind === 'dust') { p.vx = (Math.random() - 0.5) * 3; p.vy = -1 - Math.random() * 2; }
    else if (kind === 'heat') { p.vx = 3 + Math.random() * 5; p.vy = -0.5 - Math.random() * 1.5; }
    else if (kind === 'steam') { p.y = H * (0.45 + Math.random() * 0.55); p.vy = -(5 + Math.random() * 6); p.life = 0; p.max = 4 + Math.random() * 2; }
    /* rain: sparse, fast, 26.6 deg from vertical (vx = -vy/2); spawn x spans the room plus the slant so the right edge fills */
    else if (kind === 'drizzle') { p.vy = 260 + Math.random() * 60; p.vx = -p.vy / 2; p.len = 5; p.x = Math.random() * (W + H / 2); }
    else if (kind === 'storm') { p.vy = 420 + Math.random() * 100; p.vx = -p.vy / 2; p.len = 8; p.x = Math.random() * (W + H / 2); }
    else if (kind === 'sparkle') { p.life = Math.random() * 1.4; }
    return p;
  }
  function weatherStep(dt, room) {
    if (room !== wRoom) return;
    if (wFadeDir) {
      if (reduced) {
        if (wHasTarget) weatherReset(wTargetKind, room);
        else { wAlpha = 1; wFadeDir = 0; }
        return;
      }
      wAlpha += wFadeDir * (dt / wFadeSpan);
      if (wFadeDir < 0 && wAlpha <= 0) {
        var nextW = wTargetKind, halfW = wFadeSpan;
        weatherReset(nextW, room);
        if (nextW) { wAlpha = 0; wFadeDir = 1; wFadeSpan = halfW; }
        return;
      } else if (wFadeDir > 0 && wAlpha >= 1) {
        wAlpha = 1; wFadeDir = 0;
      }
    }
    if (!wKind || reduced) return;
    var W = room.w * T, H = room.h * T;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.t += dt;
      if (wKind === 'woods' && !p.k) {             /* firefly */
        p.x += Math.sin(p.t * 0.9 + i) * 6 * dt; p.y += Math.cos(p.t * 0.7 + i * 2) * 5 * dt;
      } else if (wKind === 'steam') {
        p.life += dt; p.x += Math.sin(p.t * 0.8 + i) * 5 * dt; p.y += p.vy * dt;
        if (p.life > p.max) parts[i] = spawn(wKind, W, H, false, i);
        continue;
      } else if (wKind === 'sparkle') {
        p.life -= dt;
        if (p.life <= 0) { parts[i] = spawn(wKind, W, H, true, i); parts[i].life = 1.4; }
        continue;
      } else {
        p.x += (p.vx + (wKind === 'woods' ? Math.sin(p.t * 2 + i) * 8 : 0)) * dt;
        p.y += p.vy * dt;
      }
      if (p.y > H + 8 || p.x < -16 || p.x > W + 16 || p.y < -16) parts[i] = spawn(wKind, W, H, wKind === 'dust' || wKind === 'heat' || (wKind === 'woods' && !p.k), i);
    }
    if (wKind === 'storm' && wFadeDir >= 0 && !noFlash()) {
      nextBolt -= dt;
      if (nextBolt <= 0) { flash = 1; nextBolt = BOLT_MIN + 1 + Math.random() * 7; }
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 6);
  }
  function weatherDraw(ctx, camX, camY, S, w, h) {
    if (!wKind || reduced || wAlpha <= 0) return;
    var i, p, x, y, wa = wAlpha;
    var op = ctx.globalCompositeOperation;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      x = Math.round((p.x - camX) * S); y = Math.round((p.y - camY) * S);
      if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
      if (wKind === 'woods') {
        if (p.k) {   /* leaf */
          ctx.globalAlpha = wa;
          ctx.fillStyle = (i & 1) ? '#5E7A3A' : '#8A6A2E';
          ctx.fillRect(x, y, S * 2, S);
          ctx.globalAlpha = 1;
        } else {     /* firefly: a lit pixel and a soft halo */
          var a = (0.45 + 0.55 * Math.max(0, Math.sin(p.t * 2.2 + i))) * wa;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = a * 0.35; ctx.fillStyle = '#D8F27A';
          ctx.fillRect(x - S, y - S, S * 3, S * 3);
          ctx.globalAlpha = a; ctx.fillRect(x, y, S, S);
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = op;
        }
      } else if (wKind === 'dust') {
        ctx.globalAlpha = (0.18 + 0.18 * Math.sin(p.t * 1.3 + i)) * wa;
        ctx.fillStyle = '#E8DCC8'; ctx.fillRect(x, y, S, S);
        ctx.globalAlpha = 1;
      } else if (wKind === 'heat') {
        ctx.globalAlpha = (0.2 + 0.15 * Math.sin(p.t * 1.1 + i)) * wa;
        ctx.fillStyle = (i & 1) ? '#FFE2A0' : '#E0A458'; ctx.fillRect(x, y, S, S);
        ctx.globalAlpha = 1;
      } else if (wKind === 'steam') {
        ctx.globalAlpha = Math.sin(Math.min(1, p.life / p.max) * Math.PI) * 0.2 * wa;
        ctx.fillStyle = '#BFD3FF'; ctx.fillRect(x, y, S * 2, S); ctx.fillRect(x + S, y - S, S * 2, S);
        ctx.globalAlpha = 1;
      } else if (wKind === 'drizzle' || wKind === 'storm') {
        ctx.globalAlpha = (wKind === 'storm' ? 0.42 : 0.3) * wa;
        ctx.fillStyle = '#9FB8FF';
        /* PERF: a drop is a slanted run of S-px blocks; consecutive blocks
           that share an x are one tall rect (same pixels, ~3x fewer calls) */
        var L = p.len, runX = 0, runTop = 0, runN = 0;
        for (var s2 = 0; s2 < L; s2++) {
          var bx = x - Math.round(p.vx / p.vy * s2 * S);
          if (runN && bx === runX) { runN++; continue; }
          if (runN) ctx.fillRect(runX, y - (runTop + runN - 1) * S, S, runN * S);
          runX = bx; runTop = s2; runN = 1;
        }
        if (runN) ctx.fillRect(runX, y - (runTop + runN - 1) * S, S, runN * S);
        ctx.globalAlpha = 1;
      } else if (wKind === 'sparkle') {
        var k = Math.sin((p.life / 1.4) * Math.PI);
        ctx.globalAlpha = k * 0.8 * wa; ctx.fillStyle = '#E8DAFF';
        ctx.fillRect(x, y - S, S, S * 3); ctx.fillRect(x - S, y, S * 3, S);
        ctx.globalAlpha = 1;
      }
    }
    if (flash > 0) {
      ctx.globalAlpha = flash * 0.32 * wa; ctx.fillStyle = '#DDE6FF';
      ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
    }
  }

  /* ── the prompt ──────────────────────────────────────────────────────
     A small key cap above whatever you can use — the letter on a
     keyboard. It eases in and bobs. */
  var GLYPH_Z = ['111', '001', '010', '100', '111'];
  function drawPrompt(ctx, cx, cy, s, t) {
    var u = Math.max(2, Math.round(s * 0.75));
    var bob = reduced ? 0 : Math.round(Math.sin(t * 5) * u * 0.6);
    var w = 9 * u, h = 9 * u, x = Math.round(cx - w / 2), y = Math.round(cy - h) + bob;
    ctx.fillStyle = OUT; ctx.fillRect(x - u, y, w + 2 * u, h); ctx.fillRect(x, y - u, w, h + 2 * u);
    ctx.fillStyle = '#EDE7DE'; ctx.fillRect(x, y, w, h - u);
    ctx.fillStyle = '#B8B0C8'; ctx.fillRect(x, y + h - 2 * u, w, u);
    ctx.fillStyle = OUT;
    if (NEU.keys && NEU.keys.get('z') !== 'z') {
      /* a moved key draws its own letter; the bitmap stays for the default */
      ctx.font = '16px "Pixelify Sans",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(NEU.keys.label('z').toUpperCase(), Math.round(x + w / 2), Math.round(y + h / 2 - u));
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    } else {
      for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++)
        if (GLYPH_Z[r][c] === '1') ctx.fillRect(x + (3 + c) * u, y + (1 + r) * u, u, u);
    }
    /* the tail, pointing at the thing */
    ctx.fillStyle = OUT; ctx.fillRect(x + 3 * u, y + h, 3 * u, u);
    ctx.fillStyle = '#EDE7DE'; ctx.fillRect(x + 4 * u, y + h - u, u, u);
  }

  /* ── transitions ─────────────────────────────────────────────────────
     An iris: a stepped circle closing on the player, opening on the
     spawn. k = 0 open, 1 closed. */
  function drawIris(ctx, w, h, cx, cy, k) {
    if (k <= 0) return;
    if (k >= 1) { ctx.fillStyle = '#050507'; ctx.fillRect(0, 0, w, h); return; }
    var R = Math.sqrt(w * w + h * h);
    var steps = 10, r = Math.round((1 - k) * steps) / steps * R;
    ctx.fillStyle = '#050507';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2, true);
    ctx.fill('evenodd');
  }

  /* ── PixiJS v8 dual-path helpers ────────────────────────────────── */
  var pxCidMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var pxCidSeq = 0;
  function pxCanvasId(cv) {
    if (!cv) return '0';
    if (pxCidMap) {
      var id = pxCidMap.get(cv);
      if (!id) { id = ++pxCidSeq; pxCidMap.set(cv, id); }
      return String(id);
    }
    if (!cv.__pxCid) cv.__pxCid = ++pxCidSeq;
    return String(cv.__pxCid);
  }
  /* Pixi node pooling: frame drawings reuse Graphics/Sprite/Container/
     Text/TilingSprite nodes (clear() + replay) instead of destroy+recreate
     per frame. Free lists live under the frame root (tagged
     __neuFrameRoot); resetPixiPool(root) at frame start salvages pooled
     descendants, detaches glow-pool sprites (owned by glowPool), and
     destroys whatever was not pooled (kinds/sheets/trans nodes). */
  var pixiPoolFree = typeof WeakMap === 'function' ? new WeakMap() : null;
  var PIXI_POOL_KINDS = ['Graphics', 'Sprite', 'Container', 'Text', 'TilingSprite'];
  var pixiFrameTexCache = typeof Map === 'function' ? new Map() : null;
  function pixiPoolOf(root) {
    if (!pixiPoolFree || !root) return null;
    var p = pixiPoolFree.get(root);
    if (!p) {
      p = {};
      for (var i = 0; i < PIXI_POOL_KINDS.length; i++) p[PIXI_POOL_KINDS[i]] = [];
      pixiPoolFree.set(root, p);
    }
    return p;
  }
  function pixiPoolRootOf(container) {
    var n = container;
    while (n) { if (n.__neuFrameRoot) return n; n = n.parent || null; }
    return container;
  }
  function pixiPoolDetach(node, parent) {
    if (node.removeFromParent) { node.removeFromParent(); return; }
    var p = parent || node.parent;
    if (p && p.children) { var i = p.children.indexOf(node); if (i >= 0) p.children.splice(i, 1); }
  }
  function pixiPoolResetNode(node, kind) {
    node.visible = true;
    node.alpha = 1;
    node.blendMode = 'normal';
    node.filters = null;
    if (node.filterArea) node.filterArea = undefined;
    node.mask = null;
    if (kind === 'Container') node.tint = 0xffffff;
    if (node.position && node.position.set) node.position.set(0, 0);
    if (node.scale && node.scale.set) node.scale.set(1, 1);
    node.rotation = 0;
    if (node.skew && node.skew.set) node.skew.set(0, 0);
    if ((kind === 'Sprite' || kind === 'TilingSprite' || kind === 'Text') && node.anchor && node.anchor.set) node.anchor.set(0, 0);
    if (kind === 'Sprite' || kind === 'TilingSprite') { node.tint = 0xffffff; node._width = undefined; node._height = undefined; }
    if (kind === 'TilingSprite') {
      if (node.tileScale && node.tileScale.set) node.tileScale.set(1, 1);
      if (node.tilePosition && node.tilePosition.set) node.tilePosition.set(0, 0);
    }
    if (kind === 'Graphics') { if (node.clear) node.clear(); if (node._ops) node._lastRect = null; }
  }
  function acquirePixi(container, kind, addNow?) {
    var pixi = NEU.gfx.pixi;
    var pool = pixiPoolOf(pixiPoolRootOf(container));
    var node = null;
    if (pool && pool[kind]) {
      var list = pool[kind];
      while (list.length) { node = list.pop(); if (node && !node.destroyed) break; node = null; }
    }
    if (!node) {
      if (kind === 'Text') node = new pixi.Text({ text: '', style: {} });
      else if (kind === 'TilingSprite') node = new pixi.TilingSprite({ texture: pixi.Texture.EMPTY, width: 1, height: 1 });
      else if (kind === 'Sprite') node = new pixi.Sprite();
      else node = new pixi[kind]();
      node.__neuPoolKind = kind;
    }
    pixiPoolResetNode(node, kind);
    if (node.parent) pixiPoolDetach(node, node.parent);
    if (addNow !== false) container.addChild(node);
    return node;
  }
  function resetPixiPool(root) {
    if (!root || !root.children) return;
    var pool = pixiPoolOf(root);
    var pooled = [], glow = [], rest = [];
    var restSet = typeof Set === 'function' ? new Set() : null;
    (function walk(node) {
      var ch = node.children ? node.children.slice() : [];
      for (var i = 0; i < ch.length; i++) {
        var c = ch[i];
        if (c.__neuPoolKind) pooled.push({ n: c, p: node });
        else if (c.__glowPooled) { glow.push({ n: c, p: node }); continue; }   /* its children are its own */
        else { rest.push({ n: c, p: node }); if (restSet) restSet.add(c); }
        walk(c);
      }
    })(root);
    var i, e, list;
    for (i = 0; i < pooled.length; i++) {
      e = pooled[i];
      pixiPoolDetach(e.n, e.p);
      list = pool && pool[e.n.__neuPoolKind];
      if (list && !e.n.destroyed) list.push(e.n);
    }
    for (i = 0; i < glow.length; i++) pixiPoolDetach(glow[i].n, glow[i].p);
    for (i = 0; i < rest.length; i++) {
      e = rest[i];
      if ((!restSet || !restSet.has(e.p)) && e.n.destroy) { try { e.n.destroy({ children: true, context: true }); } catch (_e) {} }
    }
  }
  /* gfx.texture runs bake only on a miss, synchronously: bake reads the canvas set just before the call */
  var pxBakeImg = null;
  function pxBakeTex() { return pxBakeImg; }
  function pxTexture(gfx, prefix, img) {
    var key = (prefix || 'engine/') + pxCanvasId(img);
    pxBakeImg = img;
    var tex = gfx.texture(key, pxBakeTex);
    /* pixel art is always nearest; smooth gradients (glow stamps) own their textures and opt into linear there */
    tex.source.scaleMode = 'nearest';
    return tex;
  }

  var pxColCache = new Map();
  function parsePxCol(s) {
    if (typeof s === 'number') return { c: s, a: 1 };
    var hit = pxColCache.get(s);
    if (hit !== undefined) return hit;
    var c = 0, a = 1;
    if (typeof s === 'string') {
      if (s.charCodeAt(0) === 35) {
        if (s.length === 7) c = parseInt(s.slice(1), 16);
        else if (s.length === 4) { var r = parseInt(s[1], 16), g = parseInt(s[2], 16), b = parseInt(s[3], 16); c = (r * 17 << 16) | (g * 17 << 8) | (b * 17); }
        else if (s.length === 9) { c = parseInt(s.slice(1, 7), 16); a = parseInt(s.slice(7), 16) / 255; }
        else hit = null;
      } else {
        var m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(s);
        if (m) { c = ((+m[1] & 255) << 16) | ((+m[2] & 255) << 8) | (+m[3] & 255); a = m[4] !== undefined ? +m[4] : 1; }
        else hit = null;
      }
    } else hit = null;
    if (hit === undefined) hit = { c: c, a: a };
    if (pxColCache.size < 512) pxColCache.set(s, hit);
    return hit;
  }

  function pixiContext(container, opts) {
    var gfx = NEU.gfx, pixi = gfx.pixi, realPixi = !gfx._trace;
    var prefix = (opts && opts.prefix) || 'engine/';
    var vpW = opts && opts.width ? opts.width : 0;
    var vpH = opts && opts.height ? opts.height : 0;
    var matrix = new DOMMatrix();
    var tmpMat = null;
    var stack = [];
    var curLayer = container;
    var curG = null;
    var curBlend = 'normal';
    var curMatA = 1, curMatB = 0, curMatC = 0, curMatD = 1, curMatE = 0, curMatF = 0;
    var subPaths = [];
    var curPts = null;
    var curCirc = null;

    function blendOf(op) { return op === 'lighter' ? 'add' : 'normal'; }
    function flushG() { curG = null; }
    function ensureG() {
      var b = blendOf(pctx.globalCompositeOperation);
      if (!curG || curG.parent !== curLayer || curBlend !== b || curMatA !== matrix.a || curMatB !== matrix.b || curMatC !== matrix.c || curMatD !== matrix.d || curMatE !== matrix.e || curMatF !== matrix.f) {
        curG = acquirePixi(curLayer, 'Graphics');
        curG.blendMode = b;
        if (matrix.a !== 1 || matrix.b !== 0 || matrix.c !== 0 || matrix.d !== 1 || matrix.e !== 0 || matrix.f !== 0) {
          if (!tmpMat) tmpMat = new pixi.Matrix();
          tmpMat.a = matrix.a; tmpMat.b = matrix.b; tmpMat.c = matrix.c; tmpMat.d = matrix.d; tmpMat.tx = matrix.e; tmpMat.ty = matrix.f;
          curG.setFromMatrix(tmpMat);
        }
        curBlend = b;
        curMatA = matrix.a; curMatB = matrix.b; curMatC = matrix.c;
        curMatD = matrix.d; curMatE = matrix.e; curMatF = matrix.f;
      }
      return curG;
    }

    var pctx: any = {
      _pixi: true,
      _root: container,
      _prefix: prefix,
      canvas: vpW && vpH ? { width: vpW, height: vpH } : null,
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      imageSmoothingEnabled: false,
      font: '16px "Pixelify Sans",sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      save: function () {
        stack.push({
          matrix: DOMMatrix.fromMatrix(matrix),
          fillStyle: pctx.fillStyle,
          strokeStyle: pctx.strokeStyle,
          lineWidth: pctx.lineWidth,
          globalAlpha: pctx.globalAlpha,
          globalCompositeOperation: pctx.globalCompositeOperation,
          imageSmoothingEnabled: pctx.imageSmoothingEnabled,
          font: pctx.font,
          textAlign: pctx.textAlign,
          textBaseline: pctx.textBaseline,
          layer: curLayer
        });
      },
      restore: function () {
        flushG();
        var s = stack.pop();
        if (!s) return;
        matrix = s.matrix;
        pctx.fillStyle = s.fillStyle;
        pctx.strokeStyle = s.strokeStyle;
        pctx.lineWidth = s.lineWidth;
        pctx.globalAlpha = s.globalAlpha;
        pctx.globalCompositeOperation = s.globalCompositeOperation;
        pctx.imageSmoothingEnabled = s.imageSmoothingEnabled;
        pctx.font = s.font;
        pctx.textAlign = s.textAlign;
        pctx.textBaseline = s.textBaseline;
        curLayer = s.layer;
        curMatA = matrix.a; curMatB = matrix.b; curMatC = matrix.c;
        curMatD = matrix.d; curMatE = matrix.e; curMatF = matrix.f;
      },
      translate: function (x, y) { matrix.translateSelf(x, y); },
      scale: function (sx, sy) { matrix.scaleSelf(sx, sy); },
      rotate: function (a) { matrix.rotateSelf(a * 180 / Math.PI); },
      beginPath: function () { subPaths.length = 0; curPts = null; curCirc = null; },
      moveTo: function (x, y) { curPts = [x, y]; subPaths.push({ type: 'poly', pts: curPts }); curCirc = null; },
      lineTo: function (x, y) {
        if (!curPts) { pctx.moveTo(x, y); return; }
        curPts.push(x, y);
      },
      closePath: function () { if (subPaths.length) subPaths[subPaths.length - 1].closed = true; },
      rect: function (x, y, w, h) { subPaths.push({ type: 'rect', x: x, y: y, w: w, h: h }); curPts = null; curCirc = null; },
      arc: function (x, y, r, sAngle, eAngle, ccw) {
        curCirc = { type: 'arc', x: x, y: y, r: r, ccw: !!ccw };
        subPaths.push(curCirc);
        curPts = null;
      },
      clip: function () {
        if (!subPaths.length) return;
        flushG();
        var masked = acquirePixi(curLayer, 'Container');
        var m = acquirePixi(masked, 'Graphics');
        m.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        var anyRect = false;
        for (var i = 0; i < subPaths.length; i++) {
          var sp = subPaths[i];
          if (sp.type === 'rect') {
            if (sp.w > 0 && sp.h > 0) { m.rect(sp.x, sp.y, sp.w, sp.h); anyRect = true; }
          } else if (sp.type === 'arc' && sp.r > 0) { m.circle(sp.x, sp.y, sp.r); anyRect = true; }
          else if (sp.type === 'poly' && sp.pts.length >= 6) { m.poly(sp.pts); anyRect = true; }
        }
        if (anyRect) m.fill(0xffffff);
        else masked.visible = false;
        masked.mask = m;
        curLayer = masked;
      },
      fill: function (rule) {
        if (!subPaths.length || pctx.globalAlpha <= 0) return;
        var g = ensureG();
        var col = pctx.fillStyle, a = pctx.globalAlpha;
        for (var i = 0; i < subPaths.length; i++) {
          var sp = subPaths[i];
          if (sp.type === 'rect') {
            g.rect(sp.x, sp.y, sp.w, sp.h).fill({ color: col, alpha: a });
          } else if (sp.type === 'arc') {
            if (sp.r > 0) {
              if (rule === 'evenodd' && i > 0) g.circle(sp.x, sp.y, sp.r).cut();
              else g.circle(sp.x, sp.y, sp.r).fill({ color: col, alpha: a });
            }
          } else if (sp.type === 'poly' && sp.pts.length >= 6) {
            g.poly(sp.pts).fill({ color: col, alpha: a });
          }
        }
      },
      stroke: function () {
        if (!subPaths.length || pctx.globalAlpha <= 0) return;
        var g = ensureG();
        var st = { color: pctx.strokeStyle, alpha: pctx.globalAlpha, width: pctx.lineWidth || 1 };
        for (var i = 0; i < subPaths.length; i++) {
          var sp = subPaths[i];
          if (sp.type === 'rect') { g.rect(sp.x, sp.y, sp.w, sp.h).stroke(st); }
          else if (sp.type === 'arc') { if (sp.r > 0) g.circle(sp.x, sp.y, sp.r).stroke(st); }
          else if (sp.type === 'poly' && sp.pts.length >= 4) {
            g.moveTo(sp.pts[0], sp.pts[1]);
            for (var j = 2; j < sp.pts.length; j += 2) g.lineTo(sp.pts[j], sp.pts[j + 1]);
            if (sp.closed) g.closePath();
            g.stroke(st);
          }
        }
      },
      fillRect: function (x, y, w, h) {
        if (!w || !h || pctx.globalAlpha <= 0) return;
        if (typeof pctx.fillStyle !== 'string') return;
        if (realPixi) {
          var pc = parsePxCol(pctx.fillStyle);
          if (pc) {
            var al = pc.a * pctx.globalAlpha;
            if (al > 0) ensureG().rect(x, y, w, h).fill({ color: pc.c, alpha: al });
            return;
          }
        }
        ensureG().rect(x, y, w, h).fill({ color: pctx.fillStyle, alpha: pctx.globalAlpha });
      },
      strokeRect: function (x, y, w, h) {
        if (!w || !h || pctx.globalAlpha <= 0) return;
        ensureG().rect(x, y, w, h).stroke({ color: pctx.strokeStyle, alpha: pctx.globalAlpha, width: pctx.lineWidth || 1 });
      },
      fillText: function (txt, x, y) {
        if (!txt || pctx.globalAlpha <= 0) return;
        flushG();
        var m = String(pctx.font || '').match(/(\d+(?:\.\d+)?)px\s*(.*)/);
        var fSize = m ? parseFloat(m[1]) : 16;
        var fFam = m && m[2] ? m[2] : '"Pixelify Sans",sans-serif';
        var grp = acquirePixi(curLayer, 'Container');
        grp.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
        var useSpr = !!(gfx.text && typeof pctx.fillStyle === 'string');
        var t;
        if (useSpr) {
          t = gfx.text(String(txt), { fontFamily: fFam, fontSize: fSize, fill: pctx.fillStyle });
          grp.addChild(t);
        } else {
          t = acquirePixi(grp, 'Text');
          t.text = String(txt).replace(/f(?=[fil])/gi, 'f\u200C');
          if (t.style) {
            t.style.fontFamily = fFam; t.style.fontSize = fSize;
            t.style.fontWeight = 'normal'; t.style.fontStyle = 'normal';
            t.style.fill = pctx.fillStyle; t.style.stroke = { color: 'transparent', width: 0 };
          }
        }
        var ax = pctx.textAlign === 'center' ? 0.5 : (pctx.textAlign === 'right' || pctx.textAlign === 'end') ? 1 : 0;
        var ay = pctx.textBaseline === 'middle' ? 0.5 : pctx.textBaseline === 'bottom' ? 1 : 0;
        /* gfx.text bakes a 2px pad around the glyphs (Pixi Text does not): undo it per anchor */
        t.anchor.set(ax, ay);
        t.position.set(useSpr ? x + (2 * ax - 1) * 2 : x, useSpr ? y + (1 - 2 * ay) * 2 - 1 : y);
        t.alpha = pctx.globalAlpha;
        t.blendMode = blendOf(pctx.globalCompositeOperation);
      },
      _addSprite: function (tex, dx, dy, dw, dh) {
        if (!tex || !dw || !dh || pctx.globalAlpha <= 0) return;
        flushG();
        var identity = matrix.a === 1 && matrix.b === 0 && matrix.c === 0 && matrix.d === 1 && matrix.e === 0 && matrix.f === 0;
        var sp = acquirePixi(curLayer, 'Sprite', identity);
        sp.texture = tex;
        sp.position.set(dx, dy);
        sp.width = dw;
        sp.height = dh;
        sp.alpha = pctx.globalAlpha;
        sp.blendMode = blendOf(pctx.globalCompositeOperation);
        if (!identity) {
          var grp = acquirePixi(curLayer, 'Container');
          grp.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
          grp.addChild(sp);
        }
      },
      drawImage: function (img, a1, a2, a3, a4, a5, a6, a7, a8) {
        if (!img || pctx.globalAlpha <= 0) return;
        var iw = img.width || 0, ih = img.height || 0;
        if (!iw || !ih) return;
        flushG();
        var base = pxTexture(gfx, prefix, img);
        var tex = base, dx, dy, dw, dh;
        if (arguments.length >= 9) {
          var sx = Math.max(0, Math.floor(a1)), sy = Math.max(0, Math.floor(a2));
          var sw = Math.min(iw - sx, Math.ceil(a3)), sh = Math.min(ih - sy, Math.ceil(a4));
          if (sw <= 0 || sh <= 0) return;
          if (sx !== 0 || sy !== 0 || sw !== iw || sh !== ih) {
            var fkey = prefix + pxCanvasId(img) + '|' + sx + ',' + sy + ',' + sw + ',' + sh;
            tex = pixiFrameTexCache ? pixiFrameTexCache.get(fkey) : null;
            /* a room change releases the base texture (dropRoomTex): the framed copy outlives its source, so re-frame on the live base or Pixi binds a destroyed source and the frame loop dies */
            if (!tex || tex.destroyed || !tex.source || tex.source !== base.source) {
              tex = new pixi.Texture({ source: base.source, frame: new pixi.Rectangle(sx, sy, sw, sh) });
              if (pixiFrameTexCache) {
                if (pixiFrameTexCache.size > 512) pixiFrameTexCache.clear();
                pixiFrameTexCache.set(fkey, tex);
              }
            }
          }
          dx = a5; dy = a6; dw = a7; dh = a8;
        } else if (arguments.length >= 5) {
          dx = a1; dy = a2; dw = a3; dh = a4;
        } else {
          dx = a1; dy = a2; dw = iw; dh = ih;
        }
        if (!dw || !dh) return;
        var identity = matrix.a === 1 && matrix.b === 0 && matrix.c === 0 && matrix.d === 1 && matrix.e === 0 && matrix.f === 0;
        var sp = acquirePixi(curLayer, 'Sprite', identity);
        sp.texture = tex;
        sp.position.set(dx, dy);
        sp.width = dw;
        sp.height = dh;
        sp.alpha = pctx.globalAlpha;
        sp.blendMode = blendOf(pctx.globalCompositeOperation);
        if (!identity) {
          var grp = acquirePixi(curLayer, 'Container');
          grp.setFromMatrix(new pixi.Matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f));
          grp.addChild(sp);
        }
      },
      clearRect: function () {},
      getTransform: function () { return DOMMatrix.fromMatrix(matrix); }
    };
    return pctx;
  }

  function surroundPixi(root, name, x, y, rw, rh, w, h, S) {
    if (!SURROUND[name]) return false;
    if (x <= -24 && y <= -24 && x + rw >= w + 24 && y + rh >= h + 24) return true;
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var layer = acquirePixi(root, 'Container');
    layer.position.set(x, y);
    layer.scale.set(S, S);
    function tileTex(lvl) {
      var key = name + ':' + lvl;
      var tex = gfx.texture('engine/surround/' + key, function () { return surroundTile(name, lvl); });
      tex.source.scaleMode = 'nearest';
      return tex;
    }
    var t0 = tileTex(0.6), t1 = tileTex(0.7), t2 = tileTex(0.8);
    function addStrip(tex, rx, ry, sw, sh) {
      if (sw <= 0 || sh <= 0) return;
      var ts = acquirePixi(layer, 'TilingSprite');
      ts.texture = tex;
      ts.width = sw; ts.height = sh;
      ts.position.set(rx, ry);
      ts.tilePosition.set(-rx, -ry);
    }
    var left = -x / S, top = -y / S, right = left + w / S, bottom = top + h / S,
        roomW = rw / S, roomH = rh / S, outerL = -32, outerT = -32,
        outerR = roomW + 32, outerB = roomH + 32, innerL = -16,
        innerT = -16, innerR = roomW + 16, innerB = roomH + 16;
    addStrip(t0, left, top, right - left, Math.max(0, Math.min(bottom, outerT) - top));
    addStrip(t0, left, Math.max(top, outerB), right - left, Math.max(0, bottom - Math.max(top, outerB)));
    addStrip(t0, left, Math.max(top, outerT), Math.max(0, Math.min(right, outerL) - left), Math.max(0, Math.min(bottom, outerB) - Math.max(top, outerT)));
    addStrip(t0, Math.max(left, outerR), Math.max(top, outerT), Math.max(0, right - Math.max(left, outerR)), Math.max(0, Math.min(bottom, outerB) - Math.max(top, outerT)));
    addStrip(t1, outerL, outerT, outerR - outerL, innerT - outerT);
    addStrip(t1, outerL, innerB, outerR - outerL, outerB - innerB);
    addStrip(t1, outerL, innerT, innerL - outerL, innerB - innerT);
    addStrip(t1, innerR, innerT, outerR - innerR, innerB - innerT);
    addStrip(t2, innerL, innerT, innerR - innerL, -innerT);
    addStrip(t2, innerL, 0, innerR - innerL, 16);
    addStrip(t2, innerL, roomH, innerR - innerL, 16);
    addStrip(t2, innerL, 0, -innerL, roomH);
    addStrip(t2, roomW, 0, 16, roomH);
    return true;
  }

  function drawAnimatedPixi(root, room, ts, tsName, camX, camY, S, now, v) {
    if (reduced) return;
    var gfx = NEU.gfx, pixi = gfx.pixi, p = palette(tsName, ts);
    var x0 = Math.max(0, Math.floor(camX / T)), y0 = Math.max(0, Math.floor(camY / T));
    var x1 = Math.min(room.w - 1, Math.ceil((camX + v.w) / T)), y1 = Math.min(room.h - 1, Math.ceil((camY + v.h) / T));
    var t = now / 1000, g = null;
    for (var y = y0; y <= y1; y++) {
      var r = room.grid[y];
      for (var x = x0; x <= x1; x++) {
        if (r[x] !== 'i') continue;
        var ph = ((t * 0.6 + (x + y) * 0.17) % 1.6);
        if (ph > 1) continue;
        if (!g) { g = acquirePixi(root, 'Graphics'); }
        var gx = (ph * 18) | 0;
        g.rect(Math.round((x * T + gx - camX) * S), Math.round((y * T + 2 - camY) * S), S, (T - 4) * S);
      }
    }
    if (g) g.fill({ color: p.iceHi, alpha: 0.35 });
  }

  function stampPixi(root, rows, pal, cx, cy, s, opts) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var h = rows.length, w = rows[0].length;
    var flip = opts && opts.flip, dy = (opts && opts.dy) || 0, sq = opts && opts.squash;
    var x0 = Math.round(cx - w * s / 2), y0 = Math.round(cy - h * s) + dy * s;
    if (!sq && s >= 1 && s === (s | 0)) {
      var spr = spriteFor(rows, pal, !!flip);
      if (spr) {
        var tex = pxTexture(gfx, 'engine/spr/', spr);
        var sp = acquirePixi(root, 'Sprite');
        sp.texture = tex;
        sp.position.set(x0, y0);
        sp.width = w * s; sp.height = h * s;
        return;
      }
    }
    var g = acquirePixi(root, 'Graphics');
    for (var r = 0; r < h; r++) {
      var row = rows[r];
      for (var c = 0; c < w; c++) {
        var ch = row[flip ? w - 1 - c : c];
        if (ch === '.' || !pal[ch]) continue;
        g.rect(x0 + c * s, y0 + r * s + (sq && r < h - 3 ? s : 0), s, s).fill(pal[ch]);
      }
    }
  }

  function shadowPixi(root, cx, cy, wWorld, s, alpha) {
    var pixi = NEU.gfx.pixi;
    var w = Math.max(2, Math.round(wWorld)), h = Math.max(1, Math.round(wWorld / 4));
    var a = alpha === undefined ? 0.38 : alpha;
    var g = acquirePixi(root, 'Graphics');
    for (var i = 0; i < h; i++) {
      var k = 1 - Math.abs((i + 0.5) / h * 2 - 1) * 0.5;
      var ww = Math.round(w * k);
      g.rect(Math.round(cx - ww * s / 2), Math.round(cy - (h - i) * s + s * 0.5), ww * s, s);
    }
    g.fill({ color: 0x000000, alpha: a });
  }

  function drawPlayerPixi(root, sx, sy, face, walked, moving, s, now, extra) {
    var act = extra && extra.act;
    if (act === 'drink') {
      stampPixi(root, playerRows(face, 0, false), PAL, sx, sy, s, { flip: face === 'right' });
      var p = extra.actP || 0;
      if (p < 0.8) {
        var side = face === 'left' ? -1 : 1;
        var raised = p >= 0.35;
        stampPixi(root, FLASK_ROWS, FLASK_PAL, sx + side * (raised ? 3 : 6) * s, sy - (raised ? 9 : 6) * s, s, {});
      }
      return;
    }
    if (act === 'crouch') { stampPixi(root, CROUCH, PAL, sx, sy, s, { flip: face === 'right' }); return; }
    if (extra && extra.sit) {
      stampPixi(root, SIT, PAL, sx, sy, s, { flip: face === 'right', squash: extra.settle && !reduced });
      return;
    }
    var phase = walkPhase(walked, moving);
    var blink = !moving && !reduced && ((now || 0) % 3600) < 130;
    stampPixi(root, playerRows(face, phase, blink), PAL, sx, sy, s,
      { flip: face === 'right', dy: 0, squash: extra && extra.settle && !reduced });
  }


  /* ── the cat ───────────────────────────────────────────────────────
     A follower, not a room prop: engine owns its position, this owns
     its sprite. Side view when travelling sideways (head faces the
     way of travel), front view up/down, back view heading up. Legs
     advance on distance walked, like the player; idle blinks. */
  var CAT_PAL = { k: '#17131F', b: '#3A3542', B: '#575066', w: '#E8E0C8', e: '#FFB84A', p: '#E88AA0' };
  var CAT_SIDE_HEAD = [
    '.k...k..........',
    'kpk.kpk....k....',
    'kbbbbbk...kbk...',
    'keebbbbk...kbk..',
    'kbbbbbbbk..kbk..',
    '.bBBBBBBk..kk...',
    '.wBBBBBBk.......',
    '..BBBBBBk.......'];
  var CAT_FRONT_HEAD = [
    '.k....k.....',
    'kpk..kpk....',
    'kbbbbbbbk...',
    'kbeebbeebk..',
    'kbbbppbbbk..',
    '.bBBBBBBbk..',
    '.bBwwwwBbk..',
    '.bBwwwwBbk.k',
    '..BBBBBBb.k.'];
  var CAT_LEGS_IDLE = ['..k..k..k..k....', '..k..k..k..k....'];
  var CAT_LEGS_A = ['...k..k...k..k..', '..k....k..k...k.'];
  var CAT_LEGS_B = ['..k..k..k..k....', '...k..k...k..k..'];
  var CAT_FRONT_LEGS_IDLE = ['..k..k..k...'];
  var CAT_FRONT_LEGS_A = ['...k..k..k..'];
  var CAT_FRONT_LEGS_B = ['..k...k..k..'];
  var CAT_FRONT_BACK = CAT_FRONT_HEAD.map(function (r) { return r.replace(/e/g, 'b').replace(/p/g, 'B'); });
  var CAT_FRONT_BLINK = CAT_FRONT_HEAD.map(function (r) { return r.replace(/e/g, 'b'); });
  function catRows(face, walked, moving, now) {
    var phase = walkPhase(walked, moving);
    var legs = phase === 1 ? CAT_LEGS_A : phase === 3 ? CAT_LEGS_B : CAT_LEGS_IDLE;
    var flegs = phase === 1 ? CAT_FRONT_LEGS_A : phase === 3 ? CAT_FRONT_LEGS_B : CAT_FRONT_LEGS_IDLE;
    if (face === 'left' || face === 'right') return { rows: CAT_SIDE_HEAD.concat(legs), flip: face === 'right' };
    var blink = !moving && !reduced && ((now || 0) % 3600) < 130;
    var head = face === 'up' ? CAT_FRONT_BACK : blink ? CAT_FRONT_BLINK : CAT_FRONT_HEAD;
    return { rows: head.concat(flegs), flip: false };
  }
  function drawCat(ctx, sx, sy, face, walked, moving, s, now) {
    var c = catRows(face, walked, moving, now);
    stamp(ctx, c.rows, CAT_PAL, sx, sy, s, { flip: c.flip });
  }
  function drawCatPixi(root, sx, sy, face, walked, moving, s, now) {
    var c = catRows(face, walked, moving, now);
    stampPixi(root, c.rows, CAT_PAL, sx, sy, s, { flip: c.flip });
  }

  function drawPropPixi(root, name, tint, cx, cy, s, now, seed, flip) {
    var pr = PROPS[name] || PROPS.figure;
    var bob = (LIVING[name] && !reduced) ? ((((now || 0) + seed * 700) % 1400) < 700 ? 0 : -1) : 0;
    var pk = name + '|' + (tint || ''), pal = palMemo[pk] || (palMemo[pk] = tintPal(pr.pal, tint));
    stampPixi(root, pr.rows, pal, cx, cy, s * (pr.scale || 1), { dy: bob, flip: !!flip });
    return pr;
  }

  /* Pooled glow sprites by light index: the engine rebuilds its world
     container every frame but salvages pooled sprites out of it before
     destroying it (see engine.ts draw), so a glow costs a retexture and
     a transform, not a new Sprite per light per frame. */
  var glowPool = [];
  function glowPixi(root, x, y, r, col, a, idx) {
    if (r <= 0 || litOn()) return;
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var qr = Math.max(2, Math.round(r / 2) * 2), qa = Math.max(0.02, Math.round(a * 50) / 50);
    var key = col + '|' + qr + '|' + qa, sp = glowSprites[key];
    if (!sp) {
      if (glowCount > 200) { glowSprites = {}; glowCount = 0; }
      var D = qr * 2, cv = mkCanvas(D, D), c = cv.getContext && cv.getContext('2d');
      if (!c) return;
      var gr = c.createRadialGradient(qr, qr, 0, qr, qr, qr);
      gr.addColorStop(0, rgba(col, qa));
      gr.addColorStop(0.5, rgba(col, qa * 0.5));
      gr.addColorStop(0.51, rgba(col, qa * 0.25));
      gr.addColorStop(1, rgba(col, 0));
      c.fillStyle = gr; c.fillRect(0, 0, D, D);
      glowCount++;
      sp = glowSprites[key] = { cv: cv, D: D };
    }
    var tex = pxTexture(gfx, 'engine/glow/', sp.cv);
    var sprite = null;
    if (idx != null) { sprite = glowPool[idx]; if (sprite && sprite.destroyed) sprite = null; }
    if (!sprite) {
      sprite = new pixi.Sprite(tex);
      if (idx != null) glowPool[idx] = sprite;
    } else sprite.texture = tex;
    sprite.__glowPooled = true;
    if (idx != null) sprite.__glowIdx = idx;
    sprite.position.set(Math.round(x - r), Math.round(y - r));
    sprite.width = Math.round(r * 2);
    sprite.height = Math.round(r * 2);
    sprite.blendMode = 'add';
    root.addChild(sprite);
  }

  /* The lamp's additive pool, banded 1 / .5 / .25 at r*0.7 and dithered like the cut, on the
     same lightmap grid (so the two rings share centres). Pooled by light index like glowPixi. */
  function glowBandPixi(root, cx, cy, rLm, col, a, idx, qx, qy) {
    if (rLm <= 0) return;
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var qr = Math.max(1, Math.round(rLm * 2) / 2), qa = Math.max(0.02, Math.round(a * 50) / 50);
    var half = Math.ceil(qr) + 1, px = (cx + qx - half) & 3, py = (cy + qy - half) & 3;
    var sp = bandDisc(qr, GLOW_FR, GLOW_A.map(function (v) { return v * qa; }), col, px, py);
    if (!sp) return;
    var tex = pxTexture(gfx, 'engine/glow/', sp.cv);
    var sprite = glowPool[idx];
    if (sprite && sprite.destroyed) sprite = null;
    if (!sprite) sprite = glowPool[idx] = new pixi.Sprite(tex); else sprite.texture = tex;
    sprite.__glowPooled = true; sprite.__glowIdx = idx;
    sprite.scale.set(LQ, LQ);
    sprite.position.set((cx - half) * LQ, (cy - half) * LQ);
    sprite.blendMode = 'add';
    root.addChild(sprite);
  }

  function drawLightPixi(root, w, h, ambient, night, lights, camX, camY, S) {
    if (ambient >= 0.999 && !lights.length) return;
    var g = lightCanvas(w, h);
    if (!g) return;
    var W = lcv.width, H = lcv.height;
    var lk = lightKeyOf(w, h, ambient, night, lights, camX, camY, S);
    var dirty = false;
    if (lk.key !== lightKey) {
      lightKey = lk.key;
      dirty = true;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, W, H);
      g.fillStyle = rgba(night, Math.max(0, Math.min(1, 1 - ambient)));
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-out';
      g.imageSmoothingEnabled = false;
      var i, L;
      for (i = 0; i < lights.length; i++) {
        L = lights[i];
        cutLight(g, Math.round(L.x * lk.k) - lk.qx, Math.round(L.y * lk.k) - lk.qy, L.r * lk.k, L.a, lk.qx, lk.qy);
      }
      g.globalCompositeOperation = 'source-over';
    }
    var gfx = NEU.gfx, pixi = gfx.pixi, justCreated = false;
    var tex = gfx.texture('engine/light/' + W + 'x' + H, function () { justCreated = true; return lcv; });
    if (dirty && !justCreated) tex.source.update();
    tex.source.scaleMode = 'nearest';
    var sp = acquirePixi(root, 'Sprite');
    sp.texture = tex;
    sp.scale.set(LQ, LQ);
    for (var li = 0; li < lights.length; li++) {
      var LL = lights[li];
      if (!LL.col || !LL.glow) continue;
      glowBandPixi(root, Math.round(LL.x * lk.k) - lk.qx, Math.round(LL.y * lk.k) - lk.qy, LL.r * lk.k * 0.7, LL.col, LL.glow, li, lk.qx, lk.qy);
    }
  }

  function weatherDrawPixi(root, camX, camY, S, w, h) {
    if (!wKind || reduced || wAlpha <= 0) return;
    var pixi = NEU.gfx.pixi, i, p, x, y, rainAny = false;
    var g = acquirePixi(root, 'Graphics'), addG = null;
    if (wAlpha < 1) g.alpha = wAlpha;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      x = Math.round((p.x - camX) * S); y = Math.round((p.y - camY) * S);
      if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
      if (wKind === 'woods') {
        if (p.k) {
          g.rect(x, y, S * 2, S).fill((i & 1) ? '#5E7A3A' : '#8A6A2E');
        } else {
          var a = 0.45 + 0.55 * Math.max(0, Math.sin(p.t * 2.2 + i));
          if (!addG) { addG = acquirePixi(root, 'Graphics'); addG.blendMode = 'add'; if (wAlpha < 1) addG.alpha = wAlpha; }
          addG.rect(x - S, y - S, S * 3, S * 3).fill({ color: 0xD8F27A, alpha: a * 0.35 });
          addG.rect(x, y, S, S).fill({ color: 0xD8F27A, alpha: a });
        }
      } else if (wKind === 'dust') {
        g.rect(x, y, S, S).fill({ color: 0xE8DCC8, alpha: 0.18 + 0.18 * Math.sin(p.t * 1.3 + i) });
      } else if (wKind === 'heat') {
        g.rect(x, y, S, S).fill({ color: (i & 1) ? 0xFFE2A0 : 0xE0A458, alpha: 0.2 + 0.15 * Math.sin(p.t * 1.1 + i) });
      } else if (wKind === 'steam') {
        g.rect(x, y, S * 2, S).rect(x + S, y - S, S * 2, S).fill({ color: 0xBFD3FF, alpha: Math.sin(Math.min(1, p.life / p.max) * Math.PI) * 0.2 });
      } else if (wKind === 'drizzle' || wKind === 'storm') {
        var L = p.len, runX = 0, runTop = 0, runN = 0;
        for (var s2 = 0; s2 < L; s2++) {
          var bx = x - Math.round(p.vx / p.vy * s2 * S);
          if (runN && bx === runX) { runN++; continue; }
          if (runN) g.rect(runX, y - (runTop + runN - 1) * S, S, runN * S);
          runX = bx; runTop = s2; runN = 1;
        }
        if (runN) g.rect(runX, y - (runTop + runN - 1) * S, S, runN * S);
        rainAny = true;
      } else if (wKind === 'sparkle') {
        var k = Math.sin((p.life / 1.4) * Math.PI);
        g.rect(x, y - S, S, S * 3).rect(x - S, y, S * 3, S).fill({ color: 0xE8DAFF, alpha: k * 0.8 });
      }
    }
    if (rainAny) g.fill({ color: 0x9FB8FF, alpha: wKind === 'storm' ? 0.42 : 0.3 });
    if (flash > 0) g.rect(0, 0, w, h).fill({ color: 0xDDE6FF, alpha: flash * 0.32 });
  }

  /* ── the lit frame ───────────────────────────────────────────────────
     One row per tileset for js/render/light.ts. amb = what the air gives (colour x strength), cap = how much of it a
     wall top keeps, key = sun / moon / window light with its direction (towards the source), len = how far walls throw
     its shadow (0: no shadows, it only models the relief), wallH = px of wall face above the floor line, wet = floor
     reflections, gainL = lamp strength, reach = lamp radius factor. */
  var LIT0: any = { amb: [0.34, 0.33, 0.44], cap: 0.55, key: [0.10, 0.10, 0.16], dir: [-0.6, -0.8], len: 0, cloud: 0, wallH: 28, wet: 0, relief: 1,
    expo: 1.7, fog: [0.3, 0.3, 0.4], fogA: 0, shade: [0.03, 0.02, 0.07], shadeA: 0.5, hi: [1, 0.98, 0.94], sat: 1.12, bloom: 1, haze: 0.012, contrast: 0.35,
    gainL: 1.9, reach: 1.7 };
  function lit(o) { var r: any = {}, k; for (k in LIT0) r[k] = LIT0[k]; for (k in o) r[k] = o[k]; return r; }
  var LIT: any = {
    woods:  lit({ gainL: 1.4, amb: [0.24, 0.34, 0.44], key: [0.42, 0.52, 0.72], dir: [-0.55, -0.83], len: 26, cloud: 0.75, fog: [0.42, 0.56, 0.66], fogA: 0.34, shade: [0.01, 0.05, 0.09], wallH: 0, cap: 1 }),
    castle: lit({ amb: [0.62, 0.52, 0.84], key: [0.26, 0.22, 0.36], expo: 2.3, gainL: 2.0, reach: 2.1, shade: [0.05, 0.02, 0.09], fog: [0.45, 0.36, 0.55], fogA: 0.10 }),
    city:   lit({ amb: [0.42, 0.47, 0.68], key: [0.22, 0.27, 0.42], expo: 2, len: 18, wet: 0.8, shade: [0.02, 0.04, 0.10], fog: [0.40, 0.46, 0.60], fogA: 0.14 }),
    home:   lit({ amb: [0.42, 0.40, 0.56], key: [0.14, 0.14, 0.20] }),
    dad:    lit({ amb: [0.30, 0.26, 0.28] }),
    prize:  lit({ amb: [0.36, 0.24, 0.46], shade: [0.06, 0.01, 0.10] }),
    storm:  lit({ amb: [0.28, 0.34, 0.54], key: [0.26, 0.32, 0.50], len: 22, cloud: 0.6, wet: 1, wallH: 0, cap: 1, shade: [0.01, 0.03, 0.09], fog: [0.40, 0.48, 0.64], fogA: 0.22 }),
    savanna: lit({ amb: [0.44, 0.32, 0.46], key: [1.05, 0.62, 0.34], dir: [-0.92, -0.38], len: 40, cloud: 0.35, wallH: 0, cap: 1, shade: [0.10, 0.03, 0.12], hi: [1.04, 0.96, 0.84], fog: [0.95, 0.62, 0.42], fogA: 0.12 }),
    exo:    lit({ amb: [0.30, 0.38, 0.46], key: [0.10, 0.14, 0.18], shade: [0.01, 0.05, 0.08], fog: [0.40, 0.55, 0.62], fogA: 0.12 })
  };
  LIT.yard = lit({ amb: [0.90, 0.82, 1.12], key: [0.20, 0.22, 0.38], dir: [-0.55, -0.83], len: 0, cloud: 0.4, wallH: 0, cap: 1, shade: [0.04, 0.02, 0.09], fog: [0.42, 0.38, 0.60], fogA: 0.10 });
  LIT.wex_woods = LIT.woods; LIT.wex_city = LIT.city; LIT.wex_savanna = LIT.savanna; LIT.wex_lab = LIT.exo;
  function litOn() { return !!(NEU.gfx && NEU.gfx.light && !NEU.lowEnd); }
  var litOcc: any = { room: null, grid: null }, litMix: any = {};
  function lin(col, warm) { var c = hex2rgb(col || warm || '#FFE2A0'); return [Math.pow(c[0] / 255, 1.7), Math.pow(c[1] / 255, 1.7), Math.pow(c[2] / 255, 1.7)]; }
  function litCfg(name, from, k) {
    var a = LIT[name] || LIT0, b = from ? LIT[from] || LIT0 : null;
    if (!b || k >= 1) return a;
    for (var f in a) litMix[f] = typeof a[f] === 'number' ? b[f] + (a[f] - b[f]) * k : a[f].map(function (v, i) { return b[f][i] + (v - b[f][i]) * k; });
    return litMix;
  }
  var litGradeFilters = typeof WeakMap === 'function' ? new WeakMap() : null;
  function relGradeMatrix(g, g0, out) {
    var M1 = gradeMatrix(g), M0 = gradeMatrix(g0);
    var m00 = M0[0], m01 = M0[1], m02 = M0[2], b00 = M0[4];
    var m10 = M0[5], m11 = M0[6], m12 = M0[7], b01 = M0[9];
    var m20 = M0[10], m21 = M0[11], m22 = M0[12], b02 = M0[14];
    var c00 = m11 * m22 - m12 * m21, c01 = m02 * m21 - m01 * m22, c02 = m01 * m12 - m02 * m11;
    var c10 = m12 * m20 - m10 * m22, c11 = m00 * m22 - m02 * m20, c12 = m02 * m10 - m00 * m12;
    var c20 = m10 * m21 - m11 * m20, c21 = m01 * m20 - m00 * m21, c22 = m00 * m11 - m01 * m10;
    var det = m00 * c00 + m01 * c10 + m02 * c20;
    if (Math.abs(det) < 1e-5) { for (var k = 0; k < 20; k++) out[k] = M1[k]; return out; }
    var inv = [c00 / det, c01 / det, c02 / det, c10 / det, c11 / det, c12 / det, c20 / det, c21 / det, c22 / det];
    var A1 = [M1[0], M1[1], M1[2], M1[5], M1[6], M1[7], M1[10], M1[11], M1[12]], B1 = [M1[4], M1[9], M1[14]];
    for (var i = 0; i < 20; i++) out[i] = 0;
    for (var r = 0; r < 3; r++) {
      var r0 = A1[r * 3] * inv[0] + A1[r * 3 + 1] * inv[3] + A1[r * 3 + 2] * inv[6];
      var r1 = A1[r * 3] * inv[1] + A1[r * 3 + 1] * inv[4] + A1[r * 3 + 2] * inv[7];
      var r2 = A1[r * 3] * inv[2] + A1[r * 3 + 1] * inv[5] + A1[r * 3 + 2] * inv[8];
      out[r * 5] = r0; out[r * 5 + 1] = r1; out[r * 5 + 2] = r2;
      out[r * 5 + 4] = B1[r] - (r0 * b00 + r1 * b01 + r2 * b02);
    }
    out[18] = 1;
    return out;
  }
  function rgb01(hex) { var c = hex2rgb(hex); return [c[0] / 255, c[1] / 255, c[2] / 255]; }
  /* art = the container that holds everything the light falls on; o = { zone, from, fade, room, solid, lights, figures, dark, w, h, S, ox, oy, now } */
  function drawLit(art, o) {
    /* a generated room is lit as the wider land painted round it: everything moves by its margin */
    var cfg = litCfg(o.zone, o.from, o.fade), room = o.room.wide || o.room, g = room.grid, P = (room.pad || 0) * 16, W = room.w || (g[0] || '').length, H = room.h || g.length, x, y, i;
    var zz: any = ZONES[o.zone], s0 = SHIPPED_ZONES[o.zone], r0 = s0 && (s0.ramp || (o.zone === 'dad' && SHIPPED_ZONES.home.ramp));
    var rampChanged = !!(zz && zz.ramp && r0 && !sameRamp(zz.ramp, r0));
    var lightChanged = !!(zz && s0 && (zz.ambient !== s0.ambient || String(zz.night).toLowerCase() !== String(s0.night).toLowerCase() || !!zz.moon !== s0.moon || rampChanged));
    if (lightChanged) {
      var lc: any = {}; for (var lf in cfg) lc[lf] = cfg[lf];
      if (zz.ambient !== s0.ambient) {
        var ka = s0.ambient > 0 ? zz.ambient / s0.ambient : 1 + zz.ambient;
        lc.amb = [lc.amb[0] * ka, lc.amb[1] * ka, lc.amb[2] * ka];
      }
      if (String(zz.night).toLowerCase() !== String(s0.night).toLowerCase()) {
        var nc = hex2rgb(zz.night);
        lc.shade = [nc[0] / 255 * 0.45, nc[1] / 255 * 0.45, nc[2] / 255 * 0.45];
        lc.shadeA = Math.max(lc.shadeA, 0.72);
      }
      if (!!zz.moon !== s0.moon) {
        if (zz.moon) { lc.key = [0.40, 0.48, 0.70]; lc.dir = [-0.55, -0.83]; lc.len = 24; lc.cloud = 0.65; }
        else { lc.key = [0, 0, 0]; lc.len = 0; lc.cloud = 0; }
      }
      if (rampChanged) { lc.zRamp0 = r0.map(rgb01); lc.zRamp = zz.ramp.map(rgb01); }
      cfg = lc;
    }
    if (litOcc.room !== room || litOcc.grid !== g) {
      var data = new Uint8Array(W * H * 4), occ = room.occlude || o.occlude || o.solid, row, ch;
      for (y = 0; y < H; y++) for (row = g[y] || '', x = 0; x < W; x++) {
        ch = x < row.length ? row[x] : '#'; i = (y * W + x) * 4;
        data[i] = occ.indexOf(ch) >= 0 ? 255 : 0; data[i + 1] = ch === ',' ? 255 : 0; data[i + 3] = 255;
      }
      litOcc = { room: room, grid: g, w: W, h: H, data: data, key: data };
    }
    function wall(tx, ty) { return tx < 0 || ty < 0 || tx >= W || ty >= H || litOcc.data[(ty * W + tx) * 4] > 0; }
    var warm = zone(o.zone).warm, vw = o.w / o.S, vh = o.h / o.S, ox = o.ox + P * o.S, oy = o.oy + P * o.S, mx = ox / o.S + vw / 2, my = oy / o.S + vh / 2, list = [], L, lx, ly;
    for (i = 0; i < o.lights.length; i++) {
      L = o.lights[i]; lx = L.x + P; ly = L.y + P;
      var r = L.r * cfg.reach, tx = Math.floor(lx / 16), s = 0;
      if (Math.abs(lx - mx) > vw / 2 + r || Math.abs(ly - my) > vh / 2 + r) continue;
      while (s < 48 && wall(tx, Math.floor((ly + s) / 16))) s += 8;
      list.push({ x: lx, y: ly, r: r, p: (L.a == null ? 1 : L.a) * cfg.gainL, c: lin(L.col, L.player ? '#CFC4E8' : warm), s: s >= 48 ? 0 : s, d: Math.abs(lx - mx) + Math.abs(ly - my) });
    }
    if (P) for (i = 0; i < o.figures.length; i++) { o.figures[i].x += P; o.figures[i].y += P; }
    if (list.length > NEU.gfx.light.LMAX) list.sort(function (a, b) { return a.d - b.d; });
    if (o.dark) {
      cfg = litCfg(o.zone, null, 1); var dk: any = {}; for (var f in cfg) dk[f] = cfg[f];
      dk.amb = [0.035, 0.035, 0.055]; dk.key = [0, 0, 0]; dk.fogA = 0;
      if (rampChanged) { dk.zRamp0 = r0.map(rgb01); dk.zRamp = zz.ramp.map(rgb01); }
      cfg = dk;
    }
    /* a room's `air()` thins everything that is not a lamp: the long hall as its lamps go out, the summoning hall */
    var air = room.air ? room.air() : 1;
    if (air !== 1 || room.wallH) {
      var ac: any = {}; for (var af in cfg) ac[af] = cfg[af];
      ac.amb = cfg.amb.map(function (v) { return v * air; }); ac.key = cfg.key.map(function (v) { return v * air; }); ac.fogA = cfg.fogA * air;
      if (room.wallH) ac.wallH = room.wallH;   /* a tall front: the light climbs all of it */
      cfg = ac;
    }
    var fl = NEU.gfx.light.paint({ w: o.w, h: o.h, scale: o.S, ox: ox, oy: oy, time: reduced ? 0 : (o.now / 1000) % 3600, occ: litOcc, lights: list, figures: o.figures, cfg: cfg });
    if (!litArea) litArea = new NEU.gfx.pixi.Rectangle();
    litArea.x = -32; litArea.y = -32; litArea.width = o.lw + 64; litArea.height = o.lh + 64;
    art.filterArea = litArea;
    if (zz && s0 && zz.grade && !sameGrade(zz.grade, s0.grade) && litGradeFilters && NEU.gfx.pixi && NEU.gfx.pixi.ColorMatrixFilter) {
      var gk = pixiPoolRootOf(art), gf = litGradeFilters.get(gk);
      if (!gf) { gf = new NEU.gfx.pixi.ColorMatrixFilter(); gf.resolution = 'inherit'; litGradeFilters.set(gk, gf); }
      var gm = gf.__neuMat || (gf.__neuMat = new Array(20));
      relGradeMatrix(zz.grade, s0.grade, gm);
      gf.matrix = gm;
      if (gf.resources && gf.resources.colorMatrixUniforms && gf.resources.colorMatrixUniforms.update) gf.resources.colorMatrixUniforms.update();
      art.filters = [fl, gf];
    } else art.filters = [fl];
  }
  var litArea: any = null;

  function invalidate(zoneName?) {
    if (zoneName) { delete palCache[zoneName]; delete gradeMats[zoneName]; delete skyStarKeys[zoneName]; }
    else { palCache = {}; gradeMats = Object.create(null); skyStarKeys = Object.create(null); }
    if (gradeFilters && typeof WeakMap === 'function') gradeFilters = new WeakMap();
    if (litGradeFilters && typeof WeakMap === 'function') litGradeFilters = new WeakMap();
    for (var sk in surroundTiles) if (!zoneName || sk.indexOf(zoneName + ':') === 0) delete surroundTiles[sk];
    surroundPatterns = [];
    lightKey = ''; discs = {}; discCount = 0; discPx = 0; glowSprites = {}; glowCount = 0; glowPool.length = 0;
    if (pixiFrameTexCache) pixiFrameTexCache.clear();
    if (NEU.roomArt && NEU.roomArt.forget) NEU.roomArt.forget();
    if (NEU.gfx && NEU.gfx.release) {
      NEU.gfx.release('engine/surround');
      NEU.gfx.release(zoneName ? 'engine/sky/stars/' + zoneName : 'engine/sky/stars');
      NEU.gfx.release('engine/glow');
    }
    var E = NEU.engine;
    if (E && E.running) {
      if (E.rebuild) E.rebuild();
      var rm = E.api && E.api.room, ez = E.zone && E.zone();
      if (rm && rm.weather === undefined && ez) weatherReset(zone(ez).weather, rm);
    }
    var P = NEU.plat;
    if (P && P.running && P.running() && P.dropChunks) P.dropChunks();
  }

  function drawPromptPixi(root, cx, cy, s, t) {
    var pixi = NEU.gfx.pixi;
    var u = Math.max(2, Math.round(s * 0.75));
    var bob = reduced ? 0 : Math.round(Math.sin(t * 5) * u * 0.6);
    var w = 9 * u, h = 9 * u, x = Math.round(cx - w / 2), y = Math.round(cy - h) + bob;
    var g = acquirePixi(root, 'Graphics');
    g.rect(x - u, y, w + 2 * u, h).rect(x, y - u, w, h + 2 * u).fill(OUT);
    g.rect(x, y, w, h - u).fill('#EDE7DE');
    g.rect(x, y + h - 2 * u, w, u).fill('#B8B0C8');
    var rebound = NEU.keys && NEU.keys.get('z') !== 'z';
    if (!rebound) {
      for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++)
        if (GLYPH_Z[r][c] === '1') g.rect(x + (3 + c) * u, y + (1 + r) * u, u, u);
      g.fill(OUT);
    }
    g.rect(x + 3 * u, y + h, 3 * u, u).fill(OUT);
    g.rect(x + 4 * u, y + h - u, u, u).fill('#EDE7DE');
    if (rebound) {
      var label = acquirePixi(root, 'Text');
      label.text = NEU.keys.label('z').toUpperCase();
      if (label.style) {
        label.style.fontFamily = '"Pixelify Sans",sans-serif';
        label.style.fontSize = 16; label.style.fontWeight = 'normal'; label.style.fontStyle = 'normal';
        label.style.fill = OUT; label.style.stroke = { color: 'transparent', width: 0 };
      }
      label.anchor.set(0.5, 0.5);
      label.position.set(Math.round(x + w / 2), Math.round(y + h / 2 - u));
    }
  }

  function drawIrisPixi(root, w, h, cx, cy, k) {
    if (k <= 0) return;
    var pixi = NEU.gfx.pixi;
    var g = acquirePixi(root, 'Graphics');
    if (k >= 1) { g.rect(0, 0, w, h).fill(0x050507); return; }
    var R = Math.sqrt(w * w + h * h);
    var steps = 10, r = Math.round((1 - k) * steps) / steps * R;
    if (r <= 0) g.rect(0, 0, w, h).fill(0x050507);
    else g.rect(0, 0, w, h).fill(0x050507).circle(cx, cy, r).cut();
  }

  NEU.engineLook = {
    zone: zone, zones: ZONES, shippedZones: SHIPPED_ZONES, invalidate: invalidate, palette: palette, material: material, bakeRoom: bakeRoom,
    bakeChunk: bakeChunk, chunkCanvas: chunkCanvas, paintChunkCols: paintChunkCols, CHUNK: CHUNK,
    ALLOC_CAP: ALLOC_CAP, allocStats: allocStats, mkCanvas: mkCanvas,
    drawAnimated: drawAnimated, drawAnimatedPixi: drawAnimatedPixi,
    stamp: stamp, stampPixi: stampPixi, shadow: shadow, shadowPixi: shadowPixi,
    surround: surround, surroundPixi: surroundPixi, surroundTiles: surroundTiles,
    /* the hero's pixels as one value; setting it redraws them everywhere drawPlayer is used (the developer menu's hero tab) */
    get hero() { return { PAL: PAL, BODY: BODY, BLINK: BLINK, LEGS: LEGS, SIT: SIT, CROUCH: CROUCH }; },
    set hero(v) { PAL = v.PAL; BODY = v.BODY; BLINK = v.BLINK; LEGS = v.LEGS; SIT = v.SIT; CROUCH = v.CROUCH; rowsMemo = {}; },
    drawPlayer: drawPlayer, drawPlayerPixi: drawPlayerPixi,
    drawCat: drawCat, drawCatPixi: drawCatPixi,
    playerRows: function (f, p, b) { return playerRows(f, p, b).slice(); }, walkPhase: walkPhase,
    lookFor: lookFor, drawProp: drawProp, drawPropPixi: drawPropPixi, propWidth: propWidth, props: PROPS, living: LIVING,
    bandOf: bandOf, lampHue: lampHue, drawLight: drawLight, drawLightPixi: drawLightPixi, litOn: litOn, drawLit: drawLit, LIT: LIT, litRow: lit, lin: lin, skyMoon: skyMoonTex, skyNebula: skyNebulaTex, glow: glow, glowPixi: glowPixi,
    weatherReset: weatherReset, weatherFadeTo: weatherFadeTo, weatherStep: weatherStep, weatherDraw: weatherDraw, weatherDrawPixi: weatherDrawPixi,
    get weather() { return { kind: wKind, count: parts.length, flash: flash, alpha: wAlpha }; },
    drawPrompt: drawPrompt, drawPromptPixi: drawPromptPixi, drawIris: drawIris, drawIrisPixi: drawIrisPixi,
    pixiContext: pixiContext, pxTexture: pxTexture,
    acquirePixi: acquirePixi, resetPixiPool: resetPixiPool, grade: grade, ramp: ramp, sky: sky, skyStars: skyStars, skyOff: false, skyDrawn: null,
    relight: relight, mix: mix, shade: shade, rgba: rgba, hash: hash,
    get reduced() { return reduced; },
    /* tests flip this to exercise the reduced-motion path */
    setReduced: function (on) { reduced = !!on; }
  };
})();
