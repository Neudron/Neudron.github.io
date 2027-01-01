/* look-mountain.js — the storm rooms behind the T staircase (h3_trip, and the props of h1_storm) and the mountain climb.
   Everything still is painted once into pixel buffers and blitted; only water, cloth, rain and lamps are live. */
(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  var T = 16;

  /* ── pixel buffers ───────────────────────────────────────────────── */
  function hash(x, y, s?) {
    var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vn(x, y, n, s) {
    var i = Math.floor(x / n), j = Math.floor(y / n), f = x / n - i, k = y / n - j;
    f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k);
    return (hash(i, j, s) * (1 - f) + hash(i + 1, j, s) * f) * (1 - k) + (hash(i, j + 1, s) * (1 - f) + hash(i + 1, j + 1, s) * f) * k;
  }
  var packed: any = {};
  function K(c) {
    var v = packed[c];
    if (v === undefined) { var n = parseInt(c.slice(1), 16); v = packed[c] = (0xFF000000 | (n & 255) << 16 | (n & 0xFF00) | n >> 16) >>> 0; }
    return v;
  }
  /* seven stops become thirteen: a slab moves by half steps, its edges by whole ones */
  function ramp(list) {
    var out = [], i, k;
    for (i = 0; i < list.length; i++) {
      if (i) {
        for (var s = '#', a = parseInt(list[i - 1].slice(1), 16), b = parseInt(list[i].slice(1), 16), sh = 16; sh >= 0; sh -= 8) {
          k = (((a >> sh) & 255) + ((b >> sh) & 255)) >> 1; s += (k < 16 ? '0' : '') + k.toString(16);
        }
        out.push(s);
      }
      out.push(list[i]);
    }
    return out;
  }
  function tone(r, i) { return r[i < 0 ? 0 : i >= r.length ? r.length - 1 : i | 0]; }
  function mkCanvas(w, h) { var c: any = document.createElement('canvas'); c.width = w; c.height = h; c.__neuStatic = true; return c; }
  function buf(w, h, ox, oy) {
    var d = new Uint32Array(w * h), b: any = { w: w, h: h, ox: ox, oy: oy, d: d, clip: null };
    b.P = function (x, y, c) { var X = x + ox, Y = y + oy; if (X >= 0 && Y >= 0 && X < w && Y < h && (!b.clip || b.clip(x, y))) d[Y * w + X] = K(c); };
    b.R = function (x, y, ww, hh, c) {
      x |= 0; y |= 0; ww |= 0; hh |= 0;
      var v = K(c), x0 = Math.max(0, x + ox), x1 = Math.min(w, x + ox + ww), y1 = Math.min(h, y + oy + hh), Y, X;
      for (Y = Math.max(0, y + oy); Y < y1; Y++) for (X = x0; X < x1; X++) if (!b.clip || b.clip(X - ox, Y - oy)) d[Y * w + X] = v;
    };
    b.at = function (x, y) { x += ox; y += oy; return x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]; };
    /* contact shade: painted px only, pulled towards violet */
    b.dim = function (x, y, ww, hh, k) {
      for (var Y = y; Y < y + hh; Y++) for (var X = x; X < x + ww; X++) {
        var v = b.at(X, Y); if (!v || (b.clip && !b.clip(X, Y))) continue;
        d[(Y + oy) * w + X + ox] = (0xFF000000 | Math.round((v >> 16 & 255) * (k + (1 - k) * 0.3)) << 16 | Math.round((v >> 8 & 255) * k) << 8 | Math.round((v & 255) * (k + (1 - k) * 0.12))) >>> 0;
      }
    };
    b.each = function (x, y, ww, hh, fn) {
      for (var Y = y; Y < y + hh; Y++) for (var X = x; X < x + ww; X++) { var c = fn(X, Y); if (c) b.P(X, Y, c); }
    };
    b.canvas = function () {
      var cv = mkCanvas(w, h), g = cv.getContext && cv.getContext('2d');
      if (g && g.createImageData && g.putImageData) {
        var im = g.createImageData(w, h);
        if (im && im.data && im.data.buffer) { new Uint32Array(im.data.buffer, im.data.byteOffset || 0, w * h).set(d); g.putImageData(im, 0, 0); }
      }
      return cv;
    };
    return b;
  }
  function line(b, x0, y0, x1, y1, c, th?) {
    var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), i;
    for (i = 0; i <= n; i++) b.R(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), th || 1, th || 1, c);
  }
  /* a drum lit from the left: r = ramp, i = its middle step, fl = px between two flutes (0 = smooth) */
  function drum(b, cx, y, h, hw, r, i, fl?) {
    for (var x = -hw; x < hw; x++) {
      var u = (x + 0.5) / hw, k = u < -0.86 ? 0 : u < -0.62 ? 2 : u < -0.2 ? 3 : u < 0.2 ? 1 : u < 0.6 ? -1 : u < 0.86 ? -3 : -4;
      if (fl && (x + hw) % fl === 0 && Math.abs(u) < 0.86) k -= 2;
      b.R(cx + x, y, 1, h, tone(r, i + k));
    }
  }
  /* a crack walks from x, y; its lower lip catches light */
  function crack(b, x, y, n, dx, dy, s, dark, lip) {
    for (var i = 0; i < n; i++) {
      b.P(x | 0, y | 0, dark); if (hash(i, s, 3) < 0.45) b.P((x + 1) | 0, (y + 1) | 0, lip);
      x += dx + (hash(i, s, 1) - 0.5) * 1.5; y += dy + (hash(i, s, 2) - 0.5) * 1.5;
      if (n > 14 && i === (n >> 1)) crack(b, x, y, n >> 2, dy + 0.3, -dx + 0.3, s + 7, dark, lip);
    }
  }
  var MOSS = ramp(['#1C3030', '#2C4A40', '#44684C', '#66885A', '#92A870']);
  function moss(b, x, y, n, s, lift?) {
    for (var i = 0; i < n; i++) {
      var X = Math.round(x + (hash(i, s, 4) - 0.5) * n * 1.7), Y = Math.round(y + (hash(i, s, 5) - 0.5) * n * 0.8), w = 2 + (hash(i, s, 6) * 4 | 0), k = (lift || 0) + (hash(i, s, 8) * 3 | 0);
      b.R(X, Y, w, 2, tone(MOSS, 2 + k)); b.R(X, Y - 1, w - 1, 1, tone(MOSS, 4 + k));
    }
  }
  /* one dressed stone: lit top and left lip, worn patches, knocked corners */
  function slab(b, x, y, w, h, r, i, s, rough?) {
    var n, k, px, py, pw, area = w * h;
    b.R(x, y, w, h, tone(r, i));
    for (n = 0; n < area / 90; n++) {
      px = x + 2 + (hash(n, s, 11) * (w - 9) | 0); py = y + 2 + (hash(n, s, 12) * (h - 6) | 0); pw = 3 + (hash(n, s, 13) * Math.min(10, w - 6) | 0); k = hash(n, s, 14) < 0.5 ? 1 : -1;
      if (w < 12 || h < 9) break;
      b.R(px, py, Math.min(pw, x + w - 2 - px), 2, tone(r, i + k)); b.R(px + 1, py + 2, Math.min(pw - 2, x + w - 3 - px), 1, tone(r, i + k));
    }
    b.R(x, y, w, 1, tone(r, i + 2)); b.R(x, y, 1, h, tone(r, i + 1));
    b.R(x, y + h - 1, w, 1, tone(r, i - 2)); b.R(x + w - 1, y, 1, h, tone(r, i - 2));
    if (hash(1, s, 15) < 0.6) b.R(x + 2, y + 1, Math.min(w - 4, 3 + (hash(2, s, 15) * w * 0.5 | 0)), 1, tone(r, i + 2));
    k = tone(r, 1);
    if (hash(3, s, 15) < 0.5) { b.R(x, y, 2, 1, k); b.P(x, y + 1, k); }
    if (hash(4, s, 15) < 0.5) { b.R(x + w - 2, y, 2, 1, k); b.P(x + w - 1, y + 1, k); }
    if (hash(5, s, 15) < 0.5) { b.R(x + w - 3, y + h - 1, 3, 1, k); b.P(x + w - 1, y + h - 2, k); }
    if (rough && w > 14 && hash(6, s, 15) < rough) crack(b, x + 3 + hash(7, s, 15) * (w - 8), y, 5 + (hash(8, s, 15) * (h + 4) | 0), 0.35, 0.75, s, tone(r, i - 4), tone(r, i + 2));
  }

  /* ══ the storm rooms ═════════════════════════════════════════════════
     look-prize.ts owns the entity kinds (prizefloor, prizeprop) and asks NEU.stormLook for what stands in these rooms. */
  function calm() { return !!(NEU.engineLook && NEU.engineLook.reduced); }
  var STONE = ramp(['#1D1B2C', '#2E2E44', '#444660', '#5C627A', '#778094', '#9AA3B2', '#C6CCD2']);
  var PALE = ramp(['#221D2C', '#363042', '#4E485C', '#686274', '#847E8A', '#A6A0A2', '#CCC6C0']);
  var ROCK = ramp(['#15152A', '#23243E', '#343856', '#484E6A', '#626A84', '#868EA2', '#B2B8C2']);
  var WAT = ramp(['#131A32', '#1B2844', '#263C56', '#38546C', '#547488', '#829EAA', '#BECED2']);
  var CLD = ramp(['#17162A', '#23233C', '#33344E', '#474A64', '#62667E', '#868A9C', '#B0B2BC']);
  var IRON = ramp(['#12121C', '#20222E', '#343846', '#4C5260', '#6C7480', '#98A0A6']);
  var RUST = ramp(['#2A1620', '#4C2828', '#744234', '#9C6444', '#C08C60']);
  var MX = 160, MY = 48;                     /* px painted round the room */

  /* px to the nearest walkable cell (3-4 chamfer), over the buffer */
  function reach(room, w, h, ox, oy) {
    var d = new Int16Array(w * h), x, y, i, v, c;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      c = (room.grid[(y - oy) >> 4] || '').charAt((x - ox) >> 4);
      d[y * w + x] = c && c !== '#' ? 0 : 999;
    }
    for (y = 1; y < h; y++) for (x = 1; x < w - 1; x++) { i = y * w + x; v = Math.min(d[i], d[i - 1] + 3, d[i - w] + 3, d[i - w - 1] + 4, d[i - w + 1] + 4); d[i] = v; }
    for (y = h - 2; y >= 0; y--) for (x = w - 2; x > 0; x--) { i = y * w + x; v = Math.min(d[i], d[i + 1] + 3, d[i + w] + 3, d[i + w + 1] + 4, d[i + w - 1] + 4); d[i] = v; }
    return function (x, y) { x += ox; y += oy; return x < 0 || y < 0 || x >= w || y >= h ? 333 : d[y * w + x] / 3; };
  }

  /* a bank of cumulus: heaped rounds along a line, lit from the upper left; body = its deepest step */
  function bank(b, x0, x1, y, amp, body, s, depth, loop?, pal?) {
    var top = new Float32Array(x1 - x0), edge = new Int8Array(x1 - x0), x, i, n = (x1 - x0) / 13 | 0, k, u;
    top.fill(1e4);
    for (i = 0; i < n; i++) {
      var r = amp * (0.35 + hash(i, s, 1) * 0.75), cx = hash(i, s, 2) * (x1 - x0), cy = y + (1 - vn(cx + s * 91, 0, 74, s)) * amp * 1.1 + r * 0.4, rw = r * (loop || 1);
      for (var X = Math.ceil(cx - rw); X < cx + rw; X++) {
        x = loop ? (X + (x1 - x0) * 2) % (x1 - x0) : X; if (x < 0 || x >= x1 - x0) continue;
        u = (X - cx) / rw; k = cy - Math.sqrt(1 - u * u) * r;
        if (k < top[x]) { top[x] = k; edge[x] = u < -0.15 ? 2 : u < 0.45 ? 1 : 0; }
      }
    }
    for (x = 0; x < x1 - x0; x++) {
      var t = Math.min(top[x], y + amp * 0.9) | 0, e = edge[x];
      for (i = 0; i < depth; i++) {
        var f = i + (vn(x + x0, t + i, 9, s) * 7 | 0);
        b.P(x + x0, t + i, tone(pal || CLD, body + (i < 1 + (e > 1 ? 1 : 0) ? 3 + e : f < 7 + e * 2 ? 2 + (e > 1 ? 1 : 0) : f < 15 ? 1 : f < 30 ? 0 : -1)));
      }
    }
  }
  /* a far peak: lit left planes, blue right planes, snow hanging from the crest */
  function peak(b, cx, ty, by, hw, r, i, s, snow) {
    for (var x = -hw; x <= hw; x++) {
      var u = Math.abs(x) / hw, t = ty + (by - ty) * Math.pow(u, 0.86) + (vn(x, 0, 7, s) - 0.5) * 11 + (vn(x, 9, 3, s) - 0.5) * 4;
      for (var y = Math.max(t | 0, -MY); y < by; y++) {
        var rib = x + (vn(0, y, 11, s) - 0.5) * 16 + (y - ty) * 0.16 * (hash((x + hw) / 13 | 0, 1, s) - 0.5), lit = rib < 0, f = vn(x + y * 0.5, y * 0.35, 8, s + 3);
        var k = lit ? (f < 0.42 ? 2 : 1) : (f < 0.3 ? 0 : -1);
        if (snow && y - t < snow * (0.5 + f) * (1 - u * 0.7)) k = lit ? 6 : 3;
        b.P(cx + x, y, tone(r, i + k));
      }
    }
  }

  /* buttresses with a lit and a shaded flank; tilted beds step across them, never in one line */
  function rock(x, d, s) {
    var w = x + (vn(x * 0.4, d, 21, s) - 0.5) * 22 + d * 0.12, i = Math.floor(w / 19), u = w / 19 - i, wide = 0.3 + hash(i, 3, s) * 0.35, k;
    k = u < 0.07 ? 3 : u < wide ? 1 : u < wide + 0.09 ? -1 : u > 0.94 ? -4 : -2;
    var q = (d + (u < wide ? u * 9 : (1 - u) * 7) + hash(i, 1, s) * 40 + vn(x, d, 9, s) * 5) / 21, n = Math.floor(q), into = (q - n) * 21, deep = 2 + hash(n, i, s) * 7;
    if (hash(n, i, s + 1) < 0.72) { if (into < 1.4) return k + 3; if (into < 1.4 + deep) return k + 1; if (into > 19) return k - 2; }
    if (vn(x * 1.6 + d * 0.7, d * 0.5 - x * 0.4, 7, s + 4) > 0.8) return k - 1;
    return k;
  }

  /* the cliff under every south edge of a mask, down to len px */
  function cliff(b, m, x0, x1, y0, y1, len, s) {
    for (var x = x0; x < x1; x++) {
      var on = false, from = 0;
      for (var y = y0; y < y1; y++) {
        if (m(x, y)) { on = true; from = y + 1; continue; }
        if (!on) continue;
        var d = y - from, L = len * (0.55 + vn(x, from * 0.1, 17, s) * 0.7);
        if (d > L) continue;
        var k = 5 + rock(x, d, s) - (d > L * 0.45 ? 1 : 0) - (d > L * 0.75 ? 1 : 0);
        if (d < 2) k = 2; else if (d > L - 3) k = 1;
        b.P(x, y, tone(ROCK, k));
      }
    }
  }

  /* half relief on the gate: a fluted pier from y0 to y1 */
  function pier(b, x, y0, y1) {
    drum(b, x, y0, y1 - y0, 8, PALE, 6, 4);
    b.R(x - 10, y1 - 6, 20, 2, tone(PALE, 9)); b.R(x - 10, y1 - 4, 20, 4, tone(PALE, 5)); b.R(x - 10, y1 - 1, 20, 1, tone(PALE, 2)); b.R(x + 9, y1 - 6, 1, 6, tone(PALE, 3));
    b.R(x - 9, y0, 18, 2, tone(PALE, 9)); b.R(x - 9, y0 + 2, 18, 2, tone(PALE, 5)); b.R(x - 9, y0 + 4, 18, 1, tone(PALE, 2));
  }

  function lum(v) { return ((v & 255) * 0.3 + (v >> 8 & 255) * 0.59 + (v >> 16 & 255) * 0.11) / 255; }

  function put(g, cv, o, S, x, y) { g.drawImage(cv, o.x + x * S, o.y + y * S, cv.width * S, cv.height * S); }
  /* ── things that stand in the rain; (0, 0) is the foot ──────────── */
  var PROP: any = {};
  function thing(w, h, ay, light, fn, anim?) {
    return { w: w, h: h, ax: w >> 1, ay: ay, light: light, anim: anim, paint: function (_R, e, g) { var b = buf(w, h, w >> 1, ay); fn(b, e.k || 0, e); g.drawImage(b.canvas(), 0, 0); } };
  }
  function shoe(b, hw) { b.R(-hw, 0, hw * 2, 2, tone(STONE, 0)); b.R(-hw + 2, 2, hw * 2 - 4, 1, tone(STONE, 1)); }

  PROP.menhir = thing(34, 62, 56, { r: 26, col: '#58A8E8', glow: 0.12, a: 0.6 }, function (b, k) {
    var f = k ? -1 : 1;
    shoe(b, 13);
    /* one rough stone: a lit plane, a front plane and a dark flank that lean together */
    b.each(-15, -54, 30, 55, function (x, y) {
      var u = x * f, h = -y / 54, l = -11 + h * 5 + (vn(0, y, 6, k + 1) - 0.5) * 3, r = 10 - h * 3 + (vn(9, y, 7, k + 2) - 0.5) * 3, top = -53 + (u + 5) * (u + 5) * 0.12 + (u > 2 ? (u - 2) * 1.6 : 0);
      if (u < l || u > r || y < top) return null;
      var ridge = -5 + h * 5 + (vn(4, y, 9, 3) - 0.5) * 3, flank = 6 - h * 2, q = 6 + (vn(x, y, 5, k + 5) * 3 | 0);
      if (u < l + 1.4) q = f > 0 ? 10 : 4; else if (u < ridge) q += f > 0 ? 2 : -2; else if (u > flank) q -= f > 0 ? 4 : -1;
      if (y < top + 1.6) q = 11; else if (u > r - 1.2) q = f > 0 ? 1 : 9;
      if (hash(0, (y + x * 0.4) / 9 | 0, k + 4) < 0.35 && Math.abs((y + x * 0.4) % 9) < 1) q -= 3;
      return tone(ROCK, q);
    });
    crack(b, 3 * f, -20, 14, 0.2, 1, 5 + k, tone(ROCK, 1), tone(ROCK, 9));
    /* the rune: cut deep, cold light at the bottom of the cut */
    (k ? [[-3, -40, 6, 2], [-3, -40, 2, 9], [-3, -33, 6, 2], [2, -33, 2, 9], [-3, -26, 6, 2]] : [[-1, -42, 2, 18], [-5, -38, 4, 2], [-5, -38, 2, 6], [1, -34, 4, 2], [4, -34, 2, 6]]).forEach(function (r) {
      b.R(r[0] - 1, r[1] - 1, r[2] + 1, r[3] + 1, tone(ROCK, 0)); b.R(r[0], r[1] + r[3], r[2], 1, tone(ROCK, 10));
    });
    (k ? [[-3, -40, 6, 2], [-3, -40, 2, 9], [-3, -33, 6, 2], [2, -33, 2, 9], [-3, -26, 6, 2]] : [[-1, -42, 2, 18], [-5, -38, 4, 2], [-5, -38, 2, 6], [1, -34, 4, 2], [4, -34, 2, 6]]).forEach(function (r) { b.R(r[0], r[1], r[2], r[3], '#46C4E6'); b.R(r[0], r[1], r[2], 1, '#1E86B4'); });
    moss(b, -7 * f, -2, 7, k + 9); moss(b, 6 * f, -10, 4, k + 19, -1); moss(b, 0, -50, 3, k + 3);
  });
  PROP.stormlamp = thing(30, 58, 53, { r: 96, col: '#FF7418', glow: 0.28, flicker: true }, function (b, k) {
    shoe(b, 9);
    /* a stone foot, an iron stem with a collar, a hexagonal cage */
    slab(b, -9, -7, 18, 7, PALE, 5, k + 3); slab(b, -7, -12, 14, 6, PALE, 7, k + 5);
    b.R(-2, -26, 4, 15, tone(IRON, 4)); b.R(-2, -26, 1, 15, tone(IRON, 8)); b.R(1, -26, 1, 15, tone(IRON, 1)); b.R(-3, -19, 6, 2, tone(IRON, 7)); b.R(-3, -17, 6, 1, tone(IRON, 1));
    b.R(-7, -28, 14, 2, tone(IRON, 7)); b.R(-6, -26, 12, 1, tone(IRON, 1));
    b.R(-6, -42, 12, 14, '#B4501C'); b.R(-5, -41, 10, 12, '#E88428'); b.R(-3, -39, 6, 10, '#FFB840'); b.R(-2, -36, 4, 7, '#FFE07A');
    [-7, -3, 2, 6].forEach(function (x, i) { b.R(x, -43, 1, 15, tone(IRON, i === 0 ? 7 : 2)); }); b.R(-7, -36, 14, 1, tone(IRON, 2));
    b.R(-9, -45, 18, 2, tone(IRON, 8)); b.R(-9, -43, 18, 1, tone(IRON, 1)); b.R(-7, -47, 14, 2, tone(IRON, 5)); b.R(-5, -49, 10, 2, tone(IRON, 6)); b.R(-3, -51, 6, 2, tone(IRON, 7)); b.R(-1, -53, 2, 2, tone(IRON, 9));
    b.R(-9, -42, 1, 3, tone(IRON, 6)); b.R(8, -42, 1, 3, tone(IRON, 4)); moss(b, 5, -5, 3, k + 2);
  }, function (g, sx, sy, S, now, e) {
    var f = calm() ? 0 : (now / 130 + (e.k || 0) * 2 | 0) % 4;
    g.fillStyle = '#FFE07A'; g.fillRect(sx - S, sy - (37 + (f & 1)) * S, 2 * S, (6 + (f & 1)) * S); g.fillStyle = '#FFC24A'; g.fillRect(sx + (f === 2 ? 1 : f === 3 ? -2 : -1) * S, sy - 40 * S, S, 2 * S);
  });

  PROP.rubble = thing(32, 20, 15, null, function (b, k, e) {
    b.R(-13, 1, 26, 2, tone(STONE, 1));
    /* half a drum and what broke off it */
    drum(b, -2, -11, 11, 9, PALE, 6, 4); b.R(-10, -13, 16, 2, tone(PALE, 9)); b.R(-8, -14, 12, 1, tone(PALE, 10)); b.R(-5, -13, 7, 1, tone(PALE, 6)); b.R(-11, -1, 18, 1, tone(PALE, 1));
    slab(b, 6, -6, 8, 7, STONE, 7, 5); slab(b, -14, -4, 7, 5, STONE, 7, 7); slab(b, 1, -3, 6, 4, PALE, 7, 8);
    moss(b, -9, 0, 4, 4);
    if (e.secret) { b.R(8, -4, 1, 4, '#46C4E6'); b.R(9, -4, 2, 1, '#46C4E6'); b.R(11, -3, 1, 2, '#1E86B4'); }
  });

  PROP.rod = thing(24, 74, 69, { r: 26, col: '#7CA8FF', glow: 0.14 }, function (b) {
    shoe(b, 9); slab(b, -8, -6, 16, 7, STONE, 6, 2); slab(b, -6, -10, 12, 5, STONE, 7, 3);
    b.R(-1, -62, 3, 53, tone(IRON, 4)); b.R(-1, -62, 1, 53, tone(IRON, 8)); b.R(1, -62, 1, 53, tone(IRON, 1));
    for (var y = -56; y < -12; y += 9) { b.R(-3, y, 7, 2, tone(RUST, 4)); b.R(-3, y, 5, 1, tone(RUST, 7)); b.R(-3, y + 2, 7, 1, tone(RUST, 0)); }
    b.R(-6, -61, 13, 1, tone(IRON, 7)); b.R(-6, -65, 1, 4, tone(IRON, 7)); b.R(6, -65, 1, 4, tone(IRON, 5)); b.R(0, -68, 1, 6, tone(IRON, 9)); b.R(-7, -63, 1, 2, tone(IRON, 9)); b.R(7, -63, 1, 2, tone(IRON, 9));
    /* the earthing chain */
    for (y = 0; y < 9; y++) b.R(2 + (y >> 1), -30 + y * 3, 2, 2, tone(IRON, y & 1 ? 3 : 7));
  }, function (g, sx, sy, S, now) {
    var t = calm() ? 0 : now % 2600; if (!t || t > 340) return;
    g.fillStyle = '#8CC8FF'; var f = t / 85 | 0, x = [2, -3, 3, -2][f];
    g.fillRect(sx + S, sy - 70 * S, S, 2 * S); g.fillRect(sx + x * S, sy - (66 - f * 4) * S, 2 * S, S); g.fillRect(sx + (x > 0 ? x + 2 : x - 1) * S, sy - (67 - f * 4) * S, S, 2 * S);
  });

  /* the colonnade: k 0 whole, 1 stump, 2 broken with ivy, 3 split by lightning */
  PROP.stormpillar = thing(38, 88, 83, null, function (b, k) {
    var H = [76, 26, 50, 66][k], y, n, i;
    shoe(b, 15);
    slab(b, -15, -6, 30, 7, PALE, 5, k + 1); slab(b, -13, -11, 26, 6, PALE, 7, k + 2);
    for (y = -11, n = 0; y > -H + 8; n++) {
      var h = Math.min(15 + (hash(n, k, 2) * 4 | 0), y + H - (k ? 0 : 8)); if (h < 4) break;
      y -= h; drum(b, (hash(n, k, 3) * 2 | 0) - (n & 1), y, h, 10, PALE, 6, 5); b.R(-10, y + h - 1, 20, 1, tone(PALE, 1)); b.R(-9, y, 14, 1, tone(PALE, 9));
    }
    if (k === 0) {
      b.R(-12, y, 24, 2, tone(PALE, 9)); b.R(-12, y + 2, 24, 2, tone(PALE, 5)); b.R(-12, y + 4, 24, 1, tone(PALE, 1));
      slab(b, -14, y - 5, 28, 5, PALE, 7, 9); b.R(-14, y - 6, 28, 1, tone(PALE, 11));
    } else {
      /* a snapped top: steps bitten out of the last drum */
      for (i = -11; i < 11; i++) { n = (hash((i + 20) >> 2, k, 7) * 9 | 0) + (i > 3 ? 4 : 0); for (var q = 0; q < n; q++) b.d[(y + q + b.oy) * b.w + i + b.ox] = 0; if (b.at(i, y + n)) { b.P(i, y + n, tone(PALE, 11)); b.P(i, y + n + 1, tone(PALE, 8)); } }
    }
    if (k === 1) { drum(b, 8, -13, 13, 8, PALE, 5, 4); b.R(1, -15, 14, 2, tone(PALE, 9)); b.R(3, -16, 10, 1, tone(PALE, 10)); b.R(1, -1, 15, 1, tone(PALE, 1)); }
    if (k === 2) for (i = 0; i < 9; i++) moss(b, -7 + (hash(i, 1, 3) * 8 | 0), -4 - i * 5, 4, i + 60);
    if (k === 3) { for (y = -62, i = 0; y < -14; y += 3, i++) { n = -4 + (hash(i, 1, 4) * 6 | 0) - (i >> 2); b.R(n, y, 2, 4, tone(PALE, 1)); b.R(n + 2, y + 1, 1, 3, tone(PALE, 8)); } }
    crack(b, -5, -H + 18, 18, 0.2, 1, k + 3, tone(PALE, 1), tone(PALE, 10));
    moss(b, -10, -5, 5, k + 30); moss(b, 9, -1, 4, k + 31);
  });
  /* ══ the service panel by the machines ══ */
  var TIL = ramp(['#17222A', '#243640', '#365058', '#4E6C6E', '#6C8A86', '#94ACA0', '#C4D0BC']);
  var CON = ramp(['#1E1C26', '#302E38', '#46444C', '#605E62', '#7E7C7A', '#A09C92', '#C8C2B0']);
  var OXB = ramp(['#24121C', '#40202A', '#62323A', '#84484A', '#A8685E', '#C89480', '#E4C0A4']);
  var YEL = ramp(['#2C2020', '#54402A', '#7C6234', '#A08440', '#BEA254', '#D2BC78', '#E4D8A8']);
  PROP.hpanel = thing(24, 40, 36, { r: 40, col: '#5BDBE8', glow: 0.14 }, function (b, k, e) {
    shoe(b, 8); b.R(-6, -3, 12, 3, tone(IRON, 4)); b.R(-6, -3, 12, 1, tone(IRON, 8)); b.R(-2, -14, 4, 11, tone(IRON, 4)); b.R(-2, -14, 1, 11, tone(IRON, 8)); b.R(1, -14, 1, 11, tone(IRON, 1));
    b.R(-9, -33, 18, 19, tone(IRON, 2)); b.R(-8, -32, 16, 17, tone(TIL, 6)); b.R(-8, -32, 16, 1, tone(TIL, 10)); b.R(-8, -32, 1, 17, tone(TIL, 9)); b.R(7, -31, 1, 16, tone(TIL, 3)); b.R(-8, -16, 16, 1, tone(TIL, 2)); b.R(-10, -34, 20, 2, tone(IRON, 7)); b.R(-10, -34, 20, 1, tone(IRON, 10));
    b.R(-6, -29, 12, 6, '#101C24'); [-5, -1, 3].forEach(function (x) { b.R(x, -26, 2, 1, '#46DCE8'); });
    b.R(-6, -21, 3, 3, tone(OXB, 7)); b.R(-6, -21, 3, 1, tone(OXB, 10)); b.R(-1, -21, 2, 3, tone(IRON, 2)); b.R(3, -21, 3, 1, tone(IRON, 2)); b.R(3, -19, 3, 1, tone(IRON, 2));
    if (e.secret) { b.R(-6, -17, 1, 2, tone(PALE, 11)); b.R(-3, -17, 1, 2, tone(PALE, 11)); b.R(-1, -17, 1, 2, tone(PALE, 11)); } else b.R(4, -17, 3, 1, tone(RUST, 6));
  }, function (g, sx, sy, S, now, e) {
    if (((calm() ? 0 : now) + (e.secret ? 900 : 0)) % 1800 < 900) return;
    g.fillStyle = '#101C24'; g.fillRect(sx - 5 * S, sy - 26 * S, 10 * S, S);
  });
  /* ══ h3_trip: a ring of giants round one pot ══ */
  var VIO = ramp(['#1A1030', '#2A1A4C', '#40306E', '#5A488E', '#7864AC', '#A08CCC', '#CEBCE8']);
  var TEA = ramp(['#0E2234', '#163A4C', '#205A66', '#30807C', '#54A492', '#8CC8AC', '#C8E8CC']);
  var SOI = ramp(['#241226', '#3A2036', '#563448', '#74505A', '#947270', '#B89A8C', '#DCC8B0']);
  var MAG = ramp(['#2C0C34', '#501450', '#822468', '#B23C80', '#D8649A', '#EE9CBA', '#F8D0DA']);
  var AMB = ramp(['#301428', '#582434', '#8A3E3C', '#B8643E', '#D89050', '#ECBC7C', '#F6E0B4']);
  var BON = ramp(['#2A2040', '#463860', '#6A5A80', '#90809C', '#B4A6B4', '#D4C8C8', '#ECE4DC']);
  /* one mushroom: gills, stem, cap; fy = foot line, lean = px its cap hangs to one side, dk = steps darker */
  function shroom(b, cx, fy, h, hw, ch, r, s, dk, lean, spot) {
    var x, y, u, k, sw = Math.max(3, hw * 0.3), by = fy - h + ch, hx = cx + lean, i, spots = [];
    for (x = -hw + 1; x < hw; x++) { u = x / hw; k = Math.round(ch * 0.34 * Math.sqrt(1 - u * u)); b.R(hx + x, by, 1, k, tone(r, 2 + (((x + 99) % 4) ? 0 : 2) - dk)); b.P(hx + x, by + k - 1, tone(r, 1 - dk)); }
    for (y = by + (ch * 0.12 | 0); y <= fy; y++) {
      var t = (y - by) / (fy - by), half = sw * (0.7 + 0.75 * t * t * t), off = Math.round(cx + lean * (1 - t) * (1 - t));
      for (x = -Math.round(half); x < Math.round(half); x++) { u = (x + 0.5) / half; k = u < -0.75 ? 8 : u < -0.2 ? 9 : u < 0.35 ? 7 : u < 0.75 ? 5 : 3; if (y - by < ch * 0.5) k -= 3; if (vn(x * 1.8, y * 0.5, 8, s) > 0.66) k -= 1; if (t > 0.93) k -= 2; b.P(off + x, y, tone(BON, k - dk)); }
    }
    if (h > 44) { y = by + (fy - by) * 0.3 | 0; k = Math.round(cx + lean * 0.49); for (x = -Math.round(sw) - 1; x <= sw + 1; x++) { u = x / (sw + 2); i = y + Math.round((1 - u * u) * 4) + ((x + 40) % 3 ? 0 : 1); b.R(k + x, i - 4, 1, 4, tone(BON, (u < -0.5 ? 8 : u < 0.1 ? 10 : u < 0.6 ? 7 : 5) - dk)); b.P(k + x, i, tone(BON, 3 - dk)); } }
    for (i = 0; i < 3 + hw / 7; i++) spots.push((hash(i, s, 1) - 0.5) * 1.7, 0.16 + hash(i, s, 2) * 0.72, (0.09 + hash(i, s, 3) * 0.13) * hw);
    for (x = -hw; x <= hw; x++) {
      u = x / hw; var top = ch * Math.pow(Math.max(0, 1 - u * u), 0.52) * (1 + (vn(x, 0, 9, s) - 0.5) * 0.08), low = Math.round(2 * (1 - u * u));
      for (y = Math.round(by - top); y <= by + low; y++) {
        var v = (by - y) / ch, d = v * 0.95 - u * 0.62; k = d > 1.0 ? 10 : d > 0.72 ? 9 : d > 0.4 ? 7 : d > 0.08 ? 6 : d > -0.25 ? 4 : 3;
        if (y >= by + low - 1) k = 1; else if (y >= by + low - 3) k += 2; if (y < by - top + 1.2) k = Math.min(12, k + 2);
        for (i = 0; i < spots.length; i += 3) { var sx = x - spots[i] * hw * Math.sqrt(1 - spots[i + 1] * spots[i + 1] * 0.8), sy = (y - by + spots[i + 1] * ch) * 1.35, q = sx * sx + sy * sy, R = spots[i + 2] * spots[i + 2]; if (q < R && y < by - 1) { if (spot && q < R * 0.4) { b.P(hx + x, y, spot); k = -99; } else k = (sx + sy < 0 ? 12 : 9) - (u > 0.5 ? 2 : 0); break; } }
        if (k > -99) b.P(hx + x, y, tone(r, k - dk));
      }
    }
  }
  function sprig(b, x, y, r, s) { for (var i = -2; i <= 2; i++) { var n = 3 + (hash(i, s, 4) * 5 | 0); line(b, x + i * 2, y, x + i * 3, y - n, tone(r, 4 + (i + 2 & 3)), 1); b.P(x + i * 3, y - n, tone(r, 10)); } }

  var H3: any = null, NY = 104, EYES = [[44, 22], [172, 14], [257, 16], [92, 14], [298, 22]];
  function bakeH3(room) {
    var W = room.w * 16, H = room.h * 16, w = W + MX * 2, h = H + NY * 2, b = buf(w, h, MX, NY), i, x, dist = reach(room, w, h, MX, NY), caps = [MAG, TEA, VIO, AMB, MAG, VIO];
    b.each(-MX, -NY, w, h, function (x, y) { var n = vn(x, y * 0.5, 34, 5); return tone(VIO, n > 0.6 ? 2 : n > 0.4 ? 1 : 0); });
    /* two ranks of far giants, then the near ones with their feet on the clearing's rim */
    for (i = 0; i < 30; i++) shroom(b, -MX + i * 24 + (hash(i, 1, 6) * 12 | 0), 12 + (hash(i, 2, 6) * 12 | 0), 40 + (hash(i, 3, 6) * 62 | 0), 15 + (hash(i, 4, 6) * 14 | 0), 12 + (hash(i, 5, 6) * 9 | 0), caps[(hash(i, 6, 6) * 6) | 0], i, 5, 0, null);
    for (i = 0; i < 17; i++) shroom(b, -MX + 8 + i * 42 + (hash(i, 1, 7) * 14 | 0), 24 + (hash(i, 2, 7) * 8 | 0), 30 + (hash(i, 3, 7) * 34 | 0), 17 + (hash(i, 4, 7) * 12 | 0), 14 + (hash(i, 5, 7) * 8 | 0), caps[(hash(i, 6, 7) * 6) | 0], i + 40, 3, 0, null);
    function mask(x, y) { return dist(x, y) <= 3 + vn(x, y, 9, 8) * 9; }
    b.clip = mask;
    function soil(x, y) { var dx = (x - 152) / 74, dy = (y - 86) / 46, n = (vn(x, y, 13, 10) - 0.5) * 0.34, p = x > 152 ? Math.abs(y - 90 + Math.sin(x / 26) * 5) / 19 : 9; return Math.min(dx * dx + dy * dy, p * p) + n; }
    /* moss grows in rings that never quite close */
    b.each(-MX, -NY, w, h, function (x, y) {
      if (!mask(x, y)) return null;
      var dx = x - 152, dy = (y - 86) * 1.45, r = Math.sqrt(dx * dx + dy * dy), so = soil(x, y), q, n, f, k, R;
      if (so < 1) {
        q = r / 15 - Math.atan2(dy, dx) / 6.2832 + vn(x, y, 24, 11) * 0.5; f = q - Math.floor(q); k = 6 + (vn(x, y, 10, 12) > 0.6 ? 1 : 0) + (f < 0.12 ? -2 : f < 0.24 ? 1 : 0); if (so > 0.9) k = dy < 0 ? 3 : 8;
        return tone(SOI, k);
      }
      q = (r + vn(x, y, 30, 13) * 46 + vn(x, y, 9, 14) * 6) / 17; n = Math.floor(q); f = q - n; R = vn(x, y, 58, 15) + hash(n, 1, 16) * 0.3 > 0.68 ? TEA : VIO;
      k = 5 + (hash(n, 2, 16) * 2 | 0) + (vn(x, y, 7, 17) > 0.66 ? 1 : 0); k += f < 0.09 ? -2 : f < 0.2 ? 2 : 0; if (so < 1.12) k -= 2;
      return tone(R, k);
    });
    /* tufts, pebbles, buttons and roots in the moss */
    for (i = 0; i < 190; i++) {
      x = 20 + (hash(i, 1, 18) * (W - 40) | 0); var y = 40 + (hash(i, 2, 18) * (H - 60) | 0), so = soil(x, y), R = vn(x, y, 58, 15) > 0.55 ? TEA : VIO, near = Math.min(x, W - x, y - 24, H - y);
      if (so < 0.95) { if (hash(i, 3, 18) < 0.4) { b.R(x, y + 2, 5, 1, tone(SOI, 2)); b.R(x, y, 4, 2, tone(BON, 7)); b.R(x, y, 3, 1, tone(BON, 10)); } }
      else if (so < 1.5 || near < 34 || hash(i, 4, 18) < 0.16) { if (hash(i, 5, 18) < 0.8) sprig(b, x, y, R, i); else shroom(b, x, y, 9 + (i % 5), 4 + (i % 3), 4, caps[i % 6], i, 0, 0, null); }
    }
    for (i = 0; i < 9; i++) { var X = [30, 66, 118, 186, 240, 296, 20, 330, 90][i], Y = i > 5 ? 120 : 34, n = 0, a = i > 6 ? 2.6 : 0.6 + hash(i, 1, 19) * 1.8; for (; n < 34; n++) { X += Math.cos(a) * 1.4; Y += Math.sin(a) * 0.8; a += (hash(n, i, 20) - 0.5) * 0.9; k = n < 14 ? 3 : 2; b.R(X, Y, k, k, tone(BON, 3)); b.R(X, Y, k, 1, tone(BON, 6)); b.R(X, Y + k, k, 1, tone(VIO, 1)); } var k; }
    b.clip = null;
    /* the near ring: behind, beside, and the backs of those in front */
    [[-4, 38, 54, 28, 22, MAG, 6], [44, 35, 38, 20, 15, TEA, 0], [92, 33, 78, 30, 23, VIO, 4], [126, 35, 34, 17, 13, AMB, 0], [172, 32, 50, 25, 19, MAG, -3], [214, 35, 36, 21, 15, TEA, 3], [258, 34, 66, 31, 24, AMB, -4], [298, 35, 42, 20, 16, VIO, 0], [340, 38, 56, 28, 22, MAG, -6]].forEach(function (m: any, i) { shroom(b, m[0], m[1], m[2], m[3], m[4], m[5], i + 80, 1, m[6], i % 3 ? null : '#FF62C8'); });
    [[-26, 84, 60, 26, 18, TEA], [-60, 100, 84, 30, 24, MAG], [378, 74, 54, 24, 16, VIO], [416, 96, 86, 32, 24, TEA], [-16, 134, 58, 22, 16, VIO], [-52, 166, 74, 30, 20, AMB], [368, 142, 60, 22, 16, AMB], [408, 168, 78, 32, 22, MAG], [-20, 186, 50, 24, 16, MAG], [374, 192, 54, 24, 17, TEA]].forEach(function (m: any, i) { shroom(b, m[0], m[1], m[2], m[3], m[4], m[5], i + 100, 2, 0, i % 3 ? null : '#46D8E0'); });
    for (i = 0; i < 24; i++) shroom(b, -MX + i * 29, 236, 46 + (hash(i, 3, 23) * 8 | 0), 17, 13, caps[(i * 7 + 1) % 6], i + 150, 5, 0, null);
    for (i = 0; i < 17; i++) shroom(b, -MX + 10 + i * 41 + (hash(i, 1, 21) * 14 | 0), 262 + (hash(i, 2, 21) * 8 | 0), 74 + (hash(i, 3, 21) * 12 | 0), 24 + (hash(i, 4, 21) * 8 | 0), 20 + (hash(i, 5, 21) * 6 | 0), caps[(i * 5 + 2) % 6], i + 120, 3, 0, null);
    for (i = 0; i < 26; i++) sprig(b, 6 + i * 14, i & 1 ? 37 : 40, i % 3 ? TEA : VIO, i + 60);
    H3 = b.canvas(); return H3;
  }
  function floorH3(g, room, d, o) {
    var S = d.S, t = calm() ? 0 : d.now, i, k, x, y;
    put(g, H3 || bakeH3(room), o, S, -MX, -NY);
    /* the stems have eyes; most of the time they are polite about it */
    for (i = 0; i < EYES.length; i++) {
      k = (t + i * 2300) % 9000; x = EYES[i][0]; y = EYES[i][1]; if (!t || k > 2600) k = 0; else k = k < 160 || k > 2440 ? 1 : 2;
      [-4, 3].forEach(function (dx) { g.fillStyle = '#1A1030'; g.fillRect(o.x + (x + dx) * S, o.y + y * S, 3 * S, S); if (k) { g.fillStyle = '#F6E0B4'; g.fillRect(o.x + (x + dx) * S, o.y + (y - k + 1) * S, 3 * S, k * S); g.fillStyle = '#1A1030'; g.fillRect(o.x + (x + dx + (x < 152 ? 1 : 0)) * S, o.y + (y - k + 1) * S, 2 * S, k * S); } });
    }
    for (i = 0; i < 14; i++) {
      k = (t / 110 + i * 37 | 0) % 120; if (!t || k > 70) continue;
      g.fillStyle = ['#FF7AD4', '#5CE0E4', '#FFC860'][i % 3]; g.fillRect(o.x + (24 + (hash(i, 1, 22) * 304 | 0) + ((k >> 3) & 1) * 2) * S, o.y + (60 + (hash(i, 2, 22) * 110 | 0) - k) * S, S, (k < 60 ? 2 : 1) * S);
    }
  }

  var GIANT = [[MAG, '#FF62C8', 62, 23, 21, 3], [AMB, '#FFC04A', 56, 21, 17, -7], [TEA, '#46E0DC', 52, 24, 20, 2], [VIO, '#A878FF', 66, 20, 24, -3]], GLOW = ['#FF7AD0', '#FFB868', '#5CE0E0', '#9C7CFF'];
  PROP.bigshroom = thing(64, 78, 72, function (e) { return { r: 62, col: GLOW[e.k || 0], glow: 0.18, a: e.k === 3 ? 0.5 : 0.85, dy: -14 }; }, function (b, k) {
    var m: any = GIANT[k]; b.R(-11, 1, 22, 2, tone(VIO, 0)); b.R(-8, 3, 16, 1, tone(VIO, 0));
    shroom(b, 0, 1, m[2], m[3], m[4], m[0], k * 3 + 201, 0, m[5], m[1]);
    if (k === 2) { [-5, 2].forEach(function (x) { b.R(x, -21, 3, 3, tone(BON, 1)); b.R(x, -21, 1, 1, tone(BON, 11)); }); b.R(-3, -15, 5, 1, tone(BON, 2)); b.R(-4, -16, 1, 1, tone(BON, 2)); b.R(2, -16, 1, 1, tone(BON, 2)); }
    shroom(b, k & 1 ? -10 : 11, 2, 15, 6, 6, m[0], k + 220, 0, 0, null); sprig(b, k & 1 ? 9 : -9, 2, k & 1 ? VIO : TEA, k + 5);
  });
  PROP.tinyshroom = thing(28, 26, 21, function (e) { return { r: 20, col: GLOW[(e.k || 0) + 2 & 3], glow: 0.1, a: 0.5 }; }, function (b, k) {
    if (k === 1) for (var y = -3; y <= 3; y++) { var n = Math.round(11 * Math.sqrt(1 - y * y / 12)); b.R(-n, y, n * 2, 1, tone(SOI, y < -1 ? 1 : y > 1 ? 5 : 2)); }
    else b.R(-6, 1, 12, 1, tone(VIO, 0));
    if (k === 1) shroom(b, 6, 2, 9, 4, 4, MAG, 231, 0, 0, null);
    if (k === 3) { b.R(-10, 1, 20, 2, tone(BON, 9)); [-8, -5, -1, 2, 6].forEach(function (x, i) { b.R(x, 1, 1 + (i & 1), 1, tone(MAG, 5)); }); }
    shroom(b, k === 1 ? -2 : 0, k === 3 ? 0 : 1, [16, 15, 17, 18][k], [8, 6, 7, 9][k], [7, 7, 6, 8][k], [MAG, AMB, VIO, TEA][k], k + 240, 0, k === 2 ? -6 : 0, null);
    if (k === 0) { b.R(2, -11, 3, 3, '#48D86A'); b.R(2, -11, 2, 1, '#8CF08C'); }
  });
  PROP.spoon = thing(36, 48, 44, null, function (b, k) {
    /* both point at the pot, high enough to clear its rim */
    var f = k ? -1 : 1; line(b, -12 * f, -35, -f, -25, tone(WAT, 4), 3); line(b, -12 * f, -35, -f, -25, tone(WAT, 12), 2); b.R(-13 * f - 1, -37, 4, 3, tone(WAT, 10));
    for (var y = -4; y <= 4; y++) { var n = Math.round(5.4 * Math.sqrt(1 - y * y / 21)); b.R(3 * f - n, -21 + y, n * 2, 1, tone(WAT, y < -2 ? 12 : y > 2 ? 6 : 10)); if (n > 2 && Math.abs(y) < 3) b.R(3 * f - n + 2, -21 + y, n * 2 - 4, 1, tone(WAT, y < 0 ? 4 : 7)); }
    b.R(3 * f - 2, -20, 2, 1, tone(MAG, 9));
  });
  var POT: any = {
    w: 56, h: 56, ax: 28, ay: 48,
    light: function () { var ready = !!(NEU.mushrooms && NEU.mushrooms() >= 5); return { r: ready ? 112 : 88, col: ready ? '#FF9AE2' : '#FF78C0', glow: ready ? 0.34 : 0.24, a: ready ? 1.2 : 1, dy: -10 }; },
    paint: function (R) {
      var b: any = { P: function (x, y, c) { R(x + 28, y + 48, 1, 1, c); }, R: function (x, y, w, h, c) { R(x + 28, y + 48, w, h, c); } }, x, y, n, u;
      b.R(-20, 2, 40, 2, tone(SOI, 0));
      [[-20, -3], [-14, 0], [13, -3], [7, 0]].forEach(function (p, i) { slab(b, p[0], p[1], 8, 5, BON, 5, i + 3); });
      b.R(-10, -2, 19, 5, '#7A2430'); b.R(-8, -1, 15, 3, '#F0702C'); b.R(-5, 0, 9, 2, '#FFC04A'); line(b, -12, 2, 5, -2, tone(AMB, 3), 2); line(b, 10, 2, -4, -2, tone(AMB, 5), 2);
      /* the belly: black iron that takes the light of its own soup */
      for (y = -29; y <= -2; y++) { u = (y + 17) / 16; n = Math.round(21 * Math.sqrt(Math.max(0, 1 - u * u * 0.86))); for (x = -n; x < n; x++) { var v = (x + 0.5) / n, k = v < -0.9 ? 2 : v < -0.72 ? 5 : v < -0.5 ? 6 : v < -0.1 ? 3 : v < 0.45 ? 2 : v < 0.8 ? 1 : 3; if (y > -7) k -= 2; else if (y > -11) k -= 1; b.P(x, y, tone(IRON, Math.max(0, k))); } }
      b.R(-13, -20, 3, 6, tone(IRON, 10)); b.R(-13, -13, 2, 2, tone(IRON, 9));
      [-24, 20].forEach(function (x) { b.R(x, -26, 5, 2, tone(IRON, 7)); b.R(x, -26, 1, 8, tone(IRON, 7)); b.R(x + 4, -26, 1, 8, tone(IRON, 3)); b.R(x, -19, 5, 2, tone(IRON, 4)); });
      /* the rim and what is in it */
      for (y = -7; y <= 7; y++) { n = Math.round(23 * Math.sqrt(1 - y * y / 58)); b.R(-n, -31 + y, n * 2, 1, tone(IRON, y < -4 ? 6 : y > 4 ? 4 : 5)); b.R(-n, -31 + y, 2, 1, tone(IRON, 8)); if (y > 5) b.R(-n + 2, -31 + y, n * 2 - 6, 1, tone(IRON, 7)); }
      for (y = -5; y <= 4; y++) { n = Math.round(19 * Math.sqrt(1 - y * y / 30)); b.R(-n, -31 + y, n * 2, 1, y < -3 ? '#5C1450' : y < -1 ? '#C43494' : '#F050B8'); }
      b.R(-9, -30, 13, 1, '#FF8AD8'); b.R(-12, -29, 5, 1, '#FF8AD8'); b.R(3, -32, 9, 1, '#FF8AD8'); b.R(1, -28, 9, 1, '#C43494'); b.R(-3, -32, 4, 1, '#C43494');
    },
    anim: function (g, fx, fy, S, now) {
      var t = calm() ? 0 : now / 210 | 0, n = NEU.mushrooms ? Math.min(5, NEU.mushrooms()) : 0, i, k;
      function P(x, y, w, h, c) { g.fillStyle = c; g.fillRect(fx + x * S, fy + y * S, w * S, h * S); }
      for (i = 0; i < n; i++) { k = (t >> 2) + i & 1; P(-14 + i * 6, -34 + (i & 1) * 3 + k, 5, 2, ['#FF6BD6', '#46D8E0', '#FFC04A', '#A878FF', '#58E08C'][i]); P(-13 + i * 6, -32 + (i & 1) * 3 + k, 3, 1, '#ECE4DC'); }
      if (!t) return;
      P(-6 + (t & 1) * 3, 0, 4, 1, '#FFE07A'); P(1 - (t & 1) * 2, -1, 2, 2, '#FFC04A');
      k = t % 9; i = -10 + (t / 9 | 0) * 7 % 20; if (k < 4) P(i, -30 - (k >> 1), 3, 2, '#FF9CE0'); else if (k < 6) P(i - 1, -30, 5, 1, '#FFC8EC');
      /* steam curls in three held ribbons */
      for (i = 0; i < 9; i++) { k = (t + i * 5) % 26; g.globalAlpha = k > 20 ? 0.25 : 0.5; P(-10 + (i % 3) * 9 + [0, 1, 3, 4, 3, 1, 0, -1][(k + i * 3 >> 1) & 7], -36 - k, k > 14 ? 2 : 3, 2, ['#E8A8D8', '#C8A8E8', '#A8D8E0'][i % 3]); } g.globalAlpha = 1;
    }
  };

  /* the three rooms share one zone row: the room on screen decides it */
  var ROW: any = {
    h1: { warm: '#FF9440', amb: [0.64, 0.62, 0.82], key: [0.26, 0.29, 0.44], len: 0, cloud: 0.3, wet: 0.5, wallH: 18, cap: 1, expo: 1.6, gainL: 1.2, reach: 1.45, fog: [0.40, 0.42, 0.62], fogA: 0.07, sat: 1.08, bloom: 1, shade: [0.03, 0.02, 0.11] },
    h3: { warm: '#FFB060', amb: [0.32, 0.27, 0.48], key: [0.08, 0.07, 0.15], len: 0, cloud: 0, wet: 0, wallH: 34, cap: 0.7, expo: 1.7, gainL: 0.95, reach: 1.7, fog: [0.60, 0.34, 0.66], fogA: 0.12, sat: 1.12, bloom: 1.1, shade: [0.07, 0.01, 0.12] }
  }, lit = '';
  var FLOOR: any = { h3: floorH3 };
  function light(v) {
    var L = NEU.engineLook && NEU.engineLook.LIT;
    if (lit !== v && L && L.storm) { lit = v; Object.assign(L.storm, ROW[v]); NEU.engineLook.zone('storm').warm = ROW[v].warm; }
  }
  NEU.stormLook = {
    PROP: PROP, pot: POT, light: light,
    floor: function (g, e, d, room) {
      var S = d.S;
      /* the lamps see open ground outdoors and no lighter path tiles, so no light ends in a straight line */
      if (!room.wide) {
        var p = 10, all = [], row = '.'.repeat(room.w + 20);
        while (all.length < room.h + 20) all.push(row);
        room.wide = { pad: p, grid: all };
      }
      light(e.v);
      FLOOR[e.v](g, room, d, { x: d.sx - (e.x + 0.5) * T * S, y: d.sy - (e.y + 1) * T * S });
    }
  };

  /* ══ the mountain climb (plat kernel, side view) ═════════════════════
     The far view is baked in loops and drawn as painted; the walkable world is albedo under js/render/light.ts. */
  var P = NEU.plat;
  if (!P || !P._kinds || !P.spr) return;
  var EX = 160, INK = '#12081E', NIGHT = '#0E1B2A', DUSK = '#1B3A4B';
  var ICE = { ink: '#1A2832', dark: '#8AA0AA', mid: '#D7E4EA', light: '#F4F8FA', tip: '#FFFFFF' };
  var SNO = ramp(['#34406C', '#4E6096', '#7288BC', '#98AED4', '#BCCEE4', '#DCE6F0', '#F6F8FA']);
  var WOO = ramp(['#20141E', '#3A2430', '#5C3A3C', '#825644', '#A87A56', '#CCA478', '#E8D0A4']);
  var FARS = ramp(['#1E3250', '#2A4464', '#385878', '#4C6E8C', '#7090A8', '#A0B8C8', '#CEDCE4']);
  var MIDS = ramp(['#101A30', '#182642', '#243856', '#344E6C', '#4C6884', '#7A96AE', '#E2ECF0']);
  var SLATE = ramp(['#121826', '#202A3A', '#344050', '#4E5C68', '#707C82', '#98A2A0', '#C6CAC0']);
  var MIST = ramp(['#22384E', '#2E4A62', '#3E5E78', '#567A92', '#7698AC', '#A0BCCA', '#D2E2E8']);
  var FIR = ramp(['#0A1222', '#101E32', '#182E42', '#244252', '#365A66', '#547A80', '#80A09E']);
  var SKYS = ramp(['#0A1024', NIGHT, '#14283A', DUSK, '#28506A', '#3E6C86', '#6E96A6']);
  var flakes = [], cache: any = {}, i;
  for (i = 0; i < 28; i++) flakes.push({ x: (i * 53) % 768, y: (i * 37) % 320, v: 18 + (i % 5) * 8 });
  function reducedNow() { return P.reduced(); }
  function F(g, col, x, y, w, h) { if (w > 0 && h > 0) { g.fillStyle = col; g.fillRect(x, y, w, h); } }
  function layer(name, fn) { return cache[name] || (cache[name] = fn().canvas()); }
  function drawLoop(c, cv, w, par, camX, a, y) {
    var x = -P.mod(camX * par, w) + Math.floor(a.x0 / w) * w - w;
    for (; x < a.x1; x += w) c.drawImage(cv, x | 0, y);
  }
  /* anything that crosses the seam of a loop is drawn on both sides of it */
  function around(p, x, fn) { fn(x - p); fn(x); fn(x + p); }

  function skyLayer() {
    var b = buf(640, 360, 0, 0), i, x, y;
    b.each(0, 0, 640, 360, function (x, y) {
      var n = (vn(x % 640, y * 2, 40, 1) - 0.5) * 1.6, k = 1 + y / 34 + n, q, m, d, len, r;
      /* two curtains of northern light, stepped, hanging from one long fold each */
      for (q = 0; q < 2; q++) {
        m = 104 - q * 40 + Math.round(Math.sin(x / 640 * 12.566 + q * 2) * 14 + Math.sin(x / 640 * 31.4 + q) * 6); len = 34 + vn(x, 3, 15, 5 + q) * 34; d = (m - y) / len;
        if (d >= 0 && d < 1) { r = (1 - d) * Math.min(1, 0.3 + d * 5) * (0.45 + vn(x, 1, 4, 7 + q) * 0.55) * (0.35 + vn(x, 2, 90, 8 + q) * 0.9); if (r > 0.55) return q ? '#38447C' : '#3C9488'; if (r > 0.4) return q ? '#2C366A' : '#286E74'; if (r > 0.26) return q ? '#202A52' : '#1E5260'; }
      }
      return tone(SKYS, k);
    });
    for (i = 0; i < 90; i++) { x = hash(i, 1, 9) * 640 | 0; y = hash(i, 2, 9) * 190 | 0; if (Math.abs(x - 500) < 27 && Math.abs(y - 60) < 27) continue; b.R(x, y, 1, 1, i % 5 ? '#8CA8BC' : '#E6EEF2'); if (i % 17 === 0) { b.R(x - 1, y, 3, 1, '#C4D4DE'); b.R(x, y - 1, 1, 3, '#C4D4DE'); } }
    /* a waxing moon with its seas */
    b.each(470, 30, 60, 60, function (x, y) { var dx = x - 500, dy = y - 60, r = Math.sqrt(dx * dx + dy * dy), s = Math.sqrt((dx + 13) * (dx + 13) + (dy + 5) * (dy + 5)); if (r > 24) return null; if (s < 22) return null; return r > 22.6 ? '#D8D8C8' : vn(x, y, 7, 12) > 0.62 ? '#CCCCBC' : '#F0EEDC'; });
    return b;
  }
  function wash(b, r, y0, p, s) { b.each(0, y0, p, b.h - y0, function (x, y) { return tone(r, 5 - (y - y0) / 26 + (vn(x, y, 14, s) > 0.6 ? 1 : 0)); }); }
  function farLayer() {
    var b = buf(640, 360 + EX, 0, 0); wash(b, FARS, 236, 640, 20);
    [[60, 128, 92, 15], [196, 92, 118, 24], [330, 134, 90, 12], [452, 78, 130, 28], [580, 116, 100, 18]].forEach(function (m, i) { around(640, m[0], function (x) { peak(b, x, m[1], 250, m[2], FARS, 6, i + 31, m[3]); }); });
    bank(b, 0, 640, 216, 12, 4, 41, 60, 3, MIST); return b;
  }
  function midLayer() {
    var b = buf(960, 360 + EX, 0, 0); wash(b, MIDS, 262, 960, 21);
    [[640, 158, 150, 20], [330, 150, 140, 16], [170, 92, 190, 40], [480, 62, 210, 48], [800, 84, 200, 42], [20, 176, 120, 12]].forEach(function (m, i) {
      around(960, m[0], function (x) {
        peak(b, x, m[1], 300, m[2], MIDS, 5, i + 51, m[3]);
        /* ledges: beds that keep a line of snow */
        for (var q = 0; q < 26; q++) { var u = (hash(q, i, 53) - 0.5) * 1.5, y = m[1] + 34 + hash(q, i, 54) * 140 | 0, X = x + u * (y - m[1]) * 0.9 | 0, w = 6 + (hash(q, i, 55) * 16 | 0); if (b.at(X, y - 3) && b.at(X + w, y - 3)) { b.R(X, y, w, 1, tone(MIDS, u < 0 ? 11 : 8)); b.R(X + 2, y + 1, w - 5, 1, tone(MIDS, u < 0 ? 10 : 7)); b.R(X + 3, y + 2, w - 3, 1, tone(MIDS, u < 0 ? 5 : 3)); } }
      });
    });
    return b;
  }
  function mistLayer() { var b = buf(640, 150, 0, 0); bank(b, 0, 640, 26, 13, 5, 61, 40, 3, MIST); bank(b, 0, 640, 48, 11, 3, 62, 94, 3, MIST); return b; }
  function fir(b, cx, by, h, dk, s) {
    var y, x, t, step = Math.max(6, h / 7 | 0), hw;
    b.R(cx - 1, by - 3, 3, 6, tone(WOO, 2 - dk));
    for (y = 0; y < h; y++) {
      t = (y % step) / step; hw = Math.round((1 + y / h * h * 0.3) * (0.5 + 0.5 * t) + hash(y, s, 71) * 1.4);
      for (x = -hw; x <= hw; x++) {
        var k = x < -hw * 0.3 ? 6 : x < hw * 0.35 ? 4 : 2; if (t > 0.82) k -= 2; if (vn(x * 1.5, y, 4, s) > 0.7) k += 1;
        if (t > 0.3 && t < 0.72 && Math.abs(x) > hw * 0.45 && vn(x, y - t * 4, 5, s + 3) > 0.42) b.P(cx + x, by - h + y, tone(SNO, (x < 0 ? 8 : 5) - dk * 2)); else b.P(cx + x, by - h + y, tone(FIR, k - dk));
      }
    }
    b.R(cx, by - h - 2, 1, 4, tone(SNO, 8 - dk));
  }
  function firLayer() {
    var b = buf(640, 360 + EX, 0, 0), i;
    b.each(0, 236, 640, 124 + EX, function (x, y) { var g = 246 + Math.round(Math.sin(x / 640 * 12.566) * 6 + Math.sin(x / 640 * 37.7) * 3), d = y - g; return d < 0 ? null : d < 2 ? tone(SNO, 6) : d < 6 ? tone(SNO, 4) : tone(FIR, Math.max(0, 3 + (rock(x, d, 73) >> 1) - d / 22)); });
    for (i = 0; i < 26; i++) around(640, i * 24.6 + hash(i, 1, 74) * 14 | 0, function (x) { fir(b, x, 252 + (hash(i, 2, 74) * 6 | 0), 34 + (hash(i, 3, 74) * 26 | 0), 1, i); });
    for (i = 0; i < 13; i++) around(640, i * 49 + hash(i, 1, 75) * 30 | 0, function (x) { fir(b, x, 270 + (hash(i, 2, 75) * 8 | 0), 58 + (hash(i, 3, 75) * 30 | 0), 0, i + 40); });
    for (i = 0; i < 6; i++) bank(b, 0, 640, 282 + i * 34, 13, 4 - (i >> 1), 76 + i, 60, 3, MIST);
    return b;
  }
  /* cloud in the gorge, in front of the foot of the rock */
  function gorgeLayer() { var b = buf(640, 260, 0, 0), i; for (i = 0; i < 4; i++) bank(b, 0, 640, 16 + i * 20, 10 + i, 6 - i, 82 + i, i === 3 ? 190 : 40, 3, MIST); return b; }

  function backdrop(c, camX, camY, level, now, a) {
    var t = reducedNow() ? 0 : now, k = (t / 700 | 0) % 14;
    F(c, NIGHT, a.x0, a.y0, a.x1 - a.x0, 180 - a.y0); F(c, DUSK, a.x0, 180, a.x1 - a.x0, a.y1 - 180);
    drawLoop(c, layer('sky', skyLayer), 640, 0, 0, a, 0);
    if (t) F(c, '#FFFFFF', hash(k * 5, 1, 9) * 640 | 0, hash(k * 5, 2, 9) * 190 | 0, 2, 2);
    drawLoop(c, layer('far', farLayer), 640, 0.12, camX, a, 0);
    drawLoop(c, layer('mid', midLayer), 960, 0.3, camX, a, 0);
    drawLoop(c, layer('mist', mistLayer), 640, 0.45, camX + t * 0.006, a, 186);
    drawLoop(c, layer('fir', firLayer), 640, 0.7, camX, a, 0);
  }
  function foreground(c, camX, camY, level, now, a) {
    var k, f, near, x, y, lit = c.__pixi && NEU.engineLook && NEU.engineLook.litOn && NEU.engineLook.litOn(), foot = (level.h * 16 - camY | 0) - 34;
    if (foot < a.y1) { drawLoop(c, layer('gorge', gorgeLayer), 640, 1.15, camX + (reducedNow() ? 0 : now * 0.01), a, foot); if (foot + 260 < a.y1) F(c, tone(MIST, 2), a.x0, foot + 260, a.x1 - a.x0, a.y1 - foot - 260); }
    for (k = 0; k < flakes.length; k++) {
      f = flakes[k]; near = k & 1;
      x = P.mod(f.x - camX * (near ? 1.2 : 0.6), 700) + a.x0 - 30; y = P.mod(f.y - camY * 0.15, 400) - 20;
      F(c, near ? '#F4F7FA' : '#A8BCD0', x | 0, y | 0, near ? 2 : 1, near ? 2 : 1);
    }
    if (lit) litFrame(c, level, camX, camY, now, a);
  }
  function mine(level) { return level && level.tileset === 'mountain' && /^m(?:\d|test_)/.test(level.id); }
  function chainHook(name, fn) {
    var prev = P[name];
    P[name] = function (c, camX, camY, level, now, a) {
      if (mine(level)) return fn(c, camX, camY, level, now, a);
      if (prev) return prev(c, camX, camY, level, now, a);
    };
  }
  chainHook('backdrop', backdrop); chainHook('foreground', foreground); chainHook('live', live);
  var prevSkin = P.skin;
  P.skin = function (level) {
    if (mine(level)) return { key: 'mtn', ink: INK, deep: '#4A2C34', base: '#84584A', light: '#BC8C68', rim: '#E4C498' };
    return prevSkin ? prevSkin(level) : null;
  };

  /* ── the lit frame ── */
  var occ: any = null, list = [], box: any = null;
  if (NEU.engineLook && NEU.engineLook.LIT && NEU.engineLook.litRow) NEU.engineLook.LIT.mountain = NEU.engineLook.litRow({ wallH: -1, cap: 0.9, amb: [0.36, 0.37, 0.46], key: [0.48, 0.49, 0.60], relief: 1, expo: 1.6, shade: [0.03, 0.04, 0.11], fog: [0.40, 0.48, 0.64], fogA: 0.06, bloom: 1.1 });
  function occOf(L) {
    if (occ && occ.id === L.id && occ.grid === L.grid) return occ;
    var W = L.w, H = L.h, d = new Uint8Array(W * H * 4), x, y, i, deep, s;
    for (x = 0; x < W; x++) for (deep = 0, y = 0; y < H; y++) { i = (y * W + x) * 4; s = solid(L, x, y) || skirt(L, x, y); deep = s ? deep + 1 : 0; d[i] = s ? 255 : 0; d[i + 1] = y > H - 4 ? 150 : 255 * Math.pow(0.8, deep); d[i + 2] = deep === 1 || (L.grid[y] || '').charAt(x) === '=' ? 60 : 0; d[i + 3] = 255; }
    return (occ = { id: L.id, grid: L.grid, w: W, h: H, data: d, key: d });
  }
  var LAMPS: any = { refill: ['#5CE0E8', 64, 1], coin: ['#FFD070', 54, 0.8], exit: ['#FFC070', 96, 1.2], checkpoint: ['#FF9A68', 60, 0.8], spring: ['#FFC870', 40, 0.6], pogo: ['#C48CFF', 50, 0.8] };
  function litFrame(c, L, cx, cy, now, a) {
    var pr = props(L), V = P.view(), S = V.scale, cv = NEU.gfx.renderer, t = reducedNow() ? 0 : now, i, e, m, x, y;
    function add(x, y, r, p, col) { if (x + r > cx + a.x0 && x - r < cx + a.x1 && y + r > cy + a.y0 && y - r < cy + a.y1 && list.length < NEU.gfx.light.LMAX) list.push({ x: x, y: y, r: r, p: p, c: NEU.engineLook.lin(col), s: 0 }); }
    list.length = 0;
    for (i = 0; i < pr.lamps.length; i += 2) add(pr.lamps[i], pr.lamps[i + 1], 190, t && ((t / 150 + i) | 0) % 5 === 0 ? 2 : 2.3, '#FF9A48');
    for (i = 0; i < L.entities.length; i++) { e = L.entities[i]; m = LAMPS[e.t]; if (m && !e.dead) add(e.x * 16 + 8, e.y * 16 + 4, m[1], m[2], m[0]); }
    m = P.hero && P.hero(); if (m) add(m.x, m.y - 14, 70, 0.5, '#CFC4E8');
    if (!box) box = new NEU.gfx.pixi.Rectangle();
    box.x = a.x0; box.y = a.y0; box.width = a.x1 - a.x0; box.height = a.y1 - a.y0; x = cx * S - Math.round((cv.width - V.w * S) / 2); y = cy * S - Math.round((cv.height - V.h * S) / 2);
    c.__pixi.filterArea = box;
    c.__pixi.filters = [NEU.gfx.light.paint({ w: cv.width, h: cv.height, scale: S, ox: x, oy: y, time: (t / 1000) % 3600, occ: occOf(L), lights: list, figures: [], cfg: NEU.engineLook.LIT.mountain })];
  }

  /* ── tiles ────────────────────────────────────────────────────────── */
  function solid(level, x, y) {
    if (x < 0 || x >= level.w || y >= level.h) return true;
    if (y < 0) return false;
    var ch = (level.grid[y] || '').charAt(x);
    return ch === '#' || ch === 'x';
  }
  /* open cells under the lowest ledge: rock is painted on down into the cloud */
  function skirt(level, x, y) {
    if (level.id.charAt(1) === 't' || y < level.h - 7 || solid(level, x, y)) return false;
    for (var q = y; q < level.h; q++) if (!/[. ]/.test((level.grid[q] || '').charAt(x) || '.')) return false;
    for (q = y - 1; q > 5; q--) if ((level.grid[q] || '').charAt(x) === '#') return true;
    return false;
  }
  /* tilted beds of uneven thickness, cut by joints and offset at faults; 99 = snow on a ledge, 98 = its shade */
  function strata(x, y) {
    var w = x + y * 0.3 + (vn(3, y, 17, 121) - 0.5) * 14, i = Math.floor(w / 86 + hash(Math.floor(w / 86), 0, 122) * 0.4), u = w - i * 86, v = y + u * (0.16 + hash(i, 1, 123) * 0.3) + hash(i, 2, 123) * 70 + (vn(x, y, 12, 124) - 0.5) * 5;
    var n = Math.floor(v / 38), into = v - n * 38, cut = 9 + hash(n, i, 125) * 18, thick = 38 - cut, top = into < cut;
    if (top) thick = cut; else into -= cut;
    var bed = n * 2 + (top ? 0 : 1), jw = 15 + hash(bed, i, 126) * 26, q = (x + into * 0.25 + hash(bed, i, 127) * 60) / jw, j = Math.floor(q), ju = (q - j) * jw, k = Math.floor(hash(bed, i, 128) * 3) - 1 + (hash(j, bed, 129) < 0.35 ? 1 : 0);
    if (hash(bed, i, 130) < 0.34 && into < 3 && vn(x, bed, 9, 131) > 0.3) return into < 2 ? 99 : 98;
    if (into < 1.2) return k + 3; if (thick - into < 1.5) return k - 4; if (thick - into < 4) return k - 2; if (into < 4) return k + 1;
    if (ju < 1.1) return k - 3; if (ju < 2.3) return k + 2;
    return vn(x * 0.7, y * 1.8, 6, 132) > 0.72 ? k - 1 : k;
  }
  function stone(b, level, x, y) {
    var px = x * 16, py = y * 16, top = y, X, d, k;
    function at(x, y) { return solid(level, x, y) || skirt(level, x, y); }
    while (top > 0 && at(x, top - 1)) top--;
    var l = !at(x - 1, y), r = !at(x + 1, y), u = !at(x, y + 1) && y + 1 < level.h, up = top === y;
    b.each(px, py, 16, 16, function (X, Y) {
      d = Y - top * 16; k = strata(X, Y); if (k > 90) return tone(SNO, k > 98 ? 10 : 6); k += 6 - (d > 26 ? 1 : 0);
      if (l && X - px < 1 + (vn(9, Y, 5, 92) > 0.5 ? 1 : 0)) k += 3; if (r && px + 15 - X < 1 + (vn(5, Y, 5, 93) > 0.5 ? 1 : 0)) k -= 4;
      if (u && py + 15 - Y < 2 + vn(X, 1, 5, 94) * 3) k = 1;
      return tone(SLATE, k);
    });
    if (up) for (X = px; X < px + 16; X++) {
      d = 4 + Math.round(vn(X, 1, 9, 95) * 5 + vn(X, 2, 3, 96) * 2); b.R(X, py, 1, d, tone(SNO, 10)); b.P(X, py, tone(SNO, 12)); b.P(X, py + 1, tone(SNO, 11)); b.R(X, py + d - 2, 1, 2, tone(SNO, 7)); b.P(X, py + d, tone(SNO, 4)); b.P(X, py + d + 1, tone(SLATE, 1));
      if (vn(X, 7, 11, 97) > 0.62) b.R(X, py + 2, 1, 1, tone(SNO, 8));
    }
    if (u) icicles(b, px, py + 14, 16, x + y * 7);
  }
  function icicles(b, x, y, w, s) { for (var i = 1; i < w - 1; i += 2 + (hash(i, s, 102) * 5 | 0)) { var n = 2 + (hash(i, s, 103) * 7 | 0); b.R(x + i, y, 2, n >> 1, tone(SNO, 7)); b.R(x + i, y, 1, n, tone(SNO, 10)); } }
  /* 'x': rock that a dash breaks; the light in its cracks says so */
  function crackedBlock(b, px, py, s) {
    b.R(px, py, 16, 16, tone(MAG, 1)); slab(b, px + 1, py + 1, 14, 14, MAG, 5, s); b.R(px + 2, py + 12, 12, 2, tone(MAG, 3));
    [[7, 1, 2, 4], [5, 5, 3, 2], [4, 7, 2, 3], [8, 6, 2, 3], [9, 9, 3, 2], [11, 11, 2, 4], [6, 10, 2, 4]].forEach(function (r) { b.R(px + r[0], py + r[1], r[2], r[3], tone(MAG, 0)); b.R(px + r[0], py + r[1], 1, r[3], '#FF62B8'); });
  }
  /* '=': a timber walkway, one run from end to end */
  function walkway(b, x0, x1, y) {
    var X0 = x0 * 16, X1 = x1 * 16, py = y * 16, X, n, w, k, i;
    for (X = X0, i = 0; X < X1; X += w, i++) {
      w = Math.min(X1 - X, 29 + (hash(i, y, 111) * 22 | 0)); k = 6 + (hash(i, y, 112) * 3 | 0);
      b.R(X, py + 2, w, 5, tone(WOO, k)); b.R(X, py + 2, w, 1, tone(WOO, k + 2)); b.R(X, py + 6, w, 1, tone(WOO, k - 4)); b.R(X, py + 7, w, 1, tone(WOO, 1)); b.R(X + w - 1, py + 2, 1, 5, tone(WOO, 1)); b.R(X, py + 3, 1, 3, tone(WOO, k + 1));
      b.R(X + 4 + (hash(i, y, 113) * 8 | 0), py + 4, Math.min(w - 8, 9 + (hash(i, y, 114) * 12 | 0)), 1, tone(WOO, k - 2)); b.R(X + 2, py + 4, 1, 1, tone(IRON, 9)); b.R(X + w - 4, py + 4, 1, 1, tone(IRON, 9));
    }
    /* cross logs and their struts */
    for (X = X0 + 10; X < X1 - 6; X += 46 + (hash(X, y, 115) * 20 | 0)) {
      line(b, X - 7, py + 8, X, py + 15, tone(WOO, 2), 2); line(b, X + 9, py + 8, X + 2, py + 15, tone(WOO, 3), 2); b.R(X, py + 7, 4, 10, tone(WOO, 4)); b.R(X, py + 7, 1, 10, tone(WOO, 7)); b.R(X + 3, py + 7, 1, 10, tone(WOO, 1));
      b.R(X - 1, py + 7, 6, 5, tone(WOO, 3)); b.R(X, py + 7, 4, 4, tone(WOO, 9)); b.R(X + 1, py + 8, 2, 2, tone(WOO, 6)); b.R(X - 1, py + 13, 6, 1, tone(BON, 8)); b.R(X, py + 17, 4, 1, tone(WOO, 0));
      icicles(b, X + 12, py + 8, 14, X);
    }
    for (X = X0; X < X1; X++) {
      n = 1 + Math.round(vn(X, y, 12, 116) * 3 + vn(X, y, 4, 117)); b.R(X, py, 1, n, tone(SNO, 11)); b.P(X, py, tone(SNO, 12)); b.P(X, py + n, tone(SNO, 6)); if (n > 3 && hash(X, y, 118) < 0.3) b.R(X, py + n, 1, 2, tone(SNO, 8));
    }
    [X0, X1 - 3].forEach(function (x) { b.R(x, py + 1, 3, 7, tone(WOO, 3)); b.R(x, py + 1, 1, 7, tone(WOO, 7)); b.R(x, py, 3, 1, tone(SNO, 12)); });
  }
  /* trail banner: pole, iron arm, cairn; the cloth is live */
  function flagPole(b, px, py) {
    b.R(px + 6, py - 38, 4, 52, tone(WOO, 1)); b.R(px + 7, py - 38, 2, 52, tone(WOO, 6)); b.R(px + 7, py - 38, 1, 52, tone(WOO, 9)); b.R(px + 6, py - 41, 4, 4, tone(YEL, 7)); b.R(px + 6, py - 41, 2, 1, tone(YEL, 11));
    b.R(px + 8, py - 34, 19, 2, tone(WOO, 7)); b.R(px + 8, py - 32, 19, 1, tone(WOO, 1)); b.R(px + 9, py - 35, 16, 1, tone(SNO, 11));
    slab(b, px + 1, py + 10, 7, 6, ROCK, 7, 3); slab(b, px + 8, py + 11, 8, 5, ROCK, 6, 4); slab(b, px + 4, py + 6, 8, 5, ROCK, 8, 5); b.R(px + 4, py + 5, 8, 2, tone(SNO, 11)); b.R(px + 1, py + 10, 4, 1, tone(SNO, 10));
  }
  var propCache: any = { id: null };
  function props(level) {
    if (propCache.id === level.id) return propCache;
    propCache = { id: level.id, lamps: [], flags: [] };
    for (var y = 0; y < level.h; y++) for (var x = 0, row = level.grid[y] || ''; x < level.w; x++) {
      if (row.charAt(x) === 'l') propCache.lamps.push(x * 16 + 8, y * 16 - 18);
      else if (row.charAt(x) === 'f') propCache.flags.push(x * 16, y * 16);
    }
    return propCache;
  }
  function live(c, camX, camY, level, now, a) {
    var pr = props(level), i, k, px, py, dy, still = reducedNow();
    for (i = 0; i < pr.lamps.length; i += 2) {
      px = (pr.lamps[i] - camX) | 0; py = (pr.lamps[i + 1] - camY) | 0; if (px < a.x0 - 112 || px > a.x1 + 112) continue;
      if (!(NEU.engineLook && NEU.engineLook.litOn && NEU.engineLook.litOn())) P.glow(c, px, py, 80, '#F8A030', 0.18);
      PROP.stormlamp.anim(c, px, py + 34, 1, still ? 0 : now, { k: i });
    }
    for (i = 0; i < pr.flags.length; i += 2) {
      px = (pr.flags[i] - camX) | 0; py = (pr.flags[i + 1] - camY) | 0; if (px < a.x0 - 48 || px > a.x1 + 48) continue;
      for (k = 0; k < 8; k++) {
        dy = still ? 0 : Math.round(Math.sin((now / 160 | 0) * 0.7 - k * 0.8) * (0.3 + k * 0.24)); var x = px + 10 + k * 2, h = 22 - (k & 1) - (k > 4 ? (k - 4) * 3 : 0), up = Math.sin((now / 160 | 0) * 0.7 - k * 0.8) > 0.3;
        F(c, up ? '#C84860' : '#9C3050', x, py - 31 + dy, 2, h); F(c, '#5C1C38', x, py - 32 + dy + h, 2, 1); F(c, '#E88890', x, py - 31 + dy, 2, 1);
        if (k > 1 && k < 6) { F(c, '#F0CC84', x, py - 25 + dy, 2, k === 2 || k === 5 ? 2 : 1); F(c, '#F0CC84', x, py - 20 + dy, 2, 1); }
      }
    }
  }
  function paintTiles(g, level, tx?, ty?, tw?, th?) {
    var x0 = tx || 0, y0 = ty || 0, w = Math.min(tw || level.w, level.w - x0), h = Math.min(th || level.h, level.h - y0), b = buf(w * 16, h * 16, -x0 * 16, -y0 * 16), x, y, ch, end, late = [];
    for (y = Math.max(0, y0 - 1); y < Math.min(level.h, y0 + h + 3); y++) {
      var row = level.grid[y] || '';
      for (x = 0; x < level.w; x++) {
        ch = x < row.length ? row.charAt(x) : '.';
        if (ch === '=') { if (row.charAt(x - 1) !== '=') { end = x; while (row.charAt(end) === '=') end++; walkway(b, x, end, y); } continue; }
        if (x < x0 - 2 || x > x0 + w + 2) continue;
        if (ch === '#' || skirt(level, x, y)) stone(b, level, x, y);
        else if (ch === 'x') crackedBlock(b, x * 16, y * 16, x + y);
        else if (ch === 'f') flagPole(b, x * 16, y * 16);
        else if (ch === '`') { sprig(b, x * 16 + 5, y * 16 + 15, TEA, x); sprig(b, x * 16 + 10, y * 16 + 15, TEA, x + 1); b.R(x * 16 + 2, y * 16 + 14, 12, 2, tone(SNO, 11)); }
        else if (ch !== '.' && ch !== ' ') late.push(ch, x * 16, y * 16);
      }
    }
    g.drawImage(b.canvas(), x0 * 16, y0 * 16);
    for (x = 0; x < late.length; x += 3) {
      ch = late[x];
      if (ch === '^' || ch === 'v' || ch === '<' || ch === '>') P.spike(g, late[x + 1], late[x + 2], ch, ICE);
      else if (ch === 'l') { g.save(); g.translate(late[x + 1] - 7, late[x + 2] - 37); PROP.stormlamp.paint(null, { k: 0 }, g); g.restore(); }
      else F(g, '#FF00FF', late[x + 1], late[x + 2], 16, 16);
    }
  }
  P.painters.push(function (g, level, tx, ty, tw, th) {
    if (!mine(level)) return false;
    paintTiles(g, level, tx, ty, tw, th);
    return true;
  });

  function stepWind(dt) {
    var sec = typeof dt === 'number' ? dt : 0, n, f;
    if (sec > 2) sec = sec / 1000;
    if (sec > 0.05) sec = 0.05;
    if (reducedNow() || sec <= 0) return;
    for (n = 0; n < flakes.length; n++) {
      f = flakes[n];
      f.y += f.v * sec;
      /* Same deterministic physical gust that pushes the airborne hero; ambient drift remains visible while calm. */
      f.x += ((8 + (n % 3) * 6) + (P.wind ? P.wind().x * 0.45 : 0)) * sec;
      if (f.y > 420) f.y = 0;
      if (f.x > 820) f.x = 0;
    }
  }

  /* m0 bakes right after boot, not on the first climb */
  setTimeout(function () { P.prebake('m0'); }, 0);

  NEU.mountainLook = {
    tileset: 'mountain',
    paint: function (level, g) {
      var cv, c = g;
      if (!c) { cv = P.mk(Math.max(1, level.w) * 16, Math.max(1, level.h) * 16); c = cv.getContext('2d'); }
      if (c) paintTiles(c, level);
    },
    parallax: backdrop,
    snow: foreground,
    stepWind: stepWind,
    flakes: flakes
  };
})();
